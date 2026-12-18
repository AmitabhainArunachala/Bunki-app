import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const shader = source('../sky/star6/sky.js');
const world = source('../sky/star7/sky-world.js');
function clip(code, left, right) {
  const a = code.indexOf(left), b = code.indexOf(right, a + 1);
  assert.ok(a >= 0 && b > a, left);
  return code.slice(a,b);
}
const clamp = (n, a, b) => Math.max(a,Math.min(n,b));
const smooth = (a,b,n) => { const t=clamp((n-a)/(b-a),0,1);return t*t*(3-2*t); };
const travel = runInNewContext('(' + clip(shader,'function skyTravel(', 'function drawSky(') + ')', {clamp,smooth});

test('A star, a kanji and a word have three distinct skies, reversible under interruption',()=>{
  const route = (sel,w,stereo=1)=> {
    const state=Object.freeze({selS:Object.freeze({x:sel}),wvK:w});
    return Array.from(travel(state,stereo));
  };
  assert.deepEqual(route(0,0),[0,0]);
  assert.deepEqual(route(1,0),[1,0]);
  assert.deepEqual(route(1,1),[1,1]);
  assert.deepEqual(route(0,1),[1,1]);
  assert.deepEqual(route(1,1,0),[0,0]);
  assert.deepEqual(Array.from(travel(undefined,1)),[0,0]);
  const path = t=>route(Math.min(1,t),Math.max(0,t-1));
  const up=Array.from({length:201},(_,i)=>path(i/100));
  for(let j=200; j>0; --j) {
    assert.deepEqual(path(j/100),up[j]);
    const [lift,full]=up[j], [prev,old]=up[j-1];
    assert.ok(lift>=prev && full>=old && lift>=full && lift<=1);
    assert.ok(lift-prev<.0151 && full-old<.0151);
  }
  const draws = clip(shader,'function drawSky(', 'function frame(');
  assert.ok(draws.indexOf('gl.uniform2f(u.uVoyage') > draws.indexOf('if (!mode)'));
  assert.match(draws,/v.eye\[1\]\+1060\*lift\+550\*whole/);
  // Only the town and the cloud decks gain height relative to the sky.
  const ray = clip(draws, 'gl.uniform3fv(u.uEye,', 'gl.uniform3fv(u.uC0,');
  for (const [lift, whole] of [...up, ...up.slice().reverse()]) {
    const eye=Object.freeze([-1210, 540, 915]), observed={};
    const send=(k,v)=>{observed[k]=v;};
    runInNewContext(ray,{gl:{uniform3fv:send,uniform1f:send},
      u:{uEye:'sky',uStreetY:'street'}, v:{eye},lift,whole});
    assert.equal(observed.sky,eye);
    assert.equal(observed.street,eye[1]+1060*lift+550*whole);
  }
  assert.match(shader,/uEye\.y-uBanks\.x/);
  assert.match(shader,/WATER_Y-uStreetY/);
  assert.match(shader,/if \(farSky >= 1\. \|\| rising>=1\.\) \{ o=vec4\(0\.\); return; \}/);
});

test('Surface and cloud rays use the near intersection, with continuous altitude and no far-side lights',()=>{
  const hit=clip(shader,'float inbound(', 'vec3 nightSide(')
    .replace('float inbound(float b, float v)','function inbound(b,v)');
  const inbound=runInNewContext('('+hit+')',{max:Math.max,sqrt:Math.sqrt});
  const sky=clip(shader,'vec3 nightSide(', '/* The old capital');
  assert.match(sky,/eye \+ ray\*inbound\(b,slope\*slope\)/);
  assert.match(sky,/eye \+ ray\*inbound\(b,slope\*slope-height\)/);
  for(const slope of [.07,.13,.18,.23,.31]) {
    for(let i=0;i<=256;i++) {
      const v=slope*slope;
      const b=slope+(Math.sqrt(1+v)-slope)*i/256;
      const range=inbound(b,v);
      assert.ok(Number.isFinite(range) && range>0 && range<=b+1e-12);
      assert.ok(Math.abs(range*range-2*b*range+v)<1e-10);
      const rayX=Math.sqrt(Math.max(0,1-b*b/(1+v)));
      for(const height of [v*.118,v*.44]) {
        const weather=inbound(b,v-height);
        assert.ok(weather>0 && weather<range);
        assert.ok(Math.abs(weather*weather-2*b*weather+v-height)<1e-10);
        if(i<256) assert.ok(weather*rayX<range*rayX);
      }
    }
  }
});

test('An arbitrarily bright sunrise cannot wash out a fully open reading',()=>{
  const protection=clip(shader,'float reserve=','c=mix(c,dome,rising)')
    .replace('float reserve=','const reserve=').replace('float peak=','const peak=')
    .replace('dome*=','return ');
  const attenuation=runInNewContext('(function(dome,gap,uReading){'+protection+'})',
    {smoothstep:smooth,min:Math.min,max:Math.max,mix:(a,b,t)=>a+(b-a)*t});
  for(const exposure of [.001,.08,.21,.45,1,2,4]) {
    const rgb={r:exposure,g:exposure*.62,b:exposure*.9};
    for(const gap of [0,5,12]){
      const result=exposure*attenuation(rgb,gap,{w:1});
      assert.ok(Math.abs(result-Math.min(exposure,.218))<1e-6);
    }
    assert.equal(attenuation(rgb,68,{w:1}),1);
    assert.equal(attenuation(rgb,0,{w:0}),1);
  }
  assert.match(world,/S.skyCut = S.skyReading = null/);
  assert.match(world,/S.skyReading = \{ x:center, y, half:w\*\.5/);
});

test('A return waits for real type and puts back full contrast on its first readable frame',()=>{
  const W={fonts:false,resumeInk:true}, base={alpha:{x:0,v:.4}}, S={reduced:false};
  const paint=runInNewContext('(()=>{'+clip(world,'if (W.fonts && (W.resumeInk','relief.reset();')+'})',
    {W,base,S,spring(){},dt:.016});
  paint();
  assert.ok(W.resumeInk && base.alpha.x===0);
  W.fonts=true;
  paint();
  assert.equal(W.resumeInk,false);
  assert.deepEqual(base.alpha,{x:1,v:0});
  base.alpha.x=0; paint(); assert.equal(base.alpha.x,0);
  S.reduced=true;paint();assert.equal(base.alpha.x,1);
  assert.doesNotMatch(source('../sky/star7/star-words.mjs'),/\.nc-star-word\s*\{animation:[^}]*settle/);
});
