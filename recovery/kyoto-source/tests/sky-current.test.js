import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSkyCurrent, sampleCurrent } from '../src/sky-current.js';
const bodies=[[-395,245,-38],[-245,365,-128],[-52,418,-72],[175,398,-26],[388,318,-112],[296,205,-48],[24,238,-158],[-252,192,-86]];
const realms=bodies.map((p,i)=>({center:new THREE.Vector3(...p),color:new THREE.Color(['#eda252','#6497ca','#f05645','#71c8c6'][i%4])}));
test('a single open sweep can be followed in either direction and always passes its real landmarks',()=>{
 const initial=JSON.stringify(realms);
 for(let i=0;i<realms.length;i++){
   const a=sampleCurrent(realms,i/7);
   assert.ok(a.distanceTo(realms[i].center)<.0001);
 }
 let prev=realms[0].center;
 for(let k=0;k<=900;k++){
   const p=sampleCurrent(realms,k/900);
   assert.ok(p.isVector3);
   assert.ok(p.distanceTo(prev)<5);
   prev=p;
 }
 assert.equal(JSON.stringify(realms),initial);
});
test('layered long-exposure strokes remain at different depths and cost at most two draws',()=>{
 const first=createSkyCurrent(realms), second=createSkyCurrent(realms);
 assert.ok(first.root.isGroup); assert.notEqual(first.root,second.root);
 assert.equal(first.root.visible,false);
 const inspect=one=>{const out=[];one.root.traverse(o=>{if(o.geometry)out.push(o)});return out;};
 const a=inspect(first), b=inspect(second);
 assert.ok(a.length>0 && a.length<=2 && a.some(o=>o.isMesh));
 let verts=0,bytes=0;
 for(const [i,o] of a.entries()){
   assert.ok(o.material.isShaderMaterial && o.material.transparent && !o.material.depthWrite);
   assert.match(o.material.vertexShader,/projectionMatrix/);
   assert.match(o.material.fragmentShader,/smoothstep/);
   const attrs=o.geometry.attributes;
   const pos=attrs.position;
   assert.ok(pos.itemSize===3&&pos.count>150);
   assert.ok(Object.values(attrs).every(t=>t.count===pos.count));
   assert.ok(!o.geometry.index || o.geometry.index.array.every(n=>n<pos.count));
   for(const [k,v] of Object.entries(attrs)){
      assert.ok(v.array.every(Number.isFinite));
      assert.deepEqual(v.array,b[i].geometry.attributes[k].array);
      bytes+=v.array.byteLength;
   }
   o.geometry.computeBoundingBox();
   const size=o.geometry.boundingBox.getSize(new THREE.Vector3());
   assert.ok(size.x>720&&size.y>190&&size.z>80);
   verts+=pos.count;
 }
 assert.ok(verts<15000&&bytes<950000);
 first.update({time:9,sky:1,zone:0,focus:0,galaxy:true,reduced:false,light:false});
 assert.equal(first.root.visible,true);
 const snap=()=>a.map(m=>JSON.stringify(m.material.uniforms));
 const dark=snap();
 first.update({time:10,sky:1,zone:0,focus:0,galaxy:true,reduced:false,light:false});
 assert.notDeepEqual(snap(),dark);
 first.update({time:10,sky:1,zone:0,focus:0,galaxy:true,reduced:true,light:true});
 const quiet=snap();
 first.update({time:42,sky:1,zone:0,focus:0,galaxy:true,reduced:true,light:true});
 assert.deepEqual(snap(),quiet);
 for(const off of [{sky:0},{zone:1},{focus:1},{galaxy:false}]){
   first.update({time:20,sky:1,zone:0,focus:0,galaxy:true,reduced:false,light:false,...off});
   assert.equal(first.root.visible,false);
 }
 let clean=0;
 for(const o of a)for(const item of [o.geometry,o.material])item.addEventListener('dispose',()=>clean++);
 first.dispose(); first.dispose(); second.dispose(); assert.equal(clean,2*a.length);
});
