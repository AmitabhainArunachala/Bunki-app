/* global Event, caches, document, getComputedStyle, localStorage, navigator, process, structuredClone, window */
/**
 * PR-7 Canonical KanjiSheet & WordSheet, 5,477 Wall Kanji Unlock,
 * Strict V14 Joined Judge, Genuine 3-Client Replica/Intent Golden Parity,
 * Packaged Standalone & Offline PWA Launch, & Learner Journey Quarantine Retirement Suite.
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
import { fileURLToPath, pathToFileURL } from 'node:url';

import { chromium } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildCorridorModules } from '../scripts/build-reading-module.mjs';

import {
  buildWallKanjiRecord,
  isWallOrCatalogKanji,
} from '../prototypes/corridor/modules/kanji-sheet.mjs';
import { lookupOfficialIjiDokun } from '../prototypes/corridor/modules/lexical-relations.mjs';
import { MISSING_KANJIVG_MESSAGE } from '../prototypes/corridor/modules/stroke-player.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');
const CORRIDOR = join(REPO, 'prototypes/corridor');
const DATA = join(CORRIDOR, 'data');

const FROZEN_REDUCER_SHA256 =
  '642ca6b6759de4cb137b3041670dab5457ad7d600603c58136bd923d14008686';
const PINNED_V14_WORD_EDGES_SHA256 =
  '1ac3716a0b2262c5113168c419387ef9bfe8b74b47e46eac6b54dfc83750f7d1';
const PINNED_V14_KANJI_EDGES_SHA256 =
  'c1839bc3fc38810ff61c79e532b330a90ede1d52a9f767992180e5a3ca6500c5';
const PINNED_IJI_BY_WORD_READING_SHA256 =
  'f3e5ec133ed12fe0c84bc11efce9ff502c51b38d74a46043c6f8c90107493028';

const BANNED_DESIGN_LAW_PATTERNS = [
  /preview\s*\[new\]/iu,
  /\bkvg:/u,
  /\bkanjivg-[0-9a-f]/iu,
  /\bexample-shard-/iu,
  /\bkanjidic2:/iu,
  /this app is not responsible for/iu,
  /for informational purposes only/iu,
  /makes no srs writes/iu,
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

const THREE_CLIENT_HARNESS_HTML = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>PR-7 3-Client Integration Harness</title></head>
<body>
  <div id="bunki-stage"></div>
  <script type="module">
    import {
      createReplayEngine,
      createFreshStore,
      createMemoryAdapter,
      createReplicaBackend,
      canonicalStringify,
      payloadHash,
      validateEvent,
      dayBounds,
    } from '/vendor/shared-study-engine/client/engine.mjs';
    import {
      acceptIntentEntries,
      createLocalIntentJournal,
      orderNewCardQueue,
    } from '/vendor/shared-study-engine/client/player/intent-journal.mjs';
    import { wordActionEligibility } from '/vendor/shared-study-engine/client/player/reading-encounters.mjs';
    import { renderStickyWordFooter } from '/modules/word-sheet.mjs';

    const fsrsPin = await fetch('/vendor/shared-study-engine/client/vendor/fsrs-pin.json').then((r) => r.json());

    function makeMemoryStorage() {
      const map = new Map();
      return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => { map.set(k, String(v)); },
        removeItem: (k) => { map.delete(k); },
      };
    }

    async function sha256Hex(text) {
      const bytes = new TextEncoder().encode(text);
      const buf = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }

    window.__RUN_THREE_CLIENT_GOLDEN__ = async function runThreeClientGolden(orderName, reconnectOrder) {
      const learner = 'golden-3client';
      const t0 = Date.parse('2026-12-09T02:00:00.000Z');
      const alphaKey = JSON.stringify(['n-alpha', 'vocabulary.read.v1', 'p-1']);
      const targetKey = JSON.stringify(['n-beta', 'vocabulary.read.v1', 'p-1']);
      const gammaKey = JSON.stringify(['n-gamma', 'vocabulary.read.v1', 'p-1']);

      const catalog = [
        {
          taskKey: alphaKey, noteGuid: 'n-alpha', contractId: 'vocabulary.read.v1', passageId: 'p-1',
          module: 'n2', player: { deckId: 'n2' }, contentRevision: 'rev-1', translationVerified: true,
          term: '会う', form: '会う', reading: 'あう', meaning: 'to meet',
          ja: '友達と駅で会う。', en: 'Meet a friend at the station.',
        },
        {
          taskKey: targetKey, noteGuid: 'n-beta', contractId: 'vocabulary.read.v1', passageId: 'p-1',
          module: 'n2', player: { deckId: 'n2' }, contentRevision: 'rev-1', translationVerified: true,
          term: '上がる', form: '上がる', reading: 'あがる', meaning: 'to rise',
          ja: '気温が上がる。', en: 'The temperature rises.',
        },
        {
          taskKey: gammaKey, noteGuid: 'n-gamma', contractId: 'vocabulary.read.v1', passageId: 'p-1',
          module: 'n2', player: { deckId: 'n2' }, contentRevision: 'rev-1', translationVerified: true,
          term: '開く', form: '開く', reading: 'ひらく', meaning: 'to open',
          ja: '窓を開く。', en: 'Open the window.',
        },
      ];
      const registry = {
        tasks: catalog,
        notes: catalog.map((c) => ({ noteGuid: c.noteGuid, module: c.module })),
        passages: [{ passageId: 'p-1', sourceJaSha256: 'rev-1' }],
      };

      // Shared canonical FSRS server + shared durable Intent Journal server
      const serverCanonical = [];
      let fsrsSeq = 0;
      const pushCanonicalServer = (event, authority = 'server') => {
        if (serverCanonical.some((row) => row.event.id === event.id)) return;
        fsrsSeq += 1;
        serverCanonical.push({ seq: fsrsSeq, rt: event.ts, authority, event, bodyHash: payloadHash(event) });
      };
      pushCanonicalServer({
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
        data: { install: 'mac-desktop-1', permitIds: ['p-1', 'p-2'], ...dayBounds(t0, 'Asia/Tokyo') },
      }, 'server');

      const serverIntents = [];
      let intentSeq = 0;
      const intentSyncClientFor = (installId) => ({
        async push(chunk) {
          const accepted = acceptIntentEntries(serverIntents, chunk, { learner, installId });
          const acks = [];
          for (const entry of accepted.accepted) {
            intentSeq += 1;
            const durable = { ...entry, durability: 'durable', serverSeq: intentSeq };
            serverIntents.push(durable);
            acks.push({ cmdId: entry.cmdId, serverSeq: intentSeq, duplicate: false });
          }
          for (const dup of accepted.duplicates || []) {
            const existing = serverIntents.find((e) => e.cmdId === dup.cmdId);
            if (existing) acks.push({ cmdId: existing.cmdId, serverSeq: existing.serverSeq, duplicate: true });
          }
          return { acks, headServerSeq: intentSeq };
        },
        async pull({ after = 0 } = {}) {
          return {
            entries: serverIntents.filter((e) => e.serverSeq > after),
            headServerSeq: intentSeq,
            hasMore: false,
          };
        },
      });

      // Create 3 genuinely independent client replicas (separate adapters, stores, replay engines, backends & journals)
      async function makeClient(name, installId, clockOffsetMs) {
        let uuidSeq = 0;
        const clientNow = () => t0 + clockOffsetMs;
        const replayEngine = createReplayEngine({
          registry, pin: fsrsPin, learner, epoch: 0, timezone: 'Asia/Tokyo',
        });
        const store = await createFreshStore({
          adapter: createMemoryAdapter(),
          environment: 'qa',
          learner,
          newInstallationId: () => installId,
          now: clientNow,
          codec: { canonicalStringify, payloadHash, validateEvent },
          materialize: ({ canonical, ...options }) => replayEngine.replay(canonical, options),
        });
        await store.reconcile({ events: [...serverCanonical], head: fsrsSeq });

        let backend = null;
        const journal = createLocalIntentJournal({
          storage: makeMemoryStorage(),
          storageKey: name + ':' + orderName,
          learner,
          installId,
          getFsrsProjection: () => backend?.readProjection?.() || null,
          now: clientNow,
        });
        backend = await createReplicaBackend({
          store,
          engine: replayEngine,
          catalog,
          getIntentProjection: () => journal.readProjection(),
          now: clientNow,
          uuid: () => installId + '-uuid-' + ++uuidSeq,
        });
        await backend.refresh();
        return { name, installId, store, backend, journal };
      }

      const mac = await makeClient('mac', 'mac-desktop-1', 1000);
      const iphone = await makeClient('iphone', 'iphone-pwa-1', 2000);
      const bunki = await makeClient('bunki', 'bunki-wordsheet-1', 3000);

      // --- OFFLINE PHASE ---
      // 1. Mac pins targetKey AND studies/introduces targetKey offline through its genuine replica-backend!
      mac.journal.append('queue-pin', { taskKey: targetKey });
      const attempt = mac.backend.snapshotAttempt(targetKey);
      const reviewCmd = mac.backend.reviewIntent({ ...attempt, revealed: true, foregroundValid: true }, 3, 1200);
      const submitRes = await mac.backend.submitCommand(reviewCmd);
      if (!submitRes?.persisted) throw new Error('mac offline review submit failed: ' + JSON.stringify(submitRes));

      // 2. iPhone pins targetKey AND undoes its own pin offline!
      const iphonePin = iphone.journal.append('queue-pin', { taskKey: targetKey });
      iphone.journal.append('undo', { targetCmdId: iphonePin.cmdId });

      // 3. Bunki drives its REAL canonical word-sheet.mjs sticky footer DOM actions offline!
      const stage = document.getElementById('bunki-stage');
      const clickBunkiStudyNext = (entry) => {
        stage.innerHTML = '';
        const footer = renderStickyWordFooter(
          document,
          {
            surface: entry.term,
            lemma: entry.term,
            reading: entry.reading,
            gloss: entry.meaning,
            targetTaskKey: entry.taskKey,
            intentProjection: bunki.journal.readProjection(),
            fsrsProjection: bunki.backend.readProjection(),
            catalog,
          },
          {
            wordActionEligibility,
            onIntentAction: (action) => {
              if (action.type === 'queue-pin' && action.taskKey) {
                bunki.journal.append('queue-pin', { taskKey: action.taskKey });
              }
            },
          },
        );
        stage.append(footer);
        const btn = footer.querySelector('[data-word-action="study-next"]');
        if (!btn) throw new Error('Bunki canonical WordSheet sticky footer missing study-next for ' + entry.term);
        btn.click();
      };
      clickBunkiStudyNext(catalog[1]); // 上がる (targetKey)
      clickBunkiStudyNext(catalog[2]); // 開く (gammaKey)
      stage.innerHTML = '';

      // --- RECONNECT PHASE (two rounds so every client pushes & pulls both FSRS and Intent Journal) ---
      const clients = { mac, iphone, bunki };
      for (let round = 0; round < 2; round += 1) {
        for (const key of reconnectOrder) {
          const c = clients[key];
          const state = await c.store.readState();
          const localRows = Object.values(state.local || {}).sort((a, b) => (a.event.dseq || 0) - (b.event.dseq || 0));
          for (const row of localRows) {
            pushCanonicalServer(row.event, 'device');
          }
          await c.store.reconcile({ events: [...serverCanonical], head: fsrsSeq });
          await c.backend.refresh();
          await c.journal.sync({ syncClient: intentSyncClientFor(c.installId) });
          await c.backend.refresh();
        }
      }

      const summary = {};
      for (const [name, c] of Object.entries(clients)) {
        const fsrsProj = c.backend.readProjection();
        const intentProj = c.journal.readProjection();
        const admittedKeys = Object.entries(fsrsProj.tasks || {})
          .filter(([, entry]) => entry?.card != null)
          .map(([k]) => k);
        const orderedQueue = orderNewCardQueue(catalog, intentProj, fsrsProj).ordered.map((x) => x.taskKey);
        const backendQueue = c.backend.queue().newCards?.map((x) => x.taskKey) || orderedQueue;
        const projectionSha256 = await sha256Hex(canonicalStringify(fsrsProj));
        const storeState = await c.store.readState();
        summary[name] = {
          admittedKeys,
          introductionKeys: Object.keys(fsrsProj.introductions || {}),
          permit1UsedBy: fsrsProj.permits?.['p-1']?.usedBy || null,
          permit2UsedBy: fsrsProj.permits?.['p-2']?.usedBy ?? null,
          orderedQueue,
          backendQueue,
          pendingIntents: intentProj.pendingCount,
          pendingLocalEvents: Object.keys(storeState.local || {}).length,
          projectionSha256,
        };
        c.backend.dispose();
      }
      return { alphaKey, targetKey, gammaKey, summary };
    };
  </script>
</body>
</html>`;

function startCorridorServer(rootDir = CORRIDOR, { useCompiledModules = true } = {}) {
  const compiled = useCompiledModules
    ? new Map(buildCorridorModules(REPO).map((entry) => [entry.path.replace(/^\/+/, ''), entry.bytes]))
    : new Map();
  return new Promise((resolvePromise, reject) => {
    const server = createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (urlPath === '/__pr7_3client.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(THREE_CLIENT_HARNESS_HTML);
        return;
      }
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      if (useCompiledModules && rel === 'build-identity.json') {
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
      const fullPath = resolve(rootDir, rel);
      if (!fullPath.startsWith(rootDir) || !existsSync(fullPath)) {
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

describe('1. Strict CI V14 joined judge (`judge-v14-joined.mjs`) + negative tamper controls', () => {
  const judgePath = join(CORRIDOR, 'tools/judge-v14-joined.mjs');

  it('passes cleanly on committed repository data with exact V14 counts and pinned SHA-256 digests', () => {
    const out = execFileSync(process.execPath, [judgePath, '--json'], {
      cwd: REPO,
      encoding: 'utf8',
    });
    const report = JSON.parse(out);
    expect(report.ok).toBe(true);
    expect(report.exitCode).toBe(0);
    expect(report.checks.every((c) => c.ok)).toBe(true);
    expect(report.metrics.wordEdges).toBe(8273);
    expect(report.metrics.wordEdgesSha256).toBe(PINNED_V14_WORD_EDGES_SHA256);
    expect(report.metrics.kanjiEdges).toEqual({
      sameKun: 510,
      confused: 582,
      similarSound: 788,
      total: 1880,
      sha256: PINNED_V14_KANJI_EDGES_SHA256,
    });
    expect(report.metrics.ijiDokun.words).toBe(290);
    expect(report.metrics.ijiDokun.byWordReading).toBe(294);
    expect(report.metrics.ijiDokun.byWordReadingSha256).toBe(PINNED_IJI_BY_WORD_READING_SHA256);
  });

  it('exits non-zero (exit 2) on pool leak, dropped sky-sem edge, stripped attribution, AND count-preserving kanji/iji substitutions', () => {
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
      const expectFailExit2 = (dir) => {
        let code = 0;
        try {
          execFileSync(process.execPath, [judgePath, '--data', dir, '--json'], { stdio: 'pipe' });
        } catch (err) {
          code = err.status;
        }
        expect(code).toBe(2);
      };

      // Negative control A: leak meaningLinks into share_alike/near.json
      const dirLeak = copySubset('leak');
      const nearLeak = JSON.parse(readFileSync(join(dirLeak, 'share_alike/near.json'), 'utf8'));
      const firstKey = Object.keys(nearLeak.words)[0];
      nearLeak.words[firstKey].meaningLinks = [['x', 1, 'tamper']];
      writeFileSync(join(dirLeak, 'share_alike/near.json'), JSON.stringify(nearLeak));
      expectFailExit2(dirLeak);

      // Negative control B: drop sky-sem edges that participate in the V14 sky
      const dirDrop = copySubset('drop');
      const semDrop = JSON.parse(readFileSync(join(dirDrop, 'proprietary_safe/sky-sem.json'), 'utf8'));
      semDrop.sem = semDrop.sem.slice(50);
      writeFileSync(join(dirDrop, 'proprietary_safe/sky-sem.json'), JSON.stringify(semDrop));
      expectFailExit2(dirDrop);

      // Negative control C: strip noEndorsement from official iji-dokun
      const dirIji = copySubset('iji');
      const ijiTamper = JSON.parse(readFileSync(join(dirIji, 'gov_cc_by/iji-dokun/in-the-sky.json'), 'utf8'));
      delete ijiTamper.noEndorsement;
      writeFileSync(join(dirIji, 'gov_cc_by/iji-dokun/in-the-sky.json'), JSON.stringify(ijiTamper));
      expectFailExit2(dirIji);

      // Negative control D (count-preserving): mutate kanji edge 一 -> 人 to 一 -> 会
      const dirKanjiSub = copySubset('kanji-sub');
      const nearKanjiSub = JSON.parse(readFileSync(join(dirKanjiSub, 'share_alike/near.json'), 'utf8'));
      expect(nearKanjiSub.kanji['一'].sameKun[0][0]).toBe('人');
      nearKanjiSub.kanji['一'].sameKun[0][0] = '会';
      writeFileSync(join(dirKanjiSub, 'share_alike/near.json'), JSON.stringify(nearKanjiSub));
      expectFailExit2(dirKanjiSub);

      // Negative control E (count-preserving): reassign 会う|あう official record to 上がる|あがる
      const dirIjiSub = copySubset('iji-sub');
      const ijiSub = JSON.parse(readFileSync(join(dirIjiSub, 'gov_cc_by/iji-dokun/in-the-sky.json'), 'utf8'));
      expect(ijiSub.byWordReading['会う|あう']).toBeTruthy();
      expect(ijiSub.byWordReading['上がる|あがる']).toBeTruthy();
      ijiSub.byWordReading['会う|あう'] = structuredClone(ijiSub.byWordReading['上がる|あがる']);
      writeFileSync(join(dirIjiSub, 'gov_cc_by/iji-dokun/in-the-sky.json'), JSON.stringify(ijiSub));
      expectFailExit2(dirIjiSub);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('2. All 5,477 Wall kanji unlock, reading verification & fail-closed quarantine retirement', () => {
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

  it('deletes test/quarantine.json, passes verify-learner-journey-parity 14/14, and fails closed on PASS 0/0', () => {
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

    // Positive run of hardened scripts/ci/verify-quarantine.mjs
    const qOut = execFileSync(process.execPath, [join(REPO, 'scripts/ci/verify-quarantine.mjs')], {
      cwd: REPO,
      encoding: 'utf8',
    });
    expect(qOut).toContain('[quarantine:PASS]');

    // Negative controls: PASS 0/0 AND missing lj-14 MUST fail closed (exit non-zero)
    const tmp = mkdtempSync(join(tmpdir(), 'bunki-quarantine-neg-'));
    try {
      const zeroVerifier = join(tmp, 'zero-verifier.mjs');
      writeFileSync(
        zeroVerifier,
        `console.log(JSON.stringify({ total: 0, passed: 0, failed: 0, errored: 0, skipped: 0, results: [] }));\n`,
      );
      let zeroExit = 0;
      try {
        execFileSync(
          process.execPath,
          [join(REPO, 'scripts/ci/verify-quarantine.mjs'), '--verifier', zeroVerifier],
          { cwd: REPO, stdio: 'pipe' },
        );
      } catch (err) {
        zeroExit = err.status;
      }
      expect(zeroExit).not.toBe(0);

      const missingOneVerifier = join(tmp, 'missing-one-verifier.mjs');
      const thirteen = report.results.slice(0, 13);
      writeFileSync(
        missingOneVerifier,
        `console.log(${JSON.stringify(
          JSON.stringify({ total: 13, passed: 13, failed: 0, errored: 0, skipped: 0, results: thirteen }),
        )});\n`,
      );
      let missingExit = 0;
      try {
        execFileSync(
          process.execPath,
          [join(REPO, 'scripts/ci/verify-quarantine.mjs'), '--verifier', missingOneVerifier],
          { cwd: REPO, stdio: 'pipe' },
        );
      } catch (err) {
        missingExit = err.status;
      }
      expect(missingExit).not.toBe(0);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('3. Genuine 3-client replica-backend + canonical WordSheet sticky footer golden parity', () => {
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

  it('converges across Mac, iPhone, and Bunki canonical WordSheet DOM actions in both reconnect orders with frozen reducerSha256', async () => {
    const actualReducerSha = createHash('sha256')
      .update(readFileSync(join(CORRIDOR, 'vendor/shared-study-engine/client/replay.mjs')))
      .digest('hex');
    expect(actualReducerSha).toBe(FROZEN_REDUCER_SHA256);

    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    try {
      await page.goto(`${baseUrl}/__pr7_3client.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => typeof window.__RUN_THREE_CLIENT_GOLDEN__ === 'function', null, {
        timeout: 15000,
      });

      const orderA = await page.evaluate(() =>
        window.__RUN_THREE_CLIENT_GOLDEN__('order-A', ['mac', 'iphone', 'bunki']),
      );
      const orderB = await page.evaluate(() =>
        window.__RUN_THREE_CLIENT_GOLDEN__('order-B', ['bunki', 'iphone', 'mac']),
      );

      for (const run of [orderA, orderB]) {
        const expectedQueue = [run.gammaKey, run.alphaKey];
        const macSummary = run.summary.mac;
        for (const name of ['mac', 'iphone', 'bunki']) {
          const client = run.summary[name];
          expect(client.admittedKeys).toEqual([run.targetKey]);
          expect(client.introductionKeys).toEqual([run.targetKey]);
          expect(client.permit1UsedBy).toMatch(/^mac-desktop-1:/u);
          expect(client.permit2UsedBy).toBeNull();
          expect(client.orderedQueue).toEqual(expectedQueue);
          expect(client.backendQueue).toEqual(expectedQueue);
          expect(client.pendingIntents).toBe(0);
          expect(client.pendingLocalEvents).toBe(0);
          expect(client.projectionSha256).toBe(macSummary.projectionSha256);
        }
      }

      expect(orderA.summary.mac.projectionSha256).toBe(orderB.summary.mac.projectionSha256);
      expect(orderA.summary.bunki).toEqual(orderB.summary.bunki);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 60000);
});

describe('4. Live Chromium Canonical KanjiSheet, WordSheet, Drafts, Practice Once & Mobile Clearance Proofs', () => {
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

  it('cold-opens unstroked Wall kanji (丐) with enabled Save, renders 開 with Official 文化庁 fold & Books CSS & zero [new]/duplicate SVG, and preserves 職 structure + 戠→職 family edge', async () => {
    const { context, page, errors } = await openCorridorPage({ width: 1440, height: 900 });
    try {
      // 1. Cold-open unstroked Wall kanji 丐 directly from fresh drift view (MUST HARD-FAIL if unopened!)
      const wallUnlocked = await page.evaluate(() => ({
        view: document.body.dataset.view,
        hasGai: window.__BUNKI_OPEN_ENTRY.has('kanji', '丐'),
        hasAstralShika: window.__BUNKI_OPEN_ENTRY.has('kanji', '𠮟'),
        hasHagu: window.__BUNKI_OPEN_ENTRY.has('kanji', '剝'),
      }));
      expect(wallUnlocked).toEqual({ view: 'drift', hasGai: true, hasAstralShika: true, hasHagu: true });

      await page.evaluate(() => {
        window.__BUNKI_OPEN_ENTRY.open('kanji', '丐');
      });
      await page.waitForSelector('#sheet .canonical-kanji-sheet[data-canonical-kanji-sheet="丐"]', {
        timeout: 15000,
      });
      // Wait for async Wall/index lookup to resolve and enable #sheet-take Save button!
      await page.waitForFunction(() => {
        const takeBtn = document.getElementById('sheet-take');
        return Boolean(takeBtn && !takeBtn.disabled);
      }, null, { timeout: 15000 });

      const unstroked = await page.evaluate(() => {
        const sheet = document.getElementById('sheet');
        const glyph = sheet.querySelector('.kj-glyph.hero-glyph');
        return {
          glyphSize: parseFloat(getComputedStyle(glyph).fontSize),
          missingMsg: sheet.querySelector('[data-kanji-stroke-missing="true"]')?.textContent?.trim() || '',
          hasStrokesDoor: !!sheet.querySelector('#strokes-door'),
          brokenControls: sheet.querySelectorAll('.kj-write-stage button').length,
          saveBtnDisabled: document.getElementById('sheet-take')?.disabled ?? true,
        };
      });
      expect(unstroked.glyphSize).toBeGreaterThanOrEqual(28);
      expect(unstroked.missingMsg).toBe(MISSING_KANJIVG_MESSAGE);
      expect(unstroked.hasStrokesDoor).toBe(false);
      expect(unstroked.brokenControls).toBe(0);
      expect(unstroked.saveBtnDisabled).toBe(false);

      // 2. Open 職 directly from drift and verify restored component-occurrence inspector + curated 戠→職 family edge (0 dup lists!)
      await page.click('#sheet-back');
      await page.waitForFunction(() => document.body.dataset.view === 'drift', null, { timeout: 10000 });
      await page.evaluate(() => window.__BUNKI_OPEN_ENTRY.open('kanji', '職'));
      await page.waitForSelector('#sheet .canonical-kanji-sheet[data-canonical-kanji-sheet="職"]', {
        timeout: 15000,
      });
      await page.waitForSelector('#sheet [data-family-edge="戠:phonetic-component-of:職"]', { timeout: 15000 });

      const shokuMetrics = await page.evaluate(() => {
        const sheet = document.getElementById('sheet');
        const visibleFlatLists = [...sheet.querySelectorAll('[data-kanji-listed-components]')]
          .filter((el) => !el.hidden && getComputedStyle(el).display !== 'none').length;
        return {
          hasStructureInspector: !!sheet.querySelector('[data-kanji-structure]'),
          hasCuratedFamilyEdge: !!sheet.querySelector('[data-family-edge="戠:phonetic-component-of:職"]'),
          visibleFlatLists,
        };
      });
      expect(shokuMetrics.hasStructureInspector).toBe(true);
      expect(shokuMetrics.hasCuratedFamilyEdge).toBe(true);
      expect(shokuMetrics.visibleFlatLists).toBe(0);

      // 3. Open 開 via Words search and verify Official 文化庁 fold, single stroke player (no dup SVG),
      //    Books & Dictionaries CSS, zero [new] badge, and single collapsed Sources with full attribution!
      await page.click('#sheet-back');
      await navigateToWordsRoom(page);
      await page.fill('#nav-search-input', '開');
      await page.waitForSelector('.nav-search-row', { timeout: 10000 });
      await page.locator('.nav-search-row', { hasText: '開' }).first().click();
      await page.waitForSelector('#sheet .canonical-kanji-sheet[data-canonical-kanji-sheet="開"]', {
        timeout: 15000,
      });
      await page.waitForSelector('#sheet [data-official-iji-dokun="kanji"]', { timeout: 15000 });
      await page.waitForSelector('#sheet #kanji-books', { timeout: 15000 });

      const kaiMetrics = await page.evaluate(() => {
        const sheet = document.getElementById('sheet');
        const hero = sheet.querySelector('.kj-hero');
        const glyph = sheet.querySelector('.kj-glyph.hero-glyph');
        const glyphSize = parseFloat(getComputedStyle(glyph).fontSize);
        const secondaryTiles = [...sheet.querySelectorAll('.kj-tile-glyph, .official-iji-surface')];
        const minSecondarySize = secondaryTiles.length
          ? Math.min(...secondaryTiles.map((el) => parseFloat(getComputedStyle(el).fontSize)))
          : 0;
        const visibleComponentLists = [...sheet.querySelectorAll('[data-kanji-components-single], [data-kanji-listed-components]')]
          .filter((el) => !el.hidden && getComputedStyle(el).display !== 'none').length;
        const booksFold = sheet.querySelector('#kanji-books');
        const officialFold = sheet.querySelector('[data-official-iji-dokun="kanji"]');
        const nearSec = sheet.querySelector('[data-kanji-near-section="true"]');
        const sourcesFolds = sheet.querySelectorAll(':scope > details.entry-sources');
        const sourcesText = sourcesFolds[0]?.textContent || '';
        const strokesDoor = sheet.querySelector('#strokes-door');
        const newBadgeDoors = [...sheet.querySelectorAll('.lens-door, #kanji-world-door')].map((el) =>
          getComputedStyle(el, '::after').content,
        );
        const heroText = hero.textContent || '';
        const fullText = sheet.textContent || '';
        return {
          glyphSize,
          minSecondarySize,
          secondaryCount: secondaryTiles.length,
          visibleComponentLists,
          hasStrokePlayer: !!sheet.querySelector('[data-stroke-player], .kj-stroke-player-mount svg'),
          hasStrokesDoor: !!strokesDoor,
          strokesDoorSvgCount: strokesDoor ? strokesDoor.querySelectorAll('svg').length : -1,
          hasOfficialFold: !!officialFold,
          officialSeparateFromNear: officialFold && nearSec ? !nearSec.contains(officialFold) : true,
          officialLinkBtnCount: officialFold ? officialFold.querySelectorAll('.official-iji-link-btn').length : 0,
          officialHasNoInlineLegal: !(officialFold?.textContent || '').includes('CC BY 4.0'),
          booksFoldExists: !!booksFold,
          booksFoldOpen: booksFold ? booksFold.open : null,
          booksHasStyledDl: !!booksFold?.querySelector('.kj-books-dl'),
          booksHasStyledCode: !!booksFold?.querySelector('.kj-books-code'),
          kkldInsideBooks: !!booksFold?.querySelector('#kanji-kkld'),
          heroHasIndexNoise: /\b(Kodansha|Heisig|SKIP|Nelson|Morohashi)\b/iu.test(heroText),
          sourcesCount: sourcesFolds.length,
          sourcesOpen: sourcesFolds[0]?.open ?? null,
          sourcesHasCcBy: sourcesText.includes('CC BY 4.0'),
          sourcesHasBunkaUrl: sourcesText.includes('bunka.go.jp'),
          newBadgeDoors,
          fullText,
        };
      });

      expect(kaiMetrics.glyphSize).toBeGreaterThanOrEqual(28);
      expect(kaiMetrics.secondaryCount).toBeGreaterThan(0);
      expect(kaiMetrics.minSecondarySize).toBeGreaterThanOrEqual(18);
      expect(kaiMetrics.visibleComponentLists).toBe(1);
      expect(kaiMetrics.hasStrokePlayer).toBe(true);
      expect(kaiMetrics.hasStrokesDoor).toBe(true);
      expect(kaiMetrics.strokesDoorSvgCount).toBe(0);
      expect(kaiMetrics.hasOfficialFold).toBe(true);
      expect(kaiMetrics.officialSeparateFromNear).toBe(true);
      expect(kaiMetrics.officialLinkBtnCount).toBeGreaterThan(0);
      expect(kaiMetrics.officialHasNoInlineLegal).toBe(true);
      expect(kaiMetrics.booksFoldExists).toBe(true);
      expect(kaiMetrics.booksFoldOpen).toBe(false);
      expect(kaiMetrics.booksHasStyledDl).toBe(true);
      expect(kaiMetrics.booksHasStyledCode).toBe(true);
      expect(kaiMetrics.kkldInsideBooks).toBe(true);
      expect(kaiMetrics.heroHasIndexNoise).toBe(false);
      expect(kaiMetrics.sourcesCount).toBe(1);
      expect(kaiMetrics.sourcesOpen).toBe(false);
      expect(kaiMetrics.sourcesHasCcBy).toBe(true);
      expect(kaiMetrics.sourcesHasBunkaUrl).toBe(true);
      for (const content of kaiMetrics.newBadgeDoors) {
        expect(content).toBe('none');
      }
      for (const re of BANNED_DESIGN_LAW_PATTERNS) {
        expect(kaiMetrics.fullText).not.toMatch(re);
      }

      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 60000);

  it('verifies WordSheet (会う) at 390x844, reading-strict Official 文化庁 fold, reading-aware task resolution, all 4 Draft confirmations + Undo, Practice once replace/Tab/0px/post-close 1-4 & zero chrome overlap', async () => {
    const { context, page, errors } = await openCorridorPage({ width: 390, height: 844 });
    try {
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
            draftId: 'draft-ready-discard',
            word: '僥倖',
            reading: 'ぎょうこう',
            meaning: 'windfall',
            sentenceJa: '思わぬ僥倖に恵まれた。',
            status: 'ready',
          },
          {
            draftId: 'draft-pending-2',
            word: '逡巡',
            reading: 'しゅんじゅん',
            meaning: 'hesitation',
            status: 'pending',
          },
          {
            draftId: 'draft-failed-3',
            word: '齟齬',
            reading: 'そご',
            meaning: 'discrepancy',
            status: 'failed',
          },
        ]);
      });

      // Reading-aware resolveTargetTaskKey check: 開く／ひらく MUST NEVER collide with 開く／あく!
      const readingResolution = await page.evaluate(() => {
        const bridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = {
          identity: { environment: 'test', learner: 'read-check', installation: 'inst-read' },
          catalog: [
            { taskKey: 'vocab:hiraku', term: '開く', form: '開く', reading: 'ひらく', entrySeq: '1589700' },
          ],
          backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
          intentJournal: bridge.intentJournal,
        };
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));
        const b = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const hitHiraku = b.resolveTargetTaskKey('開く', 'ひらく', null);
        const missAku = b.resolveTargetTaskKey('開く', 'あく', null);
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));
        return { hitHiraku, missAku };
      });
      expect(readingResolution).toEqual({ hitHiraku: 'vocab:hiraku', missAku: null });

      // Go to Words room and inspect Reading Encounters & Drafts tabs
      await navigateToWordsRoom(page);
      await page.waitForSelector('[data-words-inbox="true"]', { timeout: 10000 });

      const inboxInfo = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('[data-encounter-row]')];
        const auRow = rows.find((r) => r.textContent.includes('会う'));
        return {
          rowCount: rows.length,
          hasRepeatCountBadge: (auRow?.textContent || '').includes('×2'),
          overflowPx: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(inboxInfo.hasRepeatCountBadge).toBe(true);
      expect(inboxInfo.overflowPx).toBeLessThanOrEqual(1);

      // Switch to Drafts tab and exercise ALL 4 confirmation actions + guarded Undo(cmdId)
      await page.click('#words-tab-drafts');
      await page.waitForSelector('[data-words-drafts-list="true"]', { timeout: 5000 });
      const draftsState = await page.evaluate(() => ({
        readyActions: document.querySelectorAll('[data-draft-id="draft-ready-1"] [data-draft-disposition]').length,
        pendingActions: document.querySelectorAll('[data-draft-id="draft-pending-2"] [data-draft-disposition]').length,
        failedActions: document.querySelectorAll('[data-draft-id="draft-failed-3"] [data-draft-disposition]').length,
        hasHistoricalPreview: !!document.querySelector('[data-historical-preview="true"]'),
      }));
      expect(draftsState.readyActions).toBe(4);
      expect(draftsState.pendingActions).toBe(0);
      expect(draftsState.failedActions).toBe(0);
      expect(draftsState.hasHistoricalPreview).toBe(true);

      // Test Save & study next -> guarded Undo -> Save -> guarded Undo -> Add to study -> guarded Undo -> Discard
      for (const disposition of ['save-and-study-next', 'save', 'add-to-study']) {
        await page.click(`[data-draft-id="draft-ready-1"] [data-draft-disposition="${disposition}"]`);
        await page.waitForSelector('[data-draft-id="draft-ready-1"] [data-draft-undo="true"]', { timeout: 5000 });
        expect(
          await page.locator('[data-draft-id="draft-ready-1"] [data-draft-disposition]').count(),
        ).toBe(0);
        await page.click('[data-draft-id="draft-ready-1"] [data-draft-undo="true"]');
        await page.waitForFunction(
          () => document.querySelectorAll('[data-draft-id="draft-ready-1"] [data-draft-disposition]').length === 4,
          null,
          { timeout: 5000 },
        );
      }
      await page.click('[data-draft-id="draft-ready-discard"] [data-draft-disposition="discard"]');
      await page.waitForFunction(
        () => document.querySelectorAll('[data-draft-id="draft-ready-discard"] [data-draft-disposition]').length === 0,
        null,
        { timeout: 5000 },
      );

      // Switch back to Reading Encounters and open 会う WordSheet
      await page.click('#words-tab-encounters');
      await page.waitForSelector('.ws-inbox-word-btn', { timeout: 5000 });
      await page.locator('.ws-inbox-word-btn', { hasText: '会う' }).first().click();
      await page.waitForSelector('#sheet [data-word-sheet-footer="true"]', { timeout: 15000 });
      await page.waitForSelector('#sheet [data-official-iji-dokun="word"]', { timeout: 15000 });

      // Scroll to bottom of #sheet to test 390x844 sticky footer clearance & Sources reachability!
      await page.evaluate(() => {
        const sheet = document.getElementById('sheet');
        sheet.scrollTop = sheet.scrollHeight;
      });
      await page.waitForTimeout(100);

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
        const sourcesEl = sheet.querySelector(':scope > details.entry-sources');
        const sourcesSummaryRect = sourcesEl?.querySelector('summary')?.getBoundingClientRect() || null;
        const sourcesText = sourcesEl?.textContent || '';

        const rectsOverlap = (a, b) =>
          Boolean(a && b && a.width > 0 && b.width > 0 && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom);
        const protoRail = document.querySelector('#bunki-prototype-root .pl-rail');
        const reportRail = document.querySelector('#bunki-reports-root .br-rail');
        const protoOverlap = protoRail ? rectsOverlap(protoRail.getBoundingClientRect(), footerRect) : false;
        const reportOverlap = reportRail ? rectsOverlap(reportRail.getBoundingClientRect(), footerRect) : false;

        return {
          footerSticky: getComputedStyle(footer).position === 'sticky',
          footerWithinViewport: footerRect.right <= window.innerWidth + 1,
          protoOverlap,
          reportOverlap,
          sourcesAboveFooter: Boolean(sourcesSummaryRect && sourcesSummaryRect.bottom <= footerRect.top + 2),
          overflowPx: document.documentElement.scrollWidth - window.innerWidth,
          hasNearSec: !!nearSec,
          hasOfficialFold: !!officialFold,
          officialSeparateFromNear: officialFold && nearSec ? !nearSec.contains(officialFold) : true,
          officialTitle: officialFold?.querySelector('.official-iji-title')?.textContent?.trim() || '',
          officialExamplesText: [...(officialFold?.querySelectorAll('.official-iji-examples') || [])]
            .map((e) => e.textContent.trim())
            .filter(Boolean)
            .join(' | '),
          officialSplitButtons: officialFold ? officialFold.querySelectorAll('.official-iji-link-btn').length : 0,
          officialHasNoInlineLegal: !(officialFold?.textContent || '').includes('CC BY 4.0'),
          sourcesCount: sheet.querySelectorAll(':scope > details.entry-sources').length,
          sourcesHasCcBy: sourcesText.includes('CC BY 4.0'),
          sourcesHasBunkaUrl: sourcesText.includes('bunka.go.jp'),
          dedupedEncounterCount: encRows.length,
          minKanjiSize,
          fullText: sheet.textContent || '',
        };
      });

      expect(wordSheetMetrics.footerSticky).toBe(true);
      expect(wordSheetMetrics.footerWithinViewport).toBe(true);
      expect(wordSheetMetrics.protoOverlap).toBe(false);
      expect(wordSheetMetrics.reportOverlap).toBe(false);
      expect(wordSheetMetrics.sourcesAboveFooter).toBe(true);
      expect(wordSheetMetrics.overflowPx).toBeLessThanOrEqual(1);
      expect(wordSheetMetrics.hasNearSec).toBe(true);
      expect(wordSheetMetrics.hasOfficialFold).toBe(true);
      expect(wordSheetMetrics.officialSeparateFromNear).toBe(true);
      expect(wordSheetMetrics.officialTitle).toBe('「同じ訓読みの漢字の使い分け」');
      expect(wordSheetMetrics.officialExamplesText.length).toBeGreaterThan(0);
      expect(wordSheetMetrics.officialSplitButtons).toBeGreaterThan(0);
      expect(wordSheetMetrics.officialHasNoInlineLegal).toBe(true);
      expect(wordSheetMetrics.sourcesCount).toBe(1);
      expect(wordSheetMetrics.sourcesHasCcBy).toBe(true);
      expect(wordSheetMetrics.sourcesHasBunkaUrl).toBe(true);
      expect(wordSheetMetrics.dedupedEncounterCount).toBe(1);
      expect(wordSheetMetrics.minKanjiSize).toBeGreaterThanOrEqual(18);
      for (const re of BANNED_DESIGN_LAW_PATTERNS) {
        expect(wordSheetMetrics.fullText).not.toMatch(re);
      }

      // Reading-mismatch guard in live WordSheet: 乗る／のせる MUST NOT render official 文化庁 fold!
      const mismatchRendered = await page.evaluate(`(async () => {
        const mod = await import('/modules/word-sheet.mjs');
        const ijiSky = await fetch('/data/gov_cc_by/iji-dokun/in-the-sky.json').then((r) => r.json());
        const ijiEntries = await fetch('/data/gov_cc_by/iji-dokun/entries.json').then((r) => r.json());
        const host = document.createElement('div');
        const out = mod.appendCanonicalWordSheetLayers(
          host,
          { t: 'word', id: '乗る', reading: 'のせる' },
          { surface: '乗る', lemma: '乗る', reading: 'のせる', gloss: 'wrong reading test' },
          { D: { ijiDokunSky: ijiSky, ijiDokunEntries: ijiEntries }, ijiDokunSky: ijiSky, ijiDokunEntries: ijiEntries },
        );
        return Boolean(out.officialFold || host.querySelector('[data-official-iji-dokun]'));
      })()`);
      expect(mismatchRendered).toBe(false);

      // Epistemic familiarity tap (`unknown`) + Intent action (`make-card`) preserving sentenceHash + guarded Undo(cmdId)
      await page.click('[data-familiarity-tap="unknown"]');
      await page.waitForSelector('[data-familiarity-tap="unknown"][aria-pressed="true"]', { timeout: 5000 });
      await page.click('[data-word-action="make-card"]');
      await page.waitForSelector('[data-word-action="undo"][data-undo-cmd-id]', { timeout: 5000 });
      const cardReqCheck = await page.evaluate(() => {
        const bridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const entries = bridge.intentJournal.readEntries();
        const req = [...entries].reverse().find((e) => e.type === 'card-request');
        return {
          durability: document.querySelector('[data-word-sheet-footer="true"]')?.getAttribute('data-intent-durability'),
          hasReq: Boolean(req),
          hasSentenceHash: typeof req?.data?.sentenceHash === 'string' && req.data.sentenceHash.length > 0,
        };
      });
      expect(cardReqCheck.durability).toBe('pending');
      expect(cardReqCheck.hasReq).toBe(true);
      expect(cardReqCheck.hasSentenceHash).toBe(true);
      await page.click('[data-word-action="undo"]');
      await page.waitForSelector('[data-word-action="make-card"]', { timeout: 5000 });

      // Voluntary ungraded `Practice once`:
      // open -> suppress 1-4 -> verify Tab trap -> replace with second open -> close ->
      // verify 0px scroll drift, zero banned copy, REAL post-close 1-4 firing cleanly, & 0 FSRS writes!
      await page.evaluate(() => {
        const sheet = document.getElementById('sheet');
        sheet.scrollTop = 180;
        window.__PR7_RATING_KEYS__ = [];
        window.__PR7_RATING_LISTENER__ = (ev) => {
          if (['1', '2', '3', '4'].includes(ev.key)) window.__PR7_RATING_KEYS__.push(ev.key);
        };
        window.addEventListener('keydown', window.__PR7_RATING_LISTENER__);
      });
      const scrollBefore = await page.evaluate(() => document.getElementById('sheet').scrollTop);
      await page.click('[data-practice-once="true"]');
      await page.waitForSelector('[data-practice-once-modal="true"]', { timeout: 5000 });

      const modalText = await page.locator('[data-practice-once-modal="true"]').textContent();
      for (const re of BANNED_DESIGN_LAW_PATTERNS) {
        expect(modalText || '').not.toMatch(re);
      }
      expect(await page.isHidden('[data-practice-once-answer="true"]')).toBe(true);

      // 1-4 MUST be suppressed while Practice once is open
      await page.keyboard.press('1');
      await page.keyboard.press('3');
      expect(await page.evaluate(() => window.__PR7_RATING_KEYS__)).toEqual([]);

      // Tab focus trap MUST stay strictly inside the modal
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      const focusInsideModal = await page.evaluate(() => {
        const modal = document.querySelector('[data-practice-once-modal="true"]');
        return Boolean(modal && modal.contains(document.activeElement));
      });
      expect(focusInsideModal).toBe(true);

      // Replace open Practice once with a second invocation (tests capture-listener cleanup!)
      await page.evaluate(() => {
        const sheet = document.getElementById('sheet');
        window.__BUNKI_STUDY_BRIDGE__.launchUngradedPracticeOnce(
          document.body,
          { surface: '会う', reading: 'あう', gloss: 'to meet', contextSentence: '駅で会う。', scrollContainer: sheet },
          { bi: () => true },
        );
      });
      expect(await page.locator('[data-practice-once-modal="true"]').count()).toBe(1);

      await page.click('[data-practice-once-reveal="true"]');
      expect(await page.isVisible('[data-practice-once-answer="true"]')).toBe(true);
      await page.click('[data-practice-once-return="true"]');
      await page.waitForSelector('[data-practice-once-modal="true"]', { state: 'detached', timeout: 5000 });
      await page.evaluate(() => new Promise((r) => window.requestAnimationFrame(() => r())));

      // REAL post-close 1-4 rating keys MUST NOT be swallowed by any leaked capture listener!
      await page.keyboard.press('1');
      await page.keyboard.press('3');

      const afterPractice = await page.evaluate(() => {
        window.removeEventListener('keydown', window.__PR7_RATING_LISTENER__);
        const bridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const fsrs = bridge.getFsrsProjection();
        const raw = localStorage.getItem('kairo-v1');
        const parsed = raw ? JSON.parse(raw) : {};
        return {
          scrollTop: document.getElementById('sheet').scrollTop,
          postCloseKeys: window.__PR7_RATING_KEYS__,
          activeFsrsTasks: Object.keys(fsrs?.tasks || {}),
          activeFsrsIntros: Object.keys(fsrs?.introductions || {}),
          srsKeys: Object.keys(parsed.srs || {}),
          revlogLen: (parsed.revlog || []).length,
        };
      });
      expect(afterPractice.scrollTop).toBe(scrollBefore);
      expect(afterPractice.postCloseKeys).toEqual(['1', '3']);
      expect(afterPractice.activeFsrsTasks).toEqual([]);
      expect(afterPractice.activeFsrsIntros).toEqual([]);
      expect(afterPractice.srsKeys).toEqual([]);
      expect(afterPractice.revlogLen).toBe(0);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 60000);
});

describe('5. Packaged standalone `file://` & warmed offline PWA canonical sheet proofs', () => {
  let tmpRoot;
  let stagedDir;
  let standaloneHtmlPath;
  let stagedServer;
  let stagedBaseUrl;
  let browser;

  beforeAll(async () => {
    tmpRoot = mkdtempSync(join(tmpdir(), 'bunki-pr7-pkg-'));
    stagedDir = join(tmpRoot, 'site');
    const evDir = join(tmpRoot, 'ev');
    standaloneHtmlPath = join(tmpRoot, 'corridor-standalone.html');

    execFileSync(process.execPath, [join(REPO, 'scripts/build-corridor-site.mjs'), '--out', stagedDir], {
      cwd: REPO,
      stdio: 'pipe',
      env: { ...process.env, CI: '1', RUNNER_TEMP: tmpRoot, KAIRO_EVIDENCE_DIR: evDir },
    });
    execFileSync(
      process.execPath,
      [join(CORRIDOR, 'tools/build-standalone.mjs'), standaloneHtmlPath],
      {
        cwd: REPO,
        stdio: 'pipe',
        env: { ...process.env, CI: '1', RUNNER_TEMP: tmpRoot, KAIRO_EVIDENCE_DIR: evDir, KAIRO_SITE_DIR: stagedDir },
      },
    );

    const srv = await startCorridorServer(stagedDir, { useCompiledModules: false });
    stagedServer = srv.server;
    stagedBaseUrl = srv.baseUrl;
    browser = await chromium.launch({ headless: true });
  }, 120000);

  afterAll(async () => {
    await browser?.close();
    if (stagedServer) await new Promise((done) => stagedServer.close(done));
    if (tmpRoot) rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('opens unstroked Wall kanji (丐) and canonical WordSheet (会う) cleanly in packaged standalone `file://`', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    try {
      await page.goto(pathToFileURL(standaloneHtmlPath).href, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(
        () => Boolean(window.__BUNKI_OPEN_ENTRY?.has('kanji', '丐') && window.__BUNKI_OPEN_ENTRY?.has('word', '会う')),
        null,
        { timeout: 25000 },
      );

      // 1. Extended Wall kanji 丐 in standalone file://
      await page.evaluate(() => window.__BUNKI_OPEN_ENTRY.open('kanji', '丐'));
      await page.waitForSelector('#sheet .canonical-kanji-sheet[data-canonical-kanji-sheet="丐"]', { timeout: 15000 });
      const gaiMsg = await page.locator('#sheet [data-kanji-stroke-missing="true"]').textContent();
      expect((gaiMsg || '').trim()).toBe(MISSING_KANJIVG_MESSAGE);

      // 2. Canonical WordSheet 会う (V14 Near + Official 文化庁 fold) in standalone file://
      await page.click('#sheet-back');
      await page.evaluate(() => window.__BUNKI_OPEN_ENTRY.open('word', '会う'));
      await page.waitForSelector('#sheet [data-word-near-section="true"]', { timeout: 15000 });
      await page.waitForSelector('#sheet [data-official-iji-dokun="word"]', { timeout: 15000 });

      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 60000);

  it('serves canonical Wall kanji (丐) and WordSheet (会う) while completely offline in a warmed PWA install', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const pageErrors = [];
    const offlineFailedCanonicalResponses = [];
    const offlineCanonicalHits = new Set();
    const CANONICAL_OFFLINE_PATHS = [
      'sky/star7/wall.json',
      'data/share_alike/kanji-indexes.json',
      'data/share_alike/near.json',
      'data/share_alike/sky.json',
      'data/proprietary_safe/sky-sem.json',
      'data/gov_cc_by/iji-dokun/in-the-sky.json',
      'data/gov_cc_by/iji-dokun/entries.json',
      'sky/star6/sky-stars.json',
      'modules/kanji-sheet.mjs',
      'modules/word-sheet.mjs',
      'corridor.js',
    ];
    let isOffline = false;
    page.on('pageerror', (err) => pageErrors.push(`pageerror: ${err.message}`));
    page.on('response', (res) => {
      if (!isOffline) return;
      const url = res.url();
      for (const path of CANONICAL_OFFLINE_PATHS) {
        if (url.endsWith('/' + path)) {
          if (res.status() === 200) offlineCanonicalHits.add(path);
          else offlineFailedCanonicalResponses.push(`${res.status()} ${path}`);
        }
      }
    });
    try {
      await page.goto(`${stagedBaseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__BUNKI_OPEN_ENTRY?.has('word', '会う')), null, {
        timeout: 20000,
      });
      // Register SW explicitly (index.html auto-registers on https:; localhost/127.0.0.1 is also a SW secure context)
      await page.evaluate(async () => {
        if (!('serviceWorker' in navigator)) throw new Error('serviceWorker unsupported');
        await navigator.serviceWorker.register('./sw.js');
        const reg = await navigator.serviceWorker.ready;
        if (!reg.active) throw new Error('serviceWorker not active');
      });
      // Reload once while online so the active SW controls this window cleanly
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 15000 });
      await page.waitForFunction(async () => {
        const names = await caches.keys();
        for (const name of names) {
          const cache = await caches.open(name);
          const keys = await cache.keys();
          if (keys.some((req) => req.url.includes('sky/star7/wall.json')) &&
              keys.some((req) => req.url.includes('gov_cc_by/iji-dokun/in-the-sky.json'))) {
            return true;
          }
        }
        return false;
      }, null, { timeout: 20000 });

      // Go completely offline and reload!
      isOffline = true;
      await context.setOffline(true);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(
        () => Boolean(window.__BUNKI_OPEN_ENTRY?.has('kanji', '丐') && window.__BUNKI_OPEN_ENTRY?.has('word', '会う')),
        null,
        { timeout: 20000 },
      );

      // 1. Open extended Wall kanji 丐 completely offline!
      await page.evaluate(() => window.__BUNKI_OPEN_ENTRY.open('kanji', '丐'));
      await page.waitForSelector('#sheet .canonical-kanji-sheet[data-canonical-kanji-sheet="丐"]', { timeout: 15000 });
      const gaiMsg = await page.locator('#sheet [data-kanji-stroke-missing="true"]').textContent();
      expect((gaiMsg || '').trim()).toBe(MISSING_KANJIVG_MESSAGE);

      // 2. Open 会う WordSheet (V14 Near + Official 文化庁 fold) completely offline!
      await page.click('#sheet-back');
      await page.evaluate(() => window.__BUNKI_OPEN_ENTRY.open('word', '会う'));
      await page.waitForSelector('#sheet [data-word-near-section="true"]', { timeout: 15000 });
      await page.waitForSelector('#sheet [data-official-iji-dokun="word"]', { timeout: 15000 });

      expect(pageErrors).toEqual([]);
      expect(offlineFailedCanonicalResponses).toEqual([]);
      expect([...offlineCanonicalHits].sort()).toEqual([...CANONICAL_OFFLINE_PATHS].sort());
    } finally {
      await context.close();
    }
  }, 60000);
});
