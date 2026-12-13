import test from 'node:test';
import assert from 'node:assert/strict';
import {createGateway} from './gateway.mjs';
const token='only-for-tests-0123456789-abcdefghijk';
const env={SUITE_TOKEN:token,OLLAMA_MODEL:'test-local'};
function req(body={caseId:'vpn'},auth=token){
 return new Request('http://localhost/v1/suggest',{method:'POST',headers:{authorization:'Bearer '+auth,'content-type':'application/json'},body:JSON.stringify(body)});
}
test('autorización y entrada sintética estricta',async()=>{
 const gateway=createGateway(env,async()=>assert.fail('No debe conectar al proveedor'));
 assert.equal((await gateway(req({},'wrong'))).status,401);
 assert.equal((await gateway(req({caseId:'vpn',notes:'private'}))).status,400);
 assert.equal((await gateway(req({caseId:'unknown'}))).status,400);
});
test('Ollama local solo recibe un caso conocido y devuelve catálogo',async()=>{
 const gateway=createGateway(env,async(url,opt)=>{
  assert.equal(url,'http://127.0.0.1:11434/api/chat');
  assert.equal(JSON.parse(opt.body).model,'test-local');
  return Response.json({message:{content:'CHECK_ERROR'}});
 });
 assert.deepEqual(await (await gateway(req())).json(),{source:'ollama',code:'CHECK_ERROR',suggestion:'Pide el código exacto del error de la VPN.'});
});
test('reserva cloud solo opt-in y exclusivamente openrouter/free',async()=>{
 const calls=[];
 const gateway=createGateway({...env,ALLOW_OPENROUTER_FREE:'1',OPENROUTER_API_KEY:'fake'},async(url,opt)=>{
  calls.push([url,JSON.parse(opt.body).model]);
  return url.includes('openrouter')?Response.json({choices:[{message:{content:'CHECK_SCOPE'}}]}):new Response(null,{status:503});
 });
 assert.equal((await (await gateway(req())).json()).source,'openrouter-free');
 assert.deepEqual(calls.map(x=>x[1]),['test-local','openrouter/free']);
});
test('cuota, respuesta inválida o proveedor caído vuelven a reglas',async()=>{
 const gateway=createGateway(env,async()=>Response.json({message:{content:'inventa'}}));
 assert.equal((await (await gateway(req())).json()).source,'rules');
});
