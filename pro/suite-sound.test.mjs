import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const code=readFileSync(new URL('../apps/suite-support/obsidian.js',import.meta.url),'utf8');

test('el audio comienza desactivado; al habilitarlo suenan los módulos y se conserva la navegación',()=>{
  let enabled=null,pressed,starts=0,time=0,next;
  const rootEvents={},buttonEvents={};
  const button={hidden:true,addEventListener:(key,f)=>buttonEvents[key]=f,setAttribute:(_,v)=>pressed=v,querySelector:()=>({})};
  const param={setValueAtTime(){},exponentialRampToValueAtTime(){}};
  const output={connect(){},disconnect(){}};
  class AudioContext{
    state='running';currentTime=1;destination={};
    createOscillator(){return {...output,frequency:param,addEventListener(){},start(){starts++;},stop(){}};}
    createGain(){return {...output,gain:param};}
  }
  runInNewContext(code,{
    window:{AudioContext,addEventListener(){}},document:{getElementById:id=>id==='sound-toggle'?button:null,addEventListener:(key,f)=>rootEvents[key]=f},
    matchMedia:()=>({matches:false}),performance:{now:()=>time},
    sessionStorage:{getItem:()=>enabled,setItem:(_,v)=>enabled=v},
    setTimeout:f=>f(),location:{assign:url=>next=url}
  });
  const a={href:'/apps/suite-soporte/resolucion/',dataset:{suiteCue:'resolucion'},hasAttribute:()=>false};
  const evt=()=>({isTrusted:true,button:0,target:{closest:q=>q==='a[data-suite-cue]'?a:null},preventDefault(){this.defaultPrevented=true;}});
  const muted=evt();rootEvents.click(muted);
  assert.equal(pressed,'false');assert.equal(starts,0);assert.ok(!muted.defaultPrevented);
  buttonEvents.click();assert.equal(pressed,'true');assert.equal(starts,1);assert.equal(enabled,'on');
  const use=evt();time=200;rootEvents.click(use);
  assert.equal(starts,2);assert.equal(next,a.href);assert.ok(use.defaultPrevented);
  buttonEvents.click();assert.equal(pressed,'false');assert.equal(enabled,'off');
});
