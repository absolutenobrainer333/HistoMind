import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {JSDOM} from 'jsdom';
import app from '../dist/server/index.js';
// Các kiểm thử này mô phỏng danh tính do nền tảng gắn (AUTH_MODE=platform); đăng nhập riêng xem tests/auth.test.mjs.
const worker={fetch:(request,env={})=>app.fetch(request,{AUTH_MODE:'platform',...env})};
const pause=()=>new Promise(resolve=>setTimeout(resolve,5));
async function until(check){for(let i=0;i<100;i++){if(check())return;await pause();}assert.ok(check(),'UI did not reach expected state');}
test('Teacher and student DOM flow: create class, join, assign, submit and grade',async()=>{
 const sql=new DatabaseSync(':memory:');for(const f of ['0000_submissions.sql','0001_classroom.sql','0002_reviewed_library.sql'])sql.exec(await fs.readFile('drizzle/'+f,'utf8'));
 const DB={prepare:query=>({bind:(...args)=>({first:async()=>sql.prepare(query).get(...args)||null,all:async()=>({results:sql.prepare(query).all(...args)}),run:async()=>({meta:{changes:Number(sql.prepare(query).run(...args).changes)}})}),first:async()=>sql.prepare(query).get()})};
 const env={DB,TEACHER_EMAILS:'teacher@example.com'},windows=[];
 async function page(who,search=''){
  const dom=new JSDOM(await fs.readFile('src/index.html','utf8'),{url:'https://school.test/'+search,runScripts:'outside-only'});windows.push(dom.window);const w=dom.window;
  w.HTMLElement.prototype.scrollIntoView=function(){};w.scrollTo=()=>{};w.confirm=()=>true;
  w.fetch=(path,options={})=>worker.fetch(new Request(new URL(path,w.location.href),{...options,headers:{...options.headers,origin:'https://school.test','oai-authenticated-user-id':who,'oai-authenticated-user-email':who+'@example.com'}}),env);
  const cache=new Map();async function module(file){if(cache.has(file))return cache.get(file);const m=new vm.SourceTextModule(await fs.readFile('src/'+file,'utf8'),{context:dom.getInternalVMContext(),identifier:file});cache.set(file,m);await m.link(spec=>module(spec.replace('./','')));return m;}
  for(const f of ['app.js','production-client.js','classroom-client.js'])await(await module(f)).evaluate();return w;
 }
 function form(w,title){return [...w.document.querySelectorAll('form')].find(f=>f.querySelector('h3')?.textContent===title);}
 function submit(w,f){f.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));}
 try{
  const t=await page('teacher');t.document.querySelector('[data-view=classroom]').click();assert.equal(t.document.querySelector('#classroom').hidden,false);
  const create=form(t,'Tạo lớp học');assert.ok(create);create.elements.name.value='Lớp kiểm thử';submit(t,create);
  await until(()=>Boolean(form(t,'Giao nhiệm vụ')));const c=sql.prepare('SELECT * FROM classrooms').get();assert.ok(c);
  const assignment=form(t,'Giao nhiệm vụ');assignment.elements.title.value='Nhiệm vụ Nguyễn Trãi';assignment.elements.instructions.value='Dùng NT1 để phân biệt dữ kiện và diễn giải.';assignment.elements.characterId.value='nguyen-trai';submit(t,assignment);
  await until(()=>Boolean(t.document.querySelector('#assignment-detail a')));const a=sql.prepare('SELECT * FROM assignments').get();
  const s=await page('student');const join=form(s,'Tham gia lớp');join.elements.code.value=c.join_code;submit(s,join);await until(()=>s.document.querySelector('.class-message').textContent.includes('Đã tham gia'));
  const task=await page('student','?character=nguyen-trai&assignment='+a.id+'#worksheet');assert.match(task.document.querySelector('.assignment-context').textContent,/Nhiệm vụ Nguyễn Trãi/);
  const conclusion=task.document.querySelector('#conclusion');conclusion.value='Kết luận có bằng chứng NT1';conclusion.dispatchEvent(new task.Event('input',{bubbles:true}));
  const send=[...task.document.querySelectorAll('.cloud-panel button')].find(b=>b.textContent==='Nộp bài');assert.equal(send.disabled,false);send.click();await until(()=>task.document.querySelector('.cloud-panel [role=status]').textContent.includes('Đã nộp thành công'));
  assert.equal(sql.prepare('SELECT conclusion FROM assignment_works').get().conclusion,conclusion.value);
  const review=await page('teacher');const cls=[...review.document.querySelectorAll('.class-list button')][0];cls.click();await until(()=>Boolean([...review.document.querySelectorAll('.task-row button')][0]));[...review.document.querySelectorAll('.task-row button')][0].click();await until(()=>Boolean(form(review,'Chấm theo 5 tiêu chí')));
  const grade=form(review,'Chấm theo 5 tiêu chí');for(let i=0;i<5;i++)grade.elements['score'+i].value='3';grade.elements.feedback.value='Lập luận rõ, cần bổ sung đối chiếu.';submit(review,grade);await until(()=>Boolean(sql.prepare('SELECT graded_at FROM assignment_works').get().graded_at));
  const feedbackPage=await page('student','?character=nguyen-trai&assignment='+a.id+'#worksheet');assert.match(feedbackPage.document.querySelector('.assignment-context').textContent,/15\/20/);assert.match(feedbackPage.document.querySelector('.assignment-context').textContent,/Lập luận rõ/);assert.equal([...feedbackPage.document.querySelectorAll('.cloud-panel button')].find(b=>b.textContent==='Nộp bài').disabled,true);
 }finally{windows.forEach(w=>w.close());sql.close();}
});
