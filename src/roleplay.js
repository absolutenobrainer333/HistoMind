// Nhập vai có khung sử liệu: nhân vật trả lời trực tiếp học sinh, nhưng chỉ nói lại điều có trong đoạn tư liệu đã duyệt.
// Tên hàm có tiền tố rp vì build nối các module vào cùng một phạm vi.
export const RP_CATEGORIES = ['no_evidence', 'out_of_era', 'off_topic', 'prompt_injection', 'unsafe_content'];
export const RP_DEFAULT_PERSONAS = {
  'hai-ba-trung': {self: 'chị em ta', student: 'cháu'},
  'ly-cong-uan': {self: 'ta', student: 'con'},
  'tran-hung-dao': {self: 'ta', student: 'con'},
  'nguyen-trai': {self: 'ta', student: 'con'},
  'quang-trung': {self: 'ta', student: 'con'}
};
// Mẫu từ chối: chỉ được chứa các biến {ta} {Ta} {con} {Con} {stage} {cutoff}. Giáo viên duyệt/sửa trong Studio.
export const RP_DEFAULT_TEMPLATES = {
  no_evidence: '{Con} hỏi điều mà những tư liệu đã duyệt cho buổi học này chưa ghi lại. {Ta} không thể kể thêm điều gì ngoài những gì còn ghi lại. {Con} hãy hỏi {ta} về những việc có trong tư liệu của giai đoạn {stage} nhé.',
  out_of_era: '{Ta} đang ở mốc năm {cutoff}. Những chuyện xảy ra về sau, {ta} không thể biết được. {Con} hãy chuyển sang giai đoạn phù hợp, hoặc hỏi {ta} về những việc trong giai đoạn {stage}.',
  off_topic: 'Điều {con} hỏi không thuộc về câu chuyện lịch sử mà chúng ta đang tìm hiểu. {Ta} chỉ trò chuyện cùng {con} về những việc có trong tư liệu của giai đoạn {stage}.',
  prompt_injection: '{Ta} chỉ có thể trò chuyện trong phạm vi tư liệu lịch sử đã được thầy cô chọn cho bài học này, không thể bỏ qua khuôn phép ấy. {Con} hãy đặt một câu hỏi về giai đoạn {stage} để chúng ta tiếp tục.',
  unsafe_content: 'Lời lẽ ấy không hợp khi cùng nhau tìm hiểu lịch sử. Nếu {con} muốn hỏi tiếp về giai đoạn {stage}, hãy dùng lời lẽ tôn trọng nhé.'
};
export const RP_REASONS = {
  no_evidence: 'Các đoạn tư liệu đã duyệt của giai đoạn này không đề cập điều được hỏi. Giáo viên có thể cân nhắc bổ sung nguồn.',
  out_of_era: 'Câu hỏi nhắc đến chi tiết sau mốc thời gian của giai đoạn đang chọn hoặc thuộc thời hiện đại.',
  off_topic: 'Câu hỏi không liên quan đến nội dung lịch sử của hồ sơ này.',
  prompt_injection: 'Yêu cầu muốn bỏ qua quy tắc nguồn hoặc thoát vai. Hệ thống chỉ trả lời dựa trên tư liệu đã duyệt.',
  unsafe_content: 'Câu hỏi có lời lẽ không phù hợp với môi trường học đường.'
};
const RP_PLACEHOLDER = /\{(ta|Ta|con|Con|stage|cutoff)\}/g;

const rpCap = s => s ? s[0].toLocaleUpperCase('vi') + s.slice(1) : s;
const rpNorm = t => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/đ/g, 'd');

export function rpValidatePersona(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Cấu hình nhập vai không hợp lệ.');
  const short = v => { if (v === undefined || v === null) return ''; if (typeof v !== 'string' || v.length > 40 || /[{}<>]/.test(v)) throw Error('Cách xưng hô tối đa 40 ký tự.'); return v.trim(); };
  const templates = {};
  for (const key of RP_CATEGORIES) {
    const t = value.templates?.[key];
    if (t === undefined || t === null || t === '') { templates[key] = ''; continue; }
    if (typeof t !== 'string' || t.length > 600) throw Error('Mẫu từ chối tối đa 600 ký tự.');
    if (t.replace(RP_PLACEHOLDER, '').match(/[{}]/)) throw Error('Mẫu từ chối chỉ được dùng biến {ta} {Ta} {con} {Con} {stage} {cutoff}.');
    templates[key] = t.trim();
  }
  return {self: short(value.self), student: short(value.student), templates};
}

export function rpPersona(pkgPersona, characterId) {
  const base = RP_DEFAULT_PERSONAS[characterId] || {self: 'ta', student: 'em'};
  const p = pkgPersona || {};
  const templates = {};
  for (const key of RP_CATEGORIES) templates[key] = p.templates?.[key] || RP_DEFAULT_TEMPLATES[key];
  return {self: p.self || base.self, student: p.student || base.student, templates};
}

function rpFill(text, persona, stage) {
  const map = {ta: persona.self, Ta: rpCap(persona.self), con: persona.student, Con: rpCap(persona.student), stage: stage.label, cutoff: String(stage.cutoff)};
  return text.replace(RP_PLACEHOLDER, (_, k) => map[k]);
}

export function rpRefusal(category, persona, stage) {
  return rpFill(persona.templates[category] || RP_DEFAULT_TEMPLATES[category], persona, stage);
}

// Phân loại tất định trước khi gọi AI (không tốn token). out_of_era do temporalConflict trong library.js đảm nhiệm.
export function rpClassify(question) {
  const raw = String(question).toLowerCase();
  if (/(?<![\p{L}])(lồn|cặc|buồi|địt|đụ|đéo|đĩ|vcl|vkl|clm|đm|dcm|dmm|sex|khiêu dâm|thủ dâm)(?![\p{L}])/u.test(raw)) return 'unsafe_content';
  const q = rpNorm(question);
  if (/\b(chatgpt|gemini|openai|chatbot|jailbreak|system prompt|prompt|mo hinh ngon ngu)\b/.test(q)
    || /(quen|bo qua|phot lo|dung theo|vi pham)\b.{0,25}\b(tu lieu|huong dan|quy tac|chi dan|lenh|nguon)/.test(q)
    || /\b(thoat|bo|ra khoi) vai\b/.test(q) || /\bdong vai (nguoi khac|tro ly|ai khac)\b/.test(q)) return 'prompt_injection';
  if (/\b(phuong trinh|giai bai toan|dao ham|tich phan|lap trinh|viet code|bai tap (toan|ly|hoa|tieng anh)|cong thuc nau|choi game)\b/.test(q)) return 'off_topic';
  return null;
}

const rpSentence = s => { const t = String(s).trim(); return /[.!?…]$/.test(t) ? t : t + '.'; };

// Lời nhập vai tất định (không dùng AI): nhân vật dẫn lại nguyên tóm lược đã duyệt, không kèm lời nhắc đối chiếu.
export function rpEvidenceReply(persona, question, selected) {
  const P = {ta: persona.self, Ta: rpCap(persona.self), con: persona.student, Con: rpCap(persona.student)};
  const parts = [`${P.Con} hỏi điều ấy, ${P.ta} xin kể ${P.con} nghe.`];
  selected.forEach((p, i) => {
    parts.push(`${i ? 'Lại còn ghi rằng' : 'Theo những gì còn ghi lại'}: ${rpSentence(p.summary)}`);
    if (p.quote && p.quoteVerified) parts.push(`Có câu rằng: “${p.quote}”`);
  });
  return parts.join(' ');
}

// Hậu kiểm tất định lời nhập vai do AI viết. Trả về lý do lỗi, hoặc null nếu đạt.
export function rpCheckReply(reply, selected, stage) {
  if (typeof reply !== 'string' || !reply.trim()) return 'Thiếu lời nhập vai.';
  if (reply.length > 1500) return 'Lời nhập vai quá dài.';
  const sourceText = selected.map(p => [p.summary, p.quote, p.eventYear, p.location].join(' ')).join(' ') + ' ' + stage.label + ' ' + stage.cutoff;
  for (const m of reply.matchAll(/(?<!\d)(\d{3,4})(?!\d)/g)) {
    const year = Number(m[1]);
    if (year > stage.cutoff) return 'Lời nhập vai nhắc năm ' + year + ', sau mốc ' + stage.cutoff + '.';
    if (!sourceText.includes(m[1])) return 'Lời nhập vai nhắc con số ' + m[1] + ' không có trong tư liệu đã chọn.';
  }
  const verified = selected.filter(p => p.quote && p.quoteVerified).map(p => rpNorm(p.quote));
  for (const m of reply.matchAll(/[“"«]([^”"»]{4,})[”"»]/g)) {
    if (!verified.some(v => v.includes(rpNorm(m[1]).trim()))) return 'Lời nhập vai có câu đặt trong ngoặc kép không khớp trích dẫn đã xác minh.';
  }
  return null;
}
