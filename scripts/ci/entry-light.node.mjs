import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = f => readFileSync(new URL('../../prototypes/corridor/'+f,import.meta.url),'utf8');
const mount = source('sky/mount.mjs'), world = source('sky/star7/sky-world.js');
function clip(source, from, to) {
  const i=source.indexOf(from), j=source.indexOf(to,i+from.length);
  assert.ok(i>=0 && j>i, from);
  return source.slice(i,j);
}
function seam(engine='star7',location={}) {
  const dataset={}, listeners=new Map(), status={};
  let time;
  const window={
    addEventListener(kind,fn,{capture,passive}) {
      assert.ok(capture && passive); listeners.set(kind,fn);
    },
    removeEventListener(kind,fn,capture) {
      assert.equal(capture,true);
      assert.equal(listeners.get(kind),fn);
      listeners.delete(kind);
    },
  };
  const api = runInNewContext(clip(mount,'function markStarEntry()', 'const here =')+
    '\nmarkStarEntry(); ({settle})',{window,document:{documentElement:{dataset}},location,status,
      engineChoice:()=>engine,
      setTimeout:(fn,ms)=>{assert.ok(ms>0 && ms<=1500);time=fn;return 41;},
      clearTimeout:id=>{assert.equal(id,41);time=null;}});
  return {dataset,status,listeners,settle:api.settle,expire:()=>time?.(),timer:()=>time};
}
test('Only a bare Star7 visit borrows the transient invitation, never a deep link or another owner',()=>{
  for(const args of [['kyoto'],['v3'],['one'],['star6'],['star7',{search:'?read=a'}],
      ['star7',{hash:'#pending'}],['star7',{search:'?sky=1&skydir=star7'}]]) {
    const q=seam(...args);
    assert.equal(q.dataset.bunkiEntry,undefined);
    assert.equal(q.listeners.size,0);
    assert.equal(q.timer(),undefined);
  }
});
test('No input trap, no permanent missing invitation, and a late mount cannot rearm it',()=>{
  for(const event of ['pointerdown','keydown','wheel','gave-back','off','stood-down','mounted','timeout']) {
    const q=seam();
    assert.equal(q.dataset.bunkiEntry,'stars');
    q.settle('loading');
    assert.equal(q.dataset.bunkiEntry,'stars');
    if(event==='timeout') q.expire();
    else if(['pointerdown','keydown','wheel'].includes(event)) q.listeners.get(event)();
    else q.settle(event,'fixture');
    assert.equal(q.dataset.bunkiEntry,undefined,event);
    assert.equal(q.listeners.size,0);
    assert.equal(q.timer(),null);
    q.settle('mounted');
    assert.equal(q.status.state,'mounted');
    assert.equal(q.dataset.bunkiEntry,undefined);
  }
});
test('An intro is an extra measured host exclusion, including when its width exceeds that of a button',()=>{
  const src=clip(mount,'clear: () => {','canOpen: (t) =>');
  let show=true, rail=null;
  const button={getClientRects:()=>[1], getBoundingClientRect:()=>({left:11,top:28,right:55,bottom:72,width:44,height:44})};
  const notice={getClientRects:()=>show?[1]:[], getBoundingClientRect:()=>({left:0,top:76,right:234,bottom:120,width:234,height:44})};
  const host={getBoundingClientRect:()=>({left:10,top:18,right:330,bottom:675})};
  const document={querySelector:sel=>sel.includes('.pl-intro')?notice:button,
    getElementById:id=>id==='lvl'?rail:null};
  const get=standing=>Array.from(runInNewContext('({'+src+'}).clear()',
    {document,host,standing,OVER_SKY:['#prototype-open']}),r=>Array.from(r));
  assert.deepEqual(get('star7'),[[1,10,44,44],[0,58,224,44]]);
  assert.deepEqual(get('kyoto'),[[1,10,44,44]]);
  show=false;
  assert.deepEqual(get('star7'),[[1,10,44,44]]);
  rail=button;
  assert.deepEqual(get('star7'),[[1,10,44,44],[1,-10,56,84]]);
  show=true;
  assert.deepEqual(get('star7'),[[1,10,44,44],[0,58,224,44],[1,-10,56,84]]);
});
const core=runInNewContext(source('sky/star6/sky.js')+'\nwindow.BunkiSky',{window:{}});
const {clamp,smooth,lerp}=core.tools;
const clearance=clip(world,'function maskAt(x, y)', 'function drawField(dt)');
const relief=clip(world,'const reliefType = (() => {', 'function reliefPoint(');
const clearFace=clip(relief,'function clear(x,y,w,h)', '\n      }')+'\n}';
const ink=runInNewContext(clip(world,'function entryInk(', 'function drawStars(')+'\n({entryInk,entryHit})');
const home=()=>({sel:-1,word:-1,fly:{arrive:true},entryK:-1,fzS:0,fzTo:0});
test('The real arrival admits ink. Never confer that privilege on a different flight or a stale hand.',()=>{
  const mode=(over={},priority=-1,handK=undefined,dim=0,quiet=true)=>
    ink.entryInk({...home(),...over},priority,handK,dim,quiet);
  assert.equal(mode(),'front');
  assert.equal(mode({fly:null}),'front');
  for(const o of [{fly:{}},{fly:{arrive:false}},{fly:{arc:true}},{word:0},{wv:{}},{wvOut:{}},{fzS:.02},{fzTo:1},{sel:1}])
    assert.equal(mode(o),'none');
  assert.equal(mode({},-1,undefined,.03),'none');
  assert.equal(mode({},-1,undefined,0,false),'none');
  assert.equal(mode({entryK:0,fly:null},0,0),'hold');
  assert.equal(mode({entryK:0,sel:0,fly:{arc:true}},0),'hold');
  for(const m of [mode({entryK:0},1,1),mode({entryK:1},1,0),mode({entryK:1,wv:{}},1,1),
     mode({entryK:1},1,1,0,false),mode({entryK:-1},1,1),mode({entryK:1},1)]) assert.equal(m,'none');
});
test('Only painted text, never a blank atlas or dim retreat, earns an early hit',()=>{
  const hit=ink.entryHit;
  assert.equal(hit(.55,18,false,true,.55),true);
  for(const p of [[1,48,false,true,0],[1,48,false,true,.54],[.54,48,false,true,1],
      [1,17.9,false,true,1],[1,41,true,true,1],[1,48,false,true,NaN]])
    assert.equal(hit(...p),false);
});
test('Attempt at most one type cut, at real projected size, after clearance. No allocation means no ink.',()=>{
  const slice=[
    clearance,clearFace,'const reliefType={clear}, star=st;',
    clip(world,'function roomAtRest7(', 'function ygFree('),
    clip(world,'const pageArea = Wd *','let capsDone ='),
    clip(world,'const seal = W.figRed && W.radM?.[k] ===', 'st.on[k] = on ? 1 : 0;'),
  ].join('\n');
  function frame(over={}) {
    let cuts=0;
    const ctx={k:1,priority:-1,mode:'front',attempted:false,fig:true,c:{i:2,lit:{x:1}},cs:29,frontCi:2,
      opening:true,isSel:false,SA:{done:false},clearAt:()=>true,ygFree:()=>1,X:84,Y:140,m:.9,
      fall:1,hullOn:false,farK:1,sel:-1,flyHide:false,isAnk:false,mate:false,
      st:{ownK:[0,0],on:[0,0],dx:[0,0],dy:[0,0],nShown:0},
      first:-1,placed:-1,hand:{},S:{W:390,H:844,foot:70},W:{figRed:false},Wd:390,Hd:844,sm:true,
      unit:48,up:30,wvOn:false,arrival7:{},moonK:()=>1,frame:null,
      clamp,smooth,lerp,WR_ON:.42,WR_OFF:.38,spriteFor:()=>{cuts++;return {};},D:{kanji:[[],['空']]},d:2,CUT_MAX:190,radMarks:()=>null,...over};
    const q=runInNewContext(slice+'({on,leadReady,attempted})',ctx);
    return [q.on,q.leadReady,q.attempted,cuts];
  }
  assert.deepEqual(frame(),[true,true,true,1]);
  for(const over of [{cs:27.95},{fig:false},{c:{i:3,lit:{x:1}}},{clearAt:()=>false},
        {ygFree:()=>0},{farK:0},{fall:.1},{attempted:true},{opening:false},{mode:'hold',opening:false,priority:0}])
    assert.deepEqual(frame(over),[false,false,!!over.attempted,0]);
  assert.deepEqual(frame({spriteFor:()=>null}),[false,false,true,0]);
  assert.deepEqual(frame({SA:{done:true}}),[true,true,true,0]);
  assert.deepEqual(frame({mode:'hold',opening:false,priority:1,root:true}),[true,true,true,1]);
  const face={left:72,right:158,top:90,bottom:185,alpha:.72};
  assert.deepEqual(frame({frame:face}),[false,false,false,0]);
  assert.deepEqual(frame({frame:{...face,alpha:.41}}),[true,true,true,1]);
  const grip={hand:{kind:'drag',inkGrip7:1,anc:{k:1}},frame:face,clearAt:()=>false};
  assert.deepEqual(frame(grip),[true,true,true,1]);
  assert.deepEqual(frame({...grip,hand:{...grip.hand,anc:{k:2}}}),[false,false,false,0]);
  assert.deepEqual(frame({...grip,S:{W:390,H:844,foot:70,mask:[[84,140,25,30,7,1]]}}),[false,false,false,0]);
  assert.deepEqual(frame({...grip,moonK:()=>.5}),[false,false,false,0]);
});

test('a projected glyph keeps its face, trim, recess and empty counter distinct through zoom',()=>{
  const geometry=clip(world,'function carveFace(', 'function reliefPoint(');
  // Synthetic square ring in the type cutter's red channel. None of the
  // projection, mesh, hit or grip paths are replaced by the fixture.
  const data=new Uint8ClampedArray(240*256*4);
  for(let y=44;y<204;y++) for(let x=40;x<200;x++)
    if(x<64 || x>=176 || y<68 || y>=180) data[(240*y+x)*4]=255;
  const sx2={fillText(){},fillRect(){},getImageData:()=>({data})};
  for(const dpr of [1,2,3]){
    let vertexData,drawn;
    const gl={useProgram(){},uniform2f(){},uniform4f(){},bindVertexArray(){},bindBuffer(){},
      bufferSubData:(_,i,vertices)=>{vertexData=vertices;},
      drawArrays:(_,i,n)=>{drawn=n;}};
    const c={i:0,ch:'口',realm:0,figN:4,ok:true,b7D:600,b7k:1,b7u:13,b7v:-11,uc:38,m:1,figR:3.4,fx:0,fy:0,lx:190,ly:370};
    const star={u:1,cons:[c],con:[0],study:{code:'N5',counts:[2],eligible:[true]},sel:-1,fzS:0};
    const W={fonts:true,byKanji:new Map([[c.ch,0]])};
    const S={W:390,H:844,foot:68,dpr,px:195,py:422,mask:[[28,422,28,190,5,1]],clear:[[0,232,56,380]],
      pal:{c:[[0,0,0],null,null,[.35,.5,.2]],text:[1,.94,.81],mistA:[.3,.5,.7]}};
    const face=runInNewContext(clearance+geometry+'\nreliefType',{S,W,star,sx2,gl,lerp,clamp,smooth,
      VSTR:10,P:{line:{u:{}}},vaoLin:{},bLin:{},LENS:{bx:0,by:0},FONT_W:()=>'',swX:()=>0,swY:()=>0,
      familyWords:()=>[1]});
    function paint(k,alpha=1){
      face.reset();
      assert.ok(face.fit(c,alpha,{x:195,y:235,half:19,k})>0);
      face.draw(S.W*dpr,S.H*dpr);
      assert.equal(drawn,3*face.triangles);
      assert.ok(drawn>0 && drawn<54000 && vertexData.every(Number.isFinite));
      return face.frame;
    }
    const first=paint(0);
    assert.equal(face.pick(first.cx,first.cy,9),null);
    assert.equal(face.grip(first.cx,first.cy),null);
    let hits=0;
    const grips=[];
    for(let i=0;i<drawn*10;i+=30) {
      const x=(vertexData[i]+vertexData[i+10]+vertexData[i+20])/(3*dpr);
      const y=(vertexData[i+1]+vertexData[i+11]+vertexData[i+21])/(3*dpr);
      const hit=face.pick(x,y,0);
      if(!hit) continue;
      assert.equal(hit.t,'s'); assert.equal(hit.i,0);
      const grip=face.grip(x,y), point=[];
      assert.ok(grip && face.follow(grip,c,point));
      assert.ok(Math.hypot(x-point[0],y-point[1])<.01);
      grips.push({grip,x,y,material:vertexData[i+3]});
      hits++;
    }
    assert.ok(hits>0 && grips.some(g=>g.grip.depth>0));
    assert.deepEqual([...new Set(grips.map(g=>g.material))].sort(),[-1100,-1200,-1300]);
    const {x,y,grip}=grips.find(g=>g.material===-1100);
    star.study.eligible[0]=false;
    assert.equal(face.pick(x,y,0).t,'sa');
    star.study.counts[0]=0; assert.equal(face.pick(x,y,0),null);
    star.study.counts[0]=2; star.study.eligible[0]=true;
    S.mask.push([x,y,10,10,1,1]); assert.equal(face.grip(x,y),null); S.mask.pop();
    c.uc*=1.18; c.lx+=11; c.b7u-=21;
    const before=[];
    assert.ok(face.follow(grip,c,before));
    const zoomed=paint(1), after=[];
    assert.equal(zoomed.stamp,first.stamp);
    assert.ok(face.follow(grip,c,after));
    assert.ok(Math.hypot(before[0]-after[0],before[1]-after[1])<.01);
    assert.equal(face.pick(...after,0)?.i,0);
    paint(1,.55); assert.equal(face.pick(...after,0),null);
    star.study.code='N4'; paint(1);
    assert.equal(face.follow(grip,c,[]),false);
  }
});
