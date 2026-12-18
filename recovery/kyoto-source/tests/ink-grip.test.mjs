// Synthetic geometry only. No fonts, browser, WebGL, timers or user records.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mountInkRelief} from '../src/ink-relief.js';

const matrix=([a,b,c,d,e,f])=>({a,b,c,d,e,f,
  inverse(){const q=a*d-b*c;return matrix([d/q,-b/q,-c/q,a/q,(c*f-d*e)/q,(b*e-a*f)/q])},
  at(x,y){return [a*x+c*y+e,b*x+d*y+f]},
  compose([i,j,k,l,m,n]){return matrix([a*i+c*j,b*i+d*j,a*k+c*l,b*k+d*l,...this.at(m,n)])}
});
const transform=el=>el.getAttribute('transform')?.match(/^matrix\((.*)\)$/)?.[1].split(/[, ]+/).map(Number);
const flatten=node=>[node,...node.children.flatMap(flatten)];
const find=(node,cls)=>flatten(node).find(x=>x.getAttribute('class')?.split(' ').includes('ink-relief__'+cls));
const close=(a,b,eps=.06)=>assert.ok(a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i])<eps),JSON.stringify({a,b,eps}));
const position=[27,76];
const data={ch:'織',radical:'糸',components:['糸','戠'],
  paths:[[28,17],[31,28],[29,48],[27,61],[19,72],[35,71],[63,14],[77,78]]
    .map(([x,y],i)=>'M'+x+' '+y+'L'+x+' '+(y+(i===3?30:5)))};

function fixture(size=172,initial=0,angle=0,reduced=false){
  const scale=size/123, a=Math.cos(angle)*scale,b=Math.sin(angle)*scale;
  const base=matrix([a,b,-b,a,113.75,148.25]);
  const doc={createElementNS:(_,tag)=>new Node(tag),defaultView:{matchMedia(){return {matches:reduced}}}};
  class Node {
    constructor(name){
      this.ownerDocument=doc;this.localName=name;this.children=[];this.attrs={};this.events=new Map();
      this.style={setProperty(k,v){this[k]=String(v)}};
      this.classList={add(){},remove(){}};
    }
    setAttribute(k,v){this.attrs[k]=String(v)}
    getAttribute(k){return this.attrs[k]??null}
    removeAttribute(k){delete this.attrs[k]}
    appendChild(child){this.children.push(child);child.parentNode=this;return child}
    remove(){const p=this.parentNode;if(p)p.children=p.children.filter(x=>x!==this);this.parentNode=null}
    addEventListener(k,f){this.events.set(k,f)}
    removeEventListener(k){this.events.delete(k)}
    getBoundingClientRect(){return {width:size,height:size,x:50,y:99,left:50,top:99}}
    getScreenCTM(){
      const parent=this.parentNode?.getScreenCTM()||base;
      const m=transform(this);
      return m?parent.compose(m):parent;
    }
    setPointerCapture(id){this.owner=id}
    hasPointerCapture(id){return this.owner===id}
    releasePointerCapture(id){assert.equal(this.owner,id);this.owner=null}
  }
  const host=new Node('div'),control=mountInkRelief(host,{...data,say:(en,ja)=>ja});
  control.setProgress(initial);
  const slider=host.children[0],cord=find(slider,'piece--cord'),chalk=find(slider,'piece--chalk');
  const face=find(cord,'face'),path=face.children[3];
  const cast=flatten(slider).filter(x=>x.getAttribute('class')==='ink-relief__shadow').find(x=>x.children.length===6);
  const mark=()=>path.getScreenCTM().at(...position);
  const transforms=n=>flatten(n||slider).map(el=>el.getAttribute('transform'));
  const value=()=>+slider.getAttribute('aria-valuenow');
  const snap=()=>[value(),slider.getAttribute('aria-valuetext'),...transforms()];
  let now=0;
  function send(type,p=mark(),target=slider,extra={}){
    const ev={timeStamp:now+=15,pointerId:7,pointerType:'touch',button:0,isPrimary:true,target,detail:1,
      clientX:p[0],clientY:p[1],stopPropagation(){this.stopped=true},preventDefault(){this.prevented=true},...extra};
    slider.events.get(type)?.(ev);
    return ev;
  }
  const down=()=>send('pointerdown',mark(),path);
  const key=k=>send('keydown',mark(),slider,{key:k});
  return {host,slider,control,base,cord,chalk,face,cast,path,mark,value,transforms,snap,send,key,down};
}

test('contact exactly follows a real projected stroke on either side of the start and through reversal',()=>{
  for(const [size,preOpen,angle,reduce] of [[112,0,0,false],[172,0,0,true],[229,.25,.08,false],[136,.83,-.15,true]]){
    const f=fixture(size,preOpen,angle,reduce),home=f.snap(),context=f.transforms(f.chalk);
    const start=f.base.inverse().at(...f.mark());
    f.down();
    let first;
    for(const [u,v] of [[.12,.8],[.35,.3],[.68,-.4],[.52,.1],[.35,.3],[.15,0],[0,0],[-.22,-.4],[-.32,1.5],[0,0]]){
      const p=f.base.at(start[0]+56*u,start[1]+v);
      f.send('pointermove',p);
      close(f.mark(),p);
      assert.deepEqual(f.transforms(f.chalk),context,'neighbour must remain stationary');
      assert.ok(f.value()>=0&&f.value()<=100);
      assert.equal(f.value(),Math.round(100*Math.min(1,preOpen+Math.hypot(u,v/56))));
      if(u===.35){if(first)assert.deepEqual(f.snap(),first);else first=f.snap()}
      if(!u&&!v)assert.deepEqual(f.snap(),home);
    }
    f.send('pointerup');f.send('click');
    assert.deepEqual(f.snap(),home);
    assert.equal(f.control.cancelGrip(),false);
  }
});

test('all plies, bevels and shadow share the same residual, with exact original input paths',()=>{
  const f=fixture(),canonical=fixture(172,.5);
  f.down();f.send('pointermove',f.base.at(55,76));
  assert.equal(f.value(),50);
  const diff=(x,y)=>transform(x).map((v,i)=>v-transform(y)[i]);
  const offset=diff(f.face,canonical.face);
  assert.ok(offset[4]>27);
  for(let i=0;i<f.cord.children.length;i++){
    const layer=f.cord.children[i];
    close(diff(layer,canonical.cord.children[i]),offset,.001);
    assert.deepEqual(layer.children.map(n=>n.getAttribute('d')),data.paths.slice(0,6));
  }
  close(diff(f.cast,canonical.cast),offset,.001);
});

test('release is stationary, re-grip retains the old pose on cancellation, Escape yields to the caller only when at rest',()=>{
  for(const reason of ['pointercancel','lostpointercapture','Escape','mouse-out']){
    const f=fixture(172,0,0,true),home=f.snap();
    f.down();f.send('pointermove',f.base.at(49,78));
    const held=f.snap(),point=f.mark();
    f.send('pointerup');f.send('lostpointercapture');f.send('click');
    assert.deepEqual(f.snap(),held);
    f.down();f.send('pointermove',f.base.at(64,72));close(f.mark(),f.base.at(64,72));
    if(reason==='Escape')assert.ok(f.key('Escape').prevented);
    else if(reason==='mouse-out')f.send('pointermove',point,f.slider,{pointerType:'mouse',buttons:0});
    else f.send(reason);
    f.send('pointerup');f.send('click');
    assert.deepEqual(f.snap(),held);close(f.mark(),point);
    assert.ok(f.key('Escape').stopped);assert.deepEqual(f.snap(),home);
    assert.ok(!f.key('Escape').stopped);
  }
});

test('a different stroke can be picked up at the parked angle and returned to its own place',()=>{
  const f=fixture(),home=f.snap();
  f.down();f.send('pointermove',f.base.at(61,76));f.send('pointerup');f.send('click');
  const selected=f.face.children[4],material=[19,74];
  const contact=selected.getScreenCTM().at(...material),rest=f.base.at(...material);
  f.send('pointerdown',contact,selected);
  for(const travel of [.25,.91,.72,1]){
    const p=contact.map((v,i)=>v+(rest[i]-v)*travel);
    f.send('pointermove',p);close(selected.getScreenCTM().at(...material),p);
  }
  f.send('pointerup');f.send('click');
  assert.deepEqual(f.snap(),home);
});

test('lower rail, background and missing inverse remain the ordinary hinged slider',()=>{
  for(const mode of ['bead','low','gap','missing-ctm']){
    const f=fixture(),start=f.base.at(26.5,mode==='low'||mode==='bead'?106.5:76);
    if(mode==='missing-ctm')f.face.getScreenCTM=()=>null;
    f.send('pointerdown',start,mode==='low'||mode==='missing-ctm'?f.path:f.slider);
    f.send('pointermove',[start[0]+28*172/123,start[1]]);
    assert.equal(f.value(),50);
    assert.deepEqual(f.transforms(),fixture(172,.50).transforms());
    f.send('pointerup',start);f.send('click',start);
    assert.equal(f.value(),50);
  }
});

test('keyboard and external progress take over from a drag without any stale click or late move',()=>{
  for(const [key,value] of [['End',100],['Home',0],['ArrowLeft',35],['ArrowUp',45],['PageUp',60],['Enter',100],['external',23]]){
    const f=fixture();
    f.down();f.send('pointermove',f.base.at(49.4,76));assert.equal(f.value(),40);
    if(key==='external')f.control.setProgress(.23);
    else assert.ok(f.key(key).stopped);
    const clean=f.snap();
    f.send('pointermove',f.base.at(61,73));f.send('pointerup');f.send('click');
    assert.equal(f.value(),value);assert.deepEqual(f.snap(),clean);
    f.down();f.send('pointerup');f.send('click');
    assert.equal(f.value(),value>=50?0:100);
  }
});

test('unowned contact, invalid geometry, capture loss and destruction never leak a stale transform',()=>{
  const f=fixture(),home=f.snap();
  f.send('pointerdown',f.mark(),f.path,{isPrimary:false});
  f.send('pointermove',f.base.at(49,76));assert.deepEqual(f.snap(),home);
  f.down();f.send('pointermove',f.base.at(51,75),f.slider,{pointerId:18});assert.deepEqual(f.snap(),home);
  f.send('pointermove',f.base.at(49,76));assert.notDeepEqual(f.snap(),home);
  const svg=find(f.slider,'art');
  svg.getScreenCTM=()=>null;
  f.send('pointermove',[150,190]);assert.deepEqual(f.snap(),home);
  f.control.destroy();f.control.destroy();
  assert.equal(f.host.children.length,0);assert.equal(f.slider.events.size,0);
  assert.equal(f.control.cancelGrip(),false);
});

test('only real painted cord paths opt into direct dragging',()=>{
  const css=readFileSync(new URL('../src/ink-relief.css',import.meta.url),'utf8');
  const body=css.match(/\.ink-relief__piece--cord\s+\.ink-relief__face\s*>?\s*path\s*\{([^}]+)\}/)?.[1]||'';
  assert.match(body,/pointer-events\s*:\s*visibleStroke/i);
  assert.match(body,/touch-action\s*:\s*none/);
  assert.match(css,/\.ink-relief\s*\{[^}]*touch-action\s*:\s*pan-y/);
});
