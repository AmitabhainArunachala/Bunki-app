/* global Buffer, Headers, MessageChannel, Response, TextDecoder, TextEncoder, URL, clearTimeout, fetch, navigator, process, setTimeout, window */
/**
 * PR-5.5 Sharded Passages & 3-Transport Offline Proof Suite.
 *
 * Verifies:
 * 1. Mandatory 1-chunk 3-transport proof (PWA SW, iOS Swift LoopbackServer,
 *    standalone file:// HTML with zero fetch).
 * 2. Real 31,445-passage corpus sharding invariants (monolith retired,
 *    <= 1.5 MiB uncompressed JSON per shard, strictly codepoint-sorted
 *    disjoint ranges, lossless coverage parity).
 * 3. Real full-corpus runtime peak decoded memory < 10 MB with strict
 *    evict-before-load across multiple shards and boundary-straddling cards.
 * 4. Real full-corpus cold offline read of a previously unopened passage
 *    across ALL 3 transports:
 *    - Transport 1: PWA Service Worker explicit build-ID offline-ready staging
 *      in real headless Chromium (go offline -> cold read unopened shard).
 *    - Transport 2: Compiled Swift LoopbackServer.swift + AssetCatalog over
 *      127.0.0.1 serving raw gzip bytes for a never-opened shard.
 *    - Transport 3: Standalone file:// HTML embedding all 101 shards as inert
 *      base64 blocks in real headless Chromium with ZERO fetch('file://') calls.
 */
import { createHash, webcrypto } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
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
const MAX_SHARD_JSON_BYTES = 1572864;
const PEAK_MEMORY_BUDGET_BYTES = 10 * 1024 * 1024;
const SWIFT_SCRATCH = '/private/tmp/kairo-ios-build';
const SWIFT_PROBE = join(SWIFT_SCRATCH, 'debug/kairo-host-probe');

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function ensureSwiftHostProbe() {
  if (process.platform !== 'darwin') return null;
  if (!existsSync(SWIFT_PROBE)) {
    execFileSync(
      'swift',
      [
        'build',
        '--package-path',
        join(REPO, 'apps/kairo-ios'),
        '--scratch-path',
        SWIFT_SCRATCH,
        '--product',
        'kairo-host-probe',
      ],
      { cwd: REPO, stdio: 'pipe', timeout: 240_000 },
    );
  }
  return SWIFT_PROBE;
}

function buildOneChunkFixture(tmpDir) {
  const text = '雨が降る。';
  const coreObj = {
    format: 'nsrs-offline-dictionary-core/v2',
    version: 2,
    entries: {
      ame: { lemma: '雨', reading: 'あめ', glosses: ['rain'], source: 'JMdict', sourceId: '1170650' },
    },
    kanji: { 雨: { readings: ['ウ', 'あめ'], meanings: ['rain'] } },
    attribution: { source: 'EDRDG', license: 'CC BY-SA 4.0' },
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
  const coreJson = Buffer.from(JSON.stringify(coreObj), 'utf8');
  const shardJson = Buffer.from(JSON.stringify(shardObj), 'utf8');
  const coreGz = gzipSync(coreJson, { level: 9 });
  const shardGz = gzipSync(shardJson, { level: 9 });
  const coreMeta = {
    path: 'core.json.gz',
    gzipBytes: coreGz.length,
    gzipSha256: sha256(coreGz),
    jsonBytes: coreJson.length,
    jsonSha256: sha256(coreJson),
  };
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
        core: coreMeta,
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
    core: coreMeta,
    shards: [shardMeta],
    rangeIndex: [{ id: 'p-000', firstKey: 'card-1|passage', lastKey: 'card-1|passage' }],
    extraTextIndex: {},
    totals: {
      entries: 1,
      kanji: 1,
      passages: 1,
      shards: 1,
      totalGzipBytes: coreGz.length + shardGz.length,
      totalJsonBytes: coreJson.length + shardJson.length,
      maxShardJsonBytes: shardJson.length,
    },
    attribution: coreObj.attribution,
  };
  const manifestBytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  const dir = join(tmpDir, 'dictionary-v2');
  mkdirSync(join(dir, 'shards'), { recursive: true });
  writeFileSync(join(dir, 'manifest.json'), manifestBytes);
  writeFileSync(join(dir, 'core.json.gz'), coreGz);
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
    coreGz,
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

function loadSwVm({ scope = 'https://example.test/app/', network }) {
  const source = readFileSync(join(CORRIDOR, 'sw.js'), 'utf8');
  const handlers = {};
  const stores = new Map();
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
        matchAll: async () => [{ postMessage: (msg) => broadcasts.push(msg) }],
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
  const sendMessage = async (data) =>
    new Promise((resolveMsg) => {
      const port = { postMessage: (reply) => resolveMsg(reply) };
      handlers.message({ data, ports: [port], waitUntil: () => {} });
    });
  const fetchPath = async (relPath) => {
    let answered;
    const holds = [];
    handlers.fetch({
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
  const binding = JSON.parse(readFileSync(join(CORRIDOR, 'data/shared-study-content.json'), 'utf8'));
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
      const tmp = mkdtempSync('/private/tmp/pr55-step1-');
      let swiftServer = null;
      let browser = null;
      try {
        const fx = buildOneChunkFixture(tmp);

        // 1) Transport 1: PWA Service Worker staging, resume, tab-pinning, eviction withdrawal & offline unopened read
        let online = true;
        let failShardOnce = true;
        const filesMap = new Map([
          ['data/shared-study/dictionary-v2/manifest.json', fx.manifestBytes],
          ['data/shared-study/dictionary-v2/core.json.gz', fx.coreGz],
          ['data/shared-study/dictionary-v2/shards/p-000.json.gz', fx.shardGz],
        ]);
        const sw = loadSwVm({
          network: async (path) => {
            if (!online) throw new TypeError('offline');
            if (path.endsWith('p-000.json.gz') && failShardOnce) {
              failShardOnce = false;
              throw new TypeError('interrupted');
            }
            const body = filesMap.get(path);
            return body ? new Response(body, { status: 200 }) : new Response('', { status: 404 });
          },
        });
        const stageReq = {
          type: 'nsrs-offline-dict/v2',
          action: 'STAGE',
          buildId: 'step1-build-a',
          base: 'data/shared-study/dictionary-v2/',
          manifestPath: 'manifest.json',
          manifestSha256: fx.manifestSha256,
          manifestBytes: fx.manifestBytes.length,
          manifest: fx.manifest,
        };
        const partial = await sw.sendMessage(stageReq);
        expect(partial.offlineReady).toBe(false);
        expect(partial.verifiedCount).toBe(2);
        expect([...partial.missing]).toEqual(['shards/p-000.json.gz']);

        // Resume downloads ONLY the missing shard, reusing already-verified manifest + core
        const resumed = await sw.sendMessage(stageReq);
        expect(resumed.offlineReady).toBe(true);
        expect(resumed.reusedCount).toBe(2);
        expect(resumed.fetchedCount).toBe(1);

        // Pin active tab and confirm PRUNE protects it
        await sw.sendMessage({ type: 'nsrs-offline-dict/v2', action: 'PIN_TAB', buildId: 'step1-build-a', tabId: 'tab-1' });
        const prunePinned = await sw.sendMessage({ type: 'nsrs-offline-dict/v2', action: 'PRUNE', keepBuildId: 'other-build' });
        expect([...prunePinned.pinned]).toContain('step1-build-a');
        expect([...prunePinned.deleted]).toEqual([]);

        // Offline fetch serves the never-opened shard p-000.json.gz
        online = false;
        const offlineResp = await sw.fetchPath('data/shared-study/dictionary-v2/shards/p-000.json.gz');
        expect(offlineResp.status).toBe(200);
        expect(Buffer.from(await offlineResp.arrayBuffer()).equals(fx.shardGz)).toBe(true);

        // Storage eviction withdraws offlineReady immediately
        const cacheName = `kairo-dict-v2:${sw.scope}:step1-build-a`;
        sw.stores.get(cacheName).delete(`${sw.scope}data/shared-study/dictionary-v2/shards/p-000.json.gz`);
        const afterEvict = await sw.sendMessage({
          type: 'nsrs-offline-dict/v2',
          action: 'VERIFY',
          buildId: 'step1-build-a',
        });
        expect(afterEvict.offlineReady).toBe(false);
        expect(sw.broadcasts.some((m) => m.event === 'OFFLINE_READY_WITHDRAWN')).toBe(true);

        // 2) Transport 2: Compiled Swift LoopbackServer.swift + AssetCatalog over 127.0.0.1
        const probePath = ensureSwiftHostProbe();
        if (probePath) {
          const siteDir = join(tmp, 'ios-site');
          cpSync(fx.dir, join(siteDir, 'data/shared-study/dictionary-v2'), { recursive: true });
          const cat = makeAssetCatalogDir(siteDir, [
            'data/shared-study/dictionary-v2/manifest.json',
            'data/shared-study/dictionary-v2/core.json.gz',
            'data/shared-study/dictionary-v2/shards/p-000.json.gz',
          ]);
          swiftServer = await startSwiftLoopback(probePath, siteDir, cat.artifactSha256, cat.manifestSha256, 43231);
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
        await page.waitForFunction(() => !!window.__NSRS_STANDALONE_DICT_V2__, null, { timeout: 15_000 });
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
          reads: ['manifest.json', 'core.json.gz', 'shards/p-000.json.gz'],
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

describe('PR-5.5 Sharded Passages: Real 31,445-Passage Corpus & Memory Budget', () => {
  it('retires dictionary.json.gz and enforces <= 1.5 MiB codepoint-sorted shards with lossless coverage parity', async () => {
    expect(existsSync(join(SHARED_STUDY_DIR, 'dictionary.json.gz'))).toBe(false);
    const manifestPath = join(SHARDED_DIR, 'manifest.json');
    expect(existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const build = JSON.parse(readFileSync(join(SHARED_STUDY_DIR, 'BUILD.json'), 'utf8'));
    const binding = JSON.parse(readFileSync(join(CORRIDOR, 'data/shared-study-content.json'), 'utf8'));

    expect(manifest.format).toBe(V2_SHARDED_FORMAT);
    expect(manifest.version).toBe(2);
    expect(manifest.maxShardJsonBytes).toBeLessThanOrEqual(MAX_SHARD_JSON_BYTES);
    expect(manifest.totals.passages).toBe(31445);
    expect(manifest.totals.entries).toBe(23804);
    expect(manifest.totals.kanji).toBe(2400);
    expect(manifest.shards.length).toBe(101);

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
    expect(build.dictionaryCoverage.passage.content).toBe(371792);
    expect(build.dictionaryCoverage.definition.resolved).toBeGreaterThanOrEqual(52611);
    expect(build.dictionaryCoverage.definition.content).toBe(52987);
    expect(build.dictionaryCoverage.collocation.resolved).toBeGreaterThanOrEqual(28050);
    expect(build.dictionaryCoverage.collocation.content).toBe(29499);

    const verified = await verifySharedDictionaryArtifact(
      binding,
      readFileSync(join(SHARED_STUDY_DIR, 'BUILD.json')),
      SHARED_STUDY_DIR,
    );
    expect(verified.dictionaryShardCount).toBe(101);
  });

  it('keeps peakDecodedDictionaryBytes strictly < 10 MB with evict-before-load across the real 8,508-card corpus', { timeout: 60_000 }, async () => {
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
        ? { ...entry, grammarRecord: records.get(entry.noteGuid), grammarTask: tasks.get(entry.taskKey) }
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
    expect(fetched).toEqual(['dictionary-v2/manifest.json', 'dictionary-v2/core.json.gz']);

    const dict = await prepareOfflineDictionary(loaded, fullCatalog);
    expect(dict.memoryStats().shardLoads).toBe(0);
    expect(dict.memoryStats().peakDecodedDictionaryBytes).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);

    const ippon = fullCatalog.find((e) => e.noteGuid === 'nsrs-v-ee75dc6b2412');
    const grammarCard = fullCatalog.find((e) => e.module === 'grammar');
    // Pick cards distributed across the sorted taskKey space (first, middle, last, reviewed, grammar)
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
    expect(finalStats.shardEvictions).toBeGreaterThanOrEqual(finalStats.shardLoads - 1);
    expect(finalStats.peakDecodedDictionaryBytes).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);

    await dict.ensureCardPassages(ippon);
    const exact = dict.resolveExact('一本', 'いっぽん');
    expect(exact).toMatchObject({ kind: 'dictionary', lemma: '一本', reading: 'いっぽん', source: 'JMdict' });
  });
});

describe('PR-5.5 Sharded Passages: Full Real Corpus Cold Offline Read Across All 3 Transports', () => {
  it(
    'Transport 1 (PWA SW): stages all 101 shards offline-ready, goes offline, and reads a never-opened passage',
    { timeout: 120_000 },
    async () => {
      const server = await startCorridorHttpServer();
      let browser = null;
      try {
        const { catalog } = loadFullBunkiCatalog();
        const ippon = catalog.find((e) => e.noteGuid === 'nsrs-v-ee75dc6b2412');
        const manifest = JSON.parse(readFileSync(join(SHARDED_DIR, 'manifest.json'), 'utf8'));
        const binding = JSON.parse(readFileSync(join(CORRIDOR, 'data/shared-study-content.json'), 'utf8'));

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
        await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30_000 });

        const stageResult = await page.evaluate(
          async ({ buildId, manifestObj, manifestSha, manifestBytes }) => {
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
              manifest: manifestObj,
            });
          },
          {
            buildId: binding.dictionary.contentHash,
            manifestObj: manifest,
            manifestSha: binding.dictionary.manifestSha256,
            manifestBytes: binding.dictionary.manifestBytes,
          },
        );
        expect(stageResult.offlineReady).toBe(true);
        expect(stageResult.verifiedCount).toBe(103);

        await page.waitForFunction(() => !!window.__LOADER__ && !!window.__DICT_MOD__, null, { timeout: 15_000 });

        // Cut network completely and cold-read a NEVER-OPENED passage shard (一本)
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
    'Transport 2 (iOS Swift LoopbackServer): serves full 101-shard AssetCatalog over 127.0.0.1 and reads never-opened shard < 10 MB',
    { timeout: 120_000 },
    async () => {
      const probePath = ensureSwiftHostProbe();
      if (!probePath) return;
      const tmp = mkdtempSync('/private/tmp/pr55-ios-full-');
      let swiftServer = null;
      try {
        const { binding, build, catalog } = loadFullBunkiCatalog();
        const ippon = catalog.find((e) => e.noteGuid === 'nsrs-v-ee75dc6b2412');
        const manifest = JSON.parse(readFileSync(join(SHARDED_DIR, 'manifest.json'), 'utf8'));

        const siteDir = join(tmp, 'site');
        cpSync(SHARDED_DIR, join(siteDir, 'data/shared-study/dictionary-v2'), { recursive: true });
        const rels = [
          'data/shared-study/dictionary-v2/manifest.json',
          `data/shared-study/dictionary-v2/${manifest.core.path}`,
          ...manifest.shards.map((s) => `data/shared-study/dictionary-v2/${s.path}`),
        ];
        const cat = makeAssetCatalogDir(siteDir, rels);
        swiftServer = await startSwiftLoopback(probePath, siteDir, cat.artifactSha256, cat.manifestSha256, 43233);

        const loaded = await loadOfflineDictionary({
          build: sharedDictionaryBuild(binding, build),
          base: `${swiftServer.origin}/data/shared-study/`,
          fetch,
        });
        const dict = await prepareOfflineDictionary(loaded, catalog);
        expect(dict.memoryStats().shardLoads).toBe(0);

        await dict.ensureCardPassages(ippon);
        const segs = dict.segments(ippon, ippon.ja, 'passage');
        expect(segs.length).toBeGreaterThan(0);
        expect(dict.memoryStats().shardLoads).toBe(1);
        expect(dict.memoryStats().peakDecodedDictionaryBytes).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);
        expect(dict.resolveExact('一本', 'いっぽん')?.lemma).toBe('一本');
      } finally {
        swiftServer?.stop();
        rmSync(tmp, { recursive: true, force: true });
      }
    },
  );

  it(
    'Transport 3 (Standalone file:// HTML): embeds all 101 inert base64 shards and lazily decodes unopened shards with 0 fetch() calls and < 10 MB peak',
    { timeout: 120_000 },
    async () => {
      const tmp = mkdtempSync('/private/tmp/pr55-file-full-');
      let browser = null;
      try {
        const { catalog } = loadFullBunkiCatalog();
        const ippon = catalog.find((e) => e.noteGuid === 'nsrs-v-ee75dc6b2412');
        const sortedVocab = catalog
          .filter((e) => e.contractId === 'vocabulary.read.v1')
          .slice()
          .sort((a, b) => compareCodepoints(a.taskKey, b.taskKey));
        const lastCard = sortedVocab[sortedVocab.length - 1];

        const standalone = buildStandaloneSharedDictionaryHtml({
          shardedDir: SHARDED_DIR,
          engineDir: ENGINE_DIR,
          title: 'PR-5.5 Full 101-Shard Standalone Proof',
        });
        expect(standalone.shardCount).toBe(101);
        expect(standalone.blockCount).toBe(103);

        const htmlPath = join(tmp, 'bunki-sharded-standalone.html');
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
        await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => !!window.__NSRS_STANDALONE_DICT_V2__, null, { timeout: 30_000 });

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
        const result = await page.evaluate(
          async ({ cardA, cardB, grammarTasks }) => {
            const dict = await window.__NSRS_STANDALONE_DICT_V2__.open([cardA, cardB, ...grammarTasks]);
            const bootStats = dict.memoryStats();
            await dict.ensureCardPassages(cardA);
            const segsA = dict.segments(cardA, cardA.ja, 'passage');
            const statsAfterA = dict.memoryStats();
            await dict.ensureCardPassages(cardB);
            const segsB = dict.segments(cardB, cardB.ja, 'passage');
            const statsAfterB = dict.memoryStats();
            return {
              protocol: window.location.protocol,
              fetchCalls: window.__FETCH_CALLS__,
              bootLoads: bootStats.shardLoads,
              reads: window.__NSRS_STANDALONE_DICT_V2__.store.stats().reads,
              segsACount: segsA?.length ?? 0,
              segsBCount: segsB?.length ?? 0,
              statsAfterA,
              statsAfterB,
              exactLemma: dict.resolveExact('一本', 'いっぽん')?.lemma,
            };
          },
          { cardA: ippon, cardB: lastCard, grammarTasks: grammarTaskList },
        );

        expect(result.protocol).toBe('file:');
        expect(result.fetchCalls).toBe(0);
        expect(result.bootLoads).toBe(0);
        expect(result.reads.length).toBe(4); // manifest + core + 2 distinct shards out of 101
        expect(result.segsACount).toBeGreaterThan(0);
        expect(result.segsBCount).toBeGreaterThan(0);
        expect(result.statsAfterB.shardLoads).toBe(2);
        expect(result.statsAfterB.shardEvictions).toBe(1);
        expect(result.statsAfterB.peakDecodedDictionaryBytes).toBeLessThan(PEAK_MEMORY_BUDGET_BYTES);
        expect(result.exactLemma).toBe('一本');
      } finally {
        await browser?.close();
        rmSync(tmp, { recursive: true, force: true });
      }
    },
  );
});
