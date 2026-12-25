import {dayBounds,newCardLimit,payloadHash} from './vendor/shared-study-engine/client/engine.mjs';

/** The record of a device that is paired with nothing. */
export const PREVIEW_SCOPE='test-bunki-shared-preview';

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
