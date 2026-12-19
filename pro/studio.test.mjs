import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from './store.mjs';
import { makeBrain } from './brain.mjs';
import { makeServer } from './server.mjs';

const draft=(changes={})=>({idempotencyKey:randomUUID(),title:'La VPN no conecta',notes:'No hay código verificado. [DATO_SINTETICO_PRIVADO]',service:'vpn',site:'north',symptom:'timeout',workstation:'PC-01',approved:true,...changes});
test('la aprobación persiste y el reintento no duplica ni modifica',()=>{
  const dir=mkdtempSync(join(tmpdir(),'suite-test-'));
  const path=join(dir,'test.sqlite');let s=openStore(path);
  try{
    assert.throws(()=>s.create(draft({approved:false})),{status:422});
    const d=draft(), first=s.create(d);
    assert.equal(first.created,true);assert.equal(s.create(d).created,false);
    assert.throws(()=>s.create({...d,title:'Cambió'}),{status:409});
    s.close();s=openStore(path);
    assert.equal(s.list().length,1);assert.equal(s.timeline(first.ticket.id)[0].action,'approved');
    const changed=s.transition(first.ticket.id,{version:1,status:'in_progress'});
    assert.equal(changed.version,2);
    assert.throws(()=>s.transition(first.ticket.id,{version:1,status:'resolved'}),{status:409});
    s.transition(first.ticket.id,{version:2,status:'resolved'});
    assert.equal(s.transition(first.ticket.id,{version:3,status:'open'}).status,'open');
  }finally{s.close();rmSync(dir,{recursive:true,force:true});}
});
test('Radar necesita dos puestos, descarta evidencia incompleta y conserva decisiones',()=>{
  let t=1000000;const s=openStore(':memory:',()=>t);
  try{
    const a=s.create(draft()).ticket;
    s.create(draft({workstation:'pc-01'}));s.create(draft({site:''}));s.create(draft({site:'south',workstation:'PC-90'}));
    assert.deepEqual(s.candidates(),[]);
    t+=60000;s.create(draft({workstation:'PC-02'}));
    const [c]=s.candidates();assert.equal(c.stations,2);assert.equal(c.ticketIds.length,3);
    const d={candidate:c.id,outcome:'confirmed',reason:'Dos puestos de la misma sede'};
    s.decide(d);s.decide(d);
    assert.deepEqual(s.candidates(),[]);assert.equal(s.decisions().length,1);
    assert.equal(s.timeline(a.id).filter(e=>e.action==='radar_confirmed').length,1);
    assert.throws(()=>s.decide({...d,outcome:'dismissed'}),{status:409});
  }finally{s.close();}
});
test('cerebro Ollama usa esquema y enum, privados fuera, fallo sin nube',async()=>{
  const calls=[];
  const brain=makeBrain({model:'demo:local',call:async text=>{
    calls.push(text);return {message:{content:JSON.stringify({checkId:'VPN_CODE'})}};
  }});
  const result=await brain.n1(draft());
  assert.equal(result.source,'ollama');assert.equal(result.reference,'kb:VPN_CODE');
  assert.equal(calls[0].includes('DATO_SINTETICO_PRIVADO'),false);
  assert.equal(JSON.parse(calls[0]).think,false);
  assert.throws(()=>makeBrain({model:'qwen:cloud'}),/local no válido/);
  assert.deepEqual(JSON.parse(calls[0]).format.properties.checkId.enum,['VPN_CODE','VPN_SCOPE']);
  const l2=await brain.l2({service:'vpn',stations:2,elapsedMinutes:1});
  assert.equal(l2.source,'rules');assert.equal(l2.checkId,'L2_SCOPE');assert.equal(calls.length,2);
  assert.equal((await makeBrain({model:'test',call:async()=>{throw new Error('test');}}).n1(draft())).source,'rules');
});
test('API local: solo origen de la interfaz, modelos sin efectos, persistencia confirmada',async()=>{
  const store=openStore(':memory:');
  const server=makeServer({store,brain:makeBrain()});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port;
  const post=(path,data,origin=url)=>fetch(url+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Suite-Client':'studio'},body:JSON.stringify(data)});
  try{
    assert.equal((await fetch(url+'/')).status,200);
    assert.equal((await fetch(url+'/api/tickets')).status,403);
    assert.equal((await post('/api/tickets',draft(),'https://example.test')).status,403);
    assert.equal((await post('/api/tickets',draft({approved:false}))).status,422);
    const n1=await (await post('/api/agent/n1',draft())).json();
    assert.equal(n1.source,'rules');
    assert.equal(store.list().length,0);
    assert.equal((await post('/api/tickets',draft())).status,201);
    assert.equal(store.list().length,1);
  }finally{const closed=once(server,'close');server.close();await closed;store.close();}
});

