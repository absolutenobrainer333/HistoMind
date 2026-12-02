import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {productionRoutes,allowance} from '../src/production.js';
function database(){const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync('drizzle/0000_submissions.sql','utf8'));return {close:()=>db.close(),prepare:sql=>({bind:(...args)=>({first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>db.prepare(sql).run(...args)}),first:async()=>db.prepare(sql).get()})};}
function req(path,user='alice',method='GET',body,email){return new Request('https://school.example'+path,{method,headers:{...(user?{'oai-authenticated-user-id':user}:{}),...(email?{'oai-authenticated-user-email':email}:{}),origin:'https://school.example','content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});}
const sheet={initial:'Nhận định',evidence:'S1',perspectives:'Góc nhìn',conclusion:'Kết luận'};
test('Stored worksheets survive reads, update only the owner, and isolate characters',async()=>{const DB=database(),env={DB};try{
 assert.equal((await productionRoutes(req('/api/worksheet?character=ly-cong-uan','alice','POST',sheet),env)).status,200);
 assert.equal((await(await productionRoutes(req('/api/worksheet?character=ly-cong-uan'),env)).json()).worksheet.conclusion,'Kết luận');
 assert.equal((await(await productionRoutes(req('/api/worksheet?character=ly-cong-uan','bob'),env)).json()).worksheet,null);
 assert.equal((await(await productionRoutes(req('/api/worksheet?character=nguyen-trai'),env)).json()).worksheet,null);
 await productionRoutes(req('/api/worksheet?character=ly-cong-uan','alice','POST',{...sheet,conclusion:'Bài sửa'}),env);
 assert.equal((await(await productionRoutes(req('/api/worksheet?character=ly-cong-uan'),env)).json()).worksheet.conclusion,'Bài sửa');
 }finally{DB.close();}});
test('Teacher dashboard refuses students and anonymous requests',async()=>{const DB=database(),env={DB,TEACHER_EMAILS:'teacher@example.com'};try{
 assert.equal((await productionRoutes(req('/api/teacher/submissions',null),env)).status,401);
 assert.equal((await productionRoutes(req('/api/teacher/submissions','alice'),env)).status,403);
 await productionRoutes(req('/api/worksheet?character=nguyen-trai','alice','POST',sheet),env);
 const r=await productionRoutes(req('/api/teacher/submissions','teacher','GET',null,'teacher@example.com'),env);assert.equal(r.status,200);const data=await r.json();assert.equal(data.total,1);assert.equal(data.rows[0].character_id,'nguyen-trai');assert.equal(data.rows[0].user_id,undefined);
 }finally{DB.close();}});
test('Storage rejects missing conclusions, unknown characters, oversized input and cross-origin writes',async()=>{const DB=database(),env={DB};try{
 assert.equal((await productionRoutes(req('/api/worksheet?character=bad','alice','POST',sheet),env)).status,400);
 assert.equal((await productionRoutes(req('/api/worksheet?character=quang-trung','alice','POST',{...sheet,conclusion:''}),env)).status,400);
 assert.equal((await productionRoutes(req('/api/worksheet?character=quang-trung','alice','POST',{...sheet,conclusion:'a'.repeat(25000)}),env)).status,400);
 const cross=req('/api/worksheet?character=quang-trung','alice','POST',sheet);cross.headers.set('origin','https://wrong.example');assert.equal((await productionRoutes(cross,env)).status,403);
 }finally{DB.close();}});
test('AI quota is persistent across calls and isolated per user',async()=>{const DB=database();try{assert.equal(await allowance(DB,'alice','chat',2),true);assert.equal(await allowance(DB,'alice','chat',2),true);assert.equal(await allowance(DB,'alice','chat',2),false);assert.equal(await allowance(DB,'bob','chat',2),true);}finally{DB.close();}});
