// Hiển thị quiz dùng chung cho học sinh (xem kết quả) và giáo viên (xem đề, xem bài của từng em).
export const LETTERS=['A','B','C','D'];
export const qe=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
const external=(label,url)=>{const a=qe('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;};

// review: {questions:[{question, options, answer, explanation, evidenceIds, chosen?}], sources:{id:{title,url}}}
// preview=true: chỉ đánh dấu đáp án đúng (giáo viên xem đề), không có lựa chọn của học sinh.
export function renderQuizReview(review,{preview=false}={}){
 const list=qe('ol',null,'quiz-review');
 review.questions.forEach((q,i)=>{
  const item=qe('li',null,'quiz-q'+(preview?'':q.chosen===q.answer?' is-correct':' is-wrong'));
  const head=qe('div',null,'quiz-q-head');head.append(qe('span','Câu '+(i+1),'quiz-q-number'));
  if(!preview)head.append(qe('span',q.chosen===q.answer?'Đúng':q.chosen==null?'Chưa chọn':'Sai','quiz-q-verdict'));
  item.append(head,qe('p',q.question,'quiz-q-text'));
  const options=qe('ul',null,'quiz-options');
  q.options.forEach((text,k)=>{
   const row=qe('li',null,'quiz-option'+(k===q.answer?' is-answer':'')+(!preview&&k===q.chosen&&k!==q.answer?' is-chosen-wrong':''));
   row.append(qe('span',LETTERS[k],'quiz-letter'),qe('span',text,'quiz-option-text'));
   const tags=[];if(k===q.answer)tags.push('Đáp án đúng');if(!preview&&k===q.chosen)tags.push('Em chọn');
   if(tags.length)row.append(qe('span',tags.join(', '),'quiz-option-tag'));
   options.append(row);
  });
  item.append(options);
  if(q.explanation)item.append(qe('p','Giải thích: '+q.explanation,'quiz-explanation'));
  const links=(q.evidenceIds||[]).map(id=>review.sources?.[id]?external('Nguồn '+id+': '+review.sources[id].title+' ↗',review.sources[id].url):null).filter(Boolean);
  if(links.length){const box=qe('p',null,'quiz-sources');links.forEach(a=>box.append(a));item.append(box);}
  list.append(item);
 });
 return list;
}

export function renderScore(score,total,{late=false}={}){
 const box=qe('div',null,'quiz-score');
 box.append(qe('strong',score+'/'+total,'quiz-score-value'),qe('span',score===total?'Em trả lời đúng tất cả các câu.':'Em trả lời đúng '+score+' trên '+total+' câu.','quiz-score-text'));
 if(late)box.append(qe('span','Nộp muộn','quiz-late'));
 return box;
}
