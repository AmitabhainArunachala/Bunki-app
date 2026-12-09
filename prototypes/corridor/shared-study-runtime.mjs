import {createBunkiStudyAdapter} from './study-engine-adapter.mjs';
import {attachSharedStudyAudioPreparation} from './shared-study-audio-preparation.mjs';
import {loadSharedContent} from './shared-study-content.mjs';
import {createSharedStudyStorage} from './shared-study-storage.mjs';
import {dayBounds,payloadHash} from './vendor/shared-study-engine/client/engine.mjs';

let previewRuntime=null;
const presentationBindings=new WeakMap();
const preparedByHost=new WeakMap(); // host -> Map<bindingKey, adapter>
const inFlightByHost=new WeakMap(); // host -> { key: string | null, promise: Promise }
const publishedByHost=new WeakMap(); // host -> { key: string | null, adapter: object }

function bindingIdentityKey(source) {
  const id = source?.identity;
  if (!id || typeof id.environment !== 'string' || !id.environment ||
      typeof id.learner !== 'string' || !id.learner ||
      typeof id.installation !== 'string' || !id.installation) {
    return null;
  }
  const gen =
    typeof id.generation === 'string' && id.generation
      ? id.generation
      : typeof source?.generation === 'string' && source.generation
        ? source.generation
        : '*';
  const mode = typeof id.mode === 'string' && id.mode ? id.mode : '*';
  return `${id.environment}|${id.learner}|${id.installation}|${gen}|${mode}`;
}

function isAdapterDisposed(adapter, host = null) {
  if (!adapter) return true;
  if (adapter.isDisposed === true || adapter.disposed === true) return true;
  if (adapter.backend?.isDisposed === true || adapter.backend?.disposed === true) return true;
  if (adapter.store?.isDisposed === true || adapter.store?.disposed === true) return true;
  const hostStatus = typeof host?.status === 'function' ? host.status() : null;
  if (hostStatus && (hostStatus.ended === true || Boolean(hostStatus.closed))) return true;
  return false;
}

function getHostPreparedMap(host) {
  let map = preparedByHost.get(host);
  if (!map) {
    map = new Map();
    preparedByHost.set(host, map);
  }
  return map;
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

  const publishAdapter = (adapter, expectedHost = null, expectedBindingKey = null) => {
    if (expectedHost && globalThis.bunkiSharedStudyHost !== expectedHost) {
      throw Error('shared-host-superseded');
    }
    if (expectedHost && expectedBindingKey) {
      const liveKey = bindingIdentityKey(expectedHost);
      if (liveKey && liveKey !== expectedBindingKey) {
        const [e1, l1, i1, g1] = liveKey.split('|');
        const [e2, l2, i2, g2] = expectedBindingKey.split('|');
        if (e1 !== e2 || l1 !== l2 || i1 !== i2 || (g1 !== '*' && g2 !== '*' && g1 !== g2)) {
          throw Error('shared-host-superseded');
        }
      }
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
    const requestedKey = bindingIdentityKey(host);
    // Only coalesce in-flight or reuse published adapters BEFORE entering `withAdapter`
    // when the host synchronously declares its exact verified binding identity! Callback-only
    // hosts (requestedKey === null) MUST resolve their current binding inside `withAdapter`.
    if (requestedKey) {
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
        return Promise.resolve(existingPublished.adapter);
      }
    }
    const hostRun = (async () => {
      const {content,binding}=await loadSharedContent();
      const {source,grammarAssets,dictionary,counts}=binding;
      const pins={source,grammarAssets,dictionary,counts};
      const prepare=async adapter=>{
        let prepared=attachSharedStudyAudioPreparation({adapter,binding:pins});
        if (host?.audioPackConfiguration) {
          const {attachSharedStudyAudioPacks}=await import('./shared-study-audio-packs.mjs');
          prepared=attachSharedStudyAudioPacks({adapter:prepared,binding:pins,configuration:host.audioPackConfiguration});
        }
        presentationBindings.set(prepared,pins);
        return prepared;
      };
      const preparedMap = getHostPreparedMap(host);
      let resolvedKey = requestedKey;
      let adapter;
      let reusedPublished = false;
      if (typeof host.withAdapter==='function') {
        let prepared = null;
        adapter=await host.withAdapter(async hostBinding=>{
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
            prepared = curPub.adapter;
            return curPub.adapter;
          }
          if (k && preparedMap.has(k)) {
            const cached = preparedMap.get(k);
            if (!isAdapterDisposed(cached, host)) {
              prepared = cached;
              return cached;
            }
            preparedMap.delete(k);
          }
          // NEVER insert into `preparedMap` BEFORE `host.withAdapter` resolves cleanly:
          // if first-sync inside `withAdapter` fails and disposes this adapter, retry MUST
          // create a fresh live adapter rather than reusing a closed one!
          prepared=await prepare(await createBunkiStudyAdapter({...hostBinding,content}));
          return prepared;
        });
        if (!resolvedKey) resolvedKey = bindingIdentityKey(adapter);
        // A paired host guards write operations before publishing its adapter.
        // Associate that facade only with the catalog and replica we prepared.
        if (prepared && adapter!==prepared) {
          if (adapter?.catalog!==prepared.catalog || adapter.store!==prepared.store) throw Error('shared-host-frame-binding-required');
          presentationBindings.set(adapter,pins);
        }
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
          if (k && !isAdapterDisposed(adapter, host)) preparedMap.set(k, adapter);
        }
      }
      if (reusedPublished) return adapter;
      if (globalThis.bunkiSharedStudyHost !== host) throw Error('shared-host-superseded');
      if (typeof host.onReady==='function') await host.onReady(adapter);
      publishAdapter(adapter, host, resolvedKey);
      // Delete prepared entry ONLY AFTER publishAdapter succeeds!
      if (resolvedKey) preparedMap.delete(resolvedKey);
      publishedByHost.set(host, { key: resolvedKey, adapter });
      return adapter;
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
