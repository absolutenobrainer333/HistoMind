import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {JSDOM} from 'jsdom';
import app from '../dist/server/index.js';
// Các kiểm thử này mô phỏng danh tính do nền tảng gắn (AUTH_MODE=platform); đăng nhập riêng xem tests/auth.test.mjs.
const worker={fetch:(request,env={})=>app.fetch(request,{AUTH_MODE:'platform',...env})};
async function until(fn){for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}assert.ok(fn(),'UI did not reach expected state');}
test('Teacher reviews and publishes; student reads phase evidence and quote; withdrawal stops dialogue',async()=>{
 const sql=new DatabaseSync(':memory:'),windows=[];
 for(const f of ['0000_submissions','0001_classroom','0002_reviewed_library','0003_quiz'])sql.exec(await fs.readFile('drizzle/'+f+'.sql','utf8'));
 const DB={prepare:q=>({bind:(...a)=>({first:async()=>sql.prepare(q).get(...a)||null,all:async()=>({results:sql.prepare(q).all(...a)}),run:async()=>({meta:{changes:Number(sql.prepare(q).run(...a).changes)}})})})};
 async function page(user){
  const dom=new JSDOM(await fs.readFile('src/index.html','utf8'),{url:'https://school.test/',runScripts:'outside-only'}),w=dom.window;windows.push(w);w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.confirm=()=>true;
  w.fetch=(path,options={})=>worker.fetch(new Request(new URL(path,w.location.href),{...options,headers:{...options.headers,origin:w.location.origin,'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.com'}}),{DB,TEACHER_EMAILS:'teacher@example.com',REQUIRE_REVIEW:'1'});
  const cache=new Map();async function module(file){if(cache.has(file))return cache.get(file);const m=new vm.SourceTextModule(await fs.readFile('src/'+file,'utf8'),{context:dom.getInternalVMContext()});cache.set(file,m);await m.link(s=>module(s.replace('./','')));return m;}await(await module('app.js')).evaluate();return w;
 }
 const button=(w,label)=>[...w.document.querySelectorAll('#library-review button')].find(b=>b.textContent===label);
 try{
  const before=await page('student');await until(()=>before.document.querySelector('.library-status').textContent.includes('chờ giáo viên'));assert.equal(before.document.querySelector('#send').disabled,true);
  const t=await page('teacher');await until(()=>button(t,'Duyệt và công bố'));
  t.document.querySelectorAll('#library-review input[type=checkbox]').forEach(el=>{el.checked=true;el.dispatchEvent(new t.Event('change'));});
  const note=[...t.document.querySelectorAll('#library-review label')].find(el=>el.textContent.startsWith('Nhận xét duyệt')).querySelector('textarea');note.value='Đã đối chiếu trong kiểm thử.';note.dispatchEvent(new t.Event('input'));
  button(t,'Duyệt và công bố').click();await until(()=>t.document.querySelector('#library-review [role=status]').textContent.includes('Đã công bố'));
  const s=await page('student');await until(()=>s.document.querySelector('#historical-phase'));assert.equal(s.document.querySelector('#send').disabled,false);
  const select=s.document.querySelector('#historical-phase');select.value='ly1010';select.dispatchEvent(new s.Event('change'));assert.ok(!s.document.querySelector('#source-list').textContent.includes('LY3-P1'));assert.ok(s.document.querySelector('#source-list').textContent.includes('S1-P1'));
  s.document.querySelector('#question').value='Vì sao dời đô Đại La?';s.document.querySelector('#chat-form').dispatchEvent(new s.Event('submit',{bubbles:true,cancelable:true}));
  await until(()=>s.document.querySelector('.verified-quote'));assert.match(s.document.querySelector('.verified-quote blockquote').textContent,/Địa thế rộng/);assert.ok(s.document.querySelector('.evidence-list a').href.startsWith('https://'));
  const reason=[...t.document.querySelectorAll('#library-review label')].find(el=>el.textContent.startsWith('Nhận xét duyệt')).querySelector('textarea');reason.value='Kiểm thử thu hồi.';reason.dispatchEvent(new t.Event('input'));button(t,'Thu hồi bản đang công bố').click();await until(()=>sql.prepare('SELECT published_json FROM content_packages').get()?.published_json===null);
  s.dispatchEvent(new s.Event('histomind-library-change'));await until(()=>s.document.querySelector('.library-status').textContent.includes('chờ giáo viên'));assert.equal(s.document.querySelector('#send').disabled,true);
 }finally{windows.forEach(w=>w.close());sql.close();}
});
