import {characters} from './characters.js';
import {teacherAccess,boundedJSON,allowance} from './production.js';
import {readPublished} from './library.js';
import {quizValidate,quizAttachSources,quizPublic,quizGrade,quizReview} from './quiz.js';
const classJSON=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const writingKeys=['initial','evidence','perspectives','conclusion'];
const validText=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max;
async function pupilCode(user){const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(user));return 'HS-'+Array.from(new Uint8Array(digest)).slice(0,6).map(x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();}
function publicWork(w){if(!w)return null;const {user_id,...safe}=w;return {...safe,scores:w.scores?JSON.parse(w.scores):null};}
export async function classroomRoutes(request,env){
 const url=new URL(request.url),path=url.pathname;
 if(!/^\/api\/(classes|assignments|works|attempts)(\/|$)/.test(path))return null;
 const user=request.headers.get('oai-authenticated-user-id'),isTeacher=teacherAccess(request,env);
 if(!user)return classJSON({error:'Vui lòng đăng nhập để sử dụng lớp học.'},401);
 if(!env.DB)return classJSON({error:'Kho dữ liệu lớp học chưa sẵn sàng.'},503);
 if(!['GET','POST'].includes(request.method))return classJSON({error:'Phương thức không hợp lệ.'},405);
 let data=null;
 if(request.method==='POST'){
  if(request.headers.get('origin')!==url.origin)return classJSON({error:'Nguồn yêu cầu không hợp lệ.'},403);
  if(!request.headers.get('content-type')?.includes('application/json'))return classJSON({error:'Định dạng không hợp lệ.'},415);
  try{data=await boundedJSON(request,90000);}catch{return classJSON({error:'Dữ liệu không hợp lệ hoặc quá dài.'},400);}
  if(!data||typeof data!=='object'||Array.isArray(data))return classJSON({error:'Dữ liệu không hợp lệ.'},400);
 }
 const db=env.DB,now=new Date().toISOString();
 const first=(sql,...args)=>db.prepare(sql).bind(...args).first();
 const all=async(sql,...args)=>(await db.prepare(sql).bind(...args).all()).results;
 const run=(sql,...args)=>db.prepare(sql).bind(...args).run();
 const classAccess=async id=>{
  if(typeof id!=='string'||!id)return null;
  const c=await first('SELECT * FROM classrooms WHERE id=?',id);if(!c)return null;
  const owner=isTeacher&&c.owner_id===user;
  const member=await first('SELECT learner_code FROM class_members WHERE class_id=? AND user_id=?',id,user);
  return owner||member?{...c,owner,member:Boolean(member)}:null;
 };
 try{
  if(request.method==='POST'&&!await allowance(db,user,'classroom',90))return classJSON({error:'Quá nhiều thao tác. Vui lòng thử lại sau.'},429);
  if(path==='/api/classes'){
   if(request.method==='GET'){
    const rows=await all('SELECT c.id,c.name,c.archived,c.created_at,c.owner_id, (SELECT COUNT(*) FROM class_members m WHERE m.class_id=c.id) AS member_count FROM classrooms c WHERE (c.owner_id=? AND ?=1) OR EXISTS (SELECT 1 FROM class_members m WHERE m.class_id=c.id AND m.user_id=?) ORDER BY c.created_at DESC',user,isTeacher?1:0,user);
    return classJSON({classes:rows.map(({owner_id,...c})=>({...c,owner:isTeacher&&owner_id===user}))});
   }
   if(!isTeacher)return classJSON({error:'Chỉ giáo viên được tạo lớp.'},403);
   if(!validText(data.name,1,100))return classJSON({error:'Tên lớp cần từ 1 đến 100 ký tự.'},400);
   const id=crypto.randomUUID(),code=crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();
   await run('INSERT INTO classrooms (id,owner_id,name,join_code,created_at) VALUES (?,?,?,?,?)',id,user,data.name.trim(),code,now);
   return classJSON({id,name:data.name.trim(),joinCode:code},201);
  }
  if(path==='/api/classes/join'&&request.method==='POST'){
   if(typeof data.code!=='string'||!/^[A-F0-9]{12}$/.test(data.code.trim().toUpperCase()))return classJSON({error:'Mã lớp gồm 12 ký tự. Hãy kiểm tra lại.'},400);
   const c=await first('SELECT * FROM classrooms WHERE join_code=? AND archived=0',data.code.trim().toUpperCase());if(!c)return classJSON({error:'Mã lớp không hợp lệ hoặc lớp đã đóng.'},404);
   await run('INSERT INTO class_members (class_id,user_id,learner_code,joined_at) VALUES (?,?,?,?) ON CONFLICT(class_id,user_id) DO NOTHING',c.id,user,await pupilCode(user),now);
   return classJSON({id:c.id,name:c.name});
  }
  const cm=path.match(/^\/api\/classes\/([^/]+)(?:\/(archive))?$/);
  if(cm){const c=await classAccess(cm[1]);if(!c)return classJSON({error:'Không tìm thấy lớp hoặc bạn chưa được tham gia.'},404);
   if(cm[2]==='archive'&&request.method==='POST'){
    if(!c.owner)return classJSON({error:'Chỉ giáo viên phụ trách được đóng hoặc mở lớp.'},403);
    if(typeof data.archived!=='boolean')return classJSON({error:'Trạng thái không hợp lệ.'},400);
    await run('UPDATE classrooms SET archived=? WHERE id=?',data.archived?1:0,c.id);return classJSON({saved:true});
   }
   if(request.method!=='GET'||cm[2])return classJSON({error:'Phương thức không hợp lệ.'},405);
   const tasks=await all("SELECT a.*, (SELECT COUNT(*) FROM assignment_works w WHERE w.assignment_id=a.id) AS submitted_count, (SELECT COUNT(*) FROM assignment_works w WHERE w.assignment_id=a.id AND w.graded_at IS NOT NULL) AS graded_count, (SELECT COUNT(*) FROM quiz_attempts q WHERE q.assignment_id=a.id AND q.status='submitted') AS quiz_count FROM assignments a WHERE a.class_id=? ORDER BY a.created_at DESC",c.id);
   const mine=await all('SELECT assignment_id,scores,graded_at,submitted_at FROM assignment_works WHERE user_id=? AND assignment_id IN (SELECT id FROM assignments WHERE class_id=?)',user,c.id);
   const myQuiz=await all('SELECT assignment_id,score,total,status FROM quiz_attempts WHERE user_id=? AND assignment_id IN (SELECT id FROM assignments WHERE class_id=?)',user,c.id);
   const members=c.owner?await all('SELECT learner_code,joined_at FROM class_members WHERE class_id=? ORDER BY joined_at',c.id):undefined;
   return classJSON({class:{id:c.id,name:c.name,archived:c.archived,owner:c.owner,member:c.member,...(c.owner?{joinCode:c.join_code}:{} )},members,assignments:tasks.map(({quiz_json,quiz_count,...a})=>{
    if(quiz_json){const quiz=JSON.parse(quiz_json),own=myQuiz.find(q=>q.assignment_id===a.id);
     return {...a,hasQuiz:true,questionCount:quiz.questions.length,...(c.owner?{submitted_count:quiz_count,graded_count:quiz_count}:{submitted_count:undefined,graded_count:undefined}),myStatus:own?(own.status==='submitted'?'quiz_done':'quiz_reopened'):'empty',myScore:own?.status==='submitted'?own.score:null,myTotal:own?.status==='submitted'?own.total:null};}
    const own=mine.find(w=>w.assignment_id===a.id);return {...a,hasQuiz:false,...(!c.owner?{submitted_count:undefined,graded_count:undefined}:{}),myStatus:own?(own.graded_at?'graded':'submitted'):'empty',myScore:own?.scores?JSON.parse(own.scores).reduce((s,v)=>s+v,0):null};})});
  }
  if(path==='/api/assignments'&&request.method==='POST'){
   const c=await classAccess(data.classId);if(!c?.owner)return classJSON({error:'Chỉ giáo viên phụ trách được giao nhiệm vụ.'},403);
   if(c.archived)return classJSON({error:'Hãy mở lại lớp trước khi giao nhiệm vụ.'},409);
   if(!validText(data.title,1,160)||!validText(data.instructions,1,5000)||!characters.some(x=>x.id===data.characterId))return classJSON({error:'Kiểm tra tiêu đề, yêu cầu và nhân vật.'},400);
   let due=null;if(data.dueAt!==null&&data.dueAt!==undefined&&data.dueAt!==''){const t=typeof data.dueAt==='string'?Date.parse(data.dueAt):NaN;if(!Number.isFinite(t)||t<=Date.now())return classJSON({error:'Hạn nộp phải là thời điểm trong tương lai.'},400);due=new Date(t).toISOString();}
   let quizJson=null;
   if(data.quiz!==undefined&&data.quiz!==null){let quiz;try{quiz=quizValidate(data.quiz);}catch(e){return classJSON({error:e.message},400);}const published=await readPublished(db,data.characterId);quizJson=JSON.stringify(quizAttachSources(quiz,published?.package));}
   const id=crypto.randomUUID();await run('INSERT INTO assignments (id,class_id,title,instructions,character_id,due_at,created_at,quiz_json) VALUES (?,?,?,?,?,?,?,?)',id,c.id,data.title.trim(),data.instructions.trim(),data.characterId,due,now,quizJson);
   return classJSON({id},201);
  }
  const am=path.match(/^\/api\/assignments\/([^/]+)(?:\/(submit|works|quiz|attempts))?$/);
  if(am){const row=await first('SELECT * FROM assignments WHERE id=?',am[1]);const c=row?await classAccess(row.class_id):null;if(!row||!c)return classJSON({error:'Không tìm thấy nhiệm vụ hoặc bạn chưa tham gia lớp.'},404);
   const {quiz_json,...a}=row,quiz=quiz_json?JSON.parse(quiz_json):null;
   if(!am[2]&&request.method==='GET'){
    const own=await first('SELECT * FROM assignment_works WHERE assignment_id=? AND user_id=?',a.id,user);
    const attempt=quiz?await first('SELECT id,answers_json,score,total,late,status,revision,submitted_at FROM quiz_attempts WHERE assignment_id=? AND user_id=?',a.id,user):null;
    const done=attempt?.status==='submitted';
    const quizView=!quiz?null:c.owner?{...quizReview(quiz,null),full:true}:done?quizReview(quiz,JSON.parse(attempt.answers_json)):quizPublic(quiz);
    return classJSON({assignment:a,className:c.name,owner:c.owner,member:c.member,archived:Boolean(c.archived),work:publicWork(own),quiz:quizView,attempt:attempt?{score:attempt.score,total:attempt.total,late:Boolean(attempt.late),status:attempt.status,submitted_at:attempt.submitted_at}:null});
   }
   if(am[2]==='quiz'&&request.method==='POST'){
    if(!quiz)return classJSON({error:'Nhiệm vụ này không có quiz.'},404);
    if(!c.member)return classJSON({error:'Hãy tham gia lớp trước khi làm quiz.'},403);
    if(c.archived)return classJSON({error:'Lớp đã đóng, không nhận thêm bài.'},409);
    let graded;try{graded=quizGrade(quiz,data.answers);}catch(e){return classJSON({error:e.message},400);}
    const late=a.due_at&&now>a.due_at?1:0,code=await pupilCode(user);
    const result=await run("INSERT INTO quiz_attempts (id,assignment_id,user_id,learner_code,answers_json,score,total,late,status,submitted_at) VALUES (?,?,?,?,?,?,?,?,'submitted',?) ON CONFLICT(assignment_id,user_id) DO UPDATE SET answers_json=excluded.answers_json,score=excluded.score,total=excluded.total,late=excluded.late,status='submitted',submitted_at=excluded.submitted_at,revision=quiz_attempts.revision+1 WHERE quiz_attempts.status='reopened'",crypto.randomUUID(),a.id,user,code,JSON.stringify(data.answers),graded.score,graded.total,late,now);
    if(!result.meta?.changes)return classJSON({error:'Em đã nộp quiz này. Giáo viên cần cho làm lại thì em mới nộp lần nữa.'},409);
    return classJSON({saved:true,score:graded.score,total:graded.total,late:Boolean(late),learnerCode:code,submittedAt:now,review:quizReview(quiz,data.answers)});
   }
   if(am[2]==='attempts'&&request.method==='GET'){
    if(!c.owner)return classJSON({error:'Chỉ giáo viên phụ trách được xem kết quả của lớp.'},403);
    const page=Number(url.searchParams.get('page')||0);if(!Number.isSafeInteger(page)||page<0||page>10000)return classJSON({error:'Trang không hợp lệ.'},400);
    const rows=await all('SELECT id,learner_code,answers_json,score,total,late,status,revision,submitted_at FROM quiz_attempts WHERE assignment_id=? ORDER BY learner_code LIMIT 50 OFFSET ?',a.id,page*50);
    const count=await first('SELECT COUNT(*) AS total FROM quiz_attempts WHERE assignment_id=?',a.id);
    return classJSON({quiz,attempts:rows.map(({answers_json,late,...r})=>({...r,late:Boolean(late),answers:JSON.parse(answers_json)})),total:count.total,page});
   }
   if(am[2]==='works'&&request.method==='GET'){
    if(!c.owner)return classJSON({error:'Chỉ giáo viên phụ trách được xem bài của lớp.'},403);
    const page=Number(url.searchParams.get('page')||0);if(!Number.isSafeInteger(page)||page<0||page>10000)return classJSON({error:'Trang không hợp lệ.'},400);
    const rows=await all('SELECT * FROM assignment_works WHERE assignment_id=? ORDER BY learner_code LIMIT 50 OFFSET ?',a.id,page*50);
    const count=await first('SELECT COUNT(*) AS total FROM assignment_works WHERE assignment_id=?',a.id);
    return classJSON({assignment:a,works:rows.map(publicWork),total:count.total,page});
   }
   if(am[2]==='submit'&&request.method==='POST'){
    if(quiz)return classJSON({error:'Nhiệm vụ này làm bằng quiz, không nhận bài tự luận.'},409);
    if(!c.member)return classJSON({error:'Hãy tham gia lớp trước khi nộp bài. Giáo viên có thể dùng mã lớp để tự nghiệm thu.'},403);
    if(c.archived)return classJSON({error:'Lớp đã đóng, không nhận thêm bài.'},409);
    if(writingKeys.some(k=>!validText(data[k],0,5000))||!data.conclusion.trim())return classJSON({error:'Hãy viết kết luận; mỗi mục tối đa 5.000 ký tự.'},400);
    const code=await pupilCode(user);
    const result=await run('INSERT INTO assignment_works (id,assignment_id,user_id,learner_code,initial,evidence,perspectives,conclusion,submitted_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(assignment_id,user_id) DO UPDATE SET initial=excluded.initial,evidence=excluded.evidence,perspectives=excluded.perspectives,conclusion=excluded.conclusion,submitted_at=excluded.submitted_at,revision=assignment_works.revision+1 WHERE assignment_works.graded_at IS NULL',crypto.randomUUID(),a.id,user,code,...writingKeys.map(k=>data[k]),now);
    if(!result.meta?.changes)return classJSON({error:'Bài đã được chấm. Giáo viên cần mở lại bài trước khi em sửa và nộp lại.'},409);
    return classJSON({saved:true,learnerCode:code,updatedAt:now,late:Boolean(a.due_at&&now>a.due_at)});
   }
   return classJSON({error:'Phương thức không hợp lệ.'},405);
  }
  const qm=path.match(/^\/api\/attempts\/([^/]+)\/reopen$/);
  if(qm&&request.method==='POST'){
   const q=await first('SELECT q.id,q.revision,a.class_id FROM quiz_attempts q JOIN assignments a ON a.id=q.assignment_id WHERE q.id=?',qm[1]);const c=q?await classAccess(q.class_id):null;
   if(!c?.owner)return classJSON({error:'Bạn không có quyền cho làm lại bài này.'},403);
   if(!Number.isSafeInteger(data.revision)||data.revision<1)return classJSON({error:'Phiên bản bài không hợp lệ.'},400);
   const result=await run("UPDATE quiz_attempts SET status='reopened',revision=revision+1 WHERE id=? AND revision=? AND status='submitted'",q.id,data.revision);
   if(!result.meta?.changes)return classJSON({error:'Bài đã thay đổi. Hãy tải lại danh sách.'},409);
   return classJSON({saved:true});
  }
  const wm=path.match(/^\/api\/works\/([^/]+)\/(grade|reopen)$/);
  if(wm&&request.method==='POST'){
   const w=await first('SELECT w.*,a.class_id FROM assignment_works w JOIN assignments a ON a.id=w.assignment_id WHERE w.id=?',wm[1]);const c=w?await classAccess(w.class_id):null;
   if(!c?.owner)return classJSON({error:'Bạn không có quyền chấm bài này.'},403);
   if(!Number.isSafeInteger(data.revision)||data.revision<1)return classJSON({error:'Phiên bản bài không hợp lệ.'},400);
   let scores=null,feedback=null,graded=null;
   if(wm[2]==='grade'){
    if(!Array.isArray(data.scores)||data.scores.length!==5||data.scores.some(s=>!Number.isInteger(s)||s<0||s>4)||!validText(data.feedback,0,5000))return classJSON({error:'Nhập đủ 5 điểm nguyên từ 0 đến 4; nhận xét tối đa 5.000 ký tự.'},400);
    scores=JSON.stringify(data.scores);feedback=data.feedback;graded=now;
   }
   const result=await run('UPDATE assignment_works SET scores=?,feedback=?,graded_at=?,revision=revision+1 WHERE id=? AND revision=?',scores,feedback,graded,w.id,data.revision);
   if(!result.meta?.changes)return classJSON({error:'Bài đã thay đổi. Hãy tải lại trước khi chấm hoặc mở lại.'},409);
   return classJSON({saved:true});
  }
  return classJSON({error:'Không tìm thấy chức năng.'},404);
 }catch{return classJSON({error:'Chưa thực hiện được thao tác lớp học. Vui lòng thử lại.'},503);}
}
