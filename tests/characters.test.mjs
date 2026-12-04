import {seedPackage} from '../src/library-seed.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../dist/server/index.js';
// Các kiểm thử này mô phỏng danh tính do nền tảng gắn (AUTH_MODE=platform); đăng nhập riêng xem tests/auth.test.mjs.
const worker={fetch:(request,env={})=>app.fetch(request,{AUTH_MODE:'platform',...env})};
import {characters,characterAnswer,characterQuiz} from '../src/characters.js';
import {validateAnswer} from '../src/content.js';
test('Every character has a served JPEG portrait and relevant source-bound answers',async()=>{
 assert.equal(characters.length,5);
 for(const c of characters){
  const response=await worker.fetch(new Request('http://localhost/assets/'+c.id+'.jpg'));
  assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'image/jpeg');
  const bytes=new Uint8Array(await response.arrayBuffer());assert.deepEqual([...bytes.slice(0,3)],[255,216,255]);
  for(const q of c.prompts)validateAnswer(characterAnswer(q,c.id),c.sources);
  assert.equal(characterQuiz(c).length,3);
 }
});
test('References from another character cannot pass validation',()=>{
 const c=characters.find(c=>c.id==='nguyen-trai');
 const a=characterAnswer(c.prompts[0],c.id);
 assert.deepEqual(a.sourceIds,['NT1']);
 assert.throws(()=>validateAnswer({...a,sourceIds:['QT1']},c.sources));
});
test('Gemini receives the selected character and only that source set',async()=>{
 const original=globalThis.fetch;
 try{globalThis.fetch=async(url,options)=>{
  const payload=JSON.parse(options.body);
  assert.match(payload.systemInstruction.parts[0].text,/Nguyễn Trãi/);
  assert.ok(payload.generationConfig.responseSchema.properties.evidenceIds.items.enum.includes('NT1-P1'));assert.ok(!payload.generationConfig.responseSchema.properties.evidenceIds.items.enum.includes('S1-P1'));
  const answer={evidenceIds:['NT1-P1'],interpretation:'Phân biệt người soạn và người được thay lời.',followup:'Nguồn cho biết điều gì?'};
  return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(answer)}]}}]});
 };
 const r=await worker.fetch(new Request('http://localhost/api/chat',{method:'POST',headers:{'oai-authenticated-user-id':'test-user',origin:'http://localhost','content-type':'application/json'},body:JSON.stringify({question:'Nguyễn Trãi viết thay lời ai?',characterId:'nguyen-trai'})}),{DB:{prepare:q=>({bind:()=>({first:async()=>q.includes('published_json')?{published_json:JSON.stringify(seedPackage('nguyen-trai')),published_revision:1}:{count:1}})})},GEMINI_API_KEY:'test',GEMINI_MODEL:'test'});
 assert.equal(r.status,200);assert.deepEqual((await r.json()).answer.sourceIds,['NT1']);
 }finally{globalThis.fetch=original;}
});
