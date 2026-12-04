import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {JSDOM} from 'jsdom';
import app from '../dist/server/index.js';
// Các kiểm thử này mô phỏng danh tính do nền tảng gắn (AUTH_MODE=platform); đăng nhập riêng xem tests/auth.test.mjs.
const worker={fetch:(request,env={})=>app.fetch(request,{AUTH_MODE:'platform',...env})};
import {seedPackage} from '../src/library-seed.js';
const pause=()=>new Promise(resolve=>setTimeout(resolve,5));
async function until(check,label='UI did not reach expected state'){for(let i=0;i<200;i++){if(check())return;await pause();}assert.ok(check(),label);}
// Phản hồi giả lập của Gemini: 8 câu bám đoạn NT1-P1, đáp án đúng luôn bắt đầu bằng "Lê Lợi".
const fakeQuestions=Array.from({length:8},(_,i)=>({question:'Câu hỏi số '+(i+1)+': Nguyễn Trãi soạn Bình Ngô đại cáo thay lời ai?',options:['Lê Lợi (phương án '+(i+1)+')','Trần Hưng Đạo','Quang Trung','Lý Công Uẩn'],answer:0,explanation:'Theo NT1, Nguyễn Trãi soạn văn bản thay lời Lê Lợi.',evidenceIds:['NT1-P1']}));

test('Teacher assigns a task whose quiz is generated automatically, student takes it once, teacher sees the score and reopens',async()=>{
 const sql=new DatabaseSync(':memory:');
 // Chạy tệp migration SQL nhiều câu lệnh bằng API của SQLite (không liên quan tới shell).
 const runSqlScript=text=>sql['exec'](text);
 for(const f of ['0000_submissions.sql','0001_classroom.sql','0002_reviewed_library.sql','0003_quiz.sql'])runSqlScript(await fs.readFile('drizzle/'+f,'utf8'));
 const pkg=JSON.stringify(seedPackage('nguyen-trai'));
 sql.prepare("INSERT INTO content_packages(character_id,revision,draft_json,published_json,published_revision,actor_id,action,updated_at) VALUES('nguyen-trai',1,?,?,1,'teacher','approve',?)").run(pkg,pkg,new Date().toISOString());
 const DB={prepare:query=>({bind:(...args)=>({first:async()=>sql.prepare(query).get(...args)||null,all:async()=>({results:sql.prepare(query).all(...args)}),run:async()=>({meta:{changes:Number(sql.prepare(query).run(...args).changes)}})}),first:async()=>sql.prepare(query).get()})};
 const env={DB,TEACHER_EMAILS:'teacher@example.com',GEMINI_API_KEY:'test-key'},windows=[];
 const originalFetch=globalThis.fetch;let aiCalls=0;
 globalThis.fetch=async(url,options)=>{aiCalls++;assert.match(String(url),/gemini-3\.5-flash-lite:generateContent/);assert.match(JSON.parse(options.body).systemInstruction.parts[0].text,/Nguyễn Trãi/);return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({questions:fakeQuestions})}]}}]});};
 async function page(who,search=''){
  const dom=new JSDOM(await fs.readFile('src/index.html','utf8'),{url:'https://school.test/'+search,runScripts:'outside-only'});windows.push(dom.window);const w=dom.window;
  w.HTMLElement.prototype.scrollIntoView=function(){};w.scrollTo=()=>{};w.confirm=()=>true;
  w.fetch=(path,options={})=>worker.fetch(new Request(new URL(path,w.location.href),{...options,headers:{...options.headers,origin:'https://school.test','oai-authenticated-user-id':who,'oai-authenticated-user-email':who+'@example.com'}}),env);
  const cache=new Map();async function module(file){if(cache.has(file))return cache.get(file);const m=new vm.SourceTextModule(await fs.readFile('src/'+file,'utf8'),{context:dom.getInternalVMContext(),identifier:file});cache.set(file,m);await m.link(spec=>module(spec.replace('./','')));return m;}
  for(const f of ['app.js','production-client.js','classroom-client.js','quiz-client.js'])await(await module(f)).evaluate();return w;
 }
 const form=(w,title)=>[...w.document.querySelectorAll('form')].find(f=>f.querySelector('h3')?.textContent===title);
 const submit=(w,f)=>f.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 try{
  // Giáo viên tạo lớp, chọn nhân vật: quiz tự tạo, sửa câu 1 rồi giao.
  const t=await page('teacher');t.document.querySelector('[data-view=classroom]').click();
  const create=form(t,'Tạo lớp học');create.elements.name.value='Lớp kiểm thử';submit(t,create);
  await until(()=>Boolean(form(t,'Giao nhiệm vụ')));const c=sql.prepare('SELECT * FROM classrooms').get();
  const assign=form(t,'Giao nhiệm vụ');assign.elements.title.value='Nhiệm vụ Nguyễn Trãi';assign.elements.instructions.value='Trò chuyện với Nguyễn Trãi rồi làm quiz.';
  assert.match(assign.querySelector('.quiz-editor-status').textContent,/Chọn nhân vật/);
  assign.elements.characterId.value='nguyen-trai';assign.elements.characterId.dispatchEvent(new t.Event('change'));
  await until(()=>assign.querySelectorAll('.quiz-editor-q').length===8,'quiz was not generated');
  assert.equal(aiCalls,1);assert.match(assign.querySelector('.quiz-editor-status').textContent,/AI đã tạo 8 câu/);
  const firstQuestion=assign.querySelector('.quiz-editor-q textarea');firstQuestion.value='Câu đã sửa: Bình Ngô đại cáo được soạn thay lời ai?';firstQuestion.dispatchEvent(new t.Event('input'));
  submit(t,assign);
  await until(()=>Boolean(t.document.querySelector('#assignment-detail .quiz-preview')),'assignment detail did not open');
  const stored=JSON.parse(sql.prepare('SELECT quiz_json FROM assignments').get().quiz_json);
  assert.equal(stored.questions.length,8);assert.equal(stored.questions[0].question,firstQuestion.value);assert.equal(stored.sources['NT1-P1'].url.startsWith('https://'),true);
  const a=sql.prepare('SELECT id FROM assignments').get();

  // Học sinh vào lớp, mở quiz: không có đáp án trên trang trước khi nộp.
  const s=await page('student');const join=form(s,'Tham gia lớp');join.elements.code.value=c.join_code;submit(s,join);await until(()=>s.document.querySelector('.class-message').textContent.includes('Đã tham gia'));
  const task=await page('student','?character=nguyen-trai&assignment='+a.id+'#worksheet');
  await until(()=>task.document.querySelectorAll('#quiz-root .quiz-q').length===8,'quiz form did not render');
  assert.match(task.document.querySelector('.quiz-head').textContent,/Nhiệm vụ Nguyễn Trãi/);
  assert.equal(task.document.querySelector('.is-answer'),null);
  const quizForm=task.document.querySelector('.quiz-form');
  submit(task,quizForm);await until(()=>quizForm.querySelector('[role=status]').textContent.includes('chưa chọn'));
  [...quizForm.querySelectorAll('fieldset')].forEach((set,i)=>{const labels=[...set.querySelectorAll('label')];const pick=labels.find(l=>i===7?!l.textContent.includes('Lê Lợi'):l.textContent.includes('Lê Lợi'));pick.querySelector('input').checked=true;});
  submit(task,quizForm);
  await until(()=>Boolean(task.document.querySelector('.quiz-score')),'score did not appear');
  assert.match(task.document.querySelector('.quiz-score').textContent,/7\/8/);
  assert.equal(task.document.querySelectorAll('.quiz-review .is-wrong').length,1);
  assert.equal(sql.prepare('SELECT score,total,status FROM quiz_attempts').get().score,7);

  // Mở lại trang: chỉ xem kết quả, không còn form nộp.
  const again=await page('student','?character=nguyen-trai&assignment='+a.id+'#worksheet');
  await until(()=>Boolean(again.document.querySelector('.quiz-score')));assert.equal(again.document.querySelector('.quiz-form'),null);

  // Giáo viên xem kết quả và cho làm lại.
  const review=await page('teacher');
  await until(()=>Boolean(review.document.querySelector('.class-list button')));review.document.querySelector('.class-list button').click();
  await until(()=>Boolean(review.document.querySelector('.task-row button')));review.document.querySelector('.task-row button').click();
  await until(()=>[...review.document.querySelectorAll('#assignment-detail .submission summary')].some(x=>x.textContent.includes('7/8')),'teacher did not see the score');
  [...review.document.querySelectorAll('#assignment-detail button')].find(b=>b.textContent==='Cho làm lại').click();
  await until(()=>sql.prepare('SELECT status FROM quiz_attempts').get().status==='reopened','reopen did not persist');
  const retry=await page('student','?character=nguyen-trai&assignment='+a.id+'#worksheet');
  await until(()=>Boolean(retry.document.querySelector('.quiz-form')));assert.match(retry.document.querySelector('#quiz-root').textContent,/cho em làm lại/);
 }finally{globalThis.fetch=originalFetch;windows.forEach(w=>w.close());sql.close();}
});
