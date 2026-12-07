// Mục Ôn tập: chọn bộ đề theo nhân vật, làm đủ 3 phần, nộp để máy chủ chấm, xem đáp án và lịch sử.
const root = document.getElementById('review-root');
const LETTERS = ['A', 'B', 'C', 'D'];
const LEVELS = {biet: 'Biết', hieu: 'Hiểu', 'van-dung': 'Vận dụng'};
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const score = x => (Math.round(x * 10) / 10).toString().replace('.', ',');
const dateText = v => new Date(v).toLocaleString('vi-VN', {timeZone: 'Asia/Ho_Chi_Minh'});
async function api(path, body) {
  const r = await fetch(path, body === undefined ? {} : {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  const v = await r.json(); if (!r.ok) throw Object.assign(Error(v.error || 'Chưa thực hiện được.'), {status: r.status}); return v;
}
const message = text => { const p = el('p', text, 'quiz-message'); p.setAttribute('role', 'status'); return p; };
const external = (label, url) => { const a = el('a', label); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
const tags = item => { const box = el('span', null, 'review-tags'); if (item.level) box.append(el('span', LEVELS[item.level], 'review-tag')); if (item.extended) box.append(el('span', 'Mở rộng', 'review-tag is-extended')); return box; };
const draftKey = set => 'histomind-review-' + set.characterId + '-' + set.version;
function top() { root.scrollIntoView({block: 'start'}); window.scrollTo?.({top: 0}); }

async function showList() {
  root.replaceChildren(message('Đang tải bộ đề…'));
  let data; try { data = await api('/api/review'); } catch (e) { root.replaceChildren(message(e.status === 401 ? 'Đăng nhập để làm bài ôn tập.' : e.message)); return; }
  const grid = el('div', null, 'review-grid');
  for (const s of data.sets) {
    const card = el('article', null, 'review-card');
    const img = el('img'); img.src = '/assets/' + s.characterId + '.jpg'; img.alt = ''; img.width = 64; img.height = 64;
    const head = el('div', null, 'review-card-head'); const who = el('div'); who.append(el('h3', s.title), el('p', 'Lớp ' + s.grade, 'review-grade')); head.append(img, who);
    card.append(head, el('p', s.focus, 'review-focus'), el('p', s.counts.mc + ' câu nhiều lựa chọn, ' + s.counts.tf + ' câu đúng–sai, ' + s.counts.short + ' câu trả lời ngắn', 'review-counts'));
    card.append(el('p', s.attempts ? 'Đã làm ' + s.attempts + ' lần, điểm cao nhất ' + score(s.best) + '/10' : 'Chưa làm', 'review-status' + (s.attempts ? '' : ' is-todo')));
    const actions = el('div', null, 'review-actions');
    const start = el('button', s.attempts ? 'Làm lại bộ đề' : 'Làm bộ đề', 'primary'); start.type = 'button'; start.onclick = () => showSet(s.characterId);
    actions.append(start);
    if (data.teacher) { const stats = el('button', 'Thống kê', 'secondary'); stats.type = 'button'; stats.onclick = () => showStats(s.characterId, s.title); actions.append(stats); }
    card.append(actions); grid.append(card);
  }
  root.replaceChildren(el('p', data.note, 'note review-note'), grid);
}

function setHeader(set, attempts) {
  const head = el('header', null, 'quiz-head');
  const back = el('button', 'Về danh sách bộ đề', 'text-button'); back.type = 'button'; back.onclick = showList;
  head.append(back, el('h3', 'Bộ đề ôn tập: ' + set.title), el('p', 'Lớp ' + set.grade + '. ' + set.focus, 'quiz-meta'), el('p', set.note, 'muted'));
  if (attempts?.length) {
    const past = el('details', null, 'review-history'); past.append(el('summary', 'Các lần làm trước (' + attempts.length + ')'));
    const list = el('ul');
    for (const a of attempts) { const li = el('li'); const b = el('button', dateText(a.created_at) + ': ' + score(a.score10) + '/10 (' + a.correct + '/' + a.total + ')', 'text-button'); b.type = 'button'; b.onclick = () => showAttempt(set, a.id); li.append(b); list.append(li); }
    past.append(list); head.append(past);
  }
  return head;
}

async function showSet(id) {
  root.replaceChildren(message('Đang tải bộ đề…'));
  const {set, attempts} = await api('/api/review/' + id);
  let draft = {mc: set.mc.map(() => null), tf: set.tf.map(q => q.statements.map(() => null)), short: set.short.map(() => '')};
  try { const saved = JSON.parse(localStorage.getItem(draftKey(set)) || 'null'); if (saved?.mc?.length === draft.mc.length && saved?.tf?.length === draft.tf.length && saved?.short?.length === draft.short.length) draft = saved; } catch { /* bỏ qua bản nháp hỏng */ }
  const save = () => { try { localStorage.setItem(draftKey(set), JSON.stringify(draft)); } catch { /* trình duyệt chặn lưu */ } update(); };
  const form = el('form', null, 'quiz-form review-form'); form.noValidate = true;

  form.append(el('h3', 'Phần I. Trắc nghiệm nhiều lựa chọn', 'review-part'), el('p', 'Chọn một phương án đúng nhất.', 'muted'));
  set.mc.forEach((q, i) => {
    const box = el('fieldset', null, 'quiz-q'); const legend = el('legend', 'Câu ' + q.number); legend.append(tags(q)); box.append(legend, el('p', q.question, 'quiz-q-text'));
    q.options.forEach((text, k) => { const label = el('label', null, 'quiz-choice'); const input = el('input'); input.type = 'radio'; input.name = 'mc' + i; input.value = String(k); input.checked = draft.mc[i] === k; input.onchange = () => { draft.mc[i] = k; save(); }; label.append(input, el('span', LETTERS[k], 'quiz-letter'), el('span', text)); box.append(label); });
    form.append(box);
  });
  form.append(el('h3', 'Phần II. Trắc nghiệm đúng – sai', 'review-part'), el('p', 'Đọc ngữ liệu, chọn Đúng hoặc Sai cho từng ý a), b), c), d).', 'muted'));
  set.tf.forEach((q, i) => {
    const box = el('fieldset', null, 'quiz-q review-tf'); const legend = el('legend', 'Câu ' + q.number); legend.append(tags(q)); box.append(legend);
    const context = el('div', null, 'review-context'); context.append(el('p', q.context));
    if (q.sources?.length) { const src = el('p', 'Ngữ liệu biên soạn theo: ', 'review-source'); q.sources.forEach((s, k) => { if (k) src.append(document.createTextNode(', ')); src.append(s.url ? external(s.title + ' ↗', s.url) : el('span', s.title)); }); context.append(src); }
    box.append(context);
    q.statements.forEach((s, k) => {
      const row = el('div', null, 'review-statement'); const text = el('p', null, 'review-statement-text'); text.append(el('strong', s.label + ') '), document.createTextNode(s.text)); text.append(tags(s));
      const choices = el('div', null, 'review-truth'); choices.setAttribute('role', 'radiogroup'); choices.setAttribute('aria-label', 'Ý ' + s.label + ' câu ' + q.number);
      for (const [value, label] of [[true, 'Đúng'], [false, 'Sai']]) { const l = el('label', null, 'review-truth-option'); const input = el('input'); input.type = 'radio'; input.name = 'tf' + i + '-' + k; input.checked = draft.tf[i][k] === value; input.onchange = () => { draft.tf[i][k] = value; save(); }; l.append(input, el('span', label)); choices.append(l); }
      row.append(text, choices); box.append(row);
    });
    form.append(box);
  });
  form.append(el('h3', 'Phần III. Trả lời ngắn', 'review-part'), el('p', 'Ghi đáp án là từ, cụm từ hoặc số; không cần viết đoạn văn.', 'muted'));
  set.short.forEach((q, i) => {
    const box = el('div', null, 'quiz-q review-short'); const head = el('p', 'Câu ' + q.number, 'review-number'); head.append(tags(q));
    const label = el('label', q.question, 'quiz-q-text'); const input = el('input'); input.type = 'text'; input.maxLength = 200; input.id = 'review-short-' + i; label.htmlFor = input.id; input.value = draft.short[i] || ''; input.autocomplete = 'off'; input.oninput = () => { draft.short[i] = input.value; save(); };
    box.append(head, label, input); form.append(box);
  });
  const bar = el('div', null, 'review-submit'), progress = el('span', null, 'review-progress'), status = message(''), submit = el('button', 'Nộp bài', 'primary'); submit.type = 'submit';
  bar.append(progress, submit, status); form.append(bar);
  const total = set.mc.length + set.tf.reduce((n, q) => n + q.statements.length, 0) + set.short.length;
  function update() { const done = draft.mc.filter(x => x !== null).length + draft.tf.flat().filter(x => x !== null).length + draft.short.filter(x => String(x || '').trim()).length; progress.textContent = 'Đã trả lời ' + done + '/' + total; return total - done; }
  update();
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const missing = update();
    if (missing && !confirm('Em còn ' + missing + ' câu/ý chưa trả lời. Vẫn nộp bài?')) return;
    submit.disabled = true; status.textContent = 'Đang chấm…';
    try {
      const answers = {mc: draft.mc, tf: draft.tf, short: draft.short.map(x => String(x || '').trim() || null)};
      const result = await api('/api/review/' + set.characterId + '/submit', {answers});
      try { localStorage.removeItem(draftKey(set)); } catch { /* bỏ qua */ }
      const latest = await api('/api/review/' + set.characterId);
      showResult(set, {...result, answers}, latest.attempts);
    } catch (e) { status.textContent = e.message; submit.disabled = false; }
  });
  root.replaceChildren(setHeader(set, attempts), form); top();
}

function resultSummary(result) {
  const box = el('section', null, 'review-result');
  const big = el('div', null, 'quiz-score'); big.append(el('strong', score(result.score10) + '/10', 'quiz-score-value'), el('span', 'Em đúng ' + result.correct + ' trên ' + result.total + ' câu và ý (mỗi câu, mỗi ý tính bằng nhau).', 'quiz-score-text'));
  const parts = el('ul', null, 'review-parts');
  [['mc', 'Phần I. Nhiều lựa chọn', 'câu'], ['tf', 'Phần II. Đúng – sai', 'ý'], ['short', 'Phần III. Trả lời ngắn', 'câu']].forEach(([key, label, unit]) => { const p = result.parts[key]; const li = el('li'); li.append(el('span', label), el('strong', p.correct + '/' + p.total + ' ' + unit)); parts.append(li); });
  const levels = el('ul', null, 'review-levels');
  for (const key of ['biet', 'hieu', 'van-dung']) {
    const l = result.byLevel[key]; if (!l) continue;
    const li = el('li'); const meter = el('span', null, 'review-meter'); const fill = el('span'); fill.style.width = Math.round(l.correct / l.total * 100) + '%'; meter.append(fill);
    li.append(el('span', l.name), meter, el('strong', l.correct + '/' + l.total)); levels.append(li);
  }
  box.append(big, parts, el('h4', 'Theo mức độ'), levels);
  return box;
}

function reviewList(set, result) {
  const {mc, tf, short} = result.review, list = el('div', null, 'review-answers');
  list.append(el('h3', 'Phần I. Nhiều lựa chọn', 'review-part'));
  set.mc.forEach((q, i) => {
    const r = mc[i], item = el('article', null, 'quiz-q ' + (r.correct ? 'is-correct' : 'is-wrong'));
    const head = el('div', null, 'quiz-q-head'); head.append(el('span', 'Câu ' + q.number, 'quiz-q-number'), el('span', r.correct ? 'Đúng' : r.chosen === null ? 'Chưa trả lời' : 'Sai', 'quiz-q-verdict'));
    const options = el('ul', null, 'quiz-options');
    q.options.forEach((text, k) => { const row = el('li', null, 'quiz-option' + (k === r.answer ? ' is-answer' : '') + (k === r.chosen && k !== r.answer ? ' is-chosen-wrong' : '')); row.append(el('span', LETTERS[k], 'quiz-letter'), el('span', text, 'quiz-option-text')); const t = []; if (k === r.answer) t.push('Đáp án đúng'); if (k === r.chosen) t.push('Em chọn'); if (t.length) row.append(el('span', t.join(', '), 'quiz-option-tag')); options.append(row); });
    item.append(head, el('p', q.question, 'quiz-q-text'), options); list.append(item);
  });
  list.append(el('h3', 'Phần II. Đúng – sai', 'review-part'));
  set.tf.forEach((q, i) => {
    const r = tf[i], right = r.statements.filter(s => s.correct).length, item = el('article', null, 'quiz-q ' + (right === r.statements.length ? 'is-correct' : 'is-wrong'));
    const head = el('div', null, 'quiz-q-head'); head.append(el('span', 'Câu ' + q.number, 'quiz-q-number'), el('span', 'Đúng ' + right + '/' + r.statements.length + ' ý', 'quiz-q-verdict'));
    const context = el('div', null, 'review-context'); context.append(el('p', q.context));
    const rows = el('ul', null, 'quiz-options');
    q.statements.forEach((s, k) => { const rs = r.statements[k]; const row = el('li', null, 'quiz-option ' + (rs.correct ? 'is-answer' : 'is-chosen-wrong')); row.append(el('span', s.label, 'quiz-letter'), el('span', s.text, 'quiz-option-text'), el('span', 'Đáp án: ' + (rs.answer ? 'Đúng' : 'Sai') + '. Em chọn: ' + (rs.chosen === null ? 'chưa chọn' : rs.chosen ? 'Đúng' : 'Sai'), 'quiz-option-tag')); rows.append(row); });
    item.append(head, context, rows);
    if (r.explanation) item.append(el('p', 'Giải thích: ' + r.explanation, 'quiz-explanation'));
    if (q.sources?.length) { const src = el('p', null, 'quiz-sources'); q.sources.forEach(s => src.append(s.url ? external('Nguồn ' + s.id + ': ' + s.title + ' ↗', s.url) : el('span', s.title))); item.append(src); }
    list.append(item);
  });
  list.append(el('h3', 'Phần III. Trả lời ngắn', 'review-part'));
  set.short.forEach((q, i) => {
    const r = short[i], item = el('article', null, 'quiz-q ' + (r.correct ? 'is-correct' : 'is-wrong'));
    const head = el('div', null, 'quiz-q-head'); head.append(el('span', 'Câu ' + q.number, 'quiz-q-number'), el('span', r.correct ? (r.noAccent ? 'Đúng (em chưa viết dấu)' : 'Đúng') : r.given ? 'Sai' : 'Chưa trả lời', 'quiz-q-verdict'));
    item.append(head, el('p', q.question, 'quiz-q-text'), el('p', 'Em trả lời: ' + (r.given || '(bỏ trống)'), 'review-given'), el('p', 'Đáp án: ' + r.answer + (r.accepted.length > 1 ? ' (chấp nhận: ' + r.accepted.slice(1).join('; ') + ')' : ''), 'review-expected'));
    if (r.note) item.append(el('p', 'Ghi chú: ' + r.note, 'quiz-explanation'));
    list.append(item);
  });
  return list;
}

function showResult(set, result, attempts) {
  const again = el('button', 'Làm lại bộ đề', 'primary'); again.type = 'button'; again.onclick = () => showSet(set.characterId);
  const back = el('button', 'Về danh sách bộ đề', 'secondary'); back.type = 'button'; back.onclick = showList;
  const actions = el('div', null, 'review-actions'); actions.append(again, back);
  const parts = [setHeader(set, attempts), resultSummary(result)];
  if (result.outdated) parts.push(message('Bộ đề đã được cập nhật sau lần làm này; kết quả được chấm lại theo bộ đề hiện tại.'));
  root.replaceChildren(...parts, actions, reviewList(set, result)); top();
}

async function showAttempt(set, attemptId) {
  const [result, latest] = await Promise.all([api('/api/review/' + set.characterId + '/attempts/' + attemptId), api('/api/review/' + set.characterId)]);
  showResult(set, result, latest.attempts);
}

async function showStats(id, title) {
  root.replaceChildren(message('Đang tải thống kê…'));
  const s = await api('/api/review/' + id + '/stats');
  const back = el('button', 'Về danh sách bộ đề', 'text-button'); back.type = 'button'; back.onclick = showList;
  const box = el('section', null, 'paper review-stats');
  box.append(back, el('h3', 'Thống kê ôn tập: ' + title));
  if (!s.attempts) { box.append(el('p', 'Chưa có học sinh nào làm bộ đề này.')); root.replaceChildren(box); return; }
  box.append(el('p', s.attempts + ' lượt làm của ' + s.students + ' học sinh. Điểm trung bình ' + score(s.average) + '/10.'));
  const levels = el('ul', null, 'review-levels');
  for (const key of ['biet', 'hieu', 'van-dung']) { const l = s.byLevel[key]; if (!l) continue; const pct = Math.round(l.correct / l.total * 100); const li = el('li'); const meter = el('span', null, 'review-meter'); const fill = el('span'); fill.style.width = pct + '%'; meter.append(fill); li.append(el('span', l.name), meter, el('strong', pct + '%')); levels.append(li); }
  const weak = el('ol', null, 'review-weak'); s.weakest.forEach(w => weak.append(el('li', w.label + (w.level ? ' (' + w.level + ')' : '') + ': ' + w.rate + '% học sinh làm đúng')));
  box.append(el('h4', 'Tỉ lệ đúng theo mức độ'), levels, el('h4', 'Các câu, ý học sinh hay sai nhất'), weak);
  root.replaceChildren(box);
}

showList();
