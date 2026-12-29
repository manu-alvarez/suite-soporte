import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import worker,{ResolutionBudget} from './resolution.mjs';

const origin='https://manuelalvarez.dev';
const request=(query,source=origin,method='GET')=>new Request('https://worker.example/v1/resolution?'+query,{headers:{origin:source},method});
test('public worker allows exactly the two approved HTTPS origins and only fixed fixtures',async()=>{
  const allowed=[origin,'https://msbross.me'];
  for(const source of allowed){
    const r=await worker.fetch(request('case=print',source),{});
    assert.equal(r.status,200);
    assert.equal(r.headers.get('access-control-allow-origin'),source);
    assert.equal(r.headers.get('vary'),'Origin');
    assert.equal(r.headers.get('cache-control'),'no-store');
    assert.deepEqual(await r.json(),{source:'rules',planId:'apply'});
    for(const query of ['case=print&prompt=anything','case=print&case=vpn','case=toString','case=unknown','']){
      const bad=await worker.fetch(request(query,source),{});
      assert.equal(bad.status,400);
      assert.equal(bad.headers.get('access-control-allow-origin'),source);
      assert.equal(bad.headers.get('vary'),'Origin');
    }
  }
  const denied=['https://unrelated.example','http://msbross.me','https://www.msbross.me','https://msbross.me.evil.example','https://manuelalvarez.dev.evil.example','https://msbross.me/','null'];
  let calls=0;
  const env={AI:{run:()=>{calls++;throw Error('must not dispatch')}},RESOLUTION_BUDGET:{idFromName:()=>{calls++;throw Error('must not reach budget')}}};
  for(const source of denied){
    const r=await worker.fetch(request('case=print',source),env);
    assert.equal(r.status,403);
    assert.equal(r.headers.get('access-control-allow-origin'),null);
  }
  const missing=new Request('https://worker.example/v1/resolution?case=print');
  assert.equal((await worker.fetch(missing,env)).status,403);
  for(const source of allowed){
    assert.equal((await worker.fetch(request('case=vpn',source,'POST'),env)).status,405);
    assert.equal((await worker.fetch(request('case=vpn',source,'OPTIONS'),env)).status,405);
    assert.equal((await worker.fetch(request('case=print&prompt=data',source),env)).status,400);
  }
  assert.equal(calls,0);
});
test('same persisted budget survives new instances and fails closed at 12',()=>{
  const db=new DatabaseSync(':memory:');
  const storage={sql:{exec:(sql,...args)=>{const rows=db.prepare(sql).all(...args);return {toArray:()=>rows};}}};
  const a=new ResolutionBudget({storage},{});
  for(let i=0;i<12;i++)assert.equal(a.claim(),true);
  assert.equal(new ResolutionBudget({storage},{}).claim(),false);
  db.close();
});
test('public worker accepts only Cloudflare result metadata; a configured external key cannot enable another provider',async()=>{
  let responseBody={source:'cloudflare',model:'@cf/meta/llama-3.3-70b-instruct-fp8-fast',planId:'observe',cached:true,extra:'omit'};
  let responseStatus=200,calls=0;
  const env={AI:{run:async()=>{throw Error('must not dispatch directly')}},SUITE_OPENROUTER_KEY:'test-placeholder-not-a-credential',SUITE_OPENROUTER_FREE_VERIFIED:'1',RESOLUTION_BUDGET:{
    idFromName:x=>x,get:id=>({fetch:async url=>{
      calls++;assert.equal(id,'global-v1');assert.equal(url,'https://internal.invalid/print');
      return Response.json(responseBody,{status:responseStatus});
    }})
  }};
  assert.deepEqual(await (await worker.fetch(request('case=print'),env)).json(),{
    source:'cloudflare',model:'@cf/meta/llama-3.3-70b-instruct-fp8-fast',planId:'observe',cached:true
  });
  for(const plan of [
    {source:'openrouter',model:'nvidia/nemotron-3.5-super-vl:free',planId:'observe',cached:true},
    {source:'cloudflare',model:'other-paid-model',planId:'observe'},
    {source:'cloudflare',model:'@cf/meta/llama-3.3-70b-instruct-fp8-fast',planId:'arbitrary'}
  ]){
    responseBody=plan;
    assert.deepEqual(await (await worker.fetch(request('case=print'),env)).json(),{source:'rules',planId:'apply'});
  }
  responseStatus=500;
  responseBody={source:'cloudflare',model:'@cf/meta/llama-3.3-70b-instruct-fp8-fast',planId:'observe'};
  assert.deepEqual(await (await worker.fetch(request('case=print'),env)).json(),{source:'rules',planId:'apply'});
  assert.equal(calls,5);
  const {AI,...keyOnly}=env;
  assert.deepEqual(await (await worker.fetch(request('case=print'),keyOnly)).json(),{source:'rules',planId:'apply'});
  assert.equal(calls,5);
});
test('Workers AI works without a paid route and caches a valid bounded recommendation', async()=>{
  const db=new DatabaseSync(':memory:'), cache=new Map();
  const storage={
    sql:{exec:(sql,...args)=>{const rows=db.prepare(sql).all(...args);return {toArray:()=>rows};}},
    get:async k=>cache.get(k),put:async(k,v)=>cache.set(k,v)
  };
  let calls=0;
  const quota=new ResolutionBudget({storage},{AI:{run:async(model,body)=>{
    calls++;
    assert.equal(model,'@cf/meta/llama-3.3-70b-instruct-fp8-fast');
    assert.equal(body.max_tokens,96);
    assert.ok(body.messages[1].content.includes('cola ficticia'));
    return {response:{planId:'observe'}};
  }}});
  const env={AI:{run:()=>{}},RESOLUTION_BUDGET:{idFromName:x=>x,get:()=>({fetch:u=>quota.fetch(new Request(u))})}};
  const first=await (await worker.fetch(request('case=print'),env)).json();
  assert.equal(first.source,'cloudflare');
  assert.equal(first.planId,'observe');
  assert.equal((await (await worker.fetch(request('case=print'),env)).json()).cached,true);
  assert.equal(calls,1);
  db.close();
});

function memoryState(){
  const db=new DatabaseSync(':memory:'),cache=new Map();
  const storage={sql:{exec:(sql,...args)=>{const rows=db.prepare(sql).all(...args);return {toArray:()=>rows}}},get:async k=>cache.get(k),put:async(k,v)=>cache.set(k,v)};
  return {db,cache,storage};
}
const internal=(id,method='GET')=>new Request('https://internal.invalid/'+id,{method});
const fallback={source:'rules',planId:'apply'};
const call=async(budget,id,method)=>(await budget.fetch(internal(id,method))).json();

test('legacy OpenRouter cache is ignored and neither external credentials nor flags activate requests',async()=>{
  const {db,cache,storage}=memoryState();
  cache.set('plan-v1-print',{until:Date.now()+900_000,plan:{source:'openrouter',model:'nvidia/nemotron-3.5-super-vl:free',planId:'observe'}});
  const oldFetch=globalThis.fetch;
  let external=0,ai=0;
  globalThis.fetch=async()=>{external++;throw Error('external HTTP disabled in test')};
  try{
    const budget=new ResolutionBudget({storage},{SUITE_OPENROUTER_KEY:'test-placeholder-not-a-credential',SUITE_OPENROUTER_FREE_VERIFIED:'1',AI:{run:async()=>{ai++;return {response:{planId:'apply'}}}}});
    assert.deepEqual(await call(budget,'print'),{source:'cloudflare',model:'@cf/meta/llama-3.3-70b-instruct-fp8-fast',planId:'apply'});
    assert.equal(ai,1);assert.equal(external,0);
    assert.ok(cache.has('plan-v2-print'));
    assert.equal((await call(budget,'print')).cached,true);
    assert.equal(ai,1);
    const onlyKey=new ResolutionBudget({storage},{SUITE_OPENROUTER_KEY:'test-placeholder-not-a-credential',SUITE_OPENROUTER_FREE_VERIFIED:'1'});
    assert.deepEqual(await call(onlyKey,'vpn'),fallback);
    assert.equal(external,0);
  }finally{globalThis.fetch=oldFetch;db.close()}
});
test('invalid provider response and thrown errors fail to rules and all attempts consume the quota',async()=>{
  const {db,cache,storage}=memoryState();
  let result,calls=0;
  const budget=new ResolutionBudget({storage},{AI:{run:async()=>{calls++;if(result instanceof Error)throw result;return result}}});
  const invalid=[null,{response:'x'},{response:'{"planId":"apply","unexpected":true}'},{response:'x'.repeat(385)},{response:{planId:'x'}},{response:['apply']},{success:false,response:{planId:'observe'}},{errors:[{message:'test quota'}],response:{planId:'observe'}},new Error('test 429')];
  for(result of invalid){assert.deepEqual(await call(budget,'vpn'),fallback);}
  assert.equal(calls,invalid.length);assert.equal(cache.size,0);
  for(let i=calls;i<12;i++){result=new Error('test free quota denied');assert.deepEqual(await call(budget,'vpn'),fallback)}
  result={response:{planId:'observe'}};
  assert.deepEqual(await call(budget,'vpn'),fallback);assert.equal(calls,12);
  db.close();
});
test('invalid direct DO routes consume no model calls; only bounded fixture content reaches Workers AI',async()=>{
  const {db,storage}=memoryState();let calls=0;
  const budget=new ResolutionBudget({storage},{AI:{run:async(_model,input)=>{calls++;assert.ok(input.messages[1].content.includes('puesto de control'));assert.equal(input.messages.length,2);assert.equal(input.max_tokens,96);return {response:'{"planId":"observe"}'}}}});
  for(const [id,method] of [['vpn?prompt=data','GET'],['unknown','GET'],['vpn','POST'],['vpn/evil','GET']])assert.deepEqual(await call(budget,id,method),fallback);
  assert.equal(calls,0);
  assert.equal((await call(budget,'vpn')).source,'cloudflare');assert.equal(calls,1);
  db.close();
});

test('one in-flight inference avoids a parallel call even on a different case',async()=>{
  const {db,storage}=memoryState();let calls=0,unblock;
  const gate=new Promise(resolve=>{unblock=resolve});
  const budget=new ResolutionBudget({storage},{AI:{run:async()=>{calls++;await gate;return {response:{planId:'observe'}}}}});
  const first=call(budget,'vpn');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls,1);
  assert.deepEqual(await call(budget,'print'),fallback);assert.equal(calls,1);
  unblock();assert.equal((await first).source,'cloudflare');
  db.close();
});
