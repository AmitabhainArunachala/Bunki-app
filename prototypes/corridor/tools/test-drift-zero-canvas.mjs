// Synthetic DOM tests for the actual generated drift entry script. The context
// requests all fail. Nothing in this fixture implements a drawing context.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {createLearningLevel} from '../modules/learning-level.mjs';

const source=readFileSync(new URL('../drift-layer.js',import.meta.url),'utf8');
const words=JSON.parse(source.match(/^const WBIG=(\[.*\]);/m)[1]);
const n2=new Set(words.filter(row=>row[3]===2).map(row=>row[0]));
const script=new vm.Script(source,{filename:'drift-layer.js'});
function mount(fault,reduced) {
  const byId=new Map(),frames=[],registry=new Map(),requests=[];
  let width=320,height=568,t=0,seed=24;
  const math=Object.create(Math);
  math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  function listen(type,fn) { const list=registry.get(type)??[];list.push(fn);registry.set(type,list); }
  function element(tag) {
    const attrs=new Map(),handlers=new Map(),classes=new Set();
    const e={
      tagName:tag.toUpperCase(),children:[],dataset:{},isConnected:true,
      style:{setProperty(k,v){this[k]=v;},removeProperty(k){delete this[k];}},
      classList:{
        add(...names){for(const name of names)classes.add(name);},
        remove(...names){for(const name of names)classes.delete(name);},
        contains:name=>classes.has(name),
        toggle(name,on){if(on??!classes.has(name))classes.add(name);else classes.delete(name);},
      },
      get className(){return [...classes].join(' ');},
      set className(names){classes.clear();for(const x of names.split(' '))classes.add(x);},
      get id(){return attrs.get('id');},
      set id(v){attrs.set('id',v);byId.set(v,this);},
      get clientWidth(){return width;},get clientHeight(){return height;},
      offsetWidth:44,offsetHeight:24,get firstChild(){return this.children[0];},
      getClientRects(){return [this.getBoundingClientRect()];},
      getBoundingClientRect(){return {x:0,y:0,left:0,top:0,width,height,right:width,bottom:height};},
      set innerHTML(text){
        for(const [,type,id] of text.matchAll(/<([a-z]+)\b[^>]*\bid="([^"]+)"/g)){
          const child=element(type);child.id=id;this.children.push(child);
        }
        for(const [,name,value] of text.matchAll(/<span class="(base|gloss|yomi)">([^<]*)<\/span>/g)){
          const part=element('span');part.className=name;part.textContent=value;this.children.push(part);
        }
      },
      setAttribute(k,v){attrs.set(k,String(v));},getAttribute:k=>attrs.get(k)??null,
      removeAttribute(k){attrs.delete(k);},toggleAttribute(k,on){if(on)attrs.set(k,'');else attrs.delete(k);},
      addEventListener(k,f){handlers.set(k,f);},
      fire(k,init){handlers.get(k)({target:this,preventDefault(){},stopPropagation(){},...init});},
      appendChild(n){this.children.push(n);return n;},append(...nodes){this.children.push(...nodes);},
      prepend(n){this.children.unshift(n);},insertBefore(n){this.prepend(n);},
      remove(){this.isConnected=false;},closest(){return null;},
      querySelector(s){return this.children.find(n=>s.endsWith('.'+n.className))??null;},
      querySelectorAll(s){return this.children.filter(n=>s.includes('.'+n.className));},
    };
    if(tag==='canvas')e.getContext=type=>{
      requests.push(type);
      if(fault==='throw')throw Error('unavailable');
      return null;
    };
    return e;
  }
  const document={body:element('body'),documentElement:element('html'),navigator:{},
    createElement:element,createElementNS:(ns,tag)=>element(tag),getElementById:k=>byId.get(k)??null,
    querySelectorAll:()=>[],querySelector:()=>null,addEventListener:listen};
  const host={document,Math:math,navigator:{},location:{search:''},performance:{now:()=>t},
    matchMedia:()=>({matches:reduced}),MutationObserver:class{observe(){}},
    setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,addEventListener:listen,
    requestAnimationFrame(fn){frames.push(fn);return frames.length;},
    getComputedStyle:()=>({opacity:'0',getPropertyValue:()=>''}),URLSearchParams};
  host.window=host;
  script.runInNewContext(host,{timeout:1500});
  const frame=()=>{t+=17;for(const fn of frames.splice(0))fn(t);};
  const event=(name,ev={})=>{for(const fn of registry.get(name)??[])fn({stopPropagation(){},target:byId.get('lvl'),...ev});};
  return {drift:host.__DRIFT__,byId,requests,frame,event,
    rotate(){[width,height]=[height,width];event('resize');frame();}};
}

for(const fault of ['null','throw'])test('Drift boots, moves DOM words and keeps the level rail with '+fault+' Canvas2D',()=>{
  const {drift,byId,requests,frame,event,rotate}=mount(fault,fault==='throw');
  assert.deepEqual(requests,['2d','2d','2d','2d']);
  const level=createLearningLevel(null),rail=byId.get('lvl'),layer=byId.get('drift-layer');
  assert.equal(rail.getAttribute('role'),'slider');
  drift.bindLearningLevel(level);
  drift.show();frame();
  assert.equal(layer.inert,false);
  assert.equal(level.state.stop,'auto');
  assert.ok(byId.get('sky').children.some(n=>n.classList.contains('word')&&n.style.transform));
  rail.fire('pointerdown',{button:0,pointerId:1,clientY:190});
  assert.equal(level.state.level,'N2');
  assert.equal(level.state.preview,true);
  event('pointercancel',{pointerId:1});
  assert.equal(level.state.stop,'auto');
  const sky=byId.get('sky'), prior=sky.children.length;
  rail.fire('pointerdown',{button:0,pointerId:2,clientY:190});
  event('pointerup',{pointerId:2,clientY:190});
  assert.equal(level.state.stop,'N2');
  assert.equal(level.state.preview,false);
  assert.equal(rail.getAttribute('aria-valuetext'),'N2');
  const changed=sky.children.slice(prior).filter(n=>n.classList.contains('word'));
  assert.ok(changed.length);
  for(const word of changed)assert.ok(n2.has(word.querySelector('.base').textContent));
  frame();rotate();drift.setTheme(1);frame();
  drift.hide();frame();
  assert.equal(layer.inert,true);
  // The still home borrows the same rail while the moving field sleeps.
  layer.inert=false;
  rail.fire('keydown',{key:'ArrowDown'});
  assert.equal(level.state.level,'N3');
  rail.fire('keydown',{key:'End'});
  assert.equal(level.state.stop,'all');
  drift.show();frame();
  assert.equal(rail.getAttribute('aria-valuenow'),'6');
  assert.equal(requests.length,4);
  drift.hide();frame();
});
