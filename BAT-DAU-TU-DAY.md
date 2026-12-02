# HistoMind – Bàn giao toàn bộ hệ thống

Bản xuất ngày 01/12/2026, phiên bản ứng dụng 0.4.0.

## Thành phần
- src/: mã nguồn giao diện, API, học liệu, chân dung và bản đồ.
- dist/: bản đã build để chạy hoặc đóng gói triển khai.
- scripts/: công cụ build và máy chủ chạy cục bộ.
- drizzle/: các SQL migration và nhật ký cấu trúc cơ sở dữ liệu.
- tests/: bộ kiểm thử tự động.
- .openai/hosting.json: liên kết đến Site hiện có; không tự tạo Site mới khi cập nhật.
- package.json và package-lock.json: cấu hình và phiên bản thư viện.
- README.md: hướng dẫn vận hành, quyền giáo viên và giới hạn chức năng.

## Chạy trên máy
Cài Node.js 22.13 trở lên (có node:sqlite), mở terminal trong thư mục này:

    npm ci
    npm run build
    npm test
    npm start

Mở http://127.0.0.1:4173. Có thể chạy npm start trực tiếp với bản dist đã kèm nếu chỉ cần mở giao diện và đã có Node.js.

Máy chủ local chỉ phục vụ loopback và không giả lập đăng nhập hoặc D1. Chức năng duyệt học liệu, lớp học, nộp bài và đối thoại dựa trên kho học liệu cần môi trường triển khai được xác thực và binding DB. Không đưa máy chủ local trực tiếp ra Internet.

## Cấu hình máy chủ
GEMINI_API_KEY: khóa bí mật Gemini.
GEMINI_MODEL: tên mô hình khả dụng với khóa.
TEACHER_EMAILS: danh sách email giáo viên, phân cách bằng dấu phẩy.
DB: binding D1; áp dụng các migration theo thứ tự trong drizzle/.
Không đặt khóa API trong mã frontend. Tệp .env.example chỉ là mẫu; scripts/serve.mjs không tự nạp tệp .env.

## Phạm vi bản xuất
Đã bao gồm mã nguồn, tài nguyên ảnh, bản build và cấu trúc cơ sở dữ liệu. Không bao gồm dữ liệu đang lưu trên cloud (bài nộp, lớp học, học liệu giáo viên đã chỉnh/duyệt, lịch sử), bí mật máy chủ, lịch sử Git hoặc node_modules. node_modules được cài lại bằng npm ci. Đây không phải bản sao lưu dữ liệu vận hành.
Ảnh chân dung là minh họa AI. Bản đồ giữ nguồn và giới hạn trong ứng dụng. Các tư liệu khởi tạo là bản nháp cần giáo viên đối chiếu và công bố.

Site đang sử dụng: https://histomind-lab-181126.nguyenhuunghiahcmus.chatgpt.site
