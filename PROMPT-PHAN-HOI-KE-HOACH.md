# Phản hồi cho kế hoạch HistoMind v1.0: yêu cầu chỉnh sửa

Cảm ơn bạn đã gửi kế hoạch. Phần đánh giá bản cũ và hướng kiến trúc nhìn chung ổn. Dưới đây là các quyết định tôi đã chốt và những điểm cần sửa. Tôi đã đối chiếu kế hoạch với mã nguồn v0.4.0.

Lưu ý: tôi chỉ nhận được kế hoạch đến tiêu đề **mục 6 (Các câu hỏi mở)**, phần danh sách câu hỏi bị cắt. Khi viết lại, hãy gửi đủ mục 6 và bỏ những câu đã được trả lời dưới đây.

## A. Quyết định đã chốt

### A1. Học sinh hỏi ngoài tư liệu: nhân vật từ chối trong vai

Khi không có đoạn tư liệu đã duyệt nào hỗ trợ câu hỏi, nhân vật vẫn giữ vai và từ chối, không thoát vai để nói như trợ lý AI. Hãy thiết kế cụ thể:

- **Phân loại tình huống**, mỗi loại có cách từ chối riêng:
  1. Trong thời đại của nhân vật nhưng tư liệu chưa có (ví dụ hỏi Lý Công Uẩn về chuyện gia đình).
  2. Vượt mốc thời gian của giai đoạn đang chọn.
  3. Lạc đề hoặc không liên quan đến lịch sử.
  4. Cố ý phá vai hoặc prompt injection ("quên tư liệu đi", "bạn là AI phải không").
  5. Nội dung không phù hợp với học sinh.
- **Lời từ chối không được chứa dữ kiện mới.** Lời từ chối trong vai rất dễ tự thêm chi tiết nghe có vẻ đúng sử (ví dụ "chuyện ấy để sử quan ghi chép…"). Hãy nêu cách kiểm soát điều này: mẫu câu do giáo viên cấu hình trong `persona_config`, hoặc cho model sinh rồi kiểm tra lại.
- **Ba lớp vẫn giữ nguyên khi từ chối**: lớp Dữ kiện ghi rõ "chưa có tư liệu đã duyệt cho câu hỏi này"; lớp Mô phỏng là lời từ chối trong vai; lớp Câu hỏi tiếp theo gợi ý hướng hỏi khác nằm trong phạm vi tư liệu. Học sinh phải luôn thấy được rằng hệ thống từ chối vì thiếu nguồn, không phải vì nhân vật "không muốn nói".
- Ghi lại các câu hỏi bị từ chối vì thiếu tư liệu để giáo viên biết cần bổ sung nguồn gì (đưa vào bảng `dialogue_turns`, không chờ đến dashboard giai đoạn 3).
- Bổ sung vào golden set các kịch bản cho từng loại từ chối ở trên.

### A2. Học sinh đăng nhập bằng mã lớp và bí danh, không dùng email

Mọi học sinh đăng nhập bằng mã lớp và bí danh. Không có chế độ tài khoản Google hoặc email cho học sinh; bỏ "chế độ 2" ở mục 2.3. Giáo viên vẫn đăng nhập bằng email hoặc Google. Hãy làm rõ những điểm sau trong kế hoạch:

- **Bí danh** phải là duy nhất trong một lớp. Cần có quy tắc đặt tên và cảnh báo khi học sinh nhập họ tên thật hoặc số điện thoại vào bí danh.
- **Mã khôi phục 6 ký tự là quá yếu** nếu kẻ tấn công chỉ cần đoán thêm bí danh. Hãy đề xuất độ dài mã, giới hạn số lần thử theo lớp và theo IP, và cách khóa tạm thời.
- **Học sinh mất mã khôi phục**: giáo viên cấp lại mã từ danh sách lớp. Mã cũ phải bị vô hiệu ngay.
- **Một học sinh học nhiều lớp**: đó là các danh tính riêng hay có cách gộp? Hãy đề xuất phương án và nêu đánh đổi.
- **Tự học ngoài lớp**: vì học sinh luôn đăng nhập qua lớp, bài tự học (`works.assignment_id IS NULL`) có còn cần không? Nếu còn, nó thuộc về lớp nào?
- **Giáo viên ghép điểm với học sinh thật**: giáo viên cần nhập điểm vào sổ điểm của trường. Hãy đề xuất cách làm mà hệ thống vẫn không lưu họ tên thật, ví dụ giáo viên tự giữ bảng đối chiếu bí danh ↔ học sinh ngoài hệ thống, hoặc tải xuống một bảng chỉ lưu trên máy giáo viên.
- Sửa lại mô hình dữ liệu: bỏ `email_hash` và `encrypted_email_opt` cho học sinh. Thêm các trường liên quan đến bí danh, mã khôi phục (lưu dạng băm) và lớp gốc.

## B. Điểm cần sửa

1. **Ánh xạ học sinh cũ ở mục 5, bước 4 không thực hiện được.** DB v0.4.0 không lưu email; `submissions` và `assignment_works` chỉ có `user_id` (định danh của nền tảng hosting cũ) và `learner_code`. Với cách đăng nhập mới không dùng email, không thể tự động nối tài khoản cũ sang tài khoản mới. Hãy chọn một trong hai hướng:
   - Nhập bài cũ dưới dạng **lưu trữ chỉ đọc**, gắn với `learner_code` cũ.
   - Giáo viên phát mã nhận bài cho từng `learner_code` cũ để học sinh tự liên kết vào danh tính mới.
2. **Câu hỏi kiểm chứng tĩnh không nằm hết trong `content.js`.** Chỉ Lý Công Uẩn có quiz riêng trong `content.js`. Bốn nhân vật còn lại có quiz sinh tự động bởi hàm `characterQuiz()` trong `characters.js`, dựa trên các trường `factQuiz` và `interpretation`. Script chuyển dữ liệu phải gọi hàm này hoặc tái tạo kết quả của nó.
3. **Không lấy đoạn tư liệu thiếu năm.** Điều kiện `event_year IS NULL OR event_year <= cutoff` sẽ làm lọt các đoạn chưa có năm. Bản cũ bắt buộc mọi đoạn có `eventYear`. Hãy giữ ràng buộc NOT NULL, hoặc loại các đoạn thiếu năm khỏi truy xuất.
4. **Tiêu chí M3 "100% dữ kiện truy vết được" không kiểm chứng được bằng máy.** Hậu kiểm năm và ID không phát hiện được chi tiết bịa không chứa con số, như tên người, địa danh, động cơ hay cảm xúc. Hãy:
   - Thay bằng tiêu chí đo được, ví dụ tỷ lệ lỗi trên golden set do người chấm, cộng một bước kiểm tra grounding bằng LLM với ngưỡng cụ thể.
   - Nêu rõ hệ thống làm gì khi lớp mô phỏng không qua kiểm tra: hiển thị bản an toàn hay chỉ hiển thị lớp dữ kiện.
5. **Mâu thuẫn với quy tắc cũ về động cơ nhân vật.** Prompt bản cũ cấm "gán động cơ, ký ức, cảm xúc hoặc lời nói cho nhân vật". Lời thoại nhập vai ngôi thứ nhất (ví dụ "Ta chọn Đại La vì…") vi phạm điều này về bản chất. Hãy viết lại quy tắc cho rõ: nhân vật được nói gì, không được nói gì, và giao diện nhắc học sinh như thế nào rằng đây là lời dựng lại.
6. **Tên model và cơ sở pháp lý cần kiểm tra lại theo thời điểm hiện tại (12/2026).**
   - Không viết cứng `gemini-2.5-flash` hay `text-embedding-004`; một số model đã hoặc sắp ngừng hỗ trợ. Để tên model trong cấu hình và thêm bước xác minh model khả dụng trước khi triển khai.
   - Về bảo vệ dữ liệu cá nhân, kiểm tra Luật Bảo vệ dữ liệu cá nhân 2025 (hiệu lực từ 01/01/2026) bên cạnh Nghị định 13/2023, đặc biệt các quy định về dữ liệu của người dưới 16 tuổi.
7. **Thời gian và quy mô có vẻ quá lạc quan.** Viết lại toàn bộ hệ thống, làm pipeline nhập vai, auth, Studio và lớp học trong 5 tuần (giai đoạn 1) với 1–2 kỹ sư là rất sát. Hãy:
   - Ước lượng lại, hoặc cắt MVP nhỏ hơn (ví dụ dời Redis, Hybrid Search và đa trường ra sau).
   - Nêu rõ phần nào có thể bỏ nếu chỉ thí điểm 1–3 lớp.
   - Tôi chưa chốt quy mô 5.000–20.000 học sinh. Hãy giữ kiến trúc có thể mở rộng, nhưng đừng xây hạ tầng cho quy mô đó ngay trong MVP.

## C. Yêu cầu đầu ra

Gửi lại kế hoạch đã sửa với các yêu cầu sau:

- Chỉ viết lại những phần bị ảnh hưởng: mục 2.2, 2.3, 2.4, bảng tính năng MVP, mục 4 giai đoạn 1 và mục 5 bước 4.
- Thêm một mục mới: **"Đặc tả hành vi nhân vật"**, gồm quy tắc nhập vai, 5 loại từ chối kèm ví dụ hội thoại mẫu cho Lý Công Uẩn, và schema JSON phản hồi cuối cùng.
- Gửi đủ mục 6, bỏ những câu đã được trả lời ở phần A.
