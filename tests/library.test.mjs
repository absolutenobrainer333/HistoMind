import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import app from '../dist/server/index.js';
// Các kiểm thử này mô phỏng danh tính do nền tảng gắn (AUTH_MODE=platform); đăng nhập riêng xem tests/auth.test.mjs.
const worker={fetch:(request,env={})=>app.fetch(request,{AUTH_MODE:'platform',...env})};
import {seedPackage} from '../src/library-seed.js';
import {validatePackage,temporalConflict,eligibleEvidence,groundedAnswer} from '../src/library.js';
function setup(){const sql=new DatabaseSync(':memory:');for(const file of ['0000_submissions','0001_classroom','0002_reviewed_library','0003_quiz'])sql.exec(fs.readFileSync('drizzle/'+file+'.sql','utf8'));
 const DB={prepare:q=>({bind:(...args)=>({first:async()=>sql.prepare(q).get(...args)||null,all:async()=>({results:sql.prepare(q).all(...args)}),run:async()=>({meta:{changes:Number(sql.prepare(q).run(...args).changes)}})})})};
 const env={DB,TEACHER_EMAILS:'teacher@example.com',REQUIRE_REVIEW:'1'};
 const call=async(path,body,user='teacher',origin='https://test.local')=>{const response=await worker.fetch(new Request('https://test.local'+path,{method:body===undefined?'GET':'POST',headers:{origin,'content-type':'application/json','oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.com'},...(body===undefined?{}:{body:JSON.stringify(body)})}),env);return {status:response.status,data:await response.json()};};return {sql,env,call};}
test('All seed packages validate, quotes are short and chronology filters later evidence',()=>{for(const id of ['hai-ba-trung','ly-cong-uan','tran-hung-dao','nguyen-trai','quang-trung'])assert.equal(validatePackage(seedPackage(id),id).characterId,id);const context=eligibleEvidence(seedPackage('nguyen-trai'),'nt1423');assert.deepEqual(context.evidence.map(p=>p.id),['NT2-P1']);assert.ok(temporalConflict('Năm 1428 có gì?',1423));assert.ok(temporalConflict('Bạn dùng điện thoại?',1010));assert.equal(temporalConflict('Dời đô năm 1010?',1010),false);});
test('Draft, review, publish, edit isolation, stale conflict, audit and withdrawal',async()=>{const {call,sql}=setup();try{
 const path='/api/library',suffix='?character=ly-cong-uan';
 assert.equal((await call(path+suffix,undefined,'student')).data.published,null);
 const draft=(await call(path+'/review'+suffix)).data;assert.equal(draft.revision,0);
 assert.equal((await call(path+'/review'+suffix,undefined,'student')).status,403);
 assert.equal((await call(path+'/draft'+suffix,{revision:0,package:draft.draft},'student')).status,403);
 assert.equal((await call(path+'/draft'+suffix,{revision:0,package:draft.draft},'teacher','https://evil.test')).status,403);
 assert.equal((await call(path+'/draft'+suffix,{revision:0,package:draft.draft})).status,200);
 assert.equal((await call(path+'/approve'+suffix,{revision:1,note:'Checked',confirm:true})).status,400);
 draft.draft.sources.forEach(s=>s.reviewed=true);
 assert.equal((await call(path+'/draft'+suffix,{revision:1,package:draft.draft})).status,200);
 assert.equal((await call(path+'/approve'+suffix,{revision:2,note:'Đã đối chiếu nguồn và giới hạn.',confirm:true})).status,200);
 assert.equal((await call(path+suffix,undefined,'student')).data.revision,3);
 draft.draft.sources[0].passages[0].summary='BẢN NHÁP KHÔNG ĐƯỢC LỘ';
 assert.equal((await call(path+'/draft'+suffix,{revision:3,package:draft.draft})).status,200);
 assert.equal((await call(path+'/draft'+suffix,{revision:3,package:draft.draft})).status,409);
 assert.ok(!JSON.stringify((await call(path+suffix,undefined,'student')).data).includes('KHÔNG ĐƯỢC LỘ'));
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM content_history').get().n,4);
 const sample=await call('/api/dialogue/sample',{characterId:'ly-cong-uan',stageId:'ly1010',question:'Vì sao dời đô Đại La?'},'student');assert.equal(sample.status,200);assert.equal(sample.data.answer.revision,3);assert.ok(sample.data.answer.evidence.length>0);assert.ok(!JSON.stringify(sample).includes('KHÔNG ĐƯỢC LỘ'));
 assert.equal((await call(path+'/withdraw'+suffix,{revision:4,note:'Cần rà soát.'})).status,200);
 assert.equal((await call('/api/dialogue/sample',{characterId:'ly-cong-uan',question:'dời đô'},'student')).status,409);
 }finally{sql.close();}});
test('Server constructs quotations from verified passages and rejects forged evidence',()=>{const {stage,evidence}=eligibleEvidence(seedPackage('ly-cong-uan'),'ly1010');assert.throws(()=>groundedAnswer(['FAKE'],'x','y',evidence,stage,1));const a=groundedAnswer(['S1-P1'],'Diễn giải','Câu hỏi',evidence,stage,1);assert.equal(a.quotes[0].text,'Địa thế rộng mà bằng, đất cao mà thoáng.');assert.equal(a.fact,evidence.find(p=>p.id==='S1-P1').summary);assert.ok(!a.simulation.includes('Ta '));});
test('Unsafe source URLs, duplicate IDs and unverified quotations cannot publish',async()=>{const {call,sql}=setup();try{const p=seedPackage('ly-cong-uan');p.sources[0].url='javascript:alert(1)';assert.throws(()=>validatePackage(p,'ly-cong-uan'));p.sources[0].url='https://example.com';p.sources[0].passages.push({...p.sources[0].passages[0]});assert.throws(()=>validatePackage(p,'ly-cong-uan'));p.sources[0].passages.pop();p.sources.forEach(s=>s.reviewed=true);p.sources[0].passages[0].quoteVerified=false;await call('/api/library/draft?character=ly-cong-uan',{revision:0,package:p});assert.equal((await call('/api/library/approve?character=ly-cong-uan',{revision:1,note:'Checked',confirm:true})).status,400);}finally{sql.close();}});
