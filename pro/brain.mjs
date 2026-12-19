import http from 'node:http';
import { playbook, services } from './store.mjs';

const schema = codes=>({type:'object',additionalProperties:false,required:['checkId'],properties:{checkId:{type:'string',enum:codes}}});
// Deliberately no DNS, proxy, redirects, tool calls, notes or remote fallback.
function requestLocal(payload, timeout) {
  return new Promise((resolve,reject)=>{
    const req=http.request({hostname:'127.0.0.1',port:11434,path:'/api/chat',method:'POST',
      signal:AbortSignal.timeout(timeout),headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(payload)}},res=>{
      if(res.statusCode!==200){res.resume();reject(new Error('unavailable'));return;}
      let size=0; const chunks=[];
      res.on('data',chunk=>{size+=chunk.length;if(size>32768){res.destroy(new Error('response too large'));return;}chunks.push(chunk);});
      res.on('error',reject);res.on('end',()=>{try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch(e){reject(e);}});
    });
    req.on('error',reject);req.end(payload);
  });
}
export function makeBrain({model='',timeout=8000,call=requestLocal}={}){
  if(model&&(!/^[a-zA-Z0-9._:/-]{1,100}$/.test(model)||/[:/-]cloud(?:$|[/:.-])/i.test(model)))throw new Error('Nombre de modelo local no válido.');
  let busy=false;
  async function select(agent, facts, codes, fallback){
    const material=(checkId,source)=>({agent,source,checkId,title:playbook[checkId].title,suggestion:playbook[checkId].text,reference:'kb:'+checkId});
    if(!model||busy)return material(fallback,'rules');
    busy=true;
    try{
      const payload=JSON.stringify({model,stream:false,think:false,format:schema(codes),options:{temperature:0,num_predict:160},messages:[
        {role:'system',content:'Selecciona una única comprobación permitida. No puedes ejecutar acciones. Responde solo con el JSON indicado.'},
        {role:'user',content:JSON.stringify({agent,facts,choices:Object.fromEntries(codes.map(k=>[k,playbook[k].title]))})}
      ]});
      const out=await call(payload,timeout);
      const value=JSON.parse(out?.message?.content);
      if(!value||Object.keys(value).length!==1||!codes.includes(value.checkId))return material(fallback,'rules');
      return material(value.checkId,'ollama');
    }catch{return material(fallback,'rules');}
    finally{busy=false;}
  }
  return {
    mode:model?'ollama-configured':'rules',
    n1(ticket){
      const service=ticket.service;
      if(!Object.hasOwn(services,service))throw new Error('Unrecognized service');
      const codes=Object.keys(playbook).filter(k=>playbook[k].service===service);
      const missingSite=!ticket.site;
      return select('linea-cero-n1',{service,siteConfirmed:!missingSite,symptomKnown:Boolean(ticket.symptom)},codes,
        service==='vpn'&&missingSite?'VPN_SCOPE':service==='mail'&&missingSite?'MAIL_SCOPE':codes[0]);
    },
    l2(candidate){
      return select('radar-l2',{service:candidate.service,stations:candidate.stations,minutes:candidate.elapsedMinutes},
        ['L2_SCOPE','L2_CHANGE'],candidate.stations<3?'L2_SCOPE':'L2_CHANGE');
    }
  };
}

