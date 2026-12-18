// Live word layout, spellings, readings and web controls. The small DOM
// reports synthetic CSS measurements. No browser, learner state or timers.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {projectSky} from '../sky/level-sky.mjs';
import {levelCode} from '../modules/learning-level.mjs';

const src = p => readFileSync(new URL('../'+p,import.meta.url),'utf8');
const world=src('sky/star7/sky-world.js'), webSource=src('sky/star6/sky-web.js');
const D=JSON.parse(src('data/share_alike/sky.json')), J=JSON.parse(src('sky/star6/sky-stars.json'));
function between(s,a,b) {
  const i=s.indexOf(a), j=s.indexOf(b,i+a.length);
  assert.ok(i>=0 && j>i,a+' to '+b);
  return s.slice(i,j);
}
const host=between(src('tools/test-level-sky-web.mjs'),'class Element {','for(const width of [320,390,1280])')
  .replace('smooth: () => 1','smooth: (a,b,t)=>Math.max(0,Math.min(1,(t-a)/(b-a)))')
  .replace('window, document, performance,','window, document, performance, CustomEvent,')
  .replace("lang:'en',study:{levelCode},canOpen:()=>false","lang,study:{levelCode},...callbacks")
  .replace('getRootNode(){return root}',[
    'isConnected=true;',
    'dispatchEvent(e){dives.push(e.detail)}',
    'getRootNode(){return root}',
  ].join('\n'));
const line = starts => world.split('\n').find(l=>l.trim().startsWith(starts));
const engine=[
  ...['const kana = (ch)','W.rd = D.words.map','const familyWords =','const HANC =','const WVG ='].map(line),
  between(world,'{ const hid = new Set(J.hide','// (builder 4: a row'),
  between(world,'const cutT =','function keepStarPage('),
  between(world,'function writtenForm7(','function closeSize7('),
  between(world,'const RD_HOLD =','W.readShown = readShown;'),
  between(world,'function wordRead(','function wordCurve('),
  'W.starForm=writtenForm7; W.rdS=D.words.map((_,i)=>readShown(i).whole); wordLayout',
].join('\n');
function scene(lang='en',available=true,source) {
  const dives=[],opens=[],lookups=[],checks=[];
  const callbacks={
    source,
    canOpen(t) {checks.push(t);return available},
    onOpen(t) {opens.push(t)},
    caption(slot,term,reading,live,changed) {
      let requested=false;
      return () => {
        if (!requested && live()) {
          requested=true;
          lookups.push({term,reading,live,reply(text){if (live()) {slot.textContent=text;changed()}}});
        }
      };
    },
  };
  class CustomEvent { constructor(type,data){this.type=type;Object.assign(this,data)} }
  const mounted=vm.runInNewContext(host+'\nsky',{vm,src,levelCode,projectSky,performance,lang,callbacks,dives,CustomEvent})(320,true);
  const {S,W,web,star,ui}=mounted;
  Object.assign(W,{D,lens:'star',fonts:true,wake(){},front:[],readIn:J.readIn,
    byKanji:new Map(D.kanji.map(([ch],k)=>[ch,k])),lvl:D.words.map(w=>w[3])});
  Object.assign(star,{sel:-1,kk:1,fzS:0,far:false,con:[],vHits:[],places:[],word:-1,why:-1});
  const layout=vm.runInNewContext(engine,{D,J,S,W,star,opt:{lang},
    clamp:(n,a,b)=>Math.max(a,Math.min(b,n)),wideOf:(s,px)=>Array.from(s).length*px,LENS:{mr:0}});
  W.fam=star.words;
  function room(w,h) {
    const foot=h<=350?38:56;
    Object.assign(S,{W:w,H:h,px:w/2,py:h*.43,foot,small:w<720,frame:1,
      clear:[[0,44,56,h-44],[w-243,h-foot-(w<=820?110:58),171,44]],
      toolsBox:[w-27,h/2,24,h/2-44]});
  }
  function open(term,ch=term[0]) {
    const wi=D.words.findIndex(r=>r[0]===term);
    assert.ok(wi>=0 && !star.hid.has(wi),term);
    const letter=W.byKanji.get(ch)??-1;
    const v=star.wv={a:1,wi,letter,lay:layout(wi,undefined,letter)};
    W.onWordView(wi);
    const node=ui.children.filter(n=>n.className==='cap wvcap').at(-1);
    const doors=node.find('word-doors'),note=node.find('word-note');
    Object.defineProperty(node,'offsetWidth',{get:()=>parseFloat(node.style.width)});
    node.offsetHeight=68;
    note.clientHeight=24;
    note.scrollHeight=24;
    web.after();
    return {v,wi,node,note,doors,toggle:doors.find('example'),next:doors.find('another'),inside:v.inside};
  }
  function resize(w,h) {
    const v=star.wv;
    room(w,h);v.lay=layout(v.wi,undefined,v.letter);
    web.after();
  }
  room(320,568);
  return {...mounted,dives,opens,lookups,checks,room,open,resize};
}

const targetNames = button=>button.getAttribute('aria-label');
const visible = doors => [...doors.children].filter(n=>!n.hidden);
const position = ({v,node,doors},S) => {
  const lay=v.lay, x=lay.capX??lay.cx, left=x-lay.capW/2;
  assert.equal(node.style.transform,'translate('+left.toFixed(1)+'px,'+lay.capY.toFixed(1)+'px)');
  assert.equal(parseFloat(node.style.width),+lay.capW.toFixed(1));
  assert.equal(parseFloat(node.style.maxHeight),lay.capMaxH);
  assert.ok(lay.capY>lay.wy+lay.G*.5,'word above actions');
  assert.ok(lay.capY+lay.capMaxH<S.H-S.foot);
  assert.ok(lay.capMaxH>=68 && v.cap.h<=lay.capMaxH,'room for the meaning and both actions');
  assert.ok(left>=56 && left+lay.capW<=S.W-54);
  assert.ok(lay.capW>=44*visible(doors).length || doors.hasAttribute('data-paired'));
  for (const [cx,cy,hw,hh] of lay.room.boxes)
    assert.ok(x+lay.capW/2<=cx-hw || left>=cx+hw || lay.capY+v.cap.h<=cy-hh || lay.capY>=cy+hh);
};
for (const lang of ['ja','en']) test('Direct actions stay beside the verified reading across reflows · '+lang,()=>{
  const {S,web,ui,room,open,resize,opens,dives,checks,lookups}=scene(lang);
  for (const [word,reading,ch,term=word] of [
    ['地図','ちず','図'],['英語','えいご','語'],['組織','そしき','組'],
    ['食べる','たべる','食'],['お手伝いさん','おてつだいさん','伝'],['足; 脚','あし','脚','脚'],
  ]) {
    room(320,568);
    const view=open(word,ch),{node,v,doors,inside}=view;
    const [page]=visible(doors);
    const names=lang==='ja'?['辞書','探る']:['Entry','Explore'];
    assert.deepEqual(visible(doors).map(targetNames),names);
    assert.deepEqual(visible(doors).map(b=>b.textContent),names);
    const meaning=lookups.at(-1);
    assert.equal(meaning.term,term);assert.equal(meaning.reading,reading);
    assert.equal(node.getAttribute('aria-label'),term+'、'+reading);
    assert.equal(node.find('mk'),undefined);
    meaning.reply('A verified meaning');
    assert.equal(node.find('gl').textContent,'A verified meaning');
    assert.equal(ui.find('hint').classList.contains('on'),false);
    page.focus();
    for(const [width,height] of [[320,568],[390,844],[568,320],[844,390],[960,634],[1440,900],[320,568]]){
      S.look=width===320?'paper':'night';
      resize(width,height);
      position(view,S);
      assert.equal(doors.getRootNode().activeElement,page);
      assert.equal(view.v.inside,inside);
      assert.equal(visible(doors)[0],page);
      assert.deepEqual(visible(doors).map(targetNames),names);
      assert.deepEqual(visible(doors).map(b=>b.textContent),names);
    }
    page.click();inside.click();
    assert.equal(checks.at(-1).word,term);
    const entry=opens.at(-1),hand=dives.at(-1);
    assert.equal(entry.word,term);assert.equal(entry.reading,reading);assert.ok(entry.current());
    assert.equal(hand.text,term);assert.equal(hand.skyWord.term,term);
    assert.equal(hand.skyWord.reading,reading);assert.equal(hand.skyWord.origin,ch);
    const counts=[opens.length,dives.length];
    web.tap({t:'vv',i:v.wi});
    assert.deepEqual([opens.length,dives.length],counts);
  }
});

test('Late grade-matched examples keep their own source, marked span and controls',()=>{
  const {S,W,web,lookups,open,resize}=scene();
  const view=open('食べる'),{node,note,wi,doors,v,toggle,next}=view;
  const [page,inside]=visible(doors),grade=node.find('grade').textContent;
  assert.ok(toggle.hidden);
  const sources=[0,1,2];
  W.ctx={articles:[['','','','N1'],['','雨の日','','N5'],['','中止','','N5']],
    sentences:[[0,'米を食べます。','I eat rice.'], [1,'パンを食べた。','I ate bread.'], [2,'省く。','Skip.']],
    wordSent:{[wi]:sources},wordSentAt:{[wi]:[[2,4],[3,3],[0,1]]}};
  W.sentSkip={[wi]:[2]};
  W.studyCode='N5';W.studyBand=5;
  web.after();
  const cx=()=>note.find('cx');
  assert.ok(!toggle.hidden && cx().hidden && next.hidden);
  assert.equal(visible(doors).length,3);
  assert.equal(toggle.getAttribute('aria-expanded'),'false');
  assert.equal(cx().children[1].textContent,'食べた');
  assert.match(cx().textContent,/雨の日/);
  cx().offsetTop=24;note.scrollHeight=155;
  toggle.click();web.after();
  assert.equal(doors.getRootNode().activeElement,toggle);
  assert.ok(!next.hidden && !cx().hidden);
  assert.equal(note.tabIndex,0);
  assert.equal(note.scrollTop,24);
  assert.equal(visible(doors).length,4);
  assert.equal(toggle.getAttribute('aria-expanded'),'true');
  position(view,S);
  next.click();web.after();
  assert.match(cx().textContent,/I eat rice/);
  assert.equal(cx().children[1].textContent,'食べます');
  assert.match(cx().textContent,/2 \/ 2/);
  assert.ok(!cx().textContent.includes('Skip'));
  assert.equal(doors.getRootNode().activeElement,next);
  note.scrollTop=68;
  resize(568,320);position(view,S);
  assert.equal(note.scrollTop,68);
  assert.equal(doors.getRootNode().activeElement,next);
  W.studyCode='N1';W.studyBand=1;
  next.click();
  assert.match(cx().textContent,/2 \/ 2/,'old source callback refused before the new frame');
  web.after();
  assert.match(cx().textContent,/I eat rice/);
  assert.match(cx().textContent,/1 \/ 2/);
  assert.equal(visible(doors)[0],page);assert.equal(v.inside,inside);
  assert.equal(node.find('grade').textContent,grade,'the selected word keeps its own level');
  assert.deepEqual(sources,[0,1,2]);
  lookups[0].reply('A lengthy verified definition '.repeat(8));
  assert.equal(v.cap,null);
  web.after();
  assert.equal(node.find('gl').textContent,'A lengthy verified definition '.repeat(8));
  assert.ok(v.cap);
  toggle.click();web.after();
  assert.ok(cx().hidden && next.hidden);
  assert.equal(note.scrollTop,0);
  W.sentSkip={[wi]:[0,1,2]};web.after();
  assert.ok(toggle.hidden && next.hidden);
  assert.deepEqual(visible(doors),[page,inside]);
  assert.equal(doors.getRootNode().activeElement,inside);
});

test('Stale or covered controls and late answers never transfer to another word',()=>{
  const {S,W,star,web,ui,open,lookups,dives,opens}=scene();
  const first=open('地図');
  const [page,inside]=visible(first.doors);
  page.click();inside.click();
  const current=opens[0].current;
  assert.ok(current());
  const stale=()=>{
    page.click(); inside.click(); lookups[0].reply('old');
    assert.equal(lookups[0].live(),false);
    assert.equal(current(),false);
    assert.equal(first.node.find('gl').textContent,'');
    assert.deepEqual([opens.length,dives.length],[1,1]);
  };
  for(const [o,k,val] of [
    [S,'paused',true],[S,'dead',true],[W,'lens','read'],[star,'far',true],[web,'cur',{}],
    [W,'ready',false],[W,'fonts',false],[ui,'querySelector',()=>({open:true})],
    [ui,'ownerDocument',{querySelector:()=>({hidden:false})}],
    [first.v,'capA',.45],[first.node,'isConnected',false],[first.v.lay,'text','図地'],
    [first.v.lay.rd,'whole','ずち'],[first.v.lay.glyphs[0],'ch','語'],[first.v,'inside',null],
  ]){
    const was=o[k];o[k]=val;stale();o[k]=was;
  }
  star.wvOut=star.wv;
  const second=open('英語');
  assert.equal(first.node.inert,true);
  assert.equal(first.node.style.pointerEvents,'none');
  stale();
  star.wvOut=null;
  web.after();stale();
  lookups[1].reply('English');
  assert.equal(second.node.find('gl').textContent,'English');
  assert.equal(second.node.inert,false);
  second.inside.click();
  assert.equal(dives.at(-1).text,'英語');
  const back=open('地図');
  assert.notEqual(back.node,first.node);
  assert.equal(current(),false);
  assert.equal(back.node.find('gl').textContent,'');
  assert.equal(lookups.length,3);
});
test('Reflow respects shifted caption centre, height-only changes and narrow fallback',()=>{
  const {web,open,W}=scene('ja');
  const {node,wi,v,doors,toggle}=open('組織');
  W.ctx={wordSent:{[wi]:[0,1]},sentences:[[-1,'組織'],[-2,'組織']]};
  web.after();
  v.lay.capX=160;web.after();
  assert.ok(node.style.transform.startsWith('translate(72.0px,'));
  const transform=node.style.transform;
  v.lay.capMaxH=72;web.after();
  assert.equal(node.style.transform,transform);
  assert.equal(node.style.maxHeight,'72px');
  v.lay.capMaxH=120;
  v.lay.capW=146;web.after();
  assert.ok(!doors.hasAttribute('data-paired'));
  toggle.click();web.after();
  assert.ok(doors.hasAttribute('data-paired'));
  toggle.click();web.after();
  assert.ok(!doors.hasAttribute('data-paired'));
  assert.match(webSource,/\.word-doors button\s*{[^}]*min-width:44px;min-height:44px/);
  assert.match(webSource,/\.cap\.wvcap \[hidden\]\s*{display:none !important}/);
  assert.match(webSource,/\.word-note \{[^}]*overflow:auto;overscroll-behavior:contain/);
});
test('All bundled spelling alternatives carry only the visible spelling and exact letter',()=>{
  const {open,star,dives,opens}=scene('en');
  let n=0;
  for(const [wi,w] of D.words.entries()) if (!star.hid.has(wi) && /[;；、(（]/u.test(w[0])) {
    for (const letter of w[4]) {
      const ch=D.kanji[letter][0];
      const {v,inside,doors}=open(w[0],ch);
      const text=v.lay.glyphs.map(g=>g.ch).join('');
      visible(doors)[0].click();inside.click();n++;
      assert.equal(opens.at(-1).word,text);
      assert.equal(dives.at(-1).text,text);
      assert.equal(dives.at(-1).skyWord.origin,ch);
      assert.ok(!/[;；、(（]/u.test(text));
    }
  }
  assert.ok(n>=14);assert.equal(dives.length,n);assert.equal(opens.length,n);
});
test('A trail word shows the spelling of that visit and revisits only its saved place',()=>{
  const {W,star,ui,open}=scene('ja');
  const {wi,v}=open('足; 脚','脚');
  const second=open('地図','図');
  star.places=[{k:v.letter},{w:wi,letter:v.letter},{w:second.wi,letter:second.v.letter}];
  star.trail=[v.letter,{w:wi},{w:second.wi}];
  const visits=[];
  W.starWordOpen=(i,o)=>visits.push([i,o.back]);
  W.onStar();
  const trail=ui.find('trail'),crumbs=()=>[...trail.children].filter(n=>n.tagName==='BUTTON');
  assert.deepEqual(crumbs().map(n=>n.textContent),['宙','脚','脚','地図']);
  const visit=crumbs()[2];visit.click();
  assert.deepEqual(visits,[[wi,1]]);
  star.places[1]={w:wi,letter:W.byKanji.get('足')};
  visit.click();
  W.onStar();visit.click();
  assert.deepEqual(visits,[[wi,1]]);
  assert.equal(crumbs()[2].textContent,'足');
});
test('No invented page action or empty example when unavailable',()=>{
  const {open,dives,opens}=scene('ja',false);
  const {doors,inside}=open('英語');
  assert.deepEqual(visible(doors),[inside]);
  inside.click();
  assert.equal(dives.length,1);assert.equal(opens.length,0);
});

for (const lang of ['en','ja']) test('Exact source belongs to the expanded sentence · '+lang, async () => {
  const pending=[], opened=[];
  const source=(request,current)=>new Promise(resolve=>pending.push({request,current,resolve}));
  const route={open(button,resume,attached){opened.push({button,resume,attached});return true}};
  const {W,S,web,open,resize}=scene(lang,true,source);
  const view=open('電車');
  const {node,wi,note,doors,next,toggle}=view;
  const read=()=>node.find('read-source');
  W.ctx={articles:[['a','通学','','N3'],['b','朝の駅','','N5']],
    sentences:[[0,'明日は電車です。'],[1,'𠀀と電車です。'],[-1,'電車の窓です。']],
    wordSent:{[wi]:[0,1,2]},wordSentAt:{[wi]:[[3,2],[2,2],[0,2]]}};
  W.studyCode='N5'; W.studyBand=5;
  web.after();
  assert.equal(pending.length,0);
  toggle.click();web.after();web.after();
  assert.equal(pending.length,1);
  assert.equal(read(),undefined);
  const first=pending.shift();
  assert.equal(first.request.q,1);
  assert.equal(first.request.si,1);
  assert.equal(first.request.from,3);
  assert.equal(first.request.surface,'電車');
  assert.equal(first.request.reading,'でんしゃ');
  assert.equal(node.find('cx').children[1].textContent,'電車');
  next.click();web.after();
  assert.equal(first.current(),false);
  first.resolve(route); await Promise.resolve();
  assert.equal(read(),undefined);
  const second=pending.shift();
  assert.equal(second.request.q,0);
  second.resolve(route); await Promise.resolve();web.after();
  const b=read(),controls=visible(doors);
  assert.ok(b);
  assert.equal(b.textContent,lang==='ja'?'ここから読む':'Read from here');
  assert.match(b.getAttribute('aria-label'),/通学/u);
  assert.equal(controls.length,4);
  assert.equal(doors.getRootNode().activeElement,next,'late proof preserves keyboard focus');
  note.scrollTop=54;b.click();
  const home=opened[0];
  assert.equal(home.button,b);
  S.paused=true;web.after();note.scrollTop=0;
  assert.equal(home.resume(),false);
  S.paused=false;resize(568,320);web.after();
  assert.equal(home.resume(),true);
  assert.equal(read(),b);
  assert.equal(doors.getRootNode().activeElement,b);
  assert.equal(note.scrollTop,54);
  assert.equal(toggle.getAttribute('aria-expanded'),'true');
  assert.deepEqual(visible(doors),controls);
  assert.match(node.find('cx').textContent,/2 \/ 3/u);
  next.click();web.after();b.click();
  assert.equal(opened.length,1);
  assert.equal(home.resume(),false);
  assert.equal(read(),undefined);
  assert.equal(pending.length,0,'external example cannot request a reader body');
  next.click();web.after();
  const late=pending.shift();
  toggle.click();web.after();late.resolve(route);await Promise.resolve();
  assert.equal(read(),undefined);
  assert.equal(late.current(),false);
});

test('One source, missing marks, rejection and stale caption', async () => {
  const asks=[];
  const {W,web,open}=scene('en',true,(request,live)=>new Promise(resolve=>asks.push({request,live,resolve})));
  const {node,wi,toggle,next}=open('電車');
  W.ctx={articles:[['a','電車に乗る']],sentences:[[0,'電車に乗ります。']],wordSent:{[wi]:[0]}};
  web.after();toggle.click();web.after();
  assert.equal(asks.length,0);
  assert.ok(next.hidden && !node.find('read-source'));
  W.ctx={...W.ctx,wordSentAt:{[wi]:[[0,2]]}};
  web.after();assert.equal(asks.length,1);
  asks.shift().resolve(null);await Promise.resolve();web.after();
  assert.ok(!node.find('read-source') && !asks.length);
  toggle.click();toggle.click();web.after();
  const late=asks.shift();
  W.ctx.wordSentAt[wi][0][0]=1;
  assert.equal(late.live(),false);
  late.resolve({open:()=>assert.fail('late answer')});await Promise.resolve();web.after();
  assert.ok(!node.find('read-source'));
  W.ctx={...W.ctx,wordSentAt:{[wi]:[[0,2]]}};
  web.after();
  const correct=asks.shift();
  correct.resolve({open:()=>true});await Promise.resolve();web.after();
  assert.ok(node.find('read-source') && next.hidden);
  assert.equal(toggle.getAttribute('aria-expanded'),'true');
});

function emptySkyShelf() {
  return {wordSent:{},wordSentAt:{},articles:[['article-a','森の道','','N3']],sentences:[]};
}
function shelfProof(open,visible=()=>true) {
  return {preview:{title:'森の道',level:'N3',sentence:'私は木の下で休みました。',surface:'木',from:2,
    valid:visible,published:visible},open};
}
const shelfReply = async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); };

for (const lang of ['en','ja']) test('A shelf line appears only on request and survives exact Back · '+lang,async()=>{
  const asks=[],opened=[];
  const {W,S,web,open,resize}=scene(lang,true,(request,live)=>new Promise(resolve=>asks.push({request,live,resolve})));
  const view=open('木'),{wi,node,toggle,note,inside,doors}=view;
  assert.equal(asks.length,0);
  W.studyCode='N3';W.studyBand=3;
  W.ctx=emptySkyShelf();
  S.paused=true;web.after();assert.equal(asks.length,0);
  S.paused=false;web.after();web.after();
  assert.ok(toggle.hidden);
  assert.equal(asks.length,1);
  const first=asks[0];
  assert.deepEqual([first.request.shelf,first.request.wi,first.request.form,first.request.reading,first.request.code],
    [true,wi,'木','き','N3']);
  W.studyCode='N1';W.studyBand=1;web.after();
  assert.equal(first.live(),false);
  first.resolve(shelfProof(()=>assert.fail('late grade')));await shelfReply();
  assert.ok(toggle.hidden);
  inside.focus();
  let visible=true;
  asks[1].resolve(shelfProof((button,resume,attached)=>{opened.push({button,resume,attached});return true},()=>visible));
  await shelfReply();web.after();
  assert.equal(asks.length,2);
  assert.equal(toggle.hidden,false);
  assert.equal(toggle.textContent,lang==='ja'?'本文':'In text');
  assert.match(toggle.getAttribute('aria-label'),/木/u);
  assert.equal(doors.getRootNode().activeElement,inside);
  assert.equal(note.textContent.includes('私は木'),false);
  toggle.click();web.after();web.after();
  assert.equal(asks.length,2,'a verified shelf line reuses the same route');
  const box=node.find('cx'),b=node.find('read-source');
  assert.equal(box.children[1].textContent,'木');
  assert.ok(box.textContent.startsWith('私は木の下で休みました。森の道　N3'));
  assert.equal(b.textContent,lang==='ja'?'ここから読む':'Read from here');
  note.scrollTop=49;b.click();
  assert.equal(opened.length,1);
  S.paused=true;web.after();note.scrollTop=0;
  assert.equal(opened[0].resume(),false);
  S.paused=false;resize(568,320);
  assert.equal(opened[0].resume(),true);
  assert.equal(doors.getRootNode().activeElement,b);
  assert.equal(note.scrollTop,49);
  toggle.click();web.after();b.click();
  assert.equal(opened.length,1);
  assert.ok(!node.find('read-source')&&!note.textContent.includes('私は木'));
  toggle.click();web.after();
  const next=node.find('read-source');assert.ok(next&&next!==b);
  next.focus();visible=false;web.after();
  assert.equal(doors.getRootNode().activeElement,inside);
  next.click();
  assert.equal(opened.length,1);
  assert.ok(toggle.hidden&&!node.find('read-source'));
  assert.equal(note.textContent.includes('私は木'),false);
  assert.equal(asks.length,2);
});

test('Closed, hidden or replaced words never borrow a late shelf line',async()=>{
  const asks=[];
  const {W,S,web,open,star}=scene('en',true,(request,live)=>new Promise(resolve=>asks.push({request,live,resolve})));
  const {wi,toggle,node}=open('木');
  W.ctx=emptySkyShelf();
  W.sentSkip={[wi]:[1]};web.after();
  assert.equal(asks.length,0);
  W.sentSkip={};star.hid.add(wi);web.after();assert.equal(asks.length,0);
  star.hid.delete(wi);W.ctx={...W.ctx,wordSent:{[wi]:[]}};web.after();assert.equal(asks.length,0);
  W.ctx=emptySkyShelf();web.after();assert.equal(asks.length,1);
  S.paused=true;web.after();assert.equal(asks[0].live(),false);
  asks[0].resolve(shelfProof(()=>assert.fail()));await shelfReply();
  S.paused=false;web.after();assert.equal(asks.length,2);
  open('地図');
  assert.equal(asks[1].live(),false);
  asks[1].resolve(shelfProof(()=>assert.fail()));await shelfReply();web.after();
  assert.ok(toggle.hidden&&!node.find('read-source'));
  const last=asks.length;
  asks.at(-1).resolve(null);await shelfReply();web.after();web.after();
  assert.equal(asks.length,last,'no frame-by-frame retries on unproved words');
});

test('An authored link arriving during a shelf read always wins',async()=>{
  const asks=[];
  const {W,web,open}=scene('en',true,(request,live)=>new Promise(resolve=>asks.push({request,live,resolve})));
  const {wi,toggle,node}=open('木');
  W.ctx=emptySkyShelf();web.after();
  assert.equal(asks.length,1);
  W.ctx.sentences=[[-1,'木が育ちます。']];
  W.ctx.wordSent[wi]=[0];W.ctx.wordSentAt[wi]=[[0,1]];
  web.after();
  assert.equal(asks[0].live(),false);
  asks[0].resolve(shelfProof(()=>assert.fail()));await shelfReply();web.after();
  assert.equal(toggle.textContent,'Example');
  toggle.click();web.after();
  assert.ok(node.find('cx').textContent.startsWith('木が育ちます。'));
  assert.ok(!node.find('read-source'));assert.equal(asks.length,1);
});
