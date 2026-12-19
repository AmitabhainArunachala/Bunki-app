/* global Buffer, Headers, MessageChannel, Response, TextDecoder, TextEncoder, URL, clearTimeout, document, fetch, navigator, process, setTimeout, window */
/**
 * PR-5.5 Sharded Passages & 3-Transport Offline Proof Suite.
 *
 * Verifies:
 * 1. Mandatory 1-chunk 3-transport proof (PWA SW without caller inventory,
 *    iOS Swift LoopbackServer, standalone file:// HTML with zero fetch).
 * 2. Real 31,468-passage corpus sharding invariants (monolith retired,
 *    split core <= 1.2 MB decimal JSON per chunk, shards <= 1.5 MB decimal JSON,
 *    strictly codepoint-sorted disjoint ranges, single unified JMdict 3.6.2+20260803141815,
 *    lossless coverage parity).
 * 3. Real full-corpus runtime TRUE physical peak decoded memory < 10,000,000 B
 *    (< 10 MB decimal) with single-allocation readBounded and strict evict-before-load.
 * 4. Real full-corpus cold offline read of a previously unopened passage
 *    across ALL 3 transports:
 *    - Transport 1: PWA Service Worker explicit build-ID offline-ready staging
 *      with zero caller inventory in real headless Chromium (go offline -> cold read).
 *    - Transport 2: REAL `build-corridor-site.mjs` built site served through compiled
 *      Swift `LoopbackServer.swift` + `AssetCatalog` over 127.0.0.1 (including
 *      `/decks/player/shared-frame.html`, all 6 core chunks, and unopened shard).
 *    - Transport 3: REAL production `corridor-standalone.html` produced by
 *      `build-standalone.mjs --embed-shared-dictionary-v2` booted on `file://` in
 *      real headless Chromium with ZERO `fetch('file://')` calls and < 10 MB peak.
 */
import { createHash, webcrypto } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { gzipSync } from 'node:zlib';

import { chromium } from 'playwright-core';
import { describe, expect, it } from 'vitest';

import {
  SHARED_DECKS,
  decodeSharedContent,
  sharedDictionaryBuild,
} from '../prototypes/corridor/shared-study-content.mjs';
import { buildStandaloneSharedDictionaryHtml } from '../prototypes/corridor/tools/build-standalone.mjs';
import {
  loadOfflineDictionary,
  V2_SHARDED_FORMAT,
  compareCodepoints,
} from '../prototypes/corridor/vendor/shared-study-engine/client/app/dictionary-loader.mjs';
import { prepareOfflineDictionary } from '../prototypes/corridor/vendor/shared-study-engine/client/player/dictionary.mjs';
import * as grammar from '../prototypes/corridor/vendor/shared-study-engine/client/grammar/renderer.mjs';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';
import { verifySharedDictionaryArtifact } from '../scripts/shared-study-binding.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');
const CORRIDOR = join(REPO, 'prototypes/corridor');
const SHARED_STUDY_DIR = join(CORRIDOR, 'data/shared-study');
const SHARDED_DIR = join(SHARED_STUDY_DIR, 'dictionary-v2');
const ENGINE_DIR = join(CORRIDOR, 'vendor/shared-study-engine');
const MAX_SHARD_JSON_BYTES = 1_500_000;
const MAX_CORE_CHUNK_JSON_BYTES = 1_200_000;
const PEAK_MEMORY_BUDGET_BYTES = 10_000_000; // Strict 10 MB decimal ceiling
const TEMP_ROOT = realpathSync(tmpdir());
const SWIFT_SCRATCH = join(TEMP_ROOT, 'kairo-ios-build');
const SWIFT_PROBE = join(SWIFT_SCRATCH, 'debug/kairo-host-probe');

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function computeSwiftSourcesHash(dir) {
  const h = createHash('sha256');
  const files = [];
  const walk = (cur) => {
    for (const name of readdirSync(cur).sort()) {
      if (name === '.build' || name === '.swiftpm') continue;
      const full = join(cur, name);
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else if (name.endsWith('.swift') || name === 'Package.swift') files.push(full);
    }
  };
  walk(dir);
  for (const file of files.sort()) {
    h.update(file.slice(dir.length));
    h.update('\0');
    h.update(readFileSync(file));
    h.update('\0');
  }
  return h.digest('hex');
}

function ensureSwiftHostProbe(scenario) {
  if (process.platform !== 'darwin') {
    process.stderr.write(
      `[kairo] ${scenario}: Swift LoopbackServer + AssetCatalog not run on ${process.platform}\n`,
    );
    return null;
  }
  const iosDir = join(REPO, 'apps/kairo-ios');
  const stampPath = join(SWIFT_SCRATCH, '.source-sha256');
  const currentHash = computeSwiftSourcesHash(iosDir);
  const existingHash = existsSync(stampPath) ? readFileSync(stampPath, 'utf8').trim() : '';
  if (!existsSync(SWIFT_PROBE) || existingHash !== currentHash) {
    execFileSync(
      'swift',
      [
        'build',
        '--package-path',
        iosDir,
        '--scratch-path',
        SWIFT_SCRATCH,
        '-Xswiftc',
        '-DHOST_CHECKS',
        '--product',
        'kairo-host-probe',
      ],
      { cwd: REPO, stdio: 'pipe', timeout: 240_000 },
    );
    mkdirSync(SWIFT_SCRATCH, { recursive: true });
    writeFileSync(stampPath, `${currentHash}\n`, 'utf8');
  }
  return SWIFT_PROBE;
}

function buildOneChunkFixture(tmpDir) {
  const text = '雨が降る。';
  const coreEntriesObj = {
    format: 'nsrs-offline-dictionary-core-chunk/v2',
    version: 2,
    chunkId: 'e-00',
    kind: 'entries',
    entries: {
      ame: {
        lemma: '雨',
        reading: 'あめ',
        glosses: ['rain'],
        source: 'JMdict',
        sourceId: '1170650',
      },
    },
  };
  const coreKanjiObj = {
    format: 'nsrs-offline-dictionary-core-chunk/v2',
    version: 2,
    chunkId: 'kanji',
    kind: 'kanji',
    kanji: { 雨: { readings: ['ウ', 'あめ'], meanings: ['rain'] } },
    reviewedEntries: {},
    attribution: { source: 'EDRDG', license: 'CC BY-SA 4.0' },
    jmdictPin: { release: '3.6.2+20260803141815' },
  };
  const shardObj = {
    format: 'nsrs-offline-dictionary-shard/v2',
    version: 2,
    shardId: 'p-000',
    passages: {
      'card-1|passage': {
        sourceSha256: sha256(text),
        sourceText: text,
        tokens: [
          {
            start: 0,
            end: 1,
            unit: 'codepoint',
            surface: '雨',
            lemma: '雨',
            reading: 'あめ',
            entryKey: 'ame',
          },
        ],
      },
    },
  };
  const core0Json = Buffer.from(JSON.stringify(coreEntriesObj), 'utf8');
  const core1Json = Buffer.from(JSON.stringify(coreKanjiObj), 'utf8');
  const shardJson = Buffer.from(JSON.stringify(shardObj), 'utf8');
  const core0Gz = gzipSync(core0Json, { level: 9 });
  const core1Gz = gzipSync(core1Json, { level: 9 });
  const shardGz = gzipSync(shardJson, { level: 9 });
  const coreChunks = [
    {
      id: 'e-00',
      kind: 'entries',
      path: 'core/e-00.json.gz',
      gzipBytes: core0Gz.length,
      gzipSha256: sha256(core0Gz),
      jsonBytes: core0Json.length,
      jsonSha256: sha256(core0Json),
      count: 1,
      firstKey: 'ame',
      lastKey: 'ame',
    },
    {
      id: 'kanji',
      kind: 'kanji',
      path: 'core/kanji.json.gz',
      gzipBytes: core1Gz.length,
      gzipSha256: sha256(core1Gz),
      jsonBytes: core1Json.length,
      jsonSha256: sha256(core1Json),
      count: 1,
      reviewedCount: 0,
    },
  ];
  const shardMeta = {
    id: 'p-000',
    path: 'shards/p-000.json.gz',
    gzipBytes: shardGz.length,
    gzipSha256: sha256(shardGz),
    jsonBytes: shardJson.length,
    jsonSha256: sha256(shardJson),
    passageCount: 1,
    firstKey: 'card-1|passage',
    lastKey: 'card-1|passage',
  };
  const contentHash = sha256(
    Buffer.from(
      JSON.stringify({
        format: V2_SHARDED_FORMAT,
        version: 2,
        core: { chunks: coreChunks },
        shards: [shardMeta],
      }),
      'utf8',
    ),
  );
  const manifest = {
    format: V2_SHARDED_FORMAT,
    version: 2,
    maxShardJsonBytes: MAX_SHARD_JSON_BYTES,
    contentHash,
    core: {
      maxChunkJsonBytes: MAX_CORE_CHUNK_JSON_BYTES,
      totalGzipBytes: core0Gz.length + core1Gz.length,
      totalJsonBytes: core0Json.length + core1Json.length,
      chunks: coreChunks,
    },
    shards: [shardMeta],
    rangeIndex: [{ id: 'p-000', firstKey: 'card-1|passage', lastKey: 'card-1|passage' }],
    extraTextIndex: {},
    totals: {
      entries: 1,
      kanji: 1,
      passages: 1,
      coreChunks: 2,
      shards: 1,
      totalGzipBytes: core0Gz.length + core1Gz.length + shardGz.length,
      totalJsonBytes: core0Json.length + core1Json.length + shardJson.length,
      maxCoreChunkJsonBytes: Math.max(core0Json.length, core1Json.length),
      maxShardJsonBytes: shardJson.length,
    },
    attribution: coreKanjiObj.attribution,
    jmdictPin: { release: '3.6.2+20260803141815' },
    source: { jmdictRelease: '3.6.2+20260803141815' },
  };
  const manifestBytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  const dir = join(tmpDir, 'dictionary-v2');
  mkdirSync(join(dir, 'core'), { recursive: true });
  mkdirSync(join(dir, 'shards'), { recursive: true });
  writeFileSync(join(dir, 'manifest.json'), manifestBytes);
  writeFileSync(join(dir, 'core/e-00.json.gz'), core0Gz);
  writeFileSync(join(dir, 'core/kanji.json.gz'), core1Gz);
  writeFileSync(join(dir, 'shards/p-000.json.gz'), shardGz);
  const catalog = [
    {
      taskKey: 'card-1',
      noteGuid: 'g-1',
      contractId: 'vocabulary.read.v1',
      term: '雨',
      reading: 'あめ',
      ja: text,
    },
  ];
  return {
    dir,
    text,
    catalog,
    manifest,
    manifestBytes,
    manifestSha256: sha256(manifestBytes),
    core0Gz,
    core1Gz,
    shardGz,
  };
}

function makeAssetCatalogDir(rootDir, extraFiles) {
  const required = {
    'index.html': Buffer.from('<!doctype html><title>KAIRO Loopback</title>'),
    'corridor.js': Buffer.from('console.log("kairo")'),
    'sw.js': Buffer.from(''),
    'manifest.webmanifest': Buffer.from('{}'),
  };
  mkdirSync(rootDir, { recursive: true });
  for (const [rel, data] of Object.entries(required)) {
    writeFileSync(join(rootDir, rel), data);
  }
  const allRels = [...Object.keys(required), ...extraFiles].sort();
  const files = allRels.map((rel) => {
    const bytes = readFileSync(join(rootDir, rel));
    return { path: rel, bytes: bytes.length, sha256: sha256(bytes) };
  });
  const artifactSha256 = sha256(JSON.stringify(files));
  const identityBytes = Buffer.from(
    JSON.stringify({ schemaVersion: 1, product: 'KAIRO', artifactSha256, files }),
  );
  writeFileSync(join(rootDir, 'build-identity.json'), identityBytes);
  return { artifactSha256, manifestSha256: sha256(identityBytes), fileCount: files.length };
}

async function startSwiftLoopback(probePath, rootDir, artifactSha256, manifestSha256, port) {
  const proc = spawn(
    probePath,
    ['--serve-catalog', rootDir, artifactSha256, manifestSha256, String(port)],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let stderr = '';
  proc.stderr.on('data', (chunk) => {
    stderr += chunk.toString('utf8');
  });
  const ready = await new Promise((resolveReady, rejectReady) => {
    let stdout = '';
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      rejectReady(new Error(`kairo-host-probe timed out starting on port ${port}: ${stderr}`));
    }, 15_000);
    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
      const nl = stdout.indexOf('\n');
      if (nl >= 0) {
        clearTimeout(timer);
        try {
          resolveReady(JSON.parse(stdout.slice(0, nl)));
        } catch (err) {
          rejectReady(err);
        }
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      rejectReady(new Error(`kairo-host-probe exited early (${code}): ${stderr}`));
    });
  });
  expect(ready.status).toBe('ready');
  return {
    origin: ready.origin,
    stop() {
      proc.kill('SIGTERM');
    },
  };
}

function loadSwVm({ scope = 'https://example.test/app/', network, stores: sharedStores = null }) {
  const source = readFileSync(join(CORRIDOR, 'sw.js'), 'utf8');
  const handlers = {};
  const stores = sharedStores ?? new Map();
  const broadcasts = [];
  const fetched = [];
  const handle = (store) => ({
    addAll: async () => {},
    match: async (key) => store.get(key.url ?? key)?.clone(),
    put: async (key, response) => {
      store.set(key.url ?? key, response.clone());
    },
    keys: async () => [...store.keys()].map((url) => ({ url })),
    delete: async (key) => store.delete(key.url ?? key),
  });
  vm.runInNewContext(source, {
    self: {
      addEventListener: (name, fn) => {
        handlers[name] = fn;
      },
      skipWaiting: async () => {},
      clients: {
        claim: async () => {},
        matchAll: async () => [{ id: 'tab-1', postMessage: (msg) => broadcasts.push(msg) }],
      },
      location: { origin: new URL(scope).origin },
      registration: { scope },
    },
    URL,
    Response,
    Headers,
    TextEncoder,
    TextDecoder,
    Uint8Array,
    crypto: webcrypto,
    fetch: async (request) => {
      const url = request.url ?? request;
      const path = decodeURIComponent(url.slice(scope.length));
      fetched.push(path);
      return network(path);
    },
    Request: class {
      constructor(url) {
        this.url = url;
      }
    },
    caches: {
      open: async (name) => {
        if (!stores.has(name)) stores.set(name, new Map());
        return handle(stores.get(name));
      },
      keys: async () => [...stores.keys()],
      delete: async (name) => stores.delete(name),
    },
  });
  const sendMessage = async (data, clientId = 'tab-1') =>
    new Promise((resolveMsg) => {
      const port = { postMessage: (reply) => resolveMsg(reply) };
      handlers.message({ data, source: { id: clientId }, ports: [port], waitUntil: () => {} });
    });
  const fetchPath = async (relPath, clientId = 'tab-1') => {
    let answered;
    const holds = [];
    handlers.fetch({
      clientId,
      request: { method: 'GET', url: scope + relPath, mode: 'cors' },
      respondWith: (p) => {
        answered = p;
      },
      waitUntil: (p) => holds.push(p),
    });
    const response = await answered;
    await Promise.all(holds);
    return response;
  };
  return { sendMessage, fetchPath, stores, broadcasts, fetched, scope };
}

function loadFullBunkiCatalog() {
  const binding = JSON.parse(
    readFileSync(join(CORRIDOR, 'data/shared-study-content.json'), 'utf8'),
  );
  const pin = JSON.parse(readFileSync(join(ENGINE_DIR, 'client/vendor/fsrs-pin.json'), 'utf8'));
  const decks = Object.fromEntries(
    SHARED_DECKS.map((id) => [
      id,
      JSON.parse(readFileSync(join(CORRIDOR, `decks/${id}/deck.json`), 'utf8')),
    ]),
  );
  const { catalog } = decodeSharedContent(binding, decks, pin);
  const registry = JSON.parse(readFileSync(join(SHARED_STUDY_DIR, 'registry.json'), 'utf8'));
  const grammarMod = JSON.parse(readFileSync(join(SHARED_STUDY_DIR, 'grammar.json'), 'utf8'));
  const reviews = JSON.parse(readFileSync(join(SHARED_STUDY_DIR, 'grammar-reviews.json'), 'utf8'));
  const build = JSON.parse(readFileSync(join(SHARED_STUDY_DIR, 'BUILD.json'), 'utf8'));
  return { binding, build, catalog, registry, grammarMod, reviews };
}

function startCorridorHttpServer() {
  const generatedModules = new Map(
    buildCorridorModules(REPO).map((mod) => [mod.path, Buffer.from(mod.bytes)]),
  );
  const mimeTypes = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.gz': 'application/octet-stream',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
    '.webmanifest': 'application/manifest+json',
  };
  return new Promise((resolveServer, rejectServer) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname === '/__sw_blank.html') {
        const html = Buffer.from(
          `<!doctype html><meta charset="utf-8"><title>SW Stage Probe</title><script type="module">
import * as loader from '/vendor/shared-study-engine/client/app/dictionary-loader.mjs';
import * as dictMod from '/vendor/shared-study-engine/client/player/dictionary.mjs';
window.__LOADER__ = loader;
window.__DICT_MOD__ = dictMod;
</script>`,
        );
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': String(html.length),
          'Cache-Control': 'no-store',
        });
        res.end(html);
        return;
      }
      const rel = decodeURIComponent(url.pathname.replace(/^\/+/u, '')) || 'index.html';
      if (generatedModules.has(rel)) {
        const body = generatedModules.get(rel);
        res.writeHead(200, {
          'Content-Type': 'text/javascript; charset=utf-8',
          'Content-Length': String(body.length),
          'Cache-Control': 'no-store',
        });
        res.end(body);
        return;
      }
      const target = resolve(CORRIDOR, rel);
      if (!target.startsWith(CORRIDOR) || !existsSync(target)) {
        res.writeHead(404);
        res.end();
        return;
      }
      const body = readFileSync(target);
      res.writeHead(200, {
        'Content-Type': mimeTypes[extname(target)] || 'application/octet-stream',
        'Content-Length': String(body.length),
        'Cache-Control': 'no-store',
      });
      res.end(body);
    });
    server.on('error', rejectServer);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolveServer({
        origin: `http://127.0.0.1:${addr.port}`,
        close: () =>
          new Promise((done) => {
            server.closeAllConnections?.();
            server.close(() => done());
          }),
      });
    });
  });
}

describe('PR-5.5 Sharded Passages: Step 1 (1-Chunk 3-Transport Proof)', () => {
  it(
    'proves 1-chunk v2-sharded delivery across PWA SW, Swift LoopbackServer, and file:// standalone HTML',
    { timeout: 120_000 },
    async () => {
      const tmp = mkdtempSync(join(TEMP_ROOT, 'pr55-step1-'));
      let swiftServer = null;
      let browser = null;
      try {
        const fx = buildOneChunkFixture(tmp);

        // 1) Transport 1: PWA Service Worker staging (zero caller inventory), resume, SW restart durability, tab-pinning, eviction withdrawal & offline unopened read
        let online = true;
        let failShardOnce = true;
        const filesMap = new Map([
          ['data/shared-study/dictionary-v2/manifest.json', fx.manifestBytes],
          ['data/shared-study/dictionary-v2/core/e-00.json.gz', fx.core0Gz],
          ['data/shared-study/dictionary-v2/core/kanji.json.gz', fx.core1Gz],
          ['data/shared-study/dictionary-v2/shards/p-000.json.gz', fx.shardGz],
        ]);
        const net = async (path) => {
          if (!online) throw new TypeError('offline');
          if (path.endsWith('p-000.json.gz') && failShardOnce) {
            failShardOnce = false;
            throw new TypeError('interrupted');
          }
          const body = filesMap.get(path);
          return body ? new Response(body, { status: 200 }) : new Response('', { status: 404 });
        };
        let sw = loadSwVm({ network: net });
        const stageReq = {
          type: 'nsrs-offline-dict/v2',
          action: 'STAGE',
          buildId: 'step1-build-a',
          base: 'data/shared-study/dictionary-v2/',
          manifestPath: 'manifest.json',
          manifestSha256: fx.manifestSha256,
          manifestBytes: fx.manifestBytes.length,
        };
        const partial = await sw.sendMessage(stageReq);
        expect(partial.offlineReady).toBe(false);
        expect(partial.verifiedCount).toBe(3);
        expect([...partial.missing]).toEqual(['shards/p-000.json.gz']);

        // Resume downloads ONLY the missing shard, reusing already-verified manifest + 2 core chunks
        const resumed = await sw.sendMessage(stageReq);
        expect(resumed.offlineReady).toBe(true);
        expect(resumed.reusedCount).toBe(3);
        expect(resumed.fetchedCount).toBe(1);

        // Simulate complete SW restart while OFFLINE (only CacheStorage survives)
        online = false;
        sw = loadSwVm({ network: net, stores: sw.stores });
        const prunePinned = await sw.sendMessage({
          type: 'nsrs-offline-dict/v2',
          action: 'PRUNE',
          keepBuildId: 'other-build',
        });
        expect([...prunePinned.pinned]).toContain('step1-build-a');
        expect([...prunePinned.deleted]).toEqual([]);

        // Offline fetch serves the never-opened shard p-000.json.gz after SW restart
        const offlineResp = await sw.fetchPath(
          'data/shared-study/dictionary-v2/shards/p-000.json.gz',
        );
        expect(offlineResp.status).toBe(200);
        expect(Buffer.from(await offlineResp.arrayBuffer()).equals(fx.shardGz)).toBe(true);

        // Storage eviction withdraws offlineReady immediately
        const cacheName = `kairo-dict-v2:${sw.scope}:step1-build-a`;
        sw.stores
          .get(cacheName)
          .delete(`${sw.scope}data/shared-study/dictionary-v2/shards/p-000.json.gz`);
        const afterEvict = await sw.sendMessage({
          type: 'nsrs-offline-dict/v2',
          action: 'VERIFY',
          buildId: 'step1-build-a',
        });
        expect(afterEvict.offlineReady).toBe(false);
        expect(sw.broadcasts.some((m) => m.event === 'OFFLINE_READY_WITHDRAWN')).toBe(true);

        // 2) Transport 2: Compiled Swift LoopbackServer.swift + AssetCatalog over 127.0.0.1
        const probePath = ensureSwiftHostProbe('Step 1 one-chunk');
        if (probePath) {
          const siteDir = join(tmp, 'ios-site');
          cpSync(fx.dir, join(siteDir, 'data/shared-study/dictionary-v2'), { recursive: true });
          const cat = makeAssetCatalogDir(siteDir, [
            'data/shared-study/dictionary-v2/manifest.json',
            'data/shared-study/dictionary-v2/core/e-00.json.gz',
            'data/shared-study/dictionary-v2/core/kanji.json.gz',
            'data/shared-study/dictionary-v2/shards/p-000.json.gz',
          ]);
          swiftServer = await startSwiftLoopback(
            probePath,
            siteDir,
            cat.artifactSha256,
            cat.manifestSha256,
            43231,
          );
          const loaded = await loadOfflineDictionary({
            build: { dictionaryManifestSha256: fx.manifestSha256 },
            base: `${swiftServer.origin}/data/shared-study/`,
            fetch,
          });
          const dict = await prepareOfflineDictionary(loaded, fx.catalog);
          expect(dict.memoryStats().shardLoads).toBe(0);
          await dict.ensureCardPassages(fx.catalog[0]);
          expect(dict.memoryStats().shardLoads).toBe(1);
          expect(dict.segments(fx.catalog[0], fx.text, 'passage')[0].surface).toBe('雨');
          swiftServer.stop();
          swiftServer = null;
        }

        // 3) Transport 3: Real headless Chromium file:// standalone HTML (ZERO fetch)
        const standalone = buildStandaloneSharedDictionaryHtml({
          shardedDir: fx.dir,
          engineDir: ENGINE_DIR,
          title: 'PR-5.5 Step 1 Standalone',
        });
        const htmlPath = join(tmp, 'step1-file.html');
        writeFileSync(htmlPath, standalone.html, 'utf8');
        browser = await chromium.launch({
          headless: true,
          executablePath: process.env.CHROMIUM_PATH || undefined,
        });
        const page = await browser.newPage();
        await page.addInitScript(() => {
          window.__FETCH_CALLS__ = 0;
          window.fetch = () => {
            window.__FETCH_CALLS__ += 1;
            throw new Error('FORBIDDEN_FETCH_IN_FILE_MODE');
          };
        });
        await page.goto(pathToFileURL(htmlPath).href);
        await page.waitForFunction(() => !!window.__NSRS_STANDALONE_DICT_V2__, null, {
          timeout: 15_000,
        });
        const fileRes = await page.evaluate(async (catalog) => {
          const dict = await window.__NSRS_STANDALONE_DICT_V2__.open(catalog);
          const bootStats = dict.memoryStats();
          await dict.ensureCardPassages(catalog[0]);
          const afterStats = dict.memoryStats();
          const segs = dict.segments(catalog[0], catalog[0].ja, 'passage');
          const resolved = dict.resolve({
            surface: '雨',
            span: { start: 0, end: 1 },
            source: { context: catalog[0].ja },
          });
          return {
            protocol: window.location.protocol,
            fetchCalls: window.__FETCH_CALLS__,
            bootLoads: bootStats.shardLoads,
            afterLoads: afterStats.shardLoads,
            reads: window.__NSRS_STANDALONE_DICT_V2__.store.stats().reads,
            surface: segs[0]?.surface,
            lemma: resolved?.lemma,
          };
        }, fx.catalog);
        expect(fileRes).toEqual({
          protocol: 'file:',
          fetchCalls: 0,
          bootLoads: 0,
          afterLoads: 1,
          reads: [
            'manifest.json',
            'core/kanji.json.gz',
            'shards/p-000.json.gz',
            'core/e-00.json.gz',
          ],
          surface: '雨',
          lemma: '雨',
        });
      } finally {
        swiftServer?.stop();
        await browser?.close();
        rmSync(tmp, { recursive: true, force: true });
      }
    },
  );
});

describe('PR-5.5 Sharded Passages: Real 31,468-Passage Corpus & True < 10 MB Memory Budget', () => {
  it('retires dictionary.json.gz, enforces <= 1.2 MB core chunks & <= 1.5 MB decimal shards, and aligns on single JMdict 3.6.2+20260803141815', async () => {
    expect(existsSync(join(SHARED_STUDY_DIR, 'dictionary.json.gz'))).toBe(false);
    expect(existsSync(join(SHARDED_DIR, 'core.json.gz'))).toBe(false);
    const manifestPath = join(SHARDED_DIR, 'manifest.json');
    expect(existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const build = JSON.parse(readFileSync(join(SHARED_STUDY_DIR, 'BUILD.json'), 'utf8'));
    const binding = JSON.parse(
      readFileSync(join(CORRIDOR, 'data/shared-study-content.json'), 'utf8'),
    );

    expect(manifest.format).toBe(V2_SHARDED_FORMAT);
    expect(manifest.version).toBe(2);
    expect(manifest.maxShardJsonBytes).toBeLessThanOrEqual(MAX_SHARD_JSON_BYTES);
    expect(manifest.core.maxChunkJsonBytes).toBeLessThanOrEqual(MAX_CORE_CHUNK_JSON_BYTES);
    expect(manifest.jmdictPin.release).toBe('3.6.2+20260803141815');
    expect(manifest.source.jmdictRelease).toBe('3.6.2+20260803141815');
    expect(manifest.totals.passages).toBe(31468);
    expect(manifest.totals.entries).toBe(23813);
    expect(manifest.totals.kanji).toBe(2400);
    expect(manifest.core.chunks.length).toBe(7);
    expect(manifest.shards.length).toBe(159);

    for (const chunk of manifest.core.chunks) {
      expect(chunk.jsonBytes).toBeLessThanOrEqual(MAX_CORE_CHUNK_JSON_BYTES);
    }

    let prevLast = null;
    for (const shard of manifest.shards) {
      expect(shard.jsonBytes).toBeLessThanOrEqual(MAX_SHARD_JSON_BYTES);
      expect(compareCodepoints(shard.firstKey, shard.lastKey)).toBeLessThanOrEqual(0);
      if (prevLast !== null) {
        expect(compareCodepoints(prevLast, shard.firstKey)).toBeLessThan(0);
      }
      prevLast = shard.lastKey;
    }

    expect(build.dictionaryCoverage.passage.resolved).toBeGreaterThanOrEqual(365833);
    expect(build.dictionaryCoverage.passage.content).toBeGreaterThanOrEqual(371792);
    expect(build.dictionaryCoverage.definition.resolved).toBeGreaterThanOrEqual(52611);
    expect(build.dictionaryCoverage.definition.content).toBe(53041);
    expect(build.dictionaryCoverage.collocation.resolved).toBeGreaterThanOrEqual(28050);
    expect(build.dictionaryCoverage.collocation.content).toBeGreaterThanOrEqual(29499);

    const verified = await verifySharedDictionaryArtifact(
      binding,
      readFileSync(join(SHARED_STUDY_DIR, 'BUILD.json')),
      SHARED_STUDY_DIR,
    );
    expect(verified.dictionaryShardCount).toBe(159);
    expect(verified.dictionaryCoreChunkCount).toBe(7);
  });

  it(
    'keeps true physical peakDecodedDictionaryBytes AND real V8 --expose-gc retained heap strictly < 10,000,000 B across boot, largest shard, and multi-shard swaps',
    { timeout: 90_000 },
    async () => {
      const { binding, build, catalog, registry, grammarMod, reviews } = loadFullBunkiCatalog();
      const preparedGrammar = await grammar.prepareGrammarModule(grammarMod, {
        identityRegistry: registry,
        reviewIndex: reviews,
        qaMode: false,
      });
      const records = new Map(preparedGrammar.records.map((r) => [r.guid, r]));
      const tasks = new Map(preparedGrammar.tasks.map((t) => [t.taskKey, t]));
      const fullCatalog = catalog.map((entry) =>
        entry.module === 'grammar'
          ? {
              ...entry,
              grammarRecord: records.get(entry.noteGuid),
              grammarTask: tasks.get(entry.taskKey),
            }
          : entry,
      );

      const fetched = [];
      const loaded = await loadOfflineDictionary({
        build: sharedDictionaryBuild(binding, build),
        base: 'https://bunki.local/data/shared-study/',
        fetch: async (url) => {
          const rel = url.slice('https://bunki.local/data/shared-study/'.length);
          fetched.push(rel);
          return new Response(readFileSync(join(SHARED_STUDY_DIR, rel)), { status: 200 });
        },
      });
      // Boot MUST load ONLY manifest.json + core/kanji.json.gz (ZERO entry chunks & ZERO passage shards at boot!).
      expect(fetched).toEqual(['dictionary-v2/manifest.json', 'dictionary-v2/core/kanji.json.gz']);

      const dict = await prepareOfflineDictionary(loaded, fullCatalog);
      expect(dict.entryCount).toBe(23813);
      expect(dict.memoryStats().shardLoads).toBe(0);
      expect(dict.memoryStats().entryChunkLoads).toBe(0);
      expect(dict.memoryStats().bootDecodePeakBytes).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);
      expect(dict.memoryStats().peakDecodedDictionaryBytes).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);

      const ippon = fullCatalog.find((e) => e.noteGuid === 'nsrs-v-ee75dc6b2412');
      const grammarCard = fullCatalog.find((e) => e.module === 'grammar');
      const sortedVocab = fullCatalog
        .filter((e) => e.contractId === 'vocabulary.read.v1')
        .slice()
        .sort((a, b) => compareCodepoints(a.taskKey, b.taskKey));
      const sample = [
        sortedVocab[0],
        sortedVocab[Math.floor(sortedVocab.length * 0.25)],
        sortedVocab[Math.floor(sortedVocab.length * 0.5)],
        sortedVocab[Math.floor(sortedVocab.length * 0.75)],
        sortedVocab[sortedVocab.length - 1],
        ippon,
        grammarCard,
      ];

      for (const entry of sample) {
        await dict.ensureCardPassages(entry);
        const segs = dict.segments(entry, entry.ja, 'passage');
        expect(Array.isArray(segs) && segs.length > 0, `segments for ${entry.taskKey}`).toBe(true);
        const stats = dict.memoryStats();
        expect(stats.peakDecodedDictionaryBytes).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);
      }

      const finalStats = dict.memoryStats();
      expect(finalStats.shardLoads).toBeGreaterThanOrEqual(5);
      expect(finalStats.entryChunkLoads).toBeGreaterThanOrEqual(1);
      expect(finalStats.shardEvictions).toBeGreaterThanOrEqual(finalStats.shardLoads - 1);
      expect(finalStats.evictedBeforeLoadCount).toBe(finalStats.shardEvictions);
      expect(finalStats.peakDecodedDictionaryBytes).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);

      await dict.ensureCardPassages(ippon);
      const exact = dict.resolveExact('一本', 'いっぽん');
      expect(exact).toMatchObject({
        kind: 'dictionary',
        lemma: '一本',
        reading: 'いっぽん',
        source: 'JMdict',
      });

      // Item 2 (R4) + Item 8 (R5) + Item 4 (R6) regression (exact shipped corpus reproduction):
      // First pin a compact 時間 passage from a DIFFERENT shard that genuinely fits into passageCache
      // (proving passageCacheCount === 1 BEFORE p-003 loads!), then load p-003, then evict the earlier
      // cross-shard passage from passageCache (proving it was genuinely evicted!) while p-003 stays active,
      // confirming activeShard p-003 NEVER loses a shared entryKey (時間 stays kind: 'dictionary', never 'pending')!
      const p003Dict = await prepareOfflineDictionary(loaded, fullCatalog, {
        maxPassageCacheBytes: 8000,
      });
      const otherShardJikanCard = fullCatalog
        .filter(
          (c) =>
            typeof c.ja === 'string' &&
            c.ja.includes('時間') &&
            c.ja.length <= 28 &&
            p003Dict.findShardForKey(`${c.taskKey}|passage`) &&
            p003Dict.findShardForKey(`${c.taskKey}|passage`) !== 'p-003',
        )
        .sort((a, b) => a.ja.length - b.ja.length)[0];
      expect(otherShardJikanCard).toBeTruthy();
      const prePinShardId = p003Dict.findShardForKey(`${otherShardJikanCard.taskKey}|passage`);
      expect(prePinShardId).not.toBe('p-003');
      // Pin 時間 from another shard into passageCache/pinnedEntries BEFORE loading p-003
      const prePinRec = await p003Dict.ensurePassage(`${otherShardJikanCard.taskKey}|passage`);
      expect(prePinRec?.tokens?.some((t) => t.surface === '時間' && t.entryKey)).toBe(true);
      expect(p003Dict.memoryStats().passageCacheCount).toBe(1);

      // Now load shipped shard p-003 (reproducing the R3 bug where ensureShard saw 時間 already in pinnedEntries)
      const p003Shard = await p003Dict.ensureShard('p-003');
      expect(p003Shard.id).toBe('p-003');
      const jikanKeys = [];
      const otherP003Keys = [];
      for (const [k, rec] of p003Shard.passages) {
        if (rec.tokens.some((t) => t.surface === '時間' && t.entryKey)) jikanKeys.push(k);
        else otherP003Keys.push(k);
      }
      expect(jikanKeys.length).toBeGreaterThanOrEqual(2);
      expect(otherP003Keys.length).toBeGreaterThanOrEqual(12);
      // Load enough non-時間 p-003 passages to genuinely evict the pre-pinned cross-shard passage from passageCache
      for (const k of otherP003Keys.slice(0, 12)) await p003Dict.ensurePassage(k);
      expect(p003Dict.segments(otherShardJikanCard, otherShardJikanCard.ja, 'passage')).toBeNull();
      const jikanRec = p003Shard.passages.get(jikanKeys[0]);
      const jikanTok = jikanRec.tokens.find((t) => t.surface === '時間' && t.entryKey);
      const jikanResolved = p003Dict.resolve({
        surface: jikanTok.surface,
        span: { start: jikanTok.start, end: jikanTok.end },
        source: { context: jikanRec.text },
      });
      expect(jikanResolved.kind).toBe('dictionary');
      expect(jikanResolved.lemma).toBe('時間');

      // Hard empirical gate (Item 1): real V8 retained heap delta (node --expose-gc process.memoryUsage().heapUsed after GC)
      // across boot, largest shard, 25 ordinary card swaps filling/rotating passage cache, explicit p-023 post-swap,
      // post-swap largest shard, ippon swap, and last-card swap MUST stay strictly < 10,000,000 B at EVERY checkpoint!
      const heapProbe = `
      import { readFileSync } from 'node:fs';
      import { join } from 'node:path';
      const corridor = ${JSON.stringify(CORRIDOR)};
      const sharedDir = ${JSON.stringify(SHARED_STUDY_DIR)};
      const engineDir = ${JSON.stringify(ENGINE_DIR)};
      const { SHARED_DECKS, decodeSharedContent, sharedDictionaryBuild } = await import(join(corridor, 'shared-study-content.mjs'));
      const { loadOfflineDictionary, compareCodepoints } = await import(join(engineDir, 'client/app/dictionary-loader.mjs'));
      const { prepareOfflineDictionary } = await import(join(engineDir, 'client/player/dictionary.mjs'));
      const binding = JSON.parse(readFileSync(join(corridor, 'data/shared-study-content.json'), 'utf8'));
      const pin = JSON.parse(readFileSync(join(engineDir, 'client/vendor/fsrs-pin.json'), 'utf8'));
      const decks = Object.fromEntries(SHARED_DECKS.map(id => [id, JSON.parse(readFileSync(join(corridor, 'decks/' + id + '/deck.json'), 'utf8'))]));
      const { catalog } = decodeSharedContent(binding, decks, pin);
      const build = JSON.parse(readFileSync(join(sharedDir, 'BUILD.json'), 'utf8'));
      const manifest = JSON.parse(readFileSync(join(sharedDir, 'dictionary-v2/manifest.json'), 'utf8'));
      const largestShard = manifest.shards.reduce((a, b) => (b.jsonBytes > a.jsonBytes ? b : a));
      const ippon = catalog.find(e => e.noteGuid === 'nsrs-v-ee75dc6b2412');
      const sortedVocab = catalog.filter(e => e.contractId === 'vocabulary.read.v1').sort((a, b) => compareCodepoints(a.taskKey, b.taskKey));
      const lastCard = sortedVocab[sortedVocab.length - 1];
      const gcHeap = () => { global.gc(); global.gc(); global.gc(); return process.memoryUsage().heapUsed; };
      for (let i = 0; i < 5; i++) JSON.parse('{"warm":1}');
      const baseHeap = gcHeap();
      const loaded = await loadOfflineDictionary({
        build: sharedDictionaryBuild(binding, build),
        base: 'https://heap.local/data/shared-study/',
        fetch: async (url) => new Response(readFileSync(join(sharedDir, url.slice('https://heap.local/data/shared-study/'.length))), { status: 200 }),
      });
      const dict = await prepareOfflineDictionary(loaded, catalog);
      const bootHeapDelta = gcHeap() - baseHeap;
      await dict.ensureShard(largestShard.id);
      const largestShardHeapDelta = gcHeap() - baseHeap;
      let maxSwapHeapDelta = 0;
      const swapCount = 25;
      for (let i = 0; i < swapCount; i++) {
        const card = sortedVocab[Math.floor((i * (sortedVocab.length - 1)) / (swapCount - 1))];
        await dict.ensureCardPassages(card);
        const delta = gcHeap() - baseHeap;
        if (delta > maxSwapHeapDelta) maxSwapHeapDelta = delta;
      }
      // Explicitly measure shipped shard p-023, a real card on p-023, and p-004 (heaviest active-entry shard) AFTER 25 ordinary card swaps
      await dict.ensureShard('p-023');
      const p023ShardHeapDelta = gcHeap() - baseHeap;
      const p023Card = sortedVocab.find(c => dict.findShardForKey(c.taskKey + '|passage') === 'p-023');
      if (p023Card) await dict.ensureCardPassages(p023Card);
      const p023CardHeapDelta = gcHeap() - baseHeap;
      await dict.ensureShard('p-004');
      const p004ShardHeapDelta = gcHeap() - baseHeap;
      await dict.ensureShard(largestShard.id);
      const postSwapLargestShardHeapDelta = gcHeap() - baseHeap;
      await dict.ensureCardPassages(ippon);
      const ipponSwapHeapDelta = gcHeap() - baseHeap;
      await dict.ensureCardPassages(lastCard);
      const lastCardSwapHeapDelta = gcHeap() - baseHeap;
      const stats = dict.memoryStats();
      console.log(JSON.stringify({
        entryCount: dict.entryCount,
        largestShardId: largestShard.id,
        largestShardJsonBytes: largestShard.jsonBytes,
        bootHeapDelta,
        largestShardHeapDelta,
        swapCount,
        maxSwapHeapDelta,
        p023ShardHeapDelta,
        p023CardHeapDelta,
        p004ShardHeapDelta,
        postSwapLargestShardHeapDelta,
        ipponSwapHeapDelta,
        lastCardSwapHeapDelta,
        peakDecodedDictionaryBytes: stats.peakDecodedDictionaryBytes,
        shardLoads: stats.shardLoads,
        shardEvictions: stats.shardEvictions,
        exactLemma: dict.resolveExact('一本', 'いっぽん')?.lemma ?? null,
      }));
    `;
      const heapOut = execFileSync(
        process.execPath,
        ['--expose-gc', '--input-type=module', '-e', heapProbe],
        { cwd: REPO, encoding: 'utf8', timeout: 60_000 },
      );
      const measured = JSON.parse(heapOut.trim().split('\n').pop());
      expect(measured.entryCount).toBe(23813);
      expect(measured.exactLemma).toBe('一本');
      expect(measured.bootHeapDelta).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);
      expect(measured.largestShardHeapDelta).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);
      expect(measured.maxSwapHeapDelta).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);
      expect(measured.p023ShardHeapDelta).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);
      expect(measured.p023CardHeapDelta).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);
      expect(measured.p004ShardHeapDelta).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);
      expect(measured.postSwapLargestShardHeapDelta).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);
      expect(measured.ipponSwapHeapDelta).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);
      expect(measured.lastCardSwapHeapDelta).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);
      expect(measured.peakDecodedDictionaryBytes).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);
    },
  );
});

describe('PR-5.5 Sharded Passages: Full Real Corpus Cold Offline Read Across All 3 Transports', () => {
  it(
    'Transport 1 (PWA SW): stages all 159 shards + 7 core chunks without caller inventory, goes offline, and reads a never-opened passage',
    { timeout: 120_000 },
    async () => {
      const server = await startCorridorHttpServer();
      let browser = null;
      try {
        const { catalog } = loadFullBunkiCatalog();
        const ippon = catalog.find((e) => e.noteGuid === 'nsrs-v-ee75dc6b2412');
        const binding = JSON.parse(
          readFileSync(join(CORRIDOR, 'data/shared-study-content.json'), 'utf8'),
        );

        browser = await chromium.launch({
          headless: true,
          executablePath: process.env.CHROMIUM_PATH || undefined,
        });
        const context = await browser.newContext();
        const page = await context.newPage();
        await page.goto(`${server.origin}/__sw_blank.html`, { waitUntil: 'domcontentloaded' });
        await page.evaluate(async () => {
          await navigator.serviceWorker.register('/sw.js');
          await navigator.serviceWorker.ready;
        });
        await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, {
          timeout: 30_000,
        });

        const stageResult = await page.evaluate(
          async ({ buildId, manifestSha, manifestBytes }) => {
            const rpc = (payload) =>
              new Promise((resolveRpc, rejectRpc) => {
                const channel = new MessageChannel();
                channel.port1.onmessage = (e) => resolveRpc(e.data);
                channel.port1.onmessageerror = () => rejectRpc(new Error('sw-rpc-error'));
                navigator.serviceWorker.controller.postMessage(payload, [channel.port2]);
              });
            return rpc({
              type: 'nsrs-offline-dict/v2',
              action: 'STAGE',
              buildId,
              base: '/data/shared-study/dictionary-v2/',
              manifestPath: 'manifest.json',
              manifestSha256: manifestSha,
              manifestBytes,
            });
          },
          {
            buildId: binding.dictionary.contentHash,
            manifestSha: binding.dictionary.manifestSha256,
            manifestBytes: binding.dictionary.manifestBytes,
          },
        );
        expect(stageResult.offlineReady).toBe(true);
        expect(stageResult.verifiedCount).toBe(167); // manifest + 7 core chunks + 159 shards

        await page.waitForFunction(() => !!window.__LOADER__ && !!window.__DICT_MOD__, null, {
          timeout: 15_000,
        });

        await context.setOffline(true);
        const grammarTaskList = catalog
          .filter((e) => e.module === 'grammar')
          .map(({ taskKey, noteGuid, contractId, module, ja, en, form, term, reading }) => ({
            taskKey,
            noteGuid,
            contractId,
            module,
            ja,
            en,
            form,
            term,
            reading,
          }));
        const offlineRead = await page.evaluate(
          async ({ entry, grammarTasks, buildJson }) => {
            const loader = window.__LOADER__;
            const dictMod = window.__DICT_MOD__;
            const loaded = await loader.loadOfflineDictionary({
              build: buildJson,
              base: '/data/shared-study/',
            });
            const dict = await dictMod.prepareOfflineDictionary(loaded, [entry, ...grammarTasks]);
            const bootLoads = dict.memoryStats().shardLoads;
            await dict.ensureCardPassages(entry);
            const segs = dict.segments(entry, entry.ja, 'passage');
            const exact = dict.resolveExact('一本', 'いっぽん');
            return {
              bootLoads,
              stats: dict.memoryStats(),
              segCount: segs?.length ?? 0,
              exactLemma: exact?.lemma,
              exactReading: exact?.reading,
            };
          },
          {
            entry: ippon,
            grammarTasks: grammarTaskList,
            buildJson: JSON.parse(readFileSync(join(SHARED_STUDY_DIR, 'BUILD.json'), 'utf8')),
          },
        );
        expect(offlineRead.bootLoads).toBe(0);
        expect(offlineRead.stats.shardLoads).toBe(1);
        expect(offlineRead.stats.peakDecodedDictionaryBytes).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);
        expect(offlineRead.segCount).toBeGreaterThan(0);
        expect(offlineRead.exactLemma).toBe('一本');
        expect(offlineRead.exactReading).toBe('いっぽん');
      } finally {
        await browser?.close();
        await server.close();
      }
    },
  );

  it(
    'Transport 2 (iOS Swift LoopbackServer) + Transport 3 (REAL build-standalone.mjs --embed-shared-dictionary-v2 HTML): full built site & production file:// proof < 10 MB',
    { timeout: 180_000 },
    async () => {
      const tmp = mkdtempSync(join(TEMP_ROOT, 'pr55-real-transports-'));
      let swiftServer = null;
      let browser = null;
      try {
        const { catalog } = loadFullBunkiCatalog();
        const ippon = catalog.find((e) => e.noteGuid === 'nsrs-v-ee75dc6b2412');
        const sortedVocab = catalog
          .filter((e) => e.contractId === 'vocabulary.read.v1')
          .slice()
          .sort((a, b) => compareCodepoints(a.taskKey, b.taskKey));
        const lastCard = sortedVocab[sortedVocab.length - 1];

        // Build the REAL canonical corridor site (build-corridor-site.mjs)
        const realSiteDir = join(tmp, 'site');
        const ciEnv = {
          ...process.env,
          CI: '1',
          RUNNER_TEMP: tmp,
          KAIRO_EVIDENCE_DIR: join(tmp, 'evidence'),
        };
        execFileSync(
          process.execPath,
          [join(REPO, 'scripts/build-corridor-site.mjs'), '--out', realSiteDir],
          { cwd: REPO, env: ciEnv, stdio: 'pipe', timeout: 120_000 },
        );
        const identityBytes = readFileSync(join(realSiteDir, 'build-identity.json'));
        const identity = JSON.parse(identityBytes.toString('utf8'));
        expect(existsSync(join(realSiteDir, 'data/shared-study/dictionary.json.gz'))).toBe(false);
        expect(existsSync(join(realSiteDir, 'data/shared-study/dictionary-v2/manifest.json'))).toBe(
          true,
        );

        // Transport 2 (Item 7): serve the REAL built site through compiled Swift LoopbackServer.swift + AssetCatalog
        // AND mount /decks/player/shared-frame.html inside a real browser <iframe> with a genuine bunkiStudyPort
        // attached BEFORE setting iframe.src; verify zero errors, mounted #app, and unopened shard lookup
        // directly through iframe.contentWindow.bunkiSharedStudy.dictionary!
        browser = await chromium.launch({
          headless: true,
          executablePath: process.env.CHROMIUM_PATH || undefined,
        });
        const probePath = ensureSwiftHostProbe('Full corpus');
        if (probePath) {
          swiftServer = await startSwiftLoopback(
            probePath,
            realSiteDir,
            identity.artifactSha256,
            sha256(identityBytes),
            43233,
          );
          const indexResp = await fetch(`${swiftServer.origin}/`);
          expect(indexResp.status).toBe(200);
          expect(indexResp.headers.get('content-security-policy')).toBe("frame-ancestors 'none'");
          const sharedFrameResp = await fetch(
            `${swiftServer.origin}/decks/player/shared-frame.html`,
          );
          expect(sharedFrameResp.status).toBe(200);
          expect(sharedFrameResp.headers.get('content-security-policy')).toBe(
            "frame-ancestors 'self'",
          );

          const loopbackCtx = await browser.newContext({ serviceWorkers: 'block' });
          const loopbackPage = await loopbackCtx.newPage();
          const frameErrors = [];
          loopbackPage.on('console', (msg) => {
            if (
              msg.type() === 'error' ||
              /frame-ancestors|Content Security Policy/i.test(msg.text())
            ) {
              frameErrors.push(msg.text());
            }
          });
          loopbackPage.on('pageerror', (err) => frameErrors.push(String(err?.message || err)));
          await loopbackPage.goto(`${swiftServer.origin}/?sharedStudy=preview`, {
            waitUntil: 'domcontentloaded',
          });
          const iframeProof = await loopbackPage.evaluate(
            async ({ origin, ipponGuid }) => {
              const nativeImport = new Function('u', 'return import(u)');
              const { sharedStudyRuntime, sharedPresentationBinding } = await nativeImport(
                `${origin}/shared-study-runtime.mjs`,
              );
              const adapter = await sharedStudyRuntime();
              const iframe = document.createElement('iframe');
              iframe.bunkiStudyPort = Object.freeze({
                adapter,
                binding: sharedPresentationBinding(adapter),
                onCardStart: () => {},
              });
              const loadedFrame = new Promise((resolveFrame, rejectFrame) => {
                iframe.onload = () => resolveFrame(true);
                iframe.onerror = () => rejectFrame(new Error('iframe-load-failed'));
              });
              iframe.src = `${origin}/decks/player/shared-frame.html?deck=n2&ui=en`;
              document.body.appendChild(iframe);
              await loadedFrame;
              // Wait for shared-frame.mjs async boot to mount #app and publish bunkiSharedStudy
              const deadline = Date.now() + 25_000;
              while (!iframe.contentWindow?.bunkiSharedStudy && Date.now() < deadline) {
                if (iframe.contentDocument?.querySelector('[role="alert"]')) {
                  throw new Error(
                    `shared-frame-alert:${iframe.contentDocument.querySelector('[role="alert"]').textContent}`,
                  );
                }
                await new Promise((r) => setTimeout(r, 50));
              }
              const booted = iframe.contentWindow?.bunkiSharedStudy;
              if (!booted) throw new Error('shared-frame-boot-timeout');
              const frameDoc = iframe.contentDocument;
              const appEl = frameDoc?.getElementById('app');
              const hasAlert = !!frameDoc?.querySelector('[role="alert"]');
              const hasMountedUi = Boolean(appEl && appEl.children.length > 0 && !hasAlert);
              const dict = booted.dictionary;
              const bootLoads = dict.memoryStats().shardLoads;
              const ipponEntry = booted.catalog.find((e) => e.noteGuid === ipponGuid);
              await dict.ensureCardPassages(ipponEntry);
              const segs = dict.segments(ipponEntry, ipponEntry.ja, 'passage');
              return {
                hasMountedUi,
                hasAlert,
                entryCount: dict.entryCount,
                bootLoads,
                shardLoads: dict.memoryStats().shardLoads,
                peakBytes: dict.memoryStats().peakDecodedDictionaryBytes,
                segCount: segs?.length ?? 0,
                exactLemma: dict.resolveExact('一本', 'いっぽん')?.lemma ?? null,
              };
            },
            { origin: swiftServer.origin, ipponGuid: ippon.noteGuid },
          );
          await loopbackCtx.close();
          expect(frameErrors).toEqual([]);
          expect(iframeProof.hasMountedUi).toBe(true);
          expect(iframeProof.hasAlert).toBe(false);
          expect(iframeProof.entryCount).toBe(23813);
          expect(iframeProof.bootLoads).toBe(0);
          expect(iframeProof.shardLoads).toBe(1);
          expect(iframeProof.peakBytes).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);
          expect(iframeProof.segCount).toBeGreaterThan(0);
          expect(iframeProof.exactLemma).toBe('一本');
          swiftServer.stop();
          swiftServer = null;
        }

        // Transport 3: produce the REAL production corridor-standalone.html via build-standalone.mjs --embed-shared-dictionary-v2
        const standalonePath = join(tmp, 'corridor-standalone.html');
        execFileSync(
          process.execPath,
          [
            join(CORRIDOR, 'tools/build-standalone.mjs'),
            standalonePath,
            '--embed-shared-dictionary-v2',
          ],
          {
            cwd: REPO,
            env: { ...ciEnv, KAIRO_SITE_DIR: realSiteDir },
            stdio: 'pipe',
            timeout: 120_000,
          },
        );
        const buildReceipt = JSON.parse(readFileSync(`${standalonePath}.build.json`, 'utf8'));
        expect(buildReceipt.embeddedSharedDictionaryV2).toMatchObject({
          coreChunkCount: 7,
          shardCount: 159,
          blockCount: 167,
          wiredRuntime: true,
        });

        const page = await browser.newPage();
        await page.addInitScript(() => {
          window.__FETCH_CALLS__ = 0;
          window.fetch = () => {
            window.__FETCH_CALLS__ += 1;
            throw new Error('FORBIDDEN_FETCH_IN_FILE_MODE');
          };
        });
        await page.goto(pathToFileURL(standalonePath).href, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => !!window.__KAIRO_SHARED_DICTIONARY_V2__, null, {
          timeout: 30_000,
        });

        // Call window.__KAIRO_SHARED_DICTIONARY_V2__.open() with ZERO checkout-supplied catalog!
        // Proves both a grammar-chunk shard (p-001, containing grammarTaskKey) AND ippon's vocab shard work self-contained!
        const grammarChunkKey =
          '["nsrs-g-afdc3ceac80a","grammar.cloze.v1","nsrs-g-afdc3ceac80a:example:2"]|passage';
        const ipponKey = `${ippon.taskKey}|passage`;
        const lastKey = `${lastCard.taskKey}|passage`;
        const result = await page.evaluate(
          async ({ grammarChunkKey: gKey, ipponKey: iKey, lastKey: lKey }) => {
            const { dictionary: dict, store } = await window.__KAIRO_SHARED_DICTIONARY_V2__.open();
            const bootStats = dict.memoryStats();
            const bootReads = [...store.stats().reads];
            const grammarRec = await dict.ensurePassage(gKey);
            const hasResolvedGrammarChunk = Boolean(
              grammarRec?.chunks?.some((c) => c.grammarTaskKey && c.grammar),
            );
            const ipponRec = await dict.ensurePassage(iKey);
            const statsAfterIppon = dict.memoryStats();
            const lastRec = await dict.ensurePassage(lKey);
            const statsAfterLast = dict.memoryStats();
            return {
              protocol: window.location.protocol,
              standaloneFlag: window.__CORRIDOR_STANDALONE__,
              fetchCalls: window.__FETCH_CALLS__,
              entryCount: dict.entryCount,
              bootLoads: bootStats.shardLoads,
              bootReads,
              hasResolvedGrammarChunk,
              ipponTokens: ipponRec?.tokens?.length ?? 0,
              lastTokens: lastRec?.tokens?.length ?? 0,
              statsAfterIppon,
              statsAfterLast,
              exactLemma: dict.resolveExact('一本', 'いっぽん')?.lemma,
            };
          },
          { grammarChunkKey, ipponKey, lastKey },
        );

        expect(result.protocol).toBe('file:');
        expect(result.standaloneFlag).toBe(true);
        expect(result.fetchCalls).toBe(0);
        expect(result.entryCount).toBe(23813);
        expect(result.bootLoads).toBe(0);
        expect(result.bootReads).toEqual(['manifest.json', 'core/kanji.json.gz']);
        expect(result.hasResolvedGrammarChunk).toBe(true);
        expect(result.ipponTokens).toBeGreaterThan(0);
        expect(result.lastTokens).toBeGreaterThan(0);
        expect(result.statsAfterLast.shardLoads).toBe(3);
        expect(result.statsAfterLast.shardEvictions).toBe(2);
        expect(result.statsAfterLast.peakDecodedDictionaryBytes).toBeLessThan(
          PEAK_MEMORY_BUDGET_BYTES,
        );
        expect(result.exactLemma).toBe('一本');
      } finally {
        swiftServer?.stop();
        await browser?.close();
        rmSync(tmp, { recursive: true, force: true });
      }
    },
  );

  it(
    'shared-frame.mjs SW lifecycle (Items 3 & 6): fails closed without fetching manifest on rejected PIN_TAB, and accepts slow >5s STAGE reply',
    { timeout: 60_000 },
    async () => {
      const server = await startCorridorHttpServer();
      let browser = null;
      try {
        browser = await chromium.launch({
          headless: true,
          executablePath: process.env.CHROMIUM_PATH || undefined,
        });

        // Case A (Item 3): Active SW controller rejects PIN_TAB -> shared-frame MUST NOT fetch manifest.json,
        // sets data-dictionary-offline-ready="false", and renders fail-closed alert UI.
        const ctxReject = await browser.newContext();
        const manifestRequestsReject = [];
        await ctxReject.route('**/dictionary-v2/manifest.json*', (route) => {
          manifestRequestsReject.push(route.request().url());
          return route.continue();
        });
        await ctxReject.addInitScript(() => {
          if (window === window.top) return;
          const listeners = new Map();
          const fakeSw = {
            controller: {
              postMessage: (payload, ports) => {
                const port = ports?.[0];
                if (!port) return;
                if (payload?.action === 'PIN_TAB') {
                  setTimeout(
                    () =>
                      port.postMessage({
                        ok: false,
                        pinned: false,
                        buildId: payload.buildId,
                        error: 'control-cache-write-failed',
                      }),
                    5,
                  );
                }
              },
            },
            addEventListener: (name, fn) => {
              if (!listeners.has(name)) listeners.set(name, new Set());
              listeners.get(name).add(fn);
            },
            removeEventListener: (name, fn) => listeners.get(name)?.delete(fn),
            getRegistration: async () => null,
          };
          Object.defineProperty(window.Navigator.prototype, 'serviceWorker', {
            get: () => fakeSw,
            configurable: true,
          });
        });
        const pageReject = await ctxReject.newPage();
        await pageReject.goto(`${server.origin}/__sw_blank.html?sharedStudy=preview`, {
          waitUntil: 'domcontentloaded',
        });
        const rejectProof = await pageReject.evaluate(async (origin) => {
          const nativeImport = new Function('u', 'return import(u)');
          const { sharedStudyRuntime, sharedPresentationBinding } = await nativeImport(
            `${origin}/shared-study-runtime.mjs`,
          );
          const adapter = await sharedStudyRuntime();
          const iframe = document.createElement('iframe');
          iframe.bunkiStudyPort = Object.freeze({
            adapter,
            binding: sharedPresentationBinding(adapter),
            onCardStart: () => {},
          });
          iframe.src = `${origin}/decks/player/shared-frame.html?deck=n2&ui=en`;
          document.body.appendChild(iframe);
          const deadline = Date.now() + 15_000;
          while (Date.now() < deadline) {
            const alertEl = iframe.contentDocument?.querySelector('[role="alert"]');
            if (alertEl) {
              return {
                alertText: alertEl.textContent,
                detailsText: iframe.contentDocument?.querySelector('details p')?.textContent || '',
                offlineReadyAttr:
                  iframe.contentDocument?.documentElement?.dataset?.dictionaryOfflineReady,
                hasSharedStudy: Boolean(iframe.contentWindow?.bunkiSharedStudy),
              };
            }
            await new Promise((r) => setTimeout(r, 50));
          }
          throw new Error(
            `expected-pin-failed-alert-timeout:${JSON.stringify({
              href: iframe.contentWindow?.location?.href,
              body: iframe.contentDocument?.body?.innerHTML?.slice(0, 300),
              hasSharedStudy: Boolean(iframe.contentWindow?.bunkiSharedStudy),
              hasFakeSw: Boolean(iframe.contentWindow?.navigator?.serviceWorker?.controller),
            })}`,
          );
        }, server.origin);
        await ctxReject.close();
        expect(manifestRequestsReject).toEqual([]);
        expect(rejectProof.hasSharedStudy).toBe(false);
        expect(rejectProof.offlineReadyAttr).toBe('false');
        expect(rejectProof.detailsText).toContain('shared-dictionary-pin-failed');

        // Case B (Item 6 R4) + Case C (Item 4 R5 + Item 2 R6):
        // - Slow STAGE reply (> 5,000 ms, simulating 167-file staging) MUST NOT be discarded!
        // - Controller swap (controller1 -> controller2): delayed STAGE reply AND late OFFLINE_READY
        //   broadcast from previous controller1 MUST be ignored (epoch + event.source guard), while
        //   controller2's STAGE timeout clears stale offlineReady=true and honors STATUS { offlineReady: false, missing: ['manifest.json'] }!
        // - Controller swap (controller2 -> controller3): STAGE timeout recovers cleanly to offlineReady: true
        //   when current controller3's STATUS replies { ok: true, offlineReady: true }!
        const ctxSlow = await browser.newContext();
        await ctxSlow.addInitScript(() => {
          if (window === window.top) return;
          const origSetTimeout = window.setTimeout.bind(window);
          let accelerateNextStageTimeout = false;
          window.setTimeout = (fn, delay, ...args) => {
            if (accelerateNextStageTimeout && Number(delay) >= 100_000) {
              return origSetTimeout(fn, 80, ...args);
            }
            return origSetTimeout(fn, delay, ...args);
          };
          const listeners = new Map();
          let lastBuildId = null;
          let staleStagePort = null;
          const makeController = (mode) => ({
            mode,
            postMessage: (payload, ports) => {
              const port = ports?.[0];
              if (!port) return;
              if (payload?.buildId) lastBuildId = payload.buildId;
              if (payload?.action === 'PIN_TAB') {
                origSetTimeout(
                  () =>
                    port.postMessage({
                      ok: true,
                      pinned: true,
                      buildId: payload.buildId,
                      tabId: payload.tabId,
                    }),
                  5,
                );
              } else if (payload?.action === 'STAGE') {
                if (mode === 'c1-slow') {
                  origSetTimeout(
                    () =>
                      port.postMessage({
                        ok: true,
                        buildId: payload.buildId,
                        offlineReady: true,
                        verifiedCount: 167,
                        expectedCount: 167,
                        missing: [],
                      }),
                    5600,
                  );
                } else if (mode === 'c1-held') {
                  // Hold this STAGE reply so it fires AFTER controllerchange to c2!
                  staleStagePort = port;
                }
                // c2-timeout-missing and c3-timeout-ready intentionally hang STAGE to exercise STATUS reconciliation
              } else if (payload?.action === 'STATUS') {
                if (mode === 'c2-timeout-missing') {
                  origSetTimeout(
                    () =>
                      port.postMessage({
                        ok: true,
                        buildId: payload.buildId,
                        offlineReady: false,
                        verifiedCount: 166,
                        expectedCount: 167,
                        missing: ['manifest.json'],
                      }),
                    5,
                  );
                } else if (mode === 'c3-timeout-ready') {
                  origSetTimeout(
                    () =>
                      port.postMessage({
                        ok: true,
                        buildId: payload.buildId,
                        offlineReady: true,
                        verifiedCount: 167,
                        expectedCount: 167,
                        missing: [],
                      }),
                    5,
                  );
                }
              }
            },
          });
          const controller1 = makeController('c1-slow');
          const controller1Held = makeController('c1-held');
          const controller2 = makeController('c2-timeout-missing');
          const controller3 = makeController('c3-timeout-ready');
          const fakeSw = {
            controller: controller1,
            addEventListener: (name, fn) => {
              if (!listeners.has(name)) listeners.set(name, new Set());
              listeners.get(name).add(fn);
            },
            removeEventListener: (name, fn) => listeners.get(name)?.delete(fn),
            getRegistration: async () => null,
          };
          window.__SW_TEST_CONTROLS__ = {
            swapToHeldOldController: () => {
              fakeSw.controller = controller1Held;
              for (const fn of listeners.get('controllerchange') || []) fn();
            },
            swapToController2AndFireStaleFromOld: () => {
              accelerateNextStageTimeout = true;
              fakeSw.controller = controller2;
              for (const fn of listeners.get('controllerchange') || []) fn();
              // Fire BOTH a late STAGE reply AND a late OFFLINE_READY broadcast from previous controller1Held!
              origSetTimeout(() => {
                if (staleStagePort) {
                  staleStagePort.postMessage({
                    ok: true,
                    buildId: lastBuildId,
                    offlineReady: true,
                    verifiedCount: 167,
                    expectedCount: 167,
                    missing: [],
                  });
                }
                for (const fn of listeners.get('message') || []) {
                  fn({
                    source: controller1Held,
                    data: {
                      type: 'nsrs-offline-dict/v2',
                      event: 'OFFLINE_READY',
                      buildId: lastBuildId,
                      offlineReady: true,
                    },
                  });
                  // Polish 4: null-source broadcast while controller2 is active MUST also be dropped!
                  fn({
                    source: null,
                    data: {
                      type: 'nsrs-offline-dict/v2',
                      event: 'OFFLINE_READY',
                      buildId: lastBuildId,
                      offlineReady: true,
                    },
                  });
                }
              }, 120);
            },
            swapToController3TimeoutRecoverReady: () => {
              accelerateNextStageTimeout = true;
              fakeSw.controller = controller3;
              for (const fn of listeners.get('controllerchange') || []) fn();
            },
            dropControllerCompletely: () => {
              fakeSw.controller = null;
              for (const fn of listeners.get('controllerchange') || []) fn();
            },
          };
          Object.defineProperty(window.Navigator.prototype, 'serviceWorker', {
            get: () => fakeSw,
            configurable: true,
          });
        });
        const pageSlow = await ctxSlow.newPage();
        await pageSlow.goto(`${server.origin}/__sw_blank.html?sharedStudy=preview`, {
          waitUntil: 'domcontentloaded',
        });
        const slowProof = await pageSlow.evaluate(async (origin) => {
          const nativeImport = new Function('u', 'return import(u)');
          const { sharedStudyRuntime, sharedPresentationBinding } = await nativeImport(
            `${origin}/shared-study-runtime.mjs`,
          );
          const adapter = await sharedStudyRuntime();
          const iframe = document.createElement('iframe');
          iframe.bunkiStudyPort = Object.freeze({
            adapter,
            binding: sharedPresentationBinding(adapter),
            onCardStart: () => {},
          });
          iframe.src = `${origin}/decks/player/shared-frame.html?deck=n2&ui=en`;
          document.body.appendChild(iframe);
          const deadline = Date.now() + 25_000;
          let firstStage = null;
          while (Date.now() < deadline) {
            const state = iframe.contentWindow?.bunkiSharedStudy?.dictionaryOfflineState;
            const attr = iframe.contentDocument?.documentElement?.dataset?.dictionaryOfflineReady;
            if (state?.offlineReady === true && attr === 'true') {
              firstStage = { status: state.status, offlineReady: state.offlineReady, attr };
              break;
            }
            if (state && (state.status === 'failed' || state.status === 'timeout')) {
              throw new Error(`slow-stage-discarded:${state.status}`);
            }
            await new Promise((r) => setTimeout(r, 100));
          }
          if (!firstStage) throw new Error('slow-stage-never-became-ready');

          // Case C-1 (Item 4 R5 + Item 2a R6 + Polish 4 R7): Start a STAGE on old controller1Held, swap to controller2
          // whose STAGE times out and STATUS returns offlineReady=false + missing=['manifest.json'], then
          // deliver a delayed STAGE reply, an old-controller OFFLINE_READY broadcast, AND a null-source broadcast ->
          // ALL stale/unverified signals MUST be ignored!
          iframe.contentWindow.__SW_TEST_CONTROLS__.swapToHeldOldController();
          await new Promise((r) => setTimeout(r, 30));
          iframe.contentWindow.__SW_TEST_CONTROLS__.swapToController2AndFireStaleFromOld();
          const cDeadline = Date.now() + 10_000;
          let afterController2 = null;
          while (Date.now() < cDeadline) {
            const state = iframe.contentWindow?.bunkiSharedStudy?.dictionaryOfflineState;
            const attr = iframe.contentDocument?.documentElement?.dataset?.dictionaryOfflineReady;
            if (state?.status === 'failed' && attr === 'false') {
              // Wait past the 120ms delayed stale reply + stale broadcasts to prove none overrides controller2!
              await new Promise((r) => setTimeout(r, 180));
              const finalState = iframe.contentWindow?.bunkiSharedStudy?.dictionaryOfflineState;
              const finalAttr =
                iframe.contentDocument?.documentElement?.dataset?.dictionaryOfflineReady;
              afterController2 = {
                status: finalState.status,
                offlineReady: finalState.offlineReady,
                missing: [...finalState.missing],
                attr: finalAttr,
              };
              break;
            }
            await new Promise((r) => setTimeout(r, 25));
          }
          if (!afterController2) {
            const state = iframe.contentWindow?.bunkiSharedStudy?.dictionaryOfflineState;
            throw new Error(`timeout-status-reconcile-failed:${JSON.stringify(state)}`);
          }

          // Case C-2 (Item 2b R6): Controller3 STAGE times out, STATUS replies { ok: true, offlineReady: true } ->
          // frame MUST cleanly recover to offlineReady: true, status: 'ready'!
          iframe.contentWindow.__SW_TEST_CONTROLS__.swapToController3TimeoutRecoverReady();
          const c3Deadline = Date.now() + 10_000;
          let afterController3 = null;
          while (Date.now() < c3Deadline) {
            const state = iframe.contentWindow?.bunkiSharedStudy?.dictionaryOfflineState;
            const attr = iframe.contentDocument?.documentElement?.dataset?.dictionaryOfflineReady;
            if (state?.status === 'ready' && state?.offlineReady === true && attr === 'true') {
              afterController3 = {
                status: state.status,
                offlineReady: state.offlineReady,
                missing: [...state.missing],
                attr,
              };
              break;
            }
            await new Promise((r) => setTimeout(r, 25));
          }
          if (!afterController3) {
            const state = iframe.contentWindow?.bunkiSharedStudy?.dictionaryOfflineState;
            throw new Error(`timeout-status-recover-ready-failed:${JSON.stringify(state)}`);
          }

          // Case C-3 (Round 7 Item 3): Controller disappears completely (controller = null, no registration) ->
          // MUST reset offlineReady to false, status to 'no-controller', and data-dictionary-offline-ready to 'false'!
          iframe.contentWindow.__SW_TEST_CONTROLS__.dropControllerCompletely();
          const c4Deadline = Date.now() + 5_000;
          let afterLostController = null;
          while (Date.now() < c4Deadline) {
            const state = iframe.contentWindow?.bunkiSharedStudy?.dictionaryOfflineState;
            const attr = iframe.contentDocument?.documentElement?.dataset?.dictionaryOfflineReady;
            if (
              state?.status === 'no-controller' &&
              state?.offlineReady === false &&
              attr === 'false'
            ) {
              afterLostController = {
                status: state.status,
                offlineReady: state.offlineReady,
                missing: [...state.missing],
                attr,
              };
              break;
            }
            await new Promise((r) => setTimeout(r, 20));
          }
          if (!afterLostController) {
            const state = iframe.contentWindow?.bunkiSharedStudy?.dictionaryOfflineState;
            throw new Error(`lost-controller-reset-failed:${JSON.stringify(state)}`);
          }

          return { firstStage, afterController2, afterController3, afterLostController };
        }, server.origin);
        await ctxSlow.close();
        expect(slowProof.firstStage).toEqual({ status: 'ready', offlineReady: true, attr: 'true' });
        expect(slowProof.afterController2).toEqual({
          status: 'failed',
          offlineReady: false,
          missing: ['manifest.json'],
          attr: 'false',
        });
        expect(slowProof.afterController3).toEqual({
          status: 'ready',
          offlineReady: true,
          missing: [],
          attr: 'true',
        });
        expect(slowProof.afterLostController).toEqual({
          status: 'no-controller',
          offlineReady: false,
          missing: [],
          attr: 'false',
        });

        // Case D (Round 7 Item 2): Initial PIN_TAB starts against oldController, controllerchange swaps to
        // replacementController (which pins & stages cleanly), THEN oldController's delayed PIN_TAB fails ->
        // delayed failure MUST NOT unpin replacementController or abort startup!
        const ctxInitSwap = await browser.newContext();
        await ctxInitSwap.addInitScript(() => {
          if (window === window.top) return;
          const listeners = new Map();
          window.__REPLACEMENT_UNPINS__ = 0;
          const replacementController = {
            name: 'replacement',
            postMessage: (payload, ports) => {
              const port = ports?.[0];
              if (payload?.action === 'UNPIN_TAB') {
                window.__REPLACEMENT_UNPINS__ += 1;
                return;
              }
              if (!port) return;
              if (payload?.action === 'PIN_TAB') {
                setTimeout(
                  () =>
                    port.postMessage({
                      ok: true,
                      pinned: true,
                      buildId: payload.buildId,
                      tabId: payload.tabId,
                    }),
                  5,
                );
              } else if (payload?.action === 'STAGE') {
                setTimeout(
                  () =>
                    port.postMessage({
                      ok: true,
                      buildId: payload.buildId,
                      offlineReady: true,
                      verifiedCount: 167,
                      expectedCount: 167,
                      missing: [],
                    }),
                  10,
                );
              }
            },
          };
          const oldController = {
            name: 'old',
            postMessage: (payload, ports) => {
              const port = ports?.[0];
              if (!port) return;
              if (payload?.action === 'PIN_TAB') {
                // Swap to replacementController BEFORE oldController's delayed failure arrives!
                setTimeout(() => {
                  fakeSw.controller = replacementController;
                  for (const fn of listeners.get('controllerchange') || []) fn();
                }, 15);
                setTimeout(() => {
                  port.postMessage({
                    ok: false,
                    pinned: false,
                    buildId: payload.buildId,
                    error: 'old-controller-stale-fail',
                  });
                }, 60);
              }
            },
          };
          const fakeSw = {
            controller: oldController,
            addEventListener: (name, fn) => {
              if (!listeners.has(name)) listeners.set(name, new Set());
              listeners.get(name).add(fn);
            },
            removeEventListener: (name, fn) => listeners.get(name)?.delete(fn),
            getRegistration: async () => null,
          };
          Object.defineProperty(window.Navigator.prototype, 'serviceWorker', {
            get: () => fakeSw,
            configurable: true,
          });
        });
        const pageInitSwap = await ctxInitSwap.newPage();
        await pageInitSwap.goto(`${server.origin}/__sw_blank.html?sharedStudy=preview`, {
          waitUntil: 'domcontentloaded',
        });
        const initSwapProof = await pageInitSwap.evaluate(async (origin) => {
          const nativeImport = new Function('u', 'return import(u)');
          const { sharedStudyRuntime, sharedPresentationBinding } = await nativeImport(
            `${origin}/shared-study-runtime.mjs`,
          );
          const adapter = await sharedStudyRuntime();
          const iframe = document.createElement('iframe');
          iframe.bunkiStudyPort = Object.freeze({
            adapter,
            binding: sharedPresentationBinding(adapter),
            onCardStart: () => {},
          });
          iframe.src = `${origin}/decks/player/shared-frame.html?deck=n2&ui=en`;
          document.body.appendChild(iframe);
          const deadline = Date.now() + 20_000;
          while (Date.now() < deadline) {
            const alertEl = iframe.contentDocument?.querySelector('[role="alert"]');
            if (alertEl) throw new Error(`unexpected-abort-after-swap:${alertEl.textContent}`);
            const state = iframe.contentWindow?.bunkiSharedStudy?.dictionaryOfflineState;
            const attr = iframe.contentDocument?.documentElement?.dataset?.dictionaryOfflineReady;
            if (state?.offlineReady === true && attr === 'true') {
              return {
                status: state.status,
                offlineReady: state.offlineReady,
                attr,
                replacementUnpins: iframe.contentWindow.__REPLACEMENT_UNPINS__,
                hasApp: Boolean(iframe.contentDocument?.getElementById('app')?.children?.length),
              };
            }
            await new Promise((r) => setTimeout(r, 50));
          }
          throw new Error('initial-pin-swap-boot-timeout');
        }, server.origin);
        await ctxInitSwap.close();
        expect(initSwapProof).toEqual({
          status: 'ready',
          offlineReady: true,
          attr: 'true',
          replacementUnpins: 0,
          hasApp: true,
        });

        // Case E (Round 8 Item 1): 4 rapid controller swaps exhaust initial PIN_TAB retry loop with stale=true
        // and final controller rejecting pin -> MUST fail closed with 0 manifest.json fetches & [role="alert"]!
        const ctxChurn = await browser.newContext();
        const manifestRequestsChurn = [];
        await ctxChurn.route('**/dictionary-v2/manifest.json*', (route) => {
          manifestRequestsChurn.push(route.request().url());
          return route.continue();
        });
        await ctxChurn.addInitScript(() => {
          if (window === window.top) return;
          const listeners = new Map();
          let swapIndex = 0;
          const makeChurnController = (idx) => ({
            name: `churn-${idx}`,
            postMessage: (payload, ports) => {
              const port = ports?.[0];
              if (!port || payload?.action !== 'PIN_TAB') return;
              if (idx < 4) {
                // Swap to next controller BEFORE replying so initial PIN_TAB sees stale=true on all 4 attempts!
                setTimeout(() => {
                  if (swapIndex === idx) {
                    swapIndex = idx + 1;
                    fakeSw.controller = controllers[swapIndex];
                  }
                  port.postMessage({
                    ok: false,
                    pinned: false,
                    buildId: payload.buildId,
                    error: `churn-replaced-${idx}`,
                  });
                }, 10);
              } else {
                // Final controller rejects pin too
                setTimeout(
                  () =>
                    port.postMessage({
                      ok: false,
                      pinned: false,
                      buildId: payload.buildId,
                      error: 'final-controller-rejected',
                    }),
                  10,
                );
              }
            },
          });
          const controllers = [0, 1, 2, 3, 4].map(makeChurnController);
          const fakeSw = {
            controller: controllers[0],
            addEventListener: (name, fn) => {
              if (!listeners.has(name)) listeners.set(name, new Set());
              listeners.get(name).add(fn);
            },
            removeEventListener: (name, fn) => listeners.get(name)?.delete(fn),
            getRegistration: async () => null,
          };
          Object.defineProperty(window.Navigator.prototype, 'serviceWorker', {
            get: () => fakeSw,
            configurable: true,
          });
        });
        const pageChurn = await ctxChurn.newPage();
        await pageChurn.goto(`${server.origin}/__sw_blank.html?sharedStudy=preview`, {
          waitUntil: 'domcontentloaded',
        });
        const churnProof = await pageChurn.evaluate(async (origin) => {
          const nativeImport = new Function('u', 'return import(u)');
          const { sharedStudyRuntime, sharedPresentationBinding } = await nativeImport(
            `${origin}/shared-study-runtime.mjs`,
          );
          const adapter = await sharedStudyRuntime();
          const iframe = document.createElement('iframe');
          iframe.bunkiStudyPort = Object.freeze({
            adapter,
            binding: sharedPresentationBinding(adapter),
            onCardStart: () => {},
          });
          iframe.src = `${origin}/decks/player/shared-frame.html?deck=n2&ui=en`;
          document.body.appendChild(iframe);
          const deadline = Date.now() + 15_000;
          while (Date.now() < deadline) {
            const alertEl = iframe.contentDocument?.querySelector('[role="alert"]');
            if (alertEl) {
              return {
                detailsText: iframe.contentDocument?.querySelector('details p')?.textContent || '',
                offlineReadyAttr:
                  iframe.contentDocument?.documentElement?.dataset?.dictionaryOfflineReady,
                hasSharedStudy: Boolean(iframe.contentWindow?.bunkiSharedStudy),
              };
            }
            await new Promise((r) => setTimeout(r, 40));
          }
          throw new Error('expected-churn-fail-closed-alert-timeout');
        }, server.origin);
        await ctxChurn.close();
        expect(manifestRequestsChurn).toEqual([]);
        expect(churnProof.hasSharedStudy).toBe(false);
        expect(churnProof.offlineReadyAttr).toBe('false');
        expect(churnProof.detailsText).toContain('shared-dictionary-pin-failed');

        // Case F (Round 8 Item 2): controllerchange triggers startAutoStage() whose PIN_TAB transiently fails
        // (leaving stageEpoch > 0 and pin-failed), while startup initial-pin retry succeeds on the replacement
        // controller -> post-mount startAutoStage({ onlyIfIdle: true }) MUST still run STAGE and reach offlineReady: true!
        const ctxPostMountRecover = await browser.newContext();
        await ctxPostMountRecover.addInitScript(() => {
          if (window === window.top) return;
          const listeners = new Map();
          let replacementPinCalls = 0;
          window.__STAGE_CALLS_ON_REPLACEMENT__ = 0;
          const replacementController = {
            name: 'replacement-recover',
            postMessage: (payload, ports) => {
              const port = ports?.[0];
              if (!port) return;
              if (payload?.action === 'PIN_TAB') {
                replacementPinCalls += 1;
                // 1st PIN_TAB (from controllerchange's startAutoStage) fails transiently -> sets stageEpoch=1 & pin-failed!
                // 2nd+ PIN_TAB (from startup retry loop + post-mount startAutoStage) succeeds!
                if (replacementPinCalls === 1) {
                  setTimeout(
                    () =>
                      port.postMessage({
                        ok: false,
                        pinned: false,
                        buildId: payload.buildId,
                        error: 'transient-controllerchange-pin-fail',
                      }),
                    5,
                  );
                } else {
                  setTimeout(
                    () =>
                      port.postMessage({
                        ok: true,
                        pinned: true,
                        buildId: payload.buildId,
                        tabId: payload.tabId,
                      }),
                    5,
                  );
                }
              } else if (payload?.action === 'STAGE') {
                window.__STAGE_CALLS_ON_REPLACEMENT__ += 1;
                setTimeout(
                  () =>
                    port.postMessage({
                      ok: true,
                      buildId: payload.buildId,
                      offlineReady: true,
                      verifiedCount: 167,
                      expectedCount: 167,
                      missing: [],
                    }),
                  10,
                );
              }
            },
          };
          const oldController = {
            name: 'old-recover',
            postMessage: (payload, ports) => {
              const port = ports?.[0];
              if (!port || payload?.action !== 'PIN_TAB') return;
              // Swap to replacementController + fire controllerchange BEFORE replying to oldController's initial PIN_TAB!
              setTimeout(() => {
                fakeSw.controller = replacementController;
                for (const fn of listeners.get('controllerchange') || []) fn();
              }, 10);
              setTimeout(() => {
                port.postMessage({
                  ok: false,
                  pinned: false,
                  buildId: payload.buildId,
                  error: 'old-replaced',
                });
              }, 50);
            },
          };
          const fakeSw = {
            controller: oldController,
            addEventListener: (name, fn) => {
              if (!listeners.has(name)) listeners.set(name, new Set());
              listeners.get(name).add(fn);
            },
            removeEventListener: (name, fn) => listeners.get(name)?.delete(fn),
            getRegistration: async () => null,
          };
          Object.defineProperty(window.Navigator.prototype, 'serviceWorker', {
            get: () => fakeSw,
            configurable: true,
          });
        });
        const pageRecover = await ctxPostMountRecover.newPage();
        await pageRecover.goto(`${server.origin}/__sw_blank.html?sharedStudy=preview`, {
          waitUntil: 'domcontentloaded',
        });
        const recoverProof = await pageRecover.evaluate(async (origin) => {
          const nativeImport = new Function('u', 'return import(u)');
          const { sharedStudyRuntime, sharedPresentationBinding } = await nativeImport(
            `${origin}/shared-study-runtime.mjs`,
          );
          const adapter = await sharedStudyRuntime();
          const iframe = document.createElement('iframe');
          iframe.bunkiStudyPort = Object.freeze({
            adapter,
            binding: sharedPresentationBinding(adapter),
            onCardStart: () => {},
          });
          iframe.src = `${origin}/decks/player/shared-frame.html?deck=n2&ui=en`;
          document.body.appendChild(iframe);
          const deadline = Date.now() + 20_000;
          while (Date.now() < deadline) {
            const alertEl = iframe.contentDocument?.querySelector('[role="alert"]');
            if (alertEl) throw new Error(`unexpected-abort-recover:${alertEl.textContent}`);
            const state = iframe.contentWindow?.bunkiSharedStudy?.dictionaryOfflineState;
            const attr = iframe.contentDocument?.documentElement?.dataset?.dictionaryOfflineReady;
            if (state?.offlineReady === true && attr === 'true') {
              return {
                status: state.status,
                offlineReady: state.offlineReady,
                attr,
                stageCalls: iframe.contentWindow.__STAGE_CALLS_ON_REPLACEMENT__,
              };
            }
            await new Promise((r) => setTimeout(r, 50));
          }
          const state = iframe.contentWindow?.bunkiSharedStudy?.dictionaryOfflineState;
          throw new Error(`post-mount-stage-skipped:${JSON.stringify(state)}`);
        }, server.origin);
        await ctxPostMountRecover.close();
        expect(recoverProof).toEqual({
          status: 'ready',
          offlineReady: true,
          attr: 'true',
          stageCalls: 1,
        });
      } finally {
        await browser?.close();
        await server.close();
      }
    },
  );
});
