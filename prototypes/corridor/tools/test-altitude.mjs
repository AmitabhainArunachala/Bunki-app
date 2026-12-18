// Run inside the coordinator's isolated copy after applying the contender.
// No product data, browser, network, or GPU. The tested routines come from
// the applied source. The only generated objects are tiny synthetic scenes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const mode = process.env.ALTITUDE_MODE || 'both';
assert.ok(['both','labels','relief'].includes(mode));
const file = join(process.env.ALTITUDE_ROOT || process.cwd(), 'prototypes/corridor/sky/star7/sky-world.js');
const code = readFileSync(file, 'utf8');
const between = (start, stop) => {
  const a = code.indexOf(start), b = code.indexOf(stop, a + start.length);
  assert.ok(a >= 0 && b > a, 'Missing block ' + start);
  return code.slice(a,b);
};
const oneLine = start => between(start, '\n');
const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
const smooth = (a,b,x) => { const t = clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };
const lerp = (a,b,t) => a+(b-a)*t;
const near = (a,b,t=1e-5) => assert.ok(Math.abs(a-b) <= t, String(a)+' far from '+b);
function setup() {
  const pal = {c:[[.02,.05,.09],[],[.16,.23,.42]], cord:[.76,.21,.13],
    textFar:[.36,.58,.7], mistA:[.47,.59,.71], text:[.95,.93,.91], mark:[1,.8,.56]};
  const S = {W:320,H:640,foot:0,small:true,reduced:false,t:4,dpr:2,pal};
  const W = {figRed:true,fonts:true,inkW7:.27,radM:['1'],front:[0]};
  const star = {u:40,unit:40,fzS:0,wvK:0,diveZ:0,sel:-1,hold1:0,hold0:0,con:[0,0,0],role:[0,0,0],
    seaY:601,ph:[.3,.1,.2,.9,.8,.4],on:[0,0,0],cs:[30,26,25],lines:0,aHits:[],nHits:[]};
  const labels=[], lines=[], draws=[], LENS={bx:0,by:0,K:0,pX:0,pY:0,mF:1};
  const pushLabel=(...args)=>labels.push(args);
  const pushLine=(...args)=>lines.push(args);
  const fadeTo=(a,v,d)=>S.reduced?v:a+clamp(v-a,-d,d);
  return {S,W,star,labels,lines,draws,LENS,clamp,smooth,lerp,pushLabel,pushLine,fadeTo,maskAt:()=>1,moonK:()=>1};
}
test('whole source parses before any isolated claims',()=>{ new vm.Script(code,{filename:file}); });

if (mode !== 'labels') {
  function scene(washed=false) {
    const e=setup(), {S,star,draws,lines}=e;
    const noop=()=>{};
    let upload;
    const gl={TRIANGLES:4,ARRAY_BUFFER:11,bindVertexArray:noop,bindBuffer:noop,useProgram:noop,uniform2f:noop,
      bufferSubData(target,offset,arr){assert.equal(target,11);assert.equal(offset,0);upload=Array.from(arr);},
      drawArrays(kind,offset,n){assert.equal(kind,4);assert.equal(offset,0);assert.equal(n*10,upload.length);draws.push(upload);}};
    const c={i:0,C:[0,0,0],b7D:900,b7k:1,b7u:0,b7v:0,b7t0:1,b7t2:0,b7n0:0,b7n2:1,
      ok:true,figR:114,uc:40,ab:40,m:1,ink7:1,lx:160,ly:300,fx:2,fy:-1,
      fig:[[-52,0,0,0,0,0,52,0,0]],figK:[[0,1,2]],sOn:[0],sA:[0],sAt:-1};
    const context={...e,gl,vaoLin:1,bLin:2,P:{line:{p:0,u:{uRes:0}}},VSTR:10,MAXL:11000,nLab:0,DIVE_Z:.3,
      wash: washed ? {pt:(...args)=>lines.push(args),end:noop} : null,fl2:[0,0],sp4:[],
      view:{eye:[0,0,-900],fwd:[0,0,1],right:[1,0,0],up:[0,1,0]}};
    Object.assign(S,{Fz:900,px:160,py:300});
    star.cons=[c];
    const routines=[
      between('    const FX = new Float32Array(72)','    function figSeg('),
      between('    const bb = [0, 0, 0];','    const layOf ='),
      between('    function sproj(P, o, out)',"    /** The direction the stars"),
      oneLine('    const swF = '),oneLine('    function starFloat('),
      '({relief,reliefAxis,reliefPoint,lpt,starFloat,figStroke,FX,FY,FZ7})'
    ].join('\n');
    return {...e,c,context,...vm.runInNewContext(routines,context)};
  }
  test('same projected point as a real local-axis displacement, for a lateral approach and reversal',()=>{
    const {c,reliefAxis,reliefPoint,lpt}=scene();
    const observations=[];
    for (let j=0;j<=32;j++) {
      const i=Math.min(j,32-j), D=1400-55*i, u=64,v=-44,d=45,h=117;
      Object.assign(c,{b7D:D,b7k:900/D,b7u:-280+23*i,b7v:12+3*i,m:1.05});
      const front={P7:[u,v,d],o7:0}, actual={P7:[u+.112*h,v+.202*h,d+h],o7:0};
      lpt(c,front,1);lpt(c,actual,1);
      const axis=[], p=[];
      reliefAxis(c,axis);
      assert.equal(reliefPoint(axis,front[0],front[1],axis[2]/front[2],h,p),true);
      near(p[0],actual[0],1e-9);near(p[1],actual[1],1e-9);near(p[2],actual[2]/front[2],1e-9);
      const state=[...p,p[0]-front[0],p[1]-front[1]];
      if (j<17) observations.push(state); else assert.deepEqual(state,observations[i]);
    }
    assert.ok(observations[0][3]<-5 && observations[16][3]>5, 'the visible side changes');
    assert.ok(observations[0][2]-observations[16][2]>.06, 'the rear actually foreshortens');
    assert.equal(reliefPoint([0,0,1],1,2,-1,7,[]),false);
  });
  for (const wash of [false,true]) test('real '+(wash?'wash':'fine')+' spline and mesh meet the same moving glyph on every frame',()=>{
    const {c,S,star,LENS,context,relief,draws,lines,figStroke,starFloat,FX,FY,FZ7}=scene(wash);
    const poses=[];
    for (let j=0;j<=24;j++) {
      const i=Math.min(j,24-j), D=1200-48*i;
      Object.assign(c,{uc:40*900/D,ab:40*900/D,b7D:D,b7k:900/D,b7u:-50+i*8});
      context.view.eye=[c.b7u,0,-D];
      LENS.bx=3-i*.5; S.t=3+.05*i;
      relief.reset(); lines.length=0; draws.length=0;
      figStroke(c,0,S.pal.cord,1,1,1,j+1,.1,false);
      relief.draw(640,1280);
      assert.ok(lines.length>2 && relief.faces>2 && relief.width>8);
      assert.equal(draws.length,1); assert.equal(draws[0].length,relief.faces*300);
      assert.ok(draws[0].every(Number.isFinite));
      const f=[];
      starFloat(1,c,true,star.u*900/D,0,S.t,f);
      near(FX[1],c.lx+f[0]+LENS.bx,3e-5); near(FY[1],c.ly+f[1],3e-5); near(FZ7[1],D,.001);
      const front=lines.some(l=>Math.hypot(l[0]-FX[1],l[1]-FY[1])<.001);
      assert.ok(front,'no gap at middle glyph');
      const frontShared=draws[0].some((v,q)=>q%10===0 && Math.hypot(v/2-FX[1],draws[0][q+1]/2-FY[1])<.001);
      assert.ok(frontShared,'last face closes on brushed spline');
      if (j<13) poses.push(draws[0]); else assert.deepEqual(draws[0],poses[i]);
    }
  });
  test('single seal and ink-only glyph have distinct surfaces and bounded cost',()=>{
    const {c,S,labels,relief,draws}=scene();
    relief.seal(c,160,300,26,1,1);
    assert.ok(relief.faces>=2 && relief.faces<=5);
    const mask={id:'synthetic-two-channel'};
    relief.cut(c,160,300,48,1,mask,true,1,1);
    assert.ok(labels.length>=2 && labels.length<=12);
    assert.ok(labels.every((p,i)=>p[3]===mask && p[2]<48 && p[8]>0 && (!i || p[2]>labels[i-1][2])));
    for(let i=0;i<200;i++) relief.cut(c,160,300,48,1,mask,true,1,1);
    assert.ok(labels.length<=90); assert.equal(labels.length,relief.slices);
    for(let i=0;i<300;i++) relief.stroke(c,116,300,900,200,300,900,1);
    assert.equal(relief.faces,240);assert.ok(relief.skipped>0);
    relief.draw(S.W,S.H);assert.equal(draws.length,1);assert.equal(draws[0].length,72000);
    relief.reset(); assert.equal(relief.slices+relief.skipped+relief.faces+relief.width,0);
  });
  test('reduced motion is time-independent and inactive projections emit no geometry',()=>{
    const {c,S,star,relief,draws,labels,figStroke}=scene();
    S.reduced=true;c.fx=c.fy=0;
    for (const t of [1,110]) {
      S.t=t; relief.reset(); figStroke(c,0,S.pal.cord,1,1,1,t,.1,false); relief.draw(640,1280);
    }
    assert.equal(draws.length,2);assert.deepEqual(draws[0],draws[1]);
    for(const [obj,key,value] of [[star,'wvK',1],[star,'fzS',1],[star,'diveZ',.3],[c,'ok',false],[c,'b7D',0],[c,'m',0]]) {
      const old=obj[key]; obj[key]=value; relief.reset();
      relief.stroke(c,116,300,900,200,300,900,1);
      relief.seal(c,160,300,29,1,1);relief.cut(c,160,300,50,1,{},true,1,1);
      relief.draw(640,1280);assert.equal(draws.length,2);assert.equal(labels.length,0);
      obj[key]=old;
    }
    assert.match(code,/if \(c\.figN >= 3 && solid < \.995 && la > \.001\).*figStroke/);
    assert.match(code,/const lineLight = !dormant && st\.fzS < \.16 && c\.i === frontCi/);
    // The selected character now has its own front and sides. Replacing it
    // with a square block or a stripe through the letters is a regression.
    assert.doesNotMatch(code,/relief\.seal\(|\bseal7\b|\bwashStroke\(/);
    assert.match(code,/reliefType\.open\(c,D\.kanji\[k\]\[0\],sp,X,Y,cs,/);
    assert.match(code,/if \(!leaf && \(fig \|\| sel1\)\) relief\.cut\(c, X, Y/);
    assert.match(code,/if \(leaf && slot < nLab\) lab\[slot\*LSTR\+18\] \*= -1/);
    assert.match(code,/relief\.draw\(rw, rh\)/);
  });
}

if (mode !== 'relief') {
  function typeScene(width=320,lang='en') {
    const e=setup(),{S,W,star}=e;
    S.W=width;S.small=width<800;S.mask=[[width-31,340,22,176,20,1],[26,303,19,202,10,1]];
    const noop=()=>{};
    const spriteFor=(id,text,kind,px)=>({id,text,px,tw:px*[...text].reduce((n,c)=>n+(/^[ -~]$/.test(c) ? .53 : 1),0)});
    const spW=(sp,size)=>sp.tw*size/sp.px;
    const context={...e,reliefType:{frame:null,clear:()=>true},inkUnder:noop,pushKno:noop,opt:{lang},spriteFor,spW,edgeK:()=>1,
      starTitle:c=>({rd:'ジョ・おんな・ニョウ',gl:'woman',old:'',all:'see all'})};
    const f=vm.runInNewContext([
      oneLine('    function familyCount('),oneLine('    const homeWords = '),
      between('    function nativeSpan(', '    const figC = '),
      between('    const YG = { cell:','    /* how large a star'),
      between('    const WR_ON = ','    function drawStarField('),
      '({framedMember,familyLine,heldLine,heldParts,nativeSpan,inkCentre,visibleInk,ygAdd,ygFree,ygReset,capGeom,starCaps})'
    ].join('\n'),context);
    f.ygReset();
    return {...e,...f,context,spW};
  }
  for(const width of [320,390,1280]) for(const lang of ['ja','en']) {
    test('native family name, full count and door stay outside painted controls at '+width+' '+lang,()=>{
      const {S,familyLine,labels,star,spW,nativeSpan}=typeScene(width,lang);
      familyLine({cnt:42,i:7,ch:'女'},width-38,325,1);
      assert.equal(star.aHits.length,1);
      const h=star.aHits[0], [lo,hi]=nativeSpan(h.y,22,width,S.small,S.mask);
      assert.equal(h.ci,7);assert.equal(h.h,44);assert.ok(h.w>=44 && h.x-h.w/2>=lo-1e-6 && h.x+h.w/2<=hi+1e-6);
      assert.equal(labels[0][3].text,'女');assert.ok(labels[0][2]>=28);
      assert.equal(labels.at(-2)[3].text,lang==='ja'?'42字':'42 kanji');
      assert.equal(labels.at(-1)[3].text,lang==='ja'?'一覧':'see all');
      for(const [x,y,size,sp] of labels) {
        const half=spW(sp,size)/2;
        assert.ok(x-half>=lo-1e-6 && x+half<=hi+1e-6);near(y,h.y);
        if (/[一-龯]/u.test(sp.text)) assert.ok(size>=18);
      }
    });
  }
  test('a chart name selects its own displayed key before a brighter neighbour in the same family',()=>{
    const {W,star,framedMember}=typeScene();
    W.byKanji=new Map([['女',1],['別',2]]);
    star.con=[7,7,19];star.role=[0,0,0];
    const c={i:7,key:'女',figN:2,members:[0,1]};
    assert.equal(framedMember(c),1);
    assert.equal(framedMember({...c,key:'別'}),0);
    assert.equal(framedMember({...c,key:'未'}),0);
    assert.equal(framedMember({...c,figN:0}),-1);
    star.role[1]=1;
    assert.equal(framedMember(c),0);
  });
  test('family action respects actual seal ink throughout a small touch and reversal',()=>{
    for(const width of [320,390,1280])for(const lang of ['en','ja'])for(const dy of [0,1,2,3,5,8,13,8,5,3,2,1,0]){
      const {S,familyLine,star,ygAdd}=typeScene(width,lang);
      S.H=688;S.foot=60;const ink={half:32.74,y:399.5+dy};
      ygAdd(width*.5,ink.y,ink.half,ink.half,1);
      familyLine({cnt:1,i:4,ch:'父'},width*.5,458,1,ink);
      assert.equal(star.aHits.length,1);
      const hit=star.aHits[0];
      assert.ok(hit.h>=44&&hit.w>=44&&Math.abs(hit.y-ink.y)>ink.half+hit.h/2);
      assert.equal(hit.ci,4);
    }
  });
  test('reading survives a narrow view, no partial gloss, no invented components or placeholders',()=>{
    const {S,labels,heldLine,heldParts,spW,nativeSpan,familyLine,star,context}=typeScene();
    const rdT='ジョ・おんな・ニョウ',glT='woman with a very wide gloss';
    heldLine(0,{rdT,glT},275,315,1);
    assert.equal(labels.length,1);assert.equal(labels[0][3].text,rdT);
    const [lo,hi]=nativeSpan(315,12,S.W,true,S.mask);
    const [x,,size,sp]=labels[0];assert.ok(x+spW(sp,size)/2<=hi+1e-6 && x-spW(sp,size)/2>=lo-1e-6);
    labels.length=0;heldParts(0,{pts:[{ch:'女',gl:glT},{ch:'子',gl:'child'}]},38,340,1);
    assert.deepEqual(labels.map(l=>l[3].text),['女','＋','子']);
    labels.length=0;context.spriteFor=()=>null;
    familyLine({cnt:1,i:8,ch:'父'},160,330,1);
    assert.equal(labels.length+star.aHits.length+star.nHits.length,0);
  });
  test('fading label keeps room, yields it before impact and never remains at 17.99px',()=>{
    const {S,visibleInk,ygFree,ygAdd}=typeScene();
    assert.equal(visibleInk(1,3,4,.125,17.99,true,true),0);
    assert.equal(visibleInk(1,3,4,.125,18,true,false),0);
    const outgoing=visibleInk(1,3,4,.125,18,false,true);
    near(outgoing,.875);ygAdd(143,257,15,16,1);
    assert.equal(visibleInk(outgoing,4,5,.125,19,true,ygFree(161,257,15,16)>.96),0);
    assert.equal(visibleInk(outgoing,4,5,.125,19,true,ygFree(198,257,15,16)>.96),1);
    S.reduced=true;assert.equal(visibleInk(1,5,6,.125,19,false,true),0);
    assert.match(code,/ca >= 0\.55 && cs >= 18 && !wvOn/);
    assert.match(code,/if \(al >= 0\.55\) st\.fHits\.push/);
  });
  test('commonest word follows its moving stamp and yields its entire footprint on reversal',()=>{
    const {S,star,capGeom,starCaps,ygAdd,ygReset,context}=typeScene();
    S.frame=21;
    Object.assign(star,{cons:[{m:1,lit:{x:1},capE:1,fall:1}],selS:{x:0},homed:[[0]],ss:[42],
      rf:[1],sy:[260],sx:[150],dx:[-3],dy:[6],ca:[1],wl:[2],order:[0],layMark:[0],
      wC:[1],won:[0],capAt:[0],capW:[0],waAt:[20],wa:[1]});
    const [x,y,s,hw,hh]=capGeom(0,0);
    assert.equal(x,147);assert.ok(s>=18 && y-hh>266+30*.69);
    ygAdd(147,266,.69*30+1,.69*30+1,1);
    starCaps(42);assert.equal(star.capW[0],1);
    ygReset();ygAdd(x+hw-1,y,15,15,1);S.frame++;
    starCaps(42);assert.equal(star.capW[0],-1);
    // A real standalone face has its own hit. Do not label a second
    // member beneath it until the reader moves past that face.
    ygReset();S.frame++;context.reliefType.frame={door:{k:0}};
    starCaps(42);assert.equal(star.capW[0],0);
    ygReset();S.frame++;context.reliefType.frame={door:null};
    starCaps(42);assert.equal(star.capW[0],1);
  });
}
