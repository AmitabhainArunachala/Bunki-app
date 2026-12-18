import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// Exercise the same scan converter, off-axis projection, submission and
// pick function as the GL engine. No WebGL driver needed by this suite.
const source = readFileSync(new URL('../sky/star7/sky-world.js',import.meta.url),'utf8');
const begin = source.indexOf('    function carveFace(');
const end = source.indexOf('    function reliefPoint(',begin);
assert.ok(begin > 0 && end > begin);
const code = source.slice(begin,end)+'\n({reliefType,carveFace})';
const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
const smooth = (a,b,x) => {const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const lerp = (a,b,t) => a+(b-a)*t;

function face(fill,w=240,h=256) {
  const data = new Uint8ClampedArray(w*h*4);
  for(let y=0; y<h; y++)for(let x=0; x<w; x++){
    data[(y*w+x)*4] = fill(x,y) ? 255 : 0;
  }
  return data;
}
const mouth = (x,y) => x>=31 && x<207 && y>=40 && y<216 &&
  (x<60 || x>=178 || y<69 || y>=187);
function make(fill=mouth,{dpr=2,mask=()=>1}={}) {
  const c={i:0, ch:'口', realm:1, ok:true, figN:8, figR:130, m:1.4, uc:38,
    lx:232,ly:305,fx:0,fy:0,b7u:24,b7v:35,b7D:900,b7k:.85};
  const star={cons:[c],u:40,con:[0],con1:-1,sel:-1,fzS:0};
  const S={W:460,H:650,foot:42,dpr,px:230,py:310,dim:{x:0},
    pal:{c:[[.02,.03,.04],[],[],[.12,.17,.28]],mistA:[.3,.4,.48],text:[1,.93,.84]}};
  const W={fonts:true,byKanji:new Map([['口',0]]),D:{words:{9:['入口','いりぐち',null,null,[7,0]]}}};
  const LENS={bx:0,by:0};
  let reads=0,submitted,triangles=0,words=[9];
  const sx2={fillRect(){},fillText(){},getImageData(){
    reads++;
    return {data:face(fill)};
  }};
  const texture={}, uploads=[], removed=[], bindings=[];
  const api={mkTex(w,h){assert.equal(w,240);assert.equal(h,256);return texture;}};
  const gl={useProgram(){},uniform2f(){},uniform4f(){},uniform1i(){},bindVertexArray(){},bindBuffer(){},
    TEXTURE0:0,TEXTURE6:6,activeTexture(n){bindings.push(n);},bindTexture(t,k){assert.equal(k,texture);},
    texSubImage2D(...args){uploads.push(args.at(-1));},deleteTexture(t){removed.push(t);},
    bufferSubData(_,offset,v){ assert.equal(offset,0); submitted=v.slice(); },
    drawArrays(_,offset,n){assert.equal(offset,0);assert.equal(n*10,submitted.length);triangles=n/3;}
  };
  const hand={}, pinch={ids:new Set()};
  const {reliefType,carveFace}=runInNewContext(code,{S,W,LENS,star,gl,sx2,hand,pinch,api,
    P:{line:{p:1,u:{}}},bLin:1,vaoLin:1,VSTR:10,FONT_W:()=>'',familyWords:()=>words,
    swX:()=>0,swY:()=>0,maskAt:mask,smooth,lerp,clamp});
  function draw(alpha=1,seat=null) {
    reliefType.reset();
    submitted=undefined;
    triangles=0;
    const light=reliefType.fit(c,alpha,seat);
    reliefType.draw(S.W*dpr,S.H*dpr);
    return {light,mesh:submitted,triangles,reads,frame:reliefType.frame};
  }
  return {carveFace,draw,c,S,W,LENS,star,hand,pinch,cut:reliefType,texture,uploads,removed,bindings,empty:()=>{words=[];}};
}

test('Recesses stay inside the brush, including counters. One map survives repeated frames and retires with the cut',()=>{
  const {draw,c,cut,uploads,texture,bindings,removed}=make();
  draw(); c.lx+=5; draw();
  assert.equal(uploads.length,1);
  const [map]=uploads;
  assert.equal(map.length,240*256);
  assert.deepEqual(bindings,[6,0,6,0]);
  for(let y=0;y<256;y++) for(let x=0;x<240;x++) {
    const distance=map[y*240+x];
    if (!mouth(x,y)) assert.equal(distance,0);
    else assert.ok(distance>0);
  }
  assert.equal(map[109*240+31],6);
  assert.equal(map[109*240+59],6);
  assert.ok(map[109*240+45]>=84);
  c.ch='回';draw();assert.equal(uploads.length,2);
  cut.retire();cut.retire();assert.deepEqual(removed,[texture]);
});

test('A closed counter keeps its true area even across a saddle or missing ink',()=>{
  const {carveFace}=make();
  function area(fill){
    const g=carveFace(face(fill),240,256,196);
    assert.ok(g?.spans.length);
    let a=0;
    for(let i=0; i<g.spans.length; i+=6) {
      const [l,r,t,l1,r1,b]=g.spans.subarray(i,i+6);
      assert.ok(l<=r+.00001 && l1<=r1+.00001 && b>t);
      a+=(r-l+r1-l1)*(b-t)*.5;
    }
    return a*196*196;
  }
  assert.ok(Math.abs(area(mouth)-(176**2-118**2))<2);
  assert.ok(Math.abs(area((x,y)=> (x>=50&&x<100&&y>=50&&y<100) ||
    (x>=100&&x<150&&y>=100&&y<150))-5000)<3);
  for(const fill of [()=>false,()=>true,(x,y)=>x<70&&y<196]) {
    assert.equal(carveFace(face(fill),240,256,196),null);
  }
});

test('Projected front, rim and side geometry share one bounded, cached type cut',()=>{
  const {draw,cut,c,LENS}=make();
  const a=draw();
  assert.ok(a.light>.99 && a.triangles>0 && a.triangles<=18000);
  assert.equal(a.triangles,cut.triangles);
  assert.ok(a.mesh.every(Number.isFinite));
  const tags=new Set();
  for(let i=0;i<a.mesh.length;i+=30) {
    tags.add(a.mesh[i+3]);
    assert.equal(a.mesh[i+3],a.mesh[i+13]);
    assert.equal(a.mesh[i+3],a.mesh[i+23]);
  }
  assert.deepEqual([...tags].sort(),[-1101,-1201,-1301]);
  const span = f=>f.right-f.left;
  c.b7u=440;
  LENS.bx=7;
  const b=draw();
  assert.equal(b.reads,1);
  assert.ok(Math.abs(span(a.frame)-span(b.frame))>2);
  assert.notDeepEqual(a.mesh,b.mesh);
  c.uc=1;
  assert.equal(draw().triangles,0);
  assert.equal(cut.pick(230,305,9),null);
  c.uc=38;
  assert.equal(draw(0).triangles,0);
  assert.equal(make(()=>false).draw().triangles,0);
});

test('Gripping an actual wall, lip or facade stays on that material point through a reversal',()=>{
  for (const dpr of [1,2,3]) {
    const {draw,cut,c,S,LENS}=make(mouth,{dpr});
    const seat={k:0,x:232,y:214,half:22};
    const {frame:f}=draw(1,seat);
    const samples=[], xy=[];
    let walls=0, fronts=0;
    for(let y=f.top+.113; y<f.bottom; y+=8.57) for(let x=f.left+.53;x<f.right;x+=3.19) {
      const grip=cut.grip(x,y);
      if(!grip) continue;
      assert.ok(cut.follow(grip,c,xy));
      assert.ok(Math.hypot(x-xy[0],y-xy[1])<.001,[x,y,...xy,grip.depth].join('/'));
      if(grip.depth>.001)walls++;
      else fronts++;
      samples.push([grip,x,y]);
    }
    assert.ok(fronts>25 && walls>25);
    const orig=c.seating;
    c.lx+=26;c.uc*=1.20;LENS.bx=16;
    const next=draw(1,{...seat,k:3,y:117});
    assert.strictEqual(c.seating,orig);
    assert.notEqual(f.em,next.frame.em);
    for(const [grip] of samples) {
      assert.ok(cut.follow(grip,c,xy));
      assert.ok(xy[0]>=next.frame.left-1 && xy[0]<=next.frame.right+1);
      assert.ok(xy[1]>=next.frame.top-1 && xy[1]<=next.frame.bottom+1);
    }
    c.lx-=26;c.uc/=1.20;LENS.bx=0;
    draw();
    for(const [grip,x,y] of samples) {
      assert.ok(cut.follow(grip,c,xy));
      assert.ok(Math.hypot(x-xy[0],y-xy[1])<.001);
    }
    S.foot+=26;
    draw(1,seat);
    assert.notEqual(c.seating,orig);
    assert.equal(cut.follow(samples[0][0],c,xy),false);
  }
});

test('A passing guide cannot resize the home sculpture when closing a word, touching a link or reversing a flight',()=>{
  for (const field of ['fly','ank','wvOut']) {
    const {draw,c,S,star,hand} = make();
    const home={k:365,x:355,y:389,half:20};
    const temporary={k:110,x:216,y:175,half:24};
    const f=draw(1,home).frame, placed=c.seating;
    assert.equal(placed.k,365);
    S.clear=[[12,68,112,44]];
    star[field]={};
    draw(1,temporary);
    assert.strictEqual(c.seating,placed);
    // The one-time invitation has left by the end of the flight.
    S.clear=[];
    star[field]=null;
    const back=draw(1,home).frame;
    assert.equal(c.seating.k,365);
    for (const key of ['left','top','right','bottom','em']) assert.equal(back[key],f[key],field+'/'+key);
    // If the first measured member was transient, settle just once, and
    // never replace even a temporary fit under the hand.
    c.seating=null;
    star[field]={};
    draw(1,temporary);
    const passing=c.seating;
    assert.equal(passing.k,110);
    star[field]=null;
    hand.anc={};
    draw(1,home);
    assert.strictEqual(c.seating,passing);
    hand.anc=null;
    const here=draw(1,home).frame;
    assert.equal(c.seating.k,365);
    for (const key of ['left','top','right','bottom','em']) assert.equal(here[key],f[key],field+'/'+key);
  }
});

test('The measured chart clears the building but cannot move it during a hold',()=>{
  const {draw,c,S,hand,pinch}=make();
  const seat={k:0,x:232,y:184,half:22};
  const a=draw(1,seat).frame, old=c.seating;
  const rect=[a.left-40,a.top-18,144,44];
  S.chartBar=rect;
  for (const active of ['pointer','pinch','anchor']) {
    S.pointer={down:active==='pointer'};
    if(active==='pinch')pinch.ids.add(1);
    hand.anc=active==='anchor'?{}:null;
    const b=draw(1,seat).frame;
    assert.strictEqual(old,c.seating);
    assert.equal(b.left,a.left);
    assert.equal(b.top,a.top);
    pinch.ids.clear();
    hand.anc=null;
  }
  const f=draw(1,seat).frame;
  const [x,y,w,h]=rect;
  assert.notStrictEqual(old,c.seating);
  assert.ok(f.top>=y+h || f.left>=x+w || f.right<=x || f.bottom<=y);
  const stable=c.seating;
  S.chartBar=rect.slice();draw(1,seat);assert.strictEqual(c.seating,stable);
  S.chartBar=null;draw(1,seat);assert.strictEqual(c.seating,stable);
});

test('Only the drawn surface opens, with a true empty centre and no inferred member',()=>{
  for (const dpr of [1,2,3]) {
    const {draw,cut,star,c,empty}=make(mouth,{dpr});
    const {frame}=draw();
    const y=c.ly;
    assert.equal(cut.pick(c.lx,y,8),null);
    const x=Math.ceil(frame.left+13);
    const door=cut.invitation(frame);
    assert.equal(door?.k,0);
    assert.equal(cut.pick(door.x,door.y,0)?.i,0);
    star.fly={};assert.equal(cut.invitation(frame),null);star.fly=null;
    const hit=cut.pick(x,y,0);
    assert.equal(hit?.t,'s');
    assert.equal(hit?.i,0);
    assert.equal(cut.pick(frame.left-17,y,9),null);
    star.study={eligible:[0],counts:[2]};
    assert.equal(cut.invitation(frame),null);
    assert.equal(cut.pick(x,y,0)?.t,'sa');
    star.study.counts[0]=0;
    assert.equal(cut.pick(x,y,0),null);
    star.study=null;
    star.sel=0;
    assert.equal(cut.pick(x,y,0),null);
    star.sel=-1;
    empty();assert.equal(cut.invitation(frame),null);
    assert.equal(cut.pick(x,y,0)?.t,'sa');
    draw(.4);
    assert.equal(cut.pick(x,y,0),null);
  }
  const blocked=make(mouth,{mask:()=>0});
  const {frame}=blocked.draw();
  assert.equal(blocked.cut.pick(frame.left+13,blocked.c.ly,9),null);
});

test('The opening keeps one line of real type, controls and the whole object disjoint',()=>{
  const {familyRoom} = runInNewContext(code.replace('({reliefType,carveFace})','({familyRoom})'),{clamp,smooth,lerp});
  for(const [w,h,foot] of [[320,568,68],[390,844,68],[568,320,50],[844,390,68],
    [960,634,62],[1280,720,70],[1440,900,72],[1680,1050,72]]) {
    const masks = [[0,h*.24-20,56,h*.52+40],[w*.5-89,h-foot-96,178,44],[w-58,18,44,44]];
    for (const [bw,bh] of [[176,44],[153,174],[284,298],[273,167]]) {
      for (const [ux,uy] of [[.52,.36],[.39,.51],[.64,.53],[.41,.38]]) {
        const x=w*.5,y=.56*h,seat={x:ux*w,y:uy*h,half:22};
        const frame={left:x-bw/2,top:y-bh/2,right:x+bw/2,bottom:y+bh/2,em:300};
        const fit=familyRoom(frame,seat,w,h,foot,masks);
        assert.ok(fit && fit.scale <= 1 && fit.scale >= .29, [w,h,bw,bh,ux,uy].join('/'));
        const l=x+fit.dx-fit.scale*bw/2,r=l+fit.scale*bw;
        const t=y+fit.dy-fit.scale*bh/2,b=t+fit.scale*bh;
        assert.ok(l>=17 && t>=53 && r<=w-16 && b<=h-foot-11);
        for(const [px,py,pw,ph] of [...masks,[seat.x-24,seat.y-24,48,48]]) {
          assert.ok(l>=px+pw || r<=px || t>=py+ph || b<=py);
        }
      }
    }
  }
});

test('The measured rail includes the complete touch extension, even at rest',()=>{
  const mount=readFileSync(new URL('../sky/mount.mjs',import.meta.url),'utf8');
  const css=readFileSync(new URL('../drift-layer.css',import.meta.url),'utf8');
  const extension=Number(/#lvl::before\s*\{[^}]*inset:\s*-(\d+)px\s+0/.exec(css)?.[1]);
  assert.ok(extension>0);
  const a=mount.indexOf("const rail = document.getElementById('lvl');");
  const b=mount.indexOf('return out;',a);
  assert.ok(a>0 && b>a);
  for (const width of [30,56,63]) {
    const r={left:9,top:142,width,height:274};
    const [hit]=runInNewContext('(()=>{const out=[];'+mount.slice(a,b)+'return out;})()', {
      box:{left:9,top:22}, document:{getElementById:()=>({getClientRects:()=>[r],getBoundingClientRect:()=>r})}
    });
    assert.deepEqual(Array.from(hit),[0,120-extension,Math.max(56,width),274+2*extension]);
  }
});
