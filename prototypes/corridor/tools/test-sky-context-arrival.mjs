// Test the mounted data path itself with a controllable fetch queue. No timers,
// browser, user records, or third-party requests are needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source=readFileSync(new URL('../sky/mount.mjs',import.meta.url),'utf8');
function between(from,to) {
  const start=source.indexOf(from),end=source.indexOf(to,start+1);
  assert.ok(start>=0&&end>start,from);
  return source.slice(start,end);
}
const drain=()=>new Promise(done=>setImmediate(done));
function fixture() {
  const pools=[],timers=new Map(),files=new Map(),released=[],status={},hooks={};
  const host={status,dataUrl:null,contextUrl:null,gaveBack:false,Blob,AbortController,
    console:{warn(){}},here:x=>x,window:{addEventListener(k,f){hooks[k]=f}},
    setTimeout(f,ms){assert.equal(ms,6000);timers.set(f,ms);return f},clearTimeout(f){timers.delete(f)},
    URL:{createObjectURL(blob){const id='blob:'+files.size;files.set(id,blob);return id},
      revokeObjectURL(id){assert.ok(files.has(id));assert.ok(!released.includes(id));released.push(id)}},
    async fetch(path,{signal}){
      const ok=body=>({ok:true,json:async()=>body});
      if(path.endsWith('/sky.json'))return ok({words:[['海岸','かいがん']],counts:{}});
      if(path.endsWith('/sky-sem.json'))return ok({sem:[]});
      assert.ok(path.endsWith('/sky-context.json'));
      if(!path.includes('original'))return ok({});
      return new Promise(done=>pools.push({signal,reply:(body={})=>done(ok(body)),fail:()=>done({ok:false,status:503})}));
    }};
  const code=between('function joinSkyData(', 'const status = (window.')+
    between('async function json(', '/** The moment')+
    between('const FILES_WAIT_MS =','/** What the page under the first screen')+
    '\n({joinedData,readingOptions,dropJoined})';
  const api=runInNewContext(code,host);
  return {...api,pools,timers,files,released,status,
    pagehide:persisted=>hooks.pagehide({persisted}),
    expire:async()=>{assert.equal(timers.size,1);[...timers.keys()][0]();await drain()}};
}
const page={sentences:[[0,-1,'海岸を歩く。','']],links:[['海岸',0,0,2,0]],grammar:[]};

test('real street and stars can open on the core before the optional join',async()=>{
  assert.match(source,/styleSheet\('kyoto\/kyoto\.css'\), joinedData\(true\)/);
  assert.match(source,/\.\.\.readingOptions\(standing\)/);
  assert.match(source,/function leaveStanding\(\) \{\s*releaseReader\?\.\(\)/);
  assert.match(source,/gaveBack = true;\s*dropJoined\(\)/);
  const f=fixture();await f.joinedData(true);
  const street=f.readingOptions('kyoto');
  assert.equal(street.contextNow(),null);
  assert.equal(f.pools.length,1);assert.equal(f.files.size,1);
  const gate=f.joinedData(false);
  await f.expire();await gate;assert.match(f.status.context,/^pending:/);
  f.pools[0].reply(page);
  const joined=await street.contextReady;
  assert.equal(joined,street.contextNow());assert.equal(f.status.context,'joined');
  assert.equal(joined.sentences[0][1],page.sentences[0][2]);
  assert.equal(joined.wordSent[0][0],0);
  assert.equal(f.files.size,1,'no context blob round trip for the street');
  f.dropJoined();assert.equal(street.contextNow(),null);assert.deepEqual(f.released,['blob:0']);
});

test('a late join follows the newest mount only, with a single shared blob',async()=>{
  const f=fixture();await f.joinedData(true);
  const first=f.readingOptions('star7');await f.expire();
  await f.joinedData(true);const obsolete=f.readingOptions('kyoto');
  await f.joinedData(true);const live=f.readingOptions('star7');
  assert.equal(await first.contextReady,null);assert.equal(await obsolete.contextReady,null);
  assert.equal(f.pools.length,1);f.pools[0].reply(page);
  const url=await live.contextReady;assert.equal(url,'blob:1');assert.equal(obsolete.contextNow(),null);
  const data=JSON.parse(await f.files.get(url).text());assert.deepEqual(data.wordSentAt[0],[[0,2]]);
  const street=f.readingOptions('kyoto');assert.equal((await street.contextReady).sentences.length,1);
  assert.equal(await f.readingOptions('star7').contextReady,url);
  assert.equal(f.readingOptions('one').contextUrl,url);
  f.pagehide(true);assert.equal(f.files.size,2);assert.deepEqual(f.released,[]);
  f.pagehide(false);f.dropJoined();assert.deepEqual(f.released.sort(),['blob:0','blob:1']);
});

test('failed and rejected joins stay empty until a deliberate remount retries',async()=>{
  for(const reject of [job=>job.fail(),job=>job.reply({sentences:[[3,-1,'abc','']]})]){
    const f=fixture();await f.joinedData(true);const first=f.readingOptions('kyoto');
    reject(f.pools[0]);assert.equal(await first.contextReady,null);
    assert.match(f.status.context,/^left out:/);assert.equal(f.files.size,1);
    await drain();assert.equal(f.pools.length,1);assert.equal(f.timers.size,0);
    await f.joinedData(true);assert.equal(f.pools.length,2);
    const live=f.readingOptions('kyoto');f.pools[1].reply(page);
    assert.equal((await live.contextReady).sentences.length,1);assert.equal(f.files.size,1);
    f.dropJoined();
  }
});

test('retired loads cannot publish a late join or retire a replacement URL',async()=>{
  const f=fixture();await f.joinedData(true);const old=f.readingOptions('kyoto');
  f.dropJoined();assert.equal(f.pools[0].signal.aborted,true);
  assert.equal(await old.contextReady,null);assert.deepEqual(f.released,['blob:0']);
  await f.joinedData(true);
  f.pools[0].reply(page);await drain();
  assert.equal(f.status.context,'loading');assert.equal(f.files.size,2);
  const current=f.readingOptions('star7');f.pools[1].reply(page);const url=await current.contextReady;
  assert.equal(url,'blob:2');assert.equal(f.timers.size,0);
  assert.deepEqual(f.released,['blob:0']);f.dropJoined();
  assert.deepEqual(f.released.sort(),['blob:0','blob:1','blob:2']);
});
