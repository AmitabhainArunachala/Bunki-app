import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {drawSignInk} from '../src/sign-ink.js';
import {createLiftPicker} from '../src/lift-picker.js';
const rect=()=>({left:37,top:51,width:390,height:844});
function setup() {
 const camera=new T.PerspectiveCamera(44,390/844,.35,3600);
 camera.updateMatrixWorld();
 const targets=[],signs=[],kanjiByChar=new Map([['薬',0],['局',1]]),stars=[{ch:'薬',pos:new T.Vector3(-30,256,50)},{ch:'局',pos:new T.Vector3(130,350,-47)}];
 function put(x,z,sign=false) {
  const mesh=new T.Mesh(new T.PlaneGeometry(1.3,2.4),new T.MeshBasicMaterial({color:0xf7a968}));
  mesh.position.set(x,0,z);mesh.updateMatrixWorld();targets.push(mesh);
  if(sign){
    const canvas={width:120,height:260},ctx={canvas,textAlign:'center',textBaseline:'middle',font:'500 86px Mincho',fillStyle:'#ffffee',fillText(){},measureText:()=>({width:86})};
    drawSignInk(ctx,'薬',60,60);drawSignInk(ctx,'局',60,200);
    mesh.material.map=new T.CanvasTexture(canvas);
    const sg={mesh,pos:mesh.position.clone(),text:'薬局',archetype:'kanban',radius:1.25};
    mesh.userData.signTarget=sg;signs.push(sg);
  }
  return mesh;
 }
 const mesh=put(0,-12,true);
 const xy=localY=>{
   const p=mesh.localToWorld(new T.Vector3(0,localY,0)).project(camera);return [37+(1+p.x)*195,51+(1-p.y)*422];
 };
 return {camera,targets,stars,signs,put,mesh,xy,picker:createLiftPicker({camera,targets,signs,stars,kanjiByChar,rect})};
}
test('visible geometry selects only its own real kanji and star',()=>{
 const {xy,picker,stars}=setup();
 const hit=picker.pick(...xy(.62));
 assert.equal(hit.ink.ki,0);assert.equal(hit.ink.char,'薬');assert.ok(hit.target.equals(stars[0].pos));
 assert.equal(picker.pick(...xy(-.62)).ink.char,'局');
 assert.equal(picker.pick(...xy(0)),null);
 assert.equal(picker.pick(-1,2),null);assert.equal(picker.pick(NaN,34),null);
 assert.ok(['薬','局'].includes(picker.choose().ink.char));
 assert.equal(picker.choose('局').ink.char,'局');
 assert.equal(picker.choose('米'),null);
 stars[0].ch='雪';
 assert.equal(picker.pick(...xy(.62)),null);
});
test('occlusion, movement and missing geometry cannot leave a stale alternative',()=>{
 const {xy,picker,mesh,put,signs}=setup();
 const barrier=put(0,-6);
 assert.equal(picker.pick(...xy(.62)),null);assert.equal(picker.choose(),null);
 barrier.position.x+=14;barrier.updateMatrixWorld();
 assert.equal(picker.choose('薬').ink.char,'薬');
 mesh.position.x=-30;mesh.updateMatrixWorld();signs[0].pos.copy(mesh.position);
 assert.equal(picker.choose(),null);
});
test('offscreen or invisible, no more than twelve closest-first alternatives for the button',()=>{
 const {camera,mesh,targets,signs,picker,xy}=setup();
 mesh.visible=false;assert.equal(picker.choose(),null);assert.equal(picker.pick(...xy(.62)),null);
 mesh.visible=true;
 let n=0;mesh.raycast=()=>n++;
 while(signs.length<100)signs.push(signs[0]);
 assert.equal(picker.choose(),null);assert.ok(n<=12);
 camera.rotation.y=Math.PI;camera.updateMatrixWorld();n=0;assert.equal(picker.choose(),null);assert.equal(n,0);
});
