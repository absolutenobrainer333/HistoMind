// Trình soạn quiz cho giáo viên: nhận đề AI tạo, cho sửa câu hỏi, lựa chọn, đáp án, giải thích; thêm/xóa câu.
import {LETTERS,qe} from './quiz-view.js';
export const QUIZ_MIN=5,QUIZ_MAX=10;
let editorCount=0;
const blank=()=>({question:'',options:['','','',''],answer:null,explanation:'',evidenceIds:[]});

export function createQuizEditor({onRegenerate}={}){
 const uid='qe'+(++editorCount);
 let questions=[],meta={model:'',packageRevision:null},sources={};
 const root=qe('div',null,'quiz-editor'),status=qe('p',null,'quiz-editor-status'),list=qe('ol',null,'quiz-editor-list'),count=qe('p',null,'quiz-editor-count');
 status.setAttribute('role','status');
 const actions=qe('div',null,'quiz-editor-actions');
 const add=qe('button','Thêm câu','secondary');add.type='button';
 const regenerate=qe('button','Tạo lại bằng AI','secondary');regenerate.type='button';regenerate.hidden=!onRegenerate;
 actions.append(add,regenerate);
 root.append(status,list,count,actions);

 function field(label,value,onInput,{multiline=false,max=500}={}){
  const wrap=qe('label',null,'class-field');wrap.append(qe('span',label));
  const input=qe(multiline?'textarea':'input');if(multiline)input.rows=2;input.maxLength=max;input.value=value;input.addEventListener('input',()=>onInput(input.value));
  wrap.append(input);return wrap;
 }
 function render(){
  list.replaceChildren();
  questions.forEach((q,i)=>{
   const item=qe('li',null,'quiz-editor-q');
   item.append(qe('h4','Câu '+(i+1)),field('Câu hỏi',q.question,v=>{q.question=v;},{multiline:true,max:500}));
   const group=qe('fieldset',null,'quiz-editor-options');group.append(qe('legend','Lựa chọn (chọn ô tròn ở đáp án đúng)'));
   q.options.forEach((text,k)=>{
    const row=qe('div',null,'quiz-editor-option');
    const radio=document.createElement('input');radio.type='radio';radio.name=uid+'-'+i;radio.checked=q.answer===k;radio.setAttribute('aria-label','Đáp án đúng là '+LETTERS[k]);radio.onchange=()=>{q.answer=k;};
    const input=qe('input');input.value=text;input.maxLength=200;input.setAttribute('aria-label','Lựa chọn '+LETTERS[k]);input.addEventListener('input',()=>{q.options[k]=input.value;});
    row.append(radio,qe('span',LETTERS[k],'quiz-letter'),input);group.append(row);
   });
   item.append(group,field('Giải thích (hiện cho học sinh sau khi nộp)',q.explanation,v=>{q.explanation=v;},{multiline:true,max:800}));
   const cited=q.evidenceIds.map(id=>id+(sources[id]?': '+sources[id].title:'')).join('; ');
   if(cited)item.append(qe('p','Căn cứ: '+cited,'quiz-editor-source'));
   const remove=qe('button','Xóa câu này','text-button');remove.type='button';remove.onclick=()=>{questions.splice(i,1);render();};
   item.append(remove);list.append(item);
  });
  count.textContent=questions.length+' câu (cần '+QUIZ_MIN+'–'+QUIZ_MAX+')';
  add.disabled=questions.length>=QUIZ_MAX;
 }
 add.onclick=()=>{questions.push(blank());render();list.lastElementChild?.querySelector('textarea')?.focus();};
 regenerate.onclick=()=>onRegenerate?.();
 render();

 return {
  element:root,
  setStatus(text){status.textContent=text;},
  setBusy(busy){regenerate.disabled=add.disabled=busy;root.classList.toggle('is-busy',busy);if(!busy)add.disabled=questions.length>=QUIZ_MAX;},
  setQuiz(quiz){questions=quiz.questions.map(q=>({question:q.question,options:[...q.options],answer:q.answer,explanation:q.explanation||'',evidenceIds:[...(q.evidenceIds||[])]}));meta={model:quiz.model||'',packageRevision:quiz.packageRevision??null};sources=quiz.sources||{};render();},
  clear(){questions=[];sources={};render();},
  size:()=>questions.length,
  validate(){
   if(questions.length<QUIZ_MIN||questions.length>QUIZ_MAX)return 'Quiz cần từ '+QUIZ_MIN+' đến '+QUIZ_MAX+' câu.';
   for(const [i,q] of questions.entries()){
    if(!q.question.trim())return 'Câu '+(i+1)+' chưa có nội dung.';
    if(q.options.some(o=>!o.trim()))return 'Câu '+(i+1)+' cần đủ 4 lựa chọn.';
    if(new Set(q.options.map(o=>o.trim().toLowerCase())).size<4)return 'Câu '+(i+1)+' có lựa chọn bị trùng.';
    if(q.answer===null)return 'Câu '+(i+1)+' chưa chọn đáp án đúng.';
   }
   return null;
  },
  value(){return {...meta,questions:questions.map(q=>({question:q.question.trim(),options:q.options.map(o=>o.trim()),answer:q.answer,explanation:q.explanation.trim(),evidenceIds:q.evidenceIds}))};}
 };
}
