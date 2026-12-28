import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calendarPlan, calendarExcerpt } from '../modules/calendar-context.mjs';
import { calendarSlots, calendarView, calendarPress } from '../modules/calendar-display.mjs';
const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
const src=read('../corridor.js');
const fn = (name, from=src) => {
  const pos=from.indexOf('function '+name+'(');
  assert.ok(pos>=0,name);
  return from.slice(pos,from.indexOf('\n}',pos)+2);
};
// the line asks how the reader cuts an article's sentence (modules/dictionary.mjs); here the reader joins nothing
const readerCut=fn('sentenceReaderCut',read('../modules/dictionary.mjs'));
function el(tag, cls, text) {
  return {
    tag, className: cls, text, children:[], dataset:{}, classList:{ toggle(){} },
    addEventListener(){},
    append(...children){ for (const c of children) {this.children.push(c);c.parent=this} },
    remove(){this.parent.children.splice(this.parent.children.indexOf(this),1)},
  };
}
function nodes(o) {return [o,...(o.children||[]).flatMap(nodes)]}
const rt = o=>nodes(o).filter(n=>n.tag==='rt').map(n=>n.children[0].textContent);
const glyphs = o=>nodes(o).map(n=>n.text||'').join('');
const blank=()=>{};
function render(dial, example, opts={}, article=null) {
  const line=el('p',opts.review?'review-cloze':'line');
  const hooks={
    el, calendarPlan, calendarExcerpt, calendarView, calendarSlots,calendarPress,
    D:{ passages: article ? [article] : [] },S:{dials:{kanji:0,furigana:dial}},
    document:{createTextNode:text=>el('text','',text)},
    markTeFormAuxiliaries: blank,markSenseContext:blank,
    sentenceSource:()=>article?{passage:article.id,index:example.start}:null,
    phoneticAnnotationIndices:()=>new Set(),
    displayPairs:t=>t.f,wordRow:p=>el('span','',p.map(t=>t.t).join('')),
    wireReaderWordMenu:blank, installProseWordRoving:blank,
    readerRenderedTokens:()=>[], glossaryCrossRefPlan:()=>null,
    planSafeClozePrompt:(ts,m)=>({cells:ts.map(t=>[m(t)?null:t.s]),annotationIndices:new Set()}),
  };
  const draw=Function(...Object.keys(hooks),readerCut+'\n'+fn('calendarPlanForSentence')+'\n'+fn('renderSentenceTokens')+'\nreturn renderSentenceTokens;')(...Object.values(hooks));
  draw(line,example.tokens,{example,...opts});
  return line;
}
const bank=()=>({sid:3,bank:true,targetOffset:1,tokens:['2009','年','12','月','付'].map(s=>({s,b:s,c:true,f:[{t:s}]}))});
const answer='にせんきゅうねんじゅうにがつづけ';
test('a bank sentence follows one reading across numeral text and distinct kanji doors',()=>{
  const b=bank(),raw=JSON.stringify(b);
  const all=render(2,b);
  assert.equal(glyphs(all),'2009年12月付');
  assert.deepEqual(rt(all),[answer]);
  assert.deepEqual(nodes(all).filter(n=>n.dataset?.proseLabel).map(n=>n.dataset.proseLabel),['年','月','付']);
  for (const dial of [0,1]) {
    const line=render(dial,b);
    assert.deepEqual(rt(line),[]);
    const anchors=nodes(line).filter(n=>n.dataset?.proseLabel);
    const action=calendarPress(anchors[1]);
    assert.equal(action.reading,answer);
    action.reveal();
    assert.deepEqual(rt(line),[answer]);
    assert.equal(calendarPress(anchors[0]).readingVisible(),true);
    action.clearReveal();
    assert.deepEqual(rt(line),[]);
    assert.equal(glyphs(line),'2009年12月付');
  }
  assert.equal(JSON.stringify(b),raw);
});
test('a sealed date member protects the whole answer even when readings are on',()=>{
  const opts={review:true,targetId:'月'};
  const before=render(2,bank(),{...opts,hideTarget:true});
  assert.equal(glyphs(before),'2009年12＿＿＿付');
  assert.deepEqual(rt(before),[]);
  const after=render(2,bank(),opts);
  assert.equal(glyphs(after),'2009年12月付');
  assert.deepEqual(rt(after),[]);
  assert.deepEqual(rt(render(2,bank(),{...opts,targetLive:true})),[answer]);
  assert.deepEqual(rt(render(2,bank(),{hideReadingAnnotations:true})),[]);
});
test('excerpt provenance, full date context and clipping survive the host call',()=>{
  const {tokens}=bank();
  const article={id:'x',tokens,text:'2009年12月付'};
  const ex={passage:'x',start:0,tokens};
  assert.deepEqual(rt(render(2,ex,{},article)),[answer]);
  for (const change of [{start:2,tokens:tokens.slice(2)},{passage:'other'},{start:-1},{start:1}]) {
    assert.deepEqual(rt(render(2,{...ex,...change},{},article)),[]);
  }
});
test('reader shares views and ladder while each original occurrence remains addressable',()=>{
  const reader=src.slice(src.indexOf('const paraBreaks = new Set(p.paras'),src.indexOf('const paraBreaks = new Set(p.paras')+12000);
  assert.match(reader,/calendarSlots\(calendarPlan\(p\), p\.tokens/);
  assert.match(reader,/calendar\.put\(index, rendered, interactive \? span : null\)/);
  assert.match(reader,/readerTokenPainters\.set\(i, repaint\)/);
  assert.match(reader,/span\.dataset\.index = String\(index\)/);
  assert.match(fn('activateWordLadder'),/calendarPress\(anchor\)/);
  assert.match(read('../rooms/motion.css'),/\.calendar-reading .calendar-kana/);
});
test('every calendar dependency travels with build and offline shell',()=>{
  for(const s of [read('../sw.js'),read('../../../scripts/build-corridor-site.mjs')])
    for(const file of ['calendar-display','calendar-context','calendar-readings'])
      assert.ok(s.includes("'modules/"+file+".mjs'"),file);
});
