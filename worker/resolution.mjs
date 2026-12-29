import {examples,role,schema,choices} from '../pro/cloud-planner.mjs';

const allowedOrigins=new Set(['https://manuelalvarez.dev','https://msbross.me']);
const cases=new Set(['print','vpn']);
const response=(body,status=200,corsOrigin=null)=>Response.json(body,{status,headers:{
  'cache-control':'no-store','x-content-type-options':'nosniff',
  ...(corsOrigin?{'access-control-allow-origin':corsOrigin,'vary':'Origin'}:{})
}});
const rules=()=>({source:'rules',planId:'apply'});
const cfModel='@cf/meta/llama-3.3-70b-instruct-fp8-fast';
// This public Worker intentionally has no external paid/key-based planner.
// An OpenRouter route must be separately reviewed and explicitly enabled in a future release.
const validPlan=p=>choices.includes(p?.planId)&&p.source==='cloudflare'&&p.model===cfModel;
async function runWorkersAI(ai,id){
  const output=await ai.run(cfModel,{
    messages:[{role:'system',content:role},{role:'user',content:JSON.stringify(examples[id])}],
    max_tokens:96,temperature:0,response_format:{type:'json_schema',json_schema:schema}
  });
  if(!output||output.success===false||output.error||(Array.isArray(output.errors)&&output.errors.length>0))return null;
  const result=output.response;
  if(typeof result==='string'&&result.length>384)return null;
  const obj=typeof result==='string'?JSON.parse(result):result;
  return obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.hasOwn(obj,'planId')&&Object.keys(obj).length===1&&choices.includes(obj.planId)
    ?{source:'cloudflare',model:cfModel,planId:obj.planId}:null;
}

export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(url.pathname!=='/v1/resolution')return response({error:'not-found'},404);
    if(request.method!=='GET')return response({error:'method'},405);
    const origin=request.headers.get('origin');
    if(!allowedOrigins.has(origin))return response({error:'origin'},403);
    const id=url.searchParams.get('case');
    if([...url.searchParams].length!==1||!cases.has(id))return response({error:'known-case-required'},400,origin);
    if(typeof env.AI?.run!=='function'||!env.RESOLUTION_BUDGET)return response(rules(),200,origin);
    try {
      const stub=env.RESOLUTION_BUDGET.get(env.RESOLUTION_BUDGET.idFromName('global-v1'));
      const upstream=await stub.fetch('https://internal.invalid/'+id);
      if(!upstream.ok)return response(rules(),200,origin);
      const plan=await upstream.json();
      return response(validPlan(plan)?{source:plan.source,model:plan.model,planId:plan.planId,cached:plan.cached===true}:rules(),200,origin);
    } catch { return response(rules(),200,origin); }
  }
};

export class ResolutionBudget {
  constructor(state,env) {
    this.sql=state.storage.sql;
    this.ai=env.AI;
    this.busy=false;
    this.storage=state.storage;
    this.sql.exec('CREATE TABLE IF NOT EXISTS budget (id INTEGER PRIMARY KEY CHECK(id=1), day TEXT NOT NULL, used INTEGER NOT NULL)');
  }
  claim() {
    const day=new Date().toISOString().slice(0,10);
    return this.sql.exec(`INSERT INTO budget VALUES (1, ?, 1)
      ON CONFLICT(id) DO UPDATE SET day=excluded.day,used=CASE WHEN budget.day=excluded.day THEN budget.used+1 ELSE 1 END
      WHERE budget.day<>excluded.day OR budget.used<12
      RETURNING used`,day).toArray().length===1;
  }
  async fetch(request) {
    const url=new URL(request.url);
    const id=url.pathname.slice(1);
    if(!cases.has(id)||url.search||request.method!=='GET')return response(rules());
    // Do not reuse results from the previous multi-provider cache. Preserve budget and DO migration.
    const key='plan-v2-'+id;
    const cached=await this.storage.get(key);
    if(cached?.until>Date.now()&&validPlan(cached.plan))return response({...cached.plan,cached:true});
    if(this.busy)return response(rules());
    this.busy=true;
    try {
      if(typeof this.ai?.run!=='function'||!this.claim())return response(rules());
      const plan=await runWorkersAI(this.ai,id);
      if(!validPlan(plan))return response(rules());
      await this.storage.put(key,{plan,until:Date.now()+900_000});
      return response(plan);
    } catch {
      return response(rules());
    } finally { this.busy=false; }
  }
}
