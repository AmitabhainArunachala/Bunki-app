import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {chartAtLevel, chartLandmarks, makeChartShelf} from '../sky/star7/chart-shelf.mjs';
import {armillaryBands, closeMount, instrumentFrame} from '../sky/star7/star-words.mjs';
import {chartExample, installNightChart} from '../sky/star7/night-chart.mjs';
import {stillIndex} from '../sky/star7/chart-still.mjs';
import {makeNightIndex} from '../sky/star7/night-index.mjs';
import {wordBranches} from '../sky/star7/word-inlay.mjs';
import {projectSky} from '../sky/level-sky.mjs';
import {levelCode} from '../modules/learning-level.mjs';
const src = path => readFileSync(new URL('../'+path, import.meta.url), 'utf8');

// Only the element operations needed by the production script. No browser,
// persistence, network, timer or canvas rendering is involved.
class Element {
  children = [];
  dataset = {};
  style = { setProperty() {} };
  classList = { toggle() {}, add() {}, remove() {}, contains() { return false; } };
  attrs = {};
  handlers = {};
  offsetHeight = 28;
  append(...kids) {
    this.children.push(...kids);
    for (const n of kids) if (n && typeof n === 'object') n.parent = this;
  }
  showModal() { this.open = true; }
  close() { this.open = false; }
  find(cls) {
    if (this.className === cls) return this;
    for (const n of this.children) {
      const match = n.find?.(cls);
      if (match) return match;
    }
  }
  appendChild(node) { this.append(node); }
  get firstChild() { return this.children[0]; }
  replaceChildren(...kids) { this.children = kids; }
  setAttribute(k, v) { this.attrs[k] = v; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(name, fn) { this.handlers[name] = fn; }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter(n => n !== this);
  }
  insertBefore(node, ref) {
    const at = this.children.indexOf(ref);
    this.children.splice(at < 0 ? this.children.length : at, 0, node);
    node.parent = this;
  }
  querySelectorAll() { return []; }
  querySelector() { return null; }
  set textContent(s) { this.value = s; this.children = []; }
  get textContent() { return (this.value || '') + this.children.map(c => c.textContent || '').join(''); }
}
function sky(width = 390, mounted = false) {
  const tools = {
    clamp: (x,a,b) => Math.min(b,Math.max(a,x)), spring: (p,x) => p.x = x,
    smooth: () => 1, lerp: (x,y,t) => x + (y-x)*t,
  };
  const window = {BunkiSky: {tools, css() {}}, matchMedia: () => ({matches: false})};
  const root = {activeElement:null};
  class Control extends Element {
    constructor(tag='div') {
      super(); this.tagName=tag.toUpperCase();
      this.clientHeight=328;this.scrollHeight=812;this.scrollTop=0;
      this.style.setProperty=function(k,v){this[k]=v};
      const cls=new Set();
      this.classList={add:c=>cls.add(c),remove:c=>cls.delete(c),contains:c=>cls.has(c),
        toggle:(c,on)=>on?cls.add(c):cls.delete(c)};
    }
    append(...nodes){for(const n of nodes)n.remove?.();super.append(...nodes.map(n=>typeof n==='string'?{textContent:n}:n))}
    contains(n){return n===this||this.children.some(c=>c.contains?.(n))}
    getRootNode(){return root}
    focus(){root.activeElement=this}
    hasAttribute(k){return k in this.attrs}
    getAttribute(k){return this.attrs[k]??null}
    toggleAttribute(k,on){if(on)this.setAttribute(k,'');else this.removeAttribute(k)}
    removeEventListener(k){delete this.handlers[k]}
    click(){this.focus();this.handlers.click({stopPropagation(){}})}
  }
  const Node=mounted?Control:Element;
  const document = {createRange: () => ({ selectNodeContents() {}, getClientRects: () => [] }),
    createElement: tag => new Node(tag), createTextNode: textContent => ({textContent})};
  vm.runInNewContext(src('sky/star6/sky-web.js'), {
    window, document, performance, requestAnimationFrame() {}, setTimeout() {}, clearTimeout() {},
  }, {filename:'sky-web.js'});
  const lvl = [...Array(12).fill(1), ...Array(17).fill(5), 3];
  const all = lvl.map((_, i) => i);
  const D = {words: lvl.map((b, i) => ['雨'+i, 'あめ', 'rain '+i, b, [0]]),
    kanji: [['雨','rain',[],[],8,[],-1,'',-1,1]], parts: []};
  const group = {i:0, none:true, chars:[0], words:all, carry:all.length, formIds:[], key:'雨', nameJa:'', gloss:''};
  const star = {ok:true, hits:[0], wHits:[], nHits:[], sel:-1, trail:[], hid:new Set(), words:[all], homed:[all], study:null};
  const W = {
    ready:true, hits:[], lens:'form', D, lvl, star, studyBand:0, studyCode:'', fam:[all],
    radicalOrder: () => ({groups:[group], groupOfK:[0]}), radForm: () => '', radPart:[-1],
    byKanji: new Map([['雨',0]]), soundOf: new Map(), visAt:new Int32Array(lvl.length).fill(-9),
    sem:new Map([[0,all.slice(1,15).map(w=>({w,rel:'syn'}))]]), rd:lvl.map(()=>'あめ'),
    sameSound: () => true, byReading:new Map([['あめ',all]]),
    gramById:new Map([['g',{id:'g',p:'なら',lvName:'N4',words:all,ex:[]}]]),
  };
  const S = {W:width,H:844,frame:1,t:0,F:700,px:195,py:420,parS:{x:{x:0},y:{x:0}},reduced:true};
  if(mounted) Object.assign(W,{next:true,figRed:false});
  const ui = new Node(), visits = [];
  window.BunkiSkyWeb({S,W,wrap:new Node(),ui,canvas:new Node()},
    {lang:'en',study:{levelCode},canOpen:()=>false,onState: entry => visits.push(entry)});
  function select(band) {
    W.studyBand = band;
    W.studyCode = band ? 'N'+band : '';
    star.study = projectSky(star,lvl,W.studyCode);
    W.onStar();
    S.t += 2;
    W.web.update(1/60);
  }
  const items = role => [...W.web.items.values()].filter(it => it.kind === 'w' && it.role === role).map(it => it.id);
  return { W, S, ui, star, web: W.web, select, items, visits };
}

for(const width of [320,390,1280]) test('A mounted family owns each visible link once at '+width,()=>{
  const {W,S,ui,web,star,select,items}=sky(width,true);
  S.foot=62;
  S.look='paper';
  S.clear=[[0,240,56,280],[140,670,180,44]];
  const read=()=>ui.find('sky-hand');
  const passage=()=>read().find('passage');
  const all=node=>[node,...(node.children||[]).flatMap(all)];
  const writing=()=>all(passage()).filter(n=>n.className==='writing').map(n=>n.textContent);
  web.open('k',0);
  select(5);
  assert.equal(ui.find('skey'),undefined);
  assert.equal(read().hasAttribute('data-light'),true);
  assert.equal(read().style['--reading-foot'],'180px');
  assert.equal(ui.find('reach').children.length,0);
  assert.equal(web.pick(0,0,20),null);
  const seen=[];
  const pages=Math.ceil(star.study.words[0].length/items('own').length);
  assert.equal(pages,1);
  for(let i=0;i<pages;i++){
    assert.deepEqual(writing(),['雨',...items('own').map(w=>W.D.words[w][0])]);
    seen.push(...items('own'));
    assert.ok(web.caps.every(cp=>passage().contains(cp.node)));
    web.update(1/60);web.draw();web.after();
    if(i<pages-1)passage().find('cap more').firstChild.click();
  }
  assert.deepEqual(seen,star.study.words[0]);
  const stale=passage().find('entry');
  select(1);stale.click();
  assert.equal(web.cur.kind,'k');
  assert.equal(web.page,0);
  S.look='night';web.update(1/60);
  assert.equal(read().hasAttribute('data-light'),false);
  assert.equal(read().find('turns').children[0].attrs['aria-disabled'],'true');
  read().find('turns').children.at(-1).click();
  assert.equal(passage().scrollTop,272);
  passage().find('entry').click();
  assert.equal(web.cur.kind,'w');
  assert.ok(web.caps.every(cp=>passage().contains(cp.node)));
  assert.ok(passage().textContent.includes('Step inside'));
  assert.ok(items('sem').every(w=>W.lvl[w]===1));
  assert.equal(web.linesOut.length+web.leaving.length,0);
  web.open('k',0);
  assert.equal(passage().scrollTop,272);
  web.open('g','g');
  assert.ok(writing().includes('なら'));
  web.close();
  assert.equal(read(),undefined);
  assert.equal(web.taken.size,0);
  assert.equal(web.linesOut.length+web.leaving.length,0);
});
test('A large radical and a shared part expose every real member once, without empty levels or chart strokes',()=>{
  const {W,S,ui,web,star,select}=sky(390,true);
  S.foot=60;
  const ids=Array.from({length:144},(_,i)=>i);
  W.D.parts=[['木','き','wood',-1]];
  W.D.kanji=ids.map(k=>[String.fromCodePoint(0x4e00+k),'',[],[],6,[0],-1,'',-1,1]);
  W.fam=star.words=star.homed=ids.map(k=>[k%30]);
  const group={i:0,key:'木',ch:'木',label:'木',chars:ids,words:W.lvl.map((_,i)=>i),formIds:[0],
    name:'tree',nameJa:'き',gloss:'tree',carry:30};
  W.radicalOrder=()=>({groups:[group],groupOfK:ids.map(()=>0),kLvl:ids.map(k=>W.lvl[k%30]),
    homeK:group.words,common:(a,b)=>a-b});
  W.goRadical=()=>{};
  W.pushLine=()=>assert.fail('a chart line leaked under active targets');
  const read=()=>ui.find('passage');
  const groups=()=>read().children.slice(1);
  const names=()=>groups().flatMap(g=>g.find('entries letters').children.map(b=>b.find('writing').textContent));
  const expected=list=>list.map(k=>W.D.kanji[k][0]).sort();
  web.onData();
  for(const kind of ['r','p']){
    web.open(kind,0);
    web.draw();web.after();
    assert.deepEqual(groups().map(g=>g.find('level').textContent),['N5','N3','N1']);
    assert.deepEqual(names().sort(),expected(ids));
    assert.ok(groups().every(g=>g.find('entries letters').children.every(b=>b.tagName==='BUTTON')));
    web.fly(-170);assert.equal(read().scrollTop,170);
    select(5);
    assert.equal(read().scrollTop,0);
    assert.deepEqual(names().sort(),expected(ids.filter(k=>W.lvl[k%30]===5)));
    select(4);assert.deepEqual(names(),[]);
    select(0);assert.deepEqual(names().sort(),expected(ids));
    web.close();
  }
  S.unbind();
});
test('a live grade change keeps the explicit word, updates every offer and creates no visit', () => {
  const {W, web, select, items, star, visits} = sky(1280);
  star.hid.add(12);
  web.open('w',0);
  assert(items('sem').some(w => W.lvl[w] === 1));
  select(5);
  assert.deepEqual(items('centre'), [0]);
  for (const role of ['sem','fam','homo']) {
    assert(items(role).length, role + ' rows should be filled from beyond the rejected prefix');
    assert(items(role).every(id => W.lvl[id] === 5 && !star.hid.has(id)));
  }
  assert.equal(web.trail.length, 1);
  assert.equal(web.walk.length, 1);
  assert.equal(visits.length, 1);
  web.open('g','g');
  assert.deepEqual(items('own'), [13,14,15,16,17,18,19,20]);
  select(3);
  assert.deepEqual(items('own'), [29]);
  select(4);
  assert.deepEqual(items('own'), []);
  assert.equal(web.cur.id, 'g');
  assert.equal(web.leaving.length + web.linesOut.length, 0);
  select(0);
  assert.deepEqual(items('own'), [0,1,2,3,4,5,6,7]);
  assert.equal(visits.length, 2);
});

test('phone pages neither lose rows nine and ten nor retain the old page on a grade change', () => {
  const {web, select, items, star} = sky();
  web.open('k',0);
  select(5);
  const advance = () => web.caps.find(c => c.cls === 'cap more').node.firstChild.handlers.click({stopPropagation(){}});
  const seen = items('own');
  advance();
  seen.push(...items('own'));
  advance();
  seen.push(...items('own'));
  assert.deepEqual(seen, star.study.words[0]);
  select(1);
  assert.equal(web.page, 0);
  assert.deepEqual(items('own'), [0,1,2,3,4,5,6,7]);
  select(4);
  assert.deepEqual(items('own'), []);
  assert.equal(web.items.get('k0').role, 'centre');
});

test('a stationary star announces and exposes the same changing word count', () => {
  const {W, ui, web, select, star} = sky();
  W.lens = 'star';
  star.sel = 0;
  for (const [level,count] of [[3,1],[5,17],[1,12],[0,30]]) {
    select(level);
    web.after();
    for (const cls of ['say','reach']) {
      assert.equal(ui.children.find(n => n.className === cls).textContent, '雨: rain, ' + count + (count === 1 ? ' word' : ' words'));
    }
  }
});

function readingContext() {
  return {
    wordSent:[[0,1]], wordSentAt:[[[0,2],[3,1]]],
    sentences:[[0,'雨0だ。'], [1,'今日は雨がふる。']],
    articles:[[0,'first',null,'N1'], [1,'second',null,'N5']],
  };
}

test('level-matched reading evidence comes first with its own span and the original source remains available', () => {
  const {W, web, select} = sky();
  W.ctx = readingContext();
  web.open('w',0);
  const box = () => web.caps[1].node.children.find(el => el.className === 'cx');
  select(5);
  assert.match(box().textContent, /second/);
  assert.equal(box().children[1].textContent, '雨');
  box().children.at(-1).firstChild.handlers.click({stopPropagation(){}});
  assert.match(box().textContent, /first/);
  assert.equal(box().children[1].textContent, '雨0');
  assert.deepEqual(W.ctx.wordSent, [[0,1]]);
});

test('a selected star word updates its source without replacing the word or its controls', () => {
  const {W, web, ui, star, select} = sky();
  W.ctx = readingContext();
  W.lens = 'star';
  Object.assign(star, {vHits:[],kk:1,fzS:0,wv:{wi:0,a:1,lay:{capW:300,cx:195,capY:210,groups:[]}}});
  W.onWordView(0);
  const caption = ui.find('cap wvcap');
  const buttonRow = caption.children.at(-1);
  for (const [band,source] of [[5,'second'],[1,'first'],[5,'second']]) {
    select(band);
    web.after();
    assert.equal(caption.children.filter(n => n.className === 'cx').length,1);
    assert(caption.find('cx').textContent.includes(source));
    assert.strictEqual(caption.children.at(-1),buttonRow);
  }
});

test('a radical keeps its identity and recomputes counted characters and carried words', () => {
  const {W, S, web, star, select, visits} = sky();
  W.D.kanji.push(['雪','snow',[],[],11,[],-1,'',-1,1]);
  const all = W.fam[0];
  W.fam = star.words = star.homed = [all.slice(0,12),all.slice(12)];
  const group = {i:0, none:false, chars:[0,1], words:all, carry:all.length, formIds:[], key:'雨', ch:'雨', label:'雨'};
  W.radicalOrder = () => ({groups:[group],groupOfK:[0,0], kLvl:[1,5], homeK:all.map(w => Number(w >= 12))});
  W.goRadical = () => {};
  W.famLift = () => 0;
  S.foot = 42;
  web.open('r',0);
  const members = () => [...web.items.values()].filter(it => it.kind === 'k').map(it => it.id);
  assert.deepEqual(members(), [0,1]);
  select(5);
  assert.deepEqual(members(), [1]);
  assert.match(web.caps[0].node.textContent, /17/);
  select(1);
  assert.deepEqual(members(), [0]);
  assert.match(web.caps[0].node.textContent, /12/);
  select(4);
  assert.deepEqual(members(), []);
  assert.equal(visits.length, 1);
});

function tinyChart() {
  const readings = ['くち','て','き','ご','ごい','ごかん','ごじゅん','ごがく','あめ'];
  const words = ['口','手','木','語','語彙','語感','語順','語学','雨'];
  const lvl = [1,1,1,1,1,1,1,5,1];
  const D = {kanji:[...'口手木語雨'].map(s => [s]), words: words.map((s,w) =>
    [s,readings[w],'',lvl[w],[w < 3 ? w : w === 8 ? 4 : 3]])};
  const star = {
    ok:true, sel:-1, con:[0,0,0,0,1], fzS:0.2, hid:new Set(),
    words:[[0],[1],[2],[3,4,5,6,7],[8]], realms:[{i:0,en:'one'}],
    cons:[{i:0,realm:0,label:'口',members:[0,1,2,3]}, {i:1,realm:0,label:'雨',members:[4]}],
  };
  return { D, lvl, star, rdS:readings, ready:true, lens:'star', studyBand:0, studyCode:'' };
}

test('shelf and inlay filter before both row limits while preserving direct lookups and recent visits', () => {
  const W = tinyChart(), index = makeNightIndex(W);
  const at = grade => chartAtLevel(index, grade, wi => W.lvl[wi]);
  const easy = at(5);
  assert.strictEqual(at(0), index);
  assert.equal(easy.families.size, 1);
  assert.deepEqual(easy.families.get(0).members, [3]);
  assert.equal(chartExample(easy, easy.families.get(0)).word.id, 7);
  assert.equal(easy.find('語順')[0].id, 6);
  const lay = {text:'語順', glyphs:[{k:3,ch:'語'}], groups:[{k:3,ch:'語',rows:[{wi:4}]}]};
  const opened = {wi:6,lay};
  assert.deepEqual(wordBranches(index, opened, easy)[0].rows.map(w => w.id), [7]);
  assert.deepEqual(wordBranches(index, opened, at(1))[0].rows.map(w => w.id), [4,3,5]);
  assert.deepEqual(wordBranches(index, opened, at(3))[0].rows, []);
  assert.deepEqual(index.character(3).words, [3,4,5,6,7]);
  assert.equal(easy.next(0), 0);
  index.visit(1);
  assert.equal(easy.count(), 0);
  assert.deepEqual(easy.recent(), [1]);
  index.visit(0);
  assert.equal(easy.count(0), 1);
  assert.equal(easy.next(0), null);
  assert.equal(index.count(0), 2);
});

function mountedChart() {
  const W = tinyChart();
  const doc = {querySelector: () => null, createElement: () => Object.assign(new Element(), {ownerDocument:doc})};
  doc.createElementNS = () => doc.createElement();
  const ui = doc.createElement('div');
  const chart = installNightChart({W, S:{W:390,H:844,foot:44,py:460},ui});
  return {W,ui,chart};
}

test('the mounted chart redraws its heading and family tally when only the rail changes', () => {
  const {W,ui,chart} = mountedChart();
  const seen = () => {
    chart.sync();
    return chart.heading.bar.firstChild.attrs['aria-label'];
  };
  assert.match(seen(), /0 of 2 families/);
  ui.find('nc-map').handlers.click();
  const shelf = ui.find('nc-sheet');
  assert.match(shelf.textContent, /口 手 木/);
  assert.match(shelf.textContent, /雨/);
  W.studyCode = 'N5'; W.studyBand = 5;
  assert.match(seen(), /0 of 1 family/);
  assert.doesNotMatch(shelf.textContent, /雨|手|木/);
  assert.match(shelf.textContent, /語/);
  const query = ui.find('nc-query');
  query.value = '雨';
  query.handlers.input();
  assert.match(shelf.textContent,/雨/);
  W.studyCode = 'N4'; W.studyBand = 4;
  assert.match(seen(), /0 of 0 families/);
  assert.match(shelf.textContent,/雨/);
  W.studyCode = ''; W.studyBand = 0;
  assert.match(seen(), /0 of 2 families/);
});

test('the phone star family and word counter follow the active chart, retaining the same character', () => {
  const {W,ui,chart} = mountedChart();
  W.starWordOpen = () => {};
  Object.assign(W.star, {sel:3,selA:1, sx:{3:195},sy:{3:460}, cs:{3:75}, dx:{3:0},dy:{3:0}});
  const change = band => {
    W.studyCode = band ? 'N'+band : '';
    W.studyBand = band;
    const items = W.star.words[3].filter(id => !band || W.lvl[id] === band).map(wi => ({wi}));
    W.star.lay = {k:3,cs:75,items};
    chart.sync();
    return ui.find('nc-star-family').attrs['aria-label'];
  };
  assert.match(change(0),/4 kanji/);
  assert.equal(chart.fanned.total,5);
  assert.match(change(5),/1 kanji/);
  assert.equal(chart.fanned.total,1);
  assert.match(change(1),/4 kanji/);
  assert.equal(chart.fanned.total,4);
  assert.equal(W.star.sel,3);
});

test('an open phone word retains its kanji and retires the old buttons on a rail change', () => {
  const {W,ui,chart} = mountedChart();
  const lay = {nar:true,W:390,H:844,capY:140,text:'語順',glyphs:[{k:3,ch:'語'}],groups:[{k:3,ch:'語',rows:[{wi:4}]}]};
  const active = W.star.wv = {wi:6,a:1,cap:{h:90},lay};
  const opened = [];
  W.starWordKanji = id => opened.push(id);
  function change(band) {
    W.studyCode = 'N'+band;
    W.studyBand = band;
    chart.sync();
    assert.strictEqual(chart.forked, active);
    return ui.find('nc-branch-peer')?.dataset.word;
  }
  assert.equal(change(5),7);
  const prior = ui.find('nc-branch-head');
  assert.equal(change(1),4);
  prior.handlers.click({stopPropagation(){}});
  assert.deepEqual(opened, []);
  assert.equal(change(4),undefined);
  ui.find('nc-branch-head').handlers.click({stopPropagation(){}});
  assert.deepEqual(opened, [3]);
});

test('the sky names the actual character in the first shelf row at every level without moving the map', () => {
  const D = JSON.parse(src('data/share_alike/sky.json'));
  const stars = JSON.parse(src('sky/star6/sky-stars.json'));
  const readings = new Map(D.words.map(w => [w[0], w[1]]));
  const source = stillIndex(D, stars, {hasGlyph:()=>true, reading:text=>readings.get(text)});
  const address = source.regions.map(r => [...r.families]);
  let origin;
  let sampled = 0;
  const named = new Set();
  for (const band of [0,1,2,3,4,5]) {
    const subset = chartAtLevel(source,band,i => D.words[i][3]);
    const field = chartLandmarks(subset,k => D.kanji[k][0],() => origin);
    assert.equal(field.regions,subset.regions);
    for (const r of field.regions) {
      origin = undefined;
      const preferred = r.families.find(ci => field.families.get(ci).sign === r.mark);
      if (preferred !== undefined) assert.equal(field.next(r.i),preferred);
      if (!band) {
        const family = field.families.get(field.next(r.i));
        assert.equal(family.sign,r.mark);
        const offer = chartExample(field,family);
        if (offer?.member.text === r.mark) named.add(r.mark);
      }
      for (const ci of r.families) {
        origin = ci;
        assert.equal(field.next(r.i),ci);
        const family = field.families.get(ci);
        const offer = chartExample(field, family);
        if (!offer) continue;
        ++sampled;
        assert.ok(family.members.slice(0,3).includes(offer.member.id));
        assert.equal(offer.member.ci,ci);
        assert.ok(offer.word.members.includes(offer.member.id));
        assert.ok(offer.word.text.includes(offer.member.text));
        if (band) assert.equal(D.words[offer.word.id][3],band);
      }
    }
    assert.equal(field.count(),0);
  }
  assert.deepEqual(source.regions.map(r => [...r.families]), address);
  assert.ok(named.has('木') && named.has('水') && named.has('人'));
  assert.ok(sampled > 300);
  const region = source.regions.find(r => r.mark === '木');
  origin = source.next(region.i);
  const view = chartLandmarks(source,k => D.kanji[k][0],() => origin);
  source.visit(origin);
  assert.notEqual(view.next(region.i),origin);
  assert.equal(view.count(),1);
});

test('all five grades in the bundled still chart use verified words and their original IDs', () => {
  const D = JSON.parse(src('data/share_alike/sky.json'));
  const stars = JSON.parse(src('sky/star6/sky-stars.json'));
  const readings = new Map(D.words.map(w => [w[0],w[1]]));
  const index = stillIndex(D, stars, {hasGlyph:()=>true, reading:text=>readings.get(text)});
  const grade = wi => D.words[wi][3];
  assert.equal(index.regions.length,8);
  const suggestions = new Set();
  for (const band of [1,2,3,4,5]) {
    const chart = chartAtLevel(index,band,grade);
    assert(chart.families.size > 0 && chart.families.size < index.families.size);
    const offered = [];
    for (const region of chart.regions) {
      const source = index.regions.find(r => r.i === region.i);
      const eligible = source.families.filter(ci => index.families.get(ci).members.some(k =>
        index.character(k).words.some(w => grade(w) === band)));
      assert(eligible.length > 0);
      assert.deepEqual(region.families, eligible);
      assert.equal(chart.next(region.i), region.families[0] ?? null);
      for (const ci of region.families) {
        const family = chart.families.get(ci);
        const original = index.families.get(ci);
        assert.deepEqual(family.members, original.members.filter(k =>
          index.character(k).words.some(w => grade(w) === band)));
        for (const k of family.members) {
          assert.deepEqual(chart.character(k).words, index.character(k).words.filter(w => grade(w) === band));
        }
        const example = chartExample(chart, family);
        if (!example) continue;
        assert.equal(grade(example.word.id), band);
        assert.strictEqual(example.word, index.word(example.word.id));
        assert(!suggestions.has(example.word.id));
        offered.push(example.word.id);
      }
    }
    assert(offered.length > 0);
    for (const wi of offered) suggestions.add(wi);
  }
  assert.equal(index.count(),0);
});

test('the suggested word carries its letter through the shelf and Back without a false family visit', () => {
  const W = tinyChart(), opened = [];
  W.studyBand = 5; W.studyCode = 'N5';
  W.nightBookmark = () => () => opened.push('back');
  W.starWordOpen = (id,options) => { opened.push({id,options}); return true; };
  const doc = {querySelector: () => null, createElement: () => Object.assign(new Element(), {ownerDocument:doc}),
    defaultView:{getComputedStyle:()=>({fontSize:'28px'})}};
  const ui = doc.createElement('div');
  const chart = installNightChart({W,S:{W:390,H:844,foot:44,py:460},ui});
  chart.sync();
  const show = () => ui.find('nc-map').handlers.click();
  show();
  let offer = ui.find('nc-offer');
  assert.match(offer.attrs['aria-label'],/語学.*ごがく/);
  assert.equal(offer.find('nc-offer-member').textContent,'語');
  W.star.hid.add(7);
  offer.handlers.click();
  assert.deepEqual(opened, []);
  W.star.hid.delete(7);
  const query = ui.find('nc-query');
  query.value = '雨';
  query.handlers.input();
  offer.handlers.click();
  assert.deepEqual(opened, []);
  query.value = '';
  query.handlers.input();
  ui.getBoundingClientRect = () => ({left:10,top:15,right:400,bottom:859});
  ui.find('nc-list').getBoundingClientRect = () => ({left:20,top:234,right:395,bottom:850});
  ui.find('nc-offer-term').getBoundingClientRect = () =>
    ({left:70,right:126,top:350,bottom:384,width:56,height:34});
  offer = ui.find('nc-offer');
  offer.handlers.click();
  offer.handlers.click();
  assert.deepEqual(opened, [{id:7,options:{letter:3,from:{x:88,y:352,size:28}}}]);
  chart.sync();
  assert.match(ui.find('nc-tally').textContent,/0\/1/);
  assert.equal(ui.find('nc-sheet').open,false);
  ui.find('nc-prior').handlers.click();
  assert.equal(opened.at(-1),'back');
});

test('a narrow shelf reveals the chosen mark by moving its own strip only', () => {
  const W = tinyChart();
  W.star.realms = [...'人言手水木糸宀一'].map((mark,i) => ({i,mark}));
  const doc = {createElement: () => Object.assign(new Element(), {ownerDocument:doc})};
  const root = doc.createElement();
  const shelf = makeChartShelf(root,{index:makeNightIndex(W),ja:true});
  const nav = root.find('nc-regions'), list = root.find('nc-list');
  nav.scrollLeft = 0;
  nav.getBoundingClientRect = () => ({left:20,right:300,width:280});
  nav.children.forEach((mark,i) => {
    mark.getBoundingClientRect = () => {
      const left = 20+i*44-nav.scrollLeft;
      return {left,right:left+44,width:44};
    };
  });
  shelf.show(7);
  assert.equal(nav.scrollLeft,72);
  assert.equal(nav.children[7].attrs['aria-pressed'],'true');
  list.scrollTop = 152;
  nav.children[4].handlers.click();
  assert.equal(list.scrollTop,0);
  assert.equal(nav.scrollLeft,72);
  nav.children[0].handlers.click();
  assert.equal(nav.scrollLeft,0);
});

test('projected reflections have two inclined surfaces, correct depth order and safe limits', () => {
  assert.deepEqual(armillaryBands(NaN), []);
  for (const phase of [0,.3,1.6,2.8,Math.PI*2]) {
    const samples = armillaryBands(phase,.17);
    assert.equal(new Set(samples.map(f => f.hoop)).size, 2);
    assert(samples[0].depth < -.5 && samples.at(-1).depth > .5);
    for (const [i,f] of samples.entries()) {
      if (i) assert(f.depth >= samples[i-1].depth);
      assert(f.light >= 0 && f.light <= 1);
      for (const p of [f.from,f.to]) assert(Math.hypot(p.x,p.y) < 1);
    }
  }
});

test('close light follows real positions, leaves ink clear and avoids a steady redraw', () => {
  const S = {W:390,H:844,foot:44,dpr:3,look:'night',reduced:true};
  const st = {ok:true,sel:0,selA:1,lay:{k:0},sx:[181],sy:[432],cs:[78],dx:[2],dy:[-2],
    wHits:[{x:111,y:426,w:48,h:28}], pHits:[]};
  const clears = [], strokes = [], gradients = [];
  const gradient = (...args) => {
    gradients.push(args);
    return {addColorStop(){}};
  };
  const ctx = {createRadialGradient:gradient, setTransform(){}, scale(){}, save(){}, restore(){},
    beginPath(){}, arc(){}, fill(){}, moveTo(){}, lineTo(){}, clearRect(...args){clears.push(args)},
    stroke(){strokes.push([this.globalAlpha,this.lineWidth])}};
  const ui = new Element();
  ui.ownerDocument = {createElement: () => Object.assign(new Element(),{getContext:()=>ctx})};
  const mount = closeMount(ui,S,{star:st,lens:'star'});
  for (const width of [320,390,768,1280]) {
    const x = width/2 - 12;
    const f = instrumentFrame({...S,W:width},{...st,sx:[x-2]});
    assert.equal(f.x,x);
    assert(f.x - f.rx >= 48 && f.x + f.rx <= width-68);
    assert(f.y - f.ry >= 72 && f.y + f.ry <= S.H-S.foot-56);
  }
  assert.equal(instrumentFrame(S,{...st,far:true}),null);
  assert.equal(instrumentFrame(S,{...st,sx:[42]}),null);
  mount.sync(true);
  const layer = ui.find('nc-meridian');
  assert.equal(layer.attrs['aria-hidden'],'true');
  assert.equal(Object.keys(layer.handlers).length,0);
  assert(layer.width <= 900 && layer.height <= 592);
  assert(strokes.length > 0 && strokes.every(([alpha,w]) => alpha > 0 && alpha < .65 && w > 0));
  assert(clears.some(([x,y,w,h]) => x < -40 && y < -39 && w > 82 && h > 78));
  assert(clears.some(([x,y,w,h]) => x === -99 && w >=54 && h >=34));
  const pose = layer.style.transform;
  mount.sync(true);
  assert.equal(gradients.length,1);
  st.sx[0] += 3;
  st.wHits[0].x += 3;
  mount.sync(true);
  assert.notEqual(layer.style.transform,pose);
  assert.equal(gradients.length,1);
  st.wv = {a:1,lay:{W:390,H:844,n:2,pitch:58,G:56,cx:183,wy:169,capY:210,rdY:123,rs:15}};
  mount.sync(true);
  assert.equal(gradients.length,2);
  assert(clears.some(([x,y,w,h]) => y <= -64 && h >= 64 && x < -58 && w > 116));
  S.look = 'paper';
  mount.sync(true);
  assert.equal(gradients.length,3);
  mount.sync(false);
  assert(layer.hidden);
  mount.destroy();
  mount.sync(true);
  assert.equal(ui.children.length,0);
});
