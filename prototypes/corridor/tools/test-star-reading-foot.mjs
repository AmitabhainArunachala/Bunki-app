// The live star web, page layout and stepping logic, using only the existing
// in-memory DOM and published vocabulary. No browser, data writes or timers.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {projectSky} from '../sky/level-sky.mjs';
import {levelCode} from '../modules/learning-level.mjs';

const src=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const webSource=src('sky/star6/sky-web.js'), world=src('sky/star7/sky-world.js');
const D=JSON.parse(src('data/share_alike/sky.json'));
const J=JSON.parse(src('sky/star6/sky-stars.json'));
function between(code,a,b){
  const i=code.indexOf(a),j=code.indexOf(b,i+1);
  assert.ok(i>=0 && j>i,a);
  return code.slice(i,j);
}
const scaffold=between(src('tools/test-level-sky-web.mjs'),'class Element {','for(const width of [320,390,1280])')
  .replace("lang:'en',study:",'lang,study:');
const live=[
  between(world,'const familyWords =',';')+';',
  between(world,'const AN = {',"/** The touched star's ring"),
  between(world,'W.starMore =','W.starAway ='),
  'starLayout',
].join('\n');
function mount(width=1280,height=850,lang='en',real=''){
  const scene=vm.runInNewContext(scaffold+'\nsky',{vm,src,levelCode,projectSky,lang,performance})(width,true);
  const {W,S,star,web,ui}=scene;
  Object.assign(W,{lens:'star',fonts:true,wake(){}});
  let k=0;
  if(real){
    k=D.kanji.findIndex(row=>row[0]===real);assert.ok(k>=0);
    W.D=D;W.lvl=D.words.map(row=>row[3]);W.rd=D.words.map(row=>row[1]);
    vm.runInNewContext(between(world,'{ const hid = new Set(J.hide','// (builder 4: a row'),{star,W,J});
    W.fam=star.homed=star.words;
    // The small host has no radical atlas. Supply one synthetic group for
    // this character. Its glyph, parts and words remain the bundled records.
    const group={...W.radicalOrder().groups[0],chars:[k],words:star.words[k],key:real};
    W.radicalOrder=()=>({groups:[group],groupOfK:{[k]:0}});
    W.radPart[k]=-1;W.byKanji=new Map(D.kanji.map(([ch],i)=>[ch,i]));
  }
  W.rdS=W.rd;
  Object.assign(star,{sel:k,selA:1,kk:1,word:-1,why:-1,fzS:0,far:false,con:[],pHits:[],
    trail:[k],places:[{k,open:1,parts:false}]});
  const layout=vm.runInNewContext(live,{star,W,S,opt:{lang},
    kanjiSay:()=>null,wideOf:(s,px)=>Array.from(s).length*px,
    clamp:(x,l,r)=>Math.max(l,Math.min(r,x))});
  const draw=()=>web.after();
  const resize=(w,h,foot=60)=>{
    Object.assign(S,{W:w,H:h,small:w<720,px:w/2,py:h*(w<720?.56:.43),foot,
      clear:[[0,110,56,h-110],[w-262,h-foot-(w<=820?110:58),190,44]],
      toolsBox:[w-29,h/2,25,h/2-42]});
    const page=star.lay?.open||1;
    star.lay=layout(k,-1);
    star.lay.open=Math.min(page,star.lay.steps);
    draw();
  };
  resize(width,height);
  const row=ui.find('star-reading-foot');
  assert.ok(row);
  const [letter,prev,count,next,parts]=row.children;
  const focus=()=>row.getRootNode().activeElement;
  return {...scene,k,row,letter,prev,count,next,parts,focus,resize,layout,draw};
}
const attr=(node,name)=>node.getAttribute('aria-'+name);
const num=s=>parseFloat(s);
function room({S,row}){
  const left=num(row.style.left),width=num(row.style.width);
  assert.ok(left>=56 && left+width<=S.W-70);
  const top=S.H-S.foot-58;
  for(const [l,t,w,h] of S.clear){
    assert.ok(l+w<=left||l>=left+width||t+h<=top||t>=top+48,'host control intersects the row');
  }
  const [x,y,rx,ry]=S.toolsBox;
  assert.ok(x+rx<=left||x-rx>=left+width||y+ry<=top||y-ry>=top+48);
  let used=0;
  for(const n of row.children.filter(n=>!n.hidden)){
    const w=num(n.style.width??'44px');
    if(n.tagName==='BUTTON')assert.ok(w>=44);
    used+=w;
  }
  assert.ok(used<=width,used+' exceeds '+width);
}
test('Native pages reflect the selected kanji and hold both position and focus',()=>{
  const m=mount(),{W,star,row,prev,next,count,focus,ui,draw}=m;
  room(m);
  assert.equal(ui.find('hint').classList.contains('on'),false);
  assert.equal(attr(prev,'disabled'),'true');
  assert.equal(count.textContent,'1–2 of 30');
  const seat=row.style.left;
  next.click();draw();
  assert.equal(star.lay.open,2);assert.equal(count.textContent,'3–4 of 30');
  assert.equal(focus(),next);assert.strictEqual(ui.find('star-reading-foot'),row);
  const arrow=key=>row.handlers.keydown({key,preventDefault(){},stopPropagation(){}});
  arrow('ArrowLeft');assert.equal(star.lay.open,1);
  arrow('ArrowRight');assert.equal(star.lay.open,2);
  assert.equal(focus(),next);
  for(let n=2;n<=star.lay.steps;n++)next.click();
  assert.equal(attr(next,'disabled'),'true');assert.equal(focus(),next);
  assert.equal(count.textContent,'29–30 of 30');assert.equal(row.style.left,seat);
  prev.click();assert.equal(count.textContent,'27–28 of 30');
  assert.equal(W.starMore(),true);draw();assert.equal(count.textContent,'29–30 of 30');
});
test('Opening the kanji takes one press, returning reaches the original page and button',()=>{
  const {web,letter,next,visits,star,row,ui,focus,draw}=mount();
  next.click();const page=star.lay.open;
  letter.click();assert.equal(web.cur.kind,'k');assert.equal(web.cur.id,0);
  assert.equal(row.hidden,true);assert.equal(visits.at(-1).label,'雨');
  assert.ok(ui.find('sky-hand').contains(focus()));
  web.close();draw();
  assert.equal(row.hidden,false);assert.equal(star.lay.open,page);assert.equal(focus(),letter);
  next.click();assert.equal(star.lay.open,page+1);
  letter.click();const elsewhere=ui.find('tools');elsewhere.focus();web.close();draw();
  assert.equal(focus(),elsewhere);
});

for (const lang of ['ja','en']) test('Bundled 明 has real parts, paging and a stable switch in '+lang,()=>{
  const m=mount(1280,850,lang,'明');
  const {row,count,next,parts,letter,prev,star,focus,draw}=m;
  assert.deepEqual(Array.from(star.lay.pts,part=>part.ch),['日','月']);
  assert.equal(star.lay.items.length,29);assert.equal(star.lay.steps,15);
  assert.equal(row.lang,lang);
  assert.equal(attr(letter,'label'),lang==='ja'?'明を開く':'Open 明');
  assert.equal(attr(next,'label'),lang==='ja'?'次の言葉':'Next words');
  assert.equal(attr(prev,'label'),lang==='ja'?'前の言葉':'Previous words');
  assert.equal(attr(count,'label'),lang==='ja'?'29語中、1〜2語目':'1–2 of 29 words');
  assert.equal(parts.hidden,false);assert.equal(parts.textContent,lang==='ja'?'構成':'Parts');
  parts.click();assert.equal(star.places.at(-1).parts,true);
  assert.equal(parts.textContent,lang==='ja'?'読み':'Readings');
  assert.equal(focus(),parts);assert.equal(star.lay.open,1);
  const a=row.style.left,b=parts.style.width;
  for(let page=1;page<=15;page++){
    assert.equal(star.lay.open,page);
    const start=2*page-1,end=Math.min(start+1,29);
    const span=start===end?String(start):start+'–'+end;
    assert.equal(count.textContent,span+(lang==='ja'?' / ':' of ')+'29');
    assert.equal(star.places.at(-1).parts,true);
    assert.equal(row.style.left,a);assert.equal(parts.style.width,b);
    m.S.clear=m.S.clear.map(box=>box.slice());draw();room(m);
    next.click();
  }
  assert.equal(star.lay.open,15);assert.equal(focus(),next);
  parts.click();assert.equal(star.places.at(-1).parts,false);
  assert.equal(focus(),parts);assert.equal(star.lay.open,15);
});

test('The native row uses canonical indexes from each graded list, including a direct visit',()=>{
  const {W,star,k,count,draw,layout}=mount(1280,850,'en','明');
  for (const [band,total] of [[1,7],[2,4],[3,10],[4,1],[5,3]]){
    W.studyBand=band;W.studyCode='N'+band;
    star.study=projectSky(star,W.lvl,W.studyCode);
    star.lay=layout(k,-1);W.onStar();draw();
    assert.equal(star.lay.items.length,total);
    assert.ok(star.lay.items.every(i=>W.lvl[i.wi]===band));
    assert.equal(count.textContent,total>2?'1–2 of '+total:'1 word');
  }
  const via=star.words[k].find(i=>W.lvl[i]===1);star.lay=layout(k,via);draw();
  assert.equal(star.lay.via,via);
  assert.equal(count.textContent,'1–2 of 3');
  assert.ok(star.lay.items.every(i=>W.lvl[i.wi]===5));
  const eligible=star.study.words[k].at(-1);
  star.lay=layout(k,eligible);draw();
  assert.equal(star.lay.items[0].wi,eligible);
  assert.equal(count.textContent,'1–2 of 3');
});
for(const lang of ['en','ja'])test('A small phone retains even a single graded word in '+lang,()=>{
  const m=mount(320,568,lang,'明'),{W,star,k,layout,draw,count,next,prev,ui}=m;
  const announcement=ui.find('say'),spoken=[];
  Object.defineProperty(announcement,'textContent',{get:()=>spoken.at(-1),set:text=>spoken.push(text)});
  W.onStar();draw();assert.equal(spoken.length,1);
  next.click();draw();
  assert.equal(count.textContent,'2/29');
  assert.equal(attr(count,'label'),lang==='ja'?'29語中、2語目':'2 of 29 words');
  assert.equal(spoken.length,1,'turning a page must not repeat the full announcement');
  W.studyBand=4;W.studyCode='N4';star.study=projectSky(star,W.lvl,W.studyCode);
  star.lay=layout(k,-1);W.onStar();draw();room(m);
  assert.equal(spoken.length,2,'a different family size must still be announced');
  assert.equal(count.hidden,false);assert.equal(count.textContent,lang==='ja'?'1語':'1 word');
  assert.ok(next.hidden && prev.hidden);
  star.lay=layout(k,-1);W.onStar();draw();
  assert.equal(spoken.length,3,'an explicit return to the same kanji still speaks');
});
for(const lang of ['en','ja'])test('語 at N4 offers the real child and no substitute examples in '+lang,()=>{
  for(const w of [320,390,1280]){
    const m=mount(w,w===320?568:844,lang,'語');
    const {W,star,k,row,count,next,prev,letter,layout,draw,web}=m;
    assert.equal(star.words[k].length,27);
    W.studyBand=4;W.studyCode='N4';star.study=projectSky(star,W.lvl,'N4');
    assert.equal(star.study.words[k].length,0);
    star.lay=layout(k,star.words[k][0]);W.onStar();draw();room(m);
    assert.equal(row.hidden,false);assert.equal(count.hidden,false);
    assert.equal(star.lay.items.length,0);assert.equal(count.textContent,lang==='ja'?'N4の言葉なし':'No N4 words');
    assert.equal(prev.hidden,true);assert.equal(next.hidden,true);
    letter.click();assert.equal(web.cur.kind,'k');assert.equal(web.cur.id,k);
    assert.equal([...web.items.values()].filter(item=>item.kind==='w').length,0);
    web.close();draw();assert.equal(count.hidden,false);assert.equal(star.lay.items.length,0);
  }
});

test('Empty pages are skipped, unplaced words never acquire a false index or a turn',()=>{
  const {W,star,row,count,next,prev,letter,parts,draw}=mount();
  star.lay={...star.lay,open:1,steps:4,items:[
    {placed:true,step:0},{placed:false,step:0},{placed:false,step:1},
    {placed:true,step:2},{placed:true,step:2},{placed:false,step:3},
  ]};
  draw();assert.equal(count.textContent,'1 of 6');
  next.click();assert.equal(count.textContent,'4–5 of 6');
  assert.equal(star.lay.open,3);assert.equal(attr(next,'disabled'),'true');
  prev.click();assert.equal(star.lay.open,1);
  star.lay={...star.lay,items:[]};draw();
  assert.equal(count.hidden,true);assert.equal(next.hidden,true);assert.equal(prev.hidden,true);
  assert.equal(parts.hidden,true);assert.equal(row.hidden,false);assert.equal(letter.hidden??false,false);
  letter.click();assert.equal(W.web.cur.kind,'k');
});
test('Turning, resizing and refitting respect the rail, the tools, the held glyph and the Kyoto door',()=>{
  const m=mount(1280,850,'ja','明'),{row,parts,next,letter,resize,focus,draw}=m;
  parts.focus();resize(320,568);
  assert.equal(focus(),letter);assert.equal(parts.hidden,true);
  for(const [w,h] of [[320,568],[375,720],[390,844],[430,932],[600,850],[688,320],[780,385],[820,600],[821,600],[910,600],[960,670],[1440,900]]){
    resize(w,h);room(m);assert.equal(row.hidden,false);assert.ok(!letter.hidden&&!next.hidden);
    assert.ok(letter.textContent.includes('開く'));
    const box=[row.style.left,row.style.width];
    next.click();room(m);assert.deepEqual([row.style.left,row.style.width],box);
    assert.equal(focus(),next);
    if(w===688){
      assert.ok(num(row.style.left)+num(row.style.width)<m.S.px-44||num(row.style.left)>m.S.px+44);
      assert.equal(parts.hidden,true);
    }
    for(const look of ['paper','yoru']){m.S.look=look;draw();room(m);}
  }
  m.S.clear=[[0,0,m.S.W,m.S.H]];draw();assert.equal(row.hidden,true);
  m.S.clear=[];draw();assert.equal(row.hidden,false);
});
test('No duplicate controls over a pending handoff, word, child or overlay',()=>{
  const {W,star,row,web,next,draw,ui,S}=mount(390);
  const unchanged=star.lay.open;
  for(const overlay of [{enteringWords:true},{fanned:{lay:star.lay}},{forked:{}},{ready:true}]){
    W.nightChart=overlay;draw();assert.equal(row.hidden,true);
    next.click();assert.equal(star.lay.open,unchanged);
    W.nightChart=null;draw();assert.equal(row.hidden,false);
  }
  for(const [key,value] of [['word',2],['why',2],['wv',{lay:{groups:[]}}],['diveZ',1],['far',true],['selA',.3]]){
    const old=star[key];star[key]=value;draw();assert.equal(row.hidden,true,key);
    next.click();assert.equal(star.lay.open,unchanged);
    star[key]=old;draw();assert.equal(row.hidden,false);
  }
  S.paused=true;draw();assert.equal(row.hidden,true);S.paused=false;draw();
  const query=ui.querySelector;
  ui.querySelector=()=>({});S.clear=S.clear.slice();draw();assert.equal(row.hidden,true);
  ui.querySelector=query;draw();assert.equal(row.hidden,false);
  web.open('k',0);assert.equal(web.readingFoot.sync(),false);assert.equal(row.hidden,true);
  web.close();draw();assert.equal(row.hidden,false);
});
test('A press cannot act on a replacement, even at the same page and kanji',()=>{
  const {W,star,k,layout,ui,letter,next,web,draw}=mount();
  const down={button:0,stopPropagation(){}},click={detail:1,stopPropagation(){}};
  next.handlers.pointerdown(down);star.lay=layout(k,-1);draw();next.handlers.click(click);
  assert.equal(star.lay.open,1);
  next.handlers.pointerdown(down);next.handlers.pointercancel();next.handlers.click(click);
  assert.equal(star.lay.open,1);
  next.handlers.pointerdown(down);next.handlers.click(click);assert.equal(star.lay.open,2);
  letter.handlers.pointerdown(down);W.studyBand=5;letter.handlers.click(click);
  assert.equal(web.cur,null);
  W.studyBand=0;draw();
  letter.handlers.pointerdown(down);ui.querySelector=()=>({});letter.handlers.click(click);
  assert.equal(web.cur,null);
});
test('Native handlers keep keyboard and touch ownership without suppressing Escape',()=>{
  const gate=between(world,'const control = e.composedPath',"if (e.key === 'Escape')");
  const button={closest:q=>q==='.star-reading-foot'};
  const check=vm.runInNewContext('(e,wrap)=>{'+gate+'return true}');
  for(const key of [' ','Enter','ArrowRight','ArrowLeft','Home','End','Escape']){
    const e={key,composedPath:()=>[button]};
    assert.equal(check(e,{contains:b=>b===button}),key==='Escape'?true:undefined);
    assert.equal(check(e,{contains:()=>false}),true);
  }
  assert.match(webSource,/\.star-reading-foot button \{[^}]*min-width:44px; min-height:44px/);
  assert.match(webSource,/\.star-reading-foot button:focus-visible \{outline:2px/);
  assert.match(webSource,/\.star-reading-foot \{[^}]*--sky-foot,0px\) \+ 10px\); height:48px/);
  assert.match(webSource,/\.star-reading-foot \.letter\[data-short\] b \{font-size:22px/);
});
test('No new controls in the legacy sky. The original reading survives without starPage',()=>{
  const {W,row,draw,ui}=mount();
  W.starPage=undefined;draw();
  assert.equal(row.hidden,true);
  const hint=ui.children.find(c=>c.className?.startsWith('hint on'));
  assert.ok(hint?.textContent.includes('雨'));
});
