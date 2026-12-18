import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const read = fn => readFileSync(new URL('../../prototypes/corridor/sky/' + fn, import.meta.url), 'utf8');
const world = read('star7/sky-world.js'), shader = read('star6/sky.js');
const K = JSON.parse(read('star6/sky-kana.json'));
const { tools: T, LOOKS } = runInNewContext(shader + '\nwindow.BunkiSky', { window: {} });
const clip = (src, a, b) => {
  const i = src.indexOf(a), j = src.indexOf(b, i + a.length);
  assert.ok(i >= 0 && j > i, a + ' to ' + b);
  return src.slice(i, j);
};
const near = (a, b, eps = 2e-7) => assert.ok(Math.abs(a - b) < eps, a + ' differs from ' + b);
const dot = (a, b) => a.reduce((s, x, i) => s + x*b[i], 0);
const unit = a => a.map(v => v / Math.hypot(...a));
const delta = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const xyz = (az, s) => [Math.sin(az) * Math.sqrt(1-s*s), s, Math.cos(az) * Math.sqrt(1-s*s)];
const angles = [0, .42, 1.348, 2.33, 5.106, Math.PI - 1e-8, -Math.PI + 1e-8];
const river = { names: [] }, star = { ok: true };
const funcs = runInNewContext([
  'const TAU = 2*Math.PI;',
  clip(world, 'const RE = ', ';') + ';',
  clip(world, 'const SPREAD = ', ';') + ';',
  clip(world, 'const STAR_R = ', ';') + ';',
  'const U = TAU / (K.unitsAround*SPREAD[0]), u = star.u = STAR_R*U;',
  clip(world, 'const put = (x, y, dep,', 'const rj = T.mulberry(9113)'),
  'star.put = put;',
  clip(world, 'function tuneKana(', 'function clearSkyPicks('),
  clip(world, 'function kanaBanks(', '/* the sheet of every kanji in the print face'),
  clip(world, 'function sproj(', 'const hueC ='),
  clip(world, 'function figureWeight(', 'function figStroke('),
  'setKana(K); ({ kanaBanks, figureWeight, camera: (v,s) => {view=v;S=s;return {sproj,sray};} });',
].join('\n'), { star, river, K, T, opt: {}, view: null, S: null, clamp:T.clamp, lerp:T.lerp, smooth:T.smooth });
const banks = river.banks;
const sky = clip(shader, 'const FS_SKY = ', 'const FS_COMP = ');

// Only translate vector syntax needed to execute the shipped scalar equations.
// An independent geometric oracle below supplies points, bearings and radii.
const common = { dot, abs:Math.abs, max:Math.max, sqrt:Math.sqrt, step:(e,x)=>x>=e?1:0,
  smoothstep:T.smooth, mix:T.lerp, sin:Math.sin, cos:Math.cos, vec2:(x,y)=>Object.assign([x,y],{x,y}) };
function glsl(signature, spec, replacements=[], env={}) {
  let body = clip(sky, signature, '\n  }').split('{').slice(1).join('{').trim();
  for (const [a,b] of replacements) body = body.replaceAll(a,b);
  body = body.replace(/\b(?:float|vec[23])\s+(\w+)\s*=/g, 'const $1 =');
  return runInNewContext('(function(' + spec + '){' + body + '})', { ...common, ...env });
}
const shell = glsl('vec3 skyShell(', 'eye,ray', [['eye + ray*t', 'eye.map((v,i)=>v+ray[i]*t)']]);
const weight = glsl('float shellWeight(', 'camera2,mapped,stereo,over');
const rim = glsl('float skyRim(', 'ray,lifted');
const factor = Number(sky.match(/vec3 back = skyShell\(eye\*\(([\d.]+)\*openSky\),d\);/)?.[1]);

test('both banks come from the tagged words at the actual projected positions', () => {
  assert.equal(river.n,500);
  const low = [], high = [], radii = [], hub=star.u*12;
  for (const [i,w] of K.words.entries()) {
    const [x,y,z] = river.P.slice(3*i, 3*i+3);
    const r = Math.hypot(x,y-hub,z);
    radii.push(r);
    (w[2]==='h'?low:high).push((y-hub)/r);
    assert.equal(river.kind[i],Number(w[2]==='k'));
  }
  assert.equal(low.length,290); assert.equal(high.length,210);
  const mean = a => a.reduce((s,v)=>s+v,0)/a.length;
  near(banks[0],hub,5e-5); near(banks[1]*mean(radii),1);
  near(banks[2],mean(low)); near(banks[3],mean(high));
  const h=['','','h'], k=['','','k'], unknown=['','','?'], points=[0,1,10,0,2,10];
  for (const rows of [[h,h],[k,k],[k,h],[unknown,k],[h,unknown],[],[h]])
    assert.equal(funcs.kanaBanks(rows,points,0),null);
  assert.equal(funcs.kanaBanks([h,k],[0,1,10,0,NaN,10],0),null);
  assert.equal(funcs.kanaBanks([h,k],points,Infinity),null);
  assert.ok(funcs.kanaBanks([h,k],points,0));
  assert.equal(weight(.1,0,1,0),0);
  assert.equal(weight(.1,banks[1],0,0),0);
  assert.equal(weight(.1,banks[1],1,1),0);
  assert.equal(weight(.1,banks[1],1,0),1);
  assert.equal(weight(1.3,banks[1],1,0),0);
});

function recovered(cast) {
  const [hub,inv,low,high] = banks;
  let worst=0;
  for (const az of angles) for (const sine of [low,high]) {
    const p=xyz(az,sine), target=p.map((q,i)=>q/inv+(i===1?hub:0));
    for (const [r,pitch,focal] of [[3170,.02,805],[570,.44,332],[-2600,.32,170],[0,Math.PI/2,52],[570,.44,332],[3170,.02,805]]) {
      const eye=[r*Math.sin(az),hub+(r===570?90:0),r*Math.cos(az)];
      const v={eye, fwd:xyz(az,Math.sin(pitch)), right:[Math.cos(az),0,-Math.sin(az)],
        up:[-Math.sin(az)*Math.sin(pitch),Math.cos(pitch),-Math.cos(az)*Math.sin(pitch)]};
      const {sproj,sray}=funcs.camera(v,{px:160,py:330,Fz:focal});
      const out=[];
      assert.equal(sproj(target,0,out),true);
      const ray=sray(out[0],out[1],[]);
      const q=cast(eye.map((x,i)=>(x-(i===1?hub:0))*inv),ray);
      worst=Math.max(worst,delta(q,p));
    }
  }
  return worst;
}

test('approach, fold and return hold the same bank. An infinite backdrop fails this judge',()=>{
  assert.match(sky,/vec3 eye = vec3\(uEye\.x,uEye\.y-uBanks\.x,uEye\.z\)\*uBanks\.y;/);
  assert.match(sky,/vec3 front = skyShell\(eye\*openSky,d\);/);
  assert.ok(recovered(shell)<1e-7);
  assert.ok(recovered((eye,ray)=>ray)>.08);
  assert.ok(recovered((eye,ray)=>shell(eye.map(x=>-x),ray))>.10);
  assert.ok(factor>0 && factor<.65);
  for(const offset of [.38,.14,.04,0,-.04,-.14,-.38]){
    const gaze=unit([0,.21,1]), cast=k=>shell([k*offset,0,0],gaze);
    const a=cast(1), b=cast(factor);
    near(a[0],offset); near(b[0],offset*factor);
    near(Math.hypot(...a),1); near(Math.hypot(...b),1);
    if (offset) assert.ok(delta(a,gaze)>delta(b,gaze));
  }
});

test('a distant authentic figure gains weight without thickening the leader or bare joints',()=>{
  const c={tier:1,figN:11}, d={tier:2,figN:5};
  const f=funcs.figureWeight;
  near(f(c,34,0,0),.36); near(f(c,3,1,1),1);
  near(f({...c,figN:2},3,1,0),.36);
  near(f({...c,tier:3},3,1,0),.36);
  assert.ok(f(c,3,1,0)>f(d,3,1,0) && f(d,3,1,0)>.36);
  let prior=.36;
  for(let i=34;i>=1;i--){const x=f(c,i,0,0);assert.ok(x>=prior && x<.8);prior=x;}
  assert.match(world,/wS = figureWeight\(c, st\.unit, st\.fzS, lit\)/);
  assert.match(world,/if \(st.con\[k1\] !== c.i \|\| st.role\[k1\] !== 0\) return;/);
  const points=clip(world,'const outline = fig && c.figN', 'if (ca < 0.99) { pushPt(X');
  const light=runInNewContext('(function(fig,here,visited,excluded=false){ const c={i:4,figN:6,tier:1},wide=1,distance=1,ca=0,ps=1,pa=1,starCol=[0,0,0];'+
    'const st={study:excluded?{counts:Array(8).fill(0)}:null};'+
    'const bearings={ci:here?4:-1,seen:()=>visited}, mk=[1,0,0],wm=[1,1,0];'+
    points+'return [pointSize,pointAlpha,...starCol];})',{lerp:T.lerp});
  const a=light(true,false,false), b=light(false,false,false);
  assert.ok(a[0]>b[0] && a[1]>b[1]);
  assert.deepEqual(Array.from(a.slice(2)),[0,0,0]);
  const home=light(true,true,true), seen=light(true,false,true);
  for (const start of [false,true]) for (const visited of [false,true])
    assert.deepEqual(light(true,start,visited,true),a,'a filtered family must not inherit origin or visit light');
  assert.ok(home[0]>seen[0] && seen[0]>a[0]);
  near(home[2],.9);near(home[3],0);near(seen[2],.9);near(seen[3],.9);
});

const moments=runInNewContext(clip(world, 'function familyMoments(', 'function setStars(')+'\nfamilyMoments');
const data=JSON.parse(read('star6/sky-stars.json'));
const families=data.constellations.map((c,i)=>({
  C:xyz(2*Math.PI*c.at[0]/data.unitsAround,0),members:data.stars.filter(s=>s?.[0]===i)
}));
const real=moments(families);
const turnSum=glsl('vec2 turnSum(','a,b',[['a.x','a[0]'],['a.y','a[1]'],['b.x','b[0]'],['b.y','b[1]']]);
const flow = coefficients => glsl('float familyFlow(', 'p', [], {
  turnSum, uMoments:[0,4].map(i=>({xy:coefficients.slice(i,i+2),zw:coefficients.slice(i+2,i+4)})),
});
const familyFlow=flow(real);

test('the sweep follows actual family centres, neither their size nor encounter status',()=>{
  assert.match(world,/star\.moments = familyMoments\(star\.cons\)/);
  assert.match(shader,/gl\.uniform4fv\(u\.uMoments, api\.W\?\.star\?\.moments \|\| noMoments\)/);
  assert.equal(families.filter(c=>c.members.length).length,194);
  const together=[...families.map(c=>({...c,members:[2],seen:999})),{C:[0,0,-1],members:[]}];
  assert.deepEqual(Array.from(moments(together)),Array.from(real));
  assert.equal(moments([]),null); assert.equal(moments([{members:[1],C:[0,2,0]}]),null);
  assert.equal(moments([{members:[1],C:[NaN,0,1]}]),null);
  // Independent Fejer kernel on the circle. A density frozen to one
  // colour cannot satisfy the real, non-uniform angular distribution.
  const kernel=a=>Math.abs(Math.sin(a/2))<1e-7?5:(Math.sin(2.5*a)/Math.sin(a/2))**2/5;
  let largest=0;
  for(const az of angles){
    const n=families.filter(c=>c.members.length);
    const expected=n.reduce((v,c)=>v+kernel(az-Math.atan2(c.C[0],c.C[2])),0)/n.length;
    const result=familyFlow([Math.sin(az),Math.cos(az)]);
    near(result,expected,2e-6);largest=Math.max(largest,Math.abs(expected-1));
  }
  assert.ok(largest>.1); near(familyFlow([0,0]),1);
  const group=[{members:[1],C:[1,0,0]}];
  near(flow(moments(group))([1,0]),5);
  near(flow(moments(group))([-1,0]),.2);
  near(familyFlow([1e-9,-1]),familyFlow([-1e-9,-1]),1e-7);
  assert.match(sky,/float twist = -[\d.]+\*back\.y/);
  assert.match(sky,/familyFlow\(plane\)/);
});

// The same two-dimensional value noise as the shader, evaluated in
// double precision. Sampling fixed values would miss seams in a bent ridge.
const fract = x => x-Math.floor(x);
function h12(x,y) {
  const a=fract(x*.1031), b=fract(y*.1031);
  const d=a*(b+33.33)+b*(a+33.33)+a*(a+33.33);
  return fract((a+d+b+d)*(a+d));
}
function vn([x,y]){
  const i=Math.floor(x), j=Math.floor(y);
  const fx=T.smooth(0,1,x-i), fy=T.smooth(0,1,y-j);
  return T.lerp(T.lerp(h12(i,j),h12(i+1,j),fx),
    T.lerp(h12(i,j+1),h12(i+1,j+1),fx),fy);
}

// Probe the actual per-channel arithmetic with explicit noise and derivative
// inputs. This does not replace a WebGL compile or a composited screenshot.
const point = p=>({x:p[0],y:p[1],z:p[2],xz:[p[0],p[2]]});
const material=clip(sky,'    float writing =', '    vec3 newSky =')
  .replace('(px-uCut.xy) / max(vec2(1.),uCut.zw)',
    'px.map((v,i)=>(v-uCut.xy[i])/Math.max(1,uCut.zw[i]))')
  .replace(/\b(?:vec[23]|float)\s+(\w+)\s*=/g,'let $1 =');
const sample=runInNewContext('(function({focus,e,uZen,uDim,uMistA,uMistM,uGlow,uC3,uRiver,front,back,grain,w,cl,openSky,c,span,uT=0,uPresence=0,uCut={xy:[0,0],zw:[1,1]},px=[0,0]}){'+
  'const fwidth=()=>span;\n'+material+
  'return {light,writing,value:c,delta:c-old};})',{
    ...common,vn,length:v=>Math.hypot(...v),uBanks:{z:banks[2],w:banks[3]},riverD:()=>.02,
    riverW:(x,a,b)=>Math.exp(-((x/(x>0?a:b))**2)),turnSum,familyFlow
  });
function channel(change={}) {
  return sample({ focus:.36,e:.20,uZen:0,uDim:0,uMistA:.63,uMistM:.68,uGlow:.94,uC3:.5,
    uRiver:{rgb:.7,w:.4},front:point(xyz(.9,banks[2])),back:point(xyz(.9,.29)),
    grain:.5,w:.5,cl:.5,openSky:1,c:.08,span:.001,...change });
}

test('the city and writing get clear air, with both passes agreeing on the rim',()=>{
  near(channel({e:-.22}).delta,0);near(channel({openSky:0}).delta,0);
  assert.ok(channel({focus:0}).light<.25*channel().light);
  assert.ok(channel({e:0,uZen:1}).light<.25*channel({e:.27,uZen:1}).light);
  assert.ok(channel({uDim:1}).light<.54*channel().light);
  for (const az of angles) {
    const ray=point(xyz(az,-.24));
    near(rim(ray,0),1);near(rim(ray,.6),1);
    assert.ok(rim(ray,1)>.07 && rim(ray,1)<.49);
  }
  assert.match(sky,/float hz = [^;]*\*near\*rim;/);
  assert.match(sky,/float fa = [^;]*\*near\*rim;/);
  assert.match(sky,/m\.a \*= rim\*/);
  assert.match(sky,/m\.a\*rim\*\(1\.-0\.5\*uDim\)/);
  assert.match(sky,/mix\(c, m\.rgb, m\.a\*rim\);/);
  assert.match(shader,/gl\.uniform4fv\(u\.uBanks, api\.W\?\.river\?\.banks \|\| noBanks\)/);
});

test('the sky makes room for the projected character and returns when it recedes',()=>{
  const uCut={xy:[217,351],zw:[37,92]};
  const ordinary=channel().light;
  const at=(x,y,uPresence=1)=>channel({px:[x,y],uCut,uPresence}).light;
  near(at(217,351),ordinary*.44);
  near(at(217,351,.5),ordinary*.72);
  near(at(217,351,0),ordinary);
  near(at(217+37,351),at(217,351-92));
  assert.ok(at(217+37,351)>at(217,351+37));
  near(at(217+74,351),ordinary);
  near(at(217,351-184),ordinary);
  assert.ok(Number.isFinite(channel({px:[0,0],uCut:{xy:[0,0],zw:[0,0]},uPresence:0}).light));
});

test('the near cuts and the distant cloud close at the meridian and both poles',()=>{
  const value=(az,e,t=0)=>{
    const p=point(xyz(az,e));
    return channel({front:p,back:p,e,uT:t,uZen:1}).value;
  };
  let moving=0;
  for(let step=-80;step<=80;step++) {
    const e=step/80;
    near(value(-Math.PI+1e-9,e),value(Math.PI-1e-9,e),2e-5);
    near(value(.41,e),value(.41,e));
    moving=Math.max(moving,Math.abs(value(.41,e)-value(.41,e,120)));
  }
  for(const az of angles) for(const e of [-1,1]) near(value(az,e),value(0,e));
  assert.ok(moving>1e-4);
});

test('all looks retain finite pigment, calm blank space and a visible asymmetric wash',()=>{
  assert.equal(Object.keys(LOOKS).length,11);
  for(const look of Object.values(LOOKS)){
    const colors=[look.mistA,look.mistM,look.glow,look.c[3]].map(T.hex);
    let min=1,max=-1;
    for (let i=0;i<3;i++) for (const az of angles) for (const e of [-.28,0,.175,.225,.3,.5]){
      const a={e,front:point(xyz(az,e)),back:point(xyz(az,e)),uMistA:colors[0][i],
        uMistM:colors[1][i],uGlow:colors[2][i],uC3:colors[3][i]};
      for(const uZen of [0,1]) for(const span of [.001,.02]){
        const {value,delta}=channel({...a,uZen,span});
        assert.ok(Number.isFinite(value) && value>=0 && value<.98,look.glow);
        if(e>.15) {min=Math.min(min,delta);max=Math.max(max,delta);}
      }
    }
    assert.ok(max-min>.032,look.glow);
  }
  const pass=clip(sky,'    float grain = vn3(d*170.);','    /* light and mist carry the families')
    .replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g,'');
  assert.equal(pass.match(/\bfbm3\(/g)?.length,2);
  assert.doesNotMatch(pass,/\b(?:texture\w*|for|while|gl_FragCoord|uTilt|uPointer)\b/);
  assert.equal(shader.match(/gl\.uniform1f\(u\.uT, S\.reduced \? 0 : S\.t\)/g)?.length,2);
});
