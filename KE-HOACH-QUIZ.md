# Kế hoạch: Quiz tự động thay cho Phiếu học tập

Ngày lập: 04/12/2026. Trạng thái: **chờ duyệt**, chưa code.

## 1. Mục tiêu

Thay phần **Phiếu học tập** (4 ô tự luận, giáo viên chấm tay theo 5 tiêu chí) bằng **quiz trắc nghiệm do AI tạo từ tư liệu đã duyệt** và **máy tự chấm**, theo kiểu NotebookLM.

Mỗi nhiệm vụ giáo viên giao trong mục Lớp học có đúng **1 quiz gồm 5–10 câu**.

## 2. Các quyết định đã chốt

| Vấn đề | Quyết định |
|---|---|
| Thay thế phiếu học tập | Thay hẳn. Bỏ 4 ô tự luận, máy tự chấm quiz. |
| Ai được tạo quiz bằng AI | **Chỉ giáo viên.** Học sinh không tạo đề, không có đề luyện tự sinh. |
| Mỗi nhiệm vụ | Đúng **1 quiz**, 5–10 câu. |
| Cách tạo | Khi giáo viên chọn nhân vật trong form giao nhiệm vụ, AI **tự sinh quiz**. Giáo viên xem, sửa nếu cần, rồi bấm Giao nhiệm vụ. |
| Nơi lưu đề | Gắn với từng nhiệm vụ, lưu bản cố định. Sửa học liệu về sau không làm thay đổi đề đã giao. |
| Hình thức câu hỏi | Trắc nghiệm 4 lựa chọn, hiện tất cả câu trên một trang. **Làm hết rồi mới chấm.** |
| Số lần làm | **Một lần.** Nộp xong thì khóa, hiện điểm và giải thích. Giáo viên có thể cho làm lại. |
| Model AI | Gemini **`gemini-3.5-flash-lite`** (nhanh, rẻ), đổi được qua biến `GEMINI_QUIZ_MODEL`. |
| Mục Kiểm chứng | **Giữ nguyên, tách riêng.** Xem lại sau khi build (mục 9). |

## 3. Trải nghiệm người dùng

### Giáo viên: mục Lớp học, form "Giao nhiệm vụ"

1. Điền tên nhiệm vụ, yêu cầu, hạn nộp, rồi chọn nhân vật và số câu (5–10, mặc định 8).
2. Ngay khi chọn nhân vật, AI tự tạo quiz. Màn hình báo "Đang tạo quiz…", mất khoảng vài giây với `flash-lite`.
3. Danh sách câu hiện ra để sửa trực tiếp: câu hỏi, 4 lựa chọn, đáp án đúng, giải thích. Mỗi câu có nút mở đoạn tư liệu căn cứ. Giáo viên có thể:
   - xóa câu, thêm câu tự viết;
   - bấm "Tạo lại" để AI sinh đề mới;
   - tự soạn toàn bộ khi AI không chạy.
4. Bấm **Giao nhiệm vụ**. Nút này chỉ bật khi đề có 5–10 câu hợp lệ.
5. Xem kết quả của từng nhiệm vụ:
   - bảng gồm mã học sinh, điểm (ví dụ 7/8), thời gian nộp, nộp muộn;
   - mở từng em để xem đã chọn gì ở mỗi câu;
   - nút **Cho làm lại** và **Xuất CSV**.

### Học sinh: mục "Phiếu học tập" đổi tên thành "Quiz"

- **Mở từ nhiệm vụ của lớp:** thấy tên nhiệm vụ, yêu cầu, hạn nộp và các câu hỏi. Chọn đáp án rồi bấm **Nộp bài**. Máy chủ chấm, hiện điểm, câu đúng/sai, giải thích và nút "Mở nguồn" cho từng câu. Bài bị khóa sau khi nộp.
- **Mở trực tiếp:** thấy danh sách quiz đã được giao trong các lớp em tham gia, kèm trạng thái "Chưa làm" hoặc "Đã làm 7/8". Chưa vào lớp nào thì thấy hướng dẫn nhập mã lớp.
- Trước khi nộp, trình duyệt **không nhận được đáp án**, nên không thể xem trộm.

## 4. Tạo đề và kiểm tra

**Đầu vào gửi cho AI:** chỉ các đoạn tư liệu **đã được giáo viên duyệt và công bố** của nhân vật, ở giai đoạn cuối cùng của hồ sơ (tức gồm tất cả các đoạn). AI không được dùng kiến thức bên ngoài.

**AI phải trả về đúng dạng JSON theo khuôn cố định**, mỗi câu gồm: câu hỏi, 4 lựa chọn, vị trí đáp án đúng, giải thích ngắn, và 1–2 mã đoạn tư liệu làm căn cứ (chỉ được chọn trong danh sách đã gửi).

**Quy tắc ra đề gửi cho AI:**
- Chỉ hỏi điều tư liệu nêu rõ.
- Đáp án nhiễu phải hợp lý nhưng sai rõ ràng.
- Không hỏi suy nghĩ hay cảm xúc của nhân vật.
- Không đặt câu trong ngoặc kép như lời trích.
- Viết tiếng Việt dễ hiểu với học sinh phổ thông.

**Máy chủ kiểm tra từng câu và loại câu không đạt:**
1. Đủ 4 lựa chọn, không trống, không trùng nhau; đúng một đáp án.
2. Mã đoạn tư liệu phải có thật trong học liệu đã công bố.
3. Câu hỏi, đáp án đúng và giải thích không nhắc năm vượt mốc hay từ ngữ hiện đại. Mọi năm hay con số nhắc tới phải có trong đoạn căn cứ. Phần này dùng lại `temporalConflict` và cách kiểm tra năm hiện có.
4. Không có câu trong ngoặc kép mà không khớp trích dẫn đã xác minh.
5. Máy chủ **tự xáo thứ tự lựa chọn**, vì AI hay đặt đáp án đúng ở vị trí A.
6. Sau khi lọc còn dưới 5 câu thì thử tạo lại một lần; vẫn thiếu thì báo "AI chưa tạo đủ câu hợp lệ, hãy thử lại hoặc tự soạn thêm".

**Giới hạn:** chỉ giáo viên gọi được, tối đa 20 lần tạo mỗi giờ cho mỗi tài khoản, chờ tối đa 45 giây.

**Còn hở:** bước kiểm tra tự động không bắt được câu sai về nội dung mà không chứa con số. Giáo viên đọc duyệt ở bước 3 của mục 3 để lấp chỗ hổng này.

## 5. Dữ liệu và API

### Migration mới `drizzle/0003_quiz.sql`

Chỉ thêm, không sửa hay xóa cột cũ.

```sql
ALTER TABLE assignments ADD COLUMN quiz_json TEXT;
CREATE TABLE quiz_attempts (
  id TEXT PRIMARY KEY NOT NULL,
  assignment_id TEXT NOT NULL REFERENCES assignments(id),
  user_id TEXT NOT NULL,
  learner_code TEXT NOT NULL,
  answers_json TEXT NOT NULL,      -- [chỉ số lựa chọn của từng câu]
  score INTEGER NOT NULL,
  total INTEGER NOT NULL,
  late INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'submitted',   -- submitted | reopened
  revision INTEGER NOT NULL DEFAULT 1,
  submitted_at TEXT NOT NULL,
  UNIQUE(assignment_id, user_id)
);
CREATE INDEX quiz_attempts_assignment_idx ON quiz_attempts(assignment_id);
```

Nội dung `quiz_json`: `{version: 1, model, packageRevision, createdAt, questions: [{id, question, options: [4], answer, explanation, evidenceIds}]}`.

### API

| Route | Ai gọi | Việc |
|---|---|---|
| `POST /api/quiz/generate` | Chỉ giáo viên | `{characterId, count}` → đề đã kiểm tra, có đáp án, để giáo viên sửa |
| `POST /api/assignments` | Giáo viên phụ trách lớp | Từ nay **bắt buộc** kèm `quiz` hợp lệ (5–10 câu); máy chủ kiểm tra lại đề |
| `GET /api/assignments/:id` | Thành viên lớp và giáo viên | Học sinh chưa nộp: **không có đáp án và giải thích**. Đã nộp: có đáp án, giải thích và lựa chọn của em. Giáo viên: đề đầy đủ |
| `POST /api/assignments/:id/quiz` | Học sinh trong lớp | `{answers: [...]}` → máy chủ chấm, lưu, trả kết quả. Nộp lần hai: 409. Lớp đã đóng: 409. Sau hạn: ghi `late` |
| `GET /api/assignments/:id/attempts?page=` | Giáo viên phụ trách | Danh sách kết quả, 50 bài một trang |
| `POST /api/attempts/:id/reopen` | Giáo viên phụ trách | Cho làm lại; dùng `revision` để tránh hai người thao tác chồng lên nhau |

Giữ nguyên các cơ chế bảo mật hiện có: kiểm tra `Origin`, `boundedJSON`, giới hạn lượt, mã giả danh `HS-…`, chống công thức trong CSV.

## 6. Dữ liệu cũ

- Nhiệm vụ cũ chưa có quiz (`quiz_json` rỗng) vẫn hiện như hiện nay: bài tự luận đã nộp và điểm 5 tiêu chí vẫn xem được, giáo viên vẫn chấm được. Học sinh không nộp thêm bài tự luận mới.
- Bảng `submissions` (bài tự học) và `assignment_works` không bị xóa. Khối "Bài đã nộp trên hệ thống" trong trang giáo viên giữ lại để xem lịch sử.
- Các API cũ vẫn chạy, nên 44 test hiện tại vẫn giữ nguyên ý nghĩa.

## 7. Các bước triển khai

| # | Việc | Tệp |
|---|---|---|
| 1 | Migration `0003_quiz.sql`; cập nhật danh sách migration trong demo và các test dùng SQLite | `drizzle/`, `scripts/demo.mjs`, `tests/*` |
| 2 | **Lớp gọi AI dùng chung** (`callJSON`), để sau này đổi nhà cung cấp mà không viết lại quiz. Phần đối thoại chưa chuyển sang trong đợt này | `src/llm.js` (mới) |
| 3 | Lõi quiz: kiểm tra đề, xáo lựa chọn, chấm điểm, bỏ đáp án khi gửi cho học sinh, tạo đề bằng AI | `src/quiz.js` (mới) |
| 4 | Route `/api/quiz/generate` (chỉ giáo viên) | `src/quiz.js`, `src/worker.js` |
| 5 | Nhiệm vụ: bắt buộc có quiz, ẩn đáp án, nộp và chấm, danh sách kết quả, cho làm lại | `src/classroom.js` |
| 6 | Đưa file mới vào bản build | `scripts/build.mjs` |
| 7 | Giáo viên: tạo quiz tự động trong form giao nhiệm vụ, sửa đề, bảng kết quả, CSV | `src/classroom-client.js`, `src/quiz-editor.js` (mới) |
| 8 | Học sinh: mục Quiz (làm bài, nộp, xem kết quả, danh sách quiz được giao); bỏ phiếu tự luận và khối "Nộp bài cho giáo viên" | `src/index.html`, `src/app.js`, `src/quiz-client.js` (mới), `src/production-client.js`, `src/styles.css` |
| 9 | Demo: 2 nhiệm vụ mẫu có sẵn quiz. Có AI thì tạo bằng AI; không có thì dùng đề mẫu viết tay từ tư liệu khởi tạo | `scripts/demo.mjs` |
| 10 | Tài liệu: README, `.env.example` (thêm `GEMINI_QUIZ_MODEL`) | `README.md`, `.env.example` |

## 8. Kiểm thử

- **Lõi quiz:**
  - loại câu ghi mã đoạn không có thật, nhắc năm vượt mốc, có lựa chọn trùng, có 2 đáp án;
  - xáo thứ tự mà giữ đúng đáp án;
  - chấm điểm đúng;
  - bản gửi cho học sinh không chứa đáp án.
- **API trên SQLite thật:**
  - học sinh gọi `/api/quiz/generate` bị 403;
  - không tạo được nhiệm vụ thiếu quiz;
  - học sinh không thấy đáp án trước khi nộp;
  - chấm đúng điểm, khóa sau khi nộp (409), giáo viên cho làm lại được;
  - ghi nhận nộp muộn; lớp đã đóng không nhận bài;
  - giáo viên lớp khác không xem được kết quả.
- **Tạo đề bằng AI (giả lập phản hồi Gemini):** câu không hợp lệ bị loại, thiếu câu thì tạo lại một lần, quá thời gian thì báo lỗi rõ.
- **Giao diện (jsdom):** giáo viên chọn nhân vật thì quiz tự tạo, sửa một câu rồi giao; học sinh làm và nộp; giáo viên thấy điểm.
- **Chạy thật trên demo** với Gemini `flash-lite`: tạo đề cho cả 5 nhân vật, đọc lại xem có câu nào sai sử không.
- Toàn bộ 44 test cũ vẫn phải đạt.

## 9. Ngoài phạm vi đợt này (sẽ nhắc lại sau khi build)

1. **Mục Kiểm chứng:** quyết định có gộp vào quiz hay không. Ví dụ thêm 1–2 câu dạng "đây là dữ kiện hay diễn giải" vào mỗi đề.
2. **Học sinh dưới 18 tuổi và điều khoản Gemini:** phải chốt trước khi cho học sinh thật dùng. Lớp gọi AI dùng chung ở bước 2 giúp đổi nhà cung cấp dễ hơn.
3. Chuyển phần đối thoại sang dùng lớp gọi AI dùng chung.
4. Ngân hàng đề dùng lại cho nhiều lớp (đã chọn không làm ở giai đoạn này).

## 10. Tiêu chí hoàn thành

- Giáo viên giao một nhiệm vụ: quiz tự tạo trong vài giây, sửa được, giao được.
- Học sinh mở nhiệm vụ, làm quiz, nộp, thấy điểm và giải thích; không làm lại được nếu giáo viên chưa cho phép.
- Giáo viên thấy bảng điểm, cho làm lại được, xuất CSV được.
- Không còn ô tự luận nào trong giao diện học sinh. Bài tự luận cũ vẫn xem được.
- Toàn bộ test đạt (44 test cũ cùng các test mới).
