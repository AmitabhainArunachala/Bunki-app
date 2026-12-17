import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {engrave} from '../../prototypes/corridor/sky/star7/chart-engraving.mjs';
const pins=Object.freeze(Array.from({length:8},(_,i)=>{
 const t=i*Math.PI/4,x=Math.cos(t),y=Math.sin(t);
 return Object.freeze({i,x:195+126*x,y:400+126*y,toX:195+84*x,toY:390+78*y});
}));
const seat=Object.freeze({cx:195,cy:400,radius:126,pins});
function probe(choose=-1,visit=-1,light=false,dpr=2) {
 let log=[],depth=0;
 const ctx=new Proxy({},{
  get(o,k){if(k in o)return o[k];return (...a)=>{
    for(const n of a)if(typeof n==='number')assert.ok(Number.isFinite(n));
    if(k==='save')depth++;if(k==='restore')assert.ok(--depth>=0);
    log.push([k,...a]); if(/Gradient/.test(k))return {addColorStop(i,s){log.push(['stop',i,s])}};
  }},set(o,k,v){log.push([k,v]);o[k]=v;return true}
 });
 const canvas={width:0,height:0,getContext(type){assert.equal(type,'2d');return ctx}};
 const opt={w:390,h:844,dpr,selected:choose,seen:pins.map(p=>p.i===visit),light};
 engrave(canvas,seat,opt);
 assert.equal(depth,0); assert.equal(canvas.width,390*Math.min(dpr,2)); assert.equal(canvas.height,844*Math.min(dpr,2));
 assert.ok(log.length<1750);
 for(const p of pins)assert.ok(log.some(([method,x,y])=>['moveTo','lineTo','arc'].includes(method)&&Math.hypot(p.toX-x,p.toY-y)<0.02),'true anchor '+p.i);
 return log;
}
test('Anchors point at actual regions. Palette, focus and visits are independent',()=>{
 const base=probe();assert.deepEqual(base,probe());assert.notDeepEqual(base,probe(1));
 assert.notDeepEqual(probe(1),probe(2));assert.notDeepEqual(base,probe(-1,3));
 assert.notDeepEqual(base,probe(-1,-1,true));probe(0,0,true,3);probe(4,6,false,1);
});
test('Null context, zero size and fallback projection do not block navigation',()=>{
 const c={getContext:()=>null};const opt={w:390,h:844,dpr:2,selected:-1,seen:[],light:false};
 engrave(c,seat,opt);engrave(c,null,opt);engrave(c,seat,{...opt,w:0});
 const s=readFileSync(new URL('../../prototypes/corridor/sky/star7/chart-engraving.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(s,/performance\.now|Date\.|document\.|shadowBlur|\.fillText|requestAnimationFrame|Math\.random|\.filter\s*=/u);
});
