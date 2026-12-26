// Project into prototypes/corridor/tools/. Synthetic public-shaped rows only.
// No app boot, filesystem discovery, index fetch, persisted record, speech, or grading.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { resolveKanjiContext } from '../modules/kanji-context.mjs';
import { kanjiSensesInWord } from '../modules/kanji-in-word.mjs';
import { captionKanji, learnerGlosses, sharedWordRegister, wordCaption, wordSenseLead, wordSenseRef } from '../modules/word-guide.mjs';

const load = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const app = load('corridor.js');
const standalone = load('modules/word-sheet.mjs');
const entry = load('modules/word-entry.mjs');
const worlds = load('modules/worlds.mjs');
const dict = load('modules/dictionary.mjs');

// The project uses flush-left top-level declarations and closing braces.
// Fail closed if a declaration moved. Never run the host's boot or import graph.
function declaration(body, name) {
  const start = [...body.matchAll(new RegExp('^(?:export )?function ' + name + '\\(', 'gm'))];
  assert.equal(start.length, 1, 'Require exactly one actual function ' + name);
  const source = body.slice(start[0].index);
  const end = source.indexOf('\n}\n');
  assert.ok(end >= 0, 'Missing end for ' + name);
  return source.slice(0, end + 2).replace(/^export /, '');
}
const rootNames = ['wordKanjiContext','appendWordKanjiRows','renderWordNode','renderKeptWordNode','entryRow','sensePatch','kataToHira'];
const groups = [
  [app, rootNames],
  [entry, ['miniKanjiWeb']],
  [worlds, ['wwModel','wwKanjiOf','wwWord','wwKanjiCap','kanjiReferenceView']],
  [standalone, ['renderCanonicalWordSheet','wsDoc','wsEl','wsTx']],
  [dict, ['kanjiReadingsInWord','dictionaryReadingSupportsForm']],
];
function compile(bindings) {
  // Only showMini's actual final rendering branch is needed. Inject the
  // already resolved local variables, so no read, click or Save runs.
  const show = declaration(app,'showMini');
  const marker = show.indexOf('miniKanjiWeb(');
  const first = show.lastIndexOf('\n  if (kanji)', marker);
  const last = show.indexOf('\n  if (sentence) mini.append(sentence)', marker);
  assert.ok(first > 0 && marker > first && last > marker, 'The slip seam moved');
  const stub = `function showKanji({mini,span,token,g,from,reading,label,look,entryNode,kind,readsOtherwise,senseWaiting}) {
    const kanji = true;
    ${show.slice(first,last)}
    return mini;
  }`;
  const code = groups.flatMap(([text,names]) => names.map(name => declaration(text,name))).join('\n');
  return runInNewContext('"use strict";\n'+code+'\n'+stub+
    '\n({wordKanjiContext,renderWordNode,showKanji,sensePatch,wwModel,renderCanonicalWordSheet})',
    bindings, {timeout:2000,contextCodeGeneration:{strings:false,wasm:false}});
}

// Tiny observation DOM. No layout, styling or browser simulation is asserted.
class Tag {
  constructor(tag,cls='',value='') {
    this.tagName=tag.toUpperCase();this.className=cls||'';this.dataset={};this.children=[];
    this.events={};this.attrs={};this.textContent=value;
  }
  get textContent(){return this.children.map(n => typeof n==='string'?n:n.textContent).join('')}
  set textContent(t){this.children=t==null?[]:[String(t)]}
  set innerHTML(_){assert.fail('Word or source text must not be parsed as HTML')}
  get childElementCount(){return this.children.filter(x=>x instanceof Tag).length}
  append(...nodes){for(const n of nodes){if(n instanceof Tag)n.parent=this;this.children.push(n)}}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this)}
  setAttribute(k,v){this.attrs[k]=String(v)}
  getAttribute(k){return this.attrs[k]??null}
  addEventListener(k,f){(this.events[k]??=[]).push(f)}
  click(){
    assert.equal(this.tagName,'BUTTON');
    assert.equal(this.type,'button');
    assert.equal(this.events.click?.length,1,'Exactly one reachable action');
    this.events.click[0]({currentTarget:this,stopPropagation(){}});
  }
  all(){return this.children.filter(n=>n instanceof Tag).flatMap(n=>[n,...n.all()])}
  has(cls){return this.className.split(/\s+/).includes(cls)}
  by(cls){return this.all().filter(n=>n.has(cls))}
  querySelectorAll(sel){
    if(sel===':scope > .entry-sources'||sel==='.mini-gloss[data-sense-wait]')return [];
    if(sel==='.mini-kanji-what .word-kanji-sound')return this.by('mini-kanji-what').flatMap(n=>n.by('word-kanji-sound'));
    if(sel.includes(', '))return sel.split(', ').flatMap(q=>this.querySelectorAll(q));
    assert.match(sel,/^\.[\w-]+$/u,'New DOM dependency needs a real test double');
    return this.by(sel.slice(1));
  }
  querySelector(sel){return this.querySelectorAll(sel)[0]||null}
}
const el=(...v)=>new Tag(...v);
const txt=(n,cls)=>n.by(cls)[0]?.textContent||'';
const none=()=>null;
const fail=()=>assert.fail('Unexpected I/O or lookup');
const sense=(...glosses)=>[['n'],['*'],['*'],[],[],[],[],[],[],[],glosses.map(g=>[g,null,null])];
const detail=(seq,word='降雪',r='こうせつ',senses=[sense('snowfall','snow')])=>
  [String(seq),[[word,1,[]]],[[r,1,[],[word]]],senses];
const glyph=(m,on=[],kun=[])=>({m,on,kun,st:5,parts:[]});
function lock(value){
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    for(const v of Object.values(value))lock(v);
    Object.freeze(value);
  }
  return value;
}

function fixture({word='降雪',reading='こうせつ',lead='snowfall',details=[detail(7)],lang='bi'}={}){
  const kanji=lock({
    降:glyph('Descend',['コウ','ゴ'],['ふ.る']),雪:glyph('Snow',['セツ'],['ゆき']),
    稲:glyph('Rice plant',['トウ'],['いね','いな']),妻:glyph('Wife',['サイ'],['つま']),
    人:glyph('Person',['ジン'],['ひと']),投:glyph('Throw',['トウ']),票:glyph('Ballot',['ヒョウ']),
    水:glyph('Water',['スイ'],['みず']),車:glyph('Car',['シャ'],['くるま']),
    山:glyph('Mountain',['サン'],['やま']),
  });
  const complete=lock({降:['descend','fall'],雪:['snow'],投:['throw'],票:['ballot'],水:['water'],車:['car','wheel']});
  const rec={head:word,r:reading,m:[lead],k:['山',...[...word].reverse()]};
  const D={kanji,dict:{[word]:rec},words:{},wallChars:new Set(),sem:{},kanjiWords:{},
    dictionaryIndex:{},dictionaryCompleteForms:new Set([word]),
    dictionaryByForm:new Map([[word,details.map(d=>[d[0]])]]),
    dictionaryDetails:new Map(details.map(d=>[d[0],lock(d)]))};
  const S=lock({lang,taken:[]});
  const state={D,rec,complete,calls:[],missing:false,visible:[details[0]],unresolved:false};
  const from=lock({passage:'synthetic',index:12});
  const seen=new WeakMap(),hero=new WeakMap(),later=new WeakMap(),nodes=new WeakMap();
  const bi=()=>lang==='bi',tx=(ja,en)=>bi()?en:ja;
  const go=(node,opts)=>state.calls.push({node,opts});
  const scope={D,S,document:{createElement:el,createTextNode:String},window:{},go,tx,bi,el,
    captionKanji,learnerGlosses,sharedWordRegister,wordCaption,wordSenseLead,wordSenseRef,kanjiSensesInWord,
    wordPracticeDoors:()=>[],wordsWithKanjiAs:()=>[],dictionaryRowsForForm:form=>D.dictionaryByForm.get(form)||[],
    resolveKanjiContext,KATA_TO_HIRA_OFFSET:96,SENSE_BY_ANCHOR:seen,heroSource:hero,SENSE_LATER:later,SLIP_NODE:nodes,
    lookup:()=>state.rec,savedNodeRecord:fail,kanjiFacts:ch=>state.missing?null:{completeMeanings:state.complete[ch]},
    kanjiFactsState:()=>state.missing?'pending':'complete',kanjiDisplayRecord:ch=>D.kanji[ch],
    dictionaryDetailsFor:()=>state.visible,readingAsksIndex:()=>state.unresolved,WORD_FACT_POS:{},
    lensDoor:none,renderDepthBasis:none,renderKanjiCourseDoor:none,withEn:n=>n,dictionaryLoneDoor:()=>false,
    appendCanonicalWordSheetLayers:()=>({}),mainParts:()=>[],pagePrebuilt:null,senseChoice:()=>state.choice,senseMoreLine:()=>'',
    wwTrail:()=>[],wwP:()=>[0,0],wwShort:v=>v,wwParts:()=>[],wwPassages:()=>[],wwGrammarFor:none,
    encounterTrail:none,srsKey:none,WW_RING2_ORDER:[[]],WW_RING2_SLOTS:[],WW_CX:0,WW_CY:0,
    WW_KANJI_ANGLES:[[0],[0],[0,1],[0,1,2]],partMeaning:x=>x,
    fetch:fail,localStorage:Object.freeze({getItem:fail,setItem:fail}),requestDictionaryDetails:fail,commitStorePatch:fail};
  const api=compile(scope);
  const request={t:'word',id:word,reading,from};
  function full(extra={}){
    const s=el('section'),end={};
    // Stop exactly at the next section. No example, AI, grading or record code runs.
    s.append=(...nodes)=>{
      if(nodes.some(n=>n?.dataset?.sec==='meaning'))throw end;
      Tag.prototype.append.apply(s,nodes);
    };
    const node={...request,...extra};
    if(state.anchor){hero.set(node,state.anchor);seen.set(state.anchor,state.anchorSense)}
    let stopped=false;
    try{api.renderWordNode(s,node)}catch(err){if(err!==end)throw err;stopped=true}
    assert.ok(stopped||node.keptAnswer,'Did not exercise the breakdown branch');
    return s;
  }
  function standalone(extra={},overrides={}){
    const s=el('section');
    api.renderCanonicalWordSheet(s,{...request,...extra},{D,document:scope.document,
      lookup:()=>state.rec,go,tx,bi,wordKanjiContext:api.wordKanjiContext,...overrides});
    return s;
  }
  function quick(extra={}){
    const span=el('span'),mini=el('div');mini.dataset.kind='word';
    mini.append(el('span','mini-gloss',lead));
    if(state.wait)later.set(span,{ready:false});
    const token={b:word,s:word,r:reading};
    api.showKanji({mini,span,token,g:state.rec,from,reading,label:word,look:null,entryNode:null,
      kind:'word',readsOtherwise:false,senseWaiting:false,...extra});
    return {mini,span,token};
  }
  function web(){
    const model=api.wwModel({type:'word',key:word},{kanji:new Set(),words:new Set()});
    return Array.from(model.nodes).filter(n=>n.type==='kanji').map(n=>[n.key,n.cap,n.capJa]);
  }
  return Object.assign(state,{full,standalone,quick,web,from,api,seen});
}

const snow=[['降','コウ',''],['雪','セツ','snow']];
const bare=chars=>chars.map(ch=>[ch,'','']);
const sounds=rows=>rows.map(([ch,s])=>[ch,s,'']);
const literal=bare(['降','雪']);
function checkFull(root,want,{standalone=false}={}){
  const rows=root.by(standalone?'ws-kanji-tile':'entry-row');
  assert.equal(rows.length,want.length,'All and only visible glyph occurrences');
  for(const [i,n] of rows.entries()){
    const [ch,sound,key]=want[i], letter=standalone?'ws-tile-kanji':'row-glyph';
    assert.equal(txt(n,letter),ch);
    assert.equal(txt(n,'word-kanji-sound'),sound);
    const short=n.by('word-kanji-key');
    assert.equal(short.length,key?1:0,'Exactly one labelled keyword or none');
    if(key){
      assert.equal(short[0].lang,'en');
      assert.equal(txt(short[0],'word-kanji-label').trim(),'Dictionary keyword');
      assert.deepEqual(short[0].all().filter(t=>t.tagName==='STRONG').map(t=>t.textContent),[key]);
    }
    if(sound)assert.equal(n.by('word-kanji-sound')[0].lang,'ja');
    // A renderer must not append an unmarked fallback outside our selectors.
    assert.equal(n.textContent.replace(/[\s›]/gu,''),ch+sound+(key?'Dictionarykeyword'+key:''));
  }
  return rows;
}
const checkTiles=(s,expect)=>checkFull(s,expect,{standalone:true});
function checkQuick({mini},want){
  const rows=mini.by('mini-kanji-row');
  assert.deepEqual(rows.map(n=>[n.dataset.kanji,txt(n,'mini-kanji-readings'),txt(n,'mini-kanji-meaning')]),want);
  assert.deepEqual(rows.map(n=>n.textContent),want.map(([c,r,m])=>c+r+m));
  return rows;
}
function across(h,want){
  checkFull(h.full(),want);checkTiles(h.standalone(),want);
  checkQuick(h.quick(),sounds(want));
  assert.deepEqual(h.web(),want.map(([ch,r])=>[ch,r,r]));
}

test('same printed pair and evidence in the sheet, tiles, quick card and word web',()=>{
  const h=fixture();across(h,snow);
  assert.equal(h.calls.length,0);
  assert.equal(txt(h.full(),'reading'),'こうせつ');
  assert.equal(txt(h.full(),'headword'),'降雪');
  assert.deepEqual(h.rec.k,['山','雪','降'],'A reversed compact alias must not be sorted in place');
  const ja=fixture({lang:'ja'});across(ja,sounds(snow));
  const v=fixture({word:'投票',reading:'とうひょう',lead:'voting',details:[detail(19,'投票','とうひょう',[sense('voting','ballot')])]});
  across(v,[['投','トウ',''],['票','ヒョウ','ballot']]);
});

test('glyph presses retain the exact source, glyph, caller, and action count',()=>{
  const h=fixture();
  const row=checkFull(h.full(),snow)[0];row.click();
  const card=h.quick(),small=checkQuick(card,sounds(snow))[1];small.click();
  const tile=checkTiles(h.standalone(),snow)[1];tile.click();
  assert.deepEqual(h.calls.map(({node})=>node.t+'/'+node.id),['kanji/降','kanji/雪','kanji/雪']);
  for(const call of h.calls)assert.equal(call.node.from,h.from);
  assert.equal(h.calls[0].opts.invoker,row);assert.equal(h.calls[0].opts.from,row.by('row-glyph')[0]);
  assert.equal(h.calls[1].opts.invoker,card.span);assert.equal(h.calls[1].opts.from,small.by('mini-kanji-glyph')[0]);
  assert.equal(h.calls[2].opts.invoker,tile);
});

test('a preferred row or the only loaded row never proves a complete owner set',()=>{
  const h=fixture();
  h.D.dictionaryCompleteForms.clear();
  across(h,literal);
  h.D.dictionaryCompleteForms.add('降雪');
  h.D.dictionaryByForm.set('降雪',[['7'],['8']]);
  across(h,literal);
  checkFull(h.full({dictionaryResolvedSeq:'7',dictionaryReady:true}),literal);
  h.D.dictionaryDetails.set('8',detail(8,'降雪','こうせつ',[sense('snowfall','snow')]));
  across(h,literal); // even textually identical glosses leave the entry ambiguous
  checkFull(h.full({seq:'7'}),snow);
  checkFull(h.full({seq:'8'}),literal); // visible details still name 7
  checkFull(h.full({seq:'7',sense:{seq:'8',k:0}}),literal);
  checkTiles(h.standalone({seq:'7',sense:{seq:'8',k:0}}),literal);
  checkQuick(h.quick({token:{b:'降雪',seq:'7',sense:{seq:'8',k:0}}}),literal);
  h.D.dictionaryDetails.set('8',detail(8,'降雪','ふりゆき'));
  across(h,snow); // only one licensed entry fits this spelling AND reading
});

test('late details and late reference data cannot leave a sticky old answer',()=>{
  const h=fixture(),proof=h.D.dictionaryDetails.get('7');
  h.D.dictionaryDetails.clear();h.visible=[];
  const previous=h.full();
  across(h,literal);
  h.D.dictionaryDetails.set('7',proof);
  checkFull(h.full(),literal); // unseen detail cannot explain a different current page
  h.visible=[proof];h.missing=true;
  across(h,sounds(snow));
  h.missing=false;
  across(h,snow);
  checkFull(previous,literal);
  checkFull(h.full({sensePending:true}),literal);
  checkFull(h.full({dictionaryError:new Error('synthetic')}),literal);
  checkTiles(h.standalone({sensePending:true}),literal);
  checkTiles(h.standalone({dictionaryError:true}),literal);
  h.visible=[detail(7)];checkFull(h.full({seq:'7'}),literal);
  h.visible=[proof];h.rec.seq='12';
  checkFull(h.full(),literal);checkTiles(h.standalone(),literal);checkQuick(h.quick(),literal);
});

test('a sequence alone does not pick a sense, and unbound or marked choices do not leak',()=>{
  const h=fixture({details:[detail(7,'降雪','こうせつ',[sense('snowfall','snow'),sense('fictional second sense')])]});
  across(h,literal);
  checkFull(h.full({seq:7}),literal);
  const selected={seq:'7',k:0};
  checkFull(h.full({sense:selected}),snow);
  checkTiles(h.standalone({sense:selected}),snow);
  checkQuick(h.quick({g:{...h.rec,sense:selected}}),sounds(snow));
  checkFull(h.full({sense:{seq:7,k:1}}),sounds(snow));
  checkTiles(h.standalone({sense:{seq:7,k:1}}),literal); // live first gloss still from k=0
  for(const sense of [{seq:7,k:2},{seq:7,k:0,senseBase:1},{seq:7,k:'0'},{k:0}])
    checkFull(h.full({sense}),literal);
  h.anchor={};h.anchorSense=selected;
  checkFull(h.full(),literal);
  const marked=sense('snowfall','snow');marked[7]=['id'];
  across(fixture({details:[detail(7,'降雪','こうせつ',[marked])]}),literal);
});

test('an unattested reading, partial segmentation and a different displayed answer are distinct refusals',()=>{
  const h=fixture();
  checkFull(h.full({reading:'ごうせつ'}),literal);
  checkTiles(h.standalone({reading:'ごうせつ'}),literal);
  checkQuick(h.quick({reading:'ごうせつ'}),literal);
  checkFull(h.full({reading:'コウセツ'}),snow);
  h.unresolved=true;
  const waiting=h.full({reading:'ごうせつ'});
  assert.equal(txt(waiting,'reading'),'ごうせつ');checkFull(waiting,literal);
  h.unresolved=false;
  h.rec.m=['an unrelated answer'];
  checkTiles(h.standalone(),literal);checkQuick(h.quick(),literal);
  assert.deepEqual(h.web(),[['降','',''],['雪','','']]);
  const alt=fixture({word:'稲妻',reading:'いなずま',lead:'lightning',details:[detail(14,'稲妻','いなずま',[sense('lightning')])]});
  across(alt,bare(['稲','妻']));
  assert.equal(alt.api.wordKanjiContext('稲妻','いなずま').status,'opaque');
});

test('source slip declines overrides, unresolved identities and stale cues after in-place refinement',()=>{
  const h=fixture();
  for(const extra of [{look:{gloss:'different text'}},{readsOtherwise:true},{senseWaiting:true},
    {entryNode:{keptAnswer:{}}},{kind:'grammar'},{token:{b:'降雪',sensePending:true}},
    {token:{b:'降雪',several:['7','8']}},{g:{...h.rec,saved:true}},
    {token:{b:'降雪',sense:{seq:'8',k:0}},g:{...h.rec,sense:{seq:'7',k:0}}}])
    checkQuick(h.quick(extra),literal);
  h.wait=true;checkQuick(h.quick(),literal);h.wait=false;
  const opened=h.quick(),before=checkQuick(opened,sounds(snow));
  h.choice={seq:'7',k:1,glosses:['revised gloss']};
  assert.equal(h.api.sensePatch(opened.mini,opened.token,{},opened.span),true);
  assert.equal(txt(opened.mini,'mini-gloss'),'revised gloss');
  assert.equal(h.seen.get(opened.span).k,1);
  const after=checkQuick(opened,literal);
  after.forEach((row,i)=>assert.equal(row,before[i],'The button under the press was replaced'));
});

test('history uses its own printed spelling and answer even after another entry loads',()=>{
  const h=fixture();
  const keptAnswer=lock({status:'available',head:'投票',reading:'とうひょう',meanings:['saved <word> & text']});
  const frozen=h.full({id:'降雪',reading:null,keptAnswer});
  assert.equal(txt(frozen,'headword'),'投票');assert.equal(txt(frozen,'reading'),'とうひょう');
  assert.equal(txt(frozen,'sense-list'),'saved <word> & text');
  checkFull(frozen,bare(['投','票']));
  const broken=h.full({keptAnswer:{status:'unavailable'}});
  checkFull(broken,literal);assert.ok(!broken.textContent.includes('snowfall'));
  h.rec.saved=true;checkFull(h.full(),literal);checkTiles(h.standalone(),literal);
  checkTiles(h.standalone({}, {wordKanjiContext:undefined}),literal);
});

test('spelling order, variation selectors and different occurrences cannot be collapsed into lies',()=>{
  const repeat=fixture({word:'人人',reading:'ひとびと',lead:'people',details:[detail(41,'人人','ひとびと',[sense('people')])]});
  const pair=[['人','ひと',''],['人','びと','']];
  checkFull(repeat.full(),pair);checkTiles(repeat.standalone(),pair);
  checkQuick(repeat.quick(),bare(['人']));assert.deepEqual(repeat.web(),[['人','','']]);
  const ivs='雪\u{E0100}',h=fixture({word:ivs+'山',reading:'ゆきやま'});
  for(const [full,check] of [[h.full(),checkFull],[h.standalone(),checkTiles]]){
    const rows=check(full,bare([ivs,'山']));
    assert.notEqual(rows[0].tagName,'BUTTON');assert.ok(!rows[0].events.click);
    rows[1].click();assert.equal(h.calls.at(-1).node.id,'山');
  }
  const pure=fixture({word:'かな',reading:'かな'});checkFull(pure.full(),[]);checkTiles(pure.standalone(),[]);
});

test('orthographic aliases never explain a printed kana head or replace an isolated lesson',()=>{
  const h=fixture({word:'降',reading:'こう',lead:'descend'});
  const single=h.full();
  assert.equal(txt(single,'row-main'),'Descend');
  assert.equal(txt(single,'word-kanji-key'),'');
  const isolated=h.quick().mini;
  assert.equal(txt(isolated,'mini-kanji-meaning'),'Descend');
  assert.equal(txt(isolated,'mini-kanji-readings'),'こう');
  assert.equal(txt(h.standalone(),'ws-tile-sub'),'Descend');
  assert.equal(txt(h.full({keptAnswer:{head:'降',status:'available',meanings:['old']}}),'row-main'),'');
  const ja=fixture({word:'降',reading:'こう',lead:'descend',lang:'ja'});
  assert.equal(txt(ja.full(),'row-main'),'コウ');
});

test('the word web must not discard contradictory entry identity while simplifying captions',()=>{
  const h=fixture();
  delete h.D.dict['降雪']; // A possible deep lookup, with a stale cached alternative.
  h.rec.seq='12';
  assert.deepEqual(h.web(),[['降','',''],['雪','','']]);
});

test('standalone history must never re-resolve an old answer against the live dictionary',()=>{
  const h=fixture();
  const keptAnswer=lock({status:'available',head:'投票',reading:'とうひょう',meanings:['historical answer']});
  const saved=h.standalone({keptAnswer,reading:null},{lookup:fail});
  assert.equal(txt(saved,'headword'),'投票');assert.equal(txt(saved,'reading'),'とうひょう');
  assert.ok(saved.textContent.includes('historical answer'));
  checkTiles(saved,bare(['投','票']));
});

test('a saved answer or pending sense must not be routed through the isolated keyword exception',()=>{
  const h=fixture({word:'降',reading:'こう',lead:'descend'});
  checkTiles(h.standalone({sensePending:true}),bare(['降']));
  checkTiles(h.standalone({dictionaryError:true}),bare(['降']));
  checkTiles(h.standalone({keptAnswer:{status:'available',head:'降',reading:'こう',meanings:['historic']}}),bare(['降']));
});

test('stable IDs, cached glosses and entry-node identity cannot smuggle another reading into a slip',()=>{
  const h=fixture();
  checkQuick(h.quick({entryNode:{t:'word',id:'降雪',seq:'8',reading:'こうせつ'},
    token:{b:'降雪',seq:'7'},g:{...h.rec,seq:'7'}}),literal);
  checkQuick(h.quick({entryNode:{t:'word',id:'降雪',seq:'7',reading:'ふりゆき'},
    token:{b:'降雪',seq:'7'},g:{...h.rec,seq:'7'}}),literal);
});
