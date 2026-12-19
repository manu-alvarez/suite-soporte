export const choices=['apply','observe'];
export const schema={type:'object',properties:{planId:{type:'string',enum:choices}},required:['planId'],additionalProperties:false};
export const examples={
  vpn:{agent:'radar-l2',evidence:['En un laboratorio, dos puestos sintéticos de la misma sede fallan tras un cambio confirmado.','El puesto de control de otra sede funciona.'],procedure:'L2_CHANGE'},
  print:{agent:'linea-cero-n1',evidence:['En una cola ficticia, solo un trabajo de prueba está bloqueado.','La impresora de control y los otros trabajos siguen disponibles.'],procedure:'PRINT_QUEUE'}
};
export const role='Elige apply solo si la evidencia sintética respalda un cambio dirigido y reversible; observe significa recopilar más evidencia y no actuar. No ejecutas cambios. Devuelve únicamente el planId.';
const fallback={source:'rules',planId:'apply'};
const validKey=x=>typeof x==='string'&&/^[!-~]{20,300}$/.test(x);
async function limitedJson(res){
  if(!res.body)throw Error('empty');
  const rd=res.body.getReader(), dec=new TextDecoder();let size=0,out='';
  try{
    for(;;){const {done,value}=await rd.read();if(done)break;size+=value.length;if(size>32768){await rd.cancel();throw Error('oversize');}out+=dec.decode(value,{stream:true});}
    return JSON.parse(out+dec.decode());
  }finally{rd.releaseLock();}
}
export function configuration(env=process.env){
  const cfg=[];
  if(env.SUITE_GEMINI_PAID_APPROVED==='1'&&validKey(env.SUITE_GEMINI_KEY)&&/^gemini-[a-z0-9.-]{3,48}$/.test(env.SUITE_GEMINI_MODEL||''))
    cfg.push({id:'gemini',model:env.SUITE_GEMINI_MODEL,key:env.SUITE_GEMINI_KEY});
  if(env.SUITE_GROQ_FREE_VERIFIED==='1'&&validKey(env.SUITE_GROQ_KEY))
    cfg.push({id:'groq',model:'openai/gpt-oss-20b',key:env.SUITE_GROQ_KEY});
  if(env.SUITE_OPENROUTER_FREE_VERIFIED==='1'&&validKey(env.SUITE_OPENROUTER_KEY))
    cfg.push({id:'openrouter',model:'nvidia/nemotron-3.5-super-vl:free',key:env.SUITE_OPENROUTER_KEY});
  return cfg;
}
export function makeCloudPlanner({env,quota,fetcher=fetch,now=Date.now}={}){
  const providers=typeof quota?.claim==='function'?configuration(env):[], cooling=new Map();
  let busy=false;
  async function attempt(p,data){
    const headers={'Content-Type':'application/json'};
    let url,body;
    if(p.id==='gemini'){
      url='https://generativelanguage.googleapis.com/v1beta/models/'+p.model+':generateContent';
      headers['x-goog-api-key']=p.key;
      body={systemInstruction:{parts:[{text:role}]},contents:[{role:'user',parts:[{text:data}]}],
        generationConfig:{responseMimeType:'application/json',responseJsonSchema:schema,maxOutputTokens:256}};
    }else{
      url=p.id==='groq'?'https://api.groq.com/openai/v1/chat/completions':'https://openrouter.ai/api/v1/chat/completions';
      headers.Authorization='Bearer '+p.key;
      body={model:p.model,messages:[{role:'system',content:role},{role:'user',content:data}],
        max_completion_tokens:256,response_format:{type:'json_schema',json_schema:{name:'resolution_plan',strict:true,schema}}};
      if(p.id==='groq')body.reasoning_effort='low';
      else {
        body.provider={require_parameters:true,max_price:{prompt:0,completion:0}};
        body.reasoning={effort:'none',exclude:true};
        body.max_completion_tokens=1024;
      }
    }
    const res=await fetcher(url,{method:'POST',headers,body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(3000)});
    if(!res.ok){
      if([401,403].includes(res.status))cooling.set(p.id,now()+300000);
      else if([429,402].includes(res.status))cooling.set(p.id,now()+60000);
      if(res.body)await res.body.cancel();return null;
    }
    const modelOut=await limitedJson(res);
    const raw=p.id==='gemini'?modelOut.candidates?.[0]?.content?.parts?.find(part=>typeof part.text==='string'&&!part.thought)?.text:modelOut.choices?.[0]?.message?.content;
    if(typeof raw!=='string'||raw.length>384)return null;
    const value=JSON.parse(raw);
    if(value&&Object.keys(value).length===1&&choices.includes(value.planId))return {source:p.id,model:p.model,planId:value.planId};
    return null;
  }
  return {
    enabled:providers.map(p=>p.id),
    async plan(caseId){
      if(!Object.hasOwn(examples,caseId))throw Error('Caso sintético no admitido.');
      if(busy)return {...fallback};
      busy=true;
      try{
        const data=JSON.stringify(examples[caseId]);
        for(const p of providers){
          if(now()<(cooling.get(p.id)??0))continue;
          // Count an attempt before dispatch, including timeouts and abandoned requests.
          try{if(!quota.claim(p.id))continue;}catch{return {...fallback};}
          try{const plan=await attempt(p,data);if(plan)return plan;}catch{/* Decline invalid or unavailable providers. */}
        }
        return {...fallback};
      }finally{busy=false;}
    }
  };
}
