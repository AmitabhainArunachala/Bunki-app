import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {visitor,footAt,kneeAt,laneSize,rainyEvening} from '../src/rainy-evening.js';
import * as T from '../node_modules/three/build/three.module.js';

const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol, [a,b].join(' ≠ '));
test('the contact foot stays on one world point, the knee bends forward and both leg lengths are fixed',()=>{
  const whole=14*laneSize;
  for(const d of [-1,1]) for(let slot=0;slot<laneSize;slot++) {
    let prior=null;
    for(let i=0;i<500;i++){
      const body=visitor(slot,d,i/120,false);
      assert.ok(body.height>.86 && body.height<1.1 && d*body.x>1.24 && d*body.x<1.8);
      const ankle=footAt(body.phase,1.14);
      const next=footAt(body.phase+.5,1.14);
      assert.ok(Math.min(ankle.y,next.y)<1e-8);
      const planted=ankle.y<1e-8;
      const z=body.z+d*body.height*ankle.z;
      if (prior?.planted && planted) {
        const diff=(z-prior.z)/whole;
        near(diff,Math.round(diff));
        near(prior.x,body.x);
      }
      prior={planted,x:body.x,z};
      ankle.y+=.077;
      const knee=kneeAt(body.hip,ankle);
      near(Math.hypot(knee.z,knee.y-body.hip),.411);
      near(Math.hypot(knee.z-ankle.z,knee.y-ankle.y),.411);
      assert.ok(knee.z>ankle.z*.5 && knee.y>ankle.y && knee.y<body.hip);
    }
  }
});
test('no convergence in either lane, and reduced motion pins the whole walk',()=>{
  for(const d of [-1,1])for(const t of [0,2.2,5.85,230,44444]){
    const z=[];
    for(let s=0;s<laneSize;s++){
      z.push(visitor(s,d,t,false).z);
      assert.deepEqual(visitor(s,d,t,true),visitor(s,d,0,false));
    }
    z.sort((a,b)=>a-b);z.push(z[0]+14*laneSize);
    for(let i=0;i<laneSize;i++) assert.ok(z[i+1]-z[i]>1.2);
  }
});
test('bounded shared geometry, no new pick targets, no live scene objects beyond the city',()=>{
  const group=new T.Group(),geos=[],mats=[],camera=new T.Vector3(0,1.75,22);
  const lane=rainyEvening(T,{group,trackGeo:g=>(geos.push(g),g),trackMat:m=>(mats.push(m),m)});
  assert.ok(group.children.length>0 && group.children.length<=6);
  const all=group.children.slice();
  assert.ok(mats.length<=4 && geos.length===all.length);
  let disposed=0;
  for (const obj of all){
    assert.ok(obj.isInstancedMesh);
    obj.addEventListener('dispose',()=>disposed++);
    const hits=[];obj.raycast({},hits);assert.deepEqual(hits,[]);
    const {position,color}=obj.geometry.attributes;
    assert.ok(color.count===position.count && position.count<512);
    assert.ok(position.array.every(Number.isFinite));
  }
  function matrices(t,still){
    lane.update(t,camera,still,0);
    return all.map(m=>{
      assert.ok(m.visible && m.count>0 && m.count<=m.instanceMatrix.count && m.count<=m.instanceColor.count);
      const row=m.instanceMatrix.array.slice(0,16*m.count);
      assert.ok(row.every(Number.isFinite) && m.instanceColor.array.every(Number.isFinite));
      return row;
    });
  }
  const baseline=matrices(0,true);
  assert.deepEqual(matrices(32,true),baseline);
  assert.notDeepEqual(matrices(.24,false),baseline);
  for(let t=1;t<80;t+=2.8) matrices(t,false);
  assert.equal(group.children.length,all.length);
  camera.y=300;lane.update(27,camera,false,0);
  assert.ok(all.every(m=>!m.visible));
  lane.dispose();
  assert.equal(group.children.length,0);assert.equal(disposed,all.length);
});
test('one street clock, one reflection pass and no autonomous alternate animation',()=>{
  const city=readFileSync(new URL('../src/city.js',import.meta.url),'utf8');
  const scene=readFileSync(new URL('../src/rainy-evening.js',import.meta.url),'utf8');
  assert.ok(city.indexOf('const pedestrians = rainyEvening')>=0);
  assert.ok(city.indexOf('const pedestrians = rainyEvening')<city.lastIndexOf('obj.layers.enable(1)'));
  assert.ok(city.includes('pedestrians.update(t, cameraPos, reducedMotion, spill)'));
  assert.ok(city.includes('pedestrians.dispose()'));
  assert.ok(city.includes('const sigPhase = reducedMotion ? 0 :'));
  assert.doesNotMatch(scene,/\b(?:requestAnimationFrame|setTimeout|new Audio|fetch|Math\.random|Date\.now|performance\.now)\b/);
});
