/* global queueMicrotask, setImmediate */
// Node-only behavioral contract. Execute the card mark, reader and dialog closures from the supplied source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const base = 'prototypes/corridor/';
const code = path => readFileSync(base + path, 'utf8');
const load = path => import(pathToFileURL(resolve(base + path)));
const { pageLightHost } = await load('modules/room-host.mjs');
const { createPageLightRoom } = await load('modules/rooms/page-light/index.mjs');
const layer = await load('modules/voice-layer.mjs');
const speech = await load('modules/nihongo-speech/audio/speech-text.mjs');
const { neverHeard } = await load('modules/day-articles.mjs');
const { voiceKeyOf, unspokenRanges, spokenText } = await load('modules/voice-seam.mjs');
const { answerReads } = await load('modules/card-audio.mjs');
const voice = code('modules/voice-layer.mjs'), modal = code('living-world/lw-modal.mjs');
function area(source, start, end) {
  const at=source.indexOf(start), next=source.indexOf(end,at+start.length);
  assert(at>=0 && next>at, 'retain integration boundary '+start);
  return source.slice(at,next);
}
const simple = value => String(value||'').normalize('NFC').replace(/\s+/gu,'');
const joined = plan => simple((plan?.sentences||plan||[]).map(s=>s.text).join(''));
const n = (cls,...kids) => {
  const listeners=new Map(), attrs={};
  const out={nodeType:1,tagName:'SPAN',className:cls,dataset:{},childNodes:[],isConnected:true,
    classList:{contains:c=>cls.split(/\s+/).includes(c)},
    getAttribute:k=>attrs[k]??null,setAttribute:(k,v)=>attrs[k]=String(v),hasAttribute:k=>k in attrs,
    append(...nodes){for(let v of nodes){if(typeof v==='string')v={nodeType:3,nodeValue:v,textContent:v};v.parentElement=out;out.childNodes.push(v)}},
    addEventListener(key,fn){listeners.set(key,[...(listeners.get(key)||[]),fn])},
    dispatch(key='click',extra={}){for(const fn of listeners.get(key)||[])fn({target:out,stopPropagation(){},preventDefault(){},...extra})},
    click(){this.dispatch()},matches(sel){return sel.split(',').some(s=>s.trim().split('.').slice(1).every(c=>this.classList.contains(c))&&s.includes('.'))},
    closest(sel){if(this.matches(sel))return this;for(let el=this.parentElement;el;el=el.parentElement)if(el.matches(sel))return el;return null},
    querySelectorAll(sel){const all=[];for(const v of out.childNodes){if(v.nodeType!==1)continue;if(v.matches(sel))all.push(v);all.push(...v.querySelectorAll(sel))}return all},
    querySelector(sel){return this.querySelectorAll(sel.replace(/^:scope\s*>\s*/,''))[0]||null},
    get textContent(){return this.childNodes.map(x=>x.textContent).join('')}
  };
  out.append(...kids);return out;
};
const elem=(tag,...children)=>Object.assign(n('',...children),{tagName:tag.toUpperCase()});
const ruby=()=>elem('ruby','森',elem('rt','もり'),elem('rp','（読み）'));
const full='朝です。森へ行きました。帰りました。';
function deck(blank=false) {
  const pre=n('kp-ctx',n('kp-s','朝です。'),elem('button','前の文をすべて表示'));
  const focus=n('kp-s',blank?n('kp-blank','〔隠す〕'):n('kp-target',ruby()),'へ行きました。');focus.dataset.focus='1';
  const tail=n('kp-ctx',n('kp-s','帰りました。'));
  const sentence=n('kp-sentence',pre,focus,tail);
  const brow=n('kp-eyebrow'),word=n('kp-word',n('kp-term','森'),n('kp-reading','もり'));
  const answer=n('kp-answer',word,n('kp-def','木が多い。'),n('kp-note-passage','緑です。'));
  const card=n('kp-card',n('kp-chips',brow),sentence,...(blank?[n('kp-choices','誤答')]:[answer]));
  card.dataset.card='test-card';card.dataset.zoom='focus';card.dataset.kind='go';
  const get=card.querySelector.bind(card);
  card.querySelector=sel=>sel.includes('data-focus')?focus:sel.startsWith('#')?null:get(sel);
  const root={querySelectorAll:s=>s.includes('.kp-card')?[card]:[]};
  return {card,brow,root,word,sentence};
}
const tx=(ja,en)=>en||ja;
const env={manualPassage:false,previewClient:null,voiceless:()=>false,articleHeard:()=>true,turnOf:new Map(),...layer,...speech,voiceKeyOf,unspokenRanges,answerReads,tx,host:{bySelf:()=>false},doc:{},SKIP:new Set(['RT','RP','BUTTON','SCRIPT','STYLE','SVG','INPUT','TEXTAREA','SELECT'])};
function rules(){
  return runInNewContext(area(voice,'const RULES = [','function makeMark(')+'\nRULES',{...env});
}
test('a tapped legacy answer includes every passage sentence and preserves word, definition and note order',()=>{
  const fixture=deck(),reads=[];
  const mount=runInNewContext(area(voice,'function mountStudyCard(','function mountDeckFront(')+'\nmountStudyCard',{
    ...env,VOICE_WORDS:{listen:['聞く','Listen']},cardMark:id=>Object.assign(n('card-voice'),{id}),
    wordSaid:(text,word)=>layer.wordVoiceRequest(text,word,null,'もり'),
    speakFrom:(btn,plan)=>reads.push(plan),saidCard:null});
  mount(fixture.root);assert.equal(reads.length,0);
  const control=fixture.word.childNodes.find(el=>el.id==='kp-listen-word');assert(control);
  control.click();assert.equal(reads.length,1);
  assert.equal(joined(reads[0]),'森'+full+'木が多い。緑です。');
  assert.equal(reads[0].sentences[0].reading,'もり','the word is said as written, its reading beside it');
});
test('on the deck, passage means all surrounding sentences in both zoom settings, not the answer',()=>{
  const rule=rules().find(r=>r.id==='deck-passage');assert(rule,'primary deck-passage mark');
  assert.match(rule.find,/\.kp-eyebrow/);
  for(const zoom of ['full','focus']){
    const {brow,card,sentence}=deck();card.dataset.zoom=zoom;
    assert.equal(joined(rule.read(brow)),full);
    sentence.append(n('kp-s','また明日。'));
    assert.equal(joined(rule.read(brow)),full+'また明日。','re-read the current DOM');
    const q=deck(true);assert.equal(joined(rule.read(q.brow)),'朝です。へ行きました。帰りました。');
  }
});
test('cloze and reading questions omit hidden answers, hints, untrusted input, readings and controls',()=>{
  const rule=rules().find(r=>r.id==='review-passage');assert(rule,'primary review-passage mark');
  assert.match(rule.find,/\.review-cloze/);assert.match(rule.find,/\.sentence-recall-cue/);
  const cases=[['review-cloze','＿＿＿'],['sentence-recall-cue',n('sentence-gap','［ … ］')],['sentence-recall-cue',n('sentence-answer','森')]];
  for(const [cls,slot] of cases){
    const hidden=n('', '言わない');hidden.hidden=true;
    const aria=n('', '読まない');aria.setAttribute('aria-hidden','true');
    const p=n(cls,'朝です。',slot,'へ行きました。',elem('button','操作'),n('say-note','通知'),hidden,aria,'帰りました。');
    const face=n('review-face',p,n('sentence-response-text','私の回答'));face.dataset.cardFace='question';
    assert.equal(joined(rule.read(p)),'朝です。へ行きました。帰りました。');
    if(slot.className==='sentence-answer'){delete face.dataset.cardFace;assert.equal(joined(rule.read(p)),full);}
  }
});
test('passage controls use the owned keyboard/tap handler and distinct localized passage name',()=>{
  const mark=area(voice,'function makeMark(','let openedPage');
  const mount=area(voice,'function mountMarks(root','mountStudyCard(root);');
  assert.match(mark+mount,/onlyItsOwn\s*\(\s*mark\s*\)/);
  for(const key of ['deck-passage','review-passage']) assert((mark+mount).includes(key),'isolate '+key+' from card activation');
  assert.match(voice,/Listen to (?:the )?(?:whole |full )?passage/i);
  assert.match(voice,/文章を聞く|全文を聞く/);
  assert.match(mount,/rule\.read\(node\)/);
  assert.match(voice,/cardMark\('kp-listen-front'\)/);
  assert.match(voice,/cardMark\('kp-listen-word'\)/);
});

function reader(parts,annotate=false) {
  const content=['朝です。','森へ行きました。','帰りました。'],p={id:'unit',tokens:content.map(s=>({s}))};
  const nodes=p.tokens.map((t,i)=>({dataset:{index:String(i)},closest(){return this}}));
  if(annotate){p.tokens.push({s:'（もり）'});nodes.push({dataset:{index:'3',readerAnnotation:'true'},closest(){return this}})}
  const root={querySelectorAll:()=>nodes},doc={getElementById:id=>id==='reader'?root:null};
  const clips=parts.map((text,i)=>typeof text==='object'?text:({text,src:'recorded-'+i}));
  const host={narration:()=>clips};
  const body=area(voice,'function readerTokens(','const readerActive =')+'\n'+
    area(voice,'const readerApi = {','toggle(p) {')+'};\n({plans:articleSentences(p),state:readerApi.state(p)})';
  const state=runInNewContext(body,{...env,neverHeard,spokenText,doc,p,host,reader:{pid:null,rate:1},readerActive:()=>false,
    QUOTES:/[\s「」『』“”"']/gu,seam:{cannot:()=>null},VOICE_SOURCES:{recorded:['録音','recorded'],server:['声','voice']}});
  return {plans:Array.from(state.plans),state:state.state};
}
test('exact complete recordings retain their clips, source, order and repeated text alignment',()=>{
  for(const clips of [['朝です。','森へ行きました。','帰りました。'],['「朝です。」',' 森へ行きました。帰りました。']]){
    const {plans,state}=reader(clips);
    assert.equal(state.narrated,true);assert.equal(plans.length,clips.length);
    assert.deepEqual(plans.map(p=>p.recorded?.src),clips.map((_,i)=>'recorded-'+i));
    assert(plans.every(s=>s.els.length>0));
  }
});
test('partial, stale, empty, reordered or duplicated narration must never replace a complete read',()=>{
  for(const clips of [[],['森へ行きました。'],['帰りました。','森へ行きました。','朝です。'],['朝です。','朝です。','帰りました。'],['昨日です。','森へ行きました。','帰りました。'],[full,'後書き。'],['',full]]){
    const {plans,state}=reader(clips,true);
    assert.equal(state.narrated,false,JSON.stringify(clips));
    assert.equal(joined(plans),full);assert.equal(plans.length,3);assert(plans.every(p=>!p.recorded&&p.els.length===1));
    assert.match(state.note,/^(?:全3文|3 sentences)$/u,'the bar counts sentences; it never names the machine that speaks');
  }
});
test('only the primary Living World control reads each displayed passage, with recall help still recorded',async()=>{
  const listen=area(modal,"dialog.addEventListener('click', async","el('s3-input').addEventListener('input'");
  const cur={term:'森',beginnerWord:{word:'森林'},wordSpec:{warmPassage:'暖かい朝です。森へ行きます。',coldPassage:'別の日です。森から帰りました。'}};
  for(const [view,step,act,expected,help] of [
    ['scene',1,'voice',cur.term,0],['craft',1,'voice-kanji','森林',0],
    ['master',2,'voice',cur.wordSpec.warmPassage,0],['master',2,'s2-hear',cur.wordSpec.warmPassage,0],
    ['master',3,'s3-ear',cur.term,1],['master',3,'voice',cur.wordSpec.coldPassage,1]
  ]){
    const said=[],noted=[];let handler;
    const shownCues=new Set(),requests=[];
    const notice=area(modal,'function clearVoiceStatus()', 'let cur = entry');
    runInNewContext(notice+'\n'+listen,{view,step,cur,s3Solved:false,dialog:{addEventListener:(k,h)=>handler=h},
      alive:true,lessonVisit:1,voiceStatusReq:0,voiceStatusTimer:0,voiceStatus:{},s3Help:[],shownCues,
      voiceKey:()=>cur.term,s3Key:()=>cur.term,isJudged:()=>true,s3ChoicesGiven:()=>false,
      readingPrompt:{text:cur.wordSpec.coldPassage},audio:{paired:true,speak:(text,opts)=>{said.push(text);requests.push(opts);return true}},
      noteReadingHelp:h=>noted.push(h)});
    await handler({target:{closest:s=>s==='[data-act]'?{dataset:{act}}:null}});
    assert.deepEqual(said,[expected],act);assert.deepEqual(noted,help?['audio-reading']:[]);
    assert.equal(requests.length,1);assert.equal(requests[0].press,true);
    assert.equal(requests[0].cardKey,cur.term);
    if(act!=='s3-ear')assert.ok(shownCues.has(cur.term));
  }
});


// The complete layer is installed in memory with the real module helpers and no device or HTTP access.
// Only IO, audio, the seam boundary and the minimum nodes used by the controls are synthetic.
const imports={};
for(const [,names,ref] of voice.matchAll(/^import \{([^}]+)\} from ['"]\.\/([^'"]+)['"];?$/gm)){
  const library=await load('modules/'+ref);
  for(const name of names.split(',').map(s=>s.trim()).filter(Boolean)){
    assert(Object.hasOwn(library,name),name);
    imports[name]=library[name];
  }
}
const noop=()=>{};
function element(tag,cls,...kids){
  const x=n(cls||'',...kids);x.tagName=tag.toUpperCase();x.classList.toggle=noop;
  x.getClientRects=()=>[];x.removeAttribute=noop;x.blur=noop;x.contains=t=>t===x||x.childNodes.some(a=>a===t||a.contains?.(t));
  return x;
}
const local='http://127.0.0.1:19811/next/';
const main='Listen to the whole passage';
const marker=(x,name)=>x.childNodes.filter(s=>s?.dataset?.voiceSay===name);
const mark=(x,name)=>{
  const marks=marker(x,name);assert.equal(marks.length,1,name+' active');
  const b=marks[0];assert.equal(b.type,'button');assert.equal(b.tagName,'BUTTON');
  assert.equal(b.getAttribute('aria-label'),main);assert.equal(b.title,main);return b;
};
function mounted({id='synthetic-deck-001',front=false,blank=false}={}){
  const fixture=deck(blank),{card}=fixture;
  card.dataset.card=id;
  if(front&&!blank)card.childNodes=card.childNodes.filter(t=>t.className!=='kp-answer');
  const original=card.querySelector.bind(card);
  card.querySelector=selector=>{
    if(selector.startsWith('#'))return card.querySelectorAll('.card-voice').find(t=>t.id===selector.slice(1))||null;
    if(selector==='.kp-sentence .kp-target')return original('.kp-target');
    return original(selector);
  };
  const target=card.querySelector('.kp-target');
  card.contains=t=>t===target||t===card||card.querySelectorAll('.card-voice').includes(t);
  const old=card.closest.bind(card);card.closest=s=>s==='.kp .kp-card'?card:old(s);
  if(target){const before=target.closest.bind(target);target.closest=s=>s==='.kp .kp-card'?card:s.includes('.kp-sentence .kp-target')?target:before(s)}
  return {...fixture,target};
}
function rehearsal({url=local,secure=true,framed=false,manualPassage=true,auto=true,fixture=null,cue=null,frontButton=null,clientGiven=true,extraRule=null}={}){
  const reads=[],warms=[],timers=[],touches={stops:0,stores:0,constructed:0};
  const view={navigator:{userActivation:{hasBeenActive:true}},location:new URL(url),isSecureContext:secure,
    MutationObserver:class {observe(){}},clearTimeout:noop,setTimeout(f,ms){if(ms===16)timers.push(f);return 1}};
  view.self=view;view.window=view;view.top=framed?{}:view;
  const doc={
    baseURI:url,defaultView:view,location:view.location,hidden:false,body:n(''),documentElement:n(''),addEventListener:noop,
    querySelector:s=>s.includes('review-cloze')&&cue?.className==='review-cloze'?cue:null,
    querySelectorAll(s){
      if(extraRule&&s.includes(extraRule.find))return [extraRule.node];
      if(s==='.kp .kp-card')return fixture?[fixture.card]:[];
      if(s==='.kp .kp-card .kp-eyebrow')return fixture?[fixture.brow]:[];
      if(cue&&s.includes('p.review-cloze')&&s.includes('p.sentence-recall-cue'))return [cue];
      return [];
    },
    getElementById(id){return id==='card-say-front'?frontButton:fixture?.card.querySelector('#'+id)||null}
  };view.document=doc;
  const fakeClient=()=>({ready:async()=>{},paired:()=>false,configured:()=>true,speak:()=>assert.fail('real voice is never reached')});
  const production=fakeClient(),preview={...fakeClient(),manualPassage};
  let chosen=null,selection=null,live=null;
  const seam={
    stop(){touches.stops++;if(live)live.ended=true;live=null},
    read(opts){
      reads.push(opts);
      const owner={ended:false,state:'playing',stop(){owner.ended=true},cut:noop};
      live=owner;
      if(opts.room)queueMicrotask(()=>{owner.ended=true;opts.onState?.('done')});
      return owner;
    },
    warm:p=>warms.push(p),active:()=>live,cannot:()=>null,status:()=>({paired:false,configured:true,last:{source:'none'}}),refreshBudget:async()=>{}
  };
  const sandbox={...imports,URL,document:doc,location:view.location,self:view,top:view.top,window:view,isSecureContext:secure,
    createAudioPlayer:()=>({}),pageTimer:()=>noop,
    createDeviceTokenStore:()=>{touches.stores++;return {}},createVoiceClient:()=>{touches.constructed++;return production},
    createPocketPlayer:()=>({player:{},onOutsidePause:noop}),createClipStore:()=>({ready:async()=>{}}),
    createIndexedDbClipStorage:()=>({}),gapSleep:()=>noop,createVoiceSeam:o=>{chosen=o.client;return seam},
    createBands:()=>({shown:false,hide:noop}),createReaderMediaSession:()=>({show:noop,clear:noop}),installReadSelection:o=>{selection=o;return {stop:noop}}
  };
  const install=runInNewContext(voice.replace(/^import [^\n]+$/gm,'').replace(/^export /gm,'')+'\ninstallVoiceLayer',sandbox);
  const host={tx,document:doc,bySelf:()=>auto,view:()=>cue?'review':'deck',passage:()=>null,
    cardRevealed:()=>cue?.parentElement?.dataset?.cardFace!=='question',
    deckWordReading:async()=>'もり',deckWordTerm:async()=>'森',quiet:noop,el:element,uiIcon:()=>element('svg',''),
    ...(clientGiven?{previewVoiceClient:preview}:{})};
  const api=install(host);
  const flush=async()=>{for(const tick of timers.splice(0))tick();await new Promise(resolve=>setImmediate(resolve))};
  return {api,doc,reads,warms,touches,chosen,preview,production,selection,flush};
}
test('manual preview requires exactly one secure opted-in local top-level HTTP origin with a non-default port',async()=>{
  for(const config of [{},{url:'http://127.0.0.1:18642/next/?deck=n2'}]){
    const s=rehearsal(config);await s.flush();assert.equal(s.chosen,s.preview);assert.equal(s.touches.stores,0);assert.equal(s.touches.constructed,0)
  }
});
test('off switch, absent adapter, nonloopback, subframe, wrong transport and insecure contexts never install the adapter or new marks',async()=>{
  for(const cfg of [{manualPassage:false},{manualPassage:'true'},{clientGiven:false},{secure:false},{framed:true},
    ...['http://localhost:1234/','http://[::1]:1234/','http://127.0.0.1/','http://127.0.0.1:80/',
      'https://127.0.0.1:1234/','http://127.0.0.1.example.invalid:1234/','https://example.invalid/'].map(url=>({url}))]){
    const fixture=mounted(),cue=n('review-cloze','空です。');n('review-face',cue);
    const s=rehearsal({...cfg,fixture,cue,auto:false});await s.flush();
    assert.equal(s.chosen,s.production,JSON.stringify(cfg));assert.equal(s.touches.constructed,1);
    assert.equal(marker(fixture.brow,'deck-passage').length,0);assert.equal(marker(cue,'review-passage').length,0);
    assert.equal(s.reads.length,0)
  }
});
test('consent excludes implicit deck and review warming, automatic word and unsaved room, while allowing local saved room and a deliberate selection',async()=>{
  const fixture=mounted({front:true}),frontButton=element('button','card-voice');
  Object.assign(frontButton.dataset,{voiceText:'もり',voiceWord:'森'});
  const s=rehearsal({fixture,frontButton});await s.flush();
  assert.equal(s.warms.length,0,'no warming of either front');
  s.api.sayWord({text:'もり',word:'森',automatic:true,button:frontButton});
  assert.equal(s.reads.length,0,'automatic reveal');assert.equal(s.api.canSay('もり','森'),false,'implicit speech should not claim old audio');
  const unit={sentences:[{text:'空です。'},{text:'青いです。'}],voiceKey:'word:unit'};
  const denied=await s.api.sayLine({sentences:unit.sentences,conversation:'room'});
  assert.notEqual(denied.state,'done');assert.equal(s.reads.length,0,'room auto');
  const saved={version:1,clips:unit.sentences.map(({text})=>({key:'conv:room|'+text,bytes:new Uint8Array([4]),contentType:'audio/wav'}))};
  await s.api.sayLine({sentences:unit.sentences,conversation:'room',saved});
  assert.equal(s.reads.length,1);assert.equal(s.reads[0].saved,saved);
  s.selection.speak(unit,noop);assert.equal(s.reads.length,2);assert.equal(s.reads[1].press,true);
  assert.equal(s.reads[1].prefetch,0);
});

test('actual marks deliver passage only on both deck faces, separate word actions and a selection keep one opaque card key, and re-tap stops',async()=>{
  const keys=[];
  for(const opts of [{front:true},{},{front:true,blank:true}]){
    const fixture=mounted({...opts,id:'qa-森-もり-01'}),s=rehearsal({fixture});
    await s.flush();s.api.mount(s.doc);await s.flush();
    assert.equal(s.reads.length,0,'no paid autoplay');assert.equal(s.warms.length,0);
    const button=mark(fixture.brow,'deck-passage');
    let stopped=0;
    button.dispatch('click',{stopPropagation(){stopped++}});
    assert(stopped>0);assert.equal(s.reads.length,1);
    const first=s.reads[0];assert.equal(joined(first),opts.blank?'朝です。へ行きました。帰りました。':full);
    assert.equal(first.prefetch,0);assert.equal(first.press,true);
    assert(first.voiceKey&&!/森|もり/.test(first.voiceKey));keys.push(first.voiceKey);
    button.click();assert.equal(s.reads.length,1);assert.equal(s.touches.stops,1);
    fixture.sentence.append(n('kp-s','明日です。'));
    button.dispatch('keydown',{key:'Enter',repeat:false});
    assert.equal(s.reads.length,2);assert.equal(joined(s.reads[1]),joined(first)+'明日です。');
    button.dispatch('keydown',{key:' ',repeat:true});assert.equal(s.reads.length,2);
    const word=fixture.card.querySelector(opts.front?'#kp-listen-front':'#kp-listen-word');
    if(opts.blank){assert(!word);continue}
    assert(word);word.click();assert.equal(s.reads.length,3);assert.equal(joined(s.reads[2]),'もり');
    keys.push(s.reads[2].voiceKey);
    if(opts.front){
      assert.equal(s.selection.context().onQuestion(fixture.target),true);
    }else keys.push(s.selection.context().keyFor(fixture.target));
  }
  assert.equal(new Set(keys).size,1,keys.join(','));
  const other=mounted({id:'other-card'}),s=rehearsal({fixture:other});await s.flush();
  mark(other.brow,'deck-passage').click();assert.notEqual(s.reads[0].voiceKey,keys[0]);
});
test('actual review mark excludes identified phonetic annotations, repeated gaps, target reading and responses, preserves true parenthetical prose',async()=>{
  const keys=[];
  for(const revealed of [false,true]){
    for(const reading of [false,true]){
      const cue=n(reading?'sentence-recall-cue':'review-cloze','今日は',
        reading?n('sentence-answer','森'):revealed?'森':'＿＿＿',
        n('phonetic-annotation','（もり）'),'へ行く。（たぶん）',
        '明日も',revealed?'森':'＿＿＿',n('phonetic-annotation','(もり)'),'へ行く。');
      const button=element('button','card-voice');
      const face=n('review-face',cue,n('sentence-response-text','私の答え'),button);
      face.dataset.voiceCard='review-007';
      if(!revealed)face.dataset.cardFace='question';
      const s=rehearsal({cue});await s.flush();s.api.mount(s.doc);await s.flush();
      assert.equal(s.reads.length,0);
      mark(cue,'review-passage').click();assert.equal(s.reads.length,1);
      const plan=s.reads[0];assert.equal(plan.prefetch,0);
      assert.equal(joined(plan),revealed?'今日は森へ行く。（たぶん）明日も森へ行く。':'今日はへ行く。（たぶん）明日もへ行く。');
      assert(plan.voiceKey);keys.push(plan.voiceKey);
      if(!revealed)assert.doesNotMatch(JSON.stringify(plan),/もり|森|私の答え/);
      else{
        button.id='card-say';
        s.api.sayWord({text:'もり',word:'森',button,withSentence:true});
        assert.equal(s.reads.length,2);assert.equal(joined(s.reads[1]),'もり');
        keys.push(s.reads[1].voiceKey);
      }
    }
  }
  assert.equal(new Set(keys).size,1,keys.join(','));
  const cue=n('review-cloze','今日は晴れです。');n('review-face',cue).dataset.voiceCard='review-009';
  const s=rehearsal({cue});await s.flush();mark(cue,'review-passage').click();
  assert.notEqual(s.reads[0].voiceKey,keys[0]);
});
test('no passage action when only a gap with reading remains',async()=>{
  const cue=n('review-cloze','＿＿＿',n('phonetic-annotation','（もり）'));
  const face=n('review-face',cue);Object.assign(face.dataset,{voiceCard:'review-001',cardFace:'question'});
  const s=rehearsal({cue});await s.flush();assert.equal(marker(cue,'review-passage').length,0);
  assert.equal(s.reads.length+s.warms.length,0);
});
test('reader idle count uses complete clip count or the full ordered fallback',()=>{
  for(const [parts,count] of [[[full],1],[['朝です。','森へ行きました。帰りました。'],2],[['朝です。'],3],[[],3]]){
    const {state}=reader(parts);assert.equal(state.total,count);
  }
});

test('preview settings do not suggest activating a live account',async()=>{
  const s=rehearsal();await s.flush();
  const block=s.api.settingsBlock();
  assert.equal(block.id,'settings-voice-server');
  const all=[];const visit=x=>{if(x?.tagName)all.push(x);for(const c of x?.childNodes||[])visit(c)};visit(block);
  assert.equal(all.filter(t=>['BUTTON','INPUT','FORM','TEXTAREA'].includes(t.tagName)).length,0);
  assert.match(block.textContent,/listen|speaker|tap/i);assert.doesNotMatch(block.textContent,/paired|connect|token|https?:/i);
  assert.equal(s.reads.length+s.warms.length+s.touches.stores,0);
});
test('a real Reader press queues the entire ordered text with no speculative fetch',async()=>{
  const s=rehearsal();await s.flush();
  const p={id:'qa-reader',tokens:[{s:'朝です。'},{s:'森へ行きました。'},{s:'帰りました。'}]};
  const root={querySelectorAll:()=>p.tokens.map((_,i)=>({dataset:{index:String(i)},isConnected:true,closest:()=>root}))};
  const old=s.doc.getElementById;s.doc.getElementById=id=>id==='reader'?root:old(id);
  s.api.reader.toggle(p);assert.equal(s.reads.length,1);
  assert.equal(joined(s.reads[0]),full);assert.equal(s.reads[0].prefetch,0);assert.equal(s.reads[0].press,true);
});
test('the list matching the words requires an actual source per clip',()=>{
  for(const src of ['',' ',null,42]){
    const {plans,state}=reader([{text:full,src}]);
    assert.equal(state.narrated,false);assert.equal(joined(plans),full);assert.equal(state.total,3);assert(plans.every(p=>!p.recorded))
  }
});
test('Speak explicit Listen and the tutor turn both retain all sentences',async()=>{
  for(const id of ['speak-line','tutor-turn']){
    const isSpeech=id==='speak-line',node=isSpeech?n('speak-said',n('speak-text',full)):n('chat-turn tutor',full);
    const find=isSpeech?'.speak-said':'.chat-turn.tutor';
    const s=rehearsal({extraRule:{find,node}});await s.flush();
    assert.equal(s.reads.length+s.warms.length,0);
    const buttons=marker(node,id);assert.equal(buttons.length,1);buttons[0].click();
    assert.equal(s.reads.length,1);assert.equal(joined(s.reads[0]),full);assert.equal(s.reads[0].press,true);
    assert.equal(s.reads[0].prefetch,0);
  }
});

test('a reading counts as assistance only when its own audio starts on the active question',async()=>{
  const notice=area(modal,'function clearVoiceStatus()', 'let cur = entry');
  for(const mode of ['fail','reject','repeat','unpaired','stored','manual','late','solved','closed','different','cancel']){
    const cur={term:'森',reading:'もり'}, shownCues=new Set(), s3Help=[], voiceStatus={textContent:''};
    let release, called=0;
    const pending=new Promise(resolve=>{release=resolve});
    const world={view:'master',step:3,cur,alive:true,lessonVisit:1,voiceStatusReq:0,voiceStatusTimer:0,voiceStatus,
      s3Solved:false,shownCues,s3Help,voiceKey:()=>cur.term,s3Key:()=>cur.term,isJudged:()=>true,
      host:{canPlayLivingVoice:(text,key)=>mode==='manual'&&text==='もり'&&key==='森'},
      noteReadingHelp:what=>s3Help.push({what}),tx:(ja,en)=>en,clearTimeout:()=>{},setTimeout:()=>1,
      audio:{paired:!['manual','stored','unpaired'].includes(mode),manual:['manual','stored'].includes(mode),
        speak:async()=>{called++;if(mode==='reject')throw Error('missing');return pending}}};
    const say=runInNewContext(notice+'\nspeakWithNotice',world);
    const first=say('もり',{press:true});
    assert.equal(shownCues.size,0);assert.equal(s3Help.length,0);
    if(mode==='late')world.lessonVisit++;
    if(mode==='solved')world.s3Solved=true;
    if(mode==='closed')world.alive=false;
    if(mode==='different')world.cur={...cur};
    if(mode==='cancel')world.voiceStatusReq++;
    release(mode!=='fail');await first;
    if(mode==='repeat')await say('もり',{press:true});
    const heard=mode==='repeat'||mode==='manual';
    assert.equal(called,mode==='repeat'?2:['stored','unpaired'].includes(mode)?0:1,mode);
    assert.deepEqual([...shownCues],heard?['森']:[],mode);
    assert.deepEqual(s3Help.map(h=>h.what),heard?['audio-reading']:[],mode);
    assert.equal(voiceStatus.textContent,['fail','reject'].includes(mode)?'No recording available.':'',mode);
  }
});

test('Living World unifies header and step voice plans, syncs after view and prompt updates, and keeps ordinary controls',()=>{
  const notice=area(modal,'function clearVoiceStatus()', 'let cur = entry');
  const makeBtn=()=>{
    const hidden=new Set();
    return {disabled:false,classList:{toggle:(cls,on)=>{if(on)hidden.add(cls);else hidden.delete(cls)},contains:cls=>hidden.has(cls)}};
  };
  const runSync=({view,step,cur,readingPrompt=null,paired=false,manual=true,allow=()=>false})=>{
    const buttons=Object.fromEntries(['voice','voice-kanji','s2-hear','s3-ear'].map(k=>[k,makeBtn()]));
    const world={view,step,cur,readingPrompt,alive:true,voiceStatusReq:0,voiceStatusTimer:0,voiceStatus:{textContent:''},
      voiceKey:()=>cur.sheetWord?JSON.stringify([cur.term,cur.reading]):cur.term,
      host:{canPlayLivingVoice:allow},audio:{paired,manual},
      $:sel=>buttons[/data-act="([^"]+)"/.exec(sel)?.[1]]};
    runInNewContext(notice+'\nsyncVoiceButtons()',world);
    return Object.fromEntries(Object.entries(buttons).map(([k,b])=>[k,{disabled:b.disabled,hidden:b.classList.contains('lw-hidden')}]));
  };
  const baseCur={term:'森',reading:'もり',beginnerWord:{word:'森林'},wordSpec:{warmPassage:'森がある。'}};
  const prompt={text:'森へ行く。'};
  // Asymmetric stored preview: word-only recording disables header voice in steps 2 and 3 (never a silent dead button).
  const wordOnly=text=>text==='森';
  assert.equal(runSync({view:'scene',step:1,cur:baseCur,allow:wordOnly}).voice.disabled,false);
  assert.equal(runSync({view:'master',step:1,cur:baseCur,allow:wordOnly}).voice.disabled,false);
  assert.equal(runSync({view:'master',step:4,cur:baseCur,allow:wordOnly}).voice.disabled,false);
  const s2WordOnly=runSync({view:'master',step:2,cur:baseCur,allow:wordOnly});
  assert.deepEqual(s2WordOnly.voice,{disabled:true,hidden:true});
  assert.deepEqual(s2WordOnly['s2-hear'],{disabled:true,hidden:true});
  const s3WordOnly=runSync({view:'master',step:3,cur:baseCur,readingPrompt:prompt,allow:wordOnly});
  assert.deepEqual(s3WordOnly.voice,{disabled:true,hidden:true});
  assert.deepEqual(s3WordOnly['s3-ear'],{disabled:false,hidden:false});
  // Symmetric stored preview: passage/prompt-only recording enables header voice in step 2/3 while word controls stay hidden.
  const s2WarmOnly=runSync({view:'master',step:2,cur:baseCur,allow:text=>text==='森がある。'});
  assert.deepEqual(s2WarmOnly.voice,{disabled:false,hidden:false});
  assert.deepEqual(s2WarmOnly['s2-hear'],{disabled:false,hidden:false});
  const s3PromptOnly=runSync({view:'master',step:3,cur:baseCur,readingPrompt:prompt,allow:text=>text==='森へ行く。'});
  assert.deepEqual(s3PromptOnly.voice,{disabled:false,hidden:false});
  assert.deepEqual(s3PromptOnly['s3-ear'],{disabled:true,hidden:true});
  // sheetWord unifies reading substitution across every voice control including voice-kanji.
  const sheetCur={term:'市場',reading:'いちば',sheetWord:{id:'市場'},beginnerWord:{word:'市場'},wordSpec:{warmPassage:'市場'}};
  const sheetRes=runSync({view:'craft',step:1,cur:sheetCur,allow:(text,key)=>text==='いちば'&&key===JSON.stringify(['市場','いちば'])});
  for(const act of ['voice','voice-kanji','s2-hear','s3-ear']) assert.equal(sheetRes[act].disabled,false,act);
  // Ordinary paired and non-stored manual modes preserve every valid control.
  const pairedRes=runSync({view:'master',step:3,cur:baseCur,readingPrompt:prompt,paired:true,manual:false});
  const manualRes=runSync({view:'master',step:3,cur:baseCur,readingPrompt:prompt,paired:false,manual:true,allow:()=>true});
  for(const act of ['voice','voice-kanji','s2-hear','s3-ear']){
    assert.equal(pairedRes[act].disabled,false,'paired '+act);
    assert.equal(manualRes[act].disabled,false,'manual '+act);
  }
  // Ordering: setView updates view before syncVoiceButtons; enterStep computes readingPrompt before syncVoiceButtons.
  const setViewSrc=area(modal,'function setView(', '\n  }');
  assert(setViewSrc.indexOf('view = v;')>=0&&setViewSrc.indexOf('syncVoiceButtons()')>setViewSrc.indexOf('view = v;'),'setView must sync after view updates');
  const enterStepSrc=area(modal,'function enterStep(', '\n  }');
  assert(enterStepSrc.indexOf('readingPrompt = plainReadingPrompt')>=0&&enterStepSrc.lastIndexOf('syncVoiceButtons()')>enterStepSrc.indexOf('readingPrompt = plainReadingPrompt'),'enterStep must sync after readingPrompt updates');
  // Late voiceLayer subscription and cleanup in Living World.
  assert.match(modal,/host\.onVoiceReady\?\.\(/,'Living World must subscribe to late voiceLayer readiness');
  const closeSrc=area(modal,'function close(', '\n  }');
  const teardownSrc=area(modal,'function teardown(', '\n  }');
  assert.match(closeSrc+teardownSrc,/offVoiceReady/,'Living World must unsubscribe voice-ready listener on close/teardown');
});

test('late voiceLayer arrival cleans manual Settings, refreshes Page Light, and notifies open Living World',async()=>{
  const corridor=code('corridor.js');
  const initBlock=area(corridor,'// THE VOICE LAYER','/** A deck card');
  const hostFn=area(corridor,'function livingWorldHost(','\n}')+'\n}';
  const artImport="import('./modules/art-entry.mjs')";
  const voiceImport="import(window.__KAIRO_VOICE_LAYER_URL__ || './modules/voice-layer.mjs')";
  for (const specifier of [artImport,voiceImport]) assert.equal(initBlock.split(specifier).length,2,specifier);
  const harness=initBlock.replace(artImport,'Promise.reject(new Error("art module unavailable"))').replace(voiceImport,'loadLayer()')+'\n'+hostFn+'\n({livingWorldHost,readLayer:()=>voiceLayer})';
  for(const mode of ['stored','manual','paired']){
    let resolveLayer, pageLightSynced=0, readerRefreshed=0;
    const removed=[], appended=[];
    const voiceRow={id:'settings-voice',remove(){removed.push(this.id);writing.hasVoice=false}};
    const body={append(el){appended.push(el)}};
    const writing={hasVoice:true,
      querySelector:sel=>sel==='#settings-voice'?(writing.hasVoice?voiceRow:null):sel==='#settings-voice-server'?null:sel==='.settings-sheet-body'?body:null};
    const sandbox={
      voiceLayer:null,S:{view:'reader'},D:{},
      window:{},document:{getElementById:id=>id==='settings-writing'?writing:null,body:{}},
      console:{warn(){}},tx:(ja,en)=>en,el:()=>{},uiIcon:()=>{},sealCaption:()=>{},reviewAskedAnswer:()=>'',wordVoice:()=>'off',wordHighlight:()=>'on',
      deckCardReading:()=>{},passage:()=>null,stopRecAudio:()=>{},stopSentenceListening:()=>{},retireCardSpeech:()=>{},
      playRecClip:()=>{},narrationClips:()=>{},narrationVoiceName:()=>'',readingVisits:0,readingToken:()=>{},
      findExamples:()=>{},launchUngradedPracticeOnce:()=>{},readerEntryNode:()=>{},refreshListenRow:()=>{readerRefreshed+=1},
      radicalInKanji:()=>{},livingParts:()=>{},keepLivingPlace:()=>{},go:()=>{},goUniverse:()=>{},
      beginnerWords:()=>{},ensureBankExamples:()=>{},ensureArticleEnglish:()=>{},
      pageLightController:{syncListen(){pageLightSynced+=1}},
      loadLayer:()=>new Promise(resolve=>{resolveLayer=resolve}),
    };
    const api=runInNewContext(harness,sandbox);
    const lwHost=api.livingWorldHost();
    assert.equal(typeof lwHost.onVoiceReady,'function',mode);
    assert.equal(lwHost.canPlayLivingVoice('森','森'),false,mode);
    let activeCalls=0, closedCalls=0;
    const offActive=lwHost.onVoiceReady(()=>{activeCalls+=1});
    const offClosed=lwHost.onVoiceReady(()=>{closedCalls+=1});
    assert.equal(activeCalls,0,mode);
    offClosed();
    resolveLayer({
      installVoiceLayer:()=>({
        settingsBlock:()=>({id:'settings-voice-server',dataset:mode==='paired'?{}:{voiceMode:'manual'}}),
        canPlayLivingVoice:(text,key)=>mode!=='stored'||(text==='森'&&key==='森'),
      }),
    });
    await new Promise(resolve=>queueMicrotask(()=>setImmediate(resolve)));
    assert.equal(readerRefreshed,1,mode);
    assert.equal(pageLightSynced,1,mode);
    assert.equal(appended.length,1,mode);
    assert.equal(appended[0].id,'settings-voice-server',mode);
    assert.deepEqual(removed,mode==='paired'?[]:['settings-voice'],mode);
    assert.equal(activeCalls,1,mode);
    assert.equal(closedCalls,0,mode);
    assert.equal(lwHost.canPlayLivingVoice('森','森'),true,mode);
    assert.equal(lwHost.canPlayLivingVoice('別の文','森'),mode!=='stored',mode);
    offActive();
    // Subscribing after voiceLayer already loaded fires immediately and returns a safe no-op unsubscribe.
    let lateCalls=0;
    const offLate=lwHost.onVoiceReady(()=>{lateCalls+=1});
    assert.equal(lateCalls,1,mode);
    assert.doesNotThrow(()=>offLate());
  }
});

test('Page Light canListen fails closed while voiceLayer is null or failed, keeps displayAnchor verification, and preserves non-preview',async ()=>{
  const passage={id:'ise'};
  const origin={passage:'ise',quote:'（V4）神宮の時間。',offset:4,surface:'神宮'};
  const target={passage:'other',quote:'別の文です。',offset:0,surface:'別'};
  const filmSources=new Map([[passage,{text:s=>s.replace('（V4）','')}]]);
  // 1) While voiceLayer is null (loading or failed) in a non-bundle page, fail closed (no optimistic dead button).
  const pendingEnv={
    voiceLayer:null,articleNarration:null,window:{},
    D:{passages:[passage],filmSources},
    S:{view:'page-light',navigationReturns:[{pageLight:{intent:'compare'}}]},
    recordReady:()=>true, bi:()=>true, tx:(_,en)=>en,
    el:tag=>Object.assign(elem(tag),{replaceChildren(){}}),
  };
  const room=createPageLightRoom(pageLightHost(()=>pendingEnv),pendingEnv);
  let pendingApi;
  room.renderPageLight(pendingEnv.el('main'),async ()=>({
    prepareReadingLight:async ()=>[],
    mountPageLight(_host,options){pendingApi=options},
  }));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(pendingApi.canListen(origin),false);
  assert.equal(pendingApi.canListen(target),false);
  // 2) Once stored-preview voiceLayer loads, canListen passes displayAnchor(anchor).quote (stripping （V4）) while keeping verified origin untouched.
  const seen=[];
  pendingEnv.voiceLayer={
    canSayExcerpt({text,sourceId}){
      seen.push([sourceId,text]);
      return sourceId==='ise'&&text==='神宮の時間。';
    },
  };
  assert.equal(pendingApi.canListen(origin),true);
  assert.equal(pendingApi.canListen(target),false);
  assert.deepEqual(seen,[['ise','神宮の時間。'],['other','別の文です。']]);
  assert.equal(origin.quote,'（V4）神宮の時間。');
  // 3) Ordinary non-preview / non-stored voiceLayer keeps both anchors playable.
  pendingEnv.voiceLayer={canSayExcerpt:()=>true};
  assert.equal(pendingApi.canListen(origin),true);
  assert.equal(pendingApi.canListen(target),true);
  // 4) Standalone single-file bundle (__CORRIDOR_BUNDLE__) never loads voiceLayer and preserves non-preview behavior.
  pendingEnv.voiceLayer=null;
  pendingEnv.window={__CORRIDOR_BUNDLE__:{}};
  assert.equal(pendingApi.canListen(origin),true);
  assert.equal(pendingApi.canListen(target),true);
});
