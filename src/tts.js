import {characters} from './characters.js';
import {boundedJSON,allowance} from './production.js';
// Giọng VieNeu-TTS cho từng nhân vật (tên giọng có sẵn của VieNeu v3 Turbo). Đổi bằng biến TTS_VOICES (JSON) nếu cần.
export const TTS_VOICES={'hai-ba-trung':'Ngọc Linh','ly-cong-uan':'Thiện Minh','tran-hung-dao':'Thanh Bình','nguyen-trai':'Thiền Tâm Đức','quang-trung':'Quang Sơn'};
export function ttsVoiceFor(characterId,env={}){let custom={};try{custom=env.TTS_VOICES?JSON.parse(env.TTS_VOICES):{};}catch{custom={};}const voice=custom[characterId]||TTS_VOICES[characterId];return typeof voice==='string'&&voice.length<=60?voice:null;}
export async function ttsRoutes(request,env){
 const url=new URL(request.url);if(url.pathname!=='/api/tts')return null;
 const fail=(error,status)=>Response.json({error},{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 if(request.method!=='POST')return fail('Chỉ nhận phương thức POST.',405);
 if(request.headers.get('origin')!==url.origin)return fail('Nguồn yêu cầu không hợp lệ.',403);
 if(!request.headers.get('content-type')?.includes('application/json'))return fail('Định dạng không hợp lệ.',415);
 const user=request.headers.get('oai-authenticated-user-id');if(!user)return fail('Vui lòng đăng nhập.',401);
 if(!env.TTS_URL||!/^https?:\/\/[^\s]+$/.test(env.TTS_URL))return fail('Chưa bật giọng đọc nhân vật.',503);
 let body;try{body=await boundedJSON(request,4000);}catch{return fail('Dữ liệu không hợp lệ.',400);}
 if(!characters.some(c=>c.id===body?.characterId))return fail('Nhân vật không hợp lệ.',400);
 if(typeof body.text!=='string'||!body.text.trim()||body.text.length>600)return fail('Đoạn đọc cần 1–600 ký tự.',400);
 const voice=ttsVoiceFor(body.characterId,env);if(!voice)return fail('Chưa cấu hình giọng cho nhân vật.',503);
 if(env.DB&&!await allowance(env.DB,user,'tts',600))return fail('Đã đạt giới hạn đọc trong giờ.',429);
 let response;
 try{response=await fetch(env.TTS_URL.replace(/\/$/,'')+'/synthesize',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:body.text.trim(),voice}),signal:AbortSignal.timeout(90000)});}
 catch{return fail('Máy chủ giọng đọc chưa chạy.',502);}
 if(!response.ok||!response.headers.get('content-type')?.startsWith('audio/'))return fail('Máy chủ giọng đọc chưa sẵn sàng.',502);
 return new Response(response.body,{headers:{'Content-Type':'audio/wav','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
