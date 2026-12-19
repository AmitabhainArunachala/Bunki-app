// Source checks run with the two generated Bunki core modules. The site check
// compares their identities and also runs these cases against the sealed build.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const site=resolve(process.env.KAIRO_SITE_DIR || 'prototypes/corridor');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const api = await import(pathToFileURL(resolve(site, 'source-inbox.mjs')));
const [a,b,c] = [1,2,3].map(n => '80000000-0000-4000-8000-00000000000' + n);
const now = '2026-12-18T03:00:00.000Z';
const phrase='港の𠮷野さんはか\u3099っこうへ。\n', text=phrase.repeat(64);
const make=(id=a,value=text)=>api.createSourceCapture({id,capturedAt:now,title:'島の手紙',url:'',text:value});
const fixture=()=>{
  const state={row:null,live:true,full:false,writes:0};
  const storage={getItem:()=>state.row,setItem:(_,v)=>{if(state.full)throw Error('quota');state.row=v;state.writes++;},
    removeItem:()=>{state.row=null;state.writes++;}};
  const bind=(capture=make(),databaseName='synthetic')=>api.sourceReadingPlace({
    storage,databaseName,assertCurrent:()=>state.live
  },capture);
  return {state,bind};
};
const target=phrase.length*37, point={token:{index:target,length:1},band:380};
test('same characters on 64 lines never require a text search or saved quote',()=>{
  const {state,bind}=fixture(), place=bind();
  assert.equal(place.save(1808,point),true);
  assert.deepEqual(bind().read(1808),point);
  const row=JSON.parse(state.row);
  assert.deepEqual(row,{v:1,databaseName:'synthetic',sourceId:a,textSha256:sha(text),y:1808,band:380,token:point.token});
  assert.equal(bind().read(1807),null);
  assert.equal(bind().read(0),null);
  assert.equal(bind(make(b)).read(1808),null);
  assert.equal(bind(make(a,phrase.repeat(63)+'違う')).read(1808),null);
  assert.equal(bind(make(a,text.normalize('NFC'))).read(1808),null);
  assert.equal(bind(make(a,text.replace(/\n/gu,'\r\n'))).read(1808),null);
  assert.equal(bind(make(),'unrelated').read(1808),null);
  assert.equal(bind(make(),'unrelated').save(1808,point),false);
  assert.equal(bind(make(b)).save(1808,point),false);
  assert.equal(state.writes,1);
  assert.equal(bind().save(0,null),true);assert.equal(state.row,null);
});
test('DOM offsets may land in a cluster, durable tokens may not split it',()=>{
  const astral=text.indexOf('𠮷',target), kana=text.indexOf('か',target);
  for (const index of [astral,kana]) {
    const token={index,length:2};
    assert.deepEqual(api.sourceLineToken(text,index+1),token);
    const {bind,state}=fixture(), place=bind();
    assert.equal(place.save(2111,{token,band:350}),true);
    for (const bad of [{index:index+1,length:1},{index,length:1},{index,length:3},{index:-1,length:1},
      {index:text.length,length:1},{index:11.5,length:1},{index:text.indexOf('\n'),length:1}]) {
      assert.equal(place.save(2111,{token:bad,band:350}),false);
      assert.deepEqual(place.read(2111),{token,band:350});
    }
    assert.equal(state.writes,1);
  }
  assert.equal(api.sourceLineToken(' ',0),null);
  assert.equal(api.sourceLineToken('\ud800',0),null);
  assert.equal(api.sourceLineToken(text,text.length),null);
});
test('malformed, foreign or ambiguous rows are never used or overwritten',()=>{
  const {bind,state}=fixture(), place=bind();
  assert(place.save(2000,point));const ok=JSON.parse(state.row);
  for (const raw of ['{','x'.repeat(769),...[
    {v:2},{sourceId:b},{databaseName:'different'},{textSha256:sha('else')},{band:0},{band:900},{y:0},
    {token:{index:target,length:2}},{token:{...point.token,quote:'港'}},{title:'unexpected'}
  ].map(change=>JSON.stringify({...ok,...change}))]) {
    state.row=raw;assert.equal(place.read(2000),null);
    assert.equal(place.save(2000,point),false);assert.equal(place.save(0,null),false);
    assert.equal(state.row===raw,true);
  }
  assert.equal(state.writes,1);
});
test('quota, a withdrawn owner and a new binding cannot update the line',()=>{
  const {bind,state}=fixture(), place=bind();
  assert(place.save(1800,point));const before=state.row;state.live=false;
  assert.equal(place.read(1800),null);assert.equal(place.save(1900,point),false);
  assert.equal(place.save(0,null),false);assert.equal(before===state.row,true);
  state.live=true;state.full=true;
  assert.equal(place.save(1900,point),false);assert.equal(place.read(1900),null);
  assert.equal(before===state.row,true);
  const revoked=api.sourceReadingPlace({databaseName:'synthetic',assertCurrent:()=>state.live,
    storage:{getItem:()=>{state.live=false;return before;},setItem:()=>{state.writes++;}}},make());
  assert.equal(revoked.read(1800),null);state.live=true;
  assert.equal(revoked.save(1900,point),false);assert.equal(state.writes,1);
});
test('v1 capture and v5 immutable anchor survive independent line changes',()=>{
  const legacy=api.acceptSourceCapture(null,make()), legacyBytes=sha(JSON.stringify(legacy));
  const anchor={id:c,sourceId:a,textSha256:sha(text),token:{index:0,length:1}};
  const exact=api.addSourceAnchor(legacy,anchor), original=sha(JSON.stringify(exact));
  const {bind}=fixture(), place=bind(api.selectSourceCapture(exact,a));
  assert(place.save(1850,point));assert(place.save(3020,{...point,token:{index:target+1,length:1}}));
  assert.equal(sha(JSON.stringify(legacy)),legacyBytes);
  assert.equal(sha(JSON.stringify(exact)),original);
  assert.deepEqual(api.resolveSourceAnchor(exact,c),{status:'exact',sourceId:a,textSha256:sha(text),token:anchor.token});
  assert.equal(api.sourceReadingPlace({},api.createSourceCapture({id:b,capturedAt:now,title:'',url:'https://source.invalid/',text:''})),null);
});
