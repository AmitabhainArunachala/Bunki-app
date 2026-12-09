import {createBunkiStudyAdapter} from './study-engine-adapter.mjs';
import {attachSharedStudyAudioPreparation} from './shared-study-audio-preparation.mjs';
import {loadSharedContent} from './shared-study-content.mjs';
import {createSharedStudyStorage} from './shared-study-storage.mjs';
import {dayBounds,payloadHash} from './vendor/shared-study-engine/client/engine.mjs';

let previewRuntime=null;
const presentationBindings=new WeakMap();
const preparedByHost=new WeakMap(); // host -> Map<bindingKey, adapter>
const inFlightByHost=new WeakMap(); // host -> { key: string | null, promise: Promise }
const inFlightPrepareByHost=new WeakMap(); // host -> Map<bindingKey, Promise<adapter>>
const publishedByHost=new WeakMap(); // host -> { key: string | null, adapter: object }
const hostPublishEpoch=new WeakMap(); // host -> number
const verifiedKeyByAdapter=new WeakMap(); // adapter -> exact 5-field JSON key
const facadeBackingAdapter=new WeakMap(); // guarded facade -> prepared adapter
const disposedAdapters=(globalThis.__BUNKI_DISPOSED_ADAPTERS__ ||= new WeakSet());
const ownerHostByAdapter=(globalThis.__BUNKI_ADAPTER_OWNER_HOST__ ||= new WeakMap());

function nonEmptyNonWildcard(v) {
  return typeof v === 'string' && v.trim().length > 0 && v.trim() !== '*';
}

function isWildcardString(v) {
  return typeof v === 'string' && v.trim() === '*';
}

function extractDeclaredGen(source) {
  if (!source || typeof source !== 'object') return null;
  if (nonEmptyNonWildcard(source.identity?.generation)) return source.identity.generation;
  if (nonEmptyNonWildcard(source.generation)) return source.generation;
  return null;
}

function hasWildcardField(source) {
  if (!source || typeof source !== 'object') return false;
  const id = source.identity || null;
  if (
    isWildcardString(source.generation) ||
    isWildcardString(id?.environment) ||
    isWildcardString(id?.learner) ||
    isWildcardString(id?.installation) ||
    isWildcardString(id?.generation) ||
    isWildcardString(id?.mode)
  ) {
    return true;
  }
  if (typeof source.pairingRef === 'string' && source.pairingRef.split('|').some((seg) => seg.trim() === '*')) {
    return true;
  }
  return false;
}

function parseStrictFiveTuple(val, { requireMode = true, requireGeneration = false } = {}) {
  let arr = val;
  if (typeof val === 'string') {
    try {
      arr = JSON.parse(val);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(arr) || arr.length !== 5) return null;
  const [env, learner, inst, gen, mode] = arr;
  if (!nonEmptyNonWildcard(env) || !nonEmptyNonWildcard(learner) || !nonEmptyNonWildcard(inst)) {
    return null;
  }
  if (requireGeneration) {
    if (!nonEmptyNonWildcard(gen)) return null;
  } else if (gen !== null && !nonEmptyNonWildcard(gen)) {
    return null;
  }
  if (requireMode) {
    if (!nonEmptyNonWildcard(mode)) return null;
  } else if (mode !== null && !nonEmptyNonWildcard(mode)) {
    return null;
  }
  return [env, learner, inst, gen, mode];
}

function tuplesEqualAllFive(a, b, { allowNullModeInA = false } = {}) {
  if (!Array.isArray(a) || a.length !== 5 || !Array.isArray(b) || b.length !== 5) return false;
  if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2] || a[3] !== b[3]) return false;
  if (allowNullModeInA && a[4] === null) return true;
  return a[4] === b[4];
}

function bindingIdentityTuple(source) {
  if (!source || hasWildcardField(source)) return null;
  const id = source.identity;
  if (!id || !nonEmptyNonWildcard(id.environment) ||
      !nonEmptyNonWildcard(id.learner) ||
      !nonEmptyNonWildcard(id.installation)) {
    return null;
  }
  const gen = extractDeclaredGen(source);
  const mode = nonEmptyNonWildcard(id.mode) ? id.mode : null;
  return [id.environment, id.learner, id.installation, gen, mode];
}

function bindingIdentityKey(source) {
  const tuple = bindingIdentityTuple(source);
  return tuple ? JSON.stringify(tuple) : null;
}

function isAdapterDisposed(adapter, host = null) {
  if (!adapter) return true;
  if (
    disposedAdapters.has(adapter) ||
    (adapter.backend && disposedAdapters.has(adapter.backend)) ||
    (adapter.store && disposedAdapters.has(adapter.store))
  ) {
    return true;
  }
  const backing = facadeBackingAdapter.get(adapter);
  if (
    backing &&
    (disposedAdapters.has(backing) ||
      (backing.backend && disposedAdapters.has(backing.backend)) ||
      (backing.store && disposedAdapters.has(backing.store)))
  ) {
    return true;
  }
  if (adapter.isDisposed === true || adapter.disposed === true) return true;
  if (adapter.backend?.isDisposed === true || adapter.backend?.disposed === true) return true;
  if (adapter.store?.isDisposed === true || adapter.store?.disposed === true) return true;
  if (typeof host?.closed === 'function' && Boolean(host.closed())) return true;
  const hostStatus = typeof host?.status === 'function' ? host.status() : null;
  if (hostStatus && (hostStatus.ended === true || Boolean(hostStatus.closed))) return true;
  return false;
}

export function isSharedAdapterDisposed(adapter, host = null) {
  return isAdapterDisposed(adapter, host);
}
globalThis.__BUNKI_IS_SHARED_ADAPTER_DISPOSED__ = isSharedAdapterDisposed;

function trackAdapterDisposal(adapter) {
  if (!adapter || typeof adapter !== 'object' || !adapter.backend || typeof adapter.backend.dispose !== 'function') {
    return adapter;
  }
  const origDispose = adapter.backend.dispose.bind(adapter.backend);
  let wrappedRef = null;
  const wrappedBackend = Object.freeze({
    ...adapter.backend,
    dispose(...args) {
      disposedAdapters.add(adapter);
      disposedAdapters.add(adapter.backend);
      disposedAdapters.add(wrappedBackend);
      if (adapter.store) disposedAdapters.add(adapter.store);
      if (wrappedRef) disposedAdapters.add(wrappedRef);
      return origDispose(...args);
    },
  });
  wrappedRef = Object.freeze({ ...adapter, backend: wrappedBackend });
  return wrappedRef;
}

function enrichAdapterBindingFields(raw, source) {
  if (!raw || !source || typeof source !== 'object') return raw;
  const gen = extractDeclaredGen(source);
  const ref = nonEmptyNonWildcard(source.pairingRef) ? source.pairingRef : null;
  const needGen = Boolean(gen && !raw.generation);
  const needRef = Boolean(ref && !raw.pairingRef);
  if (!needGen && !needRef) return raw;
  return Object.freeze({
    ...raw,
    ...(needGen ? { generation: gen } : {}),
    ...(needRef ? { pairingRef: ref } : {}),
  });
}

function getHostMap(weakMap, host) {
  let map = weakMap.get(host);
  if (!map) {
    map = new Map();
    weakMap.set(host, map);
  }
  return map;
}

/** Purely SYNCHRONOUS owner, strict 5-tuple, declared-field, disposal, and epoch verification.
 *  Called right before every global assignment or return with ZERO intervening `await`s! */
function validateLiveOwnerAndBindingSync({
  adapter,
  expectedHost = null,
  expectedBindingKey = null,
  initialHostTuple = null,
  initialDeclaredGen = null,
  initialDeclaredRef = null,
  initialHostHadGenProp = false,
  bindingSource = null,
  initialBindingTuple = null,
  initialBindingDeclaredGen = null,
  initialResolvedTuple = null,
  liveResolvedTuple = undefined,
  expectedEpoch = null,
  expectAlreadyPublished = false,
}) {
  if (!adapter) throw Error('shared-host-superseded');
  if (!expectedHost) {
    if (isAdapterDisposed(adapter, null)) throw Error('shared-host-superseded');
    return;
  }
  if (globalThis.bunkiSharedStudyHost !== expectedHost) {
    throw Error('shared-host-superseded');
  }
  if (isAdapterDisposed(adapter, expectedHost)) {
    throw Error('shared-host-superseded');
  }
  if (hasWildcardField(expectedHost) || hasWildcardField(adapter) || (bindingSource && hasWildcardField(bindingSource))) {
    throw Error('shared-host-superseded');
  }
  const hasDeclaredGen = Boolean(
    initialDeclaredGen !== null ||
      initialBindingDeclaredGen !== null ||
      (initialHostTuple && initialHostTuple[3] !== null) ||
      (initialBindingTuple && initialBindingTuple[3] !== null) ||
      (initialResolvedTuple && initialResolvedTuple[3] !== null),
  );
  const expTuple = parseStrictFiveTuple(expectedBindingKey, {
    requireMode: true,
    requireGeneration: hasDeclaredGen,
  });
  if (!expTuple) {
    throw Error('shared-host-superseded');
  }
  // Reject removal or mutation of ANY previously declared field on host or callback binding!
  const liveHostGen = extractDeclaredGen(expectedHost);
  if (initialDeclaredGen !== null && liveHostGen !== initialDeclaredGen) {
    throw Error('shared-host-superseded');
  }
  if (initialHostHadGenProp && expTuple[3] !== null && liveHostGen !== expTuple[3]) {
    throw Error('shared-host-superseded');
  }
  if (liveHostGen !== null && liveHostGen !== expTuple[3]) {
    throw Error('shared-host-superseded');
  }
  if (initialDeclaredRef !== null && expectedHost.pairingRef !== initialDeclaredRef) {
    throw Error('shared-host-superseded');
  }
  if (bindingSource && initialBindingDeclaredGen !== null && extractDeclaredGen(bindingSource) !== initialBindingDeclaredGen) {
    throw Error('shared-host-superseded');
  }
  // Snapshot check on FULL callback binding tuple (catches deletion/mutation of learner,
  // environment, installation, generation, OR mode during onReady!).
  if (bindingSource && initialBindingTuple) {
    const liveBindingTuple = parseStrictFiveTuple(bindingIdentityTuple(bindingSource), {
      requireMode: true,
      requireGeneration: initialBindingTuple[3] !== null,
    });
    if (!liveBindingTuple || !tuplesEqualAllFive(liveBindingTuple, initialBindingTuple)) {
      throw Error('shared-host-superseded');
    }
  }
  if (liveResolvedTuple !== undefined) {
    const parsedRes = parseStrictFiveTuple(liveResolvedTuple, {
      requireMode: false,
      requireGeneration: hasDeclaredGen,
    });
    if (!parsedRes || !tuplesEqualAllFive(parsedRes, expTuple, { allowNullModeInA: true })) {
      throw Error('shared-host-superseded');
    }
    if (initialResolvedTuple) {
      for (let i = 0; i < 5; i += 1) {
        if (initialResolvedTuple[i] !== null && parsedRes[i] !== initialResolvedTuple[i]) {
          throw Error('shared-host-superseded');
        }
      }
    }
  }
  const liveHostTuple = bindingIdentityTuple(expectedHost);
  if (initialHostTuple !== null) {
    if (!liveHostTuple) throw Error('shared-host-superseded');
    for (let i = 0; i < 5; i += 1) {
      if (initialHostTuple[i] !== null && liveHostTuple[i] !== initialHostTuple[i]) {
        throw Error('shared-host-superseded');
      }
    }
  }
  if (liveHostTuple) {
    const parsedHost = parseStrictFiveTuple(liveHostTuple, {
      requireMode: false,
      requireGeneration: hasDeclaredGen,
    });
    if (!parsedHost || !tuplesEqualAllFive(parsedHost, expTuple, { allowNullModeInA: true })) {
      throw Error('shared-host-superseded');
    }
  }
  // Adapter itself MUST carry exact non-wildcard 5-field match against expTuple!
  const adapterTuple = parseStrictFiveTuple(bindingIdentityTuple(adapter), {
    requireMode: true,
    requireGeneration: hasDeclaredGen,
  });
  if (!adapterTuple || !tuplesEqualAllFive(adapterTuple, expTuple)) {
    throw Error('shared-host-superseded');
  }
  // Enforce publication epoch & active-global agreement on EVERY path!
  const liveEpoch = hostPublishEpoch.get(expectedHost) || 0;
  const curPub = publishedByHost.get(expectedHost) || null;
  const curPubTuple = curPub
    ? parseStrictFiveTuple(curPub.key, { requireMode: true, requireGeneration: hasDeclaredGen })
    : null;
  if (expectAlreadyPublished) {
    if (
      expectedEpoch === null ||
      liveEpoch !== expectedEpoch ||
      !curPub ||
      curPub.adapter !== adapter ||
      !curPubTuple ||
      !tuplesEqualAllFive(curPubTuple, expTuple) ||
      globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ !== adapter
    ) {
      throw Error('shared-host-superseded');
    }
  } else if (expectedEpoch !== null && liveEpoch !== expectedEpoch) {
    if (
      !curPub ||
      curPub.adapter !== adapter ||
      !curPubTuple ||
      !tuplesEqualAllFive(curPubTuple, expTuple) ||
      globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ !== adapter
    ) {
      throw Error('shared-host-superseded');
    }
  }
}

async function validateLiveOwnerAndBindingAsync(params) {
  const { expectedHost } = params;
  let liveResolvedTuple = undefined;
  if (expectedHost && typeof expectedHost.resolveIdentity === 'function') {
    const liveResolved = await expectedHost.resolveIdentity().catch(() => null);
    if (
      !liveResolved ||
      typeof liveResolved !== 'object' ||
      hasWildcardField({
        identity: liveResolved,
        generation: liveResolved.generation,
        pairingRef: liveResolved.pairingRef,
      })
    ) {
      throw Error('shared-host-superseded');
    }
    liveResolvedTuple = bindingIdentityTuple({
      identity: liveResolved,
      generation: liveResolved.generation,
    });
    if (!liveResolvedTuple) throw Error('shared-host-superseded');
  }
  // Final synchronous validation in the SAME continuation as return/publish (ZERO awaits after)!
  validateLiveOwnerAndBindingSync({ ...params, liveResolvedTuple });
  return liveResolvedTuple;
}

/** Only expose the content pins used to build this particular adapter. */
export function sharedPresentationBinding(adapter) {
  const binding=presentationBindings.get(adapter);
  if (!binding) throw Error('shared-host-frame-binding-required');
  return structuredClone(binding);
}
/** The product shell supplies an authenticated identity/storage/transport binding.
 * Existing Bunki schedules cannot be guessed into that binding. */
export function sharedStudyRuntime() {
  const host=globalThis.bunkiSharedStudyHost;
  const preview=new URLSearchParams(globalThis.location?.search||'').get('sharedStudy')==='preview';
  if (!host && !preview) return Promise.reject(Error('shared-profile-not-bound'));

  const publishAdapter = async (
    adapter,
    expectedHost = null,
    expectedBindingKey = null,
    expectedEpoch = null,
    ctx = {},
  ) => {
    const liveResolvedTuple = await validateLiveOwnerAndBindingAsync({
      ...ctx,
      adapter,
      expectedHost,
      expectedBindingKey,
      expectedEpoch,
      expectAlreadyPublished: false,
    });
    // Final purely SYNCHRONOUS re-check in the EXACT same continuation as global assignment
    // (spreading `...ctx` FIRST so caller context can NEVER overwrite authoritative guards!).
    validateLiveOwnerAndBindingSync({
      ...ctx,
      adapter,
      expectedHost,
      expectedBindingKey,
      expectedEpoch,
      expectAlreadyPublished: false,
      liveResolvedTuple,
    });
    if (expectedHost) {
      const liveEpoch = hostPublishEpoch.get(expectedHost) || 0;
      const curPub = publishedByHost.get(expectedHost) || null;
      if (expectedEpoch !== null && liveEpoch !== expectedEpoch) {
        // Same-adapter epoch mismatch: re-validate synchronously with `expectAlreadyPublished: true`
        // BEFORE returning or writing `publishedByHost`/`hostPublishEpoch`!
        validateLiveOwnerAndBindingSync({
          ...ctx,
          adapter,
          expectedHost,
          expectedBindingKey,
          expectedEpoch: liveEpoch,
          expectAlreadyPublished: true,
          liveResolvedTuple,
        });
        return adapter;
      }
      if (
        curPub &&
        curPub.adapter === adapter &&
        curPub.key === expectedBindingKey &&
        globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ === adapter
      ) {
        return adapter;
      }
      ownerHostByAdapter.set(adapter, expectedHost);
      publishedByHost.set(expectedHost, { key: expectedBindingKey, adapter });
      hostPublishEpoch.set(expectedHost, liveEpoch + 1);
    }
    if (adapter) {
      globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ = adapter;
      try {
        if (typeof globalThis.dispatchEvent === 'function' && typeof globalThis.CustomEvent === 'function') {
          globalThis.dispatchEvent(new globalThis.CustomEvent('bunki-shared-study-adapter-ready', { detail: { adapter } }));
        }
      } catch { /* best-effort observer notification */ }
    }
    return adapter;
  };

  if (host) {
    if (hasWildcardField(host)) return Promise.reject(Error('shared-host-superseded'));
    const initialHostTuple = bindingIdentityTuple(host);
    const initialDeclaredGen = extractDeclaredGen(host);
    const initialDeclaredRef = nonEmptyNonWildcard(host.pairingRef) ? host.pairingRef : null;
    const initialHostHadGenProp = Object.hasOwn(host, 'generation');
    const requestedKey = initialHostTuple ? JSON.stringify(initialHostTuple) : null;
    const startEpoch = hostPublishEpoch.get(host) || 0;
    // Only coalesce in-flight or reuse published adapters BEFORE entering `withAdapter`
    // when the host synchronously declares its exact verified binding identity (and has no
    // async live identity resolver that could have changed out-of-band).
    if (requestedKey && typeof host.resolveIdentity !== 'function') {
      const existingFlight = inFlightByHost.get(host);
      if (existingFlight && existingFlight.key === requestedKey) {
        return existingFlight.promise;
      }
      const existingPublished = publishedByHost.get(host);
      if (
        existingPublished &&
        existingPublished.key === requestedKey &&
        globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ === existingPublished.adapter &&
        !isAdapterDisposed(existingPublished.adapter, host)
      ) {
        try {
          validateLiveOwnerAndBindingSync({
            adapter: existingPublished.adapter,
            expectedHost: host,
            expectedBindingKey: existingPublished.key,
            initialHostTuple,
            initialDeclaredGen,
            initialDeclaredRef,
            initialHostHadGenProp,
            expectedEpoch: startEpoch,
            expectAlreadyPublished: true,
          });
          return Promise.resolve(existingPublished.adapter);
        } catch (err) {
          return Promise.reject(err);
        }
      }
    }
    const hostRun = (async () => {
      let initialResolvedTuple = null;
      if (typeof host.resolveIdentity === 'function') {
        const initRes = await host.resolveIdentity().catch(() => null);
        if (
          !initRes ||
          typeof initRes !== 'object' ||
          hasWildcardField({ identity: initRes, generation: initRes.generation, pairingRef: initRes.pairingRef })
        ) {
          throw Error('shared-host-superseded');
        }
        initialResolvedTuple = bindingIdentityTuple({ identity: initRes, generation: initRes.generation });
        if (!initialResolvedTuple) throw Error('shared-host-superseded');
      }
      // Lazy content loader: ONLY invoked when constructing a brand-new adapter, NEVER when
      // reusing an existing live/paired adapter (so offline 2nd calls succeed cleanly!).
      let loadedContentPromise = null;
      const loadNewAdapterDeps = async () => {
        const { content, binding } = await (loadedContentPromise ||= loadSharedContent());
        const { source, grammarAssets, dictionary, counts } = binding;
        const pins = { source, grammarAssets, dictionary, counts };
        return { content, pins };
      };
      const prepare = async (rawAdapter, pins) => {
        let prepared = attachSharedStudyAudioPreparation({ adapter: rawAdapter, binding: pins });
        if (host?.audioPackConfiguration) {
          const { attachSharedStudyAudioPacks } = await import('./shared-study-audio-packs.mjs');
          prepared = attachSharedStudyAudioPacks({ adapter: prepared, binding: pins, configuration: host.audioPackConfiguration });
        }
        prepared = trackAdapterDisposal(prepared);
        presentationBindings.set(prepared, pins);
        return prepared;
      };
      const preparedMap = getHostMap(preparedByHost, host);
      const inFlightPrepMap = getHostMap(inFlightPrepareByHost, host);
      let resolvedKey = requestedKey;
      let adapter;
      let reusedPublished = false;
      let reusedEpoch = startEpoch;
      let usedPreparedKey = null;
      let usedPreparedAdapter = null;
      let ownedInFlightKey = null;
      let ownedInFlightEntry = null;
      let ownedBuiltAdapter = null;
      let resolveOwnerDone = null;
      let rejectOwnerDone = null;
      let ownerSettled = false;
      let bindingSource = null;
      let initialBindingTuple = null;
      let initialBindingDeclaredGen = null;

      const settleOwnerSuccess = (val) => {
        if (!ownerSettled && ownedInFlightEntry && resolveOwnerDone) {
          ownerSettled = true;
          resolveOwnerDone(val);
        }
      };
      const settleOwnerError = (err) => {
        if (!ownerSettled && ownedInFlightEntry && rejectOwnerDone) {
          ownerSettled = true;
          rejectOwnerDone(err);
        }
      };

      const isAdapterOwnedByOtherInFlight = (cand) => {
        if (!cand) return false;
        for (const entry of inFlightPrepMap.values()) {
          if (entry && entry !== ownedInFlightEntry && entry.adapter === cand) return true;
        }
        return false;
      };

      const isUnsharedAttemptAdapter = (cand) => {
        if (!cand) return false;
        if (publishedByHost.get(host)?.adapter === cand) return false;
        if (isAdapterOwnedByOtherInFlight(cand)) return false;
        return true;
      };

      const installOwnedInFlight = (key, initialAdapter = null) => {
        const completionPromise = new Promise((res, rej) => {
          resolveOwnerDone = res;
          rejectOwnerDone = rej;
        });
        completionPromise.catch(() => {});
        ownedInFlightKey = key;
        ownedInFlightEntry = { completionPromise, adapter: initialAdapter };
        inFlightPrepMap.set(key, ownedInFlightEntry);
      };

      const validationCtx = () => ({
        initialHostTuple,
        initialDeclaredGen,
        initialDeclaredRef,
        initialHostHadGenProp,
        bindingSource,
        initialBindingTuple,
        initialBindingDeclaredGen,
        initialResolvedTuple,
      });

      try {
        if (typeof host.withAdapter==='function') {
          let prepared = null;
          let callbackInvoked = false;
          try {
            adapter=await host.withAdapter(async hostBinding=>{
              callbackInvoked = true;
              if (hasWildcardField(hostBinding)) throw Error('shared-host-superseded');
              const k = bindingIdentityKey(hostBinding);
              const parsedBindingTuple = parseStrictFiveTuple(k, { requireMode: true });
              if (!k || !parsedBindingTuple) throw Error('shared-host-superseded');
              bindingSource = hostBinding;
              initialBindingTuple = parsedBindingTuple;
              initialBindingDeclaredGen = extractDeclaredGen(hostBinding);
              resolvedKey = k;
              const curPub = publishedByHost.get(host);
              if (
                curPub &&
                curPub.key === k &&
                globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ === curPub.adapter &&
                !isAdapterDisposed(curPub.adapter, host)
              ) {
                reusedPublished = true;
                reusedEpoch = hostPublishEpoch.get(host) || 0;
                prepared = curPub.adapter;
                return curPub.adapter;
              }
              // ALWAYS consult `inFlightPrepMap` BEFORE `preparedMap` so a concurrent caller
              // arriving while an owner is in `withAdapter` OR pending `onReady` awaits the
              // owner's `completionPromise` instead of reusing `preparedMap` and running a 2nd `onReady`!
              if (inFlightPrepMap.has(k)) {
                const ownerEntry = inFlightPrepMap.get(k);
                const finished = await ownerEntry.completionPromise;
                const liveCurPub = publishedByHost.get(host);
                if (
                  finished &&
                  !isAdapterDisposed(finished, host) &&
                  liveCurPub?.adapter === finished &&
                  globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ === finished
                ) {
                  reusedPublished = true;
                  reusedEpoch = hostPublishEpoch.get(host) || 0;
                  prepared = finished;
                  return finished;
                }
                throw Error('shared-host-superseded');
              }
              if (preparedMap.has(k)) {
                const cached = preparedMap.get(k);
                if (!isAdapterDisposed(cached, host)) {
                  // Install an owned in-flight entry for THIS retry too so concurrent joiners
                  // await THIS attempt's `onReady` + publish!
                  installOwnedInFlight(k, cached);
                  usedPreparedKey = k;
                  usedPreparedAdapter = cached;
                  prepared = cached;
                  return cached;
                }
                preparedMap.delete(k);
              }
              // Register `inFlightPrepMap` SYNCHRONOUSLY before awaiting `loadSharedContent()` or
              // `createBunkiStudyAdapter` so concurrent callers for the same frozen `fresh` binding
              // always coalesce onto this owner!
              installOwnedInFlight(k, null);
              const { content, pins } = await loadNewAdapterDeps();
              const raw = await createBunkiStudyAdapter({ ...hostBinding, content });
              const enriched = enrichAdapterBindingFields(raw, hostBinding);
              const built = await prepare(enriched, pins);
              ownedBuiltAdapter = built;
              if (ownedInFlightEntry) ownedInFlightEntry.adapter = built;
              verifiedKeyByAdapter.set(built, k);
              prepared = built;
              return built;
            });
          } catch (err) {
            // Evict cached prepared adapter supplied to a failed binding attempt, and ONLY mark
            // THIS attempt's own unshared adapter disposed (NEVER a live published or sibling adapter!).
            if (usedPreparedKey && preparedMap.get(usedPreparedKey) === usedPreparedAdapter) {
              preparedMap.delete(usedPreparedKey);
            }
            if (usedPreparedAdapter && isUnsharedAttemptAdapter(usedPreparedAdapter)) {
              disposedAdapters.add(usedPreparedAdapter);
            }
            if (ownedBuiltAdapter && isUnsharedAttemptAdapter(ownedBuiltAdapter)) {
              disposedAdapters.add(ownedBuiltAdapter);
            }
            if (ownedInFlightKey && inFlightPrepMap.get(ownedInFlightKey) === ownedInFlightEntry) {
              inFlightPrepMap.delete(ownedInFlightKey);
            }
            settleOwnerError(err);
            throw err;
          }
          if (!adapter || isAdapterDisposed(adapter, host)) {
            throw Error('shared-host-superseded');
          }
          // When a memoizing host (e.g. healthy production `shared-study-paired-host`) returns
          // its already-bound live adapter without invoking `cb`, recover the full verified 5-field
          // binding key saved on that adapter (without touching `loadSharedContent()`!).
          if (!callbackInvoked) {
            const knownKey = verifiedKeyByAdapter.get(adapter) || bindingIdentityKey(adapter);
            if (knownKey && parseStrictFiveTuple(knownKey, { requireMode: true })) {
              resolvedKey = knownKey;
            } else {
              resolvedKey = null;
            }
            const curPub = publishedByHost.get(host);
            if (
              resolvedKey &&
              curPub &&
              curPub.adapter === adapter &&
              curPub.key === resolvedKey &&
              globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ === adapter
            ) {
              reusedPublished = true;
              reusedEpoch = hostPublishEpoch.get(host) || 0;
            }
          }
          if (!parseStrictFiveTuple(resolvedKey, { requireMode: true })) {
            const fallbackKey = verifiedKeyByAdapter.get(adapter) || bindingIdentityKey(adapter);
            resolvedKey = fallbackKey && parseStrictFiveTuple(fallbackKey, { requireMode: true }) ? fallbackKey : null;
          }
          if (!resolvedKey) {
            throw Error('shared-host-superseded');
          }
          // A paired host guards write operations before publishing its adapter.
          // Associate that facade only with the catalog and replica we prepared.
          if (prepared && adapter!==prepared) {
            if (adapter?.catalog!==prepared.catalog || adapter.store!==prepared.store) throw Error('shared-host-frame-binding-required');
            const preparedPins = presentationBindings.get(prepared);
            if (preparedPins) presentationBindings.set(adapter, preparedPins);
            facadeBackingAdapter.set(adapter, prepared);
          }
          verifiedKeyByAdapter.set(adapter, resolvedKey);
          // Cache live prepared adapter ONLY AFTER `host.withAdapter` resolved cleanly!
          const cacheable = prepared || adapter;
          if (
            !reusedPublished &&
            parseStrictFiveTuple(resolvedKey, { requireMode: true }) &&
            !isAdapterDisposed(adapter, host) &&
            !isAdapterDisposed(cacheable, host)
          ) {
            preparedMap.set(resolvedKey, cacheable);
          }
        } else {
          const k = bindingIdentityKey(host);
          if (!k || !parseStrictFiveTuple(k, { requireMode: true })) {
            throw Error('shared-host-superseded');
          }
          resolvedKey = k;
          if (preparedMap.has(k)) {
            const cached = preparedMap.get(k);
            if (!isAdapterDisposed(cached, host)) {
              adapter = cached;
            } else {
              preparedMap.delete(k);
            }
          }
          if (!adapter) {
            const { content, pins } = await loadNewAdapterDeps();
            const raw = await createBunkiStudyAdapter({ ...host, content });
            const enriched = enrichAdapterBindingFields(raw, host);
            adapter = await prepare(enriched, pins);
            verifiedKeyByAdapter.set(adapter, k);
            if (!isAdapterDisposed(adapter, host)) preparedMap.set(k, adapter);
          }
        }
        if (reusedPublished) {
          const liveResolvedTuple = await validateLiveOwnerAndBindingAsync({
            ...validationCtx(),
            adapter,
            expectedHost: host,
            expectedBindingKey: resolvedKey,
            expectedEpoch: reusedEpoch,
            expectAlreadyPublished: true,
          });
          // Final synchronous verification in the exact return continuation!
          validateLiveOwnerAndBindingSync({
            ...validationCtx(),
            adapter,
            expectedHost: host,
            expectedBindingKey: resolvedKey,
            expectedEpoch: reusedEpoch,
            expectAlreadyPublished: true,
            liveResolvedTuple,
          });
          return adapter;
        }
        if (globalThis.bunkiSharedStudyHost !== host || isAdapterDisposed(adapter, host)) {
          throw Error('shared-host-superseded');
        }
        if (typeof host.onReady==='function') await host.onReady(adapter);
        await publishAdapter(adapter, host, resolvedKey, startEpoch, validationCtx());
        // Final purely SYNCHRONOUS re-validation in the EXACT continuation that settles joiners
        // and returns `adapter` — catches any disposal or host swap triggered by ready observers!
        const postPubEpoch = hostPublishEpoch.get(host) || 0;
        validateLiveOwnerAndBindingSync({
          ...validationCtx(),
          adapter,
          expectedHost: host,
          expectedBindingKey: resolvedKey,
          expectedEpoch: postPubEpoch,
          expectAlreadyPublished: true,
        });
        // Delete prepared entry ONLY AFTER publishAdapter AND post-publish fence succeed!
        if (resolvedKey) preparedMap.delete(resolvedKey);
        if (ownedInFlightKey && inFlightPrepMap.get(ownedInFlightKey) === ownedInFlightEntry) {
          inFlightPrepMap.delete(ownedInFlightKey);
        }
        settleOwnerSuccess(adapter);
        return adapter;
      } catch (err) {
        if (resolvedKey && preparedMap.get(resolvedKey) === adapter && isAdapterDisposed(adapter, host)) {
          preparedMap.delete(resolvedKey);
        }
        if (globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ === adapter && isAdapterDisposed(adapter, host)) {
          globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        }
        settleOwnerError(err);
        throw err;
      } finally {
        if (ownedInFlightKey && inFlightPrepMap.get(ownedInFlightKey) === ownedInFlightEntry) {
          inFlightPrepMap.delete(ownedInFlightKey);
        }
      }
    })();
    const tracked = hostRun.finally(() => {
      if (inFlightByHost.get(host)?.promise === tracked) {
        inFlightByHost.delete(host);
      }
    });
    if (requestedKey) {
      inFlightByHost.set(host, { key: requestedKey, promise: tracked });
    }
    return tracked;
  }

  if (previewRuntime) return previewRuntime;
  previewRuntime=(async()=>{
    const {content,binding}=await loadSharedContent();
    const {source,grammarAssets,dictionary,counts}=binding;
    const pins={source,grammarAssets,dictionary,counts};
    const prepare=async adapter=>{
      const prepared=attachSharedStudyAudioPreparation({adapter,binding:pins});
      presentationBindings.set(prepared,pins);
      return prepared;
    };
    // Deliberately isolated preview, never a migration or a production authority.
    if(!globalThis.navigator?.locks)throw Error('shared-preview-profile-lock-required');
    return navigator.locks.request('bunki-shared-study-preview-profile-v1',async()=>{
    const key='bunki-shared-study:preview-install:v1';
    const existing=localStorage.getItem(key),installation=existing||`test-bunki-${crypto.randomUUID()}`;
    const identity={learner:'test-bunki-shared-preview',environment:'test-bunki-shared-preview',installation,mode:existing?'open':'fresh'};
    const storage=createSharedStudyStorage({databaseName:'bunki-shared-study-preview-v1'});
    // The preview follows the shell's 600px phone layout once at mount. This is
    // presentation only; bound hosts above supply their own explicit choice.
    const presentation=globalThis.matchMedia?.('(max-width: 600px)')?.matches?'phone':'desktop';
    const adapter=await createBunkiStudyAdapter({content,storage,identity,presentation,initialize:async({store})=>{
      if (existing) return;
      if (store.scope.learner!=='test-bunki-shared-preview'||store.scope.environment!=='test-bunki-shared-preview'||!store.scope.installation.startsWith('test-bunki-')) throw Error('preview-scope-required');
      const ts=Date.now(),event={v:4,id:'@server:1',learner:store.scope.learner,install:'@server',dseq:1,base:0,ts,epoch:0,policy:'nsrs-policy-v1',type:'permit-grant',
        data:{install:store.scope.installation,permitIds:Array.from({length:20},(_,i)=>`preview-intro-${i+1}`),...dayBounds(ts,'Asia/Tokyo')}};
      await store.reconcile({events:[{seq:1,rt:ts,authority:'server',event,bodyHash:payloadHash(event)}],head:1});
    }});
    if (!existing) localStorage.setItem(key,installation);
    return publishAdapter(await prepare(adapter));
    });
  })().catch(error=>{previewRuntime=null;throw error;});
  return previewRuntime;
}
