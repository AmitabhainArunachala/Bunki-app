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

import {createLiftPlayer} from '../src/lift-player.js';

function run(stamp,receive=1026,read=1081){
 const {p,tick,scene,camera,ride,calls,canvas}=setup();
 tick(845);p('down',211,447);tick(912);p('move',229,340);
 tick(990);p('move',259,249);
 function distance(){
  const mesh=scene.children[0]; mesh.updateMatrixWorld();
  const v=new T.Vector3().applyMatrix4(mesh.matrixWorld).project(camera);
  return Math.hypot(v.x*195,v.y*422);
 }
 tick(receive);
 const origin=distance();
 const e=new Event('pointerup',{cancelable:true});
 Object.assign(e,{pointerId:9,isPrimary:true,button:0,clientX:259,clientY:249});
 Object.defineProperty(e,'timeStamp',{value:stamp});canvas.dispatchEvent(e);
 assert.ok(e.defaultPrevented);
 assert.ok(Math.abs(distance()-origin)<.01,'release must not snap');
 tick(read);const fraction=1-distance()/origin;
 assert.ok(ride.active);assert.equal(calls.length,0);
 tick(1400);tick(1900);
 assert.equal(calls.length,1);ride.destroy();return fraction;
}
test('a queued finger-up is still a physical gesture measured against its own clock',()=>{
 const response=run(1000);
 assert.ok(response>=.9,'tracked ink covers '+Math.round(response*100)+'% at 81 ms since release');
 assert.ok(run(1000,1003,1081)>=.9);
 for (const stamp of [0,-2,1e12,NaN,Infinity,1099,500]){
  assert.ok(run(stamp,1026,1029)<.03,'do not trust incompatible or stale clocks');
 }
});
test('keep camera arrival and return durations, regular keys, clicks and reduced motion independent',()=>{
 for (const end of [0,1]) {
  const packets=[], arrivals=[];
  const a=createLiftPlayer({paint:p=>packets.push(p),arrive:k=>arrivals.push(k)});
  a.drag(end?.91:.09,{x:211,y:250},10);a.release(42);
  for(const dt of [13,44,90,154]){
   a.tick(42+dt);
   assert.equal(arrivals.length,0);assert.ok(a.active);
   const f=packets.at(-1);
   const t=dt/155,e=t*t*t*(t*(t*6-15)+10);
   assert.ok(Math.abs(f.progress-((end?.91:.09)+(end?.09:-.09)*e))<1e-8);
   if(!end)assert.ok(Math.abs(f.handover.mix-e)<1e-8);
   if(end&&dt>=90)assert.ok(f.handover.mix>=.97&&f.handover.mix<=1);
  }
  a.tick(197);assert.deepEqual(arrivals,[end]);
  a.to(1-end,500);a.tick(1025);assert.equal(arrivals.length,1);
  a.tick(1060);assert.deepEqual(arrivals,[end,1-end]);
  a.drag(end,{x:200,y:211},1212);a.release(1212,true);assert.equal(arrivals.length,3);a.destroy();
 }
});
