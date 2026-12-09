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

function isWildcardString(v) {
  return typeof v === 'string' && v.trim() === '*';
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

function bindingIdentityTuple(source) {
  if (!source || hasWildcardField(source)) return null;
  const id = source.identity;
  if (!id || typeof id.environment !== 'string' || !id.environment.trim() ||
      typeof id.learner !== 'string' || !id.learner.trim() ||
      typeof id.installation !== 'string' || !id.installation.trim()) {
    return null;
  }
  const gen =
    typeof id.generation === 'string' && id.generation.trim()
      ? id.generation
      : typeof source.generation === 'string' && source.generation.trim()
        ? source.generation
        : null;
  const mode = typeof id.mode === 'string' && id.mode.trim() ? id.mode : null;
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

function getHostMap(weakMap, host) {
  let map = weakMap.get(host);
  if (!map) {
    map = new Map();
    weakMap.set(host, map);
  }
  return map;
}

async function validateLiveOwnerAndBinding({
  adapter,
  expectedHost = null,
  expectedBindingKey = null,
  initialHostTuple = null,
  initialResolvedTuple = null,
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
  if (hasWildcardField(expectedHost) || hasWildcardField(adapter)) {
    throw Error('shared-host-superseded');
  }
  let expTuple = null;
  try {
    expTuple = expectedBindingKey ? JSON.parse(expectedBindingKey) : null;
  } catch {
    expTuple = null;
  }
  if (!Array.isArray(expTuple) || expTuple.length !== 5 || expTuple.some((v) => isWildcardString(v))) {
    throw Error('shared-host-superseded');
  }
  // If host provides async live identity resolution (e.g. shared-study-boot re-reading live
  // IndexedDB pairing row), validate it right before returning or publishing!
  if (typeof expectedHost.resolveIdentity === 'function') {
    const liveResolved = await expectedHost.resolveIdentity().catch(() => null);
    if (globalThis.bunkiSharedStudyHost !== expectedHost || isAdapterDisposed(adapter, expectedHost)) {
      throw Error('shared-host-superseded');
    }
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
    const liveResolvedTuple = bindingIdentityTuple({
      identity: liveResolved,
      generation: liveResolved.generation,
    });
    if (!liveResolvedTuple) throw Error('shared-host-superseded');
    if (
      liveResolvedTuple[0] !== expTuple[0] ||
      liveResolvedTuple[1] !== expTuple[1] ||
      liveResolvedTuple[2] !== expTuple[2] ||
      liveResolvedTuple[3] !== expTuple[3]
    ) {
      throw Error('shared-host-superseded');
    }
    if (liveResolvedTuple[4] !== null && liveResolvedTuple[4] !== expTuple[4]) {
      throw Error('shared-host-superseded');
    }
    if (initialResolvedTuple) {
      for (let i = 0; i < 5; i += 1) {
        if (initialResolvedTuple[i] !== null && liveResolvedTuple[i] !== initialResolvedTuple[i]) {
          throw Error('shared-host-superseded');
        }
      }
    }
  }
  // Re-check live synchronous host tuple (reject removal or mutation of previously declared
  // fields such as `generation` or `mode` during `onReady`!).
  if (hasWildcardField(expectedHost)) throw Error('shared-host-superseded');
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
    if (
      liveHostTuple[0] !== expTuple[0] ||
      liveHostTuple[1] !== expTuple[1] ||
      liveHostTuple[2] !== expTuple[2] ||
      liveHostTuple[3] !== expTuple[3]
    ) {
      throw Error('shared-host-superseded');
    }
    if (liveHostTuple[4] !== null && liveHostTuple[4] !== expTuple[4]) {
      throw Error('shared-host-superseded');
    }
  }
  // Adapter itself MUST carry exact non-wildcard 5-field match against expTuple!
  const adapterTuple = bindingIdentityTuple(adapter);
  if (
    !adapterTuple ||
    adapterTuple[0] !== expTuple[0] ||
    adapterTuple[1] !== expTuple[1] ||
    adapterTuple[2] !== expTuple[2] ||
    adapterTuple[3] !== expTuple[3] ||
    adapterTuple[4] !== expTuple[4]
  ) {
    throw Error('shared-host-superseded');
  }
  // Enforce publication epoch & active-global agreement on EVERY path (never returning a
  // stale Alice adapter after Bob published on the same host!).
  const liveEpoch = hostPublishEpoch.get(expectedHost) || 0;
  const curPub = publishedByHost.get(expectedHost) || null;
  if (expectAlreadyPublished) {
    if (
      (expectedEpoch !== null && liveEpoch !== expectedEpoch) ||
      !curPub ||
      curPub.adapter !== adapter ||
      curPub.key !== expectedBindingKey ||
      globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ !== adapter
    ) {
      throw Error('shared-host-superseded');
    }
  } else if (expectedEpoch !== null && liveEpoch !== expectedEpoch) {
    if (
      !curPub ||
      curPub.adapter !== adapter ||
      curPub.key !== expectedBindingKey ||
      globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ !== adapter
    ) {
      throw Error('shared-host-superseded');
    }
  }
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
    initialHostTuple = null,
    initialResolvedTuple = null,
  ) => {
    await validateLiveOwnerAndBinding({
      adapter,
      expectedHost,
      expectedBindingKey,
      initialHostTuple,
      initialResolvedTuple,
      expectedEpoch,
      expectAlreadyPublished: false,
    });
    if (expectedHost) {
      const liveEpoch = hostPublishEpoch.get(expectedHost) || 0;
      const curPub = publishedByHost.get(expectedHost) || null;
      if (
        expectedEpoch !== null &&
        liveEpoch !== expectedEpoch &&
        curPub?.adapter === adapter &&
        curPub?.key === expectedBindingKey &&
        globalThis.__BUNKI_ACTIVE_STUDY_ADAPTER__ === adapter
      ) {
        return adapter;
      }
    }
    if (adapter) {
      if (expectedHost) {
        ownerHostByAdapter.set(adapter, expectedHost);
        publishedByHost.set(expectedHost, { key: expectedBindingKey, adapter });
        hostPublishEpoch.set(expectedHost, (hostPublishEpoch.get(expectedHost) || 0) + 1);
      }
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
        return validateLiveOwnerAndBinding({
          adapter: existingPublished.adapter,
          expectedHost: host,
          expectedBindingKey: existingPublished.key,
          initialHostTuple,
          initialResolvedTuple: null,
          expectedEpoch: startEpoch,
          expectAlreadyPublished: true,
        }).then(() => existingPublished.adapter);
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
      const {content,binding}=await loadSharedContent();
      const {source,grammarAssets,dictionary,counts}=binding;
      const pins={source,grammarAssets,dictionary,counts};
      const prepare=async adapter=>{
        let prepared=attachSharedStudyAudioPreparation({adapter,binding:pins});
        if (host?.audioPackConfiguration) {
          const {attachSharedStudyAudioPacks}=await import('./shared-study-audio-packs.mjs');
          prepared=attachSharedStudyAudioPacks({adapter:prepared,binding:pins,configuration:host.audioPackConfiguration});
        }
        prepared=trackAdapterDisposal(prepared);
        presentationBindings.set(prepared,pins);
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
      let ownedBuildPromise = null;
      try {
        if (typeof host.withAdapter==='function') {
          let prepared = null;
          let callbackInvoked = false;
          try {
            adapter=await host.withAdapter(async hostBinding=>{
              callbackInvoked = true;
              if (hasWildcardField(hostBinding)) throw Error('shared-host-superseded');
              const k = bindingIdentityKey(hostBinding);
              if (k) resolvedKey = k;
              const curPub = publishedByHost.get(host);
              if (
                k &&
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
              if (k && preparedMap.has(k)) {
                const cached = preparedMap.get(k);
                if (!isAdapterDisposed(cached, host)) {
                  usedPreparedKey = k;
                  usedPreparedAdapter = cached;
                  prepared = cached;
                  return cached;
                }
                preparedMap.delete(k);
              }
              // Coalesce concurrent callback-only preparations for the SAME exact binding key
              // across the FULL host completion lifecycle so a 2nd concurrent call while the 1st
              // `withAdapter` is still open never fails with `installation-exists`!
              if (k && inFlightPrepMap.has(k)) {
                const shared = await inFlightPrepMap.get(k);
                if (shared && !isAdapterDisposed(shared, host)) {
                  prepared = shared;
                  return shared;
                }
              }
              // NEVER insert into `preparedMap` BEFORE `host.withAdapter` resolves cleanly:
              // if first-sync inside `withAdapter` fails and disposes this adapter, retry MUST
              // create a fresh live adapter rather than reusing a closed one!
              const buildPromise = (async () => {
                const raw = await createBunkiStudyAdapter({...hostBinding,content});
                const enriched =
                  hostBinding?.generation && !raw.generation
                    ? Object.freeze({
                        ...raw,
                        generation: hostBinding.generation,
                        ...(hostBinding.pairingRef ? { pairingRef: hostBinding.pairingRef } : {}),
                      })
                    : raw;
                const built = await prepare(enriched);
                if (k) verifiedKeyByAdapter.set(built, k);
                return built;
              })();
              if (k) {
                ownedInFlightKey = k;
                ownedBuildPromise = buildPromise;
                inFlightPrepMap.set(k, buildPromise);
                buildPromise.catch(() => {
                  if (inFlightPrepMap.get(k) === buildPromise) inFlightPrepMap.delete(k);
                });
              }
              prepared = await buildPromise;
              return prepared;
            });
          } catch (err) {
            // Evict any cached or in-flight prepared adapter supplied to a failed binding attempt!
            if (usedPreparedKey) preparedMap.delete(usedPreparedKey);
            if (usedPreparedAdapter) disposedAdapters.add(usedPreparedAdapter);
            if (ownedInFlightKey && inFlightPrepMap.get(ownedInFlightKey) === ownedBuildPromise) {
              inFlightPrepMap.delete(ownedInFlightKey);
            }
            if (prepared) disposedAdapters.add(prepared);
            throw err;
          }
          // When a memoizing host (e.g. healthy production `shared-study-paired-host`) returns
          // its already-bound adapter without invoking `cb`, recover the full verified 5-field
          // binding key saved on that adapter!
          if (!callbackInvoked && adapter && !isAdapterDisposed(adapter, host)) {
            const knownKey = verifiedKeyByAdapter.get(adapter) || bindingIdentityKey(adapter);
            if (knownKey) resolvedKey = knownKey;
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
          if (!resolvedKey) resolvedKey = verifiedKeyByAdapter.get(adapter) || bindingIdentityKey(adapter);
          // A paired host guards write operations before publishing its adapter.
          // Associate that facade only with the catalog and replica we prepared.
          if (prepared && adapter!==prepared) {
            if (adapter?.catalog!==prepared.catalog || adapter.store!==prepared.store) throw Error('shared-host-frame-binding-required');
            presentationBindings.set(adapter,pins);
            facadeBackingAdapter.set(adapter,prepared);
          }
          if (adapter && resolvedKey) verifiedKeyByAdapter.set(adapter, resolvedKey);
          // Cache live prepared adapter ONLY AFTER `host.withAdapter` resolved cleanly!
          const cacheable = prepared || adapter;
          if (!reusedPublished && resolvedKey && !isAdapterDisposed(adapter, host) && !isAdapterDisposed(cacheable, host)) {
            preparedMap.set(resolvedKey, cacheable);
          }
        } else {
          const k = bindingIdentityKey(host);
          if (k) resolvedKey = k;
          if (k && preparedMap.has(k)) {
            const cached = preparedMap.get(k);
            if (!isAdapterDisposed(cached, host)) {
              adapter = cached;
            } else {
              preparedMap.delete(k);
            }
          }
          if (!adapter) {
            adapter=await prepare(await createBunkiStudyAdapter({...host,content}));
            if (k) verifiedKeyByAdapter.set(adapter, k);
            if (k && !isAdapterDisposed(adapter, host)) preparedMap.set(k, adapter);
          }
        }
        if (reusedPublished) {
          await validateLiveOwnerAndBinding({
            adapter,
            expectedHost: host,
            expectedBindingKey: resolvedKey,
            initialHostTuple,
            initialResolvedTuple,
            expectedEpoch: reusedEpoch,
            expectAlreadyPublished: true,
          });
          return adapter;
        }
        if (globalThis.bunkiSharedStudyHost !== host) throw Error('shared-host-superseded');
        if (typeof host.onReady==='function') await host.onReady(adapter);
        await publishAdapter(adapter, host, resolvedKey, startEpoch, initialHostTuple, initialResolvedTuple);
        // Delete prepared entry ONLY AFTER publishAdapter succeeds!
        if (resolvedKey) preparedMap.delete(resolvedKey);
        publishedByHost.set(host, { key: resolvedKey, adapter });
        return adapter;
      } finally {
        if (ownedInFlightKey && inFlightPrepMap.get(ownedInFlightKey) === ownedBuildPromise) {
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
