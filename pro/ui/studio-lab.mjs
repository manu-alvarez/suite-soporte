import {createResolution} from '/resolution.mjs';
const $=s=>document.querySelector(s);
const source={gemini:'Gemini',groq:'Groq',openrouter:'OpenRouter Free',rules:'Reglas'};
let scenario,selection,pending=false,revision=0;
function reset(){
  scenario=createResolution($('#lab-case').value,{failCheck:$('#lab-fail').checked});
  selection=null;pending=false;revision++;draw();
}
async function request(path,data){
  const init={headers:{'X-Suite-Client':'studio'},signal:AbortSignal.timeout(11000)};
  if(data)Object.assign(init,{method:'POST',headers:{...init.headers,'Content-Type':'application/json'},body:JSON.stringify(data)});
  const res=await fetch('/api/lab/'+path,init);
  if(!res.ok)throw Error('No se pudo consultar el laboratorio. Reintenta.');
  return await res.json();
}
function renderButton(text,fn){
  const button=document.createElement('button');button.type='button';button.textContent=text;
  button.addEventListener('click',fn);$('#lab-actions').append(button);
}
function draw(){
  const view=scenario.snapshot(), pane=$('#lab-status');
  const states={ready:'Listo para pedir un plan.',awaiting_approval:'Plan pendiente de aprobación.',awaiting_verification:'Cambio simulado aplicado; verifica el servicio.',
    closure_available:'Verificación superada; puedes cerrar.',resolved:'Caso resuelto.',escalated:'Escalado; cambio revertido.'};
  pane.textContent=(pending?'Consultando plan…':selection?.planId==='observe'?'Escalado sin cambios: el modelo pide más evidencia.':states[view.state])+(selection?' · '+source[selection.source]:'');
  $('#lab-events').replaceChildren(...view.events.map(({action,text})=>{const li=document.createElement('li');li.textContent=action+' · '+text;return li;}));
  $('#lab-actions').replaceChildren();
  if(pending)return;
  if(!selection){
    renderButton('Pedir plan',async()=>{
      const v=revision;pending=true;draw();
      try{
        const plan=await request('plan',{caseId:view.id});
        if(v!==revision)return;
        selection=plan;if(plan.planId==='apply')scenario.diagnose();
        pending=false;draw();pane.focus();
      }catch(e){if(v===revision){pending=false;draw();pane.textContent=e.message;}}
    });
  }else if(selection.planId==='apply'){
    const next={awaiting_approval:['Aprobar cambio del simulador',()=>scenario.execute({approved:true})],
      awaiting_verification:['Comprobar el resultado',()=>scenario.verify()],closure_available:['Cerrar caso verificado',()=>scenario.close()]};
    const action=next[view.state];
    if(action)renderButton(action[0],()=>{action[1]();draw();pane.focus();});
  }
  renderButton('Reiniciar laboratorio',reset);
}
$('#lab-case').addEventListener('change',reset);
$('#lab-fail').addEventListener('change',reset);
reset();
request('status').then(x=>{
  $('#lab-providers').textContent=x.providers.length?'Rutas configuradas: '+x.providers.map(p=>source[p]).join(' → ')+' → Reglas. El plan indica cuál respondió.':'Modo reglas: no hay proveedores de nube habilitados.';
}).catch(()=>{$('#lab-providers').textContent='No se pudo comprobar el estado de los proveedores.';});
