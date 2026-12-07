// Ôn tập: bộ đề cố định theo từng nhân vật (nhập từ file Word bằng scripts/import_question_bank.py).
// Máy chủ chỉ gửi câu hỏi; chấm khi học sinh nộp, lưu kết quả theo tài khoản, thống kê cho giáo viên.
import bank from './question-bank.json' with {type: 'json'};
import {teacherAccess, boundedJSON, allowance} from './production.js';

const LEVEL_NAMES = {biet: 'Biết', hieu: 'Hiểu', 'van-dung': 'Vận dụng'};
const json = (data, status = 200) => Response.json(data, {status, headers: {'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'}});
const findSet = id => bank.sets.find(s => s.characterId === id) || null;

// Mã học sinh giả danh, giống mục Lớp học.
async function learnerCode(user) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(user));
  return 'HS-' + [...new Uint8Array(digest)].slice(0, 6).map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
}

// Bản gửi cho học sinh: không có đáp án, giải thích hay đáp án chấp nhận.
export function reviewPublicSet(set) {
  return {
    characterId: set.characterId, title: set.title, grade: set.grade, focus: set.focus, note: bank.note, version: bank.version, sources: set.sources,
    mc: set.mc.map(({number, question, options, level, extended}) => ({number, question, options, level, extended})),
    tf: set.tf.map(({number, context, sources, statements, extended}) => ({number, context, sources, extended, statements: statements.map(({label, text, level}) => ({label, text, level}))})),
    short: set.short.map(({number, question, level, extended}) => ({number, question, level, extended}))
  };
}

// So khớp trả lời ngắn: bỏ qua hoa thường, dấu câu, khoảng trắng thừa; chấp nhận các cách viết trong danh sách
// đáp án, bỏ được tiền tố như "thế kỉ", "năm"; nếu học sinh gõ không dấu mà khớp thì vẫn tính đúng (đánh dấu noAccent).
const PREFIX = /^(thế kỉ|năm|nhà|chúa|thời|cuộc|trận)\s+/;
const norm = t => String(t ?? '').normalize('NFC').toLowerCase().replace(/kỷ/g, 'kỉ').replace(/[“”"'‘’.,;:!?()[\]–—-]/g, ' ').replace(/\s+/g, ' ').trim();
const plain = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
function variants(text) {
  const n = norm(text), list = [n], stripped = n.replace(PREFIX, '');
  if (stripped !== n) list.push(stripped);
  const number = n.match(/^(\d+)\s*(năm|tuổi|lần)?$/);
  if (number) list.push(number[1]);
  return list;
}
export function reviewShortCorrect(question, given) {
  if (!norm(given)) return {correct: false, noAccent: false};
  const expected = question.accepted.flatMap(variants), mine = variants(given);
  if (mine.some(x => expected.includes(x))) return {correct: true, noAccent: false};
  const expectedPlain = expected.map(plain);
  return mine.some(x => expectedPlain.includes(plain(x))) ? {correct: true, noAccent: true} : {correct: false, noAccent: false};
}

function validAnswers(set, answers) {
  if (!answers || typeof answers !== 'object') return false;
  const {mc, tf, short} = answers;
  if (!Array.isArray(mc) || mc.length !== set.mc.length || mc.some(a => a !== null && !(Number.isInteger(a) && a >= 0 && a <= 3))) return false;
  if (!Array.isArray(tf) || tf.length !== set.tf.length || tf.some((row, i) => !Array.isArray(row) || row.length !== set.tf[i].statements.length || row.some(a => a !== null && typeof a !== 'boolean'))) return false;
  if (!Array.isArray(short) || short.length !== set.short.length || short.some(a => a !== null && (typeof a !== 'string' || a.length > 200))) return false;
  return true;
}

// Chấm toàn bộ bộ đề; mỗi câu nhiều lựa chọn, mỗi ý đúng–sai, mỗi câu trả lời ngắn là một đơn vị bằng nhau.
export function reviewGrade(set, answers) {
  const results = [], parts = {mc: {correct: 0, total: 0}, tf: {correct: 0, total: 0}, short: {correct: 0, total: 0}}, byLevel = {};
  const count = (part, level, ok) => {
    results.push(ok); parts[part].total++; if (ok) parts[part].correct++;
    if (level) { byLevel[level] ??= {name: LEVEL_NAMES[level], correct: 0, total: 0}; byLevel[level].total++; if (ok) byLevel[level].correct++; }
  };
  const mc = set.mc.map((q, i) => { const chosen = answers.mc[i], correct = chosen === q.answer; count('mc', q.level, correct); return {number: q.number, chosen, answer: q.answer, correct}; });
  const tf = set.tf.map((q, i) => ({number: q.number, explanation: q.explanation, statements: q.statements.map((s, k) => { const chosen = answers.tf[i][k], correct = chosen === s.answer; count('tf', s.level, correct); return {label: s.label, chosen, answer: s.answer, correct}; })}));
  const short = set.short.map((q, i) => { const given = answers.short[i] ?? '', check = reviewShortCorrect(q, given); count('short', q.level, check.correct); return {number: q.number, given, answer: q.answer, accepted: q.accepted, note: q.note, correct: check.correct, noAccent: check.noAccent}; });
  const correct = results.filter(Boolean).length, total = results.length;
  return {correct, total, score10: Math.round(correct / total * 100) / 10, parts, byLevel, results, review: {mc, tf, short}};
}

export async function reviewRoutes(request, env) {
  const url = new URL(request.url), path = url.pathname;
  if (!/^\/api\/review(\/|$)/.test(path)) return null;
  const user = request.headers.get('oai-authenticated-user-id');
  if (!user) return json({error: 'Vui lòng đăng nhập để ôn tập.'}, 401);
  if (!env.DB) return json({error: 'Kho dữ liệu chưa sẵn sàng.'}, 503);
  const db = env.DB;
  try {
    if (path === '/api/review' && request.method === 'GET') {
      const rows = (await db.prepare('SELECT character_id, COUNT(*) AS attempts, MAX(score10) AS best, MAX(created_at) AS last_at FROM review_attempts WHERE user_id=? GROUP BY character_id').bind(user).all()).results;
      return json({title: bank.title, note: bank.note, version: bank.version, teacher: teacherAccess(request, env), sets: bank.sets.map(s => {
        const mine = rows.find(r => r.character_id === s.characterId);
        return {characterId: s.characterId, title: s.title, grade: s.grade, focus: s.focus, counts: {mc: s.mc.length, tf: s.tf.length, tfStatements: s.tf.reduce((n, q) => n + q.statements.length, 0), short: s.short.length}, attempts: mine?.attempts || 0, best: mine?.best ?? null, lastAt: mine?.last_at || null};
      })});
    }
    const m = path.match(/^\/api\/review\/([a-z-]+)(?:\/(submit|stats|attempts)(?:\/([A-Za-z0-9-]+))?)?$/);
    const set = m ? findSet(m[1]) : null;
    if (!m || !set) return json({error: 'Không tìm thấy bộ đề.'}, 404);
    if (!m[2] && request.method === 'GET') {
      const attempts = (await db.prepare('SELECT id, score10, correct, total, created_at FROM review_attempts WHERE user_id=? AND character_id=? ORDER BY created_at DESC LIMIT 20').bind(user, set.characterId).all()).results;
      return json({set: reviewPublicSet(set), attempts});
    }
    if (m[2] === 'submit' && request.method === 'POST') {
      if (request.headers.get('origin') !== url.origin) return json({error: 'Nguồn yêu cầu không hợp lệ.'}, 403);
      if (!request.headers.get('content-type')?.includes('application/json')) return json({error: 'Định dạng không hợp lệ.'}, 415);
      let body; try { body = await boundedJSON(request, 20000); } catch { return json({error: 'Dữ liệu không hợp lệ.'}, 400); }
      if (!validAnswers(set, body?.answers)) return json({error: 'Bài làm không hợp lệ.'}, 400);
      if (!await allowance(db, user, 'review', 60)) return json({error: 'Em đã nộp quá nhiều lần trong giờ này. Hãy thử lại sau.'}, 429);
      const graded = reviewGrade(set, body.answers), id = crypto.randomUUID(), now = new Date().toISOString();
      await db.prepare('INSERT INTO review_attempts (id,user_id,learner_code,character_id,bank_version,answers_json,results_json,correct,total,score10,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
        .bind(id, user, await learnerCode(user), set.characterId, bank.version, JSON.stringify(body.answers), JSON.stringify(graded.results), graded.correct, graded.total, graded.score10, now).run();
      const {results, ...result} = graded;
      return json({attemptId: id, createdAt: now, ...result});
    }
    if (m[2] === 'attempts' && m[3] && request.method === 'GET') {
      const row = await db.prepare('SELECT * FROM review_attempts WHERE id=? AND user_id=? AND character_id=?').bind(m[3], user, set.characterId).first();
      if (!row) return json({error: 'Không tìm thấy lần làm bài.'}, 404);
      const answers = JSON.parse(row.answers_json), {results, ...result} = reviewGrade(set, answers);
      return json({attemptId: row.id, createdAt: row.created_at, answers, outdated: row.bank_version !== bank.version, ...result});
    }
    if (m[2] === 'stats' && request.method === 'GET') {
      if (!teacherAccess(request, env)) return json({error: 'Chỉ giáo viên xem được thống kê.'}, 403);
      const rows = (await db.prepare('SELECT learner_code, results_json, score10 FROM review_attempts WHERE character_id=? AND bank_version=? ORDER BY created_at DESC LIMIT 5000').bind(set.characterId, bank.version).all()).results;
      const units = [...set.mc.map(q => ({label: 'Câu ' + q.number, level: q.level})), ...set.tf.flatMap(q => q.statements.map(s => ({label: 'Câu ' + q.number + s.label + ')', level: s.level}))), ...set.short.map(q => ({label: 'Câu ' + q.number, level: q.level}))];
      const hits = units.map(() => 0);
      for (const r of rows) JSON.parse(r.results_json).forEach((ok, i) => { if (ok && i < hits.length) hits[i]++; });
      const n = rows.length, levels = {};
      units.forEach((u, i) => { if (!u.level) return; levels[u.level] ??= {name: LEVEL_NAMES[u.level], correct: 0, total: 0}; levels[u.level].correct += hits[i]; levels[u.level].total += n; });
      return json({attempts: n, students: new Set(rows.map(r => r.learner_code)).size, average: n ? Math.round(rows.reduce((s, r) => s + r.score10, 0) / n * 10) / 10 : null, byLevel: levels,
        weakest: n ? units.map((u, i) => ({label: u.label, level: LEVEL_NAMES[u.level] || null, rate: Math.round(hits[i] / n * 100)})).sort((a, b) => a.rate - b.rate).slice(0, 8) : []});
    }
    return json({error: 'Không tìm thấy chức năng.'}, 404);
  } catch (error) {
    console.error('review_error', error?.message);
    return json({error: 'Chưa xử lý được bài ôn tập. Vui lòng thử lại.'}, 503);
  }
}
