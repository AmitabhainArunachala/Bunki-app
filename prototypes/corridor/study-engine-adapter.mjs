/** Host adapters only. The generated canonical distribution owns all scheduling,
 * admission, event construction, history replay, budget and durable store logic. */
import {createLocalIntentJournal,createStudyEngine,studyDayAllowance} from './vendor/shared-study-engine/client/engine.mjs';
import {isSharedDeck,moduleForSharedDeck} from './shared-study-content.mjs';

export {isSharedStudyMode} from './shared-study-content.mjs';

function isStoredEnvelopeMatchingLearner(raw, learner) {
  if (typeof raw !== 'string' || !raw.trim()) return true;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return false;
  }
  if (Array.isArray(parsed)) return true;
  if (!parsed || typeof parsed !== 'object') return false;
  const pLearner = typeof parsed.learner === 'string' ? parsed.learner.trim() : '';
  if (pLearner && learner && pLearner !== learner) return false;
  return true;
}

function assertStoredEnvelopeLearner(raw, learner) {
  if (typeof raw !== 'string' || !raw.trim()) return;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return;
  }
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const pLearner = typeof parsed.learner === 'string' ? parsed.learner.trim() : '';
    if (pLearner && learner && pLearner !== learner) {
      throw new Error('intent-journal-learner-mismatch');
    }
  }
}

function createLearnerScopedStorageProxy(rawStorage, storageKey, learner) {
  if (!rawStorage || typeof rawStorage.getItem !== 'function' || typeof rawStorage.setItem !== 'function') {
    return rawStorage ?? null;
  }
  const proxy = {
    getItem(k) {
      const raw = rawStorage.getItem(k);
      if (k === storageKey) assertStoredEnvelopeLearner(raw, learner);
      return raw;
    },
    setItem(k, val) {
      if (k === storageKey) {
        const cur = rawStorage.getItem(k);
        assertStoredEnvelopeLearner(cur, learner);
      }
      return rawStorage.setItem(k, val);
    },
  };
  if (typeof rawStorage.removeItem === 'function') {
    proxy.removeItem = (k) => {
      if (k === storageKey) {
        const cur = rawStorage.getItem(k);
        assertStoredEnvelopeLearner(cur, learner);
      }
      return rawStorage.removeItem(k);
    };
  }
  if (typeof rawStorage.flush === 'function') {
    proxy.flush = (...args) => rawStorage.flush(...args);
  }
  if (typeof rawStorage.clear === 'function') {
    proxy.clear = () => rawStorage.clear();
  }
  if (typeof rawStorage.key === 'function') {
    proxy.key = (i) => rawStorage.key(i);
  }
  return Object.freeze(proxy);
}

function createScopedStorageEventTarget({ storage, storageKey, learner, onListener = null }) {
  if (!storage) return null;
  const realTarget = typeof globalThis.addEventListener === 'function' ? globalThis : null;
  const isRealLS = (() => {
    try {
      return storage === globalThis.localStorage;
    } catch {
      return false;
    }
  })();
  const wrapped = new Map();
  return {
    addEventListener(type, fn) {
      if (type !== 'storage' || typeof fn !== 'function') return;
      onListener?.(fn);
      // Custom non-localStorage stores MUST NEVER listen to window's global localStorage `storage` events!
      if (!isRealLS || !realTarget) return;
      const guard = (ev) => {
        if (!ev || ev.key !== storageKey || ev.storageArea !== storage) return;
        if (typeof ev.newValue === 'string' && !isStoredEnvelopeMatchingLearner(ev.newValue, learner)) return;
        let diskRaw;
        try {
          diskRaw = storage.getItem(storageKey);
        } catch {
          return;
        }
        if (typeof diskRaw === 'string' && !isStoredEnvelopeMatchingLearner(diskRaw, learner)) return;
        const locks = globalThis.navigator?.locks;
        if (locks && typeof locks.request === 'function') {
          void locks
            .request(`nsrs-intent-journal:${storageKey}`, () => {
              let lockedRaw;
              try {
                lockedRaw = storage.getItem(storageKey);
              } catch {
                return;
              }
              if (typeof lockedRaw === 'string' && !isStoredEnvelopeMatchingLearner(lockedRaw, learner)) return;
              if (typeof ev.newValue === 'string' && !isStoredEnvelopeMatchingLearner(ev.newValue, learner)) return;
              fn(ev);
            })
            .catch(() => {});
          return;
        }
        fn(ev);
      };
      wrapped.set(fn, guard);
      realTarget.addEventListener('storage', guard);
    },
    removeEventListener(type, fn) {
      const guard = wrapped.get(fn);
      if (guard && realTarget) {
        wrapped.delete(fn);
        realTarget.removeEventListener(type, guard);
      }
    },
  };
}

function tagCanonicalJournalMethods(journal) {
  if (!journal || typeof journal !== 'object') return;
  const set = (globalThis.__BUNKI_CANONICAL_JOURNAL_METHODS__ ||= new WeakSet());
  for (const name of ['appendAsync', 'updateDraftAsync', 'dismissHistoricalPreviewAsync', 'appendBatchAsync']) {
    if (typeof journal[name] === 'function') set.add(journal[name]);
  }
}

function trackJournalHandle(journal, meta) {
  if (!journal || typeof journal !== 'object') return;
  const handles = (globalThis.__BUNKI_JOURNAL_HANDLES__ ||= new Set());
  for (const rec of handles) {
    const cur = rec.ref?.deref?.();
    if (!cur) {
      handles.delete(rec);
    } else if (cur === journal) {
      return;
    }
  }
  if (typeof globalThis.WeakRef === 'function') {
    handles.add(
      Object.freeze({
        ref: new globalThis.WeakRef(journal),
        storage: meta.storage,
        learner: meta.learner,
        storageKey: meta.storageKey,
      }),
    );
  }
}

export async function createBunkiStudyAdapter({content, storage, identity, transport=null, canRequestNewCards=false, isOnline=()=>globalThis.navigator?.onLine!==false, presentation, audio=null, isPaired=false, startedOffline=null, activitySince=null, getSyncState=null, getSyncError=null, subscribeSyncState=null, labelForInstallation=null, intentJournal=null, intentStorage=undefined, getIntentProjection=null, syncIntents=null, now=Date.now, uuid, initialize=null, readPreviousRegistry=null}) {
  if (!storage || !identity || !['open','fresh'].includes(identity.mode)) throw Error('shared-host-binding-required');
  const {learner,environment,installation,epoch=0,timezone='Asia/Tokyo',mode} = identity;
  if (![learner,environment,installation].every(v=>typeof v==='string'&&v)) throw Error('shared-host-identity-required');
  if (initialize && (!learner.startsWith('test-') || !environment.startsWith('test-'))) throw Error('shared-fixture-scope-required');
  if (readPreviousRegistry !== null && typeof readPreviousRegistry !== 'function') throw Error('shared-content-history-adapter');
  if (!['boolean','function'].includes(typeof canRequestNewCards) || typeof isOnline !== 'function') throw Error('shared-permit-capability-adapter');
  if (transport !== null && typeof transport.reserveNewPermits !== 'function') throw Error('shared-permit-transport-adapter');
  // The canonical audio-resources contract is forwarded byte-capably. Deep
  // release/root authentication belongs to the UI that exports the root; this
  // host rejects only a capability that claims the wrong protocol or cannot
  // expose the two required resource operations.
  if (audio !== null && audio !== undefined && (typeof audio !== 'object' || Array.isArray(audio) ||
      Object.keys(audio).sort().join('|')!=='protocol|release|resources' ||
      audio.protocol !== 'nsrs-audio-resources/v1' || !audio.release || !audio.resources ||
      Object.keys(audio.resources).sort().join('|')!=='packState|read' ||
      typeof audio.resources.read !== 'function' || typeof audio.resources.packState !== 'function'))
    throw Error('shared-audio-capability-adapter');
  if (presentation!==undefined&&!['phone','desktop'].includes(presentation) ||
      !['boolean','function'].includes(typeof isPaired) || startedOffline!==null&&typeof startedOffline!=='boolean' ||
      activitySince!==null&&(!Number.isSafeInteger(activitySince)||activitySince<0) ||
      [getSyncState,getSyncError,subscribeSyncState,labelForInstallation,getIntentProjection,syncIntents].some(value=>value!==null&&typeof value!=='function')) throw Error('shared-presentation-adapter');
  const online=()=>isOnline()===true;
  const offlineAtOpen=startedOffline??!online();
  const canRequest=()=>!!transport&&(typeof canRequestNewCards==='function'?canRequestNewCards()===true:canRequestNewCards===true);
  // One explicit host reserve action serves both the canonical settings path
  // and Today. A backend method's existence never grants authority by itself.
  const reserve=async options=>{
    if(!online())throw Error('shared-permit-offline');
    if(!canRequest())throw Error('shared-permit-authority-unavailable');
    return transport.reserveNewPermits(options);
  };
  const engine = createStudyEngine({content,learner,epoch,timezone});
  const store = mode === 'fresh'
    ? await engine.createFreshStore({adapter:storage,environment,newInstallationId:()=>installation,now})
    : await engine.openStore({adapter:storage,scope:{learner,environment,installation},now});
  // The canonical additive gate requires exact prior source rows; a projection
  // cannot reconstruct them. Without a host snapshot adapter, growth is fenced.
  await engine.refreshCorpus(store,{readPreviousRegistry,allowQAExpansion:false});
  // Only an explicit shell/fixture authority can reconcile grants. No defaults,
  // local permit issuer, legacy-ledger reader, or migration are hidden here.
  if (initialize) await initialize({store,engine});
  let backendRef=null;
  const resolvedIntentStorage=(()=>{if(intentStorage!==undefined)return intentStorage;try{return globalThis.localStorage??null;}catch{return null;}})();
  const resolvedSyncIntents=syncIntents??(typeof transport?.syncIntents==='function'?transport.syncIntents:null);
  const defaultIntentKey=`bunki-shared-study:intent-journal:v1:${environment}:${learner}`;
  let capturedStorageListener = null;
  const scopedStorageProxy = !intentJournal
    ? createLearnerScopedStorageProxy(resolvedIntentStorage, defaultIntentKey, learner)
    : null;
  const activeIntentJournal=intentJournal??createLocalIntentJournal({
    storage:scopedStorageProxy,
    storageKey:defaultIntentKey,
    eventTarget:createScopedStorageEventTarget({
      storage:resolvedIntentStorage,
      storageKey:defaultIntentKey,
      learner,
      onListener: (fn) => { capturedStorageListener = fn; },
    }),
    learner,
    installId:installation,
    syncIntents:resolvedSyncIntents,
    getFsrsProjection:()=>backendRef?.readProjection?.()??null,
    now,
  });
  const journalBackingMeta = (globalThis.__BUNKI_JOURNAL_BACKING_META__ ||= new WeakMap());
  const scopedStorageListeners = (globalThis.__BUNKI_SCOPED_STORAGE_LISTENERS__ ||= new WeakMap());
  if (!intentJournal) {
    const meta = Object.freeze({
      storage: resolvedIntentStorage,
      learner,
      storageKey: activeIntentJournal.storageKey,
      delegateWrites: false,
      baseJournal: null,
    });
    journalBackingMeta.set(activeIntentJournal, meta);
    if (capturedStorageListener) scopedStorageListeners.set(activeIntentJournal, capturedStorageListener);
    tagCanonicalJournalMethods(activeIntentJournal);
    trackJournalHandle(activeIntentJournal, meta);
  } else if (journalBackingMeta.has(activeIntentJournal)) {
    const existingMeta = journalBackingMeta.get(activeIntentJournal);
    if (existingMeta.learner && existingMeta.learner !== learner) {
      throw Error('intent-journal-learner-mismatch');
    }
    if (existingMeta.storageKey && activeIntentJournal.storageKey && existingMeta.storageKey !== activeIntentJournal.storageKey) {
      throw Error('intent-journal-backing-conflict');
    }
    if (intentStorage !== undefined && existingMeta.storage !== intentStorage) {
      throw Error('intent-journal-backing-conflict');
    }
    trackJournalHandle(activeIntentJournal, existingMeta);
  } else if (intentStorage !== undefined) {
    const meta = Object.freeze({
      storage: intentStorage,
      learner,
      storageKey: activeIntentJournal.storageKey,
      delegateWrites: false,
      baseJournal: null,
    });
    journalBackingMeta.set(activeIntentJournal, meta);
    trackJournalHandle(activeIntentJournal, meta);
  }
  const rawBackend = await engine.connect({store,transport:transport?{reserveNewPermits:reserve}:null,now,uuid,
    getIntentProjection:()=>getIntentProjection?getIntentProjection():activeIntentJournal.readProjection()});
  const backend = Object.freeze({
    ...rawBackend,
    dispose(...args) {
      const disposedSet = (globalThis.__BUNKI_DISPOSED_ADAPTERS__ ||= new WeakSet());
      disposedSet.add(rawBackend);
      disposedSet.add(backend);
      return rawBackend.dispose(...args);
    },
  });
  backendRef=backend;
  const activityStart=activitySince??backend.readProjection().appliedSeq;
  if(activityStart>backend.readProjection().appliedSeq){backend.dispose();throw Error('shared-activity-prefix');}
  const platform=Object.freeze({storageKind:'bunki-shared',isOnline:online,startedOffline:offlineAtOpen,activitySince:activityStart,
    intentJournal:activeIntentJournal,
    ...(resolvedSyncIntents?{syncIntents:()=>activeIntentJournal.sync()}:{}),
    ...(audio!==null&&audio!==undefined?{audio}:{}),
    ...(presentation===undefined?{}:{presentation}),
    isPaired:()=>typeof isPaired==='function'?isPaired()===true:isPaired===true,canRequestNewCards:canRequest,
    ...(getSyncState?{getSyncState}:{}),...(getSyncError?{getSyncError}:{}),
    ...(subscribeSyncState?{subscribeSyncState}:{}),...(labelForInstallation?{labelForInstallation}:{}),
    ...(transport?{requestNewCards:()=>reserve({store})}:{})});
  const entries = new Map(content.catalog.map(entry=>[entry.taskKey,entry]));
  const liveCatalog = () => backend.catalogEntries();
  const liveEntry = key => entries.get(key) ?? liveCatalog().find(entry => entry.taskKey === key);
  const inDeck = (entry,deckId) => {
    if (deckId === 'shared-grammar') return entry.module === 'grammar';
    if (entry.player?.deckId) return entry.player.deckId === deckId;
    // Learner-created manual cards belong to the kotoba module -> kotoba-master deck.
    if (entry.manual && entry.module === 'kotoba') return deckId === 'kotoba-master';
    return false;
  };
  function supported(deckId) { if (!isSharedDeck(deckId) && deckId !== 'shared-grammar') throw Error('unmapped-shared-contract'); }
  return Object.freeze({engine,store,backend,intentJournal:activeIntentJournal,catalog:content.catalog,identity:Object.freeze({...identity}),platform,now,
    entry:key=>liveEntry(key),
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
      for (const review of projection.reviews) {
        const entry = liveEntry(review.taskKey);
        if (entry && !review.undoneAt && inDeck(entry, deckId)) lastReviewedAt = Math.max(lastReviewedAt, review.at);
      }
      return {lastReviewedAt,due,fresh,total:due+fresh,words:new Set(all.map(e=>e.noteGuid)).size,
        begun:new Set(all.filter(e=>projection.introductions[e.taskKey]).map(e=>e.noteGuid)).size,authority:'shared-v4'};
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
      choice=rating;
      if (pending) return pending;
      const execute=submitted?adapter.resume:adapter.submit;submitted=true;
      pending=Promise.resolve().then(()=>execute(preview.intents[rating])).finally(()=>{pending=null;});
      return pending;
    },
  });
}
