// Đăng nhập bằng email + mật khẩu (Hono).
// - Mật khẩu băm PBKDF2-SHA256 (Web Crypto, chạy được trên cả Node lẫn Cloudflare Worker).
// - Phiên đăng nhập: token ngẫu nhiên trong cookie HttpOnly; DB chỉ lưu SHA-256 của token.
// - Các module cũ đọc danh tính từ header oai-authenticated-*; middleware `identity` luôn xóa
//   header do trình duyệt gửi lên và chỉ gắn lại từ phiên hợp lệ, nên người dùng không thể giả mạo.
//   AUTH_MODE=platform: tin header do nền tảng (Sites) gắn, dùng khi Sites lo việc đăng nhập.
import {Hono} from 'hono';
import {getCookie, setCookie, deleteCookie} from 'hono/cookie';
import {allowance, teacherAccess} from './production.js';

export const SESSION_COOKIE = 'hm_session';
const SESSION_DAYS = 30;
const PBKDF2_ITERATIONS = 100000; // giới hạn tối đa của Cloudflare Workers
const IDENTITY_HEADERS = ['oai-authenticated-user-id', 'oai-authenticated-user-email'];
// Vai trò chọn khi đăng ký (chỉ ở chế độ local). Header nội bộ: luôn xóa bản trình duyệt gửi lên.
export const ROLE_HEADER = 'x-histomind-role';
export const ROLES = ['student', 'teacher'];
const encoder = new TextEncoder();

const json = (c, data, status = 200) => {
  c.header('Cache-Control', 'no-store');
  c.header('X-Content-Type-Options', 'nosniff');
  return c.json(data, status);
};
const b64 = bytes => btoa(String.fromCharCode(...bytes));
const unb64 = text => Uint8Array.from(atob(text), ch => ch.charCodeAt(0));
const authMode = env => (env?.AUTH_MODE === 'platform' ? 'platform' : 'local');

async function derive(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt, iterations}, key, 256));
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return ['pbkdf2', PBKDF2_ITERATIONS, b64(salt), b64(await derive(password, salt, PBKDF2_ITERATIONS))].join('$');
}

export async function verifyPassword(password, stored) {
  const [scheme, iterations, salt, hash] = String(stored).split('$');
  if (scheme !== 'pbkdf2') return false;
  const actual = await derive(password, unb64(salt), Number(iterations)), expected = unb64(hash);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
}

const DUMMY_HASH = hashPassword('histomind-dummy-password');

async function sha256(text) {
  return b64(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text))));
}

function normalizeEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

async function createSession(c, user) {
  const token = b64(crypto.getRandomValues(new Uint8Array(32))).replace(/[+/=]/g, ch => ({'+': '-', '/': '_', '=': ''}[ch]));
  const now = new Date(), expires = new Date(now.getTime() + SESSION_DAYS * 864e5);
  await c.env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(token), user.id, expires.toISOString(), now.toISOString()).run();
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true, sameSite: 'Lax', path: '/', maxAge: SESSION_DAYS * 86400,
    secure: new URL(c.req.url).protocol === 'https:'
  });
}

async function sessionUser(env, token) {
  if (!token || !env?.DB || token.length > 100) return null;
  const tokenHash = await sha256(token);
  const row = await env.DB.prepare('SELECT u.id, u.email, u.role, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?')
    .bind(tokenHash).first();
  if (!row) return null;
  if (row.expires_at <= new Date().toISOString()) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }
  return {id: row.id, email: row.email, role: row.role};
}

// Middleware: xác định người dùng hiện tại, lưu vào c.var.user và chuẩn hóa header danh tính.
export async function identity(c, next) {
  const env = c.env || {};
  let user = null;
  if (authMode(env) === 'platform') {
    const id = c.req.header(IDENTITY_HEADERS[0]);
    if (id) user = {id, email: c.req.header(IDENTITY_HEADERS[1]) || null};
  } else {
    try { user = await sessionUser(env, getCookie(c, SESSION_COOKIE)); } catch { user = null; }
  }
  c.set('user', user);
  await next();
}

// Bản sao request mà header danh tính chỉ đến từ c.var.user (dùng cho các module route cũ).
export function requestWithIdentity(c) {
  const raw = c.req.raw, user = c.get('user');
  const headers = new Headers(raw.headers);
  for (const name of [...IDENTITY_HEADERS, ROLE_HEADER]) headers.delete(name);
  if (user) {
    headers.set(IDENTITY_HEADERS[0], user.id);
    if (user.email) headers.set(IDENTITY_HEADERS[1], user.email);
    if (ROLES.includes(user.role)) headers.set(ROLE_HEADER, user.role);
  }
  const hasBody = !['GET', 'HEAD'].includes(raw.method);
  return new Request(raw.url, {method: raw.method, headers, ...(hasBody ? {body: raw.body, duplex: 'half'} : {})});
}

export const authRoutes = new Hono();

// Chỉ nhận POST cùng nguồn, có DB và đang ở chế độ đăng nhập riêng.
authRoutes.use('*', async (c, next) => {
  if (authMode(c.env) !== 'local') return json(c, {error: 'Đăng nhập do nền tảng quản lý.'}, 404);
  if (c.req.method !== 'POST') return json(c, {error: 'Phương thức không hợp lệ.'}, 405);
  if (c.req.header('origin') !== new URL(c.req.url).origin) return json(c, {error: 'Nguồn yêu cầu không hợp lệ.'}, 403);
  if (!c.env?.DB) return json(c, {error: 'Kho tài khoản chưa sẵn sàng.'}, 503);
  await next();
});

async function credentials(c) {
  let body;
  try {
    const text = await c.req.text();
    if (text.length > 2000) return null;
    body = JSON.parse(text);
  } catch { return null; }
  const email = normalizeEmail(body?.email), password = body?.password;
  if (!email || typeof password !== 'string') return null;
  return {email, password, role: body.role, teacherCode: body.teacherCode};
}

const sessionInfo = (env, user) => ({
  signedIn: true, email: user.email, role: user.role,
  teacher: teacherAccess(new Request('http://x', {headers: {[IDENTITY_HEADERS[0]]: user.id, [IDENTITY_HEADERS[1]]: user.email, [ROLE_HEADER]: user.role}}), env)
});

// So sánh mã giáo viên không lộ thời gian (băm cả hai rồi so từng byte).
async function sameSecret(a, b) {
  const [x, y] = await Promise.all([sha256(String(a)), sha256(String(b))]);
  let diff = x.length ^ y.length;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

authRoutes.post('/register', async c => {
  const input = await credentials(c);
  if (!input) return json(c, {error: 'Email hoặc mật khẩu không hợp lệ.'}, 400);
  if (input.password.length < 8 || input.password.length > 128) return json(c, {error: 'Mật khẩu cần từ 8 đến 128 ký tự.'}, 400);
  if (!(await allowance(c.env.DB, 'auth:' + input.email, 'register', 10))) return json(c, {error: 'Thử quá nhiều lần. Hãy đợi một lúc.'}, 429);
  const role = input.role === undefined ? 'student' : input.role;
  if (!ROLES.includes(role)) return json(c, {error: 'Vai trò không hợp lệ.'}, 400);
  // Nếu máy chủ đặt TEACHER_SIGNUP_CODE thì tài khoản giáo viên phải nhập đúng mã này.
  if (role === 'teacher' && c.env.TEACHER_SIGNUP_CODE && !(typeof input.teacherCode === 'string' && await sameSecret(input.teacherCode.trim(), c.env.TEACHER_SIGNUP_CODE)))
    return json(c, {error: 'Mã giáo viên không đúng. Hãy hỏi nhà trường để lấy mã.'}, 403);
  const user = {id: crypto.randomUUID(), email: input.email, role};
  try {
    await c.env.DB.prepare('INSERT INTO users (id, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(user.id, user.email, await hashPassword(input.password), role, new Date().toISOString()).run();
  } catch (e) {
    if (/UNIQUE/i.test(String(e?.message))) return json(c, {error: 'Email này đã có tài khoản. Hãy đăng nhập.'}, 409);
    throw e;
  }
  await createSession(c, user);
  return json(c, sessionInfo(c.env, user), 201);
});

authRoutes.post('/login', async c => {
  const input = await credentials(c);
  if (!input) return json(c, {error: 'Email hoặc mật khẩu không đúng.'}, 401);
  if (!(await allowance(c.env.DB, 'auth:' + input.email, 'login', 20))) return json(c, {error: 'Thử quá nhiều lần. Hãy đợi một lúc.'}, 429);
  const row = await c.env.DB.prepare('SELECT id, email, password_hash, role FROM users WHERE email = ?').bind(input.email).first();
  const ok = await verifyPassword(input.password, row ? row.password_hash : await DUMMY_HASH);
  if (!row || !ok) return json(c, {error: 'Email hoặc mật khẩu không đúng.'}, 401);
  await createSession(c, row);
  return json(c, sessionInfo(c.env, row));
});

authRoutes.post('/logout', async c => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  deleteCookie(c, SESSION_COOKIE, {path: '/'});
  return json(c, {signedIn: false});
});
