/** Standalone presentation adapter over the real v4 replica/replay APIs.
 * No scheduler or event store is implemented here. Durability belongs to store.
 */
import {manualCardData} from './manual-cards.mjs';
import {customSessionOptions,selectCustomSession,sessionReviewEvidence} from './study-sessions.mjs';
import {ensureLocalDayBudget} from '../app/local-budget.mjs';
import {canonicalizeLocalPending,localCanonicalFollowUp} from './local-canonical.mjs';
import {contentReady} from './content-ready.mjs';
import {createRestDayEvidenceReader} from './rest-day-evidence.mjs';
import {createProjectionView} from './projection-view.mjs';
import {StoreError, subscribeToCommittedState} from '../store.mjs';
import { canonicalStringify, payloadHash } from '../schema/event.mjs';
import { studyDayAllowance } from '../replay.mjs';
import { servable,nextStep,createScheduler } from '../vendor/engine.js';
import * as fsrsApi from '../vendor/ts-fsrs.mjs';
import {orderBacklogReviews} from './backlog-order.mjs';
import {captureHesitationSample,computeModalityBaseline,evaluateHesitationV2} from './hesitation-v2.mjs';
import {orderNewCardQueue} from './intent-journal.mjs';
const clone = v => structuredClone(v);
const immutable = v => { if (v && typeof v === 'object') { Object.values(v).forEach(immutable); Object.freeze(v); } return v; };

export async function createReplicaBackend({ store, engine, catalog, pin = null, localAuthority = null, reserveNewPermits = null, checkNewPermits = null, getIntentProjection = null, onHesitationSample = null, now = Date.now, uuid = () => crypto.randomUUID() }) {
  let state = await store.readState(), projection = state.projection, disposed = false, lastTs = 0;
  const listeners = new Set(), intents = new Map();
  const attemptTimings = new Map(), permanentAttemptInvalidations = new Map(), inFlightReviewAttempts = new Map(), hesitationSamples = [];
  const readMonotonic = () => (typeof globalThis.performance?.now === 'function' && Number.isFinite(globalThis.performance.now()) ? globalThis.performance.now() : now());
  const trimmedReason = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);
  function clearAttemptTimingState(attemptOrId) {
    const attemptId = typeof attemptOrId === 'string' ? attemptOrId : (typeof attemptOrId?.id === 'string' ? attemptOrId.id : null);
    if (!attemptId) return;
    attemptTimings.delete(attemptId);
    permanentAttemptInvalidations.delete(attemptId);
    if (previewCache?.attemptId === attemptId) previewCache = null;
  }
  function checkRecordedTimingValidity(attemptId, taskKey, recorded) {
    if (!recorded || typeof recorded !== 'object') return null;
    const hasBound =
      Number.isFinite(recorded.firstRevealMs) ||
      Number.isFinite(recorded.firstAnswerMs) ||
      Number.isFinite(recorded.monotonicEndMs);
    const hasExplicitTiming =
      hasBound ||
      Array.isArray(recorded.heartbeats) ||
      (recorded.heartbeatSummary && typeof recorded.heartbeatSummary === 'object');
    if (!hasExplicitTiming || !Number.isFinite(recorded.monotonicStartMs) || !Number.isFinite(recorded.wallStartMs)) {
      return null;
    }
    const firstRevealMs = Number.isFinite(recorded.firstRevealMs) ? recorded.firstRevealMs : null;
    const firstAnswerMs = Number.isFinite(recorded.firstAnswerMs) ? recorded.firstAnswerMs : null;
    const monotonicEndMs = Number.isFinite(recorded.monotonicEndMs) ? recorded.monotonicEndMs : (firstRevealMs ?? firstAnswerMs);
    if (!Number.isFinite(monotonicEndMs)) {
      if (Array.isArray(recorded.heartbeats) && recorded.heartbeats.some(beat => beat && (beat.hidden === true || beat.backgroundSuspended === true))) {
        return { valid: false, invalidReason: 'background-suspend' };
      }
      return null;
    }
    return captureHesitationSample({
      reviewId: attemptId,
      taskKey: taskKey ?? null,
      modality: 'timing-check',
      monotonicStartMs: recorded.monotonicStartMs,
      firstRevealMs,
      firstAnswerMs,
      monotonicEndMs,
      wallStartMs: recorded.wallStartMs,
      firstRevealWallMs: Number.isFinite(recorded.firstRevealWallMs) ? recorded.firstRevealWallMs : (firstRevealMs !== null ? recorded.wallStartMs + Math.max(0, firstRevealMs - recorded.monotonicStartMs) : null),
      firstAnswerWallMs: Number.isFinite(recorded.firstAnswerWallMs) ? recorded.firstAnswerWallMs : (firstAnswerMs !== null ? recorded.wallStartMs + Math.max(0, firstAnswerMs - recorded.monotonicStartMs) : null),
      wallEndMs: Number.isFinite(recorded.wallEndMs) ? recorded.wallEndMs : (Number.isFinite(recorded.firstRevealWallMs) ? recorded.firstRevealWallMs : (Number.isFinite(recorded.firstAnswerWallMs) ? recorded.firstAnswerWallMs : (firstRevealMs !== null || firstAnswerMs !== null ? recorded.wallStartMs + Math.max(0, monotonicEndMs - recorded.monotonicStartMs) : null))),
      visibilityHidden: false,
      backgroundSuspended: false,
      heartbeats: Array.isArray(recorded.heartbeats) ? recorded.heartbeats : null,
      heartbeatSummary: recorded.heartbeatSummary && typeof recorded.heartbeatSummary === 'object' ? recorded.heartbeatSummary : null,
      ...(Number.isFinite(recorded.maxHeartbeatGapMs) && recorded.maxHeartbeatGapMs > 0 ? { maxHeartbeatGapMs: recorded.maxHeartbeatGapMs } : {}),
    });
  }
  function recordHesitationTiming(attemptId, timing) {
    if (typeof attemptId !== 'string' || !attemptId || !timing || typeof timing !== 'object') return;
    const prev = attemptTimings.get(attemptId) ?? {};
    const next = clone(timing);
    const prevPermanent = permanentAttemptInvalidations.get(attemptId) ?? null;
    const prevOverride = trimmedReason(prev.invalidReasonOverride);
    const nextOverride = trimmedReason(next.invalidReasonOverride);
    const prevSummaryReason = trimmedReason(prev.heartbeatSummary?.invalidReason);
    const nextSummaryReason = trimmedReason(next.heartbeatSummary?.invalidReason);
    const resumedAfterInterruption =
      prev.resumedAfterInterruption === true ||
      next.resumedAfterInterruption === true ||
      prevPermanent === 'resumed-after-interruption';
    const visibilityHidden = prev.visibilityHidden === true || next.visibilityHidden === true;
    const backgroundSuspended = prev.backgroundSuspended === true || next.backgroundSuspended === true;
    const explicitNextReason =
      nextOverride ||
      nextSummaryReason ||
      (next.resumedAfterInterruption === true ? 'resumed-after-interruption' : null) ||
      (next.visibilityHidden === true || next.backgroundSuspended === true ? 'background-suspend' : null);
    const permanentReason =
      nextOverride ||
      prevPermanent ||
      prevOverride ||
      nextSummaryReason ||
      prevSummaryReason ||
      explicitNextReason ||
      (prev.resumedAfterInterruption === true ? 'resumed-after-interruption' : null) ||
      (prev.visibilityHidden === true || prev.backgroundSuspended === true ? 'background-suspend' : null);
    const invalidReasonOverride =
      nextOverride ||
      prevOverride ||
      (!nextSummaryReason ? (prevSummaryReason || prevPermanent) : null);
    const merged = {
      ...prev,
      ...next,
      ...(resumedAfterInterruption ? { resumedAfterInterruption: true } : {}),
      ...(visibilityHidden ? { visibilityHidden: true } : {}),
      ...(backgroundSuspended ? { backgroundSuspended: true } : {}),
      ...(invalidReasonOverride ? { invalidReasonOverride } : {}),
    };
    let finalPermanentReason = permanentReason;
    if (!finalPermanentReason) {
      const timingCheck = checkRecordedTimingValidity(attemptId, null, merged);
      if (timingCheck && !timingCheck.valid) {
        finalPermanentReason = trimmedReason(timingCheck.invalidReason) || 'background-suspend';
      }
    }
    if (finalPermanentReason) {
      permanentAttemptInvalidations.set(attemptId, finalPermanentReason);
    }
    attemptTimings.delete(attemptId);
    attemptTimings.set(attemptId, merged);
    if (attemptTimings.size > 256) attemptTimings.delete(attemptTimings.keys().next().value);
  }
  function attemptForegroundValid(attempt) {
    if (!attempt || typeof attempt !== 'object') return true;
    const attemptId = typeof attempt.id === 'string' && attempt.id ? attempt.id : null;
    if (attemptId && permanentAttemptInvalidations.has(attemptId)) return false;
    const recorded = attemptId ? attemptTimings.get(attemptId) : null;
    if (!recorded) return true;
    if (recorded.resumedAfterInterruption === true) return false;
    if (trimmedReason(recorded.invalidReasonOverride)) return false;
    if (recorded.visibilityHidden === true || recorded.backgroundSuspended === true) return false;
    if (trimmedReason(recorded.heartbeatSummary?.invalidReason)) return false;
    const check = checkRecordedTimingValidity(attemptId, attempt.taskKey ?? null, recorded);
    if (check && !check.valid) return false;
    return true;
  }
  function captureScoredHesitationV2(event) {
    if (event?.type !== 'review' || event?.data?.attempt?.mode !== 'scored') return;
    const task = projection.tasks?.[event.data.taskKey];
    const entry = entries.get(event.data.taskKey);
    const modality = task?.contract || entry?.contractId || 'vocabulary.read.v1';
    const attemptId = event.data.attempt?.id;
    const recorded = (attemptId && attemptTimings.get(attemptId)) || null;
    const permanentInvalidReason = (attemptId && permanentAttemptInvalidations.get(attemptId)) || null;
    const thinkMs = Number.isFinite(event.data.attempt?.thinkMs) && event.data.attempt.thinkMs >= 0 ? event.data.attempt.thinkMs : 0;
    const wallEndMs = Number.isFinite(recorded?.wallEndMs) ? recorded.wallEndMs : (Number.isFinite(event.ts) ? event.ts : now());
    const wallStartMs = Number.isFinite(recorded?.wallStartMs) ? recorded.wallStartMs : wallEndMs - thinkMs;
    const monotonicStartMs = Number.isFinite(recorded?.monotonicStartMs) ? recorded.monotonicStartMs : 0;
    const firstRevealMs = Number.isFinite(recorded?.firstRevealMs) ? recorded.firstRevealMs : (Number.isFinite(recorded?.firstAnswerMs) ? null : monotonicStartMs + thinkMs);
    const firstAnswerMs = Number.isFinite(recorded?.firstAnswerMs) ? recorded.firstAnswerMs : null;
    const sampleInput = {
      reviewId: event.id,
      taskKey: event.data.taskKey,
      modality,
      monotonicStartMs,
      firstRevealMs,
      firstAnswerMs,
      monotonicEndMs: Number.isFinite(recorded?.monotonicEndMs) ? recorded.monotonicEndMs : (firstRevealMs ?? firstAnswerMs ?? monotonicStartMs + thinkMs),
      wallStartMs,
      firstRevealWallMs: Number.isFinite(recorded?.firstRevealWallMs) ? recorded.firstRevealWallMs : (firstRevealMs !== null ? wallStartMs + Math.max(0, firstRevealMs - monotonicStartMs) : null),
      firstAnswerWallMs: Number.isFinite(recorded?.firstAnswerWallMs) ? recorded.firstAnswerWallMs : (firstAnswerMs !== null ? wallStartMs + Math.max(0, firstAnswerMs - monotonicStartMs) : null),
      wallEndMs,
      visibilityHidden: recorded?.visibilityHidden === true,
      backgroundSuspended: recorded?.backgroundSuspended === true,
      heartbeats: Array.isArray(recorded?.heartbeats) ? recorded.heartbeats : null,
      heartbeatSummary: recorded?.heartbeatSummary && typeof recorded.heartbeatSummary === 'object' ? recorded.heartbeatSummary : null,
      invalidReasonOverride: trimmedReason(recorded?.invalidReasonOverride),
      ...(Number.isFinite(recorded?.maxHeartbeatGapMs) && recorded.maxHeartbeatGapMs > 0 ? { maxHeartbeatGapMs: recorded.maxHeartbeatGapMs } : {}),
      extra: attemptId ? { attemptId } : null,
    };
    let sample = captureHesitationSample(sampleInput);
    if (sample.valid && permanentInvalidReason) {
      sample = captureHesitationSample({ ...sampleInput, invalidReasonOverride: permanentInvalidReason });
    } else if (sample.valid && event.data.attempt?.foregroundValid === false) {
      sample = captureHesitationSample({ ...sampleInput, visibilityHidden: true });
    }
    const evaluation = evaluateHesitationV2(sample, hesitationSamples);
    hesitationSamples.push(sample);
    if (attemptId) clearAttemptTimingState(attemptId);
    if (typeof onHesitationSample === 'function') {
      try { onHesitationSample({ sample, evaluation }); } catch { /* evidence-only observer */ }
    }
  }
  function readHesitationV2(modality = null) {
    if (typeof modality === 'string' && modality.trim()) {
      return immutable({
        baseline: computeModalityBaseline(hesitationSamples, { modality }),
        samples: hesitationSamples.filter(s => s.modality === modality),
      });
    }
    const modalities = [...new Set(hesitationSamples.map(s => s.modality))];
    return immutable({
      baselines: Object.fromEntries(modalities.map(m => [m, computeModalityBaseline(hesitationSamples, { modality: m })])),
      samples: [...hesitationSamples],
    });
  }
  // Snapshot the host's accepted pin; the first explicit backlog selection
  // validates it through the canonical engine instead of duplicating pin rules.
  const backlogPin=pin===null?null:clone(pin);let backlogScheduler=null;
  function rankedBacklog(ready,at){
    if(!backlogPin)throw new Error('backlog-scheduler-pin-required');
    if(!backlogScheduler){engine.replay([],{pin:backlogPin});backlogScheduler=createScheduler(fsrsApi,backlogPin);}
    const rankable=entry=>!!projection.introductions[entry.taskKey]&&!!projection.tasks[entry.taskKey].card;
    const ranked=orderBacklogReviews(projection,ready.filter(rankable),{scheduler:backlogScheduler,now:()=>at});
    let index=0;
    // New cards and introduced null-card debt retain their exact queue slots.
    return ready.map(entry=>rankable(entry)?ranked[index++]:entry);
  }
  const publicView=createProjectionView();
  const typedIntents = new Map();
  const resumptions = new Map();
  const restDayEvidence=createRestDayEvidenceReader({replayCanonical:canonical=>engine.replay(canonical,{provisional:[]})});
  const readVerifiedRestDays=()=>restDayEvidence(disposed?null:state,{at:now()});
  // Day grants and device canonical receipts share the local sequence. A wake
  // timer must not reserve the same sequence as a newly submitted command.
  let localWrite=Promise.resolve();
  const withLocalWrite=action=>{const result=localWrite.then(action);localWrite=result.catch(()=>{});return result;};
  let canonicalFollowUp=null;
  if(localAuthority){try{canonicalFollowUp=localCanonicalFollowUp(store,{authority:localAuthority,now});}catch{/* the separate receipt step reports a missing authority, as before */}}
  let previewCache = null;
  const entries = new Map(catalog.map(entry => [entry.taskKey, entry]));
  const manualEntries=()=>Object.values(projection.manualCards??{}).map(publicView);
  const catalogEntries=()=>[...catalog,...manualEntries()];
  const refreshManualEntries=()=>{for(const entry of manualEntries())entries.set(entry.taskKey,entry);};
  refreshManualEntries();
  let refreshGeneration=0, refreshedGeneration=0, compatibleGeneration=0, refreshing=false;
  const refreshWaiters=new Set();
  function acceptSnapshot(next) {
    if(next.storageRevision<state.storageRevision)return;
    state=next;projection=next.projection;refreshManualEntries();
    if (permanentAttemptInvalidations.size > 0 && next.projection?.attempts) {
      for (const key of Object.keys(next.projection.attempts)) {
        const split = key.indexOf('|');
        if (split < 0) continue;
        const attemptId = key.slice(split + 1);
        if (permanentAttemptInvalidations.has(attemptId) && !inFlightReviewAttempts.has(attemptId)) {
          clearAttemptTimingState(attemptId);
        }
      }
    }
    for(const fn of listeners){try{fn(publicView(projection));}catch{/* presentation only */}}
  }
  function finishRefreshWaiters(through=Infinity,error=null){
    for(const waiter of refreshWaiters)if(waiter.generation<=through){
      refreshWaiters.delete(waiter);if(error)waiter.reject(error);else waiter.resolve();
    }
  }
  function refreshThrough(generation, requireCompatible=false) {
    if(requireCompatible)compatibleGeneration=Math.max(compatibleGeneration,generation);
    if(disposed||refreshedGeneration>=generation)return Promise.resolve();
    const done=new Promise((resolve,reject)=>refreshWaiters.add({generation,resolve,reject}));
    if(!refreshing){refreshing=true;(async()=>{
      try{
        while(!disposed&&refreshedGeneration<refreshGeneration){
          const readingGeneration=refreshGeneration;
          // Strict recovery requires compatibility of this exact snapshot. An
          // older in-flight ordinary read cannot cover its newer generation.
          const next=await store.readState(compatibleGeneration>refreshedGeneration?{requireCompatible:true}:undefined);
          if(disposed)return;
          refreshedGeneration=readingGeneration;
          acceptSnapshot(next);
          // Complete only callers covered by this read. Newer invalidations
          // continue in the background without holding earlier saves hostage.
          finishRefreshWaiters(readingGeneration);
        }
      }catch(error){compatibleGeneration=0;finishRefreshWaiters(Infinity,error);}
      finally{refreshing=false;if(disposed)finishRefreshWaiters();}
    })();}
    return done;
  }
  const refresh=()=>refreshThrough(++refreshGeneration);
  const stop=subscribeToCommittedState(store,next=>{
    if(disposed)return;
    // Keep a pending fresh or strict recovery read in control of its generation.
    if(!next||refreshing||compatibleGeneration>refreshedGeneration){refresh().catch(()=>{});return;}
    refreshedGeneration=++refreshGeneration;
    acceptSnapshot(next);
    finishRefreshWaiters(refreshedGeneration);
  });
  // Share only calls queued before a read starts. A later status request gets
  // a new read even if an older one is still in flight (including cross-handle writes).
  let queuedStatus=null;
  function status(){
    if(!queuedStatus){const batch={};batch.promise=Promise.resolve().then(()=>{if(queuedStatus===batch)queuedStatus=null;return store.status();});queuedStatus=batch;}
    return queuedStatus.promise.then(clone);
  }
  // Rendering may join an in-flight observation of this projection generation.
  // Explicit status() callers still get the fresh-read behavior above. Never
  // keep a settled observation or share it across a write/refresh invalidation.
  let presentationStatusBatch=null;
  function presentationStatus(){
    if(disposed){presentationStatusBatch=null;return Promise.reject(Error('closed'));}
    const revision=state.storageRevision,generation=refreshGeneration;
    if(!presentationStatusBatch||presentationStatusBatch.revision!==revision||presentationStatusBatch.generation!==generation){
      const batch={revision,generation};
      batch.promise=status().finally(()=>{if(presentationStatusBatch===batch)presentationStatusBatch=null;});
      presentationStatusBatch=batch;
    }
    return presentationStatusBatch.promise.then(clone);
  }
  function command(type, data) {
    lastTs = Math.max(now(), lastTs + 1);
    return immutable({ commandId: uuid(), type, data: clone(data), ts: lastTs });
  }
  async function submitCommand(intent) {
    if (disposed) return { kind: 'failed', reason: 'closed' };
    const body = canonicalStringify(intent), previous = intents.get(intent.commandId);
    if (previous) {
      if (previous.body !== body) return { kind: 'conflict', reason: 'changed-retry' };
      if (previous.result) return previous.result;
      if (previous.pending) return previous.pending;
    }
    const record = previous ?? { body };
    intents.set(intent.commandId, record);
    const remember = result => { if(result.persisted&&!record.evidence)record.evidence=result;return result; };
    const persistedResult = blockedReason => remember(immutable({ kind: 'persisted-blocked', persisted: true,
      commandId: intent.commandId, eventId: record.proof.event.id, dseq: record.proof.event.dseq,
      eventTs: record.proof.event.ts, blockedReason, localOnly: true }));
    const reviewAttemptId = intent.type === 'review' && typeof intent.data?.attempt?.id === 'string' && intent.data.attempt.id ? intent.data.attempt.id : null;
    if (reviewAttemptId) inFlightReviewAttempts.set(reviewAttemptId, (inFlightReviewAttempts.get(reviewAttemptId) ?? 0) + 1);
    record.pending = (async () => {
      try {
        const beforeRefresh=refreshGeneration;
        const wireCommand = { type: intent.type, data: intent.data, ts: intent.ts };
        let recovered, saved;
        if (record.proof) {
          // A proved save can only resume processing; it can never append again.
          recovered = await store.lookupCommand(wireCommand);
          if (!recovered.persisted) throw Object.assign(Error('storage-failed'), { code: 'storage-failed' });
          if (recovered.event.id !== record.proof.event.id || recovered.bodyHash !== record.proof.bodyHash)
            throw Object.assign(Error('immutable-conflict'), { code: 'immutable-conflict' });
        } else {
          // The standalone Mac authority gives its own save a local receipt.
          // A store that can make both one commit takes them together, in the
          // local-write order the receipts already used; any other store saves
          // first and receipts afterwards, exactly as before.
          try { saved = canonicalFollowUp && store.combinesFollowUp === true ? await withLocalWrite(()=>store.appendOrFind(wireCommand,{followUp:canonicalFollowUp})) : await store.appendOrFind(wireCommand); }
          catch (error) {
            if (error.code && !['storage-failed', 'storage-conflict', 'schema-unsupported', 'event-too-large'].includes(error.code)) throw error;
            recovered = await store.lookupCommand(wireCommand); if (!recovered.persisted) throw error;
            // An explicit admission rejection is still blocking, even when a
            // host wrapper's lookup happens to report compatible stored bytes.
            if (error.code === 'schema-unsupported' || error.code === 'event-too-large')
              record.admissionBlocked = error.code === 'schema-unsupported' ? 'update-required' : error.code;
          }
        }
        record.proof ??= immutable({ event: (recovered ?? saved).event, bodyHash: (recovered ?? saved).bodyHash });
        const event = record.proof.event;
        if (record.admissionBlocked || recovered?.blockedReason) return persistedResult(record.admissionBlocked ?? recovered.blockedReason);
        if(localAuthority&&!saved?.followedUp)await withLocalWrite(()=>canonicalizeLocalPending(store,{authority:localAuthority,now}));
        // A successful append already invalidates via the store subscription.
        // Lost commit replies have no notification, so force a read in that case.
        await refreshThrough(saved?.appended&&refreshGeneration>beforeRefresh?refreshGeneration:++refreshGeneration, Boolean(recovered));
        if (projection.updateRequired || ['unsupported', 'reducer-unsupported', 'update-required'].includes(state.blocked?.reason))
          return persistedResult('update-required');
        // A stopped projection does not prove that a cached per-event outcome applied.
        if (projection.error) return remember(immutable({ kind: 'unsupported', persisted: true, commandId: intent.commandId,
          eventId: event.id, dseq: event.dseq, eventTs: event.ts, reason: projection.error.reason, localOnly: true }));
        const outcome = projection.outcomes?.[event.id];
        if (outcome?.status === 'applied' && event.type === 'review' && event.data?.attempt?.mode === 'scored') {
          try { captureScoredHesitationV2(event); } catch { /* non-mutating evidence-only */ }
        }
        if (reviewAttemptId && (outcome?.status === 'applied' || outcome?.status === 'observation')) {
          clearAttemptTimingState(reviewAttemptId);
        }
        const result = { kind: outcome?.status === 'applied' ? 'durable' : outcome?.status === 'observation' ? 'observation-only' : 'unsupported',
          persisted: true, commandId: intent.commandId, eventId: event.id, dseq: event.dseq,eventTs:event.ts, reason: outcome?.reason ?? null,
          outcome, localOnly: true };
        record.result = immutable(result);
        return remember(record.result);
      } catch (error) {
        const code = new StoreError(error?.code).code, reason = code === 'schema-unsupported' && record.proof ? 'update-required' : code;
        return record.proof ? persistedResult(reason) : { kind: 'failed', commandId: intent.commandId, reason };
      }
    })().finally(() => {
      record.pending = null;
      if (reviewAttemptId) {
        const remaining = (inFlightReviewAttempts.get(reviewAttemptId) ?? 1) - 1;
        if (remaining <= 0) inFlightReviewAttempts.delete(reviewAttemptId);
        else inFlightReviewAttempts.set(reviewAttemptId, remaining);
      }
    });
    return record.pending;
  }
  const compatibleProjection=()=>!projection.error&&!projection.updateRequired&&
    !['unsupported','reducer-unsupported','update-required'].includes(state.blocked?.reason);
  const resolved=(result,resolution)=>immutable({...result,resolution});
  /** Fresh interpretation belongs to explicit recovery, never the grade fast path.
   * The first proved submit result remains unchanged even if replay later differs. */
  async function resumeCommand(intent){
    const body=canonicalStringify(intent),prior=intents.get(intent.commandId),active=resumptions.get(intent.commandId);
    if((prior&&prior.body!==body)||(active&&active.body!==body))return {kind:'conflict',reason:'changed-retry'};
    if(active)return active.pending;
    const pending=(async()=>{
      const latest=await submitCommand(intent),record=intents.get(intent.commandId),result=record?.evidence??latest;
      const waiting=reason=>resolved(result,{status:'pending',reason,...(result.persisted?{eventId:result.eventId}:{})});
      if(!result.persisted)return waiting('save-unconfirmed');
      if(disposed)return waiting('closed');
      // Explicit admission restrictions and a failed exact lookup cannot be
      // bypassed by interpreting an older compatible-looking projection.
      if(latest.kind==='persisted-blocked')return waiting(latest.blockedReason||'processing-required');
      try{
        await refreshThrough(++refreshGeneration,true);
        if(disposed)return waiting('closed');
        if(!compatibleProjection())return waiting(projection.updateRequired||['unsupported','reducer-unsupported','update-required'].includes(state.blocked?.reason)?'update-required':'processing-required');
        const row=Object.values(state.canonical).find(row=>row.event.id===result.eventId&&row.seq<=state.appliedSeq),local=state.local[result.eventId];
        if(!(row||local)||!record?.proof||(row||local).bodyHash!==record.proof.bodyHash)return waiting('processing-required');
        const outcome=projection.outcomes?.[result.eventId];
        if(!['applied','observation'].includes(outcome?.status))return waiting('processing-required');
        const resolution={status:outcome.status,reason:outcome.reason??null,eventId:result.eventId,outcome:clone(outcome),canonical:Boolean(row),terminal:Boolean(row)};
        if(outcome.status==='applied'&&['capture','capture-boost'].includes(intent.type)){
          const data=intent.type==='capture'?intent.data:intent.data.capture,capture=projection.captures.find(c=>c.id===result.eventId&&c.install===store.scope.installation);
          if(!capture||!Object.entries(data).every(([key,value])=>canonicalStringify(value)===canonicalStringify(capture[key])))return waiting('processing-required');
          resolution.capture=clone(data);
        }
        return resolved(result,resolution);
      }catch(error){return waiting(error?.code==='schema-unsupported'?'update-required':'processing-required');}
    })();
    resumptions.set(intent.commandId,{body,pending});
    try{return await pending;}finally{if(resumptions.get(intent.commandId)?.pending===pending)resumptions.delete(intent.commandId);}
  }
  /** Applied canonical activity facts only; no storage read or whole-event export. */
  function readSharedActivity(afterSeq=0){
    if(!Number.isSafeInteger(afterSeq)||afterSeq<0)throw new TypeError('Invalid activity cursor');
    const available=!disposed&&compatibleProjection(),events=[],through=state.appliedSeq;
    if(available&&afterSeq<through){
      const reviews=new Map(projection.reviews.map(row=>[row.id,row]));
      for(const row of Object.values(state.canonical).filter(row=>row.seq>afterSeq&&row.seq<=through).sort((a,b)=>a.seq-b.seq)){
        const event=row.event;if(projection.outcomes?.[event.id]?.status!=='applied')continue;
        const base={seq:row.seq,eventId:event.id,installation:event.install,type:event.type};
        if(event.type==='review'){
          const review=reviews.get(event.id);
          if(review&&review.install===event.install)events.push({...base,taskKey:review.taskKey,undone:Boolean(review.undoneAt)});
        }else if(event.type==='settings'&&event.data.key==='newTodayTotal')events.push({...base,key:event.data.key,value:clone(event.data.value)});
      }
    }
    return immutable({available,epoch:state.epoch,through,events});
  }
  function captureCommand(attempt,capture){
    const raw={...capture,...(attempt?{attemptId:attempt.id}:{})};
    // New lookup actions record evidence; they never change a target's schedule.
    // Explicit retained legacy capture-boost commands still replay and retry intact.
    return command('capture',raw);
  }
  function snapshotAttempt(taskKey, { practice = false,learnAhead=false,session=null } = {}) {
    const task = projection.tasks?.[taskKey], entry = entries.get(taskKey);
    if (!task || typeof task.contentRevision!=='string' || !contentReady(entry)) throw Error('content-not-verified');
    const attemptId = uuid();
    if (!practice) {
      attemptTimings.set(attemptId, { monotonicStartMs: readMonotonic(), wallStartMs: now() });
      if (attemptTimings.size > 256) attemptTimings.delete(attemptTimings.keys().next().value);
    }
    return immutable({ id: attemptId, taskKey, parent: task.head, contentRevision: task.contentRevision,
      base: projection.appliedSeq, module: task.module&&typeof task.module==='object'?clone(task.module):task.module,...(sessionReviewEvidence(session??{})?{session:sessionReviewEvidence(session)}:{}),learnAhead:learnAhead===true, mode: practice ? 'practice' : 'scored',
      hesitation: clone(engine.hesitationEvidence(projection, { module: task.module, base: projection.appliedSeq })) });
  }
  function restoreAttempt(saved, options = {}) {
    try {
      const { practice = false, learnAhead = false, taskKey = null, session = null } = options ?? {};
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return null;
      const fields = ['id', 'taskKey', 'parent', 'contentRevision', 'base', 'module', 'learnAhead', 'mode', 'hesitation'];
      if (fields.some(key => !Object.prototype.hasOwnProperty.call(saved, key))) return null;
      // A restored attempt is an untouched snapshot, not an extended object.
      if (Object.keys(saved).some(key => !fields.includes(key) && key !== 'session')) return null;
      if (typeof saved.id !== 'string' || !saved.id.trim() || typeof saved.taskKey !== 'string' || !saved.taskKey ||
          typeof saved.contentRevision !== 'string' || !saved.contentRevision ||
          (saved.parent !== null && typeof saved.parent !== 'string')) return null;
      if (taskKey != null && saved.taskKey !== taskKey) return null;
      const expectedMode = practice ? 'practice' : 'scored';
      if (saved.mode !== expectedMode || typeof saved.learnAhead !== 'boolean' || saved.learnAhead !== Boolean(learnAhead)) return null;
      const task = projection.tasks?.[saved.taskKey], entry = entries.get(saved.taskKey);
      if (!task || typeof task.contentRevision !== 'string' || !contentReady(entry)) return null;
      // Refuse stale attempts: task head and content revision must still match.
      if (task.head !== saved.parent || task.contentRevision !== saved.contentRevision) return null;
      const moduleMatches = saved.module === task.module || (saved.module && task.module &&
        typeof saved.module === 'object' && typeof task.module === 'object' && canonicalStringify(saved.module) === canonicalStringify(task.module));
      if (!moduleMatches) return null;
      const requestedSession = session == null ? null : sessionReviewEvidence(session);
      if (requestedSession == null ? saved.session != null : canonicalStringify(saved.session) !== canonicalStringify(requestedSession)) return null;
      if (!saved.hesitation || typeof saved.hesitation !== 'object' || Array.isArray(saved.hesitation)) return null;
      // An older base is still valid after unrelated sync; it just cannot exceed the applied prefix.
      if (!Number.isSafeInteger(saved.base) || saved.base < 0 || saved.base > projection.appliedSeq) return null;
      // The full historical evidence record, including its base and policy, must be unchanged.
      const evidence = engine.hesitationEvidence(projection, { module: task.module, base: saved.base });
      const evidenceKeys = Object.keys(evidence);
      if (Object.keys(saved.hesitation).length !== evidenceKeys.length ||
          evidenceKeys.some(key => saved.hesitation[key] !== evidence[key])) return null;
      // A recorded review or observation consumes its attempt even when the task head did not move.
      if (Object.keys(projection.attempts ?? {}).some(key => {
        const split = key.indexOf('|');
        return split >= 0 && key.slice(split + 1) === saved.id;
      })) return null;
      if (!practice) {
        const prev = attemptTimings.get(saved.id) ?? {};
        const prevPermanent = permanentAttemptInvalidations.get(saved.id) ?? null;
        const prevOverride = trimmedReason(prev.invalidReasonOverride);
        const invalidReasonOverride = prevOverride || (prevPermanent && prevPermanent !== 'background-suspend' ? prevPermanent : 'resumed-after-interruption');
        permanentAttemptInvalidations.set(saved.id, invalidReasonOverride);
        attemptTimings.delete(saved.id);
        attemptTimings.set(saved.id, {
          ...prev,
          monotonicStartMs: readMonotonic(),
          wallStartMs: now(),
          backgroundSuspended: true,
          resumedAfterInterruption: true,
          invalidReasonOverride,
        });
        if (attemptTimings.size > 256) attemptTimings.delete(attemptTimings.keys().next().value);
      }
      return immutable(clone(saved));
    } catch { return null; }
  }
  function reviewData(attempt, rawRating, thinkMs, reviewedAt=now()) {
    const task = projection.tasks[attempt.taskKey];
    if (!task || typeof task.contentRevision!=='string') throw Error('content-not-verified');
    if (task.head !== attempt.parent || task.contentRevision !== attempt.contentRevision) throw Error('stale-attempt');
    // Sync may confirm the preceding review while this card is on screen.
    const evidence=engine.hesitationEvidence(projection,{module:task.module,base:attempt.base});
    if(['windowHash','thresholdMs','sampleCount'].some(k=>evidence[k]!==attempt.hesitation[k]))throw Error('stale-attempt');
    const signals = projection.captures.filter(c => c.install === store.scope.installation && c.attemptId === attempt.id &&
      c.contextTaskKey === attempt.taskKey && c.targetTaskKey === attempt.taskKey && ['lookup','unknown','unsure'].includes(c.kind));
    const foregroundValid = attemptForegroundValid(attempt);
    const data = { ...(attempt.mode==='scored'?{ratingPolicy:'chosen-v1'}:{}),...(attempt.session?{session:clone(attempt.session)}:{}),taskKey: attempt.taskKey, parent: attempt.parent, contentRevision: attempt.contentRevision, rawRating,
      attempt: { id: attempt.id, mode: attempt.mode, revealed: true, foregroundValid, thinkMs, helpBeforeAnswer: false },
      hesitation: { ...evidence, signalIds: signals.map(c => c.id) }, learnAhead: attempt.learnAhead===true };
    const bounds = studyDayAllowance(projection, reviewedAt);
    const permit = attempt.mode==='practice'?null:Object.values(projection.permits).find(p => p.install === store.scope.installation && !p.usedBy && p.startsAt === bounds.startsAt && p.endsAt > reviewedAt);
    if (permit) data.permitId = permit.id;
    return data;
  }
  function previewEntry(attempt,thinkMs) {
    const key=JSON.stringify([attempt.id,thinkMs,state.storageRevision,attemptForegroundValid(attempt)]);
    if(previewCache?.key!==key)previewCache={key,attemptId:attempt.id,reviewedAt:now(),alternatives:{},value:null};
    return previewCache;
  }
  function reviewAlternative(attempt,rating,thinkMs,entry) {
    if(entry.alternatives[rating])return entry.alternatives[rating];
    try{
      const reviewedAt=entry.reviewedAt;
      const intent=immutable({commandId:uuid(),type:'review',data:clone(reviewData(attempt,rating,thinkMs,reviewedAt)),ts:reviewedAt});
      const event={v:4,id:`${store.scope.installation}:${state.nextDseq}`,learner:store.scope.learner,install:store.scope.installation,dseq:state.nextDseq,
        base:intent.data.hesitation.base,ts:intent.ts,epoch:state.epoch,policy:'nsrs-policy-v1',type:intent.type,data:clone(intent.data)};
      const canonical=Object.values(state.canonical).filter(r=>r.seq<=state.appliedSeq).sort((a,b)=>a.seq-b.seq);
      const provisional=Object.values(state.local).sort((a,b)=>a.event.dseq-b.event.dseq).map(({event,bodyHash})=>({event,bodyHash}));
      provisional.push({event,bodyHash:payloadHash(event)});
      const prospective=engine.replay(canonical,{provisional,provisionalNow:Math.max(reviewedAt,...provisional.map(r=>r.event.ts))});
      const outcome=prospective.outcomes?.[event.id],review=prospective.reviews.find(r=>r.id===event.id);
      if(outcome?.status!=='applied'||!review)throw Error(outcome?.reason||prospective.error?.reason||'preview-not-admitted');
      return entry.alternatives[rating]=immutable({intent,card:prospective.tasks[attempt.taskKey].card,rating:{effectiveRating:review.effectiveRating,at:review.at}});
    }catch(error){if(previewCache===entry)previewCache=null;throw error;}
  }
  function preview(attempt,thinkMs=0) {
    const entry=previewEntry(attempt,thinkMs);
    if(entry.value)return entry.value;
    // These are four alternatives for ONE review, not four sequential commands.
    // All alternatives, including a prior selected-intent cache hit, retain the
    // same timestamp and immutable command until this exact revision changes.
    const cards={},ratings={},commands={};
    for(const rating of [1,2,3,4]){
      const alternative=reviewAlternative(attempt,rating,thinkMs,entry);
      cards[rating]=alternative.card;ratings[rating]=alternative.rating;commands[rating]=alternative.intent;
    }
    return entry.value=immutable({cards,ratings,intents:commands});
  }
  function reviewIntent(attempt,rating,thinkMs=0) {
    if(!Number.isInteger(rating)||rating<1||rating>4)throw Error('invalid-review-rating');
    return reviewAlternative(attempt,rating,thinkMs,previewEntry(attempt,thinkMs)).intent;
  }
  function queue({ module = 'all',learningOnly=false,backlog=false } = {}) {
    const at=now(),bounds = studyDayAllowance(projection, at);
    const hasPermit = Object.values(projection.permits).some(p => p.install === store.scope.installation && !p.usedBy && p.startsAt <= at && p.endsAt > at);
    // Build once only if this call reaches a sibling-sensitive candidate. The
    // private index is read-only after construction and never survives a call.
    let reviewedByLexicalKey=null;
    const hasReviewedSibling=task=>{
      if(reviewedByLexicalKey===null){
        reviewedByLexicalKey=new Map();
        for(const review of projection.reviews){
          if(review.undoneAt||!(review.at>=bounds.startsAt&&review.at<bounds.endsAt))continue;
          const lexicalKey=projection.tasks[review.taskKey].lexicalKey;
          let tasks=reviewedByLexicalKey.get(lexicalKey);
          if(!tasks){tasks=new Set();reviewedByLexicalKey.set(lexicalKey,tasks);}
          tasks.add(review.taskKey);
        }
      }
      const tasks=reviewedByLexicalKey.get(task.lexicalKey);
      return !!tasks&&(tasks.size>1||!tasks.has(task.taskKey));
    };
    const ready=catalogEntries().filter(entry => {
      const t = projection.tasks[entry.taskKey];
      if (!t || !contentReady(entry) || (module !== 'all' && t.module !== module) || t.suspended || t.known) return false;
      if ((projection.settings.topicsOff[t.module] ?? []).includes(t.group)) return false;
      if (!projection.introductions[t.taskKey] && !hasPermit) return false;
      if(learningOnly){if(!t.card||![1,3].includes(t.card.state)||!Number.isFinite(Date.parse(t.card.due)))return false;}
      else if (!servable(t.card, new Date(at), {dayEnd:bounds.endsAt-1})) return false;
      if ((!t.card || t.card.state === 0 || t.card.state === 2) && hasReviewedSibling(t)) return false;
      return true;
    });
    const sorted=ready.sort((a, b) => {
      const x = projection.tasks[a.taskKey], y = projection.tasks[b.taskKey];
      return Number(!x.card) - Number(!y.card) || Number(y.priority) - Number(x.priority) ||
        (Date.parse(x.card?.due ?? '') || 0) - (Date.parse(y.card?.due ?? '') || 0);
    });
    const intentProj = typeof getIntentProjection === 'function' ? getIntentProjection() : null;
    let ordered = sorted;
    if (intentProj && !learningOnly) {
      const reviewed = sorted.filter(entry => !!projection.tasks[entry.taskKey]?.card || !!projection.introductions[entry.taskKey]);
      const unseen = sorted.filter(entry => !projection.tasks[entry.taskKey]?.card && !projection.introductions[entry.taskKey]);
      const tiered = orderNewCardQueue(unseen, intentProj, projection);
      ordered = [...reviewed, ...tiered.ordered];
    }
    return backlog&&!learningOnly?rankedBacklog(ordered,at):ordered;
  }
  function sitting({module='all',ahead=false}={}){
    const ready=queue({module}),learning=queue({module,learningOnly:true}).map(e=>({id:e.taskKey,due:Date.parse(projection.tasks[e.taskKey].card.due)}));
    const step=nextStep({now:new Date(now()),queue:ready.filter(e=>![1,3].includes(projection.tasks[e.taskKey].card?.state)).map(e=>e.taskKey),learning,ahead});
    return {...step,...(step.show?{entry:entries.get(step.show)}:step.pause?{entry:entries.get(learning.sort((a,b)=>a.due-b.due)[0].id)}:{})};
  }
  /** A typed retry reuses its own accepted observation, including after restart.
   * Different supplied sentences remain separate observations; factory job deduplication
   * belongs to intake. Never derive a reading or choose between matching card senses. */
  async function captureTyped(value,{sentence=''}={}) {
    if(typeof value!=='string'||typeof sentence!=='string')return {kind:'invalid',reason:'typed-input'};
    const surface=value.normalize('NFKC').trim(),context=sentence.trim()?sentence:'';
    const invalidText=text=>/[\uD800-\uDFFF\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/u.test(text);
    if(!surface||invalidText(surface)||invalidText(sentence)||[...surface].length>128||[...sentence].length>4000||new TextEncoder().encode(sentence).length>16*1024)return {kind:'invalid',reason:'typed-input'};
    const key=canonicalStringify([surface,context]),prior=typedIntents.get(key);
    if(prior?.pending)return prior.pending;
    const record=prior??{};typedIntents.set(key,record);
    record.pending=(async()=>{
      const submit=async()=>{
        const result=await resumeCommand(record.intent),reused=record.accepted===true;
        if(result.resolution?.status==='applied')record.accepted=true;
        return immutable({...result,capture:clone(record.intent.data),reused});
      };
      // A retained command precedes catalog matching or another read: those
      // operations cannot erase an already proved capture on a failed retry.
      if(record.intent)return submit();
      try{await refreshThrough(++refreshGeneration,true);}
      catch{return resolved({kind:'failed',reason:'storage-failed'},{status:'pending',reason:'save-unconfirmed'});}
      if(disposed)return {kind:'failed',reason:'closed'};
      if(!compatibleProjection())return resolved({kind:'unsupported',reason:'processing-required'},{status:'pending',reason:'processing-required'});
      const saved=[...Object.values(state.local),...Object.values(state.canonical)].map(r=>r.event).filter(e=>
        e.learner===store.scope.learner&&e.install===store.scope.installation&&e.type==='capture'&&
        e.data.location==='typed'&&e.data.kind==='unknown'&&!e.data.targetTaskKey&&!e.data.attemptId&&
        e.data.surface.normalize('NFKC').trim()===surface&&(e.data.source?.context??'')===context).sort((a,b)=>a.dseq-b.dseq)[0];
      if(saved){
        // Reopen recovers exact wire identity, including unresolved captures.
        // commandId is a fresh process handle, never a replacement ledger ID.
        record.intent=immutable({commandId:uuid(),type:saved.type,data:clone(saved.data),ts:saved.ts});
        record.accepted=projection.outcomes?.[saved.id]?.status==='applied'&&projection.captures.some(c=>c.id===saved.id&&c.install===store.scope.installation);
        return submit();
      }
      const matches=[...new Map(catalogEntries().filter(e=>projection.tasks[e.taskKey]&&e.contractId==='vocabulary.read.v1'&&
        [e.term,e.form].some(v=>typeof v==='string'&&v.normalize('NFKC').trim()===surface)).map(e=>[e.noteGuid,e])).values()];
      if(matches.length)return immutable({kind:'existing',surface,taskKeys:matches.map(e=>e.taskKey)});
      record.intent=command('capture',{surface,kind:'unknown',location:'typed',
        source:{venue:'standalone',requestedAt:now(),...(context?{context}:{})}});
      return submit();
    })();
    try{return await record.pending;}finally{record.pending=null;}
  }
  function customSession(input={}){const at=now(),bounds=studyDayAllowance(projection,at);return selectCustomSession(projection,catalogEntries(),input,{now:at,dayStart:bounds.startsAt,dayEnd:bounds.endsAt-1,installation:store.scope.installation});}
  let newOverride=null;
  const todayAllowance=()=>studyDayAllowance(projection,now());
  const addNewToday=increment=>changeTodayAllowance('newTodayOverride',increment);
  const setNewTodayTotal=(total,displayedDay)=>changeTodayAllowance('newTodayTotal',total,displayedDay);
  /** The original submit result remains save evidence, not permit readiness.
   * preparation is ready only after preparation + a fresh compatible projection;
   * pending retains this exact intent; stopped releases it without issuing a new
   * setting. Ready carries the current applied outcome independently of the old
   * submit kind. An unchanged total has no intent or persisted:true claim. */
  async function changeTodayAllowance(key,amount,displayedDay){
    if(!localAuthority&&!checkNewPermits&&typeof reserveNewPermits!=='function')return {kind:'unsupported',reason:'server-permit-required'};
    const absolute=key==='newTodayTotal';
    if(absolute?(!Number.isInteger(amount)||amount<0||amount>200):![5,10,20].includes(amount)){
      return {kind:'invalid',reason:absolute?'invalid-today-total':'invalid-day-override'};
    }
    const current=()=>{const {day,timezone,limit}=todayAllowance();return {day,timezone,limit};};
    const prepared=(record,status,reason,facts)=>{
      if(status!=='pending'&&newOverride===record)newOverride=null;
      const setting=status==='ready'?(record.intent?{status:'applied',eventId:record.result.eventId,outcome:clone(projection.outcomes[record.result.eventId])}:{status:'unchanged'}):null;
      return immutable({...record.result,preparation:{status,reason,...(facts?{current:facts}:{}),...(setting?{setting}:{})}});
    };
    // Join the in-flight operation before considering a new day. A caller may
    // not replace its identity while its save/preparation result is unknown.
    if(newOverride?.pending){
      if(newOverride.key!==key||newOverride.amount!==amount)return {kind:'failed',reason:'retry-existing-new-override'};
      return newOverride.pending;
    }
    const {day,timezone,limit}=current();
    if(newOverride&&(newOverride.day!==day||newOverride.timezone!==timezone)){
      return prepared(newOverride,'stopped','override-day-ended',current());
    }
    if(displayedDay&&(displayedDay.day!==day||displayedDay.timezone!==timezone))return {kind:'invalid',reason:'override-day-ended'};
    if(newOverride&&(newOverride.key!==key||newOverride.amount!==amount))return {kind:'failed',reason:'retry-existing-new-override'};
    if(!newOverride){
      if(absolute&&amount<limit)return {kind:'invalid',reason:'today-total-already-higher'};
      const value={version:1,day,timezone,...(absolute?{total:amount}:{increment:amount})};
      const intent=absolute&&amount===limit?null:command('settings',{key,value});
      newOverride={key,amount,day,timezone,intent,result:intent?null:{kind:'durable',unchanged:true}};
    }
    const record=newOverride;
    record.pending=(async()=>{
      const result=record.intent?await submitCommand(record.intent):record.result;
      // Even disposal or a future wrapper failure cannot erase a prior proof.
      if(result.persisted||!record.result?.persisted)record.result=result;
      if(result.kind==='failed')return prepared(record,'pending',record.result?.persisted?'setting-processing-required':'setting-save-required');
      const inspect=()=>{
        const facts=current();
        if(facts.day!==record.day||facts.timezone!==record.timezone)return {status:'stopped',reason:'override-day-ended',facts};
        if(projection.error||projection.updateRequired||['unsupported','reducer-unsupported','update-required'].includes(state.blocked?.reason))return {status:'pending',reason:'setting-processing-required'};
        const outcome=record.intent?projection.outcomes?.[record.result.eventId]:null;
        const canonical=record.intent&&Object.values(state.canonical).some(row=>row.event.id===record.result.eventId&&row.seq<=state.appliedSeq);
        if(canonical&&outcome?.status==='observation')return {status:'stopped',reason:outcome.reason||'setting-not-applied',facts};
        if(checkNewPermits&&(record.intent?!canonical:Object.values(state.local).some(({event})=>
          event.type==='settings'&&['newTodayTotal','newTodayOverride'].includes(event.data.key)&&
          event.data.value?.day===record.day&&event.data.value.timezone===record.timezone)))return {status:'pending',reason:'new-permits-sync-required'};
        // A provisional refusal cannot release an increment. Synchronization
        // must establish the canonical outcome before another operation starts.
        if(record.intent&&outcome?.status!=='applied')return {status:'pending',reason:'setting-processing-required',awaitingCanonical:outcome?.status==='observation'&&!canonical};
        if(absolute&&facts.limit!==amount){
          if(Object.keys(state.local).length||state.appliedSeq!==state.head)return {status:'pending',reason:'setting-processing-required',awaitingCanonical:true};
          return {status:'stopped',reason:facts.limit>amount?'today-total-already-higher':'invalid-today-total',facts};
        }
        return null;
      };
      let preparing=false;
      try{
        // Cached submit results prove the old save, not present compatibility.
        // This extra strict read belongs only to the infrequent allowance flow.
        await refreshThrough(++refreshGeneration,true);
        let condition=inspect();
        if(condition&&!condition.awaitingCanonical)return prepared(record,condition.status,condition.reason,condition.facts);
        if(!['durable','observation-only'].includes(result.kind)||projection.error||projection.updateRequired)return prepared(record,'pending','setting-processing-required');
        if(checkNewPermits){
          if(condition)return prepared(record,condition.status,condition.reason,condition.facts);
          const reason=checkNewPermits(state);
          if(reason==='new-permits-budget-exhausted')return prepared(record,'stopped',reason,current());
          if(reason)return prepared(record,'pending',reason);
          return prepared(record,'ready',null,current());
        }
        preparing=true;
        if(localAuthority)await withLocalWrite(()=>ensureLocalDayBudget(store,{now}));
        else {const status=await reserveNewPermits();if(status?.error||!(await store.status()).upToDate)throw Error('server-permit-required');}
        await refreshThrough(++refreshGeneration,true);
        condition=inspect();
        if(condition)return prepared(record,condition.status,condition.reason,condition.facts);
        return prepared(record,'ready',null,current());
      }
      catch{return prepared(record,'pending',preparing?'new-permits-retry-required':'setting-processing-required');}
    })();
    try{return await record.pending;}finally{record.pending=null;}
  }
  let manualIntent=null;
  async function createManualCard(value){
    let data;try{data=manualCardData(value);}catch{return {kind:'invalid',reason:'invalid-manual-card'};}
    const body=canonicalStringify(data);
    if(manualIntent&&manualIntent.body!==body)return {kind:'failed',reason:'retry-existing-manual-card'};
    // The normalized content survives reopen. An identical save reuses that
    // learner card; a different meaning/example still creates its own card.
    if(!manualIntent&&compatibleProjection()){const revision=payloadHash(data),existing=Object.entries(projection.manualCards??{}).find(([,entry])=>entry.contentRevision===revision);if(existing){const [eventId,entry]=existing;return immutable({kind:'durable',eventId,entry:clone(entry),taskKey:entry.taskKey,reused:true});}}
    const record=manualIntent??(manualIntent={body,intent:command('manual-card',data)});
    if(record.pending)return record.pending;
    record.pending=(async()=>{
      const result=await resumeCommand(record.intent),resolution=result.resolution;
      if(resolution?.status==='applied'){
        const entry=projection.manualCards?.[result.eventId];
        if(!entry||entry.contentRevision!==payloadHash(data))return resolved(result,{status:'pending',reason:'processing-required',eventId:result.eventId});
        manualIntent=null;return immutable({...result,entry:clone(entry),taskKey:entry.taskKey});
      }
      if(resolution?.status==='observation'&&resolution.terminal){
        if(resolution.reason==='manual-card-content-occupied'){
          const entry=Object.values(projection.manualCards??{}).find(entry=>entry.taskKey===resolution.outcome.canonicalTaskKey&&entry.contentRevision===payloadHash(data));
          if(!entry)return resolved(result,{status:'pending',reason:'processing-required',eventId:result.eventId});
          manualIntent=null;return immutable({...result,entry:clone(entry),taskKey:entry.taskKey,reused:true});
        }
        manualIntent=null;
      }
      return result;
    })();
    try{return await record.pending;}finally{record.pending=null;}
  }
  let budgetRefresh=null;
  function refreshLocalDayBudget(){
    if(!localAuthority||disposed)return Promise.resolve({kind:'unsupported'});
    if(!budgetRefresh)budgetRefresh=(async()=>{const result=await withLocalWrite(()=>ensureLocalDayBudget(store,{now}));if(result.kind==='allocated')await refresh();return result;})().finally(()=>{budgetRefresh=null;});
    return budgetRefresh;
  }
  return Object.freeze({
    ...(localAuthority?{refreshLocalDayBudget}:{}),
    catalogEntries,customSession,todayAllowance,addNewToday,setNewTodayTotal,createManualCard,practiceData:(attempt,rating=3,thinkMs=0)=>reviewData({...attempt,mode:'practice'},rating,thinkMs),practice:(attempt,rating=3,thinkMs=0)=>submitCommand(command('review',reviewData({...attempt,mode:'practice'},rating,thinkMs))),
    readProjection: () => publicView(projection), subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    status, presentationStatus, refresh, command, submitCommand, snapshotAttempt, restoreAttempt, abandonAttempt: clearAttemptTimingState, reviewData, queue,sitting,
    readReplayDiagnostics:()=>typeof engine.cacheDiagnostics==='function'?immutable(clone(engine.cacheDiagnostics())):null,
    preview,reviewIntent,captureTyped,captureCommand,resumeCommand,readSharedActivity,readVerifiedRestDays,recordHesitationTiming,readHesitationV2,
    mutate(type, taskKey, data = {}) { const task = projection.tasks[taskKey]; return submitCommand(command(type, { taskKey, parent: task.head, ...data })); },
    capture(attempt,capture){return submitCommand(captureCommand(attempt,capture));},
    async exportBackup() {
      const payload = await store.readState();
      return { format: 'nihongo-replica-export/v1', learner: store.scope.learner, environment: store.scope.environment,
        epoch: payload.epoch, cutoff: payload.appliedSeq, contentVersion: payloadHash(catalog.map(e => [e.taskKey, e.contentRevision])),
        checksum: payloadHash(payload), payload };
    },
    async importBackup(backup) {
      if (backup?.format !== 'nihongo-replica-export/v1' || backup.learner !== store.scope.learner || backup.environment !== store.scope.environment ||
          backup.epoch !== state.epoch || backup.checksum !== payloadHash(backup.payload) || backup.cutoff !== backup.payload.appliedSeq) throw Error('backup-scope-or-checksum');
      if (Object.keys(backup.payload.local).length) throw Error('backup-has-pending-events-recovery-required');
      // Add canonical prefix only; never replace a live replica or roll it backwards.
      await store.reconcile({ events: Object.values(backup.payload.canonical), head: Math.max(state.head, backup.payload.head) });
      await refresh();
    },
    dispose() { disposed = true; stop(); listeners.clear(); attemptTimings.clear(); permanentAttemptInvalidations.clear(); inFlightReviewAttempts.clear(); previewCache = null; finishRefreshWaiters(); },
    installation: store.scope.installation, learner: store.scope.learner,
  });
}
