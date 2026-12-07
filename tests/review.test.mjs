import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../dist/server/index.js';
import {d1, migrate} from '../src/node-d1.js';
import {reviewShortCorrect, reviewGrade, reviewPublicSet} from '../src/review.js';

const bank = JSON.parse(fs.readFileSync('src/question-bank.json', 'utf8'));
const set = id => bank.sets.find(s => s.characterId === id);
const allCorrect = s => ({mc: s.mc.map(q => q.answer), tf: s.tf.map(q => q.statements.map(x => x.answer)), short: s.short.map(q => q.answer)});
const blank = s => ({mc: s.mc.map(() => null), tf: s.tf.map(q => q.statements.map(() => null)), short: s.short.map(() => null)});

test('Question bank: exactly the 5 character sets from the Word file, in order, each 20 + 5×4 + 10 with complete answers', () => {
  assert.deepEqual(bank.sets.map(s => s.characterId), ['hai-ba-trung', 'ly-cong-uan', 'tran-hung-dao', 'nguyen-trai', 'quang-trung']);
  assert.deepEqual(bank.sets.map(s => s.grade), [6, 7, 7, 7, 8]);
  for (const s of bank.sets) {
    assert.deepEqual(s.mc.map(q => q.number), Array.from({length: 20}, (_, i) => i + 1));
    assert.deepEqual(s.tf.map(q => q.number), [21, 22, 23, 24, 25]);
    assert.deepEqual(s.short.map(q => q.number), Array.from({length: 10}, (_, i) => i + 26));
    assert.ok(s.mc.every(q => q.options.length === 4 && Number.isInteger(q.answer)));
    assert.ok(s.tf.every(q => q.context && q.explanation && q.statements.length === 4 && q.statements.every(x => typeof x.answer === 'boolean')));
    assert.ok(s.short.every(q => q.answer && q.accepted[0] === q.answer));
    assert.ok(s.sources.every(x => x.url.startsWith('https://')));
  }
  assert.equal(set('hai-ba-trung').mc[0].question, 'Năm nào Hai Bà Trưng phát động khởi nghĩa chống ách đô hộ phương Bắc?');
  assert.equal(set('hai-ba-trung').mc[0].answer, 0);
  assert.equal(bank.sets.reduce((n, s) => n + s.mc.length + s.tf.length + s.short.length, 0), 175);
});

test('Short answers: tolerant matching with accepted alternatives, prefixes, numbers and unaccented typing', () => {
  const q = (cid, n) => set(cid).short.find(x => x.number === n);
  const ok = (cid, n, given) => reviewShortCorrect(q(cid, n), given).correct;
  assert.ok(ok('hai-ba-trung', 26, 'Trưng Trắc'));
  assert.ok(ok('hai-ba-trung', 26, '  trưng trắc. '));
  assert.ok(ok('hai-ba-trung', 28, 'thế kỷ I'));
  assert.ok(ok('hai-ba-trung', 28, 'Thế kỉ 1'));
  assert.ok(ok('hai-ba-trung', 28, '1'));
  assert.ok(ok('hai-ba-trung', 33, '3'));
  assert.ok(ok('hai-ba-trung', 34, 'độc lập'));
  assert.ok(ok('ly-cong-uan', 30, 'thế kỉ XI'));
  assert.ok(ok('ly-cong-uan', 30, '11'));
  assert.ok(ok('ly-cong-uan', 31, 'Thiên đô chiếu'));
  assert.deepEqual(reviewShortCorrect(q('hai-ba-trung', 29), 'me linh'), {correct: true, noAccent: true});
  assert.ok(!ok('hai-ba-trung', 29, 'Cổ Loa'));
  assert.ok(!ok('hai-ba-trung', 29, ''));
  assert.ok(!ok('hai-ba-trung', 33, '4 năm'));
});

test('Grading counts 50 equal units per set and reports parts and levels', () => {
  const s = set('ly-cong-uan');
  const full = reviewGrade(s, allCorrect(s));
  assert.deepEqual([full.correct, full.total, full.score10], [50, 50, 10]);
  assert.deepEqual(full.parts, {mc: {correct: 20, total: 20}, tf: {correct: 20, total: 20}, short: {correct: 10, total: 10}});
  assert.equal(Object.values(full.byLevel).reduce((n, l) => n + l.total, 0), 50);
  const none = reviewGrade(s, blank(s));
  assert.deepEqual([none.correct, none.score10], [0, 0]);
  const pub = reviewPublicSet(s), text = JSON.stringify(pub);
  for (const secret of ['"answer"', '"accepted"', '"explanation"']) assert.ok(!text.includes(secret), secret);
  assert.deepEqual(Object.keys(pub.short[0]).sort(), ['extended', 'level', 'number', 'question']);
});

function setup() {
  const raw = new DatabaseSync(':memory:'); migrate(raw);
  const env = {DB: d1(raw), TEACHER_EMAILS: 'teacher@example.com', AUTH_MODE: 'platform'};
  const call = async (path, who, body) => {
    const headers = {origin: 'https://school.test', 'content-type': 'application/json', ...(who ? {'oai-authenticated-user-id': who, 'oai-authenticated-user-email': who + '@example.com'} : {})};
    const r = await worker.fetch(new Request('https://school.test' + path, {method: body === undefined ? 'GET' : 'POST', headers, ...(body === undefined ? {} : {body: JSON.stringify(body)})}), env);
    return {status: r.status, data: await r.json()};
  };
  return {raw, call};
}

test('Review API: answers hidden before submitting, server grading, saved history per account, teacher-only statistics', async () => {
  const {raw, call} = setup();
  assert.equal((await call('/api/review')).status, 401);
  const list = await call('/api/review', 'an');
  assert.equal(list.data.sets.length, 5);
  assert.equal(list.data.sets[1].counts.tfStatements, 20);
  assert.equal(list.data.sets[1].attempts, 0);
  assert.equal(list.data.teacher, false);

  const opened = await call('/api/review/ly-cong-uan', 'an');
  assert.equal(opened.data.set.mc.length, 20);
  assert.ok(!JSON.stringify(opened.data).includes('"answer"'));
  assert.equal((await call('/api/review/khong-co', 'an')).status, 404);

  const s = set('ly-cong-uan');
  assert.equal((await call('/api/review/ly-cong-uan/submit', 'an', {answers: {mc: [0], tf: [], short: []}})).status, 400);
  const answers = allCorrect(s); answers.mc[0] = (answers.mc[0] + 1) % 4; answers.tf[0][0] = !answers.tf[0][0]; answers.short[0] = 'sai';
  const sent = await call('/api/review/ly-cong-uan/submit', 'an', {answers});
  assert.equal(sent.status, 200);
  assert.deepEqual([sent.data.correct, sent.data.total, sent.data.score10], [47, 50, 9.4]);
  assert.equal(sent.data.review.mc[0].correct, false);
  assert.equal(sent.data.review.mc[0].answer, s.mc[0].answer);
  assert.ok(sent.data.review.tf[0].explanation.length > 0);
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM review_attempts').get().n, 1);
  assert.match(raw.prepare('SELECT learner_code FROM review_attempts').get().learner_code, /^HS-[0-9A-F]{12}$/);

  await call('/api/review/ly-cong-uan/submit', 'an', {answers: allCorrect(s)});
  const after = await call('/api/review', 'an');
  assert.deepEqual([after.data.sets[1].attempts, after.data.sets[1].best], [2, 10]);
  const history = (await call('/api/review/ly-cong-uan', 'an')).data.attempts;
  assert.equal(history.length, 2);
  const old = history.find(a => a.score10 === 9.4);
  const detail = await call('/api/review/ly-cong-uan/attempts/' + old.id, 'an');
  assert.equal(detail.data.correct, 47);
  assert.deepEqual(detail.data.answers.short[0], 'sai');
  assert.equal((await call('/api/review/ly-cong-uan/attempts/' + old.id, 'binh')).status, 404);

  await call('/api/review/ly-cong-uan/submit', 'binh', {answers: blank(s)});
  assert.equal((await call('/api/review/ly-cong-uan/stats', 'an')).status, 403);
  const stats = await call('/api/review/ly-cong-uan/stats', 'teacher');
  assert.equal(stats.status, 200);
  assert.deepEqual([stats.data.attempts, stats.data.students], [3, 2]);
  assert.equal(stats.data.weakest.length, 8);
  // 3 câu/ý An làm sai lần đầu: chỉ 1 trong 3 lượt làm đúng.
  assert.equal(stats.data.weakest[0].rate, 33);
  assert.equal((await call('/api/review', 'teacher')).data.teacher, true);
});
