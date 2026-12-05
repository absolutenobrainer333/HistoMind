// Bộ nhớ đệm câu trả lời theo độ tương đồng câu hỏi.
// Câu hỏi gần giống câu đã hỏi (cùng nhân vật, cùng giai đoạn, cùng phiên bản học liệu) dùng lại câu trả lời cũ:
// không gọi AI lần nữa, và vì lời nhập vai giống hệt nên giọng đọc cũng lấy từ bộ nhớ đệm giọng (tts_cache).
// So khớp trên tập "từ nội dung": bỏ dấu, bỏ từ xưng hô/ngữ khí, đồng nhất vài cách hỏi tương đương.
// Số (năm), từ phủ định, trước/sau và loại câu hỏi phải trùng khớp tuyệt đối (tránh nhầm "năm 1288" với "năm 938").

const PARTICLES = new Set(['a', 'ah', 'ha', 'nhi', 'nhe', 'vay', 'the', 'oi', 'xin', 'cho', 'con', 'chau', 'em', 'hoi', 'ong', 'ba', 'ngai', 'thua', 'da', 'ay',
  'lai', 'duoc', 'vao', 'co', 'la', 'thi', 'ma', 'nhung', 'cac', 'mot', 'nhu', 'cua', 'voi', 'ra', 've', 'di', 'roi', 'han', 'chu', 'kia', 'nay', 'ta', 'minh']);
// Từ phải trùng khớp tuyệt đối: phủ định, trước/sau, và loại câu hỏi (vì sao / khi nào / ở đâu / ra sao).
const STRICT = new Set(['khong', 'chua', 'chang', 'truoc', 'sau', 'visao', 'khinao', 'noinao', 'rasao']);
// Cách hỏi tương đương gộp thành một "từ" duy nhất (visao, khinao, noinao, rasao).
const PHRASES = [
  [/\b(?:tai sao|vi sao|ly do gi|ly do|nguyen nhan)\b/g, 'visao'],
  [/\b(?:bao gio|luc nao|khi nao|nam nao)\b/g, 'khinao'],
  [/\b(?:o dau|cho nao|noi nao)\b/g, 'noinao'],
  [/\b(?:nhu the nao|the nao|ra sao|nhu nao)\b/g, 'rasao'],
  [/\bla gi\b/g, '']
];

export const SIMILARITY_THRESHOLD = 0.85;
export const MIN_TOKENS = 3;
const SCAN_LIMIT = 400, KEEP_PER_SCOPE = 400;

export function questionTokens(text) {
  let t = String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
  for (const [pattern, to] of PHRASES) t = t.replace(pattern, to);
  return [...new Set(t.split(' ').filter(w => w && !PARTICLES.has(w)))].sort();
}

export function similarity(a, b) {
  if (!a.length || !b.length) return 0;
  const strict = w => /^\d+$/.test(w) || STRICT.has(w);
  const sa = new Set(a), sb = new Set(b);
  for (const w of sa) if (strict(w) && !sb.has(w)) return 0;
  for (const w of sb) if (strict(w) && !sa.has(w)) return 0;
  let shared = 0;
  for (const w of sa) if (sb.has(w)) shared++;
  return (2 * shared) / (sa.size + sb.size);
}

const scopeOf = (characterId, stageId, revision) => [characterId, stageId, String(revision)];

// Tìm câu trả lời đã lưu cho câu hỏi tương tự. Trả {entry, score} hoặc null.
export async function findSimilarAnswer(db, {characterId, stageId, revision, question}) {
  const tokens = questionTokens(question);
  if (tokens.length < MIN_TOKENS) return null;
  const {results} = await db.prepare('SELECT id, tokens, answer_json FROM answer_cache WHERE character_id = ? AND stage_id = ? AND revision = ? ORDER BY id DESC LIMIT ?')
    .bind(...scopeOf(characterId, stageId, revision), SCAN_LIMIT).all();
  let best = null;
  for (const row of results || []) {
    const score = similarity(tokens, row.tokens.split(' '));
    if (score >= SIMILARITY_THRESHOLD && (!best || score > best.score)) best = {row, score};
  }
  if (!best) return null;
  let entry;
  try { entry = JSON.parse(best.row.answer_json); } catch { return null; }
  await db.prepare('UPDATE answer_cache SET hits = hits + 1 WHERE id = ?').bind(best.row.id).run();
  return {entry, score: best.score};
}

export async function storeAnswer(db, {characterId, stageId, revision, question, entry}) {
  const tokens = questionTokens(question);
  if (tokens.length < MIN_TOKENS) return;
  const scope = scopeOf(characterId, stageId, revision);
  await db.prepare('INSERT INTO answer_cache (character_id, stage_id, revision, question, tokens, answer_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(...scope, question.slice(0, 1000), tokens.join(' '), JSON.stringify(entry), new Date().toISOString()).run();
  await db.prepare('DELETE FROM answer_cache WHERE character_id = ? AND stage_id = ? AND revision = ? AND id NOT IN (SELECT id FROM answer_cache WHERE character_id = ? AND stage_id = ? AND revision = ? ORDER BY id DESC LIMIT ?)')
    .bind(...scope, ...scope, KEEP_PER_SCOPE).run();
}
