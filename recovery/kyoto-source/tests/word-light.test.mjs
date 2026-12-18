import assert from 'node:assert/strict';
import test from 'node:test';
import { showWordLight } from '../src/word-light.js';

// A small fake measures DOM ownership and optical lifetime only.
// A real CSS hit test is the separate browser check.
function harness(repeat=false) {
  const doc={defaultView:{devicePixelRatio:2}};
  const counts={paint:0,removed:0,rect:0};
  const gradient={addColorStop(){}};
  const ctx={setTransform(){},clearRect(){counts.paint++;},createLinearGradient:()=>gradient,
    createRadialGradient:()=>gradient,fillRect(){},moveTo(){},lineTo(){},beginPath(){},
    quadraticCurveTo(){},arc(){},stroke(){},fill(){}};
  const canvas={getContext:()=>ctx,setAttribute(){},remove(){counts.removed++;}};
  doc.createElement=tag=>{assert.equal(tag,'canvas');return canvas;};
  const buttons=['薬','局',...(repeat?['薬']:[])].map((ch,i)=>{
    const attrs=new Map(),styles=new Map();
    if (i===0) attrs.set('aria-label','薬');
    return {textContent:ch,isConnected:true,clientLeft:0,clientTop:0,dataset:{skyAt:String(i),lsK:String(i%2)},
      getAttribute:k=>attrs.get(k)??null,setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k),
      hasAttribute:k=>k==='data-sky-ink'?'skyInk' in buttons[i].dataset:attrs.has(k),
      style:{getPropertyValue:k=>styles.get(k),setProperty:(k,v)=>styles.set(k,v),removeProperty:k=>styles.delete(k)},
      getBoundingClientRect(){counts.rect++;return {width:44,height:44,left:73+i*44,top:481};}};
  });
  const wrap={ownerDocument:doc,appendChild:c=>assert.equal(c,canvas),
    getBoundingClientRect:()=>({left:1,top:2,width:320,height:688})};
  const bar={querySelectorAll:()=>buttons,classList:{contains:()=>false},isConnected:true};
  const word={slots:buttons.map((b,i)=>({at:i,ki:i%2,ch:b.textContent})),links:[[0,1]],
    points:[{pos:0,ki:0,ch:'薬',at:0,count:repeat?2:1},{pos:1,ki:1,ch:'局',at:1,count:1}]};
  const project=i=>({x:74+i*152,y:286+i*34,z:.9,depth:540});
  const room={w:320,h:688,left:26,right:312,top:160,bottom:418,boxes:[]};
  const light=showWordLight({wrap,bar,word,project,dirty(){},startedAt:100});
  return {buttons,canvas,counts,room,light};
}
test('reduced motion is complete on its first paint and leaves no ownership behind',()=>{
  const {buttons,canvas,counts,room,light}=harness();
  assert.ok(light.paint(room,101,true));
  assert.equal(canvas.width,640); assert.equal(canvas.height,1376);
  assert.deepEqual(buttons.map(b=>b.dataset.skyInk),['薬','局']);
  assert.equal(buttons[0].style.getPropertyValue('--sky-dx'),'2.00px');
  assert.equal(buttons[0].style.getPropertyValue('--sky-dy'),'-193.00px');
  assert.ok(light.paint(room,4000,true));
  assert.equal(counts.paint,1);assert.equal(counts.rect,2);
  light.destroy();assert.equal(counts.removed,1);
  assert.ok(buttons.every(b=>!('skyInk' in b.dataset)));
  assert.deepEqual(buttons.map(b=>b.getAttribute('aria-label')),['薬',null]);
});
test('new obstructions release both targets, a clear view can recover, no second control',()=>{
  const {buttons,canvas,counts,room,light}=harness();
  light.paint(room,100,false);light.paint(room,740,false);
  assert.equal(counts.paint,2);assert.equal(counts.rect,2);
  assert.equal(light.paint({...room,boxes:[{x:74,y:255,hw:18,hh:19}]},860,false),false);
  assert.ok(canvas.hidden&&buttons.every(b=>!b.dataset.skyInk));
  assert.equal(light.paint(room,1200,false),true);
  assert.ok(!canvas.hidden&&buttons.every(b=>b.dataset.skyInk));
  light.destroy();
});
test('repeated glyphs retain every occurrence without picking one arbitrarily',()=>{
  const {buttons,light,room}=harness(true);
  assert.ok(light.paint(room,800,false));
  assert.deepEqual(buttons.map(b=>b.dataset.skyInk),[undefined,'局',undefined]);
  assert.deepEqual(buttons.map(b=>b.dataset.skyAt),['0','1','2']);
  light.destroy();
});
