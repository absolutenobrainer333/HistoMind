// Máy chủ DEMO chạy thử trên máy cá nhân. Không dùng để triển khai.
// - D1 giả lập bằng SQLite (node:sqlite), lưu ở demo-data/.
// - Giả lập đăng nhập: chọn tài khoản demo tại /demo (cookie), máy chủ tự gắn header danh tính.
// - Lần chạy đầu tự tạo dữ liệu: công bố 5 hồ sơ học liệu, 1 lớp, 2 học sinh, 2 nhiệm vụ.
// Chạy: npm run demo   (thêm -- --reset để xóa dữ liệu demo và tạo lại)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import worker from '../dist/server/index.js';
import {seedPackage} from '../src/library-seed.js';
import {characters} from '../src/characters.js';

const PORT = Number(process.env.DEMO_PORT || 4174);
const DATA_DIR = 'demo-data';
const DB_FILE = path.join(DATA_DIR, 'histomind-demo.sqlite');
const TEACHER_EMAIL = 'giaovien@demo.local';
const ACCOUNTS = {
  teacher: {id: 'demo-giaovien', email: TEACHER_EMAIL, label: 'Cô Lan (giáo viên)'},
  an: {id: 'demo-hs-an', email: 'hs-an@demo.local', label: 'Học sinh An'},
  binh: {id: 'demo-hs-binh', email: 'hs-binh@demo.local', label: 'Học sinh Bình'}
};

// ---- Biến môi trường: đọc .env nếu có (chỉ cho demo) ----
// Đọc .env ở thư mục gốc, sau đó src/.env (giá trị ở thư mục gốc được ưu tiên).
function loadDotEnv() {
  const out = {};
  for (const file of ['src/.env', '.env']) {
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && m[2]) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
  return out;
}
const fileEnv = loadDotEnv();
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || fileEnv.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || fileEnv.GEMINI_MODEL || '';
const TTS_URL = process.env.TTS_URL || fileEnv.TTS_URL || 'http://127.0.0.1:8765';

// ---- D1 giả lập ----
if (process.argv.includes('--reset')) fs.rmSync(DATA_DIR, {recursive: true, force: true});
fs.mkdirSync(DATA_DIR, {recursive: true});
const fresh = !fs.existsSync(DB_FILE);
const sql = new DatabaseSync(DB_FILE);
// Chạy tệp migration SQL (nhiều câu lệnh) bằng API DatabaseSync của SQLite — không liên quan tới shell.
const runSqlScript = text => sql['exec'](text);
if (fresh) for (const f of ['0000_submissions', '0001_classroom', '0002_reviewed_library', '0003_quiz']) runSqlScript(fs.readFileSync('drizzle/' + f + '.sql', 'utf8'));
else if (!sql.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='quiz_attempts'").get()) runSqlScript(fs.readFileSync('drizzle/0003_quiz.sql', 'utf8'));
// Giả lập API D1: prepare(q).bind(...).first/all/run, và prepare(q).first/all/run khi không có tham số.
const statement = (q, a = []) => ({
  first: async () => sql.prepare(q).get(...a) || null,
  all: async () => ({results: sql.prepare(q).all(...a)}),
  run: async () => ({meta: {changes: Number(sql.prepare(q).run(...a).changes)}})
});
const DB = {prepare: q => ({...statement(q), bind: (...a) => statement(q, a)})};
const env = {AUTH_MODE: 'platform', DB, TEACHER_EMAILS: TEACHER_EMAIL, TTS_URL, ...(GEMINI_API_KEY && GEMINI_MODEL ? {GEMINI_API_KEY, GEMINI_MODEL} : {})};

// ---- Gọi Worker với danh tính demo ----
const ORIGIN = 'http://127.0.0.1:' + PORT;
async function callAs(account, pathname, body) {
  const a = ACCOUNTS[account];
  const r = await worker.fetch(new Request(ORIGIN + pathname, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {origin: ORIGIN, 'content-type': 'application/json', 'oai-authenticated-user-id': a.id, 'oai-authenticated-user-email': a.email},
    ...(body === undefined ? {} : {body: JSON.stringify(body)})
  }), env);
  const data = await r.json();
  if (!r.ok) throw Error(pathname + ': ' + (data.error || r.status));
  return data;
}

// ---- Dữ liệu khởi tạo (chỉ lần đầu) ----
async function seed() {
  for (const c of characters) {
    const pkg = seedPackage(c.id);
    pkg.editorNote = 'DEMO: tự động đánh dấu đã đối chiếu để chạy thử. Chưa được giáo viên thật kiểm duyệt.';
    pkg.sources.forEach(s => { s.reviewed = true; });
    const draft = await callAs('teacher', '/api/library/draft?character=' + c.id, {revision: 0, package: pkg});
    await callAs('teacher', '/api/library/approve?character=' + c.id, {revision: draft.revision, note: 'Duyệt tự động cho bản demo', confirm: true});
  }
  const cls = await callAs('teacher', '/api/classes', {name: 'Lớp 10A1 (demo)'});
  await callAs('an', '/api/classes/join', {code: cls.joinCode});
  await callAs('binh', '/api/classes/join', {code: cls.joinCode});
  await callAs('teacher', '/api/assignments', {
    classId: cls.id, characterId: 'ly-cong-uan', dueAt: null, quiz: await demoQuiz('ly-cong-uan'),
    title: 'Vì sao Lý Công Uẩn dời đô?',
    instructions: 'Đọc tư liệu, trò chuyện với Lý Công Uẩn (hỏi ít nhất 3 câu) rồi làm quiz.'
  });
  await callAs('teacher', '/api/assignments', {
    classId: cls.id, characterId: 'tran-hung-dao', dueAt: new Date(Date.now() + 60_000).toISOString(), quiz: await demoQuiz('tran-hung-dao'),
    title: 'Điều kiện của chiến thắng Bạch Đằng (hạn 1 phút, thử nộp muộn)',
    instructions: 'Chờ quá 1 phút rồi nộp quiz để thấy hệ thống ghi nhận nộp muộn.'
  });
}

// Quiz cho 2 nhiệm vụ mẫu: có AI thì để AI tạo (như giáo viên bấm), không có thì dùng đề viết tay từ tư liệu khởi tạo.
const q = (question, options, explanation, evidenceIds) => ({question, options, answer: 0, explanation, evidenceIds});
const DEMO_QUIZZES = {
  'ly-cong-uan': [
    q('Năm 1010, Lý Công Uẩn dời kinh đô từ đâu đến đâu?', ['Từ Hoa Lư đến Đại La', 'Từ Đại La đến Hoa Lư', 'Từ Cổ Loa đến Hoa Lư', 'Từ Hoa Lư đến Phú Xuân'], 'Nguồn S1 ghi Lý Công Uẩn chuyển kinh đô từ Hoa Lư đến Đại La.', ['S1-P1']),
    q('Sau khi dời đô, Đại La được đổi tên thành gì?', ['Thăng Long', 'Hoa Lư', 'Cổ Loa', 'Phú Xuân'], 'Nguồn S1 và S2 đều gắn việc dời đô với tên gọi Thăng Long.', ['S1-P1', 'S2-P1']),
    q('Theo phần Chiếu dời đô được bài viết S1 dẫn lại, Đại La có lợi thế gì?', ['Vị trí trung tâm, địa hình rộng và bằng phẳng', 'Núi cao hiểm trở, khó tiến vào', 'Nằm sát biển, tiện buôn bán với nước ngoài', 'Xa các vùng dân cư đông đúc'], 'S1 nhấn mạnh vị trí trung tâm, địa hình rộng, bằng phẳng và lợi thế hội tụ.', ['S1-P1']),
    q('Nguồn S2 thuộc loại tư liệu nào?', ['Phần giới thiệu một triển lãm hiện đại', 'Lời kể trực tiếp của người dân thời đó', 'Bản gốc Chiếu dời đô', 'Nhật ký riêng của Lý Công Uẩn'], 'S2 là phần giới thiệu triển lãm, không cung cấp lời kể trực tiếp của người dân.', ['S2-P1']),
    q('Theo bài nghiên cứu của GS. Phan Huy Lê, thành đất quanh kinh thành được đắp vào năm nào?', ['1014', '1009', '1010', '1020'], 'Nguồn LY3 ghi việc đắp thành đất năm 1014, sau sự kiện dời đô.', ['LY3-P1']),
    q('Vì sao không thể khẳng định mọi người dân thời đó đều đồng ý dời đô?', ['Vì các nguồn hiện có không ghi ý kiến của mọi người dân', 'Vì nguồn ghi rằng người dân phản đối', 'Vì không có nguồn nào nói về việc dời đô', 'Vì việc dời đô không diễn ra'], 'Giới hạn của S1 nêu rõ văn bản thể hiện lập luận của người ban chiếu, không đại diện cho mọi người dân.', ['S1-P1'])
  ],
  'tran-hung-dao': [
    q('Chiến thắng Bạch Đằng trong hồ sơ này diễn ra năm nào?', ['1288', '938', '981', '1258'], 'Nguồn THD1 nói về chiến thắng Bạch Đằng năm 1288.', ['THD1-P1']),
    q('Ngoài Trần Quốc Tuấn, nguồn THD1 nêu vai trò chỉ huy của những ai?', ['Trần Thánh Tông và Trần Nhân Tông', 'Lê Lợi và Nguyễn Trãi', 'Lý Công Uẩn và Lý Thường Kiệt', 'Quang Trung và Ngô Thì Nhậm'], 'THD1 nêu vai trò chỉ huy của Trần Quốc Tuấn cùng Trần Thánh Tông và Trần Nhân Tông.', ['THD1-P1']),
    q('Hình tái hiện trên bộ tem mô tả điều kiện tự nhiên nào?', ['Thủy triều rút', 'Bão lớn', 'Hạn hán kéo dài', 'Sương mù dày đặc'], 'Hình tái hiện mô tả bãi cọc và thủy triều rút.', ['THD1-P1']),
    q('Hình tái hiện mô tả vật cản nào trên sông?', ['Bãi cọc', 'Xích sắt chắn sông', 'Thuyền đắm', 'Tường thành'], 'THD1 mô tả bãi cọc trong hình tái hiện trận đánh.', ['THD1-P1']),
    q('Nên hiểu hình trên bộ tem như thế nào?', ['Là hình tái hiện hiện đại, không phải hình ghi lại trận đánh', 'Là bức vẽ do người dự trận thực hiện', 'Là ảnh chụp trận đánh', 'Là bản đồ gốc của nhà Trần'], 'THD1 là bài giới thiệu bộ tem; hình trên tem là tái hiện hiện đại.', ['THD1-P1']),
    q('Nguồn THD1 do đơn vị nào đăng?', ['Báo Chính phủ', 'Bảo tàng Lịch sử Quốc gia', 'NXB Giáo dục Việt Nam', 'Khoa Lịch sử, ĐH KHXH&NV'], 'THD1 là bài của Báo Chính phủ.', ['THD1-P1'])
  ]
};
async function demoQuiz(characterId) {
  if (env.GEMINI_API_KEY) {
    try { const {quiz} = await callAs('teacher', '/api/quiz/generate', {characterId, count: 8}); console.log('Quiz mẫu cho ' + characterId + ': AI tạo ' + quiz.questions.length + ' câu.'); return quiz; }
    catch (e) { console.log('AI chưa tạo được quiz mẫu cho ' + characterId + ' (' + e.message + '), dùng đề viết tay.'); }
  }
  return {questions: DEMO_QUIZZES[characterId].map(x => {
    const order = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
    return {...x, options: order.map(k => x.options[k]), answer: order.indexOf(x.answer)};
  })};
}
if (fresh) {
  try { await seed(); console.log('Đã tạo dữ liệu demo.'); }
  catch (e) { console.error('Tạo dữ liệu demo thất bại:', e.message); sql.close(); fs.rmSync(DATA_DIR, {recursive: true, force: true}); process.exit(1); }
}
const joinCode = sql.prepare('SELECT join_code FROM classrooms ORDER BY created_at LIMIT 1').get()?.join_code || '(chưa có)';

// ---- Trang chọn tài khoản ----
const esc = s => String(s).replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[ch]));
function demoPage(current) {
  const items = Object.entries(ACCOUNTS).map(([k, a]) =>
    `<li><a class="${current === k ? 'on' : ''}" href="/demo/login?as=${k}">${esc(a.label)}</a> <small>${esc(a.email)}</small></li>`).join('');
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>HistoMind — Demo</title>
<style>body{font:16px/1.6 Arial,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;color:#243c31;background:#f6f5ef}h1{margin-bottom:4px}
ul{padding:0;list-style:none}li{margin:10px 0}a{color:#284c3b}li a{display:inline-block;padding:10px 16px;border:1px solid #284c3b;border-radius:6px;text-decoration:none;min-width:220px}
li a.on{background:#284c3b;color:#fff}code{background:#e9eee3;padding:2px 6px;border-radius:4px}.box{background:#fffef9;border:1px solid #dcded3;padding:14px 18px;border-radius:6px;margin:18px 0}small{color:#647065}</style></head>
<body><h1>HistoMind — bản demo chạy thử</h1><p><small>Chỉ chạy trên máy này. Đăng nhập là giả lập; học liệu được duyệt tự động để thử nghiệm.</small></p>
<h2>Chọn tài khoản</h2><ul>${items}<li><a href="/demo/logout">Chưa đăng nhập</a> <small>xem hệ thống chặn khi chưa đăng nhập</small></li></ul>
<div class="box"><strong>Lớp có sẵn:</strong> Lớp 10A1 (demo) · mã tham gia <code>${esc(joinCode)}</code><br>
<strong>AI:</strong> ${env.GEMINI_API_KEY ? 'Gemini đã bật (' + esc(GEMINI_MODEL) + ')' : 'Chưa có khóa Gemini — dùng chế độ “Đọc dẫn chứng”. Thêm GEMINI_API_KEY và GEMINI_MODEL vào tệp .env rồi chạy lại để thử Gemini.'}</div>
<div class="box"><strong>Gợi ý thử:</strong><ol>
<li><b>Học sinh An</b>: chọn nhân vật → đổi giai đoạn → Đối thoại (bấm câu hỏi gợi ý, bấm Nghe để nghe giọng nhân vật).</li>
<li><b>Học sinh An</b>: mục Quiz → mở “Vì sao Lý Công Uẩn dời đô?” → chọn đáp án → Nộp bài → xem điểm và giải thích.</li>
<li><b>Cô Lan</b>: Lớp học → Giao nhiệm vụ → chọn nhân vật để AI tạo quiz → sửa nếu cần → Giao. Mở nhiệm vụ để xem điểm, cho làm lại, xuất CSV. Dành cho giáo viên → Biên tập và duyệt học liệu.</li>
<li>Thu hồi một hồ sơ bằng tài khoản giáo viên, rồi đổi sang học sinh để thấy đối thoại bị khóa.</li>
<li>Hỏi vượt mốc thời gian, ví dụ “Năm 1288 có gì?” với Lý Công Uẩn, để thấy hệ thống chặn.</li></ol></div>
<p><a href="/">→ Vào ứng dụng</a></p></body></html>`;
}

// ---- Máy chủ HTTP ----
const getCookie = (req, name) => (req.headers.cookie || '').split(';').map(s => s.trim().split('=')).find(([k]) => k === name)?.[1];
const BANNER_CSS = '\n.account-chip{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:var(--bg);color:var(--ink);text-decoration:none;font-size:13px;line-height:1.3}.account-chip:hover{background:var(--primary-tint)}.account-avatar{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:var(--primary);color:#fff;font-weight:600;flex:none}.account-chip strong{display:block;font-weight:500}.account-chip small{display:block;color:var(--muted);font-size:12px}.account-tag{margin-left:auto;padding:1px 6px;border-radius:4px;background:var(--accent-tint);color:#8A2F22;font-size:11px;font-weight:600}@media (max-width:820px){.account-chip{padding:4px 8px}.account-chip small,.account-tag{display:none}}\n';
const HOP = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'host', 'content-length']);

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://' + (req.headers.host || '127.0.0.1:' + PORT));
    const who = ACCOUNTS[getCookie(req, 'demo_user')] ? getCookie(req, 'demo_user') : null;
    if (url.pathname === '/demo') { res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}); return res.end(demoPage(who)); }
    if (url.pathname === '/demo/login' && ACCOUNTS[url.searchParams.get('as')]) {
      const next = url.searchParams.get('next') || '/';
      const target = /^\/(?!\/)[^\s\\]*$/.test(next) ? next : '/';
      res.writeHead(302, {'Set-Cookie': 'demo_user=' + url.searchParams.get('as') + '; Path=/; HttpOnly; SameSite=Lax', Location: target}); return res.end();
    }
    if (url.pathname === '/demo/logout') { res.writeHead(302, {'Set-Cookie': 'demo_user=; Path=/; Max-Age=0', Location: '/'}); return res.end(); }

    let body = Buffer.alloc(0);
    if (!['GET', 'HEAD'].includes(req.method)) { const chunks = []; for await (const c of req) chunks.push(c); body = Buffer.concat(chunks); }
    const headers = {};
    for (const [k, v] of Object.entries(req.headers)) if (!HOP.has(k) && !k.startsWith('oai-')) headers[k] = Array.isArray(v) ? v.join(', ') : v;
    if (who) { headers['oai-authenticated-user-id'] = ACCOUNTS[who].id; headers['oai-authenticated-user-email'] = ACCOUNTS[who].email; }
    const response = await worker.fetch(new Request(url.origin + url.pathname + url.search, {method: req.method, headers, ...(body.length ? {body} : {})}), env);

    let out = Buffer.from(await response.arrayBuffer());
    const outHeaders = Object.fromEntries(response.headers);
    // Gắn nút "đổi tài khoản" vào trang (thẻ <a> thuần, không cần script, hợp CSP hiện có).
    if ((url.pathname === '/' || url.pathname === '/index.html') && response.ok) {
      const label = who ? ACCOUNTS[who].label : 'Chưa đăng nhập';
      const initial = who ? esc(label.replace(/\s*\(.*\)/, '').trim().split(/\s+/).pop()[0].toUpperCase()) : '?';
      out = Buffer.from(out.toString('utf8').replace('<div class="side-bottom">', `<div class="side-bottom"><a class="account-chip" href="/demo" title="Đổi tài khoản thử nghiệm"><span class="account-avatar" aria-hidden="true">${initial}</span><span><strong>${esc(label)}</strong><small>Đổi tài khoản</small></span><span class="account-tag">Demo</span></a>`));
    }
    if (url.pathname === '/styles.css' && response.ok) out = Buffer.concat([out, Buffer.from(BANNER_CSS)]);
    delete outHeaders['content-length'];
    res.writeHead(response.status, outHeaders);
    res.end(req.method === 'HEAD' ? undefined : out);
  } catch (e) {
    console.error(e);
    res.writeHead(500, {'Content-Type': 'text/plain; charset=utf-8'}); res.end('Lỗi máy chủ demo: ' + e.message);
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log('HistoMind demo: http://127.0.0.1:' + PORT + '/demo');
  console.log('Mã lớp demo: ' + joinCode + ' · AI: ' + (env.GEMINI_API_KEY ? 'Gemini (' + GEMINI_MODEL + ')' : 'tắt (dùng Đọc dẫn chứng)'));
});
