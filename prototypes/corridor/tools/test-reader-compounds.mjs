// Check the whole printed form through the real entry, return and saved excerpt boundaries.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const base=new URL('../',import.meta.url);
const read=file=>readFileSync(new URL(file,base),'utf8');
const load=file=>import(new URL('modules/'+file+'.mjs',base));
const {calendarExcerpt}=await load('calendar-context');
const {calendarView,calendarSlots,calendarMember}=await load('calendar-display');
const {planSafeClozePrompt}=await load('cloze-annotation-guard');
const {READER_SENSE_OFFSETS}=await load('reader-sense-boundaries');
const host=read('corridor.js'), dictionary=read('modules/dictionary.mjs'), worlds=read('modules/worlds.mjs');
const capture=read('modules/capture.mjs');
const dict=JSON.parse(read('data/share_alike/dict.json')).words;
const article=suffix=>JSON.parse(read('data/articles/bunki-graded-'+suffix+'.json'));
function fn(src,name) {
  const at=src.indexOf('\nfunction '+name+'(')+1,stop=src.indexOf('\n}',at);
  assert.ok(at>0&&stop>at,'Missing function '+name);
  return src.slice(at,stop+2);
}
function declaration(src,name) {
  const lines=src.split('\n'),at=lines.findIndex(s=>s.startsWith('const '+name+' = '));
  // one line, or a table down to its closing bracket
  const end=lines[at]?.endsWith(';')?at:lines.indexOf('];',at);
  assert.ok(at>=0&&end>=at,name);
  return lines.slice(at,end+1).join('\n');
}
function el(tag,cls='',text=''){
  const classes=new Set((cls||'').split(/\s+/u));
  return {tag,cls,text,children:[],dataset:{},events:{},attrs:{},
    append(...a){this.children.push(...a)},
    setAttribute(key,v){this.attrs[key]=v},
    addEventListener(name,cb){this.events[name]=cb},
    classList:{contains:c=>classes.has(c),toggle(){},add:c=>classes.add(c)},
  };
}
const flat=n=>typeof n==='string'?[]:[n,...n.children.flatMap(flat)];
const all=(n,c)=>flat(n).filter(e=>e.classList.contains(c));
function one(n,c){const r=all(n,c);assert.equal(r.length,1,c);return r[0]}
const body=n=>typeof n==='string'?n:n.tag==='rt'?'':n.text+n.children.map(body).join('');
const spelled=tokens=>tokens.map(t=>t.s).join('');
const once=n=>n.events.click({stopPropagation(){}});

// Actual production cut, boundaries, sense-expression rules, own-example
// construction, sentence door, target rendering, article link, restore
// callback and toolbar decision. No dictionary index, storage, layout,
// network or asynchronous reading resolution are injected into the test.
function boundary(p,{offsets=READER_SENSE_OFFSETS,lexicon=dict,frame=cb=>cb()}={}){
  const D={passages:[p],dict:lexicon,exampleDesk:{}};
  const S={view:'reader',passageId:p.id,stack:[],readerPos:{},dials:{kanji:0,furigana:0},readerTake:null};
  const seen={};
  const hooks={D,S,el,calendarExcerpt,calendarView,calendarSlots,calendarMember,planSafeClozePrompt,
    READER_SENSE_OFFSETS:offsets,markTeFormAuxiliaries(){},learnerSourceLabel:q=>q.title,
    installProseWordRoving(){},wordRow:pairs=>el('span','ink',pairs.map(a=>a.t).join('')),
    joyoPairs:pairs=>pairs,wireReaderWordMenu:(span,door)=>span.door=door,
    wordSaveFacts:(token,{from})=>({token,from}),readingToken:t=>t,
    tx:ja=>ja,withEn:n=>n,biLabel:el,exampleCredits:()=>[],creditSources(){},
    sentenceEnglish(_line,_p,ex){seen.english=ex},
    go:n=>seen.next=n,scaleNodeBelongs:()=>false,keepNavigationReturn(){},
    openPassage:(id,anchor)=>{seen.home={id,anchor};return real.restore(id,anchor)},
    requestAnimationFrame:frame,roomTransitionUpdating:true,pageEpoch:3,
    render(){},keepScroll(){},retireScaleReturn(){},stopReadAloud(){},
    passage:()=>p,window:{scrollY:730,scrollTo(_x,y){this.scrollY=y}},syncReaderTakeSeal(){},articleEnglish:()=>'',completeExampleEnglish(_line,node){seen.english=node},renderSentenceWords(){},GODAN_ROW(){},renderSentenceEnding(){},
    focusProseWord:node=>seen.focus=node,
    readerTokenAtIndex:()=>seen.span,
    document:{createTextNode:t=>el('#text','',t),querySelector:s=>
      s==='#reader .tok[data-index="'+seen.span?.dataset.index+'"]'?seen.span:null},
  };
  const allNames=(s,names)=>names.split(' ').map(n=>fn(s,n));
  const source=[
    ...'KATA_TO_HIRA_OFFSET READER_KANA TOKEN_CONTEXT annotationKana ANNOTATION_DIGITS SENSE_MUST_END SENSE_MUST_NOT SENSE_NUMBER SENSE_NUMBER_WORD'.split(' ').map(n=>declaration(host,n)),
    declaration(dictionary,'READER_COMPOUND_POS'),
    declaration(dictionary,'CUT_WORDS'),
    'let ladderVisit=null,recordEpoch=4,readingVisits=0,targetedReadingVisit=-1,pendingReaderTarget=null,learningSourceVisit=null;',
    ...allNames(host,'kataToHira markSenseContext ownSentenceExample calendarPlanForSentence renderSentenceTokens setReaderTake chromeKeepTarget'),
    ...allNames(dictionary,'exampleReadingStem lemmaTakesForm readerCompoundEnd readerJoinedToken readerRenderedTokens readerTokenAt glossaryCrossRefPlan senseNeighbours senseMustRun senseExpression exampleOwnRows exampleKanji exampleIdentity exampleTokenIsWord wordStandsAt displayPairs annotationPieceReadings annotationReadsAs phoneticAnnotationCandidates phoneticAnnotationRanges phoneticAnnotationIndices'),
    ...allNames(worlds,'sentenceSource sentenceDoor renderSentenceNode'),
    fn(capture,'readerTakeCurrent'),
    ...['joinedReaderTake'].filter(n=>host.includes('function '+n+'(')).map(n=>fn(host,n)),
    fn(dictionary,'sentenceReaderCut'),
    // Keep the sentence door spy separate from the complete production opening.
    'const restore=(()=>{\n'+fn(host,'openPassage')+'\nreturn openPassage;})();',
    fn(host,'restoreReaderTarget'),
    'return {restore,paint:restoreReaderTarget,changeRecord:()=>recordEpoch++,chromeKeepTarget,stage:v=>ladderVisit=v,markSenseContext,ownSentenceExample,renderSentenceTokens,renderSentenceNode,sentenceDoor,readerRenderedTokens,glossaryCrossRefPlan,group:(ex,source,target,annotations,plan)=>sentenceReaderCut(ex,source,target,annotations,plan,at=>at===ex.targetOffset).groups};',
  ].join('\n');
  const real=Function(...Object.keys(hooks),source)(...Object.values(hooks));
  real.markSenseContext(p.tokens,p.id);
  const rows=()=>real.readerRenderedTokens(p,real.glossaryCrossRefPlan(p));
  const own=(id,index,reading)=>real.ownSentenceExample({t:'word',id,reading,from:{passage:p.id,index}});
  function example(ex,target,extra={},className='example-ja'){
    const line=el('p',className);
    real.renderSentenceTokens(line,ex.tokens,{example:ex,targetId:target,contextId:ex.passage,
      start:ex.start,matches:t=>t===ex.tokens[ex.targetOffset],...extra});
    return line;
  }
  function sentence(ex,target){
    once(real.sentenceDoor(ex,target));
    assert.equal(seen.next.t,'sent');
    assert.equal(seen.next.tokens,ex.tokens,'Door kept raw sentence coordinates');
    const page=el('div','sheet');
    real.renderSentenceNode(page,seen.next);
    once(one(page,'sent-home'));
    return one(page,'sent-reader');
  }
  function show(index,end,word){
    const span=el('span','tok content');
    span.dataset={index:String(index),word,...(end==null?{}:{indexEnd:String(end)})};
    span.matches=()=>true;
    span.scrollIntoView=()=>{seen.scrolled=span};
    seen.span=span;
    return span;
  }
  return {S,seen,real,rows,own,example,sentence,show};
}

const examples=[
  ['n4-bicycle',4,'自転車','じてんしゃ'],
  ['n4-bicycle',86,'自転車','じてんしゃ'],
  ['n4-bicycle',156,'自転車','じてんしゃ'],
  ['n4-bookshop',6,'古本屋','ふるほんや'],
  ['n5-station',43,'会社員','かいしゃいん'],
  ['n3-zoka-sanjin-morning',2,'図書館','としょかん'],
  ['n4-market',128,'教科書','きょうかしょ'],
  ['n3-kojiki-book',314,'登場人物','とうじょうじんぶつ'],
  ['n3-gratitude-week',3,'日本語','にほんご'],
  ['n3-gratitude-week',168,'日本語','にほんご'],
  ['n3-thanks-before-help',30,'喫茶店','きっさてん'],
];
for(const [name,index,word,reading] of examples){
  test('Word page and live sentence preserve '+word+' at '+name+' #'+index,()=>{
    const p=article(name),before=JSON.stringify(p.tokens);
    const h=boundary(p),row=h.rows().find(t=>t.index===index);
    assert.deepEqual([row?.token.s,row?.token.r,row?.token.readerSourceEnd],[word,reading,index+1],'Existing reader decision');
    assert.notEqual(p.tokens[index].s,word,'This must exercise a split source');
    const ex=h.own(word,index,reading);
    assert.equal(ex.start+ex.targetOffset,index);
    assert.equal(ex.tokens[ex.targetOffset],p.tokens[index]);
    const own=h.example(ex,word),sealed=one(own,'example-hit');
    assert.equal(body(own),spelled(ex.tokens));
    assert.equal(body(sealed),word);
    assert.equal(sealed.door,undefined,'Sealed word has no second door');
    assert.equal(own.dataset.sentenceTokens,'');
    const live=h.sentence(ex,word),hit=one(live,'example-hit');
    assert.equal(body(live),spelled(ex.tokens));
    assert.equal(body(hit),word);
    assert.equal(hit.dataset.proseLabel,word);
    assert.deepEqual(hit.door.target,{kind:'word',id:word});
    assert.equal(hit.door.copyText,word);
    const save=hit.door.save();
    assert.equal(save.token.r,reading);
    assert.equal(save.token.readerSourceEnd,index+1);
    assert.deepEqual(save.from,{passage:p.id,index});
    assert.equal(h.seen.english.tokens,ex.tokens);
    assert.equal(h.seen.english.start,ex.start);
    assert.deepEqual(h.seen.home,{id:p.id,anchor:{index}});
    h.S.dials.kanji=2;
    assert.equal(body(one(h.sentence(ex,word),'example-hit')),reading,'All-kana uses the reader’s own pairs');
    assert.equal(JSON.stringify(p.tokens),before,'No edits to source or card tokens');
  });
  test('Restored article and toolbar agree with the printed '+word+' at '+name+' #'+index,()=>{
    const p=article(name),h=boundary(p),span=h.show(index,index+1,word);
    h.real.restore(p.id,{index});
    assert.equal(h.seen.focus,span);
    assert.equal(h.seen.scrolled,span);
    assert.deepEqual(h.S.readerTake,{id:word,p:p.id,index});
    const keep=h.real.chromeKeepTarget();
    assert.equal(keep?.label,word);
    assert.equal(keep.token.r,reading);
    assert.deepEqual(keep.from,{passage:p.id,index});
    h.S.readerTake={id:p.tokens[index].b,p:p.id,index};
    assert.equal(h.real.chromeKeepTarget(),null,'Reject a stale first-piece take');
  });
}

function repeat(){
  const src=article('n4-bicycle');
  const link=src.tokens.find(t=>t.s==='と');
  const stop=src.tokens.find(t=>t.s==='。');
  const tokens=[src.tokens[84],...src.tokens.slice(4,6),link,...src.tokens.slice(86,88),src.tokens[88],stop];
  return {id:'synthetic-repeat',title:'synthetic repeat',text:spelled(tokens),tokens,paras:[]};
}
test('Same spelling twice, target second, and the following token keeps its original absolute offset',()=>{
  const p=repeat(),h=boundary(p),ex=h.own('自転車',4,'じてんしゃ');
  assert.equal(ex.targetOffset,4);
  const live=h.sentence(ex,'自転車');
  const both=all(live,'sentence-tok').filter(n=>n.dataset.proseLabel==='自転車');
  assert.equal(both.length,2);
  assert.equal(one(live,'example-hit'),both[1]);
  assert.deepEqual(both.map(n=>n.door.save().from.index),[1,4]);
  assert.equal(all(live,'sentence-tok').find(n=>n.dataset.proseLabel==='が').door.save().from.index,6);
  assert.deepEqual(h.seen.home,{id:p.id,anchor:{index:4}});
  const sealed=h.example(ex,'自転車');
  assert.equal(body(sealed),p.text);
  assert.equal(body(one(sealed,'example-hit')),'自転車');
  const first=all(sealed,'sentence-tok').filter(n=>n.dataset.proseLabel==='自転車');
  assert.equal(first.length,1);
  assert.equal(first[0].door.save().from.index,1);
});
test('Never move the mark to another repeat when the selected split loses its proof',()=>{
  const cases=[
    ['paragraph break',p=>p.paras=[5]],
    ['reading mismatch',p=>p.tokens[5].r='くるま'],
    ['kana pair mismatch',p=>p.tokens[5].f=[{t:'車',r:'くるま'}]],
    ['orthography mismatch',p=>p.tokens[5].f=[{t:'社',r:'しゃ'}]],
    ['authored token',p=>p.tokens[5].rs='markup'],
    ['authored article',p=>p.rubySource='markup'],
    ['sense',p=>p.tokens[5].sense={seq:'123',k:0}],
    ['sequence',p=>p.tokens[5].seq='123'],
    ['source mismatch',p=>p.text+='別'],
  ];
  for(const [name,mutate] of cases){
    const p=repeat();mutate(p);const h=boundary(p);
    const ex={passage:p.id,start:0,targetOffset:4,tokens:p.tokens.slice(),own:true};
    const line=h.example(ex,'自転車');
    assert.equal(all(line,'example-hit').length,0,name);
    assert.equal(body(line),spelled(p.tokens),name);
  }
  const p=repeat(),ex={passage:p.id,start:0,targetOffset:4,tokens:p.tokens.slice(),own:true};
  for(const options of [{offsets:{[p.id]:[5]}},{lexicon:{...dict,自転車:{r:'べつ'}}}]){
    const h=boundary(p,options);
    assert.equal(all(h.example(ex,'自転車'),'example-hit').length,0);
  }
  const h=boundary(p),source={passage:p.id,index:0},plan=calendarExcerpt(ex,p);
  assert.ok(h.real.group);
  assert.equal(h.real.group(ex,source,'自転車',new Set([5]),plan).size,0);
  const byIndex=[...plan.byIndex];byIndex[4]={status:'withheld'};
  assert.equal(h.real.group(ex,source,'自転車',new Set(),{...plan,byIndex}).size,0);
  assert.equal(h.real.group(ex,{...source,index:1},'自転車',new Set(),plan).size,0);
  assert.equal(all(h.example(structuredClone(ex),'自転車'),'example-hit').length,0);
});
test('A counter, an inflected verb, hidden prompts and a bank example do not enter the compound path',()=>{
  const clock=article('n3-nakaima-diary'),time=boundary(clock);
  assert.equal(spelled(clock.tokens.slice(0,3)),'六時半');
  assert.equal(time.rows().find(row=>row.index===1)?.token.s,'時');
  const p=article('n4-bicycle'),h=boundary(p);
  // the node of a core word read as the core reads it names no reading (the door here is the raw token, read いい)
  const verb=h.own('言う',95);
  assert.equal(body(one(h.sentence(verb,'言う'),'example-hit')),'言い');
  assert.equal(one(h.example(verb,'言う',{targetLive:true}),'example-hit').door.target.id,'言う');
  const ex=h.own('自転車',86,'じてんしゃ');
  const protectedCases=[
    [{hideTarget:true,answerReadings:['じてんしゃ']},'review-cloze'],
    [{hideReadingAnnotations:true,answerReadings:['じてんしゃ']},'review-cloze'],
    [{hideTarget:true},'example-ja'],
    [{targetLive:true},'review-cloze'],
  ];
  // Compare to the existing non-article path, including a withheld outcome.
  const state=n=>[body(n),n.dataset.clozeWithheld,all(n,'sentence-tok').map(s=>s.dataset.proseLabel)];
  for(const [options,cls] of protectedCases){
    const actual=h.example(ex,'自転車',options,cls);
    const reference=h.example({...ex,own:false},'自転車',options,cls);
    assert.deepEqual(state(actual),state(reference));
    assert.ok(!all(actual,'sentence-tok').some(t=>t.dataset.proseLabel==='自転車'));
  }
  const bank={bank:true,sid:1,tokens:ex.tokens.slice(),targetOffset:ex.targetOffset};
  assert.equal(all(h.example(bank,'自転車'),'sentence-tok').some(t=>t.dataset.proseLabel==='自転車'),false);
  assert.equal(h.own('自転車',86,'べつ'),null);
});
test('Stale joined range, interior anchor, explicit opt-out, stage priority, ordinary one-token word',()=>{
  const p=article('n5-station'),h=boundary(p);
  const span=h.show(43,44,'会社員');
  const take={id:'会社員',p:p.id,index:43};
  h.S.readerTake=take;
  assert.equal(h.real.chromeKeepTarget()?.label,'会社員','A tap before the mini opens must have a complete Save target');
  h.real.restore(p.id,{index:44,selectTarget:false});
  assert.equal(h.S.readerTake,take);
  h.real.restore(p.id,{index:44});
  assert.equal(h.S.readerTake,null);
  for(const attrs of [{indexEnd:'99'},{indexEnd:'43'},{word:'会社'},{index:'42'}]){
    h.S.readerTake=take;
    h.show(43,44,'会社員');Object.assign(h.seen.span.dataset,attrs);
    assert.equal(h.real.chromeKeepTarget(),null);
  }
  h.show(43,44,'会社員');
  p.tokens[44].rs='markup';
  assert.equal(h.real.chromeKeepTarget(),null);
  delete p.tokens[44].rs;
  p.tokens[44].f=[{t:'員',r:'べつ'}];
  assert.equal(h.real.chromeKeepTarget(),null);
  p.tokens[44].f=[{t:'員',r:'いん'}];
  p.tokens[44].r='べつ';
  assert.equal(h.real.chromeKeepTarget(),null);
  const other={label:'別の語'};
  h.real.stage({rung:'stage',saveFacts:()=>other});
  assert.equal(h.real.chromeKeepTarget(),other,'An open stage still owns Save');
  h.real.stage(null);
  const doc=article('n4-bicycle'),single=boundary(doc);
  single.show(95,null,'言う');single.real.restore(doc.id,{index:95});
  assert.equal(single.real.chromeKeepTarget().token.s,'言い');
});
test('ruby for a different spelling cannot rewrite even one kanji in any dial',()=>{
  const make=S=>Function('S','joyoPairs',fn(dictionary,'displayPairs')+'\nreturn displayPairs;')(S,x=>x);
  for(const kanji of [0,1,2]){
    const display=make({dials:{kanji}});
    for(const f of [[{t:'自転社',r:'じてんしゃ'}],[null],[],['自転車'],{}]){
      const token=Object.freeze({s:'自転車',r:'じてんしゃ',f});
      assert.deepEqual(display(token),[{t:'自転車'}]);
    }
    const good={s:'自転車',r:'じてんしゃ',f:[{t:'自転',r:'じてん'},{t:'車',r:'しゃ'}]};
    assert.equal(display(good).map(x=>x.t).join(''),kanji===2?'じてんしゃ':'自転車');
    assert.deepEqual(display({s:'車',r:'くるま'}),[{t:kanji===2?'くるま':'車'}]);
  }
});


test('Only mounted prose consumes a pending return once, including a delayed reading and a replaced visit',()=>{
  const frames=[], calls=[], p=article('n4-bicycle');
  const {S,real,show,seen}=boundary(p,{frame:cb=>frames.push(cb)});
  const place=index=>{
    seen.span=null;
    real.restore(p.id,{index,selectTarget:false});
  };
  const paint=index=>{
    const body={isConnected:true};
    const span=show(index,null,p.tokens[index].s);
    span.scrollIntoView=()=>calls.push(index);
    real.paint(body);
    return body;
  };
  const flush=()=>{for(const cb of frames.splice(0))cb()};
  const render=fn(host,'renderReader');
  const wait=render.indexOf('if (waitForReaderNameReadings(main, reader, p)) return;');
  const attach=render.indexOf('main.append(readerHelp(), reader);');
  assert.ok(wait>=0&&attach>wait&&render.indexOf('restoreReaderTarget(reader)')>attach);
  place(1);flush();paint(1).isConnected=false;flush();
  assert.deepEqual(calls,[]);
  paint(1);place(2);flush();
  S.stack.push({});paint(2);flush();S.stack.pop();
  assert.deepEqual(calls,[]);
  paint(2);paint(2);flush();paint(2);flush();
  assert.deepEqual(calls,[2]);
  place(3);paint(3);real.changeRecord();flush();
  assert.deepEqual(calls,[2]);
  assert.equal(S.readerTake,null);
});
