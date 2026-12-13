import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';

const origin='https://manuelalvarez.dev';
const request=(path,headers={origin},method='GET')=>new Request('https://demo.invalid'+path,{headers,method});
test('salud, sin notas como parámetro y solo origen aprobado',async()=>{
 const health=await worker.fetch(request('/health'),{});
 assert.deepEqual(await health.json(),{status:'ok',configured:false});
 for(const [req,status] of [
  [request('/v1/suggest?case=vpn&notes=simuladas'),400],
  [request('/v1/suggest?case=unknown'),400],
  [request('/v1/suggest?case=vpn',{origin:'https://unrelated.invalid'}),403],
  [request('/v1/suggest?case=vpn',{origin},'POST'),405],
 ])assert.equal((await worker.fetch(req,{})).status,status);
});
test('sin secreto entrega reglas y CORS del portfolio',async()=>{
 const r=await worker.fetch(request('/v1/suggest?case=vpn'),{});
 assert.equal(r.headers.get('access-control-allow-origin'),origin);
 assert.equal((await r.json()).source,'rules');
});
test('aplica catálogo y elige solo openrouter/free; no llama a red real',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async (url,opt)=>{
  assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');
  const body=JSON.parse(opt.body);
  assert.equal(body.model,'openrouter/free');
  assert.match(body.messages[1].content,/VPN no conecta/);
  return Response.json({choices:[{message:{content:'ALCANCE.'}}]});
 };
 try{
  const fake='sk-or-'+('X'.repeat(30));
  const r=await worker.fetch(request('/v1/suggest?case=vpn'),{OPENROUTER_API_KEY:fake});
  assert.deepEqual(await r.json(),{source:'openrouter-free',suggestion:'Comprueba si se reproduce en otros puestos de la misma sede.'});
 }finally{globalThis.fetch=original;}
});
