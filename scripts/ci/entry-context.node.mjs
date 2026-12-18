import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=f=>readFileSync(new URL('../../prototypes/corridor/sky/'+f,import.meta.url),'utf8');
const mount=read('mount.mjs'),world=read('star7/sky-world.js');
function clip(s,from,to) {
  const i=s.indexOf(from),j=s.indexOf(to,i+from.length);assert.ok(i>0&&j>i);return s.slice(i,j);
}
function deferred(){
  let resolve,reject;const promise=new Promise((r,f)=>{resolve=r;reject=f});return {resolve,reject,promise};
}
function fixture(){
  const extra=deferred(),core=deferred(),calls=[];
  const hidden=[],retired=[];
  const env={AbortController,window:{addEventListener(type,fn){assert.equal(type,'pagehide');hidden.push(fn);}},status:{},dataUrl:null,contextUrl:null,gaveBack:false,CONTEXT:['ctx'],
    inTime:(p,label,ms)=>{assert.equal(ms,6000);return p;},
    json:k=>{calls.push(k);return k==='ctx'?extra.promise:k.includes('sem')?core.promise:Promise.resolve('sky');},
    Blob:class{constructor([s]){this.data=s;}},URL:{createObjectURL:b=>b.data,revokeObjectURL:u=>retired.push(u)},console:{warn(){}},
    joinSkyData:(s,v)=>[s,v],joinSkyContext:(s,[v])=>[s,v]};
  const api=runInNewContext(clip(mount,'let joined = null;', '/** What the page under the first screen')+
    '\n({join:joinedData, read:readingOptions, abandon:dropJoined})',env);
  return {api,extra,core,env,calls,retired,hide:persisted=>hidden.forEach(fn=>fn({persisted}))};
}
const turn=()=>new Promise(resolve=>setImmediate(resolve));
test('Star7 may show its genuine core while Kyoto and the legacy readers wait for context',async()=>{
  const {api,env,extra,core,calls,retired,hide}=fixture();
  let fast=false,full=false;
  const a=api.join(true).then(()=>{fast=true}),b=api.join().then(()=>{full=true});
  core.resolve('core');await turn();
  assert.equal(fast,true);assert.equal(full,false);
  assert.equal(env.dataUrl,'["sky","core"]');assert.equal(env.contextUrl,null);
  // Core and context join independently. The URL belongs to a real
  // consumer. Merely joining no longer manufactures an unused blob.
  const stars=api.read('star7');
  extra.resolve('additional');await Promise.all([a,b]);
  assert.equal(await stars.contextReady,'["sky","additional"]');
  assert.equal(api.read('legacy').contextUrl,'["sky","additional"]');
  assert.equal(JSON.stringify(await api.read('kyoto').contextReady),'["sky","additional"]');
  assert.equal(env.contextUrl,'["sky","additional"]');assert.equal(calls.length,3);
  hide(true);assert.deepEqual(retired,[]);
  hide(false);hide(false);
  assert.deepEqual(retired,['["sky","additional"]','["sky","core"]']);
  assert.equal(env.contextUrl,null);assert.equal(env.dataUrl,null);
});
test('A missing optional context never stands in for missing required data or poisons the retry',async()=>{
  const q=fixture(),a=q.api.join(true),b=q.api.join();
  q.extra.reject(Error('offline'));q.core.resolve('ok');await Promise.all([a,b]);
  assert.match(q.env.status.context,/left out/);assert.equal(q.env.contextUrl,null);
  assert.equal(await q.api.read('star7').contextReady,null);
  assert.equal(q.calls.length,3);
  q.env.json=k=>{q.calls.push(k);return Promise.resolve('returned');};
  await q.api.join();
  assert.equal(await q.api.read('star7').contextReady,'["sky","returned"]');
  assert.equal(q.calls.length,4);
  const f=fixture(),p=f.api.join(true);f.core.reject(Error('missing'));await assert.rejects(p,/missing/);
  f.extra.resolve('late');await turn();assert.equal(f.env.dataUrl,null);assert.equal(f.env.contextUrl,null);
});
test('A retired join may not overwrite another owner',async()=>{
  for(const end of [q=>q.api.abandon(),q=>q.env.gaveBack=true]){
    const q=fixture(),p=q.api.join();end(q);
    q.core.resolve('late');q.extra.resolve('late');
    await p;assert.equal(q.env.dataUrl,null);assert.equal(q.env.contextUrl,null);
  }
});
test('Neither late delivery nor a late decoded response updates a dead Star7',async()=>{
  const src=clip(world,'Promise.resolve(opt.contextReady || opt.contextUrl)', '\n    }).catch((err)');
  for(const phase of ['before','during','live']){
    const p=deferred(),b=deferred(),S={dead:false},updates=[];
    let fetched=0;
    const job=runInNewContext(src,{S,opt:{contextReady:p.promise},setContext:v=>updates.push(v),
      fetch:()=>{fetched++;return Promise.resolve({ok:true,json:()=>b.promise});}});
    if(phase==='before')S.dead=true;p.resolve('opaque');await turn();
    if(phase==='during')S.dead=true;b.resolve({grammar:[]});await job;
    assert.equal(fetched,phase==='before'?0:1);assert.equal(updates.length,phase==='live'?1:0);
  }
});
