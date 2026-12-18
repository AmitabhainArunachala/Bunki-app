import test from 'node:test';
import assert from 'node:assert/strict';
import {carryPose, stepCarry, nearestInk, handoff, clipRoute} from '../src/carry.js';

const fixture={width:390,height:844, fov:44, origin:{x:72,y:277,depth:14,size:34}, destination:{x:305,y:210,depth:345,size:72}, pointer:{x:84,y:270}, ink:{x:.4,y:-.2},duration:900};
test('same ink survives slow, fast and reversed sweeps, phone to desktop',()=>{
  const saved=structuredClone(fixture);
  for (const treatment of ['still','lantern','ribbon']) for(const width of [320,390,1728]) for(const dpr of [1,2,3]){
    const opts={...fixture,treatment,width,dpr};
    for(let i=0;i<=100;i++){
      const f=i/100;
      const p=carryPose({...opts,progress:f});
      const r=carryPose({...opts,progress:1-(1-f)});
      assert.ok(p.depth>=13.999 && p.depth<=345.001);
      assert.ok(p.size>=28 && p.size<=90);
      assert.ok(Math.abs(p.x+p.size*opts.ink.x-opts.pointer.x)<.001);
      assert.ok(Math.abs(p.y+p.size*opts.ink.y-opts.pointer.y)<.001);
      for(const k of ['x','y','depth','size','viewX','viewY','worldSize'])assert.ok(Number.isFinite(p[k]) && Math.abs(p[k]-r[k])<1e-6,k);
      const px=opts.height*.5/Math.tan(opts.fov*Math.PI/360)/p.depth;
      assert.ok(Math.abs(opts.width*.5+p.viewX*px-p.x)<.0001);
      assert.ok(Math.abs(opts.height*.5-p.viewY*px-p.y)<.0001);
      assert.ok(Math.abs(p.worldSize*px-p.size)<.0001);
    }
    for (const end of [0,1]) {
      const q=carryPose({...opts,pointer:null,progress:end});
      const expected=end?opts.destination:opts.origin;
      for(const k of ['x','y','size','depth'])assert.ok(Math.abs(q[k]-expected[k])<1e-6,k);
    }
  }
  assert.deepEqual(fixture,saved);
});
test('each unheld course is genuinely different, all return exactly, no forced tour',()=>{
  const at=(treatment,progress)=>carryPose({...fixture,treatment,progress,pointer:null});
  const a=['still','lantern','ribbon'].map(x=>at(x,.44));
  for(const [i,j] of [[0,1],[1,2],[0,2]])assert.ok(Math.hypot(a[i].x-a[j].x,a[i].y-a[j].y)>12);
  for(const [p,x] of [[.19,72],[.91,305]])assert.equal(carryPose({...fixture,progress:p,reduced:true,pointer:null}).x,x);
  for(const k of ['height','width','fov'])assert.equal(carryPose({...fixture,progress:.5,[k]:0}),null);
  assert.equal(carryPose({...fixture,progress:NaN}),null);
});
test('irregular input, frame rate and finger release',()=>{
  for(const times of [[.016,.033,.007,.03,.014],[.05,.05],Array(10).fill(.01)]){
    let x=0; for(const dt of times)x=stepCarry(x,1,dt);
    assert.ok(x>.9&&x<=1);
    assert.ok(Math.abs(x-stepCarry(0,1,.1))<.0001);
    assert.ok(stepCarry(x,0,.024)<x);
    assert.equal(stepCarry(x,.37,0,true),.37);
    assert.equal(stepCarry(x,0,-1),x);
  }
});
test('retain grapheme and ink coordinates; never split surrogate or get the wrong branch',()=>{
  const a=[{char:'𠮷',x:14,y:45,width:34,height:28,ki:0},{char:'野',x:49,y:45,width:32,height:28,ki:10}];
  const hit=nearestInk(a,39.5,52);
  assert.equal(hit.char,'𠮷');assert.equal(hit.ki,0);assert.equal(hit.index,0);
  assert.ok(Math.abs(hit.ink.x-.25)<.00001&&Math.abs(hit.ink.y+.25)<.00001);
  assert.equal(nearestInk(a,60,58).char,'野');
  assert.equal(nearestInk(a,38,100),null);
  assert.equal(nearestInk([],1,1),null);
  assert.equal(nearestInk([{...a[0],width:0}],14,45),null);
});
test('continuous, monotone release after either reversal',()=>{
  for(const to of [0,1]) for(const from of [.01,.25,.77,.99]){
    assert.equal(handoff(from,to,0),from); assert.equal(handoff(from,to,1),to);
    let x=from;
    for(let i=0;i<100;i++){
      let y=handoff(from,to,(i+1)/100);
      assert.ok(to?y>=x:y<=x); assert.ok(Math.abs(y-x)<.025); x=y;
    }
  }
  assert.equal(clipRoute(1,.8),1); assert.equal(clipRoute(.22,-.5),0);
  assert.equal(clipRoute(.25,.25),.5);
});
