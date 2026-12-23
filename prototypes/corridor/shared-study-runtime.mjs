import {createBunkiStudyAdapter} from './study-engine-adapter.mjs';
import {attachSharedStudyAudioPreparation} from './shared-study-audio-preparation.mjs';
import {loadSharedContent} from './shared-study-content.mjs';
import {createContentHistory} from './shared-study-content-history.mjs';
import {createSharedStudyStorage} from './shared-study-storage.mjs';
import {dayBounds,newCardLimit,payloadHash} from './vendor/shared-study-engine/client/engine.mjs';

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

const PREVIEW_SCOPE='test-bunki-shared-preview',PREVIEW_LOCK='bunki-shared-study-preview-profile-v1';
/** The unpaired trial's new cards for the study day `now` falls in. It was one grant at the first install, so from the
 * second day on the room offered nothing at all. This tops the day up to the engine's own limit and is safe to ask for
 * again: a day already filled gets nothing more. The day is the engine's (dayBounds), because the engine refuses a grant
 * for any other. Only this device's own trial record may be given cards here; a paired record's come from its server. */
export async function grantPreviewDay(store,{now=Date.now}={}) {
  const scope=store?.scope;
  if (scope?.learner!==PREVIEW_SCOPE||scope.environment!==PREVIEW_SCOPE||!String(scope.installation).startsWith('test-bunki-')) throw Error('preview-scope-required');
  const state=await store.readState(),p=state.projection;
  if (state.head!==state.appliedSeq||p.error||p.updateRequired) throw Error('preview-replay-blocked');
  // the record's own clock never runs backwards, so a device whose clock was set back still gets a grant the engine takes
  const rows=Object.values(state.canonical),ts=Math.max(now(),0,...rows.map(row=>row.rt)),settings={...p.settings};
  for (const row of p.pendingSettings) if (row.effectiveAt<=ts) settings[row.key]=row.value;
  const bounds=dayBounds(ts,settings.learnerTimezone);
  const granted=p.permitGrants.filter(g=>g.startsAt<bounds.endsAt&&g.endsAt>bounds.startsAt).reduce((sum,g)=>sum+g.count,0);
  const count=Math.max(0,newCardLimit(settings,ts)-granted);
  if (!count) return {kind:'already-granted',count:0};
  const dseq=Math.max(0,...rows.filter(row=>row.event.install==='@server').map(row=>row.event.dseq))+1;
  const event={v:4,id:`@server:${dseq}`,learner:scope.learner,install:'@server',dseq,base:state.appliedSeq,ts,epoch:state.epoch,policy:'nsrs-policy-v1',type:'permit-grant',
    data:{install:scope.installation,permitIds:Array.from({length:count},(_,i)=>`preview-intro-${bounds.day}-${granted+i+1}`),...bounds}};
  const seq=state.head+1;
  await store.reconcile({events:[{seq,rt:ts,authority:'server',event,bodyHash:payloadHash(event)}],head:seq});
  if ((await store.readProjection()).outcomes[event.id]?.status!=='applied') throw Error('preview-grant-refused');
  return {kind:'granted',count};
}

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
      const key='bunki-shared-study:preview-install:v1';
      const existing=localStorage.getItem(key),installation=existing||`test-bunki-${crypto.randomUUID()}`;
      const identity={learner:PREVIEW_SCOPE,environment:PREVIEW_SCOPE,installation,mode:existing?'open':'fresh'};
      const storage=createSharedStudyStorage({databaseName:'bunki-shared-study-preview-v1'});
      const presentation=globalThis.matchMedia?.('(max-width: 600px)')?.matches?'phone':'desktop';
      // the day's cards on every opening, and again when the room asks (a page left open past midnight, a raised limit)
      const adapter=await openAdapter({content,storage,identity,presentation,canRequestNewCards:true,
        transport:{reserveNewPermits:({store})=>navigator.locks.request(PREVIEW_LOCK,()=>grantPreviewDay(store))},
        initialize:({store})=>grantPreviewDay(store)});
      if (!existing) localStorage.setItem(key,installation);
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
