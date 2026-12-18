// In-memory engine slices + the existing synthetic chart DOM. No canvas, clock,
// browser, learner data, persistent storage or product imports with side effects.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { makeStarWords } from '../sky/star7/star-words.mjs';
import { makeWordInlay, inlayFrame } from '../sky/star7/word-inlay.mjs';
import { createLearningLevel } from '../modules/learning-level.mjs';
import { projectSky } from '../sky/level-sky.mjs';

const source = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const world = source('../sky/star7/sky-world.js');
function between(src, start, stop) {
  const a = src.indexOf(start), b = src.indexOf(stop, a + 1);
  assert.ok(a >= 0 && b > a, start + ' to ' + stop);
  return src.slice(a, b);
}
const blocks = [
  between(world, 'const AN = {', "/** The touched star's ring"),
  between(world, 'function wordLayout(', 'function wordCurve('),
  between(world, 'function layMarks(', '/** Frame a whole constellation.'),
  '({starLayout, wordLayout, reflowSelection})',
].join('\n');
const ids = Array.from({length: 14}, (_,i) => i);
const phone = { W:390, H:844, foot:56, F:801.8, small:true, px:195, py:390 };
const wide = { W:1280, H:860, foot:56, F:1066, small:false, px:640, py:370 };
function engine(size = wide) {
  const S = { ...size, pointer:{down:false}, clear:[[0,120,56,450]], toolsBox:[size.W-24,260,23,100,34], reduced:true, look:'hokusai' };
  const star = { ok:true, sel:0, selA:1, fzS:0, far:false, byHand:false, why:13,
    sx:[S.px], sy:[S.py], cs:[76], dx:[0], dy:[0], places:[{k:0,via:13}],
    words:[ids, ids], con:[0,1], cons:[{},{}], layMark:new Uint8Array(ids.length),
    wHits:[1], pHits:[1], vHits:[1] };
  const W = { star, ready:true, lens:'star', studyBand:3, studyCode:'N3', front:[],
    rdS:ids.map(()=>'すいもく'), byKanji:new Map([['水',0],['木',1]]),
    D:{kanji:[['水','water'],['木','tree']],parts:[],words:ids.map(()=>['水木','すいもく',0,0,[0,1]])} };
  const ctx = { S, W, star, opt:{lang:'en'}, clamp:(x,a,b)=>Math.max(a,Math.min(x,b)),
    familyWords:()=>ids.slice(0,10), kanjiSay:()=>null, wideOf:(s,px)=>s.length*px,
    LENS:{mr:0}, VARIANT:{}, hand:{anc:null}, pinch:{ids:new Map()}, grabbed:false,
    HANC:/[水木]/u, WVG:[104,104,104,92,78,66], wordRead:()=>({kind:'none'}), wordGloss:()=>'' };
  const api = runInNewContext(blocks, ctx);
  star.lay = api.starLayout(0,13);
  star.lay.open = 2;
  star.lay.items[0].la = .73;
  return {S,W,star,ctx,...api};
}
test('One layout per change in usable room, before the chart takes ownership of hits',()=>{
  assert.match(world, /reflowSelection\(\);\s*W\.nightChart\?\.sync\(\)/);
  const {S,W,star,reflowSelection} = engine();
  const lay = star.lay, place = star.places[0];
  S.clear = S.clear.map(r=>r.slice());
  S.toolsBox = S.toolsBox.slice();
  S.toolsBox[4] = 72;
  reflowSelection();
  assert.equal(star.lay,lay);
  S.foot += 30;
  reflowSelection();
  const afterFoot = star.lay;
  assert.notEqual(afterFoot,lay);
  reflowSelection();
  assert.equal(star.lay,afterFoot);
  const first = star.lay.items.find(it=>it.placed);
  assert.ok(first);
  S.clear[0].splice(0,4,S.px+first.bx-25,S.py+first.by-30,50,60);
  reflowSelection();
  const afterControls = star.lay;
  assert.notEqual(afterControls,afterFoot);
  assert.ok(afterControls.items.some(i=>i.placed));
  for(const i of afterControls.items.filter(i=>i.placed)) {
    assert.ok(Math.abs(i.bx-first.bx)>=25+i.bw || Math.abs(i.by-first.by)>=30+i.bh);
  }
  S.toolsBox[0] -= 10;
  reflowSelection();
  assert.notEqual(star.lay,afterControls);
  assert.equal(star.lay.open,2);
  assert.equal(star.lay.items[0].wi,13);
  assert.equal(star.lay.items[0].la,.73);
  assert.equal(star.places[0],place);
  assert.equal(star.why,13);
  assert.equal(W.studyCode,'N3');
  assert.equal(star.wHits.length+star.pHits.length,0);
  assert.equal(star.layMark[13],1);
  assert.equal(star.layMark[11],0);
});
test('A held gesture defers rotation until release without losing the route',()=>{
  const {S,star,ctx,reflowSelection} = engine();
  const lay = star.lay;
  Object.assign(S,phone);
  S.pointer.down = true;
  reflowSelection();
  assert.equal(star.lay,lay);
  S.pointer.down = false;
  ctx.pinch.ids.set(2,{});
  reflowSelection();
  assert.equal(star.lay,lay);
  ctx.pinch.ids.clear();
  ctx.hand.anc = {k:0};
  reflowSelection();
  assert.equal(star.lay,lay);
  ctx.hand.anc = null;
  reflowSelection();
  assert.notEqual(star.lay,lay);
  assert.equal(star.lay.room.w,390);
  assert.equal(star.lay.cs,70);
  assert.equal(star.lay.open,2);
  assert.equal(star.sel,0);
  assert.equal(star.places.length,1);
  assert.equal(star.lay.via,13);
  assert.ok(star.lay.items.filter(i=>i.placed).every(i=>S.px+i.bx-i.bw >= 56));
});
test('A hand-framed star waits for current projection and uses the new off-centre anchor',()=>{
  const {S,star,reflowSelection} = engine();
  const before = star.lay;
  star.byHand = true;
  Object.assign(S,phone,{frame:1});
  reflowSelection();
  reflowSelection();
  assert.equal(star.lay,before);
  star.sx[0] = 137;
  star.sy[0] = 378;
  S.frame++;
  reflowSelection();
  assert.notEqual(star.lay,before);
  assert.ok(star.lay.items.some(i=>i.placed));
  for (const i of star.lay.items.filter(i=>i.placed)) {
    assert.ok(137+i.bx-i.bw >= 56);
    assert.ok(137+i.bx+i.bw <= S.W-50);
  }
});
test('An open word keeps its identity, origin and caption unless the text measure changes',()=>{
  const {S,star,wordLayout,reflowSelection} = engine();
  const cap = {h:74};
  const v = star.wv = {wi:1,letter:0,lay:wordLayout(1),cap,a:1};
  const original = v.lay;
  S.foot += 3;
  reflowSelection();
  assert.notEqual(v.lay,original);
  assert.equal(v.cap,cap);
  const afterFoot = v.lay;
  reflowSelection();
  assert.equal(v.lay,afterFoot);
  Object.assign(S,phone);
  reflowSelection();
  assert.equal(v.cap,null);
  assert.equal(star.wv,v);
  assert.equal(v.letter,0);
  assert.equal(v.lay.nar,true);
  assert.equal(v.lay.text,'水木');
  assert.ok(v.lay.groups[0].edge-4 >= 56);
  S.clear[0][2] = 63;
  reflowSelection();
  assert.ok(v.lay.groups[0].edge-4 >= 63);
  assert.equal(star.vHits.length,0);
});

const fixture = source('../../../scripts/ci/night-chart.node.mjs');
const synthetic = between(fixture, 'class Element {', 'function arrange(');
function companion() {
  const {Element,one,many} = runInNewContext(synthetic+'\n({Element,one,many})',{assert});
  const shadow = {activeElement:null}, focusCalls = [], visits = [];
  Element.prototype.getRootNode = () => shadow;
  Element.prototype.focus = function(opts) { shadow.activeElement=this; focusCalls.push(opts); };
  const doc = { createElement:t=>new Element(t,doc), createElementNS:(_,t)=>new Element(t,doc) };
  const ui = doc.createElement('div');
  const index = {
    families:new Map([[0,{sign:'水', members:[0], ja:'みず', en:'water'}]]),
    character:k=>({id:k,text:k===0?'水':'木',ci:k,words:ids}),
    word:id=>({id,text:'水木',reading:'すいもく',members:[0,1]}),
  };
  const model = engine(phone);
  model.W.starWordOpen = wi => visits.push(wi);
  model.W.starWordKanji = k => visits.push(k);
  return {...model,shadow,focusCalls,visits,ui,index,one,many,ja:false};
}
// Exercise the same visit through the real page, word, Back and level
// handlers. Only the camera flight and the clock are stand-ins.
const journeyCode = [
  between(world,'const slices = new Map();','// Changing a resting sky'),
  between(world,'const trailOf =','\n'),
  between(world,'function wordOpen(', '/** (builder 4) A family'),
  between(world,'function resizePlace7(', 'function resizePortrait7('),
  between(world,'function starGo(', 'function layMarks('),
  between(world,'function starBack()', '/* (round 2) A SECOND CLICK'),
  between(world,'W.starMore =','W.starAway ='),
  '({tuneLevel,starBack,familyWords})',
].join('\n');
function journey(size=wide,model=engine(size)){
  const {star,W,S,ctx,reflowSelection,starLayout}=model;
  const control=createLearningLevel();
  control.choose('N3');
  ctx.opt.study={control,projectSky};
  Object.assign(ctx,{river:{sel:-1,hits:[]},tgt:{ov:0},settleHome(){},familyMoments:()=>[],
    eyeGoal:()=>({E:[0,0,0],a:0,p:0,lf:1}),starFlyTo(){},performance:{now:()=>0}});
  Object.assign(star,{selS:{x:1},ss:[1,1],why:-1,word:-1,wHits:[],fHits:[],pHits:[],vHits:[],
    home:true,hid:new Set(),homed:star.words,cons:[{members:[0]},{members:[1]}],fixedSky:[]});
  Object.assign(W,{n:ids.length,lvl:ids.map(i=>i<8 || i===13?3:4),studySettled:'N3'});
  star.study=projectSky(star,W.lvl,'N3');
  const {tuneLevel,starBack,familyWords}=runInNewContext(journeyCode,ctx);
  ctx.familyWords=familyWords;
  control.subscribe(tuneLevel);
  star.lay=starLayout(0,13);
  const resize=room=>{
    Object.assign(S,room,{toolsBox:[room.W-24,260,23,100,34]});
    star.sx[0]=room.px;star.sy[0]=room.py;
    reflowSelection();
  };
  const visible=()=>Array.from(star.lay.items).filter(i=>i.placed && i.step===star.lay.open-1).map(i=>i.wi);
  return {...model,resize,visible,control,starBack};
}

for(const start of [phone,wide]) test('Explicit pages follow their word, even from the second seat, starting at '+start.W,()=>{
  const {W,star,resize,visible}=journey(start);
  const other=start===phone ? wide : phone;
  const path=star.places[0];
  assert.equal(star.lay.open,1);
  for(const page of [2,3,4,5,4,3,2]){
    assert.ok(W.starPage(page>star.lay.open ? 1 : -1));
    assert.equal(star.lay.open,page);
    const here=visible();
    const expected=here[0];
    resize(other);
    assert.ok(visible().includes(expected),expected+' missing on the other side');
    resize(start);
    assert.deepEqual(visible(),here);
    assert.equal(star.lay.open,page);
    assert.equal(path,star.places[0]);
  }
});

test('A second word opens through its own kanji, then Back returns to the exact example',()=>{
  const {W,star,resize,visible,starBack}=journey();
  assert.ok(W.starPage(1));
  assert.deepEqual(visible(),[1,2]);
  assert.ok(W.starWordOpen(2,{letter:0}));
  resize(phone);
  assert.ok(W.starWordKanji(0));
  assert.deepEqual(visible(),[2]);
  assert.deepEqual(Array.from(star.places,p=>p.k??p.w),[0,2,0]);
  assert.ok(starBack());
  assert.equal(star.wv.wi,2);
  assert.ok(starBack());
  assert.deepEqual(visible(),[2]);
  resize(wide);assert.deepEqual(visible(),[1,2]);
  resize(phone);assert.deepEqual(visible(),[2]);
  assert.equal(star.places.length,1);
});

test('Cancelling a moving level preview restores the real word. A committed grade starts fresh',()=>{
  const {control,star,W,resize,visible}=journey(phone);
  assert.ok(W.starPage(1));assert.deepEqual(visible(),[0]);
  control.preview('N4');assert.deepEqual(visible(),[8]);
  resize(wide);
  control.preview('N5');assert.deepEqual(visible(),[]);
  control.cancel();
  assert.deepEqual(visible(),[13,0]);assert.equal(star.lay.via,13);
  resize(phone);assert.deepEqual(visible(),[0]);
  assert.ok(W.starPage(1));assert.ok(W.starPage(1));assert.deepEqual(visible(),[2]);
  control.preview('N4');resize(wide);control.preview('N3');control.cancel();
  assert.deepEqual(visible(),[1,2]);
  resize(phone);assert.deepEqual(visible(),[2]);
  control.preview('N4');control.choose('N4');assert.deepEqual(visible(),[8]);
  assert.equal(star.lay.open,1);
  resize(wide);assert.deepEqual(visible(),[8,9]);
  control.choose('N3');assert.deepEqual(visible(),[13,0]);
  resize(phone);assert.deepEqual(visible(),[13]);
});

test('Changing grades inside a word does not import an old page into a different list',()=>{
  const {star,W,control,resize,visible,starBack}=journey();
  W.starPage(1);W.starPage(1);assert.deepEqual(visible(),[3,4]);
  assert.ok(W.starWordOpen(4,{letter:0}));
  control.choose('N4');resize(phone);
  assert.equal(star.wv.wi,4);
  assert.ok(starBack());
  assert.deepEqual(visible(),[8]);assert.equal(star.lay.open,1);
});

test('An occluded page keeps its choice until the same word can be placed again',()=>{
  const {S,W,star,visible,resize}=journey(phone);
  for (let i=0;i<5;i++) assert.ok(W.starPage(1));
  assert.deepEqual(visible(),[4]);
  const blocked=star.lay;
  S.clear=[[0,0,wide.W,wide.H]];
  S.pointer.down=true;resize(wide);
  assert.equal(star.lay,blocked);
  S.pointer.down=false;resize(wide);
  assert.deepEqual(visible(),[]);
  assert.equal(W.starPage(1),false);
  S.clear=[];resize(wide);assert.deepEqual(visible(),[3,4]);
  resize(phone);assert.deepEqual(visible(),[4]);
});

test('The picker can omit an unreadable word without losing the chosen child on a wider return',()=>{
  const model=journey(phone,companion());
  const {W,star,ui,one,index,visible,resize,starBack,shadow}=model;
  const word=index.word;
  index.word=id=>id===0 ? {...word(id),reading:''} : word(id);
  const view=makeStarWords({...model,presentation:'encounter'});
  W.nightChart={fanned:view.sync(true)};
  const pick=one(ui,'nc-star-pick');
  pick.selectedIndex=2;pick.fire('change');
  const current=one(ui,'nc-star-word');
  assert.equal(current.dataset.word,'2');
  assert.equal(shadow.activeElement,current);
  ui.getBoundingClientRect=()=>({left:0,top:0,width:390,height:844});
  one(ui,'nc-star-label').getBoundingClientRect=()=>({left:140,top:119,width:62,height:39});
  current.click();assert.equal(star.wv.wi,2);
  W.nightChart.fanned=view.sync(true);assert.equal(W.nightChart.fanned,null);
  resize(wide);assert.ok(starBack());assert.deepEqual(visible(),[1,2]);
  star.selA=1;resize(phone);shadow.activeElement=null;
  W.nightChart.fanned=view.sync(true);
  assert.equal(one(ui,'nc-star-word').dataset.word,'2');
  assert.equal(shadow.activeElement,one(ui,'nc-star-word'));
  assert.equal(star.lay.open,4,'canonical fourth item is the picker’s third');
  view.destroy();
});

test('An unavailable picker entry leaves the actual native word in view without substituting a sibling',()=>{
  const model=journey(phone,companion());
  const {index,W,resize,visible}=model;
  const word=index.word;
  index.word=id=>id===1 ? {...word(id),reading:''} : word(id);
  const view=makeStarWords({...model,presentation:'encounter'});
  assert.ok(view.sync(true));
  resize(wide);assert.equal(view.sync(true),null);
  assert.ok(W.starPage(1));assert.deepEqual(visible(),[1,2]);
  resize(phone);assert.equal(view.sync(true),null);
  assert.deepEqual(visible(),[1]);
  resize(wide);assert.deepEqual(visible(),[1,2]);
  assert.ok(W.starPage(1));resize(phone);
  assert.ok(view.sync(true));assert.deepEqual(visible(),[3]);
  view.destroy();
});

test('The mounted phone and native painter take turns owning a single reading position',()=>{
  const {W,star,resize,visible,control,ui,one,...rest}=journey(phone,companion());
  const view=makeStarWords({W,ui,...rest,presentation:'encounter'});
  W.nightChart={};
  const mount=()=>{
    const page=W.nightChart.fanned=view.sync(true);
    assert.ok(page);
    return Number(one(ui,'nc-star-word').dataset.word);
  };
  const change=size=>{
    resize(size);
    W.nightChart.fanned=view.sync(true);
  };
  assert.equal(mount(),13);
  assert.equal(W.starMore(),true);assert.equal(mount(),0);
  assert.equal(W.starMore(),true);assert.equal(mount(),1);
  assert.equal(W.starMore(),true);assert.equal(mount(),2);
  change(wide);
  assert.equal(W.nightChart.fanned,null);assert.deepEqual(visible(),[1,2]);
  change(phone);assert.equal(mount(),2);
  change(wide);assert.ok(W.starPage(1));assert.deepEqual(visible(),[3,4]);
  change(phone);assert.equal(mount(),3);
  control.preview('N4');assert.equal(mount(),8);
  change(wide);control.cancel();assert.deepEqual(visible(),[3,4]);
  change(phone);assert.equal(mount(),3);
  control.choose('N4');assert.equal(mount(),8);
  assert.ok(W.starMore());assert.equal(mount(),9);
  control.choose('N3');assert.equal(mount(),13);
  assert.equal(star.places.length,1);
  view.destroy();
});

test('A long return path and its actual safe inset clear both the family and each phone page',()=>{
  const model=companion();
  const {ui,S,many,one,shadow,focusCalls}=model;
  let inset=0, reads=0;
  const trail={get offsetTop(){reads++; return 58+inset},offsetHeight:26};
  ui.querySelector=s=>s==='.trail.on'?trail:null;
  ui.querySelectorAll=s=>s==='.trail.on button'?['Sky','水','木','水木'].map(textContent=>({textContent})): [];
  const view=makeStarWords(model);
  assert.ok(view.sync(true).next());
  const id=shadow.activeElement.dataset.word;
  const check=()=>{
    const family=one(ui,'nc-star-family');
    assert.equal(parseFloat(family.style.left),56);
    assert.ok(parseFloat(family.style.top)>=58+inset+Math.max(44,trail.offsetHeight)+4);
    for(const word of many(ui,'nc-star-word'))
      assert.ok(parseFloat(word.style.top)>=parseFloat(family.style.top)+48);
    assert.equal(shadow.activeElement.dataset.word,id);
    assert.ok(ui.contains(shadow.activeElement));
    assert.ok(focusCalls.every(opts=>opts.preventScroll===true));
  };
  check();
  for(inset of [47,59,0]){
    trail.offsetHeight=inset===59?51:44;
    S.maskBoxes=[];
    const held=view.sync(true),before=reads;
    check();
    for(let i=0;i<4;i++)assert.equal(view.sync(true),held);
    assert.equal(reads,before);
    S.maskBoxes=[];
    assert.equal(view.sync(true),held);
  }
  assert.match(source('../sky/star6/sky-web.js'),/\.ui\[data-star-words\] \.trail button\s*\{[^}]*min-height:\s*44px/);
});
test('A short path can share its height, then yield a full tier without losing the family sign or count',()=>{
  const model=companion(), {ui,one,many,shadow}=model;
  const doc=ui.ownerDocument, create=doc.createElement;
  doc.defaultView={CSS:{supports:()=>true}};
  doc.createElement=tag=>{
    const el=create(tag);
    el.classList={add:c=>el.className+=' '+c, remove:c=>el.className=el.className.replace(' '+c,'')};
    el.getBoundingClientRect=()=>({top:0,bottom:44,left:0,right:140,width:140});
    return el;
  };
  const trail={offsetTop:105,offsetHeight:44,firstElementChild:{},clientWidth:106,scrollWidth:103};
  const stops=['空','水'];
  ui.querySelector=s=>s==='.trail.on'?trail:null;
  ui.querySelectorAll=s=>stops.map(textContent=>({textContent,parentElement:trail}));
  const view=makeStarWords({...model,ja:true});
  view.sync(true);
  const family=()=>one(ui,'nc-star-family');
  assert.equal(family().style.top,'105px');
  assert.equal(family().style.left,'120px');
  shadow.activeElement=family();
  for(const longer of [false,true]){
    if(longer)stops.push('木');
    trail.scrollWidth=longer?103:118;
    trail.firstElementChild={};
    view.sync(true);
    assert.equal(family().style.top,'153px');
    assert.equal(family().style.left,'56px');
    assert.ok(many(ui,'nc-star-word').every(w=>parseFloat(w.style.top)>=201));
    assert.match(family().textContent,/水.*1字/u);
    assert.equal(shadow.activeElement,family());
  }
});
for (const count of [1,2]) test('A shorter page retains focus across a row of '+count+' without stealing it from the rail',()=>{
  const model = companion();
  const {S,star,reflowSelection,ui,many,shadow,focusCalls,visits} = model;
  const view = makeStarWords(model);
  assert.ok(view.sync(true).next());
  const prior = many(ui,'nc-star-word').at(-count);
  shadow.activeElement = prior;
  const id = prior.dataset.word;
  S.pointer.down = true;
  S.H = 480;
  S.py = star.sy[0] = 255;
  reflowSelection();
  view.sync(true);
  assert.equal(ui.contains(prior),true);
  S.pointer.down = false;
  reflowSelection();
  const narrow = view.sync(true);
  assert.equal(narrow.count,count);
  assert.equal(shadow.activeElement.dataset.word,id);
  assert.notEqual(shadow.activeElement,prior);
  assert.equal(ui.contains(shadow.activeElement),true);
  assert.ok(focusCalls.every(o=>o.preventScroll===true));
  prior.click();
  assert.deepEqual(visits,[]);
  const external = shadow.activeElement = ui.ownerDocument.createElement('input');
  const calls = focusCalls.length;
  S.H = phone.H;
  S.py = star.sy[0] = 390;
  reflowSelection();
  view.sync(true);
  assert.equal(shadow.activeElement,external);
  assert.equal(focusCalls.length,calls);
  assert.ok(many(ui,'nc-star-word').some(b=>b.dataset.word===id));
});
test('Same-word inlay preserves the live button and scroll while clearing lower controls',()=>{
  const model = companion();
  const {S,star,wordLayout,reflowSelection,ui,one,shadow,focusCalls,visits} = model;
  const v = star.wv = {wi:0,a:1,cap:{h:76},lay:wordLayout(0)};
  const view = makeWordInlay(model);
  assert.equal(view.sync(true),v);
  const branch = one(ui,'nc-branch-head'), root = one(ui,'nc-inlay');
  root.scrollTop = 73;
  shadow.activeElement = branch;
  S.pointer.down = true;
  S.W = 420;
  reflowSelection();
  assert.equal(view.sync(true),v);
  assert.equal(root.hidden,false);
  S.pointer.down = false;
  S.clear.push([110,495,82,50]);
  reflowSelection();
  assert.equal(v.cap,null);
  assert.equal(view.sync(true),v);
  assert.equal(root.hidden,false);
  branch.click();
  assert.deepEqual(visits,[]);
  v.cap = {h:76};
  assert.equal(view.sync(true),v);
  const frame = inlayFrame(S,v);
  assert.equal(frame.top+frame.height,491);
  assert.equal(root.scrollTop,73);
  assert.equal(one(ui,'nc-branch-head'),branch);
  assert.equal(shadow.activeElement,branch);
  assert.equal(focusCalls.length,0);
  branch.click();
  assert.deepEqual(visits,[0]);
  model.W.studyBand = 1;
  view.sync(true);
  assert.notEqual(one(ui,'nc-branch-head'),branch);
  branch.click();
  assert.deepEqual(visits,[0]);
});
