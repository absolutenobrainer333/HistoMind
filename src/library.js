import {characters} from './characters.js';
import {seedPackage} from './library-seed.js';
import {teacherAccess,boundedJSON,allowance} from './production.js';
import {rpValidatePersona} from './roleplay.js';
const libraryJSON=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const libraryId=value=>typeof value==='string'&&/^[a-zA-Z0-9-]{1,50}$/.test(value);
function libraryText(v,max,required=true){if(typeof v!=='string'||v.length>max||(required&&!v.trim()))throw Error('Trường văn bản thiếu hoặc quá dài.');return v.trim();}
export function validatePackage(value,id){
 if(!value||value.characterId!==id||!characters.some(c=>c.id===id))throw Error('Hồ sơ không hợp lệ.');
 if(!Array.isArray(value.stages)||value.stages.length<1||value.stages.length>12||!Array.isArray(value.sources)||value.sources.length<1||value.sources.length>12)throw Error('Cần 1–12 giai đoạn và 1–12 nguồn.');
 const stageIds=new Set(),sourceIds=new Set(),passageIds=new Set();
 const stages=value.stages.map(s=>{
  if(!libraryId(s.id)||stageIds.has(s.id)||!Number.isInteger(s.cutoff)||s.cutoff<1||s.cutoff>2000||s.map!=='/assets/map-'+id+'.jpg')throw Error('Giai đoạn hoặc ảnh bản đồ không hợp lệ.');stageIds.add(s.id);
  return {id:s.id,label:libraryText(s.label,180),cutoff:s.cutoff,focus:libraryText(s.focus,2000),map:s.map,mapScope:libraryText(s.mapScope,2000)};
 });
 const sources=value.sources.map(s=>{
  if(!libraryId(s.id)||sourceIds.has(s.id))throw Error('Mã nguồn trùng hoặc không hợp lệ.');sourceIds.add(s.id);
  const url=new URL(s.url);if(url.protocol!=='https:'||url.username||url.password)throw Error('Nguồn phải là liên kết HTTPS không chứa thông tin đăng nhập.');
  if(!Array.isArray(s.passages)||s.passages.length<1||s.passages.length>20)throw Error('Mỗi nguồn cần 1–20 đoạn dẫn chứng.');
  const passages=s.passages.map(p=>{
   if(!libraryId(p.id)||passageIds.has(p.id)||!Number.isInteger(p.eventYear)||p.eventYear<1||p.eventYear>2000)throw Error('Mã đoạn hoặc niên đại không hợp lệ.');passageIds.add(p.id);
   return {id:p.id,summary:libraryText(p.summary,3000),quote:libraryText(p.quote,300,false),quoteVerified:p.quoteVerified===true,eventYear:p.eventYear,location:libraryText(p.location,1000),keywords:libraryText(p.keywords,1000,false)};
  });
  return {id:s.id,title:libraryText(s.title,300),publisher:libraryText(s.publisher,300),author:libraryText(s.author,300),publication:libraryText(s.publication,500),url:url.href,kind:libraryText(s.kind,300),limit:libraryText(s.limit,2000),reviewed:s.reviewed===true,passages};
 });
 return {characterId:id,title:libraryText(value.title,100),editorNote:libraryText(value.editorNote||'',2000,false),stages,sources,...(value.persona?{persona:rpValidatePersona(value.persona)}:{})};
}
export async function readPublished(db,id){const row=await db.prepare('SELECT published_json,published_revision,updated_at FROM content_packages WHERE character_id=?').bind(id).first();return row?.published_json?{package:JSON.parse(row.published_json),revision:row.published_revision,updatedAt:row.updated_at}:null;}
// Học liệu dùng để đối thoại: bản giáo viên đã công bố; nếu chưa có thì dùng học liệu mặc định (reviewed:false).
// Không dùng học liệu mặc định khi giáo viên đã chủ động thu hồi hồ sơ, hoặc khi đặt REQUIRE_REVIEW=1.
export async function readAvailable(db,id,env={}){
 const published=await readPublished(db,id);if(published)return {...published,reviewed:true};
 if(env.REQUIRE_REVIEW==='1')return null;
 const row=await db.prepare('SELECT action FROM content_packages WHERE character_id=?').bind(id).first();
 if(row?.action==='withdraw')return null;
 return {package:seedPackage(id),revision:0,updatedAt:null,reviewed:false};
}
export function eligibleEvidence(pkg,stageId){const stage=pkg.stages.find(s=>s.id===stageId)||(!stageId?pkg.stages.at(-1):null);if(!stage)throw Error('Giai đoạn không hợp lệ.');return {stage,evidence:pkg.sources.flatMap(s=>s.passages.filter(p=>p.eventYear<=stage.cutoff).map(p=>({...p,sourceId:s.id,sourceTitle:s.title,url:s.url,author:s.author,publication:s.publication,limit:s.limit})))};}
export function temporalConflict(question,cutoff){const q=question.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d');const years=[...q.matchAll(/\b(?:nam\s+)?(\d{4})\b|\bnam\s+(\d{1,3})\b/g)].map(m=>Number(m[1]||m[2]));return years.some(y=>y>cutoff)||/\b(internet|facebook|smartphone|dien thoai|chatgpt|tri tue nhan tao|may bay|xe tang)\b/.test(q);}
// roleplay (tùy chọn): {speaker, text, outcome, source, reason} — lời nhập vai đã qua hậu kiểm và kết quả phân loại.
export function groundedAnswer(ids,interpretation,followup,evidence,stage,revision,roleplay){
 if(!Array.isArray(ids)||ids.length>4||new Set(ids).size!==ids.length||ids.some(id=>!evidence.some(p=>p.id===id)))throw Error('Dẫn chứng ngoài phiên bản hoặc giai đoạn.');
 if(typeof interpretation!=='string'||interpretation.length>3000||typeof followup!=='string'||followup.length>1000)throw Error('Câu trả lời không hợp lệ.');
 const selected=ids.map(id=>evidence.find(p=>p.id===id));
 const rp=roleplay&&typeof roleplay.text==='string'?roleplay:null;
 return {fact:selected.length?selected.map(p=>p.summary).join('\n\n'):'Chưa có tư liệu đã duyệt cho câu hỏi này.',interpretation:selected.length?interpretation:(rp?.reason||'Cần bổ sung và duyệt tư liệu trước khi kết luận.'),simulation:rp?rp.text:'Câu hỏi mô phỏng phục vụ học tập: Em sẽ đối chiếu bằng chứng nào để tìm hiểu bối cảnh này? Không phải phát ngôn lịch sử.',...(rp?{speaker:rp.speaker,outcome:rp.outcome,roleplaySource:rp.source,...(rp.note?{roleplayNote:rp.note}:{})}:{}),followup,sourceIds:[...new Set(selected.map(p=>p.sourceId))],evidence:selected,quotes:selected.filter(p=>p.quote&&p.quoteVerified).map(p=>({text:p.quote,passageId:p.id,sourceId:p.sourceId,location:p.location,url:p.url,author:p.author,publication:p.publication})),stage:{id:stage.id,label:stage.label,cutoff:stage.cutoff},revision};
}
export async function libraryRoutes(request,env){
 const url=new URL(request.url);if(!url.pathname.startsWith('/api/library'))return null;
 const user=request.headers.get('oai-authenticated-user-id');if(!user)return libraryJSON({error:'Vui lòng đăng nhập để đọc học liệu đã duyệt.'},401);
 if(!env.DB)return libraryJSON({error:'Kho học liệu chưa sẵn sàng.'},503);
 const teacher=teacherAccess(request,env),id=url.searchParams.get('character');
 if(!characters.some(c=>c.id===id))return libraryJSON({error:'Nhân vật không hợp lệ.'},400);
 if(!['GET','POST'].includes(request.method))return libraryJSON({error:'Phương thức không hợp lệ.'},405);
 try{
  if(url.pathname==='/api/library'&&request.method==='GET'){const published=await readAvailable(env.DB,id,env);return libraryJSON({published,...(published||{}),teacher});}
  if(!teacher)return libraryJSON({error:'Chỉ giáo viên được biên tập và duyệt học liệu.'},403);
  if(url.pathname==='/api/library/review'&&request.method==='GET'){
   const row=await env.DB.prepare('SELECT * FROM content_packages WHERE character_id=?').bind(id).first();
   const history=await env.DB.prepare('SELECT id,revision,published_revision,action,review_note,created_at FROM content_history WHERE character_id=? ORDER BY id DESC LIMIT 50').bind(id).all();
   return libraryJSON({draft:row?JSON.parse(row.draft_json):seedPackage(id),revision:row?.revision||0,publishedRevision:row?.published_revision||null,history:history.results});
  }
  if(request.method!=='POST'||!['/api/library/draft','/api/library/approve','/api/library/withdraw'].includes(url.pathname))return libraryJSON({error:'Không tìm thấy chức năng.'},404);
  if(request.headers.get('origin')!==url.origin)return libraryJSON({error:'Nguồn yêu cầu không hợp lệ.'},403);
  if(!request.headers.get('content-type')?.includes('application/json'))return libraryJSON({error:'Cần dữ liệu JSON.'},415);
  let body;try{body=await boundedJSON(request,160000);}catch{return libraryJSON({error:'Dữ liệu không hợp lệ hoặc quá lớn.'},400);}
  if(!Number.isSafeInteger(body?.revision)||body.revision<0)return libraryJSON({error:'Phiên bản không hợp lệ.'},400);
  if(!await allowance(env.DB,user,'library',60))return libraryJSON({error:'Đã đạt giới hạn cập nhật trong giờ.'},429);
  const now=new Date().toISOString();let result;
  if(url.pathname==='/api/library/draft'){
   let pkg;try{pkg=validatePackage(body.package,id);}catch(e){return libraryJSON({error:e.message},400);}
   const data=JSON.stringify(pkg);
   if(body.revision===0)result=await env.DB.prepare('INSERT INTO content_packages(character_id,revision,draft_json,actor_id,action,updated_at) VALUES(?,1,?,?,?,?) ON CONFLICT(character_id) DO NOTHING').bind(id,data,user,'draft',now).run();
   else result=await env.DB.prepare("UPDATE content_packages SET draft_json=?,revision=revision+1,actor_id=?,action='draft',review_note='',updated_at=? WHERE character_id=? AND revision=?").bind(data,user,now,id,body.revision).run();
  }else{
   const row=await env.DB.prepare('SELECT * FROM content_packages WHERE character_id=?').bind(id).first();if(!row||row.revision!==body.revision)return libraryJSON({error:'Phiên bản đã thay đổi. Tải lại trước khi tiếp tục.'},409);
   let note;try{note=libraryText(body.note,2000);}catch{return libraryJSON({error:'Cần ghi nhận xét duyệt hoặc lý do thu hồi.'},400);}
   if(url.pathname==='/api/library/approve'){
    const pkg=validatePackage(JSON.parse(row.draft_json),id);
    if(body.confirm!==true||pkg.sources.some(s=>!s.reviewed||s.passages.some(p=>p.quote&&!p.quoteVerified)))return libraryJSON({error:'Cần đối chiếu tất cả nguồn, xác nhận trích dẫn và xác nhận công bố.'},400);
    result=await env.DB.prepare("UPDATE content_packages SET published_json=draft_json,published_revision=revision+1,revision=revision+1,actor_id=?,action='approve',review_note=?,updated_at=? WHERE character_id=? AND revision=?").bind(user,note,now,id,body.revision).run();
   }else result=await env.DB.prepare("UPDATE content_packages SET published_json=NULL,published_revision=NULL,revision=revision+1,actor_id=?,action='withdraw',review_note=?,updated_at=? WHERE character_id=? AND revision=?").bind(user,note,now,id,body.revision).run();
  }
  if(!result.meta?.changes)return libraryJSON({error:'Có thay đổi đồng thời. Tải lại để không ghi đè công việc của người khác.'},409);
  return libraryJSON({saved:true,revision:body.revision+1});
 }catch{return libraryJSON({error:'Chưa xử lý được kho học liệu. Thử lại sau.'},503);}
}
