import test from 'node:test';
import assert from 'node:assert/strict';
import {cases,createResolution} from '../demo/resolution.mjs';
for(const id of cases){
  test(id+': solo resuelve después de autorización y verificación',()=>{
    const r=createResolution(id);
    assert.throws(()=>r.close(),/verificación/);
    assert.throws(()=>r.execute({approved:true}),/aprobación/);
    r.diagnose();assert.throws(()=>r.execute(),/aprobación/);
    assert.throws(()=>r.verify(),/pendiente/);
    r.execute({approved:true});assert.throws(()=>r.execute({approved:true}),/aprobación/);
    assert.equal(r.verify(),true);r.close();
    assert.equal(r.snapshot().state,'resolved');
    assert.equal(r.snapshot().events.length,7);
  });
  test(id+': si falla la comprobación, revierte y no cierra',()=>{
    const r=createResolution(id,{failCheck:true});r.diagnose();r.execute({approved:true});
    assert.equal(r.snapshot().repaired,true);
    assert.equal(r.verify(),false);
    assert.equal(r.snapshot().state,'escalated');
    assert.equal(r.snapshot().repaired,false);
    assert.ok(r.snapshot().events.find(e=>e.action==='Comprobaciones').text.includes('fallo'));assert.throws(()=>r.close(),/verificación/);
  });
}
test('rechaza escenarios desconocidos',()=>assert.throws(()=>createResolution('toString'),/admitido/));
test('una decisión de IA de observar no permite aplicar cambios ni cerrar',()=>{
  const r=createResolution('vpn');
  r.diagnose({plan:'observe',source:'Modelo de prueba'});
  assert.equal(r.snapshot().state,'needs_evidence');
  assert.throws(()=>r.execute({approved:true}),/aprobación/);
  assert.throws(()=>r.close(),/verificación/);
  r.escalateWithoutChange();
  assert.equal(r.snapshot().state,'escalated');
  assert.equal(r.snapshot().repaired,false);
  assert.equal(r.snapshot().events.some(e=>e.action==='Cambio aplicado'),false);
});
test('un plan no admitido no cambia el estado',()=>{
  const r=createResolution('print');
  assert.throws(()=>r.diagnose({plan:'anything'}),/Plan no permitido/);
  assert.equal(r.snapshot().state,'ready');
});
