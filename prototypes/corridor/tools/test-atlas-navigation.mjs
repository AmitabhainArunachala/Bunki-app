// Exercise actual Atlas listeners and host checks in memory. Use only
// bundled dictionary content and synthetic records, controls and clocks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const base=new URL('../',import.meta.url);
const read=file=>readFileSync(new URL(file,base),'utf8');
const { buildPosterData }=await import(new URL('poster/poster-data.mjs',base));
const { createLearningLevel,gradesFor,levelCode }=await import(new URL('modules/learning-level.mjs',base));
const { owns }=await import(new URL('modules/host.mjs',base));
function part(s,a,b){const at=s.indexOf(a),to=s.indexOf(b,at+a.length);assert(at>=0&&to>at,a);return s.slice(at,to);}
const code=read('corridor.js');
const app=read('poster/poster-app.mjs');
const noop=()=>{};
const fn=name=>part(app,'  function '+name+'(','\n  }')+'\n  }';
const D={
  dict:JSON.parse(read('data/share_alike/dict.json')).words,
  words:JSON.parse(read('data/share_alike/words.json')).words,
  kanji:JSON.parse(read('data/share_alike/kanji.json')).kanji,
};
const data=buildPosterData({getAllWords:()=>D.words,getAllKanji:()=>D.kanji});
const { resolveLivingEntry,cardIdentity,acceptedReadings }=await import(new URL('living-world/lw-data.mjs',base));
const grade=runInNewContext([
  part(code,'const KANA_VOWEL_ROWS =','function kanaReadingKey('),
  ...['kataToHira','kanaReadingKey','discoveryWordGrade'].map(n=>part(code,'function '+n+'(','\n}')+'\n}'),
  'discoveryWordGrade',
].join('\n'),{D,KATA_TO_HIRA_OFFSET:96,levelCode});
// Reuse the existing cold dictionary and exact 上手→うわて native door.
const native=read('tools/test-level-poster-words.mjs');
const cold=runInNewContext(part(native,'function block(source, start, end)',"test('an exact mixed-grade")+'\n({row,visit})',{
  app:code,poster:app,read,runInNewContext,structuredClone,assert,buildPosterData,createLearningLevel,levelCode,gradesFor,owns,
});
// Actual ribbon listener including synchronous compat and filter updates.
function removeButton(state) {
  const add=part(app,'      state.filters.forEach((f, idx) => {','      // Isolate vs');
  const chipsBox={children:[],append(el){this.children.push(el);}};
  const document={createElement:()=>({setAttribute:noop,addEventListener(e,f){this[e]=f;},append(...children){this.children=children;}})};
  runInNewContext([fn('syncCompatFilter'),add].join('\n'),{
    state,chipsBox,document,english:true,setWordTrail:noop,renderPoster:noop,
  });
  return chipsBox.children[0].children[1];
}
function edit(state,what) {
  if(what==='chip')removeButton(state).click();
  if(what==='replace')state.filters=state.filters.slice();
  if(what==='scope')state.corpusScope='joyo';
  if(what==='member')state.filters[0]={...state.filters[0]};
  if(what==='mutate')state.filters.splice(0,1);
  if(what==='toggle'||what==='append') {
    const api=runInNewContext(['syncCompatFilter','toggleFilter','addFilter'].map(fn).join('\n')+'\n({toggleFilter,addFilter})',
      {state,renderPoster:noop,setWordTrail:noop});
    if(what==='toggle')api.toggleFilter(state.filters[0]);
    else api.addFilter({type:'grade',value:'g1'},{replaceSameType:false});
  }
}
// Use the actual guarded app handoff. Simulate a single lazy import and an
// accepted controller. test-living-return covers the actual modal.
const start=part(code,'async function enterLiving(','// Freeze discovery').replace("import('./living-world/lw-modal.mjs')","Promise.resolve(controller)");
function delayedLiving(text,onClose,origin) {
  const stack=[];
  const controller={openLivingWorld:async opts=>opts.valid()?{text:opts.text,close(){opts.onClose('back');}}:null};
  const host=runInNewContext(start+'\n({'+part(code,'    openLivingWorld(targetText, onClose, origin) {','    openEntry(kind,')+'})',{
    livingRequest:0,radicalLocation:()=>({stack,serial:0}),livingWordDoors:new WeakMap(),
    document:{querySelector:()=>null},S:{},loadRadicalIndex:()=>null,controller,
    skyHomeForVisit:()=>null,livingVisitHost:()=>({}),console:{warn:(_msg,error)=>{throw error;}},
  });
  return host.openLivingWorld(text,onClose,origin);
}
const fixture=read('../../scripts/ci/wall-word-return.node.mjs');
const entry=part(app,'  let entryReturnObs','  // Preserve the actual menu');
// Adapt the existing in-memory DOM with return-capable hosts and the true
// card action nodes. All pointer geometry here is synthetic.
const fixtureScript=part(fixture,'const block =',"test('the Word")
  .replace("const functions = [","const functions = ['trySkyVisit','setSkyStatus','setCorpusScope','runAc',")
  .replace("const source = [","const source = [entry,")
  .replace("({applyAcHit,", "({openEntryWithReturn,runAc,setCorpusScope,applyAcHit,")
  .replace("getElementById:() => null","getElementById:()=>window.sheet")
  .replace("learningLevel:{value:'N2'}","learningLevel:level")
  .replace("strokeBox:{setKanji:async()=>{}}","strokeBox:{setKanji:async ch=>{window.stroke=ch;},replay:()=>{window.replayed=window.stroke;}}")
  .replace("zoomToKanji:noop","zoomToKanji:ch=>calls.push(['zoom',ch])")
  .replace("return name?act(name):null;","return name?el('word-focus').querySelectorAll('.kp-wf-btn').find(b=>b.dataset.act===name)||act(name):null;")
  .replace("openEntry:noop,openLivingWorld(t,close,origin){calls.push(['visit',t]);origin.park();assert.equal(origin.resume(),true);}",
    "openEntry:(...a)=>window.entry(...a),openLivingWorld(...a){window.visit=delayedLiving(...a);}")
  .replace("root, el, data, canvasEngine,",`root, el, data, canvasEngine,acSearchIdentity:noop,
      MutationObserver:class{constructor(f){window.sheetBack=f;}observe(){}disconnect(){}},setTimeout:noop,
      close:()=>{state.open=false;state.wallEpoch++;state.wordFocus=null;doc.activeElement=null;el('word-focus').innerHTML="";},
      open:(opts)=>{assert(opts.restoreSnapshot);state.open=true;state.wallEpoch++;api.restoreWallSnapshot();},`)
  .replace('return {state, doc,','return {state, el, root, doc,');
const level=createLearningLevel();
level.setWordLookup(grade);
const wall=runInNewContext(fixtureScript+'\nwall',{read,entry,app,level,data,buildPosterData,assert,gradesFor,runInNewContext,delayedLiving});
function atlas() {
  level.choose('N1'); const w=wall(true,true);
  w.choose=code=>{level.choose(code);w.api.applyStudyLevel();w.flush();};
  w.inspect=()=>{w.api.showDetail('文');w.flush();};
  w.visit=()=>{w.action('open-living');return w.window.visit;};
  return w;
}
for (const what of ['ordinary','chip','toggle','append','replace','scope','mutate','member'])await test('cold dictionary '+what,async()=>{
  const f=cold.visit([cold.row(41,'うわて')],true);
  const initial=f.state.filters;
  const pending=f.ui.press();
  edit(f.state,what);
  f.finish();
  const accepted=await pending;
  assert.equal(accepted,what==='ordinary');
  if(accepted) {
    assert.equal(f.page().id,'上手');f.back();
    assert.equal(f.state.wordFocus.reading,'うわて');
    assert.equal(f.state.filters[0].value,'N2');
  } else {
    assert(!f.page()&&f.state.open);
    if(what==='chip'||what==='toggle'||what==='append')assert(initial!==f.state.filters);
    if(what==='chip'||what==='toggle')assert.equal(f.state.filters.length,0);
  }
});
for(const what of ['ordinary','chip','toggle','append','replace','scope','same-letter','different-letter','search','mutate','member','return-letter','clear'])await test('pending Living '+what,async()=>{
  const w=atlas();w.inspect();
  const pending=w.visit();
  if(what==='same-letter')w.choose('N5');
  else if(what==='different-letter')w.choose('N3');
  else if(what==='return-letter'){w.api.showDetail('地');w.inspect();}
  else if(what==='clear')w.action('clear-search');
  else if(what==='search')w.api.runAc();
  else if(what==='scope')w.api.setCorpusScope('joyo');
  else edit(w.state,what);
  const modal=await pending;
  assert.equal(!!modal,what==='ordinary');
  if(modal){assert(!w.state.open);modal.close();assert(w.doc.activeElement===w.button('open-living'));}
  assert(w.state.open);
  assert.equal(w.state.selectedChar,what==='different-letter'?null:'文');
  if(what==='same-letter')assert.equal(w.state.filters[0].value,'N5');
});
for(const newer of ['Living','native'])await test('the latest request wins '+newer,async()=>{
  const w=atlas();w.inspect();
  let resolve;
  w.window.entry=(_k,_id,_r,current)=>new Promise(done=>{resolve=()=>done(current());});
  const word=()=>w.api.openEntryWithReturn('word','文章','ぶんしょう');
  const older=newer==='Living'?word():w.visit();
  const later=newer==='Living'?w.visit():word();
  resolve();
  assert.equal(!!await older,false);
  const result=await later;
  assert(result);
  if(newer==='Living')result.close();
});
for(const what of ['ordinary','replace','chip','scope','mutate','member'])await test('restore frame '+what,()=>{
  const w=atlas();w.inspect();
  const snap=w.api.makeWallSnapshot();
  w.calls.length=0;
  assert(w.api.restoreWallSnapshot(snap));
  edit(w.state,what);
  w.flush();
  assert.equal(w.calls.some(c=>c[0]==='camera'),what==='ordinary');
});
await test('a superseded ribbon chip cannot remove a new level',()=>{
  const w=atlas();
  const old=removeButton(w.state);
  w.choose('N5');
  old.click();
  assert.equal(w.state.filters[0]?.value,'N5');
});
function door(kind) {
  const w=atlas();
  let back;
  w.window.__SKY__={
    openWord(word,reading,close){back=close;return true;},
    openKanji(ch,close){back=close;return true;},
  };
  w.window.entry=()=>{w.window.sheet={}; back=()=>{w.window.sheet=null;w.window.sheetBack();};return true;};
  w.word('沸騰');w.card().scrollTop=63;
  if (kind==='glyph') {w.chip('騰').click();w.flush();w.el('detail').scrollTop=91;}
  w.target=action=>w.root.querySelector('[data-act="'+action+'"]');
  w.panel=()=>kind==='glyph'?w.el('detail'):w.card();
  w.go=(action,focus=false)=>{
    const target=w.target(action);
    assert(target&&!target.disabled,'available '+action);
    if(focus)target.focus({preventScroll:true});
    else w.doc.activeElement=w.button('other');
    w.root.click({target});
    assert(!w.state.open,'accepted '+action);
    back();
    assert(w.state.open);
  };
  return w;
}
for (const [scope,action] of [['word','open-word-page'],['word','open-word-in-sky'],['glyph','open-page'],['glyph','open-in-sky']]) {
  for (const keyboard of [false,true])await test('restore '+action+' '+(keyboard?'keyboard':'touch'),()=>{
    const w=door(scope);w.go(action,keyboard);w.flush();
    assert(w.doc.activeElement===w.target(action),'the active opener was not restored');
    assert.equal(w.panel().scrollTop,scope==='word'?63:91);
    if(scope==='glyph'){
      assert.equal(w.state.selectedChar,'騰');
      w.action('close-detail');w.flush();
      assert(w.doc.activeElement===w.chip('騰'));
    }
    assert.equal(w.state.wordFocus.word,'沸騰');
    assert.equal(w.state.wordFocus.reading,'ふっとう');
    assert.equal(w.card().scrollTop,63);
    assert.equal(w.state.filters[0].value,'N1');
  });
  for (const where of ['above','below'])await test('clipped opener '+action+' '+where,()=>{
    const w=door(scope);
    w.go(action);
    const panel=w.panel(),target=w.target(action);
    panel.contains=t=>t===target;
    panel.getBoundingClientRect=()=>({top:20,bottom:160});
    target.getBoundingClientRect=()=>where==='above'?{top:8,bottom:52}:{top:137,bottom:181};
    w.flush();
    assert.equal(panel.scrollTop,(scope==='word'?63:91)+(where==='above'?-12:21));
    assert(w.doc.activeElement===target);
  });
}
for(const move of ['focus','scroll','request','hidden','disabled','search','same-filters'])await test('new intent '+move,()=>{
  const w=door('word');w.go('open-word-in-sky',true);
  const target=w.target('open-word-in-sky');
  w.calls.length=0;
  if(move==='focus')w.button('other').focus({preventScroll:true});
  if(move==='scroll')w.card().scrollTop=87;
  if(move==='request')w.state.pendingDoor=Symbol();
  if(move==='hidden')target.getClientRects=()=>[];
  if(move==='disabled')target.disabled=true;
  if(move==='search')w.el('search').value='地図';
  if(move==='same-filters')w.state.filters=w.state.filters.slice();
  const focused=w.doc.activeElement;
  w.flush();
  assert(w.doc.activeElement===focused,'stale focus');
  if(!['hidden','disabled'].includes(move))assert(!w.calls.some(c=>c[0]==='camera'));
  if(move==='scroll')assert.equal(w.card().scrollTop,87);
});
for(const [word,yes,no] of [['沸騰','N1','N5'],['文明','N3','N5'],['文章','N5','N4'],
    ['組織','N3','N5'],['開ける','N5','N4'],['消しゴム','N4','N5'],['一昨年','N2','N5'],['大分','N4','N2']]) {
  await test('the level belongs to the word and reading '+word,()=>{
    const w=atlas();
    w.choose(no);w.word(word);
    const selection=w.state.wordFocus;
    assert.equal(grade(word,selection.reading),yes);
    w.choose(yes);
    assert(w.state.wordFocus===selection,'matching word lost');
    const pool=w.api.activePool(), layout=w.api.focusedLayout(pool);
    for(const ch of selection.chars)assert(layout.renderList.some(x=>x.char===ch));
    assert(pool.every(x=>gradesFor(yes).includes(x.kk)));
    const chip=w.chip(selection.chars[0]);
    w.choose(no);
    assert(!w.state.wordFocus);
    chip.click();
    assert(!w.state.selectedChar);
  });
}
await test('an exact homograph, an unknown level and unrestricted stops',()=>{
  const w=atlas();
  w.api.applyAcHit({kind:'word',word:'一昨年',reading:D.dict['一昨年'].r,chars:[...'一昨年']});
  w.choose('N5');
  assert.equal(w.state.wordFocus?.reading,'おととし');
  w.choose('N2');assert(!w.state.wordFocus);
  w.word('拍子');w.choose('all');w.choose('auto');assert.equal(w.state.wordFocus?.word,'拍子');
  assert.equal(grade('拍子','ひょうし'),'');
  w.choose('N3');assert(!w.state.wordFocus);
});
for(const ch of '組織')await test('the scene keeps its selected slot '+ch,async()=>{
  const w=atlas();
  w.word('組織');w.chip(ch).click();w.flush();
  const modal=await w.visit(), entry=resolveLivingEntry(modal.text,{});
  assert.equal(entry.primaryKanji,ch);
  assert.equal(entry.wordSpec.slotBefore+ch+entry.wordSpec.slotAfter,'組織');
  assert.equal(entry.wordSpec.primaryKanji,ch);
  assert.deepEqual(cardIdentity(entry),{kind:'word',id:'組織'});
  assert.deepEqual(acceptedReadings(entry),acceptedReadings(resolveLivingEntry('組織',{})));
  modal.close();w.flush();
  assert(w.doc.activeElement===w.button('open-living'));
  w.action('close-detail');w.flush();
  assert(w.doc.activeElement===w.chip(ch));
});

const {getStrokePaths}=await import(new URL('modules/stroke-player.mjs',base));
const strokes=JSON.parse(read('data/share_alike/strokes.json'));
function peerButton(w,ch) {
  return w.el('d-cousins').querySelectorAll('.kp-cousin-btn').find(b=>b.querySelector('.kp-cousin-k').textContent===ch);
}
for (const [term,reading,ch,peer,core,sound] of [
  ['晴天','せいてん','晴','清','青','せい'],['情報','じょうほう','情','晴','青','せい'],
  ['組織','そしき','織','職','戠','しょく'],['受け取る','うけとる','取','趣','取','しゅ'],
]) await test('shared part → strokes → same inspector → exact word '+term,async()=>{
  const w=atlas(), levelCode=term==='組織'?'N3':'N2';
  w.choose(levelCode);w.word(term);
  const wordCamera={...w.camera};
  w.card().scrollTop=53;
  w.chip(ch).click();w.flush();
  const btn=peerButton(w,peer);
  assert(btn);
  for (const c of [ch,peer,core]) {
    const item=data.byChar.get(c);
    assert(c===core||item.parts.includes(core));
    assert(item.on.includes(sound));
  }
  assert.equal(btn.querySelector('.kp-cousin-r').textContent,sound);
  const detail=w.el('detail'), ref=w.el('d-reference');
  ref.open=true;detail.scrollTop=209;
  w.camera.x=175;
  const inspectorCamera={...w.camera};
  btn.focus({preventScroll:true});btn.click();w.flush();
  assert.equal(w.state.selectedChar,peer);
  w.action('replay-strokes');assert.equal(w.window.replayed,peer);
  assert(getStrokePaths(w.window.replayed,strokes)?.length);
  assert.equal(detail.scrollTop,0);assert(!ref.open);
  const back=w.button('close-detail');
  assert.equal(w.doc.activeElement,back);
  assert(back.textContent.includes(ch));
  assert(back['aria-label'].includes(reading));
  const modal=await w.visit();
  assert.equal(modal.text,peer);modal.close();w.flush();
  w.action('close-detail');w.flush();
  assert.equal(w.state.selectedChar,ch);
  assert.equal(w.window.stroke,ch);assert(getStrokePaths(w.window.stroke,strokes)?.length);
  assert.equal(w.doc.activeElement,peerButton(w,peer));
  assert(w.doc.activeElement.isConnected);
  assert.equal(detail.scrollTop,209);assert(ref.open);
  assert.deepEqual({...w.calls.at(-1)[1]},inspectorCamera);
  assert(back.textContent.includes(term));
  w.action('close-detail');w.flush();
  assert.equal(w.state.wordFocus?.word,term);
  assert.equal(w.state.wordFocus.reading,reading);
  assert.equal(w.el('search').value,term);
  assert.equal(w.state.filters[0].value,levelCode);
  assert.equal(w.doc.activeElement,w.chip(ch));
  assert.equal(w.card().scrollTop,53);
  assert.deepEqual({...w.calls.at(-1)[1]},wordCamera);
  btn.click();assert.equal(w.state.wordFocus?.word,term);
});
await test('further peers keep the named return, including rotation and Escape',()=>{
  const w=atlas();
  w.word('晴天');w.chip('晴').click();w.flush();
  peerButton(w,'清').click();peerButton(w,'情').click();
  assert.equal(w.state.selectedChar,'情');
  const snap=w.api.makeWallSnapshot();
  w.state.selectedChar=w.state.wordTrail=null;
  w.api.restoreWallSnapshot(snap);w.flush();
  w.canvas.width=832;
  const escape=()=>{let held=false;w.window.keydown({key:'Escape',preventDefault(){held=true;}});w.flush();assert(held);};
  escape();
  assert.equal(w.state.selectedChar,'晴');
  assert.equal(w.doc.activeElement,peerButton(w,'清'));
  assert.deepEqual(Array.from(w.calls.at(-1)),['zoom','晴']);
  escape();
  assert.equal(w.state.wordFocus?.word,'晴天');
  assert.equal(w.doc.activeElement,w.chip('晴'));
  assert.deepEqual(Array.from(w.calls.at(-1)),['frame','晴','天']);
  assert(w.state.fullscreen);
});
await test('detached peers, a different level and a fresh search cannot reclaim the route',()=>{
  const w=atlas();
  w.word('晴天');w.chip('晴').click();w.flush();
  const old=peerButton(w,'清');
  old.click();peerButton(w,'晴').click();
  assert.equal(w.state.selectedChar,'晴');
  old.click();assert.equal(w.state.selectedChar,'晴');
  peerButton(w,'清').click();
  w.choose('N5');
  assert.equal(w.state.wordTrail,null);
  w.word('情報');w.chip('情').click();peerButton(w,'晴').click();
  w.action('clear-search');w.action('close-detail');w.flush();
  assert(!w.state.wordFocus&&!w.state.selectedChar&&!w.state.wordTrail);
  assert.equal(w.state.filters[0]?.value,'N5');
});
