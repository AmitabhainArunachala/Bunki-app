import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const source=read('modules/return.mjs');
const both=source.slice(source.indexOf('function threadRest('),source.indexOf('function paintRoomScaleThread('));
test('restore the current item from beyond it with live gaps, start gutters, and fractional type',()=>{
  for(const gap of [0,2,3.75,6]) for(const pad of [0,12.5]) for(const size of [47,47.36,63.6]){
    const rect=(x,width)=>({left:x,right:x+width,width,height:44});
    let x=pad;
    const cell=(w,sticky=false)=>{
      const left=x; x+=w+gap;
      const box=()=>rect(left-(sticky?0:thread.scrollLeft),w);
      return {getBoundingClientRect:box,getClientRects:()=>[box()]};
    };
    const back=cell(44,true),home=cell(44,true),first=cell(size),current=cell(100),inward=cell(83);
    const vars=new Map(), tasks=[];
    const thread={children:[back,home,first,current,inward],scrollLeft:Math.round(size+gap+100+gap),clientLeft:0,
      clientWidth:264,get scrollWidth(){return 417+(parseFloat(this.style.paddingInlineEnd)||0)},
      dataset:{},parentElement:{},isConnected:true,style:{setProperty:(k,v)=>vars.set(k,v),getPropertyValue:k=>vars.get(k)},
      getBoundingClientRect:()=>rect(0,320),querySelector:q=>q.includes('scale-out')?back:q.includes('scale-home')?home:current,
      addEventListener(){},removeEventListener(){},closest:()=>false,contains:()=>false};
    current.parentElement=thread;
    current.getAttribute=k=>k==='aria-current'?'step':null;
    const ctx={thread,getComputedStyle:n=>({paddingInlineEnd:n.style.paddingInlineEnd||'0px',columnGap:gap+'px',flexDirection:'row'}),
      document:{documentElement:{clientWidth:320}},requestAnimationFrame:f=>tasks.push(f)};
    vm.runInNewContext(both+'\nrevealMountedScaleCurrent(thread)',ctx);
    for(const t of tasks)t();
    const r=current.getBoundingClientRect();
    assert.ok(r.left>=home.getBoundingClientRect().right+gap-1.001&&r.right<=thread.clientWidth+1,JSON.stringify({r,gap,pad,size}));
    assert.ok(Math.abs(thread.scrollLeft-(gap+size))<=1.5);
  }
});
test('native overlay bars do not cover the bottom of the sticky touch targets while snapping',()=>{
  const css=read('editorial.css');
  assert.match(css,/\.scale-thread \{[^}]*overflow-x: auto;[^}]*scrollbar-width: none;/);
  assert.match(css,/\.scale-thread::-webkit-scrollbar:horizontal\s*{\s*height:\s*0;/);
});
