import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
import app from '../dist/server/index.js';
// Các kiểm thử này mô phỏng danh tính do nền tảng gắn (AUTH_MODE=platform); đăng nhập riêng xem tests/auth.test.mjs.
const worker={fetch:(request,env={})=>app.fetch(request,{AUTH_MODE:'platform',...env})};

for(const [id,period] of [['hai-ba-trung','40–43'],['ly-cong-uan','XI–XIV'],['tran-hung-dao','1288'],['nguyen-trai','1418–1427'],['quang-trung','1789']]){
 test('Historical map source, asset and enlargement: '+id,async()=>{
  const dom=new JSDOM(await fs.readFile('src/index.html','utf8'),{url:'https://school.test/?character='+id,runScripts:'outside-only'}),w=dom.window;
  try{
   w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
   w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
   w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
   w.fetch=(p)=>worker.fetch(new Request(new URL(p,w.location.href)),{});
   const cache=new Map();async function module(file){if(cache.has(file))return cache.get(file);const m=new vm.SourceTextModule(await fs.readFile('src/'+file,'utf8'),{context:dom.getInternalVMContext()});cache.set(file,m);await m.link(s=>module(s.replace('./','')));return m;}
   await(await module('app.js')).evaluate();
   const panel=w.document.querySelector('.historical-map');assert.ok(panel.textContent.includes(period));
   const path=panel.querySelector('img').getAttribute('src');assert.equal(path,'/assets/map-'+id+'.jpg');
   const response=await worker.fetch(new Request('https://school.test'+path),{});assert.equal(response.status,200);assert.equal(response.headers.get('Content-Type'),'image/jpeg');assert.ok((await response.arrayBuffer()).byteLength>10000);
   const link=panel.querySelector('a');assert.equal(new URL(link.href).protocol,'https:');assert.ok(link.rel.includes('noopener'));
   panel.querySelector('button').click();const dialog=w.document.querySelector('.map-viewer');assert.equal(dialog.open,true);
   const zoom=dialog.querySelector('button');zoom.click();assert.equal(zoom.getAttribute('aria-pressed'),'true');assert.ok(dialog.querySelector('.zoomed'));
   dialog.querySelectorAll('button')[1].click();assert.equal(dialog.open,false);assert.equal(zoom.getAttribute('aria-pressed'),'false');
   if(id==='ly-cong-uan')assert.ok(panel.textContent.includes('không phải bản đồ riêng năm 1010'));
  }finally{w.close();}
 });
}
