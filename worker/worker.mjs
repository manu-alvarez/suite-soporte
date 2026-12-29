/** N1: bounded synthetic recommendation only. No user text or executable operations. */
const ALLOWED_ORIGINS=new Set(['https://manuelalvarez.dev','https://msbross.me']);
export const MODELS=Object.freeze(['nvidia/nemotron-3.5-super-vl:free','google/gemma-4-31b-it:free']);
const API='https://openrouter.ai/api/v1';
export const CF_MODEL='@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const CF_TOKENS=32;
const cases=Object.freeze({
 vpn:['VPN no conecta, Internet funciona y reiniciar no solucionó el fallo.',{ERROR:'Pide el código exacto del error de la VPN.',ALCANCE:'Comprueba si se reproduce en otros puestos de la misma sede.'}],
 mail:['Outlook no sincroniza pero el correo web sí funciona.',{HORA:'Confirma desde qué hora no sincroniza Outlook.',ALCANCE:'Comprueba si afecta a más buzones de prueba.'}],
 printer:['Impresora de red con trabajos pendientes; no se sabe si afecta a más equipos.',{ALCANCE:'Comprueba si otro puesto de prueba puede imprimir.',COLA:'Revisa si hay trabajos bloqueados en la cola de impresión.'}]
});
const validId=id=>Object.hasOwn(cases,id);
const REASONS=new Set(['rules-only','not-configured','guard-locked','busy','quota-or-cooldown','budget-not-verified','free-model-unavailable','unverified-model-or-usage','provider-or-storage-unavailable','cf-model-mismatch','cf-tool-calls','cf-schema-invalid','cf-usage-invalid']);
const zero=x=>(typeof x==='number'||(typeof x==='string'&&x.trim()!==''))&&Number(x)===0;
const validKey=x=>typeof x==='string'&&/^sk-or-[A-Za-z0-9_-]{20,}$/.test(x);
const orEnabled=env=>env.N1_FREE_KEY_VERIFIED==='1'&&validKey(env.OPENROUTER_API_KEY);
const cfEnabled=env=>env.N1_WORKERS_AI_VERIFIED==='1'&&typeof env.AI?.run==='function';
const enabled=env=>!!env.N1_BUDGET&&(orEnabled(env)||cfEnabled(env));
const provider=env=>cfEnabled(env)?'cloudflare-ai':orEnabled(env)?'openrouter-free':null;
const validSuggestion=(id,proposal)=>Object.values(cases[id][1]).includes(proposal?.suggestion);
const validResult=(id,result,source)=>validSuggestion(id,result)&&result?.source===source&&(
  (source==='cloudflare-ai'&&result.model===CF_MODEL)||
  (source==='openrouter-free'&&MODELS.includes(result.model)&&result.cost===0)
);
const accountingStatus=x=>['tokens-reported','not-reported','partial'].includes(x)?x:'not-reported';
const publicResult=(result,cached)=>({source:result.source,model:result.model,suggestion:result.suggestion,cached,
 ...(result.source==='openrouter-free'?{cost:0}:{quota:'cloudflare-workers-free',accounting:accountingStatus(result.accounting)})});
async function runWorkersAI(ai,id){
 const [facts,checks]=cases[id],choices=Object.keys(checks);
 const data=await ai.run(CF_MODEL,{
   messages:[{role:'system',content:'Selecciona una comprobación para este ejemplo ficticio. Devuelve solo JSON con la propiedad code y uno de los valores permitidos.'},
     {role:'user',content:facts+' Opciones: '+JSON.stringify(checks)}],
   max_tokens:CF_TOKENS,temperature:0,stream:false,
   response_format:{type:'json_schema',json_schema:{type:'object',properties:{code:{type:'string',enum:choices}},required:['code'],additionalProperties:false}}
 });
 const raw=data?.response;
 // Binding autenticado, modelo fijo, sin cap monetario inventado. JSON Mode no garantiza usage.
 // Native Workers AI JSON Mode returned this exact Llama 3.3 70B JSON alias in the live test on 24 Dec 2026. Other identifiers remain rejected.
 if(data?.model!=null&&data.model!==CF_MODEL&&data.model!=='@cf/meta/llama-3.3-70b-json')return {reason:'cf-model-mismatch'};
 if(data?.tool_calls!=null&&(!Array.isArray(data.tool_calls)||data.tool_calls.length>0))return {reason:'cf-tool-calls'};
 let obj;try{obj=typeof raw==='string'&&raw.length<=96?JSON.parse(raw):raw}catch{return {reason:'cf-schema-invalid'}}
 if(!obj||typeof obj!=='object'||Array.isArray(obj)||Object.keys(obj).length!==1||
    typeof obj.code!=='string'||!Object.hasOwn(checks,obj.code))return {reason:'cf-schema-invalid'};
 const usage=data?.usage;
 let accounting='not-reported';
 if(usage!=null){
   if(typeof usage!=='object'||Array.isArray(usage))return {reason:'cf-usage-invalid'};
   const prompt=usage.prompt_tokens,completion=usage.completion_tokens,total=usage.total_tokens;
   const validCount=(v,max)=>v==null||(Number.isInteger(v)&&v>0&&v<=max);
   if(!validCount(prompt,512)||!validCount(completion,CF_TOKENS)||!validCount(total,512+CF_TOKENS)||
      (total!=null&&((prompt!=null&&completion!=null&&total!==prompt+completion)||
       (prompt!=null&&total<=prompt)||(completion!=null&&total<=completion))))return {reason:'cf-usage-invalid'};
   accounting=prompt!=null&&completion!=null?'tokens-reported':
      (prompt!=null||completion!=null||total!=null?'partial':'not-reported');
 }
 return {source:'cloudflare-ai',model:CF_MODEL,suggestion:checks[obj.code],accounting};
}
const fallback=(id,reason='rules-only')=>({source:'rules',suggestion:Object.values(cases[id][1])[0],providerStatus:reason});
const respond=(body,status=200,corsOrigin=null)=>Response.json(body,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff',...(corsOrigin?{'access-control-allow-origin':corsOrigin,'vary':'Origin'}: {})}});
async function readJson(response,max){
 if(!response.ok||!response.body)throw Error('response-invalid');
 const reader=response.body.getReader(),dec=new TextDecoder();let size=0,text='';
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw Error('response-too-large')}text+=dec.decode(value,{stream:true})}return JSON.parse(text+dec.decode())}
 finally{reader.releaseLock()}
}
function catalogModel(data){
 if(!Array.isArray(data?.data))return null;
 return MODELS.find(id=>data.data.some(m=>{
   if(m?.id!==id||!id.endsWith(':free')||!m?.pricing)return false;
   const p=m.pricing;
   return zero(p.prompt)&&zero(p.completion)&&Object.values(p).every(zero)&&
     Array.isArray(m.architecture?.input_modalities)&&m.architecture.input_modalities.includes('text')&&
     Array.isArray(m.architecture?.output_modalities)&&m.architecture.output_modalities.includes('text');
 }))??null;
}
function noCost(usage){
 if(!usage||!zero(usage.cost)||usage.is_byok===true)return false;
 // Costs must not hide an unexpected provider charge or router-run tool cost.
 if(usage.cost_details&&Object.entries(usage.cost_details).some(([k,v])=>/cost/i.test(k)&&v!=null&&!zero(v)))return false;
 return Number.isInteger(usage.prompt_tokens)&&usage.prompt_tokens>=0&&usage.prompt_tokens<=512&&
   Number.isInteger(usage.completion_tokens)&&usage.completion_tokens>=0&&usage.completion_tokens<=128;
}
function vetted(data,id,model){
 const content=data?.choices?.[0]?.message?.content;
 return validId(id)&&MODELS.includes(model)&&model.endsWith(':free')&&data?.model===model&&
   data?.is_byok!==true&&noCost(data?.usage)&&data?.choices?.length===1&&
   data.choices[0].finish_reason==='stop'&&typeof content==='string'&&content.length<=48&&
   Object.hasOwn(cases[id][1],content.trim())?cases[id][1][content.trim()]:null;
}
export class N1Budget {
 constructor(state,env,{fetcher=fetch,now=Date.now}={}){
   this.storage=state.storage;this.sql=state.storage.sql;this.env=env;this.fetcher=fetcher;this.now=now;this.busy=false;this.catalog=null;
   this.sql.exec('CREATE TABLE IF NOT EXISTS n1_budget (id INTEGER PRIMARY KEY CHECK(id=1),day TEXT NOT NULL,used INTEGER NOT NULL,last INTEGER NOT NULL)');
   this.sql.exec('CREATE TABLE IF NOT EXISTS n1_guard (id INTEGER PRIMARY KEY CHECK(id=1),blocked INTEGER NOT NULL CHECK(blocked=1))');
 }
 claim(){
   const stamp=this.now(),day=new Date(stamp).toISOString().slice(0,10);
   return this.sql.exec(`INSERT INTO n1_budget VALUES(1,?,1,?)
      ON CONFLICT(id) DO UPDATE SET day=excluded.day,used=CASE WHEN n1_budget.day=excluded.day THEN n1_budget.used+1 ELSE 1 END,last=excluded.last
      WHERE (n1_budget.day<>excluded.day OR n1_budget.used<12) AND n1_budget.last<=excluded.last-60000
      RETURNING used`,day,stamp).toArray().length===1;
 }
 blocked(){return this.sql.exec('SELECT id FROM n1_guard WHERE id=1').toArray().length===1}
 block(){this.sql.exec('INSERT OR IGNORE INTO n1_guard VALUES(1,1)')}
 async selectedModel(){
   if(this.catalog?.until>this.now())return this.catalog.model;
   const res=await this.fetcher(API+'/models',{redirect:'error',signal:AbortSignal.timeout(2500)});
   const model=catalogModel(await readJson(res,2_000_000));
   this.catalog={model,until:this.now()+300000};
   return model;
 }
 async verifiedKey(key){
   const res=await this.fetcher(API+'/key',{headers:{authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(2000)});
   const data=(await readJson(res,32768)).data;
   // A manually verified dedicated key is not enough: require the actual zero budget.
   // If the provider refuses zero-budget free requests, rules remain the only path.
   return !!data&&data.limit===0&&data.limit_remaining===0&&zero(data.usage)&&data.is_management_key!==true;
 }
 async fetch(request){
   const url=new URL(request.url),id=url.pathname.slice(1);
   if(request.method!=='GET'||url.search||!validId(id))return respond({error:'known-demo-case-required'},400);
   const env=this.env,key=env.OPENROUTER_API_KEY;
   const chosen=provider(env);
   if(!chosen)return respond(fallback(id,'not-configured'));
   try{
     if(this.blocked())return respond(fallback(id,'guard-locked'));
     const cacheKey='n1-v2-'+id,cached=await this.storage.get(cacheKey);
     if(cached?.until>this.now()&&validResult(id,cached,chosen))return respond(publicResult(cached,true));
     if(this.busy)return respond(fallback(id,'busy'));
     this.busy=true;
     try{
       if(!this.claim())return respond(fallback(id,'quota-or-cooldown'));
       // Selección única por configuración; una reserva no puede disparar dos inferencias ni activar un proveedor alternativo.
       if(chosen==='cloudflare-ai'){
         const result=await runWorkersAI(env.AI,id);
         if(!validResult(id,result,chosen))return respond(fallback(id,REASONS.has(result?.reason)?result.reason:'cf-schema-invalid'));
         await this.storage.put(cacheKey,{...result,until:this.now()+900000});
         return respond(publicResult(result,false));
       }
       if(!await this.verifiedKey(key))return respond(fallback(id,'budget-not-verified'));
       const model=await this.selectedModel();
       if(!model)return respond(fallback(id,'free-model-unavailable'));
       const [facts,checks]=cases[id],choices=Object.keys(checks);
       const result=await this.fetcher(API+'/chat/completions',{
         method:'POST',redirect:'error',signal:AbortSignal.timeout(4000),
         headers:{authorization:'Bearer '+key,'content-type':'application/json'},
         body:JSON.stringify({model,provider:{allow_fallbacks:false,require_parameters:true,max_price:{prompt:0,completion:0,request:0}},messages:[
           {role:'system',content:'Selecciona una comprobación para este ejemplo ficticio. Devuelve únicamente uno de estos códigos, sin explicación: '+choices.join(', ')},
           {role:'user',content:facts+' Opciones: '+JSON.stringify(checks)}
         ],max_completion_tokens:128,reasoning:{effort:'none',exclude:true},temperature:0})
       });
       const data=await readJson(result,32768);
       // Unexpected/non-zero cost is a persistent circuit breaker, not a transient warning.
       if(!data?.usage||!zero(data.usage.cost)||data.usage.is_byok===true||data.is_byok===true||
         (data.usage.cost_details&&Object.entries(data.usage.cost_details).some(([k,v])=>/cost/i.test(k)&&v!=null&&!zero(v)))){
         this.block();return respond(fallback(id,'guard-locked'));
       }
       const suggestion=vetted(data,id,model);
       if(!suggestion)return respond(fallback(id,'unverified-model-or-usage'));
       await this.storage.put(cacheKey,{until:this.now()+900000,source:'openrouter-free',model,suggestion,cost:0});
       return respond({source:'openrouter-free',model,suggestion,cached:false,cost:0});
     }finally{this.busy=false}
   }catch{return respond(fallback(id,'provider-or-storage-unavailable'))}
 }
}
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(request.method!=='GET')return respond({error:'method'},405);
 if(url.pathname==='/health')return respond({status:'ok',configured:enabled(env),mode:enabled(env)?'gated':'rules-only',inferenceVerified:false});
 if(url.pathname!=='/v1/suggest')return respond({error:'not-found'},404);
 const origin=request.headers.get('origin');
 if(!ALLOWED_ORIGINS.has(origin))return respond({error:'origin'},403);
 const id=url.searchParams.get('case');
 if([...url.searchParams].length!==1||!validId(id))return respond({error:'known-demo-case-required'},400,origin);
 if(!enabled(env))return respond(fallback(id,'not-configured'),200,origin);
 try{
   const stub=env.N1_BUDGET.get(env.N1_BUDGET.idFromName('global-n1-v2'));
   const r=await stub.fetch('https://internal.invalid/'+id);
   const out=await r.json();
   if(validResult(id,out,provider(env)))return respond(publicResult(out,out.cached===true),200,origin);
   const reason=REASONS.has(out?.providerStatus)?out.providerStatus:'rules-only';
   return respond(fallback(id,reason),200,origin);
 }catch{return respond(fallback(id,'provider-or-storage-unavailable'),200,origin)}
}};
