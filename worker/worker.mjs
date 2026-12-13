const ORIGIN='https://manuelalvarez.dev';
const cases={
 vpn:['VPN no conecta, Internet funciona y reiniciar no solucionó el fallo.',{ERROR:'Pide el código exacto del error de la VPN.',ALCANCE:'Comprueba si se reproduce en otros puestos de la misma sede.'}],
 mail:['Outlook no sincroniza pero el correo web sí funciona.',{HORA:'Confirma desde qué hora no sincroniza Outlook.',ALCANCE:'Comprueba si afecta a más buzones de prueba.'}],
 printer:['Impresora de red con trabajos pendientes; no se sabe si afecta a más equipos.',{ALCANCE:'Comprueba si otro puesto de prueba puede imprimir.',COLA:'Revisa si hay trabajos bloqueados en la cola de impresión.'}]
};
let calls=0,day='',pending=new Map();
function respond(body,status=200,cors=false){return Response.json(body,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff',...(cors?{'access-control-allow-origin':ORIGIN}: {})}})}
async function result(id,key){
 const [facts,checks]=cases[id], codes=Object.keys(checks);
 const backup={source:'rules',suggestion:checks[codes[0]],providerStatus:key?'not-called':'not-configured'};
 let cache;
 try{cache=caches.default;}catch{}
 const cacheKey=new Request('https://suite-soporte-ia.manuelalvarezdianez.workers.dev/_cache/v5/'+id);
 try{const item=await cache?.match(cacheKey); if(item)return await item.json();}catch{}
 if(!key)return backup; key=key.trim(); if(!/^sk-or-[A-Za-z0-9_-]{20,}$/.test(key))return {...backup,providerStatus:'invalid-secret-format'};
 if(pending.has(id))return {...backup,providerStatus:'busy'};
 const now=new Date().toISOString().slice(0,10);
 if(now!==day){day=now;calls=0;}
 if(calls>=12)return backup;
 calls++;
 const work=(async()=>{
   let data=backup;const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),8000);
   try{
     const r=await fetch('https://openrouter.ai/api/v1/chat/completions',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+key,'content-type':'application/json'},signal:controller.signal,body:JSON.stringify({model:'openrouter/free',messages:[{role:'system',content:'Selecciona la mejor comprobación para este caso ficticio. Devuelve únicamente uno de estos códigos, sin explicación: '+codes.join(', ')},{role:'user',content:facts+' Opciones: '+JSON.stringify(checks)}],max_tokens:384,reasoning:{enabled:false},temperature:0})});
     let out={};try{out=await r.json();}catch{} if(r.ok){const raw=out.choices?.[0]?.message?.content;const words=typeof raw==='string'?new Set(raw.toUpperCase().match(/[A-Z_]+/g)||[]):new Set();const found=codes.filter(x=>words.has(x));if(found.length===1)data={source:'openrouter-free',suggestion:checks[found[0]]};else data={...backup,providerStatus:typeof raw==='string'&&raw.trim()?'ambiguous-output':'empty-output'};}else{const error=String(out.error?.message||'').toLowerCase();data={...backup,providerStatus:r.status===402&&/key.*limit|limit.*key/.test(error)?'key-limit':String(r.status)};}
   }catch(e){data={...backup,providerStatus:controller.signal.aborted?'timeout':/different request/i.test(String(e?.message))?'request-context':/redirect/i.test(String(e?.message))?'redirect-error':'network-error'};}
   clearTimeout(timer);
   try{await cache?.put(cacheKey,Response.json(data,{headers:{'cache-control':data.source==='rules'?'public, max-age=120':'public, max-age=86400'}}));}catch{}
   return data;
 })();
 pending.set(id,work);
 try{return await work;}finally{pending.delete(id);}
}
export default{async fetch(request,env){
 const url=new URL(request.url);
 if(request.method!=='GET')return respond({error:'method'},405);
 if(url.pathname==='/health')return respond({status:'ok',configured:!!env.OPENROUTER_API_KEY});
 if(url.pathname!=='/v1/suggest')return respond({error:'not-found'},404);
 if(request.headers.get('origin')!==ORIGIN)return respond({error:'origin'},403);
 const id=url.searchParams.get('case');
 if([...url.searchParams].length!==1||!Object.hasOwn(cases,id))return respond({error:'known-demo-case-required'},400,true);
 return respond(await result(id,env.OPENROUTER_API_KEY),200,true);
}};
