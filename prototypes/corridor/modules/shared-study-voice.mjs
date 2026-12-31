/** Study voice bridge (ENGINE-ONE.6): connects Nihongo Study's canonical speech hooks
 * (`window.nihongoSpeak` inside the embedded study frame) to Bunki's voice and shared device
 * clip store (voice-clip-store.mjs).
 *
 * VOICE.NOPAIR (2026-12-19): `openBunkiStudyVoice()` asks the app's own origin
 * (voice-client.mjs, appVoiceEndpoint), with no pairing and no token. Card speakers,
 * speak-on-reveal and its speaker buttons call `POST <own origin>/v1/audio/speak`, sharing the
 * offline clip cache and stopping any parent Bunki playback before study speaks (single-voice
 * arbitration). Every in-flight request aborts cleanly on card change, leave, or frame unload.
 * A page with no http(s) origin, or a host that serves files only, has no voice: it resolves
 * `null` and the study screen stays silent, never falling back to device `speechSynthesis`.
 *
 * The recordings the host carries as files come first here too (`recordings`, voice-client.mjs, createRecordings): a card's
 * sentence by its very words, a looked-up word by its spelling and the reading its box prints (shared-frame.mjs). While
 * the host makes nothing new, a text without a recording is told as `recording-missing`, the study screen's own calm
 * line; the same press asks nobody a second time.
 *
 * `createStudyVoiceBridge` still takes the older bearer credential (`credentialRequired`, a
 * pairing's speak-only token) for a server that wants one. */
import { createClipStore, createIndexedDbClipStorage } from './voice-clip-store.mjs';
import { appVoiceEndpoint, isVoiceServer } from './voice-client.mjs';
import { isVoiceKey } from './nihongo-speech/audio/speech-text.mjs';
import { activeVoiceLayer } from './voice-layer.mjs';
import { createVoiceLevel } from './voice-level.mjs';

export const SPEAK_DEADLINE_MS = 20000;
const LEVEL_WAIT_MS = 1500;
const LEVEL_CACHE_MAX = 8;
const STORE_WAIT_MS = 250;
const LIST_WAIT_MS = 1500;
const FILE_WAIT_MS = 4000;
const VOICE_TOKEN = /^nsrs_(dev|prod)_([A-Za-z0-9_-]{4,512})\.([a-f0-9]{64})$/;
const VOICE_INSTALLATION = /^bunki-[a-f0-9]{32}$/;
const CARD_GUID = /^nsrs-[a-z]-[0-9a-f]{12}$/;
const NO_ANSWER = Symbol('no-answer');
/** Bytes may cross the frame's own realm: a typed-array check must not depend on this realm's constructor. */
const isBytes = (value) => Object.prototype.toString.call(value) === '[object Uint8Array]';
/** The refusal codes the paired Worker's speak route documents, by HTTP status. A body naming any other code is not
 * that status's refusal, so the status's own code stands: a detail, a primitive or an unrelated endpoint's refusal
 * never reaches the frame. */
const SPEAK_REFUSALS = new Map([
  [400, new Set(['speech-input-invalid', 'speech-input-not-normal', 'japanese-only', 'profile-not-approved'])],
  [401, new Set(['authentication-required'])],
  [402, new Set(['budget-exhausted'])],
  [404, new Set(['not-in-release'])],
  [413, new Set(['speech-input-too-large'])],
  [426, new Set(['update-required'])],
  [429, new Set(['request-rate-limit', 'day-budget'])],
  [500, new Set(['server-failed'])],
  [502, new Set(['voice-unavailable'])],
  [503, new Set(['voice-unavailable'])],
  [504, new Set(['voice-timeout'])],
]);
const SPEAK_FALLBACK = new Map([
  [401, 'authentication-required'],
  [426, 'update-required'],
  [429, 'request-rate-limit'],
  [500, 'server-failed'],
  [502, 'server-failed'],
  [503, 'server-failed'],
  [504, 'server-failed'],
]);
const refusalCode = (status, body) => {
  const known = SPEAK_REFUSALS.get(status);
  return known && typeof body?.error === 'string' && known.has(body.error)
    ? body.error
    : SPEAK_FALLBACK.get(status) || 'speak-failed';
};
const HTTP_ORIGIN = /^https?:\/\/[^/\s]+$/u;
// a host with no voice route after all: the study screen names it as "no new sentences"
const NO_ROUTE = new Set([404, 405, 501]);

const failure = (error) => ({ ok: false, error });
const withRawBytes = (reply, bytes) => {
  if (isBytes(bytes)) {
    Object.defineProperty(reply, 'rawBytes', { value: bytes, enumerable: false, configurable: true });
  }
  return reply;
};
function base64Bytes(bytes) {
  let binary = '';
  for (let at = 0; at < bytes.length; at += 32768) {
    binary += String.fromCharCode(...bytes.subarray(at, at + 32768));
  }
  return globalThis.btoa(binary);
}

/** Verify that a stored voice token is a real scoped `bunki-` speak-only credential. */
export function isValidVoiceCredential(token, scope) {
  const match = typeof token === 'string' && token.length <= 2048 ? VOICE_TOKEN.exec(token) : null;
  if (!match || !scope || typeof scope !== 'object' || !VOICE_INSTALLATION.test(scope.installation || '')) return false;
  if (match[1] !== (scope.environment === 'prod' ? 'prod' : 'dev')) return false;
  try {
    const encoded = match[2].replace(/-/g, '+').replace(/_/g, '/');
    const tuple = JSON.parse(globalThis.atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=')));
    return (
      Array.isArray(tuple) &&
      tuple.length === 3 &&
      tuple[0] === scope.environment &&
      tuple[1] === scope.learner &&
      tuple[2] === scope.installation
    );
  } catch {
    return false;
  }
}

/** Share Bunki's `${voiceKey}|${text}` clip key for single-segment speech so clips heard in
 * Bunki's Reader/Dictionary replay offline inside Study (and vice versa). */
export function clipKeyForSpeak(target, speechInput) {
  if (typeof target !== 'string' || !speechInput || !Array.isArray(speechInput.segments) || !speechInput.segments.length) {
    return null;
  }
  const voiceKey = isVoiceKey(target) ? target : CARD_GUID.test(target) ? `card:${target}` : null;
  if (!voiceKey) return null;
  if (speechInput.segments.length === 1 && typeof speechInput.segments[0]?.text === 'string' && speechInput.segments[0].text) {
    return `${voiceKey}|${speechInput.segments[0].text}`;
  }
  return typeof speechInput.inputKey === 'string' && speechInput.inputKey ? `${voiceKey}|${speechInput.inputKey}` : null;
}

const settled = (work, ms) =>
  new Promise((resolve) => {
    const timer = setTimeout(() => resolve(NO_ANSWER), ms);
    Promise.resolve()
      .then(work)
      .then(
        (value) => {
          clearTimeout(timer);
          resolve(value ?? null);
        },
        () => {
          clearTimeout(timer);
          resolve(null);
        },
      );
  });

function watchDeadline({ ms, now, setTimer, clearTimer, onWake }, expire) {
  const at = now() + ms;
  let timer = null;
  let unwatch = null;
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    if (timer !== null) clearTimer(timer);
    timer = null;
    try {
      unwatch?.();
    } catch {
      /* ignore wake cleanup errors */
    }
    unwatch = null;
  };
  const arm = (wait) => {
    if (timer !== null) clearTimer(timer);
    timer = setTimer(() => {
      timer = null;
      check();
    }, wait);
  };
  function check() {
    if (done) return;
    const left = at - now();
    if (left <= 0) {
      end();
      expire();
      return;
    }
    arm(left);
  }
  try {
    unwatch = onWake(check) ?? null;
  } catch {
    unwatch = null;
  }
  arm(ms);
  return end;
}

function pageWakes(win) {
  return (listener) => {
    if (!win) return () => {};
    const visible = () => {
      try {
        if (win.document?.visibilityState !== 'hidden') listener();
      } catch {
        /* ignore */
      }
    };
    const targets = [
      [win.document, 'visibilitychange', visible],
      [win, 'pageshow', listener],
      [win, 'focus', listener],
      [win, 'online', listener],
    ].filter(([target]) => typeof target?.addEventListener === 'function');
    for (const [target, type, fn] of targets) target.addEventListener(type, fn);
    return () => {
      for (const [target, type, fn] of targets) target.removeEventListener(type, fn);
    };
  };
}

/** Build the `window.nihongoSpeak`-compatible bridge for an embedded study frame. */
export function createStudyVoiceBridge({
  origin,
  getCredential = null,
  credentialRequired = true,
  hasVoice = null,
  fetch: request = globalThis.fetch?.bind(globalThis),
  clips = null,
  online = () => globalThis.navigator?.onLine !== false,
  onBeforeSpeak = null,
  onAuthEnded = null,
  storeWaitMs = STORE_WAIT_MS,
  levelWaitMs = LEVEL_WAIT_MS,
  timeoutMs = SPEAK_DEADLINE_MS,
  now = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
  onWake = pageWakes(globalThis),
  level = null,
  recordings = null,
  makesNew = () => true,
  noneNew = null,
  recheck = null,
} = {}) {
  let disposed = false;
  const missing = new Set();   // clip keys the host has not, as it said while it makes nothing new
  // Its screen is out of sight (setQuiet): nothing answered may sound until it is shown again.
  let quiet = false;
  // The one device read that outlived its bound. While it is still outstanding no new database read starts; a
  // warm in-page hit is still served, and the marker clears as soon as that read settles, not for the whole page.
  let stalledRead = null;
  const inflight = new Set();
  const listeners = new Set();
  const levelled = new Map();
  const saving = new Map();
  // One request per clip. Each joined call retains its own interest until departure.
  const flights = new Map();

  const beginRead = (work) => (stalledRead ? null : Promise.resolve().then(work));
  function noteStalled(read) {
    stalledRead = read;
    const clear = () => {
      if (stalledRead === read) stalledRead = null;
    };
    read.then(clear, clear);
  }
  const localReply = (clip) =>
    withRawBytes(
      {
        ok: true,
        contentType: clip.contentType || 'audio/mpeg',
        voice: clip.voiceId ?? null,
        cache: 'local',
      },
      clip.bytes,
    );
  const sameBytes = (left, right) => {
    if (!isBytes(left) || !isBytes(right) || left.length !== right.length) return false;
    for (let at = 0; at < left.length; at += 1) if (left[at] !== right[at]) return false;
    return true;
  };
  const withOfflineReady = (reply, ready) => {
    if (!reply || typeof reply !== 'object') return reply;
    const out = { ...reply, offlineReady: ready === true };
    if (isBytes(reply.rawBytes)) withRawBytes(out, reply.rawBytes);
    return out;
  };
  function durableMatches(kept, reply) {
    return (
      !!kept &&
      isBytes(kept.bytes) &&
      sameBytes(kept.bytes, reply?.rawBytes) &&
      String(kept.contentType || '') === String(reply?.contentType || '')
    );
  }

  // voice-level caches by object identity. Reuse only the same key, voice, encoding and bytes.
  function levelClip(key, reply) {
    const old = key && levelled.get(key);
    const same = old && old.voiceId === reply.voice && old.contentType === reply.contentType &&
      sameBytes(old.bytes, reply.rawBytes);
    const clip = same ? old : {
      bytes: new Uint8Array(reply.rawBytes), contentType: reply.contentType, voiceId: reply.voice,
    };
    if (key) {
      levelled.delete(key);
      levelled.set(key, clip);
      if (levelled.size > LEVEL_CACHE_MAX) levelled.delete(levelled.keys().next().value);
    }
    return clip;
  }

  // A foreground answer can still be waiting on storage or loudness when the room goes away.
  // Retire just this listener. A shared request or silent prefetch keeps its own lifetime.
  async function audible(answer, target, speechInput, signal) {
    let retired = false;
    let stop;
    const cut = new Promise((resolve) => {
      stop = () => { retired = true; resolve(NO_ANSWER); };
    });
    const stopped = () => retired || disposed || quiet || signal?.aborted;
    if (stopped()) return failure('aborted');
    listeners.add(stop);
    signal?.addEventListener('abort', stop, { once: true });
    let timer = null;
    try {
      const reply = await Promise.race([answer, cut]);
      if (stopped()) return failure('aborted');
      if (!level || reply?.ok !== true || !isBytes(reply.rawBytes)) return reply;
      const key = clipKeyForSpeak(target, speechInput);
      const clip = levelClip(key, reply);
      const limit = new Promise((resolve) => { timer = setTimer(() => resolve(NO_ANSWER), levelWaitMs); });
      let sound;
      try {
        sound = await Promise.race([level.prepare(clip), cut, limit]);
      } catch {
        sound = null;
      }
      if (stopped() || !sound || sound === NO_ANSWER) {
        if (key && levelled.get(key) === clip) levelled.delete(key);
        return stopped() ? failure('aborted') : reply;
      }
      if (sound === clip) return reply;
      const out = { ...reply, contentType: sound.contentType };
      if (typeof reply.bytes === 'string') out.bytes = base64Bytes(sound.bytes);
      return withRawBytes(out, sound.bytes);
    } finally {
      if (timer !== null) clearTimer(timer);
      listeners.delete(stop);
      signal?.removeEventListener('abort', stop);
    }
  }

  function keep(key, bytes, contentType, voiceId) {
    if (!clips || !key) return;
    try {
      const save = Promise.resolve(clips.put(key, { bytes, contentType, voiceId }))
        .catch(() => {})
        .finally(() => {
          if (saving.get(key) === save) saving.delete(key);
        });
      saving.set(key, save);
    } catch {
      /* clip cache is best-effort */
    }
  }

  /** The host's own recording of exactly these words, ready to be handed over, or null: none, or not to be had now. */
  async function recorded(target, speechInput, reading, signal) {
    const segments = speechInput?.segments;
    if (!recordings || segments?.length !== 1 || typeof segments[0]?.text !== 'string') return null;
    if (recordings.edition === null) await settled(() => recordings.ready(), LIST_WAIT_MS);
    const text = segments[0].text, voiceKey = isVoiceKey(target) ? target : `card:${target}`;
    const alone = voiceKey.startsWith('word:');
    let file = null;
    try {
      file = recordings.find({ text, reading, voiceKey, single: alone, lone: !makesNew(), ...(reading && !alone ? { word: text } : {}) });
    } catch {
      file = null;
    }
    if (!file || disposed || signal?.aborted) return null;
    const near = clips?.peek?.(file.key);
    if (isBytes(near?.bytes) && near.bytes.length) return localReply(near);
    const read = clips && clips.has?.(file.key) !== false ? beginRead(() => clips.get(file.key)) : null;
    const kept = read ? await settled(() => read, storeWaitMs) : null;
    if (kept === NO_ANSWER) noteStalled(read);
    else if (isBytes(kept?.bytes) && kept.bytes.length) return localReply(kept);
    const clip = await settled(() => recordings.load(file, { signal }), FILE_WAIT_MS);
    if (clip === NO_ANSWER || !isBytes(clip?.bytes) || !clip.bytes.length) return null;
    keep(file.key, clip.bytes, clip.contentType, clip.voiceId);
    return localReply(clip);
  }

  async function ask(target, speechInput, key, credential, { signal, over, needBase64 = true }) {
    if (disposed || signal?.aborted) return failure('aborted');
    // a bearer credential goes only to a voice server's own address; the app's own origin needs none
    const allowed = credentialRequired ? isVoiceServer(origin) : HTTP_ORIGIN.test(origin || '');
    if (!allowed || typeof request !== 'function') return failure('server-missing');
    const lost = () => failure(disposed ? 'aborted' : over() ? 'voice-timeout' : 'network-failed');
    try {
      await recheck?.();
    } catch {
      /* what was known stands */
    }
    if (disposed || signal?.aborted) return failure('aborted');
    const none = () => {
      if (key) missing.add(key);
      return failure('recording-missing');
    };
    if (!makesNew()) {
      // The host can refresh its inventory while the same Study Room stays open.
      const voiceKey = isVoiceKey(target) ? target : `card:${target}`;
      const kept = speechInput?.segments?.length === 1
        ? recordings?.kept?.(speechInput.segments[0].text, voiceKey)
        : null;
      if (kept === false || (kept !== true && key && missing.has(key))) return failure('recording-missing');
    }
    let response;
    try {
      response = await request(`${origin}/v1/audio/speak`, {
        method: 'POST',
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal,
        headers: {
          ...(credential ? { Authorization: credentialRequired ? `Bearer ${credential}` : credential } : {}),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...speechInput,
          ...(isVoiceKey(target) ? { voiceKey: target } : { cardGuid: target }),
        }),
      });
    } catch {
      return lost();
    }
    if (disposed || signal?.aborted) return failure('aborted');
    if (over()) return failure('voice-timeout');
    const contentType = response.headers.get('Content-Type') || '';
    if (response.status === 200 && /^audio\//i.test(contentType)) {
      let bytes;
      try {
        bytes = new Uint8Array(await response.arrayBuffer());
      } catch {
        return lost();
      }
      if (!bytes.length) return failure('invalid-response');
      const voice = response.headers.get('X-NSRS-Audio-Voice-Id') || null;
      if (disposed) return failure('aborted');
      if (over()) return failure('voice-timeout');
      // A request stopped after it left may still deliver: its late bytes are neither returned nor kept.
      if (signal?.aborted) return failure('aborted');
      if (key) keep(key, bytes, contentType, voice);
      const cache = response.headers.get('X-NSRS-Audio-Cache');
      return withRawBytes(
        {
          ok: true,
          contentType,
          ...(needBase64 ? { bytes: base64Bytes(bytes) } : {}),
          voice,
          ...(cache === 'miss' || cache === 'hit' ? { cache } : {}),
        },
        bytes,
      );
    }
    if (response.status === 426) return failure('update-required');
    if (!credentialRequired && NO_ROUTE.has(response.status)) return failure('not-in-release');
    // no pairing exists to end: a refusal of the app's own server is its refusal, never "pair again"
    if (!credentialRequired && (response.status === 401 || response.status === 403)) return failure('speak-failed');
    if (response.status === 401) {
      try {
        await onAuthEnded?.();
      } catch {
        /* pairing state cleanup is best-effort */
      }
      return failure('authentication-required');
    }
    let body;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    if (disposed) return failure('aborted');
    if (over()) return failure('voice-timeout');
    // nothing kept of it, and no credit (or no key) for a new one
    if (body?.reason === 'no-balance') noneNew?.();
    const code = refusalCode(response.status, body);
    return body?.reason === 'no-balance' || (code === 'voice-unavailable' && !makesNew()) ? none() : failure(code);
  }

  function formatReply(reply, needBase64) {
    if (!reply || reply.ok !== true) return reply;
    if (!needBase64) {
      const out = {
        ok: true,
        contentType: reply.contentType,
        voice: reply.voice ?? null,
        ...(reply.cache ? { cache: reply.cache } : {}),
      };
      return withRawBytes(out, reply.rawBytes);
    }
    if (typeof reply.bytes === 'string') return withRawBytes({ ...reply }, reply.rawBytes);
    const raw = reply.rawBytes;
    if (!isBytes(raw) || !raw.length) return failure('invalid-response');
    return withRawBytes(
      {
        ok: true,
        contentType: reply.contentType,
        bytes: base64Bytes(raw),
        voice: reply.voice ?? null,
        ...(reply.cache ? { cache: reply.cache } : {}),
      },
      raw,
    );
  }

  /** A fresh bounded device read proves the saved row, bytes and media type. It never starts a request and never
   * decides anything from this page's warm memory. */
  async function durableProof(key, reply) {
    let ready = false;
    if (reply?.ok === true && key && clips && typeof clips.readDurable === 'function') {
      const save = saving.get(key);
      if (save) {
        try {
          await save;
        } catch {
          /* a write that failed or went missing is simply not ready */
        }
      }
      if (!disposed) {
        const read = beginRead(() => clips.readDurable(key));
        if (read) {
          const kept = await settled(() => read, storeWaitMs);
          if (kept === NO_ANSWER) noteStalled(read);
          else ready = durableMatches(kept, reply);
        }
      }
    }
    return ready;
  }

  /** A background prefetch reports ready only once a fresh device read proves the saved row, bytes and media type. */
  async function finishPrefetch(key, reply, proof = null) {
    const ready = proof ? await proof : await durableProof(key, reply);
    if (disposed) return failure('aborted');
    return withOfflineReady(reply, ready);
  }

  function runSpeak(target, speechInput, { background = false, signal: externalSignal = null, reading = '' } = {}) {
    const answer = (reply) => (background ? withOfflineReady(reply, reply?.offlineReady === true) : reply);
    // Only what would sound is held back while quiet. A background prefetch never sounds and goes on as usual.
    const hushed = () => quiet && !background;
    if (disposed || hushed() || externalSignal?.aborted) return Promise.resolve(answer(failure('aborted')));
    if (!background) {
      try {
        onBeforeSpeak?.();
      } catch {
        /* never let parent stop fault block speech */
      }
    }
    if (disposed || externalSignal?.aborted) return Promise.resolve(answer(failure('aborted')));
    if (typeof target !== 'string' || (!isVoiceKey(target) && !CARD_GUID.test(target))) {
      return Promise.resolve(answer(failure('not-speakable')));
    }
    const needBase64 = !background;
    const controller = new AbortController();
    inflight.add(controller);
    const caller = { background };
    let held = null;
    const attach = (flight) => {
      held = flight;
      flight.callers.add(caller);
    };
    const release = () => {
      const flight = held;
      if (!flight || !flight.callers.delete(caller)) return;
      // No authority to begin work once the last caller has left. An already dispatched
      // deliberate request stays joinable until it settles. Disposal and forget still cut it.
      if (flight.callers.size || flight.sentByTap || flight.delivered || flights.get(flight.key) !== flight) return;
      flights.delete(flight.key);
      flight.controller.abort();
    };
    let depart;
    const departure = new Promise((resolve) => { depart = resolve; });
    const onExternalAbort = () => {
      release();
      if (!held || held.controller !== controller) controller.abort();
      depart(failure('aborted'));
    };
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });
    const due = now() + timeoutMs;
    let late = false;
    // Also settle a non-cooperative device read, credential read or transport on disposal.
    const cut = new Promise((resolve) => {
      controller.signal.addEventListener('abort', () => {
        resolve(failure(late && !disposed ? 'voice-timeout' : 'aborted'));
      }, { once: true });
    });
    const end = watchDeadline({ ms: timeoutMs, now, setTimer, clearTimer, onWake }, () => {
      late = true;
      // A waiter's deadline cannot evict the producer or a same-key replacement.
      if (held?.controller === controller && flights.get(held.key) === held) flights.delete(held.key);
      controller.abort();
    });
    const over = () => disposed || late || now() >= due;
    const work = (async () => {
      if (recordings) {
        const file = await recorded(target, speechInput, reading, controller.signal);
        if (disposed || externalSignal?.aborted || controller.signal.aborted) return failure('aborted');
        if (file) return formatReply(file, needBase64);
      }
      let key = null;
      try {
        key = clipKeyForSpeak(target, speechInput);
      } catch {
        key = null;
      }
      if (key && clips) {
        // Fast synchronous in-memory hit (zero IndexedDB round-trip), still served while a cold read is stuck.
        const peeked = typeof clips.peek === 'function' ? clips.peek(key) : null;
        if (isBytes(peeked?.bytes) && peeked.bytes.length) {
          if (disposed) return failure('aborted');
          if (over()) return failure('voice-timeout');
          const local = formatReply(localReply(peeked), needBase64);
          return background ? finishPrefetch(key, local) : local;
        }
        // If clip store index is already loaded and confirms key is absent, skip IDB wait completely.
        const knownAbsent = typeof clips.isReady === 'function' && clips.isReady() && !clips.has?.(key);
        if (!knownAbsent) {
          const read = beginRead(() => clips.get(key));
          if (read) {
            const kept = await settled(() => read, storeWaitMs);
            if (kept !== NO_ANSWER && (disposed || externalSignal?.aborted || controller.signal.aborted)) return failure('aborted');
            if (kept === NO_ANSWER) noteStalled(read);
            else if (isBytes(kept?.bytes) && kept.bytes.length) {
              if (disposed) return failure('aborted');
              if (over()) return failure('voice-timeout');
              const local = formatReply(localReply(kept), needBase64);
              return background ? finishPrefetch(key, local) : local;
            }
          }
        }
      }
      if (disposed || externalSignal?.aborted) return failure('aborted');
      if (over()) return failure('voice-timeout');
      if (key && flights.has(key)) {
        const shared = flights.get(key);
        attach(shared);
        const joined = await shared.reply;
        if (disposed || externalSignal?.aborted) return failure('aborted');
        if (shared.controller.signal.aborted && joined?.error !== 'voice-timeout') return failure('aborted');
        if (over()) return failure('voice-timeout');
        // Never start a fresh request from an abandoned or forgotten join.
        if (background) {
          return finishPrefetch(key, formatReply(joined, false), joined?.ok === true ? shared.proof : null);
        }
        return formatReply(joined, needBase64);
      }
      const staged = () => {
        const clip = key && clips?.peek?.(key);
        return isBytes(clip?.bytes) && clip.bytes.length ? localReply(clip) : null;
      };
      const produce = async () => {
        if (disposed || controller.signal.aborted) return failure('aborted');
        if (over()) return failure('voice-timeout');
        // A concurrent restore may have verified the same bytes while the old lookup was waiting.
        const ready = staged();
        if (ready) return ready;
        if (!online()) return failure('offline');
        let credential = null;
        try {
          credential = typeof getCredential === 'function' ? await getCredential() : null;
        } catch {
          if (credentialRequired) {
            return failure(disposed || controller.signal.aborted ? 'aborted' : over() ? 'voice-timeout' : 'not-paired');
          }
          credential = null;
        }
        if (disposed || controller.signal.aborted) return failure('aborted');
        if (over()) return failure('voice-timeout');
        const restored = staged();
        if (restored) return restored;
        if (typeof credential !== 'string' || !credential) {
          if (credentialRequired) return failure('not-paired');
          credential = null;
        }
        if (!online()) return failure('offline');
        // the own-origin route is asked only once the host has said it has the voice (true); one that said
        // no (false) or was not reached (null) gets no sentence request, so a file host logs no failed request
        if (typeof hasVoice === 'function') {
          let has = null;
          try {
            has = await hasVoice();
          } catch {
            has = null;
          }
          if (disposed || controller.signal.aborted) return failure('aborted');
          if (has === false) return failure('not-in-release');
          if (has !== true) return failure(over() ? 'voice-timeout' : 'network-failed');
        }
        if (held) {
          if (!held.callers.size || flights.get(key) !== held) return failure('aborted');
          held.sentByTap = [...held.callers].some((participant) => !participant.background);
        }
        return ask(target, speechInput, key, credential, {
          signal: controller.signal,
          over,
          needBase64,
        });
      };
      if (!key) {
        const reply = await produce();
        return background ? finishPrefetch(null, reply) : reply;
      }
      const mine = { key, callers: new Set(), sentByTap: false, delivered: false, reply: null, proof: null, controller };
      attach(mine);
      flights.set(key, mine);
      // Publish the shared promise before entering any user-supplied credential callback.
      mine.reply = Promise.race([Promise.resolve().then(produce), cut]).then((reply) => {
        if (reply?.ok === true) {
          mine.delivered = true;
          // The delivered bytes stay joinable by another foreground or background call until the device
          // write and a fresh bounded durable read settle; then this flight leaves for good.
          mine.proof = durableProof(key, reply);
          const settle = () => {
            if (flights.get(key) === mine) flights.delete(key);
          };
          mine.proof.then(settle, settle);
        } else if (flights.get(key) === mine) {
          flights.delete(key);
        }
        return reply;
      });
      const reply = await mine.reply;
      if (disposed || externalSignal?.aborted) return failure('aborted');
      if (background) {
        return finishPrefetch(key, formatReply(reply, false), reply?.ok === true ? mine.proof : null);
      }
      return formatReply(reply, needBase64);
    })();
    // The departed observer may finish first. Keep the producer registered, with its original
    // deadline and abortAll coverage, until the shared work itself has settled.
    const pending = Promise.race([work, cut]).finally(() => {
      end();
      release();
      inflight.delete(controller);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    });
    const result = externalSignal ? Promise.race([pending, departure]) : pending;
    return result.then((reply) => answer(disposed || hushed() || externalSignal?.aborted ? failure('aborted') : reply));
  }

  function cutInFlight() {
    for (const stop of listeners) stop();
    flights.clear();
    for (const controller of [...inflight]) {
      try {
        controller.abort();
      } catch {
        /* ignore */
      }
    }
    inflight.clear();
  }

  async function savedClip(target, speechInput) {
    if (disposed || quiet) return failure('aborted');
    if (!clips) return failure('not-cached');
    let key = null;
    try {
      key = clipKeyForSpeak(target, speechInput);
    } catch {
      key = null;
    }
    if (!key) return failure('not-cached');
    const peeked = typeof clips.peek === 'function' ? clips.peek(key) : null;
    if (isBytes(peeked?.bytes) && peeked.bytes.length) {
      return disposed ? failure('aborted') : localReply(peeked);
    }
    const knownAbsent = typeof clips.isReady === 'function' && clips.isReady() && !clips.has?.(key);
    if (knownAbsent) return failure('not-cached');
    const read = beginRead(() => clips.get(key));
    if (!read) return failure('voice-timeout');
    const kept = await settled(() => read, storeWaitMs);
    if (kept === NO_ANSWER) {
      noteStalled(read);
      return failure('voice-timeout');
    }
    if (disposed || quiet) return failure('aborted');
    if (!isBytes(kept?.bytes) || !kept.bytes.length) return failure('not-cached');
    return localReply(kept);
  }

  return Object.freeze({
    web: true,
    queuedSpeechSignal: true,
    /** `reading`: how the word is read, where the screen prints it (only a recording is looked for by it). */
    speak(target, speechInput, { signal = null, reading = '' } = {}) {
      const answer = runSpeak(target, speechInput, { background: false, signal, reading });
      return audible(answer, target, speechInput, signal);
    },
    /** Silent background prefetch: never stops parent audio and skips base64 string encoding. */
    prefetch(target, speechInput, { signal = null } = {}) {
      return runSpeak(target, speechInput, { background: true, signal });
    },
    /** Fast synchronous local cache check for resumable session preloading. */
    has(target, speechInput) {
      if (disposed || !clips) return false;
      let key = null;
      try {
        key = clipKeyForSpeak(target, speechInput);
      } catch {
        return false;
      }
      return !!key && !!clips.has?.(key);
    },
    /** The saved device clip for this exact voice/text, and nothing else: no credential, no network, no playback
     * stop. A slow device read is bounded; a miss is a miss. */
    local(target, speechInput, { signal = null } = {}) {
      if (signal?.aborted) return Promise.resolve(failure('aborted'));
      return audible(savedClip(target, speechInput), target, speechInput, signal);
    },
    /** True only when a fresh bounded device read finds the saved row and its bytes. Never a warm-memory or
     * index-only answer, and never a request that could cost anything. */
    async verifyCached(target, speechInput) {
      if (disposed || !clips || typeof clips.readDurable !== 'function') return false;
      let key = null;
      try {
        key = clipKeyForSpeak(target, speechInput);
      } catch {
        return false;
      }
      if (!key) return false;
      let open = true;
      const read = beginRead(() => typeof clips.verifyForPlayback === 'function'
        ? clips.verifyForPlayback(key, () => open && !disposed)
        : clips.readDurable(key));
      if (!read) return false;
      const kept = await settled(() => read, storeWaitMs);
      open = false;
      if (kept === NO_ANSWER) {
        noteStalled(read);
        return false;
      }
      return !disposed && !!kept && isBytes(kept.bytes) && kept.bytes.length > 0;
    },
    async forget(target, speechInput) {
      let key = null;
      try {
        key = clipKeyForSpeak(target, speechInput);
      } catch {
        key = null;
      }
      if (!key) return;
      // A request still travelling for this clip belongs to nobody now: it leaves the shared map and is cut,
      // so its late answer cannot keep bytes behind the learner's back.
      levelled.delete(key);
      const flight = flights.get(key);
      if (flight) {
        flights.delete(key);
        try {
          flight.controller?.abort();
        } catch {
          /* ignore */
        }
      }
      try {
        await saving.get(key);
      } catch {
        /* ignore */
      }
      try {
        await clips?.drop(key);
      } catch {
        /* miss next time either way */
      }
    },
    /** Stop every request still travelling without ending the voice: each answers `aborted` and keeps nothing it
     * brings late, and the next speak or prefetch is asked as usual. A screen that lives on uses this; abortAll() is
     * the final end. */
    stopAll() {
      cutInFlight();
    },
    /** Its screen is out of sight with its place kept. While quiet, speak and local answer `aborted` at once, as a
     * stopped request does, and leave the parent's playback alone, so nothing this voice answers can sound. A
     * background prefetch, has and verifyCached go on: they never sound, and a prefetch answered `aborted` at once
     * would make the Study engine's preloader ask again at once, without end. */
    setQuiet(on) {
      quiet = on === true;
      if (quiet) {
        for (const stop of listeners) stop();
      }
    },
    /** The final end: every request is cut and every later one answers `aborted`. Only for a screen that is gone. */
    abortAll() {
      disposed = true;
      cutInFlight();
      levelled.clear();
    },
  });
}

/** The study voice bridge on the app's own origin (VOICE.NOPAIR): no pairing, no token. Returns
 * `null` where there is no voice to ask: a page with no http(s) origin (a file), or a host that
 * serves files only (its api/voice-route.json says `voice: false`); the study screen stays silent.
 * A host not reached yet (offline) still gets the bridge, so clips kept on this device play. */
export async function openBunkiStudyVoice({ env = globalThis } = {}) {
  const endpoint = appVoiceEndpoint(env);
  if (!endpoint) return null;
  if (!(await endpoint.available()) && endpoint.known() === false) return null;
  const hasVoice = async () => ((await endpoint.available()) ? true : endpoint.known() === false ? false : null);
  const active = activeVoiceLayer();
  const clips = active?.clips ?? createClipStore({ storage: createIndexedDbClipStorage(env) });
  void clips.ready();
  return createStudyVoiceBridge({
    origin: endpoint.origin,
    credentialRequired: false,
    hasVoice,
    getCredential: () => endpoint.credential(),
    clips,
    fetch: env.fetch?.bind(env),
    online: () => env.navigator?.onLine !== false,
    onWake: pageWakes(env),
    onBeforeSpeak: () => activeVoiceLayer()?.stopAll?.(),
    level: createVoiceLevel({ env }),
    recordings: endpoint.recordings,
    makesNew: endpoint.makesNew,
    noneNew: endpoint.noneNew,
    recheck: endpoint.recheck,
  });
}
