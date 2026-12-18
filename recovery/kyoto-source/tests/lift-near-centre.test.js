// Proposed location tests/lift-near-centre.test.js. No runner or browser substitute.
// Pose arithmetic at a busy frame cadence, including the earlier observation that missed.
// The acrylic sign here is synthetic. No product snapshot or plan is loaded as evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {captureInk,liftFrame,liftView} from '../src/lift-frame.js';
import {createLiftPlayer,makeInkPlane} from '../src/lift-player.js';

const d=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
const along=(a,p,b)=>((p.x-a.x)*(b.x-a.x)+(p.y-a.y)*(b.y-a.y))/(d(a,b)**2);
function build(width,height,ink) {
  const camera=new T.PerspectiveCamera(44,width/height,.35,3600);
  camera.updateMatrixWorld();
  const sign={ki:3,char:'港',index:1,color:'#fff',font:'500 80px serif',ink,
    center:new T.Vector3(1.6,2.1,-18),across:new T.Vector3(.56,.05,.3),down:new T.Vector3(.09,-.75,.04)};
  const capture=captureInk(sign,camera,width,height);
  assert.ok(capture);
  const plane=makeInkPlane(capture,{createElement:()=>({getContext:()=>({
    clearRect(){},save(){},fillText(){},restore(){}
  })})});
  const start={pivot:new T.Vector3(0,2,-14),dist:36,yaw:0,pitch:-.02};
  const end={pivot:new T.Vector3(423,281,-88),dist:134,yaw:.02,pitch:.012};
  const packets=[],arrivals=[];
  const project=(x=0,y=0)=>{
    const p=new T.Vector3(x,-y,0).applyMatrix4(plane.mesh.matrixWorld).project(camera);
    return {x:(p.x+1)*width*.5,y:(1-p.y)*height*.5};
  };
  const player=createLiftPlayer({
    paint(packet) {
      const frame=liftFrame(capture,{...packet,width,height,fov:camera.fov});
      const v=liftView(start,end,packet.progress);
      assert.ok(frame && v && frame.a*frame.d-frame.b*frame.c>0);
      const offset=new T.Vector3(0,0,v.dist).applyEuler(new T.Euler(v.pitch,v.yaw,0,'YXZ'));
      camera.position.copy(v.pivot).add(offset);camera.lookAt(v.pivot);camera.updateMatrixWorld();
      plane.place(frame,camera,width,height);plane.mesh.updateMatrixWorld(true);
      packets.push({packet,centre:project(),ink:project(ink.x,ink.y),depth:frame.depth});
    },
    arrive:value=>arrivals.push(value)
  });
  return {player,packets,arrivals,last:()=>packets.at(-1),dispose(){player.destroy();plane.dispose()}};
}

// RAF timestamps are inputs to the animation. The observation times alone decide
// the deadline. In particular 88.0 ms of RAF time was actually observed at 100.8 ms.
const busy=[[38,41.3],[54.6,58.6],[71.3,75.9],[88,100.8],[104.6,109.6],[121.3,124.8],[138,142.2],[154.6,157.8]];
const uneven=[[31,39],[48,58],[68,86],[97,108],[116,122],[134,140],[154,161]];
test('one held ink point and the actual mesh enter the centre disk on time on uneven frames',()=>{
  for(const [w,h] of [[320,688],[390,844],[430,932]])for(const ink of [{x:.00333,y:.21},{x:-.20,y:-.12}])
  for(const from of [.895,.922,.975])for(const schedule of [busy,uneven]) {
    const ride=build(w,h,ink), {player:p,last,arrivals}=ride;
    const target={x:w/2,y:h/2}, point={x:w*.70,y:h*.116};
    const stamp=1000;
    try {
      p.drag(from,point,stamp-70);
      const held=last().centre, length=d(held,target);
      assert.ok(length>220 && d(last().ink,point)<.0001);
      p.release(stamp);
      assert.ok(d(last().centre,held)<.0001 && d(last().ink,point)<.0001);
      let t90=null, previous=length;
      for(const [tick,observed] of schedule) {
        p.tick(stamp+tick);
        const {centre,packet}=last();
        const remaining=d(centre,target);
        assert.ok(Number.isFinite(remaining) && remaining<=previous+.01);
        assert.ok(remaining>0 || tick>100,'letter cannot teleport to destination');
        if(remaining>length*.1 || along(held,centre,target)<.9)t90=null;
        else t90??=observed;
        previous=remaining;
        const r=tick/155;
        assert.ok(Math.abs(packet.progress-(from+(1-from)*r**3*(r*(r*6-15)+10)))<1e-8,'camera timing');
        assert.ok(p.active);assert.deepEqual(arrivals,[]);
      }
      assert.ok(t90!==null && t90<=100,'sustained t90='+t90+' ms on '+w+' at '+from);
      p.tick(stamp+155);p.tick(stamp+700);
      assert.ok(d(last().centre,target)<.001);assert.deepEqual(arrivals,[1]);
    } finally {ride.dispose()}
  }
});

test('reverse, regrip and early rollback remain continuous and never open a second page',()=>{
  const a=build(320,688,{x:.18,y:.15});
  const {player:p,last,arrivals}=a;
  const pin={x:197,y:92};
  try {
    p.drag(.93,pin,90);p.release(100);p.tick(146);
    const at=last();p.to(0,146);
    assert.ok(d(last().centre,at.centre)<.0001);assert.deepEqual(last().packet.handover,at.packet.handover);
    p.tick(200);assert.ok(p.progress<at.packet.progress);assert.deepEqual(arrivals,[]);
    const second={x:156,y:181};
    p.drag(.52,second,202);assert.ok(d(last().ink,second)<.0001);
    p.drag(.32,pin,223);p.release(240);p.tick(255);
    assert.deepEqual(arrivals,[]);
    p.tick(850);assert.deepEqual(arrivals,[0]);
    p.drag(.93,pin,900);p.release(910,true);
    assert.deepEqual(arrivals,[0,1]);assert.ok(!p.active);
    p.to(0,920,true);assert.deepEqual(arrivals,[0,1,0]);
  } finally {a.dispose()}
});

test('the whole forward curve remains bounded and gradual on both sides of the change',()=>{
  const pin={x:211,y:130};
  for(const from of [.50,.64,.69,.70,.701,.73,.79,.81,.89,.90,.97,1]){
    let mix=-1;
    const packets=[];
    const player=createLiftPlayer({paint:p=>packets.push(p)});
    player.drag(from,pin,1);player.release(100);
    const duration=Math.max(155,560*(1-from));
    for(let dt=0;dt<duration;dt++){
      player.tick(100+dt);
      const next=packets.at(-1).handover.mix;
      assert.ok(next>=mix && next<=1 && (dt===0?next===0:next-mix<.02));
      if(from<=.7)assert.ok(Math.abs(next-Math.min(1,dt/duration/.58))<1e-8);
      mix=next;
    }
    player.destroy();
  }
});
