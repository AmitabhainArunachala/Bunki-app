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
  const anchors=new WeakMap();
  let epoch=1,loads=0,access;
  const service=createPublicExamples({
    dictionary:()=>({r:reading,p:'名詞'}),generation:()=>epoch,
    permitted:()=>flags.open,passage:id=>id===article.id?article:null,discoverable:()=>flags.allowed,
    hydrate:p=>p,indexedBody:edit.indexedBody,openArchive:()=>true,
    async fetchFile(path) {
      assert.ok(path.startsWith('data/'));
      seen.push(path);
      if(!flags.online)throw Error('offline');
      const text=files.get(path.slice(5));
      return {ok:!!text,text:async()=>text};
    },
    label:p=>p.title,creditLabel:s=>s.name,inflate,
    mark:(row,p)=>row.tokens.forEach((t,i)=>anchors.set(t,[p.id,row.start+i])),
    async openLibrary(){
      loads++;
      if(edit.oneFailure&&loads===1)throw Error('temporary interruption');
      return {createExampleLibrary:hooks=>{
        access=hooks;
        const allowToken=(tokens,i,id)=>{
          if(id!==undefined)assert.equal(id,article.id);
          if(tokens.length===article.tokens.length)assert.equal(id,article.id);
          return hooks.allowToken(tokens,i,id);
        };
        return createExampleLibrary({...hooks,allowToken},{owners:hash(print(meta)),shelf:hash(print(listing))});
      }};
    },
  });
  return {article,flags,seen,service,anchors,access:()=>access,loads:()=>loads,advance:()=>epoch++};
}
import {createPublicExamples} from '../modules/public-examples.mjs';

test('one cold request, two pools, marked source occurrence and a separate alternate',async()=>{
  const f=fixture(), {service:d}=f, raw=print(f.article);
  assert.equal(f.loads(),0);
  assert.equal(d.status(form),'cold');
  await Promise.all([d.ensure(form),d.ensure(form)]);
  assert.equal(f.loads(),1);
  assert.equal(d.status(form),'ready');
  const rows=d.find(form,20);
  assert.equal(rows.length,4);
  assert.ok(rows.every(r=>r.reading===reading));
  const row=rows.find(r=>r.passage==='public'&&r.targetOffset===2);
  assert.deepEqual(f.anchors.get(row.tokens[2]),['public',2]);
  assert.equal(rows.find(r=>r.sid===0).credit.attribution,'Credit 0');
  assert.equal(d.alternate(form)[0].reading,'あす');
  assert.ok(f.seen.every(path=>!path.includes(form)));
  row.tokens[0].s='X';
  assert.equal(print(f.article),raw);
  assert.equal(d.find(form,20).some(r=>r.tokens[0].s==='X'),false);
  f.flags.allowed=false;
  assert.deepEqual(d.find(form,20),[]);
  assert.equal(d.status(form),'cold');
});
test('captioned examples verify the original text and retain the displayed tokens and live attribution',async()=>{
  let original, shown;
  const f=fixture({indexedBody:p=>print(p.tokens)===shown ? original : null});
  original=structuredClone(f.article);
  f.article.tokens[1]=inflate(token('も','も','助詞'));
  f.article.text=f.article.text.replace('と','も');
  shown=print(f.article.tokens);
  const d=f.service;
  await d.ensure(form);
  assert.equal(d.status(form),'ready');
  const row=d.find(form,20).find(r=>r.passage==='public'&&r.targetOffset===2);
  assert.equal(row.tokens[1].s,'も');
  assert.deepEqual(f.anchors.get(row.tokens[2]),['public',2]);
  f.article.attribution='altered';
  await d.retry(form);
  assert.equal(d.status(form),'partial');
  assert.ok(!d.find(form,20).some(r=>r.passage==='public'));
  f.article.attribution=original.attribution;
  f.article.tokens[1].s='changed';
  await d.retry(form);
  assert.equal(d.status(form),'partial');
  assert.ok(!d.find(form,20).some(r=>r.passage==='public'));
});

test('reader evidence is checked and a review has its own route',async()=>{
  const f=fixture(),d=f.service;
  await d.ensure(form);
  const node={id:form,from:{passage:'public',index:4}};
  assert.equal(d.ready(form,node),false);
  await d.ensure(form,node);
  assert.ok(d.find(form,8,node).some(r=>r.index===4));
  assert.equal(d.status(form,{id:form,from:{passage:'public',index:900}}),'unavailable');
  const filter=d.forAnswer(t=>t.r==='あす',{reading:'あす',seq:'1',status:'available'});
  assert.equal(d.ready(form,null,filter),false);
  await d.ensure(form,null,filter);
  const rows=d.find(form,10,null,filter);
  assert.ok(rows.length && rows.every(r=>r.reading==='あす'&&r.fit==='exact'));
  assert.equal(d.status(form,{id:form,reading:'あす'}),'cold');
  f.advance();
  assert.equal(d.status(form),'cold');
});
test('no private, imported, retired or unverified evidence is queried',async()=>{
  const f=fixture(),d=f.service;
  const node={id:form,from:{passage:'public',index:0}};
  for(const flag of ['imported','hidden','personal','libraryCandidate','private']){
    f.article[flag]=true;
    assert.deepEqual(await d.ensure(form,node),[]);
    delete f.article[flag];
  }
  f.flags.open=false;
  assert.deepEqual(await d.ensure(form),[]);
  assert.deepEqual(f.seen,[]);
  assert.equal(f.loads(),0);
});
test('service load and partial network failures recover explicitly, without a reload',async()=>{
  const f=fixture({oneFailure:true}),d=f.service;
  assert.deepEqual(await d.ensure(form),[]);
  assert.equal(d.status(form),'partial');
  f.flags.online=false;
  assert.deepEqual(await d.retry(form),[]);
  assert.equal(d.status(form),'partial');
  f.flags.online=true;
  assert.ok((await d.retry(form)).length);
  assert.equal(d.status(form),'ready');
  assert.equal(f.loads(),2);
});
test('article date filter uses complete source text and paragraph boundaries, bank uses full row',async()=>{
  const f=fixture(),d=f.service;
  await d.ensure(form);
  const hooks=f.access();
  const ts=[token('7'),token('月','つき'),token('。')].map(inflate);
  Object.assign(f.article,{text:'7月。',tokens:ts,paras:[]});
  assert.equal(hooks.allowToken(ts,1,'public'),false);
  f.article.paras=[1];
  assert.equal(hooks.allowToken(ts,1,'public'),true);
  assert.equal(hooks.allowToken(ts,1),false);
  assert.equal(hooks.allowToken(ts,1,'unknown'),false);
  assert.equal(hooks.eligible('public',{pool:'original',archive:true}),false);
  assert.equal(hooks.eligible('public',{pool:'share_alike',archive:false}),false);
});
