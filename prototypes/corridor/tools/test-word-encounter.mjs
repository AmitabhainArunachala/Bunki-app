// Exercise the mounted sky with the same synthetic controls as the chart tests.
// No browser, local account, saved progress or use of the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { installNightChart } from '../sky/star7/night-chart.mjs';
import { inlayFrame, wordBranches } from '../sky/star7/word-inlay.mjs';
import { makeNightIndex } from '../sky/star7/night-index.mjs';
import { chartAtLevel } from '../sky/star7/chart-shelf.mjs';

const source = readFileSync(new URL('../../../scripts/ci/night-chart.node.mjs', import.meta.url), 'utf8');
const start = source.indexOf('class Element {'), end = source.indexOf('function arrange(');
assert.ok(start >= 0 && end > start);
const { Element, many, one } = runInNewContext(source.slice(start,end) + '\n({Element,many,one})', { assert });

const words = [
  ['脚本','きゃくほん',2,[0,1]], ['足; 脚','あし',5,[2,0]], ['脚注','きゃくちゅう',1,[0]],
  ['脚光','きゃっこう',1,[0]], ['脚立','きゃたつ',1,[0]], ['三脚','さんきゃく',1,[0]],
  ['日本','にほん',5,[4,1]], ['本日','ほんじつ',3,[1,4]], ['原本','げんぽん',0,[1]],
  ['本棚','ほんだな',2,[1]], ['本','ほん',5,[1]], ['一歩','いっぽ',4,[0]],
];
function scene(ja=false) {
  const shadow = {}, calls = [];
  const doc = { querySelector:()=>null, createElement:tag=>new Control(tag,doc),
    defaultView:{getComputedStyle:()=>({fontSize:'33px'})}, body:{} };
  class Control extends Element {
    getRootNode() { return shadow; }
    getBoundingClientRect() { return this.box ?? {left:30,top:50,width:585,height:1266}; }
    focus(o) { shadow.activeElement=this; shadow.last=o; }
  }
  const ui = doc.createElement('div');
  const chars = [...'脚本足語日水手木'];
  const S = { W:390,H:844,foot:56,px:195,py:390,dpr:2,frame:0,look:'night',reduced:false };
  const star = {
    ok:true,hid:new Set([9]),sel:-1,word:-1,con1:-1,face:0,far:false,fzS:0,
    con:chars.map((_,i)=>i),realms:chars.map((mark,i)=>({i,mark,en:mark,ja:mark})),
    cons:chars.map((label,i)=>({i,label,realm:i,nameJa:label,gloss:label,members:[i]})),
    words:chars.map((_,i)=>words.flatMap((row,id)=>row[3].includes(i)?[id]:[])),
    places:[{w:0,letter:0}],
  };
  const W = {
    star,ready:true,lens:'star',studyBand:0,lvl:words.map(w=>w[2]),rdS:words.map(w=>w[1]),
    D:{kanji:chars.map(c=>[c]),words:words.map(([text,r,g,ids])=>[text,r,'',g,ids])},
    starWordKanji:k=>calls.push({k}),starWordOpen:(wi,opts)=>calls.push({wi,opts}),web:{isOpen:()=>false},
  };
  const chart = installNightChart({ W,S,ui,opt:{lang:ja?'ja':'en'} });
  const word = (wi=0,letter=0) => {
    const text = words[wi][0].split('; ').find(s=>s.includes(chars[letter]));
    const glyphs = [...text].map(ch=>({ch,k:chars.indexOf(ch)}));
    const lay = { W:S.W,H:S.H,nar:true,text,wi,glyphs,capY:225,room:{boxes:[]},groups:[
      { k:0,ch:'脚',rdT:'きゃく',glT:'leg',rows:[{wi:2},{wi:1}] },
      { k:1,ch:'本',rdT:'ほん',glT:'book',rows:[{wi:7},{wi:6}] },
    ] };
    return star.wv = {wi,a:1,letter,lay,cap:{w:193,h:90}};
  };
  const get = cls=>one(ui,cls);
  const sync = () => { S.frame++; chart.sync(); return chart.forked; };
  const choose = i => {
    const picker = get('nc-word-picker');
    picker.selectedIndex=i; picker.fire('change');
  };
  const key = (key,el,extra={}) => {
    let prevented=false;
    const handled=chart.key({key,composedPath:()=>[el,ui],preventDefault(){prevented=true;},...extra});
    return [handled,prevented];
  };
  const v=word();
  assert.equal(sync(),v);
  return { doc,ui,S,W,star,chart,shadow,calls,word,v,get,sync,choose,key };
}

test('One invitation, all eligible examples, actual alternate form, level and launch origin',()=>{
  const {ui,get,choose,calls,chart} = scene();
  const root=get('nc-inlay');
  assert.equal(root.dataset.presentation,'encounter');
  assert.equal(root.attrs.lang,'en');
  assert.equal(many(ui,'nc-branch-peers').length,0);
  const expected=[2,1,3,4,5,7,6,8,10];
  const picker=get('nc-word-picker');
  assert.equal(picker.children.length,2);
  assert.deepEqual(Array.from(picker.children,g=>g.label),['脚','本']);
  assert.equal(picker.children.flatMap(g=>g.children).length,expected.length);
  assert.doesNotMatch(picker.textContent,/[;；]|足|本棚|一歩|N0/u);
  const previous=get('nc-branch-peer');
  const [prior,next]=many(ui,'nc-word-turn');
  assert.equal(prior.disabled,true);
  next.click();
  assert.equal(get('nc-branch-word').textContent,'脚');
  prior.click();
  assert.equal(get('nc-branch-word').textContent,'脚注');
  previous.click();
  assert.equal(calls.length,0);
  for (const [i,id] of expected.entries()) {
    choose(i);
    const k=i<5?0:1, text=id===1?'脚':words[id][0];
    assert.equal(many(ui,'nc-branch-head').length,1);
    assert.equal(many(ui,'nc-branch-peer').length,1);
    assert.equal(get('nc-word-picker'),picker);
    assert.equal(prior.disabled,i===0); assert.equal(next.disabled,i===expected.length-1);
    assert.equal(get('nc-branch-head').dataset.kanji,k);
    assert.equal(get('nc-branch-word').textContent,text);
    assert.equal(get('nc-branch-shared').textContent,k?'本':'脚');
    assert.equal(many(ui,'nc-word-level')[0]?.textContent,words[id][2]?'N'+words[id][2]:undefined);
    const peer=get('nc-branch-peer');
    assert.ok(peer.attrs['aria-label'].includes(words[id][1]));
    get('nc-branch-word').box={left:105,top:200,width:90,height:60};
    peer.click();
    assert.deepEqual(calls.at(-1),{wi:id,opts:{letter:k,from:{size:33,x:80,y:120}}});
  }
  previous.click();
  assert.equal(calls.length,expected.length);
  chart.destroy();
  assert.equal(many(ui,'nc-inlay').length,0);
});

test('A letter in the word turns only its own examples and remembers each comparison',()=>{
  const {W,S,chart,ui,v,star,get,calls,sync,key}=scene();
  const place=()=>{
    Object.assign(v.lay,{wy:151,G:75,pitch:82});
    v.lay.glyphs.forEach((g,i)=>g.x=143+82*i);
    sync();
  };
  W.D.words[7][2]='today';
  W.D.words[6][2]='a very long line that would obscure the next control';
  W.glossFix={6:''};
  place();
  const field=chart.letters(v), keys=many(ui,'nc-word-key');
  assert.equal(field.active,0);
  assert.equal(field.keys.size,2);
  assert.deepEqual(Array.from(keys,b=>b.attrs['aria-pressed']),['true','false']);
  assert.match(keys[1].attrs['aria-label'],/本/u);
  assert.equal(keys[1].style.width,'75px');
  assert.equal(chart.focusLetter(4,1),false);
  assert.equal(chart.focusLetter(v.wi,2),false);
  assert.equal(chart.focusLetter(v.wi,1),true);
  assert.equal(field.active,1);
  assert.equal(get('nc-branch-word').textContent,'本日');
  assert.equal(get('nc-word-meaning').textContent,'today');
  assert.match(get('nc-branch-peer').attrs['aria-label'],/today/);
  assert.match(get('nc-word-position').textContent,/1 \/ 4/);
  keys[1].click();
  assert.equal(get('nc-branch-word').textContent,'日本');
  assert.equal(many(ui,'nc-word-meaning').length,0);
  W.glossFix[6]='Japan';
  assert.equal(get('nc-branch-head').dataset.kanji,1);
  assert.equal(v.letter,0);
  assert.deepEqual(calls,[]);
  keys[0].click();
  assert.equal(get('nc-branch-word').textContent,'脚注');
  keys[1].click();
  assert.equal(get('nc-branch-word').textContent,'日本');
  assert.equal(get('nc-branch-shared').textContent,'本');
  assert.equal(get('nc-word-meaning').textContent,'Japan');
  assert.deepEqual(key('Enter',keys[0]),[true,false]);
  assert.deepEqual(key('Escape',keys[0]),[false,false]);
  assert.equal(chart.letters({...v}),null);
  W.studyBand=1;
  assert.equal(chart.focusLetter(0,0),false);
  assert.equal(chart.letters(v),null);
  W.studyBand=0;
  S.paused=true;
  assert.equal(chart.focusLetter(0,0),false);
  sync();S.paused=false;
  assert.equal(many(ui,'nc-word-key').length,0);
  sync();keys[0].click();
  assert.equal(chart.letters(v).active,1);
  star.hid.add(0);
  assert.equal(chart.focusLetter(0,0),false);
  star.hid.delete(0);
  v.a=.9;sync();
  assert.equal(chart.letters(v),null);
  v.a=1;sync();
  chart.destroy();
  assert.equal(chart.focusLetter(0,0),false);
  assert.equal(many(ui,'nc-word-key').length,0);
  assert.equal(calls.length,0);
});

test('Native picker owns dismissal. Arrow movement retains focus and Escape still travels the trail',()=>{
  const {ui,shadow,key,get,calls,star,S,W,sync} = scene(true);
  const peer=get('nc-branch-peer');
  peer.focus();
  assert.equal(get('nc-inlay').attrs.lang,'ja');
  assert.equal(many(ui,'nc-branch-gloss').length,0);
  assert.match(peer.attrs['aria-label'],/言葉を開く/u);
  assert.deepEqual(key('Escape',peer),[false,false]);
  assert.deepEqual(key('Enter',peer),[true,false]);
  assert.deepEqual(key(' ',peer),[true,false]);
  assert.deepEqual(key('ArrowRight',peer,{isComposing:true}),[false,false]);
  assert.deepEqual(key('ArrowRight',peer,{metaKey:true}),[false,false]);
  assert.deepEqual(key('ArrowRight',peer),[true,true]);
  assert.equal(get('nc-branch-word').textContent,'脚');
  assert.equal(shadow.activeElement,get('nc-branch-peer'));
  assert.equal(shadow.last.preventScroll,true);
  const picker=get('nc-word-picker');
  assert.deepEqual(key('ArrowDown',picker),[true,false]);
  assert.deepEqual(key('Escape',picker),[true,false]);
  assert.deepEqual(key('End',get('nc-branch-head')),[true,true]);
  assert.equal(get('nc-branch-word').textContent,'本');
  get('nc-branch-head').click();
  assert.deepEqual(calls,[{k:1}]);
  assert.deepEqual(key('Home',get('nc-branch-head')),[true,true]);
  const saved=get('nc-branch-peer');
  W.studyBand=4;
  saved.click();
  assert.equal(sync(),star.wv);
  saved.click();
  assert.equal(many(ui,'nc-branch-peer').length,0);
  get('nc-word-other').click();
  get('nc-branch-head').click();
  assert.deepEqual(calls,[{k:1},{k:1}]);
  W.studyBand=0; sync();
  const now=get('nc-branch-peer');
  S.paused=true; now.click(); assert.equal(sync(),null);
  assert.equal(get('nc-inlay').hidden,true);
  assert.equal(calls.length,2);
});

test('Back and level preview keep the exact child, example, keyboard focus and reading position per visit',()=>{
  const {get,doc,S,W,shadow,star,word,choose,sync,calls,ui} = scene();
  const original = star.places[0];
  choose(1);
  const peer = get('nc-branch-peer');
  const pane = get('nc-inlay');
  pane.scrollTop = 39;
  peer.focus(); peer.click();
  assert.equal(calls.at(-1).wi,1);
  shadow.activeElement = doc.body;
  star.places.push({w:1,letter:0});
  word(1,0); sync();
  assert.equal(pane.scrollTop,0);
  assert.equal(get('nc-branch-glyph').textContent,'脚');
  assert.equal(many(ui,'nc-word-picker')[0].children.length,1);
  star.places.pop(); word(); sync();
  assert.equal(get('nc-branch-word').textContent,'脚');
  assert.equal(get('nc-branch-peer').dataset.word,1);
  assert.equal(shadow.activeElement,get('nc-branch-peer'));
  assert.equal(pane.scrollTop,39);
  peer.click();
  assert.equal(calls.length,1);
  W.studyBand=5; sync();
  assert.equal(get('nc-branch-word').textContent,'脚');
  assert.equal(get('nc-word-picker').children.flatMap(g=>g.children).length,3);
  choose(1);
  assert.equal(get('nc-branch-word').textContent,'日本');
  assert.equal(get('nc-word-level').textContent,'N5');
  W.studyBand=0; sync();
  assert.equal(get('nc-branch-word').textContent,'脚');
  assert.equal(pane.scrollTop,39);
  W.studyBand=5; sync();
  assert.equal(get('nc-branch-word').textContent,'日本');
  W.studyBand=0; sync();
  get('nc-branch-head').focus(); get('nc-branch-head').click();
  const field=doc.createElement('input');
  shadow.activeElement=field;
  star.wv=null; sync();
  word(); sync();
  assert.equal(shadow.activeElement,field);
  assert.deepEqual(original,{w:0,letter:0});
  star.places=[{w:0,letter:0}];
  word(); sync();
  assert.equal(get('nc-branch-word').textContent,'脚注');
  assert.equal(pane.scrollTop,0);
  S.look='paper'; S.reduced=true; sync();
  assert.equal(pane.dataset.ground,'paper');
  assert.equal(pane.dataset.motion,'still');
});

test('Same-view reflow retains the control and avoids the track, the caption and overlapping clearances',()=>{
  const {v,S,get,shadow,sync,choose,calls} = scene();
  choose(5);
  const head=get('nc-branch-head'), pane=get('nc-inlay');
  assert.equal(head.dataset.kanji,1);
  head.focus();
  pane.scrollTop=27;
  for (const width of [320,390,430,840]) {
    S.W=width;
    sync(); head.click(); assert.equal(calls.length,0);
    const lay = v.lay = {...v.lay,W:width,room:{boxes:[[130,330,60,24],[155,531,84,36],[28,441,28,200]]}};
    v.cap=null;
    assert.equal(sync(),v);
    assert.equal(pane.hidden,false);
    head.click(); assert.equal(calls.length,0);
    v.cap={w:190,h:90};
    assert.equal(sync(),v);
    const frame=inlayFrame(S,v);
    assert.equal(frame.top,358);
    assert.equal(frame.top+frame.height,491);
    assert.equal(pane.dataset.fit,'close');
    assert.equal(parseInt(pane.style.left,10),56);
    assert.equal(parseInt(pane.style.width,10)+56,width-72);
    assert.equal(pane.scrollTop,27);
    assert.equal(get('nc-branch-head'),head);
    assert.equal(shadow.activeElement,head);
    assert.equal(get('nc-branch-word').textContent,'本日');
    assert.equal(lay.W,S.W);
  }
  head.click();
  assert.deepEqual(calls,[{k:1}]);
  v.cap.h=694;
  assert.equal(sync(),null);
  assert.equal(pane.hidden,true);
  head.click();
  assert.equal(calls.length,1);
});

test('The smallest portrait keeps the exact comparison and pointer target across reflow',()=>{
  const {v,S,get,shadow,sync,choose,calls}=scene();
  const root=get('nc-inlay');
  const reflow=(W,H,capY)=>{
    Object.assign(S,{W,H,foot:60});
    v.lay={...v.lay,W,H,capY,room:{boxes:[
      [28,H/2,28,152], [W-25,H-208,25,146], [W-120,H-148,43,22],
    ]}};
    v.cap={w:193,h:68};
    assert.equal(sync(),v);
    assert.equal(root.hidden,false);
  };
  reflow(320,568,259.248);
  assert.equal(root.dataset.rows,'one');
  // Older multi-column callers still require the full strip.
  assert.equal(inlayFrame(S,v),null);
  const short=inlayFrame(S,v,true);
  assert.equal(short.top,334);
  assert.equal(short.height,57);
  choose(5);
  const peer=get('nc-branch-peer');
  peer.focus();
  for (const [w,h,top,rows] of [[375,667,277.608,'two'],[390,844,304,undefined],[320,568,259.248,'one']]) {
    reflow(w,h,top);
    assert.equal(root.dataset.rows,rows);
    assert.equal(get('nc-branch-word').textContent,'本日');
    assert.equal(get('nc-word-picker').selectedIndex,5);
    assert.equal(shadow.activeElement,peer);
    assert.equal(get('nc-branch-peer'),peer);
  }
  get('nc-branch-word').box={left:58,top:345,width:56,height:28};
  peer.click();
  assert.equal(calls.length,1);
  assert.equal(calls[0].wi,7);
  assert.equal(calls[0].opts.letter,1);
  v.cap.h+=4;
  assert.equal(sync(),null);
  assert.equal(root.hidden,true);
  peer.click();
  assert.equal(calls.length,1);
});

test('Current level, hidden words and spelling are rechecked at the last possible instant',()=>{
  const {get,W,star,choose,calls,sync} = scene();
  choose(1);
  const peer=get('nc-branch-peer');
  star.hid.add(1);
  peer.click();
  star.hid.delete(1);
  W.lvl[1]=1;
  peer.click();
  W.lvl[1]=5;
  W.starForm=(id,letter)=>id===1 && letter===0?'足':words[id][0];
  peer.click();
  assert.equal(calls.length,0);
  W.starForm=undefined;
  get('nc-branch-word').box={left:53,top:241,width:30,height:40};
  peer.click();
  assert.equal(calls.length,1);
  W.web.isOpen=()=>true;
  assert.equal(sync(),null);
  peer.click();
  assert.equal(calls.length,1);
});

test('The in-context reading belongs to this spelling. The separate dictionary sense never leaks into the invitation',()=>{
  const {get,v,ui,sync,calls}=scene();
  assert.equal(get('nc-branch-glyph').textContent,'脚');
  assert.equal(many(ui,'nc-branch-gloss').length,0);
  assert.doesNotMatch(get('nc-branch-head').attrs['aria-label'],/leg/);
  assert.doesNotMatch(get('nc-inlay').textContent,/leg|book/);
  assert.match(get('nc-branch-head').attrs['aria-label'],/きゃく/u);
  v.lay={...v.lay,rd:{kind:'plain',whole:'きゃくほん'}};
  sync();
  assert.equal(get('nc-branch-head').textContent,'脚');
  assert.doesNotMatch(get('nc-branch-head').attrs['aria-label'],/きゃく|leg/u);
  get('nc-branch-head').click();
  assert.deepEqual(calls,[{k:0}]);

  const text='情報収集', chars=[...text], members=chars.map((_,i)=>i);
  const index={word:()=>({text,members}),character:id=>({id,text:chars[id],words:[0]})};
  const glyphs=chars.map((ch,k)=>({ch,k}));
  const per=['じょう','ほう','しゅう','しゅう'].map((text,i)=>({i,text}));
  const lay={text,glyphs,rd:{kind:'split',per},groups:glyphs.slice(0,3)};
  const shown=wordBranches(index,{wi:0,lay});
  assert.deepEqual(shown.map(b=>b.reading),per.map(p=>p.text));
});

test('All posted kanji expose the real spellings and exact neighbours of their opened word across all five levels',()=>{
  const data=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'));
  const D=data('../data/share_alike/sky.json'), atlas=data('../sky/star6/sky-stars.json');
  const cons=atlas.constellations.map(group=>({...group,members:[]}));
  const con=atlas.stars.map((star,i)=>{
    if (!star) return -1;
    cons[star[0]].members.push(i);
    return star[0];
  });
  const star={ok:true,con,cons,words:atlas.wordsOf,hid:new Set(atlas.hide),realms:atlas.realms};
  const index=makeNightIndex({star,D,rdS:D.words.map(row=>row[1])});
  const grade=wi=>D.words[wi][3];
  const grades=[1,2,3,4,5].map(level=>chartAtLevel(index,level,grade));
  let count=0, examples=0, alternates=0;
  for (let k=0;k<D.kanji.length;k++) {
    const ch=index.character(k);
    if (!ch?.words.length) continue;
    const [wi,...others]=ch.words;
    const current=index.word(wi,k);
    // Exercise the branch for this glyph in isolation to avoid selecting
    // a more prominent sibling earlier in the original written form.
    const view={wi,letter:k,lay:{text:current.text,glyphs:[{k,ch:ch.text}]}};
    const [branch]=wordBranches(index,view);
    assert.equal(branch.k,k);
    assert.deepEqual(branch.rows.map(r=>r.id),others);
    for (const row of branch.rows) {
      assert.ok(row.text.includes(ch.text) && row.marks.length>0);
      assert.doesNotMatch(row.text,/[;；、(（]/u);
      if (D.words[row.id][0]!==row.text) alternates++;
    }
    for (const [n,subset] of grades.entries()) {
      const [shown]=wordBranches(index,view,subset);
      assert.equal(shown.k,k);
      assert.deepEqual(shown.rows.map(r=>r.id),others.filter(id=>grade(id)===n+1));
    }
    count++; examples+=branch.rows.length;
  }
  assert.ok(count>2000 && examples>11000 && alternates>0);
});
