# Yêu cầu: lập lại kế hoạch theo hướng cải tiến source hiện có, không viết lại

Tôi đồng ý với hầu hết **quyết định về hành vi** trong bản kế hoạch bạn vừa sửa: nhập vai có khung sử liệu, 5 loại từ chối dùng mẫu câu đã duyệt, schema phản hồi, hậu kiểm 2 tầng và hạ cấp an toàn, cách đăng nhập bằng mã lớp + bí danh + mã khôi phục, và kho lưu trữ bài cũ chỉ đọc.

Tuy nhiên, tôi **không muốn viết lại từ đầu** bằng Next.js + PostgreSQL. Tôi muốn **cải tiến dần trên source v0.4.0**: sau mỗi bước, ứng dụng vẫn chạy được và các test cũ vẫn đạt. Hãy lập lại kế hoạch theo hướng này.

## 1. Hiện trạng đã kiểm tra (01/12/2026)

- Node 22.19. Lệnh `npm run build` thành công (18 asset nhúng). Lệnh `npm test` đạt **32/32**.
- Source gọn, khoảng 140KB:

| Tệp | Vai trò |
|---|---|
| `src/worker.js` | Router |
| `src/dialogue.js` | Đối thoại, gọi Gemini |
| `src/library.js` | Gói học liệu: validate, duyệt/công bố, `eligibleEvidence`, `temporalConflict`, `groundedAnswer` |
| `src/library-seed.js` | Học liệu khởi tạo |
| `src/classroom.js` | API lớp học |
| `src/production.js` | Phiên, bài nộp tự học, quota, `boundedJSON` |
| `src/characters.js`, `src/content.js` | Dữ liệu tĩnh |
| `src/app.js`, `src/library-client.js`, `src/production-client.js`, `src/classroom-client.js` | Frontend vanilla JS |

- Migrations `drizzle/0000`–`0002` là SQL viết tay. Quy tắc hiện tại: **không sửa migration đã áp dụng**, chỉ thêm migration mới.

**Nhiều tính năng MVP trong kế hoạch của bạn đã có sẵn trong source:**
- Luồng học 4 bước.
- Phiếu học tập lưu localStorage, có nộp và tải lại.
- Lớp học, nhiệm vụ, chấm 5 tiêu chí, mở lại bài, xuất CSV.
- Studio biên tập/duyệt/công bố/thu hồi, có khóa lạc quan và lịch sử phiên bản.
- Lọc dẫn chứng theo giai đoạn; máy chủ tự lắp dữ kiện và trích dẫn.
- Quota theo giờ.

Vì vậy kế hoạch mới phải **ngắn hơn đáng kể** so với 9–10 tuần. Phương án B ("bỏ UI biên tập, thay bằng JSON + CLI") không còn hợp lý, vì UI biên tập đã tồn tại; chỉ cần mở rộng nó.

## 2. Ràng buộc nền tảng quan trọng mà kế hoạch trước chưa tính

Website hiện chạy trên dịch vụ "Sites" **riêng tư** của một nền tảng bên thứ ba. Ai muốn vào được trang phải có tài khoản trên nền tảng đó và được cấp quyền; mã lớp không cấp quyền truy cập Site (README đã ghi rõ). Ứng dụng nhận danh tính qua header `oai-authenticated-user-id` và `oai-authenticated-user-email`.

**Hệ quả:** cách đăng nhập "mã lớp + bí danh, không email" không thể chạy trên Site riêng tư đó, vì học sinh không có tài khoản thì không mở được trang. Ứng dụng phải chuyển sang nơi chạy mà mình tự kiểm soát và tự làm phần đăng nhập.

**Đề xuất của tôi (hãy đánh giá):** vẫn giữ **Cloudflare Workers + D1**, nhưng triển khai bằng tài khoản Cloudflare của tôi qua `wrangler`.
- Code Worker và SQL D1 hiện có vẫn dùng được gần như nguyên vẹn.
- `wrangler dev` có D1 cục bộ, giải quyết luôn vấn đề "chạy local không có DB".

Nếu bạn thấy nên dùng Node + SQLite (tests đã dùng `node:sqlite`) hoặc phương án khác, hãy nêu lý do và chi phí chuyển đổi.

## 3. Ánh xạ kỹ thuật từ kế hoạch cũ sang source hiện tại

Hãy dùng các ánh xạ sau, hoặc phản biện nếu thấy sai:

| Kế hoạch trước | Trên Workers + D1 |
|---|---|
| PostgreSQL `tsvector` / `pg_trgm` / `unaccent` | D1 hỗ trợ FTS5 (cần xác minh). Lưu thêm một cột đã chuẩn hóa (bỏ dấu, `đ`→`d`, như hàm `normalize` trong `dialogue.js`), vì tokenizer mặc định không đổi `đ`. |
| `pgvector` (giai đoạn 2) | Cloudflare Vectorize hoặc để sau. Không cần cho MVP. |
| Argon2id cho mã khôi phục | Workers không có sẵn Argon2. Mã khôi phục là chuỗi ngẫu nhiên khoảng 50 bit, nên **HMAC-SHA256 với secret phía máy chủ** (WebCrypto) là đủ, kết hợp khóa theo số lần thử sai. Chỉ mật khẩu do người tự đặt mới cần hàm băm chậm. |
| Better Auth | Cân nhắc giữa thư viện và **bảng phiên tự viết trong D1** (cookie HttpOnly, SameSite, kiểm tra Origin như hiện có). Bỏ hẳn các header `oai-*`. |
| Đăng nhập giáo viên | Hiện dùng header của nền tảng + `TEACHER_EMAILS`. Cần phương án mới: Google OAuth, magic link qua email (cần dịch vụ gửi mail), hoặc mật khẩu. Đề xuất một cách và nêu đánh đổi. |
| R2 / MinIO cho ảnh | Bỏ cơ chế nhúng ảnh base64 trong `scripts/build.mjs`. Dùng **Workers Static Assets** cho ảnh có sẵn; dùng R2 khi giáo viên cần tải ảnh lên. |
| Next.js + SSE | Giữ frontend vanilla JS, nhưng tách module và bỏ phần `index.html` viết cứng cho Lý Công Uẩn. Worker trả SSE được nếu cần báo trạng thái từng pha. Chỉ đề xuất framework nếu có lý do cụ thể. |
| Build tự viết (xóa dòng `import`) | Thay bằng bundler chuẩn (`wrangler` / esbuild). Đây nên là **bước đầu tiên**, vì mọi bước sau đều phụ thuộc vào nó. |
| `dialogue_sessions` / `dialogue_turns`, `students`, `rate_limits`, `legacy_works_archive` | Thêm bằng migration mới `0003+` trên D1. Bảng `usage_limits` hiện có có thể mở rộng thay vì tạo bảng mới. |

## 4. Kế hoạch cần có

1. **Các bước cải tiến tăng dần**, sắp theo thứ tự phụ thuộc. Mỗi bước gồm:
   - Mục tiêu.
   - **Tệp sẽ sửa hoặc tạo** (tên tệp cụ thể trong source).
   - Migration mới (nếu có).
   - Test cần thêm.
   - Cách xác nhận ứng dụng vẫn chạy.
   - Cách hoàn tác nếu có lỗi.

   Yêu cầu chung: các bước nhỏ, mỗi bước có thể merge độc lập. Không để ứng dụng hỏng giữa hai bước.

2. Gợi ý thứ tự (hãy chỉnh nếu cần):
   1. Công cụ: `wrangler`, bundler, chạy local đầy đủ với D1 cục bộ và dữ liệu seed, CI. Không đổi hành vi.
   2. Hợp nhất dữ liệu: đưa nhân vật, bản đồ và quiz từ `characters.js`/`content.js` vào gói học liệu trong D1. Bỏ hệ dữ liệu tĩnh song song.
   3. Đăng nhập mới: học sinh (mã lớp + bí danh + mã khôi phục), giáo viên, gỡ header `oai-*`. Bài cũ chuyển vào kho lưu trữ chỉ đọc.
   4. Hội thoại nhiều lượt có lưu trữ, cùng 5 loại từ chối dùng mẫu câu trong `persona_config`.
   5. Nhập vai có kiểm tra bám nguồn (guard model, retry, hạ cấp an toàn) và golden set.
   6. Mở rộng Studio: sửa `persona_config` và mẫu từ chối, xem danh sách câu hỏi thiếu tư liệu.
   7. Chuyển triển khai sang tài khoản Cloudflare của tôi.

   Hãy cân nhắc có nên gộp hai kho bài nộp (`submissions` + `assignment_works`) ở bước này, hay để sau.

3. **Ước lượng thời gian** cho 1 kỹ sư, tính trên source hiện có.

4. **Danh sách những gì giữ nguyên** (code, test, cơ chế bảo mật), để người thực hiện không vô tình làm hỏng. Ví dụ:
   - `boundedJSON`, kiểm tra Origin, CSP, chống CSV injection.
   - Khóa lạc quan bằng `revision`.
   - `groundedAnswer` tự lắp dẫn chứng.

5. Giữ phần **"Đặc tả hành vi nhân vật"** và **schema phản hồi** từ bản trước, chỉ sửa chỗ phụ thuộc PostgreSQL.

6. **Câu hỏi mở**: chỉ giữ những câu vẫn còn ý nghĩa với hướng cải tiến dần. Với mỗi câu, đề xuất một giá trị mặc định để công việc có thể bắt đầu ngay khi tôi chưa trả lời.
