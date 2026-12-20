/* global process, URL, Buffer, window, document, setTimeout, bunkiSharedStudy */
/** Embedded single-chrome mode, 11-look visual harmony, and the study voice on the app's own origin
 * with nothing paired (ENGINE-ONE.2 Slice 2 + ENGINE-ONE.6 + VOICE.NOPAIR). A stand-in voice route
 * on the loopback static host + muted browser only. */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startStaticHost } from '../prototypes/bunki-desktop/lib/static-host.cjs';
import { silenceBrowserAudio } from '../prototypes/corridor/tools/browser-audio-silence.mjs';
import {
  createClipStore,
  createMemoryClipStorage,
} from '../prototypes/corridor/modules/voice-clip-store.mjs';
import {
  clipKeyForSpeak,
  createStudyVoiceBridge,
  isValidVoiceCredential,
} from '../prototypes/corridor/modules/shared-study-voice.mjs';
import { createSpeechInput } from '../prototypes/corridor/modules/nihongo-speech/audio/speech-input.mjs';
import { SPEAK_PROFILE } from '../prototypes/corridor/modules/nihongo-speech/audio/speak-keys.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

const acceptance = Boolean(process.env.CI || process.env.KAIRO_SITE_DIR);
const siteDir =
  process.env.KAIRO_SITE_DIR || fileURLToPath(new URL('../prototypes/corridor', import.meta.url));

/** Build a valid tiny 80ms silent PCM WAV buffer so real browsers decode it cleanly. */
function silentWavBytes() {
  const samples = 640;
  const bytes = new Uint8Array(44 + samples * 2);
  const view = new DataView(bytes.buffer);
  const put = (at, text) => {
    for (let i = 0; i < text.length; i += 1) bytes[at + i] = text.charCodeAt(i);
  };
  put(0, 'RIFF');
  view.setUint32(4, 36 + samples * 2, true);
  put(8, 'WAVE');
  put(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 16000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  put(36, 'data');
  view.setUint32(40, samples * 2, true);
  return bytes;
}

function mintVoiceToken({
  environment = 'prod',
  learner = 'test-voice-learner',
  installation = `bunki-${randomBytes(16).toString('hex')}`,
} = {}) {
  const tuple = Buffer.from(JSON.stringify([environment, learner, installation])).toString(
    'base64url',
  );
  return {
    token: `nsrs_${environment === 'prod' ? 'prod' : 'dev'}_${tuple}.${randomBytes(32).toString('hex')}`,
    scope: { environment, learner, installation },
  };
}

/** The app's own voice route, stood in for on the static host (VOICE.NOPAIR): the same origin as the
 * pages, no pairing, no token. It answers `POST /v1/audio/speak` with a silent WAV, records each
 * request, and can hold one voiceKey's answer to prove a request in flight aborts on leave. */
function mockVoiceRoute() {
  const wav = Buffer.from(silentWavBytes());
  const requests = [];
  let holdVoiceKey = null;
  let heldAborted = 0;
  const heldResponses = [];
  return {
    requests,
    setHoldVoiceKey(value) {
      holdVoiceKey = value;
    },
    get heldAborted() {
      return heldAborted;
    },
    handles: (req) =>
      String(req.url || '').startsWith('/v1/') ||
      String(req.url || '').split('?')[0] === '/api/voice-route.json',
    serve(req, res) {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname === '/api/voice-route.json') {
        req.resume();
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ schemaVersion: 1, voice: true, route: '/v1/audio/speak' }));
        return;
      }
      const chunks = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        let body;
        try {
          body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        } catch {
          body = null;
        }
        if (url.pathname !== '/v1/audio/speak' || req.method !== 'POST') {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'not-found' }));
          return;
        }
        requests.push({
          authorization: req.headers.authorization || '',
          origin: req.headers.origin || '',
          body,
        });
        if (holdVoiceKey && body?.voiceKey === holdVoiceKey) {
          holdVoiceKey = null;
          res.on('close', () => {
            if (!res.writableEnded) heldAborted += 1;
          });
          heldResponses.push(res);
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'audio/wav',
          'Content-Length': String(wav.length),
          'X-NSRS-Audio-Voice-Id': 'qa-voice-1',
          'X-NSRS-Audio-Cache': 'miss',
        });
        res.end(wav);
      });
    },
    close() {
      for (const res of heldResponses.splice(0)) {
        if (!res.writableEnded) res.destroy();
      }
    },
  };
}

test('voice credential check accepts real scoped bunki- tokens and rejects placeholders or study tokens', () => {
  const real = mintVoiceToken();
  assert.equal(isValidVoiceCredential(real.token, real.scope), true);
  // Synthetic placeholder token (non-JSON tuple) is rejected.
  assert.equal(isValidVoiceCredential(`nsrs_prod_AAAA.${'a'.repeat(64)}`, real.scope), false);
  // Full study device token (bunkiweb-) is not a speak-only voice token.
  const study = mintVoiceToken({ installation: `bunkiweb-${'b'.repeat(32)}` });
  assert.equal(isValidVoiceCredential(study.token, study.scope), false);
  // Scope mismatch is rejected.
  assert.equal(
    isValidVoiceCredential(real.token, { ...real.scope, learner: 'other-learner' }),
    false,
  );
});

test('clipKeyForSpeak normalizes bare card GUIDs and voice keys to shared Bunki clip keys', () => {
  const input = createSpeechInput({
    segments: [{ language: 'ja', text: '日本語を勉強する。', pronunciationDirectives: [] }],
    profile: SPEAK_PROFILE,
  });
  assert.equal(
    clipKeyForSpeak('nsrs-v-ee75dc6b2412', input),
    'card:nsrs-v-ee75dc6b2412|日本語を勉強する。',
  );
  assert.equal(
    clipKeyForSpeak('card:nsrs-v-ee75dc6b2412', input),
    'card:nsrs-v-ee75dc6b2412|日本語を勉強する。',
  );
  assert.equal(clipKeyForSpeak('word:一本', input), 'word:一本|日本語を勉強する。');
});

test('study voice bridge arbitrates parent voice, caches locally, handles 401/forget, and aborts on dispose', async () => {
  const wav = silentWavBytes();
  const clips = createClipStore({ storage: createMemoryClipStorage() });
  const input = createSpeechInput({
    segments: [
      { language: 'ja', text: 'メール一本書くにも時間がかかる。', pronunciationDirectives: [] },
    ],
    profile: SPEAK_PROFILE,
  });
  let beforeSpeakCalls = 0;
  let authEndedCalls = 0;
  let networkCalls = 0;
  let isOnline = true;
  let nextMode = 'ok';
  let abortedSignals = 0;
  const seenBodies = [];

  const bridge = createStudyVoiceBridge({
    origin: 'http://127.0.0.1:19999',
    clips,
    online: () => isOnline,
    getCredential: async () => 'nsrs_prod_test.token',
    onBeforeSpeak: () => {
      beforeSpeakCalls += 1;
    },
    onAuthEnded: () => {
      authEndedCalls += 1;
    },
    fetch: async (url, init) => {
      networkCalls += 1;
      assert.equal(url, 'http://127.0.0.1:19999/v1/audio/speak');
      assert.equal(init.headers.Authorization, 'Bearer nsrs_prod_test.token');
      assert.deepEqual(Object.keys(init.headers).sort(), ['Authorization', 'Content-Type']);
      seenBodies.push(JSON.parse(init.body));
      if (nextMode === 'hang') {
        return new Promise((_resolve, reject) => {
          init.signal.addEventListener(
            'abort',
            () => {
              abortedSignals += 1;
              const err = new Error('aborted');
              err.name = 'AbortError';
              reject(err);
            },
            { once: true },
          );
        });
      }
      if (nextMode === '401') {
        return {
          status: 401,
          headers: new Map(),
          json: async () => ({ error: 'authentication-required' }),
        };
      }
      const headers = new Map([
        ['Content-Type', 'audio/wav'],
        ['X-NSRS-Audio-Voice-Id', 'voice-a'],
        ['X-NSRS-Audio-Cache', 'miss'],
      ]);
      return {
        status: 200,
        headers: { get: (k) => headers.get(k) ?? null },
        arrayBuffer: async () => wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength),
      };
    },
  });

  // 1. Bare card GUID sends cardGuid and returns base64 bytes + cache miss.
  const first = await bridge.speak('nsrs-v-ee75dc6b2412', input);
  assert.equal(first.ok, true);
  assert.equal(first.contentType, 'audio/wav');
  assert.equal(first.voice, 'voice-a');
  assert.equal(first.cache, 'miss');
  assert.equal(beforeSpeakCalls, 1);
  assert.equal(networkCalls, 1);
  assert.equal(seenBodies[0].cardGuid, 'nsrs-v-ee75dc6b2412');
  assert.equal(seenBodies[0].voiceKey, undefined);

  // 2. Second request (even via card: voiceKey and offline) hits local clip store with 0 network calls.
  await clips.idle();
  isOnline = false;
  const cached = await bridge.speak('card:nsrs-v-ee75dc6b2412', input);
  assert.equal(cached.ok, true);
  assert.equal(cached.cache, 'local');
  assert.equal(cached.bytes, first.bytes);
  assert.equal(networkCalls, 1);
  assert.equal(beforeSpeakCalls, 2);

  // 3. forget() drops cached clip so next speak hits network again with voiceKey.
  await bridge.forget('card:nsrs-v-ee75dc6b2412', input);
  isOnline = true;
  const refetched = await bridge.speak('card:nsrs-v-ee75dc6b2412', input);
  assert.equal(refetched.ok, true);
  assert.equal(networkCalls, 2);
  assert.equal(seenBodies[1].voiceKey, 'card:nsrs-v-ee75dc6b2412');
  assert.equal(seenBodies[1].cardGuid, undefined);

  // 4. 401 ends pairing cleanly without throwing.
  nextMode = '401';
  const unauth = await bridge.speak('word:新規語', input);
  assert.deepEqual(unauth, { ok: false, error: 'authentication-required' });
  assert.equal(authEndedCalls, 1);

  // 5. abortAll() aborts in-flight fetch and rejects future speaks cleanly.
  nextMode = 'hang';
  const pending = bridge.speak('word:中断テスト', input);
  await new Promise((resolve) => setTimeout(resolve, 20));
  bridge.abortAll();
  const aborted = await pending;
  assert.deepEqual(aborted, { ok: false, error: 'aborted' });
  assert.equal(abortedSignals, 1);
  assert.deepEqual(await bridge.speak('word:中断テスト', input), { ok: false, error: 'aborted' });
});

test('foreground speech replaces a cancelled day preload for the same clip', async () => {
  const { createSessionPreloader } =
    await import('../prototypes/corridor/vendor/shared-study-engine/client/audio/session-preloader.mjs');
  const clips = createClipStore({ storage: createMemoryClipStorage() });
  const target = 'nsrs-v-0000000000aa';
  const speechInput = createSpeechInput({
    segments: [{ language: 'ja', text: '朝の学習をすぐに始める。', pronunciationDirectives: [] }],
    profile: SPEAK_PROFILE,
  });
  const key = clipKeyForSpeak(target, speechInput);
  await clips.ready();
  assert.ok(clips.isReady());
  assert.equal(clips.has(key), false);

  const wav = silentWavBytes();
  let started;
  const pending = new Promise((resolve) => {
    started = resolve;
  });
  let calls = 0;
  let aborts = 0;
  const bridge = createStudyVoiceBridge({
    origin: 'http://127.0.0.1:19999',
    clips,
    online: () => true,
    getCredential: async () => 'local-fixture',
    fetch: async (_url, { signal }) => {
      if (++calls === 1) {
        return new Promise((_, reject) => {
          signal.addEventListener(
            'abort',
            () => {
              aborts += 1;
              reject(new Error('day preload cancelled'));
            },
            { once: true },
          );
          started();
        });
      }
      return {
        status: 200,
        headers: { get: (name) => (name === 'Content-Type' ? 'audio/wav' : null) },
        arrayBuffer: async () => wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength),
      };
    },
  });
  const queue = createSessionPreloader({ prefetch: bridge.prefetch, has: bridge.has });
  try {
    queue.preloadDay([{ key, target, speechInput, allowlisted: true }], { manual: true });
    await pending;
    // The actual speaker starts in the same turn, before the aborted flight settles.
    queue.beginForeground();
    const reply = await bridge.speak(target, speechInput);
    assert.equal(aborts, 1);
    assert.equal(reply.ok, true, reply.error);
    assert.equal(calls, 2);
    assert.deepEqual(reply.rawBytes, wav);
  } finally {
    queue.dispose();
    bridge.abortAll();
  }
});

test('study voice bridge prefetch is silent, coalesces in-flight fetches, exposes rawBytes, and bounds hung store at 250ms', async () => {
  const wav = silentWavBytes();
  const clips = createClipStore({ storage: createMemoryClipStorage() });
  const input = createSpeechInput({
    segments: [{ language: 'ja', text: '朝の学習をすぐに始める。', pronunciationDirectives: [] }],
    profile: SPEAK_PROFILE,
  });
  let beforeSpeakCalls = 0;
  let networkCalls = 0;
  let releaseFetch = null;

  const bridge = createStudyVoiceBridge({
    origin: 'http://127.0.0.1:19999',
    clips,
    online: () => true,
    getCredential: async () => 'nsrs_prod_test.token',
    onBeforeSpeak: () => {
      beforeSpeakCalls += 1;
    },
    fetch: async () => {
      networkCalls += 1;
      await new Promise((resolve) => {
        releaseFetch = resolve;
      });
      const headers = new Map([
        ['Content-Type', 'audio/wav'],
        ['X-NSRS-Audio-Voice-Id', 'voice-a'],
        ['X-NSRS-Audio-Cache', 'miss'],
      ]);
      return {
        status: 200,
        headers: { get: (k) => headers.get(k) ?? null },
        arrayBuffer: async () => wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength),
      };
    },
  });

  // 1. Concurrent prefetch() + speak() on same clip coalesce to 1 fetch; prefetch never calls onBeforeSpeak().
  assert.equal(bridge.has('nsrs-v-0000000000aa', input), false);
  const bg = bridge.prefetch('nsrs-v-0000000000aa', input);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(beforeSpeakCalls, 0);
  const fg = bridge.speak('nsrs-v-0000000000aa', input);
  assert.equal(beforeSpeakCalls, 1);
  releaseFetch();
  const [bgReply, fgReply] = await Promise.all([bg, fg]);
  assert.equal(networkCalls, 1);
  assert.equal(bgReply.ok, true);
  assert.equal(bgReply.bytes, undefined);
  assert.equal(fgReply.ok, true);
  assert.equal(typeof fgReply.bytes, 'string');
  assert.ok(fgReply.rawBytes instanceof Uint8Array);
  assert.equal(bridge.has('nsrs-v-0000000000aa', input), true);

  // 2. Subsequent speak() hits synchronous in-memory LRU with 0 network calls and rawBytes attached.
  const cached = await bridge.speak('nsrs-v-0000000000aa', input);
  assert.equal(cached.ok, true);
  assert.equal(cached.cache, 'local');
  assert.ok(cached.rawBytes instanceof Uint8Array);
  assert.equal(networkCalls, 1);

  // 3. Hung clip store times out around 250ms (never 1500ms) and falls through to network.
  const hungClips = {
    peek: () => null,
    isReady: () => false,
    has: () => false,
    get: () => new Promise(() => {}),
    put: async () => {},
    drop: async () => {},
  };
  let hungNet = 0;
  const hungBridge = createStudyVoiceBridge({
    origin: 'http://127.0.0.1:19999',
    clips: hungClips,
    online: () => true,
    getCredential: async () => 'nsrs_prod_test.token',
    fetch: async () => {
      hungNet += 1;
      const headers = new Map([
        ['Content-Type', 'audio/wav'],
        ['X-NSRS-Audio-Voice-Id', 'voice-a'],
        ['X-NSRS-Audio-Cache', 'hit'],
      ]);
      return {
        status: 200,
        headers: { get: (k) => headers.get(k) ?? null },
        arrayBuffer: async () => wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength),
      };
    },
  });
  const t0 = Date.now();
  const res = await hungBridge.speak('nsrs-v-0000000000bb', input);
  const elapsed = Date.now() - t0;
  assert.equal(res.ok, true);
  assert.equal(hungNet, 1);
  assert.ok(elapsed < 700, `Expected hung store fallback <700ms, got ${elapsed}ms`);
});

test(
  'browser: embedded single-chrome mode, 11-look visual harmony, and the study voice on the app origin with no pairing',
  { skip: !acceptance && !process.env.BUNKI_TEST_CHROME, timeout: 180000 },
  async () => {
    const { chromium } = createRequire(import.meta.url)('playwright-core');
    const voiceRoute = mockVoiceRoute();
    const host = await startStaticHost({ site: siteDir, port: 0, voice: voiceRoute });
    let browser;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath:
          process.env.CHROMIUM_PATH ||
          (!acceptance && process.env.BUNKI_TEST_CHROME !== '1'
            ? process.env.BUNKI_TEST_CHROME
            : undefined),
      });

      // --- 1 & 2: a fresh device — embedded single-chrome, 11-look sync, language sync ---
      const freshContext = await browser.newContext({
        viewport: { width: 1280, height: 820 },
        serviceWorkers: 'block',
      });
      await silenceBrowserAudio(freshContext);
      const externalRequests = [];
      await freshContext.addInitScript(() => {
        window.__speechSynthCalls = 0;
        try {
          Object.defineProperty(window, 'speechSynthesis', {
            value: {
              speak() {
                window.__speechSynthCalls += 1;
              },
              cancel() {},
              getVoices: () => [],
            },
            configurable: true,
          });
        } catch {
          /* ignore */
        }
      });
      const page = await freshContext.newPage();
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));
      page.on('request', (req) => {
        const url = req.url();
        if (/^(?:blob|data):/.test(url)) return;
        if (!url.startsWith(`${host.origin}/`) || url.includes('/audio/kore-')) {
          externalRequests.push(url);
        }
      });

      await page.goto(`${host.origin}/?deck=n2&sharedStudy=preview&ui=en`, {
        waitUntil: 'domcontentloaded',
      });
      await page.locator('[data-shared-study="ready"] [data-shared-study-frame]').waitFor({
        timeout: 60000,
      });
      const frame = await (
        await page.locator('[data-shared-study-frame]').elementHandle()
      ).contentFrame();
      await frame.waitForFunction(() => !!window.bunkiSharedStudy, null, { timeout: 60000 });

      // Single-chrome assertions; the voice bridge is there with nothing paired.
      const chrome = await frame.evaluate(() => ({
        embedded: document.documentElement.dataset.embedded,
        headers: document.querySelectorAll('.app-header').length,
        banners: document.querySelectorAll('.qa-banner').length,
        navs: document.querySelectorAll('nav').length,
        footers: document.querySelectorAll('footer').length,
        ears: document.querySelectorAll('.ear-mark').length,
        hasSpeak: 'nihongoSpeak' in window,
        bunkiTheme: document.documentElement.dataset.bunkiTheme,
        baseTheme: document.documentElement.dataset.theme,
        scheme: document.documentElement.style.colorScheme,
        lang: bunkiSharedStudy.app.read().interfaceLanguage,
      }));
      assert.deepEqual(chrome, {
        embedded: '1',
        headers: 0,
        banners: 0,
        navs: 0,
        footers: 0,
        ears: 1,
        hasSpeak: true,
        bunkiTheme: 'hokusai',
        baseTheme: 'washi',
        scheme: 'light',
        lang: 'en',
      });
      assert.equal(
        await page.locator('[data-shared-study="ready"] > .shared-study-back').count(),
        1,
      );

      // Dynamic 11-look visual harmony sync (all 6 day + all 5 night looks without reloading iframe).
      const looks = [
        ['rokusho', 'dark', 'dark'],
        ['yoru', 'ai', 'dark'],
        ['nami', 'ai', 'dark'],
        ['hakuu', 'dark', 'dark'],
        ['kaku', 'dark', 'dark'],
        ['sumi', 'washi', 'light'],
        ['shu', 'washi', 'light'],
        ['akafuji', 'washi', 'light'],
        ['iwa', 'washi', 'light'],
        ['keyblock', 'washi', 'light'],
        ['', 'washi', 'light'],
      ];
      for (const [attr, expectedBase, expectedScheme] of looks) {
        await page.evaluate((value) => {
          document.documentElement.setAttribute('data-theme', value);
        }, attr);
        const expectedLook = attr || 'hokusai';
        await frame.waitForFunction(
          (look) => document.documentElement.dataset.bunkiTheme === look,
          expectedLook,
          { timeout: 5000 },
        );
        const synced = await frame.evaluate(() => ({
          bunkiTheme: document.documentElement.dataset.bunkiTheme,
          baseTheme: document.documentElement.dataset.theme,
          scheme: document.documentElement.style.colorScheme,
          ground: document.documentElement.style.getPropertyValue('--ground').trim(),
          texture: document.documentElement.style.getPropertyValue('--texture').trim(),
        }));
        const parentGround = await page.evaluate(() =>
          window.getComputedStyle(document.documentElement).getPropertyValue('--ground').trim(),
        );
        assert.equal(synced.bunkiTheme, expectedLook);
        assert.equal(synced.baseTheme, expectedBase);
        assert.equal(synced.scheme, expectedScheme);
        assert.equal(synced.ground, parentGround);
        assert.equal(synced.texture, 'none');
      }

      // Dynamic language sync without reload on Today.
      await page.evaluate(() => {
        document.body.classList.remove('ui-bi');
        document.documentElement.setAttribute('lang', 'ja');
      });
      await frame.waitForFunction(
        () => bunkiSharedStudy.app.read().interfaceLanguage === 'ja',
        null,
        {
          timeout: 5000,
        },
      );
      await page.evaluate(() => {
        document.body.classList.add('ui-bi');
        document.documentElement.setAttribute('lang', 'en');
      });
      await frame.waitForFunction(
        () => bunkiSharedStudy.app.read().interfaceLanguage === 'en',
        null,
        {
          timeout: 5000,
        },
      );

      // --- 3: the study voice with nothing paired — speaker, speak-on-reveal, ear tap, abort on leave ---
      assert.equal(
        await frame.evaluate(
          () =>
            window.nihongoSpeak?.web === true &&
            typeof window.nihongoSpeak?.speak === 'function' &&
            typeof window.nihongoSpeak?.prefetch === 'function' &&
            typeof window.nihongoSpeak?.has === 'function',
        ),
        true,
        'The voice bridge must expose window.nihongoSpeak with speak/prefetch/has inside the embedded frame',
      );
      // the pinned engine (257ea24bd) prepares no day of clips inside Bunki: day preparation and the rolling
      // look-ahead could each buy clips on a cache miss, so the embedded Today screen has no preload control
      assert.equal(
        await frame.locator('[data-audio-preload-row]').count(),
        0,
        'The embedded Today screen in Bunki has no day audio preload control',
      );

      await frame.locator('[data-start]:not(:disabled)').click();
      await frame.locator('[data-reveal]').waitFor({ state: 'visible' });
      await frame.locator('[data-reveal]').click();
      await frame.waitForSelector('[data-study=back]');
      const answerAudio = frame.locator('[data-card-audio="answer"]');
      if (await answerAudio.count()) {
        await answerAudio.first().click();
      } else {
        await frame.locator('[data-card]').press('p');
      }
      // wait for what each assertion needs, not for a fixed pause: on a loaded runner the request arrived after a
      // 350 ms pause had ended, and the assertion then read an empty list
      const until = async (probe, ms = 8000) => {
        const end = Date.now() + ms;
        let value = probe();
        while (!value && Date.now() < end) {
          await page.waitForTimeout(50);
          value = probe();
        }
        return value;
      };
      await until(() => voiceRoute.requests.length >= 1);
      assert(
        voiceRoute.requests.length >= 1,
        `Expected at least 1 /v1/audio/speak call on reveal/card speaker, got ${voiceRoute.requests.length}`,
      );
      const firstSpeak = voiceRoute.requests[0];
      assert.equal(firstSpeak.authorization, '', 'no pairing token is sent');
      assert.equal(firstSpeak.body?.format, 'nihongo-speech-input');
      assert(
        typeof firstSpeak.body?.cardGuid === 'string' ||
          typeof firstSpeak.body?.voiceKey === 'string',
        `Expected cardGuid or voiceKey in speak payload: ${JSON.stringify(firstSpeak.body)}`,
      );

      const beforeEar = voiceRoute.requests.length;
      await frame.locator('.ear-mark').click();
      const targetWord = frame.locator('[data-passage=passage] [data-word]').first();
      await targetWord.click();
      const earSpeak = await until(() =>
        voiceRoute.requests
          .slice(beforeEar)
          .find((req) => /^(?:card|word|record):/.test(req.body?.voiceKey || '')),
      );
      assert(earSpeak, 'Ear tap on passage word must invoke /v1/audio/speak with a voiceKey');
      assert.equal(earSpeak.authorization, '');
      assert.match(earSpeak.body?.voiceKey || '', /^(?:card|word|record):/);

      // Hold the next request for word:離脱確認 and click Back to Bunki -> the request in flight aborts cleanly.
      voiceRoute.setHoldVoiceKey('word:離脱確認');
      const pendingSpeak = frame
        .evaluate(() =>
          window.nihongoSpeak.speak('word:離脱確認', {
            format: 'nihongo-speech-input',
            version: 1,
            inputKey: '0'.repeat(64),
            segments: [{ language: 'ja', text: '離脱確認', pronunciationDirectives: [] }],
            profile: {
              providerRoute: 'fal',
              model: 'elevenlabs/tts/eleven-v4',
              voice: 'EGPLqH9Wz2tNLu58EJVR',
              settings: { language_code: 'ja' },
            },
          }),
        )
        .catch(() => null);
      const deadline = Date.now() + 5000;
      while (
        !voiceRoute.requests.some((req) => req.body?.voiceKey === 'word:離脱確認') &&
        Date.now() < deadline
      ) {
        await page.waitForTimeout(30);
      }
      assert(
        voiceRoute.requests.some((req) => req.body?.voiceKey === 'word:離脱確認'),
        'Expected word:離脱確認 request to reach the voice route',
      );
      await page.locator('[data-shared-study="ready"] > .shared-study-back').click();
      await page
        .locator('[data-shared-study-frame]')
        .waitFor({ state: 'detached', timeout: 10000 });
      await pendingSpeak.catch(() => null);
      await until(() => voiceRoute.heldAborted >= 1);
      assert(
        voiceRoute.heldAborted >= 1,
        'Leaving shared study must abort in-flight voice requests cleanly',
      );
      // the study never falls back to device speech, and nothing leaves the app's own origin
      assert.deepEqual(await page.evaluate(() => window.__speechSynthCalls || 0), 0);
      assert.deepEqual(externalRequests, []);
      assert.deepEqual(pageErrors, []);
      await freshContext.close();
    } finally {
      await browser?.close();
      voiceRoute.close();
      await host.close();
    }
  },
);
