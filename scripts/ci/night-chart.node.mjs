import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installNightChart } from '../../prototypes/corridor/sky/star7/night-chart.mjs';
class Element {
 getContext(){return null}
 contains(e){return all(this).includes(e)}
 prepend(child){this.children.unshift(child); child.parentNode=this}
 get hidden(){return this.isHidden??false} set hidden(h){this.isHidden=!!h}
 querySelector(s){return s.startsWith('.')?many(this,s.slice(1))[0]||null:null}

 constructor(tag,doc){Object.assign(this,{tagName:tag.toUpperCase(),ownerDocument:doc,children:[],listeners:{},dataset:{},attrs:{},value:'',className:'',text:'',open:false,style:{setProperty(k,v){this[k]=v;}},isConnected:true});}
 append(...nodes){for(const n of nodes){if(typeof n==='string'){const t=new Element('text',this.ownerDocument);t.textContent=n;this.append(t)}else {n.parentNode=this;this.children.push(n)}}}
 appendChild(n){this.append(n);return n}
 replaceChildren(...nodes){this.text='';this.children=[];this.append(...nodes)}
 setAttribute(k,v){this.attrs[k]=String(v);if(k==='class')this.className=String(v)}
 getAttribute(k){return this.attrs[k]??null}
 get textContent(){return this.text+this.children.map(c=>c.textContent).join('')}
 set textContent(t){this.text=String(t);this.children=[]}
 addEventListener(k,f){(this.listeners[k]??=[]).push(f)}
 removeEventListener(k,f){this.listeners[k]=this.listeners[k]?.filter(x=>x!==f)}
 fire(k,v={}){let e={target:this,currentTarget:this,preventDefault(){},stopPropagation(){},...v};for(const f of this.listeners[k]||[])f(e);this['on'+k]?.(e)}
 click(){this.fire('click')}
 remove(){this.isConnected=false;if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(c=>c!==this)}
 focus(){this.ownerDocument.activeElement=this} scrollIntoView(){} scrollTo(){}
 showModal(){assert.ok(!this.open);this.open=true}
 close(){if(this.open){this.open=false;this.fire('close')}}
}
const all=el=>[el,...el.children.flatMap(all)];
const many=(el,cls)=>all(el).filter(c=>c.className.split(/\s+/).includes(cls));
const one=(el,cls)=>{const found=many(el,cls)[0];assert.ok(found,cls);return found};

function arrange(ja=false){
 const doc={createTextNode(t){return String(t)},createElement(tag){return new Element(tag,doc)},intro:null,querySelector(s){return s==='.pl-intro'?this.intro:null}};
 const ui=doc.createElement('div'),wrap=doc.createElement('div');wrap.append(ui);
 const chars=Array.from('人言手水木糸宀一');
 const realms=chars.map((mark,i)=>({i,mark,ja:mark+'の世界',en:'Realm '+mark}));
 const cons=chars.map((label,i)=>({i,label,realm:i,nameJa:label+'の仲間',gloss:'Family '+label,members:[i]}));
 const star={ok:true,hid:new Set(),realms,cons,con:cons.map(c=>c.i),words:chars.map((_,i)=>[3,4].includes(i)?[0]:[]),wv:null,face:3,sel:-1,word:-1,con1:-1,far:false,fzS:0};
 const S={W:390,H:844,foot:56,px:195,py:390,dpr:2,look:'hokusai',frame:0,dead:false,paused:false};
 const calls=[];
 const W={ready:true,lens:'star',star,D:{kanji:chars.map(c=>[c]),words:[['水木',0,0,0,[3,4]]]},rdS:['すいもく'],web:{isOpen:()=>false},
 nightPoint(i,out){if(this.noPin===i)return false;out[0]=195+80*Math.cos(i*Math.PI/4);out[1]=390+80*Math.sin(i*Math.PI/4);return true},
 nightBookmark(){return ()=>{calls.push('back');star.con1=-1;return true}},
 starFrame(i){calls.push(['frame',i]);star.con1=i;return true},
 starGo(k){calls.push(['go',k]);star.sel=k;return true},
 starWordOpen(w){calls.push(['word',w]);star.wv={wi:w};return true}};
 const api={ok:true,W,S,ui,wrap,opt:{lang:ja?'ja':'en'},wall:{mode:()=>''}};
 const chart=installNightChart(api);
 const sync=()=>{S.frame++;chart.sync()};
 sync();
 return {api,doc,W,S,star,chart,ui,calls,sync};
}
test('Within a view, aim eight pins at true points. No stale pins on losing a point or fallback',()=>{
 const {chart,W,S,api,star,ui,sync,doc}=arrange();
 assert.equal(W.nightChart,chart);
 assert.equal(installNightChart(api),chart);
 assert.equal(many(ui,'nc-chart').length,1);
 const root=one(ui,'nc-chart');assert.ok(!root.hidden);
 assert.equal(chart.ready,false);
 star.far=true;star.fzS=1;sync();
 assert.equal(chart.ready,true);assert.ok(!one(ui,'nc-rose').hidden);
 const pins=many(ui,'nc-pin');assert.equal(pins.length,8);
 assert.equal(new Set(pins.map(p=>p.style.transform)).size,8);
 for(const pin of pins) assert.ok(pin.getAttribute('aria-label')&&pin.textContent.length);
 W.noPin=3;sync();assert.equal(chart.ready,false);assert.ok(one(ui,'nc-rose').hidden);
 W.noPin=null;sync();assert.equal(chart.ready,true);
 star.sel=2;sync();assert.equal(chart.ready,false);assert.ok(root.hidden);
 star.sel=-1;sync();assert.ok(!root.hidden);
 assert.equal(pins[2].dataset.seen,'1');
 assert.notEqual(pins[3].dataset.seen,'1');
 api.wall.mode=()=> 'wall';sync();assert.ok(root.hidden);api.wall.mode=()=>'';
 W.lens='river';sync();assert.ok(root.hidden);W.lens='star';
 W.web.isOpen=()=>true;sync();assert.ok(root.hidden);W.web.isOpen=()=>false;
 doc.intro={hidden:false};sync();assert.ok(root.hidden);doc.intro.hidden=true;sync();assert.ok(!root.hidden);
 chart.destroy();chart.destroy();sync();
 assert.ok(!W.nightChart);assert.equal(ui.children.length,0);
});
test('Opening and searching never fly. Choosing follows the original world API and returns exactly once',()=>{
 const {chart,ui,W,S,star,calls,sync}=arrange();
 one(ui,'nc-map').click();
 const sheet=one(ui,'nc-sheet');assert.ok(sheet.open);assert.deepEqual(calls,[]);
 assert.equal(chart.key({key:'ArrowUp',composedPath:()=>[one(ui,'nc-query')]}),true);
 one(sheet,'nc-row').click();sync();assert.deepEqual(calls,[['frame',3]]);assert.ok(!sheet.open);
 const prior=one(ui,'nc-prior');assert.ok(!prior.hidden);prior.click();sync();assert.deepEqual(calls,[['frame',3],'back']);assert.ok(prior.hidden);
 function find(q){one(ui,'nc-map').click();const box=one(sheet,'nc-query');box.value=q;box.fire('input');one(sheet,'nc-row').click();sync()}
 find('水木');assert.deepEqual(calls.at(-1),['word',0]);assert.ok(one(ui,'nc-chart').hidden);
 star.wv=null;sync();find('手');assert.deepEqual(calls.at(-1),['go',2]);
 star.sel=-1;sync();one(ui,'nc-map').click();chart.destroy();assert.ok(!sheet.open);
});
test('No mystery work during loading or destruction. Native dialog keys, no timers or storage',()=>{
 assert.equal(installNightChart(null),null);
 const {W,S,chart,star,ui,sync}=arrange(true);
 const root=one(ui,'nc-chart');
 assert.match(one(ui,'nc-map').textContent,/[\u3040-\u9faf]/u);
 assert.equal(chart.key({key:'ArrowLeft',composedPath:()=>[]}),false);
 S.paused=true;sync();assert.ok(root.hidden);
 S.paused=false;sync();assert.ok(!root.hidden);
 S.dead=true;sync();assert.equal(ui.children.length,0);assert.ok(!W.nightChart);
 const s=readFileSync(new URL('../../prototypes/corridor/sky/star7/night-chart.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(s,/localStorage|sessionStorage|indexedDB|innerHTML|insertAdjacentHTML|fetch\s*\(|requestAnimationFrame|setInterval|setTimeout|getBoundingClientRect|offsetWidth|eval\(/u);
});
test('mobile word branches reserve the native front room and close with a stale or covered view',()=>{
 const {W,S,api,star,chart,ui,sync,doc}=arrange();
 const lay={W:S.W,H:S.H,nar:true,wi:0,text:'水木',capY:208,groups:[],glyphs:[{k:3,ch:'水'},{k:4,ch:'木'}]};
 const v=star.wv={wi:0,a:.2,lay,cap:{h:98,w:200}};
 sync();assert.equal(chart.forked,null);
 v.a=1;sync();
 assert.equal(chart.forked===v,true,'live word only');
 const tray=one(ui,'nc-inlay');assert.ok(tray&&!tray.hidden);
 assert.equal(ui.dataset.wordBranches,'on');assert.equal(one(ui,'nc-chart').hidden,true);
 const keys=all(tray).filter(b=>b.tagName==='BUTTON');
 assert.equal(keys.length,2);
 for(const key of ['Enter',' '])assert.equal(chart.key({key,composedPath:()=>[keys[0],tray,ui]}),true);
 assert.equal(chart.key({key:'Escape',composedPath:()=>[keys[1],tray,ui]}),false);
 W.web.isOpen=()=>true;sync();assert.equal(chart.forked,null);assert.ok(tray.hidden);
 W.web.isOpen=()=>false;sync();assert.equal(chart.forked===v,true);
 S.paused=true;sync();assert.equal(chart.forked,null);assert.equal(ui.dataset.wordBranches,undefined);
 S.paused=false;v.lay.nar=false;sync();assert.equal(chart.forked,null);
 v.lay.nar=true;sync();assert.equal(chart.forked===v,true);
 chart.destroy();assert.equal(many(ui,'nc-inlay').length,0);assert.equal(chart.forked,null);assert.equal(ui.dataset.wordBranches,undefined);
});
test('the central word and native close target remain when narrow branches take their turn',()=>{
 const src=readFileSync('prototypes/corridor/sky/star7/sky-world.js','utf8');
 const body=src.slice(src.indexOf('function wordDraw('),src.indexOf('function wordOpen('));
 const ownership=body.indexOf('W.nightChart?.forked');
 assert.ok(ownership>body.indexOf('if (cur) st.vHits.length = 0'));
 assert.ok(ownership < body.indexOf("st.vHits.push({ t: 'vk'"));
 assert.ok(body.includes("st.vHits.push({ t: 'vv'"));
 assert.ok(body.includes('lay.nar'));const layout=src.slice(src.indexOf('function wordLayout('),src.indexOf('function wordRoute('));
 assert.ok(layout.includes('(S.W - 120) / (n * 1.03)'));
 assert.ok(layout.includes('nar ? S.W - 120 : S.W - 28'));
 assert.ok(layout.includes('cx = nar ? (S.W - 24) / 2 : S.px'));
 for(let width=320;width<900;width++){
  const cx=(width-24)/2,span=width-120;
  assert.ok(cx-span/2>=48 && cx+span/2<=width-72);
 }
});

test('Selected phone stars yield only to their live word group, which gives back the keyboard on exit',()=>{
 const {doc,ui,star,S,W,chart,sync,api}=arrange();
 doc.createElementNS=(ns,t)=>doc.createElement(t);
 Object.assign(star,{sel:3,selA:1,diveZ:0,fzS:0,far:false,
   sx:{3:190},sy:{3:390},cs:{3:76},dx:{3:0},dy:{3:0},
   lay:{k:3,cs:70,items:[{wi:0}]},places:[{k:3}]});
 sync();
 assert.equal(chart.fanned?.lay,star.lay);
 assert.equal(ui.dataset.starWords,'on');
 const word=one(ui,'nc-star-word');
 assert.match(word.textContent,/水木/u);
 for(const key of ['Enter',' '])assert.equal(chart.key({key,composedPath:()=>[word,ui]}),true);
 assert.equal(chart.key({key:'Escape',composedPath:()=>[word,ui]}),false);
 assert.equal(chart.forked,null);
 api.wall.mode=()=>'open';sync();assert.equal(chart.fanned,null);
 assert.ok(one(ui,'nc-star-words').hidden);
 api.wall.mode=()=>'';sync();assert.equal(chart.fanned?.k,3);
 W.web.isOpen=()=>true;sync();assert.equal(chart.fanned,null);
 W.web.isOpen=()=>false;S.paused=true;sync();assert.equal(chart.fanned,null);
 S.paused=false;sync();assert.equal(chart.fanned?.k,3);
 star.sel=-1;sync();assert.ok(!ui.dataset.starWords);assert.equal(chart.fanned,null);
 chart.destroy();assert.equal(ui.children.length,0);assert.ok(!ui.dataset.starWords);
});

import { chartExample } from '../../prototypes/corridor/sky/star7/night-chart.mjs';
import { makeNightIndex } from '../../prototypes/corridor/sky/star7/night-index.mjs';

test('one ordinary shelf visit still opens the right family after an uncounted preview', () => {
  for (const ja of [false, true]) {
    const { star, chart, ui, W, S, calls, sync } = arrange(ja);
    star.far = true;
    star.fzS = 1;
    sync();
    const map = one(ui, 'nc-map'), caption = one(ui, 'nc-caption');
    const pins = many(ui, 'nc-pin'), active = pins[3], other = pins[4];
    const tally = () => one(map, 'nc-tally').textContent;
    assert.equal(tally(), '0/8');
    assert.equal(chart.heading.caption, caption);
    assert.equal(one(caption, 'nc-spelling').textContent, '水木');
    assert.equal(one(caption, 'nc-member').textContent, '水');
    assert.equal(one(caption, 'nc-reading').textContent, 'すいもく');
    assert.equal(one(caption, 'nc-example').lang, 'ja');
    const action = one(caption, 'nc-preview');
    assert.deepEqual(all(caption).filter(n => n.tagName === 'BUTTON'), [action]);
    assert.equal(action.getAttribute('type'), 'button');
    assert.match(action.getAttribute('aria-label'), ja ? /「水木」（すいもく）を開く/u : /Open 水木 · すいもく/u);
    const unchanged = chart.heading;
    sync();
    assert.equal(chart.heading, unchanged);
    other.fire('pointermove', { pointerType: 'touch', buttons: 1 });
    sync();
    assert.equal(chart.heading, unchanged);
    other.fire('pointermove', { pointerType: 'mouse', buttons: 1 });
    sync();
    assert.equal(chart.heading, unchanged);
    other.fire('pointermove', { pointerType: 'mouse', buttons: 0 });
    sync();
    assert.equal(one(caption, 'nc-member').textContent, '木');
    assert.equal(other.dataset.preview, '1');
    assert.match(caption.textContent, ja ? /木を開く/u : /Open 木/u);
    assert.match(map.getAttribute('aria-label'), ja ? /水を開く/u : /Open 水/u);
    assert.equal(active.getAttribute('aria-pressed'), 'true');
    assert.equal(other.getAttribute('aria-pressed'), 'false');
    assert.equal(chart.bearing.ci, 3);
    assert.equal(tally(), '0/8');
    assert.deepEqual(calls, []);
    other.fire('pointercancel');
    sync();
    assert.equal(one(caption, 'nc-member').textContent, '水');
    other.fire('focus');
    sync();
    assert.equal(one(caption, 'nc-member').textContent, '木');
    assert.match(other.getAttribute('aria-label'), /水木 · すいもく/u);
    other.fire('blur');
    sync();
    assert.equal(other.dataset.preview, undefined);
    other.fire('focus');
    sync();
    W.noPin = 5;
    sync();
    assert.equal(chart.ready, false);
    assert.equal(many(caption, 'nc-example').length, 0);
    W.noPin = null;
    sync();
    assert.equal(one(caption, 'nc-member').textContent, '水');
    S.H = 600;
    sync();
    assert.equal(many(caption, 'nc-example').length, 0);
    S.H = 844;
    sync();
    other.click();
    const sheet = one(ui, 'nc-sheet');
    assert.ok(sheet.open);
    assert.equal(tally(), '0/8');
    assert.deepEqual(calls, []);
    const first = one(sheet, 'nc-row');
    assert.equal(one(first, 'nc-glyph').textContent, '木');
    first.click();
    sync();
    assert.deepEqual(calls, [['frame', 4]]);
    assert.equal(tally(), '1/8');
    assert.equal(other.dataset.seen, '1');
    assert.equal(many(caption, 'nc-example').length, 0, 'No suggestion after the last family');
    assert.equal(other.getAttribute('aria-pressed'), 'true');
    chart.destroy();
  }
});

test('a preview requires a visible shelf member, verified reciprocal word and complete shown reading', () => {
  const { W, star } = arrange();
  const sample = () => {
    const index = makeNightIndex(W);
    const family = index.families.get(3);
    assert.equal(chartExample(index, { ...family }), null, 'Reject unrelated snapshots');
    const example = chartExample(index, family);
    assert.equal(index.count(), 0);
    return example;
  };
  star.cons[3].label = '氵';
  assert.equal(sample().member.text, '水');
  W.rdS[0] = 'すいよう';
  assert.equal(sample().word.reading, 'すいよう', 'Only the world owns the shown reading');
  for (const invalid of ['', 'すいようびです', 'すい(よう)', '   ']) {
    W.rdS[0] = invalid;
    assert.equal(sample(), null);
  }
  W.rdS[0] = 'すいもく';
  star.hid.add(0);
  assert.equal(sample(), null);
  star.hid.clear();
  star.words[4] = [];
  assert.equal(sample(), null, 'A single posting cannot back both characters');
  star.words[4] = [0];
  W.D.words[0][0] = '水火';
  assert.equal(sample(), null);
  W.D.words[0][0] = '水木水木';
  assert.equal(sample(), null, 'No truncated spelling');
  W.D.words[0][0] = '水木';
  for (const k of [8, 9, 10]) {
    star.con.push(3);
    star.words.push([]);
    W.D.kanji.push([['火', '日', '月'][k - 8]]);
    star.cons[3].members.unshift(k);
  }
  assert.equal(sample(), null, 'The fourth member is absent from the real shelf preview');
});

import { runInNewContext } from 'node:vm';
import { chartBearing, roseMotion } from '../../prototypes/corridor/sky/star7/chart-bearing.mjs';

const glassSource = readFileSync(new URL('../../prototypes/corridor/sky/star7/sky-world.js', import.meta.url), 'utf8');
const cutGlass = (a,b) => {
  const start = glassSource.indexOf(a), end = glassSource.indexOf(b, start + 1);
  assert.ok(start >= 0 && end > start, a);
  return glassSource.slice(start,end);
};
const glassBody = cutGlass('function starOrbit(th)', '/** The stars\' own clock') +
  cutGlass('let roseHold = null;', 'const onMouseDown = (e)') +
  cutGlass("wrap.addEventListener('lostpointercapture'", "window.addEventListener('keydown', onKey, true)") +
  '\n({onDown,onMove,onUp})';

function spokes(S, phase, sweep = 1) {
  // The same nonuniform headings exercised in chart-bearing.node.mjs.
  return [34.486,93.8685,133.893,185.9455,251.1355,300.0825,356.778,412.0765].map((d,i) => {
    const theta = phase + sweep * d * Math.PI * 2 / 431.363;
    return [S.px + (65+i)*Math.cos(theta), S.py + (65+i)*Math.sin(theta)];
  });
}
function frameOf(S, phase, sweep = 1) {
  return chartBearing(S.W,S.H,S.foot,S.px,S.py,spokes(S,phase,sweep));
}

test('a press follows the moving fit, through north, the seam, and a reversal', () => {
  for (const [W,H,foot] of [[320,688,60],[390,844,56],[1280,844,56]]) {
    const S = { W,H,foot,px:W/2,py:H*(W<720 ? .56 : .43) };
    for (const sweep of [1,-1]) for (const i of [0,2,4,7]) {
      const initial = frameOf(S,0,sweep);
      const p = initial.pins[i];
      const move = roseMotion(initial,S,p.x,p.y);
      let angle = 0;
      // Several turns without painting between individual input samples.
      const steps = Array.from({length:97},(_,n)=>2*Math.PI*n/96);
      for (const phase of [...steps,...steps.slice().reverse()]) {
        const q = frameOf(S,phase,sweep).pins[i];
        angle += move(q.x,q.y);
        const got = frameOf(S,angle,sweep).pins[i];
        assert.ok(Math.hypot(got.x-q.x,got.y-q.y) < .6, [W,i,phase,angle].join());
      }
      assert.ok(Math.abs(angle)<.003, 'reversed to origin');
    }
  }
});

test('no half-turn from a chord across the hub, with or without centre samples', () => {
  const S = { W:320,H:688,foot:60,px:160,py:385 };
  const s = frameOf(S,0), {cx,cy,radius:r} = s;
  for (const via of [true,false]) {
    const move = roseMotion(s,S,cx+r,cy);
    if (via) assert.equal(move(cx,cy),0);
    assert.equal(move(cx-r,cy),0);
    const next = move(cx-r,cy-14);
    assert.ok(next>.1 && next<.3, 'normal turning resumes');
  }
});

function glassFixture(ja=false) {
  const base = arrange(ja), { S, star, W, ui, calls, sync } = base;
  const cam = { a:0 }, pt = {}, pinch = { ids:new Map() };
  Object.assign(S, { W:320, H:688, foot:60, px:160, py:385, reduced:ja });
  Object.assign(star, { far:true, kk:1, fzS:1, fzTo:1, E:[{x:10,v:0},{x:1,v:0},{x:5,v:0}], Eto:[10,1,5], orb:.2, glide:{} });
  W.nightPoint = (i,out) => {
    if (W.noPin===i) return false;
    [out[0],out[1]] = spokes(S,cam.a)[i];
    return true;
  };
  sync();
  const pins=many(ui,'nc-pin'), sheet=one(ui,'nc-sheet'), canvas={}, caps=[], listeners={};
  const wrap = { classList:{ add(){},remove(){} }, setPointerCapture:id=>caps.push([id,'wrap']),
    addEventListener(type,fn){ listeners[type]=fn; }};
  for(const [i,p] of pins.entries()) p.setPointerCapture=id=>caps.push([id,i]);
  W.web.tap = () => calls.push('sky');
  // Pointer samples and performance.now share one deterministic clock.
  // A real pinch cannot move twenty pixels in zero elapsed time.
  let timeStamp=100;
  const ctx={
    S, star, W, pt, cam, pinch, canvas, wrap, grabbed:false, vel:{}, hand:{}, zIn:{}, wh:{po:1,pp:1},
    local:e=>[e.x,e.y], setHover(){}, arriveEnd(){}, handDrop(){}, handPick:()=>null, starAnchor:()=>null,
    wordFresh:()=>false, pick:()=>null, tgt:{ov:0}, performance:{now:()=>timeStamp},
    handPan:(x,y,dx,dy)=>calls.push(['pan',dx,dy]), handZoom:z=>calls.push(['zoom',z])
  };
  const {onDown,onMove,onUp}=runInNewContext(glassBody,ctx);
  const send=(type,target,q,pointerId=7,pointerType='touch')=>{
    timeStamp+=16;
    const e={type,target,x:q.x,y:q.y,pointerId,pointerType,button:0,timeStamp};
    if(type==='pointerdown'){
      let stopped=false;
      target.fire?.(type,{...e,stopPropagation(){stopped=true}});
      if(!stopped)onDown(e);
    }
    else if(type==='pointermove')onMove(e);
    else if(type==='lostpointercapture')listeners[type](e);
    else onUp(e);
  };
  // The mounted overview now pans horizontally. Begin on the actual
  // rendered labels and drive the same angular excursions from there.
  // The independent circular projection and gesture tests remain above.
  const centre = pin => {
    const [left,top] = pin.style.transform.split('(')[1].split(',').map(parseFloat);
    return {x:left+parseFloat(pin.style.width)/2, y:top+parseFloat(pin.style.height)/2};
  };
  const initial = pins.map(centre);
  const at = (angle,i=4) => ({x:initial[i].x-angle*S.W/Math.PI, y:initial[i].y});
  return {...base,cam,pt,pinch,pins,sheet,canvas,caps,wrap,ctx,send,at,centre};
}

test('turn the real eye from a button. Preview is free. Native tap after lift still enters its family',()=>{
  for (const ja of [true,false]) {
    const {cam,pt,pins,sheet,calls,star,ui,sync,send,at,ctx,caps,centre}=glassFixture(ja);
    const pin=pins[4];
    send('pointerdown',pin,at(0));
    assert.deepEqual(caps,[[7,4]]);
    assert.equal(star.orb,0);
    assert.equal(ctx.wh.po+ctx.wh.pp,0);
    for (const angle of [.025,.07])send('pointermove',pin,at(angle));
    assert.equal(cam.a,0,'uncommitted tremor');
    for(const angle of [.17,.39,.61,.16,-.28]){
      send('pointermove',pin,at(angle));
      sync();
      assert.ok(Math.abs(cam.a-angle)<.005, 'slop and reversal included');
      assert.equal(pin.dataset.preview,'1');
      assert.equal(one(ui,'nc-member').textContent,'木');
      assert.equal(pins[3].getAttribute('aria-pressed'),'true');
    }
    send('pointerup',pin,at(-.35));
    pin.fire('click',{detail:1,pointerType:'touch'});
    assert.ok(Math.abs(cam.a+.35)<.005 && !pt.down && !ctx.grabbed && !star.glide);
    sync();
    assert.equal(pin.dataset.preview,'1');
    assert.equal(sheet.open,false);
    assert.equal(one(ui,'nc-tally').textContent,'0/8');
    assert.deepEqual(calls,[]);
    const tap = centre(pin);
    send('pointerdown',pin,tap,9);
    send('pointerup',pin,{x:tap.x-3,y:tap.y},9);
    pin.fire('click',{detail:1,pointerType:'touch'});
    assert.ok(sheet.open);
    assert.equal(one(one(sheet,'nc-row'),'nc-glyph').textContent,'木');
    assert.deepEqual(calls,[]);
  }
});

test('a second contact takes the same pinch in either order and neither opens a shelf',()=>{
  for (const kinds of [['pin','canvas'],['canvas','pin'],['pin','pin']]) {
    const {pins,sheet,canvas,wrap,caps,pt,send,at,pinch,calls}=glassFixture();
    const a=kinds[0]==='pin'?pins[4]:canvas, b=kinds[1]==='pin'?pins[0]:canvas;
    const p=at(0), q=at(0,0);
    send('pointerdown',a,p);
    send('pointerdown',b,q,9);
    assert.equal(pt.down,false);
    assert.deepEqual(caps.slice(-2),[[7,'wrap'],[9,'wrap']]);
    send('pointermove',wrap,{x:p.x-20,y:p.y});
    assert.ok(calls.some(c=>c[0]==='zoom' && c[1]>0));
    send('pointerup',wrap,p);
    send('pointerup',wrap,q,9);
    assert.equal(pinch.ids.size,0);
    for(const pin of [pins[4],pins[0]]) if(pin===a||pin===b) pin.fire('click',{detail:1});
    assert.equal(sheet.open,false);
    assert.ok(!calls.includes('sky'));
  }
});

test('no phantom tap on cancellation, loss of capture, stale seat or a fast release. Keyboard remains native',()=>{
  for (const mode of ['pointercancel','lostpointercapture','missing','resize','flick']) {
    const {W,S,cam,pt,pins,sheet,sync,send,at,pinch,calls}=glassFixture();
    const pin=pins[4], p=at(0);
    send('pointerdown',pin,p);
    if (mode==='missing') { W.noPin=7;sync(); W.noPin=null;sync(); }
    if (mode==='resize') { S.W=390;sync(); }
    send(mode==='pointercancel'||mode==='lostpointercapture'?mode:'pointerup',pin,mode==='flick'?at(.37):p);
    pin.fire('click',{detail:1});
    assert.ok(!pt.down && !pinch.ids.size && !sheet.open);
    assert.deepEqual(calls,[]);
    assert.ok(Math.abs(cam.a-(mode==='flick' ? .37 : 0))<.005);
    pin.fire('click',{detail:0,pointerType:''});
    assert.ok(sheet.open);
  }
});

test('map and unrelated buttons cannot take the rose. Blank canvas taps retain their owner',()=>{
  const {ui,send,canvas,wrap,at,calls,pinch,cam}=glassFixture();
  for(const button of [one(ui,'nc-map'),{className:'nc-pin'}]) {
    send('pointerdown',button,at(0));
    assert.equal(pinch.ids.size,0);
  }
  const q=at(0), p={x:q.x+14,y:q.y-19};
  send('pointerdown',canvas,p);
  send('pointerup',wrap,p);
  assert.deepEqual(calls,['sky']);
  assert.equal(cam.a,0);
});

test('the actual All screen opens all eight destinations in a short valley and clears old hits', () => {
  for (const [width,height,foot] of [[844,390,56], [320,568,68], [390,844,68], [1440,900,72]]) {
    const {S,W,star,chart,ui,sync,calls} = arrange();
    Object.assign(S, {W:width,H:height,foot,px:width/2,py:(height-foot)/2});
    W.nightPoint = (i,out) => {
      if(W.noPin===i) return false;
      out[0]=S.px + 82*Math.cos(i*Math.PI/4);
      out[1]=S.py + 82*Math.sin(i*Math.PI/4);
      return true;
    };
    star.far=true;
    star.fzS=1;
    sync();
    assert.equal(chart.ready,true, width+' × '+height);
    const pins=many(ui,'nc-pin');
    assert.equal(pins.length,8);
    assert.equal(many(ui,'nc-origin').length,0,'no central label on the land');
    const occupied=[];
    for (const pin of pins) {
      const m=/translate3d\(([-\d.]+)px,([-\d.]+)px,0\)/.exec(pin.style.transform);
      assert.ok(m);
      const x=Number(m[1]),y=Number(m[2]), w=parseFloat(pin.style.width),h=parseFloat(pin.style.height);
      assert.ok(w>=44 && h>=44 && x>=0 && y>=0 && x+w<=width && y+h<=height-foot);
      for(const p of occupied) assert.ok(x>=p.x+p.w || p.x>=x+w || y>=p.y+p.h || p.y>=y+h);
      occupied.push({x,y,w,h});
      pin.fire('focus');
      sync();
      pin.fire('blur');
    }
    assert.deepEqual(calls, []);
    assert.equal(one(ui,'nc-tally').textContent,'0/8');
    W.noPin=0;
    sync();
    assert.equal(chart.ready,false);
    assert.ok(one(ui,'nc-rose').hidden);
    W.noPin=null;
    sync();
    assert.equal(chart.ready,true);
    pins[4].fire('click',{detail:0});
    assert.ok(one(ui,'nc-sheet').open);
    assert.deepEqual(calls, []);
    chart.destroy();
  }
});

test('the whole chart cue shares one native action and carries the actual underlined member', () => {
  for (const ja of [true, false]) {
    const { star, chart, ui, W, calls, sync } = arrange(ja);
    Object.assign(star, { far:true, fzS:1 });
    sync();
    const first = one(ui,'nc-preview'), pin = many(ui,'nc-pin')[4];
    pin.fire('pointermove', {pointerType:'mouse', buttons:0});
    sync();
    const door = one(ui,'nc-preview');
    pin.fire('pointerleave', {pointerType:'mouse'});
    sync();
    assert.equal(one(ui,'nc-preview'),door);
    assert.equal(one(door,'nc-member').textContent,'木');
    assert.equal(one(door,'nc-spelling').textContent,'水木');
    assert.equal(one(door,'nc-reading').textContent,'すいもく');
    assert.ok(door.getAttribute('aria-label').endsWith(' · 木'));
    first.click();
    assert.deepEqual(calls,[]);
    W.nightBookmark = () => assert.fail('the word already owns the return');
    W.starWordOpen = (wi,route) => { calls.push([wi,route.letter]); star.wv={wi}; return true; };
    for (const key of ['Enter',' ']) assert.ok(chart.key({key, composedPath:()=>[door,one(ui,'nc-caption'),one(ui,'nc-chart'),ui]}));
    const point = {pointerType:'touch', pointerId:1, clientX:88, clientY:157};
    const tap = () => door.fire('click',{...point,detail:1});
    for (const kind of ['pointercancel','pointerleave','lostpointercapture','drag','other']) {
      door.fire('pointerdown',point);
      if (kind==='drag') door.fire('pointermove',{...point,clientX:150});
      else if (kind==='other') door.fire('pointerdown',{...point,isPrimary:false,pointerId:2});
      else door.fire(kind,point);
      door.fire('pointerup',point);
      tap();
      assert.deepEqual(calls,[],kind);
    }
    door.fire('pointerdown',point);
    chart.takeRose(pin,{},90,330,6).finish(false);
    pin.fire('pointermove',{pointerType:'mouse',buttons:0}); sync();
    assert.equal(one(ui,'nc-preview'),door);
    door.fire('pointerup',point); tap();
    assert.deepEqual(calls,[]);
    door.fire('pointerdown',point);
    door.fire('pointerup',point);
    door.fire('click',{...point,detail:1,pointerId:11});
    assert.deepEqual(calls,[]);
    // A native release may produce no click. The next real tap still works.
    door.fire('pointerdown',point); door.fire('pointerup',point);
    let stopped=false;
    door.fire('pointerdown',{...point,stopPropagation:()=>{stopped=true;}});
    assert.ok(stopped);
    door.fire('pointerup',point);
    door.fire('lostpointercapture',point);
    tap(); tap();
    assert.deepEqual(calls,[[0,4]]);
    assert.equal(one(ui,'nc-sheet').open,false);
    assert.equal(one(ui,'nc-tally').textContent,'0/8');
    assert.equal(chart.bearing.ci,3);
    chart.destroy();
    door.click();
    assert.equal(calls.length,1);
  }
});

test('a stale chart word cannot cross a reading, membership, origin, visibility or shelf change', () => {
  for (const block of [
    s=>{s.W.rdS[0]='みずき';}, s=>{s.W.D.words[0][0]='水曜日';}, s=>{s.star.hid.add(0);},
    s=>{s.W.starForm=()=> '別';}, s=>{s.W.D.kanji[3][0]='氷';}, s=>{s.star.words[4]=[];},
    s=>{s.star.con[3]=4;}, s=>{s.star.con1=4;}, s=>{s.S.paused=true;},
    s=>{s.W.studyCode='N2';}, s=>{s.W.studyBand=4;}, s=>{s.api.wall.mode=()=> 'map';},
    s=>{s.W.web.isOpen=()=>true;}, s=>{one(s.ui,'nc-map').click();},
    s=>{s.star.fzS=0;}, s=>{s.chart.destroy();},
  ]) {
    const s=arrange();
    Object.assign(s.star,{far:true,fzS:1}); s.sync();
    const action=one(s.ui,'nc-preview');
    block(s); action.click();
    assert.deepEqual(s.calls,[],String(block));
    s.chart.destroy();
  }
});
