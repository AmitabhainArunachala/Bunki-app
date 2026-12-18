// A small event harness for the real controller and the full shipped map.
// A browser, separately, judges layout, rendered pixels and input timing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';
import { createLearningLevel } from '../modules/learning-level.mjs';
import { projectWall } from '../sky/level-wall.mjs';
const raw=file=>readFileSync(new URL('../sky/star7/'+file,import.meta.url),'utf8');
const code=raw('wall.js'), catalogue=JSON.parse(raw('wall.json'));
const letters=Array.from(catalogue.wall.chars);
const tick=()=>new Promise(resolve=>setImmediate(resolve));

async function run({lang='en',delay=false,front=[],width=390,height=844,allow=()=>true,control,ink,art,reduced=true,clear,fail=0}={}) {
  let pending,paint,clock=1000,css='';
  const open=[], fills=[], states=[];
  const context={
    setTransform(){},clearRect(){},drawImage(){art?.push(['image']);},strokeRect(){},
    fillText(text,x,y){ink?.push(text);art?.push(['ink',text,x,y,this.fillStyle]);},
    fillRect(...a){fills.push(a);art?.push(['fill',...a,this.fillStyle,this.globalAlpha]);},measureText(s){return {width:s.length*18};},
    createLinearGradient(...axis){return {axis,stops:[],addColorStop(...a){this.stops.push(a);}};},
    createRadialGradient(...a){art?.push(['light',...a]);return {addColorStop(){}};},
    save(){states.push({...this});},restore(){assert.ok(states.length);Object.assign(this,states.pop());},
    beginPath(){},closePath(){},fill(){},stroke(){},
    rect(...a){art?.push(['rect',...a]);},clip(rule){art?.push(['clip',rule]);},
    moveTo(...p){art?.push(['move',...p]);},lineTo(...p){art?.push(['line',...p]);},
    arc(...a){art?.push(['arc',...a,this.strokeStyle]);},ellipse(...a){art?.push(['ellipse',...a]);},
  };
  class Elem {
    constructor(tag){
      this.tag=tag;this.dataset={};this.children=[];this.listeners={};this.attrs={};
      this.flags=new Set();this.classList={
        contains:k=>this.flags.has(k),add:k=>this.flags.add(k),remove:k=>this.flags.delete(k),
        toggle:(k,yes)=>yes?this.flags.add(k):this.flags.delete(k),
      };this.style={};
    }
    getContext(){return context;}
    append(...nodes){this.children.push(...nodes);}
    insertBefore(n){this.append(n);}
    replaceChildren(...vs){this.children=[...vs];}
    set textContent(s){this.text=s;this.children=[];}
    get textContent(){return [this.text,...this.children.map(n=>n.textContent)].join('');}
    setAttribute(k,v){this.attrs[k]=v;}
    getAttribute(k){return this.attrs[k];}
    querySelector(selector){return selector==='.tools'?tools:null;}
    querySelectorAll(tag){return this.children.filter(n=>n.tag===tag);}
    addEventListener(type,f){(this.listeners[type]??=[]).push(f);}
    removeEventListener(type,f){this.listeners[type]=this.listeners[type]?.filter(fn=>fn!==f);}
    dispatch(type,over={}){
      const e={type,target:this,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...over};
      for(const listener of this.listeners[type]||[])listener(e);
      return e;
    }
    getBoundingClientRect(){return this.className==='wall7-line'?{top:56,bottom:138,left:10}:{width,height,left:0,top:0};}
    getRootNode(){return {host:root};}
    contains(n){return n===this||this.children.some(c=>c.contains(n));}
    closest(q){return q.split(/, */).includes(this.tag)?this:null;}
    select(){this.selected=true;}
    focus(){document.activeElement=root;root.inner=this;}
  }
  const root=new Elem('div'),wrap=new Elem('div'),tools=new Elem('nav');
  wrap.append(tools);wrap.classList.add('hand-seals');
  const window=new Elem('window'),document={createElement:t=>new Elem(t),body:new Elem('body'),documentElement:new Elem('html')};
  window.BunkiSky={css:s=>css+=s};window.devicePixelRatio=2;
  const env={window,document,fetch:()=>new Promise(r=>{
    pending=()=>r({ok:fail--<=0,status:503,json:()=>structuredClone(catalogue)});
    if(!delay)pending();
  }),performance:{now:()=>clock},setTimeout(){},cancelAnimationFrame(){paint=null;},
    requestAnimationFrame:f=>{paint=f;return 1;},getComputedStyle:()=>({getPropertyValue:()=>''})};
  runInNewContext(code,env);
  const api={S:{foot:56,reduced},wrap,W:{frontList:front.map((_,i)=>i),D:{words:front.map(v=>[v])}}};
  const study=control ? {control,projectWall} : undefined;
  window.BunkiSkyWall(api,{wallUrl:'wall.json',lang,canOpen:allow,onOpen:t=>open.push(t.char),study,clear});
  const wall=api.wall;
  control?.subscribe(state=>wall.setLearningLevel(state));
  const by=k=>wrap.children.find(x=>x.className==='wall7-'+k);
  const cv=wrap.querySelectorAll('canvas')[0],form=by('find'),input=form?.children[0];
  function key(k,target=cv,over={}){return window.dispatch('keydown',{key:k,target,composedPath:()=>[target],...over});}
  function seek(g){input.value=g;input.dispatch('input');return form.dispatch('submit');}
  function frame(ms=220){const f=paint;paint=null;clock+=ms;f?.(clock);assert.equal(states.length,0);}
  wall.show('wall');await tick();
  function resize(w,h,foot=api.S.foot){width=w;height=h;api.S.foot=foot;window.dispatch('resize');}
  return {root,by,wrap,api,cv,wall,key,seek,frame,open,form,input,tools,css,fills,pending,resize,queued:()=>!!paint};
}

test('all 5,477 positions can be addressed on each map, including edge tiles',async()=>{
  const {wall,form,seek,cv,by,root,key}=await run();
  assert.equal(letters.length,5477);assert.equal(new Set(letters).size,letters.length);
  assert.equal(cv.tabIndex,0);assert.match(cv.getAttribute('aria-label'),/arrows/i);
  assert.equal(by('report').getAttribute('role'),'status');
  for(const layout of ['wall','colour']){
    wall.show(layout);
    for(const [i,c] of letters.entries()){
      if (wall.picked() >= 0) key("Escape");
      assert.ok(seek(c).defaultPrevented);
      assert.equal(wall.picked(),i);
      const p=wall.at(c);
      assert.ok(p.px>=44&&p.x-p.px/2>=56&&p.x+p.px/2<=390-66&&p.y-p.px/2>138&&p.y+p.px/2<844-56);
      assert.equal(by('line').children[0].textContent,c);
      assert.ok(by('report').textContent.startsWith(c));
      assert.equal(root.inner,cv);
      assert.ok(form.hidden);
    }
  }
});
test('composition, invalid queries, unrelated keys, paused screens and unavailable pages', async()=>{
  const {api,wall,key,form,seek,input,open,cv,tools,root}=await run({lang:'ja',allow:t=>t.char!=='文'});
  assert.match(cv.getAttribute('aria-label'),/矢印/u);
  const initial=wall.view();
  for(const text of ['','文文','あ','abc','文。']){
    seek(text);assert.ok(form.children.at(-1).textContent);
    assert.equal(wall.picked(),-1);assert.deepEqual(wall.view(),initial);
  }
  input.dispatch('compositionstart');seek('文');assert.equal(wall.picked(),-1);
  assert.ok(!key('Enter',input,{isComposing:true}).defaultPrevented);
  input.dispatch('compositionend');
  assert.ok(!key('0',input).defaultPrevented);assert.equal(input.value,'文');
  seek(' 文 ');key('Enter');assert.deepEqual(open,[]);
  assert.equal(root.inner,cv);const start=wall.picked();
  for(const detail of [{ctrlKey:true},{altKey:true},{metaKey:true},{keyCode:229},{isComposing:true}]){
    assert.ok(!key('ArrowUp',cv,detail).defaultPrevented);
  }
  assert.ok(!key('ArrowLeft',tools.children[0]).defaultPrevented);
  assert.ok(!key('Enter',tools.children[0]).defaultPrevented);
  assert.ok(!key('ArrowUp',root).defaultPrevented);
  assert.equal(wall.picked(),start);
  api.setPaused(true);key('Escape');key('0');key('ArrowUp');seek('目');
  assert.equal(wall.picked(),start);api.setPaused(false);
  key('Escape');assert.equal(wall.picked(),-1);assert.equal(wall.mode(),'wall');
  key('Escape');assert.equal(wall.mode(),'');assert.ok(cv.hidden&&form.hidden);
  assert.ok(!key('ArrowLeft').defaultPrevented);
});
test('physical arrows do not wrap or step within a multi-cell glyph',async()=>{
  const {wall,key,seek,open,cv,frame,fills,by}=await run({front:['学校','国語']});
  assert.equal(by('picks').children[1].children.map(x=>x.textContent).join(''),'学校国語');
  const {A,B}=catalogue.wall;
  seek(letters[A.cols-1]);key('ArrowRight');assert.equal(wall.picked(),A.cols-1);
  key('ArrowLeft');assert.equal(wall.picked(),A.cols-2);
  key('ArrowDown');assert.equal(wall.picked(),2*A.cols-2);
  key('ArrowUp');assert.equal(wall.picked(),A.cols-2);
  const position=wall.view();
  frame();assert.ok(cv.flags.has('wall7-reading'));
  assert.equal(fills.filter(([x,y,w,h])=>x!==0&&h===844&&w>70).length,0);
  wall.show('colour');
  const grid=Array.from({length:B.rows},()=>Array(B.cols).fill(-1));
  for(let i=0;i<B.x.length;i++)for(let y=B.y[i];y<B.y[i]+B.s[i];y++)
    for(let x=B.x[i];x<B.x[i]+B.s[i];x++)grid[y][x]=i;
  let checked=0;
  for(let i=0;i<letters.length;i+=3){
    if(B.s[i]<2)continue;
    seek(letters[i]);key('ArrowRight');
    const right=grid[B.y[i]+Math.floor(B.s[i]/2)].slice(B.x[i]+B.s[i]).find(n=>n>=0);
    assert.equal(wall.picked(),right??i);checked++;
  }
  assert.ok(checked>40);
  seek('旅');key('Enter',cv,{repeat:true});assert.deepEqual(open,[]);
  key('Enter');assert.deepEqual(open,['旅']);
  key('0');frame();assert.equal(wall.picked(),-1);assert.deepEqual(wall.view(),wall.fit());
  assert.ok(!cv.flags.has('wall7-reading'));
  wall.show('wall');assert.deepEqual(wall.view(),position);
});
test('a late asset cannot reopen or override a later selection, suspension or departure',async()=>{
  for (const action of ['close','colour','pause','depart']){
    const {wall,api,pending}=await run({delay:true});
    if(action==='pause'){api.setPaused(true);api.setPaused(false);}
    if(action==='depart')api.S.dead=true;
    if(action==='close')wall.show('');
    if(action==='colour')wall.show('colour');
    pending();await tick();
    assert.equal(wall.mode(),action==='colour'?'colour':'');
  }
});
test('both hot left rail and fixed right index leave room for all starters on a narrow phone',async()=>{
  const {wall,by,seek,frame}=await run({width:320,height:688,front:['会場','平和','雲空山川']});
  function starters(){
    frame();const picks=by('picks');assert.equal(picks.hidden,false);
    const n=picks.children[1].children.length;
    assert.ok(n>=3&&n*44+(n-1)*2.4<=320-56-66);
  }
  starters();
  const first=wall.at(letters[0]),right=wall.at(letters[catalogue.wall.A.cols-1]);
  assert.ok(first.x-first.px/2>56 && right.x+right.px/2<320-66);
  wall.show('colour');starters();
  const tile=by('picks').children[1].children[0];
  tile.dispatch('click');
  assert.equal(letters[wall.picked()],tile.textContent);
  assert.equal(by('picks').hidden,true);
  seek('語');assert.ok(wall.at('語').x>56);
});
test('selecting by touch never moves the map under the finger, even on small tiles',async()=>{
  const {wall,cv,key,frame,open}=await run();
  for (const mode of ['wall','colour']) {
    wall.show(mode); frame();
    const where=wall.at('文'),v=wall.view();
    const event={button:0,pointerId:1,pointerType:'touch',clientX:where.x,clientY:where.y};
    cv.dispatch('pointerdown',event);cv.dispatch('pointerup',event);frame();
    assert.equal(letters[wall.picked()],'文');
    assert.deepEqual(wall.view(),v);
    assert.deepEqual(open,[]);
    key('Escape');frame();
    assert.equal(wall.picked(),-1);assert.deepEqual(wall.view(),v);
  }
});

// Independent expected membership from the actual Kanken names on each glyph.
const bands = {
  N5: ['10級', '9級'], N4: ['8級', '7級'], N3: ['6級', '5級'],
  N2: ['4級', '3級'], N1: ['準2級', '2級'],
};
const bandSize = { N5: 240, N4: 402, N3: 384, N2: 597, N1: 513 };
const gradeAt = i => catalogue.wall.levels[catalogue.wall.tiers[i] - 1];
const atBand = code => letters.filter((_, i) => bands[code].includes(gradeAt(i)));

test('the two projected maps preserve the full map and key grades by name', () => {
  const whole = { ...catalogue.wall, list: letters };
  const reversed = { ...whole, levels: whole.levels.slice().reverse(),
    tiers: whole.tiers.map(t => whole.levels.length + 1 - t) };
  assert.equal(projectWall(whole, ''), whole);
  const included = new Set();
  for (const code of Object.keys(bands)) {
    const map = projectWall(reversed, code);
    const { B } = map;
    assert.equal(map.n, bandSize[code]);
    assert.deepEqual(map.list, atBand(code));
    assert.equal(map.at.size, map.n);
    const cells = new Set();
    for (const [i, ch] of map.list.entries()) {
      assert.ok(!included.has(ch));
      included.add(ch);
      assert.equal(map.at.get(ch), i);
      assert.equal(B.s[i], map.levels[map.tiers[i] - 1] === bands[code][0] ? 3 : 2);
      for (let y = B.y[i]; y < B.y[i] + B.s[i]; y++) {
        for (let x = B.x[i]; x < B.x[i] + B.s[i]; x++) {
          assert.ok(x >= 0 && x < B.cols && y >= 0 && y < B.rows);
          const addr = y * B.cols + x;
          assert.ok(!cells.has(addr));
          cells.add(addr);
          assert.equal(B.cell[addr], i);
        }
      }
    }
    assert.equal(B.cell.filter(n => n >= 0).length, cells.size);
  }
  assert.equal(included.size, 2136);
  assert.equal(whole.list.join(''), whole.chars);
  assert.equal(whole.n, 5477);
});

test('each stop changes actual glyphs, button choices, touch targets and keyboard entries on both maps', async () => {
  const control = createLearningLevel(), ink = [];
  const { wall, frame, cv, by, key, open } = await run({ control, ink, width: 320, height: 688 });
  for (const code of Object.keys(bands)) {
    control.choose(code);
    const wanted = atBand(code), index = new Map(wanted.map((ch, i) => [ch, i]));
    for (const m of ['wall', 'colour']) {
      ink.length = 0;
      wall.show(m);
      frame();
      assert.equal(wall.n(), bandSize[code]);
      assert.equal(ink.length, wanted.length);
      assert.deepEqual(new Set(ink), new Set(wanted));
      assert.equal(by('legend').textContent, code + ' · ' + wanted.length + ' kanji');
      assert.equal(by('picks').hidden, false);
      const buttons = by('picks').children[1].children;
      assert.ok(buttons.length && buttons.every(b => index.has(b.textContent)));
      for (const ch of letters) {
        const p = wall.at(ch);
        if (!index.has(ch)) { assert.equal(p, null); continue; }
        assert.equal(p.i, index.get(ch));
        assert.ok(p.x - p.px / 2 > 56 && p.x + p.px / 2 < 320 - 66);
        const at = { button: 0, pointerId: 8, pointerType: 'touch', clientX: p.x, clientY: p.y };
        cv.dispatch('pointerdown', at); cv.dispatch('pointerup', at);
        assert.equal(wall.picked(), p.i);
        assert.equal(by('line').children[0].textContent, ch);
      }
      key('0'); frame();
      key('ArrowRight'); key('ArrowDown');
      assert.ok(index.has(by('line').children[0].textContent));
      key('Enter');
      assert.equal(open.at(-1), wanted[wall.picked()]);
      key('0'); frame();
    }
  }
  control.choose('all');
  frame();
  assert.equal(wall.n(), 5477);
  assert.equal(wall.at(letters.at(-1)).i, 5476);
});

test('cancel restores both views, the selected character and its page, with no stale input', async () => {
  const control = createLearningLevel();
  control.choose('N2');
  const { wall, by, key, open, seek, frame, cv, form } = await run({ control });
  const ch = atBand('N2')[17];
  const oldTile = by('picks').children[1].children[0];
  seek(ch);
  const plain = wall.view();
  wall.show('colour');
  seek(ch); frame();
  const colour = wall.view();
  const oldOpen = by('line').children.at(-1);
  const pos = wall.at(ch);
  const at = { button: 0, pointerId: 21, pointerType: 'touch', clientX: pos.x, clientY: pos.y };
  cv.dispatch('pointerdown', at);
  control.preview('N1'); frame();
  assert.equal(wall.n(), bandSize.N1);
  assert.equal(wall.at(ch), null);
  assert.equal(form.hidden, false);
  cv.dispatch('pointerup', at);
  oldOpen.dispatch('click');
  assert.deepEqual(open, []);
  assert.equal(wall.picked(), -1);
  control.preview('N5'); frame();
  assert.equal(wall.n(), bandSize.N5);
  control.cancel(); frame();
  assert.equal(wall.n(), bandSize.N2);
  assert.deepEqual(wall.view(), colour);
  assert.equal(wall.picked(), 17);
  assert.equal(by('line').children[0].textContent, ch);
  key('Enter');
  assert.deepEqual(open, [ch]);
  wall.show('wall'); frame();
  assert.deepEqual(wall.view(), plain);
  control.preview('N4'); frame();
  control.choose('N4'); frame();
  oldTile.dispatch('click');
  assert.equal(wall.picked(), -1);
  assert.deepEqual(wall.view(), wall.fit());
  wall.show('colour'); frame();
  assert.deepEqual(wall.view(), wall.fit());
  assert.equal(wall.n(), bandSize.N4);
});

test('intentional lookup reaches a character outside the level without replacing the current map', async () => {
  const control = createLearningLevel();
  control.choose('N3');
  const { wall, by, form, key, seek, open, frame } = await run({ control });
  const other = letters.find((_, i) => gradeAt(i) === '1級');
  const start = wall.view();
  seek(other); frame();
  assert.equal(wall.at(other), null);
  assert.equal(wall.picked(), -1);
  assert.equal(form.hidden, true);
  assert.equal(by('line').children[0].textContent, other);
  assert.match(by('report').textContent, /1級 · outside N3/u);
  assert.equal(wall.n(), bandSize.N3);
  key('Enter'); key('Escape'); frame();
  assert.deepEqual(open, [other]);
  assert.equal(form.hidden, false);
  assert.deepEqual(wall.view(), start);
  assert.equal(control.value, 'N3');
});

test('late load uses the current preview, Auto follows evidence, and pause cannot leave stale rendered tiles', async () => {
  const control = createLearningLevel(), ink = [];
  control.suggest({ level: 'N5' });
  const { api, wall, frame, pending } = await run({ control, delay: true, ink });
  control.preview('N1');
  pending(); await tick();
  assert.equal(wall.n(), bandSize.N1);
  assert.deepEqual(new Set(ink), new Set(atBand('N1')));
  control.cancel(); frame();
  assert.equal(wall.n(), bandSize.N5);
  api.setPaused(true);
  ink.length = 0;
  control.suggest({ level: 'N4' }); frame();
  assert.equal(ink.length, 0);
  api.setPaused(false); frame();
  assert.deepEqual(new Set(ink), new Set(atBand('N4')));
  wall.show('');
  control.choose('N2'); frame();
  assert.equal(wall.mode(), '');
  wall.show('colour'); frame();
  assert.equal(wall.n(), bandSize.N2);
});

test('a map transition refuses stale taps and leaves composition and large entry points usable', async () => {
  const control = createLearningLevel();
  const { wall, cv, by, input, frame, form } = await run({ control, lang: 'ja' });
  input.value = 'かん';
  input.dispatch('compositionstart');
  control.preview('N5');
  const target = wall.at('一');
  assert.ok(target.px >= 18);
  const tap = () => {
    const point = { button: 0, pointerId: 4, pointerType: 'touch', clientX: target.x, clientY: target.y };
    cv.dispatch('pointerdown', point); cv.dispatch('pointerup', point);
  };
  tap(); // the old frame is still on screen
  assert.equal(wall.picked(), -1);
  frame();
  control.cancel(); frame();
  assert.equal(input.value, 'かん');
  input.value = '一';
  form.dispatch('submit');
  assert.equal(wall.picked(), -1);
  input.dispatch('compositionend');
  control.choose('N5'); frame();
  assert.match(by('legend').textContent, /N5.*240字/u);
  tap(); frame();
  assert.equal(by('line').children[0].textContent, '一');
  for (const code of ['N2', 'N3', 'N1', 'N4', 'N5']) {
    control.choose(code);
    for (const mode of ['wall', 'colour']) {
      wall.show(mode); frame();
      assert.equal(by('picks').hidden, false);
      const tile = by('picks').children[1].children[0];
      tile.dispatch('click'); frame();
      assert.equal(by('line').children[0].textContent, tile.textContent);
      assert.ok(wall.at(tile.textContent).px >= 44);
    }
  }
});

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} should equal ${b}`);
const traces = (art, kind) => art.filter(row => row[0] === kind);
// The requested removal of the dial applies at every scale. Check the
// corresponding straight cut, grade share and parallax from canvas commands.
function straightPlate(art) {
  assert.equal(traces(art, 'arc').length, 0);
  assert.equal(traces(art, 'ellipse').length, 0);
}
const gradeCuts = (art, h = 2) => traces(art, 'fill').filter(row => row[4] === h && typeof row[5] === 'string');

test('the edge measures the active collection and recedes between the glass and its light on both maps', async () => {
  const art = [], control = createLearningLevel();
  const { wall, cv, frame, key } = await run({ control, art });
  for (const code of ['', 'N5', 'N2']) {
    if (code) {
      wall.show('wall'); art.length = 0; control.choose(code); frame();
    }
    const expected = new Map();
    for (const [i, ch] of letters.entries()) {
      if (code && !bands[code].includes(gradeAt(i))) continue;
      const n = catalogue.wall.tiers[i];
      if (!expected.has(n)) expected.set(n, { ch, count: 0 });
      expected.get(n).count++;
    }
    for (const m of ['wall', 'colour']) {
      if (m === 'colour') { art.length = 0; wall.show(m); }
      straightPlate(art);
      const cuts = gradeCuts(art), lights = traces(art, 'light');
      assert.equal(lights.length, 1);
      assert.equal(cuts.length, expected.size);
      const ink = traces(art, 'ink');
      assert.equal(ink.length, wall.n());
      const width = cuts.reduce((sum, row) => sum + row[3], 0);
      const { x, k } = wall.fit();
      const glassWidth = 2 * (x * k - 8);
      assert.ok(width > 0 && width < glassWidth);
      let pos = 0, next = cuts[0][1];
      for (const [, { ch, count }] of [...expected].sort(([a], [b]) => a - b)) {
        const [, left, top, length, , tint, alpha] = cuts[pos++];
        near(left, next); near(top, cuts[0][2]);
        near(length / width, count / wall.n());
        assert.ok(alpha > 0 && alpha < 1);
        next += length;
        const glyph = ink.find(([, text]) => text === ch);
        near(glyph[2], wall.at(ch).x);
        if (m === 'colour') assert.equal(tint, glyph[4]);
      }
      const sample = ink[0][1], glass = wall.at(sample).x;
      art.length = 0;
      cv.dispatch('wheel', { deltaMode: 0, deltaX: -16, deltaY: 0, clientX: 173, clientY: 420 });
      frame();
      const moved = wall.at(sample).x - glass;
      straightPlate(art);
      const edge = gradeCuts(art)[0][1] - cuts[0][1];
      const rear = traces(art, 'light')[0][1] - lights[0][1];
      near(moved, 16); near(edge, moved * width / glassWidth);
      assert.ok(0 < rear && rear < edge && edge < moved);
      key('0'); frame();
    }
  }
});

test('all levels fit one quiet edge below the type, clear of the controls in portrait, landscape and on desktop', async () => {
  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1440, 900]]) {
    const control = createLearningLevel(), art = [];
    const { wall, frame, by, queued } = await run({ art, control, width, height });
    for (const code of ['', ...Object.keys(bands)]) {
      if (code) {
        wall.show('wall'); art.length = 0; control.choose(code); frame();
      }
      for (const mode of ['wall', 'colour']) {
        if (mode === 'colour') { art.length = 0; wall.show(mode); }
        straightPlate(art);
        const sheet = traces(art, 'fill').filter(row => row[5]?.axis?.[3] === height);
        assert.equal(sheet.length, 1);
        const [, x, y, w, h] = sheet[0];
        const edge = gradeCuts(art);
        assert.equal(edge.length, code ? bands[code].length : catalogue.wall.levels.length);
        // A solid bevel and one thin grade line. Any ruler marks or
        // repeated borders on the overview would flood the small map.
        assert.ok(traces(art, 'line').length <= 7);
        assert.ok(x >= 60 - 1e-7 && x + w <= width - 76 + 1e-7);
        for (const [, l, t, span, thickness] of edge) {
          assert.ok(l >= x && span > 0 && l + span <= x + w + 1e-7);
          assert.ok(t > y + h && t + thickness <= y + h + 10);
          assert.ok(t + thickness < height - 56);
          if (!by('picks').hidden) assert.ok(t + thickness < parseInt(by('picks').style.top, 10));
        }
        assert.equal(traces(art, 'ink').length, code ? bandSize[code] : letters.length);
        assert.equal(queued(), false);
      }
    }
  }
});

test('the same ink remains under a pinch from the full plate to the engraved type and its side lighting', async () => {
  for (const m of ['wall', 'colour']) {
    const art = [], control = createLearningLevel();
    control.choose('N5');
    const { wall, cv, frame, key, open } = await run({ control, art });
    wall.show(m);
    const wanted = atBand('N5');
    const dist = ch => Math.hypot(wall.at(ch).x - 190, wall.at(ch).y - 399);
    const ch = wanted.sort((a, b) => dist(a) - dist(b))[0];
    const { x, y } = wall.at(ch), address = wall.under(x, y);
    const anchor = { clientX: x, clientY: y };
    const pinchTo = px => {
      art.length = 0;
      cv.dispatch('wheel', { ...anchor, deltaMode: 0, deltaX: 0, ctrlKey: true, deltaY: -100 * Math.log(px / wall.at(ch).px) });
      frame();
      near(wall.at(ch).x, x); near(wall.at(ch).y, y); near(wall.at(ch).px, px);
      wall.under(x, y).forEach((q, i) => near(q, address[i]));
      assert.ok(art.every(row => row.every(a => typeof a !== 'number' || Number.isFinite(a))));
      assert.ok(traces(art, 'line').length < 2400);
    };
    pinchTo(44);
    assert.ok(traces(art, 'line').length > 160);
    assert.equal(traces(art, 'ink').filter(([, t]) => t === ch).length, 1);
    const touch = { ...anchor, button: 0, pointerId: 17, pointerType: 'touch' };
    cv.dispatch('pointerdown', touch); cv.dispatch('pointerup', touch);
    assert.equal(wall.at(ch).i, wall.picked());
    pinchTo(208);
    straightPlate(art);
    const lamps = traces(art, 'fill').filter(row => row[5]?.axis);
    const sides = lamps.filter(row => row[5].axis[0] !== row[5].axis[2]);
    // The two neutral, vertical control scrims are separate from the side light.
    assert.equal(lamps.filter(row => row[5].axis[0] === row[5].axis[2] && row[3] === 390 && row[4] < 100).length, 2);
    assert.equal(sides.length, 2);
    const glyph = traces(art, 'ink').find(([, t]) => t === ch);
    for (const [i, side] of sides.entries()) {
      const [, left, top, width, height, lamp, alpha] = side;
      near(i ? left + width : left, x + (i ? 1 : -1) * .46 * 208);
      near(top + height / 2, y); near(height, .62 * 208);
      assert.ok(width > 0 && width < .10 * 208);
      assert.ok(i ? left > x + .35 * 208 : left + width < x - .35 * 208);
      assert.ok(alpha > 0 && alpha < .5);
      if (m === 'colour') assert.equal(lamp.stops[0][1], glyph[4]);
      assert.ok(art.indexOf(side) < art.indexOf(glyph));
    }
    key('Enter'); assert.deepEqual(open, [ch]);
    key('Escape'); frame();
    assert.equal(wall.picked(), -1); near(wall.at(ch).px, 208);
    key('0'); frame(); assert.deepEqual(wall.view(), wall.fit());
  }
});

test('entrance lights the lower edge once, clips out the dictionary, reuses its painting and stops', async () => {
  const art = [], ink = [];
  const { wall, frame, queued } = await run({ art, ink, reduced: false });
  const position = wall.at('雨'), view = wall.view();
  const cuts = gradeCuts(art);
  const start = cuts[0][1], end = cuts.at(-1)[1] + cuts.at(-1)[3];
  let last = -Infinity;
  assert.equal(queued(), true);
  assert.equal(ink.length, letters.length);
  art.length = 0; ink.length = 0;
  frame(18);
  assert.equal(art.length, 0);
  for (const ms of [30, 172, 200]) {
    art.length = 0;
    frame(ms);
    assert.deepEqual(wall.at('雨'), position); assert.deepEqual(wall.view(), view);
    assert.equal(traces(art, 'image').length, 1);
    assert.deepEqual(traces(art, 'clip'), [['clip', 'evenodd']]);
    const [, l, t, w, h] = traces(art, 'rect')[1];
    const a = wall.at(letters[0]), b = wall.at(letters.at(-1));
    assert.ok(l < a.x - a.px / 2 && t < a.y - a.px / 2 && t + h > b.y + b.px / 2);
    assert.ok(l + w > wall.at(letters[catalogue.wall.A.cols - 1]).x + a.px / 2);
    straightPlate(art);
    const shines = traces(art, 'fill');
    assert.equal(shines.length, 1);
    const [, x, y, width, height, lamp, alpha] = shines[0];
    assert.ok(x >= start - 1e-7 && x + width <= end + 1e-7 && width > 0);
    assert.ok(y > t + h); near(y + height / 2, cuts[0][2] + 1);
    assert.ok(alpha > 0 && alpha < 1);
    const [from, u, to, v] = lamp.axis;
    assert.ok(from > last && to > from); near(u, v); last = from;
    assert.equal(lamp.stops.length, 3);
    assert.equal(lamp.stops[0][1], lamp.stops[2][1]);
    assert.notEqual(lamp.stops[0][1], lamp.stops[1][1]);
    assert.equal(ink.length, 0);
  }
  art.length = 0; frame(101);
  assert.equal(queued(), false); straightPlate(art);
  assert.equal(traces(art, 'fill').length, 0);
  assert.equal(traces(art, 'image').length, 1);
  wall.show(''); wall.show('wall'); frame();
  assert.equal(queued(), false); assert.equal(ink.length, 0);
});

test('motion preference, level changes, pause and first contact halt the light without shifting a target', async () => {
  for (const stop of ['reduced', 'preference', 'level', 'pause', 'touch']) {
    const art = [], control = createLearningLevel();
    const { wall, api, frame, queued, cv } = await run({ control, art, reduced: stop === 'reduced' });
    assert.equal(queued(), stop !== 'reduced');
    const start = wall.view(), { x, y, i } = wall.at('石');
    const finger = { button: 0, pointerId: 7, pointerType: 'touch', clientX: x, clientY: y };
    if (stop === 'preference') api.S.reduced = true;
    if (stop === 'level') control.preview('N4');
    if (stop === 'pause') { api.setPaused(true); assert.equal(queued(), false); api.setPaused(false); }
    if (stop === 'touch') cv.dispatch('pointerdown', finger);
    art.length = 0; frame(66);
    assert.equal(queued(), false);
    assert.equal(traces(art, 'clip').length, 0);
    if (stop === 'level') assert.equal(wall.n(), bandSize.N4);
    else assert.deepEqual(wall.view(), start);
    if (stop === 'touch') {
      cv.dispatch('pointerup', finger); frame();
      assert.equal(wall.picked(), i); assert.deepEqual(wall.view(), start);
    }
  }
});

test('selection indexes its exact row, column and grade on the edge without painting over the glass', async () => {
  for (const m of ['wall', 'colour']) {
    const art = [], control = createLearningLevel();
    control.choose('N2');
    const { cv, wall, key, frame } = await run({ art, control, width: 320, height: 688 });
    if (m === 'colour') { art.length = 0; wall.show(m); }
    const cuts = gradeCuts(art);
    for (const [slot, grade] of bands.N2.entries()) {
      const ch = letters.find((_, i) => gradeAt(i) === grade);
      const at = wall.at(ch);
      art.length = 0;
      const tap = { pointerId: 1, pointerType: 'touch', button: 0, clientX: at.x, clientY: at.y };
      cv.dispatch('pointerdown', tap); cv.dispatch('pointerup', tap); frame();
      assert.deepEqual(wall.at(ch), at);
      assert.deepEqual(traces(art, 'clip'), [['clip', 'evenodd']]);
      straightPlate(art);
      const active = gradeCuts(art, 3);
      assert.equal(active.length, 1);
      const cut = active[0], origin = cuts[slot];
      near(cut[1], origin[1]); near(cut[2] + 1.5, origin[2] + 1); near(cut[3], origin[3]);
      assert.ok(cut[6] > origin[6]);
      if (m === 'colour') assert.equal(cut[5], origin[5]);
      const starts = traces(art, 'move'), ends = traces(art, 'line');
      assert.equal(starts.length, 4); assert.equal(ends.length, 4);
      const [, l, t, w, h] = traces(art, 'rect')[1];
      for (const k of [0, 2]) {
        near((starts[k][1] + ends[k][1]) / 2, at.x);
        near((starts[k + 1][2] + ends[k + 1][2]) / 2, at.y);
        near(starts[k][2], ends[k][2]); near(starts[k + 1][1], ends[k + 1][1]);
        assert.ok(k ? ends[k][2] > t + h : ends[k][2] < t);
        assert.ok(k ? ends[k + 1][1] > l + w : ends[k + 1][1] < l);
      }
      key('Escape'); frame();
      assert.equal(wall.picked(), -1);
    }
  }
});

test('two physical pointers preserve the midpoint and cannot carry a touch across Back, pause or a new plate', async () => {
  const { cv, wall, api, frame, key, queued, open } = await run({ reduced: false });
  const point = (pointerId, clientX, clientY) => ({ pointerId, clientX, clientY, pointerType: 'touch', button: 0 });
  const first = wall.under(180, 410), base = wall.view();
  cv.dispatch('pointerdown', point(1, 160, 410));
  cv.dispatch('pointerdown', point(2, 200, 410));
  cv.dispatch('pointermove', point(1, 134, 399));
  cv.dispatch('pointermove', point(2, 254, 399));
  frame();
  wall.under(194, 399).forEach((q, i) => near(q, first[i]));
  near(wall.view().k, 3 * base.k);
  cv.dispatch('pointerup', point(1, 134, 399));
  cv.dispatch('pointerup', point(2, 254, 399));
  assert.equal(wall.picked(), -1);
  key('0'); frame();
  for (const next of ['pause', 'colour', 'close']) {
    const p = wall.at('都'), event = point(9, p.x, p.y);
    cv.dispatch('pointerdown', event);
    if (next === 'pause') {
      api.setPaused(true);
      cv.dispatch('wheel', { clientX: p.x, clientY: p.y, deltaMode: 0, deltaX: -16, deltaY: 0 });
      api.setPaused(false); frame();
      assert.deepEqual(wall.at('都'), p);
    } else if (next === 'close') key('Escape');
    else wall.show(next);
    cv.dispatch('pointerup', event);
    assert.equal(wall.picked(), -1); assert.deepEqual(open, []);
    assert.equal(queued(), false);
  }
  assert.equal(wall.mode(), '');
});

test('at rest the wide colour plate and the close reading plane both stop requesting frames', async () => {
  const art = [];
  const { wall, cv, frame, queued } = await run({ art, width: 1366, height: 900 });
  wall.show('colour');
  cv.dispatch('wheel', { clientX: 700, clientY: 402, deltaMode: 0, deltaX: -4, deltaY: 0 });
  frame();
  assert.equal(queued(), false);
  const centre = wall.under(700, 402);
  for (const zoom of [4, 9]) {
    art.length = 0;
    cv.dispatch('wheel', { clientX: 700, clientY: 402, ctrlKey: true, deltaMode: 0, deltaX: 0, deltaY: -100 * Math.log(zoom) });
    frame(24); frame(190);
    wall.under(700, 402).forEach((u, i) => near(u, centre[i]));
    assert.equal(queued(), false);
    assert.equal(traces(art, 'ellipse').length, 0);
    assert.equal(traces(art, 'light').length, 0);
    assert.ok(traces(art, 'ink').length > 0);
  }
});

const touch = (p, id = 41) => ({
  pointerType:'touch', button:0, pointerId:id, clientX:p.x, clientY:p.y,
});
function press(cv, p) {
  const finger=touch(p);
  cv.dispatch('pointerdown',finger);
  cv.dispatch('pointerup',finger);
}
const rowPart = (by, cls) => by('line').children.find(n=>n.className==='wall7-row')
  ?.children.find(n=>n.className==='wall7-'+cls);
function centralGlyph(wall, list, w, h, foot) {
  let best=Infinity, found;
  for (const ch of list) {
    const hit=wall.at(ch);
    const dist=Math.hypot(hit.x-w/2+8, hit.y-(h-foot)/2-22);
    if (dist < best) { best=dist;found=ch; }
  }
  return found;
}

test('one reading window enlarges real neighbours and reaches the same nearby glyph at each scale',async()=>{
  for(const [width,height] of [[320,568],[390,844],[844,390],[1366,900]]) {
    for (const m of ['wall','colour']) {
      const control=createLearningLevel(), art=[];
      control.choose('N2');
      const {wall,cv,frame,by,open,key,root,queued}=await run({control,width,height,art});
      wall.show(m);frame();
      const wanted=atBand('N2'), ch=centralGlyph(wall,wanted,width,height,56);
      const at=wall.at(ch), start=wall.view();
      assert.ok(at.px<44);
      press(cv,at);frame();
      assert.deepEqual(wall.view(),start);
      const left=rowPart(by,'left'),right=rowPart(by,'right'), magnify=rowPart(by,'zoom');
      assert.equal(by('line').children[0].textContent,ch);
      assert.ok(wall.at(left.textContent).x<at.x);
      assert.ok(wall.at(right.textContent).x>at.x);
      assert.ok(wanted.includes(left.textContent)&&wanted.includes(right.textContent));
      assert.equal(magnify.textContent,'Zoom');
      assert.ok(magnify.getAttribute('aria-label').includes(ch));
      magnify.dispatch('click');frame();
      const readable=wall.at(ch);
      assert.ok(root.inner===cv);
      near(readable.px,66);near(readable.x,at.x);near(readable.y,at.y);
      assert.equal(queued(),false);
      assert.deepEqual(open,[]);
      assert.equal(magnify.textContent,'Closer');
      art.length=0;
      magnify.dispatch('click');frame();
      const deep=wall.at(ch);
      assert.ok(deep.px>readable.px);
      assert.ok(deep.y-deep.px/2>=146-1e-6&&deep.y+deep.px/2<=height-56-68+1e-6);
      assert.ok(deep.x-deep.px/2>=60-1e-6&&deep.x+deep.px/2<=width-76+1e-6);
      if(height>600) assert.ok(deep.px>190);
      assert.equal(magnify.textContent,'Fit');
      assert.equal(queued(),false);
      key('Enter');assert.deepEqual(open,[ch]);
      magnify.dispatch('click');frame();
      assert.deepEqual(wall.view(),start);
      assert.equal(wall.picked(),-1);
      press(cv,at);frame();
      const next=rowPart(by,'right');
      next.dispatch('click');frame();
      assert.equal(wall.picked(),wall.at(next.textContent).i);
      assert.ok(wall.at(next.textContent).px>=44);
      key('ArrowLeft');frame();
      assert.equal(wall.picked(),at.i);
      const now=wall.view();
      control.preview('N1');frame();
      left.dispatch('click');right.dispatch('click');magnify.dispatch('click');frame();
      assert.equal(wall.picked(),-1);
      control.cancel();frame();
      assert.deepEqual(wall.view(),now);
      assert.equal(wall.picked(),at.i);
    }
  }
});

test('a second tiny tap, including imprecise fingers, enlarges before opening. A readable tap and exact lookup are direct',async()=>{
  for(const m of ['wall','colour']) {
    const {wall,cv,frame,by,open,seek,key}=await run();
    wall.show(m);
    const ch=centralGlyph(wall,letters,390,844,56);
    for(const dx of [0,6]) {
      const p=wall.at(ch);
      assert.ok(p.px<6);
      press(cv,p);frame();
      press(cv,{x:p.x+dx,y:p.y});frame();
      assert.equal(wall.picked(),p.i);
      assert.equal(wall.at(ch).px,66);
      assert.equal(open.length,0);
      press(cv,wall.at(ch));frame();
      assert.deepEqual(open,[ch]);
      open.length=0;
      key('0');frame();
    }
    const p=wall.at(ch);
    press(cv,p);frame(1000);
    press(cv,{x:p.x+6,y:p.y});frame();
    assert.notEqual(wall.picked(),p.i);
    assert.deepEqual(wall.view(),wall.fit());
    key('0');frame();
    seek('語');frame();
    assert.ok(wall.at('語').px>=44);
    assert.equal(by('line').children[0].textContent,'語');
    key('Enter');assert.deepEqual(open,['語']);
  }
});

test('orientation restores a full plate and keeps an edge glyph readable beyond the foot and the real switch margin',async()=>{
  for(const m of ['wall','colour']) {
    const control=createLearningLevel();control.choose('N3');
    let occlusion=[];
    const {wall,cv,api,frame,open,resize,seek,key,queued}=await run({control,clear:()=>occlusion});
    wall.show(m);frame();
    const ch=atBand('N3').at(-1), p=wall.at(ch), finger=touch(p);
    cv.dispatch('pointerdown',finger);
    resize(844,390,64);
    cv.dispatch('pointerup',finger);frame();
    assert.equal(wall.picked(),-1);
    assert.deepEqual(wall.view(),wall.fit());
    assert.deepEqual(open,[]);
    assert.equal(queued(),false);
    press(cv,wall.at(ch));frame();
    key('+');frame();
    assert.equal(wall.at(ch).px,66);
    key('=');frame();
    for (const [w,h,foot] of [[390,844,76],[390,844,125],[320,568,56],[844,390,62]]) {
      occlusion=[[w-260,h-foot-116,180,46]];
      resize(w,h,foot);frame();
      const at=wall.at(ch);
      assert.equal(wall.picked(),at.i);
      assert.ok(at.px>=44);
      assert.ok(at.x-at.px/2>=60-1e-6&&at.x+at.px/2<=w-76+1e-6);
      assert.ok(at.y-at.px/2>=146-1e-6&&at.y+at.px/2<=h-foot-122+1e-6);
      assert.equal(queued(),false);
    }
    key('0');frame();seek(ch);frame();
    assert.equal(wall.picked(),wall.at(ch).i);
    key('Escape');key('Escape');frame();
    assert.equal(wall.mode(),'');
    api.S.unbind();
    resize(320,540);
    assert.equal(queued(),false);
  }
});

test('a single slop threshold prevents panning and selecting from the same touch. Lost capture never selects',async()=>{
  const {wall,cv,frame,key,open}=await run();
  const ch=centralGlyph(wall,letters,390,844,56);
  const p=wall.at(ch),start=wall.view(),finger=touch(p);
  cv.dispatch('pointerdown',finger);
  cv.dispatch('pointermove',{...finger,clientX:p.x+7});
  cv.dispatch('pointerup',{...finger,clientX:p.x+7});frame();
  assert.deepEqual(wall.view(),start);
  assert.equal(wall.picked(),p.i);
  key('Escape');frame();
  for(const event of ['pointercancel','lostpointercapture']) {
    cv.dispatch('pointerdown',finger);
    cv.dispatch(event,finger);cv.dispatch('pointerup',finger);frame();
    assert.equal(wall.picked(),-1);
  }
  cv.dispatch('pointerdown',finger);
  cv.dispatch('pointermove',{...finger,clientX:p.x+19});
  cv.dispatch('pointerup',{...finger,clientX:p.x+19});frame();
  assert.notDeepEqual(wall.view(),start);
  assert.equal(wall.picked(),-1);assert.deepEqual(open,[]);
});

test('a failed explicit load is visible, retryable and does not announce over a later destination',async()=>{
  const {wall,by}=await run({fail:1});
  assert.equal(wall.mode(),'');
  assert.equal(by('report').dataset.show,'1');
  assert.match(by('report').textContent,/retry/);
  wall.show('colour');await tick();
  assert.equal(wall.mode(),'colour');
  assert.equal(by('report').dataset.show,undefined);
  const late=await run({fail:1,delay:true});
  late.wall.show('');late.pending();await tick();
  assert.equal(late.by('report').dataset.show,undefined);
});

test('even where no starter buttons fit, one press takes the wall to reading size and Fit restores every address',async()=>{
  for (const [lang,begin,fit] of [['ja','拡大','全体'],['en','Zoom','Fit']]) {
    for (const mode of ['wall','colour']) {
      const control=createLearningLevel();control.choose('N1');
      const {form,wall,by,frame,key,open,root,cv}=await run({width:844,height:390,lang,control});
      wall.show(mode);frame();
      const action=form.children[2];
      assert.equal(by('picks').hidden,true);
      assert.equal(action.textContent,begin);
      action.dispatch('click');frame();
      assert.ok(root.inner===cv);
      const ch=by('line').children[0].textContent;
      assert.ok(atBand('N1').includes(ch)&&wall.at(ch).px>=44);
      key('Escape');frame();
      assert.equal(action.textContent,fit);
      action.dispatch('click');frame();
      assert.deepEqual(wall.view(),wall.fit());
      assert.equal(action.textContent,begin);
      assert.equal(wall.n(),513);
      assert.deepEqual(open,[]);
    }
  }
});

test('rotation during a level preview restores fit or an actual reading at the new dimensions',async()=>{
  for (const m of ['wall','colour']) {
    const control=createLearningLevel();control.choose('N5');
    const {wall,frame,resize,seek,by}=await run({control});
    wall.show(m);frame();
    control.preview('N1');frame();
    resize(844,390,64);frame();
    control.cancel();frame();
    assert.deepEqual(wall.view(),wall.fit());
    const ch=atBand('N5').at(-1);
    seek(ch);frame();
    control.preview('N3');frame();
    resize(390,844,76);frame();
    control.cancel();frame();
    const at=wall.at(ch);
    assert.equal(by('line').children[0].textContent,ch);
    assert.equal(wall.picked(),at.i);
    assert.ok(at.px>=44 && at.x-at.px/2>=60-1e-6 && at.x+at.px/2<=390-76+1e-6);
    assert.ok(at.y-at.px/2>=146-1e-6&&at.y+at.px/2<=844-76-68+1e-6);
  }
});

test('holding an old contact through Fit, Escape, keyboard zoom or a different lookup cannot select or open',async()=>{
  for(const m of ['wall','colour']) {
    const {wall,cv,by,frame,key,seek,open}=await run();
    wall.show(m);frame();
    for (const step of ['Escape','0','+','lookup','clear']) {
      key('0');frame();
      const ch=centralGlyph(wall,letters,390,844,56), p=wall.at(ch);
      press(cv,p);frame();
      const finger=touch(p);
      cv.dispatch('pointerdown',finger);
      if(step==='lookup')seek('本');
      else if(step==='clear')by('clear').dispatch('click');
      else key(step);
      frame();
      const aim=wall.picked(), view=wall.view();
      cv.dispatch('pointerup',finger);frame();
      assert.equal(wall.picked(),aim,step);
      assert.deepEqual(wall.view(),view);
      assert.deepEqual(open,[]);
    }
  }
});

test('a close reading has an actual grade-correct gloss and a visible Fit return on either plate', async()=>{
  for (const m of ['wall','colour']) {
    const art=[],control=createLearningLevel();control.choose('N5');
    const {wall,frame,by,seek,open}=await run({art,control});
    wall.show(m);frame();
    const ch=atBand('N5').find(ch=>{
      const [on,kun,gloss]=catalogue.info[ch];
      const text=[on,kun].filter(Boolean).join(' · ');
      return text.length>0&&text.length<=11&&gloss&&gloss.length<=11;
    });
    assert.ok(ch);
    seek(ch);frame();art.length=0;
    const zoom=rowPart(by,'zoom');
    zoom.dispatch('click');frame();
    const [on,kun,gloss]=catalogue.info[ch];
    const printed=traces(art,'ink').map(row=>row[1]);
    assert.ok(printed.includes([on,kun].filter(Boolean).join(' · ')));
    assert.ok(printed.includes(gloss));
    assert.equal(zoom.textContent,'Fit');
    zoom.dispatch('click');frame();
    assert.equal(control.mode,'N5');
    assert.deepEqual(wall.view(),wall.fit());
    assert.deepEqual(open,[]);
  }
});
