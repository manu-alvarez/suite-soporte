import {makeCloudPlanner,examples,role,schema,choices} from '../pro/cloud-planner.mjs';

const origin='https://manuelalvarez.dev';
const cases=new Set(['print','vpn']);
const response=(body,status=200,cors=false)=>Response.json(body,{status,headers:{
  'cache-control':'no-store','x-content-type-options':'nosniff',
  ...(cors?{'access-control-allow-origin':origin}:{})
}});
const rules=()=>({source:'rules',planId:'apply'});
const cfModel='@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const validPlan=p=>choices.includes(p?.planId)&&(
  (p.source==='openrouter'&&p.model==='nvidia/nemotron-3.5-super-vl:free')||
  (p.source==='cloudflare'&&p.model===cfModel)
);
async function runWorkersAI(ai,id){
  const output=await ai.run(cfModel,{
    messages:[{role:'system',content:role},{role:'user',content:JSON.stringify(examples[id])}],
    max_tokens:96,temperature:0,response_format:{type:'json_schema',json_schema:schema}
  });
  const result=output?.response;
  if(typeof result==='string'&&result.length>384)return null;
  const obj=typeof result==='string'?JSON.parse(result):result;
  return obj&&Object.keys(obj).length===1&&choices.includes(obj.planId)
    ?{source:'cloudflare',model:cfModel,planId:obj.planId}:null;
}

export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(url.pathname!=='/v1/resolution')return response({error:'not-found'},404);
    if(request.method!=='GET')return response({error:'method'},405);
    if(request.headers.get('origin')!==origin)return response({error:'origin'},403);
    const id=url.searchParams.get('case');
    if([...url.searchParams].length!==1||!cases.has(id))return response({error:'known-case-required'},400,true);
    if((!env.SUITE_OPENROUTER_KEY&&!env.AI)||!env.RESOLUTION_BUDGET)return response(rules(),200,true);
    try {
      const stub=env.RESOLUTION_BUDGET.get(env.RESOLUTION_BUDGET.idFromName('global-v1'));
      const plan=await (await stub.fetch('https://internal.invalid/'+id)).json();
      return response(validPlan(plan)?{source:plan.source,model:plan.model,planId:plan.planId,cached:plan.cached===true}:rules(),200,true);
    } catch { return response(rules(),200,true); }
  }
};

export class ResolutionBudget {
  constructor(state,env) {
    this.sql=state.storage.sql;
    this.ai=env.AI;
    this.busy=false;
    this.storage=state.storage;
    this.sql.exec('CREATE TABLE IF NOT EXISTS budget (id INTEGER PRIMARY KEY CHECK(id=1), day TEXT NOT NULL, used INTEGER NOT NULL)');
    this.planner=makeCloudPlanner({env:{
      SUITE_OPENROUTER_FREE_VERIFIED:'1',SUITE_OPENROUTER_KEY:env.SUITE_OPENROUTER_KEY
    },quota:{claim:()=>this.claim()}});
  }
  claim() {
    const day=new Date().toISOString().slice(0,10);
    return this.sql.exec(`INSERT INTO budget VALUES (1, ?, 1)
      ON CONFLICT(id) DO UPDATE SET day=excluded.day,used=CASE WHEN budget.day=excluded.day THEN budget.used+1 ELSE 1 END
      WHERE budget.day<>excluded.day OR budget.used<12
      RETURNING used`,day).toArray().length===1;
  }
  async fetch(request) {
    const id=new URL(request.url).pathname.slice(1);
    if(!cases.has(id)||request.method!=='GET')return response(rules());
    const key='plan-v1-'+id;
    const cached=await this.storage.get(key);
    if(cached?.until>Date.now()&&validPlan(cached.plan))return response({...cached.plan,cached:true});
    if(this.busy)return response(rules());
    this.busy=true;
    try {
      let plan=await this.planner.plan(id);
      if(!validPlan(plan)&&this.ai&&this.claim()){
        try { plan=(await runWorkersAI(this.ai,id))??rules(); }
        catch { plan=rules(); }
      }
      if(validPlan(plan))await this.storage.put(key,{plan,until:Date.now()+900_000});
      return response(plan);
    } finally { this.busy=false; }
  }
}
