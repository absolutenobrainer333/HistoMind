import {characters,getCharacter} from './characters.js';
import {createQuizEditor} from './quiz-editor.js';
import {LETTERS,renderQuizReview} from './quiz-view.js';
const ce=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
const root=document.getElementById('classroom-content');
const note=ce('p','','class-message');note.setAttribute('role','status');root.append(note);
const forms=ce('div',null,'teacher-grid'),list=ce('div',null,'class-list'),detail=ce('div');root.append(forms,list,detail);
// Nhiệm vụ cũ dạng tự luận: vẫn xem và chấm được theo 5 tiêu chí.
const labels=['Hiểu bối cảnh','Giải thích quyết định','Nhìn nhận nhiều góc độ','Sử dụng bằng chứng','Phân biệt dữ kiện và mô phỏng'];
const keys=['initial','evidence','perspectives','conclusion'];
const dateText=value=>value?new Date(value).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'Không giới hạn';
const quizLink=a=>'?character='+encodeURIComponent(a.character_id)+'&assignment='+encodeURIComponent(a.id)+'#worksheet';
let teacher=false;
async function call(path,data){const r=await fetch(path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const value=await r.json();if(!r.ok)throw Error(value.error||'Chưa thực hiện được.');return value;}
function button(text,fn,primary=false){const b=ce('button',text,primary?'primary':'secondary');b.type='button';b.onclick=async()=>{b.disabled=true;note.textContent='';try{await fn();}catch(e){note.textContent=e.message;}finally{b.disabled=false;}};return b;}
function field(form,label,name,kind='text',max=100){const wrap=ce('label',null,'class-field');wrap.append(ce('span',label));const input=ce(kind==='textarea'?'textarea':'input');if(kind!=='textarea')input.type=kind;input.name=name;input.required=true;if(kind==='textarea')input.rows=3;input.maxLength=max;wrap.append(input);form.append(wrap);return input;}
function newForm(title,onSubmit){const form=ce('form',null,'paper');form.append(ce('h3',title));form.addEventListener('submit',async event=>{event.preventDefault();const b=form.querySelector('[type=submit]');b.disabled=true;note.textContent='';try{await onSubmit(form);}catch(e){note.textContent=e.message;}finally{b.disabled=false;}});return form;}
function submitButton(form,title){const b=ce('button',title,'primary');b.type='submit';form.append(b);return b;}
function downloadCSV(rows,name){const quote=v=>'"'+(/^[\s]*[=+@-]/.test(String(v??''))?"'":'')+String(v??'').replaceAll('"','""')+'"';const text='﻿'+rows.map(r=>r.map(quote).join(',')).join('\r\n');const u=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));const a=ce('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
function showWork(w,container){for(const [i,key]of keys.entries()){container.append(ce('h4',['Nhận định ban đầu','Bằng chứng và giới hạn','Góc nhìn khác','Kết luận'][i]),ce('p',w[key]||'(Chưa viết)','work-text'));}}
function feedback(w,container){if(!w?.graded_at){container.append(ce('p',w?'Đã nộp, chờ giáo viên chấm.':'Chưa có bài nộp.'));return;}container.append(ce('h3','Kết quả: '+w.scores.reduce((a,b)=>a+b,0)+'/20'));const ul=ce('ul');labels.forEach((l,i)=>ul.append(ce('li',l+': '+w.scores[i]+'/4')));container.append(ul,ce('p',w.feedback||'Giáo viên chưa ghi nhận xét.','work-text'),ce('small','Chấm lúc '+dateText(w.graded_at)));}

async function loadClasses(){const data=await call('/api/classes');list.replaceChildren(ce('h3','Lớp của bạn'));if(!data.classes.length)list.append(ce('p','Chưa có lớp. Giáo viên tạo lớp mới; học sinh nhập mã được cung cấp.'));for(const c of data.classes){const b=button(c.name+(c.owner?' (giáo viên phụ trách)':'')+(c.archived?', đã đóng':''),()=>openClass(c.id));list.append(b);}}

// Form giao nhiệm vụ: chọn nhân vật là AI tự tạo quiz; giáo viên xem, sửa rồi giao.
function assignmentForm(classId){
 let token=0;
 const editor=createQuizEditor({onRegenerate:()=>generate()});
 const form=newForm('Giao nhiệm vụ',async f=>{
  const v=new FormData(f),deadline=v.get('dueAt');
  if(!v.get('characterId'))throw Error('Hãy chọn nhân vật.');
  const problem=editor.validate();if(problem)throw Error(problem);
  const created=await call('/api/assignments',{classId,title:v.get('title'),instructions:v.get('instructions'),characterId:v.get('characterId'),dueAt:deadline?new Date(deadline+':00+07:00').toISOString():null,quiz:editor.value()});
  await openClass(classId);note.textContent='Đã giao nhiệm vụ kèm quiz '+editor.size()+' câu.';await openAssignment(created.id);
 });
 field(form,'Tên nhiệm vụ','title','text',160);field(form,'Yêu cầu học tập','instructions','textarea',5000);
 const wrap=ce('label',null,'class-field');wrap.append(ce('span','Nhân vật'));
 const select=ce('select');select.name='characterId';select.required=true;
 const placeholder=ce('option','Chọn nhân vật để AI tạo quiz…');placeholder.value='';select.append(placeholder);
 characters.forEach(ch=>{const op=ce('option',ch.name);op.value=ch.id;select.append(op);});
 wrap.append(select);form.append(wrap);
 const countWrap=ce('label',null,'class-field');countWrap.append(ce('span','Số câu quiz'));
 const countSelect=ce('select');countSelect.name='quizCount';for(let n=5;n<=10;n++){const op=ce('option',n+' câu');op.value=String(n);if(n===8)op.selected=true;countSelect.append(op);}
 countWrap.append(countSelect);form.append(countWrap);
 const due=field(form,'Hạn nộp (giờ Việt Nam, có thể bỏ trống)','dueAt','datetime-local');due.required=false;
 const quizBox=ce('section',null,'quiz-builder');quizBox.append(ce('h4','Quiz của nhiệm vụ'),ce('p','Mỗi nhiệm vụ có một quiz trắc nghiệm do AI tạo từ tư liệu đã duyệt của nhân vật. Thầy cô đọc lại, sửa nếu cần rồi mới giao. Học sinh làm một lần; thầy cô có thể cho làm lại.','muted'),editor.element);
 form.append(quizBox);
 const submit=submitButton(form,'Giao nhiệm vụ');
 editor.setStatus('Chọn nhân vật để tạo quiz.');
 async function generate(){
  if(!select.value){editor.setStatus('Chọn nhân vật để tạo quiz.');return;}
  const mine=++token;editor.setBusy(true);submit.disabled=true;
  editor.setStatus('Đang tạo quiz cho '+getCharacter(select.value).name+'…');
  try{
   const {quiz}=await call('/api/quiz/generate',{characterId:select.value,count:Number(countSelect.value)});
   if(mine!==token)return;
   editor.setQuiz(quiz);
   editor.setStatus('AI đã tạo '+quiz.questions.length+' câu'+(quiz.questions.length<quiz.requested?' (ít hơn số câu yêu cầu vì một số câu không qua bước kiểm tra)':'')+'. Thầy cô đọc lại và sửa nếu cần trước khi giao.');
  }catch(e){if(mine===token)editor.setStatus(e.message+' Thầy cô có thể bấm "Thêm câu" để tự soạn.');}
  finally{if(mine===token){editor.setBusy(false);submit.disabled=false;}}
 }
 select.addEventListener('change',()=>{editor.clear();generate();});
 return form;
}

async function openClass(id){
 const data=await call('/api/classes/'+id);const c=data.class;detail.replaceChildren();
 const head=ce('div',null,'paper');head.append(ce('h3',c.name),ce('p',c.archived?'Lớp đã đóng. Bài và kết quả vẫn được giữ để xem.':'Lớp đang hoạt động.'));detail.append(head);
 if(c.owner){
  head.append(ce('p','Mã tham gia: '+c.joinCode,'join-code'),ce('p','Chỉ chia sẻ mã cho người đã được cấp quyền truy cập website.'));
  head.append(button(c.archived?'Mở lại lớp':'Đóng lớp',async()=>{await call('/api/classes/'+id+'/archive',{archived:!c.archived});await loadClasses();await openClass(id);}));
  const roster=ce('details');roster.append(ce('summary','Danh sách thành viên ('+data.members.length+')'));data.members.forEach(m=>roster.append(ce('p',m.learner_code+', tham gia '+dateText(m.joined_at))));head.append(roster);
  if(!c.archived)detail.append(assignmentForm(id));
 }
 const tasks=ce('div',null,'paper');tasks.append(ce('h3','Nhiệm vụ của lớp'));if(!data.assignments.length)tasks.append(ce('p','Chưa có nhiệm vụ.'));
 for(const a of data.assignments){
  const row=ce('article',null,'task-row');row.append(ce('h4',a.title),ce('p',getCharacter(a.character_id).name+(a.hasQuiz?', quiz '+a.questionCount+' câu':', phiếu tự luận cũ')+'. Hạn: '+dateText(a.due_at)));
  if(c.owner)row.append(ce('p',a.hasQuiz?a.submitted_count+' học sinh đã làm':a.submitted_count+' bài nộp, '+a.graded_count+' bài đã chấm'));
  else row.append(ce('p',a.hasQuiz?(a.myStatus==='quiz_done'?'Đã làm: '+a.myScore+'/'+a.myTotal:a.myStatus==='quiz_reopened'?'Được làm lại':'Chưa làm'):(a.myStatus==='graded'?'Đã chấm: '+a.myScore+'/20':a.myStatus==='submitted'?'Đã nộp, chờ chấm':'Chưa nộp')));
  row.append(button(c.owner?'Xem kết quả':'Mở nhiệm vụ',()=>openAssignment(a.id)));tasks.append(row);
 }
 detail.append(tasks);
}

async function openAssignment(id){
 const data=await call('/api/assignments/'+id),a=data.assignment;
 let area=document.getElementById('assignment-detail');if(!area){area=ce('section');area.id='assignment-detail';detail.append(area);}
 area.replaceChildren();area.append(ce('h3',a.title),ce('p',a.instructions,'work-text'),ce('p',getCharacter(a.character_id).name+'. Hạn nộp: '+dateText(a.due_at)));
 if(data.quiz){
  if(data.member){const done=data.attempt?.status==='submitted';const link=ce('a',done?'Xem kết quả quiz':'Làm quiz','primary');link.href=quizLink(a);area.append(link);if(done)area.append(ce('p','Kết quả: '+data.attempt.score+'/'+data.attempt.total+(data.attempt.late?', nộp muộn':'')));}
  if(data.owner){
   const preview=ce('details',null,'quiz-preview');preview.append(ce('summary','Xem đề quiz ('+data.quiz.questions.length+' câu, đáp án được đánh dấu)'),renderQuizReview(data.quiz,{preview:true}));area.append(preview);
   const results=ce('div');area.append(button('Xuất kết quả CSV',()=>exportAttempts(id,a)),results);await loadAttempts(id,results,0);
  }
 }else{
  area.append(ce('p','Nhiệm vụ cũ dạng phiếu tự luận. Không nhận bài mới.','muted'));
  if(data.work){const own=ce('div',null,'paper');feedback(data.work,own);area.append(own);}
  if(data.owner){area.append(button('Xuất bài và điểm CSV',async()=>{let p=0,all=[],part;do{part=await call('/api/assignments/'+id+'/works?page='+p++);all.push(...part.works);}while(all.length<part.total&&part.works.length);downloadCSV([['Mã học viên','Nhiệm vụ','Thời gian nộp','Nộp muộn',...keys,...labels,'Tổng điểm','Nhận xét'],...all.map(w=>[w.learner_code,a.title,w.submitted_at,a.due_at&&w.submitted_at>a.due_at?'Có':'Không',...keys.map(k=>w[k]),...(w.scores||['','','','','']),w.scores?w.scores.reduce((s,v)=>s+v,0):'',w.feedback||''])],'HistoMind-diem-nhiem-vu.csv');}));const works=ce('div');area.append(works);await loadWorks(id,a,works,0);}
 }
 area.scrollIntoView({block:'start',behavior:'instant'});
}

async function loadAttempts(id,container,page){
 const data=await call('/api/assignments/'+id+'/attempts?page='+page);
 const done=data.attempts.filter(x=>x.status==='submitted');
 const average=done.length?(done.reduce((s,x)=>s+x.score,0)/done.length).toFixed(1):null;
 container.replaceChildren(ce('p',data.total+' học sinh đã làm'+(average?', điểm trung bình trang này '+average+'/'+data.quiz.questions.length:'')+'. Trang '+(page+1)));
 if(!data.attempts.length)container.append(ce('p','Chưa có học sinh nào làm quiz.'));
 for(const t of data.attempts){
  const d=ce('details',null,'submission');
  d.append(ce('summary',t.learner_code+': '+t.score+'/'+t.total+', '+dateText(t.submitted_at)+(t.late?', nộp muộn':'')+(t.status==='reopened'?', đang được làm lại':'')));
  d.append(renderQuizReview({...data.quiz,questions:data.quiz.questions.map((q,i)=>({...q,chosen:t.answers[i]}))}));
  if(t.status==='submitted')d.append(button('Cho làm lại',async()=>{if(!confirm('Cho học sinh '+t.learner_code+' làm lại quiz? Kết quả hiện tại sẽ được thay bằng lần nộp mới.'))return;await call('/api/attempts/'+t.id+'/reopen',{revision:t.revision});note.textContent='Đã cho '+t.learner_code+' làm lại.';await loadAttempts(id,container,page);}));
  container.append(d);
 }
 const pager=ce('div',null,'class-actions');if(page>0)pager.append(button('Trang trước',()=>loadAttempts(id,container,page-1)));if((page+1)*50<data.total)pager.append(button('Trang sau',()=>loadAttempts(id,container,page+1)));container.append(pager);
}
async function exportAttempts(id,a){
 let p=0,all=[],part;do{part=await call('/api/assignments/'+id+'/attempts?page='+p++);all.push(...part.attempts);}while(all.length<part.total&&part.attempts.length);
 const qs=part.quiz.questions;
 downloadCSV([['Mã học viên','Nhiệm vụ','Thời gian nộp','Nộp muộn','Trạng thái','Điểm','Tổng số câu',...qs.map((q,i)=>'Câu '+(i+1)+' (đáp án '+LETTERS[q.answer]+')')],...all.map(t=>[t.learner_code,a.title,t.submitted_at,t.late?'Có':'Không',t.status==='reopened'?'Đang làm lại':'Đã nộp',t.score,t.total,...t.answers.map(x=>LETTERS[x]??'')])],'HistoMind-ket-qua-quiz.csv');
}
async function loadWorks(id,a,container,page){const data=await call('/api/assignments/'+id+'/works?page='+page);container.replaceChildren(ce('p',data.total+' bài nộp. Trang '+(page+1)));if(!data.works.length)container.append(ce('p','Chưa có bài nộp.'));for(const w of data.works){const d=ce('details',null,'submission');d.append(ce('summary',w.learner_code+', '+dateText(w.submitted_at)+(a.due_at&&w.submitted_at>a.due_at?', nộp muộn':'')+(w.scores?', '+w.scores.reduce((s,v)=>s+v,0)+'/20':', chưa chấm')));showWork(w,d);const form=newForm('Chấm theo 5 tiêu chí',async()=>{const v=new FormData(form);await call('/api/works/'+w.id+'/grade',{revision:w.revision,scores:labels.map((_,i)=>Number(v.get('score'+i))),feedback:v.get('feedback')});note.textContent='Đã lưu điểm và nhận xét.';await loadWorks(id,a,container,page);});form.append(ce('p','Mỗi tiêu chí 0–4 điểm.'));const grid=ce('div',null,'score-grid');labels.forEach((label,i)=>{const input=field(grid,label,'score'+i,'number');input.min='0';input.max='4';input.step='1';input.value=w.scores?String(w.scores[i]):'';});form.append(grid);const comment=field(form,'Nhận xét gửi cho học sinh','feedback','textarea',5000);comment.required=false;comment.value=w.feedback||'';submitButton(form,'Lưu điểm và phản hồi');d.append(form);if(w.graded_at)d.append(button('Mở lại để học sinh sửa bài',async()=>{if(!confirm('Mở lại bài sẽ bỏ điểm và nhận xét hiện tại. Tiếp tục?'))return;await call('/api/works/'+w.id+'/reopen',{revision:w.revision});await loadWorks(id,a,container,page);}));container.append(d);}const pager=ce('div',null,'class-actions');if(page>0)pager.append(button('Trang trước',()=>loadWorks(id,a,container,page-1)));if((page+1)*50<data.total)pager.append(button('Trang sau',()=>loadWorks(id,a,container,page+1)));container.append(pager);}

try{const session=await call('/api/session');teacher=session.teacher;if(!session.signedIn||!session.storage){note.textContent=session.signedIn?'Kho lưu trữ chưa sẵn sàng.':'Hãy đăng nhập (mục Tài khoản) để quản lý hoặc tham gia lớp học.';}else{
 if(teacher){const f=newForm('Tạo lớp học',async form=>{const result=await call('/api/classes',{name:new FormData(form).get('name')});form.reset();await loadClasses();await openClass(result.id);note.textContent='Đã tạo lớp. Chia sẻ mã lớp cho học sinh.';});field(f,'Tên lớp','name');submitButton(f,'Tạo lớp');forms.append(f);}
 const join=newForm('Tham gia lớp',async f=>{const result=await call('/api/classes/join',{code:new FormData(f).get('code')});f.reset();await loadClasses();await openClass(result.id);note.textContent='Đã tham gia lớp '+result.name+'.';});field(join,'Mã lớp do giáo viên cung cấp','code','text',12);submitButton(join,'Tham gia');forms.append(join);list.before(button('Làm mới danh sách',loadClasses));await loadClasses();
}}catch(e){note.textContent=e.message;}
