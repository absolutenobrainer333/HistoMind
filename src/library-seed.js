import {characters} from './characters.js';
import {RP_DEFAULT_PERSONAS,RP_DEFAULT_TEMPLATES} from './roleplay.js';
export const stageSeeds={
 'hai-ba-trung':[['hbt40','Năm 40 · Khởi nghĩa',40,'Tìm Hát Môn, Mê Linh và các hướng nghĩa quân.'],['hbt43','42–43 · Kháng chiến',43,'Phân biệt các hướng quân Hán trong chú giải; không coi tất cả mũi tên là nghĩa quân.']],
 'ly-cong-uan':[['ly1010','1010 · Quyết định dời đô',1010,'Đọc tư liệu dời đô. Hình nghiên cứu XI–XIV không xác định tuyến đi năm 1010.'],['ly1014','1014 · Xây dựng kinh thành',1014,'Đối chiếu vòng thành và sự phát triển sau quyết định dời đô. Bản đồ là một kiến giải, không phải hiện trạng riêng năm 1014.']],
 'tran-hung-dao':[['thd1288','1288 · Bố trí và diễn biến Bạch Đằng',1288,'Đọc chú giải mai phục, tiến công và đường rút lui; bản đồ tổng hợp toàn trận.']],
 'nguyen-trai':[['nt1423','1418–1423 · Giai đoạn đầu',1423,'Đọc vùng hoạt động 1418–1423 và núi Chí Linh.'],['nt1425','1424–1425 · Mở rộng địa bàn',1425,'Đọc các hướng vào Nghệ An, Tân Bình, Thuận Hóa.'],['nt1427','1426–1427 · Tiến ra Bắc',1427,'Đọc hướng tiến ra Bắc và các trận đánh ở giai đoạn cuối.'],['nt1428','1428 · Bình Ngô đại cáo',1428,'Lược đồ chỉ thể hiện chiến sự 1418–1427; dùng để đọc bối cảnh của văn bản năm 1428.']],
 'quang-trung':[['qt1789','1789 · Ngọc Hồi – Đống Đa',1789,'So sánh hướng đánh Ngọc Hồi, Đống Đa và đường rút lui của quân Thanh.']]
};
export function seedPackage(id){
 const c=characters.find(x=>x.id===id);if(!c)throw Error('Unknown character');
 const stages=stageSeeds[id].map(([id,label,cutoff,focus])=>({id,label,cutoff,focus,map:'/assets/map-'+c.id+'.jpg',mapScope:c.id==='ly-cong-uan'?'Bản đồ nghiên cứu thế kỷ XI–XIV; không phải tuyến dời đô 1010.':'Lược đồ tổng hợp; lựa chọn giai đoạn đổi phần hướng dẫn đọc, không ẩn các sự kiện khác trên ảnh.'}));
 const cutoff=stages.at(-1).cutoff;
 const sourceList=c.sources.map((s,i)=>({...s,author:s.publisher,publication:s.date,reviewed:false,passages:[{id:s.id+'-P1',summary:s.text,quote:'',quoteVerified:false,eventYear:cutoff,location:s.location,keywords:c.prompts.join(' ')}]}));
 if(id==='ly-cong-uan'){
  sourceList[0].author='Tuấn Đạt; bài đăng lại từ bee.net.vn';sourceList[0].publication='23/04/2012 · Bảo tàng Lịch sử Quốc gia';
  sourceList[0].passages[0].quote='Địa thế rộng mà bằng, đất cao mà thoáng.';sourceList[0].passages[0].quoteVerified=true;
  sourceList[0].limit+=' Trích đoạn bản dịch Chiếu dời đô qua bài đăng lại. Trang nguồn không nêu dịch giả hay ấn bản bản dịch; không tự gán tên dịch giả.';
  sourceList[0].passages[0].eventYear=1010;sourceList[1].passages[0].eventYear=1010;
  sourceList.push({id:'LY3',title:'Cấu trúc thành Thăng Long – Hà Nội qua các thời kỳ lịch sử',publisher:'Khoa Lịch sử, ĐH KHXH&NV, ĐHQGHN',author:'GS. Phan Huy Lê',publication:'Đăng trên website ngày 04/08/2023; bài nghiên cứu về các thời kỳ',url:'https://his.ussh.vnu.edu.vn/vi/news/le-huu-quan/vi-tri-khu-di-tich-khao-co-hoc-18-hoang-dieu-trong-cau-truc-thanh-thang-long-ha-noi-qua-cac-thoi-ki-lich-su-gs-phan-huy-le-5692.html',kind:'Nghiên cứu lịch sử hiện đại có đối chiếu thư tịch và khảo cổ',limit:'Nhiều phương án về thành Thăng Long được thảo luận. Không coi một hình nghiên cứu là bản đồ hiện trạng năm 1010.',reviewed:false,passages:[{id:'LY3-P1',summary:'Bài nghiên cứu ghi việc đắp thành đất quanh kinh thành năm 1014, sau sự kiện dời đô năm 1010.',eventYear:1014,location:'Mục 1: Thành Thăng Long thời Lý – Trần – Minh thuộc, mốc 1014.',quote:'',quoteVerified:false,keywords:'1014 thành kinh thành xây dựng'}]});
 }
 if(id==='nguyen-trai')sourceList.push({id:'NT2',title:'Lịch sử 11 – Chân trời sáng tạo',publisher:'NXB Giáo dục Việt Nam',author:'Hà Minh Hồng (chủ biên)',publication:'Bản số đã đối chiếu trang tên sách và Hình 8.3 ngày 19/11/2026; chưa xác minh năm in',url:'https://sqhx-hanoi.mediacdn.vn/91579363132710912/2025/11/18/27-sgk-lich-su-11-ctst-17634527304242074760965.pdf#page=60',kind:'Sách giáo khoa; lược đồ biên soạn hiện đại',limit:'Không gán mọi hành động của nghĩa quân cho riêng Nguyễn Trãi.',reviewed:false,passages:[
  {id:'NT2-P1',summary:'Giai đoạn 1418–1423, nghĩa quân Lam Sơn hoạt động chủ yếu tại vùng Thanh Hóa và có những lần rút lên núi Chí Linh.',eventYear:1423,location:'Trang in 58–59, Bảng 8.2 và Hình 8.3.',keywords:'1418 1423 Chí Linh Thanh Hóa giai đoạn đầu',quote:'',quoteVerified:false},
  {id:'NT2-P2',summary:'Trong giai đoạn 1424–1425, địa bàn hoạt động và vùng giải phóng mở rộng vào Nghệ An, Tân Bình, Thuận Hóa.',eventYear:1425,location:'Trang in 59, Hình 8.3 và chú giải vùng giải phóng.',keywords:'1424 1425 Nghệ An Tân Bình Thuận Hóa mở rộng',quote:'',quoteVerified:false},
  {id:'NT2-P3',summary:'Lược đồ thể hiện hướng tiến ra Bắc của nghĩa quân và các trận đánh gắn với giai đoạn 1426–1427.',eventYear:1427,location:'Trang in 59, Hình 8.3; chú giải hướng tiến ra Bắc và nơi diễn ra trận đánh lớn.',keywords:'1426 1427 ra Bắc trận đánh chiến thắng',quote:'',quoteVerified:false}
 ]});
 if(id==='hai-ba-trung')sourceList[0].passages[0].eventYear=40;
 return {characterId:id,title:c.name,stages,sources:sourceList,persona:{...RP_DEFAULT_PERSONAS[id],templates:{...RP_DEFAULT_TEMPLATES}},editorNote:'Bản nháp để giáo viên đối chiếu nguồn, xác nhận trích dẫn và duyệt trước khi học sinh sử dụng.'};
}
