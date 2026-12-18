// All preference bytes, lessons, tabs and lifecycle signals are in-memory.
// Only source text is read. No browser or learner store is opened.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createLearningLevel, STOPS, storiesForLevel, atLevel } from '../modules/learning-level.mjs';

const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const app=source('corridor.js'), KEY='bunki-discovery-level-v1';
function between(code,start,end) {
  const a=code.indexOf(start), b=code.indexOf(end,a+start.length);
  assert.ok(a>=0 && b>a,start+' to '+end);
  return code.slice(a,b);
}
function shared(initial='N5') {
  const store={value:initial,writes:[],reads:[],deny:false,full:false};
  store.tab=()=>({
    getItem(key) {
      assert.equal(key,KEY);store.reads.push(key);
      if(store.deny)throw Error('private');
      return store.value;
    },
    setItem(key,value) {
      assert.equal(key,KEY);assert.ok(STOPS.includes(value));
      if(store.full)throw Error('full');
      store.writes.push(value);store.value=value;
    },
  });
  return store;
}

test('Choosing the same displayed N5 after a different tab chose N1 persists the real choice',()=>{
  const store=shared(),a=createLearningLevel(store.tab()),b=createLearningLevel(store.tab());
  a.choose('N1');assert.equal(b.mode,'N5');
  b.choose('N5');assert.equal(createLearningLevel(store.tab()).mode,'N5');
  assert.deepEqual(store.writes,['N1','N5']);
  assert.ok(a.refresh());assert.equal(a.mode,'N5');
  assert.equal(b.refresh(),false);
  assert.deepEqual(store.writes,['N1','N5']);
});

test('Inactive tabs observe the latest stop, including Auto, All and removal, without echoing it',()=>{
  const store=shared(),a=createLearningLevel(store.tab()),b=createLearningLevel(store.tab());
  const seen=[];b.subscribe(s=>seen.push(s.mode));
  b.suggest({level:'N3'});
  for(const mode of ['N4','N2','N1'])a.choose(mode);
  b.refresh();b.refresh();
  assert.deepEqual(seen,['N5','N1']);
  store.value='bad';assert.equal(b.refresh(),false);assert.equal(b.mode,'N1');
  store.value=null;assert.ok(b.refresh());assert.equal(b.value,'N3');
  a.choose('all');b.refresh();assert.equal(b.value,'');
  a.choose('auto');b.refresh();assert.equal(b.value,'N3');
  assert.deepEqual(store.writes,['N4','N2','N1','all','auto']);
});

test('A failed write holds the local selection until a fresh external choice or an explicit retry',()=>{
  const store=shared(),b=createLearningLevel(store.tab());
  store.full=true;b.choose('N2');assert.equal(b.mode,'N2');
  b.refresh();assert.equal(b.mode,'N2');
  store.deny=true;b.refresh();assert.equal(b.mode,'N2');
  store.deny=false;store.full=false;b.choose('N2');
  assert.deepEqual(store.writes,['N2']);
  store.full=true;b.choose('N3');store.value='N1';
  assert.ok(b.refresh());assert.equal(b.mode,'N1');
  assert.deepEqual(store.writes,['N2']);
});

test('A choice inside a notification cannot leave later readers on an older stop',()=>{
  const store=shared(),b=createLearningLevel(store.tab()),seen=[];
  b.subscribe(s=>{if(s.mode==='N1')b.choose('N4')});
  b.subscribe(s=>seen.push(s.mode));
  store.value='N1';b.refresh();
  assert.equal(seen.at(-1),'N4');
  assert.equal(store.value,'N4');
  assert.deepEqual(store.writes,['N4']);
});

const measured=[
  between(app,'const nonEmptyString =','\n'),
  between(app,'const KAGAMI_MODEL_VERSION =','/** One judged answer'),
  between(source('modules/drift.mjs'),'function kagamiBand()', 'function renderKagami('),
  between(source('modules/study-host.mjs'),'function learnerModel()', 'function learningContextRef('),
  between(app,'let lastLevelEvidence =','\n}\n').replace('export function','function')+'\n}',
  '({learnerModel,refreshLearningLevel})',
].join('\n');
for(const kind of ['obslog','revlog'])test('Auto rechecks replacement '+kind+' rows with the same timestamps and retries failures',()=>{
  const store=shared('auto'),learningLevel=createLearningLevel(store.tab());
  const sample=code=>Array.from({length:4},(_,i)=>kind==='obslog'
    ? [i+1,'lesson','word:'+code+'-'+i,3] : [i+1,'word:'+code+'-'+i,3]);
  const S={obslog:[],revlog:[],taken:[],[kind]:sample('N4')};
  const ctx={S,learningLevel,recordEpoch:1,meGoal:()=>null,lookup:id=>({jlpt:id.slice(0,2)}),
    allAssessmentEvidence:()=>({focus:[],priorities:{targets:[]}})};
  const {learnerModel,refreshLearningLevel}=vm.runInNewContext(measured,ctx);
  let reads=0,broken=false;
  ctx.learnerModel=()=>{reads++;if(broken)throw Error('transient');return learnerModel()};
  const check=code=>{
    assert.equal(learnerModel().bands.lexis.edge,code);
    refreshLearningLevel();assert.equal(learningLevel.value,code);
  };
  check('N4');check('N4');assert.equal(reads,1);
  S[kind]=sample('N5');check('N5');assert.equal(reads,2);
  S[kind]=sample('N4');broken=true;refreshLearningLevel();assert.equal(reads,3);
  broken=false;check('N4');check('N4');assert.equal(reads,4);
  assert.deepEqual(store.writes,[]);
});

// Run the real rail handlers and the lifecycle handlers in separate tabs.
// Stop at the beginning of the host's render so tests cannot mount the app.
const layer=source('drift-layer.js');
const target=vm.runInNewContext(between(source('tools/test-level-rail.mjs'),'function target()', 'function fixture()')+'target',{noop(){}});
const program=[
  measured,
  between(source('modules/learner.mjs'), 'const ME_GOAL_KEY =', '\n'),
  between(app,'let levelRefreshDue =',"  if (!personalHost) carryMountedWordGlyph();"),
  'recordRender(S.view,learningLevel.mode);}',
  between(layer,'let level=0;','let deck=buildDeck();'),
  between(layer,'const lvlEl=document.getElementById("lvl")','function tideChange(){'),
  'function tideChange(){decks.push(buildDeck())}',
  between(layer,'function lvlSet(ix,commit){','// ---- hint ----'),
  'bindLearningLevel(learningLevel);',
].join('\n');
function tab(store,view='drift') {
  const storage=store.tab(),learningLevel=createLearningLevel(storage);
  const window=target(),document=target(),rail=target(),jobs=[],renders=[],decks=[];
  const S={view,ready:true,stack:[]};
  const elements={lvl:rail};
  document.getElementById=id=>elements[id]??=target();
  document.createElement=target;
  rail.getBoundingClientRect=()=>({top:80,height:300});
  rail.setPointerCapture=()=>{};
  const WBIG=[1,2,3,4,5].map(i=>['語'+i,'ご','',i]);
  const ctx={S,window,document,learningLevel,decks,WBIG,addEventListener:window.addEventListener,
    recordRender:(room,mode)=>renders.push([room,mode]),
    recordEpoch:1,meGoal:()=>null,lookup:id=>({jlpt:id.slice(0,2)}),
    allAssessmentEvidence:()=>({focus:[],priorities:{targets:[]}}),
    personalHost:null,staleTab:false,recordDeparted:false,olderStartToken:null,assessmentV2Pending:false,
    mockPending:false,mockHistoryBrowse:false,receivedPracticeSelection:null,
    WALL:WBIG.map(([word,reading,g,n])=>[word,reading,g,'k','',n]),shuffle:list=>list,
    __layer:{},uiT:(ja,en)=>en,recordPending:new Set(),recordCueRun:null,clearTimeout(){},setTimeout(){},
    queueMicrotask:fn=>jobs.push(fn),MutationObserver:class {observe(){}},clamp:(n,l,r)=>Math.max(l,Math.min(n,r))};
  vm.runInNewContext(program,ctx);
  const event=(fields={})=>window.emit('storage',{key:KEY,storageArea:storage,newValue:store.value,...fields});
  const enter=view=>{S.view=view;ctx.render()};
  const at=stop=>({clientY:80+STOPS.indexOf(stop)*50});
  const label=()=>rail.attributes['aria-valuetext'];
  const flush=()=>jobs.splice(0).forEach(fn=>fn());
  return {S,ctx,window,document,level:learningLevel,rail,storage,event,enter,renders,decks,at,label,flush};
}

// These observations use the production learner model and its exact evidence threshold.
function witness(tab, code) {
  Object.assign(tab.S, { taken: [], revlog: [], obslog: Array.from({ length: 4 }, (_, i) =>
    [i + 1, 'lesson', 'word:' + code + '-' + i, 3]) });
  assert.equal(tab.ctx.learnerModel().bands.lexis.edge, code);
}

test('Auto reconsiders the learner on entry without another visit to Sky', () => {
  for (const room of ['shelf', 'tray', 'dojo', 'tests', 'levels', 'lessons', 'mock', 'grammar', 'search', 'drift', 'me']) {
    const store = shared('auto'), b = tab(store, room);
    witness(b, 'N1');
    b.ctx.refreshLearningLevel();
    assert.equal(b.level.value, 'N1');
    witness(b, 'N5');
    b.enter(room);
    assert.equal(b.level.value, 'N5', room);
    witness(b, 'N1');
    b.enter(room);
    assert.equal(b.level.value, 'N1', room);
    assert.deepEqual(b.renders, [[room, 'auto'], [room, 'auto']]);
    assert.deepEqual(store.writes, []);
  }
});

test('a changed Auto selection reaches the shipped story text and exam pool', () => {
  const store = shared('auto'), b = tab(store, 'shelf');
  const catalogue = JSON.parse(source('data/articles/index.json'));
  const assessmentCatalog = JSON.parse(source('data/assessment/catalog.json'));
  const tools = vm.runInNewContext([
    between(source('modules/worlds.mjs'), 'function storyLevel(', 'function storyTopicKey('),
    between(source('modules/library.mjs'), 'function libraryVisibilityPolicy(', 'function shelfTallyText('),
    between(app, 'function learnTestCounts(', 'function mockLengthsRow('),
    '({storyLevel,shelfStories,libraryVisibilityPolicy,libraryDiscoverable,learnTestCounts})',
  ].join('\n'), { storiesForLevel, atLevel, learningLevel:b.level, assessmentCatalog, D:{}, tx:(_,en)=>en });
  const policy = tools.libraryVisibilityPolicy(catalogue.libraryVisibility);
  const books = catalogue.articles.filter(row => tools.libraryDiscoverable(row, policy) && !row.file.startsWith('archive/'));
  const choices = [];
  for (const level of ['N1', 'N5', 'N1']) {
    witness(b, level);
    b.enter('shelf');
    const rows = tools.shelfStories(books);
    assert.ok(rows.length && rows.every(row => tools.storyLevel(row).step === level));
    const selected = rows.find(row => row.pool === 'original' && row.licence === 'Bunki original' && row.authorLevel === level);
    assert.ok(selected, level);
    const body = JSON.parse(source('data/articles/' + selected.file));
    assert.equal(body.id, selected.id);
    assert.equal(tools.storyLevel(body).step, level);
    const japanese = body.tokens.map(t => t.s).join('');
    assert.match(japanese, /[一-龯]/u);
    const eligible = assessmentCatalog.entries.filter(row => row.level === level && row.availability?.ready);
    const counts = tools.learnTestCounts(false);
    assert.equal(counts.tests + counts.sections + counts.written, eligible.length);
    assert.ok(eligible.length);
    choices.push([selected.id, japanese, eligible.map(row => row.id)]);
  }
  assert.deepEqual(choices[0], choices[2]);
  for (const i of [0, 1, 2]) assert.notDeepEqual(choices[0][i], choices[1][i]);
  assert.deepEqual(store.writes, []);
});

test('goal events, late pageshow and old evidence respect Auto, All and explicit choices', () => {
  const store = shared('auto'), b = tab(store, 'tests');
  const event = (extra = {}) => b.event({ key: 'bunki-goal-v1', ...extra });
  let goal = { level:'N1' };
  b.ctx.meGoal = () => goal;
  b.ctx.refreshLearningLevel();
  goal = { level:'N5' };
  event({ storageArea: store.tab() });
  assert.equal(b.level.value, 'N1');
  event(); event();
  assert.equal(b.level.value, 'N5');
  assert.deepEqual(b.renders, [['tests','auto']]);
  goal = { level:'N2' };
  b.window.emit('pageshow', { persisted:true });
  assert.equal(b.level.value, 'N2');
  assert.equal(b.renders.length, 2);
  b.level.choose('all');
  goal = { level:'N4' }; event(); assert.equal(b.level.value, '');
  b.level.choose('N3');
  goal = { level:'N1' }; event(); assert.equal(b.level.value, 'N3');
  assert.equal(b.renders.length, 2);
  b.level.choose('auto'); b.enter('tests');
  assert.equal(b.level.value, 'N1');
  assert.deepEqual(store.writes, ['all','N3','auto']);
});

test('an active question, book or comparison owns its level until the reader returns', () => {
  for (const [view, state = {}] of [
    ['reader'], ['page-light'], ['paper-quest'], ['deckplay'], ['review'], ['guided'], ['probe'],
    ['lessons', { lessonRun:{ phase:'learn' } }], ['lessons', { kanjiCourse:{ stage:'check' } }],
    ['mock', { assessmentLibraryV2:{ activeAttemptId:'active' } }], ['tests', { focus:{} }],
  ]) {
    const store = shared('auto'), b = tab(store, view);
    witness(b, 'N1');
    b.ctx.refreshLearningLevel();
    witness(b, 'N5');
    Object.assign(b.S, state);
    const held = JSON.stringify(b.S);
    b.enter(view);
    b.window.emit('pageshow', { persisted:true });
    assert.equal(b.level.value, 'N1', view);
    assert.equal(JSON.stringify(b.S), held);
    assert.deepEqual(b.renders, [[view, 'auto']]);
    Object.assign(b.S, { focus:null, lessonRun:null, kanjiCourse:null, assessmentLibraryV2:null });
    b.enter('shelf');
    assert.equal(b.level.value, 'N5', view);
    assert.deepEqual(store.writes, []);
  }
});

test('a sleeping manual tab receives the current Auto level in one update', () => {
  const store = shared('N3'), b = tab(store, 'shelf');
  witness(b,'N1');
  b.ctx.refreshLearningLevel();
  const notices = [];
  b.level.subscribe(state => notices.push([state.mode,state.value]));
  witness(b,'N5');
  store.value = 'auto';
  b.window.emit('pageshow', { persisted:true });
  assert.deepEqual(notices, [['N3','N3'], ['auto','N5']]);
  assert.deepEqual(store.writes, []);
});

test('the gesture owns its preview when a newly measured Auto value arrives', () => {
  for (const action of ['cancel', 'commit']) {
    const store = shared('auto'), b = tab(store);
    witness(b,'N1'); b.ctx.refreshLearningLevel();
    b.rail.emit('pointerdown', b.at('N2'));
    witness(b,'N5');
    const settled = [];
    b.level.subscribe(state => { if (!state.preview) settled.push(state.value); });
    b.window.emit('focus');
    assert.equal(b.level.value,'N1');
    assert.equal(b.label(),'N2');
    if (action === 'cancel') b.window.emit('pointercancel');
    else b.window.emit('pointerup', b.at('N3'));
    assert.equal(b.level.value, action === 'cancel' ? 'N5' : 'N3');
    assert.deepEqual(settled, [b.level.value]);
    assert.equal(b.level.mode, action === 'cancel' ? 'auto' : 'N3');
    assert.deepEqual(store.writes, action === 'cancel' ? [] : ['N3']);
    b.level.choose('auto');
    assert.equal(b.level.value, 'N5');
  }
});

test('Separate realms ignore unrelated stores, coalesce delayed events, and honour an explicit repeat',()=>{
  const store=shared(),a=tab(store),b=tab(store);
  a.level.choose('N1');
  const before=store.reads.length;
  b.event({key:'other-key'});b.event({storageArea:store.tab()});
  assert.equal(store.reads.length,before);assert.equal(b.label(),'N5');
  b.level.choose('N5');b.event({newValue:'N1'});a.event();
  assert.equal(tab(store).label(),'N5');
  assert.equal(a.label(),'N5');assert.equal(b.label(),'N5');
  assert.deepEqual(store.writes,['N1','N5']);
  a.level.choose('N4');a.level.choose('N3');b.event({newValue:'N4'});
  assert.equal(b.label(),'N3');
  assert.deepEqual(b.decks.at(-1).map(row=>row[5]),[3]);
  assert.deepEqual(store.writes,['N1','N5','N4','N3']);
  store.value=null;b.event({key:null});
  assert.equal(b.level.mode,'auto');assert.equal(b.decks.at(-1).length,5);
  assert.equal(store.writes.length,4);
});

for (const action of ['escape','cancel','hide','release']) test('Changing tabs during a real rail drag and '+action,()=>{
  const store=shared(),a=tab(store),b=tab(store);
  const {rail,level,label,window,document,at}=b;
  rail.emit('pointerdown',at('N3'));
  a.level.choose('N1');b.event();
  window.emit('pointermove',at('N2'));
  a.level.choose('N4');b.event({newValue:'N1'});
  assert.equal(label(),'N2');assert.equal(level.value,'N5');assert.equal(level.state.preview,true);
  assert.equal(b.decks.at(-1)[0][5],5);
  if(action==='escape')rail.emit('keydown',{key:'Escape'});
  else if(action==='cancel')window.emit('pointercancel');
  else if(action==='hide'){document.hidden=true;document.emit('visibilitychange');document.hidden=false;}
  else window.emit('pointerup',at('N5'));
  assert.equal(level.state.preview,false);
  b.event({newValue:'N1'});window.emit('pointerup',at('N2'));
  const chosen=action==='release'?'N5':'N4';
  assert.equal(level.mode,chosen);assert.equal(label(),chosen);
  assert.equal(tab(store).level.mode,chosen);
  assert.deepEqual(store.writes,action==='release'?['N1','N4','N5']:['N1','N4']);
});

test('A suspended tab re-reads once per actual change with or without a storage event',()=>{
  const store=shared(),a=tab(store),b=tab(store,'tests');
  b.document.hidden=true;a.level.choose('N1');b.event();
  assert.equal(b.level.mode,'N5');assert.equal(b.renders.length,0);
  a.level.choose('N2');b.document.hidden=false;b.document.emit('visibilitychange');
  b.window.emit('pageshow',{persisted:true});b.window.emit('focus');
  assert.deepEqual(b.renders,[['tests','N2']]);
  a.level.choose('all');b.window.emit('pageshow',{persisted:true});
  a.level.choose('N4');b.window.emit('focus');
  assert.deepEqual(b.renders,[['tests','N2'],['tests','all'],['tests','N4']]);
  assert.equal(store.writes.length,4);
});

test('A queued change never redraws or replaces the level of a live lesson, reader, test or review',()=>{
  for(const [view,route={},busy={}] of [
    ['review'],['probe'],['deckplay'],['contextdeck'],['guided'],['aiquiz'],['reader'],['sentence-practice'],
    ['lessons',{lessonRun:{phase:'learn'}}],['lessons',{kanjiCourse:{stage:'check'}}],
    ['mock',{assessmentLibrary:{activeAttemptId:'active'}}],['mock',{assessmentLibraryV2:{activeAttemptId:'run'}}],
    ['mock',{},{olderStartToken:{}}],['mock',{},{assessmentV2Pending:true}],['mock',{},{mockPending:{}}],
    ['shelf',{stack:[{}]}],['search',{navOpen:true}],['tests',{focus:{}}],['tests',{},{personalHost:{}}],
  ]){
    const store=shared(),a=tab(store),b=tab(store,view);
    Object.assign(b.S,route);Object.assign(b.ctx,busy);
    const old=JSON.stringify(b.S);
    a.level.choose('N2');b.event();b.window.emit('pageshow',{persisted:true});
    a.level.choose('N3');b.event();
    assert.equal(b.level.mode,'N5',view);
    assert.equal(JSON.stringify(b.S),old,view);
    assert.equal(b.renders.length,0);
    b.enter(view);assert.equal(b.level.mode,'N5');
    Object.assign(b.S,{stack:[],focus:null,navOpen:false});b.ctx.personalHost=null;
    b.enter('tests');
    assert.deepEqual(b.renders,[[view,'N5'],['tests','N3']]);
    assert.deepEqual(store.writes,['N2','N3']);
  }
});

test('The returning room reads the newest value and an intervening manual choice wins',()=>{
  const store=shared(),a=tab(store),b=tab(store,'review');
  a.level.choose('N1');b.event();
  b.level.choose('N5');b.enter('shelf');
  b.event({newValue:'N1'});
  assert.equal(b.level.mode,'N5');assert.deepEqual(b.renders,[['shelf','N5']]);
  a.level.choose('N4');b.event();assert.equal(b.label(),'N4');
  b.enter('search');a.level.choose('N2');b.event();assert.equal(b.label(),'N2');
  assert.equal(b.renders.length,2,'live search surfaces own their own redraw');
});

test('Idle menus update once and a focused picker can finish its own choice first',()=>{
  for(const view of ['tests','tray','dojo','lessons','levels','grammar','mock']){
    const store=shared(),a=tab(store),b=tab(store,view);
    const picker=b.document.activeElement={matches:q=>q==='select.learning-level'};
    a.level.choose('N1');b.event();assert.equal(b.renders.length,0);
    b.document.activeElement=null;b.document.emit('focusout',{target:picker});
    b.level.choose('N2');b.flush();
    assert.equal(store.value,'N2');assert.equal(b.renders.length,0);
    a.level.choose('N3');b.event();b.event();
    assert.deepEqual(b.renders,[[view,'N3']]);
    b.ctx.recordDeparted=true;a.level.choose('N4');b.window.emit('pageshow',{persisted:true});
    assert.equal(b.level.mode,'N4');assert.equal(b.renders.length,1);
  }
});
