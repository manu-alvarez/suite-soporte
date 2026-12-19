import http from 'node:http';
import fs from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DomainError, openStore, symptoms } from './store.mjs';
import { lookup, playbook } from './knowledge.mjs';
import { makeBrain } from './brain.mjs';
import { makeCloudPlanner } from './cloud-planner.mjs';
import { openCloudQuota } from './cloud-quota.mjs';

const ui=new URL('./ui/',import.meta.url);
const assets={
  '/':['index.html','text/html'],
  '/studio.js':['studio.js','text/javascript'],
  '/studio-lab.mjs':['studio-lab.mjs','text/javascript'],
  '/resolution.mjs':['../../demo/resolution.mjs','text/javascript'],
  '/studio.css':['studio.css','text/css'],
  '/procedimientos.txt':['../knowledge/procedimientos.txt','text/plain'],
};
const headers={
  'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};
function json(res,status,body){res.writeHead(status,{...headers,'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body));}
async function body(req){
  if(req.headers['content-type']?.split(';')[0]!=='application/json')throw new DomainError(415,'Envía JSON.');
  const length=Number(req.headers['content-length']);
  if(!Number.isSafeInteger(length)||length<2||length>24000)throw new DomainError(413,'Tamaño de solicitud no permitido.');
  const chunks=[];let size=0;
  for await(const part of req){size+=part.length;if(size>24000)throw new DomainError(413,'Solicitud demasiado grande.');chunks.push(part);}
  try{
    const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(!value||Array.isArray(value)||typeof value!=='object')throw new Error();
    return value;
  }catch{throw new DomainError(400,'JSON no válido.');}
}
export function makeServer({store,brain,planner=makeCloudPlanner({env:{}})}){
  const server=http.createServer(async(req,res)=>{
    try{
      const host='127.0.0.1:'+server.address().port, origin='http://'+host;
      if(req.headers.host!==host||req.headers['x-forwarded-host']||req.headers.forwarded)throw new DomainError(403,'Solo se permite acceso local directo.');
      const path=(req.url||'').split('?')[0];
      if(path.startsWith('/api/')){
        if(req.headers['x-suite-client']!=='studio'||(req.headers.origin&&req.headers.origin!==origin))throw new DomainError(403,'Origen no autorizado.');
        if(req.method==='POST'&&req.headers.origin!==origin)throw new DomainError(403,'Origen no autorizado.');
      }
      if(req.method==='GET'){
        if(Object.hasOwn(assets,path)){
          const [name,type]=assets[path]; const data=await fs.readFile(new URL(name,ui));
          res.writeHead(200,{...headers,'Content-Type':type+'; charset=utf-8'});return res.end(data);
        }
        if(path==='/api/status')return json(res,200,{mode:brain.mode});
        if(path==='/api/lab/status')return json(res,200,{providers:planner.enabled});
        if(path==='/api/tickets')return json(res,200,store.list());
        if(path==='/api/radar')return json(res,200,{candidates:store.candidates(),decisions:store.decisions()});
        if(path==='/api/knowledge'){
          const query=new URLSearchParams(req.url.split('?')[1]||'');
          const service=query.get('service');
          if(service!==null&&!['vpn','mail','print','l2'].includes(service))throw new DomainError(422,'Servicio no válido.');
          if(query.has('q'))return json(res,200,lookup(query.get('q'),service));
          return json(res,200,playbook);
        }
        const match=/^\/api\/tickets\/([a-f0-9-]{36})\/events$/i.exec(path);
        if(match)return json(res,200,store.timeline(match[1]));
      }
      if(req.method==='POST'){
        const data=await body(req);
        if(path==='/api/lab/plan'){
          if(Object.keys(data).length!==1||!['vpn','print'].includes(data.caseId))
            throw new DomainError(422,'Solo se admite el identificador de un escenario ficticio.');
          return json(res,200,await planner.plan(data.caseId));
        }
        if(path==='/api/tickets'){
          const {ticket,created}=store.create(data);
          return json(res,created?201:200,ticket);
        }
        if(path==='/api/agent/n1'){
          if(typeof data.service!=='string'||!['vpn','mail','print'].includes(data.service))throw new DomainError(422,'Selecciona un servicio.');
          return json(res,200,await brain.n1({service:data.service,site:['north','center','south'].includes(data.site),symptom:symptoms[data.service].includes(data.symptom)?data.symptom:null,code:data.code}));
        }
        if(path==='/api/agent/l2'){
          const candidate=store.candidates().find(x=>x.id===data.candidate);
          if(!candidate)throw new DomainError(409,'El patrón cambió. Actualiza Radar.');
          return json(res,200,await brain.l2(candidate));
        }
        if(path==='/api/radar/decisions')return json(res,200,store.decide(data));
        const match=/^\/api\/tickets\/([a-f0-9-]{36})\/transition$/i.exec(path);
        if(match)return json(res,200,store.transition(match[1],data));
      }
      return json(res,404,{error:'No encontrado.'});
    }catch(e){if(!res.headersSent&&!res.destroyed)json(res,e instanceof DomainError?e.status:500,{error:e instanceof DomainError?e.message:'No se pudo completar la operación.'});}
  });
  server.requestTimeout=15000;
  server.headersTimeout=5000;
  server.maxHeadersCount=32;
  return server;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  process.umask(0o077);
  const dir=process.env.SUITE_DATA_DIR||join(homedir(),'.local','share','suite-soporte');
  await fs.mkdir(dir,{recursive:true,mode:0o700});
  const store=openStore(join(dir,'studio.sqlite'));
  let quota;
  try{quota=openCloudQuota(join(dir,'cloud-quota.sqlite'));}
  catch{console.warn('Cuota en nube no disponible; laboratorio en modo reglas.');}
  const server=makeServer({store,brain:makeBrain(),planner:makeCloudPlanner({quota})});
  server.listen(Number(process.env.PORT||8787),'127.0.0.1',()=>console.log('Suite Soporte · http://127.0.0.1:'+server.address().port));
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>{store.close();quota?.close();process.exit(0);}));
}

