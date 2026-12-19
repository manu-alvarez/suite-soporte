import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openCloudQuota} from './cloud-quota.mjs';
test('cuota persistente y compartida atomically; denegación no consume cuota; cambia a medianoche UTC',()=>{
  const dir=mkdtempSync(join(tmpdir(),'suite-quota-'));
  let time=Date.parse('2026-12-19T23:59:59Z');
  const open=()=>openCloudQuota(join(dir,'quota.sqlite'),{now:()=>time});
  let q=open(),second=open();
  try{
    for(let i=0;i<5;i++)assert.equal((i%2?q:second).claim('gemini'),true);
    assert.equal(q.claim('gemini'),false);assert.equal(q.claim('invalid'),false);
    q.close();q=open();assert.equal(q.claim('gemini'),false);
    for(let i=0;i<20;i++)assert.equal((i%2?second:q).claim('groq'),true);
    assert.equal(second.claim('openrouter'),false);
    time+=2000;assert.equal(second.claim('openrouter'),true);assert.equal(q.claim('gemini'),true);
  }finally{second.close();q.close();rmSync(dir,{recursive:true,force:true});}
});
