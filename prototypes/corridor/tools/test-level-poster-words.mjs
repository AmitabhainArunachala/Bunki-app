// Real word catalogue, in-memory Wall inspector. No app boot or record reads.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectWall } from '../sky/level-wall.mjs';
import { LEVELS, levelCode, createLearningLevel, gradesFor } from '../modules/learning-level.mjs';
import { buildPosterData } from '../poster/poster-data.mjs';
import { owns } from '../modules/host.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const app = read('corridor.js'), poster = read('poster/poster-app.mjs');
const D = {
  dict: JSON.parse(read('data/share_alike/dict.json')).words,
  words: JSON.parse(read('data/share_alike/words.json')).words,
};
const wall = JSON.parse(read('sky/star7/wall.json')).wall;
const begin = app.indexOf('D.kanjiWords = {};', app.indexOf('D.sem = sem.edges;'));
const end = app.indexOf('D.wordCap =', begin);
assert.ok(begin > 0 && end > begin);
const { host, grade } = runInNewContext([
  app.slice(begin, end),
  app.slice(app.indexOf('const KANA_VOWEL_ROWS ='), app.indexOf('function kanaReadingKey(')),
  ...['kataToHira', 'kanaReadingKey', 'discoveryWordGrade', 'posterHost'].map(name => {
    const start = app.indexOf('function ' + name + '(');
    assert.ok(start >= 0, name);
    return app.slice(start, app.indexOf('\n}', start) + 2);
  }),
  '({ host: posterHost(), grade: discoveryWordGrade })',
].join('\n'), {
  D, levelCode, KATA_TO_HIRA_OFFSET: 96, livingWorldHost: () => ({}),
  loadRadicalIndex: null, loadKanjiStructure: null, radicalVisits: {},
});

test('project every Wall example before clipping, keep exposure reads independent', () => {
  const before = host.getWordsForKanji('違', 10);
  for (const level of LEVELS) {
    let used = 0;
    for (const ch of projectWall(wall, level).list) {
      const all = host.getWordsForKanji(ch, Infinity);
      const eligible = all.filter(w => grade(w.word, w.reading) === level);
      const rows = host.getWordsForKanji(ch, 5, level);
      assert.equal(rows.length, Math.min(5, eligible.length), level + ' ' + ch);
      for (const row of rows) {
        assert.equal(grade(row.word, row.reading), level);
        assert.equal(row.jlpt, level);
        assert.equal(row.reading, D.dict[row.word].r);
        used++;
      }
    }
    assert.ok(used > 0);
  }
  assert.deepEqual(host.getWordsForKanji('違', 10), before);
  for (const [ch, code, example] of [['物', 'N4', '品物'], ['違', 'N2', '相違'], ['戻', 'N1', '取り戻す']]) {
    assert.ok(host.getWordsForKanji(ch, 5, code).some(w => w.word === example));
  }
});

test('detail returns follow the restored filter, preserve button identity, and reopen exact words', () => {
  const opened = [];
  const node = () => ({
    children: [], dataset: {}, classList: { toggle(_key, hidden) { this.hidden = hidden; } },
    append(...children) { this.children.push(...children); },
    addEventListener(type, listener) { this[type] = listener; },
    set innerHTML(value) { assert.equal(value, ''); this.children = []; },
  });
  const nodes = { 'd-words': node(), 'sec-words': node(), 'd-words-title': node() };
  const state = { filters: [{ type: 'grade', value: 3 }, { type: 'studyLevel', value: 'N2' }] };
  const start = poster.indexOf('  function renderDetailWords(');
  assert.ok(start > 0);
  const bindings = block(poster, '  const wordButtons =', '  function copyWordFocus(');
  const draw = runInNewContext(bindings + poster.slice(start, poster.indexOf('\n  }', start) + 4) + '\nrenderDetailWords', {
    host, state, el: key => nodes[key], openEntryWithReturn: (...args) => opened.push(args),
    document: { createElement: node, body: { classList: { contains: () => true } } },
  });
  const buttons = () => nodes['d-words'].children;
  const print = b => b.children[0].children[0].textContent;
  draw('違', true);
  assert.deepEqual(buttons().map(print).sort(), ['勘違い', '相違'].sort());
  const first = buttons()[0];
  draw('違');
  assert.equal(buttons()[0], first);
  first.click();
  assert.deepEqual(opened, [['word', print(first), D.dict[print(first)].r]]);
  state.filters = [];
  draw('違');
  assert.deepEqual(buttons().map(print), Array.from(host.getWordsForKanji('違', 5), w => w.word));
  state.filters = [{ type: 'studyLevel', value: 'N2' }];
  draw('違');
  assert.ok(nodes['d-words-title'].textContent.includes('N2'));
  draw('○');
  assert.equal(nodes['sec-words'].classList.hidden, true);
  assert.equal(buttons().length, 0);
});

// Lift the real search → focus → native door → lookup → return path. Only the
// browser shell, dictionary arrival and navigation effects are synthetic.
function block(source, start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, start);
  return source.slice(from, to);
}
const dictionary = read('modules/dictionary.mjs');
const fn = (source, name) => block(source, 'function ' + name + '(', '\n}') + '\n}';
const native = [
  ...['const nonEmptyString =', 'const srsKey =', 'const KATA_TO_HIRA_OFFSET ='].map(s => block(app, s, '\n')),
  block(app, 'const nonBlankMeanings =', '\n\n'),
  ...['plainRecord','wordSelection','savedAnswerFor'].map(s => fn(app, s)),
  fn(read('modules/word-entry.mjs'),'savedNodeRecord'),
  block(app, 'const KANA_VOWEL_ROWS =', 'function kanaReadingKey('),
  ...['kataToHira', 'kanaReadingKey', 'entryKanaIndex', 'readerReadingFits', 'dictionaryReadingSummaries',
    'dictionaryRowBySeq', 'discoveryWordGrade', 'livingWorldHost', 'posterHost'].map(s => fn(app, s)),
  ...['lookup', 'dictionaryRowsForForm', 'dictionarySummaryFor', 'dictionaryReadingSupportsForm',
    'dictionaryAnsweredForm'].map(s => fn(dictionary, s)),
  block(app, 'window.__BUNKI_OPEN_ENTRY = {', '\n/* ------------------------------------------- the slip'),
  '({ host:posterHost(), lookup })',
].join('\n');
const wallCode = [
  block(poster, '  const wordButtons =', '  // Preserve the actual menu'),
  ...['activePool','effectiveScope','applyStudyLevel','syncCompatFilter','needsExactLayout','focusedLayout',
    'setWordFocus','setSkyStatus','renderStudiedWords'].map(s => block(poster, '  function ' + s + '(', '\n  }') + '\n  }'),
  'function press() { return ' + block(poster,"openEntryWithReturn('word', state.wordFocus.word", '\n') + ' }',
  '({setWordFocus, clearWordFocus, press, applyStudyLevel, activePool, focusedLayout, restoreWallSnapshot, renderStudiedWords})',
].join('\n');
const row = (seq, r, allowed = 0) => [seq,'上手',r,'upper hand',['上手'],[r],['upper hand'],0,0,[0],[[0,'上手']],[allowed]];
function visit(rows, cold = false) {
  const term = '上手', noop = () => {};
  const wordData = {
    dict:{上手:{r:'じょうず',m:['skillful'],jlpt:'N5'}},
    words:{上手:{r:'うわて',g:'upper hand',jlpt:2,k:['上','手']}},
    kanji:{上:{kk:'10級',kr:1,st:3,m:'up'},手:{kk:'4級',kr:1,st:4,m:'hand'},下:{kk:'10級',kr:1,st:3,m:'down'}},
    dictionaryIndex:{},dictionaryBySeq:new Map(rows.map(r => [String(r[0]),r])),
    dictionaryByForm:new Map([[term,rows]]),dictionaryCompleteForms:new Set(cold ? [] : [term]),
  };
  const S = {ready:true,view:'drift',stack:[],taken:[],srs:{},deepWords:{}};
  const state = {open:true,wallEpoch:1,selectedChar:null,filters:[],filterMode:'isolate',corpusScope:'all',fullscreen:false};
  const learningLevel = createLearningLevel();
  learningLevel.choose('N2');
  const search = {value:term}, status = {classList:{toggle:noop}};
  const el = key => key === 'search' ? search : key === 'sky-status' ? status : {classList:{add:noop,toggle:noop}};
  let sheet = null, observe, resolveRows, restored = 0, layout;
  const document = {body:{dataset:{view:'drift'},classList:{contains:()=>true}},querySelector:()=>null,
    createElement:()=>({dataset:{},children:[],append(child){this.children.push(child);},addEventListener(type,fn){this[type]=fn;},
      focus(){document.activeElement=this;}}),
    getElementById:() => sheet,activeElement:{dataset:{act:'open-word-page'}}};
  const {host, lookup} = runInNewContext(native, {
    D:wordData,S,recordEpoch:1,window:{},document,levelCode,owns,loadRadicalIndex:null,loadKanjiStructure:null,radicalVisits:{},
    ensureDictionaryRowsForForm:() => new Promise(resolve => {resolveRows=resolve;}),
    go(node){ sheet=node; S.stack.push(node); },ensureCanonicalSheetData:noop,interaction:noop,swallowClickUntil:0,
    showReaderToast:noop,tx:(_,en)=>en,
  });
  const data=buildPosterData(host);
  const hit=data.suggestQueries(term).find(h=>h.kind==='word' && h.word===term);
  assert.equal(hit.reading,'うわて');
  const renderPoster=() => {
    layout = ui.focusedLayout(ui.activePool());
    state.exactExtras = layout.extras > 0;
  };
  const ui=runInNewContext(wallCode, {
    data,host,state,document,el,learningLevel,gradesFor,renderPoster,renderRelationBar:noop,renderElevatedBar:noop,
    canvasEngine:{getCamera:()=>({zoom:2}),setElevated:noop,setSelected:noop,setRelationLens:noop,
      setSearchPreview:noop,frameChars:noop,resize:noop,setCamera:noop},
    root:{querySelector:()=>null,querySelectorAll:s=>s.includes('.kp-word-btn') ? document.buttons || [] : []},
    showDetail(ch){assert.equal(ch,state.selectedChar);},
    buildWordFocusDom:noop,clearAcHits:noop,SEARCH_MODES:[],
    requestAnimationFrame:f=>f(),setTimeout:noop,
    MutationObserver:class{constructor(f){observe=f;} observe(){} disconnect(){observe=null;}},
    close(){ state.open=false; state.wordFocus=null; document.activeElement=null; state.wallEpoch++; },
    open(opts){ assert.ok(opts.restoreSnapshot); state.open=true; restored++; ui.restoreWallSnapshot(); },
  });
  ui.applyStudyLevel();
  ui.setWordFocus(hit);
  return {state,ui,search,status,learningLevel,lookup,S,data,document,
    drawn:()=>Array.from(layout.renderList,x=>x.char), page:()=>sheet && structuredClone(sheet),
    finish:()=>resolveRows(rows), back(){ S.stack.pop(); sheet=null; observe(); assert.equal(restored,1); },
  };
}

test('an exact mixed-grade word keeps its own reading and restores its narrow scope after Back',async()=>{
  const f=visit([row(41,'うわて')],true);
  assert.deepEqual(f.drawn(),['手','上']);
  assert.deepEqual(Array.from(f.ui.activePool(),x=>x.char),['手']);
  const pending=f.ui.press();
  assert.ok(f.state.open);
  assert.equal(f.page(),null);
  f.finish();
  assert.equal(await pending,true);
  const page=f.page();
  assert.deepEqual(page,{t:'word',id:'上手',seq:'41',reading:'うわて'});
  assert.equal(f.lookup(page.id,page.seq,page.reading).m[0],'upper hand');
  assert.equal(f.state.open,false);
  f.back();
  assert.equal(f.state.wordFocus.reading,'うわて');
  assert.equal(f.state.filters[0].value,'N2');
  assert.deepEqual(f.drawn(),['手','上']);
  f.ui.clearWordFocus();
  assert.deepEqual(f.drawn(),['手']);
  assert.equal(f.learningLevel.value,'N2');
});

test('a missing, restricted or ambiguous reading keeps the exact Wall open',async()=>{
  for(const rows of [[],[row(41,'じょうず')],[row(41,'うわて',1)],[row(41,'うわて'),row(42,'うわて')]]){
    const f=visit(rows);
    assert.equal(await f.ui.press(),false);
    assert.equal(f.page(),null);
    assert.ok(f.state.open && !f.state.pendingEntryReturn);
    assert.equal(f.state.wordFocus.reading,'うわて');
    assert.ok(f.status.textContent);
  }
});

test('a delayed answer cannot reopen a word after search moves on',async()=>{
  const f=visit([row(41,'うわて')],true);
  const pending=f.ui.press();
  f.search.value='下';
  f.finish();
  assert.equal(await pending,false);
  assert.ok(f.state.open);
  assert.equal(f.page(),null);
  assert.equal(f.search.value,'下');
});

test('Keep, an unstarted or undone card, and another reading never become studied-word evidence',()=>{
  const {S,data}=visit([]);
  const term='上手', key='word:'+term;
  function check(expected){
    const before=structuredClone(S);
    const stats=data.syncSrs();
    assert.deepEqual(S,before);
    assert.equal(stats.wordSeen,expected*2);
    for(const ch of term){
      const item=data.byChar.get(ch);
      assert.equal(item.relatedWords.studiedCount,expected);
      assert.equal(item.kanjiStudy.enrolled,false);
      assert.equal(data.matchesSingleFilter(item,{type:'srs',value:'wordSeen'}),!!expected);
    }
  }
  S.taken=[{t:'word',id:term,entrySeq:'41',cueReading:'うわて'}];
  S.deepWords[term]={seq:'41',r:'うわて',m:['upper hand']};
  check(0);
  S.srs[key]={reps:0};
  check(0);
  S.revlog=[[10,key,3,0]];
  check(1);
  S.revlog.push([11,key,0,0]);
  check(0);
  S.revlog=[];
  S.srs[key].reps=1;
  check(1);
  S.deepWords[term].seq='42';
  check(0);
  S.deepWords[term].seq='41';
  S.deepWords[term].r='かみて';
  check(0);
  S.taken=[{t:'word',id:term}]; // core answer じょうず, despite the old saved snapshot
  check(0);
  S.taken=[];
  check(0);
});

test('a reviewed word uses its own saved entry and a stale chip cannot open another sense',async()=>{
  const f=visit([]);
  f.ui.clearWordFocus();
  f.state.selectedChar='上';
  f.S.taken=[{t:'word',id:'上手',entrySeq:'41',cueReading:'うわて'}];
  f.S.deepWords.上手={seq:'41',r:'うわて',m:['upper hand']};
  f.S.srs['word:上手']={reps:1};
  f.data.syncSrs();
  const box={classList:{toggle(){}},children:[],replaceChildren(){this.children=[];},append(child){this.children.push(child);}};
  f.ui.renderStudiedWords(box,f.data.byChar.get('上').relatedWords.words,true);
  const chip=box.children[1];
  assert.equal(chip.children[0].textContent,'うわて');
  f.S.taken[0].entrySeq='42';
  f.S.deepWords.上手.seq='42';
  assert.equal(await chip.click(),false);
  assert.equal(f.page(),null);
  f.S.taken[0].entrySeq='41';
  f.S.deepWords.上手.seq='41';
  f.document.activeElement=null; // touch activation, without keyboard focus
  assert.equal(await chip.click(),true);
  assert.deepEqual(f.page(),{t:'word',id:'上手',seq:'41',reading:'うわて'});
  const entry=f.data.byChar.get('上').relatedWords.words[0];
  f.ui.renderStudiedWords(box,[{...entry,seq:'42'},{...entry,reading:'かみて'},entry],true);
  f.document.buttons=box.children.slice(1);
  f.back();
  assert.equal(f.state.selectedChar,'上');
  assert.equal(f.document.activeElement,box.children[3]);
});

test('review evidence counts every eligible word and ranks before clipping',()=>{
  const terms=['書く','辞書','葉書','図書館','読書','教科書'];
  const words=Object.fromEntries(terms.map(id=>[id,D.words[id]]));
  const {S,ui}=visit([]);
  S.taken=terms.map(id=>({t:'word',id,cueReading:words[id].r}));
  S.srs=Object.fromEntries(terms.map((id,i)=>['word:'+id,{reps:i+1,scheduled_days:i+1}]));
  S.revlog=[[10,'word:教科書',3,0]];
  const {host}=runInNewContext(native, {
    D:{dict:D.dict,words,kanji:{書:{kk:'8級',kr:3,st:10,m:'write'}}},S,window:{},levelCode,owns,
    loadRadicalIndex:null,loadKanjiStructure:null,radicalVisits:{},
  });
  const before=structuredClone(S);
  const data=buildPosterData(host), item=data.byChar.get('書');
  assert.equal(item.relatedWords.studiedCount,6);
  assert.equal(item.relatedWords.strongestWord.word,'教科書');
  assert.deepEqual(item.relatedWords.words.map(w=>w.word),['教科書','読書','図書館','葉書']);
  const box={classList:{toggle(){}},children:[],replaceChildren(){this.children=[];},append(c){this.children.push(c);}};
  ui.renderStudiedWords(box,item.relatedWords.words,true);
  assert.deepEqual(box.children.slice(1).map(b=>[b.textContent,b.children[0].textContent]),
    [['教科書','きょうかしょ'],['読書','どくしょ'],['図書館','としょかん']]);
  assert(!item.kanjiStudy.enrolled);
  assert.deepEqual(S,before);
  S.revlog.push([11,'word:教科書',0,0]);
  data.syncSrs();
  assert.equal(item.relatedWords.studiedCount,5);
  assert.deepEqual(item.relatedWords.words.map(w=>w.word),['読書','図書館','葉書','辞書']);
  for (const row of Object.values(S.srs)) row.reps=row.scheduled_days=1;
  data.syncSrs();
  assert.deepEqual(item.relatedWords.words.map(w=>w.word),terms.slice(0,4));
});
