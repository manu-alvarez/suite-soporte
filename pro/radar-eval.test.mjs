import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { openStore } from './store.mjs';

const facts=(service,site,symptom,workstation,age)=>({service,site,symptom,workstation,age});
const vpn=(workstation,age,site='north',symptom='timeout')=>facts('vpn',site,symptom,workstation,age);
const mail=(workstation,age,site='center')=>facts('mail',site,'sync',workstation,age);
const print=(workstation,age)=>facts('print','south','print',workstation,age);
const scenarios=[
  ['corte WAN de la sede',true,[vpn('A',1),vpn('B',5),vpn('C',8)]],
  ['caída de Exchange',true,[mail('A',2),mail('B',9)]],
  ['cola compartida detenida',true,[print('A',1),print('B',2)]],
  ['incidencia justo dentro de la ventana',true,[vpn('A',15),vpn('B',1)]],
  ['corte intermitente con el primer aviso fuera de ventana',true,[vpn('A',16),vpn('B',1)]],
  ['incidencia con puesto desconocido',true,[vpn('',2),vpn('B',1)]],
  ['repetición desde el mismo puesto',false,[vpn('P-01',2),vpn('p-01',3)]],
  ['dos sedes, fallos sin relación',false,[vpn('A',1,'north'),vpn('B',2,'south')]],
  ['síntomas distintos, fallos sin relación',false,[vpn('A',1),vpn('B',2,'north','auth')]],
  ['servicios distintos',false,[vpn('A',1,'center'),mail('B',1)]],
  ['incidentes de VPN independientes casualmente simultáneos',false,[vpn('A',1),vpn('B',2)]],
  ['tráfico de fondo sin correlación',false,[mail('A',2,''),mail('B',12),print('C',1)]],
];

test('Radar: seis incidentes y seis controles sintéticos que no dependen de la base anterior',t=>{
  const now=1700000000000;
  let time=now;
  const counts={tp:0,fp:0,tn:0,fn:0};
  const misses=[];
  for(const [name,truth,rows] of scenarios){
    const store=openStore(':memory:',()=>time);
    try{
      for(const {age,...fields} of rows){
        time=now-age*60000;
        store.create({...fields,approved:true,idempotencyKey:randomUUID(),title:'Incidencia sintética',notes:name});
      }
      time=now;
      const detected=store.candidates().length>0;
      counts[truth?(detected?'tp':'fn'):(detected?'fp':'tn')]++;
      if(detected!==truth)misses.push(name);
    }finally{store.close();}
  }
  t.diagnostic(JSON.stringify({scenarios:scenarios.length,counts,precision:counts.tp/(counts.tp+counts.fp),coverage:counts.tp/(counts.tp+counts.fn),misses}));
  assert.deepEqual(counts,{tp:4,fp:1,tn:5,fn:2});
});
