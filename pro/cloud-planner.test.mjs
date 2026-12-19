import test from 'node:test';
import assert from 'node:assert/strict';
import {configuration,makeCloudPlanner} from './cloud-planner.mjs';
import {openCloudQuota} from './cloud-quota.mjs';
const key='mock-key-synthetic-not-a-real-credential';
const env={SUITE_GEMINI_KEY:key,SUITE_GEMINI_MODEL:'gemini-test-flash',SUITE_GEMINI_PAID_APPROVED:'1',SUITE_GROQ_KEY:key,
  SUITE_GROQ_FREE_VERIFIED:'1',SUITE_OPENROUTER_KEY:key,SUITE_OPENROUTER_FREE_VERIFIED:'1'};
const chat=text=>Response.json({choices:[{message:{content:text}}]});
test('credentials alone do not enable any provider or charges',()=>{
  assert.deepEqual(configuration({SUITE_GEMINI_KEY:key,SUITE_GROQ_KEY:key,SUITE_OPENROUTER_KEY:key}),[]);
});
test('Gemini preferred; sends only an approved fixture and uses a header for credentials',async t=>{
  const quota=openCloudQuota(':memory:');t.after(()=>quota.close());
  const seen=[];const planner=makeCloudPlanner({env,quota,fetcher:async(url,request)=>{
    seen.push(url);assert.equal(request.headers['x-goog-api-key'],key);assert.equal(request.redirect,'error');
    const req=JSON.parse(request.body);assert.equal(JSON.parse(req.contents[0].parts[0].text).agent,'radar-l2');
    assert.equal(req.generationConfig.responseJsonSchema.additionalProperties,false);
    return Response.json({candidates:[{content:{parts:[{text:'{"planId":"observe"}'}]}}]});
  }});
  assert.equal((await planner.plan('vpn')).source,'gemini');assert.equal(seen.length,1);
  await assert.rejects(planner.plan('anything else'),/no admitido/);
});
test('quota and invalid output fall through to OpenRouter free, no arbitrary models or actions',async t=>{
  const quota=openCloudQuota(':memory:');t.after(()=>quota.close());
  const seen=[];const planner=makeCloudPlanner({env,quota,now:()=>200000,fetcher:async(url,req)=>{
    const hostname=new URL(url).hostname;seen.push(hostname);
    if(hostname.startsWith('generative'))return new Response(null,{status:429});
    if(hostname==='api.groq.com')return chat('{"planId":"apply","extra":"untrusted"}');
    const b=JSON.parse(req.body);assert.equal(b.model,'nvidia/nemotron-3.5-super-vl:free');assert.deepEqual(b.reasoning,{effort:'none',exclude:true});assert.equal(b.max_completion_tokens,1024);assert.deepEqual(b.provider.max_price,{prompt:0,completion:0});
    return chat('{"planId":"observe"}');
  }});
  assert.equal((await planner.plan('print')).source,'openrouter');
  assert.deepEqual(seen,['generativelanguage.googleapis.com','api.groq.com','openrouter.ai']);
  assert.equal((await planner.plan('print')).source,'openrouter');assert.equal(seen.filter(x=>x.startsWith('generative')).length,1);
});
test('all fail to rules; bounded attempted calls per UTC day',async t=>{
  const quota=openCloudQuota(':memory:');t.after(()=>quota.close());
  let n=0;const planner=makeCloudPlanner({env,quota,fetcher:async()=>{n++;return chat('{"planId":"do_anything"}');}});
  for(let i=0;i<30;i++)assert.equal((await planner.plan('vpn')).source,'rules');
  assert.equal(n,25);
});

test('no quota or a quota failure never calls a network provider',async()=>{
  const fetcher=async()=>{assert.fail('provider called');};
  const denied=makeCloudPlanner({env,fetcher});
  assert.deepEqual(denied.enabled,[]);assert.equal((await denied.plan('vpn')).source,'rules');
  const broken=makeCloudPlanner({env,fetcher,quota:{claim(){throw Error('SQLITE_BUSY');}}});
  assert.equal((await broken.plan('vpn')).source,'rules');
});
