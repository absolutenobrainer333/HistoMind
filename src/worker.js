// Ứng dụng HistoMind (Hono). Chạy được trên Cloudflare Worker (export default) và Node (scripts/serve.mjs).
import {Hono} from 'hono';
import ASSETS from 'virtual:assets';
import {identity, authRoutes, requestWithIdentity} from './auth.js';
import {libraryRoutes} from './library.js';
import {dialogueRoutes} from './dialogue.js';
import {productionRoutes} from './production.js';
import {classroomRoutes} from './classroom.js';
import {ttsRoutes} from './tts.js';
import {quizRoutes} from './quiz.js';
import {reviewRoutes} from './review.js';

const headers = {'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin'};
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; frame-src https://lms.vcmi.edu.vn https://thuvientinh.quangngai.gov.vn; object-src 'none'; base-uri 'self'; form-action 'self'";

// Các module nghiệp vụ: mỗi hàm trả Response nếu xử lý đường dẫn đó, ngược lại trả null.
const apiModules = [libraryRoutes, classroomRoutes, ttsRoutes, quizRoutes, reviewRoutes, productionRoutes, dialogueRoutes];

const app = new Hono();

app.use('*', identity);

app.route('/api/auth', authRoutes);

app.get('/api/status', c => new Response(JSON.stringify({enabled: Boolean(c.env?.GEMINI_API_KEY && c.env?.GEMINI_MODEL)}), {
  headers: {...headers, 'Content-Type': 'application/json; charset=utf-8'}
}));

app.all('/api/*', async (c, next) => {
  const request = requestWithIdentity(c), env = c.env || {};
  for (const routes of apiModules) {
    const response = await routes(request, env);
    if (response) return response;
  }
  await next();
});

app.all('*', c => {
  const asset = ASSETS[c.req.path === '/' ? '/index.html' : c.req.path];
  if (!asset) return new Response('Not found', {status: 404});
  if (!['GET', 'HEAD'].includes(c.req.method)) return new Response('Method not allowed', {status: 405});
  const body = asset.base64 ? Uint8Array.from(atob(asset.body), ch => ch.charCodeAt(0)) : asset.body;
  return new Response(c.req.method === 'HEAD' ? null : body, {headers: {...headers, 'Content-Type': asset.type, 'Content-Security-Policy': CSP}});
});

app.onError((err, c) => {
  console.error(err);
  return c.json({error: 'Lỗi máy chủ.'}, 500);
});

export default app;
