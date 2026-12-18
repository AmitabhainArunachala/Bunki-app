import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { installNightChart } from '../sky/star7/night-chart.mjs';
import { createLearningLevel } from '../modules/learning-level.mjs';
import { projectSky } from '../sky/level-sky.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const world = read('sky/star7/sky-world.js');
const fixture = read('../../scripts/ci/night-chart.node.mjs');
const start = fixture.indexOf('class Element {'), end = fixture.indexOf("test('Within a view");
assert.ok(start >= 0 && end > start);
const { arrange, one, many } = runInNewContext(fixture.slice(start, end)
  + '\n({arrange,one,many})', { installNightChart, assert, Set });
const block = (source,a,b) => {
  const i = source.indexOf(a), j = source.indexOf(b,i+a.length);
  assert.ok(i>=0 && j>i, a+' through '+b);
  return source.slice(i,j);
};
const box = pin => {
  const [x,y] = pin.style.transform.split('(')[1].split(',').map(parseFloat);
  return [x,y,parseFloat(pin.style.width),parseFloat(pin.style.height)];
};
function separate([x,y,w,h], [a,b,c,d]) {
  return x+w <= a || a+c <= x || y+h <= b || b+d <= y;
}

// Lift the camera, bookmark, real flight clock and level handlers together.
// There is no shader or rendered pixel in this test.
const take = (a,b) => block(world,a,b);
const camera = [
  block(read('sky/star6/sky.js'),'function spring(', '\n'),
  take('const wrapA = (a)', '\n'),
  take('const slices = new Map();','/** Re-form the whole sky'),
  take('const V_FLY =', 'function starHomeFly('),
  take('const trailOf =', '\n'),
  take('const cutT =', '\n'),
  take('function writtenForm7(', 'function starLayout('),
  take('function keepStarPage(', 'function reflowSelection()'),
  take('function framedEye7(', 'function resizePortrait7('),
  take('function starGo(k, o)', 'function starDrop()'),
  take('function wordOpen(', 'W.starForm ='),
  take('W.starWordKanji =','\n'),
  take('function eyeGoal()', '/** (builder 4) Arrive at a star,'),
  take('function resizePortrait7(', 'function starSelHere('),
  take('function starDrop()', '/* (round 2) A SECOND CLICK'),
  take('W.starAway =', 'W.starKana ='),
  take('W.starLetGo = (stay)', '/* ------------------------------------------------------------ the hand'),
  'W.starFrame = starFrame; W.starBack = starBack; W.starWordOpen = wordOpen;',
  'W.starGo = starGo; W.starForm = writtenForm7;',
  '({ starFar, starStep, starOrbit, eyeGoal, setInk(value){ nightInk=value; } })'
].join('\n');

function journey(ja=false, linked=null) {
  const {S, W, star, ui, chart: original, api} = arrange(ja);
  original.destroy();
  // A per-test miniature sky. The levels are deliberately synthetic. Two
  // families can share one region, but no spelling or ID is reused.
  const sample = [
    ['体力','たいりょく',4,0], ['話す','はなす',5,1], ['拾う','ひろう',3,2],
    ['雪国','ゆきぐに',5,3], ['花火','はなび',4,4], ['繭玉','まゆだま',1,5],
    ['橋脚','きょうきゃく',2,6], ['数量','すうりょう',3,7], ['陽光','ようこう',1,3],
    ['駅前','えきまえ',5,6], ['彫刻','ちょうこく',2,2], ['布団','ふとん',4,5],
  ];
  if (linked) sample.splice(0,2,[linked[0],linked[1],4,0],[linked[2],linked[3],5,1]);
  W.D.kanji = sample.map(([word])=>[word[0]]);
  W.D.words = sample.map(([word],i)=>[word,0,0,0,[i]]);
  W.rdS = sample.map(row=>row[1]);
  star.cons = sample.map(([word,,,realm],i)=>({i,realm,members:[i],label:word[0],gloss:'Family '+word[0]}));
  star.con = sample.map((_,i)=>i);
  star.words = sample.map((_,i)=>[i]);
  if (linked) {
    W.D.words[0][4].push(1);
    star.words[1].push(0);
    Object.assign(star,{ss:[],sx:[],sy:[],layMark:[],wHits:[]});
  }
  const level = createLearningLevel();
  level.choose('all');
  const view = {right:[1,0,0]};
  const a = .74, eye = [421,22,517];
  const tgt = {pitch:.02,ov:0};
  const cam = {a,yaw:{x:0,v:0},pitch:{x:tgt.pitch,v:0}};
  const at = x=>({x,v:0});
  Object.assign(S,{F:600,t:0,reduced:false,clear:[]});
  Object.assign(star,{
    E:eye.map(at),Eto:[...eye],lf:at(Math.log(S.F)),lfTo:Math.log(S.F),fz:at(0),fzTo:0,
    k:at(1),kk:1,u:12,home:true,homeHeading:-.3,selS:at(0),dim0:0,pIn:0,pOut:1,
    places:[],trail:[],fHits:[],vHits:[],bearingCi:3,face:-1,homed:star.words,fixedSky:[],rf:star.con.map(()=>1),
  });
  star.realms.forEach(r=>r.M=[1,0,1]);
  star.cons.forEach((c,i)=>{
    Object.assign(c,{C:[1800*Math.sin(i),12,1800*Math.cos(i)],r:80,figN:1,m7:1});
  });
  Object.assign(W,{n:sample.length,lvl:sample.map(row=>row[2]),studySettled:'',studyBand:0,studyCode:''});
  const river={sel:-1,hits:[]};
  const ctx = {
    W,S,api,star,view,cam,tgt,river,hand:{},pt:{},wh:{t:0},vel:{a:0},NEXT:true,canvas:null,
    opt:{study:{control:level,projectSky}},STAR_R:3200,HOME_U:34,ZERO3:[0,0,0],TAU:Math.PI*2,
    clamp:(x,min,max)=>Math.max(min,Math.min(max,x)),lerp:(a,b,t)=>a+(b-a)*t,
    performance:{now:()=>0}, familyMoments:()=>[], handDrop(){},
    // Stub typesetting, keeping distinct camera poses and an exact word
    // on the page so the real Back and page restoration code runs.
    portrait7:k=>({E:[100*k,40,500],a,p:.02,lf:Math.log(S.F),rise:1}),
    starLayout:k=>({k,steps:1,open:1,items:[{wi:0,step:0,placed:true}]}),
    selectionRoom:()=>({}), wordLayout:()=>({nar:false,cx:S.W/2,wy:S.H/2}),
  };
  const flight = runInNewContext(camera,ctx);
  level.subscribe(api.setLearningLevel);
  let trail=false;
  const query=ui.querySelector.bind(ui);
  ui.querySelector=selector=>selector==='.trail.on' ? trail || null : query(selector);
  const chart=installNightChart(api);
  const sync=()=>{ S.frame++; chart.sync(); };
  sync();
  const pins=many(ui,'nc-pin');
  function layout(w,h,f=56,raised=false,withButton=true) {
    const width = ja ? 154 : 130;
    const clear=[[0,h*.25,56,h*.5]];
    if (withButton) clear.push([w-74-width,h-f-(w<=820 ? 66 : 14)-44,width,44]);
    Object.assign(S,{W:w,H:h,foot:f,clear,px:w/2,py:(h-f)/2});
    trail=raised;
    sync();
  }
  function advance(seconds=.02) {
    S.t+=seconds;
    flight.starStep(seconds,true);
    view.right=[Math.cos(cam.a),0,-Math.sin(cam.a)];
    sync();
  }
  function active() {return chart.ready ? pins.filter(p=>!p.hidden) : []}
  function press(pin) {
    const [x,y,w,h]=box(pin);
    return chart.takeRose(pin,{},x+w/2,y+h/2,5);
  }
  return {W,S,ui,pins,level,star,chart,view,layout,advance,active,sync,press,...flight};
}

// CSS puts the compact bar below the menu, and below the trail when raised.
// This is a model of the public layout bounds, not a browser measurement.
function verifyTargets(z, expected, raised = false) {
  const {S, ui} = z;
  const buttons = z.active();
  const controls = S.clear.slice();
  if (one(ui,'nc-chart').dataset.low==='1' && S.W < 456) {
    controls.push([58,raised ? 98 : 60,S.W-136,44]);
  }
  const where = S.W+'×'+S.H+' foot '+S.foot+' trail '+raised;
  assert.equal(buttons.length, expected, where);
  const hot = buttons.map(box);
  for (const [i,b] of hot.entries()) {
    const pin = buttons[i];
    const title = pin.getAttribute('aria-label');
    const name = where+' '+title+' at '+b;
    assert.ok(title && title.includes(one(pin,'nc-summit').textContent), name);
    assert.ok(b[2]>=44 && b[3]>=44 && b[0]>=56 && b[0]+b[2]<=S.W-69 && b[1]>=0 && b[1]+b[3]<=S.H-S.foot, name);
    assert.ok(parseFloat(pin.style.fontSize)>=28,name);
    if(pin.dataset.named==='1') {
      const title=one(pin,'nc-place');
      assert.ok(title.textContent.length>0 && b[3]>=66,name);
      if (title.lang==='ja') assert.ok([...title.textContent].length*18<=b[2],name);
    }
    for (const other of [...controls,...hot.slice(i+1)]) assert.ok(separate(b,other),name+' overlaps '+other);
  }
}
test('eight distinct hot signs clear the raised trail, Kyoto, rails and compact heading at text zoom', () => {
  for (const ja of [true,false]) {
    const z=journey(ja);
    z.starFar(true);
    z.advance(1.5);
    for (const [w,h,f,kyoto] of [[320,568,56,true],[390,435,56,false],[390,552,56,true],
      [300,568,56,true],[252,516,56,true],[313,450,90,false],[314,552,56,true],
      [456,354,56,true],[568,320,56,true],[844,390,90,true],[1000,620,56,true],[1220,710,72,false]]) {
      for (const raised of [true,false]) {
        z.layout(w,h,f,raised,kyoto);
        for (const turn of [-1.23,2.53,.7]) {
          z.starOrbit(turn);
          z.advance();
          verifyTargets(z,8,raised);
        }
      }
    }
    z.chart.destroy();
  }
});

test('real level changes retire presses, held drags and delayed clicks even if preview is canceled before paint', () => {
  for (const path of ['held','released','drag']) {
    const z=journey();
    const { pins, ui, star, level, chart, press, sync }=z;
    z.layout(390,844);
    z.starFar(true);
    z.advance(1.5);
    const pin=pins[5], sheet=one(ui,'nc-sheet');
    const tap=()=>pin.fire('click',{detail:1,pointerType:'touch'});
    pin.fire('pointermove',{pointerType:'mouse',buttons:0});
    const hold=press(pin);
    sync();
    assert.equal(pin.dataset.preview,'1');
    if (path==='released') hold.finish(true);
    if (path==='drag') {
      const [x,y,w,h]=box(pin);
      assert.notEqual(hold.move(x+w/2+48,y+h/2),null);
    }
    z.W.hits=[9]; star.nHits=[11]; star.pHits=[2];
    level.preview('N5');
    for (const hits of [z.W.hits,star.nHits,star.pHits]) assert.equal(hits.length,0);
    level.cancel();
    if (path!=='released') hold.finish(true);
    tap();
    sync();
    assert.equal(sheet.open,false,path);
    assert.equal(star.con1,-1);
    assert.equal(pin.dataset.preview,undefined);
    press(pin).finish(true);
    tap();
    assert.equal(sheet.open,true);
    assert.equal(one(sheet,'nc-glyph').textContent,'繭');
    chart.destroy();
  }
});

test('a focused shelf retires its old activation and restores exact keyboard focus on preview cancel', () => {
  for (const shadow of [false,true]) {
    const z=journey();
    const {pins,ui,star,level,chart,sync}=z;
    z.layout(390,844);
    z.starFar(true);
    z.advance(1.5);
    const sheet=one(ui,'nc-sheet'), root=shadow ? {activeElement:null} : ui.ownerDocument;
    if (shadow) {
      sheet.getRootNode=()=>root;
      Object.defineProperty(ui.ownerDocument,'activeElement',{
        get:()=>ui, set:element=>{root.activeElement=element;},
      });
    }
    pins[5].click();
    const old=one(sheet,'nc-row'), oldOffer=one(sheet,'nc-offer'), list=one(sheet,'nc-list');
    const marker=many(sheet,'nc-mark')[5];
    old.focus();
    list.scrollTop=65;
    level.preview('N4');
    assert.equal(one(sheet,'nc-glyph').textContent,'布');
    assert.equal(root.activeElement,marker);
    old.click(); oldOffer.click();
    assert.equal(sheet.open,true);
    assert.equal(star.con1,-1);
    assert.equal(star.wv,null);
    assert.equal(chart.key({key:'Enter',composedPath:()=>[marker,sheet]}),true);
    const provisional=one(sheet,'nc-row');
    level.cancel();
    const restored=one(sheet,'nc-row');
    assert.notEqual(restored,old);
    assert.equal(root.activeElement,restored);
    assert.equal(list.scrollTop,65);
    assert.equal(one(restored,'nc-glyph').textContent,'繭');
    provisional.click();
    assert.equal(star.con1,-1);
    sync();
    assert.equal(one(sheet,'nc-row'),restored);
    const heading=chart.heading;
    level.preview('all');
    level.choose('all');
    sync();
    assert.equal(one(sheet,'nc-row'),restored);
    assert.equal(chart.heading,heading);
    restored.click();
    assert.equal(sheet.open,false);
    assert.equal(star.con1,5);
    chart.destroy();
  }
});

test('a commit keeps the previewed row, a changed focus stays put and direct search is independent', () => {
  const z=journey();
  const {ui,pins,level,star,sync,chart}=z;
  z.layout(390,844);
  z.starFar(true);
  z.advance(1.5);
  pins[5].click();
  const sheet=one(ui,'nc-sheet'), query=one(sheet,'nc-query');
  one(sheet,'nc-row').focus();
  level.preview('N4');
  query.focus();
  level.cancel();
  assert.equal(ui.ownerDocument.activeElement,query);
  level.preview('N4');
  const preview=one(sheet,'nc-row');
  preview.focus();
  level.choose('N4');
  sync();
  assert.equal(one(sheet,'nc-row'),preview);
  assert.equal(ui.ownerDocument.activeElement,preview);
  query.value='繭玉';
  query.fire('input');
  const result=one(sheet,'nc-row');
  result.focus();
  level.choose('N5');
  sync();
  assert.equal(one(sheet,'nc-row'),result);
  assert.equal(ui.ownerDocument.activeElement,result);
  assert.equal(query.value,'繭玉');
  assert.equal(star.con1,-1);
  chart.destroy();
});

test('membership changes and landscape rotation keep every region reachable with correct family and guide', () => {
  const z=journey(true);
  const {level,star,ui,pins,sync,chart}=z;
  z.layout(390,844);
  z.starFar(true);
  z.advance(1.5);
  const old=z.press(pins[6]);
  const sheet=one(ui,'nc-sheet');
  for (const [code,n,region,ch] of [['N5',3,6,'駅'],['N1',2,3,'陽'],['N3',2,7,'数'],['N2',2,6,'橋'],['N4',3,5,'布']]) {
    level.choose(code);
    z.layout(844,390,90,true);
    verifyTargets(z,8,true);
    z.layout(390,844);
    verifyTargets(z,8,false);
    const pin=pins[region];
    pin.fire('focus'); sync();
    assert.equal(one(ui,'nc-tally').textContent,'0/'+n);
    assert.equal(one(ui,'nc-member').textContent,ch);
    assert.equal(star.study.code,code);
    assert.equal(star.study.eligible.reduce((sum,k)=>sum+k,0),n);
    z.press(pin).finish(true);
    pin.fire('click',{detail:1,pointerType:'touch'});
    assert.ok(sheet.open);
    assert.equal(one(sheet,'nc-glyph').textContent,ch);
    sheet.fire('keydown',{key:'Escape'});
    assert.equal(sheet.open,false);
    sync();
  }
  old.finish(true);
  pins[6].fire('click',{detail:1,pointerType:'touch'});
  assert.equal(sheet.open,false);
  assert.equal(star.con1,-1);
  chart.destroy();
});

function orient(z,w,h) {
  z.layout(w,h);
  z.S.F=Math.max(w/1.2,h*.95);
  z.advance(.016);
}
function comparePose(z, expected, zoom) {
  const g=z.eyeGoal();
  assert.deepEqual(Array.from(g.E),Array.from(expected.E));
  assert.ok(Math.abs(Math.sin(g.a-expected.a))<1e-9 && Math.cos(g.a-expected.a)>.9999);
  assert.ok(Math.abs(g.p-expected.p)<1e-9);
  assert.ok(Math.abs(Math.exp(g.lf)/z.S.F-zoom)<1e-9,
    'expected relative lens '+zoom+', got '+Math.exp(g.lf)/z.S.F);
  assert.equal(g.fz,expected.fz);
}
test('rotation preserves original zoom through Near, a chart bookmark and the word handoff', () => {
  for (const route of ['near','bookmark','word']) {
    for (const zoom of [1,.83,1.37]) {
      const z=journey();
      const {star,S,W,ui,starFar,advance,eyeGoal}=z;
      orient(z,390,844);
      star.lf.x=star.lfTo=Math.log(S.F*zoom);
      const initial=eyeGoal();
      starFar(true);
      advance(1.5);
      const far=eyeGoal();
      if (route==='bookmark') {
        z.pins[5].click();
        one(ui,'nc-row').click();
        advance(.21);
      } else if (route==='word') {
        // The first word shares this exact pose with the root of its trail.
        assert.equal(W.starWordOpen(6),true);
        assert.ok(star.rest===star.places[0].view);
        advance(.2);
      }
      orient(z,844,390);
      if (route==='bookmark') {
        one(ui,'nc-prior').click();
        advance(1.5);
      } else if (route==='word') {
        assert.equal(W.starBack(),true);
        advance(2);
      }
      comparePose(z,far,1);
      starFar(false);
      advance(1.5);
      comparePose(z,initial,zoom);
      orient(z,390,844);
      comparePose(z,initial,zoom);
      z.chart.destroy();
    }
  }
});

test('outward and reverse flights pass control from the same word family to eight independent signs', () => {
  for (const [w,h,raised] of [[390,844,false],[844,390,true]]) {
    const z=journey(raised);
    z.layout(w,h,56,raised);
    const origin=z.eyeGoal();
    for (const outward of [true,false]) {
      const sequence=[];
      z.starFar(outward);
      for (let i=0;i<75;++i) {
        z.advance();
        const signs=z.active(), n=signs.length;
        if (sequence.at(-1)!==n) sequence.push(n);
        if (!n) continue;
        verifyTargets(z,n,raised);
        assert.equal(one(z.ui,'nc-origin-sign').textContent,'雪');
        if (n===1) assert.equal(signs[0],z.pins[3]);
      }
      assert.deepEqual(sequence,outward ? [0,1,8] : [8,1,0]);
    }
    comparePose(z,origin,1);
    // Reverse during the single-sign approach, re-enter, then dive into
    // a different family during flight. Escape must return just once.
    z.starFar(true); z.advance(.54);
    assert.equal(z.active().length,1);
    z.starFar(false); z.advance(.19);
    z.starFar(true); z.advance(.85);
    assert.equal(z.active().length,8);
    z.pins[6].click();
    one(z.ui,'nc-row').click();
    z.advance(.26);
    assert.equal(z.star.con1,6);
    z.level.choose('N5'); z.advance(.016);
    const back=()=>z.chart.key({key:'Escape',composedPath:()=>[]});
    assert.equal(back(),true);
    z.advance(1.5);
    assert.equal(z.star.con1,-1);
    assert.equal(back(),false);
    assert.equal(one(z.ui,'nc-origin-sign').textContent,'雪');
    z.starFar(false); z.advance(1.5);
    comparePose(z,origin,1);
    z.chart.destroy();
  }
});

test('reduced motion goes straight to eight signs and the shelf survives a missing projection', () => {
  const z=journey();
  z.layout(390,844);
  z.S.reduced=true;
  z.starFar(true); z.advance(.016);
  verifyTargets(z,8);
  z.view.right=[0,0,0];
  z.sync();
  assert.equal(z.chart.ready,false);
  assert.equal(z.press(z.pins[0]),null);
  one(z.ui,'nc-map').click();
  const sheet=one(z.ui,'nc-sheet');
  assert.equal(sheet.open,true);
  sheet.fire('keydown',{key:'Escape'});
  z.layout(280,300,56,true);
  z.advance();
  assert.equal(z.chart.ready,false);
  z.layout(844,390,56,false);
  z.advance();
  verifyTargets(z,8);
  z.chart.destroy();
});

test('the first projected sign clears the compact header even when its departing glyph is high', () => {
  for (const [w,h,f,raised,door] of [[281,588,56,true,true],[263,422,56,false,false],
    [300,402,56,true,false],[300,364,56,false,false]]) {
    const z=journey(true);
    z.layout(w,h,f,raised,door);
    z.setInk({ci:3,x:w*.5,y:h*.24,size:65,w,h,foot:f,band:z.W.studyBand,code:z.W.studyCode});
    assert.equal(z.W.nightDeparture().ci,3);
    z.starFar(true);
    z.advance(.48);
    verifyTargets(z,1,raised);
    z.advance(1.5);
    verifyTargets(z,8,raised);
    z.chart.destroy();
  }
});

// The mounted sky dispatches these exact hits. Members use the native
// kanji handler. Phone words also carry the measured tap location.
const dispatch = runInNewContext('(W,h) => {' +
  block(read('sky/star6/sky-web.js'),"if (h.t === 'vw')", "if (h.t === 'sa')") + '}');
const route = z => Array.from(z.star.places, p => p.k != null ? 'k'+p.k : 'w'+p.w+'/'+p.letter);
const enter = (z,k) => {
  assert.equal(z.star.sel,k);
  const from={x:132,y:440,size:31};
  assert.ok(z.W.starWordOpen(0,{letter:k,from}));
  assert.equal(z.star.wv.letter,k);
};
const strength = ['体力','たいりょく','力士','りきし'];
test('reopening 体力 via 力 retains the way through 体 and both exact Back destinations', () => {
  for (const phone of [false,true]) {
    const z=journey(false,strength), {W,star}=z;
    z.layout(...(phone ? [390,844] : [1360,900]));
    z.S.reduced=phone;
    dispatch(W,{t:'s',i:0});
    if (phone) enter(z,0); else dispatch(W,{t:'sw',i:0});
    const first=star.places[1];
    const before=z.eyeGoal();
    dispatch(W,{t:'vk',i:1});
    const via=z.eyeGoal();
    if (phone) enter(z,1); else dispatch(W,{t:'sw',i:0});
    assert.deepEqual(route(z),['k0','w0/0','k1','w0/1']);
    assert.equal(star.places[1],first);
    assert.equal(first.letter,0);
    assert.ok(W.starBack());
    assert.equal(star.sel,1);
    assert.equal(star.lay.pageWord,0);
    comparePose(z,via,1);
    assert.ok(W.starBack());
    assert.equal(star.wv.letter,0);
    comparePose(z,before,1);
    assert.ok(W.starBack());
    assert.equal(star.sel,0);
    assert.ok(W.starBack());
    assert.equal(W.starBack(),false);
    z.chart.destroy();
  }
});

test('same-record spellings keep their own crumb and exact retaps remain idempotent', () => {
  const z=journey(true,['足; 脚','あし','脚本','きゃくほん']);
  const {W,star}=z;
  z.layout(390,844);
  const label=()=>W.starForm(star.wv.wi,star.wv.letter);
  assert.ok(W.starWordOpen(0,{letter:0}));
  assert.equal(label(),'足');
  assert.ok(W.starWordOpen(0,{letter:1}));
  assert.equal(label(),'脚');
  const opened=star.wv;
  assert.ok(W.starWordOpen(0,{letter:1}));
  assert.ok(W.starWordOpen(0));
  assert.equal(star.wv,opened);
  assert.deepEqual(route(z),['w0/0','w0/1']);
  assert.equal(W.starWordOpen(0,{back:2}),false);
  assert.equal(W.starWordOpen(1,{back:0}),false);
  assert.equal(star.wv,opened);
  assert.ok(W.starWordOpen(0,{back:0}));
  assert.equal(label(),'足');
  assert.deepEqual(route(z),['w0/0']);
  assert.ok(W.starWordKanji(0));
  enter(z,0);
  assert.deepEqual(route(z),['w0/0']);
  z.chart.destroy();
});

test('alternating members keep the seven most recent steps and unwind once in reverse', () => {
  const z=journey(false,strength), {W,star}=z;
  z.layout(390,844);
  assert.ok(W.starWordOpen(0,{letter:0}));
  let history=['w0/0'];
  for (let i=1;i<=16;i++) {
    const k=i%2;
    assert.ok(W.starWordKanji(k));
    enter(z,k);
    history=[...history,'k'+k,'w0/'+k].slice(-7);
    assert.deepEqual(route(z),history);
    assert.equal(star.trail.length,history.length);
  }
  while (history.length) {
    assert.ok(W.starBack());
    history.pop();
    assert.deepEqual(route(z),history);
    if (history.length) assert.equal(star.wv ? 'w0/'+star.wv.letter : 'k'+star.sel,history.at(-1));
  }
  assert.equal(W.starBack(),false);
  z.chart.destroy();
});

test('each repeated kanji breadcrumb returns to its own visit, with localized labels and keyboard focus', () => {
  const src=read('sky/star6/sky-web.js');
  const code=[
    block(src,'const TXT =','const REL_ORDER'),
    'const L=TXT[opt.lang];',
    block(src,'const el = (tag, cls, text)', '\n'),
    block(src,"const trailEl = el('nav', 'trail')",'const coarse = window.matchMedia'),
    block(src,'function drawTrail() {','// The visible whole reading'),
    '({drawTrail,trailEl})',
  ].join('\n');
  for (const ja of [false,true]) {
    const z=journey(ja,strength), {W,S,ui,star}=z;
    z.layout(390,844);
    const doc=ui.ownerDocument;
    const {drawTrail,trailEl}=runInNewContext(code,{
      W,S,ui,document:doc,hand:true,web:{trail:[]},opt:{lang:ja?'ja':'en'},
      wrap:{classList:{contains:c=>c==='hand-seals'}},
    });
    const buttons=()=>Array.from(trailEl.children).filter(b=>b.tagName==='BUTTON');
    const marked=()=>buttons().filter(b=>b.getAttribute('aria-current')==='true');
    trailEl.getRootNode=()=>doc;
    trailEl.classList={add(){},remove(){}};
    trailEl.querySelector=s=>s==='[aria-current]' ? marked()[0] : null;
    W.onStar=drawTrail;
    dispatch(W,{t:'s',i:0});
    enter(z,0);
    dispatch(W,{t:'vk',i:1});
    enter(z,1);
    dispatch(W,{t:'vk',i:0});
    const shape=['k0','w0/0','k1','w0/1','k0'];
    assert.equal(trailEl.getAttribute('aria-label'),ja?'たどった道':'Path through the sky');
    assert.equal(buttons()[0].title,ja?'宙へ戻る':'Back to the sky');
    assert.deepEqual(buttons().map(b=>b.textContent),['宙','体','体力','力','体力','体']);
    const current=buttons().at(-1);
    assert.deepEqual(marked(),[current]);
    current.focus(); current.click();
    assert.deepEqual(route(z),shape);
    assert.equal(doc.activeElement,buttons().at(-1));
    enter(z,0);
    current.click(); // the old button is now detached
    assert.equal(star.places.length,6);
    buttons()[5].click();
    assert.deepEqual(route(z),shape);
    assert.deepEqual(marked(),[buttons()[5]]);
    assert.equal(doc.activeElement,buttons()[5]);
    buttons()[4].click();
    assert.equal(star.wv.letter,1);
    buttons()[1].click();
    assert.deepEqual(route(z),['k0']);
    assert.equal(doc.activeElement,buttons()[1]);
    z.chart.destroy();
  }
});

test('Wide preview opens 木曜日 directly and one real Back returns to the exact origin and Near', () => {
  for (const ja of [false,true]) for (const reduced of [false,true]) {
    const z=journey(ja,['木曜日','もくようび','日光','にっこう']);
    const {W,S,star,ui,chart,pins,advance,level}=z;
    S.reduced=reduced;
    level.choose('N4');
    z.layout(390,844);
    const near=z.eyeGoal();
    z.starFar(true); advance(1.5);
    const far=z.eyeGoal(), anchor=star.bearingCi;
    const pin=pins[0];
    pin.fire('focus'); z.sync();
    const door=one(ui,'nc-preview');
    assert.equal(one(door,'nc-spelling').textContent,'木曜日');
    assert.equal(one(door,'nc-reading').textContent,'もくようび');
    assert.equal(one(door,'nc-member').textContent,'木');
    pin.fire('blur',{relatedTarget:door}); door.focus(); z.sync();
    assert.equal(one(ui,'nc-preview'),door);
    const tally=one(ui,'nc-tally').textContent;
    door.click(); z.sync();
    assert.equal(one(ui,'nc-sheet').open,false);
    assert.equal(star.wv.wi,0);
    assert.equal(star.wv.letter,0);
    assert.equal(star.places.length,1);
    assert.ok(star.rest===star.places[0].view);
    assert.equal(W.starForm(star.wv.wi,star.wv.letter),'木曜日');
    advance(1.5);
    assert.equal(W.starBack(),true);
    advance(1.5);
    comparePose(z,far,1);
    assert.equal(star.places.length,0);
    assert.equal(star.bearingCi,anchor);
    assert.equal(one(ui,'nc-tally').textContent,tally);
    assert.ok(one(ui,'nc-prior').hidden);
    assert.equal(one(ui,'nc-member').textContent,'木');
    assert.equal(ui.ownerDocument.activeElement,one(ui,'nc-preview'));
    assert.equal(chart.key({key:'Escape', composedPath:()=>[]}),false);
    assert.equal(W.starBack(),false);
    assert.equal(star.study.code,'N4');
    z.starFar(false); advance(1.5); comparePose(z,near,1);
    chart.destroy();
  }
});

test('The short portrait keeps a true example at both rail stops, across Back and enlargement', () => {
  for (const ja of [false,true]) {
    const z=journey(ja,['木曜日','もくようび','日光','にっこう']);
    const {ui,level,star,chart}=z;
    z.layout(320,568,60); level.choose('N4'); z.starFar(true); z.advance(1.5);
    z.pins[0].fire('focus'); z.sync();
    assert.equal(one(ui,'nc-chart').dataset.pocket,'1');
    const example=one(ui,'nc-preview');
    assert.equal(one(example,'nc-spelling').textContent,'木曜日');
    assert.match(example.attrs['aria-label'],/もくようび/u);
    z.pins[0].fire('blur',{relatedTarget:example}); example.focus(); z.sync(); example.click(); z.advance(1.5);
    assert.equal(star.wv.wi,0);
    assert.equal(star.wv.letter,0);
    assert.equal(z.W.starBack(),true); z.advance(1.5);
    assert.equal(ui.ownerDocument.activeElement,one(ui,'nc-preview'));
    level.choose('N1'); z.sync();
    assert.equal(one(ui,'nc-spelling').textContent,'陽光');
    z.layout(390,844);
    assert.equal(one(ui,'nc-chart').dataset.pocket,'0');
    assert.equal(one(ui,'nc-spelling').textContent,'陽光');
    chart.destroy();
  }
});

test('Wide retires a pressed example even if a level preview is canceled before the next frame', () => {
  const z=journey(), {ui,star,level,chart}=z;
  z.layout(390,844); z.starFar(true); z.advance(1.5);
  const touch={pointerType:'touch',pointerId:3,clientX:100,clientY:160,detail:1};
  const obsolete=one(ui,'nc-preview');
  obsolete.fire('pointerdown',touch);
  level.preview('N1'); level.cancel();
  obsolete.fire('pointerup',touch); obsolete.fire('click',touch); obsolete.click();
  z.sync(); obsolete.click();
  assert.equal(star.wv,null);
  assert.equal(star.places.length,0);
  level.choose('N1'); z.sync();
  const current=one(ui,'nc-preview');
  assert.equal(one(current,'nc-spelling').textContent,'陽光');
  current.click();
  assert.equal(star.wv.wi,8);
  assert.equal(star.wv.letter,8);
  assert.equal(star.study.code,'N1');
  chart.destroy();
});
