// Offline geometry, submissions and input. No WebGL, browser or app data.
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = path => readFileSync(new URL('../sky/' + path, import.meta.url), 'utf8');
const world = read('star7/sky-world.js'), web = read('star6/sky-web.js');
const core = runInNewContext(read('star6/sky.js') + '\nwindow.BunkiSky', {window:{}});
const { clamp, smooth, lerp, hex } = core.tools;
const cut = (src, left, right) => {
  const a = src.indexOf(left), b = src.indexOf(right, a + left.length);
  assert.ok(a >= 0 && b > a, left);
  return src.slice(a,b);
};
const code = [
  cut(world,'const ROWS =','function soundOrder()'),
  cut(world,'function sectors()', '/** The titles of the articles'),
  cut(world,'let ridgeHome =','api.overview = setOver'),
  cut(world,'function maskAt(x, y)', 'function drawField(dt)'),
  cut(world,'const ridgeRadii =','/** The third file: sentences'),
  cut(web,'function refreshReach(force)', 'let hinted ='),
  'W.tgt=tgt; W.star=star;',
].join('\n');
const TAU = Math.PI * 2, wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-7, a + ' vs ' + b);
const sizes = [[320,568,68],[390,844,68],[844,390,56],[1440,900,72],[568,320,56]];
function fixture(lens = 'form', [width,height,foot] = sizes[1]) {
  const colors = core.LOOKS.hokusai;
  const S = { W:width, H:height, foot, small:width < 720, frame:1, dpr:2, reduced:true,
    driftK:{x:1,v:0}, pointer:{inside:false}, moon:{dir:[.4,.3,.8]},
    mask:[[14,height/2,17,200,25,1],[width-25,height/2,24,170,20,1],[width/2,height-foot-36,77,20,18,1]],
    pal: { c:colors.c.map(hex), glow:hex(colors.glow), mistA:hex(colors.mistA), text:hex(colors.text) } };
  const cam = { a:.42, aTo:null, phi:{x:.6,v:0}, pitch:{x:-.23}, yaw:{x:.17}, offY:{x:19}, offZ:{x:140} };
  const tgt = { ov:0, yaw:.18, pitch:-.21, offY:27, offZ:155 }; // mid-flight, restore the pose on screen
  const hits = [], draws = [], actions = [], beam = [], n = 18;
  const groups = [3,12,56].map((i,k) => ({ i, big:k===1, realm:k, words:[k], chars:[k], mid:k*1.8-.28,
    label:'水', ch:['水','田','木'][k], name:'root' + k }));
  const realms = groups.map(g => ({ i:g.realm, th0:g.mid-.1, mid:g.mid+.1, mark:'山', name:'mountain', words:1 }));
  const W = { lens, ready:true, fonts:true, n, nk:n, studyCode:'', lineCut:0, thOf:t=>t, web:{ isOpen:()=>false,
      openFamily:i=>actions.push(['family',i]) },
    D:{kanji:Array.from({ length:n }, (_,i)=>[String.fromCodePoint(0x4e00+i),'note',[],[]]),
      words:Array.from({ length:n },(_,i)=>['語',['あ','イ','カ','し','わ','や'][i%6]]),
      pos:{ k:Array.from({ length:n*3 },(_,i)=>(i/3+.25)*TAU/n) }},
    fam:Array.from({length:n},(_,i)=>Array(i+7).fill(i)),
    rOrder:{ signs:[{a:1,th:.2},{a:4,th:1},{a:-1,th:2}], rest:8, restStart:1.5 },
    ctx:{ articles:[null,[0,0,0,'N4'],null,null,[0,0,0,'N1']] },
  };
  const state = { S,W,cam,tgt, Math,TAU,wrapA,clamp,smooth,lerp, opt:{lang:'en'},
    vel:{}, wh:{}, pullBack:0, base:{alpha:{x:1}}, view:{over:1}, hits, web:{cur:null}, focused:null,
    star:{ok:true, con:Array.from({length:n},(_,i)=>i)}, starFar:b=>actions.push(['starFar',b]),
    starGo:i=>actions.push(['kanji',i]), kanjiSay:()=>null,
    soundOrder:()=>({rank:Array.from({length:n},(_,i)=>i)}), inBand:i=>i!==3&&i!==9&&i!==15,
    radicalOrder:()=>({realms,live:groups}), offers:{members:xs=>xs,count:()=>6},
    L:{sayDown:s=>s,sayStar:s=>s,sayFamily:s=>s,reachOver:'overview'},
    setReach:list=>{state.reach=list;}, inkUnder:()=>{},
    spriteFor:(id,text,kind,px)=>({px,w:24+px*[...text].length*(kind==='e'?.53:1)}),
    pushPt:(...args)=>beam.push(args), pushLabel:(x,y,size,sp)=>draws.push([x,y,size,sp]),
    MAXV:96000, VSTR:10, lin:new Float32Array(960000), nLin:0,
  };
  runInNewContext(code,state);
  const render=()=>{
    S.frame++; state.base.alpha.x=1; state.nLin=0; draws.length=beam.length=0;
    state.drawRings();
    return W.ridgeFrame;
  };
  state.setOver(true);
  state.refreshReach(true);
  return {state,W,S,cam,tgt,render,draws,beam,actions};
}

test('the forward and inverse rays agree across the seam and near terrain moves faster',()=>{
  const {state,cam,render} = fixture();
  for (const a of [0,.7,-.2,2*Math.PI,-7.2]) {
    cam.a = a;
    const v = render();
    for (const [j,r] of [6.6,3.55,2.18,1.48].entries()) {
      for(const x of [0,13.5,151.2,195,323.4,390]){
        const th = state.ridgeRay(v,x,r);
        near(state.ridgeX(v,th,r),x);
        near(state.ridgeX(v,th+TAU,r),x);
        near(state.ridgeY(v,th,j),state.ridgeY(v,th-TAU,j));
      }
    }
    assert.ok(state.ridgeX(v,a+.1,1.48)>state.ridgeX(v,a+.1,6.6));
  }
});

test('all four lenses focus actual labels with a clear target and bounded finite geometry',()=>{
  for (const size of sizes) for (const lens of ['form','mean','sound','read']) {
    const {state,S,W,render,draws}=fixture(lens,size);
    const list=state.reach;
    assert.ok(list.length, lens);
    assert.equal(new Set(list.map(i=>i.key)).size,list.length);
    for (const item of list) {
      item.focus(); render();
      const box=item.pos();
      assert.ok(box, lens+' '+item.key+' '+size);
      near(box.x,S.W/2);
      assert.ok(box.w>=44 && box.h>=44 && state.maskAt(box.x,box.y,box.w/2,box.h/2)>.81);
      assert.ok(draws.some(([x,y,size])=>size>=28 && Math.abs(x-box.x)<1 && Math.abs(y-box.y)<box.h/2));
      const own = W.rimHits.filter(b=>state.ridgeHit(b.x,b.y)===b);
      assert.equal(own.length, W.rimHits.length);
      assert.ok(state.nLin>0 && state.nLin<18000 && state.nLin%3===0 && !W.lineCut);
      item.blur();
    }
    assert.ok(state.lin.subarray(0,state.nLin*state.VSTR).every(Number.isFinite));
    assert.equal(state.base.alpha.x,0);
  }
});

test('keyboard and touch open the same original index and never a different filtered neighbour',()=>{
  for(const lens of ['form','mean','read','sound']){
    const {state,W,S,render,actions,cam}=fixture(lens);
    if(lens==='sound') assert.ok(!W.sectors().some(s=>s.name==='さ'));
    for (const item of state.reach) {
      state.setOver(true); item.focus(); render();
      const b=item.pos(), s=b.route;
      const compare=()=>{
        near(cam.a,s.landing??s.th);
        if(s.ki!=null)assert.deepEqual(actions.pop(),['kanji',s.ki]);
        if(s.g)assert.deepEqual(actions.pop(),['family',s.g.i]);
        assert.equal(W.tgt.ov,0);
      };
      state.ridgeTap(b.x,b.y,state.ridgePress(b.x,b.y)); compare();
      state.setOver(true); item.focus(); render(); item.act(); compare();
    }
    state.setOver(true); render(); S.frame+=2;
    assert.equal(state.ridgeHit(195,310),null);
    W.secCache=null;
    state.reach[0].act();
    assert.equal(W.tgt.ov,1);
  }
});

test('empty sky restores the exact pose while an exposed ridge descends at the touched bearing',()=>{
  const {state,cam,tgt,S,render}=fixture('read');
  cam.a+=1.8*TAU; cam.phi.x=1.12; render();
  state.ridgeTap(135,110,state.ridgePress(135,110));
  assert.equal(tgt.ov,0);
  near(cam.a,.42); near(tgt.pitch,-.23); near(tgt.yaw,.17); near(tgt.offY,19); near(tgt.offZ,140);
  state.setOver(true);
  const v=render(), x=117, y=S.H-S.foot-9;
  const hit=state.ridgeHit(x,y);
  assert.ok(Number.isFinite(hit.th));
  const j=v.rows.findLastIndex((_,i)=>y>=state.ridgeAt(v,x,i));
  near(state.ridgeX(v,hit.th,[6.6,3.55,2.18,1.48][j]),x);
  state.ridgeTap(x,y,state.ridgePress(x,y)); near(cam.a,hit.th);
  assert.equal(tgt.ov,0);
});

test('a new lens, rail or different press target cannot inherit a touch',()=>{
  const {state,W,render}=fixture();
  render();
  const b=W.rimHits[0];
  assert.ok(b);
  state.ridgeTap(b.x,b.y,state.ridgePress(b.x,b.y-b.h));
  assert.equal(W.tgt.ov,1);
  W.studyCode='N1'; assert.equal(state.ridgeHit(b.x,b.y),null);
  W.studyCode=''; W.lens='read'; assert.equal(state.ridgeHit(b.x,b.y),null);
  state.setOver(false);
  W.lens='star'; state.setOver(true);
  assert.equal(W.tgt.ov,0);
});

test('a single eligible grade remains reachable through the seam and behind either shoulder',()=>{
  const {state,W,cam,render}=fixture('read',sizes[0]);
  const th=.02;
  W.rOrder={signs:[{a:1,th}],rest:0}; W.secCache=null;
  let guided=0;
  for(let i=0;i<16;i++){
    cam.a=i*TAU/16;
    render();
    assert.equal(W.rimHits.length,1,'position '+i);
    const b=W.rimHits[0];
    assert.equal(b.route.name,'N4');
    if(b.guide!=null) {
      assert.equal(b.guide,Math.sign(wrapA(th-cam.a)));
      guided++;
    }
    state.ridgeTap(b.x,b.y,state.ridgePress(b.x,b.y));
    near(cam.a,th);
    state.setOver(true);
  }
  assert.ok(guided>0 && guided<16);
});

test('a held pointer cannot inherit a re-rendered namesake or a newly opened overview',()=>{
  const {state,W,render,actions}=fixture('form');
  render();
  const {x,y,route}=W.rimHits[0];
  const press=state.ridgePress(x,y);
  W.studyCode='N4'; W.secCache=null; render();
  assert.equal(state.ridgeHit(x,y).route.name,route.name);
  assert.notEqual(state.ridgeHit(x,y).route,route);
  state.ridgeTap(x,y,press);
  assert.equal(W.tgt.ov,1);
  const second=state.ridgePress(x,y);
  state.setOver(false); state.setOver(true); render();
  state.ridgeTap(x,y,second);
  assert.equal(W.tgt.ov,1);
  assert.equal(actions.length,0);
  state.ridgeTap(x,y,state.ridgePress(x,y));
  assert.equal(W.tgt.ov,0);
  assert.equal(actions.length,1);
});

test('the shared keyboard still descends by bearing in the Star 6 comparison engine',()=>{
  const legacy=read('star6/sky-world.js');
  const {state,W,cam}=fixture('read');
  W.cam=cam;
  W.rOrder.signs[0].th0=0;
  W.rOrder.signs[1].th0=.5;
  W.setOver=on=>{W.tgt.ov=Number(on);};
  W.secCache=null;
  runInNewContext(cut(legacy,'function sectors()', 'W.sectors = sectors;')+'W.sectors = sectors;',state);
  assert.ok(W.sectors().some(s=>s.name==='…'));
  const open=W.openRidge,focus=W.focusRidge;
  for(const pair of [[undefined,undefined],[undefined,focus],[open,undefined]]) {
    [W.openRidge,W.focusRidge]=pair;
    W.tgt.ov=1;
    state.refreshReach(true);
    assert.equal(state.reach.length,2);
    assert.equal(new Set(state.reach.map(s=>s.key)).size,2);
    for(const [i,button] of state.reach.entries()) {
      W.tgt.ov=1;
      assert.equal(button.pos(),null);
      assert.equal(button.focus,undefined);
      button.act();
      near(cam.aTo,W.sectors()[i].th);
      assert.equal(W.tgt.ov,0);
    }
  }
});
