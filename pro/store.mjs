import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';

export const playbook = Object.freeze({
  VPN_CODE: {service:'vpn', title:'Confirmar el error de VPN', text:'Anota el código exacto sin credenciales y comprueba si la conexión normal funciona.'},
  VPN_SCOPE: {service:'vpn', title:'Delimitar la incidencia VPN', text:'Confirma si se reproduce en otro puesto autorizado de la misma sede y registra la hora.'},
  MAIL_WEB: {service:'mail', title:'Comparar cliente y webmail', text:'Confirma si el problema solo afecta a la aplicación local y desde qué hora.'},
  MAIL_SCOPE: {service:'mail', title:'Delimitar el fallo de correo', text:'Confirma si afecta a más buzones autorizados; no pidas contraseñas.'},
  PRINT_QUEUE: {service:'print', title:'Comprobar el alcance de impresión', text:'Confirma si los trabajos quedan pendientes y si otro puesto autorizado imprime.'},
  L2_SCOPE: {service:'l2', title:'Validar el alcance de un patrón', text:'Confirma que los puestos son distintos y contrasta el intervalo antes de declarar un incidente.'},
  L2_CHANGE: {service:'l2', title:'Contrastar cambios recientes', text:'Revisa si hubo un cambio documentado en el servicio y la sede durante ese intervalo.'},
});
export const services = {vpn:'VPN', mail:'Correo', print:'Impresión'};
export const symptoms = {vpn:['timeout','auth'], mail:['sync','auth'], print:['print']};
const sites = new Set(['north','center','south']);
const transitions = {open:['in_progress','resolved'], in_progress:['waiting','resolved'], waiting:['in_progress','resolved'],resolved:['open']};
const token = /^[a-f0-9-]{36}$/i;
export class DomainError extends Error { constructor(status, message){super(message);this.status=status;} }
const fail = (status,message) => { throw new DomainError(status,message); };
function str(v,max,required=true){
  if(v === undefined && !required)return '';
  if(typeof v!=='string'||v.trim().length>max||(required&&!v.trim()))fail(422,'Revisa los campos obligatorios y su longitud.');
  return v.trim();
}
function atomic(db, fn){
  db.exec('BEGIN IMMEDIATE');
  try{const res=fn();db.exec('COMMIT');return res;}
  catch(e){db.exec('ROLLBACK');throw e;}
}
export function openStore(path, now=Date.now){
  const db=new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=1000;');
  if(db.prepare('PRAGMA user_version').get().user_version>1){db.close();throw new Error('Versión de base no compatible.');}
  db.exec(`CREATE TABLE IF NOT EXISTS tickets(
     id TEXT PRIMARY KEY, idem TEXT UNIQUE NOT NULL, title TEXT NOT NULL, notes TEXT NOT NULL,
     service TEXT NOT NULL, site TEXT, symptom TEXT, workstation TEXT, created INTEGER NOT NULL,
     status TEXT NOT NULL CHECK(status IN ('open','in_progress','waiting','resolved')), version INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES tickets(id),
    action TEXT NOT NULL, detail TEXT NOT NULL, at INTEGER NOT NULL) STRICT;
  CREATE INDEX IF NOT EXISTS events_ticket ON events(ticket_id,seq);
  CREATE INDEX IF NOT EXISTS radar_range ON tickets(created,status);
  CREATE TABLE IF NOT EXISTS decisions(candidate TEXT PRIMARY KEY, outcome TEXT NOT NULL
    CHECK(outcome IN ('confirmed','dismissed')), reason TEXT NOT NULL, evidence TEXT NOT NULL, at INTEGER NOT NULL) STRICT;
  PRAGMA user_version=1;`);
  const publicRow = ({idem,...row})=>row;
  const byId = id=> db.prepare('SELECT * FROM tickets WHERE id=?').get(id);
  const event = (id,action,detail)=>db.prepare('INSERT INTO events(ticket_id,action,detail,at) VALUES (?,?,?,?)').run(id,action,detail,now());
  const get = id=>{const row=byId(id);if(!row)fail(404,'Ticket no encontrado.');return publicRow(row);};
  function candidates(){
    const t=now();
    const rows=db.prepare(`SELECT id,service,site,symptom,workstation,created FROM tickets
       WHERE site IS NOT NULL AND symptom IS NOT NULL AND workstation IS NOT NULL AND status<>'resolved' AND created>=?
       ORDER BY created,id`).all(t-15*60*1000);
    const groups=new Map();
    for(const row of rows){
      const label=[row.service,row.site,row.symptom].join('/');
      if(!groups.has(label))groups.set(label,[]);
      groups.get(label).push(row);
    }
    const result=[];
    for(const [label,members] of groups){
      const stations=new Set(members.map(x=>x.workstation.toLowerCase()));
      if(stations.size<2)continue;
      const evidence={service:members[0].service,site:members[0].site,symptom:members[0].symptom,
        ticketIds:members.map(x=>x.id),stations:stations.size,elapsedMinutes:Math.ceil((members.at(-1).created-members[0].created)/60000),rule:'known-site-service-symptom/15min-v1'};
      const id=createHash('sha256').update(label+':'+evidence.ticketIds.join(',')).digest('hex');
      if(!db.prepare('SELECT 1 FROM decisions WHERE candidate=?').get(id))result.push({id,...evidence});
    }
    return result;
  }
  return {
    close:()=>db.close(),
    list:()=>db.prepare('SELECT * FROM tickets ORDER BY created DESC,id DESC LIMIT 200').all().map(publicRow),
    get,
    timeline(id){get(id);return db.prepare('SELECT action,detail,at FROM events WHERE ticket_id=? ORDER BY seq').all(id);},
    create(data){
      if(data?.approved!==true||typeof data.idempotencyKey!=='string'||!token.test(data.idempotencyKey))fail(422,'Revisa y aprueba el borrador antes de guardar.');
      const title=str(data.title,120),notes=str(data.notes,5000),service=data.service;
      if(typeof service!=='string'||!Object.hasOwn(services,service))fail(422,'Selecciona un servicio.');
      const site=str(data.site,20,false)||null, symptom=str(data.symptom,20,false)||null, workstation=str(data.workstation,40,false)||null;
      if((site&&!sites.has(site))||(symptom&&!symptoms[service].includes(symptom))||(workstation&&!/^[\p{L}\d _.-]+$/u.test(workstation)))fail(422,'Sede, síntoma o puesto no válido.');
      return atomic(db,()=>{
        const prior=db.prepare('SELECT * FROM tickets WHERE idem=?').get(data.idempotencyKey);
        if(prior){
          if([title,notes,service,site,symptom,workstation].some((v,i)=>v!==prior[['title','notes','service','site','symptom','workstation'][i]]))fail(409,'La versión aprobada cambió. Vuelve a revisar el borrador.');
          return {ticket:publicRow(prior),created:false};
        }
        const id=randomUUID();
        db.prepare("INSERT INTO tickets VALUES (?,?,?,?,?,?,?,?,?,'open',1)").run(id,data.idempotencyKey,title,notes,service,site,symptom,workstation,now());
        event(id,'approved','Ticket aprobado por el operador.');
        return {ticket:get(id),created:true};
      });
    },
    transition(id,data){
      return atomic(db,()=>{
        const row=get(id);
        if(row.version!==data?.version)fail(409,'El ticket cambió. Actualiza la cola.');
        if(!transitions[row.status].includes(data?.status))fail(422,'El cambio de estado no está permitido.');
        db.prepare('UPDATE tickets SET status=?,version=version+1 WHERE id=?').run(data.status,id);
        event(id,'status',row.status+' → '+data.status);
        return get(id);
      });
    },
    candidates,
    decisions:()=>db.prepare('SELECT * FROM decisions ORDER BY at DESC LIMIT 100').all().map(x=>({...x,evidence:JSON.parse(x.evidence)})),
    decide(data){
      if(!['confirmed','dismissed'].includes(data?.outcome))fail(422,'Elige una decisión válida.');
      const reason=str(data.reason,500), id=str(data.candidate,20000);
      return atomic(db,()=>{
        const prior=db.prepare('SELECT * FROM decisions WHERE candidate=?').get(id);
        if(prior){
          if(prior.reason!==reason||prior.outcome!==data.outcome)fail(409,'Este candidato ya tiene una decisión.');
          return prior;
        }
        const candidate=candidates().find(x=>x.id===id);
        if(!candidate)fail(409,'El patrón cambió. Vuelve a consultar Radar.');
        db.prepare('INSERT INTO decisions VALUES (?,?,?,?,?)').run(id,data.outcome,reason,JSON.stringify(candidate),now());
        for(const tid of candidate.ticketIds)event(tid,'radar_'+data.outcome,reason);
        return db.prepare('SELECT * FROM decisions WHERE candidate=?').get(id);
      });
    }
  };
}

