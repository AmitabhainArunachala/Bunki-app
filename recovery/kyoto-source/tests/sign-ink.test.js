import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {drawSignInk, hitSignInk} from '../src/sign-ink.js';
function fixture(text='薬局',flipY=true) {
  const calls=[];
  const canvas={width:512,height:256};
  const ctx={canvas,font:'500 80px Mincho',fillStyle:'#ffeecc',textAlign:'center',textBaseline:'middle',
    fillText:(...args)=>calls.push(args),measureText:s=>({width:[...s].length*80})};
  drawSignInk(ctx,text,256,128);
  const texture=new T.CanvasTexture(canvas);texture.flipY=flipY;
  const obj=new T.Mesh(new T.PlaneGeometry(4,1.5),new T.MeshBasicMaterial({map:texture}));
  obj.rotation.y=.55;obj.rotation.z=.18;obj.position.set(1,1,-9);
  obj.scale.set(1.2,.86,1);obj.updateMatrixWorld();
  const kanji=new Map([['薬',0],['局',3],['𠮷',42]]);
  const at=(x,y)=>{
    const uv=new T.Vector2(x/512,flipY?1-y/256:y/256);
    const point=obj.localToWorld(new T.Vector3((uv.x-.5)*4,(uv.y-.5)*1.5,0));
    return {object:obj,point,uv,face:{a:0,b:2,c:1,materialIndex:0}};
  };
  return {ctx,obj,at,texture,calls,kanji,sign:{text}};
}
test('paint exactly once, resolve the actual second occurrence on a rotated panel',()=>{
  for(const flip of [true,false])for(const text of ['薬局','𠮷局','薬薬']){
    const {ctx,at,calls,kanji,sign}=fixture(text,flip);
    assert.deepEqual(calls,[[text,256,128]]);
    for(const [x,y,i,iu,iv] of [[236,118,0,.25,-.125],[286,143,1,-.125,.1875]]){
      const ray=at(x,y),before=ray.uv.clone(),p=hitSignInk(ray,sign,kanji);
      assert.equal(p.char,[...text][i]);assert.equal(p.ki,kanji.get(p.char));
      assert.equal(p.index,i);assert.equal(p.font,ctx.font);assert.equal(p.color,ctx.fillStyle);
      assert.ok(Math.abs(p.ink.x-iu)<1e-7&&Math.abs(p.ink.y-iv)<1e-7);
      assert.ok(ray.uv.equals(before));
      const underHand=p.center.clone().addScaledVector(p.across,p.ink.x).addScaledVector(p.down,p.ink.y);
      assert.ok(underHand.distanceTo(ray.point)<1e-6);
      assert.ok(p.center.distanceTo(at(216+i*80,128).point)<1e-6);
      assert.ok(p.across.dot(at(236,118).point.clone().sub(at(215,118).point))>0);
      assert.ok(p.down.dot(at(236,146).point.clone().sub(at(236,118).point))>0);
    }
  }
});
test('decline dark signs, unknown characters, metadata errors, missing geometry and margins',()=>{
  const {at,sign,kanji,obj}=fixture();
  for(const r of [null,{},at(18,20),at(311,30),{...at(222,132),uv:null},{...at(222,132),face:null}])
    assert.equal(hitSignInk(r,sign,kanji),null);
  assert.equal(hitSignInk(at(215,128),{text:'銀行'},kanji),null);
  assert.equal(hitSignInk(at(215,128),sign,new Map),null);
  obj.geometry.getAttribute('uv').array.fill(0);
  assert.equal(hitSignInk(at(215,128),sign,kanji),null);
});
test('vertical marks retain sequence, each face uses its own raster, and no invisible alternate target',()=>{
  const {ctx,at,kanji,sign,texture}=fixture('');
  drawSignInk(ctx,'薬',251,61);drawSignInk(ctx,'局',251,180);
  const p=hitSignInk(at(251,180),{text:'薬局'},kanji);
  assert.equal(p.ki,3);assert.equal(p.index,1);
  assert.equal(hitSignInk(at(251,120),{text:'薬局'},kanji),null);
  texture.image={width:512,height:256};
  assert.equal(hitSignInk(at(251,180),{text:'薬局'},kanji),null);
});
test('actual foreground calls are instrumented without redrawing shadows, furigana or credits',()=>{
 const src=readFileSync(new URL('../src/city.js',import.meta.url),'utf8');
 assert.match(src,/import\s*\{\s*drawSignInk\s*\}\s*from\s*'.\/sign-ink\.js'/);
 assert.ok((src.match(/drawSignInk\(ctx,/g)||[]).length>=12);
 assert.doesNotMatch(src,/drawSignInk\(ctx,\s*sub/);
 assert.match(src,/ctx\.fillText\(ch, W \* 0\.5 \+ 2, cy \+ 3\)/);
});
