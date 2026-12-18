import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {captureInk,liftView,liftFrame} from '../src/lift-frame.js';
const zero=new T.Vector3();
function scene(width=390,height=844){
  const camera=new T.PerspectiveCamera(44,width/height,.35,3600);
  camera.updateMatrixWorld();
  const mark={char:'局',ki:17,index:1,color:'#ffffee',font:'500 80px Mincho',center:new T.Vector3(2,1,-22),across:new T.Vector3(.56,.08,.31),down:new T.Vector3(.1,-.84,.03),ink:{x:.26,y:-.2}};
  const toPx=point=>{const n=point.clone().project(camera);return {x:(n.x+1)*width/2,y:(1-n.y)*height/2}};
  const a=captureInk(mark,camera,width,height);
  return {mark,camera,toPx,a,width,height};
}
const delta=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
test('capture keeps both actual projected ink axes, reading index zero is valid, behind-camera and degenerate refused',()=>{
  const {mark,a,camera,toPx}=scene();
  assert.ok(a);assert.equal(a.char,'局');assert.equal(a.ki,17);
  const point=mark.center.clone().addScaledVector(mark.across,.26).addScaledVector(mark.down,-.2);
  assert.ok(delta(a.pointer,toPx(point))<.00001);
  assert.equal(captureInk({...mark,ki:0},camera,390,844).ki,0);
  for(const x of [null,{}, {...mark,center:zero}, {...mark,center:new T.Vector3(0,1,.5)}, {...mark,across:zero},{...mark,ink:{x:NaN,y:0}}])
    assert.equal(captureInk(x,camera,390,844),null);
  assert.equal(captureInk(mark,camera,0,844),null);
});
test('real touch under arbitrary camera angles and resize is exact even at reversals, including an oblique sign',()=>{
 for(const width of [320,390,1366]){
  const {mark,a,camera,toPx}=scene(width,844);
  const orig=structuredClone(a);
  for(const f of [0,.002,.013,.15,.3,.71,.6,.37,.72,.94,.99,1]){
    for(const w of [width,width+13]){
      const pointer={x:a.pointer.x-12*f,y:a.pointer.y+f*57};
      const q=liftFrame(a,{progress:f,pointer,width:w,height:844,fov:44});
      for(const k of ['x','y','a','b','c','d','depth'])assert.ok(Number.isFinite(q[k]),k);
      assert.ok(q.a*q.d-q.b*q.c>0);
      const xy={x:q.x+q.a*mark.ink.x+q.c*mark.ink.y,y:q.y+q.b*mark.ink.x+q.d*mark.ink.y};
      assert.ok(delta(pointer,xy)<.0001);
      const r=liftFrame(a,{progress:f,pointer,width:w,height:844,fov:44});
      assert.deepEqual(q,r);
      if(f===0&&w===width){
        const left=toPx(mark.center.clone().addScaledVector(mark.across,-.5));
        const right=toPx(mark.center.clone().addScaledVector(mark.across,.5));
        assert.ok(Math.abs(q.a-(right.x-left.x))<.001 && Math.abs(q.b-(right.y-left.y))<.001);
      }
    }
  }
  assert.deepEqual(a,orig);
 }
});
test('release is continuous from either side and ends on the actual camera centre, with no jump in the first millimetre',()=>{
 const {a}=scene();
 const live={width:390,height:844,fov:44};
 const at=(progress,options={})=>liftFrame(a,{progress,...live,...options});
 const hand={x:260,y:300};
 for(const f of [.001,.52,.98]) {
   const held=at(f,{pointer:hand});
   assert.ok(delta(at(f,{handover:{pointer:hand,mix:0}}),held)<1e-6);
   assert.ok(delta(at(f,{handover:{pointer:hand,mix:1}}),at(f))<1e-6);
 }
 const end=at(1);assert.equal(end.x,195);assert.equal(end.y,422);
 assert.equal(end.b,0);assert.equal(end.c,0);assert.ok(end.a>=44&&end.a===end.d);
 assert.ok(Math.abs(at(.00001).a-at(0).a)<.08);
 assert.ok(delta(at(0),at(.00001))<.08);
 assert.ok(delta(at(.14,{reduced:true}),at(0))<.001);
 assert.ok(delta(at(.86,{reduced:true}),at(1))<.001);
 assert.equal(at(NaN),null);
});
test('roof by roof, no side collision below 12m, and exact return even to a turned camera',()=>{
  const from={pivot:new T.Vector3(.3,2.25,-15),dist:36,pitch:-.015,yaw:.17};
  const to={pivot:new T.Vector3(423,281,-88),dist:134,pitch:.01,yaw:-.04};
  const stroke=JSON.stringify([from,to]);
  let y0=-1;
  for(let i=0;i<=100;i++){
   const v=liftView(from,to,i/100),r=liftView(from,to,1-(1-i/100));
   for(const k of ['dist','pitch','yaw'])assert.ok(Number.isFinite(v[k])&&Math.abs(v[k]-r[k])<1e-6);
   assert.ok(v.pivot.isVector3&&v.pivot.distanceTo(r.pivot)<1e-5);
   if(v.pivot.y<12)assert.ok(Math.abs(v.pivot.x)<2.5);
   assert.ok(v.pivot.y>=y0);y0=v.pivot.y;
   if(i===20)assert.ok(y0>2.25&&y0<12);
   if(i===55)assert.ok(y0>40&&y0<180);
  }
  assert.deepEqual(liftView(from,to,0),from);
  assert.deepEqual(liftView(from,to,1),to);
  assert.equal(JSON.stringify([from,to]),stroke);
});
