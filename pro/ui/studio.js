'use strict';
const form=document.querySelector('#ticket'), fields=form.elements;
const $=s=>document.querySelector(s);
const h=(tag,value,cls)=>{const a=document.createElement(tag);if(value!==undefined)a.textContent=value;if(cls)a.className=cls;return a;};
const labels={vpn:'VPN',mail:'Correo',print:'Impresión',north:'Norte',center:'Centro',south:'Sur',timeout:'Tiempo de espera',auth:'Autenticación',sync:'Sincronización',open:'Abierto',in_progress:'En curso',waiting:'En espera',resolved:'Resuelto',confirmed:'Confirmado',dismissed:'Descartado'};
const types={vpn:['timeout','auth'],mail:['sync','auth'],print:['print']};
const next={open:['in_progress','resolved'],in_progress:['waiting','resolved'],waiting:['in_progress','resolved'],resolved:['open']};
const date=new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'short'});
const label=x=>labels[x]||x||'Por confirmar';
const status=t=>{$('#status').textContent=t;};
let key=crypto.randomUUID(),draftVersion=0,refreshVersion=0,saving=false;
const searchForm=$('#search-kb');
let kbEntries=[],kbVersion=0;
function button(text, cb){
  const b=h('button',text,'alt');b.type='button';
  b.addEventListener('click',async()=>{b.disabled=true;try{await cb();}catch(e){status(e.message);}finally{b.disabled=false;}});return b;
}
async function request(path,data){
  const config={headers:{'X-Suite-Client':'studio'},signal:AbortSignal.timeout(12000)};
  if(data!==undefined)Object.assign(config,{method:'POST',headers:{...config.headers,'Content-Type':'application/json'},body:JSON.stringify(data)});
  try{const res=await fetch('/api/'+path,config);const result=await res.json();if(!res.ok)throw new Error(result.error||'No se pudo completar.');return result;}
  catch(e){if(e.name==='TimeoutError')throw new Error('No hubo respuesta. Actualiza y vuelve a intentar.');if(e instanceof TypeError)throw new Error('No se pudo conectar al piloto local.');throw e;}
}
function options(){
  fields.symptom.replaceChildren();
  for(const x of ['',...types[fields.service.value]]){const o=h('option',x==='print'?'Cola de impresión':label(x));o.value=x;fields.symptom.append(o);}
}
function advice(box,data){
  const link=h('a',data.reference);link.href='#'+data.checkId;
  link.addEventListener('click',()=>{
    if(!document.getElementById(data.checkId))searchForm.reset();
  });
  box.replaceChildren(h('p',(data.source==='ollama'?'Ollama · ':'Reglas · ')+data.title,'advice'),h('p',data.suggestion),link);
}
form.addEventListener('input',e=>{
  if(e.target!==fields.approved){fields.approved.checked=false;key=crypto.randomUUID();draftVersion++;$('#n1-advice').replaceChildren();}
  $('#save').disabled=!fields.approved.checked||saving;
});
fields.service.addEventListener('change',options);
$('#assist-n1').replaceWith(button('Consultar copiloto N1',async()=>{
  const version=draftVersion;
  const r=await request('agent/n1',{service:fields.service.value,site:fields.site.value,symptom:fields.symptom.value,code:fields.diagnosticCode.value});
  if(version===draftVersion)advice($('#n1-advice'),r);
}));
form.addEventListener('submit',async e=>{
  e.preventDefault();if(!fields.approved.checked||saving)return;
  const formData=Object.fromEntries(new FormData(form));delete formData.diagnosticCode;saving=true;$('#save').disabled=true;
  const version=draftVersion;
  try{
    const t=await request('tickets',{...formData,approved:true,idempotencyKey:key});
    if(draftVersion===version){form.reset();options();$('#n1-advice').replaceChildren();key=crypto.randomUUID();draftVersion++;}
    status('Ticket guardado · '+t.id.slice(0,8));
    try{await refresh();}catch{status('Ticket guardado · '+t.id.slice(0,8)+'. Actualiza la cola para verlo.');}
  }catch(err){status(err.message);}
  finally{saving=false;$('#save').disabled=!fields.approved.checked;}
});
function draw(tickets,radar){
  $('#count').textContent=String(tickets.length);
  const list=$('#tickets');list.replaceChildren();
  if(!tickets.length)list.append(h('p','Todavía no hay tickets aprobados.'));
  for(const t of tickets){
    const row=h('details',undefined,'card');
    row.append(h('summary',t.id.slice(0,8)+' · '+t.title+' · '+label(t.status)),
      h('p',label(t.service)+' · '+label(t.site)+' · '+date.format(t.created)),h('p',t.notes));
    const actions=h('div',undefined,'actions'), timeline=h('ul');
    for(const state of next[t.status])actions.append(button(state==='open'?'Reabrir':label(state),async()=>{
      await request('tickets/'+t.id+'/transition',{version:t.version,status:state});await refresh();status('Estado actualizado.');
    }));
    actions.append(button('Ver historial',async()=>{
      const rows=await request('tickets/'+t.id+'/events');
      timeline.replaceChildren(...rows.map(x=>h('li',date.format(x.at)+' · '+x.detail)));
    }));
    row.append(actions,timeline);list.append(row);
  }
  const patterns=$('#radar-list');patterns.replaceChildren();
  if(!radar.candidates.length)patterns.append(h('p','Sin patrones nuevos con evidencia suficiente.'));
  for(const c of radar.candidates){
    const row=h('article',undefined,'card'), result=h('div');
    result.setAttribute('aria-live','polite');
    row.append(h('h3',label(c.service)+' · '+label(c.site)),
      h('p',c.ticketIds.length+' tickets · '+c.stations+' puestos · '+c.elapsedMinutes+' min · '+(c.service==='print'?'Impresión':label(c.symptom))),
      h('p','Tickets: '+c.ticketIds.map(x=>x.slice(0,8)).join(', ')),
      button('Consultar copiloto L2',async()=>advice(result,await request('agent/l2',{candidate:c.id}))),result);
    const reason=h('textarea');reason.maxLength=500;reason.rows=2;reason.placeholder='Qué evidencia justifica tu decisión';
    const reasonLabel=h('label','Motivo de la decisión');reasonLabel.append(reason);row.append(reasonLabel);
    const actions=h('div',undefined,'actions');
    for(const [outcome,name] of [['confirmed','Confirmar incidente'],['dismissed','Descartar patrón']])actions.append(button(name,async()=>{
      if(!reason.value.trim()){status('Añade un motivo para registrar la decisión.');reason.focus();return;}
      await request('radar/decisions',{candidate:c.id,outcome,reason:reason.value});await refresh();status('Decisión registrada.');
    }));
    row.append(actions);patterns.append(row);
  }
  $('#decisions').replaceChildren(...(radar.decisions.length?radar.decisions.map(d=>{
    const row=h('article',undefined,'card');row.append(h('strong',label(d.outcome)+' · '+label(d.evidence.service)+' · '+label(d.evidence.site)),h('p',d.reason),h('small',date.format(d.at)));return row;
  }):[h('p','Todavía no hay decisiones.')]));
}
async function refresh(){const version=++refreshVersion;const [t,r]=await Promise.all([request('tickets'),request('radar')]);if(version===refreshVersion)draw(t,r);}
$('#refresh').replaceWith(button('Actualizar Radar y cola',async()=>{await refresh();status('Radar y cola actualizados.');}));
options();
function renderKnowledge(entries){
  $('#knowledge').replaceChildren(...entries.map(k=>{
    const el=h('article',undefined,'card');el.id=k.id;
    const source=h('a',k.source.title);source.href=k.source.url;source.target='_blank';source.rel='noopener noreferrer';
    const meta=h('p');meta.append(source,h('small',' · ficha v'+k.source.version+(k.source.reviewedOn?' · fuente revisada '+k.source.reviewedOn:'')));
    el.append(h('strong',k.title),h('p',k.text),meta);return el;
  }));
  $('#kb-status').textContent=entries.length?entries.length+(entries.length===1?' procedimiento':' procedimientos'):'Sin coincidencias. Prueba otro término o código.';
}
searchForm.addEventListener('submit',async e=>{
  e.preventDefault();
  const version=++kbVersion;
  const filters=new URLSearchParams(new FormData(searchForm));
  if(!filters.get('service'))filters.delete('service');
  if(!filters.get('q').trim()){renderKnowledge(kbEntries.filter(k=>!filters.has('service')||k.service===filters.get('service')));return;}
  try{const results=await request('knowledge?'+filters);if(version===kbVersion)renderKnowledge(results);}
  catch(err){if(version===kbVersion)$('#kb-status').textContent=err.message;}
});
searchForm.addEventListener('reset',()=>{kbVersion++;renderKnowledge(kbEntries);});
Promise.all([request('status'),request('knowledge'),refresh()]).then(([engine,entries])=>{
  $('#mode').textContent=engine.mode==='ollama-configured'?'Ollama configurado · reglas de reserva':'Reglas locales · Ollama opcional';
  kbEntries=Object.values(entries);if(!kbVersion)renderKnowledge(kbEntries);
}).catch(e=>status(e.message));
