// Source-bound geometry and navigation checks. No DOM, GL, network or learner store.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {makeNightIndex} from '../sky/star7/night-index.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const source=read('sky/star7/sky-world.js');
const toolkit=read('sky/star6/sky.js');
function range(first,last,src=source) {
  const a=src.indexOf(first), b=src.indexOf(last,a+first.length);
  assert.ok(a>=0 && b>a,first+' … '+last);
  return src.slice(a,b);
}
const line=(a,src)=>range(a,'\n',src);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t);};
const D=JSON.parse(read('data/share_alike/sky.json'));
const stars=JSON.parse(read('sky/star6/sky-stars.json'));
const W={
  D,nk:D.kanji.length,n:D.words.length,byKanji:new Map(D.kanji.map(([ch],i)=>[ch,i])),
  rd:D.words.map(w=>w[1]),lvl:D.words.map(w=>w[3]),front:[],lens:'star',
  fam:D.kanji.map(()=>[]),
};
D.words.forEach((w,i)=>w[4].forEach(k=>W.fam[k].push(i)));
const S={}, view={eye:[],fwd:[],right:[],up:[]};
const star=W.star={sel:-1,places:[],wHits:[],pHits:[],vHits:[]};
const code=[
  line('const mulberry =',toolkit), 'const T={mulberry};',
  range('const REALMS = [','\n  ];')+'\n];',line('const RE = '),line('const SPREAD = ['),line('const STAR_R = '),
  line('const wideOf = '),line('const familyWords = '),line('const CAP = 320'),
  range('function respace(J)', 'function starStand('),
  range('function familyMoments(', 'star.ok = true;')+'star.ok = true;}',
  range('const strokeMeasures = ', '/* The front of a family stays'),range('function framedMember(', 'function familyLine('),
  range('function sproj(', 'function sray('),range('function basis7(', 'function starLens('),
  range('const bb = [0, 0, 0];','const layOf = '),line('const layOf = '),
  line('const fld7 = '),line('const starSize = '),
  range('const AN = {', "/** The touched star's ring"),
  range('const HANC = ','function wordCurve('),
  range('function portrait7(', 'function starSelHere('),
  range('W.starMore = ','W.starWhy = '),
  'W.starForm=writtenForm7;setStars(stars);',
  '({portrait7,closeSize7,typeFactor7,starLayout,wordLayout,starSize,planeM,fieldSpread7,dustSpread7,sproj,basis7,lpt,lptD,layOf})',
].join('\n');
const api=runInNewContext(code,{W,star,S,view,stars,Set,clamp,smooth,lerp,TAU:Math.PI*2,
  LENS:{mr:0},opt:{lang:'en'},hand:{anc:null},grabbed:false,pinch:{ids:new Map()}});
const sizes=[[320,568,68],[390,844,68],[568,320,50],[960,634,62],[1440,900,70]];
function room(width,height,foot) {
  const small=width<=600;
  Object.assign(S,{W:width,H:height,foot,small,px:width/2,py:(height-foot)*.478,
    F:Math.max(360,Math.min(width,height-foot)*1.3),
    clear:[[0,40,56,height-90],[width-50,64,50,Math.max(40,height-160)]]});
}
// Feed the real point and family back through the independent forward projection.
// Camera and glyph size must agree even when the eye reaches its height limit.
function project(k,shot) {
  const {E,a,p,lf,rise}=shot;
  const c=star.cons[star.con[k]], off=c.off||[0,0,0], to=c.off7||[0,0,0];
  const C=c.C.map((v,i)=>v+to[i]-off[i]);
  const P=C.map((v,i)=>v+star.P[3*k+i]-c.C[i]);
  const local={...c,C,m:c.m7||api.planeM()[0]};
  const f=Math.sin(a),g=Math.cos(a),t=Math.cos(p),s=Math.sin(p);
  Object.assign(view,{eye:E,fwd:[f*t,s,g*t],right:[g,0,-f],up:[-f*s,t,-g*s]});
  S.Fz=Math.exp(lf);
  const b=[],q=[];
  if(!api.sproj(C,0,b) || !api.sproj(P,0,q)) return null;
  local.lx=b[0]; local.ly=b[1]; api.basis7(local,E,b[2]);
  if(star.role[k]===0) api.lpt(local,q,1);
  else api.lptD(local,q,api.layOf(k),api.fieldSpread7(local.m,api.dustSpread7(local.m)));
  return [q[0],q[1],api.starSize(k,star.u*q[2],local.m)*api.typeFactor7(k)*rise];
}

test('Every mapped letter lands on its printed position with a bounded lens',()=>{
  let n=0;
  for(const size of sizes){
    room(...size);
    const target=api.closeSize7(S.W,S.H-S.foot,S.small);
    for(const k of star.order){
      const shot=api.portrait7(k,target), ch=D.kanji[k][0];
      assert.ok(shot && Math.exp(shot.lf)<=1.220001*S.F,ch);
      const q=project(k,shot);
      assert.ok(q && Math.hypot(q[0]-S.px,q[1]-S.py,q[2]-target)<.01,ch);
      n++;
    }
  }
  assert.equal(n,2035*sizes.length);
});
test('A selected letter occupies its reading size after rotation, on Back and mid-turn',()=>{
  const k=W.byKanji.get('語'), star=W.star;
  const state={
    W,S,star,pt:{down:false},hand:{anc:null},pinch:{ids:new Map()},wh:{po:0,pp:0},
    tgt:{},cam:{a:0,yaw:{x:0},pitch:{x:0,v:0}},nearby:null,
    wrapA:a=>Math.atan2(Math.sin(a),Math.cos(a)),
    portrait7:api.portrait7,closeSize7:api.closeSize7
  };
  const camera=runInNewContext([
    range('function eyeGoal()', '/** (builder 4) Arrive at a star,'),
    range('function framedEye7(', 'function starSelHere('),
    '({resizePortrait7,eyeGoal,resizePlace7})'
  ].join('\n'),state);
  const {cam,tgt,pt}=state;
  const saved={...star};
  try {
    room(...sizes[1]);
    const shot=api.portrait7(k,api.closeSize7(S.W,S.H-S.foot,S.small));
    const place={k,rise:shot.rise,view:shot};
    Object.assign(star,{places:[place],sel:k,E:shot.E.map(x=>({x,v:0})),
      Eto:shot.E.slice(),lf:{x:shot.lf,v:0},lfTo:shot.lf,fzTo:0,byHand:false});
    cam.a=shot.a; cam.pitch.x=tgt.pitch=shot.p;
    const check=()=>{
      const goal=camera.eyeGoal(), q=project(k,{...goal,rise:star.rise7});
      assert.ok(Math.hypot(q[0]-S.px,q[1]-S.py,
        q[2]-api.closeSize7(S.W,S.H-S.foot,S.small))<.01);
    };
    const F=S.F;
    room(...sizes[3]);
    pt.down=true;
    assert.equal(camera.resizePortrait7(Math.log(S.F/F)),false);
    pt.down=false;
    cam.a+=.1;
    assert.equal(camera.resizePortrait7(Math.log(S.F/F)),false);
    cam.a-=.1;
    assert.ok(camera.resizePortrait7(Math.log(S.F/F)));
    check();
    assert.equal(camera.resizePortrait7(0),false);
    assert.equal(star.fly,undefined);
    place.view=camera.eyeGoal();
    const held=place.view;
    const fl=star.fly={arc:true,t:.41,T:1.31,lf0:held.lf,E1:held.E.slice(),p1:held.p,
      fz1:0,lf1:held.lf,yaw0:held.a+.3,dyaw:-.3};
    const prior=S.F;
    room(...sizes[2]);
    assert.ok(camera.resizePortrait7(Math.log(S.F/prior)));
    assert.equal(fl.t,.41); assert.equal(fl.T,1.31);
    check();
    const yaw=fl.yaw0+fl.dyaw;
    assert.ok(Math.abs(fl.r1*Math.sin(yaw)+fl.o1[0]-fl.E1[0])<1e-6);
    assert.ok(Math.abs(fl.r1*Math.cos(yaw)+fl.o1[1]-fl.E1[2])<1e-6);
    const back={k,view:held};
    room(...sizes[0]);
    assert.ok(camera.resizePlace7(back));
    assert.equal(back.view.fit7.size,api.closeSize7(S.W,S.H-S.foot,S.small));
    assert.equal(camera.resizePlace7({k,view:{E:[0,0,0]}}),false);
  } finally {
    for (const key of Object.keys(star)) if (!(key in saved)) delete star[key];
    Object.assign(star,saved);
  }
});

test('A real second use leads after a single letter, with all levels, membership and arrivals intact',()=>{
  room(...sizes[1]);
  let bare=0, changed=0;
  const hidden=new Set(stars.hide);
  for(const k of star.order){
    const expected=[...new Set(stars.wordsOf[k])].filter(w=>!hidden.has(w));
    const row=Array.from(star.words[k]);
    if (row[0]===expected[0]) {assert.deepEqual(row,expected);continue;}
    const source=D.words[expected[0]];
    const [form,reading,gloss,,members]=D.words[row[0]];
    assert.equal(source[0],D.kanji[k][0]);
    assert.ok(members.includes(k)&&form.includes(source[0])&&form!==source[0]&&reading&&gloss);
    assert.deepEqual(row.slice(1),expected.filter(w=>w!==row[0]));
    assert.equal(api.starLayout(k,expected[0]).items[0].wi,expected[0]);
    if (D.words[row[0]][3]===source[3]) bare++;
    changed++;
  }
  assert.ok(changed>100 && bare>20,JSON.stringify({changed,bare}));
  const k=W.byKanji.get('木');
  assert.equal(D.words[star.words[k][0]][0],'木曜日');
  const watch=star.words[k].filter(w=>D.words[w][3]===5);
  assert.equal(D.words[watch[1]][0],'木');
});

test('One or two clear examples at a time, with space for every real posting',()=>{
  for(const size of sizes) {
    room(...size);
    let shown=0;
    for(const k of star.order){
      const layout=api.starLayout(k,-1), pages=new Map();
      assert.deepEqual(Array.from(layout.items,i=>i.wi),Array.from(star.words[k]));
      for(const it of layout.items) {
        const why=D.kanji[k][0]+' / '+it.text+' / '+size[0];
        assert.ok(it.placed && it.size>=18 && it.bw>=22 && it.bh>=22,why);
        assert.ok(it.marks.length>0 && !/[;；]/u.test(it.text),why);
        for (const p of it.mates) assert.ok(it.text.includes(D.kanji[p][0]),why);
        const a=pages.get(it.step)||[];
        assert.ok(a.length < (S.small ? 1 : 2),why);
        for(const peer of a) assert.ok(Math.abs(peer.bx-it.bx)>=it.bw+peer.bw ||
          Math.abs(peer.by-it.by)>=it.bh+peer.bh,why);
        for(const [x,y,w,h] of layout.room.boxes)
          assert.ok(Math.abs(S.px+it.bx-x)>=it.bw+w || Math.abs(S.py+it.by-y)>=it.bh+h,why);
        pages.set(it.step,[...a,it]);shown++;
      }
    }
    assert.ok(shown>13000);
  }
});

test('Going forward or back clears retired targets, carries the selected example and changes no record',()=>{
  room(...sizes[3]);
  const k=W.byKanji.get('語');
  star.sel=k;
  star.lay=api.starLayout(k,star.words[k].at(-1));
  star.places.push({k});
  assert.equal(star.lay.items[0].wi,star.words[k].at(-1));
  assert.ok(star.lay.steps>2);
  const order=Array.from(star.lay.items,i=>i.wi);
  star.wHits.push({wi:order[0]});star.pHits.push({k});
  assert.equal(W.starPage(-1),false);
  assert.equal(W.starMore(),true);
  assert.equal(star.wHits.length+star.pHits.length,0);
  assert.equal(star.lay.open,2);
  assert.ok(W.starParts() && star.places.at(-1).parts);
  assert.ok(W.starPage(-1) && star.places.at(-1).parts);
  assert.equal(star.lay.open,1);
  assert.deepEqual(Array.from(star.lay.items,i=>i.wi),order);
  star.sel=-1;star.lay=null;star.places.pop();
});

test('Whole readings, letters and a single peer clear the controls in both orientations',()=>{
  // Actual reserved areas for level, chart, side toolbar and return.
  const controls=[
    [[0,148,56,272],[64,386,178,44],[270,84,50,410],[60,68,104,44]],
    [[0,228,56,388],[132,666,184,44],[340,254,50,516],[12,68,104,44]],
    [[0,40,56,246],[332,160,162,44],[518,64,50,200],[60,68,104,44]],
    [[0,146,56,341],[708,514,178,44],[894,90,60,476],[12,68,104,44]],
    [[0,220,56,460],[1186,772,182,44],[1374,285,60,539],[12,68,104,44]]
  ];
  for(const [index,dim] of sizes.entries()) {
    room(...dim);
    S.clear=controls[index]; S.small=S.W<720;
    S.py=S.H*(S.small?.56:.43);
    let total=0;
    for(const [wi,row] of D.words.entries()) {
      if(star.hid.has(wi)) continue;
      const l=api.wordLayout(wi);
      const {text,capY,capMaxH,capX,capW,G,cx,wy,rdY,rs,n,pitch}=l;
      const where=`${text} at ${S.W}×${S.H}`;
      function clear(what,x,y,w,h) {
        assert.ok(Number.isFinite(x+y+w+h) && x-w>=0 && x+w<=S.W &&
          y-h>=0 && y+h<=S.H-S.foot,where+' '+what+' must fit');
        for(const [left,top,width,height] of S.clear){
          assert.ok(x+w<=left || x-w>=left+width || y+h<=top || y-h>=top+height,
            where+' '+what+' overlaps a control');
        }
      }
      assert.ok(capMaxH>=92 && capW>=176 && G>=28,where);
      const readingSpan=l.rd.kind==='split'?0:Array.from(l.rd.whole||'').length*rs;
      clear('reading',cx,rdY,Math.max(n*G,readingSpan)*.5,rs*.6);
      clear('word',cx,wy,n*pitch*.5,G*.55);
      clear('caption',capX,capY+capMaxH*.5,capW*.5,capMaxH*.5);
      const seen=new Set();
      for(const g of l.groups) {
        assert.ok(g.hs>=28 && g.rows.length<=1 && !g.glT,where);
        for(const peer of g.rows) {
          assert.ok(peer.size>=18 && peer.wi!==wi && !seen.has(peer.wi),where);
          assert.ok(peer.text.includes(g.ch) && D.words[peer.wi][4].includes(g.k),where);
          seen.add(peer.wi);
        }
        if (l.nar) continue;
        const direction=g.right?1:-1;
        clear('branch',g.edge+direction*g.wEst*.5,(g.hy+g.y1)*.5-g.hs*.32,
          g.wEst*.5,(g.y1-g.hy)*.5+g.hs*.32);
      }
      assert.ok(seen.size<=2 || l.nar,where);
      total++;
    }
    assert.equal(total,7692);
  }
});

test('Alternative spellings stay separate through search, companion, reading and branch',()=>{
  room(...sizes[3]);
  const index=makeNightIndex(W);
  let checked=0;
  for(const [wi,row] of D.words.entries()) {
    if(!/[;；]/u.test(row[0]) || star.hid.has(wi)) continue;
    for(const k of row[4]){
      const ch=D.kanji[k][0];
      const spelling=row[0].split(/[;；]/u).map(s=>s.trim()).find(s=>s.includes(ch));
      const proposed=api.starLayout(k,wi).items[0];
      const open=api.wordLayout(wi,undefined,k), bound=index.word(wi,k);
      assert.equal(bound.text,spelling);
      assert.equal(index.find(spelling).find(w=>w.kind==='word'&&w.id===wi)?.text,spelling);
      assert.equal(proposed.wi,wi);assert.equal(proposed.text,spelling);
      assert.equal(open.text,spelling);assert.equal(open.rd.whole,row[1]);
      assert.deepEqual(Array.from(open.groups,g=>g.k),Array.from(bound.members));
      assert.ok(!proposed.mates.length);
      if(spelling!==row[0].split(/[;；]/u)[0]) assert.equal(open.rd.kind,'plain');
      checked++;
    }
  }
  assert.ok(checked>=10);
});
