import {createBunkiStudyAdapter} from './study-engine-adapter.mjs';
import {attachSharedStudyAudioPreparation} from './shared-study-audio-preparation.mjs';
import {loadSharedContent} from './shared-study-content.mjs';
import {createContentHistory} from './shared-study-content-history.mjs';
import {createSharedStudyStorage} from './shared-study-storage.mjs';
import {PREVIEW_SCOPE,givesOwnDay,grantOnOpening,grantPreviewDay,onRecordReplaced,ownInstallation,settleAsSaved} from './shared-study-preview-day.mjs';

const runtimeByHost=new WeakMap();
let previewRuntime=null;
const presentationBindings=new WeakMap();

function isHostClosed(host) {
  if (!host) return false;
  if (typeof host.closed==='function' && Boolean(host.closed())) return true;
  const st=typeof host.status==='function'?host.status():null;
  return Boolean(st && (st.ended===true || st.closed));
}

/** Open a record against what this device last admitted: a factory delivery adds cards, and the engine asks for that history. */
async function openAdapter(options) {
  let history=null;
  let storage=null; try { storage=globalThis.localStorage??null; } catch { /* blocked storage: the history is rebuilt from the record */ }
  try { history=createContentHistory({content:options.content,identity:options.identity,storage}); } catch { /* the adapter names a faulty binding itself */ }
  const adapter=await createBunkiStudyAdapter({...options,readPreviousRegistry:options.readPreviousRegistry??history?.readPreviousRegistry??null});
  history?.record();
  return adapter;
}

const PREVIEW_LOCK='bunki-shared-study-preview-profile-v1';
export const onTrialReplaced=(adapter,listener)=>onRecordReplaced(adapter.identity.installation,(notice)=>{ previewRuntime=null; listener(notice); });

/** Only expose the content pins used to build this particular adapter. */
export function sharedPresentationBinding(adapter) {
  const binding=presentationBindings.get(adapter);
  if (!binding) throw Error('shared-host-frame-binding-required');
  return structuredClone(binding);
}

/** The product shell supplies an authenticated identity/storage/transport binding.
 * Existing Bunki schedules cannot be guessed into that binding. */
export function sharedStudyRuntime({local=false}={}) {
  const host=globalThis.bunkiSharedStudyHost;
  // The SRS Study Room always has a record to open: the bound host's, or this device's own copy.
  const preview=!host && (local===true || new URLSearchParams(globalThis.location?.search||'').get('sharedStudy')==='preview');
  if (!host && !preview) return Promise.reject(Error('shared-profile-not-bound'));
  if (host) {
    if (isHostClosed(host)) { runtimeByHost.delete(host); return Promise.reject(Error('shared-host-superseded')); }
    const existing=runtimeByHost.get(host);
    if (existing) {
      return existing.then(adapter=>{
        if (globalThis.bunkiSharedStudyHost!==host || isHostClosed(host)) {
          if (runtimeByHost.get(host)===existing) runtimeByHost.delete(host);
          throw Error('shared-host-superseded');
        }
        return adapter;
      });
    }
  } else if (previewRuntime) {
    return previewRuntime.then(adapter=>{ if (globalThis.bunkiSharedStudyHost) throw Error('shared-host-superseded'); return adapter; });
  }

  const flight=(async()=>{
    const {content,binding}=await loadSharedContent();
    const {source,grammarAssets,dictionary,counts}=binding, pins={source,grammarAssets,dictionary,counts};
    const prepare=async adapter=>{
      let prepared=attachSharedStudyAudioPreparation({adapter,binding:pins});
      if (host?.audioPackConfiguration) {
        const {attachSharedStudyAudioPacks}=await import('./shared-study-audio-packs.mjs');
        prepared=attachSharedStudyAudioPacks({adapter:prepared,binding:pins,configuration:host.audioPackConfiguration});
      }
      presentationBindings.set(prepared,pins);
      return prepared;
    };
    if (host) {
      if (globalThis.bunkiSharedStudyHost!==host || isHostClosed(host)) throw Error('shared-host-superseded');
      let adapter;
      if (typeof host.withAdapter==='function') {
        let prepared;
        adapter=await host.withAdapter(async hostBinding=>{ prepared=await prepare(await openAdapter({...hostBinding,content})); return prepared; });
        if (prepared && adapter!==prepared) {
          if (adapter?.catalog!==prepared.catalog || adapter.store!==prepared.store) throw Error('shared-host-frame-binding-required');
          presentationBindings.set(adapter,pins);
        }
      } else {
        adapter=await prepare(await openAdapter({...host,content}));
      }
      if (globalThis.bunkiSharedStudyHost!==host || isHostClosed(host)) throw Error('shared-host-superseded');
      if (typeof host.onReady==='function') await host.onReady(adapter);
      if (globalThis.bunkiSharedStudyHost!==host || isHostClosed(host)) throw Error('shared-host-superseded');
      return adapter;
    }
    if (!globalThis.navigator?.locks) throw Error('shared-preview-profile-lock-required');
    return navigator.locks.request(PREVIEW_LOCK,async()=>{
      const databaseName='bunki-shared-study-preview-v1',storage=createSharedStudyStorage({databaseName});
      const {installation,existing,keep}=await ownInstallation({storage,databaseName,names:localStorage,databases:globalThis.indexedDB});
      const identity={learner:PREVIEW_SCOPE,environment:PREVIEW_SCOPE,installation,mode:existing?'open':'fresh'};
      const presentation=globalThis.matchMedia?.('(max-width: 600px)')?.matches?'phone':'desktop';
      const locked=run=>navigator.locks.request(PREVIEW_LOCK,run);
      // the day's cards on every opening, when a page left open meets the next day (also offline), and when the room asks
      const adapter=await openAdapter({content,storage,identity,presentation,canRequestNewCards:true,ownDay:givesOwnDay,
        transport:{reserveNewPermits:({store})=>locked(()=>grantPreviewDay(store))},
        initialize:async({store})=>{ await grantOnOpening(store,{existing}); settleAsSaved(store,locked); }});
      keep(installation);
      if (globalThis.bunkiSharedStudyHost) throw Error('shared-host-superseded');
      return prepare(adapter);
    });
  })().catch(error=>{
    if (host) { if (runtimeByHost.get(host)===flight) runtimeByHost.delete(host); }
    else if (previewRuntime===flight) previewRuntime=null;
    throw error;
  });

  if (host) runtimeByHost.set(host,flight); else previewRuntime=flight;
  return flight;
}
