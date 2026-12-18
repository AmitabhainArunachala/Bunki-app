import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSkyCurrent} from '../src/sky-current.js';
const src=readFileSync(new URL('../src/kyoto-engine.js',import.meta.url),'utf8');
const shader=readFileSync(new URL('../src/shaders.js',import.meta.url),'utf8');
test('sky decor is single-instance scene geometry, never a pick target or second animation loop',()=>{
  assert.match(src,/import\s*\{\s*createSkyCurrent\s*\}\s*from\s*['"]\.\/sky-current\.js['"]/);
  assert.equal(src.split('createSkyCurrent(').length-1,1);
  const start=src.indexOf('skyCurrent = createSkyCurrent(realmRecords)');
  assert.ok(start>src.indexOf('const scene = new THREE.Scene()')&&start<src.indexOf('function animate(now)'));
  assert.match(src,/scene\.add\(skyCurrent\.root\)/);
  assert.ok(src.indexOf('skyCurrent.dispose()')<src.indexOf('renderer.dispose()') && src.includes('skyCurrent.dispose()'));
  assert.ok(src.includes('skyCurrent = null'));
  assert.doesNotMatch(src,/pickTargetAt\([^\n]*skyCurrent/);
});
test('the real frame path supplies the camera and language-neutral appearance, attenuates during focus, sleeps away from the sky',()=>{
  const frames=src.slice(src.indexOf('function animate(now)'));
  const update=frames.match(/skyCurrent\.update\((\{[^}]*\})\)/);
  assert.ok(update && frames.indexOf(update[0])>frames.indexOf('const isGal ='));
  const read=new Function('t','skyReveal','appState','isGal','reduced','wrap','params','return ('+update[1]+')');
  const current=createSkyCurrent(Array.from({length:8},(_,i)=>({center:[i*50,180+Math.cos(i)*20,-35]})));
  for(const [look,light] of [['sumi',false],['yoru',false],['hokusai',true],['iwa',true]]){
    const input=(sky=1,z=0,f=0,g=true,r=false,lens='all')=>read(7,sky,{zoneBlend:z,focusBlend:f},g,r,{dataset:{look}},{lens});
    const f=input();assert.equal(f.time,7);assert.equal(f.light,light);
    current.update(f);assert.equal(current.root.visible,true);
    for(const off of [input(0),input(1,1),input(1,0,1),input(1,0,0,false),input(1,0,0,true,false,'sound')]){
      current.update(off);assert.equal(current.root.visible,false);
    }
    assert.equal(input(1,0,0,true,true).reduced,true);
  }
  current.dispose();
});
test('horizon is finite below the roofs, atmospheric clock honors reduced motion',()=>{
  assert.doesNotMatch(shader,/horBand\s*=\s*exp\(-pow\(/);
  assert.match(shader,/horBand\s*=\s*exp\(\s*-\s*(\w+)\s*\*\s*\1\s*\)/);
  assert.match(src,/skyMat\.uniforms\.uTime\.value = reduced \? 0 : t/);
  assert.match(src,/nebulaMat\.uniforms\.uTime\.value = reduced \? 0 : t/);
  assert.match(src,/pMat\.uniforms\.uTime\.value = reduced \? 0 : t/);
});
