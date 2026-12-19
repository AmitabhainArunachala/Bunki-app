/** Background session audio preloader + rolling look-ahead for seamless study sessions.
 *
 * Pure and runtime-neutral: no DOM, network or storage globals. Coordinates two tiers:
 *  1. Rolling look-ahead (next N upcoming cards during study, promoted to head of queue);
 *  2. Full-day due/scheduled card preloading (morning / session-start warm-up, resumable
 *     via the local clip cache, with live progress, pause/resume, foreground yielding,
 *     and strict cost & rate-limit pacing).
 *
 * Never plays audio, never fires when unpaired/offline/stopped, and pauses gracefully
 * on budget or rate-limit refusals without nagging the learner.
 */
import {flightKey} from './speak-join.mjs';
import {cardSpeakTarget, cardVoiceProfile, speechInputFor, cardSpeakEligible} from './speak-keys.mjs';

const WINDOW_MS = 60000;
const BUDGET_STOPS = new Set(['budget-exhausted', 'day-budget']);
const AUTH_STOPS = new Set(['authentication-required', 'auth-required', 'not-paired', 'update-required']);
const OFFLINE_STOPS = new Set(['offline', 'network-failed']);
const SERVICE_STOPS = new Set(['voice-unavailable', 'voice-timeout', 'server-failed', 'voice-access',
  'voice-service', 'voice-media', 'voice-storage', 'voice-setup']);
const SERVER_REFUSAL_CODES = new Set([...BUDGET_STOPS, ...AUTH_STOPS, ...SERVICE_STOPS, 'request-rate-limit']);

function refusalCodeOf(reply) {
  const raw = typeof reply?.error === 'string' && reply.error ? reply.error : null;
  if (raw && (BUDGET_STOPS.has(raw) || AUTH_STOPS.has(raw))) return raw;
  if (reply?.status === 429 || raw === 'request-rate-limit' || raw?.endsWith('-rate-limit')) {
    return 'request-rate-limit';
  }
  return raw || 'speak-failed';
}

function guidOf(entry) {
  if (typeof entry?.guid === 'string' && entry.guid) return entry.guid;
  if (typeof entry?.noteGuid === 'string' && entry.noteGuid) return entry.noteGuid;
  try {
    const tuple = JSON.parse(entry?.taskKey);
    if (Array.isArray(tuple) && typeof tuple[0] === 'string' && tuple[0]) return tuple[0];
  } catch {}
  return null;
}

/** Collect ordered, deduplicated speech items for a list of study entries. */
export function collectSpeechItems(entries, {allowDynamic = true, maxItems = Infinity} = {}) {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const items = [];
  const seen = new Set();
  for (const entry of entries) {
    if (items.length >= maxItems) break;
    if (!entry) continue;
    const guid = guidOf(entry);
    if (!guid) continue;
    const target = allowDynamic ? cardSpeakTarget(entry) : cardSpeakEligible(entry);
    if (!target?.text) continue;
    let speechInput;
    try { speechInput = speechInputFor(target.text, cardVoiceProfile(entry)); } catch { continue; }
    const key = flightKey(guid, speechInput);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    items.push({key, target: guid, speechInput, taskKey: entry.taskKey ?? null, allowlisted: !!cardSpeakEligible(entry)});
  }
  return items;
}

export function createSessionPreloader({
  prefetch,
  has = () => false,
  verifyCached = null,
  online = () => true,
  canRun = () => true,
  concurrency = 1,
  lookAheadCount = 2,
  maxMissesPerMin = 6,
  maxRequestsPerMin = 30,
  rateLimitCooldownMs = 60000,
  foregroundCooldownMs = 0,
  now = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = id => clearTimeout(id),
  onProgress = () => {},
} = {}) {
  if (typeof prefetch !== 'function') throw new TypeError('prefetch must be a function');
  // A synchronous has() is only a hint when a verifier is supplied: it may outlive the bytes on disk.
  const verifier = typeof verifyCached === 'function' ? verifyCached : null;
  const maxConcurrent = Math.max(1, Math.min(4, Number.isInteger(concurrency) ? concurrency : 1));
  const aheadLimit = Math.max(1, Math.min(8, Number.isInteger(lookAheadCount) ? lookAheadCount : 2));
  const fgCooldown = Number.isFinite(foregroundCooldownMs) && foregroundCooldownMs > 0 ? foregroundCooldownMs : 0;

  let disposed = false;
  let userPaused = false;
  let savePaused = false;
  let manualActive = false;
  let hardStop = null;       // null | 'budget-stopped' | 'unpaired' | 'offline'
  let hardReason = null;
  let retryAt = null;
  let wakeTimer = null;
  let cooldownUntil = 0;
  let cooldownTimer = null;
  let rateLimitStrikes = 0;
  let servicePaused = false;
  let foregroundCount = 0;

  const dayItems = new Map();     // key -> item (ordered)
  const lookItems = new Map();    // key -> item (high-priority rolling look-ahead)
  const completed = new Set();    // keys confirmed ready (cached or fetched)
  const skipped = new Set();      // keys skipped (e.g., 404 not-in-release)
  const failed = new Set();       // keys with transient errors (retryable on resume)
  // Keys whose device verification failed. Retried (verification only) after failed.clear(),
  // even when has() now says false, so a restored row can be confirmed without a fetch.
  const needsVerify = new Set();
  const inFlight = new Map();     // key -> {controller, tier}
  const verifying = new Map();    // key -> token for a fresh device check (no network budget)

  let cachedCount = 0;
  let fetchedCount = 0;
  let serverHits = 0;
  let serverMisses = 0;

  const requestTimes = [];        // timestamps of network requests in the last 60s
  const missTimes = [];           // timestamps of newly synthesized server misses in the last 60s

  const pruneWindows = at => {
    const cutoff = at - WINDOW_MS;
    while (requestTimes.length && requestTimes[0] <= cutoff) requestTimes.shift();
    while (missTimes.length && missTimes[0] <= cutoff) missTimes.shift();
  };

  const clearWake = () => {
    if (wakeTimer !== null) {
      clearTimer(wakeTimer);
      wakeTimer = null;
    }
  };

  const clearCooldown = () => {
    if (cooldownTimer !== null) {
      clearTimer(cooldownTimer);
      cooldownTimer = null;
    }
  };

  const scheduleWake = targetAt => {
    if (disposed || !Number.isFinite(targetAt)) return;
    if (retryAt === null || targetAt > retryAt) retryAt = targetAt;
    clearWake();
    const delay = Math.max(10, retryAt - now());
    wakeTimer = setTimer(() => {
      wakeTimer = null;
      if (retryAt !== null && now() >= retryAt) retryAt = null;
      pump();
    }, delay);
  };

  const scheduleCooldown = targetAt => {
    if (disposed || !Number.isFinite(targetAt)) return;
    if (targetAt > cooldownUntil) cooldownUntil = targetAt;
    clearCooldown();
    const delay = Math.max(10, cooldownUntil - now());
    cooldownTimer = setTimer(() => {
      cooldownTimer = null;
      pump();
    }, delay);
  };

  const isLocalCached = item => {
    try { return has(item.target, item.speechInput) === true; } catch { return false; }
  };

  const allPendingDone = () => {
    for (const key of dayItems.keys()) {
      if (!completed.has(key) && !skipped.has(key) && !failed.has(key)) return false;
    }
    return true;
  };

  function computeState() {
    if (disposed) return 'idle';
    if (hardStop) return hardStop;
    if (userPaused || savePaused) return 'paused';
    if (servicePaused) return 'paused';
    const total = dayItems.size;
    if (total === 0 && lookItems.size === 0 && inFlight.size === 0 && verifying.size === 0) return 'idle';
    if (retryAt !== null && retryAt > now()) return 'rate-limited';
    if (inFlight.size > 0 || verifying.size > 0) return 'running';
    if (total > 0 && allPendingDone()) return 'done';
    for (const key of lookItems.keys()) {
      if (!completed.has(key) && !skipped.has(key) && !failed.has(key)) return 'running';
    }
    return total > 0 ? 'paused' : 'idle';
  }

  function snapshot() {
    const total = dayItems.size;
    let ready = 0;
    for (const key of dayItems.keys()) if (completed.has(key)) ready += 1;
    let skippedDay = 0;
    for (const key of dayItems.keys()) if (skipped.has(key)) skippedDay += 1;
    let failedDay = 0;
    for (const key of dayItems.keys()) if (failed.has(key)) failedDay += 1;
    return Object.freeze({
      state: computeState(),
      total,
      ready,
      cached: cachedCount,
      fetched: fetchedCount,
      serverHits,
      serverMisses,
      skipped: skippedDay,
      failed: failedDay,
      inFlight: inFlight.size,
      pausedReason: savePaused ? 'save-failed' : hardReason,
      retryAt,
    });
  }

  const emit = () => {
    if (disposed) return;
    try { onProgress(snapshot()); } catch {}
  };

  function nextCandidate() {
    // Tier 1: rolling look-ahead items first (highest priority for immediate seamless study).
    for (const [key, item] of lookItems) {
      if (completed.has(key) || skipped.has(key) || failed.has(key) || inFlight.has(key) || verifying.has(key)) continue;
      // A failed device check is retried as a check, never as a fetch, so an evicted clip is not bought again.
      if (verifier && needsVerify.has(key)) return {item, tier: 'lookahead', verify: true};
      if (isLocalCached(item)) {
        // A warm hint only earns a fresh device check; it can no longer report the clip ready by itself.
        if (verifier) return {item, tier: 'lookahead', verify: true};
        completed.add(key);
        if (dayItems.has(key)) cachedCount += 1;
        lookItems.delete(key);
        continue;
      }
      return {item, tier: 'lookahead'};
    }
    // Tier 2: full day's due/scheduled cards in study order.
    for (const [key, item] of dayItems) {
      if (completed.has(key) || skipped.has(key) || failed.has(key) || inFlight.has(key) || verifying.has(key)) continue;
      if (verifier && needsVerify.has(key)) return {item, tier: 'day', verify: true};
      if (isLocalCached(item)) {
        if (verifier) return {item, tier: 'day', verify: true};
        completed.add(key);
        cachedCount += 1;
        continue;
      }
      return {item, tier: 'day'};
    }
    return null;
  }

  function verifyCandidate(item) {
    if (!verifier || verifying.has(item.key)) return;
    const token = {};
    verifying.set(item.key, token);
    Promise.resolve().then(() => verifier(item.target, item.speechInput)).then(ok => {
      if (verifying.get(item.key) !== token) return;
      verifying.delete(item.key);
      if (disposed) return;
      if (ok === true) {
        needsVerify.delete(item.key);
        completed.add(item.key);
        lookItems.delete(item.key);
        if (dayItems.has(item.key)) cachedCount += 1;
      } else {
        // The hint was stale or the check could not read usable bytes. Never buy a replacement automatically;
        // the day item (or a promoted look-ahead item) stays queued for an explicit resume, which retries only
        // this verification even if has() has since turned false.
        needsVerify.add(item.key);
        failed.add(item.key);
        savePaused = true;
        abortAll();
      }
      pump();
    }, () => {
      if (verifying.get(item.key) !== token) return;
      verifying.delete(item.key);
      if (disposed) return;
      needsVerify.add(item.key);
      failed.add(item.key);
      savePaused = true;
      abortAll();
      pump();
    });
  }

  function rateLimitWaitUntil(at) {
    pruneWindows(at);
    if (retryAt !== null && retryAt > at) return retryAt;
    let wait = null;
    if (maxRequestsPerMin > 0 && requestTimes.length >= maxRequestsPerMin) {
      wait = requestTimes[0] + WINDOW_MS;
    }
    if (maxMissesPerMin > 0 && missTimes.length >= maxMissesPerMin) {
      const missWait = missTimes[0] + WINDOW_MS;
      wait = wait === null ? missWait : Math.max(wait, missWait);
    }
    return wait;
  }

  function inFlightWouldExceedBudget() {
    if (inFlight.size === 0) return false;
    if (maxRequestsPerMin > 0 && requestTimes.length + inFlight.size >= maxRequestsPerMin) return true;
    if (maxMissesPerMin > 0 && missTimes.length + inFlight.size >= maxMissesPerMin) return true;
    return false;
  }

  function applyRefusal(code, item = null) {
    if (!code) return;
    if (SERVICE_STOPS.has(code)) {
      // A service failure can already have cost a synthesis. Do not spend
      // the rest of the queue on it or schedule an automatic retry.
      servicePaused = true;
      abortAll();
      return;
    }
    if (BUDGET_STOPS.has(code)) {
      hardStop = 'budget-stopped';
      hardReason = code;
      abortAll();
      return;
    }
    if (AUTH_STOPS.has(code)) {
      hardStop = 'unpaired';
      hardReason = code;
      abortAll();
      return;
    }
    if (OFFLINE_STOPS.has(code)) {
      hardStop = 'offline';
      hardReason = code;
      abortAll();
      return;
    }
    if (code === 'request-rate-limit') {
      rateLimitStrikes = Math.min(rateLimitStrikes + 1, 3);
      abortAll();
      scheduleWake(now() + rateLimitCooldownMs * (2 ** (rateLimitStrikes - 1)));
      return;
    }
    if (code === 'not-in-release' && item) {
      skipped.add(item.key);
      lookItems.delete(item.key);
      return;
    }
    if (item && code !== 'aborted') {
      failed.add(item.key);
      lookItems.delete(item.key);
    }
  }

  function abortAll() {
    for (const active of inFlight.values()) {
      active.abortedLocally = true;
      try { active.controller.abort(); } catch {}
    }
  }

  function abortDayInFlight(foregroundKey) {
    for (const [key,active] of inFlight) {
      if (active.tier !== 'day' || key === foregroundKey) continue;
      active.abortedLocally = true;
      try { active.controller.abort(); } catch {}
    }
  }

  function pump() {
    if (disposed || userPaused || savePaused || hardStop || servicePaused) { emit(); return; }
    if (!manualActive && !canRun()) { emit(); return; }
    if (!online()) {
      if (dayItems.size > 0 || lookItems.size > 0) {
        hardStop = 'offline';
        hardReason = 'offline';
      }
      emit();
      return;
    }
    // Always yield to active foreground user presses and brief post-speech cooldown so live study has full headroom.
    if (foregroundCount > 0) { emit(); return; }
    const startAt = now();
    if (cooldownUntil > startAt) {
      scheduleCooldown(cooldownUntil);
      emit();
      return;
    }

    // An unsettled device check holds the queue: never start a new background prefetch or duplicate
    // verification until it settles, or a re-entrant pump could skip past the clip being checked.
    if (verifying.size > 0) { emit(); return; }

    let launched = false;
    while (inFlight.size < maxConcurrent) {
      const candidate = nextCandidate();
      if (!candidate) break;
      const {item, tier} = candidate;
      if (candidate.verify) {
        // The device check is local, so it does not wait for the network budget. One at a time keeps the queue
        // ordered and makes a stale hint pause before any later card is fetched.
        verifyCandidate(item);
        break;
      }
      const at = now();
      const waitUntil = rateLimitWaitUntil(at);
      if (waitUntil !== null && waitUntil > at) {
        scheduleWake(waitUntil);
        break;
      }
      if (inFlightWouldExceedBudget()) break;
      const controller = new AbortController();
      const flight = {controller, tier, abortedLocally: false};
      inFlight.set(item.key, flight);
      launched = true;

      Promise.resolve().then(() => prefetch(item.target, item.speechInput, {signal: controller.signal, background: true}))
        .then(reply => {
          const wasAbortedLocally = flight.abortedLocally === true || controller.signal.aborted === true;
          if (inFlight.get(item.key) === flight) inFlight.delete(item.key);
          if (disposed) return;
          if (reply?.ok === true) {
            // Count the actual request below even if the device refused the
            // write. Stop preparation until explicit resume. Never auto-rebuy.
            if (reply.offlineReady === false) {
              failed.add(item.key);
              savePaused = true;
              abortAll();
            } else {
              completed.add(item.key);
            }
            lookItems.delete(item.key);
            if (reply.cache === 'local') {
              if (dayItems.has(item.key)) cachedCount += 1;
            } else {
              rateLimitStrikes = 0;
              requestTimes.push(now());
              if (dayItems.has(item.key)) fetchedCount += 1;
              if (reply.cache === 'hit') serverHits += 1;
              else if (reply.cache === 'miss') {
                serverMisses += 1;
                missTimes.push(now());
              }
            }
          } else {
            const code = refusalCodeOf(reply);
            if (SERVER_REFUSAL_CODES.has(code)) {
              requestTimes.push(now());
              applyRefusal(code, item);
            } else if (!wasAbortedLocally && code !== 'aborted') {
              if (!OFFLINE_STOPS.has(code)) requestTimes.push(now());
              applyRefusal(code, item);
            }
          }
          pump();
        }, () => {
          const wasAbortedLocally = flight.abortedLocally === true || controller.signal.aborted === true;
          if (inFlight.get(item.key) === flight) inFlight.delete(item.key);
          if (!disposed) {
            if (!wasAbortedLocally) {
              failed.add(item.key);
              lookItems.delete(item.key);
            }
            pump();
          }
        });
    }
    if (launched || inFlight.size === 0) emit();
  }

  return Object.freeze({
    /** Queue today's due/scheduled cards for background preloading (resumable via local cache). */
    preloadDay(items, {manual = false} = {}) {
      if (disposed) return snapshot();
      if (manual) {
        manualActive = true;
        userPaused = false;
        savePaused = false;
        servicePaused = false;
        if (hardStop === 'offline' && online()) { hardStop = null; hardReason = null; }
        failed.clear();
      }
      let addedCached = 0;
      for (const item of Array.isArray(items) ? items : []) {
        if (!item?.key || dayItems.has(item.key)) continue;
        dayItems.set(item.key, item);
        if (!verifier && !completed.has(item.key) && isLocalCached(item)) {
          completed.add(item.key);
          cachedCount += 1;
          addedCached += 1;
        }
      }
      if (addedCached > 0 || dayItems.size > 0) pump();
      return snapshot();
    },
    /** Promote the next N upcoming study cards for immediate rolling look-ahead. */
    lookAhead(items) {
      if (disposed) return snapshot();
      lookItems.clear();
      let count = 0;
      for (const item of Array.isArray(items) ? items : []) {
        if (count >= aheadLimit) break;
        if (!item?.key) continue;
        count += 1;
        if (completed.has(item.key) || skipped.has(item.key) || failed.has(item.key)) continue;
        if (!verifier && isLocalCached(item)) {
          completed.add(item.key);
          if (dayItems.has(item.key)) cachedCount += 1;
          continue;
        }
        lookItems.set(item.key, item);
      }
      pump();
      return snapshot();
    },
    /** Foreground speak started: hold launching new background requests and yield any day-tier work. */
    beginForeground(key) {
      foregroundCount += 1;
      clearCooldown();
      abortDayInFlight(key);
    },
    /** Foreground speak settled: resume background pumping after any configured cooldown. */
    endForeground() {
      if (foregroundCount > 0) foregroundCount -= 1;
      if (foregroundCount === 0 && !disposed) {
        if (fgCooldown > 0) scheduleCooldown(now() + fgCooldown);
        else pump();
      }
    },
    canPrefetch(recovered=false) {
      return (!servicePaused || recovered) && !(retryAt !== null && retryAt > now());
    },
    /** Observe a foreground reply so hard refusals/misses keep pacing & stop rules synchronized. */
    observeReply(reply) {
      if (disposed || !reply || typeof reply !== 'object') return;
      if (reply.ok === true) {
        if (reply.cache === 'miss') {
          servicePaused = false;
          missTimes.push(now());
        }
        if (reply.cache === 'hit' || reply.cache === 'miss') {
          rateLimitStrikes = 0;
          requestTimes.push(now());
          if (hardStop === 'unpaired' || hardStop === 'offline') {
            hardStop = null;
            hardReason = null;
          }
        }
        return;
      }
      if (typeof reply.error === 'string' || reply.status === 429) applyRefusal(refusalCodeOf(reply), null);
      emit();
    },
    /** Network connectivity came back: resume automatically if paused only for offline. */
    onOnline() {
      if (disposed) return;
      if (hardStop === 'offline') {
        hardStop = null;
        hardReason = null;
        pump();
      }
    },
    /** Pairing restored: clear unpaired stop state. */
    restore() {
      if (disposed) return;
      if (hardStop === 'unpaired') {
        hardStop = null;
        hardReason = null;
        pump();
      }
    },
    pause() {
      if (disposed) return snapshot();
      userPaused = true;
      clearWake();
      clearCooldown();
      abortAll();
      emit();
      return snapshot();
    },
    resume() {
      if (disposed) return snapshot();
      userPaused = false;
      savePaused = false;
      servicePaused = false;
      manualActive = true;
      failed.clear();
      if (hardStop === 'offline' && online()) { hardStop = null; hardReason = null; }
      // Pause/resume must not erase a server-imposed cooldown.
      if (retryAt !== null && retryAt <= now()) retryAt = null;
      cooldownUntil = 0;
      clearWake();
      clearCooldown();
      pump();
      return snapshot();
    },
    snapshot,
    dispose() {
      disposed = true;
      clearWake();
      clearCooldown();
      abortAll();
      inFlight.clear();
      verifying.clear();
      needsVerify.clear();
      dayItems.clear();
      lookItems.clear();
    },
  });
}
