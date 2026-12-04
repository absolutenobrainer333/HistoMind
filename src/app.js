import {initializeStudy,initializeReview,reviewedSourceCard,appendEvidence} from './library-client.js';
import {characters,getCharacter,characterQuiz} from './characters.js';
import {speechButton,speak,answerSegments,autoSpeakToggle,stopSpeaking,enableServerVoice} from './speech-client.js';
const character=getCharacter(new URLSearchParams(location.search).get('character'));
let sources=[];
const prompts=character.prompts,quiz=characterQuiz(character);
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const portrait='/assets/'+character.id+'.jpg';
document.title='Trò chuyện với '+character.name+' – HistoMind';
function element(tag,text,cls){const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;}
function icon(...paths){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','icon');svg.setAttribute('aria-hidden','true');for(const d of paths){const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',d);svg.append(p);}return svg;}
function image(src,alt,size,cls){const i=document.createElement('img');i.src=src;i.alt=alt;i.width=size;i.height=size;if(cls)i.className=cls;return i;}

// Thanh bên: danh sách nhân vật
characters.forEach(c=>{const a=element('a',null,'character-link');a.href='?character='+c.id;if(c.id===character.id)a.setAttribute('aria-current','page');const text=element('span');text.append(element('strong',c.name),element('small',c.era+', '+c.year));a.append(image('/assets/'+c.id+'.jpg','',36),text);$('#character-nav').append(a);});

// Đầu khung trò chuyện
$('.chat-name').textContent=character.name;$('.chat-topic').textContent=character.topic;
$('.character-avatar').src=portrait;
$('#question').placeholder='Hỏi '+character.name+' một câu…';

// Hồ sơ
$('.character-profile>img').src=portrait;$('.character-profile>img').alt='Hình minh họa '+character.name+' do AI vẽ, không phải chân dung thật';
$('.character-profile h2').textContent=character.name;$('.character-title').textContent=character.topic+', năm '+character.year;
$('.profile-intro').textContent=character.intro;
$('.character-profile .primary').textContent='Trò chuyện với '+character.name;
$('#initial').placeholder='Em đã biết gì về '+character.topic.charAt(0).toLowerCase()+character.topic.slice(1)+'?';
$$('#teacher .paper p').forEach(p=>{if(p.textContent.startsWith('Giới hạn:'))p.textContent='Giới hạn: đối thoại chỉ dùng các đoạn tư liệu đã được giáo viên duyệt và phù hợp mốc thời gian. Nguồn có thật không có nghĩa là mọi diễn giải của AI đều đúng.';});

// Màn hình trống: thẻ hồ sơ gọn
function renderWelcome(){const w=element('section',null,'welcome');w.setAttribute('aria-label','Giới thiệu nhân vật');const body=element('div');body.append(element('h2',character.name),element('p',character.era+', năm '+character.year,'welcome-meta'),element('p',character.intro,'welcome-intro'),element('small','Ảnh minh họa do AI vẽ, không phải chân dung thật.'));w.append(image(portrait,'',112),body);$('#messages').append(w);}
renderWelcome();

// Lưu trữ phiếu học tập
const assignmentId=new URLSearchParams(location.search).get('assignment');
const storageKey=assignmentId?'histomind-assignment-'+assignmentId+'-'+character.id:(character.id==='ly-cong-uan'?'histomind-v1':'histomind-v1-'+character.id);
let state={initial:'',evidence:'',perspectives:'',conclusion:'',choices:{}},busy=false;
try{const saved=JSON.parse(localStorage.getItem(storageKey)||'null');if(saved&&typeof saved==='object'){for(const key of ['initial','evidence','perspectives','conclusion'])if(typeof saved[key]==='string')state[key]=saved[key].slice(0,5000);if(saved.choices&&typeof saved.choices==='object')state.choices=saved.choices;}}catch{toast('Không đọc được bài làm đã lưu. Em vẫn có thể viết và tải phiếu.');}
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('visible'),4500);}
function save(){try{localStorage.setItem(storageKey,JSON.stringify(state));$('#save-status').textContent='Đã lưu trên máy này.';}catch{$('#save-status').textContent='Không lưu được trên trình duyệt. Hãy tải phiếu về để giữ bài.';}progress();}
function progress(){const count=['initial','evidence','perspectives','conclusion'].filter(k=>state[k].trim()).length;$('#progress').textContent='Đã viết '+count+'/4 mục';}

// Điều hướng
const views=['dialogue','context','verify','worksheet','teacher','classroom','account'];
function view(name,focus=true){if(!views.includes(name))name='dialogue';$$('.view').forEach(e=>e.hidden=e.id!==name);$$('.nav[data-view]').forEach(b=>{const on=b.dataset.view===name;b.classList.toggle('active',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});history.replaceState(null,'','#'+name);if(focus){$('#main').focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});}}
$$('[data-view]').forEach(b=>b.addEventListener('click',()=>view(b.dataset.view)));

// Tư liệu và hộp thoại
function sourceCard(s){if(s.passages)return reviewedSourceCard(s);const card=element('article',null,'source-card');card.append(element('small',s.id+' · '+s.kind),element('h3',s.title),element('p',s.publisher+', '+s.date),element('p',s.text));const link=element('a','Mở nguồn gốc ↗');link.href=s.url;link.target='_blank';link.rel='noopener noreferrer';card.append(link);return card;}
function openSources(ids){const list=sources.filter(s=>!ids||ids.includes(s.id));$('#dialog-sources').replaceChildren(...(list.length?list.map(sourceCard):[element('p','Chưa có tư liệu được công bố cho giai đoạn này.','muted')]));$('#source-dialog').showModal();}
$$('[data-open-sources]').forEach(b=>b.onclick=()=>openSources());$('#close-dialog').onclick=()=>$('#source-dialog').close();
$('#open-guide').onclick=()=>$('#guide-dialog').showModal();$('#close-guide').onclick=()=>$('#guide-dialog').close();

// Câu hỏi gợi ý: bấm là hỏi ngay
function ask(question){$('#question').value=question;$('#chat-form').requestSubmit();}
const suggestions=$('#suggestions');suggestions.append(element('p','Gợi ý để bắt đầu:','suggestions-hint'));
prompts.forEach(p=>{const b=element('button',p,'chip');b.type='button';b.onclick=()=>ask(p);suggestions.append(b);});

// Chế độ trả lời
const autoSpeak=autoSpeakToggle($('.mode-choice'));
const modeHelp={gemini:'Câu hỏi được gửi tới dịch vụ AI của Google. Đừng ghi họ tên hay số điện thoại.',sample:'Không dùng AI: nhân vật chỉ dẫn lại nguyên văn tư liệu. Đừng ghi họ tên hay số điện thoại.'};
function updateModeHelp(){$('#mode-status').textContent=modeHelp[$('#chat-mode').value]||'';}
$('#chat-mode').addEventListener('change',updateModeHelp);updateModeHelp();
window.addEventListener('pagehide',stopSpeaking);

// Câu trả lời
const askedQuestions=[];
const outcomeLabels={refused_no_evidence:'Ngoài tư liệu',refused_out_of_era:'Sau mốc thời gian',refused_off_topic:'Không thuộc bài học',refused_prompt_injection:'Ngoài quy tắc trò chuyện',refused_unsafe_content:'Lời lẽ chưa phù hợp'};
const fallbackNotes={ai_rejected:'Lời AI viết chưa khớp với tư liệu nên được thay bằng lời dẫn nguyên văn.',ai_unavailable:'AI đang phản hồi chậm nên nhân vật dẫn nguyên văn tư liệu.'};
function layer(cls,label){const s=element('section',null,'layer '+cls);s.append(element('h3',label,'layer-label'));return s;}
function renderAnswer(answer){
 const m=element('article',null,'message reply');m.setAttribute('aria-label','Câu trả lời của '+(answer.speaker||character.name));
 const listen=speechButton(answer,character.id);
 if(answer.speaker){const rp=layer('layer-roleplay','Lời nhập vai');const who=element('div',null,'speaker');who.append(image(portrait,'',28),element('strong',answer.speaker));rp.prepend(who);if(outcomeLabels[answer.outcome])rp.append(element('span',outcomeLabels[answer.outcome],'outcome-tag'));rp.append(element('p',answer.simulation,'roleplay-text'),element('small','Do AI dựng lại từ tư liệu, không phải lời nói thật của '+answer.speaker+'.'));if(fallbackNotes[answer.roleplaySource])rp.append(element('small',fallbackNotes[answer.roleplaySource]));m.append(rp);}
 const facts=layer('layer-sources','Tư liệu đã duyệt');facts.append(element('p',answer.fact));
 if(answer.sourceIds.length){const links=element('div',null,'answer-sources');answer.sourceIds.forEach(id=>{const b=element('button','Mở nguồn '+id,'source-button');b.type='button';b.onclick=()=>openSources([id]);links.append(b);});facts.append(links);}
 if(answer.evidence)appendEvidence(facts,answer);
 const reading=layer('layer-interpretation','Diễn giải');reading.append(element('p',answer.interpretation));
 m.append(facts,reading);
 if(!answer.speaker){const sim=layer('layer-roleplay','Lời thoại mô phỏng');sim.append(element('p',answer.simulation,'roleplay-text'));m.append(sim);}
 const actions=element('div',null,'reply-actions');actions.append(listen);
 const next=String(answer.followup||'');const askable=next.match(/^Thử hỏi:\s*(.+)$/);
 if(askable){const b=element('button','Hỏi tiếp: '+askable[1],'chip followup-ask');b.type='button';b.onclick=()=>ask(askable[1]);actions.append(b);}
 else if(next){const p=element('p',null,'reflect');p.append(element('strong','Tự kiểm tra: '),document.createTextNode(next));actions.append(p);}
 m.append(actions);
 $('#messages').append(m);m.scrollIntoView({block:'start',behavior:'smooth'});
 if(autoSpeak())speak(answerSegments(answer),listen,character.id);
}
function pendingBubble(){const p=element('div',null,'message pending');p.setAttribute('role','status');const dots=element('span',null,'dots');dots.append(element('i'),element('i'),element('i'));p.append(image(portrait,'',32),element('span',character.name+' đang trả lời'),dots);return p;}
$('#question').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();$('#chat-form').requestSubmit();}});
$('#chat-form').addEventListener('submit',async event=>{
 event.preventDefault();if(busy)return;const question=$('#question').value.trim();if(!question)return;
 busy=true;$('#suggestions').hidden=true;$('#send').disabled=true;$('.send-label').textContent='Đang gửi';
 const mode=$('#chat-mode').value;const user=element('div',null,'message user');user.append(element('p',question));
 const pending=pendingBubble();$('#messages').append(user,pending);pending.scrollIntoView({block:'nearest'});$('#question').value='';
 try{const data=await study.ask(question,mode,askedQuestions);askedQuestions.push(question);askedQuestions.splice(0,askedQuestions.length-3);pending.remove();renderAnswer(data.answer);}
 catch(error){pending.remove();const m=element('div',error.name==='TimeoutError'?'Hết thời gian chờ. Em thử gửi lại nhé.':error.message,'message error');m.setAttribute('role','alert');$('#messages').append(m);$('#question').value=question;}
 finally{busy=false;$('#send').disabled=!study.package;$('.send-label').textContent='Gửi';}
});

// Kiểm chứng
const choices=[['fact','Dữ kiện'],['interpretation','Diễn giải'],['simulation','Lời thoại mô phỏng']];
quiz.forEach((item,i)=>{const f=element('fieldset');f.append(element('legend','Phát biểu '+(i+1)),element('p',item.text));choices.forEach(([value,label])=>{const l=element('label');const input=document.createElement('input');input.type='radio';input.name='q'+i;input.value=value;input.required=true;input.checked=state.choices[i]===value;input.addEventListener('change',()=>{state.choices[i]=value;save();$('#quiz-result').textContent='';$$('.feedback').forEach(e=>e.textContent='');});l.append(input,document.createTextNode(label));f.append(l);});const feedback=element('div',null,'feedback');feedback.id='feedback-'+i;f.append(feedback);$('#quiz-list').append(f);});
$('#quiz-form').onsubmit=event=>{event.preventDefault();let score=0;quiz.forEach((q,i)=>{const correct=state.choices[i]===q.answer;if(correct)score++;$('#feedback-'+i).textContent=(correct?'Đúng. ':'Chưa đúng. ')+q.why;});$('#quiz-result').textContent='Đúng '+score+'/3 câu';};

// Phiếu học tập
$$('[data-save]').forEach(input=>{input.value=state[input.dataset.save];input.addEventListener('input',()=>{state[input.dataset.save]=input.value;save();});});
if(['initial','evidence','perspectives','conclusion'].some(k=>state[k]))$('#save-status').textContent='Đã mở lại bài em viết trên máy này.';
function download(content,name,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=element('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
const fields=[['initial','Nhận định ban đầu'],['evidence','Bằng chứng và giới hạn'],['perspectives','Góc nhìn khác'],['conclusion','Kết luận sau khi đối chiếu']];
$('#export').onclick=()=>download('HISTOMIND — PHIẾU HỌC TẬP\nChủ đề: '+character.topic+'\nPhiếu luyện tập, không phải kết quả nghiên cứu.\n\n'+fields.map(([key,label])=>label+'\n'+(state[key]||'(Chưa viết)')).join('\n\n')+'\n\nNguồn tham khảo\n'+sources.map(s=>s.id+': '+s.title+'\n'+s.url).join('\n\n'),'HistoMind-'+character.id+'-phieu-hoc-tap.txt','text/plain;charset=utf-8');
function csvCell(value){const text=/^[\s]*[=+@-]/.test(value)?"'"+value:value;return '"'+text.replaceAll('"','""')+'"';}
$('#export-csv').onclick=()=>download('\uFEFF'+[[csvCell('Nhân vật'),...fields.map(([,label])=>csvCell(label))].join(','),[csvCell(character.name),...fields.map(([key])=>csvCell(state[key]))].join(',')].join('\r\n'),'HistoMind-'+character.id+'-phieu-hien-tai.csv','text/csv;charset=utf-8');
$('#clear').onclick=()=>{if(!confirm('Xóa phiếu học tập và lựa chọn luyện tập trên máy này?'))return;state={initial:'',evidence:'',perspectives:'',conclusion:'',choices:{}};$$('[data-save]').forEach(e=>e.value='');$$('#quiz-form input').forEach(e=>e.checked=false);$$('.feedback').forEach(e=>e.textContent='');$('#quiz-result').textContent='';save();toast('Đã xóa phiếu và lựa chọn luyện tập.');};

// Trạng thái AI và quyền giáo viên
fetch('/api/status').then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{if(data.enabled){const option=$('#chat-mode option[value="gemini"]');option.disabled=false;option.textContent='Đối thoại có AI hỗ trợ';}}).catch(()=>{});
fetch('/api/session').then(r=>r.ok?r.json():null).then(s=>{if(s?.teacher)$('.teacher-link').hidden=false;if(s?.tts)enableServerVoice(true);}).catch(()=>{});
window.addEventListener('hashchange',()=>view(location.hash.slice(1)));view(location.hash.slice(1)||'dialogue',false);progress();

// Lược đồ lịch sử
const historicalMaps={
 'hai-ba-trung':{title:'Khởi nghĩa và kháng chiến Hai Bà Trưng',period:'40–43',source:'Bảo tàng Lịch sử Quốc gia, bài tổng hợp của Lê Khiêm',url:'https://baotanglichsuquocgia.vn/vi/Articles/3098/13485/cuoc-khoi-nghia-hai-ba-trung-nam-40-43-sau-cong-nguyen.html',location:'Hình A3, chú thích “Lược đồ đường tiến quân của Hai Bà Trưng”.',note:'Lược đồ biên soạn về sau, có cả các hướng quân đối phương. Ảnh nguồn chỉ rộng 500 px: phóng to không tạo thêm chi tiết.',legend:'Đọc riêng các kí hiệu quân khởi nghĩa và quân Hán trong chú giải gốc; không coi mọi mũi tên là đường tiến quân của Hai Bà.',question:'Xác định Hát Môn và Mê Linh; đối chiếu các hướng quân với diễn biến trong bài của bảo tàng.'},
 'ly-cong-uan':{title:'Thăng Long thế kỷ XI–XIV: bản đồ nghiên cứu',period:'Bối cảnh sau 1010, thế kỷ XI–XIV',source:'GS. Phan Huy Lê, Khoa Lịch sử, Trường ĐH KHXH&NV, ĐHQGHN',url:'https://his.ussh.vnu.edu.vn/vi/news/le-huu-quan/vi-tri-khu-di-tich-khao-co-hoc-18-hoang-dieu-trong-cau-truc-thanh-thang-long-ha-noi-qua-cac-thoi-ki-lich-su-gs-phan-huy-le-5692.html',location:'Hình 4: Thành Thăng Long thế kỷ XI–XIV; phương án của Philippe Papin được bài nghiên cứu giới thiệu và thảo luận.',note:'Bản đồ này là một kiến giải nghiên cứu, không phải đồng thuận duy nhất. Nó không mô tả tuyến Hoa Lư – Đại La và không phải bản đồ riêng năm 1010. Ảnh nguồn có độ phân giải thấp.',legend:'Chú giải gốc bằng tiếng Pháp: enceinte intérieure = vòng thành trong; extension du XIIIe siècle = phần mở rộng thế kỷ XIII; ponts = cầu. Đối chiếu hình và bài viết khi đọc các cửa thành.',question:'Những chi tiết nào thuộc thời kỳ sau Lý Công Uẩn? Vì sao không thể dùng hình này để khẳng định tuyến dời đô năm 1010?'},
 'tran-hung-dao':{title:'Chiến thắng Bạch Đằng',period:'1288',source:'Lịch sử Hải Phòng, tập II, bản số trên cổng thông tin Hải Phòng',url:'https://cdn.haiphong.gov.vn/gov-hpg/upload/sokhoahoccongnghe/product/2021/11-2021/000075572/Lich-su-Hai-Phong-tap-II-Tu-n-9692.pdf#page=95',location:'Trang 95, “Lược đồ chiến thắng Bạch Đằng năm 1288”.',note:'Ảnh trích đúng phần lược đồ và chú thích trong sách; giữ nguyên kí hiệu, không vẽ thêm đường quân. Đây là trận năm 1288, không phải trận năm 938.',legend:'Đen: quân Nguyên rút quân hoặc tháo chạy. Đỏ: quân Trần mai phục, tiến công và vị trí đóng quân. Xem đầy đủ chú dẫn trong hình.',question:'Theo lược đồ, quân Nguyên rút từ đâu và quân Trần bố trí lực lượng ở những khu vực nào?'},
 'nguyen-trai':{title:'Khởi nghĩa Lam Sơn',period:'1418–1427, bối cảnh của Bình Ngô đại cáo 1428',source:'Lịch sử 11 – Chân trời sáng tạo, Hà Minh Hồng (chủ biên), NXB Giáo dục Việt Nam',url:'https://sqhx-hanoi.mediacdn.vn/91579363132710912/2025/11/18/27-sgk-lich-su-11-ctst-17634527304242074760965.pdf#page=60',location:'Trang in 59, Hình 8.3: Lược đồ diễn biến cuộc khởi nghĩa Lam Sơn (1418–1427).',note:'Lược đồ riêng về Lam Sơn, giữ nguyên dấu nhận diện và chú giải của sách. Năm 1428 là mốc văn bản, không phải năm diễn biến trên bản đồ.',legend:'Phân biệt vùng hoạt động 1418–1423, các vùng giải phóng và hướng quân qua từng giai đoạn. Chú giải gốc cũng phân biệt địa danh lịch sử với địa danh ngày nay.',question:'Sự thay đổi địa bàn hoạt động qua các giai đoạn giúp giải thích bối cảnh Bình Ngô đại cáo như thế nào?'},
 'quang-trung':{title:'Trận Ngọc Hồi – Đống Đa',period:'1789',source:'SGK Lịch sử 10, Phan Ngọc Liên (tổng chủ biên), NXB Giáo dục Việt Nam, 2010',url:'https://lms.vcmi.edu.vn/pluginfile.php/2168/mod_resource/content/1/S%C3%A1ch%20Gi%C3%A1o%20Khoa%20L%E1%BB%8Bch%20S%E1%BB%AD%20L%E1%BB%9Bp%2010.pdf#page=120',location:'Trang in 118, Hình 46: Lược đồ trận Ngọc Hồi – Đống Đa. Bản số do VCMI lưu trữ.',note:'Trích phần lược đồ và chú thích, giữ nguyên đường quân cùng chú giải của sách. Đây là lược đồ giáo khoa biên soạn về sau, không phải bản đồ lập năm 1789.',legend:'Mũi tên rỗng: quân Tây Sơn tiến công; mũi tên đen nét đứt: quân Thanh rút chạy. Các kí hiệu tập kết, chặn đánh, đồn và cầu phao có nghĩa riêng.',question:'So sánh hướng đánh Ngọc Hồi với hướng đánh Đống Đa. Những kí hiệu nào giúp phân biệt hai bên?'}
};
const historicalMap=historicalMaps[character.id],mapPanel=$('.map-art');
mapPanel.classList.add('historical-map');mapPanel.replaceChildren();
const mapImage=image('/assets/map-'+character.id+'.jpg',historicalMap.title+', '+historicalMap.period+'; chú giải giữ nguyên từ nguồn',800,'historical-map-image');mapImage.removeAttribute('height');mapImage.loading='lazy';
const mapError=element('p','Không tải được ảnh. Hãy mở tài liệu gốc.','historical-map-note');mapError.hidden=true;mapImage.addEventListener('error',()=>{mapError.hidden=false;});
const mapInfo=element('div',null,'historical-map-info');
const enlarge=element('button','Phóng to lược đồ','primary');enlarge.type='button';
const mapLink=element('a','Mở tài liệu gốc ↗','secondary');mapLink.href=historicalMap.url;mapLink.target='_blank';mapLink.rel='noopener noreferrer';
const mapActions=element('div',null,'map-actions');mapActions.append(enlarge,mapLink);
const about=element('details');about.append(element('summary','Nguồn, chú giải và giới hạn'),element('p',historicalMap.source),element('p',historicalMap.location),element('p','Cách đọc chú giải: '+historicalMap.legend),element('p','Đối chiếu ảnh và vị trí nguồn ngày 19/11/2026. Quyền đối với hình thuộc tác giả hoặc đơn vị nguồn.','map-credit'));
mapInfo.append(element('p','Lược đồ, '+historicalMap.period,'map-period'),element('h3',historicalMap.title),element('p',historicalMap.note,'historical-map-note'),element('p','Gợi ý đọc: '+historicalMap.question),mapActions,about);
mapPanel.append(mapImage,mapError,mapInfo);
const mapDialog=element('dialog',null,'map-viewer');mapDialog.setAttribute('aria-labelledby','map-viewer-title');
const mapToolbar=element('div',null,'map-toolbar'),mapTitle=element('h2',historicalMap.title);mapTitle.id='map-viewer-title';
const zoom=element('button','Phóng lớn 2 lần','secondary');zoom.type='button';zoom.setAttribute('aria-pressed','false');
const closeMap=element('button','Đóng','primary');closeMap.type='button';
mapToolbar.append(mapTitle,zoom,closeMap);
const mapViewport=element('div',null,'map-viewport');mapViewport.tabIndex=0;mapViewport.setAttribute('aria-label','Ảnh lược đồ; cuộn để xem khi phóng lớn');
const fullMap=mapImage.cloneNode();fullMap.loading='eager';mapViewport.append(fullMap);mapDialog.append(mapToolbar,element('p',historicalMap.period+'. '+historicalMap.source),mapViewport,element('p',historicalMap.note));document.body.append(mapDialog);
let mapOpener=enlarge;
const openMap=opener=>{mapOpener=opener;mapDialog.showModal();};
enlarge.onclick=()=>openMap(enlarge);$('#open-map').onclick=()=>openMap($('#open-map'));closeMap.onclick=()=>mapDialog.close();
zoom.onclick=()=>{const enlarged=mapViewport.classList.toggle('zoomed');zoom.setAttribute('aria-pressed',String(enlarged));zoom.textContent=enlarged?'Vừa khung':'Phóng lớn 2 lần';};
mapDialog.addEventListener('close',()=>{mapViewport.classList.remove('zoomed');zoom.textContent='Phóng lớn 2 lần';zoom.setAttribute('aria-pressed','false');mapOpener.focus();});

// Học liệu theo giai đoạn
const study=initializeStudy(character,items=>{sources=items;$('#evidence').placeholder=items.length?'Nguồn '+items.map(s=>s.id).join(', ')+' hỗ trợ nhận định nào? Nguồn chưa cho biết điều gì?':'';});
initializeReview(characters);
