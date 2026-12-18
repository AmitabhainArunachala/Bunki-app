import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installNightChart } from '../sky/star7/night-chart.mjs';
import { makeStarWords, wordsAround } from '../sky/star7/star-words.mjs';
import { makeNightIndex } from '../sky/star7/night-index.mjs';

// The host owns selection, the history object, eligibility and the moving
// projection. Use its public NightChart entry point for the integration tests.
class Element {
  children = []; attrs = {}; dataset = {}; events = {};
  className = ''; style = {setProperty(){}};
  constructor(tag,doc) { this.tagName=tag.toUpperCase(); this.ownerDocument=doc; }
  append(...children) {
    for (const child of children) {
      if (typeof child === 'object') child.parentNode=this;
      this.children.push(child);
    }
  }
  get textContent(){ return (this.valueText ?? '') + this.children.map(n => n.textContent ?? n).join(''); }
  set textContent(value){ this.valueText=String(value); this.children=[]; }
  get firstChild(){ return this.children[0]; }
  appendChild(child){ this.append(child); }
  replaceChildren(...children) { this.children=[]; this.append(...children); }
  remove(){ if (this.parentNode) this.parentNode.children=this.parentNode.children.filter(n=>n!==this); }
  setAttribute(key,value){ this.attrs[key]=String(value); }
  getAttribute(key){ return this.attrs[key]; }
  addEventListener(name,fn){ this.events[name]=fn; }
  removeEventListener(name,fn){ if (this.events[name]===fn) delete this.events[name]; }
  fire(name){ this.events[name]?.({stopPropagation(){},target:this}); }
  all(){ return [this,...this.children.flatMap(c=>c.all?.() ?? [])]; }
  contains(el){ return this.all().includes(el); }
  querySelector(cls){ return this.all().find(el=>'.'+el.className===cls); }
  getRootNode(){ return this.ownerDocument.shadow; }
  getBoundingClientRect(){ return this.rect; }
  focus(opts) { this.getRootNode().activeElement=this; this.ownerDocument.focus.push(opts); }
}

const words = [
  ['語る','かたる',3],['日本語','にほんご',5],['英語','えいご',5],
  ['語学','ごがく',2],['語感','ごかん',1],['語彙','ごい',1],
  ['雨','あめ',5],['語尾','ごび',2],
];
function scene(ja=false) {
  const doc = { shadow:{}, focus:[], querySelector:()=>null,
    createElement: tag=>new Element(tag,doc),
    defaultView:{getComputedStyle:el=>el.style} };
  const ui = doc.createElement('div');
  let inset=0;
  const trail = {get offsetTop(){return 58+inset;},offsetHeight:44,firstElementChild:{}};
  ui.querySelector=cls=>cls==='.trail.on' ? trail : null;
  const ids = words.map((_,i)=>i);
  const layout = () => ({k:0,cs:70,ry:58,py:82,via:-1,items:[2,2,0,1,3,4,5,6,7,850].map(wi=>({wi}))});
  const star={ok:true,sel:0,selA:1,lay:layout(),places:[{k:0}],con:[0],fzS:0,
    sx:[],sy:[],cs:[],dx:[0],dy:[0],words:[ids],hid:new Set([7]),
    realms:[{i:0,mark:'言'}],cons:[{i:0,realm:0,label:'言',members:[0],nameJa:'ごんべん',gloss:'speech'}]};
  const S = {look:'yoru',frame:0,reduced:false};
  const visits=[],family=[];
  const W={star,ready:true,lens:'star',studyBand:0,lvl:words.map(w=>w[2]),rdS:words.map(w=>w[1]),
    D:{kanji:[['語']],words:words.map(([word,r,l])=>[word,r,'',l,[0]])},
    starWordOpen:(id,route)=>visits.push({id,route}),web:{isOpen:()=>false,tap:x=>family.push(x)}};
  const resize = (w,h,size=110,top=0,extra=[]) => {
    inset=top;
    Object.assign(S,{W:w,H:h,foot:w>h ? 50 : 68,py:Math.round(h*.56),maskBoxes:[],
      clear:[[0,100,56,350],...extra],toolsBox:[w-25,h/2,25,180]});
    star.sx[0]=w/2; star.sy[0]=S.py; star.cs[0]=size;
    star.lay=layout();
    ui.rect={left:12,top:44,width:w*1.25,height:h*1.25};
  };
  resize(390,844);
  const chart=installNightChart({W,S,ui,opt:{lang:ja?'ja':'en'}});
  const get=cls=>ui.all().find(el=>el.className===cls);
  const sync=()=>{S.frame++;chart.sync();return chart.fanned;};
  const step=(key,el=get('nc-star-word'))=>{
    let prevented=false;
    const handled=chart.key({key,composedPath:()=>[el,ui],preventDefault(){prevented=true;}});
    return {handled,prevented};
  };
  const open=()=>{
    get('nc-star-label').rect={left:137,top:244,width:100,height:40};
    get('nc-star-word').fire('click');
  };
  return {S,W,star,ui,doc,resize,chart,get,sync,step,open,visits,family};
}

test('One projected example owns the whole word flight and family navigation',()=>{
  const {sync,get,ui,open,visits,family}=scene();
  const page=sync(), section=get('nc-star-words');
  assert.equal(section.dataset.presentation,'encounter');
  assert.equal(page.total,6);
  assert.equal(page.count,1);
  assert.equal(ui.all().filter(n=>n.className==='nc-star-word').length,1);
  assert.ok(!section.all().some(n=>['SVG','PATH','CIRCLE'].includes(n.tagName)));
  assert.equal(get('nc-star-label').textContent,'英語');
  assert.equal(get('nc-star-sound').textContent,'えいご');
  assert.equal(get('nc-star-same').textContent,'語');
  assert.equal(get('nc-star-word').lang,'ja');
  assert.equal(get('nc-star-label').style.fontSize,'28px');
  assert.equal(get('nc-star-pick').children.length,6);
  get('nc-star-family').fire('click');
  assert.deepEqual(family,[{t:'sa',i:0}]);
  open();
  assert.deepEqual(visits,[{id:2,route:{letter:0,from:{x:140,y:176,size:28}}}]);
});

test('All verified words are directly reachable without arrowing through a long family',()=>{
  const {sync,get,open,visits,step,doc,star,chart}=scene(true);
  const first=sync(), stale=get('nc-star-word');
  const picker=get('nc-star-pick');
  assert.match(picker.attrs['aria-label'],/語.*選ぶ/);
  assert.deepEqual(step('ArrowRight',picker),{handled:true,prevented:false});
  picker.selectedIndex=4; picker.fire('change');
  assert.equal(sync().page,4);
  assert.equal(get('nc-star-pick').selectedIndex,4);
  assert.equal(get('nc-star-position').textContent,'5 / 6');
  assert.equal(doc.shadow.activeElement,get('nc-star-word'));
  assert.equal(first.next(),false);
  picker.selectedIndex=0; picker.fire('change'); stale.fire('click');
  assert.equal(sync().page,4);
  assert.equal(visits.length,0);
  const ids=[];
  step('Home');
  do {
    const page=sync();
    open();
    ids.push(visits.at(-1).id);
    if (!page.next()) break;
  } while (ids.length <= 6);
  assert.deepEqual(ids,[2,0,1,3,4,5]);
  assert.equal(get('nc-star-same').textContent,'語');
  assert.equal(step('ArrowRight').prevented,true);
  assert.equal(sync().page,5);
  assert.equal(step('ArrowLeft').prevented,true);
  assert.equal(sync().page,4);
  assert.equal(step('End').prevented,true);
  assert.equal(sync().page,5);
  assert.equal(step('Escape').handled,false);
  assert.equal(step('Home',doc.createElement('input')).handled,false);
  assert.equal(step('Enter').prevented,false);
  assert.equal(step(' ').prevented,false);
  assert.ok(doc.focus.every(options=>options.preventScroll));
  assert.equal(step('ArrowUp').prevented,true);
  assert.equal(sync().page,4);
  assert.equal(step('ArrowDown').prevented,true);
  assert.equal(sync().page,5);
  const old=get('nc-star-word');
  star.sel=99;old.fire('click');assert.equal(sync(),null);
  chart.destroy();
  old.fire('click');assert.equal(visits.length,6);
});

test('A Back, rotation and level preview retain the actual chosen word and yield to external focus',()=>{
  const {sync,get,W,S,doc,star,resize,open,visits,step}=scene();
  sync(); step('ArrowRight'); sync(); step('ArrowRight');
  const old=get('nc-star-word');
  assert.equal(sync().page,2); assert.equal(old.dataset.word,'1');
  const prior=get('nc-star-pick');
  // A word used to arrive here can belong to a different grade. Its
  // route survives in the history, never as a suggestion at this level.
  star.lay.via=0;
  W.studyBand=5; old.fire('click');
  prior.selectedIndex=4; prior.fire('change');
  assert.equal(visits.length,0);
  assert.equal(sync().total,2);
  assert.equal(get('nc-star-word').dataset.word,'2');
  assert.deepEqual(get('nc-star-pick').children.map(el=>el.textContent),['英語　えいご','日本語　にほんご']);
  W.studyBand=4;
  assert.equal(sync(),null); // do not substitute a different level
  W.studyBand=0; sync();
  assert.equal(get('nc-star-word').dataset.word,'1');
  get('nc-star-word').focus({preventScroll:true}); open();
  doc.shadow.activeElement=null;
  star.wv={wi:1,a:0};assert.equal(sync(),null);
  star.wv=null;resize(568,320,70);
  assert.equal(sync().page,2);
  assert.equal(doc.shadow.activeElement,get('nc-star-word'));
  assert.equal(get('nc-star-word').dataset.word,'1');
  const external=doc.shadow.activeElement=doc.createElement('input');
  S.look='paper'; S.reduced=true;resize(320,568,79);
  assert.equal(sync().page,2);
  assert.equal(get('nc-star-words').dataset.ground,'paper');
  assert.equal(get('nc-star-words').dataset.motion,'still');
  assert.equal(doc.shadow.activeElement,external);
  assert.equal(visits.length,1);
  star.places=[{k:0}]; resize(390,844);
  assert.equal(sync().page,0);
});

test('Motion keeps the target still. Covered or departed ink has no working handlers.',()=>{
  const {sync,get,star,S,visits,W}=scene();
  const first=sync(), word=get('nc-star-word');
  for (const delta of [-2,.1,1.6,-1]) {
    star.dx[0]=delta; star.dy[0]=-delta;
    assert.equal(sync(),first);
    assert.equal(get('nc-star-word'),word);
  }
  for (const [obj,key,value] of [[S,'paused',true],[star,'far',true],[star,'diveZ',.1],
      [W,'lens','mean'],[W,'ready',false],[star,'selA',.2]]) {
    const prev=obj[key];
    const stale=get('nc-star-word');
    obj[key]=value; stale.fire('click');
    assert.equal(sync(),null);
    obj[key]=prev; stale.fire('click'); sync();
  }
  assert.equal(visits.length,0);
});

test('The painted word cannot open under a different live spelling',()=>{
  const {W,open,visits,sync}=scene();
  sync();
  W.starForm=()=>null;
  open();
  assert.equal(visits.length,0);
  W.starForm=(wi,k)=>k===0 ? W.D.words[wi][0] : null;
  open();
  assert.equal(visits[0].id,2);
});

test('The phone asks the shared index for the spelling containing the selected kanji',()=>{
  const index={
    character:k=>({id:k,text:'脚',words:[19]}),
    word:(wi,k)=>({id:wi,text:k===17?'脚':'足',reading:'あし',members:[17]}),
  };
  assert.deepEqual(wordsAround(index,{k:17,items:[{wi:19}]}).map(w=>w.text),['脚']);
});

test('No overlap with the live glyph, either rail, Kyoto door, return path or another target',()=>{
  const {S,sync,resize,get}=scene();
  const overlap=([x,y,w,h],[a,b,c,d])=>x+w>a && a+c>x && y+h>b && b+d>y;
  const values=([x,y,w,h])=>[x,y,w,h].map(Math.round).join(',');
  for (const [w,h,size,door,insets] of [
    [320,568,79,[64,386,178,44],[0,20,47,59]],
    [375,667,96,[136,511,166,44],[0,20,47,59]],
    [390,844,110,[132,666,184,44],[0,20,47,59]],
    [428,926,110,[160,750,184,44],[0,47,59]],
    [568,320,70,[332,160,162,44],[0]],
    [568,375,70,[332,211,162,44],[0,20,44]],
  ]) for (const inset of insets) {
    const host=[w>h?60:12,68,104,44];
    resize(w,h,size,inset,[door]);
    S.chartBar=host;
    const page=sync();
    const name=w+'×'+h+' / '+inset;
    assert.equal(page?.count,1,name);
    const r=Math.ceil(size*.58);
    const reserved=[[0,0,w,102+inset],[w/2-r,S.py-r,2*r,2*r],host,door,
      [0,S.py+r,w,58]];
    const controls=get('nc-star-words').children;
    assert.equal(controls.length,5);
    if (w<h) {
      const word=get('nc-star-word');
      assert.equal(parseFloat(word.style.left)+parseFloat(word.style.width)/2,w/2);
    }
    for (const el of controls) {
      const box=[parseFloat(el.style.left),parseFloat(el.style.top),
        parseFloat(el.style.width),el.className==='nc-star-word'?56:44];
      const [x,y,bw,bh]=box;
      assert.ok(x>=56 && x+bw<=w-70 && bw>=44 && y+bh<=h-S.foot,name);
      for (const other of reserved) {
        assert.ok(!overlap(box,other),name+' '+el.className+' '+values(box)+' meets '+values(other));
      }
      reserved.push(box);
    }
  }
});

function library() {
  const data=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
  const D=data('../data/share_alike/sky.json'), atlas=data('../sky/star6/sky-stars.json');
  const cons=atlas.constellations.map(c=>({...c,members:[]}));
  const con=atlas.stars.map((point,i)=>{
    if (!point) return -1;
    cons[point[0]].members.push(i);
    return point[0];
  });
  const star={ok:true,con,cons,words:atlas.wordsOf,hid:new Set(atlas.hide),realms:atlas.realms};
  const index=makeNightIndex({star,D,rdS:D.words.map(r=>r[1])});
  return {star,index};
}

test('The installed catalogue keeps every verified encounter, in engine order, through the picker',()=>{
  const {star,index}=library(), {ui,W,S,get}=scene();
  Object.assign(W.star,star);
  const s=W.star;
  const view=makeStarWords({W,S,ui,index,ja:false,presentation:'encounter'});
  let letters=0,links=0,widest=0;
  for (const [k,ids] of s.words.entries()) {
    const member=index.character(k);
    if (!member?.words.length) continue;
    s.sel=k; s.sx[k]=195; s.sy[k]=S.py; s.cs[k]=110; s.dx[k]=s.dy[k]=0;
    s.places=[{k}];
    s.lay={k,cs:70,items:ids.map(wi=>({wi}))};
    const page=view.sync(true), known=wordsAround(index,s.lay);
    assert.deepEqual(known.map(row=>row.id),member.words);
    assert.ok(known.every(row=>row.text.includes(member.text) && !/[;；、(（]/u.test(row.text)));
    assert.equal(page.count,1);
    assert.equal(page.total,known.length);
    assert.equal(+get('nc-star-word').dataset.word,member.words[0]);
    const picker=get('nc-star-pick');
    if (known.length===1) assert.equal(picker,undefined);
    else {
      assert.deepEqual(picker.children.map(option=>option.textContent),
        known.map(row=>row.text+'　'+row.reading));
      if (known.length>widest) {
        widest=known.length;
        picker.selectedIndex=known.length-1; picker.fire('change');
        assert.equal(+get('nc-star-word').dataset.word,member.words.at(-1));
      }
    }
    links+=known.length; letters++;
  }
  assert.ok(letters>=2000 && links>=13000 && widest>=80);
  view.destroy();
});

test('A short landscape pocket keeps both the family and native picker open to touch',()=>{
  const {get,resize,sync,open,visits,family,S}=scene();
  for (const [w,h,inset] of [[480,320,0],[480,320,20],[568,320,20],[568,375,47]]) {
    const door=[w-236,h-160,162,44];
    resize(w,h,70,inset,[door]); S.chartBar=[60,68,104,44];
    assert.equal(sync().count,1);
    const root=get('nc-star-words'), group=get('nc-star-family'), count=get('nc-star-count');
    const word=get('nc-star-word');
    assert.equal(root.dataset.fit,'tight');
    assert.equal(root.children.length,3);
    assert.ok(!get('nc-star-turn'));
    const left=el=>parseFloat(el.style.left), width=el=>parseFloat(el.style.width);
    const top=el=>parseFloat(el.style.top);
    assert.ok(top(word)>=102+inset && top(word)+50<=top(group));
    assert.ok(left(word)>=56 && left(word)+width(word)<=w/2-44);
    assert.ok(top(group)===top(count) && top(count)+44<=S.py+41);
    assert.ok(width(group)>=44 && left(group)+width(group)<=left(count));
    assert.ok(width(count)>=44 && left(count)+width(count)<=w/2-44);
    const menu=get('nc-star-pick');
    menu.selectedIndex=3; menu.fire('change');
    assert.equal(sync().page,3);
    open(); assert.equal(visits.at(-1).id,3);
    get('nc-star-family').fire('click');
    assert.deepEqual(family.at(-1),{t:'sa',i:0});
  }
});
