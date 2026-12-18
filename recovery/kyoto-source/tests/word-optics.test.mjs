import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { wordFlight } from '../src/word-flight.js';
import { carriedWord, fitWord, viewingRoom, visibleWord } from '../src/word-optics.js';

// Two points inferred from the archived synthetic eye poses at the street
// letter and at the original two-point centroid. Never used by production.
const publicPair=[
  new Vector3(423.928322,386.701562,-126.623669),
  new Vector3(-460.429026,257.950922,-91.418634),
];
function eye({pivot,dist,yaw,pitch}, w,h) {
  const camera=new PerspectiveCamera(44,w/h,.35,3600);
  const target=new Vector3().copy(pivot);
  camera.position.setFromSphericalCoords(dist,Math.PI/2-pitch,yaw).add(target);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return world=>{
    const p=world.clone().project(camera);
    return {x:(p.x+1)*w/2,y:(1-p.y)*h/2,z:p.z,
      depth:-world.clone().applyMatrix4(camera.matrixWorldInverse).z};
  };
}
function fixture(word='薬局', points=publicPair) {
  const chars=[...new Set([...word].filter(c=>/\p{Script=Han}/u.test(c)))];
  const prefix='🌙'+word+'と', ja=prefix+word+'。';
  const starRecords=chars.map((ch,i)=>({ki:i,ch,pos:points[i]||new Vector3(i*38,305,-32)}));
  const data={
    wordRows:[[word,'','',0,chars.map((_,i)=>i)]],
    starRecords, kanjiByChar:new Map(starRecords.map(s=>[s.ch,s.ki])),
    sentences:new Map([[10,[10,-1,ja,'']]]),
    sentByWord:new Map([[0,[{sid:10,pos:prefix.length,len:word.length}]]]),
    hideWordSet:new Set()
  };
  const route=wordFlight(0,0,data);
  return {data,route,word:carriedWord(route,data),start:prefix.length};
}
test('a closed-form radius and the old capped endpoint leave both source stars off glass',()=>{
  const pivot=publicPair[0].clone().lerp(publicPair[1],.5);
  for (const [w,h,x0,x1] of [[320,688,546.69,-162.47],[390,844,669.37,-200.59]]) {
    const old=eye({pivot,dist:1050,yaw:.24,pitch:.12},w,h);
    const p=publicPair.map(old);
    assert.ok(p[0].x>w && p[1].x<0);
    assert.ok(Math.abs(p[0].x-x0)<.1 && Math.abs(p[1].x-x1)<.1);
  }
});
test('the exact same world coordinates fit through Three.js on both phones and wide',()=>{
  const {word}=fixture();
  for(const [w,h,foot,captionTop] of [[320,688,59,423],[390,844,59,579],[430,900,64,617],[1440,900,64,688]]){
    const saved=publicPair.map(p=>p.clone());
    const pose=fitWord(publicPair,{w,h,foot});
    assert.ok(pose,'missing fit '+w);
    assert.deepEqual(publicPair,saved);
    assert.ok(pose.dist<=1050 && pose.dist>=168);
    assert.ok(pose.pivot.x>=-540 && pose.pivot.x<=540 && pose.pivot.y>=1.55 && pose.pivot.y<=520 &&
      pose.pivot.z>=-540 && pose.pivot.z<=240);
    const project=eye(pose,w,h);
    const slot=viewingRoom(w,h,foot);
    const [first,last]=publicPair.map(project);
    assert.ok(last.x-first.x>=62, 'readable word order from the actual camera '+w);
    if (w<=820) assert.ok(first.x-29>56 && last.x+29<w-48, 'the entire target must avoid both rails');
    for(const p of publicPair.map(project)) {
      assert.ok(p.x>=slot.left-.001 && p.x<=slot.right+.001);
      assert.ok(p.y>=slot.top-.001 && p.y<=slot.bottom+.001);
      assert.ok(p.z>=-1 && p.z<=1 && p.depth>=36);
    }
    const window={w,h,left:w<=820?26:72,right:w-8,top:w<=820?162:96,bottom:h-foot,
      boxes:[{x:w-20,y:h/2,hw:16,hh:190},{x:w/2,y:captionTop+66,hw:w/2,hh:70}]};
    const cut=visibleWord(word,window,project);
    assert.ok(cut);
    assert.equal(cut.marks.length,2);
    assert.equal(cut.links.length,1);
    const [a,b]=cut.marks;
    assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>100);
    assert.deepEqual([a.ki,b.ki],[0,1]);
    assert.ok(Math.abs(cut.links[0].x1-project(publicPair[0]).x)<1e-6);
    assert.ok(Math.abs(cut.links[0].x2-project(publicPair[1]).x)<1e-6);
  }
});

test('isolates the exact later occurrence, preserves UTF-16 positions and never links across kana',()=>{
  const r=fixture('日曜日');
  assert.deepEqual(r.word.slots.map(s=>s.at),[r.start,r.start+1,r.start+2]);
  assert.deepEqual(r.word.points.map(p=>p.count),[2,1]);
  assert.deepEqual(r.word.links,[[0,1]]);
  const self=fixture('人人口');
  assert.equal(self.word.links.length,1);
  assert.ok(self.word.links.every(([a,b])=>a!==b));
  const mixed=fixture('読み物');
  assert.deepEqual(mixed.word.slots.map(s=>s.ch),['読','物']);
  assert.deepEqual(mixed.word.links,[]);
  const supplementary=fixture('𠮷野');
  assert.deepEqual(supplementary.word.slots.map(s=>s.at),[supplementary.start,supplementary.start+2]);
});

test('never substitutes provenance, guessed stars, invisible points or stale positions',()=>{
  for(const damage of [
    f=>f.data.hideWordSet.add(0), f=>f.data.starRecords[0].ch='暗',
    f=>f.route.stars.reverse(),f=>f.route.stars.push(2),f=>f.route.stars.pop(),f=>f.route.sentence.focus.start--,
    f=>f.route.sentence.focus.wi=1,f=>f.data.starRecords[0].ki=1,f=>f.route.sentence.seq.reverse(),f=>f.data.wordRows[0][4]=[0],
    f=>f.route.sentence.seq.at(-1).charIndex=1,
    f=>f.data.starRecords[0].pos={x:Infinity,y:0,z:0}
  ]){
    const f=fixture();damage(f);
    assert.equal(carriedWord(f.route,f.data),null,String(damage));
  }
  const frame={w:320,h:688,foot:59};
  assert.equal(fitWord([publicPair[0],publicPair[0]],frame),null);
  assert.equal(fitWord([],{w:0,h:0}),null);
  assert.equal(fitWord([{x:1,y:1,z:NaN}],frame),null);
  assert.equal(viewingRoom(320,288,59),null);
});

test('a blocked mark removes the trace, a blocked thread cannot cross controls',()=>{
  const {word}=fixture();
  const box={w:320,h:688,top:160,left:26,right:312,bottom:420,boxes:[]};
  const project=p=>({x:p===publicPair[0]?72:236,y:290,z:.999,depth:200});
  for(const blocked of [{x:12},{x:329},{x:NaN},{y:140},{z:-1.01},{z:1.01},{depth:-20}]){
    assert.equal(visibleWord(word,box,p=>({...project(p),...blocked})),null);
  }
  assert.equal(visibleWord(word,box,()=>null),null);
  const cut=visibleWord(word,{...box,boxes:[{x:154,y:305,hw:8,hh:15}]},project);
  assert.ok(cut && cut.marks.length===2 && cut.links.length===0);
  assert.equal(visibleWord(word,{...box,boxes:[{x:72,y:270,hw:3,hh:3}]},project),null);
});
