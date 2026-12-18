// Real sky and dictionary functions, packaged readings and index rows.
// No browser, live record, worker, network, storage or scheduling.
import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {createReadStream, readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {acceptedReadings, cardIdentity, carrySkyWord, inspectLetter, resolveLivingEntry, resolveSheetWord}
  from '../living-world/lw-data.mjs';
import {normalizeReadingAnswer} from '../modules/romaji-kana.mjs';

const url = path => new URL('../'+path,import.meta.url);
const read = path => readFileSync(url(path),'utf8');
const app = read('corridor.js'), dict = read('modules/dictionary.mjs');
const web = read('sky/star6/sky-web.js'), mount = read('sky/mount.mjs');
const oldWeb = read('sky/sky-web.js'), modal = read('living-world/lw-modal.mjs');
const world = read('sky/star7/sky-world.js');
function cut(src,left,right) {
  const a=src.indexOf(left), b=src.indexOf(right,a+left.length);
  assert.ok(a>=0 && b>a,left+' to '+right);
  return src.slice(a,b);
}
const fn = (src,name) => cut(src,'function '+name+'(', '\n}')+'\n}';
const lines = (src,starts) => starts.map(start=> {
  const line=src.split('\n').find(s=>s.trim().startsWith(start));
  assert.ok(line,start);
  return line;
}).join('\n');

const words = JSON.parse(read('data/share_alike/sky.json')).words;
const local = JSON.parse(read('data/share_alike/words.json')).words;
const core = JSON.parse(read('data/share_alike/dict.json')).words;
const stars = JSON.parse(read('sky/star6/sky-stars.json'));
const W = {D:{words}, readIn:stars.readIn, opt:{primaryReading:key=>core[key]?.r || ''}};
runInNewContext([
  lines(world,['const kana = (ch)', 'W.rd = D.words.map', 'const cutT =', 'const HANC =']),
  cut(world,'const RD_HOLD =','W.readShown = readShown;'),
  'W.readShown=readShown; W.rdS=D.words.map((_,i)=>readShown(i).whole);',
].join('\n'),{D:W.D,W});

// The packaged index is large. Keep only complete, selected entry rows
// between chunk boundaries. Each compact entry starts with its sequence.
const hidden=new Set(stars.hide);
const active=[...new Set(stars.wordsOf.flat())].filter(i=>!hidden.has(i));
const alternatives=new Map(), forms=new Map();
for(const i of active) {
  const term=words[i][0], reading=W.rdS[i];
  if (core[term]?.r===reading) continue;
  forms.set(term,[]);
  if (reading && core[term]) alternatives.set(term,reading);
}
function keepRow(piece){
  const row=JSON.parse(piece);
  // Match the form cache's head, written and kana keys. Each sequence
  // appears only once per form even when head and spelling coincide.
  for (const key of new Set([row[1],...row[4],...row[5]])) forms.get(key)?.push(row);
}
let tail='', started=false;
for await(const chunk of createReadStream(url('data/share_alike/dict-v2/index.json'),{encoding:'utf8'})){
  tail+=chunk;
  if(!started) {
    const marker='"entries":[', pos=tail.indexOf(marker);
    if(pos<0) continue;
    tail=tail.slice(pos+marker.length);
    started=true;
  }
  const pieces=tail.split(/(?<=\]),(?=\["\d{7}","[^"])/u);
  tail=pieces.pop();
  for(const piece of pieces) keepRow(piece);
}
assert.ok(started && tail.trim().endsWith(']}'));
keepRow(tail.trim().slice(0,-2));

const body = [
  ...['dictionaryReadingSummaries','dictionaryRowBySeq','entryKanaIndex','readerReadingFits','readerSummaryFor',
      'plainRecord','wordSelection','savedAnswerFor','wordAnswerIdentity','sameWordIdentity','wordStudied',
      'wordCardIdentity','explicitWordSnapshot','wordCapturePlan'].map(name=>fn(app,name)),
  ...['lookup','dictionaryRowsForForm','dictionaryAnsweredForm','dictionaryReadingSupportsForm',
      'dictionarySummaryFor','dictionaryGlossSummary','normalizeGloss'].map(name=>fn(dict,name)),
  cut(app,'const KATA_TO_HIRA_OFFSET =','/** Hepburn-ish'),
  cut(app,'const KANA_VOWEL_ROWS =','/** Which of an entry'),
  cut(app,'const nonBlankMeanings =','/** The D23 marker'),
  lines(app,['const nonEmptyString =']),
  cut(app,'window.__BUNKI_OPEN_ENTRY =','/* ------------------------------------------- the slip'),
  'const opt={'+cut(mount,'canOpen: (t) => {','\n  });\n  if (api) {')+'};',
  lines(web,['const rdS = (i)','const glossOf = (i)']),
  cut(web,"const target = (kind, id) =>","web.isOpen = () =>"),
].join('\n');

function fixture(id, {reading,rows,loading=false}={}){
  const i=words.findIndex(w=>w[0]===id);
  const indexed=rows||forms.get(id)||[];
  const D={dict:core,words:local,dictionaryIndex:{},dictionaryMode:'worker',
    dictionaryCompleteForms:new Set(loading?[]:[id]),dictionaryByForm:new Map([[id,indexed]]),
    dictionaryBySeq:new Map(indexed.map(row=>[row[0],row]))};
  const S={view:'drift',stack:[],ready:true,navigationDepartures:0,wordEntrySerial:0};
  const result=[], messages=[], checks=[], actions=[];
  let resolve,reject;
  const pending=new Promise((yes,no)=>{resolve=yes;reject=no;});
  const context={D,S,window:{},W:{D:{words:[[id,words[i]?.[1]]]},rdS:[reading??W.rdS[i]],lens:'star',star:{wv:{wi:0}}},
    api:{},gaveBack:false,web:{cur:null},recordEpoch:0,swallowClickUntil:0,covered:()=>false,
    document:{querySelector:()=>null},tx:(_,en)=>en,showReaderToast:(message,action)=>{messages.push(message);actions.push(action)},
    ensureDictionaryRowsForForm:()=>pending,ensureCanonicalSheetData:()=>{},interaction:()=>{},
    go:node=>result.push(JSON.parse(JSON.stringify(node))),srsKey:(kind,key)=>kind+':'+key,owns:Object.hasOwn,
    door:()=>context.window.__BUNKI_OPEN_ENTRY,
  };
  runInNewContext(body,context);
  const entry=context.door(), has=entry.has;
  entry.has=(...args)=>{ checks.push(args); return has.apply(entry,args); };
  return {context,S,D,result,messages,checks,actions,entry,
    open:()=>context.openPage('w',0), load:()=>resolve(indexed), fail:()=>reject(new Error('offline'))};
}
const settle=()=>new Promise(resolve=>queueMicrotask(resolve));

// The real click emitters, host listener, ownership checks, lazy visit,
// lesson selection and unaided-recall check. Stop before drawing the modal.
const lessonBody=[
  'let livingRequest=0;',
  lines(app,['const livingWordDoors =','const livingWordChoices =','const READER_KANA =']),
  fn(read('modules/word-entry.mjs'),'entryCueReading'),
  ...['selectedLivingWord','liveSkyButton','otherSkyReadings','stepInsideSky'].map(name=>fn(app,name)),
  cut(app,'async function enterLiving(', '// Freeze discovery at entry.')
    .replace("import('./living-world/lw-modal.mjs')",'lessonModule'),
  'this.legacy=(()=>{',
  cut(oldWeb,'function wordCaption(', 'function build(kind, id)'),
  cut(oldWeb,'const target = (kind, id) =>','web.isOpen = () =>'),
  'return {stepInsideWord,openPage,wordCaption};})();',
  'const lessonModule={',
  cut(modal,'async function openLivingWorld(', '  if (activeModal)').replace('async function','async'),
  'const cur=entry, shownCues=new Set();',
  cut(modal,'const s3Key =','const s3ChoicesGiven ='),
  'let typedFirst=false, clickedBtn=false, s3WrongCount=0, s3Help=[];',
  lines(modal,['typedFirst = !clickedBtn']),
  'return {entry,word,opener,typedFirst};}};',
  'this.openLesson=lessonModule.openLivingWorld;',
].join('\n');

function lessonFixture(id,options){
  const h=fixture(id,options), c=h.context;
  class Button {
    isConnected=true;
    disabled=false;
    style={visibility:'visible',opacity:'1'};
    matches(s){return s.includes('.sky .cap button.act')}
    closest(){return this}
    dispatchEvent(e){
      assert.equal(e.type,'bunki:sky-dive');
      assert.ok(e.composed && e.bubbles);
      this.detail=e.detail;
      this.pending=c.stepInsideSky({detail:e.detail,composedPath:()=>[this]});
    }
  }
  const door=new Button();
  const host={
    getKanji:ch=>/^\p{Script=Han}$/u.test(ch)?{char:ch,kun:[],on:[]}:null,
    getWord:term=>({word:term,reading:core[term]?.r,meaning:core[term]?.m?.[0]}),
  };
  c.W.rd=[c.W.rdS[0]];
  Object.assign(c,{
    HTMLButtonElement:Button, CustomEvent:class {constructor(type,config){Object.assign(this,{type},config)}},
    getComputedStyle:button=>button.style,
    radicalLocation:()=>({stack:h.S.stack,room:h.S.view,owner:c.recordEpoch,serial:h.S.wordEntrySerial,
      departures:h.S.navigationDepartures}),
    loadRadicalIndex:()=>null, ensureCss:()=>null, skyHomeForVisit:()=>null, livingVisitHost:()=>host,
    carrySkyWord, resolveLivingEntry, resolveSheetWord,
  });
  runInNewContext(lessonBody,c);
  return {...h,door,host,send:detail=>c.stepInsideSky({detail,composedPath:()=>[door]}),
    lesson:(source,old=false)=>{
      door.pending=null;
      (old ? c.legacy : c).stepInsideWord(door,0,source);
      return door.pending;
    }};
}

test('the sky carries each listed alternative through the real dictionary and capture planner',()=>{
  for(const [key,reading,seq] of [['空','そら','1245290'],['下手','へた','1185200'],
    ['止める','やめる','1310680'],['開く','あく','1586270'],['塵','ごみ','1369900']]){
    const h=fixture(key);
    assert.notEqual(core[key].r,reading);
    h.open();
    assert.ok(h.checks.length>=2 && h.checks.every(c=>c[2]===reading));
    assert.deepEqual(h.result,[{t:'word',id:key,reading,seq}]);
    const [node]=h.result;
    const plan=h.context.wordCapturePlan({taken:[]},node);
    assert.equal(plan.entrySeq,seq);
    assert.equal(plan.cueReading,reading);
    assert.equal(plan.deepWords[key].m[0],h.context.lookup(key,seq,reading).m[0]);
    const previous={taken:[{t:'word',id:key}],srs:{['word:'+key]:{state:2}}};
    const before=JSON.stringify(previous);
    assert.throws(()=>h.context.wordCapturePlan(previous,node),e=>e.code==='word-identity-conflict');
    assert.equal(JSON.stringify(previous),before);
  }
});

test('every active disagreement with the core resolves exactly or explains the gap',t=>{
  let confirmed=0, unavailable=0;
  for (const [key,reading] of alternatives) {
    const h=fixture(key);
    h.open();
    if (!h.result.length) {
      assert.equal(h.messages.length,1,key);
      unavailable++;
      continue;
    }
    const [node]=h.result;
    assert.ok(node.seq,key);
    const plan=h.context.wordCapturePlan({taken:[]},node);
    assert.equal(h.context.kanaReadingKey(plan.cueReading),h.context.kanaReadingKey(reading),key);
    assert.equal(plan.entrySeq,node.seq,key);
    assert.equal(h.context.lookup(key,node.seq,node.reading).r,plan.cueReading,key);
    confirmed++;
  }
  assert.ok(confirmed>=4);
  t.diagnostic(confirmed+' verified, '+unavailable+' left unresolved');
});

test('every admitted sky word survives a simulated save, answer and revisit at the same reading and sense',async t=>{
  const h=lessonFixture('空');
  const counts={core:0,indexed:0,local:0,unresolved:0};
  let lessons=0, nonStandalone=0;
  for(const i of active){
    const [key]=words[i], reading=W.rdS[i], rows=forms.get(key)||[];
    h.D.dictionaryCompleteForms.add(key);
    h.D.dictionaryByForm.set(key,rows);
    for(const row of rows) h.D.dictionaryBySeq.set(row[0],row);
    h.context.W.D.words[0]=words[i];
    h.context.W.rdS[0]=reading;
    h.S.deepWords=null;
    h.S.taken=[];
    h.result.length=h.messages.length=h.checks.length=0;
    h.open();
    const caption=h.entry.gloss(key,reading,()=>true);
    if(!h.result.length){
      assert.equal(caption,'',key);
      assert.equal(h.messages.length,1,key);
      assert.ok(h.messages[0].includes(key),key);
      assert.notEqual(core[key]?.r,reading,key);
      assert.ok(rows.length || !reading || core[key] || local[key]?.r!==reading || !local[key]?.g?.trim(),key);
      assert.ok(!await h.lesson(),key);
      counts.unresolved++;
      continue;
    }
    assert.equal(h.result.length,1,key);
    const [node]=h.result, answer=h.context.lookup(node.id,node.seq,node.reading);
    assert.equal(answer.head,key,key);
    assert.equal(answer.r,node.reading,key);
    assert.equal(h.context.kanaReadingKey(answer.r),h.context.kanaReadingKey(reading),key);
    assert.equal(caption,answer.m[0],key);
    const lesson=await h.lesson({term:key,reading,letters:[...key],origin:''});
    if(!lesson){
      assert.ok(!/^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(reading),key);
      assert.match(h.messages.at(-1),/Search/u,key);
      nonStandalone++;
    }else{
      assert.equal(lesson.typedFirst,false,key);
      assert.equal(lesson.entry.meaning,caption,key);
      assert.equal(lesson.entry.wordSpec.meaning,caption,key);
      assert.equal(lesson.word.seq,node.seq??'',key);
      assert.deepEqual(cardIdentity(lesson.entry),{kind:'word',id:key},key);
      assert.deepEqual(acceptedReadings(lesson.entry),[node.reading],key);
      lessons++;
    }
    const plan=h.context.wordCapturePlan({taken:[]},node);
    const item={t:'word',id:key,entrySeq:plan.entrySeq,cueReading:plan.cueReading};
    h.S.deepWords=plan.deepWords;
    h.S.taken=[item];
    const saved=h.context.savedAnswerFor(item,h.S);
    assert.equal(saved.status,'available',key);
    assert.equal(saved.seq,node.seq??null,key);
    assert.equal(saved.reading,node.reading,key);
    assert.equal(saved.meanings[0],answer.m[0],key);
    h.open();
    assert.deepEqual(h.result,[node,node],key);
    assert.equal(h.context.wordCapturePlan(h.S,node).dedupe,true,key);
    counts[node.seq?'indexed':core[key]?'core':'local']++;
  }
  assert.ok(counts.core && counts.indexed && counts.local);
  assert.equal(counts.unresolved+lessons+nonStandalone,active.length);
  t.diagnostic(active.length+' sky rows '+JSON.stringify({...counts,lessons,nonStandalone}));
});

test('a reading-only local example or a different saved sense never produces a blank or borrowed answer',()=>{
  const key='赤らむ';
  for(const gloss of ['', '  ', null]){
    const h=fixture(key,{rows:[]});
    h.D.words={[key]:{...local[key],g:gloss}};
    h.open();
    assert.deepEqual(h.result,[]);
    assert.match(h.messages[0],/No definition/u);
  }
  const h=fixture(key,{rows:[]});
  h.S.deepWords={[key]:{r:local[key].r,m:['other meaning']}};
  h.open();
  assert.deepEqual(h.result,[]);
  assert.equal(h.messages.length,1);
});

test('the corrected reading uses the existing primary card when it agrees with the dictionary',()=>{
  const h=fixture('何');
  assert.notEqual(h.context.W.D.words[0][1],'なに');
  h.open();
  assert.deepEqual(h.result,[{t:'word',id:'何',reading:'なに'}]);
  assert.equal(h.context.wordCapturePlan({taken:[]},h.result[0]).entrySeq,null);
});

test('inconsistent okurigana require an exact whole reading and never claim a false split',()=>{
  for(const [key,expected] of [['下る','くだる'],['下す','くだす']]){
    const index=words.findIndex(w=>w[0]===key);
    const shown=W.readShown(index), h=fixture(key);
    assert.equal(shown.whole,expected);
    assert.equal(shown.fixed,true);
    assert.equal(shown.per.length,0);
    assert.equal(h.entry.primaryReading(key),expected);
    h.open();
    assert.deepEqual(h.result,[{t:'word',id:key,reading:expected}]);
  }
  for(const [key,expected] of [['反る','そる'],['戸口','とぐち'],['世々','よよ'],['揉める','もめる']])
    assert.equal(W.rdS[words.findIndex(w=>w[0]===key)],expected);
  const held=W.readShown(words.findIndex(w=>w[0]==='摩する'));
  assert.ok(held.held && !held.whole && !held.per.length);
  const opt=W.opt;
  try {
    for(const provider of [undefined,{primaryReading:()=> 'さげた'},{primaryReading:()=> '…'}]){
      W.opt=provider;
      assert.equal(W.readShown(words.findIndex(w=>w[0]==='下る')).held,true);
    }
  } finally { W.opt=opt; }
});

test('a disallowed kana spelling, absent or ambiguous reading cannot borrow the first row',()=>{
  const original=forms.get('空').find(row=>row[0]==='1245290');
  const second=original.slice(); second[0]='9999999';
  for(const h of [fixture('下手',{reading:'ヘタ'}),fixture('空',{reading:'あき'}),
      fixture('空',{reading:''}),fixture('空',{rows:[original,second]})]){
    h.open();
    assert.deepEqual(h.result,[]);
    assert.ok(h.messages.length===1 && h.messages[0].length>8);
  }
});

test('a late entry belongs only to its still-visible source and same record',async()=>{
  for(const mutate of [c=>c.W.star.wv={},c=>c.web.cur={},c=>c.W.lens='read',
      c=>c.api={},c=>c.gaveBack=true,c=>c.recordEpoch++,c=>c.S.wordEntrySerial++,c=>c.S.navigationDepartures++,
      c=>c.S.navOpen=true,c=>c.S.stack.push({}),c=>c.covered=()=>true]){
    const h=fixture('空',{loading:true});
    h.open(); mutate(h.context); h.load(); await settle();
    assert.deepEqual(h.result,[]);
    assert.deepEqual(h.messages,[]);
  }
  const h=fixture('空',{loading:true});
  h.open(); h.open(); h.load(); await settle();
  assert.deepEqual(h.result,[{t:'word',id:'空',seq:'1245290',reading:'そら'}]);
  const offline=fixture('空',{loading:true});
  offline.open(); offline.fail(); await settle();
  assert.deepEqual(offline.result,[]);
  assert.equal(offline.messages.length,1);
});

test('a caller can await success, refusal and changed ownership without guessing from a queued request',async()=>{
  for (const state of ['ready','offline','stale']) {
    const h=fixture('空',{loading:true});
    let active=true;
    const pending=h.entry.open('word','空','そら',()=>active);
    assert.equal(h.result.length,0);
    if(state==='stale') active=false;
    if(state==='offline') h.fail(); else h.load();
    assert.equal(await pending,state==='ready');
    assert.equal(h.result.length,state==='ready'?1:0);
    assert.equal(h.entry.open('word','空','から',()=>false),false);
  }
});

test('Step inside keeps a verified alternate in both lenses and the older renderer without claiming cold recall',async()=>{
  for(const [term,reading] of [['止める','やめる'],['開く','あく'],['下手','へた'],['空','そら'],['塵','ごみ'],['日本','にっぽん']]){
    const h=lessonFixture(term);
    h.open();
    const node=h.result[0], record=h.context.lookup(term,node.seq,node.reading);
    assert.notEqual(core[term].r,reading);
    const source={term,reading,letters:[term[0]],origin:term[0]};
    const before=JSON.stringify(h.S);
    for(const visit of [()=>h.lesson(source),()=>h.lesson(),()=>h.lesson(null,true)]){
      const {entry,word,opener,typedFirst}=await visit();
      assert.equal(opener,h.door);
      assert.equal(entry.sheetWord,word);
      assert.equal(word.seq,node.seq);
      assert.equal(word.identity.seq,node.seq);
      assert.equal(word.identity.reading,reading);
      assert.equal(entry.meaning,record.m[0]);
      assert.equal(entry.wordSpec.reading,reading);
      assert.deepEqual(acceptedReadings(entry),[reading]);
      assert.deepEqual(cardIdentity(entry),{kind:'word',id:term});
      assert.equal(typedFirst,false);
    }
    assert.equal(JSON.stringify(h.S),before);
  }
});

test('a single word, a single character, a deeper pinch and a spelling-only request have distinct authority',async()=>{
  const h=lessonFixture('空');
  const chosen=await h.lesson();
  assert.equal(chosen.entry.kind,'word');
  assert.equal(chosen.entry.reading,'そら');
  const kanji=await h.send({kind:'kanji',char:'空'});
  assert.equal(kanji.entry.kind,'kanji');
  assert.equal(kanji.opener,h.door);
  assert.equal(await h.send({kind:'kanji',char:'空',stage:'page'}),false);
  assert.equal((await h.send({kind:'kanji',char:'空',stage:'deeper'})).entry.kind,'kanji');
  const source=h.door.detail.skyWord;
  for(const d of [{text:'空'}, {text:'空',skyWord:source}, {kind:'word',text:'空'},
    {kind:'word',text:'空',skyWord:{...source,reading:''}},
    {kind:'word',text:'空',skyWord:{...source,term:'下手'}},
    {kind:'word',text:'空',skyWord:{...source,reading:'あき'}}]){
    assert.equal(await h.send(d),false);
    assert.match(h.messages.at(-1),/Search/u);
  }
  assert.equal(await h.context.openLesson({text:'空',skyWord:source,host:h.host}),null);
  assert.equal(carrySkyWord(chosen.entry,{...source,reading:'から'},h.host,chosen.word),null);
  assert.equal(carrySkyWord(chosen.entry,source,h.host,{...chosen.word}),null);
  assert.equal(await h.send({kind:'kanji',char:'空',skyWord:source}),false);
});

test('the verified word keeps its exact second letter and answer through 語 → 英語 → 英',async()=>{
  const h=lessonFixture('英語');
  const {entry,word}=await h.lesson({term:'英語',reading:'えいご',letters:['英','語'],origin:'語'});
  assert.equal(entry.primaryKanji,'語');
  const other=inspectLetter(entry,'英',h.host);
  assert.equal(other.primaryKanji,'英');
  assert.equal(other.sheetWord,word);
  assert.equal(other.wordSpec.word,'英語');
  assert.equal(other.wordSpec.meaning,word.meaning);
  assert.equal(inspectLetter(other,'語',h.host).primaryKanji,'語');
  assert.deepEqual(acceptedReadings(other),['えいご']);
});

test('late lookup and lazy lesson loading cannot override a newer source or reveal hidden answers',async()=>{
  for(const mutate of [h=>h.door.disabled=true,h=>h.door.isConnected=false,h=>h.door.style.visibility='hidden',
    h=>h.door.style.opacity='0.2',
    h=>h.door.style.pointerEvents='none',h=>h.S.navOpen=true,h=>h.S.stack.push({}),h=>h.context.recordEpoch++]){
    for(const loading of [false,true]){
      const h=lessonFixture('空',{loading}), waiting=h.lesson();
      mutate(h); h.load();
      assert.ok(!await waiting);
      assert.deepEqual(h.messages,[]);
      assert.deepEqual(h.result,[]);
    }
  }
  const h=lessonFixture('空',{loading:true});
  const early=h.lesson(), next=h.lesson();
  h.load();
  assert.equal(await early,false);
  assert.equal((await next).word.reading,'そら');
  for(const key of ['日暮らし','野ばら','摩する','青びかり']){
    const missing=lessonFixture(key);
    assert.equal(await missing.lesson(),false,key);
    assert.match(missing.messages.at(-1),/Search/u,key);
  }
});

test('legacy Open the page uses the displayed reading and respects a replaced lens',async()=>{
  for(const leaving of [false,true]){
    const h=lessonFixture('空',{loading:true});
    h.context.W.D.words[0][1]='から';
    const waiting=h.context.legacy.openPage('w',0);
    if(leaving)h.context.web.cur={};
    h.load();
    assert.equal(await waiting,!leaving);
    assert.ok(h.checks.every(args=>args[2]==='そら'));
    assert.equal(h.result.length,leaving?0:1);
    if(!leaving)assert.equal(h.result[0].reading,'そら');
  }
});

function captionFixture(term,loading=false,old=false) {
  const h=lessonFixture(term,{loading}), c=h.context;
  const state={visible:false,lookups:0,painted:0,covered:false};
  const gloss=h.entry.gloss;
  h.entry.gloss=(...args)=>{state.lookups++;return gloss(...args)};
  c.covered=()=>state.covered;
  c.el=(tag,cls)=>({tag,cls,textContent:'',isConnected:true,setAttribute(k,v){this[k]=v}});
  const node={append(slot){this.slot=slot}};
  const paint=(old?c.legacy:c).wordCaption(node,0,()=>state.visible,()=>state.painted++);
  return {...h,state,slot:node.slot,paint};
}

test('an opened caption uses the lesson definition only on reveal and never navigates or rewrites its source',()=>{
  for(const [key,gloss] of [['素','origin'],['生','life'],['英語','English (language)'],['空','sky']]){
    for(const old of [false,true]){
      const h=captionFixture(key,false,old);
      const source=JSON.stringify([h.S,h.context.W,h.D.words[key],h.D.dict[key],h.D.dictionaryByForm.get(key)]);
      h.paint();h.paint();
      assert.equal(h.slot.textContent,'');
      assert.equal(h.state.lookups,0);
      h.state.visible=true;
      h.state.covered=true;
      h.paint();
      assert.equal(h.state.lookups,0);
      h.state.covered=false;
      h.paint();h.paint();
      assert.equal(h.slot.textContent,gloss,key);
      assert.equal(h.state.lookups,1);
      assert.equal(h.state.painted,1);
      assert.deepEqual(h.result,[]);assert.deepEqual(h.messages,[]);
      assert.equal(JSON.stringify([h.S,h.context.W,h.D.words[key],h.D.dict[key],h.D.dictionaryByForm.get(key)]),source);
    }
  }
});

test('a caption cannot win a race against another visit, a new owner or an intentional dictionary request',async()=>{
  for(const retire of [h=>h.state.visible=false,h=>h.slot.isConnected=false,h=>h.context.api={},
    h=>h.context.recordEpoch++,h=>h.S.navigationDepartures++,h=>h.S.navOpen=true]){
    const h=captionFixture('空',true);
    h.state.visible=true;
    h.paint();h.paint();
    assert.equal(h.state.lookups,1);
    retire(h);
    h.load();await settle();
    assert.equal(h.slot.textContent,'');
    assert.equal(h.state.painted,0);
    assert.deepEqual(h.messages,[]);
    assert.deepEqual(h.result,[]);
  }
  const h=captionFixture('空',true);
  h.open();
  h.state.visible=true;
  h.paint();
  h.load();await settle();
  assert.deepEqual(h.result,[{t:'word',id:'空',seq:'1245290',reading:'そら'}]);
  assert.equal(h.slot.textContent,'sky');
});

test('a temporarily covered caption can finish after Back without reopening the lesson',async()=>{
  const h=captionFixture('下手',true);
  h.state.visible=true;
  h.paint();
  h.state.covered=true;
  h.load();await settle();
  assert.equal(h.state.painted,0);
  assert.equal(h.slot.textContent,'');
  h.state.covered=false;
  h.paint();await settle();
  assert.equal(h.slot.textContent,'unskillful');
  const before=JSON.stringify(h.S);
  const {entry,opener}=await h.lesson();
  assert.equal(entry.meaning,h.slot.textContent);
  assert.equal(opener,h.door);
  h.state.covered=true;h.paint();h.state.covered=false;h.paint();
  assert.equal(h.state.painted,1);
  assert.equal(h.state.lookups,2);
  assert.equal(JSON.stringify(h.S),before);
  assert.deepEqual(h.result,[]);assert.deepEqual(h.messages,[]);
});

test('a silent caption miss offers no answer. Explicit refusal offers Search only to the current visitor',async()=>{
  for(const leave of [false,true]){
    const h=captionFixture('野ばら');
    h.state.visible=true;
    h.paint();
    assert.equal(h.slot.textContent,'');assert.deepEqual(h.messages,[]);
    let opened=0;
    h.context.openSearchPage=()=>opened++;
    assert.equal(await h.lesson(),false);
    assert.equal(h.actions.length,1);
    const [label,search]=h.actions[0];
    assert.equal(label,'Search');
    assert.equal(opened,0);assert.equal(h.S.navQ,undefined);
    if(leave)h.door.isConnected=false;
    search();
    assert.equal(opened,leave?0:1);
    assert.equal(h.S.navQ,leave?undefined:'野ばら');
  }
});

test('another attested reading is neither a wrong chip nor credit for this exact answer',async()=>{
  const h=lessonFixture('日本');
  h.host.findReadingDistractors=()=>['にほん','ニホン','にっぽん','にっき'];
  const {entry}=await h.lesson();
  assert.deepEqual(acceptedReadings(entry),['にっぽん']);
  assert.deepEqual(entry.wordSpec.distractors,['にっき']);
  const feedback={textContent:''}, state={};
  const c={cur:entry,alive:true,view:'master',step:3,s3Solved:false,s3WrongCount:0,s3Help:[],
    shownCues:new Set([entry.term]),s3Key:()=>entry.term,readingPrompt:null,isJudged:()=>true,
    performance:{now:()=>100},s3StartTs:1,enterStep:step=>state.step=step,tx:(_,en)=>en,
    normalizeReadingAnswer,acceptedReadings,el:()=>feedback};
  runInNewContext(cut(modal,'function submitPlain(raw,','\n  }')+'\n  }',c);
  for (const answer of ['にほん','ニホン','nihon']){
    c.submitPlain(answer);
    assert.equal(c.s3WrongCount,0);
    assert.equal(c.s3Help.length,0);
    assert.equal(c.s3Solved,false);
    assert.equal(state.step,undefined);
    assert.match(feedback.textContent,/another reading/u);
    assert.ok(!feedback.textContent.includes(entry.reading));
  }
  c.submitPlain('にっき');
  assert.equal(c.s3WrongCount,1);
  c.submitPlain('にっぽん');
  assert.equal(c.s3Solved,true);
  assert.equal(state.step,4);
  assert.equal(c.typedFirst,false);
  const other=structuredClone(forms.get('日本')[0]);
  other[5]=['にっぽん','べつ','さかさ'];
  other[11]=[0,[0],[1]];
  h.D.dictionaryByForm.set('日本',[other]);
  assert.deepEqual(Array.from(h.context.otherSkyReadings('日本','にっぽん')),['にほん','べつ']);
});
