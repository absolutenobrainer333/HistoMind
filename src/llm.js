// Lớp gọi AI dùng chung: trả về JSON theo schema. Hiện dùng Gemini; đổi nhà cung cấp chỉ cần sửa tệp này.
export async function llmJSON(env,{model,system,user,schema,timeoutMs=45000,temperature=0.2,maxOutputTokens=6000}){
 if(!env.GEMINI_API_KEY)throw Object.assign(Error('Chưa cấu hình AI.'),{code:'no_ai'});
 if(typeof model!=='string'||!/^[a-zA-Z0-9.-]+$/.test(model))throw Object.assign(Error('Tên model không hợp lệ.'),{code:'bad_model'});
 const level=env.GEMINI_THINKING_LEVEL;
 const thinking=level==='default'?{}:{thinkingConfig:{thinkingLevel:/^(low|medium|high|minimal)$/.test(level||'')?level:'low'}};
 let response;
 try{response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':env.GEMINI_API_KEY},body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[{text:user}]}],generationConfig:{temperature,maxOutputTokens,responseMimeType:'application/json',responseSchema:schema,...thinking}}),signal:AbortSignal.timeout(timeoutMs)});}
 catch(error){throw Object.assign(Error(error?.name==='TimeoutError'?'AI phản hồi quá lâu.':'Không kết nối được dịch vụ AI.'),{code:error?.name==='TimeoutError'?'timeout':'network'});}
 if(!response.ok)throw Object.assign(Error('Dịch vụ AI báo lỗi '+response.status+'.'),{code:'http',status:response.status});
 const result=await response.json();
 const text=result.candidates?.[0]?.content?.parts?.filter(p=>!p.thought).map(p=>p.text||'').join('');
 try{return JSON.parse(text);}catch{throw Object.assign(Error('AI trả về dữ liệu không đọc được.'),{code:'parse'});}
}
