# Prompt: Lập kế hoạch xây dựng website đối thoại với nhân vật lịch sử

## Vai trò và nhiệm vụ

Bạn là kiến trúc sư phần mềm kiêm người thiết kế sản phẩm giáo dục. Tôi muốn làm một website cho học sinh Việt Nam học lịch sử bằng cách đối thoại với nhân vật lịch sử. Tôi đã có một bản thử nghiệm tên **HistoMind AI (v0.4.0)**. Bên dưới là mô tả đầy đủ những gì bản này đang làm, cách nó được xây dựng và những giới hạn đã biết.

Hãy lập một **kế hoạch triển khai theo giai đoạn** cho phiên bản mới, gồm:

1. Đánh giá bản hiện tại: tính năng nào nên giữ nguyên ý tưởng, nên làm lại, hoặc nên bỏ. Nêu lý do.
2. Kiến trúc đề xuất: stack, mô hình dữ liệu, xác thực, cách gọi LLM, cách quản lý học liệu. So sánh ngắn gọn với kiến trúc hiện tại.
3. Danh sách tính năng theo mức ưu tiên (MVP, giai đoạn 2, giai đoạn 3), mỗi tính năng có tiêu chí hoàn thành.
4. Lộ trình theo giai đoạn: mỗi giai đoạn có đầu ra kiểm chứng được, rủi ro và cách kiểm thử.
5. Kế hoạch chuyển dữ liệu (nếu giữ D1 hoặc đổi sang cơ sở dữ liệu khác).
6. Các câu hỏi mở mà tôi cần trả lời trước khi bắt đầu.

Nếu thiếu thông tin để quyết định, hãy nêu giả định thay vì tự bịa yêu cầu.

## Mục tiêu của tôi cho bản mới

> (Tôi sẽ điền phần này. Ví dụ: muốn nhân vật trả lời theo lối nhập vai tự nhiên hơn; có hội thoại nhiều lượt; thêm nhiều nhân vật; tự host thay vì phụ thuộc nền tảng hiện tại; mở cho nhiều trường…)

- …
- …

---

## 1. Tổng quan sản phẩm hiện tại

- Đối tượng: học sinh phổ thông và giáo viên lịch sử. Toàn bộ giao diện bằng tiếng Việt.
- Triết lý: AI **không được bịa** dữ kiện hay lời nói của nhân vật. Mọi câu trả lời tách ba lớp: **Dữ kiện có nguồn / Diễn giải / Lời thoại mô phỏng**. Học liệu phải được giáo viên đối chiếu và duyệt thì học sinh mới dùng được.
- Luồng học 4 bước: **01 Đọc tư liệu → 02 Đối thoại → 03 Kiểm chứng → 04 Phiếu học tập (kết luận)**, cộng thêm mục **05 Lớp học** và trang **Hướng dẫn giáo viên**.
- Ảnh chân dung nhân vật do AI tạo, luôn ghi chú "không phải chân dung xác thực".

## 2. Nhân vật và học liệu khởi tạo

5 hồ sơ nhân vật, khai báo cứng trong mã (`src/characters.js`, `src/content.js`, `src/library-seed.js`):

| Nhân vật | Chủ đề | Mốc | Số giai đoạn |
|---|---|---|---|
| Hai Bà Trưng | Khởi nghĩa Hai Bà Trưng | 40–43 | 2 (năm 40, 42–43) |
| Lý Công Uẩn | Dời đô Hoa Lư → Đại La | 1010 | 2 (1010, 1014) |
| Trần Hưng Đạo | Chiến thắng Bạch Đằng | 1288 | 1 |
| Nguyễn Trãi | Bình Ngô đại cáo, khởi nghĩa Lam Sơn | 1418–1428 | 4 |
| Quang Trung | Ngọc Hồi – Đống Đa | 1789 | 1 |

Mỗi hồ sơ có: tên, thời kỳ, câu hỏi dẫn dắt, đoạn giới thiệu, 3 câu hỏi gợi ý, nguồn (bảo tàng, báo chính phủ, SGK, bài nghiên cứu, kèm URL thật), một lược đồ lịch sử (ảnh JPEG, ghi nguồn, vị trí trang/hình, hướng dẫn đọc chú giải, câu hỏi gợi ý, cảnh báo giới hạn).

**Cấu trúc gói học liệu** (lưu dạng JSON trong DB):
- `stages[]` (1–12): `id`, `label`, `cutoff` (năm giới hạn), `focus` (hướng dẫn đọc), `map`, `mapScope`.
- `sources[]` (1–12): `title`, `publisher`, `author`, `publication`, `url` (bắt buộc HTTPS), `kind`, `limit` (giới hạn của nguồn), `reviewed`.
- `passages[]` trong mỗi nguồn (1–20): `summary`, `quote` (≤300 ký tự, tùy chọn), `quoteVerified`, `eventYear`, `location`, `keywords`.

## 3. Danh sách tính năng hiện có

### 3.1. Phía học sinh

**Chọn nhân vật và đọc hồ sơ**
- Thư viện thẻ nhân vật (ảnh, tên, năm, thời kỳ); chọn qua query `?character=<id>`.
- Trang hồ sơ: tình huống khởi đầu, câu hỏi lớn, thẻ nhân vật, danh sách thẻ nguồn (mở rộng từng đoạn dẫn chứng, vị trí, giới hạn, trích nguyên văn đã xác minh, liên kết nguồn gốc).
- **Bộ chọn giai đoạn lịch sử**: đổi giai đoạn sẽ lọc đoạn dẫn chứng theo `eventYear <= cutoff` và đổi hướng dẫn đọc bản đồ.
- **Panel lược đồ lịch sử**: ảnh, nguồn, vị trí trong tài liệu, ghi chú giới hạn, chú giải, câu hỏi gợi ý; hộp thoại phóng to có nút zoom 2×.
- Banner trạng thái học liệu: "đã duyệt · phiên bản N", "chờ giáo viên duyệt", hoặc "bản nháp cho giáo viên".

**Đối thoại** (`/api/chat`, `/api/dialogue/sample`)
- Hai chế độ:
  - **Đọc dẫn chứng (không dùng AI)**: chuẩn hóa tiếng Việt bỏ dấu, tách từ, bỏ stopword, chấm điểm theo từ khóa và lấy tối đa 2 đoạn có ≥2 từ trùng.
  - **Gemini**: gửi danh sách đoạn đã duyệt trong giai đoạn đang chọn. Model chỉ được trả JSON có cấu trúc `{evidenceIds (enum, ≤4), interpretation, followup}`, temperature 0.1, timeout 25 giây.
- **Máy chủ tự dựng câu trả lời** từ đoạn đã duyệt: `fact` = tóm lược các đoạn được chọn; `quotes` chỉ lấy từ đoạn có `quoteVerified`; `simulation` là **một câu cố định** do hệ thống viết. Model không được tự viết dữ kiện hay trích dẫn.
- **Chặn vượt thời gian**: dùng regex tìm năm > cutoff hoặc từ khóa hiện đại (internet, facebook, điện thoại, AI, máy bay, xe tăng…), áp dụng cho cả câu hỏi và câu trả lời của model.
- Kiểm tra mã dẫn chứng: phải thuộc đúng phiên bản và giai đoạn; mã lạ thì từ chối.
- Hiển thị câu trả lời: nhãn chế độ, 3 lớp (dữ kiện / diễn giải / lời thoại mô phỏng), nút "Đối chiếu nguồn", câu hỏi tiếp theo, phiên bản học liệu và giai đoạn, danh sách dẫn chứng mở rộng được, hộp trích nguyên văn.
- Câu hỏi gợi ý bấm để điền sẵn; giới hạn 1–1.000 ký tự; cảnh báo không nhập thông tin cá nhân.
- **Mỗi câu hỏi được xử lý độc lập**: không có lịch sử hội thoại gửi lên model, hội thoại mất khi tải lại trang và không được lưu trên máy chủ.

**Kiểm chứng (bài luyện)**
- 3 phát biểu; học sinh phân loại mỗi câu là Dữ kiện, Diễn giải hay Lời thoại mô phỏng. Có chấm và giải thích từng câu. Lựa chọn lưu trong localStorage. Bộ câu hỏi lấy từ dữ liệu tĩnh, không lấy từ gói học liệu đã duyệt.

**Phiếu học tập**
- 4 mục: Nhận định ban đầu, Bằng chứng và giới hạn nguồn, Một góc nhìn khác, Kết luận sau kiểm chứng (mỗi mục ≤5.000 ký tự; bắt buộc có kết luận khi nộp).
- Tự lưu vào localStorage theo nhân vật hoặc nhiệm vụ; thanh tiến độ "x/4 mục"; tải phiếu `.txt`; xuất CSV của phiếu hiện tại; xóa bài trên thiết bị.
- **Nộp bài** lên máy chủ (tự học: mỗi tài khoản/nhân vật một bài, nộp lại sẽ ghi đè), **tải lại bài đã nộp**.

**Lớp học (vai trò học sinh)**
- Tham gia lớp bằng mã 12 ký tự hex; xem danh sách lớp và nhiệm vụ; trạng thái (chưa nộp / đã nộp / đã chấm x/20).
- Mở nhiệm vụ thì phiếu gắn với nhiệm vụ đó (`?character=…&assignment=…`). Có kiểm tra nhân vật khớp nhiệm vụ.
- Nộp trễ vẫn được nhận và đánh dấu. Bài đã chấm bị khóa nộp lại. Học sinh xem điểm từng tiêu chí và nhận xét.

### 3.2. Phía giáo viên

**Biên tập và duyệt học liệu** (`/api/library/*`)
- Chọn hồ sơ. Lần đầu dùng bản seed làm bản nháp.
- Sửa toàn bộ gói: tên, ghi chú, giai đoạn (nhãn, năm giới hạn, hướng dẫn đọc, phạm vi bản đồ), nguồn (thêm/xóa/sửa metadata), đoạn dẫn chứng (thêm/xóa/sửa tóm lược, vị trí, năm, từ khóa, câu trích).
- Checkbox "đã đối chiếu nguồn" cho từng nguồn và "đã xác minh câu trích" cho từng đoạn.
- **Lưu nháp** không ảnh hưởng bản học sinh đang dùng.
- **Duyệt và công bố** chỉ chạy khi: mọi nguồn đã đánh dấu reviewed, mọi câu trích đã verified, có nhận xét duyệt, có xác nhận.
- **Thu hồi**: cần ghi lý do; dừng đối thoại của hồ sơ đó.
- **Khóa lạc quan** theo `revision`: hai người sửa cùng lúc thì người sau bị từ chối (409).
- Lịch sử thay đổi: DB trigger ghi snapshot mỗi lần cập nhật; UI hiển thị 50 bản gần nhất. Chưa có chức năng khôi phục.
- Giáo viên xem trước được bản nháp chưa công bố trên trang học sinh.

**Lớp học (vai trò giáo viên)**
- Tạo lớp và nhận mã tham gia; đóng/mở lớp (đóng lớp thì dừng tham gia, giao bài, nộp bài nhưng vẫn giữ dữ liệu); xem danh sách thành viên theo mã giả danh.
- Giao nhiệm vụ: tên, yêu cầu, nhân vật, hạn nộp theo giờ Việt Nam (tùy chọn, phải ở tương lai). Chưa sửa/xóa được nhiệm vụ.
- Xem bài theo nhiệm vụ (phân trang 50), đánh dấu nộp muộn.
- **Chấm 5 tiêu chí**, mỗi tiêu chí 0–4 điểm, tổng 20: Hiểu bối cảnh, Giải thích quyết định, Nhìn nhận nhiều góc độ, Sử dụng bằng chứng, Phân biệt dữ kiện và mô phỏng. Kèm nhận xét. Chấm trên revision cũ thì bị từ chối.
- **Mở lại bài**: xóa điểm và nhận xét để học sinh sửa (có hộp xác nhận).
- Xuất CSV theo nhiệm vụ (bài, nộp muộn, điểm từng tiêu chí, tổng, nhận xét).
- Bảng bài nộp tự học: phân trang, xuất toàn bộ CSV.
- Trang hướng dẫn: gợi ý tiết học 45 phút, lưu ý trước khi thực nghiệm, bảng tiêu chí dự thảo.

### 3.3. Hệ thống, bảo mật, vận hành
- **Xác thực**: dựa hoàn toàn vào header do nền tảng hosting chèn vào (`oai-authenticated-user-id`, `oai-authenticated-user-email`). Không có hệ thống đăng nhập riêng.
- **Phân quyền giáo viên**: so email với biến môi trường `TEACHER_EMAILS`.
- **Mã học sinh giả danh**: `HS-` + 12 ký tự hex đầu của SHA-256(user_id).
- **Giới hạn mỗi giờ theo tài khoản** (bảng `usage_limits`): chat AI 30, đọc dẫn chứng 90, nộp bài 60, sửa học liệu 60, thao tác lớp 90.
- Chống CSRF bằng kiểm tra header `Origin`; bắt buộc `Content-Type: application/json`; giới hạn kích thước body bằng stream reader; kiểm tra độ dài mọi trường văn bản.
- CSP chặt, `nosniff`, `no-store`. Chống CSV formula injection. Toàn bộ DOM dựng bằng `textContent` (không dùng innerHTML).
- Khóa API Gemini chỉ nằm trên máy chủ. `/api/session` và `/api/status` báo trạng thái đăng nhập, quyền giáo viên, DB và AI.

## 4. Kiến trúc kỹ thuật hiện tại

- **Runtime**: Cloudflare Worker, triển khai qua "Sites" của một nền tảng bên thứ ba (`.openai/hosting.json`). Cơ sở dữ liệu D1 (SQLite) với binding `DB`.
- **Frontend**: HTML/CSS/JS thuần (ES modules), không framework. `index.html` viết cứng cho Lý Công Uẩn rồi được JS sửa lại DOM theo nhân vật đang chọn. Một trang duy nhất, chuyển view bằng hash.
- **Build** (`scripts/build.mjs`): tự viết, nối các file backend thành một `dist/server/index.js` bằng cách xóa dòng `import`, nhúng mọi asset (kể cả ảnh JPEG dạng base64) vào một hằng `ASSETS`.
- **Chạy local** (`scripts/serve.mjs`): server Node bọc Worker, chỉ nghe loopback. Không giả lập đăng nhập hay D1, nên phần lớn tính năng không chạy được ở local.
- **Bảng DB** (`drizzle/*.sql`, viết SQL tay, không dùng ORM):
  - `submissions` (bài tự học, PK user+character)
  - `usage_limits`
  - `classrooms`, `class_members`, `assignments`, `assignment_works` (có `revision`, `scores` dạng JSON, `feedback`, `graded_at`)
  - `content_packages` (draft_json, published_json, revision), `content_history` (ghi bằng trigger)
- **Kiểm thử**: `node:test` + `jsdom` + `node:sqlite`, 32 test (nguồn/nhân vật, HTTP, phản hồi model giả lập, phân quyền, lưu/sửa bài, quota, duyệt/công bố/thu hồi, luồng UI giáo viên–học sinh, bản đồ). Chưa test với Gemini thật và chưa kiểm tra hình ảnh trên trình duyệt thật.
- **LLM**: Google Gemini `generateContent` với `responseSchema`; tên model lấy từ biến `GEMINI_MODEL`.

## 5. Giới hạn và nợ kỹ thuật đã biết

1. **Chưa phải "đối thoại với nhân vật" đúng nghĩa**: lời thoại mô phỏng là một câu cố định; AI chỉ chọn mã đoạn và viết diễn giải ngắn. Không có giọng nhân vật, không nhập vai, không nhớ ngữ cảnh nhiều lượt.
2. **Hai hệ dữ liệu song song**: dữ liệu tĩnh cũ (`characters.js`/`content.js`: nguồn, câu trả lời mẫu, quiz) và gói học liệu trong DB. Quiz vẫn lấy từ dữ liệu tĩnh nên có thể lệch với học liệu đã duyệt.
3. **Hai kho bài nộp**: `submissions` (tự học) và `assignment_works` (nhiệm vụ).
4. **Thêm nhân vật phải sửa mã**: danh sách nhân vật, seed, bản đồ (đường dẫn bắt buộc `/assets/map-<id>.jpg`, một ảnh cho mọi giai đoạn) đều cứng trong code. Nhân vật không tồn tại thì tự rơi về Lý Công Uẩn.
5. **Phụ thuộc nền tảng hosting** cho xác thực; danh sách giáo viên quản lý bằng biến môi trường; không có quản trị người dùng hay trường/lớp nhiều cấp.
6. Truy xuất bằng từ khóa đơn giản, chưa có tìm kiếm ngữ nghĩa. Chặn thời gian bằng regex nên chưa kiểm chứng được ngữ nghĩa.
7. Chưa có: sửa/xóa nhiệm vụ, lịch sử chấm, khôi phục phiên bản học liệu, mô tả mức điểm cho từng tiêu chí, chính sách lưu trữ/xóa dữ liệu, dashboard thống kê.
8. Build tự viết và nhúng ảnh base64 vào bundle Worker, khó mở rộng khi có nhiều ảnh. Mã frontend dồn nhiều logic trên một dòng, khó bảo trì.
9. Môi trường local không dùng được để phát triển các luồng cần đăng nhập/DB.

## 6. Ràng buộc nên giữ (trừ khi bạn có lý do thuyết phục để đổi)

- Không để AI bịa dữ kiện, trích dẫn hay lời nói của nhân vật; mọi dữ kiện phải truy được về đoạn tư liệu đã được giáo viên duyệt.
- Tách rõ Dữ kiện / Diễn giải / Mô phỏng trên giao diện.
- Giới hạn kiến thức theo mốc thời gian của giai đoạn đang chọn.
- Quy trình giáo viên duyệt và công bố, có phiên bản và nhật ký.
- Dữ liệu học sinh dùng mã giả danh; không thu thập thông tin cá nhân; khóa API chỉ ở máy chủ.
- Giao diện tiếng Việt và phù hợp học sinh phổ thông.
