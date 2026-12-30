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
  assert.equal(line.dataset.sentenceTokens,'');
  return line;
}
const bank=()=>({sid:3,bank:true,targetOffset:1,tokens:['2009','年','12','月','付'].map(s=>({s,b:s,c:true,f:[{t:s}]}))});
const answer='にせんきゅうねんじゅうにがつづけ';

test('prose discovery keeps sentence ownership and still handles adjacent prose',()=>{
  function scan(line) {
    const offered = [];
    const parent = {
      closest:()=>null, matches:()=>false,
      querySelectorAll:()=>[],
    };
    const roots={querySelectorAll:()=>[parent]};
    function leaf(text,seated){
      return {textContent:text,replaceWith:blank,parentElement:{ closest(list){
        if (seated && list.split(',').includes('[data-sentence-tokens]') && line.dataset.sentenceTokens != null) return line;
        return null;
      } }};
    }
    const content=[leaf('隣の文',false),...nodes(line).filter(n=>n.text).map(n=>leaf(n.text,true))];
    const hooks={S:{view:'read'},articleNarration:null,NodeFilter:{SHOW_TEXT:4},
      document:{createTreeWalker:()=>({nextNode(){this.currentNode=content.shift();return !!this.currentNode}}),
        createDocumentFragment:()=>({})},
      appendJapaneseLookup:(_,text)=>offered.push(text)};
    Function(...Object.keys(hooks),'root',fn('enhanceJapaneseProse')+'\n enhanceJapaneseProse(root);')(...Object.values(hooks),roots);
    return offered;
  }
  for(const dial of [0,1,2]) {
    for(const hidden of [false,true]) {
      const ex={tokens:['時計','を','見る'].map(s=>({s,b:s,c:true,f:[{t:s}]}))};
      const line=render(dial,ex,{targetId:'時計',review:hidden,hideTarget:hidden});
      assert.equal(glyphs(line),hidden?'＿＿＿を見る':'時計を見る');
      assert.deepEqual(scan(line),['隣の文']);
      assert.equal(rt(line).length,0);
      assert.equal(nodes(line).filter(n=>n.dataset.proseLabel==='時計').length,0);
      const live=render(dial,ex,{targetId:'時計',targetLive:true});
      assert.equal(nodes(live).filter(n=>n.dataset.proseLabel==='時計').length,1);
      assert.deepEqual(scan(live),['隣の文']);
    }
  }
});
test('a calendar group has one native reading and a balanced independent line box',()=>{
  const line=render(2,bank());
  assert.deepEqual(rt(line),[answer]);
  assert.equal(nodes(line).filter(node=>node.tag==='ruby').length,1);
  const css=read('../rooms/motion.css');
  const box=css.match(/ruby\.calendar-reading\s*\{([^}]*)\}/)[1];
  assert.match(box,/flex-direction:\s*column-reverse/);
  assert.match(box,/vertical-align:\s*text-bottom/);
  assert.match(css,/rt\.hidden-rt\s*\{\s*display:\s*none/);
  for(const hit of css.matchAll(/[^{}]*\.calendar-reading\s*>\s*rt\s*\{([^}]*)\}/g))
    assert.doesNotMatch(hit[1],/display\s*:/);
  for (const dial of [0,1]) assert.deepEqual(rt(render(dial,bank())),[]);
  assert.deepEqual(rt(render(2,bank(),{review:true,targetId:'月',hideTarget:true})),[]);
  assert.match(css,/ruby\.calendar-reading\s*\{[^}]*display:\s*inline-flex/);
  assert.match(css,/\.calendar-reading\s*>\s*rt\s*\{[^}]*margin:\s*0/);
  assert.match(css,/\.calendar-reading .*?\.calendar-kana\s*\{[^}]*text-wrap:\s*balance/);
});
test('the paper edge is outside the prose measure but inside its own box',()=>{
  const css=read('../depth.css');
  assert.match(css,/> p\.sent-reader\s*\{\s*margin-inline:\s*-12px;\s*padding-inline:\s*12px;/);
  assert.match(css,/> p\.sent-reader::before\s*\{[^}]*inset-inline:\s*0;/);
});
