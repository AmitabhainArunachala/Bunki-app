// No browser, storage or engine. Exercise the live room declarations under
// independently ordered inputs. The fake element models identity, not pixels.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {setImmediate} from 'node:timers/promises';
import {atLevel,createLearningLevel} from '../../prototypes/corridor/modules/learning-level.mjs';
const source=path=>readFileSync(new URL('../../prototypes/corridor/'+path,import.meta.url),'utf8');
const app=source('corridor.js'),host=source('modules/study-host.mjs');
const block=(a,b)=>{
  const i=app.indexOf(a),j=app.indexOf(b,i);
  assert.ok(i>=0&&j>i,a);
  return app.slice(i,j);
};
function declarations(code,names){
 return names.split(' ').map(n=>{
  const i=code.indexOf('function '+n+'('),j=code.indexOf('\n}',i);
  assert.ok(i>=0&&j>i,n);
  return code.slice(i,j+2);
 }).join('\n');
}
const code=[
 block('const learnUpdates =','function learnTestCounts('),
 block('const deckSummaryPending =','let learnStageAsked'),
 declarations(app,'learnTestCounts studyHallDoors mockLengthsRow renderDojoDecks deckBegun'),
 declarations(host,'renderLearnStage nextDeckSitting levelSitting deckSittingButton'),
].join('\n');
const el=(tag,cls='',text='')=>{
 const names=new Set(cls.split(' ')),children=[],events={};
 const n={tag,children,childNodes:children,dataset:{},style:{setProperty(){}},isConnected:true,
  classList:{add:k=>names.add(k),remove:k=>names.delete(k),replace(a,b){if(names.delete(a))names.add(b)}},
  get textContent(){return text+children.map(c=>c.textContent).join('');},
  set textContent(v){text=v;children.splice(0);},
  get firstElementChild(){return children[0];},setAttribute(){},
  append(...parts){for(const node of parts){children.push(node);node.parentNode=n;}},
  prepend(node){children.unshift(node);node.parentNode=n;},
  insertBefore(node,before){const i=children.indexOf(before);assert.ok(i>=0);children.splice(i,0,node);node.parentNode=n;},
  remove(){const a=n.parentNode.children;a.splice(a.indexOf(n),1);n.isConnected=false;},
  replaceWith(node){n.parentNode.insertBefore(node,n);n.remove();},isEqualNode:()=>false,
  contains:x=>x===n||children.some(c=>c.contains(x)),all:()=>[n,...children.flatMap(c=>c.all())],
  matches:q=>q==='select.learning-level'?tag==='select':q[0]==='.'&&names.has(q.slice(1)),
  closest:q=>n.matches(q)?n:n.parentNode?.closest(q),
  querySelectorAll:q=>n.all().slice(1).filter(x=>q==='#study-hall .dojo-deck[data-deck]'?x.dataset.deck:x.matches(q)),
  querySelector:q=>n.querySelectorAll(q)[0]??null,addEventListener:(k,f)=>{events[k]=f;},fire:k=>events[k]?.(),
 };
 return n;
};
const blank=()=>({authority:'shared-v4',words:5,due:0,everyDue:0,total:0,lastReviewedAt:0,fresh:0,pendingAttemptAt:0});
const request=()=>{
 let resolve,reject;
 const promise=new Promise((a,b)=>{resolve=a;reject=b;});
 return {promise,resolve,reject};
};
function room(view='dojo',level='N5'){
 const main=el('main'),frames=[],asks=[],calls=[],index=request(),catalog=request();
 const learningLevel=createLearningLevel(null);learningLevel.choose(level);
 const document={querySelector:q=>q==='#app > main'?main:null,activeElement:el('outside'),createTextNode:s=>el('text','',s),createDocumentFragment:()=>el('fragment')};
 const mock=el('span','study-door-sub','Opening'),tests=el('section','learn-tests');
 if(view==='tests')main.append(mock,tests);
 const query=main.querySelector;let press=false,land;
 main.querySelector=q=>q===':active'?press:q.includes('mock')?mock:q==='#tests-hall .learn-tests'?tests:
   q==='#study-hall .dojo-decks'?query('.dojo-decks'):query(q);
 const decks=['n2','n1','senmon','kotoba-master','shared-grammar'].map(id=>({id,ja:id,en:id}));
 const state={view,taken:[],lists:{},srs:{}};
 const ctx=vm.createContext({
   D:{},S:state,el,document,window:{scrollY:0,bunkiSharedStudyHost:{}},recordEpoch:1,
   learningLevel,atLevel,levelPicker:()=>el('select','learning-level'),nextLevelLesson:()=>null,
   tx:(a,b)=>b,bi:()=>true,render:()=>assert.fail('a late response replaced the room'),placesLayout:()=>true,
   afterPressLands:f=>{land=f;},requestAnimationFrame:f=>frames.push(f),flowText:(node,v)=>{node.textContent=v;},
   todayDateline:()=>'',roomName:()=>['学ぶ','Learn'],learnHead:()=>el('h2'),guidedPracticeOffer:()=>null,
   sharedStudyActive:()=>true,speakAvailable:()=>false,openAssessmentDoor(){},
   DOJO_DECKS:decks,LEARN_STAGE_DECKS:decks.slice(0,3).map(d=>[d.id,d.ja,d.en]),
   deckSummaries:{},dojoMoreOpen:false,OWN_LOOKUP_DECKS:['kotoba-master'],deckWordsBegun:()=>1,
   openDeck:(id,mode)=>calls.push([id,mode?.autoStart]),loadDeckPlayer:async()=>({summary:id=>{
     const d={...request(),id};asks.push(d);return d.promise;
   }}),
   assessmentOpening:false,assessmentCatalog:null,ensureMockIndex:async()=>{ctx.D.mock=await index.promise;},
   loadAssessmentCatalog:async()=>{ctx.assessmentCatalog=await catalog.promise;},
 });
 vm.runInContext(code,ctx);
 return {ctx,main,state,mock,tests,index,catalog,document,frames,asks,calls,
    flush(){assert.equal(frames.length,1);frames.shift()();},
    async arrive(id,payload){const d=asks.find(q=>q.id===id);assert.ok(d,id);d.resolve(payload);await setImmediate();},
    press(){press=true;},release(){press=false;land();}};
}
for(const change of ['host','bridge','epoch','grade','reject']){
 test('An old summary cannot win after '+change,async()=>{
  const r=room(),s=r.ctx;
  s.learnDeckSummary('n2');s.learnDeckSummary('n2');await setImmediate();
  assert.equal(r.asks.length,1);
  if(change==='host')s.window.bunkiSharedStudyHost={};
  if(change==='bridge')s.window.__BUNKI_SHARED_INTENT_BRIDGE__={};
  if(change==='epoch')s.recordEpoch++;
  if(change==='grade'||change==='reject')s.retireDeckSummary('n1');
  s.learnDeckSummary('n2');await setImmediate();
  assert.equal(r.asks.length,2);
  if(change==='reject')r.asks[0].reject(new Error('retired'));else r.asks[0].resolve({due:41});
  await setImmediate();
  assert.equal(s.learnDeckSummary('n2'),null);assert.equal(r.frames.length,0);
  r.asks[1].resolve({due:3});await setImmediate();
  assert.equal(s.learnDeckSummary('n2').due,3);assert.equal(r.asks.length,2);
 });
}
test('A failed summary can be retried without losing an in-flight successor',async()=>{
 const r=room(),s=r.ctx;
 s.learnDeckSummary('n2');await setImmediate();
 r.asks[0].reject(new Error('offline'));await setImmediate();
 assert.equal(s.learnDeckSummary('n2'),null);s.learnDeckSummary('n2');await setImmediate();
 assert.equal(r.asks.length,2);r.asks[1].resolve({due:2});await setImmediate();
 assert.equal(s.learnDeckSummary('n2').due,2);
});
for(const selected of ['N5','N2','N1']){
 test('Late review promotion preserves order and the focused '+selected+' picker',async()=>{
  const r=room('dojo',selected),s=r.ctx;
  s.renderLearnStage(r.main,s.studyHallDoors(false));s.renderDojoDecks(r.main);
  const picker=r.main.querySelector('.learning-level'),list=r.main.querySelector('.dojo-decks');
  r.document.activeElement=picker;
  await setImmediate();
  const ids=()=>list.children.filter(n=>/^n[12]$/u.test(n.dataset.deck)).map(n=>n.dataset.deck);
  const initially=selected==='N5'?[]:[selected.toLowerCase()];
  assert.deepEqual(ids(),initially);
  await r.arrive('n1',{...blank(),pendingAttemptAt:9});
  await r.arrive('senmon',{...blank(),everyDue:7});
  r.press();r.flush();assert.deepEqual(ids(),initially);r.release();
  assert.equal(r.document.activeElement,picker);assert.equal(r.main.querySelector('.learning-level'),picker);
  assert.equal(r.main.querySelector('.learn-go-deck')?.dataset.stageDeck,'n1');
  assert.deepEqual(ids(),selected==='N2'?['n2','n1']:['n1']);
  await r.arrive('n2',{...blank(),everyDue:1,due:1,total:1});r.flush();
  assert.deepEqual(ids(),['n2','n1']);assert.equal(r.main.querySelector('.dojo-decks'),list);
  const button=r.main.querySelector('.learn-go-deck');
  button.fire('click');assert.deepEqual(r.calls,[['n1','resume']]);
  assert.equal(s.learningLevel.value,selected);assert.deepEqual(r.state.srs,{});
 });
}
test('A late queue total is not evidence of an off-level deck or a started card',async()=>{
 const r=room(),s=r.ctx;
 s.renderDojoDecks(r.main);await setImmediate();
 await r.arrive('n1',{...blank(),everyDue:2});
 await r.arrive('n2',{...blank(),pendingAttemptAt:11,authority:'shared-v4-unbound'});
 r.flush();
 assert.deepEqual(r.main.all().filter(n=>/^n[12]$/u.test(n.dataset.deck)),[]);
});
for(const first of ['catalog','index']){
 test('Tests retains the live grade when the '+first+' arrives first',async()=>{
  const r=room('tests','N5'),s=r.ctx;
  const rows=[['N5',12],['N1',91],['N1',110]].map(([level,durationMinutes])=>({level,durationMinutes,availability:{ready:true},mode:'full'}));
  s.learnTestCounts();
  const requests={catalog:()=>r.catalog.resolve({entries:rows}),index:()=>r.index.resolve([])};
  requests[first]();await setImmediate();r.flush();
  requests[first==='catalog'?'index':'catalog']();await setImmediate();r.flush();
  assert.match(r.mock.textContent,/1 mock test/);assert.match(r.mock.textContent,/12 min/);
  assert.doesNotMatch(r.mock.textContent,/91|110/);assert.match(r.tests.textContent,/12 min/);
  assert.equal(r.tests.querySelectorAll('.learn-lengths').length,1);
  s.learningLevel.choose('N3');s.updateLearnCounts();r.flush();
  assert.equal(r.tests.querySelectorAll('.learn-lengths').length,0);
  assert.doesNotMatch(r.mock.textContent,/12 min|1 mock test/);
 });
}
for(const change of ['room','epoch','detached']){
 test('No update touches the prior room after '+change,()=>{
  const r=room(),s=r.ctx;
  s.updateLearnCounts();
  if(change==='room')s.S.view='reader';
  if(change==='epoch')s.recordEpoch++;
  if(change==='detached')r.main.isConnected=false;
  r.flush();assert.equal(r.mock.textContent,'Opening');assert.deepEqual(r.calls,[]);
 });
}
