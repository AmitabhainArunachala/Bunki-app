/** Study voice bridge (ENGINE-ONE.6): connects Nihongo Study's canonical speech hooks
 * (`window.nihongoSpeak` inside the embedded study frame) to Bunki's voice and shared device
 * clip store (voice-clip-store.mjs).
 *
 * VOICE.NOPAIR (2026-12-19): `openBunkiStudyVoice()` asks the app's own origin
 * (voice-client.mjs, appVoiceEndpoint), with no pairing and no token. Card speakers,
 * speak-on-reveal and the ear mark call `POST <own origin>/v1/audio/speak`, sharing the
 * offline clip cache and stopping any parent Bunki playback before study speaks (single-voice
 * arbitration). Every in-flight request aborts cleanly on card change, leave, or frame unload.
 * A page with no http(s) origin, or a host that serves files only, has no voice: it resolves
 * `null` and the study screen stays silent, never falling back to device `speechSynthesis`.
 *
 * `createStudyVoiceBridge` still takes the older bearer credential (`credentialRequired`, a
 * pairing's speak-only token) for a server that wants one. */
import { createClipStore, createIndexedDbClipStorage } from './voice-clip-store.mjs';
import { appVoiceEndpoint, isVoiceServer } from './voice-client.mjs';
import { isVoiceKey } from './nihongo-speech/audio/speech-text.mjs';
import { activeVoiceLayer } from './voice-layer.mjs';

export const SPEAK_DEADLINE_MS = 20000;
const STORE_WAIT_MS = 250;
const VOICE_TOKEN = /^nsrs_(dev|prod)_([A-Za-z0-9_-]{4,512})\.([a-f0-9]{64})$/;
const VOICE_INSTALLATION = /^bunki-[a-f0-9]{32}$/;
const CARD_GUID = /^nsrs-[a-z]-[0-9a-f]{12}$/;
const NO_ANSWER = Symbol('no-answer');
const HTTP_ORIGIN = /^https?:\/\/[^/\s]+$/u;
// a host with no voice route after all: the study screen names it as "no new sentences"
const NO_ROUTE = new Set([404, 405, 501]);

const failure = (error) => ({ ok: false, error });
const withRawBytes = (reply, bytes) => {
  if (bytes instanceof Uint8Array) {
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
  timeoutMs = SPEAK_DEADLINE_MS,
  now = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
  onWake = pageWakes(globalThis),
} = {}) {
  let disposed = false;
  let storeOff = false;
  const inflight = new Set();
  const saving = new Map();
  // key -> { key, reply, cancelled }: the one live request per clip, shared by prefetch + foreground speak.
  const flights = new Map();

  function keep(key, bytes, contentType, voiceId) {
    if (!clips || storeOff || !key) return;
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
    // a bearer credential goes only to a voice server's own address; the app's own origin needs none
    const allowed = credentialRequired ? isVoiceServer(origin) : HTTP_ORIGIN.test(origin || '');
    if (!allowed || typeof request !== 'function') return failure('server-missing');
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
      if (key && !storeOff) {
        keep(key, bytes, contentType, voice);
        if (!needBase64 && saving.has(key)) {
          try {
            await saving.get(key);
          } catch {
            /* best effort */
          }
        }
      }
      if (disposed) return failure('aborted');
      if (over()) return failure('voice-timeout');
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
      return failure(disposed ? 'aborted' : over() ? 'voice-timeout' : 'speak-failed');
    }
    if (body && typeof body.error === 'string' && body.error) return failure(body.error);
    return failure('speak-failed');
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
    if (typeof reply.bytes === 'string') return reply;
    const raw = reply.rawBytes;
    if (!(raw instanceof Uint8Array) || !raw.length) return failure('invalid-response');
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

  function runSpeak(target, speechInput, { background = false, signal: externalSignal = null } = {}) {
    if (disposed) return Promise.resolve(failure('aborted'));
    if (!background) {
      try {
        onBeforeSpeak?.();
      } catch {
        /* never let parent stop fault block speech */
      }
    }
    if (typeof target !== 'string' || (!isVoiceKey(target) && !CARD_GUID.test(target))) {
      return Promise.resolve(failure('not-speakable'));
    }
    const needBase64 = !background;
    const controller = new AbortController();
    inflight.add(controller);
    let flight = null; // the shared request this call produces, once it has one
    const onExternalAbort = () => {
      // The caller gave this request up (a day preload yielding to a tapped speech does exactly that).
      // Its failure says nothing about the network, so nobody may join it from here on and whoever
      // already shares it asks again for themselves. A request that has already answered has left
      // the map and keeps its answer.
      if (flight && flights.get(flight.key) === flight) {
        flight.cancelled = true;
        flights.delete(flight.key);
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
        return Promise.resolve(failure('aborted'));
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
      if (clips && !storeOff) {
        try {
          key = clipKeyForSpeak(target, speechInput);
        } catch {
          key = null;
        }
      }
      if (key) {
        // Fast synchronous in-memory hit (zero IndexedDB round-trip).
        const peeked = typeof clips.peek === 'function' ? clips.peek(key) : null;
        if (peeked?.bytes instanceof Uint8Array && peeked.bytes.length) {
          if (disposed) return failure('aborted');
          if (over()) return failure('voice-timeout');
          return withRawBytes(
            {
              ok: true,
              contentType: peeked.contentType || 'audio/mpeg',
              ...(needBase64 ? { bytes: base64Bytes(peeked.bytes) } : {}),
              voice: peeked.voiceId ?? null,
              cache: 'local',
            },
            peeked.bytes,
          );
        }
        // If clip store index is already loaded and confirms key is absent, skip IDB wait completely.
        const knownAbsent = typeof clips.isReady === 'function' && clips.isReady() && !clips.has?.(key);
        if (!knownAbsent) {
          const kept = await settled(() => clips.get(key), storeWaitMs);
          if (kept === NO_ANSWER) {
            storeOff = true;
            key = null;
          } else if (kept?.bytes instanceof Uint8Array && kept.bytes.length) {
            if (disposed) return failure('aborted');
            return over()
              ? failure('voice-timeout')
              : withRawBytes(
                  {
                    ok: true,
                    contentType: kept.contentType || 'audio/mpeg',
                    ...(needBase64 ? { bytes: base64Bytes(kept.bytes) } : {}),
                    voice: kept.voiceId ?? null,
                    cache: 'local',
                  },
                  kept.bytes,
                );
          }
        }
      }
      if (disposed || externalSignal?.aborted) return failure('aborted');
      // Join an existing in-flight request (e.g. background prefetch just started for this card).
      // A request cancelled by its own caller is never inherited: it has left the map, and a caller
      // that was already waiting on it joins what is live now or asks for itself below.
      while (key && flights.has(key)) {
        const shared = flights.get(key);
        const joined = await shared.reply;
        if (disposed || externalSignal?.aborted) return failure('aborted');
        if (over()) return failure('voice-timeout');
        if (joined?.ok === true || !shared.cancelled) return formatReply(joined, needBase64);
      }
      if (!online()) return failure('offline');
      const produce = async () => {
        let credential = null;
        try {
          credential = typeof getCredential === 'function' ? await getCredential() : null;
        } catch {
          if (credentialRequired) return failure(disposed ? 'aborted' : over() ? 'voice-timeout' : 'not-paired');
          credential = null;
        }
        if (disposed || externalSignal?.aborted) return failure('aborted');
        if (over()) return failure('voice-timeout');
        if (typeof credential !== 'string' || !credential) {
          if (credentialRequired) return failure('not-paired');
          credential = null;
        }
        // the own-origin route is asked only once the host has said it has the voice (true); one that said
        // no (false) or was not reached (null) gets no sentence request, so a file host logs no failed request
        if (typeof hasVoice === 'function') {
          let has = null;
          try {
            has = await hasVoice();
          } catch {
            has = null;
          }
          if (disposed || externalSignal?.aborted) return failure('aborted');
          if (has === false) return failure('not-in-release');
          if (has !== true) return failure(over() ? 'voice-timeout' : 'network-failed');
        }
        return ask(target, speechInput, key, credential, {
          signal: controller.signal,
          over,
          needBase64,
        });
      };
      if (!key) return produce();
      // Registered before the first await, so callers that find no live request in the same turn
      // (two speeches released by one cancelled preload) still send one request, not one each.
      const mine = { key, cancelled: false, reply: null };
      flight = mine;
      flights.set(key, mine);
      mine.reply = produce().finally(() => {
        if (flights.get(key) === mine) flights.delete(key);
      });
      return mine.reply;
    })();
    return Promise.race([work, deadline]).finally(() => {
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
      if (!clips || storeOff) return false;
      let key = null;
      try {
        key = clipKeyForSpeak(target, speechInput);
      } catch {
        return false;
      }
      return !!key && !!clips.has?.(key);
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
  });
}
