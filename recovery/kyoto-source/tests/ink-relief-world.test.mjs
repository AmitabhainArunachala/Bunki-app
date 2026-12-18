import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

// Only substitute the GPU-backed atlas. The world, lexical engine, cache, relief and brush player are real.
const atlas=new URL('../src/atlas.js',import.meta.url).href;
const hooks=registerHooks({resolve(id,ctx,next) {
  if(id==='./atlas.js'&&new URL(id,ctx.parentURL).href===atlas) {
    return {shortCircuit:true,url:'data:text/javascript,'+encodeURIComponent(
      'export function renderHeroKanjiCanvas(canvas,ch){canvas.setAttribute("data-painted",ch)}')};
  }
  return next(id,ctx);
}});
const {createFractalWorld}=await import('../src/fractal-world.js');
const {loadKanjiStrokes}=await import('../src/corpus.js');
hooks.deregister();

let reduce=true,serial=0,pending=new Map();
globalThis.requestAnimationFrame=fn=>{pending.set(++serial,fn);return serial};
globalThis.cancelAnimationFrame=id=>pending.delete(id);
class El{
  constructor(name='div'){
    this.localName=this.tagName=name;
    this.ownerDocument=globalThis.document;
    this.attrs={};this.children=[];this.dataset={};this.style={setProperty(k,v){this[k]=v}};
    this.listeners={};this.classes=new Set();
    this.classList={
      add:(...xs)=>xs.forEach(x=>this.classes.add(x)),
      remove:(...xs)=>xs.forEach(x=>this.classes.delete(x)),
      contains:x=>this.classes.has(x),
      toggle:(x,force=!this.classes.has(x))=>{force?this.classes.add(x):this.classes.delete(x);return force},
    };
  }
  set className(v){this.classes=new Set(v.split(/\s+/).filter(Boolean))}
  get className(){return [...this.classes].join(' ')}
  setAttribute(k,v){if(k==='class')this.className=String(v);this.attrs[k]=String(v)}
  getAttribute(k){return k==='class'?this.className:this.attrs[k]??null}
  set innerHTML(html){
    this.raw=html;
    for(const c of this.children)c.parentNode=null;
    this.children=[];const parents=[this];
    for(const [,closing,name,attrs] of html.matchAll(/<(\/?)([a-z]+)\b([^>]*)>/gi)){
      if(closing){if(parents.length>1)parents.pop();continue}
      const el=parents.at(-1).appendChild(new El(name));
      for(const [,k,v] of attrs.matchAll(/([a-z][\w-]*)(?:="([^"]*)")?/gi))el.setAttribute(k,v??'');
      if(!['hr','br','img','input'].includes(name))parents.push(el);
    }
  }
  get innerHTML(){return this.raw??''}
  appendChild(c){this.children.push(c);c.parentNode=this;return c}
  append(...xs){xs.forEach(x=>this.appendChild(x))}
  removeChild(c){this.children=this.children.filter(v=>v!==c);c.parentNode=null}
  remove(){this.parentNode?.removeChild(this)}
  matches(s){
    if(s.includes(','))return s.split(',').some(p=>this.matches(p.trim()));
    if(s.startsWith('[')){const [k,v]=s.slice(1,-1).split('=');return v?this.getAttribute(k)===v.replace(/['"]/g,''):k in this.attrs}
    return s[0]==='.'?this.classes.has(s.slice(1)):s===this.localName;
  }
  closest(s){return this.matches(s)?this:this.parentNode?.closest(s)}
  querySelectorAll(s){return this.children.flatMap(c=>[...(c.matches(s)?[c]:[]),...c.querySelectorAll(s)])}
  querySelector(s){return this.querySelectorAll(s)[0]??null}
  getBoundingClientRect(){return {width:120,height:120,top:0,left:0}}
  addEventListener(k,fn){(this.listeners[k]??=[]).push(fn)}
  removeEventListener(k,fn){this.listeners[k]=(this.listeners[k]??[]).filter(f=>f!==fn)}
  fire(k,input={}){
    let stop=false;
    const e={target:this,detail:1,stopPropagation(){stop=true},preventDefault(){},...input};
    for(let el=this;el&&!stop;el=el.parentNode){
      e.currentTarget=el;for(const fn of el.listeners[k]??[])fn(e);
    }
  }
  click(){this.fire('click')}
  focus(){document.activeElement=this}
}
globalThis.document={createElement:n=>new El(n),createElementNS:(_,n)=>new El(n)};
globalThis.window=Object.assign(new El('window'),{matchMedia(){return {matches:reduce}}});
const stage='[data-stroke-stage]',cnt='[data-stroke-cnt]',trace='[data-fw-trace]',step='[data-fw-step]';
const slider='[role="slider"]';
const strokes={
  聞:[16,19,19,18,66,69,69,69,39,41,45,43,30,63].map((x,i)=>'M'+x+','+(11+i*4)+'c3,1 6,9 7,12'),
  雪:[35,19,20,53,33,29,67,66,30,28,28].map((x,i)=>'M'+x+','+(10+i*5)+'c4,5 6,5 8,9'),
};
const world=(phone=false,ja=false,receipt=null)=>{
  const stageEl=new El(),nodesEl=stageEl.appendChild(new El()),calls=[];
  const parts=[['門','','',-1],['耳','','',-1],['雨','','',-1]];
  const starRecords=['聞','雪','飴'].map((ch,i)=>({
    ch,parts:[[0,1],[2],[]][i],radPart:[1,2,-1][i],on:[],kun:[],words:[],strokes:strokes[ch]?.length??10,
  }));
  const data={starRecords,parts,partToKanji:[[],[],[]],soundSeries:[],soundByKanji:new Map(),
      wordRows:[],wordsOf:[],wordByText:new Map(),kanjiByChar:new Map(starRecords.map((r,i)=>[r.ch,i]))};
  if (receipt !== null) {
    starRecords[0].words = [0, 1];
    data.wordRows = [['新聞','しんぶん','newspaper',1,[0]],['聞く','きく','hear',1,[0]]];
  }
  const svgEl = new El('svg');
  const api=createFractalWorld({stageEl,nodesEl,svgEl,trailEl:new El('nav'),data,
    callbacks:{receivingInk:k=>!reduce&&k===receipt,say:(en,j)=>ja?j:en,onPhoneticPing:k=>calls.push(k)},
    getHostSize:()=>({w:phone?380:1100,h:820})});
  return {...api,calls,svgEl,stageEl,nodesEl,find:s=>nodesEl.querySelector(s)};
};
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const value=slider=>slider.getAttribute('aria-valuenow');
test('a slow stroke cache upgrades the current centre once, never a replaced, closed or destroyed centre',async()=>{
  const requests=[];let release;
  globalThis.fetch=(url)=>{requests.push(url);return new Promise(r=>{release=()=>r({ok:true,json:async()=>({strokes,meta:{}})})})};
  const ready=loadKanjiStrokes('synthetic-strokes');
  const live=world(),swap=world(),dead=world(),closed=world();
  for(const v of [live,swap,dead,closed])v.open('k',0);
  const original=live.find(stage);
  assert.equal(live.find('canvas')?.getAttribute('data-painted'),'聞');
  assert.equal(live.find(slider),null);
  const stale=[swap,dead,closed].map(v=>v.find(stage));
  const oldTrace=dead.triggerStrokePlay();
  swap.open('k',1);dead.destroy();closed.close();
  release();await ready;await settle();
  assert.deepEqual(requests,['synthetic-strokes']);assert.equal(await oldTrace,false);
  for(const el of stale){assert.equal(el.querySelector(slider),null);assert.ok(!el.classList.contains('has-ink-relief'));assert.ok(!el.classList.contains('is-tracing'))}
  assert.equal(original,live.find(stage));
  assert.equal(original.querySelectorAll(slider).length,1);
  assert.ok(live.find(slider).classList.contains('ink-relief--gate'),'structural 門, not the dictionary radical 耳');
  assert.ok(swap.find(slider).classList.contains('ink-relief--rain'));
  live.destroy();swap.destroy();closed.destroy();
});
test('phone and wide worlds keep a single relief, brush and reversible step-by-step view',async()=>{
  for(const phone of [true,false]){
    const w=world(phone,phone);w.open('k',0);await settle();
    const halo=w.find(stage),knob=w.find(slider);
    assert.equal(w.stageEl.classList.contains('is-flow'),phone);
    assert.equal(w.nodesEl.querySelectorAll(slider).length,1);
    assert.equal(w.nodesEl.querySelectorAll(trace).length,1);
    assert.equal(w.nodesEl.querySelectorAll(step).length,1);
    if(phone)assert.doesNotMatch(knob.getAttribute('aria-label'),/[a-z]/i);
    assert.ok(halo.classList.contains('has-ink-relief'));
    knob.click();assert.equal(value(knob),'100');assert.equal(w.calls.length,0);
    assert.ok(!halo.classList.contains('is-tracing'));
    w.find(trace).click();await settle();
    assert.equal(w.calls.length,1);
    assert.ok(halo.classList.contains('is-tracing'));
    assert.equal(halo.querySelectorAll('.fw-stroke-svg').length,1);
    assert.ok(halo.querySelector('.fw-stroke-svg').classList.contains('show-nums'));
    assert.deepEqual(halo.querySelector('.fw-stroke-ink').querySelectorAll('path').map(p=>p.getAttribute('d')),strokes.聞);
    assert.ok(!w.find(cnt).classList.contains('is-hidden'));
    halo.click();await settle();
    assert.equal(w.calls.length,1,'returning to the relief must not replay the sound');
    assert.ok(halo.querySelector('.fw-stroke-svg')===null);
    assert.ok(!halo.classList.contains('is-tracing'));
    assert.ok(w.find(cnt).classList.contains('is-hidden'));
    assert.equal(w.find(slider),knob);assert.equal(value(knob),'100');
    w.find(step).click();await settle();assert.match(w.find(cnt).textContent,/^1 \/ 14/);
    w.find(step).click();await settle();assert.match(w.find(cnt).textContent,/^2 \/ 14/);
    assert.equal(w.stepBack(),true);assert.ok(w.isOpen());
    assert.ok(!halo.classList.contains('is-tracing'));assert.equal(w.find(slider),knob);
    assert.equal(await w.triggerStrokePlay(),true);assert.ok(halo.classList.contains('is-tracing'));
    w.refresh();await settle();assert.ok(halo.querySelector(slider)===null);assert.ok(halo.querySelector('.fw-stroke-svg')===null);
    assert.equal(w.nodesEl.querySelectorAll(slider).length,1);
    w.open('k',1);w.stepBack();await settle();assert.equal(w.getCurrent()?.id,0);
    const last=w.find(stage);w.stepBack();assert.ok(!w.isOpen());
    assert.equal(last.querySelector(slider),null);w.destroy();
  }
});
test('normal motion playback can be interrupted and no candidate replaces a missing glyph',async()=>{
  reduce=false;const w=world();w.open('k',0);await settle();
  const halo=w.find(stage);const prior=new Set(pending.keys());
  assert.equal(await w.triggerStrokePlay(),true);
  const frames=Array.from(pending.keys()).filter(x=>!prior.has(x));assert.equal(frames.length,1);
  halo.click();await settle();
  assert.ok(!pending.has(frames[0]));
  assert.ok(halo.querySelector('.fw-stroke-svg')===null);
  w.open('k',2);await settle();
  assert.equal(w.find(slider),null);assert.ok(!w.find(stage).classList.contains('has-ink-relief'));
  assert.equal(w.find('canvas').getAttribute('data-painted'),'飴');
  w.find(stage).click();await settle();assert.deepEqual(w.calls,[2]);
  assert.equal(await w.triggerStrokePlay(),false);
  w.destroy();assert.equal(await w.triggerStrokePlay(),false);reduce=true;
});
test('standalone and mounted styles are loaded once without changing the one-module build',()=>{
  const text=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
  const index=text('index.html'),bundle=text('build-app.mjs');
  assert.equal((index.match(/<link\b[^>]+href=["']\/src\/ink-relief\.css["']/g)??[]).length,1);
  assert.equal((bundle.match(/['"]src\/ink-relief\.css['"]/g)??[]).length,1);
  assert.match(bundle,/\[[^\]]*['"]src\/style\.css['"][^\]]*['"]src\/app\.css['"][^\]]*['"]src\/ink-relief\.css['"][^\]]*\]\.map\(\(path\) => scopeCss/);
  assert.match(bundle,/chunks\.length !== 1/);
  assert.doesNotMatch(text('src/fractal-world.js'),/import\s+['"][^'"]+\.css['"]/);
});

// Keep unrelated pending animation frames out of this clock.
function landingClock() {
  const prior = new Set(pending.keys());
  const ours = () => [...pending].filter(([id]) => !prior.has(id));
  return {
    count: () => ours().length,
    only() {
      const callbacks = ours();
      assert.equal(callbacks.length, 1);
      return callbacks[0];
    },
    next() {
      const [id, draw] = this.only();
      pending.delete(id);
      draw(performance.now());
    },
  };
}

test('a phone receives real ink now, words next and each component once', async t => {
  const prev = reduce;
  reduce = false;
  t.after(() => { reduce = prev; });
  for (const ja of [false, true]) {
    const frames = landingClock(), w = world(true, ja, 0);
    w.open('k', 0);
    const relief = w.find(slider), guide = w.find('canvas');
    assert.ok(relief && w.find(trace) && w.find(step));
    assert.equal(guide.style.width, '158px');
    assert.equal(guide.style.height, '158px');
    assert.equal(guide.getAttribute('data-painted'), null);
    assert.equal(w.nodesEl.children.length, 1);
    assert.equal(w.svgEl.children.length, 0);
    assert.equal(w.getCurrent().id, 0);
    assert.equal(w.getTrail().length, 1);
    relief.focus();
    relief.fire('keydown', {key:'End'});
    assert.equal(value(relief), '100');
    frames.next();
    assert.equal(w.nodesEl.querySelectorAll('.fw-arc-word').length, 2);
    assert.match(w.find('.fw-arc-word').raw, /しんぶん/);
    assert.equal(w.find('.fw-part-hub'), null);
    w.nodesEl.scrollTop = 41;
    frames.next();
    assert.equal(w.nodesEl.querySelectorAll('.fw-part-hub').length, 1);
    frames.next();
    assert.equal(w.nodesEl.querySelectorAll('.fw-part-hub').length, 2);
    frames.next();
    assert.equal(frames.count(), 0);
    assert.equal(w.nodesEl.scrollTop, 41);
    assert.equal(w.svgEl.children.length, 0);
    assert.equal(w.find(slider), relief);
    assert.equal(document.activeElement, relief);
    assert.equal(value(relief), '100');
    assert.deepEqual(w.calls, []);
    assert.equal(guide.getAttribute('data-painted'), null);
    w.find(step).click();
    await settle();
    assert.equal(guide.getAttribute('data-painted'), '聞');
    assert.match(w.find(cnt).textContent, /^1 \/ 14/);
    assert.ok(w.stepBack());
    assert.equal(w.find(slider), relief);
    assert.equal(value(relief), '100');
    w.destroy();
  }
});

test('a retired arrival cannot add a row, clear the new queue or revive a world', t => {
  const prev = reduce;
  reduce = false;
  t.after(() => { reduce = prev; });
  for (const action of ['back','replace','refresh','destroy','same']) {
    const frames = landingClock(), w = world(true, false, 0);
    w.open('k', 0);
    if (action === 'replace' || action === 'destroy') frames.next();
    const [id, stale] = frames.only();
    if (action === 'back') assert.ok(w.stepBack());
    if (action === 'replace') w.open('k', 1);
    if (action === 'refresh') w.refresh();
    if (action === 'destroy') w.destroy();
    if (action === 'same') { w.close(); w.open('k', 0); }
    assert.ok(!pending.has(id), action);
    const before = w.nodesEl.children.slice();
    stale(performance.now());
    assert.equal(w.nodesEl.children.length, before.length, action);
    before.forEach((node, i) => assert.equal(w.nodesEl.children[i], node, action));
    if (action === 'same') {
      assert.equal(w.find('.fw-arc-word'), null);
      frames.next();
      assert.equal(w.nodesEl.querySelectorAll('.fw-arc-word').length, 2);
    }
    if (action === 'back') assert.ok(!w.isOpen());
    if (action === 'replace') assert.equal(w.getCurrent().id, 1);
    if (action === 'refresh') assert.equal(w.nodesEl.querySelectorAll('.fw-arc-word').length, 2);
    if (action !== 'destroy') w.destroy();
    assert.equal(frames.count(), 0);
  }
});

test('arrival keeps the brush callable immediately and the no-relief fallback visible', async t => {
  const prev = reduce;
  reduce = false;
  t.after(() => { reduce = prev; });
  for (const via of ['control','api']) {
    const frames = landingClock(), w = world(true, false, 0);
    w.open('k', 0);
    assert.equal(w.find('canvas').getAttribute('data-painted'), null);
    if (via === 'control') { w.find(trace).click(); await settle(); }
    else assert.equal(await w.triggerStrokePlay(), true);
    assert.equal(w.find('canvas').getAttribute('data-painted'), '聞');
    assert.ok(w.find(stage).classList.contains('is-tracing'));
    assert.ok(w.stepBack() && w.isOpen());
    assert.ok(w.stepBack() && !w.isOpen());
    assert.equal(frames.count(), 0);
    w.destroy();
  }
  const w = world(true, true, 2);
  w.open('k', 2);
  assert.equal(w.find(slider), null);
  assert.equal(w.find('canvas').getAttribute('data-painted'), '飴');
  w.destroy();
});

test('wide, reduced and unrelated visits still build the whole page in one call', t => {
  const prev = reduce;
  t.after(() => { reduce = prev; });
  for (const [phone, calm, id] of [[true,true,0],[true,false,1],[false,false,0]]) {
    reduce = calm;
    const frames = landingClock(), w = world(phone, false, id);
    w.open('k', 0);
    assert.ok(w.find('.fw-part-hub') && w.find('.fw-arc-word') && w.find(slider));
    assert.equal(w.find('canvas').getAttribute('data-painted'), '聞');
    assert.equal(w.svgEl.children.length > 0, !phone);
    if (!phone) frames.next();
    assert.equal(frames.count(), 0);
    w.destroy();
  }
});

test('Again replays, the stage returns to exact fractional relief, stale callbacks do nothing',async()=>{
  reduce=true;const w=world();w.open('k',0);await settle();
  const knob=w.find(slider),halo=w.find(stage),button=w.find(trace);
  const probe=()=>knob.querySelector('.ink-relief__bead').getAttribute('transform');
  const gesture=(name,x)=>knob.fire(name,{pointerId:4,button:0,clientX:x,isPrimary:true});
  gesture('pointerdown',17);gesture('pointermove',40);gesture('pointerup',40);
  const position=probe();assert.ok(+value(knob)>0&&+value(knob)<100);
  button.click();await settle();assert.match(button.textContent,/Again/);
  const first=halo.querySelector('.fw-stroke-svg');
  button.click();await settle();
  assert.deepEqual(w.calls,[0,0],'Again must replay the brush and its cue');
  assert.ok(halo.classList.contains('is-tracing'));
  assert.ok(halo.querySelector('.fw-stroke-svg')!==first);
  assert.equal(halo.querySelectorAll('.fw-stroke-svg').length,1);
  halo.click();await settle();
  assert.equal(probe(),position,'do not rebuild a pose from rounded ARIA text');
  const oldResult=w.triggerStrokePlay(),priorText=button.textContent;
  w.open('k',1);assert.equal(await oldResult,false);await settle();
  assert.equal(button.textContent,priorText,'stale completion must leave the retired branch unchanged');
  button.click();await settle();assert.deepEqual(w.calls,[0,0]);
  w.destroy();
});
