// DOM-free replay of the shared sky keyboard list, including its real word transition.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = file => readFileSync(new URL('../sky/' + file, import.meta.url), 'utf8');
const web = source('star6/sky-web.js'), world = source('star7/sky-world.js');
function cut(text, first, end) {
  const i = text.indexOf(first), j = text.indexOf(end, i);
  assert.ok(i >= 0 && j > i, first);
  return text.slice(i, j);
}
const live = [
  cut(web, 'let reachSig =', 'let hinted ='),
  cut(web, 'W.onStar = () =>', 'W.lensReady ='),
  cut(web, 'web.tap = (h, event)', 'web.pick = (px'),
  cut(world, 'function wordOpen(wi, o)', 'function wordShut()'),
  cut(web, 'web.after = () =>', 'if (frontBtn && W.tgt)') + '};',
  'W.starWordOpen = wordOpen;',
].join('\n');

function harness() {
  const root = {activeElement:null};
  class Control {
    constructor(text) { this.text = text; this.handlers = {}; this.children = []; this.isConnected = true; }
    addEventListener(name, cb) { this.handlers[name] = cb; }
    setAttribute() {}
    append(button) { this.children.push(button); }
    contains(b) { return this.children.includes(b); }
    getRootNode() { return root; }
    get firstChild() { return this.children[0]; }
    set textContent(value) {
      for (const b of this.children) b.isConnected = false;
      this.children = [];
    }
    focus() {
      if (root.activeElement === this) return;
      root.activeElement?.handlers.blur?.();
      root.activeElement = this;
      this.handlers.focus?.();
    }
    activate() { this.handlers.click({stopPropagation() {}}); }
  }
  const reach = new Control(), crumb = new Control('Trail'), away = new Control('Outside');
  const wvNodes = new Map(), S = {frame:3,reduced:true};
  const star = {ok:true, sel:-1, hid:new Set(), home:true, fHits:[], wHits:[], hits:[], nHits:[],
    places:[{w:0}], selS:{x:1}, wv:{wi:0}, vHits:[]};
  const W = {ready:true,fonts:true,star,n:4,lens:'star',rdS:['a','b','c','d'],
    D:{words:[['A'],['B'],['C'],['D']]}, starForm:(i,k) => i === 3 && k === 2 ? 'D2' : ''};
  const sky = {isOpen:()=>false};
  const h = {W, S, star, reach, wvNodes, web:sky, hand:true, api:{},
    ui:{querySelector:()=>null}, trailEl:{querySelector:() => crumb},
    el:(tag,cls,label)=>new Control(label), L:{reach:'Words'}, ring:{style:{}},
    tgt:{ov:0}, eyeGoal:()=>({}), river:{}, trailOf:()=>[], starDrop(){star.wv=null;star.vHits=[];},
    wordLayout:()=>({}), selectionRoom:()=>null, drawTrail(){}, setTip(){}, performance,
    scaleU(){}, margin(){}, placeWordCard(){}, placeWordView(){}};
  runInNewContext(live,h);
  function paint() { sky.after(); S.frame++; }
  function show(...routes) {
    const v = star.wv;
    v.capA = 1;
    const page = new Control('Page'), node = new Control();
    node.append(page);
    node.querySelector = () => page;
    wvNodes.set(v,{node});
    star.vHits = routes.map(([i,letter]) => ({t:'vw',i,letter,x:11,y:15,w:40,h:32}));
    paint();
    return page;
  }
  show([1,0],[2,0]);
  return {reach,star,W,S,root,away,show,paint,wvNodes,ui:h.ui};
}

test('A → B replaces the focused A links with visible B links and focuses its action',()=>{
  const {reach,star,root,show} = harness();
  const [b,c] = reach.children;
  b.focus(); b.activate();
  assert.equal(star.wv.wi,1);
  const page = show([3,1]);
  assert.deepEqual(reach.children.map(x => x.text),['D、d']);
  assert.equal(root.activeElement,page);
  c.activate();
  assert.equal(star.wv.wi,1);
  reach.firstChild.focus(); reach.firstChild.activate();
  assert.equal(star.wv.wi,3);
  assert.equal(star.wv.letter,1);
});

test('The old links stop working before another frame, even if the same link reappears',()=>{
  const {reach,star,show} = harness();
  const [b,c] = reach.children;
  b.focus(); b.activate();
  c.activate();
  assert.equal(star.wv.wi,1);
  show([1,0],[2,0]);
  c.activate();
  assert.equal(star.wv.wi,1);
});

test('A late caption may take focus only if the keyboard is still waiting there',()=>{
  for (const leave of [false,true]) {
    const {reach,root,show,paint,away} = harness();
    reach.firstChild.focus(); reach.firstChild.activate();
    paint();
    assert.equal(reach.children.length,0);
    if (leave) away.focus();
    const page = show([3,1]);
    assert.equal(root.activeElement,leave ? away : page);
    assert.equal(reach.children.length,1);
  }
});

test('Same word, different letter is a distinct target and invalidates a prior hit',()=>{
  const {reach,star,show} = harness();
  show([3,1],[3,2],[3,1]);
  assert.deepEqual(reach.children.map(x => x.text),['D、d','D2、d']);
  const old = reach.firstChild;
  old.focus();
  star.vHits = star.vHits.filter(h => h.letter === 2);
  old.activate();
  assert.equal(star.wv.wi,0);
  show([3,2]);
  assert.deepEqual(reach.children.map(x => x.text),['D2、d']);
  reach.firstChild.activate();
  assert.equal(star.wv.letter,2);
});

test('A focused neighbor follows motion on the same page, never activates under cover',()=>{
  const {reach,star,root,S,paint,W} = harness();
  const c = reach.children[1]; c.focus();
  star.vHits[1].x += 40;
  S.frame = 48; paint();
  assert.equal(root.activeElement,c);
  assert.equal(reach.children[1],c);
  for (const [obj,name,value] of [[S,'paused',true],[S,'dead',true],[W,'lens','mean'],
    [W,'studyBand',4],[W,'ready',false],[star,'far',true],[star.wv,'capA',.3]]) {
    const previous = obj[name];
    obj[name] = value; c.activate(); obj[name] = previous;
    assert.equal(star.wv.wi,0,name);
  }
});

test('Back retires the old neighbors and restores the source word in its kanji family',()=>{
  const {reach,star,root,paint} = harness();
  const c = reach.children[1]; c.focus();
  star.wv = null; star.sel = 1; star.selA = 1;
  star.vHits = []; star.wHits = [{wi:2,k:1},{wi:0,k:1}];
  paint();
  assert.deepEqual(reach.children.map(x => x.text),['C、c','A、a']);
  assert.equal(root.activeElement,reach.children[1]);
  c.activate();
  assert.equal(star.wv,null);
});

test('An inactive caption retires its list, and a covering sheet blocks even a queued click',()=>{
  const {reach,star,wvNodes,ui,paint} = harness();
  const first = reach.firstChild;
  ui.querySelector = () => ({open:true});
  first.activate();
  assert.equal(star.wv.wi,0);
  ui.querySelector = () => null;
  wvNodes.get(star.wv).node.inert = true;
  first.activate(); paint();
  assert.equal(star.wv.wi,0);
  assert.equal(reach.children.length,0);
  wvNodes.get(star.wv).node.inert = false; paint();
  assert.equal(reach.children.length,2);
  first.activate();
  assert.equal(star.wv.wi,0);
});

test('A pointer arrival does not move focus from another control',()=>{
  const {W,root,away,show} = harness();
  away.focus();
  W.starWordOpen(1,{letter:0});
  show([3,1]);
  assert.equal(root.activeElement,away);
});

test('A stale family action cannot enter a word from a different page or selection',()=>{
  for (const move of [star=>star.lay.open++, star=>star.sel++, star=>star.wHits=[]]) {
    const {reach,star,paint} = harness();
    star.wv = null; star.sel = 2; star.lay = {open:1}; star.selA = 1;
    star.vHits = []; star.wHits = [{wi:3,k:1}];
    paint();
    assert.equal(reach.firstChild.text,'D2、d');
    move(star);
    reach.firstChild.activate();
    assert.equal(star.wv,null);
  }
});
