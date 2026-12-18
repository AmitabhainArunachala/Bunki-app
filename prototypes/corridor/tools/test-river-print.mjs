// The scenery is private, local, decorative and expendable. The landmarks
// and the reading routes belong to the ordinary chart, even with no canvas.
import test from 'node:test';
import assert from 'node:assert/strict';
import {riverPrint} from '../sky/star7/river-print.mjs';

function fixture() {
  const observers=[], slots=new Map(), paints=[], nodes=[];
  let calls=0, tick=0;
  class Observer {
    watching=new Set();
    constructor(callback){this.callback=callback; observers.push(this);}
    observe(target){this.watching.add(target);}
    disconnect(){this.watching.clear();}
  }
  const win={
    devicePixelRatio:3, ResizeObserver:Observer, MutationObserver:Observer,
    requestAnimationFrame(cb){slots.set(++tick,cb);return tick;},
    cancelAnimationFrame(id){slots.delete(id);},
  };
  const style={colorScheme:'dark',setProperty(k,v){this[k]=v;}};
  const gradient=()=>({addColorStop(){}});
  const draw={
    createLinearGradient:gradient,createRadialGradient:gradient,
    fillRect(){calls++;}, scale(){paints.push(style.colorScheme);},
    createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};},
  };
  const noop=()=>{};
  for(const key of ['beginPath','clip','moveTo','lineTo','closePath','quadraticCurveTo',
      'stroke','fill','drawImage','arc','putImageData','restore','save'])draw[key]=noop;
  const listeners=new Set();
  const port={
    scrollTop:0,getBoundingClientRect:()=>({top:148}),
    addEventListener(type,cb){assert.equal(type,'scroll'); listeners.add(cb);},
    removeEventListener(type,cb){assert.equal(type,'scroll'); listeners.delete(cb);},
  };
  const hero={height:178};
  const root={
    clientWidth:320, clientHeight:568, isConnected:true, dataset:{},style,
    getBoundingClientRect:()=>({top:0}),
    append(node){nodes.push(node);},
    querySelector:s=>s==='.nc-list'?port:s==='.nc-landing'?{
      getBoundingClientRect:()=>({height:hero.height,bottom:148+hero.height-port.scrollTop})
    }:null,
  };
  const doc={
    defaultView:win,documentElement:{style},
    createElement(type){
      assert.equal(type,'canvas');
      return {style:{},setAttribute(k,v){this[k]=v;},getContext:k=>k==='2d'?draw:null,remove(){this.gone=true;}};
    }
  };
  const flush=()=>{for(const [id,fn] of slots){slots.delete(id);fn();}};
  const resize=()=>observers[0].callback();
  return {win,root,doc,nodes,observers,port,hero,draw,listeners,slots,flush,resize,paints,calls:()=>calls};
}

test('no observer, forced colours and a denied canvas leave the sheet alone',()=>{
  for(const reason of ['missing','forced','refused','blocked']){
    const {root,win,doc,observers,nodes}=fixture();
    if(reason==='missing')delete win.ResizeObserver;
    if(reason==='forced')win.matchMedia=()=>({matches:true});
    if(reason==='refused')doc.createElement=()=>({getContext:()=>null});
    if(reason==='blocked')doc.createElement=()=>({getContext(){throw Error('no canvas');}});
    assert.equal(riverPrint(root,doc),undefined);
    assert.equal(nodes.length+observers.length,0);
  }
});

test('one static river fits each size and look, then releases all observations',()=>{
  const t=fixture(), stop=riverPrint(t.root,t.doc);
  assert.equal(t.slots.size,1);
  t.resize(); t.resize(); t.flush();
  const layer=t.nodes[0];
  assert.equal(layer['aria-hidden'],'true');
  assert.equal(layer.hidden,false);
  assert.equal(t.calls()>100,true);
  assert.deepEqual(t.paints,['dark']);
  assert.equal(t.slots.size,0);
  t.port.scrollTop=84;
  for(const listener of t.listeners)listener();
  assert.equal(layer.style.transform,'translateY(-84px)');
  t.resize();t.flush();
  assert.equal(t.paints.length,1);
  t.root.clientWidth=1920;t.root.clientHeight=1080;
  t.resize();t.flush();
  assert.ok(layer.width*layer.height<=1302000);
  assert.equal(t.paints.length,2);
  t.hero.height=0;t.resize();t.flush();
  assert.equal(layer.hidden,true);
  t.root.style.colorScheme='light';
  t.hero.height=260;t.observers[1].callback();t.flush();
  assert.equal(t.paints.at(-1),'light');
  t.resize();
  const queued=[...t.slots.values()][0];stop();queued();t.resize();
  assert.equal(t.slots.size+t.listeners.size,0);
  assert.ok(t.observers.every(obs=>obs.watching.size===0));
  assert.equal(t.paints.length,3);
  assert.equal(layer.gone,true);
});
