import {libraryRoutes} from './library.js';
import {dialogueRoutes} from './dialogue.js';
import {sources,validateAnswer} from './content.js';
import {characters,getCharacter} from './characters.js';
import {productionRoutes,boundedJSON,allowance} from './production.js';
import {classroomRoutes} from './classroom.js';
import {ttsRoutes} from './tts.js';
import {quizRoutes} from './quiz.js';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
export default {
 async fetch(request,env={}) {
  const url=new URL(request.url);
  const libraryResponse=await libraryRoutes(request,env);if(libraryResponse)return libraryResponse;
  const classroomResponse=await classroomRoutes(request,env);if(classroomResponse)return classroomResponse;
  const ttsResponse=await ttsRoutes(request,env);if(ttsResponse)return ttsResponse;
  const quizResponse=await quizRoutes(request,env);if(quizResponse)return quizResponse;
  const productionResponse=await productionRoutes(request,env);if(productionResponse)return productionResponse;
  if(url.pathname==='/api/status') return json({enabled:Boolean(env.GEMINI_API_KEY && env.GEMINI_MODEL)});
  const dialogueResponse=await dialogueRoutes(request,env);if(dialogueResponse)return dialogueResponse;
  const asset=ASSETS[url.pathname==='/'?'/index.html':url.pathname];
  if(!asset)return new Response('Not found',{status:404});
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
  const assetBody=asset.base64?Uint8Array.from(atob(asset.body),c=>c.charCodeAt(0)):asset.body;
  return new Response(request.method==='HEAD'?null:assetBody,{headers:{...headers,'Content-Type':asset.type,'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; frame-src https://lms.vcmi.edu.vn https://thuvientinh.quangngai.gov.vn; object-src 'none'; base-uri 'self'; form-action 'self'"}});
 }
};
