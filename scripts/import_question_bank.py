"""Tách ngân hàng câu hỏi ôn tập (.docx) thành src/question-bank.json, giữ nguyên thứ tự câu trong file.

Chạy lại mỗi khi sửa file Word:
    python -X utf8 scripts/import_question_bank.py Ngan_hang_175_cau_hoi_5_nhan_vat_Lich_su_THCS.docx

Chỉ dùng thư viện chuẩn của Python. Script dừng và báo lỗi nếu câu nào thiếu lựa chọn hoặc đáp án.
"""
import hashlib, json, re, sys, zipfile
from xml.etree import ElementTree as ET

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
CHAR_IDS = {'HAI BÀ TRƯNG': 'hai-ba-trung', 'LÝ CÔNG UẨN': 'ly-cong-uan', 'TRẦN HƯNG ĐẠO': 'tran-hung-dao', 'NGUYỄN TRÃI': 'nguyen-trai', 'NGUYỄN HUỆ – QUANG TRUNG': 'quang-trung'}
LEVELS = {'Biết': 'biet', 'Hiểu': 'hieu', 'Vận dụng': 'van-dung'}
# Ghi chú trong ngoặc ở đáp án trả lời ngắn chỉ là lời giải thích (không phải đáp án thay thế) nếu chứa các từ này.
EXPLANATORY = re.compile(r'\b(không|chênh lệch|tính|vì|nghĩa là)\b', re.I)


def blocks(path):
    root = ET.fromstring(zipfile.ZipFile(path).read('word/document.xml'))
    for el in root.find(W + 'body'):
        if el.tag == W + 'p':
            text = ''.join(t.text or '' for t in el.iter(W + 't')).strip()
            st = el.find(W + 'pPr/' + W + 'pStyle')
            if text:
                yield ('p', st.get(W + 'val') if st is not None else '', text)
        elif el.tag == W + 'tbl':
            for tr in el.iter(W + 'tr'):
                yield ('row', '', [''.join(t.text or '' for t in tc.iter(W + 't')).strip() for tc in tr.iter(W + 'tc')])


def split_tag(text):
    m = re.search(r'\s*\[([^\]]+)\]\s*$', text)
    if not m or not re.match(r'^(Biết|Hiểu|Vận dụng|MR)', m.group(1)):
        return text.strip(), None, False
    parts = [p.strip() for p in m.group(1).split('·')]
    return text[:m.start()].strip(), next((LEVELS[p] for p in parts if p in LEVELS), None), 'MR' in parts


def short_answer(raw):
    """'tự chủ (chấp nhận độc lập)' -> ('tự chủ', ['tự chủ', 'độc lập'], None)."""
    m = re.match(r'^(.*?)\s*\((.+)\)\s*$', raw)
    main, note = (m.group(1).strip(), m.group(2).strip()) if m else (raw.strip(), None)
    accepted = [main]
    if note and not EXPLANATORY.search(note):
        alt = re.sub(r'^chấp nhận\s+', '', note, flags=re.I).strip()
        accepted.append(alt)
        note = None
    return main, accepted, note


def parse(path):
    chars, cur, section, q, nums = [], None, None, None, []
    sources, in_sources, pending = {}, False, None
    for kind, style, text in blocks(path):
        if kind == 'p' and style == 'Heading1':
            name = re.sub(r'^\d+\.\s*', '', text).strip()
            in_sources = name.startswith('DANH MỤC NGUỒN')
            if name in CHAR_IDS:
                cur = {'characterId': CHAR_IDS[name], 'title': name.title().replace('–', '–'), 'grade': None, 'focus': None, 'refs': [], 'mc': [], 'tf': [], 'short': []}
                chars.append(cur); section = None; q = None
            continue
        if in_sources:
            if kind == 'p':
                m = re.match(r'^\[([A-Z0-9, ]+)\]\s*(.+)$', text)
                if m:
                    pending = [r.strip() for r in m.group(1).split(',')]
                    for r in pending: sources[r] = {'id': r, 'title': m.group(2).strip(), 'url': None}
                elif pending and text.startswith('https://'):
                    for r in pending: sources[r]['url'] = text
                    pending = None
            continue
        if cur is None:
            continue
        if kind == 'p' and style.startswith('Heading'):
            low = text.lower()
            if '(tiếp)' not in low: q = None
            if 'đáp án' in low: section = 'key'
            elif style == 'Heading3' and text.startswith('A.'): section = 'key-mc'
            elif style == 'Heading3' and text.startswith('B.'): section = 'key-tf'
            elif style == 'Heading3' and text.startswith('C.'): section = 'key-short'
            elif 'nhiều lựa chọn' in low: section = 'mc'
            elif 'đúng – sai' in low or 'đúng - sai' in low: section = 'tf'
            elif 'trả lời ngắn' in low: section = 'short'
            continue
        if kind == 'row':
            if section == 'key-mc':
                if text[0] == 'Câu': nums = [int(x) for x in text[1:]]
                elif text[0] == 'Đáp án':
                    for n, a in zip(nums, text[1:]):
                        next(x for x in cur['mc'] if x['number'] == n)['answer'] = 'ABCD'.index(a.strip())
            continue
        m = re.match(r'^Lớp (\d+)\s*\|\s*YCCĐ trọng tâm:\s*(.+)$', text)
        if m: cur['grade'], cur['focus'] = int(m.group(1)), m.group(2).strip(); continue
        m = re.match(r'^Căn cứ lịch sử:\s*([A-Z0-9,\s]+)\.', text)
        if m: cur['refs'] = [r.strip() for r in m.group(1).split(',')]; continue
        if text.startswith('Thống kê'): continue
        if section == 'mc':
            m = re.match(r'^Câu (\d+)\.\s*(.+)$', text)
            if m:
                body, level, mr = split_tag(m.group(2))
                q = {'number': int(m.group(1)), 'question': body, 'options': [], 'answer': None, 'level': level, 'extended': mr}; cur['mc'].append(q); continue
            m = re.match(r'^([ABCD])\.\s*(.+)$', text)
            if m and q is not None and len(q['options']) < 4: q['options'].append(m.group(2).strip()); continue
            if text.startswith('Chọn một phương án'): continue
            if q is not None and not q['options']: q['question'] += ' ' + text
        elif section == 'tf':
            m = re.match(r'^Câu (\d+)\.\s*(.*)$', text)
            if m:
                _, _, mr = split_tag(m.group(2) or '')
                q = {'number': int(m.group(1)), 'context': '', 'sourceRefs': [], 'statements': [], 'explanation': None, 'extended': mr}; cur['tf'].append(q); continue
            m = re.match(r'^([abcd])\)\s*(.+)$', text)
            if m and q is not None:
                body, level, _ = split_tag(m.group(2)); q['statements'].append({'label': m.group(1), 'text': body, 'answer': None, 'level': level}); continue
            if text.startswith('Ngữ liệu biên soạn'):
                ref = re.search(r'\[([A-Z0-9, ]+)\]', text); q['sourceRefs'] = [r.strip() for r in ref.group(1).split(',')] if ref else []; continue
            if text.startswith('Đọc ngữ liệu'): continue
            if q is not None: q['context'] = (q['context'] + ' ' + text).strip()
        elif section == 'short':
            m = re.match(r'^Câu (\d+)\.\s*(.+)$', text)
            if m:
                body, level, mr = split_tag(m.group(2))
                q = {'number': int(m.group(1)), 'question': body, 'answer': None, 'accepted': [], 'note': None, 'level': level, 'extended': mr}; cur['short'].append(q); continue
        elif section == 'key-tf':
            m = re.match(r'^(\d+)\.\s*(.+?)(?:\s+—\s+(.+))?$', text)
            if m:
                item = next(x for x in cur['tf'] if x['number'] == int(m.group(1)))
                for label, val in re.findall(r'([abcd])\)\s*(Đ|S)', m.group(2)):
                    next(s for s in item['statements'] if s['label'] == label)['answer'] = (val == 'Đ')
                item['explanation'] = m.group(3)
        elif section == 'key-short':
            m = re.match(r'^(\d+)\.\s*(.+)$', text)
            if m:
                item = next(x for x in cur['short'] if x['number'] == int(m.group(1)))
                item['answer'], item['accepted'], item['note'] = short_answer(m.group(2))
    for c in chars:
        c['sources'] = [sources[r] for r in c['refs'] if r in sources]
        for q in c['tf']:
            q['sources'] = [sources[r] for r in q.pop('sourceRefs') if r in sources]
        del c['refs']
    return chars


def check(chars):
    problems = []
    if len(chars) != 5: problems.append(f'Cần 5 nhân vật, tìm thấy {len(chars)}.')
    for c in chars:
        if c['grade'] is None: problems.append(f"{c['characterId']}: thiếu dòng Lớp/YCCĐ")
        for q in c['mc']:
            if len(q['options']) != 4 or q['answer'] is None: problems.append(f"{c['characterId']} câu {q['number']}: {len(q['options'])} lựa chọn, đáp án {q['answer']}")
        for q in c['tf']:
            if len(q['statements']) != 4 or any(s['answer'] is None for s in q['statements']): problems.append(f"{c['characterId']} câu {q['number']}: thiếu ý hoặc đáp án đúng–sai")
        for q in c['short']:
            if not q['answer']: problems.append(f"{c['characterId']} câu {q['number']}: thiếu đáp án trả lời ngắn")
    return problems


if __name__ == '__main__':
    src = sys.argv[1] if len(sys.argv) > 1 else 'Ngan_hang_175_cau_hoi_5_nhan_vat_Lich_su_THCS.docx'
    out = sys.argv[2] if len(sys.argv) > 2 else 'src/question-bank.json'
    data = parse(src)
    problems = check(data)
    if problems:
        print('Không xuất được ngân hàng câu hỏi:'); [print(' -', p) for p in problems]; sys.exit(1)
    body = json.dumps(data, ensure_ascii=False, sort_keys=True)
    bank = {'title': 'Ngân hàng 175 câu hỏi 5 nhân vật Lịch sử THCS', 'version': hashlib.sha256(body.encode()).hexdigest()[:12],
            'note': 'Đề ôn tập tham khảo, chưa phải đề kiểm tra chính thức.', 'sets': data}
    with open(out, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(bank, f, ensure_ascii=False, indent=1); f.write('\n')
    for c in data:
        print(f"{c['characterId']:14} lớp {c['grade']}: {len(c['mc'])} nhiều lựa chọn, {len(c['tf'])} đúng–sai, {len(c['short'])} trả lời ngắn")
    print('Đã ghi', out, '| phiên bản', bank['version'])
