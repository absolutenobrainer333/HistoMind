import {characters} from './characters.js';
const answerJSON=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
// Giáo viên: email nằm trong TEACHER_EMAILS, hoặc tài khoản đăng ký với vai trò giáo viên (header nội bộ do auth.js gắn).
export function teacherAccess(request,env){const email=request.headers.get('oai-authenticated-user-email')?.toLowerCase();if(!request.headers.get('oai-authenticated-user-id'))return false;if(request.headers.get('x-histomind-role')==='teacher')return true;return Boolean(email && (env.TEACHER_EMAILS||'').toLowerCase().split(',').map(x=>x.trim()).includes(email));}
export async function boundedJSON(request,max=24000){const reader=request.body?.getReader();if(!reader)throw new Error('empty');let length=0;const chunks=[];try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>max){await reader.cancel();throw new Error('large');}chunks.push(value);}}finally{reader.releaseLock();}const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}return JSON.parse(new TextDecoder().decode(bytes));}
export async function allowance(db,user,kind,limit){const bucket=kind+':'+new Date().toISOString().slice(0,13);const row=await db.prepare('INSERT INTO usage_limits (user_id,bucket,count) VALUES (?,?,1) ON CONFLICT(user_id,bucket) DO UPDATE SET count=count+1 RETURNING count').bind(user,bucket).first();return row.count<=limit;}
export async function productionRoutes(request,env){
 const url=new URL(request.url),user=request.headers.get('oai-authenticated-user-id');
 if(url.pathname==='/api/session')return answerJSON({signedIn:Boolean(user),email:user?request.headers.get('oai-authenticated-user-email'):null,authMode:env.AUTH_MODE==='platform'?'platform':'local',teacherCodeRequired:Boolean(env.TEACHER_SIGNUP_CODE),teacher:teacherAccess(request,env),storage:Boolean(env.DB),ai:Boolean(env.GEMINI_API_KEY&&env.GEMINI_MODEL),model:env.GEMINI_MODEL||null,tts:Boolean(env.TTS_URL)});
 if(!['/api/worksheet','/api/teacher/submissions'].includes(url.pathname))return null;
 if(!user)return answerJSON({error:'Vui lòng đăng nhập bằng tài khoản được cấp quyền.'},401);
 if(!env.DB)return answerJSON({error:'Kho lưu bài chưa sẵn sàng.'},503);
 if(url.pathname==='/api/teacher/submissions'){
  if(request.method!=='GET')return answerJSON({error:'Phương thức không hợp lệ.'},405);
  if(!teacherAccess(request,env))return answerJSON({error:'Chỉ giáo viên được xem danh sách bài nộp.'},403);
  const page=Number(url.searchParams.get('page')||0);if(!Number.isSafeInteger(page)||page<0||page>10000)return answerJSON({error:'Trang không hợp lệ.'},400);
  try{const count=await env.DB.prepare('SELECT COUNT(*) AS total FROM submissions').first();const rows=await env.DB.prepare('SELECT learner_code,character_id,initial,evidence,perspectives,conclusion,updated_at FROM submissions ORDER BY updated_at DESC,learner_code,character_id LIMIT 50 OFFSET ?').bind(page*50).all();return answerJSON({rows:rows.results,total:count.total,page});}catch{return answerJSON({error:'Chưa đọc được bài nộp. Hãy thử lại.'},503);}
 }
 const characterId=url.searchParams.get('character');if(!characters.some(c=>c.id===characterId))return answerJSON({error:'Nhân vật không hợp lệ.'},400);
 if(request.method==='GET'){try{const row=await env.DB.prepare('SELECT initial,evidence,perspectives,conclusion,updated_at FROM submissions WHERE user_id=? AND character_id=?').bind(user,characterId).first();return answerJSON({worksheet:row||null});}catch{return answerJSON({error:'Chưa tải được bài đã nộp.'},503);}}
 if(request.method!=='POST')return answerJSON({error:'Phương thức không hợp lệ.'},405);
 if(request.headers.get('origin')!==url.origin)return answerJSON({error:'Nguồn yêu cầu không hợp lệ.'},403);
 if(!request.headers.get('content-type')?.includes('application/json'))return answerJSON({error:'Định dạng không hợp lệ.'},415);
 let data;try{data=await boundedJSON(request);}catch{return answerJSON({error:'Bài nộp không hợp lệ hoặc quá dài.'},400);}
 const keys=['initial','evidence','perspectives','conclusion'];if(keys.some(k=>typeof data?.[k]!=='string'||data[k].length>5000)||!data.conclusion.trim())return answerJSON({error:'Hãy viết kết luận. Mỗi mục tối đa 5.000 ký tự.'},400);
 try{
  if(!await allowance(env.DB,user,'submit',60))return answerJSON({error:'Đã đạt giới hạn nộp bài trong giờ này.'},429);
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(user));const code='HS-'+Array.from(new Uint8Array(hash)).slice(0,6).map(x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();
  const now=new Date().toISOString();await env.DB.prepare('INSERT INTO submissions (user_id,character_id,learner_code,initial,evidence,perspectives,conclusion,updated_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(user_id,character_id) DO UPDATE SET initial=excluded.initial,evidence=excluded.evidence,perspectives=excluded.perspectives,conclusion=excluded.conclusion,updated_at=excluded.updated_at').bind(user,characterId,code,...keys.map(k=>data[k]),now).run();
  return answerJSON({saved:true,updatedAt:now,learnerCode:code});
 }catch{return answerJSON({error:'Chưa lưu được bài. Bản nháp trên thiết bị vẫn được giữ lại.'},503);}
}
