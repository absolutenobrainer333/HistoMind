export const sources = [
 {id:'S1',title:'Từ Thành Đại La đến Thăng Long thời Nguyễn',publisher:'Bảo tàng Lịch sử Quốc gia',date:'23/04/2012',url:'https://baotanglichsu.vn/vi/Articles/2001/66101/tu-thanh-djai-la-djen-thang-long-thoi-nguyen.html',location:'Đoạn bắt đầu “Năm 1010” và phần dẫn Chiếu dời đô',text:'Năm 1010, Lý Công Uẩn chuyển kinh đô từ Hoa Lư đến Đại La và đổi tên thành Thăng Long. Phần Chiếu dời đô được bài viết dẫn lại nhấn mạnh vị trí trung tâm, địa hình rộng, bằng phẳng và lợi thế hội tụ.',kind:'Bài giới thiệu hiện đại có dẫn văn bản lịch sử',limit:'Đây là bản tóm lược để học, không phải bản trích nguyên văn hay bản khảo đính Chiếu dời đô. Văn bản thể hiện lập luận của người ban chiếu, không đại diện cho mọi người dân.'},
 {id:'S2',title:'Kinh đô mãi muôn đời',publisher:'Trưng bày trực tuyến Hoàng thành Thăng Long',date:'Truy cập 18/11/2026',url:'https://trungbayonline.hoangthanhthanglong.vn/GpThuDo/Index',location:'Lời giới thiệu triển lãm',text:'Phần giới thiệu triển lãm xác định việc dời đô từ Hoa Lư đến Đại La diễn ra năm 1010, gắn với tên gọi Thăng Long.',kind:'Giới thiệu triển lãm hiện đại',limit:'Nguồn này bổ sung thông tin về sự kiện; không cung cấp lời kể trực tiếp của người dân năm 1010.'}
];
export const prompts = ['Vì sao chọn Đại La làm kinh đô?','Người dân có thể nhìn nhận quyết định này như thế nào?','Có thể khẳng định tất cả người dân đều đồng ý không?'];
export const quiz = [
 {text:'Lý Công Uẩn dời đô đến Đại La năm 1010.',answer:'fact',why:'Đây là dữ kiện được hai nguồn S1 và S2 nêu. Kiểm tra nguồn vẫn cần thiết.'},
 {text:'Có thể hiểu việc lựa chọn Đại La là sự cân nhắc điều kiện phát triển lâu dài.',answer:'interpretation',why:'Đây là cách lý giải từ các lợi thế được nêu trong S1, không phải câu trích nguyên văn.'},
 {text:'Trong đoạn nhập vai do ứng dụng dựng: “Ta mong tìm một nơi thuận lợi cho việc dựng xây kinh đô.”',answer:'simulation',why:'Lời thoại do ứng dụng xây dựng. Nó không phải phát ngôn xác thực của Lý Công Uẩn, kể cả khi phù hợp với cách diễn giải tư liệu.'}
];
export function sampleAnswer(question) {
 const q = question.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 if (/tat ca|dong y|nguoi dan/.test(q)) return {fact:'Kho tư liệu hiện có không ghi nhận ý kiến của tất cả người dân năm 1010.',interpretation:'Một quyết định có thể tạo ra những mối quan tâm khác nhau. Muốn xác định phản ứng thực tế của người dân cần bổ sung sử liệu phù hợp.',simulation:'Nếu đặt mình vào vị trí của một người dân giả định, em sẽ muốn hỏi điều gì về nơi ở và sinh kế? Đây là câu hỏi được xây dựng cho hoạt động học, không phải lời kể lịch sử.',sourceIds:['S1','S2'],followup:'Nguồn hiện có cho phép em kết luận điều gì, và điều gì vẫn chưa biết?'};
 if (/dai la|doi do|kinh do|1010|vi sao/.test(q)) return {fact:sources[0].text,interpretation:'Các lợi thế được nêu có thể giúp lý giải lựa chọn kinh đô. Tuy nhiên, lập luận trong chiếu không đủ để biết mọi suy nghĩ riêng của người ra quyết định.',simulation:'Ta cân nhắc những điều kiện của nơi đặt kinh đô. Em sẽ tìm bằng chứng nào để đánh giá sự lựa chọn ấy? Lời thoại này do ứng dụng xây dựng.',sourceIds:['S1'],followup:'Hãy chọn một lợi thế trong S1 và giải thích vì sao nó liên quan đến việc đặt kinh đô.'};
 return {fact:'Kịch bản mẫu chưa có câu trả lời cho câu hỏi này.',interpretation:'Chỉ có hai tư liệu trong hồ sơ dời đô năm 1010. Chưa đủ căn cứ để trả lời thêm hoặc xác nhận một tiền đề mới.',simulation:'Không dựng thêm chi tiết khi thiếu nguồn.',sourceIds:[],followup:'Em có thể chọn một câu hỏi gợi ý, hoặc ghi lại câu hỏi cần bổ sung tư liệu.'};
}
export function validateAnswer(value,allowedSources=sources) {
 if (!value || ['fact','interpretation','simulation','followup'].some(k=>typeof value[k] !== 'string' || value[k].length>4000)) throw new Error('Invalid answer');
 if (!Array.isArray(value.sourceIds) || value.sourceIds.some(id=>!allowedSources.some(s=>s.id===id))) throw new Error('Invalid citation');
 return value;
}
