import {createBunkiStudyAdapter} from './study-engine-adapter.mjs';
import {attachSharedStudyAudioPreparation} from './shared-study-audio-preparation.mjs';
import {loadSharedContent} from './shared-study-content.mjs';
import {createSharedStudyStorage} from './shared-study-storage.mjs';
import {dayBounds,payloadHash} from './vendor/shared-study-engine/client/engine.mjs';

const PREVIEW_ENV = 'test-bunki-shared-preview';
const PREVIEW_LEARNER = 'test-bunki-shared-preview';

let previewRuntime = null;
let previewRuntimeAdapter = null;

const presentationBindings = new WeakMap();
const activeByHostKey = new WeakMap(); // host -> Map<bindingKey, { key, promise, adapter }>
const lastPreparedByHost = new WeakMap(); // host -> { host, bindingSource, verifiedTuple, key, adapter }
const publishedByHost = new WeakMap(); // host -> { key, tuple, adapter }
const hostPublishEpoch = new WeakMap(); // host -> number
const adapterOwnership = new WeakMap(); // adapter/facade -> { host, bindingSource, verifiedTuple, key }
const facadeBackingAdapter = new WeakMap(); // guarded facade -> prepared adapter
const disposedAdapters = (globalThis.__BUNKI_DISPOSED_ADAPTERS__ ||= new WeakSet());
const ownerHostByAdapter = (globalThis.__BUNKI_ADAPTER_OWNER_HOST__ ||= new WeakMap());

function nonEmptyNonWildcard(v) {
  return typeof v === 'string' && v.trim().length > 0 && v.trim() !== '*';
}

function isWildcardString(v) {
  return typeof v === 'string' && v.trim() === '*';
}

function isPreviewQueryActive() {
  return new URLSearchParams(globalThis.location?.search || '').get('sharedStudy') === 'preview';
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
  if (
    !id ||
    !nonEmptyNonWildcard(id.environment) ||
    !nonEmptyNonWildcard(id.learner) ||
    !nonEmptyNonWildcard(id.installation)
  ) {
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

/** Validate an adapter against its immutable runtime ownership proof (`adapterOwnership`),
 *  verifying owning host, non-disposal, live original `bindingSource` 5-tuple, and adapter tuple. */
export function validateRuntimeAdapterOwnership(adapter, expectedHost = undefined) {
  if (!adapter || typeof adapter !== 'object') return false;
  const checkHost = expectedHost === undefined ? (ownerHostByAdapter.get(adapter) || globalThis.bunkiSharedStudyHost || null) : expectedHost;
  if (isAdapterDisposed(adapter, checkHost)) return false;
  const owner = adapterOwnership.get(adapter);
  if (!owner) return true;
  if (expectedHost !== undefined && expectedHost !== null && owner.host !== expectedHost) {
    return false;
  }
  if (expectedHost === undefined && owner.host && globalThis.bunkiSharedStudyHost !== owner.host) {
    return false;
  }
  if (owner.bindingSource) {
    if (hasWildcardField(owner.bindingSource)) return false;
    const liveOwnerSrc = parseStrictFiveTuple(bindingIdentityTuple(owner.bindingSource), {
      requireMode: true,
      requireGeneration: owner.verifiedTuple[3] !== null,
    });
    if (!liveOwnerSrc || !tuplesEqualAllFive(liveOwnerSrc, owner.verifiedTuple)) {
      return false;
    }
  }
  if (hasWildcardField(adapter)) return false;
  const adapterTuple = parseStrictFiveTuple(bindingIdentityTuple(adapter), {
    requireMode: true,
    requireGeneration: owner.verifiedTuple[3] !== null,
  });
  if (!adapterTuple || !tuplesEqualAllFive(adapterTuple, owner.verifiedTuple)) {
    return false;
  }
  return true;
}
globalThis.__BUNKI_VALIDATE_RUNTIME_ADAPTER_OWNERSHIP__ = validateRuntimeAdapterOwnership;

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

function getActiveMap(host) {
  let map = activeByHostKey.get(host);
  if (!map) {
    map = new Map();
    activeByHostKey.set(host, map);
  }
  return map;
}

function validatePreviewAdapterSync(adapter, { expectGlobal = false } = {}) {
  if (
    !adapter ||
    globalThis.bunkiSharedStudyHost ||
    !isPreviewQueryActive() ||
    isAdapterDisposed(adapter, null) ||
    ownerHostByAdapter.has(adapter) ||
    adapter.identity?.environment !== PREVIEW_ENV ||
    adapter.identity?.learner !== PREVIEW_LEARNER ||
    (expectGlobal && globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ !== adapter)
  ) {
    throw Error('shared-host-superseded');
  }
}

/** Purely SYNCHRONOUS owner, strict 5-tuple, declared-field, disposal, and epoch verification.
 *  Called right before every global assignment, post-dispatch retraction fence, or return with
 *  ZERO intervening `await`s! */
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
    validatePreviewAdapterSync(adapter, { expectGlobal: expectAlreadyPublished });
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
  if (!expTuple) throw Error('shared-host-superseded');

  // Verify live host declared fields have not been mutated or deleted.
  const liveHostGen = extractDeclaredGen(expectedHost);
  if (initialDeclaredGen !== null && liveHostGen !== initialDeclaredGen) throw Error('shared-host-superseded');
  if (initialHostHadGenProp && expTuple[3] !== null && liveHostGen !== expTuple[3]) throw Error('shared-host-superseded');
  if (liveHostGen !== null && liveHostGen !== expTuple[3]) throw Error('shared-host-superseded');
  if (initialDeclaredRef !== null && expectedHost.pairingRef !== initialDeclaredRef) throw Error('shared-host-superseded');

  // Verify live callback bindingSource still matches EVERY initially declared 5-tuple field.
  if (bindingSource && initialBindingDeclaredGen !== null && extractDeclaredGen(bindingSource) !== initialBindingDeclaredGen) {
    throw Error('shared-host-superseded');
  }
  if (bindingSource && initialBindingTuple) {
    const liveBindingTuple = parseStrictFiveTuple(bindingIdentityTuple(bindingSource), {
      requireMode: true,
      requireGeneration: initialBindingTuple[3] !== null,
    });
    if (!liveBindingTuple || !tuplesEqualAllFive(liveBindingTuple, initialBindingTuple)) {
      throw Error('shared-host-superseded');
    }
  }

  // Verify async resolveIdentity() result matches strict 5-tuple (requireMode: true, NO allowNullModeInA!).
  if (typeof expectedHost.resolveIdentity === 'function') {
    if (liveResolvedTuple === undefined) throw Error('shared-host-superseded');
    const parsedRes = parseStrictFiveTuple(liveResolvedTuple, {
      requireMode: true,
      requireGeneration: hasDeclaredGen,
    });
    if (!parsedRes || !tuplesEqualAllFive(parsedRes, expTuple)) {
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

  // Verify synchronous host.identity tuple (if present or initially declared).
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

  // Adapter itself MUST carry exact non-wildcard 5-field match against expTuple.
  const adapterTuple = parseStrictFiveTuple(bindingIdentityTuple(adapter), {
    requireMode: true,
    requireGeneration: hasDeclaredGen,
  });
  if (!adapterTuple || !tuplesEqualAllFive(adapterTuple, expTuple)) {
    throw Error('shared-host-superseded');
  }

  // Verify immutable ownership proof if recorded on this adapter.
  const owner = adapterOwnership.get(adapter);
  if (owner) {
    if (owner.host !== expectedHost || !tuplesEqualAllFive(owner.verifiedTuple, expTuple)) {
      throw Error('shared-host-superseded');
    }
    if (owner.bindingSource) {
      const liveOwnerSrc = parseStrictFiveTuple(bindingIdentityTuple(owner.bindingSource), {
        requireMode: true,
        requireGeneration: owner.verifiedTuple[3] !== null,
      });
      if (!liveOwnerSrc || !tuplesEqualAllFive(liveOwnerSrc, owner.verifiedTuple)) {
        throw Error('shared-host-superseded');
      }
    }
  }

  // Verify publication epoch & global active adapter agreement (strict 5-tuple, zero allowNullModeInA).
  const liveEpoch = hostPublishEpoch.get(expectedHost) || 0;
  const curPub = publishedByHost.get(expectedHost) || null;
  const curPubTuple = curPub
    ? parseStrictFiveTuple(curPub.key, { requireMode: true, requireGeneration: hasDeclaredGen })
    : null;
  const curPubStoredTuple = curPub?.tuple
    ? parseStrictFiveTuple(curPub.tuple, { requireMode: true, requireGeneration: hasDeclaredGen })
    : null;
  const isPublishedMatch = Boolean(
    curPub &&
      curPub.adapter === adapter &&
      curPubTuple &&
      curPubStoredTuple &&
      tuplesEqualAllFive(curPubTuple, expTuple) &&
      tuplesEqualAllFive(curPubStoredTuple, expTuple) &&
      globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ === adapter,
  );
  if (expectAlreadyPublished) {
    if (!curPub || curPub.adapter !== adapter || expectedEpoch === null || liveEpoch !== expectedEpoch || !isPublishedMatch) {
      throw Error('shared-host-superseded');
    }
  } else if (expectedEpoch !== null && liveEpoch !== expectedEpoch && !isPublishedMatch) {
    throw Error('shared-host-superseded');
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
  validateLiveOwnerAndBindingSync({ ...params, liveResolvedTuple });
  return liveResolvedTuple;
}

function retractPublishedAdapter(adapter, expectedHost) {
  if (expectedHost) {
    const ownedPub = publishedByHost.get(expectedHost) || null;
    const ownerRec = adapter ? adapterOwnership.get(adapter) || null : null;
    const hostOwnsThis = Boolean(
      (ownedPub && ownedPub.adapter === adapter) ||
        (ownerRec && ownerRec.host === expectedHost) ||
        (adapter && ownerHostByAdapter.get(adapter) === expectedHost),
    );
    if (ownedPub && ownedPub.adapter === adapter) {
      publishedByHost.delete(expectedHost);
    }
    if (lastPreparedByHost.get(expectedHost)?.adapter === adapter) {
      lastPreparedByHost.delete(expectedHost);
    }
    if (hostOwnsThis && globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ === adapter) {
      globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
    }
    return;
  }
  // Preview path (`expectedHost === null`): NEVER clear a host-owned global publication!
  const isHostOwned = Boolean(adapter && (ownerHostByAdapter.has(adapter) || adapterOwnership.has(adapter)));
  if (!isHostOwned && globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ === adapter) {
    globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
  }
  if (previewRuntimeAdapter === adapter) {
    previewRuntime = null;
    previewRuntimeAdapter = null;
  }
}

async function publishAdapter(adapter, expectedHost = null, expectedBindingKey = null, expectedEpoch = null, ctx = {}, outMeta = null) {
  const liveResolvedTuple = await validateLiveOwnerAndBindingAsync({
    ...ctx,
    adapter,
    expectedHost,
    expectedBindingKey,
    expectedEpoch,
    expectAlreadyPublished: false,
  });
  // Spread `...ctx` FIRST so authoritative guards can NEVER be overwritten!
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
      validateLiveOwnerAndBindingSync({
        ...ctx,
        adapter,
        expectedHost,
        expectedBindingKey,
        expectedEpoch: liveEpoch,
        expectAlreadyPublished: true,
        liveResolvedTuple,
      });
      if (outMeta) {
        outMeta.epoch = liveEpoch;
        outMeta.liveResolvedTuple = liveResolvedTuple;
      }
      return adapter;
    }
    if (
      curPub &&
      curPub.adapter === adapter &&
      curPub.key === expectedBindingKey &&
      globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ === adapter
    ) {
      validateLiveOwnerAndBindingSync({
        ...ctx,
        adapter,
        expectedHost,
        expectedBindingKey,
        expectedEpoch: liveEpoch,
        expectAlreadyPublished: true,
        liveResolvedTuple,
      });
      if (outMeta) {
        outMeta.epoch = liveEpoch;
        outMeta.liveResolvedTuple = liveResolvedTuple;
      }
      return adapter;
    }
    const nextEpoch = liveEpoch + 1;
    ownerHostByAdapter.set(adapter, expectedHost);
    publishedByHost.set(expectedHost, {
      key: expectedBindingKey,
      tuple: parseStrictFiveTuple(expectedBindingKey, { requireMode: true }),
      adapter,
    });
    hostPublishEpoch.set(expectedHost, nextEpoch);
    globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ = adapter;
    try {
      if (typeof globalThis.dispatchEvent === 'function' && typeof globalThis.CustomEvent === 'function') {
        globalThis.dispatchEvent(new globalThis.CustomEvent('bunki-shared-study-adapter-ready', { detail: { adapter } }));
      }
    } catch { /* best-effort observer notification */ }
    // Synchronous post-dispatch re-check & retraction (ZERO awaits): catches any observer
    // that disposed `adapter` or switched `bunkiSharedStudyHost` synchronously during the event!
    try {
      validateLiveOwnerAndBindingSync({
        ...ctx,
        adapter,
        expectedHost,
        expectedBindingKey,
        expectedEpoch: nextEpoch,
        expectAlreadyPublished: true,
        liveResolvedTuple,
      });
    } catch (err) {
      retractPublishedAdapter(adapter, expectedHost);
      throw err;
    }
    if (outMeta) {
      outMeta.epoch = nextEpoch;
      outMeta.liveResolvedTuple = liveResolvedTuple;
    }
    return adapter;
  }

  // Preview publication path with identical synchronous post-dispatch retraction fence!
  // Note: `previewRuntimeAdapter` is NOT set here — it is published ONLY AFTER the preview lock
  // exits and final synchronous post-lock validation succeeds so concurrent callers during
  // `dispatchEvent` ALWAYS await `previewRuntime` instead of reading an unverified cache slot!
  validatePreviewAdapterSync(adapter, { expectGlobal: false });
  globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ = adapter;
  try {
    if (typeof globalThis.dispatchEvent === 'function' && typeof globalThis.CustomEvent === 'function') {
      globalThis.dispatchEvent(new globalThis.CustomEvent('bunki-shared-study-adapter-ready', { detail: { adapter } }));
    }
  } catch { /* best-effort observer notification */ }
  try {
    validatePreviewAdapterSync(adapter, { expectGlobal: true });
  } catch (err) {
    retractPublishedAdapter(adapter, null);
    throw err;
  }
  return adapter;
}

/** Only expose the content pins used to build this particular adapter. */
export function sharedPresentationBinding(adapter) {
  const binding = presentationBindings.get(adapter);
  if (!binding) throw Error('shared-host-frame-binding-required');
  return structuredClone(binding);
}

/** The product shell supplies an authenticated identity/storage/transport binding.
 * Existing Bunki schedules cannot be guessed into that binding. */
export function sharedStudyRuntime() {
  const host = globalThis.bunkiSharedStudyHost;
  const preview = isPreviewQueryActive();
  if (!host && !preview) return Promise.reject(Error('shared-profile-not-bound'));

  if (host) {
    if (hasWildcardField(host)) return Promise.reject(Error('shared-host-superseded'));
    const initialHostTuple = bindingIdentityTuple(host);
    const initialDeclaredGen = extractDeclaredGen(host);
    const initialDeclaredRef = nonEmptyNonWildcard(host.pairingRef) ? host.pairingRef : null;
    const initialHostHadGenProp = Object.hasOwn(host, 'generation');
    const requestedKey = initialHostTuple ? JSON.stringify(initialHostTuple) : null;
    const startEpoch = hostPublishEpoch.get(host) || 0;
    const activeMap = getActiveMap(host);

    // Fast path ONLY for hosts synchronously declaring exact binding with no async resolveIdentity.
    if (requestedKey && typeof host.resolveIdentity !== 'function') {
      const active = activeMap.get(requestedKey);
      if (active) {
        return active.promise.then((finished) => {
          try {
            validateLiveOwnerAndBindingSync({
              adapter: finished,
              expectedHost: host,
              expectedBindingKey: requestedKey,
              initialHostTuple,
              initialDeclaredGen,
              initialDeclaredRef,
              initialHostHadGenProp,
              expectedEpoch: hostPublishEpoch.get(host) || 0,
              expectAlreadyPublished: true,
            });
          } catch (err) {
            retractPublishedAdapter(finished, host);
            throw err;
          }
          return finished;
        });
      }
      const curPub = publishedByHost.get(host);
      if (
        curPub &&
        curPub.key === requestedKey &&
        globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ === curPub.adapter &&
        !isAdapterDisposed(curPub.adapter, host)
      ) {
        try {
          validateLiveOwnerAndBindingSync({
            adapter: curPub.adapter,
            expectedHost: host,
            expectedBindingKey: curPub.key,
            initialHostTuple,
            initialDeclaredGen,
            initialDeclaredRef,
            initialHostHadGenProp,
            expectedEpoch: startEpoch,
            expectAlreadyPublished: true,
          });
          return Promise.resolve(curPub.adapter);
        } catch (err) {
          retractPublishedAdapter(curPub.adapter, host);
          return Promise.reject(err);
        }
      }
    }

    return (async () => {
      let initialResolvedTuple = null;
      // Lazy content loader: ONLY invoked when constructing a brand-new adapter (ZERO fetches on reuse!).
      let loadedContentPromise = null;
      const loadNewAdapterDeps = async () => {
        const { content, binding } = await (loadedContentPromise ||= loadSharedContent());
        const { source, grammarAssets, dictionary, counts } = binding;
        return { content, pins: { source, grammarAssets, dictionary, counts } };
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

      let resolvedKey = requestedKey;
      let bindingSource = null;
      let initialBindingTuple = null;
      let initialBindingDeclaredGen = null;
      let adapter = null;
      let reusedPublished = false;
      let reusedEpoch = startEpoch;
      let usedPreparedAdapter = null;
      let ownedBuiltAdapter = null;
      const ownedAttempts = []; // { key, entry, resolve, reject, settled }

      const isHeldByOtherActive = (cand) => {
        if (!cand) return false;
        for (const entry of activeMap.values()) {
          if (entry && entry.adapter === cand && !ownedAttempts.some((a) => a.entry === entry)) {
            return true;
          }
        }
        return false;
      };
      const isUnsharedAttemptAdapter = (cand) =>
        Boolean(cand && publishedByHost.get(host)?.adapter !== cand && !isHeldByOtherActive(cand));
      const disposeUnsharedAttemptCandidate = (cand, { callDispose = false, respectPreparedSlot = false } = {}) => {
        if (!cand || !isUnsharedAttemptAdapter(cand)) return;
        if (respectPreparedSlot && lastPreparedByHost.get(host)?.adapter === cand) return;
        disposedAdapters.add(cand);
        if (cand.backend) disposedAdapters.add(cand.backend);
        if (cand.store) disposedAdapters.add(cand.store);
        if (callDispose && typeof cand.backend?.dispose === 'function') {
          try {
            cand.backend.dispose();
          } catch { /* best-effort cleanup */ }
        }
      };

      const openAttempt = (key, initialAdapter = null) => {
        let resolve;
        let reject;
        const promise = new Promise((res, rej) => {
          resolve = res;
          reject = rej;
        });
        promise.catch(() => {});
        const entry = { key, promise, adapter: initialAdapter };
        const rec = { key, entry, resolve, reject, settled: false };
        ownedAttempts.push(rec);
        activeMap.set(key, entry);
        return rec;
      };

      const closeAttempt = (rec, { ok, value, error }) => {
        if (!rec || rec.settled) return;
        rec.settled = true;
        if (activeMap.get(rec.key) === rec.entry) activeMap.delete(rec.key);
        if (ok) rec.resolve(value);
        else rec.reject(error);
      };

      const closeAllOwnedAttempts = (opts) => {
        for (const rec of ownedAttempts) closeAttempt(rec, opts);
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

      const resolveOrBuildForBinding = async (src) => {
        if (hasWildcardField(src)) throw Error('shared-host-superseded');
        const k = bindingIdentityKey(src);
        const parsedTuple = parseStrictFiveTuple(k, { requireMode: true });
        if (!k || !parsedTuple) throw Error('shared-host-superseded');

        // 1. Live already-published adapter for exact key.
        const curPub = publishedByHost.get(host);
        if (
          curPub &&
          curPub.key === k &&
          globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ === curPub.adapter &&
          !isAdapterDisposed(curPub.adapter, host)
        ) {
          bindingSource = src;
          initialBindingTuple = parsedTuple;
          initialBindingDeclaredGen = extractDeclaredGen(src);
          resolvedKey = k;
          reusedPublished = true;
          reusedEpoch = hostPublishEpoch.get(host) || 0;
          return curPub.adapter;
        }

        // 2. Active in-flight attempt for exact key (ALWAYS checked BEFORE lastPreparedByHost!).
        const existingActive = activeMap.get(k);
        if (existingActive) {
          const finished = await existingActive.promise;
          const livePub = publishedByHost.get(host);
          if (
            finished &&
            !isAdapterDisposed(finished, host) &&
            livePub?.adapter === finished &&
            livePub.key === k &&
            globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ === finished
          ) {
            bindingSource = src;
            initialBindingTuple = parsedTuple;
            initialBindingDeclaredGen = extractDeclaredGen(src);
            resolvedKey = k;
            reusedPublished = true;
            reusedEpoch = hostPublishEpoch.get(host) || 0;
            return finished;
          }
          throw Error('shared-host-superseded');
        }

        // 3. Single live prepared retry slot for exact key (e.g. after transient onReady rejection).
        const lastPrep = lastPreparedByHost.get(host);
        if (lastPrep && lastPrep.key === k && !isAdapterDisposed(lastPrep.adapter, host)) {
          bindingSource = src;
          initialBindingTuple = parsedTuple;
          initialBindingDeclaredGen = extractDeclaredGen(src);
          resolvedKey = k;
          openAttempt(k, lastPrep.adapter);
          usedPreparedAdapter = lastPrep.adapter;
          return lastPrep.adapter;
        }
        if (lastPrep && isAdapterDisposed(lastPrep.adapter, host)) {
          lastPreparedByHost.delete(host);
        }

        // 4. Construct brand-new adapter and register immutable ownership proof.
        const attemptRec = openAttempt(k, null);
        try {
          const { content, pins } = await loadNewAdapterDeps();
          const raw = await createBunkiStudyAdapter({ ...src, content });
          const enriched = enrichAdapterBindingFields(raw, src);
          const built = await prepare(enriched, pins);
          const ownership = Object.freeze({
            host,
            bindingSource: src,
            verifiedTuple: parsedTuple,
            key: k,
          });
          adapterOwnership.set(built, ownership);
          attemptRec.entry.adapter = built;
          ownedBuiltAdapter = built;
          bindingSource = src;
          initialBindingTuple = parsedTuple;
          initialBindingDeclaredGen = extractDeclaredGen(src);
          resolvedKey = k;
          return built;
        } catch (buildErr) {
          // Immediately settle & remove THIS key's attempt so a fallback retry (e.g. fresh -> open)
          // inside the same host.withAdapter never leaves any joiner hanging!
          closeAttempt(attemptRec, { ok: false, error: buildErr });
          throw buildErr;
        }
      };

      let finalError = null;
      let succeeded = false;
      let earlyResolveFailed = false;
      try {
        if (typeof host.resolveIdentity === 'function') {
          const initRes = await host.resolveIdentity().catch(() => null);
          if (
            !initRes ||
            typeof initRes !== 'object' ||
            hasWildcardField({ identity: initRes, generation: initRes.generation, pairingRef: initRes.pairingRef })
          ) {
            earlyResolveFailed = true;
            throw Error('shared-host-superseded');
          }
          initialResolvedTuple = bindingIdentityTuple({ identity: initRes, generation: initRes.generation });
          if (!initialResolvedTuple) {
            earlyResolveFailed = true;
            throw Error('shared-host-superseded');
          }
        }
        if (typeof host.withAdapter === 'function') {
          let prepared = null;
          let callbackInvoked = false;
          try {
            adapter = await host.withAdapter(async (hostBinding) => {
              callbackInvoked = true;
              const res = await resolveOrBuildForBinding(hostBinding);
              prepared = res;
              return res;
            });
          } catch (err) {
            // Clear retry slot on withAdapter failure and dispose ONLY unshared adapters owned by THIS attempt.
            lastPreparedByHost.delete(host);
            disposeUnsharedAttemptCandidate(usedPreparedAdapter, { callDispose: false });
            disposeUnsharedAttemptCandidate(ownedBuiltAdapter, { callDispose: true });
            throw err;
          }

          if (!adapter || isAdapterDisposed(adapter, host)) {
            throw Error('shared-host-superseded');
          }

          if (!callbackInvoked) {
            // Memoized recovery: REQUIRE immutable ownership proof matching THIS exact host
            // AND live `owner.bindingSource` still matching all 5 fields of `owner.verifiedTuple`!
            const owner = adapterOwnership.get(adapter);
            if (!owner || owner.host !== host) {
              retractPublishedAdapter(adapter, host);
              throw Error('shared-host-superseded');
            }
            const liveOwnerTuple = owner.bindingSource
              ? parseStrictFiveTuple(bindingIdentityTuple(owner.bindingSource), {
                  requireMode: true,
                  requireGeneration: owner.verifiedTuple[3] !== null,
                })
              : null;
            if (!liveOwnerTuple || !tuplesEqualAllFive(liveOwnerTuple, owner.verifiedTuple)) {
              retractPublishedAdapter(adapter, host);
              throw Error('shared-host-superseded');
            }
            bindingSource = owner.bindingSource;
            initialBindingTuple = owner.verifiedTuple;
            initialBindingDeclaredGen = owner.verifiedTuple[3];
            resolvedKey = owner.key;

            // Memoized callback-skipped joiner MUST await any active attempt for `owner.key`
            // BEFORE caching or invoking `onReady`!
            const existingActive = activeMap.get(resolvedKey);
            if (existingActive) {
              const finished = await existingActive.promise;
              const livePub = publishedByHost.get(host);
              if (
                finished &&
                !isAdapterDisposed(finished, host) &&
                livePub?.adapter === finished &&
                livePub.key === resolvedKey &&
                globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ === finished
              ) {
                adapter = finished;
                reusedPublished = true;
                reusedEpoch = hostPublishEpoch.get(host) || 0;
              } else {
                throw Error('shared-host-superseded');
              }
            } else {
              const curPub = publishedByHost.get(host);
              if (
                curPub &&
                curPub.adapter === adapter &&
                curPub.key === resolvedKey &&
                globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ === adapter
              ) {
                reusedPublished = true;
                reusedEpoch = hostPublishEpoch.get(host) || 0;
              } else {
                // Claim active slot for this memoized retry so concurrent joiners wait on us!
                openAttempt(resolvedKey, adapter);
              }
            }
          } else {
            // Paired host guarded facade must wrap the exact prepared store & catalog.
            if (prepared && adapter !== prepared) {
              if (adapter?.catalog !== prepared.catalog || adapter.store !== prepared.store) {
                throw Error('shared-host-frame-binding-required');
              }
              const preparedPins = presentationBindings.get(prepared);
              if (preparedPins) presentationBindings.set(adapter, preparedPins);
              facadeBackingAdapter.set(adapter, prepared);
              const preparedOwner = adapterOwnership.get(prepared);
              if (preparedOwner) adapterOwnership.set(adapter, preparedOwner);
            }
          }

          if (!parseStrictFiveTuple(resolvedKey, { requireMode: true })) {
            throw Error('shared-host-superseded');
          }
          // Cache single prepared retry slot ONLY AFTER host.withAdapter resolves cleanly!
          const cacheable = prepared || adapter;
          if (!reusedPublished && !isAdapterDisposed(adapter, host) && !isAdapterDisposed(cacheable, host)) {
            lastPreparedByHost.set(host, {
              host,
              bindingSource,
              verifiedTuple: initialBindingTuple,
              key: resolvedKey,
              adapter: cacheable,
            });
          }
        } else {
          adapter = await resolveOrBuildForBinding(host);
          if (!adapter || isAdapterDisposed(adapter, host)) {
            throw Error('shared-host-superseded');
          }
          if (!reusedPublished) {
            lastPreparedByHost.set(host, {
              host,
              bindingSource: host,
              verifiedTuple: initialBindingTuple,
              key: resolvedKey,
              adapter,
            });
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
          validateLiveOwnerAndBindingSync({
            ...validationCtx(),
            adapter,
            expectedHost: host,
            expectedBindingKey: resolvedKey,
            expectedEpoch: reusedEpoch,
            expectAlreadyPublished: true,
            liveResolvedTuple,
          });
          closeAllOwnedAttempts({ ok: true, value: adapter });
          succeeded = true;
          return adapter;
        }

        if (globalThis.bunkiSharedStudyHost !== host || isAdapterDisposed(adapter, host)) {
          throw Error('shared-host-superseded');
        }
        if (typeof host.onReady === 'function') await host.onReady(adapter);
        const pubMeta = {};
        await publishAdapter(adapter, host, resolvedKey, startEpoch, validationCtx(), pubMeta);
        // Final synchronous fence in the exact continuation that resolves joiners and returns
        // (catches any microtask queued by a ready-event observer before this continuation ran!).
        try {
          validateLiveOwnerAndBindingSync({
            ...validationCtx(),
            adapter,
            expectedHost: host,
            expectedBindingKey: resolvedKey,
            expectedEpoch: pubMeta.epoch ?? (hostPublishEpoch.get(host) || 0),
            expectAlreadyPublished: true,
            liveResolvedTuple: pubMeta.liveResolvedTuple,
          });
        } catch (err) {
          retractPublishedAdapter(adapter, host);
          throw err;
        }

        // Clear prepared retry slot only after publication + post-dispatch retraction fence passed!
        if (lastPreparedByHost.get(host)?.key === resolvedKey) {
          lastPreparedByHost.delete(host);
        }
        closeAllOwnedAttempts({ ok: true, value: adapter });
        succeeded = true;
        return adapter;
      } catch (err) {
        finalError = err;
        // Retract any invalid/disposed/mutated global publication OWNED by `host` on rejection!
        const livePubOnErr = publishedByHost.get(host);
        if (
          livePubOnErr &&
          (earlyResolveFailed ||
            livePubOnErr.adapter === adapter ||
            !validateRuntimeAdapterOwnership(livePubOnErr.adapter, host) ||
            isAdapterDisposed(livePubOnErr.adapter, host))
        ) {
          retractPublishedAdapter(livePubOnErr.adapter, host);
        }
        if (adapter && (!validateRuntimeAdapterOwnership(adapter, host) || isAdapterDisposed(adapter, host))) {
          if (lastPreparedByHost.get(host)?.adapter === adapter) lastPreparedByHost.delete(host);
          retractPublishedAdapter(adapter, host);
        }
        disposeUnsharedAttemptCandidate(usedPreparedAdapter, { callDispose: false, respectPreparedSlot: true });
        disposeUnsharedAttemptCandidate(ownedBuiltAdapter, { callDispose: true, respectPreparedSlot: true });
        closeAllOwnedAttempts({ ok: false, error: err });
        throw err;
      } finally {
        if (!succeeded) {
          for (const rec of ownedAttempts) {
            if (!rec.settled && rec.entry.adapter) {
              disposeUnsharedAttemptCandidate(rec.entry.adapter, { callDispose: false, respectPreparedSlot: true });
            }
          }
          closeAllOwnedAttempts({ ok: false, error: finalError || Error('shared-host-superseded') });
        }
      }
    })();
  }

  // Preview runtime path: hold preview flight pending through lock exit + final synchronous
  // post-dispatch validation; NEVER expose `previewRuntimeAdapter` during `dispatchEvent`!
  if (previewRuntime) {
    if (previewRuntimeAdapter) {
      try {
        validatePreviewAdapterSync(previewRuntimeAdapter, { expectGlobal: true });
        return Promise.resolve(previewRuntimeAdapter).then((ad) => {
          try {
            validatePreviewAdapterSync(ad, { expectGlobal: true });
            return ad;
          } catch (err) {
            retractPublishedAdapter(ad, null);
            throw err;
          }
        });
      } catch {
        retractPublishedAdapter(previewRuntimeAdapter, null);
      }
    } else {
      return previewRuntime.then((ad) => {
        try {
          validatePreviewAdapterSync(ad, { expectGlobal: true });
          return ad;
        } catch (err) {
          retractPublishedAdapter(ad, null);
          throw err;
        }
      });
    }
  }
  const runPreview = (async () => {
    const { content, binding } = await loadSharedContent();
    const { source, grammarAssets, dictionary, counts } = binding;
    const pins = { source, grammarAssets, dictionary, counts };
    const prepare = async (rawAdapter) => {
      let prepared = attachSharedStudyAudioPreparation({ adapter: rawAdapter, binding: pins });
      prepared = trackAdapterDisposal(prepared);
      presentationBindings.set(prepared, pins);
      return prepared;
    };
    // Deliberately isolated preview, never a migration or a production authority.
    if (!globalThis.navigator?.locks) throw Error('shared-preview-profile-lock-required');
    const published = await navigator.locks.request('bunki-shared-study-preview-profile-v1', async () => {
      const key = 'bunki-shared-study:preview-install:v1';
      const existing = localStorage.getItem(key);
      const installation = existing || `test-bunki-${crypto.randomUUID()}`;
      const identity = { learner: PREVIEW_LEARNER, environment: PREVIEW_ENV, installation, mode: existing ? 'open' : 'fresh' };
      const storage = createSharedStudyStorage({ databaseName: 'bunki-shared-study-preview-v1' });
      const presentation = globalThis.matchMedia?.('(max-width: 600px)')?.matches ? 'phone' : 'desktop';
      const raw = await createBunkiStudyAdapter({
        content,
        storage,
        identity,
        presentation,
        initialize: async ({ store }) => {
          if (existing) return;
          if (
            store.scope.learner !== PREVIEW_LEARNER ||
            store.scope.environment !== PREVIEW_ENV ||
            !store.scope.installation.startsWith('test-bunki-')
          ) {
            throw Error('preview-scope-required');
          }
          const ts = Date.now();
          const event = {
            v: 4,
            id: '@server:1',
            learner: store.scope.learner,
            install: '@server',
            dseq: 1,
            base: 0,
            ts,
            epoch: 0,
            policy: 'nsrs-policy-v1',
            type: 'permit-grant',
            data: {
              install: store.scope.installation,
              permitIds: Array.from({ length: 20 }, (_, i) => `preview-intro-${i + 1}`),
              ...dayBounds(ts, 'Asia/Tokyo'),
            },
          };
          await store.reconcile({ events: [{ seq: 1, rt: ts, authority: 'server', event, bodyHash: payloadHash(event) }], head: 1 });
        },
      });
      if (globalThis.bunkiSharedStudyHost || !isPreviewQueryActive()) {
        throw Error('shared-host-superseded');
      }
      if (!existing) localStorage.setItem(key, installation);
      return publishAdapter(await prepare(raw), null);
    });
    // Final synchronous fence AFTER lock exit (catches any microtask queued during `dispatchEvent`!).
    try {
      validatePreviewAdapterSync(published, { expectGlobal: true });
    } catch (err) {
      retractPublishedAdapter(published, null);
      throw err;
    }
    previewRuntimeAdapter = published;
    return published;
  })().catch((error) => {
    if (previewRuntime === runPreview) {
      previewRuntime = null;
      previewRuntimeAdapter = null;
    }
    throw error;
  });
  previewRuntime = runPreview;
  return previewRuntime;
}
