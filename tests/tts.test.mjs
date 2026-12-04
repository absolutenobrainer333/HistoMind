import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import app from '../dist/server/index.js';
// Các kiểm thử này mô phỏng danh tính do nền tảng gắn (AUTH_MODE=platform); đăng nhập riêng xem tests/auth.test.mjs.
const worker={fetch:(request,env={})=>app.fetch(request,{AUTH_MODE:'platform',...env})};

const origin = 'http://localhost';
const post = (body, headers = {}) => new Request(origin + '/api/tts', {method: 'POST', headers: {'oai-authenticated-user-id': 'hs', origin, 'content-type': 'application/json', ...headers}, body: JSON.stringify(body)});
const DB = {prepare: () => ({bind: () => ({first: async () => ({count: 1})})})};

test('TTS route checks login, origin, input and configuration, then forwards the character voice to VieNeu', async () => {
  assert.equal((await worker.fetch(post({characterId: 'quang-trung', text: 'Ta ra Bắc.'}, {'oai-authenticated-user-id': ''}), {TTS_URL: 'http://127.0.0.1:8765'})).status, 401);
  assert.equal((await worker.fetch(post({characterId: 'quang-trung', text: 'Ta ra Bắc.'}, {origin: 'https://evil.example'}), {TTS_URL: 'http://127.0.0.1:8765'})).status, 403);
  assert.equal((await worker.fetch(post({characterId: 'quang-trung', text: 'Ta ra Bắc.'}), {})).status, 503);
  assert.equal((await worker.fetch(post({characterId: 'khong-co', text: 'x'}), {TTS_URL: 'http://127.0.0.1:8765'})).status, 400);
  assert.equal((await worker.fetch(post({characterId: 'quang-trung', text: 'a'.repeat(601)}), {TTS_URL: 'http://127.0.0.1:8765'})).status, 400);
  const original = globalThis.fetch; let sent;
  try {
    globalThis.fetch = async (url, options) => { sent = {url, body: JSON.parse(options.body)}; return new Response(new Uint8Array([82, 73, 70, 70]), {headers: {'content-type': 'audio/wav'}}); };
    const r = await worker.fetch(post({characterId: 'quang-trung', text: ' Ta ra Bắc. '}), {TTS_URL: 'http://127.0.0.1:8765/', DB});
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-type'), 'audio/wav');
    assert.equal(sent.url, 'http://127.0.0.1:8765/synthesize');
    assert.deepEqual(sent.body, {text: 'Ta ra Bắc.', voice: 'Quang Sơn'});
    await worker.fetch(post({characterId: 'hai-ba-trung', text: 'Chị em ta.'}), {TTS_URL: 'http://127.0.0.1:8765', TTS_VOICES: '{"hai-ba-trung":"Đoan Trang"}'});
    assert.equal(sent.body.voice, 'Đoan Trang');
    globalThis.fetch = async () => { throw new TypeError('connect ECONNREFUSED'); };
    assert.equal((await worker.fetch(post({characterId: 'quang-trung', text: 'Ta.'}), {TTS_URL: 'http://127.0.0.1:8765'})).status, 502);
  } finally { globalThis.fetch = original; }
  const page = await worker.fetch(new Request(origin + '/'));
  assert.match(page.headers.get('content-security-policy'), /media-src 'self' blob:/);
});

test('Browser plays the VieNeu voice sentence by sentence and falls back to a non-Google browser voice when the server is down', async () => {
  const dom = new JSDOM('<div id="toast"></div><div class="mode-choice"></div>');
  const spoken = [], requests = [], played = [];
  class Utterance { constructor(text) { this.text = text; } }
  const synth = {getVoices: () => [{name: 'Google Tiếng Việt', lang: 'vi-VN'}, {name: 'Microsoft NamMinh Online (Natural)', lang: 'vi-VN'}], speak: u => spoken.push(u), cancel() {}, addEventListener() {}};
  class FakeAudio { constructor(url) { this.url = url; } play() { played.push(this.url); queueMicrotask(() => this.onended?.()); return Promise.resolve(); } pause() {} }
  const original = globalThis.fetch;
  Object.assign(globalThis, {window: {speechSynthesis: synth, SpeechSynthesisUtterance: Utterance}, SpeechSynthesisUtterance: Utterance, Audio: FakeAudio, document: dom.window.document, localStorage: {getItem: () => '0', setItem() {}}});
  try {
    globalThis.fetch = async (url, options) => { requests.push({url, ...JSON.parse(options.body)}); return new Response(new Blob([new Uint8Array([1, 2, 3])], {type: 'audio/wav'})); };
    const s = await import('../src/speech-client.js?server-voice');
    s.enableServerVoice(true);
    const text = 'Ta dời đô về Đại La. ' + 'Nơi ấy ở vị trí trung tâm, địa thế rộng mà bằng, đất cao mà thoáng, muôn vật phong phú tốt tươi. '.repeat(3);
    const button = s.speechButton({speaker: 'Lý Công Uẩn', simulation: text}, 'ly-cong-uan');
    button.click();
    assert.equal(button.textContent.includes('Đang tạo giọng'), true);
    for (let i = 0; i < 50 && button.getAttribute('aria-pressed') === 'true'; i++) await new Promise(r => setTimeout(r, 5));
    assert.ok(requests.length >= 2, 'long text is split into several requests');
    assert.ok(requests.every(r => r.url === '/api/tts' && r.characterId === 'ly-cong-uan'));
    assert.equal(requests.map(r => r.text).join(' ').replace(/\s+/g, ' '), text.trim().replace(/\s+/g, ' '));
    assert.equal(played.length, requests.length);
    assert.equal(spoken.length, 0);

    globalThis.fetch = async () => new Response('{}', {status: 502});
    s.speak([{text: 'Ta dời đô.', character: true}], null, 'ly-cong-uan');
    for (let i = 0; i < 50 && !spoken.length; i++) await new Promise(r => setTimeout(r, 5));
    assert.equal(spoken.length, 1);
    assert.match(spoken[0].voice.name, /NamMinh/);
  } finally { globalThis.fetch = original; delete globalThis.Audio; }
});
