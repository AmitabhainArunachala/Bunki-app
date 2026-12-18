// Exercise real doorway, navigation, reader and return functions with authored text and synthetic UI.
import test from 'node:test';
import { buildEncounterIndex } from '../build-encounter-index.mjs';
import { hashLemma, originalVisit, uniqueOriginal } from '../../prototypes/corridor/modules/encounter-library.mjs';
import { createLearningLevel } from '../../prototypes/corridor/modules/learning-level.mjs';
import * as invitations from '../../prototypes/corridor/modules/reading-invitation.mjs';
import {mountPageLight} from '../../prototypes/corridor/modules/page-light.mjs';
const {readingInvitation}=invitations;
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers';
import { runInNewContext } from 'node:vm';
import {prepareReadingLight,verifyLightAnchor} from '../../prototypes/corridor/modules/reading-light.mjs';
import {projectEncounterEvidence} from '../../prototypes/corridor/modules/encounter-evidence.mjs';

const read = (rel) =>
  readFileSync(new URL('../../prototypes/corridor/' + rel, import.meta.url), 'utf8');
const app = read('corridor.js');
const functionText = (name) => {
  const at = app.indexOf('function ' + name + '(');
  assert.ok(at >= 0, name);
  return app.slice(at, app.indexOf('\n}', at) + 2);
};
const turn = () => new Promise((resolve) => setImmediate(resolve));
const stories = ['n4-bookshop', 'n3-river', 'n3-nakaima-diary','n3-town'].map((key) =>
  JSON.parse(read('data/articles/bunki-graded-' + key + '.json')),
);

stories.push(JSON.parse(read('data/articles/bunki-essay-n2-creator-god.json')));
function fixture(view = 'reader') {
  let mount=null;const heard=[];
  const stack = view === 'search' ? [{ id: '橋', reading: 'はし', sheetScroll: 78 }] : [];
  const S = {
    view,
    tabRoot: view,
    stack,
    navQ: 'はし',
    searchLens: 'words',
    navigationReturns: [],
    readerPos: {},
    readerReturn: { view: 'tray' },
    revealed: new Set([5]),
    glossed: new Set(),
  };
  S.passageId=stories[1].id;S.taken=[]; const window = {
    scrollY: 412,
    scrollTo(_x, y) {
      this.scrollY = y;
    },
  };
  const doc = { createElement: (t) => new Element(t) };
  class Element {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.ownerDocument = doc;
      this.children = [];
      this.style = {setProperty() {}};
      this.dataset = {};
      this.handlers = {};
      this.textContent = '';
    }
    setAttribute(k, v) {
      this[k] = v;
    }
    append(...nodes) {
      for (const n of nodes) {
        if (typeof n !== 'string') n.parentNode = this;
        this.children.push(n);
      }
    }
    appendChild(node) {this.append(node);return node;}
    querySelector(sel) {return sel.startsWith('#') ? find(sel.slice(1)) :
      all(this).find(n=>n.class===sel.slice(1));}
    prepend(...nodes){this.children.unshift(...nodes)}
    remove() {
      if (this.parentNode)
        this.parentNode.children = this.parentNode.children.filter((n) => n !== this);
      this.parentNode = null;
    }
    replaceChildren(...nodes) {
      for (const c of this.children) if (typeof c !== 'string') c.parentNode = null;
      this.children = [];
      this.append(...nodes);
    }
    addEventListener(k, fn) {
      this.handlers[k] = fn;
    }
    removeEventListener(k) {
      delete this.handlers[k];
    }
    click() {
      if (!this.disabled) this.handlers.click?.();
    }
    focus() {
      doc.activeElement = this;
      if (this.id === 'page-light-read-target') window.scrollY = 91;
      for (let p = this.parentNode; p; p = p.parentNode) p.handlers.focusin?.({ target: this });
    }
    get isConnected() {
      return this === main || Boolean(this.parentNode?.isConnected);
    }
  }
  const el = (t, cls, text = '') =>
    Object.assign(new Element(t), { className: cls, textContent: text });
  const main = el('main');
  const all = (e) => [e, ...e.children.filter((n) => typeof n !== 'string').flatMap(all)];
  const find = (k) =>
    all(main).find((n) => n.dataset.pq === k || n.id === k || n.textContent === k);
  const hits = [];
  const noop = () => {};
  let api;
  const ctx = {
    S,
    window,
    document: doc,
    el,
    D: { passages: stories }, originalVisit, uniqueOriginal, learningLevel:createLearningLevel(null),
    readerTicket: null,
    referenceLibrary: null,
    personalHost: null,
    pendingReferenceCollection: null,
    worldPickerEls: null,
    pageEpoch: 2,
    recordEpoch: 14,
    readingVisits: 0,
    roomTransitionUpdating: true,
    roomTransition: (fn) => fn(),
    recordReady: (e = ctx.recordEpoch) => e === ctx.recordEpoch,
    normalizeReadingKey: (s) => s,
    bi: () => true,
    tx: (_, en) => en,
    keepScroll: noop,
    retireScaleReturn: noop,
    readerTicketDeparture: noop,
    readerTicketReturned: noop,
    invokerKey: (d) => d?.id,
    rememberSheet: (d) => {
      if (stack.length) stack[0].returnFocus = d.id;
    },
    restoreDialogInvoker: noop,
    closeWorldPicker: noop,
    stopReadAloud: noop,
    ensureArticle: async (d) => d,
    passage: () => stories.find((d) => d.id === S.passageId),
    readerTokenAtIndex: (i) => ({
      scrollIntoView() {
        hits.push(i);
      },
      matches: () => true,
      classList: { contains: () => true },
    }),
    focusProseWord: noop,
    focusLearningSourceCaller: noop,
    requestAnimationFrame: (fn) => fn(),
    render() {
      api.dispose();
      main.replaceChildren();
      if (S.view === 'page-light') {
        S.tabRoot = null;
        api.renderPageLight(main, ctx.load);
      }
    },
    back() {
      api.returnFromNavigation();
    },
    targetedReadingVisit: -1, AbortController, studySurfaceReady:()=>true, getCorridorStudyBridge:()=>({readCaptures:()=>[]}),savedAnswerFor:noop,
    fetch:async()=>({ok:false}),voiceLayer:{stop:noop},cancelExcerptPlayback:noop,playNarratedExcerpt:(q,b,id)=>heard.push([q,id]),
    load: async () => ({ readingInvitation, prepareReadingLight, verifyLightAnchor, projectEncounterEvidence, mountPageLight(host,opt){mount=opt;const target=el('button');target.id='page-light-read-target';host.append(target);if(opt.focusId===target.id)target.focus();return {destroy:noop}} }),
  };
  const block=['leavePaperQuestForTab','enterTab','pageLightSource','pageLightDoor','renderPageLight',
   'keepNavigationReturn','returnFromNavigation','learningSourceBackLabel','learningSourceCaller','resumeLearningSource',
   'restoreLearningSourceCaller','openPassage'].map(functionText).join('\n');
  api=runInNewContext('let pageLightController=null,learningSourceVisit=null;\n'+block+
  '\n({enterTab,pageLightSource,pageLightDoor,renderPageLight,returnFromNavigation,learningSourceBackLabel,resumeLearningSource,dispose(){pageLightController?.destroy();pageLightController=null;}})',ctx);
  const node={t:'word',id:'橋',reading:'はし',from:{passage:stories[1].id,index:97}};
  const open=()=>{const src=api.pageLightSource(node,'はし');assert.ok(src);const d=api.pageLightDoor(src,'compare');main.append(d);d.click()};
  const offer=()=>{const d=api.pageLightDoor(null,'fresh');if(d){main.append(d);d.click()}return d};
  return {api,ctx,find,open,offer,main,hits,S,stack,doc,window,node,heard,options:()=>mount};
}
async function settle(n=6){while(n-->0) await turn()}


async function adjacentFixture({ level='N3', targetLevel='N4', mode=level, sense, reading='ほしぞら',
    tagged=false, pending=false, kind='lookup', lang='en', held=false, spoiler='', expose=false, withdrawn=false }={}) {
  const make = (grade, tail, head, r) => {
    const id = 'bunki-graded-' + grade.toLowerCase() + '-adjacent-' + tail;
    return {id,file:id+'.json',title:'夕方の散歩 '+tail,authorLevel:grade,lane:'graded',
      pool:'original',source:'bunki-original-reading-catalog',licence:'Bunki original',truncated:false,
      tokens:[{s:head},{s:'星空',b:'星空',r,c:true,p:'noun'},{s:(tail==='new' ? spoiler : '')+'を見た。'}]};
  };
  const a=make(level,'old','昨日、','ほしぞら'), b=make(targetLevel,'new','冬の夜、',reading);
  if (tagged) b.tokens[1].several=true;
  const books=[...stories,a,b], index=await buildEncounterIndex({articles:[a,b]},id=>books.find(p=>p.id===id));
  const quote=p=>p.tokens.map(t=>t.s).join('');
  const seenAt=(p,n)=>({id:'visit-'+n,kind:'lookup',ts:n,surface:'星空',lemma:'星空',reading:'ほしぞら',
    contextTaskKey:p.id,contextSentence:quote(p),source:{context:quote(p)}});
  let journal=[seenAt(a,1)];
  if(expose)journal.push(seenAt(b,2));
  const x=fixture('shelf'),{ctx,S}=x, visits=[];
  ctx.D.passages=books;
  if (kind==='kept') {
    journal=[];
    S.taken=[{t:'word',id:'星空',ts:7,cueReading:'ほしぞら',ctx:{p:a.id,i:1,scope:'sent'},from:{passage:a.id,index:1}}];
    ctx.savedAnswerFor=()=>({status:'available',source:'selection',reading:'ほしぞら'});
  } else journal[0].kind=kind;
  ctx.storyLevel=p=>({step:p.authorLevel});
  ctx.READER_SENSE_OFFSETS=pending ? {[b.id]:[1]} : {};
  ctx.passage=()=>books.find(p=>p.id===S.passageId);
  ctx.bi=()=>lang==='en';
  ctx.learningLevel.suggest({level});
  ctx.learningLevel.choose(mode);
  ctx.getCorridorStudyBridge=()=>({readCaptures:()=>journal});
  if (sense) ctx.D.senseSidecar={[a.id]:{1:sense[0]}, [b.id]:{1:sense[1]}};
  ctx.fetch=async()=>({ok:true,json:async()=>index});
  let release;
  if (held) {
    const gate = new Promise(done => { release=done; });
    b.tokens=null;
    const body=make(targetLevel,'new','冬の夜、',reading);
    ctx.ensureArticle=async row=>{
      if (row===b) { await gate; row.tokens=body.tokens; if(withdrawn)journal=[]; }
      return row;
    };
  }
  const load=ctx.load;
  ctx.load=async()=>({...await load(),adjacentRepeat:invitations.adjacentRepeat,
    mountPageLight(host, options) { visits.push(options); return mountPageLight(host, options); }});
  x.offer();
  const settleProof=async()=>{for(let i=0;i<80;i++)await turn();};
  await settleProof();
  return {...x,a,b,visits,quote,release,settleProof,withdraw(){journal=[];},
    visit:()=>S.navigationReturns.at(-1)?.pageLight, door:()=>x.find('page-light-adjacent')};
}

test('a proved, separate N4 reading leaves N3 exact, uncued and recoverable in both languages',async()=>{
  for(const lang of ['en','ja']){
    const x=await adjacentFixture({lang});
    const {ctx,find,door,visit,quote,visits,S,doc,window,a,b,settleProof}=x;
    const parent=visit(), lead=visits[0].leaves[0];
    assert.equal(lead.target.level,'N3');assert.equal(parent.personalized,false);
    assert.equal(parent.state.revealed,false);assert.ok(find(lead.target.quote));
    assert.ok(door(),'verified adjacent action');assert.match(door().textContent,/N4/);
    assert.doesNotMatch(door().textContent,/星空|ほしぞら|散歩|known|know|正解/);
    assert.equal(door().type,'button');assert.equal(visits.length,1);
    assert.equal(x.heard.length,0);assert.equal(parent.lines.length,0);
    const oldDoor=door();oldDoor.focus();window.scrollY=127;oldDoor.click();oldDoor.click();await settleProof();
    const detour=visit();
    assert.equal(detour.adjacentParent,parent);assert.equal(visits.length,2);
    assert.equal(ctx.learningLevel.mode,'N3');assert.equal(ctx.learningLevel.value,'N3');
    assert.equal(detour.level,'N4');assert.equal(detour.state.revealed,false);
    assert.equal(detour.active.target.quote,quote(b));assert.equal(detour.active.origin.quote,quote(a));
    assert.ok(find(quote(b)));assert.ok(!find(quote(a)));assert.ok(!find('page-light-read-origin'));
    assert.match(find('page-light-title').textContent,/N4/);assert.match(find('page-light-back').textContent,/N3/);
    assert.equal(doc.activeElement,find('page-light-title'));
    assert.equal(detour.lines.length,0);assert.equal(door(),undefined);
    find('page-light-show').click();await settleProof();
    assert.equal(detour.state.revealed,true);assert.equal(detour.lines.length,2);
    assert.equal(visits.at(-1).leaves[0].evidence.origin,'seen');
    assert.equal(visits.at(-1).leaves[0].relation,'repeat');
    find('page-light-read-target').click();await settleProof();
    assert.equal(S.view,'reader');assert.equal(S.passageId,b.id);
    x.api.resumeLearningSource();await settleProof();
    assert.equal(visit(),detour);assert.equal(detour.state.revealed,true);
    assert.equal(doc.activeElement,find('page-light-read-target'));
    const stale=find('page-light-back');
    stale.click();await settleProof();
    assert.equal(visit(),parent);assert.equal(visit().state.revealed,false);
    assert.ok(find(lead.target.quote));assert.equal(visits.at(-1).leaves[0].target.level,'N3');
    assert.equal(doc.activeElement,find('page-light-show'));assert.equal(window.scrollY,127);
    assert.equal(door(),undefined);assert.equal(ctx.learningLevel.mode,'N3');
    oldDoor.click();stale.click();await settleProof();assert.equal(visit(),parent);
    find('page-light-back').click();assert.equal(S.view,'shelf');assert.equal(S.navigationReturns.length,0);
  }
});

test('an exact personal front stays first, Auto and All have no alternate control',async()=>{
  for (const mode of ['auto','all']){
    const x=await adjacentFixture({mode});
    assert.equal(x.ctx.learningLevel.mode,mode);assert.equal(x.door(),undefined);
    if(mode==='auto')assert.equal(x.visit().active.target.level,'N3');
  }
  const x=await adjacentFixture({targetLevel:'N3'});
  assert.equal(x.visit().personalized,true);assert.equal(x.visit().active.target.passage,x.b.id);
  assert.equal(x.door(),undefined);assert.equal(x.ctx.learningLevel.value,'N3');
});

test('opting into a harder passage requires a supported equal reading and no disclosed answer',async()=>{
  const pin=['123',0,'agree'];
  for (const opts of [
    {targetLevel:'N2'}, {targetLevel:'N4',sense:[pin,pin]},
  ]) {
    const x=await adjacentFixture(opts);
    assert.ok(x.door());assert.ok(x.door().textContent.includes(opts.targetLevel));
    x.door().click();await x.settleProof();assert.equal(x.visit().active.target.level,opts.targetLevel);
    const event={key:'Escape',preventDefault(){this.defaultPrevented=true;}};
    x.find('page-light-host').handlers.keydown(event);await x.settleProof();
    assert.equal(event.defaultPrevented,true);assert.equal(x.visit().active.target.level,'N3');
    assert.equal(x.door(),undefined);assert.equal(x.visit().lines.length,0);
  }
  for(const opts of [
    {targetLevel:'N1'}, {reading:'せいくう'}, {pending:true}, {tagged:true}, {expose:true},
    {spoiler:'（ほしぞら）'}, {sense:[pin,undefined]}, {sense:[pin,['123',1,'agree']]},
    {sense:[pin,['124',0,'agree']]}, {sense:[['name'],['name']]},
  ]){
    const x=await adjacentFixture(opts);
    assert.equal(x.visit().active.target.level,'N3',JSON.stringify(opts));
    assert.equal(x.visit().personalized,false);
    assert.equal(x.door(),undefined,JSON.stringify(opts));
    assert.equal(x.visits.length,1);
  }
});

test('unknown levels, lookalikes, and cueing fronts never count as adjacent',async()=>{
  const x=await adjacentFixture(),lead=x.visit().active.target;
  assert.ok(x.door());x.door().click();await x.settleProof();
  const choice=x.visit().active, token=a=>x.ctx.D.passages.find(p=>p.id===a.passage).tokens[a.index];
  const probe=(selected,target,front=lead)=>invitations.adjacentRepeat(
    {...choice,target:{...choice.target,level:target}}, {...front,level:selected},selected,token,()=>null);
  const levels=['N5','N4','N3','N2','N1'];
  levels.forEach((a,i)=>levels.forEach((b,j)=>assert.equal(probe(a,b),Math.abs(i-j)===1)));
  for(const bad of ['N0','N6','N4+','n4',' N4','N4\n','N'.repeat(50000),4,2**40,Infinity,NaN,
    undefined,null,[],{}, {toString(){throw Error('do not coerce');}}]){
    assert.equal(probe('N5',bad),false);assert.equal(probe(bad,'N5'),false);
  }
  for (const cue of ['星空','ほしぞら','ホシゾラ','星 空'])
    assert.equal(probe('N3','N4',{...lead,quote:cue+'を見る。'}),false);
});

test('the original front is ready while optional proof waits, stale or answered fronts stay put',async()=>{
  for (const action of ['ready','withdrawn','reveal','back','new owner','auto','preview']) {
    const x=await adjacentFixture({held:true,withdrawn:action==='withdrawn'});
    const parent=x.visit();
    assert.equal(parent.state.revealed,false);assert.equal(parent.active.target.level,'N3');
    assert.equal(x.door(),undefined);assert.ok(x.find(parent.active.target.quote));
    if(action==='reveal')x.find('page-light-show').click();
    if(action==='back')x.find('page-light-back').click();
    if(action==='new owner')x.ctx.recordEpoch++;
    if(action==='auto')x.ctx.learningLevel.choose('auto');
    if(action==='preview')x.ctx.learningLevel.preview('N2');
    x.release();await x.settleProof();
    assert.equal(!!x.door(),action==='ready',action);
    assert.equal(x.visits.length,1);
    if(action==='back')assert.equal(x.S.view,'shelf');
    else assert.equal(x.visit(),parent);
  }
});

test('a late click rechecks the record, passage, answers, modal owner and selected stop',async()=>{
  for (const action of ['withdraw','pin','ink','done','hidden','quiz','owner','level','overlay','disclosed','answer']){
    const x=await adjacentFixture(),parent=x.visit(),door=x.door();assert.ok(door);
    if(action==='withdraw')x.withdraw();
    if(action==='pin')x.ctx.D.senseSidecar={[x.b.id]:{1:['122',1,'agree']}};
    if(action==='ink')x.b.tokens[1].r='せいくう';
    if(action==='done')x.S.readDone={[x.b.id]:21};
    if(action==='hidden')x.ctx.D.libraryDiscoverable=row=>row!==x.b;
    if(action==='quiz')x.S.review={pending:true};
    if(action==='owner')x.ctx.recordEpoch++;
    if(action==='level')x.ctx.learningLevel.choose('N2');
    if(action==='overlay')x.S.navOpen=true;
    if(action==='disclosed')parent.lines.push(x.quote(x.b));
    if(action==='answer')x.find('page-light-show').click();
    door.click();await x.settleProof();
    assert.equal(x.visit(),parent,action);assert.equal(x.visits.length,1);
    assert.equal(x.heard.length,0);
  }
});

test('deferred handoff cannot reopen after Back, a new owner, a moved stop or a withdrawn record',async()=>{
  for(const action of ['back','owner','level','withdraw']){
    const x=await adjacentFixture(),parent=x.visit();
    let deferred;x.ctx.roomTransition=fn=>{deferred=fn;};
    assert.ok(x.door());x.door().click();await x.settleProof();assert.equal(typeof deferred,'function');
    if(action==='back')x.api.returnFromNavigation();
    if(action==='owner')x.ctx.recordEpoch++;
    if(action==='level')x.ctx.learningLevel.choose('N1');
    if(action==='withdraw')x.withdraw();
    deferred();await x.settleProof();
    assert.ok(x.visits.every(o=>o.personalized===false),action);
    if(action==='back')assert.equal(x.S.view,'shelf');
    else assert.equal(x.visit(),parent,action);
  }
});

test('a saved word or an explicit answer keeps the exact reason without disclosing a hint',async()=>{
  for(const [kind,expected] of [['kept','kept'],['unsure','confused'],['known','seen']]){
    const x=await adjacentFixture({kind});
    const parent=x.visit();
    assert.ok(x.door(),kind);assert.equal(parent.personalized,false);
    assert.doesNotMatch(x.door().textContent,/known|kept|saved|uncertain|ほしぞら|星空/);
    x.door().click();await x.settleProof();
    assert.equal(x.visit().reason.kind,expected);
    assert.equal(x.visit().reason.at,kind==='kept'?7:1);
    assert.equal(x.visit().state.revealed,false);
    x.find('page-light-show').click();await x.settleProof();
    assert.equal(x.visit().state.revealed,true);
    assert.equal(x.visits.at(-1).leaves[0].evidence.origin,expected);
    x.find('page-light-back').click();await x.settleProof();assert.equal(x.visit(),parent);
  }
});

test('a revoked reason or conflicting sense before Compare restores the exact generic front',async()=>{
  for(const action of ['sense','withdraw','finish','saved answer']){
    const x=await adjacentFixture({kind:action==='saved answer'?'kept':'lookup'});
    const parent=x.visit();assert.ok(x.door());x.door().click();await x.settleProof();
    const child=x.visit();assert.equal(child.state.revealed,false);assert.notEqual(parent,child);
    if(action==='sense')x.ctx.D.senseSidecar={[x.b.id]:{1:['431',0,'agree']}};
    if(action==='finish')x.S.readDone={[x.b.id]:4};
    if(action==='withdraw')x.withdraw();
    if(action==='saved answer')x.ctx.savedAnswerFor=()=>({status:'available',source:'selection',reading:'せいくう'});
    x.find('page-light-show').click();await x.settleProof();
    assert.equal(x.visit()===parent,true,action);
    assert.equal(child.state.revealed,false);assert.equal(parent.lines.length,0);
    assert.ok(x.find(parent.active.target.quote));assert.equal(x.door(),undefined);
    assert.equal(x.ctx.learningLevel.mode,'N3');
  }
});


const seen=(ts=100)=>({id:'synthetic-'+ts,kind:'lookup',ts,seq:ts,install:'artificial',surface:'橋',lemma:'橋',reading:'はし',source:{context:'ある朝、橋の下に小さな看板を見つけた。',venue:'bunki-corridor',corridorContextKey:stories[1].id},contextSentence:'ある朝、橋の下に小さな看板を見つけた。',contextTaskKey:stories[1].id,location:'typed'});
test('the ordinary invitation starts with an unmarked later sentence, from each permitted room',async()=>{
 for(const view of ['shelf','tray','me']){
  const {offer,ctx,heard,S,options,api}=fixture(view);
  let reads=0;
  ctx.getCorridorStudyBridge=()=>({readCaptures:()=>{reads++;return [seen()]}});
  assert.equal(reads,0);const button=offer();await settle(10);
  assert.equal(button.id,'page-light-fresh');assert.doesNotMatch(button.textContent,/橋|はし|bridge/i);
  assert.equal(S.view,'page-light');const o=options();assert.ok(o);assert.equal(o.intent,'fresh');assert.ok(reads>0);
  assert.equal(o.leaves[0].origin.index,97);assert.equal(o.leaves[0].target.index,691);
  assert.equal(heard.length,0);assert.ok(!o.state?.revealed);
  o.onClose();assert.equal(S.view,view);assert.equal(S.navigationReturns.length,0);
 }
});
test('Me passes only the warm pin at each exact occurrence to the fresh reading', async () => {
  const { offer, ctx, options, heard } = fixture('me');
  const pages = ['a','b','c'].map((suffix, i) => {
    const id = 'bunki-graded-n4-' + suffix;
    return { id, file:id + '.json', title:'読書 ' + suffix, authorLevel:'N4', lane:'graded',
      pool:'original', source:'bunki-original-reading-catalog', licence:'Bunki original', truncated:false,
      tokens:[{s:['山の','丘の','海の'][i]}, {s:'月', b:'月', r:'つき', c:true}, {s:'。'}] };
  });
  const index = await buildEncounterIndex({articles:pages}, id => pages.find(p => p.id === id));
  const [source, first, second] = pages.map(p => p.id);
  ctx.D.passages = pages;
  ctx.D.senseSidecar = Object.fromEntries(pages.map(p => [p.id,
    {0:['1234567', 0, 'agree'], 1:['1234567', Number(p.id === first), 'agree']}]));
  const quote = '山の月。';
  ctx.getCorridorStudyBridge = () => ({ readCaptures:() => [{ id:'test', kind:'lookup', ts:42,
    surface:'月', lemma:'月', reading:'つき', source:{context:quote}, contextSentence:quote, contextTaskKey:source }] });
  const fetched = [];
  ctx.fetch = async url => { fetched.push(url); return {ok:true, json:async () => index}; };
  const mounted = new Promise(resolve => {
    const load = ctx.load;
    ctx.load = async () => {
      const api = await load();
      return {...api, mountPageLight(...args) { const r = api.mountPageLight(...args); resolve(); return r; }};
    };
  });
  offer();
  await mounted;
  const o = options();
  assert.deepEqual(o.leaves.map(l => l.target.passage), [second, first]);
  assert.deepEqual(fetched, ['data/encounter-index.json']);
  assert.equal(o.personalized, true);
  assert.equal(o.leaves[0].evidence.origin, 'seen');
  assert.equal(o.leaves[0].note, null);
  assert.equal(o.leaves[0].relation, 'repeat');
  assert.equal(heard.length, 0);
  assert.ok(!o.state?.revealed);
  // The saved choice survives a cold sidecar on return. No second ranking on Reveal.
  delete ctx.D.senseSidecar;
  let actual;
  await o.confirmPage(0, leaf => { actual = leaf; });
  assert.deepEqual(actual, o.leaves[0]);
});
test('a deliberate authored contrast keeps its place ahead of an ordinary same-sense repeat', async () => {
  const town = stories[3], city = JSON.parse(read('data/articles/bunki-read-n2-kobe-jain.json'));
  const id = 'bunki-graded-n3-ordinary';
  const other = { id, file:id + '.json', title:'散歩', authorLevel:'N3', lane:'graded',
    pool:'original', source:'bunki-original-reading-catalog', licence:'Bunki original', truncated:false,
    tokens:[{s:'静かな'}, {s:'街', b:'街', r:'まち', c:true}, {s:'を歩く。'}] };
  const books = [town, city, other];
  const index = await buildEncounterIndex({articles:books}, key => books.find(p => p.id === key));
  const context = '戦間期から1970年代まで、神戸は日本で最大のインド人社会を抱える街だった。';
  const readOptions = { mode:'explore', personalHost:false, current:() => true, allowed:() => true,
    level:'N3', catalog:books, loadIndex:() => index, getTaken:() => [],
    getCaptures:() => [{ id:'synthetic', kind:'unsure', ts:12, surface:'街', lemma:'街', reading:'まち',
      contextTaskKey:city.id, contextSentence:context, source:{context} }] };
  const plain = await readingInvitation(readOptions);
  assert.equal(plain.leaves[0].key, 'street');
  assert.equal(plain.leaves[0].relation, 'contrast');
  assert.ok(plain.leaves.some(l => l.target.passage === other.id));
  let calls = 0;
  const held = await readingInvitation({ ...readOptions, senseAt:key => {
    calls++;
    return ['1234567', Number(key === town.id), 'agree'];
  } });
  assert.deepEqual(held, plain);
  assert.equal(calls, 0);
});
test('a visitor gets real beginner Japanese with no claimed previous encounter',async()=>{
 const station=JSON.parse(read('data/articles/bunki-graded-n5-station.json'));
 stories.push(station);
 try{
  const {offer,options}=fixture('shelf');offer();await settle(10);const o=options();
  assert.equal(o.intent,'fresh');assert.equal(o.leaves[0].origin.passage,station.id);
  assert.equal(o.leaves[0].origin.index,4);assert.equal(o.leaves[0].target.passage,stories[0].id);
  assert.equal(o.leaves[0].evidence?.origin??null,null);
 }finally{stories.pop()}
});
test('no access to captures when a quiz, a private host, a pending review, an active return or a stale owner intervenes',async()=>{
 for(const reason of ['review','mock','focus','deckplay','probe','tests','aiQuiz','personalHost','pending','epoch','returned']){
  const {offer,ctx,options,S}=fixture(['review','mock','deckplay','probe','tests'].includes(reason)?reason:'shelf');
  if(reason==='personalHost')ctx.personalHost={};
  if(reason==='pending')S.review={pending:true};
  if(reason==='focus'||reason==='aiQuiz')S[reason]={};
  if(reason==='returned')S.navigationReturns.push({view:'tests'});
  let reads=0;ctx.getCorridorStudyBridge=()=>({readCaptures:()=>{reads++;return [seen()]}});
  offer();if(reason==='epoch')ctx.recordEpoch++;await settle(8);
  assert.equal(reads,0,reason);assert.equal(options(),null,reason);
 }
});
test('late activity is discarded if permission changes while a book loads',async()=>{
 const {offer,ctx,options,S}=fixture('shelf');let loaded=0;
 ctx.getCorridorStudyBridge=()=>({readCaptures:()=>[seen()]});
 for(const s of stories){const row={...s};delete row.tokens;ctx.D.passages=ctx.D.passages.map(x=>x.id===row.id?row:x)}
 ctx.ensureArticle=async d=>{loaded++;S.aiQuiz={};await turn();return stories.find(p=>p.id===d.id)};
 offer();await settle(10);assert.ok(loaded);assert.equal(options(),null);
});
test('a quiz arriving inside a fresh visit revokes all later history and material reads',async()=>{
 for (const reason of ['quiz','focus','pending','otherFrame','course','owner']) {
  const {S,ctx,offer,options}=fixture('shelf');
  const loader=ctx.load, access=[];
  Object.defineProperty(S,'taken',{get(){access.push('taken');return []}});
  ctx.getCorridorStudyBridge=()=>({readCaptures(){access.push('capture');return [seen()]}});
  ctx.ensureArticle=async row=>{access.push('article');return row};
  ctx.fetch=async()=>{access.push('index');return {ok:false}};
  const revoke=()=>{
   if(reason==='quiz')S.aiQuiz={};
   if(reason==='focus')S.focus={};
   if(reason==='pending')S.review={pending:true};
   if(reason==='otherFrame')S.navigationReturns.unshift({view:'tests'});
   if(reason==='course')S.navigationReturns.unshift({kanjiCourseReturn:{}});
   if(reason==='owner')ctx.recordEpoch++;
  };
  let probed=false;
  ctx.load=async()=>({...await loader(),async readingInvitation(opts){
    assert.equal(opts.current(),true);revoke();await turn();probed=true;
    access.push(opts.current()?'still-open':'closed');
    if(opts.allowed(stories[1].id))access.push('allowed');
    opts.getCaptures();opts.getTaken();await opts.loadIndex();await opts.getArticle(stories[1].id);
    return null;
  }});
  offer();await settle(9);
  assert.ok(probed,reason);
  assert.deepEqual(access,['closed'],reason);assert.equal(options(),null,reason);
 }
});
test('after a handoff a delayed fresh reader cannot open a passage or play a late excerpt',async()=>{
 for(const kind of ['audio','passage']){
  const {ctx,S,offer,options,heard}=fixture('shelf');
  ctx.getCorridorStudyBridge=()=>({readCaptures:()=>[seen()]});
  const loader=ctx.load;
  ctx.load=async()=>({...await loader(),async verifyLightAnchor(anchor){
    await turn();S.review={pending:true};return anchor;
  }});
  offer();await settle(9);const visit=options();assert.ok(visit?.leaves.length);
  const row=visit.leaves[0];
  if(kind==='audio')visit.listen(row.target,{isConnected:true});
  if(kind==='passage')visit.openOccurrence(row.origin,'page-light-read-origin');
  await settle(6);assert.deepEqual(heard,[]);assert.notEqual(S.view,'reader');
 }
});

test('A cold Study surface still reads the scoped journal on first entry, without warming a quiz or falling through between learners',async()=>{
  const {offer,ctx,options,heard,S}=fixture('shelf');
  let reads=0;
  ctx.studySurfaceReady=()=>false;
  ctx.getCorridorStudyBridge=()=>({readCaptures(){reads++;return [seen()]}});
  assert.equal(reads,0);
  offer();await settle(12);
  assert.equal(S.view,'page-light');
  assert.ok(reads>0);
  const o=options();
  assert.ok(o);
  assert.equal(o.leaves[0].origin.index,97);
  assert.equal(o.leaves[0].target.index,691);
  assert.ok(!o.state?.revealed);
  assert.equal(heard.length,0);
  o.onClose();
  assert.equal(S.view,'shelf');

  const blocked=fixture('shelf');
  blocked.ctx.studySurfaceReady=()=>false;
  blocked.ctx.getCorridorStudyBridge=()=>{throw new Error('unavailable')};
  const original=reads;
  blocked.S.review={pending:true};
  assert.ok(!blocked.offer());
  await settle();
  assert.equal(reads,original);
  assert.ok(!blocked.options());
});

const tell = (o,revealed,other={}) => {
 const l=o.leaves[0];
 o.onChange({index:0,revealed,align:50,identity:{...l,intent:o.intent,...other}});
};
const again = async (x) => { assert.ok(x.offer());await settle(10);return x.options() };
test('Compare retains the authored pair and an exact Back while the stop selects secondary originals', async () => {
  const index = JSON.parse(read('data/encounter-index.json'));
  const books = index.r[hashLemma('橋')].map(i =>
    JSON.parse(read('data/articles/' + index.p[i][0] + '.json')));
  for (const stop of ['N5','N4','N3','N2','N1','all','auto']) {
    const x = fixture();
    x.ctx.D.passages = books;
    x.ctx.fetch = async () => ({ok:true, json:async () => index});
    x.ctx.learningLevel.suggest({level:'N1'});
    x.ctx.learningLevel.choose(stop);
    x.open();
    x.ctx.learningLevel.choose(stop === 'N5' ? 'N1' : 'N5');
    await settle(20);
    const o = x.options();
    assert.ok(o, stop);
    assert.equal(o.leaves[0].origin.index, 97);
    assert.equal(o.leaves[0].key, 'bridge');
    assert.equal(o.leaves[0].target.index, 691);
    const ordinary = o.leaves.filter(l => l.key === null);
    assert.ok(ordinary.some(l => l.target.level === 'N2'), stop);
    assert.equal(ordinary[0].target.level, ['auto','N1'].includes(stop) ? 'N1' : 'N2', stop);
    if (stop === 'all') assert.deepEqual(ordinary.map(l => l.target.level), ['N2']);
    const selected = ordinary[0], indexOfChoice = o.leaves.indexOf(selected);
    let confirmed;
    await o.confirmPage(indexOfChoice, l => { confirmed = l; });
    assert.deepEqual(confirmed, selected, stop);
    o.onChange({index:indexOfChoice, align:54, revealed:true, identity:{...selected, intent:'compare'}});
    o.openOccurrence(selected.target, 'page-light-read-target');
    await settle(20);
    assert.equal(x.S.view, 'reader', stop);
    assert.equal(x.S.passageId, selected.target.passage);
    assert.equal(x.api.resumeLearningSource(), true);
    await settle(20);
    const resumed = x.options();
    assert.notEqual(resumed, o);
    assert.equal(x.S.view, 'page-light');
    assert.deepEqual(resumed.leaves[resumed.state.index], selected);
    assert.equal(resumed.state.align, 54);
    resumed.onClose();
    assert.equal(x.S.passageId, selected.origin.passage);
    assert.equal(x.heard.length, 0);
  }
});

test('a requested easier example reaches Compare before the bounded library fills with source peers', async () => {
  const make = (level, suffix, head) => {
    const id = 'bunki-graded-' + level.toLowerCase() + '-' + suffix;
    return {id, file:id + '.json', title:'散歩', authorLevel:level, lane:'graded',
      pool:'original', source:'bunki-original-reading-catalog', licence:'Bunki original', truncated:false,
      tokens:[{s:head}, {s:'橋', b:'橋', r:'はし', c:true}, {s:'を渡る。'}]};
  };
  const easy = make('N5','light', '朝、');
  const peers = ['夕方、','夜、','雨の日、','晴れた日、','仕事の後、'].map((head,i) =>
    make('N3','peer-' + i, head));
  const books = [stories[1], stories[4], ...peers, easy];
  const index = await buildEncounterIndex({articles:books}, id => books.find(b => b.id === id));
  for (const mode of ['N3','N5','auto','all','hidden']) {
    const x = fixture(), loaded = [];
    x.ctx.D.passages = books;
    x.ctx.D.libraryDiscoverable = row => mode !== 'hidden' || row !== easy;
    x.ctx.fetch = async () => ({ok:true,json:async () => index});
    x.ctx.ensureArticle = async row => { loaded.push(row.id); return row; };
    x.ctx.learningLevel.suggest({level:'N5'});
    x.ctx.learningLevel.choose(mode === 'hidden' ? 'N5' : mode);
    x.open();
    await settle(24);
    const o = x.options();
    assert.equal(o.leaves[0].key, 'bridge');
    const ordinary = o.leaves.filter(l => l.key === null);
    assert.equal(ordinary.length, 4);
    assert.equal(ordinary[0].target.passage, ['N5','auto'].includes(mode) ? easy.id : peers[0].id, mode);
    assert.equal(loaded.includes(easy.id), ['N5','auto'].includes(mode), mode);
    assert.ok(loaded.length <= 6, mode);
    o.onClose();
  }
});

test('deliberate comparisons count as shown only for this exact reader, line and owner', async () => {
  for (const how of ['shown', 'stale', 'never-painted', 'forged', 'owner', 'epoch', 'quiz']) {
    const x=fixture('reader'), row=Object.freeze(seen());
    x.ctx.getCorridorStudyBridge=()=>({readCaptures:()=>[row]});
    const before=JSON.stringify([x.S.taken,x.S.readDone,x.S.readerPos,row]);
    x.open();
    await settle(10);
    const compare=x.options();
    assert.equal(compare.intent,'compare');
    assert.equal(compare.leaves[0].origin.index,97);
    assert.equal(compare.leaves[0].target.index,691);
    if (how==='stale') compare.onClose();
    if (how==='quiz') x.S.review={pending:true};
    if (how!=='never-painted') tell(compare,true, how==='forged'
      ? {origin:{...compare.leaves[0].origin,index:96,offset:0,quote:'other'}} : {});
    if (how==='quiz') delete x.S.review;
    if (how!=='stale') compare.onClose();
    if (how==='epoch') x.ctx.recordEpoch++;
    if (how==='owner') x.ctx.bunkiSharedStudyHost={};
    x.S.view='shelf';
    const fresh=await again(x);
    assert.notEqual(fresh,compare);
    assert.equal(fresh.leaves[0].target.index,691);
    assert.equal(fresh.reread,how==='shown',how);
    assert.ok(!fresh.state?.revealed);
    assert.deepEqual(x.heard,[]);
    assert.equal(JSON.stringify([x.S.taken,x.S.readDone,x.S.readerPos,row]),before);
  }
});
test('only a current plain-to-disclosed pair spends a front, with no change to the record',async()=>{
 for(const how of ['closed','ordinary','restored','stale','wrong-anchor','epoch','paired','quiz']){
  const x=fixture('shelf');const rows=Object.freeze([Object.freeze(seen())]);
  x.ctx.getCorridorStudyBridge=()=>({readCaptures:()=>rows});
  const before=JSON.stringify([x.S.taken,x.S.readDone,x.S.readerPos,rows]);
  const o=await again(x);assert.equal(o.leaves.length,1);
  if(how!=='restored')tell(o,false);
  if(how==='stale')o.onClose();
  if(how==='quiz')x.S.review={pending:true};
  if(how!=='closed')tell(o,true,how==='wrong-anchor'?{target:{...o.leaves[0].target,offset:97}}:{});
  if(how==='quiz')delete x.S.review;
  if(how!=='stale')o.onClose();
  if(how==='epoch')x.ctx.recordEpoch++;
  if(how==='paired')x.ctx.bunkiSharedStudyHost={};
  const next=await again(x);assert.notEqual(next,o);
  assert.equal(next.reread,how==='ordinary',how);assert.equal(next.leaves[0].target.index,691);
  assert.equal(next.leaves[0].evidence.target,null);assert.ok(!next.state?.revealed);next.onClose();
  assert.deepEqual(x.heard,[]);
  assert.equal(JSON.stringify([x.S.taken,x.S.readDone,x.S.readerPos,rows]),before);
 }
});
test('a general opening follows a real goal or a finished volume, never a made-up encounter',async()=>{
 const station=JSON.parse(read('data/articles/bunki-graded-n5-station.json'));
 const book=stories[0], river=stories[1], essay=stories.at(-1);
 for(const how of ['new','N3','N4','finished','removed','denied']){
  const x=fixture('shelf');
  x.ctx.D.passages=[station,book,river,essay];
  if(how==='N3'||how==='N4')x.ctx.meGoal=()=>({level:how});
  if(how==='finished'||how==='removed')x.S.readDone={[river.id]:1200};
  if(how==='removed')x.ctx.D.libraryDiscoverable=r=>r.id!==river.id;
  if(how==='denied')x.ctx.D.passages=[station,{...book,private:true}];
  const o=await again(x);
  if(how==='denied'){assert.equal(o.leaves.length,0);o.onClose();continue}
  assert.ok(o.leaves.length>0,how);assert.equal(o.personalized,false);
  const expected=how==='N4'?book:how==='N3'||how==='finished'?river:station;
  assert.equal(o.leaves[0].origin.passage,expected.id,how);
  assert.equal(o.leaves[0].evidence.origin,null);
  assert.equal(o.leaves[0].evidence.target,null);
  assert.notEqual(o.leaves[0].target.passage,expected.id);
  assert.equal(Object.hasOwn(x.S.readDone||{},o.leaves[0].target.passage),false);
  assert.ok(!o.state?.revealed);assert.deepEqual(x.heard,[]);o.onClose();
 }
});
test('shared bridge and paired host must both own a disclosure across visits', async () => {
  for (const intent of ['compare', 'fresh']) {
    for (const how of ['same', 'replace host', 'add host', 'remove host', 'replace bridge', 'same object changes role']) {
      const x = fixture(intent === 'compare' ? 'reader' : 'shelf');
      const host = {}, bridge = how === 'same object changes role' ? host : {};
      if (how !== 'add host') x.ctx.bunkiSharedStudyHost = host;
      x.ctx.__BUNKI_SHARED_INTENT_BRIDGE__ = bridge;
      const row = Object.freeze(seen());
      x.ctx.getCorridorStudyBridge = () => ({ readCaptures: () => [row] });
      if (intent === 'compare') { x.open(); await settle(10); }
      else await again(x);
      const first = x.options();
      assert.equal(first.intent, intent);
      assert.equal(first.leaves[0].target.index, 691);
      if (intent === 'fresh') tell(first, false);
      tell(first, true);
      first.onClose();
      if (how === 'replace host' || how === 'add host') x.ctx.bunkiSharedStudyHost = {};
      if (how === 'remove host') delete x.ctx.bunkiSharedStudyHost;
      if (how === 'replace bridge') x.ctx.__BUNKI_SHARED_INTENT_BRIDGE__ = {};
      if (how === 'same object changes role') delete x.ctx.__BUNKI_SHARED_INTENT_BRIDGE__;
      x.S.view = 'shelf';
      const next = await again(x);
      assert.notEqual(first, next);
      assert.equal(next.intent, 'fresh');
      assert.equal(next.leaves[0].target.index, 691);
      assert.equal(next.reread, how === 'same', intent + ' / ' + how);
      assert.ok(!next.state?.revealed);
      assert.deepEqual(x.heard, []);
      next.onClose();
    }
  }
});

test('same shared host across two rooms, replacement or retirement on a later click',async()=>{
 const x=fixture('shelf'),host={closed:()=>false};
 x.ctx.bunkiSharedStudyHost=host;
 x.ctx.isSharedHostClosed=h=>h.closed();
 x.ctx.getCorridorStudyBridge=()=>({readCaptures:()=>[seen()]});
 const o=await again(x);tell(o,false);tell(o,true);o.onClose();
 x.S.view='tray';const second=await again(x);assert.equal(second.reread,true);
 tell(second,false);host.closed=()=>true;
 let accepted=false;await second.confirmPage(0,()=>{accepted=true});
 assert.equal(accepted,false);second.onClose();
 x.ctx.bunkiSharedStudyHost={closed:()=>false};x.S.view='me';
 const third=await again(x);assert.equal(third.reread,false);third.onClose();
});
