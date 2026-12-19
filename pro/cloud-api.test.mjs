import test from 'node:test';
import assert from 'node:assert/strict';
import {makeServer} from './server.mjs';
test('la API solo acepta un identificador ficticio y un origen autorizado',async()=>{
  const seen=[];
  const planner={enabled:['gemini'],plan:async(id)=>{seen.push(id);return {source:'gemini',planId:'observe'};}};
  const server=makeServer({store:{},brain:{mode:'rules'},planner});
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
  const base='http://127.0.0.1:'+server.address().port;
  const post=(payload,origin=base)=>fetch(base+'/api/lab/plan',{method:'POST',
    headers:{origin,'Content-Type':'application/json','X-Suite-Client':'studio'},body:JSON.stringify(payload)});
  try{
    assert.equal((await post({caseId:'vpn'},'https://example.test')).status,403);
    assert.equal((await post({caseId:'real'})).status,422);
    assert.equal((await post({caseId:'vpn',notes:'No salir a internet'})).status,422);
    assert.deepEqual(seen,[]);
    const ok=await post({caseId:'vpn'});assert.equal(ok.status,200);
    assert.deepEqual(await ok.json(),{source:'gemini',planId:'observe'});
    assert.deepEqual(seen,['vpn']);
  }finally{await new Promise(ok=>server.close(ok));}
});
