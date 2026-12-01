const {createGeminiSetupClient}=require('../lib/gemini-setup.js');
function assert(ok,msg){if(!ok)throw Error(msg);}
async function regressions(makeClient){
 const mk=(status,json)=>({status,ok:status>=200&&status<300,json:async()=>json});
 const model=(name,methods=["generateContent"])=>({name:"models/"+name,supportedGenerationMethods:methods});
 const make=(responses)=>{const calls=[],waits=[];const c=makeClient(async(url,opts)=>{calls.push({url,opts});if(!responses.length)throw Error("unexpected call");const next=responses.shift();if(next instanceof Error)throw next;return next;},async ms=>{waits.push(ms);},()=>0,work=>work(undefined));return {c,calls,waits};};
 const tests=[];
 let x=make([mk(200,{models:[model("gemini-a"),model("gemini-tts"),model("gemini-embed",["embedContent"])],nextPageToken:"next"}),mk(200,{models:[model("gemini-a"),model("gemini-b")]})]);
 let z=await x.c.validateApiKey(" key ");assert(z.valid&&z.models.join(",")==="gemini-a,gemini-b","list filter/pagination");assert(x.calls.every(v=>v.opts.method==="GET"&&v.opts.headers["x-goog-api-key"]==="key"&&!v.url.includes("key=")),"list auth");tests.push("list pagination/filter/header");
 x=make([mk(400,{error:{details:[{reason:"API_KEY_INVALID"}]}})]);z=await x.c.validateApiKey("x");assert(!z.valid&&z.errorKey==="gemini_key_invalid"&&x.calls.length===1,"invalid key");tests.push("invalid key");
 x=make([mk(200,{models:[]})]);z=await x.c.validateApiKey("x");assert(z.valid&&z.models.length===0,"empty list");tests.push("empty list");
 x=make([mk(503,{}),mk(503,{}),mk(200,{candidates:[{content:{parts:[{text:"OK"}]}}]})]);z=await x.c.testGeminiModel("x","gemini-b");assert(z.ok&&x.calls.every(v=>v.url.endsWith("gemini-b:generateContent"))&&x.waits.join(",")==="1000,2000","exact model/backoff");assert(JSON.parse(x.calls[0].opts.body).contents[0].parts[1].inlineData.mimeType==="image/png","synthetic image");tests.push("exact model/image/backoff");
 x=make([mk(503,{}),mk(503,{}),mk(503,{})]);z=await x.c.testGeminiModel("x","gemini-b");assert(!z.ok&&z.errorKey==="gemini_busy"&&x.calls.length===3,"bounded overload");tests.push("persistent 503");
 for(const [status,key] of [[403,"gemini_permission"],[404,"gemini_model_missing"],[429,"gemini_quota"]]){x=make([mk(status,{})]);z=await x.c.testGeminiModel("x","gemini-b");assert(!z.ok&&z.errorKey===key&&x.calls.length===1,"status "+status);tests.push("HTTP "+status);}
 x=make([mk(200,{candidates:[{content:{parts:[{text:"thinking",thought:true}]}}]})]);z=await x.c.testGeminiModel("x","gemini-b");assert(!z.ok&&z.errorKey==="gemini_empty_response","empty response");tests.push("empty response");
 x=make([new Error("fake secret")]);z=await x.c.validateApiKey("x");assert(!z.valid&&z.errorKey==="gemini_network"&&!JSON.stringify(z).includes("secret"),"redaction");tests.push("network error redacted");
 return tests;
}
regressions(createGeminiSetupClient).then(t=>console.log("PASS "+t.join(" | "))).catch(e=>{console.error(e.message);process.exitCode=1;});
