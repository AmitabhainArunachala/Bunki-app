// Drive the real 表 seal, host listener, stylesheet/mount gate, opening,
// level application and Back in memory. No graphics, storage or browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { gradesFor } from '../modules/learning-level.mjs';
import { COLOR_MODES, ORDER_MODES } from '../poster/poster-data.mjs';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const app = read('corridor.js'), poster = read('poster/poster-app.mjs'), web = read('sky/star6/sky-web.js');
function part(text, start, end) {
  const a = text.indexOf(start), b = text.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, start);
  return text.slice(a, b);
}
const gate = part(app, 'let posterReady = null;', 'function stillHome()')
  .replace("import('./poster/poster-app.mjs')", "importPoster()");
const listener = part(app, "  window.addEventListener('bunki:open-poster'", "  window.addEventListener('bunki:still-sky'");
const launch = part(web, "    const posterBtn = seal('表'", '    const frontBtn = ');
const mount = part(poster, 'function ensureCss()', 'function createKanjiPoster(').replace('export async', 'async');
const doors = part(poster, '  let onWallExit = null;', '    setFilter,\n    addFilter,');
const levels = part(poster, '  function applyStudyLevel()', '  function effectiveScope()') +
  part(poster, '  function syncCompatFilter()', '  function addFilter(');
const tick = () => new Promise(resolve => setImmediate(resolve));

function fixture(lang = 'bi') {
  const noop = () => {}, timers = new Map(), notices = [], log = [], roots = new Set();
  const S = { ready:true, stack:[], view:'drift', lang, navigationDepartures:0, wordEntrySerial:0 };
  const window = new EventTarget(), learningLevel = { value:'N2' };
  const h = { log, notices, window, S, timers, roots, learningLevel, mounts:0, imports:0 };
  class Node extends EventTarget {
    dataset = {};
    attrs = new Map();
    classList = { add:noop, remove:noop };
    isConnected = true;
    hasAttribute(k) { return this.attrs.has(k); }
    setAttribute(k,v) { this.attrs.set(k,v); }
    removeAttribute(k) { this.attrs.delete(k); }
    remove() { this.isConnected = false; if (h.link === this) h.link = null; roots.delete(this); }
    focus({preventScroll}) { assert.ok(preventScroll); h.focus = this; }
  }
  class Button extends Node {
    getClientRects() { return this.offscreen ? [] : [{}]; }
    closest() { return this.hidden ? this : null; }
    matches(selector) { return selector.includes('data-sky-atlas') && 'skyAtlas' in this.dataset; }
    dispatchEvent(event) {
      assert.equal(event.type, 'bunki:open-poster');
      assert.ok(event.composed && event.bubbles);
      event.composedPath = () => [this, window];
      return window.dispatchEvent(event);
    }
  }
  const button = h.button = new Button(), back = h.back = new Button();
  const sky = h.sky = window.__SKY__ = {
    ok:true, S:{}, setPaused(on) { this.S.paused = on; },
    wrap:{ isConnected:true, contains:b => b === button && b.isConnected, querySelector:() => h.dialog }
  };
  const document = h.document = {
    documentElement:new Node(), createElement:() => new Node(),
    head:{append(link) { assert.ok(!h.link); h.link = link; }},
    querySelector(selector) {
      if (selector === 'link[data-poster-css]') return h.link;
      if (selector === '#bunki-poster-root [data-act="close"]') return back;
      return h.sheet;
    }
  };
  const context = h.context = {
    S, window, document, HTMLButtonElement:Button, getComputedStyle:b => ({visibility:b.covered?'hidden':'visible'}),
    recordEpoch:2, recordDeparted:false, mountedWall:null, showReaderToast:text => notices.push(text),
    tx:(ja,en) => lang === 'ja' ? ja : en, posterHost:() => ({}), console:{warn:noop},
    URL, AbortController, HERE:new URL('../poster/', import.meta.url), learningLevel, gradesFor,
    setTimeout(fn,delay) { timers.set(fn, delay); return fn; }, clearTimeout:fn => timers.delete(fn),
    async importPoster() {
      h.imports++;
      if (h.rejectImport) throw Error('offline');
      await h.deferImport;
      return {mountKanjiPoster:context.mountKanjiPoster};
    },
    createKanjiPoster(host, root, signal) {
      roots.add(root);
      h.mounts++;
      window.addEventListener('trial', () => log.push('trial'), {signal});
      if (h.rejectMount) throw Error('mount');
      const state = h.state = {open:false, filters:[], colorBy:'mono', orderBy:'grade'};
      return runInNewContext('(() => {' + levels + doors + '};})()', {
        root, state, window, document, gradesFor, learningLevel, COLOR_MODES, ORDER_MODES, radicalVisit:null,
        el:() => new Node(), games:{isOpen:() => false, close:noop}, bench:{reset:noop},
        practice:{close:noop}, acBox:new Node(), closeAllPops:noop, clearAcHits:noop,
        stopEntryReturnWatch:noop, strokeBox:{destroy:noop}, data:{enrichCorpora:noop},
        canvasEngine:{setPaused:noop, resize:noop}, setFilter:f => { state.filters = [f]; },
        renderPoster() { if (h.rejectPaint) throw Error('paint'); log.push('paint'); }
      });
    }
  };
  runInNewContext([mount,gate,listener].join('\n'),context);
  runInNewContext(launch, { S:sky.S, CustomEvent, opt:{lang}, seal(glyph, tip, fn, name) {
    assert.equal(glyph, '表'); assert.ok(tip && name); h.tap = fn; return button;
  }});
  h.legacy = detail => window.dispatchEvent(new CustomEvent('bunki:open-poster',{detail}));
  h.expire = ms => { const trigger = [...timers].find(([,delay]) => delay === ms); assert.ok(trigger); trigger[0](); };
  h.css = async (ok = true) => {
    await tick();
    assert.ok(h.link);
    if (ok) h.link.sheet = {};
    h.link.dispatchEvent(new Event(ok ? 'load' : 'error'));
    await tick();
  };
  h.busy = () => button.hasAttribute('aria-busy');
  h.active = () => document.documentElement.hasAttribute('data-poster-open');
  return h;
}

test('one eager listener, one early tap during preload, latest committed level and explicit Back',async()=>{
  assert.equal((app + poster).match(/addEventListener\('bunki:open-poster'/g)?.length, 1);
  assert.match(poster,/orderBy: 'grade',\s*colorBy: 'mono'/);
  const h=fixture();
  const preload=h.context.bootKanjiPoster();
  h.tap(); await tick();
  assert.ok(h.busy() && h.link);
  assert.equal(h.active(),false);
  assert.ok(!h.sky.S.paused && !h.focus);
  assert.equal(h.imports,1);
  h.learningLevel.value='N1';
  await h.css();
  const wall=await preload;
  assert.ok(h.active() && h.sky.S.paused && !h.busy());
  assert.equal(h.focus,h.back);
  assert.equal(h.state.filter.value,'N1');
  assert.deepEqual([...h.state.filter.grades],gradesFor('N1'));
  assert.deepEqual(h.log,['paint']);
  assert.equal(h.timers.size,0);
  wall.exitWall();
  assert.equal(h.focus,h.button);
  assert.ok(!h.active() && !h.sky.S.paused);
  h.learningLevel.value='';
  h.tap(); // Warm opens synchronously.
  assert.ok(h.active());
  assert.equal(h.state.filters.length,0);
  assert.equal(h.mounts,1);
  assert.equal(h.imports,1);
  h.tap(); // A covered seal cannot toggle by accident.
  assert.ok(h.active());
  h.legacy();
  assert.ok(!h.active());
  assert.equal(h.focus,h.button);
});

test('parallel direct mount and preload share an in-flight stylesheet and one published root',async()=>{
  const h=fixture();
  const direct=h.context.mountKanjiPoster({}), preload=h.context.bootKanjiPoster();
  await tick();
  assert.ok(h.link && !h.mounts && !h.window.__BUNKI_POSTER__);
  await h.css();
  assert.equal(await direct,await preload);
  assert.equal(h.window.__BUNKI_POSTER__,h.context.mountedWall);
  assert.equal(h.mounts,1);
  assert.equal(h.roots.size,1);
  assert.equal(h.timers.size,0);
  assert.ok(!h.active() && !h.focus);
  h.tap(); assert.deepEqual(h.log,['paint']);
});

test('two fast requests share the same load and open only once',async()=>{
  const h=fixture();
  h.tap(); h.tap(); await tick();
  assert.ok(h.busy());
  await h.css();
  assert.deepEqual(h.log,['paint']);
  assert.equal(h.mounts,1);
  assert.equal(h.timers.size,0);
  assert.ok(h.active() && !h.busy());
});

test('gesture, keyboard and lifecycle cancellation never cover the next destination',async()=>{
  for (const type of ['pointerdown','touchstart','keydown','wheel','click','visibilitychange','pagehide']) {
    const h=fixture();
    h.tap();
    h.window.dispatchEvent(new Event(type));
    assert.ok(!h.busy(),type);
    await h.css();
    assert.ok(!h.active() && !h.focus && !h.sky.S.paused,type);
    assert.deepEqual(h.log,[]);
    assert.deepEqual(h.notices,[]);
    assert.equal(h.timers.size,0);
    h.tap();
    assert.ok(h.active());
  }
});

test('late arrival requires the same live record, sky, sheet state, route and seal',async()=>{
  for (const change of [
    h=>h.context.recordEpoch++, h=>h.context.recordDeparted=true, h=>h.S.lang='ja',
    h=>h.S.navigationDepartures++, h=>h.S.wordEntrySerial++, h=>h.S.ready=false,
    h=>h.S.view='reader', h=>h.S.stack.push({}), h=>h.S.strokes={}, h=>h.S.navOpen=true,
    h=>h.document.hidden=true, h=>h.sheet={}, h=>h.dialog={}, h=>h.sky.S.dead=true,
    h=>h.sky.S.paused=true, h=>h.sky.wrap.isConnected=false, h=>h.window.__SKY__={...h.sky},
    h=>h.button.remove(), h=>h.button.hidden=true, h=>h.button.disabled=true,
    h=>h.button.offscreen=true, h=>h.button.covered=true,
    h=>h.document.documentElement.setAttribute('data-lens-open','1')
  ]) {
    const h=fixture();
    h.tap();
    change(h);
    await h.css();
    assert.ok(!h.active() && !h.focus && !h.busy(), String(change));
    assert.deepEqual(h.notices,[]);
    assert.deepEqual(h.log,[]);
  }
});

test('invalid or retired launch cannot start loading or steal return focus',async()=>{
  const h=fixture();
  h.button.disabled=true; h.tap();
  h.button.disabled=false; h.sky.S.dead=true; h.tap();
  h.sky.S.dead=false;
  const foreign=new CustomEvent('bunki:open-poster');
  foreign.composedPath=()=>[h.back,h.window];
  h.window.dispatchEvent(foreign);
  for (const detail of ['bad', [], {filter:{}}, {onWallExit:true}]) h.legacy(detail);
  assert.equal(h.imports,0);
  h.tap(); await h.css();
  h.context.recordEpoch++;
  h.context.mountedWall.exitWall();
  assert.notEqual(h.focus,h.button);
});

test('import, stylesheet, hung link, partial mount and first paint recover on a fresh tap',async()=>{
  for (const failure of ['rejectImport','rejectCss','hangCss','rejectMount','rejectPaint']) {
    const h=fixture(failure==='rejectCss' ? 'ja' : 'bi');
    h[failure]=true; h.tap(); await tick();
    if (failure==='hangCss') h.expire(8000);
    else if (failure!=='rejectImport') await h.css(failure!=='rejectCss');
    await tick();
    assert.ok(!h.active() && !h.busy() && !h.sky.S.paused && !h.focus,failure);
    assert.equal(h.notices.length,1,failure);
    assert.match(h.notices[0],failure==='rejectCss' ? /もう一度/ : /try again/);
    assert.equal(h.timers.size,0);
    if (failure==='hangCss' || failure==='rejectCss') assert.equal(h.link,null);
    if (failure==='rejectMount') assert.equal(h.roots.size,0);
    h[failure]=false; h.tap(); await tick();
    if (!h.link?.sheet) await h.css();
    h.window.dispatchEvent(new Event('trial'));
    assert.equal(h.roots.size,1);
    assert.deepEqual(h.log,['paint','trial'],failure);
    assert.ok(h.active() && h.sky.S.paused && !h.busy());
  }
});

test('a suspended import can finish after timeout without opening out of turn',async()=>{
  const h=fixture();
  let release;
  h.deferImport=new Promise(resolve=>{release=resolve;});
  h.tap();
  h.expire(10000); await tick();
  assert.equal(h.notices.length,1);
  assert.ok(!h.active() && !h.busy());
  release(); await tick();
  assert.deepEqual(h.log,[]);
  assert.ok(!h.link && !h.mounts && !h.active());
  h.tap(); await h.css();
  assert.equal(h.imports,2);
  assert.ok(h.active());
});

test('retry need not wait for a stalled import, and its late rejection cannot evict a working mount',async()=>{
  const h=fixture();
  let reject;
  h.deferImport=new Promise((resolve,no)=>{reject=no;});
  h.tap();
  h.expire(10000); await tick();
  h.deferImport=null;
  h.legacy({colorBy:'invented',orderBy:'missing'}); await h.css();
  assert.ok(h.active());
  assert.equal(h.state.colorBy,'mono');
  assert.equal(h.state.orderBy,'grade');
  reject(Error('late')); await tick();
  assert.equal(await h.context.bootKanjiPoster(),h.context.mountedWall);
  assert.equal(h.imports,2);
  assert.equal(h.mounts,1);
  assert.equal(h.notices.length,1);
});

test('the legacy window event keeps explicit filters, chosen colours and exit behavior',async()=>{
  const h=fixture();
  let exits=0;
  const filter={type:'radical',value:'水'};
  h.legacy({filter,colorBy:'grade',orderBy:'radical',onWallExit(){ exits++; }});
  await h.css();
  assert.ok(h.active());
  assert.equal(h.state.filters[0],filter);
  assert.equal(h.state.colorBy,'grade');
  assert.equal(h.state.orderBy,'radical');
  h.legacy();
  assert.equal(exits,1);
  assert.equal(h.active(),false);
  h.tap();
  assert.equal(h.state.colorBy,'grade');
  assert.equal(h.state.orderBy,'radical');
  h.legacy();
  h.legacy({colorBy:'funky'});
  assert.equal(h.state.colorBy,'funky');
  h.legacy();
  h.tap();
  assert.equal(h.state.colorBy,'funky');
});
