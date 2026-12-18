import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {attachSignLift} from '../src/sign-route.js';
function emit(obj,name,args={}){
 const e=new Event(name,{cancelable:true}); Object.assign(e,args);obj.dispatchEvent(e);return e.defaultPrevented;
}
function setup(settings={}) {
 const window=new EventTarget(), stage=new EventTarget(), canvas=stage;
 const classes=new Set();
 stage.classList={add:c=>classes.add(c),remove:c=>classes.delete(c)};
 const ctx={clearRect(){},save(){},restore(){},fillText(){}};
 canvas.ownerDocument={defaultView:window,createElement:()=>({getContext:()=>ctx})};
 let focus=0,calls=[],time=0,allow=true;
 const button=Object.assign(new EventTarget(),{focus(){focus++;}});
 const camera=new T.PerspectiveCamera(44,390/844,.35,3600),scene=new T.Scene();
 const start={pivot:new T.Vector3(0,2.25,-14),yaw:0,pitch:0,dist:36};
 const control={
   state:{...start,pivot:start.pivot.clone()},holdHere(){},
   flyTo(vec,dist,{durationMs,yaw,pitch}){
     assert.equal(durationMs,0);
     this.state={pivot:vec.clone(),dist,yaw,pitch};
     camera.position.copy(vec).add(new T.Vector3(0,0,dist));camera.lookAt(vec);camera.updateMatrixWorld();
   }
 };
 control.flyTo(start.pivot,36,{...start,durationMs:0});
 const marker={ink:{ki:0,char:'薬',font:'500 80px Mincho',color:'#ffffee',center:new T.Vector3(0,2.25,-12),across:new T.Vector3(1,0,0),down:new T.Vector3(0,-1,0),ink:{x:0,y:0}},target:new T.Vector3(276,280,-82)};
 const opts={canvas,stage,scene,button,camera,control,say:en=>en,ready:()=>allow,now:()=>time,reduced:()=>false,
   pick:(x,y)=>x>150&&x<260&&y>405&&y<492?marker:null,choose:()=>marker,open:k=>{calls.push(k);return true;},
   rect:()=>({width:390,height:844,left:16,top:25}),...settings};
 const ride=attachSignLift(opts);
 const tick=t=>{time=t;ride.tick(time);};
 const p=(name,x,y,id=9)=>emit(canvas,'pointer'+name,{pointerId:id,isPrimary:true,button:0,clientX:x,clientY:y});
 const wheel=(x,y,deltaY,ctrlKey=true)=>emit(canvas,'wheel',{clientX:x,clientY:y,deltaMode:0,deltaY,ctrlKey});
 tick(0);
 return {ride,canvas,window,scene,control,button,start,camera,classes,tick,p,wheel,calls,
   allow:v=>{allow=v},get focus(){return focus}};
}
test('leave taps and ordinary street drags to the original handlers, never claim blank sky',()=>{
 const {ride,p,canvas,wheel,calls,tick}=setup();
 assert.equal(p('down',211,447),false);
 assert.equal(p('up',211,447),false);
 assert.equal(emit(canvas,'click'),false);
 assert.equal(wheel(211,447,-20,false),false);
 assert.equal(wheel(12,50,-20),false);
 p('down',211,447);assert.equal(p('move',297,440),false);p('up',297,440);
 assert.equal(ride.active,false);tick(1200);assert.deepEqual(calls,[]);
 ride.destroy();
});
test('track a finger exactly on the GPU geometry, reverse and cancel without a lookup or an orphan mesh',()=>{
 const {ride,p,scene,camera,control,tick,start,calls,canvas}=setup();
 p('down',211,447);
 for(const [x,y] of [[211,396],[222,290],[224,335],[211,410]]){
   assert.ok(p('move',x,y));tick(20);
   assert.ok(ride.active);assert.equal(scene.children.length,1);
   const mesh=scene.children[0];mesh.updateMatrixWorld();
   const spot=new T.Vector3().applyMatrix4(mesh.matrixWorld).project(camera);
   assert.ok(Math.abs((spot.x+1)*195-(x-16))<.001&&Math.abs((1-spot.y)*422-(y-25))<.001);
 }
 assert.ok(p('up',211,410));assert.ok(emit(canvas,'click'));
 tick(800);assert.equal(ride.active,false);assert.deepEqual(control.state,start);assert.equal(scene.children.length,0);
 assert.deepEqual(calls,[]);ride.destroy();
});
test('two fingers leave for the right sky world. Back restores exactly the same street',()=>{
 const {canvas,ride,tick,control,start,calls,scene}=setup();
 const f=d=>[{clientX:211-d,clientY:447},{clientX:211+d,clientY:447}];
 assert.ok(emit(canvas,'touchstart',{touches:f(36)}));
 assert.ok(emit(canvas,'touchmove',{touches:f(66)}));tick(25);
 assert.ok(emit(canvas,'touchend',{touches:[]}));tick(590);
 assert.ok(ride.inside);assert.deepEqual(calls,[0]);assert.equal(ride.home(),true);
 tick(1480);assert.deepEqual(control.state,start);assert.equal(scene.children.length,0);
 ride.destroy();
});
test('trackpad reverses after a pause, escape and cancel, then regrip',()=>{
 const {wheel,tick,ride,control,window,start,scene,calls}=setup();
 assert.ok(wheel(211,447,-50));tick(43);assert.ok(wheel(213,449,-24));tick(63);
 const top=control.state.pivot.y;
 assert.ok(wheel(214,443,40));assert.ok(control.state.pivot.y<top);tick(107);
 assert.ok(emit(window,'keydown',{key:'Escape'}));tick(800);assert.deepEqual(control.state,start);
 assert.ok(wheel(211,447,-60));tick(813);assert.ok(wheel(214,448,-43));
 tick(1008);tick(1500);assert.deepEqual(calls,[0]);assert.ok(ride.inside);
 ride.destroy();ride.destroy();assert.equal(scene.children.length,0);assert.equal(wheel(211,447,-30),false);
});
test('the button offers the actual glyph and immediate reduced alternative. Refusal, disposal and disabled input are safe',()=>{
 const s=setup({reduced:()=>true});assert.match(s.button.textContent,/薬/);
 emit(s.button,'click');assert.deepEqual(s.calls,[0]);s.ride.home();assert.equal(s.focus,1);assert.deepEqual(s.control.state,s.start);
 s.allow(false);s.tick(1000);assert.equal(s.button.hidden,true);assert.equal(s.wheel(211,447,-55),false);
 s.ride.destroy();
 const bad=setup({reduced:()=>true,open:()=>false});emit(bad.button,'click');
 assert.equal(bad.ride.inside,false);assert.equal(bad.scene.children.length,0);assert.deepEqual(bad.control.state,bad.start);bad.ride.destroy();
});
test('a separate direct navigation can retire any lift without restoring over the new location',()=>{
 const s=setup({reduced:()=>true});emit(s.button,'click');assert.ok(s.ride.inside);
 s.ride.forget();assert.equal(s.ride.inside,false);assert.equal(s.ride.home(),false);
 assert.notDeepEqual(s.control.state,s.start);assert.equal(s.scene.children.length,0);s.ride.destroy();
});
