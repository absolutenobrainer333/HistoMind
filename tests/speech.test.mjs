import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';

const roleplay = {speaker: 'Lý Công Uẩn', simulation: 'Ta dời đô về Đại La. Nơi ấy ở vị trí trung tâm.', fact: 'Năm 1010 dời đô.', interpretation: 'Một cách lý giải.', followup: 'Thử hỏi: Vì sao?'};
const legacy = {fact: 'Năm 1010, Lý Công Uẩn chuyển kinh đô.', quotes: [{text: 'Địa thế rộng mà bằng.'}], interpretation: 'Một cách lý giải.', simulation: 'Lời dựng cho bài học.', followup: 'Nguồn nào hỗ trợ?'};

function setup(voiceList) {
  const dom = new JSDOM('<div id="toast"></div><div class="mode-choice"></div>');
  const spoken = []; let cancelled = 0;
  class Utterance { constructor(text) { this.text = text; } }
  const synth = {getVoices: () => voiceList, speak: u => spoken.push(u), cancel: () => { cancelled++; }, addEventListener() {}};
  Object.assign(globalThis, {window: {speechSynthesis: synth, SpeechSynthesisUtterance: Utterance}, SpeechSynthesisUtterance: Utterance, document: dom.window.document, localStorage: {getItem: () => '1', setItem() {}}});
  return {dom, spoken, cancelledCount: () => cancelled};
}
const VOICES = [
  {name: 'Google Tiếng Việt', lang: 'vi-VN'},
  {name: 'English', lang: 'en-US'},
  {name: 'Microsoft An - Vietnamese (Vietnam)', lang: 'vi-VN'},
  {name: 'Microsoft HoaiMy Online (Natural) - Vietnamese (Vietnam)', lang: 'vi-VN'},
  {name: 'Microsoft NamMinh Online (Natural) - Vietnamese (Vietnam)', lang: 'vi-VN'}
];

test('Each character speaks only their own line, in a matching non-Google voice with their own pitch and pace', async () => {
  const {spoken, dom, cancelledCount} = setup(VOICES);
  const s = await import('../src/speech-client.js?voices');
  const button = s.speechButton(roleplay, 'ly-cong-uan');
  assert.match(button.textContent, /Nghe Lý Công Uẩn/);
  button.click();
  assert.equal(spoken.map(u => u.text).join(' '), roleplay.simulation);
  assert.ok(spoken.every(u => u.voice.name.includes('NamMinh') && u.pitch === 0.85 && u.rate === 0.88));
  assert.equal(button.getAttribute('aria-pressed'), 'true');
  button.click();
  assert.ok(cancelledCount() >= 2);
  assert.equal(button.getAttribute('aria-pressed'), 'false');

  spoken.length = 0;
  s.speak(s.answerSegments({...roleplay, speaker: 'Hai Bà Trưng'}), null, 'hai-ba-trung');
  assert.ok(spoken.length && spoken.every(u => u.voice.name.includes('HoaiMy')));
  spoken.length = 0;
  s.speak(s.answerSegments(legacy), null, 'tran-hung-dao');
  assert.ok(spoken.every(u => !/google/i.test(u.voice.name)));
  assert.ok(spoken.map(u => u.text).join(' ').includes('Dữ kiện có nguồn'));
  assert.ok(spoken.find(u => u.text.includes('Lời dựng cho bài học')).pitch === 0.75);
  assert.equal(s.autoSpeakToggle(dom.window.document.querySelector('.mode-choice'))(), true);
});

test('With only a Google Vietnamese voice the app does not speak and explains how to get a suitable voice', async () => {
  const {spoken, dom} = setup([{name: 'Google Tiếng Việt', lang: 'vi-VN'}]);
  const s = await import('../src/speech-client.js?google-only');
  assert.equal(s.speak(s.answerSegments(roleplay), null, 'ly-cong-uan'), false);
  assert.equal(spoken.length, 0);
  assert.match(dom.window.document.getElementById('toast').textContent, /Microsoft Edge/);
});

test('A male character still gets a deeper delivery when only a female voice is installed', async () => {
  setup([{name: 'Microsoft HoaiMy Online (Natural)', lang: 'vi-VN'}]);
  const s = await import('../src/speech-client.js?female-only');
  s.speak([], null);
  const cast = s.pickVoice('quang-trung');
  assert.match(cast.voice.name, /HoaiMy/);
  assert.ok(cast.pitch <= 0.7);
});

test('Without speech support the controls are disabled and nothing throws', async () => {
  const dom = new JSDOM('<div class="mode-choice"></div>');
  Object.assign(globalThis, {window: {}, document: dom.window.document, localStorage: {getItem: () => '1', setItem() {}}});
  delete globalThis.SpeechSynthesisUtterance;
  const s = await import('../src/speech-client.js?no-support');
  assert.equal(s.speechSupported(), false);
  assert.equal(s.speechButton(roleplay, 'ly-cong-uan').disabled, true);
  assert.equal(s.speak(s.answerSegments(roleplay)), false);
  assert.equal(s.autoSpeakToggle(dom.window.document.querySelector('.mode-choice'))(), false);
});
