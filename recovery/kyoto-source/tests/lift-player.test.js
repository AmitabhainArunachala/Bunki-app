import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createLiftPlayer,makeInkPlane} from '../src/lift-player.js';
const pin={x:200,y:111};
function flow(){
 const frames=[],ends=[];
 const player=createLiftPlayer({paint:frame=>frames.push(frame),arrive:end=>ends.push(end)});
 return {player,frames,ends};
}
test('pause a swipe at any fractional value, reverse, then release at the shop',()=>{
 const {player:p,frames,ends}=flow();
 p.drag(.42,pin,10);p.tick(130);
 assert.equal(frames.at(-1).progress,.42);assert.deepEqual(frames.at(-1).pointer,pin);
 assert.deepEqual(ends,[]);assert.ok(p.active);
 p.drag(.12,pin,142);assert.equal(p.progress,.12);
 p.release(150);p.tick(152);const q=frames.at(-1);
 assert.ok(q.handover.mix<.05);assert.deepEqual(q.handover.pointer,pin);
 p.tick(900);p.tick(1900);assert.deepEqual(ends,[0]);assert.equal(p.active,false);
 assert.equal(frames.at(-1).progress,0);
});
test('pinch, lift, regrip on either side of halfway, stop exactly once, then come home',()=>{
 const {player:p,frames,ends}=flow();
 p.drag(.62,pin,3);p.release(19);p.tick(82);
 assert.ok(p.progress>.62&&p.progress<1);
 const mid=p.progress;
 p.drag(mid-.02,pin,86);p.tick(490);assert.deepEqual(ends,[]);
 assert.equal(frames.at(-1).progress,mid-.02);
 p.drag(1.3,pin,502);p.release(504);p.tick(910);p.tick(1400);
 assert.deepEqual(ends,[1]);assert.equal(p.active,false);assert.equal(p.progress,1);
 p.to(0,1410);p.tick(1630);assert.ok(p.progress>0&&p.progress<1);
 p.to(1,1631);p.tick(2390);assert.deepEqual(ends,[1,1]);
 p.to(0,2400,true);assert.deepEqual(ends,[1,1,0]);
});
test('no inertial delay for the held pointer, no action from damaged samples, reduced motion and destruction',()=>{
 const {player:p,frames,ends}=flow();
 p.drag(NaN,pin,4);p.drag(.1,{x:1,y:Infinity},5);p.drag(.3,pin,NaN);
 assert.equal(frames.length,0);
 p.to(1,20,true);assert.equal(frames.length,1);assert.deepEqual(ends,[1]);
 p.to(0,300);p.tick(380);const before=frames.length;
 p.destroy();p.destroy();p.tick(2000);p.to(0,2001,true);p.drag(.8,pin,2002);
 assert.equal(frames.length,before);assert.deepEqual(ends,[1]);
});
test('an oblique plane carries the same ink sample at eye depth across three viewpoints and honours the real projection',()=>{
 const calls=[],doc={createElement:()=>({width:1,height:1,getContext(){return {fillText:(...a)=>calls.push(a),clearRect(){},save(){},restore(){}}}})};
 const camera=new T.PerspectiveCamera(44,390/844,.35,3600);
 const q=makeInkPlane({char:'橋',font:'500 92px Mincho',color:'#ffeecc'},doc);
 assert.ok(q.mesh?.isMesh);assert.equal(calls.length,1);assert.equal(calls[0][0],'橋');
 assert.equal(q.mesh.material.depthWrite,false);assert.equal(q.mesh.raycast(),undefined);
 let n=0;for(const a of [q.mesh.geometry,q.mesh.material,q.mesh.material.map])a.addEventListener('dispose',()=>n++);
 const scene=new T.Scene();scene.add(q.mesh);
 for(let i=0;i<3;i++){
   camera.position.set(11,i*93,14);camera.lookAt(8,i*93+17,-31);camera.updateMatrixWorld();
   const f={x:250,y:305,a:34,b:-8,c:6,d:42,depth:14+80*i};
   q.place(f,camera,390,844);
   q.mesh.updateWorldMatrix(true,false);
   for(const [u,v] of [[0,0],[.31,-.23],[-.5,.5]]){
     const p=new T.Vector3(u,-v,0).applyMatrix4(q.mesh.matrixWorld).project(camera);
     assert.ok(Math.abs((p.x+1)*195-(f.x+u*f.a+v*f.c))<1e-4);
     assert.ok(Math.abs((1-p.y)*422-(f.y+u*f.b+v*f.d))<1e-4);
   }
 }
 q.dispose();q.dispose();assert.equal(n,3);assert.equal(scene.children.length,0);
 assert.equal(calls.length,1);
});
test('let go of the finger once the letter arrives, reverse in flight with no sideways snap',()=>{
 const {player:p,frames,ends}=flow();
 p.drag(.64,pin,11);p.release(20);p.tick(116);
 const before=frames.at(-1);
 assert.ok(before.handover.mix>0.05&&before.handover.mix<.95);
 p.to(0,116);
 assert.equal(frames.at(-1).progress,before.progress);
 assert.deepEqual(frames.at(-1).handover,before.handover);
 p.tick(460);p.tick(800);
 assert.deepEqual(ends,[0]);
 p.to(1,840);p.tick(850);
 assert.ok(frames.at(-1).handover == null,'forgotten pointer should not pull the next lift sideways');
 p.tick(1800);assert.deepEqual(ends,[0,1]);
 p.to(0,2000);p.tick(2025);assert.ok(frames.at(-1).handover==null);
});
