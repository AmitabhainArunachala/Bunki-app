/**
 * Bunki's own voice route (VOICE.NOPAIR, 2026-12-19). John: "this should not be a requirement at
 * all... it should just play no matter what or where", and on spending, "this can be unlimited".
 *
 * The app asks its own origin, `POST /v1/audio/speak`, with the body of the speech client
 * contract v1 (prototypes/corridor/modules/voice-client.mjs). It first reads
 * `GET /api/voice-route.json`: this route answers `voice: true`; a host that only serves files
 * serves the build's own copy of that file (`voice: false`), so the app stays quiet there with no
 * failed request. There is no pairing and no token:
 * the server that serves the app holds the provider key and answers its own pages. The order is
 * the kept clip first, then a new clip made once by fal (`elevenlabs/tts/eleven-v4`) and kept. A clip
 * never changes once made, so a kept one is always current.
 *
 * The voice (the owner's four, 2026-12-20: "isn't the whole point that the SRS Nihongo study engine is the
 * SAME ENGINE AND SRS SETUP verbatim"): one of Sakura, Asahi, Aki and Takumi, chosen here by Nihongo Study's
 * own rule (nihongo-srs sync/worker/speak-audio.mjs, voiceFor): the seed is the request's voice key (a card
 * key seeds from its bare GUID), else its card GUID, else its input key; the voice is
 * roster[first 32 bits of sha256(seed) mod 4], the roster in Nihongo Study's order. So a card sounds the same
 * in Bunki's Study Room as in Nihongo Study, and one key (an article, a deck card, a word) keeps one voice.
 * The client never names a voice: its profile must be the one approved profile. An article with a
 * recording keeps the recording's voice (RECORDED_VOICES).
 *
 * This one file runs in two places, with web APIs only (fetch, Request, Response, crypto.subtle):
 *  - Node: services/voice/node.mjs puts it in front of the local preview's static host;
 *  - Cloudflare Pages: copied as `_worker.js` beside the phone copy's files. Its default export
 *    answers the voice route with the `FAL_KEY` secret and hands every other request to the
 *    site's own files (env.ASSETS). Anybody can reach that address, so it makes a new clip only
 *    when the lock bound as `VOICE_RATE` says yes (services/voice/rate-worker, over a service
 *    binding: a Pages project holds no rate limit itself). With no lock, only kept clips play.
 *
 * Without a key, or while the provider's account has no credit, nothing new is made: kept clips play on, the route's
 * answer says `newClips: false` (with the names of the kept clips, where the store can tell them), and a new sentence is
 * refused with `reason: no-balance`, nothing asked of the provider for ten minutes.
 *
 * The key is read from the server's own environment, used in one Authorization header to fal and
 * nowhere else: never logged, written, put in a URL or a response. No spending ceiling; only a
 * loop guard (120 new clips a minute from one process or isolate), and kept clips always play.
 */
/* global AbortController, Request, Response, URL, TextEncoder, TextDecoder, crypto, caches, console, setTimeout, clearTimeout */

export const VOICE_MODEL = 'elevenlabs/tts/eleven-v4';
/** The approved profile's voice (Sakura): the profile a client sends names it, and no other. */
export const VOICE_ID = 'EGPLqH9Wz2tNLu58EJVR';
/** The four voices, in Nihongo Study's roster order (its NSRS_AUDIO_VOICES): Sakura, Asahi, Aki, Takumi. */
export const VOICE_ROSTER = Object.freeze([
  'EGPLqH9Wz2tNLu58EJVR',
  'GKDaBI8TKSBJVhsCLD6n',
  'ngvNHfiCrXLPAHcTrZK1',
  'hV5AJXCCNGT56GPYPLiG',
]);
/** An article read from a recording keeps the recording's voice for everything said in it (each key here is
 * an article's voice key; audio/article-narration.json names its clips' voice, the lock that voice's id). */
export const RECORDED_VOICES = Object.freeze({ 'article:jawiki:5294446': 'EGPLqH9Wz2tNLu58EJVR' });
export const SPEAK_PATH = '/v1/audio/speak';
/** Whether this host has the voice, and whether a key is loaded (never the key). */
export const ROUTE_PATH = '/api/voice-route.json';
const PROVIDER = `https://fal.run/${VOICE_MODEL}`;
// fal's listed price for eleven-v4: a record of what a clip cost, never a limit
const USD_PER_CHAR = 0.08 / 1000;
export const MAX_CHARS = 2000;
export const MAX_BODY = 512 * 1024;
const PROVIDER_MS = 60 * 1000;
/** An account that said it has no credit is not asked again before this. */
export const NO_BALANCE_MS = 10 * 60 * 1000;
const NO_BALANCE = [503, { error: 'voice-unavailable', reason: 'no-balance' }];
/** The names of kept clips a page is told, by their first eight signs; a larger store tells none. */
const KEPT_NAMES = 4000;
const JAPANESE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff66-\uff9f]/u;
const KEY = /^[a-f0-9]{64}$/;
const CARD = /^nsrs-[a-z]-[0-9a-f]{12}$/;
const VOICE_KINDS = new Set(['card', 'word', 'conv', 'article', 'record']);
const BAD_ID = /[\s\p{Cc}]/u;

/** A `kind:id` voice key: Nihongo Study's own check (client/audio/speech-text.mjs, isVoiceKey). */
export function isVoiceKey(value) {
  if (typeof value !== 'string' || value.length > 128) return false;
  const colon = value.indexOf(':');
  if (colon <= 0) return false;
  const kind = value.slice(0, colon);
  const id = value.slice(colon + 1);
  if (!VOICE_KINDS.has(kind) || id.length === 0) return false;
  if (kind === 'card') return CARD.test(id);
  const codepoints = [...id].length;
  return codepoints >= 1 && codepoints <= 120 && !BAD_ID.test(id);
}

/** Cards seed from their bare GUID; every other valid key seeds from itself (speech-text.mjs, voiceSeed). */
export function voiceSeed(key) {
  if (!isVoiceKey(key)) throw new Error('invalid voice key');
  return key.startsWith('card:') ? key.slice('card:'.length) : key;
}

/** The seed of a request, by Nihongo Study's order: its voice key, else its card GUID, else its input key. A body
 * that carries a malformed one of them, or both a voice key and a card GUID, has none (Nihongo Study refuses it). */
export function requestSeed(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const keyed = Object.hasOwn(body, 'voiceKey');
  const carded = Object.hasOwn(body, 'cardGuid');
  if (keyed && carded) return null;
  if (keyed) return isVoiceKey(body.voiceKey) ? voiceSeed(body.voiceKey) : null;
  if (carded)
    return typeof body.cardGuid === 'string' && CARD.test(body.cardGuid) ? body.cardGuid : null;
  return typeof body.inputKey === 'string' && KEY.test(body.inputKey) ? body.inputKey : null;
}

/** The voice for a seed: roster[first 32 bits of sha256(seed as UTF-8) mod the roster's length] (voiceFor). */
export async function voiceForSeed(seed, roster = VOICE_ROSTER) {
  const hash = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seed)));
  return roster[parseInt(hash.slice(0, 8), 16) % roster.length];
}

/** The voice a request is answered in: a recorded article's own voice, else the rule's. Null for no seed. */
export async function voiceForRequest(
  body,
  { roster = VOICE_ROSTER, recorded = RECORDED_VOICES } = {},
) {
  const seed = requestSeed(body);
  if (seed === null) return null;
  const key = Object.hasOwn(body, 'voiceKey') ? body.voiceKey : null;
  if (key && Object.hasOwn(recorded, key) && roster.includes(recorded[key])) return recorded[key];
  return voiceForSeed(seed, roster);
}

/** Whether a path belongs to the voice route (everything else is the site's). */
export const isVoicePath = (path) => path === ROUTE_PATH || path.startsWith('/v1/');

const hex = (buffer) =>
  Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');

/** The clip's name: sha256 of [text, voice, model]. The same text in the same voice is one clip, and a clip kept in
 * one voice is never the answer for another. */
export async function clipKey(text, voiceId = VOICE_ID) {
  const bytes = new TextEncoder().encode(JSON.stringify([text, voiceId, VOICE_MODEL]));
  return hex(await crypto.subtle.digest('SHA-256', bytes));
}

/** The Japanese to say, from a contract v1 body, or the refusal the client knows by name. */
export function speechText(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    return { error: [400, 'speech-input-invalid'] };
  const p = body.profile;
  if (
    !p ||
    typeof p !== 'object' ||
    p.providerRoute !== 'fal' ||
    p.model !== VOICE_MODEL ||
    p.voice !== VOICE_ID ||
    !p.settings ||
    p.settings.language_code !== 'ja' ||
    Object.keys(p.settings).length !== 1 ||
    Object.keys(p).sort().join() !== 'model,providerRoute,settings,voice'
  )
    return { error: [400, 'profile-not-approved'] };
  if (!Array.isArray(body.segments) || !body.segments.length || body.segments.length > 512)
    return { error: [400, 'speech-input-invalid'] };
  const parts = [];
  for (const segment of body.segments) {
    if (!segment || typeof segment !== 'object' || typeof segment.text !== 'string')
      return { error: [400, 'speech-input-invalid'] };
    if (segment.language === 'ja') parts.push(segment.text);
  }
  const text = parts.join('').trim();
  if (!text || !JAPANESE.test(text)) return { error: [400, 'japanese-only'] };
  if ([...text].length > MAX_CHARS) return { error: [413, 'speech-input-too-large'] };
  return { text };
}

/** One new clip from fal in one of the four voices. Resolves { bytes, contentType }; a refusal carries `billed`
 * (false when fal said no before making anything). */
export async function falSynthesize(
  text,
  { key, voice = VOICE_ID, fetch: fetchFn = globalThis.fetch } = {},
) {
  if (!VOICE_ROSTER.includes(voice))
    throw Object.assign(new Error('voice not approved'), { billed: false });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROVIDER_MS);
  const fail = (message, billed) => Object.assign(new Error(message), { billed });
  try {
    const post = await fetchFn(PROVIDER, {
      method: 'POST',
      redirect: 'manual',
      signal: controller.signal,
      headers: { Authorization: `Key ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ language_code: 'ja', text, voice }),
    });
    if (!post.ok) {
      // fal refuses an account without credit with a 403 that says so in its words; they are read here and kept nowhere
      let words = '';
      try {
        if (post.status === 403) words = (await post.text()).slice(0, 2000);
        else await post.body?.cancel();
      } catch {
        /* gone */
      }
      const noBalance = post.status === 402 || /balance|billing|credit/i.test(words);
      // 422: this text is refused as it stands, and would be again; every other sentence is still taken
      throw Object.assign(fail(`provider ${post.status}`, false), {
        noBalance,
        refusesText: post.status === 422,
      });
    }
    const descriptor = await post.json();
    const url = new URL(descriptor?.audio?.url);
    if (
      url.protocol !== 'https:' ||
      !(url.hostname === 'fal.media' || /^v[a-z0-9]+\.fal\.media$/.test(url.hostname))
    )
      throw fail('media host', true);
    const media = await fetchFn(url, { redirect: 'manual', signal: controller.signal });
    const contentType = media.headers.get('content-type') || '';
    if (!media.ok || !/^audio\//i.test(contentType)) throw fail(`media ${media.status}`, true);
    const bytes = new Uint8Array(await media.arrayBuffer());
    if (!bytes.length) throw fail('empty media', true);
    return { bytes, contentType: contentType.split(';')[0].trim() };
  } catch (error) {
    if (error.billed === undefined) error.billed = 'unknown';
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/** The loop guard: more than `clips` new clips within `windowMs` pauses new clips for one window.
 * Kept clips are not counted and always play. */
export function createLoopGuard({
  clips = 120,
  windowMs = 60 * 1000,
  now = () => Date.now(),
} = {}) {
  const starts = [];
  let pausedUntil = 0;
  return {
    allows() {
      const at = now();
      if (at < pausedUntil) return false;
      while (starts.length && starts[0] <= at - windowMs) starts.shift();
      if (starts.length >= clips) {
        pausedUntil = at + windowMs;
        return false;
      }
      starts.push(at);
      return true;
    },
    retryAfterSeconds: () => Math.max(1, Math.ceil((pausedUntil - now()) / 1000)),
  };
}

/** Clips kept for the life of the process: for tests, and a server with nowhere better. */
export function memoryClipStore() {
  const kept = new Map();
  return {
    async get(key) {
      return kept.get(key) || null;
    },
    async put(key, clip) {
      kept.set(key, { bytes: clip.bytes, contentType: clip.contentType });
    },
    size: () => kept.size,
  };
}

/** An R2 bucket as the shared clip library (optional binding VOICE_CLIPS on the Worker). */
export function r2ClipStore(bucket) {
  const name = (key) => `clips/${key}.mp3`;
  return {
    async get(key) {
      const object = await bucket.get(name(key));
      if (!object) return null;
      return {
        bytes: new Uint8Array(await object.arrayBuffer()),
        contentType: object.httpMetadata?.contentType || 'audio/mpeg',
      };
    },
    async put(key, clip) {
      await bucket.put(name(key), clip.bytes, { httpMetadata: { contentType: clip.contentType } });
    },
  };
}

/** The Worker's own cache (one per data centre, evictable) when no bucket is bound. The cache key
 * is a path of this origin that the site never serves. */
export function cacheApiClipStore(cache, origin) {
  const name = (key) => `${origin}/__voice/clips/${key}.mp3`;
  return {
    async get(key) {
      const kept = await cache.match(name(key));
      if (!kept) return null;
      return {
        bytes: new Uint8Array(await kept.arrayBuffer()),
        contentType: kept.headers.get('content-type') || 'audio/mpeg',
      };
    },
    async put(key, clip) {
      await cache.put(
        name(key),
        new Response(clip.bytes, {
          headers: {
            'content-type': clip.contentType,
            'cache-control': 'public, max-age=31536000, immutable',
          },
        }),
      );
    },
  };
}

const NO_STORE = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...NO_STORE, ...headers },
  });
}

/**
 * The voice route. `route(request)` answers a voice path with a Response and anything else with
 * null. `falKey()` reads the key where the server keeps it; `store` keeps clips; `record(row)`
 * gets one row per new clip asked of fal (characters, estimated cost, time; never the text or the
 * key); `limiter(request)` may refuse a new clip, and the phone copy's Worker always gives one. It is
 * asked before the loop guard, which every visitor shares: a refused client uses up nobody's turn.
 * `recordings` is the address of the list of recordings this host serves as files (modules/voice-client.mjs,
 * createRecordings); the route's answer passes it on, as it does `dayArticles`, the address of the list of day folders
 * the host has (services/day-articles/node.mjs). `credit` remembers that the account was empty (`until`): hand the
 * same object to every route of one server.
 */
export function createSpeakRoute({
  falKey = () => null,
  store = memoryClipStore(),
  guard = createLoopGuard(),
  synthesize = falSynthesize,
  fetch: fetchFn = globalThis.fetch,
  record = () => {},
  limiter = null,
  inflight = new Map(),
  waitUntil = (promise) => promise,
  now = () => Date.now(),
  recorded = RECORDED_VOICES,
  recordings = null,
  dayArticles = null,
  credit = { until: 0 },
} = {}) {
  const noBalance = () => credit.until > now();
  const keptNames = async () => {
    const names = (await store.names?.().catch(() => null)) ?? null;
    return names && names.length <= KEPT_NAMES
      ? { kept: names.map((name) => name.slice(0, 8)).join('') }
      : {};
  };
  const keyNow = () => {
    try {
      const value = falKey();
      return typeof value === 'string' && value.trim() ? value.trim() : '';
    } catch {
      return '';
    }
  };
  const quietly = (promise) => {
    try {
      waitUntil(Promise.resolve(promise).catch(() => {}));
    } catch {
      /* the record is best effort */
    }
  };

  // One new clip per sentence at a time: the work is registered before its first wait and held until the clip is
  // kept, so a second request for the same sentence (during the rate check, the provider call or the store write)
  // joins it and is never paid for twice. A refusal is shared as its parts; each caller builds its own answer.
  function newClip(request, text, key, auto, voice) {
    if (inflight.has(key)) return inflight.get(key);
    let kept = Promise.resolve();
    const pending = (async () => {
      const providerKey = keyNow();
      if (!providerKey) return { refused: [503, { error: 'voice-unavailable' }] };
      if (noBalance()) return { refused: NO_BALANCE };
      if (limiter && !(await limiter(request)))
        return { refused: [429, { error: 'request-rate-limit' }, { 'retry-after': '60' }] };
      if (!guard.allows())
        return {
          refused: [
            429,
            { error: 'request-rate-limit' },
            { 'retry-after': String(guard.retryAfterSeconds()) },
          ],
        };
      const chars = [...text].length;
      const t0 = now();
      const row = (extra) => ({
        ts: new Date(t0).toISOString(),
        chars,
        estUsd: Number((chars * USD_PER_CHAR).toFixed(6)),
        auto,
        ms: now() - t0,
        key: key.slice(0, 16),
        voice,
        ...extra,
      });
      try {
        const clip = await synthesize(text, { key: providerKey, voice, fetch: fetchFn });
        kept = Promise.resolve()
          .then(() => store.put(key, clip))
          .catch(() => {});
        quietly(record(row({ ok: true, bytes: clip.bytes.length })));
        return { clip };
      } catch (error) {
        if (error?.noBalance === true) {
          credit.until = now() + NO_BALANCE_MS;
          return { refused: NO_BALANCE };
        }
        if (error?.billed !== false)
          quietly(
            record(row({ ok: false, billed: error?.billed ?? 'unknown', error: error?.message })),
          );
        if (error?.refusesText === true)
          return { refused: [502, { error: 'voice-unavailable', reason: 'sentence-refused' }] };
        return { refused: [error?.billed === false ? 502 : 503, { error: 'voice-unavailable' }] };
      }
    })();
    inflight.set(key, pending);
    quietly(
      pending
        .then(() => kept)
        .finally(() => {
          if (inflight.get(key) === pending) inflight.delete(key);
        }),
    );
    return pending;
  }

  // the body, read no further than the cap whether or not it says its length
  async function bodyWithin(request, max) {
    if (!request.body) return new Uint8Array(0);
    const reader = request.body.getReader();
    const parts = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        reader.cancel().catch(() => {});
        return null;
      }
      parts.push(value);
    }
    const out = new Uint8Array(size);
    let at = 0;
    for (const part of parts) {
      out.set(part, at);
      at += part.byteLength;
    }
    return out;
  }

  return async function route(request) {
    const url = new URL(request.url);
    if (!isVoicePath(url.pathname)) return null;
    if (url.pathname === ROUTE_PATH) {
      if (request.method !== 'GET' && request.method !== 'HEAD')
        return json(405, { error: 'method' }, { allow: 'GET, HEAD' });
      return json(200, {
        schemaVersion: 1,
        voice: true,
        route: SPEAK_PATH,
        keyLoaded: !!keyNow(),
        model: VOICE_MODEL,
        voiceId: VOICE_ID,
        voices: VOICE_ROSTER,
        ...(typeof recordings === 'string' && recordings ? { recordings } : {}),
        ...(typeof dayArticles === 'string' && dayArticles ? { dayArticles } : {}),
        ...(!keyNow() || noBalance() ? { newClips: false, ...(await keptNames()) } : {}),
      });
    }
    if (url.pathname !== SPEAK_PATH) return json(404, { error: 'not-found' });
    if (request.method !== 'POST') return json(405, { error: 'method' }, { allow: 'POST' });
    // the app's own pages only: a browser names the page's origin on every POST, and it must be this one (a speed bump
    // for other sites, not a lock: a script can name any origin. The lock is the limiter, asked before a clip is made)
    const origin = request.headers.get('origin');
    const site = request.headers.get('sec-fetch-site');
    if (origin !== url.origin || (site !== null && site !== 'same-origin'))
      return json(403, { error: 'origin' });
    if (url.search && url.search !== '?cache=only')
      return json(400, { error: 'speech-input-invalid' });
    if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || ''))
      return json(400, { error: 'speech-input-invalid' });
    if (Number(request.headers.get('content-length') || 0) > MAX_BODY)
      return json(413, { error: 'speech-input-too-large' });
    let raw;
    try {
      raw = await bodyWithin(request, MAX_BODY);
    } catch {
      return json(400, { error: 'speech-input-invalid' });
    }
    if (!raw) return json(413, { error: 'speech-input-too-large' });
    let body;
    try {
      body = JSON.parse(new TextDecoder().decode(raw));
    } catch {
      body = null;
    }
    const parsed = speechText(body);
    if (parsed.error) return json(parsed.error[0], { error: parsed.error[1] });
    const voice = await voiceForRequest(body, { recorded });
    if (!voice) return json(400, { error: 'speech-input-invalid' });
    const key = await clipKey(parsed.text, voice);
    let clip;
    let cache = 'hit';
    try {
      clip = KEY.test(key) ? await store.get(key) : null;
    } catch {
      clip = null;
    }
    if (!clip?.bytes?.length) {
      cache = 'miss';
      // a read that starts by itself (cache=only) speaks too: "it should just play no matter what or where"
      const made = await newClip(request, parsed.text, key, url.search === '?cache=only', voice);
      if (made.refused) return json(...made.refused);
      clip = made.clip;
    }
    return new Response(clip.bytes, {
      status: 200,
      headers: {
        'content-type': clip.contentType || 'audio/mpeg',
        ...NO_STORE,
        'x-nsrs-audio-voice-id': voice,
        'x-nsrs-audio-cache': cache,
      },
    });
  };
}

/* ------------------------------------------------------------------ the phone copy's Worker */
// One per isolate: the guard and the requests in flight outlive a single request.
const WORKER_GUARD = createLoopGuard();
const WORKER_INFLIGHT = new Map();
const WORKER_CREDIT = { until: 0 };

/** The site's own files. Pages answers `.html` paths with a redirect, and the app's service worker
 * fetches with `redirect: 'error'`, so a `.html` path is asked for by its clean name. */
async function siteFile(request, env) {
  const url = new URL(request.url);
  let response = null;
  if (request.method === 'GET' || request.method === 'HEAD') {
    const path = url.pathname;
    let clean = null;
    if (path.endsWith('/index.html')) clean = path.slice(0, -'index.html'.length);
    else if (path.endsWith('.html')) clean = path.slice(0, -'.html'.length);
    if (clean !== null) {
      const target = new URL(url);
      target.pathname = clean;
      response = await env.ASSETS.fetch(new Request(target, request));
    }
  }
  if (!response) response = await env.ASSETS.fetch(request);
  const out = new Response(response.body, response);
  out.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return out;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (isVoicePath(url.pathname)) {
      const store = env.VOICE_CLIPS
        ? r2ClipStore(env.VOICE_CLIPS)
        : typeof caches !== 'undefined' && caches.default
          ? cacheApiClipStore(caches.default, url.origin)
          : memoryClipStore();
      const route = createSpeakRoute({
        falKey: () => env.FAL_KEY,
        store,
        guard: WORKER_GUARD,
        inflight: WORKER_INFLIGHT,
        credit: WORKER_CREDIT,
        waitUntil: (promise) => ctx?.waitUntil?.(promise),
        record: (row) => console.log(JSON.stringify({ event: 'new-clip', ...row })),
        // a plain yes from the lock, or no new clip: none bound, or one that fails, is a no
        limiter: async (req) => {
          try {
            const key = req.headers.get('cf-connecting-ip') || 'anyone';
            return (await env.VOICE_RATE?.limit({ key }))?.success === true;
          } catch {
            return false;
          }
        },
      });
      return route(request);
    }
    return siteFile(request, env);
  },
};
