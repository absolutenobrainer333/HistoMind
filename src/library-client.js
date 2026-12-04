const lc=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
const external=(label,url)=>{const a=lc('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;};
async function libraryCall(path,body){const r=await fetch(path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const v=await r.json();if(!r.ok)throw Error(v.error||'Chưa kết nối được kho học liệu.');return v;}
export function reviewedSourceCard(s){const card=lc('article',null,'source-card');card.append(lc('small',s.id+' · '+s.kind),lc('h3',s.title),lc('p',[s.author,s.publication].filter(Boolean).join(', ')),lc('p',s.limit));for(const p of s.passages){const d=lc('details');d.append(lc('summary',p.id+': sự kiện đến năm '+p.eventYear),lc('p',p.summary),lc('p','Vị trí trong nguồn: '+p.location));if(p.quote&&p.quoteVerified)d.append(lc('strong','Trích nguyên văn đã đối chiếu'),lc('blockquote',p.quote));card.append(d);}card.append(external('Mở nguồn gốc ↗',s.url));return card;}
export function appendEvidence(message,answer){
 const list=lc('div',null,'evidence-list');
 for(const p of answer.evidence||[]){const d=lc('details');d.append(lc('summary',p.id+': '+p.sourceTitle),lc('p','Tóm lược đã duyệt: '+p.summary),lc('p','Vị trí trong nguồn: '+p.location),lc('p',[p.author,p.publication].filter(Boolean).join(', ')),lc('p','Giới hạn: '+p.limit),external('Mở nguồn ↗',p.url));list.append(d);}
 message.append(list);
 for(const q of answer.quotes||[]){const box=lc('div',null,'verified-quote');box.append(lc('strong','Trích nguyên văn ('+q.passageId+')'),lc('blockquote',q.text),lc('p',[q.author,q.publication,q.location].filter(Boolean).join(', ')),external('Đối chiếu bản trích ↗',q.url));message.append(box);}
 message.append(lc('p',(answer.revision?'Học liệu phiên bản '+answer.revision:'Học liệu mặc định (chưa duyệt)')+', giai đoạn '+answer.stage.label,'answer-meta'));
}
export function initializeStudy(character,onSources){
 const slot=id=>document.getElementById(id)||document.querySelector('main');
 const banner=lc('section',null,'library-status');banner.setAttribute('aria-live','polite');slot('library-status-slot').append(banner);
 const phaseBar=lc('div',null,'phase-bar');slot('phase-slot').append(phaseBar);
 const notes=lc('div',null,'stage-notes-body');slot('stage-notes').append(notes);
 const state={package:null,phase:null,revision:null,ready:null};
 async function refresh(){state.package=null;document.getElementById('send').disabled=true;document.getElementById('source-list').replaceChildren();banner.className='library-status';banner.replaceChildren(lc('p','Đang tải tư liệu…'));
  try{const data=await libraryCall('/api/library?character='+character.id);let pkg=data.package,preview=false;
   if(!pkg&&data.teacher){pkg=(await libraryCall('/api/library/review?character='+character.id)).draft;preview=true;}
   const reviewed=Boolean(data.package)&&data.reviewed!==false;
   banner.className='library-status'+(reviewed?' is-ok':'')+(data.teacher?' is-teacher':'');
   banner.replaceChildren(lc('strong',reviewed?'Đang dùng học liệu đã duyệt, phiên bản '+data.revision:data.package?'Đang dùng học liệu mặc định, chưa được giáo viên duyệt':preview?'Bản nháp dành cho giáo viên, chưa công bố':'Hồ sơ đang chờ giáo viên duyệt'));
   if(data.package&&!reviewed)banner.append(lc('p','Em vẫn trò chuyện được. Hãy đối chiếu kỹ với nguồn gốc vì tư liệu chưa được thầy cô kiểm tra.'));
   if(!data.package)banner.append(lc('p','Khi thầy cô duyệt xong hồ sơ này, em mới trò chuyện được.'));
   if(data.teacher){const b=lc('button','Biên tập tư liệu','text-button');b.type='button';b.onclick=()=>document.querySelector('[data-view=teacher]').click();banner.append(b);}
   state.package=data.package||null;state.revision=data.revision||null;
   document.querySelector('.map-art').hidden=!pkg;phaseBar.replaceChildren();notes.replaceChildren();
   if(pkg){
    const label=lc('label','Giai đoạn'),select=lc('select');select.id='historical-phase';label.htmlFor=select.id;
    for(const stage of pkg.stages){const option=lc('option',stage.label);option.value=stage.id;select.append(option);}select.value=pkg.stages.at(-1).id;
    phaseBar.append(label,select);
    const focus=lc('p'),scope=lc('p',null,'muted');notes.append(lc('h3','Bối cảnh giai đoạn','layer-label'),focus,scope);
    const update=()=>{const stage=pkg.stages.find(s=>s.id===select.value);state.phase=stage;focus.textContent=stage.focus;scope.textContent=stage.mapScope;const img=document.querySelector('.map-art img');if(img)img.src=stage.map;
     const available=pkg.sources.map(s=>({...s,passages:s.passages.filter(p=>p.eventYear<=stage.cutoff)})).filter(s=>s.passages.length);onSources(available);document.getElementById('source-list').replaceChildren(...available.map(reviewedSourceCard));
    };select.onchange=update;update();
   }else onSources([]);
   document.getElementById('send').disabled=!state.package;
  }catch(e){banner.className='library-status';banner.replaceChildren(lc('p',e.message));phaseBar.replaceChildren();notes.replaceChildren();document.querySelector('.map-art').hidden=true;onSources([]);}
 }
 state.ready=refresh();window.addEventListener('histomind-library-change',()=>{state.ready=refresh();});
 state.ask=async(question,mode,history=[])=>{await state.ready;if(!state.package)throw Error('Hồ sơ này chưa được giáo viên duyệt nên chưa trò chuyện được.');return libraryCall(mode==='gemini'?'/api/chat':'/api/dialogue/sample',{question,characterId:character.id,stageId:state.phase.id,history:history.slice(-3)});};
 return state;
}

export async function initializeReview(characters){
 let session;try{session=await libraryCall('/api/session');}catch{return;}if(!session.teacher)return;
 const root=lc('section',null,'library-review paper');root.id='library-review';document.getElementById('teacher').prepend(root);
 const heading=lc('h2','Biên tập và duyệt học liệu'),select=lc('select');select.setAttribute('aria-label','Hồ sơ cần duyệt');for(const c of characters){const o=lc('option',c.name);o.value=c.id;select.append(o);}select.value=new URLSearchParams(location.search).get('character')||'ly-cong-uan';
 const status=lc('p');status.setAttribute('role','status');const editor=lc('div');root.append(heading,lc('p','Lưu bản nháp không thay đổi học liệu học sinh đang dùng. Chỉ nút Duyệt và công bố mới phát hành nội dung; thu hồi sẽ dừng đối thoại của hồ sơ.'),select,status,editor);
 let current=null,revision=0,locked=false;
 function field(parent,label,obj,key,max=300,multiline=false){const wrap=lc('label',label,'review-field'),input=lc(multiline?'textarea':'input');input.value=obj[key]??'';input.maxLength=max;if(multiline)input.rows=3;input.addEventListener('input',()=>{obj[key]=input.value;});wrap.append(input);parent.append(wrap);return input;}
 function check(parent,label,obj,key){const wrap=lc('label',null,'review-check'),input=lc('input');input.type='checkbox';input.checked=Boolean(obj[key]);input.onchange=()=>obj[key]=input.checked;wrap.append(input,document.createTextNode(label));parent.append(wrap);return input;}
 function button(parent,label,fn){const b=lc('button',label,'secondary');b.type='button';b.onclick=async()=>{if(locked)return;locked=true;root.querySelectorAll('button,input,textarea,select').forEach(el=>el.disabled=true);try{status.textContent='Đang xử lý…';await fn();}catch(e){status.textContent=e.message;}finally{locked=false;root.querySelectorAll('button,input,textarea,select').forEach(el=>el.disabled=false);}};parent.append(b);return b;}
 async function load(){const selected=select.value;const data=await libraryCall('/api/library/review?character='+selected);if(select.value!==selected)return;current=data.draft;revision=data.revision;render(data);status.textContent='Bản nháp '+revision+' · '+(data.publishedRevision?'Đang công bố phiên bản '+data.publishedRevision:'Chưa công bố');}
 function render(data){editor.replaceChildren();field(editor,'Tên hồ sơ',current,'title',100);field(editor,'Ghi chú biên tập',current,'editorNote',2000,true);
  const stages=lc('details');stages.append(lc('summary','Giai đoạn và hướng dẫn đọc bản đồ'));
  for(const stage of current.stages){const box=lc('fieldset');box.append(lc('legend',stage.id));field(box,'Nhãn giai đoạn',stage,'label',180);const year=field(box,'Giới hạn năm của đối thoại',stage,'cutoff',4);year.type='number';year.min='1';year.max='2000';year.oninput=()=>stage.cutoff=Number(year.value);field(box,'Hướng dẫn đọc',stage,'focus',2000,true);field(box,'Phạm vi và giới hạn bản đồ',stage,'mapScope',2000,true);stages.append(box);}editor.append(stages);
  current.persona=current.persona&&typeof current.persona==='object'?current.persona:{};current.persona.templates=current.persona.templates&&typeof current.persona.templates==='object'?current.persona.templates:{};
  const roleplay=lc('details');roleplay.append(lc('summary','Nhập vai và mẫu từ chối'),lc('p','Nhân vật xưng hô theo cấu hình dưới đây. Khi câu hỏi ngoài tư liệu, hệ thống dùng nguyên văn mẫu từ chối đã duyệt (AI không tự viết lời từ chối). Biến được dùng: {ta} {Ta} {con} {Con} {stage} {cutoff}. Để trống sẽ dùng mẫu mặc định.'));
  field(roleplay,'Nhân vật tự xưng (ví dụ: ta)',current.persona,'self',40);field(roleplay,'Gọi học sinh là (ví dụ: con)',current.persona,'student',40);
  for(const [key,label] of [['no_evidence','Mẫu từ chối · Thiếu tư liệu'],['out_of_era','Mẫu từ chối · Vượt mốc thời gian'],['off_topic','Mẫu từ chối · Ngoài phạm vi lịch sử'],['prompt_injection','Mẫu từ chối · Yêu cầu bỏ quy tắc / thoát vai'],['unsafe_content','Mẫu từ chối · Lời lẽ không phù hợp']])field(roleplay,label,current.persona.templates,key,600,true);
  editor.append(roleplay);
  for(const source of current.sources){const box=lc('details');box.append(lc('summary',source.id+' · '+source.title));field(box,'Tên tài liệu',source,'title');field(box,'Tác giả / chủ biên / dịch giả (nếu xác minh được)',source,'author');field(box,'Đơn vị xuất bản / lưu trữ',source,'publisher');field(box,'Ấn bản, năm in hoặc ngày đăng; ghi rõ nếu chưa xác minh',source,'publication',500);field(box,'Liên kết HTTPS đến nguồn',source,'url',2000);field(box,'Loại tư liệu',source,'kind');field(box,'Giới hạn của nguồn',source,'limit',2000,true);box.append(external('Mở nguồn để đối chiếu ↗',source.url));
   for(const p of source.passages){const f=lc('fieldset');f.append(lc('legend','Đoạn '+p.id));field(f,'Tóm lược dữ kiện (không dùng dấu ngoặc kép như trích nguyên văn)',p,'summary',3000,true);field(f,'Trang / hình / đoạn trong nguồn',p,'location',1000);const year=field(f,'Năm sự kiện muộn nhất mà đoạn này đề cập',p,'eventYear',4);year.type='number';year.oninput=()=>p.eventYear=Number(year.value);field(f,'Từ khóa tìm đoạn',p,'keywords',1000);field(f,'Trích nguyên văn ngắn (có thể để trống)',p,'quote',300,true);check(f,'Đã đối chiếu chính xác câu trích, bản dịch và vị trí nguồn',p,'quoteVerified');button(f,'Xóa đoạn khỏi bản nháp',async()=>{source.passages=source.passages.filter(x=>x!==p);render(data);status.textContent='Đã bỏ đoạn trong bản nháp; chưa lưu.';});box.append(f);}
   button(box,'Thêm đoạn dẫn chứng',async()=>{source.passages.push({id:source.id+'-'+crypto.randomUUID().slice(0,8),summary:'',quote:'',quoteVerified:false,eventYear:current.stages.at(-1).cutoff,location:'',keywords:''});render(data);status.textContent='Đã thêm đoạn trống; cần điền trước khi lưu.';});
   button(box,'Xóa nguồn khỏi bản nháp',async()=>{current.sources=current.sources.filter(x=>x!==source);render(data);status.textContent='Đã bỏ nguồn trong bản nháp; chưa lưu.';});check(box,'Tôi đã đối chiếu nội dung và giới hạn của nguồn này',source,'reviewed');editor.append(box);
  }
  button(editor,'Thêm nguồn tư liệu',async()=>{current.sources.push({id:'SRC-'+crypto.randomUUID().slice(0,8),title:'Nguồn mới',author:'',publisher:'',publication:'',url:'https://',kind:'Tư liệu cần đối chiếu',limit:'',reviewed:false,passages:[{id:'P-'+crypto.randomUUID().slice(0,8),summary:'',quote:'',quoteVerified:false,eventYear:current.stages.at(-1).cutoff,location:'',keywords:''}]});render(data);status.textContent='Điền thông tin nguồn mới trước khi lưu.';});
  const note={text:''};field(editor,'Nhận xét duyệt / lý do thu hồi',note,'text',2000,true);
  const consent={confirmed:false};check(editor,'Đã kiểm tra niên đại, nguồn, trích dẫn và phạm vi hình; đồng ý công bố cho học sinh',consent,'confirmed');
  const actions=lc('div',null,'review-actions');editor.append(actions);
  button(actions,'Lưu bản nháp',async()=>{const r=await libraryCall('/api/library/draft?character='+select.value,{revision,package:current});revision=r.revision;status.textContent='Đã lưu bản nháp '+revision+'. Bản công bố chưa thay đổi.';});
  button(actions,'Duyệt và công bố',async()=>{if(!consent.confirmed||!note.text.trim())throw Error('Cần nhận xét và xác nhận công bố.');if(current.sources.some(s=>!s.reviewed||s.passages.some(p=>p.quote&&!p.quoteVerified)))throw Error('Cần đối chiếu tất cả nguồn và câu trích.');const saved=await libraryCall('/api/library/draft?character='+select.value,{revision,package:current});revision=saved.revision;const approved=await libraryCall('/api/library/approve?character='+select.value,{revision,note:note.text,confirm:true});revision=approved.revision;await load();status.textContent='Đã công bố phiên bản '+revision;window.dispatchEvent(new Event('histomind-library-change'));});
  button(actions,'Thu hồi bản đang công bố',async()=>{if(!note.text.trim())throw Error('Cần ghi lý do thu hồi.');if(!confirm('Thu hồi học liệu sẽ dừng đối thoại của hồ sơ này. Tiếp tục?'))return;await libraryCall('/api/library/withdraw?character='+select.value,{revision,note:note.text});await load();window.dispatchEvent(new Event('histomind-library-change'));});
  const history=lc('details');history.append(lc('summary','Lịch sử thay đổi (50 lần gần nhất)'));for(const h of data.history){history.append(lc('p','Phiên bản '+h.revision+' · '+({draft:'Lưu nháp',approve:'Công bố',withdraw:'Thu hồi'}[h.action]||h.action)+' · '+new Date(h.created_at).toLocaleString('vi-VN')+' · '+h.review_note));}editor.append(history);
 }
 select.onchange=()=>load().catch(e=>status.textContent=e.message);await load().catch(e=>status.textContent=e.message);
}
