import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import worker,{N1Budget,MODELS,CF_MODEL} from './worker.mjs';
const origin='https://manuelalvarez.dev',key='sk-or-'+('X'.repeat(30)),model=MODELS[0];
const request=(query,source=origin,method='GET')=>new Request('https://demo.invalid/v1/suggest?'+query,{headers:{origin:source},method});
test('N1 wrapper permits exactly both public HTTPS origins, with all invalid requests rejected before the budget',async()=>{
 const accepted=[origin,'https://msbross.me'];
 for(const source of accepted){
  const r=await worker.fetch(request('case=vpn',source),{});
  assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),source);assert.equal(r.headers.get('vary'),'Origin');assert.equal(r.headers.get('cache-control'),'no-store');
  assert.equal((await r.json()).source,'rules');
 }
 let calls=0;
 const env={AI:{run:()=>{calls++;throw Error('must not dispatch')}},N1_WORKERS_AI_VERIFIED:'1',N1_BUDGET:{idFromName:()=>{calls++;throw Error('must not reach budget')}}};
 for(const source of ['http://msbross.me','https://www.msbross.me','https://msbross.me.evil.example','https://manuelalvarez.dev.evil.example','https://msbross.me/','https://unrelated.example','null']){
  const r=await worker.fetch(request('case=vpn',source),env);assert.equal(r.status,403);assert.equal(r.headers.get('access-control-allow-origin'),null);
 }
 assert.equal((await worker.fetch(new Request('https://demo.invalid/v1/suggest?case=vpn'),env)).status,403);
 for(const source of accepted){
  const r=await worker.fetch(request('case=vpn&prompt=test',source),env);assert.equal(r.status,400);assert.equal(r.headers.get('access-control-allow-origin'),source);assert.equal(r.headers.get('vary'),'Origin');
  assert.equal((await worker.fetch(request('case=vpn',source,'POST'),env)).status,405);
 }
 assert.equal(calls,0);
});
const validUsage={cost:0,prompt_tokens:95,completion_tokens:2};
const good=()=>({model,choices:[{finish_reason:'stop',message:{content:'ALCANCE'}}],usage:validUsage});
const catalog=(price='0')=>({data:[{id:model,pricing:{prompt:price,completion:'0',request:'0'},architecture:{input_modalities:['text'],output_modalities:['text']}}]});
function fixture(t,options={}){
 const db=new DatabaseSync(':memory:'),cache=new Map(),seen=[];
 t.after(()=>db.close());
 const storage={sql:{exec:(sql,...args)=>{const rows=db.prepare(sql).all(...args);return {toArray:()=>rows}}},get:async k=>cache.get(k),put:async(k,v)=>cache.set(k,v)};
 let stamp=Date.parse('2026-12-24T00:00:00Z');
 const fetcher=async(url,opt)=>{
   seen.push(url);
   if(url.endsWith('/key')){assert.equal(opt.headers.authorization,'Bearer '+key);return Response.json({data:options.key??{limit:0,limit_remaining:0,usage:0}})}
   if(url.endsWith('/models'))return Response.json(options.catalog??catalog());
   assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');
   assert.equal(opt.redirect,'error');const body=JSON.parse(opt.body);assert.equal(body.model,model);assert.equal(body.models,undefined);
   assert.deepEqual(body.provider,{allow_fallbacks:false,require_parameters:true,max_price:{prompt:0,completion:0,request:0}});
   assert.equal(body.max_completion_tokens,128);assert.match(body.messages[1].content,/VPN no conecta|Outlook no sincroniza|Impresora de red/);
   if(options.err)throw Error('connection');
   return Response.json(options.response??good());
 };
 const aiSeen=[];
 const ai={run:async(model,input,...rest)=>{
   aiSeen.push({model,input});assert.equal(model,CF_MODEL);assert.equal(rest.length,0);
   assert.equal(input.max_tokens,32);assert.equal(input.stream,false);assert.equal(input.temperature,0);
   assert.equal(input.response_format.type,'json_schema');assert.equal(input.response_format.json_schema.additionalProperties,false);
   assert.deepEqual(input.response_format.json_schema.required,['code']);
   assert.match(input.messages[1].content,/VPN no conecta|Outlook no sincroniza|Impresora de red/);
   if(options.aiError)throw Error('quota-exhausted');
   return options.aiResponse??{response:{code:'ALCANCE'},usage:{prompt_tokens:120,completion_tokens:8,total_tokens:128}};
 }};
 const make=(vars={})=>new N1Budget({storage},{OPENROUTER_API_KEY:key,N1_FREE_KEY_VERIFIED:'1',AI:ai,...vars},{fetcher,now:()=>stamp});
 return {seen,aiSeen,ai,cache,make,advance:ms=>stamp+=ms,request:id=>new Request('https://internal.invalid/'+id)};
}
test('health reveals configuration, not inference; request schema & origin deny before provider',async()=>{
 const health=await worker.fetch(new Request('https://demo.invalid/health'),{OPENROUTER_API_KEY:key});
 assert.deepEqual(await health.json(),{status:'ok',configured:false,mode:'rules-only',inferenceVerified:false});
 for(const [req,status] of [[request('case=vpn&notes=simuladas'),400],[request('case=toString'),400],[request('case=vpn','https://unrelated.invalid'),403],[request('case=vpn',origin,'POST'),405],[request('case=vpn&case=mail'),400]])assert.equal((await worker.fetch(req,{})).status,status);
 const r=await worker.fetch(request('case=vpn'),{OPENROUTER_API_KEY:key});
 assert.equal(r.headers.get('access-control-allow-origin'),origin);assert.equal((await r.json()).source,'rules');
});
test('all calls are bounded; exact zero-cost, exact model and exact code only; cached across instances',async t=>{
 const f=fixture(t),a=f.make(),r=await a.fetch(f.request('vpn'));
 assert.deepEqual(await r.json(),{source:'openrouter-free',model,suggestion:'Comprueba si se reproduce en otros puestos de la misma sede.',cached:false,cost:0});
 assert.equal((await (await f.make().fetch(f.request('vpn'))).json()).cached,true);assert.equal(f.seen.length,3);
});
test('persistent global 12 attempts/day across instances; minimum minute; denied attempts do not refund; UTC rollover',t=>{
 const f=fixture(t),a=f.make();assert.equal(a.claim(),true);assert.equal(f.make().claim(),false);
 for(let i=1;i<12;i++){f.advance(60000);assert.equal(f.make().claim(),true)}
 f.advance(60000);assert.equal(f.make().claim(),false);f.advance(86400000);assert.equal(f.make().claim(),true);
});
test('catalog and key must prove zero before inference; no paid or unknown model',async t=>{
 for(const options of [{key:{limit:null,limit_remaining:null,usage:0}},{key:{limit:0,limit_remaining:0,usage:1}},{catalog:catalog('0.01')},{catalog:{data:[{id:'paid/model',pricing:{prompt:'0',completion:'0'}}]}}]){
   const f=fixture(t,options);const r=await f.make().fetch(f.request('vpn'));assert.equal((await r.json()).source,'rules');assert.equal(f.seen.filter(x=>x.endsWith('/chat/completions')).length,0);
 }
});
test('malformed, wrong model, missing usage, unexpected extra text fail closed; no cache',async t=>{
 for(const response of [{...good(),model:'paid/model'},{...good(),usage:undefined},{...good(),choices:[{finish_reason:'stop',message:{content:'ALCANCE ERROR'}}]}]){
   const f=fixture(t,{response});assert.equal((await (await f.make().fetch(f.request('vpn'))).json()).source,'rules');assert.equal(f.cache.size,0);
 }
});
test('positive cost latches guard persistently, even after new instance and next day',async t=>{
 const f=fixture(t,{response:{...good(),usage:{...validUsage,cost:.01}}});const a=f.make();assert.equal((await (await a.fetch(f.request('vpn'))).json()).providerStatus,'guard-locked');
 f.advance(86400000);assert.equal((await (await f.make().fetch(f.request('mail'))).json()).providerStatus,'guard-locked');assert.equal(f.seen.filter(x=>x.endsWith('/chat/completions')).length,1);
});
test('unavailable storage or provider fails to rules, no paid fallback',async t=>{
 const f=fixture(t,{err:true});assert.equal((await (await f.make().fetch(f.request('vpn'))).json()).source,'rules');assert.equal(f.seen.length,3);
 const env={OPENROUTER_API_KEY:key,N1_FREE_KEY_VERIFIED:'1',N1_BUDGET:{idFromName:()=>1,get:()=>({fetch:async()=>{throw Error('storage')}})}};
 assert.equal((await (await worker.fetch(request('case=vpn'),env)).json()).source,'rules');
});
test('public wrapper returns only bounded result fields from dedicated namespace',async()=>{
 const env={OPENROUTER_API_KEY:key,N1_FREE_KEY_VERIFIED:'1',N1_BUDGET:{
   idFromName:x=>{assert.equal(x,'global-n1-v2');return x},
   get:id=>({fetch:async u=>{assert.equal(id,'global-n1-v2');assert.equal(u,'https://internal.invalid/vpn');return Response.json({source:'openrouter-free',model,cost:0,cached:true,suggestion:'Pide el código exacto del error de la VPN.',secret:'not-public'})}})
 }};
 assert.deepEqual(await (await worker.fetch(request('case=vpn'),env)).json(),{source:'openrouter-free',model,cost:0,cached:true,suggestion:'Pide el código exacto del error de la VPN.'});
});
test('unknown accounting blocks all subsequent calls without a provider retry',async t=>{
 const f=fixture(t,{response:{...good(),usage:undefined}});
 assert.equal((await (await f.make().fetch(f.request('vpn'))).json()).providerStatus,'guard-locked');
 f.advance(86400000);
 assert.equal((await (await f.make().fetch(f.request('mail'))).json()).providerStatus,'guard-locked');
 assert.equal(f.seen.filter(x=>x.endsWith('/chat/completions')).length,1);
});

const cfVars={N1_WORKERS_AI_VERIFIED:'1',N1_FREE_KEY_VERIFIED:'0'};
const cfUsage={prompt_tokens:120,completion_tokens:8,total_tokens:128};
test('CF binding requires explicit verified flag and only one fixed native AI request; strict schema and source',async t=>{
 const f=fixture(t),a=f.make(cfVars);
 const expected={source:'cloudflare-ai',model:CF_MODEL,suggestion:'Comprueba si se reproduce en otros puestos de la misma sede.',cached:false,quota:'cloudflare-workers-free',accounting:'tokens-reported'};
 assert.deepEqual(await (await a.fetch(f.request('vpn'))).json(),expected);
 assert.deepEqual(await(await f.make(cfVars).fetch(f.request('vpn'))).json(),{...expected,cached:true});
 assert.equal(f.aiSeen.length,1);assert.equal(f.seen.length,0);
 assert.equal((await (await f.make({N1_WORKERS_AI_VERIFIED:'0',N1_FREE_KEY_VERIFIED:'0'}).fetch(f.request('vpn'))).json()).source,'rules');
});
test('CF accepts exact JSON string and rejects contradictory model, accounting, unknown code, extra keys, tool calls',async t=>{
 const f=fixture(t,{aiResponse:{response:'{"code":"ALCANCE"}',usage:cfUsage}});
 assert.equal((await (await f.make(cfVars).fetch(f.request('vpn'))).json()).source,'cloudflare-ai');
 for(const aiResponse of [
  {response:{code:'COLA'},usage:cfUsage},{response:{code:'ALCANCE',other:'foo'},usage:cfUsage},
  {response:'ALCANCE',usage:cfUsage},{response:{code:' ALCANCE'},usage:cfUsage},
  {response:{code:'ALCANCE'},usage:{...cfUsage,total_tokens:1}},
  {response:{code:'ALCANCE'},usage:{...cfUsage,completion_tokens:33}},{response:{code:'ALCANCE'},usage:cfUsage,model:'other'},
  {response:{code:'ALCANCE'},usage:cfUsage,tool_calls:[{function:'execute'}]}]){
  const x=fixture(t,{aiResponse});assert.equal((await(await x.make(cfVars).fetch(x.request('vpn'))).json()).source,'rules');
  assert.equal(x.cache.size,0);assert.equal(x.seen.length,0);assert.equal(x.aiSeen.length,1);
 }
});
test('CF quota/provider failure never triggers OR fallback even if both flags enabled',async t=>{
 const f=fixture(t,{aiError:true}),a=f.make({...cfVars,N1_FREE_KEY_VERIFIED:'1'});
 assert.equal((await(await a.fetch(f.request('vpn'))).json()).source,'rules');
 assert.equal((await(await f.make(cfVars).fetch(f.request('mail'))).json()).providerStatus,'quota-or-cooldown');
 assert.equal(f.seen.length,0);assert.equal(f.aiSeen.length,1);
});
test('shared reservation and cooldown across providers and midnight; provider-specific cache',async t=>{
 const f=fixture(t),a=f.make(cfVars);
 f.advance(86399000);
 assert.equal((await(await a.fetch(f.request('vpn'))).json()).source,'cloudflare-ai');
 f.advance(1000);
 assert.equal((await(await f.make().fetch(f.request('vpn'))).json()).providerStatus,'quota-or-cooldown');
 f.advance(59000);
 assert.equal((await(await f.make().fetch(f.request('vpn'))).json()).source,'openrouter-free');
 for(let i=1;i<12;i++){f.advance(60000);assert.equal(f.make(cfVars).claim(),true)}
 f.advance(60000);assert.equal(f.make().claim(),false);
});
test('public CF wrapper filters model and result; returns no fabricated monetary accounting',async t=>{
 const f=fixture(t);
 const env={...cfVars,AI:f.ai,N1_BUDGET:{
  idFromName:x=>x,get:()=>({fetch:async()=>Response.json({source:'cloudflare-ai',model:CF_MODEL,suggestion:'Pide el código exacto del error de la VPN.',secret:'not-public',cost:9})})
 }};
 const health=await worker.fetch(new Request('https://demo.invalid/health'),env);
 assert.deepEqual(await health.json(),{status:'ok',configured:true,mode:'gated',inferenceVerified:false});
 assert.deepEqual(await(await worker.fetch(request('case=vpn'),env)).json(),{source:'cloudflare-ai',model:CF_MODEL,suggestion:'Pide el código exacto del error de la VPN.',cached:false,quota:'cloudflare-workers-free',accounting:'not-reported'});
 env.N1_WORKERS_AI_VERIFIED='0';
 assert.equal((await(await worker.fetch(request('case=vpn'),env)).json()).source,'rules');
});

test('native JSON Mode accepts valid enum when optional usage is omitted; accounting explicit',async t=>{
 for(const [usage,accounting] of [[undefined,'not-reported'],[null,'not-reported'],[{},'not-reported'],[{prompt_tokens:120},'partial'],[cfUsage,'tokens-reported']]){
   const f=fixture(t,{aiResponse:{response:{code:'ALCANCE'},usage}});
   const r=await(await f.make(cfVars).fetch(f.request('vpn'))).json();
   assert.equal(r.source,'cloudflare-ai');assert.equal(r.accounting,accounting);assert.equal(r.cost,undefined);
   assert.equal((await(await f.make(cfVars).fetch(f.request('vpn'))).json()).accounting,accounting);
   assert.equal(f.aiSeen.length,1);assert.equal(f.seen.length,0);
 }
});
test('native diagnostics only expose fixed safe reasons; contradictory reported usage fails',async t=>{
 for(const [aiResponse,reason] of [
   [{response:{code:'NO'},usage:cfUsage},'cf-schema-invalid'],
   [{response:{code:'ALCANCE'},usage:{completion_tokens:33}},'cf-usage-invalid'],
   [{response:{code:'ALCANCE'},usage:{prompt_tokens:120,total_tokens:100}},'cf-usage-invalid'],
   [{response:{code:'ALCANCE'},usage:{total_tokens:900}},'cf-usage-invalid'],
   [{response:{code:'ALCANCE'},usage:cfUsage,model:'other'},'cf-model-mismatch'],
   [{response:{code:'ALCANCE'},usage:cfUsage,tool_calls:[{function:'execute'}]},'cf-tool-calls']
 ]){
   const f=fixture(t,{aiResponse}),r=await(await f.make(cfVars).fetch(f.request('vpn'))).json();
   assert.equal(r.source,'rules');assert.equal(r.providerStatus,reason);assert.equal(f.cache.size,0);
 }
});
test('native provider exact Llama JSON alias observed in production is accepted only with valid enum',async t=>{
 const f=fixture(t,{aiResponse:{model:'@cf/meta/llama-3.3-70b-json',response:{code:'ALCANCE'}}});
 const r=await(await f.make(cfVars).fetch(f.request('vpn'))).json();
 assert.equal(r.source,'cloudflare-ai');assert.equal(r.model,CF_MODEL);assert.equal(r.accounting,'not-reported');
});
