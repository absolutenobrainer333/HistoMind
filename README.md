# HistoMind AI — bản nghiệm thu riêng tư

Bản 0.4 gồm năm hồ sơ nhân vật, đối thoại theo học liệu đã duyệt, bài luyện, lớp học và phiếu học tập. Chân dung do AI tạo, không phải chân dung xác thực. Lược đồ lịch sử có nguồn và chú thích phạm vi. Học liệu cần giáo viên nghiệm thu.

## Chạy cục bộ

Node.js 22.13 trở lên (cần `node:sqlite`). Chạy `npm install`, `npm run build`, `npm test`, `npm start`. Truy cập http://127.0.0.1:4173.

- Server dùng [Hono](https://hono.dev) (`src/worker.js`), build bằng esbuild thành `dist/server/index.js`. Cùng một bản build chạy được trên Node (`scripts/serve.mjs`, qua `@hono/node-server`) và trên Cloudflare Worker.
- Dữ liệu lưu SQLite tại `data/histomind.sqlite` (đổi bằng `DB_FILE`). Migration trong `drizzle/` tự áp dụng khi khởi động.
- `.env` được đọc tự động. Các biến: `PORT`, `HOST`, `DB_FILE`, `TEACHER_EMAILS`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `TTS_URL`, `TRUST_PROXY`.

## Đăng nhập

Mặc định (`AUTH_MODE` không đặt) ứng dụng tự quản lý tài khoản (`src/auth.js`, giao diện ở mục **Tài khoản**, `src/auth-client.js`):

- Ai cũng đăng ký được bằng email và mật khẩu (8–128 ký tự). Email nằm trong `TEACHER_EMAILS` có vai trò giáo viên, các tài khoản khác là học sinh.
- Mật khẩu băm PBKDF2-SHA256 (100.000 vòng, salt riêng). Phiên đăng nhập là cookie `hm_session` (HttpOnly, SameSite=Lax, Secure khi chạy HTTPS, 30 ngày). DB chỉ lưu SHA-256 của token.
- API: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout` (chỉ nhận yêu cầu cùng Origin); `GET /api/session` cho biết trạng thái.
- Mọi header `oai-authenticated-*` do trình duyệt gửi lên đều bị bỏ qua; danh tính chỉ lấy từ phiên hợp lệ. Giới hạn 20 lần đăng nhập / 10 lần đăng ký mỗi giờ cho mỗi email.
- `AUTH_MODE=platform`: tin header danh tính do nền tảng (Sites) gắn, dùng khi deploy sau gateway xác thực. `npm start` từ chối chế độ này.

## Học liệu chưa duyệt

Hồ sơ nhân vật chưa được giáo viên công bố vẫn trò chuyện được bằng **học liệu mặc định** (`src/library-seed.js`). Giao diện ghi rõ "chưa được giáo viên duyệt" và câu trả lời ghi "Học liệu mặc định (chưa duyệt)". Khi giáo viên công bố, bản đã duyệt được dùng thay thế. Hồ sơ giáo viên đã **thu hồi** thì bị chặn. Đặt `REQUIRE_REVIEW=1` để quay lại quy tắc cũ: chỉ đối thoại khi đã có bản duyệt.

Chia sẻ ra ngoài qua ngrok: chạy `TRUST_PROXY=1 npm start` rồi `ngrok http 4173`. `TRUST_PROXY=1` để server nhận biết HTTPS (kiểm tra Origin, cookie Secure). Lưu ý: ai có link cũng tự đăng ký được và dùng được Gemini theo quota của mỗi tài khoản.

## Triển khai

Cloudflare Worker trên Sites, cơ sở dữ liệu D1 với binding DB. SQL migration và journal ở drizzle/. Không tạo bảng trong request. Dùng hosting.json với project_id hiện có, không tạo Site mới. Build nhúng ảnh JPEG và các tài nguyên frontend. PNG gốc được giữ trong mã nguồn để lưu bản chất lượng cao.

Biến môi trường máy chủ:
- GEMINI_API_KEY: secret, không đưa vào Git hoặc frontend.
- GEMINI_MODEL: model hỗ trợ generateContent và structured output; xác minh model khả dụng bằng khóa trước khi cấu hình.
- TEACHER_EMAILS: danh sách email giáo viên phân cách bằng dấu phẩy, lưu secret.

Khi deploy trên Sites: chạy migration `0003_quiz` và `0004_auth` cho D1. Nếu dùng đăng nhập của Sites thì đặt `AUTH_MODE=platform`; nếu không, ứng dụng dùng đăng nhập email + mật khẩu ở trên. Endpoint ghi bài dùng mã người dùng được xác thực; học sinh không thể chọn chủ sở hữu bài. Endpoint giáo viên kiểm tra email theo cấu hình máy chủ. Không mở máy chủ local ra mạng: nó không phải gateway xác thực và chỉ phục vụ loopback.

## Dữ liệu

Bản nháp và bài luyện lưu trong localStorage. Nút Nộp bài gửi bốn mục lên D1; mỗi tài khoản/nhân vật có một bài hiện tại, nộp lại sẽ thay thế. Mã HS là mã giả danh dựa trên định danh tài khoản, không phải ẩn danh tuyệt đối. Giáo viên được xem và xuất CSV bài nộp. CSV có phòng ngừa công thức từ dữ liệu nhập. Không lưu hội thoại tập trung; mỗi câu hỏi AI gửi riêng đến Google. Không nhập thông tin cá nhân vào câu hỏi hoặc bài làm.

Có giới hạn 30 câu hỏi AI và 60 lần nộp bài mỗi giờ cho mỗi tài khoản. Bảng usage_limits giữ bộ đếm sử dụng, không có nội dung câu hỏi. Chính sách lưu trữ/xóa dữ liệu cho nghiên cứu cần được nhà trường chốt trước khi mở cho học sinh.

## Nghiệm thu

32 kiểm thử ở tests/: nguồn/nhân vật, ảnh, HTTP, câu trả lời mô hình giả lập, phân quyền, lưu/sửa bài với SQLite thật, giới hạn đầu vào, quota, duyệt/công bố/thu hồi và luồng giao diện giáo viên–học sinh. Kiểm thử giả lập không thay thế gọi Gemini thật. Cần kiểm tra trên Site: đăng nhập, duyệt một hồ sơ sau đối chiếu, nộp một phiếu nghiệm thu, mở trang giáo viên, xuất CSV, chọn từng nhân vật và thử Gemini sau cấu hình khóa.

Bản riêng tư hiện chỉ cấp quyền cho chủ sở hữu. Không đổi sang công khai hoặc thêm người xem nếu chưa có yêu cầu. Cấp quyền truy cập Site và vai trò giáo viên là hai bước riêng.

## Lớp học và nhiệm vụ (0.3)

- Giáo viên đã được cấu hình TEACHER_EMAILS tạo lớp và nhận mã tham gia 12 ký tự. Mã lớp không cấp quyền truy cập Site; Site vẫn riêng tư.
- Học sinh đã có quyền truy cập đăng nhập, vào Lớp học và nhập mã. Thành viên hiển thị bằng mã giả danh HS.
- Giáo viên phụ trách tạo nhiệm vụ gồm tên, yêu cầu, nhân vật và hạn nộp tùy chọn theo giờ Việt Nam. Nhiệm vụ đã tạo được giữ nguyên; hiện chưa có sửa/xóa nhiệm vụ.
- Học sinh mở nhiệm vụ, làm phiếu và nộp. Bài lưu riêng theo nhiệm vụ, không trộn với bài tự học hoặc nhiệm vụ khác cùng nhân vật. Vẫn nhận bài trễ và ghi nhận nộp muộn.
- Giáo viên chấm 5 tiêu chí, mỗi tiêu chí nguyên 0–4 điểm, ghi phản hồi và xuất CSV theo nhiệm vụ. Giáo viên khác không được đọc/chấm lớp mình không phụ trách.
- Bài đã chấm khóa nộp lại. Mở lại bài sẽ bỏ điểm/nhận xét hiện tại; giao diện yêu cầu xác nhận trước thao tác. Không có lịch sử chấm trong bản này.
- Đóng lớp dừng tham gia, giao nhiệm vụ và nộp bài, nhưng giữ bài và điểm để đọc. Có thể mở lại lớp.
- Migration 0001 thêm bảng mới, không sửa migration đã áp dụng và không di chuyển/xóa bài tự học cũ.
- Kiểm thử gồm SQLite thật và DOM jsdom cho luồng giáo viên/học sinh. DOM test không thay thế kiểm tra hình ảnh trên trình duyệt thật.

## Học liệu có kiểm duyệt (0.4)

- Vào Hướng dẫn dành cho giáo viên → Biên tập và duyệt học liệu. Chọn hồ sơ, mở nguồn gốc, kiểm tra từng tóm lược, niên đại, vị trí và câu trích. Có thể sửa, thêm hoặc bỏ nguồn/đoạn dẫn chứng trong bản nháp.
- Lưu nháp không thay đổi bản học sinh đang đọc. Công bố yêu cầu đánh dấu đã đối chiếu từng nguồn, xác nhận câu trích, nhập nhận xét và xác nhận phát hành. Hệ thống không tự duyệt thay giáo viên. Hồ sơ chưa duyệt không mở đối thoại; giáo viên vẫn xem được bản nháp.
- Thu hồi giữ lịch sử và dừng đối thoại mới. Học sinh đang mở trang có thể còn thấy nội dung đã tải; máy chủ luôn kiểm tra bản công bố ở mỗi yêu cầu mới. Nội dung đã hiển thị không bị xóa từ thiết bị từ xa.
- Dẫn chứng trong câu trả lời chứa mã đoạn, bản tóm lược đã duyệt, vị trí, tác giả, ấn bản/ngày đăng, giới hạn và liên kết. Câu trích chỉ lấy nguyên văn từ đoạn được xác nhận; Gemini không được tự tạo phần dữ kiện hoặc trích dẫn. Diễn giải vẫn cần đối chiếu.
- Chọn giai đoạn lọc đoạn dẫn chứng theo niên đại và đổi hướng dẫn đọc lược đồ. Ảnh là lược đồ tổng hợp có nguồn, không phải lớp địa lý riêng cho từng năm; chú thích nêu rõ điều này. Hai hồ sơ Bạch Đằng và Ngọc Hồi–Đống Đa hiện có một giai đoạn.
- Giới hạn thời gian gồm lọc bằng niên đại, chỉ dẫn mô hình và kiểm tra năm/từ khóa hiện đại. Đây không phải bộ kiểm chứng ngữ nghĩa hoàn hảo; mô hình vẫn có thể diễn giải sai. Không thể suy ra suy nghĩ hay lời nói riêng của nhân vật từ một lược đồ.
- Chế độ Đọc dẫn chứng không gọi AI, chỉ xếp đoạn theo từ khóa; không đảm bảo đoạn tìm được trả lời trọn câu hỏi. Gemini cần cả GEMINI_API_KEY và GEMINI_MODEL trên máy chủ. Cấu hình local không tự đồng bộ lên Site.
- Migration 0002 thêm gói học liệu và nhật ký phiên bản. Mỗi lần sửa/công bố/thu hồi lưu snapshot cùng định danh người biên tập; cập nhật đồng thời bị từ chối để tránh ghi đè. Không xóa hay chuyển bài nộp cũ. Chưa có nút khôi phục phiên bản cũ.
- Trích Chiếu dời đô trong nguồn bảo tàng là bản dịch được đăng lại; nguồn chưa nêu dịch giả/ấn bản nên không gán thêm thông tin. Ảnh bản đồ độ phân giải thấp được giữ nguyên, không tạo thêm chi tiết bằng AI.

Kiểm tra phát hành 0.4: build thành công, 32/32 kiểm thử đạt (bản thêm đăng nhập Hono: 51/51), npm audit không báo lỗ hổng tại thời điểm kiểm tra. Chưa xác minh Gemini bằng khóa thật và chưa hoàn tất kiểm tra hình ảnh trong trình duyệt thật.

## Giọng đọc nhân vật (VieNeu-TTS)

Lời nhân vật được đọc bằng [VieNeu-TTS](https://github.com/pnnbao97/VieNeu-TTS) (Apache 2.0), chạy trên CPU ngay trên máy, không gửi văn bản ra ngoài. Mỗi nhân vật có một giọng riêng, cấu hình trong `src/tts.js` (đổi bằng biến `TTS_VOICES`, dạng JSON):

| Nhân vật | Giọng VieNeu |
|---|---|
| Hai Bà Trưng | Ngọc Linh (nữ, Bắc) |
| Lý Công Uẩn | Thiện Minh (nam, Bắc) |
| Trần Hưng Đạo | Thanh Bình (nam, Bắc) |
| Nguyễn Trãi | Thiền Tâm Đức (nam, Bắc) |
| Quang Trung | Quang Sơn (nam, Trung) |

Cài lần đầu (Python 3.10–3.13, khoảng vài trăm MB model tải về khi chạy lần đầu):

    python -m venv tts-server/.venv
    tts-server/.venv/Scripts/python -m pip install -r tts-server/requirements.txt

Chạy song song với ứng dụng: `npm run tts` (máy chủ ở http://127.0.0.1:8765, nạp model mất khoảng 30–40 giây). Ứng dụng gọi qua `/api/tts` khi biến `TTS_URL` được đặt (bản demo mặc định `http://127.0.0.1:8765`). Khi máy chủ giọng đọc không chạy, ứng dụng tự dùng giọng tiếng Việt của trình duyệt (không dùng giọng Google). VieNeu mặc định chèn watermark vào âm thanh để đánh dấu giọng do AI tạo.

## Quiz của nhiệm vụ (thay Phiếu học tập)

Mỗi nhiệm vụ giáo viên giao có một quiz trắc nghiệm 5–10 câu. Khi giáo viên chọn nhân vật trong form "Giao nhiệm vụ", AI tự tạo quiz từ các đoạn tư liệu đã duyệt của nhân vật; giáo viên đọc lại, sửa, thêm hoặc xóa câu rồi mới giao. Chỉ giáo viên gọi được chức năng tạo quiz (`POST /api/quiz/generate`, tối đa 20 lần mỗi giờ).

- Máy chủ loại câu AI tạo nếu: căn cứ không có trong học liệu, nhắc năm hay từ ngữ sau mốc thời gian, nêu năm/con số không có trong đoạn căn cứ, trích dẫn không khớp, lựa chọn trùng. Thứ tự lựa chọn được xáo lại. Thiếu câu thì thử tạo lại một lần.
- Đề được lưu cố định cùng nhiệm vụ (`assignments.quiz_json`, migration `0003_quiz.sql`). Học sinh không nhận được đáp án trước khi nộp; máy chủ chấm và khóa bài (`quiz_attempts`). Giáo viên xem điểm, cho làm lại, xuất CSV.
- Model: `GEMINI_QUIZ_MODEL` (mặc định `gemini-3.5-flash-lite`). Khi không có AI, giáo viên vẫn tự soạn quiz được.
- Nhiệm vụ cũ dạng tự luận và bài đã nộp vẫn xem được (chỉ đọc); không nhận bài tự luận mới cho nhiệm vụ có quiz.

## Ôn tập (ngân hàng 175 câu)

Mục **Ôn tập** có 5 bộ đề cố định, mỗi nhân vật một bộ 35 câu, giữ nguyên thứ tự trong file Word: Phần I 20 câu nhiều lựa chọn, Phần II 5 câu đúng–sai (mỗi câu 4 ý), Phần III 10 câu trả lời ngắn. Máy chủ chỉ gửi câu hỏi; khi học sinh nộp mới chấm và trả đáp án, giải thích, nguồn. Điểm: mỗi câu/ý là một đơn vị (50 đơn vị một bộ), quy đổi thang 10, kèm thống kê theo mức Biết/Hiểu/Vận dụng. Kết quả lưu theo tài khoản (`review_attempts`, migration `0006_review.sql`); giáo viên xem thống kê từng bộ đề.

Cập nhật bộ đề sau khi sửa file Word:

    python -X utf8 scripts/import_question_bank.py Ngan_hang_175_cau_hoi_5_nhan_vat_Lich_su_THCS.docx
    npm run build

Script dừng nếu có câu thiếu lựa chọn hoặc đáp án. Trả lời ngắn được chấm linh hoạt (không phân biệt hoa thường, bỏ qua dấu câu, chấp nhận cách viết trong ngoặc ở phần đáp án như "XI (11)", "Chiếu dời đô (Thiên đô chiếu)"; gõ không dấu vẫn tính đúng nhưng được nhắc).
