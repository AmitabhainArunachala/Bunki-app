/** Host the exact canonical study UI in a same-origin frame. No second player,
 * admission policy, or legacy-ledger writer is implemented in this module. */
import {onTrialReplaced,sharedStudyRuntime,sharedPresentationBinding} from '../../shared-study-runtime.mjs';
import {openBunkiStudyVoice} from '../../modules/shared-study-voice.mjs';
import {acceptIntentEntries} from '../../vendor/shared-study-engine/client/engine.mjs';
let serial=0;
// M12 · Bunki's word pages, handed over by corridor.js when it loads this module. Never imported from here: word-entry.mjs
// imports corridor.js, and that starts the whole app on a page that asked only for the study screen.
let roomWordDoor=null;
export function takeWordDoor(door) {roomWordDoor=typeof door?.open==='function'?door:null;}
/** calls back when an open record has ended: a pairing that is over, or an unpaired record that a backup has replaced */
const hearEnd=(paired,adapter,listener)=>paired?paired.onClosed?.(listener):onTrialReplaced(adapter,listener);
const element=(tag,text)=>{const node=document.createElement(tag);if(text)node.textContent=text;return node;};

const NIGHT_LOOKS=new Set(['rokusho','yoru','kin','nami','hakuu','kaku','kara']);
const INDIGO_NIGHT_LOOKS=new Set(['yoru','kin','nami']);
const cssVar=(style,name)=>style?.getPropertyValue(name)?.trim()||'';

/** Read Bunki's active 11-look theme and language so the embedded study frame sits seamlessly
 * on the parent paper/night surface without double chrome or contrast clashes. */
export function readHostAppearance({english=true}={}) {
  const html=document.documentElement;
  const raw=(html?.getAttribute('data-theme')||'').trim().toLowerCase();
  const look=raw||'hokusai';
  const isNight=NIGHT_LOOKS.has(look);
  const baseTheme=isNight?(INDIGO_NIGHT_LOOKS.has(look)?'ai':'dark'):'washi';
  const rootStyle=typeof getComputedStyle==='function'&&html?getComputedStyle(html):null;
  const bodyStyle=typeof getComputedStyle==='function'&&document.body?getComputedStyle(document.body):null;
  const pick=(...names)=>{
    for(const name of names){
      const fromBody=cssVar(bodyStyle,name);
      if(fromBody)return fromBody;
      const fromRoot=cssVar(rootStyle,name);
      if(fromRoot)return fromRoot;
    }
    return '';
  };
  const ground=pick('--ground')||(isNight?'#131a30':'#f1e9d3');
  const ink=pick('--ink')||(isNight?'#f4ecd9':'#1c2f42');
  const ink2=pick('--ink-2')||(isNight?`color-mix(in srgb, ${ink} 82%, ${ground})`:`color-mix(in srgb, ${ink} 78%, ${ground})`);
  const surface=pick('--ground-0')||(isNight?`color-mix(in srgb, ${ground} 88%, ${ink})`:`color-mix(in srgb, ${ground} 58%, #ffffff)`);
  const raised=isNight?`color-mix(in srgb, ${surface} 90%, ${ink})`:(pick('--ground-2')||`color-mix(in srgb, ${ground} 86%, ${ink})`);
  const overlay=isNight?`color-mix(in srgb, ${surface} 84%, ${ink})`:surface;
  const line=pick('--line')||(isNight?`color-mix(in srgb, ${ink} 20%, transparent)`:`color-mix(in srgb, ${ink} 16%, transparent)`);
  const lineStrong=`color-mix(in srgb, ${ink} 42%, transparent)`;
  const muted=isNight?`color-mix(in srgb, ${ink} 74%, ${ground})`:ink2;
  const red=pick('--red')||(isNight?'#ef8079':'#b03a2e');
  const ai=pick('--ai')||(isNight?'#d9b25f':'#2a4f6f');
  const accent=isNight?ai:red;
  const onAccent=isNight?ground:'#ffffff';
  const hasUiClass=!!document.body&&(document.body.classList.contains('ui-bi')||document.body.dataset.ready==='1');
  const htmlLang=(html?.getAttribute('lang')||'').toLowerCase();
  const language=hasUiClass?(document.body.classList.contains('ui-bi')?'en':'ja'):(htmlLang==='ja'?'ja':htmlLang==='en'?'en':(english?'en':'ja'));
  return Object.freeze({
    look,
    baseTheme,
    scheme:isNight?'dark':'light',
    language,
    tokens:Object.freeze({
      ground,
      surface,
      raised,
      overlay,
      ink,
      secondary:ink2,
      muted,
      line,
      'line-strong':lineStrong,
      accent,
      'on-accent':onAccent,
      vermilion:red,
      texture:'none',
      'reading-multiplier':pick('--reading-multiplier')||'1',
    }),
  });
}

function subscribeHostAppearance(listener,{english=true}={}) {
  if(typeof MutationObserver!=='function'||!document.documentElement)return ()=>{};
  let disposed=false;
  const push=()=>{if(!disposed)listener(readHostAppearance({english}));};
  const rootObserver=new MutationObserver(push);
  rootObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','data-live-depth','data-reading-size','lang']});
  let bodyObserver=null;
  if(document.body){
    bodyObserver=new MutationObserver(push);
    bodyObserver.observe(document.body,{attributes:true,attributeFilter:['class']});
  }
  return ()=>{
    disposed=true;
    rootObserver.disconnect();
    bodyObserver?.disconnect();
  };
}

export function renderSharedFence(main,{english=true,onLeave}={}) {
  const p=element('p',english?'This practice contract is not mapped to shared study. Its existing history is preserved; grading is unavailable here.':'この練習は共通の学習にまだ対応していません。記録は保持され、ここでは採点しません。');
  main.append(p);if(onLeave){const back=element('button',english?'Back':'戻る');back.type='button';back.onclick=onLeave;main.append(back);}
}

/** A paired study surface whose pairing is no more (the server refused it, or another tab forgot or changed it):
 * the engine's screen goes and the page says why in plain words, with the one step that brings study back. */
function renderClosed(root,notice,{english,onLeave}) {
  root.dataset.sharedStudy='ended';root.dataset.sharedStudyReason=String(notice.code);root.replaceChildren();
  root.append(element('p',english?notice.line[1]:notice.line[0]));
  const again=element('button',english?'Reopen Bunki':'Bunki を開き直す');again.type='button';again.onclick=()=>location.reload();root.append(again);
  if(onLeave){const back=element('button',english?'Back':'戻る');back.type='button';back.onclick=onLeave;root.append(back);}
}

function pinnedUnavailable(root,english,onLeave) {
  root.dataset.sharedStudy='blocked';
  const message=element('p',english?'This card is unavailable right now.':'今はこのカードを開けません。');
  message.setAttribute('role','status');message.style.fontSize='max(18px,1em)';
  const back=element('button',english?'← Back to Bunki':'← Bunkiに戻る');
  back.type='button';back.className='shared-study-back';back.onclick=onLeave;
  root.replaceChildren(back,message);
}

export async function render(main,{deckId,english=true,onLeave,autoStart,pinnedStudy,words=roomWordDoor}={}) {
  const request=++serial,root=element('section');root.dataset.sharedStudy='loading';main.append(root);
  // a paired host that has stopped on this page does not start again here: the page says so and offers to reopen
  const paired=globalThis.bunkiSharedStudyHost,stopped=paired?.closed?.();
  if(stopped){renderClosed(root,stopped,{english,onLeave});return;}
  const opening=element('p',english?'Opening your study record…':'学習記録を開いています…');
  opening.setAttribute('role','status');root.append(opening);
  let adapter,voice=null;
  try {[adapter,voice]=await Promise.all([sharedStudyRuntime(),openBunkiStudyVoice().catch(()=>null)]);}
  catch(error){
    if(request!==serial||!root.isConnected)return;root.dataset.sharedStudy='blocked';root.replaceChildren();
    if(pinnedStudy!==undefined)return pinnedUnavailable(root,english,onLeave);
    // A paired host says its own refusal in plain words ([ja, en]); every other cause keeps the general line and its code.
    const line=Array.isArray(error?.bunkiLine)&&error.bunkiLine.length===2?error.bunkiLine:null;
    if(line){root.dataset.sharedStudyReason=String(error.message);root.append(element('p',english?line[1]:line[0]));}
    else{
    root.append(element('p',english?'Your previous deck history is preserved. Shared study needs a connected learner profile before grading.':'これまでの記録は保持されています。共通の学習には学習者プロフィールの接続が必要です。'));
    root.append(element('p',String(error.message)));
    }
    if(error.message==='shared-profile-not-bound'){
      const link=element('a',english?'Open isolated study preview':'記録を分けて学習を試す'),url=new URL(location.href);
      url.searchParams.set('deck',deckId);url.searchParams.set('sharedStudy','preview');link.href=url.href;root.append(link);
    }
    if(onLeave){const back=element('button',english?'Back':'戻る');back.onclick=onLeave;root.append(back);}return;
  }
  if(request!==serial||!root.isConnected){voice?.abortAll?.();return;}
  root.replaceChildren();root.dataset.sharedStudy='ready';
  const disposers=new Set();
  let cleaned=false;
  let frame=null;
  const cleanup=()=>{
    if(cleaned)return;
    cleaned=true;
    for(const stop of [...disposers]){try{stop();}catch{/* ignore */}}
    disposers.clear();
    voice?.abortAll?.();
    try{frame?.contentWindow?.bunkiSharedStudy?.app?.dispose?.();}catch{/* frame already gone */}
  };
  root._bunkiSharedCleanup=cleanup;
  const back=element('button',english?'← Back to Bunki':'← Bunkiに戻る');
  back.type='button';back.className='shared-study-back';
  back.onclick=()=>{cleanup();onLeave?.();};
  root.append(back);
  let pinnedRequest;
  if(pinnedStudy!==undefined) {
    const current=()=>{
      try {
        return !cleaned&&request===serial&&root.isConnected&&root.parentNode===main&&
          paired===globalThis.bunkiSharedStudyHost&&!paired?.closed?.()&&
          pinnedStudy.deckId===deckId&&pinnedStudy.isCurrent(adapter)===true;
      } catch {return false;}
    };
    if(!current()){cleanup();return pinnedUnavailable(root,english,onLeave);}
    // Do not pass the departure callback or any Reader state into the player.
    const {taskKey,contentRevision,term,reading,entrySeq,module}=pinnedStudy;
    pinnedRequest=Object.freeze({taskKey,contentRevision,term,reading,entrySeq,module,deckId,
      isCurrent:()=>frame?.isConnected&&frame.parentNode===root&&frame.bunkiStudyPort?.adapter===adapter&&
        frame.bunkiStudyPort.pinnedStudy===pinnedRequest&&current()});
  }
  if(adapter.identity.environment==='test-bunki-shared-preview')root.append(element('p',english?'Trial copy. Your real study record stays as it is.':'試しの写し。実際の学習記録はそのままです。'));
  frame=element('iframe');frame.title=english?'Shared study':'共通の学習';frame.dataset.sharedStudyFrame='';
  frame.allow='autoplay';
  const url=new URL('./shared-frame.html',import.meta.url);url.searchParams.set('deck',deckId);url.searchParams.set('ui',english?'en':'ja');if(autoStart&&!pinnedRequest)url.searchParams.set('start',autoStart==='due'?'due':autoStart==='resume'?'resume':'1');
  // The child receives the already bound backend, never credentials or a new
  // independent learner identity. This port is same-origin and frame-specific.
  // The same-origin child has a distinct JS realm. Preserve the host resource
  // authority, but clone data descriptors in the realm that validates them.
  // Callbacks and AbortSignal retain their original identity across this port.
  const capability=adapter.platform.audio;
  const audio=capability?Object.freeze({protocol:capability.protocol,release:structuredClone(capability.release),
    async read(ref,{signal}={}) {
      if(signal?.aborted)throw new DOMException('Audio read aborted','AbortError');
      const bytes=await capability.resources.read(structuredClone(ref),{signal});
      if(signal?.aborted)throw new DOMException('Audio read aborted','AbortError');
      return bytes;
    },packState:packId=>capability.resources.packState(packId)}):null;
  const onCardStart=()=>{
    if(request!==serial||!root.isConnected||!frame.isConnected||frame.parentNode!==root)return;
    const chromeBottom=Math.max(0,document.querySelector('.chrome')?.getBoundingClientRect().bottom??0);
    frame.style.setProperty('--shared-study-chrome-height', `${chromeBottom}px`);
    const target=window.scrollY+frame.getBoundingClientRect().top-chromeBottom;
    window.scrollTo({top:Math.max(0,target),behavior:'instant'});
  };
  const readAppearance=()=>readHostAppearance({english});
  const subscribeAppearance=(listener)=>{
    const stop=subscribeHostAppearance(listener,{english});
    disposers.add(stop);
    return ()=>{disposers.delete(stop);stop();};
  };
  const deckWords=typeof words?.open==='function'?words:null;void deckWords?.ready?.()?.catch?.(()=>{});
  frame.bunkiStudyPort=Object.freeze({adapter,...(pinnedRequest?{pinnedStudy:pinnedRequest}:{}),binding:sharedPresentationBinding(adapter),onCardStart,readAppearance,subscribeAppearance,...(audio?{audio}:{}),...(voice?{voice}:{}),...(deckWords?{openWord:(word,stands,closeBox)=>deckWords.open(word,stands,closeBox)}:{})});
  frame.src=url.href;root.append(frame);
  // the pairing ending under an open screen closes the screen: nothing more is answered into a copy that cannot be sent
  const unhear=hearEnd(paired,adapter,notice=>{unhear?.();if(request!==serial||!root.isConnected)return;cleanup();renderClosed(root,notice,{english,onLeave});});
  if(unhear)disposers.add(unhear);
}

export async function summary(deckId) {
  try{return await(await sharedStudyRuntime()).summary(deckId);}catch{return {due:0,fresh:0,total:0,words:0,begun:0,authority:'shared-v4-unbound'};}
}
export async function missedTerms(deckId,since) {
  try{return await(await sharedStudyRuntime()).missedTerms(deckId,since);}catch{return [];}
}

/* ---- SRS Study Room: the whole Nihongo Study app in one room of Bunki ----
 * The room is the released Study screen (Today, Words, Record, Settings, its themes and language), all decks. It lives
 * beside the page, not in it, so a redraw of Bunki or a visit to another tab never reloads it: the room keeps its place
 * the way a window does.
 * Focus mode (owner, 2026-12-20): once you enter the room it is the whole screen, over Bunki's own bars, with one way
 * back to Bunki inside the room (room-skin.mjs asks for it through the port's leave()). */
const ROOM_ID='srs-study-room';
let room=null;
// M6 · the host's keep for the room's card requests ({keep({surface,lemma,reading,sentence})}, from corridor.js); kept
// for retries. sentence is the text the word stands in, from which a form on the card finds its dictionary form
let roomCards=null;
// M12 · Bunki's own page of a word touched in the room ({open(word,stands),ready()}, from corridor.js); kept for retries too
let roomWords=null,roomCovered=false,deckCovered=false;
const CARD_KEPT=new Set(['created','already-kept']);

/** M6 · Unknown in the room asks the platform's requestCard; Bunki keeps the word and answers in the engine's own
 * terms (factory-status.mjs): a kept word already has its card, a word Bunki cannot keep is recorded as not made here,
 * and a failed keep is thrown, so the engine offers the same request again. */
function roomCardRequest(cards) {
  return async request=>{
    const outcome=await cards.keep({surface:request?.surface||'',lemma:request?.lemma||'',reading:request?.reading||'',sentence:request?.context||''});
    if(CARD_KEPT.has(outcome?.status))return {captureEventId:request.captureEventId,status:'already-card'};
    if(outcome?.status==='held')return {captureEventId:request.captureEventId,status:'ignored'};
    throw Error('bunki-card-not-kept');
  };
}

/** M6 · the word popover's Make a card writes a card-request entry in the room's intent journal and asks nothing else.
 * An unpaired room has no server to take it, so it read Pending forever. The room is given the same journal with one
 * change: its appendAsync keeps a new card request by Bunki's keep before it answers, then accepts the entry the way a
 * server does (acceptIntentEntries), so the popover redraws reading Saved. An Undo of such a request takes back only the
 * card that request made, and is accepted too. Every other entry, and every other method, is the journal's own.
 * The entry holds the form that was tapped (読ん); the frame says with wordOf which word it is in its passage (読む), for
 * the keep alone, so what the journal writes stays as the engine made it. */
function roomCardJournal(journal,learner,cards) {
  if(!['appendAsync','readEntries','sync'].every(name=>typeof journal?.[name]==='function'))return journal;
  const undos=new Map(),undoing=new Map(),keeping=new Set();
  let accepting=Promise.resolve();
  // one acceptance at a time: each reads the serial numbers the one before it gave
  const accept=cmdId=>(accepting=accepting.then(()=>journal.sync({syncIntents:async({entries=[]}={})=>{
    const mine=entries.filter(entry=>entry?.cmdId===cmdId);
    if(!mine.length)return {acks:[],entries:[],hasMore:false};
    const durable=journal.readEntries().filter(entry=>entry?.durability==='durable');
    const {acks,headServerSeq}=acceptIntentEntries(durable,mine,{learner});
    return {acks,entries:[],hasMore:false,headServerSeq};
  }})).catch(()=>{}));
  const settle=async (entry,wordOf)=>{
    if(entry?.type==='card-request'){
      const word=typeof wordOf==='function'?await wordOf().catch(()=>null):null;
      // Reading Encounters can offer Undo while the passage is still loading.
      // Only an undo of this exact command cancels its keep, even after a new request.
      const cancelling=undoing.get(entry.cmdId);
      if(cancelling)await cancelling.catch(()=>{}); // a refused write leaves this request live
      if(journal.readEntries().some(row=>row?.type==='undo'&&row.data?.targetCmdId===entry.cmdId))return;
      keeping.add(entry.cmdId);
      try {
        const outcome=await cards.keep({surface:entry.data?.surface||'',lemma:word?.lemma||'',reading:word?.reading||entry.data?.reading||'',sentence:entry.data?.contextSentence||''});
        if(!CARD_KEPT.has(outcome?.status))return;
        // An existing card is not ours to remove. Acknowledge the request's
        // cancellation so a pending undo cannot override a later request.
        if(outcome.status==='already-kept')undos.set(entry.cmdId,{undo:async()=>true});
        else if(typeof outcome.undo==='function')undos.set(entry.cmdId,outcome);
        await accept(entry.cmdId);
      } finally {keeping.delete(entry.cmdId);}
    } else if(entry?.type==='undo'&&undos.has(entry.data?.targetCmdId)){
      const {undo}=undos.get(entry.data.targetCmdId);undos.delete(entry.data.targetCmdId);
      if(await undo())await accept(entry.cmdId);
    }
  };
  const append=async(type,data,wordOf)=>{
    const entry=await journal.appendAsync(type,data);
    // bounded: a keep that never answers leaves the entry as written (Pending) and the popover free
    let timer;
    await Promise.race([settle(entry,wordOf).catch(()=>{}),new Promise(done=>{timer=setTimeout(done,10000);})]).finally(()=>clearTimeout(timer));
    return entry;
  };
  return Object.freeze({...journal,async appendAsync(type,data,wordOf) {
    const target=type==='undo'&&data?.targetCmdId;
    if(!target)return append(type,data,wordOf);
    if(undoing.has(target))return undoing.get(target);
    // The bounded UI wait can end while Bunki is still writing. Until the
    // outcome is known, no inverse can establish that this card is ours.
    if(keeping.has(target))throw Error('bunki-card-undo-unavailable');
    const prior=journal.readEntries().find(row=>row?.cmdId===target);
    if(prior?.type!=='card-request')return append(type,data,wordOf);
    // A reopened room no longer holds the exact inverse of a successful
    // keep. Leave its receipt intact. A waiting request may still be cancelled.
    const inverse=undos.get(target);
    if(prior.durability==='durable'&&!inverse)throw Error('bunki-card-undo-owner-unavailable');
    if(inverse?.canUndo&&inverse.canUndo()!==true)throw Error('bunki-card-undo-unavailable');
    // Share the write as well as the inverse. A failed write can be retried.
    const task=append(type,data,wordOf).finally(()=>undoing.delete(target));
    undoing.set(target,task);
    return task;
  }});
}

function placeRoom(host) {
  host.style.top='0';
}

/** The room's one way out: the app's own Back, to the place the room was entered from (`leave`, handed over by
 * showRoom). A host that gives none is left by its Today door (Review in the layout under test), as a tap on it goes. */
let roomLeave=null;
/** Bunki's voice switch and language as the room was last opened with them: "Try opening again" opens it with the same. */
let roomVoice=null,roomLanguage=null;
function leaveRoom() {
  if(roomLeave){roomLeave();return;}
  const doors=['home-review','tab-today','tab-review'].map(id=>document.getElementById(id));
  doors.push(...document.querySelectorAll('.primary-tab'));
  const door=doors.find(button=>button&&button.id!=='tab-study-room'&&!button.disabled);
  if(door){door.click();return;}
  hideRoom();
}

/** The room tells its host the colour of its ground, so the edges past a phone's safe area match it. */
const ROOM_GROUND=/^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%/]+\))$/i;
function setRoomGround(color) {
  const host=document.getElementById(ROOM_ID);
  if(host&&typeof color==='string'&&ROOM_GROUND.test(color.trim()))host.style.background=color.trim();
}

function roomHost() {
  let host=document.getElementById(ROOM_ID);
  if(host)return host;
  // the room opens in Study's day or night print, by the device; the frame then tells its own ground (setRoomGround).
  // Until it does, the opening screen is dark wherever the app's own look is dark: nobody steps from a night into a pale wait.
  const night=globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches===true||
    NIGHT_LOOKS.has((document.documentElement.getAttribute('data-theme')||'').trim().toLowerCase());
  host=element('section');host.id=ROOM_ID;host.dataset.studyRoom='loading';
  // focus mode: the whole screen, above Bunki's bars and below its overlays; the room draws to the safe-area edges itself
  Object.assign(host.style,{position:'fixed',left:'0',right:'0',top:'0',bottom:'0',zIndex:'1000',
    margin:'0',padding:'env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)',
    boxSizing:'border-box',border:'0',background:night?'#0b0d12':'#f4f7fa',color:night?'#edf0f4':'#0f1e2c',colorScheme:night?'dark':'light',overflow:'hidden',overscrollBehavior:'contain'});
  document.body.append(host);
  return host;
}

/** Bunki's own way out while the room opens. The frame's bar takes over once it is really on the screen; until then, and
 * for good when the study materials never load, this one stands in the same corner. */
function roomExit(host,english) {
  host.querySelector('[data-room-exit]')?.remove();
  const back=element('button','‹ Bunki');back.type='button';back.dataset.roomExit='';
  back.setAttribute('aria-label',english?'Back to Bunki':'Bunkiに戻る');back.onclick=leaveRoom;
  Object.assign(back.style,{position:'absolute',zIndex:'2',left:'calc(env(safe-area-inset-left) + 6px)',top:'calc(env(safe-area-inset-top) + 6px)',
    minWidth:'44px',minHeight:'44px',margin:'0',padding:'0 12px',border:'0',borderRadius:'6px',background:host.style.background,color:'inherit',font:'500 17px/1 system-ui, sans-serif'});
  host.append(back);
  return back;
}

function roomMessage(host,english,line,code) {
  host.replaceChildren();
  const box=element('div');Object.assign(box.style,{padding:'24px',maxWidth:'40rem',margin:'0 auto',font:'16px/1.6 system-ui, sans-serif'});
  const message=element('p',english?line[1]:line[0]);message.setAttribute('role','alert');
  const again=element('button',english?'Try opening again':'もう一度開く');again.type='button';
  again.onclick=()=>{closeRoom();void showRoom({english});};
  const back=element('button',english?'Back to Bunki':'Bunkiに戻る');back.type='button';back.onclick=leaveRoom;
  for(const button of [again,back])Object.assign(button.style,{minHeight:'44px',margin:'0 12px 12px 0',padding:'10px 18px',font:'inherit'});
  box.append(message,again,back);
  if(code){const details=element('details'),label=element('summary',english?'Technical details':'詳細');details.append(label,element('p',String(code)));box.append(details);}
  host.append(box);
}

/** Put the room away and end its screen. Used when its record can no longer be written, and by retry. */
export function closeRoom() {
  const current=room;room=null;
  if(current){
    for(const stop of current.disposers){try{stop();}catch{/* already gone */}}
    current.voice?.abortAll?.();
    try{current.frame?.contentWindow?.bunkiSharedStudy?.app?.dispose?.();}catch{/* frame already gone */}
  }
  document.getElementById(ROOM_ID)?.remove();
  roomCovered=false;deckCovered=false;
  toolsCarried=false;markRoomOpen(false);
}

/** While the room is open, the preview's own notes and bug buttons stay but step back, so the room reads as one quiet
 * screen; a touch or focus brings either back to full strength. */
function markRoomOpen(open) {
  if(open&&!document.getElementById('srs-study-room-quiet')){
    const style=element('style');style.id='srs-study-room-quiet';
    style.textContent='html[data-study-room-open] :is(.pl-rail,.br-rail){opacity:.32;transition:opacity .2s}'+
      'html[data-study-room-open] :is(.pl-rail,.br-rail):is(:hover,:focus-within,:active){opacity:1}'+
      // once the room's own menu carries them (roomTools), the floating buttons leave the room's corners
      'html[data-study-room-open][data-study-room-tools] :is(.pl-rail,.br-rail){display:none!important}';
    document.head.append(style);
  }
  if(open){document.documentElement.dataset.studyRoomOpen='';if(toolsCarried)document.documentElement.dataset.studyRoomTools='';}
  else{delete document.documentElement.dataset.studyRoomOpen;delete document.documentElement.dataset.studyRoomTools;}
}
let toolsCarried=false;

/** The preview's own notes and bug buttons, offered as rows of the room's menu: a row taps the real button. */
const ROOM_TOOLS=Object.freeze([
  {id:'notes',selector:'#bunki-prototype-root #prototype-open',ja:'試作メモ',en:'Preview notes'},
  {id:'report',selector:'#bunki-reports-root #bunki-report-bug',ja:'不具合を知らせる',en:'Report a problem'},
]);
const roomTools=Object.freeze({
  list:()=>ROOM_TOOLS.filter(tool=>document.querySelector(tool.selector)).map(({id,ja,en})=>({id,ja,en})),
  open:id=>{const tool=ROOM_TOOLS.find(item=>item.id===id);document.querySelector(tool?.selector||'#none')?.click();},
  carry:on=>{toolsCarried=!!on;if(toolsCarried&&'studyRoomOpen' in document.documentElement.dataset)document.documentElement.dataset.studyRoomTools='';else delete document.documentElement.dataset.studyRoomTools;},
});

/** While a page covers the card, the card's own frame may still take the keyboard (the engine gives its card the focus after
 * every redraw): Escape and the page's keys would then do nothing. The frame hands it back to the page, to the very field or
 * button that had it. */
let pageKey=null;
function keepPageKey(event) {if(event.target?.closest?.('#sheet'))pageKey=event.target;}
function keysBackToPage() {
  // once the browser has finished handing the focus to the frame; during the event itself the page would not get it
  setTimeout(()=>{
    const sheet=(roomCovered||deckCovered)&&document.getElementById('sheet');
    if(sheet&&!sheet.contains(document.activeElement))(sheet.contains(pageKey)?pageKey:sheet.querySelector('#sheet-back')||sheet).focus({preventScroll:true});
  },0);
}
/** A key pressed while the page covers the card is the page's, wherever the keyboard happens to stand: Escape steps back out
 * of the page, and none reaches the card beneath, where Space or 1 to 4 would be an answer nobody saw. */
function pageTakesKey(event) {
  const sheet=(roomCovered||deckCovered)&&document.getElementById('sheet'),below=event.currentTarget!==document;
  if(!sheet||event.defaultPrevented||(!below&&event.target!==document.body))return;
  if(below){event.stopImmediatePropagation();keysBackToPage();}
  if(event.metaKey||event.ctrlKey||event.altKey)return;
  if(below)event.preventDefault();
  if(event.key==='Escape'&&!event.repeat)sheet.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
}
/** M12 · a word's page lies beneath the room's layer: the room steps out of sight while a page is open and stands again as
 * it was. Unseen, not put away: its card, its place and its voice go on. */
export function coverRoom(covered) {
  const host=document.getElementById(ROOM_ID),df=document.querySelector('#app [data-shared-study] iframe'),up=!!host&&!host.hidden;
  roomCovered=!!covered&&up;
  if(covered&&df)deckCovered=true;
  if(covered){
    document.addEventListener?.('focusout',keepPageKey,true);document.addEventListener?.('keydown',pageTakesKey);
    for(const frame of [up&&room?.frame,df]){
      frame?.contentWindow?.addEventListener?.('focus',keysBackToPage);frame?.contentWindow?.addEventListener?.('keydown',pageTakesKey,true);
    }
  }
  if(up){host.inert=roomCovered;host.style.visibility=roomCovered?'hidden':'visible';markRoomOpen(!roomCovered);}
  if(!covered){
    if(up){const doc=room?.frame?.contentDocument;(doc?.querySelector('section.study [data-card]')||doc?.querySelector('[data-card]')||room?.frame||host.querySelector('button'))?.focus?.({preventScroll:true});deckCovered=false;}
    else if(deckCovered){deckCovered=false;const card=df?.contentDocument?.querySelector('section.study [data-card]');if(card)card.focus({preventScroll:true});else df?.focus?.({preventScroll:true});}
  }
}

/** Leave the room standing but out of sight: its card, scroll and session stay as they are. */
export function hideRoom() {
  const host=document.getElementById(ROOM_ID);
  roomCovered=false;
  if(!host||host.hidden)return;
  markRoomOpen(false);
  host.hidden=true;host.style.display='none';
  // Quiet, not ended: what is travelling is cut and nothing sounds while it is out of sight, and the room speaks again
  // when shown. abortAll() would end the voice the standing room keeps (Study's preloader then spins on its replies).
  room?.voice?.setQuiet?.(true);
  room?.voice?.stopAll?.();
}

export async function showRoom({english=true,cards=roomCards,words=roomWordDoor,voiceOnReveal=roomVoice,language=roomLanguage,leave=roomLeave}={}) {
  roomCards=typeof cards?.keep==='function'?cards:null;
  roomWords=typeof words?.open==='function'?words:null;
  roomLeave=typeof leave==='function'?leave:null;
  roomVoice=voiceOnReveal;roomLanguage=language;
  const host=roomHost(),unread=!host.hidden&&host.dataset.unread!==undefined;
  host.hidden=false;host.style.display='block';host.inert=roomCovered;host.style.visibility=roomCovered?'hidden':'visible';markRoomOpen(!roomCovered);
  host.setAttribute('aria-label',english?'SRS Study Room':'SRS学習室');
  placeRoom(host);
  // a standing room shown again in another language: its way out is named in that language too
  if(room){host.querySelector('[data-room-exit]')?.setAttribute('aria-label',english?'Back to Bunki':'Bunkiに戻る');room.voice?.setQuiet?.(false);room.followVoice();if(!roomCovered)room.frame?.focus?.();return;}
  // it ended beneath a page: the line that says so stays until it is answered, however often Bunki draws the room again
  if(unread)return;
  // Bunki's one voice switch is the room's "say answers aloud when shown" (his must M16): the room reads and writes it
  // through its port, and a room left standing while the switch changed follows it when shown again.
  const followers=new Set();
  const followVoice=()=>{for(const follow of [...followers]){try{follow();}catch{/* the room keeps the value it has */}}};
  const disposers=new Set(),mine=room={state:'loading',frame:null,voice:null,disposers,followVoice};
  const onResize=()=>{if(!host.hidden)placeRoom(host);};
  window.addEventListener('resize',onResize);disposers.add(()=>window.removeEventListener('resize',onResize));
  const paired=globalThis.bunkiSharedStudyHost,stopped=paired?.closed?.();
  if(stopped){host.dataset.studyRoom='ended';roomMessage(host,english,stopped.line,stopped.code);return;}
  const opening=element('p',english?'Opening your study record…':'学習記録を開いています…');
  opening.setAttribute('role','status');
  // it can stand for several seconds on a first visit, so it stands where the eye is, not in the corner
  Object.assign(opening.style,{boxSizing:'border-box',display:'grid',placeItems:'center',height:'100%',margin:'0',padding:'72px 24px',font:'18px/1.6 system-ui, sans-serif',textAlign:'center'});
  host.replaceChildren(opening);
  roomExit(host,english);
  let adapter,voice=null;
  try {[adapter,voice]=await Promise.all([sharedStudyRuntime({local:true}),openBunkiStudyVoice().catch(()=>null)]);}
  catch(error){
    if(room!==mine)return;
    host.dataset.studyRoom='blocked';
    const line=Array.isArray(error?.bunkiLine)&&error.bunkiLine.length===2?error.bunkiLine:
      ['学習記録を開けませんでした。記録はそのままです。','Your study record could not be opened. Nothing in it was changed.'];
    roomMessage(host,english,line,error?.message);
    return;
  }
  if(room!==mine){voice?.abortAll?.();return;}
  mine.voice=voice;
  // put away while it was still opening: it stays quiet until shown
  if(host.hidden)voice?.setQuiet?.(true);
  const frame=element('iframe');mine.frame=frame;
  frame.title=english?'SRS Study Room':'SRS学習室';frame.dataset.sharedStudyFrame='';frame.dataset.studyRoomFrame='';
  frame.allow='autoplay';
  Object.assign(frame.style,{display:'block',width:'100%',height:'100%',border:'0',margin:'0',padding:'0'});
  const url=new URL('./shared-frame.html',import.meta.url);url.searchParams.set('room','1');url.searchParams.set('bunki',english?'en':'ja');
  const capability=adapter.platform.audio;
  const audio=capability?Object.freeze({protocol:capability.protocol,release:structuredClone(capability.release),
    async read(ref,{signal}={}) {
      if(signal?.aborted)throw new DOMException('Audio read aborted','AbortError');
      const bytes=await capability.resources.read(structuredClone(ref),{signal});
      if(signal?.aborted)throw new DOMException('Audio read aborted','AbortError');
      return bytes;
    },packState:packId=>capability.resources.packState(packId)}):null;
  const hostVoice=typeof voiceOnReveal?.read==='function'&&typeof voiceOnReveal?.write==='function'?Object.freeze({
    read:()=>voiceOnReveal.read()===true,
    write:on=>{voiceOnReveal.write(on===true);},
    subscribe:follow=>{followers.add(follow);return ()=>{followers.delete(follow);};},
  }):null;
  // Bunki's one language choice goes the same way: the room reads it, follows it when shown again, and writes back a
  // change the learner makes in the room's own Settings.
  const hostLanguage=typeof language?.read==='function'&&typeof language?.write==='function'?Object.freeze({
    read:()=>language.read()==='en'?'en':'ja',
    write:value=>{language.write(value==='en'?'en':'ja');},
    subscribe:follow=>{followers.add(follow);return ()=>{followers.delete(follow);};},
  }):null;
  // M6 · an unpaired room's card requests become Bunki cards; a paired room's go to its own server, as before
  const keeper=!paired&&roomCards?roomCards:null;
  frame.bunkiStudyPort=Object.freeze({adapter,room:true,leave:leaveRoom,setGround:setRoomGround,barReady:()=>{if(room!==mine)return;host.querySelector('[data-room-exit]')?.remove();void roomWords?.ready?.();},tools:roomTools,
    ...(roomWords?{openWord:(word,stands,closeBox)=>roomWords?.open(word,stands,closeBox)??false}:{}),
    ...(typeof paired?.synchronize==='function'?{syncNow:async()=>{await paired.synchronize();}}:{}),binding:sharedPresentationBinding(adapter),...(audio?{audio}:{}),...(voice?{voice}:{}),
    ...(!voice&&!audio?{silent:true}:{}),
    ...(keeper?{requestCard:roomCardRequest(keeper),intentJournal:roomCardJournal(adapter.intentJournal,adapter.identity.learner,keeper)}:{}),
    ...(hostVoice?{voiceOnReveal:hostVoice}:{}),...(hostLanguage?{language:hostLanguage}:{})});
  frame.src=url.href;
  host.replaceChildren(frame);roomExit(host,english);host.dataset.studyRoom='ready';mine.state='ready';
  const unhear=hearEnd(paired,adapter,notice=>{
    unhear?.();if(room!==mine)return;
    const away=!paired&&host.hidden,covered=roomCovered;closeRoom();
    if(away)return; // nobody is looking at it: the next visit simply opens the record in place
    const next=roomHost();next.dataset.studyRoom='ended';next.style.display='block';placeRoom(next);
    roomMessage(next,english,notice.line,notice.code);
    // a page of Bunki's is being read over the room: the line waits beneath it, as the room did, until the page is closed
    if(covered){next.dataset.unread='';coverRoom(true);}
  });
  if(unhear)disposers.add(unhear);
}
