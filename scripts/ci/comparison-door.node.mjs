import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {prepareReadingLight} from '../../prototypes/corridor/modules/reading-light.mjs';
const read=p=>readFileSync(new URL('../../prototypes/corridor/'+p,import.meta.url),'utf8');
const js=read('corridor.js');
const code=name=>{
 const i=js.indexOf('function '+name+'(');assert.ok(i>=0,name);
 return js.slice(i,js.indexOf('\n}',i)+2);
};
const river='bunki-graded-n3-river',essay='bunki-essay-n2-creator-god',book='bunki-graded-n4-bookshop';
function model({search=false,word='橋',reading='はし',passage=river,index=97}={}){
 const catalog=[river,essay,book].map(id=>JSON.parse(read('data/articles/'+id+'.json')));
 const key=JSON.parse(read('data/encounter-index.json'));
 const node={t:'word',id:word,reading,...(search?{}:{from:{passage,index}})};
 let fetches=0,prepares=0,loads=0;
 const control={};
 const D={passages:catalog,libraryDiscoverable:p=>p.visible!==false};
 const S={view:search?'search':'reader',stack:[node],navigationReturns:[]};
 const ctx={S,D,recordEpoch:1,personalHost:false,learningSourceVisit:false,
   normalizeReadingKey:r=>r,recordReady:e=>ctx.recordEpoch===e,ensureArticle:async row=>{loads++;return row},
   fetch:async url=>{fetches++;assert.equal(url,'data/encounter-index.json');return {ok:true,json:async()=>key}}};
 vm.runInNewContext('const comparisonOffers=new WeakMap();\n'+code('pageLightSource')+'\n'+code('bindComparisonDoor'),ctx);
 const fixture=()=>{
   const door={compareLevel:control.level,style:{setProperty(k,v,p){assert.equal(p,'important');this[k]=v},removeProperty(k){delete this[k]}}};
   const sheet={contains:c=>c===door};
   const src=ctx.pageLightSource(node,reading);
   if (src) ctx.bindComparisonDoor(sheet,door,node,src,reading,async()=>{
     prepares++;
     if(control.hold)await control.hold;
     return {prepareReadingLight(input){
       assert.equal(input.getEvidence,undefined);assert.equal(input.intent,'compare');
       (control.checked ||= []).push(input.level);
       return prepareReadingLight(input);
     }};
   });
   return {sheet,door,start(){door.isConnected=sheet.isConnected=true;return sheet.offerComparison?.();},
    remove(){door.isConnected=sheet.isConnected=false}};
 };
 return {ctx,S,D,node,catalog,control,fixture,stats:()=>[fetches,prepares,loads]};
}
test('a prebuilt and a mounted word differ. A real pair is present from both entry paths',async()=>{
 for(const search of [false,true]){
   const x=model({search}),a=x.fixture();
   assert.equal(a.door.hidden,true);await a.sheet.offerComparison();
   assert.deepEqual(x.stats(),[0,0,0]);await a.start();
   assert.equal(a.door.hidden,false);assert.equal(a.door.available(),true);
   assert.ok(x.stats()[2]>=2);
   a.remove();const next=x.fixture();const resumed=next.start();
   assert.equal(next.door.hidden,false,'available immediately on Back');await resumed;
   assert.equal(x.stats()[1],1);
   x.catalog[1].visible=false;
   assert.equal(next.door.available(),false);assert.equal(next.door.hidden,true);
 }
});
test('no alternate, private, disabled or broken routes cannot offer a comparison',async()=>{
 for (const search of [false,true]){
  const x=model({search,word:'古本',reading:'ふるほん',passage:book,index:6});
  assert.equal(x.catalog[2].tokens[6].b,'古本');const a=x.fixture();await a.start();assert.equal(a.door.hidden,true);
 }
 for (const key of ['private','personal','personalHost','imported','userGenerated','libraryCandidate']){
  const x=model();x.node[key]=true;await x.fixture().start();assert.deepEqual(x.stats(),[0,0,0]);
 }
 for(const block of [x=>x.S.review={pending:true},x=>x.S.navigationReturns.push({view:'review'}),
    x=>x.ctx.learningSourceVisit={},x=>x.ctx.recordEpoch++,x=>x.S.stack.push({...x.node}),x=>x.S.view='dojo']){
  const x=model(),a=x.fixture();block(x);await a.start();assert.equal(a.door.hidden,true);assert.deepEqual(x.stats(),[0,0,0]);
 }
 const y=model({search:true});y.ctx.fetch=async()=>{throw Error('offline')};const d=y.fixture();await d.start();
 assert.equal(d.door.hidden,true);
});
test('a late public proof can cross a redraw, never a different owner, reading or entry',async()=>{
 for(const replace of ['redraw','owner','reading','entry','tokens','catalog']){
  const x=model();let release;
  x.control.hold=new Promise(done=>{release=done});
  const a=x.fixture(),first=a.start();a.remove();
  const b=x.fixture(),second=b.start();assert.equal(x.stats()[1],1);
  if(replace==='owner') x.ctx.recordEpoch++;
  if(replace==='reading') x.node.from.index=1;
  if(replace==='entry') x.S.stack=[{...x.node}];
  if(replace==='tokens') x.catalog[0].tokens[97].b='水';
  if(replace==='catalog') x.D.passages=x.catalog.slice();
  release();await Promise.all([first,second]);assert.equal(a.door.hidden,true);
  assert.equal(b.door.hidden,replace!=='redraw');
 }
});
test('Compare preflight and redraw reuse only the same level for a word', async () => {
  const x=model();
  x.control.level='N5';
  const a=x.fixture();
  await a.start();
  assert.equal(a.door.available(), true);
  assert.deepEqual(x.control.checked,['N5']);
  const redraw=x.fixture();
  assert.equal(a.sheet.offerComparison.accepts(redraw.sheet.offerComparison),true);
  await redraw.start();
  assert.deepEqual(x.control.checked,['N5']);
  x.control.level='N1';
  const next=x.fixture();
  assert.equal(a.sheet.offerComparison.accepts(next.sheet.offerComparison),false);
  await next.start();
  assert.equal(next.door.available(),true);
  assert.deepEqual(x.control.checked,['N5','N1']);
});
test('a changed stop retires a late comparison proof even for the same source', async () => {
  const x=model();
  let release;
  x.control.hold=new Promise(done=>{release=done});
  x.control.level='N1';
  const old=x.fixture(), first=old.start();
  x.control.level='N5';
  const latest=x.fixture(), second=latest.start();
  release();
  await Promise.all([first,second]);
  assert.deepEqual(x.control.checked,['N1','N5']);
  assert.equal(old.door.hidden,true);
  assert.equal(latest.door.available(),true);
});
test('both deferred navigation and the real mounted entry enforce the offer',()=>{
 assert.match(code('pageLightDoor'),/door\.available\(\)/);
 assert.match(code('renderWordNode'),/bindComparisonDoor\(sheet, compare, node, lightSource, shownReading\)/);
 assert.match(code('mountPageEffects'),/sheet\.offerComparison\?\.\(\)/);
});
