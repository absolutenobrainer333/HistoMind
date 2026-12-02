# Ghi chú sửa kế hoạch 7 bước: những chỗ lệch với source thật

Tài liệu này đối chiếu kế hoạch cải tiến 7 bước với mã nguồn v0.4.0 (kiểm tra ngày 01/12/2026). Tôi đồng ý với hướng đi chung. Những điểm dưới đây cần sửa trước khi bắt đầu, hoặc trong lúc thực hiện bước tương ứng.

## Bước 0 (mới): kiểm tra trước khi bắt đầu

**Có lấy được dữ liệu từ D1 của Site cũ không?**

D1 hiện thuộc nền tảng hosting của Site, không thuộc tài khoản Cloudflare của tôi. Lệnh `wrangler d1 export` có thể không dùng được với DB đó. Bản bàn giao cũng ghi rõ "không bao gồm dữ liệu đang lưu trên cloud".

Cần xác định việc này ngay từ đầu, vì nó quyết định `legacy_works_archive` có cần thiết hay không:
- Nếu **không xuất được**, hoặc dữ liệu cũ chỉ là dữ liệu thử: bỏ `legacy_works_archive` và `scripts/archive-legacy-works.mjs`. Chỉ chuyển học liệu, bằng cách giáo viên chép lại nội dung hoặc chạy lại seed.
- Nếu **xuất được**: giữ phương án archive như kế hoạch.

## Bước 1: bundler và Workers Static Assets

1. **Test phụ thuộc vào bản build tự viết.**
   - 6/8 tệp test import `../dist/server/index.js`, là output của `scripts/build.mjs`.
   - Test `Homepage and all embedded assets are served` kiểm tra đúng hằng `ASSETS`.
   - Các test UI (`classroom-ui`, `library-ui`, `maps-ui`) nạp `src/*.js` qua `vm.SourceTextModule`.

   Khi chuyển sang `env.ASSETS`, cần thêm một **mock `env.ASSETS`** trong test và trỏ test sang `src/worker.js`. Vì vậy "32/32 giữ nguyên" chỉ đúng về **hành vi được kiểm tra**; phần khung chạy test vẫn phải sửa.
2. **Mất header bảo mật trên tệp tĩnh.** Mặc định, Workers Static Assets trả tệp tĩnh **mà không chạy qua Worker**. Khi đó `index.html` sẽ mất CSP, `nosniff` và `no-store`, hiện do `worker.js` gắn vào. Có hai cách xử lý (cần xác minh với tài liệu Cloudflare hiện hành):
   - đặt tệp `public/_headers`; hoặc
   - bật chế độ cho Worker chạy trước khi trả asset (`run_worker_first`).

   Cần thêm test khẳng định trang chủ vẫn có header CSP.
3. **Frontend dùng chung module với server.** `app.js`, `production-client.js` và `classroom-client.js` import `./characters.js`, mà tệp này import `./content.js`; server cũng dùng hai tệp này. Không thể chỉ chuyển JS client sang `public/`. Cần chọn một trong hai:
   - dùng esbuild để đóng gói riêng phần client; hoặc
   - giữ các module dùng chung ở nơi được phục vụ như tệp tĩnh.

   Lưu ý: sau Bước 2 thì frontend không còn import `characters.js`, nên vấn đề này tự hết.
4. **Sai tên thư mục test.** Kế hoạch đặt test mới ở `test/build-bundle.test.js`, nhưng script test chỉ chạy `tests/*.test.mjs`. Test đặt ở `test/` sẽ **không bao giờ chạy**.
5. **Sai mô tả `/api/status`.** Endpoint này hiện trả `{enabled}`, không có trường `db`. Muốn có `db` thì phải thêm vào và cập nhật test `Missing credentials never silently masquerade as live AI`, vì test này so sánh `deepEqual` với `{enabled:false}`.
6. **Thêm helper giả lập đăng nhập trong test, ngay ở Bước 1.** Gần như mọi test đang tự gắn header `oai-authenticated-user-*`. Nên gom việc này vào một helper chung như `asUser(role, id)`. Khi đến Bước 3, chỉ cần sửa helper này thay vì sửa từng test.

## Bước 2: hợp nhất dữ liệu

1. **Danh sách nhân vật cứng nằm ở nhiều chỗ hơn kế hoạch liệt kê.** Ngoài `worker.js` và `app.js`, các chỗ sau vẫn kiểm tra `characters.some(...)` trên mảng cứng:

   | Tệp | Dòng |
   |---|---|
   | `src/classroom.js` | 68 |
   | `src/dialogue.js` | 18–19 |
   | `src/library.js` | 8, 41 |
   | `src/production.js` | 18 |

   Tất cả phải chuyển sang tra bảng `characters` trong D1.
2. **`validatePackage` bắt buộc đường dẫn bản đồ cố định.** Dòng 12 trong `library.js` yêu cầu `s.map === '/assets/map-'+id+'.jpg'`. Muốn mỗi giai đoạn có bản đồ riêng thì phải nới quy tắc này, ví dụ: đường dẫn nằm trong `/assets/`, hoặc là mã của một asset đã đăng ký.
3. **Gói học liệu đã lưu trong D1 không có các trường mới.** Các gói hiện có trong D1 (`draft_json`, `published_json`) không có `characterMeta`, `verificationItems` hay `persona`. Nếu `validatePackage` bắt buộc các trường này, thì giáo viên sẽ không công bố lại được gói cũ, và UI đọc metadata từ API sẽ lỗi.

   Cần chọn một trong hai:
   - một script vá JSON cho các gói cũ (lưu ý: trigger sẽ ghi thêm một dòng vào `content_history`, như vậy là chấp nhận được); hoặc
   - cho phép thiếu trường và lấy giá trị mặc định từ seed.
4. **Metadata nhân vật không nên chỉ nằm trong gói có phiên bản.** Hiện thư viện nhân vật luôn hiện đủ 5 nhân vật, kể cả khi hồ sơ chưa được duyệt. Nếu tên, ảnh và mô tả chỉ nằm trong `published_json`, thì nhân vật chưa duyệt hoặc đã thu hồi sẽ biến mất khỏi danh sách.

   Nên tách làm hai:
   - **Thông tin hiển thị** (tên, ảnh, thời kỳ, chú thích ảnh AI): lưu trong bảng `characters`.
   - **Nội dung cần duyệt** (giai đoạn, nguồn, quiz, persona): lưu trong gói.
5. **Bỏ cột `has_static_quiz_migrated`.** Cột này không có chỗ nào dùng tới. Thay vào đó, script chuyển dữ liệu nên chạy lại nhiều lần mà không gây lỗi (idempotent).

## Bước 3: đăng nhập tự chủ

1. **Header `oai-*` được đọc ở 4 module, không phải 2.** Ngoài `production.js` và `classroom.js`, còn `dialogue.js:13` và `library.js:38`. Cả 4 phải lấy danh tính qua `src/auth.js`.
2. **Lớp học cũ sẽ không còn chủ.** `classrooms.owner_id` và `content_packages.actor_id` đang lưu định danh của nền tảng cũ, không phải email. Khi giáo viên đăng nhập bằng Google, họ có `staff_users.id` mới nên không còn sở hữu lớp cũ. Cần chọn một cách:
   - đóng các lớp cũ và chuyển chúng vào phần lưu trữ chỉ đọc; hoặc
   - viết script gán lại chủ lớp theo cách thủ công.
3. **Quan hệ giữa `students` và `class_members` chưa rõ.** Khi mỗi học sinh chỉ thuộc một lớp, bảng `class_members` gần như thừa. Kế hoạch cần nêu rõ:
   - `students.id` có được dùng làm `user_id` trong `class_members`, `assignment_works`, `submissions` và `usage_limits` hay không;
   - `learner_code` lấy từ `students.pseudonymous_code`.
4. **Khóa cứng tài khoản dễ bị bạn cùng lớp phá.** Bí danh là thông tin công khai trong lớp. Với quy tắc "sai lần 3 → khóa cứng, chờ giáo viên", một bạn trong lớp có thể cố tình gõ sai để khóa tài khoản người khác. Đề xuất:
   - chỉ khóa tạm thời có tăng dần thời gian (tối đa khoảng 60 phút);
   - giáo viên có nút mở khóa;
   - giáo viên thấy được số lần thử sai.
5. **Cấp lại mã khôi phục phải mở khóa luôn.** Khi giáo viên cấp lại mã: đặt `failed_login_attempts = 0` và `locked_until = NULL`.

## Bước 4: lưu hội thoại

**Đây là thay đổi về quyền riêng tư.** v0.4.0 cam kết "không lưu hội thoại tập trung". Từ Bước 4, câu hỏi của học sinh được lưu trong D1. Vì vậy cần làm ngay trong bước này, không đợi giai đoạn sau:
- Cập nhật dòng thông báo dưới ô chat và README.
- Đặt thời hạn lưu mặc định (ví dụ hết năm học), kèm một job xóa định kỳ (Cron Trigger).
- Lọc PII **trước khi lưu**: che số điện thoại, email, CCCD trong `user_message`.

## Bước 5: nhập vai và hậu kiểm

1. **Bật/tắt nhập vai không phải tức thời.** Trên Cloudflare, đổi biến môi trường cũng tạo ra một phiên bản triển khai mới. Việc đổi vẫn nhanh, nhưng không thể coi là "không cần deploy". Nếu cần bật/tắt thật sự tức thời, hãy lưu cờ trong D1 và cho giáo viên hoặc admin bật/tắt trên giao diện.
2. **Ngân sách 20 giây có thể không đủ.** Trường hợp xấu nhất gồm 4 lần gọi LLM: sinh, kiểm tra, sinh lại, kiểm tra lại. Cần đo thực tế. Nếu vượt ngân sách, hãy bỏ bước retry và hạ cấp an toàn ngay.

## Câu hỏi mở cần bổ sung

**Gói trả phí của Gemini API.** Theo điều khoản tôi biết, nội dung gửi qua gói miễn phí của Gemini API có thể được Google dùng để cải thiện sản phẩm; gói trả phí thì không. Người dùng ở đây là học sinh dưới 18 tuổi, nên mặc định đề xuất là **dùng gói trả phí** từ khi thí điểm với lớp thật. Cần xác minh lại điều khoản hiện hành trước khi quyết định.

## Đánh giá ước lượng thời gian

Ước lượng 22–29 ngày là hợp lý cho phần chức năng. Cần cộng thêm khoảng 2–3 ngày cho các việc sau:
- sửa khung chạy test (Bước 1 và Bước 3);
- vá các gói học liệu cũ trong D1 (Bước 2);
- làm phần thông báo và thời hạn lưu hội thoại (Bước 4).
