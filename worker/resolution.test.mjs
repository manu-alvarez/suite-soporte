import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import worker,{ResolutionBudget} from './resolution.mjs';

const origin='https://manuelalvarez.dev';
const request=(query,source=origin,method='GET')=>new Request('https://worker.example/v1/resolution?'+query,{headers:{origin:source},method});
test('public worker accepts only fixed fixtures from the portfolio',async()=>{
  for(const [req,status] of [[request('case=print','https://unrelated.example'),403],[request('case=print&prompt=anything'),400],[request('case=print&case=vpn'),400],[request('case=toString'),400],[request('case=vpn',origin,'POST'),405]])assert.equal((await worker.fetch(req,{})).status,status);
  const r=await worker.fetch(request('case=print'),{});
  assert.equal(r.headers.get('access-control-allow-origin'),origin);
  assert.deepEqual(await r.json(),{source:'rules',planId:'apply'});
});
test('same persisted budget survives new instances and fails closed at 12',()=>{
  const db=new DatabaseSync(':memory:');
  const storage={sql:{exec:(sql,...args)=>{const rows=db.prepare(sql).all(...args);return {toArray:()=>rows};}}};
  const a=new ResolutionBudget({storage},{});
  for(let i=0;i<12;i++)assert.equal(a.claim(),true);
  assert.equal(new ResolutionBudget({storage},{}).claim(),false);
  db.close();
});
test('only allowlisted provider results leave the worker',async()=>{
  const env={SUITE_OPENROUTER_KEY:'present',RESOLUTION_BUDGET:{
    idFromName:x=>x,get:id=>({fetch:async url=>{
      assert.equal(id,'global-v1');assert.equal(url,'https://internal.invalid/print');
      return Response.json({source:'openrouter',model:'nvidia/nemotron-3.5-super-vl:free',planId:'observe',cached:true,secret:'omit'});
    }})
  }};
  assert.deepEqual(await (await worker.fetch(request('case=print'),env)).json(),{
    source:'openrouter',model:'nvidia/nemotron-3.5-super-vl:free',planId:'observe',cached:true
  });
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
  const env={AI:{},RESOLUTION_BUDGET:{idFromName:x=>x,get:()=>({fetch:u=>quota.fetch(new Request(u))})}};
  const first=await (await worker.fetch(request('case=print'),env)).json();
  assert.equal(first.source,'cloudflare');
  assert.equal(first.planId,'observe');
  assert.equal((await (await worker.fetch(request('case=print'),env)).json()).cached,true);
  assert.equal(calls,1);
  db.close();
});
