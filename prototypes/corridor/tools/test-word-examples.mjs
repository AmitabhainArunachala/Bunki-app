import test from 'node:test';
import assert from 'node:assert/strict';
import {createWordExamples,exampleQuality} from '../modules/word-examples.mjs';

const word='明日', kana='あした';
const t=(s,r=s)=>({s,b:s,r,c:true,f:[{t:s,r}]});
function sample(reading=kana,sense=0,seq='7',source='bank') {
  const tokens=[t(word,reading==='あす'?kana:'あす'),t('より'),t(word,reading),t('の'),t('話'),t('。')];
  return {seq,reading,sense,tokens,targetOffset:2,fit:'exact',
    ...(source==='bank'?{bank:true,en:'Talk about tomorrow.'}:{passage:source,start:0,index:2})};
}
const offer=(q,values={})=>({complete:true,exact:[sample(q.reading,q.sense??0,q.seq??'7')],
  alternate:q.purpose==='example'&&q.reading!=='あす'?[{...sample('あす'),fit:'alternate'}]:[],...values});
function setup(resolver=async q=>offer(q)){
  const log=[], state={session:1,time:0,active:true,p:{id:'pub',tokens:sample().tokens}};
  const port=createWordExamples({generation:()=>state.session,defaultEntry:()=>({reading:kana}),
    allowed:()=>state.active,article:id=>id==='pub'?state.p:null,now:()=>state.time,
    mark:(row,origin)=>{assert.equal(origin,state.p);row.tag=true;},
    resolve:(q,ok)=>{log.push(q);return resolver(q,ok,state);}});
  return {log,state,port};
}
test('same form needs a separate address by sound, sequence, sense, chosen occurrence and use',async()=>{
  const {port:p,log}=setup(),a={id:word,reading:kana};
  await Promise.all([p.ensure(word,a),p.ensure(word,{...a,reading:'アシタ'})]);
  assert.equal(log.length,1);
  const qs=[{...a,reading:'あす'},{...a,seq:'8'},{...a,sense:{seq:'7',k:0}},
    {...a,from:{passage:'pub',index:0}},{...a,from:{passage:'pub',index:2}}];
  for(const q of qs){assert.equal(p.ready(word,q),false);assert.deepEqual(p.find(word,2,q),[]);await p.ensure(word,q);}
  assert.equal(log.length,6);
  assert.deepEqual(log.slice(4).map(q=>q.preferred.index),[0,2]);
  assert.equal(p.find(word,1,qs[0])[0].reading,'あす');
  assert.equal(p.find(word,1,qs[1])[0].seq,'8');
  assert.equal(p.find(word,1,qs[2])[0].sense,0);
  assert.equal(p.alternate(word,a)[0].reading,'あす');
  assert.deepEqual(p.alternate(word,qs[2]),[]);
  const row=p.find(word,1,a)[0];row.tokens[2].f[0].r='別';
  assert.equal(p.find(word,1,a)[0].tokens[2].f[0].r,kana);
});
test('assessment uses its own reading at the exact offset without alternates or a new meaning',async()=>{
  const {port:p,log}=setup();await p.ensure(word);
  const answer={status:'available',reading:'あす',seq:'9'};
  const test=p.forAnswer(t=>t.r==='あす',answer);
  assert.equal(p.ready(word,null,test),false);
  assert.deepEqual(p.find(word,1,null,test),[]);
  const data=await p.ensure(word,null,test);
  assert.equal(data.length,1);assert.equal(log.at(-1).purpose,'reading');
  assert.notEqual(data[0].tokens[0].r,'あす');
  assert.equal(data[0].tokens[data[0].targetOffset].r,'あす');
  assert.equal(data[0].seq,'9');assert.equal(data[0].reading,'あす');
  const wrong=p.forAnswer(t=>t.r==='あす',{...answer,reading:kana});
  await p.ensure(word,null,wrong);
  assert.deepEqual(p.find(word,1,null,wrong),[]);
  const missing=p.forAnswer(()=>true,{status:'mismatch'});
  assert.deepEqual(await p.ensure(word,null,missing),[]);
});
test('a clean first result cannot leak across a changed article, switched record or retired job',async()=>{
  let release;
  const {port:p,state}=setup(async q=>{await new Promise(r=>{release=r;});return offer(q);});
  const job=p.ensure(word);await Promise.resolve();
  assert.equal(p.status(word),'pending');state.session++;release();
  assert.deepEqual(await job,[]);assert.equal(p.ready(word),false);
  const q={id:word,reading:kana};
  const pending=p.ensure(word,q);await Promise.resolve();q.reading='あす';release();
  assert.deepEqual(await pending,[]);assert.equal(p.ready(word),false);
  state.active=false;assert.deepEqual(await p.ensure(word),[]);
  assert.equal(p.status(word),'unavailable');
});
test('shelf and its live citation must still agree on every reuse',async()=>{
  for (const change of [p=>p.hidden=true,p=>p.tokens[0].r='へん',p=>p.url='elsewhere',p=>p.libraryCandidate={},
    p=>p.private=true,p=>p.published=false,p=>p.licence='other',p=>p.attribution='edited',
    p=>p.title='new',p=>p.source='elsewhere',p=>p.file='new',p=>p.pool='other']){
    const {port:p,state}=setup(async q=>offer(q,{exact:[sample(kana,0,'7','pub')]}));
    await p.ensure(word);
    assert.equal(p.find(word,1)[0].tag,true);
    change(state.p);
    assert.deepEqual(p.find(word,1),[]);
    assert.deepEqual(p.alternate(word),[]);
    assert.equal(p.ready(word),false);
  }
});
test('private, unavailable, malformed and mismatched asks cannot widen into spelling-only lookup',async()=>{
  const {port:p,log}=setup();
  for(const q of [{seq:'0'},{seq:0},{sense:{seq:'7',k:-1}},{unresolved:true},{readerChoice:{}},{personalHost:true},
    {id:'明後日'},{seq:'5',sense:{seq:'7',k:1}},{from:{passage:'mine',index:1}},{userGenerated:true},
    {reading:'not kana'},{imported:true},{libraryCandidate:{}}]){
    assert.deepEqual(await p.ensure(word,q),[]);assert.deepEqual(p.find(word,1,q),[]);
  }
  assert.equal(log.length,0);
});
test('failure settles, retry is explicit, transport order cannot outrank a complete natural line',async()=>{
  let n=0;
  const bad=sample();bad.tokens[0].s='「';
  const good=sample();good.tokens[0].s='きょう';
  const {port:p,state}=setup(async q=>{if(!n++)throw Error('offline');return offer(q,{exact:[bad,good]});});
  assert.deepEqual(await p.ensure(word),[]);assert.equal(p.ready(word),true);
  assert.equal(p.status(word),'partial');assert.equal(n,1);
  assert.deepEqual(await p.ensure(word),[]);assert.equal(n,1);
  assert.ok(exampleQuality(good)>exampleQuality(bad));
  await p.retry(word);assert.equal(n,2);
  assert.equal(p.find(word,1)[0].tokens[0].s,'きょう');
  assert.ok(p.hasBankLine(word,good.tokens.map(t=>t.s).join('')));
  state.session++;assert.equal(p.hasBankLine(word,good.tokens.map(t=>t.s).join('')),false);
});

test('even two early incomplete alternates cannot crowd out a later complete line',async()=>{
  const other=first=>{
    const r=sample('あす');r.fit='alternate';r.tokens[0].s=first;return r;
  };
  const rows=[other('「'),other('『'),other('きょう')];
  assert.ok(exampleQuality(rows[2])>exampleQuality(rows[0]));
  const {port:p}=setup(async q=>offer(q,{alternate:rows}));
  const result=await p.ensure(word);
  assert.equal(p.status(word),'ready');
  assert.equal(result.length,3);
  assert.equal(result[1].tokens[0].s,'きょう');
  assert.equal(p.alternate(word).length,2);
  assert.equal(p.alternate(word)[0].tokens[0].s,'きょう');
  assert.equal(p.find(word,8).length,1);
  assert.equal(rows[0].tokens[0].s,'「');
});

test('a malformed occurrence never reuses or creates a general entry',async()=>{
  const {port:p,log}=setup();
  const ask=async()=>{
    for (const passage of ['pub','other',null,'',7,' a ']) {
      for (const i of ['2',1.5,-1,null,undefined,NaN,6,Number.MAX_SAFE_INTEGER+1]) {
        const q={from:{passage,index:i}};
        assert.equal(p.status(word,q),'unavailable');
        assert.deepEqual(await p.ensure(word,q),[]);
        assert.deepEqual(p.find(word,1,q),[]);
        assert.deepEqual(p.alternate(word,q),[]);
      }
    }
    for(const from of [{passage:'pub'},{index:0},{index:1,passage:' '}]){
      assert.deepEqual(await p.ensure(word,{from}),[]);
    }
  };
  await ask();assert.equal(log.length,0);
  await p.ensure(word);await ask();assert.equal(log.length,1);
  assert.equal(p.status(word),'ready');assert.equal(p.find(word,1).length,1);
});

test('irrelevant alternates do not turn a successful assessment or sense lookup into a retry',async()=>{
  const alt={...sample('あす'),fit:'alternate'};
  const {port:p,log,state}=setup(async q=>offer(q,{alternate:[alt]}));
  const m=p.forAnswer(t=>t.r===kana,{status:'available',reading:kana,seq:'7'});
  for(const [node,matches] of [[null,m],[{sense:{seq:'7',k:0}},null]]) {
    const n=log.length;
    assert.equal((await p.ensure(word,node,matches)).length,1);
    assert.equal(p.status(word,node,matches),'ready');
    state.time+=6500;
    assert.equal((await p.ensure(word,node,matches)).length,1);
    assert.equal(log.length,n+1);
  }
});

test('retired replies are not even inspected, including after the new generation has fetched',async()=>{
  let resume,retiredReads=0;
  const {port:p,state,log}=setup(async q=>{
    if(resume)return offer(q);
    await new Promise(r=>{resume=r;});
    const reply=offer(q);
    return {get exact(){retiredReads++;return reply.exact;},get alternate(){retiredReads++;return reply.alternate;},complete:true};
  });
  const stale=p.ensure(word);await Promise.resolve();
  state.session++;
  assert.equal((await p.ensure(word))[0].reading,kana);
  resume();assert.deepEqual(await stale,[]);
  assert.equal(retiredReads,0);assert.equal(log.length,2);assert.equal(p.status(word),'ready');
  assert.equal(p.find(word,1)[0].reading,kana);
});
