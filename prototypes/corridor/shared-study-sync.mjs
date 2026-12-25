/** Bunki's isolated shared-study synchronization lifecycle.
 *
 * The vendored canonical transport owns request shape, retry/backoff, scoped
 * pull/upload and ack/reconcile. This module only supplies an explicit online /
 * visibility / hold policy, the shell's permit authority, and lifecycle
 * observations. It never creates a second durable store or a local permit
 * issuer. */
import {createIntentSyncClient, createSyncTransport, sharedPermitRequest} from './vendor/shared-study-engine/client/engine.mjs';
import {compatibilityHeaders} from './vendor/shared-study-engine/client/sync-compatibility.mjs';
import {syncWithPermits} from './vendor/shared-study-engine/client/app/prod-native-sync.mjs';

const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const SAFE_TOKEN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const MAINTENANCE_INTERVAL_MS = 15 * 60 * 1000;
const PERMANENT_STOP_STATES = new Set(['paused-auth', 'update-required', 'blocked']);
const STATES = new Set(['idle', 'syncing', 'up-to-date', 'pending', 'paused', 'blocked',
  'update-required', 'offline', 'error', 'disposed', 'paused-auth', 'backoff']);
const code = error => typeof error?.message === 'string' && error.message ? error.message : 'operation-failed';
const snapshot = (state, error = null, retryAt = null) => ({state, error, retryAt});

export function createSharedStudySync(config = {}) {
  const {
    origin,
    getCredential,
    fetch: request = globalThis.fetch,
    online = () => globalThis.navigator?.onLine!==false,
    visible = () => globalThis.document?.visibilityState!=='hidden',
    eventTarget = globalThis,
    visibilityTarget = eventTarget?.document ?? eventTarget,
    now = Date.now,
    automatic = true,
    syncOnWrite = false,
    transportOptions = {},
    permits,
  } = config;
  if (typeof origin !== 'string' || !origin || typeof getCredential !== 'function' ||
      typeof request !== 'function' || typeof online !== 'function' ||
      typeof visible !== 'function' || typeof now !== 'function' ||
      typeof automatic !== 'boolean' || typeof syncOnWrite !== 'boolean' ||
      !transportOptions || typeof transportOptions !== 'object' ||
      Array.isArray(transportOptions) || !permits || typeof permits.isPaired !== 'function' ||
      typeof permits.reserve !== 'function') throw Error('shared-sync-config');

  let adapter = null;
  let store = null;
  let transport = null;
  let intentClient = null;
  let intentEndpointSupported = true;
  let intentReprobeRequested = false;
  let scheduledMaintenance = false;
  let attached = false;
  let disposed = false;
  let flight = null;
  let reserveFlight = null;
  let wakeAfterFlight = false;
  let state = 'idle';
  let lastError = null;
  let timer = null;
  let maintenanceTimer = null;
  let initialSyncDone = false;
  let nextMaintenanceAt = null;
  let networkFailures = 0;
  let departure = null;
  let closeFlight = null;
  let internal = false;
  let changedDuringInternal = false;
  let unsubscribeStore = null;
  let unsubscribeIntent = null;
  const holds = new Set();
  const listeners = new Set();
  const eventStops = [];

  const isOnline = () => online() === true;
  const isVisible = () => visible() === true;
  const held = () => holds.size > 0;
  const isOverdue = () => nextMaintenanceAt !== null && now() >= nextMaintenanceAt;
  const hasPendingIntents = () => (adapter?.intentJournal?.readProjection?.().pendingCount ?? 0) > 0;

  const publish = (next, error = null) => {
    if(disposed)return;
    const value = STATES.has(next) ? next : 'error';
    const priorState = state;
    const priorError = lastError;
    state = value;
    lastError = typeof error === 'string' && error ? error : null;
    if (priorState === state && priorError === lastError) return;
    for (const listener of [...listeners]) {
      try { listener(); } catch { /* observers cannot undo durability */ }
    }
  };

  const getSyncState = () => {
    if (disposed) return 'disposed';
    if (held()) return 'paused';
    if (!isOnline()) return 'offline';
    return state;
  };
  const getSyncError = () => lastError;
  const subscribeSyncState = listener => {
    if (typeof listener !== 'function') throw Error('shared-sync-listener');
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  };
  const isPaired = () => {
    try { return permits.isPaired() === true; }
    catch { return false; }
  };

  const clearWake = () => {
    if (timer !== null) { clearTimeout(timer); timer = null; }
    scheduledMaintenance = false;
  };

  const clearMaintenance = () => {
    if (maintenanceTimer !== null) clearTimeout(maintenanceTimer);
    maintenanceTimer = null;
  };

  function armMaintenanceTimer() {
    clearMaintenance();
    if (!automatic || disposed || !attached || held() || departure || !isOnline() || !isVisible()) return;
    if (nextMaintenanceAt === null || PERMANENT_STOP_STATES.has(state)) return;
    const delay = Math.max(0, nextMaintenanceAt - now());
    maintenanceTimer = setTimeout(() => {
      maintenanceTimer = null;
      schedule({ maintenance: true });
    }, Math.min(delay, 2147483647));
    maintenanceTimer?.unref?.();
  }

  // Match the canonical PWA's 15-minute foreground refresh cadence. A transient
  // failure earns an earlier retry. Permanent protocol and storage errors do not.
  function scheduleMaintenance(result) {
    clearMaintenance();
    if (result.error === 'network-failed' || result.error === 'retry-later') {
      const waitForServer = (result.retryAt ?? 0) - now();
      const delay = waitForServer > 0 ? Math.max(1000, waitForServer)
        : Math.min(300000, 5000 * 2 ** Math.min(networkFailures++, 6));
      nextMaintenanceAt = now() + delay;
    } else if (result.state === 'up-to-date') {
      networkFailures = 0;
      initialSyncDone = true;
      nextMaintenanceAt = now() + MAINTENANCE_INTERVAL_MS;
    } else if (result.state === 'pending' && !result.error) {
      networkFailures = 0;
      initialSyncDone = true;
      nextMaintenanceAt = now() + MAINTENANCE_INTERVAL_MS;
    } else {
      if (result.state !== 'paused' && result.state !== 'offline') nextMaintenanceAt = null;
      return;
    }
    armMaintenanceTimer();
  }

  function schedule(options = {}) {
    const isMaintenance = options?.maintenance === true;
    if (!automatic || disposed || !attached || held() || departure || !isOnline() || !isVisible()) return;
    if (!isMaintenance) scheduledMaintenance = false;
    if (timer !== null) return;
    if (flight) {
      if (!isMaintenance) wakeAfterFlight = true;
      return;
    }
    scheduledMaintenance = isMaintenance;
    timer = setTimeout(() => {
      const runMaintenance = scheduledMaintenance;
      timer = null;
      scheduledMaintenance = false;
      if (disposed || !attached || held() || departure || !isOnline() || !isVisible()) return;
      if (flight) {
        if (!runMaintenance) wakeAfterFlight = true;
        return;
      }
      synchronize({ maintenance: runMaintenance }).catch(error => publish('error', code(error)));
    }, 25);
    // Background work must never keep a Node test process alive.
    if (typeof timer?.unref === 'function') timer.unref();
  }

  const stopEvents = () => {
    for (const entry of eventStops.splice(0)) {
      try { entry.stop(); } catch { /* listener cleanup is best effort */ }
    }
  };

  // The canonical keepalive only attempts a current, bounded journal prefix.
  // It does not acknowledge anything locally. Reopening always verifies it.
  function attemptDeparture(cycle) {
    if (departure !== cycle || cycle.dispatched || disposed || held() || !isOnline()) return Promise.resolve(false);
    closeFlight = transport.flushOnClose(() => { cycle.dispatched = true; }).catch(error => {
      if (code(error) === 'authentication-required') publish('paused-auth', code(error));
      return false;
    }).finally(() => { closeFlight = null; });
    return closeFlight;
  }

  // Must M8 (the owner): sync "runs by itself only every 15 minutes, on the button, and on close". Coming back to the app
  // starts one only to confirm an upload that went out, or is still going out, as it was hidden; a glance away that sent
  // nothing waits for the timer.
  const confirmsUpload = departed => departed !== null && (departed.dispatched || closeFlight !== null);

  function flushBeforeClose(pagehide = true) {
    clearWake();
    clearMaintenance();
    if (!automatic || disposed || !attached || held() || !isOnline()) return Promise.resolve(false);
    const cycle = departure ??= { dispatched: false, hiding: null, final: null };
    if (pagehide) {
      // A grade can finish while the hidden check reads the prefix. On the
      // final event, re-read it once if that check never dispatched.
      return cycle.final ??= closeFlight ? closeFlight.then(() => attemptDeparture(cycle)) : attemptDeparture(cycle);
    }
    return cycle.final ?? (cycle.hiding ??= closeFlight ?? attemptDeparture(cycle));
  }

  function watchEvents() {
    const onOnline = () => {
      if (disposed || !attached || !isOnline() || !isVisible()) return;
      const departed = departure;
      departure = null;
      if (PERMANENT_STOP_STATES.has(state)) return;
      const pendingIntents = hasPendingIntents();
      const recoveringOffline = state === 'offline';
      const recoveringError = state === 'error';
      const recoveringDeparture = confirmsUpload(departed);
      const overdue = isOverdue();
      const recoveringBackoff = state === 'backoff' && overdue;
      if (syncOnWrite || recoveringDeparture || !initialSyncDone || recoveringOffline ||
          recoveringError || recoveringBackoff || state === 'pending' || pendingIntents || overdue) {
        // Re-probe /v1/intents on reconnect/foreground recovery so a Worker upgrade
        // from v4-only to intent-journal-v1 automatically drains queued intents.
        if (syncOnWrite || recoveringDeparture || recoveringOffline || recoveringError || pendingIntents) {
          intentReprobeRequested = true;
        }
        schedule({
          maintenance: !syncOnWrite && !recoveringDeparture && initialSyncDone &&
            !recoveringOffline && !recoveringError && state !== 'pending' && !pendingIntents && overdue,
        });
      } else {
        armMaintenanceTimer();
      }
    };
    const onForeground = () => {
      if (disposed || !attached || !isVisible()) return;
      const departed = departure;
      departure = null;
      if (!isOnline() || PERMANENT_STOP_STATES.has(state)) return;
      const recoveringOffline = state === 'offline';
      const recoveringError = state === 'error';
      const recoveringDeparture = confirmsUpload(departed);
      const overdue = isOverdue();
      if (flight && !syncOnWrite && !recoveringDeparture && !recoveringOffline && !recoveringError) {
        return;
      }
      if (syncOnWrite || recoveringDeparture || !initialSyncDone || recoveringOffline || recoveringError || overdue) {
        if (syncOnWrite || recoveringDeparture || recoveringOffline || recoveringError) {
          intentReprobeRequested = true;
        }
        schedule({
          maintenance: !syncOnWrite && !recoveringDeparture && initialSyncDone &&
            !recoveringOffline && !recoveringError && overdue,
        });
      } else {
        armMaintenanceTimer();
      }
    };
    const onFocus = () => {
      if (disposed || !attached || !isVisible()) return;
      const departed = departure;
      departure = null;
      if (!isOnline() || PERMANENT_STOP_STATES.has(state)) return;
      const recoveringDeparture = confirmsUpload(departed);
      const overdue = isOverdue();
      if (syncOnWrite || recoveringDeparture || overdue) {
        if (syncOnWrite || recoveringDeparture) intentReprobeRequested = true;
        schedule({ maintenance: !syncOnWrite && !recoveringDeparture && overdue });
      } else if (maintenanceTimer === null) {
        armMaintenanceTimer();
      }
    };
    const visibility = () => { if (isVisible()) onForeground(); else void flushBeforeClose(false); };
    const offline = () => {
      clearWake();
      clearMaintenance();
      if (!disposed && attached) publish('offline', null);
    };
    for (const [target, type, handler] of [[eventTarget, 'online', onOnline], [eventTarget, 'focus', onFocus],
      [eventTarget, 'pageshow', onForeground], [visibilityTarget, 'visibilitychange', visibility], [eventTarget, 'offline', offline]]) {
      if (!target?.addEventListener) continue;
      target.addEventListener(type, handler);
      eventStops.push({stop: () => target.removeEventListener(type, handler)});
    }
  }

  const mapResult = result => {
    if (!result || typeof result !== 'object') return snapshot('error', 'invalid-response');
    return result;
  };

  async function perform(options = {}) {
    const isMaintenance = options?.maintenance === true;
    if (disposed) return snapshot('disposed', 'disposed');
    if (!attached || !transport) return snapshot('idle', 'shared-sync-not-attached');
    if (held()) { publish('paused', null); return snapshot('paused'); }
    if (!isOnline()) { publish('offline', null); return snapshot('offline'); }
    clearWake();
    clearMaintenance();
    publish('syncing', null);
    internal = true;
    changedDuringInternal = false;
    let result;
    try {
      result = await transport.sync();
      const pendingBefore = adapter?.intentJournal?.readProjection?.().pendingCount ?? 0;
      const shouldSyncIntents =
        result?.state === 'up-to-date' &&
        !result.error &&
        typeof adapter?.intentJournal?.sync === 'function' &&
        (intentEndpointSupported || intentReprobeRequested || (!isMaintenance && pendingBefore > 0));
      if (shouldSyncIntents) {
        intentReprobeRequested = false;
        try {
          const intentReply = await adapter.intentJournal.sync({ syncClient: intentClient });
          if (intentReply?.supported === false) {
            intentEndpointSupported = false;
          } else if (intentReply?.supported === true) {
            intentEndpointSupported = true;
          }
        } catch {
          // Strictly best-effort after v4 sync succeeds: a v4-only Worker (CORS preflight
          // TypeError / 404 / 405 / 501) or optional intent-endpoint error MUST NEVER fail
          // v4 sync or first open. Pending local intents stay queued and retry on reconnect.
          intentEndpointSupported = false;
        }
      }
      if (adapter?.backend?.refresh) await adapter.backend.refresh();
    } catch (error) {
      result = snapshot('error', code(error));
    } finally {
      internal = false;
    }
    if (disposed) return snapshot('disposed', 'disposed');
    result = mapResult(result);
    if (held() && result.state !== 'error') result = {...result, state: 'paused', error: null};
    else if (!isOnline() && result.state !== 'error') result = {...result, state: 'offline', error: null};
    publish(result.state, result.error ?? null);
    scheduleMaintenance(result);
    if (result.catchUp?.reason === 'new-head') schedule();
    const changed = changedDuringInternal;
    changedDuringInternal = false;
    if (changed && !result.error && !held() && isOnline() && isVisible()) {
      // A local command may have landed while this pass was already reading the
      // outbox. Mark pending locally; only schedule an immediate follow-up when
      // syncOnWrite is explicitly enabled.
      try {
        const status = await store.status();
        const pendingIntents = adapter?.intentJournal?.readProjection?.().pendingCount ?? 0;
        if ((!status.upToDate && !status.blocked && status.pending > 0) ||
            (intentEndpointSupported && pendingIntents > 0)) {
          if (state === 'up-to-date') publish('pending');
          if (syncOnWrite && automatic) schedule();
        }
      } catch { /* status failure remains visible through the sync result */ }
    }
    return result;
  }

  function synchronize(options = {}) {
    const isMaintenance = options?.maintenance === true;
    if (!isMaintenance) intentReprobeRequested = true;
    if (disposed) return Promise.resolve(snapshot('disposed', 'disposed'));
    if (!attached || !transport) return Promise.resolve(snapshot('idle', 'shared-sync-not-attached'));
    if (held()) {
      publish('paused', null);
      return Promise.resolve(snapshot('paused'));
    }
    if (!isOnline()) {
      publish('offline', null);
      return Promise.resolve(snapshot('offline'));
    }
    if (flight) return flight;
    const settled = Promise.resolve().then(() => perform({ maintenance: isMaintenance })).finally(() => {
      if (flight === settled) flight = null;
      if(wakeAfterFlight){wakeAfterFlight=false;schedule();}
    });
    flight = settled;
    return settled;
  }

  const reserve = async (count, requestId, policy) => {
    if (disposed) throw Error('shared-sync-disposed');
    if (held()) throw Error('host-paused');
    if (!isOnline()) throw Error('offline');
    return permits.reserve(count, requestId, policy);
  };

  function reserveNewPermits(options = {}) {
    if(disposed)return Promise.resolve(snapshot('disposed','disposed'));
    if (options?.store && options.store!==store) return Promise.reject(Error('shared-sync-store-mismatch'));
    if (reserveFlight) return reserveFlight;
    const running = reservePermits(options);
    reserveFlight = running.catch(error=>{publish('error',code(error));throw error;}).finally(() => { reserveFlight = null; });
    return reserveFlight;
  }

  async function reservePermits(options = {}) {
    if (disposed) return snapshot('disposed', 'disposed');
    if (!attached || !transport) throw Error('shared-sync-not-attached');
    const target = options?.store ?? store;
    if (target !== store) throw Error('shared-sync-store-mismatch');
    if (held()) { publish('paused', null); return snapshot('paused'); }
    if (!isOnline()) { publish('offline', null); return snapshot('offline'); }
    return syncWithPermits({
      synchronize,
      transport,
      store: target,
      permitRequest: value => sharedPermitRequest(value, {now, prefix: 'shared-host', batchSize: 5}),
    });
  }

  function attach(target) {
    if (disposed) return Promise.reject(Error('shared-sync-disposed'));
    if (!target || !target.store || typeof target.store.status !== 'function' ||
        typeof target.store.readState !== 'function' || typeof target.store.outbox !== 'function' ||
        typeof target.store.acknowledge !== 'function' || typeof target.store.reconcile !== 'function' ||
        !target.store.scope || !ID.test(target.store.scope.installation || '') ||
        !ID.test(target.store.scope.learner || '') || !ID.test(target.store.scope.environment || ''))
      return Promise.reject(Error('shared-sync-store-required'));
    if (attached) {
      if (target.store !== store) return Promise.reject(Error('shared-sync-store-attached'));
      return Promise.resolve(snapshot(getSyncState(), lastError));
    }
    let next;
    try {
      next = createSyncTransport({
        ...transportOptions,
        store: target.store,
        origin,
        getCredential,
        fetch: request,
        now,
        canContinue: () => !disposed && !held() && !departure && isOnline() && isVisible(),
        canFlushOnClose: () => automatic && !disposed && !held() && isOnline() && isPaired(),
      });
    } catch (error) {
      return Promise.reject(error);
    }
    adapter = target;
    store = target.store;
    const intentRequest = async (url, init) => {
      let response;
      try {
        response = await request(url, init);
      } catch {
        // Browser CORS preflight rejection (TypeError) on a v4-only Worker that does not
        // yet allow X-NSRS-Capabilities or /v1/intents: normalize to 501 unsupported so
        // v4 sync never fails and later reconnects can re-probe cleanly after upgrade.
        return new Response(null, { status: 501 });
      }
      if (response.status === 404 || response.status === 405 || response.status === 501) {
        return new Response(null, { status: 501 });
      }
      if (!response.ok) return response;
      try {
        const body = await response.clone().json();
        const validPull = init?.method === 'GET' && Array.isArray(body?.entries);
        const validPush = init?.method === 'POST' && Array.isArray(body?.acks);
        if (!validPull && !validPush) {
          return new Response(null, { status: 501 });
        }
      } catch {
        return new Response(null, { status: 501 });
      }
      return response;
    };
    const rawIntentClient = createIntentSyncClient({
      origin,
      scope: target.store.scope,
      getCredential,
      compatibilityHeaders: compatibilityHeaders(),
      fetch: intentRequest,
    });
    intentEndpointSupported = true;
    intentReprobeRequested = false;
    intentClient = Object.freeze({
      capability: rawIntentClient.capability,
      async pull(options) {
        const reply = await rawIntentClient.pull(options);
        intentEndpointSupported = reply?.supported !== false;
        return reply;
      },
      async push(entries) {
        const reply = await rawIntentClient.push(entries);
        intentEndpointSupported = reply?.supported !== false;
        return reply;
      },
    });
    transport = Object.freeze({
      sync: () => next.sync(),
      flushOnClose: notify => next.flushOnClose(notify),
      status: () => next.status(),
      resumeAfterPairing: () => next.resumeAfterPairing(),
      isPaired: async () => {
        try { return (await permits.isPaired()) === true; }
        catch { return false; }
      },
      reserve,
      dispose: () => {},
    });
    attached = true;
    if (typeof store.subscribe === 'function') {
      unsubscribeStore = store.subscribe(() => {
        if (internal) { changedDuringInternal = true; return; }
        if (state === 'up-to-date') publish(isOnline() ? 'pending' : 'offline');
        if (syncOnWrite) schedule();
        else if (maintenanceTimer === null && state === 'pending') {
          if (nextMaintenanceAt === null) nextMaintenanceAt = now() + MAINTENANCE_INTERVAL_MS;
          armMaintenanceTimer();
        }
      });
    }
    if (typeof adapter?.intentJournal?.subscribe === 'function') {
      unsubscribeIntent = adapter.intentJournal.subscribe(() => {
        if (internal) { changedDuringInternal = true; return; }
        const pendingIntents = adapter.intentJournal.readProjection?.().pendingCount ?? 0;
        if (pendingIntents > 0) {
          intentReprobeRequested = true;
          if (state === 'up-to-date') publish(isOnline() ? 'pending' : 'offline');
          if (syncOnWrite) schedule();
          else if (maintenanceTimer === null && state === 'pending') {
            if (nextMaintenanceAt === null) nextMaintenanceAt = now() + MAINTENANCE_INTERVAL_MS;
            armMaintenanceTimer();
          }
        }
      });
    }
    watchEvents();
    return synchronize();
  }

  function hold(token) {
    if (typeof token !== 'string' || !SAFE_TOKEN.test(token)) throw Error('shared-sync-hold-token');
    if (disposed) return;
    holds.add(token);
    clearMaintenance();
    publish('paused', null);
  }

  function release(token) {
    if (typeof token !== 'string' || !SAFE_TOKEN.test(token)) return;
    if (holds.delete(token) && !held()) {
      publish('pending');
      if (syncOnWrite || !initialSyncDone || isOverdue()) schedule();
      else armMaintenanceTimer();
    }
  }

  async function drain() {
    const settled = await Promise.allSettled([flight, reserveFlight, closeFlight, departure?.final]);
    const failure = settled.find(row => row.status === 'rejected');
    if (failure) throw failure.reason;
    return settled[0].value;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearWake();
    clearMaintenance();
    stopEvents();
    holds.clear();
    if (unsubscribeStore) {
      try { unsubscribeStore(); } catch { /* adapter owns subscription cleanup */ }
      unsubscribeStore = null;
    }
    if (unsubscribeIntent) {
      try { unsubscribeIntent(); } catch { /* adapter owns subscription cleanup */ }
      unsubscribeIntent = null;
    }
    listeners.clear();
    state = 'disposed';
    lastError = null;
  }

  async function syncIntents({entries = [], after = 0, limit = 500} = {}) {
    if (disposed || !attached || !intentClient || held() || !isOnline()) {
      return {supported: false, acks: [], entries: [], headServerSeq: after, hasMore: false};
    }
    let acks = [];
    if (Array.isArray(entries) && entries.length > 0) {
      const pushed = await intentClient.push(entries);
      if (pushed?.supported === false) {
        return {supported: false, acks: [], entries: [], headServerSeq: after, hasMore: false};
      }
      acks = Array.isArray(pushed?.acks) ? pushed.acks : [];
    }
    const pulled = await intentClient.pull({after, limit});
    if (pulled?.supported === false) {
      return {supported: false, acks, entries: [], headServerSeq: after, hasMore: false};
    }
    return {
      supported: true,
      acks,
      entries: Array.isArray(pulled?.entries) ? pulled.entries : [],
      headServerSeq: pulled?.headServerSeq ?? after,
      hasMore: pulled?.hasMore === true,
    };
  }

  return Object.freeze({
    hooks: Object.freeze({getSyncState, getSyncError, subscribeSyncState, isPaired, canRequestNewCards:isPaired, isOnline, syncIntents}),
    getSyncState,
    getSyncError,
    subscribeSyncState,
    isPaired,
    attach,
    synchronize,
    syncIntents,
    reserveNewPermits,
    flushBeforeClose,
    resumeAfterPairing() { if (!disposed) { intentEndpointSupported = true; intentReprobeRequested = true; transport?.resumeAfterPairing();publish('idle'); } },
    hold,
    release,
    drain,
    dispose,
  });
}
