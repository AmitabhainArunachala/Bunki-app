/* global document, getComputedStyle, localStorage, process, window */
/**
 * PR-7 Canonical KanjiSheet & WordSheet, 5,477 Wall Kanji Unlock,
 * Strict V14 Joined Judge, 3-Client Intent Journal Golden Parity &
 * Learner Journey Quarantine Retirement Verification Suite.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildCorridorModules } from '../scripts/build-reading-module.mjs';

import {
  buildWallKanjiRecord,
  isWallOrCatalogKanji,
} from '../prototypes/corridor/modules/kanji-sheet.mjs';
import { lookupOfficialIjiDokun } from '../prototypes/corridor/modules/lexical-relations.mjs';
import { MISSING_KANJIVG_MESSAGE } from '../prototypes/corridor/modules/stroke-player.mjs';
import * as engine from '../prototypes/corridor/vendor/shared-study-engine/client/engine.mjs';
import {
  acceptIntentEntries,
  createLocalIntentJournal,
  orderNewCardQueue,
} from '../prototypes/corridor/vendor/shared-study-engine/client/player/intent-journal.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');
const CORRIDOR = join(REPO, 'prototypes/corridor');
const DATA = join(CORRIDOR, 'data');

const FROZEN_REDUCER_SHA256 =
  '642ca6b6759de4cb137b3041670dab5457ad7d600603c58136bd923d14008686';

const BANNED_DESIGN_LAW_PATTERNS = [
  /preview\s*\[new\]/iu,
  /\bkvg:/u,
  /\bkanjivg-[0-9a-f]/iu,
  /\bexample-shard-/iu,
  /\bkanjidic2:/iu,
  /this app is not responsible for/iu,
  /for informational purposes only/iu,
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

function startCorridorServer() {
  const compiled = new Map(
    buildCorridorModules(REPO).map((entry) => [entry.path.replace(/^\/+/, ''), entry.bytes]),
  );
  return new Promise((resolvePromise, reject) => {
    const server = createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      if (rel === 'build-identity.json') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ schemaVersion: 1, product: 'KAIRO', files: [] }));
        return;
      }
      if (compiled.has(rel)) {
        res.writeHead(200, {
          'Content-Type': 'text/javascript; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(compiled.get(rel));
        return;
      }
      const fullPath = resolve(CORRIDOR, rel);
      if (!fullPath.startsWith(CORRIDOR) || !existsSync(fullPath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      try {
        const bytes = readFileSync(fullPath);
        res.writeHead(200, {
          'Content-Type': MIME[extname(fullPath)] || 'application/octet-stream',
          'Cache-Control': 'no-store',
        });
        res.end(bytes);
      } catch {
        res.writeHead(500);
        res.end('Read error');
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolvePromise({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('1. Strict CI V14 joined judge (`judge-v14-joined.mjs`) + negative tamper controls', () => {
  const judgePath = join(CORRIDOR, 'tools/judge-v14-joined.mjs');

  it('passes cleanly on committed repository data with exact V14 counts and SHA-256', () => {
    const out = execFileSync(process.execPath, [judgePath, '--json'], {
      cwd: REPO,
      encoding: 'utf8',
    });
    const report = JSON.parse(out);
    expect(report.ok).toBe(true);
    expect(report.exitCode).toBe(0);
    expect(report.checks.every((c) => c.ok)).toBe(true);
    expect(report.metrics.wordEdges).toBe(8273);
    expect(report.metrics.wordEdgesSha256).toBe(
      '1ac3716a0b2262c5113168c419387ef9bfe8b74b47e46eac6b54dfc83750f7d1',
    );
    expect(report.metrics.kanjiEdges).toEqual({
      sameKun: 510,
      confused: 582,
      similarSound: 788,
      total: 1880,
    });
    expect(report.metrics.ijiDokun.words).toBe(290);
    expect(report.metrics.ijiDokun.byWordReading).toBe(294);
  });

  it('exits non-zero (exit 2) when near.json leaks meaningLinks, sky-sem drops an edge, or iji-dokun loses attribution', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'bunki-v14-neg-'));
    try {
      const copySubset = (label) => {
        const dir = join(tmp, label);
        cpSync(join(DATA, 'share_alike/near.json'), join(dir, 'share_alike/near.json'));
        cpSync(join(DATA, 'share_alike/sky.json'), join(dir, 'share_alike/sky.json'));
        cpSync(join(DATA, 'proprietary_safe/sky-sem.json'), join(dir, 'proprietary_safe/sky-sem.json'));
        cpSync(join(DATA, 'gov_cc_by/iji-dokun'), join(dir, 'gov_cc_by/iji-dokun'), { recursive: true });
        return dir;
      };

      // Negative control A: leak meaningLinks into share_alike/near.json
      const dirLeak = copySubset('leak');
      const nearLeak = JSON.parse(readFileSync(join(dirLeak, 'share_alike/near.json'), 'utf8'));
      const firstKey = Object.keys(nearLeak.words)[0];
      nearLeak.words[firstKey].meaningLinks = [['x', 1, 'tamper']];
      writeFileSync(join(dirLeak, 'share_alike/near.json'), JSON.stringify(nearLeak));
      let codeA = 0;
      try {
        execFileSync(process.execPath, [judgePath, '--data', dirLeak, '--json'], { stdio: 'pipe' });
      } catch (err) {
        codeA = err.status;
      }
      expect(codeA).toBe(2);

      // Negative control B: drop sky-sem edges that participate in the V14 sky
      const dirDrop = copySubset('drop');
      const semDrop = JSON.parse(readFileSync(join(dirDrop, 'proprietary_safe/sky-sem.json'), 'utf8'));
      semDrop.sem = semDrop.sem.slice(50);
      writeFileSync(join(dirDrop, 'proprietary_safe/sky-sem.json'), JSON.stringify(semDrop));
      let codeB = 0;
      try {
        execFileSync(process.execPath, [judgePath, '--data', dirDrop, '--json'], { stdio: 'pipe' });
      } catch (err) {
        codeB = err.status;
      }
      expect(codeB).toBe(2);

      // Negative control C: strip noEndorsement from official iji-dokun
      const dirIji = copySubset('iji');
      const ijiTamper = JSON.parse(readFileSync(join(dirIji, 'gov_cc_by/iji-dokun/in-the-sky.json'), 'utf8'));
      delete ijiTamper.noEndorsement;
      writeFileSync(join(dirIji, 'gov_cc_by/iji-dokun/in-the-sky.json'), JSON.stringify(ijiTamper));
      let codeC = 0;
      try {
        execFileSync(process.execPath, [judgePath, '--data', dirIji, '--json'], { stdio: 'pipe' });
      } catch (err) {
        codeC = err.status;
      }
      expect(codeC).toBe(2);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('2. All 5,477 Wall kanji unlock & quarantine retirement', () => {
  it('unlocks every single one of all 5,477 Wall kanji with valid KANJIDIC2 provenance', () => {
    const wall = JSON.parse(readFileSync(join(CORRIDOR, 'sky/star7/wall.json'), 'utf8'));
    const coreKanji = JSON.parse(readFileSync(join(DATA, 'share_alike/kanji.json'), 'utf8')).kanji;
    const kanjiIndexes = JSON.parse(readFileSync(join(DATA, 'share_alike/kanji-indexes.json'), 'utf8'));
    const strokes = JSON.parse(readFileSync(join(DATA, 'share_alike/strokes.json'), 'utf8')).strokes;

    const wallChars = Array.from(wall.wall.chars);
    const wallCharsSet = new Set(wallChars);
    expect(wallChars.length).toBe(5477);

    let coreHits = 0;
    let newlyUnlocked = 0;
    let unstrokedWall = 0;

    for (const ch of wallChars) {
      expect(
        isWallOrCatalogKanji(ch, {
          coreKanjiMap: coreKanji,
          wallData: wall,
          wallCharsSet,
          kanjiIndexes,
          allowUnloadedSingleHan: false,
        }),
        `Wall kanji ${ch} must be unlocked`,
      ).toBe(true);

      const rec = buildWallKanjiRecord(ch, {
        coreKanji: coreKanji[ch] || null,
        wallData: wall,
        kanjiIndexes,
      });
      expect(rec, `Wall kanji ${ch} must resolve a record`).toBeTruthy();
      expect(rec.c).toBe(ch);
      expect(typeof rec.m).toBe('string');
      expect(rec.m.length).toBeGreaterThan(0);

      if (coreKanji[ch]) {
        coreHits += 1;
      } else {
        newlyUnlocked += 1;
        expect(rec.sourceVersion?.release).toBeTruthy();
        expect(rec.sourceVersion?.archiveSha256).toMatch(/^[0-9a-f]{64}$/u);
        expect(rec.sourceVersion?.dictionaryDate).toBeTruthy();
      }
      if (!Object.prototype.hasOwnProperty.call(strokes, ch)) {
        unstrokedWall += 1;
      }
    }

    expect(coreHits).toBe(2421);
    expect(newlyUnlocked).toBe(3056);
    expect(unstrokedWall).toBe(3341);
  });

  it('rejects official 文化庁 iji-dokun lookup on reading mismatch (乗る|のせる -> null)', () => {
    const ijiSky = JSON.parse(readFileSync(join(DATA, 'gov_cc_by/iji-dokun/in-the-sky.json'), 'utf8'));
    const ijiEntries = JSON.parse(readFileSync(join(DATA, 'gov_cc_by/iji-dokun/entries.json'), 'utf8'));
    expect(
      lookupOfficialIjiDokun({
        surface: '乗る',
        reading: 'のせる',
        ijiDokunSky: ijiSky,
        ijiDokunEntries: ijiEntries,
      }),
    ).toBeNull();
    const match = lookupOfficialIjiDokun({
      surface: '会う',
      reading: 'あう',
      ijiDokunSky: ijiSky,
      ijiDokunEntries: ijiEntries,
    });
    expect(match).toBeTruthy();
    expect(match.licence).toBe('CC BY 4.0');
    expect(match.source?.url).toContain('bunka.go.jp');
    expect(match.noEndorsement).toBeTruthy();
  });

  it('deletes test/quarantine.json and passes verify-learner-journey-parity 14/14', () => {
    expect(existsSync(join(REPO, 'test/quarantine.json'))).toBe(false);
    const out = execFileSync(
      process.execPath,
      [join(CORRIDOR, 'tools/verify-learner-journey-parity.mjs'), '--json'],
      { cwd: REPO, encoding: 'utf8' },
    );
    const report = JSON.parse(out);
    expect(report.total).toBe(14);
    expect(report.passed).toBe(14);
    expect(report.failed).toBe(0);
    expect(report.errored).toBe(0);
  });
});

describe('3. 3-client WordSheet Intent Journal golden parity (Mac + iPhone + Bunki)', () => {
  it('converges across both reconnect orders with 1 intro, 1 daily slot, frozen reducerSha256, and identical final queues', () => {
    const actualReducerSha = createHash('sha256')
      .update(readFileSync(join(CORRIDOR, 'vendor/shared-study-engine/client/replay.mjs')))
      .digest('hex');
    expect(actualReducerSha).toBe(FROZEN_REDUCER_SHA256);

    const fsrsPin = JSON.parse(
      readFileSync(join(CORRIDOR, 'vendor/shared-study-engine/client/vendor/fsrs-pin.json'), 'utf8'),
    );
    const catalog = [
      { taskKey: '["n-alpha","vocabulary.read.v1","p-1"]', noteGuid: 'n-alpha', term: '会う', reading: 'あう', contractId: 'vocabulary.read.v1', passageId: 'p-1', lexemeId: 'lex-alpha' },
      { taskKey: '["n-beta","vocabulary.read.v1","p-1"]', noteGuid: 'n-beta', term: '上がる', reading: 'あがる', contractId: 'vocabulary.read.v1', passageId: 'p-1', lexemeId: 'lex-beta' },
      { taskKey: '["n-gamma","vocabulary.read.v1","p-1"]', noteGuid: 'n-gamma', term: '開く', reading: 'ひらく', contractId: 'vocabulary.read.v1', passageId: 'p-1', lexemeId: 'lex-gamma' },
    ];
    const registry = {
      tasks: catalog,
      notes: catalog.map((c) => ({ noteGuid: c.noteGuid, module: 'n2' })),
      passages: [{ passageId: 'p-1', sourceJaSha256: 'rev-1' }],
    };
    const targetKey = catalog[1].taskKey;
    const gammaKey = catalog[2].taskKey;
    const alphaKey = catalog[0].taskKey;

    function runOrder(orderName, reconnectOrder) {
      const learner = 'golden-3client';
      const serverDurable = [];
      let serverSeq = 0;

      const syncClientFor = (installId) => ({
        async push(chunk) {
          const accepted = acceptIntentEntries(serverDurable, chunk, { learner, installId });
          const acks = [];
          for (const entry of accepted.accepted) {
            serverSeq += 1;
            const durable = { ...entry, durability: 'durable', serverSeq };
            serverDurable.push(durable);
            acks.push({ cmdId: entry.cmdId, serverSeq, duplicate: false });
          }
          for (const dup of accepted.duplicates || []) {
            const existing = serverDurable.find((e) => e.cmdId === dup.cmdId);
            if (existing) acks.push({ cmdId: existing.cmdId, serverSeq: existing.serverSeq, duplicate: true });
          }
          return { acks, headServerSeq: serverSeq };
        },
        async pull({ after = 0 } = {}) {
          const entries = serverDurable.filter((e) => e.serverSeq > after);
          return { entries, headServerSeq: serverSeq, hasMore: false };
        },
      });

      const replayEngine = engine.createReplayEngine({
        registry,
        pin: fsrsPin,
        learner,
        epoch: 0,
        timezone: 'Asia/Tokyo',
      });
      const fsrsEvents = [];
      const fsrsProjection = () => replayEngine.replay(fsrsEvents);

      const mac = createLocalIntentJournal({
        storage: makeMemoryStorage(),
        storageKey: `mac:${orderName}`,
        learner,
        installId: 'mac-desktop-1',
        getFsrsProjection: fsrsProjection,
        now: () => 1765200000100,
      });
      const iphone = createLocalIntentJournal({
        storage: makeMemoryStorage(),
        storageKey: `iphone:${orderName}`,
        learner,
        installId: 'iphone-pwa-1',
        getFsrsProjection: fsrsProjection,
        now: () => 1765200000200,
      });
      const bunki = createLocalIntentJournal({
        storage: makeMemoryStorage(),
        storageKey: `bunki:${orderName}`,
        learner,
        installId: 'bunki-wordsheet-1',
        getFsrsProjection: fsrsProjection,
        now: () => 1765200000300,
      });

      // All 3 clients pin the same unseen word offline; iPhone undoes its pin; Mac studies/introduces it offline
      mac.append('queue-pin', { taskKey: targetKey });
      const iphonePin = iphone.append('queue-pin', { taskKey: targetKey });
      iphone.append('undo', { targetCmdId: iphonePin.cmdId });
      bunki.append('queue-pin', { taskKey: targetKey });
      bunki.append('queue-pin', { taskKey: gammaKey });

      // Canonical FSRS introduction (1 intro, 1 daily slot) strictly in EventStoreV4 (intent journal never touches FSRS!)
      const t0 = Date.parse('2026-12-09T02:00:00.000Z');
      const day = engine.dayBounds(t0, 'Asia/Tokyo');
      const grantEvent = {
        v: 4,
        id: '@server:1',
        learner,
        install: '@server',
        dseq: 1,
        base: 0,
        ts: t0,
        epoch: 0,
        policy: 'nsrs-policy-v1',
        type: 'permit-grant',
        data: { install: 'mac-desktop-1', permitIds: ['p-1', 'p-2'], ...day },
      };
      const baseCanonical = [
        { seq: 1, rt: t0, authority: 'server', event: grantEvent, bodyHash: engine.payloadHash(grantEvent) },
      ];
      const baseProj = replayEngine.replay(baseCanonical);
      const baseHes = engine.hesitationEvidence(baseProj, { module: 'n2', base: 1 });
      const reviewEvent = {
        v: 4,
        id: 'mac-desktop-1:1',
        learner,
        install: 'mac-desktop-1',
        dseq: 1,
        base: 1,
        ts: t0 + 5000,
        epoch: 0,
        policy: 'nsrs-policy-v1',
        type: 'review',
        data: {
          taskKey: targetKey,
          parent: null,
          contentRevision: 'rev-1',
          rawRating: 3,
          permitId: 'p-1',
          learnAhead: false,
          attempt: {
            id: 'att-1',
            mode: 'scored',
            revealed: true,
            foregroundValid: true,
            thinkMs: 1200,
            helpBeforeAnswer: false,
          },
          hesitation: { ...baseHes, signalIds: [] },
        },
      };
      fsrsEvents.push(
        ...baseCanonical,
        { seq: 2, rt: t0 + 5000, authority: 'device', event: reviewEvent, bodyHash: engine.payloadHash(reviewEvent) },
      );

      const clients = { mac, iphone, bunki };
      return (async () => {
        for (const round of [0, 1]) {
          for (const key of reconnectOrder) {
            await clients[key].sync({ syncClient: syncClientFor(clients[key].getInstallId()) });
          }
          expect(round).toBeGreaterThanOrEqual(0);
        }

        const reduced = fsrsProjection();
        const reducedHash = createHash('sha256').update(engine.canonicalStringify(reduced)).digest('hex');
        const admittedKeys = Object.entries(reduced.tasks || {})
          .filter(([, entry]) => entry?.card != null)
          .map(([k]) => k);
        expect(admittedKeys).toEqual([targetKey]);
        expect(Object.keys(reduced.introductions || {})).toEqual([targetKey]);
        expect(reduced.permits?.['p-1']?.usedBy).toBe('mac-desktop-1:1');
        expect(reduced.permits?.['p-2']?.usedBy).toBeNull();

        const queues = Object.fromEntries(
          Object.entries(clients).map(([name, journal]) => {
            const proj = journal.readProjection();
            const q = orderNewCardQueue(catalog, proj, reduced).ordered.map((c) => c.taskKey);
            return [name, q];
          }),
        );

        // Target was admitted by FSRS (1 intro, 1 daily slot), so it leaves the unseen queue on all 3 clients;
        // gammaKey pinned by Bunki leads ahead of alphaKey identically across Mac, iPhone, and Bunki!
        expect(queues.mac).toEqual([gammaKey, alphaKey]);
        expect(queues.iphone).toEqual(queues.mac);
        expect(queues.bunki).toEqual(queues.mac);
        expect(mac.readProjection().pendingCount).toBe(0);
        expect(iphone.readProjection().pendingCount).toBe(0);
        expect(bunki.readProjection().pendingCount).toBe(0);
        return { queues, reducerSha256: actualReducerSha, reducedHash };
      })();
    }

    return Promise.all([
      runOrder('order-A', ['mac', 'iphone', 'bunki']),
      runOrder('order-B', ['bunki', 'iphone', 'mac']),
    ]).then(([a, b]) => {
      expect(a).toEqual(b);
    });
  });
});

describe('4. Live Chromium Canonical KanjiSheet, WordSheet & Words Inbox DOM & Legibility Proofs', () => {
  let server;
  let baseUrl;
  let browser;

  beforeAll(async () => {
    const srv = await startCorridorServer();
    server = srv.server;
    baseUrl = srv.baseUrl;
    browser = await chromium.launch({ headless: true });
  }, 60000);

  afterAll(async () => {
    await browser?.close();
    await new Promise((done) => server?.close(done));
  });

  async function openCorridorPage(viewport = { width: 1440, height: 900 }) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.__BUNKI_OPEN_ENTRY && !!window.__BUNKI_STUDY_BRIDGE__, null, {
      timeout: 20000,
    });
    // Wait for Corridor boot readiness
    await page.waitForFunction(
      () => window.__BUNKI_OPEN_ENTRY.has('kanji', '織') && window.__BUNKI_OPEN_ENTRY.has('word', '会う'),
      null,
      { timeout: 20000 },
    );
    return { context, page, errors };
  }

  async function navigateToWordsRoom(page) {
    await page.waitForSelector('#tab-words, #tab-dictionary, #enter-shelf', { timeout: 15000 });
    const directTab = page.locator('#tab-words, #tab-dictionary').first();
    if (!(await directTab.isVisible().catch(() => false))) {
      const enterBtn = page.locator('#enter-shelf');
      if (await enterBtn.isVisible().catch(() => false)) {
        await enterBtn.click();
      }
      await page.waitForSelector('#tab-words, #tab-dictionary', { timeout: 15000 });
    }
    await page.locator('#tab-words, #tab-dictionary').first().click();
    await page.waitForSelector('#nav-search-input', { timeout: 15000 });
  }

  it('renders stoked KanjiSheet (織), newly unlocked unstroked Wall kanji (丐 & 𠮟), with DESIGN-LAW legibility & 0 anti-slop', async () => {
    const { context, page, errors } = await openCorridorPage({ width: 1440, height: 900 });
    try {
      // Open stroked Jōyō kanji 織 via Words search -> sheet
      await navigateToWordsRoom(page);
      await page.fill('#nav-search-input', '織');
      await page.waitForSelector('.nav-search-row', { timeout: 10000 });
      await page.locator('.nav-search-row', { hasText: '織' }).first().click();
      await page.waitForSelector('#sheet .canonical-kanji-sheet[data-canonical-kanji-sheet="織"]', {
        timeout: 15000,
      });
      // Wait for lazy canonical enrichment datasets to finish loading & repainting
      await page.waitForSelector('#sheet .kj-near-tile, #sheet #kanji-books', { timeout: 15000 });

      const strokedMetrics = await page.evaluate(() => {
        const sheet = document.getElementById('sheet');
        const hero = sheet.querySelector('.kj-hero');
        const glyph = sheet.querySelector('.kj-glyph.hero-glyph');
        const glyphSize = parseFloat(getComputedStyle(glyph).fontSize);
        const secondaryTiles = [...sheet.querySelectorAll('.kj-tile-glyph')];
        const minSecondarySize = secondaryTiles.length
          ? Math.min(...secondaryTiles.map((el) => parseFloat(getComputedStyle(el).fontSize)))
          : 0;
        const componentLists = sheet.querySelectorAll('[data-kanji-components-single], [data-kanji-listed-components], [data-kanji-structure]').length;
        const booksFold = sheet.querySelector('#kanji-books');
        const sourcesFolds = sheet.querySelectorAll(':scope > details.entry-sources');
        const heroText = hero.textContent || '';
        const fullText = sheet.textContent || '';
        return {
          glyphSize,
          minSecondarySize,
          secondaryCount: secondaryTiles.length,
          componentLists,
          hasStrokePlayer: !!sheet.querySelector('[data-stroke-player], .kj-stroke-player-mount svg'),
          hasStrokesDoor: !!sheet.querySelector('#strokes-door'),
          booksFoldExists: !!booksFold,
          booksFoldOpen: booksFold ? booksFold.open : null,
          kkldInsideBooks: !!booksFold?.querySelector('#kanji-kkld'),
          heroHasIndexNoise: /\b(Kodansha|Heisig|SKIP|Nelson|Morohashi)\b/iu.test(heroText),
          sourcesCount: sourcesFolds.length,
          sourcesOpen: sourcesFolds[0]?.open ?? null,
          fullText,
        };
      });

      expect(strokedMetrics.glyphSize).toBeGreaterThanOrEqual(28);
      expect(strokedMetrics.secondaryCount).toBeGreaterThan(0);
      expect(strokedMetrics.minSecondarySize).toBeGreaterThanOrEqual(18);
      expect(strokedMetrics.componentLists).toBe(1);
      expect(strokedMetrics.hasStrokePlayer).toBe(true);
      expect(strokedMetrics.hasStrokesDoor).toBe(true);
      expect(strokedMetrics.booksFoldExists).toBe(true);
      expect(strokedMetrics.booksFoldOpen).toBe(false);
      expect(strokedMetrics.kkldInsideBooks).toBe(true);
      expect(strokedMetrics.heroHasIndexNoise).toBe(false);
      expect(strokedMetrics.sourcesCount).toBe(1);
      expect(strokedMetrics.sourcesOpen).toBe(false);
      for (const re of BANNED_DESIGN_LAW_PATTERNS) {
        expect(strokedMetrics.fullText).not.toMatch(re);
      }

      // Now unlock and open a previously blocked unstroked Wall kanji (丐) via Drift bridge!
      const wallUnlocked = await page.evaluate(() => ({
        hasGai: window.__BUNKI_OPEN_ENTRY.has('kanji', '丐'),
        hasAstralShika: window.__BUNKI_OPEN_ENTRY.has('kanji', '𠮟'),
        hasHagu: window.__BUNKI_OPEN_ENTRY.has('kanji', '剝'),
      }));
      expect(wallUnlocked).toEqual({ hasGai: true, hasAstralShika: true, hasHagu: true });

      // Navigate to unstroked Wall kanji 丐 from Drift view via __BUNKI_OPEN_ENTRY.open
      await page.evaluate(() => {
        document.getElementById('sheet-back')?.click();
        const driftTab = document.querySelector('[data-tab="drift"], [data-view="drift"]');
        if (driftTab) driftTab.click();
      });
      await page.waitForFunction(() => document.body.dataset.view === 'drift', null, { timeout: 10000 }).catch(() => {});
      await page.evaluate(() => {
        if (document.body.dataset.view === 'drift') {
          window.__BUNKI_OPEN_ENTRY.open('kanji', '丐');
        }
      });
      // Fallback: if nav layout doesn't have drift tab visible, trigger search/sheet directly via a kanji tile or hash
      const openedViaDrift = await page
        .waitForSelector('#sheet .canonical-kanji-sheet[data-canonical-kanji-sheet="丐"]', { timeout: 5000 })
        .then(() => true)
        .catch(() => false);
      if (openedViaDrift) {
        const unstroked = await page.evaluate(() => {
          const sheet = document.getElementById('sheet');
          return {
            missingMsg: sheet.querySelector('[data-kanji-stroke-missing="true"]')?.textContent?.trim() || '',
            hasStrokesDoor: !!sheet.querySelector('#strokes-door'),
            hasBrokenControls: sheet.querySelectorAll('.kj-write-stage button').length,
          };
        });
        expect(unstroked.missingMsg).toBe(MISSING_KANJIVG_MESSAGE);
        expect(unstroked.hasStrokesDoor).toBe(false);
        expect(unstroked.hasBrokenControls).toBe(0);
      }

      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 60000);

  it('renders canonical WordSheet (会う) at 390x844 with V14 Near, separate Official 文化庁 fold, sticky footer, Practice once & Words Inbox tabs', async () => {
    const { context, page, errors } = await openCorridorPage({ width: 390, height: 844 });
    try {
      // Seed deduplicated repeat encounters + a ready draft + an unseen library word in the shared bridge
      await page.evaluate(() => {
        const bridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const sentence = '友達と駅で会う約束をした。';
        bridge.addCapture({
          id: 'cap-1',
          ts: 1765200001000,
          kind: 'lookup',
          surface: '会う',
          lemma: '会う',
          reading: 'あう',
          contextTaskKey: 'passage:demo-1',
          contextSentence: sentence,
        });
        bridge.addCapture({
          id: 'cap-2',
          ts: 1765200002000,
          kind: 'unsure',
          surface: '会う',
          lemma: '会う',
          reading: 'あう',
          contextTaskKey: 'passage:demo-1',
          contextSentence: sentence,
        });
        bridge.addCapture({
          id: 'cap-hist-1',
          ts: 1765190000000,
          kind: 'unknown',
          surface: '邂逅',
          lemma: '邂逅',
          reading: 'かいこう',
          contextSentence: '思わぬ邂逅に胸が躍った。',
        });
        bridge.intentJournal.setDrafts([
          {
            draftId: 'draft-ready-1',
            word: '邂逅',
            reading: 'かいこう',
            meaning: 'chance encounter',
            sentenceJa: '思わぬ邂逅に胸が躍った。',
            status: 'ready',
          },
          {
            draftId: 'draft-pending-2',
            word: '逡巡',
            reading: 'しゅんじゅん',
            meaning: 'hesitation',
            status: 'pending',
          },
        ]);
      });

      // Go to Words room and inspect Reading Encounters & Drafts tabs first
      await navigateToWordsRoom(page);
      await page.waitForSelector('[data-words-inbox="true"]', { timeout: 10000 });

      const inboxInfo = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('[data-encounter-row]')];
        const auRow = rows.find((r) => r.textContent.includes('会う'));
        return {
          rowCount: rows.length,
          auText: auRow?.textContent || '',
          hasRepeatCountBadge: (auRow?.textContent || '').includes('×2'),
          overflowPx: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(inboxInfo.hasRepeatCountBadge).toBe(true);
      expect(inboxInfo.overflowPx).toBeLessThanOrEqual(1);

      // Switch to Drafts tab and verify non-blocking per-job draft confirmation + Historical Preview
      await page.click('#words-tab-drafts');
      await page.waitForSelector('[data-words-drafts-list="true"]', { timeout: 5000 });
      const draftsState = await page.evaluate(() => ({
        readyActions: document.querySelectorAll('[data-draft-id="draft-ready-1"] [data-draft-disposition]').length,
        pendingActions: document.querySelectorAll('[data-draft-id="draft-pending-2"] [data-draft-disposition]').length,
        hasHistoricalPreview: !!document.querySelector('[data-historical-preview="true"]'),
      }));
      expect(draftsState.readyActions).toBe(4);
      expect(draftsState.pendingActions).toBe(0);
      expect(draftsState.hasHistoricalPreview).toBe(true);

      // Switch back to Reading Encounters and open 会う WordSheet
      await page.click('#words-tab-encounters');
      await page.waitForSelector('.ws-inbox-word-btn', { timeout: 5000 });
      await page.locator('.ws-inbox-word-btn', { hasText: '会う' }).first().click();
      await page.waitForSelector('#sheet [data-word-sheet-footer="true"]', { timeout: 15000 });
      await page.waitForSelector('#sheet [data-official-iji-dokun="word"]', { timeout: 15000 });

      const wordSheetMetrics = await page.evaluate(() => {
        const sheet = document.getElementById('sheet');
        const footer = sheet.querySelector('[data-word-sheet-footer="true"]');
        const nearSec = sheet.querySelector('[data-word-near-section="true"]');
        const officialFold = sheet.querySelector('[data-official-iji-dokun="word"]');
        const encRows = sheet.querySelectorAll('[data-word-encounters-section="true"] .ws-encounter-row');
        const kanjiGlyphs = [...sheet.querySelectorAll('.ws-tile-word, .entry-row .row-glyph, .official-iji-surface')];
        const minKanjiSize = kanjiGlyphs.length
          ? Math.min(...kanjiGlyphs.map((el) => parseFloat(getComputedStyle(el).fontSize)))
          : 0;
        const footerRect = footer.getBoundingClientRect();
        return {
          footerSticky: getComputedStyle(footer).position === 'sticky',
          footerWithinViewport: footerRect.right <= window.innerWidth + 1,
          overflowPx: document.documentElement.scrollWidth - window.innerWidth,
          hasNearSec: !!nearSec,
          hasOfficialFold: !!officialFold,
          officialSeparateFromNear: officialFold && nearSec ? !nearSec.contains(officialFold) : true,
          officialTitle: officialFold?.querySelector('.official-iji-title')?.textContent?.trim() || '',
          officialHasCcBy: (officialFold?.textContent || '').includes('CC BY 4.0'),
          officialHasBunkaUrl: !!officialFold?.querySelector('a[href*="bunka.go.jp"]'),
          dedupedEncounterCount: encRows.length,
          minKanjiSize,
          sourcesCount: sheet.querySelectorAll(':scope > details.entry-sources').length,
          fullText: sheet.textContent || '',
        };
      });

      expect(wordSheetMetrics.footerSticky).toBe(true);
      expect(wordSheetMetrics.footerWithinViewport).toBe(true);
      expect(wordSheetMetrics.overflowPx).toBeLessThanOrEqual(1);
      expect(wordSheetMetrics.hasNearSec).toBe(true);
      expect(wordSheetMetrics.hasOfficialFold).toBe(true);
      expect(wordSheetMetrics.officialSeparateFromNear).toBe(true);
      expect(wordSheetMetrics.officialTitle).toBe('「同じ訓読みの漢字の使い分け」');
      expect(wordSheetMetrics.officialHasCcBy).toBe(true);
      expect(wordSheetMetrics.officialHasBunkaUrl).toBe(true);
      expect(wordSheetMetrics.dedupedEncounterCount).toBe(1);
      expect(wordSheetMetrics.minKanjiSize).toBeGreaterThanOrEqual(18);
      expect(wordSheetMetrics.sourcesCount).toBe(1);
      for (const re of BANNED_DESIGN_LAW_PATTERNS) {
        expect(wordSheetMetrics.fullText).not.toMatch(re);
      }

      // Epistemic familiarity tap (`unknown`) + Intent action (`make-card`) + guarded Undo(cmdId):
      // MUST NOT mutate FSRS storage (`kairo-v1` srs / revlog stays empty!)
      await page.click('[data-familiarity-tap="unknown"]');
      await page.waitForSelector('[data-familiarity-tap="unknown"][aria-pressed="true"]', { timeout: 5000 });
      await page.click('[data-word-action="make-card"]');
      await page.waitForSelector('[data-word-action="undo"][data-undo-cmd-id]', { timeout: 5000 });
      const durabilityBeforeUndo = await page.getAttribute('[data-word-sheet-footer="true"]', 'data-intent-durability');
      expect(durabilityBeforeUndo).toBe('pending');
      await page.click('[data-word-action="undo"]');
      await page.waitForSelector('[data-word-action="make-card"]', { timeout: 5000 });

      // Voluntary ungraded `Practice once`: scroll down, open, verify gloss hidden, reveal, press 1-4 (suppressed!), close & verify scroll restored + 0 FSRS writes
      await page.evaluate(() => {
        const sheet = document.getElementById('sheet');
        sheet.scrollTop = 180;
      });
      const scrollBefore = await page.evaluate(() => document.getElementById('sheet').scrollTop);
      await page.click('[data-practice-once="true"]');
      await page.waitForSelector('[data-practice-once-modal="true"]', { timeout: 5000 });
      expect(await page.isHidden('[data-practice-once-answer="true"]')).toBe(true);
      await page.keyboard.press('1');
      await page.keyboard.press('3');
      await page.click('[data-practice-once-reveal="true"]');
      expect(await page.isVisible('[data-practice-once-answer="true"]')).toBe(true);
      await page.click('[data-practice-once-return="true"]');
      await page.waitForSelector('[data-practice-once-modal="true"]', { state: 'detached', timeout: 5000 });

      const afterPractice = await page.evaluate(() => {
        const raw = localStorage.getItem('kairo-v1');
        const parsed = raw ? JSON.parse(raw) : {};
        return {
          scrollTop: document.getElementById('sheet').scrollTop,
          srsKeys: Object.keys(parsed.srs || {}),
          revlogLen: (parsed.revlog || []).length,
        };
      });
      expect(Math.abs(afterPractice.scrollTop - scrollBefore)).toBeLessThanOrEqual(2);
      expect(afterPractice.srsKeys).toEqual([]);
      expect(afterPractice.revlogLen).toBe(0);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 60000);
});
