import test from 'node:test';
import assert from 'node:assert/strict';
import { wordsAround,wordSpace,wordPages,makeStarWords } from '../../prototypes/corridor/sky/star7/star-words.mjs';
const labels=['英語','英字','英和','和英','英文','英訳','英雄','日英','英会話','英語教育','英気','英断','中国','英'];
const words=labels.map((text,id)=>({text,id,reading:id===9?'えいごきょういく':'えいご',members:id===13?[3]:[7]}));
const ids=words.map(x=>x.id);
const index={character:k=>k===7?{id:k,text:'英',ci:9,words:ids}:null,word:i=>words[i],
  families:new Map([[9,{sign:'艹',ja:'くさかんむり',en:'grass',members:[7,8]}]])};
const layout=()=>({k:7,cs:70,items:[2,0,2,1,...ids,700].map(wi=>({wi}))});
test('The word of arrival leads, while duplicates, dangling or unreciprocated links stay out',()=>{
  assert.deepEqual(wordsAround(index,layout()).map(w=>w.id),[2,0,1,3,4,5,6,7,8,9,10,11]);
  assert.deepEqual(wordsAround(index,{...layout(),k:3}),[]);
});
test('Phone rows reserve the trail, tools, focus glyph and bottom tabs',()=>{
  for(const [width,height] of [[320,568],[320,688],[375,740],[390,844],[428,926]]){
    const cy=height*.56;
    const space=wordSpace(width,height,60,cy,46);
    assert.ok(space && space.x>=10 && space.x+space.w<=width-70);
    assert.ok(space.top>=126 && space.pitch>=53 && space.n>=1);
    assert.ok(space.top+space.n*space.pitch<=cy-60);
    assert.ok(space.base+44<=height-60);
    const list=wordsAround(index,layout());
    const pages=wordPages(list,space);
    assert.deepEqual(pages.flat(2),list);
    assert.ok(pages.every(page=>page.length<=space.n));
    for (const row of pages.flat()) if(row.some(w=>w.id===9))assert.equal(row.length,1);
  }
  assert.equal(wordSpace(1280,720,60,420,55),null);
  assert.equal(wordSpace(320,342,60,150,40),null);
  assert.equal(wordSpace(320,640,60,NaN,40),null);
});
class Node {
  constructor(tag,doc) {Object.assign(this,{tag,ownerDocument:doc,children:[],events:{},dataset:{},style:{},attrs:{}})}
  setAttribute(k,v) {this.attrs[k]=v}
  addEventListener(k,v) {this.events[k]=v}
  append(...items){for(const n of items){this.children.push(n);n.parent=this}}
  replaceChildren(...items){this.children=[];this.append(...items)}
  contains(n){return this===n||this.children.some(c=>c.contains(n))}
  remove(){this.parent.children=this.parent.children.filter(c=>c!==this)}
  getBoundingClientRect(){return {left:10,top:40,width:50,height:25}}
  focus(){this.ownerDocument.focus=this}
  click(){this.events.click?.({stopPropagation(){}})}
}
function fixture(){
  const doc={createElement:t=>new Node(t,doc),createElementNS:(ns,t)=>new Node(t,doc),defaultView:{getComputedStyle:()=>({fontSize:'23px'})}};
  const ui=doc.createElement('div');
  const S={W:320,H:688,foot:60,py:385,look:'paper'};
  const st={sel:7,selA:1,fzS:0,far:false,diveZ:0,lay:layout(),sx:{7:160},sy:{7:385},cs:{7:80},dx:{7:0},dy:{7:0},places:[{k:7}]};
  const opened=[],web=[];
  const W={lens:'star',star:st,starWordOpen:(wi,o)=>opened.push([wi,o]),web:{tap:x=>web.push(x)}};
  const view=makeStarWords({S,W,ui,index,ja:false});
  const content=()=>ui.children.find(n=>n.tag==='section')?.children||[];
  const buttons=()=>content().filter(n=>n.dataset.word!==undefined);
  return {W,st,S,view,opened,web,ui,content,buttons};
}
test('Page changes leave one active set, use the real glyph origin, and lose all handlers on teardown',()=>{
  const {view,st,ui,opened,buttons,content,web}=fixture();
  const first=view.sync(true);
  assert.ok(first && first.lay===st.lay);
  assert.equal(first.total,12);assert.equal(first.count,6);assert.equal(buttons().length,6);
  const stale=buttons()[0];assert.equal(view.contains(stale),true);
  assert.equal(view.sync(true),first);assert.equal(buttons()[0],stale);
  content().find(n=>n.className==='nc-star-family').click();
  assert.deepEqual(web,[{t:'sa',i:9}]);
  assert.equal(first.next(),true);stale.click();assert.equal(opened.length,0);
  const second=view.sync(true);assert.equal(second.page,1);
  const word=buttons()[0];word.click();assert.equal(opened[0][0],+word.dataset.word);
  assert.equal(opened[0][1].from.size,23);
  st.wv={};assert.equal(view.sync(true),null);
  word.click();assert.equal(opened.length,1);
  st.wv=null;st.lay=layout();assert.equal(view.sync(true).page,1);
  assert.equal(view.sync(false),null);
  assert.equal(ui.dataset.starWords,undefined);
  st.sel=-1;assert.equal(view.sync(true),null);
  view.destroy();view.destroy();assert.equal(ui.children.length,0);
});
test('Seeing an old glyph or an unowned surface must not enable a tap',()=>{
  const {view,W,st,buttons,opened,S}=fixture();
  view.sync(true);const b=buttons()[0];
  st.sel=42;b.click();assert.equal(opened.length,0);
  st.sel=7;W.lens='sound';assert.equal(view.sync(true),null);
  W.lens='star';S.W=1024;assert.equal(view.sync(true),null);
});

test('The last glowing branch follows the projecting star while the button and keyboard focus stay put',()=>{
  const {st,W,view,content,buttons,ui,S}=fixture();
  const first=view.sync(true),word=buttons()[0];
  word.focus();
  const segment=()=>content().find(e=>e.tag==='svg').children.filter(n=>n.tag==='path').at(-1).attrs.d;
  const point=()=>segment().match(/-?[0-9]+(?:[.][0-9]+)?/g).slice(-2).map(Number);
  assert.ok(point()[0]>=158);
  st.sx[7]=203.3;st.dx[7]=-2;st.sy[7]=401;st.dy[7]=1.7;
  const old=segment();
  assert.equal(view.sync(true),first);
  assert.notEqual(segment(),old);
  assert.ok(Math.abs(point()[0]-201.3)<1);
  assert.ok(Math.abs(point()[1]-(402.7-80*.47))<1);
  assert.equal(buttons()[0],word);
  assert.equal(ui.ownerDocument.focus,word);
  assert.ok(buttons().every(b=>parseFloat(b.style.left)>=56));
  for (const width of [320,375,390,560]) {
    const {x,w}=wordSpace(width,688,60,385,46);
    assert.ok(x>=56 && x+w<=width-70);
  }
  st.sx[7]=0;assert.equal(view.sync(true),null);
  assert.equal(ui.dataset.starWords,undefined);
  assert.equal(W.lens,'star');assert.equal(S.W,320);
});

test('The 48px branches reserve room for descending ink in the Japanese system font', async () => {
  const { readFile }=await import('node:fs/promises');
  const source=await readFile(new URL('../../prototypes/corridor/sky/star7/star-words.mjs',import.meta.url),'utf8');
  const css=source.match(/\.nc-star-label\s*\{([^}]+)\}/u)?.[1]||'';
  // A 23px CJK run occupies up to 30 vertical pixels in a 26.2px line on Chromium/macOS.
  assert.match(css,/padding-(?:bottom|block-end)\s*:\s*3px/u);
  assert.match(css,/font-size\s*:\s*23px/u);
  assert.doesNotMatch(css,/clip|hidden|ellipsis/u);
});

test('A word tying two high stars keeps a usable fork all the way down to one row', () => {
  const { view,st,buttons,ui,opened }=fixture();
  st.sx[7]=190.88;st.sy[7]=330.90;st.cs[7]=43.23;
  const first=view.sync(true);
  assert.equal(first?.total,12);
  assert.ok(first.count>=2);
  assert.ok(buttons().every(b=>parseFloat(b.style.top)+48<=st.sy[7]-st.cs[7]*.5-4));
  const w=buttons()[0];w.focus();
  for(const y of [331,331.6,329.8,330.5]){
    st.sy[7]=y;
    assert.equal(view.sync(true),first);
    assert.equal(buttons()[0],w);
    assert.equal(ui.ownerDocument.focus,w);
  }
  st.sy[7]=238;
  const high=view.sync(true);
  assert.equal(high?.count,2);
  assert.equal(high.total,12);
  assert.ok(buttons().every(b=>parseFloat(b.style.top)+48<=st.sy[7]-st.cs[7]*.5-4));
  w.click();assert.equal(opened.length,0);
  st.sy[7]=169;
  assert.equal(view.sync(true),null);
  assert.equal(ui.dataset.starWords,undefined);
});

test('An invalid projection cannot expose or crash a word fork',()=>{
  const {view,st}=fixture();
  st.sy[7]=Number.NaN;
  assert.equal(view.sync(true),null);
});
