import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {MODEL,SESSION_KEY,sessionToken,probeSession,personalPlan,personalSuggestion} from '../apps/suite-support/personal-ai.mjs';
import {examples} from './cloud-planner.mjs';
import {createResolution} from '../demo/resolution.mjs';
const token='synthetic-test-owner-session';
const reply=content=>Response.json({model:MODEL,choices:[{finish_reason:'stop',message:{content}}]});
test('no catalog probe or model request without a valid owner session',async()=>{
 let calls=0;const f=async()=>{calls++;return Response.json({data:[{id:MODEL}]})};
 assert.equal(SESSION_KEY,'msb.personal.ai.session.v1');
 assert.equal(sessionToken({getItem:()=>null}),null);
 assert.equal(sessionToken({getItem:()=>token}),token);
 assert.equal(sessionToken({getItem:()=>{throw Error()}}),null);
 assert.equal(await probeSession(null,f),false);
 await assert.rejects(personalPlan('vpn','',f),/Sesión personal/);assert.equal(calls,0);
 assert.equal(await probeSession(token,f),true);assert.equal(calls,1);
});
test('owner catalog authorization and exact model',async()=>{
 let calls=0;assert.equal(await probeSession(token,async(u,o)=>{calls++;assert.equal(u,'https://personal-ai-gateway.manuelalvarezdianez.workers.dev/v1/models');assert.equal(o.headers.Authorization,'Bearer '+token);assert.equal(o.body,undefined);return Response.json({data:[{id:MODEL}]})}),true);assert.equal(calls,1);
 assert.equal(await probeSession(token,async()=>Response.json({data:[{id:'other'}]})),false);
});
test('Línea Cero: only frozen synthetic cases and catalog responses',async()=>{
 let calls=0;
 for(const [id,code,suggestion] of [['vpn','ERROR','Pide el código exacto del error de la VPN.'],['mail','ALCANCE','Comprueba si afecta a más buzones de prueba.'],['printer','COLA','Revisa si hay trabajos bloqueados en la cola de impresión.']]){
  const r=await personalSuggestion(id,token,async(u,o)=>{
   calls++;assert.equal(u,'https://personal-ai-gateway.manuelalvarezdianez.workers.dev/v1/chat/completions');assert.equal(o.headers.Authorization,'Bearer '+token);assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');
   const b=JSON.parse(o.body);assert.equal(b.model,MODEL);assert.equal(b.max_tokens,256);assert.equal(b.stream,false);assert.equal(b.response_format.type,'json_object');assert.doesNotMatch(o.body,/NOTAS_PRIVADAS|TICKET_PERSONAL|synthetic-test-owner-session/);return reply(JSON.stringify({code}));
  });
  assert.equal(r.source,'deepseek-personal');assert.equal(r.suggestion,suggestion);
 }
 for(const id of ['notes','toString','TICKET_PERSONAL'])await assert.rejects(personalSuggestion(id,token,async()=>{calls++;throw Error('must not fetch')}),/Caso sintético/);
 assert.equal(calls,3);
});
test('Resolución: sends exactly the public synthetic catalog, observe cannot execute',async()=>{
 for(const id of ['vpn','print']){
  const result=await personalPlan(id,token,async(u,o)=>{assert.deepEqual(JSON.parse(JSON.parse(o.body).messages[1].content),examples[id]);return reply('{"planId":"observe"}')});
  const sim=createResolution(id);sim.diagnose({plan:result.planId,source:result.source});assert.equal(sim.snapshot().state,'needs_evidence');assert.throws(()=>sim.execute({approved:true}),/aprobación/);sim.escalateWithoutChange();assert.equal(sim.snapshot().repaired,false);
 }
});
test('invalid structured output or outage is rejected, never an action or another provider',async()=>{
 for(const raw of ['{"code":"ALCANCE","other":"danger"}','{"code":"EXECUTE"}','["ERROR"]','free-form','{"planId":"apply"}'])await assert.rejects(personalSuggestion('vpn',token,async()=>reply(raw)));
 for(const raw of ['{"planId":"execute"}','{"planId":"apply","command":"rm"}','[]','bad'])await assert.rejects(personalPlan('vpn',token,async()=>reply(raw)));
 let calls=0;await assert.rejects(personalPlan('print',token,async()=>{calls++;return new Response('unavailable',{status:429})}));assert.equal(calls,1);
 await assert.rejects(personalPlan('vpn',token,async()=>Response.json({choices:[{finish_reason:'tool_calls',message:{content:'{"planId":"apply"}',tool_calls:[{}]}}]})));
 const plan=await personalPlan('print',token,async()=>reply('{"planId":"apply"}'));const sim=createResolution('print',{failCheck:true});sim.diagnose({plan:plan.planId});assert.throws(()=>sim.execute(),/aprobación/);sim.execute({approved:true});assert.equal(sim.verify(),false);assert.equal(sim.snapshot().repaired,false);assert.throws(()=>sim.close(),/verificación/);
});
test('entrypoints preserve public buttons, personal hidden before authorization and no inference from notes',async()=>{
 const root=new URL('../',import.meta.url);
 const r=await fs.readFile(new URL('demo/resolucion/index.html',root),'utf8'),l=await fs.readFile(new URL('apps/linea-cero/index.html',root),'utf8');
 const rjs=await fs.readFile(new URL('demo/laboratorio.mjs',root),'utf8'),ljs=await fs.readFile(new URL('apps/linea-cero/demo.js',root),'utf8');
 assert.match(r,/id="resolver-cloud"/);assert.match(r,/id="resolver-personal"[^>]*hidden/);assert.match(r,/connect-src [^;]*personal-ai-gateway/);assert.match(rjs,/personalPlan\(active\.snapshot\(\)\.id,token/);
 assert.match(l,/id="ai-check"/);assert.match(l,/id="ai-personal"[^>]*hidden/);assert.match(ljs,/\|\|notesDraft\|\|aiPending\)return/);assert.match(ljs,/personalPlanner\(preset,token\)/);assert.match(ljs,/sin otra IA/);
});
