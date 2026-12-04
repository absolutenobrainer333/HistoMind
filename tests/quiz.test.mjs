import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import app from '../dist/server/index.js';
// Các kiểm thử này mô phỏng danh tính do nền tảng gắn (AUTH_MODE=platform); đăng nhập riêng xem tests/auth.test.mjs.
const worker={fetch:(request,env={})=>app.fetch(request,{AUTH_MODE:'platform',...env})};
import {seedPackage} from '../src/library-seed.js';
import {eligibleEvidence} from '../src/library.js';
import {quizCheckQuestion,quizQuality,quizGrounded,quizValidate,quizShuffle,quizGrade,quizPublic,quizReview} from '../src/quiz.js';

const good = i => ({question: 'Câu ' + i + ': Nguyễn Trãi soạn Bình Ngô đại cáo thay lời ai?', options: ['Lê Lợi', 'Trần Hưng Đạo ' + i, 'Quang Trung', 'Lý Công Uẩn'], answer: 0, explanation: 'Theo NT1, văn bản được soạn thay lời Lê Lợi.', evidenceIds: ['NT1-P1']});
const quiz8 = () => ({questions: Array.from({length: 8}, (_, i) => good(i + 1))});

test('Quiz core: structure checks, grounding checks, shuffle keeps the answer, grading and answer hiding', () => {
  assert.equal(quizCheckQuestion(good(1)), null);
  assert.match(quizCheckQuestion({...good(1), options: ['A', 'B', 'C']}), /4 lựa chọn/);
  assert.match(quizCheckQuestion({...good(1), options: ['Lê Lợi', 'lê lợi', 'C', 'D']}), /trùng/);
  assert.match(quizCheckQuestion({...good(1), answer: 4}), /đáp án/);
  assert.equal(quizQuality(good(1)), null);
  assert.match(quizQuality({...good(1), question: 'Ai la nguoi soan Binh Ngo dai cao?', options: ['Le Loi', 'Tran Hung Dao', 'Quang Trung', 'Ly Cong Uan'], explanation: 'Theo NT1.'}), /dấu/);
  assert.match(quizQuality({...good(1), question: 'Mã định danh của đoạn tư liệu là gì?', options: ['HBT1-P1', 'HBT2-P2', 'KNG-40', 'HN-01']}), /mã đoạn/);
  const {stage, evidence} = eligibleEvidence(seedPackage('nguyen-trai'));
  assert.equal(quizGrounded(good(1), evidence, stage.cutoff), null);
  assert.match(quizGrounded({...good(1), evidenceIds: ['FAKE-P1']}, evidence, stage.cutoff), /không có trong học liệu/);
  assert.match(quizGrounded({...good(1), question: 'Năm 1789 có sự kiện gì?'}, evidence, stage.cutoff), /mốc thời gian/);
  assert.match(quizGrounded({...good(1), explanation: 'Văn bản ra đời năm 1427.'}, evidence, stage.cutoff), /1427/);
  assert.match(quizGrounded({...good(1), explanation: 'Có câu “Ta là người bịa ra”.'}, evidence, stage.cutoff), /ngoặc kép/);
  assert.match(quizGrounded({...good(1), evidenceIds: []}, evidence, stage.cutoff), /căn cứ/);
  let seed = 0; const rand = () => [0.9, 0.1, 0.5][seed++ % 3];
  const shuffled = quizShuffle(good(1), rand);
  assert.equal(shuffled.options[shuffled.answer], 'Lê Lợi');
  assert.notDeepEqual(shuffled.options, good(1).options);
  assert.throws(() => quizValidate({questions: [good(1)]}), /từ 5 đến 10/);
  assert.throws(() => quizValidate({questions: [...quiz8().questions, good(9), good(10), good(11)]}), /từ 5 đến 10/);
  const q = quizValidate(quiz8());
  assert.deepEqual(q.questions.map(x => x.id), ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8']);
  assert.deepEqual(quizGrade(q, [0, 0, 0, 0, 0, 0, 0, 1]), {score: 7, total: 8});
  assert.throws(() => quizGrade(q, [0, 0]), /tất cả/);
  const pub = JSON.stringify(quizPublic(q));
  assert.ok(!pub.includes('"answer"') && !pub.includes('explanation') && !pub.includes('evidenceIds'));
  assert.equal(quizReview(q, [1, 0, 0, 0, 0, 0, 0, 0]).questions[0].correct, false);
});

function setup(extraEnv = {}) {
  const sql = new DatabaseSync(':memory:');
  const runSqlScript = text => sql['exec'](text); // chạy tệp migration bằng API SQLite
  for (const f of ['0000_submissions', '0001_classroom', '0002_reviewed_library', '0003_quiz']) runSqlScript(fs.readFileSync('drizzle/' + f + '.sql', 'utf8'));
  const pkg = JSON.stringify(seedPackage('nguyen-trai'));
  sql.prepare("INSERT INTO content_packages(character_id,revision,draft_json,published_json,published_revision,actor_id,action,updated_at) VALUES('nguyen-trai',1,?,?,1,'t','approve','2026-12-01')").run(pkg, pkg);
  const DB = {prepare: q => ({bind: (...a) => ({first: async () => sql.prepare(q).get(...a) || null, all: async () => ({results: sql.prepare(q).all(...a)}), run: async () => ({meta: {changes: Number(sql.prepare(q).run(...a).changes)}})})})};
  const env = {DB, TEACHER_EMAILS: 'teacher@example.com,other@example.com', GEMINI_API_KEY: 'k', ...extraEnv};
  const call = async (path, who, body) => {
    const r = await worker.fetch(new Request('https://school.test' + path, {method: body === undefined ? 'GET' : 'POST', headers: {origin: 'https://school.test', 'content-type': 'application/json', 'oai-authenticated-user-id': who, 'oai-authenticated-user-email': who + '@example.com'}, ...(body === undefined ? {} : {body: JSON.stringify(body)})}), env);
    return {status: r.status, data: await r.json()};
  };
  return {sql, call};
}
async function classWithQuiz(call, sql, extra = {}) {
  const cls = (await call('/api/classes', 'teacher', {name: 'Lớp A'})).data;
  await call('/api/classes/join', 'student', {code: cls.joinCode});
  const created = await call('/api/assignments', 'teacher', {classId: cls.id, title: 'Quiz Nguyễn Trãi', instructions: 'Làm quiz.', characterId: 'nguyen-trai', quiz: quiz8(), ...extra});
  return {cls, created, id: created.data.id};
}

test('Assignment quiz API: answers hidden before submitting, server grading, one attempt, reopen, late flag, closed class, permissions', async () => {
  const {sql, call} = setup();
  const {cls, created, id} = await classWithQuiz(call, sql);
  assert.equal(created.status, 201);
  const bad = await call('/api/assignments', 'teacher', {classId: cls.id, title: 'x', instructions: 'y', characterId: 'nguyen-trai', quiz: {questions: [good(1)]}});
  assert.equal(bad.status, 400);
  const stored = JSON.parse(sql.prepare('SELECT quiz_json FROM assignments WHERE id=?').get(id).quiz_json);
  assert.equal(stored.sources['NT1-P1'].title.length > 0, true);

  const before = await call('/api/assignments/' + id, 'student');
  assert.equal(before.data.quiz.total, 8);
  assert.ok(!JSON.stringify(before.data).includes('"answer"'));
  assert.ok(!JSON.stringify(before.data).includes('quiz_json'));
  const list = await call('/api/classes/' + cls.id, 'student');
  assert.ok(!JSON.stringify(list.data).includes('quiz_json'));
  assert.equal(list.data.assignments[0].hasQuiz, true);
  assert.equal(list.data.assignments[0].myStatus, 'empty');

  assert.equal((await call('/api/assignments/' + id + '/quiz', 'student', {answers: [0, 0]})).status, 400);
  assert.equal((await call('/api/assignments/' + id + '/quiz', 'outsider', {answers: Array(8).fill(0)})).status, 404);
  const answers = stored.questions.map((q, i) => i === 0 ? (q.answer + 1) % 4 : q.answer);
  const sent = await call('/api/assignments/' + id + '/quiz', 'student', {answers});
  assert.equal(sent.status, 200);
  assert.deepEqual([sent.data.score, sent.data.total, sent.data.late], [7, 8, false]);
  assert.equal(sent.data.review.questions[0].correct, false);
  assert.equal((await call('/api/assignments/' + id + '/quiz', 'student', {answers: stored.questions.map(q => q.answer)})).status, 409);
  assert.equal((await call('/api/assignments/' + id + '/submit', 'student', {initial: '', evidence: '', perspectives: '', conclusion: 'tự luận'})).status, 409);

  const after = await call('/api/assignments/' + id, 'student');
  assert.equal(after.data.attempt.score, 7);
  assert.equal(after.data.quiz.questions[0].chosen, answers[0]);
  assert.equal((await call('/api/classes/' + cls.id, 'student')).data.assignments[0].myScore, 7);

  assert.equal((await call('/api/assignments/' + id + '/attempts', 'student')).status, 403);
  assert.equal((await call('/api/assignments/' + id + '/attempts', 'other')).status, 404);
  const results = await call('/api/assignments/' + id + '/attempts', 'teacher');
  assert.equal(results.data.total, 1);
  assert.deepEqual(results.data.attempts[0].answers, answers);
  const attempt = results.data.attempts[0];
  assert.equal((await call('/api/attempts/' + attempt.id + '/reopen', 'student', {revision: attempt.revision})).status, 403);
  assert.equal((await call('/api/attempts/' + attempt.id + '/reopen', 'teacher', {revision: 99})).status, 409);
  assert.equal((await call('/api/attempts/' + attempt.id + '/reopen', 'teacher', {revision: attempt.revision})).status, 200);
  assert.equal((await call('/api/classes/' + cls.id, 'student')).data.assignments[0].myStatus, 'quiz_reopened');
  const resent = await call('/api/assignments/' + id + '/quiz', 'student', {answers: stored.questions.map(q => q.answer)});
  assert.equal(resent.data.score, 8);

  sql.prepare("UPDATE assignments SET due_at='2000-01-01T00:00:00.000Z' WHERE id=?").run(id);
  await call('/api/classes/join', 'student2', {code: cls.joinCode});
  assert.equal((await call('/api/assignments/' + id + '/quiz', 'student2', {answers: Array(8).fill(0)})).data.late, true);
  await call('/api/classes/' + cls.id + '/archive', 'teacher', {archived: true});
  await call('/api/classes/join', 'student3', {code: cls.joinCode});
  assert.equal((await call('/api/assignments/' + id + '/quiz', 'student2', {answers: Array(8).fill(0)})).status, 409);
});

test('Quiz generation: teachers only, invalid AI questions are dropped, one retry, clear error when too few remain', async () => {
  const original = globalThis.fetch;
  try {
    const {call} = setup();
    let calls = 0, lastBody;
    const reply = questions => Response.json({candidates: [{content: {parts: [{text: JSON.stringify({questions})}]}}]});
    globalThis.fetch = async (url, options) => {
      calls++; lastBody = JSON.parse(options.body);
      // Lần 1: 4 câu hợp lệ + 3 câu sai. Lần 2: lặp lại 1 câu cũ (bị loại vì trùng) và 1 câu mới.
      return calls === 1
        ? reply([good(1), good(2), {...good(3), evidenceIds: ['FAKE']}, {...good(4), question: 'Năm 1789 thì sao?'}, good(5), good(6), {...good(7), options: ['a', 'a', 'b', 'c']}])
        : reply([good(1), good(8)]);
    };
    assert.equal((await call('/api/quiz/generate', 'student', {characterId: 'nguyen-trai'})).status, 403);
    assert.equal(calls, 0);
    assert.equal((await call('/api/quiz/generate', 'teacher', {characterId: 'nguyen-trai', count: 11})).status, 400);
    const r = await call('/api/quiz/generate', 'teacher', {characterId: 'nguyen-trai', count: 5});
    assert.equal(r.status, 200);
    assert.equal(r.data.quiz.questions.length, 5);
    assert.equal(calls, 2, 'retries once when not enough valid questions');
    assert.ok(lastBody.contents[0].parts[0].text.includes('Không lặp lại'));
    assert.ok(r.data.quiz.questions.every(q => q.options[q.answer].startsWith('Lê Lợi')));
    assert.equal(r.data.quiz.sources['NT1-P1'].url.startsWith('https://'), true);
    assert.equal(lastBody.generationConfig.responseSchema.properties.questions.items.properties.evidenceIds.items.enum.includes('NT1-P1'), true);

    calls = 0;
    globalThis.fetch = async () => { calls++; return reply([good(1), {...good(2), evidenceIds: ['FAKE']}]); };
    const few = await call('/api/quiz/generate', 'teacher', {characterId: 'nguyen-trai', count: 8});
    assert.equal(few.status, 502);
    assert.match(few.data.error, /chưa tạo đủ/);
    assert.equal(calls, 2);

    globalThis.fetch = async () => { throw Object.assign(new Error('aborted'), {name: 'TimeoutError'}); };
    assert.equal((await call('/api/quiz/generate', 'teacher', {characterId: 'nguyen-trai'})).status, 504);
    assert.equal((await call('/api/quiz/generate', 'teacher', {characterId: 'quang-trung'})).status, 409);
    const noAi = setup({GEMINI_API_KEY: ''});
    assert.equal((await noAi.call('/api/quiz/generate', 'teacher', {characterId: 'nguyen-trai'})).status, 503);
  } finally { globalThis.fetch = original; }
});
