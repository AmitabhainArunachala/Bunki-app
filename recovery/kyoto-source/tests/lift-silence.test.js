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

test('keep the exact street ink alone in flight, restore previous mesh state, including cancellation and return',()=>{
 for(const way of ['blur','cancel','finish','destroy']){
  const neighbors=[{visible:true},{visible:false},{visible:true}];
  const {p,tick,ride,window,calls,classes}=setup({neighbors});
  const before=()=>assert.deepEqual(neighbors.map(x=>x.visible),[true,false,true]);
  const held=()=>assert.deepEqual(neighbors.map(x=>x.visible),[false,false,false]);
  before();p('down',211,447);before();p('move',211,348);tick(16);held();p('move',211,392);tick(38);held();
  if(way==='blur')emit(window,'blur');
  if(way==='cancel')p('cancel',211,392);
  if(way==='finish'){p('move',211,209);p('up',211,209);tick(800);assert.deepEqual(calls,[0]);before();ride.home();held();tick(1600)}
  if(way==='destroy')ride.destroy();
  tick(1900);before();assert.equal(classes.size,0);ride.destroy();before();
 }
});
