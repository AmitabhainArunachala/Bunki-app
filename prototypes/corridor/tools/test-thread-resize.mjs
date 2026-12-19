import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const source=read('modules/return.mjs');
const fn=source.slice(source.indexOf('function revealMountedScaleCurrent('),source.indexOf('function paintRoomScaleThread('));
function page(){
  const handlers={},frames=[],seen=[];
  const rect=(x,w)=>({left:x,right:x+w,width:w,height:44});
  const out={getBoundingClientRect:()=>rect(12,44)},home={getBoundingClientRect:()=>rect(58,44)};
  let size=390,active=true,notify,closed=0,vertical=false;
  const step={getBoundingClientRect:()=>rect(301-thread.scrollLeft,77),
    getAttribute:k=>k==='aria-current'&&active?'step':null};
  const thread={parentElement:{},clientLeft:0,scrollLeft:0,scrollWidth:425,dataset:{},style:{},
    get clientWidth(){return size},children:[out,home,step],isConnected:true,
    querySelector:q=>q.includes('scale-out')?out:q.includes('scale-home')?home:step,
    getBoundingClientRect:()=>rect(0,390),closest:()=>null,contains:()=>false,
    addEventListener:(k,f)=>handlers[k]=f,removeEventListener:k=>delete handlers[k]};
  step.parentElement=thread;
  class ResizeObserver {
    constructor(fn){notify=fn;}
    observe(el){seen.push(el);}
    disconnect(){closed++;}
  }
  const c={document:{documentElement:{clientWidth:390}},getComputedStyle:()=>({flexDirection:vertical?'column':'row'}),
    threadRest:(el,x)=>x,requestAnimationFrame:f=>frames.push(f),ResizeObserver,thread};
  vm.runInNewContext(fn+'\nrevealMountedScaleCurrent(thread)',c);
  const draw=()=>{const work=frames.splice(0);for(const f of work)f();return work.length};
  draw();
  return {thread,step,handlers,seen,draw,closed:()=>closed,resize:w=>{size=w;notify();},retire:()=>active=false,desk:()=>vertical=true};
}
test('late tool reservations cannot cover the active step, even after multiple layout passes',()=>{
  const p=page();assert.equal(p.thread.scrollLeft,0);assert.ok(p.seen.includes(p.thread)&&p.seen.includes(p.step));
  p.resize(276);p.resize(246);assert.equal(p.draw(),1);assert.equal(p.thread.scrollLeft,132);
  p.resize(220);p.draw();assert.equal(p.thread.scrollLeft,158);
  p.resize(220);p.draw();assert.equal(p.thread.scrollLeft,158);
});
test('cancel queued measurement on detached, replaced, or deliberately scrolled rails',()=>{
  for(const act of ['pointerdown','wheel','keydown','removed','replaced']){
    const p=page();p.resize(204);
    if(act==='removed')p.thread.isConnected=false;
    else if(act==='replaced')p.retire();
    else p.handlers[act]();
    p.thread.scrollLeft=12;p.draw();
    assert.equal(p.thread.scrollLeft,12,act);assert.equal(p.closed(),1);
    assert.deepEqual(Object.keys(p.handlers),[]);
  }
});
test('vertical reading bookmark retires old horizontal snap space',()=>{
  const p=page();p.thread.dataset.threadPad='12';p.thread.style.paddingInlineEnd='71px';
  p.desk();p.resize(56);p.draw();assert.equal(p.thread.style.paddingInlineEnd,'');assert.equal(p.thread.scrollLeft,0);
});
test('the entire Save control is in flow, with a compact printed face and no overflow hit area',()=>{
  const css=read('editorial.css'),label='[data-bar] button.save-one:not(.chrome-keep)';
  const rule=css.split(label+' {')[1].split('}')[0];
  assert.match(rule,/height: 44px/);assert.match(rule,/border-block: 8px solid transparent/);
  assert.equal(css.includes(label+'::before'),false);
});
