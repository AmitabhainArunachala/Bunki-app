/** Study voice bridge (ENGINE-ONE.6): connects Nihongo Study's canonical speech hooks
 * (`window.nihongoSpeak` inside the embedded study frame) to Bunki's paired voice client
 * (`bunki-voice`) and shared device clip store (voice-clip-store.mjs).
 *
 * Unpaired: `openBunkiStudyVoice()` resolves `null` without creating a database or touching
 * the network. The embedded study screen stays 100% silent with `audioOrigin: 'about:blank'`
 * and never falls back to device `speechSynthesis`.
 *
 * Paired: card speakers, speak-on-reveal, and the ear mark call `POST <server>/v1/audio/speak`
 * with Bunki's speak-only bearer token (`bunki-<32 hex>`), sharing the offline clip cache and
 * stopping any parent Bunki playback before study speaks (single-voice arbitration). Every
 * in-flight request aborts cleanly on card change, leave, or frame unload. */
import { createClipStore, createIndexedDbClipStorage } from './voice-clip-store.mjs';
import { createDeviceTokenStore, isVoiceServer } from './voice-client.mjs';
import { isVoiceKey } from './nihongo-speech/audio/speech-text.mjs';
import { activeVoiceLayer } from './voice-layer.mjs';

export const SPEAK_DEADLINE_MS = 20000;
const STORE_WAIT_MS = 250;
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

const failure = (error) => ({ ok: false, error });
const withRawBytes = (reply, bytes) => {
  if (isBytes(bytes)) {
    Object.defineProperty(reply, 'rawBytes', { value: bytes, enumerable: false, configurable: true });
  }
  return reply;
};
function preconnectOrigin(env, origin) {
  try {
    const doc = env?.document;
    if (!doc?.head || !origin) return;
    const target = new URL(origin).origin;
    if (target === env.location?.origin) return;
    if (doc.head.querySelector(`link[rel="preconnect"][href="${target}"]`)) return;
    const link = doc.createElement('link');
    link.rel = 'preconnect';
    link.href = target;
    link.crossOrigin = 'anonymous';
    doc.head.append(link);
  } catch {
    /* preconnect is advisory */
  }
}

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
  getCredential,
  fetch: request = globalThis.fetch?.bind(globalThis),
  clips = null,
  online = () => globalThis.navigator?.onLine !== false,
  onBeforeSpeak = null,
  onAuthEnded = null,
  storeWaitMs = STORE_WAIT_MS,
  timeoutMs = SPEAK_DEADLINE_MS,
  now = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
  onWake = pageWakes(globalThis),
} = {}) {
  let disposed = false;
  // The one device read that outlived its bound. While it is still outstanding no new database read starts; a
  // warm in-page hit is still served, and the marker clears as soon as that read settles, not for the whole page.
  let stalledRead = null;
  const inflight = new Set();
  const saving = new Map();
  // key -> { key, reply, cancelled, controller }: the one live request per clip, shared by prefetch + foreground speak.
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

  async function ask(target, speechInput, key, credential, { signal, over, needBase64 = true }) {
    if (disposed) return failure('aborted');
    if (!isVoiceServer(origin) || typeof request !== 'function') return failure('server-missing');
    const lost = () => failure(disposed ? 'aborted' : over() ? 'voice-timeout' : 'network-failed');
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
          Authorization: `Bearer ${credential}`,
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
    return failure(refusalCode(response.status, body));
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

  function runSpeak(target, speechInput, { background = false, signal: externalSignal = null } = {}) {
    const answer = (reply) => (background ? withOfflineReady(reply, reply?.offlineReady === true) : reply);
    if (disposed) return Promise.resolve(answer(failure('aborted')));
    if (!background) {
      try {
        onBeforeSpeak?.();
      } catch {
        /* never let parent stop fault block speech */
      }
    }
    if (typeof target !== 'string' || (!isVoiceKey(target) && !CARD_GUID.test(target))) {
      return Promise.resolve(answer(failure('not-speakable')));
    }
    const needBase64 = !background;
    const controller = new AbortController();
    inflight.add(controller);
    let flight = null; // the shared request this call produces, once it has one
    const onExternalAbort = () => {
      // The caller gave this request up (a day preload yielding to a tapped speech does exactly that).
      // Its failure says nothing about the network, so nobody may join it from here on and whoever
      // already shares it asks again for themselves. A request that has already answered has left
      // the map and keeps its answer. A foreground call already waiting keeps a background flight
      // alive: that caller's audio is still wanted, even after its preloader is gone.
      if (flight && flights.get(flight.key) === flight) {
        if (!flight.foreground) {
          flight.cancelled = true;
          flights.delete(flight.key);
          try {
            controller.abort();
          } catch {
            /* ignore */
          }
        }
        return;
      }
      try {
        controller.abort();
      } catch {
        /* ignore */
      }
    };
    if (externalSignal) {
      if (externalSignal.aborted) {
        inflight.delete(controller);
        return Promise.resolve(answer(failure('aborted')));
      }
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const due = now() + timeoutMs;
    let late = false;
    let end = () => {};
    const deadline = new Promise((resolve) => {
      end = watchDeadline({ ms: timeoutMs, now, setTimer, clearTimer, onWake }, () => {
        late = true;
        // Out of time: callers already sharing this request time out with it, but nobody new
        // joins a request that is being given up (its credential read may never answer).
        if (flight && flights.get(flight.key) === flight) flights.delete(flight.key);
        try {
          controller.abort();
        } catch {
          /* ignore */
        }
        resolve(failure(disposed ? 'aborted' : 'voice-timeout'));
      });
    });
    const over = () => disposed || late || now() >= due;
    const work = (async () => {
      let key = null;
      if (clips) {
        try {
          key = clipKeyForSpeak(target, speechInput);
        } catch {
          key = null;
        }
      }
      if (key) {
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
      // Join an existing in-flight request (e.g. background prefetch just started for this card).
      // A request cancelled by its own caller is never inherited: it has left the map, and a caller
      // that was already waiting on it joins what is live now or asks for itself below.
      while (key && flights.has(key)) {
        const shared = flights.get(key);
        // A foreground call that joins keeps this flight alive: a background caller giving up later
        // cannot take away the audio the foreground is still waiting for.
        if (!background) shared.foreground = true;
        const joined = await shared.reply;
        if (disposed || externalSignal?.aborted) return failure('aborted');
        if (over()) return failure('voice-timeout');
        if (joined?.ok === true || !shared.cancelled) {
          if (background) {
            // Even when it joined a foreground flight, a prefetch proves the bytes on the device itself,
            // after that flight's write settles; the foreground's success alone is not that proof.
            return finishPrefetch(key, formatReply(joined, false), joined?.ok === true ? shared.proof : null);
          }
          return formatReply(joined, needBase64);
        }
      }
      if (!online()) return background ? withOfflineReady(failure('offline'), false) : failure('offline');
      const produce = async () => {
        let credential = null;
        try {
          credential = await getCredential();
        } catch {
          return failure(disposed ? 'aborted' : over() ? 'voice-timeout' : 'not-paired');
        }
        if (disposed || controller.signal.aborted) return failure('aborted');
        if (over()) return failure('voice-timeout');
        if (typeof credential !== 'string' || !credential) return failure('not-paired');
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
      // Registered before the first await, so callers that find no live request in the same turn
      // (two speeches released by one cancelled preload) still send one request, not one each.
      const mine = { key, cancelled: false, reply: null, proof: null, controller, foreground: false };
      flight = mine;
      flights.set(key, mine);
      mine.reply = produce().then((reply) => {
        if (reply?.ok === true) {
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
    return Promise.race([work, deadline]).then(answer).finally(() => {
      end();
      inflight.delete(controller);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    });
  }

  return Object.freeze({
    web: true,
    speak(target, speechInput) {
      return runSpeak(target, speechInput, { background: false });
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
    async local(target, speechInput) {
      if (disposed) return failure('aborted');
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
      if (disposed) return failure('aborted');
      if (!isBytes(kept?.bytes) || !kept.bytes.length) return failure('not-cached');
      return localReply(kept);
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
      if (!clips) return;
      let key = null;
      try {
        key = clipKeyForSpeak(target, speechInput);
      } catch {
        key = null;
      }
      if (!key) return;
      // A request still travelling for this clip belongs to nobody now: it leaves the shared map and is cut,
      // so its late answer cannot keep bytes behind the learner's back.
      const flight = flights.get(key);
      if (flight) {
        flight.cancelled = true;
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
        await clips.drop(key);
      } catch {
        /* miss next time either way */
      }
    },
    abortAll() {
      disposed = true;
      flights.clear();
      for (const controller of [...inflight]) {
        try {
          controller.abort();
        } catch {
          /* ignore */
        }
      }
      inflight.clear();
    },
  });
}

/** Resolve an active study voice bridge when Bunki's voice client is paired on this device.
 * Returns `null` when unpaired so the embedded study frame stays completely silent and makes
 * zero network requests. */
export async function openBunkiStudyVoice({ env = globalThis } = {}) {
  const store = createDeviceTokenStore(env);
  let kept;
  try {
    kept = await store.read();
  } catch {
    return null;
  }
  const server = isVoiceServer(kept?.server) ? kept.server : null;
  if (!server || !isValidVoiceCredential(kept?.token, kept?.scope)) return null;
  // Hold verified token in memory to avoid repeating IndexedDB open/close + AES-GCM decrypt on every clip.
  let cachedToken = kept.token;
  preconnectOrigin(env, server);
  const active = activeVoiceLayer();
  const clips = active?.clips ?? createClipStore({ storage: createIndexedDbClipStorage(env) });
  void clips.ready();
  return createStudyVoiceBridge({
    origin: server,
    clips,
    fetch: env.fetch?.bind(env),
    online: () => env.navigator?.onLine !== false,
    onWake: pageWakes(env),
    onBeforeSpeak: () => activeVoiceLayer()?.stopAll?.(),
    async getCredential() {
      if (cachedToken) return cachedToken;
      const current = await store.read();
      if (current?.server !== server || !isValidVoiceCredential(current?.token, current?.scope)) {
        cachedToken = null;
        return null;
      }
      cachedToken = current.token;
      return cachedToken;
    },
    async onAuthEnded() {
      cachedToken = null;
      try {
        if (store.durable !== false && typeof store.end === 'function') {
          await store.end({ ended: true, at: Date.now() });
        } else {
          await store.clear();
        }
      } catch {
        /* best effort */
      }
      activeVoiceLayer()?.authEnded?.();
    },
  });
}
