import {mountStudyApp} from '../../vendor/shared-study-engine/client/app/app.mjs';
import * as grammar from '../../vendor/shared-study-engine/client/grammar/renderer.mjs';
import {createEmbeddedDictionaryStore,loadOfflineDictionary} from '../../vendor/shared-study-engine/client/app/dictionary-loader.mjs';
import {prepareOfflineDictionary} from '../../vendor/shared-study-engine/client/player/dictionary.mjs';
import {bindStudyPresentation,bindSharedStudyViewport,startWhenReady} from '../../shared-study-presentation.mjs';
import {ignoreHeldKeys,keepCardKeys,openInBunki} from './card-keys.mjs';
import {shownAttribution} from '../../modules/article-source.mjs';
import {moduleForSharedDeck,readRestorableRevealedPending,sharedDictionaryBuild} from '../../shared-study-content.mjs';
import {renderInterfacePair,translateInterfaceText} from '../../vendor/shared-study-engine/client/app/interface-language.mjs';

const params=new URLSearchParams(location.search);
// The SRS Study Room (?room=1) is the whole Nihongo Study app: its own page, chrome, themes and language, all decks.
const room=params.get('room')==='1';
const ROOM_PREFIX='bunki-srs-study-room:';
const ROOM_OWN_KEYS=new Set(['nihongo.interface-language.v1','nihongo.qa.appearance.v1']);
const ROOM_HOST_VOICE_KEY='nihongo.speak-on-reveal.v1';
if(room){
  // The same document Nihongo Study draws itself into (client/app/index.html): no Bunki rule reaches the room.
  for(const style of document.head.querySelectorAll('style'))style.remove();
  document.querySelector('meta[name="viewport"]')?.setAttribute('content','width=device-width, initial-scale=1, viewport-fit=cover');
  const scheme=document.createElement('meta');scheme.name='color-scheme';scheme.content='light dark';document.head.append(scheme);
  document.title='集中道場 · Nihongo Study QA';
  const skip=document.createElement('a');skip.className='skip-link';skip.href='#main';skip.textContent='本文へ';
  const app=document.createElement('div');app.id='app';
  const status=document.createElement('p');status.setAttribute('role','status');status.textContent='学習内容を確認しています…';app.append(status);
  document.body.replaceChildren(skip,app);
  // Focus mode (owner, 2026-12-20): the room wears its own skin over Study's stylesheet, with its own looks and one way
  // back to Bunki. Study's files stay as they are; the skin only adds a sheet and a small bar beside #app.
  document.documentElement.dataset.roomSkin='';document.documentElement.dataset.roomLook='lake';
  // the saved look and accent before the first paint, so the room never opens in one colour and turns to another
  try{
    const look=localStorage.getItem(ROOM_PREFIX+'room-look'),accent=localStorage.getItem(ROOM_PREFIX+'room-accent');
    const own=/^(sumi|ai|koke|shu|washi|kiri)$/.test(look??'');
    document.documentElement.dataset.roomLook=own?look:'lake';
    if(own&&accent&&/^#[0-9a-f]{6}$/i.test(accent)){
      const [r,g,b]=[1,3,5].map(i=>parseInt(accent.slice(i,i+2),16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
      document.documentElement.style.setProperty('--room-accent',accent);
      document.documentElement.style.setProperty('--room-on-accent',.2126*r+.7152*g+.0722*b>.3?'#0b0b0c':'#ffffff');
    }
  }catch{/* storage unavailable: the default look */}
  const skin=document.createElement('link');skin.rel='stylesheet';skin.dataset.roomSkinSheet='';skin.href=new URL('./room-skin.css',import.meta.url).href;
  document.head.append(skin);
}
/** M6 · which word a card request of the room is about, as its passage has it: the request holds the tapped form (読ん) and
 * its sentence (Unknown's only its card), and the passage carries the dictionary form of every word (読む). Two words can
 * share a form in one sentence (なく); the reading the room showed for the tapped one tells them apart. Null when the
 * passage has no such word, or cannot tell. */
async function passageWord(dictionary,catalog,{surface='',reading='',contextTaskKey='',contextSentence=''}={}) {
  if(!surface||typeof dictionary?.segments!=='function')return null;
  const card=catalog.find(entry=>entry.taskKey===contextTaskKey)??{taskKey:contextTaskKey};
  const words=[];
  for(const text of contextSentence?[contextSentence]:[card.ja,card.defJa,...(card.collocations??[])]){
    if(typeof text!=='string'||!text)continue;
    await dictionary.ensurePassageByText?.(text);
    for(const token of dictionary.segments(card,text,'passage')??[]){
      if(!token.isWord||token.surface!==surface)continue;
      const shown=dictionary.resolve({surface,span:{start:token.start,end:token.end},source:{context:text}});
      // the room's own answer for the word; in a longer phrase (読んでいる) it answers for the phrase, and the word is the token's
      const word=['dictionary','deck'].includes(shown?.kind)?shown:token;
      words.push({lemma:String(word.lemma??'').replace(/-.*$/u,''),reading:word.reading??'',shown:!reading||[shown?.reading,token.reading].includes(reading)});
    }
  }
  const told=words.some(word=>word.shown)?words.filter(word=>word.shown):words;
  const [first]=told;
  return first?.lemma&&told.every(word=>word.lemma===first.lemma&&word.reading===first.reading)?{lemma:first.lemma,reading:first.reading}:null;
}
const root=document.querySelector('#app');
// One language for the whole app: the room is in the language Bunki is in. Japanese there is Japanese here; English there
// is English here, or both side by side where that is what the learner last chose in this room (the room's own third way).
const roomFollows=(bunki,own)=>bunki==='ja'?'ja':own==='both'?'both':'en';
// roomKept is what the learner chose in this room by hand; the room following Bunki never writes over it
let roomLanguage=null,roomKept=null;
if(room){
  // Nihongo Study's own first lines (client/app/main.mjs) are in that language from the first moment.
  let stored=null;
  try{stored=localStorage.getItem(ROOM_PREFIX+'nihongo.interface-language.v1');}catch{/* storage unavailable */}
  roomKept=stored;
  roomLanguage=roomFollows(params.get('bunki')==='en'?'en':'ja',stored);
  const bootstrapUI=(node,text)=>renderInterfacePair(node,text,translateInterfaceText(text),roomLanguage,{inline:node.tagName==='BUTTON'});
  document.documentElement.lang=roomLanguage==='en'?'en':'ja';
  bootstrapUI(document.querySelector('.skip-link'),'本文へ');
  bootstrapUI(root.querySelector('[role=status]'),'学習内容を確認しています…');
}
const english=room?roomLanguage==='en':params.get('ui')==='en';
const opening=root.querySelector('[role="status"]');
function openingStatus(ja,en) {
  // the room keeps Nihongo Study's own single opening line
  if(opening&&!room)opening.textContent=english?en:ja;
}
const json=async(path,hash,withDigest=false)=>{
  const response=await fetch(new URL(path,import.meta.url));if(!response.ok)throw Error('shared-ui-content-unavailable');
  const bytes=await response.arrayBuffer();
  let digest;
  if(hash || withDigest){digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');if(hash && digest!==hash)throw Error('shared-ui-content-hash');}
  const value=JSON.parse(new TextDecoder().decode(bytes));
  return withDigest?{value,sha256:digest}:value;
};
try {
  const port=window.frameElement?.bunkiStudyPort;
  const adapter=port?.adapter;
  if(!adapter)throw Error('shared-host-frame-binding-required');
  const pinnedCurrent=()=>root.isConnected&&window.frameElement?.bunkiStudyPort===port&&port.adapter===adapter&&
    port.pinnedStudy.deckId===params.get('deck')&&port.pinnedStudy.isCurrent()===true;
  let startPinnedStudy;
  if(port.pinnedStudy!==undefined){
    if(!pinnedCurrent())throw Error('pinned-study-unavailable');
    ({startPinnedStudy}=await import('../../modules/pinned-word-study.mjs'));
    if(!pinnedCurrent())throw Error('pinned-study-unavailable');
  }
  openingStatus('学習教材を開いています…','Opening study materials…');
  const binding=structuredClone(port.binding);
  if(!/^[a-f0-9]{64}$/.test(binding?.dictionary?.buildSha256??''))throw Error('shared-dictionary-binding-required');
  // Read the small pinned resources together. The sharded v2 dictionary only
  // loads manifest + core at boot and decodes individual passage shards on demand.
  const [registry,module,reviews,themes,{value:build,sha256:buildSha256}]=await Promise.all([
    ...['registry.json','grammar.json','grammar-reviews.json'].map(name=>json(`../../data/shared-study/${name}`,binding.grammarAssets[name])),
    json('../../vendor/shared-study-engine/themes/tokens.json'),
    json('../../data/shared-study/BUILD.json',binding.dictionary.buildSha256,true),
  ]);
  const prepared=await grammar.prepareGrammarModule(module,{identityRegistry:registry,reviewIndex:reviews,qaMode:false});
  let packHost=null,audioDownloadFailure=false;
  const packsConfigured=typeof adapter.ensureAudioPacks==='function';
  if(packsConfigured) {
    try { packHost=await adapter.ensureAudioPacks({build,buildSha256,registry,grammarRecords:prepared.records}); }
    catch { audioDownloadFailure=true; }
  }
  const records=new Map(prepared.records.map(r=>[r.guid,r])),tasks=new Map(prepared.tasks.map(t=>[t.taskKey,t]));
  // Canonical source planning validates plain records/arrays in this realm.
  // Keep exact frozen source bytes, then attach grammar's local WeakMap records.
  const catalog=structuredClone(adapter.catalog).map(entry=>entry.module==='grammar'?{...entry,grammarRecord:records.get(entry.noteGuid),grammarTask:tasks.get(entry.taskKey)}:entry);
  // Only this explicitly bound shared frame opens the sharded v2 dictionary
  // (manifest + kanji boot chunk at boot; entry chunks & passage shards loaded lazily with evict-before-load).
  openingStatus('辞書を開いています…','Opening the study dictionary…');
  const embeddedDoc=document.getElementById('nsrs-dict-v2-manifest')?document:(window.parent&&window.parent!==window&&window.parent.document?.getElementById('nsrs-dict-v2-manifest')?window.parent.document:null);
  const embeddedStore=(location.protocol==='file:'||embeddedDoc)?createEmbeddedDictionaryStore(embeddedDoc||document):null;
  // Automatic SW offline-ready tab pinning & staging for sharded v2 dictionaries.
  // Pin this tab's target buildId BEFORE loading manifest.json so an older staged SW cache
  // can never answer this fresh frame with a stale release manifest.
  // Silent machine state only (DESIGN-LAW.md); no raw IDs or paths are rendered to the learner.
  const dictBuildId=binding.dictionary?.format==='bunki-shared-dictionary/v2-sharded'?binding.dictionary.contentHash:null;
  const dictOfflineState={buildId:dictBuildId,offlineReady:Boolean(embeddedStore),status:embeddedStore?'embedded':'idle',missing:[]};
  document.documentElement.dataset.dictionaryOfflineReady=embeddedStore?'true':'false';
  let disposeSwDict=()=>{};
  let startAutoStage=null;
  if(!embeddedStore&&dictBuildId&&location.protocol!=='file:'&&typeof navigator!=='undefined'&&navigator.serviceWorker){
    const swContainer=navigator.serviceWorker;
    const PIN_RPC_TIMEOUT_MS=5000;
    const STAGE_RPC_TIMEOUT_MS=120_000;
    const swRpc=(controller,payload,timeoutMs=PIN_RPC_TIMEOUT_MS)=>new Promise((resolveRpc)=>{
      let settled=false;
      let channel=null;
      const done=(value)=>{
        if(!settled){
          settled=true;
          try{channel?.port1?.close?.();}catch{}
          resolveRpc(value);
        }
      };
      const timer=setTimeout(()=>done(null),timeoutMs);
      try{
        channel=new MessageChannel();
        channel.port1.onmessage=(event)=>{clearTimeout(timer);done(event.data);};
        channel.port1.onmessageerror=()=>{clearTimeout(timer);done(null);};
        controller.postMessage(payload,[channel.port2]);
      }catch{clearTimeout(timer);done(null);}
    });
    const tabNonce=typeof crypto?.randomUUID==='function'?crypto.randomUUID():`tab-${Math.random().toString(16).slice(2)}`;
    const onSwMessage=(event)=>{
      if(!swContainer.controller||event.source!==swContainer.controller)return;
      const msg=event.data;
      if(msg?.type!=='nsrs-offline-dict/v2'||msg.buildId!==dictBuildId)return;
      if(msg.event==='OFFLINE_READY_WITHDRAWN'){
        dictOfflineState.offlineReady=false;
        dictOfflineState.status='withdrawn';
        dictOfflineState.missing=Array.isArray(msg.missing)?msg.missing:[];
        document.documentElement.dataset.dictionaryOfflineReady='false';
      }else if(msg.event==='OFFLINE_READY'&&msg.offlineReady===true){
        activeStageController=swContainer.controller;
        dictOfflineState.offlineReady=true;
        dictOfflineState.status='ready';
        dictOfflineState.missing=[];
        document.documentElement.dataset.dictionaryOfflineReady='true';
      }
    };
    swContainer.addEventListener('message',onSwMessage);
    let swDisposed=false;
    let stageEpoch=0;
    let activeStageController=null;
    let stageInFlight=false;
    let activeController=swContainer.controller||null;
    const dictBasePath=new URL('../../data/shared-study/dictionary-v2/',import.meta.url).pathname;
    const resolveController=async()=>{
      let controller=swContainer.controller||null;
      if(!controller&&typeof swContainer.getRegistration==='function'){
        try{
          const reg=await swContainer.getRegistration();
          controller=swContainer.controller||reg?.active||null;
        }catch{}
      }
      if(controller)activeController=controller;
      return controller;
    };
    const pinTabToTargetBuild=async(checkStale=null)=>{
      if(swDisposed||checkStale?.())return {controller:null,pinned:false,failed:false,stale:true};
      const controller=await resolveController();
      if(swDisposed||checkStale?.())return {controller:null,pinned:false,failed:false,stale:true};
      if(!controller)return {controller:null,pinned:false,failed:false,stale:false};
      const res=await swRpc(controller,{type:'nsrs-offline-dict/v2',action:'PIN_TAB',buildId:dictBuildId,tabId:tabNonce},PIN_RPC_TIMEOUT_MS);
      if(swDisposed||checkStale?.())return {controller:null,pinned:false,failed:false,stale:true};
      if(res?.ok===true&&res?.pinned===true)return {controller,pinned:true,failed:false,stale:false};
      dictOfflineState.offlineReady=false;
      dictOfflineState.status='pin-failed';
      dictOfflineState.missing=[];
      document.documentElement.dataset.dictionaryOfflineReady='false';
      return {controller,pinned:false,failed:true,stale:false,error:res?.error||'pin-timeout'};
    };
    startAutoStage=async({onlyIfIdle=false}={})=>{
      if(swDisposed)return;
      const currentController=swContainer.controller||null;
      if(
        onlyIfIdle&&
        currentController&&
        activeStageController===currentController&&
        (stageInFlight||dictOfflineState.offlineReady===true)
      )return;
      const myEpoch=++stageEpoch;
      const pin=await pinTabToTargetBuild(()=>myEpoch!==stageEpoch);
      if(swDisposed||myEpoch!==stageEpoch||pin.stale)return;
      if(!pin.controller){
        activeStageController=null;
        stageInFlight=false;
        dictOfflineState.offlineReady=false;
        dictOfflineState.status='no-controller';
        dictOfflineState.missing=[];
        document.documentElement.dataset.dictionaryOfflineReady='false';
        return;
      }
      if(!pin.pinned){
        if(myEpoch===stageEpoch){
          activeStageController=null;
          stageInFlight=false;
        }
        return;
      }
      const controller=pin.controller;
      const boundToController=swContainer.controller===controller;
      if(swContainer.controller&&swContainer.controller!==controller)return;
      const isStale=()=>
        swDisposed||
        myEpoch!==stageEpoch||
        (boundToController
          ?swContainer.controller!==controller
          :Boolean(swContainer.controller&&swContainer.controller!==controller));
      activeStageController=controller;
      stageInFlight=true;
      dictOfflineState.offlineReady=false;
      dictOfflineState.status='staging';
      dictOfflineState.missing=[];
      document.documentElement.dataset.dictionaryOfflineReady='staging';
      try{
        const result=await swRpc(controller,{
          type:'nsrs-offline-dict/v2',
          action:'STAGE',
          buildId:dictBuildId,
          base:dictBasePath,
          manifestPath:'manifest.json',
          manifestSha256:binding.dictionary.manifestSha256,
          manifestBytes:binding.dictionary.manifestBytes,
          tabId:tabNonce,
        },STAGE_RPC_TIMEOUT_MS);
        if(isStale())return;
        if(result===null){
          const statusRes=await swRpc(controller,{type:'nsrs-offline-dict/v2',action:'STATUS',buildId:dictBuildId},PIN_RPC_TIMEOUT_MS);
          if(isStale())return;
          const ready=statusRes?.ok===true&&statusRes?.offlineReady===true;
          dictOfflineState.offlineReady=ready;
          dictOfflineState.status=ready?'ready':(statusRes?'failed':'timeout');
          dictOfflineState.missing=ready?[]:(Array.isArray(statusRes?.missing)?statusRes.missing:[]);
          document.documentElement.dataset.dictionaryOfflineReady=ready?'true':'false';
          return;
        }
        const ready=result?.ok!==false&&result?.offlineReady===true;
        dictOfflineState.offlineReady=ready;
        dictOfflineState.status=ready?'ready':'failed';
        dictOfflineState.missing=Array.isArray(result?.missing)?result.missing:[];
        document.documentElement.dataset.dictionaryOfflineReady=ready?'true':'false';
      }finally{
        if(myEpoch===stageEpoch)stageInFlight=false;
      }
    };
    const onControllerChange=()=>{if(!swDisposed&&startAutoStage)void startAutoStage();};
    swContainer.addEventListener('controllerchange',onControllerChange);
    disposeSwDict=()=>{
      swDisposed=true;
      swContainer.removeEventListener('message',onSwMessage);
      swContainer.removeEventListener('controllerchange',onControllerChange);
      const ctrl=swContainer.controller||activeController;
      if(ctrl){try{ctrl.postMessage({type:'nsrs-offline-dict/v2',action:'UNPIN_TAB',tabId:tabNonce});}catch{}}
    };
    // MUST await PIN_TAB BEFORE loading manifest.json so SW scopes fetches to this buildId.
    // Fail closed if the CURRENT active SW controller refuses/times out PIN_TAB OR if controller
    // churn exhausts retries without a confirmed pin on the current controller.
    let initialPinAttempts=0;
    let initialPin=null;
    while(!swDisposed){
      const initialEpoch=stageEpoch;
      const initialController=swContainer.controller||null;
      initialPin=await pinTabToTargetBuild(()=>{
        if(stageEpoch!==initialEpoch)return true;
        if(initialController&&swContainer.controller!==initialController)return true;
        if(!initialController&&swContainer.controller)return true;
        return false;
      });
      if(initialPin.stale){
        if(swContainer.controller&&initialPinAttempts<3){
          initialPinAttempts+=1;
          continue;
        }
        break;
      }
      if(initialPin.failed){
        disposeSwDict();
        throw Error(`shared-dictionary-pin-failed:${initialPin.error}`);
      }
      break;
    }
    if(!swDisposed&&swContainer.controller&&!(initialPin?.pinned===true&&initialPin?.controller===swContainer.controller)){
      dictOfflineState.offlineReady=false;
      dictOfflineState.status='pin-failed';
      dictOfflineState.missing=[];
      document.documentElement.dataset.dictionaryOfflineReady='false';
      disposeSwDict();
      throw Error('shared-dictionary-pin-failed:controller-churn');
    }
    if(initialPin?.pinned===true&&dictOfflineState.status==='pin-failed'){
      dictOfflineState.status='idle';
    }
  }
  const dictionaryInput=await loadOfflineDictionary({
    build:sharedDictionaryBuild(binding,build),
    base:new URL('../../data/shared-study/',import.meta.url).href,
    ...(embeddedStore?{embeddedStore}:{}),
  });
  openingStatus('例文と辞書の対応を確認しています…','Checking dictionary entries against the study passages…');
  const dictionary=await prepareOfflineDictionary(dictionaryInput,catalog);
  if(port.pinnedStudy!==undefined&&!pinnedCurrent()){
    disposeSwDict();
    throw Error('pinned-study-unavailable');
  }
  const prefix='bunki-shared-study:appearance:';
  const initialAppearance=!room&&typeof port.readAppearance==='function'?port.readAppearance():null;
  let sessionLanguage=initialAppearance?.language||params.get('ui')||null;
  let sessionTheme=initialAppearance?.baseTheme||null;
  // The room's "say answers aloud when shown" is Bunki's one voice switch, read and written through the port (his must
  // M16), never a store of its own. heardVoice is the value Study took at its start or set itself since.
  const hostVoice=room&&typeof port.voiceOnReveal?.read==='function'?port.voiceOnReveal:null;
  // Bunki's language choice, read and written through the room's port: the one choice for the whole app
  const hostLanguage=room&&typeof port.language?.read==='function'?port.language:null;
  let heardVoice=null;
  // One switch, in Bunki's Settings (M16): the room's own row for it is put out of sight. Study's control stays on its
  // screen, because the room takes a change of Bunki's switch through it (followHostVoice).
  if(hostVoice){
    const oneSwitch=document.createElement('style');
    oneSwitch.dataset.oneVoiceSwitch='';
    oneSwitch.textContent='label:has(> input[data-speak-on-reveal]){display:none!important}';
    document.head.append(oneSwitch);
  }
  let following=false;
  const preferences=room?{
    getItem:key=>{
      if(hostVoice&&key===ROOM_HOST_VOICE_KEY){const on=hostVoice.read()===true;heardVoice??=on;return String(on);}
      if(key==='nihongo.interface-language.v1')return roomLanguage;
      return localStorage.getItem((ROOM_OWN_KEYS.has(key)?ROOM_PREFIX:prefix)+key);
    },
    setItem:(key,value)=>{
      if(hostVoice&&key===ROOM_HOST_VOICE_KEY){heardVoice=value==='true';hostVoice.write(heardVoice);return;}
      if(key==='nihongo.interface-language.v1'&&['ja','en','both'].includes(value)){
        roomLanguage=value;
        // the room following Bunki goes through Study's own control, which writes like a learner: that is no choice
        // of the learner's, and what was kept here stays as it is
        if(following)return;
        // a change made in the room is the same one choice: Bunki takes it and keeps it
        roomKept=value;
        const mine=value==='ja'?'ja':'en';
        try{if(hostLanguage&&hostLanguage.read()!==mine)hostLanguage.write(mine);}catch{/* Bunki keeps the language it has */}
      }
      localStorage.setItem((ROOM_OWN_KEYS.has(key)?ROOM_PREFIX:prefix)+key,value);
    },
  }:{
    getItem:key=>{
      if(key==='nihongo.interface-language.v1')return sessionLanguage||localStorage.getItem(prefix+key);
      if(key==='nihongo.qa.appearance.v1')return sessionTheme||localStorage.getItem(prefix+key);
      return localStorage.getItem(prefix+key);
    },
    setItem:(key,value)=>{
      if(key==='nihongo.interface-language.v1')sessionLanguage=value;
      if(key==='nihongo.qa.appearance.v1')sessionTheme=value;
      localStorage.setItem(prefix+key,value);
    },
  };
  const corpus=room?build:{release3FullCorpus:true,vocabularyCount:binding.counts.vocabulary,grammarTasks:binding.counts.grammar,personalVocabularyCount:catalog.filter(e=>e.module==='kotoba').length};
  const backend=bindStudyPresentation(adapter.backend,catalog);
  const initialModule=room?'all':moduleForSharedDeck(params.get('deck'));
  const audioPort=packsConfigured?(packHost?.audio?{
    protocol:packHost.audio.protocol,release:packHost.audio.release,
    read:(...args)=>packHost.audio.resources.read(...args),
    packState:(...args)=>packHost.audio.resources.packState(...args)}:null):port.audio;
  const audioDownloads=packHost?.audioDownloads;
  const basePlatform=packsConfigured?{...adapter.platform,audio:null,
    audioDownloads:audioDownloads?{...audioDownloads,async readSource({taskKeys,signal}={}) {
      // Allocate only the returned source projection in this realm; keep the signal live.
      return structuredClone(await audioDownloads.readSource({taskKeys,signal}));
    }}:audioDownloads,audioDownloadFailure}:adapter.platform;
  const platform=audioPort?{...basePlatform,audio:{protocol:audioPort.protocol,release:structuredClone(audioPort.release),
    resources:{async read(ref,{signal}={}) {
      if(signal?.aborted)throw new DOMException('Audio read aborted','AbortError');
      const bytes=await audioPort.read(ref,{signal});
      if(signal?.aborted)throw new DOMException('Audio read aborted','AbortError');
      if(!ArrayBuffer.isView(bytes)||Object.prototype.toString.call(bytes)!=='[object Uint8Array]'||bytes.byteLength>2*1024*1024)
        throw Error('shared-audio-byte-resource-required');
      // Copy only the returned view, never padding outside byteOffset/length.
      return new Uint8Array(bytes);
    },packState:packId=>audioPort.packState(packId)}}}:basePlatform;
  // ENGINE-ONE.6: Bridge Bunki's paired voice client into window.nihongoSpeak BEFORE mountStudyApp reads it.
  // When unpaired, voicePort is absent so window.nihongoSpeak stays undefined and the screen stays 100% silent.
  const voicePort=port.voice&&typeof port.voice.speak==='function'?port.voice:null;
  if(voicePort){
    const attachRaw=(reply)=>{
      if(reply?.ok===true&&reply.rawBytes&&ArrayBuffer.isView(reply.rawBytes)){
        const bytes=new Uint8Array(reply.rawBytes.buffer,reply.rawBytes.byteOffset,reply.rawBytes.byteLength);
        Object.defineProperty(reply,'rawBytes',{value:bytes,enumerable:false,configurable:true});
      }
      return reply;
    };
    // The word box prints how its word is read: with that the voice finds the host's own recording of exactly this word.
    const printedReading=(input)=>{
      const term=window.document?.querySelector('aside.word-popover .term-block'),text=input?.segments?.length===1?input.segments[0].text:null;
      return text&&term?.querySelector('h1')?.textContent===text?term.querySelector('.reading')?.textContent??'':'';
    };
    /** While the host can make nothing new and a card's passage has no recording, its word is said where the passage
     * begins, on the answer side only: { key, text, reading } or null. The word box asks for its word in the same way. */
    const wordInstead=(target,input)=>{
      const text=input?.segments?.length===1?input.segments[0].text:null;
      if(!text||!window.document?.querySelector('section.study[data-study="back"]'))return null;
      const plain=value=>String(value??'').replace(/[〜～…\s]+/gu,''),letters=value=>plain(value).replace(/[^\p{L}\p{N}ー]+/gu,'');
      // the engine names a card by its GUID, or by its voice key (card:<GUID>) where it reads it sentence by sentence
      const guid=String(target).replace(/^card:/u,'');
      const card=catalog.find(entry=>(entry.guid??entry.noteGuid)===guid&&entry.term&&
        (plain(entry.ja).startsWith(plain(text))||letters(entry.term)===letters(text)));
      return card?{key:'word:'+card.term.replace(/\s+/gu,''),text:plain(card.term),reading:card.reading??''}:null;
    };
    Object.defineProperty(window,'nihongoSpeak',{
      value:Object.freeze({
        web:true,
        ...(Object.isFrozen(voicePort)&&Object.getOwnPropertyDescriptor(voicePort,'web')?.value===true&&
          (port.pinnedStudy!==undefined||Object.getOwnPropertyDescriptor(voicePort,'manualPassage')?.value===true)?{manualPassage:true}:{}),
        ...(Object.getOwnPropertyDescriptor(voicePort,'queuedSpeechSignal')?.value===true?{queuedSpeechSignal:true}:{}),
        speak:(target,speechInput,options)=>{
          const input=structuredClone(speechInput);
          // Clone only the immutable speech data. A cross-frame abort signal must stay live.
          const queued=Object.getOwnPropertyDescriptor(voicePort,'queuedSpeechSignal')?.value===true;
          const ask=(to,what,reading)=>{
            const asked={...(queued&&options?.signal?{signal:options.signal}:{}),...(reading?{reading}:{})};
            return Promise.resolve(Object.keys(asked).length?voicePort.speak(to,what,asked):voicePort.speak(to,what)).then(attachRaw);
          };
          return ask(target,input,printedReading(input)).then(reply=>{
            const word=reply?.ok===false&&reply.error==='recording-missing'?wordInstead(target,input):null;
            if(!word)return reply;
            return ask(word.key,{...input,segments:[{...input.segments[0],text:word.text}]},word.reading).then(said=>said?.ok===true?said:reply);
          });
        },
        ...(typeof voicePort.local==='function'?{
          local:(target,speechInput)=>Promise.resolve(voicePort.local(target,structuredClone(speechInput))).then(attachRaw),
        }:{}),
        ...(typeof voicePort.verifyCached==='function'?{
          verifyCached:(target,speechInput)=>voicePort.verifyCached(target,structuredClone(speechInput)),
        }:{}),
        ...(typeof voicePort.prefetch==='function'?{
          prefetch:(target,speechInput,opts)=>voicePort.prefetch(target,structuredClone(speechInput),opts),
        }:{}),
        ...(typeof voicePort.has==='function'?{
          has:(target,speechInput)=>voicePort.has(target,structuredClone(speechInput)),
        }:{}),
        forget:(target,speechInput)=>voicePort.forget?.(target,structuredClone(speechInput)),
      }),
      writable:false,
      configurable:true,
    });
  }
  // Bunki's origin serves none of Nihongo Study's trial clips. A canonical screen whose host gives it no
  // voice looks for their manifest on its page origin at every mount. Naming an origin that is none keeps that
  // screen silent and asks the network nothing; a host that brings a voice never reaches the trial player.
  // Bunki's Japanese definition of each grammar point stands on the back the engine draws. The room does not wait for the
  // file: until it is here, and if it never comes, a back is the engine's own.
  let defined=grammar;
  if(prepared.records.length)import('../../modules/grammar-definition.mjs')
    .then(async module=>{defined=module.withGrammarDefinitions(grammar,await module.loadGrammarDefinitions());}).catch(()=>{});
  // The engine closes a back with lines on how it was made. The learner reads its source; this waits for no other file.
  const withoutMaking=back=>{
    for(const line of ['.grammar-reading-source','.grammar-audit'])back.querySelector(line)?.remove();
    const source=back.querySelector('.grammar-source');
    if(source)source.textContent=shownAttribution(source.textContent);
    return back;
  };
  const shownGrammar={...grammar,renderGrammarBack:(...given)=>withoutMaking(defined.renderGrammarBack(...given))};
  // M6 · the room's card requests become Bunki cards: Unknown asks requestCard, Make a card writes to this journal
  // (shared-mount roomCardRequest, roomCardJournal). Both are told which word of the passage was tapped (passageWord):
  // Make a card names no word, and Unknown inside a longer phrase names the phrase (読んで)
  const roomCards=room&&typeof port.requestCard==='function'&&typeof port.intentJournal?.appendAsync==='function'
    ?{requestCard:async request=>port.requestCard({...request,...await passageWord(dictionary,catalog,request).catch(()=>null)}),
      intentJournal:Object.freeze({...port.intentJournal,
      appendAsync:(type,data)=>port.intentJournal.appendAsync(type,data,()=>passageWord(dictionary,catalog,data))})}:{};
  if(typeof port.openWord==='function'){ignoreHeldKeys(window);openInBunki({root,open:port.openWord});if(!room)keepCardKeys({win:window,root});}
  if(room)keepCardKeys({win:window,root});
  const app=mountStudyApp(root,{backend,catalog,themes,grammar:shownGrammar,dictionary,preferences,platform:room?{audioOrigin:'about:blank',...platform,...roomCards,...(typeof port.syncNow==='function'?{syncNow:port.syncNow}:{})}:{audioOrigin:'about:blank',...platform,embedded:true},now:adapter.now,initialModule,corpus});
  function applyHostAppearance(next,{syncLanguage=false}={}) {
    if(!next||!document.documentElement?.style)return;
    const base=themes?.themes?.[next.baseTheme];
    if(base?.tokens){
      for(const [key,value] of Object.entries(base.tokens))document.documentElement.style.setProperty(`--${key}`,value);
      document.documentElement.dataset.theme=next.baseTheme;
      document.documentElement.style.colorScheme=base.scheme;
      sessionTheme=next.baseTheme;
    }
    if(next.tokens){
      for(const [key,value] of Object.entries(next.tokens)){
        if(typeof value==='string'&&value)document.documentElement.style.setProperty(`--${key}`,value);
      }
    }
    if(next.look)document.documentElement.dataset.bunkiTheme=next.look;
    if(syncLanguage&&next.language&&next.language!==sessionLanguage){
      sessionLanguage=next.language;
      const cur=app.read?.();
      if(cur&&cur.interfaceLanguage!==next.language){
        const applySelect=()=>{
          const select=root.querySelector('select[data-interface-language]');
          if(!select)return false;
          select.value=next.language;
          select.dispatchEvent(new Event('change',{bubbles:true}));
          return true;
        };
        if(!applySelect()&&cur.screen!=='study'&&cur.screen!=='finish'&&!cur.busy&&!cur.current){
          const prev=cur.screen;
          app.navigate?.('settings');
          applySelect();
          if(prev&&prev!=='settings')app.navigate?.(prev);
        }
      }
    }
  }
  applyHostAppearance(initialAppearance);
  const disposeAppearance=!room&&typeof port.subscribeAppearance==='function'?port.subscribeAppearance(next=>applyHostAppearance(next,{syncLanguage:true})):()=>{};
  const disposeViewport=room?()=>{}:bindSharedStudyViewport({app,root,onCardStart:port.onCardStart});
  // A room left standing while Bunki's switch changed takes the new value when it is shown again, through Study's own
  // control, the way the deck screen takes Bunki's language (applyHostAppearance). A card in hand or a finished
  // session keeps the value it was shown with until the room is next shown at rest.
  const followHostVoice=()=>{
    const want=hostVoice.read()===true;
    if(want===heardVoice)return;
    const take=()=>{
      const box=root.querySelector('input[data-speak-on-reveal]');
      if(!box)return false;
      if(box.checked===want){heardVoice=want;return true;}
      box.checked=want;box.dispatchEvent(new Event('change',{bubbles:true}));
      // Study refused the change (held for an update): its control keeps showing what it does
      if(heardVoice!==want)box.checked=!want;
      return true;
    };
    if(take())return;
    const cur=app.read?.();
    if(!cur||cur.screen==='study'||cur.screen==='finish'||cur.busy||cur.current||cur.pendingIntent)return;
    const prev=cur.screen;
    app.navigate?.('settings');
    take();
    if(prev&&prev!=='settings')app.navigate?.(prev);
  };
  const unfollowHostVoice=hostVoice&&typeof hostVoice.subscribe==='function'?hostVoice.subscribe(followHostVoice):()=>{};
  // A room left standing while Bunki's language changed takes it when it is shown again, through Study's own control
  // (applyHostAppearance); a card in hand keeps its language until the room is next shown at rest.
  const followHostLanguage=()=>{
    const want=roomFollows(hostLanguage.read()==='en'?'en':'ja',roomKept);
    if(want===roomLanguage)return;
    sessionLanguage=roomLanguage;
    following=true;
    try{applyHostAppearance({language:want},{syncLanguage:true});}finally{following=false;}
  };
  const unfollowHostLanguage=hostLanguage&&typeof hostLanguage.subscribe==='function'?hostLanguage.subscribe(followHostLanguage):()=>{};
  // Rotating changes the parent header and the trial copy's line wrapping. Seat
  // the same card below the new header without remounting its reading surface.
  let frameWidth = window.innerWidth;
  const onResize = () => {
    if (window.innerWidth === frameWidth) return;
    frameWidth = window.innerWidth;
    if (app.read().screen === 'study') port.onCardStart?.();
  };
  window.addEventListener('resize', onResize);
  let disposeStart=()=>{};
  if(port.pinnedStudy!==undefined){
    let started=false;
    try {
      // Match the mounted player's synchronous pre-grade slot, including its web preference prefix.
      const storage=window.nihongoAppearancePreferences==null?preferences:window.sessionStorage;
      started=pinnedCurrent()&&startPinnedStudy({pinnedStudy:port.pinnedStudy,backend,catalog,
        intent:adapter.intentJournal.readProjection(),initialModule,preferences:storage,app,now:adapter.now});
    } catch { /* An unreadable record cannot be replaced. */ }
    if(!started){
      window.removeEventListener('resize',onResize);
      unfollowHostVoice();unfollowHostLanguage();disposeViewport();disposeAppearance();disposeSwDict();app.dispose();
      throw Error('pinned-study-unavailable');
    }
  } else if(['1','due','resume'].includes(params.get('start'))){
    const hasRestorableRevealedPending=()=>{
      const storage=window.nihongoAppearancePreferences==null?preferences:window.sessionStorage;
      const learner=backend.learner||adapter.identity?.learner;
      const installation=backend.installation||adapter.identity?.installation;
      if(!learner||!installation||typeof adapter.dayAllowance!=='function')return false;
      return Boolean(readRestorableRevealedPending({
        storage,
        key:`nihongo.pregrade-attempt.v1:${learner}:${installation}`,
        backend,
        projection:backend.readProjection(),
        learner,
        installation,
        at:adapter.now(),
        dayAllowance:adapter.dayAllowance,
      }));
    };
    disposeStart=startWhenReady({app,root,module:initialModule,
      preferStudyAll:()=>hasRestorableRevealedPending(),
      // A door that promised reviews or resuming an unfinished card never opens on a brand-new card.
      ready:()=>{
        const mode=params.get('start');
        if(mode==='resume')return hasRestorableRevealedPending();
        if(mode!=='due')return true;
        if(hasRestorableRevealedPending())return true;
        const [first]=backend.queue({module:initialModule});
        return Boolean(first&&backend.readProjection().introductions[first.taskKey]);
      }});
  }
  if(startAutoStage)void startAutoStage({onlyIfIdle:true});
  window.bunkiSharedStudy=Object.freeze({app,backend:adapter.backend,intentJournal:adapter.intentJournal??platform.intentJournal??null,store:adapter.store,catalog,dictionary,dictionaryOfflineState:dictOfflineState});
  if(room)import('./room-skin.mjs').then(skin=>skin.mountRoomSkin({app,root,port,themes,storagePrefix:ROOM_PREFIX}),()=>{
    // the bar did not come: Study's own header and tabs return, and the host keeps its own way out on the screen
    delete document.documentElement.dataset.roomSkin;delete document.documentElement.dataset.roomLook;
    document.querySelector('link[data-room-skin-sheet]')?.remove();
  });
  // Hand the authenticated BUILD and canonical grammar records to the parent
  // observer after a render opportunity so its ~4.8 MB structuredClone never
  // blocks first paint or initial interaction.
  let audioPrepDone = false;
  let audioPrepRaf = null;
  let audioPrepZeroTimer = null;
  let audioPrepFallbackTimer = null;
  const cancelAudioPrep = () => {
    audioPrepDone = true;
    if (audioPrepRaf !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(audioPrepRaf);
    if (audioPrepZeroTimer !== null && typeof clearTimeout === 'function') clearTimeout(audioPrepZeroTimer);
    if (audioPrepFallbackTimer !== null && typeof clearTimeout === 'function') clearTimeout(audioPrepFallbackTimer);
    audioPrepRaf = null;
    audioPrepZeroTimer = null;
    audioPrepFallbackTimer = null;
  };
  if (port.pinnedStudy===undefined && typeof adapter.ensureAudioPreparation === 'function') {
    const runAudioPrep = () => {
      if (audioPrepDone || root.isConnected === false || window.frameElement?.isConnected === false) {
        cancelAudioPrep();
        return;
      }
      cancelAudioPrep();
      try { adapter.ensureAudioPreparation({build,grammarRecords:prepared.records})?.catch?.(()=>{}); } catch { /* audio observer is advisory */ }
    };
    const scheduleAfterPaint = () => {
      audioPrepRaf = null;
      if (audioPrepDone) return;
      if (typeof setTimeout === 'function') audioPrepZeroTimer = setTimeout(runAudioPrep, 0);
      else runAudioPrep();
    };
    if (typeof requestAnimationFrame === 'function' && typeof setTimeout === 'function') {
      audioPrepRaf = requestAnimationFrame(scheduleAfterPaint);
      audioPrepFallbackTimer = setTimeout(runAudioPrep, 150);
    } else if (typeof setTimeout === 'function') {
      audioPrepZeroTimer = setTimeout(runAudioPrep, 0);
    } else {
      runAudioPrep();
    }
  }
  function onPagehide(event) {
    if (event?.persisted === true) return;
    window.removeEventListener('pagehide', onPagehide);
    cancelAudioPrep();
    disposeSwDict();
    disposeAppearance();
    voicePort?.abortAll?.();
    window.removeEventListener('resize', onResize);
    unfollowHostVoice();
    unfollowHostLanguage();
    disposeViewport();
    disposeStart();
    app.dispose();
  }
  window.addEventListener('pagehide', onPagehide);
} catch(error) {
  root.replaceChildren();
  const message=document.createElement('p');
  message.setAttribute('role','alert');
  root.append(message);
  if(window.frameElement?.bunkiStudyPort?.pinnedStudy!==undefined){
    message.textContent=english?'This card is unavailable right now.':'今はこのカードを開けません。';
    message.style.fontSize='max(18px,1em)';
  } else {
    message.textContent=english?'Study materials could not be opened.':'学習教材を開けませんでした。';
    if(window.frameElement?.bunkiStudyPort?.adapter) {
      const retry=document.createElement('button');
      retry.type='button';
      retry.textContent=english?'Try opening again':'もう一度開く';
      retry.onclick=()=>location.reload();
      root.append(retry);
    }
    const details=document.createElement('details'),label=document.createElement('summary'),reason=document.createElement('p');
    label.textContent=english?'Technical details':'詳細';
    reason.textContent=String(error?.message||error);
    details.append(label,reason);root.append(details);
  }
}
