/** Host adapters only. The generated canonical distribution owns all scheduling,
 * admission, event construction, history replay, budget and durable store logic. */
import {createLocalIntentJournal,createStudyEngine,studyDayAllowance} from './vendor/shared-study-engine/client/engine.mjs';
import {isSharedDeck,moduleForSharedDeck,readRestorableRevealedPending} from './shared-study-content.mjs';
import {vocabularyOccurrence,passageReadingEvidence} from './vendor/shared-study-engine/client/player/passage-reading-evidence.mjs';
import {sha256} from './vendor/shared-study-engine/client/schema/event.mjs';

export {isSharedStudyMode} from './shared-study-content.mjs';

function hasForeignLearnerEntry(list, learner) {
  if (!learner || !Array.isArray(list)) return false;
  return list.some(e => { const l = typeof e?.learner === 'string' ? e.learner.trim() : ''; return Boolean(l && l !== learner); });
}

function classifyStoredEnvelope(raw, learner) {
  if (raw == null || (typeof raw === 'string' && !raw.trim())) return 'ok';
  if (typeof raw !== 'string') return 'corrupt';
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return 'corrupt'; }
  if (Array.isArray(parsed)) return hasForeignLearnerEntry(parsed, learner) ? 'foreign' : 'ok';
  if (!parsed || typeof parsed !== 'object') return 'corrupt';
  const top = typeof parsed.learner === 'string' ? parsed.learner.trim() : '';
  if (top && learner && top !== learner) return 'foreign';
  return hasForeignLearnerEntry(parsed.entries, learner) ? 'foreign' : 'ok';
}

const isStoredEnvelopeMatchingLearner = (raw, learner) => classifyStoredEnvelope(raw, learner) === 'ok';

function createLearnerScopedStorageProxy(rawStorage, storageKey, learner) {
  if (!rawStorage || typeof rawStorage.getItem !== 'function' || typeof rawStorage.setItem !== 'function') return rawStorage ?? null;
  const assertWritable = k => {
    if (k !== storageKey) return;
    const status = classifyStoredEnvelope(rawStorage.getItem(k), learner);
    if (status === 'foreign') throw new Error('intent-journal-learner-mismatch');
    if (status === 'corrupt') throw new Error('intent-journal-storage-corrupt');
  };
  const proxy = {
    getItem(k) { const raw = rawStorage.getItem(k); if (k === storageKey && classifyStoredEnvelope(raw, learner) === 'foreign') throw new Error('intent-journal-learner-mismatch'); return raw; },
    setItem(k, val) { assertWritable(k); if (k === storageKey && !isStoredEnvelopeMatchingLearner(val, learner)) throw new Error('intent-journal-learner-mismatch'); return rawStorage.setItem(k, val); },
  };
  if (typeof rawStorage.removeItem === 'function') proxy.removeItem = k => { assertWritable(k); return rawStorage.removeItem(k); };
  if (typeof rawStorage.flush === 'function') proxy.flush = (...args) => rawStorage.flush(...args);
  if (typeof rawStorage.clear === 'function') proxy.clear = () => rawStorage.clear();
  if (typeof rawStorage.key === 'function') proxy.key = i => rawStorage.key(i);
  return Object.freeze(proxy);
}

function createScopedStorageEventTarget({ storage, storageKey, learner }) {
  const realTarget = typeof globalThis.addEventListener === 'function' ? globalThis : null;
  const isRealLS = (() => { try { return Boolean(storage && storage === globalThis.localStorage); } catch { return false; } })();
  if (!isRealLS || !realTarget) return null;
  const wrapped = new Map();
  return {
    addEventListener(type, fn) {
      if (type !== 'storage' || typeof fn !== 'function') return;
      const guard = ev => {
        if (!ev || ev.key !== storageKey || ev.storageArea !== storage) return;
        if (typeof ev.newValue === 'string' && !isStoredEnvelopeMatchingLearner(ev.newValue, learner)) return;
        let diskRaw;
        try { diskRaw = storage.getItem(storageKey); } catch { return; }
        if (typeof diskRaw === 'string' && !isStoredEnvelopeMatchingLearner(diskRaw, learner)) return;
        const locks = globalThis.navigator?.locks;
        if (locks && typeof locks.request === 'function') {
          void locks.request(`nsrs-intent-journal:${storageKey}`, () => {
            let lockedRaw;
            try { lockedRaw = storage.getItem(storageKey); } catch { return; }
            if (typeof lockedRaw === 'string' && !isStoredEnvelopeMatchingLearner(lockedRaw, learner)) return;
            if (typeof ev.newValue === 'string' && !isStoredEnvelopeMatchingLearner(ev.newValue, learner)) return;
            fn(ev);
          }).catch(() => {});
          return;
        }
        fn(ev);
      };
      wrapped.set(fn, guard);
      realTarget.addEventListener('storage', guard);
    },
    removeEventListener(type, fn) {
      const guard = wrapped.get(fn);
      if (guard) { wrapped.delete(fn); realTarget.removeEventListener('storage', guard); }
    },
  };
}

/** Single factory for unpaired standalone Corridor intent journals, sharing the same
 *  learner-scoped storage proxy and storage-event guard as the shared study adapter. */
export function createStandaloneIntentJournal({ storage = null, storageKey, learner, installId, getFsrsProjection = () => null, now = Date.now } = {}) {
  return createLocalIntentJournal({
    storage: createLearnerScopedStorageProxy(storage, storageKey, learner),
    storageKey,
    eventTarget: createScopedStorageEventTarget({ storage, storageKey, learner }),
    learner, installId, getFsrsProjection, now,
  });
}

export async function createBunkiStudyAdapter({content, storage, identity, transport=null, canRequestNewCards=false, isOnline=()=>globalThis.navigator?.onLine!==false, presentation, audio=null, isPaired=false, startedOffline=null, activitySince=null, getSyncState=null, getSyncError=null, subscribeSyncState=null, labelForInstallation=null, intentJournal=null, intentStorage=undefined, getIntentProjection=null, syncIntents=null, now=Date.now, uuid, initialize=null, readPreviousRegistry=null}) {
  if (!storage || !identity || !['open','fresh'].includes(identity.mode)) throw Error('shared-host-binding-required');
  const {learner,environment,installation,epoch=0,timezone='Asia/Tokyo',mode} = identity;
  if (![learner,environment,installation].every(v=>typeof v==='string'&&v)) throw Error('shared-host-identity-required');
  if (initialize && (!learner.startsWith('test-') || !environment.startsWith('test-'))) throw Error('shared-fixture-scope-required');
  if (readPreviousRegistry !== null && typeof readPreviousRegistry !== 'function') throw Error('shared-content-history-adapter');
  if (!['boolean','function'].includes(typeof canRequestNewCards) || typeof isOnline !== 'function') throw Error('shared-permit-capability-adapter');
  if (transport !== null && typeof transport.reserveNewPermits !== 'function') throw Error('shared-permit-transport-adapter');
  if (audio !== null && audio !== undefined && (typeof audio !== 'object' || Array.isArray(audio) ||
      Object.keys(audio).sort().join('|')!=='protocol|release|resources' ||
      audio.protocol !== 'nsrs-audio-resources/v1' || !audio.release || !audio.resources ||
      Object.keys(audio.resources).sort().join('|')!=='packState|read' ||
      typeof audio.resources.read !== 'function' || typeof audio.resources.packState !== 'function'))
    throw Error('shared-audio-capability-adapter');
  if (presentation!==undefined&&!['phone','desktop'].includes(presentation) ||
      !['boolean','function'].includes(typeof isPaired) || startedOffline!==null&&typeof startedOffline!=='boolean' ||
      activitySince!==null&&(!Number.isSafeInteger(activitySince)||activitySince<0) ||
      (intentJournal!==null&&(typeof intentJournal!=='object'||typeof intentJournal.readProjection!=='function')) ||
      [getSyncState,getSyncError,subscribeSyncState,labelForInstallation,getIntentProjection,syncIntents].some(value=>value!==null&&typeof value!=='function')) throw Error('shared-presentation-adapter');
  const online=()=>isOnline()===true;
  const offlineAtOpen=startedOffline??!online();
  const canRequest=()=>!!transport&&(typeof canRequestNewCards==='function'?canRequestNewCards()===true:canRequestNewCards===true);
  const reserve=async options=>{
    if(!online())throw Error('shared-permit-offline');
    if(!canRequest())throw Error('shared-permit-authority-unavailable');
    return transport.reserveNewPermits(options);
  };
  const engine = createStudyEngine({content,learner,epoch,timezone});
  const store = mode === 'fresh'
    ? await engine.createFreshStore({adapter:storage,environment,newInstallationId:()=>installation,now})
    : await engine.openStore({adapter:storage,scope:{learner,environment,installation},now});
  await engine.refreshCorpus(store,{readPreviousRegistry,allowQAExpansion:false});
  if (initialize) await initialize({store,engine});
  let backendRef=null;
  const resolvedIntentStorage=(()=>{if(intentStorage!==undefined)return intentStorage;try{return globalThis.localStorage??null;}catch{return null;}})();
  const resolvedSyncIntents=syncIntents??(typeof transport?.syncIntents==='function'?transport.syncIntents:null);
  const defaultIntentKey=`bunki-shared-study:intent-journal:v1:${environment}:${learner}`;
  const activeIntentJournal=intentJournal??createLocalIntentJournal({
    storage:createLearnerScopedStorageProxy(resolvedIntentStorage,defaultIntentKey,learner),
    storageKey:defaultIntentKey,
    eventTarget:createScopedStorageEventTarget({storage:resolvedIntentStorage,storageKey:defaultIntentKey,learner}),
    learner, installId:installation, syncIntents:resolvedSyncIntents,
    getFsrsProjection:()=>backendRef?.readProjection?.()??null, now,
  });
  const backend = await engine.connect({store,transport:transport?{reserveNewPermits:reserve}:null,now,uuid,
    getIntentProjection:()=>getIntentProjection?getIntentProjection():activeIntentJournal.readProjection()});
  backendRef=backend;
  const activityStart=activitySince??backend.readProjection().appliedSeq;
  if(activityStart>backend.readProjection().appliedSeq){backend.dispose();throw Error('shared-activity-prefix');}
  const platform=Object.freeze({storageKind:'bunki-shared',isOnline:online,startedOffline:offlineAtOpen,activitySince:activityStart,
    intentJournal:activeIntentJournal, ...(resolvedSyncIntents?{syncIntents:()=>activeIntentJournal.sync()}:{}),
    ...(audio!==null&&audio!==undefined?{audio}:{}), ...(presentation===undefined?{}:{presentation}),
    isPaired:()=>typeof isPaired==='function'?isPaired()===true:isPaired===true, canRequestNewCards:canRequest,
    ...(getSyncState?{getSyncState}:{}), ...(getSyncError?{getSyncError}:{}),
    ...(subscribeSyncState?{subscribeSyncState}:{}), ...(labelForInstallation?{labelForInstallation}:{}),
    ...(transport?{requestNewCards:()=>reserve({store})}:{})});
  const entries = new Map(content.catalog.map(entry=>[entry.taskKey,entry]));
  const liveCatalog = () => backend.catalogEntries();
  const liveEntry = key => entries.get(key) ?? liveCatalog().find(entry => entry.taskKey === key);
  const inDeck = (entry,deckId) => deckId === 'shared-grammar' ? entry.module === 'grammar'
    : entry.player?.deckId ? entry.player.deckId === deckId
    : Boolean(entry.manual && entry.module === 'kotoba' && deckId === 'kotoba-master');
  const readPending = (projection, at) => readRestorableRevealedPending({
    storage: resolvedIntentStorage,
    key: `bunki-shared-study:appearance:nihongo.pregrade-attempt.v1:${learner}:${installation}`,
    backend, projection, learner, installation, at,
    dayAllowance: (ms) => studyDayAllowance(projection, ms),
  });
  function supported(deckId) { if (!isSharedDeck(deckId) && deckId !== 'shared-grammar') throw Error('unmapped-shared-contract'); }
  return Object.freeze({engine,store,backend,intentJournal:activeIntentJournal,catalog:content.catalog,identity:Object.freeze({...identity}),platform,now,
    dayAllowance: (ms = now()) => studyDayAllowance(backend.readProjection(), ms),
    entry:key=>liveEntry(key),
    // Same passage address as the player. No attempt, dictionary or scheduler work.
    reviewOccurrence(entry) {
      if (!entry?.player || entry.manual || liveEntry(entry.taskKey) !== entry ||
          entry.contractId !== 'vocabulary.read.v1' || entry.contentReady !== true) return null;
      const {ja,term,reading,rubySegments}=entry;
      if (typeof ja!=='string' || sha256(ja)!==entry.contentRevision) return null;
      const occurrence=vocabularyOccurrence(entry);
      const span=occurrence.span;
      if (!span || occurrence.repeated || (entry.form||term)!==term || !reading) return span;
      // The player can locate a sole literal without ascribing a reading
      // to it. Me prints the heading beside that line, so withhold an
      // example when complete evidence at this exact address contradicts it.
      const fold=value=>value.normalize('NFKC').replace(/[ァ-ヶヽヾ]/gu,ch=>String.fromCharCode(ch.charCodeAt(0)-96)).normalize('NFC');
      // A leading or trailing wave marks an affix in our vocabulary books.
      // It is part of the printed headword label, never part of the voice.
      const expected=fold(reading.replace(/^[〜～]|[〜～]$/gu,''));
      const reviewed=passageReadingEvidence(entry,{location:'passage',span,surface:term,source:{context:ja}});
      if (reviewed.length) return reviewed.some(row=>row.relation==='exact' && fold(row.reading)!==expected) ? null : span;
      if (!Array.isArray(rubySegments) || !rubySegments.length) return span;
      let at=0, voice='', before='', after='';
      for (const part of rubySegments) {
        if (!Array.isArray(part) || typeof part[0]!=='string' || !part[0] || !ja.startsWith(part[0],at)) return null;
        const [surface,kana]=part, end=at+surface.length;
        if (!kana && !part[2] && /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(surface)) {
          if (end===span.start) before=fold(surface);
          if (at===span.end) after=fold(surface);
        }
        if (end>span.start && at<span.end) {
          if (kana && (typeof kana!=='string' || at<span.start || end>span.end)) return null;
          voice+=kana||ja.slice(Math.max(at,span.start),Math.min(end,span.end));
        }
        at=end;
      }
      if (at!==ja.length) return null;
      const sound=fold(voice);
      if (!/^[\p{Script=Hiragana}\p{M}ー]+$/u.test(sound) || sound===expected) return span;
      // A listed affix can include an adjacent, unmarked kana row (我が).
      // Require the entire row. Never move the card's own marked span.
      if (/[〜～]$/u.test(reading) && sound+after===expected) return span;
      if (/^[〜～]/u.test(reading) && before+sound===expected) return span;
      return null;
    },
    entries(deckId) { supported(deckId); return liveCatalog().filter(entry=>inDeck(entry,deckId)); },
    sitting(deckId,options={}) { supported(deckId); return backend.sitting({module:moduleForSharedDeck(deckId),...options}); },
    begin(taskKey,options) { if (!liveEntry(taskKey)) throw Error('unmapped-shared-task'); return backend.snapshotAttempt(taskKey,options); },
    preview:(attempt,thinkMs)=>backend.preview(attempt,thinkMs),
    submit:intent=>backend.submitCommand(intent),
    resume:intent=>backend.resumeCommand(intent),
    async summary(deckId) {
      supported(deckId); await backend.refresh();
      const projection=backend.readProjection(),all=liveCatalog().filter(e=>inDeck(e,deckId));
      const queue=backend.queue({module:moduleForSharedDeck(deckId)}).filter(e=>inDeck(e,deckId));
      const unseen=queue.filter(e=>!projection.introductions[e.taskKey]).length,due=queue.length-unseen;
      const at=now(),day=studyDayAllowance(projection,at),permits=Object.values(projection.permits);
      const held=permits.filter(p=>p.install===installation&&!p.usedBy&&p.startsAt<=at&&p.endsAt>at).length;
      const spent=permits.filter(p=>p.usedBy&&p.startsAt<day.endsAt&&p.endsAt>day.startsAt).length;
      const fresh=Math.min(unseen,held,Math.max(0,day.limit-spent));
      let lastReviewedAt = 0;
      for (const rv of projection.reviews) { const e = liveEntry(rv.taskKey); if (e && !rv.undoneAt && inDeck(e, deckId)) lastReviewedAt = Math.max(lastReviewedAt, rv.at); }
      const everyDue = backend.queue().filter(e => projection.introductions[e.taskKey]).length;
      const pending = readPending(projection, at), pe = pending ? liveEntry(pending.taskKey) : null;
      const pendingAttemptAt = pe && inDeck(pe, deckId) ? pending.savedAt : 0;
      return {lastReviewedAt,pendingAttemptAt,due,everyDue,fresh,total:due+fresh,words:new Set(all.map(e=>e.noteGuid)).size,
        begun:new Set(all.filter(e=>projection.introductions[e.taskKey]).map(e=>e.noteGuid)).size,authority:'shared-v4'};
    },
    /** A deck's begun cards and its answers, in the shape the deck's own older record had; null before the first. */
    record(deckId) {
      supported(deckId); const p=backend.readProjection(),cards={},suspended={},id=new Map();
      for (const e of liveCatalog()) { const t=p.tasks[e.taskKey]; if (!t?.card || !e.player || !inDeck(e,deckId)) continue;
        id.set(e.taskKey,e.player.cardId); cards[e.player.cardId]=t.card; if (t.suspended||t.known) suspended[e.player.cardId]=true; }
      return id.size ? {cards,suspended,log:p.reviews.filter(r=>!r.undoneAt&&id.has(r.taskKey)).map(r=>[id.get(r.taskKey),r.effectiveRating,new Date(r.at).toISOString()])} : null;
    },
    async missedTerms(deckId,since=0) {
      supported(deckId); await backend.refresh(); const latest=new Map();
      for (const review of backend.readProjection().reviews) {
        const entry=liveEntry(review.taskKey);
        if (!entry || !inDeck(entry,deckId) || review.undoneAt || review.effectiveRating!==1 || review.at<since) continue;
        if (!latest.has(entry.term) || latest.get(entry.term).at<review.at) latest.set(entry.term,{term:entry.term,reading:entry.reading||'',at:review.at,deck:deckId});
      }
      return [...latest.values()].sort((a,b)=>b.at-a.at);
    },
  });
}

/** A displayed attempt retains its exact command across every explicit retry.
 * Canonical recovery owns saved proof and fresh resolution; this host neither
 * caches a stale outcome nor reconstructs whether a saved review applied. */
export function createBunkiAttempt(adapter,taskKey,options) {
  const attempt=adapter.begin(taskKey,options); let preview=null, pending=null, submitted=false, choice=null;
  return Object.freeze({attempt,
    reveal(thinkMs) { return preview ||= adapter.preview(attempt,thinkMs); },
    grade(rating) {
      if (!preview || !preview.intents[rating]) return Promise.reject(Error('answer-not-revealed'));
      if (choice!==null && choice!==rating) return Promise.reject(Error('retry-original-rating'));
      choice=rating; if (pending) return pending;
      const execute=submitted?adapter.resume:adapter.submit; submitted=true;
      pending=Promise.resolve().then(()=>execute(preview.intents[rating])).finally(()=>{pending=null;}); return pending;
    },
  });
}
