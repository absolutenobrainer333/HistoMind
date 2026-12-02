// Đọc to lời nhân vật bằng Web Speech API của trình duyệt (không gửi văn bản qua máy chủ HistoMind).
// Không dùng giọng Google. Mỗi nhân vật có hồ sơ giọng riêng (nam/nữ, tốc độ, độ trầm) và được ghép với giọng
// tiếng Việt phù hợp nhất có trên máy, ví dụ Microsoft HoaiMy / NamMinh (Edge) hoặc Microsoft An (Windows).
// Lưu ý: các giọng "Online (Natural)" của Edge do dịch vụ của Microsoft xử lý văn bản.
const synth = typeof window !== 'undefined' && window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function' ? window.speechSynthesis : null;
const AUTO_KEY = 'histomind-auto-speak';
let voices = [];
let activeButton = null;
// Giọng nhân vật do máy chủ VieNeu-TTS sinh ra (bật khi /api/session báo tts: true).
let serverVoice = false, audio = null, playToken = 0, toggle = null;
export function enableServerVoice(on) {
  serverVoice = Boolean(on);
  if (toggle && serverVoice) { toggle.input.disabled = false; toggle.text.textContent = ' Tự đọc lời nhân vật'; }
}

// Hồ sơ giọng theo nhân vật. pitch/rate là hệ số của Web Speech (1 = mặc định).
export const VOICE_PROFILES = {
  'hai-ba-trung': {gender: 'female', rate: 0.95, pitch: 1.0, note: 'giọng nữ, dứt khoát'},
  'ly-cong-uan': {gender: 'male', rate: 0.88, pitch: 0.85, note: 'giọng nam trầm, điềm đạm'},
  'tran-hung-dao': {gender: 'male', rate: 0.9, pitch: 0.75, note: 'giọng nam trầm, uy nghiêm'},
  'nguyen-trai': {gender: 'male', rate: 0.85, pitch: 0.92, note: 'giọng nam chậm rãi, từ tốn'},
  'quang-trung': {gender: 'male', rate: 1.0, pitch: 0.8, note: 'giọng nam mạnh mẽ, nhanh'}
};
const DEFAULT_CHARACTER = {gender: null, rate: 0.92, pitch: 0.85};
const FEMALE = /hoaimy|hoai\s*my|female|nữ|\blinh\b|\bmai\b/i;
const MALE = /namminh|nam\s*minh|\ban\b|\bmale\b/i;

function vietnameseVoices() {
  if (!synth) return [];
  return synth.getVoices()
    .filter(v => /^vi(-|_|$)/i.test(v.lang) && !/google/i.test(v.name))
    .sort((a, b) => Number(/natural|online/i.test(b.name)) - Number(/natural|online/i.test(a.name)));
}
function refreshVoices() { voices = vietnameseVoices(); }
if (synth) { refreshVoices(); synth.addEventListener?.('voiceschanged', refreshVoices); }

export const speechSupported = () => Boolean(synth);
export const hasVietnameseVoice = () => voices.length > 0;

// Chọn giọng hợp giới tính của nhân vật; nếu máy không có, dùng giọng tiếng Việt khác và chỉnh độ trầm bù lại.
export function pickVoice(characterId) {
  const profile = VOICE_PROFILES[characterId] || DEFAULT_CHARACTER;
  const wanted = profile.gender === 'female' ? FEMALE : profile.gender === 'male' ? MALE : null;
  const match = wanted ? voices.find(v => wanted.test(v.name)) : null;
  const voice = match || voices[0] || null;
  let pitch = profile.pitch;
  if (voice && wanted && !match) pitch = profile.gender === 'male' ? Math.min(pitch, 0.7) : Math.max(pitch, 1.2);
  return {voice, rate: profile.rate, pitch};
}

// Chia câu để tránh lỗi trình duyệt cắt ngang đoạn đọc dài.
function chunks(text) {
  const parts = String(text).replace(/\s+/g, ' ').match(/[^.!?…;:]+[.!?…;:]*/g) || [];
  const out = [];
  for (const p of parts.map(s => s.trim()).filter(Boolean)) {
    if (out.length && (out.at(-1) + ' ' + p).length < 220) out[out.length - 1] += ' ' + p; else out.push(p);
  }
  return out;
}

function setLabel(button, text) { const l = button.querySelector?.('.label'); if (l) l.textContent = text; else button.textContent = text; }
function speakerIcon() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true');
  for (const d of ['M4.5 9.5h3l4.5-4v13l-4.5-4h-3z', 'M15.5 9a4 4 0 0 1 0 6', 'M18 6.5a7.5 7.5 0 0 1 0 11']) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); svg.append(p); }
  return svg;
}
export function stopSpeaking() {
  playToken++;
  if (audio) { audio.pause(); audio = null; }
  if (synth) synth.cancel();
  if (activeButton) { setLabel(activeButton, activeButton.dataset.idle); activeButton.setAttribute('aria-pressed', 'false'); activeButton = null; }
}

async function fetchClip(text, characterId) {
  const r = await fetch('/api/tts', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({text, characterId})});
  if (!r.ok) throw Object.assign(Error('tts ' + r.status), {status: r.status});
  return URL.createObjectURL(await r.blob());
}
function playClip(url, token) {
  return new Promise((resolve, reject) => {
    if (token !== playToken) return resolve();
    audio = new Audio(url);
    audio.onended = () => resolve();
    audio.onerror = () => reject(Error('play'));
    audio.play().catch(reject);
  });
}
// Đọc lời nhân vật bằng VieNeu-TTS: sinh từng câu, phát câu này trong khi máy chủ sinh câu tiếp theo.
async function speakServer(text, characterId, button, token) {
  const parts = chunks(text);
  let next = fetchClip(parts[0], characterId);
  for (let i = 0; i < parts.length; i++) {
    const url = await next;
    if (token !== playToken) { URL.revokeObjectURL(url); return; }
    if (i === 0 && button) setLabel(button, 'Dừng');
    next = i + 1 < parts.length ? fetchClip(parts[i + 1], characterId) : null;
    next?.catch(() => {});
    try { await playClip(url, token); } finally { URL.revokeObjectURL(url); }
  }
  if (token === playToken && activeButton === button) stopSpeaking();
}

// segments: [{label, text, character?}]. Lời nhân vật dùng giọng VieNeu nếu có, nếu không thì giọng trình duyệt hợp nhân vật.
export function speak(segments, button, characterId) {
  const roleplayOnly = segments.length === 1 && segments[0].character && String(segments[0].text || '').trim();
  if (serverVoice && characterId && roleplayOnly) {
    stopSpeaking();
    const token = ++playToken;
    if (button) { activeButton = button; setLabel(button, 'Đang tạo giọng…'); button.setAttribute('aria-pressed', 'true'); }
    speakServer(segments[0].text, characterId, button, token).catch(error => {
      if (token !== playToken) return;
      if (error.status === 502 || error.status === 503) serverVoice = false;
      if (button) { activeButton = null; setLabel(button, button.dataset.idle); button.setAttribute('aria-pressed', 'false'); }
      speakBrowser(segments, button, characterId);
    });
    return true;
  }
  return speakBrowser(segments, button, characterId);
}
function speakBrowser(segments, button, characterId) {
  if (!synth) return false;
  stopSpeaking();
  refreshVoices();
  if (!voices.length) { notice(); return false; }
  const cast = pickVoice(characterId), narrator = voices[0];
  const queue = [];
  for (const s of segments) {
    if (!s.text || !String(s.text).trim()) continue;
    const v = s.character ? cast : {voice: narrator, rate: 1, pitch: 1};
    for (const part of chunks((s.label ? s.label + '. ' : '') + s.text)) {
      const u = new SpeechSynthesisUtterance(part);
      u.voice = v.voice; u.lang = v.voice.lang || 'vi-VN'; u.rate = v.rate; u.pitch = v.pitch;
      queue.push(u);
    }
  }
  if (!queue.length) return false;
  if (button) { activeButton = button; setLabel(button, 'Dừng'); button.setAttribute('aria-pressed', 'true'); }
  queue.at(-1).onend = () => { if (activeButton === button) stopSpeaking(); };
  queue.at(-1).onerror = queue.at(-1).onend;
  for (const u of queue) synth.speak(u);
  return true;
}

// Câu trả lời có nhân vật: chỉ đọc lời của nhân vật. Câu trả lời cũ (không nhập vai): đọc các lớp như trước.
export function answerSegments(answer) {
  if (answer.speaker) return [{text: answer.simulation, character: true}];
  const quotes = (answer.quotes || []).map(q => q.text).join(' ');
  return [
    {label: 'Dữ kiện có nguồn', text: answer.fact},
    {label: 'Trích nguyên văn', text: quotes},
    {label: 'Diễn giải', text: answer.interpretation},
    {label: 'Lời thoại mô phỏng', text: answer.simulation, character: true}
  ];
}

// Nút "Nghe" cho một câu trả lời.
export function speechButton(answer, characterId) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'secondary speech-button';
  b.dataset.idle = answer.speaker ? 'Nghe ' + answer.speaker : 'Nghe';
  b.append(speakerIcon(), Object.assign(document.createElement('span'), {className: 'label', textContent: b.dataset.idle}));
  b.setAttribute('aria-pressed', 'false');
  if (!synth && !serverVoice) { b.disabled = true; b.title = 'Trình duyệt này không hỗ trợ đọc to.'; return b; }
  b.onclick = () => { if (activeButton === b) return stopSpeaking(); speak(answerSegments(answer), b, characterId); };
  return b;
}

let noticeShown = false;
function notice() {
  if (noticeShown) return; noticeShown = true;
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = 'Máy này chưa có giọng đọc tiếng Việt phù hợp. Hãy mở bằng Microsoft Edge, hoặc cài giọng tiếng Việt trong Cài đặt Windows, mục Thời gian và ngôn ngữ, Giọng nói.';
  t.classList.add('visible'); setTimeout(() => t.classList.remove('visible'), 8000);
}

// Công tắc "Tự đọc lời nhân vật".
export function autoSpeakToggle(container) {
  const label = document.createElement('label');
  label.className = 'speech-toggle';
  const input = document.createElement('input');
  input.type = 'checkbox';
  try { input.checked = localStorage.getItem(AUTO_KEY) === '1'; } catch { /* bỏ qua */ }
  input.disabled = !synth && !serverVoice;
  input.onchange = () => { try { localStorage.setItem(AUTO_KEY, input.checked ? '1' : '0'); } catch { /* bỏ qua */ } if (!input.checked) stopSpeaking(); };
  const text = document.createTextNode(synth || serverVoice ? ' Tự đọc lời nhân vật' : ' Đọc to: trình duyệt không hỗ trợ');
  label.append(input, text);
  container.append(label);
  toggle = {input, text};
  return () => input.checked && (Boolean(synth) || serverVoice);
}
