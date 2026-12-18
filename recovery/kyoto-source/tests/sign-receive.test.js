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

test('the real world receives the exact final glyph centre, and returns it from the selected plate',()=>{
 const anims=[],cancelled=[];
 const stageClasses=new Set();
 const panel={classList:{add(c){stageClasses.add(c)},remove(c){stageClasses.delete(c)}}};
 const hero={offsetWidth:172,isConnected:true,closest:()=>panel,getBoundingClientRect:()=>({left:125,top:149,width:172,height:172}),
  animate(a,opt){anims.push([a,opt]);return {cancel(){cancelled.push(1)}}}};
 const {ride,tick,p,canvas,scene,control,camera}=setup();
 canvas.querySelector=q=>q.includes('fw-kanji-halo')?hero:q.includes('#fractal-stage')?panel:null;
 p('down',211,447);p('move',211,231);p('up',211,231);tick(440);
 assert.equal(ride.inside,true);assert.equal(anims.length,1);
 const [frames,opts]=anims[0];assert.ok(opts.duration>=130&&opts.duration<=260);
 const begin=frames[0].transform;
 assert.ok(begin.includes('translate')&&begin.includes('scale'));
 const xy=begin.match(/translate(?:3d)?\(\s*(-?[\d.]+)px,\s*(-?[\d.]+)px/);
 assert.ok(xy,begin);assert.ok(Math.abs(Number(xy[1]))<.5);
 assert.ok(Math.abs(Number(xy[2])-212)<.5,begin);
 assert.ok(stageClasses.has('is-ink-arrival'));
 assert.equal(ride.home(),true);
 const m=scene.children[0];assert.ok(m.visible);
 const pt=new T.Vector3().setFromMatrixPosition(m.matrix).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
 assert.ok(Math.abs((pt.x+1)*195-195)<.6);
 assert.ok(Math.abs((1-pt.y)*422-210)<.6);
 tick(1100);assert.ok(!ride.active);assert.equal(stageClasses.size,0);assert.ok(cancelled.length>0);
 ride.destroy();assert.equal(scene.children.length,0)
});
test('reduced motion takes the same route instantly without starting a hit-target animation',()=>{
 let calls=0;
 const {ride,tick,p,canvas,classes}=setup({reduced:()=>true});
 canvas.querySelector=()=>{calls++;return null};p('down',211,447);p('move',211,211);p('up',211,211);tick(900);
 assert.ok(ride.inside);assert.equal(calls,0);ride.home();assert.equal(classes.size,0);ride.destroy()
});
