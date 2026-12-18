import {buildKanjiCapacityReport} from '../kanji/capacity.mjs';
import {renderKanjiCapacity} from '../kanji/panel.mjs';
export {startAcceptedAudioHost,acceptedAudioSourceRevision} from './accepted-audio-host.mjs';
export {createBrowserAudioPackHost} from './browser-audio-pack-host.mjs';
import {createBackupStatusObserver} from './backup-status.mjs';
import {createFactoryStatusReader,factoryRequest} from './factory-status.mjs';
import {provisionalRows} from './provisional-cards.mjs';
import {targetChunkReading} from '../player/passage-reading-evidence.mjs';
import {applyKinsoku} from '../player/kinsoku.mjs';
import {watchRubyLayout} from '../player/ruby-layout.mjs';
import {watchWordPopover} from './word-popover.mjs';
import { createRecallTimer, createNode } from '../player/presentation.mjs';
import { renderVocabularyPassage,renderVocabularyBack,renderVocabularyRelated,renderVocabularyEntry } from '../player/vocabulary.mjs';
import {contentReady} from '../player/content-ready.mjs';
import {vocabularyOccurrence,vocabularyLookupTarget,vocabularyLookupEvidence,boundedPassageResolution,publicationLookupBoundary,corroboratedPart,grammarPartBoundary,selectedFormCapture,reviewedTokenReference,lookupReadingPresentation,reviewedDictionaryEntry,reviewedActionCapture} from '../player/passage-reading-evidence.mjs';
import { dayBounds, payloadHash } from '../replay.mjs';
import {translateInterfaceText,formatInterfaceText,defaultInterfaceLanguage,renderInterfacePair,formatStudyDate,formatStudyMinutes} from './interface-language.mjs';
import {createEar,createEarHandlers,createEarMarkHandlers,findEarUnit,earAvailability,buildEarMark,paintEar,aimEarHighlight,earCaretAt,earReadingIndex,earNoVoiceLine,createEarBands} from './ear.mjs';
import {createOneVoice} from './one-voice.mjs';
import {joinSpeak,flightKey} from '../audio/speak-join.mjs';
import {cardFrontRead,cardWordSpeech,patternSpeech,answerAudioPath,answerAudioPress,answerAudioMode,readStatus,readFailure,savedFrontPassage,isRecordedOnly,recordedRead,recordingPlan,savedPassagePlan,wholePassagePlan,openingSentence,wholePlayer,freeTextAvailable,createClipMemo,READING_LIGHT_KEY,READING_LIGHT_COLORS,readingLightColor} from './card-audio.mjs';
import {nextStep} from '../vendor/engine.js';
import {customSessionPanel} from './custom-session.mjs';
import {studyDayView,studyNewCardAvailability,studyReviewSummary,studyNewCardCost} from './study-loop.mjs';
import {createSessionEvidence} from './session-timings.mjs';
import {operationState,retainOperationProof} from './operation-result.mjs';
import {createSharedActivityTracker} from './sync-evidence.mjs';
import {createUpdateBoundary} from './update-boundary.mjs';
import {isRetryableProdSyncError} from './prod-native-sync.mjs';
import {watchLocalDayBudget} from './local-budget.mjs';
import {createTrialAudio} from './trial-audio.mjs';
import {createRevealSpeak} from './reveal-speak.mjs';
import {trialAudioFor,cardSpeakFailureRoute,autoSpeechStops,speakLineKind,createSpeechLineLog,SPEAK_OFFLINE_LINE,pairingProven} from './card-speak-route.mjs';
import {voiceLine,voiceCause,voiceStatusLine,VOICE_WORDS,withKey,VOICE_KEY_HELP,VOICE_MEDIA,RECORDING_SUMMARY} from '../audio/voice-lines.mjs';
import {createMediaSessionLink,webClientShell} from '../audio/media-session.mjs';
import {createStudyAudio,studyAudioSourceFields,studyAudioSourcePlan} from './study-audio.mjs';
import {planOnDemandSpeech,describeSpeakError,SPEAK_ERRORS} from '../audio/on-demand-speech.mjs';
import {createSpeechInput} from '../audio/speech-input.mjs';
import {createSpeechQueue,SPEEDS} from '../audio/speech-queue.mjs';
import {splitSentences,normaliseSpeechText,isJapaneseEnough,voiceKeyFor} from '../audio/speech-text.mjs';
import {createAudioPlayer,clipBroken} from '../audio/speech-player.mjs';
import {speakableText,offsetOf,rangeFor,showSpeaking as markSpeaking} from '../audio/speech-highlight.mjs';
import {createSpeechLight} from '../audio/speech-bands.mjs';
import {cardSpeakTarget,cardVoiceProfile,speechInputFor,cardSpeakEligible} from '../audio/speak-keys.mjs';
import {collectSpeechItems,createSessionPreloader} from '../audio/session-preloader.mjs';
import {createLocalIntentJournal,cardRequestIdempotencyKey,sentenceContextHash} from '../player/intent-journal.mjs';
import {wordActionEligibility,findTransferSentence,captureReadingHeld,projectReadingEncounters,projectHistoricalCapturePreview,historicalChoice} from '../player/reading-encounters.mjs';
const MODULES = [['all','すべて','すべてのデッキ'],['n2','N2','日本語能力試験'],['n1','N1','日本語能力試験'],['senmon','専門','考えを深める言葉'],['kotoba','わたしの言葉','拾い集めた言葉'],['grammar','文法','意味・思い出す']];
const GRADES = [[1,'もう一度','Again','再'],[2,'難しい','Hard','難'],[3,'正解','Good','良'],[4,'簡単','Easy','易']];
// R1 grades (the owner, 11-18: "days, minutes, hours, months ... just like ANKI"): months from 30 days, years from 365, one decimal at most.
const oneDecimal = n => { const r = Math.round(n*10)/10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
export const intervalLabel = ms => ms < 60000 ? '1分未満' : ms < 3600000 ? `${Math.ceil(ms/60000)}分` : ms < 86400000 ? `${Math.ceil(ms/3600000)}時間` : ms < 30*86400000 ? `${Math.round(ms/86400000)}日` : ms < 365*86400000 ? `${oneDecimal(ms/(30*86400000))}ヶ月` : `${oneDecimal(ms/(365*86400000))}年`;
const interval = intervalLabel;
export function intervalLabelEn(ms){
  if(ms>=86400000&&ms<30*86400000){
    const days=Math.round(ms/86400000);
    return `${days} ${days===1?'day':'days'}`;
  }
  return ms < 60000 ? '<1 min' : ms < 3600000 ? `${Math.ceil(ms/60000)} min` : ms < 86400000 ? `${Math.ceil(ms/3600000)} hr` : ms < 365*86400000 ? `${oneDecimal(ms/(30*86400000))} mo` : `${oneDecimal(ms/(365*86400000))} yr`;
}

/** Select only from scheduler-admitted queues; daily permits and topic filters remain backend-owned. */
export function nextRapidFireStudy(backend,module='all',at=Date.now(),gradedTaskKey=null,onReadyQueue=null,backlog=false) {
  const another=entry=>entry.taskKey!==gradedTaskKey;
  const tasks=backend.readProjection().tasks,scoped=backend.queue({module,backlog}).filter(another);
  const chooseDue=(scope,ready,ahead)=>{
    const learning=backend.queue({module:scope,learningOnly:true}).filter(another);
    const entries=new Map([...ready,...learning].map(entry=>[entry.taskKey,entry]));
    const step=nextStep({now:new Date(at),ahead,
      queue:ready.filter(entry=>{const card=tasks[entry.taskKey]?.card;return card&&card.state!==0&&![1,3].includes(card.state);}).map(entry=>entry.taskKey),
      learning:learning.map(entry=>({id:entry.taskKey,due:Date.parse(tasks[entry.taskKey].card.due)}))});
    return step.show?{entry:entries.get(step.show),early:step.early}:null;
  };
  let fullReady;const allReady=()=>fullReady??=(module==='all'?scoped:backend.queue({module:'all',backlog}).filter(another));
  const selected=result=>{if(result?.entry&&onReadyQueue)onReadyQueue(allReady());return result;};
  const withinModule=chooseDue(module,scoped,false);
  if(withinModule?.entry)return selected(withinModule);
  const all=allReady(),otherDue=chooseDue('all',all,false);
  if(otherDue?.entry)return selected(otherDue);
  const fresh=entry=>{const card=tasks[entry.taskKey]?.card;return !card||card.state===0;};
  const entry=scoped.find(fresh)||all.find(fresh);
  if(entry)return selected({entry,early:false});
  const learning=backend.queue({module:'all',learningOnly:true}).filter(another).filter(entry=>{
    const card=tasks[entry.taskKey].card,due=Date.parse(card.due),reviewed=Date.parse(card.last_review);
    return Number.isFinite(reviewed)&&Number.isFinite(due)&&due>reviewed&&at-reviewed>=(due-reviewed)/2;
  });
  const early=nextStep({now:new Date(at),queue:[],ahead:true,learning:learning.map(entry=>({id:entry.taskKey,due:Date.parse(tasks[entry.taskKey].card.due)}))});
  return early.show?selected({entry:learning.find(entry=>entry.taskKey===early.show),early:early.early}):null;
}

// Resolve the original tap once after the dictionary arrives. The sheet,
// word speaker, automatic capture, practice and request share this result.
export function planWordLookup(e,info,resolved,{dictionary,catalog,contentRevision,resolveWord}){
  // Consult the source and its exact shard before a broad result is
  // narrowed. An unverified voice never inherits another tap's owner.
  let publication=grammarPartBoundary(e,info,resolved,dictionary)??publicationLookupBoundary(e,info,resolved,dictionary);
  if(!publication||publication.unconfirmed&&publication.resolved?.kind==='chunk'){
    const word=corroboratedPart(e,info,resolved,dictionary);
    if(word)publication={target:null,resolved:word};
  }
  resolved=boundedPassageResolution(e,info,resolved,dictionary);
  // A corroborated broader inflection is evidence for its whole
  // form only. Never attach it to this smaller automatic tap.
  if(e.contractId==='vocabulary.read.v1'&&info.location==='passage'&&
     !info.isTarget&&resolved?.kind==='chunk'&&resolved.surface!==info.surface)
    resolved={kind:'pending',lemma:info.surface,reading:null};
  const other=info.isTarget&&e.contractId==='vocabulary.read.v1'?e:resolved?resolved.deck||null:resolveWord(info.surface);
  const target=publication?publication.target:vocabularyLookupTarget(e,info,other);
  // The same lexical key in a different occurrence is not today's test.
  if(publication){
    const hit=publication.resolved;
    resolved=hit?.kind==='chunk'&&(hit.start!==info.span.start||hit.end!==info.span.end)?
      {kind:'pending',lemma:info.surface}:hit;
  }else resolved=vocabularyLookupEvidence(e,target,resolved);
  const meaning=target?.defJa||(resolved?.kind==='dictionary'?resolved.glosses.join('; '):resolved?.kind==='kanji'?resolved.meanings.join('; '):null);
  const reading=target?.reading||resolved?.reading||(resolved?.kind==='kanji'?resolved.readings.join('・'):null);
  const reviewedEntry=reviewedDictionaryEntry(e,info,dictionary);
  const hasEntry=!!target||resolved&&resolved.kind!=='pending';
  const capture={surface:info.surface,kind:'lookup',location:info.location,contextTaskKey:e.taskKey,contentRevision,revealed:true,
    span:info.span,targetTaskKey:target?.taskKey??null,depth:info.depth??1,source:info.source??{context:info.location==='definition'?e.defJa:e.ja},...(target?{lemma:target.term,reading:target.reading,resolution:{status:'catalog-exact',guid:target.noteGuid}}:resolved?.lemma?{lemma:resolved.lemma,...(resolved.reading?{reading:resolved.reading}:{}),resolution:{status:hasEntry?'dictionary':'unresolved',source:resolved.source||null}}:{})};
  const selected=reviewedEntry?null:selectedFormCapture(e,info,target,capture);
  const familiarityCapture=reviewedActionCapture(e,info,dictionary,catalog,capture)??selected??capture;
  const lookupTarget=reviewedEntry?catalog.find(entry=>entry.taskKey===familiarityCapture.targetTaskKey)??null:target;
  // An aligned publication form outranks a conflicting tokenizer.
  // Its segment list and glosses must not leak through a subordinate fold.
  const printed=selected?.reading&&selected.surface!==target?.term;
  if(printed&&resolved?.kind==='chunk'&&
     targetChunkReading(e,info,target,resolved,reading)!==selected.reading)resolved=null;
  const lookupEntry=printed?{...target,term:selected.surface,reading:selected.reading}:reviewedEntry?{term:reviewedEntry.lemma,reading:reviewedEntry.reading,meaning:reviewedEntry.glosses.join('; '),source:`${reviewedEntry.source} · EDRDG · ${reviewedEntry.sourceId||''}`} :target&&resolved?.kind!=='chunk'?target:{term:resolved?.kind==='chunk'?resolved.surface:resolved?.lemma||info.surface,reading:targetChunkReading(e,info,target,resolved,reading),pos:Array.isArray(resolved?.pos)?resolved.pos.join(' · '):null,meaning:resolved?.glosses?.join('; ')||meaning,sourceIsInterfaceCopy:resolved?.kind==='chunk',source:resolved?.kind==='chunk'?'形態素解析による語のまとまり。各部分の語義・文法は配布デッキとJMdictに基づきます。':resolved?.source?`${resolved.source} · EDRDG · ${resolved.sourceId||''}`:null};
  const lexicalSource=reviewedEntry?'dictionary':lookupEntry===target||printed?'card':['dictionary','kanji'].includes(resolved?.kind)?'dictionary':null;
  const readingPresentation=lookupReadingPresentation(e,info,lookupEntry,{lexicalSource});
  return {publication,resolved,target,meaning,reading,reviewedEntry,hasEntry,capture,familiarityCapture,lookupTarget,lookupEntry,lexicalSource,readingPresentation};
}

/** One Bunki sitting, captured from the door the learner pressed. The
 * scheduler still owns every admission, order, topic, sibling and permit.
 * Only unseen candidates are narrowed. A validated unfinished attempt may
 * stay at its exact key for restoration, never as a standing exception. */
export function freshStudyView(backend,level){
  if(typeof level!=='string'||!/^N[1-5]$/u.test(level))throw Error('invalid-fresh-level');
  const wanted=level.toLowerCase();
  const select=(rows,restoring)=>{
    const p=backend.readProjection();
    return rows.filter(entry=>{
      const key=entry?.taskKey;
      if(typeof key!=='string'||!key||!Object.hasOwn(p.tasks,key))return false;
      const task=p.tasks[key];
      if(!task||task.taskKey!==key||!Object.hasOwn(task,'module')||!Object.hasOwn(entry,'module')||
        !task.module||task.module!==entry.module)return false;
      if(key===restoring||Object.hasOwn(p.introductions,key)&&p.introductions[key])return true;
      const state=task.card==null?0:task.card.state;
      return state===0?task.module===wanted:[1,2,3].includes(state);
    });
  };
  return Object.freeze({level,select,readProjection:()=>backend.readProjection(),
    queue:(options,restoring)=>select(backend.queue(options),restoring)});
}

// Removing off-level stock must never create a new early-learning turn.
// The unfiltered policy also has to admit this exact step for restoration.
function nextOrdinaryStudy(backend,view,module,at,previous,ready=null,backlog=false){
  const next=nextRapidFireStudy(view,module,at,previous,ready,backlog);
  if(view===backend||!next?.early)return next;
  const canonical=nextRapidFireStudy(backend,module,at,previous,null,backlog);
  return canonical?.early&&canonical.entry?.taskKey===next.entry.taskKey?next:null;
}

/** Actual DOM app; backend commands own every learner mutation. */
export function mountStudyApp(root, { backend, catalog, themes, grammar = null, dictionary = null, platform = {}, corpus = null, legacyHistory = null, preferences = globalThis.localStorage, now = Date.now, initialModule = 'all', initialFreshLevel }) {
  if(!MODULES.some(([id])=>id===initialModule))throw Error('invalid-initial-module');
  const document = root.ownerDocument, win = document.defaultView;
  const pairedPhone = ['paired-dev','paired-prod'].includes(platform.storageKind);
  const nativeStatus=platform.screensRelease;
  const nativeScreens=typeof nativeStatus?.version==='string'&&/^[a-f0-9]{40}$/.test(nativeStatus.version)?nativeStatus:null;
  const pwaBuild=pairedPhone?document.querySelector('meta[name="nsrs-app-build"]')?.content:null;
  const screensVersion=nativeScreens?.version.slice(0,12)??(/^pwa-[a-f0-9]{64}$/.test(pwaBuild??'')?pwaBuild.slice(0,16):null);
  const canRequestGoBack=typeof nativeScreens?.requestGoBack==='function'&&typeof nativeScreens.previousVersion==='string'
    &&/^[a-f0-9]{40}$/.test(nativeScreens.previousVersion);
  let goBackState=nativeScreens?.pending===true?'requested':'idle';
  const rawAppUpdate=platform.appUpdate??null;
  const appUpdateInstalled=rawAppUpdate&&(typeof rawAppUpdate.shortVersion==='string'?rawAppUpdate:rawAppUpdate.installed);
  const nativeAppUpdate=appUpdateInstalled&&typeof appUpdateInstalled.shortVersion==='string'&&appUpdateInstalled.shortVersion.trim()?Object.freeze({
    shortVersion:appUpdateInstalled.shortVersion.trim(),
    bundleVersion:typeof appUpdateInstalled.bundleVersion==='string'&&appUpdateInstalled.bundleVersion.trim()?appUpdateInstalled.bundleVersion.trim():'0',
    canUpgrade:rawAppUpdate.canUpgrade===true||appUpdateInstalled.canUpgrade===true,
    status:typeof rawAppUpdate.status==='function'?()=>rawAppUpdate.status():null,
    check:typeof rawAppUpdate.check==='function'?()=>rawAppUpdate.check():null,
    install:typeof rawAppUpdate.install==='function'?sha=>rawAppUpdate.install(sha):null,
  }):null;
  let appUpdateState='idle',appUpdateCandidate=null,appUpdateLastStatus=null,appUpdateBusy=false,appUpdateStatusLoaded=false;
  if(platform.presentation!==undefined&&!['phone','desktop'].includes(platform.presentation))throw Error('invalid-study-presentation');
  const phonePresentation=platform.presentation===undefined?pairedPhone:platform.presentation==='phone';
  const embedded=platform.embedded===true;
  if(initialFreshLevel!==undefined&&!embedded)throw Error('invalid-fresh-level');
  let ordinaryStudy=initialFreshLevel===undefined?backend:freshStudyView(backend,initialFreshLevel);
  const bunkiStudy=embedded&&platform.storageKind==='bunki-shared';
  // A pronunciation is a clue on a scored front. Only practice allows help before reveal.
  const silentFront=c=>bunkiStudy&&!!c&&!c.revealed&&c.attempt?.mode!=='practice';
  const showNav=!embedded||platform.embeddedNav===true;
  if(embedded)document.documentElement.dataset.embedded='1';
  else delete document.documentElement.dataset.embedded;
  const sharedAudioDeclared=platform.audioDownloadFailure===true||platform.audio!==undefined&&platform.audio!==null;
  // One request per text and voice in flight: the reveal, P, 読む and the ear share it (N2-INT).
  // N7: a reply from the network proves the pairing again (a kept clip does not): automatic speech comes back, no reload.
  // N7 fix 2: the same reply tells the reveal's line log which standing causes it disproves (voiceAnswered).
  let audioPreloader=null;
  const speakJoined=joinSpeak((target,input,options)=>{
    audioPreloader?.beginForeground(flightKey(target,input));
    return Promise.resolve(win.nihongoSpeak.speak(target,input,...(options?[options]:[]))).then(reply=>{
      if(pairingProven(reply))restoreAutoSpeech();
      voiceAnswered(reply);
      audioPreloader?.observeReply(reply);
      return reply;
    }).finally(()=>{audioPreloader?.endForeground();});
  });
  const cardSpeakBridge=!sharedAudioDeclared&&typeof win.nihongoSpeak?.speak==='function'?Object.freeze({web:win.nihongoSpeak.web===true,prefetch:typeof win.nihongoSpeak?.prefetch==='function',speak:speakJoined}):null;
  // Manual passage playback takes precedence over an old recording plan on the same web bridge.
  const manualPassage=cardSpeakBridge?.web===true&&win.nihongoSpeak.manualPassage===true;
  const recordedOnly=!!cardSpeakBridge&&!manualPassage&&isRecordedOnly(win.nihongoSpeak);
  const wholeCardSpeech=!!cardSpeakBridge&&!manualPassage&&!recordedOnly;
  let audioDownloadsSuspended=false,audioDownloadActionFailed=false,audioDownloadsSnapshot=null;
  const trialAudio=trialAudioFor({sharedAudio:sharedAudioDeclared,bridge:cardSpeakBridge,create:()=>createTrialAudio({origin:platform.audioOrigin??win.nihongoNativeSync?.origin??win.location?.origin})});
  let trialAudioPlaybackGeneration=0;
  let cardSpeakContext=null,cardSpeakSource=null,cardSpeakOwner=null,cardSpeakPlayGeneration=0;
  let cardSpeakPresses=0,cardSpeakOwnSuspend=null;  // N7 fix 2: his presses on a held clip; the client's own suspend
  let cardClipResume=null;  // N7 fix 3b (F2): the pending check of the last resume of the held clip
  let sharedAudioOwner=null,sharedAudioRoot=null,sharedAudioRootState=sharedAudioDeclared?'idle':'absent',sharedAudioRootPromise=null,sharedAudioRootController=null;
  const studyAudio=sharedAudioDeclared?createStudyAudio({capability:platform.audio,authorize:()=>sharedAudioAuthorized(),preflight:platform.audioDownloads?.authorizePlayback}):null;
  const speakPlayer=createAudioPlayer(document,{onOutsideStart:()=>outsideStartPaused()});
  // On iPhone a user's gesture can unlock this audio element before the requested clip arrives.
  // The native bridge already admits asynchronous media playback.
  const primeSpeakPlayer=()=>{if(cardSpeakBridge?.web===true)speakPlayer.prime();};
  // N7 fix 3: the lock screen's, Control Center's and the earphones' play and pause (syncMediaSession). Fix 3b (the lead,
  // M): only in the iPhone's web client in this round. In the Mac app's shell the link touches nothing (no handler, no
  // playback state, no metadata), and the platform's play stays an outside start, paused again at once.
  const mediaLink=createMediaSessionLink(webClientShell(win)?win:null);
  let speakRate=1;
  try{const stored=Number(win.localStorage.getItem('nihongo.speak-rate.v1'));if(SPEEDS.includes(stored))speakRate=stored;}catch{}
  let speakReader=null,wordSpeech=null,blockSpeech=null,selectionSpeech=null,selectionSpeechTarget=null,readSessions=0;
  let selectionChip=null,selectionChipTimer=null,dynamicSpeech='unknown';
  let readingColor='off';
  try{readingColor=readingLightColor(preferences.getItem(READING_LIGHT_KEY));}catch{}
  let readingColorStorage=null;
  try{if(preferences===win.localStorage)readingColorStorage=preferences;}catch{}
  let readingLight=readingColor!=='off',readingColorSaving=false;
  const readingLightKept=()=>typeof preferences?.supports!=='function'||preferences.supports(READING_LIGHT_KEY)===true;
  // N5: the speaking light is one even band per line in its own layer, the same in every engine; the custom highlight
  // and the data-speaking marks stay as data and carry no colour (WebKit paints neither inside a word button).
  // N7 (review of c4f6312): a paused read keeps its sentence lit but nothing moves by itself: the light looks four times a
  // second instead of every frame (battery on a phone); pause and resume redraw it, which re-decides.
  const speechLight=createSpeechLight(document,{parent:root,enabled:()=>readingLight,idle:()=>readOf(speakReader)==='paused'&&!wordSpeech&&!blockSpeech&&!selectionSpeech});
  // N6-9: the clips of the card on screen are kept while it is shown, so a second tap, or the answer side after the
  // question side (one text, one voice), asks for nothing again. A day's budget refusal of free text holds for that day.
  const cardClips=createClipMemo();let cardClipsVoice=null,freeTextRefusedDay=null;
  // Any other speaker clearing its light hands it back to the sentence a read is on.
  function readHost(session,item){
    if(!session||!item)return null;
    return item.part==='word'?session.term:session.passages[item.passageIndex??0];
  }
  function showSpeaking(range,host){
    const reading=speakReader,lit=reading?.sentences[reading.lit],litHost=readHost(reading,lit);
    if(!range&&lit&&litHost?.isConnected){range=rangeFor(litHost,lit.start,lit.end);host=litHost;}
    markSpeaking(range,host);speechLight.set('speaking',range??null);
  }
  let cardSpeakTurn=null;
  const h = (tag, attrs, ...children) => createNode(document, tag, attrs, ...children);
  const button = (text, fn, attrs = {}) => h('button', { type:'button', onclick: fn, ...attrs }, text);
  let screen = 'today', module = initialModule, current = null, busy = false, notice = '', pendingIntent = null, pendingAction = null, factoryRetry = null, disposed = false, pop = null, lastReview = null, practiceOnceModal = null;
  // Dedicated durable Intent Journal storage (strictly outside appearance.mjs whitelist!).
  const intentJournal=(platform.intentJournal&&typeof platform.intentJournal.readProjection==='function'&&typeof platform.intentJournal.append==='function')
    ?platform.intentJournal
    :createLocalIntentJournal({
      storage:(()=>{try{return platform.intentStorage??win.localStorage??null;}catch{return null;}})(),
      learner:backend.learner,
      installId:backend.installation,
      syncIntents:typeof platform.syncIntents==='function'?platform.syncIntents:null,
      getFsrsProjection:()=>backend.readProjection(),
      now,
      initialEntries:Array.isArray(platform.intentJournal)?platform.intentJournal:null,
      initialDrafts:Array.isArray(platform.drafts)?platform.drafts:null,
      onEntry:platform.onIntentEntry??null,
    });
  if(Array.isArray(platform.drafts)&&platform.drafts.length&&intentJournal.readDrafts().length===0){
    try{intentJournal.setDrafts(platform.drafts);}catch{/* read-only/unavailable storage */}
  }
  const readIntentProjection=()=>intentJournal.readProjection(backend.readProjection());
  const readLocalDrafts=()=>intentJournal.readDrafts();
  const appendIntent=(type,data)=>typeof intentJournal.appendAsync==='function'
    ?intentJournal.appendAsync(type,data)
    :Promise.resolve().then(()=>intentJournal.append(type,data));
  const commitIntent=(type,data,after=null)=>{
    const op=appendIntent(type,data);
    void op.then(()=>{if(!disposed&&typeof after==='function')after();},()=>{
      if(!disposed){
        message('変更を保存できませんでした。保存領域を確認してください。');
        if(typeof after==='function')after();
      }
    });
    return op;
  };
  const undoWordIntent=(event,seen,readLive,after)=>{
    if(disposed||!event.currentTarget?.isConnected)return;
    const live=readLive();
    if(!live?.canUndo||live.undoTargetCmdId!==seen.undoTargetCmdId)return after();
    commitIntent('undo',{targetCmdId:seen.undoTargetCmdId},after);
  };
  const pendingDraftActions=new Set();
  const failedDiscardDrafts=new Map();
  const failedEditDrafts=new Map();
  const draftEditValues=new Map();
  const syncIntentJournal=async()=>{
    if(typeof platform.syncIntents==='function'&&platform.intentJournal===intentJournal)return platform.syncIntents();
    return intentJournal.sync();
  };
  // Practice has no grade event. Its own reveal controls the Ear and selections.
  function practiceSpeechHeld(target){
    const modal=(target?.nodeType===3?target.parentElement:target)?.closest?.('[data-practice-once-modal]');
    if(!modal)return false;
    const answer=modal.querySelector('[data-practice-once-answer]');
    return !answer||answer.hidden;
  }
  function stopPracticeSpeech(modal){
    if(selectionSpeech?.host&&modal.contains(selectionSpeech.host))stopSpeakSelection();
    else if(selectionSpeechTarget?.host&&modal.contains(selectionSpeechTarget.host))hideSpeakSelection();
  }
  function closePracticeOnce(){
    if(!practiceOnceModal)return;
    const {dialog:modal,savedWinScrollY,savedMainScrollTop,savedCardScrollTop}=practiceOnceModal;
    practiceOnceModal=null;
    stopPracticeSpeech(modal);
    try{if(modal.open)modal.close();}catch{}
    modal.remove();
    try{win.scrollTo(0,savedWinScrollY);}catch{}
    if(main)main.scrollTop=savedMainScrollTop;
    const cardEl=main?.querySelector?.('.study-card');
    if(cardEl)cardEl.scrollTop=savedCardScrollTop;
    syncStudyRecallTimer();
    updateBoundary?.sync();
  }
  // The tap belongs to one line. A stale offset, normalized match or repeated
  // spelling without an exact location cannot choose an occurrence for the learner.
  function practicePrintedSpan(text, head, source) {
    const form = source?.printedSurface ?? head;
    if (typeof text !== 'string' || typeof form !== 'string' || !form.trim()) return null;
    const span = source?.printedSpan;
    if (span != null) {
      const { start, end, unit } = span;
      if (unit !== 'utf16-code-unit' || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
          start < 0 || end > text.length || end <= start || text.slice(start, end) !== form) return null;
      return { start, end };
    }
    const start = text.indexOf(form);
    if (start < 0 || text.indexOf(form, start + 1) !== -1) return null;
    return { start, end: start + form.length };
  }
  function openPracticeOnce({surface,reading='',meaning='',contextSentence='',contextSentenceEn='',
    printedSurface,printedSpan,transferSentence=null}){
    if(updateBoundary?.held||disposed)return;
    closePopover();
    closePracticeOnce();
    const savedWinScrollY=typeof win.scrollY==='number'?win.scrollY:0;
    const savedMainScrollTop=main?.scrollTop??0;
    const savedCardScrollTop=main?.querySelector?.('.study-card')?.scrollTop??0;
    const hasTransfer=!!transferSentence?.ja;
    let mode=hasTransfer&&!contextSentence?'transfer':'rehearsal';
    let revealed=false;
    const modal=h('dialog',{class:'practice-once-modal','data-practice-once-modal':'','aria-label':sharedAudioText('1回だけ練習','Practice once')});
    const renderBody=()=>{
      const transfer=mode==='transfer';
      const activeSentence=transfer?transferSentence.ja:contextSentence||printedSurface||surface;
      const translation=transfer?transferSentence.en:contextSentence?contextSentenceEn:'';
      const hit=practicePrintedSpan(activeSentence,surface,transfer?transferSentence:{printedSurface,printedSpan});
      const line=hit?[activeSentence.slice(0,hit.start),
        h('mark',{class:'practice-once-target'},activeSentence.slice(hit.start,hit.end)),
        activeSentence.slice(hit.end)]:activeSentence;
      const modeBadge=transfer
        ?copy('span','別の文で確認 · 成績なし','Transfer check · not graded',{class:'practice-mode-badge','data-practice-mode':'transfer'})
        :copy('span','この文で練習 · 成績なし','Rehearsal · not graded',{class:'practice-mode-badge','data-practice-mode':'rehearsal'});
      const switchRow=hasTransfer&&contextSentence?h('div',{class:'practice-mode-switch'},
        copyButton('復習練習','Rehearsal',()=>{mode='rehearsal';revealed=false;renderBody();},{class:mode==='rehearsal'?'quiet active':'quiet','data-practice-switch':'rehearsal','aria-pressed':String(mode==='rehearsal')}),
        copyButton('別の文で確認','Transfer check',()=>{mode='transfer';revealed=false;renderBody();},{class:mode==='transfer'?'quiet active':'quiet','data-practice-switch':'transfer','aria-pressed':String(mode==='transfer')})):null;
      const body=h('div',{class:'practice-once-body'},
        h('div',{class:'practice-once-header'},modeBadge),
        switchRow,
        h('p',{class:'passage practice-once-sentence','data-vocabulary-source':'',lang:'ja'},line),
        revealed
          ?h('div',{class:'practice-once-answer','data-practice-once-answer':''},
              h('div',{class:'practice-once-title',lang:'ja'},
                h('h2',{class:'practice-once-term','data-vocabulary-entry':''},surface),
                reading?h('span',{class:'reading','data-vocabulary-entry':''},reading):null),
              meaning?h('p',{class:'english','data-vocabulary-entry':''},meaning):null,
              translation&&translation!==meaning?h('p',{class:'english practice-once-translation',lang:'en','data-vocabulary-source':''},translation):null)
          :copyButton('答えを見る','Show answer',()=>{revealed=true;renderBody();},{class:'primary','data-practice-once-reveal':''}),
        h('div',{class:'dialog-actions'},
          copyButton('閉じる','Close',closePracticeOnce,{class:'quiet','data-practice-once-close':''})));
      stopPracticeSpeech(modal);
      modal.replaceChildren(body);
      localize();
    };
    modal.addEventListener('cancel',event=>{event.preventDefault();closePracticeOnce();});
    renderBody();
    practiceOnceModal={dialog:modal,savedWinScrollY,savedMainScrollTop,savedCardScrollTop};
    root.append(modal);
    try{modal.showModal();}catch{modal.setAttribute('open','');}
    syncStudyRecallTimer();
    updateBoundary?.sync();
  }
  let nativeSyncState={paired:false,state:'idle',error:null},nativeSyncBusy=false,nativeStatusGeneration=0,nativeSyncActionError=null,nativePairDraft='';
  let startupSyncPending=platform.storageKind==='native-worker-prod'&&!!platform.nativeSync;
  let activeNativeSyncFlight=null,offlineRecoveryPending=false;
  let saveStatusGeneration=0,noticeOwner=null;
  let saveBacklogSince=null,saveBacklogTimer=null,lastSaveStatus=null;
  let typedBusy=false,typedDraft='',typedSentence='';
  const typedSaved={word:'',sentence:''};
  let swipeGrading=false;try{swipeGrading=preferences.getItem('nihongo.swipe-grading.v1')==='true';}catch{}
  const savedReveal=()=>wholeCardSpeech&&typeof win.nihongoSpeak?.local==='function';
  let speakOnReveal=!bunkiStudy;
  try{
    const choice=preferences.getItem('nihongo.speak-on-reveal.v1');
    speakOnReveal=bunkiStudy?choice==='true':choice!=='false';
  }catch{}
  const currentReveal=c=>!disposed&&screen==='study'&&c===current&&c?.revealed===true&&
    speakOnReveal&&savedReveal()&&document.visibilityState!=='hidden'&&ownsGrade(c);
  // Bunki checks the device only after reveal. Standalone Study retains its original front request.
  // Offline it still asks the bridge (a kept clip may answer); an offline answer is silent. A refusal that will not fix
  // itself stops automatic requests for the session.
  const requestCardClip=c=>cardSpeakBridge.speak(sharedAudioGuid(c.entry),speechInputFor(cardSpeakTarget(c.entry).text,cardVoiceProfile(c.entry)));
  const revealSpeak=createRevealSpeak({
    speak:requestCardClip,
    prepare:async c=>{
      if(bunkiStudy){
        if(currentReveal(c)){
          const saved=await win.nihongoSpeak.local(sharedAudioGuid(c.entry),speechInputFor(cardSpeakTarget(c.entry).text,cardVoiceProfile(c.entry)));
          if(saved?.ok===true&&saved.cache==='local'&&saved.rawBytes instanceof Uint8Array&&saved.rawBytes.length)return saved;
        }
        return {ok:false,error:'not-cached'};
      }
      if(!audioPreloader||audioPreloader.canPrefetch(win.nihongoSpeak.canRequest?.()===true))return requestCardClip(c);
      // During a service pause the automatic reveal may use only saved audio.
      const saved=await win.nihongoSpeak.local?.(sharedAudioGuid(c.entry),speechInputFor(cardSpeakTarget(c.entry).text,cardVoiceProfile(c.entry)));
      return saved?.ok?saved:{ok:false,error:'preload-paused'};
    },
    play:(c,reply)=>{if(!bunkiStudy||currentReveal(c))playCardSpeak(c,{reply,auto:true});},
    fail:(c,reply)=>{if(!bunkiStudy)playCardSpeak(c,{reply,auto:true});},
    enabled:()=>speakOnReveal,
    canSpeak:c=>(!bunkiStudy||currentReveal(c))&&cardSpeakSpeakable(c),
    stops:reply=>autoSpeechStops(reply?.error),
    prime:()=>{try{resumeCardSpeakContext(ensureCardSpeakContext());}catch{}},
  });
  // N7 (review mu34, concern 4): after a 401 stopped automatic speech, the pairing proven again (a reply from the network,
  // or this Mac's pairing or sync succeeding) brings it back in the same session; no reload.
  function restoreAutoSpeech(){try{revealSpeak.restore();}catch{}try{audioPreloader?.restore();}catch{}}
  const shippedCatalog=catalog;
  const activityTracker=createSharedActivityTracker({installation:backend.installation,afterSeq:platform.activitySince??backend.readProjection().appliedSeq,now,labelForInstallation:platform.labelForInstallation});
  let sharedActivity=activityTracker.snapshot(),boundaryQueue=[],boundaryNotice=null,lastSharedActivityKey=null;
  const observeSharedActivity=()=>{sharedActivity=activityTracker.observe(backend.readSharedActivity?.(activityTracker.cursor),backend.readProjection());};
  const customOptions={mode:'review-ahead',aheadDays:1,size:20,untilDone:false,filters:{level:'',module:'all',tag:'',recentlyFailed:false,order:'due'}};
  let customRun=null,customBusy=false,pausedStudy=null,parkedStudy=null,scheduledPage=0,sessionShown=0,boundaryPreparation=null;
  const sessionPreferences=preferences&&typeof preferences.setItem==='function'?{
    getItem:key=>preferences.getItem(key),
    setItem(key,value){const result=preferences.setItem(key,value);trackPreferencePromise(result);return result;},
  }:preferences;
  const sessionEvidence=createSessionEvidence({preferences:sessionPreferences,learner:backend.learner,installation:backend.installation,now});
  let activeSession=null,finishState=null,finishGuardTimer=null,costState=null;const acknowledgedDays=new Set();
  let toastTimer=null,lastInputSource='pointer';const frontCache=new Map();
  // R1 (the owner, 11-18): each grade shows its wait, as in Anki; on unless this device stored an explicit "false".
  let intervalHints=true;try{intervalHints=preferences.getItem('nihongo.interval-hints.v1')!=='false';}catch{}
  let budgetWatcher=null;
  let pendingObservation=false,pendingOperation=null,operationSequence=0;
  const manualDraft={word:'',reading:'',meaning:'',example:'',note:''};
  const manualSaved={word:'',reading:'',meaning:'',example:'',note:''};
  const paceDraft={};
  let todayTotalDraft={};
  let weekdayDraft={},weekdayPending=null;
  const defaultLanguage=defaultInterfaceLanguage(win.navigator);
  let interfaceLanguage=defaultLanguage;try{const stored=preferences.getItem('nihongo.interface-language.v1');if(['ja','en','both'].includes(stored))interfaceLanguage=stored;}catch{}
  const originalLabels=new WeakMap(),originalAttributes=new WeakMap(),cardViews=new WeakMap();
  const copy=(tag,ja,en,attrs={})=>renderInterfacePair(h(tag,attrs),ja,en,interfaceLanguage,{inline:tag==='button'||attrs['data-interface-layout']==='inline'});
  const copyButton=(ja,en,action,attrs={})=>copy('button',ja,en,{type:'button',onclick:action,...attrs});
  const online=()=>typeof platform.isOnline==='function'?platform.isOnline():win.navigator.onLine!==false;
  function dayPreloadItems(entries=null){
    // Bounded to today's normal queue (never sweeps historical backlog) so opt-in preloading stays predictable.
    const list=entries??ordinaryStudy.queue({module});
    return collectSpeechItems(list,{allowDynamic:dynamicSpeech!=='off',maxItems:60});
  }
  function upcomingPreloadItems(currentKey){
    const source=customRun?customRun.remaining:ordinaryStudy.queue({module,backlog:activeSession?.backlog===true});
    const list=[];
    for(const entry of source){
      if(entry?.taskKey===currentKey)continue;
      list.push(entry);
      if(list.length>=2)break;
    }
    return collectSpeechItems(list,{allowDynamic:dynamicSpeech!=='off',maxItems:2});
  }
  function paintAudioPreload(){
    if(disposed||!audioPreloader)return;
    const nodes=root.querySelectorAll('[data-audio-preload-row]');
    if(!nodes.length)return;
    const snap=audioPreloader.snapshot();
    for(const node of nodes){
      const count=Number(node.dataset.audioPreloadCount)||snap.total;
      const label=node.querySelector('[data-audio-preload-status]');
      const action=node.querySelector('[data-audio-preload-action]');
      if(!label||!action)continue;
      let ja='',en='',btnJa='',btnEn='',btnMode='done';
      if(snap.state==='running'){
        ja=`音声を準備中 ${snap.ready}/${snap.total}`;en=`Preparing audio ${snap.ready}/${snap.total}`;
        btnJa='一時停止';btnEn='Pause';btnMode='pause';
      }else if(snap.state==='rate-limited'){
        ja=`音声準備 ${snap.ready}/${snap.total}（速度調整中…）`;en=`Audio ${snap.ready}/${snap.total} (pacing…)`;
        btnJa='一時停止';btnEn='Pause';btnMode='pause';
      }else if(snap.state==='paused'&&snap.pausedReason==='save-failed'&&snap.total>0){
        ja=`音声の保存を確認できませんでした（${snap.ready}/${snap.total}）`;en=`Couldn't confirm audio was saved (${snap.ready}/${snap.total})`;
        btnJa='再開';btnEn='Resume';btnMode='resume';
      }else if(snap.state==='done'&&snap.ready<snap.total){
        ja=`準備済みの音声 ${snap.ready}/${snap.total}`;en=`Audio prepared for ${snap.ready} of ${snap.total}`;
      }else if(snap.state==='done'&&snap.total>0){
        ja=`今日の音声を準備済み（${snap.ready}/${snap.total}）`;en=`Today's audio ready (${snap.ready}/${snap.total})`;
      }else if(snap.state==='paused'&&snap.total>0){
        ja=`音声準備 ${snap.ready}/${snap.total}（一時停止中）`;en=`Audio ${snap.ready}/${snap.total} (paused)`;
        btnJa='再開';btnEn='Resume';btnMode='resume';
      }else if(snap.state==='budget-stopped'){
        ja='音声の上限に達したため準備を止めました';en='Audio preloading paused (limit reached)';
      }else if(snap.state==='offline'){
        ja='オフラインのため音声準備を一時停止中';en='Audio preloading paused offline';
      }else if(snap.state!=='unpaired'&&count>0){
        ja=`今日の音声（${count}枚）`;en=`Today's audio (${count})`;
        btnJa='事前に読み込む';btnEn='Preload';btnMode='start';
      }
      node.dataset.audioPreloadState=snap.state;
      node.hidden=!ja&&!btnJa;
      renderInterfacePair(label,ja,en,interfaceLanguage,{inline:true});
      action.hidden=!btnJa;
      action.dataset.audioPreloadMode=btnMode;
      if(btnJa)renderInterfacePair(action,btnJa,btnEn,interfaceLanguage,{inline:true});
    }
  }
  function audioPreloadControl(count){
    if(!audioPreloader||count<=0)return null;
    return h('div',{class:'secondary audio-preload-row','data-audio-preload-row':'','data-audio-preload-count':String(count)},
      h('span',{'data-audio-preload-status':'',role:'status'}),' ',
      button('',()=>{
        const snap=audioPreloader.snapshot();
        if(snap.state==='running'||snap.state==='rate-limited')audioPreloader.pause();
        else if(snap.state==='paused'&&snap.total>0)audioPreloader.resume();
        else audioPreloader.preloadDay(dayPreloadItems(),{manual:true});
        paintAudioPreload();
      },{class:'text-link','data-audio-preload-action':''}));
  }
  // Day preparation and rolling look-ahead can both buy clips on a cache miss.
  if(!bunkiStudy&&!manualPassage&&cardSpeakBridge?.prefetch){
    audioPreloader=createSessionPreloader({
      prefetch:(target,input,opts)=>win.nihongoSpeak.prefetch(target,input,opts),
      has:(target,input)=>win.nihongoSpeak.has?.(target,input)===true,
      ...(typeof win.nihongoSpeak?.verifyCached==='function'?{verifyCached:(target,input)=>win.nihongoSpeak.verifyCached(target,input)}:{}),
      online,
      canRun:()=>speakOnReveal&&!disposed&&!updateBoundary?.held,
      concurrency:1,
      lookAheadCount:2,
      maxMissesPerMin:6,
      maxRequestsPerMin:30,
      foregroundCooldownMs:3000,
      onProgress:()=>{paintAudioPreload();},
    });
  }
  let startedOffline=platform.startedOffline===true&&!online();
  const canRequestNewCards=()=>typeof platform.requestNewCards==='function'&&(typeof platform.canRequestNewCards==='function'?platform.canRequestNewCards({nativeSyncState}):platform.canRequestNewCards===true);
  const canSaveNewAllowanceOffline=platform.canSaveNewAllowanceOffline===true;
  const actionFlights=new Map();let actionFlightSeq=0,updateBoundary=null;
  function beginFlight(label){
    if(disposed)return()=>{};
    const id=++actionFlightSeq;actionFlights.set(id,label);updateBoundary?.sync();
    let ended=false;return()=>{if(ended)return;ended=true;actionFlights.delete(id);updateBoundary?.sync();};
  }
  function trackPreferencePromise(result){
    if(!result||typeof result.then!=='function')return result;
    const end=beginFlight('preference');result.then(()=>end(),()=>end());return result;
  }
  function trackBudgetRefresh(){
    const end=beginFlight('budget');
    let result;
    try{result=backend.refreshLocalDayBudget();}
    catch(error){end();throw error;}
    if(!result||typeof result.then!=='function'){end();return result;}
    return result.then(value=>{end();return value;},error=>{end();throw error;});
  }
  function storedPreference(key){try{return preferences.getItem(key);}catch{return null;}}
  function preferenceChanged(key,current,fallback,valid=()=>true){
    const stored=storedPreference(key);
    return stored==null||!valid(stored)?current!==fallback:String(stored)!==String(current);
  }
  function readUpdateBlockers(){
    const blockers=new Set();
    if(current&&!current.committed)blockers.add('attempt');
    if(parkedStudy||pausedStudy)blockers.add('paused-attempt');
    if(busy)blockers.add('busy');
    if(typedBusy)blockers.add('typed-busy');
    if(customBusy)blockers.add('custom-busy');
    if(pendingIntent||pendingOperation)blockers.add('pending-operation');
    if(boundaryPreparation)blockers.add('boundary-preparation');
    if(factoryRetry)blockers.add('factory-retry');
    if(weekdayPending)blockers.add('weekday-pending');
    if(costState?.pending)blockers.add('cost-pending');
    if(pop)blockers.add('lookup');
    if(practiceOnceModal)blockers.add('practice-once');
    if(document.querySelector('dialog[open]'))blockers.add('dialog');
    if((typedDraft&&typedDraft!==typedSaved.word)||(typedSentence&&typedSentence!==typedSaved.sentence))blockers.add('typed-draft');
    if(Object.keys(manualDraft).some(key=>manualDraft[key]!==manualSaved[key]))blockers.add('manual-draft');
    if(preferenceChanged('nihongo.interface-language.v1',interfaceLanguage,defaultLanguage,value=>['ja','en','both'].includes(value)))blockers.add('preference-language');
    if(preferenceChanged('nihongo.qa.appearance.v1',theme,'auto',value=>value==='auto'||Object.hasOwn(themes.themes,value)))blockers.add('preference-theme');
    if(preferenceChanged('nihongo.swipe-grading.v1',String(swipeGrading),'false',value=>value==='true'||value==='false'))blockers.add('preference-swipe');
    if(preferenceChanged('nihongo.speak-on-reveal.v1',String(speakOnReveal),String(!bunkiStudy),value=>value==='true'||value==='false'))blockers.add('preference-speak-on-reveal');
    if(preferenceChanged('nihongo.interval-hints.v1',String(intervalHints),'true',value=>value==='true'||value==='false'))blockers.add('preference-hints');
    if(nativePairDraft.trim())blockers.add('pairing-draft');
    for(const field of document.querySelectorAll('[data-host-settings] input,[data-host-settings] textarea')){
      const hint=[field.id,field.name,field.getAttribute('data-pair-code'),field.getAttribute('data-invitation')].join(' ').toLowerCase();
      if(/(pair|invit)/.test(hint)&&String(field.value??'').trim())blockers.add('host-pairing-draft');
    }
    try{
      const planned=plannedSettings(backend.readProjection());
      if(Object.keys(paceDraft).some(key=>String(paceDraft[key])!==String(planned[key]??'')))blockers.add('pace-draft');
      const limits=planned.studyPolicy?.newByWeekday??Array(7).fill(planned.newPerDayTotal);
      if(Object.entries(weekdayDraft).some(([day,value])=>String(value)!==String(limits[day])))blockers.add('weekday-draft');
      if(todayTotalDraft.value!==undefined&&String(todayTotalDraft.value)!==String(backend.todayAllowance?.()?.limit??''))blockers.add('today-total-draft');
    }catch{blockers.add('projection');}
    for(const label of new Set(actionFlights.values()))blockers.add('flight:'+label);
    return [...blockers];
  }
  updateBoundary=createUpdateBoundary({
    readBlockers:readUpdateBlockers,
    readFlights:()=>actionFlights.size,
    onHold:()=>{root.setAttribute('inert','');stopTrialAudio();},
    onRelease:()=>{root.removeAttribute('inert');},
  });
  const dayView=({restEvidence=screen!=='study'}={})=>studyDayView(backend.readProjection(),catalog,{at:now(),installation:backend.installation,queue:backend.queue(),offline:!online(),canRequestPermits:canRequestNewCards(),canSyncPermits:platform.canSyncPermits===true,verifiedRestDays:restEvidence?(backend.readVerifiedRestDays?.().days??[]):[],sessionTimings:sessionEvidence.read(backend.readProjection()).entries});
  const newCardAvailability=(queue=null)=>studyNewCardAvailability(backend.readProjection(),
    ordinaryStudy===backend||customRun?catalog:ordinaryStudy.select(catalog),
    {at:now(),installation:backend.installation,queue:queue??backend.queue(),offline:!online(),canRequestPermits:canRequestNewCards(),canSyncPermits:platform.canSyncPermits===true});
  // Today's totals, completion and forecasts are global. Narrow only the
  // new-card offers and visible count belonging to this sitting.
  function sittingPlan(view){
    if(ordinaryStudy===backend||customRun)return view;
    const {availability}=newCardAvailability();
    return {...view,availability,newToday:availability.readyNew+availability.requestableNew};
  }
  function localized(jp){return formatInterfaceText(jp,interfaceLanguage);}
  const sourceCopy='.passage,.grammar-front,.grammar-back,[data-vocabulary-entry],[data-vocabulary-source]';
  const isSourceCopy=element=>element.closest(sourceCopy)&&!element.closest('[data-interface-copy]');
  function displayDate(value,options={}){const date=new Date(value),zone=options.timeZone?{timeZone:options.timeZone}:{},jp=`${date.toLocaleDateString('ja-JP',{month:'long',day:'numeric',...zone})}（${date.toLocaleDateString('ja-JP',{weekday:'short',...zone})}）${options.timeStyle?date.toLocaleTimeString('ja-JP',{timeStyle:'short',...zone}):''}`,en=new Intl.DateTimeFormat('en-US',options).format(date);return renderInterfacePair(h('span'),jp,en,interfaceLanguage);}
  function localize(){
    const scope=embedded?root:document;
    for(const element of scope.querySelectorAll('[data-interface-ja][data-interface-en]')){
      if(!isSourceCopy(element))renderInterfacePair(element,element.dataset.interfaceJa,element.dataset.interfaceEn,interfaceLanguage,{inline:element.dataset.interfaceLayout==='inline'||!!element.closest('button,option')&&element.dataset.interfaceLayout!=='grade'});
    }
    const walker=document.createTreeWalker(embedded?root:document.body,win.NodeFilter.SHOW_TEXT),nodes=[];let node;
    while(node=walker.nextNode()){
      const parent=node.parentElement;if(!parent||isSourceCopy(parent)||parent.closest('[data-interface-ja][data-interface-en]'))continue;
      nodes.push(node);
    }
    for(const node of nodes){
      const prior=originalLabels.get(node),jp=prior&&node.nodeValue===prior.rendered?prior.source:node.nodeValue;
      const english=translateInterfaceText(jp);
      if(node.parentElement.tagName==='OPTION')renderInterfacePair(node.parentElement,jp,english,interfaceLanguage,{inline:true});
      else if(english!==jp&&!node.parentElement.closest('button,script,style')){
        node.replaceWith(renderInterfacePair(h('span'),jp,english,interfaceLanguage));
      }else{const rendered=localized(jp);originalLabels.set(node,{source:jp,rendered});if(node.nodeValue!==rendered)node.nodeValue=rendered;}
    }
    for(const element of root.querySelectorAll('[aria-label],[placeholder],[title]')){
      if(isSourceCopy(element)||element.closest('[data-trial-audio]'))continue;
      const before=originalAttributes.get(element)||{},after={};
      for(const name of ['aria-label','placeholder','title'])if(element.hasAttribute(name)){
        const value=element.getAttribute(name),source=before[name]&&value===before[name].rendered?before[name].source:value,rendered=localized(source);
        element.setAttribute(name,rendered);after[name]={source,rendered};
      }
      originalAttributes.set(element,after);
    }
    document.documentElement.lang=interfaceLanguage==='en'?'en':'ja';
    document.documentElement.dataset.kanjiInterfaceLanguage=interfaceLanguage;
  }
  function languagePicker(compact=false){const select=h('select',{'aria-label':'表示言語','data-interface-language':'',onchange:async e=>{if(updateBoundary?.held)return;interfaceLanguage=e.target.value;for(const picker of root.querySelectorAll('[data-interface-language]'))picker.value=interfaceLanguage;const end=beginFlight('preference');try{await preferences.setItem('nihongo.interface-language.v1',interfaceLanguage);}catch{message('表示言語を保存できません。');}finally{end();render();}}},h('option',{value:'ja'},'日本語'),h('option',{value:'en'},'English'),h('option',{value:'both'},'両方'));select.value=interfaceLanguage;return h('label',{class:`language-picker${compact?' compact':''}`},h('span',{},'表示言語'),select);}
  let refreshFactoryRows=()=>{};
  let provisionalListener=null, provisionalGeneration=0;
  function stopProvisionalListener(){
    provisionalGeneration++;
    if(provisionalListener){win.removeEventListener('nihongo-provisional-changed',provisionalListener);provisionalListener=null;}
  }
  const factoryStatuses=createFactoryStatusReader({inspectMany:platform.inspectCardsFactory,inspect:platform.inspectCardFactory,catalog,getProjection:()=>backend.readProjection(),onUpdate:()=>{if(!disposed&&screen==='words')refreshFactoryRows();}});
  function reconcileUnknownFactoryRows(){factoryStatuses.inspectUnknown(backend.readProjection().captures.filter(c=>!c.targetTaskKey&&['unknown','unsure'].includes(c.kind)));}
  let themePreferenceSet=false;
  let theme = 'auto', query = '', wordFilter = 'all',wordPage=0;
  try { const stored=preferences.getItem('nihongo.qa.appearance.v1');themePreferenceSet=stored!==null;theme=stored||'auto'; } catch { /* preference unavailable */ }
  const dark = win.matchMedia('(prefers-color-scheme: dark)');
  function applyTheme(value, save = true) {
    theme = Object.hasOwn(themes.themes, value) || value === 'auto' ? value : 'auto';
    const resolved = theme === 'auto' ? (dark.matches ? 'dark' : 'washi') : theme;
    const tokens = themes.themes[resolved].tokens;
    for (const [key, value] of Object.entries(tokens)) document.documentElement.style.setProperty(`--${key}`, value);
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = themes.themes[resolved].scheme;
    if (save) try {
      const previousSet=themePreferenceSet,saved=preferences.setItem('nihongo.qa.appearance.v1', theme);themePreferenceSet=true;
      if(saved&&typeof saved.then==='function'){const end=beginFlight('preference');saved.then(()=>end(),()=>{themePreferenceSet=previousSet;message('この端末に色の設定を保存できません。');end();});}
    } catch { message('この端末に色の設定を保存できません。'); }
    for (const picker of root.querySelectorAll('[data-theme-picker]')) picker.value = theme;
    updateBoundary?.sync();
  }
  const darkChanged = () => { if (theme === 'auto') applyTheme('auto', false); };
  dark.addEventListener('change', darkChanged);
  applyTheme(theme, false);
  function themePicker() {
    const select = h('select', { 'aria-label':'色を選ぶ', 'data-theme-picker':'', onchange: e => applyTheme(e.target.value) },
      h('option', {value:'auto'}, '自動'), ...Object.entries(themes.themes).map(([id, item]) => h('option',{value:id},item.name)));
    select.value = theme;
    return h('label',{class:'theme-picker'},h('span',{},'色'),select);
  }
  const statusLine = h('p',{class:'save-status',role:'status','data-save-status':''},'読み込み中…');
  const live = h('p',{class:'notice',role:'status','aria-live':'polite'});
  const main = h('main',{id:'main',tabindex:'-1'});
  const nav = showNav ? h('nav',{'aria-label':'メイン'}, ...[['today','今日'],['words','単語'],['record','記録'],['settings','設定']].map(([id,label]) =>
    button(label,() => navigate(id),{'data-nav':id}))) : null;
  const embeddedEarSlot = embedded ? h('div',{class:'embedded-ear-slot','data-embedded-ear-slot':''}) : null;
  const sharedStatus=h('div',{class:'shared-status','data-shared-status':''},h('p',{role:'status','data-offline-status':'',hidden:true}),statusLine,h('div',{'data-shared-activity':''}),...(embeddedEarSlot?[embeddedEarSlot]:[]));
  if (embedded) {
    root.replaceChildren(...(nav?[nav]:[]),sharedStatus,main,live);
  } else {
    root.replaceChildren(h('header',{class:'app-header'},h('a',{class:'brand',href:'#','aria-label':'Nihongo Study',onclick:e=>{e.preventDefault();navigate('today');}},'集中道場',h('span',{},'Nihongo Study')),h('div',{class:'header-controls'},languagePicker(true),themePicker())),
      h('aside',{class:'qa-banner','aria-label':'Study data notice'},corpus?.release3FullCorpus?'全デッキ · 全文英訳付き。':'QAプレビュー · テスト用の記録です。実際の学習履歴には影響しません。'),nav,sharedStatus,main,live,
      h('footer',{},h('span',{},'一つずつ、確かに。')));
  }
  const backupAlert=h('aside',{class:'backup-alert',role:'alert','data-backup-alert':'',hidden:true});
  if(typeof platform.backupStatus==='function')main.before(backupAlert);
  // The ear (voice plan N2): one mark in the top bar, the state on <html>, one document-level capture handler (ear.mjs).
  const earParts=buildEarMark(document),earTimer=(fn,ms)=>win.setTimeout(fn,ms),earClear=id=>win.clearTimeout(id);
  let earReading=null,earReadingFrom=null;
  const earBands=createEarBands(document,{enabled:()=>readingLight});
  function applyReadingLight(redraw=false){
    readingLight=readingColor!=='off';
    document.documentElement.dataset.readingLight=readingColor;
    if(redraw){speechLight.redraw();earBands.redraw();}
  }
  applyReadingLight();
  // N8e: the card the ear belongs to: the one shown when it was turned on (none, away from the cards), then each card shown
  // while it is on. A card other than that one turns it off, even after a stay away from the cards (placeEar).
  let earCard=null,earMode='off';

  function refreshReadingLightPickers(){
    for(const picker of root.querySelectorAll('select[data-reading-light]')){
      picker.value=readingColor;
      picker.disabled=readingColorSaving;
    }
  }

  function sharedReadingLightChanged(event){
    if(event.storageArea!==readingColorStorage||(event.key!==READING_LIGHT_KEY&&event.key!==null))return;
    const color=readingLightColor(storedPreference(READING_LIGHT_KEY));
    if(color===readingColor)return;
    readingColor=color;
    applyReadingLight(true);
    refreshReadingLightPickers();
  }
  if(readingColorStorage)win.addEventListener('storage',sharedReadingLightChanged);

  function readingLightPicker(){
    const select=h('select',{'data-reading-light':'',disabled:readingColorSaving,onchange:async event=>{
      const input=event.currentTarget,previous=readingColor;
      if(updateBoundary?.held||readingColorSaving){input.value=previous;return;}
      readingColor=readingLightColor(input.value);
      readingColorSaving=input.disabled=true;
      applyReadingLight(true);
      const end=beginFlight('preference');
      // Older browser shells recognize only 'false' as Off. The native bridge expects the canonical 'off' value.
      try{await preferences.setItem(READING_LIGHT_KEY,readingColorStorage&&readingColor==='off'?'false':readingColor);}
      catch{
        readingColor=previous;
        if(!disposed){applyReadingLight(true);message('この端末に表示設定を保存できません。');}
      }
      finally{
        readingColorSaving=false;
        refreshReadingLightPickers();
        end();
      }
    }},...Object.entries(READING_LIGHT_COLORS).map(([color,[ja,en]])=>copy('option',ja,en,{value:color})));
    select.value=readingColor;
    return h('label',{class:'theme-picker'},copy('span','読み上げのハイライト','Reading highlight'),select);
  }
  // In study the no-voice line is the study toast: in the bar it would cover 残り (fix round 1).
  const ear=createEar({phone:phonePresentation,speak:earSpeak,paint:view=>{if(disposed)return;
      if(view.mode!=='off'&&earMode==='off')earCard=current?.entry?.taskKey??null;earMode=view.mode;
      paintEar(earParts,view,interfaceLanguage);
      if(view.state==='novoice'&&main.querySelector('[data-focus]')){const [ja,en]=earNoVoiceLine(view.reason);showToast(ja,en,4000,{'data-ear-toast':''});}
    },aim:unit=>{aimEarHighlight(unit);earBands.set('aim',unit?.host?.isConnected?rangeFor(unit.host,unit.start,unit.end):null);},
    setTimer:earTimer,clearTimer:earClear,availability:()=>earAvailability({bridge:win.nihongoSpeak,dynamicSpeech}),quiet:()=>readerReading()});
  const earHandlers=createEarHandlers({ear,phone:phonePresentation,caretAt:event=>earCaretAt(document,event),isMark:node=>earParts.root.contains(node),
    find:(target,options)=>practiceSpeechHeld(target)||
      (silentFront(current)&&(target?.nodeType===3?target.parentElement:target)?.closest?.('[data-card][data-reveal]'))?null:findEarUnit(target,{...options,readingFor:term=>{if(earReadingFrom!==catalog){earReadingFrom=catalog;earReading=earReadingIndex(catalog);}return earReading(term);}})});
  for(const [type,listener] of Object.entries(createEarMarkHandlers({ear,setTimer:earTimer,clearTimer:earClear})))earParts.mark.addEventListener(type,listener);
  // One sound at a time (N2-INT): a path about to sound claims the floor; every other path stops.
  const oneVoice=createOneVoice();
  oneVoice.path('card',()=>stopCardSpeak());
  oneVoice.path('packs',()=>{if(current?.audioPlaying){stopTrialAudio();syncSharedAudioDom(current);}});
  // N5: a read held for a pressed speaker (P, 🔊, the ear) is not stopped by that speaker's claim; it takes itself up again.
  // N7 (the owner's rule: only pause, the end or leaving stops a reading): no claim stops the card's read, held or paused.
  oneVoice.path('reading',()=>{stopSpeakBlocks();stopWordSpeech();stopSpeakSelection();});
  const backupObserver=createBackupStatusObserver({read:platform.backupStatus,isVisible:()=>document.visibilityState!=='hidden',onChange:()=>paintBackupStatus(),schedule:(fn,delay)=>win.setTimeout(fn,delay),cancel:id=>win.clearTimeout(id)});
  function backupFailureCopy(code){
    if(code==='export-too-large')return 'バックアップに失敗しました。サーバーのエクスポートが大きすぎます。新しいバックアップは作成されませんでした。';
    if(code==='backup-write-failed')return 'バックアップ先への保存を完了できませんでした。一部の保存先にはコピーがある場合があります。';
    if(code==='backup-interrupted')return 'バックアップが中断されました。完了を確認できません。';
    return 'バックアップに失敗しました。設定でバックアップの状態を確認してください。';
  }
  function paintBackupStatus(){
    if(disposed)return;const status=backupObserver.read(),code=status.failure?.code??(status.unavailable?'backup-status-unavailable':null);
    backupAlert.hidden=!code;
    if(code){const text=code==='backup-status-unavailable'?'バックアップの状態を読み取れません。完了したかは未確認です。':backupFailureCopy(code);renderInterfacePair(backupAlert,text,translateInterfaceText(text),interfaceLanguage);}
    const detail=root.querySelector('[data-backup-detail]');if(detail){detail.replaceChildren(...backupDetail().childNodes);localize();}
  }
  function backupDetail(){
    const status=backupObserver.read(),record=status.record,section=h('section',{'data-backup-detail':''},h('h2',{},'バックアップ'));
    const description=status.unavailable?'バックアップの状態を読み取れません。完了したかは未確認です。':!record?'この保存先でバックアップの実行記録はまだ確認されていません。':record.observation==='running'?'バックアップを作成中です。':record.observation==='interrupted'?'バックアップが中断されました。完了を確認できません。':record.observation==='completed'?'指定された保存先へのバックアップを作成しました。':'直近のバックアップは失敗しました。';
    section.append(h('p',{},description));
    if(status.failure)section.append(h('p',{},backupFailureCopy(status.failure.code)));
    if(record){section.append(copy('p',`保存先：${record.attempt.completedTargets} / ${record.attempt.expectedTargets}完了`,`Destinations completed: ${record.attempt.completedTargets} / ${record.attempt.expectedTargets}`));
      if(record.lastSuccess&&Number.isFinite(new Date(record.lastSuccess.finishedAt).getTime()))section.append(copy('p',`直近の完了：${formatStudyDate(record.lastSuccess.finishedAt,backend.readProjection().settings.learnerTimezone,'ja')}`,`Last completion: ${formatStudyDate(record.lastSuccess.finishedAt,backend.readProjection().settings.learnerTimezone,'en')}`));}
    section.append(h('p',{class:'secondary'},'この表示は確認できたバックアップ実行だけを示します。クラウドへのアップロード完了を示すものではありません。'));return section;
  }
  const rubyLayout=watchRubyLayout(root);
  async function updateStatus({presentation=false}={}) {
    const generation=++saveStatusGeneration;
    let status;
    try { status=await (presentation&&backend.presentationStatus?backend.presentationStatus():backend.status()); }
    catch {
      if(!disposed&&generation===saveStatusGeneration){
        if(statusLine.hidden){lastSaveStatus=null;paintSharedStatus();}
        const finishSync=main.querySelector('[data-finish-sync]');
        if(finishSync)renderInterfacePair(finishSync,'保存状態を確認できません。','Could not check save status.',interfaceLanguage);
        message('保存状態を読み取れません。再読み込み前にバックアップを取ってください。','save-status');
      }
      return;
    }
    if (disposed||generation!==saveStatusGeneration) return;
    if(noticeOwner==='save-status')message('');
    paintSaveStatus(status);let nativeRequested=false;
    if(platform.nativeSync&&!nativeSyncBusy){nativeRequested=true;const generation=++nativeStatusGeneration;try{const sync=await platform.nativeSync.status();if(disposed||generation!==nativeStatusGeneration)return;const pairedChanged=nativeSyncState.paired!==sync.paired,couldRequest=canRequestNewCards();nativeSyncState=sync;if(pairedChanged&&sync.paired&&!sync.error)restoreAutoSpeech();if((pairedChanged||couldRequest!==canRequestNewCards())&&['today','settings'].includes(screen)){render();return;}const state=root.querySelector('[data-native-sync-status]');if(state){const description=nativeSyncDescription();renderInterfacePair(state,description,translateInterfaceText(description),interfaceLanguage);}}catch(error){if(!disposed&&generation===nativeStatusGeneration){nativeSyncState={...nativeSyncState,state:'error',error:['authentication-required','credential-storage-failed','invalid-credential'].includes(error?.message)?error.message:'status-unavailable'};const state=root.querySelector('[data-native-sync-status]');if(state){const description=nativeSyncDescription();renderInterfacePair(state,description,translateInterfaceText(description),interfaceLanguage);}}}}
    if(disposed||generation!==saveStatusGeneration)return;
    if(nativeRequested)paintSaveStatus(status);
    // A render or backend notice can supersede the first status request. Only
    // the current native observation decides the one initial quiet sync.
    if(nativeRequested&&startupSyncPending){startupSyncPending=false;if(!nativeSyncActionError&&!nativeSyncState.error)attemptAutoSync(false,{startup:true});else if(retryableSyncFailure())scheduleSyncRetry();}
  }
  function ageSaveBacklog(){
    saveBacklogTimer=null;
    if(disposed||!lastSaveStatus||saveBacklogSince===null)return;
    const remaining=3000-(win.performance.now()-saveBacklogSince);
    if(remaining>0){saveBacklogTimer=win.setTimeout(ageSaveBacklog,remaining);return;}
    if(lastSaveStatus.pendingUpload>0||lastSaveStatus.applied!==lastSaveStatus.head)statusLine.dataset.studySync='attention';
  }
  function paintSaveStatus(status){
    lastSaveStatus=status;
    const paired=['paired-dev','paired-prod','native-worker-qa'].includes(platform.storageKind)||nativeSyncState.paired||platform.isPaired?.()===true;
    const hostState=platform.getSyncState?.(),flight=nativeSyncBusy||hostState==='syncing';
    const synced=paired&&online()&&!status.blocked&&status.head!=null&&status.pendingUpload===0&&status.applied===status.head&&(hostState!==undefined?hostState==='up-to-date':platform.storageKind!=='native-worker-prod'||nativeSyncState.state==='up-to-date');
    const hostError=platform.getSyncError?.()||(hostState==='update-required'?'update-required':hostState==='paused-auth'?'authentication-required':['error','blocked','backoff'].includes(hostState)?'sync-unavailable':null);
    const detail=nativeSyncNeedsAttention()?nativeSyncDescription():hostError==='update-required'?'アプリの更新が必要です。記録は端末に残っています。':hostError==='authentication-required'?'同期の設定を確認してください。記録は端末に残っています。':hostError?'通信を確認できませんでした。未送信の記録は端末に残っています。同じ操作を再試行できます。':'';
    const jp=flight?'同期中…':detail||(!paired?'この端末に保存しました。同期は未設定です。':`${synced?'同期済み':'同期を待っています'}${status.pendingUpload?`・未送信${status.pendingUpload}件`:''}`);
    const en=flight?'Syncing…':detail?translateInterfaceText(detail):!paired?'Saved on this device. Sync is not set up.':`${synced?'Synced':'Waiting to sync'}${status.pendingUpload?` · ${status.pendingUpload} ${status.pendingUpload===1?'record':'records'} not sent yet`:''}`;
    // A paired Bunki frame can show the routine unsent count in its existing
    // offline chip. Leave the full sync status for errors, flights and finish.
    statusLine.hidden=embedded&&platform.storageKind==='bunki-shared'&&paired&&!online()&&
      !flight&&!detail&&!status.blocked&&Number.isSafeInteger(status.pendingUpload)&&status.pendingUpload>=0;
    renderInterfacePair(statusLine,jp,en,interfaceLanguage);const finishSync=main.querySelector('[data-finish-sync]');if(finishSync)renderInterfacePair(finishSync,jp,en,interfaceLanguage);
    const diagnostics=root.querySelector('[data-study-diagnostics-values]');if(diagnostics)diagnostics.textContent=diagnosticValues();
    statusLine.dataset.pending = String(status.pendingUpload);
    const backlog=status.pendingUpload>0||status.applied!==status.head;
    if(backlog&&saveBacklogSince===null)saveBacklogSince=win.performance.now();
    if(!backlog){saveBacklogSince=null;win.clearTimeout(saveBacklogTimer);saveBacklogTimer=null;}
    const pendingFor=saveBacklogSince===null?0:win.performance.now()-saveBacklogSince;
    if((platform.storageKind==='native-worker-prod'||pairedPhone||platform.getSyncState)&&backlog&&pendingFor<3000&&saveBacklogTimer===null)
      saveBacklogTimer=win.setTimeout(ageSaveBacklog,3000-pendingFor);
    statusLine.dataset.studySync=!online()||hostError||nativeSyncNeedsAttention()||backlog&&pendingFor>=3000?'attention':'quiet';
    paintSharedStatus();
    localize();
  }
  function paintSharedStatus(){
    const chip=sharedStatus.querySelector('[data-offline-status]');chip.hidden=online();chip.dataset.startedOffline=String(!online()&&startedOffline);
    if(!online()){
      const saved=!!lastSaveStatus&&!busy&&(!pendingIntent||operationState(pendingOperation?.result,pendingOperation?.policy).persisted);
      const device=['Mac','iPhone'].includes(platform.localDeviceLabel)?platform.localDeviceLabel:null;
      if(statusLine.hidden&&lastSaveStatus){
        const {pendingUpload:n,applied,head}=lastSaveStatus;
        const jp=(startedOffline?'オフラインで起動':'オフライン')+
          (saved?`・${device??'端末'}に保存済み`:'')+(n?`・未送信${n}件`:applied!==head?'・同期待ち':'');
        const en=(startedOffline?'Started offline':'Offline')+
          (saved?(device?` · saved on this ${device}`:' · saved here'):'')+(n?` · ${n} unsent`:applied!==head?' · sync pending':'');
        renderInterfacePair(chip,jp,en,interfaceLanguage);
      }else renderInterfacePair(chip,(startedOffline?'オフラインで起動しました':'オフライン')+(saved?`・この${device??'端末'}に保存`:''),(startedOffline?'Started offline':'Offline')+(saved?` · saved on this ${device??'device'}`:''),interfaceLanguage);
    }
    const rows=sharedStatus.querySelector('[data-shared-activity]'),key=JSON.stringify([sharedActivity.updated,sharedActivity.limitSettings,interfaceLanguage]);if(key===lastSharedActivityKey)return;lastSharedActivityKey=key;rows.replaceChildren();
    appendSharedActivity(rows);
  }
  function appendSharedActivity(rows){
    for(const update of sharedActivity.updated){const name=update.label??'別の端末',english=update.label??'another device',date=new Date(update.receivedAt),timeZone=backend.readProjection().settings.learnerTimezone,options={timeStyle:'short',...(timeZone?{timeZone}:{})},jpTime=date.toLocaleTimeString('ja-JP',options),enTime=date.toLocaleTimeString('en-US',options);rows.append(copy('p',`${name}から更新を受信しました（復習${update.count}件・${jpTime}）。`,`Updated from ${english} · ${update.count} reviews · ${enTime}`,{'data-remote-update':''}));}
    for(const setting of sharedActivity.limitSettings){const name=setting.label??'別の端末',english=setting.label??'another device';rows.append(copy('p',`今日の新規上限${setting.total}枚は${name}で設定されました。`,`Today's new-card limit of ${setting.total} was set on ${english}.`,{'data-remote-limit':''}));}
  }
  function consumeStudyBoundary(){
    observeSharedActivity();
    if(!sharedActivity.changedTaskKeys.length){boundaryNotice=null;return;}
    const projection=backend.readProjection(),selected=customRun?[current?.entry,...customRun.remaining].filter(Boolean).map(entry=>entry.taskKey):null;
    const eligible=customRun?(customRun.newOnly?backend.queue().filter(entry=>!projection.introductions[entry.taskKey]):backend.customSession({...customRun.options,untilDone:true}).entries):ordinaryStudy.queue();
    const chosen=selected&&new Set(selected),after=eligible.filter(entry=>!chosen||chosen.has(entry.taskKey)).map(entry=>entry.taskKey),skips=activityTracker.consumeBoundary(boundaryQueue,after,projection);boundaryQueue=after;
    const labels=new Set(skips.map(row=>row.label)),label=labels.size===1&&!labels.has(null)?skips[0].label:null;
    boundaryNotice=skips.length?{ja:`${label??'別の端末'}で復習済みの${skips.length}枚を、この学習から除きました。`,en:`Skipped ${skips.length} cards already reviewed on ${label??'another device'}.`}:null;
  }
  function message(text,owner=null) { notice = text; noticeOwner=owner; live.textContent = text;localize(); }
  function navigate(next) {
    if (updateBoundary?.held) return;
    if (busy || typedBusy || customBusy || pendingIntent) return message('保存を確認してから移動してください。失敗した場合は再試行できます。');
    pendingStart++;
    if(screen==='study'&&current)return pauseStudy(next);
    boundaryPreparation=null;current?.timer.dispose();current?.hesitation?.dispose(); current = null; customRun=null; activeSession=null;finishState=null;win.clearTimeout(finishGuardTimer);screen = next; closePopover(); render();
  }
  // Live per-attempt hesitation-v2 heartbeat tracker: tracks monotonic + wall clock
  // continuity incrementally in O(1) memory (~500ms heartbeat + visibilitychange/pagehide),
  // freezing at first reveal so long continuously visible attempts (>600s) stay valid while
  // any real >1500ms monotonic gap or |Δwall - Δmono| > 1500ms drift immediately invalidates.
  function createHesitationTracker(){
    const HEARTBEAT_GAP_MS=1500,CLOCK_JUMP_MS=1500;
    const monotonicStartMs=win.performance.now(),wallStartMs=now();
    let lastBeatMono=monotonicStartMs,lastBeatWall=wallStartMs,beatCount=0;
    let visibilityHidden=document.visibilityState==='hidden',backgroundSuspended=visibilityHidden;
    let invalidReason=visibilityHidden?'background-suspend':null,wallDriftMs=0;
    let frozen=false,snapshot=null;
    const recordBeat=(hiddenOverride=null)=>{
      if(frozen)return;
      const hidden=hiddenOverride===true||document.visibilityState==='hidden';
      const mono=win.performance.now(),wall=now();
      const dMono=mono-lastBeatMono,dWall=wall-lastBeatWall;
      if(hidden){
        visibilityHidden=true;backgroundSuspended=true;
        if(!invalidReason)invalidReason='background-suspend';
      }else if(!invalidReason){
        if(dMono<0||dWall<0){
          invalidReason='clock-jump';wallDriftMs=Math.round(dWall-dMono);
        }else if(Math.abs(dWall-dMono)>CLOCK_JUMP_MS){
          invalidReason=dWall>CLOCK_JUMP_MS&&dMono<dWall-CLOCK_JUMP_MS?'background-suspend':'clock-jump';
          wallDriftMs=Math.round(dWall-dMono);
        }else if(dMono>HEARTBEAT_GAP_MS||dWall>HEARTBEAT_GAP_MS){
          invalidReason='background-suspend';wallDriftMs=Math.round(dWall-dMono);
        }
      }
      lastBeatMono=mono;lastBeatWall=wall;beatCount+=1;
    };
    const onVisibility=()=>{if(document.visibilityState==='hidden')recordBeat(true);else recordBeat(false);};
    const onPageHide=()=>recordBeat(true);
    document.addEventListener('visibilitychange',onVisibility);
    win.addEventListener('pagehide',onPageHide);
    const intervalId=typeof win.setInterval==='function'?win.setInterval(()=>recordBeat(false),500):null;
    intervalId?.unref?.();
    const stop=()=>{
      if(intervalId!==null&&typeof win.clearInterval==='function')win.clearInterval(intervalId);
      document.removeEventListener('visibilitychange',onVisibility);
      win.removeEventListener('pagehide',onPageHide);
    };
    return Object.freeze({
      markSuspended(){if(!frozen)recordBeat(true);},
      freeze(){
        if(frozen)return snapshot;
        frozen=true;stop();
        const firstRevealMs=win.performance.now(),firstRevealWallMs=now();
        if(document.visibilityState==='hidden'){
          visibilityHidden=true;backgroundSuspended=true;
          if(!invalidReason)invalidReason='background-suspend';
        }
        snapshot={
          monotonicStartMs,wallStartMs,firstRevealMs,firstRevealWallMs,
          monotonicEndMs:firstRevealMs,wallEndMs:firstRevealWallMs,
          visibilityHidden,backgroundSuspended,
          maxHeartbeatGapMs:HEARTBEAT_GAP_MS,
          heartbeatSummary:{beatCount,lastBeatMono,lastBeatWall,invalidReason,wallDriftMs},
        };
        return snapshot;
      },
      dispose(){if(!frozen){frozen=true;stop();}},
    });
  }
  // Keep the same timer facade and elapsed visible recall across a paused screen.
  function studyTimer(){
    let clock=createRecallTimer(document),elapsed=0,paused=false,frozen=false;
    return Object.freeze({
      pause(){if(!paused&&!frozen){elapsed+=clock.freeze();paused=true;}},
      resume(){if(paused&&!frozen){clock=createRecallTimer(document);paused=false;}},
      freeze(){if(!frozen){if(!paused)elapsed+=clock.freeze();frozen=true;}return elapsed;},
      dispose(){clock.dispose();frozen=true;}
    });
  }
  function pauseStudy(next){
    if(updateBoundary?.held)return;
    if(!current||current.committed||boundaryPreparation)return message('保存を確認してから移動してください。失敗した場合は再試行できます。');
    savePendingScroll();
    stopTrialAudio();stopSpeakReader();stopWordSpeech();setStudyMenu(false);closePopover();current.timer.pause();if(!current.revealed)current.hesitation?.markSuspended();
    parkedStudy={current,customRun,activeSession,boundaryQueue,boundaryNotice,sessionShown,module,scroll:main.querySelector('[data-card]')?.scrollTop??0};
    current=null;customRun=null;activeSession=null;screen=next;render();main.focus({preventScroll:true});
  }
  function studyDay(){const at=now(),today=backend.todayAllowance?.()??dayBounds(at,backend.readProjection().settings.learnerTimezone);return {day:today.day,timezone:today.timezone};}
  function parkedDayEnded(){if(!parkedStudy)return false;const today=studyDay(),started=parkedStudy.current.studyDay;return started.day!==today.day||started.timezone!==today.timezone;}
  function retireParkedStudy(next){
    if(updateBoundary?.held)return;
    if(!parkedStudy)return next();
    if(busy||typedBusy||customBusy||pendingIntent)return message('保存を確認してから移動してください。失敗した場合は再試行できます。');
    // A lookup records an observation; leaving its card never schedules it.
    parkedStudy.current.timer.dispose();parkedStudy.current.hesitation?.dispose();parkedStudy=null;pausedStudy=null;
    return next();
  }
  function restoreStudy(){
    if(!parkedStudy)return null;const saved=parkedStudy;parkedStudy=null;
    ({current,customRun,activeSession,boundaryQueue,boundaryNotice,sessionShown,module}=saved);
    current.timer.resume();screen='study';return saved;
  }
  function resumeStudy(){
    if(updateBoundary?.held)return;
    if(busy||typedBusy||customBusy||pendingIntent)return message('保存を確認してから移動してください。失敗した場合は再試行できます。');
    if(parkedDayEnded())return retireParkedStudy(()=>render());
    // A different tab may have revealed this same front or advanced while we were parked.
    const parked=parkedStudy?.current;
    if(parked&&!ownsRequest(parked,undefined,true))return requestInterrupted();
    const slot=parked?.attempt?.mode==='scored'&&!parkedStudy.customRun?pendingSlot(true):undefined;
    if(slot===false)return pendingReadFailed();
    if(slot!==undefined&&webSlotMoved(slot)){
      const saved=pendingScoredAttempt(slot);
      return retireParkedStudy(()=>{
        screen='today';
        if(saved?.attempt.id===parked.attempt.id&&saved.taskKey===parked.entry.taskKey)return beginToday();
        render();
      });
    }
    if(parked?.sameQuestion&&!parked.sameQuestion()){
      const slot=pendingSlot(),held=questionHold(slot);
      if(held)explainQuestion(slot,held);
      return;
    }
    const saved=restoreStudy();if(!saved)return;render();const card=main.querySelector('[data-card]');if(card)card.scrollTop=saved.scroll;focusStudyCard();
  }
  function endStudy(){navigate('today');}
  function availableUndo(){
    expireLastReview();const p=backend.readProjection(),task=lastReview&&p.tasks[lastReview.entry.taskKey];
    return !!(task&&p.effects[task.head]?.root===lastReview.eventId);
  }
  function menuItems(){return [...main.querySelectorAll('#study-help [role^=menuitem]')].filter(node=>!node.disabled&&node.getClientRects().length);}
  // Time in an app menu or modal is outside the visible recall interval.
  // Each control can hand off to another, e.g. the menu opens a report.
  function syncStudyRecallTimer(){
    if(disposed||screen!=='study'||!current||current.revealed)return;
    if(current.sessionInfoOpen||root.querySelector('dialog[open]'))current.timer.pause();
    else current.timer.resume();
  }
  function setStudyMenu(open){
    if(!current)return;current.sessionInfoOpen=open;syncStudyRecallTimer();
    const section=main.querySelector('[data-focus]'),toggle=main.querySelector('[data-session-info]');
    if(section)section.dataset.focus=open?'session-info':'simple';toggle?.setAttribute('aria-expanded',String(open));
    if(open){closePopover();menuItems()[0]?.focus({preventScroll:true});}
    else{current.menuHelpOpen=false;const help=main.querySelector('[data-menu-help]');if(help)help.open=false;focusStudyCard();}
  }
  function menuKey(event){
    if(event.repeat||event.isComposing||event.keyCode===229){event.preventDefault();return;}
    if(event.metaKey||event.ctrlKey||event.altKey)return;
    const items=menuItems(),at=items.indexOf(document.activeElement);
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
      event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?items.length-1:(at+(event.key==='ArrowDown'?1:-1)+items.length)%items.length;items[next]?.focus({preventScroll:true});return;
    }
    if(event.key==='Escape'){event.preventDefault();setStudyMenu(false);return;}
    if(/^[1-4]$/.test(event.key)&&current.revealed){event.preventDefault();if(!busy&&!pendingIntent){setStudyMenu(false);grade(Number(event.key),'key');}return;}
    if(event.key.toLowerCase()==='u'){event.preventDefault();if(!busy&&!pendingIntent&&availableUndo()){setStudyMenu(false);undoLast();}return;}
    // Native button/summary Enter and Space activation only; a focused card
    // behind an open menu must never reveal or grade on an async focus change.
    if(!event.target.closest?.('#study-help')&&['Enter',' '].includes(event.key)){event.preventDefault();menuItems()[0]?.focus({preventScroll:true});}
  }
  let panelObserver=null;
  function render() {
    if (disposed) return;
    stopSpeakSelection();stopSpeakBlocks();
    // N8: the read serves both faces; it ends with its screen, its card or its face (cardReader).
    if(screen!=='study'||!current||speakReader&&speakReader!==cardReader(current))stopSpeakReader();
    expireLastReview();
    catalog=backend.catalogEntries?.()??shippedCatalog;
    factoryStatuses.leave();refreshFactoryRows=()=>{};
    if (nav) for (const b of nav.querySelectorAll('button')) b.setAttribute('aria-current',b.dataset.nav === screen ? 'page' : 'false');
    const focusedField=document.activeElement;
    const menuFocus=focusedField?.closest?.('#study-help')?[...main.querySelectorAll('#study-help [role^=menuitem]')].indexOf(focusedField):null;
    const paceFieldId=focusedField?.id.startsWith('study-pace-')?focusedField.id:null;
    const selection=paceFieldId&&focusedField.selectionStart!=null?[focusedField.selectionStart,focusedField.selectionEnd,focusedField.selectionDirection]:null;
    const previousCard=main.querySelector('[data-card]'),previousView=previousCard&&cardViews.get(previousCard),previousScroll=previousCard?.scrollTop??0;
    stopProvisionalListener();
    const openPanels=screen==='today'?['[data-custom-session]','[data-weighted-days]','[data-manual-card]'].filter(selector=>main.querySelector(selector)?.open):[];
    main.replaceChildren(screen === 'finish' ? finishScreen() : screen === 'study' ? studyScreen() : screen === 'words' ? wordsScreen() : screen === 'record' ? recordScreen() : screen === 'settings' ? settingsScreen() : todayScreen());
    placeEar();
    if(parkedStudy&&!['study','today'].includes(screen))main.prepend(h('div',{class:'sheet-actions','data-paused-session':''},button('学習に戻る',resumeStudy,{'data-resume-study':'',class:'primary'})));
    for(const selector of openPanels)main.querySelector(selector)?.setAttribute('open','');
    if(paceFieldId){
      const field=document.getElementById(paceFieldId);
      field?.focus({preventScroll:true});
      if(selection)field?.setSelectionRange(...selection);
    }
    root.querySelector('[data-retry-panel]')?.remove();
    if(pendingIntent&&!busy&&(screen!=='study'||root.querySelector('dialog[open]'))){const retry=h('div',{'data-retry-panel':'',class:'retry-panel',role:operationRole()},h('p',{},operationCopy()),button(operationRetryLabel(),retryOperation,{class:'primary','data-retry':''}));const modal=root.querySelector('dialog[open]');if(modal)modal.append(retry);else main.after(retry);}
    root.querySelector('[data-factory-retry-panel]')?.remove();
    if(factoryRetry)main.after(h('div',{'data-factory-retry-panel':'',class:'retry-panel'},button('カード作成の依頼を再試行',()=>submitFactory(factoryRetry),{class:'quiet','data-factory-retry':''})));
    platform.onScreenChange?.({screen,settingsHost:main.querySelector('[data-host-settings]')});
    if(pendingOperation)lockOperationControls(pendingOperation);
    live.textContent = notice;localize();paintBackupStatus();rubyLayout.fit();
    panelObserver?.disconnect();panelObserver=null;const panel=main.querySelector('[data-decision-panel]'),readingCard=main.querySelector('[data-card]');if(panel&&readingCard){const fit=()=>readingCard.style.setProperty('--decision-height',panel.getBoundingClientRect().height+'px');fit();if(win.ResizeObserver){panelObserver=new win.ResizeObserver(fit);panelObserver.observe(panel);}}
    if(previousView?.current===current&&current){
      const card=main.querySelector('[data-card]');
      // A vocabulary reveal fills the reserved furigana above the same
      // sentence. Preserve its line on the very first paint. Other card
      // types can replace the prompt with a different answer entirely.
      const reveal=card&&previousScroll>0&&!previousView.revealed&&current.revealed&&
        previousCard.querySelector('[data-passage="passage"]')&&
        card.querySelector('[data-vocabulary-back]')?.querySelector('[data-passage="passage"]');
      if(card&&(previousView.revealed===current.revealed||reveal))card.scrollTop=previousScroll;
    }
    pop?.position?.update();
    if(screen==='study'&&!pop&&!document.querySelector('dialog[open]')){if(current?.sessionInfoOpen)(menuItems()[menuFocus]??menuItems()[0])?.focus({preventScroll:true});else focusStudyCard();}
    if(screen==='study'&&current?.revealed)current.revealSource='settled';
    if(screen==='study'&&current&&!current.revealed)current.entrySource='settled';
    updateStatus({presentation:true});
    budgetWatcher?.schedule();
    if(parkedStudy&&!busy&&!pendingIntent&&parkedDayEnded()){const saved=parkedStudy;queueMicrotask(()=>{if(!disposed&&parkedStudy===saved&&parkedDayEnded())retireParkedStudy(()=>render());});}
    updateBoundary?.sync();
    if(sharedAudioDeclared)syncSharedAudioCurrent();
    if(cardSpeakBridge||sharedAudioDeclared&&!current?.revealed)syncSpeakReader();
    paintCardAudio();
    syncScreenSpeakBlocks();
    paintAudioPreload();
  }
  function todayScreen() {
    const p=backend.readProjection(),view=sittingPlan(dayView()),today=view.today;
    const queue=ordinaryStudy===backend?backend.queue({module}):ordinaryStudy.queue({module},pendingScoredAttempt()?.taskKey);
    if(todayTotalDraft.day!==today.day||todayTotalDraft.timezone!==today.timezone)todayTotalDraft={day:today.day,timezone:today.timezone};
    if(pausedStudy&&(pausedStudy.day!==today.day||pausedStudy.module!==module))pausedStudy=null;
    const section=h('section',{class:'today','data-today-state':view.firstDay?'first-day':view.finished?'finished':view.backlog?'backlog':'ready'},
      h('div',{class:'section-heading screen-head'},h('h1',{},view.finished&&!view.firstDay?'今日の学習は終わりました':'今日の学習'),h('p',{},displayDate(now(),{month:'long',day:'numeric',weekday:'long',timeZone:today.timezone}))));
    const hero=h('div',{class:'sheet today-plan','data-today-plan':''});
    const dueText=view.backlog?`復習${view.due}枚（うち期日超過${view.overdue}枚）`:`復習${view.due}枚`;
    const dueEnglish=view.backlog?`${view.due} due (${view.overdue} overdue)`:`${view.due} due`;
    if(!view.finished||view.firstDay)hero.append(copy('p',view.firstDay&&!view.due?`新規カード${view.newToday}枚`:`${dueText}・新規${view.newToday}枚`,view.firstDay&&!view.due?`${view.newToday} new ${view.newToday===1?'card':'cards'}`:`${dueEnglish} · ${view.newToday} new`,{class:'today-counts','data-today-counts':''}));
    if(view.estimateMinutes>0&&!view.firstDay)hero.append(copy('p',`約${view.estimateMinutes}分`,`About ${view.estimateMinutes} min`,{class:'secondary','data-study-estimate':''}));
    const raised=(p.settings.newTodayOverrides?.[today.timezone+'|'+today.day]??0)>0;
    hero.append(copy('p',raised?`今日の新規カード上限：${today.limit}枚（すべてのデッキ・iPhoneとMacで共通）`:`新規カード：1日${today.limit}枚（すべてのデッキ・iPhoneとMacで共通）`,raised?`Today's new-card limit: ${today.limit}, shared by all decks on iPhone and Mac`:`New cards: ${today.limit} a day, shared by all decks on iPhone and Mac`,{class:'secondary','data-shared-limit':''}));
    if(view.firstDay)hero.append(h('p',{class:'secondary','data-first-day-help':''},today.limit===20?'学習したカードは翌日以降、復習として戻ってきます。1日20枚のペースを続けると、数か月後には1日およそ200枚の復習になります。':'学習したカードは翌日以降、復習として戻ってきます。'),button('1日の新規カード上限を変更',()=>{navigate('settings');main.querySelector('#study-pace-newPerDayTotal')?.focus();},{class:'text-link'}));
    if(module!=='all'){const name=MODULES.find(([id])=>id===module)[1];hero.append(copy('p',`学習範囲：${name}`,`Studying: ${translateInterfaceText(name)}`,{class:'secondary','data-study-scope':''}));}
    if(view.backlog)hero.append(h('p',{class:'secondary'},'復習が多い日は、まず復習だけを進めることをおすすめします。'));
    const scopedDue=queue.filter(entry=>p.introductions[entry.taskKey]).length,scopedBacklog=view.backlog&&scopedDue>0;
    const scopedNew=view.availability.eligibleNewIds.some(key=>module==='all'||p.tasks[key]?.module===module),canStart=queue.length>0||view.availability.requestableNew>0&&scopedNew;
    const actions=h('div',{class:'today-actions'});
    if(!view.finished&&canStart||parkedStudy){
      const pendingRevealed=!!validParkedScoredAttempt();
      const label=parkedStudy||pausedStudy||pendingRevealed?'続きから学習する':'学習を始める';
      const prepared=!parkedStudy&&queue[0]?frontFor(queue[0]):null;
      const action=event=>beginToday(scopedBacklog&&!parkedStudy&&!pendingRevealed?50:null,false,event?.detail===0?'key':'pointer'),attributes={class:'primary',disabled:customBusy||busy||prepared&&!prepared.ready,'data-start':''};
      actions.append(scopedBacklog&&!parkedStudy&&!pausedStudy&&!pendingRevealed&&!customBusy?copyButton(`${Math.min(50,scopedDue)}枚学習する`,`Study ${Math.min(50,scopedDue)}`,action,attributes):button(customBusy?'学習を準備しています…':label,action,attributes));
      if(scopedBacklog)actions.append(copyButton(`すべて学習する（${view.due+view.newToday}枚）`,`Study all (${view.due+view.newToday})`,()=>{pausedStudy=null;beginToday(null,false,lastInputSource,true);},{class:'quiet','data-study-all':''}),h('div',{class:'review-only-offer','data-review-only-offer':''},button('復習だけ学習する',()=>beginToday(null,true),{class:'quiet','data-reviews-only':''}),h('p',{class:'secondary'},'スケジュール：通常の復習／今日の新規上限：変わりません')));
      if(parkedStudy||pausedStudy){const remaining=parkedStudy?.current.remaining??pausedStudy?.run?.taskKeys.length??(queue.filter(entry=>p.introductions[entry.taskKey]).length+Math.min(queue.filter(entry=>!p.introductions[entry.taskKey]).length,view.newToday));hero.append(copy('p',`前回の続き：残り${remaining}枚`,`${remaining} left from the last session`,{class:'secondary','data-study-continue':''}));}
    }else if(!view.finished&&!(scopedNew&&view.availability.syncRequiredNew)){hero.append(h('p',{class:'secondary'},'このデッキで今学習できるカードはありません。'),button('すべてのデッキを見る',()=>{ordinaryStudy=backend;module='all';pausedStudy=null;render();},{class:'quiet','data-show-all-decks':''}));}
    if(lastReview)actions.append(button('元に戻す',undoLast,{class:'quiet','data-undo':''}));
    if(actions.childNodes.length){const help=hero.querySelector('[data-first-day-help]');if(help)hero.insertBefore(actions,help);else hero.append(actions);}
    if(!view.finished&&queue.length>0){const preloadRow=audioPreloadControl(queue.length);if(preloadRow)hero.append(preloadRow);}
    if(view.finished&&!view.firstDay){const total=view.totals;hero.append(copy('p',`今日：復習${total.reviewed}枚・新規${total.new}枚${formatStudyMinutes(total,'ja')?`・${formatStudyMinutes(total,'ja')}`:''}`,`Today: ${total.reviewed} reviewed · ${total.new} new${formatStudyMinutes(total,'en')?` · ${formatStudyMinutes(total,'en')}`:''}`,{'data-day-totals':'',class:'today-totals'}));}
    const introductions=activityTracker.newByDevice(p,today.day);if(introductions.length)hero.append(copy('p',introductions.map(row=>`${row.local?'この端末':row.label??'別の端末'}：新規${row.count}枚`).join('・'),introductions.map(row=>`${row.local?'This device':row.label??'Another device'}: ${row.count} new`).join(' · '),{class:'secondary','data-new-by-device':''}));
    appendDayConditions(hero,view);
    section.append(hero);
    if(view.finished&&!view.firstDay){appendTomorrow(section,view);if(backend.customSession)appendStudyOffers(section,view,view.offers);}
    if(view.continuity)section.append(copy('p',`直近30日のうち${view.continuity.days}日学習`,`Studied ${view.continuity.days} of the last 30 days`,{class:'secondary continuity','data-study-continuity':''}));
    if(backend.customSession)section.append(customSessionPanel(document,{options:customOptions,manualDraft,weekdayDraft,today,todayTotalDraft,settings:plannedSettings(p),busy:customBusy||busy||!!pendingIntent,
      onStart:beginCustomSession,onMoreNew:()=>openNewCardsSheet(),
      onTodayTotal:total=>{
        if(!Number.isInteger(total)||total<0||total>200)return message('今日の上限から200までの整数を入力してください。');
        const draft=todayTotalDraft;
        customAction(async()=>{
          const result=await backend.setNewTodayTotal(total,today);
          if(allowanceReady(result))delete draft.value;
          return result;
        },'今日の新規カードの合計を保存しました。');
      },
      onWeekdays:saveWeekdays,
      onManual:values=>runInput('manual',values,original=>backend.createManualCard(original),(result)=>{Object.assign(manualSaved,values);if(result.reused||result.existing)message('この言葉のカードは既にあります。既存のカードをそのまま使います。');else{for(const key of Object.keys(manualDraft))manualDraft[key]='';Object.assign(manualSaved,{word:'',reading:'',meaning:'',example:'',note:''});message('手入力のカードを保存しました。');}render();},{existing:true}),
      onFactory:values=>{typedDraft=values.word;typedSentence=values.example;navigate('words');}}));
    const shelf=h('section',{class:'sheet library-sheet'},h('div',{class:'sheet-head'},h('h2',{},'本棚'),h('p',{class:'sheet-desc'},'学ぶ範囲を選びます。範囲を変えても、1日の新規カード上限は増えません。')));section.append(shelf);
    const library = h('div',{class:'library',role:'group','aria-label':'学習範囲'});
    for (const [id,name,description] of MODULES) {
      const entries = id === 'all' ? catalog : catalog.filter(e => e.module === id);
      const count = entries.filter(contentReady).length;
      library.append(button('',() => {if(!parkedStudy&&!pausedStudy&&module!==id)ordinaryStudy=backend;module=id;render();},{class:`module ${module===id?'selected':''}`,'aria-pressed':module===id,'data-module':id}));
      library.lastChild.append(h('span',{class:'module-name'},name),h('span',{class:'module-description'},description),h('span',{class:'module-count'},`${count}枚`,h('small',{},corpus?.release3FullCorpus?'収録されている内容':'確認済みのQA内容')));
    }
    shelf.append(library,h('p',{class:'content-note'},corpus?.release3FullCorpus?`語彙${corpus.vocabularyCount.toLocaleString('ja-JP')}件（わたしの言葉${corpus.personalVocabularyCount}件を含む）・文法${corpus.grammarTasks}カード。${corpus.generatedVocabularyCount?`引き継いだ${corpus.basePersonalVocabularyCount}件に、新しい言葉${corpus.generatedVocabularyCount}件を追加しています。`:''}全文英訳は配布内容を表示しています。`:`このプレビューは ${catalog.filter(contentReady).length} 件の確認済みカードを表示します。全8,508カードの導入・コンテンツ検証は別途確認が必要です。`));
    return section;
  }
  function appendDayConditions(parent,view,finish=false){
    const add=(ja,en)=>parent.append(copy('p',ja,en,{class:'secondary day-condition','data-day-condition':''}));
    if(view.conditions.laterToday){const date=new Date(view.laterToday.nextAt),options={timeStyle:'short',timeZone:view.today.timezone},jpTime=date.toLocaleTimeString('ja-JP',options),enTime=date.toLocaleTimeString('en-US',options);add(`今日中にあと${view.laterToday.count}枚が再出題されます（次は${jpTime}）。`,`${view.laterToday.count} ${view.laterToday.count===1?'card comes':'cards come'} back later today (next at ${enTime}).`);}
    if(view.conditions.limitReached&&finish)add(`今日の新規カード上限（${view.today.limit}枚）に達しました。`,`You've reached today's limit of ${view.today.limit} new cards.`);
    else if(view.conditions.limitReached)add(`今日の新規カード上限（${view.today.limit}枚）に達しました。上限はすべてのデッキ・iPhoneとMacで共通です。`,`Today's new-card limit (${view.today.limit}) is reached. It is shared by all decks on iPhone and Mac.`);
    if(view.conditions.noNewLeft)parent.append(h('p',{class:'secondary day-condition','data-day-condition':''},'未学習の新規カードはもうありません。'));
    if(view.conditions.offline){if(view.availability.readyNew)add(`オフラインで学習できる新規カードはあと${view.availability.readyNew}枚です。`,`Offline: ${view.availability.readyNew} new ${view.availability.readyNew===1?'card is':'cards are'} available until you reconnect.`);else parent.append(h('p',{class:'secondary day-condition','data-day-condition':''},'オフラインで学習できる新規カードはありません。復習は続けられます。'));}
    if(view.conditions.reservedElsewhere)add(`新規カード${view.availability.reservedElsewhere}枚分は別の端末で利用できます。`,`${view.availability.reservedElsewhere} new-card ${view.availability.reservedElsewhere===1?'place is':'places are'} available on another device.`);
    if(view.conditions.buriedNew)parent.append(h('p',{class:'secondary day-condition','data-day-condition':''},'関連するカードは明日以降に学習できます。'));
    if(view.availability.reason==='sync-required'||view.conditions.permitAuthorityUnavailable) {
      const attrs={class:'secondary day-condition','data-day-condition':''};
      if(view.availability.reason==='sync-required'||['paired-prod','paired-dev'].includes(platform.storageKind))
        parent.append(copy('p','新規カードを受け取るには、設定で「同期」をタップしてください。','Tap Sync in Settings to get more new cards.',attrs));
      else parent.append(h('p',attrs,'新規カードを受け取る接続が設定されていません。設定を確認してください。'));
    }
  }
  function ensureCardDictionary(entry,{rerender=true}={}){
    if(!entry||typeof dictionary?.ensureCardPassages!=='function')return null;
    if(typeof dictionary.hasCardPassages==='function'&&dictionary.hasCardPassages(entry))return null;
    return Promise.resolve(dictionary.ensureCardPassages(entry)).then(()=>{
      frontCache.delete(frontKey(entry));
      if(rerender&&!disposed&&screen==='study'&&current?.entry===entry&&!pop){
        const keepCardFocus=document.activeElement===main.querySelector('[data-card]')||document.activeElement===document.body;
        render();
        if(keepCardFocus)focusStudyCard();
      }
    }).catch(()=>{});
  }
  function frontKey(entry){
    const at=entry.contractId==='vocabulary.read.v1'&&!entry.manual?vocabularyOccurrence(entry).span:null;
    return [entry.taskKey,entry.contentRevision||'',entry.ja,at?.start??'',at?.end??''].join('|');
  }
  function frontFor(entry){
    const key=frontKey(entry);
    let record=frontCache.get(key);
    if(!record){const node=entry.contractId.startsWith('grammar.')&&grammar&&entry.grammarRecord?grammar.renderGrammarFront(document,entry.grammarRecord,entry.grammarTask):renderVocabularyPassage(document,entry,entry.ja,{front:true,dictionary});record={node,ready:!document.fonts,promise:null};frontCache.set(key,record);if(frontCache.size>2)frontCache.delete(frontCache.keys().next().value);
      if(document.fonts){const text=node.textContent;record.promise=Promise.all([document.fonts.load('24px "Noto Serif JP"',text),document.fonts.load('15px "Noto Sans JP"',text)]).catch(()=>{}).then(()=>{record.ready=true;if(!disposed&&screen==='today')render();});}}
    return record;
  }
  function readyCount(entries){const p=backend.readProjection(),at=now(),today=backend.todayAllowance?.()??dayBounds(at,p.settings.learnerTimezone),permits=Object.values(p.permits),held=permits.filter(permit=>!permit.usedBy&&permit.install===backend.installation&&permit.startsAt<=at&&permit.endsAt>at).length,spent=permits.filter(permit=>permit.usedBy&&permit.startsAt<today.endsAt&&permit.endsAt>today.startsAt).length;let reviews=0,fresh=0;for(const entry of entries){if(p.introductions[entry.taskKey])reviews++;else fresh++;}return reviews+Math.min(fresh,held,Math.max(0,(today.limit??Infinity)-spent));}
  function showToast(ja,en,ms=2000,attrs={}){win.clearTimeout(toastTimer);root.querySelector('[data-study-toast]')?.remove();const toast=copy('p',ja,en,{class:'study-toast',role:'status','data-study-toast':'',...attrs});root.append(toast);toastTimer=win.setTimeout(()=>toast.remove(),ms);}
  async function beginToday(size=null,reviewsOnly=false,source=lastInputSource,newSession=false){
    if(updateBoundary?.held)return;
    if(customBusy||busy||pendingIntent)return;
    const ticket=++pendingStart,fromScreen=screen,fromModule=module;
    const endFlight=beginFlight('begin');
    try{
      if(parkedStudy){
        if(size===null&&!reviewsOnly&&!newSession&&parkedStudy.current?.attempt?.mode==='practice'){
          if(validParkedScoredAttempt()||pendingScoredDetour())retireParkedStudy(()=>{});
          else return resumeStudy();
        }else{if(size!==null||reviewsOnly||newSession)return retireParkedStudy(()=>beginToday(size,reviewsOnly,source,newSession));return resumeStudy();}
      }
      if(pausedStudy&&!reviewsOnly){const paused=pausedStudy;pausedStudy=null;if(paused.run)return paused.run.newOnly?beginNewSession(paused.run.taskKeys):beginCustomSession(paused.run.options,paused.run.taskKeys);const entry=backend.queue({module}).find(entry=>entry.taskKey===paused.taskKey);if(entry)return start(entry,false,false,null,{source});}
      const fromSlot=pendingSlot(true);
      if(fromSlot===false)return pendingReadFailed();
      let view=sittingPlan(dayView());
      if(!reviewsOnly&&!backend.queue({module}).length&&view.availability.requestableNew>0){
        if(!online()||!canRequestNewCards())return render();
        customBusy=true;render();
        try{const result=await platform.requestNewCards();if(result?.error||result?.kind==='failed'||result?.kind==='observation-only')throw Error('reserve-unavailable');await backend.refresh();}
        catch{if(!disposed)message('新規カードを受け取れませんでした。通信と設定を確認して、もう一度お試しください。');return;}
        finally{customBusy=false;if(!disposed)render();}
        if(disposed)return;view=dayView();
      }
      const backlog=view.backlog;let queue=backend.queue({module,backlog});
      if(size!==null||reviewsOnly){const keys=queue.filter(entry=>backend.readProjection().introductions[entry.taskKey]).map(entry=>entry.taskKey).slice(0,size??Infinity);return beginCustomSession({mode:'due',untilDone:true,filters:{module}},keys,source);}
      const pending=pendingScoredAttempt(fromSlot);
      const pendingAt=pending?now():null;
      if(ordinaryStudy!==backend)queue=ordinaryStudy.select(queue,pending?.taskKey);
      let entry=queue.find(entry=>entry.taskKey===pausedStudy?.taskKey);
      if(!entry&&pending){
        entry=queue.find(entry=>entry.taskKey===pending.taskKey);
        // An untouched front from auto-advance yields to the selected module's queue head.
        if(!entry&&(pending.revealed||pending.learnAhead||!queue.length))entry=pendingScoredEntry(pending);
      }
      entry??=queue[0];
      if(!entry){if(dayView().finished){render();return;}return message('この条件で学習できるカードはありません。');}
      const selectedPending=Boolean(pending&&entry.taskKey===pending.taskKey);
      pausedStudy=null;
      await frontFor(entry).promise;
      if(disposed||ticket!==pendingStart||screen!==fromScreen||module!==fromModule||updateBoundary?.held||busy||customBusy||pendingIntent)return;
      // Continue must still own exactly the slot it selected. Keep the tap-time
      // admission date at the five-minute learner-midnight boundary.
      let ready=null;
      if(ordinaryStudy!==backend){
        ready=ordinaryStudy.queue({module:'all',backlog},selectedPending?entry.taskKey:undefined);
        if(!selectedPending&&!ready.some(item=>item.taskKey===entry.taskKey&&item.module===entry.module))return render();
      }
      start(entry,false,selectedPending?pending.learnAhead:false,null,{source,backlog,pendingAt:selectedPending?pendingAt:null,expectedSlot:fromSlot,
        ...(ready?{remaining:readyCount(ready),readyTaskKeys:Object.freeze(ready.map(item=>item.taskKey))}:{})});
    }finally{endFlight();}
  }
  async function customAction(action,success){
    if(updateBoundary?.held||customBusy||busy||pendingIntent)return;customBusy=true;render();
    try{const result=await action();if(disposed)return;
      if(result?.preparation&&!allowanceReady(result)){message(allowanceReason(result.preparation.reason||result.reason||'setting-processing-required',{current:result.preparation.current??backend.todayAllowance()})[0]);return;}if(result?.kind!=='durable'&&!allowanceReady(result))throw Error(result?.reason||'custom-action-failed');message(success);}
    catch(error){
      if(!disposed)message(allowanceReason(error.message,{current:backend.todayAllowance()})[0]);
    }
    finally{customBusy=false;if(!disposed)render();}
  }
  function saveWeekdays(values){
    if(updateBoundary?.held)return;
    if(values.length!==7||values.some(n=>!Number.isInteger(n)||n<0||n>200))return message('曜日の新規カード上限は0〜200の整数を入力してください。');
    if(customBusy||busy||pendingIntent)return;
    const body=JSON.stringify(values);
    if(weekdayPending&&weekdayPending.body!==body)return message('前の曜日設定を先に再試行してください。');
    const record=weekdayPending??(weekdayPending={body,intent:backend.command('settings',{key:'studyPolicy',value:{version:2,newByWeekday:values}})});
    weekdayDraft={...values};
    run(record.intent,()=>{weekdayPending=null;weekdayDraft={};message('翌日の学習日から変更します。');render();},false,{onRefused:()=>{weekdayPending=null;}});
  }
  function beginNewSession(taskKeys,source=lastInputSource){
    if(parkedStudy)return retireParkedStudy(()=>beginNewSession([...taskKeys],source));
    const wanted=new Set(taskKeys),p=backend.readProjection(),entries=backend.queue().filter(entry=>wanted.has(entry.taskKey)&&!p.introductions[entry.taskKey]);
    if(!entries.length)return message('今学習できる新規カードはありません。');
    customRun={options:null,newOnly:true,remaining:entries,completed:0,total:entries.length,source};advanceCustomSession();
  }
  function acknowledgeDay(today){
    const key=`nihongo.finish-ack.v1:${backend.learner}:${today.timezone}:${today.day}`;
    if(acknowledgedDays.has(key))return false;acknowledgedDays.add(key);
    try{const stored=preferences.getItem(key);if(stored!==null)return false;const result=preferences.setItem(key,'1');if(result&&typeof result.then==='function'){trackPreferencePromise(result);return false;}return true;}catch{return false;}
  }
  function completeSitting(){
    stopTrialAudio();const p=backend.readProjection(),at=now(),session=activeSession,view=dayView({restEvidence:true}),practice=!!session?.practice;
    const summary=studyReviewSummary(p,{at,eventIds:session?.eventIds??[],startedAt:session?.startedAt,installation:backend.installation});
    const offers=view.offers;
    finishState={at,summary,view,offers,projection:p,online:online(),practice,practised:practice?customRun?.completed??0:0,ack:!practice&&summary.reviewed>0&&view.finished&&acknowledgeDay(view.today),until:win.performance.now()+400,showAll:false,source:current?.gradeSource||session?.source||lastInputSource};
    current?.timer.dispose();current?.hesitation?.dispose();current=null;customRun=null;pausedStudy=null;screen='finish';message('');closePopover();render();main.querySelector('[data-finish]')?.focus({preventScroll:true});
    win.clearTimeout(finishGuardTimer);finishGuardTimer=win.setTimeout(()=>{if(screen==='finish'&&finishState)for(const control of main.querySelectorAll('[data-finish-action]'))control.disabled=false;},400);
  }
  const finishBlocked=()=>screen==='finish'&&finishState&&win.performance.now()<finishState.until;
  function finishAction(action){return event=>{if(updateBoundary?.held||finishBlocked()||busy||customBusy||pendingIntent){event?.preventDefault();return;}action(event);};}
  function finishDone(){if(updateBoundary?.held||finishBlocked())return;navigate('today');main.focus({preventScroll:true});}
  function openCustomSession(){if(updateBoundary?.held||finishBlocked())return;navigate('today');const panel=main.querySelector('[data-custom-session]');if(panel){panel.open=true;panel.scrollIntoView({block:'start'});panel.querySelector('summary')?.focus();}}
  function appendTomorrow(parent,view){
    const section=h('section',{class:'sheet today-forecast','data-today-forecast':''},h('h2',{},'明日'));
    section.append(copy('p',`復習${view.tomorrow.reviews}枚＋新規最大${view.tomorrow.new}枚${view.tomorrow.estimateMinutes>0?`・約${view.tomorrow.estimateMinutes}分`:''}`,`${view.tomorrow.reviews} ${view.tomorrow.reviews===1?'review':'reviews'} + up to ${view.tomorrow.new} new${view.tomorrow.estimateMinutes>0?` · about ${view.tomorrow.estimateMinutes} min`:''}`,{class:'tomorrow-counts'}));
    if(view.tomorrow.carriedReviews>0)section.append(copy('p',`明日の予定${view.tomorrow.scheduledReviews}枚・それ以前の未完了${view.tomorrow.carriedReviews}枚を含みます`,`${view.tomorrow.scheduledReviews} scheduled for tomorrow · ${view.tomorrow.carriedReviews} unfinished earlier reviews included`,{class:'secondary','data-forecast-carried':''}));
    const maximum=Math.max(1,...view.strip.map(day=>day.count)),strip=h('ol',{class:'forecast-strip','data-forecast-strip':''});
    for(const day of view.strip){const date=new Date(day.startsAt),ja=date.toLocaleDateString('ja-JP',{month:'numeric',day:'numeric',timeZone:view.today.timezone}),en=date.toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:view.today.timezone}),bar=h('span',{class:'forecast-bar','aria-hidden':'true'});bar.style.setProperty('--forecast-height',`${day.count/maximum*48}px`);strip.append(h('li',{},copy('span',ja,en),bar,copy('span',`${day.count}枚`,`${day.count} ${day.count===1?'card':'cards'}`)));}
    section.append(strip,h('p',{class:'secondary'},'今後7日間の日付ごとの復習予定（新規カード・前日からの未完了分は含みません）'));parent.append(section);
  }
  function appendStudyOffers(parent,view,offers,{finish=false}={}){
    if(finish)view=sittingPlan(view);
    const section=h('section',{class:'sheet today-more','data-study-more':''},h('h2',{},'さらに学習する'));
    const offer=(key,ja,en,action,effect,value)=>section.append(h('div',{class:'study-offer'},copyButton(ja,en,finish?finishAction(action):action,{class:'quiet',[key]:'',...(finish?{'data-finish-action':'',disabled:finishBlocked()}:{})}),h('p',{class:'secondary'},effect),value?h('p',{class:'secondary study-offer-value'},value):null));
    if(finish&&view.due>0){section.append(copy('p',`残りの復習${view.due}枚${view.estimateMinutes>0?`・約${view.estimateMinutes}分`:''}`,`${view.due} still due${view.estimateMinutes>0?` · about ${view.estimateMinutes} min`:''}`,{'data-finish-remaining':''}));offer('data-study-more-chunk',`さらに${Math.min(50,view.due)}枚学習する`,`Study ${Math.min(50,view.due)} more`,()=>{module='all';beginToday(50);},'スケジュール：通常の復習／今日の新規上限：変わりません',null);}
    else if(finish&&view.newToday>0)offer('data-continue-new',`新規カード${view.newToday}枚を学習する`,`Study ${view.newToday} available new cards`,()=>{module='all';beginToday();},'スケジュール：新規カードを追加／今日の新規上限：変わりません',null);
    else{
      if(offers.practice.taskKeys.length)offer('data-practice-today',`今日忘れたカードを練習（${offers.practice.taskKeys.length}枚）`,`Practise today's misses (${offers.practice.taskKeys.length})`,()=>beginCustomSession(offers.practice.options,offers.practice.taskKeys),'スケジュール：変わりません／今日の新規上限：変わりません','忘れた直後にもう一度思い出すと、定着を助けます。');
      if(view.availability.eligibleNewIds.length>=5&&view.today.limit<=195&&(canSaveNewAllowanceOffline||canRequestNewCards()&&online()))offer('data-add-new','新規カードを追加…','Learn more new cards…',()=>openNewCardsSheet(),'スケジュール：新規カードが加わります／今日の新規上限：両方の端末で引き上げ','今日の新規を増やすと、今後数週間の復習も増えます。');
      if(offers.ahead.taskKeys.length)offer('data-review-tomorrow',`明日の復習を先取り（${offers.ahead.taskKeys.length}枚）`,`Review tomorrow's cards early (${offers.ahead.taskKeys.length})`,()=>beginCustomSession(offers.ahead.options,offers.ahead.taskKeys),'スケジュール：早めの復習として更新（効果はやや小さめ）／今日の新規上限：変わりません','間隔が10日以上で、明日の予定のうち24時間以内のカードを出題します。');
    }
    section.append(button('カスタム学習…',finish?finishAction(openCustomSession):openCustomSession,{class:'quiet','data-finish-custom':'',...(finish?{'data-finish-action':'',disabled:finishBlocked()}:{})}));parent.append(section);
  }
  // Refresh only the current availability text. Never reconstruct a completed sitting on reconnect.
  function refreshFinishConditions(node,view){
    const original=finishState.view.today;
    node.replaceChildren();
    if(view.today.day===original.day&&view.today.timezone===original.timezone)appendDayConditions(node,view,true);
    node.hidden=node.childNodes.length===0;
  }
  function finishScreen(){
    const state=finishState;
    const {summary,view}=state,section=h('section',{class:'finish-screen','data-finish':'',tabindex:'-1','aria-labelledby':'finish-title','data-finish-source':state.source});
    section.append(h('p',{class:'secondary finish-date'},copy('span',formatStudyDate(state.at,view.today.timezone,'ja'),formatStudyDate(state.at,view.today.timezone,'en'))),h('h1',{id:'finish-title'},state.practice?'追加練習を終えました':view.finished?'今日の学習は終わりました':'今回の学習は終わりました'));
    if(state.ack)section.append(h('p',{class:'finish-ack','data-finish-ack':''},'お疲れさまでした。'));
    const stats=h('section',{class:'finish-summary','data-session-summary':''},h('h2',{},'今回の学習'));
    if(state.practice)stats.append(copy('p',`${state.practised}枚を追加練習しました。復習予定は変わりません。`,`Practised ${state.practised} cards. The review schedule is unchanged.`));
    else{stats.append(copy('p',`復習${summary.reviewed}枚・[もう一度]${summary.again}枚・新規${summary.new}枚${formatStudyMinutes(summary,'ja')?`・${formatStudyMinutes(summary,'ja')}`:''}`,`${summary.reviewed} reviewed · ${summary.again} Again · ${summary.new} new${formatStudyMinutes(summary,'en')?` · ${formatStudyMinutes(summary,'en')}`:''}`,{'data-session-totals':''}));if(summary.matured)stats.append(copy('p',`習熟期に入ったカード${summary.matured}枚（間隔21日以上）`,`${summary.matured} cards matured (interval 21 days or more)`,{class:'secondary'}));
      if(view.totals.reviewed>summary.reviewed)stats.append(copy('p',`今日の合計：復習${view.totals.reviewed}枚${formatStudyMinutes(view.totals,'ja')?`・${formatStudyMinutes(view.totals,'ja')}`:''}`,`Today in total: ${view.totals.reviewed} reviews${formatStudyMinutes(view.totals,'en')?` · ${formatStudyMinutes(view.totals,'en')}`:''}`,{class:'secondary','data-finish-day-totals':''}));}
    const sync=copy('p','保存状態を確認中…','Checking save status…',{class:'secondary',role:'status','data-finish-sync':''});
    section.append(sync,stats);
    if(summary.misses.length){const missed=h('section',{'data-session-misses':''},copy('h2',`今回忘れたカード（${summary.misses.length}枚）`,`Missed this session (${summary.misses.length})`)),entries=new Map(catalog.map(entry=>[entry.taskKey,entry])),list=h('ul');for(const key of summary.misses.slice(0,state.showAll?Infinity:5)){const entry=entries.get(key);if(entry)list.append(h('li',{'data-vocabulary-source':''},h('strong',{},entry.term),entry.reading?h('span',{},entry.reading):null,entry.meaning?h('span',{},entry.meaning):null));}missed.append(list);if(summary.misses.length>5&&!state.showAll)missed.append(button('すべて表示',finishAction(()=>{state.showAll=true;render();}),{class:'text-link','data-show-all-misses':'','data-finish-action':'',disabled:finishBlocked()}));section.append(missed);}
    appendTomorrow(section,view);const conditions=h('section',{'data-finish-conditions':''});refreshFinishConditions(conditions,state.conditionView??view);section.append(conditions);if(boundaryNotice)section.append(copy('p',boundaryNotice.ja,boundaryNotice.en,{class:'secondary',role:'status','data-boundary-update':''}));
    const activity=h('div',{'data-finish-activity':''});appendSharedActivity(activity);if(activity.childNodes.length)section.append(activity);
    appendStudyOffers(section,view,state.offers,{finish:true});
    if(view.continuity)section.append(copy('p',`直近30日のうち${view.continuity.days}日学習`,`Studied ${view.continuity.days} of the last 30 days`,{class:'secondary continuity','data-study-continuity':''}));
    return h('div',{class:'finish-shell'},section,h('div',{class:'finish-done'},button('完了',finishAction(finishDone),{class:'primary','data-finish-done':'','data-finish-action':'',disabled:finishBlocked()})));
  }
  const allowanceSyncCopy=['新規カードを準備するには、設定で「同期」をタップしてから、準備を再試行してください。','Tap Sync in Settings, then retry new-card preparation.'];
  function allowanceReady(result){const preparation=result?.preparation,setting=preparation?.setting;return preparation?.status==='ready'&&(setting?.status==='unchanged'||setting?.status==='applied'&&setting.eventId===result.eventId&&setting.outcome?.status==='applied');}
  function allowanceReason(reason,{current=null,total=null}={}){const pair=({'new-permits-sync-required':allowanceSyncCopy,'new-permits-budget-exhausted':['上限は保存しました。今日の新規カード枠はすべて割り当て済みです。','The limit is saved. All of today’s new-card slots are allocated.'],'invalid-today-total':['今日の合計・日付・タイムゾーンを確認してください。合計は現在の上限から200枚までの整数で指定してください。','Check today’s total, date and timezone. Enter a whole-number total from the current limit to 200.'],'setting-not-applied':['この上限変更は反映されませんでした。今日の上限を確認して選び直してください。','This limit change was not applied. Check today’s limit before choosing again.'],'setting-save-required':['上限を保存できたか確認できません。同じ合計を再試行してください。','The limit save could not be confirmed. Retry the same total.'],'retry-existing-new-override':['前の上限変更を先に再試行してください。別の変更は保存していません。','Retry the previous limit change first. No different change was saved.'],'server-permit-required':['新規カードを受け取る接続がありません。設定を確認してください。','No connection can reserve new cards. Check Settings.'],'new-permits-retry-required':['上限は保存しました。新規カードを受け取れませんでした。同じ操作を再試行してください。','The limit is saved. New cards could not be reserved. Retry preparation.'],'setting-processing-required':['上限の記録は端末に保存されています。処理をもう一度確認してください。','The limit record is saved on this device. Retry processing.'],'override-day-ended':['学習日が変わりました。今日の上限を確認してから選び直してください。','The study day changed. Check today’s limit before choosing again.'],'today-total-already-higher':['別の操作で今日の上限が増えました。現在の上限を確認してください。','Another change raised today’s limit. Check the current limit.'],'offline':['オフラインのため、新規カードを受け取れません。通信が戻ってから再試行してください。','New cards cannot be reserved offline. Retry when connected.']})[reason]??['新規カードの準備を完了できませんでした。同じ操作を再試行してください。','New-card preparation did not finish. Retry the same operation.'];if(['today-total-already-higher','invalid-today-total'].includes(reason)&&Number.isInteger(current?.limit))return[pair[0]+`現在の上限は${current.limit}枚です。`,pair[1]+` Current limit: ${current.limit}.`];if(['setting-save-required','setting-processing-required','new-permits-retry-required','retry-existing-new-override'].includes(reason)&&Number.isInteger(total))return[pair[0]+`再試行する合計は${total}枚です。`,pair[1]+` Retry total: ${total}.`];return pair;}
  function openNewCardsSheet(){
    if(updateBoundary?.held||finishBlocked()||busy||customBusy||pendingIntent||document.querySelector('dialog[open]'))return;
    const view=sittingPlan(dayView());if(!costState)costState={day:{day:view.today.day,timezone:view.today.timezone},base:view.today.limit,choices:studyNewCardCost(backend.readProjection(),{at:now()}),eligible:view.availability.eligibleNewIds,selected:null,pending:false,result:null};
    if(!costState.pending&&!costState.choices.choices.some(choice=>choice.add<=costState.eligible.length)){
      const available=costState.eligible.length;costState=null;openCustomSession();
      const panel=main.querySelector('[data-more-new]');panel?.append(copy('p',`追加できる新規カードは${available}枚です。＋5・＋10・＋20で追加できる範囲がないため、今日の合計を直接設定してください。`,`There are ${available} eligible new cards. No +5, +10 or +20 choice fits the available cards and daily limit. Set today's total directly.`,{'data-cost-unavailable':''}));localize();main.querySelector('[data-today-total]')?.focus();return;
    }
    const state=costState,node=h('dialog',{'data-new-card-sheet':'','aria-labelledby':'new-card-title'},h('h2',{id:'new-card-title'},'今日の新規カードを増やす')),rows=h('fieldset',{},h('legend',{},'追加する枚数'));
    const status=h('p',{role:'status','data-new-card-result':''}),confirm=button(state.pending?'準備を再試行':'追加して学習する',async()=>{
      if(state.selected===null||customBusy)return;
      const currentDay=backend.todayAllowance();if(!state.pending&&(currentDay.day!==state.day.day||currentDay.timezone!==state.day.timezone||currentDay.limit!==state.base)){const [ja,en]=allowanceReason(currentDay.day!==state.day.day||currentDay.timezone!==state.day.timezone?'override-day-ended':'today-total-already-higher',{current:currentDay,total:state.base+state.selected});renderInterfacePair(status,ja,en,interfaceLanguage);confirm.disabled=true;costState=null;return;}
      if(!online()&&!canSaveNewAllowanceOffline){const [ja,en]=allowanceReason('offline');renderInterfacePair(status,ja,en,interfaceLanguage);return;}
      customBusy=true;confirm.disabled=true;for(const radio of rows.querySelectorAll('input'))radio.disabled=true;
      let result;try{result=await backend.setNewTodayTotal(state.base+state.selected,state.day);}catch{result={kind:'failed',reason:'setting-save-required',preparation:{status:'pending',reason:'setting-save-required'}};}
      customBusy=false;if(disposed)return;state.result=result;const preparation=result.preparation??{status:!result.persisted&&(['invalid','unsupported'].includes(result.kind)||result.reason==='retry-existing-new-override')?'stopped':'pending',reason:result.persisted?'setting-processing-required':result.reason||'setting-save-required'};
      if(allowanceReady(result)){
        const candidates=new Set(state.eligible),keys=backend.queue().filter(entry=>candidates.has(entry.taskKey)&&!backend.readProjection().introductions[entry.taskKey]).slice(0,state.selected).map(entry=>entry.taskKey);node.close();node.remove();syncStudyRecallTimer();costState=null;if(keys.length)beginNewSession(keys);else{render();message('上限は保存しましたが、今学習できる新規カードはありません。');}return;
      }
      state.pending=preparation.status==='pending';const [ja,en]=allowanceReason(preparation.reason||result.reason,{current:preparation.current??backend.todayAllowance(),total:state.base+state.selected});renderInterfacePair(status,ja,en,interfaceLanguage);confirm.textContent=state.pending?'準備を再試行':'閉じて確認';confirm.disabled=!state.pending;if(!state.pending)costState=null;render();localize();
    },{class:'primary','data-confirm-new-cards':'',disabled:state.selected===null});
    for(const choice of state.choices.choices.filter(choice=>choice.add<=state.eligible.length)){const input=h('input',{type:'radio',name:'additional-new-cards',value:choice.add,checked:state.selected===choice.add,disabled:state.pending,'data-new-card-choice':choice.add,onchange:()=>{state.selected=choice.add;confirm.disabled=false;}});rows.append(h('label',{},input,copy('span',`＋${choice.add}枚（上限${choice.total}枚）・7日間の復習 約${choice.estimatedReviews}枚増`,`+${choice.add} → limit ${choice.total} · about ${choice.estimatedReviews} more reviews in 7 days`)));}
    node.append(rows,copy('p',state.choices.source==='history'?`過去の学習記録（${state.choices.cohortCards}枚）に基づく見積もりです。`:'十分な記録がないため、1枚あたり約1.1回の復習を見込んでいます。',state.choices.source==='history'?`Estimated from ${state.choices.cohortCards} completed card histories.`:'With limited history, the estimate uses about 1.1 later reviews per new card.',{class:'secondary','data-new-card-cost-source':''}),status,h('div',{class:'dialog-actions'},button('キャンセル',()=>{if(customBusy)return;node.close();node.remove();syncStudyRecallTimer();if(!state.pending)costState=null;main.querySelector('[data-finish]')?.focus({preventScroll:true});},{'data-cancel-new-cards':''}),confirm));
    if(state.pending){const [ja,en]=allowanceReason(state.result?.preparation?.reason||state.result?.reason,{current:state.result?.preparation?.current??backend.todayAllowance(),total:state.base+state.selected});renderInterfacePair(status,ja,en,interfaceLanguage);}node.addEventListener('cancel',event=>{if(customBusy){event.preventDefault();return;}if(!state.pending)costState=null;});node.addEventListener('close',()=>updateBoundary?.sync());root.append(node);localize();node.showModal();updateBoundary?.sync();
  }
  function beginCustomSession(options,taskKeys=null,source=lastInputSource){
    if(updateBoundary?.held)return;
    if(parkedStudy)return retireParkedStudy(()=>beginCustomSession(structuredClone(options),taskKeys&&[...taskKeys],source));
    if(customBusy||busy||pendingIntent)return;
    try{const selection=backend.customSession(options);const selected=new Map(selection.entries.map(entry=>[entry.taskKey,entry]));const entries=taskKeys===null?selection.entries:taskKeys.filter(key=>selected.has(key)).map(key=>selected.get(key));if(!entries.length)return message('この条件で学習できるカードはありません。');customRun={options:selection.options,remaining:[...entries],completed:0,total:entries.length,source};advanceCustomSession();}
    catch{message('セッションの条件を確認してください。');}
  }
  function requestBoundaryCards(record){
    if(updateBoundary?.held||record.waiting||disposed||boundaryPreparation!==record)return;
    if(!online()||!canRequestNewCards()){record.waiting=false;render();return;}
    record.waiting=true;render();
    Promise.resolve().then(()=>platform.requestNewCards()).then(async result=>{
      if(result?.error||['failed','observation-only','unsupported'].includes(result?.kind))throw Error('reserve-unavailable');
      await backend.refresh();
      if(disposed||boundaryPreparation!==record||screen!=='study'||current!==record.current||customRun!==record.run)return;
      boundaryPreparation=null;record.resume(false);
    }).catch(()=>{
      if(disposed||boundaryPreparation!==record||screen!=='study')return;
      record.waiting=false;render();
    });
  }
  function waitForBoundaryCards(resume,allowRequest=true,selected=null,view=null){
    if(!online()||!canRequestNewCards())return false;
    view??=newCardAvailability();
    if(view.availability.requestableNew<=0||selected&&!selected.some(entry=>view.availability.eligibleNewIds.includes(entry.taskKey)))return false;
    if(boundaryPreparation)return true;
    const record=boundaryPreparation={current,run:customRun,resume,waiting:false};
    if(allowRequest)requestBoundaryCards(record);else render();
    return true;
  }
  function advanceCustomSession(allowRequest=true){
    if(updateBoundary?.held)return;
    const ready=customRun?.newOnly?backend.queue():null;
    const eligible=customRun?new Set((ready?ready.filter(entry=>!backend.readProjection().introductions[entry.taskKey]):backend.customSession({...customRun.options,untilDone:true}).entries).map(entry=>entry.taskKey)):new Set();
    let availabilityView=null;
    if(customRun?.newOnly){
      availabilityView=newCardAvailability(ready);const potential=new Set(availabilityView.availability.eligibleNewIds);
      customRun.remaining=customRun.remaining.filter(entry=>eligible.has(entry.taskKey)||potential.has(entry.taskKey));
    }else if(customRun)customRun.remaining=customRun.remaining.filter(entry=>eligible.has(entry.taskKey));
    const index=customRun?.remaining.findIndex(entry=>eligible.has(entry.taskKey))??-1,entry=index>=0?customRun.remaining.splice(index,1)[0]:null;
    if(entry){start(entry,customRun.options?.mode==='practice',false,customRun.options,{source:customRun.source,remaining:customRun.remaining.length+1,preserveRun:!!customRun.newOnly});return;}
    if(customRun?.newOnly&&customRun.remaining.length&&waitForBoundaryCards(advanceCustomSession,allowRequest,customRun.remaining,availabilityView))return;
    completeSitting();
  }
  function pendingAttemptKey(){
    const learner=backend.learner||backend.status?.().learner||'local';
    const install=backend.installation||backend.status?.().installation||'default';
    return `nihongo.pregrade-attempt.v1:${learner}:${install}`;
  }
  // The Mac shell keeps appearance in its own bridge; pre-grade state must stay synchronous and same-window there.
  // A native failure is not a reason to fall back to the appearance adapter or the web's localStorage.
  function pendingSessionStorage(){
    try{const storage=win.sessionStorage;return storage&&typeof storage.getItem==='function'&&typeof storage.setItem==='function'?storage:null;}catch{return null;}
  }
  // Remember capability, never contents. A window that had a private store
  // when mounted must not become a guest during a temporary denial.
  let hadWindowStore=false;
  try{hadWindowStore=win.nihongoAppearancePreferences!=null&&win.sessionStorage!=null;}catch{}
  function pendingAttemptStorage(){
    // null is an intentionally memory-only host. false is a store we cannot
    // verify. A native window without session storage stays private.
    try{
      let storage=preferences;
      if(win.nihongoAppearancePreferences!=null){
        try{storage=win.sessionStorage;}catch{storage=null;}
        if(storage!=null)hadWindowStore=true;
      }else if(hadWindowStore)return false;
      if(storage==null)return pendingCursor||hadWindowStore?false:null;
      return typeof storage.getItem==='function'&&typeof storage.setItem==='function'?storage:false;
    }catch{return false;}
  }
  // Only the window owns the reading position. On native the same slot also holds the attempt.
  let scrollRestore=null;
  function pendingScrollCard(c){
    if(disposed||screen!=='study'||current!==c||!c?.revealed||c.committed||c.stale||c.attempt.mode!=='scored'||c.attempt.session!=null)return null;
    const card=main.querySelector('[data-card]'),view=cardViews.get(card);
    return card?.isConnected&&view?.current===c&&view.revealed?card:null;
  }
  function readPendingScroll(taskKey,attemptId){
    try{
      const scroll=JSON.parse(pendingSessionStorage()?.getItem(pendingAttemptKey())??'null')?.scroll;
      if(scroll?.attemptId===attemptId&&scroll.taskKey===taskKey&&Number.isFinite(scroll.top)&&scroll.top>=0)return scroll.top;
    }catch{}
    return null;
  }
  function savePendingScroll(){
    const c=current,card=pendingScrollCard(c);
    if(!card)return;
    // A second interruption during host layout must retain the requested position.
    // A manual move owns the new offset even when it is back at zero.
    const waiting=scrollRestore?.current===c&&card.scrollTop===scrollRestore.applied;
    if(!waiting&&card.clientHeight===0)return;
    const top=waiting?scrollRestore.top:card.scrollTop;
    if(!Number.isFinite(top)||top<0)return;
    const storage=pendingSessionStorage();
    if(!storage)return;
    const saved=readPendingScoredRecord();
    if(!saved?.revealed||saved.attempt.id!==c.attempt.id||saved.taskKey!==c.entry.taskKey)return;
    try{
      const record=storage===pendingAttemptStorage()?saved:{};
      record.scroll={attemptId:c.attempt.id,taskKey:c.entry.taskKey,top};
      const owner=requestOwners.get(c),raw=JSON.stringify(record);
      if(owner&&!ownsRequest(c))return;
      storage.setItem(pendingAttemptKey(),raw);
      // Native scroll is the sole window-local update to the confirmed back.
      if(owner&&storage===pendingAttemptStorage()){
        const next={key:owner.slot.key,raw};
        if(samePendingSlot(next,pendingSlot()))owner.slot=pendingCursor=next;
      }
    }catch{}
  }
  function cancelPendingScroll(){
    if(scrollRestore)win.cancelAnimationFrame(scrollRestore.frame);
    scrollRestore=null;
  }
  function restorePendingScroll(c,top){
    if(!top)return;
    // The embedded host seats its frame after two paints. A short, temporary
    // range must not turn a still-valid answer position into the top of the card.
    const pending=scrollRestore={current:c,top,applied:0,paint:0,frame:null};
    const position=()=>{
      if(scrollRestore!==pending)return;
      const card=pendingScrollCard(c);
      if(!card||card.scrollTop!==pending.applied){cancelPendingScroll();return;}
      const max=card.scrollHeight-card.clientHeight;
      pending.paint++;
      if(card.clientHeight>0&&Number.isFinite(max)&&max>0&&(max>=top||pending.paint>=3)){
        const target=Math.min(top,max);
        if(card.scrollTop!==target)card.scrollTop=target;
        pending.applied=card.scrollTop;
      }
      if(pending.applied===top||pending.paint>=8){scrollRestore=null;return;}
      pending.frame=win.requestAnimationFrame(position);
    };
    pending.frame=win.requestAnimationFrame(position);
  }
  function validPendingAttempt(saved,taskKey,{practice=false,learnAhead=false,at=now()}={}){
    if(!saved||typeof saved!=='object'||Array.isArray(saved)||saved.v!==1)return null;
    if(typeof taskKey!=='string'||!taskKey||saved.taskKey!==taskKey)return null;
    const attempt=saved.attempt;
    if(!attempt||typeof attempt!=='object'||Array.isArray(attempt))return null;
    if(typeof attempt.id!=='string'||!attempt.id||attempt.taskKey!==saved.taskKey)return null;
    if(attempt.mode!==(practice?'practice':'scored'))return null;
    if(typeof saved.practice!=='boolean'||saved.practice!==Boolean(practice))return null;
    if(typeof saved.learnAhead!=='boolean'||saved.learnAhead!==Boolean(learnAhead))return null;
    if(typeof attempt.learnAhead!=='boolean'||attempt.learnAhead!==saved.learnAhead)return null;
    if(typeof saved.revealed!=='boolean')return null;
    if(saved.thinkMs!==null&&!(Number.isFinite(saved.thinkMs)&&saved.thinkMs>=0))return null;
    if(!saved.revealed&&saved.thinkMs!==null)return null;
    if(!Number.isSafeInteger(saved.savedAt))return null;
    let today=null;
    try{today=backend.todayAllowance?.();if(!today||!Number.isFinite(today.startsAt)||!Number.isFinite(today.endsAt))today=dayBounds(at,backend.readProjection().settings.learnerTimezone);}catch{return null;}
    if(!today||saved.savedAt>=today.endsAt||saved.savedAt>at)return null;
    if(saved.savedAt>=today.startsAt)return saved;
    // Only a revealed review already due at save can bridge a short interruption at learner midnight.
    if(at-saved.savedAt>300000||!saved.revealed||saved.practice||saved.learnAhead||saved.session!=null||attempt.session!=null)return null;
    const context=saved.reviewContext;
    if(!context?.learner||context.learner!==backend.learner||!context.installation||context.installation!==backend.installation)return null;
    if(!context.timezone||context.timezone!==today.timezone)return null;
    const previous=dayBounds(saved.savedAt,today.timezone);
    if(previous.endsAt!==today.startsAt||previous.day!==context.day)return null;
    const projection=backend.readProjection(),card=projection.tasks[taskKey]?.card,due=Date.parse(card?.due);
    if(!projection.introductions[taskKey]||!card||card.state===0||!Number.isFinite(due)||due>saved.savedAt)return null;
    return saved;
  }
  // Web frames share one v1 envelope. Native panes keep a window-local one,
  // including its scroll offset. Ownership stays in memory and never travels.
  let pendingStart=0,pendingCursor;
  // Only an exact-slot showTask handoff has this stronger reservation. Never
  // publish its caller, prior raw bytes or timing state in app.read() or v1.
  const requestOwners=new WeakMap();
  function ownsRequest(c,confirmed,parked=false){
    const owner=requestOwners.get(c);
    if(!owner)return true;
    try{const {ownsFrame}=owner;if(ownsFrame()!==true)return false;}catch{return false;}
    if(parked?parkedStudy?.current!==c:screen!=='study'||c!==current)return false;
    return !disposed&&!updateBoundary?.held&&!c.committed&&!c.stale&&
      c.attempt===owner.attempt&&c.entry.taskKey===owner.attempt.taskKey&&c.revealed===owner.back&&c.thinkMs===owner.thinkMs&&
      samePendingSlot(confirmed??owner.slot,pendingSlot());
  }
  // A second web pane may keep studying a different task. It cannot
  // grade a superseded attempt on this one, or borrow a new owner's slot.
  // null means no reservation, false means lost, otherwise confirm the slot.
  function ordinarySlot(c){
    if(c.attempt.mode!=='scored'||c.attempt.session!=null)return null;
    const slot=pendingSlot(true);
    if(!pendingCursor)return pendingCursor===null&&slot===null?null:false;
    if(!slot||slot.key!==pendingCursor.key)return false;
    if(!webSlotMoved(slot))return slot;
    try{
      const other=JSON.parse(slot.raw);
      return other.taskKey!==c.attempt.taskKey&&other.attempt.id!==c.attempt.id&&
        validPendingAttempt(other,other.taskKey,{practice:other.practice,learnAhead:other.learnAhead})?null:false;
    }catch{return false;}
  }
  function ownsGrade(c){
    return !disposed&&screen==='study'&&current===c&&(requestOwners.has(c)?ownsRequest(c):ordinarySlot(c)!==false);
  }
  function requestInterrupted(){
    if(!disposed)showToast('保存を確認できません。カードを開き直してください。','Could not confirm the save. Reopen the card.');
  }
  function pendingReadFailed(){
    showToast('中断したカードを確認できません。もう一度お試しください。','Could not check for an unfinished card. Try again.');
  }
  function pendingSlot(strict=false){
    try{
      const storage=pendingAttemptStorage(),key=pendingAttemptKey();
      if(!storage)return storage;
      const raw=storage.getItem(key);
      if(strict&&raw!==null&&typeof raw!=='string')return false;
      return {key,raw:raw??''};
    }catch{return false;}
  }
  function samePendingSlot(a,b){return a!==false&&(a===b||!!a&&!!b&&a.key===b.key&&a.raw===b.raw);}
  function webSlotMoved(slot){
    return pendingCursor!==undefined&&pendingAttemptStorage()!==pendingSessionStorage()&&!samePendingSlot(pendingCursor,slot);
  }
  function readPendingAttempt(taskKey,{practice=false,learnAhead=false,at=now(),slot=pendingSlot()}={}){
    if(!taskKey||!slot?.raw)return null;
    try{return validPendingAttempt(JSON.parse(slot.raw),taskKey,{practice,learnAhead,at});}catch{return null;}
  }
  // A same-window scored envelope keeps its own learn-ahead; a saved session is never ordinary evidence.
  function readPendingScoredRecord(slot=pendingSlot(true)){
    try{
      const raw=slot?.raw;
      const parsed=raw?JSON.parse(raw):null;
      if(!parsed||typeof parsed.taskKey!=='string'||parsed.practice!==false||typeof parsed.learnAhead!=='boolean'||parsed.attempt?.mode!=='scored')return null;
      return validPendingAttempt(parsed,parsed.taskKey,{practice:false,learnAhead:parsed.learnAhead});
    }catch{return null;}
  }
  // The authoritative restore and the current eligible queue decide whether that scored envelope is still usable.
  // A learned-ahead step only survives when the ordinary next-card policy still selects it.
  function pendingScoredEntry(saved){
    const find=entries=>entries?.find(entry=>entry.taskKey===saved.taskKey)??null;
    try{
      const entry=find(backend.queue());
      if(entry)return entry;
      if(!saved.learnAhead)return null;
      const next=nextRapidFireStudy(backend,module,now());
      return next?.early===true&&next.entry?.taskKey===saved.taskKey?next.entry:null;
    }catch{return null;}
  }
  function pendingScoredAttempt(slot){
    const saved=readPendingScoredRecord(slot);
    if(!saved||typeof backend.restoreAttempt!=='function')return null;
    try{
      if(!backend.restoreAttempt(saved.attempt,{practice:false,learnAhead:saved.learnAhead,taskKey:saved.taskKey,session:null}))return null;
      return pendingScoredEntry(saved)?saved:null;
    }catch{return null;}
  }
  function validParkedScoredAttempt(){
    const saved=pendingScoredAttempt();
    return saved&&saved.revealed===true?saved:null;
  }
  // A consumed, suspended, buried or remotely graded envelope still proves the practice was a
  // detour; a malformed or unrelated record is ordinary practice data and must not retire it.
  function pendingScoredDetour(){
    const saved=readPendingScoredRecord();
    if(!saved||saved.revealed!==true||saved.attempt.session!=null)return null;
    let task,projection;
    try{
      projection=backend.readProjection();task=projection.tasks?.[saved.taskKey];
      const a=saved.attempt,moduleMatches=a.module===task?.module||(a.module&&task?.module&&typeof a.module==='object'&&typeof task.module==='object'&&JSON.stringify(a.module)===JSON.stringify(task.module));
      if(!task||task.contentRevision!==a.contentRevision||!moduleMatches)return null;
      if(!Number.isSafeInteger(a.base)||a.base<0||a.base>projection.appliedSeq)return null;
      if(!a.hesitation||typeof a.hesitation!=='object'||Array.isArray(a.hesitation))return null;
    }catch{return null;}
    let restored=false;
    try{restored=!!backend.restoreAttempt(saved.attempt,{practice:false,learnAhead:saved.learnAhead,taskKey:saved.taskKey,session:null});}catch{}
    if(!restored){
      const attempt=saved.attempt,previous=projection.effects?.[task.head]?.before?.[saved.taskKey];
      const consumed=Object.keys(projection.attempts??{}).some(key=>key.slice(key.indexOf('|')+1)===attempt.id);
      if(!consumed&&previous?.head!==attempt.parent)return null;
    }
    clearPendingAttempt(saved.taskKey,saved.attempt.id);
    return saved;
  }
  // Optional evidence in the local v1 envelope. Never extend a frozen engine attempt.
  let explicitQuestionHandoff=null;
  function questionMark(entry){
    if(entry?.contractId!=='vocabulary.read.v1'||entry.manual)return null;
    const picked=vocabularyOccurrence(entry);
    if(!picked.repeated||!picked.span)return null;
    const {start,end,unit}=picked.span;
    return Object.freeze({moved:picked.moved===true,stamp:payloadHash([entry.ja,entry.form||entry.term,entry.reading??'',start,end,unit])});
  }
  function questionReceipt(key,mark,saved){
    if(!mark||saved.practice)return undefined;
    const a=saved.attempt;
    if(!a.contentRevision||a.parent===undefined)return undefined;
    return payloadHash(['study-position-1',key,a.taskKey,a.id,a.parent,a.contentRevision,
      a.mode,a.learnAhead,mark.stamp,saved.revealed,saved.thinkMs]);
  }
  // Keep one prior ungraded envelope byte-for-byte during a detour. A carried
  // record is never itself a queue entry, an attempt override or grading evidence.
  function questionHold(slot,at=now()){
    if(!slot?.raw)return null;
    let live;
    try{live=JSON.parse(slot.raw);}catch{return null;}
    const carries=live?.heldQuestion!==undefined,bad={blocked:true};
    let saved=live,raw=slot.raw;
    if(carries){
      const part=live.heldQuestion;
      if(typeof part?.raw!=='string'||!part.raw||part.seal!==payloadHash([slot.key,part.raw]))return bad;
      raw=part.raw;
      try{saved=JSON.parse(raw);}catch{return bad;}
      if(!saved||saved.heldQuestion!==undefined||saved.taskKey===live.taskKey)return bad;
    }
    const changed=(row,retained=false)=>{
      if(!row||row.practice!==false||row.attempt?.mode!=='scored')return false;
      const key=row.taskKey,entry=(row.question===undefined?catalog:(backend.catalogEntries?.()??catalog)).find(item=>item.taskKey===key);
      if(!entry||entry.manual||entry.contractId!=='vocabulary.read.v1')return false;
      if(!validPendingAttempt(row,key,{learnAhead:row.learnAhead,at}))return false;
      const mark=questionMark(entry);
      if(!retained&&(row.question===undefined?!mark?.moved:row.question===questionReceipt(slot.key,mark,row)))return false;
      const p=backend.readProjection(),task=p.tasks[key];
      if(!task||task.head!==row.attempt.parent||task.contentRevision!==row.attempt.contentRevision)return false;
      return !Object.keys(p.attempts??{}).some(id=>id.slice(id.indexOf('|')+1)===row.attempt.id);
    };
    // No chains or silent eviction if a second update changes another live prompt.
    if(carries&&changed(live))return bad;
    if(!changed(saved,carries))return null;
    return {taskKey:saved.taskKey,exposed:saved.revealed,carried:carries,raw,seal:payloadHash([slot.key,raw])};
  }
  function explainQuestion(slot,held){
    if(root.querySelector('dialog[open]'))return;
    const node=h('dialog',{'data-question-recovery':'','aria-labelledby':'question-change-title'});
    const ticket=pendingStart,owner=current;
    const leave=()=>{
      if(disposed||!node.isConnected)return;
      node.close?.();node.remove();syncStudyRecallTimer();updateBoundary?.sync();
    };
    const active=()=>!disposed&&node.isConnected&&ticket===pendingStart&&owner===current&&
      !updateBoundary?.held&&!busy&&!customBusy&&!pendingIntent;
    const keep=()=>{if(!active())return leave();leave();if(owner?.committed)completeSitting();};
    const other=()=>{
      if(!active())return leave();
      if(!samePendingSlot(slot,pendingSlot()))return leave();
      const nowHeld=questionHold(slot);
      if(!nowHeld||nowHeld.seal!==held.seal||nowHeld.blocked||nowHeld.carried)return leave();
      const next=nextOrdinaryStudy(backend,ordinaryStudy,module,now(),held.taskKey);
      if(!next?.entry||next.entry.taskKey===held.taskKey)return keep();
      leave();
      explicitQuestionHandoff=slot;
      try{start(next.entry,false,next.early,null,{expectedSlot:slot});}
      finally{explicitQuestionHandoff=null;}
    };
    const choices=h('div',{class:'dialog-actions'},copyButton('そのまま残す','Keep for later',keep,
      {'data-keep-question':'',class:'quiet'}));
    if(!held.blocked&&!held.carried&&nextOrdinaryStudy(backend,ordinaryStudy,module,now(),held.taskKey)?.entry)
      choices.append(copyButton('別のカードへ','Study another card',other,{'data-other-question':'',class:'primary'}));
    node.append(copy('h2','目印の位置が変わりました','The highlight changed',{id:'question-change-title'}),
      held.blocked?copy('p','カードを安全に開けませんでした。前の記録は変更していません。','The earlier record was left untouched. This card could not be opened safely.'):
      held.exposed?copy('p','答えを見たカードは、採点せずにそのまま残します。','You had already seen the answer. Your earlier card is saved without a grade.'):
        copy('p','中断したカードは、採点せずにそのまま残します。','Your earlier card is saved without a grade.'),choices);
    node.addEventListener('cancel',e=>{e.preventDefault();keep();});
    root.append(node);
    try{node.showModal();}catch{node.setAttribute('open','');}
    syncStudyRecallTimer();localize();updateBoundary?.sync();
  }
  function savePendingAttempt(c=current,expected=undefined,active=null){
    const storage=pendingAttemptStorage();
    if(disposed||!storage?.setItem||!c||c.committed||!c.attempt?.id||!c.entry?.taskKey||c.attempt.taskKey!==c.entry.taskKey)return;
    // The same-window slot belongs to the valid parked scored attempt; explicit practice must not replace it.
    if(c.attempt.mode==='practice'&&validParkedScoredAttempt())return;
    try{
      const ordinary=c.revealed&&!customRun&&c.attempt.mode==='scored'&&!c.attempt.learnAhead&&c.attempt.session==null
        &&backend.readProjection().introductions?.[c.entry.taskKey]&&boundaryQueue.includes(c.entry.taskKey);
      const saved={
        v:1,taskKey:c.entry.taskKey,attempt:c.attempt,revealed:Boolean(c.revealed),
        thinkMs:c.revealed&&Number.isFinite(c.thinkMs)&&c.thinkMs>=0?c.thinkMs:null,
        practice:c.attempt.mode==='practice',learnAhead:Boolean(c.attempt.learnAhead),savedAt:now(),
        reviewContext:ordinary?{learner:backend.learner,installation:backend.installation,...c.studyDay}:undefined,
      };
      const slot=pendingSlot(expected!==undefined);
      if(!slot||webSlotMoved(slot)||(expected!==undefined&&!samePendingSlot(slot,expected)))return;
      const held=questionHold(slot);
      if(held&&(held.blocked||held.taskKey===c.entry.taskKey||!held.carried&&!samePendingSlot(slot,explicitQuestionHandoff)))return;
      if(held)saved.heldQuestion={raw:held.raw,seal:held.seal};
      saved.question=questionReceipt(slot.key,c.questionMark,saved);
      const raw=JSON.stringify(saved);
      if((active&&!active())||!samePendingSlot(slot,pendingSlot(expected!==undefined)))return;
      storage.setItem(slot.key,raw);
      // A throwing/discarded write or unreadable result never advances the owner.
      const confirmed={key:slot.key,raw};
      if(!samePendingSlot(confirmed,pendingSlot()))return;
      pendingCursor=confirmed;
      return true;
    }catch{}
  }
  function clearPendingAttempt(taskKey=null,attemptId=null){
    const storage=pendingAttemptStorage();
    if(!storage)return;
    try{
      const slot=pendingSlot();
      if(!slot||webSlotMoved(slot))return;
      if(taskKey||attemptId){
        const {raw}=slot;
        if(raw){const parsed=JSON.parse(raw);if(parsed?.taskKey&&taskKey&&parsed.taskKey!==taskKey)return;if(attemptId&&parsed?.attempt?.id!==attemptId)return;}
      }
      const held=questionHold(slot);
      if((held&&!held.carried)||!samePendingSlot(slot,pendingSlot()))return;
      if(held)storage.setItem(slot.key,held.raw);
      else if(typeof storage.removeItem==='function')storage.removeItem(slot.key);
      else if(typeof storage.setItem==='function')storage.setItem(slot.key,'');
      else return;
      pendingCursor={key:slot.key,raw:held?.raw??''};
      const session=pendingSessionStorage();
      if(session&&session!==storage&&readPendingScroll(taskKey,attemptId)!==null)session.removeItem?.(pendingAttemptKey());
    }catch{}
  }
  function loadPendingAttempt(taskKey,{practice=false,learnAhead=false,at=now(),slot=pendingSlot(),retain=false}={}){
    const saved=readPendingAttempt(taskKey,{practice,learnAhead,at,slot});
    if(!saved||typeof backend.restoreAttempt!=='function')return null;
    // An ordinary scored resume must still be selected by the authoritative queue or its
    // learn-ahead policy; practice keeps its own non-grading front.
    if(!practice&&!pendingScoredEntry(saved))return null;
    let restored=null;
    try{restored=backend.restoreAttempt(saved.attempt,{practice,learnAhead,taskKey,session:null});}catch{restored=null;}
    if(!restored){if(!retain)clearPendingAttempt(taskKey,saved.attempt.id);return null;}
    const scrollTop=!practice&&saved.revealed?readPendingScroll(taskKey,restored.id):null;
    return {slot,attempt:restored,revealed:saved.revealed,thinkMs:saved.thinkMs===null?null:saved.thinkMs,scrollTop};
  }
  function showTask(entry,practice,learnAhead,session,options){
    if(updateBoundary.held)return;
    if(options?.expectedSlot!==undefined||options?.pendingAt!=null||options?.isCurrent!==undefined||options?.ownsFrame!==undefined){
      // A grade-scoped sitting and an exact Reader request are distinct entries.
      if(initialFreshLevel!==undefined)return;
      const {expectedSlot:held,pendingAt=null,isCurrent,ownsFrame}=options;
      if(!entry||practice||learnAhead||session!=null||!held?.key||typeof held.raw!=='string'||
          typeof isCurrent!=='function'||typeof ownsFrame!=='function'||
          (pendingAt!==null&&(!Number.isSafeInteger(pendingAt)||pendingAt>now()||!held.raw)))return;
      const expectedSlot={key:held.key,raw:held.raw},ticket=pendingStart+1;
      // Admission expires on return. Only the live frame guard and the
      // confirmed envelope stay with this card, until this attempt ends.
      const requested=()=>{
        try{
          return isCurrent()===true&&ownsFrame()===true&&ticket===pendingStart&&!disposed&&!updateBoundary.held&&
            screen==='today'&&!current&&!parkedStudy&&!customRun&&!pendingIntent&&!practiceOnceModal&&!busy&&!typedBusy&&!customBusy;
        }catch{return false;}
      };
      return start(entry,false,false,null,{source:options.source,expectedSlot,pendingAt,requested,ownsFrame});
    }
    sessionShown=0;
    const restart=screen==='study'&&current&&!current.committed&&current.entry.taskKey===entry?.taskKey;
    return start(entry,practice,learnAhead,session,{...options,restart});
  }
  function start(entry, practice = false,learnAhead=false,session=null,{source=lastInputSource,remaining=null,restore=null,preserveRun=false,readyTaskKeys=null,backlog=false,restart=false,pendingAt=null,expectedSlot=undefined,requested=null,ownsFrame=null}={}) {
    if (disposed || updateBoundary?.held || !entry) return;
    pendingStart++;
    if(requested&&(!requested()||!samePendingSlot(expectedSlot,pendingSlot(true))))return;
    if(entry.contractId==='vocabulary.read.v1'&&!entry.manual&&!vocabularyOccurrence(entry).span)
      return message('本文でこの語の位置を確認できないため、採点を保留しています。');
    stopTrialAudio();stopSpeakReader();stopWordSpeech();
    if(parkedStudy)return retireParkedStudy(()=>start(entry,practice,learnAhead,session,{source,remaining,restore,preserveRun,readyTaskKeys,backlog,restart,pendingAt,expectedSlot}));
    try {
      const slot=pendingSlot(true);
      if(slot===false&&!practice){
        // A completed grade is durable. Leave a usable exit if the next
        // question cannot establish its own reservation yet.
        if(current?.committed)completeSitting();
        return pendingReadFailed();
      }
      if(expectedSlot!==undefined&&!samePendingSlot(expectedSlot,slot))return render();
      // Check before restoration, snapshot creation, or a stale-envelope clear.
      const held=questionHold(slot,pendingAt??now());
      if(requested&&held&&(held.blocked||!held.carried||held.taskKey===entry.taskKey))return;
      if(held&&(held.blocked||held.taskKey===entry.taskKey||!held.carried&&!samePendingSlot(slot,explicitQuestionHandoff)))
        return explainQuestion(slot,held);
      let reserved=null;
      if(held&&samePendingSlot(slot,explicitQuestionHandoff)){
        // Preflight the one replacement write before a new question is painted.
        pendingCursor=slot;
        reserved=backend.snapshotAttempt(entry.taskKey,{practice:false,learnAhead});
        if(!savePendingAttempt({entry,attempt:reserved,revealed:false,questionMark:questionMark(entry)}))
          return explainQuestion(slot,{blocked:true});
      }
      // A different nonempty slot must first pass authoritative restoration.
      // The local replica may still be behind the tab that saved it.
      if(!requested&&(pendingCursor===undefined||(expectedSlot!==undefined&&slot&&!slot.raw)))pendingCursor=slot;
      const resumed=!restore&&!session&&!restart&&(!requested||pendingAt!==null)?
        loadPendingAttempt(entry.taskKey,{practice,learnAhead,slot,retain:!!requested,...(pendingAt!==null?{at:pendingAt}:{})}):null;
      if(pendingAt!==null&&!resumed)return render();
      if(requested){
        // A fresh front can only replace the caller-approved clean other front.
        // A claimed restore must never silently downgrade to a fresh attempt.
        if(!resumed&&slot.raw){
          const prior=JSON.parse(slot.raw);
          if(!prior||prior.taskKey===entry.taskKey||prior.revealed!==false||prior.session!=null||prior.attempt?.session!=null||prior.heldQuestion!==undefined||
              !readPendingAttempt(prior.taskKey,{slot}))return;
        }
        if(!backend.queue().some(row=>row.taskKey===entry.taskKey)||!requested()||!samePendingSlot(slot,pendingSlot(true)))return;
        if(!resumed){
          reserved=backend.snapshotAttempt(entry.taskKey,{practice:false,learnAhead:false});
          if(!savePendingAttempt({entry,attempt:reserved,revealed:false,questionMark:questionMark(entry)},slot,requested))
            return requestInterrupted();
        }
        const admitted=resumed?.slot??pendingCursor;
        if(!requested()||!samePendingSlot(admitted,pendingSlot()))return;
      }
      boundaryPreparation=null;
      boundaryQueue=customRun?[entry,...customRun.remaining].map(item=>item.taskKey):readyTaskKeys??backend.queue().map(item=>item.taskKey);
      const beginning=screen!=='study';if(beginning){boundaryNotice=null;sessionShown=0;const startedAt=now();activeSession={startedAt,eventIds:[],handle:practice?null:sessionEvidence.begin({startedAt}),practice,source,backlog};finishState=null;win.clearTimeout(finishGuardTimer);}
      cancelPendingScroll();
      current?.timer.dispose();current?.hesitation?.dispose();
      if(!session&&!preserveRun)customRun=null;
      clearCardSelection();
      const attempt=reserved||(resumed?resumed.attempt:backend.snapshotAttempt(entry.taskKey,{practice,learnAhead,...(session?{session}:{})}));
      const alreadyRevealed=!!restore||Boolean(resumed?.revealed);
      const restoredThinkMs=restore?(restore.thinkMs??null):resumed?.revealed?(resumed.thinkMs??0):null;
      current={entry,studyDay:studyDay(),attempt,revealed:alreadyRevealed,committed:false,timer:studyTimer(),hesitation:(!practice&&!alreadyRevealed)?createHesitationTracker():null,thinkMs:restoredThinkMs,entrySource:source,revealSource:restore?'key':resumed?.revealed?'restored':null,firstInSession:sessionShown++===0,firstEver:!backend.readProjection().reviews.some(row=>!row.undoneAt),remaining:Math.max(1,remaining??(customRun?customRun.remaining.length+1:practice?1:readyCount(backend.queue())))};
      const shown=attempt.mode==='scored'?questionMark(entry):null;
      if(shown){
        current.questionMark=shown;
        current.sameQuestion=()=>{
          const published=(backend.catalogEntries?.()??catalog).find(e=>e.taskKey===entry.taskKey);
          if(questionMark(entry)?.stamp===shown.stamp&&questionMark(published)?.stamp===shown.stamp)return true;
          message('目印の位置が変わりました。採点せずにカードを開き直してください。');
          return false;
        };
      }
      if(alreadyRevealed){
        current.timer.freeze();
        current.revealedAt=win.performance.now();
        // Post-undo regrades and pre-grade resumes on an already-revealed card are ineligible for
        // hesitation calibration so they can never synthesize a clean timing sample.
        if(current.attempt?.mode==='scored'){
          const restoredWall=now();
          backend.recordHesitationTiming?.(current.attempt.id,{
            monotonicStartMs:current.revealedAt-(restoredThinkMs??0),
            wallStartMs:restoredWall-(restoredThinkMs??0),
            firstRevealMs:current.revealedAt,
            firstRevealWallMs:restoredWall,
            monotonicEndMs:current.revealedAt,
            wallEndMs:restoredWall,
            visibilityHidden:false,
            backgroundSuspended:!restore,
            invalidReasonOverride:restore?'post-undo-regrade':'resumed-after-interruption',
          });
        }
      }
      // Restoration borrows the exact envelope. Never refresh its time or rewrite its side.
      if(resumed)pendingCursor=resumed.slot;
      else if(!reserved)savePendingAttempt(current);
      if(requested)requestOwners.set(current,{attempt,slot:pendingCursor,back:alreadyRevealed,thinkMs:current.thinkMs,ownsFrame});
      screen='study';if(noticeOwner!=='native-sync-action'||!nativeSyncNeedsAttention())message('');render();focusStudyCard();win.scrollTo(0,0);
      restorePendingScroll(current,resumed?.scrollTop);
      ensureCardDictionary(entry);
      if(audioPreloader&&speakOnReveal&&online()){
        // Gentle rolling 2-card look-ahead only; full-day preloading stays strictly opt-in via the Today button.
        audioPreloader.lookAhead(upcomingPreloadItems(entry.taskKey));
      }
    } catch { message('翻訳・カードの確認が完了していないため、採点を開始できません。'); }
  }
  function gradeScopeCopy(entry=current?.entry){
    return entry?.contractId==='vocabulary.read.v1'&&!entry.manual?['採点は色のついた語だけです。ほかの語は採点に影響しません。','You grade only the highlighted word. Other words never change the grade.']:['採点はこのカードの学習対象だけです。ほかの語は採点に影響しません。',"You grade only this card’s target. Other words never change the grade."];
  }
  function keySheet(){
    const rows=[['Space・Return','Space / Return','解答を表示','Show answer'],['Space・Return（解答後）','Space / Return (back)','正解','Good'],['1〜4','1–4','採点：もう一度・難しい・正解・簡単','Grade: Again · Hard · Good · Easy'],['U・⌘Z','U / ⌘Z','最後の採点を元に戻す','Undo last rating'],['E','E','英訳の表示を切り替える','Show or hide the English'],['L','L','耳のオン・オフ','Turn the ear on or off'],['Esc','Esc','学習を終える','End session'],['?','?','この一覧','This list']];
    const node=h('dialog',{class:'key-sheet','data-key-sheet':''},h('h2',{},copy('span','キー操作','Keys')),h('dl',{},...rows.flatMap(([keyJa,keyEn,ja,en])=>[h('dt',{},copy('kbd',keyJa,keyEn)),h('dd',{},copy('span',ja,en))])),
      main.querySelector('[data-card-audio]')?h('p',{class:'grade-rule','data-trial-audio-help':''},copy('span',...VOICE_KEY_HELP[!current?.revealed?'read':sharedAudioDeclared?'clip':cardSpeakBridge?'read':'trial'])):null,
      h('div',{class:'dialog-actions'},button('閉じる',()=>{node.close();node.remove();syncStudyRecallTimer();focusStudyCard();},{class:'primary'})));
    node.addEventListener('close',()=>{node.remove();focusStudyCard();syncStudyRecallTimer();updateBoundary?.sync();});
    root.append(node);node.showModal();syncStudyRecallTimer();localize();updateBoundary?.sync();
  }
  function focusStudyCard(){main.querySelector('[data-card]')?.focus({preventScroll:true});}
  function clearCardSelection(){const selection=win.getSelection(),card=main.querySelector('[data-card]');if(selection&&card&&(card.contains(selection.anchorNode)||card.contains(selection.focusNode)))selection.removeAllRanges();}
  function sharedAudioAuthorized(){
    if(disposed||!sharedAudioDeclared||audioDownloadsBlocked()||sharedAudioOwner!==current||screen!=='study'||!current?.revealed)return false;
    const c=current;
    try{
      return sharedAudioOwner===c&&c.revealed&&screen==='study'&&
        c.entry.taskKey===c.audioSelectionTaskKey&&
        c.attempt.contentRevision===c.audioSelectionContentRevision&&
        sharedAudioRevision(c)===c.audioSelectionAudioRevision&&
        sharedAudioFieldChoice(c)===c.audioSelectionField&&
        sharedAudioProfileChoice(c)===c.audioSelectionProfile;
    }catch{return false;}
  }
  function sharedAudioSource(c=current){
    const e=c?.entry;if(!e)return null;
    try{
      const assignments=c.audioSelectedAssignments??{},snapshot=JSON.stringify([e,assignments]);
      if(c.audioSourceSnapshot!==snapshot||!c.audioSourcePlan){
        c.audioSourcePlan=studyAudioSourcePlan(e,assignments);c.audioSourceSnapshot=snapshot;
      }
      return c.audioSourcePlan;
    }catch{return null;}
  }
  function sharedAudioRevision(c=current){return sharedAudioSource(c)?.audioContentRevision??null;}
  function sharedAudioFieldChoice(c=current){
    const id=c?.audioFieldId;
    return typeof id==='string'&&id!=='default'?id:'default';
  }
  function sharedAudioProfileChoice(c=current){
    if(c&&c.audioProfileId!==undefined)return c.audioProfileId;
    return sharedAudioRoot?.defaultProfileId??null;
  }
  function sharedAudioDefaultFields(c=current){
    const e=c?.entry;if(!e)return [];
    const available=new Set(studyAudioSourceFields(e).map(field=>field.fieldId));
    const grammar=!!e.grammarRecord&&typeof e.contractId==='string'&&e.contractId.startsWith('grammar.');
    const ids=grammar?['pattern']:['term','ja'];
    if(grammar){
      const examples=Array.isArray(e.grammarRecord.examples)?e.grammarRecord.examples:[];
      const passageId=e.passageId??e.grammarTask?.passageId??null;
      const index=passageId==null?-1:examples.findIndex(example=>example&&example.exampleId===passageId);
      if(index<0)return [];
      ids.push(`examples[${index}].ja`);
    }
    if(ids.some(id=>!available.has(id)))return [];
    const seen=new Set();
    return ids.filter(id=>available.has(id)&&!seen.has(id)&&seen.add(id));
  }
  function sharedAudioSelectedFields(c=current){
    if(!c?.entry)return [];
    const choice=sharedAudioFieldChoice(c);
    if(choice==='default')return sharedAudioDefaultFields(c);
    return studyAudioSourceFields(c.entry).some(field=>field.fieldId===choice)?[choice]:[];
  }
  function sharedAudioSelectionKey(c=current){
    if(!c)return null;
    return JSON.stringify([c.entry.taskKey,c.attempt.contentRevision,sharedAudioRevision(c),
      platform.audio?.release?.contentRelease??null,sharedAudioSelectedFields(c),sharedAudioProfileChoice(c),
      sharedAudioSpeakAvailable()?1:0,c.revealed?'answer':'front']);
  }
  function sharedAudioSpeakAvailable(){
    const bridge=win.nihongoSpeak;
    return !!bridge&&typeof bridge.speak==='function';
  }
  // Text outside the Worker's allowlist (sentences, grammar, kanji, 読む, factory cards) speaks only in dynamic mode. The Worker
  // has no capability signal, so the first not-in-release switches every such speaker off for this session (lead 1746/1750).
  function dynamicSpeechAvailable(){return sharedAudioSpeakAvailable()&&dynamicSpeech!=='off';}
  function cardSpeakAllowlisted(entry){return !!cardSpeakEligible(entry);}
  function markDynamicSpeechOff({auto=false}={}){
    if(dynamicSpeech==='off')return;
    dynamicSpeech='off';
    const owner=current;
    win.setTimeout(()=>{
      if(disposed)return;
      stopSpeakSelection();stopSpeakBlocks();stopWordSpeech();stopSpeakReader();
      for(const node of root.querySelectorAll('[data-speak-block],[data-speak-word],[data-speak-selection],[data-menu-speed-row]'))node.remove();
      if(!manualPassage)root.querySelector('[data-card-audio="front"]')?.remove();
      for(const host of root.querySelectorAll('[data-speak-host]'))delete host.dataset.speakHost;
      paintCardAudio();
      if(!auto||current===owner){const [ja,en]=voiceLine('not-in-release');speechLine(ja,en,auto);}
    },0);
  }
  function sharedAudioGuid(entry){
    if(typeof entry?.guid==='string')return entry.guid;
    if(typeof entry?.noteGuid==='string')return entry.noteGuid;
    try{const tuple=JSON.parse(entry?.taskKey);if(Array.isArray(tuple)&&typeof tuple[0]==='string')return tuple[0];}catch{}
    return null;
  }
  function speakProfile(c=current){
    return cardVoiceProfile(c?.entry??null);
  }
  function speakBytes(base64){
    const binary=win.atob(base64),bytes=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
    return bytes;
  }
  function todayKey(){try{const day=studyDay();return day.timezone+'|'+day.day;}catch{return null;}}
  function freeText(){return freeTextAvailable({bridge:sharedAudioSpeakAvailable(),dynamicSpeech,online:online(),refusedDay:freeTextRefusedDay,today:todayKey()});}
  // Free text refused: not in the release switches it off for the session; the day's budget, for that day (N6-2a).
  function refusedFreeText(code){if(code==='not-in-release')markDynamicSpeechOff();else if(code==='day-budget')freeTextRefusedDay=todayKey();}
  // keep: the card's own control (its question side and its read) keeps the card's clips while the card is shown (N6-9);
  // other speakers (the ear, a selection, the popup) ask as before.
  async function speakClip(voiceKey,sentence,profile,{keep=false,signal=null}={}){
    if(signal?.aborted)throw Object.assign(new Error('stopped'),{code:'stopped'});
    const input=createSpeechInput({segments:[{language:'ja',text:sentence.text,pronunciationDirectives:[]}],profile});
    const cardVoice=current?.entry&&sharedAudioGuid(current.entry)?'card:'+sharedAudioGuid(current.entry):null;
    if(cardVoice!==cardClipsVoice){cardClips.clear();cardClipsVoice=cardVoice;}
    const key=keep&&voiceKey===cardVoice?flightKey(voiceKey,input):null,kept=cardClips.get(key);
    if(kept)return kept;
    // A direct control (the word, the popover, a selection, a block) speaks one exact visible clip. A second connection may
    // have restored it after this page's index cached its absence: the web bridge's bounded fresh read corrects the fast
    // negative before the press reaches speech, so a kept clip plays and a true miss is asked for as before. The card's own
    // read validates its exact set through the queue's probe (startCardRead), so it never probes the same clip twice.
    if(!keep&&typeof win.nihongoSpeak?.verifyCached==='function'){
      try{await win.nihongoSpeak.verifyCached(voiceKey,input);}catch{}
      if(signal?.aborted)throw Object.assign(new Error('stopped'),{code:'stopped'});
    }
    // The private voice can start a sentence while its recording still arrives. Only the whole recording is ever kept.
    const about={voiceKey,input,key,cardVoice};
    // An opted-in whole-clip bridge can withdraw this queue's interest right up to dispatch.
    // Native and streaming clients keep their existing call shape and stream ownership.
    if(signal&&win.nihongoSpeak?.queuedSpeechSignal===true)return wholeClip(speakJoined(voiceKey,input,{signal}),about);
    if(!manualPassage||!speakPlayer.live)return wholeClip(speakJoined(voiceKey,input),about);
    return new Promise((resolve,reject)=>{
      const whole=wholeClip(speakJoined(voiceKey,input,{onAudio:({stream,contentType})=>{
        resolve({stream,contentType,whole});
      }}),about);
      whole.then(resolve,reject);
    });
  }
  async function wholeClip(answer,{voiceKey,input,key,cardVoice}){
    const reply=await answer;
    if(!reply||reply.ok!==true){
      const code=reply&&typeof reply.error==='string'&&reply.error?reply.error:'speak-failed';
      refusedFreeText(code);
      const error=new Error(code);error.code=code;throw error;
    }
    if(!(reply.rawBytes instanceof Uint8Array)&&(typeof reply.bytes!=='string'||typeof reply.contentType!=='string')){
      const error=new Error('invalid-response');error.code='invalid-response';throw error;
    }
    const clip={bytes:reply.rawBytes instanceof Uint8Array?reply.rawBytes:speakBytes(reply.bytes),contentType:reply.contentType};
    clipOrigins.set(clip,{voiceKey,input,key:key&&cardClipsVoice===cardVoice?key:null});
    if(key&&cardClipsVoice===cardVoice)cardClips.set(key,clip);
    return clip;
  }
  // N7 (C10): a bad clip (clipBroken: it will not decode, or the element reports a decode or source error) leaves the
  // card's memory and the device's store, so the next tap asks again instead of replaying the same broken bytes.
  const clipOrigins=new WeakMap();
  function forgetClip(clip){
    // What is kept of a live recording is its whole: that is what has to go, as soon as it is there.
    if(clip?.whole){clip.whole.then(forgetClip,()=>{});return;}
    const origin=clip&&clipOrigins.get(clip);if(!origin)return;
    clipOrigins.delete(clip);
    if(origin.key&&cardClips.get(origin.key)===clip)cardClips.delete(origin.key);
    try{Promise.resolve(win.nihongoSpeak?.forget?.(origin.voiceKey,origin.input)).catch(()=>{});}catch{}
  }
  // The player of every sentence queue: a pause before the clip sounds is a stop, not a failure (AbortError); any other
  // failure to play ends the queue as 'decode' (C10). N7 fix 1 (F1): the clip is forgotten only when it is bad (clipBroken,
  // speech-player.mjs, the rule the whole clip follows too); a start the browser refused or an interruption keeps it.
  /** A selection or a block on the private voice asks one sentence ahead, as the card's read does; elsewhere as before. */
  const readAhead=()=>manualPassage?openingSentence({serial:true}):openingSentence.plain;
  // `of()` is the queue's own session: what it asks through (its `request`) learns what sounds and that the read is held.
  const queuePlayer=(of=()=>null)=>{
    const player=wholePlayer(speakPlayer),ahead=()=>of()?.request??openingSentence.plain;
    return {...player,
      pause(){ahead().hold();player.pause();},
      resume(){ahead().go();player.resume();},
      play:async(clip,rate,hooks)=>{
        ahead().go();
        try{return await player.play(clip,rate,{...hooks,
          held(reason){ahead().hold();hooks?.held?.(reason);},
          started(){voiceSounded();ahead().sounded(of()?.queue.index);hooks?.started?.();}});}
        catch(error){if(error?.name==='AbortError')return 'stopped';if(clipBroken(error))forgetClip(clip);throw error;}
      }};
  };
  // N6: the read has no row of its own; its state shows on the card's one control (paintCardAudio). An error says one
  // plain line, as a press of P always did.
  function paintSpeakReader(session,state,code){
    if(!session)return;
    // A failure from a retired read (a newer card, a disposed app, another screen) must not recover or repaint.
    if(state==='error'&&(speakReader!==session||disposed||screen!=='study'))return;
    if(state==='error'&&!manualPassage&&!session.recording&&recoverSavedRead(session,code))return;
    if(state==='error'&&speakReader===session&&!disposed&&screen==='study')cardSpeakFailure(typeof code==='string'?code:'speak-failed',false);
    // N7 fix 1 (F3): a read held where it is because the browser refused its start (on a resume or a clip's first play)
    // says so (C10) and shows paused; his next press takes it up again at the same place.
    if(state==='paused'&&typeof code==='string'&&code&&speakReader===session&&!disposed&&screen==='study')cardSpeakFailure(code,false);
    if(state==='paused')speechLight.redraw();
    paintCardAudio();
  }
  // A read tried from kept clips can fail at its first item because the card's headword is not kept while the answer
  // passage is. A missing headword must not strand that passage. The approved visible passage is asked from the device,
  // whole or as the older set of sentence clips; the queue validates every clip of the form before any of it sounds.
  // A cold index can miss the older set, so the other approved form is tried once more. Nothing is replayed after a
  // partial read, after a face change or for a different answer, and no recovery request leaves the device.
  function recoverSavedRead(session,code){
    if(!session||disposed||speakReader!==session||screen!=='study'||current?.entry?.taskKey!==session.cardKey||
       session.played||(session.recovery&&!session.recovery.alternate)||typeof win.nihongoSpeak?.local!=='function')return false;
    // A single stored grammar example cannot replace the heading and all visible examples.
    if(bunkiStudy&&current.entry.module==='grammar')return false;
    const back=!!current.revealed&&session.face==='back'&&session.originalItems?.[0]?.part==='word';
    const target=back?cardSpeakTarget(current.entry):null;
    const visible=!!target&&!!session.text&&normaliseSpeechText(target.text)===normaliseSpeechText(session.text);
    const front=!current.revealed&&!session.sentences[0]?.whole?
      savedFrontPassage(current.entry,session,code):null;
    let saved=null,alternate=null;
    if(visible&&session.recovery){
      saved=session.recovery.alternate;
    }else if(visible){
      const parts=session.originalItems.filter(row=>row.part==='passage').map(row=>({...row,originalError:code}));
      const whole=[{part:'passage',text:target.text,start:0,end:session.text.length,whole:true,originalError:code}];
      const grouped=session.sentences.some(row=>row.whole);
      saved=grouped?whole:parts;
      if(parts.length>1)alternate=grouped?parts:whole;
    }else if(front)saved=[front];
    if(!saved?.length)return false;
    session.recovery={clips:null,alternate};
    session.sentences=saved;
    session.queue.start(session.sentences,0);
    return true;
  }
  function readState(session=speakReader){
    if(!session)return 'idle';
    // N5: while a speaker he pressed has its turn the read is held, not paused: it shows as it was.
    const state=session.queue.state;return session.turn&&state==='paused'?session.turnState:state;
  }
  // Fix round 1, C1: going (loading, playing, or held for a speaker he pressed), paused (he paused it), or idle.
  function readOf(session=speakReader){return session?readStatus({state:session.queue.state,turn:!!session.turn}):'idle';}
  function stopSpeakReader(){
    const session=speakReader;speakReader=null;
    if(session){session.turn=null;session.queue.stop();}
    showSpeaking(null);syncMediaSession();
    if(session)paintSharedAudioStatus();
  }
  // N5: while a passage is read aloud nothing stops or restarts the read but its own stop and pause. A speaker he presses
  // takes its turn: the read yields (held where it is) and takes itself up again at the same place when that clip ends,
  // is stopped or fails, unless he pressed the read's pause or stop meanwhile. Returns the release for that speaker.
  function readerReading(){
    const session=speakReader;
    return !!session&&(!!session.turn||['loading','playing'].includes(session.queue.state));
  }
  // C1 (review of 8c74b2f): a turn's request has a limit. A speaker that has not started sounding 20 s after it took
  // its turn is ended as a failure (stop) and the read takes itself up again; the web path has no other timeout.
  const TURN_REQUEST_MS=20000;
  function yieldReader(stop=null){
    const session=speakReader;
    if(!readerReading())return Object.assign(()=>{},{sounding(){},hold(){}});
    const turn={};
    if(!session.turn)session.turnState=session.queue.state;
    session.turn=turn;
    if(session.queue.state!=='paused')session.queue.pause();
    paintSpeakReader(session,session.queue.state);
    let limit=win.setTimeout(()=>{
      limit=null;
      if(speakReader!==session||session.turn!==turn)return;
      try{stop?.('voice-timeout');}catch{}
      release();
    },TURN_REQUEST_MS);
    const clear=()=>{if(limit!==null){win.clearTimeout(limit);limit=null;}};
    // After the current step settles: a speaker stopped on the way out of the screen, or by the next press, never
    // wakes the read for an instant (by then the read is gone or held by the newer turn).
    const release=Object.assign(()=>{clear();queueMicrotask(()=>{
      if(speakReader!==session||session.turn!==turn)return;
      session.turn=null;session.queue.resume();paintSpeakReader(session,session.queue.state);
    });},{sounding:clear,
      // N7 fix 1: the speaker that has the turn was held (its start refused, a pause from outside): the read stays paused
      // where it is, now his to resume; nothing starts again by itself.
      hold(){clear();if(speakReader!==session||session.turn!==turn)return;session.turn=null;paintSpeakReader(session,session.queue.state);}});
    return release;
  }
  function stopWordSpeech(){
    const session=wordSpeech;wordSpeech=null;
    if(session)session.queue.stop();
  }
  function stopSpeakBlocks(){
    const session=blockSpeech;blockSpeech=null;
    if(session)session.queue.stop();
    showSpeaking(null);
  }
  function hideSpeakSelection(){
    selectionSpeechTarget=null;
    if(selectionChip)selectionChip.hidden=true;
  }
  function stopSpeakSelection(){
    const session=selectionSpeech;selectionSpeech=null;
    if(session)session.queue.stop();
    hideSpeakSelection();
    showSpeaking(null);
  }
  function speakSelectionVoice(host){
    if(host.closest('[data-card],aside.word-popover')){
      const guid=sharedAudioGuid(current?.entry);
      return guid?'card:'+guid:null;
    }
    try{return voiceKeyFor('record','selection');}catch{return null;}
  }
  function readSpeakSelection(target=selectionSpeechTarget,onEnd=null){
    if(updateBoundary?.held||disposed||!target?.host.isConnected||practiceSpeechHeld(target.host)||target.host.closest?.('[inert]'))return null;
    if(screen==='study'&&silentFront(current)&&target.host.closest?.('[data-card],aside.word-popover'))return null;
    let sentences;
    try{sentences=splitSentences(target.text);}catch{return null;}
    if(!sentences.length)return null;
    const readerTurn=yieldReader(reason=>{if(selectionSpeech===session){session.timedOut=reason;stopSpeakSelection();}});
    clearVoiceWhy();stopSpeakBlocks();stopWordSpeech();stopSpeakSelection();
    const session={...target,sentences,queue:null,timedOut:null,request:readAhead()};let ended=false;
    const queue=createSpeechQueue({
      fetchClip:(sentence,index,signal)=>session.request(index,signal,()=>speakClip(session.voiceKey,sentence,session.profile,{signal})),
      player:queuePlayer(()=>session),
      onSentence:index=>{
        if(selectionSpeech!==session||index>=0&&index!==session.queue.index)return;
        if(index<0){showSpeaking(null);return;}
        const sentence=session.sentences[index];
        if(sentence&&session.host.isConnected){const range=session.span?rangeFor(session.host,session.span[0],session.span[1]):rangeFor(session.host,session.start+sentence.start,session.start+sentence.end);showSpeaking(range,session.host);}
      },
      onState:(state,code)=>{
        // N7 fix 1: held (its start refused, a pause from outside): it ends quietly and the read it held stays paused; a
        // refusal is the reason it ended for (timedOut), so 読む's toast or the ear's line says C10. The clip stays kept.
        if(state==='paused'){readerTurn.hold();if(code)session.timedOut=code;if(selectionSpeech===session)stopSpeakSelection();return;}
        if(state==='playing')readerTurn.sounding();
        if(['done','stopped','error'].includes(state))readerTurn();
        if(selectionSpeech===session&&['done','stopped','error'].includes(state))selectionSpeech=null;
        // N7 (rule 6): ended by the turn's limit it is a failure like any other (C5): the ear shows its no-voice line, and
        // 読む (whose chip is gone once it reads) says why in the toast for about four seconds or until the next press.
        const timedOut=state==='stopped'&&session.timedOut;
        if(onEnd&&!ended&&['done','stopped','error'].includes(state)){ended=true;if(timedOut)onEnd('error',timedOut);else onEnd(state,code);}
        else if(!onEnd&&(timedOut||state==='error'))voiceToast(timedOut||code);
      },
    });
    session.queue=queue;selectionSpeech=session;
    oneVoice.claim('reading');queue.setRate(speakRate);primeSpeakPlayer();queue.start(session.sentences,0);
    return session;
  }
  // The ear speaks through the 読む session, so every other speaker already stops it and it stops them.
  function earSpeak(unit,signal){
    if(unit.front&&silentFront(current))return Promise.resolve('stopped');
    const profile=speakProfile(current);
    let voiceKey=null;
    if(unit.kind==='element'&&!unit.host.closest('[data-card],aside.word-popover'))voiceKey=screenSpeakWord(unit.label)?.voiceKey??null;
    voiceKey??=speakSelectionVoice(unit.host);
    if(!profile||!voiceKey)return Promise.reject(Object.assign(new Error('speak-failed'),{code:'speak-failed'}));
    return new Promise((resolve,reject)=>{
      const session=readSpeakSelection({host:unit.host,text:unit.text,profile,voiceKey,start:unit.start,span:unit.kind==='element'?[unit.start,unit.end]:null},
        (state,code)=>{
          if(state!=='error')return resolve(state);
          // The ear's service causes do not include local recording coverage.
          if(code==='recording-missing'){voiceToast(code);return resolve('stopped');}
          reject(Object.assign(new Error(code||'speak-failed'),{code:code||'speak-failed'}));
        });
      if(!session){resolve('stopped');return;}
      signal.addEventListener('abort',()=>{if(selectionSpeech===session)stopSpeakSelection();},{once:true});
    });
  }
  // In study the mark sits in the bar's row but outside its grid (app.css places it), so no item of the bar moves.
  // N8e: the ear goes off when a card other than its own is shown (John: "or else change cards"), even after a stay away
  // from the cards; its own card turned over, left and come back to keeps it. Compared by task key, so a re-render that
  // rebuilds the shown card's state is not another card.
  function placeEar(){
    const shownKey=current?.entry?.taskKey??null;
    if(shownKey!==null){if(earCard!==null&&shownKey!==earCard)ear.cardChanged();earCard=shownKey;}
    const heading=main.querySelector('[data-focus] .study-heading'),slot=main.querySelector('[data-finish]')??root.querySelector('.header-controls')??embeddedEarSlot;
    if(heading){if(earParts.root.parentNode!==heading)heading.append(earParts.root);}
    else if(slot&&earParts.root.parentNode!==slot)slot.prepend(earParts.root);
    paintEar(earParts,ear.read(),interfaceLanguage);earBands.redraw();
  }
  function syncSpeakSelection(){
    selectionChipTimer=null;
    const selection=win.getSelection();
    if(disposed||updateBoundary?.held||!selection||selection.isCollapsed||selection.rangeCount===0||!dynamicSpeechAvailable()){hideSpeakSelection();return;}
    const range=selection.getRangeAt(0),startElement=range.startContainer.nodeType===1?range.startContainer:range.startContainer.parentElement,endElement=range.endContainer.nodeType===1?range.endContainer:range.endContainer.parentElement;
    const host=startElement?.closest(sourceCopy),excluded='[data-interface-copy],[data-speak-reader],[data-speak-block],[data-speak-word],[data-speak-selection]';
    if(!host||practiceSpeechHeld(host)||endElement?.closest(sourceCopy)!==host||startElement.closest(excluded)||endElement?.closest(excluded)||host.closest('[data-card]')&&!current?.revealed){hideSpeakSelection();return;}
    const profile=speakProfile(current),voiceKey=speakSelectionVoice(host);
    if(!profile||!voiceKey){hideSpeakSelection();return;}
    const fragment=range.cloneContents();fragment.querySelectorAll('rt,rp').forEach(node=>node.remove());
    let text;
    try{text=normaliseSpeechText(fragment.textContent);}catch{hideSpeakSelection();return;}
    const start=offsetOf(host,range.startContainer,range.startOffset);
    if(start===null||!isJapaneseEnough(text)){hideSpeakSelection();return;}
    selectionSpeechTarget={host,text,profile,voiceKey,start};
    // Fix round 1, C6: the chip wears the hairline mark's family (the same glyph, no box), 44 px to tap; its behaviour is
    // unchanged.
    if(!selectionChip){
      selectionChip=h('button',{type:'button',class:'speak-selection','data-speak-selection':'',onmousedown:event=>event.preventDefault(),onclick:()=>readSpeakSelection()},speakerGlyph(),h('span',{'data-speak-selection-label':''}));
      document.body.append(selectionChip);
    }
    // N7: the chip's name is the ruled one (VOICE_WORDS.selection); its short visible label is unchanged.
    const label=interfaceLanguage==='both'?'読む / Read':'読む',name=sharedAudioText(...VOICE_WORDS.selection);selectionChip.querySelector('[data-speak-selection-label]').textContent=label;selectionChip.setAttribute('aria-label',name);selectionChip.title=name;selectionChip.hidden=false;
    const rect=range.getBoundingClientRect(),width=selectionChip.offsetWidth,height=selectionChip.offsetHeight;
    const left=Math.min(Math.max(win.scrollX+8,rect.left+win.scrollX),Math.max(win.scrollX+8,win.scrollX+win.innerWidth-width-8));
    const top=Math.min(Math.max(win.scrollY+8,rect.top+win.scrollY-height-8),Math.max(win.scrollY+8,win.scrollY+win.innerHeight-height-8));
    selectionChip.style.left=left+'px';selectionChip.style.top=top+'px';
  }
  function watchSpeakSelection(){
    hideSpeakSelection();win.clearTimeout(selectionChipTimer);
    selectionChipTimer=win.setTimeout(syncSpeakSelection,150);
  }
  function mountSpeakBlock(host,kind,profile,voiceKey,cardKey,text=null){
    if(!host||host.dataset.speakHost)return;
    let sentences;
    try{sentences=splitSentences(text??speakableText(host));}catch{return;}
    if(!sentences.length)return;
    host.dataset.speakHost=kind;
    const ownerScreen=screen;
    const session={host,sentences,profile,voiceKey,cardKey,button:null,queue:null,request:null};
    const label=sharedAudioText(...VOICE_WORDS.listen);
    const control=button('🔊',()=>{
      if(updateBoundary?.held||disposed||screen!==ownerScreen||!control.isConnected||!host.isConnected||host.closest?.('[inert]'))return;
      if(screen==='study'&&silentFront(current))return;
      clearVoiceWhy();
      if(blockSpeech?.button===control&&['loading','playing','paused'].includes(session.queue.state)){stopSpeakBlocks();return;}
      const readerTurn=yieldReader(reason=>{if(blockSpeech===session){session.timedOut=reason;stopSpeakBlocks();}});
      oneVoice.claim('reading');stopSpeakSelection();stopWordSpeech();stopSpeakBlocks();blockSpeech=session;
      session.timedOut=null;session.readerTurn=readerTurn;session.request=readAhead();session.queue.setRate(speakRate);primeSpeakPlayer();session.queue.start(session.sentences,0);
    },{class:'quiet speak-block','data-speak-block':'','aria-label':label,title:label});
    session.button=control;
    session.queue=createSpeechQueue({
      fetchClip:(sentence,index,signal)=>session.request(index,signal,()=>speakClip(session.voiceKey,sentence,session.profile,{signal})),
      player:queuePlayer(()=>session),
      onSentence:index=>{
        if(blockSpeech!==session||index>=0&&index!==session.queue.index)return;
        if(index<0){showSpeaking(null);return;}
        const sentence=session.sentences[index];
        if(sentence&&session.host.isConnected)showSpeaking(rangeFor(session.host,sentence.start,sentence.end),session.host);
      },
      onState:(state,code)=>{
        // N7 fix 1: held (its start refused, a pause from outside): it rests, the read it held stays paused, a refusal says
        // why beside it (C10). The clip stays kept, so the next press plays it with no new request.
        if(state==='paused'){session.readerTurn?.hold?.();if(blockSpeech===session)stopSpeakBlocks();if(code&&session.button.isConnected)showVoiceWhy(session.button,code);return;}
        if(state==='playing')session.readerTurn?.sounding();
        if(['done','stopped','error'].includes(state)){const turn=session.readerTurn;session.readerTurn=null;turn?.();}
        if(!session.button.isConnected)return;
        session.button.dataset.speakState=state;
        session.button.setAttribute('aria-busy',String(state==='loading'));
        // N7: the state words (a press while it speaks stops it); rule 6: a failure, or the turn's limit, says why here.
        const label=sharedAudioText(...(['loading','playing'].includes(state)?VOICE_WORDS.stop:VOICE_WORDS.listen));
        session.button.setAttribute('aria-label',label);session.button.title=label;
        if(state==='error')showVoiceWhy(session.button,code);
        else if(state==='stopped'&&session.timedOut){const reason=session.timedOut;session.timedOut=null;showVoiceWhy(session.button,reason);}
      },
    });
    session.queue.setRate(speakRate);
    const controlHost=kind==='collocation'?host.querySelector('p.passage[data-passage="sheet"][data-collocation]')??host:host;
    controlHost.append(control);
  }
  // N6-1: the card carries no block speakers any more (the word, the definition, the note, the collocations, the kanji
  // panel, the grammar blocks, the answer line); what they said is heard through the one control, the ear or a selection.
  function screenSpeakWord(text){
    let word;
    try{word=normaliseSpeechText(text);}catch{return null;}
    if(!word)return null;
    let entry=null;
    for(const candidate of catalog){
      try{if(normaliseSpeechText(candidate?.term)===word){entry=candidate;break;}}catch{}
    }
    const guid=sharedAudioGuid(entry);
    if(guid)return {text:word,voiceKey:'card:'+guid,cardKey:entry?.taskKey??null};
    try{return {text:word,voiceKey:voiceKeyFor('word',word),cardKey:null};}catch{return null;}
  }
  function mountScreenSpeakBlock(host,kind,text){
    if(!host||host.dataset.speakHost)return;
    const profile=speakProfile(null);if(!profile)return;
    const word=screenSpeakWord(text);if(!word)return;
    mountSpeakBlock(host,kind,profile,word.voiceKey,word.cardKey,word.text);
  }
  function syncScreenSpeakBlocks(){
    if(disposed||!dynamicSpeechAvailable()||!['finish','record','words'].includes(screen))return;
    if(!speakProfile(null))return;
    if(screen==='finish'){
      for(const item of main.querySelectorAll('[data-session-misses] li')){
        const term=item.querySelector('strong');
        if(term)mountScreenSpeakBlock(item,'miss',term.textContent);
      }
      return;
    }
    if(screen==='record'){
      for(const item of main.querySelectorAll('[data-scheduled-list] li')){
        const term=item.querySelector('span[data-vocabulary-entry]');
        if(term)mountScreenSpeakBlock(item,'scheduled',term.textContent);
      }
      for(const item of main.querySelectorAll('section.sheet ul.forecast li')){
        if(item.closest('[data-scheduled-list]')||item.closest('[data-legacy-history]'))continue;
        const term=item.querySelector(':scope > span[data-vocabulary-entry]');
        if(term)mountScreenSpeakBlock(item,'touched',term.textContent);
      }
      for(const item of main.querySelectorAll('li[data-legacy-review],li[data-legacy-lookup]')){
        const term=item.querySelector('span[data-vocabulary-entry]');
        if(term)mountScreenSpeakBlock(item,'legacy',term.textContent);
      }
      return;
    }
    for(const row of main.querySelectorAll('.word-row')){
      if(row.hasAttribute('data-passage-reading-held'))continue;
      const term=row.querySelector(':scope > div > strong[data-vocabulary-entry]')??row.querySelector(':scope > strong[data-vocabulary-entry]');
      if(!term)continue;
      mountScreenSpeakBlock(row,row.hasAttribute('data-factory-capture')?'capture':'word-row',term.textContent);
    }
  }
  function setSpeakRate(rate,session=speakReader){
    if(!SPEEDS.includes(rate))return;
    speakRate=rate;
    try{win.localStorage.setItem('nihongo.speak-rate.v1',String(rate));}catch{}
    if(session)session.queue.setRate(rate);else speakPlayer.setRate(rate);
    for(const chip of main.querySelectorAll('[data-menu-speed]'))chip.setAttribute('aria-checked',String(Number(chip.dataset.menuSpeed)===speakRate));
  }
  // N6-2: the card read aloud by its one control: the word by its stored reading (cardWordSpeech: the same text the
  // question side says, so one clip), then the passage sentence by sentence with the light, under every rule of N5.
  function readHosts(c=current){
    const back=main.querySelector('[data-vocabulary-back]'),grammarBack=main.querySelector('.grammar-back'),manual=main.querySelector('[data-manual-back]');
    if(back)return {term:back.querySelector('[data-vocabulary-entry] .term-block h1'),passage:back.querySelector(':scope > p.passage[data-passage="passage"]')};
    if(grammarBack){
      const term=grammarBack.querySelector('h2.grammar-pattern'),example='section.grammar-example > p.passage[lang="ja"]';
      // The renderer puts the selected example first. Keep each paragraph's own text offsets.
      if(manualPassage||bunkiStudy){
        const passages=[...grammarBack.querySelectorAll(example)].filter(host=>!host.closest('[hidden]'));
        return {term,passage:passages[0]??null,passages};
      }
      return {term,passage:grammarBack.querySelector(example)};
    }
    if(manual)return {term:manual.querySelector(':scope > h2'),passage:manual.querySelectorAll(':scope > p')[2]??null};
    return {term:null,passage:null};
  }
  // N8: what the question side prints (renderGrammarFront, renderVocabularyPassage): a meaning card's pattern heading and
  // its example; a fill-in card's sentence (its English cue is not read); a vocabulary card's passage.
  function frontHosts(){
    const card=main.querySelector('[data-card][data-reveal]'),front=card?.querySelector(':scope > .grammar-front');
    if(front)return {term:front.querySelector(':scope > h2.grammar-pattern'),passage:front.querySelector(':scope > p.passage[lang="ja"]')};
    return {term:null,passage:card?.querySelector(':scope > p.passage[data-passage="passage"]')??null};
  }
  // The card's read on the face shown, if it is that face's.
  function cardReader(c=current){return c?.entry&&!silentFront(c)&&speakReader?.cardKey===c.entry.taskKey&&speakReader.attemptId===c.attempt?.id&&speakReader.face===(c.revealed?'back':'front')?speakReader:null;}
  // N8: the question side has the read too (cardFrontRead: the card as that face prints it), in the same voice key, so a
  // sentence heard on one face is not asked again on the other (N6-9).
  function syncSpeakReader(c=current){
    if(silentFront(c))return;
    if(disposed||!dynamicSpeechAvailable()||screen!=='study'||!c?.entry)return;
    const face=c.revealed?'back':'front';
    const {term,passage,passages=passage?[passage]:[]}=face==='back'?readHosts(c):frontHosts();
    const profile=speakProfile(c),guid=sharedAudioGuid(c.entry);
    if(!profile||!guid||!term&&!passages.length)return;
    // Only a printed grammar pattern precedes a manual passage, on either face.
    const pattern=term?.matches('h2.grammar-pattern')?speakableText(term):null;
    const word=face==='front'?pattern:manualPassage||bunkiStudy?patternSpeech(pattern):cardWordSpeech(c.entry);
    const texts=passages.map(speakableText),text=texts[0]??'';
    // N5: the same card drawn again (a word looked up, a panel or the menu opened) keeps its read where it is; the light
    // follows to the new text. Only another card, the other face or other text ends it here.
    if(cardReader(c)&&speakReader.voiceKey==='card:'+guid&&speakReader.word===word&&speakReader.texts.length===texts.length&&texts.every((value,i)=>value===speakReader.texts[i])){
      speakReader.passages=passages;speakReader.passage=passage;speakReader.term=term;
      if(speakReader.lit!==null)showSpeaking(null);
      return;
    }
    if(speakReader)stopSpeakReader();
    let items=[],kind=null;
    if(face==='front'){const plan=cardFrontRead(c.entry,{pattern,passage:text,manualPassage:manualPassage||bunkiStudy});items=plan?.items??[];kind=plan?.kind??null;}
    else{
      if(word&&term)items.push({text:word,start:0,end:speakableText(term).length,part:'word'});
      for(const [passageIndex,source] of texts.entries()){
        const sentences=splitSentences(source);
        for(const sentence of sentences)items.push({...sentence,part:'passage',passageIndex});
      }
    }
    if(!items.length)return;
    const session={
      id:++readSessions,face,kind,cardKey:c.entry.taskKey,attemptId:c.attempt?.id,passage,passages,term,text,texts,word,
      sentences:items,originalItems:items,profile,voiceKey:'card:'+guid,queue:null,lit:null,turn:null,
      turnState:null,kept:false,played:false,request:null,recovery:null,
    };
    const queue=createSpeechQueue({
      // A rejected opening request must not launch two more requests.
      fetchClip:(sentence,index,signal)=>{
        if(session.recovery){
          // Validate the entire saved set before playing any part of it.
          // The queue still owns cancellation, pause, rate and highlighting.
          session.recovery.clips??=(async()=>{
            const clips=[];
            for(const row of session.sentences){
              if(speakReader!==session||disposed)throw new Error('stopped');
              clips.push(await savedReadClip(session,row));
            }
            return clips;
          })();
          return session.recovery.clips.then(clips=>clips[index]);
        }
        const probe=session.probe;
        if(probe){
          return probe.then(saved=>{
            if(signal.aborted||speakReader!==session||disposed)throw Object.assign(new Error('stopped'),{code:'stopped'});
            // The whole visible set is on this phone: take that plan before anything has sounded. A pause stays paused;
            // a stopped or superseded queue never restarts.
            if(saved&&index===0&&saved!==session.sentences){
              session.probe=null;
              session.sentences=saved;
              const paused=session.queue.state==='paused';
              session.queue.start(saved,0);
              if(paused)session.queue.pause();
              return;
            }
            if(index===0)session.probe=null;
            return session.request(index,signal,()=>speakClip(session.voiceKey,sentence,session.profile,{keep:true,signal}));
          });
        }
        return session.request(index,signal,()=>speakClip(session.voiceKey,sentence,session.profile,{keep:true,signal}));
      },
      player:queuePlayer(()=>session),
      onSentence:index=>{
        if(speakReader!==session||index>=0&&index!==session.queue.index)return;
        session.lit=index>=0?index:null;
        if(index<0){showSpeaking(null);return;}
        session.played=true;
        const item=session.sentences[index],host=readHost(session,item);
        if(item&&host?.isConnected)showSpeaking(rangeFor(host,item.start,item.end),host);
      },
      onState:(state,code)=>{
        if(state==='error'&&speakReader===session&&readFailure({kept:session.kept,played:session.played,cardClip:session.face==='back'})==='clip'){keptReadFailed(session,code);return;}
        paintSpeakReader(session,state,code);
      },
    });
    session.queue=queue;
    queue.setRate(speakRate);
    speakReader=session;paintSharedAudioStatus(c);
  }
  async function savedReadClip(session,item){
    const input=speechInputFor(item.text,session.profile);
    const reply=await win.nihongoSpeak.local(session.voiceKey,input).catch(()=>null);
    if(!reply?.ok||reply.cache!=='local'||!(reply.rawBytes instanceof Uint8Array)||!reply.rawBytes.length)
      throw Object.assign(new Error(item.originalError),{code:item.originalError});
    const clip={bytes:reply.rawBytes,contentType:reply.contentType};
    clipOrigins.set(clip,{voiceKey:session.voiceKey,input,key:null});
    return clip;
  }
  // A cold device index has no synchronous has() hints, but the complete older sentence set may still be on the phone.
  // Check that exact set locally, through the bridge's bounded local reads, before asking for the grouped whole passage.
  // No credential, network or unbounded ready() wait is involved; the queue owns pause, stop and cancellation.
  function probeSavedPassage(session,items){
    return (async()=>{
      for(const row of items){
        if(row.part!=='passage')continue;
        if(speakReader!==session||disposed)return null;
        const reply=await win.nihongoSpeak.local(session.voiceKey,speechInputFor(row.text,session.profile)).catch(()=>null);
        if(!reply?.ok||reply.cache!=='local'||!(reply.rawBytes instanceof Uint8Array)||!reply.rawBytes.length)return null;
      }
      return items;
    })();
  }
  // The paired web card's press: a warm has() may predate another connection's restore or eviction. A bounded fresh
  // device read is the durable evidence, so check the exact visible passage set (and its headword) before committing to
  // it, then the one grouped whole recording before asking for it. A fresh read that misses may still find the exact row
  // in the bridge's local bytes (another connection evicted it, but this session can play it now); that proves immediate
  // playback only, never offline readiness. The fresh reads also correct the store's hints for the ordinary local reads
  // that follow. No credential, network or unbounded wait is involved.
  function freshSavedPassage(session,complete,grouped){
    const bridge=win.nihongoSpeak;
    const verify=async row=>{
      const input=speechInputFor(row.text,session.profile);
      try{if(await bridge.verifyCached(session.voiceKey,input))return true;}catch{}
      try{
        if(typeof bridge?.local!=='function')return false;
        const reply=await bridge.local(session.voiceKey,input);
        return !!reply?.ok&&reply.cache==='local'&&reply.rawBytes instanceof Uint8Array&&reply.rawBytes.length>0;
      }catch{return false;}
    };
    const live=()=>speakReader===session&&!disposed;
    return (async()=>{
      for(const row of complete){
        if(row.part!=='word')continue;
        if(!live())return null;
        await verify(row);
        if(!live())return null;
      }
      let kept=true;
      for(const row of complete){
        if(row.part!=='passage'||row.whole)continue;
        if(!live())return null;
        if(!await verify(row)){kept=false;break;}
        if(!live())return null;
      }
      if(kept)return complete;
      if(!grouped)return null;
      for(const row of grouped){
        if(!row.whole)continue;
        if(!live())return null;
        if(!await verify(row)&&bunkiStudy)return null;
        if(!live())return null;
      }
      return grouped;
    })();
  }
  function prepareSavedRead(session){
    if(bunkiStudy){
      // Read each visible sentence. A complete older vocabulary recording can
      // still answer a press if a bounded local check actually finds it.
      session.sentences=session.originalItems;
      const grouped=current.entry.contractId==='vocabulary.read.v1'
        ?wholePassagePlan(current.entry,session,win.nihongoSpeak):null;
      session.probe=typeof win.nihongoSpeak?.verifyCached==='function'
        ?freshSavedPassage(session,session.originalItems,grouped):null;
      return;
    }
    session.sentences=recordingPlan(current.entry,session,win.nihongoSpeak);
    const complete=savedPassagePlan(current.entry,session,win.nihongoSpeak);
    const grouped=complete?wholePassagePlan(current.entry,session,win.nihongoSpeak):null;
    if(typeof win.nihongoSpeak?.verifyCached==='function'){
      // The exact visible set, grouped or not: a one-sentence passage, a word-only face and an excerpt are explicit
      // presses too, so the same bounded fresh device read corrects the index before any of them reaches speech.
      session.probe=freshSavedPassage(session,complete??session.originalItems,grouped);
    }else{
      const saved=session.sentences.some(row=>row.whole)?complete:null;
      session.probe=saved?probeSavedPassage(session,saved):null;
    }
  }
  // kept (fix round 1, F3): free text cannot be asked of the network now; the read asks the bridge, which answers from
  // the device's kept clips, and goes on to the card's whole clip if nothing of it is kept.
  function startCardRead(session,{kept=false}={}){
    oneVoice.claim('reading');stopSpeakSelection();stopSpeakBlocks();stopWordSpeech();
    session.turn=null;session.kept=kept&&!manualPassage;session.played=false;session.recovery=null;
    if(manualPassage)session.sentences=session.originalItems;
    else if(session.recording)session.sentences=session.recording.items;
    else prepareSavedRead(session);
    session.request=openingSentence({serial:manualPassage});
    session.queue.setRate(speakRate);primeSpeakPlayer();session.queue.start(session.sentences,0);
  }
  // C1 (lead, 2026-11-12, the owner: "the only thing that should stop that is hitting the pause button itself"): a tap
  // pauses the read where it is (a speaker he pressed meanwhile no longer hands it back); the next tap takes it up again
  // at the same sentence, and nothing else sounds over it.
  function pauseCardRead(session){
    session.turn=null;if(session.queue.state!=='paused')session.queue.pause();paintCardAudio();speechLight.redraw();
  }
  function resumeCardRead(session){
    oneVoice.claim('reading');stopSpeakSelection();stopSpeakBlocks();stopWordSpeech();
    session.turn=null;session.queue.setRate(speakRate);primeSpeakPlayer();session.queue.resume();paintCardAudio();speechLight.redraw();
  }
  // N7 fix 3 (the lead): the platform's play and pause (the lock screen, Control Center, the earphones) are his press, and
  // they are offered only while his press can pause or resume something on the card: the read (going or paused) or the
  // card's whole clip (sounding, or held where it is). Both play in the page itself: the read through the one <audio>
  // element, the clip through the page's AudioContext (the Mac's native bridge only hands over bytes). The one-word
  // controls, the text-block speakers, 読む, the ear, the pack player and the trial are stopped by a press, never paused:
  // they offer nothing. Ended, stopped, failed, another card or another screen: nothing is offered.
  function mediaHolding(){
    if(disposed||screen!=='study'||!current?.entry)return null;
    const c=current,clip=!!c.revealed&&cardSpeakOwner===c&&c.speakPlaying&&!!cardSpeakSource;
    if(clip&&c.speakHeld)return {key:'clip#'+cardSpeakPlayGeneration,state:'paused',play:()=>resumeCardClip(c)};
    const session=cardReader(c),read=readOf(session);
    if(read==='going')return {key:'read#'+session.id,state:'playing',pause:()=>pauseCardRead(session)};
    if(read==='paused')return {key:'read#'+session.id,state:'paused',play:()=>resumeCardRead(session)};
    if(clip)return {key:'clip#'+cardSpeakPlayGeneration,state:'playing',pause:()=>holdCardClip(c)};
    return null;
  }
  function syncMediaSession(){
    const held=mediaHolding();
    if(!held){mediaLink.clear();return;}
    const {key,state}=held;
    mediaLink.show({key,state,title:VOICE_MEDIA.title,artist:sharedAudioText(...VOICE_MEDIA.artist),play:()=>mediaAction('play',key),pause:()=>mediaAction('pause',key)});
  }
  // A start from outside was paused again at once (speech-player.mjs), or the platform's pause silenced the page (fix 3b).
  // WebKit moves the media session's state with its element by itself (to 'playing' some milliseconds after an outside
  // start, about 20 in the lane's WebKit) and leaves it there: the page puts it back to what it holds, now and a few times
  // over the next second.
  // N7 fix 4: the timers are kept, so dispose() clears them (what the app makes, the app takes away).
  const OUTSIDE_SETTLE_MS=[60,300,1200],settleTimers=new Set();
  function settleMediaState(){
    if(disposed)return;
    syncMediaSession();mediaLink.settle();
    for(const ms of OUTSIDE_SETTLE_MS){const id=win.setTimeout(()=>{settleTimers.delete(id);if(!disposed)mediaLink.settle();},ms);settleTimers.add(id);}
  }
  function outsideStartPaused(){settleMediaState();}
  // The platform's play is his press: what his press would do now, for the same holding only; a play that arrives when
  // nothing can be resumed does nothing. Fix 3b (the lead, P): the platform's pause is silence now (platformPause).
  function mediaAction(action,key){
    if(action==='pause'){platformPause();return;}
    if(updateBoundary?.held)return;
    const held=mediaHolding();
    if(held?.key===key)held.play?.();
  }
  // N7 fix 3b (the lead, P): the platform's pause means silence now. Whatever the page is sounding stops at once: the
  // card's read is paused, or stays paused, at its place (first, so a speaker's ending does not hand the read back); the
  // card's whole clip is held where it is, or stopped if it has not started sounding yet; a one-shot sound that has the
  // read's turn or sounds over the paused read (a word's speaker, the selection's reader and the ear, which speaks through
  // it, the question side's word, a text block's speaker, the pack player) is stopped and is not played again. The state
  // then reads 'paused' for as long as something is held; the play handler resumes it. His own press and P are unchanged.
  function platformPause(){
    if(disposed)return;
    const c=current,session=c?.entry&&speakReader?.cardKey===c.entry.taskKey?speakReader:null;
    if(session&&readOf(session)==='going')pauseCardRead(session);
    if(c&&cardSpeakOwner===c&&c.speakPlaying&&!c.speakHeld){if(cardSpeakSource)holdCardClip(c);else stopCardSpeak();}
    if(wordSpeech)stopWordSpeech();
    if(selectionSpeech)stopSpeakSelection();
    if(blockSpeech)stopSpeakBlocks();
    if(sharedAudioDeclared&&c?.audioPlaying){stopTrialAudio();syncSharedAudioDom(c);}
    paintCardAudio();settleMediaState();
  }
  // The platform's pause on the whole clip holds it where it is, as a context stopped from outside does: the control shows
  // paused and the client suspends the context (its own suspend, so his next press wins any race); the play handler or his
  // press takes it up again from the same place (resumeCardClip).
  function holdCardClip(c){
    const context=cardSpeakContext;
    if(!context||cardSpeakOwner!==c||!c.speakPlaying||c.speakHeld||!cardSpeakSource)return;
    c.speakHeld=true;cardClipResume=null;paintCardAudio();
    suspendHeldCardContext(context,c);
  }
  // F3: the read tried from kept clips was not answered at its first item: the card's whole clip, else the one line.
  function keptReadFailed(session,code){
    const c=current;
    if(disposed||screen!=='study'||!c?.revealed||c.entry.taskKey!==session.cardKey){paintCardAudio();return;}
    session.kept=false;
    // The first item the kept read asks can be the missing headword, while the answer passage is kept whole or as its
    // older sentence clips. Try that saved read before the card's whole clip; when there is no approved local option
    // the whole clip still answers, as it did.
    if(recoverSavedRead(session,code))return;
    if(readFailure({kept:true,played:false,cardClip:answerClip(c).ready})==='clip'){if(sharedAudioDeclared)playSharedAudio(c);else playCardSpeak(c);return;}
    cardSpeakFailure(typeof code==='string'?code:'speak-failed',false);paintCardAudio();
  }
  // N8 (replaces N6-3 and its fix round 1, F1): the question side's control stands on every card that has a question-side
  // read, wherever speech is set up on this device, online or not, and is the card's read (syncSpeakReader): one press
  // reads the face as it prints it, the next pauses, the one after takes it up again at the same place; the paths are the
  // answer side's. A matching saved vocabulary passage can stand in if the first sentence fails. Its
  // light is on the sentence being read. Nothing speaks there by itself; showing the answer ends it (reveal).
  function frontReadable(c=current){
    return !!c?.entry&&!c.revealed&&!silentFront(c)&&(recordedOnly||(manualPassage||dynamicSpeechAvailable())&&!!sharedAudioGuid(c.entry)&&!!cardFrontRead(c.entry));
  }
  function pressFrontAudio(c=current){
    if(silentFront(c))return;
    if(updateBoundary?.held||disposed||screen!=='study'||!c||c!==current||c.revealed)return;
    const session=cardReader(c);
    // N7: the true cause, not "could not fetch": no bridge (C1), no new sentences (C16), or nothing printed to say (C14).
    if(!session&&!recordedOnly){const [ja,en]=voiceLine(!sharedAudioSpeakAvailable()?'not-paired':dynamicSpeech==='off'?'not-in-release':'nothing-to-say');speechLine(ja,en);return;}
    readerPress(session,answerAudioPress({path:answerAudioPath({freeText:freeText(),reader:true}),read:readOf(session)}));
  }
  // What a press does to the card's read, on either face.
  function readerPress(session,press){
    if(press==='pause-read'){pauseCardRead(session);return true;}
    if(press==='resume-read'){resumeCardRead(session);return true;}
    const recording=recordedOnly?recordedRead(session,win.nihongoSpeak):null;
    if(recording){
      if(session)session.recording=recording;
      if(!recording.items.length){speechLine(...voiceLine('recording-missing'));paintCardAudio();return true;}
      press='start-read';
    }
    if(press==='start-read'||press==='start-kept'){startCardRead(session,{kept:press==='start-kept'});paintCardAudio();return true;}
    return false;
  }
  // N6-2/N6-2b and fix round 1 (F3, C1): one tap (or P) on the answer side. The path is chosen before anything starts:
  // online and allowed, the read; otherwise the read from the device's kept clips, then the card's whole clip, then one
  // plain line. A tap while it reads pauses it, the next takes it up again; a tap during the automatic reveal clip ends
  // that clip and starts the read from the top. The whole clip keeps stop and restart, as P did before.
  // The same on every mount: on the speak bridge the card's clip is its kept whole-passage clip; with audio packs (the
  // Mac's QA mount) it is the pack player P was there.
  function answerClip(c){
    return sharedAudioDeclared?{ready:c.audioResult?.status==='ready',playing:!!c.audioPlaying,auto:false,held:false}:{ready:cardSpeakReady(c),playing:!!c.speakPlaying,auto:!!c.speakAuto,held:!!c.speakPlaying&&!!c.speakHeld};
  }
  function pressAnswerAudio(c=current){
    if(updateBoundary?.held||disposed||screen!=='study'||!c||c!==current||!c.revealed)return;
    if(!cardSpeakBridge&&!sharedAudioDeclared){playTrialAudio(c);return;}
    if(bunkiStudy){
      // A deliberate press wins even if a local-only reveal read has yet to miss.
      if(revealSpeak.read()?.settled)revealSpeak.cancel();
      else revealSpeak.forget(c);
    }
    const session=cardReader(c),clip=answerClip(c);
    const path=answerAudioPath({freeText:freeText(),reader:!!session,cardClip:clip.ready});
    const press=answerAudioPress({path,read:readOf(session),clipPlaying:clip.playing,clipAuto:clip.auto,clipHeld:clip.held});
    if(press==='resume-clip'){resumeCardClip(c);return;}
    if(readerPress(session,press))return;
    if(press==='stop-clip'){if(sharedAudioDeclared){stopTrialAudio();syncSharedAudioDom(c);}else stopCardSpeak();return;}
    if(press==='play-clip'){if(sharedAudioDeclared)playSharedAudio(c);else playCardSpeak(c);return;}
    const [ja,en]=sharedAudioDeclared?sharedAudioStatusCopy(c.audioStatus??'preparing'):!online()?SPEAK_OFFLINE_LINE:voiceLine(dynamicSpeech==='off'?'not-in-release':'nothing-to-say');
    speechLine(ja,en);
  }
  // The one mark (N6-5): a hairline speaker in the ink of the bar, no emoji and no box; the accent only while it speaks.
  const SVG_NS='http://www.w3.org/2000/svg';
  // Fix round 1, C1: three states told apart by shape as well as colour (app.css): at rest the outline speaker and its
  // waves; speaking the speaker filled; paused two bars in place of the waves.
  function speakerGlyph(){
    const svg=document.createElementNS(SVG_NS,'svg');svg.setAttribute('class','card-audio-glyph');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
    for(const [d,part] of [['M4.5 9.5h3l4.5-4v13l-4.5-4h-3z','body'],['M15.2 9.2a4 4 0 0 1 0 5.6','wave'],['M17.8 6.6a7.6 7.6 0 0 1 0 10.8','wave'],['M16 8.5v7','pause'],['M19.5 8.5v7','pause']]){const path=document.createElementNS(SVG_NS,'path');path.setAttribute('d',d);path.setAttribute('class','card-audio-'+part);svg.append(path);}
    return svg;
  }
  function speakWordButton(entry,target,c=current){
    if(!dynamicSpeechAvailable()||!entry)return null;
    const profile=speakProfile(c);
    let text;
    try{text=normaliseSpeechText(entry.term);}catch{return null;}
    if(!text||!profile)return null;
    const guid=sharedAudioGuid(target);
    let voiceKey;
    if(target&&guid)voiceKey='card:'+guid;
    else try{voiceKey=voiceKeyFor('word',text);}catch{return null;}
    const ownerAttempt=c?.attempt;
    let node=null;
    const name=state=>sharedAudioText(...(['loading','playing'].includes(state)?VOICE_WORDS.stop:VOICE_WORDS.listen));
    node=button(speakerGlyph(),()=>{
      if(updateBoundary?.held||disposed||!node.isConnected||node.closest?.('[inert]')||screen!=='study'||c!==current||!c?.revealed||c.attempt!==ownerAttempt)return;
      clearVoiceWhy();
      // N7: a one-word control while it speaks says Stop, and a press stops it.
      if(wordSpeech?.node===node&&['loading','playing'].includes(wordSpeech.queue.state)){stopWordSpeech();return;}
      const readerTurn=yieldReader(reason=>{if(wordSpeech===session){session.timedOut=reason;stopWordSpeech();}});
      stopSpeakSelection();stopSpeakBlocks();stopWordSpeech();
      const session={voiceKey,profile,node,queue:null,timedOut:null};
      const queue=createSpeechQueue({
        fetchClip:(sentence,index,signal)=>speakClip(session.voiceKey,sentence,session.profile,{signal}),
        player:queuePlayer(),
        prefetch:0,
        gapMs:0,
        onState:(state,code)=>{
          // N7 fix 1: held (its start refused, a pause from outside): it rests, the read it held stays paused, a refusal
          // says why beside it (C10). The clip stays kept, so the next press plays it with no new request.
          if(state==='paused'){readerTurn.hold();if(wordSpeech===session)stopWordSpeech();if(code&&session.node?.isConnected)showVoiceWhy(session.node,code);return;}
          if(state==='playing')readerTurn.sounding();if(['done','stopped','error'].includes(state))readerTurn();
          if(!session.node?.isConnected)return;
          session.node.setAttribute('aria-busy',String(state==='loading'||state==='playing'));
          session.node.setAttribute('aria-label',name(state));session.node.title=name(state);
          // N7 (rule 6): a failure, or the turn's 20 s limit, says why beside the speaker.
          if(state==='error')showVoiceWhy(session.node,code);
          else if(state==='stopped'&&session.timedOut){const reason=session.timedOut;session.timedOut=null;showVoiceWhy(session.node,reason);}
        },
      });
      session.queue=queue;
      queue.setRate(speakRate);
      oneVoice.claim('reading');wordSpeech=session;
      primeSpeakPlayer();queue.start([{text}],0);
    },{class:'quiet speak-word card-audio','data-speak-word':'','aria-label':name('idle'),title:name('idle')});
    return node;
  }
  function sharedAudioOnDemand(c=current){
    if(!c?.entry||!sharedAudioSpeakAvailable())return [];
    const profileId=sharedAudioProfileChoice(c);
    const profile=(sharedAudioRoot?.profiles??[]).find(row=>row.id===profileId)?.profile;
    const guid=sharedAudioGuid(c.entry);
    if(!profile||!guid)return [];
    const sources=sharedAudioSource(c)?.sourceFields??[];
    const plans=[];
    for(const fieldId of sharedAudioSelectedFields(c)){
      const source=sources.find(field=>field.fieldId===fieldId);
      if(!source||typeof source.text!=='string'||source.language!=='ja')continue;
      // The pure planner only knows the headword and Japanese passage fields;
      // other selected fields stay on the release path.
      const planField=fieldId==='term'?'term':'passage';
      const card={guid,term:source.text,passage:{ja:source.text}};
      try{
        const plan=planOnDemandSpeech(card,planField,profile);
        plans.push(Object.freeze({fieldId,cardGuid:plan.cardGuid,speechInput:plan.speechInput}));
      }catch{/* Unsupported or English-only fields keep their release status. */}
    }
    return plans;
  }
  function sharedAudioSelection(c=current){
    return {
      taskKey:c.entry.taskKey,
      contentRevision:c.attempt.contentRevision,
      audioContentRevision:sharedAudioRevision(c),
      contentRelease:platform.audio?.release?.contentRelease??null,
      fields:sharedAudioSelectedFields(c),
      profileId:sharedAudioProfileChoice(c),
      supportedReadingId:null,
      face:c.revealed?'answer':'front',
      sourceFields:sharedAudioSource(c)?.sourceFields??[],
      onDemand:sharedAudioOnDemand(c),
    };
  }
  const sharedAudioText=(ja,en)=>interfaceLanguage==='en'?en:interfaceLanguage==='both'?`${ja} / ${en}`:ja;
  // N7 fix 3b (F1, the lead: the line follows its fact for as long as it is shown). The one fact the pack panel's line
  // needs: a tap on the answer side reaches a voice another way, through this card's read (the speak bridge, or the
  // device's kept clips). While the panel is up it changes only when the read is made or ends, and both draw the line
  // again through paintSharedAudioStatus (syncSpeakReader, stopSpeakReader), whatever ended the read: dynamic speech
  // switched off by any speaker's refusal (markDynamicSpeechOff), another card, leaving the screen. The speak bridge
  // cannot arrive or go while a page lives: each shell defines it before the app's scripts, frozen, non-writable and
  // non-configurable. The end of the pairing, a day's budget used or going offline leave the read in place: both bridges
  // answer from the device's kept clips before anything else, so a tap still tries, and C10 holds.
  function answerOtherWay(c=current){return !!c?.entry&&dynamicSpeechAvailable()&&speakReader?.cardKey===c.entry.taskKey;}
  function paintSharedAudioStatus(c=current){
    if(disposed||!sharedAudioDeclared||screen!=='study'||!c||c!==current||!c.revealed)return;
    const status=main.querySelector('[data-study-audio-panel] [data-study-audio-status]');
    if(status)sharedAudioStatusInto(status,c);
  }
  // N7 fix 1: the Mac pack mount's statuses take their words from the one vocabulary: the waiting words while it loads,
  // the ruled line of its cause when it failed (voice-lines.mjs voiceStatusLine). Fix 3 (F): the one fact the module needs
  // to choose a true line (answerOtherWay). A pack that failed its integrity check is not read again by a tap.
  function sharedAudioStatusCopy(code,c=current){
    if(SPEAK_ERRORS.has(code))return describeSpeakError(code);
    return voiceStatusLine(code,{otherWay:answerOtherWay(c)});
  }
  function sharedAudioStatusInto(node,c=current){
    const code=c?.audioStatus??'preparing';
    if(code==='ready'||code==='cancelled'||code==='face-hidden'||(code==='offline-missing'&&sharedAudioSpeakAvailable())){node.hidden=true;renderInterfacePair(node,'','',interfaceLanguage);return;}
    const [ja,en]=sharedAudioStatusCopy(code,c);node.hidden=false;renderInterfacePair(node,ja,en,interfaceLanguage);
  }
  function sharedAudioDefaultLabel(c=current){
    const fields=sharedAudioDefaultFields(c).map(fieldId=>sharedAudioFieldLabels(fieldId,c));
    const ja=fields.length?fields.map(labels=>labels[0]).join(' · '):'—';
    const en=fields.length?fields.map(labels=>labels[1]).join(' · '):'—';
    return sharedAudioText(`既定（${ja}）`,`Default (${en})`);
  }
  function sharedAudioFieldLabels(fieldId,c=current){
    if(fieldId==='meaning'&&c?.entry?.manual===true)return ['意味','Meaning'];
    const labels={term:['単語','Word'],reading:['読み','Reading'],ja:['例文（日本語）','Example (Japanese)'],
      defJa:['定義（日本語）','Definition (Japanese)'],meaning:['意味（英語）','Meaning (English)'],
      note:['補足','Notes'],en:['例文（英語）','Example (English)'],pattern:['文型','Pattern'],
      formation:['接続','Formation'],nuance:['ニュアンス','Nuance']};
    if(Object.hasOwn(labels,fieldId))return labels[fieldId];
    const example=/^examples\[(\d+)\]\.(ja|en)$/.exec(fieldId);
    if(example){
      const number=Number(example[1])+1,japanese=example[2]==='ja';
      return [`例文${number}（${japanese?'日本語':'英語'}）`,`Example ${number} (${japanese?'Japanese':'English'})`];
    }
    const collocation=/^collocations\[(\d+)\]$/.exec(fieldId);
    if(collocation)return [`連語${Number(collocation[1])+1}`,`Collocation ${Number(collocation[1])+1}`];
    const reference=/^relatedReferences\[(\d+)\]\.text$/.exec(fieldId);
    if(reference)return [`関連項目${Number(reference[1])+1}`,`Related reference ${Number(reference[1])+1}`];
    return ['項目','Field'];
  }
  function fillSharedAudioProfiles(select,c=current){
    select.replaceChildren();
    if(!sharedAudioRoot){
      select.append(h('option',{value:''},sharedAudioText('読み込み中…','Loading…')));
      select.disabled=true;return;
    }
    const profiles=sharedAudioRoot.profiles??[],defaultId=sharedAudioRoot.defaultProfileId??null;
    if(defaultId===null||profiles.length===0)select.append(h('option',{value:''},sharedAudioText('未割り当て','Unassigned')));
    for(const profile of profiles)select.append(h('option',{value:profile.id},profile.id));
    const selected=sharedAudioProfileChoice(c);
    select.value=selected??'';
    select.disabled=false;
  }
  function sharedAudioPanel(c=current){
    const fields=studyAudioSourceFields(c.entry);
    const fieldSelect=h('select',{'aria-label':sharedAudioText('音声の項目','Audio field'),'data-study-audio-field':'',
      onchange:event=>changeSharedAudioChoice(c,{fieldId:event.currentTarget.value})});
    fieldSelect.append(h('option',{value:'default'},sharedAudioDefaultLabel(c)));
    for(const field of fields)fieldSelect.append(h('option',{value:field.fieldId},sharedAudioText(...sharedAudioFieldLabels(field.fieldId,c))));
    const choice=sharedAudioFieldChoice(c);
    fieldSelect.value=choice==='default'||fields.some(field=>field.fieldId===choice)?choice:'default';
    const profileSelect=h('select',{'aria-label':sharedAudioText('音声プロファイル','Audio profile'),'data-study-audio-profile':'',
      onchange:event=>changeSharedAudioChoice(c,{profileId:event.currentTarget.value===''?null:event.currentTarget.value})});
    fillSharedAudioProfiles(profileSelect,c);
    const status=h('p',{class:'secondary','data-study-audio-status':'',role:'status'});
    sharedAudioStatusInto(status,c);
    return h('div',{class:'study-audio-panel','data-study-audio-panel':''},
      h('details',{class:'fold','data-study-audio-options':''},
        copy('summary','音声オプション','Audio options'),
        h('div',{class:'study-audio-fields'},h('label',{},copy('span','項目','Field'),fieldSelect),h('label',{},copy('span','プロファイル','Profile'),profileSelect))),
      status);
  }
  function syncSharedAudioPanel(c=current,panel=null){
    panel??=main.querySelector('[data-study-audio-panel]');if(!panel)return;
    const fieldSelect=panel.querySelector('[data-study-audio-field]');
    if(fieldSelect){
      const fields=studyAudioSourceFields(c.entry),choice=sharedAudioFieldChoice(c);
      fieldSelect.value=choice==='default'||fields.some(field=>field.fieldId===choice)?choice:'default';
    }
    const profileSelect=panel.querySelector('[data-study-audio-profile]');if(profileSelect)fillSharedAudioProfiles(profileSelect,c);
    paintSharedAudioStatus(c);
  }
  function stopTrialAudio(){
    clearSpeechToast();
    stopCardSpeak();
    stopSharedAudioRoot();
    trialAudioPlaybackGeneration++;
    trialAudio?.stop();
    studyAudio?.stop();
    sharedAudioOwner=null;
    const c=current;
    if(c){
      c.audioSourceController?.abort();c.audioSourceController=null;c.audioSourcePromise=null;
      c.audioPlaying=false;
      c.audioPlayGeneration=(c.audioPlayGeneration??0)+1;
      c.audioGeneration=(c.audioGeneration??0)+1;
      c.audioPromise=null;
    }
  }
  function audioDownloadsBlocked(){
    return ['paused','disposed'].includes(platform.audioDownloads?.read().state);
  }
  function invalidateDownloadedAudio(){
    stopTrialAudio();
    for(const c of [current,parkedStudy?.current]){
      if(!c)continue;
      c.audioGeneration=(c.audioGeneration??0)+1;
      c.audioResult=null;c.audioResolverKey=null;c.audioPromise=null;c.audioStatus='preparation-failed';
    }
    syncSharedAudioDom();
  }
  function retryDownloadedAudio(){
    if(!sharedAudioDeclared)return;
    stopSharedAudioRoot();
    if(['offline','integrity'].includes(sharedAudioRootState))sharedAudioRootState='idle';
    for(const c of [current,parkedStudy?.current]){
      if(!c)continue;
      const failed=['offline-missing','integrity-invalid','preparation-failed','cancelled'].includes(c.audioStatus);
      const resolving=c.audioResult?.status!=='ready'&&(c.audioPromise||c.audioSourcePromise);
      if(!failed&&!resolving)continue;
      if(c===current&&sharedAudioOwner===c){studyAudio?.stop();sharedAudioOwner=null;}
      c.audioSourceController?.abort();c.audioSourceController=null;c.audioSourcePromise=null;
      c.audioGeneration=(c.audioGeneration??0)+1;
      c.audioResult=null;c.audioResolverKey=null;c.audioPromise=null;c.audioStatus='preparing';
    }
  }
  function trialAudioMember(c=current){return !!trialAudio&&!!c?.entry?.noteGuid&&trialAudio.has(c.entry.noteGuid);}
  function trialAudioReady(c=current){return !!trialAudio&&!!c?.revealed&&trialAudioMember(c);}
  function trialAudioLabel(active=false,c=current){
    // N7: the ruled state words; a chosen field is named after the word, and the trial keeps its "Kore" mark.
    const [listenJa,listenEn]=withKey(VOICE_WORDS.listen),[stopJa,stopEn]=withKey(VOICE_WORDS.stop);
    if(sharedAudioDeclared&&!active&&sharedAudioFieldChoice(c)!=='default'){
      const [ja,en]=sharedAudioFieldLabels(sharedAudioFieldChoice(c),c);
      return sharedAudioText(`${VOICE_WORDS.listen[0]}：${ja}（P）`,`${VOICE_WORDS.listen[1]}: ${en} (P)`);
    }
    const [ja,en]=sharedAudioDeclared
      ?active?[stopJa,stopEn]:[listenJa,listenEn]
      :active?[`Kore 試聴：${stopJa}`,`Kore trial: ${stopEn}`]:[`Kore 試聴：${listenJa}`,`Kore trial: ${listenEn}`];
    return sharedAudioText(ja,en);
  }
  function trialAudioButton(card=current){
    const c=card,shared=sharedAudioDeclared,bridge=!!cardSpeakBridge,playing=shared?!!c?.audioPlaying:bridge?!!c?.speakPlaying:false,ready=shared?c?.audioResult?.status==='ready':bridge?cardSpeakReady(c):false;
    const label=bridge?cardSpeakLabel(playing&&!c?.speakAuto):trialAudioLabel(playing,c);
    const target=bridge?cardSpeakTarget(c.entry):null;
    return button(speakerGlyph(),event=>{
      event.preventDefault();event.stopPropagation();
      if(shared||bridge)pressAnswerAudio(c);else playTrialAudio(c,event.currentTarget);
      focusStudyCard();
    },{class:'quiet study-icon card-audio','aria-label':label,title:label,'data-trial-audio':'','data-card-audio':'answer','aria-busy':bridge?String(playing):'false',...(shared?{'data-study-audio':'',disabled:!(ready||playing)}:bridge&&target?{'data-speak-field':target.field}:{})});
  }
  // N8: the question side's control (the same mark), on every card with a question-side read where speech is set up.
  function frontAudioButton(c){
    return button(speakerGlyph(),event=>{
      event.preventDefault();event.stopPropagation();pressFrontAudio(c);focusStudyCard();
    },{class:'quiet study-icon card-audio','data-trial-audio':'','data-card-audio':'front','aria-busy':'false'});
  }
  // The one control's look and words, from whatever it drives now: the read (either face) or the card's kept clip.
  // Fix round 1, C1: data-audio-mode is rest, speaking or paused (the glyph's shape follows it); the label says what a
  // press will do. N8: the question side's control is the read's, with no clip.
  const NO_CLIP=Object.freeze({ready:false,playing:false,auto:false,held:false});
  function paintCardAudio(){
    syncMediaSession();
    if(disposed||screen!=='study')return;
    const control=main.querySelector('[data-card-audio]'),c=current;if(!control||!c)return;
    let label,busy,state='idle',mode='rest';
    const front=control.dataset.cardAudio==='front';
    if(front||cardSpeakBridge||sharedAudioDeclared){
      const session=cardReader(c),read=readOf(session),clip=front?NO_CLIP:answerClip(c);
      const path=answerAudioPath({freeText:freeText(),reader:!!session,cardClip:clip.ready});
      const clipLabel=active=>sharedAudioDeclared?trialAudioLabel(active,c):cardSpeakLabel(active);
      const readLabel=()=>sharedAudioText(...withKey(VOICE_WORDS.listen));
      mode=answerAudioMode({read,clipPlaying:clip.playing,clipHeld:clip.held});
      if(clip.held){state='paused';busy=false;label=sharedAudioText(...withKey(VOICE_WORDS.resume));}
      else if(read==='going'){state=readState(session);busy=true;label=sharedAudioText(...withKey(VOICE_WORDS.pause));}
      else if(read==='paused'){state='paused';busy=false;label=sharedAudioText(...withKey(VOICE_WORDS.resume));}
      else if(clip.playing){busy=true;state='clip';label=clip.auto&&['read','kept'].includes(path)?readLabel():clipLabel(!clip.auto);}
      else{busy=false;state=session?readState(session):'idle';label=front||['read','kept'].includes(path)?readLabel():clipLabel(false);}
      if(recordedOnly){
        const coverage=(session?.recording??recordedRead(session,win.nihongoSpeak)).state;
        const summary=RECORDING_SUMMARY[coverage];
        control.dataset.recordingState=coverage;
        renderInterfacePair(main.querySelector('[data-recording-summary]'),...summary,interfaceLanguage,{inline:true});
        label+=' · '+sharedAudioText(...summary);
      }
      if(session)control.dataset.readSession=String(session.id);else delete control.dataset.readSession;
      control.toggleAttribute('data-speak-turn',!!session?.turn);
      if(front)control.dataset.frontKind=session?.kind??'none';
      else if(sharedAudioDeclared)control.disabled=!(read!=='idle'||clip.playing||path!=='line');
    }else return;
    control.dataset.speakState=state;control.dataset.audioMode=mode;
    control.setAttribute('aria-label',label);control.title=label;control.setAttribute('aria-busy',String(!!busy));
  }
  function syncTrialAudioControl(){
    if(disposed)return;
    if(cardSpeakBridge){paintCardAudio();return;}
    if(sharedAudioDeclared){syncSharedAudioCurrent();return;}
    if(screen!=='study'||!current)return;
    const actions=main.querySelector('.study-actions');if(!actions)return;
    const existing=actions.querySelector('[data-trial-audio]');
    if(!trialAudioReady(current)){existing?.remove();return;}
    if(existing)return;
    const node=trialAudioButton(current),remaining=actions.querySelector('.study-remaining');
    if(remaining)actions.insertBefore(node,remaining);else actions.prepend(node);
  }
  function trialAudioFailure(){
    const [ja,en]=voiceLine('decode');
    speechLine(ja,en);
  }
  function playTrialAudio(card=current,control=null){
    const c=card;
    if(disposed||screen!=='study'||!c||c!==current||!c.revealed||!trialAudioMember(c))return;
    const live=main.querySelector('[data-trial-audio]');
    if(control&&control!==live)return;
    control=live;
    const generation=++trialAudioPlaybackGeneration;
    control?.setAttribute('aria-busy','true');
    trialAudio.play(c.entry.noteGuid).catch(()=>{if(generation===trialAudioPlaybackGeneration&&!disposed&&screen==='study'&&c===current&&trialAudioReady(c))trialAudioFailure();})
      .finally(()=>{if(generation===trialAudioPlaybackGeneration&&!disposed&&screen==='study'&&c===current&&c.revealed&&control?.isConnected&&control===main.querySelector('[data-trial-audio]'))control.setAttribute('aria-busy','false');});
  }
  function cardSpeakSpeakable(c){
    return wholeCardSpeech&&!!c?.entry&&!(bunkiStudy&&c.entry.module==='grammar')&&!!cardSpeakTarget(c.entry)&&!!sharedAudioGuid(c.entry)&&(cardSpeakAllowlisted(c.entry)||dynamicSpeech!=='off');
  }
  function cardSpeakReady(c=current){
    return screen==='study'&&!!c?.revealed&&cardSpeakSpeakable(c);
  }
  function cardSpeakLabel(active=false){
    return sharedAudioText(...withKey(active?VOICE_WORDS.stop:VOICE_WORDS.listen));
  }
  // A line after a reveal floats as the study toast, so it cannot push the card down while the answer is read (the status
  // line sits in flow above the card: app.css 271-273). A line after a press keeps the status line.
  // N7 fix 1 (rule 6): a press's line goes after about four seconds, or at once when a play sounds (voiceSounded); a newer
  // line replaces it. A play that sounds also resets the reveal's once-per-cause memory.
  let voiceLineToken=null,voiceLineTimer=null;  // fix 4: the timer is kept, so dispose() clears it
  function speechLine(ja,en,auto=false){
    if(auto){showToast(ja,en,4000,{'data-speech-toast':''});return;}
    message(interfaceLanguage==='en'?en:interfaceLanguage==='both'?`${ja} / ${en}`:ja,'voice-line');
    const token={};voiceLineToken=token;
    win.clearTimeout(voiceLineTimer);voiceLineTimer=win.setTimeout(()=>{voiceLineTimer=null;if(voiceLineToken===token)clearVoiceLine();},4000);
  }
  function clearVoiceLine(){voiceLineToken=null;if(!disposed&&noticeOwner==='voice-line')message('');}
  function voiceSounded(){speechLines.sounded();clearVoiceLine();}
  function voiceAnswered(reply){try{speechLines.answered(reply);}catch{}}
  // The speech toast leaves with its card: grade, the next card's front and leaving study all stop card speech.
  function clearSpeechToast(){
    const toast=root.querySelector('[data-study-toast][data-speech-toast]');
    if(toast){win.clearTimeout(toastTimer);toast.remove();}
  }
  // One automatic line per kind per page session (a press always answers); codes that share a line share a kind.
  const speechLines=createSpeechLineLog();
  function cardSpeakFailure(code,auto=false){
    const kind=speakLineKind(code);
    if(!speechLines.show({kind,auto}))return;
    const [ja,en]=describeSpeakError(kind);
    speechLine(ja,en,auto);
  }
  function cardSpeakOfflineLine(){
    const [ja,en]=SPEAK_OFFLINE_LINE;
    speechLine(ja,en);
  }
  // N7 (rule 6): a control that was pressed and stays silent says why, where it was pressed: one line beside it (the word
  // popover's speaker, a text block's speaker), or the toast for 読む (its chip is gone once it reads); for about four
  // seconds or until the next press.
  const VOICE_WHY_MS=4000;let voiceWhy=null;
  function clearVoiceWhy(){
    const why=voiceWhy;voiceWhy=null;
    if(why){win.clearTimeout(why.timer);why.node.remove();}
    const toast=root.querySelector('[data-study-toast][data-voice-why]');
    if(toast){win.clearTimeout(toastTimer);toast.remove();}
  }
  function showVoiceWhy(control,code){
    clearVoiceWhy();
    if(disposed||!control?.isConnected)return;
    const [ja,en]=voiceLine(code);
    const node=renderInterfacePair(h('span',{class:'voice-why',role:'status','data-voice-why':voiceCause(code),'data-interface-layout':'inline'}),ja,en,interfaceLanguage,{inline:true});
    control.after(node);
    const why={node,timer:win.setTimeout(()=>{if(voiceWhy===why)clearVoiceWhy();},VOICE_WHY_MS)};voiceWhy=why;
  }
  function voiceToast(code){
    clearVoiceWhy();
    if(disposed)return;
    const [ja,en]=voiceLine(code);
    showToast(ja,en,VOICE_WHY_MS,{'data-speech-toast':'','data-voice-why':voiceCause(code)});
  }
  function stopCardSpeak(){
    const turn=cardSpeakTurn;cardSpeakTurn=null;turn?.();
    revealSpeak.cancel();
    cardSpeakPlayGeneration++;cardClipResume=null;
    const source=cardSpeakSource;cardSpeakSource=null;
    if(source){try{source.stop();}catch{}try{source.disconnect();}catch{}}
    const owner=cardSpeakOwner;cardSpeakOwner=null;
    if(owner){
      owner.speakPlaying=false;owner.speakAuto=false;owner.speakHeld=false;cardSpeakOwnSuspend=null;
      if(!disposed&&screen==='study'&&owner===current)paintCardAudio();
    }
    syncMediaSession();
  }
  function finishCardSpeak(c){
    const turn=cardSpeakTurn;cardSpeakTurn=null;turn?.();
    if(c){c.speakPlaying=false;c.speakAuto=false;c.speakHeld=false;}
    if(cardSpeakOwner===c)cardSpeakOwner=null;
    cardSpeakOwnSuspend=null;cardClipResume=null;
    if(!disposed&&screen==='study'&&c===current)paintCardAudio();
    syncMediaSession();
  }
  function ensureCardSpeakContext(){
    if(cardSpeakContext&&cardSpeakContext.state!=='closed')return cardSpeakContext;
    const Ctor=win.AudioContext||win.webkitAudioContext;
    if(!Ctor)throw Error('card-speak-context-unavailable');
    const context=new Ctor();
    if(!context||typeof context.decodeAudioData!=='function'||typeof context.createBufferSource!=='function')throw Error('card-speak-context');
    try{context.addEventListener?.('statechange',()=>cardSpeakContextChanged(context));}catch{}
    cardSpeakContext=context;return context;
  }
  // N7 fix 1 (the lead): the client listens to the context while the whole clip sounds. A context that stops running in the
  // middle (a call, the app sent away, another app's sound, the lock screen) holds the clip: the control shows its paused
  // state; the source keeps its place. Nothing starts again by itself: a context that runs again on its own while the
  // clip is held is suspended again. His press resumes it (resumeCardClip).
  // Fix 2: a context closed under the clip holds it too (paused, not Stop (P) in silence); his press remakes the context.
  // His press wins over the client's own suspend: the client remembers its own suspend (cardSpeakOwnSuspend) until the
  // context is seen running for his press. A press that lands after that suspend was asked for (cardSpeakPresses moved on)
  // runs the context again, when the suspension's statechange arrives and when the suspend settles, in either order; only
  // a stop that comes after the context ran for his press holds the clip again.
  function cardSpeakContextChanged(context){
    if(disposed||context!==cardSpeakContext)return;
    const c=cardSpeakOwner;
    if(!c||!c.speakPlaying||!cardSpeakSource)return;
    if(context.state==='running'){
      // Fix 3b (F2): a resume pending when the context ran did not fail. The client's own suspend is forgotten only once it
      // has settled: one still on its way (overtaken by a newer resume) lands later and is the client's, not one from outside.
      if(cardClipResume)cardClipResume.ran=true;
      if(c.speakHeld)suspendHeldCardContext(context,c);
      else if(!cardSpeakOwnSuspend?.pending)cardSpeakOwnSuspend=null;
      return;
    }
    const own=cardSpeakOwnSuspend;
    if(context.state!=='closed'&&own?.context===context&&own.presses!==cardSpeakPresses){if(!c.speakHeld)resumeCardSpeakContext(context);return;}
    if(c.speakHeld)return;
    c.speakHeld=true;cardClipResume=null;
    if(screen==='study'&&c===current)paintCardAudio();
  }
  function suspendHeldCardContext(context,c){
    const own={context,presses:cardSpeakPresses,pending:true};cardSpeakOwnSuspend=own;
    let pending=null;
    try{pending=context.suspend?.();}catch{}
    Promise.resolve(pending).catch(()=>{}).then(()=>{
      own.pending=false;
      if(own.presses===cardSpeakPresses||disposed||cardSpeakContext!==context||cardSpeakOwner!==c||!c.speakPlaying||c.speakHeld)return;
      if(context.state==='running'){if(cardSpeakOwnSuspend===own)cardSpeakOwnSuspend=null;}
      else resumeCardSpeakContext(context);
    });
  }
  // His press on the whole clip held by its context, inside his gesture: the context is resumed and the clip goes on from
  // the same place (the source never restarts). If it will not run, C10, and the clip stays paused for the next press.
  function resumeCardClip(c){
    const context=cardSpeakContext,generation=cardSpeakPlayGeneration;
    cardSpeakPresses++;
    // Fix 2: a closed context cannot go on: the press remakes it and plays the held clip again from its start (no request).
    if(context?.state==='closed'&&cardSpeakOwner===c){stopCardSpeak();playCardSpeak(c);return;}
    if(!context||cardSpeakOwner!==c||!cardSpeakSource){finishCardSpeak(c);return;}
    c.speakHeld=false;paintCardAudio();
    // Fix 3b (F2, the lead): anything that overtakes this resume ends its check: a hold (the platform's pause, the context
    // stopped from outside), a stop, the end, or a newer resume. Only a resume still pending that did not run says C10.
    const attempt={};cardClipResume=attempt;
    resumeCardSpeakContext(context);
    cardSpeakContextRuns(context).then(runs=>{
      if(cardClipResume!==attempt)return;
      cardClipResume=null;
      if(disposed||generation!==cardSpeakPlayGeneration||cardSpeakOwner!==c||!c.speakPlaying)return;
      if(runs||attempt.ran){voiceSounded();return;}
      c.speakHeld=true;
      if(screen==='study'&&c===current){paintCardAudio();cardSpeakFailure('decode',false);}
    });
  }
  const CONTEXT_RESUME_MS=1500;
  async function cardSpeakContextRuns(context){
    if(context.state==='running')return true;
    if(context.state==='closed')return false;
    try{await Promise.race([Promise.resolve(context.resume?.()),new Promise(done=>win.setTimeout(done,CONTEXT_RESUME_MS))]);}catch{}
    return context.state==='running';
  }
  function resumeCardSpeakContext(target){
    try{
      if(target.state!=='closed'){
        const resumed=target.resume?.();
        if(resumed&&typeof resumed.catch==='function')resumed.catch(()=>{});
      }
    }catch{}
  }
  function decodeCardSpeakAudio(target,buffer){
    return new Promise((resolve,reject)=>{
      let settled=false;
      const done=value=>{if(!settled){settled=true;resolve(value);}};
      const fail=error=>{if(!settled){settled=true;reject(error);}};
      try{
        const result=target.decodeAudioData(buffer,done,fail);
        if(result&&typeof result.then==='function')result.then(done,fail);
        else if(result!==undefined)done(result);
      }catch(error){fail(error);}
    });
  }
  function decodeCardSpeakBytes(value){
    if(typeof value!=='string'||value.length===0||value.length>4*1024*1024||typeof win.atob!=='function')throw Error('invalid-response');
    let binary;
    try{binary=win.atob(value);}catch{throw Error('invalid-response');}
    if(binary.length>2*1024*1024)throw Error('invalid-response');
    const bytes=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
    return bytes;
  }
  async function playCardSpeakBytes(c,generation,context,bytes,auto=false){
    const active=()=>generation===cardSpeakPlayGeneration&&!disposed&&screen==='study'&&c===current&&c.revealed&&cardSpeakOwner===c;
    if(!active())return;
    let decoded;
    try{
      const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
      decoded=await decodeCardSpeakAudio(context,buffer);
    }catch{
      // A clip that will not decode is a bad clip by the one rule (clipBroken): it is let go, whatever the engine named it.
      if(active()){forgetCardClip(c);finishCardSpeak(c);cardSpeakFailure('decode',auto);}
      return;
    }
    if(!active())return;
    // C2 (review of 8c74b2f): a clip that decodes to nothing ends P like any failure, so a read it held goes on. N7: it
    // could not play (C10), and it leaves the card's memory and the device's store, so the next tap asks again.
    if(!decoded){forgetCardClip(c);finishCardSpeak(c);cardSpeakFailure('decode',auto);return;}
    // N7 (the lead, round 2): a suspended or interrupted context (the app back from the background, a call, another app's
    // sound) would play into silence and never end. It is resumed first (a press already asked, inside its gesture); if it
    // still will not run, nothing pretends to play and the line says why (C10). The clip itself is good: it stays held, so
    // the next press plays it with no new request. An automatic reveal says it once, as any failed reveal does.
    if(!(await cardSpeakContextRuns(context))){if(active()){finishCardSpeak(c);cardSpeakFailure('decode',auto);}return;}
    if(!active())return;
    const source=context.createBufferSource();
    source.buffer=decoded;
    cardSpeakSource=source;
    source.onended=()=>{
      if(cardSpeakSource===source)cardSpeakSource=null;
      if(generation!==cardSpeakPlayGeneration||cardSpeakOwner!==c)return;
      finishCardSpeak(c);
    };
    source.connect(context.destination);
    try{source.start();cardSpeakTurn?.sounding?.();voiceSounded();syncMediaSession();}
    catch(error){
      if(cardSpeakSource===source)cardSpeakSource=null;
      try{source.disconnect();}catch{}
      // N7: the browser would not start the sound (C11 reads as C10). Fix 1 (F1): the clip decoded, so it is good and stays
      // held for the next press; only a bad one (clipBroken) is let go.
      if(active()){if(clipBroken(error))forgetCardClip(c);finishCardSpeak(c);cardSpeakFailure('decode',auto);}
    }
  }
  // N7 (C10): the card's whole clip would not play: the held reply lets go and the device's store forgets it.
  function forgetCardClip(c){
    revealSpeak.forget(c);
    const guid=sharedAudioGuid(c?.entry),target=c?.entry?cardSpeakTarget(c.entry):null;
    if(!guid||!target)return;
    try{Promise.resolve(win.nihongoSpeak?.forget?.(guid,speechInputFor(target.text,cardVoiceProfile(c.entry)))).catch(()=>{});}catch{}
  }
  function playCardSpeak(c=current,{reply,auto=false}={}){
    if(!cardSpeakBridge||disposed||screen!=='study'||!c||c!==current||!c.revealed)return;
    const entry=c.entry,guid=sharedAudioGuid(entry),target=cardSpeakTarget(entry);
    if(!guid||!target)return;
    if(auto&&readerReading())return;
    if(auto&&reply?.error==='preload-paused')return;
    // N7: the turn's 20 s limit is a slow voice (C5), not "no connection".
    const readerTurn=auto?null:yieldReader(reason=>{if(cardSpeakOwner===c){stopCardSpeak();cardSpeakFailure(reason||'voice-timeout',false);}});
    oneVoice.claim('card');
    let context;
    try{context=ensureCardSpeakContext();resumeCardSpeakContext(context);}
    catch{readerTurn?.();if(!disposed&&screen==='study'&&c===current)cardSpeakFailure('decode',auto);return;}
    const generation=++cardSpeakPlayGeneration,prior=cardSpeakSource;
    cardSpeakSource=null;
    if(prior){try{prior.stop();}catch{}try{prior.disconnect();}catch{}}
    cardSpeakOwner=c;c.speakPlaying=true;c.speakAuto=auto;paintCardAudio();cardSpeakTurn=readerTurn;
    const active=()=>generation===cardSpeakPlayGeneration&&!disposed&&screen==='study'&&c===current&&c.revealed&&cardSpeakOwner===c;
    let pending;
    try{pending=auto?Promise.resolve(reply):revealSpeak.clip(c);}
    catch{if(!active())return;finishCardSpeak(c);cardSpeakFailure('speak-failed',auto);return;}
    Promise.resolve(pending).then(value=>{
      if(!active())return;
      if(value?.ok!==true){
        const code=typeof value?.error==='string'&&value.error?value.error:'speak-failed';
        finishCardSpeak(c);
        const route=cardSpeakFailureRoute({bridge:cardSpeakBridge,code,allowlisted:cardSpeakAllowlisted(entry),auto});
        if(route==='silent')return;
        if(route==='offline-line'){cardSpeakOfflineLine();return;}
        if(route==='dynamic-off'){markDynamicSpeechOff({auto});return;}
        cardSpeakFailure(code,auto);return;
      }
      let bytes;
      // N7: unreadable bytes (C17) are not kept either, so the next tap asks again.
      try{bytes=value.rawBytes instanceof Uint8Array?value.rawBytes:decodeCardSpeakBytes(value.bytes);}
      catch{if(active()){forgetCardClip(c);finishCardSpeak(c);cardSpeakFailure('invalid-response',auto);}return;}
      if(bytes.byteLength===0){if(active()){forgetCardClip(c);finishCardSpeak(c);cardSpeakFailure('invalid-response',auto);}return;}
      playCardSpeakBytes(c,generation,context,bytes,auto);
    },()=>{if(!active())return;finishCardSpeak(c);cardSpeakFailure('speak-failed',auto);});
  }
  function closeCardSpeakContext(){
    const context=cardSpeakContext;cardSpeakContext=null;
    if(context){try{context.close?.();}catch{}}
  }
  function stopSharedAudioRoot(){
    sharedAudioRootController?.abort();sharedAudioRootController=null;
    if(sharedAudioRootState==='loading'){sharedAudioRootPromise=null;sharedAudioRootState='idle';}
  }
  function loadSharedAudioRoot(){
    if(!sharedAudioDeclared||!studyAudio)return Promise.resolve(null);
    if(sharedAudioRootState==='ready')return Promise.resolve(sharedAudioRoot);
    if(sharedAudioRootPromise)return sharedAudioRootPromise;
    sharedAudioRootState='loading';
    const controller=new AbortController();sharedAudioRootController=controller;
    const promise=studyAudio.load({signal:controller.signal}).then(root=>{
      if(disposed||controller.signal.aborted)return null;
      sharedAudioRoot=root;sharedAudioRootState='ready';
      if(screen==='study'&&current?.revealed)syncSharedAudioCurrent();
      syncScreenSpeakBlocks();
      return root;
    },error=>{
      if(!disposed&&!controller.signal.aborted){
        sharedAudioRoot=null;sharedAudioRootState=error?.audioCode==='unsupported'?'unsupported':error?.audioCode==='offline'?'offline':'integrity';
        if(screen==='study'&&current?.revealed)syncSharedAudioCurrent();
      }
      return null;
    }).finally(()=>{if(sharedAudioRootPromise===promise){sharedAudioRootPromise=null;sharedAudioRootController=null;}});
    sharedAudioRootPromise=promise;return promise;
  }
  function syncSharedAudioCurrent(sourceChecked=false){
    if(disposed||!sharedAudioDeclared||screen!=='study'||!current||!current.revealed)return;
    if(audioDownloadsBlocked()){invalidateDownloadedAudio();return;}
    const c=current;
    if(c.audioFieldId===undefined)c.audioFieldId='default';
    if(sharedAudioRootState==='idle'){c.audioStatus='preparing';syncSharedAudioDom(c);loadSharedAudioRoot();return;}
    if(sharedAudioRootState==='loading'){c.audioStatus='preparing';syncSharedAudioDom(c);return;}
    if(sharedAudioRootState!=='ready'){c.audioStatus=sharedAudioRootState==='unsupported'?'unsupported-capability':sharedAudioRootState==='offline'?'offline-missing':'integrity-invalid';sharedAudioOwner=null;syncSharedAudioDom(c);return;}
    if(!sourceChecked&&typeof platform.audioDownloads?.readSource==='function'){
      if(c.audioSourcePromise)return;
      const controller=new AbortController(),generation=c.audioGeneration??0,taskKey=c.entry.taskKey;
      c.audioSourceController=controller;
      const active=()=>!disposed&&!controller.signal.aborted&&c===current&&screen==='study'&&c.revealed&&(c.audioGeneration??0)===generation&&c.entry.taskKey===taskKey;
      const promise=Promise.resolve().then(()=>platform.audioDownloads.readSource({taskKeys:[taskKey],signal:controller.signal})).then(source=>{
        if(!active())return;
        if(!source?.selectedAssignments)throw Error('study-audio-source-assignments');
        const snapshot=JSON.stringify(source.selectedAssignments);
        if(c.audioAssignmentSnapshot!==undefined&&c.audioAssignmentSnapshot!==snapshot)stopTrialAudio();
        c.audioSelectedAssignments=JSON.parse(snapshot);c.audioAssignmentSnapshot=snapshot;
        c.audioSourcePromise=null;c.audioSourceController=null;
        syncSharedAudioCurrent(true);
      }).catch(error=>{
        if(!active())return;
        stopTrialAudio();
        c.audioResult=null;c.audioResolverKey=null;c.audioStatus=error?.audioCode==='cancelled'||error?.name==='AbortError'?'cancelled':'integrity-invalid';
        sharedAudioOwner=null;syncSharedAudioDom(c);
      }).finally(()=>{
        if(c.audioSourcePromise===promise){c.audioSourcePromise=null;c.audioSourceController=null;}
      });
      c.audioSourcePromise=promise;
      if(!c.audioResult){c.audioStatus='preparing';syncSharedAudioDom(c);}
      return;
    }
    const fields=sharedAudioSelectedFields(c),profileId=sharedAudioProfileChoice(c),revision=sharedAudioRevision(c);
    if(!fields.length||revision===null){
      c.audioStatus=revision===null?'integrity-invalid':'source-stale';c.audioResult=null;c.audioResolverKey=null;c.audioPromise=null;sharedAudioOwner=null;syncSharedAudioDom(c);return;
    }
    if(profileId===null){
      c.audioStatus='profile-unassigned';c.audioResult=null;c.audioResolverKey=null;c.audioPromise=null;sharedAudioOwner=null;syncSharedAudioDom(c);return;
    }
    const key=sharedAudioSelectionKey(c);
    if(c.audioResult&&c.audioResolverKey===key){
      c.audioStatus=c.audioResult.status==='ready'?'ready':c.audioResult.status;
      if(c.audioStatus!=='ready')sharedAudioOwner=null;
      syncSharedAudioDom(c);return;
    }
    if(c.audioResolverKey===key&&c.audioPromise){c.audioStatus='preparing';syncSharedAudioDom(c);return;}
    const generation=(c.audioGeneration??0)+1;c.audioGeneration=generation;
    c.audioResolverKey=key;c.audioResult=null;c.audioStatus='preparing';sharedAudioOwner=c;
    c.audioSelectionTaskKey=c.entry.taskKey;
    c.audioSelectionContentRevision=c.attempt.contentRevision;
    c.audioSelectionAudioRevision=revision;
    c.audioSelectionField=sharedAudioFieldChoice(c);
    c.audioSelectionProfile=profileId;
    const selection=sharedAudioSelection(c);
    const promise=studyAudio.resolve(selection).then(result=>{
      if(disposed||c!==current||screen!=='study'||!c.revealed||c.audioGeneration!==generation||c.audioResolverKey!==key)return;
      c.audioPromise=null;c.audioResult=result??null;c.audioStatus=result?.status??'integrity-invalid';
      if(c.audioStatus!=='ready')sharedAudioOwner=null;
      syncSharedAudioDom(c);
    },error=>{
      if(disposed||c!==current||screen!=='study'||!c.revealed||c.audioGeneration!==generation||c.audioResolverKey!==key)return;
      c.audioPromise=null;c.audioResult=null;
      c.audioStatus=error?.audioCode==='unsupported'?'unsupported-capability':error?.audioCode==='cancelled'?'cancelled':'integrity-invalid';
      sharedAudioOwner=null;syncSharedAudioDom(c);
    }).finally(()=>{if(c.audioPromise===promise)c.audioPromise=null;});
    c.audioPromise=promise;
    syncSharedAudioDom(c);
  }
  function syncSharedAudioDom(c=current){
    if(disposed||!sharedAudioDeclared||c!==current||screen!=='study'||!c?.revealed)return;
    const actions=main.querySelector('.study-actions');
    let control=actions?.querySelector('[data-trial-audio]');
    if(actions&&!control){
      control=trialAudioButton(c);const remaining=actions.querySelector('.study-remaining');
      if(remaining)actions.insertBefore(control,remaining);else actions.prepend(control);
    }
    if(control){
      const playing=!!c.audioPlaying,ready=c.audioResult?.status==='ready',label=trialAudioLabel(playing,c);
      control.setAttribute('aria-label',label);control.title=label;
      control.disabled=!(ready||playing);
      control.setAttribute('aria-busy',String(playing));
      control.setAttribute('data-study-audio','');
    }
    // Fix 3: the card's read first, so the status line knows whether a tap has another way to the voice.
    if(c===current)syncSpeakReader(c);
    let panel=main.querySelector('[data-study-audio-panel]');
    if(!panel){const heading=main.querySelector('.study-heading');if(heading){panel=sharedAudioPanel(c);heading.after(panel);}}
    if(panel)syncSharedAudioPanel(c,panel);
    if(c===current)paintCardAudio();
  }
  function changeSharedAudioChoice(c,{fieldId,profileId}={}){
    if(disposed||c!==current||screen!=='study')return;
    // B2: a choice in the panel changes what P plays next; the read (its own voice) goes on.
    stopTrialAudio();stopSpeakSelection();stopSpeakBlocks();
    if(fieldId!==undefined)c.audioFieldId=fieldId;
    if(profileId!==undefined)c.audioProfileId=profileId;
    c.audioResolverKey=null;c.audioResult=null;c.audioPromise=null;c.audioStatus='preparing';
    syncSharedAudioCurrent();
  }
  function playSharedAudio(c=current){
    if(disposed||audioDownloadsBlocked()||screen!=='study'||!c||c!==current||!c.revealed||c.audioResult?.status!=='ready')return;
    // B2 (review of 8c74b2f): P here is a speaker he presses like any other: the read yields and takes itself up again
    // however the clip ends. The pack player is not timed (its request is the native path's), so it counts as sounding.
    const readerTurn=yieldReader();
    readerTurn.sounding();
    oneVoice.claim('packs');
    const onDemand=c.audioResult?.onDemand===true;
    sharedAudioOwner=c;
    const generation=(c.audioPlayGeneration??0)+1;c.audioPlayGeneration=generation;
    c.audioPlaying=true;
    if(onDemand)c.audioStatus='speak-fetching';
    const live=main.querySelector('[data-study-audio]');
    live?.setAttribute('aria-busy','true');
    syncSharedAudioDom(c);
    studyAudio.play(c.audioResult).catch(error=>{
      if(c.audioPlayGeneration!==generation||disposed||screen!=='study'||c!==current||!c.revealed)return;
      if(onDemand){
        const code=typeof error?.audioCode==='string'?error.audioCode:'speak-failed';
        c.audioStatus=SPEAK_ERRORS.has(code)?code:'speak-failed';
      }else{
        c.audioStatus='decode';trialAudioFailure();
      }
      syncSharedAudioDom(c);
    }).finally(()=>{
      readerTurn();
      if(c.audioPlayGeneration!==generation||disposed||screen!=='study'||c!==current||!c.revealed)return;
      if(onDemand&&c.audioStatus==='speak-fetching')c.audioStatus='ready';
      c.audioPlaying=false;live?.setAttribute('aria-busy','false');syncSharedAudioDom(c);
    });
  }
  function toggleSharedAudio(c=current,control=null){
    if(disposed||screen!=='study'||!c||c!==current||!c.revealed)return;
    if(control&&control!==main.querySelector('[data-study-audio]'))return;
    if(c.audioPlaying){stopTrialAudio();syncSharedAudioDom(c);return;}
    if(c.audioResult?.status!=='ready')return;
    playSharedAudio(c);
  }
  let lastCardActionAt=-Infinity;
  const revealAttempts=new WeakSet();
  let savingReveal=false;
  function revealCard(c=current,source=lastInputSource){
    if(disposed||updateBoundary?.held||!c||c!==current||c.revealed||c.sessionInfoOpen||busy||pendingIntent||pop||document.querySelector('dialog[open]'))return;
    if(c.sameQuestion&&!c.sameQuestion())return;
    if(savingReveal)return;
    const owner=requestOwners.get(c),slot=owner?owner.slot:ordinarySlot(c);
    const active=confirmed=>!disposed&&screen==='study'&&current===c&&!c.revealed&&!c.committed&&!c.stale&&!updateBoundary?.held&&ownsRequest(c,confirmed);
    const accepted=slot!==false&&active();
    if(accepted){clearCardSelection();stopSpeakReader();}
    // Both clocks stop at the first press. A failed confirmation leaves the
    // front unchanged. Repeating the press is never a clean calibration sample.
    const thinkMs=c.timer.freeze(),hesitationSnapshot=c.hesitation?.freeze()??null,retry=revealAttempts.has(c);
    revealAttempts.add(c);
    if(!accepted)return requestInterrupted();
    if(slot){
      savingReveal=true;
      try{
        const back={entry:c.entry,attempt:c.attempt,studyDay:c.studyDay,questionMark:c.questionMark,revealed:true,thinkMs};
        if(!savePendingAttempt(back,slot,active))return requestInterrupted();
        const confirmed=pendingCursor;
        if(!active(confirmed))return requestInterrupted();
        if(owner){owner.slot=confirmed;owner.back=true;owner.thinkMs=thinkMs;}
      }finally{savingReveal=false;}
    }
    c.thinkMs=thinkMs;c.revealed=true;c.revealSource=source;c.revealedAt=lastCardActionAt=win.performance.now();
    if(c.attempt?.mode==='scored'){
      const timing=hesitationSnapshot??{monotonicStartMs:c.revealedAt-(c.thinkMs??0),wallStartMs:now()-(c.thinkMs??0),firstRevealMs:c.revealedAt,firstRevealWallMs:now(),monotonicEndMs:c.revealedAt,wallEndMs:now(),visibilityHidden:document.visibilityState==='hidden',backgroundSuspended:document.visibilityState==='hidden',heartbeats:[]};
      backend.recordHesitationTiming?.(c.attempt.id,retry?{...timing,invalidReasonOverride:'resumed-after-interruption',resumedAfterInterruption:true}:timing);
    }
    if(!slot)savePendingAttempt(c);
    render();focusStudyCard();
    if(!ownsGrade(c))return;
    revealSpeak.reveal(c);
    ensureCardDictionary(c.entry);
  }
  function passage(text, options = {}) { return renderVocabularyPassage(document,current.entry,text,{...options,onWord:openWord,dictionary}); }
  const fold = (label, ...contents) => h('details',{class:'fold'},h('summary',{},label),...contents);
  function studyScreen() {
    const c=current, e=c.entry, p=backend.readProjection(), task=p.tasks[e.taskKey];
    const section=h('section',{class:'study','data-study':c.revealed?'back':'front','data-reveal-source':c.revealSource,
      'data-entry-source':c.entrySource,'data-focus':c.sessionInfoOpen?'session-info':'simple'});
    const studyAction=(label,icon,action,attrs)=>button(icon,action,
      {class:'quiet study-icon','aria-label':label,title:label,...attrs});
    const remaining=h('span',{class:'study-remaining'},
      copy('span',`残り${c.remaining}枚`,`${c.remaining} left`,{'data-study-remaining':''}));
    if(c.revealed&&Number.isFinite(c.thinkMs)&&c.thinkMs>=0){const seconds=Math.round(c.thinkMs/1000);remaining.append(copy('span',`${seconds}秒`,`${seconds} s`,{class:'secondary answer-time','data-answer-time':''}));}
    if(recordedOnly)remaining.append(h('span',{'data-recording-summary':'','data-interface-layout':'inline'}));
    const actions=h('div',{class:'study-actions'},
      studyAction('学習を終える','×',()=>navigate('today'),{'data-study-exit':''}),
      remaining,lastReview?studyAction('元に戻す','↶',undoLast,{'data-undo':''}):null);
    actions.append(studyAction('メニュー','⋯',()=>{if(!current.sessionInfoOpen){const undo=main.querySelector('[data-menu-undo]');if(undo&&!availableUndo())undo.remove();}setStudyMenu(!c.sessionInfoOpen);},
      {'data-session-info':'','aria-haspopup':'menu','aria-expanded':String(!!c.sessionInfoOpen),'aria-controls':'study-help'}));
    // N6-1: one audio control on each face, in the bar. Question side: on every card with a question-side read (N8).
    // Answer side: on the speak bridge it is always there (N6-2a: never dead); with packs or the trial clips, as before.
    const audioControl=!c.revealed?(frontReadable(c)?frontAudioButton(c):null):sharedAudioDeclared||cardSpeakBridge?trialAudioButton(c):(trialAudioReady(c)?trialAudioButton(c):null);
    if(audioControl)actions.insertBefore(audioControl,remaining);
    const context=h('span',{id:'study-context'},`${MODULES.find(m=>m[0]===e.module)?.[1]||'文法'} · ${c.attempt.learnAhead?'学習ステップ（少し早め） · ':''}${c.attempt.mode==='practice'?'追加練習（採点なし）':e.contractId==='grammar.cloze.v1'?'思い出す':e.contractId==='grammar.meaning.v1'?'意味':'読んで思い出す'}`);
    const heading=h('div',{class:'study-heading'},actions,context);if(boundaryNotice)heading.append(copy('p',boundaryNotice.ja,boundaryNotice.en,{class:'boundary-notice',role:'status','data-boundary-update':''}));section.append(h('h1',{class:'sr-only'},copy('span','学習セッション','Study session')),heading);
    if(sharedAudioDeclared&&c.revealed)section.append(sharedAudioPanel(c));
    const card=h(c.revealed?'article':'div',{class:'study-card','data-card':'',tabindex:'0',
      ...(c.revealed?{role:'region','aria-labelledby':'study-card-term'}:{role:'button','aria-label':'解答を表示',
        'aria-describedby':'study-card-content','aria-keyshortcuts':'Space Enter','data-reveal':''})});
    cardViews.set(card,{current:c,revealed:c.revealed});
    if(customRun)section.append(h('p',{id:'study-progress','data-session-progress':''},'カスタム学習',' · ',`${customRun.completed+1} / ${customRun.total}`,customRun.options?.mode==='review-ahead'?h('span',{},' · ','先取り復習'):null));
    if(!c.revealed){card.append(frontFor(e).node.cloneNode(true));if(bunkiStudy)revealSpeak.drop();else revealSpeak.prefetch(c);}
    else if(e.manual){
      card.append(c.revealed?h('div',{'data-vocabulary-source':'','data-manual-back':'','data-learner-typed':''},h('h2',{},e.term),h('p',{},e.reading),h('p',{},e.meaning),h('p',{},e.ja),e.note?h('p',{},e.note):null):passage(e.ja,{front:true}));
    } else if (e.contractId.startsWith('grammar.') && grammar && e.grammarRecord) {
      card.append(c.revealed ? grammar.renderGrammarBack(document,e.grammarRecord,e.grammarTask,{onCapture:intent=>openWord({surface:intent.surface,
        span:{...intent.span,unit:intent.span.unit==='utf16'?'utf16-code-unit':intent.span.unit},location:intent.field==='example'?'passage':'definition',source:{field:intent.field,exampleId:intent.exampleId??null,context:intent.context,recordRevision:intent.contentRevision}},null)}) : grammar.renderGrammarFront(document,e.grammarRecord,e.grammarTask));
    } else {
      card.append(c.revealed?renderVocabularyBack(document,e,{onWord:openWord,kanjiPanel:kanjiPanel(e),dictionary}):passage(e.ja,{front:true}));
    }

    if(!c.revealed)card.firstElementChild.id='study-card-content';
    else {card.querySelector('h1,h2').id='study-card-term';card.firstElementChild.setAttribute('data-vocabulary-source','');}
    for(const passage of card.querySelectorAll('.grammar-front .passage,.grammar-back .passage'))applyKinsoku(passage);
    if (c.revealed && (task?.card?.lapses??0)>=5) card.append(leechPanel(task));
    if(c.revealed&&c.firstInSession&&!e.manual)card.append(copy('p',phonePresentation?'本文の語をタップすると、読みと意味を確認できます。':'本文の語をクリックすると、読みと意味を確認できます。',phonePresentation?'Tap any word in the passage to see its reading and meaning.':'Click any word in the passage to see its reading and meaning.',{class:'back-lookup-hint','data-back-lookup-hint':''}));
    if(!c.revealed&&c.firstInSession)card.append(h('p',{class:'first-card-hint','data-first-card-hint':''},phonePresentation?'タップで解答を表示':'Spaceで解答を表示'));
    section.append(card);
    // ⋯ is a real menu: actions first, then where to go, then how it looks; the grading guide folds into Help.
    const item=(ja,en,fn,attrs={},key=null)=>h('button',{type:'button',class:'study-menu-item',role:'menuitem',onclick:fn,...attrs},copy('span',ja,en),key?h('kbd',{},key):null);
    const chip=(label,checked,fn,attrs={})=>h('button',{type:'button',class:'study-menu-chip',role:'menuitemradio','aria-checked':String(checked),onclick:fn,...attrs},...label);
    const group=(ja,en,...children)=>h('div',{class:'study-menu-group',role:'group','aria-label':ja},copy('p',ja,en,{class:'study-menu-label'}),h('div',{class:'study-menu-chips'},...children));
    const themeChips=()=>[['auto','自動'],...Object.entries(themes.themes).map(([id,t])=>[id,t.name])].map(([id,name])=>{
      const t=themes.themes[id==='auto'?(dark.matches?'dark':'washi'):id].tokens,swatch=h('i');
      swatch.style.setProperty('background',t.ground);swatch.style.setProperty('border-color',t.accent);
      return chip([swatch,name],theme===id,ev=>{applyTheme(id);for(const b of guide.querySelectorAll('[data-menu-theme]'))b.setAttribute('aria-checked',String(b.dataset.menuTheme===theme));ev.currentTarget.focus();},{'data-menu-theme':id});});
    const setLanguage=async value=>{if(updateBoundary?.held)return;interfaceLanguage=value;for(const picker of root.querySelectorAll('[data-interface-language]'))picker.value=value;const end=beginFlight('preference');try{await preferences.setItem('nihongo.interface-language.v1',value);}catch{message('表示言語を保存できません。');}finally{end();}render();main.querySelector(`[data-menu-language="${value}"]`)?.focus({preventScroll:true});};
    // N6-2: the reading speed, one step away. Fix round 1, C2: only where the read can run (the whole clip does not obey it).
    const speedRow=dynamicSpeechAvailable()?group('読む速さ','Reading speed',...SPEEDS.map(rate=>chip([`${rate}×`],speakRate===rate,event=>{if(updateBoundary?.held)return;setSpeakRate(rate);event.currentTarget.focus();},{'data-menu-speed':String(rate)}))):null;
    speedRow?.setAttribute('data-menu-speed-row','');
    const guide=h('div',{id:'study-help',class:'study-help study-menu',role:'menu','aria-label':'メニュー'},
      item('学習を終える','End session',endStudy,{'data-menu-end':''},'Esc'),
      availableUndo()?item('最後の採点を元に戻す','Undo last rating',()=>{setStudyMenu(false);undoLast();},{'data-menu-undo':''},'U'):null,
      item('このカードの誤りを報告','Report a problem with this card',()=>{setStudyMenu(false);correctionDialog();},{'data-report-problem':''}),
      h('hr',{role:'separator'}),
      group('移動','Go to',...[['today','今日','Today'],['words','単語','Words'],['record','記録','Record'],['settings','設定','Settings']].map(([id,ja,en])=>chip([copy('span',ja,en)],false,()=>navigate(id),{role:'menuitem','aria-checked':null,'data-menu-nav':id}))),
      group('色','Theme',...themeChips()),
      group('表示言語','Language',...[['ja','日本語'],['en','English'],['both','両方']].map(([value,label])=>chip([label],interfaceLanguage===value,()=>setLanguage(value),{'data-menu-language':value}))),
      speedRow,
      audioPreloadControl(c.remaining),
      h('hr',{role:'separator'}),
      h('details',{class:'study-menu-help','data-menu-help':'',open:!!c.menuHelpOpen,ontoggle:event=>{if(event.currentTarget.isConnected)c.menuHelpOpen=event.currentTarget.open;}},h('summary',{role:'menuitem'},copy('span','採点の目安とキー','Grading guide and keys')),copy('p',...gradeScopeCopy(e),{class:'grade-rule','data-grade-scope':''}),!phonePresentation?copy('p','?キーですべてのキー操作を表示します。','Press ? to see every key.',{class:'grade-rule'}):null,h('p',{class:'grade-rule'},'もう一度：思い出せなかった・難しい：苦労して思い出せた（合格）・正解：思い出せた・簡単：すぐに思い出せた'),h('p',{class:'grade-rule'},'思い出せなかったときは、惜しくても[もう一度]を選んでください。'),!phonePresentation?h('p',{class:'grade-rule'},'Space・Return：解答を表示・解答後は正解／1〜4：採点／U：元に戻す／E：英訳／L：耳のオン・オフ／?：キー操作／Esc：学習を終える'):null));
    let dismissPointer=null,swallowClick=false;
    section.addEventListener('pointerdown',ev=>{
      dismissPointer=null;swallowClick=false;
      if(c.sessionInfoOpen&&!guide.contains(ev.target)&&!ev.target.closest('[data-session-info]')){
        dismissPointer=ev.pointerId;swallowClick=true;ev.preventDefault();ev.stopPropagation();setStudyMenu(false);
      }
    },true);
    for(const type of ['pointermove','pointerup','pointercancel'])section.addEventListener(type,ev=>{if(ev.pointerId===dismissPointer){ev.preventDefault();ev.stopPropagation();}},true);
    section.addEventListener('click',ev=>{if(swallowClick){swallowClick=false;ev.preventDefault();ev.stopPropagation();}},true);
    guide.prepend(context);section.append(guide);
    if (c.revealed&&!c.committed) appendStudyControls(section,c);
    if(boundaryPreparation)section.append(h('div',{class:'decision-panel operation-status',role:'status','data-decision-panel':'','data-boundary-preparation':''},h('p',{},boundaryPreparation.waiting?'回答を保存しました。新規カードを準備しています…':'回答は保存されています。新規カードを受け取れませんでした。もう一度準備できます。'),boundaryPreparation.waiting?null:button('準備を再試行',()=>requestBoundaryCards(boundaryPreparation),{class:'primary','data-retry-boundary':''})));
    // Swipes grade only after an explicit device-local opt-in.
    let pointer=null,clickReady=false;
    const interactive=target=>{const control=target.closest('button,a,summary,input,textarea,select,audio,video,[contenteditable],[role=button],[role=link]');return control&&control!==card;};
    const selected=()=>win.getSelection()?.isCollapsed===false;
    const cancelPosition=()=>{
      if(scrollRestore?.current===c&&pendingScrollCard(c)===card)cancelPendingScroll();
    };
    if(c.revealed&&c.attempt.mode==='scored'&&c.attempt.session==null){
      card.addEventListener('wheel',cancelPosition,{passive:true});
      card.addEventListener('keydown',e=>{
        if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key))cancelPosition();
      });
      // Keep the existing tab-only slot current even if the browser retires
      // a background page without delivering pagehide.
      card.addEventListener('scrollend',()=>{
        if(scrollRestore?.current!==c&&pendingScrollCard(c)===card)savePendingScroll();
      });
    }
    card.addEventListener('pointerdown',ev=>{
      cancelPosition();
      pointer=null;clickReady=false;
      if(ev.isPrimary!==false&&ev.button===0&&!interactive(ev.target))pointer={x:ev.clientX,y:ev.clientY,id:ev.pointerId,moved:false,scrolled:false,selected:selected()};
    });
    card.addEventListener('pointermove',ev=>{if(pointer?.id===ev.pointerId&&Math.hypot(ev.clientX-pointer.x,ev.clientY-pointer.y)>10)pointer.moved=true;});
    card.addEventListener('scroll',()=>{
      if(pointer)pointer.scrolled=true;clickReady=false;
      // A scroll event raised by our own clamp is not a competing gesture.
      if(scrollRestore?.current===c&&card.scrollTop!==scrollRestore.applied)cancelPosition();
    });
    card.addEventListener('pointerup',ev=>{
      const from=pointer;pointer=null;
      if(from?.id!==ev.pointerId||from.scrolled||from.selected||selected()||interactive(ev.target))return;
      const dx=ev.clientX-from.x,dy=ev.clientY-from.y;
      clickReady=!from.moved&&Math.hypot(dx,dy)<=10;
      if(swipeGrading&&c===current&&card.isConnected&&c.revealed&&!c.committed&&Math.abs(dx)>90&&Math.abs(dx)>Math.abs(dy)*2)grade(dx>0?3:1,'swipe');
    });
    card.addEventListener('pointercancel',()=>{pointer=null;clickReady=false;});
    card.addEventListener('click',ev=>{
      const activate=ev.detail===0||clickReady;clickReady=false;
      if(activate&&ev.button===0&&!interactive(ev.target)&&!selected()&&(ev.detail===0||win.performance.now()-lastCardActionAt>=400))revealCard(c);
    });
    return section;
  }
  function appendStudyControls(section,c) {
    const practice=c.attempt.mode==='practice';
    const finishPractice=()=>button('追加練習を終える',endStudy,{class:'primary','data-finish-practice':''});
    if(pendingIntent){
      section.append(h('div',{class:'decision-panel operation-status','data-decision-panel':'','data-operation-status':'',role:operationRole()},h('p',{},operationCopy()),root.querySelector('dialog[open]')?null:button(operationRetryLabel(),retryOperation,{class:'primary','data-retry':'',disabled:busy})));
      return;
    }
    if(c.stale){section.append(staleControls(c));return;}
    if(phonePresentation&&practice&&!customRun){section.append(finishPractice());return;}
    let preview;
    if(!c.ratingsUnavailable&&(!practice||!phonePresentation)){try{preview=backend.preview(c.attempt,c.thinkMs);}catch{}}
    const latestTask=backend.readProjection().tasks[c.entry.taskKey];if(!practice&&!preview&&latestTask&&(latestTask.head!==c.attempt.parent||latestTask.contentRevision!==c.attempt.contentRevision)){c.stale={submitted:false,persisted:false,reason:'card-updated'};section.append(staleControls(c));return;}
    if(phonePresentation&&(c.ratingsUnavailable||(!practice&&!preview))){
      if(!c.ratingsUnavailable){
        c.ratingsUnavailable=true;
        queueMicrotask(()=>refreshPhoneRatings(c));
      }
      section.append(button(c.requestedRating?'保存を再試行':'評価を再読み込み',()=>refreshPhoneRatings(c),
        {class:'primary','data-retry-ratings':'',disabled:busy||!!pendingIntent}));
      return;
    }
    const panel=h('div',{class:'decision-panel','data-decision-panel':''});
    const bar=h('div',{class:'grade-bar','aria-label':'思い出せた度合い'});
    for(const [rating,jp,en,seal] of GRADES) {
      const waitMs=c.attempt.mode!=='practice'&&preview?.cards?.[rating]?Math.max(0,Date.parse(preview.cards[rating].due)-now()):null;
      const wait=c.attempt.mode==='practice'?'追加練習':waitMs!==null ? interval(waitMs) : '確認中';
      // R1: the wait is its own Japanese and English pair (stacked in bilingual mode, so it never wraps mid-label on a phone)
      const waitEn=waitMs!==null?intervalLabelEn(waitMs):(translateInterfaceText(wait)||wait);
      const effective=preview?.ratings?.[rating]?.effectiveRating;
      const capped=effective&&effective!==rating;
      const effectiveGrade=capped?GRADES.find(g=>g[0]===effective):null;
      bar.append(button('',event=>{if(c===current&&event.currentTarget?.isConnected)grade(rating,'click');},{class:`grade rating-${effectiveGrade?.[0]||rating}`,disabled:busy||!!pendingIntent||c.attempt.mode==='scored'&&!preview||c.attempt.mode==='practice'&&!customRun,'data-grade':rating}));
      const label=copy('span',capped?`${jp} → ${effectiveGrade[1]}`:jp,capped?`${en} → ${effectiveGrade[2]}`:en,{class:'grade-caption','data-interface-layout':'grade',...(capped?{'data-grade-capped-label':interfaceLanguage}:{'data-grade-label':''})});bar.lastChild.append(label);
      if(!phonePresentation||intervalHints)bar.lastChild.append(h('span',{class:'grade-hints'},!phonePresentation?h('small',{'data-grade-key':''},String(rating)):null,intervalHints?copy('small',wait,waitEn,{'data-grade-interval':'','data-interface-layout':'grade'}):null));
    }
    panel.append(bar);section.append(panel);
    if(phonePresentation)return;
    if(!practice&&!preview)section.append(h('p',{class:'grade-rule',role:'status','data-stale-attempt':''},'表示後に記録が変わりました。評価は送信していません。本棚からカードを開き直してください。'));
    if(practice)section.append(finishPractice());

  }
  function staleControls(c){return h('div',{class:'decision-panel operation-status','data-decision-panel':'','data-stale-attempt':'',role:'status'},h('p',{},c.stale.persisted?'回答の記録は端末に保存されていますが、今のカードには反映されませんでした。':'このカードの記録が更新されました。今回の評価は送信していません。'),button('次のカードへ',()=>{if(busy||pendingIntent||current!==c)return;advanceStudy(c.entry.taskKey);},{class:'primary','data-next-card':''}));}
  async function refreshPhoneRatings(c){
    if(updateBoundary?.held||disposed||current!==c||c.refreshingRatings||busy||pendingIntent)return;
    c.refreshingRatings=true;
    const endFlight=beginFlight('ratings');
    try{
      await backend.refresh();
      if(disposed||current!==c||busy||pendingIntent)return;
      if(!ownsRequest(c))return requestInterrupted();
      // First retry this same attempt. A tap for which no command was made can
      // still be saved with its original rating and frozen recall time.
      try{
        const intent=c.requestedRating?gradeIntent(c,c.requestedRating):null;
        if(!intent)backend.preview(c.attempt,c.thinkMs);
        c.ratingsUnavailable=false;
        if(intent){c.requestedRating=null;submitGrade(c,intent);}
        return;
      }catch{/* Check whether this attempt actually changed or left the queue. */}
      const key=c.entry.taskKey, task=backend.readProjection().tasks[key];
      const options=customRun?.options;
      const eligible=options?backend.customSession({...options,untilDone:true}).entries:backend.queue({module:c.entry.module});
      let entry=eligible.find(item=>item.taskKey===key);
      if(!entry&&!options&&c.attempt.learnAhead){
        const next=nextRapidFireStudy(backend,module,now());
        if(next?.entry.taskKey===key)entry=next.entry;
      }
      if(!entry){
        c.requestedRating=null;c.stale={submitted:false,persisted:false,reason:'not-eligible'};
      }else if(task&&(task.head!==c.attempt.parent||task.contentRevision!==c.attempt.contentRevision)){
        c.requestedRating=null;c.stale={submitted:false,persisted:false,reason:'card-updated'};
      }
    }catch{/* A local read can fail. Keep this card and the retry control. */}
    finally{
      c.refreshingRatings=false;endFlight();
      if(!disposed&&current===c&&!busy&&!pendingIntent&&!updateBoundary?.held)render();
    }
  }
  function advanceStudy(previousKey,source=lastInputSource,allowRequest=true){
    if(updateBoundary?.held)return;
    consumeStudyBoundary();
    if(customRun){customRun.source=source;advanceCustomSession(allowRequest);return;}
    let remaining=1,readyTaskKeys=null;const next=nextOrdinaryStudy(backend,ordinaryStudy,module,now(),previousKey,entries=>{remaining=readyCount(entries);readyTaskKeys=Object.freeze(entries.map(entry=>entry.taskKey));},activeSession?.backlog===true);
    if(next?.entry)start(next.entry,false,next.early,null,{source,remaining,readyTaskKeys});
    else if(!waitForBoundaryCards(allow=>advanceStudy(previousKey,source,allow),allowRequest))completeSitting();
  }
  function lockOperationControls(record){
    if(record.kind==='lookup')return;record.controls??=new Map();
    for(const control of root.querySelectorAll('input,textarea,select,[data-typed-submit],[data-manual-save],[data-save-weekdays],dialog button.primary:not([data-retry])')){if(!record.controls.has(control))record.controls.set(control,control.disabled);control.disabled=true;}
  }
  function unlockOperationControls(record){for(const [control,disabled] of record.controls??[])if(control.isConnected)control.disabled=disabled;record.controls?.clear();}
  function operationCopy(record=pendingOperation){
    const state=operationState(record?.result,record?.policy);
    if(state.reason==='native-receipt-limit')return state.persisted?'同期の保存確認記録が学習用ストレージの上限に達しました。記録は端末に保存されていますが、処理が止まっています。この画面と学習データを残し、保存領域の復旧を依頼してください。':'同期の保存確認記録が学習用ストレージの上限に達しました。保存できたかは未確認です。入力と元の操作を残しています。この画面と学習データを残し、保存領域の復旧を依頼してください。';
    if(state.reason==='storage-limit')return state.persisted?'学習用ストレージが上限に達しました。記録は端末に保存されていますが、処理が止まっています。この画面と学習データを残し、保存領域の復旧を依頼してください。':'学習用ストレージが上限に達しました。保存できたかは未確認です。入力と元の操作を残しています。この画面と学習データを残し、保存領域の復旧を依頼してください。';
    if(state.updateRequired)return state.persisted?'記録は端末に保存されています。アプリを更新してから処理状況を確認してください。':'アプリの更新が必要です。保存できたかは未確認です。入力と同じ操作は残しています。';
    if(state.reason==='event-too-large')return state.persisted?'記録は端末に保存されていますが、大きすぎるため処理できません。記録を残したまま対応方法を確認してください。':'入力が大きすぎるため、この操作を処理できません。保存状態を確認してから入力を見直してください。';
    if(state.reason==='identity-conflict')return '保存済み記録の照合に失敗しました。元の記録と操作を残しています。もう一度状況を確認してください。';
    return state.persisted?'記録は端末に保存されています。処理が完了していません。同じ記録の処理を再試行できます。':'保存できたか確認できません。入力と同じ操作を残しています。保存を再試行してください。';
  }
  function operationRole(){return ['storage-limit','native-receipt-limit'].includes(operationState(pendingOperation?.result,pendingOperation?.policy).reason)?'alert':'status';}
  function operationRetryLabel(){const state=operationState(pendingOperation?.result,pendingOperation?.policy);return ['storage-limit','native-receipt-limit'].includes(state.reason)?'保存領域の復旧後に確認':state.persisted?'保存済み記録の処理を再試行':'保存を再試行';}
  function retryOperation(){return pendingOperation?performOperation(pendingOperation):Promise.resolve(null);}
  async function performOperation(record){
    if(busy||disposed||updateBoundary?.held)return null;
    if(pendingOperation&&pendingOperation!==record){message('前の保存を先に確認してください。');return null;}
    pendingOperation=record;pendingIntent=record.intent??{commandId:record.key,type:record.kind};pendingAction=record.onSuccess;pendingObservation=!!record.policy?.observations?.length;
    busy=true;root.setAttribute('aria-busy','true');lockOperationControls(record);
    const endFlight=beginFlight('operation');
    try{
      if(!online())paintSharedStatus();
      for(const control of main.querySelectorAll('[data-grade]'))control.disabled=true;
      let result;try{result=await record.execute();}catch{result={kind:'failed',reason:'storage-failed'};}
      if(disposed)return null;
      result=retainOperationProof(record.result,result);record.result=result;busy=false;root.removeAttribute('aria-busy');
      if(!online())paintSharedStatus();
      const state=operationState(result,record.policy);
      if(state.phase==='pending'&&state.persisted)scheduleObservationSync();
      if(state.phase==='pending'){message(operationCopy(record));render();return result;}
      pendingOperation=null;pendingIntent=null;pendingAction=null;pendingObservation=false;unlockOperationControls(record);
      if(state.phase==='refused'){
        message(state.persisted?'記録は端末に保存されましたが、この操作は反映されませんでした。':'この操作は保存されていません。入力を確認してください。');
        if(record.intent?.type==='review'&&current===record.current)current.stale={submitted:true,persisted:state.persisted,reason:state.reason};
        record.onRefused?.(result);render();return result;
      }
      await record.onSuccess?.(result,state);if(!disposed)await updateStatus({presentation:true});return result;
    }finally{endFlight();}
  }
  function run(intent,onSuccess=pendingAction||(()=>{}),allowObservation=pendingObservation,extra={}) {
    if(updateBoundary?.held)return Promise.resolve(null);
    if(pendingOperation){if(pendingIntent?.commandId===intent.commandId)return retryOperation();message('前の保存を先に確認してください。');return Promise.resolve(null);}
    const record={key:intent.commandId,intent,kind:intent.type,current,onSuccess,policy:{observations:allowObservation?['practice-or-assisted']:[]},...extra};
    record.execute=()=>{const retry=record.attempted===true;record.attempted=true;return retry&&backend.resumeCommand?backend.resumeCommand(intent):backend.submitCommand(intent);};
    return performOperation(record);
  }
  function runInput(kind,input,execute,onSuccess,policy={}){
    if(updateBoundary?.held)return Promise.resolve(null);
    if(pendingOperation){message('前の保存を先に確認してください。');return Promise.resolve(null);}
    const original=structuredClone(input),record={key:kind+':'+(++operationSequence),kind,input:original,current,onSuccess,policy};record.execute=()=>execute(original);return performOperation(record);
  }
  function gradeIntent(c,rating){
    return c.attempt.mode==='practice'?backend.command('review',backend.practiceData(c.attempt,rating,c.thinkMs)):backend.reviewIntent?backend.reviewIntent(c.attempt,rating,c.thinkMs):backend.preview(c.attempt,c.thinkMs).intents[rating];
  }
  function submitGrade(c,intent){
    if(c.sameQuestion&&!c.sameQuestion())return;
    if(!ownsGrade(c))return requestInterrupted();
    const practice=c.attempt.mode==='practice';
    const admission={learnAhead:c.attempt.learnAhead,session:customRun?.options??c.attempt.session??null,run:customRun?{...customRun,remaining:[...customRun.remaining]}:null};
    run(intent,result=>{
      if(!practice&&activeSession){const projection=backend.readProjection(),review=projection.reviews.find(row=>row.id===result.eventId);if(operationState(result).phase==='applied'&&review?.install===backend.installation&&projection.outcomes?.[result.eventId]?.status==='applied'){if(!activeSession.eventIds.includes(result.eventId))activeSession.eventIds.push(result.eventId);sessionEvidence.record(activeSession.handle,{eventId:result.eventId,projection,durable:true});}}
      c.committed=true;clearPendingAttempt(c.entry.taskKey,c.attempt.id);if(!practice)lastReview={...result,entry:c.entry,thinkMs:c.thinkMs,...admission};
      if(customRun)customRun.completed++;
      const continuation=()=>advanceStudy(c.entry.taskKey,c.gradeSource||'pointer');
      const persisted=operationState(result,{observations:practice?['practice-or-assisted']:[]}).persisted;
      if(!(persisted&&updateBoundary?.hold(continuation))&&!updateBoundary?.held)continuation();
    },practice);
  }
  function grade(rating,source) {
    const c=current;
    if(disposed||updateBoundary?.held||busy||pendingIntent||pop||document.querySelector('dialog[open]')||c?.sessionInfoOpen||!c?.revealed||c.committed||c.ratingsUnavailable||c.stale||c.attempt.mode!=='scored'&&!customRun)return;
    if(c.sameQuestion&&!c.sameQuestion())return;
    if(!ownsGrade(c))return requestInterrupted();
    stopTrialAudio();
    let intent;
    try{intent=gradeIntent(c,rating);}
    catch{
      if(phonePresentation){c.requestedRating=rating;c.ratingsUnavailable=true;render();refreshPhoneRatings(c);}
      else{c.stale={submitted:false,persisted:false,reason:'card-updated'};render();}
      return;
    }
    c.gradeSource=source;lastCardActionAt=win.performance.now();main.querySelector('[data-card]')?.setAttribute('data-grade-source',source);submitGrade(c,intent);
  }
  async function requestCard(result,capture,source){
    if(updateBoundary?.held)return;
    if(!platform.requestCard){message('言葉を保存しました。カード作成の通信は準備中です。');return;}
    await submitFactory(factoryRequest(result,capture,{learner:backend.learner,source}));
  }
  async function submitFactory(request){
    if(updateBoundary?.held)return;
    let timeout;const endFlight=beginFlight('factory');
    try{
      const endRequest=beginFlight('factory-request');
      let pending;
      try{pending=Promise.resolve(platform.requestCard(request));}
      catch(error){endRequest();throw error;}
      const admitted=pending.then(value=>{endRequest();return value;},error=>{endRequest();throw error;});
      // The UI timeout only stops waiting; the admitted request keeps its own
      // flight until it actually settles so readiness cannot outrun it.
      admitted.catch(()=>{});
      const result=await Promise.race([admitted,new Promise((_,reject)=>{timeout=win.setTimeout(()=>reject(Error('factory-timeout')),10000);})]);
      if(disposed)return;if(result?.captureEventId!==request.captureEventId||!['queued','joined','already-card','held','ignored'].includes(result?.status)||['queued','joined','held'].includes(result.status)&&!result.jobId&&!(result.status==='held'&&result.reason==='daily-job-cap'))throw Error('factory-response');factoryRetry=null;message(result.status==='queued'||result.status==='joined'&&result.jobStatus!=='held'?'カード作成を依頼しました。校閲を終えてから届きます。':result.status==='already-card'?'この言葉のカードはすでにあります。':result.status==='held'&&result.reason==='daily-job-cap'?'今日のカード作成の上限を使い切りました。言葉の記録は保存しています。':result.status==='held'||result.status==='joined'&&result.jobStatus==='held'?'読み・語義の確認待ちとして保存しました。':'作成の希望を記録しました。');}
    catch{if(disposed)return;factoryRetry=request;message('言葉は保存しましたが、カード作成の依頼を送れませんでした。同じ依頼を再試行できます。');}
    finally{win.clearTimeout(timeout);if(!disposed){if(screen!=='finish')render();else updateStatus({presentation:true}).catch(()=>{});}endFlight();}
  }
  function resolveWord(surface) {
    const exact=catalog.filter(e=>e.contractId==='vocabulary.read.v1'&&[e.term,e.form].includes(surface));
    const unique=new Map(exact.map(e=>[e.noteGuid,e]));
    return unique.size===1?[...unique.values()][0]:null;
  }
  // The card can still be current when another word wins the same dictionary wait.
  let pendingWordLookup=null;
  function closePopover() { pendingWordLookup=null;const wasOpen=!!pop;stopSpeakSelection();stopWordSpeech();stopSpeakBlocks();pop?.position?.dispose();pop?.node.remove();pop=null;if(wasOpen&&!disposed&&screen==='study')focusStudyCard();updateBoundary?.sync(); }
  function needsLookupDictionary(entry,info){
    if(dictionary?.ownsLookupPassage?.(entry,info)&&typeof dictionary.hasLookupPassage==='function'&&typeof dictionary.ensureLookupPassage==='function')return !dictionary.hasLookupPassage(entry,info);
    const ctxText=info?.source?.context;
    const needsCard=typeof dictionary?.ensureCardPassages==='function'&&!(typeof dictionary.hasCardPassages==='function'&&dictionary.hasCardPassages(entry));
    const needsCtx=typeof ctxText==='string'&&ctxText&&typeof dictionary?.ensurePassageByText==='function'&&!(typeof dictionary.hasPassageByText==='function'&&dictionary.hasPassageByText(ctxText));
    return needsCard||needsCtx;
  }
  async function resolveLookupWord(entry,info){
    if(dictionary?.ownsLookupPassage?.(entry,info)&&typeof dictionary.hasLookupPassage==='function'&&typeof dictionary.ensureLookupPassage==='function'){
      if(!dictionary.hasLookupPassage(entry,info))await Promise.resolve(dictionary.ensureLookupPassage(entry,info)).catch(()=>{});
      return dictionary.resolve(info,entry);
    }
    const ctxText=info?.source?.context;
    if(typeof dictionary?.ensureCardPassages==='function'&&!(typeof dictionary.hasCardPassages==='function'&&dictionary.hasCardPassages(entry))){
      await Promise.resolve(dictionary.ensureCardPassages(entry)).catch(()=>{});
    }
    if(typeof ctxText==='string'&&ctxText&&typeof dictionary?.ensurePassageByText==='function'&&!(typeof dictionary.hasPassageByText==='function'&&dictionary.hasPassageByText(ctxText))){
      await Promise.resolve(dictionary.ensurePassageByText(ctxText)).catch(()=>{});
    }
    return dictionary?.resolve(info,entry);
  }
  async function openWord(info,anchor) {
    if(updateBoundary?.held||!current?.revealed||busy||pendingIntent)return;
    const previous=pop,chained=!!previous&&(!anchor||previous.node.contains(anchor));
    if(chained)anchor=previous.anchor;
    const lastWord=chained?previous.position?.anchorRect:null;
    closePopover();
    const owner=current,ownerAttempt=owner.attempt;
    const e=current.entry;
    const request=needsLookupDictionary(e,info)?{}:null;
    let resolved;
    if(request){
      pendingWordLookup=request;
      try {
        resolved=await resolveLookupWord(e,info);
        if(pendingWordLookup!==request)return;
      } finally {
        if(pendingWordLookup===request)pendingWordLookup=null;
      }
    } else resolved=dictionary?.resolve(info,e);
    if(disposed||updateBoundary?.held||screen!=='study'||current!==owner||current.attempt!==ownerAttempt||!current.revealed||current.entry!==e||busy||pendingIntent)return;
    const plan=planWordLookup(e,info,resolved,{dictionary,catalog,contentRevision:current.attempt.contentRevision,resolveWord});
    resolved=plan.resolved;
    const {publication,target,meaning,reading,reviewedEntry,hasEntry,capture,familiarityCapture,lookupTarget,lookupEntry,lexicalSource,readingPresentation}=plan;
    const p=backend.readProjection();
    const renderLookupEntry=(entry,options,lexicalSource=null)=>{
      const presentation=lookupReadingPresentation(e,info,entry,{lexicalSource});
      if(!presentation.passageReadings.length)return renderVocabularyEntry(document,entry,options);
      return h('div',{},renderVocabularyEntry(document,presentation.displayEntry,options),
        presentation.headwordReading?h('p',{class:'reading','data-lexical-reading':''},
          copy('span',lexicalSource==='card'?'カードの見出しの読み':'辞書の見出しの読み',lexicalSource==='card'?'Card headword reading':'Dictionary headword reading'),
          '：',h('span',{'data-vocabulary-source':''},presentation.headwordReading)):null);
    };
    const card=current,attempt=current.attempt,gate={card,applied:false,action:null,rating:null};let actionAccepted=false;
    const afterLookup=action=>{if(actionAccepted)return;actionAccepted=true;closePopover();if(!gate.applied){gate.action=action;return;}if(!pendingIntent&&!busy)action();};
    const openRelated=term=>afterLookup(()=>{query=term;wordFilter='all';wordPage=0;navigate('words');});
    const contextSentenceText=info.source?.context||(info.location==='definition'?e.defJa:e.ja)||'';
    const transferCandidate=findTransferSentence({
      targetTaskKey:lookupTarget?.taskKey,surface:lookupEntry.term||info.surface,
      reading:readingPresentation.passageReadings.length&&!lexicalSource?'':lookupEntry.reading,
      contextTaskKey:e.taskKey,contextSentence:contextSentenceText,catalog,
    });
    // A reviewed dictionary entry has its own action span. Keep the original
    // tap in the automatic capture. Use a single pair for the explicit request,
    // lookup of an existing request/draft, undo and the idempotency key.
    const requestPair=reviewedEntry?
      (familiarityCapture.resolution?.status==='reviewed-dictionary-exact'?
        {surface:familiarityCapture.surface,reading:familiarityCapture.reading}:null):
      familiarityCapture?.source?.tap&&familiarityCapture.targetTaskKey===e.taskKey?
        (familiarityCapture.reading?{surface:familiarityCapture.surface,reading:familiarityCapture.reading}:null):
        familiarityCapture?.resolution?.status==='dictionary'&&familiarityCapture.resolution.source==='JMdict'&&
        familiarityCapture.lemma===lookupEntry.term&&familiarityCapture.reading===lookupEntry.reading&&lookupEntry.reading?
          {surface:lookupEntry.term,reading:lookupEntry.reading}:
        reading||lookupTarget?.reading?{surface:info.surface,reading:reading||lookupTarget.reading}:null;
    const footerEl=h('div',{class:'word-popover-footer','data-word-sheet-footer':''});
    const renderWordFooter=()=>{
      const liveEligibility=()=>wordActionEligibility({
        targetTaskKey:lookupTarget?.taskKey??null,
        surface:requestPair?.surface||'',
        lemma:requestPair?(lookupEntry.term||info.surface):'',
        reading:requestPair?.reading||'',
        contextTaskKey:e.taskKey,
        sentenceHash:sentenceContextHash(contextSentenceText),
        contextSentence:contextSentenceText,
        intentProjection:readIntentProjection(),
        fsrsProjection:backend.readProjection(),
        drafts:readLocalDrafts(),
        catalog,
      });
      const elig=liveEligibility();
      const actions=[];
      if(elig.canStudyNext){
        actions.push(copyButton('次に学ぶ','Study next',()=>{commitIntent('queue-pin',{taskKey:lookupTarget.taskKey},renderWordFooter);},{class:'quiet','data-word-action':'study-next'}));
      }else if(elig.canUnpin){
        actions.push(copyButton('固定を外す','Unpin',()=>{commitIntent('queue-unpin',{taskKey:lookupTarget.taskKey},renderWordFooter);},{class:'quiet','data-word-action':'unpin'}));
      }
      if(elig.canSkip){
        actions.push(copyButton('スキップ','Skip',()=>{commitIntent('new-skip',{taskKey:lookupTarget.taskKey},renderWordFooter);},{class:'quiet','data-word-action':'skip'}));
      }else if(elig.canUnskip){
        actions.push(copyButton('スキップ解除','Unskip',()=>{commitIntent('new-unskip',{taskKey:lookupTarget.taskKey},renderWordFooter);},{class:'quiet','data-word-action':'unskip'}));
      }
      if(elig.canPracticeOnce){
        actions.push(copyButton('1回だけ練習','Practice once',()=>{
          openPracticeOnce({
            surface:lookupEntry.term||info.surface,printedSurface:info.surface,printedSpan:info.span,
            reading:readingPresentation.passageReadings.length&&!lexicalSource?'':lookupEntry.reading||'',
            meaning:lookupEntry.meaning||meaning||'',
            contextSentence:contextSentenceText,
            transferSentence:transferCandidate?{taskKey:transferCandidate.taskKey,ja:transferCandidate.ja,en:transferCandidate.en}:null,
          });
        },{class:'quiet','data-word-action':'practice-once'}));
      }
      if(elig.canMakeCard&&requestPair){
        actions.push(copyButton('カードを作る','Make a card',event=>{
          if(disposed||!event.currentTarget?.isConnected)return;
          if(!liveEligibility().canMakeCard)return renderWordFooter();
          const reqData={...requestPair,contextTaskKey:e.taskKey,sentenceHash:sentenceContextHash(contextSentenceText),contextSentence:contextSentenceText};
          reqData.idempotencyKey=cardRequestIdempotencyKey(reqData);
          commitIntent('card-request',reqData,renderWordFooter);
        },{class:'quiet','data-word-action':'make-card'}));
      }
      if(elig.canUndo&&elig.undoTargetCmdId){
        actions.push(copyButton('元に戻す','Undo',event=>undoWordIntent(event,elig,liveEligibility,renderWordFooter),{class:'quiet','data-word-action':'undo-intent'}));
      }
      const badge=elig.durability?copy('span',elig.durability==='durable'?'保存済み':'同期待ち',elig.durability==='durable'?'Saved':'Pending',{class:'intent-durability-badge','data-intent-durability':elig.durability}):null;
      footerEl.replaceChildren(h('div',{class:'word-popover-footer-actions'},...actions),...(badge?[badge]:[]));
      localize();
    };
    const comparison=reviewedTokenReference(e,info,dictionary);
    const node=h('aside',{class:'word-popover',role:'dialog','aria-label':`${info.surface}の言葉`},
      button('閉じる',closePopover,{class:'popover-close'}),
      ...readingPresentation.passageReadings.map(proof=>h('p',{'data-reviewed-passage-reading':''},
        copy('span','本文の読み','Reading in this passage'),'：',h('span',{'data-vocabulary-source':''},`${proof.surface}（${proof.reading}）`))),
      reviewedEntry||hasEntry?renderLookupEntry(lookupEntry,{dictionary,hideUnavailable:!!reviewedEntry||!target,onWord:nested=>openWord({...nested,depth:(info.depth||1)+1},null),relatedWords:catalog},lexicalSource):publication?.unconfirmed?h('h2',{'data-vocabulary-entry':''},info.surface):h('div',{},h('h2',{'data-vocabulary-entry':''},info.surface),h('p',{},'この語は辞書に見つかりませんでした。記録して確認に回します。')),
      info.surface!==lookupEntry.term?h('p',{class:'surface-form'},h('span',{'data-interface-copy':''},'本文のタップ'),'：',h('span',{'data-vocabulary-source':''},info.surface)):null,
      lookupTarget?button('この言葉のカードへ',()=>openRelated(lookupTarget.term),{class:'text-link','data-dictionary-card':''}):null,
      !reviewedEntry&&resolved?.kind==='chunk'?h('div',{class:'lookup-parts','data-lookup-chunk':''},h('h3',{},'組み立て'),...resolved.parts.map(part=>fold(h('span',{'data-vocabulary-source':''},`${part.surface} → ${part.lemma||part.surface}`),renderLookupEntry({term:part.lemma||part.surface,reading:part.reading,meaning:part.glosses?.join('; '),source:part.source||null},{dictionary,hideUnavailable:true},part.source==='deck'?'card':['JMdict','KANJIDIC2'].includes(part.source)?'dictionary':null),part.deck?button('この言葉のカードへ',()=>openRelated(part.deck.term),{class:'text-link'}):null)),resolved.grammar?h('div',{'data-chunk-grammar':''},h('h3',{'data-vocabulary-source':''},resolved.grammar.term),h('p',{lang:'en'},resolved.grammar.meaning),button('文法カードへ',()=>openRelated(resolved.grammar.term),{class:'text-link','data-grammar-card':''})):null):null,
      comparison?h('details',{class:'fold','data-word-comparison':''},
        h('summary',{},copy('span','辞書の語と比べる','Compare a dictionary entry'),' · ',
          h('span',{'data-vocabulary-source':'',lang:'ja'},comparison.surface)),
        h('p',{'data-lexical-reading':''},copy('span','辞書の見出しの読み','Dictionary headword reading'),'：',
          h('span',{'data-vocabulary-source':'',lang:'ja'},comparison.lemma+'（'+comparison.reading+'）')),
        h('p',{'data-vocabulary-source':'',lang:'en'},comparison.glosses.join(' · ')),
        h('p',{class:'secondary','data-dictionary-source':''},'JMdict · EDRDG · CC BY-SA 4.0')):null,
      h('details',{class:'capture-help'},
        copy('summary','覚え具合を記録','Record familiarity',{'data-capture-summary':'','data-interface-layout':'inline'}),
        copy('p','「知らない」は、この語のカード作成を依頼します。「うろ覚え」も、デッキにない語なら作成を依頼します。「知っている」は記録だけです。'+gradeScopeCopy(e)[0],'Unknown requests a card for this word. Not sure also requests one if the word is not already in your deck. Know it only records familiarity. '+gradeScopeCopy(e)[1],{class:'secondary','data-capture-help':''})),
      h('div',{class:'capture-actions'},...[['unknown','知らない'],['unsure','うろ覚え'],['known','知っている']].map(([kind,label])=>button(label,()=>afterLookup(()=>{
        if(pendingIntent||busy)return;const intent=backend.captureCommand(attempt,{...familiarityCapture,kind}),payload=intent.type==='capture-boost'?intent.data.capture:intent.data;
        run(intent,async result=>{if(kind==='unknown'||kind==='unsure'&&!familiarityCapture.targetTaskKey)await requestCard(result,payload,'tap');else message(kind==='unsure'?'迷いを記録しました。':'知っているという記録を残しました。');if(!disposed&&screen!=='finish')render();});
      })))),publication?.unconfirmed&&resolved?.kind==='pending'?
        copy('p','この文での読みは未確認です。','The reading in this passage is unconfirmed.',{class:'secondary','data-dictionary-source':'','data-passage-reading-held':''}):
        h('p',{class:'secondary','data-dictionary-source':''},reviewedEntry?`${reviewedEntry.source} · EDRDG · CC BY-SA 4.0`:resolved?.kind==='chunk'?'語のまとまり · 配布デッキ / JMdict':target?'配布デッキ · 本棚にあります。':resolved?.kind==='dictionary'?'JMdict · EDRDG · CC BY-SA 4.0':resolved?.kind==='kanji'?'KANJIDIC2 · EDRDG · CC BY-SA 4.0':'辞書未収録 · 読み・語義の確認待ち'),
      publication?.unconfirmed&&resolved?.kind==='chunk'?copy('p','このまとまり全体の読みは未確認です。','The reading of the full expression is unconfirmed.',{class:'secondary','data-passage-reading-held':''}):null,
      footerEl);
    renderWordFooter();
    const wordSpeak=publication?.unconfirmed?null:speakWordButton(lookupEntry,lookupTarget,card);
    if(wordSpeak){
      const term=node.querySelector('.term-block'),head=term?.querySelector('h1')??node.querySelector('h2[data-vocabulary-entry]');
      if(head)head.after(wordSpeak);else term?.append(wordSpeak);
    }
    const sourcePassage=anchor?.closest('[data-passage]');
    const passageIndex=[...main.querySelectorAll('[data-passage]')].indexOf(sourcePassage);
    const wordIndex=sourcePassage?[...sourcePassage.querySelectorAll('[data-word]')].indexOf(anchor):-1;
    const record={node,anchor};pop=record;root.append(node);localize();
    record.position=watchWordPopover(node,()=>{
      if(!record.anchor?.isConnected&&passageIndex>=0&&wordIndex>=0){
        record.anchor=main.querySelectorAll('[data-passage]')[passageIndex]?.querySelectorAll('[data-word]')[wordIndex]??null;
      }
      return record.anchor;
    },()=>[...main.querySelectorAll('[data-grade],[data-decision-panel] button,[data-retry-panel] button,.study-actions button')],lastWord);
    node.querySelector('button').focus({preventScroll:true});
    const intent=backend.captureCommand(attempt,capture);
    await run(intent,async()=>{
      gate.applied=true;if(gate.action){await gate.action();return;}render();
    },false,{kind:'lookup',lookupGate:gate});
  }

  function kanjiPanel(entry) {
    const div=renderVocabularyRelated(document,entry,{onWord:openWord,relatedWords:catalog,dictionary,locale:interfaceLanguage,onRelated:e=>{query=e.term;navigate('words');}});
    div.append(button('Macの辞書で調べる',()=>platform.openDictionary?.(entry.term),{disabled:!platform.openDictionary,class:'quiet','data-interface-copy':''}),!platform.openDictionary?h('p',{class:'secondary','data-interface-copy':''},'Macのシステム辞書は未通信です。'):null);return div;
  }
  function repair(task,data,onSuccess){return run(backend.command('repair',{taskKey:task.taskKey,parent:task.head,...data}),onSuccess);}
  function leechPanel(task) {
    const sibling=catalog.find(e=>e.noteGuid===task.noteGuid&&e.contractId===task.contract&&e.taskKey!==task.taskKey&&!backend.readProjection().tasks[e.taskKey].card);
    return h('div',{class:'leech'},h('h2',{},'このカードを整える'),h('p',{},`このカードだけで ${task.card.lapses} 回のつまずき。文脈を変える、ヒントを付ける、休ませる。`),
      button('別の文脈へ',()=>repair(task,{action:'swap',replacementTaskKey:sibling.taskKey,replacementParent:backend.readProjection().tasks[sibling.taskKey].head},()=>render()),{disabled:!sibling}),
      button('ヒントを付ける',()=>hintDialog(task)),button('休ませる',()=>repair(task,{action:'suspend'},()=>navigate('today'))),
      button('このまま続ける',()=>repair(task,{action:'keep'},()=>render())));
  }
  function dialog(title,body,save) {
    const node=h('dialog',{},h('form',{method:'dialog'},h('h2',{},title),body,h('div',{class:'dialog-actions'},button('キャンセル',()=>{if(busy)return;node.close();node.remove();syncStudyRecallTimer();if(pendingIntent)render();}),button('記録する',()=>{if(busy||pendingIntent)return;save(()=>{node.close();node.remove();syncStudyRecallTimer();});},{class:'primary'}))));
    node.addEventListener('close',()=>{syncStudyRecallTimer();updateBoundary?.sync();});root.append(node);node.showModal();syncStudyRecallTimer();localize();updateBoundary?.sync();return node;
  }
  function hintDialog(task){const input=h('textarea',{'aria-label':'ヒント',required:true});dialog('このカードのヒント',input,close=>{if(input.value.trim())repair(task,{action:'hint',hint:input.value.trim()},()=>{close();message('ヒントを記録しました。');render();});});}
  function correctionDialog(){const owner=current,attempt=current.attempt,input=h('textarea',{'aria-label':'気になったところ',required:true});dialog('気になったところ',input,close=>{
    if(!input.value.trim()||current!==owner||current.attempt!==attempt||current.committed)return;
    const e=owner.entry,form=e.form||e.term;
    const vocabulary=e.contractId==='vocabulary.read.v1'&&!e.manual;
    const span=vocabulary?vocabularyOccurrence(e).span:null;
    if(vocabulary&&!span)return;
    const start=span?.start??Math.max(0,e.ja.indexOf(form));
    const capture={surface:form,kind:'correction',location:current.revealed?'passage':'typed',contextTaskKey:e.taskKey,contentRevision:current.attempt.contentRevision,revealed:!!current.revealed,
      span:span??{start,end:start+form.length,unit:'utf16-code-unit'},targetTaskKey:null,source:{venue:'standalone-qa',note:input.value.trim(),context:e.ja}};
    run(backend.captureCommand(current.attempt,capture),()=>{close();message('訂正の希望を記録しました。内容監査への配信は通信待ちです。');render();});});}
  function expireLastReview(){
    if(!lastReview)return;
    const p=backend.readProjection(),review=p.reviews.find(row=>row.id===lastReview.eventId),at=now(),today=backend.todayAllowance?.()??dayBounds(at,p.settings.learnerTimezone);
    if(!review||!Number.isSafeInteger(review.at)||review.at<today.startsAt||review.at>=today.endsAt)lastReview=null;
  }
  function undoLast(){stopTrialAudio();if(parkedStudy)return message('中断中の学習に戻ってから、別のカードを開いてください。');expireLastReview();const previous=lastReview;if(!previous)return;const p=backend.readProjection(),task=p.tasks[previous.entry.taskKey],effect=task&&p.effects[task.head];if(!effect||effect.root!==previous.eventId)return message('このカードは現在の状態から戻せません。');run(backend.command('undo',{taskKey:task.taskKey,parent:task.head,target:effect.root}),()=>{lastReview=null;customRun=previous.run?{...previous.run,remaining:[...previous.run.remaining]}:null;const review=p.reviews.find(row=>row.id===previous.eventId),labels=GRADES.find(([value])=>value===review?.effectiveRating),pressed=GRADES.find(([value])=>value===review?.rawRating),capped=review?.rawRating!==review?.effectiveRating;start(previous.entry,false,previous.learnAhead,previous.session,{source:'key',restore:{thinkMs:previous.thinkMs},preserveRun:!!previous.run});showToast(`[${capped?pressed?.[1]+' → ':''}${labels?.[1]||'評価'}]を元に戻しました`,`Undid [${capped?pressed?.[2]+' → ':''}${labels?.[2]||'rating'}]`);});}
  function wordsScreen(){
    reconcileUnknownFactoryRows();
    const generation=++provisionalGeneration;
    let readGeneration=0;
    const provisionalList=h('div',{class:'provisional-list','data-provisional-list':''});
    let factoryDraftRows=[];
    const normalizeFactoryDraft=(item)=>item&&typeof item==='object'?({
      draftId:item.draftId||`factory:${item.jobId||item.term||''}`,
      jobId:item.jobId??null,
      word:item.word||item.term||'',
      term:item.term||item.word||'',
      reading:item.reading||'',
      meaning:item.meaning||'',
      example:item.example||item.passage?.ja||'',
      note:item.note||'',
      taskKey:item.taskKey??null,
      reviewed:item.reviewed===true,
      reviewedContentHash:item.reviewedContentHash||item.contentSha256||null,
      ...(item.reviewInvalidated===true?{reviewInvalidated:true}:{}),
      ...(item.discardPendingSync===true||item.status==='discarded-pending-journal'?{discardPendingSync:true,nativeRevoked:item.nativeRevoked===true}:{}),
      ...(typeof item.nativeRevoked==='boolean'?{nativeRevoked:item.nativeRevoked}:{}),
      source:'factory',
    }):null;
    if(Array.isArray(platform.factoryDrafts))factoryDraftRows=platform.factoryDrafts.map(normalizeFactoryDraft).filter(Boolean);
    async function paintProvisional(){
      if(disposed||generation!==provisionalGeneration)return;
      const read=++readGeneration;
      let result;
      try{
        if(typeof platform.provisionalCards!=='function')throw Error('provisional-unavailable');
        result=await platform.provisionalCards();
      }catch{
        if(!disposed&&read===readGeneration&&generation===provisionalGeneration)provisionalList.replaceChildren();
        return;
      }
      if(disposed||read!==readGeneration||generation!==provisionalGeneration||screen!=='words'||!provisionalList.isConnected)return;
      const rows=provisionalRows(result,{catalog});
      factoryDraftRows=[...(Array.isArray(platform.factoryDrafts)?platform.factoryDrafts:[]),...(Array.isArray(result?.cards)?result.cards:[])].map(normalizeFactoryDraft).filter(Boolean);
      provisionalList.replaceChildren(
        ...rows.beingChecked.map(r=>h('div',{class:'word-row','data-provisional':r.jobId},h('strong',{},r.term),
          h('span',{},r.reading),copy('span','確認中','being checked',{class:'badge'}),r.meaning?h('span',{},r.meaning):null)),
        ...rows.pulled.map(r=>h('div',{class:'word-row','data-pulled':r.jobId},h('strong',{},r.term),h('span',{},r.reason))));
      localize();
      // A word still being checked has no card yet: its row reads the word in a word voice (lead 2107 §2).
      if(dynamicSpeechAvailable())for(const row of provisionalList.querySelectorAll('[data-provisional]')){
        const term=row.querySelector(':scope > strong');
        if(term)mountScreenSpeakBlock(row,'provisional',term.textContent);
      }
      if(wordFilter==='drafts')refreshRows();
    }
    provisionalListener=()=>{if(!disposed&&screen==='words')paintProvisional();};
    win.addEventListener('nihongo-provisional-changed',provisionalListener);
    paintProvisional();
    const section=h('section',{},h('h1',{},'単語とカード'),h('p',{class:'secondary'},'文法の意味と想起は、別々のカードとして記録します。'),provisionalList);
    const input=h('input',{type:'search',placeholder:'言葉・読み・意味を検索','aria-label':'言葉を検索',value:query,oninput:e=>{query=e.target.value;wordPage=0;refreshRows();}});
    const filter=h('select',{'aria-label':'カードの状態','data-words-filter':'',onchange:e=>{wordFilter=e.target.value;wordPage=0;refreshRows();}},...[['all','すべて'],['encounters','読書の出会い'],['drafts','下書き'],['suspended','休ませているカード'],['leech','つまずき5回以上'],['held','カード作成の依頼']].map(([s,label])=>h('option',{value:s,...(s==='held'?{'data-interface-option':''}:{})},label)));filter.value=wordFilter;
    const wordsTabs=h('div',{class:'words-tabs','data-words-tabs':'',role:'tablist','aria-label':'単語の表示'},
      ...[['all','すべて','All'],['encounters','読書の出会い','Reading Encounters'],['drafts','下書き','Drafts'],['held','作成依頼','Requests']].map(([id,ja,en])=>copyButton(ja,en,()=>{wordFilter=id;filter.value=id;wordPage=0;refreshRows();},{role:'tab','data-words-tab':id,'aria-selected':String(wordFilter===id),class:wordFilter===id?'quiet active':'quiet'})));
    const rows=h('div',{class:'word-list'});
    const historicalSelected=new Map();
    let editingDraftId=null;
    let visibleCaptures=[];
    function syncWordsTabState(){
      for(const tab of wordsTabs.querySelectorAll('[data-words-tab]')){
        const active=tab.dataset.wordsTab===wordFilter;
        tab.setAttribute('aria-selected',String(active));
        tab.classList.toggle('active',active);
      }
    }
    function paintFactoryRows(){
      if(disposed||screen!=='words'||wordFilter!=='held')return;
      rows.replaceChildren();for(const c of visibleCaptures){const status=factoryStatuses.read(c.id),entry=status.taskKey?catalog.find(e=>e.taskKey===status.taskKey):null;
        rows.append(h('div',{class:'word-row',...(captureReadingHeld(c)?{'data-passage-reading-held':''}:{}),'data-factory-capture':c.id,'data-factory-state':status.kind},h('div',{},h('strong',{'data-vocabulary-entry':'','data-learner-typed':''},c.surface),h('span',{'data-factory-label':''},status.label),status.reasonLabel?h('small',{'data-factory-reason':''},status.reasonLabel):null,status.loading?h('small',{},'状況を確認中…'):status.failed?h('small',{},'状況を読み取れませんでした。'):!status.supported?h('small',{},'この端末では状況確認に未対応です。'):null),entry?button('このカードを開く',()=>{const latest=factoryStatuses.read(c.id);if(latest.kind==='ready'&&latest.taskKey===entry.taskKey)start(entry,true);},{class:'quiet','data-factory-open':entry.taskKey}):null));}
      if(!visibleCaptures.length)rows.append(h('p',{class:'empty'},'カード作成の依頼はありません。'));
      localize();syncScreenSpeakBlocks();
    }
    function refreshRows(){const p=backend.readProjection();syncWordsTabState();factoryStatuses.leave();rows.replaceChildren();
      if(wordFilter==='encounters'){
        section.querySelector('[data-factory-controls]')?.remove();refreshFactoryRows=()=>{};
        const collect=projection=>projectReadingEncounters({captures:projection.captures,intentProjection:readIntentProjection(),fsrsProjection:projection,catalog,dictionary,drafts:readLocalDrafts()});
        const encounters=collect(p)
          .filter(row=>`${row.surface} ${row.lemma} ${row.reading} ${row.contextSentence}`.toLowerCase().includes(query.toLowerCase()));
        const wrap=h('div',{class:'reading-encounters','data-reading-encounters':''});
        for(const row of encounters){
          const signalLabels={unknown:['知らない','Unknown'],unsure:['うろ覚え','Not sure'],known:['知っている','Know it'],lookup:['確認','Looked up']};
          const [sigJa,sigEn]=signalLabels[row.signal]||signalLabels.lookup;
          const actionButtons=[];
          if(row.canPracticeOnce){
            actionButtons.push(copyButton('1回だけ練習','Practice once',()=>openPracticeOnce({surface:row.practiceHead?.surface||row.surface,printedSurface:row.surface,reading:row.practiceHead?.reading||row.reading,meaning:catalog.find(e=>e.taskKey===row.targetTaskKey)?.meaning||'',contextSentence:row.contextSentence,transferSentence:row.transferSentence}),{class:'quiet','data-encounter-action':'practice-once'}));
          }
          if(row.eligibility.canStudyNext&&row.targetTaskKey){
            actionButtons.push(copyButton('次に学ぶ','Study next',()=>{commitIntent('queue-pin',{taskKey:row.targetTaskKey},refreshRows);},{class:'quiet','data-encounter-action':'study-next'}));
          }else if(row.eligibility.canUnpin&&row.targetTaskKey){
            actionButtons.push(copyButton('固定を外す','Unpin',()=>{commitIntent('queue-unpin',{taskKey:row.targetTaskKey},refreshRows);},{class:'quiet','data-encounter-action':'unpin'}));
          }
          if(row.eligibility.canSkip&&row.targetTaskKey){
            actionButtons.push(copyButton('スキップ','Skip',()=>{commitIntent('new-skip',{taskKey:row.targetTaskKey},refreshRows);},{class:'quiet','data-encounter-action':'skip'}));
          }else if(row.eligibility.canUnskip&&row.targetTaskKey){
            actionButtons.push(copyButton('スキップ解除','Unskip',()=>{commitIntent('new-unskip',{taskKey:row.targetTaskKey},refreshRows);},{class:'quiet','data-encounter-action':'unskip'}));
          }
          const liveEligibility=()=>collect(backend.readProjection()).find(item=>item.id===row.id&&item.targetTaskKey===row.targetTaskKey&&
            item.contextTaskKey===row.contextTaskKey&&item.contextSentence===row.contextSentence&&item.sentenceHash===row.sentenceHash&&
            item.reading===row.reading&&item.surface===row.surface&&item.dictionaryHead?.surface===row.dictionaryHead?.surface)?.eligibility;
          if(row.eligibility.canMakeCard){
            actionButtons.push(copyButton('カードを作る','Make a card',event=>{
              if(disposed||!event.currentTarget?.isConnected)return;
              if(!liveEligibility()?.canMakeCard)return refreshRows();
              commitIntent('card-request',{surface:row.dictionaryHead?.surface||row.surface,reading:row.reading,contextTaskKey:row.contextTaskKey,
                contextSentence:row.contextSentence,...(row.sentenceHash?{sentenceHash:row.sentenceHash}:{})},refreshRows);
            },{class:'quiet','data-encounter-action':'make-card'}));
          }
          if(row.eligibility.canUndo&&row.eligibility.undoTargetCmdId){
            actionButtons.push(copyButton('元に戻す','Undo',event=>undoWordIntent(event,row.eligibility,liveEligibility,refreshRows),{class:'quiet','data-encounter-action':'undo-intent'}));
          }
          wrap.append(h('div',{class:'word-row encounter-row',...(row.readingHeld?{'data-passage-reading-held':''}:{}),'data-encounter-row':'','data-encounter-surface':row.surface,'data-encounter-count':String(row.count)},
            h('div',{class:'encounter-info'},
              h('div',{class:'encounter-head'},
                h('strong',{'data-vocabulary-entry':''},row.surface),
                row.dictionaryHead?h('span',{class:'reading','data-vocabulary-entry':'',lang:'ja'},
                  '→ '+row.dictionaryHead.surface+'（'+row.dictionaryHead.reading+'）'):
                  row.reading?h('span',{class:'reading','data-vocabulary-entry':''},row.reading):null,
                copy('span',sigJa,sigEn,{class:'encounter-signal','data-encounter-signal':row.signal}),
                row.count>1?copy('span',`${row.count}回`,`${row.count}x`,{class:'encounter-count'}):null),
              row.contextSentence?h('small',{class:'encounter-sentence','data-vocabulary-source':''},row.contextSentence):null),
            h('div',{class:'row-actions'},...actionButtons)));
        }
        if(!encounters.length)wrap.append(copy('p','まだ読書の出会いはありません。','No reading encounters yet.',{class:'empty'}));
        rows.append(wrap);localize();syncScreenSpeakBlocks();return;
      }
      if(wordFilter==='drafts'){
        section.querySelector('[data-factory-controls]')?.remove();refreshFactoryRows=()=>{};
        const intentProj=readIntentProjection();
        const wrap=h('div',{class:'words-drafts','data-words-drafts':''});
        const draftContentHash=(d)=>payloadHash({
          term:String(d.term??d.word??'').trim(),
          word:String(d.word??d.term??'').trim(),
          reading:String(d.reading??'').trim(),
          meaning:String(d.meaning??'').trim(),
          example:String(d.example??d.passage?.ja??'').trim(),
          note:String(d.note??'').trim(),
        });
        const localDrafts=readLocalDrafts();
        const mergedDraftMap=new Map();
        for(const fd of factoryDraftRows){if(fd?.draftId)mergedDraftMap.set(fd.draftId,fd);}
        for(const ld of localDrafts){
          if(!ld?.draftId)continue;
          const base=mergedDraftMap.get(ld.draftId);
          mergedDraftMap.set(ld.draftId,base?{...base,...ld}:ld);
        }
        // Keep any factory-only draft whose discard failed (e.g. journal ENOSPC after native removal)
        // visible with its error banner and Retry control until discard durably succeeds.
        for(const [failedId,rec] of failedDiscardDrafts.entries()){
          if(!mergedDraftMap.has(failedId)&&rec?.draft)mergedDraftMap.set(failedId,rec.draft);
        }
        const assertRevokeSucceeded=(res)=>{
          if(res&&typeof res==='object'&&(res.status==='unknown'||res.ok===false)){
            throw Error('factory-draft-revoke-failed');
          }
        };
        const visibleDrafts=[...mergedDraftMap.values()].filter(d=>d&&intentProj.drafts[d.draftId]?.disposition!=='discard'&&`${d.word||d.term||''} ${d.reading||''} ${d.meaning||''}`.toLowerCase().includes(query.toLowerCase()));
        for(const draft of visibleDrafts){
          const confirmed=intentProj.drafts[draft.draftId]??null;
          const needsReReview=draft.reviewInvalidated===true;
          const hasTaskKey=typeof draft.taskKey==='string'&&draft.taskKey.trim().length>0;
          const discardFailure=failedDiscardDrafts.get(draft.draftId)??null;
          const isDiscardPendingSync=draft.discardPendingSync===true||draft.nativeRevoked===true||discardFailure?.draft?.nativeRevoked===true;
          const discardError=discardFailure?.message??(isDiscardPendingSync?'端末から破棄済みです。記録を完了するため再試行してください。':null);
          const actionsBlocked=needsReReview||isDiscardPendingSync;
          const canStudyNext=!actionsBlocked&&hasTaskKey;
          const editError=failedEditDrafts.get(draft.draftId)??null;
          const isEditing=!isDiscardPendingSync&&editingDraftId===draft.draftId;
          // Revalidate the exact draft and command the reader saw. In
          // particular, a delayed Save must not resurrect a discarded draft.
          const currentDraft=()=>{
            const latest=readIntentProjection(),key=hasTaskKey?draft.taskKey.trim():null;
            const local=items=>items.find(item=>item?.draftId===draft.draftId);
            return latest.drafts[draft.draftId]?.cmdId===confirmed?.cmdId&&
              (!key||latest.taskStates?.[key]?.cmdId===intentProj.taskStates?.[key]?.cmdId)&&
              JSON.stringify(local(localDrafts))===JSON.stringify(local(readLocalDrafts()));
          };
          const draftAction=run=>async event=>{
            event.preventDefault();
            if(disposed||updateBoundary?.held||!event.currentTarget?.isConnected||pendingDraftActions.has(draft.draftId))return;
            if(!currentDraft())return refreshRows();
            pendingDraftActions.add(draft.draftId);
            try{await run(event);}finally{pendingDraftActions.delete(draft.draftId);}
          };
          const submitNonDiscard=async(disposition)=>{
            if(needsReReview||isDiscardPendingSync){
              if(isDiscardPendingSync)message('この下書きはすでに破棄処理中です。再試行して破棄を完了してください。');
              return;
            }
            if(disposition==='save-and-study-next'&&!hasTaskKey){
              message('この下書きはまだ学習カードに対応付けられていません。');
              return;
            }
            const payload={draftId:draft.draftId,disposition,taskKey:hasTaskKey?draft.taskKey.trim():null,contentHash:draft.contentHash??draftContentHash(draft)};
            try{
              const res=await Promise.resolve(platform.submitDraftDisposition?.(payload,draft));
              assertRevokeSucceeded(res);
              if(!currentDraft()){if(!disposed)refreshRows();return;}
              await appendIntent('draft-confirm',payload);
              failedDiscardDrafts.delete(draft.draftId);
            }catch{
              message('下書きの状態を更新できませんでした。');
            }
            if(!disposed)refreshRows();
          };
          const submitDiscard=async()=>{
            // Prefer the Intent Journal's actually-recorded confirmed taskKey first so if restaging
            // changed the passage from task A to task B, Retry discard unpins the actual pinned task A.
            const confirmedTaskKey=typeof confirmed?.taskKey==='string'&&confirmed.taskKey.trim().length>0?confirmed.taskKey.trim():null;
            const resolvedDiscardTaskKey=confirmedTaskKey??(hasTaskKey?draft.taskKey.trim():null);
            const payload={draftId:draft.draftId,disposition:'discard',taskKey:resolvedDiscardTaskKey,contentHash:draft.contentHash??draftContentHash(draft)};
            let nativeRevoked=draft.nativeRevoked===false?false:(draft.nativeRevoked===true||draft.discardPendingSync===true||discardFailure?.draft?.nativeRevoked===true);
            try{
              // Await native revocation BEFORE recording discard & hiding the row.
              // If native revocation already succeeded on a prior attempt (or before app restart via
              // durable revoked tombstone) and only journal persistence failed (e.g. ENOSPC),
              // retry journal persistence directly without re-revoking.
              if(!nativeRevoked&&typeof platform.submitDraftDisposition==='function'){
                const res=await Promise.resolve(platform.submitDraftDisposition(payload,draft));
                assertRevokeSucceeded(res);
                nativeRevoked=true;
              }
              await appendIntent('draft-confirm',payload);
              failedDiscardDrafts.delete(draft.draftId);
              failedEditDrafts.delete(draft.draftId);
              draftEditValues.delete(draft.draftId);
              if(editingDraftId===draft.draftId)editingDraftId=null;
            }catch{
              failedDiscardDrafts.set(draft.draftId,{
                draft:{...draft,nativeRevoked,...(nativeRevoked?{discardPendingSync:true}:{})},
                message:'下書きを破棄できませんでした。再試行できます。',
              });
              message('下書きを破棄できませんでした。');
            }
            if(!disposed)refreshRows();
          };
          const cardNode=h('div',{class:'word-row draft-card','data-draft-card':draft.draftId,'data-review-invalidated':String(needsReReview),'data-discard-pending-sync':String(isDiscardPendingSync)},
            h('div',{class:'draft-info'},
              h('strong',{'data-vocabulary-entry':''},draft.word||draft.term||''),
              draft.reading?h('span',{class:'reading','data-vocabulary-entry':''},draft.reading):null,
              draft.meaning?h('small',{},draft.meaning):null,
              (draft.example||draft.passage?.ja)?h('small',{class:'draft-example','data-vocabulary-source':''},draft.example||draft.passage?.ja):null,
              draft.note?h('small',{class:'draft-note'},draft.note):null,
              needsReReview?copy('small','編集済み・再確認が必要','Edited — needs re-review',{class:'draft-review-warning','data-edit-invalidated-review':''}):null,
              discardError?copy('small','破棄できませんでした。もう一度試してください。','Could not discard draft — try again.',{class:'draft-review-warning','data-draft-discard-error':draft.draftId}):null,
              confirmed?(()=>{const labels={save:['保存済み','Saved'],'add-to-study':['学習に追加済み','Added to study'],'save-and-study-next':['次に学ぶ設定','Study next'],discard:['破棄済み','Discarded']};const [dJa,dEn]=labels[confirmed.disposition]||['記録済み','Recorded'];return copy('small',dJa,dEn,{'data-draft-disposition':confirmed.disposition});})():null),
            h('div',{class:'row-actions draft-actions'},
              copyButton(isEditing?'編集を閉じる':'編集',isEditing?'Close editor':'Edit',()=>{
                if(isDiscardPendingSync)return;
                if(isEditing){
                  editingDraftId=null;
                  failedEditDrafts.delete(draft.draftId);
                  draftEditValues.delete(draft.draftId);
                }else{
                  editingDraftId=draft.draftId;
                }
                refreshRows();
              },{class:'quiet',disabled:isDiscardPendingSync,'data-draft-edit':draft.draftId}),
              copyButton('保存のみ','Save',draftAction(()=>submitNonDiscard('save')),{class:'quiet',disabled:actionsBlocked,'data-draft-action':'save'}),
              copyButton('学習に追加','Add to study',draftAction(()=>submitNonDiscard('add-to-study')),{class:'quiet',disabled:actionsBlocked,'data-draft-action':'add-to-study'}),
              copyButton('保存して次に学ぶ','Save & study next',draftAction(()=>submitNonDiscard('save-and-study-next')),{class:'quiet',disabled:!canStudyNext,'data-draft-action':'save-and-study-next'}),
              discardError?copyButton('再試行','Retry discard',draftAction(submitDiscard),{class:'quiet','data-draft-retry':draft.draftId}):null,
              !isDiscardPendingSync?copyButton('破棄','Discard',draftAction(submitDiscard),{class:'quiet','data-draft-action':'discard'}):null));
          if(isEditing){
            const formSeed=draftEditValues.get(draft.draftId)??null;
            const wordInput=h('input',{type:'text',value:formSeed?formSeed.word:(draft.word||draft.term||''),'data-draft-field':'word','aria-label':'言葉'});
            const readingInput=h('input',{type:'text',value:formSeed?formSeed.reading:(draft.reading||''),'data-draft-field':'reading','aria-label':'読み'});
            const meaningInput=h('input',{type:'text',value:formSeed?formSeed.meaning:(draft.meaning||''),'data-draft-field':'meaning','aria-label':'意味'});
            const exampleInput=h('textarea',{'data-draft-field':'example','aria-label':'例文'},formSeed?formSeed.example:(draft.example||draft.passage?.ja||''));
            const noteInput=h('input',{type:'text',value:formSeed?formSeed.note:(draft.note||''),'data-draft-field':'note','aria-label':'メモ'});
            const saveEdit=draftAction(async()=>{
              const prevHash=draft.reviewedContentHash||draft.contentHash||draftContentHash(draft);
              const nextPatch={
                word:wordInput.value.trim(),
                term:wordInput.value.trim(),
                reading:readingInput.value.trim(),
                meaning:meaningInput.value.trim(),
                example:exampleInput.value.trim(),
                note:noteInput.value.trim(),
              };
              const nextHash=draftContentHash(nextPatch);
              const changed=nextHash!==prevHash;
              const draftUpdate={
                ...(draft.jobId?{jobId:draft.jobId}:{}),
                ...(draft.source?{source:draft.source}:{}),
                ...(draft.taskKey?{taskKey:draft.taskKey}:{}),
                ...(draft.reviewed?{reviewed:true,reviewedContentHash:prevHash}:{}),
                ...nextPatch,
                contentHash:nextHash,
                ...(changed&&draft.reviewed?{reviewInvalidated:true}:{}),
              };
              const candidateDraft={...draft,...draftUpdate};
              // Await native factory revocation FIRST for changed drafts BEFORE writing to the
              // Intent Journal or closing the editor — keeping pre-edit state honest on timeout/error.
              if(typeof platform.onDraftEdit==='function'){
                try{
                  const revokeRes=await Promise.resolve(platform.onDraftEdit(candidateDraft,{changed,previousHash:prevHash,nextHash}));
                  if(changed)assertRevokeSucceeded(revokeRes);
                }catch{
                  if(changed){
                    draftEditValues.set(draft.draftId,nextPatch);
                    failedEditDrafts.set(draft.draftId,'下書きの編集を反映できませんでした。もう一度お試しください。');
                    if(!disposed){
                      message('下書きの編集を反映できませんでした。もう一度お試しください。');
                      refreshRows();
                    }
                    return;
                  }
                }
              }
              try{
                if(typeof intentJournal.updateDraftAsync==='function'){
                  await intentJournal.updateDraftAsync(draft.draftId,draftUpdate);
                }else{
                  intentJournal.updateDraft(draft.draftId,draftUpdate);
                }
              }catch{
                draftEditValues.set(draft.draftId,nextPatch);
                failedEditDrafts.set(draft.draftId,'下書きの編集を保存できませんでした。もう一度お試しください。');
                if(!disposed){
                  message('下書きの編集を保存できませんでした。');
                  refreshRows();
                }
                return;
              }
              failedEditDrafts.delete(draft.draftId);
              draftEditValues.delete(draft.draftId);
              editingDraftId=null;
              if(!disposed)refreshRows();
            });
            cardNode.append(h('form',{class:'draft-editor','data-draft-editor':draft.draftId,onsubmit:saveEdit},
              editError?copy('small','編集を反映できませんでした。もう一度試してください。','Could not apply draft edit — try again.',{class:'draft-review-warning','data-draft-edit-error':draft.draftId}):null,
              h('label',{},copy('span','言葉','Word'),wordInput),
              h('label',{},copy('span','読み','Reading'),readingInput),
              h('label',{},copy('span','意味','Meaning'),meaningInput),
              h('label',{},copy('span','例文','Example'),exampleInput),
              h('label',{},copy('span','メモ','Note'),noteInput),
              h('div',{class:'row-actions'},
                copyButton('変更を保存','Save edit',saveEdit,{type:'submit',class:'primary','data-draft-save-edit':draft.draftId}),
                copyButton('キャンセル','Cancel',()=>{editingDraftId=null;failedEditDrafts.delete(draft.draftId);draftEditValues.delete(draft.draftId);refreshRows();},{class:'quiet','data-draft-cancel-edit':draft.draftId}))));
          }
          wrap.append(cardNode);
        }
        if(!visibleDrafts.length)wrap.append(copy('p','下書きはまだありません。','No drafts yet.',{class:'empty'}));
        const existingFactoryRequests=[
          ...factoryDraftRows.map(d=>({surface:d.word||d.term,lemma:d.term||d.word})),
          ...p.captures.filter(c=>c&&!c.targetTaskKey&&['unknown','unsure'].includes(c.kind)).map(c=>{
            const st=factoryStatuses.read(c.id);
            return st&&!['unknown','none','unsupported','failed'].includes(st.kind)&&!st.loading?{captureEventId:c.id,surface:c.surface,lemma:c.lemma}:null;
          }).filter(Boolean),
          ...(Array.isArray(platform.existingFactoryRequests)?platform.existingFactoryRequests:[]),
        ];
        const previewInstallFilter=platform.historicalInstallFilter!==undefined
          ?platform.historicalInstallFilter
          :'iphone';
        const preview=projectHistoricalCapturePreview({
          captures:p.captures,
          existingRequests:existingFactoryRequests,
          intentProjection:intentProj,
          catalog,
          dismissed:intentJournal.isHistoricalPreviewDismissed(),
          dismissedKeys:intentJournal.readDismissedHistoricalKeys(),
          installFilter:previewInstallFilter,
          currentInstallId:backend.installation,
        });
        if(preview.distinctSurfaces>0){
          const previewBox=h('div',{class:'historical-preview','data-historical-preview':''},
            copy('h3',`過去の未収録語（${preview.distinctSurfaces}語 / ${preview.totalCaptures}件）`,`Historical out-of-library words (${preview.distinctSurfaces} words from ${preview.totalCaptures} captures)`),
            ...preview.items.map(item=>{
              const choice=historicalChoice(item);
              const cb=h('input',{type:'checkbox',checked:historicalSelected.get(item.surface)===choice,
                disabled:item.readingHeld,'data-historical-select':item.surface,onchange:e=>{
                  if(e.target.checked&&!item.readingHeld)historicalSelected.set(item.surface,choice);
                  else historicalSelected.delete(item.surface);
                }});
              return h('label',{class:'historical-preview-row'},cb,h('strong',{'data-vocabulary-entry':''},item.surface),item.readingHeld?
                copy('span','読みを確認中','Reading unconfirmed',{class:'secondary'}):
                item.reading?h('span',{class:'reading','data-vocabulary-entry':''},item.dictionaryHead?
                  '→ '+item.dictionaryHead.surface+'（'+item.reading+'）':item.reading):null,item.count>1?copy('span',`${item.count}回`,`${item.count}x`,{class:'secondary'}):null);
            }),
            h('div',{class:'row-actions'},
              copyButton('選択した語のカードを依頼','Request selected cards',async()=>{
                const selectedItems=[],unselected=[];
                for(const item of preview.items){
                  if(item.readingHeld)continue;
                  if(historicalSelected.get(item.surface)!==historicalChoice(item)){unselected.push(item.surface);continue;}
                  selectedItems.push({type:'card-request',data:{surface:item.dictionaryHead?.surface||item.surface,reading:item.reading,contextTaskKey:item.contextTaskKey,contextSentence:item.contextSentence}});
                }
                if(!selectedItems.length)return;
                try{
                  if(typeof intentJournal.appendBatchAsync==='function'){
                    await intentJournal.appendBatchAsync(selectedItems,{dismissHistoricalKeys:unselected});
                  }else if(typeof intentJournal.appendBatch==='function'){
                    intentJournal.appendBatch(selectedItems,{dismissHistoricalKeys:unselected});
                  }else{
                    for(const req of selectedItems)await appendIntent(req.type,req.data);
                    intentJournal.dismissHistoricalPreview(unselected);
                  }
                  historicalSelected.clear();
                }catch{
                  if(!disposed)message('カードの依頼を保存できませんでした。');
                }
                if(!disposed)refreshRows();
              },{class:'quiet','data-historical-submit':''}),
              copyButton('今は閉じる','Dismiss',async()=>{
                const allSurfaces=preview.items.map(item=>item.surface);
                try{
                  if(typeof intentJournal.dismissHistoricalPreviewAsync==='function'){
                    await intentJournal.dismissHistoricalPreviewAsync(allSurfaces);
                  }else{
                    intentJournal.dismissHistoricalPreview(allSurfaces);
                  }
                  historicalSelected.clear();
                }catch{
                  if(!disposed)message('変更を保存できませんでした。');
                }
                if(!disposed)refreshRows();
              },{class:'quiet','data-historical-dismiss':''})));
          wrap.append(previewBox);
        }
        rows.append(wrap);localize();syncScreenSpeakBlocks();return;
      }
      if(wordFilter==='held'){
      const captures=p.captures.filter(c=>!c.targetTaskKey&&['unknown','unsure'].includes(c.kind)&&`${c.surface} ${c.lemma||''} ${c.reading||''}`.toLowerCase().includes(query.toLowerCase())).slice().reverse();
      wordPage=Math.min(wordPage,Math.max(0,Math.ceil(captures.length/20)-1));visibleCaptures=captures.slice(wordPage*20,(wordPage+1)*20);refreshFactoryRows=paintFactoryRows;
      factoryStatuses.inspectVisible(visibleCaptures);paintFactoryRows();
      const controls=h('div',{class:'row-actions','data-factory-controls':''},button('状況を再確認',()=>{factoryStatuses.inspectVisible(visibleCaptures);paintFactoryRows();},{class:'quiet',disabled:!platform.inspectCardFactory||!visibleCaptures.length,'data-factory-refresh':''}));
      if(captures.length>20)controls.append(h('span',{},`${captures.length}件 · ${wordPage*20+1}〜${Math.min(captures.length,(wordPage+1)*20)}件`),button('前の20件',()=>{wordPage--;refreshRows();},{disabled:wordPage===0}),button('次の20件',()=>{wordPage++;refreshRows();},{disabled:(wordPage+1)*20>=captures.length}));
      rows.after(controls);section.querySelectorAll('[data-factory-controls]').forEach(node=>{if(node!==controls)node.remove();});localize();return;}
      section.querySelector('[data-factory-controls]')?.remove();refreshFactoryRows=()=>{};
      const matches=catalog.filter(e=>{const t=p.tasks[e.taskKey];return t&&`${e.term} ${e.reading} ${e.meaning}`.toLowerCase().includes(query.toLowerCase())&&(wordFilter!=='suspended'||t.suspended)&&(wordFilter!=='leech'||(t.card?.lapses??0)>=5);});
      wordPage=Math.min(wordPage,Math.max(0,Math.ceil(matches.length/100)-1));
      if(matches.length>100)rows.append(h('p',{class:'secondary','data-search-count':''},`${matches.length}件 · ${wordPage*100+1}〜${Math.min(matches.length,(wordPage+1)*100)}件を表示`));
      for(const e of matches.slice(wordPage*100,(wordPage+1)*100)){const t=p.tasks[e.taskKey];
        const item=h('div',{class:'word-row',...(e.manual?{'data-learner-typed':''}:{})},h('div',{},h('strong',{'data-vocabulary-entry':''},e.term),h('span',{class:'reading','data-vocabulary-entry':''},e.reading),h('small',{},`${MODULES.find(item=>item[0]===e.module)?.[1]||'学習'} · ${e.contractId==='grammar.cloze.v1'?'思い出す':e.contractId==='grammar.meaning.v1'?'意味':'読む'} · ${t.suspended?'休止':t.card?'学習中':'新規カード'}`)),
          h('div',{class:'row-actions'},button('追加練習',()=>start(e,true,false,null,{restart:true}),{disabled:!contentReady(e)}),button(t.suspended?'戻す':'休ませる',()=>run(backend.command('suspend',{taskKey:t.taskKey,parent:t.head,on:!t.suspended}),()=>{message('カードの状態を保存しました。');refreshRows();}))));
        if((t.card?.lapses??0)>=5)item.append(leechPanel(t));rows.append(item);}
      if(matches.length>100)rows.append(h('div',{class:'row-actions'},button('前の100件',()=>{wordPage--;refreshRows();},{disabled:wordPage===0}),button('次の100件',()=>{wordPage++;refreshRows();},{disabled:(wordPage+1)*100>=matches.length})));
      if(!rows.childNodes.length)rows.append(h('p',{class:'empty'},'見つかりませんでした。言葉や読みを変えてみてください。'));localize();syncScreenSpeakBlocks();
    }
    const typed=h('input',{'aria-label':'新しい言葉',placeholder:'覚えたい言葉を入力',value:typedDraft,disabled:typedBusy||busy||!!pendingIntent,'data-typed-word':'',oninput:e=>{typedDraft=e.target.value;}});
    const sentence=h('textarea',{'aria-label':'自分の例文（任意）',placeholder:'自分の例文（任意）',disabled:typedBusy||busy||!!pendingIntent,'data-typed-sentence':'',oninput:e=>{typedSentence=e.target.value;}},typedSentence);
    const saveTyped=()=>{
      if(updateBoundary?.held||typedBusy||busy||pendingIntent||disposed||!typed.value.trim())return;
      typedDraft=typed.value;typedSentence=sentence.value;
      return runInput('typed',{word:typedDraft,sentence:typedSentence},original=>backend.captureTyped(original.word,{sentence:original.sentence}),async result=>{
        if(result.kind==='existing'){
          // captureTyped returns an existing word without persisting the
          // supplied sentence, so only the word itself is saved here. A new
          // sentence stays dirty until it is actually saved or cleared.
          typedSaved.word=typedDraft;
          query=result.surface;wordFilter='all';wordPage=0;message(result.taskKeys.length===1?'本棚にあります。':'同じ表記のカードが複数あります。読み・意味を確認して選んでください。');}
        else{typedDraft='';typedSentence='';typedSaved.word='';typedSaved.sentence='';render();await requestCard(result,result.capture,'typed');}
        if(!disposed&&screen!=='finish')render();
      },{existing:true});
    };
    section.append(wordsTabs,h('div',{class:'search-controls'},input,filter),rows,h('h2',{},'言葉を足す'),h('p',{class:'secondary'},'既存の言葉を確認してから依頼します。例文は言葉の記録と一緒に保存します。'),h('div',{class:'typed-intake'},typed),h('div',{class:'setting-row'},h('label',{},h('span',{},'自分の例文（任意）'),sentence)),h('div',{class:'typed-intake'},button(typedBusy?'保存を確認中…':'記録する',saveTyped,{disabled:typedBusy||busy||!!pendingIntent,'data-typed-submit':''})));
    refreshRows();return section;
  }
  function recordScreen(){const p=backend.readProjection(),reviews=p.reviews.filter(r=>!r.undoneAt),bounds=dayBounds(now(),p.settings.learnerTimezone),today=reviews.filter(r=>r.dayStart===bounds.startsAt),recall=today.filter(r=>r.effectiveRating>=2).length;
    const taps=new Map();for(const c of p.captures)taps.set(c.surface,(taps.get(c.surface)||0)+1);
    const nextDue=Object.values(p.tasks).filter(t=>t.card&&!t.suspended).sort((a,b)=>Date.parse(a.card.due)-Date.parse(b.card.due));
    scheduledPage=Math.min(scheduledPage,Math.max(0,Math.ceil(nextDue.length/50)-1));
    return h('section',{class:'record'},h('header',{class:'screen-head'},h('h1',{},'学習の記録')),
      h('div',{class:'sheet stat-sheet'},h('div',{class:'record-summary'},h('div',{},h('strong',{},String(today.length)),h('span',{},'今日の回答')),h('div',{},h('strong',{},today.length?`${Math.round(recall/today.length*100)}%`:'—'),h('span',{},'今日思い出せた割合')),h('div',{},h('strong',{},String(p.captures.length)),h('span',{},'言葉の記録')))),
      h('section',{class:'sheet','data-kanji-record':''},renderKanjiCapacity(document,buildKanjiCapacityReport(p,catalog,{now:now()}),{locale:interfaceLanguage})),
      h('section',{class:'sheet'},h('h2',{},'これからの復習'),nextDue.length?h('ul',{class:'forecast','data-scheduled-list':''},...nextDue.slice(scheduledPage*50,(scheduledPage+1)*50).map(t=>h('li',{},h('span',{'data-vocabulary-entry':''},catalog.find(e=>e.taskKey===t.taskKey)?.term||'カード'),h('span',{},displayDate(t.card.due,{dateStyle:'short',timeStyle:'short'}))))):h('p',{class:'empty'},'学習を始めると、復習の予定がここに現れます。')),
      nextDue.length>50?h('div',{class:'row-actions','data-scheduled-pages':''},button('前の50枚',()=>{scheduledPage--;render();},{disabled:scheduledPage===0}),button('次の50枚',()=>{scheduledPage++;render();},{disabled:(scheduledPage+1)*50>=nextDue.length})):null,
      ...(legacyHistory?[legacyArchive()]:[]),
      h('section',{class:'sheet'},h('h2',{},'よく触れた言葉'),taps.size?h('ul',{class:'forecast'},...[...taps].sort((a,b)=>b[1]-a[1]).slice(0,10).map(([word,n])=>h('li',{},h('span',{'data-vocabulary-entry':''},word),h('span',{},`${n} 回`)))):h('p',{class:'empty'},'裏面の言葉をタップすると、ここに記録が残ります。')),
      h('section',{class:'sheet'},h('h2',{},'保存と取り出し'),h('div',{class:'sheet-actions'},button('すべての記録を書き出す',()=>downloadBackup(),{class:'primary','data-export':''})),h('p',{class:'secondary'},'テスト学習者のイベント・未送信記録・保存済みの範囲を含みます。Ankiのスケジュールとは別です。')));
  }
  function legacyArchive(){
    const rows=legacyHistory.decks.flatMap(d=>d.log.map(row=>({deck:d.deckId,row}))),lookups=legacyHistory.decks.flatMap(d=>d.lookups.map(row=>({deck:d.deckId,row})));
    const term=id=>catalog.find(e=>e.player?.cardId===id||e.taskKey===id)?.term||id;
    return h('section',{'data-legacy-history':''},h('h2',{},'引き継いだ学習記録'),h('p',{'data-legacy-counts':''},`以前の回答 ${legacyHistory.reviewCount} 件 · 調べた言葉 ${legacyHistory.lookupCount} 件 · このアプリの新しい回答 ${backend.readProjection().reviews.filter(r=>!r.undoneAt).length} 件`),
      h('p',{class:'secondary'},'以前の回答はそのまま保管しています。引き継いだ復習予定と重ねて採点し直すことはありません。Anki・Bunkiの履歴はまだ統合していません。'),
      h('ul',{class:'forecast'},...rows.map(({deck,row})=>h('li',{'data-legacy-review':''},h('span',{'data-vocabulary-entry':''},term(row[0])),h('span',{},`${deck} · 評価 ${row[1]} · ${row[2]}`)))),
      fold('調べた言葉の記録',h('ul',{class:'forecast'},...lookups.map(({deck,row})=>h('li',{'data-legacy-lookup':''},h('span',{'data-vocabulary-entry':''},row[3]||term(row[1])),h('span',{},`${deck} · ${row[0]}`))))));
  }
  async function downloadBackup(){if(updateBoundary?.held)return;const endFlight=beginFlight('backup');try{const backup=await backend.exportBackup(),blob=new win.Blob([JSON.stringify(backup,null,2)],{type:'application/json'}),url=win.URL.createObjectURL(blob),link=h('a',{href:url,download:`nihongo-${backend.learner}-${now()}.json`});link.click();setTimeout(()=>win.URL.revokeObjectURL(url),1000);message('バックアップを書き出しました。');}finally{endFlight();}}
  function nativeSyncNeedsAttention(){return !!(nativeSyncActionError||nativeSyncState.error||nativeSyncState.state==='update-required');}
  function nativeSyncDescription(){
    if(nativeSyncBusy)return '通信を確認中…';
    const error=nativeSyncActionError||nativeSyncState.error;
    if(error==='pairing-disabled')return '端末の同期の設定は実機テスト時に有効になります。';
    if(error==='native-sync-bootstrap-required')return '既存の学習履歴を先に安全に引き継ぐ必要があります。';
    if(['authentication-required','credential-storage-failed','invalid-credential'].includes(error))return platform.storageKind==='native-worker-prod'?'このMacの認証を確認してください。「今すぐ同期」を押し、macOSの確認画面でMacのログインパスワードを使ってNihongo Studyを「常に許可」してください。未送信の記録は端末に残っています。':'認証の確認が必要です。未送信の記録は端末に残っています。';
    if(error==='update-required'||nativeSyncState.state==='update-required')return 'アプリの更新が必要です。更新するまで同期を一時停止します。未送信の記録はこの端末に残っています。';
    if(error)return '通信を確認できませんでした。未送信の記録は端末に残っています。同じ操作を再試行できます。';
    if(!nativeSyncState.paired)return '同期はまだ設定されていません。';
    if(platform.storageKind==='native-worker-prod')return nativeSyncState.state==='up-to-date'?'このMacは同期設定済み · 記録を同期しました。':'このMacは同期設定済み · 今すぐ同期できます。';
    return nativeSyncState.state==='up-to-date'?'同期済み · 記録を保存しました。':'同期設定済み · 今すぐ同期できます。';
  }
  async function runNativeSync(action,{quiet=false,onSuccess}={}){
    if(updateBoundary?.held||nativeSyncBusy||disposed)return;
    const show=()=>{if(quiet&&screen!=='settings')updateStatus().catch(()=>{});else render();};
    nativeSyncBusy=true;nativeStatusGeneration++;show();
    const endFlight=beginFlight('native-sync');
    const flight=(async()=>{
      try{
        const result=await action();
        if(disposed)return;
        nativeSyncState=result;nativeSyncActionError=result.error||(result.state==='update-required'?'update-required':null);
        if(!nativeSyncActionError)onSuccess?.(result);
        // N7: this Mac paired (or synced) with its credential accepted: automatic speech may ask again.
        if(!nativeSyncActionError&&result?.paired)restoreAutoSpeech();
        if(!quiet||nativeSyncActionError)message(nativeSyncActionError?'同期を完了できませんでした。記録は端末に残っています。':'通信と保存状態を確認しました。','native-sync-action');
        else if(noticeOwner==='native-sync-action')message('');
      }catch(error){
        if(!disposed){nativeSyncActionError=error?.message||'operation-failed';nativeSyncState={...nativeSyncState,state:'error',error:nativeSyncActionError};message(nativeSyncActionError==='native-sync-bootstrap-required'?'既存の学習履歴を先に安全に引き継ぐ必要があります。':'通信を確認できませんでした。未送信の記録は端末に残っています。同じ操作を再試行できます。','native-sync-action');}
      }finally{nativeSyncBusy=false;nativeStatusGeneration++;if(!disposed){if(!nativeSyncActionError&&!nativeSyncState.error){offlineRecoveryPending=false;deferredStartupSync=false;clearSyncRetry();markPeriodicSync();}show();if(quiet&&retryableSyncFailure())scheduleSyncRetry();}endFlight();}
    })();
    activeNativeSyncFlight=flight;
    flight.finally(()=>{if(activeNativeSyncFlight===flight)activeNativeSyncFlight=null;});
    return flight;
  }
  function nativeSyncSettings(){
    if(platform.storageKind==='native-worker-prod'){
      return h('section',{'data-native-sync-controls':''},h('h2',{},'この端末の同期を設定'),
        h('p',{role:'status','data-native-sync-status':''},nativeSyncDescription()),
        h('div',{class:'row-actions'},button(nativeSyncState.paired?'このMacは同期設定済み':'このMacの同期を設定',()=>runNativeSync(()=>platform.nativeSync.pairThisMac()),{disabled:nativeSyncBusy||!platform.nativeSync.pairingEnabled||nativeSyncState.paired,'data-native-pair-mac':''}),
          button('今すぐ同期',()=>runNativeSync(()=>platform.nativeSync.sync({interactive:true})),{class:'primary',disabled:nativeSyncBusy,'data-native-sync':''})),
        button('iPhoneとの同期を設定',()=>runNativeSync(()=>platform.nativeSync.issueDeviceCode()),
          {disabled:nativeSyncBusy||!platform.nativeSync.pairingEnabled||!nativeSyncState.paired,'data-native-issue-code':''}),
        h('p',{class:'secondary'},'QRコードをiPhoneで読み取るか、表示された12桁のコードを入力してください。'));
    }
    const code=h('input',{'aria-label':'同期コード',autocomplete:'one-time-code',maxlength:20,value:nativePairDraft,oninput:e=>{nativePairDraft=e.target.value;},'data-native-pair-code':'',disabled:nativeSyncBusy});
    return h('section',{'data-native-sync-controls':''},h('h2',{},'テスト用の同期'),h('p',{class:'secondary'},'開発用の通信確認です。既存のMacの学習履歴とは別のテスト記録を使います。'),h('p',{role:'status','data-native-sync-status':''},nativeSyncDescription()),h('label',{},'12桁の同期コード',code),h('div',{class:'row-actions'},
      button('同期を設定',()=>runNativeSync(()=>platform.nativeSync.pair(nativePairDraft),{onSuccess:result=>{if(result.paired)nativePairDraft='';}}),{disabled:nativeSyncBusy,'data-native-pair':''}),
      button('今すぐ同期',()=>runNativeSync(()=>platform.nativeSync.reserve()),{class:'primary',disabled:nativeSyncBusy,'data-native-sync':''})),h('p',{class:'secondary'},'同期後に、今日の新規カードを学習できます。'));
  }
  // Editors show the saved plan for the next study day. Admission still reads the effective policy.
  function plannedSettings(projection){
    return {...projection.settings,...Object.fromEntries(projection.pendingSettings.map(({key,value})=>[key,value]))};
  }
  function diagnosticValues(){return JSON.stringify({learner:backend.learner,installation:backend.installation,storage:platform.storageKind,replica:lastSaveStatus,sync:nativeSyncState,replayCache:backend.readReplayDiagnostics?.()??null,...(typeof platform.getAudioPreparationState==='function'?{audioPreparation:platform.getAudioPreparationState()}: {})},null,2);}
  function cacheLimitNotice(){
    const reason=backend.readReplayDiagnostics?.()?.reason;
    return ['row-budget','input-budget','config-budget','retained-budget'].includes(reason)?h('p',{'data-cache-limit':reason,role:'status'},'履歴が高速処理の上限に達しています。学習は続けられますが、表示が遅くなることがあります。'):null;
  }
  function syncAudioDownloads(node=main.querySelector('[data-audio-downloads]')){
    if(disposed||!node||!platform.audioDownloads)return;
    const status=platform.audioDownloads.read(),state=audioDownloadActionFailed?'error':status.state;
    const [ja,en]=({
      idle:['音声はまだ保存されていません。','Audio is not yet saved.'],
      checking:['保存済みの音声を確認しています…','Checking saved audio…'],
      downloading:['音声を保存しています…','Saving audio…'],
      saved:['選択した音声をこの端末に保存しました。','Selected audio is saved on this device.'],
      cancelled:['保存をキャンセルしました。保存済みの音声は残っています。','Saving was cancelled. Previously saved audio remains.'],
      error:['音声を確認または保存できませんでした。もう一度お試しください。','Audio could not be checked or saved. Try again.'],
      paused:['音声の保存を一時停止しています。','Audio saving is paused.'],
      disposed:['音声のダウンロードは終了しました。','Audio downloads are closed.'],
    })[state]??['音声を確認できませんでした。','Audio could not be checked.'];
    renderInterfacePair(node.querySelector('[data-audio-download-status]'),ja,en,interfaceLanguage,{inline:true});
    const locked=['checking','downloading','paused','disposed'].includes(status.state);
    node.querySelector('[data-audio-download-start]').disabled=locked;
    node.querySelector('[data-audio-download-cancel]').disabled=!['checking','downloading'].includes(status.state);
    node.querySelector('[data-audio-download-refresh]').disabled=locked;
  }
  async function audioDownloadAction(action){
    audioDownloadActionFailed=false;
    try{await platform.audioDownloads[action]();}
    catch{audioDownloadActionFailed=!['cancelled','paused','disposed'].includes(platform.audioDownloads.read().state);}
    syncAudioDownloads();
  }
  function audioDownloadsDetail(){
    if(!platform.audioDownloads)return h('details',{class:'sheet','data-audio-downloads':''},copy('summary','音声のダウンロード','Audio downloads',{'data-interface-layout':'inline'}),copy('p','この内容の音声ダウンロードは利用できません。学習は続けられます。','Audio downloads are unavailable for this content. You can continue studying.',{role:'status'}));
    const node=h('details',{class:'sheet','data-audio-downloads':''},
      copy('summary','音声のダウンロード','Audio downloads',{'data-interface-layout':'inline'}),
      h('p',{role:'status','data-audio-download-status':'','data-interface-layout':'inline'}),
      h('div',{class:'sheet-actions'},
        copyButton('音声を保存','Save audio',()=>audioDownloadAction('acquire'),{'data-audio-download-start':''}),
        copyButton('キャンセル','Cancel',()=>platform.audioDownloads.cancel(),{'data-audio-download-cancel':''}),
        copyButton('確認','Check',()=>audioDownloadAction('refresh'),{'data-audio-download-refresh':''})));
    syncAudioDownloads(node);return node;
  }
  async function requestScreensGoBack(){
    if(!canRequestGoBack||updateBoundary?.held||!['idle','failed'].includes(goBackState))return;
    goBackState='saving';
    const end=beginFlight('screens-revert-request');
    render();
    try{goBackState=await nativeScreens.requestGoBack()===true?'requested':'failed';}
    catch{goBackState='failed';}
    finally{end();if(!disposed&&screen==='settings')render();}
  }
  function applyAppUpdateReply(reply){
    if(!reply||typeof reply!=='object'){appUpdateState='error';return;}
    if(reply.lastUpgradeStatus&&typeof reply.lastUpgradeStatus==='object')appUpdateLastStatus=reply.lastUpgradeStatus;
    const nextCandidate=reply.candidate&&typeof reply.candidate.candidateAppSha256==='string'&&/^[a-f0-9]{64}$/.test(reply.candidate.candidateAppSha256)&&typeof reply.candidate.shortVersion==='string'?reply.candidate:null;
    if(reply.status==='update_available'&&nextCandidate){
      appUpdateCandidate=nextCandidate;
      appUpdateState='update_available';
    }else if(reply.status==='up_to_date'){
      appUpdateCandidate=null;
      appUpdateState='up_to_date';
    }else if(reply.status==='unchecked'){
      appUpdateCandidate=null;
      appUpdateState='idle';
    }else if(reply.status==='installing'){
      appUpdateState='installing';
    }else if(reply.status==='blocked_mid_card'){
      appUpdateState='blocked';
    }else if(reply.status==='unavailable'){
      appUpdateCandidate=null;
      appUpdateState='unavailable';
    }else if(reply.status==='error'||reply.status==='busy'){
      appUpdateState='error';
    }else{
      appUpdateState='error';
    }
  }
  async function refreshAppUpdateStatus(){
    if(!nativeAppUpdate?.status||appUpdateStatusLoaded||appUpdateBusy||appUpdateState!=='idle'||disposed)return;
    appUpdateStatusLoaded=true;
    try{
      const reply=await nativeAppUpdate.status();
      if(disposed)return;
      if(reply?.lastUpgradeStatus&&typeof reply.lastUpgradeStatus==='object')appUpdateLastStatus=reply.lastUpgradeStatus;
      if(!appUpdateBusy&&appUpdateState==='idle'){
        if((reply?.status==='update_available'&&reply.candidate)||reply?.status==='up_to_date'||reply?.status==='unavailable')applyAppUpdateReply(reply);
      }
      if(screen==='settings')render();
    }catch{/* Non-fatal status read */}
  }
  // Never wrap check/install in beginFlight(...): NativeScreensPage.holdScript treats
  // active flights as blockers and would self-block the in-app upgrade boundary.
  async function checkAppUpdate(){
    if(!nativeAppUpdate?.canUpgrade||appUpdateState==='unavailable'||!nativeAppUpdate.check||appUpdateBusy||appUpdateState==='installing'||updateBoundary?.held)return;
    appUpdateBusy=true;
    appUpdateState='checking';
    if(screen==='settings')render();
    try{
      const reply=await nativeAppUpdate.check();
      if(disposed)return;
      applyAppUpdateReply(reply);
    }catch{
      if(!disposed)appUpdateState='error';
    }finally{
      appUpdateBusy=false;
      if(!disposed&&screen==='settings')render();
    }
  }
  async function installAppUpdate(){
    if(!nativeAppUpdate?.canUpgrade||appUpdateState==='unavailable'||!nativeAppUpdate.install||!appUpdateCandidate?.candidateAppSha256||appUpdateBusy||appUpdateState==='installing'||updateBoundary?.held)return;
    appUpdateBusy=true;
    appUpdateState='installing';
    if(screen==='settings')render();
    try{
      const reply=await nativeAppUpdate.install(appUpdateCandidate.candidateAppSha256);
      if(disposed)return;
      applyAppUpdateReply(reply);
      if(reply?.status!=='installing')appUpdateBusy=false;
    }catch{
      if(!disposed){appUpdateState='error';appUpdateBusy=false;}
    }
    if(!disposed&&screen==='settings')render();
  }
  function appUpdateStatusPair(){
    if(appUpdateState==='checking')return ['アップデートを確認しています…','Checking for updates…'];
    if(appUpdateState==='up_to_date')return ['最新バージョンです。','You are on the latest version.'];
    if(appUpdateState==='update_available'&&appUpdateCandidate){
      const label=appUpdateCandidate.bundleVersion?`${appUpdateCandidate.shortVersion} (${appUpdateCandidate.bundleVersion})`:appUpdateCandidate.shortVersion;
      return [`バージョン ${label} を利用できます。`,`Version ${label} is ready to install.`];
    }
    if(appUpdateState==='installing')return ['更新を準備して再起動しています…','Preparing update and relaunching…'];
    if(appUpdateState==='blocked')return ['学習中のカードまたは保存を終えてから更新してください。','Finish your current card or pending save before upgrading.'];
    if(appUpdateState==='error')return ['アップデートを確認または開始できませんでした。もう一度お試しください。','Could not verify or start the update. Try again.'];
    if(appUpdateLastStatus?.status==='rolled_back')return ['前回の更新は起動を確認できなかったため、元のバージョンに戻しました。','The previous update did not finish starting, so your previous version was restored.'];
    if(appUpdateLastStatus?.status==='rollback_refused'){
      if(appUpdateLastStatus.reason==='journal-upgraded-v1-to-v2')return ['更新後に学習データが新しい形式へ移行されたため、記録を守るため自動ロールバックを見送りました。更新後のアプリをそのまま利用でき、更新前のバックアップも保持されています。','Automatic rollback was skipped because your study journal moved to the newer v2 format after updating. You can continue using the updated app; your study data and pre-upgrade backup remain preserved.'];
      if(appUpdateLastStatus.reason==='journal-updated-after-upgrade')return ['更新後に新しい学習記録が保存されたため、記録を守るため自動ロールバックを見送りました。更新後のアプリをそのまま利用でき、更新前のバックアップも保持されています。','Automatic rollback was skipped because new study activity was saved after updating. You can continue using the updated app; your study data and pre-upgrade backup remain preserved.'];
      return ['現在の学習記録を守るため、以前のバージョンへの自動ロールバックを見送りました。更新後のアプリをそのまま利用でき、更新前のバックアップも保持されています。','Automatic rollback to the previous version was skipped to protect your current study data. You can continue using the updated app; your pre-upgrade backup remains preserved.'];
    }
    if(appUpdateLastStatus?.status==='failed'&&appUpdateLastStatus?.reason==='rollback-failed')return ['前回の更新は起動を確認できず、自動ロールバックも完了しませんでした。現在の学習データと更新前のバックアップは保持されています。','The previous update did not confirm startup and automatic rollback could not complete. Your current study data and pre-upgrade backup remain preserved.'];
    if(appUpdateLastStatus?.status==='failed'||appUpdateLastStatus?.status==='aborted')return ['前回の更新は完了しませんでした。現在のバージョンのままです。','The previous update did not finish. Your current version is unchanged.'];
    return null;
  }
  function appVersionSettings(){
    if(!nativeAppUpdate)return null;
    if(!appUpdateStatusLoaded&&nativeAppUpdate.status)void refreshAppUpdateStatus();
    const panel=h('section',{class:'sheet','data-settings-section':'app-version'},
      copy('h2','アプリのバージョン','App version'),
      copy('p',`バージョン ${nativeAppUpdate.shortVersion} (${nativeAppUpdate.bundleVersion})`,`Version ${nativeAppUpdate.shortVersion} (${nativeAppUpdate.bundleVersion})`,{'data-app-version':''}));
    if(nativeAppUpdate.canUpgrade&&appUpdateState!=='unavailable'&&nativeAppUpdate.check){
      const actions=h('div',{class:'sheet-actions'},
        copyButton('アップデートを確認','Check for updates',checkAppUpdate,{class:'quiet','data-app-update-check':'',disabled:appUpdateBusy||appUpdateState==='installing'}));
      if(appUpdateState==='update_available'&&appUpdateCandidate?.candidateAppSha256&&nativeAppUpdate.install){
        actions.append(copyButton(`${appUpdateCandidate.shortVersion} に更新して再起動`,`Upgrade and relaunch (${appUpdateCandidate.shortVersion})`,installAppUpdate,{'data-app-update-install':'',disabled:appUpdateBusy||appUpdateState==='installing'}));
      }
      panel.append(actions);
    }
    const statusPair=appUpdateStatusPair();
    if(statusPair)panel.append(copy('p',...statusPair,{class:'secondary',role:'status','data-app-update-status':''}));
    return panel;
  }
  function screensVersionSettings(){
    if(!screensVersion)return null;
    const panel=h('section',{class:'sheet','data-settings-section':'screens'},
      copy('h2','画面のバージョン','Screens version'),h('p',{},h('code',{'data-screens-version':''},screensVersion)));
    if(!canRequestGoBack)return panel;
    const notices={
      idle:['確認済みの更新で、両方の端末を前の画面に戻します。','Both devices go back through a reviewed update.'],
      saving:['リクエストを保存しています。','Saving your request.'],
      requested:['リクエストをこのMacに保存しました。確認と配信の後で画面が戻ります。','Go back request saved on this Mac. The screens change after review and release.'],
      failed:['リクエストを保存できませんでした。もう一度お試しください。','Could not save the Go back request. Try again.']
    };
    panel.append(h('p',{},copy('span','前の画面','Previous screens'),' ',
      h('code',{'data-screens-previous-version':''},nativeScreens.previousVersion.slice(0,12))),
      copyButton('元に戻す','Go back',requestScreensGoBack,{'data-screens-go-back':'',
        disabled:goBackState==='saving'||goBackState==='requested'}),
      copy('p',...notices[goBackState],{class:'secondary',role:'status','data-screens-go-back-status':''}));
    return panel;
  }
  function settingsScreen(){
    const p=backend.readProjection(),planned=plannedSettings(p),weekdayPolicy=!!planned.studyPolicy;
    const paceInput=(key,attrs)=>h('input',{...attrs,id:'study-pace-'+key,value:paceDraft[key]??planned[key],oninput:event=>{paceDraft[key]=event.currentTarget.value;}});
    const newCount=paceInput('newPerDayTotal',{type:'number',min:1,max:200,disabled:weekdayPolicy,'aria-label':'1日の新規カード上限'});
    const tz=paceInput('learnerTimezone',{'aria-label':'学習日のタイムゾーン'});
    function savePace(key,input,value){
      const submitted=input.value;
      run(backend.command('settings',{key,value}),()=>{
        if(paceDraft[key]===submitted)delete paceDraft[key];
        message('翌日の学習日から変更します。');render();
      });
    }
    const swipe=h('input',{type:'checkbox',checked:swipeGrading,'data-swipe-grading':'','aria-describedby':'swipe-grading-help',onchange:async event=>{
      if(updateBoundary?.held)return;const input=event.currentTarget,previous=swipeGrading;swipeGrading=input.checked;
      const end=beginFlight('preference');
      try{await preferences.setItem('nihongo.swipe-grading.v1',String(swipeGrading));}
      catch{swipeGrading=previous;input.checked=previous;message('この端末に操作の設定を保存できません。');}
      finally{end();}
    }});
    const revealSpeakToggle=(bunkiStudy?savedReveal():cardSpeakBridge)?h('input',{type:'checkbox',checked:speakOnReveal,'data-speak-on-reveal':'',onchange:async event=>{
      if(updateBoundary?.held)return;const input=event.currentTarget,previous=speakOnReveal;speakOnReveal=input.checked;
      const end=beginFlight('preference');
      try{await preferences.setItem('nihongo.speak-on-reveal.v1',String(speakOnReveal));}
      catch{speakOnReveal=previous;input.checked=previous;message('この端末に操作の設定を保存できません。');}
      finally{end();}
    }}):null;
    const file=h('input',{type:'file',accept:'.json,application/json','aria-label':'バックアップを選ぶ',onchange:async e=>{if(updateBoundary?.held)return;const end=beginFlight('import');try{const backup=JSON.parse(await e.target.files[0].text());await backend.importBackup(backup);message('互換のある保存済み記録を追加しました。');render();}catch(error){message(error.message==='backup-has-pending-events-recovery-required'?'未送信の記録を含むため自動復元できません。元の端末とバックアップを保管してください。':'学習者・内容の整合性を確認できませんでした。記録は置き換えていません。');}finally{end();}}});
    const sheet=(id,kicker,title,description,...body)=>h('section',{class:'sheet','data-settings-section':id},h('div',{class:'sheet-head'},h('p',{class:'kicker'},kicker),h('h2',{},title),description?h('p',{class:'sheet-desc'},description):null),...body);
    return h('section',{class:'settings'},h('header',{class:'screen-head stacked'},h('h1',{},'設定'),h('p',{class:'secondary'},'この端末の表示と、すべてのデッキ共通の学習設定。')),...(platform.nativeSync?[nativeSyncSettings()]:[]),...(typeof platform.backupStatus==='function'?[backupDetail()]:[]),platform.onScreenChange?h('section',{class:'sheet host-settings','data-host-settings':''}):null,
      ...((platform.audioDownloads||platform.audioDownloadFailure)?[audioDownloadsDetail()]:[]),appVersionSettings(),screensVersionSettings(),
      sheet('appearance','表示','この端末の見え方','色はこの端末だけに保存します。学習履歴や他の端末の色は変わりません。',h('div',{class:'control-grid'},themePicker(),languagePicker()),h('label',{class:'swipe-grading-setting'},swipe,h('span',{},'スワイプで採点（この端末のみ）')),h('p',{id:'swipe-grading-help',class:'secondary'},'初期設定はオフです。左で「もう一度」、右で「正解」。'),h('label',{class:'swipe-grading-setting'},h('input',{type:'checkbox',checked:intervalHints,'data-interval-hints':'',onchange:async event=>{if(updateBoundary?.held)return;intervalHints=event.target.checked;const end=beginFlight('preference');try{await preferences.setItem('nihongo.interval-hints.v1',String(intervalHints));}catch{message('この端末に表示設定を保存できません。');}finally{end();}}}),h('span',{},'次の復習までの間隔を表示（この端末のみ）')),wholeCardSpeech&&revealSpeakToggle?h('label',{class:'swipe-grading-setting'},revealSpeakToggle,bunkiStudy?copy('span','答えを表示したら端末にある音声だけを再生','Play saved audio only when I reveal an answer'):h('span',{},VOICE_WORDS.speakOnReveal[0])):null,
        readingLightKept()?readingLightPicker():null),
      ...(legacyHistory?[sheet('legacy-display','引き継ぎ','引き継いだ表示設定',null,...legacyHistory.decks.map(d=>h('p',{class:'secondary','data-legacy-settings':''},`${d.deckId} · 一日の新規 ${d.preferences.newPerDay} · 読み方 ${d.preferences.mode} · 全文英訳 ${d.preferences.gloss} · 文脈 ${d.preferences.zoom}`)),h('p',{class:'secondary'},themePreferenceSet?'色はこの端末の指定を使っています。':'以前の色指定は未設定です。自動表示のまま、設定値は書き込んでいません。'))]:[]),
      sheet('pace','学習','共通の学習ペース','1日の新規カード上限と学習日の区切りは、すべてのデッキ共通です。変更は翌日の学習日から有効です。',h('div',{class:'setting-row'},h('label',{},'1日の新規カード上限',newCount),button('翌日から変更',()=>{const value=newCount.valueAsNumber;if(!Number.isSafeInteger(value)||value<1||value>200)return message('1日の新規カード上限は1〜200の整数を入力してください。');savePace('newPerDayTotal',newCount,value);},{disabled:weekdayPolicy})),weekdayPolicy?h('p',{class:'secondary','data-weekday-policy-active':''},'曜日ごとの新規カード上限を使っています。今日のカスタム学習パネルで変更できます。'):null,
      h('div',{class:'setting-row'},h('label',{},'学習日のタイムゾーン',tz),button('翌日から変更',()=>savePace('learnerTimezone',tz,tz.value))),
      p.pendingSettings.length?h('p',{class:'sheet-note'},'翌日からの設定変更を保存しています。'):null),
      sheet('backup','データ','バックアップ','記録をすべて書き出すか、互換のあるバックアップを追加します。',h('div',{class:'sheet-actions'},button('すべて書き出す',()=>downloadBackup(),{class:'quiet'})),h('label',{class:'file-field'},h('span',{},'バックアップを選ぶ'),file),h('p',{class:'secondary'},'同じ端末の互換な保存済み記録だけを追加します。別端末ごとに作った模擬割当の履歴は統合できません。未送信記録は自動移行せず、元の端末とバックアップの保管が必要です。')),
      cacheLimitNotice(),h('p',{class:'content-note'},nativeSyncState.paired?'記録はこのMacに保存され、iPhoneと同期されます。':'記録はこの端末に保存されます。'),
      h('details',{'data-study-diagnostics':'',class:'sheet'},h('summary',{},'診断情報'),h('p',{},'技術的な保存・同期の情報です。'),h('pre',{'data-study-diagnostics-values':''},diagnosticValues())));
  }
  function onKey(event){
    if(typeof updateBoundary!=='undefined'&&updateBoundary?.held)return;
    lastInputSource='key';
    if(event.defaultPrevented)return;
    if(current?.sessionInfoOpen&&!document.querySelector('dialog[open]')){menuKey(event);return;}
    if(event.repeat||event.isComposing||event.keyCode===229)return;
    const practiceOpen=typeof practiceOnceModal!=='undefined'&&!!practiceOnceModal;
    if(busy){const rating=/^[1-4]$/.test(event.key)?event.key:null;if((pop||practiceOpen)&&rating&&!event.metaKey&&!event.ctrlKey&&!event.altKey){event.preventDefault();}return;}
    const editing=event.target.closest?.('input,select,textarea,[contenteditable]');
    if(screen==='finish'&&!document.querySelector('dialog[open]')){if(event.metaKey||event.ctrlKey||event.altKey)return;if(event.key===' '){event.preventDefault();return;}if(finishBlocked()){event.preventDefault();return;}if(editing||event.target.closest?.('button,a,summary'))return;const action=event.key==='Enter'||event.key==='Escape'?finishDone:({p:()=>main.querySelector('[data-practice-today]')?.click(),n:()=>main.querySelector('[data-add-new]')?.click(),a:()=>main.querySelector('[data-review-tomorrow]')?.click(),c:openCustomSession})[event.key.toLowerCase()];if(action){event.preventDefault();action();}return;}
    if(!document.querySelector('dialog[open]')&&event.metaKey&&event.key.toLowerCase()==='z'&&!event.shiftKey&&!event.altKey&&!editing&&screen==='study'&&lastReview){event.preventDefault();closePopover();undoLast();return;}
    if(event.metaKey||event.ctrlKey||event.altKey)return;
    const rating=/^[1-4]$/.test(event.key)?event.key:null;
    // PR-5b: strictly suppress 1-4 FSRS rating keys while word popover/sheet or Practice once overlay is open.
    if((pop||practiceOpen)&&rating&&!editing){event.preventDefault();return;}
    if(pop||practiceOpen||document.querySelector('dialog[open]')||event.target.closest?.('button,input,select,textarea,summary,a,audio,video,[contenteditable]'))return;
    if(screen==='study'&&current&&!event.shiftKey&&event.key.toLowerCase()==='l'){event.preventDefault();ear.tapMark();return;}
    if(screen==='study'&&current&&event.key.toLowerCase()==='p'){
      if(!current.revealed){if(main.querySelector('[data-card-audio="front"]')){event.preventDefault();pressFrontAudio(current);}return;}
      if(sharedAudioDeclared){event.preventDefault();pressAnswerAudio(current);return;}
      if(cardSpeakBridge){event.preventDefault();pressAnswerAudio(current);return;}
      if(trialAudioReady(current)){event.preventDefault();playTrialAudio(current);}
      return;
    }
    if(event.key.toLowerCase()==='u'&&lastReview){event.preventDefault();undoLast();return;}
    if(screen==='study'&&event.key==='?'){event.preventDefault();keySheet();return;}
    if(screen==='study'&&current?.revealed&&event.key.toLowerCase()==='e'){const fold=main.querySelector('[data-card] details:has([data-full-translation]),[data-card] details.grammar-translation');if(fold){event.preventDefault();fold.open=!fold.open;}return;}
    if(screen==='today'&&event.key==='Enter'&&!event.shiftKey){const primary=main.querySelector('[data-start]:not(:disabled)');if(primary){event.preventDefault();primary.click();}return;}
    if(screen!=='study'||!current)return;
    if(!current.revealed&&!event.shiftKey&&[' ','Enter'].includes(event.key)&&win.getSelection()?.isCollapsed!==false){event.preventDefault();revealCard(current,'key');}
    else if(current.revealed&&[' ','Enter'].includes(event.key)){event.preventDefault();if(!current.committed&&!event.shiftKey&&win.performance.now()-(current.revealedAt??Infinity)>=300)grade(3,'key');}
    else if(current.revealed&&!current.committed&&rating){event.preventDefault();grade(Number(rating),'key');}}
  document.addEventListener('keydown',onKey);
  const outsidePopover=event=>{lastInputSource='pointer';if(event.target.closest?.('[data-speak-selection]'))return;if(pendingWordLookup||(pop&&!pop.node.contains(event.target)&&!pop.anchor?.contains(event.target)))closePopover();};document.addEventListener('pointerdown',outsidePopover,true);
  document.addEventListener('selectionchange',watchSpeakSelection);
  for(const type of ['pointerdown','click','pointermove','keydown'])document.addEventListener(type,earHandlers[type],true);
  document.addEventListener('scroll',earBands.redraw,true);win.addEventListener('resize',earBands.redraw);
  document.documentElement.addEventListener('pointerleave',earHandlers.pointerleave);
  const escape=event=>{if(updateBoundary?.held||event.defaultPrevented||event.repeat||event.isComposing||event.keyCode===229)return;if(event.key==='Escape'){if(practiceOnceModal){event.preventDefault();closePracticeOnce();}else if(pop||pendingWordLookup){event.preventDefault();closePopover();}else{const modal=root.querySelector('dialog[open]');if(modal){event.preventDefault();if(customBusy&&modal.hasAttribute('data-new-card-sheet'))return;modal.dispatchEvent(new Event('cancel',{cancelable:true}));modal.close();modal.remove();syncStudyRecallTimer();if(pendingIntent)render();}else if(screen==='finish'){event.preventDefault();finishDone();}else if(screen==='study'){event.preventDefault();if(current?.sessionInfoOpen)setStudyMenu(false);else endStudy();}}}};document.addEventListener('keydown',escape);
  const unsubscribe=backend.subscribe(()=>{observeSharedActivity();updateStatus({presentation:true}).catch(()=>{});if(!['study','finish'].includes(screen)&&!busy)render();});
  if(backend.refreshLocalDayBudget)budgetWatcher=watchLocalDayBudget({refresh:trackBudgetRefresh,getProjection:()=>backend.readProjection(),now,canRefresh:()=>!updateBoundary?.held&&!busy&&!typedBusy&&!customBusy&&!pendingIntent&&!(screen==='study'&&current?.revealed),onRefresh:()=>{if(!['study','finish'].includes(screen))render();},schedule:(fn,delay)=>win.setTimeout(fn,delay),cancel:id=>win.clearTimeout(id)});
  const budgetWake=()=>{if(updateBoundary?.held||document.visibilityState==='hidden')return;if(parkedStudy)render();budgetWatcher?.check();};
  function refreshFinishConnection(){
    if(disposed||updateBoundary?.held||screen!=='finish'||!finishState)return;
    if((finishState.conditionView??finishState.view).conditions.offline===!online())return;
    const node=main.querySelector('[data-finish-conditions]');if(!node)return;
    const sync=main.querySelector('[data-finish-sync]');
    if(sync)renderInterfacePair(sync,'保存状態を確認中…','Checking save status…',interfaceLanguage);
    const {today,availability,laterToday,conditions}=dayView({restEvidence:false});
    finishState.conditionView={today,availability,laterToday,conditions};
    refreshFinishConditions(node,finishState.conditionView);
    localize();
  }
  const availabilityWake=()=>{if(online())startedOffline=false;observeSharedActivity();if(updateBoundary?.held)return;if(screen==='today')render();else{refreshFinishConnection();updateStatus();}};
  const unsubscribeSyncState=platform.subscribeSyncState?.(()=>{refreshFinishConnection();updateStatus({presentation:true}).catch(()=>{});});
  win.addEventListener('online',availabilityWake);win.addEventListener('offline',availabilityWake);
  win.addEventListener('focus',budgetWake);document.addEventListener('visibilitychange',budgetWake);
  // Row 119 sync policy (paired Mac native-worker-prod): never autosync after
  // each card. Auto-sync only on open, every 15 minutes, on explicit Sync now,
  // on app close/quit, or to recover a retryable failure / paused catch-up /
  // proved provisional observation.
  const AUTO_SYNC_INTERVAL_MS=15*60*1000;
  let observationSyncTimer=null,syncRetryTimer=null,periodicSyncTimer=null,syncRetryStep=0;
  let nextPeriodicSyncAt=now()+AUTO_SYNC_INTERVAL_MS,closeFlushFlight=null,deferredStartupSync=false;
  const retryableSyncFailure=()=>[nativeSyncActionError,nativeSyncState.error].some(isRetryableProdSyncError);
  const autoSyncAllowed=(retryErrors=false)=>!disposed&&!updateBoundary?.held&&online()&&document.visibilityState!=='hidden'&&platform.storageKind==='native-worker-prod'&&platform.nativeSync?.pairingEnabled&&nativeSyncState.paired&&[nativeSyncActionError,nativeSyncState.error].every(error=>!error||retryErrors&&isRetryableProdSyncError(error))&&!['update-required','bootstrap-required','pairing-disabled'].includes(nativeSyncState.state);
  const pendingAllowsSync=()=>{
    if(!pendingIntent)return true;
    const result=pendingOperation?.result,state=operationState(result,pendingOperation?.policy),resolution=result?.resolution;
    // Only a proved provisional observation needs upload to learn its canonical
    // outcome. Unknown saves and blocked projection/admission stay explicit.
    return state.persisted&&state.phase==='pending'&&!state.updateRequired&&
      (resolution?resolution.eventId===result.eventId&&resolution.status==='observation'&&resolution.outcome?.status==='observation':
        result?.kind==='observation-only'&&result.outcome?.status==='observation');
  };
  function clearSyncRetry(){win.clearTimeout(syncRetryTimer);syncRetryTimer=null;syncRetryStep=0;}
  function armPeriodicSync(minDelay=0){
    win.clearTimeout(periodicSyncTimer);periodicSyncTimer=null;
    if(disposed||platform.storageKind!=='native-worker-prod'||!platform.nativeSync)return;
    periodicSyncTimer=win.setTimeout(()=>{periodicSyncTimer=null;attemptAutoSync();},Math.max(minDelay,nextPeriodicSyncAt-now()));
  }
  function markPeriodicSync(at=now()){nextPeriodicSyncAt=at+AUTO_SYNC_INTERVAL_MS;armPeriodicSync();}
  function scheduleSyncRetry(){
    if(syncRetryTimer!==null||!autoSyncAllowed(true))return;
    const delay=[5000,30000,120000][Math.min(syncRetryStep++,2)];
    syncRetryTimer=win.setTimeout(()=>{syncRetryTimer=null;attemptAutoSync(true);},delay);
  }
  function scheduleObservationSync(){
    if(disposed||updateBoundary?.held||platform.storageKind!=='native-worker-prod'||!pendingIntent)return;
    win.clearTimeout(observationSyncTimer);
    observationSyncTimer=win.setTimeout(async()=>{
      observationSyncTimer=null;
      if(updateBoundary?.held||!pendingIntent||!autoSyncAllowed()||!pendingAllowsSync()){if(retryableSyncFailure())scheduleSyncRetry();return;}
      if(nativeSyncBusy||busy||typedBusy||customBusy){scheduleObservationSync();return;}
      try{
        const status=await backend.status();
        if(!pendingIntent||!autoSyncAllowed()||nativeSyncBusy||busy||typedBusy||customBusy||!pendingAllowsSync()){if(retryableSyncFailure())scheduleSyncRetry();return;}
        if(status.pendingUpload>0)await runNativeSync(()=>platform.nativeSync.sync(),{quiet:true});
      }catch{/* Save-status polling reports a failed local read. */}
    },300);
  }
  // 15-minute periodic cadence; ordinary focus/visibility wakes stay quiet
  // inside the window unless recovering a retryable failure or paused catch-up.
  let lastAutoSync=-Infinity,lastReconnectReset=-Infinity;
  function attemptAutoSync(retry=false,{startup=false,reconnect=false}={}){
    if(startup)deferredStartupSync=true;
    if(!autoSyncAllowed(true)){
      clearSyncRetry();
      if(!disposed&&periodicSyncTimer===null)armPeriodicSync(AUTO_SYNC_INTERVAL_MS);
      return;
    }
    const at=now(),due=at>=nextPeriodicSyncAt,startupWake=startup||deferredStartupSync,offlineWake=offlineRecoveryPending&&!retryableSyncFailure();
    const blockedByCadence=!startupWake&&!retry&&!due&&!offlineWake&&(!retryableSyncFailure()||at-lastAutoSync<60000);
    if(nativeSyncState.catchUp?.reason!=='paused'&&blockedByCadence){
      if(retryableSyncFailure())scheduleSyncRetry();
      if(periodicSyncTimer===null)armPeriodicSync();
      return;
    }
    if(nativeSyncBusy||busy||typedBusy||customBusy||!pendingAllowsSync()){scheduleSyncRetry();return;}
    if(!retryableSyncFailure())syncRetryStep=0;
    offlineRecoveryPending=false;deferredStartupSync=false;
    win.clearTimeout(syncRetryTimer);syncRetryTimer=null;lastAutoSync=at;markPeriodicSync(at);
    runNativeSync(()=>platform.nativeSync.sync(),{quiet:true});
  }
  async function flushBeforeClose({shutdown=false}={}){
    if(closeFlushFlight)return closeFlushFlight;
    closeFlushFlight=(async()=>{
      if(disposed||updateBoundary?.held||platform.storageKind!=='native-worker-prod'||!platform.nativeSync)return {attempted:false,synced:false,reason:'inactive'};
      const inFlight=()=>busy||typedBusy||customBusy;
      const settleDeadline=now()+(shutdown?4000:2000);
      while(!disposed&&!updateBoundary?.held&&(inFlight()||!pendingAllowsSync())){
        if(!inFlight()&&!pendingAllowsSync())break;
        if(now()>=settleDeadline)break;
        await new Promise(resolve=>win.setTimeout(resolve,25));
      }
      if(disposed||updateBoundary?.held)return {attempted:false,synced:false,reason:'inactive'};
      if(inFlight())return {attempted:false,synced:false,saveInFlight:true,reason:'save-in-flight'};
      if(!pendingAllowsSync())return {attempted:false,synced:false,reason:'pending-blocked'};
      if(activeNativeSyncFlight){try{await activeNativeSyncFlight;}catch{}}
      if(disposed||updateBoundary?.held||!online()||!platform.nativeSync.pairingEnabled||!nativeSyncState.paired||
         [nativeSyncActionError,nativeSyncState.error].some(Boolean)||
         ['update-required','bootstrap-required','pairing-disabled'].includes(nativeSyncState.state)){
        return {attempted:false,synced:false,reason:'not-allowed'};
      }
      let status;try{status=await backend.status();}catch{return {attempted:false,synced:false,reason:'status-failed'};}
      if(status.pendingUpload===0&&status.applied===status.head&&nativeSyncState.state==='up-to-date'&&!nativeSyncState.catchUp){
        return {attempted:false,synced:true,reason:'up-to-date'};
      }
      if(!shutdown&&document.visibilityState==='hidden'&&typeof platform.nativeSync.flushOnClose==='function'){
        try{
          const sent=await platform.nativeSync.flushOnClose();
          return {attempted:true,dispatched:Boolean(sent),synced:false,reason:sent?'dispatched-keepalive':'skipped'};
        }catch(error){return {attempted:true,dispatched:false,synced:false,reason:error?.message||'flush-failed'};}
      }
      await runNativeSync(()=>platform.nativeSync.sync(shutdown?{allowHidden:true}:undefined),{quiet:true});
      let after=null;try{after=await backend.status();}catch{}
      const reconciled=!nativeSyncActionError&&!nativeSyncState.error&&!nativeSyncState.catchUp&&
        nativeSyncState.state==='up-to-date'&&after!==null&&after.pendingUpload===0&&after.applied===after.head;
      return {
        attempted:true,
        synced:reconciled,
        reason:reconciled?'synced':(nativeSyncActionError||nativeSyncState.error||(nativeSyncState.catchUp?'catch-up-paused':'pending-remaining')),
      };
    })().finally(()=>{closeFlushFlight=null;});
    return closeFlushFlight;
  }
  const autoSync=()=>attemptAutoSync();
  const markOfflineForSync=()=>{if(platform.storageKind==='native-worker-prod')offlineRecoveryPending=true;};
  const reconnectSync=()=>{
    const at=now();if(retryableSyncFailure()&&at-lastReconnectReset>=10000){lastAutoSync=-Infinity;lastReconnectReset=at;}
    attemptAutoSync(false,{reconnect:true});
  };
  win.addEventListener('online',reconnectSync);win.addEventListener('offline',markOfflineForSync);
  win.addEventListener('focus',autoSync);document.addEventListener('visibilitychange',autoSync);
  const backupWake=()=>backupObserver.wake();
  if(typeof platform.backupStatus==='function'){win.addEventListener('focus',backupWake);document.addEventListener('visibilitychange',backupWake);}
  const updateDraftWake=()=>updateBoundary?.sync();root.addEventListener('input',updateDraftWake);root.addEventListener('change',updateDraftWake);
  const onPositionHidden=()=>{if(document.visibilityState==='hidden'){pendingStart++;savePendingScroll();}};
  document.addEventListener('visibilitychange',onPositionHidden);
  const onPageHide=()=>{pendingStart++;savePendingScroll();void flushBeforeClose();};
  win.addEventListener('pagehide',onPageHide);
  if(platform.storageKind==='native-worker-prod'&&platform.nativeSync)armPeriodicSync();
  observeSharedActivity();render();
  const loadTrialAudio=()=>{
    if(disposed||updateBoundary?.held||document.visibilityState==='hidden')return;
    if(cardSpeakBridge)return;
    if(sharedAudioDeclared){
      if(sharedAudioRootState==='idle'||sharedAudioRootState==='offline')loadSharedAudioRoot();
      if(current?.audioResult?.status==='offline-missing'){
        current.audioResult=null;current.audioResolverKey=null;
      }
      syncSharedAudioCurrent();
      return;
    }
    trialAudio.load().then(()=>{if(!disposed)syncTrialAudioControl();},()=>{if(!disposed)syncTrialAudioControl();});
  };
  const audioDownloadsChanged=()=>{
    if(disposed)return;
    const snapshot=platform.audioDownloads.read(),previous=audioDownloadsSnapshot,{state}=snapshot;
    audioDownloadsSnapshot=snapshot;
    const suspended=['paused','disposed'].includes(state),resumed=audioDownloadsSuspended&&!suspended;
    audioDownloadsSuspended=suspended;
    const completed=previous?.state==='downloading'&&['saved','error','cancelled'].includes(state);
    const installed=previous&&snapshot.installedPacks!==previous.installedPacks;
    const retry=resumed||completed||installed||state==='saved'&&previous?.state!=='saved';
    if(suspended){
      if(sharedAudioDeclared)invalidateDownloadedAudio();
    }else{
      if(resumed||['saved','idle','cancelled'].includes(state))audioDownloadActionFailed=false;
      if(retry){
        retryDownloadedAudio();
        loadTrialAudio();
      }
    }
    syncAudioDownloads();
  };
  const unsubscribeAudioDownloads=platform.audioDownloads?.subscribe(audioDownloadsChanged);
  if(platform.audioDownloads)audioDownloadsChanged();
  const preloadOnlineWake=()=>{audioPreloader?.onOnline();};
  win.addEventListener('online',preloadOnlineWake);
  win.addEventListener('online',loadTrialAudio);win.addEventListener('focus',loadTrialAudio);document.addEventListener('visibilitychange',loadTrialAudio);
  loadTrialAudio();
  backupObserver.start();
  reconcileUnknownFactoryRows();
  const appUpdateCheckEvent=()=>{if(disposed)return;if(screen!=='settings')navigate('settings');void checkAppUpdate();};
  if(nativeAppUpdate){win.addEventListener('nihongo-app-update-check',appUpdateCheckEvent);void refreshAppUpdateStatus();}
  if(platform.storageKind==='native-worker-prod'&&platform.nativeSync)updateStatus().catch(()=>{});
  // The mounting host must decline an older player before handing it a
  // requested card. This capability is local to the API, never stored.
  return Object.freeze({pinnedRequestVersion:1,requestUpdateBoundary:token=>updateBoundary.request(token),readUpdateState:()=>updateBoundary.read(),releaseUpdateBoundary:token=>updateBoundary.release(token),subscribeUpdateState:listener=>updateBoundary.subscribe(listener),showTask,navigate:next=>{if(['today','words','record','settings'].includes(next))navigate(next);},refreshStatus:updateStatus,flushBeforeClose,readIntentProjection,appendIntent,syncIntentJournal,openPracticeOnce,read:()=>({screen,module,current,busy:busy||typedBusy||customBusy,pendingIntent,theme,themePreferenceSet,interfaceLanguage,audioPreload:audioPreloader?.snapshot()??null,practiceOnceOpen:!!practiceOnceModal,intentHeadSeq:readIntentProjection().headServerSeq}),dispose(){
    // Entry and first reveal already persisted. A retiring frame can be older
    // than a revealed, graded or replaced attempt in a different tab.
    if(disposed)return;
    if(nativeAppUpdate)win.removeEventListener('nihongo-app-update-check',appUpdateCheckEvent);
    document.removeEventListener('visibilitychange',onPositionHidden);
    savePendingScroll();cancelPendingScroll();win.removeEventListener('pagehide',onPageHide);
    closePracticeOnce();win.removeEventListener('online',preloadOnlineWake);audioPreloader?.dispose();unsubscribeAudioDownloads?.();win.removeEventListener('storage',sharedReadingLightChanged);stopTrialAudio();ear.dispose();for(const type of ['pointerdown','click','pointermove','keydown'])document.removeEventListener(type,earHandlers[type],true);document.documentElement.removeEventListener('pointerleave',earHandlers.pointerleave);document.removeEventListener('scroll',earBands.redraw,true);win.removeEventListener('resize',earBands.redraw);earBands.dispose();aimEarHighlight(null);delete document.documentElement.dataset.ear;delete document.documentElement.dataset.earMode;delete document.documentElement.dataset.embedded;stopSpeakSelection();stopSpeakReader();stopSpeakBlocks();stopWordSpeech();delete document.documentElement.dataset.readingLight;speakPlayer.dispose();clearVoiceWhy();win.clearTimeout(voiceLineTimer);voiceLineTimer=null;voiceLineToken=null;for(const id of settleTimers)win.clearTimeout(id);settleTimers.clear();studyAudio?.dispose?.();disposed=true;updateBoundary.dispose();root.removeEventListener('input',updateDraftWake);root.removeEventListener('change',updateDraftWake);backupObserver.dispose();win.removeEventListener('focus',backupWake);document.removeEventListener('visibilitychange',backupWake);nativeStatusGeneration++;clearSyncRetry();win.clearTimeout(observationSyncTimer);win.clearTimeout(periodicSyncTimer);periodicSyncTimer=null;win.clearTimeout(saveBacklogTimer);win.clearTimeout(toastTimer);win.clearTimeout(finishGuardTimer);panelObserver?.disconnect();budgetWatcher?.dispose();win.removeEventListener('online',availabilityWake);win.removeEventListener('online',reconnectSync);win.removeEventListener('offline',availabilityWake);win.removeEventListener('offline',markOfflineForSync);win.removeEventListener('focus',budgetWake);document.removeEventListener('visibilitychange',budgetWake);win.removeEventListener('focus',autoSync);document.removeEventListener('visibilitychange',autoSync);platform.nativeSync?.dispose?.();factoryStatuses.dispose();stopProvisionalListener();rubyLayout.dispose();current?.timer.dispose();current?.hesitation?.dispose();parkedStudy?.current.timer.dispose();parkedStudy?.current.hesitation?.dispose();closePopover();unsubscribe();unsubscribeSyncState?.();dark.removeEventListener('change',darkChanged);document.removeEventListener('keydown',onKey);document.removeEventListener('keydown',escape);document.removeEventListener('pointerdown',outsidePopover,true);document.removeEventListener('selectionchange',watchSpeakSelection);win.clearTimeout(selectionChipTimer);selectionChip?.remove();selectionChip=null;win.removeEventListener('online',loadTrialAudio);win.removeEventListener('focus',loadTrialAudio);document.removeEventListener('visibilitychange',loadTrialAudio);trialAudioPlaybackGeneration++;trialAudio?.dispose();revealSpeak.drop();closeCardSpeakContext();mediaLink.dispose();root.replaceChildren();}});
}
