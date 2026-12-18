// Synthetic visits over published packages. No network, storage or personal data.
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {skyShelfOccurrence,skySourceOccurrence} from '../modules/example-library.mjs';
import {bindArticleBody} from '../modules/article-source.mjs';

const text=f=>readFileSync(new URL('../data/'+f,import.meta.url),'utf8');
const data=f=>JSON.parse(text(f));
const sky=data('share_alike/sky.json');
const files=['share_alike','original','proprietary_safe'].map(pool=>data(pool+'/sky-context.json'));
const articles=files.flatMap(f=>f.articles.map(a=>a.slice(1,6)));
const linked=new Set(files.flatMap(f=>f.links.map(row=>row[0])));
const ids=new Set(['aozora:051034','bunki-essay-n1-ise-time','real-hojoki','bunki-graded-n5-morning','aozora:000628']);
const rows=data('articles/index.json').articles.filter(p=>ids.has(p.id));
function visit(form='木',code='N3'){
  const wi=sky.words.findIndex(row=>row[0]===form);
  assert.ok(wi>=0&&!linked.has(form));
  const query={shelf:true,context:{articles:articles.map(a=>a.slice()),wordSent:{},wordSentAt:{}},
    wi,form,reading:sky.words[wi][1],code};
  const printed=rows.map(p=>({...p})),loads=[],paths=[];
  const host={
    current:()=>true,catalogue:()=>printed,eligible:p=>printed.includes(p)&&!p.hidden,
    hydrate(p){
      assert.ok(printed.includes(p));loads.push(p.id);
      if(!p.tokens)bindArticleBody(p,data('articles/'+p.file));
      return p;
    },
    loadText(f){
      assert.match(f,/^(?:articles\/shelf-links\.json|share_alike\/example-links\/lex-(?:manifest|\d\d)\.json|(?:share_alike|original|proprietary_safe)\/shelf-links\/\d\d\.json)$/);
      paths.push(f);return text(f);
    },
  };
  const resolve=async()=>{
    const result=await skyShelfOccurrence(query,host);
    assert.ok(loads.length<=4&&paths.length<=6);
    return result;
  };
  return {query,host,printed,loads,paths,resolve};
}


// A public text, synthetic controls and the real reader entry/return code.
// The room-bound listener is installed by renderReader's entry, never by the test.
const sourceText=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const app=sourceText('corridor.js');
function fn(name,src=app) {
  const at=src.indexOf('function '+name+'(');
  assert.ok(at>=0,name);
  return src.slice(at,src.indexOf('\n}',at)+2);
}
const entry=fn('renderReader').split('  const picture = readerPicture(p);')[0]+'\n}';
const resumeBody=sourceText('sky/star6/sky-web.js').match(/const resume = \(valid = [\s\S]*?\n            \};/u)[0];
const script=[
  ...['guardSkySourceInput','restoreSkySource','keepNavigationReturn','returnFromNavigation','back',
    'openPassage','readerWordKey','clearReaderReadings'].map(k=>fn(k)),
  app.includes('function bindSkySourceEscape(')?fn('bindSkySourceEscape'):'',
  'async '+fn('prepareSkySource').replace("await import('./modules/example-library.mjs')",'library'),
  fn('readerTokenAtIndex',sourceText('modules/dictionary.mjs')),
  fn('focusProseWord',sourceText('modules/study-host.mjs')),entry,resumeBody,
  '({prepareSkySource,renderReader,readerWordKey,back,resume})',
].join('\n');
async function excursion() {
  const h=visit(), noop=()=>{}, frames=[], inputs=[], claims=[], hits=[];
  const S={ready:true,view:'drift',stack:[],navigationReturns:[],readerPos:{},readerReturn:{view:'tray'},
    tabRoot:'drift',passageId:'prior',readerTake:{i:2},revealed:new Set([2]),glossed:new Set([3])};
  const document={hidden:false,activeElement:null,querySelector:q=>ctx.overlay&&q.includes(ctx.overlay)?{}:null,
    getElementById:id=>id==='reader'?reader:null};
  const token={isConnected:true,closest:()=>null,dataset:{index:'357'},matches:()=>true,
    scrollIntoView(){hits.push(357);},focus(){document.activeElement=this;}};
  const reader={querySelector:q=>q==='.tok[data-index="357"]'?token:null,querySelectorAll:()=>[]};
  const b={isConnected:true,focus(){document.activeElement=this;}};
  const note={scrollTop:0}, window={scrollY:25,scrollTo(_,y){this.scrollY=y;},
    addEventListener(type,handle,{signal}){inputs.push({type,handle,signal});}};
  let main, api;
  const ctx={S,document,window,AbortController,clearTimeout,library:{skySourceOccurrence,skyShelfOccurrence},
    D:{passages:h.printed,libraryDiscoverable:h.host.eligible},
    ensureArticle:h.host.hydrate,lookupArticleVisible:()=>true,
    fetchData:async file=>({ok:true,text:()=>h.host.loadText(file.slice(5))}),
    resolveSkyReading:(form,reading,current,ok)=>{claims.push([form,reading]);return ok({seq:'1534520'});},
    passage:()=>h.printed.find(p=>p.id===S.passageId),readerTokenPainters:new Map(),quietWordMarksEpoch:null,
    readerTicket:null,referenceLibrary:null,learningSourceVisit:null,pendingReferenceCollection:null,
    pageEpoch:1,readingVisits:0,targetedReadingVisit:-1,skyEntryRequest:0,recordEpoch:4,readerPosTimer:0,
    sealPending:null,sealStrip:null,ladderVisit:null,ladderReturning:null,readerLayers:null,worldPickerEls:null,
    personalHost:null,storeSealed:false,recordReady:e=>ctx.recordEpoch===e,
    keepScroll:noop,rememberSheet:noop,invokerKey:noop,readerTicketDeparture:noop,readerTicketReturned:noop,
    retireScaleReturn:noop,stopReadAloud:noop,syncReaderTakeSeal:noop,foldWordLadder:()=>false,
    roomTransitionUpdating:true,roomTransition:cb=>cb(),requestAnimationFrame:cb=>frames.push(cb),
    b,note,scroll:173,node:{getRootNode:()=>document},attached:()=>b.isConnected,retire:()=>{ctx.retired=true;},
    render(){
      if(main)main.isConnected=false;
      ctx.pageEpoch++;
      main={isConnected:true,toggleAttribute:noop,addEventListener(type,f){this[type]=f;}};
      if(S.view==='reader')api.renderReader(main);
    }};
  api=runInNewContext(script,ctx);
  const route=await api.prepareSkySource(h.query,()=>true);
  assert.ok(route?.preview?.valid());
  assert.equal(route.open(b,api.resume,ctx.attached),true);
  const flush=()=>{for(let i=0;i<30&&frames.length;i++)frames.shift()();assert.equal(frames.length,0);};
  flush();
  assert.equal(S.view,'reader');assert.equal(S.passageId,'aozora:051034');assert.deepEqual(hits,[357]);
  assert.equal(document.activeElement,token);assert.equal(S.readerTake,null);assert.equal(S.revealed.size,0);
  function fire(type){for(const x of inputs)if(x.type===type&&!x.signal.aborted)x.handle();}
  function escape(options={},word=false,root=main) {
    const e={target:token,key:'Escape',preventDefault(){this.defaultPrevented=true;},
      stopPropagation(){this.stopped=true;},...options};
    fire('keydown');
    if(word)api.readerWordKey(e,token,{});
    if(!e.stopped)root.keydown?.(e);
    return !!e.defaultPrevented;
  }
  return {S,ctx,note,document,b,token,api,flush,fire,escape,claims,main:()=>main};
}
test('bare Escape from 木 in 野ばら uses exactly the same one-step return as chrome Back',async()=>{
  for(const key of [true,false]){
    const x=await excursion();
    if(key)assert.ok(x.escape({},true),'a bare source word must walk back');else x.api.back();
    x.flush();
    assert.equal(x.S.view,'drift');assert.equal(x.S.navigationReturns.length,0);
    assert.equal(x.note.scrollTop,173);assert.equal(x.document.activeElement,x.b);
    assert.equal(x.S.readerTake.i,2);assert.deepEqual([...x.S.revealed],[2]);assert.deepEqual([...x.S.glossed],[3]);
    assert.equal(x.S.readerReturn.view,'tray');assert.equal(x.claims.length,1);
  }
});
test('a mark, a chooser, nested owners and a composing or held key keep first refusal',async()=>{
  const x=await excursion();
  x.S.readerTake={i:357};x.S.revealed.add(357);
  assert.ok(x.escape({},true));assert.equal(x.S.view,'reader');
  assert.equal(x.S.readerTake,null);assert.equal(x.S.revealed.size,0);
  for(const event of [{key:'Enter'},{repeat:true},{keyCode:229},{isComposing:true},{ctrlKey:true},
    {altKey:true},{metaKey:true},{shiftKey:true},{target:{closest:()=>({})}}])assert.equal(x.escape(event),false);
  x.escape({defaultPrevented:true});
  for(const k of ['sealStrip','sealPending','ladderVisit','ladderReturning','readerLayers','worldPickerEls','learningSourceVisit']){
    x.ctx[k]={};assert.equal(x.escape(),false,k);x.ctx[k]=null;
  }
  for(const layer of ['dialog[open]','#mini','#vocabulary-list-popover','#save-place-panel']){
    x.ctx.overlay=layer;assert.equal(x.escape(),false,layer);x.ctx.overlay=null;
  }
  for(const k of ['navOpen','strokes','readerTake']){x.S[k]={};assert.equal(x.escape(),false,k);x.S[k]=null;}
  x.S.stack.push({});assert.equal(x.escape(),false);x.S.stack.pop();
  assert.equal(x.S.view,'reader');assert.ok(x.escape({},true));assert.equal(x.S.view,'drift');
});
test('an invalidated article or a retired source control cannot trap the reader or get stale focus',async()=>{
  for(const reason of ['token','removed','new gesture']){
    const x=await excursion();
    x.ctx.resolveSkyReading=()=>assert.fail('never ask for a dictionary answer to leave');
    if(reason==='token'){const p=x.ctx.passage();p.tokens[357]={...p.tokens[357]};}
    if(reason==='removed')x.b.isConnected=false;
    assert.ok(x.escape({},true));assert.equal(x.S.view,'drift');
    if(reason==='new gesture')x.fire('wheel');
    x.flush();
    assert.notEqual(x.document.activeElement,x.b);
    assert.equal(!!x.ctx.retired,reason==='token');
  }
});
test('no stale transition can spend another frame or dismiss a later overlay',async()=>{
  for(const why of ['chooser','overlay','owner','frame','render','wheel','navigation','passage']){
    const x=await excursion();let later;
    x.ctx.roomTransition=cb=>{later=cb;};
    assert.ok(x.escape({},true));assert.equal(typeof later,'function');
    const prior=x.main();
    if(why==='chooser')x.ctx.overlay='#save-place-panel';
    if(why==='overlay')x.S.stack.push({});
    if(why==='owner')x.ctx.recordEpoch++;
    if(why==='frame')x.S.navigationReturns[0]={...x.S.navigationReturns[0]};
    if(why==='render')x.ctx.render();
    if(why==='wheel')x.fire('wheel');
    if(why==='navigation')x.S.navigationDepartures++;
    if(why==='passage')x.S.passageId='other';
    later();x.flush();assert.equal(x.S.view,'reader',why);assert.equal(x.S.navigationReturns.length,1);
    if(why==='render')assert.equal(x.escape({},false,prior),false);
  }
  const x=await excursion();delete x.S.navigationReturns[0].skySource;
  x.ctx.render();assert.equal(x.main().keydown,undefined);assert.equal(x.escape({},true),false);
});

test('A word without a sky caption borrows a literal line and an exact reader index only',async()=>{
  const h=visit();
  const proof=await h.resolve();
  assert.ok(proof);
  assert.equal(proof.seq,'1534520');
  assert.equal(proof.passage,'aozora:051034');
  assert.equal(proof.index,357);
  assert.equal(proof.sentence,'そして外へ出ると、はたして、太陽は木のこずえの上に元気よく輝いていました。');
  assert.equal(proof.sentence.slice(proof.from,proof.to),'木');
  assert.equal(proof.surface,'木');
  assert.equal(proof.reading,'き');
  assert.ok(proof.published()&&proof.validOccurrence());
  assert.ok(!('sense' in proof)&&!('answer' in proof)&&!('translation' in proof));
  assert.equal(h.loads.length,1);
  const p=h.printed.find(p=>p.id===proof.passage);
  assert.equal(p.text.slice(proof.start,proof.end),p.tokens[proof.index].s);
  assert.equal(p.text.slice(proof.sentenceStart,proof.sentenceEnd),proof.sentence);
  assert.deepEqual(h.query.context.wordSent,{});
  assert.deepEqual(h.query.context.wordSentAt,{});
  p.tokens[proof.index].entrySeq='9';assert.equal(proof.validOccurrence(),false);
  delete p.tokens[proof.index].entrySeq;assert.equal(proof.validOccurrence(),true);
  p.text+='x';assert.equal(proof.validOccurrence(),false);
  p.text=p.text.slice(0,-1);assert.equal(proof.validOccurrence(),true);
  p.hidden=true;assert.equal(proof.published(),false);
  p.hidden=false;p.tokens[proof.index]={...p.tokens[proof.index]};assert.equal(proof.validOccurrence(),false);
});

test('The rail changes the actual Japanese. An explicit word can keep a labelled off-band example',async()=>{
  for(const [form,code,id,index,level] of [
    ['木','N1','bunki-essay-n1-ise-time',17,'N1'],['水','N5','bunki-graded-n5-morning',28,'N5'],
    ['水','N1','real-hojoki',14,'N1+'],['木','N5','aozora:051034',357,'N3'],
  ]){
    const h=visit(form,code);
    const proof=await h.resolve();
    assert.ok(proof,form+code);
    assert.deepEqual([proof.passage,proof.index,proof.level],[id,index,level]);
    assert.equal(proof.surface,form);
    assert.equal(proof.sentence.slice(proof.from,proof.to),form);
    assert.equal(h.loads.length,1);
    assert.equal(new Set(h.paths).size,h.paths.length);
  }
});

test('A missing package, conflicting reading or a competing owner never supplies a substitute',async()=>{
  for(const change of [
    h=>{h.query.reading='もく'},h=>{h.query.seq='9'},h=>{h.query.code='N7'},
    h=>{h.query.skip=[1]},h=>{h.query.sense=0},h=>{h.query.private=true},
    h=>{h.query.context.wordSent[h.query.wi]=[1]},h=>{h.query.context.wordSentAt[h.query.wi]=[[1,1]]},
    h=>{h.query.context.articles=[]},h=>{h.host.current=()=>false},
    h=>{h.host.eligible=()=>false},h=>{h.host.loadText=()=>null},
    h=>{const get=h.host.loadText;h.host.loadText=f=>get(f)+(f.includes('shelf-links')?' ':'')},
    h=>{h.printed.push(...h.printed)},
  ]){
    const h=visit();change(h);
    assert.equal(await h.resolve(),null,String(change));
    assert.equal(h.loads.length,0);
  }
  const h=visit('山');
  assert.equal(await h.resolve(),null);
  assert.equal(h.loads.length,0);
  assert.equal(await skySourceOccurrence({context:h.query.context,wi:h.query.wi,form:'山',reading:'やま'},h.host),null);
});

test('Publication, held examples and mutations invalidate the specific row, even mid-load',async()=>{
  for(const props of [{personal:true},{hidden:true},{sourceContextRef:'x'},{by:'sensei'},
    {private:true},{userGenerated:true},{imported:true},{libraryCandidate:true},{published:false},
    {file:'archive/wrong.json'}]){
    const h=visit();for(const row of h.printed)Object.assign(row,props);
    assert.equal(await h.resolve(),null);assert.equal(h.loads.length,0);
  }
  for(const change of [
    (h,p)=>{p.text+='。'},(h,p)=>{p.tokens[357].s='気'},(h,p)=>{p.tokens[357].r='もく'},
    (h,p)=>{p.tokens[357].entrySeq='7'},(h,p)=>{h.host.current=()=>false},
    (h,p)=>{h.query.code='N5'},(h,p)=>{h.query.context.wordSent[h.query.wi]=[2]},
    (h,p)=>{h.printed[0]={...p}},(h,p)=>{p.hidden=true},
  ]){
    const h=visit(),hydrate=h.host.hydrate;
    h.printed.splice(0,h.printed.length,h.printed.find(p=>p.id==='aozora:051034'));
    h.host.hydrate=async p=>{hydrate(p);await Promise.resolve();change(h,p);return p};
    assert.equal(await h.resolve(),null,String(change));
    assert.equal(h.loads.length,1);
  }
});
