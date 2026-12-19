import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { makeBrain } from './brain.mjs';
import { makeServer } from './server.mjs';
import { openStore } from './store.mjs';

test('catálogo local: código exacto, búsqueda sin tildes y filtro por servicio',async()=>{
  const store=openStore(':memory:');
  const server=makeServer({store,brain:makeBrain()});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const root='http://127.0.0.1:'+server.address().port;
  const get=path=>fetch(root+'/api/knowledge'+path,{headers:{'X-Suite-Client':'studio'}}).then(r=>r.json());
  try{
    const code=await get('?q=809');
    assert.equal(code[0].id,'VPN_809');
    assert.deepEqual((await get('?q=VPN_809')).map(x=>x.id),['VPN_809']);
    assert.equal((await get('?q=impresion&service=print'))[0].source.version,1);
    assert.deepEqual(await get('?q=809&service=mail'),[]);
    assert.deepEqual(await get('?q=%22%29%2A'),[]);
    assert.ok(Object.keys(await get('')).length>=12);
    const out=await fetch(root+'/api/agent/n1',{method:'POST',headers:{Origin:root,'X-Suite-Client':'studio','Content-Type':'application/json'},body:JSON.stringify({service:'vpn',site:'north',symptom:'timeout',code:'809'})}).then(r=>r.json());
    assert.equal(out.checkId,'VPN_809');
    assert.match(out.sourceDocument.url,/^https:\/\/learn\.microsoft\.com\//);
    assert.deepEqual(store.list(),[]);
  }finally{const closed=once(server,'close');server.close();await closed;store.close();}
});

test('N1 recupera por síntomas y códigos verificados; N2 separa servicio e hipótesis',async()=>{
  const brain=makeBrain();
  const cases=[
    [{service:'vpn',site:'north',symptom:'timeout',code:'809'},'VPN_809'],
    [{service:'vpn',site:'center',symptom:'auth',code:'691'},'VPN_691'],
    [{service:'vpn',site:'center',symptom:'auth'},'VPN_AUTH'],
    [{service:'mail',site:'south',symptom:'sync'},'MAIL_SYNC'],
    [{service:'mail',site:'south',symptom:'sync',code:'0x800CCC0F'},'MAIL_NETWORK'],
    [{service:'print',site:'north',symptom:'print'},'PRINT_QUEUE'],
    [{service:'mail'},'MAIL_SCOPE'],
    [{service:'vpn',site:'north',symptom:'auth',code:'0x800CCC0F'},'VPN_AUTH'],
  ];
  for(const [input,id] of cases){
    const advice=await brain.n1(input);
    assert.equal(advice.checkId,id);
    assert.equal(advice.source,'rules');
    assert.equal(advice.sourceDocument.version,1);
  }
  assert.equal((await brain.l2({service:'mail',symptom:'sync',stations:4,elapsedMinutes:3})).checkId,'L2_MAIL_HEALTH');
});

test('el modelo solo recibe hechos acotados, nunca notas, título, alias ni códigos libres',async()=>{
  const calls=[];
  const brain=makeBrain({model:'demo:local',call:async text=>{
    calls.push(text);
    return {message:{content:JSON.stringify({checkId:'PRINT_OFFLINE'})}};
  }});
  const result=await brain.n1({service:'vpn',site:'north',symptom:'auth',code:'TOKEN_PRIVADO',notes:'NOTA_PRIVADA',title:'TITULO_PRIVADO',workstation:'ALIAS_PRIVADO'});
  assert.equal(result.checkId,'VPN_AUTH');
  assert.equal(result.source,'rules');
  assert.doesNotMatch(calls[0],/PRIVADO|north|PRINT_OFFLINE/);
  const {choices}=JSON.parse(JSON.parse(calls[0]).messages[1].content);
  assert.ok(choices.VPN_AUTH);
});
