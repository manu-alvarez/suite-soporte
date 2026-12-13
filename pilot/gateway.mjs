import {createHash,timingSafeEqual} from 'node:crypto';
const hash=x=>createHash('sha256').update(x).digest();
const cases={
 vpn:{summary:'Caso ficticio: VPN no conecta; Internet funciona y reiniciar no solucionó el fallo.',checks:{CHECK_ERROR:'Pide el código exacto del error de la VPN.',CHECK_SCOPE:'Confirma si se reproduce en otros puestos de la misma sede.'}},
 mail:{summary:'Caso ficticio: Outlook no sincroniza, pero el correo web funciona.',checks:{CHECK_TIME:'Confirma desde qué hora no sincroniza Outlook.',CHECK_SCOPE:'Comprueba si afecta a más buzones de prueba.'}},
 printer:{summary:'Caso ficticio: la impresora de red tiene trabajos pendientes.',checks:{CHECK_SCOPE:'Prueba si otro puesto de prueba puede imprimir.',CHECK_QUEUE:'Comprueba el estado de la cola de impresión.'}}
};
const json=(value,status=200)=>Response.json(value,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
export function createGateway(env=process.env,upstream=fetch){
 if(typeof env.SUITE_TOKEN!=='string'||env.SUITE_TOKEN.length<32)throw new Error('SUITE_TOKEN debe tener al menos 32 caracteres aleatorios.');
 const secret=hash('Bearer '+env.SUITE_TOKEN);
 let day='',calls=0,busy=false;
 const cache=new Map();
 return async function suggest(req){
  if(new URL(req.url).pathname!=='/v1/suggest'||req.method!=='POST')return json({error:'not-found'},404);
  if(!timingSafeEqual(hash(req.headers.get('authorization')||''),secret))return json({error:'unauthorized'},401);
  if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))return json({error:'json-only'},415);
  const bytes=await req.arrayBuffer();
  if(bytes.byteLength>192)return json({error:'body-too-large'},413);
  let body;try{body=JSON.parse(new TextDecoder().decode(bytes));}catch{return json({error:'invalid-json'},400);}
  if(!body||Object.keys(body).length!==1||typeof body.caseId!=='string'||!Object.hasOwn(cases,body.caseId))return json({error:'synthetic-case-required'},400);
  const info=cases[body.caseId],codes=Object.keys(info.checks);
  const result=(source,code)=>({source,code,suggestion:info.checks[code]});
  const fallback=()=>json(result('rules',codes[0]));
  const today=new Date().toISOString().slice(0,10);
  if(today!==day){day=today;calls=0;cache.clear();}
  if(cache.has(body.caseId))return json(cache.get(body.caseId));
  if(busy||calls>=24)return fallback();
  const messages=[{role:'system',content:'Selecciona una comprobación para este caso ficticio. Devuelve únicamente uno de estos códigos: '+codes.join(', ')},{role:'user',content:info.summary}];
  async function attempt(url,headers,payload,extract,source){
   try{
    const response=await upstream(url,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(source==='ollama'?6000:4000)});
    if(!response.ok)return null;
    const raw=extract(await response.json());
    const code=typeof raw==='string'?raw.trim():'';
    return codes.includes(code)?result(source,code):null;
   }catch{return null;}
  }
  busy=true;
  try{
   calls++;
   let answer=null;
   // Rechaza variantes cloud incluso si se ejecutan a través de un servidor Ollama local.
   const model=env.OLLAMA_MODEL||'';
   if(model&&!/cloud|https?:/i.test(model)){
    answer=await attempt('http://127.0.0.1:11434/api/chat',{}, {model,messages,stream:false,think:false,options:{temperature:0,num_predict:24}},x=>x.message?.content,'ollama');
   }
   if(!answer&&env.ALLOW_OPENROUTER_FREE==='1'&&env.OPENROUTER_API_KEY){
    answer=await attempt('https://openrouter.ai/api/v1/chat/completions',{authorization:'Bearer '+env.OPENROUTER_API_KEY},{model:'openrouter/free',messages,max_tokens:32,temperature:0},x=>x.choices?.[0]?.message?.content,'openrouter-free');
   }
   if(!answer)return fallback();
   cache.set(body.caseId,answer);return json(answer);
  }finally{busy=false;}
 };
}
