import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const app=readFileSync(new URL('../../prototypes/corridor/modules/study-host.mjs',import.meta.url),'utf8');
const source=['nextDeckSitting','todayDeckDoor'].map(n=>{const i=app.indexOf('function '+n+'(');return app.slice(i,app.indexOf('\n}',i)+2)}).join('\n');
async function visit(summary,{quiet=true,leave=false,detach=false,blank=false}={}){
 const calls=[];
 const el=()=>({dataset:{},isConnected:true,append(){},insertBefore(){},addEventListener(t,fn){this[t]=fn}});
 const ctx={DOJO_DECKS:blank?[]:[{id:'shared-grammar',ja:'文法',en:'grammar'}],window:{},el,tx:(a,b)=>b,sharedStudyActive:()=>!blank,openDeck:(id,opts)=>calls.push(opts.autoStart),localStorage:{}};
 if(quiet)ctx.S={view:'tray'};
 const make=runInNewContext(source+'\ntodayDeckDoor',ctx);
 const door=make(async()=>({summary:async()=>summary}),()=>calls.push('choose'),quiet?()=>calls.push('quiet'):undefined);
 if(leave)ctx.S.view='shelf';
 if(detach)door.isConnected=false;
 await new Promise(r=>setImmediate(r));door.click();return calls;
}
const row={authority:'shared-v4',due:0,everyDue:0,fresh:1,total:1,lastReviewedAt:100};
test('prior two-argument and pending card behavior are independent of a new optional observer',async()=>{
 assert.deepEqual(await visit({...row,pendingAttemptAt:123},{quiet:false}),['resume']);
 assert.deepEqual(await visit({...row,due:1},{quiet:false}),['due']);
 assert.deepEqual(await visit({...row,pendingAttemptAt:123,due:1,everyDue:1}),['resume']);
 assert.deepEqual(await visit({...row,due:1}),['due']);
});
test('never invite while due elsewhere, unconfirmed, stale, or detached',async()=>{
 for(const r of [null,undefined,{},false,{...row,everyDue:1},{...row,due:NaN},{...row,due:-2}]){
  assert.equal((await visit(r)).includes('quiet'),false);
 }
 for(const state of [{leave:true},{detach:true},{blank:true,leave:true}])assert.equal((await visit(row,state)).includes('quiet'),false);
 assert.deepEqual(await visit(row),['quiet',true]);
 assert.deepEqual(await visit(null,{blank:true}),['quiet','choose']);
});

// Exercise both authorities through the shipping Today room. Keep local review
// rows and delayed paired summaries separate. No device storage or scheduler.
import {isSharedDeck} from '../../prototypes/corridor/shared-study-content.mjs';
const corridorBase=new URL('../../prototypes/corridor/',import.meta.url);
const mobile=readFileSync(new URL('corridor.js',corridorBase),'utf8');
const drift=readFileSync(new URL('modules/drift.mjs',corridorBase),'utf8');
function declaration(text,name) {
  const start=text.indexOf('\nfunction '+name+'('), end=text.indexOf('\n}',start);
  assert.ok(start>=0 && end>start,name);
  return text.slice(start,end+2);
}
const room=[
  mobile.match(/^const srsKey = [^\n]+/m)[0],mobile.match(/^const DOJO_DECKS = [^\n]+/m)[0],
  declaration(mobile,'isSharedHostClosed'),declaration(mobile,'todayQueue'),
  declaration(app,'sharedStudyActive'),source,declaration(drift,'renderTodayLine'),
  declaration(mobile,'pageLightDoor'),declaration(mobile,'renderTray')
].join('\n');
const quiet={authority:'shared-v4',due:0,everyDue:0,pendingAttemptAt:0,fresh:0,total:0};
const due={...quiet,due:1,everyDue:1,total:1};
const resume={...quiet,pendingAttemptAt:123};
async function tray({paired=true,local='due',rows={},swap,phase='summary'}={}) {
  const asked=[],opened=[];
  const empty=()=>null;
  function el(tag,cls='',textContent='') {
    const events={};
    return {tag,cls,textContent,dataset:{},children:[],setAttribute(){},
      get isConnected(){return this===main||!!this.parent?.isConnected;},
      get lastChild(){return this.children.at(-1);},
      append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}},
      insertBefore(n,a){n.parent=this;this.children.splice(this.children.indexOf(a),0,n);},
      after(n){n.parent=this.parent;const c=this.parent.children;c.splice(c.indexOf(this)+1,0,n);},
      replaceChildren(...nodes){this.children=[];this.append(...nodes);},
      addEventListener(type,handler){events[type]=handler;},click(){events.click?.({detail:1});},
      find(id){if(this.id===id)return this;for(const child of this.children){const hit=child.find(id);if(hit)return hit;}}
    };
  }
  const main=el('main'),blank=()=>el('div'),now=Date.now();
  const S={view:'tray',stack:[],navigationReturns:[],stats:{},suspended:{},
    taken:[{t:'word',id:'空',ts:now-90*86400000}],
    srs:{'word:空':{state:local==='learn'?1:2,due:new Date(now+(local==='later'?1:-1)*86400000).toISOString()}}};
  const preserved=JSON.stringify(S);
  let release;
  const wait=new Promise(resolve=>{release=resolve;});
  const player={async summary(id){
    asked.push(id);
    await wait;
    if(Object.hasOwn(rows,id))return rows[id];
    if(!paired)return {due:0,total:0};
    return isSharedDeck(id)||id==='shared-grammar'?quiet:{authority:'unmapped',due:0,total:0};
  }};
  const ctx={
    S,el,render:empty,queueMicrotask,URLSearchParams,location:{search:''},isSharedDeck,
    bunkiSharedStudyHost:paired?{}:undefined,__BUNKI_SHARED_INTENT_BRIDGE__:{},
    localStorage:{'bunki-cloze:n2':'{}'},isSharedStudyUrlActive:()=>false,
    loadDeckPlayer:async()=>{if(phase==='load')await wait;return player;},
    openDeck:(id,opts)=>opened.push([id,opts.autoStart]),
    recordEpoch:7,recordReady:epoch=>epoch===ctx.recordEpoch,recordViewSurface:()=>()=>true,
    personalHost:null,learningSourceVisit:null,
    scheduler:true,srsCore:null,srsReviewsDoneToday:()=>0,srsReviewsPerDay:()=>local==='held'?0:20,
    dayKey:()=>'day',srsNewCards:a=>a,srsNewPerDay:()=>5,srsWordRests:()=>false,srsForecast:()=>({}),
    ROOM_NAMES:{rooms:{tray:['今日','Today']}},tx:(_,en)=>en,biLabel:el,learningLevel:{value:'N5'},
    todayWordOfDay:empty,todayReadPick:empty,todayScene:blank,todayDateline:empty,levelPicker:blank,
    requestAnimationFrame:empty,todaySecondsPerCard:empty,todayUnfinished:empty,renderTodayRecord:blank,
    renderTodayDetail:()=>({section:blank(),body:blank()}),deckCounts:blank,renderDeckTable:empty,
    renderDeckDoors:empty,renderSrsPrefs:empty,aiKey:empty,renderSentencePracticeLibrary:empty,
    recordSizeNudge:empty,renderSavedLists:empty,renderReadingPlaces:blank,renderRecordNotes:blank,
    renderPortRow:empty,renderNoteDoor:empty
  };
  runInNewContext('globalThis.window=globalThis;\n'+room+'\nrenderTray(main);',Object.assign(ctx,{main}));
  const deck=main.find('today-study-deck'), ready=deck?._bunkiTodayReady;
  await new Promise(resolve=>setImmediate(resolve));
  if(swap && phase==='summary')assert.ok(asked.length,'test crossed the summary boundary');
  if(swap && phase==='load')assert.equal(asked.length,0);
  if(phase!=='click')swap?.(ctx);
  release();
  await ready;
  if(phase==='click')swap?.(ctx);
  assert.equal(JSON.stringify(S),preserved);
  const line=main.find('page-light-fresh'),review=main.find('review-start');
  return {asked,opened,deck,line,review};
}
test('Today checks the queue this installation can actually serve',async()=>{
  for(const local of ['due','learn','held','later']){
    const shared=await tray({local});
    assert.ok(shared.asked.includes('shared-grammar')&&shared.asked.includes('kotoba-mine'));
    assert.equal(shared.review,undefined);
    assert.ok(shared.line?.isConnected && !shared.line.disabled,local);
    const old=await tray({paired:false,local});
    assert.equal(!!old.line,local==='later',local);
    assert.equal(old.review.disabled,['held','later'].includes(local));
  }
});
test('mapped due and pending cards retain priority across grades and a hidden legacy review',async()=>{
  for(const [rows,expect] of [[{n1:due},['n1','due']],[{n1:due,'shared-grammar':resume},['shared-grammar','resume']]]){
    const x=await tray({rows});
    assert.equal(x.line,undefined);
    x.deck.click();
    assert.deepEqual(x.opened,[expect]);
  }
  const elsewhere=await tray({rows:{n1:{...quiet,everyDue:1}}});
  assert.equal(elsewhere.line,undefined);
});
test('a missing or unbound paired deck cannot certify a quiet queue',async()=>{
  for(const bad of [null,{due:0,authority:'shared-v4-unbound'},{...quiet,authority:'unmapped'},
    {due:0,authority:'shared-v4'},{due:0,everyDue:0}]){
    const x=await tray({local:'later',rows:{n2:bad}});
    assert.equal(x.line,undefined,JSON.stringify(bad));
  }
});
for(const [name,paired,swap] of [
  ['attach',false,c=>{c.bunkiSharedStudyHost={};}],
  ['detach',true,c=>{delete c.bunkiSharedStudyHost;}],
  ['replace',true,c=>{c.bunkiSharedStudyHost={};}],
  ['change bridge',true,c=>{c.__BUNKI_SHARED_INTENT_BRIDGE__={};}],
  ['close',true,c=>{c.bunkiSharedStudyHost.closed=()=>true;}],
  ['depart',true,c=>{c.recordEpoch++;}],
  ['start preview',false,c=>{c.location.search='?sharedStudy=preview';}]
])test('Today discards delayed queue actions on '+name,async()=>{
  const opts={paired,swap,local:'later'};
  const loading=await tray({...opts,phase:'load'});
  assert.equal(loading.asked.length,0);
  assert.equal(loading.line,undefined);
  const settling=await tray(opts);
  assert.equal(settling.line,undefined);
  for(const phase of ['summary','click']){
    const x=await tray({...opts,phase,rows:{n2:due}});
    if(phase==='click')assert.equal(x.deck.dataset.stageDeck,'n2');
    else assert.equal(x.deck.dataset.stageDeck,undefined);
    x.deck.click();
    assert.deepEqual(x.opened,[]);
  }
});
