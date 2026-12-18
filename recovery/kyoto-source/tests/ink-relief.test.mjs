import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mountInkRelief, reliefPlan} from '../src/ink-relief.js';

// Synthetic centre-lines. These exercise the ordered shapes without shipping any font or learner state.
function shape(ch, radical, component, first, n) {
  const pts = [...first];
  while (pts.length < n) pts.push([35+pts.length%4*6,50+pts.length]);
  return Object.freeze({ch,radical,components:Object.freeze([component]),
    paths:Object.freeze(pts.map(([x,y],i)=>'M'+x+','+y+'c5,4 6,6 '+(8+i/2)+',10'))});
}
const gate = shape('聞','耳','門',[[16,18],[19,20],[19,30],[18,43],[66,14],[69,16],[69,26],[69,37]],14);
const rain = shape('雪','雨','雨',[[30,18],[19,30],[20,33],[53,19],[33,39],[29,47],[67,34],[66,45]],11);
const thread = shape('織','糸','糸',[[27,19],[34,30],[32,50],[27,61],[19,72],[34,70]],18);
const ordinary = shape('海','氵','氵',[],9);
const models = [[gate,'gate'],[rain,'rain'],[thread,'thread'],[ordinary,'stone']];
const xy = ([a,b,c,d,e,f], x,y)=>[a*x+c*y+e,b*x+d*y+f];
const id = [1,0,0,1,0,0];
test('the same geometry is legible at rest and can be returned to exactly', ()=>{
  for(const [input,mode] of models){
    const base = reliefPlan(input,0);
    assert.equal(base.mode, mode);
    assert.equal(base.matrices.length,input.paths.length);
    for(const m of base.matrices)assert.deepEqual(m,id);
    assert.deepEqual(reliefPlan(input,-1),base);
    assert.deepEqual(reliefPlan(input,Infinity),base);
    const middle = reliefPlan(input,.39), open = reliefPlan(input,1);
    assert.notDeepEqual(open.matrices,middle.matrices);
    assert.notDeepEqual(base.matrices,middle.matrices);
    assert.deepEqual(reliefPlan(input,1.2),open);
    assert.deepEqual(reliefPlan(input,.39),middle);
    for(let k=0;k<=40;k++){
      const p=reliefPlan(input,k/40);
      assert.equal(p.matrices.length,input.paths.length);
      for(const m of p.matrices){
        assert.ok(m.every(Number.isFinite)&&m.length===6);
        assert.ok(m[0]*m[3]-m[1]*m[2]>.47, 'no mirror or edge-on collapse');
        assert.ok(xy(m,54,54).every(x=>x>21&&x<88));
      }
    }
    assert.deepEqual(reliefPlan(input,0),base);
  }
});
test('the two leaves part, the underside remains, and the yarn leaves the loom',()=>{
  const [g,r,t]=models.map(([v])=>reliefPlan(v,1).matrices);
  assert.ok(xy(g[0],33,38)[0]<29 && xy(g[4],76,38)[0]>80);
  assert.ok(xy(g[8],54,70)[0]>46 && xy(g[8],54,70)[0]<62);
  assert.ok(xy(r[0],50,30)[1]<25 && xy(r[8],50,66)[1]>=64);
  assert.ok(xy(t[5],33,44)[0]<29 && xy(t[6],70,44)[0]>=69);
  assert.equal(reliefPlan({...thread,ch:'素',components:['龶','糸']},1).mode,'stone');
  assert.equal(reliefPlan({...gate,paths:gate.paths.slice(0,5)},1).mode,'stone');
  assert.equal(reliefPlan({...gate,paths:[...gate.paths].reverse()},1).mode,'stone');
  assert.equal(reliefPlan({...gate,ch:'山',components:[]},1).mode,'stone');
  assert.equal(reliefPlan({...thread,ch:'組',paths:thread.paths.slice(0,11)},1).mode,'thread');
});
class NodeStub{
  constructor(tagName){this.localName=this.tagName=tagName;this.children=[];this.attrs={};this.style={setProperty(k,v){this[k]=v}};
    this.dataset={};this.ownerDocument=globalThis.document;this.listeners={};
    const classes = new Set();this.classList={add:(...xs)=>xs.forEach(x=>classes.add(x)),remove:(...xs)=>xs.forEach(x=>classes.delete(x)),contains:x=>classes.has(x)};
  }
  setAttribute(k,v){this.attrs[k]=String(v)}getAttribute(k){return this.attrs[k]??null}
  removeAttribute(k){delete this.attrs[k]}
  appendChild(child){this.children.push(child);child.parentNode=this;return child}
  append(...c){c.forEach(x=>this.appendChild(x))} removeChild(child){this.children=this.children.filter(x=>x!==child);child.parentNode=null}
  remove(){this.parentNode?.removeChild(this)}
  addEventListener(k,fn){(this.listeners[k]??=[]).push(fn)}removeEventListener(k,fn){this.listeners[k]=this.listeners[k].filter(f=>f!==fn)}
  fire(k,obj={}){for(const fn of this.listeners[k]??[])fn({target:this,currentTarget:this,stopPropagation(){},preventDefault(){},...obj})}
  getBoundingClientRect(){return {width:180,height:180,left:30,top:50}}
  setPointerCapture(i){this.p=i} hasPointerCapture(i){return this.p===i}releasePointerCapture(){this.p=undefined}focus(){}
}
globalThis.document={createElementNS:(_,n)=>new NodeStub(n),createElement:n=>new NodeStub(n)};
globalThis.matchMedia=()=>({matches:true});
globalThis.window={document,matchMedia};
const flatten = el=>[el,...el.children.flatMap(flatten)];
const find = (e,k,v)=>flatten(e).find(x=>x.getAttribute(k)===v);
test('first paint, exact source paths, nonvisual operation, reversible drag and no stale overlays',()=>{
  for(const [input] of models) {
    const stage = new NodeStub('div'), canvas=stage.appendChild(new NodeStub('canvas'));
    const c=mountInkRelief(stage,{...input,say:(en,ja)=>ja});
    assert.ok(c&&stage.classList.contains('has-ink-relief'));
    const slider=find(stage,'role','slider');
    assert.ok(slider?.getAttribute('aria-label')?.includes(input.ch));
    assert.equal(slider.getAttribute('aria-valuenow'),'0');
    assert.ok(flatten(stage).some(el=>el.localName==='svg'));
    const before = flatten(stage), d = before.map(p=>p.getAttribute('d'));
    for (const path of input.paths)assert.ok(d.includes(path));
    c.setProgress(.47);
    assert.equal(slider.getAttribute('aria-valuenow'),'47');
    const current=()=>flatten(stage).map(node=>node.getAttribute('transform')).join('|');
    const midway=current();
    slider.fire('keydown',{key:'End'});assert.equal(slider.getAttribute('aria-valuenow'),'100');assert.notEqual(current(),midway);
    slider.fire('keydown',{key:'Home'});assert.equal(slider.getAttribute('aria-valuenow'),'0');
    slider.fire('keydown',{key:'ArrowRight'});assert.ok(+slider.getAttribute('aria-valuenow')>0);
    c.setProgress(.47);assert.equal(current(),midway);assert.equal(before.length,flatten(stage).length);
    slider.fire('click',{detail:1});assert.ok([0,100].includes(+slider.getAttribute('aria-valuenow')));
    c.setProgress(0);
    const at=x=>({pointerId:1,isPrimary:true,clientX:x,clientY:150,button:0});
    slider.fire('pointerdown',at(81));slider.fire('pointermove',at(138));
    const half=+slider.getAttribute('aria-valuenow');assert.ok(half>0&&half<100);
    slider.fire('pointermove',at(112));assert.ok(+slider.getAttribute('aria-valuenow')<half);
    slider.fire('pointercancel',at(112));assert.equal(slider.getAttribute('aria-valuenow'),'0');
    c.destroy();c.destroy();assert.deepEqual(stage.children,[canvas]);assert.ok(!stage.classList.contains('has-ink-relief'));
  }
});
test('missing and invalid path data leave the original hero and brush controls alone',()=>{
  const stage=new NodeStub('div');
  for(const paths of [undefined,[],['M0 0L2 2',null],['<svg>'],[''],['MNaN,6'],Array(1000).fill('M1 0L2 2')]){
    assert.equal(mountInkRelief(stage,{...gate,paths}),null);
    assert.equal(stage.children.length,0);
    assert.ok(!stage.classList.contains('has-ink-relief'));
  }
});
test('static, scoped styling for the existing tracing layer and accessible input',()=>{
  const js=readFileSync(new URL('../src/ink-relief.js',import.meta.url),'utf8'),css=readFileSync(new URL('../src/ink-relief.css',import.meta.url),'utf8');
  assert.doesNotMatch(js,/innerHTML|requestAnimationFrame|setInterval|setTimeout|document\.body|WebGLRenderer|localStorage|fetch\(/);
  for (const r of [/\.has-ink-relief/,/\.is-tracing/,/\.fw-hero-cv/,/:focus-visible/,/touch-action\s*:\s*pan-y/])assert.match(css,r);
  assert.doesNotMatch(css,/@import|https?:|@keyframes/);
});

test('valid relative and smooth curves remain readable, malformed strokes never replace the glyph',()=>{
  const stage = new NodeStub('div');
  for(const d of ['m17,15c9,2,4,5,3.7-0.8','M18.6,21C28,24 45,70 41,69s-4.5,9.1 -5,6']) {
    const c=mountInkRelief(stage,{...gate,paths:[d]});
    assert.ok(c,'relative move / smooth cubic supported');
    assert.ok(flatten(stage).some(p=>p.getAttribute('d')===d)); c.destroy();
  }
  for(const paths of [new Array(4),['M0,1'],['M0,1c4'],['M1,3c2,4,1,6,2,7"']]){
    assert.equal(mountInkRelief(stage,{...gate,paths}),null);
    assert.equal(stage.children.length,0);
  }
});
test('pointer capture interrupted, post-drag click consumed, keys remain available for the next act',()=>{
  const stage = new NodeStub('div');
  const c=mountInkRelief(stage,gate);
  const slider=find(stage,'role','slider');
  const now=()=>+slider.getAttribute('aria-valuenow');
  const p=(k,x,id=1)=>slider.fire(k,{pointerId:id,isPrimary:id===1,clientX:x,clientY:120,button:0});
  c.setProgress(.2);p('pointerdown',41);p('pointermove',86);const moved=now();
  assert.ok(moved>20&&moved<100);p('pointerdown',86,2);p('pointermove',109,2);
  assert.equal(now(),moved);p('lostpointercapture',86);assert.equal(now(),20);
  p('pointerdown',41);p('pointermove',86);p('pointerup',86);assert.equal(now(),moved);
  slider.fire('click',{detail:1});assert.equal(now(),moved);
  for(const [key,value] of [['Home',0],[' ',100],['Enter',0]]) {
    slider.fire('keydown',{key});assert.equal(now(),value);
  }
  assert.ok(slider.getAttribute('aria-valuetext'));
  c.destroy();assert.equal(Object.values(slider.listeners).flat().length,0);
});
test('the slider rail sits behind low strokes and cannot cut through their ink',()=>{
  for(const [input] of models){
    const stage=new NodeStub('div');
    const c=mountInkRelief(stage,input); c.setProgress(1);
    const list=flatten(stage);
    const rail=list.findIndex(el=>el.getAttribute('class')?.split(' ').includes('ink-relief__rail'));
    const face=list.findIndex(el=>el.getAttribute('class')?.split(' ').includes('ink-relief__face'));
    assert.ok(rail>0&&face>rail,'place the rail behind every piece');
    c.destroy();
  }
});
test('the cord face has 4.5:1 contrast on the brightest indigo step at phone size',()=>{
  const css=readFileSync(new URL('../src/ink-relief.css',import.meta.url),'utf8');
  const cord=css.match(/\.ink-relief__piece--cord\s*\{[^}]*--face:\s*#([a-f\d]{6})\b/i)?.[1];
  const indigo=css.match(/\.ink-relief__wall-4\s*\{[^}]*stroke:\s*#([a-f\d]{6})\b/i)?.[1];
  assert.ok(cord&&indigo,'use opaque RGB face and wall pigments');
  const luminance=hex=>hex.match(/../g).map(c=>parseInt(c,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
    .reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
  assert.ok((luminance(cord)+.05)/(luminance(indigo)+.05)>=4.5,'the thread needs a brighter vermilion');
});
