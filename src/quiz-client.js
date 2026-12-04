// Mục Quiz của học sinh: làm quiz của nhiệm vụ lớp, nộp để máy chủ chấm, xem kết quả; hoặc xem danh sách quiz được giao.
import {getCharacter} from './characters.js';
import {LETTERS,qe,renderQuizReview,renderScore} from './quiz-view.js';
const root=document.getElementById('quiz-root');
const params=new URLSearchParams(location.search),taskId=params.get('assignment');
const dateText=value=>value?new Date(value).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'Không giới hạn';
async function api(path,body){const r=await fetch(path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const v=await r.json();if(!r.ok)throw Object.assign(Error(v.error||'Chưa thực hiện được.'),{status:r.status});return v;}
const message=(text,cls='quiz-message')=>{const p=qe('p',text,cls);p.setAttribute('role','status');return p;};

function header(data){
 const a=data.assignment,box=qe('header',null,'quiz-head');
 box.append(qe('h3',a.title),qe('p',a.instructions,'work-text'));
 const meta=qe('p',null,'quiz-meta');meta.append(qe('span',data.className),qe('span',getCharacter(a.character_id).name),qe('span','Hạn nộp: '+dateText(a.due_at)));
 const back=qe('a','Về Lớp học');back.href='?character='+encodeURIComponent(a.character_id)+'#classroom';
 box.append(meta,back);return box;
}
function showResult(score,total,late,review){root.append(renderScore(score,total,{late}),renderQuizReview(review));}

async function showAssignment(id){
 const data=await api('/api/assignments/'+encodeURIComponent(id));
 root.replaceChildren(header(data));
 if(!data.quiz){root.append(message('Nhiệm vụ này dùng phiếu tự luận cũ và không còn nhận bài mới.'));return;}
 if(data.owner&&!data.member){root.append(message('Thầy cô đang xem trước đề. Đáp án đúng được đánh dấu bên dưới.'),renderQuizReview(data.quiz,{preview:true}));return;}
 if(data.attempt?.status==='submitted'){showResult(data.attempt.score,data.attempt.total,data.attempt.late,data.quiz);return;}
 if(!data.member){root.append(message('Hãy tham gia lớp bằng mã thầy cô đưa trước khi làm quiz.'));return;}
 if(data.archived){root.append(message('Lớp đã đóng, không nhận thêm bài.'));return;}
 if(data.attempt?.status==='reopened')root.append(message('Thầy cô đã cho em làm lại quiz này.'));
 const form=qe('form',null,'quiz-form');form.noValidate=true;
 data.quiz.questions.forEach((q,i)=>{
  const set=qe('fieldset',null,'quiz-q');set.append(qe('legend','Câu '+(i+1)+' / '+data.quiz.total),qe('p',q.question,'quiz-q-text'));
  q.options.forEach((text,k)=>{const label=qe('label',null,'quiz-choice');const input=document.createElement('input');input.type='radio';input.name='q'+i;input.value=String(k);label.append(input,qe('span',LETTERS[k],'quiz-letter'),qe('span',text));set.append(label);});
  form.append(set);
 });
 const status=message('');const submit=qe('button','Nộp bài','primary');submit.type='submit';
 const footer=qe('div',null,'quiz-submit');footer.append(submit,status);form.append(footer);
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  const answers=data.quiz.questions.map((_,i)=>{const c=form.querySelector('input[name="q'+i+'"]:checked');return c?Number(c.value):null;});
  const missing=answers.findIndex(a=>a===null);
  if(missing>=0){status.textContent='Em còn '+answers.filter(a=>a===null).length+' câu chưa chọn.';form.querySelectorAll('fieldset')[missing].scrollIntoView({block:'center'});return;}
  submit.disabled=true;status.textContent='Đang nộp…';
  try{const r=await api('/api/assignments/'+encodeURIComponent(id)+'/quiz',{answers});root.replaceChildren(header(data));showResult(r.score,r.total,r.late,r.review);root.scrollIntoView({block:'start'});}
  catch(e){status.textContent=e.message;submit.disabled=false;}
 });
 root.append(form);
}

async function showList(){
 const session=await api('/api/session');
 if(!session.signedIn||!session.storage){root.replaceChildren(message('Đăng nhập để xem quiz thầy cô giao.'));return;}
 const {classes}=await api('/api/classes');
 const items=[];
 for(const c of classes){const d=await api('/api/classes/'+c.id);for(const a of d.assignments)if(a.hasQuiz)items.push({c:d.class,a});}
 root.replaceChildren();
 if(!items.length){root.append(message(classes.length?'Lớp của em chưa có quiz nào.':'Em chưa tham gia lớp nào. Vào mục Lớp học và nhập mã lớp thầy cô đưa.'));return;}
 const list=qe('ul',null,'quiz-list');
 for(const {c,a} of items){
  const li=qe('li',null,'quiz-list-item'),link=qe('a',a.title);link.href='?character='+encodeURIComponent(a.character_id)+'&assignment='+encodeURIComponent(a.id)+'#worksheet';
  const status=c.owner?(a.submitted_count+' bài đã nộp'):a.myStatus==='quiz_done'?'Đã làm: '+a.myScore+'/'+a.myTotal:a.myStatus==='quiz_reopened'?'Được làm lại':'Chưa làm';
  li.append(link,qe('span',c.name+', '+getCharacter(a.character_id).name+', '+a.questionCount+' câu','quiz-list-meta'),qe('span',status,'quiz-list-status'+(a.myStatus==='empty'?' is-todo':'')));
  list.append(li);
 }
 root.append(list);
}

(taskId?showAssignment(taskId):showList()).catch(e=>root.replaceChildren(message(e.message)));
