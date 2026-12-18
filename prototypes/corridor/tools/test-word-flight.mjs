// Follow one real printed position, even when the tap reverses halfway.
// Exercise the renderer functions rather than a duplicate of the projection.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { peerReadingMark } from '../sky/star7/word-inlay.mjs';

const world = readFileSync(new URL('../sky/star7/sky-world.js', import.meta.url), 'utf8');
const start = world.indexOf('function sharedFlight(');
const end = world.indexOf('/* the open word leaves:', start);
assert.ok(start > 0 && end > start);
const S = { W:390, H:844, foot:60 };
const words = ['木曜日','木','木々','木木','木曜','駅'];
const W = { D:{
  words:words.map((text,i)=>[text,'','',1,i===5 ? [1] : [0]]),
  kanji:[['木'],['駅']],
} };
const star = { hid:new Set(), words:[[0,1,2,3,4],[5]] };
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const smooth = (a,b,t)=>{ const v=clamp((t-a)/(b-a),0,1); return v*v*(3-2*v); };
const lerp = (a,b,t)=>a+(b-a)*t;
const ease5 = t=>{ const p=clamp(t,0,1); return p*p*p*(p*(6*p-15)+10); };
const { sharedFlight,wordFlightPose,flightTime } = Function(
  'W','S','star','writtenForm7','clamp','smooth','lerp','ease5',
  '"use strict";\n'+world.slice(start,end)+'\nreturn {sharedFlight,wordFlightPose,flightTime};'
)(W,S,star,i=>words[i],clamp,smooth,lerp,ease5);

function view(wi, nar=true) {
  const text = words[wi];
  const G = text.length===1 ? 96 : 78, pitch = G*1.03;
  const glyphs = [...text].map((ch,i)=>({ ch, k:ch==='木'?0:-1,
    x:182+(i-(text.length-1)/2)*pitch }));
  return { wi, letter:0, a:1, lay:{ ...S, text, nar, glyphs, wy:208, pitch, G } };
}
const print = { x:169,y:392,pitch:32,at:0,text:'木',origin:0 };

test('one shared relief travels forwards and backwards on the same path',()=>{
  for (const narrow of [true,false]) {
    const before = view(0,narrow), next = view(1,narrow);
    const forward = sharedFlight(before,next,print,false);
    assert.equal(forward.k,0);
    next.bridge = next.arrival = forward;
    next.a = .43;
    const reverse = sharedFlight(next,before,null,true);
    assert.equal(reverse.back,true);
    for (const t of [0,.125,.25,.43,.5,.75,1]) {
      const f = wordFlightPose(forward,t,true,0), b = wordFlightPose(reverse,1-t,true,0);
      assert.ok(f.active && b.active && f.a===1 && b.a===1);
      for (const key of ['x','y','size','bow']) assert.ok(Math.abs(f[key]-b[key])<1e-8);
      assert.equal(wordFlightPose(forward,t,false,0),null);
      assert.equal(wordFlightPose(reverse,1-t,false,0),null);
    }
    const out = wordFlightPose(forward,0,true,0);
    assert.equal(out.x,before.lay.glyphs[0].x);
    assert.equal(wordFlightPose(forward,1,true,0).size,next.lay.G);
    next.bridge = reverse;
    assert.equal(sharedFlight(next,before,null,true),null);
    next.a = 1; // settled after a visit farther down the branch
    assert.ok(sharedFlight(next,before,null,true));
    assert.equal(sharedFlight(next,view(4,narrow),null,true),null);
    next.arrival = {...forward,foot:61};
    assert.equal(sharedFlight(next,before,null,true),null);
  }
});

test('no invented start for a stale visit, spelling, hidden word or duplicate',()=>{
  for (const patch of [{origin:1},{text:'本'},{at:1},{pitch:0},{x:NaN},{y:784}])
    assert.equal(sharedFlight(view(0),view(1),{...print,...patch},false),null);
  assert.equal(sharedFlight(view(0),view(3),{...print,text:'木木'},false),null);
  assert.equal(sharedFlight(view(3),view(1),{...print,origin:3},false),null);
  assert.equal(sharedFlight(view(0),view(5),{...print,text:'駅'},false),null);
  assert.equal(sharedFlight(view(0),view(1,false),print,false),null);
  const last = view(1);
  last.lay.H--;
  assert.equal(sharedFlight(view(0),last,print,false),null);
  star.hid.add(1);
  try { assert.equal(sharedFlight(view(0),view(1),print,false),null); }
  finally { star.hid.clear(); }
});

test('the clock follows elapsed time even with a very slow frame or interrupted reversal',()=>{
  const tick = { a:0,t0:320,T:.52,began:0 };
  assert.equal(flightTime(tick,580),.5);
  assert.equal(flightTime(tick,852),1);
  tick.a = tick.began = .625;
  assert.equal(flightTime(tick,314),.625);
  assert.equal(flightTime(tick,385),.75);
  assert.equal(flightTime(tick,NaN),.625);
});

test('neighbours clear the continuous letter through opposite-end changes',()=>{
  for (const [w,h] of [[320,568],[390,844],[569,560],[1040,720]]) {
    const narrow = w<900, cx = narrow ? (w-24)/2 : w/2;
    const letter = (n,i)=>{
      const size = clamp(Math.floor((w-(narrow?148:538))/(1.03*n)),28,narrow?103:154);
      return {x:cx+(i-(n-1)/2)*size*1.03,y:narrow?152+size*.62:h*.36,
        size,pitch:size*1.03,i};
    };
    for (let n=1;n<=6;n++) for (let i=0;i<n;i++)
      for (let m=1;m<=6;m++) for (let j=0;j<m;j++) {
        const a = { first:letter(n,i),last:letter(m,j),back:false,
          print:{x:(narrow?cx:w*.25)+(j-(m-1)/2)*30,y:h*(narrow ? .61 : .44),pitch:30} };
        for (let tick=0;tick<=100;tick+=2) {
          const t = tick/100, hero = wordFlightPose(a,t,true,j);
          for (const arriving of [true,false]) {
            let lastX = -Infinity;
            for (let k=0;k<(arriving?m:n);k++) {
              const p = wordFlightPose(a,t,arriving,k);
              if (!p || p.active || p.a<.04) continue;
              const clearance = Math.max(Math.abs(p.x-hero.x),Math.abs(p.y-hero.y));
              if (p.x<=lastX || clearance < .487*(p.size+hero.size))
                assert.fail(JSON.stringify({w,h,n,i,m,j,t,k,p,hero}));
              lastX = p.x;
            }
          }
        }
      }
  }
});

test('sound gets emphasis only where the reading can be aligned in full',()=>{
  const split = {kind:'split',whole:'もくようび',
    per:[{i:0,text:'もく'},{i:1,text:'よう'},{i:2,text:'び'}]};
  const mark = (s,parts,voice)=>peerReadingMark(s,voice.whole,parts,voice);
  assert.deepEqual(mark('木曜日',[0],split),['','もく','ようび']);
  assert.deepEqual(mark('木曜日',[2],split),['もくよう','び','']);
  assert.deepEqual(mark('木',[0],{kind:'whole',whole:'き'}),['','き','']);
  assert.deepEqual(mark('待つ',[0],{kind:'split',whole:'まつ',per:[{i:0,text:'ま'}]}),['','ま','つ']);
  for (const input of [
    ['木曜日',[1],{...split,kind:'whole'}],['木曜日',[0],{...split,whole:'もくようひ'}],
    ['木曜日',[1],{...split,per:split.per.slice(1)}],['木曜木',[0],split],['木曜日',[1,2],split],
    ['待つ',[1],{kind:'split',whole:'まつ',per:[{i:0,text:'ま'}]}],
  ]) assert.equal(mark(...input),null);
});
