import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';

const src=readFileSync('prototypes/corridor/sky/star6/sky.js','utf8');
const field=src.slice(src.indexOf('const float TAU_TOWN'),src.indexOf('/* one layer of the cloud sea'));
const W=Number(field.match(/const float WATER_Y = ([\d.-]+);/)?.[1]);
const TAU=Number(field.match(/TAU_TOWN\s*=\s*([\d.]+)/)?.[1]);
const code=(name)=>{const q=field.match(new RegExp('(?:vec[23]|float) '+name+'\\([^)]*\\) \\{([^}]+)\\}'));assert.ok(q,name);
  return q[1].replace(/\bfloat\b/g,'const');};
const xyz=(x,y,z)=>({x,y,z,xz:[x,z]});
const vec2=(x,y)=>({x,y});
const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' differs from '+b);
function project() {
 const district=code('townArc').replace('vec2 point = uEye.xz + ray.xz*t;','const point={x:uEye.x+ray.x*t,y:uEye.z+ray.z*t};');
 return runInNewContext('function returnHeight(y){'+code('returnHeight')+'}\n'+
  'function townArc(uEye,ray,radius,uStreetY=uEye.y){'+district+'}\n'+
  'function onWater(p,r,wave){'+code('onWater')+'}\n({onWater,townArc})',
  {max:Math.max,abs:Math.abs,clamp:(x,a,b)=>Math.max(a,Math.min(b,x)),dot:(a,b)=>a[0]*b[0]+a[1]*b[1],
  sqrt:Math.sqrt,atan:Math.atan2,TAU_TOWN:TAU,WATER_Y:W,vec2});
}
test('ink, lanterns, roofs and the train have one waterline from every bearing',()=>{
 assert.ok(W < -813 && W > -1200);
 const {townArc,onWater}=project();
 for(const r of [6240,7690,8120,8790,10300]){
  for(const theta of [-Math.PI,-Math.PI+.001,-.5,0,.7,Math.PI-.001]){
   for(const y of [W+.5,W+37,-773,-714,-60]){
    const x=r*Math.sin(theta),z=r*Math.cos(theta);
    for(const eye of [xyz(0,0,0),xyz(3233,681,-193),xyz(-221,-77,-3325)]){
     for(const level of [y,2*W-y]){
       const dx=x-eye.x,dy=level-eye.y,dz=z-eye.z,l=Math.hypot(dx,dy,dz);
       const ray=xyz(dx/l,dy/l,dz/l);
       const raw=townArc(eye,ray,r),calc=onWater(raw,r,{x:0,y:0});
       near(raw.y,level);near(calc.y,y);
       near(Math.sin((calc.x-.5)*TAU)*r,x);near(Math.cos((calc.x-.5)*TAU)*r,z);
       if(level<y){
        const t=(W-eye.y)/ray.y;
        assert.ok(t>0&&t<l);
        near(W-(l-t)*ray.y,y);
       }
     }
    }
   }
  }
 }
});
test('current leaves direct ink and the shore fixed while its phase breaks up returned light',()=>{
 const {onWater}=project();
 const w=xyz(.69,-.87,.65);
 for (const r of [6240,8790,10300]){
  for(const y of [W,W+.1,W+130,-70]){
   const p=onWater({x:.96,y},r,w);
   near(p.x,.96);near(p.y,y);
  }
  const read=x=>onWater({x,y:W-207},r,w);
  near(read(1).x-read(0).x,1);
  assert.ok(read(0).x>0&&read(0).x*TAU*r<30);
  assert.ok(read(0).y>W&&read(0).y<W+207);
  near(onWater({x:.12,y:W-1e-7},r,w).y,W);
 }
 assert.match(code('riverLight'),/uEye\.xz\s*\+\s*d\.xz\s*\*\s*t/);
 assert.match(code('riverLight'),/\(WATER_Y-uStreetY\)\/d\.y/);
 assert.match(code('townArc'),/uStreetY\s*\+\s*ray\.y\s*\*\s*t/);
});
test('both banks and their returns follow the physical eye on ascent and descent',()=>{
 const {townArc,onWater}=project();
 const setter=src.match(/gl\.uniform1f\(u\.uStreetY,([^;]+)\);/);
 assert.ok(setter);
 const street=runInNewContext('(v,lift,whole)=>'+setter[1]);
 const eye=xyz(431,93,225);
 for (const [rise,whole] of [[0,0],[.4,0],[1,0],[1,.7],[1,1],[1,.7],[1,0],[.4,0],[0,0]]) {
  const y=street({eye:[eye.x,eye.y,eye.z]},rise,whole);
  near(y,eye.y+1060*rise+550*whole);
  for (const radius of [6240,7690,8120,8790,10300]) {
   for (const target of [W+82,W-82]){
    const x=-eye.x,z=radius-eye.z,h=target-y,n=Math.hypot(x,h,z);
    const ray=xyz(x/n,h/n,z/n);
    const hit=townArc(eye,ray,radius,y);
    near(hit.y,target);
    near(onWater(hit,radius,{x:0,y:0}).y,W+82);
    if (target<W) {
     const water=(W-y)/ray.y;
     assert.ok(water>0 && water<n);
     near(W-(n-water)*ray.y,W+82);
    }
   }
  }
 }
});
test('the returning quays use the same ink, light and clocks rather than invented lamps under the bank',()=>{
 for (const pass of ['p=onWater(p,8790.,wave)','p=onWater(p,radius,wave)','way=onWater(way,7690.,wave)'])assert.ok(field.includes(pass),pass);
 assert.equal((field.match(/=riverLight\(d\)/g)||[]).length,1);
 assert.ok(field.indexOf('onWater(way,7690.,wave)')<field.indexOf('float trainX='));
 assert.ok(field.indexOf('onWater(p,radius,wave)')<field.indexOf('float winSeed='));
 assert.doesNotMatch(field,/\blightShaft\b/);
 for(const term of ['grill','lantern','wick','apron','catchLight','trainX','flash'])assert.ok(field.includes(term),term);
 const phases=[...field.matchAll(/(?:trainX|flash)=mod\(\w+(-uT[^;]+);/g)].map(m=>m[1]);
 assert.equal(phases.length,2);assert.equal(phases[0],phases[1]);
});
