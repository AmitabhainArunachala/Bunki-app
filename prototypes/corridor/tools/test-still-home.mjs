// A no-WebGL handoff in memory, using the private host, real tables and
// production chart. No graphics context, network, personal data or browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createLearningLevel, levelCode, LEVELS } from '../modules/learning-level.mjs';
import { makeChartShelf } from '../sky/star7/chart-shelf.mjs';
import { stillAtLevel, stillIndex, stillKana } from '../sky/star7/chart-still.mjs';
import { nightInk } from '../sky/star7/chart-ink.mjs';
import { visitExchange } from '../sky/visit-exchange.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url),'utf8');
const data = file => JSON.parse(read('data/share_alike/' + file + '.json'));
const D = {kanji:data('kanji').kanji, words:data('words').words, dict:data('dict').words};
const sky = data('sky'), stars = JSON.parse(read('sky/star6/sky-stars.json'));
const river = JSON.parse(read('sky/star6/sky-kana.json'));
const app = read('corridor.js'), mount = read('sky/mount.mjs'), still = read('sky/star7/chart-still.mjs');
const part = (text,a,b) => {
  const i = text.indexOf(a), j = text.indexOf(b,i + a.length);
  assert.ok(i >= 0 && j > i,a);
  return text.slice(i,j);
};
const fn = (source,name) => part(source,'function ' + name + '(', '\n}') + '\n}';
const bridge = part(app,'let posterReady = null;',"if (typeof window !== 'undefined' && !window.__CORRIDOR_BUNDLE__) {")
  .replace("import('./sky/star7/chart-still.mjs')","moduleFor('chart')")
  .replace("import('./poster/poster-app.mjs')","moduleFor('wall')");
const declarations = [
  part(app,'const KATA_TO_HIRA_OFFSET =','function kataToHira('),
  part(app,'const KANA_VOWEL_ROWS =','function kanaReadingKey('),
  ...['kataToHira','kanaReadingKey','discoveryWordGrade'].map(n => fn(app,n)),
  part(still,'const names =','// Reuse'),part(still,'const sheetInk =','async function source('),
  still.slice(still.indexOf('export async function showStillChart(')).replace(/^export /gm,''),
  bridge,part(app,"  window.addEventListener('bunki:still-sky'", "  void import('./prototype-layer.mjs')"),
  // No catalogue has been mounted on the software path, but giveBack
  // still runs the normal release path for any outstanding requests.
  'let joined = null, releaseReader = null, contextUrl = null, dataUrl = null;',
  ...['drawingRefused','failure','dropJoined','giveBack'].map(n => fn(mount,n)),
].join('\n');

// Share the fixture DOM used to test the dialog, without running its tests.
const fixture = read('../../scripts/ci/chart-still.node.mjs');
const { Element, many, all } = vm.runInNewContext(part(fixture,'class Element {','function withDocument(') +
  '\n({Element,many,all})',{assert});
const done = () => new Promise(resolve => setImmediate(resolve));
function runner({search='', lang='bi', mode='N5', fail=false}={}) {
  const writes = [], opened = [], calls = [], attrs = new Set();
  const S = {view:'drift',ready:true,lang,stack:[],navigationDepartures:0};
  const control = createLearningLevel({getItem:()=>mode,setItem:(key,value)=>{mode=value;writes.push([key,value]);}});
  let observer, sheet, wallExit, release, defer, waitIndex, waitWall, modal;
  const document = {
    activeElement:null, hidden:false,
    createElement:tag => new Element(tag,document),
    documentElement:{ hasAttribute:k=>attrs.has(k), removeAttribute:k=>attrs.delete(k) },
    getElementById:id => id === 'sheet' ? sheet : all(body).find(el=>el.id===id),
    querySelector(q) {
      if (q.includes('#sheet') && sheet) return sheet;
      if (q.includes('dialog[open]') && modal) return modal;
      if (q==='#still-sky .nc-query') return many(body,'nc-query')[0];
      return q.includes('#bunki-poster-root') ? wallClose : null;
    },
  };
  const body = document.body = document.createElement('body');
  const layer = document.createElement('div'), gate = document.createElement('button');
  const wallClose = document.createElement('button'), rail = document.createElement('div');
  gate.id = 'ginga-symbol'; layer.id = 'drift-layer'; rail.id = 'lvl';
  body.append(layer,gate,wallClose); layer.append(rail);
  layer.contains = el => all(layer).includes(el);
  document.addEventListener = body.addEventListener.bind(body);
  document.removeEventListener = body.removeEventListener.bind(body);
  const window = document.createElement('window');
  window.dispatchEvent = event => window.fire(event.type);
  window.__bunkiSkyApp = {state:'loading'};
  window.__DRIFT__ = {
    canNavigate:()=>true, hide(){layer.inert=true; calls.push('pause');},
    show(){layer.inert=false; calls.push('resume');},
  };
  const lookup = word => D.dict[word] || D.words[word];
  const arrive = (kind,id,reading,current) => {
    if (!current()) return false;
    opened.push({kind,id,reading});
    sheet = {dataset:{node:kind+':'+id}};
    S.stack.push({kind,id}); layer.inert=true; observer();
    return true;
  };
  window.__BUNKI_OPEN_ENTRY = {
    has:(kind,id)=>!!(kind === 'kanji' ? D.kanji[id] : lookup(id)),
    open(kind,id,reading,current) {
      if (defer) return new Promise(resolve => { release=()=>resolve(arrive(kind,id,reading,current)); });
      return arrive(kind,id,reading,current);
    },
  };
  const poster = {open(opts) {
    wallExit=opts.onWallExit; attrs.add('data-poster-open'); calls.push('wall'); observer();
  }};
  const context = vm.createContext({
    document,window,nightInk,makeChartShelf,levelCode,learningLevel:control,stillAtLevel,stillIndex,stillKana,
    S,D,lookup,URLSearchParams,location:{hash:'',search},recordEpoch:1,recordDeparted:false,personalHost:false,
    queueMicrotask,setTimeout,clearTimeout,CustomEvent:class{constructor(type){this.type=type;}},
    MutationObserver:class{constructor(fn){observer=fn;}observe(){}disconnect(){observer=()=>{};}},
    status:window.__bunkiSkyApp,visits:visitExchange(control,()=>null),streetWord:null,gaveBack:false,host:null,api:null,switchEl:null,oldGiveBack(){},
    settle:(state,reason)=>Object.assign(window.__bunkiSkyApp,{state,reason}),console:{error(){}},
    tx:(ja,en)=>lang==='ja'?ja:en,bi:()=>lang!=='ja',posterHost:()=>({}),mountedWall:null,
    closeGateMenu(){S.navOpen=false;calls.push('gate-redraw');},showReaderToast(){calls.push('toast');},
    moduleFor:async name => name==='wall' ? {mountKanjiPoster:async()=>{await waitWall;return poster;}} : {showStillChart:context.showStillChart},
    async source(path) {
      if (waitIndex) await waitIndex;
      if (fail) throw Error('Unavailable');
      if (path.endsWith('/sky.json')) return sky;
      if (path.endsWith('/sky-stars.json')) return stars;
      if (path.endsWith('/sky-kana.json')) return river;
      throw Error(path);
    },
  });
  vm.runInContext(declarations,context);
  return {
    S,layer,gate,body,window,document,control,calls,opened,context,writes,
    open:async () => { context.giveBack(new Error('no webgl2')); await done(); },
    back() {S.stack=[];sheet=null;context.wakeSkyField();observer();},
    wallBack() {attrs.delete('data-poster-open');wallExit();observer();},
    holdIndex() {let finish;waitIndex=new Promise(done=>{finish=done;});return finish;},
    holdEntry() {defer=true;},resolveEntry() {return release();},
    holdWall() {let finish;waitWall=new Promise(done=>{finish=done;});return finish;},
    changed() {observer();},modal(value) {modal=value;observer();},
    one(cls) {const first=many(body,cls)[0];assert.ok(first,cls);return first;},
  };
}

test('no WebGL gives back a nonmodal bilingual sky, one live rail, actual words and a full Wall round trip',async()=>{
  for (const lang of ['ja','bi']) {
    const r=runner({lang});
    await r.open();
    const {layer,body,one,control,document}=r;
    assert.equal(r.window.__bunkiSkyApp.state,'gave-back');
    assert.equal(r.window.__bunkiSkyApp.reason,'no webgl2');
    assert.equal(layer.inert,false);
    assert.equal(layer.dataset.stillHome,'1');
    assert.equal(document.activeElement,null);
    assert.equal(all(body).filter(el=>el.tagName==='DIALOG'||el.tagName==='SELECT').length,0);
    assert.equal(one('nc-sheet').tagName,'SECTION');
    assert.equal(many(body,'nc-mark').length,8);
    for(const code of LEVELS) {
      control.choose(code);
      for(const mark of many(body,'nc-mark')) {
        mark.click();
        const guide=one('nc-guide');
        const text=many(guide,'nc-glyph')[0].textContent;
        assert.equal(r.context.discoveryWordGrade(text,(D.dict[text]||D.words[text]).r),code);
      }
    }
    const wall=one('nc-wall'), list=one('nc-list');
    list.scrollTop=153; wall.click(); await done();
    assert.deepEqual(r.calls,['pause','wall']);
    assert.equal(layer.inert,true);
    assert.equal(control.mode,'N1');
    r.wallBack();
    assert.equal(layer.inert,false);
    assert.ok(document.activeElement===wall);
    assert.equal(list.scrollTop,153);
    assert.equal(r.writes.length,4);
    one('nc-close').click();
    assert.ok(document.activeElement===r.gate);
    assert.equal(many(body,'nc-sheet').length,0);
    assert.equal(layer.dataset.stillHome,undefined);
    assert.equal(r.calls.at(-1),'resume');
    r.context.wakeSkyField(); await done();
    assert.equal(many(body,'nc-sheet').length,0);
  }
});

test('each level offers verified words, identifies their actual letter and opens what it showed', async()=>{
  const r=runner();
  await r.open();
  const {body,one,control}=r;
  const samples=new Map();
  for (const code of LEVELS) {
    control.choose(code);
    const shown=new Set();
    for (const mark of many(body,'nc-mark')) {
      mark.click();
      const list=one('nc-list');
      const rows=many(list,'nc-row').filter(row=>many(row,'nc-sample').length);
      assert.ok(rows.length>0);
      for (const row of rows) {
        const sample=many(row,'nc-sample')[0];
        const word=sample.textContent;
        const reading=(D.dict[word]||D.words[word]).r;
        assert.equal(r.context.discoveryWordGrade(word,reading),code);
        const letters=many(sample,'nc-shared');
        assert.ok(letters.length && letters.every(l=>word.includes(l.textContent)));
        assert.equal(many(row,'nc-mini')[0].textContent,word);
        assert.ok(row.getAttribute('aria-label').includes(word));
        shown.add(word);
      }
      const word=many(rows[0],'nc-sample')[0].textContent;
      rows[0].click();
      assert.equal(many(one('nc-guide'),'nc-glyph')[0].textContent,word);
      one('nc-family-back').click();
    }
    for (const other of samples.values()) assert.ok(![...shown].some(w=>other.has(w)));
    samples.set(code,shown);
  }
});

test('preview retunes the same map, cancel restores family and list, and exact search survives a grade change',async()=>{
  const r=runner();
  await r.open();
  const {one,control,body,document}=r;
  const list=one('nc-list'), nav=one('nc-regions');
  many(body,'nc-row').find(x=>!x.className.includes('nc-guide')).click();
  const original=list.textContent;
  one('nc-guide').focus();
  list.scrollTop=64;nav.scrollLeft=35;
  control.preview('N1');
  assert.equal(one('nc-level').textContent,'N1');
  assert.notEqual(list.textContent,original);
  control.cancel();
  assert.equal(list.textContent,original);
  assert.equal(list.scrollTop,64);
  assert.equal(nav.scrollLeft,35);
  assert.ok(document.activeElement===one('nc-guide'));
  control.preview('N2');r.gate.focus();control.cancel();
  assert.ok(document.activeElement===r.gate);
  assert.equal(r.writes.length,0);
  one('nc-sheet').fire('keydown',{key:'Escape'});
  assert.equal(many(body,'nc-family-back').length,0);
  assert.equal(many(body,'nc-sheet').length,1);
  const query=one('nc-query');
  query.value='一昨年';query.fire('input');
  control.choose('N2');
  assert.equal(query.value,'一昨年');
  const row=many(body,'nc-row').find(el=>el.textContent.includes('おととし'));
  assert.ok(row);
  list.scrollTop=32; row.click();
  assert.deepEqual(r.opened,[{kind:'word',id:'一昨年',reading:'おととし'}]);
  r.back();
  assert.equal(list.scrollTop,32);
  assert.ok(document.activeElement===row);
  one('nc-sheet').fire('keydown',{key:'Escape'});
  assert.equal(many(body,'nc-sheet').length,0);
  assert.ok(document.activeElement===r.gate);
});

test('late entry cannot launch after a different gesture, and a vacancy in the N1 kana river stays empty',async()=>{
  const r=runner();
  await r.open();
  r.holdEntry();
  r.one('nc-guide').click();
  r.body.fire('pointerdown');
  r.resolveEntry();await done();
  assert.equal(r.opened.length,0);
  r.one('nc-river-toggle').click();
  assert.ok(many(r.body,'nc-kana').length);
  r.control.preview('N1');
  assert.equal(many(r.body,'nc-kana').length,0);
  r.control.cancel();
  assert.ok(many(r.body,'nc-kana').length);
  r.control.choose('N1');
  assert.equal(many(r.body,'nc-kana').length,0);
  assert.equal(many(r.body,'nc-empty').length,1);
});

test('the navigation chart reuses the same query and never introduces a second level picker',async()=>{
  const r=runner();
  await r.open();
  const query=r.one('nc-query');query.value='風';query.fire('input');
  r.S.navOpen=true;r.changed();
  assert.equal(r.layer.inert,true);
  await r.context.openStillDoor('chart');
  assert.equal(r.layer.inert,false);
  assert.equal(many(r.body,'nc-sheet').length,1);
  assert.ok(query===r.document.activeElement);
  assert.equal(query.value,'風');
  assert.equal(all(r.body).filter(el=>el.tagName==='DIALOG'||el.tagName==='SELECT').length,0);
});

test('the actual inherited pointer and keyboard rail drives the still sky while the old engine sleeps',async()=>{
  const r=runner({mode:'auto'});
  const {window,document,layer,control,one}=r;
  const rail=document.getElementById('lvl');
  rail.getBoundingClientRect=()=>({top:20,height:360});
  rail.classList.remove=k=>rail.classList.toggle(k,false);
  rail.toggleAttribute=function(name,value){if(value)this.setAttribute(name,'');else delete this.attrs[name];};
  const create=tag=>{
    const element=new Element(tag,document);
    element.style={};
    element.toggleAttribute=rail.toggleAttribute;
    return element;
  };
  for(const id of ['lvlLabels','lvlHandle','lvlInfo']) {
    const node=create('div');node.id=id;rail.append(node);
  }
  // Only the generated level handler runs. The old field's internal
  // animation hook is inert in this fixture, as are document timers.
  const input=part(read('drift-layer.js'),'const lvlEl=document.getElementById("lvl");','\nnew MutationObserver(()=>lvlPaint(');
  vm.runInNewContext(input+'\nbindLearningLevel(source);',{
    document:{getElementById:document.getElementById,createElement:create,addEventListener:document.addEventListener},
    addEventListener:window.addEventListener.bind(window),setTimeout:()=>0,clearTimeout(){},
    WBIG:[],recordPending:new Set(),recordCueRun:false,__layer:layer,source:control,level:0,
    uiT:(ja,en)=>en,clamp:(x,l,h)=>Math.min(h,Math.max(l,x)),clearBloom(){},collapseUnfold(){},
    buildDeck:()=>[],nodes:[],rePri(){},ACTIVE:new Set(),ripple(){},vh:()=>800,refreshActive(){},
  });
  control.suggest({level:'N4'});await r.open();
  assert.equal(rail.getAttribute('aria-valuetext'),'Auto · N4');
  assert.equal(one('nc-level').textContent,'N4');
  const original=one('nc-guide').textContent;
  rail.fire('pointerdown',{pointerId:31,button:0,clientY:80});
  assert.equal(one('nc-level').textContent,'N1');
  assert.notEqual(one('nc-guide').textContent,original);
  window.fire('pointermove',{pointerId:31,clientY:200});
  assert.equal(one('nc-level').textContent,'N3');
  window.fire('pointercancel',{pointerId:31});
  assert.equal(one('nc-guide').textContent,original);
  assert.equal(r.writes.length,0);
  rail.fire('pointerdown',{pointerId:32,button:0,clientY:80});
  window.fire('pointerup',{pointerId:32,clientY:140});
  assert.equal(one('nc-level').textContent,'N2');
  assert.equal(rail.getAttribute('aria-valuetext'),'N2');
  rail.fire('keydown',{key:'ArrowUp'});
  assert.equal(one('nc-level').textContent,'N1');
  rail.fire('keydown',{key:'End'});
  assert.equal(one('nc-level').textContent,'All');
  rail.fire('keydown',{key:'Home'});
  assert.equal(one('nc-level').textContent,'N4');
  r.one('nc-wall').click();await done();
  rail.fire('keydown',{key:'End'});
  assert.equal(control.mode,'auto');
  assert.deepEqual(r.writes.map(pair=>pair[1]),['N2','N1','all','auto']);
});

test('a late Wall import yields to newer input and stays usable on the next explicit tap',async()=>{
  for(const type of ['pointerdown','wheel','click','keydown']) {
    const r=runner(), unlock=r.holdWall();
    await r.open();
    const wall=r.one('nc-wall');
    wall.click();
    await done();
    r.window.fire(type);
    unlock();await done();
    assert.deepEqual(r.calls,['pause']);
    assert.equal(r.layer.inert,false);
    wall.click();await done();
    assert.equal(r.calls.at(-1),'wall');
    r.wallBack();
    assert.ok(r.document.activeElement===wall);
    assert.equal(r.writes.length,0);
  }
});

test('a pending guide retires on level change or another dialog, explicit search and the map survive',async()=>{
  const r=runner();
  await r.open();r.holdEntry();
  const chart=r.one('nc-sheet');
  for(const event of [()=>r.control.choose('N2'),()=>r.modal({})]) {
    r.one('nc-guide').click();event();r.resolveEntry();await done();
    assert.equal(r.opened.length,0);
    r.modal(null);
    assert.ok(chart===r.one('nc-sheet'));
    assert.equal(r.layer.inert,false);
  }
  const query=r.one('nc-query');query.value='一昨年';query.fire('input');
  many(r.body,'nc-row').find(el=>el.textContent.includes('おととし')).click();
  r.control.choose('N3');r.resolveEntry();await done();
  assert.deepEqual(r.opened,[{kind:'word',id:'一昨年',reading:'おととし'}]);
  r.back();
  assert.equal(query.value,'一昨年');
  assert.equal(r.one('nc-level').textContent,'N3');
});

test('a sleeping field follows the rail and gives up focus to live navigation, hiding and a different owner',async()=>{
  const r=runner();
  await r.open();
  const chart=r.one('nc-sheet');
  r.S.view='reader';r.window.__DRIFT__.hide();r.changed();
  r.control.choose('N2');r.gate.focus();
  assert.equal(r.layer.inert,true);
  r.S.view='drift';r.context.wakeSkyField();
  assert.equal(r.layer.inert,false);
  assert.equal(r.one('nc-level').textContent,'N2');
  assert.ok(r.one('nc-sheet')===chart);
  r.S.navOpen=true;r.changed();
  assert.equal(r.layer.inert,true);
  r.S.navOpen=false;r.changed();
  assert.equal(r.layer.inert,false);
  r.document.hidden=true;r.window.__DRIFT__.hide();r.changed();
  assert.equal(r.layer.inert,true);
  r.document.hidden=false;r.context.wakeSkyField();
  assert.equal(r.layer.inert,false);
  assert.ok(r.document.activeElement===r.gate);
  r.body.fire('keydown',{key:'Escape'});
  assert.equal(many(r.body,'nc-sheet').length,0);
  assert.equal(r.calls.at(-1),'resume');
  const lost=runner();
  await lost.open();
  lost.context.recordDeparted=true;lost.context.recordEpoch++;lost.changed();
  assert.equal(lost.layer.inert,true);
  assert.equal(lost.calls.includes('resume'),false);
  assert.equal(many(lost.body,'nc-sheet').length,0);
  assert.equal(lost.layer.dataset.stillHome,undefined);
});

test('startup honors the off switch, owner and deep links and handles a software renderer with reduced motion',async()=>{
  const entry=[
    fn(mount,'offReason'),fn(mount,'engineChoice'),
    part(mount,'const SOFTWARE =',"\n/** '' where"),
    'async '+fn(mount,'mountOnce'),'async '+fn(mount,'mountStars'),
    "const off=offReason();if(off)settle('off',off);else mountOnce();",
  ].join('\n');
  for(const [options,state,reason,chart] of [
    [{},'gave-back','no webgl2',true],
    [{search:'?sky=0'},'off','asked',false],
    [{stored:'0'},'off','asked',false],
    [{driven:true},'off','driven',false],
    [{another:true},'stood-down','another sky is mounting',false],
    [{search:'?sky=1&skydir=star7',driven:true,software:true},'gave-back','software drawing',true],
    [{search:'?sky=1&read=river&word=leaf'},'gave-back','no webgl2',false],
  ]) {
    const r=runner(options);
    r.window.matchMedia=()=>({matches:true});
    if(options.another)r.window.__bunkiSkyMount='other';
    if(options.software) {
      const create=r.document.createElement;
      r.document.createElement=tag=>tag==='canvas'
        ? {getContext:()=>({getExtension:()=>null,getParameter:()=>'SwiftShader'})}
        : create(tag);
    }
    Object.assign(r.context,{
      visitChoice:()=>null,localStorage:{getItem:()=>options.stored},navigator:{webdriver:!!options.driven},
    });
    await vm.runInContext(entry,r.context);await done();
    assert.equal(r.window.__bunkiSkyApp.state,state);
    assert.equal(r.window.__bunkiSkyApp.reason,reason);
    assert.equal(many(r.body,'nc-sheet').length,Number(chart));
    assert.equal(r.writes.length,0);
  }
});

test('an unavailable map, off switch, live sky, owner or late gesture cannot steal the field',async()=>{
  for (const options of [{fail:true},{search:'?sky=0'},{search:'?room=shelf'},{search:'?read=story&word=field'}]) {
    const r=runner(options);
    await r.open();
    assert.equal(many(r.body,'nc-sheet').length,0);
    assert.equal(r.calls.length,0);
    assert.equal(r.writes.length,0);
  }
  for (const invalidate of [
    r=>{r.S.view='reader';},r=>{r.S.navOpen=true;},r=>{r.context.recordEpoch++;},r=>{r.document.hidden=true;},
    r=>{r.window.__SKY__={};},r=>{r.window.fire('pointerdown');},r=>{r.window.fire('keydown');},
  ]) {
    const r=runner(), release=r.holdIndex();
    await r.open();invalidate(r);release();await done();
    assert.equal(many(r.body,'nc-sheet').length,0);
    assert.equal(r.calls.length,0);
  }
  const active=runner();
  active.window.__bunkiSkyApp.state='mounted';
  active.window.__SKY__={};
  active.window.fire('bunki:still-sky');await done();
  assert.equal(many(active.body,'nc-sheet').length,0);
});
