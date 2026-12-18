import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as engine from '../../prototypes/corridor/decks/player/engine.js';
const read=name=>readFileSync(new URL('../../prototypes/corridor/'+name,import.meta.url),'utf8');
const player=read('decks/player/mount.js'), host=read('corridor.js');
const no=()=>{};
const snip=(text,a,b)=>{
 const start=text.indexOf(a),stop=text.indexOf(b,start+a.length);
 assert.ok(start>=0&&stop>start,a);return text.slice(start,stop);
};
const source=snip(player,'function startSession(', '/** the close')+
 '\n'+snip(player,'async function render(main,','/** due count')+
 '\n({render,startSession,settle})';
const hostStart=snip(host,'      autoStart: entry?.autoStart,','      presentation: deckPresentation,');
const deck={id:'n2',words:['話','駅','絵','村'].map((term,i)=>({id:'w'+i,term,reading:'よみ'+i,cards:[{id:'q'+i}]}))};
const index=engine.indexDeck(deck);
function scene(){
 const instant=Date.parse('2026-12-19T00:00:00Z');
 class Clock extends Date { constructor(...args){super(...(args.length?args:[instant]));}static now(){return instant;} }
 const state=engine.emptyState(deck.id);
 const card=(state,delta)=>({state,due:new Date(instant+delta).toISOString()});
 state.cards.q0=card(2,-100);
 state.cards.q1=card(1,-200);
 state.cards.q2=card(3,10000);
 const ui={screen:'home',queue:[]},prefs=[];
 const storage={getItem:()=>null};
 const scope={...engine,Date:Clock,ctx:null,ui,mountRequest:0,pendingStart:null,keyBound:true,scheduler:{},
   el:()=>({dataset:{},append:no,isConnected:true,addEventListener:no}),ensureCss:no,hostOf:()=>null,glossFor:no,
   loadDeck:async()=>({deck,index}),loadState:()=>({state}),prefsFor:()=>({mode:'self',newPerDay:5}),
   storePrefs:p=>prefs.push(p),wireDeckHold:no,onDown:no,go:s=>{ui.screen=s},paint:no,
   wantTokens:no,restorePresentation:no,isSharedStudyMode:()=>false,document:{fonts:{ready:Promise.resolve()}},
   requestAnimationFrame:fn=>fn(),window:{addEventListener:no,removeEventListener:no}};
 const api=runInNewContext(source,scope);
 const open=(mode,freshLevel,owner=storage)=>{
   const entry=mode===undefined?null:{autoStart:mode,freshLevel};
   const options=runInNewContext('({'+hostStart+'})',{entry,bi:()=>true});
   return api.render({append:no},{...options,deckId:'n2',storage:owner});
 };
 return {api,ui,state,prefs,scope,open};
}
for(const level of ['N1','N2','N5',''])test('Local due sitting at '+(level||'All')+' preserves the learning step and only admits matching stock',async()=>{
 const {api,ui,state,prefs,open}=scene(),before=JSON.stringify(state);
 await open('due',level);
 const expected=(level&&level!=='N2')?['q1','q0']:['q1','q0','q3'];
 assert.equal(JSON.stringify(state),before);
 assert.equal(ui.screen,'study');
 assert.deepEqual([...ui.queue],expected);
 assert.equal(prefs.length,1);
 for (let i=1;i<=2;i++) {
   ui.pos++;
   if(i===1) state.cards.q1.due='2026-12-20T00:00:00Z';
   api.settle();
   assert.equal(ui.queue[ui.pos],expected[i]);
   assert.equal(ui.early,false);
 }
 assert.equal(state.log.length,0);
 if(expected.length===2)assert.equal(ui.pause.canEarly,true);
});
for(const level of ['N1','N2',''])test('A stale local due offer cannot auto-open a new card at '+(level||'All'),async()=>{
 const {ui,state,prefs,open}=scene();
 state.groupsOff=[];
 delete state.cards.q1;delete state.cards.q0;
 await open('due',level);
 assert.equal(ui.screen,'home');assert.equal(ui.queue.length,0);
 assert.equal(prefs.length,0);
});
test('Explicit ordinary decks and matching new study still work. A stale mismatch stays at home',async()=>{
 const {api,ui,state,open}=scene();state.cards={};
 await open(true,'N1');
 assert.equal(ui.screen,'home');assert.equal(ui.queue.length,0);
 await open(true,'N2');
 assert.equal(ui.screen,'study');assert.equal(ui.queue.length,4);
 await open(false);
 assert.equal(ui.screen,'home');
 api.startSession();
 assert.equal(ui.queue.length,4);
});
for(const revealed of [false,true])test('Interrupted local '+(revealed?'answer':'front')+' remains exact through render and re-entry',async()=>{
 const {ui,prefs,open}=scene();
 await open(true,'N2');ui.revealed=revealed;
 const old=ui.queue,shown=ui.shown;
 await open(undefined);await open('due','N1');await open(true,'N2');
 assert.equal(ui.queue,old);assert.equal(ui.shown,shown);
 assert.equal(ui.revealed,revealed);assert.equal(prefs.length,1);
});
test('A second render awaiting the same local deck preserves the captured level',async()=>{
 const {ui,open}=scene();
 await Promise.all([open('due','N1'),open(undefined)]);
 assert.deepEqual([...ui.queue],['q1','q0']);
});

test('A switched local store cannot inherit the prior answer when it also has reviews',async()=>{
 const {ui,open}=scene();
 await open(true,'N2');ui.revealed=true;
 const original=ui.queue;
 await open('due','N1',{getItem:()=>null});
 assert.equal(ui.screen,'study');
 assert.equal(ui.revealed,false);assert.notEqual(ui.queue,original);
 assert.deepEqual([...ui.queue],['q1','q0']);
});
test('An unreadable local ledger cannot authorize a fresh start',async()=>{
 const {ui,prefs,scope,open}=scene();
 scope.loadState=()=>({state:engine.emptyState('n2'),notice:'read failed'});
 await open(true,'N2');
 assert.equal(ui.screen,'home');assert.equal(ui.queue.length,0);
 assert.equal(prefs.length,0);
});
test('Explicit deck choice can still start from the home page after due-only study',async()=>{
 const {api,ui,state,open}=scene();
 await open('due','N1');
 assert.deepEqual([...ui.queue],['q1','q0']);
 state.cards={};
 await open(false);
 api.startSession();
 assert.equal(ui.screen,'study');assert.equal(ui.queue.length,4);
});
