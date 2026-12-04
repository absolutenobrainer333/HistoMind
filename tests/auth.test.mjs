import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../dist/server/index.js';
import {openDatabase} from '../src/node-d1.js';
import {hashPassword, verifyPassword} from '../src/auth.js';

const origin = 'https://school.test';
function setup(extra = {}) {
  const {DB} = openDatabase(':memory:');
  const env = {DB, TEACHER_EMAILS: 'teacher@example.com', ...extra};
  let cookie = '';
  async function call(path, {method = 'GET', body, headers = {}, from = origin} = {}) {
    const r = await app.fetch(new Request(origin + path, {
      method, headers: {origin: from, 'content-type': 'application/json', ...(cookie ? {cookie} : {}), ...headers},
      ...(body !== undefined ? {body: JSON.stringify(body)} : {})
    }), env);
    const set = r.headers.get('set-cookie');
    if (set) cookie = /hm_session=([^;]*)/.exec(set)[1] ? 'hm_session=' + /hm_session=([^;]*)/.exec(set)[1] : '';
    return r;
  }
  return {DB, env, call, setCookie: v => { cookie = v; }, cookie: () => cookie};
}

test('Passwords are salted PBKDF2 hashes and verify only the right password', async () => {
  const a = await hashPassword('mat-khau-dai'), b = await hashPassword('mat-khau-dai');
  assert.match(a, /^pbkdf2\$100000\$/);
  assert.notEqual(a, b);
  assert.equal(await verifyPassword('mat-khau-dai', a), true);
  assert.equal(await verifyPassword('sai-mat-khau', a), false);
});

test('Register, session, logout and login with a cookie session', async () => {
  const s = setup();
  try {
    assert.equal((await (await s.call('/api/session')).json()).signedIn, false);
    const reg = await s.call('/api/auth/register', {method: 'POST', body: {email: ' An@Example.com ', password: 'hocsinh123'}});
    assert.equal(reg.status, 201);
    const setCookie = reg.headers.get('set-cookie');
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);
    assert.match(setCookie, /Secure/i);
    const session = await (await s.call('/api/session')).json();
    assert.equal(session.signedIn, true);
    assert.equal(session.email, 'an@example.com');
    assert.equal(session.teacher, false);
    assert.equal(session.authMode, 'local');
    const stored = await s.DB.prepare('SELECT token_hash FROM sessions').first();
    assert.ok(!s.cookie().includes(stored.token_hash), 'DB không lưu token thô');
    assert.equal((await s.call('/api/auth/logout', {method: 'POST'})).status, 200);
    assert.equal((await (await s.call('/api/session')).json()).signedIn, false);
    assert.equal((await s.DB.prepare('SELECT COUNT(*) AS n FROM sessions').first()).n, 0);
    assert.equal((await s.call('/api/auth/login', {method: 'POST', body: {email: 'an@example.com', password: 'sai-mat-khau'}})).status, 401);
    assert.equal((await s.call('/api/auth/login', {method: 'POST', body: {email: 'an@example.com', password: 'hocsinh123'}})).status, 200);
    assert.equal((await (await s.call('/api/session')).json()).email, 'an@example.com');
  } finally { s.DB.close(); }
});

test('Registration validates input and refuses duplicates', async () => {
  const s = setup();
  try {
    assert.equal((await s.call('/api/auth/register', {method: 'POST', body: {email: 'khong-phai-email', password: 'hocsinh123'}})).status, 400);
    assert.equal((await s.call('/api/auth/register', {method: 'POST', body: {email: 'b@example.com', password: 'ngan'}})).status, 400);
    assert.equal((await s.call('/api/auth/register', {method: 'POST', body: {email: 'b@example.com', password: 'hocsinh123'}})).status, 201);
    assert.equal((await s.call('/api/auth/register', {method: 'POST', body: {email: 'B@example.com', password: 'khac12345'}})).status, 409);
    assert.equal((await s.call('/api/auth/login', {method: 'POST', body: {email: 'nobody@example.com', password: 'hocsinh123'}})).status, 401);
  } finally { s.DB.close(); }
});

test('Cross-origin and non-POST auth requests are rejected', async () => {
  const s = setup();
  try {
    assert.equal((await s.call('/api/auth/register', {method: 'POST', from: 'https://evil.example', body: {email: 'c@example.com', password: 'hocsinh123'}})).status, 403);
    assert.equal((await s.call('/api/auth/login')).status, 405);
  } finally { s.DB.close(); }
});

test('Forged identity headers are ignored; only the session decides who you are', async () => {
  const s = setup();
  try {
    const forged = {'oai-authenticated-user-id': 'teacher', 'oai-authenticated-user-email': 'teacher@example.com'};
    const session = await (await s.call('/api/session', {headers: forged})).json();
    assert.equal(session.signedIn, false);
    assert.equal(session.teacher, false);
    assert.equal((await s.call('/api/teacher/submissions', {headers: forged})).status, 401);
    s.setCookie('hm_session=khong-ton-tai');
    assert.equal((await (await s.call('/api/session')).json()).signedIn, false);
  } finally { s.DB.close(); }
});

test('Teacher role comes from TEACHER_EMAILS and unlocks teacher endpoints', async () => {
  const s = setup();
  try {
    const r = await s.call('/api/auth/register', {method: 'POST', body: {email: 'teacher@example.com', password: 'giaovien123'}});
    assert.equal((await r.json()).teacher, true);
    assert.equal((await s.call('/api/teacher/submissions')).status, 200);
    const created = await s.call('/api/classes', {method: 'POST', body: {name: 'Lớp 10A1'}});
    assert.equal(created.status, 201);
  } finally { s.DB.close(); }
});

test('Expired sessions are rejected and removed', async () => {
  const s = setup();
  try {
    await s.call('/api/auth/register', {method: 'POST', body: {email: 'd@example.com', password: 'hocsinh123'}});
    await s.DB.prepare('UPDATE sessions SET expires_at = ?').bind('2000-01-01T00:00:00.000Z').run();
    assert.equal((await (await s.call('/api/session')).json()).signedIn, false);
    assert.equal((await s.DB.prepare('SELECT COUNT(*) AS n FROM sessions').first()).n, 0);
  } finally { s.DB.close(); }
});
