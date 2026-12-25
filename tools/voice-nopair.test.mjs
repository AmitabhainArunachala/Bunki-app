/* global process, URL, Request, Response, Headers, Buffer, window, document, HTMLMediaElement, fetch, setTimeout, ReadableStream, structuredClone, console */
/**
 * VOICE.NOPAIR (2026-12-19). John: "NONE of them play any voice at all!!!!" and "this should not be a
 * requirement at all... it should just play no matter what or where".
 *
 * Bunki asks its own origin for speech (`POST /v1/audio/speak`), with no pairing, no code and no token;
 * the server that serves the app holds the provider key (services/voice/). These checks prove:
 *  - the route (services/voice/speak.mjs): the contract body, the clip's name, kept clips first, one
 *    request in flight per clip, the loop guard, refusals by name, the key in no answer;
 *  - the phone copy's Worker (the same file's default export) with a stand-in provider and bucket;
 *  - the Node half (services/voice/node.mjs) on the repository's static host: clips on disk, a ledger
 *    without text or key, the host's own rules unchanged;
 *  - the client (voice-client.mjs) asks the page's own origin with no Authorization;
 *  - in a muted browser on a fresh profile: a word, a card answer (said on reveal by default), an article
 *    line and a recording each play a real MP3 from the app's own origin, its clock moving; no pairing
 *    screen, code or line anywhere; and the same check FAILS against a host without the route (the
 *    negative control).
 * The provider is always a stand-in: no check reaches fal or reads a key.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import worker, {
  ROUTE_PATH,
  MAX_BODY,
  MAX_CHARS,
  SPEAK_PATH,
  VOICE_ID,
  VOICE_MODEL,
  VOICE_ROSTER,
  cacheApiClipStore,
  clipKey,
  createLoopGuard,
  createSpeakRoute,
  falSynthesize,
  isVoicePath,
  memoryClipStore,
  speechText,
} from '../services/voice/speak.mjs';
import { createNodeVoice, voiceFromEnvironment } from '../services/voice/node.mjs';
import { silentMp3, stubSynthesize } from '../services/voice/test-support.mjs';
import {
  RATE_BINDING,
  clientLimit,
  voiceRateEntrypoint,
} from '../services/voice/rate-worker/limit.mjs';
import {
  VoiceError,
  appVoiceEndpoint,
  createVoiceClient,
} from '../prototypes/corridor/modules/voice-client.mjs';
import {
  VOICE_CAUSES,
  VOICE_NOTES,
  VOICE_SETTINGS,
  VOICE_WORDS,
} from '../prototypes/corridor/modules/voice-lines.mjs';
import {
  createStudyVoiceBridge,
  openBunkiStudyVoice,
} from '../prototypes/corridor/modules/shared-study-voice.mjs';
import {
  createClipStore,
  createMemoryClipStorage,
} from '../prototypes/corridor/modules/voice-clip-store.mjs';
import { createSpeechInput } from '../prototypes/corridor/modules/nihongo-speech/audio/speech-input.mjs';
import { startStaticHost } from '../prototypes/bunki-desktop/lib/static-host.cjs';
import { silenceBrowserAudio } from '../prototypes/corridor/tools/browser-audio-silence.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

const acceptance = Boolean(process.env.CI || process.env.KAIRO_SITE_DIR);
const siteDir =
  process.env.KAIRO_SITE_DIR || fileURLToPath(new URL('../prototypes/corridor', import.meta.url));
// a stand-in value: the route needs a key to ask its provider, and every provider here is a stand-in
const STAND_IN_KEY = 'stand-in-not-a-key-0000';
const APP = 'https://test.example.workers.dev';
const PROFILE = {
  providerRoute: 'fal',
  model: VOICE_MODEL,
  voice: VOICE_ID,
  settings: { language_code: 'ja' },
};
// the voice key every body below carries; by Nihongo Study's rule it is Takumi's (tools/voice-four.test.mjs holds the rule)
const TEST_VOICE = 'hV5AJXCCNGT56GPYPLiG';
const body = (text, extra = {}) => ({
  format: 'nihongo-speech-input',
  version: 1,
  inputKey: '0'.repeat(64),
  segments: [{ language: 'ja', text, pronunciationDirectives: [] }],
  profile: PROFILE,
  voiceKey: 'word:test',
  ...extra,
});
const speak = (text, { origin = APP, headers = {}, method = 'POST', path = SPEAK_PATH } = {}) =>
  new Request(`${origin}${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin, ...headers },
    ...(method === 'POST'
      ? { body: JSON.stringify(typeof text === 'string' ? body(text) : text) }
      : {}),
  });
const noNetwork = () => {
  throw new Error('a check reached the network');
};

/* ------------------------------------------------------------------ the route */

test('the speech text: the contract body in the approved voice, Japanese only, within the cap', () => {
  assert.deepEqual(speechText(body('こんにちは')), { text: 'こんにちは' });
  // only the Japanese segments are said, joined
  assert.deepEqual(
    speechText(
      body('', {
        segments: [
          { language: 'ja', text: '今日は' },
          { language: 'en', text: ' (today) ' },
          { language: 'ja', text: '晴れ' },
        ],
      }),
    ),
    { text: '今日は晴れ' },
  );
  assert.deepEqual(speechText(null).error, [400, 'speech-input-invalid']);
  assert.deepEqual(speechText(body('猫', { profile: { ...PROFILE, voice: 'other' } })).error, [
    400,
    'profile-not-approved',
  ]);
  assert.deepEqual(
    speechText(body('猫', { profile: { ...PROFILE, settings: { language_code: 'en' } } })).error,
    [400, 'profile-not-approved'],
  );
  assert.deepEqual(speechText(body('hello')).error, [400, 'japanese-only']);
  assert.deepEqual(speechText(body('あ'.repeat(MAX_CHARS + 1))).error, [
    413,
    'speech-input-too-large',
  ]);
  assert.deepEqual(speechText(body('猫', { segments: [] })).error, [400, 'speech-input-invalid']);
});

test("a clip's name is sha256 of [text, voice, model], the name the Mac stand-in's clips already have", async () => {
  const text = '猫が好きです';
  const expected = createHash('sha256')
    .update(JSON.stringify([text, VOICE_ID, VOICE_MODEL]))
    .digest('hex');
  assert.equal(await clipKey(text), expected);
  // each of the four voices names its own clip
  assert.equal(VOICE_ROSTER.includes(TEST_VOICE), true);
  assert.equal(
    await clipKey(text, TEST_VOICE),
    createHash('sha256')
      .update(JSON.stringify([text, TEST_VOICE, VOICE_MODEL]))
      .digest('hex'),
  );
});

test('the route: kept clip first, a new clip made once, refusals by name, the key in no answer', async () => {
  const stub = stubSynthesize();
  const rows = [];
  let key = null;
  const route = createSpeakRoute({
    falKey: () => key,
    synthesize: stub.synthesize,
    fetch: noNetwork,
    record: (row) => rows.push(row),
  });
  const seen = [];
  const answer = async (request) => {
    const response = await route(request);
    const bytes = Buffer.from(await response.clone().arrayBuffer());
    seen.push({ headers: [...response.headers].join('\n'), body: bytes.toString('latin1') });
    return { response, bytes };
  };

  // not the route's: the site's own files
  assert.equal(await route(new Request(`${APP}/index.html`)), null);
  assert.equal(isVoicePath('/v1/audio/speak'), true);
  assert.equal(isVoicePath('/audio/narration/x.mp3'), false);

  // no key on the server: the voice is unavailable, nothing asked of the provider
  let { response } = await answer(speak('猫'));
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'voice-unavailable' });
  assert.equal(stub.calls.length, 0);

  key = STAND_IN_KEY;
  const first = await answer(speak('猫'));
  assert.equal(first.response.status, 200);
  assert.equal(first.response.headers.get('content-type'), 'audio/mpeg');
  assert.equal(first.response.headers.get('cache-control'), 'no-store');
  assert.equal(first.response.headers.get('x-nsrs-audio-voice-id'), TEST_VOICE);
  assert.equal(first.response.headers.get('x-nsrs-audio-cache'), 'miss');
  assert.deepEqual(first.bytes, Buffer.from(silentMp3()));
  assert.deepEqual(stub.calls, [{ text: '猫', keyGiven: true }]);

  // the same text again: the kept clip, nothing asked
  const again = await answer(speak('猫'));
  assert.equal(again.response.headers.get('x-nsrs-audio-cache'), 'hit');
  assert.equal(stub.calls.length, 1);

  // a pairing token, if an older page sends one, changes nothing: there is nothing to pair
  const withToken = await answer(speak('猫', { headers: { authorization: 'Bearer old-token' } }));
  assert.equal(withToken.response.status, 200);

  // a read that starts by itself speaks too
  assert.equal(
    (await answer(speak('犬', { path: `${SPEAK_PATH}?cache=only` }))).response.status,
    200,
  );
  assert.equal(stub.calls.length, 2);

  // the record of a new clip: what it cost, never its text or the key
  assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.equal(row.ok, true);
    assert.equal(typeof row.chars, 'number');
    assert.equal(typeof row.estUsd, 'number');
    assert.equal(JSON.stringify(row).includes('猫'), false);
    assert.equal(JSON.stringify(row).includes(STAND_IN_KEY), false);
  }

  // refusals by name
  ({ response } = await answer(
    speak('猫', { origin: APP, headers: { origin: 'https://elsewhere.example' } }),
  ));
  assert.equal(response.status, 403);
  ({ response } = await answer(speak('猫', { headers: { 'sec-fetch-site': 'cross-site' } })));
  assert.equal(response.status, 403);
  ({ response } = await answer(speak('猫', { method: 'GET' })));
  assert.equal(response.status, 405);
  ({ response } = await answer(speak('猫', { path: '/v1/audio/budget', method: 'GET' })));
  assert.equal(response.status, 404);
  ({ response } = await answer(speak('hello')));
  assert.deepEqual([response.status, (await response.json()).error], [400, 'japanese-only']);
  ({ response } = await answer(speak(body('猫', { profile: { ...PROFILE, model: 'x' } }))));
  assert.deepEqual([response.status, (await response.json()).error], [400, 'profile-not-approved']);
  ({ response } = await answer(speak('猫', { path: `${SPEAK_PATH}?other=1` })));
  assert.equal(response.status, 400);

  // the route file says this host has the voice and whether a key is loaded, never the key
  ({ response } = await answer(new Request(`${APP}${ROUTE_PATH}`)));
  assert.deepEqual(await response.json(), {
    schemaVersion: 1,
    voice: true,
    route: SPEAK_PATH,
    keyLoaded: true,
    model: VOICE_MODEL,
    voiceId: VOICE_ID,
    voices: [...VOICE_ROSTER],
  });
  // the build ships the same address as a file that says no voice: what a host that serves files only answers
  const shipped = JSON.parse(
    readFileSync(new URL('../prototypes/corridor/api/voice-route.json', import.meta.url), 'utf8'),
  );
  assert.equal(shipped.voice, false);
  assert.equal(ROUTE_PATH, '/api/voice-route.json');

  for (const answerSeen of seen) {
    assert.equal(answerSeen.headers.includes(STAND_IN_KEY), false);
    assert.equal(answerSeen.body.includes(STAND_IN_KEY), false);
  }
});

test('the route: one request in flight per clip, the loop guard pauses new clips only, provider failures', async () => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  let calls = 0;
  const route = createSpeakRoute({
    falKey: () => STAND_IN_KEY,
    fetch: noNetwork,
    synthesize: async () => {
      calls += 1;
      await gate;
      return { bytes: silentMp3(), contentType: 'audio/mpeg' };
    },
  });
  const both = Promise.all([route(speak('同時')), route(speak('同時'))]);
  await new Promise((resolve) => setTimeout(resolve, 20));
  release();
  const [a, b] = await both;
  assert.deepEqual([a.status, b.status, calls], [200, 200, 1]);

  // the guard: two new clips a minute here; the third waits, a kept clip still plays
  let clock = 1_000_000;
  const store = memoryClipStore();
  const guarded = createSpeakRoute({
    falKey: () => STAND_IN_KEY,
    fetch: noNetwork,
    store,
    synthesize: stubSynthesize().synthesize,
    guard: createLoopGuard({ clips: 2, windowMs: 60_000, now: () => clock }),
  });
  assert.equal((await guarded(speak('一'))).status, 200);
  assert.equal((await guarded(speak('二'))).status, 200);
  const third = await guarded(speak('三'));
  assert.equal(third.status, 429);
  assert.equal((await third.json()).error, 'request-rate-limit');
  assert.ok(Number(third.headers.get('retry-after')) >= 1);
  assert.equal((await guarded(speak('一'))).status, 200);
  clock += 61_000 + 60_000;
  assert.equal((await guarded(speak('三'))).status, 200);

  // fal said no before making anything: 502; after (or unknown): 503, and the try is recorded
  const rows = [];
  const refused = createSpeakRoute({
    falKey: () => STAND_IN_KEY,
    fetch: noNetwork,
    record: (row) => rows.push(row),
    synthesize: stubSynthesize({ fail: { billed: false } }).synthesize,
  });
  const notBilled = await refused(speak('失敗'));
  assert.deepEqual([notBilled.status, (await notBilled.json()).error], [502, 'voice-unavailable']);
  assert.equal(rows.length, 0);
  const billed = createSpeakRoute({
    falKey: () => STAND_IN_KEY,
    fetch: noNetwork,
    record: (row) => rows.push(row),
    synthesize: stubSynthesize({ fail: { billed: true } }).synthesize,
  });
  assert.equal((await billed(speak('失敗'))).status, 503);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].ok, false);
});

test('the route: a sentence asked again during the rate check or the store write is never paid for twice', async () => {
  const tick = () => new Promise((resolve) => setTimeout(resolve, 20));
  let openLimiter;
  const limiterGate = new Promise((resolve) => {
    openLimiter = resolve;
  });
  let keepClip;
  const keeping = new Promise((resolve) => {
    keepClip = resolve;
  });
  const kept = memoryClipStore();
  const made = stubSynthesize();
  const careful = createSpeakRoute({
    falKey: () => STAND_IN_KEY,
    fetch: noNetwork,
    limiter: async () => {
      await limiterGate;
      return true;
    },
    store: {
      get: (key) => kept.get(key),
      put: async (key, clip) => {
        await keeping;
        return kept.put(key, clip);
      },
    },
    synthesize: made.synthesize,
  });
  // two requests while the platform's rate check waits
  const early = Promise.all([careful(speak('待つ')), careful(speak('待つ'))]);
  await tick();
  openLimiter();
  const [first, second] = await early;
  assert.deepEqual([first.status, second.status, made.calls.length], [200, 200, 1]);
  // a third while the clip is still being kept joins the held work
  assert.equal((await careful(speak('待つ'))).status, 200);
  assert.equal(made.calls.length, 1);
  keepClip();
  await tick();
  const after = await careful(speak('待つ'));
  assert.equal(after.headers.get('x-nsrs-audio-cache'), 'hit');
  assert.equal(made.calls.length, 1);

  // a shared refusal is an answer each caller can read
  const shy = createSpeakRoute({
    falKey: () => STAND_IN_KEY,
    fetch: noNetwork,
    limiter: async () => false,
    synthesize: noNetwork,
  });
  const refusals = await Promise.all([shy(speak('断る')), shy(speak('断る'))]);
  for (const refusal of refusals) {
    assert.equal(refusal.status, 429);
    assert.equal((await refusal.json()).error, 'request-rate-limit');
  }

  // a body that names no length is read no further than the cap
  let pulled = 0;
  const endless = new ReadableStream({
    pull(controller) {
      pulled += 1;
      controller.enqueue(new Uint8Array(64 * 1024));
    },
  });
  const streamed = new Request(`${APP}${SPEAK_PATH}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: APP },
    body: endless,
    duplex: 'half',
  });
  assert.equal(streamed.headers.get('content-length'), null);
  assert.equal((await shy(streamed)).status, 413);
  assert.ok(pulled * 64 * 1024 <= MAX_BODY + 3 * 64 * 1024, `read ${pulled} chunks`);
});

test('fal: the key goes in one Authorization header, the clip comes from fal.media only', async () => {
  const asked = [];
  const media = silentMp3(300);
  const fakeFal = async (url, init = {}) => {
    asked.push({ url: String(url), init });
    if (String(url).startsWith('https://fal.run/')) {
      return new Response(JSON.stringify({ audio: { url: 'https://v3.fal.media/files/x.mp3' } }), {
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(media, { headers: { 'content-type': 'audio/mpeg' } });
  };
  const clip = await falSynthesize('猫', { key: STAND_IN_KEY, fetch: fakeFal });
  assert.deepEqual(Buffer.from(clip.bytes), Buffer.from(media));
  assert.equal(clip.contentType, 'audio/mpeg');
  assert.equal(asked[0].url, `https://fal.run/${VOICE_MODEL}`);
  assert.equal(asked[0].init.method, 'POST');
  assert.equal(asked[0].init.headers.Authorization, `Key ${STAND_IN_KEY}`);
  assert.deepEqual(JSON.parse(asked[0].init.body), {
    language_code: 'ja',
    text: '猫',
    voice: VOICE_ID,
  });
  assert.equal(asked[1].url, 'https://v3.fal.media/files/x.mp3');
  assert.equal(asked[1].init.headers, undefined, 'the key is not sent to the media host');

  const elsewhere = async (url) =>
    String(url).startsWith('https://fal.run/')
      ? new Response(JSON.stringify({ audio: { url: 'https://example.com/x.mp3' } }))
      : new Response(media, { headers: { 'content-type': 'audio/mpeg' } });
  await assert.rejects(falSynthesize('猫', { key: STAND_IN_KEY, fetch: elsewhere }), (error) => {
    assert.equal(error.billed, true);
    return true;
  });
  const no = async () => new Response('{}', { status: 401 });
  await assert.rejects(falSynthesize('猫', { key: STAND_IN_KEY, fetch: no }), (error) => {
    assert.equal(error.billed, false);
    return true;
  });
});

/* ------------------------------------------------------------------ the phone copy's Worker */

function memoryBucket() {
  const kept = new Map();
  return {
    kept,
    async get(name) {
      const value = kept.get(name);
      return value
        ? {
            arrayBuffer: async () => value.bytes.buffer.slice(0),
            httpMetadata: value.meta,
          }
        : null;
    },
    async put(name, bytes, { httpMetadata } = {}) {
      kept.set(name, { bytes: new Uint8Array(bytes), meta: httpMetadata });
    },
  };
}

/** A lock that says yes to everybody: the Worker makes nothing new without one (the per-client lock is checked below). */
const openLock = { limit: async () => ({ success: true }) };

test("the Worker: the voice route with the FAL_KEY secret and a bucket; the site's files otherwise", async () => {
  const assetsAsked = [];
  const ASSETS = {
    fetch: async (request) => {
      assetsAsked.push(new URL(request.url).pathname);
      return new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } });
    },
  };
  const bucket = memoryBucket();
  const waits = [];
  const ctx = { waitUntil: (promise) => waits.push(promise) };
  const env = { FAL_KEY: STAND_IN_KEY, ASSETS, VOICE_CLIPS: bucket, VOICE_RATE: openLock };
  const realFetch = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (url, init = {}) => {
    asked.push({ url: String(url), auth: init.headers?.Authorization || null });
    if (String(url).startsWith('https://fal.run/'))
      return new Response(JSON.stringify({ audio: { url: 'https://fal.media/files/y.mp3' } }));
    return new Response(silentMp3(), { headers: { 'content-type': 'audio/mpeg' } });
  };
  try {
    const first = await worker.fetch(speak('電話'), env, ctx);
    assert.equal(first.status, 200);
    assert.equal(first.headers.get('x-nsrs-audio-cache'), 'miss');
    assert.deepEqual(Buffer.from(await first.arrayBuffer()), Buffer.from(silentMp3()));
    await Promise.all(waits);
    assert.equal(bucket.kept.size, 1);
    assert.match([...bucket.kept.keys()][0], /^clips\/[a-f0-9]{64}\.mp3$/);
    const second = await worker.fetch(speak('電話'), env, ctx);
    assert.equal(second.headers.get('x-nsrs-audio-cache'), 'hit');
    assert.equal(asked.length, 2, 'one clip asked of fal, then kept');
    assert.equal(asked[0].auth, `Key ${STAND_IN_KEY}`);

    // no secret set: unavailable, nothing asked
    const without = await worker.fetch(speak('無鍵'), { ASSETS, VOICE_CLIPS: memoryBucket() }, ctx);
    assert.equal(without.status, 503);
    assert.equal(asked.length, 2);
  } finally {
    globalThis.fetch = realFetch;
  }

  // the site: .html by its clean name, kept out of search
  const page = await worker.fetch(new Request(`${APP}/index.html`), env, ctx);
  assert.equal(page.headers.get('x-robots-tag'), 'noindex, nofollow');
  const deep = await worker.fetch(new Request(`${APP}/decks/player/study.html`), env, ctx);
  assert.equal(deep.status, 200);
  const plain = await worker.fetch(new Request(`${APP}/data/x.json`), env, ctx);
  assert.equal(plain.status, 200);
  assert.deepEqual(assetsAsked, ['/', '/decks/player/study', '/data/x.json']);

  // the Worker is one file: it imports nothing, so it can be copied beside the phone copy as _worker.js
  const source = readFileSync(new URL('../services/voice/speak.mjs', import.meta.url), 'utf8');
  assert.equal(/^\s*import\s/m.test(source), false);
  assert.equal(/process\.env/.test(source), false);
});

test('the Worker makes a new clip only on a plain yes from its lock: with none bound, or one that fails, nothing is paid for and kept clips play on', async () => {
  const waits = [];
  const ctx = { waitUntil: (promise) => waits.push(promise) };
  const bucket = memoryBucket();
  const realFetch = globalThis.fetch;
  let paid = 0;
  globalThis.fetch = async (url) => {
    if (String(url).startsWith('https://fal.run/')) {
      paid += 1;
      return new Response(JSON.stringify({ audio: { url: 'https://fal.media/files/y.mp3' } }));
    }
    return new Response(silentMp3(), { headers: { 'content-type': 'audio/mpeg' } });
  };
  const say = (text, lock) =>
    worker.fetch(speak(text), { FAL_KEY: STAND_IN_KEY, VOICE_CLIPS: bucket, ...lock }, ctx);
  const down = async () => {
    throw new Error('down');
  };
  const locks = [
    ['none bound', {}],
    ['one that cannot be asked', { VOICE_RATE: {} }],
    ['one that fails', { VOICE_RATE: { limit: down } }],
    ['one that answers nothing', { VOICE_RATE: { limit: async () => undefined } }],
    ['one that is vague', { VOICE_RATE: { limit: async () => ({ success: 'yes' }) } }],
    ['one that says no', { VOICE_RATE: { limit: async () => ({ success: false }) } }],
  ];
  try {
    assert.equal((await say('錠前', { VOICE_RATE: openLock })).status, 200);
    await Promise.all(waits);
    assert.equal(paid, 1);
    for (const [name, lock] of locks) {
      const refused = await say(`錠前なし（${name}）`, lock);
      assert.equal(refused.status, 429, name);
      assert.deepEqual(await refused.json(), { error: 'request-rate-limit' }, name);
      assert.equal(refused.headers.get('retry-after'), '60', name);
      const kept = await say('錠前', lock);
      assert.deepEqual([kept.status, kept.headers.get('x-nsrs-audio-cache')], [200, 'hit'], name);
    }
    assert.equal(paid, 1, 'nothing is paid for without a yes');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("the Worker's own cache keeps clips when no bucket is bound", async () => {
  const kept = new Map();
  const cache = {
    match: async (name) => kept.get(name)?.clone() || undefined,
    put: async (name, response) => {
      kept.set(name, response);
    },
  };
  const store = cacheApiClipStore(cache, APP);
  await store.put('a'.repeat(64), { bytes: silentMp3(100), contentType: 'audio/mpeg' });
  assert.deepEqual([...kept.keys()], [`${APP}/__voice/clips/${'a'.repeat(64)}.mp3`]);
  const back = await store.get('a'.repeat(64));
  assert.deepEqual(Buffer.from(back.bytes), Buffer.from(silentMp3(100)));
  assert.equal(await store.get('b'.repeat(64)), null);
});

/* ------------------------------------------------------------------ the per-client lock (VOICE.RATE) */

// wrangler.jsonc as wrangler reads it: line comments and trailing commas allowed
const rateConfig = () =>
  JSON.parse(
    readFileSync(new URL('../services/voice/rate-worker/wrangler.jsonc', import.meta.url), 'utf8')
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/,(\s*[}\]])/g, '$1'),
  );

/** A stand-in for the platform's Rate Limiting binding: at most `limit` yeses per key in any `period` seconds, on the
 * clock Date.now() reads. */
function rateBinding({ limit, period }) {
  const seen = new Map();
  const asked = [];
  return {
    asked,
    async limit({ key }) {
      asked.push(key);
      const at = Date.now();
      const recent = (seen.get(key) || []).filter((t) => t > at - period * 1000);
      const success = recent.length < limit;
      if (success) recent.push(at);
      seen.set(key, recent);
      return { success };
    },
  };
}

/** The service binding as the phone copy's Worker sees it: arguments and answers cross by structured clone. */
const rpcTo = (entry) => ({
  limit: async (options) => structuredClone(await entry.limit(structuredClone(options))),
});

class StandInEntrypoint {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }
}
const VoiceRate = voiceRateEntrypoint(StandInEntrypoint);

test('the per-client lock: one count per client from its own binding, and it fails closed', async () => {
  const binding = rateBinding({ limit: 2, period: 60 });
  const entry = new VoiceRate({}, { [RATE_BINDING]: binding });
  assert.deepEqual(await entry.limit({ key: '203.0.113.7' }), { success: true });
  assert.deepEqual(await entry.limit({ key: '203.0.113.7' }), { success: true });
  assert.deepEqual(await entry.limit({ key: '203.0.113.7' }), { success: false });
  assert.deepEqual(await entry.limit({ key: '198.51.100.2' }), { success: true });
  // a missing or odd key is one shared client, never a free pass; a long one is cut
  await entry.limit({});
  await entry.limit({ key: 42 });
  await entry.limit({ key: 'x'.repeat(1000) });
  assert.deepEqual(binding.asked.slice(4), ['anyone', 'anyone', 'x'.repeat(256)]);
  // no binding, a binding that throws, an answer that is not a plain yes: no
  assert.deepEqual(await clientLimit({}, { key: 'a' }), { success: false });
  const throws = {
    limit: async () => {
      throw new Error('down');
    },
  };
  assert.deepEqual(await clientLimit({ [RATE_BINDING]: throws }, { key: 'a' }), { success: false });
  const vague = { limit: async () => ({ success: 'yes' }) };
  assert.deepEqual(await clientLimit({ [RATE_BINDING]: vague }, { key: 'a' }), { success: false });
  // only the answer crosses back
  const chatty = { limit: async () => ({ success: true, detail: 'x' }) };
  assert.deepEqual(await clientLimit({ [RATE_BINDING]: chatty }, { key: 'a' }), { success: true });
  // no public address answers anything
  assert.equal((await entry.fetch(new Request(`${APP}/`))).status, 404);
});

test('the lock Worker: a WorkerEntrypoint over limit.mjs, its numbers in wrangler.jsonc, no public address', () => {
  const source = readFileSync(
    new URL('../services/voice/rate-worker/worker.mjs', import.meta.url),
    'utf8',
  );
  assert.deepEqual(source.trim().split('\n').filter(Boolean), [
    "import { WorkerEntrypoint } from 'cloudflare:workers';",
    "import { voiceRateEntrypoint } from './limit.mjs';",
    'export default voiceRateEntrypoint(WorkerEntrypoint);',
  ]);
  const config = rateConfig();
  assert.equal(config.main, 'worker.mjs');
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, false);
  assert.equal(config.ratelimits.length, 1);
  const [rate] = config.ratelimits;
  assert.equal(rate.name, RATE_BINDING);
  assert.match(rate.namespace_id, /^[1-9][0-9]*$/);
  assert.ok([10, 60].includes(rate.simple.period), 'the binding takes 10 or 60 seconds');
  const perMinute = (rate.simple.limit * 60) / rate.simple.period;
  // the fastest minute measured on 2026-12-20: 26 new clips (an article read aloud with the stand-in voice, whose
  // clips are shorter than real speech)
  assert.ok(perMinute >= 1.5 * 26, `a learner's fastest minute fits with room: ${perMinute}`);
  assert.ok(perMinute <= 60, `one address is held well under the loop guard: ${perMinute}`);
});

test("the phone Worker with VOICE_RATE: a learner's pace speaks, one client's flood is refused before it is paid and others still speak; without the binding the flood gets nothing new", async () => {
  const { simple } = rateConfig().ratelimits[0];
  // more than the loop guard lets through in a minute (120): what the lock refuses must not use that up
  const FLOOD = 130;
  const ASSETS = { fetch: async () => new Response('') };
  const ctx = { waitUntil: () => {} };
  const realFetch = globalThis.fetch;
  const realNow = Date.now;
  // the Worker's one log row per new clip (characters, cost, time; never the text or the key), kept here
  const realLog = console.log;
  const rows = [];
  console.log = (line) => rows.push(JSON.parse(line));
  // a clock of its own, clear of the loop guard's earlier starts (the guard is one per isolate)
  let clock = realNow() + 2 * 3600 * 1000;
  Date.now = () => clock;
  let paid = 0;
  globalThis.fetch = async (url) => {
    if (String(url).startsWith('https://fal.run/')) {
      paid += 1;
      return new Response(JSON.stringify({ audio: { url: 'https://fal.media/files/y.mp3' } }));
    }
    return new Response(silentMp3(), { headers: { 'content-type': 'audio/mpeg' } });
  };
  let n = 0;
  const say = (env, client, text) =>
    worker.fetch(speak(text, { headers: { 'cf-connecting-ip': client } }), env, ctx);
  const ask = (env, client) => say(env, client, `練習文${(n += 1)}`);
  const burst = async (env, client, count) => {
    const before = paid;
    const statuses = [];
    for (let i = 0; i < count; i += 1) statuses.push((await ask(env, client)).status);
    return {
      ok: statuses.filter((s) => s === 200).length,
      refused: statuses.filter((s) => s === 429).length,
      paid: paid - before,
    };
  };
  try {
    const binding = rateBinding(simple);
    const rate = rpcTo(new VoiceRate({}, { [RATE_BINDING]: binding }));
    const locked = { FAL_KEY: STAND_IN_KEY, ASSETS, VOICE_CLIPS: memoryBucket(), VOICE_RATE: rate };

    // a learner studying hard: a new clip every 2 s for three minutes (1,800 an hour), every one spoken
    const learner = [];
    for (let i = 0; i < 90; i += 1) {
      learner.push((await ask(locked, '203.0.113.10')).status);
      clock += 2000;
    }
    assert.deepEqual([...new Set(learner)], [200]);
    assert.ok(
      binding.asked.every((key) => key === '203.0.113.10'),
      'the client is its address',
    );

    // one client's flood: the configured number speaks, the rest is refused before anything is paid
    clock += 61000;
    const hit = await burst(locked, '198.51.100.20', FLOOD);
    assert.deepEqual(hit, { ok: simple.limit, refused: FLOOD - simple.limit, paid: simple.limit });
    const refusal = await ask(locked, '198.51.100.20');
    assert.equal(refusal.status, 429);
    assert.deepEqual(await refusal.json(), { error: 'request-rate-limit' });
    assert.equal(refusal.headers.get('retry-after'), '60');
    // a kept clip is never counted: it plays for the refused client
    const kept = await say(locked, '198.51.100.20', '練習文1');
    assert.equal(kept.status, 200);
    assert.equal(kept.headers.get('x-nsrs-audio-cache'), 'hit');
    // another client speaks during the flood; the flood's client speaks again a period later
    assert.equal((await ask(locked, '192.0.2.30')).status, 200);
    clock += simple.period * 1000 + 1000;
    assert.equal((await ask(locked, '198.51.100.20')).status, 200);

    // the Worker with the key and no VOICE_RATE binding: the same flood gets nothing new, and nothing is paid
    clock += 61000;
    const unlocked = { FAL_KEY: STAND_IN_KEY, ASSETS, VOICE_CLIPS: memoryBucket() };
    const none = await burst(unlocked, '198.51.100.40', FLOOD);
    assert.deepEqual(none, { ok: 0, refused: FLOOD, paid: 0 });
    // the negative control: past a lock that always says yes nothing is refused, so the refusals above are the lock's
    clock += 61000;
    const open = await burst(
      { ...unlocked, VOICE_RATE: openLock },
      '198.51.100.40',
      simple.limit + 5,
    );
    assert.deepEqual(open, { ok: simple.limit + 5, refused: 0, paid: simple.limit + 5 });
    // one row for every clip paid for, none for a refusal; it is marked, and it names the clip's voice
    assert.equal(
      rows.filter((row) => row.event === 'new-clip' && row.ok && row.voice === TEST_VOICE).length,
      paid,
    );
    assert.equal(rows.length, paid);
  } finally {
    globalThis.fetch = realFetch;
    Date.now = realNow;
    console.log = realLog;
  }
});

/* ------------------------------------------------------------------ the Node half, on the static host */

test('the local preview: the static host answers the voice route, keeps clips on disk, ledger without text or key', async () => {
  const site = mkdtempSync(join(tmpdir(), 'voice-nopair-site-'));
  const state = mkdtempSync(join(tmpdir(), 'voice-nopair-state-'));
  writeFileSync(join(site, 'index.html'), '<!doctype html><title>t</title>');
  mkdirSync(join(site, 'api'));
  writeFileSync(
    join(site, 'api', 'voice-route.json'),
    readFileSync(new URL('../prototypes/corridor/api/voice-route.json', import.meta.url)),
  );
  const stub = stubSynthesize();
  const voice = createNodeVoice({
    falKey: STAND_IN_KEY,
    cacheDir: join(state, 'clips'),
    ledgerPath: join(state, 'ledger.jsonl'),
    synthesize: stub.synthesize,
    fetch: noNetwork,
  });
  const host = await startStaticHost({ site, port: 0, voice });
  try {
    const post = (text, headers = {}) =>
      fetch(`${host.origin}${SPEAK_PATH}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: host.origin, ...headers },
        body: JSON.stringify(body(text)),
      });
    const first = await post('机');
    assert.equal(first.status, 200);
    assert.equal(first.headers.get('content-type'), 'audio/mpeg');
    assert.deepEqual(Buffer.from(await first.arrayBuffer()), Buffer.from(silentMp3()));
    await new Promise((resolve) => setTimeout(resolve, 50));
    const files = readdirSync(join(state, 'clips'));
    assert.deepEqual(files, [`${await clipKey('机', TEST_VOICE)}.mp3`]);
    const second = await post('机', { origin: host.origin });
    assert.equal(second.headers.get('x-nsrs-audio-cache'), 'hit');
    assert.equal(stub.calls.length, 1);
    const ledger = readFileSync(join(state, 'ledger.jsonl'), 'utf8');
    assert.equal(ledger.trim().split('\n').length, 1);
    assert.equal(ledger.includes('机'), false);
    assert.equal(ledger.includes(STAND_IN_KEY), false);
    // another page's origin is refused, and so is a request that names none
    assert.equal((await post('机', { origin: 'http://127.0.0.1:1' })).status, 403);
    const anonymous = await fetch(`${host.origin}${SPEAK_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body('机')),
    });
    assert.equal(anonymous.status, 403);
    // the voice route file is the route's, over the site's own copy
    assert.equal((await (await fetch(`${host.origin}${ROUTE_PATH}`)).json()).voice, true);
    // the host's own rules stand: files by GET, nothing else written
    assert.equal((await fetch(`${host.origin}/index.html`)).status, 200);
    assert.equal((await fetch(`${host.origin}/index.html`, { method: 'POST' })).status, 405);
  } finally {
    await host.close();
  }
  // a host with no voice serves the site's own file (no voice) and refuses the speak like any other write
  const bare = await startStaticHost({ site, port: 0 });
  try {
    assert.equal((await (await fetch(`${bare.origin}${ROUTE_PATH}`)).json()).voice, false);
    const none = await fetch(`${bare.origin}${SPEAK_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body('机')),
    });
    assert.equal(none.status, 405);
  } finally {
    await bare.close();
    rmSync(site, { recursive: true, force: true });
    rmSync(state, { recursive: true, force: true });
  }
});

test('the preview reads FAL_KEY from its own environment only, and says whether it has one', () => {
  const state = mkdtempSync(join(tmpdir(), 'voice-nopair-env-'));
  try {
    const paths = {
      BUNKI_VOICE_CACHE: join(state, 'c'),
      BUNKI_VOICE_LEDGER: join(state, 'l.jsonl'),
    };
    assert.equal(voiceFromEnvironment(paths).keyLoaded, false);
    assert.equal(voiceFromEnvironment({ ...paths, FAL_KEY: '  ' }).keyLoaded, false);
    assert.equal(voiceFromEnvironment({ ...paths, FAL_KEY: STAND_IN_KEY }).keyLoaded, true);
  } finally {
    rmSync(state, { recursive: true, force: true });
  }
});

/* ------------------------------------------------------------------ the client */

test("the client asks the page's own origin, with no pairing and no Authorization", async () => {
  assert.equal(appVoiceEndpoint({ location: { origin: APP } }).origin, APP);
  assert.equal(appVoiceEndpoint({ location: { origin: 'null' } }), null);
  assert.equal(appVoiceEndpoint({}), null);

  // a host that serves files only: its own api/voice-route.json says no voice, and no sentence is asked
  const fileHost = [];
  const filesOnly = {
    location: { origin: APP, href: `${APP}/?ui=en` },
    fetch: async (url) => {
      fileHost.push(String(url));
      return new Response(JSON.stringify({ schemaVersion: 1, voice: false }), {
        headers: { 'content-type': 'application/json' },
      });
    },
  };
  const quiet = createVoiceClient({
    endpoint: appVoiceEndpoint(filesOnly),
    fetch: filesOnly.fetch,
  });
  assert.equal(quiet.configured(), true, 'before it has asked');
  await assert.rejects(quiet.speak({ text: '猫', voiceKey: 'word:猫' }), {
    code: 'not-configured',
  });
  assert.equal(quiet.configured(), false);
  await assert.rejects(quiet.speak({ text: '犬', voiceKey: 'word:犬' }), {
    code: 'not-configured',
  });
  assert.deepEqual(fileHost, [`${APP}/api/voice-route.json`], 'asked once, never a sentence');

  // a page under a folder reads the file beside its own index
  const nested = [];
  const underFolder = appVoiceEndpoint({
    location: { origin: APP, href: `${APP}/app/index.html` },
    fetch: async (url) => {
      nested.push(String(url));
      return new Response('{"voice":false}');
    },
  });
  assert.equal(await underFolder.available(), false);
  assert.deepEqual(nested, [`${APP}/app/api/voice-route.json`]);

  // a lost connection says nothing about the host: asked again next time
  let tries = 0;
  const flaky = appVoiceEndpoint({
    location: { origin: APP, href: `${APP}/` },
    fetch: async () => {
      tries += 1;
      if (tries === 1) throw new TypeError('Failed to fetch');
      return new Response('{"voice":true}');
    },
  });
  assert.equal(await flaky.available(), false);
  assert.equal(flaky.known(), null);
  assert.equal(await flaky.available(), true);

  // offline before the host has answered: a lost connection, never "no voice server answers"
  const unreached = {
    location: { origin: APP, href: `${APP}/` },
    fetch: async () => {
      throw new TypeError('Failed to fetch');
    },
  };
  const offline = createVoiceClient({
    endpoint: appVoiceEndpoint(unreached),
    fetch: unreached.fetch,
  });
  await assert.rejects(offline.speak({ text: '猫', voiceKey: 'word:猫' }), {
    code: 'network-failed',
  });
  assert.equal(offline.configured(), true);

  const asked = [];
  let answer = () => new Response(silentMp3(), { headers: { 'content-type': 'audio/mpeg' } });
  const speaking = {
    location: { origin: APP, href: `${APP}/` },
    fetch: async (url, init) => {
      if (String(url).endsWith('/api/voice-route.json'))
        return new Response(JSON.stringify({ schemaVersion: 1, voice: true, route: SPEAK_PATH }));
      asked.push({ url, init });
      return answer();
    },
  };
  const client = createVoiceClient({ endpoint: appVoiceEndpoint(speaking), fetch: speaking.fetch });
  assert.equal(client.configured(), true);
  assert.equal(client.paired(), true);
  assert.equal(client.ended(), false);
  assert.deepEqual(await client.pair('anything'), { ok: false, code: 'not-needed' });
  const clip = await client.speak({ text: '猫', voiceKey: 'word:猫' });
  assert.equal(clip.contentType, 'audio/mpeg');
  assert.equal(asked[0].url, `${APP}${SPEAK_PATH}`);
  assert.equal(new Headers(asked[0].init.headers).has('authorization'), false);
  const sent = JSON.parse(asked[0].init.body);
  assert.deepEqual(sent.profile, PROFILE);
  assert.deepEqual(
    speechText(sent),
    { text: '猫' },
    'what the client sends is what the route takes',
  );

  // a host with no route after all: off for the page; a refusal is never "pair again"
  for (const [status, code] of [
    [405, 'not-in-release'],
    [404, 'not-in-release'],
    [401, 'speak-failed'],
    [403, 'speak-failed'],
  ]) {
    answer = () => new Response('{"error":"authentication-required"}', { status });
    await assert.rejects(client.speak({ text: '猫', voiceKey: 'word:猫' }), (error) => {
      assert.ok(error instanceof VoiceError);
      assert.equal(error.code, code);
      return true;
    });
  }
  answer = () => new Response('{"error":"voice-unavailable"}', { status: 503 });
  await assert.rejects(client.speak({ text: '猫', voiceKey: 'word:猫' }), {
    code: 'voice-unavailable',
  });
  const before = asked.length;
  await assert.rejects(client.budget(), { code: 'budget-unavailable' });
  assert.equal(asked.length, before, 'no budget is asked: there is no ceiling');
});

test('the study bridge: kept clips play offline; a file host or an unreached one gets no sentence request', async () => {
  const input = createSpeechInput({
    segments: [{ language: 'ja', text: '本を読む。', pronunciationDirectives: [] }],
    profile: PROFILE,
  });
  const posts = [];
  const bridgeOn = (has, clips = null) =>
    createStudyVoiceBridge({
      origin: APP,
      credentialRequired: false,
      hasVoice: async () => has,
      clips,
      online: () => true,
      fetch: async (url) => {
        posts.push(String(url));
        return new Response(silentMp3(), { headers: { 'content-type': 'audio/mpeg' } });
      },
    });
  assert.deepEqual(await bridgeOn(false).speak('word:本', input), {
    ok: false,
    error: 'not-in-release',
  });
  assert.deepEqual(await bridgeOn(null).speak('word:本', input), {
    ok: false,
    error: 'network-failed',
  });
  assert.deepEqual(posts, [], 'no sentence was asked of a host without the voice');
  // a clip already on the device plays whatever the host says
  const clips = createClipStore({ storage: createMemoryClipStorage() });
  await clips.ready();
  const keptReply = await bridgeOn(true, clips).speak('word:本', input);
  assert.equal(keptReply.ok, true);
  assert.equal(posts.length, 1);
  await new Promise((resolve) => setTimeout(resolve, 20));
  const offlineReply = await bridgeOn(null, clips).speak('word:本', input);
  assert.equal(offlineReply.ok, true);
  assert.equal(offlineReply.cache, 'local');
  assert.equal(posts.length, 1);

  // the app opens the bridge offline (the host not reached), not on a host that serves files only
  const envWith = (fetchFn) => ({
    location: { origin: APP, href: `${APP}/` },
    navigator: { onLine: true },
    fetch: fetchFn,
  });
  assert.equal(
    await openBunkiStudyVoice({
      env: envWith(async () => new Response('{"schemaVersion":1,"voice":false}')),
    }),
    null,
  );
  const offlineBridge = await openBunkiStudyVoice({
    env: envWith(async () => {
      throw new TypeError('Failed to fetch');
    }),
  });
  assert.equal(typeof offlineBridge?.speak, 'function');
  offlineBridge.abortAll();
});

test('no voice line, setting word or note a learner sees names a pairing', () => {
  const lines = [];
  const walk = (value) => {
    if (typeof value === 'string') lines.push(value);
    else if (typeof value === 'function') {
      try {
        walk(value('x', 'y'));
      } catch {
        /* a line that wants other arguments */
      }
    } else if (value && typeof value === 'object')
      for (const inner of Object.values(value)) walk(inner);
  };
  walk(VOICE_CAUSES);
  walk(VOICE_SETTINGS);
  walk(VOICE_WORDS);
  walk(VOICE_NOTES);
  assert.ok(lines.length > 40);
  const named = lines.filter((line) => /pair|ペアリング|voice code|音声コード/i.test(line));
  assert.deepEqual(named, []);
  const layer = readFileSync(
    new URL('../prototypes/corridor/modules/voice-layer.mjs', import.meta.url),
    'utf8',
  );
  assert.equal(/voice-pair-|voice-connect|voice-unpair/.test(layer), false);
});

/* ------------------------------------------------------------------ a fresh device, in a muted browser */

/** Runs in the page before the app: every media element's playing and its clock, by source. */
function mediaProbe() {
  const log = (window.__media = []);
  const watched = new WeakSet();
  const native = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function play(...args) {
    if (!watched.has(this)) {
      watched.add(this);
      let last = -1;
      const src = () => String(this.currentSrc || this.src || '');
      this.addEventListener('playing', () =>
        log.push({ type: 'playing', src: src(), t: this.currentTime, muted: this.muted }),
      );
      this.addEventListener('timeupdate', () => {
        if (this.currentTime - last < 0.1) return;
        last = this.currentTime;
        log.push({ type: 'time', src: src(), t: this.currentTime });
      });
      this.addEventListener('emptied', () => {
        last = -1;
      });
    }
    return native.apply(this, args);
  };
}

/** A learner on a fresh device: a word, a card answer, an article line, a recording, then Settings. Returns what
 * happened; verifyVoice() judges it. Never throws for a missing sound: the negative control walks the same way. */
async function walkVoice(browser, origin, shots) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    locale: 'en-US',
    timezoneId: 'Asia/Tokyo',
    serviceWorkers: 'block',
  });
  await silenceBrowserAudio(context);
  await context.addInitScript(mediaProbe);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const speaks = [];
  const routeAnswers = [];
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error.message || error)));
  page.on('response', async (response) => {
    const url = new URL(response.url());
    if (url.pathname === ROUTE_PATH) {
      let voice;
      try {
        voice = (await response.json()).voice;
      } catch {
        voice = null;
      }
      routeAnswers.push({ status: response.status(), voice });
      return;
    }
    if (url.pathname !== SPEAK_PATH) return;
    const request = response.request();
    let size;
    try {
      size = (await response.body()).length;
    } catch {
      size = -1;
    }
    speaks.push({
      origin: url.origin,
      status: response.status(),
      type: response.headers()['content-type'] || '',
      authorization: (await request.allHeaders()).authorization || null,
      size,
    });
  });
  const evidence = { speaks, routeAnswers, errors, steps: {} };
  const media = () => page.evaluate(() => window.__media.slice());
  /** Did a clip whose source matches play, its clock moving, after `from`? */
  const heard = async (from, pattern, timeout = 9000) => {
    const ok = await page
      .waitForFunction(
        ({ from, source }) => {
          const rows = window.__media.slice(from);
          const re = new RegExp(source);
          return rows.some(
            (row) =>
              row.type === 'playing' &&
              re.test(row.src) &&
              rows.some(
                (later) => later.type === 'time' && later.src === row.src && later.t >= 0.25,
              ),
          );
        },
        { from, source: pattern.source },
        { timeout },
      )
      .then(
        () => true,
        () => false,
      );
    const rows = (await media()).slice(from);
    return {
      played: ok,
      muted: rows.filter((row) => row.type === 'playing').every((row) => row.muted),
      sources: [
        ...new Set(rows.map((row) => row.src.replace(origin, '').replace(/^blob:.*/, 'blob:'))),
      ],
      furthest: Math.max(0, ...rows.filter((row) => row.type === 'time').map((row) => row.t)),
    };
  };
  const mark = async () => (await media()).length;
  const ready = () =>
    page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 45000 });
  const toSky = async () => {
    await page.goto(`${origin}/?ui=en`, { waitUntil: 'load' });
    await ready();
    await page.locator('#ginga-symbol').waitFor();
  };
  const step = async (name, fn) => {
    try {
      evidence.steps[name] = await fn();
    } catch (error) {
      evidence.steps[name] = {
        played: false,
        detail: String(error.message || error).split('\n')[0],
      };
      await page.screenshot({ path: join(shots, `${name}.png`) }).catch(() => {});
    }
  };
  const narration = async () =>
    page.evaluate(async () => {
      const manifest = await (await fetch('audio/article-narration.json')).json();
      const index = await (await fetch('data/articles/index.json')).json();
      const narrated = new Set(Object.keys(manifest.articles || {}));
      const titles = (index.articles || []).filter((a) => narrated.has(a.id)).map((a) => a.title);
      return titles;
    });

  // an older voice link opens the app and is dropped from the address: nothing asks about it
  await page.goto(`${origin}/?ui=en#voice-connect=e30`, { waitUntil: 'load' });
  await ready();
  evidence.linkDropped = await page.evaluate(() => window.location.hash === '');

  await step('word', async () => {
    await toSky();
    await page.locator('#tab-read').click();
    await page.locator('.shelf-open').first().click();
    await page.locator('.reader .tok.content').first().waitFor();
    // a fresh record's first box opens by itself (the demonstration): it is not his act and says nothing
    await page
      .locator('#mini')
      .waitFor({ timeout: 2500 })
      .catch(() => {});
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    const from = await mark();
    const word = page.locator('.reader .tok.content').first();
    for (
      let i = 0;
      i < 4 &&
      !(await page
        .locator('#mini')
        .isVisible()
        .catch(() => false));
      i += 1
    ) {
      await word.click();
      await page.waitForTimeout(700);
    }
    // an opened word says nothing by itself: its 音, pressed, says it
    await page.waitForTimeout(1500);
    const alone = (await media()).slice(from).filter((row) => row.type === 'playing').length;
    await page.locator('#mini-voice').click();
    return { ...(await heard(from, /^blob:/)), alone };
  });

  await step('card', async () => {
    await page.locator('#mini-take').click();
    await page.locator('#mini-review').click();
    await page.waitForTimeout(900);
    await toSky();
    await page.locator('#home-review').click();
    await page.locator('#tab-today').click();
    // the saved word is a card at once (M6): today's review opens on it with no Start press
    await page.locator('#review-start').click();
    await page.locator('#reveal').waitFor();
    const from = await mark();
    // a turned card says nothing by itself: its speaker, pressed, says it
    await page.locator('#reveal').click();
    await page.locator('#card-say').waitFor();
    await page.waitForTimeout(1500);
    const alone = (await media()).slice(from).filter((row) => row.type === 'playing').length;
    await page.locator('#card-say').click();
    const result = { ...(await heard(from, /^blob:/)), alone };
    // a revealed card survives a reload here (the pending review): the learner leaves by the session's own ×
    await page
      .locator('#zen-exit')
      .click()
      .catch(() => {});
    await page.waitForTimeout(600);
    return result;
  });

  const titles = await narration().catch(() => []);
  await step('article', async () => {
    await toSky();
    await page.locator('#tab-read').click();
    await page.locator('.shelf-open').first().waitFor();
    const items = page.locator('.shelf-open');
    let chosen = null;
    for (let i = 0; i < (await items.count()) && !chosen; i += 1) {
      const text = await items.nth(i).innerText();
      if (!titles.some((title) => text.includes(title))) chosen = items.nth(i);
    }
    await chosen.scrollIntoViewIfNeeded();
    await chosen.click();
    await page.locator('.reader .tok.content').first().waitFor();
    await page.waitForTimeout(800);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    await page.locator('#listen-open').click();
    await page.waitForTimeout(400);
    const from = await mark();
    await page.locator('#listen-toggle').click();
    const result = await heard(from, /^blob:/, 12000);
    await page
      .locator('#listen-toggle')
      .click()
      .catch(() => {});
    return result;
  });

  await step('recorded', async () => {
    if (!titles.length)
      return { played: false, detail: 'no article with a recording in this build' };
    await toSky();
    await page.locator('#tab-read').click();
    const item = page.locator('.shelf-open').filter({ hasText: titles[0] }).first();
    await item.scrollIntoViewIfNeeded();
    await item.click();
    await page.locator('.reader .tok.content').first().waitFor();
    await page.waitForTimeout(800);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    await page.locator('#listen-open').click();
    await page.waitForTimeout(400);
    const from = await mark();
    await page.locator('#listen-toggle').click();
    const result = await heard(from, /\/audio\/narration\//, 12000);
    await page
      .locator('#listen-toggle')
      .click()
      .catch(() => {});
    return result;
  });

  await step('settings', async () => {
    await toSky();
    await page.locator('#home-review').click();
    await page.locator('#tab-me').click();
    await page.locator('#me-settings').first().click();
    await page.locator('#settings-voice-server').waitFor();
    await page.waitForTimeout(600);
    return page.evaluate(() => {
      const block = document.getElementById('settings-voice-server');
      const reveal = document.getElementById('settings-voice');
      return {
        played: true,
        voice: block?.dataset.voice || '',
        blockText: block?.innerText || '',
        pairingControls: document.querySelectorAll(
          '#voice-connect, #voice-pair-form, #voice-pair-learner, #voice-pair-submit, #voice-unpair',
        ).length,
        sayOnReveal:
          reveal?.querySelector('button[aria-pressed="true"]')?.dataset.value || 'missing',
        pageText: document.body.innerText,
      };
    });
  });
  await context.close();
  return evidence;
}

/** What a learner on a fresh device must get. An empty list is a pass. */
function verifyVoice(evidence, origin) {
  const problems = [];
  for (const name of ['word', 'card', 'article', 'recorded']) {
    const step = evidence.steps[name] || {};
    if (!step.played)
      problems.push(
        `${name}: nothing played with its clock moving (${step.detail || JSON.stringify(step.sources || [])})`,
      );
    else if (!step.muted) problems.push(`${name}: a clip played unmuted in a test`);
    if (step.alone) problems.push(`${name}: it spoke before its speaker was pressed`);
  }
  const speaks = evidence.speaks;
  if (speaks.length < 3)
    problems.push(`speak: ${speaks.length} answers from the voice route, wanted 3 or more`);
  for (const answer of speaks) {
    if (answer.origin !== origin)
      problems.push(`speak: asked ${answer.origin}, not the app's own origin`);
    if (answer.status !== 200) problems.push(`speak: answered ${answer.status}`);
    else if (!/^audio\/mpeg/.test(answer.type)) problems.push(`speak: answered ${answer.type}`);
    else if (answer.size !== silentMp3().length)
      problems.push(`speak: ${answer.size} bytes, not the route's MP3`);
    if (answer.authorization) problems.push('speak: a token was sent');
  }
  const settings = evidence.steps.settings || {};
  if (settings.voice !== 'on')
    problems.push(`settings: the voice reads "${settings.voice}", not on`);
  if (settings.sayOnReveal !== 'off')
    problems.push(`settings: say on reveal is "${settings.sayOnReveal}"`);
  if (settings.pairingControls) problems.push('settings: a pairing control is on the page');
  if (/pair|ペアリング/i.test(settings.blockText || ''))
    problems.push('settings: the voice block names a pairing');
  if (
    /Pair this device|voice pairing|Bunki voice code|ペアリングしてください|未ペアリング|再ペアリング/.test(
      settings.pageText || '',
    )
  )
    problems.push('settings: a voice pairing line is on the page');
  if (!evidence.linkDropped) problems.push('an older voice link stayed in the address');
  if (!evidence.routeAnswers.some((row) => row.status === 200 && row.voice === true))
    problems.push('route: the host did not say it has the voice');
  if (evidence.errors.length) problems.push(`page errors: ${evidence.errors[0]}`);
  return problems;
}

test(
  'browser: a fresh device hears a word, a card answer, an article line and a recording with no pairing; the negative control without the route fails',
  { skip: !acceptance && !process.env.BUNKI_TEST_CHROME, timeout: 300000 },
  async () => {
    const { chromium } = createRequire(import.meta.url)('playwright-core');
    const shots = mkdtempSync(join(tmpdir(), 'voice-nopair-shots-'));
    const stub = stubSynthesize();
    const voice = createNodeVoice({
      falKey: STAND_IN_KEY,
      synthesize: stub.synthesize,
      fetch: noNetwork,
    });
    const withRoute = await startStaticHost({ site: siteDir, port: 0, voice });
    const withoutRoute = await startStaticHost({ site: siteDir, port: 0 });
    let browser;
    try {
      browser = await chromium.launch({
        headless: true,
        args: ['--mute-audio'],
        executablePath:
          process.env.CHROMIUM_PATH ||
          (!acceptance && process.env.BUNKI_TEST_CHROME !== '1'
            ? process.env.BUNKI_TEST_CHROME
            : undefined),
      });
      const heard = await walkVoice(browser, withRoute.origin, shots);
      assert.deepEqual(
        verifyVoice(heard, withRoute.origin),
        [],
        JSON.stringify(heard.steps, null, 1).slice(0, 3000),
      );
      assert.ok(stub.calls.length >= 3);
      assert.ok(stub.calls.every((call) => call.keyGiven && /[\u3040-\u9fff]/u.test(call.text)));

      // the negative control: the same walk and the same judge against a host without the voice route
      const silent = await walkVoice(browser, withoutRoute.origin, shots);
      const problems = verifyVoice(silent, withoutRoute.origin);
      for (const name of ['word', 'card', 'article'])
        assert.ok(
          problems.some((line) => line.startsWith(`${name}:`)),
          `without the route, "${name}" must fail: ${JSON.stringify(problems)}`,
        );
      // the host without the route serves the site's own api/voice-route.json (no voice): no sentence is asked
      assert.deepEqual(silent.speaks, []);
      assert.ok(silent.routeAnswers.length >= 1);
      assert.ok(silent.routeAnswers.every((row) => row.status === 200 && row.voice === false));
    } finally {
      await browser?.close();
      await withRoute.close();
      await withoutRoute.close();
      rmSync(shots, { recursive: true, force: true });
    }
  },
);
