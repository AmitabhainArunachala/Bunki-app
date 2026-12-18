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
test('a reduced return waits for the visible dock and never reclaims focus after another action',()=>{
 for(const interrupt of ['none','keydown','focusin','pointerdown','wheel','blur']){
  const s=setup({reduced:()=>true});
  let hidden=true;
  s.button.closest=()=>hidden?{}:null;
  emit(s.button,'click');
  assert.equal(s.ride.home(),true);
  assert.equal(s.focus,0);
  if(interrupt!=='none')emit(s.window,interrupt,{key:'Tab'});
  hidden=false;s.tick(17);s.tick(34);
  assert.equal(s.focus,interrupt==='none'?1:0,interrupt);
  s.ride.destroy();
 }
});
