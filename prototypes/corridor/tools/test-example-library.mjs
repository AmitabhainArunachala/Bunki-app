import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createExampleLibrary, exampleRequestKey} from '../modules/example-library.mjs';
import {exampleIndexFile,exampleIndexShard} from '../modules/example-evidence.mjs';
import {shelfArticleMaterial,shelfIndexFile,shelfHashShard,SHELF_MANIFEST,SHELF_POOLS} from '../modules/shelf-evidence.mjs';

const hash = s => createHash('sha256').update(s).digest('hex');
const print = JSON.stringify;
const form='明日', reading='あした', base={form,reading};
const roots='share_alike/example-links/', bank='proprietary_safe/examples/s-00.json';
const inflate=([s,b,r,c,p,f])=>({s,b,r,c:!!c,p,f:f.map(([t,r])=>r?{t,r}:{t})});
const token=(s,r=s,p='名詞')=>[s,s,r,1,p,[[s,r]]];
function fixture(edit={}) {
  const t=token(form,reading), alt=token(form,'あす'), period=['。','。','',0,'補助記号',[['。']]];
  const rows=[
    [[alt,token(edit.duplicate?'と':'も',edit.duplicate?'と':'も','助詞'),t,period],'First',0],
    [[token('また'),alt,period],'',1],
    [[token('いよいよ'),t,period],'Second',2],
  ];
  const pin='synthetic', files=new Map(), seen=[];
  const common={v:1,pin,count:3,per:3,bankHash:hash('synthetic'),packs:[hash(print(rows))]};
  const book={...common,shard:exampleIndexShard(form),kanaBlocks:{},
    owners:{[form]:[['1',reading,[0,1]],['1','あす',[0,1]],['1','みょうにち',[1]]]},
    rows:{[form]:[[0,2,form,'1',reading,[0,1],null,0],[1,1,form,'1','あす',[0,1],null,1],
      [2,1,form,'1',reading,[0],0,2]]}};
  if (edit.sameLine) {
    rows[0]=[[t,period],'First',0]; rows[1]=[[alt,period],'',1];
    book.rows[form][0][1]=book.rows[form][1][1]=0;
  }
  if (edit.unlisted) { rows[2][2]=3; book.rows[form][2][7]=3; }
  if(edit.recoverSeventh) {
    const more=book.rows[form]; rows.length=more.length=0;
    for(let i=0;i<7;i++){
      rows.push([[token('も','も','助詞'),t,period],'Line '+i,2]);
      more.push([i,i===6 ? 1 : 0,form,'1',reading,[0],0,2]);
    }
  }
  Object.assign(book,{count:rows.length,per:rows.length,packs:[hash(print(rows))]});
  Object.assign(common,{count:book.count,per:book.per,packs:book.packs});
  if(edit.multiple){
    const m=edit.multiple,per=3, keys=[],more=book.rows[form];
    more.length=0;
    for(let i=0;i<m;i++){
      const set=Array.from({length:per},()=>[[token('も','も','助詞'),t,period],'Bank',2]);
      const bytes=print(set);keys.push(hash(bytes));
      files.set(bank.replace('s-00','s-'+String(i).padStart(2,'0')),bytes);
    }
    for(let pos=0;pos<per;pos++)for(let i=0;i<m;i++)
      more.push([i*per+pos,i===m-1&&pos===per-1?1:0,form,'1',reading,[0],0,2]);
    for(const obj of [common,book])Object.assign(obj,{count:m*per,per,packs:keys});
  }
  const meta={...common,evidenceVersion:2,sources:[0,1,2].map(k=>({attribution:'Credit '+k,licence:'test',url:'',name:'source'+k})),
    files:Array.from({length:16},(_,i)=>({file:'lex-'+String(i).padStart(2,'0')+'.json',bytes:Buffer.byteLength(print(book)),sha256:hash(print(book))}))};
  files.set(roots+'lex-manifest.json',print(meta));files.set(roots+exampleIndexFile(form),print(book));if(!edit.multiple)files.set(bank,print(rows));
  const article={id:'public',file:'public.json',pool:'original',source:'bunki-original-reading-catalog',licence:'test',title:'Public',
    attribution:'credit',text:'明日と明日。明日。',tokens:[alt,token('と','と','助詞'),t,period,t,period].map(inflate)};
  const shard=shelfHashShard(form);
  const listing={v:1,pin,shards:32,docs:[['public',0,0,hash(shelfArticleMaterial(article))]],hashes:[]};
  for(const [i,pool] of SHELF_POOLS.entries()){
    const body=print({v:1,shard,pin,pool,rows:i?{}:{[form]:[[reading,null,null,'token','名詞',0,[0,0,2,0,4,0]]]}});
    files.set(shelfIndexFile(pool,form),body);listing.hashes.push({[shard]:hash(body)});
  }
  files.set(SHELF_MANIFEST,print(listing));
  const flags={online:true,allowed:true,open:true};
  const source=createExampleLibrary({
    async loadText(path){seen.push(path);if(!flags.online)throw Error('offline');return files.get(path);},
    eligible:id=>flags.allowed&&id===article.id,permitted:()=>flags.open,
    loadArticle:()=>article, label:p=>p.title,creditLabel:s=>s.name,inflate,...edit,
  },{owners:hash(print(meta)),shelf:hash(print(listing))});
  return {article,seen,flags,files,lookup:source.resolve};
}

test('cold result has exact reading, spelling, credit and the second occurrence in the same line',async()=>{
  const f=fixture({translate:(id,r,s)=>id===1&&s.name==='source1'?'Another':''});
  const before=print(f.article);
  const [a,b]=await Promise.all([f.lookup(base),f.lookup({...base,preferred:{passage:'public',index:4}})]);
  assert.ok(a.complete&&b.complete);
  assert.deepEqual(a.exact.map(r=>[r.passage||r.sid,r.targetOffset]),[['public',2],['public',0],[0,2],[2,1]]);
  assert.equal(b.exact[0].index,4);
  assert.equal(a.exact[2].credit.attribution,'Credit 0');
  assert.equal(a.alternate.length,1);
  assert.equal(a.alternate[0].reading,'あす');assert.equal(a.alternate[0].en,'Another');
  assert.equal(a.alternate[0].translated,true);
  assert.equal(new Set(f.seen).size,f.seen.length);
  assert.ok(!f.seen.some(path=>path.includes(form)||path.includes(reading)));
  assert.equal(before,print(f.article));
  a.exact[2].tokens[2].s='changed';
  assert.equal((await f.lookup(base)).exact[2].tokens[2].s,form);
});
test('a bank line whose source the manifest does not list is withheld and marks the result incomplete',async()=>{
  const f=fixture({unlisted:true});
  const out=await f.lookup(base);
  assert.equal(out.complete,false);
  assert.deepEqual(out.exact.map(r=>[r.passage||r.sid,r.targetOffset]),[['public',2],['public',0],[0,2]]);
});
test('the learner’s selected sequence and sense cannot widen while waiting',async()=>{
  const f=fixture();
  assert.deepEqual((await f.lookup({...base,seq:'2'})).exact,[]);
  const answer=await f.lookup({...base,sense:{seq:'1',k:0},purpose:'sense'});
  assert.deepEqual(answer.exact.map(row=>row.sid),[2]);assert.deepEqual(answer.alternate,[]);
  assert.deepEqual((await f.lookup({...base,purpose:'reading'})).alternate,[]);
  assert.deepEqual((await f.lookup({...base,purpose:'sense',seq:'1',sense:1})).exact,[]);
  assert.notEqual(exampleRequestKey(base),exampleRequestKey({...base,sense:0}));
  assert.notEqual(exampleRequestKey(base),exampleRequestKey({...base,seq:'1'}));
  assert.equal(exampleRequestKey({...base,reading:'アシタ'}),exampleRequestKey(base));
});
test('invalid requests, private sources, and retired jobs do not reach the transport',async()=>{
  const f=fixture();
  for(const bad of [{seq:''},{seq:'1',sense:{seq:'3',k:1}},{senseBase:1},{purpose:'sense'},{reading:''},
    {imported:true},{userGenerated:true},{personalHost:true},{preferred:{private:true}}]){
    assert.equal(exampleRequestKey({...base,...bad}),null);
    assert.deepEqual((await f.lookup({...base,...bad})).exact,[]);
  }
  const controller=new AbortController();
  controller.abort();assert.deepEqual((await f.lookup(base,{signal:controller.signal})).exact,[]);
  f.flags.open=false;assert.deepEqual((await f.lookup(base)).exact,[]);
  assert.deepEqual(f.seen,[]);
});
test('verification before display, damaged package isolated, next visit retries',async()=>{
  for(const key of [roots+'lex-manifest.json',roots+exampleIndexFile(form),SHELF_MANIFEST,shelfIndexFile('original',form),bank]){
    const f=fixture(),old=f.files.get(key);
    f.files.set(key,old.replaceAll('明日','別字').replaceAll('synthetic','damaged').replaceAll('Credit','altered'));
    const first=await f.lookup(base);
    assert.equal(first.complete,false,key);
    if(key.startsWith(roots))assert.equal(first.exact.length,0);
    if(key===bank)assert.ok(first.exact.every(row=>!row.bank));
    if(key.includes('shelf-links'))assert.ok(first.exact.every(row=>row.bank));
    f.files.set(key,old);
    const fixed=await f.lookup(base);
    assert.equal(fixed.complete,true,key);assert.equal(fixed.exact.length,4);
  }
  const f=fixture(); f.flags.online=false;
  assert.equal((await f.lookup(base)).complete,false);
  f.flags.online=true;assert.equal((await f.lookup(base)).exact.length,4);
});
test('a new visibility policy, changed body, or revoked owner wins even during the final translation',async()=>{
  for(const what of ['hide','change','revoke']){
    const f=fixture({translate(){
      if(what==='hide')f.flags.allowed=false;
      if(what==='change')f.article.tokens[0].s='other';
      if(what==='revoke')f.flags.open=false;
    }});
    const result=await f.lookup(base);
    assert.equal(result.exact.some(r=>r.passage),false);
    assert.equal(result.complete,false);
    if(what==='revoke')assert.deepEqual([...result.exact,...result.alternate],[]);
  }
  const g=fixture({allowToken:()=>false});
  assert.deepEqual((await g.lookup(base)).exact,[]);
});
test('repeated Japanese prefers the article with an address over its bank copy',async()=>{
  const f=fixture({duplicate:true});
  const out=await f.lookup(base);
  assert.equal(out.exact.length,3);
  assert.equal(out.exact[0].passage,'public');
  assert.equal(out.exact[0].targetOffset,2);
  assert.equal(out.exact.some(row=>row.sid===0),false);
});
test('shelf access is revalidated after pending translations even when coarse eligibility stays true',async()=>{
  for(const changes of [{private:true},{hidden:true},{published:false},{personal:true},{imported:true},{libraryCandidate:{}}]){
    const x=fixture({translate(){Object.assign(x.article,changes);return 'Again';}});
    const out=await x.lookup(base);
    assert.equal(out.complete,false);
    assert.equal(out.exact.some(row=>row.passage),false);
    assert.ok(out.exact.some(row=>row.bank));
  }
});
test('owners can mutate returned rows without changing the article, the bank or a later resolution',async()=>{
  const a=fixture(), old=print(a.article);
  const b=await a.lookup(base);
  b.exact[0].tokens[2].s='改';b.exact[1].tokens[0].f[0].r='かい';
  assert.equal(print(a.article),old);
  assert.equal((await a.lookup(base)).exact[0].tokens[2].s,form);
  let mutate=true;
  const f=fixture({inflate(t){const result=inflate(t);if(mutate){t[0]='改';t[5][0][0]='改';}return result;},
    translate(i,r,s){r[0][0][0]='改';s.attribution='changed';return 'Again';}});
  assert.equal((await f.lookup(base)).complete,true);mutate=false;
  const next=await f.lookup(base);
  assert.ok(next.complete);
  assert.equal(next.exact[2].tokens[2].s,form);
  assert.equal(next.alternate[0].credit.attribution,'Credit 1');
});
test('a real row after six bad offsets remains reachable',async()=>{
  const a=fixture({recoverSeventh:true});
  const data=await a.lookup(base);
  assert.equal(data.complete,false);
  assert.deepEqual(data.exact.filter(x=>x.bank).map(x=>[x.sid,x.targetOffset]),[[6,1]]);
});
test('equal print can host a deliberate contrast, never a free answer in a test',async()=>{
  const a=fixture({sameLine:true});
  const result=await a.lookup(base);
  assert.ok(result.complete);
  assert.ok(result.exact.some(x=>x.reading===reading&&x.tokens.map(t=>t.s).join('')==='明日。'));
  assert.deepEqual(result.alternate.map(x=>[x.sid,x.reading]),[[1,'あす']]);
  assert.deepEqual((await a.lookup({...base,purpose:'reading'})).alternate,[]);
});
test('a changed shelf stamp is incomplete, a structurally identical replacement still works',async()=>{
  const x=fixture();x.article.title='changed after publication';
  const bad=await x.lookup(base);
  assert.equal(bad.complete,false);assert.equal(bad.exact.some(x=>x.passage),false);
  const y=fixture({translate(){y.article.tokens=JSON.parse(print(y.article.tokens));return 'Again';}});
  const result=await y.lookup(base);
  assert.ok(result.complete);assert.equal(result.exact.filter(x=>x.passage).length,2);
  const z=fixture({translate(){z.article.tokens[2].f[0].r='changed';}});
  const altered=await z.lookup(base);
  assert.equal(altered.complete,false);assert.equal(altered.exact.some(x=>x.passage),false);
});
test('late privacy, scope and authorization changes discard both sets',async()=>{
  const req={...base};
  const x=fixture({translate(){req.private=true;return 'Again';}});
  assert.deepEqual(await x.lookup(req),{complete:false,exact:[],alternate:[]});
  const y=fixture({beginShelf:async()=>{throw Error('archive absent');}});
  const result=await y.lookup(base);
  assert.equal(result.complete,false);assert.equal(result.exact.length,4);
});
test('visibility and source labels see metadata only, never writable package data',async()=>{
  const calls=[],labels=[];
  const f=fixture({
    eligible(id,options) {
      calls.push(Object.keys(options).sort());
      if(options.tokens) options.tokens[2].s='改';
      options.pool='changed';return id==='public';
    },
    label(metadata) {
      labels.push(Object.keys(metadata).sort());
      if(metadata.tokens) metadata.tokens[2].s='変';
      metadata.title='Changed';return 'Reader';
    },
  });
  const old=print(f.article),result=await f.lookup(base);
  assert.equal(old,print(f.article));
  assert.ok(calls.length&&labels.length);
  for(const k of calls)assert.deepEqual(k,['archive','pool']);
  for(const k of labels)assert.deepEqual(k,['id','sourceLabel','title']);
  assert.equal(result.complete,true);assert.equal(result.exact.length,4);
});
test('pack I/O remains bounded even with interleaved damaged references and a late valid hit',async()=>{
  for(const n of [5,12,13]) {
    const f=fixture({multiple:n});
    const result=await f.lookup(base);
    assert.equal(result.complete,false);
    const visits=f.seen.filter(k=>k.startsWith('proprietary_safe/examples/s-'));
    assert.equal(visits.length,Math.min(12,n));assert.equal(visits.length,new Set(visits).size);
    assert.deepEqual(result.exact.filter(r=>r.bank).map(r=>r.sid),n>12?[]:[n*3-1]);
  }
});
