import {dayBounds,newCardLimit,payloadHash} from './vendor/shared-study-engine/client/engine.mjs';

/** The record of a device that is paired with nothing. */
export const PREVIEW_SCOPE='test-bunki-shared-preview';

const NAMED='bunki-shared-study:preview-install:v1',BEGUN='bunki-shared-study:preview-install:begun';

/** The names under which this device's own database holds trial records. Nothing is made here: a database that is not there
 * stays away, another learner's record is left out, and a browser that cannot say gives none. */
async function heldNames(databases,databaseName) {
  try {
    if (!(await databases.databases()).some(({name})=>name===databaseName)) return [];
    const answer=request=>new Promise((resolve,reject)=>{ request.onsuccess=()=>resolve(request.result); request.onerror=request.onblocked=()=>reject(Error('preview-names-unread')); });
    const database=await answer(databases.open(databaseName));
    try {
      const keys=await answer(database.transaction('replicas','readonly').objectStore('replicas').getAllKeys());
      return keys.map(key=>JSON.parse(key)).filter(([environment,learner,installation])=>environment===PREVIEW_SCOPE&&learner===PREVIEW_SCOPE&&String(installation).startsWith('test-bunki-')).map(row=>row[2]);
    } finally { database.close(); }
  } catch { return []; }
}

/** The name of this device's own record, and whether that record is there. The name used to be written after the record was
 * made, and a browser may write it to the disk seconds later than the record: a first visit cut off in between left the
 * answers under a name nobody knew. Now the name is written first, and a device that lost it gets its record back when
 * its database holds exactly one. Of several, none is taken by guess and all of them stay. `keep` is for the opened record. */
export async function ownInstallation({storage,databaseName,names,databases}) {
  const keep=installation=>{ if (names.getItem(NAMED)===installation) return; names.setItem(NAMED,installation); names.removeItem(BEGUN); };
  const named=names.getItem(NAMED);
  if (named) return {installation:named,existing:true,keep};
  const begun=names.getItem(BEGUN);
  if (begun&&await storage.read({environment:PREVIEW_SCOPE,learner:PREVIEW_SCOPE,installation:begun})) return {installation:begun,existing:true,keep};
  const held=await heldNames(databases,databaseName);
  if (held.length===1) return {installation:held[0],existing:true,keep};
  const installation=begun||`test-bunki-${crypto.randomUUID()}`;
  names.setItem(BEGUN,installation);
  return {installation,existing:false,keep};
}

/** The unpaired trial's own record, and no other learner's. */
function requireTrial(scope) {
  if (scope?.learner!==PREVIEW_SCOPE||scope.environment!==PREVIEW_SCOPE||!String(scope.installation).startsWith('test-bunki-')) throw Error('preview-scope-required');
}

/** The record as it stands, when the engine can go on with it. */
async function readRecord(store) {
  const state=await store.readState();
  if (state.head!==state.appliedSeq||state.projection.error||state.projection.updateRequired) throw Error('preview-replay-blocked');
  return state;
}

/** The record's own answers and changes, settled in the order they were made. A paired record's server does this; nobody
 * does it for this one, and the engine counts a day's cards from settled changes only, so a raised limit that stayed
 * pending had its cards refused. Each is received at the time it was made: at the present time, a change "from tomorrow"
 * would move on by a day at every opening. Where several waited together (settleAsSaved could not run), a new time zone
 * is received with the last answer: the answers after it were still judged by the old zone's day. */
async function settleOwn(store,state) {
  const own=Object.values(state.local).sort((a,b)=>a.event.dseq-b.event.dseq);
  if (!own.length) return state;
  const last=Math.max(...own.map(row=>row.event.ts));
  let seq=state.head,rt=Math.max(0,...Object.values(state.canonical).map(row=>row.rt));
  const events=own.map(({event,bodyHash})=>{
    rt=Math.max(rt,event.type==='settings'&&event.data.key==='learnerTimezone'?last:event.ts);
    return {seq:++seq,rt,authority:'device',event,bodyHash};
  });
  await store.reconcile({events,head:seq});
  return store.readState();
}

/** Settles each of the record's own changes as it is saved. While one waits, the engine judges it again at the time of
 * every later save: an answer given before midnight was judged after it by a new zone's day and refused as not due, and
 * its card was offered again. What cannot be settled now (a full device) waits for the next save or the next opening.
 * `locked(run)` is the page's one lock: settling and granting both number the record's next rows. */
export function settleAsSaved(store,locked) {
  requireTrial(store?.scope);
  return store.subscribe(committed=>{
    if (committed&&!Object.keys(committed.state.local).length) return;
    void Promise.resolve(locked(async()=>settleOwn(store,await readRecord(store)))).catch(()=>{});
  });
}

/** The room of a device that gives itself the day's cards: it needs no connection for them. The engine's own watch asks
 * here when the study day ends and when the page is shown again, never under a turned card (client/app/local-budget.mjs). */
export function givesOwnDay(connected,grant) {
  return Object.freeze({...connected,async refreshLocalDayBudget() {
    const result=await grant();
    if (result?.kind==='granted') await connected.refresh();
    return result;
  }});
}

/** The unpaired trial's new cards for the study day `now` falls in. It was one grant at the first install, so from the
 * second day on the room offered nothing at all. This tops the day up to the engine's own limit and is safe to ask for
 * again: a day already filled gets nothing more. The day is the engine's (dayBounds), because the engine refuses a grant
 * for any other. Only this device's own trial record may be given cards here; a paired record's come from its server. */
export async function grantPreviewDay(store,{now=Date.now}={}) {
  const scope=store?.scope;
  requireTrial(scope);
  const state=await settleOwn(store,await readRecord(store)),p=state.projection;
  // the record's own clock never runs backwards, so a device whose clock was set back still gets a grant the engine takes
  const rows=Object.values(state.canonical),ts=Math.max(now(),0,...rows.map(row=>row.rt)),settings={...p.settings};
  for (const row of p.pendingSettings) if (row.effectiveAt<=ts) settings[row.key]=row.value;
  const bounds=dayBounds(ts,settings.learnerTimezone);
  const granted=p.permitGrants.filter(g=>g.startsAt<bounds.endsAt&&g.endsAt>bounds.startsAt).reduce((sum,g)=>sum+g.count,0);
  const count=Math.max(0,newCardLimit(settings,ts)-granted);
  if (!count) return {kind:'already-granted',count:0};
  // a day's cards are numbered from the names that are free: two zones can have the same date without an hour in common
  const permitIds=[];
  for (let n=1;permitIds.length<count;n+=1) { const id=`preview-intro-${bounds.day}-${n}`; if (!p.permits[id]) permitIds.push(id); }
  const dseq=Math.max(0,...rows.filter(row=>row.event.install==='@server').map(row=>row.event.dseq))+1;
  const event={v:4,id:`@server:${dseq}`,learner:scope.learner,install:'@server',dseq,base:state.appliedSeq,ts,epoch:state.epoch,policy:'nsrs-policy-v1',type:'permit-grant',
    data:{install:scope.installation,permitIds,...bounds}};
  const seq=state.head+1;
  await store.reconcile({events:[{seq,rt:ts,authority:'server',event,bodyHash:payloadHash(event)}],head:seq});
  if ((await store.readProjection()).outcomes[event.id]?.status!=='applied') throw Error('preview-grant-refused');
  return {kind:'granted',count};
}

/** The same, as the record opens. A record that exists opens even when the day's cards cannot be given (a full device, a
 * stopped replay): its cards and answers are there, and the room asks again. A first opening has nothing else to show, so
 * it says so, and a record that is not this trial's is never opened as one. */
export async function grantOnOpening(store,{existing=false}={}) {
  try { return await grantPreviewDay(store); }
  catch (error) { if (!existing||error?.message==='preview-scope-required') throw error; return {kind:'not-granted',count:0}; }
}

/** A backup can put another record in the place of the one this page has open, from another window or from this one
 * (roomPort in modules/device-copy.mjs). What was answered here after that would be saved under a name nobody opens
 * again. So the open screen ends: `listener` is called once with { code, line: [ja, en] }, and the next opening takes the
 * record that is in place. That can be this one again: an answer saved here at that moment gives it its name back. So the
 * line says no more than is true either way. A window that slept through the change finds it when it is shown again. Gives
 * back a stop. */
export function onRecordReplaced(installation,listener) {
  const heard=[[globalThis,'storage'],[globalThis,'bunki:study-room-replaced'],[globalThis,'pageshow'],[document,'visibilitychange']];
  const stop=()=>{ for (const [target,type] of heard) target.removeEventListener(type,look); };
  function look() {
    const named=localStorage.getItem(NAMED);
    if (!named || named===installation) return;
    stop();
    listener({code:'shared-record-replaced',line:['バックアップの読み込みがあったため、この学習画面を閉じました。もう一度開くと、この端末に今ある学習記録の続きから学べます。',
      'A backup was imported, so this study screen was closed. Opened again, it goes on with the study record that is now on this device.']});
  }
  for (const [target,type] of heard) target.addEventListener(type,look);
  queueMicrotask(look);
  return stop;
}
