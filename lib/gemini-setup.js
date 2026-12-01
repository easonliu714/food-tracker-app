// Isolated transport for deterministic tests.
function createGeminiSetupClient(fetcher,pause,random,withDeadline){
 const base="https://generativelanguage.googleapis.com/v1beta/";
 const fail=errorKey=>({ok:false,errorKey});
 function classify(status,body,phase){
  if(status===401||body?.error?.details?.some?.(d=>["API_KEY_INVALID","API_KEY_EXPIRED"].includes(d?.reason)))return "gemini_key_invalid";
  if(status===403)return "gemini_permission";
  if(status===429)return "gemini_quota";
  if([500,502,503,504].includes(status))return "gemini_busy";
  if(status===404&&phase==="model")return "gemini_model_missing";
  if(status===400)return "gemini_bad_request";
  return "gemini_request_failed";
 }
 async function request(key,path,phase,body){
  for(let attempt=0;attempt<3;attempt++){
   let response;
   try{
    response=await withDeadline(async signal=>{
     const res=await fetcher(base+path,{method:body?"POST":"GET",headers:{"x-goog-api-key":key,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),signal});
     let json;try{json=await res.json();}catch{json=null;}
     return {status:res.status,ok:res.ok,json};
    });
   }catch{return fail("gemini_network");}
   if(response.ok)return response.json&&typeof response.json==="object"?{ok:true,data:response.json}:fail("gemini_request_failed");
   if([500,502,503,504].includes(response.status)&&attempt<2){await pause(1000*2**attempt+Math.floor(random()*250));continue;}
   return fail(classify(response.status,response.json,phase));
  }
  return fail("gemini_busy");
 }
 async function validateApiKey(input){
  const key=input.trim();if(!key)return {valid:false,errorKey:"gemini_key_invalid"};
  const models=new Set(),tokens=new Set();let token="";
  for(let page=0;page<30;page++){
   const res=await request(key,"models?pageSize=100"+(token?"&pageToken="+encodeURIComponent(token):""),"key");
   if(!res.ok)return {valid:false,errorKey:res.errorKey};
   if(res.data.models!==undefined&&!Array.isArray(res.data.models))return {valid:false,errorKey:"gemini_request_failed"};
   for(const m of res.data.models||[]){
    if(typeof m?.name!=="string"||!Array.isArray(m.supportedGenerationMethods)||!m.supportedGenerationMethods.includes("generateContent"))continue;
    const id=m.name.replace(/^models\//,"");
    if(/^gemini-[a-z0-9._-]+$/i.test(id)&&!/(?:^|-)(?:tts|audio|live|image|embedding|robotics|computer-use)(?:-|$)/i.test(id))models.add(id);
   }
   const next=res.data.nextPageToken;
   if(!next)return {valid:true,models:[...models].sort((a,b)=>a.localeCompare(b))};
   if(typeof next!=="string"||tokens.has(next))return {valid:false,errorKey:"gemini_request_failed"};
   tokens.add(next);token=next;
  }
  return {valid:false,errorKey:"gemini_request_failed"};
 }
 async function testGeminiModel(input,model){
  const key=input.trim();if(!key)return fail("gemini_key_invalid");
  if(!/^gemini-[a-z0-9._-]+$/i.test(model))return fail("gemini_model_missing");
  // Synthetic 16x16 PNG; no user data is transmitted by setup.
  const res=await request(key,"models/"+encodeURIComponent(model)+":generateContent","model",{contents:[{parts:[{text:"Connection test. Reply with OK in text."},{inlineData:{mimeType:"image/png",data:"iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGP8//8/AymAiSTVoxpGNQwpDQBVbQMdPVIhQwAAAABJRU5ErkJggg=="}}]}]});
  if(!res.ok)return res;
  if(!Array.isArray(res.data.candidates)||!res.data.candidates.some(c=>Array.isArray(c?.content?.parts)&&c.content.parts.some(p=>!p?.thought&&typeof p?.text==="string"&&p.text.trim())))return fail("gemini_empty_response");
  return {ok:true};
 }
 return {validateApiKey,testGeminiModel};
}
module.exports={createGeminiSetupClient};
