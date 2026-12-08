/* 回廊's service worker: a successful install includes the complete boot core
 * and no bundled font. Each font is verified and cached the first time a page
 * requests it. Activation drops an older version's boot assets and keeps its
 * fonts. A background fill copies those whose digests match this release,
 * removes each older font once it is copied or known not to match, then
 * fetches the rest a few at a time. A stopped worker resumes the fill on its
 * next fetch. The fill holds no install, activation or update promise, and a
 * font it cannot get is left for its first request, so offline type is
 * complete only once the fill or the pages have fetched it.
 *
 * The boot shell and data stay on one installed version, online or offline.
 * A new worker waits for the old app's windows to close before activation;
 * a failed or incomplete install cannot replace the working boot cache.
 * Lazy content is verified against that installed generation before use.
 * This is not a complete offline
 * article/audio download, and storage can still be evicted by the browser.
 *
 * The learner's record never passes through here — it lives in
 * localStorage/IndexedDB, outside HTTP caching entirely. */

// The release builder prepends the SHA-256 of its sorted source asset paths
// and digests. Every packaged change then gets a distinct atomic boot cache.
// Unstaged development installs retain an explicit manually bumped fallback.
const DEVELOPMENT_VERSION = 'kairo-v17-dev';
const assetVersion = self.KAIRO_ASSET_VERSION;
if (
  assetVersion !== undefined &&
  (typeof assetVersion !== 'string' || !/^[a-f0-9]{64}$/.test(assetVersion))
) {
  throw new Error('KAIRO_ASSET_VERSION must be a lowercase SHA-256 digest');
}
const VERSION = assetVersion === undefined ? DEVELOPMENT_VERSION : `kairo-${assetVersion}`;
const SCOPE = self.registration.scope;
const CACHE_PREFIX = `kairo:${SCOPE}:`;
const CACHE_NAME = `${CACHE_PREFIX}${VERSION}`;
const DICT_V2_CACHE_PREFIX = `kairo-dict-v2:${SCOPE}:`;
const DICT_V2_CHANNEL = 'nsrs-offline-dict/v2';
const DICT_V2_STAGE_LANES = 6;
const DICT_V2_MAX_SHARD_JSON = 1572864;
const STAMPED = assetVersion !== undefined;
const IDENTITY_PATH = 'build-identity.json';
const MAX_MANIFEST_BYTES = 16 * 1024 * 1024;
const MAX_MANIFEST_FILES = 100000;
const DIGEST = /^[a-f0-9]{64}$/;
const FONT_FILL_LANES = 4;
const SHELL = [
  '.',
  'index.html',
  'fonts.css',
  'corridor.css',
  'editorial.css',
  'rooms/today.css',
  'rooms/read.css',
  'rooms/learn.css',
  'rooms/words.css',
  'rooms/motion.css',
  'rooms/me.css',
  'rooms/cards.css',
  'tighten.css',
  'depth.css',
  'print/ink-hoku-nami.png',
  'corridor.js',
  // G3 — the eleven seams corridor.js imports at boot
  'modules/dictionary.mjs',
  'modules/word-entry.mjs',
  'modules/capture.mjs',
  'modules/study-host.mjs',
  'modules/return.mjs',
  'modules/worlds.mjs',
  'modules/voice.mjs',
  'modules/learner.mjs',
  'modules/drift.mjs',
  'modules/library.mjs',
  'modules/teacher.mjs',
  // the one vocabulary of the voice: corridor.js imports it at boot too (its lines show with no voice layer as well)
  'modules/voice-lines.mjs',
  'modules/srs-ui-copy.mjs',
  'maintenance/report-client.js',
  'maintenance/report-client.css',
  'register.css',
  'reading-controller.mjs',
  'teacher-context.mjs',
  'teacher-drafts.mjs',
  'teacher-draft-controller.mjs',
  'sentence-drafts.mjs',
  'sentence-draft-controller.mjs',
  'sentence-practice.mjs',
  'reading-position.mjs',
  'feed-controller.mjs',
  'assessment-controller.mjs',
  'assessment-v2-controller.mjs',
  'assessment-learning.mjs',
  'assessment-question-practice.mjs',
  'assessment-question-view.mjs',
  'assessment-question-source.mjs',
  'assessment-view.mjs',
  'assessment-delivery.mjs',
  'assessment-cloze.mjs',
  'assessment-received.mjs',
  'assessment-enrichment.mjs',
  'assessment-finalization.mjs',
  'record-controller.mjs',
  'record-host.mjs',
  'record-app.mjs',
  'record-binding.mjs',
  'record-sync.mjs',
  'publisher-controller.mjs',
  'source-inbox.mjs',
  'source-processing.mjs',
  'corridor-ink.js',
  'vendor/shared-study-engine/client/vendor/ts-fsrs.mjs',
  // the one schedule owner every deck, review and practice asks
  'vendor/shared-study-engine/client/vendor/srs-core.mjs',
  // HOOKS r8: the one review caller, W3's help-relevance rule and its catalog, installed beside it
  'review-caller.mjs',
  'help-relevance.mjs',
  'data/help-relevance-catalog.json',
  // HOOKS r8 rev 3.2 §7: the journey's lifecycle, switched by JOURNEY_WRITES
  'journey-lifecycle.mjs',
  // M4 v0: the quest adapter, imported beside the lifecycle when the switch is ON
  'm4-quest.mjs',
  // Worldcraft preview (2026-11-10): the door on 職 / 識 / 織 loads these on its first press
  'm4-worldcraft.mjs',
  'worldcraft-view.mjs',
  'worldcraft-host.mjs',
  'worldcraft.css',
  'dictionary-worker.js',
  'skip-core.js',
  'skip-ui.js',
  'skip-ui.css',
  'data/share_alike/skip.json',
  'drift-layer.css',
  'drift-layer.js',
  // 宙's mount, a boot script of index.html; the engine and its data load only where the sky shows, and offline
  // without them the mount gives the old first screen back
  'sky/mount.mjs',
  // the print look's reader (an article's pigments, the old first screen's word inks), a boot script of index.html;
  // its plates (print/) are verified and cached on first use like any release asset
  'print-look.mjs',
  // the look seal on every page, a boot script of index.html
  'look-seal.js',
  'manifest.webmanifest',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'reference-core.js',
  'reference-ui.js',
  'kanji-structure.js',
  'kanji-family.js',
  'kanji-course.js',
  'kanji-world-encounter.mjs',
  'kanji-world-encounter.css',
  'kanji-world/rajomon-content.json',
  // The scene itself (kanji-world/rajomon-r1.png, 5 MB) is NOT precached, for the
  // tokens' reason (A52): it ships as a required release asset the fetch handler
  // verifies and caches on first use, and the encounter names an unavailable scene.
  'data/share_alike/kanji-structure.json',
  'data/share_alike/kanji-family.json',
  'reference-ui.css',
  'data/share_alike/reference-extra.json',
  'data/share_alike/kkld.json',
  // 単語帳 opens offline from install, like the context deck
  // 集中道場 › デッキ opens offline from install
  'decks/player/engine.js',
  'decks/player/mount.js',
  'shared-study-content.mjs',
  // index.html loads the study pairing's page-start module before corridor.js: a paired device must find it offline
  // too, or its Learn routes would fall back to the old player unseen. It imports nothing. The paired host, the sync
  // transport and the engine behind it are verified and kept on first use, like the other shared study modules.
  'shared-study-boot.mjs',
  'decks/player/player.css',
  'decks/player/host.js',
  // …with what mount.js fetches at load, so a first visit then offline still opens a deck
  'data/fsrs-pin.json',
  // Private data lives in IndexedDB; only the reader and scheduler are cached.
  'decks/personal/mount.mjs',
  'decks/personal/engine.mjs',
  'decks/personal/schema.mjs',
  'decks/personal/enrichment.mjs',
  'decks/personal/host-bridge.mjs',
  'decks/personal/store.mjs',
  'decks/personal/personal.css',
  // The answer's shared dictionary and remember-list doors work on first
  // offline use after installation. Full dictionary shards remain on demand.
  'data/proprietary_safe/kanken.json',
  'data/proprietary_safe/sem.json',
  'data/share_alike/kanji.json',
  'data/share_alike/words.json',
  'data/share_alike/idioms.json',
  'data/share_alike/dict.json',
  'data/share_alike/strokes.json',
  'data/share_alike/radicals214.json',
  'data/original/grammar-v11.json',
  'decks/kotoba-mine/deck.json',
  'decks/kotoba-mcd/deck.json',
  'decks/n2/deck.json',
  'decks/n1/deck.json',
  'decks/senmon/deck.json',
  'decks/kotoba-master/deck.json',
  // Their tokens side files (deck.tokens) are NOT precached: the fetch handler verifies
  // and caches them on first use, so the back's tap targets work offline after one sitting while
  // the install stays light (A52).
  'decks/context-dense/mount.js',
  'decks/context-dense/engine.js',
  'decks/context-dense/deck.json',
  'decks/context-dense/context-deck.css',
  'decks/context-dense/standalone.html',
];

// Keep this in step with boot()'s awaited data and scheduler import. Testing
// installs from an inert page, then starts Corridor for the first time
// offline: an ordinary online visit would hide a missing prerequisite.
const BOOT_DATA = [
  'data/manifest.json',
  'data/assessment/catalog.json',
  'data/assessment/sources.json',
  'data/fsrs-pin.json',
  'data/articles/index.json',
  'data/proprietary_safe/kanken.json',
  'data/proprietary_safe/sem.json',
  'data/share_alike/kanji.json',
  'data/share_alike/words.json',
  'data/share_alike/idioms.json',
  'data/share_alike/dict.json',
  'data/share_alike/strokes.json',
  'data/share_alike/radicals214.json',
  'data/original/grammar-v11.json',
  'vendor/shared-study-engine/client/vendor/ts-fsrs.mjs',
  'modules/reading-core.mjs',
  'modules/feed-core.mjs',
  'modules/assessment-core.mjs',
  'modules/learning-core.mjs',
  'modules/record-core.mjs',
  // corridor.js imports device-voice.mjs at boot; first offline launch needs it.
  'device-voice.mjs',
  // The voice layer is loaded beside the app at boot (corridor.js). Offline it is what plays an article's own recording
  // and says in words why nothing else can be voiced, so it and everything it imports travel with the install. Offline it
  // also plays every clip this device has kept (voice-clip-store.mjs).
  'modules/voice-layer.mjs',
  'modules/ear.mjs',
  'modules/voice-bands.mjs',
  'modules/card-audio.mjs',
  'modules/save-places.mjs',
  'modules/voice-seam.mjs',
  'modules/voice-client.mjs',
  'modules/voice-clip-store.mjs',
  'modules/reader-pocket.mjs',
  'modules/nihongo-speech/audio/speech-text.mjs',
  'modules/nihongo-speech/audio/speech-queue.mjs',
  'modules/nihongo-speech/audio/speech-player.mjs',
  'modules/nihongo-speech/audio/speech-input.mjs',
  'modules/nihongo-speech/audio/speak-keys.mjs',
  'modules/nihongo-speech/schema/event.mjs',
];
// The guided session (S.view 'guided') is imported only when its door is pressed, so an install
// that stopped at the boot core left the room unable to open offline unless it had been opened
// online first. Its modules, styles and set index travel with the install; its question sets and
// sprite sheet are read from the release manifest (every file under guided/ but the provenance
// note), so a new set needs no edit here.
const GUIDED_ROOM = [
  'guided-session.mjs',
  'guided-session-engine.mjs',
  'guided-session-content.mjs',
  'guided-session.css',
  'guided-moments.mjs',
  'guided-moments.css',
  'guided/sets/index.json',
];
// 話す · Speak is imported only when its door is pressed too, "loaded like the guided session" (corridor.js, track C):
// its module, its core and its styles travel with the install, so the room opens offline, where it plays and shadows
// kept lines (676a4754), without having been opened online first.
const SPEAK_ROOM = [
  'speak.js',
  'speak-core.mjs',
  'rooms/speak.css',
];
const guidedAsset = (path) => path.startsWith('guided/') && !path.endsWith('.md');
// Shared study modules/content are verified and cached on first bound use.
// Shared fonts use the same verified reuse path, but are fetched lazily rather
// than joining every ordinary Bunki installation's background download.
const backgroundFontAsset = (path) => /^fonts\/[^/]+\.woff2$/.test(path);
const fontAsset = (path) => backgroundFontAsset(path) || /^vendor\/shared-study-engine\/client\/app\/fonts\/[^/]+\.woff2$/.test(path);
const fontUrl = (url) => url.startsWith(SCOPE) && fontAsset(url.slice(SCOPE.length));
const PRECACHE_URLS = new Set(
  [...SHELL, ...BOOT_DATA, ...GUIDED_ROOM, ...SPEAK_ROOM].map((path) => new URL(path, SCOPE).href),
);

const assetUrl = (path) => new URL(path.split('/').map(encodeURIComponent).join('/'), SCOPE).href;
const IDENTITY_URL = assetUrl(IDENTITY_PATH);
const WORKER_URL = assetUrl('sw.js');
let installedRelease;

async function digest(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/** Bound response consumption before allocating the final buffer. Manifest
 * lengths describe decoded file bytes, not HTTP compression or range bytes. */
async function readBytes(response, limit) {
  if (response.status !== 200 || response.redirected) throw new Error('asset response unavailable');
  const reader = response.body?.getReader();
  if (!reader) throw new Error('asset body unavailable');
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) throw new Error('asset exceeds declared length');
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function responseFromBytes(response, bytes) {
  const headers = new Headers(response.headers);
  headers.delete('content-encoding');
  headers.set('content-length', String(bytes.byteLength));
  return new Response(bytes, { status: 200, headers });
}

async function verifiedResponse(response, entry) {
  const bytes = await readBytes(response, entry.bytes);
  if (bytes.byteLength !== entry.bytes || (await digest(bytes)) !== entry.sha256) {
    throw new Error('asset does not belong to installed release');
  }
  return responseFromBytes(response, bytes);
}

function networkAsset(url) {
  // Static assets have no account/credential authority. Request complete
  // bodies even for a media range request, because a partial response cannot
  // prove the file's digest. Returning the verified full 200 body is valid.
  return fetch(new Request(url, { cache: 'no-store', credentials: 'omit', redirect: 'error' }));
}

/** Validate both manifest digests. Its declared source stamp alone is not a
 * trust anchor: reconstruct the builder's sorted unstamped input digest.
 * 404.html is a derived index copy; sw.js is the sole stamped source file. */
async function validateRelease(identityResponse, workerResponse) {
  if (!identityResponse || !workerResponse) throw new Error('installed release identity missing');
  const identityBytes = await readBytes(identityResponse, MAX_MANIFEST_BYTES);
  const manifest = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(identityBytes));
  if (
    manifest.schemaVersion !== 1 ||
    manifest.product !== 'KAIRO' ||
    manifest.sourceAssetSha256 !== assetVersion ||
    !DIGEST.test(manifest.artifactSha256) ||
    !Array.isArray(manifest.files) ||
    !manifest.files.length ||
    manifest.files.length > MAX_MANIFEST_FILES
  ) {
    throw new Error('unsupported or mismatched release manifest');
  }
  const entries = new Map();
  for (const entry of manifest.files) {
    if (
      !entry ||
      Object.keys(entry).length !== 3 ||
      typeof entry.path !== 'string' ||
      !entry.path ||
      entry.path.length > 2048 ||
      entry.path.includes('\\') ||
      Array.from(entry.path).some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127) ||
      entry.path.split('/').some((part) => !part || part === '.' || part === '..') ||
      entry.path === IDENTITY_PATH ||
      !Number.isSafeInteger(entry.bytes) ||
      entry.bytes < 0 ||
      !DIGEST.test(entry.sha256)
    ) {
      throw new Error('invalid release file entry');
    }
    const url = assetUrl(entry.path);
    if (entries.has(url)) throw new Error('duplicate release file entry');
    entries.set(url, entry);
  }
  if (
    (await digest(new TextEncoder().encode(JSON.stringify(manifest.files)))) !==
    manifest.artifactSha256
  ) {
    throw new Error('release file manifest digest mismatch');
  }
  const index = entries.get(assetUrl('index.html'));
  const fallback = entries.get(assetUrl('404.html'));
  const worker = entries.get(WORKER_URL);
  if (
    !index ||
    !fallback ||
    !worker ||
    fallback.sha256 !== index.sha256 ||
    fallback.bytes !== index.bytes
  )
    throw new Error('release bootstrap entries missing or inconsistent');
  const verifiedWorker = await verifiedResponse(workerResponse, worker);
  const workerText = await verifiedWorker.clone().text();
  const stamp = workerText.match(/^self\.KAIRO_ASSET_VERSION = (["'])([a-f0-9]{64})\1;\n/);
  if (!stamp || stamp[2] !== assetVersion) throw new Error('release worker stamp mismatch');
  const unstampedHash = await digest(new TextEncoder().encode(workerText.slice(stamp[0].length)));
  const inputs = manifest.files
    .filter((entry) => entry.path !== '404.html')
    .map((entry) => ({
      path: entry.path,
      sha256: entry.path === 'sw.js' ? unstampedHash : entry.sha256,
    }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  if ((await digest(new TextEncoder().encode(JSON.stringify(inputs)))) !== assetVersion) {
    throw new Error('release source digest mismatch');
  }
  for (const path of [...SHELL.filter((path) => path !== '.'), ...BOOT_DATA, ...GUIDED_ROOM, ...SPEAK_ROOM]) {
    if (!entries.has(assetUrl(path))) throw new Error(`release boot entry missing: ${path}`);
  }
  return {
    entries,
    identity: responseFromBytes(identityResponse, identityBytes),
    worker: verifiedWorker,
  };
}

async function readInstalledRelease(cache) {
  if (!installedRelease) {
    installedRelease = Promise.all([cache.match(IDENTITY_URL), cache.match(WORKER_URL)]).then(
      ([identity, worker]) => validateRelease(identity, worker),
    );
    // Eviction/corruption must fail closed, but a later repaired cache may retry.
    installedRelease.catch(() => {
      installedRelease = undefined;
    });
  }
  return installedRelease;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      if (!STAMPED) {
        // Explicit development fallback: no production generation guarantee.
        const cache = await caches.open(CACHE_NAME);
        await cache.addAll([...PRECACHE_URLS].map((url) => new Request(url, { cache: 'reload' })));
        return;
      }
      const [identity, worker] = await Promise.all([
        networkAsset(IDENTITY_URL),
        networkAsset(WORKER_URL),
      ]);
      const release = await validateRelease(identity, worker);
      const guided = [...release.entries.values()].map((entry) => entry.path).filter(guidedAsset);
      const urls = [
        ...new Set(
          [...SHELL.filter((path) => path !== '.'), ...BOOT_DATA, ...GUIDED_ROOM, ...SPEAK_ROOM, ...guided].map(
            assetUrl,
          ),
        ),
      ];
      const verified = await Promise.all(
        urls.map(async (url) => [
          url,
          await verifiedResponse(await networkAsset(url), release.entries.get(url)),
        ]),
      );
      verified.push([IDENTITY_URL, release.identity], [WORKER_URL, release.worker]);
      // No candidate entry is published until all mandatory bytes match. The
      // candidate is not active until every write commits; failed new caches
      // are removed without disturbing an existing generation of this identity.
      const existed = (await caches.keys()).includes(CACHE_NAME);
      const cache = await caches.open(CACHE_NAME);
      try {
        await Promise.all(verified.map(([url, response]) => cache.put(url, response.clone())));
      } catch (error) {
        if (!existed) await caches.delete(CACHE_NAME);
        throw error;
      }
      installedRelease = Promise.resolve(release);
      // Do not skipWaiting: existing controlled windows keep their generation.
    })(),
  );
});

// CacheStorage is origin-wide. Even another KAIRO installation on a
// different Pages subpath owns its own cache. Legacy unscoped keys are
// left alone because this worker cannot prove exclusive ownership.
const otherGenerations = () =>
  caches
    .keys()
    .then((keys) => keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME));

async function reusedFont(url, entry) {
  const names = await otherGenerations().catch(() => []);
  for (const name of names) {
    const reused = await caches
      .open(name)
      .then((source) => source.match(url))
      .then((hit) => hit && verifiedResponse(hit, entry))
      .catch(() => undefined);
    if (reused) return reused;
  }
  return undefined;
}

async function fetchedFont(url, entry) {
  return verifiedResponse(await networkAsset(url), entry);
}

async function pruneGeneration(name) {
  const source = await caches.open(name);
  const requests = await source.keys();
  const stale = requests.filter((request) => !fontUrl(request.url));
  await Promise.all(stale.map((request) => source.delete(request)));
  if (stale.length === requests.length) await caches.delete(name);
}

/** Only a generation activation has pruned to its fonts is drained: a newer
 * generation waiting to activate always holds its boot core. */
async function drainGeneration(name, cache, release, held) {
  const source = await caches.open(name);
  const urls = (await source.keys()).map((request) => request.url);
  if (!urls.length || !urls.every(fontUrl)) return;
  let left = urls.length;
  for (const url of urls) {
    const entry = release.entries.get(url);
    const removed = await Promise.resolve()
      .then(async () => {
        if (held.has(url) || !entry) return;
        const hit = await source.match(url);
        const copy = hit && (await verifiedResponse(hit, entry).catch(() => undefined));
        if (!copy) return;
        await cache.put(url, copy);
        held.add(url);
      })
      .then(() => source.delete(url))
      .catch(() => false);
    if (removed) left -= 1;
  }
  if (!left) await caches.delete(name);
}

/** Never awaited by install or activation. Every font is settled on its own. */
async function fillFonts() {
  const cache = await caches.open(CACHE_NAME);
  const release = await readInstalledRelease(cache);
  const held = new Set((await cache.keys()).map((request) => request.url));
  for (const name of await otherGenerations()) {
    await drainGeneration(name, cache, release, held).catch(() => {});
  }
  const missing = [...release.entries].filter(
    ([url, entry]) => backgroundFontAsset(entry.path) && !held.has(url),
  );
  const lane = async () => {
    for (let next = missing.shift(); next; next = missing.shift()) {
      const [url, entry] = next;
      await fetchedFont(url, entry)
        .then((response) => cache.put(url, response))
        .catch(() => {});
    }
  };
  await Promise.all(Array.from({ length: FONT_FILL_LANES }, lane));
}

let fontFill;

/** One fill per worker lifetime, shared by every trigger; never rejects. */
function resumeFontFill() {
  if (!STAMPED) return undefined;
  if (!fontFill) {
    fontFill = fillFonts().catch(() => {
      fontFill = undefined;
    });
  }
  return fontFill;
}

self.addEventListener('activate', (event) => {
  const activated = otherGenerations()
    .then((keys) =>
      Promise.all(keys.map(STAMPED ? pruneGeneration : (key) => caches.delete(key))),
    )
    .then(() => self.clients.claim());
  event.waitUntil(activated);
  activated.then(resumeFontFill, () => {});
});

function fetchAndStore(request, cache) {
  return fetch(request).then((response) => ({
    response,
    // A cache failure must not turn a successful online request into a failed
    // read. Partial/range responses cannot be stored with Cache.put.
    stored:
      cache && response.status === 200
        ? cache.put(request, response.clone()).catch(() => {})
        : undefined,
  }));
}

function updateNeeded() {
  return new Response(
    'This resource is unavailable in the installed KAIRO version. Reconnect and close the app’s windows to finish an available update.',
    {
      status: 503,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'no-store',
        'x-kairo-update-needed': '1',
      },
    },
  );
}

// Explicit build-ID offline staging for nsrs-offline-dictionary/v2-sharded.
// Every manifest, core, and passage shard is verified by exact byte length and
// SHA-256 before offlineReady becomes true. Active tabs stay pinned to their
// buildId until closed, and any storage eviction withdraws offlineReady at once.
const dictV2Builds = new Map();
const dictV2TabPins = new Map();

function dictV2CacheName(buildId) {
  return `${DICT_V2_CACHE_PREFIX}${buildId}`;
}

function dictV2SafeRelPath(rel) {
  return (
    typeof rel === 'string' &&
    rel.length > 0 &&
    !rel.startsWith('/') &&
    !rel.includes('\\') &&
    !rel.split('/').some((part) => !part || part === '.' || part === '..')
  );
}

function dictV2Descriptor(payload) {
  const buildId = typeof payload?.buildId === 'string' ? payload.buildId.trim() : '';
  if (!/^[A-Za-z0-9._-]{8,128}$/.test(buildId)) throw new Error('invalid-dict-v2-build-id');
  const rawBase = typeof payload?.base === 'string' && payload.base ? payload.base : 'data/shared-study/dictionary-v2/';
  const baseUrl = new URL(rawBase.endsWith('/') ? rawBase : `${rawBase}/`, SCOPE).href;
  if (!baseUrl.startsWith(SCOPE)) throw new Error('invalid-dict-v2-base');
  const manifest = payload?.manifest;
  if (
    !manifest ||
    manifest.format !== 'nsrs-offline-dictionary/v2-sharded' ||
    manifest.version !== 2 ||
    !Array.isArray(manifest.shards) ||
    !manifest.shards.length
  ) {
    throw new Error('invalid-dict-v2-manifest');
  }
  const manifestRel = typeof payload.manifestPath === 'string' ? payload.manifestPath : 'manifest.json';
  if (
    !dictV2SafeRelPath(manifestRel) ||
    !DIGEST.test(payload.manifestSha256 ?? '') ||
    !Number.isSafeInteger(payload.manifestBytes) ||
    payload.manifestBytes < 1
  ) {
    throw new Error('invalid-dict-v2-manifest-pin');
  }
  const core = manifest.core;
  if (
    !core ||
    !dictV2SafeRelPath(core.path) ||
    !DIGEST.test(core.gzipSha256 ?? '') ||
    !Number.isSafeInteger(core.gzipBytes) ||
    core.gzipBytes < 1
  ) {
    throw new Error('invalid-dict-v2-core');
  }
  const files = new Map();
  const addFile = (rel, bytes, sha256) => {
    const url = new URL(rel, baseUrl).href;
    if (!url.startsWith(baseUrl) || files.has(url)) throw new Error(`invalid-dict-v2-file:${rel}`);
    files.set(url, { path: rel, url, bytes, sha256 });
  };
  addFile(manifestRel, payload.manifestBytes, payload.manifestSha256);
  addFile(core.path, core.gzipBytes, core.gzipSha256);
  for (const shard of manifest.shards) {
    if (
      !shard ||
      !dictV2SafeRelPath(shard.path) ||
      !DIGEST.test(shard.gzipSha256 ?? '') ||
      !Number.isSafeInteger(shard.gzipBytes) ||
      shard.gzipBytes < 1 ||
      !Number.isSafeInteger(shard.jsonBytes) ||
      shard.jsonBytes < 1 ||
      shard.jsonBytes > DICT_V2_MAX_SHARD_JSON
    ) {
      throw new Error(`invalid-dict-v2-shard:${shard?.id ?? 'unknown'}`);
    }
    addFile(shard.path, shard.gzipBytes, shard.gzipSha256);
  }
  return { buildId, baseUrl, files };
}

async function dictV2Broadcast(message) {
  if (typeof self.clients?.matchAll !== 'function') return;
  try {
    const clients = await self.clients.matchAll({ includeUncontrolled: true });
    for (const client of clients) client.postMessage(message);
  } catch {}
}

async function dictV2VerifyEntry(cache, entry) {
  const hit = await cache.match(entry.url).catch(() => undefined);
  if (!hit) return null;
  try {
    return await verifiedResponse(hit, entry);
  } catch {
    await cache.delete(entry.url).catch(() => {});
    return null;
  }
}

async function dictV2VerifyBuild(buildId) {
  const state = dictV2Builds.get(buildId);
  if (!state) {
    return {
      ok: true,
      buildId,
      offlineReady: false,
      verifiedCount: 0,
      expectedCount: 0,
      missing: [],
    };
  }
  const cacheNames = await caches.keys().catch(() => []);
  const cacheName = dictV2CacheName(buildId);
  if (!cacheNames.includes(cacheName)) {
    const wasReady = state.offlineReady;
    state.offlineReady = false;
    const missing = [...state.files.values()].map((f) => f.path);
    if (wasReady) {
      await dictV2Broadcast({
        type: DICT_V2_CHANNEL,
        event: 'OFFLINE_READY_WITHDRAWN',
        buildId,
        missing,
      });
    }
    return {
      ok: true,
      buildId,
      offlineReady: false,
      verifiedCount: 0,
      expectedCount: state.files.size,
      missing,
    };
  }
  const cache = await caches.open(cacheName);
  const missing = [];
  let verifiedCount = 0;
  for (const entry of state.files.values()) {
    const ok = await dictV2VerifyEntry(cache, entry);
    if (ok) verifiedCount += 1;
    else missing.push(entry.path);
  }
  const nextReady = missing.length === 0 && verifiedCount === state.files.size;
  const wasReady = state.offlineReady;
  state.offlineReady = nextReady;
  if (wasReady && !nextReady) {
    await dictV2Broadcast({
      type: DICT_V2_CHANNEL,
      event: 'OFFLINE_READY_WITHDRAWN',
      buildId,
      missing,
    });
  }
  return {
    ok: true,
    buildId,
    offlineReady: nextReady,
    verifiedCount,
    expectedCount: state.files.size,
    missing,
  };
}

async function dictV2StageBuild(payload) {
  const desc = dictV2Descriptor(payload);
  const existing = dictV2Builds.get(desc.buildId);
  const state = existing ?? {
    buildId: desc.buildId,
    baseUrl: desc.baseUrl,
    files: desc.files,
    offlineReady: false,
  };
  state.baseUrl = desc.baseUrl;
  state.files = desc.files;
  state.offlineReady = false;
  dictV2Builds.set(desc.buildId, state);

  const cache = await caches.open(dictV2CacheName(desc.buildId));
  let releaseEntries = null;
  if (STAMPED) {
    const mainCache = await caches.open(CACHE_NAME).catch(() => null);
    if (mainCache) {
      const release = await readInstalledRelease(mainCache).catch(() => null);
      if (release) releaseEntries = release.entries;
    }
  }
  const missing = [];
  let reusedCount = 0;
  for (const entry of desc.files.values()) {
    if (releaseEntries) {
      const pinned = releaseEntries.get(entry.url);
      if (!pinned || pinned.bytes !== entry.bytes || pinned.sha256 !== entry.sha256) {
        throw new Error(`dict-v2-release-mismatch:${entry.path}`);
      }
    }
    const already = await dictV2VerifyEntry(cache, entry);
    if (already) reusedCount += 1;
    else missing.push(entry);
  }

  let fetchedCount = 0;
  const failed = [];
  const queue = [...missing];
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      try {
        const response = await verifiedResponse(await networkAsset(next.url), next);
        await cache.put(next.url, response);
        fetchedCount += 1;
      } catch (error) {
        failed.push({ path: next.path, error: String(error?.message || error) });
      }
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(DICT_V2_STAGE_LANES, Math.max(1, queue.length)) }, worker),
  );
  const verified = await dictV2VerifyBuild(desc.buildId);
  return {
    ...verified,
    reusedCount,
    fetchedCount,
    failed,
  };
}

function dictV2PinTab(buildId, tabId) {
  if (!buildId || !tabId) throw new Error('invalid-dict-v2-pin');
  dictV2TabPins.set(String(tabId), String(buildId));
  return { ok: true, buildId: String(buildId), tabId: String(tabId), pinnedTabs: dictV2TabPins.size };
}

function dictV2UnpinTab(tabId) {
  if (!tabId) throw new Error('invalid-dict-v2-unpin');
  dictV2TabPins.delete(String(tabId));
  return { ok: true, tabId: String(tabId), pinnedTabs: dictV2TabPins.size };
}

async function dictV2Prune(keepBuildId = null) {
  const pinnedBuilds = new Set(dictV2TabPins.values());
  if (keepBuildId) pinnedBuilds.add(String(keepBuildId));
  const names = await caches.keys();
  const deleted = [];
  const pinned = [];
  for (const name of names) {
    if (!name.startsWith(DICT_V2_CACHE_PREFIX)) continue;
    const id = name.slice(DICT_V2_CACHE_PREFIX.length);
    if (pinnedBuilds.has(id)) {
      pinned.push(id);
      continue;
    }
    await caches.delete(name);
    dictV2Builds.delete(id);
    deleted.push(id);
  }
  return { ok: true, deleted, pinned };
}

async function dictV2MatchStaged(url) {
  for (const [buildId, state] of dictV2Builds) {
    const entry = state.files.get(url);
    if (!entry) continue;
    const cacheNames = await caches.keys().catch(() => []);
    const cacheName = dictV2CacheName(buildId);
    if (!cacheNames.includes(cacheName)) {
      if (state.offlineReady) {
        state.offlineReady = false;
        await dictV2Broadcast({
          type: DICT_V2_CHANNEL,
          event: 'OFFLINE_READY_WITHDRAWN',
          buildId,
          missing: [entry.path],
        });
      }
      continue;
    }
    const cache = await caches.open(cacheName);
    const hit = await dictV2VerifyEntry(cache, entry);
    if (hit) return hit;
    if (state.offlineReady) {
      state.offlineReady = false;
      await dictV2Broadcast({
        type: DICT_V2_CHANNEL,
        event: 'OFFLINE_READY_WITHDRAWN',
        buildId,
        missing: [entry.path],
      });
    }
  }
  return null;
}

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== DICT_V2_CHANNEL) return;
  const reply = (payload) => {
    try {
      event.ports?.[0]?.postMessage(payload);
    } catch {}
  };
  const run = (async () => {
    try {
      if (data.action === 'STAGE') reply(await dictV2StageBuild(data));
      else if (data.action === 'STATUS' || data.action === 'VERIFY')
        reply(await dictV2VerifyBuild(String(data.buildId || '')));
      else if (data.action === 'PIN_TAB') reply(dictV2PinTab(data.buildId, data.tabId));
      else if (data.action === 'UNPIN_TAB') reply(dictV2UnpinTab(data.tabId));
      else if (data.action === 'PRUNE') reply(await dictV2Prune(data.keepBuildId ?? null));
      else reply({ ok: false, error: 'unknown-dict-v2-action' });
    } catch (error) {
      reply({ ok: false, offlineReady: false, error: String(error?.message || error) });
    }
  })();
  if (typeof event.waitUntil === 'function') event.waitUntil(run);
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // the AI key's traffic is never ours
  if (!url.href.startsWith(SCOPE)) return;

  const relativePath = url.href.slice(SCOPE.length);
  // API traffic (the report service) is live by nature: never a release asset, never answered
  // from the installed version — it goes to the network, or fails as the network fails
  if (/^api\//.test(relativePath)) return;
  const isContent = /^(data|vendor|print|modules|fonts)\//.test(relativePath);
  const navigation = request.mode === 'navigate';
  // The canonical study UI is an actual document inside Bunki, not an app route.
  // Preserve its own document under control; other navigations keep the shell.
  const sharedFrame = url.pathname === new URL('decks/player/shared-frame.html', SCOPE).pathname;
  const task = (async () => {
    const canonicalPath = `${url.origin}${url.pathname}`;
    if (!navigation && dictV2Builds.size > 0) {
      const stagedHit = await dictV2MatchStaged(canonicalPath);
      if (stagedHit) return { response: stagedHit };
    }
    const cache = await caches.open(CACHE_NAME).catch(() => null);
    if (STAMPED) {
      if (!cache) return { response: updateNeeded() };
      try {
        const release = await readInstalledRelease(cache);
        const canonical = navigation ? assetUrl(sharedFrame ? 'decks/player/shared-frame.html' : 'index.html') : `${url.origin}${url.pathname}`;
        if (canonical === IDENTITY_URL) return { response: release.identity.clone() };
        const entry = release.entries.get(canonical);
        if (!entry) return { response: updateNeeded() };
        const hit = await cache.match(canonical);
        if (hit) return { response: hit };
        const reused = fontAsset(entry.path) ? await reusedFont(canonical, entry) : undefined;
        const response = reused ?? (await verifiedResponse(await networkAsset(canonical), entry));
        return { response, stored: cache.put(canonical, response.clone()).catch(() => {}) };
      } catch {
        return { response: updateNeeded() };
      }
    }
    const cachedRequest = navigation ? new URL(sharedFrame ? 'decks/player/shared-frame.html' : 'index.html', SCOPE).href : request;
    const hit = cache ? await cache.match(cachedRequest).catch(() => undefined) : undefined;
    const cacheFirst = navigation || PRECACHE_URLS.has(url.href) || isContent;
    if (cacheFirst && hit) return { response: hit };
    try {
      return await fetchAndStore(request, cache);
    } catch {
      if (hit) return { response: hit };
      return { response: updateNeeded() };
    }
  })();
  event.respondWith(task.then(({ response }) => response));
  // Register the lifetime hold during dispatch, including the asynchronous
  // put, while returning the network response without waiting for disk I/O.
  event.waitUntil(
    task
      .then(({ stored }) => stored)
      .catch(() => {})
      .then(resumeFontFill),
  );
});
