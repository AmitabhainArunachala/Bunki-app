// Exercise the shipped Word, Detail and Living return handlers offline.
// Only public word spellings are read. Grade membership and controls are synthetic.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { buildPosterData } from '../../prototypes/corridor/poster/poster-data.mjs';
import { gradesFor } from '../../prototypes/corridor/modules/learning-level.mjs';

const read = file => readFileSync(new URL('../../prototypes/corridor/' + file, import.meta.url), 'utf8');
const app = read('poster/poster-app.mjs'), css = read('poster/poster.css');
const terms = JSON.parse(read('data/share_alike/words.json')).words;
const words = Object.fromEntries(['沸騰','組織','受け取る','時々','地図'].map(w => [w, terms[w]]));
// Keep a non-default homograph reading as a discriminator against re-lookup.
words.上手 = {w:'上手', r:'うわて', g:'upper hand', jlpt:2, k:['上','手']};
const kanji = Object.fromEntries(Object.values(words).flatMap(w => w.k.map((c,i) =>
  [c,{ c, kk:i ? '4級' : '10級', kr:2, st:8, m:c, on:[], kun:[], parts:[] }])));
const data = buildPosterData({getAllWords:() => words, getAllKanji:() => kanji});
const block = (left, right) => {
  const start = app.indexOf(left), end = app.indexOf(right, start+left.length);
  assert.ok(start >= 0 && end > start, left);
  return app.slice(start,end);
};
const functions = ['makeWallSnapshot','restoreWallSnapshot','copyWordFocus','clearWordFocus','clearWordFocusDom',
  'captureWallSnapshot','wallOrigin','setWordFocus','showDetail','buildWordFocusDom','applyStudyLevel',
  'needsExactLayout','effectiveScope','activePool','syncCompatFilter','focusedLayout','clearAcHits','applyAcHit'];
const source = [
  ...functions.map(n => block('  function ' + n + '(', '\n  }') + '\n  }'),
  ...['wordMapKey','setWordTrail','backToWord'].filter(n => app.includes('  function '+n+'('))
    .map(n => block('  function ' + n + '(', '\n  }') + '\n  }'),
  block('  // === MAIN UI DELEGATION', "  document.addEventListener('click'"),
  block('  // Keyboard Studio Shortcuts', "  window.addEventListener('resize'"),
].join('\n');

function wall(english, fullscreen, width = 320) {
  const noop = () => {}, nodes = new Map(), actions = new Map(), frames = [], calls = [];
  const doc = { body:{classList:{contains:() => english},dataset:{view:'drift'}},
    createElement:t => new Node(t), getElementById:() => null, querySelector:() => null,
    documentElement:{removeAttribute:noop,setAttribute:noop} };
  class Node {
    constructor(t) { this.tagName = t.toUpperCase(); }
    dataset={}; style={}; kids=[]; scrollTop=0; value=''; text=''; active=new Set();
    classList={ add:c=>this.active.add(c), remove:c=>this.active.delete(c), contains:c=>this.active.has(c),
      toggle:(c,on)=>on ? this.active.add(c) : this.active.delete(c) };
    set textContent(text) { this.text = text; for(const k of this.kids) if(typeof k!=='string') k.parent=null; this.kids=[]; }
    get textContent() { return this.text + this.kids.map(k=>typeof k==='string'? k:k.textContent).join(''); }
    set innerHTML(v) { this.textContent=v; }
    get isConnected(){ return this.main || !!this.parent?.isConnected; }
    getClientRects(){ return this.isConnected ? [{}] : []; }
    getBoundingClientRect(){ return {top:15,bottom:65}; }
    closest(q){return q==='[data-act]' && this.dataset.act ? this : null;}
    setAttribute(k,v){this[k]=v;}
    addEventListener(k,fn){this[k]=fn;}
    append(...kids){for(const k of kids) if(typeof k!=='string') k.parent=this;this.kids.push(...kids);}
    replaceChildren(...kids){this.textContent='';this.append(...kids);}
    querySelectorAll(q){return this.kids.flatMap(k=>typeof k==='string'?[]:
      [...(k.className?.split(' ').includes(q.slice(1))?[k]:[]),...k.querySelectorAll(q)]);}
    querySelector(q){return this.querySelectorAll(q)[0];}
    blur(){}
    focus(o){assert.equal(o.preventScroll,true);doc.activeElement=this;}
  }
  const get=(map,key)=>{ if(!map.has(key))map.set(key,Object.assign(new Node('button'),{main:true})); return map.get(key); };
  const el = k=>get(nodes,k), act=k=>Object.assign(get(actions,k),{dataset:{act:k}});
  const root={dataset:{},classList:new Node("main").classList,contains:n=>n.isConnected, querySelectorAll:()=>[],addEventListener(k,f){this[k]=f;},
    querySelector(q){const name=q.match(/data-act="([^"]+)"/u)?.[1];return name?act(name):null;}};
  const state={open:true,wallEpoch:2,selectedChar:null,studyMarks:false,filters:[],fullscreen,corpusScope:'all',
    sheetMode:'wall',scaleBy:'freq',orderBy:'grade',filterMode:'isolate',searchMode:'all',colorBy:'mono'};
  const canvas={width,height:345}, camera={x:13,y:177,zoom:2.76};
  const canvasEngine={canvas,getVisibleCount:()=>48,getCamera:()=>({...camera}),
    setCamera:c=>calls.push(['camera',c]),frameChars:chars=>calls.push(['frame',...chars]),resize:noop,
    setElevated:noop,setPaused:noop,setSearchPreview:noop,setSelected:noop,pulseBeacon:noop,
    setRelationLens:noop,zoomToKanji:noop};
  const window = {addEventListener(k,fn){this[k]=fn;}};
  for (const key of ['ac','detail','drill-card']) el(key).classList.add('is-hidden');
  const api=runInNewContext(source+'\n({applyAcHit, applyStudyLevel, makeWallSnapshot, restoreWallSnapshot, showDetail, activePool, focusedLayout})',{
    root, el, data, canvasEngine, document:doc, window, state, acBox:el('ac'), searchInput:el('search'),
    activePaper:()=>({dark:!english}), pendingRadicals:()=>true, renderRelationBar:noop, renderElevatedBar:noop,
    renderDetailWords:noop, renderStudiedWords:noop, syncStrokeNumBtn:noop, SEARCH_MODES:[], wordButtons:new WeakMap(),
    radicalVisit:null, games:{isOpen:()=>false}, practice:{isOpen:()=>false}, signal:{}, acHits:[], acIdentity:'', acIndex:0,
    renderPoster(){state.exactExtras=true;}, strokeBox:{setKanji:async()=>{}}, gradesFor, learningLevel:{value:'N2'},
    toggleFullscreen:on=>{state.fullscreen=on;},requestAnimationFrame:fn=>frames.push(fn),
    host:{openEntry:noop,openLivingWorld(t,close,origin){calls.push(['visit',t]);origin.park();assert.equal(origin.resume(),true);}},
  });
  const word=term=>{
    const hit=data.suggestQueries(term).find(h=>h.kind==='word' && h.word===term);
    assert.ok(hit,term);
    el('search').value=term;api.applyAcHit(hit);
  };
  api.applyStudyLevel();
  const card=()=>el('word-focus').querySelector('.kp-wf-card');
  return {state, doc, calls, camera, api, window, card, canvas,
    button:k=>act(k), word, chip:ch=>card()?.querySelectorAll('.kp-wf-char').find(b=>b.textContent===ch),
    action:k=>root.click({target:act(k)}), flush(){while(frames.length)frames.shift()();}};
}

test('the Word → Character path has one tap back to the exact reading, scroll and camera',()=>{
  for (const [term,ch] of [['沸騰','騰'],['受け取る','取'],['上手','手'],['時々','時']]) {
    for (const english of [false,true]) {
      const w=wall(english,true);
      w.word(term);
      const pool=w.api.activePool();
      const layout=()=>Array.from(w.api.focusedLayout(w.api.activePool()).renderList,i=>i.char);
      const before=layout();
      assert.ok(before.includes(ch));
      const chip=w.chip(ch);
      w.card().scrollTop=63;
      chip.click();
      w.flush();
      assert.equal(w.state.selectedChar,ch);
      const back=w.button('close-detail');
      assert.equal(w.doc.activeElement,back);
      assert.ok(back.textContent.includes(term));
      assert.ok(back['aria-label'].includes(words[term].r));
      w.action('open-living');
      assert.equal(w.state.open,true);
      w.action('close-detail');
      w.flush();
      assert.equal(w.state.wordFocus?.word,term);
      assert.equal(w.state.wordFocus.reading,words[term].r);
      assert.equal(w.state.filters[0].value,'N2');
      assert.deepEqual(layout(),before);
      assert.deepEqual(w.api.activePool(),pool);
      assert.equal(w.card().scrollTop,63);
      assert.equal(w.doc.activeElement,w.chip(ch));
      assert.deepEqual(w.calls.at(-1),['camera',w.camera]);
      assert.equal(w.state.fullscreen,true);
      assert.deepEqual(w.calls.filter(c=>c[0]==='visit'),[['visit',ch]]);
      chip.click();
      assert.equal(w.state.wordFocus.word,term);
    }
  }
});

test('Escape returns from the character before leaving fullscreen, even after a native page and rotation',()=>{
  const w=wall(false,true);
  w.word('組織'); w.chip('組').click(); w.flush();
  const snap=w.api.makeWallSnapshot();
  w.state.selectedChar=null;
  w.state.wordTrail=null;
  w.api.restoreWallSnapshot(snap);w.flush();
  w.canvas.width=1024;
  w.window.keydown({key:'Escape',preventDefault(){}});
  w.flush();
  assert.equal(w.state.fullscreen,true);
  assert.equal(w.state.wordFocus?.word,'組織');
  assert.equal(w.doc.activeElement,w.chip('組'));
  assert.deepEqual(w.calls.at(-1),['frame','組','織']);
});

test('newer work or a detached chip cannot reopen an old word',()=>{
  for(const change of ['replace','filter','clear','another']) {
    const w=wall(true,false,1280);
    w.word('地図');
    const old=w.chip('地');
    old.click();
    if (change==='replace') w.word('沸騰');
    if (change==='filter') w.api.applyStudyLevel();
    if (change==='clear') w.action('clear-search');
    if (change==='another') w.api.showDetail('手');
    old.click();
    if (change==='replace') assert.equal(w.state.wordFocus?.word,'沸騰');
    else {w.action('close-detail');assert.equal(w.state.wordFocus,null);}
    assert.equal(w.state.wordTrail,null);
  }
});

test('a short stage can scroll to the last character in both looks, with or without Sky',()=>{
  assert.match(css,/\.kp-word-focus\s*\{[^}]*top:\s*16px[^}]*bottom:\s*16px/);
  assert.match(css,/\.kp-wf-card\s*\{[^}]*max-height:\s*min\(100%, 72dvh\)[^}]*touch-action:\s*pan-y[^}]*overflow-y:\s*auto/);
  assert.match(css,/\.kp-d-x\s*\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px/);
  assert.match(css,/\.kp-word-back > span\s*\{[^}]*18px[^}]*writing-mode:\s*vertical-rl/);
  assert.match(css,/\.kp-wf-actions:has\(\.is-hidden\)\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\)/);
});
