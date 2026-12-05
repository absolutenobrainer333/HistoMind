// Chạy HistoMind trên Node bằng @hono/node-server, dữ liệu lưu SQLite tại data/histomind.sqlite.
// Biến môi trường (đọc thêm từ .env nếu có): PORT, HOST, DB_FILE, TEACHER_EMAILS, GEMINI_API_KEY,
// GEMINI_MODEL, TTS_URL, TRUST_PROXY (=1 khi đứng sau ngrok/reverse proxy HTTPS).
import fs from 'node:fs';
import {getRequestListener} from '@hono/node-server';
import http from 'node:http';
import app from '../dist/server/index.js';
import {openDatabase} from '../src/node-d1.js';

if (fs.existsSync('.env')) process.loadEnvFile('.env');

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';
const {DB, applied} = openDatabase(process.env.DB_FILE || 'data/histomind.sqlite');
if (applied.length) console.log('Đã áp dụng migration: ' + applied.join(', '));

const env = {};
for (const key of ['TEACHER_EMAILS', 'TEACHER_SIGNUP_CODE', 'GEMINI_API_KEY', 'GEMINI_MODEL', 'TTS_URL', 'TTS_VOICES', 'AUTH_MODE', 'REQUIRE_REVIEW', 'GEMINI_QUIZ_MODEL', 'GEMINI_THINKING_LEVEL', 'GEMINI_TIMEOUT_MS'])
  if (process.env[key]) env[key] = process.env[key];
env.DB = DB;
if (env.AUTH_MODE === 'platform') {
  console.error('AUTH_MODE=platform chỉ dùng sau gateway xác thực (Sites). Máy chủ Node không chạy chế độ này.');
  process.exit(1);
}

// Sau proxy HTTPS (ngrok), dựng URL theo X-Forwarded-Proto để kiểm tra Origin và cookie Secure đúng.
const trustProxy = process.env.TRUST_PROXY === '1';
const listener = getRequestListener((request) => app.fetch(request, env));
http.createServer((req, res) => {
  if (trustProxy && req.headers['x-forwarded-proto'] === 'https' && req.headers.host && req.url.startsWith('/'))
    req.url = 'https://' + req.headers.host + req.url;
  listener(req, res);
}).listen(PORT, HOST, () => console.log('HistoMind: http://' + HOST + ':' + PORT + (trustProxy ? ' (tin X-Forwarded-Proto)' : '')));
