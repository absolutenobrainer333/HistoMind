import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../dist/server/index.js';
import {openDatabase} from '../src/node-d1.js';
import {questionTokens, similarity, SIMILARITY_THRESHOLD} from '../src/answer-cache.js';

const origin = 'https://school.test';
function client(env) {
  let cookie = '';
  return async (path, {method = 'GET', body, headers = {}} = {}) => {
    const r = await app.fetch(new Request(origin + path, {
      method, headers: {origin, 'content-type': 'application/json', ...(cookie ? {cookie} : {}), ...headers},
      ...(body !== undefined ? {body: JSON.stringify(body)} : {})
    }), env);
    const m = /hm_session=([^;]*)/.exec(r.headers.get('set-cookie') || '');
    if (m) cookie = m[1] ? 'hm_session=' + m[1] : '';
    return r;
  };
}

test('Register chooses student or teacher; teacher role grants teacher access without TEACHER_EMAILS', async () => {
  const {DB} = openDatabase(':memory:');
  try {
    const env = {DB};
    const student = client(env);
    const s = await student('/api/auth/register', {method: 'POST', body: {email: 'hs@example.com', password: 'hocsinh123'}});
    assert.equal(s.status, 201);
    assert.equal((await s.json()).teacher, false);
    assert.equal((await (await student('/api/session')).json()).teacher, false);
    // Header vai trò do trình duyệt tự gửi bị bỏ qua.
    assert.equal((await (await student('/api/session', {headers: {'x-histomind-role': 'teacher'}})).json()).teacher, false);

    const teacher = client(env);
    const t = await teacher('/api/auth/register', {method: 'POST', body: {email: 'gv@example.com', password: 'giaovien123', role: 'teacher'}});
    assert.equal(t.status, 201);
    assert.equal((await t.json()).teacher, true);
    const session = await (await teacher('/api/session')).json();
    assert.equal(session.teacher, true);
    assert.equal(session.teacherCodeRequired, false);
    assert.equal((await teacher('/api/auth/logout', {method: 'POST'})).status, 200);
    const again = await teacher('/api/auth/login', {method: 'POST', body: {email: 'gv@example.com', password: 'giaovien123'}});
    assert.equal((await again.json()).teacher, true);

    assert.equal((await client(env)('/api/auth/register', {method: 'POST', body: {email: 'x@example.com', password: 'matkhau123', role: 'admin'}})).status, 400);
  } finally { DB.close(); }
});

test('TEACHER_SIGNUP_CODE, when set, is required to register as a teacher', async () => {
  const {DB} = openDatabase(':memory:');
  try {
    const env = {DB, TEACHER_SIGNUP_CODE: 'truong-abc'};
    const call = client(env);
    assert.equal((await (await call('/api/session')).json()).teacherCodeRequired, true);
    assert.equal((await call('/api/auth/register', {method: 'POST', body: {email: 'gv1@example.com', password: 'giaovien123', role: 'teacher'}})).status, 403);
    assert.equal((await call('/api/auth/register', {method: 'POST', body: {email: 'gv1@example.com', password: 'giaovien123', role: 'teacher', teacherCode: 'sai'}})).status, 403);
    const ok = await call('/api/auth/register', {method: 'POST', body: {email: 'gv1@example.com', password: 'giaovien123', role: 'teacher', teacherCode: ' truong-abc '}});
    assert.equal(ok.status, 201);
    assert.equal((await ok.json()).teacher, true);
    // Học sinh không cần mã.
    assert.equal((await client(env)('/api/auth/register', {method: 'POST', body: {email: 'hs1@example.com', password: 'hocsinh123', role: 'student'}})).status, 201);
  } finally { DB.close(); }
});

test('Question similarity: paraphrases match, different years, negations or question types do not', () => {
  const sim = (a, b) => similarity(questionTokens(a), questionTokens(b));
  assert.ok(sim('Vì sao ông dời đô ra Thăng Long?', 'Tại sao ngài lại dời đô về Thăng Long vậy?') >= SIMILARITY_THRESHOLD);
  assert.ok(sim('vi sao ong doi do ra thang long', 'Vì sao ông dời đô ra Thăng Long?') >= SIMILARITY_THRESHOLD);
  assert.ok(sim('Trận Bạch Đằng diễn ra như thế nào?', 'Trận Bạch Đằng diễn ra ra sao?') >= SIMILARITY_THRESHOLD);
  assert.ok(sim('Vì sao ông dời đô ra Thăng Long?', 'Vì sao ông không dời đô ra Thăng Long?') < SIMILARITY_THRESHOLD);
  assert.ok(sim('Trận Bạch Đằng năm 1288 diễn ra thế nào?', 'Trận Bạch Đằng năm 938 diễn ra thế nào?') < SIMILARITY_THRESHOLD);
  assert.ok(sim('Ông đánh quân Nguyên ở đâu?', 'Ông đánh quân Nguyên khi nào?') < SIMILARITY_THRESHOLD);
  assert.ok(sim('Ông làm gì sau khi lên ngôi?', 'Ông làm gì trước khi lên ngôi?') < SIMILARITY_THRESHOLD);
});

test('A similar question reuses the checked AI answer without calling Gemini again', async () => {
  const {DB} = openDatabase(':memory:');
  const env = {AUTH_MODE: 'platform', DB, GEMINI_API_KEY: 'k', GEMINI_MODEL: 'gemini-test'};
  const ask = question => app.fetch(new Request(origin + '/api/chat', {
    method: 'POST', headers: {origin, 'content-type': 'application/json', 'oai-authenticated-user-id': 'hs1'},
    body: JSON.stringify({question, characterId: 'ly-cong-uan'})
  }), env);
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    const text = JSON.stringify({intent: 'answerable', evidenceIds: ['S1-P1'], reply: 'Ta chuyển kinh đô từ Hoa Lư đến Đại La.', interpretation: 'Việc dời đô có thể gắn với vị thế của Đại La.', followup: 'Đại La được đổi tên thành gì?'});
    return Response.json({candidates: [{content: {parts: [{text}]}}]});
  };
  try {
    const first = await (await ask('Vì sao ông dời đô ra Đại La?')).json();
    assert.equal(first.cached, undefined);
    assert.equal(first.answer.roleplaySource, 'ai_checked');
    assert.equal(calls, 1);
    const second = await (await ask('Tại sao ngài lại dời đô về Đại La vậy?')).json();
    assert.equal(calls, 1, 'không gọi AI lần hai');
    assert.equal(second.cached, true);
    assert.equal(second.answer.cached, true);
    assert.equal(second.answer.simulation, first.answer.simulation);
    await ask('Vì sao ông không dời đô ra Đại La?');
    assert.equal(calls, 2, 'câu phủ định là câu hỏi khác');
  } finally { globalThis.fetch = original; DB.close(); }
});

test('Synthesized voice clips are stored and replayed from the database', async () => {
  const {DB} = openDatabase(':memory:');
  const env = {AUTH_MODE: 'platform', DB, TTS_URL: 'http://127.0.0.1:8765'};
  const speak = text => app.fetch(new Request(origin + '/api/tts', {
    method: 'POST', headers: {origin, 'content-type': 'application/json', 'oai-authenticated-user-id': 'hs1'},
    body: JSON.stringify({text, characterId: 'ly-cong-uan'})
  }), env);
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response(new Uint8Array([82, 73, 70, 70, 1, 2, 3]), {headers: {'content-type': 'audio/wav'}}); };
  try {
    const a = await speak('Ta dời đô.');
    assert.equal(a.headers.get('x-tts-cache'), 'miss');
    const b = await speak(' Ta dời đô. ');
    assert.equal(b.headers.get('x-tts-cache'), 'hit');
    assert.deepEqual([...new Uint8Array(await b.arrayBuffer())], [82, 73, 70, 70, 1, 2, 3]);
    assert.equal(calls, 1);
  } finally { globalThis.fetch = original; DB.close(); }
});
