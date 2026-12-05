// Giao diện tài khoản: đăng nhập, đăng ký, đăng xuất (mục #account).
const $ = s => document.querySelector(s);
function ce(tag, text, cls) { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }

async function post(path, body) {
  const r = await fetch(path, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body || {})});
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Không thực hiện được. Hãy thử lại.');
  return data;
}

function input(form, label, name, type, autocomplete, extra = {}) {
  const wrap = ce('label', null, 'class-field');
  const field = ce('input');
  Object.assign(field, {name, type, autocomplete, required: true, ...extra});
  wrap.append(ce('span', label), field);
  form.append(wrap);
  return field;
}

// Sau khi đăng nhập: quay lại mục người dùng định mở (app.js lưu khi chuyển hướng về trang Tài khoản).
const RETURN_KEY = 'histomind-return-view';
function afterSignIn() {
  let back = 'dialogue';
  try { back = sessionStorage.getItem(RETURN_KEY) || back; sessionStorage.removeItem(RETURN_KEY); } catch { /* bỏ qua */ }
  if (back === 'account') back = 'dialogue';
  history.replaceState(null, '', '#' + back);
  location.reload();
}

function roleChooser(form, codeRequired) {
  const group = ce('fieldset', null, 'role-choice');
  group.append(ce('legend', 'Bạn là'));
  const options = [['student', 'Học sinh'], ['teacher', 'Giáo viên']];
  for (const [value, label] of options) {
    const wrap = ce('label');
    const radio = ce('input');
    Object.assign(radio, {type: 'radio', name: 'role', value, checked: value === 'student'});
    wrap.append(radio, document.createTextNode(' ' + label));
    group.append(wrap);
  }
  form.append(group);
  if (!codeRequired) return;
  const codeWrap = ce('label', null, 'class-field');
  const code = ce('input');
  Object.assign(code, {name: 'teacherCode', type: 'password', autocomplete: 'off', maxLength: 100});
  codeWrap.append(ce('span', 'Mã giáo viên (nhà trường cung cấp)'), code);
  codeWrap.hidden = true;
  form.append(codeWrap);
  group.addEventListener('change', () => {
    const teacher = form.querySelector('input[name="role"]:checked')?.value === 'teacher';
    codeWrap.hidden = !teacher;
    code.required = teacher;
  });
}

function authForm(title, action, submitText, note, session) {
  const form = ce('form', null, 'paper auth-form');
  form.append(ce('h3', title));
  input(form, 'Email', 'email', 'email', 'email', {maxLength: 254});
  input(form, 'Mật khẩu', 'password', 'password', action === 'register' ? 'new-password' : 'current-password',
    {minLength: action === 'register' ? 8 : 1, maxLength: 128});
  if (action === 'register') {
    form.append(ce('p', 'Mật khẩu tối thiểu 8 ký tự.', 'status'));
    roleChooser(form, session.teacherCodeRequired);
  }
  const button = ce('button', submitText, 'primary');
  button.type = 'submit';
  form.append(button);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    button.disabled = true;
    note.textContent = '';
    const v = new FormData(form);
    try {
      const body = {email: v.get('email'), password: v.get('password')};
      if (action === 'register') {
        body.role = v.get('role') || 'student';
        if (body.role === 'teacher' && v.get('teacherCode')) body.teacherCode = v.get('teacherCode');
      }
      await post('/api/auth/' + action, body);
      afterSignIn();
    } catch (e) {
      note.textContent = e.message;
      button.disabled = false;
    }
  });
  return form;
}

async function init() {
  const content = $('#account-content'), link = $('.account-link');
  if (!content) return;
  const note = ce('p', null, 'status');
  note.setAttribute('role', 'status');
  let session;
  try {
    const r = await fetch('/api/session');
    session = await r.json();
  } catch {
    content.replaceChildren(ce('p', 'Chưa kết nối được máy chủ.', 'status'));
    return;
  }
  if (link) link.querySelector('span').textContent = session.signedIn ? (session.email || 'Tài khoản') : 'Đăng nhập';
  if (session.signedIn) {
    const box = ce('div', null, 'paper');
    box.append(ce('h3', 'Bạn đã đăng nhập'), ce('p', session.email || ''), ce('p', session.teacher ? 'Vai trò: giáo viên' : 'Vai trò: học sinh'));
    if (session.authMode === 'local') {
      const out = ce('button', 'Đăng xuất', 'secondary');
      out.type = 'button';
      out.addEventListener('click', async () => {
        out.disabled = true;
        try { await post('/api/auth/logout'); location.reload(); } catch (e) { note.textContent = e.message; out.disabled = false; }
      });
      box.append(out);
    }
    content.replaceChildren(box, note);
    return;
  }
  if (session.authMode !== 'local') {
    content.replaceChildren(ce('p', 'Đăng nhập do website trực tuyến quản lý.', 'status'));
    return;
  }
  if (!session.storage) {
    content.replaceChildren(ce('p', 'Máy chủ chưa có cơ sở dữ liệu nên chưa đăng nhập được.', 'status'));
    return;
  }
  const grid = ce('div', null, 'auth-grid');
  grid.append(authForm('Đăng nhập', 'login', 'Đăng nhập', note, session), authForm('Tạo tài khoản mới', 'register', 'Tạo tài khoản', note, session));
  content.replaceChildren(ce('p', 'Hãy đăng nhập hoặc tạo tài khoản để bắt đầu học.', 'auth-required'), note, grid);
}

init();
