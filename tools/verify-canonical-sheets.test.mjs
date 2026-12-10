/* global Event, caches, document, getComputedStyle, navigator, process, structuredClone, window */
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
import { validateRetiredParityReport } from '../scripts/ci/verify-quarantine.mjs';

import {
  buildWallKanjiRecord,
  isWallOrCatalogKanji,
} from '../prototypes/corridor/modules/kanji-sheet.mjs';
import { lookupOfficialIjiDokun } from '../prototypes/corridor/modules/lexical-relations.mjs';
import { MISSING_KANJIVG_MESSAGE } from '../prototypes/corridor/modules/stroke-player.mjs';
import { readAppRecord } from '../prototypes/corridor/tools/record-test-support.mjs';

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
  '1fc2159fa5430e8ca2569fec1cfe7f896b4a20c5fc5a7a507a5e875277593012';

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
        const backendQueue = c.backend.queue().map((x) => x.taskKey);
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
  }, 30000);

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

      // Negative control F (official sibling target tamper): drop 尊い from 貴い|とうとい's others!
      const dirIjiSibling = copySubset('iji-sibling');
      const ijiSib = JSON.parse(readFileSync(join(dirIjiSibling, 'gov_cc_by/iji-dokun/in-the-sky.json'), 'utf8'));
      const toutoi = ijiSib.byWordReading['貴い|とうとい'];
      expect(toutoi).toBeTruthy();
      const origOthersLen = toutoi.others.length;
      toutoi.others = toutoi.others.filter((o) => !String(o.written || o.surface || '').includes('尊'));
      expect(toutoi.others.length).toBeLessThan(origOthersLen);
      writeFileSync(join(dirIjiSibling, 'gov_cc_by/iji-dokun/in-the-sky.json'), JSON.stringify(ijiSib));
      expectFailExit2(dirIjiSibling);

      // Negative control G (Item #14 single-target rendered sibling tamper): remove ONLY 尊い from
      // `surface` and `inTheSky` while RETAINING `written` — WordSheet would stop rendering 尊い,
      // so the judge MUST fail non-zero!
      const dirIjiSingleTarget = copySubset('iji-single-target');
      const ijiSingle = JSON.parse(
        readFileSync(join(dirIjiSingleTarget, 'gov_cc_by/iji-dokun/in-the-sky.json'), 'utf8'),
      );
      const toutoiSingle = ijiSingle.byWordReading['貴い|とうとい'];
      const mikotoOther = toutoiSingle?.others?.find((o) => String(o.written || '').includes('尊い'));
      expect(mikotoOther).toBeTruthy();
      expect(String(mikotoOther.surface || '')).toContain('尊い');
      mikotoOther.surface = String(mikotoOther.surface)
        .split('・')
        .filter((s) => s !== '尊い')
        .join('・');
      if (Array.isArray(mikotoOther.inTheSky)) {
        mikotoOther.inTheSky = mikotoOther.inTheSky.filter((s) => s !== '尊い');
      }
      // `written` is intentionally retained!
      expect(String(mikotoOther.written)).toContain('尊い');
      writeFileSync(join(dirIjiSingleTarget, 'gov_cc_by/iji-dokun/in-the-sky.json'), JSON.stringify(ijiSingle));
      expectFailExit2(dirIjiSingleTarget);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }, 30000);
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

    // Negative controls:
    //  (a) Tampered verifier claiming all 14/14 PASS MUST fail closed on fixed verifierSha256 mismatch!
    //  (b) Disallowed CLI override `--expected-verifier-sha256` MUST fail closed (zero CLI bypass!).
    //  (c) Pure validator `validateRetiredParityReport` MUST fail closed on PASS 0/0 AND missing lj-14!
    const tmp = mkdtempSync(join(tmpdir(), 'bunki-quarantine-neg-'));
    try {
      const tampered14Verifier = join(tmp, 'tampered-14-verifier.mjs');
      writeFileSync(
        tampered14Verifier,
        `console.log(${JSON.stringify(
          JSON.stringify({
            total: report.results.length,
            passed: report.results.length,
            failed: 0,
            errored: 0,
            skipped: 0,
            results: report.results,
          }),
        )});\n`,
      );
      let tamperedExit = 0;
      let tamperedStderr = '';
      try {
        execFileSync(
          process.execPath,
          [join(REPO, 'scripts/ci/verify-quarantine.mjs'), '--verifier', tampered14Verifier],
          { cwd: REPO, stdio: 'pipe', encoding: 'utf8' },
        );
      } catch (err) {
        tamperedExit = err.status;
        tamperedStderr = String(err.stderr || err.stdout || '');
      }
      expect(tamperedExit).not.toBe(0);
      expect(tamperedStderr).toMatch(/verifierSha256 mismatch/u);

      // CLI bypass flag `--expected-verifier-sha256` MUST be rejected!
      let bypassExit = 0;
      let bypassStderr = '';
      try {
        execFileSync(
          process.execPath,
          [
            join(REPO, 'scripts/ci/verify-quarantine.mjs'),
            '--verifier',
            tampered14Verifier,
            '--expected-verifier-sha256',
            createHash('sha256').update(readFileSync(tampered14Verifier)).digest('hex'),
          ],
          { cwd: REPO, stdio: 'pipe', encoding: 'utf8' },
        );
      } catch (err) {
        bypassExit = err.status;
        bypassStderr = String(err.stderr || err.stdout || '');
      }
      expect(bypassExit).not.toBe(0);
      expect(bypassStderr).toMatch(/unknown argument/iu);

      // Pure unit validator negative controls (PASS 0/0 and missing lj-14)
      const zeroCheck = validateRetiredParityReport({
        total: 0,
        passed: 0,
        failed: 0,
        errored: 0,
        skipped: 0,
        results: [],
      });
      expect(zeroCheck.ok).toBe(false);
      expect(zeroCheck.details.observedTotal).toBe(0);
      expect(zeroCheck.details.missingIds.length).toBe(14);

      const thirteen = report.results.slice(0, 13);
      const droppedId = report.results[13].id;
      const missingCheck = validateRetiredParityReport({
        total: 13,
        passed: 13,
        failed: 0,
        errored: 0,
        skipped: 0,
        results: thirteen,
      });
      expect(missingCheck.ok).toBe(false);
      expect(missingCheck.details.missingIds).toEqual([droppedId]);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }, 30000);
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
          expect(client.permit1UsedBy).toBe('mac-desktop-1:1');
          expect(client.permit2UsedBy).toBeNull();
          expect(client.orderedQueue).toEqual(expectedQueue);
          // Assert real `backend.queue()` array directly: Mac has unused permit p-2
          // so its queue is `[開く, 会う]`, whereas iPhone & Bunki have no unused permits (`[]`).
          expect(client.backendQueue).toEqual(name === 'mac' ? expectedQueue : []);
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
        const officialLinkBtns = officialFold
          ? [...officialFold.querySelectorAll('.official-iji-link-btn')].map((b) => ({
              word: b.dataset.ijiPrimaryForm || b.dataset.ijiSibling || b.textContent.trim(),
              reading: b.dataset.ijiFormReading || b.dataset.ijiSiblingReading || '',
            }))
          : [];
        const officialGroupIds = officialFold
          ? [...officialFold.querySelectorAll('article.official-iji-card')].map((el) => el.dataset.ijiGroupId || '')
          : [];
        const officialMatchRoles = officialFold
          ? [...officialFold.querySelectorAll('article.official-iji-card')].map((el) => el.dataset.ijiMatchRole || '')
          : [];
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
          officialLinkBtnCount: officialLinkBtns.length,
          officialLinkBtns,
          officialGroupIds,
          officialMatchRoles,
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
          sourcesHasCcByUrl: Boolean(
            sourcesFolds[0]?.querySelector('a[href="https://creativecommons.org/licenses/by/4.0/legalcode"]'),
          ),
          sourcesHasBunkaUrl: Boolean(sourcesFolds[0]?.querySelector('a[href*="bunka.go.jp"]')),
          sourcesHasMextTermsUrl: Boolean(
            sourcesFolds[0]?.querySelector('a[href="https://www.mext.go.jp/b_menu/1351168.htm"]'),
          ),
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
      // ALL 7 official 文化庁 groups referencing 開 MUST be indexed with role preservation!
      expect([...kaiMetrics.officialGroupIds].sort()).toEqual(['004', '030', '067', '101', '104', '105', '108']);
      expect(kaiMetrics.officialMatchRoles).toContain('headword');
      expect(kaiMetrics.officialMatchRoles).toContain('example');
      expect(kaiMetrics.officialMatchRoles).toContain('note');
      // Every individual form button carries its own single reading (NEVER combined 'あく・あける'!)
      for (const btn of kaiMetrics.officialLinkBtns) {
        expect(btn.reading.length).toBeGreaterThan(0);
        expect(btn.reading).not.toContain('・');
      }
      expect(kaiMetrics.officialLinkBtns).toContainEqual({ word: '明く', reading: 'あく' });
      expect(kaiMetrics.officialLinkBtns).toContainEqual({ word: '明ける', reading: 'あける' });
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
      expect(kaiMetrics.sourcesHasCcByUrl).toBe(true);
      expect(kaiMetrics.sourcesHasBunkaUrl).toBe(true);
      expect(kaiMetrics.sourcesHasMextTermsUrl).toBe(true);
      for (const content of kaiMetrics.newBadgeDoors) {
        expect(content).toBe('none');
      }
      for (const re of BANNED_DESIGN_LAW_PATTERNS) {
        expect(kaiMetrics.fullText).not.toMatch(re);
      }

      // 4. Back navigation MUST remount a LIVE stroke player (開 -> related entry -> Back -> Play)!
      await page.locator('#sheet .kj-near .kj-near-tile').first().click();
      await page.waitForFunction(
        () => !document.querySelector('#sheet .canonical-kanji-sheet[data-canonical-kanji-sheet="開"]'),
        null,
        { timeout: 10000 },
      );
      await page.click('#sheet-back');
      await page.waitForSelector('#sheet .canonical-kanji-sheet[data-canonical-kanji-sheet="開"]', {
        timeout: 10000,
      });
      await page.waitForSelector('#sheet .kj-stroke-player-mount [data-sp-act="toggle-play"]', {
        timeout: 10000,
      });
      const playBtn = page.locator('#sheet .kj-stroke-player-mount [data-sp-act="toggle-play"]');
      const beforePlay = await playBtn.textContent();
      await playBtn.click();
      await page.waitForFunction(
        (prev) => {
          const b = document.querySelector('#sheet .kj-stroke-player-mount [data-sp-act="toggle-play"]');
          const counter = document.querySelector('#sheet .kj-stroke-player-mount .sp-counter')?.textContent || '';
          return Boolean(b && (b.textContent !== prev || b.getAttribute('aria-pressed') === 'true' || /\d+\/\d+/.test(counter)));
        },
        beforePlay,
        { timeout: 5000 },
      );
      const afterPlayText = await playBtn.textContent();
      expect(afterPlayText).not.toBe(beforePlay);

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

      // Reading-aware resolveTargetTaskKey check: 開く／ひらく MUST NEVER collide with 開く／あく
      // even when entrySeq = '1589700' is supplied!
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
        const hitHirakuSeq = b.resolveTargetTaskKey('開く', 'ひらく', '1589700');
        const missAkuSeq = b.resolveTargetTaskKey('開く', 'あく', '1589700');
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));
        return { hitHiraku, missAku, hitHirakuSeq, missAkuSeq };
      });
      expect(readingResolution).toEqual({
        hitHiraku: 'vocab:hiraku',
        missAku: null,
        hitHirakuSeq: 'vocab:hiraku',
        missAkuSeq: null,
      });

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

      // Test Save & study next -> verify calm English badge + real catalog pin -> guarded Undo
      // -> Save -> guarded Undo -> Add to study -> guarded Undo -> Discard
      for (const [disposition, expectedEnBadge] of [
        ['save-and-study-next', 'Saved & studying next'],
        ['save', 'Saved'],
        ['add-to-study', 'Added to study'],
      ]) {
        await page.click(`[data-draft-id="draft-ready-1"] [data-draft-disposition="${disposition}"]`);
        await page.waitForSelector('[data-draft-id="draft-ready-1"] [data-draft-undo="true"]', { timeout: 5000 });
        expect(
          await page.locator('[data-draft-id="draft-ready-1"] [data-draft-disposition]').count(),
        ).toBe(0);
        const dispCheck = await page.evaluate(() => {
          const card = document.querySelector('[data-draft-id="draft-ready-1"]');
          const badge = card?.querySelector('.ws-inbox-meta')?.textContent?.trim() || '';
          const bridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
          const catalogKeys = bridge.getCatalog().map((c) => c.taskKey);
          const proj = bridge.intentJournal.readProjection();
          const ordered = window.__BUNKI_STUDY_BRIDGE__
            .orderNewCardQueue(bridge.getCatalog(), proj, bridge.getFsrsProjection())
            .ordered.map((x) => x.taskKey);
          return { badge, catalogKeys, pinnedKeys: proj.pinnedTaskKeys, ordered };
        });
        expect(dispCheck.badge).not.toContain('save-and-study-next');
        expect(dispCheck.badge).not.toContain('add-to-study');
        if (dispCheck.badge.match(/^[A-Za-z]/)) {
          expect(dispCheck.badge).toBe(expectedEnBadge);
        }
        if (disposition === 'save-and-study-next') {
          expect(dispCheck.catalogKeys).toContain('word:邂逅|かいこう');
          expect(dispCheck.pinnedKeys).toContain('word:邂逅|かいこう');
          expect(dispCheck.ordered[0]).toBe('word:邂逅|かいこう');
        }
        await page.click('[data-draft-id="draft-ready-1"] [data-draft-undo="true"]');
        await page.waitForFunction(
          () => document.querySelectorAll('[data-draft-id="draft-ready-1"] [data-draft-disposition]').length === 4,
          null,
          { timeout: 5000 },
        );
        if (disposition === 'save-and-study-next') {
          const afterUndo = await page.evaluate(() => {
            const bridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
            return {
              catalogKeys: bridge.getCatalog().map((c) => c.taskKey),
              pinnedKeys: bridge.intentJournal.readProjection().pinnedTaskKeys,
            };
          });
          expect(afterUndo.catalogKeys).not.toContain('word:邂逅|かいこう');
          expect(afterUndo.pinnedKeys).not.toContain('word:邂逅|かいこう');
        }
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
          sourcesHasCcByUrl: Boolean(
            sourcesEl?.querySelector('a[href="https://creativecommons.org/licenses/by/4.0/legalcode"]'),
          ),
          sourcesHasBunkaUrl: Boolean(sourcesEl?.querySelector('a[href*="bunka.go.jp"]')),
          sourcesHasMextTermsUrl: Boolean(
            sourcesEl?.querySelector('a[href="https://www.mext.go.jp/b_menu/1351168.htm"]'),
          ),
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
      expect(wordSheetMetrics.sourcesHasCcByUrl).toBe(true);
      expect(wordSheetMetrics.sourcesHasBunkaUrl).toBe(true);
      expect(wordSheetMetrics.sourcesHasMextTermsUrl).toBe(true);
      expect(wordSheetMetrics.dedupedEncounterCount).toBe(1);
      expect(wordSheetMetrics.minKanjiSize).toBeGreaterThanOrEqual(18);
      for (const re of BANNED_DESIGN_LAW_PATTERNS) {
        expect(wordSheetMetrics.fullText).not.toMatch(re);
      }

      // Reading-mismatch guard AND per-form sibling click readings in live WordSheet:
      // 1) 乗る／のせる MUST NOT render official 文化庁 fold!
      // 2) 乗る／のる sibling buttons 載せる & 載る MUST pass exact { id: '載せる', reading: 'のせる' }
      //    and { id: '載る', reading: 'のる' }!
      const officialSiblingCheck = await page.evaluate(`(async () => {
        const mod = await import('/modules/word-sheet.mjs');
        const ijiSky = await fetch('/data/gov_cc_by/iji-dokun/in-the-sky.json').then((r) => r.json());
        const ijiEntries = await fetch('/data/gov_cc_by/iji-dokun/entries.json').then((r) => r.json());
        const hostMismatch = document.createElement('div');
        const outMismatch = mod.appendCanonicalWordSheetLayers(
          hostMismatch,
          { t: 'word', id: '乗る', reading: 'のせる' },
          { surface: '乗る', lemma: '乗る', reading: 'のせる', gloss: 'wrong reading test' },
          { D: { ijiDokunSky: ijiSky, ijiDokunEntries: ijiEntries }, ijiDokunSky: ijiSky, ijiDokunEntries: ijiEntries },
        );
        const clicks = [];
        const hostMatch = document.createElement('div');
        mod.appendCanonicalWordSheetLayers(
          hostMatch,
          { t: 'word', id: '乗る', reading: 'のる' },
          { surface: '乗る', lemma: '乗る', reading: 'のる', gloss: 'to ride' },
          {
            D: { ijiDokunSky: ijiSky, ijiDokunEntries: ijiEntries },
            ijiDokunSky: ijiSky,
            ijiDokunEntries: ijiEntries,
            go: (dest) => clicks.push({ id: dest.id, reading: dest.reading || '' }),
          },
        );
        for (const btn of hostMatch.querySelectorAll('.official-iji-link-btn')) btn.click();
        return {
          mismatchRendered: Boolean(outMismatch.officialFold || hostMismatch.querySelector('[data-official-iji-dokun]')),
          clicks,
        };
      })()`);
      expect(officialSiblingCheck.mismatchRendered).toBe(false);
      expect(officialSiblingCheck.clicks).toEqual([
        { id: '載せる', reading: 'のせる' },
        { id: '載る', reading: 'のる' },
      ]);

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
      // seed a NON-EMPTY replica projection & store (tasks, permits, srs, revlog),
      // open -> suppress 1-4 -> verify Tab trap -> replace with second open -> close ->
      // verify invoker focus identity, 0px scroll drift, REAL post-close 1-4 firing cleanly,
      // & exact permits/tasks/srs/revlog untouched!
      await page.evaluate(() => {
        const sheet = document.getElementById('sheet');
        sheet.scrollTop = 180;
        const seededProj = {
          tasks: { 'vocab:seed': { card: { state: 2, stability: 12.5, due: '2026-12-20T00:00:00.000Z' } } },
          introductions: { 'vocab:seed': 'inst:1' },
          permits: { 'p-seed-1': { id: 'p-seed-1', usedBy: null } },
          captures: [],
        };
        window.__PR7_PREV_ADAPTER__ = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const curBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = {
          identity: { environment: 'test', learner: 'practice-once', installation: 'inst-po' },
          catalog: [],
          backend: { readProjection: () => structuredClone(seededProj) },
          intentJournal: curBridge.intentJournal,
        };
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));
        window.__PR7_SEED_BEFORE__ = JSON.stringify(seededProj);
        const corBefore = window.__BUNKI_STUDY_BRIDGE__.readCorridorState();
        window.__PR7_CORRIDOR_BEFORE__ = JSON.stringify({ srs: corBefore.srs, revlog: corBefore.revlog });
        window.__PR7_RATING_KEYS__ = [];
        window.__PR7_RATING_LISTENER__ = (ev) => {
          if (['1', '2', '3', '4'].includes(ev.key)) window.__PR7_RATING_KEYS__.push(ev.key);
        };
        window.addEventListener('keydown', window.__PR7_RATING_LISTENER__);
      });
      const persistedBeforePractice = await readAppRecord(page);
      const scrollBefore = await page.evaluate(() => ({
        scrollTop: document.getElementById('sheet').scrollTop,
        scrollX: window.scrollX,
        scrollY: window.scrollY,
      }));
      const practiceBtn = page.locator('[data-practice-once="true"]');
      await practiceBtn.click();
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

      // Replace open Practice once with a second invocation anchored to the same invoker
      await page.evaluate(() => {
        const sheet = document.getElementById('sheet');
        const btn = document.querySelector('[data-practice-once="true"]');
        window.__BUNKI_STUDY_BRIDGE__.launchUngradedPracticeOnce(
          document.body,
          { surface: '会う', reading: 'あう', gloss: 'to meet', contextSentence: '駅で会う。', scrollContainer: sheet, invoker: btn },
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
        const invokerRestored = document.activeElement === document.querySelector('[data-practice-once="true"]');
        const beforeSeed = JSON.parse(window.__PR7_SEED_BEFORE__);
        const beforeCor = JSON.parse(window.__PR7_CORRIDOR_BEFORE__);
        const afterCor = window.__BUNKI_STUDY_BRIDGE__.readCorridorState();
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = window.__PR7_PREV_ADAPTER__;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));
        return {
          scrollTop: document.getElementById('sheet').scrollTop,
          scrollX: window.scrollX,
          scrollY: window.scrollY,
          invokerRestored,
          postCloseKeys: window.__PR7_RATING_KEYS__,
          tasksMatch: JSON.stringify(fsrs.tasks) === JSON.stringify(beforeSeed.tasks),
          introsMatch: JSON.stringify(fsrs.introductions) === JSON.stringify(beforeSeed.introductions),
          permitsMatch: JSON.stringify(fsrs.permits) === JSON.stringify(beforeSeed.permits),
          corridorSrsMatch: JSON.stringify(afterCor.srs) === JSON.stringify(beforeCor.srs),
          corridorRevlogMatch: JSON.stringify(afterCor.revlog) === JSON.stringify(beforeCor.revlog),
        };
      });
      const persistedAfterPractice = await readAppRecord(page);
      expect(JSON.stringify(persistedAfterPractice.srs)).toBe(JSON.stringify(persistedBeforePractice.srs));
      expect(JSON.stringify(persistedAfterPractice.revlog)).toBe(JSON.stringify(persistedBeforePractice.revlog));
      expect(afterPractice.scrollTop).toBe(scrollBefore.scrollTop);
      expect(afterPractice.scrollX).toBe(scrollBefore.scrollX);
      expect(afterPractice.scrollY).toBe(scrollBefore.scrollY);
      expect(afterPractice.invokerRestored).toBe(true);
      expect(afterPractice.postCloseKeys).toEqual(['1', '3']);
      expect(afterPractice.tasksMatch).toBe(true);
      expect(afterPractice.introsMatch).toBe(true);
      expect(afterPractice.permitsMatch).toBe(true);
      expect(afterPractice.corridorSrsMatch).toBe(true);
      expect(afterPractice.corridorRevlogMatch).toBe(true);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 60000);

  it('verifies Round 3 invariants: Remove->Undo reconciliation survival, warm-up retry/migration, replica capture schema, draft undo/dedupe/footer-Undo/FSRS-gate, Poster & Deck Wall agreement, 200 {} rejection & cold-load Retry', async () => {
    const { context, page, errors } = await openCorridorPage({ width: 1440, height: 900 });
    try {
      // 1. Item #1: Graded assessmentRef card survives Remove -> Undo -> Reconciliation,
      //    while a LATER Remove still removes it!
      const assessmentUndoReconcile = await page.evaluate(`(async () => {
        const core = await import('/modules/record-core.mjs');
        const al = await import('/assessment-learning.mjs');
        const af = await import('/assessment-finalization.mjs');
        const ar = await import('/assessment-received.mjs');
        const policy = {
          binding: { accountId: 'acct-1', learnerId: 'learner-1', sessionId: 'sess-1' },
          schemaEpoch: 1,
          deletionEpoch: 0,
          mergePolicy: 'kairo-conservative-merge/1',
        };
        const scope = { accountId: policy.binding.accountId, learnerId: policy.binding.learnerId };
        const cardRow = {
          t: 'word',
          id: '図書館',
          ts: 1700000000000,
          started: 1700000001000,
          assessmentRef: { followupId: 'f-1', evidenceId: 'e-1', actionId: 'a-1' },
        };
        const baseRecord = {
          v: 2,
          taken: [cardRow],
          lists: { 'My list': [{ t: 'word', id: '図書館', ts: 1700000000500 }] },
          deepWords: {},
          srs: { 'word:図書館': { state: 2, stability: 14, due: '2026-12-30T00:00:00.000Z' } },
          revlog: [[1700000002000, 'word:図書館', 4]],
          suspended: {},
          assessmentLearning: al.createAssessmentLearning(scope),
          assessmentLibraryV2: { format: 'kairo-assessment-library', v: 2, scope, attempts: [], activeAttemptId: null },
        };
        const dbName = 'pr7-r3-undo-reconcile-' + Date.now();
        const store = await core.IndexedDbReplicationStore.open({
          databaseName: dbName,
          policy,
          actor: { deviceId: 'dev-1', incarnationId: 'inc-1' },
        });
        await store.commitLocal({
          changeId: 'seed-1',
          binding: policy.binding,
          expectedRevision: 0,
          occurredAt: '2026-12-09T09:59:00.000Z',
          mutations: [
            { kind: 'put', collection: 'learner-record', id: 'current', value: baseRecord },
            { kind: 'put', collection: 'learner-archive', id: 'current', value: { version: 1, turns: [] } },
          ],
          operations: [],
        });

        // Step A: Remove creates BOTH record.assessmentLearning.suppressions AND replica learning.suppress/2 op
        const t1Iso = '2026-12-09T10:00:00.000Z';
        const snap1 = await store.snapshot();
        const removeReq1 = af.prepareAssessmentSuppression({
          binding: policy.binding,
          snapshot: snap1,
          meta: { changeId: 'rm-1', occurredAt: t1Iso },
          input: { expectedRevision: snap1.revision, scope, kind: 'remove', key: 'word:図書館' },
        });
        await store.commitLocal(removeReq1);
        const snapAfterRemove = await store.snapshot();
        const afterRemoveRec = snapAfterRemove.documents.find((d) => d.collection === 'learner-record').value;
        const hasRemovedSupp = afterRemoveRec.assessmentLearning.suppressions.some(
          (s) => s.key === 'word:図書館' && s.reason === 'removed' && s.at === Date.parse(t1Iso),
        );

        // Step B: Undo restores exact cardRow + lists AND clears ONLY that exact removal suppression
        const clearPatch = al.clearRemovedSuppression(afterRemoveRec, {
          key: 'word:図書館',
          at: Date.parse(t1Iso),
          reason: 'removed',
        });
        const afterUndoRec = {
          ...afterRemoveRec,
          taken: [cardRow],
          lists: baseRecord.lists,
          ...clearPatch,
        };
        await store.commitLocal({
          changeId: 'undo-rm-1',
          binding: policy.binding,
          expectedRevision: snapAfterRemove.revision,
          occurredAt: '2026-12-09T10:00:10.000Z',
          mutations: [
            { kind: 'put', collection: 'learner-record', id: 'current', value: afterUndoRec },
          ],
          operations: [],
        });

        // Step C: Run REAL reconciliation against snapshot containing the replica's learning.suppress/2 op!
        const snapBeforeReconcile = await store.snapshot();
        const reconciledReq = ar.prepareAssessmentReconciliation({
          binding: policy.binding,
          snapshot: snapBeforeReconcile,
          meta: { changeId: 'reconcile-1', occurredAt: '2026-12-09T10:01:00.000Z' },
        });
        if (reconciledReq) await store.commitLocal(reconciledReq);
        const snapPostReconcile = await store.snapshot();
        const postReconcileRec = snapPostReconcile.documents.find((d) => d.collection === 'learner-record').value;

        // Step D: A LATER Remove at t2 > t1 MUST still remove the card and re-suppress cleanly!
        const t2Iso = '2026-12-09T10:05:00.000Z';
        const removeReq2 = af.prepareAssessmentSuppression({
          binding: policy.binding,
          snapshot: snapPostReconcile,
          meta: { changeId: 'rm-2', occurredAt: t2Iso },
          input: { expectedRevision: snapPostReconcile.revision, scope, kind: 'remove', key: 'word:図書館' },
        });
        await store.commitLocal(removeReq2);
        const snapAfterRemove2 = await store.snapshot();
        const afterSecondRemove = snapAfterRemove2.documents.find((d) => d.collection === 'learner-record').value;

        await store.close();
        return {
          hasRemovedSupp,
          afterUndoSupps: afterUndoRec.assessmentLearning.suppressions.length,
          postReconcileCard: postReconcileRec.taken.find((r) => r.id === '図書館') || null,
          postReconcileLists: postReconcileRec.lists,
          postReconcileSrs: postReconcileRec.srs,
          postReconcileRevlog: postReconcileRec.revlog,
          postReconcileActiveSupps: postReconcileRec.assessmentLearning.suppressions.filter((s) => s.key === 'word:図書館'),
          secondRemoveTakenCount: afterSecondRemove.taken.length,
          secondRemoveSuppCount: afterSecondRemove.assessmentLearning.suppressions.filter((s) => s.key === 'word:図書館' && s.reason === 'removed').length,
        };
      })()`);
      expect(assessmentUndoReconcile.hasRemovedSupp).toBe(true);
      expect(assessmentUndoReconcile.afterUndoSupps).toBe(0);
      expect(assessmentUndoReconcile.postReconcileCard).toEqual({
        t: 'word',
        id: '図書館',
        ts: 1700000000000,
        started: 1700000001000,
        assessmentRef: { followupId: 'f-1', evidenceId: 'e-1', actionId: 'a-1' },
      });
      expect(assessmentUndoReconcile.postReconcileLists).toEqual({
        'My list': [{ t: 'word', id: '図書館', ts: 1700000000500 }],
      });
      expect(assessmentUndoReconcile.postReconcileSrs['word:図書館'].stability).toBe(14);
      expect(assessmentUndoReconcile.postReconcileRevlog).toEqual([[1700000002000, 'word:図書館', 4]]);
      expect(assessmentUndoReconcile.postReconcileActiveSupps).toEqual([]);
      expect(assessmentUndoReconcile.secondRemoveTakenCount).toBe(0);
      expect(assessmentUndoReconcile.secondRemoveSuppCount).toBe(1);

      // 1b. Item #2: Concurrent Save race — when another writer saves the card + list before
      //     this Save commits, keepWord reports 'already-kept' (addition: null) and saveWord
      //     MUST NOT offer a destructive fallback Undo that wipes the other writer's card/list!
      const concurrentSaveCheck = await page.evaluate(async () => {
        const b = window.__BUNKI_STUDY_BRIDGE__;
        const node = { t: 'word', id: '図書館' };
        // Start a concurrent write that wins in the store queue BEFORE saveWord's patch runs!
        const concurrentWriter = b.commitStorePatch((latest) => ({
          taken: [...latest.taken.filter((r) => !(r.t === 'word' && r.id === '図書館')), { t: 'word', id: '図書館', ts: 1700001234567 }],
          lists: { ...latest.lists, Travel: [{ t: 'word', id: '図書館', ts: 1700001234567 }] },
        }));
        const keepOutcome = await b.keepWord(node, '図書館');
        await concurrentWriter;
        // Also call saveWord after it's already kept: no Undo button should ever appear!
        const saveRes = await b.saveWord(node, '図書館');
        const toastUndo = document.querySelector('#reader-toast-action');
        const stateAfter = b.readCorridorState();
        return {
          keepStatus: keepOutcome.status,
          keepAddition: keepOutcome.addition,
          saveRes,
          hasUndoToast: Boolean(toastUndo && !toastUndo.closest('[hidden]')),
          cardPreserved: stateAfter.taken.find((r) => r.t === 'word' && r.id === '図書館') || null,
          listPreserved: stateAfter.lists?.Travel || [],
        };
      });
      expect(concurrentSaveCheck.keepStatus).toBe('already-kept');
      expect(concurrentSaveCheck.keepAddition).toBeNull();
      expect(concurrentSaveCheck.saveRes).toBe(true);
      expect(concurrentSaveCheck.hasUndoToast).toBe(false);
      expect(concurrentSaveCheck.cardPreserved?.ts).toBe(1700001234567);
      expect(concurrentSaveCheck.listPreserved).toHaveLength(1);

      // 2. Items #3 & #4: Shared-adapter warm-up failure retry + action during warm-up migrates
      //    cleanly (0 stranded actions) + real `createReplicaBackend` capture lands with valid schema!
      const warmupAndReplicaCheck = await page.evaluate(`(async () => {
        const eng = await import('/vendor/shared-study-engine/client/engine.mjs');
        const ij = await import('/vendor/shared-study-engine/client/player/intent-journal.mjs');
        const fsrsPin = await fetch('/vendor/shared-study-engine/client/vendor/fsrs-pin.json').then((r) => r.json());
        const t0 = Date.parse('2026-12-09T02:00:00.000Z');
        const targetKey = JSON.stringify(['n-capture', 'vocabulary.read.v1', 'p-1']);
        const catalog = [{
          taskKey: targetKey, noteGuid: 'n-capture', contractId: 'vocabulary.read.v1', passageId: 'p-1',
          module: 'n2', player: { deckId: 'n2' }, contentRevision: 'rev-1', translationVerified: true,
          term: '会う', form: '会う', reading: 'あう', meaning: 'to meet', ja: '駅で会う。', en: 'Meet at station.',
        }];
        const registry = {
          tasks: catalog,
          notes: catalog.map((c) => ({ noteGuid: c.noteGuid, module: c.module })),
          passages: [{ passageId: 'p-1', sourceJaSha256: 'rev-1' }],
        };
        const engine = eng.createReplayEngine({
          registry,
          pin: fsrsPin,
          learner: 'warmup-learner',
          epoch: 0,
          timezone: 'Asia/Tokyo',
        });
        const store = await eng.createFreshStore({
          adapter: eng.createMemoryAdapter(),
          environment: 'qa',
          learner: 'warmup-learner',
          newInstallationId: () => 'bunki-test-1',
          now: () => t0,
          codec: {
            canonicalStringify: eng.canonicalStringify,
            payloadHash: eng.payloadHash,
            validateEvent: eng.validateEvent,
          },
          materialize: ({ canonical, ...options }) => engine.replay(canonical, options),
        });
        let uuidSeq = 0;
        const backend = await eng.createReplicaBackend({
          store,
          engine,
          catalog,
          now: () => t0,
          uuid: () => 'warmup-cmd-' + (++uuidSeq),
        });
        await backend.refresh();
        const realJournal = ij.createLocalIntentJournal({
          storage: null,
          learner: 'warmup-learner',
          installId: 'bunki-test-1',
          getFsrsProjection: () => backend.readProjection(),
        });
        const realAdapter = {
          identity: { environment: 'test', learner: 'warmup-learner', installation: 'bunki-test-1' },
          catalog,
          backend,
          intentJournal: realJournal,
          intentStorage: null,
        };

        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevLoader = window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));
        window.bunkiSharedStudyHost = { active: true };

        let loaderAttempts = 0;
        let resolveSecond;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => {
          loaderAttempts += 1;
          if (loaderAttempts === 1) return Promise.reject(new Error('transient-warmup-fail'));
          return new Promise((res) => { resolveSecond = () => res(realAdapter); });
        };

        // Attempt 1 fails -> must clear warmup promise so Attempt 2 retries!
        window.__BUNKI_STUDY_BRIDGE__.getBridge();
        await new Promise((r) => setTimeout(r, 20));
        // Attempt 2 starts (pending) -> issue a queue-pin DURING warmup (awaits resolution directly,
        // zero second local journal)!
        const duringWarmupBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const warmupPinPromise = duringWarmupBridge.dispatchIntentAction({ type: 'queue-pin', taskKey: targetKey });
        await new Promise((r) => setTimeout(r, 15));
        // Now resolve Attempt 2 -> warm-up pin lands directly in realJournal (0 stranded!)
        resolveSecond();
        await warmupPinPromise;
        await new Promise((r) => setTimeout(r, 15));

        const activeBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const migratedPins = realJournal.readProjection().pinnedTaskKeys;

        // Item #4: Reader lookup via bridge.addCapture lands in REAL createReplicaBackend without invalid-event!
        const cap = activeBridge.addCapture({
          kind: 'lookup',
          surface: '会う',
          lemma: '会う',
          reading: 'あう',
          targetTaskKey: targetKey,
          contextTaskKey: 'article:demo',
          contextSentence: '友達と駅で会う。',
          ts: t0 + 1000,
        });
        const submitRes = await cap.replicaPromise;
        await backend.refresh();
        const replicaCaptures = backend.readProjection().captures;
        const mergedCaptures = activeBridge.readCaptures();

        backend.dispose();
        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));

        return {
          loaderAttempts,
          migratedPins,
          submitKind: submitRes?.kind || null,
          submitPersisted: Boolean(submitRes?.persisted),
          submitEventId: submitRes?.eventId || null,
          replicaCaptureCount: replicaCaptures.length,
          replicaSurface: replicaCaptures[0]?.surface || null,
          mergedCountForAu: mergedCaptures.filter((c) => c.surface === '会う' && c.id === submitRes?.eventId).length,
          totalMergedCount: mergedCaptures.length,
        };
      })()`);
      expect(warmupAndReplicaCheck.loaderAttempts).toBe(2);
      expect(warmupAndReplicaCheck.migratedPins).toHaveLength(1);
      expect(warmupAndReplicaCheck.submitKind).toBe('durable');
      expect(warmupAndReplicaCheck.submitPersisted).toBe(true);
      expect(warmupAndReplicaCheck.replicaCaptureCount).toBe(1);
      expect(warmupAndReplicaCheck.replicaSurface).toBe('会う');
      expect(warmupAndReplicaCheck.mergedCountForAu).toBe(1);
      expect(warmupAndReplicaCheck.totalMergedCount).toBe(1);

      // 3. Items #6 & #7: Deferred draft completion after Undo NEVER resurrects; duplicate
      //    identical requests create ONLY 1 draft; footer confirmation + footer Undo targets
      //    confirmCmdId (NOT requestCmdId!), and FSRS admission suppresses BOTH footer & inbox Undo!
      const draftLifecycleCheck = await page.evaluate(`(async () => {
        const ws = await import('/modules/word-sheet.mjs');
        const ij = await import('/vendor/shared-study-engine/client/player/intent-journal.mjs');
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        let fsrsState = { tasks: {}, introductions: {}, captures: [] };
        let resolveDeferred;
        const testJournal = ij.createLocalIntentJournal({
          storage: null,
          learner: 'draft-lifecycle',
          installId: 'bunki-dl-1',
          getFsrsProjection: () => fsrsState,
        });
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = {
          identity: { environment: 'test', learner: 'draft-lifecycle', installation: 'bunki-dl-1' },
          catalog: [],
          backend: { readProjection: () => fsrsState },
          intentJournal: testJournal,
          intentStorage: null,
          requestCardDraft: (req) => {
            if (req.surface === '逡巡') {
              return new Promise((res) => {
                resolveDeferred = () => res({ word: '逡巡', surface: '逡巡', reading: 'しゅんじゅん', meaning: 'hesitation', status: 'ready' });
              });
            }
            return Promise.resolve({ word: req.surface, surface: req.surface, reading: req.reading, meaning: 'meaning', status: 'ready' });
          },
        };
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));
        const bridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();

        // (a) Deferred job completing AFTER Undo(reqCmdId) must NOT resurrect as ready!
        const req1 = await bridge.dispatchIntentAction({ type: 'card-request', surface: '逡巡', reading: 'しゅんじゅん', contextSentence: '彼は逡巡した。' });
        await new Promise((r) => setTimeout(r, 15));
        await bridge.dispatchIntentAction({ type: 'undo', targetCmdId: req1.cmdId });
        const statusAfterUndo = Object.values(testJournal.readProjection().cardRequests).find((r) => r.cmdId === req1.cmdId)?.status;
        resolveDeferred();
        await new Promise((r) => setTimeout(r, 20));
        const resurrected = window.__BUNKI_STUDY_BRIDGE__
          .projectDraftsWithIntent(testJournal.readDrafts(), testJournal.readProjection())
          .filter((d) => d.surface === '逡巡');

        // (b) Duplicate identical requests MUST produce ONLY 1 ready draft!
        const dup1 = await bridge.dispatchIntentAction({ type: 'card-request', surface: '齟齬', reading: 'そご', contextSentence: '意見に齟齬がある。' });
        await bridge.dispatchIntentAction({ type: 'card-request', surface: '齟齬', reading: 'そご', contextSentence: '意見に齟齬がある。' });
        await new Promise((r) => setTimeout(r, 30));
        const sogoDrafts = window.__BUNKI_STUDY_BRIDGE__
          .projectDraftsWithIntent(testJournal.readDrafts(), testJournal.readProjection())
          .filter((d) => d.surface === '齟齬');

        // (c) Footer Save & study next -> verify footer Undo targets confirmCmdId (NOT dup1.cmdId!)
        //     and puts word:齟齬 in catalog & Tier 1 queue; clicking footer Undo clears confirmation!
        const mountFooter = () => {
          const host = document.createElement('div');
          const proj = testJournal.readProjection();
          const f = ws.renderStickyWordFooter(
            document,
            {
              surface: '齟齬',
              lemma: '齟齬',
              reading: 'そご',
              contextSentence: '意見に齟齬がある。',
              intentProjection: proj,
              fsrsProjection: bridge.getFsrsProjection(),
              drafts: testJournal.readDrafts(),
              catalog: bridge.getCatalog(),
            },
            {
              bi: () => true,
              wordActionEligibility: window.__BUNKI_STUDY_BRIDGE__.wordActionEligibility,
              onIntentAction: (act) => bridge.dispatchIntentAction(act),
            },
          );
          host.append(f);
          return host;
        };

        const footerBefore = mountFooter();
        footerBefore.querySelector('[data-word-action="draft-save-study-next"]')?.click();
        await new Promise((r) => setTimeout(r, 30));
        const projAfterConfirm = testJournal.readProjection();
        const confirmCmdId = projAfterConfirm.drafts[sogoDrafts[0].draftId]?.cmdId || null;
        const pinnedAfterConfirm = projAfterConfirm.pinnedTaskKeys;
        const catalogAfterConfirm = bridge.getCatalog().map((c) => c.taskKey);

        const footerAfterConfirm = mountFooter();
        const footerUndoBtn = footerAfterConfirm.querySelector('[data-word-action="undo"]');
        const footerUndoTargetCmd = footerUndoBtn?.getAttribute('data-undo-cmd-id') || null;
        footerUndoBtn?.click();
        await new Promise((r) => setTimeout(r, 30));
        const projAfterFooterUndo = testJournal.readProjection();

        // (d) Re-confirm, then admit word:齟齬|そご in FSRS -> BOTH footer Undo AND inbox Undo MUST be suppressed!
        mountFooter().querySelector('[data-word-action="draft-add-to-study"]')?.click();
        await new Promise((r) => setTimeout(r, 30));
        fsrsState = {
          tasks: { 'word:齟齬|そご': { card: { state: 2, stability: 5 } } },
          introductions: { 'word:齟齬|そご': 'inst:1' },
          captures: [],
        };
        const footerAfterFsrs = mountFooter();
        const inboxHost = document.createElement('div');
        ws.renderWordsInboxTabs(
          inboxHost,
          {
            activeTab: 'drafts',
            drafts: testJournal.readDrafts(),
            intentProjection: testJournal.readProjection(),
            fsrsProjection: bridge.getFsrsProjection(),
          },
          { bi: () => true },
        );

        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));

        return {
          statusAfterUndo,
          resurrectedCount: resurrected.length,
          sogoDraftCount: sogoDrafts.length,
          reqCmdId: dup1.cmdId,
          confirmCmdId,
          footerUndoTargetCmd,
          pinnedAfterConfirm,
          catalogAfterConfirm,
          draftAfterFooterUndo: projAfterFooterUndo.drafts[sogoDrafts[0].draftId] || null,
          pinnedAfterFooterUndo: projAfterFooterUndo.pinnedTaskKeys,
          footerUndoCountAfterFsrs: footerAfterFsrs.querySelectorAll('[data-word-action="undo"]').length,
          inboxUndoCountAfterFsrs: inboxHost.querySelectorAll('[data-draft-undo="true"]').length,
        };
      })()`);
      expect(draftLifecycleCheck.statusAfterUndo).toBe('cancelled');
      expect(draftLifecycleCheck.resurrectedCount).toBe(0);
      expect(draftLifecycleCheck.sogoDraftCount).toBe(1);
      expect(draftLifecycleCheck.confirmCmdId).toBeTruthy();
      expect(draftLifecycleCheck.footerUndoTargetCmd).toBe(draftLifecycleCheck.confirmCmdId);
      expect(draftLifecycleCheck.footerUndoTargetCmd).not.toBe(draftLifecycleCheck.reqCmdId);
      expect(draftLifecycleCheck.pinnedAfterConfirm).toContain('word:齟齬|そご');
      expect(draftLifecycleCheck.catalogAfterConfirm).toContain('word:齟齬|そご');
      expect(draftLifecycleCheck.draftAfterFooterUndo).toBeNull();
      expect(draftLifecycleCheck.pinnedAfterFooterUndo).not.toContain('word:齟齬|そご');
      expect(draftLifecycleCheck.footerUndoCountAfterFsrs).toBe(0);
      expect(draftLifecycleCheck.inboxUndoCountAfterFsrs).toBe(0);

      // 4. Item #8: Poster Start Review (`lightStarInFsrs`) sets persisted `started`,
      //    `getKanjiStanding` accurately reports started vs unstarted, AND `deckHost().lookup({ k: '部品', s: '丐' })` resolves!
      const wallAgreement = await page.evaluate(async () => {
        const poster = window.__BUNKI_STUDY_BRIDGE__.getPosterHost();
        const deck = await window.__BUNKI_STUDY_BRIDGE__.getDeckHost();
        const beforeKai = poster.getKanjiStanding('開');
        const lit = await poster.lightStarInFsrs('開');
        const afterKai = poster.getKanjiStanding('開');
        const compGai = deck ? deck.lookup({ k: '部品', s: '丐' }) : null;
        return { beforeKai, lit, afterKai, compGai: compGai ? { t: compGai.t, id: compGai.id } : null };
      });
      expect(wallAgreement.beforeKai.kept).toBe(false);
      expect(wallAgreement.beforeKai.started).toBe(false);
      expect(wallAgreement.lit).toBe(true);
      expect(wallAgreement.afterKai.kept).toBe(true);
      expect(wallAgreement.afterKai.started).toBe(true);
      expect(wallAgreement.compGai).toEqual({ t: 'kanji', id: '丐' });

      // 5. Item #14a: `200 {}` empty JSON response for near.json MUST be rejected and retried!
      let interceptNearEmpty = true;
      await page.route('**/data/share_alike/near.json', async (route) => {
        if (interceptNearEmpty) {
          await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
        } else {
          await route.continue();
        }
      });
      const emptyNearState = await page.evaluate(async () => {
        window.__BUNKI_STUDY_BRIDGE__.resetCanonicalDataset('near');
        await window.__BUNKI_STUDY_BRIDGE__.ensureCanonicalSheetData({ needPartsGraph: false, rerender: false });
        return window.__BUNKI_STUDY_BRIDGE__.getCanonicalDataState();
      });
      expect(emptyNearState.datasets.near).toBe(false);
      expect(emptyNearState.loaded).toBe(false);

      interceptNearEmpty = false;
      await page.unroute('**/data/share_alike/near.json');
      const recoveredNearState = await page.evaluate(async () => {
        await window.__BUNKI_STUDY_BRIDGE__.ensureCanonicalSheetData({ needPartsGraph: false, rerender: false });
        return window.__BUNKI_STUDY_BRIDGE__.getCanonicalDataState();
      });
      expect(recoveredNearState.datasets.near).toBe(true);
      expect(recoveredNearState.loaded).toBe(true);

      // 6. Item #14b: Failed cold load for Wall-only 丐 keeps `.skip-retry` Retry button
      //    (never claims "not in this layer" without Retry) and recovers on clicking Retry!
      const coldCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const coldPage = await coldCtx.newPage();
      let failWallAndSkip = true;
      await coldPage.route(/wall\.json|kanji-indexes\.json|kanjidic|skip/i, async (route) => {
        if (failWallAndSkip && route.request().url().endsWith('.json')) {
          await route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
        } else {
          await route.continue();
        }
      });
      try {
        await coldPage.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
        await coldPage.waitForFunction(() => Boolean(window.__BUNKI_OPEN_ENTRY?.has('kanji', '丐')), null, {
          timeout: 20000,
        });
        await coldPage.evaluate(() => window.__BUNKI_OPEN_ENTRY.open('kanji', '丐'));
        await coldPage.waitForSelector('#sheet .skip-retry', { timeout: 15000 });
        const failedText = await coldPage.locator('#sheet').textContent();
        expect(failedText || '').not.toContain('This kanji is not in this layer');

        // Recover network and click Retry -> 丐 opens cleanly!
        failWallAndSkip = false;
        await coldPage.click('#sheet .skip-retry');
        await coldPage.waitForSelector('#sheet .canonical-kanji-sheet[data-canonical-kanji-sheet="丐"]', {
          timeout: 15000,
        });
        const recoveredMsg = await coldPage.locator('#sheet [data-kanji-stroke-missing="true"]').textContent();
        expect((recoveredMsg || '').trim()).toBe(MISSING_KANJIVG_MESSAGE);
      } finally {
        await coldCtx.close();
      }

      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 90000);

  it('verifies Round 4 invariants: single-source-of-truth host warmup & learner isolation, onReady ordering, exact suppressionId & empty clearedSuppressions digest, createManualCard + homograph separation, persistent cancelled draft, multi-article replica context, entrySeq conflict rejection, cold Poster 丐, official sibling preferred reading, prebuilt stroke listener cleanup, Sources anchors, and Wall chars + 㐆 partial Retry', async () => {
    const { context, page, errors } = await openCorridorPage({ width: 1440, height: 900 });
    try {
      // 1. Item #1 & #2 (Architecture 1 single-source-of-truth warmup):
      //    - Warmup actions await originatingHost's authoritative adapter (ZERO shadow localStorage journal/outbox!)
      //    - Switching host / learner while host A is warming rejects A's pending action with zero leakage to B!
      //    - When host A resolves cleanly, its pin, card-request, capture & deferred draft job land directly on A!
      const warmupMigrationCheck = await page.evaluate(`(async () => {
        const ij = await import('/vendor/shared-study-engine/client/player/intent-journal.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevLoader = window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__;
        const ls = globalThis.localStorage;

        // (a) Host A warming up: switch to Host B BEFORE A resolves -> A's action MUST reject ('shared-host-superseded')
        //     and NEVER leak into B's journal or replica!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        let resolveHostALoader;
        const hostA1 = {
          identity: { environment: 'r4', learner: 'learner-a', installation: 'inst-a' },
        };
        window.bunkiSharedStudyHost = hostA1;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => new Promise((res) => { resolveHostALoader = res; });

        const warmBridgeA1 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const aPinRejected = warmBridgeA1
          .dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:機密' })
          .then(() => null, (e) => e?.message || 'err');
        const aCapRejected = warmBridgeA1
          .addCapture({ kind: 'unknown', surface: '機密', reading: 'きみつ', contextSentence: 'A専用' })
          .then(() => null, (e) => e?.message || 'err');

        const shadowKeysDuringWarmup = Object.keys(ls).filter(
          (k) => k.includes(':prewarmup:') || k.endsWith(':warmup-meta') || k.endsWith(':pending-replica'),
        );

        // Switch to Learner B BEFORE Host A finishes warming up!
        const journalB = ij.createLocalIntentJournal({ storage: null, learner: 'learner-b', installId: 'inst-b' });
        const capturesB = [];
        const adapterB = {
          identity: { environment: 'r4', learner: 'learner-b', installation: 'inst-b' },
          catalog: [],
          backend: {
            readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }),
            capture: async (_a, c) => { capturesB.push(c); return { kind: 'durable', persisted: true, eventId: 'inst-b:1' }; },
          },
          intentJournal: journalB,
          intentStorage: null,
        };
        window.bunkiSharedStudyHost = { identity: adapterB.identity };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapterB);
        resolveHostALoader(adapterB);
        const aPinErr = await aPinRejected;
        const aCapErr = await aCapRejected;
        const leakedToB = journalB.readEntries().length + journalB.readDrafts().length + capturesB.length;

        // (b) Clean Host A warmup: actions await A's adapter and land directly in journalA & replicaA,
        //     and deferred draft job resolves cleanly on journalA!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        let resolveDeferredForA;
        let resolveCleanA;
        const hostA2 = {
          identity: { environment: 'r4', learner: 'learner-a', installation: 'inst-a' },
          requestCardDraft: (req) => {
            if (req.surface === '黎明') {
              return new Promise((res) => {
                resolveDeferredForA = () => res({ word: '黎明', surface: '黎明', reading: 'れいめい', meaning: 'daybreak', status: 'ready' });
              });
            }
            return Promise.resolve({ word: req.surface, surface: req.surface, reading: req.reading, meaning: 'gloss', status: 'ready' });
          },
        };
        const journalA = ij.createLocalIntentJournal({ storage: null, learner: 'learner-a', installId: 'inst-a' });
        const acceptedCapturesA = [];
        const adapterA = {
          identity: { environment: 'r4', learner: 'learner-a', installation: 'inst-a' },
          catalog: [],
          backend: {
            readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }),
            capture: async (_a, c) => {
              acceptedCapturesA.push(c);
              return { kind: 'durable', persisted: true, eventId: 'inst-a:' + acceptedCapturesA.length };
            },
          },
          intentJournal: journalA,
          intentStorage: null,
          requestCardDraft: hostA2.requestCardDraft,
        };
        window.bunkiSharedStudyHost = hostA2;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => new Promise((res) => { resolveCleanA = () => res(adapterA); });

        const warmBridgeA2 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const pReq1 = warmBridgeA2.dispatchIntentAction({ type: 'card-request', surface: '黎明', reading: 'れいめい', contextSentence: '黎明を迎える。' });
        const pReq2 = warmBridgeA2.dispatchIntentAction({ type: 'card-request', surface: '刹那', reading: 'せつな', contextSentence: '刹那の光。' });
        const pCapA = warmBridgeA2.addCapture({
          kind: 'unknown',
          surface: '黎明',
          reading: 'れいめい',
          contextTaskKey: 'article:r4-reload',
          contextSentence: '黎明を迎える。',
        });

        resolveCleanA();
        const [, reqConfirmed] = await Promise.all([pReq1, pReq2, pCapA]);
        await new Promise((r) => setTimeout(r, 25));
        const liveBridgeA = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        await liveBridgeA.dispatchIntentAction({
          type: 'draft-confirm',
          draftId: 'draft:' + reqConfirmed.cmdId,
          disposition: 'save-and-study-next',
        });
        resolveDeferredForA();
        await new Promise((r) => setTimeout(r, 25));

        const projA = journalA.readProjection();
        const draftsA = window.__BUNKI_STUDY_BRIDGE__.projectDraftsWithIntent(journalA.readDrafts(), projA);
        const setsunaDraft = draftsA.find((d) => d.surface === '刹那');
        const reimeiDraft = draftsA.find((d) => d.surface === '黎明');

        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));

        return {
          shadowKeysDuringWarmup,
          aPinErr,
          aCapErr,
          leakedToB,
          setsunaConfirmedAfterAdopt: setsunaDraft?.projectedDisposition || null,
          reimeiStatusAfterAdopt: reimeiDraft?.status || null,
          acceptedCapturesACount: acceptedCapturesA.length,
        };
      })()`);
      expect(warmupMigrationCheck.shadowKeysDuringWarmup).toEqual([]);
      expect(warmupMigrationCheck.aPinErr).toBe('shared-host-superseded');
      expect(warmupMigrationCheck.aCapErr).toBe('shared-host-superseded');
      expect(warmupMigrationCheck.leakedToB).toBe(0);
      expect(warmupMigrationCheck.setsunaConfirmedAfterAdopt).toBe('save-and-study-next');
      expect(warmupMigrationCheck.reimeiStatusAfterAdopt).toBe('ready');
      expect(warmupMigrationCheck.acceptedCapturesACount).toBe(1);

      // 2. Item #3: sharedStudyRuntime() MUST NOT publish adapter before host.onReady resolves,
      //    and must allow a clean retry after host.onReady rejects!
      const onReadyOrderCheck = await page.evaluate(`(async () => {
        const ssr = await import('/shared-study-runtime.mjs');
        const sss = await import('/shared-study-storage.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        let readyCalls = 0;
        let publishedDuringOnReady = null;
        const idbStorage = sss.createSharedStudyStorage({
          databaseName: 'bunki-shared-study-r4-onready-' + Date.now(),
        });
        const fakeBinding = Object.freeze({
          storage: idbStorage,
          identity: Object.freeze({ learner: 'test-onready', environment: 'test-onready', installation: 'inst-or-1', mode: 'fresh' }),
        });
        window.bunkiSharedStudyHost = {
          withAdapter: async (fn) => fn(fakeBinding),
          onReady: async () => {
            readyCalls += 1;
            publishedDuringOnReady = Boolean(window.__BUNKI_ACTIVE_STUDY_ADAPTER__);
            if (readyCalls === 1) throw new Error('onReady-transient-fail');
          },
        };
        let firstRejected = false;
        let publishedAfterReject = null;
        try {
          await ssr.sharedStudyRuntime();
        } catch {
          firstRejected = true;
          publishedAfterReject = Boolean(window.__BUNKI_ACTIVE_STUDY_ADAPTER__);
        }
        // Retry with the EXACT SAME immutable mode:'fresh' binding (must reuse privately
        // prepared adapter instead of failing with installation-exists!)
        const secondAdapter = await ssr.sharedStudyRuntime();
        const publishedAfterSuccess = window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === secondAdapter;
        secondAdapter?.backend?.dispose?.();
        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        return { readyCalls, firstRejected, publishedDuringOnReady, publishedAfterReject, publishedAfterSuccess };
      })()`);
      expect(onReadyOrderCheck.readyCalls).toBe(2);
      expect(onReadyOrderCheck.firstRejected).toBe(true);
      expect(onReadyOrderCheck.publishedDuringOnReady).toBe(false);
      expect(onReadyOrderCheck.publishedAfterReject).toBe(false);
      expect(onReadyOrderCheck.publishedAfterSuccess).toBe(true);

      // 3. Item #4: Exact suppressionId matching across two same-millisecond removals +
      //    splicing already-stored suppression with ISO vs epoch timestamp +
      //    empty clearedSuppressions omitted from canonical digest!
      const suppressionIdCheck = await page.evaluate(`(async () => {
        const core = await import('/modules/record-core.mjs');
        const al = await import('/assessment-learning.mjs');
        const af = await import('/assessment-finalization.mjs');
        const ar = await import('/assessment-received.mjs');
        const policy = {
          binding: { accountId: 'acct-r4', learnerId: 'learner-r4', sessionId: 'sess-r4' },
          schemaEpoch: 1,
          deletionEpoch: 0,
          mergePolicy: 'kairo-conservative-merge/1',
        };
        const scope = { accountId: policy.binding.accountId, learnerId: policy.binding.learnerId };
        const baseLearning = al.createAssessmentLearning(scope);
        const legacyDigest = core.encodeLocalJson(al.parseAssessmentLearning(baseLearning, scope)).sha256;
        const emptyClearedParsed = al.parseAssessmentLearning({ ...baseLearning, clearedSuppressions: [] }, scope);
        const emptyClearedDigest = core.encodeLocalJson(emptyClearedParsed).sha256;
        const emptyClearedHasKey = Object.hasOwn(emptyClearedParsed, 'clearedSuppressions');

        // Two distinct replicas remove the same graded card in the EXACT SAME millisecond!
        const sameMsIso = '2026-12-09T14:00:00.000Z';
        const sameMsNum = Date.parse(sameMsIso);
        const cardRow = {
          t: 'word', id: '博物館', ts: 1700000000000, started: 1700000001000,
          assessmentRef: { followupId: 'f-r4', evidenceId: 'e-r4', actionId: 'a-r4' },
        };
        const recInit = {
          v: 2, taken: [cardRow], deepWords: {}, lists: {}, srs: { 'word:博物館': { state: 2, stability: 9 } },
          revlog: [[1700000002000, 'word:博物館', 3]], suspended: {}, assessmentLearning: baseLearning,
          assessmentLibraryV2: { format: 'kairo-assessment-library', v: 2, scope, attempts: [], activeAttemptId: null },
        };
        const suffix = Date.now() + '-' + Math.random().toString(36).slice(2, 6);
        const storeA = await core.IndexedDbReplicationStore.open({
          databaseName: 'pr7-r4-supp-a-' + suffix,
          policy,
          actor: { deviceId: 'dev-a', incarnationId: 'inc-a' },
        });
        const storeB = await core.IndexedDbReplicationStore.open({
          databaseName: 'pr7-r4-supp-b-' + suffix,
          policy,
          actor: { deviceId: 'dev-b', incarnationId: 'inc-b' },
        });
        for (const [st, seedId] of [[storeA, 'seed-a'], [storeB, 'seed-b']]) {
          await st.commitLocal({
            changeId: seedId, binding: policy.binding, expectedRevision: 0,
            occurredAt: '2026-12-09T13:59:00.000Z',
            mutations: [
              { kind: 'put', collection: 'learner-record', id: 'current', value: recInit },
              { kind: 'put', collection: 'learner-archive', id: 'current', value: { v: 1, rows: [] } },
            ],
            operations: [],
          });
        }
        // Device A and Device B BOTH remove the same graded card in the EXACT SAME millisecond (distinct suppressionIds!)
        const snapA0 = await storeA.snapshot();
        const cmdA = af.prepareAssessmentSuppression({
          binding: policy.binding, snapshot: snapA0,
          meta: { changeId: 'chg-dev-a', occurredAt: sameMsIso },
          input: { expectedRevision: snapA0.revision, scope, kind: 'remove', key: 'word:博物館' },
        });
        await storeA.commitLocal(cmdA);
        const snapAfterA = await storeA.snapshot();
        const opA = snapAfterA.replica.operations.find((o) => o.payload?.kind === 'learning.suppress/2');
        const suppIdA = opA.payload.suppressionId;

        const snapB0 = await storeB.snapshot();
        const cmdB = af.prepareAssessmentSuppression({
          binding: policy.binding, snapshot: snapB0,
          meta: { changeId: 'chg-dev-b', occurredAt: sameMsIso },
          input: { expectedRevision: snapB0.revision, scope, kind: 'remove', key: 'word:博物館' },
        });
        await storeB.commitLocal(cmdB);
        const snapAfterB = await storeB.snapshot();
        const opB = snapAfterB.replica.operations.find((o) => o.payload?.kind === 'learning.suppress/2');
        const suppIdB = opB.payload.suppressionId;

        // First test splicing: record STILL stores suppIdA in learning.suppressions while clearedSuppressions has suppIdA
        // (with ISO string passed to clearRemovedSuppression) and replica ONLY has opA -> reconcile MUST splice it!
        const recWithOnlyA = snapAfterA.documents.find((d) => d.collection === 'learner-record').value;
        const clearedOnlyAPatch = al.clearRemovedSuppression(
          recWithOnlyA,
          { key: 'word:博物館', at: sameMsIso, reason: 'removed', suppressionId: suppIdA },
          { preserveExisting: true },
        );
        const snapSplice = {
          ...snapAfterA,
          documents: snapAfterA.documents.map((d) =>
            d.collection === 'learner-record'
              ? { ...d, value: { ...recWithOnlyA, taken: [cardRow], ...clearedOnlyAPatch } }
              : d,
          ),
        };
        const splicePlan = ar.prepareAssessmentReconciliation({
          binding: policy.binding, snapshot: snapSplice,
          meta: { changeId: 'reconcile-splice', occurredAt: '2026-12-09T14:00:05.000Z' },
          resolveForm: () => null, resolveSubject: () => null,
        });
        const splicedRecord = splicePlan?.mutations?.find((m) => m.collection === 'learner-record')?.value || null;

        // Second test: storeA receives Device B's same-ms opB -> Undo of suppIdA MUST NOT neutralize suppIdB!
        await storeA.commitReceive({
          deliveryId: 'deliv-b-1',
          expectedRevision: snapAfterA.revision,
          delivery: { binding: policy.binding, operations: snapAfterB.outbox },
          checkpoint: { channelId: 'sync-b', expected: null, next: 'cp-1' },
        });
        const snapWithBoth = await storeA.snapshot();
        const recBeforeUndo = snapWithBoth.documents.find((d) => d.collection === 'learner-record').value;
        const undoPatchA = al.clearRemovedSuppression(
          recBeforeUndo,
          { key: 'word:博物館', at: sameMsNum, reason: 'removed', suppressionId: suppIdA },
        );
        const restoredWithUndoA = { ...recBeforeUndo, taken: [cardRow], ...undoPatchA };
        await storeA.commitLocal({
          changeId: 'undo-only-a', binding: policy.binding,
          expectedRevision: snapWithBoth.revision, occurredAt: '2026-12-09T14:00:06.000Z',
          mutations: [{ kind: 'put', collection: 'learner-record', id: 'current', value: restoredWithUndoA }],
          operations: [],
        });
        const snapBeforeReconcileBoth = await storeA.snapshot();
        const reconcileBoth = ar.prepareAssessmentReconciliation({
          binding: policy.binding, snapshot: snapBeforeReconcileBoth,
          meta: { changeId: 'reconcile-both', occurredAt: '2026-12-09T14:00:07.000Z' },
          resolveForm: () => null, resolveSubject: () => null,
        });
        const afterBothRec = reconcileBoth?.mutations?.find((m) => m.collection === 'learner-record')?.value || null;
        await storeA.close();
        await storeB.close();
        return {
          legacyDigest,
          emptyClearedDigest,
          emptyClearedHasKey,
          splicedSuppCount: splicedRecord?.assessmentLearning?.suppressions?.length ?? -1,
          splicedCardKept: Boolean(splicedRecord?.taken?.some((r) => r.id === '博物館')),
          afterBothSuppIds: (afterBothRec?.assessmentLearning?.suppressions || []).map((s) => s.suppressionId),
          afterBothCardRemovedByB: !afterBothRec?.taken?.some((r) => r.id === '博物館'),
          suppIdB,
        };
      })()`);
      expect(suppressionIdCheck.emptyClearedDigest).toBe(suppressionIdCheck.legacyDigest);
      expect(suppressionIdCheck.emptyClearedHasKey).toBe(false);
      expect(suppressionIdCheck.splicedSuppCount).toBe(0);
      expect(suppressionIdCheck.splicedCardKept).toBe(true);
      expect(suppressionIdCheck.afterBothSuppIds).toEqual([suppressionIdCheck.suppIdB]);
      expect(suppressionIdCheck.afterBothCardRemovedByB).toBe(true);

      // 4. Items #5, #6, #7, #8:
      //    - Real createReplicaBackend + createManualCard confirmation -> backend.queue() + snapshotAttempt() + pre-admission Undo
      //    - Homograph separation: 生物／せいぶつ vs 生物／なまもの get distinct real task keys!
      //    - Persistent storage cancelled draft NEVER resurrects across reopen & identical re-request!
      //    - Two durable lookups of same sentence in two different articles stay 2 distinct Reading Encounters!
      //    - buildReplicaCapturePayload pins venue:'bunki-corridor' after extraSource & omits source.passage
      //    - resolveTargetTaskKey('開く', 'ひらく', '9999999') returns null on conflicting explicit entrySeq!
      const replicaStudyChecks = await page.evaluate(`(async () => {
        const eng = await import('/vendor/shared-study-engine/client/engine.mjs');
        const ij = await import('/vendor/shared-study-engine/client/player/intent-journal.mjs');
        const fsrsPin = await fetch('/vendor/shared-study-engine/client/vendor/fsrs-pin.json').then((r) => r.json());
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const t0 = Date.parse('2026-12-09T02:00:00.000Z');
        const catalog = [
          {
            taskKey: JSON.stringify(['nsrs-r4-hiraku', 'vocabulary.read.v1', 'p-hiraku']),
            noteGuid: 'nsrs-r4-hiraku',
            passageId: 'p-hiraku',
            contractId: 'vocabulary.read.v1',
            module: 'kotoba',
            player: { deckId: 'kotoba' },
            term: '開く',
            form: '開く',
            reading: 'ひらく',
            entrySeq: '1589700',
            ja: '扉を開く。',
            en: 'to open',
            translationVerified: true,
            contentReady: true,
            contentRevision: 'rev-hiraku-1',
          },
        ];
        const registry = {
          tasks: catalog,
          notes: catalog.map((c) => ({ noteGuid: c.noteGuid, module: c.module })),
          passages: [{ passageId: 'p-hiraku', sourceJaSha256: 'rev-hiraku-1' }],
        };
        const engine = eng.createReplayEngine({
          registry,
          pin: fsrsPin,
          learner: 'test-r4-manual',
          epoch: 0,
          timezone: 'Asia/Tokyo',
        });
        const store = await eng.createFreshStore({
          adapter: eng.createMemoryAdapter(),
          environment: 'test-r4',
          learner: 'test-r4-manual',
          newInstallationId: () => 'bunki-r4',
          now: () => t0,
          codec: {
            canonicalStringify: eng.canonicalStringify,
            payloadHash: eng.payloadHash,
            validateEvent: eng.validateEvent,
          },
          materialize: ({ canonical, ...options }) => engine.replay(canonical, options),
        });
        const activateEvent = {
          v: 4, id: '@server:1', learner: 'test-r4-manual', install: '@server', dseq: 1, base: 0, ts: t0, epoch: 0,
          policy: 'nsrs-policy-v1', type: 'content-activate',
          data: { revisions: { [catalog[0].taskKey]: 'rev-hiraku-1' } },
        };
        const permitEvent = {
          v: 4, id: '@server:2', learner: 'test-r4-manual', install: '@server', dseq: 2, base: 1, ts: t0, epoch: 0,
          policy: 'nsrs-policy-v1', type: 'permit-grant',
          data: { install: 'bunki-r4', permitIds: ['p-r4-1', 'p-r4-2', 'p-r4-3'], ...eng.dayBounds(t0, 'Asia/Tokyo') },
        };
        await store.reconcile({
          events: [
            { seq: 1, rt: t0, authority: 'server', event: activateEvent, bodyHash: eng.payloadHash(activateEvent) },
            { seq: 2, rt: t0, authority: 'server', event: permitEvent, bodyHash: eng.payloadHash(permitEvent) },
          ],
          head: 2,
        });

        const persistKey = 'bunki-r4-persistent-draft-journal';
        globalThis.localStorage.removeItem(persistKey);
        let backendRef = null;
        const persistJournal = ij.createLocalIntentJournal({
          storage: globalThis.localStorage,
          storageKey: persistKey,
          learner: 'test-r4-manual',
          installId: 'bunki-r4',
          getFsrsProjection: () => backendRef?.readProjection?.() || null,
        });
        let uuidSeq = 0;
        const backend = await eng.createReplicaBackend({
          store,
          engine,
          catalog,
          now: () => t0 + 1000,
          uuid: () => 'r4-uuid-' + (++uuidSeq),
          getIntentProjection: () => persistJournal.readProjection(),
        });
        backendRef = backend;

        let resolveCancelledDeferred;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = {
          identity: { environment: 'test-r4', learner: 'test-r4-manual', installation: 'bunki-r4' },
          catalog,
          backend,
          intentJournal: persistJournal,
          intentStorage: globalThis.localStorage,
          requestCardDraft: (req) => {
            if (req.surface === '躊躇' && !resolveCancelledDeferred) {
              return new Promise((res) => {
                resolveCancelledDeferred = () => res({ word: '躊躇', surface: '躊躇', reading: 'ちゅうちょ', meaning: 'hesitation', status: 'ready' });
              });
            }
            return Promise.resolve({
              word: req.surface,
              surface: req.surface,
              reading: req.reading,
              meaning: req.reading === 'せいぶつ' ? 'living creature' : req.reading === 'なまもの' ? 'raw food' : 'hesitation',
              sentenceJa: req.contextSentence || req.surface + 'の例文。',
              status: 'ready',
            });
          },
        };
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));
        const bridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();

        // Item #8: Explicit conflicting entrySeq MUST reject before reading fallback!
        const conflictSeqResult = bridge.resolveTargetTaskKey('開く', 'ひらく', '9999999');
        const matchSeqResult = bridge.resolveTargetTaskKey('開く', 'ひらく', '1589700');

        // Item #5: Homograph separation + real createManualCard -> backend.queue() + snapshotAttempt() + pre-admission Undo!
        const reqSeibutsu = await bridge.dispatchIntentAction({ type: 'card-request', surface: '生物', reading: 'せいぶつ', contextSentence: '海の生物を調べる。' });
        const reqNamamono = await bridge.dispatchIntentAction({ type: 'card-request', surface: '生物', reading: 'なまもの', contextSentence: '夏は生物に気をつける。' });
        await new Promise((r) => setTimeout(r, 30));

        const confirmSeibutsu = await bridge.dispatchIntentAction({
          type: 'draft-confirm',
          draftId: 'draft:' + reqSeibutsu.cmdId,
          disposition: 'save-and-study-next',
        });
        const confirmNamamono = await bridge.dispatchIntentAction({
          type: 'draft-confirm',
          draftId: 'draft:' + reqNamamono.cmdId,
          disposition: 'add-to-study',
        });
        const keySeibutsu = confirmSeibutsu?.data?.taskKey || null;
        const keyNamamono = confirmNamamono?.data?.taskKey || null;
        const queueAfterConfirm = backend.queue().map((e) => e.taskKey);
        const snapSeibutsu = keySeibutsu ? backend.snapshotAttempt(keySeibutsu) : null;
        const snapNamamono = keyNamamono ? backend.snapshotAttempt(keyNamamono) : null;

        // Pre-admission Undo of confirmSeibutsu clears its pin and disposition cleanly!
        await bridge.dispatchIntentAction({ type: 'undo', targetCmdId: confirmSeibutsu.cmdId });
        const projAfterUndoSeibutsu = persistJournal.readProjection();

        // Item #6: Persistent storage cancelled draft stays gone across Undo -> deferred completion -> reopen -> identical re-request!
        const cancelReq1 = await bridge.dispatchIntentAction({ type: 'card-request', surface: '躊躇', reading: 'ちゅうちょ', contextSentence: '躊躇せずに進む。' });
        await new Promise((r) => setTimeout(r, 15));
        await bridge.dispatchIntentAction({ type: 'undo', targetCmdId: cancelReq1.cmdId });
        resolveCancelledDeferred();
        await new Promise((r) => setTimeout(r, 20));
        // Reopen persistent journal from localStorage and issue identical re-request!
        const reopenedJournal = ij.createLocalIntentJournal({
          storage: globalThis.localStorage,
          storageKey: persistKey,
          learner: 'test-r4-manual',
          installId: 'bunki-r4',
          getFsrsProjection: () => backend.readProjection(),
        });
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__.intentJournal = reopenedJournal;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));
        const reopenedBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        await reopenedBridge.dispatchIntentAction({ type: 'card-request', surface: '躊躇', reading: 'ちゅうちょ', contextSentence: '躊躇せずに進む。' });
        await new Promise((r) => setTimeout(r, 30));
        const visibleChuchoDrafts = window.__BUNKI_STUDY_BRIDGE__
          .projectDraftsWithIntent(reopenedJournal.readDrafts(), reopenedJournal.readProjection())
          .filter((d) => d.surface === '躊躇');

        // Item #7: Two durable lookups of SAME sentence in TWO different Corridor articles stay 2 distinct encounters;
        //          venue cannot be spoofed and source.passage is NOT polluted!
        const payloadCheck = window.__BUNKI_STUDY_BRIDGE__.buildReplicaCapturePayload({
          kind: 'lookup',
          surface: '開く',
          reading: 'ひらく',
          contextTaskKey: 'article:walk-1',
          contextSentence: '静かに扉を開く。',
          source: { venue: 'spoofed-venue', extra: 'ok' },
        });
        const cap1 = reopenedBridge.addCapture({
          kind: 'lookup', surface: '開く', reading: 'ひらく',
          contextTaskKey: 'article:walk-1', contextSentence: '静かに扉を開く。', ts: t0 + 2000,
        });
        const cap2 = reopenedBridge.addCapture({
          kind: 'lookup', surface: '開く', reading: 'ひらく',
          contextTaskKey: 'article:walk-2', contextSentence: '静かに扉を開く。', ts: t0 + 3000,
        });
        await Promise.all([cap1.replicaPromise, cap2.replicaPromise]);
        await backend.refresh();
        const encountersTwoArticles = window.__BUNKI_STUDY_BRIDGE__.projectReadingEncounters({
          captures: reopenedBridge.readCaptures(),
          intentProjection: reopenedJournal.readProjection(),
          fsrsProjection: reopenedBridge.getFsrsProjection(),
          catalog: reopenedBridge.getCatalog(),
        });

        backend.dispose();
        globalThis.localStorage.removeItem(persistKey);
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));

        return {
          conflictSeqResult,
          matchSeqResult,
          keySeibutsu,
          keyNamamono,
          keysDistinct: Boolean(keySeibutsu && keyNamamono && keySeibutsu !== keyNamamono),
          queueFirstIsSeibutsu: queueAfterConfirm[0] === keySeibutsu,
          queueIncludesNamamono: queueAfterConfirm.includes(keyNamamono),
          snapSeibutsuOk: Boolean(snapSeibutsu?.id && snapSeibutsu?.taskKey === keySeibutsu),
          snapNamamonoOk: Boolean(snapNamamono?.id && snapNamamono?.taskKey === keyNamamono),
          undoneSeibutsuPinned: projAfterUndoSeibutsu.pinnedTaskKeys.includes(keySeibutsu),
          undoneSeibutsuDisp: projAfterUndoSeibutsu.drafts['draft:' + reqSeibutsu.cmdId] || null,
          visibleChuchoStatuses: visibleChuchoDrafts.map((d) => d.status),
          payloadVenue: payloadCheck?.source?.venue || null,
          payloadHasPassage: Object.hasOwn(payloadCheck?.source || {}, 'passage'),
          payloadCorridorCtx: payloadCheck?.source?.corridorContextKey || null,
          twoArticleContexts: encountersTwoArticles.map((e) => e.contextTaskKey).sort(),
        };
      })()`);
      expect(replicaStudyChecks.conflictSeqResult).toBeNull();
      expect(replicaStudyChecks.matchSeqResult).toBeTruthy();
      expect(replicaStudyChecks.keysDistinct).toBe(true);
      expect(replicaStudyChecks.queueFirstIsSeibutsu).toBe(true);
      expect(replicaStudyChecks.queueIncludesNamamono).toBe(true);
      expect(replicaStudyChecks.snapSeibutsuOk).toBe(true);
      expect(replicaStudyChecks.snapNamamonoOk).toBe(true);
      expect(replicaStudyChecks.undoneSeibutsuPinned).toBe(false);
      expect(replicaStudyChecks.undoneSeibutsuDisp).toBeNull();
      expect(replicaStudyChecks.visibleChuchoStatuses).toEqual(['ready']);
      expect(replicaStudyChecks.payloadVenue).toBe('bunki-corridor');
      expect(replicaStudyChecks.payloadHasPassage).toBe(false);
      expect(replicaStudyChecks.payloadCorridorCtx).toBe('article:walk-1');
      expect(replicaStudyChecks.twoArticleContexts).toEqual(['article:walk-1', 'article:walk-2']);

      // 5. Item #10: Official sibling links prefer currently selected reading when attested
      //    (貴い／とうとい -> 尊い carries とうとい; 乗る／のる -> 載せる carries のせる, 載る carries のる)!
      const siblingPrefCheck = await page.evaluate(`(async () => {
        const lr = await import('/modules/lexical-relations.mjs');
        const [skyRes, entriesRes] = await Promise.all([
          fetch('/data/gov_cc_by/iji-dokun/in-the-sky.json').then((r) => r.json()),
          fetch('/data/gov_cc_by/iji-dokun/entries.json').then((r) => r.json()),
        ]);
        const toutoi = lr.lookupOfficialIjiDokun({
          surface: '貴い',
          reading: 'とうとい',
          ijiDokunSky: skyRes,
          ijiDokunEntries: entriesRes,
        });
        const tatoi = lr.lookupOfficialIjiDokun({
          surface: '貴い',
          reading: 'たっとい',
          ijiDokunSky: skyRes,
          ijiDokunEntries: entriesRes,
        });
        const noru = lr.lookupOfficialIjiDokun({
          surface: '乗る',
          reading: 'のる',
          ijiDokunSky: skyRes,
          ijiDokunEntries: entriesRes,
        });
        const mikotoFromToutoi = toutoi?.others?.find((o) => o.written?.includes('尊い'))?.readingBySurface?.['尊い'] || null;
        const mikotoFromTatoi = tatoi?.others?.find((o) => o.written?.includes('尊い'))?.readingBySurface?.['尊い'] || null;
        const noseruOther = noru?.others?.find((o) => o.written?.includes('載'));
        return {
          mikotoFromToutoi,
          mikotoFromTatoi,
          noseruRead: noseruOther?.readingBySurface?.['載せる'] || null,
          noruSiblingRead: noseruOther?.readingBySurface?.['載る'] || null,
        };
      })()`);
      expect(siblingPrefCheck.mikotoFromToutoi).toBe('とうとい');
      expect(siblingPrefCheck.mikotoFromTatoi).toBe('たっとい');
      expect(siblingPrefCheck.noseruRead).toBe('のせる');
      expect(siblingPrefCheck.noruSiblingRead).toBe('のる');

      // 6. Item #11: Previewing two stroked kanji, discarding the first, destroying the mounted one
      //    leaves ZERO active reduced-motion matchMedia listeners!
      const listenerLeakCheck = await page.evaluate(`(async () => {
        await window.__BUNKI_STUDY_BRIDGE__.ensureCanonicalSheetData({ needPartsGraph: false, rerender: false });
        const origMatchMedia = window.matchMedia.bind(window);
        let activeReducedMotionListeners = 0;
        window.matchMedia = (q) => {
          const mql = origMatchMedia(q);
          if (String(q).includes('prefers-reduced-motion')) {
            const origAdd = mql.addEventListener.bind(mql);
            const origRem = mql.removeEventListener.bind(mql);
            mql.addEventListener = (...args) => {
              if (args[0] === 'change') activeReducedMotionListeners += 1;
              return origAdd(...args);
            };
            mql.removeEventListener = (...args) => {
              if (args[0] === 'change') activeReducedMotionListeners -= 1;
              return origRem(...args);
            };
          }
          return mql;
        };
        try {
          // Build two detached prebuilt stroked sheets (開 and 道) — deferred mounting MUST attach 0 listeners!
          const detached1 = window.__BUNKI_STUDY_BRIDGE__.buildPage({ t: 'kanji', id: '開' });
          const detached2 = window.__BUNKI_STUDY_BRIDGE__.buildPage({ t: 'kanji', id: '道' });
          const duringDetached = activeReducedMotionListeners;
          // Discard first without ever mounting
          window.__BUNKI_STUDY_BRIDGE__.destroyKanjiSheetResources(detached1);
          // Mount second, remount stroke player, then destroy/remove -> count MUST return to 0!
          document.body.append(detached2);
          const ks = await import('/modules/kanji-sheet.mjs');
          ks.remountKanjiSheetResources(detached2);
          const whileMounted = activeReducedMotionListeners;
          detached2.remove();
          await new Promise((r) => setTimeout(r, 20));
          const afterRemove = activeReducedMotionListeners;
          return { duringDetached, whileMounted, afterRemove };
        } finally {
          window.matchMedia = origMatchMedia;
        }
      })()`);
      expect(listenerLeakCheck.duringDetached).toBe(0);
      expect(listenerLeakCheck.whileMounted).toBeGreaterThanOrEqual(1);
      expect(listenerLeakCheck.afterRemove).toBe(0);

      // 7. Item #12: Collapsed Sources on BOTH KanjiSheet (開) and WordSheet (会う) render REAL <a href="..."> links
      //    for CC BY 4.0 legalcode, MEXT termsUrl, and 文化庁 PDF URL!
      await page.evaluate(() => window.__BUNKI_OPEN_ENTRY.open('kanji', '開'));
      await page.waitForSelector('#sheet [data-official-iji-dokun="kanji"]', { timeout: 15000 });
      const kanjiSourceHrefs = await page.evaluate(() =>
        [...document.querySelectorAll('#sheet details.entry-sources a[href]')].map((a) => a.getAttribute('href')),
      );
      expect(kanjiSourceHrefs).toContain('https://creativecommons.org/licenses/by/4.0/legalcode');
      expect(kanjiSourceHrefs).toContain('https://www.mext.go.jp/b_menu/1351168.htm');
      expect(kanjiSourceHrefs).toContain('https://www.bunka.go.jp/seisaku/bunkashingikai/kokugo/hokoku/pdf/ijidokun_140221.pdf');

      await page.evaluate(() => window.__BUNKI_OPEN_ENTRY.open('word', '会う'));
      await page.waitForSelector('#sheet [data-official-iji-dokun="word"]', { timeout: 15000 });
      const wordSourceHrefs = await page.evaluate(() =>
        [...document.querySelectorAll('#sheet details.entry-sources a[href]')].map((a) => a.getAttribute('href')),
      );
      expect(wordSourceHrefs).toContain('https://creativecommons.org/licenses/by/4.0/legalcode');
      expect(wordSourceHrefs).toContain('https://www.mext.go.jp/b_menu/1351168.htm');
      expect(wordSourceHrefs).toContain('https://www.bunka.go.jp/seisaku/bunkashingikai/kokugo/hokoku/pdf/ijidokun_140221.pdf');

      // 8. Item #13a: `{ wall: { chars: {} } }` MUST be rejected by ensureCanonicalSheetData!
      await page.route('**/sky/star7/wall.json', async (route) => {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ wall: { chars: {} } }) });
      });
      const badWallState = await page.evaluate(async () => {
        window.__BUNKI_STUDY_BRIDGE__.resetCanonicalDataset('wall');
        await window.__BUNKI_STUDY_BRIDGE__.ensureCanonicalSheetData({ needPartsGraph: false, rerender: false });
        return window.__BUNKI_STUDY_BRIDGE__.getCanonicalDataState();
      });
      await page.unroute('**/sky/star7/wall.json');
      expect(badWallState.datasets.wall).toBe(false);
      expect(badWallState.loaded).toBe(false);

      // 9. Item #9: Cold Poster `lightStarInFsrs('丐')` on a FRESH page (without prewarming deck host!) succeeds!
      const coldPosterCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const coldPosterPage = await coldPosterCtx.newPage();
      try {
        await coldPosterPage.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
        await coldPosterPage.waitForFunction(
          () => document.body.dataset.ready === '1' && Boolean(window.__BUNKI_STUDY_BRIDGE__?.getPosterHost),
          null,
          { timeout: 25000 },
        );
        const coldPosterResult = await coldPosterPage.evaluate(async () => {
          const wallLoadedBefore = window.__BUNKI_STUDY_BRIDGE__.getCanonicalDataState().datasets.wall;
          const poster = window.__BUNKI_STUDY_BRIDGE__.getPosterHost();
          const before = poster.getKanjiStanding('丐');
          const lit = await poster.lightStarInFsrs('丐');
          const after = poster.getKanjiStanding('丐');
          return { wallLoadedBefore, before, lit, after };
        });
        expect(coldPosterResult.wallLoadedBefore).toBe(false);
        expect(coldPosterResult.before.kept).toBe(false);
        expect(coldPosterResult.lit).toBe(true);
        expect(coldPosterResult.after.kept).toBe(true);
        expect(coldPosterResult.after.started).toBe(true);
      } finally {
        await coldPosterCtx.close();
      }

      // 10. Item #13b: Partial catalog failure — Wall succeeds while kanji-indexes + SKIP fail;
      //     opening non-Wall kanji `㐆` MUST keep `.skip-retry` Retry visible!
      const partialCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const partialPage = await partialCtx.newPage();
      await partialPage.route(/kanji-indexes\.json|kanjidic|skip/i, async (route) => {
        if (route.request().url().endsWith('.json')) {
          await route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
        } else {
          await route.continue();
        }
      });
      try {
        await partialPage.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
        await partialPage.waitForFunction(() => Boolean(window.__BUNKI_OPEN_ENTRY?.has('kanji', '㐆')), null, { timeout: 20000 });
        await partialPage.evaluate(() => window.__BUNKI_OPEN_ENTRY.open('kanji', '㐆'));
        await partialPage.waitForSelector('#sheet .skip-retry', { timeout: 15000 });
        const partialText = await partialPage.locator('#sheet').textContent();
        expect(partialText || '').not.toContain('This kanji is not in this layer');
      } finally {
        await partialCtx.close();
      }

      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 120000);

  it('verifies Round 5 invariants: deferred job learner binding, quota-safe durable migration, exact chronological request->undo->re-request order, unbounded 501+ pairing outbox across reload, ISO suppression normalization & effective suppressedActionIds, pre-warmup confirmed manual card + pre-admission Undo + Discard race + UI error toast, live summary(kotoba-master), and partial-load 㐆 open + detached settle remount', async () => {
    const { context, page, errors } = await openCorridorPage({ width: 1440, height: 900 });
    try {
      // 1. Item #1: Deferred draft jobs stay bound to their request's verified learner/environment across await:
      //    (a) Switch to Learner B BEFORE A's job starts -> B's generator is NOT called & B gets 0 drafts
      //    (b) Switch to Learner B AFTER A's pre-warmup request migrated -> A's migrated draft still finishes 'ready'!
      const item1 = await page.evaluate(`(async () => {
        const ij = await import('/vendor/shared-study-engine/client/player/intent-journal.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevLoader = window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__;
        const ls = globalThis.localStorage;
        const cleanPrefix = (p) => { for (const k of Object.keys(ls)) if (k.startsWith(p)) ls.removeItem(k); };
        cleanPrefix('bunki.intent-journal.v1:prewarmup:r5a:');

        let genACalls = 0;
        let genBCalls = 0;
        let resolveA2;
        const journalA1 = ij.createLocalIntentJournal({ storage: null, learner: 'r5-learner-a1', installId: 'inst-a1' });
        const adapterA1 = {
          identity: { environment: 'r5a', learner: 'r5-learner-a1', installation: 'inst-a1' },
          catalog: [],
          backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
          intentJournal: journalA1,
          intentStorage: null,
          requestCardDraft: async (req) => {
            genACalls += 1;
            return { word: req.surface, surface: req.surface, reading: req.reading, meaning: 'from-a', status: 'ready' };
          },
        };
        const journalB = ij.createLocalIntentJournal({ storage: null, learner: 'r5-learner-b', installId: 'inst-b' });
        const adapterB = {
          identity: { environment: 'r5a', learner: 'r5-learner-b', installation: 'inst-b' },
          catalog: [],
          backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
          intentJournal: journalB,
          intentStorage: null,
          requestCardDraft: async (req) => {
            genBCalls += 1;
            return { word: req.surface, surface: req.surface, reading: req.reading, meaning: 'from-b', status: 'ready' };
          },
        };

        // Case (a): A1 starts card-request, then IMMEDIATELY switch to B before microtask starts!
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapterA1);
        const bridgeA1 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        await bridgeA1.dispatchIntentAction({ type: 'card-request', surface: '黎明', reading: 'れいめい', contextSentence: 'Aの文。' });
        window.bunkiSharedStudyHost = {
          identity: { environment: 'r5a', learner: 'r5-learner-b', installation: 'inst-b' },
          requestCardDraft: adapterB.requestCardDraft,
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapterB);
        await new Promise((r) => setTimeout(r, 30));

        // Case (b): Deferred job started on A2 stays bound to journalA2 even after switching to B while in flight!
        const journalA2 = ij.createLocalIntentJournal({ storage: null, learner: 'r5-learner-a2', installId: 'inst-a2' });
        const adapterA2 = {
          identity: { environment: 'r5a', learner: 'r5-learner-a2', installation: 'inst-a2' },
          catalog: [],
          backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
          intentJournal: journalA2,
          intentStorage: null,
          requestCardDraft: (req) => new Promise((res) => {
            resolveA2 = () => res({ word: req.surface, surface: req.surface, reading: req.reading, meaning: 'bound-a2', status: 'ready' });
          }),
        };
        window.bunkiSharedStudyHost = { identity: adapterA2.identity };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapterA2);
        const bridgeA2 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        await bridgeA2.dispatchIntentAction({ type: 'card-request', surface: '刹那', reading: 'せつな', contextSentence: 'A2の文。' });
        await new Promise((r) => setTimeout(r, 15));
        // Switch away to Learner B BEFORE A2's deferred job finishes!
        window.bunkiSharedStudyHost = { identity: adapterB.identity, requestCardDraft: adapterB.requestCardDraft };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapterB);
        resolveA2();
        await new Promise((r) => setTimeout(r, 30));

        const a1Draft = journalA1.readDrafts().find((d) => d.surface === '黎明') || null;
        const a2Draft = journalA2.readDrafts().find((d) => d.surface === '刹那') || null;
        const bDraftCount = journalB.readDrafts().length;

        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));

        return {
          genACalls,
          genBCalls,
          a1Status: a1Draft?.status || null,
          a1Meaning: a1Draft?.meaning || null,
          a2Status: a2Draft?.status || null,
          a2Meaning: a2Draft?.meaning || null,
          bDraftCount,
        };
      })()`);
      expect(item1.genACalls).toBe(1);
      expect(item1.genBCalls).toBe(0);
      expect(item1.a1Status).toBe('ready');
      expect(item1.a1Meaning).toBe('from-a');
      expect(item1.a2Status).toBe('ready');
      expect(item1.a2Meaning).toBe('bound-a2');
      expect(item1.bDraftCount).toBe(0);

      // 2. Architecture 1 FIFO ordering + chronological request->undo->re-request + failed warmup retry +
      //    standalone full-localStorage error surfacing (zero silent null degradation!)
      const items2And3 = await page.evaluate(`(async () => {
        const ij = await import('/vendor/shared-study-engine/client/player/intent-journal.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevLoader = window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__;

        // (a) FIFO ordering: warm-up pin -> live unpin executes strictly in order (ends unpinned!)
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const fifoJournal = ij.createLocalIntentJournal({ storage: null, learner: 'r5-fifo', installId: 'inst-fifo' });
        const fifoAdapter = {
          identity: { environment: 'r5fifo', learner: 'r5-fifo', installation: 'inst-fifo' },
          catalog: [],
          backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
          intentJournal: fifoJournal,
          intentStorage: null,
        };
        let resolveFifo;
        let failFirst = true;
        window.bunkiSharedStudyHost = { identity: fifoAdapter.identity };
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => {
          if (failFirst) { failFirst = false; return Promise.reject(new Error('transient-net-err')); }
          return new Promise((res) => { resolveFifo = () => res(fifoAdapter); });
        };
        const bFail = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const firstErr = await bFail.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:順序' }).then(() => null, (e) => e?.message || 'err');
        // Retry cleanly after failed warmup!
        const bWarm = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const pPin = bWarm.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:順序' });
        const pReq1 = bWarm.dispatchIntentAction({ type: 'card-request', surface: '齟齬', reading: 'そご', contextSentence: '意見の齟齬。', generateDraft: false });
        resolveFifo();
        const [, r1] = await Promise.all([pPin, pReq1]);
        const liveFifo = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        await liveFifo.dispatchIntentAction({ type: 'queue-unpin', taskKey: 'word:順序' });
        await liveFifo.dispatchIntentAction({ type: 'undo', targetCmdId: r1.cmdId });
        await liveFifo.dispatchIntentAction({ type: 'card-request', surface: '齟齬', reading: 'そご', contextSentence: '意見の齟齬。', generateDraft: false });
        const proj = fifoJournal.readProjection();
        const sogoReq = Object.values(proj.cardRequests || {}).find((r) => r.surface === '齟齬') || null;

        // (b) Standalone unpaired mode with quota-full localStorage MUST NOT degrade silently to storage=null:
        //     addCapture retains capture in memory, exposes persistError, and familiarity tap surfaces calm error toast!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.bunkiSharedStudyHost = null;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = null;
        const origSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function () {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        };
        let quotaCap = null;
        let retainedInRead = false;
        try {
          const standaloneBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
          quotaCap = standaloneBridge.addCapture({ kind: 'unknown', surface: '満杯語', reading: 'まんぱいご', contextSentence: '例文' });
          retainedInRead = standaloneBridge.readCaptures().some((c) => c.surface === '満杯語');
        } finally {
          Storage.prototype.setItem = origSetItem;
        }

        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));

        return {
          firstErr,
          pinnedAfterFifoUnpin: proj.pinnedTaskKeys.includes('word:順序'),
          sogoStatus: sogoReq?.status || null,
          entryTypes: fifoJournal.readEntries().map((e) => e.type),
          hadPersistError: Boolean(quotaCap?.persistError),
          retainedInRead,
        };
      })()`);
      expect(items2And3.firstErr).toBe('transient-net-err');
      expect(items2And3.pinnedAfterFifoUnpin).toBe(false);
      expect(items2And3.sogoStatus).toBe('requested');
      expect(items2And3.entryTypes).toEqual(['queue-pin', 'card-request', 'queue-unpin', 'undo', 'card-request']);
      expect(items2And3.hadPersistError).toBe(true);
      expect(items2And3.retainedInRead).toBe(true);

      // 3. Architecture 1 generation isolation: same installation switching pairing generation (g1 -> g2)
      //    aborts g1's pending warmup capture/pin cleanly with 'shared-host-superseded' (0 cross-generation leak)!
      const item4 = await page.evaluate(`(async () => {
        const ij = await import('/vendor/shared-study-engine/client/player/intent-journal.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevLoader = window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__;

        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        let resolveGenSwap;
        const hostGen = {
          kind: 'bunki-paired-study/v1',
          identity: { environment: 'prod', learner: 'paired-learner-a', installation: 'r5-pair-gen', generation: 'gen-1' },
          pairingId: 'r5-pair-gen',
          pairingRef: 'prod|paired-learner-a|r5-pair-gen|gen-1',
        };
        const deliveredGen2 = [];
        const adapterGen2 = {
          identity: { environment: 'prod', learner: 'paired-learner-a', installation: 'r5-pair-gen', generation: 'gen-2' },
          pairingId: 'r5-pair-gen',
          pairingRef: 'prod|paired-learner-a|r5-pair-gen|gen-2',
          catalog: [],
          backend: {
            readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }),
            capture: async (_a, c) => {
              deliveredGen2.push(c.surface);
              return { kind: 'durable', persisted: true, eventId: 'ev-g2-' + deliveredGen2.length };
            },
          },
          intentJournal: ij.createLocalIntentJournal({ storage: null, learner: 'paired-learner-a', installId: 'r5-pair-gen' }),
          intentStorage: null,
        };
        window.bunkiSharedStudyHost = hostGen;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => new Promise((res) => { resolveGenSwap = () => res(adapterGen2); });

        const warmGenBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const gen1CapErrP = warmGenBridge
          .addCapture({ kind: 'lookup', surface: '旧世代語', reading: 'きゅうせだいご', contextSentence: '世代1' })
          .then(() => null, (e) => e?.message || 'err');
        // Generation changes from gen-1 -> gen-2 before warmup resolves!
        hostGen.identity = { environment: 'prod', learner: 'paired-learner-a', installation: 'r5-pair-gen', generation: 'gen-2' };
        hostGen.pairingRef = 'prod|paired-learner-a|r5-pair-gen|gen-2';
        resolveGenSwap();
        const gen1CapErr = await gen1CapErrP;

        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));

        return {
          gen1CapErr,
          deliveredGen2Count: deliveredGen2.length,
        };
      })()`);
      expect(item4.gen1CapErr).toBe('shared-host-superseded');
      expect(item4.deliveredGen2Count).toBe(0);

      // 4. Items #6 & #7: ISO timestamps in suppressions & clearedSuppressions normalize before validation/digest,
      //    exclusive suppressionId matching never falls through to legacy key|at, AND Remove -> Undo -> reconcile
      //    restores received followup action status to 'added' (NOT 'suppressed')!
      const items6And7 = await page.evaluate(`(async () => {
        const core = await import('/modules/record-core.mjs');
        const ac = await import('/modules/assessment-core.mjs');
        const av2 = await import('/assessment-v2-controller.mjs');
        const al = await import('/assessment-learning.mjs');
        const af = await import('/assessment-finalization.mjs');
        const ar = await import('/assessment-received.mjs');
        const policy = {
          binding: { accountId: 'acct-r5', learnerId: 'learner-r5', sessionId: 'sess-r5' },
          schemaEpoch: 1,
          deletionEpoch: 0,
          mergePolicy: 'kairo-conservative-merge/1',
        };
        const scope = { accountId: policy.binding.accountId, learnerId: policy.binding.learnerId };
        const isoAt = '2026-12-09T14:30:00.000Z';
        const numAt = Date.parse(isoAt);
        const base = al.createAssessmentLearning(scope);

        const parsedIso = al.parseAssessmentLearning(
          {
            ...base,
            suppressions: [{ key: 'word:博物館', at: isoAt, reason: 'removed', suppressionId: 'supp-iso-1' }],
            clearedSuppressions: [{ key: 'word:博物館', at: isoAt, reason: 'removed', suppressionId: 'supp-iso-1' }],
          },
          scope,
        );
        const parsedNum = al.parseAssessmentLearning(
          {
            ...base,
            suppressions: [{ key: 'word:博物館', at: numAt, reason: 'removed', suppressionId: 'supp-iso-1' }],
            clearedSuppressions: [{ key: 'word:博物館', at: numAt, reason: 'removed', suppressionId: 'supp-iso-1' }],
          },
          scope,
        );
        const isoDigest = core.encodeLocalJson(parsedIso).sha256;
        const numDigest = core.encodeLocalJson(parsedNum).sha256;

        // Genuine sender device finishes an assessment missing word:博物館, producing real
        // assessment.result/2 + learning.followup/2 replica operations -> recipient receives & reconciles!
        const suffix = Date.now() + '-' + Math.random().toString(36).slice(2, 6);
        const rights = ac.unknownAssessmentRights();
        const provenance = { kind: 'original-human', authorRef: 'synthetic-r5', processRef: null, sources: [] };
        const editorial = { status: 'ai-reviewed-practice', policyVersion: 'synthetic-test-only', decisionRevisionIds: ['synthetic:no-content-approval'] };
        const item = ac.createItemVersion({
          format: 'kairo-assessment-item', v: 1, id: 'item-haku', provenance, rights, skill: 'vocabulary', task: 'synthetic-choice',
          prompt: '博物館の読み方。', translatedInstruction: null, rationale: 'Synthetic test item.',
          passages: [], media: [], subjects: ['word:博物館'],
          response: { kind: 'selected', options: [{ id: 'a', text: 'はくぶつかん' }, { id: 'b', text: 'はくぶつか' }], answerOptionId: 'a' },
        });
        const form = ac.createFormVersion({
          format: 'kairo-assessment-form', v: 1, id: 'form:r5-synth', provenance, rights,
          title: 'Synthetic R5', exam: { family: 'jlpt', track: 'N2' }, scope: 'short-practice', blueprintId: null,
          items: [item], passages: [], media: [],
          sections: [{ id: 'vocab', title: 'Vocab', skill: 'vocabulary', itemIds: ['item-haku'] }],
          timingBlocks: [{ id: 'block:vocab', sectionIds: ['vocab'], durationMs: 60000,
            clock: 'elapsed-including-interruptions', authority: { kind: 'authoring-rule', ruleId: 'fixture/v1' } }],
          authoring: { policyVersion: 'fixture/v1', countsAre: 'authoring-rules', requirements: [] },
        });
        const tStart = Date.parse('2026-12-09T14:00:00.000Z');
        let lib = av2.startAssessmentV2(av2.createAssessmentLibraryV2({ scope }), form, {
          scope, attemptId: 'att:r5', mode: 'timed', now: tStart, clockSessionId: 'clk:r5', monotonicMs: 0, editorialAtStart: editorial,
        });
        lib = av2.commandAssessmentV2(lib, {
          scope, attemptId: 'att:r5', expectedRevisionId: av2.selectAssessmentV2(lib).attempt.revisionId,
          now: tStart + 100, clockSessionId: 'clk:r5', monotonicMs: 100, action: { kind: 'visit', itemId: 'item-haku' },
        });
        lib = av2.commandAssessmentV2(lib, {
          scope, attemptId: 'att:r5', expectedRevisionId: av2.selectAssessmentV2(lib).attempt.revisionId,
          now: tStart + 200, clockSessionId: 'clk:r5', monotonicMs: 200,
          action: { kind: 'answer', itemId: 'item-haku', response: { kind: 'selected', optionId: 'b' } },
        });

        const senderStore = await core.IndexedDbReplicationStore.open({
          databaseName: 'pr7-r5-sender-' + suffix, policy,
          actor: { deviceId: 'dev-sender', incarnationId: 'inc-sender' },
        });
        await senderStore.commitLocal({
          changeId: 'r5-sender-seed', binding: policy.binding, expectedRevision: 0,
          occurredAt: '2026-12-09T14:00:05.000Z',
          mutations: [
            { kind: 'put', collection: 'learner-record', id: 'current', value: { v: 2, taken: [], srs: {}, revlog: [], suspended: {}, assessmentLibraryV2: lib } },
            { kind: 'put', collection: 'learner-archive', id: 'current', value: { v: 1, rows: [] } },
          ],
          operations: [],
        });
        const senderSnap0 = await senderStore.snapshot();
        const resolveSubject = (subj) => subj === 'word:博物館' ? { t: 'word', id: '博物館', label: '博物館' } : null;
        const resolveForm = (ref) => ref?.sha256 === form.sha256 ? { form, editorialAtStart: editorial } : null;
        const finReq = af.prepareAssessmentFinalization({
          binding: policy.binding, snapshot: senderSnap0,
          meta: { changeId: 'r5-sender-fin', occurredAt: '2026-12-09T14:01:00.000Z' },
          input: {
            expectedRevision: senderSnap0.revision,
            scope,
            attemptId: 'att:r5',
            expectedRevisionId: av2.selectAssessmentV2(lib).attempt.revisionId,
            clockSessionId: 'clk:r5',
            monotonicMs: 60000,
            action: { kind: 'submit' },
          },
          resolveSubject,
        });
        await senderStore.commitLocal(finReq);
        const senderOps = (await senderStore.snapshot()).outbox.toSorted((a, b) => a.actor.sequence - b.actor.sequence);

        // Recipient receives sender's operations and reconciles -> adds card with assessmentReceived.actions[0].status === 'added'
        const st = await core.IndexedDbReplicationStore.open({
          databaseName: 'pr7-r5-supp-' + suffix, policy,
          actor: { deviceId: 'dev-r5', incarnationId: 'inc-r5' },
        });
        await st.commitLocal({
          changeId: 'r5-rec-seed', binding: policy.binding, expectedRevision: 0,
          occurredAt: '2026-12-09T14:01:05.000Z',
          mutations: [
            { kind: 'put', collection: 'learner-record', id: 'current', value: { v: 2, taken: [], deepWords: {}, lists: {}, srs: {}, revlog: [], suspended: {} } },
            { kind: 'put', collection: 'learner-archive', id: 'current', value: { version: 1, turns: [] } },
          ],
          operations: [],
        });
        await st.commitReceive({
          deliveryId: 'r5-deliv-1', expectedRevision: (await st.snapshot()).revision,
          delivery: { binding: policy.binding, operations: senderOps },
          checkpoint: { channelId: 'ch-r5', expected: null, next: 'cp-1' },
        });
        const snapRec1 = await st.snapshot();
        const recPlan1 = ar.prepareAssessmentReconciliation({
          binding: policy.binding, snapshot: snapRec1,
          meta: { changeId: 'r5-reconcile-init', occurredAt: '2026-12-09T14:02:00.000Z' },
          resolveForm, resolveSubject,
        });
        await st.commitLocal(recPlan1);
        const snapAdded = await st.snapshot();
        const recAdded = snapAdded.documents.find((d) => d.collection === 'learner-record').value;
        const addedCardRow = recAdded.taken.find((r) => r.id === '博物館');
        const statusInitial = recAdded.assessmentReceived?.actions?.[0]?.status || null;

        // Recipient removes the received followup card -> creates learning.suppress/2 with suppressionId s1Id
        const remCmd = af.prepareAssessmentSuppression({
          binding: policy.binding, snapshot: snapAdded,
          meta: { changeId: 'r5-rem', occurredAt: isoAt },
          input: { expectedRevision: snapAdded.revision, scope, kind: 'remove', key: 'word:博物館' },
        });
        await st.commitLocal(remCmd);
        const snapAfterRem = await st.snapshot();
        const op1 = snapAfterRem.replica.operations.find((o) => o.payload?.kind === 'learning.suppress/2');
        const s1Id = op1.payload.suppressionId;
        const recAfterRem = snapAfterRem.documents.find((d) => d.collection === 'learner-record').value;

        // Exclusive suppressionId check: clearing a DIFFERENT suppressionId at the SAME (key, numAt) MUST NOT clear op1!
        const wrongClearPatch = al.clearRemovedSuppression(
          recAfterRem,
          { key: 'word:博物館', at: numAt, reason: 'removed', suppressionId: 'different-id' },
          { preserveExisting: true },
        );
        const snapWrongClear = {
          ...snapAfterRem,
          documents: snapAfterRem.documents.map((d) =>
            d.collection === 'learner-record'
              ? { ...d, value: { ...recAfterRem, taken: [addedCardRow], ...wrongClearPatch } }
              : d,
          ),
        };
        const planWrong = ar.prepareAssessmentReconciliation({
          binding: policy.binding, snapshot: snapWrongClear,
          meta: { changeId: 'r5-rec-wrong', occurredAt: '2026-12-09T14:30:02.000Z' },
          resolveForm, resolveSubject,
        });
        const recWrong = planWrong?.mutations?.find((m) => m.collection === 'learner-record')?.value || null;

        // Undo with exact suppressionId s1Id and reconcile -> card survives AND received action status returns to 'added'!
        const rightClearPatch = al.clearRemovedSuppression(
          recAfterRem,
          { key: 'word:博物館', at: isoAt, reason: 'removed', suppressionId: s1Id },
        );
        await st.commitLocal({
          changeId: 'r5-undo-right', binding: policy.binding, expectedRevision: snapAfterRem.revision,
          occurredAt: '2026-12-09T14:30:03.000Z',
          mutations: [{ kind: 'put', collection: 'learner-record', id: 'current', value: { ...recAfterRem, taken: [addedCardRow], ...rightClearPatch } }],
          operations: [],
        });
        const snapBeforeReconcile = await st.snapshot();
        const planRight = ar.prepareAssessmentReconciliation({
          binding: policy.binding, snapshot: snapBeforeReconcile,
          meta: { changeId: 'r5-rec-right', occurredAt: '2026-12-09T14:30:04.000Z' },
          resolveForm, resolveSubject,
        });
        if (planRight) await st.commitLocal(planRight);
        const recRight = (await st.snapshot()).documents.find((d) => d.collection === 'learner-record').value;
        const followupActionStatus = recRight.assessmentReceived?.actions?.[0]?.status || null;
        await senderStore.close();
        await st.close();

        return {
          isoDigest,
          numDigest,
          isoAtNormalized: parsedIso.suppressions[0]?.at,
          isoClearedAtNormalized: parsedIso.clearedSuppressions?.[0]?.at,
          statusInitial,
          wrongClearKeptSupp: (recWrong?.assessmentLearning?.suppressions || []).some((s) => s.suppressionId === s1Id),
          rightClearSuppCount: (recRight?.assessmentLearning?.suppressions || []).length,
          rightClearCardKept: Boolean(recRight?.taken?.some((r) => r.id === '博物館')),
          followupActionStatus,
        };
      })()`);
      expect(items6And7.isoDigest).toBe(items6And7.numDigest);
      expect(typeof items6And7.isoAtNormalized).toBe('number');
      expect(typeof items6And7.isoClearedAtNormalized).toBe('number');
      expect(items6And7.statusInitial).toBe('added');
      expect(items6And7.wrongClearKeptSupp).toBe(true);
      expect(items6And7.rightClearSuppCount).toBe(0);
      expect(items6And7.rightClearCardKept).toBe(true);
      expect(items6And7.followupActionStatus).toBe('added');

      // 5. Items #8, #9, #10, #11:
      //    - Pre-warmup confirmed draft (齟齬／そご) migrates into real backend manual card -> in backend.queue() & adapter.begin() succeeds!
      //    - adapter.summary('kotoba-master') accurately counts confirmed manual cards (words & fresh)!
      //    - Pre-admission Undo withdraws newly introduced manual card from backend.queue() (and re-confirm restores it)!
      //    - Async add-to-study raced with discard preserves terminal discard & excludes card from backend.queue()!
      //    - Rejected async UI callback surfaces calm toast with 0 unhandled promise rejections!
      const items8To11 = await page.evaluate(`(async () => {
        const ssa = await import('/study-engine-adapter.mjs');
        const ssc = await import('/shared-study-content.mjs');
        const sss = await import('/shared-study-storage.mjs');
        const eng = await import('/vendor/shared-study-engine/client/engine.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevLoader = window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__;
        const ls = globalThis.localStorage;
        const cleanPrefix = (p) => { for (const k of Object.keys(ls)) if (k.startsWith(p)) ls.removeItem(k); };
        cleanPrefix('bunki.intent-journal.v1:prewarmup:test-r5m:');
        cleanPrefix('bunki-shared-study:intent-journal:v1:test-r5m:');

        // (a) Real createBunkiStudyAdapter with daily permits granted!
        const { content } = await ssc.loadSharedContent();
        const storage = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r5-manual-' + Date.now() });
        const t0 = Date.now();
        const realAdapter = await ssa.createBunkiStudyAdapter({
          content,
          storage,
          identity: { learner: 'test-r5m-learner', environment: 'test-r5m', installation: 'inst-r5m', mode: 'fresh' },
          initialize: async ({ store }) => {
            const event = {
              v: 4, id: '@server:1', learner: 'test-r5m-learner', install: '@server', dseq: 1, base: 0,
              ts: t0, epoch: 0, policy: 'nsrs-policy-v1', type: 'permit-grant',
              data: { install: 'inst-r5m', permitIds: ['p1', 'p2', 'p3', 'p4', 'p5'], ...eng.dayBounds(t0, 'Asia/Tokyo') },
            };
            await store.reconcile({ events: [{ seq: 1, rt: t0, authority: 'server', event, bodyHash: eng.payloadHash(event) }], head: 1 });
          },
        });
        const summaryBefore = await realAdapter.summary('kotoba-master');

        // Adopt realAdapter & confirm 齟齬 directly -> creates real backend manual card!
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(realAdapter);
        const liveBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const sogoReq = await liveBridge.dispatchIntentAction({
          type: 'card-request',
          surface: '齟齬',
          reading: 'そご',
          contextSentence: '意見の齟齬が生じた。',
          generateDraft: false,
        });
        liveBridge.intentJournal.updateDraft('draft:' + sogoReq.cmdId, {
          draftId: 'draft:' + sogoReq.cmdId,
          requestCmdId: sogoReq.cmdId,
          word: '齟齬',
          surface: '齟齬',
          reading: 'そご',
          meaning: 'discrepancy',
          sentenceJa: '意見の齟齬が生じた。',
          taskKey: 'word:齟齬|そご',
          status: 'ready',
        });
        await liveBridge.dispatchIntentAction({
          type: 'draft-confirm',
          draftId: 'draft:' + sogoReq.cmdId,
          disposition: 'save-and-study-next',
        });
        await realAdapter.backend.refresh();
        const sogoDraftAfterAdopt = realAdapter.intentJournal.readDrafts().find((d) => d.surface === '齟齬') || null;
        const sogoTaskKey = sogoDraftAfterAdopt?.taskKey || null;
        const queueAfterAdopt = realAdapter.backend.queue({ module: 'kotoba' }).map((e) => e.taskKey);
        const beginSogoAttempt = sogoTaskKey ? realAdapter.begin(sogoTaskKey) : null;

        // Confirm 2 more manual cards (試験語甲, 試験語乙) -> summary('kotoba-master') counts all 3!
        const confirmManual = async (surface, reading, meaning, sentenceJa) => {
          const req = await liveBridge.dispatchIntentAction({ type: 'card-request', surface, reading, contextSentence: sentenceJa, generateDraft: false });
          const did = 'draft:' + req.cmdId;
          liveBridge.intentJournal.updateDraft(did, { draftId: did, requestCmdId: req.cmdId, word: surface, surface, reading, meaning, sentenceJa, status: 'ready' });
          const conf = await liveBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: did, disposition: 'add-to-study' });
          const d = liveBridge.intentJournal.readDrafts().find((x) => x.draftId === did);
          return { draftId: did, confirmCmdId: conf?.cmdId || null, taskKey: d?.taskKey || null };
        };
        await confirmManual('試験語甲', 'しけんごこう', 'manual word A', '試験語甲の例文。');
        const setsuna = await confirmManual('試験語乙', 'しけんごおつ', 'manual word B', '試験語乙の例文。');
        const summaryWith3 = await realAdapter.summary('kotoba-master');

        // Item #9: Pre-admission Undo on 試験語乙 MUST withdraw it from backend.queue()!
        await liveBridge.dispatchIntentAction({ type: 'undo', targetCmdId: setsuna.confirmCmdId });
        const queueAfterUndo = realAdapter.backend.queue({ module: 'kotoba' }).map((e) => e.taskKey);
        // Re-confirming 試験語乙 MUST restore it to backend.queue()!
        await liveBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: setsuna.draftId, disposition: 'add-to-study' });
        const queueAfterReconfirm = realAdapter.backend.queue({ module: 'kotoba' }).map((e) => e.taskKey);

        // Item #10a: Async add-to-study raced with discard serializes inside single FIFO lock ->
        //            preserves terminal discard & keeps card out of queue!
        const origCreate = realAdapter.backend.createManualCard;
        let releaseRacedCreate;
        const racedAdapter = {
          ...realAdapter,
          backend: {
            ...realAdapter.backend,
            createManualCard: (payload) => {
              if (payload.word === '試験語一') {
                return new Promise((resolve) => {
                  releaseRacedCreate = () => resolve(origCreate(payload));
                });
              }
              return origCreate(payload);
            },
          },
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(racedAdapter);
        const racedBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const rRace = await racedBridge.dispatchIntentAction({ type: 'card-request', surface: '試験語一', reading: 'しけんごいち', contextSentence: '試験語一の例文。', generateDraft: false });
        const raceDraftId = 'draft:' + rRace.cmdId;
        racedBridge.intentJournal.updateDraft(raceDraftId, {
          draftId: raceDraftId, requestCmdId: rRace.cmdId, word: '試験語一', surface: '試験語一', reading: 'しけんごいち',
          meaning: 'test term one', sentenceJa: '試験語一の例文。', status: 'ready',
        });
        const addPromise = racedBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: raceDraftId, disposition: 'add-to-study' });
        await new Promise((r) => setTimeout(r, 15));
        const discardPromise = racedBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: raceDraftId, disposition: 'discard' });
        releaseRacedCreate();
        await Promise.all([addPromise, discardPromise]);
        const raceDisposition = realAdapter.intentJournal.readProjection().drafts[raceDraftId]?.disposition || null;
        const aimaiInQueue = realAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.term === '試験語一' || e.form === '試験語一');

        // Item #10b: Rejected async UI callback surfaces calm toast with 0 unhandled rejections!
        let unhandledCount = 0;
        const onUnhandled = () => { unhandledCount += 1; };
        window.addEventListener('unhandledrejection', onUnhandled);
        const failAdapter = {
          ...realAdapter,
          backend: {
            ...realAdapter.backend,
            catalogEntries: () => [],
            createManualCard: () => Promise.reject(new Error('backend-write-rejected')),
          },
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(failAdapter);
        const failBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const rFail = await failBridge.dispatchIntentAction({ type: 'card-request', surface: '会う', reading: 'あう', contextSentence: '駅で会う。', generateDraft: false });
        const failDraftId = 'draft:' + rFail.cmdId;
        failBridge.intentJournal.updateDraft(failDraftId, {
          draftId: failDraftId, requestCmdId: rFail.cmdId, word: '会う', surface: '会う', reading: 'あう',
          meaning: 'to meet', sentenceJa: '駅で会う。', taskKey: 'word:会う|あう', status: 'ready',
        });
        window.__BUNKI_OPEN_ENTRY.open('word', '会う');
        await new Promise((r) => setTimeout(r, 80));
        const failAddBtn = document.querySelector('[data-word-action="draft-add-to-study"]');
        // Dispatch pointerdown like a real user click so __BUNKI_OPEN_ENTRY.open's 700ms ghost-click guard clears deterministically!
        failAddBtn?.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true, isPrimary: true }));
        failAddBtn?.click();
        let toastVisibleText = '';
        for (let t = 0; t < 20; t += 1) {
          toastVisibleText =
            document.querySelector('#reader-toast')?.textContent ||
            document.querySelector('.reader-toast')?.textContent ||
            '';
          if (toastVisibleText.includes('Could not save') || toastVisibleText.includes('保存できませんでした')) break;
          await new Promise((r) => setTimeout(r, 50));
        }
        window.removeEventListener('unhandledrejection', onUnhandled);

        realAdapter.backend.dispose();
        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));
        cleanPrefix('bunki.intent-journal.v1:prewarmup:test-r5m:');
        cleanPrefix('bunki-shared-study:intent-journal:v1:test-r5m:');

        return {
          sogoTaskKey,
          sogoInQueue: Boolean(sogoTaskKey && queueAfterAdopt.includes(sogoTaskKey)),
          beginSogoOk: Boolean(beginSogoAttempt && beginSogoAttempt.taskKey === sogoTaskKey),
          summaryBeforeWords: summaryBefore.words,
          summaryWith3Words: summaryWith3.words,
          summaryWith3Fresh: summaryWith3.fresh,
          setsunaExcludedAfterUndo: Boolean(setsuna.taskKey && !queueAfterUndo.includes(setsuna.taskKey)),
          setsunaRestoredAfterReconfirm: Boolean(setsuna.taskKey && queueAfterReconfirm.includes(setsuna.taskKey)),
          raceDisposition,
          aimaiInQueue,
          hadFailAddBtn: Boolean(failAddBtn),
          unhandledCount,
          toastHasCalmError: toastVisibleText.includes('Could not save') || toastVisibleText.includes('保存できませんでした'),
        };
      })()`);
      expect(items8To11.sogoTaskKey).toBeTruthy();
      expect(items8To11.sogoTaskKey).not.toBe('word:齟齬|そご');
      expect(items8To11.sogoInQueue).toBe(true);
      expect(items8To11.beginSogoOk).toBe(true);
      expect(items8To11.summaryWith3Words).toBeGreaterThanOrEqual(items8To11.summaryBeforeWords + 3);
      expect(items8To11.summaryWith3Fresh).toBeGreaterThanOrEqual(3);
      expect(items8To11.setsunaExcludedAfterUndo).toBe(true);
      expect(items8To11.setsunaRestoredAfterReconfirm).toBe(true);
      expect(items8To11.raceDisposition).toBe('discard');
      expect(items8To11.aimaiInQueue).toBe(false);
      expect(items8To11.hadFailAddBtn).toBe(true);
      expect(items8To11.unhandledCount).toBe(0);
      expect(items8To11.toastHasCalmError).toBe(true);

      // 6. Item #12: Partial catalog failure (Wall loaded, kanji-indexes + SKIP failed) MUST keep 㐆 openable
      //    via public window.__BUNKI_OPEN_ENTRY.has('kanji', '㐆') with .skip-retry reachable, AND an async
      //    lookup settling while the sheet is detached MUST apply immediately on remountKanjiSheetResources!
      const partialCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const partialPage = await partialCtx.newPage();
      await partialPage.route(/kanji-indexes\.json|kanjidic|skip/i, async (route) => {
        if (route.request().url().endsWith('.json')) {
          await route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
        } else {
          await route.continue();
        }
      });
      try {
        await partialPage.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
        await partialPage.waitForFunction(
          () => Boolean(document.body.dataset.ready === '1' && window.__BUNKI_STUDY_BRIDGE__?.getCanonicalDataState),
          null,
          { timeout: 20000 },
        );
        await partialPage.evaluate(() => window.__BUNKI_STUDY_BRIDGE__.ensureCanonicalSheetData({ needPartsGraph: false, rerender: false }));
        const gateCheck = await partialPage.evaluate(() => ({
          wallLoaded: window.__BUNKI_STUDY_BRIDGE__.getCanonicalDataState().datasets.wall,
          indexesLoaded: window.__BUNKI_STUDY_BRIDGE__.getCanonicalDataState().datasets.kanjiIndexes,
          hasUnresolvedHan: window.__BUNKI_OPEN_ENTRY.has('kanji', '㐆'),
        }));
        expect(gateCheck.wallLoaded).toBe(true);
        expect(gateCheck.indexesLoaded).toBe(false);
        expect(gateCheck.hasUnresolvedHan).toBe(true);
        await partialPage.evaluate(() => window.__BUNKI_OPEN_ENTRY.open('kanji', '㐆'));
        await partialPage.waitForSelector('#sheet .skip-retry', { timeout: 15000 });
      } finally {
        await partialCtx.close();
      }

      const detachedSettleCheck = await page.evaluate(`(async () => {
        const ks = await import('/modules/kanji-sheet.mjs');
        let resolveLoad;
        let resolvedNow = false;
        const sheet = document.createElement('div');
        ks.renderCanonicalKanjiSheet(
          sheet,
          { t: 'kanji', id: '㐆' },
          {
            bi: () => true,
            kanjiDataLoaded: false,
            isKanjiLookupReady: () => resolvedNow,
            getSkipKanji: () => (resolvedNow ? { c: '㐆', on: ['イン'], kun: [], m: 'follow', st: 9 } : null),
            loadMissingKanjiData: () => new Promise((res) => {
              resolveLoad = () => { resolvedNow = true; res(); };
            }),
          },
        );
        const loadingWhileDetached = Boolean(sheet.querySelector('.skip-status'));
        // Settle lookup WHILE sheet is STILL detached from document!
        resolveLoad();
        await new Promise((r) => setTimeout(r, 25));
        // Now attach to document & call remountKanjiSheetResources -> MUST render resolved sheet immediately!
        document.body.append(sheet);
        ks.remountKanjiSheetResources(sheet);
        const hasResolvedAfterRemount = Boolean(sheet.querySelector('.canonical-kanji-sheet[data-canonical-kanji-sheet="㐆"]'));
        const stillLoadingAfterRemount = Boolean(sheet.querySelector('.skip-status'));
        sheet.remove();
        return { loadingWhileDetached, hasResolvedAfterRemount, stillLoadingAfterRemount };
      })()`);
      expect(detachedSettleCheck.loadingWhileDetached).toBe(true);
      expect(detachedSettleCheck.hasResolvedAfterRemount).toBe(true);
      expect(detachedSettleCheck.stillLoadingAfterRemount).toBe(false);

      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 120000);

  it('verifies Round 7 architectural closure invariants: single-source-of-truth warmup FIFO & isolation, standalone quota-full handling, callback-only & disposed-retry runtime caching, direct suppressionId, and single-lock draft confirm/undo/discard invariants', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    try {
      await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(
        () =>
          Boolean(
            window.__BUNKI_STUDY_BRIDGE__?.adoptSharedStudyAdapter &&
              window.__BUNKI_OPEN_ENTRY?.has('word', '会う'),
          ),
        null,
        { timeout: 25000 },
      );

      // 1. Architecture 1 (Codex #1-#8): Cross-env draft-generator isolation, cold-start identity-less host
      //    FIFO warmup pin + capture -> live unpin with ZERO shadow localStorage keys, standalone quota-full
      //    localStorage retention + calm toast with zero unhandled rejections, and studyPairingIdentity shape!
      const arch1 = await page.evaluate(`(async () => {
        const ij = await import('/vendor/shared-study-engine/client/player/intent-journal.mjs');
        const ssp = await import('/shared-study-pairing.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevLoader = window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__;
        const ls = globalThis.localStorage;
        const unhandled = [];
        const onRej = (ev) => { unhandled.push(String(ev.reason?.message || ev.reason || 'unhandled')); };
        window.addEventListener('unhandledrejection', onRej);

        // (a) Verified (r7-qa, alice) live adapter MUST NOT invoke r7-prod/alice OR identity-less host draft hook!
        const qaJournal = ij.createLocalIntentJournal({ storage: null, learner: 'alice', installId: 'inst-qa' });
        const qaAdapter = {
          identity: { environment: 'r7-qa', learner: 'alice', installation: 'inst-qa' },
          catalog: [],
          backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
          intentJournal: qaJournal,
          intentStorage: null,
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(qaAdapter);
        const retainedQaBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const prodCalls = [];
        window.bunkiSharedStudyHost = {
          identity: { environment: 'r7-prod', learner: 'alice', installation: 'inst-prod' },
          requestCardDraft: async (req) => { prodCalls.push(req.contextSentence); return { status: 'ready' }; },
        };
        await retainedQaBridge.dispatchIntentAction({
          type: 'card-request',
          surface: '齟齬',
          reading: 'そご',
          contextSentence: 'QA秘密文1',
        }).catch(() => null);
        await new Promise((r) => setTimeout(r, 25));

        const anonHostCalls = [];
        window.bunkiSharedStudyHost = {
          requestCardDraft: async (req) => { anonHostCalls.push(req.contextSentence); return { status: 'ready' }; },
        };
        await retainedQaBridge.dispatchIntentAction({
          type: 'card-request',
          surface: '黎明',
          reading: 'れいめい',
          contextSentence: 'QA秘密文2',
        }).catch(() => null);
        await new Promise((r) => setTimeout(r, 25));

        // (b) Cold-start identity-less host ({ active: true }): warmup queue-pin + warmup addCapture
        //     followed by live queue-unpin triggered immediately on adapter-ready -> exact FIFO order
        //     and ZERO :prewarmup: / :warmup-meta / :pending-replica keys written to localStorage!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        let releaseColdLoader;
        const coldHost = { active: true };
        const coldJournal = ij.createLocalIntentJournal({ storage: null, learner: 'cold-alice', installId: 'inst-cold' });
        const coldCaptures = [];
        const coldAdapter = {
          identity: { environment: 'r7-cold', learner: 'cold-alice', installation: 'inst-cold', generation: 'g-cold-1' },
          catalog: [],
          backend: {
            readProjection: () => ({ tasks: {}, introductions: {}, captures: coldCaptures }),
            capture: async (_a, c) => {
              const id = 'ev-cold-' + (coldCaptures.length + 1);
              coldCaptures.push({ ...c, id, ts: Date.now() });
              return { kind: 'durable', persisted: true, eventId: id };
            },
          },
          intentJournal: coldJournal,
          intentStorage: null,
        };
        window.bunkiSharedStudyHost = coldHost;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () =>
          new Promise((r) => {
            releaseColdLoader = () => {
              window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = coldAdapter;
              window.dispatchEvent(new CustomEvent('bunki-shared-study-adapter-ready', { detail: { adapter: coldAdapter } }));
              r(coldAdapter);
            };
          });

        let liveUnpinPromise = null;
        const onReadyLiveUnpin = () => {
          liveUnpinPromise = window.__BUNKI_STUDY_BRIDGE__.getBridge().dispatchIntentAction({
            type: 'queue-unpin',
            taskKey: 'word:順番',
          });
        };
        window.addEventListener('bunki-shared-study-adapter-ready', onReadyLiveUnpin, { once: true });

        const coldBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const coldPinPromise = coldBridge.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:順番' });
        const coldCapPromise = coldBridge.addCapture({
          kind: 'lookup',
          surface: '順番',
          reading: 'じゅんばん',
          contextSentence: '順番を守る。',
        });
        const shadowKeysDuringWarmup = Object.keys(ls).filter((k) =>
          k.includes(':prewarmup:') || k.includes(':warmup-meta') || k.includes(':pending-replica'),
        );
        releaseColdLoader();
        await Promise.all([coldPinPromise, coldCapPromise]);
        if (liveUnpinPromise) await liveUnpinPromise;
        const coldEntryOrder = coldJournal.readEntries().map((e) => e.type);
        const coldPinnedAfterFifo = coldJournal.readProjection().pinnedTaskKeys.includes('word:順番');
        const coldReplicaHasSurface = coldCaptures.some((c) => c.surface === '順番');
        const shadowKeysAfterWarmup = Object.keys(ls).filter((k) =>
          k.includes(':prewarmup:') || k.includes(':warmup-meta') || k.includes(':pending-replica'),
        );

        // (c) Standalone unpaired mode under quota-full localStorage:
        //     - getBridgeStorageHandle() does NOT degrade silently to null
        //     - addCapture retains capture in memory & exposes persistError
        //     - clicking a WordSheet familiarity button shows calm toast with ZERO unhandled rejections!
        window.bunkiSharedStudyHost = null;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;
        const origSetItem = Storage.prototype.setItem;
        let quotaBridgeRetained = false;
        let quotaPersistErrorSet = false;
        let famBtnFound = false;
        let toastShownOnQuota = false;
        try {
          Storage.prototype.setItem = function () {
            throw new DOMException('Quota exceeded', 'QuotaExceededError');
          };
          const standaloneBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
          const cap = standaloneBridge.addCapture({
            kind: 'lookup',
            surface: '満杯語',
            reading: 'まんぱいご',
            contextSentence: '保存容量が満杯の文。',
          });
          quotaPersistErrorSet = Boolean(cap?.persistError);
          quotaBridgeRetained = standaloneBridge.readCaptures().some((c) => c.surface === '満杯語');

          await window.__BUNKI_OPEN_ENTRY.open('word', '会う');
          await new Promise((r) => setTimeout(r, 60));
          const famBtn = document.querySelector('#sheet .ws-sticky-footer [data-familiarity-tap="unknown"]');
          famBtnFound = Boolean(famBtn);
          if (famBtn) {
            famBtn.click();
            await new Promise((r) => setTimeout(r, 60));
          }
          const toastEl = document.getElementById('reader-toast');
          toastShownOnQuota = Boolean(famBtn && toastEl && !toastEl.hidden && String(toastEl.textContent || '').trim().length > 0);
        } finally {
          Storage.prototype.setItem = origSetItem;
        }
        const backBtn = document.getElementById('sheet-back');
        if (backBtn) backBtn.click();

        // (d) Verify studyPairingIdentity export exists and returns null cleanly when unpaired (0 localStorage writes).
        const lsKeysBeforeIdentity = Object.keys(ls).sort();
        const unpairedIdentity = await ssp.studyPairingIdentity();
        const lsKeysAfterIdentity = Object.keys(ls).sort();

        window.removeEventListener('unhandledrejection', onRej);
        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;

        return {
          prodCalls,
          anonHostCalls,
          shadowKeysDuringWarmup,
          shadowKeysAfterWarmup,
          coldEntryOrder,
          coldPinnedAfterFifo,
          coldReplicaHasSurface,
          quotaPersistErrorSet,
          quotaBridgeRetained,
          famBtnFound,
          toastShownOnQuota,
          unhandled,
          studyPairingIdentityExported: typeof ssp.studyPairingIdentity === 'function',
          unpairedIdentity,
          noExtraLocalStorageKeys: JSON.stringify(lsKeysBeforeIdentity) === JSON.stringify(lsKeysAfterIdentity),
        };
      })()`);
      expect(arch1.prodCalls).toEqual([]);
      expect(arch1.anonHostCalls).toEqual([]);
      expect(arch1.shadowKeysDuringWarmup).toEqual([]);
      expect(arch1.shadowKeysAfterWarmup).toEqual([]);
      expect(arch1.coldEntryOrder).toEqual(['queue-pin', 'queue-unpin']);
      expect(arch1.coldPinnedAfterFifo).toBe(false);
      expect(arch1.coldReplicaHasSurface).toBe(true);
      expect(arch1.quotaPersistErrorSet).toBe(true);
      expect(arch1.quotaBridgeRetained).toBe(true);
      expect(arch1.famBtnFound).toBe(true);
      expect(arch1.toastShownOnQuota).toBe(true);
      expect(arch1.unhandled).toEqual([]);
      expect(arch1.studyPairingIdentityExported).toBe(true);
      expect(arch1.unpairedIdentity).toBeNull();
      expect(arch1.noExtraLocalStorageKeys).toBe(true);

      // 2. Architecture 2 (Codex #9 & #10): sharedStudyRuntime NEVER short-circuits callback-only hosts
      //    to a stale published adapter, NEVER caches an adapter disposed by failed first-sync inside
      //    withAdapter, scopes prepared/in-flight adapters by (host, binding), and blocks stale host swaps!
      const arch2 = await page.evaluate(`(async () => {
        const ssr = await import('/shared-study-runtime.mjs');
        const sss = await import('/shared-study-storage.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;

        // (a) Codex #9: Callback-only host publishes A, then switches activeBind to B ->
        //     calling sharedStudyRuntime() MUST enter withAdapter and publish B (never return stale A)!
        const dbCbA = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r7-cba-' + Date.now() });
        const dbCbB = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r7-cbb-' + Date.now() });
        const cbBindA = Object.freeze({
          storage: dbCbA,
          identity: Object.freeze({ environment: 'r7-cb', learner: 'cb-learner-a', installation: 'inst-cba', mode: 'fresh' }),
        });
        const cbBindB = Object.freeze({
          storage: dbCbB,
          identity: Object.freeze({ environment: 'r7-cb', learner: 'cb-learner-b', installation: 'inst-cbb', mode: 'fresh' }),
        });
        let cbActiveBind = cbBindA;
        const cbHost = {
          withAdapter: async (fn) => fn(cbActiveBind),
        };
        window.bunkiSharedStudyHost = cbHost;
        const cbGotA = await ssr.sharedStudyRuntime();
        cbActiveBind = cbBindB;
        const cbGotB = await ssr.sharedStudyRuntime();
        const cbPublishedAfterB = window.__BUNKI_ACTIVE_STUDY_ADAPTER__?.identity?.learner || null;
        cbGotA?.backend?.dispose?.();
        cbGotB?.backend?.dispose?.();

        // (b) Codex #10: First-sync failure inside withAdapter disposes adapter before throwing ->
        //     retry MUST create a brand-new LIVE adapter whose first capture succeeds (NOT closed/failed)!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const syncDbName = 'bunki-shared-study-r7-sync-' + Date.now();
        const syncStorage = sss.createSharedStudyStorage({ databaseName: syncDbName });
        let failFirstSyncOnce = true;
        let attemptCount = 0;
        const syncHost = {
          identity: Object.freeze({ environment: 'r7-sync', learner: 'sync-alice', installation: 'inst-sync', generation: 'g1' }),
          withAdapter: async (fn) => {
            attemptCount += 1;
            let adapter;
            try {
              adapter = await fn(Object.freeze({
                storage: syncStorage,
                identity: Object.freeze({ environment: 'r7-sync', learner: 'sync-alice', installation: 'inst-sync', generation: 'g1', mode: 'fresh' }),
              }));
            } catch (err) {
              if (err?.message !== 'installation-exists') throw err;
              adapter = await fn(Object.freeze({
                storage: syncStorage,
                identity: Object.freeze({ environment: 'r7-sync', learner: 'sync-alice', installation: 'inst-sync', generation: 'g1', mode: 'open' }),
              }));
            }
            if (failFirstSyncOnce) {
              failFirstSyncOnce = false;
              adapter.backend.dispose();
              throw new Error('study-first-sync');
            }
            return adapter;
          },
        };
        window.bunkiSharedStudyHost = syncHost;
        let firstSyncRejected = false;
        try { await ssr.sharedStudyRuntime(); } catch { firstSyncRejected = true; }
        const retriedLiveAdapter = await ssr.sharedStudyRuntime();
        const captureAfterSyncRetry = await retriedLiveAdapter.backend.capture(null, {
          surface: '再開語',
          lemma: '再開語',
          reading: 'さいかいご',
          kind: 'lookup',
          location: 'typed',
          source: { venue: 'bunki-corridor' },
        });
        retriedLiveAdapter?.backend?.dispose?.();

        // (c) onReady rejection + binding switch on SAME host -> publishes B (never stale prepared A)
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const dbA = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r7-bind-a-' + Date.now() });
        const dbB = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r7-bind-b-' + Date.now() });
        const bindA = Object.freeze({
          storage: dbA,
          identity: Object.freeze({ environment: 'r7-rt', learner: 'learner-a', installation: 'inst-a', mode: 'fresh' }),
        });
        const bindB = Object.freeze({
          storage: dbB,
          identity: Object.freeze({ environment: 'r7-rt', learner: 'learner-b', installation: 'inst-b', mode: 'fresh' }),
        });
        let activeBind = bindA;
        let failFirst = true;
        const hostSame = {
          withAdapter: async (fn) => fn(activeBind),
          onReady: async () => {
            if (failFirst) { failFirst = false; throw new Error('a-rejected'); }
          },
        };
        window.bunkiSharedStudyHost = hostSame;
        let aRejected = false;
        try { await ssr.sharedStudyRuntime(); } catch { aRejected = true; }
        activeBind = bindB;
        const gotB = await ssr.sharedStudyRuntime();
        const publishedLearnerAfterB = window.__BUNKI_ACTIVE_STUDY_ADAPTER__?.identity?.learner || null;
        gotB?.backend?.dispose?.();

        // (d) Host swap mid-onReady -> Host 1 rejects 'shared-host-superseded' & Host 2 stays published!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        let releaseHost1Ready;
        let host1EnteredReady;
        const host1EnteredPromise = new Promise((r) => { host1EnteredReady = r; });
        const db1 = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r7-swap-1-' + Date.now() });
        const db2 = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r7-swap-2-' + Date.now() });
        const host1 = {
          withAdapter: async (fn) => fn({
            storage: db1,
            identity: { environment: 'r7-swap', learner: 'stale-1', installation: 'inst-s1', mode: 'fresh' },
          }),
          onReady: async () => { host1EnteredReady(); await new Promise((r) => { releaseHost1Ready = r; }); },
        };
        const host2 = {
          withAdapter: async (fn) => fn({
            storage: db2,
            identity: { environment: 'r7-swap', learner: 'fresh-2', installation: 'inst-s2', mode: 'fresh' },
          }),
          onReady: async () => {},
        };
        window.bunkiSharedStudyHost = host1;
        const p1 = ssr.sharedStudyRuntime().catch((e) => ({ rejected: e?.message || 'err' }));
        await host1EnteredPromise;
        window.bunkiSharedStudyHost = host2;
        const got2 = await ssr.sharedStudyRuntime();
        releaseHost1Ready();
        const res1 = await p1;
        const finalPublishedLearner = window.__BUNKI_ACTIVE_STUDY_ADAPTER__?.identity?.learner || null;
        got2?.backend?.dispose?.();

        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        return {
          cbGotALearner: cbGotA?.identity?.learner || null,
          cbGotBLearner: cbGotB?.identity?.learner || null,
          cbPublishedAfterB,
          firstSyncRejected,
          attemptCount,
          captureAfterSyncRetryKind: captureAfterSyncRetry?.kind || null,
          captureAfterSyncRetryPersisted: Boolean(captureAfterSyncRetry?.persisted),
          aRejected,
          gotBLearner: gotB?.identity?.learner || null,
          publishedLearnerAfterB,
          host1RejectedCode: res1?.rejected || null,
          finalPublishedLearner,
        };
      })()`);
      expect(arch2.cbGotALearner).toBe('cb-learner-a');
      expect(arch2.cbGotBLearner).toBe('cb-learner-b');
      expect(arch2.cbPublishedAfterB).toBe('cb-learner-b');
      expect(arch2.firstSyncRejected).toBe(true);
      expect(arch2.attemptCount).toBe(2);
      expect(arch2.captureAfterSyncRetryKind).toBe('durable');
      expect(arch2.captureAfterSyncRetryPersisted).toBe(true);
      expect(arch2.aRejected).toBe(true);
      expect(arch2.gotBLearner).toBe('learner-b');
      expect(arch2.publishedLearnerAfterB).toBe('learner-b');
      expect(arch2.host1RejectedCode).toBe('shared-host-superseded');
      expect(arch2.finalPublishedLearner).toBe('fresh-2');

      // 3. Round 6 Items #9 & #15 + Bonus: Explicit-ID clear NEVER clears an unrelated ID-less suppression
      //    at same ms; real record-host returns suppressionIds directly; studied received card with prior
      //    undo-auto-add survives Remove -> Undo -> reconcile; collectKanjiOfficialIjiGroups('虞') is non-nested;
      //    AND WordSheet official sibling buttons execute the EXACT shared extractRenderedOfficialSiblingLinks path!
      const items915 = await page.evaluate(`(async () => {
        const al = await import('/assessment-learning.mjs');
        const ar = await import('/assessment-received.mjs');
        const af = await import('/assessment-finalization.mjs');
        const av2 = await import('/assessment-v2-controller.mjs');
        const ac = await import('/modules/assessment-core.mjs');
        const core = await import('/modules/record-core.mjs');
        const ra = await import('/record-app.mjs');
        const lr = await import('/modules/lexical-relations.mjs');

        const policy = {
          binding: { accountId: 'acct-r6', learnerId: 'learner-r6', sessionId: 'sess-r6' },
          schemaEpoch: 1,
          deletionEpoch: 0,
          mergePolicy: 'kairo-conservative-merge/1',
        };
        const scope = { accountId: policy.binding.accountId, learnerId: policy.binding.learnerId };
        const sameTs = Date.parse('2026-12-09T12:00:00.000Z');
        const base = al.createAssessmentLearning(scope);

        // (a) Explicit-ID clear MUST NOT clear an unrelated ID-less suppression at the SAME ms!
        const recWithMixed = {
          v: 2,
          taken: [],
          assessmentLearning: al.parseAssessmentLearning(
            {
              ...base,
              suppressions: [
                { key: 'word:会う', at: sameTs, reason: 'removed', suppressionId: 'sup-explicit-1' },
                { key: 'word:会う', at: sameTs, reason: 'removed' },
              ],
            },
            scope,
          ),
        };
        const afterClearPatch = al.clearRemovedSuppression(recWithMixed, {
          key: 'word:会う',
          at: sameTs,
          reason: 'removed',
          suppressionId: 'sup-explicit-1',
        });
        const remainingSups = afterClearPatch.assessmentLearning.suppressions;
        const idlessSurvivesClear = remainingSups.length === 1 && !remainingSups[0].suppressionId;

        const suffix = Date.now() + '-' + Math.random().toString(36).slice(2, 6);
        const rights = ac.unknownAssessmentRights();
        const provenance = { kind: 'original-human', authorRef: 'synthetic-r6', processRef: null, sources: [] };
        const editorial = { status: 'ai-reviewed-practice', policyVersion: 'synthetic-test-only', decisionRevisionIds: ['synthetic:no-content-approval'] };
        const item = ac.createItemVersion({
          format: 'kairo-assessment-item', v: 1, id: 'item-haku-r6', provenance, rights, skill: 'vocabulary', task: 'synthetic-choice',
          prompt: '博物館の読み方。', translatedInstruction: null, rationale: 'Synthetic test item.',
          passages: [], media: [], subjects: ['word:博物館'],
          response: { kind: 'selected', options: [{ id: 'a', text: 'はくぶつかん' }, { id: 'b', text: 'はくぶつか' }], answerOptionId: 'a' },
        });
        const form = ac.createFormVersion({
          format: 'kairo-assessment-form', v: 1, id: 'form:r6-synth', provenance, rights,
          title: 'Synthetic R6', exam: { family: 'jlpt', track: 'N2' }, scope: 'short-practice', blueprintId: null,
          items: [item], passages: [], media: [],
          sections: [{ id: 'vocab', title: 'Vocab', skill: 'vocabulary', itemIds: ['item-haku-r6'] }],
          timingBlocks: [{ id: 'block:vocab', sectionIds: ['vocab'], durationMs: 60000,
            clock: 'elapsed-including-interruptions', authority: { kind: 'authoring-rule', ruleId: 'fixture/v1' } }],
          authoring: { policyVersion: 'fixture/v1', countsAre: 'authoring-rules', requirements: [] },
        });
        const tStart = Date.parse('2026-12-09T14:00:00.000Z');
        let lib = av2.startAssessmentV2(av2.createAssessmentLibraryV2({ scope }), form, {
          scope, attemptId: 'att:r6', mode: 'timed', now: tStart, clockSessionId: 'clk:r6', monotonicMs: 0, editorialAtStart: editorial,
        });
        lib = av2.commandAssessmentV2(lib, {
          scope, attemptId: 'att:r6', expectedRevisionId: av2.selectAssessmentV2(lib).attempt.revisionId,
          now: tStart + 100, clockSessionId: 'clk:r6', monotonicMs: 100, action: { kind: 'visit', itemId: 'item-haku-r6' },
        });
        lib = av2.commandAssessmentV2(lib, {
          scope, attemptId: 'att:r6', expectedRevisionId: av2.selectAssessmentV2(lib).attempt.revisionId,
          now: tStart + 200, clockSessionId: 'clk:r6', monotonicMs: 200,
          action: { kind: 'answer', itemId: 'item-haku-r6', response: { kind: 'selected', optionId: 'b' } },
        });
        const senderStore = await core.IndexedDbReplicationStore.open({
          databaseName: 'pr7-r6-sender-' + suffix, policy,
          actor: { deviceId: 'dev-sender', incarnationId: 'inc-sender' },
        });
        await senderStore.commitLocal({
          changeId: 'r6-sender-seed', binding: policy.binding, expectedRevision: 0,
          occurredAt: '2026-12-09T14:00:05.000Z',
          mutations: [
            { kind: 'put', collection: 'learner-record', id: 'current', value: { v: 2, taken: [], srs: {}, revlog: [], suspended: {}, assessmentLibraryV2: lib } },
            { kind: 'put', collection: 'learner-archive', id: 'current', value: { v: 1, rows: [] } },
          ],
          operations: [],
        });
        const senderSnap0 = await senderStore.snapshot();
        const resolveSubject = (subj) => subj === 'word:博物館' ? { t: 'word', id: '博物館', label: '博物館' } : null;
        const resolveForm = (ref) => ref?.sha256 === form.sha256 ? { form, editorialAtStart: editorial } : null;
        const finReq = af.prepareAssessmentFinalization({
          binding: policy.binding, snapshot: senderSnap0,
          meta: { changeId: 'r6-sender-fin', occurredAt: '2026-12-09T14:01:00.000Z' },
          input: {
            expectedRevision: senderSnap0.revision,
            scope, attemptId: 'att:r6',
            expectedRevisionId: av2.selectAssessmentV2(lib).attempt.revisionId,
            clockSessionId: 'clk:r6', monotonicMs: 60000, action: { kind: 'submit' },
          },
          resolveSubject,
        });
        await senderStore.commitLocal(finReq);
        const senderOps = (await senderStore.snapshot()).outbox.toSorted((a, b) => a.actor.sequence - b.actor.sequence);

        const dbName = 'pr7-r6-host-' + suffix;
        const rawStore = await core.IndexedDbReplicationStore.open({
          databaseName: dbName, policy,
          actor: { deviceId: 'dev-r6-rx', incarnationId: 'inc-r6-rx' },
        });
        await rawStore.commitLocal({
          changeId: 'r6-rec-seed', binding: policy.binding, expectedRevision: 0,
          occurredAt: '2026-12-09T14:01:05.000Z',
          mutations: [
            { kind: 'put', collection: 'learner-record', id: 'current', value: { v: 2, taken: [], deepWords: {}, lists: {}, srs: {}, revlog: [], suspended: {} } },
            { kind: 'put', collection: 'learner-archive', id: 'current', value: { version: 1, turns: [] } },
          ],
          operations: [],
        });
        await rawStore.commitReceive({
          deliveryId: 'r6-deliv-1', expectedRevision: (await rawStore.snapshot()).revision,
          delivery: { binding: policy.binding, operations: senderOps },
          checkpoint: { channelId: 'ch-r6', expected: null, next: 'cp-1' },
        });
        const snapRx = await rawStore.snapshot();
        const recPlanInit = ar.prepareAssessmentReconciliation({
          binding: policy.binding, snapshot: snapRx,
          meta: { changeId: 'r6-rec-init', occurredAt: '2026-12-09T14:02:00.000Z' },
          resolveForm, resolveSubject,
        });
        await rawStore.commitLocal(recPlanInit);
        const snapSeeded = await rawStore.snapshot();
        const recSeeded = snapSeeded.documents.find((d) => d.collection === 'learner-record').value;
        const studiedCard = { ...recSeeded.taken.find((r) => r.id === '博物館'), started: true };
        const seededWithPriorUndo = {
          ...recSeeded,
          taken: [studiedCard],
          srs: { 'word:博物館': { state: 2, reps: 3 } },
          assessmentLearning: {
            ...al.parseAssessmentLearning(recSeeded.assessmentLearning, scope),
            suppressions: [
              { key: 'word:博物館', at: Date.parse('2026-12-09T14:02:30.000Z'), reason: 'undo-auto-add', suppressionId: 'sup-prior-undo-r6' },
            ],
          },
        };
        await rawStore.commitLocal({
          changeId: 'r6-seed-studied', binding: policy.binding, expectedRevision: snapSeeded.revision,
          occurredAt: '2026-12-09T14:02:35.000Z',
          mutations: [{ kind: 'put', collection: 'learner-record', id: 'current', value: seededWithPriorUndo }],
          operations: [],
        });
        const controller = {
          snapshot: async () => ({ status: 'active', snapshot: await rawStore.snapshot() }),
          commitLocal: async (req) => ({ status: 'active', receipt: await rawStore.commitLocal(req) }),
        };
        const host = await ra.createRecordApp({
          binding: policy.binding,
          controller,
          writer: {
            capture: () => ({ ownerId: 'owner-r6', epoch: 1, sessionId: policy.binding.sessionId }),
            assert: () => true,
          },
          validateRecord: () => true,
          validateArchive: () => true,
          assessmentFormResolver: resolveForm,
          assessmentSubjectResolver: resolveSubject,
        });
        const remMeta = { changeId: 'r6-host-rem', occurredAt: '2026-12-09T14:05:00.000Z' };
        const remOutcome = await host.suppressAssessmentLearning(remMeta, (snap) => ({
          expectedRevision: snap.revision,
          scope,
          kind: 'remove',
          key: 'word:博物館',
        }));
        const directSuppressionId = remOutcome?.suppressionIds?.[0] || null;
        const snapAfterHostRem = await rawStore.snapshot();
        const recAfterHostRem = snapAfterHostRem.documents.find((d) => d.collection === 'learner-record').value;
        const clearPatch = al.clearRemovedSuppression(recAfterHostRem, {
          key: 'word:博物館',
          at: Date.parse(remMeta.occurredAt),
          reason: 'removed',
          suppressionId: directSuppressionId,
        });
        await rawStore.commitLocal({
          changeId: 'r6-host-undo', binding: policy.binding, expectedRevision: snapAfterHostRem.revision,
          occurredAt: '2026-12-09T14:05:05.000Z',
          mutations: [{ kind: 'put', collection: 'learner-record', id: 'current', value: { ...recAfterHostRem, taken: [studiedCard], ...clearPatch } }],
          operations: [],
        });
        const snapBeforeFinalRec = await rawStore.snapshot();
        const finalPlan = ar.prepareAssessmentReconciliation({
          binding: policy.binding, snapshot: snapBeforeFinalRec,
          meta: { changeId: 'r6-final-rec', occurredAt: '2026-12-09T14:05:10.000Z' },
          resolveForm, resolveSubject,
        });
        if (finalPlan) await rawStore.commitLocal(finalPlan);
        const snapFinal = await rawStore.snapshot();
        const recFinal = snapFinal.documents.find((d) => d.collection === 'learner-record').value;
        const studiedCardKept = recFinal.taken.some((r) => r.t === 'word' && r.id === '博物館' && r.started === true);
        const studiedActiveRemoveSupCount = (recFinal.assessmentLearning?.suppressions || []).filter(
          (s) => s.reason === 'removed',
        ).length;
        const recWithIdless = {
          ...recFinal,
          assessmentLearning: al.parseAssessmentLearning(
            {
              ...al.parseAssessmentLearning(recFinal.assessmentLearning, scope),
              suppressions: [{ key: 'word:博物館', at: Date.parse(remMeta.occurredAt), reason: 'removed' }],
            },
            scope,
          ),
        };
        const snapIdless = {
          ...snapFinal,
          documents: snapFinal.documents.map((d) =>
            d.collection === 'learner-record' ? { ...d, value: recWithIdless } : d,
          ),
        };
        const idlessPlan = ar.prepareAssessmentReconciliation({
          binding: policy.binding, snapshot: snapIdless,
          meta: { changeId: 'r6-idless-rec', occurredAt: '2026-12-09T14:05:15.000Z' },
          resolveForm, resolveSubject,
        });
        const recAfterIdless = idlessPlan?.mutations?.find((m) => m.collection === 'learner-record')?.value || recWithIdless;
        const reconciledIdlessStillSuppressed = (recAfterIdless.assessmentLearning?.suppressions || []).some(
          (s) => !s.suppressionId && s.reason === 'removed',
        );
        await host.close?.();
        await rawStore.close?.();
        await senderStore.close?.();

        const [entriesRes, skyRes] = await Promise.all([
          fetch('/data/gov_cc_by/iji-dokun/entries.json').then((r) => r.json()),
          fetch('/data/gov_cc_by/iji-dokun/in-the-sky.json').then((r) => r.json()),
        ]);
        const osoreGroups = lr.collectKanjiOfficialIjiGroups('虞', {
          ijiDokunEntries: entriesRes,
          ijiDokunSky: skyRes,
        });
        const osoreGroup = osoreGroups.find((g) => g.surface === '虞') || null;
        const osoreOther = osoreGroup?.others?.find((o) => String(o.written || '').includes('恐れ')) || null;

        // Bonus: confirm WordSheet official sibling extractor matches live rendered official fold links!
        const wsMod = await import('/modules/word-sheet.mjs');
        const toutoiOfficial = lr.lookupOfficialIjiDokun({
          surface: '貴い',
          reading: 'とうとい',
          ijiDokunSky: skyRes,
          ijiDokunEntries: entriesRes,
        });
        const extractedLinks = wsMod.extractRenderedOfficialSiblingLinks(toutoiOfficial);
        const toutoiSibling = extractedLinks.flatMap((row) => row.links || []).find(([w]) => w === '尊い') || null;

        return {
          remOutcomeStatus: remOutcome?.status || null,
          remOutcomeReason: remOutcome?.reason || null,
          remOutcomeKeys: remOutcome ? Object.keys(remOutcome) : [],
          directSuppressionId,
          idlessSurvivesClear,
          reconciledIdlessStillSuppressed,
          studiedCardKept,
          studiedActiveRemoveSupCount,
          osoreReadingDirect: osoreGroup?.readingBySurface?.['虞'] || null,
          osoreOtherDirect: osoreOther?.readingBySurface?.['恐れる'] || null,
          osoreNotNested: Boolean(
            osoreGroup &&
              !osoreGroup.readingBySurface?.readingBySurface &&
              osoreOther &&
              !osoreOther.readingBySurface?.readingBySurface,
          ),
          toutoiSiblingReading: toutoiSibling?.[1] || null,
        };
      })()`);
      expect(items915.remOutcomeStatus, JSON.stringify({ status: items915.remOutcomeStatus, reason: items915.remOutcomeReason, keys: items915.remOutcomeKeys })).toBe('active');
      expect(items915.directSuppressionId).toBeTruthy();
      expect(items915.idlessSurvivesClear).toBe(true);
      expect(items915.reconciledIdlessStillSuppressed).toBe(true);
      expect(items915.studiedCardKept).toBe(true);
      expect(items915.studiedActiveRemoveSupCount).toBe(0);
      expect(items915.osoreReadingDirect).toBe('おそれ');
      expect(items915.osoreOtherDirect).toBe('おそれる');
      expect(items915.osoreNotNested).toBe(true);
      expect(items915.toutoiSiblingReading).toBe('とうとい');

      // 4. Architecture 3 (Codex #11-#14): ONE single bridge-wide FIFO `enqueueDraftMutation` lock:
      //    - Codex #11: stale confirm undo NEVER suspends a reconfirmed card; raced reconfirm during undo succeeds
      //    - Codex #12: failed backend suspend throws BEFORE appending journal undo (confirmation + Undo stay intact
      //      & retry succeeds); journal undo append failure compensates by unsuspending; live confirm append failure
      //      compensates by suspending
      //    - Codex #13: concurrent add-to-study + discard serialize cleanly; failed discard recovers cleanly
      //    - Codex #14: discarding an UNCONFIRMED or confirmed draft B sharing draft A's taskKey keeps A active
      //      in BOTH backend.queue() AND orderNewCardQueue; two active studyable drafts keep card until BOTH undone!
      const arch3 = await page.evaluate(`(async () => {
        const ssa = await import('/study-engine-adapter.mjs');
        const ssc = await import('/shared-study-content.mjs');
        const sss = await import('/shared-study-storage.mjs');
        const eng = await import('/vendor/shared-study-engine/client/engine.mjs');
        const ij = await import('/vendor/shared-study-engine/client/player/intent-journal.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevLoader = window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__;
        const ls = globalThis.localStorage;
        const cleanPrefix = (p) => { for (const k of Object.keys(ls)) if (k.startsWith(p)) ls.removeItem(k); };
        cleanPrefix('bunki-shared-study:intent-journal:v1:test-r7m');

        const { content } = await ssc.loadSharedContent();
        const t0 = Date.now();
        const storage = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r7m-live-' + Date.now() });
        const liveAdapter = await ssa.createBunkiStudyAdapter({
          content,
          storage,
          identity: { environment: 'test-r7m-live', learner: 'test-r7-alice', installation: 'inst-l1', mode: 'fresh' },
          initialize: async ({ store }) => {
            const event = {
              v: 4, id: '@server:1', learner: 'test-r7-alice', install: '@server', dseq: 1, base: 0,
              ts: t0, epoch: 0, policy: 'nsrs-policy-v1', type: 'permit-grant',
              data: { install: 'inst-l1', permitIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'], ...eng.dayBounds(t0, 'Asia/Tokyo') },
            };
            await store.reconcile({ events: [{ seq: 1, rt: t0, authority: 'server', event, bodyHash: eng.payloadHash(event) }], head: 1 });
          },
        });
        const origMutate = liveAdapter.backend.mutate.bind(liveAdapter.backend);
        const origCreateManual = liveAdapter.backend.createManualCard.bind(liveAdapter.backend);
        const origAppendAsync = liveAdapter.intentJournal.appendAsync.bind(liveAdapter.intentJournal);

        // (a) Codex #11a: confirm(c1) -> undo(c1) -> reconfirm(c2) -> stale undo(c1) MUST NOT suspend card!
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(liveAdapter);
        const baseBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const rStale = await baseBridge.dispatchIntentAction({ type: 'card-request', surface: '再確認保護語', reading: 'さいかくにんほごご', contextSentence: '例文', generateDraft: false });
        const dStale = 'draft:' + rStale.cmdId;
        baseBridge.intentJournal.updateDraft(dStale, {
          draftId: dStale, requestCmdId: rStale.cmdId, word: '再確認保護語', surface: '再確認保護語',
          reading: 'さいかくにんほごご', meaning: 'reconfirm protected', sentenceJa: '例文', status: 'ready',
        });
        const staleC1 = await baseBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: dStale, disposition: 'add-to-study' });
        const staleTk = staleC1.data.taskKey;
        await baseBridge.dispatchIntentAction({ type: 'undo', targetCmdId: staleC1.cmdId });
        const staleC2 = await baseBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: dStale, disposition: 'add-to-study' });
        // Now replay stale undo(c1) — MUST NOT withdraw active c2 card!
        await baseBridge.dispatchIntentAction({ type: 'undo', targetCmdId: staleC1.cmdId });
        await liveAdapter.backend.refresh();
        const staleUndoKeptInQueue = liveAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === staleTk);
        const staleUndoKeptDisp = liveAdapter.intentJournal.readProjection().drafts[dStale]?.disposition || null;
        const staleUndoKeptCmdId = liveAdapter.intentJournal.readProjection().drafts[dStale]?.cmdId === staleC2.cmdId;

        // (b) Codex #11b: Immediate reconfirm raced during slow undo serializes cleanly -> card stays active!
        let releaseSlowSuspend;
        let suspendStarted;
        const suspendStartedPromise = new Promise((r) => { suspendStarted = r; });
        let slowSuspendOnce = true;
        const wrappedLiveAdapter = {
          ...liveAdapter,
          backend: {
            ...liveAdapter.backend,
            mutate: async (kind, tk, payload) => {
              if (kind === 'suspend' && payload?.on === true && slowSuspendOnce) {
                slowSuspendOnce = false;
                suspendStarted();
                await new Promise((r) => { releaseSlowSuspend = r; });
              }
              return origMutate(kind, tk, payload);
            },
          },
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(wrappedLiveAdapter);
        const liveBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const rRace = await liveBridge.dispatchIntentAction({ type: 'card-request', surface: '直列再確認語', reading: 'ちょくれつさいかくにんご', contextSentence: '例文', generateDraft: false });
        const dRace = 'draft:' + rRace.cmdId;
        liveBridge.intentJournal.updateDraft(dRace, {
          draftId: dRace, requestCmdId: rRace.cmdId, word: '直列再確認語', surface: '直列再確認語',
          reading: 'ちょくれつさいかくにんご', meaning: 'serialized reconfirm', sentenceJa: '例文', status: 'ready',
        });
        const firstConf = await liveBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: dRace, disposition: 'add-to-study' });
        const raceTk = firstConf.data.taskKey;
        const undoProm = liveBridge.dispatchIntentAction({ type: 'undo', targetCmdId: firstConf.cmdId });
        await suspendStartedPromise;
        const reconfProm = liveBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: dRace, disposition: 'add-to-study' });
        releaseSlowSuspend();
        await Promise.all([undoProm, reconfProm]);
        await liveAdapter.backend.refresh();
        const reconfDisp = liveAdapter.intentJournal.readProjection().drafts[dRace]?.disposition || null;
        const reconfInQueue = liveAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === raceTk);

        // (c) Codex #12a: Backend suspend returning { kind: 'failed' } throws BEFORE appending journal undo ->
        //     confirmation stays intact, Undo owner preserved, card stays in queue; retry after recovery withdraws!
        let failSuspendAsFailedKind = false;
        const failSuspAdapter = {
          ...liveAdapter,
          backend: {
            ...liveAdapter.backend,
            mutate: async (kind, tk, payload) => {
              if (kind === 'suspend' && payload?.on === true && failSuspendAsFailedKind) {
                return { kind: 'failed', reason: 'replica-locked' };
              }
              return origMutate(kind, tk, payload);
            },
          },
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(failSuspAdapter);
        const fsBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const rfs = await fsBridge.dispatchIntentAction({ type: 'card-request', surface: '失敗停止語', reading: 'しっぱいていしご', contextSentence: '例文', generateDraft: false });
        const dfs = 'draft:' + rfs.cmdId;
        fsBridge.intentJournal.updateDraft(dfs, { draftId: dfs, requestCmdId: rfs.cmdId, word: '失敗停止語', surface: '失敗停止語', reading: 'しっぱいていしご', meaning: 'failed suspend', sentenceJa: '例文', status: 'ready' });
        const cfs = await fsBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: dfs, disposition: 'add-to-study' });
        const fsTk = cfs.data.taskKey;
        failSuspendAsFailedKind = true;
        let undoFailedThrew = false;
        try {
          await fsBridge.dispatchIntentAction({ type: 'undo', targetCmdId: cfs.cmdId });
        } catch { undoFailedThrew = true; }
        const dispStillActiveAfterFailSuspend = liveAdapter.intentJournal.readProjection().drafts[dfs]?.disposition || null;
        const undoOwnerPreservedOnFail = liveAdapter.intentJournal.readDrafts().find((d) => d.draftId === dfs)?.backendEligibleByConfirmCmdId === cfs.cmdId;
        const cardStillInQueueOnFailSuspend = liveAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === fsTk);
        // Now recover backend -> retrying undo(cfs.cmdId) succeeds and withdraws the card!
        failSuspendAsFailedKind = false;
        await fsBridge.dispatchIntentAction({ type: 'undo', targetCmdId: cfs.cmdId });
        await liveAdapter.backend.refresh();
        const dispAfterRetryUndo = liveAdapter.intentJournal.readProjection().drafts[dfs]?.disposition || null;
        const cardInQueueAfterRetryUndo = liveAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === fsTk);

        // (d) Codex #12b: Journal undo append throwing AFTER backend suspend compensates by unsuspending!
        let failUndoAppendOnce = false;
        const undoCompJournal = {
            ...liveAdapter.intentJournal,
            appendAsync: async (type, data, lockedWriter) => {
              if (type === 'undo' && failUndoAppendOnce) {
                failUndoAppendOnce = false;
                throw new Error('undo-append-quota');
              }
              return lockedWriter ? lockedWriter.appendAsync(type, data) : origAppendAsync(type, data);
            },
          };
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(undoCompJournal, {
          storage: window.localStorage,
          learner: liveAdapter.identity.learner,
          storageKey: liveAdapter.intentJournal.storageKey,
          delegateWrites: true,
          baseJournal: liveAdapter.intentJournal,
        });
        const undoCompAdapter = {
          ...liveAdapter,
          intentJournal: undoCompJournal,
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(undoCompAdapter);
        const ucBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const ruc = await ucBridge.dispatchIntentAction({ type: 'card-request', surface: '逆補償語', reading: 'ぎゃくほしょうご', contextSentence: '例文', generateDraft: false });
        const duc = 'draft:' + ruc.cmdId;
        ucBridge.intentJournal.updateDraft(duc, { draftId: duc, requestCmdId: ruc.cmdId, word: '逆補償語', surface: '逆補償語', reading: 'ぎゃくほしょうご', meaning: 'undo compensated', sentenceJa: '例文', status: 'ready' });
        const cuc = await ucBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: duc, disposition: 'add-to-study' });
        const ucTk = cuc.data.taskKey;
        failUndoAppendOnce = true;
        let undoAppendCompThrew = false;
        try {
          await ucBridge.dispatchIntentAction({ type: 'undo', targetCmdId: cuc.cmdId });
        } catch { undoAppendCompThrew = true; }
        await liveAdapter.backend.refresh();
        const cardRestoredAfterUndoAppendFail = liveAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === ucTk);
        const dispRestoredAfterUndoAppendFail = liveAdapter.intentJournal.readProjection().drafts[duc]?.disposition || null;

        // (e) Codex #12c: Live confirmation append failing after createManualCard compensates (card absent from queue)!
        let failLiveConfirmOnce = true;
        const compJournal = {
            ...liveAdapter.intentJournal,
            appendAsync: async (type, data, lockedWriter) => {
              if (type === 'draft-confirm' && failLiveConfirmOnce) {
                failLiveConfirmOnce = false;
                throw new Error('confirm-append-failed');
              }
              return lockedWriter ? lockedWriter.appendAsync(type, data) : origAppendAsync(type, data);
            },
          };
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(compJournal, {
          storage: window.localStorage,
          learner: liveAdapter.identity.learner,
          storageKey: liveAdapter.intentJournal.storageKey,
          delegateWrites: true,
          baseJournal: liveAdapter.intentJournal,
        });
        const compAdapter = {
          ...liveAdapter,
          intentJournal: compJournal,
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(compAdapter);
        const compBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const rc = await compBridge.dispatchIntentAction({ type: 'card-request', surface: '補償語', reading: 'ほしょうご', contextSentence: '例文', generateDraft: false });
        const dc = 'draft:' + rc.cmdId;
        compBridge.intentJournal.updateDraft(dc, { draftId: dc, requestCmdId: rc.cmdId, word: '補償語', surface: '補償語', reading: 'ほしょうご', meaning: 'compensated', sentenceJa: '例文', status: 'ready' });
        let liveCompThrew = false;
        try {
          await compBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: dc, disposition: 'add-to-study' });
        } catch { liveCompThrew = true; }
        await liveAdapter.backend.refresh();
        const compensatedCardInQueue = liveAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.term === '補償語' || e.form === '補償語');

        // (f) Codex #13: Concurrent add-to-study (paused inside createManualCard) + discard serialize inside
        //     enqueueDraftMutation -> disposition ends 'discard' & card absent from queue; failed discard recovers!
        let releaseSlowCreate;
        let createEntered;
        const createEnteredPromise = new Promise((r) => { createEntered = r; });
        let pauseCreateOnce = true;
        const slowCreateAdapter = {
          ...liveAdapter,
          backend: {
            ...liveAdapter.backend,
            createManualCard: async (payload) => {
              if (pauseCreateOnce) {
                pauseCreateOnce = false;
                createEntered();
                await new Promise((r) => { releaseSlowCreate = r; });
              }
              return origCreateManual(payload);
            },
          },
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(slowCreateAdapter);
        const scBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const rsc = await scBridge.dispatchIntentAction({ type: 'card-request', surface: '競合破棄語', reading: 'きょうごうはきご', contextSentence: '例文', generateDraft: false });
        const dsc = 'draft:' + rsc.cmdId;
        scBridge.intentJournal.updateDraft(dsc, { draftId: dsc, requestCmdId: rsc.cmdId, word: '競合破棄語', surface: '競合破棄語', reading: 'きょうごうはきご', meaning: 'raced discard', sentenceJa: '例文', status: 'ready' });
        const addRaceP = scBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: dsc, disposition: 'add-to-study' });
        await createEnteredPromise;
        const discRaceP = scBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: dsc, disposition: 'discard' });
        releaseSlowCreate();
        await Promise.all([addRaceP, discRaceP]);
        await liveAdapter.backend.refresh();
        const racedDiscardDisp = liveAdapter.intentJournal.readProjection().drafts[dsc]?.disposition || null;
        const racedDiscardInQueue = liveAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.term === '競合破棄語' || e.form === '競合破棄語');

        let failDiscardOnce = true;
        const recDiscJournal = {
            ...liveAdapter.intentJournal,
            appendAsync: async (type, data, lockedWriter) => {
              if (type === 'draft-confirm' && data?.disposition === 'discard' && failDiscardOnce) {
                failDiscardOnce = false;
                throw new DOMException('Quota exceeded', 'QuotaExceededError');
              }
              return lockedWriter ? lockedWriter.appendAsync(type, data) : origAppendAsync(type, data);
            },
          };
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(recDiscJournal, {
          storage: window.localStorage,
          learner: liveAdapter.identity.learner,
          storageKey: liveAdapter.intentJournal.storageKey,
          delegateWrites: true,
          baseJournal: liveAdapter.intentJournal,
        });
        const recDiscAdapter = {
          ...liveAdapter,
          intentJournal: recDiscJournal,
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(recDiscAdapter);
        const rdBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const rrd = await rdBridge.dispatchIntentAction({ type: 'card-request', surface: '回復破棄語', reading: 'かいふくはきご', contextSentence: '例文', generateDraft: false });
        const drd = 'draft:' + rrd.cmdId;
        rdBridge.intentJournal.updateDraft(drd, { draftId: drd, requestCmdId: rrd.cmdId, word: '回復破棄語', surface: '回復破棄語', reading: 'かいふくはきご', meaning: 'recovered discard', sentenceJa: '例文', status: 'ready' });
        let discardPersistThrew = false;
        try {
          await rdBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: drd, disposition: 'discard' });
        } catch { discardPersistThrew = true; }
        const recoveredAddResult = await rdBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: drd, disposition: 'add-to-study' });
        const recoveredAddDisp = liveAdapter.intentJournal.readProjection().drafts[drd]?.disposition || null;

        // (g) Codex #14: Discarding an UNCONFIRMED draft B sharing draft A's taskKey MUST NOT mark A's taskKey
        //     as 'draft-discarded' or hide A from backend.queue() / orderNewCardQueue; AND 2 active studyable
        //     drafts sharing 1 task keep card active until BOTH are undone!
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(liveAdapter);
        const shBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const rs1 = await shBridge.dispatchIntentAction({ type: 'card-request', surface: '共有語', reading: 'きょうゆうご', contextSentence: '文A', generateDraft: false });
        const ds1 = 'draft:' + rs1.cmdId;
        shBridge.intentJournal.updateDraft(ds1, { draftId: ds1, requestCmdId: rs1.cmdId, word: '共有語', surface: '共有語', reading: 'きょうゆうご', meaning: 'shared', sentenceJa: '文A', status: 'ready' });
        const c1 = await shBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: ds1, disposition: 'add-to-study' });
        const sharedTk = c1.data.taskKey;

        // Unconfirmed Draft B sharing sharedTk -> discard B MUST leave A's sharedTk active and NOT excluded!
        const rsUnconf = await shBridge.dispatchIntentAction({ type: 'card-request', surface: '共有語', reading: 'きょうゆうご', contextSentence: '文Unconf', generateDraft: false });
        const dsUnconf = 'draft:' + rsUnconf.cmdId;
        shBridge.intentJournal.updateDraft(dsUnconf, { draftId: dsUnconf, requestCmdId: rsUnconf.cmdId, word: '共有語', surface: '共有語', reading: 'きょうゆうご', meaning: 'shared', sentenceJa: '文Unconf', taskKey: sharedTk, status: 'ready' });
        await shBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: dsUnconf, disposition: 'discard', taskKey: sharedTk });
        await liveAdapter.backend.refresh();
        const projAfterUnconfDiscard = liveAdapter.intentJournal.readProjection();
        const sharedTaskStateAfterUnconfDiscard = projAfterUnconfDiscard.taskStates[sharedTk]?.state || 'default';
        const sharedExcludedAfterUnconfDiscard = projAfterUnconfDiscard.excludedTaskKeys.includes(sharedTk);
        const sharedInQueueAfterUnconfDiscard = liveAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === sharedTk);
        const orderedAfterUnconfDiscard = ij.orderNewCardQueue(
          [{ taskKey: sharedTk }],
          projAfterUnconfDiscard,
          liveAdapter.backend.readProjection(),
        );
        const sharedInOrderedQueue = orderedAfterUnconfDiscard.ordered.some((e) => e.taskKey === sharedTk);

        // Second confirmed Draft C sharing sharedTk -> undoing A keeps C active; undoing C withdraws!
        const rs2 = await shBridge.dispatchIntentAction({ type: 'card-request', surface: '共有語', reading: 'きょうゆうご', contextSentence: '文B', generateDraft: false });
        const ds2 = 'draft:' + rs2.cmdId;
        shBridge.intentJournal.updateDraft(ds2, { draftId: ds2, requestCmdId: rs2.cmdId, word: '共有語', surface: '共有語', reading: 'きょうゆうご', meaning: 'shared', sentenceJa: '文B', status: 'ready' });
        const c2 = await shBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: ds2, disposition: 'add-to-study' });
        await shBridge.dispatchIntentAction({ type: 'undo', targetCmdId: c1.cmdId });
        await liveAdapter.backend.refresh();
        const sharedActiveAfterUndo1 = liveAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === sharedTk);
        await shBridge.dispatchIntentAction({ type: 'undo', targetCmdId: c2.cmdId });
        await liveAdapter.backend.refresh();
        const sharedActiveAfterUndo2 = liveAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === sharedTk);

        liveAdapter.backend.dispose();
        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;
        cleanPrefix('bunki-shared-study:intent-journal:v1:test-r7m');

        return {
          staleUndoKeptInQueue,
          staleUndoKeptDisp,
          staleUndoKeptCmdId,
          reconfDisp,
          reconfInQueue,
          undoFailedThrew,
          dispStillActiveAfterFailSuspend,
          undoOwnerPreservedOnFail,
          cardStillInQueueOnFailSuspend,
          dispAfterRetryUndo,
          cardInQueueAfterRetryUndo,
          undoAppendCompThrew,
          cardRestoredAfterUndoAppendFail,
          dispRestoredAfterUndoAppendFail,
          liveCompThrew,
          compensatedCardInQueue,
          racedDiscardDisp,
          racedDiscardInQueue,
          discardPersistThrew,
          recoveredAddOk: Boolean(recoveredAddResult?.cmdId),
          recoveredAddDisp,
          sharedTaskStateAfterUnconfDiscard,
          sharedExcludedAfterUnconfDiscard,
          sharedInQueueAfterUnconfDiscard,
          sharedInOrderedQueue,
          sharedActiveAfterUndo1,
          sharedActiveAfterUndo2,
        };
      })()`);
      expect(arch3.staleUndoKeptInQueue).toBe(true);
      expect(arch3.staleUndoKeptDisp).toBe('add-to-study');
      expect(arch3.staleUndoKeptCmdId).toBe(true);
      expect(arch3.reconfDisp).toBe('add-to-study');
      expect(arch3.reconfInQueue).toBe(true);
      expect(arch3.undoFailedThrew).toBe(true);
      expect(arch3.dispStillActiveAfterFailSuspend).toBe('add-to-study');
      expect(arch3.undoOwnerPreservedOnFail).toBe(true);
      expect(arch3.cardStillInQueueOnFailSuspend).toBe(true);
      expect(arch3.dispAfterRetryUndo).toBeNull();
      expect(arch3.cardInQueueAfterRetryUndo).toBe(false);
      expect(arch3.undoAppendCompThrew).toBe(true);
      expect(arch3.cardRestoredAfterUndoAppendFail).toBe(true);
      expect(arch3.dispRestoredAfterUndoAppendFail).toBe('add-to-study');
      expect(arch3.liveCompThrew).toBe(true);
      expect(arch3.compensatedCardInQueue).toBe(false);
      expect(arch3.racedDiscardDisp).toBe('discard');
      expect(arch3.racedDiscardInQueue).toBe(false);
      expect(arch3.discardPersistThrew).toBe(true);
      expect(arch3.recoveredAddOk).toBe(true);
      expect(arch3.recoveredAddDisp).toBe('add-to-study');
      expect(arch3.sharedTaskStateAfterUnconfDiscard).not.toBe('draft-discarded');
      expect(arch3.sharedExcludedAfterUnconfDiscard).toBe(false);
      expect(arch3.sharedInQueueAfterUnconfDiscard).toBe(true);
      expect(arch3.sharedInOrderedQueue).toBe(true);
      expect(arch3.sharedActiveAfterUndo1).toBe(true);
      expect(arch3.sharedActiveAfterUndo2).toBe(false);

      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 120000);

  it('verifies Round 8 final 15 guards: live generation/identity recheck, getBridge & queued-write host guard, warmup target resolution, durable intent appends, paired capture authority, warming Words inbox, 5-field runtime & callback-only coalescing/epoch, prepared eviction on disposed retry, cross-tab discard lock, no-dup retry, flush-isolated Undo, pre-suspended card preservation, unified S.taken ownership, add->save transfer to synced draft, and 501/502 high-volume durable delivery', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    try {
      await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(
        () =>
          Boolean(
            window.__BUNKI_STUDY_BRIDGE__?.adoptSharedStudyAdapter &&
              window.__BUNKI_OPEN_ENTRY?.has('word', '会う'),
          ),
        null,
        { timeout: 25000 },
      );

      // Part A: Guards 1, 2, 3, 4, 5, 6
      const guards1To6 = await page.evaluate(`(async () => {
        const ij = await import('/vendor/shared-study-engine/client/player/intent-journal.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevLoader = window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__;
        const origSetItem = Storage.prototype.setItem;

        // Guard 1: Same host resolves Alice/g1 at call start, switches to Bob/g2 while loading ->
        //          warmup pin MUST reject 'shared-host-superseded' and write ZERO pins!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        let currentLiveId = { environment: 'r8-g1', learner: 'alice', installation: 'inst-1', generation: 'g1', pairingRef: 'r8-g1|alice|inst-1|g1' };
        let releaseLoader1;
        const bobJournal = ij.createLocalIntentJournal({ storage: null, learner: 'bob', installId: 'inst-2' });
        const bobAdapter = {
          identity: { environment: 'r8-g1', learner: 'bob', installation: 'inst-2' },
          generation: 'g2',
          pairingRef: 'r8-g1|bob|inst-2|g2',
          catalog: [],
          backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
          intentJournal: bobJournal,
          intentStorage: null,
        };
        const mutatingHost = {
          resolveIdentity: async () => ({ ...currentLiveId }),
        };
        window.bunkiSharedStudyHost = mutatingHost;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => new Promise((r) => { releaseLoader1 = () => r(bobAdapter); });
        const warmBridge1 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const pinP1 = warmBridge1.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:機密' });
        await new Promise((r) => setTimeout(r, 15));
        // Switch live host from Alice/g1 to Bob/g2 BEFORE loader resolves!
        currentLiveId = { environment: 'r8-g1', learner: 'bob', installation: 'inst-2', generation: 'g2', pairingRef: 'r8-g1|bob|inst-2|g2' };
        releaseLoader1();
        const g1Err = await pinP1.then(() => null, (e) => e?.message || 'err');
        const g1BobEntries = bobJournal.readEntries().length;

        // Guard 2: Replacing Host A with Host B -> getBridge() NEVER returns A's adapter, AND
        //          already-queued live write on A rejects 'shared-host-superseded' with ZERO writes!
        const jA = ij.createLocalIntentJournal({ storage: null, learner: 'alice-g2', installId: 'inst-a2' });
        const hostA = { identity: { environment: 'r8-g2', learner: 'alice-g2', installation: 'inst-a2' }, generation: 'ga' };
        const adapterA = {
          identity: { environment: 'r8-g2', learner: 'alice-g2', installation: 'inst-a2' },
          generation: 'ga',
          catalog: [],
          backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
          intentJournal: jA,
          intentStorage: null,
        };
        window.bunkiSharedStudyHost = hostA;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapterA, hostA);
        const bridgeA = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        // Swap global host to Host B (without manually clearing __BUNKI_ACTIVE_STUDY_ADAPTER__)!
        const hostB = { identity: { environment: 'r8-g2', learner: 'bob-g2', installation: 'inst-b2' }, generation: 'gb' };
        window.bunkiSharedStudyHost = hostB;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => new Promise(() => {});
        const bridgeAfterSwap = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const getBridgeReturnedA = bridgeAfterSwap.adapter === adapterA;
        const staleWriteErr = await bridgeA.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:漏洩' }).then(() => null, (e) => e?.message || 'err');
        const g2AEntries = jA.readEntries().length;

        // Guard 3: Warmup queue-pin with surface '会う' / taskKey 'word:会う' resolves against
        //          READY adapter's catalog tuple instead of literal 'word:会う'!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const realAuTuple = '["kotoba","v1:au","vocabulary.read.v1"]';
        const jG3 = ij.createLocalIntentJournal({ storage: null, learner: 'alice-g3', installId: 'inst-g3' });
        const adapterG3 = {
          identity: { environment: 'r8-g3', learner: 'alice-g3', installation: 'inst-g3' },
          catalog: [{ taskKey: realAuTuple, term: '会う', form: '会う', reading: 'あう', entrySeq: '1192560' }],
          backend: {
            catalogEntries: () => [{ taskKey: realAuTuple, term: '会う', form: '会う', reading: 'あう', entrySeq: '1192560' }],
            readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }),
          },
          intentJournal: jG3,
          intentStorage: null,
        };
        const hostG3 = { identity: adapterG3.identity };
        let releaseG3;
        window.bunkiSharedStudyHost = hostG3;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => new Promise((r) => { releaseG3 = () => r(adapterG3); });
        const warmG3 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const g3PinP = warmG3.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:会う', surface: '会う', reading: 'あう' });
        releaseG3();
        await g3PinP;
        const g3Pinned = jG3.readProjection().pinnedTaskKeys;

        // Guard 4: Quota failure on queue-pin AND card-request rejects cleanly (0 phantom pins, 0 orphan drafts, generator never called)!
        const g4Key = 'bunki-shared-study:intent-journal:v1:r8-g4:alice-g4';
        localStorage.removeItem(g4Key);
        const jG4 = ij.createLocalIntentJournal({ storage: localStorage, storageKey: g4Key, learner: 'alice-g4', installId: 'inst-g4' });
        let g4GenCalls = 0;
        const adapterG4 = {
          identity: { environment: 'r8-g4', learner: 'alice-g4', installation: 'inst-g4' },
          catalog: [],
          backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
          intentJournal: jG4,
          intentStorage: localStorage,
          requestCardDraft: async () => { g4GenCalls += 1; return { status: 'ready' }; },
        };
        window.bunkiSharedStudyHost = null;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapterG4, null);
        const bridgeG4 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        let g4PinErr = null;
        let g4ReqErr = null;
        try {
          Storage.prototype.setItem = function (k, v) {
            if (k === g4Key) throw new DOMException('Quota exceeded', 'QuotaExceededError');
            return origSetItem.call(this, k, v);
          };
          g4PinErr = await bridgeG4.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:満杯ピン' }).then(() => null, (e) => e?.name || e?.message || 'err');
          g4ReqErr = await bridgeG4.dispatchIntentAction({ type: 'card-request', surface: '満杯語', reading: 'まんぱいご', contextSentence: '文' }).then(() => null, (e) => e?.name || e?.message || 'err');
        } finally {
          Storage.prototype.setItem = origSetItem;
        }
        await new Promise((r) => setTimeout(r, 20));
        const g4PhantomPins = jG4.readProjection().pinnedTaskKeys.length;
        const g4OrphanDrafts = jG4.readDrafts().length;
        localStorage.removeItem(g4Key);

        // Guard 5: Paired capture authority: failed replica capture REJECTS addCapture; quota-full
        //          localStorage during accepted replica capture produces ZERO duplicate provisional rows!
        const acceptedReplicaCaps = [];
        let failCaptureMode = true;
        const adapterG5 = {
          identity: { environment: 'r8-g5', learner: 'alice-g5', installation: 'inst-g5' },
          catalog: [],
          backend: {
            readProjection: () => ({ tasks: {}, introductions: {}, captures: acceptedReplicaCaps }),
            capture: async (_a, c) => {
              if (failCaptureMode) return { kind: 'failed', persisted: false, reason: 'replica-down' };
              const evId = 'ev-g5-1';
              acceptedReplicaCaps.push({ ...c, id: evId, ts: Date.now() });
              return { kind: 'durable', persisted: true, eventId: evId };
            },
          },
          intentJournal: ij.createLocalIntentJournal({ storage: null, learner: 'alice-g5', installId: 'inst-g5' }),
          intentStorage: null,
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapterG5, null);
        const bridgeG5 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const g5FailErr = await bridgeG5.addCapture({ kind: 'lookup', surface: '失敗語', reading: 'しっぱいご' }).then(() => null, (e) => e?.message || 'err');
        failCaptureMode = false;
        let g5CapsUnderQuota = [];
        try {
          Storage.prototype.setItem = function () {
            throw new DOMException('Quota exceeded', 'QuotaExceededError');
          };
          await bridgeG5.addCapture({ kind: 'lookup', surface: '正規語', reading: 'せいきご', contextTaskKey: 'article:g5' });
          g5CapsUnderQuota = bridgeG5.readCaptures();
        } finally {
          Storage.prototype.setItem = origSetItem;
        }

        // Guard 6: Opening Words surface while shared-study warmup is held throws ZERO errors!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.bunkiSharedStudyHost = { active: true };
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => new Promise(() => {});
        const warmJournalMethods = window.__BUNKI_STUDY_BRIDGE__.getBridge().intentJournal;
        const g6HasHistoricalMethods =
          typeof warmJournalMethods.isHistoricalPreviewDismissed === 'function' &&
          typeof warmJournalMethods.readDismissedHistoricalKeys === 'function' &&
          typeof warmJournalMethods.dismissHistoricalPreview === 'function';
        let g6WordsError = null;
        try {
          const wordsTab = document.querySelector('[data-view="words"], #tab-words, button[data-nav="words"]');
          if (wordsTab) wordsTab.click();
          else if (window.location.hash !== '#words') window.location.hash = '#words';
          await new Promise((r) => setTimeout(r, 40));
        } catch (err) {
          g6WordsError = err?.message || String(err);
        }

        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;
        return {
          g1Err,
          g1BobEntries,
          getBridgeReturnedA,
          staleWriteErr,
          g2AEntries,
          g3Pinned,
          realAuTuple,
          g4PinErr,
          g4ReqErr,
          g4PhantomPins,
          g4OrphanDrafts,
          g4GenCalls,
          g5FailErr,
          g5AcceptedCount: g5CapsUnderQuota.length,
          g5AcceptedId: g5CapsUnderQuota[0]?.id || null,
          g5AcceptedCtx: g5CapsUnderQuota[0]?.contextTaskKey || null,
          g6HasHistoricalMethods,
          g6WordsError,
        };
      })()`);
      expect(guards1To6.g1Err).toBe('shared-host-superseded');
      expect(guards1To6.g1BobEntries).toBe(0);
      expect(guards1To6.getBridgeReturnedA).toBe(false);
      expect(guards1To6.staleWriteErr).toBe('shared-host-superseded');
      expect(guards1To6.g2AEntries).toBe(0);
      expect(guards1To6.g3Pinned).toEqual([guards1To6.realAuTuple]);
      expect(guards1To6.g4PinErr).toBeTruthy();
      expect(guards1To6.g4ReqErr).toBeTruthy();
      expect(guards1To6.g4PhantomPins).toBe(0);
      expect(guards1To6.g4OrphanDrafts).toBe(0);
      expect(guards1To6.g4GenCalls).toBe(0);
      expect(guards1To6.g5FailErr).toBe('replica-down');
      expect(guards1To6.g5AcceptedCount).toBe(1);
      expect(guards1To6.g5AcceptedId).toBe('ev-g5-1');
      expect(guards1To6.g5AcceptedCtx).toBe('article:g5');
      expect(guards1To6.g6HasHistoricalMethods).toBe(true);
      expect(guards1To6.g6WordsError).toBeNull();

      // Part B: Guards 7 & 8 (shared-study-runtime.mjs)
      const guards7And8 = await page.evaluate(`(async () => {
        const ssr = await import('/shared-study-runtime.mjs');
        const sss = await import('/shared-study-storage.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;

        // Guard 7a: Callback-only host — 2 concurrent cold calls for SAME frozen fresh binding
        //           coalesce into 1 init (NO installation-exists error)!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const dbCoal = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r8-coal-' + Date.now() });
        const frozenFresh = Object.freeze({
          storage: dbCoal,
          identity: Object.freeze({ environment: 'r8-coal', learner: 'alice-1', installation: 'inst-1', generation: 'g1', mode: 'fresh' }),
        });
        const coalHost = { withAdapter: async (fn) => fn(frozenFresh) };
        window.bunkiSharedStudyHost = coalHost;
        const [ca1, ca2] = await Promise.all([ssr.sharedStudyRuntime(), ssr.sharedStudyRuntime()]);
        const coalSameAdapter = ca1 === ca2 && ca1?.identity?.learner === 'alice-1';
        ca1?.backend?.dispose?.();

        // Guard 7b: Callback-only publication epoch — A pauses in onReady, B runs & publishes ->
        //           A finishing onReady MUST reject 'shared-host-superseded' and NOT overwrite global B!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const dbEpA = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r8-epa-' + Date.now() });
        const dbEpB = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r8-epb-' + Date.now() });
        const bindEpA = Object.freeze({
          storage: dbEpA,
          identity: Object.freeze({ environment: 'r8-ep', learner: 'ep-a', installation: 'inst-epa', generation: 'g1', mode: 'fresh' }),
        });
        const bindEpB = Object.freeze({
          storage: dbEpB,
          identity: Object.freeze({ environment: 'r8-ep', learner: 'ep-b', installation: 'inst-epb', generation: 'g2', mode: 'fresh' }),
        });
        let epActive = bindEpA;
        let epAEntered;
        let releaseEpA;
        const epAEnteredP = new Promise((r) => { epAEntered = r; });
        const epHost = {
          withAdapter: async (fn) => fn(epActive),
          onReady: async (ad) => {
            if (ad.identity.learner === 'ep-a') {
              epAEntered();
              await new Promise((r) => { releaseEpA = r; });
            }
          },
        };
        window.bunkiSharedStudyHost = epHost;
        const epAProm = ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        await epAEnteredP;
        epActive = bindEpB;
        const epBRes = await ssr.sharedStudyRuntime();
        releaseEpA();
        const epAErr = await epAProm;
        const epFinalPublished = window.__BUNKI_ACTIVE_STUDY_ADAPTER__?.identity?.learner || null;
        epBRes?.backend?.dispose?.();

        // Guard 7c: Full 5-field exact mode check — host mutating mode 'fresh' -> 'open' mid-onReady rejects!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const dbMode = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r8-mode-' + Date.now() });
        const modeHost = {
          storage: dbMode,
          identity: { environment: 'r8-m', learner: 'mode-a', installation: 'inst-m', generation: 'g1', mode: 'fresh' },
          onReady: async () => {
            modeHost.identity = { environment: 'r8-m', learner: 'mode-a', installation: 'inst-m', generation: 'g1', mode: 'open' };
          },
        };
        window.bunkiSharedStudyHost = modeHost;
        const modeMutateErr = await ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');

        // Guard 8: onReady failure caches live adapter -> 2nd withAdapter disposes it & throws ->
        //          3rd call evicts disposed adapter and builds a brand-new LIVE adapter whose capture succeeds!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const dbEv = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r8-evict-' + Date.now() });
        let evStep = 0;
        const evHost = {
          withAdapter: async (fn) => {
            evStep += 1;
            let ad;
            try {
              ad = await fn(Object.freeze({
                storage: dbEv,
                identity: Object.freeze({ environment: 'r8-ev', learner: 'ev-alice', installation: 'inst-ev', generation: 'g1', mode: 'fresh' }),
              }));
            } catch (e) {
              if (e?.message !== 'installation-exists') throw e;
              ad = await fn(Object.freeze({
                storage: dbEv,
                identity: Object.freeze({ environment: 'r8-ev', learner: 'ev-alice', installation: 'inst-ev', generation: 'g1', mode: 'open' }),
              }));
            }
            if (evStep === 2) {
              ad.backend.dispose();
              throw new Error('second-attempt-disposed');
            }
            return ad;
          },
          onReady: async () => {
            if (evStep === 1) throw new Error('first-onReady-failed');
          },
        };
        window.bunkiSharedStudyHost = evHost;
        const ev1Err = await ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        const ev2Err = await ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        const ev3Adapter = await ssr.sharedStudyRuntime();
        const ev3Cap = await ev3Adapter.backend.capture(null, {
          surface: '蘇生語', lemma: '蘇生語', reading: 'そせいご', kind: 'lookup', location: 'typed', source: { venue: 'bunki-corridor' },
        });
        ev3Adapter?.backend?.dispose?.();

        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        return {
          coalSameAdapter,
          epAErr,
          epFinalPublished,
          modeMutateErr,
          ev1Err,
          ev2Err,
          ev3CapKind: ev3Cap?.kind || null,
          ev3CapPersisted: Boolean(ev3Cap?.persisted),
        };
      })()`);
      expect(guards7And8.coalSameAdapter).toBe(true);
      expect(guards7And8.epAErr).toBe('shared-host-superseded');
      expect(guards7And8.epFinalPublished).toBe('ep-b');
      expect(guards7And8.modeMutateErr).toBe('shared-host-superseded');
      expect(guards7And8.ev1Err).toBe('first-onReady-failed');
      expect(guards7And8.ev2Err).toBe('second-attempt-disposed');
      expect(guards7And8.ev3CapKind).toBe('durable');
      expect(guards7And8.ev3CapPersisted).toBe(true);

      // Part C: Guards 9, 10, 11, 12, 13, 14, 15
      const guards9To15 = await page.evaluate(`(async () => {
        const ssa = await import('/study-engine-adapter.mjs');
        const ssc = await import('/shared-study-content.mjs');
        const sss = await import('/shared-study-storage.mjs');
        const eng = await import('/vendor/shared-study-engine/client/engine.mjs');
        const ij = await import('/vendor/shared-study-engine/client/player/intent-journal.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const origSetItem = Storage.prototype.setItem;
        const { content } = await ssc.loadSharedContent();
        const t0 = Date.now();
        const dbName = 'bunki-shared-study-r8-main-' + Date.now();
        const jKey = 'bunki-shared-study:intent-journal:v1:test-r8-main:test-r8-alice';
        localStorage.removeItem(jKey);

        const storage = sss.createSharedStudyStorage({ databaseName: dbName });
        const mainAdapter = await ssa.createBunkiStudyAdapter({
          content,
          storage,
          identity: { environment: 'test-r8-main', learner: 'test-r8-alice', installation: 'inst-r8', mode: 'fresh' },
          initialize: async ({ store }) => {
            const event = {
              v: 4, id: '@server:1', learner: 'test-r8-alice', install: '@server', dseq: 1, base: 0,
              ts: t0, epoch: 0, policy: 'nsrs-policy-v1', type: 'permit-grant',
              data: { install: 'inst-r8', permitIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'], ...eng.dayBounds(t0, 'Asia/Tokyo') },
            };
            await store.reconcile({ events: [{ seq: 1, rt: t0, authority: 'server', event, bodyHash: eng.payloadHash(event) }], head: 1 });
          },
        });
        window.bunkiSharedStudyHost = null;

        // Guard 9: Cross-tab terminal discard committed by Tab 2 while Tab 1 is paused in createManualCard ->
        //          Tab 1 detects discard inside lock, skips add-to-study, withdraws card, returns null!
        const origCreate = mainAdapter.backend.createManualCard.bind(mainAdapter.backend);
        let pauseTab1Create = false;
        let tab1Entered;
        let releaseTab1;
        const tab1EnteredP = new Promise((r) => { tab1Entered = r; });
        const tab1Adapter = {
          ...mainAdapter,
          backend: {
            ...mainAdapter.backend,
            createManualCard: async (p) => {
              if (pauseTab1Create) {
                pauseTab1Create = false;
                tab1Entered();
                await new Promise((r) => { releaseTab1 = r; });
              }
              return origCreate(p);
            },
          },
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(tab1Adapter, null);
        const tab1Bridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const r9 = await tab1Bridge.dispatchIntentAction({ type: 'card-request', surface: '別タブ語', reading: 'べつたぶご', contextSentence: '文', generateDraft: false });
        const d9 = 'draft:' + r9.cmdId;
        await tab1Bridge.intentJournal.updateDraftAsync(d9, {
          draftId: d9, requestCmdId: r9.cmdId, word: '別タブ語', surface: '別タブ語', reading: 'べつたぶご', meaning: 'cross tab', sentenceJa: '文', status: 'ready',
        });
        // Second independent tab journal pointing at the SAME localStorage key!
        const tab2Journal = ij.createLocalIntentJournal({
          storage: localStorage,
          storageKey: mainAdapter.intentJournal.storageKey,
          learner: 'test-r8-alice',
          installId: 'inst-r8-tab2',
          getFsrsProjection: () => mainAdapter.backend.readProjection(),
        });
        pauseTab1Create = true;
        const tab1AddP = tab1Bridge.dispatchIntentAction({ type: 'draft-confirm', draftId: d9, disposition: 'add-to-study' });
        await tab1EnteredP;
        // Tab 2 commits terminal discard to shared storage while Tab 1 is paused!
        await tab2Journal.appendAsync('draft-confirm', { draftId: d9, disposition: 'discard' });
        releaseTab1();
        const tab1Res = await tab1AddP;
        await mainAdapter.backend.refresh();
        const g9InQueue = mainAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.term === '別タブ語' || e.form === '別タブ語');
        const g9Tab2Disp = tab2Journal.readProjection().drafts[d9]?.disposition || null;
        tab2Journal.dispose();

        // Guard 10: One-shot failure on post-append ownership updateDraftAsync -> retry completes ONLY
        //           missing ownership metadata with EXACTLY 1 draft-confirm command!
        const origUpdAsync = mainAdapter.intentJournal.updateDraftAsync.bind(mainAdapter.intentJournal);
        let failPostOwnOnce = true;
        const ownRetryJournal = {
            ...mainAdapter.intentJournal,
            updateDraftAsync: async (did, patch, lockedWriter) => {
              if (patch?.backendEligibleByConfirmCmdId && failPostOwnOnce) {
                failPostOwnOnce = false;
                throw new Error('post-own-fail-once');
              }
              return lockedWriter ? lockedWriter.updateDraftAsync(did, patch) : origUpdAsync(did, patch);
            },
          };
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(ownRetryJournal, {
          storage: window.localStorage,
          learner: mainAdapter.identity.learner,
          storageKey: mainAdapter.intentJournal.storageKey,
          delegateWrites: true,
          baseJournal: mainAdapter.intentJournal,
        });
        const ownRetryAdapter = {
          ...mainAdapter,
          intentJournal: ownRetryJournal,
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(ownRetryAdapter, null);
        const br10 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const r10 = await br10.dispatchIntentAction({ type: 'card-request', surface: '重複防止語', reading: 'ちょうふくぼうしご', contextSentence: '文', generateDraft: false });
        const d10 = 'draft:' + r10.cmdId;
        await mainAdapter.intentJournal.updateDraftAsync(d10, {
          draftId: d10, requestCmdId: r10.cmdId, word: '重複防止語', surface: '重複防止語', reading: 'ちょうふくぼうしご', meaning: 'no dup', sentenceJa: '文', status: 'ready',
        });
        const g10FirstErr = await br10.dispatchIntentAction({ type: 'draft-confirm', draftId: d10, disposition: 'add-to-study' }).then(() => null, (e) => e?.message || 'err');
        const g10RetryRes = await br10.dispatchIntentAction({ type: 'draft-confirm', draftId: d10, disposition: 'add-to-study' });
        const g10ConfirmEntries = mainAdapter.intentJournal.readEntries().filter((e) => e.type === 'draft-confirm' && e.data?.draftId === d10);
        const g10OwnerSet = mainAdapter.intentJournal.readDrafts().find((d) => d.draftId === d10)?.backendEligibleByConfirmCmdId === g10RetryRes?.cmdId;

        // Guard 11: Earlier failed sync write sitting in journal pendingWriteOps does NOT make a
        //           subsequent successful Undo retry fail and unsuspend the card!
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(mainAdapter, null);
        const br11 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const r11 = await br11.dispatchIntentAction({ type: 'card-request', surface: '独立取消語', reading: 'どくりつとりけしご', contextSentence: '文', generateDraft: false });
        const d11 = 'draft:' + r11.cmdId;
        await mainAdapter.intentJournal.updateDraftAsync(d11, {
          draftId: d11, requestCmdId: r11.cmdId, word: '独立取消語', surface: '独立取消語', reading: 'どくりつとりけしご', meaning: 'isolated undo', sentenceJa: '文', status: 'ready',
        });
        const c11 = await br11.dispatchIntentAction({ type: 'draft-confirm', draftId: d11, disposition: 'add-to-study' });
        const tk11 = c11.data.taskKey;
        // Inject a one-shot setItem failure on an unrelated sync append so flush() holds an earlier error!
        let failSyncOnce = true;
        try {
          Storage.prototype.setItem = function (k, v) {
            if (k === mainAdapter.intentJournal.storageKey && failSyncOnce) {
              failSyncOnce = false;
              throw new DOMException('Quota exceeded', 'QuotaExceededError');
            }
            return origSetItem.call(this, k, v);
          };
          try { mainAdapter.intentJournal.append('queue-pin', { taskKey: 'word:unrelated-err' }); } catch {}
          await new Promise((r) => setTimeout(r, 25));
        } finally {
          Storage.prototype.setItem = origSetItem;
        }
        // Now Undo c11 — MUST succeed cleanly & card MUST STAY suspended (out of backend.queue())!
        await br11.dispatchIntentAction({ type: 'undo', targetCmdId: c11.cmdId });
        await mainAdapter.backend.refresh();
        const g11CardInQueue = mainAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === tk11);

        // Guard 12: Already-suspended card + failed Undo append -> Undo MUST NOT unsuspend learner's suspension!
        const origAppAsync = mainAdapter.intentJournal.appendAsync.bind(mainAdapter.intentJournal);
        let failUndo12Once = false;
        const preSuspJournal = {
            ...mainAdapter.intentJournal,
            appendAsync: async (type, data, lockedWriter) => {
              if (type === 'undo' && failUndo12Once) {
                failUndo12Once = false;
                throw new Error('undo-12-fail');
              }
              return lockedWriter ? lockedWriter.appendAsync(type, data) : origAppAsync(type, data);
            },
          };
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(preSuspJournal, {
          storage: window.localStorage,
          learner: mainAdapter.identity.learner,
          storageKey: mainAdapter.intentJournal.storageKey,
          delegateWrites: true,
          baseJournal: mainAdapter.intentJournal,
        });
        const preSuspAdapter = {
          ...mainAdapter,
          intentJournal: preSuspJournal,
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(preSuspAdapter, null);
        const br12 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const r12 = await br12.dispatchIntentAction({ type: 'card-request', surface: '既停止語', reading: 'きていしご', contextSentence: '文', generateDraft: false });
        const d12 = 'draft:' + r12.cmdId;
        await mainAdapter.intentJournal.updateDraftAsync(d12, {
          draftId: d12, requestCmdId: r12.cmdId, word: '既停止語', surface: '既停止語', reading: 'きていしご', meaning: 'pre suspended', sentenceJa: '文', status: 'ready',
        });
        const c12 = await br12.dispatchIntentAction({ type: 'draft-confirm', draftId: d12, disposition: 'add-to-study' });
        const tk12 = c12.data.taskKey;
        // Learner explicitly suspends the card themselves!
        await mainAdapter.backend.mutate('suspend', tk12, { on: true });
        await mainAdapter.backend.refresh();
        failUndo12Once = true;
        const g12UndoErr = await br12.dispatchIntentAction({ type: 'undo', targetCmdId: c12.cmdId }).then(() => null, (e) => e?.message || 'err');
        await mainAdapter.backend.refresh();
        const g12StillSuspended = mainAdapter.backend.readProjection().tasks[tk12]?.suspended === true;
        const g12InQueue = mainAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === tk12);

        // Guard 13: Unified S.taken ownership check — S.taken holds 会う -> discarding unconfirmed draft B
        //           with taskKey 'word:会う' omits taskKey so 'word:会う' stays in orderNewCardQueue!
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(mainAdapter, null);
        const br13 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        await window.__BUNKI_STUDY_BRIDGE__.keepWord({ t: 'word', id: '会う' }, '会う');
        const g13TakenHasAu = window.__BUNKI_STUDY_BRIDGE__
          .readCorridorState()
          .taken.some((r) => r?.t === 'word' && r?.id === '会う');
        const r13 = await br13.dispatchIntentAction({ type: 'card-request', surface: '会う', reading: 'あう', contextSentence: '駅で会う。', generateDraft: false });
        const d13 = 'draft:' + r13.cmdId;
        await mainAdapter.intentJournal.updateDraftAsync(d13, {
          draftId: d13, requestCmdId: r13.cmdId, word: '会う', surface: '会う', reading: 'あう', meaning: 'meet', sentenceJa: '駅で会う。', taskKey: 'word:会う', status: 'ready',
        });
        await br13.dispatchIntentAction({ type: 'draft-confirm', draftId: d13, disposition: 'discard', taskKey: 'word:会う' });
        const proj13 = mainAdapter.intentJournal.readProjection();
        const g13AuExcluded = proj13.excludedTaskKeys.includes('word:会う');
        const g13AuOrdered = ij.orderNewCardQueue([{ taskKey: 'word:会う' }], proj13, mainAdapter.backend.readProjection()).ordered.some((e) => e.taskKey === 'word:会う');

        // Guard 14: A:Add -> synced B:Add (NO local raw draft row!) -> A:Save transfers ownership to B ->
        //           card stays active in backend.queue() -> Undo B cleanly withdraws card!
        //           Also standalone A2:Add -> A2:Save withdraws card!
        const r14A = await br13.dispatchIntentAction({ type: 'card-request', surface: '移譲語', reading: 'いじょうご', contextSentence: '文A', generateDraft: false });
        const d14A = 'draft:' + r14A.cmdId;
        await mainAdapter.intentJournal.updateDraftAsync(d14A, {
          draftId: d14A, requestCmdId: r14A.cmdId, word: '移譲語', surface: '移譲語', reading: 'いじょうご', meaning: 'transfer', sentenceJa: '文A', status: 'ready',
        });
        const c14A = await br13.dispatchIntentAction({ type: 'draft-confirm', draftId: d14A, disposition: 'add-to-study' });
        const tk14 = c14A.data.taskKey;
        // Simulate synced draft B:Add with ZERO local raw draft row in intentJournal.readDrafts()!
        const d14B = 'draft:synced-remote-b';
        const c14B = await mainAdapter.intentJournal.appendAsync('draft-confirm', {
          draftId: d14B, disposition: 'add-to-study', taskKey: tk14,
        });
        // Now move A from add-to-study -> save!
        await br13.dispatchIntentAction({ type: 'draft-confirm', draftId: d14A, disposition: 'save', taskKey: tk14 });
        await mainAdapter.backend.refresh();
        const g14ActiveAfterASave = mainAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === tk14);
        // Now Undo B -> MUST withdraw tk14 from backend.queue()!
        await br13.dispatchIntentAction({ type: 'undo', targetCmdId: c14B.cmdId });
        await mainAdapter.backend.refresh();
        const g14ActiveAfterUndoB = mainAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === tk14);

        // Standalone A2:Add -> A2:Save withdraws card directly!
        const r14S = await br13.dispatchIntentAction({ type: 'card-request', surface: '単独保存語', reading: 'たんどくほぞんご', contextSentence: '文', generateDraft: false });
        const d14S = 'draft:' + r14S.cmdId;
        await mainAdapter.intentJournal.updateDraftAsync(d14S, {
          draftId: d14S, requestCmdId: r14S.cmdId, word: '単独保存語', surface: '単独保存語', reading: 'たんどくほぞんご', meaning: 'solo save', sentenceJa: '文', status: 'ready',
        });
        const c14S = await br13.dispatchIntentAction({ type: 'draft-confirm', draftId: d14S, disposition: 'add-to-study' });
        const tk14S = c14S.data.taskKey;
        await br13.dispatchIntentAction({ type: 'draft-confirm', draftId: d14S, disposition: 'save', taskKey: tk14S });
        await mainAdapter.backend.refresh();
        const g14SoloActiveAfterSave = mainAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === tk14S);

        // Guard 15 (Fix #13): Exact high-volume delivery counts (501 + restart recovery, 502 exact
        //           same-ms unique IDs with fixed clock injected AT adapter construction & exact sorted
        //           ID/surface equality) AND real WordSheet footer click pinning the exact tuple read
        //           independently from backend.catalogEntries()!
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(mainAdapter, null);
        // Ensure we are back on drift view (Guard 6 clicked #tab-words -> S.view === 'search'!)
        for (let step = 0; step < 3 && document.body.dataset.view !== 'drift'; step += 1) {
          document.getElementById('back')?.click();
          await new Promise((r) => setTimeout(r, 60));
        }
        const independentCatalogEntry = mainAdapter.backend
          .catalogEntries()
          .find(
            (e) =>
              e?.term &&
              e.contractId === 'vocabulary.read.v1' &&
              window.__BUNKI_OPEN_ENTRY.has('word', e.term) &&
              !mainAdapter.intentJournal.readProjection().pinnedTaskKeys.includes(e.taskKey),
          );
        const expectedCanonicalAuTaskKey = independentCatalogEntry?.taskKey || null;
        const g15DebugBefore = {
          view: document.body.dataset.view,
          term: independentCatalogEntry?.term || null,
          reading: independentCatalogEntry?.reading || null,
          resolved: independentCatalogEntry
            ? window.__BUNKI_STUDY_BRIDGE__.getBridge().resolveTargetTaskKey(independentCatalogEntry.term, independentCatalogEntry.reading || '')
            : null,
        };
        if (independentCatalogEntry) {
          window.__BUNKI_OPEN_ENTRY.open('word', independentCatalogEntry.term);
        }
        // Wait past __BUNKI_OPEN_ENTRY.open's 700ms ghost-click guard before clicking the real footer button!
        await new Promise((r) => setTimeout(r, 760));
        const pinBtn15 = document.querySelector('#sheet [data-word-action="study-next"]');
        const hadPinBtn15 = Boolean(pinBtn15);
        const g15Actions = [...document.querySelectorAll('#sheet [data-word-action]')].map((b) => b.dataset.wordAction);
        pinBtn15?.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true, isPrimary: true }));
        pinBtn15?.click();
        await new Promise((r) => setTimeout(r, 150));
        const g15PinnedCanonical = Boolean(
          expectedCanonicalAuTaskKey &&
            mainAdapter.intentJournal.readProjection().pinnedTaskKeys.includes(expectedCanonicalAuTaskKey),
        );
        document.getElementById('sheet-back')?.click();
        await new Promise((r) => setTimeout(r, 40));

        // Also keep the manual-card 正規ピン語 confirmation + canonical manual task key pin
        // independently verified against mainAdapter.backend.catalogEntries()!
        const br15 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const r15Man = await br15.dispatchIntentAction({
          type: 'card-request',
          surface: '正規ピン語',
          reading: 'せいきぴんご',
          contextSentence: '正規ピン語の例文。',
          generateDraft: false,
        });
        const d15Man = 'draft:' + r15Man.cmdId;
        await mainAdapter.intentJournal.updateDraftAsync(d15Man, {
          draftId: d15Man,
          requestCmdId: r15Man.cmdId,
          word: '正規ピン語',
          surface: '正規ピン語',
          reading: 'せいきぴんご',
          meaning: 'canonical pin word',
          sentenceJa: '正規ピン語の例文。',
          status: 'ready',
        });
        await br15.dispatchIntentAction({
          type: 'draft-confirm',
          draftId: d15Man,
          disposition: 'save-and-study-next',
        });
        const independentManualEntry = mainAdapter.backend
          .catalogEntries()
          .find((e) => e?.term === '正規ピン語' || e?.form === '正規ピン語');
        const g15ManualTaskKey = independentManualEntry?.taskKey || null;
        const g15ManualPinnedCanonical = Boolean(
          g15ManualTaskKey &&
            mainAdapter.intentJournal.readProjection().pinnedTaskKeys.includes(g15ManualTaskKey),
        );

        // 501 captures + reopen storage from scratch (restart recovery) -> exact 501 durable captures!
        const hvDbName = 'bunki-shared-study-r8-hv-' + Date.now();
        const hvStorage = sss.createSharedStudyStorage({ databaseName: hvDbName });
        const hvAdapter1 = await ssa.createBunkiStudyAdapter({
          content,
          storage: hvStorage,
          identity: { environment: 'test-r8-hv', learner: 'test-r8-hv', installation: 'inst-hv1', mode: 'fresh' },
        });
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(hvAdapter1, null);
        const hvBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const hvIds501 = new Set();
        for (let i = 1; i <= 501; i += 1) {
          const res = await hvBridge.addCapture({ kind: 'lookup', surface: '大量語' + i, reading: 'たいりょうご', ts: t0 + i });
          hvIds501.add(res.eventId);
        }
        hvAdapter1.backend.dispose();
        // Reopen on the SAME IndexedDB storage -> restart recovery reads all 501 durable captures!
        const hvAdapter2 = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: hvDbName }),
          identity: { environment: 'test-r8-hv', learner: 'test-r8-hv', installation: 'inst-hv1', mode: 'open' },
        });
        const g15ReopenedCount = hvAdapter2.backend.readProjection().captures.length;
        hvAdapter2.backend.dispose();

        // 502 captures with fixed clock injected AT adapter/backend construction -> exact 502 unique
        // recovered IDs AND exact sorted surfaces!
        const sameMsDbName = 'bunki-shared-study-r8-ms-' + Date.now();
        const fixedClock = () => 1765000000000;
        const msAdapter = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: sameMsDbName }),
          identity: { environment: 'test-r8-ms', learner: 'test-r8-ms', installation: 'inst-ms1', mode: 'fresh' },
          now: fixedClock,
        });
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(msAdapter, null);
        const msBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const expectedMsIds = [];
        const expectedMsSurfaces = [];
        for (let i = 1; i <= 502; i += 1) {
          const surf = '同刻語' + String(i).padStart(3, '0');
          const res = await msBridge.addCapture({ kind: 'lookup', surface: surf, reading: 'どうこくご' });
          expectedMsIds.push(res.eventId);
          expectedMsSurfaces.push(surf);
        }
        await msAdapter.backend.refresh();
        const msRecovered = msAdapter.backend.readProjection().captures;
        const recoveredMsIdsSorted = msRecovered.map((c) => c.id).sort();
        const expectedMsIdsSorted = [...expectedMsIds].sort();
        const recoveredMsSurfacesSorted = msRecovered.map((c) => c.surface).sort();
        const expectedMsSurfacesSorted = [...expectedMsSurfaces].sort();
        const g15SameMsExactIdsMatch =
          recoveredMsIdsSorted.length === 502 &&
          recoveredMsIdsSorted.every((id, idx) => id === expectedMsIdsSorted[idx]);
        const g15SameMsExactSurfacesMatch =
          recoveredMsSurfacesSorted.length === 502 &&
          recoveredMsSurfacesSorted.every((s, idx) => s === expectedMsSurfacesSorted[idx]);
        const sameMsEventIds = new Set(expectedMsIds);
        const g15SameMsDelivered = msRecovered.length;
        msAdapter.backend.dispose();
        mainAdapter.backend.dispose();
        localStorage.removeItem(jKey);

        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        return {
          tab1Res,
          g9InQueue,
          g9Tab2Disp,
          g10FirstErr,
          g10ConfirmCount: g10ConfirmEntries.length,
          g10OwnerSet,
          g11CardInQueue,
          g12UndoErr,
          g12StillSuspended,
          g12InQueue,
          g13TakenHasAu,
          g13AuExcluded,
          g13AuOrdered,
          g14ActiveAfterASave,
          g14ActiveAfterUndoB,
          g14SoloActiveAfterSave,
          hadPinBtn15,
          g15DebugBefore,
          g15Actions,
          expectedCanonicalAuTaskKey,
          g15PinnedCanonical,
          g15ManualTaskKey,
          g15ManualPinnedCanonical,
          g15Unique501: hvIds501.size,
          g15ReopenedCount,
          g15SameMsUnique: sameMsEventIds.size,
          g15SameMsDelivered,
          g15SameMsExactIdsMatch,
          g15SameMsExactSurfacesMatch,
        };
      })()`);
      expect(guards9To15.tab1Res).toBeNull();
      expect(guards9To15.g9InQueue).toBe(false);
      expect(guards9To15.g9Tab2Disp).toBe('discard');
      expect(guards9To15.g10FirstErr).toBe('post-own-fail-once');
      expect(guards9To15.g10ConfirmCount).toBe(1);
      expect(guards9To15.g10OwnerSet).toBe(true);
      expect(guards9To15.g11CardInQueue).toBe(false);
      expect(guards9To15.g12UndoErr).toBe('undo-12-fail');
      expect(guards9To15.g12StillSuspended).toBe(true);
      expect(guards9To15.g12InQueue).toBe(false);
      expect(guards9To15.g13TakenHasAu).toBe(true);
      expect(guards9To15.g13AuExcluded).toBe(false);
      expect(guards9To15.g13AuOrdered).toBe(true);
      expect(guards9To15.g14ActiveAfterASave).toBe(true);
      expect(guards9To15.g14ActiveAfterUndoB).toBe(false);
      expect(guards9To15.g14SoloActiveAfterSave).toBe(false);
      expect(guards9To15.hadPinBtn15).toBe(true);
      expect(guards9To15.expectedCanonicalAuTaskKey).toBeTruthy();
      expect(guards9To15.g15PinnedCanonical).toBe(true);
      expect(guards9To15.g15ManualTaskKey).toBeTruthy();
      expect(guards9To15.g15ManualPinnedCanonical).toBe(true);
      expect(guards9To15.g15Unique501).toBe(501);
      expect(guards9To15.g15ReopenedCount).toBe(501);
      expect(guards9To15.g15SameMsUnique).toBe(502);
      expect(guards9To15.g15SameMsDelivered).toBe(502);
      expect(guards9To15.g15SameMsExactIdsMatch).toBe(true);
      expect(guards9To15.g15SameMsExactSurfacesMatch).toBe(true);

      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 420000);

  it('Round 9 final closure: paired-host 2nd call, strict 5-field & live IDB checks, locked owner validation, shared disposal, Words search repaint, and cross-tab lock atomicity', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    try {
      await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(
        () => Boolean(window.__BUNKI_STUDY_BRIDGE__ && window.__BUNKI_OPEN_ENTRY?.has('word', '会う')),
        null,
        { timeout: 25000 },
      );

      // Part A: Fixes #1, #2, #3, #4, #5, #6, #7 (runtime, paired-host, disposal, warming WordSheet & Words repaint)
      const partA = await page.evaluate(`(async () => {
        const ssr = await import('./shared-study-runtime.mjs');
        const sph = await import('./shared-study-paired-host.mjs');
        const ssc = await import('./shared-study-content.mjs');
        const ssa = await import('./study-engine-adapter.mjs');
        const sss = await import('./shared-study-storage.mjs');
        const ij = await import('./vendor/shared-study-engine/client/player/intent-journal.mjs');
        const { content } = await ssc.loadSharedContent();
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevLoader = window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__;

        // R9-1: Production shared-study-paired-host called TWICE via sharedStudyRuntime() -> BOTH succeed!
        const r9Inst = 'bunkiweb-' + String(Date.now()).padStart(32, 'a').slice(-32);
        const r9Scope = { environment: 'dev', learner: 'test-r9-paired', installation: r9Inst };
        const r9B64 = btoa(JSON.stringify([r9Scope.environment, r9Scope.learner, r9Scope.installation]))
          .replace(/=/g, '').replace(/\\+/g, '-').replace(/\\//g, '_');
        const r9Token = 'nsrs_dev_' + r9B64 + '.' + 'c'.repeat(64);
        let r9Device = {
          format: 'bunki-study-device/v1',
          server: 'http://127.0.0.1:8787',
          scope: r9Scope,
          generation: 'gen-r9-1',
          phase: 'allocated',
          pairedAt: Date.now(),
          ended: null,
        };
        const r9CredStore = {
          read: async () => ({ device: { ...r9Device }, token: r9Token }),
          markReady: async (ref) => {
            if (r9Device.generation !== ref.generation) return false;
            r9Device = { ...r9Device, phase: 'ready' };
            return true;
          },
          synced: async () => {},
          end: async () => {},
        };
        const r9Fetch = async (url, init = {}) => {
          const method = (init.method || 'GET').toUpperCase();
          const makeResp = (body) => {
            const resp = new Response(JSON.stringify(body), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
            Object.defineProperty(resp, 'url', { value: String(url), configurable: true });
            return resp;
          };
          if (method === 'GET' && String(url).includes('/v1/events')) {
            return makeResp({ scope: r9Scope, events: [], head: 0 });
          }
          if (method === 'POST' && String(url).includes('/v1/events')) {
            const parsed = init.body ? JSON.parse(init.body) : { events: [] };
            return makeResp({
              scope: r9Scope,
              head: (parsed.events || []).length,
              acks: (parsed.events || []).map((row, idx) => ({
                id: row.event?.id,
                bodyHash: row.bodyHash,
                seq: idx + 1,
              })),
            });
          }
          return makeResp({ ok: true });
        };
        const pairedHost = await sph.openPairedStudyHost({
          store: r9CredStore,
          fetch: r9Fetch,
          endedMark: { get: () => null, set: () => {}, clear: () => {} },
          announce: () => {},
          storageFactory: (opts) => sss.createSharedStudyStorage({ ...opts, databaseName: 'bunki-shared-study-r9-paired-' + Date.now() }),
        });
        window.bunkiSharedStudyHost = pairedHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const pCall1 = await ssr.sharedStudyRuntime();
        const pCall2 = await ssr.sharedStudyRuntime();
        const r9_1SameAdapter = pCall1 === pCall2 && Boolean(pCall1?.backend);
        const r9_1HealthyClosedNull = pairedHost.status().closed === null;
        const r9_1Cap = await pCall2.backend.capture(null, { surface: '健全語', reading: 'けんぜんご', kind: 'lookup', location: 'typed', source: { venue: 'bunki-corridor' } });
        await pairedHost.dispose();

        // R9-2: Generation removed during onReady + wildcard '*' rejected BEFORE global assignment!
        const dbR92 = 'bunki-shared-study-r9-2-' + Date.now();
        let readyEventsR92 = 0;
        const onReadyEvR92 = () => { readyEventsR92 += 1; };
        window.addEventListener('bunki-shared-study-adapter-ready', onReadyEvR92);
        const genDropHost = {
          identity: { environment: 'test-r9-2', learner: 'alice-r9-2', installation: 'inst-r9-2', mode: 'fresh' },
          generation: 'gen-initial',
          storage: sss.createSharedStudyStorage({ databaseName: dbR92 }),
          onReady: async () => {
            genDropHost.generation = null;
          },
        };
        window.bunkiSharedStudyHost = genDropHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const r9_2DropErr = await ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        const r9_2GlobalUnsetAfterDrop = window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === null;
        const r9_2ZeroReadyEvents = readyEventsR92 === 0;
        const wildcardHost = {
          identity: { environment: 'test-r9-2', learner: 'alice-r9-2', installation: 'inst-r9-2w', mode: 'fresh' },
          generation: '*',
          storage: sss.createSharedStudyStorage({ databaseName: dbR92 + '-w' }),
        };
        window.bunkiSharedStudyHost = wildcardHost;
        const r9_2WildcardErr = await ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        window.removeEventListener('bunki-shared-study-adapter-ready', onReadyEvR92);

        // R9-3: Held journal Web Lock host switch A->B + resolver-only host switch + card-request hook captured before await!
        const jKeyR93 = 'bunki-shared-study:intent-journal:v1:test-r9-3:alice-r9-3:' + Date.now();
        localStorage.removeItem(jKeyR93);
        const jR93 = ij.createLocalIntentJournal({
          storage: localStorage,
          storageKey: jKeyR93,
          learner: 'alice-r9-3',
          installId: 'inst-r9-3a',
        });
        const aR93 = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r9-3a-' + Date.now() }),
          identity: { environment: 'test-r9-3', learner: 'alice-r9-3', installation: 'inst-r9-3a', mode: 'fresh' },
          intentJournal: jR93,
          intentStorage: localStorage,
        });
        const hostR93A = {
          identity: { environment: 'test-r9-3', learner: 'alice-r9-3', installation: 'inst-r9-3a' },
        };
        let hostR93BHookCalls = 0;
        const hostR93B = {
          identity: { environment: 'test-r9-3', learner: 'bob-r9-3', installation: 'inst-r9-3b' },
          requestCardDraft: async () => { hostR93BHookCalls += 1; return { status: 'ready', meaning: 'leaked' }; },
        };
        window.bunkiSharedStudyHost = hostR93A;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(aR93, hostR93A);
        const brR93A = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        let releaseLockR93;
        let lockHeldResolve;
        const lockHeldP = new Promise((r) => { lockHeldResolve = r; });
        const lockP = navigator.locks.request('nsrs-intent-journal:' + jKeyR93, async () => {
          lockHeldResolve();
          await new Promise((r) => { releaseLockR93 = r; });
        });
        await lockHeldP;
        const lockedPinP = brR93A.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:ロック競合' });
        const lockedReqP = brR93A.dispatchIntentAction({ type: 'card-request', surface: '機密文', reading: 'きみつぶん', contextSentence: 'Aの秘密文' });
        await new Promise((r) => setTimeout(r, 20));
        // Switch host A -> B while lock is held!
        window.bunkiSharedStudyHost = hostR93B;
        releaseLockR93();
        await lockP;
        const r9_3LockPinErr = await lockedPinP.then(() => null, (e) => e?.message || 'err');
        const r9_3LockReqErr = await lockedReqP.then(() => null, (e) => e?.message || 'err');
        await new Promise((r) => setTimeout(r, 30));
        const r9_3PinsOnA = jR93.readEntries().filter((e) => e.type === 'queue-pin').length;
        const r9_3HookCallsOnB = hostR93BHookCalls;

        // Resolver-only host switching Alice -> Bob rejects pin with 0 writes!
        let resLearner = 'alice-r9-3';
        const resolverOnlyHost = {
          resolveIdentity: async () => ({ environment: 'test-r9-3', learner: resLearner, installation: 'inst-r9-3a' }),
        };
        window.bunkiSharedStudyHost = resolverOnlyHost;
        const aR93Res = { ...aR93 };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(aR93Res, resolverOnlyHost);
        const brRes = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        resLearner = 'bob-r9-3';
        const r9_3ResolverErr = await brRes.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:リゾルバ競合' }).then(() => null, (e) => e?.message || 'err');
        const r9_3ResolverPins = jR93.readEntries().filter((e) => e.type === 'queue-pin').length;
        aR93.backend.dispose();
        localStorage.removeItem(jKeyR93);

        // R9-4: Shared disposal WeakSet rejects real disposed adapter + removing host drops bridge +
        //       replacing host A with sync host B warms B cleanly past stale A!
        const dbR94A = 'bunki-shared-study-r9-4a-' + Date.now();
        const dbR94B = 'bunki-shared-study-r9-4b-' + Date.now();
        const hostR94A = {
          identity: { environment: 'test-r9-4', learner: 'alice-r9-4', installation: 'inst-r9-4a', mode: 'fresh' },
          storage: sss.createSharedStudyStorage({ databaseName: dbR94A }),
        };
        window.bunkiSharedStudyHost = hostR94A;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = undefined;
        const realA4 = await ssr.sharedStudyRuntime();
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(realA4, hostR94A);
        const brA4 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        realA4.backend.dispose();
        const r9_4DisposedFlag = ssr.isSharedAdapterDisposed(realA4);
        const r9_4DisposedPinErr = await brA4.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:破棄後' }).then(() => null, (e) => e?.message || 'err');
        // Removing host A immediately drops A's bridge from getBridge()!
        const liveA4 = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: dbR94A + '-2' }),
          identity: { environment: 'test-r9-4', learner: 'alice-r9-4', installation: 'inst-r9-4a2', mode: 'fresh' },
        });
        window.bunkiSharedStudyHost = hostR94A;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(liveA4, hostR94A);
        window.bunkiSharedStudyHost = null;
        const brAfterRemove = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const r9_4DroppedOnHostRemove = brAfterRemove.adapter === null;
        // Replacing host A with sync host B while stale liveA4 sits in global warms B cleanly!
        const hostR94B = {
          identity: { environment: 'test-r9-4', learner: 'bob-r9-4', installation: 'inst-r9-4b', mode: 'fresh' },
          storage: sss.createSharedStudyStorage({ databaseName: dbR94B }),
        };
        window.bunkiSharedStudyHost = hostR94B;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = liveA4;
        const brWarmB = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const r9_4PinB = await brWarmB.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:交代後B' });
        const r9_4BActiveLearner = window.__BUNKI_ACTIVE_STUDY_ADAPTER__?.identity?.learner || null;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__?.backend?.dispose?.();
        liveA4.backend.dispose();

        // R9-5: Warming WordSheet footer click with BOTH local S.taken (entrySeq) AND replica tuple
        //       pins the REAL replica tuple (NOT 'word:<term>')!
        const r95Adapter = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r9-5-' + Date.now() }),
          identity: { environment: 'test-r9-5', learner: 'alice-r9-5', installation: 'inst-r9-5', mode: 'fresh' },
        });
        const r95Entry = r95Adapter.backend
          .catalogEntries()
          .find((e) => e?.term && e.contractId === 'vocabulary.read.v1' && window.__BUNKI_OPEN_ENTRY.has('word', e.term));
        const r95Term = r95Entry?.term || '';
        const r95ExpectedTuple = r95Entry?.taskKey || null;
        await window.__BUNKI_STUDY_BRIDGE__.keepWord({ t: 'word', id: r95Term, cueReading: r95Entry?.reading || '' }, r95Term);
        let releaseWarm5;
        const warmHost5 = { identity: { environment: 'test-r9-5', learner: 'alice-r9-5', installation: 'inst-r9-5' } };
        window.bunkiSharedStudyHost = warmHost5;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => new Promise((r) => { releaseWarm5 = () => r(r95Adapter); });
        window.__BUNKI_OPEN_ENTRY.open('word', r95Term);
        // Wait past __BUNKI_OPEN_ENTRY.open's 700ms ghost-click guard before clicking!
        await new Promise((r) => setTimeout(r, 760));
        const warmPinBtn5 = document.querySelector('#sheet [data-word-action="study-next"]');
        const r9_5HadBtn = Boolean(warmPinBtn5);
        warmPinBtn5?.click();
        await new Promise((r) => setTimeout(r, 30));
        releaseWarm5?.();
        await new Promise((r) => setTimeout(r, 200));
        const r9_5PinnedKeys = r95Adapter.intentJournal.readProjection().pinnedTaskKeys;
        const r9_5PinnedRealTuple = Boolean(
          r95ExpectedTuple &&
            r9_5PinnedKeys.includes(r95ExpectedTuple) &&
            !r9_5PinnedKeys.includes('word:' + r95Term),
        );
        document.getElementById('sheet-back')?.click();
        r95Adapter.backend.dispose();

        // R9-6: Words screen (S.view === 'search') automatically repaints when warmup finishes!
        const r96Adapter = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r9-6-' + Date.now() }),
          identity: { environment: 'test-r9-6', learner: 'alice-r9-6', installation: 'inst-r9-6', mode: 'fresh' },
        });
        await r96Adapter.backend.capture(null, {
          surface: '自動再描画語',
          reading: 'じどうさいびょうがご',
          kind: 'unknown',
          location: 'typed',
          source: { venue: 'bunki-corridor', context: '自動再描画語を確認する。' },
        });
        await r96Adapter.backend.refresh();
        let releaseWarm6;
        const warmHost6 = { identity: { environment: 'test-r9-6', learner: 'alice-r9-6', installation: 'inst-r9-6' } };
        window.bunkiSharedStudyHost = warmHost6;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => new Promise((r) => { releaseWarm6 = () => r(r96Adapter); });
        // Navigate into the real Words room (S.view === 'search') while warmup is still held!
        if (!document.querySelector('#tab-words, #tab-dictionary')) {
          document.getElementById('enter-shelf')?.click();
          await new Promise((r) => setTimeout(r, 80));
        }
        document.querySelector('#tab-words, #tab-dictionary')?.click();
        await new Promise((r) => setTimeout(r, 120));
        const r9_6ViewIsSearch = document.body.dataset.view === 'search';
        const r9_6BeforeText = document.querySelector('[data-words-inbox="true"]')?.textContent || '';
        releaseWarm6?.();
        await new Promise((r) => setTimeout(r, 250));
        const r9_6AfterText = document.querySelector('[data-words-inbox="true"]')?.textContent || '';
        r96Adapter.backend.dispose();

        // R9-7: Callback-only held withAdapter coalescing (2 concurrent calls, 0 installation-exists)
        //       AND delayed cached Alice call rejects after Bob publishes on the same host!
        const dbR97A = 'bunki-shared-study-r9-7a-' + Date.now();
        const dbR97B = 'bunki-shared-study-r9-7b-' + Date.now();
        const frozenFreshA = Object.freeze({
          identity: Object.freeze({ environment: 'test-r9-7', learner: 'alice-r9-7', installation: 'inst-r9-7a', mode: 'fresh' }),
          storage: sss.createSharedStudyStorage({ databaseName: dbR97A }),
        });
        const frozenFreshB = Object.freeze({
          identity: Object.freeze({ environment: 'test-r9-7', learner: 'bob-r9-7', installation: 'inst-r9-7b', mode: 'fresh' }),
          storage: sss.createSharedStudyStorage({ databaseName: dbR97B }),
        });
        let holdFirstWithAdapter = true;
        let firstReadyInCb;
        const firstInCbP = new Promise((r) => { firstReadyInCb = r; });
        let releaseFirstWithAdapter;
        let currentCbBinding = frozenFreshA;
        let pauseReusedAlice = false;
        let reusedAlicePaused;
        const reusedAlicePausedP = new Promise((r) => { reusedAlicePaused = r; });
        let releaseReusedAlice;
        const cbHost7 = {
          withAdapter: async (cb) => {
            const b = currentCbBinding;
            const out = await cb(b);
            if (holdFirstWithAdapter && b === frozenFreshA) {
              holdFirstWithAdapter = false;
              firstReadyInCb();
              await new Promise((r) => { releaseFirstWithAdapter = r; });
            } else if (pauseReusedAlice && b === frozenFreshA) {
              pauseReusedAlice = false;
              reusedAlicePaused();
              await new Promise((r) => { releaseReusedAlice = r; });
            }
            return out;
          },
        };
        window.bunkiSharedStudyHost = cbHost7;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = undefined;
        const c7_1P = ssr.sharedStudyRuntime();
        await firstInCbP;
        const c7_2P = ssr.sharedStudyRuntime();
        await new Promise((r) => setTimeout(r, 30));
        releaseFirstWithAdapter();
        const [c7_1, c7_2] = await Promise.all([c7_1P, c7_2P]);
        const r9_7CoalescedSame = c7_1 === c7_2 && c7_1?.identity?.learner === 'alice-r9-7';

        // Delayed cached Alice rejects after Bob publishes on the SAME callback-only host!
        pauseReusedAlice = true;
        const delayedAliceP = ssr.sharedStudyRuntime();
        await reusedAlicePausedP;
        currentCbBinding = frozenFreshB;
        const bob7 = await ssr.sharedStudyRuntime();
        releaseReusedAlice();
        const r9_7DelayedAliceErr = await delayedAliceP.then(() => null, (e) => e?.message || 'err');
        const r9_7ActiveRemainsBob = window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === bob7 && bob7?.identity?.learner === 'bob-r9-7';
        c7_1?.backend?.dispose?.();
        bob7?.backend?.dispose?.();

        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;
        return {
          r9_1SameAdapter,
          r9_1HealthyClosedNull,
          r9_1CapKind: r9_1Cap?.kind || null,
          r9_2DropErr,
          r9_2GlobalUnsetAfterDrop,
          r9_2ZeroReadyEvents,
          r9_2WildcardErr,
          r9_3LockPinErr,
          r9_3LockReqErr,
          r9_3PinsOnA,
          r9_3HookCallsOnB,
          r9_3ResolverErr,
          r9_3ResolverPins,
          r9_4DisposedFlag,
          r9_4DisposedPinErr,
          r9_4DroppedOnHostRemove,
          r9_4PinBHasCmd: Boolean(r9_4PinB?.cmdId),
          r9_4BActiveLearner,
          r9_5HadBtn,
          r9_5PinnedRealTuple,
          r9_6ViewIsSearch,
          r9_6BeforeHasWord: r9_6BeforeText.includes('自動再描画語'),
          r9_6AfterHasWord: r9_6AfterText.includes('自動再描画語'),
          r9_7CoalescedSame,
          r9_7DelayedAliceErr,
          r9_7ActiveRemainsBob,
        };
      })()`);
      expect(partA.r9_1SameAdapter).toBe(true);
      expect(partA.r9_1HealthyClosedNull).toBe(true);
      expect(partA.r9_1CapKind).toBe('durable');
      expect(partA.r9_2DropErr).toBe('shared-host-superseded');
      expect(partA.r9_2GlobalUnsetAfterDrop).toBe(true);
      expect(partA.r9_2ZeroReadyEvents).toBe(true);
      expect(partA.r9_2WildcardErr).toBe('shared-host-superseded');
      expect(partA.r9_3LockPinErr).toBe('shared-host-superseded');
      expect(partA.r9_3LockReqErr).toBe('shared-host-superseded');
      expect(partA.r9_3PinsOnA).toBe(0);
      expect(partA.r9_3HookCallsOnB).toBe(0);
      expect(partA.r9_3ResolverErr).toBe('shared-host-superseded');
      expect(partA.r9_3ResolverPins).toBe(0);
      expect(partA.r9_4DisposedFlag).toBe(true);
      expect(partA.r9_4DisposedPinErr).toBe('shared-host-superseded');
      expect(partA.r9_4DroppedOnHostRemove).toBe(true);
      expect(partA.r9_4PinBHasCmd).toBe(true);
      expect(partA.r9_4BActiveLearner).toBe('bob-r9-4');
      expect(partA.r9_5HadBtn).toBe(true);
      expect(partA.r9_5PinnedRealTuple).toBe(true);
      expect(partA.r9_6ViewIsSearch).toBe(true);
      expect(partA.r9_6BeforeHasWord).toBe(false);
      expect(partA.r9_6AfterHasWord).toBe(true);
      expect(partA.r9_7CoalescedSame).toBe(true);
      expect(partA.r9_7DelayedAliceErr).toBe('shared-host-superseded');
      expect(partA.r9_7ActiveRemainsBob).toBe(true);

      // Part B: Fixes #8, #9, #10, #11, #12 (atomic cross-tab discard/compensation, consistent snapshot,
      //         post-append metadata retry for reused card + Add->Save, stale-parent suspend, serialized Undo)
      const partB = await page.evaluate(`(async () => {
        const ssc = await import('./shared-study-content.mjs');
        const ssa = await import('./study-engine-adapter.mjs');
        const sss = await import('./shared-study-storage.mjs');
        const eng = await import('./vendor/shared-study-engine/client/engine.mjs');
        const ij = await import('./vendor/shared-study-engine/client/player/intent-journal.mjs');
        const { content } = await ssc.loadSharedContent();
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        window.bunkiSharedStudyHost = null;

        const jKeyB = 'bunki-shared-study:intent-journal:v1:test-r9-b:alice:' + Date.now();
        localStorage.removeItem(jKeyB);
        const tB = Date.now();
        const mainB = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r9-b-' + Date.now() }),
          identity: { environment: 'test-r9-b', learner: 'test-r9-b', installation: 'inst-r9-b1', mode: 'fresh' },
          initialize: async ({ store }) => {
            const event = {
              v: 4, id: '@server:1', learner: 'test-r9-b', install: '@server', dseq: 1, base: 0,
              ts: tB, epoch: 0, policy: 'nsrs-policy-v1', type: 'permit-grant',
              data: { install: 'inst-r9-b1', permitIds: ['pb1', 'pb2', 'pb3', 'pb4', 'pb5', 'pb6', 'pb7', 'pb8'], ...eng.dayBounds(tB, 'Asia/Tokyo') },
            };
            await store.reconcile({ events: [{ seq: 1, rt: tB, authority: 'server', event, bodyHash: eng.payloadHash(event) }], head: 1 });
          },
          intentJournal: ij.createLocalIntentJournal({
            storage: localStorage,
            storageKey: jKeyB,
            learner: 'test-r9-b',
            installId: 'inst-r9-b1',
          }),
          intentStorage: localStorage,
        });

        // R9-8: Cross-tab discard during createManualCard + failed withdrawal compensation
        //       MUST throw AND retain canonical taskKey & ownership on the draft!
        let pause8 = false;
        let entered8;
        const entered8P = new Promise((r) => { entered8 = r; });
        let release8;
        let failSuspend8 = false;
        const origCreate8 = mainB.backend.createManualCard.bind(mainB.backend);
        const origMut8 = mainB.backend.mutate.bind(mainB.backend);
        const adapter8 = {
          ...mainB,
          backend: {
            ...mainB.backend,
            createManualCard: async (p) => {
              if (pause8) {
                pause8 = false;
                entered8();
                await new Promise((r) => { release8 = r; });
              }
              return origCreate8(p);
            },
            mutate: async (type, tk, data) => {
              if (failSuspend8 && type === 'suspend' && data?.on === true) {
                return { kind: 'failed', reason: 'comp-offline-fail' };
              }
              return origMut8(type, tk, data);
            },
          },
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapter8, null);
        const br8 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const r8 = await br8.dispatchIntentAction({ type: 'card-request', surface: '補償失敗語', reading: 'ほしょうしっぱいご', contextSentence: '文', generateDraft: false });
        const d8 = 'draft:' + r8.cmdId;
        await mainB.intentJournal.updateDraftAsync(d8, {
          draftId: d8, requestCmdId: r8.cmdId, word: '補償失敗語', surface: '補償失敗語', reading: 'ほしょうしっぱいご', meaning: 'comp fail', sentenceJa: '文', status: 'ready',
        });
        const tab2J8 = ij.createLocalIntentJournal({
          storage: localStorage,
          storageKey: jKeyB,
          learner: 'test-r9-b',
          installId: 'inst-r9-b2',
        });
        pause8 = true;
        failSuspend8 = true;
        const add8P = br8.dispatchIntentAction({ type: 'draft-confirm', draftId: d8, disposition: 'add-to-study' });
        await entered8P;
        await tab2J8.appendAsync('draft-confirm', { draftId: d8, disposition: 'discard' });
        release8();
        const r9_8CompErr = await add8P.then(() => null, (e) => e?.message || 'err');
        const d8After = mainB.intentJournal.readDrafts().find((d) => d.draftId === d8);
        const r9_8RetainedCanonicalKey = Boolean(d8After?.taskKey && !String(d8After.taskKey).startsWith('word:') && d8After.backendIntroducedEligibility === true);
        failSuspend8 = false;
        tab2J8.dispose();

        // R9-9: Consistent disk snapshot inside lock — stale Bridge 2 (no storage event) discarding
        //       draft confirmed by Bridge 1 sees canonical taskKey & withdraws card; independently
        //       registered card stays in backend.queue()!
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(mainB, null);
        const br9_1 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const r9 = await br9_1.dispatchIntentAction({ type: 'card-request', surface: '一貫読込語', reading: 'いっかんよみこみご', contextSentence: '文', generateDraft: false });
        const d9 = 'draft:' + r9.cmdId;
        await mainB.intentJournal.updateDraftAsync(d9, {
          draftId: d9, requestCmdId: r9.cmdId, word: '一貫読込語', surface: '一貫読込語', reading: 'いっかんよみこみご', meaning: 'consistent snap', sentenceJa: '文', status: 'ready',
        });
        // Stale tab 2 journal created BEFORE Bridge 1 confirms (eventTarget: null so zero storage events arrive!)
        const staleTab2J = ij.createLocalIntentJournal({
          storage: localStorage,
          storageKey: jKeyB,
          eventTarget: null,
          learner: 'test-r9-b',
          installId: 'inst-r9-stale2',
        });
        const c9 = await br9_1.dispatchIntentAction({ type: 'draft-confirm', draftId: d9, disposition: 'add-to-study' });
        const tk9 = c9.data.taskKey;
        const staleAdapter2 = { ...mainB, intentJournal: staleTab2J, intentStorage: localStorage };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(staleAdapter2, null);
        const br9_2 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        // Pass stale UI hint 'word:一貫読込語|いっかんよみこみご' (matching real Words inbox DOM!)
        // and verify durable projected/raw canonical key tk9 wins and withdraws the manual card!
        await br9_2.dispatchIntentAction({
          type: 'draft-confirm',
          draftId: d9,
          disposition: 'discard',
          taskKey: 'word:一貫読込語|いっかんよみこみご',
        });
        await mainB.backend.refresh();
        const r9_9StaleDiscardWithdrew = !mainB.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === tk9);
        staleTab2J.dispose();

        // Independently registered card arriving before discard is protected from exclusion!
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(mainB, null);
        const br9Ind = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const indCard = await mainB.backend.createManualCard({ word: '独立登録語', reading: 'どくりつとうろくご', meaning: 'ind', example: '文', note: '' });
        const r9Ind = await br9Ind.dispatchIntentAction({ type: 'card-request', surface: '独立登録語', reading: 'どくりつとうろくご', contextSentence: '文', generateDraft: false });
        const d9Ind = 'draft:' + r9Ind.cmdId;
        await mainB.intentJournal.updateDraftAsync(d9Ind, {
          draftId: d9Ind, requestCmdId: r9Ind.cmdId, word: '独立登録語', surface: '独立登録語', reading: 'どくりつとうろくご', meaning: 'ind', sentenceJa: '文', status: 'ready',
        });
        await br9Ind.dispatchIntentAction({ type: 'draft-confirm', draftId: d9Ind, disposition: 'discard' });
        await mainB.backend.refresh();
        const r9_9IndependentCardKept = mainB.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === indCard.taskKey);

        // R9-10: Post-append metadata retry recovery on BOTH reused card AND Add -> Save keeps count = 1!
        const origUpd10 = mainB.intentJournal.updateDraftAsync.bind(mainB.intentJournal);
        let failReusedOnce = false;
        let failSaveMetaOnce = false;
        const j10Wrap = {
            ...mainB.intentJournal,
            updateDraftAsync: async (did, patch, lockedWriter) => {
              if (failReusedOnce && patch && Object.prototype.hasOwnProperty.call(patch, 'backendEligibleByConfirmCmdId')) {
                failReusedOnce = false;
                throw new Error('reused-meta-fail-once');
              }
              if (failSaveMetaOnce && patch && patch.backendIntroducedEligibility === false) {
                failSaveMetaOnce = false;
                throw new Error('save-meta-fail-once');
              }
              return lockedWriter ? lockedWriter.updateDraftAsync(did, patch) : origUpd10(did, patch);
            },
          };
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(j10Wrap, {
          storage: window.localStorage,
          learner: mainB.identity.learner,
          storageKey: mainB.intentJournal.storageKey,
          delegateWrites: true,
          baseJournal: mainB.intentJournal,
        });
        const adapter10 = {
          ...mainB,
          intentJournal: j10Wrap,
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapter10, null);
        const br10 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        // (a) Reused existing card
        const r10R = await br10.dispatchIntentAction({ type: 'card-request', surface: '独立登録語', reading: 'どくりつとうろくご', contextSentence: '文', generateDraft: false });
        const d10R = 'draft:' + r10R.cmdId;
        await mainB.intentJournal.updateDraftAsync(d10R, {
          draftId: d10R, requestCmdId: r10R.cmdId, word: '独立登録語', surface: '独立登録語', reading: 'どくりつとうろくご', meaning: 'ind', sentenceJa: '文', taskKey: indCard.taskKey, status: 'ready',
        });
        failReusedOnce = true;
        const r9_10ReusedErr = await br10.dispatchIntentAction({ type: 'draft-confirm', draftId: d10R, disposition: 'add-to-study' }).then(() => null, (e) => e?.message || 'err');
        await br10.dispatchIntentAction({ type: 'draft-confirm', draftId: d10R, disposition: 'add-to-study' });
        const r9_10ReusedConfirmCount = mainB.intentJournal.readEntries().filter((e) => e.type === 'draft-confirm' && e.data?.draftId === d10R).length;
        // (b) Add -> Save transition post-append metadata failure
        const r10S = await br10.dispatchIntentAction({ type: 'card-request', surface: '遷移語', reading: 'せんいご', contextSentence: '文', generateDraft: false });
        const d10S = 'draft:' + r10S.cmdId;
        await mainB.intentJournal.updateDraftAsync(d10S, {
          draftId: d10S, requestCmdId: r10S.cmdId, word: '遷移語', surface: '遷移語', reading: 'せんいご', meaning: 'trans', sentenceJa: '文', status: 'ready',
        });
        const c10S = await br10.dispatchIntentAction({ type: 'draft-confirm', draftId: d10S, disposition: 'add-to-study' });
        failSaveMetaOnce = true;
        const r9_10SaveErr = await br10.dispatchIntentAction({ type: 'draft-confirm', draftId: d10S, disposition: 'save', taskKey: c10S.data.taskKey }).then(() => null, (e) => e?.message || 'err');
        await br10.dispatchIntentAction({ type: 'draft-confirm', draftId: d10S, disposition: 'save', taskKey: c10S.data.taskKey });
        const r9_10SaveConfirmCount = mainB.intentJournal.readEntries().filter((e) => e.type === 'draft-confirm' && e.data?.draftId === d10S && e.data?.disposition === 'save').length;
        const r9_10SaveOwnerCleared = mainB.intentJournal.readDrafts().find((d) => d.draftId === d10S)?.backendIntroducedEligibility === false;

        // R9-11: Learner's own suspension wins race ('observation-only' / 'stale-parent') ->
        //        failed Undo append MUST NEVER unsuspend the learner's card!
        let unsuspendCalls11 = 0;
        let simStaleParent11 = false;
        let failUndo11 = false;
        const origApp11 = mainB.intentJournal.appendAsync.bind(mainB.intentJournal);
        const j11Wrap = {
            ...mainB.intentJournal,
            appendAsync: async (t, d, lockedWriter) => {
              if (t === 'undo' && failUndo11) {
                failUndo11 = false;
                throw new Error('undo-11-stale-fail');
              }
              return lockedWriter ? lockedWriter.appendAsync(t, d) : origApp11(t, d);
            },
          };
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(j11Wrap, {
          storage: window.localStorage,
          learner: mainB.identity.learner,
          storageKey: mainB.intentJournal.storageKey,
          delegateWrites: true,
          baseJournal: mainB.intentJournal,
        });
        const adapter11 = {
          ...mainB,
          backend: {
            ...mainB.backend,
            mutate: async (type, tk, data) => {
              if (type === 'suspend' && data?.on === false) unsuspendCalls11 += 1;
              if (simStaleParent11 && type === 'suspend' && data?.on === true) {
                simStaleParent11 = false;
                // Learner's own suspension applied first -> our suspend resolves as observation-only/stale-parent!
                await origMut8('suspend', tk, { on: true });
                return { kind: 'observation-only', reason: 'stale-parent', eventId: 'our-stale-ev', persisted: true, outcome: { status: 'observation', reason: 'stale-parent' } };
              }
              return origMut8(type, tk, data);
            },
          },
          intentJournal: j11Wrap,
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapter11, null);
        const br11 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const r11 = await br11.dispatchIntentAction({ type: 'card-request', surface: '学習者停止語', reading: 'がくしゅうしゃていしご', contextSentence: '文', generateDraft: false });
        const d11 = 'draft:' + r11.cmdId;
        await mainB.intentJournal.updateDraftAsync(d11, {
          draftId: d11, requestCmdId: r11.cmdId, word: '学習者停止語', surface: '学習者停止語', reading: 'がくしゅうしゃていしご', meaning: 'stale', sentenceJa: '文', status: 'ready',
        });
        const c11 = await br11.dispatchIntentAction({ type: 'draft-confirm', draftId: d11, disposition: 'add-to-study' });
        const tk11 = c11.data.taskKey;
        unsuspendCalls11 = 0;
        simStaleParent11 = true;
        failUndo11 = true;
        const r9_11UndoErr = await br11.dispatchIntentAction({ type: 'undo', targetCmdId: c11.cmdId }).then(() => null, (e) => e?.message || 'err');
        await mainB.backend.refresh();
        const r9_11StillSuspended = mainB.backend.readProjection().tasks[tk11]?.suspended === true;
        const r9_11ZeroUnsuspends = unsuspendCalls11 === 0;

        // R9-12: Concurrent Undo A paused inside suspend vs Bridge 2 confirm B serializes under the
        //        exact same cross-tab lock -> B finishes active, card queued, B owns eligibility!
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(mainB, null);
        let pauseUndo12 = false;
        let undo12Entered;
        const undo12EnteredP = new Promise((r) => { undo12Entered = r; });
        let releaseUndo12;
        const adapter12A = {
          ...mainB,
          backend: {
            ...mainB.backend,
            mutate: async (type, tk, data) => {
              if (pauseUndo12 && type === 'suspend' && data?.on === true) {
                pauseUndo12 = false;
                undo12Entered();
                await new Promise((r) => { releaseUndo12 = r; });
              }
              return origMut8(type, tk, data);
            },
          },
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapter12A, null);
        const br12A = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const r12A = await br12A.dispatchIntentAction({ type: 'card-request', surface: '直列取消語', reading: 'ちょくれつとりけしご', contextSentence: '文', generateDraft: false });
        const d12A = 'draft:' + r12A.cmdId;
        await mainB.intentJournal.updateDraftAsync(d12A, {
          draftId: d12A, requestCmdId: r12A.cmdId, word: '直列取消語', surface: '直列取消語', reading: 'ちょくれつとりけしご', meaning: 'ser', sentenceJa: '文', status: 'ready',
        });
        const c12A = await br12A.dispatchIntentAction({ type: 'draft-confirm', draftId: d12A, disposition: 'add-to-study' });
        const tk12 = c12A.data.taskKey;
        // Second draft B for the exact same word (unconfirmed yet)
        const r12B = await br12A.dispatchIntentAction({ type: 'card-request', surface: '直列取消語', reading: 'ちょくれつとりけしご', contextSentence: '別文', generateDraft: false });
        const d12B = 'draft:' + r12B.cmdId;
        await mainB.intentJournal.updateDraftAsync(d12B, {
          draftId: d12B, requestCmdId: r12B.cmdId, word: '直列取消語', surface: '直列取消語', reading: 'ちょくれつとりけしご', meaning: 'ser', sentenceJa: '別文', taskKey: tk12, status: 'ready',
        });
        // Pause Undo A inside suspend (holding nsrs-intent-journal lock!), then launch BOTH
        // a 2nd independent tab journal (j12B.appendAsync) AND a genuinely separate 2nd bridge
        // br12B (with its own independent enqueueDraftMutation queue!) confirming d12B!
        const j12B = ij.createLocalIntentJournal({
          storage: window.localStorage,
          storageKey: jKeyB,
          learner: 'test-r9-b',
          installId: 'inst-r9-12b',
        });
        const adapter12B = { ...mainB, intentJournal: j12B, intentStorage: window.localStorage };
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.bunkiSharedStudyHost = null;
        const br12B = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(adapter12B);
        await br12B.reconcilePendingWithdrawals();
        pauseUndo12 = true;
        const undo12P = br12A.dispatchIntentAction({ type: 'undo', targetCmdId: c12A.cmdId });
        await undo12EnteredP;
        let tab2DoneBeforeUndoRelease = false;
        const tab2RaceP = j12B
          .appendAsync('queue-pin', { taskKey: 'word:並走検証' })
          .then((res) => {
            tab2DoneBeforeUndoRelease = true;
            return res;
          });
        const confirm12BP = br12B.dispatchIntentAction({ type: 'draft-confirm', draftId: d12B, disposition: 'add-to-study', taskKey: tk12 });
        await new Promise((r) => setTimeout(r, 40));
        const r9_12Tab2BlockedWhileUndoHeld = !tab2DoneBeforeUndoRelease;
        releaseUndo12();
        await Promise.all([undo12P, tab2RaceP, confirm12BP]);
        await mainB.backend.refresh();
        const r9_12BActive = mainB.intentJournal.readProjection().drafts[d12B]?.disposition === 'add-to-study';
        const r9_12CardQueued = mainB.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === tk12);
        const r9_12BOwnsEligibility = mainB.intentJournal.readDrafts().find((d) => d.draftId === d12B)?.backendIntroducedEligibility === true;

        // Also test the exact deterministic interleaving: br12B finishes pre-check while tk12 is
        // unsuspended -> br12B pauses BEFORE its commit lock -> br12A's Undo runs & suspends tk12 ->
        // br12B enters commit lock and MUST unsuspend tk12 inside the commit lock!
        const r12C = await br12A.dispatchIntentAction({ type: 'card-request', surface: '直列取消語', reading: 'ちょくれつとりけしご', contextSentence: '第三文', generateDraft: false });
        const d12C = 'draft:' + r12C.cmdId;
        await mainB.intentJournal.updateDraftAsync(d12C, {
          draftId: d12C, requestCmdId: r12C.cmdId, word: '直列取消語', surface: '直列取消語', reading: 'ちょくれつとりけしご', meaning: 'ser3', sentenceJa: '第三文', taskKey: tk12, status: 'ready',
        });
        const c12BNow = mainB.intentJournal.readProjection().drafts[d12B]?.cmdId;
        // Intercept navigator.locks.request ONCE on br12B's 2nd acquisition (commit phase),
        // waiting until br12B has actually reached commit (after pre released lock #1!) BEFORE
        // launching br12A's Undo so br12A is never intercepted and tk12 is deterministically
        // suspended strictly between br12B's pre and commit!
        const origLockReq12 = navigator.locks.request.bind(navigator.locks);
        let lockCount12C = 0;
        let commit12CReached;
        const commit12CReachedP = new Promise((r) => { commit12CReached = r; });
        let releaseCommit12C;
        const commit12CGateP = new Promise((r) => { releaseCommit12C = r; });
        let pausing12C = true;
        navigator.locks.request = (name, ...rest) => {
          if (pausing12C && name === 'nsrs-intent-journal:' + jKeyB) {
            lockCount12C += 1;
            if (lockCount12C === 2) {
              pausing12C = false;
              commit12CReached();
              return commit12CGateP.then(() => origLockReq12(name, ...rest));
            }
          }
          return origLockReq12(name, ...rest);
        };
        let r9_12CCardQueuedAfterRace = false;
        try {
          const confirm12CP = br12B.dispatchIntentAction({ type: 'draft-confirm', draftId: d12C, disposition: 'add-to-study', taskKey: tk12 });
          await commit12CReachedP;
          await br12A.dispatchIntentAction({ type: 'undo', targetCmdId: c12BNow });
          await mainB.backend.refresh();
          const suspendedBetweenPreAndCommit = mainB.backend.readProjection().tasks[tk12]?.suspended === true;
          releaseCommit12C();
          await confirm12CP;
          await mainB.backend.refresh();
          r9_12CCardQueuedAfterRace =
            suspendedBetweenPreAndCommit &&
            mainB.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === tk12) &&
            mainB.intentJournal.readDrafts().find((d) => d.draftId === d12C)?.backendIntroducedEligibility === true;
        } finally {
          navigator.locks.request = origLockReq12;
        }
        j12B.dispose();

        mainB.backend.dispose();
        localStorage.removeItem(jKeyB);
        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        return {
          r9_8CompErr,
          r9_8RetainedCanonicalKey,
          r9_9StaleDiscardWithdrew,
          r9_9IndependentCardKept,
          r9_10ReusedErr,
          r9_10ReusedConfirmCount,
          r9_10SaveErr,
          r9_10SaveConfirmCount,
          r9_10SaveOwnerCleared,
          r9_11UndoErr,
          r9_11StillSuspended,
          r9_11ZeroUnsuspends,
          r9_12Tab2BlockedWhileUndoHeld,
          r9_12BActive,
          r9_12CardQueued,
          r9_12BOwnsEligibility,
          r9_12CCardQueuedAfterRace,
        };
      })()`);
      expect(partB.r9_8CompErr).toBe('comp-offline-fail');
      expect(partB.r9_8RetainedCanonicalKey).toBe(true);
      expect(partB.r9_9StaleDiscardWithdrew).toBe(true);
      expect(partB.r9_9IndependentCardKept).toBe(true);
      expect(partB.r9_10ReusedErr).toBe('reused-meta-fail-once');
      expect(partB.r9_10ReusedConfirmCount).toBe(1);
      expect(partB.r9_10SaveErr).toBe('save-meta-fail-once');
      expect(partB.r9_10SaveConfirmCount).toBe(1);
      expect(partB.r9_10SaveOwnerCleared).toBe(true);
      expect(partB.r9_11UndoErr).toBe('undo-11-stale-fail');
      expect(partB.r9_11StillSuspended).toBe(true);
      expect(partB.r9_11ZeroUnsuspends).toBe(true);
      expect(partB.r9_12Tab2BlockedWhileUndoHeld).toBe(true);
      expect(partB.r9_12BActive).toBe(true);
      expect(partB.r9_12CardQueued).toBe(true);
      expect(partB.r9_12BOwnsEligibility).toBe(true);
      expect(partB.r9_12CCardQueuedAfterRace).toBe(true);

      // Part C (Fix #2a): Isolated context proving `shared-study-boot.mjs` resolveIdentity()
      // ALWAYS re-reads the live IndexedDB pairing row when generation changes out-of-band!
      const bootCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const bootPage = await bootCtx.newPage();
      try {
        await bootPage.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
        await bootPage.evaluate(async () => {
          const putRow = (gen) =>
            new Promise((resolve, reject) => {
              const req = window.indexedDB.open('bunki-study-device', 1);
              req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('pairing')) db.createObjectStore('pairing');
              };
              req.onsuccess = () => {
                const db = req.result;
                const tx = db.transaction('pairing', 'readwrite');
                const inst = 'bunkiweb-' + 'f'.repeat(32);
                tx.objectStore('pairing').put(
                  {
                    format: 'bunki-study-device/v1',
                    server: 'http://127.0.0.1:8787',
                    scope: { environment: 'dev', learner: 'boot-r9', installation: inst },
                    generation: gen,
                    phase: 'ready',
                    pairedAt: Date.now(),
                    ended: null,
                  },
                  'device',
                );
                tx.oncomplete = () => { db.close(); resolve(); };
                tx.onerror = () => { db.close(); reject(tx.error); };
              };
              req.onerror = () => reject(req.error);
            });
          await putRow('gen-boot-1');
          window.localStorage.setItem('bunki-shared-study:paired:v1', '1');
          window.localStorage.removeItem('bunki-shared-study:ended:v1');
        });
        await bootPage.reload({ waitUntil: 'domcontentloaded' });
        await bootPage.waitForFunction(() => Boolean(window.bunkiSharedStudyHost?.resolveIdentity), null, { timeout: 15000 });
        const bootLiveCheck = await bootPage.evaluate(async () => {
          const id1 = await window.bunkiSharedStudyHost.resolveIdentity();
          // Update IndexedDB pairing row to generation 'gen-boot-2' without touching page cache!
          await new Promise((resolve, reject) => {
            const req = window.indexedDB.open('bunki-study-device', 1);
            req.onsuccess = () => {
              const db = req.result;
              const tx = db.transaction('pairing', 'readwrite');
              const inst = 'bunkiweb-' + 'f'.repeat(32);
              tx.objectStore('pairing').put(
                {
                  format: 'bunki-study-device/v1',
                  server: 'http://127.0.0.1:8787',
                  scope: { environment: 'dev', learner: 'boot-r9', installation: inst },
                  generation: 'gen-boot-2',
                  phase: 'ready',
                  pairedAt: Date.now(),
                  ended: null,
                },
                'device',
              );
              tx.oncomplete = () => { db.close(); resolve(); };
              tx.onerror = () => { db.close(); reject(tx.error); };
            };
            req.onerror = () => reject(req.error);
          });
          const id2 = await window.bunkiSharedStudyHost.resolveIdentity();
          return { gen1: id1?.generation || null, gen2: id2?.generation || null };
        });
        expect(bootLiveCheck.gen1).toBe('gen-boot-1');
        expect(bootLiveCheck.gen2).toBe('gen-boot-2');
      } finally {
        await bootCtx.close();
      }

      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 180000);

  it('Round 10 final closure: offline paired reuse, uncoalesced IDB boot read, direct-host generation & strict 5-tuple, sync publish fence, joiner full-run wait, canonical eventTarget:null locks, sync draft hook capture, detached preview refusal, conflict rejection, in-place Words refresh, compensation persistence, Add->Save retry safety, and strict eventId/parent compensation', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    try {
      await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__BUNKI_STUDY_BRIDGE__?.getBridge && window.__BUNKI_OPEN_ENTRY?.has('word', '会う')), null, {
        timeout: 20000,
      });

      // Part A: Runtime & Boot invariants (#1, #3, #4, #5)
      const partA = await page.evaluate(`(async () => {
        const ssr = await import('./shared-study-runtime.mjs');
        const sph = await import('./shared-study-paired-host.mjs');
        const sss = await import('./shared-study-storage.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;

        // R10-1: Production paired host 1st call online -> break content fetch -> 2nd call STILL succeeds offline!
        const r10Inst = 'bunkiweb-' + String(Date.now()).padStart(32, 'b').slice(-32);
        const r10Scope = { environment: 'dev', learner: 'test-r10-paired', installation: r10Inst };
        const r10B64 = window.btoa(JSON.stringify([r10Scope.environment, r10Scope.learner, r10Scope.installation]))
          .replace(/=/g, '').replace(/\\+/g, '-').replace(/\\//g, '_');
        const r10Token = 'nsrs_dev_' + r10B64 + '.' + 'd'.repeat(64);
        let r10Device = {
          format: 'bunki-study-device/v1',
          server: 'http://127.0.0.1:8787',
          scope: r10Scope,
          generation: 'gen-r10-1',
          phase: 'allocated',
          pairedAt: Date.now(),
          ended: null,
        };
        const r10CredStore = {
          read: async () => ({ device: { ...r10Device }, token: r10Token }),
          markReady: async (ref) => {
            if (r10Device.generation !== ref.generation) return false;
            r10Device = { ...r10Device, phase: 'ready' };
            return true;
          },
          synced: async () => {},
          end: async () => {},
        };
        const r10Fetch = async (url, init = {}) => {
          const method = (init.method || 'GET').toUpperCase();
          const makeResp = (body) => {
            const resp = new window.Response(JSON.stringify(body), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
            Object.defineProperty(resp, 'url', { value: String(url), configurable: true });
            return resp;
          };
          if (method === 'GET' && String(url).includes('/v1/events')) {
            return makeResp({ scope: r10Scope, events: [], head: 0 });
          }
          if (method === 'POST' && String(url).includes('/v1/events')) {
            const parsed = init.body ? JSON.parse(init.body) : { events: [] };
            return makeResp({
              scope: r10Scope,
              head: (parsed.events || []).length,
              acks: (parsed.events || []).map((row, idx) => ({ id: row.event?.id, bodyHash: row.bodyHash, seq: idx + 1 })),
            });
          }
          return makeResp({ ok: true });
        };
        const pairedHost = await sph.openPairedStudyHost({
          store: r10CredStore,
          fetch: r10Fetch,
          endedMark: { get: () => null, set: () => {}, clear: () => {} },
          announce: () => {},
          storageFactory: (opts) => sss.createSharedStudyStorage({ ...opts, databaseName: 'bunki-shared-study-r10-paired-' + Date.now() }),
        });
        window.bunkiSharedStudyHost = pairedHost;
        const p1 = await ssr.sharedStudyRuntime();
        const origFetch = window.fetch;
        let secondFetchAttempts = 0;
        window.fetch = async (input) => {
          secondFetchAttempts += 1;
          const urlStr =
            typeof input === 'string'
              ? input
              : input instanceof window.URL
                ? input.href
                : input?.url || String(input);
          throw new Error('offline-fetch-blocked:' + urlStr);
        };
        let p2 = null;
        let p2Err = null;
        try {
          p2 = await ssr.sharedStudyRuntime();
        } catch (err) {
          p2Err = err?.message || String(err);
        } finally {
          window.fetch = origFetch;
        }
        const r10_1OfflineReuseOk = !p2Err && p2 === p1 && secondFetchAttempts === 0;
        await pairedHost.dispose();

        // R10-3a: Direct host WITH top-level generation succeeds (positive control!) and preserves generation!
        const directHost = {
          identity: { environment: 'test-r10-d', learner: 'alice-d', installation: 'inst-d1', mode: 'fresh' },
          generation: 'gen-r10-direct',
          pairingRef: 'test-r10-d|alice-d|inst-d1|gen-r10-direct',
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r10-direct-' + Date.now() }),
        };
        window.bunkiSharedStudyHost = directHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const directAdapter = await ssr.sharedStudyRuntime();
        const r10_3aDirectGenOk =
          directAdapter.generation === 'gen-r10-direct' &&
          directAdapter.pairingRef === 'test-r10-d|alice-d|inst-d1|gen-r10-direct' &&
          window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === directAdapter;
        directAdapter.backend.dispose();

        // R10-3b: Callback-only host (NO host.identity!) removing declared host.generation during onReady rejects!
        const cbDropGenHost = {
          generation: 'gen-r10-cb',
          withAdapter: async (cb) =>
            cb({
              storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r10-cbdrop-' + Date.now() }),
              generation: 'gen-r10-cb',
              identity: { environment: 'test-r10-cb', learner: 'alice-cb', installation: 'inst-cb1', mode: 'fresh' },
            }),
          onReady: async () => {
            cbDropGenHost.generation = null;
          },
        };
        window.bunkiSharedStudyHost = cbDropGenHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const r10_3bDropGenErr = await ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        const r10_3bNotPublished = window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === null;

        // R10-4: Disposing/switching host immediately after resolveIdentity resolves (zero extra awaits) rejects!
        let disposeAfterResolveAdapter = null;
        const raceSyncHost = {
          identity: { environment: 'test-r10-4', learner: 'alice-4', installation: 'inst-4', mode: 'fresh' },
          resolveIdentity: async () => {
            const id = { environment: 'test-r10-4', learner: 'alice-4', installation: 'inst-4', mode: 'fresh' };
            if (disposeAfterResolveAdapter) {
              // Trigger disposal on the SAME microtask before publishAdapter assigns global!
              disposeAfterResolveAdapter.backend.dispose();
            }
            return id;
          },
          withAdapter: async (cb) => {
            const a = await cb({
              storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r10-4-' + Date.now() }),
              identity: { environment: 'test-r10-4', learner: 'alice-4', installation: 'inst-4', mode: 'fresh' },
            });
            disposeAfterResolveAdapter = a;
            return a;
          },
        };
        window.bunkiSharedStudyHost = raceSyncHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const r10_4DisposeErr = await ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        const r10_4NotPublished = window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === null;

        // R10-5a: Callback-only joiner awaits full owner withAdapter first-sync failure (zero premature publish!)
        let releaseOwnerSyncFail;
        let ownerEnteredSyncWait;
        const ownerEnteredSyncWaitP = new Promise((r) => { ownerEnteredSyncWait = r; });
        let ownerCallNum = 0;
        const cbJoinFailHost = {
          withAdapter: async (cb) => {
            ownerCallNum += 1;
            const myNum = ownerCallNum;
            const a = await cb({
              storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r10-5a-' + Date.now() }),
              identity: { environment: 'test-r10-5a', learner: 'alice-5a', installation: 'inst-5a', mode: 'fresh' },
            });
            if (myNum === 1) {
              ownerEnteredSyncWait();
              await new Promise((r) => { releaseOwnerSyncFail = r; });
              a.backend.dispose();
              throw new Error('owner-first-sync-failed');
            }
            return a;
          },
        };
        window.bunkiSharedStudyHost = cbJoinFailHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const p5Owner = ssr.sharedStudyRuntime();
        await ownerEnteredSyncWaitP;
        let joinerResolvedEarly = false;
        const p5Joiner = ssr.sharedStudyRuntime().then(
          (val) => { joinerResolvedEarly = true; return { ok: true, val }; },
          (err) => ({ ok: false, err: err?.message || String(err) }),
        );
        await new Promise((r) => setTimeout(r, 30));
        const r10_5aJoinerWaited = !joinerResolvedEarly && window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === null;
        releaseOwnerSyncFail();
        const ownerRes5 = await p5Owner.then(() => ({ ok: true }), (err) => ({ ok: false, err: err?.message || String(err) }));
        const joinerRes5 = await p5Joiner;
        const r10_5aBothFailed =
          !ownerRes5.ok &&
          !joinerRes5.ok &&
          ownerRes5.err === 'owner-first-sync-failed' &&
          joinerRes5.err === 'owner-first-sync-failed' &&
          window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === null;

        // R10-5b: Sibling withAdapter throwing AFTER callback returned live published adapter MUST NOT
        //         mark the live published adapter disposed!
        let siblingShouldThrow = false;
        const cbSiblingHost = {
          withAdapter: async (cb) => {
            const a = await cb({
              storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r10-5b-' + Date.now() }),
              identity: { environment: 'test-r10-5b', learner: 'alice-5b', installation: 'inst-5b', mode: 'fresh' },
            });
            if (siblingShouldThrow) {
              siblingShouldThrow = false;
              throw new Error('sibling-wrapper-failed');
            }
            return a;
          },
        };
        window.bunkiSharedStudyHost = cbSiblingHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const livePub5b = await ssr.sharedStudyRuntime();
        siblingShouldThrow = true;
        const r10_5bSiblingErr = await ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        const r10_5bPublishedStillAlive = !ssr.isSharedAdapterDisposed(livePub5b, cbSiblingHost);
        livePub5b.backend.dispose();

        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        return {
          r10_1OfflineReuseOk,
          r10_3aDirectGenOk,
          r10_3bDropGenErr,
          r10_3bNotPublished,
          r10_4DisposeErr,
          r10_4NotPublished,
          r10_5aJoinerWaited,
          r10_5aBothFailed,
          r10_5bSiblingErr,
          r10_5bPublishedStillAlive,
        };
      })()`);
      expect(partA.r10_1OfflineReuseOk).toBe(true);
      expect(partA.r10_3aDirectGenOk).toBe(true);
      expect(partA.r10_3bDropGenErr).toBe('shared-host-superseded');
      expect(partA.r10_3bNotPublished).toBe(true);
      expect(partA.r10_4DisposeErr).toBe('shared-host-superseded');
      expect(partA.r10_4NotPublished).toBe(true);
      expect(partA.r10_5aJoinerWaited).toBe(true);
      expect(partA.r10_5aBothFailed).toBe(true);
      expect(partA.r10_5bSiblingErr).toBe('sibling-wrapper-failed');
      expect(partA.r10_5bPublishedStillAlive).toBe(true);

      // Part B: Corridor locking, owner checks, sync hook capture, detached preview, conflict rejection,
      //         in-place Words refresh, compensation persistence, Add->Save retry safety, and eventId/parent (#6-#15)
      const partB = await page.evaluate(`(async () => {
        const ssa = await import('./study-engine-adapter.mjs');
        const ssc = await import('./shared-study-content.mjs');
        const sss = await import('./shared-study-storage.mjs');
        const ij = await import('./vendor/shared-study-engine/client/player/intent-journal.mjs');
        const { dayBounds, payloadHash } = await import('./vendor/shared-study-engine/client/engine.mjs');
        const { content } = await ssc.loadSharedContent();
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevLoader = window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__;
        const prevHref = window.location.href;

        const initPermits = async ({ store }) => {
          const ts = Date.now();
          const ev = {
            v: 4, id: '@server:1', learner: store.scope.learner, install: '@server', dseq: 1, base: 0, ts,
            epoch: 0, policy: 'nsrs-policy-v1', type: 'permit-grant',
            data: { install: store.scope.installation, permitIds: Array.from({ length: 12 }, (_, i) => 'r10-p-' + (i + 1)), ...dayBounds(ts, 'Asia/Tokyo') },
          };
          await store.reconcile({ events: [{ seq: 1, rt: ts, authority: 'server', event: ev, bodyHash: payloadHash(ev) }], head: 1 });
        };

        // R10-6a: eventTarget: null localStorage journal waits on canonical nsrs-intent-journal:<key> lock ->
        //         host switch A->B while held rejects with 0 pins written!
        const jKey6 = 'bunki-shared-study:intent-journal:v1:test-r10-6:' + Date.now();
        window.localStorage.removeItem(jKey6);
        const j6 = ij.createLocalIntentJournal({
          storage: window.localStorage,
          storageKey: jKey6,
          eventTarget: null,
          learner: 'test-alice-6',
          installId: 'inst-6',
        });
        const base6 = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r10-6-' + Date.now() }),
          identity: { environment: 'test-r10-6', learner: 'test-alice-6', installation: 'inst-6', mode: 'fresh' },
          initialize: initPermits,
        });
        const adapter6 = { ...base6, intentJournal: j6, intentStorage: window.localStorage, generation: 'G1-6' };
        const host6A = { identity: { environment: 'test-r10-6', learner: 'test-alice-6', installation: 'inst-6', generation: 'G1-6', mode: 'fresh' }, generation: 'G1-6' };
        const host6B = { identity: { environment: 'test-r10-6', learner: 'test-bob-6', installation: 'inst-6b', generation: 'G2-6', mode: 'fresh' }, generation: 'G2-6' };
        window.bunkiSharedStudyHost = host6A;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapter6, host6A);
        const br6 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        await br6.reconcilePendingWithdrawals();
        let releaseLock6;
        let lock6Held;
        const lock6HeldP = new Promise((r) => { lock6Held = r; });
        const holdLock6P = navigator.locks.request('nsrs-intent-journal:' + jKey6, async () => {
          lock6Held();
          await new Promise((r) => { releaseLock6 = r; });
        });
        await lock6HeldP;
        const pin6P = br6.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:錠検証' });
        await new Promise((r) => setTimeout(r, 25));
        window.bunkiSharedStudyHost = host6B;
        releaseLock6();
        await holdLock6P;
        const r10_6aErr = await pin6P.then(() => null, (e) => e?.message || 'err');
        const r10_6aZeroPins = j6.readEntries().filter((e) => e.type === 'queue-pin').length === 0 &&
          (window.localStorage.getItem(jKey6) || '').indexOf('word:錠検証') === -1;

        // R10-7: Removing host.generation = null while pin waits on nsrs-intent-journal:<key> rejects with 0 pins!
        window.bunkiSharedStudyHost = host6A;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapter6, host6A);
        const br7 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        let releaseLock7;
        let lock7Held;
        const lock7HeldP = new Promise((r) => { lock7Held = r; });
        const holdLock7P = navigator.locks.request('nsrs-intent-journal:' + jKey6, async () => {
          lock7Held();
          await new Promise((r) => { releaseLock7 = r; });
        });
        await lock7HeldP;
        const pin7P = br7.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:世代削除' });
        await new Promise((r) => setTimeout(r, 25));
        host6A.generation = null;
        delete host6A.identity.generation;
        releaseLock7();
        await holdLock7P;
        const r10_7Err = await pin7P.then(() => null, (e) => e?.message || 'err');
        const r10_7ZeroPins = j6.readEntries().filter((e) => e.type === 'queue-pin').length === 0;

        // R10-6b: Cross-tab eventTarget: null Add paused in createManualCard vs Tab 2 discard -> atomic!
        host6A.generation = 'G1-6';
        host6A.identity.generation = 'G1-6';
        const j6Tab2 = ij.createLocalIntentJournal({
          storage: window.localStorage,
          storageKey: jKey6,
          eventTarget: null,
          learner: 'test-alice-6',
          installId: 'inst-6-tab2',
        });
        const origCreate6 = base6.backend.createManualCard.bind(base6.backend);
        let pauseCreate6 = false;
        let create6Entered;
        const create6EnteredP = new Promise((r) => { create6Entered = r; });
        let releaseCreate6;
        const adapter6Tab1 = {
          ...base6,
          intentJournal: j6,
          intentStorage: window.localStorage,
          backend: {
            ...base6.backend,
            createManualCard: async (opts) => {
              const res = await origCreate6(opts);
              if (pauseCreate6) {
                pauseCreate6 = false;
                create6Entered();
                await new Promise((r) => { releaseCreate6 = r; });
              }
              return res;
            },
          },
        };
        const adapter6Tab2 = { ...base6, intentJournal: j6Tab2, intentStorage: window.localStorage };
        window.bunkiSharedStudyHost = null;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const br6Tab1 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(adapter6Tab1);
        const br6Tab2 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(adapter6Tab2);
        const r6b = await br6Tab1.dispatchIntentAction({ type: 'card-request', surface: '無通知破棄語', reading: 'むつうちはきご', contextSentence: '文', generateDraft: false });
        const d6b = 'draft:' + r6b.cmdId;
        await j6.updateDraftAsync(d6b, {
          draftId: d6b, requestCmdId: r6b.cmdId, word: '無通知破棄語', surface: '無通知破棄語', reading: 'むつうちはきご', meaning: 'm', sentenceJa: '文', status: 'ready',
        });
        pauseCreate6 = true;
        const add6bP = br6Tab1.dispatchIntentAction({ type: 'draft-confirm', draftId: d6b, disposition: 'add-to-study' });
        await create6EnteredP;
        await br6Tab2.dispatchIntentAction({ type: 'draft-confirm', draftId: d6b, disposition: 'discard' });
        releaseCreate6();
        const add6bRes = await add6bP;
        await base6.backend.refresh();
        const r10_6bDiscardWon = add6bRes === null && !base6.backend.queue({ module: 'kotoba' }).some((e) => e.term === '無通知破棄語');
        j6Tab2.dispose();
        j6.dispose();
        base6.backend.dispose();
        window.localStorage.removeItem(jKey6);

        // R10-8: Replacing host.requestCardDraft while host action queue is occupied sends queued
        //        card-request to the original synchronously captured hook (0 calls to replacement)!
        const base8 = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r10-8-' + Date.now() }),
          identity: { environment: 'test-r10-8', learner: 'test-alice-8', installation: 'inst-8', mode: 'fresh' },
          initialize: initPermits,
        });
        let origHookCalls = 0;
        let replacementHookCalls = 0;
        let releaseWarmup8;
        const host8 = {
          identity: { environment: 'test-r10-8', learner: 'test-alice-8', installation: 'inst-8', mode: 'fresh' },
          requestCardDraft: async (req) => {
            origHookCalls += 1;
            return { word: req.surface, surface: req.surface, reading: req.reading, meaning: 'orig', status: 'ready' };
          },
        };
        window.bunkiSharedStudyHost = host8;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () =>
          new Promise((resolve) => {
            releaseWarmup8 = () => resolve(base8);
          });
        const warmBr8 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const req8P = warmBr8.dispatchIntentAction({
          type: 'card-request',
          surface: '同期捕捉語',
          reading: 'どうきほそくご',
          contextSentence: '元の文。',
        });
        // Replace requestCardDraft IMMEDIATELY while warmup/queue is still pending!
        host8.requestCardDraft = async () => {
          replacementHookCalls += 1;
          return { word: '同期捕捉語', meaning: 'replaced', status: 'ready' };
        };
        releaseWarmup8();
        await req8P;
        await new Promise((r) => setTimeout(r, 80));
        // Also test live bridge when host action queue is occupied (hold journal lock during prior pin -> dispatch card-request -> swap hook before lock releases!)
        let liveOrigCalls8 = 0;
        let liveReplCalls8 = 0;
        host8.requestCardDraft = async (req) => {
          liveOrigCalls8 += 1;
          return { word: req.surface, surface: req.surface, reading: req.reading, meaning: 'live-orig', status: 'ready' };
        };
        const liveBr8 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        let releaseLock8;
        let lock8Held;
        const lock8HeldP = new Promise((r) => { lock8Held = r; });
        const holdLock8P = navigator.locks.request('nsrs-intent-journal:' + base8.intentJournal.storageKey, async () => {
          lock8Held();
          await new Promise((r) => { releaseLock8 = r; });
        });
        await lock8HeldP;
        const req8LiveP = liveBr8.dispatchIntentAction({
          type: 'card-request',
          surface: '稼働捕捉語',
          reading: 'かどうほそくご',
          contextSentence: '稼働文。',
        });
        host8.requestCardDraft = async () => {
          liveReplCalls8 += 1;
          return { word: '稼働捕捉語', meaning: 'live-replaced', status: 'ready' };
        };
        releaseLock8();
        await holdLock8P;
        await req8LiveP;
        await new Promise((r) => setTimeout(r, 80));
        const r10_8HookIsolated =
          origHookCalls === 1 && replacementHookCalls === 0 && liveOrigCalls8 === 1 && liveReplCalls8 === 0;
        base8.backend.dispose();

        // R10-9: ?sharedStudy=preview page with detached Alice adapter (bunkiSharedStudyHost = null)
        //        refuses Alice and calls preview loader!
        const alice9 = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r10-9a-' + Date.now() }),
          identity: { environment: 'prod-9', learner: 'alice-9', installation: 'inst-9a', mode: 'fresh' },
        });
        const preview9 = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r10-9p-' + Date.now() }),
          identity: { environment: 'test-bunki-shared-preview', learner: 'test-bunki-shared-preview', installation: 'test-bunki-p9', mode: 'fresh' },
        });
        const host9Alice = { identity: { environment: 'prod-9', learner: 'alice-9', installation: 'inst-9a', mode: 'fresh' } };
        window.bunkiSharedStudyHost = host9Alice;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(alice9, host9Alice);
        // Detach host on a ?sharedStudy=preview URL while Alice's adapter still sits in global!
        window.history.replaceState(null, '', '/index.html?sharedStudy=preview');
        window.bunkiSharedStudyHost = null;
        let previewLoaderCalled = 0;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = async () => {
          previewLoaderCalled += 1;
          return preview9;
        };
        const resolved9 = await window.__BUNKI_STUDY_BRIDGE__.ensureSharedStudyAdapterWarmup(null);
        const r10_9DetachedRefused = previewLoaderCalled === 1 && resolved9 === preview9;
        window.history.replaceState(null, '', prevHref);
        alice9.backend.dispose();
        preview9.backend.dispose();

        // R10-10: Warming footer pin for 開く/ひらく/42 when live catalog has 開く/あく/42 rejects target-task-conflict with 0 writes!
        const base10 = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r10-10-' + Date.now() }),
          identity: { environment: 'test-r10-10', learner: 'alice-10', installation: 'inst-10', mode: 'fresh' },
        });
        const conflictAdapter10 = {
          ...base10,
          backend: {
            ...base10.backend,
            catalogEntries: () => [
              { taskKey: 'vocab:開く:あく:42', term: '開く', form: '開く', reading: 'あく', entrySeq: '42', contractId: 'vocabulary.read.v1' },
            ],
          },
        };
        const host10 = { identity: { environment: 'test-r10-10', learner: 'alice-10', installation: 'inst-10', mode: 'fresh' } };
        window.bunkiSharedStudyHost = host10;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = async () => conflictAdapter10;
        const warmBr10 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const r10_10Err = await warmBr10
          .dispatchIntentAction({ type: 'queue-pin', surface: '開く', reading: 'ひらく', entrySeq: '42', taskKey: 'word:開く' })
          .then(() => null, (e) => e?.message || 'err');
        const r10_10ZeroWrites = base10.intentJournal.readEntries().length === 0;
        base10.backend.dispose();

        // R10-11: In-place Words inbox refresh on S.view === 'search' preserves active Practice once
        //         overlay AND typed #nav-search-input text!
        const base11 = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r10-11-' + Date.now() }),
          identity: { environment: 'test-r10-11', learner: 'alice-11', installation: 'inst-11', mode: 'fresh' },
        });
        window.bunkiSharedStudyHost = null;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(base11, null);
        // Navigate to Words (S.view === 'search')
        if (!document.querySelector('#tab-words, #tab-dictionary')) {
          document.getElementById('enter-shelf')?.click();
          await new Promise((r) => setTimeout(r, 80));
        }
        document.querySelector('#tab-words, #tab-dictionary')?.click();
        await new Promise((r) => setTimeout(r, 80));
        const searchInput11 = document.getElementById('nav-search-input');
        if (searchInput11) searchInput11.value = '入力保持テスト';
        window.__BUNKI_STUDY_BRIDGE__.launchUngradedPracticeOnce(document.body, {
          surface: '会う',
          reading: 'あう',
          meaning: 'to meet',
          sentenceJa: '駅で会う。',
        });
        await new Promise((r) => setTimeout(r, 30));
        const practiceBefore11 = Boolean(document.querySelector('[data-practice-once-modal="true"]'));
        // Trigger inbox refresh via adoptSharedStudyAdapter (same trigger as warmup/draft completion!)
        await window.__BUNKI_STUDY_BRIDGE__.getBridge().addCapture({
          kind: 'lookup',
          surface: '保持語',
          reading: 'ほじご',
          contextSentence: '保持語の文。',
        });
        await base11.backend.refresh();
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(base11, null);
        await new Promise((r) => setTimeout(r, 40));
        const r10_11InputKept = document.getElementById('nav-search-input')?.value === '入力保持テスト';
        const r10_11PracticeStillOpen = practiceBefore11 && Boolean(document.querySelector('[data-practice-once-modal="true"]'));
        const r10_11InboxUpdated = (document.getElementById('words-inbox-slot')?.textContent || '').includes('保持語');
        document.querySelector('[data-practice-once-close]')?.click();
        document.getElementById('back')?.click();
        await new Promise((r) => setTimeout(r, 40));
        base11.backend.dispose();

        // R10-12, R10-14, R10-15: Shared backend tests
        const jKey12 = 'bunki-shared-study:intent-journal:v1:test-r10-12:' + Date.now();
        window.localStorage.removeItem(jKey12);
        const main12 = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r10-12-' + Date.now() }),
          identity: { environment: 'test-r10-12', learner: 'test-alice-12', installation: 'inst-12', mode: 'fresh' },
          initialize: initPermits,
        });
        const j12 = ij.createLocalIntentJournal({
          storage: window.localStorage,
          storageKey: jKey12,
          learner: 'test-alice-12',
          installId: 'inst-12',
        });
        const origMut12 = main12.backend.mutate.bind(main12.backend);
        const origCreate12 = main12.backend.createManualCard.bind(main12.backend);

        // R10-12a: Thrown backend.mutate rejection during cross-tab Discard compensation persists
        //          canonical taskKey + backendIntroducedEligibility AND propagates exact error!
        let pauseCreate12 = false;
        let create12Entered;
        const create12EnteredP = new Promise((r) => { create12Entered = r; });
        let releaseCreate12;
        let throwMutate12 = false;
        let createdTk12 = null;
        const adapter12 = {
          ...main12,
          intentJournal: j12,
          intentStorage: window.localStorage,
          backend: {
            ...main12.backend,
            createManualCard: async (opts) => {
              const res = await origCreate12(opts);
              createdTk12 = res.taskKey;
              if (pauseCreate12) {
                pauseCreate12 = false;
                create12Entered();
                await new Promise((r) => { releaseCreate12 = r; });
              }
              return res;
            },
            mutate: async (type, tk, data) => {
              if (throwMutate12 && type === 'suspend' && data?.on === true) {
                throwMutate12 = false;
                throw new Error('mutate-thrown-boom');
              }
              return origMut12(type, tk, data);
            },
          },
        };
        window.bunkiSharedStudyHost = null;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapter12, null);
        const br12 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const r12 = await br12.dispatchIntentAction({ type: 'card-request', surface: '補償例外語', reading: 'ほしょうれいがいご', contextSentence: '文', generateDraft: false });
        const d12 = 'draft:' + r12.cmdId;
        await j12.updateDraftAsync(d12, {
          draftId: d12, requestCmdId: r12.cmdId, word: '補償例外語', surface: '補償例外語', reading: 'ほしょうれいがいご', meaning: 'm', sentenceJa: '文', status: 'ready',
        });
        pauseCreate12 = true;
        throwMutate12 = true;
        const add12P = br12.dispatchIntentAction({ type: 'draft-confirm', draftId: d12, disposition: 'add-to-study' });
        await create12EnteredP;
        await j12.appendAsync('draft-confirm', { draftId: d12, disposition: 'discard' });
        releaseCreate12();
        const r10_12Err = await add12P.then(() => null, (e) => e?.message || 'err');
        const d12Saved = j12.readDrafts().find((d) => d.draftId === d12);
        const r10_12Persisted = Boolean(createdTk12 && d12Saved?.taskKey === createdTk12 && d12Saved?.backendIntroducedEligibility === true && d12Saved?.backendPendingWithdrawTaskKey === createdTk12);
        // Retrying discard now withdraws the unwithdrawn compensation card cleanly!
        await br12.dispatchIntentAction({ type: 'draft-confirm', draftId: d12, disposition: 'discard' });
        await main12.backend.refresh();
        const r10_12RetryWithdrew =
          !main12.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === createdTk12) &&
          j12.readDrafts().find((d) => d.draftId === d12)?.backendPendingWithdrawTaskKey == null;

        // R10-14: Add -> Save commits save, post-append metadata clear fails once, learner manually
        //         unsuspends card -> retrying Save repairs metadata (count=1) AND keeps card queued!
        const origUpd14 = j12.updateDraftAsync.bind(j12);
        let failSaveClearOnce14 = false;
        const j14Wrap = {
            ...j12,
            updateDraftAsync: async (did, patch, lockedWriter) => {
              if (failSaveClearOnce14 && patch && patch.backendIntroducedEligibility === false) {
                failSaveClearOnce14 = false;
                throw new Error('save-clear-fail-once-14');
              }
              return lockedWriter ? lockedWriter.updateDraftAsync(did, patch) : origUpd14(did, patch);
            },
          };
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(j14Wrap, {
          storage: window.localStorage,
          learner: main12.identity.learner,
          storageKey: j12.storageKey,
          delegateWrites: true,
          baseJournal: j12,
        });
        const adapter14 = {
          ...main12,
          intentJournal: j14Wrap,
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapter14, null);
        const br14 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const r14 = await br14.dispatchIntentAction({ type: 'card-request', surface: '手動再開語', reading: 'しゅどうさいかいご', contextSentence: '文', generateDraft: false });
        const d14 = 'draft:' + r14.cmdId;
        await j12.updateDraftAsync(d14, {
          draftId: d14, requestCmdId: r14.cmdId, word: '手動再開語', surface: '手動再開語', reading: 'しゅどうさいかいご', meaning: 'resume', sentenceJa: '文', status: 'ready',
        });
        const c14Add = await br14.dispatchIntentAction({ type: 'draft-confirm', draftId: d14, disposition: 'add-to-study' });
        const tk14 = c14Add.data.taskKey;
        failSaveClearOnce14 = true;
        const r10_14FirstErr = await br14.dispatchIntentAction({ type: 'draft-confirm', draftId: d14, disposition: 'save', taskKey: tk14 }).then(() => null, (e) => e?.message || 'err');
        // Learner explicitly unsuspends the card BEFORE Save retries!
        await origMut12('suspend', tk14, { on: false });
        await main12.backend.refresh();
        await br14.dispatchIntentAction({ type: 'draft-confirm', draftId: d14, disposition: 'save', taskKey: tk14 });
        await main12.backend.refresh();
        const r10_14SaveCount = j12.readEntries().filter((e) => e.type === 'draft-confirm' && e.data?.draftId === d14 && e.data?.disposition === 'save').length;
        const r10_14MetaRepaired = j12.readDrafts().find((d) => d.draftId === d14)?.backendIntroducedEligibility === false;
        const r10_14LearnerCardStillQueued = main12.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === tk14);

        // R10-15: Mock durable suspend WITHOUT eventId -> changed: false -> 0 unsuspend on failed Undo!
        //         And when eventId exists + head moved before compensation -> 0 unsuspend applied!
        const origApp15 = j12.appendAsync.bind(j12);
        let mode15 = null;
        let failUndo15 = false;
        let unsuspendCalls15 = 0;
        const j15Wrap = {
            ...j12,
            appendAsync: async (t, d, lockedWriter) => {
              if (t === 'undo' && failUndo15) {
                failUndo15 = false;
                if (mode15 === 'move-head') {
                  mode15 = null;
                  // Concurrent event moves task.head BEFORE compensation runs!
                  await origMut12('suspend', tk15b, { on: true });
                }
                throw new Error('undo-15-fail');
              }
              return lockedWriter ? lockedWriter.appendAsync(t, d) : origApp15(t, d);
            },
          };
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(j15Wrap, {
          storage: window.localStorage,
          learner: main12.identity.learner,
          storageKey: j12.storageKey,
          delegateWrites: true,
          baseJournal: j12,
        });
        const adapter15 = {
          ...main12,
          backend: {
            ...main12.backend,
            mutate: async (type, tk, data) => {
              if (type === 'suspend' && data?.on === false) unsuspendCalls15 += 1;
              if (mode15 === 'no-event-id' && type === 'suspend' && data?.on === true) {
                mode15 = null;
                await origMut12('suspend', tk, { on: true });
                return { kind: 'durable', persisted: true };
              }
              return origMut12(type, tk, data);
            },
          },
          intentJournal: j15Wrap,
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapter15, null);
        const br15 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const r15a = await br15.dispatchIntentAction({ type: 'card-request', surface: '証跡欠如語', reading: 'しょうせきけつじょご', contextSentence: '文', generateDraft: false });
        const d15a = 'draft:' + r15a.cmdId;
        await j12.updateDraftAsync(d15a, {
          draftId: d15a, requestCmdId: r15a.cmdId, word: '証跡欠如語', surface: '証跡欠如語', reading: 'しょうせきけつじょご', meaning: 'm', sentenceJa: '文', status: 'ready',
        });
        const c15a = await br15.dispatchIntentAction({ type: 'draft-confirm', draftId: d15a, disposition: 'add-to-study' });
        unsuspendCalls15 = 0;
        mode15 = 'no-event-id';
        failUndo15 = true;
        const r10_15aErr = await br15.dispatchIntentAction({ type: 'undo', targetCmdId: c15a.cmdId }).then(() => null, (e) => e?.message || 'err');
        const r10_15aZeroUnsuspend = unsuspendCalls15 === 0;

        const r15b = await br15.dispatchIntentAction({ type: 'card-request', surface: '頭部移動語', reading: 'とうぶいどうご', contextSentence: '文', generateDraft: false });
        const d15b = 'draft:' + r15b.cmdId;
        await j12.updateDraftAsync(d15b, {
          draftId: d15b, requestCmdId: r15b.cmdId, word: '頭部移動語', surface: '頭部移動語', reading: 'とうぶいどうご', meaning: 'm', sentenceJa: '文', status: 'ready',
        });
        const c15b = await br15.dispatchIntentAction({ type: 'draft-confirm', draftId: d15b, disposition: 'add-to-study' });
        const tk15b = c15b.data.taskKey;
        unsuspendCalls15 = 0;
        mode15 = 'move-head';
        failUndo15 = true;
        const r10_15bErr = await br15.dispatchIntentAction({ type: 'undo', targetCmdId: c15b.cmdId }).then(() => null, (e) => e?.message || 'err');
        await main12.backend.refresh();
        const r10_15bStillSuspended = main12.backend.readProjection().tasks[tk15b]?.suspended === true;
        const r10_15bZeroUnsuspend = unsuspendCalls15 === 0;

        j12.dispose();
        main12.backend.dispose();
        window.localStorage.removeItem(jKey12);
        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;

        return {
          r10_6aErr,
          r10_6aZeroPins,
          r10_7Err,
          r10_7ZeroPins,
          r10_6bDiscardWon,
          r10_8HookIsolated,
          r10_9DetachedRefused,
          r10_10Err,
          r10_10ZeroWrites,
          r10_11InputKept,
          r10_11PracticeStillOpen,
          r10_11InboxUpdated,
          r10_12Err,
          r10_12Persisted,
          r10_12RetryWithdrew,
          r10_14FirstErr,
          r10_14SaveCount,
          r10_14MetaRepaired,
          r10_14LearnerCardStillQueued,
          r10_15aErr,
          r10_15aZeroUnsuspend,
          r10_15bErr,
          r10_15bStillSuspended,
          r10_15bZeroUnsuspend,
        };
      })()`);
      expect(partB.r10_6aErr).toBe('shared-host-superseded');
      expect(partB.r10_6aZeroPins).toBe(true);
      expect(partB.r10_7Err).toBe('shared-host-superseded');
      expect(partB.r10_7ZeroPins).toBe(true);
      expect(partB.r10_6bDiscardWon).toBe(true);
      expect(partB.r10_8HookIsolated).toBe(true);
      expect(partB.r10_9DetachedRefused).toBe(true);
      expect(partB.r10_10Err).toBe('target-task-conflict');
      expect(partB.r10_10ZeroWrites).toBe(true);
      expect(partB.r10_11InputKept).toBe(true);
      expect(partB.r10_11PracticeStillOpen).toBe(true);
      expect(partB.r10_11InboxUpdated).toBe(true);
      expect(partB.r10_12Err).toBe('mutate-thrown-boom');
      expect(partB.r10_12Persisted).toBe(true);
      expect(partB.r10_12RetryWithdrew).toBe(true);
      expect(partB.r10_14FirstErr).toBe('save-clear-fail-once-14');
      expect(partB.r10_14SaveCount).toBe(1);
      expect(partB.r10_14MetaRepaired).toBe(true);
      expect(partB.r10_14LearnerCardStillQueued).toBe(true);
      expect(partB.r10_15aErr).toBe('undo-15-fail');
      expect(partB.r10_15aZeroUnsuspend).toBe(true);
      expect(partB.r10_15bErr).toBe('undo-15-fail');
      expect(partB.r10_15bStillSuspended).toBe(true);
      expect(partB.r10_15bZeroUnsuspend).toBe(true);

      // Part C (R10-2): Overlapping shared-study-boot resolveIdentity() calls during Alice/G1 -> Bob/G2 swap
      const bootCtx10 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const bootPage10 = await bootCtx10.newPage();
      try {
        await bootPage10.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
        await bootPage10.evaluate(async () => {
          const putRow = (learner, gen) =>
            new Promise((resolve, reject) => {
              const req = window.indexedDB.open('bunki-study-device', 1);
              req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('pairing')) db.createObjectStore('pairing');
              };
              req.onsuccess = () => {
                const db = req.result;
                const tx = db.transaction('pairing', 'readwrite');
                const inst = 'bunkiweb-' + 'e'.repeat(32);
                tx.objectStore('pairing').put(
                  {
                    format: 'bunki-study-device/v1',
                    server: 'http://127.0.0.1:8787',
                    scope: { environment: 'dev', learner, installation: inst },
                    generation: gen,
                    phase: 'ready',
                    pairedAt: Date.now(),
                    ended: null,
                  },
                  'device',
                );
                tx.oncomplete = () => { db.close(); resolve(); };
                tx.onerror = () => { db.close(); reject(tx.error); };
              };
              req.onerror = () => reject(req.error);
            });
          await putRow('alice-boot-10', 'G1-boot-10');
          window.localStorage.setItem('bunki-shared-study:paired:v1', '1');
          window.localStorage.removeItem('bunki-shared-study:ended:v1');
        });
        await bootPage10.reload({ waitUntil: 'domcontentloaded' });
        await bootPage10.waitForFunction(() => Boolean(window.bunkiSharedStudyHost?.resolveIdentity), null, { timeout: 15000 });
        const overlapCheck = await bootPage10.evaluate(async () => {
          // Hold read #1 (Alice/G1) pending AFTER it reads Alice/G1 from IndexedDB, let read #2
          // (Bob/G2) complete first, then release read #1 -> read #1 returns Alice/G1, read #2
          // returns Bob/G2, AND final cached host.identity stays Bob/G2 (never overwritten!).
          const origGet = window.IDBObjectStore.prototype.get;
          let holdFirstRead = true;
          let releaseRead1;
          let read1Captured;
          const read1CapturedP = new Promise((r) => { read1Captured = r; });
          window.IDBObjectStore.prototype.get = function wrappedGet(key) {
            const req = origGet.call(this, key);
            if (holdFirstRead && key === 'device') {
              holdFirstRead = false;
              let savedHandler = null;
              Object.defineProperty(req, 'onsuccess', {
                configurable: true,
                get: () => savedHandler,
                set: (fn) => {
                  savedHandler = fn;
                },
              });
              req.addEventListener('success', (ev) => {
                read1Captured();
                new Promise((r) => { releaseRead1 = r; }).then(() => {
                  if (typeof savedHandler === 'function') savedHandler.call(req, ev);
                });
              });
            }
            return req;
          };
          let id1;
          let id2;
          try {
            const p1 = window.bunkiSharedStudyHost.resolveIdentity();
            await read1CapturedP;
            // Overwrite IDB with Bob/G2 while read #1 is still held pending!
            await new Promise((resolve, reject) => {
              const req = window.indexedDB.open('bunki-study-device', 1);
              req.onsuccess = () => {
                const db = req.result;
                const tx = db.transaction('pairing', 'readwrite');
                const inst = 'bunkiweb-' + 'e'.repeat(32);
                tx.objectStore('pairing').put(
                  {
                    format: 'bunki-study-device/v1',
                    server: 'http://127.0.0.1:8787',
                    scope: { environment: 'dev', learner: 'bob-boot-10', installation: inst },
                    generation: 'G2-boot-10',
                    phase: 'ready',
                    pairedAt: Date.now(),
                    ended: null,
                  },
                  'device',
                );
                tx.oncomplete = () => { db.close(); resolve(); };
                tx.onerror = () => { db.close(); reject(tx.error); };
              };
              req.onerror = () => reject(req.error);
            });
            id2 = await window.bunkiSharedStudyHost.resolveIdentity();
            releaseRead1();
            id1 = await p1;
          } finally {
            window.IDBObjectStore.prototype.get = origGet;
          }
          return {
            l1: id1?.learner || null,
            g1: id1?.generation || null,
            l2: id2?.learner || null,
            g2: id2?.generation || null,
            cachedLearner: window.bunkiSharedStudyHost.identity?.learner || null,
            cachedGen: window.bunkiSharedStudyHost.generation || null,
          };
        });
        expect(overlapCheck.l1).toBe('alice-boot-10');
        expect(overlapCheck.g1).toBe('G1-boot-10');
        expect(overlapCheck.l2).toBe('bob-boot-10');
        expect(overlapCheck.g2).toBe('G2-boot-10');
        expect(overlapCheck.cachedLearner).toBe('bob-boot-10');
        expect(overlapCheck.cachedGen).toBe('G2-boot-10');
      } finally {
        await bootCtx10.close();
      }

      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 180000);

  it('Round 11 final polish: backing-storage/learner isolation, callback full-tuple & ready-observer sync fence, inFlight-before-prepared coalescing, all-field locked owner check, dispatch hook precedence, preview loader refusal, WordSheet-above-Search deferred repaint, pending-withdraw auto-reconcile, Save final-snapshot resolution, lock-scoped unsuspend & racing-Add eligibility', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    try {
      await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__BUNKI_STUDY_BRIDGE__?.getBridge && window.__BUNKI_OPEN_ENTRY?.has('word', '会う')), null, {
        timeout: 20000,
      });

      // Part A: Runtime invariants (#3, #4, #5)
      const partA = await page.evaluate(`(async () => {
        const ssr = await import('./shared-study-runtime.mjs');
        const sss = await import('./shared-study-storage.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;

        // R11-2: Callback binding deleting identity.learner during onReady rejects with 0 publication!
        const mutableBinding = {
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r11-2-' + Date.now() }),
          generation: 'G1-r11-2',
          identity: { environment: 'test-r11-2', learner: 'alice-r11-2', installation: 'inst-r11-2', mode: 'fresh' },
        };
        const dropLearnerHost = {
          withAdapter: async (cb) => cb(mutableBinding),
          onReady: async () => {
            delete mutableBinding.identity.learner;
          },
        };
        window.bunkiSharedStudyHost = dropLearnerHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const r11_2Err = await ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        const r11_2NotPub = window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === null;

        // R11-3: Ready-event observer disposing adapter synchronously during publishAdapter rejects
        //        BOTH owner AND joined caller (never returning the disposed adapter)!
        const obsHost = {
          withAdapter: async (cb) =>
            cb({
              storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r11-3-' + Date.now() }),
              identity: { environment: 'test-r11-3', learner: 'alice-r11-3', installation: 'inst-r11-3', mode: 'fresh' },
            }),
        };
        const disposeObserver = (ev) => {
          ev.detail?.adapter?.backend?.dispose?.();
        };
        window.addEventListener('bunki-shared-study-adapter-ready', disposeObserver);
        window.bunkiSharedStudyHost = obsHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        let r11_3OwnerErr = null;
        let r11_3JoinerErr = null;
        try {
          const [resO, resJ] = await Promise.all([
            ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err'),
            ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err'),
          ]);
          r11_3OwnerErr = resO;
          r11_3JoinerErr = resJ;
        } finally {
          window.removeEventListener('bunki-shared-study-adapter-ready', disposeObserver);
        }
        const r11_3NotPub = window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === null;

        // R11-4: During owner's pending onReady, a callback-only joiner hits inFlightPrepMap BEFORE
        //        preparedMap, does NOT invoke onReady a 2nd time, and propagates owner's rejection!
        let onReadyCalls4 = 0;
        let enteredOnReady4;
        const enteredOnReady4P = new Promise((r) => { enteredOnReady4 = r; });
        let releaseOnReady4;
        const onReadyRaceHost = {
          withAdapter: async (cb) =>
            cb({
              storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r11-4-' + Date.now() }),
              identity: { environment: 'test-r11-4', learner: 'alice-r11-4', installation: 'inst-r11-4', mode: 'fresh' },
            }),
          onReady: async () => {
            onReadyCalls4 += 1;
            enteredOnReady4();
            await new Promise((r) => { releaseOnReady4 = r; });
            throw new Error('owner-onready-rejected');
          },
        };
        window.bunkiSharedStudyHost = onReadyRaceHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const p4Owner = ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        await enteredOnReady4P;
        const p4Joiner = ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        await new Promise((r) => setTimeout(r, 25));
        const r11_4SingleOnReady = onReadyCalls4 === 1 && window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === null;
        releaseOnReady4();
        const [r11_4OwnerErr, r11_4JoinerErr] = await Promise.all([p4Owner, p4Joiner]);

        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        return {
          r11_2Err,
          r11_2NotPub,
          r11_3OwnerErr,
          r11_3JoinerErr,
          r11_3NotPub,
          r11_4SingleOnReady,
          r11_4OwnerErr,
          r11_4JoinerErr,
          r11_4FinalOnReadyCalls: onReadyCalls4,
        };
      })()`);
      expect(partA.r11_2Err).toBe('shared-host-superseded');
      expect(partA.r11_2NotPub).toBe(true);
      expect(partA.r11_3OwnerErr).toBe('shared-host-superseded');
      expect(partA.r11_3JoinerErr).toBe('shared-host-superseded');
      expect(partA.r11_3NotPub).toBe(true);
      expect(partA.r11_4SingleOnReady).toBe(true);
      expect(partA.r11_4OwnerErr).toBe('owner-onready-rejected');
      expect(partA.r11_4JoinerErr).toBe('owner-onready-rejected');
      expect(partA.r11_4FinalOnReadyCalls).toBe(1);

      // Part B: Corridor invariants (#1, #6, #7, #8, #9, #10, #11, #12, #13)
      const partB = await page.evaluate(`(async () => {
        const ssa = await import('./study-engine-adapter.mjs');
        const ssc = await import('./shared-study-content.mjs');
        const sss = await import('./shared-study-storage.mjs');
        const ij = await import('./vendor/shared-study-engine/client/player/intent-journal.mjs');
        const { dayBounds, payloadHash } = await import('./vendor/shared-study-engine/client/engine.mjs');
        const { content } = await ssc.loadSharedContent();
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevLoader = window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__;
        const prevHref = window.location.href;

        const initPermits = async ({ store }) => {
          const ts = Date.now();
          const ev = {
            v: 4, id: '@server:1', learner: store.scope.learner, install: '@server', dseq: 1, base: 0, ts,
            epoch: 0, policy: 'nsrs-policy-v1', type: 'permit-grant',
            data: { install: store.scope.installation, permitIds: Array.from({ length: 12 }, (_, i) => 'r11-p-' + (i + 1)), ...dayBounds(ts, 'Asia/Tokyo') },
          };
          await store.reconcile({ events: [{ seq: 1, rt: ts, authority: 'server', event: ev, bodyHash: payloadHash(ev) }], head: 1 });
        };

        // R11-1a: localStorage journal with eventTarget: null, initialDrafts non-empty, AND empty
        //         localStorage key STILL holds canonical nsrs-intent-journal:<key>!
        const jKey1a = 'bunki-shared-study:intent-journal:v1:test-r11-1a:' + Date.now();
        window.localStorage.removeItem(jKey1a);
        const j1a = ij.createLocalIntentJournal({
          storage: window.localStorage,
          storageKey: jKey1a,
          eventTarget: null,
          learner: 'test-alice-11a',
          installId: 'inst-11a',
          initialDrafts: [{ draftId: 'draft:init-1', word: '初期語', surface: '初期語', status: 'ready', updatedAt: Date.now() }],
        });
        const base1a = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r11-1a-' + Date.now() }),
          identity: { environment: 'test-r11-1a', learner: 'test-alice-11a', installation: 'inst-11a', mode: 'fresh' },
        });
        const adapter1a = { ...base1a, intentJournal: j1a, intentStorage: window.localStorage, generation: 'G1-11a' };
        const host1aA = { identity: { environment: 'test-r11-1a', learner: 'test-alice-11a', installation: 'inst-11a', generation: 'G1-11a', mode: 'fresh' }, generation: 'G1-11a' };
        const host1aB = { identity: { environment: 'test-r11-1a', learner: 'test-bob-11a', installation: 'inst-11b', generation: 'G2-11a', mode: 'fresh' }, generation: 'G2-11a' };
        window.bunkiSharedStudyHost = host1aA;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapter1a, host1aA);
        const br1a = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        await br1a.reconcilePendingWithdrawals();
        let release1a;
        let held1a;
        const held1aP = new Promise((r) => { held1a = r; });
        const hold1aP = navigator.locks.request('nsrs-intent-journal:' + jKey1a, async () => {
          held1a();
          await new Promise((r) => { release1a = r; });
        });
        await held1aP;
        const pin1aP = br1a.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:初期下書錠' });
        await new Promise((r) => setTimeout(r, 25));
        window.bunkiSharedStudyHost = host1aB;
        release1a();
        await hold1aP;
        const r11_1aErr = await pin1aP.then(() => null, (e) => e?.message || 'err');
        const r11_1aZeroPins = j1a.readEntries().length === 0 && window.localStorage.getItem(jKey1a) === null;

        // R11-5: Removing host.identity.installation OR host.identity.mode while keeping generation: G1
        //        during a held lock rejects with 0 pins written!
        window.bunkiSharedStudyHost = host1aA;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapter1a, host1aA);
        const br5 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        let release5;
        let held5;
        const held5P = new Promise((r) => { held5 = r; });
        const hold5P = navigator.locks.request('nsrs-intent-journal:' + jKey1a, async () => {
          held5();
          await new Promise((r) => { release5 = r; });
        });
        await held5P;
        const pin5P = br5.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:端末削除' });
        await new Promise((r) => setTimeout(r, 25));
        delete host1aA.identity.installation;
        release5();
        await hold5P;
        const r11_5InstErr = await pin5P.then(() => null, (e) => e?.message || 'err');
        // Restore installation and test deleting mode while keeping generation: G1!
        host1aA.identity.installation = 'inst-11a';
        let release5m;
        let held5m;
        const held5mP = new Promise((r) => { held5m = r; });
        const hold5mP = navigator.locks.request('nsrs-intent-journal:' + jKey1a, async () => {
          held5m();
          await new Promise((r) => { release5m = r; });
        });
        await held5mP;
        const pin5mP = br5.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:モード削除' });
        await new Promise((r) => setTimeout(r, 25));
        delete host1aA.identity.mode;
        release5m();
        await hold5mP;
        const r11_5ModeErr = await pin5mP.then(() => null, (e) => e?.message || 'err');
        const r11_5ZeroPins = j1a.readEntries().length === 0;
        j1a.dispose();
        base1a.backend.dispose();
        window.localStorage.removeItem(jKey1a);

        // R11-1b: Alice custom store sharing same storageKey as Bob's localStorage NEVER crosses Bob!
        const sharedKey1b = 'bunki-shared-study:intent-journal:v1:test-r11-shared:' + Date.now();
        const bobJ = ij.createLocalIntentJournal({
          storage: window.localStorage,
          storageKey: sharedKey1b,
          learner: 'test-bob-1b',
          installId: 'inst-bob-1b',
        });
        await bobJ.appendAsync('queue-pin', { taskKey: 'word:ボブ専用' });
        const bobDiskBefore = window.localStorage.getItem(sharedKey1b);
        const customMap = new Map();
        const customStore = {
          getItem: (k) => (customMap.has(k) ? customMap.get(k) : null),
          setItem: (k, v) => { customMap.set(k, String(v)); },
          removeItem: (k) => { customMap.delete(k); },
        };
        const aliceCustomJ = ij.createLocalIntentJournal({
          storage: customStore,
          storageKey: sharedKey1b,
          eventTarget: null,
          learner: 'test-alice-1b',
          installId: 'inst-alice-1b',
        });
        const base1b = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r11-1b-' + Date.now() }),
          identity: { environment: 'test-r11-1b', learner: 'test-alice-1b', installation: 'inst-alice-1b', mode: 'fresh' },
        });
        const aliceAdapter1b = { ...base1b, intentJournal: aliceCustomJ, intentStorage: customStore };
        window.bunkiSharedStudyHost = null;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(aliceAdapter1b, null);
        const br1b = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        await br1b.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:アリス独自' });
        const bobDiskAfter = window.localStorage.getItem(sharedKey1b);
        const r11_1bIsolated =
          bobDiskAfter === bobDiskBefore &&
          aliceCustomJ.readProjection().pinnedTaskKeys.includes('word:アリス独自') &&
          !aliceCustomJ.readProjection().pinnedTaskKeys.includes('word:ボブ専用');
        bobJ.dispose();
        aliceCustomJ.dispose();
        base1b.backend.dispose();
        window.localStorage.removeItem(sharedKey1b);

        // R11-6: Warming bridge dispatch-captured host.requestCardDraft takes precedence over a
        //        later adapter's requestCardDraft hook!
        const base6 = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r11-6-' + Date.now() }),
          identity: { environment: 'test-r11-6', learner: 'test-alice-6', installation: 'inst-r11-6', mode: 'fresh' },
        });
        let hostHookCalls6 = 0;
        let adapterHookCalls6 = 0;
        const adapterWithHook6 = {
          ...base6,
          requestCardDraft: async (req) => {
            adapterHookCalls6 += 1;
            return { word: req.surface, meaning: 'adapter-hook', status: 'ready' };
          },
        };
        const host6 = {
          identity: { environment: 'test-r11-6', learner: 'test-alice-6', installation: 'inst-r11-6', mode: 'fresh' },
          requestCardDraft: async (req) => {
            hostHookCalls6 += 1;
            return { word: req.surface, surface: req.surface, reading: req.reading, meaning: 'host-hook', status: 'ready' };
          },
        };
        window.bunkiSharedStudyHost = host6;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = async () => adapterWithHook6;
        const warmBr6 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        await warmBr6.dispatchIntentAction({ type: 'card-request', surface: '優先捕捉語', reading: 'ゆうせんほそくご', contextSentence: '文。' });
        await new Promise((r) => setTimeout(r, 80));
        const r11_6PrecedenceOk = hostHookCalls6 === 1 && adapterHookCalls6 === 0;
        base6.backend.dispose();

        // R11-7: Preview loader returning cached detached Alice adapter is refused on BOTH newly
        //        loaded AND joined warmup calls (Alice never adopted globally)!
        const alice7 = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r11-7-' + Date.now() }),
          identity: { environment: 'prod-7', learner: 'alice-7', installation: 'inst-7', mode: 'fresh' },
        });
        window.history.replaceState(null, '', '/index.html?sharedStudy=preview');
        window.bunkiSharedStudyHost = null;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        let releasePreview7;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () =>
          new Promise((resolve) => {
            releasePreview7 = () => resolve(alice7);
          });
        const p7a = window.__BUNKI_STUDY_BRIDGE__.ensureSharedStudyAdapterWarmup(null).then(() => null, (e) => e?.message || 'err');
        const p7b = window.__BUNKI_STUDY_BRIDGE__.ensureSharedStudyAdapterWarmup(null).then(() => null, (e) => e?.message || 'err');
        releasePreview7();
        const [r11_7aErr, r11_7bErr] = await Promise.all([p7a, p7b]);
        const r11_7AliceNotAdopted = window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === null;
        window.history.replaceState(null, '', prevHref);
        alice7.backend.dispose();

        // R11-8: WordSheet open ABOVE Search (S.view === 'search') with typed search input + active
        //        Practice once + visible toast -> refresh updates #words-inbox-slot in place FIRST
        //        without closing Practice once or wiping input/toast -> closing Practice once
        //        flushes deferred WordSheet refresh cleanly!
        const base8 = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r11-8-' + Date.now() }),
          identity: { environment: 'test-r11-8', learner: 'test-alice-8', installation: 'inst-r11-8', mode: 'fresh' },
        });
        let failCapOnce8 = false;
        const adapter8 = {
          ...base8,
          backend: {
            ...base8.backend,
            capture: async (attempt, capture) => {
              if (failCapOnce8) {
                failCapOnce8 = false;
                throw new Error('toast-trigger-8');
              }
              return base8.backend.capture(attempt, capture);
            },
          },
        };
        window.bunkiSharedStudyHost = null;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapter8, null);
        // Seed one encounter for 会う so Words inbox opens its WordSheet ABOVE Search via a real click!
        await window.__BUNKI_STUDY_BRIDGE__.getBridge().addCapture({
          kind: 'lookup',
          surface: '会う',
          reading: 'あう',
          contextSentence: '駅で会う。',
        });
        await base8.backend.refresh();
        if (!document.querySelector('#tab-words, #tab-dictionary')) {
          document.getElementById('enter-shelf')?.click();
          await new Promise((r) => setTimeout(r, 120));
        }
        document.querySelector('#tab-words, #tab-dictionary')?.click();
        for (let t = 0; t < 20 && !document.querySelector('#words-inbox-slot .ws-inbox-word-btn'); t += 1) {
          await new Promise((r) => setTimeout(r, 50));
        }
        const input8 = document.getElementById('nav-search-input');
        if (input8) input8.value = '重層保持入力';
        // Open WordSheet 会う ABOVE Search via real inbox row click!
        const wordBtn8 = document.querySelector('#words-inbox-slot .ws-inbox-word-btn');
        wordBtn8?.click();
        for (let t = 0; t < 20 && !document.querySelector('#sheet [data-practice-once="true"]'); t += 1) {
          await new Promise((r) => setTimeout(r, 50));
        }
        // Trigger a real visible #reader-toast on WordSheet before opening Practice once
        failCapOnce8 = true;
        document.querySelector('#sheet [data-familiarity-tap="unsure"]')?.click();
        for (let t = 0; t < 20 && !(document.getElementById('reader-toast') && !document.getElementById('reader-toast').hidden); t += 1) {
          await new Promise((r) => setTimeout(r, 30));
        }
        const toastVisibleBefore8 = Boolean(
          document.getElementById('reader-toast') &&
            !document.getElementById('reader-toast').hidden &&
            (document.getElementById('reader-toast').textContent || '').trim().length > 0,
        );
        const sheetPracticeBtn8 = document.querySelector('#sheet [data-practice-once="true"]');
        sheetPracticeBtn8?.click();
        await new Promise((r) => setTimeout(r, 40));
        const practiceOpenBefore8 = Boolean(document.querySelector('[data-practice-once-modal="true"]'));
        // Add a new encounter and trigger bridge refresh while WordSheet + Practice once + toast are open above Search!
        await window.__BUNKI_STUDY_BRIDGE__.getBridge().addCapture({
          kind: 'lookup',
          surface: '重層更新語',
          reading: 'じゅうそうこうしんご',
          contextSentence: '重層更新語の文。',
        });
        await base8.backend.refresh();
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapter8, null);
        await new Promise((r) => setTimeout(r, 40));
        const r11_8PracticeStillOpen = practiceOpenBefore8 && Boolean(document.querySelector('[data-practice-once-modal="true"]'));
        const r11_8InputKept = document.getElementById('nav-search-input')?.value === '重層保持入力';
        const r11_8ToastKept =
          toastVisibleBefore8 &&
          Boolean(
            document.getElementById('reader-toast') &&
              !document.getElementById('reader-toast').hidden &&
              (document.getElementById('reader-toast').textContent || '').trim().length > 0,
          );
        const r11_8InboxUpdatedBehindSheet = (document.getElementById('words-inbox-slot')?.textContent || '').includes('重層更新語');
        // Close Practice once -> deferred WordSheet refresh flushes cleanly AND restores matching
        // footer action focus onto the replacement #sheet [data-practice-once="true"] button!
        document.querySelector('[data-practice-once-close]')?.click();
        for (let t = 0; t < 20; t += 1) {
          if (
            document.activeElement?.isConnected &&
            document.getElementById('sheet')?.contains(document.activeElement) &&
            document.activeElement?.dataset?.practiceOnce === 'true'
          ) {
            break;
          }
          await new Promise((r) => setTimeout(r, 30));
        }
        const r11_8SheetStillOpenAfterClose = Boolean(document.querySelector('#sheet'));
        const r11_8SheetFocusRestored = Boolean(
          document.activeElement?.isConnected &&
            document.getElementById('sheet')?.contains(document.activeElement) &&
            document.activeElement?.dataset?.practiceOnce === 'true',
        );
        document.getElementById('sheet-back')?.click();
        for (let t = 0; t < 20 && document.querySelector('#sheet'); t += 1) {
          await new Promise((r) => setTimeout(r, 40));
        }
        // Clear the search query so #words-inbox-slot is visibly displayed (not hidden by .search-page-busy)
        const liveInput8 = document.getElementById('nav-search-input');
        if (liveInput8) {
          liveInput8.value = '';
          liveInput8.dispatchEvent(new Event('input', { bubbles: true }));
        }
        await new Promise((r) => setTimeout(r, 60));
        // Also test inbox Practice once invoker focus restoration after #words-inbox-slot replaces DOM!
        const inboxPracticeBtn8 = document.querySelector('#words-inbox-slot [data-inbox-action="practice-once"]');
        let r11_8InvokerFocusRestored = false;
        if (inboxPracticeBtn8) {
          inboxPracticeBtn8.focus();
          inboxPracticeBtn8.click();
          await new Promise((r) => setTimeout(r, 40));
          // Replace #words-inbox-slot DOM while Practice once is open (detaching original invoker!)
          await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapter8, null);
          await new Promise((r) => setTimeout(r, 40));
          const origDetached = !inboxPracticeBtn8.isConnected;
          document.querySelector('[data-practice-once-close]')?.click();
          await new Promise((r) => setTimeout(r, 40));
          r11_8InvokerFocusRestored =
            origDetached &&
            Boolean(
              document.activeElement?.isConnected &&
                document.activeElement?.dataset?.inboxAction === 'practice-once',
            );
        }
        document.getElementById('back')?.click();
        await new Promise((r) => setTimeout(r, 40));
        base8.backend.dispose();

        // R11-9, R11-10, R11-11, R11-12: Draft confirmation concurrency & auto-reconcile proofs
        const jKey9 = 'bunki-shared-study:intent-journal:v1:test-r11-9:' + Date.now();
        window.localStorage.removeItem(jKey9);
        const main9 = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r11-9-' + Date.now() }),
          identity: { environment: 'test-r11-9', learner: 'test-alice-9', installation: 'inst-r11-9', mode: 'fresh' },
          initialize: initPermits,
        });
        const j9 = ij.createLocalIntentJournal({
          storage: window.localStorage,
          storageKey: jKey9,
          learner: 'test-alice-9',
          installId: 'inst-r11-9',
        });
        const origMut9 = main9.backend.mutate.bind(main9.backend);
        const origCreate9 = main9.backend.createManualCard.bind(main9.backend);
        const origRefresh9 = main9.backend.refresh.bind(main9.backend);

        // R11-9: Auto-reconcile discarded draft with backendPendingWithdrawTaskKey on fresh bridge reopen,
        //        AND committed Save carrying backendPendingWithdrawTaskKey withdraws on retry!
        const c9Card = await origCreate9({ word: '自動回収語', reading: 'じどうかいしゅうご', meaning: 'reconcile', example: '文', note: '' });
        const r9Req = await j9.appendAsync('card-request', { surface: '自動回収語', reading: 'じどうかいしゅうご', contextSentence: '文' });
        const d9Id = 'draft:' + r9Req.cmdId;
        await j9.appendAsync('draft-confirm', { draftId: d9Id, disposition: 'discard' });
        await j9.updateDraftAsync(d9Id, {
          draftId: d9Id, requestCmdId: r9Req.cmdId, word: '自動回収語', surface: '自動回収語', reading: 'じどうかいしゅうご',
          taskKey: c9Card.taskKey, backendIntroducedEligibility: true, backendPendingWithdrawTaskKey: c9Card.taskKey, status: 'ready',
        });
        const freshAdapter9 = { ...main9, intentJournal: j9, intentStorage: window.localStorage };
        window.bunkiSharedStudyHost = null;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(freshAdapter9, null);
        for (let t = 0; t < 25; t += 1) {
          if (j9.readDrafts().find((d) => d.draftId === d9Id)?.backendPendingWithdrawTaskKey == null) break;
          await new Promise((r) => setTimeout(r, 40));
        }
        await origRefresh9();
        const r11_9AutoReconciled =
          !main9.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === c9Card.taskKey) &&
          j9.readDrafts().find((d) => d.draftId === d9Id)?.backendPendingWithdrawTaskKey == null;
        // Also Save carrying explicit backendPendingWithdrawTaskKey withdraws on retry!
        const c9SaveCard = await origCreate9({ word: '保存回収語', reading: 'ほぞんかいしゅうご', meaning: 'save-rec', example: '文', note: '' });
        const r9SaveReq = await j9.appendAsync('card-request', { surface: '保存回収語', reading: 'ほぞんかいしゅうご', contextSentence: '文' });
        const d9SaveId = 'draft:' + r9SaveReq.cmdId;
        await j9.appendAsync('draft-confirm', { draftId: d9SaveId, disposition: 'save', taskKey: c9SaveCard.taskKey });
        await j9.updateDraftAsync(d9SaveId, {
          draftId: d9SaveId, requestCmdId: r9SaveReq.cmdId, word: '保存回収語', surface: '保存回収語', reading: 'ほぞんかいしゅうご',
          taskKey: c9SaveCard.taskKey, backendIntroducedEligibility: true, backendPendingWithdrawTaskKey: c9SaveCard.taskKey, status: 'ready',
        });
        const br9Save = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        await br9Save.dispatchIntentAction({ type: 'draft-confirm', draftId: d9SaveId, disposition: 'save', taskKey: c9SaveCard.taskKey });
        await origRefresh9();
        const r11_9SavePendingWithdrew =
          !main9.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === c9SaveCard.taskKey) &&
          j9.readDrafts().find((d) => d.draftId === d9SaveId)?.backendPendingWithdrawTaskKey == null;

        // R11-10: Save racing Add where Save saw stale 'word:保存競合語|ほぞんきょうごうご' in pre-check,
        //         then Add committed the real manual card -> Save resolves canonical tuple from FINAL
        //         locked snapshot and withdraws the real manual card!
        const r10Req = await j9.appendAsync('card-request', { surface: '保存競合語', reading: 'ほぞんきょうごうご', contextSentence: '文' });
        const d10Id = 'draft:' + r10Req.cmdId;
        await j9.updateDraftAsync(d10Id, {
          draftId: d10Id, requestCmdId: r10Req.cmdId, word: '保存競合語', surface: '保存競合語', reading: 'ほぞんきょうごうご',
          meaning: 'race-save', sentenceJa: '文', taskKey: 'word:保存競合語|ほぞんきょうごうご', status: 'ready',
        });
        const j9B = ij.createLocalIntentJournal({ storage: window.localStorage, storageKey: jKey9, learner: 'test-alice-9', installId: 'inst-r11-9b' });
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const br9Add = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({ ...main9, intentJournal: j9B, intentStorage: window.localStorage });
        await br9Add.reconcilePendingWithdrawals();
        await br9Save.reconcilePendingWithdrawals();
        const origLock10 = navigator.locks.request.bind(navigator.locks);
        let saveLockCount10 = 0;
        let saveCommitReached10;
        const saveCommitReached10P = new Promise((r) => { saveCommitReached10 = r; });
        let releaseSaveCommit10;
        const saveCommitGate10P = new Promise((r) => { releaseSaveCommit10 = r; });
        let interceptSave10 = true;
        navigator.locks.request = (name, ...rest) => {
          if (interceptSave10 && name === 'nsrs-intent-journal:' + jKey9) {
            saveLockCount10 += 1;
            if (saveLockCount10 === 2) {
              interceptSave10 = false;
              saveCommitReached10();
              return saveCommitGate10P.then(() => origLock10(name, ...rest));
            }
          }
          return origLock10(name, ...rest);
        };
        let r11_10SaveWithdrewRealCard = false;
        try {
          const saveP10 = br9Save.dispatchIntentAction({ type: 'draft-confirm', draftId: d10Id, disposition: 'save', taskKey: 'word:保存競合語|ほぞんきょうごうご' });
          await saveCommitReached10P;
          const addC10 = await br9Add.dispatchIntentAction({ type: 'draft-confirm', draftId: d10Id, disposition: 'add-to-study' });
          const realTk10 = addC10.data.taskKey;
          releaseSaveCommit10();
          await saveP10;
          await origRefresh9();
          r11_10SaveWithdrewRealCard =
            Boolean(realTk10 && !realTk10.startsWith('word:')) &&
            !main9.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === realTk10);
        } finally {
          navigator.locks.request = origLock10;
        }
        j9B.dispose();

        // R11-11: Reused-card unsuspend returning 'observation-only' throws and NEVER grants ownership;
        //         and backend.refresh() error propagates cleanly!
        let failMode11 = null;
        const adapter11Fail = {
          ...main9,
          intentJournal: j9,
          intentStorage: window.localStorage,
          backend: {
            ...main9.backend,
            refresh: async () => {
              if (failMode11 === 'refresh-err') {
                failMode11 = null;
                throw new Error('refresh-boom-11');
              }
              return origRefresh9();
            },
            mutate: async (type, tk, data) => {
              if (failMode11 === 'obs-only' && type === 'suspend' && data?.on === false) {
                failMode11 = null;
                return { kind: 'observation-only', reason: 'stale-parent', persisted: true };
              }
              return origMut9(type, tk, data);
            },
          },
        };
        const br11Fail = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(adapter11Fail);
        const c11Card = await origCreate9({ word: '再開検証語', reading: 'さいかいけんしょうご', meaning: 're', example: '文', note: '' });
        await origMut9('suspend', c11Card.taskKey, { on: true });
        await origRefresh9();
        const r11Req = await j9.appendAsync('card-request', { surface: '再開検証語', reading: 'さいかいけんしょうご', contextSentence: '文' });
        const d11Id = 'draft:' + r11Req.cmdId;
        await j9.updateDraftAsync(d11Id, {
          draftId: d11Id, requestCmdId: r11Req.cmdId, word: '再開検証語', surface: '再開検証語', reading: 'さいかいけんしょうご',
          taskKey: c11Card.taskKey, status: 'ready',
        });
        failMode11 = 'obs-only';
        const r11_11ObsErr = await br11Fail.dispatchIntentAction({ type: 'draft-confirm', draftId: d11Id, disposition: 'add-to-study' }).then(() => null, (e) => e?.message || 'err');
        const r11_11NoOwnerAfterObs = j9.readDrafts().find((d) => d.draftId === d11Id)?.backendIntroducedEligibility !== true;
        failMode11 = 'refresh-err';
        const r11_11RefreshErr = await br11Fail.dispatchIntentAction({ type: 'draft-confirm', draftId: d11Id, disposition: 'add-to-study' }).then(() => null, (e) => e?.message || 'err');

        // R11-12: Racing two Adds where Add A creates new card (!reused), Add B confirms same draft
        //         first (reusing card), Add A returns idempotently -> Add A reconciles ownership onto
        //         the draft under lock -> Undo cleanly withdraws the card from backend.queue()!
        const r12Req = await j9.appendAsync('card-request', { surface: '競合生成語', reading: 'きょうごうせいせいご', contextSentence: '文' });
        const d12Id = 'draft:' + r12Req.cmdId;
        await j9.updateDraftAsync(d12Id, {
          draftId: d12Id, requestCmdId: r12Req.cmdId, word: '競合生成語', surface: '競合生成語', reading: 'きょうごうせいせいご',
          meaning: 'race-create', sentenceJa: '文', status: 'ready',
        });
        let pauseAddA12 = true;
        let addACreated12;
        const addACreated12P = new Promise((r) => { addACreated12 = r; });
        let releaseAddA12;
        const adapterAddA12 = {
          ...main9,
          intentJournal: j9,
          intentStorage: window.localStorage,
          backend: {
            ...main9.backend,
            createManualCard: async (opts) => {
              const res = await origCreate9(opts);
              if (pauseAddA12) {
                pauseAddA12 = false;
                addACreated12();
                await new Promise((r) => { releaseAddA12 = r; });
              }
              return res;
            },
          },
        };
        const j9RaceB = ij.createLocalIntentJournal({ storage: window.localStorage, storageKey: jKey9, learner: 'test-alice-9', installId: 'inst-r11-12b' });
        const brAddA12 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(adapterAddA12);
        const brAddB12 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({ ...main9, intentJournal: j9RaceB, intentStorage: window.localStorage });
        const pAddA12 = brAddA12.dispatchIntentAction({ type: 'draft-confirm', draftId: d12Id, disposition: 'add-to-study' });
        await addACreated12P;
        const cAddB12 = await brAddB12.dispatchIntentAction({ type: 'draft-confirm', draftId: d12Id, disposition: 'add-to-study' });
        releaseAddA12();
        await pAddA12;
        const tk12Race = cAddB12.data.taskKey;
        const d12FinalRaw = j9.readDrafts().find((d) => d.draftId === d12Id) || null;
        const r11_12OwnerReconciled =
          d12FinalRaw?.backendIntroducedEligibility === true &&
          d12FinalRaw?.backendEligibleByConfirmCmdId === cAddB12.cmdId;
        await brAddA12.dispatchIntentAction({ type: 'undo', targetCmdId: cAddB12.cmdId });
        await origRefresh9();
        const r11_12UndoWithdrew = !main9.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === tk12Race);
        j9RaceB.dispose();

        j9.dispose();
        main9.backend.dispose();
        window.localStorage.removeItem(jKey9);
        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;

        return {
          r11_1aErr,
          r11_1aZeroPins,
          r11_5InstErr,
          r11_5ModeErr,
          r11_5ZeroPins,
          r11_1bIsolated,
          r11_6PrecedenceOk,
          r11_7aErr,
          r11_7bErr,
          r11_7AliceNotAdopted,
          r11_8PracticeStillOpen,
          r11_8InputKept,
          r11_8ToastKept,
          r11_8InboxUpdatedBehindSheet,
          r11_8SheetStillOpenAfterClose,
          r11_8SheetFocusRestored,
          r11_8InvokerFocusRestored,
          r11_9AutoReconciled,
          r11_9SavePendingWithdrew,
          r11_10SaveWithdrewRealCard,
          r11_11ObsErr,
          r11_11NoOwnerAfterObs,
          r11_11RefreshErr,
          r11_12OwnerReconciled,
          r11_12UndoWithdrew,
        };
      })()`);
      expect(partB.r11_1aErr).toBe('shared-host-superseded');
      expect(partB.r11_1aZeroPins).toBe(true);
      expect(partB.r11_5InstErr).toBe('shared-host-superseded');
      expect(partB.r11_5ModeErr).toBe('shared-host-superseded');
      expect(partB.r11_5ZeroPins).toBe(true);
      expect(partB.r11_1bIsolated).toBe(true);
      expect(partB.r11_6PrecedenceOk).toBe(true);
      expect(partB.r11_7aErr).toBe('shared-host-superseded');
      expect(partB.r11_7bErr).toBe('shared-host-superseded');
      expect(partB.r11_7AliceNotAdopted).toBe(true);
      expect(partB.r11_8PracticeStillOpen).toBe(true);
      expect(partB.r11_8InputKept).toBe(true);
      expect(partB.r11_8ToastKept).toBe(true);
      expect(partB.r11_8InboxUpdatedBehindSheet).toBe(true);
      expect(partB.r11_8SheetStillOpenAfterClose).toBe(true);
      expect(partB.r11_8SheetFocusRestored).toBe(true);
      expect(partB.r11_8InvokerFocusRestored).toBe(true);
      expect(partB.r11_9AutoReconciled).toBe(true);
      expect(partB.r11_9SavePendingWithdrew).toBe(true);
      expect(partB.r11_10SaveWithdrewRealCard).toBe(true);
      expect(partB.r11_11ObsErr).toBe('stale-parent');
      expect(partB.r11_11NoOwnerAfterObs).toBe(true);
      expect(partB.r11_11RefreshErr).toBe('refresh-boom-11');
      expect(partB.r11_12OwnerReconciled).toBe(true);
      expect(partB.r11_12UndoWithdrew).toBe(true);

      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 180000);

  it('Round 12 final architectural closure: runtime immutable ownership & post-dispatch retraction & preview fence, strict lock/readOnly/async-storage/learner-mismatch journal guards, independent owner fields, unconditional locked reconcile, mismatched pending/racing-Add separation, final-lock refresh, and durable unsuspend receipt', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    try {
      await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__BUNKI_STUDY_BRIDGE__?.getBridge && window.__BUNKI_OPEN_ENTRY?.has('word', '会う')), null, {
        timeout: 20000,
      });

      const res = await page.evaluate(`(async () => {
        const ssr = await import('./shared-study-runtime.mjs');
        const ssa = await import('./study-engine-adapter.mjs');
        const ssc = await import('./shared-study-content.mjs');
        const sss = await import('./shared-study-storage.mjs');
        const ij = await import('./vendor/shared-study-engine/client/player/intent-journal.mjs');
        const { dayBounds, payloadHash } = await import('./vendor/shared-study-engine/client/engine.mjs');
        const { content } = await ssc.loadSharedContent();
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevHref = window.location.href;

        const initPermits = async ({ store }) => {
          const ts = Date.now();
          const ev = {
            v: 4, id: '@server:1', learner: store.scope.learner, install: '@server', dseq: 1, base: 0, ts,
            epoch: 0, policy: 'nsrs-policy-v1', type: 'permit-grant',
            data: { install: store.scope.installation, permitIds: Array.from({ length: 16 }, (_, i) => 'r12-p-' + (i + 1)), ...dayBounds(ts, 'Asia/Tokyo') },
          };
          await store.reconcile({ events: [{ seq: 1, rt: ts, authority: 'server', event: ev, bodyHash: payloadHash(ev) }], head: 1 });
        };

        // --- Part A: Runtime invariants (Codex #5, #6, #7, #8, #9 + Grok #1, #2) ---

        // R12-A1 (Codex #5): Memoized Host 2 cannot adopt Host 1's adapter, AND mutating Host 1's
        //         bindingSource.identity.learner invalidates Host 1's own memoized recovery!
        const dbA1 = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r12-a1-' + Date.now() });
        const mutBindA1 = {
          storage: dbA1,
          identity: { environment: 'test-r12-a1', learner: 'alice-a1', installation: 'inst-a1', generation: 'g1', mode: 'fresh' },
        };
        let memoA1 = null;
        const hostA1One = {
          withAdapter: async (cb) => {
            if (memoA1) return memoA1;
            memoA1 = await cb(mutBindA1);
            return memoA1;
          },
        };
        const hostA1Two = {
          withAdapter: async () => memoA1,
        };
        window.bunkiSharedStudyHost = hostA1One;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const a1Live = await ssr.sharedStudyRuntime();
        window.bunkiSharedStudyHost = hostA1Two;
        const r12_a1CrossHostErr = await ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        // Now delete learner on bindingSource and call Host 1 again -> MUST reject!
        window.bunkiSharedStudyHost = hostA1One;
        delete mutBindA1.identity.learner;
        const r12_a1MutatedSrcErr = await ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        a1Live.backend.dispose();

        // R12-A2 (Codex #6/#7): withAdapter fresh -> installation-exists -> open fallback -> first-sync fail
        //         MUST NOT hang a concurrent joiner on fresh and MUST allow clean retry!
        const dbA2 = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r12-a2-' + Date.now() });
        // Pre-seed store so 'fresh' throws installation-exists on attempt 1!
        const seedA2 = await ssa.createBunkiStudyAdapter({
          content,
          storage: dbA2,
          identity: { environment: 'test-r12-a2', learner: 'alice-a2', installation: 'inst-a2', mode: 'fresh' },
        });
        seedA2.backend.dispose();
        let a2Attempt = 0;
        const hostA2 = {
          withAdapter: async (cb) => {
            a2Attempt += 1;
            const myAttempt = a2Attempt;
            let ad;
            try {
              ad = await cb(Object.freeze({
                storage: dbA2,
                identity: Object.freeze({ environment: 'test-r12-a2', learner: 'alice-a2', installation: 'inst-a2', generation: 'g1', mode: 'fresh' }),
              }));
            } catch (e) {
              if (e?.message !== 'installation-exists') throw e;
              ad = await cb(Object.freeze({
                storage: dbA2,
                identity: Object.freeze({ environment: 'test-r12-a2', learner: 'alice-a2', installation: 'inst-a2', generation: 'g1', mode: 'open' }),
              }));
            }
            if (myAttempt === 1) {
              ad.backend.dispose();
              throw new Error('open-first-sync-failed');
            }
            return ad;
          },
        };
        window.bunkiSharedStudyHost = hostA2;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const [a2R1, a2R2] = await Promise.all([
          ssr.sharedStudyRuntime().then(() => 'ok', (e) => e?.message || 'err'),
          ssr.sharedStudyRuntime().then(() => 'ok', (e) => e?.message || 'err'),
        ]);
        const a2Retry = await ssr.sharedStudyRuntime();
        const r12_a2NoHangAndRetryOk =
          a2R1 === 'open-first-sync-failed' &&
          a2R2 !== 'pending' &&
          a2Retry?.identity?.learner === 'alice-a2' &&
          !ssr.isSharedAdapterDisposed(a2Retry, hostA2);
        a2Retry.backend.dispose();

        // R12-A3 (Codex #8 + Grok #1): Ready-event observer synchronously switching host to Bob
        //         RETRACTS Alice from global + publishedByHost and rejects 'shared-host-superseded'!
        const dbA3 = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r12-a3-' + Date.now() });
        const hostA3A = {
          storage: dbA3,
          identity: { environment: 'test-r12-a3', learner: 'alice-a3', installation: 'inst-a3', generation: 'g1', mode: 'fresh' },
        };
        const hostA3B = {
          identity: { environment: 'test-r12-a3', learner: 'bob-a3', installation: 'inst-a3b', generation: 'g2', mode: 'fresh' },
        };
        const swapOnReady = () => { window.bunkiSharedStudyHost = hostA3B; };
        window.addEventListener('bunki-shared-study-adapter-ready', swapOnReady, { once: true });
        window.bunkiSharedStudyHost = hostA3A;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        let r12_a3Err = null;
        try {
          await ssr.sharedStudyRuntime();
        } catch (e) {
          r12_a3Err = e?.message || 'err';
        } finally {
          window.removeEventListener('bunki-shared-study-adapter-ready', swapOnReady);
        }
        const r12_a3Retracted = window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === null;

        // R12-A4 (Codex #9): Preview mode clears & refuses stale ownerless Alice adapter at
        //         getBridge() AND live write, AND retracts preview adapter if ready observer disposes it!
        const alicePreviewStale = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r12-a4-' + Date.now() }),
          identity: { environment: 'prod-a4', learner: 'alice-a4', installation: 'inst-a4', mode: 'fresh' },
        });
        const brAliceStale = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(alicePreviewStale);
        window.history.replaceState(null, '', '/index.html?sharedStudy=preview');
        window.bunkiSharedStudyHost = null;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = alicePreviewStale;
        const brInPreview = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const r12_a4GlobalCleared = window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === null && brInPreview.adapter !== alicePreviewStale;
        const r12_a4WriteErr = await brAliceStale.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:プレビュー拒否' }).then(() => null, (e) => e?.message || 'err');
        // Ready-event observer disposing preview adapter retracts global & rejects!
        const disposePreviewOnReady = (ev) => { ev.detail?.adapter?.backend?.dispose?.(); };
        window.addEventListener('bunki-shared-study-adapter-ready', disposePreviewOnReady, { once: true });
        let r12_a4PreviewDisposeErr = null;
        try {
          await ssr.sharedStudyRuntime();
        } catch (e) {
          r12_a4PreviewDisposeErr = e?.message || 'err';
        } finally {
          window.removeEventListener('bunki-shared-study-adapter-ready', disposePreviewOnReady);
        }
        const r12_a4PreviewRetracted = window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === null;
        window.history.replaceState(null, '', prevHref);
        alicePreviewStale.backend.dispose();

        // --- Part B: Journal backing / lock / readOnly / async storage / learner mismatch (Codex #1-#4) ---
        const baseB = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r12-b-' + Date.now() }),
          identity: { environment: 'test-r12-b', learner: 'test-alice-r12-b', installation: 'inst-r12-b', mode: 'fresh' },
          initialize: initPermits,
        });
        const origMutB = baseB.backend.mutate.bind(baseB.backend);
        const origCreateB = baseB.backend.createManualCard.bind(baseB.backend);
        const origRefreshB = baseB.backend.refresh.bind(baseB.backend);

        // R12-B1 (Codex #2): localStorage journal MUST reject 'intent-journal-lock-required' when
        //         navigator.locks is unavailable (ZERO writes!).
        const jKeyLock = 'bunki-shared-study:intent-journal:v1:test-r12-lock:' + Date.now();
        window.localStorage.removeItem(jKeyLock);
        const jLock = ij.createLocalIntentJournal({ storage: window.localStorage, storageKey: jKeyLock, learner: 'test-alice-r12-b', installId: 'inst-r12-b' });
        const brLock = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({ ...baseB, intentJournal: jLock, intentStorage: window.localStorage });
        await brLock.reconcilePendingWithdrawals();
        const locksDesc = Object.getOwnPropertyDescriptor(Navigator.prototype, 'locks') || Object.getOwnPropertyDescriptor(navigator, 'locks');
        let r12_b1LockErr = null;
        try {
          Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true });
          await brLock.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:無錠禁止' });
        } catch (e) {
          r12_b1LockErr = e?.message || 'err';
        } finally {
          if (locksDesc) Object.defineProperty(navigator, 'locks', locksDesc);
          else delete navigator.locks;
        }
        const r12_b1ZeroWritten = window.localStorage.getItem(jKeyLock) === null;
        jLock.dispose();

        // R12-B2 (Codex #4): Read-only / quarantined journal rejects BEFORE any writer or backend side effect!
        const jKeyRo = 'bunki-shared-study:intent-journal:v1:test-r12-ro:' + Date.now();
        window.localStorage.setItem(jKeyRo, '{corrupt-json!!!');
        const jRo = ij.createLocalIntentJournal({ storage: window.localStorage, storageKey: jKeyRo, learner: 'test-alice-r12-b', installId: 'inst-r12-b' });
        const brRo = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({ ...baseB, intentJournal: jRo, intentStorage: window.localStorage });
        const r12_b2ReadOnlyErr = await brRo.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:破損拒否' }).then(() => null, (e) => e?.message || 'err');
        const r12_b2DiskUntouched = window.localStorage.getItem(jKeyRo) === '{corrupt-json!!!';
        jRo.dispose();
        window.localStorage.removeItem(jKeyRo);

        // R12-B3 (Codex #3): Custom storage with async rejected setItem propagates rejection inside lock!
        const asyncMap = new Map();
        const asyncStore = {
          getItem: (k) => asyncMap.get(k) ?? null,
          setItem: () => Promise.reject(new Error('async-setitem-boom-12')),
          removeItem: (k) => { asyncMap.delete(k); },
        };
        const jAsync = ij.createLocalIntentJournal({ storage: asyncStore, storageKey: 'async-k-12', learner: 'test-alice-r12-b', installId: 'inst-r12-b' });
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(jAsync, { storage: asyncStore, learner: 'test-alice-r12-b', storageKey: 'async-k-12' });
        const brAsync = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({ ...baseB, intentJournal: jAsync });
        const r12_b3AsyncErr = await brAsync.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:非同期拒否' }).then(() => null, (e) => e?.message || 'err');
        jAsync.dispose();

        // R12-B4 (Codex #1): Foreign-learner disk envelope under same localStorage key rejects
        //         'intent-journal-learner-mismatch' WITHOUT overwriting Bob's bytes!
        const jKeyFor = 'bunki-shared-study:intent-journal:v1:test-r12-foreign:' + Date.now();
        const bobForeignRaw = JSON.stringify({ format: 'nsrs-intent-journal/v1', learner: 'bob-foreign', entries: [], drafts: [] });
        window.localStorage.setItem(jKeyFor, bobForeignRaw);
        const jAliceFor = ij.createLocalIntentJournal({ storage: null, storageKey: jKeyFor, learner: 'test-alice-r12-b', installId: 'inst-r12-b' });
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(jAliceFor, { storage: window.localStorage, learner: 'test-alice-r12-b', storageKey: jKeyFor });
        const brAliceFor = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({ ...baseB, intentJournal: jAliceFor });
        const r12_b4MismatchErr = await brAliceFor.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:異学習者拒否' }).then(() => null, (e) => e?.message || 'err');
        const r12_b4BobUntouched = window.localStorage.getItem(jKeyFor) === bobForeignRaw;
        jAliceFor.dispose();
        window.localStorage.removeItem(jKeyFor);

        // --- Part C: Ownership & Concurrency Guards (Codex #10-#15) ---

        // R12-C1 (Codex #10): Deleting host.identity.installation while host.pairingId stays set
        //         MUST reject locked write with 'shared-host-superseded' (zero aliasing!).
        const jKeyC1 = 'bunki-shared-study:intent-journal:v1:test-r12-c1:' + Date.now();
        window.localStorage.removeItem(jKeyC1);
        const jC1 = ij.createLocalIntentJournal({ storage: window.localStorage, storageKey: jKeyC1, learner: 'test-alice-r12-b', installId: 'inst-r12-b' });
        const hostC1 = {
          pairingId: 'inst-r12-b',
          generation: 'G1-c1',
          identity: { environment: 'test-r12-b', learner: 'test-alice-r12-b', installation: 'inst-r12-b', generation: 'G1-c1', mode: 'fresh' },
        };
        const adC1 = { ...baseB, intentJournal: jC1, intentStorage: window.localStorage, generation: 'G1-c1' };
        window.bunkiSharedStudyHost = hostC1;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adC1, hostC1);
        const brC1 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        await brC1.reconcilePendingWithdrawals();
        delete hostC1.identity.installation; // hostC1.pairingId is STILL 'inst-r12-b'!
        const r12_c1NoAliasErr = await brC1.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:別名遮蔽禁止' }).then(() => null, (e) => e?.message || 'err');
        const r12_c1ZeroPins = jC1.readEntries().length === 0;
        jC1.dispose();
        window.localStorage.removeItem(jKeyC1);

        // R12-C2 (Codex #11): Unconditional locked reconcile discovers pending withdrawal written by
        //         Tab 2 to localStorage even when Tab 1 (eventTarget: null) has EMPTY in-memory drafts!
        const jKeyC2 = 'bunki-shared-study:intent-journal:v1:test-r12-c2:' + Date.now();
        window.localStorage.removeItem(jKeyC2);
        const jC2Tab1 = ij.createLocalIntentJournal({ storage: window.localStorage, storageKey: jKeyC2, eventTarget: null, learner: 'test-alice-r12-b', installId: 'inst-c2-t1' });
        const jC2Tab2 = ij.createLocalIntentJournal({ storage: window.localStorage, storageKey: jKeyC2, eventTarget: null, learner: 'test-alice-r12-b', installId: 'inst-c2-t2' });
        const cardC2 = await origCreateB({ word: '無条件回収語', reading: 'むじょうけんかいしゅうご', meaning: 'uncond', example: '文', note: '' });
        const reqC2 = await jC2Tab2.appendAsync('card-request', { surface: '無条件回収語', reading: 'むじょうけんかいしゅうご', contextSentence: '文' });
        const dC2 = 'draft:' + reqC2.cmdId;
        await jC2Tab2.appendAsync('draft-confirm', { draftId: dC2, disposition: 'discard' });
        await jC2Tab2.updateDraftAsync(dC2, {
          draftId: dC2, requestCmdId: reqC2.cmdId, word: '無条件回収語', surface: '無条件回収語', reading: 'むじょうけんかいしゅうご',
          taskKey: cardC2.taskKey, backendIntroducedEligibility: true, backendPendingWithdrawTaskKey: cardC2.taskKey, status: 'ready',
        });
        const r12_c2Tab1MemWasEmpty = jC2Tab1.readDrafts().length === 0;
        window.bunkiSharedStudyHost = null;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter({ ...baseB, intentJournal: jC2Tab1, intentStorage: window.localStorage }, null);
        const brC2 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        await brC2.reconcilePendingWithdrawals();
        await origRefreshB();
        const r12_c2WithdrewFromDisk =
          r12_c2Tab1MemWasEmpty &&
          !baseB.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === cardC2.taskKey) &&
          jC2Tab1.readDrafts().find((d) => d.draftId === dC2)?.backendPendingWithdrawTaskKey == null;
        jC2Tab1.dispose();
        jC2Tab2.dispose();
        window.localStorage.removeItem(jKeyC2);

        // R12-C3 (Codex #12): Draft actively confirmed for task B with pending withdrawal for task A (A !== B)
        //         MUST withdraw A explicitly and preserve B's queue eligibility & confirmCmdId ownership!
        const jKeyC3 = 'bunki-shared-study:intent-journal:v1:test-r12-c3:' + Date.now();
        window.localStorage.removeItem(jKeyC3);
        const jC3 = ij.createLocalIntentJournal({ storage: window.localStorage, storageKey: jKeyC3, learner: 'test-alice-r12-b', installId: 'inst-c3' });
        const cardA3 = await origCreateB({ word: '回収対象A語', reading: 'かいしゅうたいしょうえーご', meaning: 'cardA', example: '文A', note: '' });
        const cardB3 = await origCreateB({ word: '保持対象B語', reading: 'ほじたいしょうびーご', meaning: 'cardB', example: '文B', note: '' });
        const reqC3 = await jC3.appendAsync('card-request', { surface: '保持対象B語', reading: 'ほじたいしょうびーご', contextSentence: '文B' });
        const dC3 = 'draft:' + reqC3.cmdId;
        const confB3 = await jC3.appendAsync('draft-confirm', { draftId: dC3, disposition: 'add-to-study', taskKey: cardB3.taskKey });
        await jC3.updateDraftAsync(dC3, {
          draftId: dC3, requestCmdId: reqC3.cmdId, word: '保持対象B語', surface: '保持対象B語', reading: 'ほじたいしょうびーご',
          taskKey: cardB3.taskKey, backendIntroducedEligibility: true, backendEligibleByConfirmCmdId: confB3.cmdId,
          backendPendingWithdrawTaskKey: cardA3.taskKey, status: 'ready',
        });
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const brC3 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({ ...baseB, intentJournal: jC3, intentStorage: window.localStorage });
        await brC3.reconcilePendingWithdrawals();
        await origRefreshB();
        const dC3After = jC3.readDrafts().find((d) => d.draftId === dC3);
        const r12_c3WithdrewAKeptB =
          !baseB.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === cardA3.taskKey) &&
          baseB.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === cardB3.taskKey) &&
          dC3After?.backendPendingWithdrawTaskKey == null &&
          dC3After?.backendIntroducedEligibility === true &&
          dC3After?.backendEligibleByConfirmCmdId === confB3.cmdId;

        // R12-C4 (Codex #13): Final-lock backend.refresh() error propagates cleanly on Save/Discard/Undo!
        let failRefresh13 = false;
        const adC4 = {
          ...baseB,
          intentJournal: jC3,
          intentStorage: window.localStorage,
          backend: {
            ...baseB.backend,
            refresh: async () => {
              if (failRefresh13) {
                failRefresh13 = false;
                throw new Error('final-lock-refresh-boom');
              }
              return origRefreshB();
            },
          },
        };
        const brC4 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(adC4);
        await brC4.reconcilePendingWithdrawals();
        failRefresh13 = true;
        const r12_c4UndoRefreshErr = await brC4.dispatchIntentAction({ type: 'undo', targetCmdId: confB3.cmdId }).then(() => null, (e) => e?.message || 'err');

        // R12-C5 (Codex #14): Durable unsuspend verification receipt survives post-unsuspend refresh
        //         failure -> retry verifies head === pendingUnsuspendEventId -> grants ownership -> Undo withdraws!
        const cardC5 = await origCreateB({ word: '領収再開語', reading: 'りょうしゅうさいかいご', meaning: 'receipt', example: '文', note: '' });
        await origMutB('suspend', cardC5.taskKey, { on: true });
        await origRefreshB();
        const reqC5 = await jC3.appendAsync('card-request', { surface: '領収再開語', reading: 'りょうしゅうさいかいご', contextSentence: '文' });
        const dC5 = 'draft:' + reqC5.cmdId;
        await jC3.updateDraftAsync(dC5, {
          draftId: dC5, requestCmdId: reqC5.cmdId, word: '領収再開語', surface: '領収再開語', reading: 'りょうしゅうさいかいご',
          taskKey: cardC5.taskKey, status: 'ready',
        });
        let seenUnsuspendC5 = false;
        let failPostUnsuspendRefreshC5 = true;
        const adC5 = {
          ...baseB,
          intentJournal: jC3,
          intentStorage: window.localStorage,
          backend: {
            ...baseB.backend,
            mutate: async (t, tk, data) => {
              const out = await origMutB(t, tk, data);
              if (t === 'suspend' && tk === cardC5.taskKey && data?.on === false) seenUnsuspendC5 = true;
              return out;
            },
            refresh: async () => {
              if (seenUnsuspendC5 && failPostUnsuspendRefreshC5) {
                failPostUnsuspendRefreshC5 = false;
                throw new Error('post-unsuspend-refresh-boom');
              }
              return origRefreshB();
            },
          },
        };
        const brC5 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(adC5);
        await brC5.reconcilePendingWithdrawals();
        const r12_c5FirstErr = await brC5.dispatchIntentAction({ type: 'draft-confirm', draftId: dC5, disposition: 'add-to-study' }).then(() => null, (e) => e?.message || 'err');
        const receiptPersistedC5 = Boolean(
          jC3.readDrafts().find((d) => d.draftId === dC5)?.pendingUnsuspendEventId &&
            jC3.readDrafts().find((d) => d.draftId === dC5)?.pendingUnsuspendTaskKey === cardC5.taskKey,
        );
        const c5Retry = await brC5.dispatchIntentAction({ type: 'draft-confirm', draftId: dC5, disposition: 'add-to-study' });
        const dC5AfterRetry = jC3.readDrafts().find((d) => d.draftId === dC5);
        const r12_c5RetryOwned =
          receiptPersistedC5 &&
          dC5AfterRetry?.backendIntroducedEligibility === true &&
          dC5AfterRetry?.backendEligibleByConfirmCmdId === c5Retry.cmdId &&
          dC5AfterRetry?.pendingUnsuspendEventId == null;
        await brC5.dispatchIntentAction({ type: 'undo', targetCmdId: c5Retry.cmdId });
        await origRefreshB();
        const r12_c5UndoWithdrew = !baseB.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === cardC5.taskKey);

        // R12-C6 (Codex #15): Racing Adds creating DIFFERENT cards (A !== B): Add A creates A while
        //         Add B commits existing card B -> Add A NEVER claims ownership of B, withdraws A
        //         (or records backendPendingWithdrawTaskKey: A if withdraw fails once) -> B stays intact!
        const cardB6 = await origCreateB({ word: '別カードB語', reading: 'べつかーどびーご', meaning: 'existingB', example: '文B', note: '' });
        const reqC6 = await jC3.appendAsync('card-request', { surface: '別カードA語', reading: 'べつかーどえーご', contextSentence: '文A' });
        const dC6 = 'draft:' + reqC6.cmdId;
        await jC3.updateDraftAsync(dC6, {
          draftId: dC6, requestCmdId: reqC6.cmdId, word: '別カードA語', surface: '別カードA語', reading: 'べつかーどえーご',
          meaning: 'newA', sentenceJa: '文A', status: 'ready',
        });
        let createdTkA6 = null;
        let pauseCreateA6 = true;
        let createA6Reached;
        const createA6ReachedP = new Promise((r) => { createA6Reached = r; });
        let releaseCreateA6;
        let failWithdrawA6Once = true;
        const adC6A = {
          ...baseB,
          intentJournal: jC3,
          intentStorage: window.localStorage,
          backend: {
            ...baseB.backend,
            createManualCard: async (opts) => {
              const out = await origCreateB(opts);
              createdTkA6 = out.taskKey;
              if (pauseCreateA6) {
                pauseCreateA6 = false;
                createA6Reached();
                await new Promise((r) => { releaseCreateA6 = r; });
              }
              return out;
            },
            mutate: async (t, tk, data) => {
              if (failWithdrawA6Once && t === 'suspend' && tk === createdTkA6 && data?.on === true) {
                failWithdrawA6Once = false;
                throw new Error('withdraw-A-transient-fail');
              }
              return origMutB(t, tk, data);
            },
          },
        };
        const jC6B = ij.createLocalIntentJournal({ storage: window.localStorage, storageKey: jKeyC3, learner: 'test-alice-r12-b', installId: 'inst-c6-b' });
        const brC6A = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(adC6A);
        const brC6B = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({ ...baseB, intentJournal: jC6B, intentStorage: window.localStorage });
        await brC6A.reconcilePendingWithdrawals();
        await brC6B.reconcilePendingWithdrawals();
        const pAddA6 = brC6A.dispatchIntentAction({ type: 'draft-confirm', draftId: dC6, disposition: 'add-to-study' }).then(() => null, (e) => e?.message || 'err');
        await createA6ReachedP;
        // Tab B commits dC6 with DIFFERENT existing card B6 while Tab A is paused after creating A6!
        await jC6B.appendAsync('draft-confirm', { draftId: dC6, disposition: 'add-to-study', taskKey: cardB6.taskKey });
        releaseCreateA6();
        const r12_c6MismatchErr = await pAddA6;
        const dC6Mid = jC3.readDrafts().find((d) => d.draftId === dC6);
        const r12_c6PendingARecordedBNotClaimed =
          Boolean(createdTkA6 && createdTkA6 !== cardB6.taskKey) &&
          dC6Mid?.backendPendingWithdrawTaskKey === createdTkA6 &&
          dC6Mid?.backendIntroducedEligibility !== true;
        // Now auto-reconcile withdraws A6 while leaving B6 queued & intact!
        await brC6B.reconcilePendingWithdrawals();
        await origRefreshB();
        const r12_c6ReconciledAKeptB =
          !baseB.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === createdTkA6) &&
          baseB.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === cardB6.taskKey) &&
          jC3.readDrafts().find((d) => d.draftId === dC6)?.backendPendingWithdrawTaskKey == null;
        jC6B.dispose();

        jC3.dispose();
        baseB.backend.dispose();
        window.localStorage.removeItem(jKeyC3);
        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;

        return {
          r12_a1CrossHostErr,
          r12_a1MutatedSrcErr,
          r12_a2NoHangAndRetryOk,
          r12_a3Err,
          r12_a3Retracted,
          r12_a4GlobalCleared,
          r12_a4WriteErr,
          r12_a4PreviewDisposeErr,
          r12_a4PreviewRetracted,
          r12_b1LockErr,
          r12_b1ZeroWritten,
          r12_b2ReadOnlyErr,
          r12_b2DiskUntouched,
          r12_b3AsyncErr,
          r12_b4MismatchErr,
          r12_b4BobUntouched,
          r12_c1NoAliasErr,
          r12_c1ZeroPins,
          r12_c2WithdrewFromDisk,
          r12_c3WithdrewAKeptB,
          r12_c4UndoRefreshErr,
          r12_c5FirstErr,
          r12_c5RetryOwned,
          r12_c5UndoWithdrew,
          r12_c6MismatchErr,
          r12_c6PendingARecordedBNotClaimed,
          r12_c6ReconciledAKeptB,
        };
      })()`);

      expect(res.r12_a1CrossHostErr).toBe('shared-host-superseded');
      expect(res.r12_a1MutatedSrcErr).toBe('shared-host-superseded');
      expect(res.r12_a2NoHangAndRetryOk).toBe(true);
      expect(res.r12_a3Err).toBe('shared-host-superseded');
      expect(res.r12_a3Retracted).toBe(true);
      expect(res.r12_a4GlobalCleared).toBe(true);
      expect(res.r12_a4WriteErr).toBe('shared-host-superseded');
      expect(res.r12_a4PreviewDisposeErr).toBe('shared-host-superseded');
      expect(res.r12_a4PreviewRetracted).toBe(true);
      expect(res.r12_b1LockErr).toBe('intent-journal-lock-required');
      expect(res.r12_b1ZeroWritten).toBe(true);
      expect(res.r12_b2ReadOnlyErr).toBeTruthy();
      expect(res.r12_b2DiskUntouched).toBe(true);
      expect(res.r12_b3AsyncErr).toBe('async-setitem-boom-12');
      expect(res.r12_b4MismatchErr).toBe('intent-journal-learner-mismatch');
      expect(res.r12_b4BobUntouched).toBe(true);
      expect(res.r12_c1NoAliasErr).toBe('shared-host-superseded');
      expect(res.r12_c1ZeroPins).toBe(true);
      expect(res.r12_c2WithdrewFromDisk).toBe(true);
      expect(res.r12_c3WithdrewAKeptB).toBe(true);
      expect(res.r12_c4UndoRefreshErr).toBe('final-lock-refresh-boom');
      expect(res.r12_c5FirstErr).toBe('post-unsuspend-refresh-boom');
      expect(res.r12_c5RetryOwned).toBe(true);
      expect(res.r12_c5UndoWithdrew).toBe(true);
      expect(res.r12_c6MismatchErr).toBe('withdraw-A-transient-fail');
      expect(res.r12_c6PendingARecordedBNotClaimed).toBe(true);
      expect(res.r12_c6ReconciledAKeptB).toBe(true);

      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 180000);

  it('Round 13 final seal: scoped commit/storage isolation, strict verified backing & mutable-wrapper locks, guarded dismiss/draft-gen, runtime retraction & Corridor ownership validation, memoized joiner coalescing, preview lock-exit fence, preserved first-adoption snapshot, A!=B pending preservation, lock-first refresh, pendingCreatedTaskKey recovery, refresh-failure withdraw compensation, unsuspend-receipt guard/adopt, and creator live-suspension check', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    try {
      await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__BUNKI_STUDY_BRIDGE__?.registerIntentJournalBacking), null, {
        timeout: 20000,
      });

      const res = await page.evaluate(`(async () => {
        const ssr = await import('./shared-study-runtime.mjs');
        const ssa = await import('./study-engine-adapter.mjs');
        const ssc = await import('./shared-study-content.mjs');
        const sss = await import('./shared-study-storage.mjs');
        const eng = await import('./vendor/shared-study-engine/client/engine.mjs');
        const ij = await import('./vendor/shared-study-engine/client/player/intent-journal.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevLoader = window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__;
        const { content } = await ssc.loadSharedContent();
        const t0 = Date.now();
        const initPermits = async ({ store }) => {
          const ev = {
            v: 4, id: '@server:1', learner: store.scope.learner, install: '@server', dseq: 1, base: 0,
            ts: t0, epoch: 0, policy: 'nsrs-policy-v1', type: 'permit-grant',
            data: { install: store.scope.installation, permitIds: ['p1','p2','p3','p4','p5','p6','p7','p8','p9','p10'], ...eng.dayBounds(t0, 'Asia/Tokyo') },
          };
          await store.reconcile({ events: [{ seq: 1, rt: t0, authority: 'server', event: ev, bodyHash: eng.payloadHash(ev) }], head: 1 });
        };

        const baseR13 = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r13-base-' + Date.now() }),
          identity: { environment: 'test-r13', learner: 'test-alice-r13', installation: 'inst-r13', mode: 'fresh' },
          initialize: initPermits,
        });

        // R13-1 (Codex #1): Commit notifications & native storage events are strictly scoped to
        //       (backingStore, storageKey, learner) — zero cross-learner read OR overwrite!
        const sharedKey1 = 'bunki-shared-study-r13-1-shared-' + Date.now();
        window.localStorage.removeItem(sharedKey1);
        const aliceCustomMap1 = new Map();
        const aliceCustomStore1 = {
          getItem: (k) => aliceCustomMap1.get(k) ?? null,
          setItem: (k, v) => { aliceCustomMap1.set(k, String(v)); },
        };
        const aliceCustomJ1 = ij.createLocalIntentJournal({
          storage: aliceCustomStore1, storageKey: sharedKey1, learner: 'alice-r13-1', installId: 'inst-a1',
        });
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(aliceCustomJ1, {
          storage: aliceCustomStore1, learner: 'alice-r13-1', storageKey: sharedKey1,
        });
        const bobLSJ1 = ij.createLocalIntentJournal({
          storage: window.localStorage, storageKey: sharedKey1, learner: 'bob-r13-1', installId: 'inst-b1',
        });
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(bobLSJ1, {
          storage: window.localStorage, learner: 'bob-r13-1', storageKey: sharedKey1,
        });
        window.bunkiSharedStudyHost = null;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const bobBr1 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({
          ...baseR13,
          identity: { environment: 'test-r13', learner: 'bob-r13-1', installation: 'inst-b1', mode: 'fresh' },
          intentJournal: bobLSJ1,
        });
        await bobBr1.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:ボブ秘密ピン' });
        const r13_1aAliceCustomSawZeroBob =
          aliceCustomJ1.readEntries().length === 0 &&
          bobLSJ1.readProjection().pinnedTaskKeys.includes('word:ボブ秘密ピン');

        // (1b) Two localStorage journals created by createBunkiStudyAdapter with different learners:
        //      synthetic native StorageEvent with Bob's envelope MUST NOT be absorbed OR overwritten by Alice!
        const aliceAdapter1b = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r13-1b-a-' + Date.now() }),
          identity: { environment: 'test-r13-1b', learner: 'test-alice-1b', installation: 'inst-a1b', mode: 'fresh' },
        });
        const aliceKey1b = aliceAdapter1b.intentJournal.storageKey;
        const bobEnvelopeOnAliceKey = JSON.stringify({
          version: 1,
          learner: 'test-bob-1b',
          entries: [{ format: 'nsrs-intent-journal/v1', cmdId: 'bob-ev-1', learner: 'test-bob-1b', installId: 'inst-b1b', type: 'queue-pin', data: { taskKey: 'word:ボブ専用' }, createdAt: t0, durability: 'pending', serverSeq: null }],
          drafts: [],
          lastPulledSeq: 0,
        });
        window.localStorage.setItem(aliceKey1b, bobEnvelopeOnAliceKey);
        window.dispatchEvent(new StorageEvent('storage', { key: aliceKey1b, newValue: bobEnvelopeOnAliceKey, storageArea: window.localStorage }));
        await new Promise((r) => setTimeout(r, 25));
        const r13_1bAliceIgnoredBobAndDidNotOverwrite =
          aliceAdapter1b.intentJournal.readEntries().length === 0 &&
          window.localStorage.getItem(aliceKey1b) === bobEnvelopeOnAliceKey;
        window.localStorage.removeItem(aliceKey1b);
        window.localStorage.removeItem(sharedKey1);
        aliceAdapter1b.backend.dispose();
        aliceCustomJ1.dispose();
        bobLSJ1.dispose();

        // R13-2 (Codex #2): Unverified injected localStorage journal without intentStorage rejects
        //       BEFORE commit; mutable wrapper WITH explicit backing enforces Web Locks AND reads
        //       fresh disk snapshot during lifecycle reconcilePendingWithdrawals!
        const key2a = 'bunki-shared-study-r13-2a-' + Date.now();
        window.localStorage.removeItem(key2a);
        const unverifiedLSJ = ij.createLocalIntentJournal({ storage: window.localStorage, storageKey: key2a, learner: 'test-alice-r13', installId: 'inst-2a' });
        const adUnverified = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r13-2a-' + Date.now() }),
          identity: { environment: 'test-r13', learner: 'test-alice-r13', installation: 'inst-2a', mode: 'fresh' },
          intentJournal: unverifiedLSJ,
        });
        const brUnverified = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(adUnverified);
        const origLocksDesc = Object.getOwnPropertyDescriptor(Navigator.prototype, 'locks') || Object.getOwnPropertyDescriptor(navigator, 'locks');
        let r13_2aUnverifiedErr = null;
        try {
          Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true });
          r13_2aUnverifiedErr = await brUnverified.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:未検証' }).then(() => null, (e) => e?.message || 'err');
        } finally {
          if (origLocksDesc) Object.defineProperty(navigator, 'locks', origLocksDesc);
        }
        const r13_2aUnverifiedZeroWrites = unverifiedLSJ.readEntries().length === 0 && window.localStorage.getItem(key2a) === null;
        adUnverified.backend.dispose();
        unverifiedLSJ.dispose();

        // (2b) Mutable wrapper WITH explicit backing: rejects without locks AND reconciles Tab 2 disk pending withdrawal!
        const key2b = 'bunki-shared-study-r13-2b-' + Date.now();
        window.localStorage.removeItem(key2b);
        const baseJ2b = ij.createLocalIntentJournal({ storage: window.localStorage, storageKey: key2b, eventTarget: null, learner: 'test-alice-r13', installId: 'inst-2b1' });
        const mutableWrap2b = { ...baseJ2b };
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(mutableWrap2b, {
          storage: window.localStorage, learner: 'test-alice-r13', storageKey: key2b,
        });
        const brWrap2b = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({ ...baseR13, intentJournal: mutableWrap2b });
        let r13_2bMutableNoLockErr = null;
        try {
          Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true });
          r13_2bMutableNoLockErr = await brWrap2b.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:ラッパーロック' }).then(() => null, (e) => e?.message || 'err');
        } finally {
          if (origLocksDesc) Object.defineProperty(navigator, 'locks', origLocksDesc);
        }
        const card2b = await baseR13.backend.createManualCard({ word: 'ラッパー回収語', reading: 'らっぱーかいしゅうご', meaning: 'wrap rec', example: '文', note: '' });
        const tab2J2b = ij.createLocalIntentJournal({ storage: window.localStorage, storageKey: key2b, eventTarget: null, learner: 'test-alice-r13', installId: 'inst-2b2' });
        await tab2J2b.updateDraftAsync('draft:wrap-2b', {
          draftId: 'draft:wrap-2b', word: 'ラッパー回収語', surface: 'ラッパー回収語', reading: 'らっぱーかいしゅうご',
          taskKey: card2b.taskKey, backendIntroducedEligibility: true, backendPendingWithdrawTaskKey: card2b.taskKey, status: 'ready',
        });
        await tab2J2b.appendAsync('draft-confirm', { draftId: 'draft:wrap-2b', disposition: 'discard' });
        const rec2b = await brWrap2b.reconcilePendingWithdrawals();
        await baseR13.backend.refresh();
        const r13_2bMutableReconciled =
          rec2b.reconciled === 1 &&
          !baseR13.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === card2b.taskKey);
        tab2J2b.dispose();
        baseJ2b.dispose();
        window.localStorage.removeItem(key2b);

        // R13-3 (Codex #3): dismissHistoricalPreview AND generated-draft updates go through guarded tx (require locks)!
        const key3 = 'bunki-shared-study-r13-3-' + Date.now();
        window.localStorage.removeItem(key3);
        const j3 = ij.createLocalIntentJournal({ storage: window.localStorage, storageKey: key3, eventTarget: null, learner: 'test-alice-r13', installId: 'inst-3' });
        let gen3Calls = 0;
        const br3 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({
          ...baseR13,
          intentJournal: j3,
          intentStorage: window.localStorage,
          requestCardDraft: async () => { gen3Calls += 1; return { status: 'ready', meaning: 'should-not-run' }; },
        });
        let r13_3DismissNoLockErr = null;
        try {
          Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true });
          r13_3DismissNoLockErr = await br3.dismissHistoricalPreview(['歴史テスト語']).then(() => null, (e) => e?.message || 'err');
        } finally {
          if (origLocksDesc) Object.defineProperty(navigator, 'locks', origLocksDesc);
        }
        const r13_3DismissNotPersistedWhenLocked = !j3.isHistoricalPreviewDismissed();
        await br3.dismissHistoricalPreview(['歴史テスト語']);
        const r13_3DismissPersistedWithLock = j3.isHistoricalPreviewDismissed() && j3.readDismissedHistoricalKeys().includes('歴史テスト語');
        // Card-request succeeds WITH locks, then immediately remove locks BEFORE microtask draft job writes pending!
        await br3.dispatchIntentAction({ type: 'card-request', surface: '生成ロック語', reading: 'せいせいろっくご', contextSentence: '文', generateDraft: true });
        try {
          Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true });
          await new Promise((r) => setTimeout(r, 35));
        } finally {
          if (origLocksDesc) Object.defineProperty(navigator, 'locks', origLocksDesc);
        }
        const r13_3DraftGenBlockedWithoutLocks = j3.readDrafts().length === 0 && gen3Calls === 0;
        j3.dispose();
        window.localStorage.removeItem(key3);

        // R13-4 (Codex #4): Deleting callback bindingSource.identity.learner causes sharedStudyRuntime()
        //       to retract global AND Corridor warmup/getBridge/write reject against runtime adapterOwnership!
        const src4 = {
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r13-4-' + Date.now() }),
          identity: { environment: 'test-r13-4', learner: 'alice-r13-4', installation: 'inst-4', mode: 'fresh' },
        };
        let memo4 = null;
        const host4 = {
          withAdapter: async (cb) => {
            if (memo4) return memo4;
            memo4 = await cb(src4);
            return memo4;
          },
        };
        window.bunkiSharedStudyHost = host4;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = undefined;
        const pub4 = await ssr.sharedStudyRuntime();
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(pub4, host4);
        const br4BeforeMut = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        delete src4.identity.learner;
        // Before even calling sharedStudyRuntime() again, Corridor write & getBridge MUST refuse mutated ownership!
        const r13_4CorridorWriteErr = await br4BeforeMut.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:変異拒否' }).then(() => null, (e) => e?.message || 'err');
        // Restore global manually to verify sharedStudyRuntime() itself ALSO retracts global on rejection!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = pub4;
        const r13_4RuntimeErr = await ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        const r13_4GlobalRetracted = window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === null;
        pub4.backend.dispose();

        // R13-5 (Codex #5): Memoized callback-skipped joiner awaits active owner in onReady BEFORE
        //       caching or calling onReady a 2nd time; owner rejection rejects BOTH with onReadyCalls === 1!
        const src5 = {
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r13-5-' + Date.now() }),
          identity: { environment: 'test-r13-5', learner: 'alice-r13-5', installation: 'inst-5', mode: 'fresh' },
        };
        let memo5 = null;
        let onReadyCalls5 = 0;
        let releaseOnReady5;
        let enteredOnReady5;
        const enteredOnReady5P = new Promise((r) => { enteredOnReady5 = r; });
        const host5 = {
          withAdapter: async (cb) => {
            if (memo5) return memo5;
            memo5 = await cb(src5);
            return memo5;
          },
          onReady: async () => {
            onReadyCalls5 += 1;
            enteredOnReady5();
            await new Promise((_res, rej) => { releaseOnReady5 = () => rej(new Error('memo-owner-fail')); });
          },
        };
        window.bunkiSharedStudyHost = host5;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const owner5P = ssr.sharedStudyRuntime();
        await enteredOnReady5P;
        let joinerSettledEarly5 = false;
        const joiner5P = ssr.sharedStudyRuntime().then(
          (v) => { joinerSettledEarly5 = true; return { ok: true, v }; },
          (e) => ({ ok: false, err: e?.message || 'err' }),
        );
        await new Promise((r) => setTimeout(r, 25));
        const r13_5JoinerWaited = !joinerSettledEarly5 && onReadyCalls5 === 1;
        releaseOnReady5();
        const owner5Err = await owner5P.then(() => null, (e) => e?.message || 'err');
        const joiner5Res = await joiner5P;
        const r13_5BothRejectedSingleOnReady =
          r13_5JoinerWaited &&
          onReadyCalls5 === 1 &&
          owner5Err === 'memo-owner-fail' &&
          joiner5Res.ok === false &&
          joiner5Res.err === 'memo-owner-fail';
        memo5?.backend?.dispose();

        // R13-6 (Codex #6): Preview mode ready-observer queueing disposal + concurrent call during
        //       dispatchEvent -> BOTH owner & concurrent caller reject and global is retracted!
        const origUrl6 = window.location.href;
        window.bunkiSharedStudyHost = null;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.history.replaceState(null, '', '/index.html?sharedStudy=preview');
        let concurrentPreviewP = null;
        const onPreviewReady6 = (ev) => {
          const ad = ev?.detail?.adapter;
          Promise.resolve().then(() => ad?.backend?.dispose?.());
          concurrentPreviewP = ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        };
        window.addEventListener('bunki-shared-study-adapter-ready', onPreviewReady6, { once: true });
        let r13_6OwnerErr = null;
        let r13_6ConcurrentErr = null;
        let r13_6GlobalCleared = false;
        try {
          r13_6OwnerErr = await ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
          r13_6ConcurrentErr = concurrentPreviewP ? await concurrentPreviewP : 'no-concurrent-call';
          r13_6GlobalCleared = window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === null;
        } finally {
          window.removeEventListener('bunki-shared-study-adapter-ready', onPreviewReady6);
          window.history.replaceState(null, '', origUrl6);
        }

        // R13-8 (Codex #7): Repeated adoptSharedStudyAdapter preserves FIRST adoption snapshot!
        const host8 = {
          identity: { environment: 'test-r13', learner: 'test-alice-r13', installation: 'inst-r13', mode: 'fresh' },
        };
        const ad8 = { ...baseR13 };
        window.bunkiSharedStudyHost = host8;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(ad8, host8);
        delete host8.identity.installation;
        const r13_8ReadoptErr = await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(ad8, host8).then(() => null, (e) => e?.message || 'err');
        const r13_8GlobalClearedAfterReadoptFail = window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === null;

        // R13-9 (Codex #8): Saving OR Discarding task B NEVER drops task A's backendPendingWithdrawTaskKey!
        window.bunkiSharedStudyHost = null;
        const key9 = 'bunki-shared-study-r13-9-' + Date.now();
        window.localStorage.removeItem(key9);
        const j9 = ij.createLocalIntentJournal({ storage: window.localStorage, storageKey: key9, eventTarget: null, learner: 'test-alice-r13', installId: 'inst-9' });
        const br9 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({ ...baseR13, intentJournal: j9, intentStorage: window.localStorage });
        const card9A1 = await baseR13.backend.createManualCard({ word: '保留A1', reading: 'ほりゅうえーわん', meaning: 'A1', example: '文', note: '' });
        const card9B1 = await baseR13.backend.createManualCard({ word: '保存B1', reading: 'ほぞんびーわん', meaning: 'B1', example: '文', note: '' });
        await j9.updateDraftAsync('draft:r13-9-save', {
          draftId: 'draft:r13-9-save', word: '保存B1', surface: '保存B1', reading: 'ほぞんびーわん',
          taskKey: card9B1.taskKey, backendPendingWithdrawTaskKey: card9A1.taskKey, status: 'ready',
        });
        await br9.dispatchIntentAction({ type: 'draft-confirm', draftId: 'draft:r13-9-save', disposition: 'save', taskKey: card9B1.taskKey });
        const pendingAfterSaveB = j9.readDrafts().find((d) => d.draftId === 'draft:r13-9-save')?.backendPendingWithdrawTaskKey || null;
        await br9.reconcilePendingWithdrawals();
        await baseR13.backend.refresh();
        const r13_9SavePreservedAndReconciledA =
          pendingAfterSaveB === card9A1.taskKey &&
          !baseR13.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === card9A1.taskKey);

        const card9A2 = await baseR13.backend.createManualCard({ word: '保留A2', reading: 'ほりゅうえーつー', meaning: 'A2', example: '文', note: '' });
        const card9B2 = await baseR13.backend.createManualCard({ word: '破棄B2', reading: 'はきびーつー', meaning: 'B2', example: '文', note: '' });
        await j9.updateDraftAsync('draft:r13-9-disc', {
          draftId: 'draft:r13-9-disc', word: '破棄B2', surface: '破棄B2', reading: 'はきびーつー',
          taskKey: card9B2.taskKey, backendPendingWithdrawTaskKey: card9A2.taskKey, status: 'ready',
        });
        await br9.dispatchIntentAction({ type: 'draft-confirm', draftId: 'draft:r13-9-disc', disposition: 'discard', taskKey: card9B2.taskKey });
        const pendingAfterDiscB = j9.readDrafts().find((d) => d.draftId === 'draft:r13-9-disc')?.backendPendingWithdrawTaskKey || null;
        await br9.reconcilePendingWithdrawals();
        await baseR13.backend.refresh();
        const r13_9DiscardPreservedAndReconciledA =
          pendingAfterDiscB === card9A2.taskKey &&
          !baseR13.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === card9A2.taskKey);

        // R13-10 (Codex #9): Save & Discard refresh backend INSIDE lock BEFORE resolving taskKey/external ownership!
        let refreshed10 = false;
        const extCard10 = await baseR13.backend.createManualCard({ word: '遅延外部語', reading: 'ちえんがいぶご', meaning: 'ext', example: '文', note: '' });
        const cachedBackend10 = {
          ...baseR13.backend,
          refresh: async () => { refreshed10 = true; return baseR13.backend.refresh(); },
          catalogEntries: () => (refreshed10 ? baseR13.backend.catalogEntries() : []),
        };
        const br10 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({
          ...baseR13,
          backend: cachedBackend10,
          intentJournal: j9,
          intentStorage: window.localStorage,
        });
        await j9.updateDraftAsync('draft:r13-10-save', {
          draftId: 'draft:r13-10-save', word: '遅延外部語', surface: '遅延外部語', reading: 'ちえんがいぶご', status: 'ready',
        });
        const c10Save = await br10.dispatchIntentAction({ type: 'draft-confirm', draftId: 'draft:r13-10-save', disposition: 'save' });
        refreshed10 = false;
        await j9.updateDraftAsync('draft:r13-10-disc', {
          draftId: 'draft:r13-10-disc', word: '遅延外部語', surface: '遅延外部語', reading: 'ちえんがいぶご', status: 'ready',
        });
        const c10Disc = await br10.dispatchIntentAction({ type: 'draft-confirm', draftId: 'draft:r13-10-disc', disposition: 'discard' });
        const r13_10BothOmittedExternalAfterRefresh =
          c10Save?.data?.taskKey === undefined &&
          c10Disc?.data?.taskKey === undefined &&
          Boolean(extCard10.taskKey);

        // R13-11 (Codex #10): Persist pendingCreatedTaskKey BEFORE fallible backend.refresh()!
        // (11a) Ordinary Add -> first refresh throws -> retry Add recovers creator ownership -> Undo withdraws A!
        let failFirstRefresh11a = true;
        const br11a = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({
          ...baseR13,
          backend: {
            ...baseR13.backend,
            refresh: async () => {
              if (failFirstRefresh11a) { failFirstRefresh11a = false; throw new Error('r13-11a-refresh-fail'); }
              return baseR13.backend.refresh();
            },
          },
          intentJournal: j9,
          intentStorage: window.localStorage,
        });
        const req11a = await br11a.dispatchIntentAction({ type: 'card-request', surface: '作成回復語A', reading: 'さくせいかいふくごえー', contextSentence: '文', generateDraft: false });
        const d11a = 'draft:' + req11a.cmdId;
        await j9.updateDraftAsync(d11a, {
          draftId: d11a, requestCmdId: req11a.cmdId, word: '作成回復語A', surface: '作成回復語A', reading: 'さくせいかいふくごえー', meaning: 'recA', sentenceJa: '文', status: 'ready',
        });
        const r13_11aFirstErr = await br11a.dispatchIntentAction({ type: 'draft-confirm', draftId: d11a, disposition: 'add-to-study' }).then(() => null, (e) => e?.message || 'err');
        const c11aRetry = await br11a.dispatchIntentAction({ type: 'draft-confirm', draftId: d11a, disposition: 'add-to-study' });
        const tk11a = c11aRetry.data.taskKey;
        await br11a.dispatchIntentAction({ type: 'undo', targetCmdId: c11aRetry.cmdId });
        await baseR13.backend.refresh();
        const r13_11aUndoWithdrew = !baseR13.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === tk11a);

        // (11b) Racing A != B + first refresh throws -> reconcilePendingWithdrawals withdraws A & keeps B!
        const card11B = await baseR13.backend.createManualCard({ word: '競合B11', reading: 'きょうごうびー', meaning: 'B11', example: '文', note: '' });
        let pauseCreate11b = true;
        let entered11b;
        let release11b;
        const entered11bP = new Promise((r) => { entered11b = r; });
        let failFirstRefresh11b = false;
        const br11b = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({
          ...baseR13,
          backend: {
            ...baseR13.backend,
            createManualCard: async (p) => {
              const resC = await baseR13.backend.createManualCard(p);
              if (pauseCreate11b) {
                pauseCreate11b = false;
                entered11b();
                await new Promise((r) => { release11b = r; });
              }
              return resC;
            },
            refresh: async () => {
              if (failFirstRefresh11b) { failFirstRefresh11b = false; throw new Error('r13-11b-refresh-fail'); }
              return baseR13.backend.refresh();
            },
          },
          intentJournal: j9,
          intentStorage: window.localStorage,
        });
        const req11b = await br11b.dispatchIntentAction({ type: 'card-request', surface: '競合A11', reading: 'きょうごうえー', contextSentence: '文', generateDraft: false });
        const d11b = 'draft:' + req11b.cmdId;
        await j9.updateDraftAsync(d11b, {
          draftId: d11b, requestCmdId: req11b.cmdId, word: '競合A11', surface: '競合A11', reading: 'きょうごうえー', meaning: 'A11', sentenceJa: '文', status: 'ready',
        });
        const add11bP = br11b.dispatchIntentAction({ type: 'draft-confirm', draftId: d11b, disposition: 'add-to-study' }).then(() => null, (e) => e?.message || 'err');
        await entered11bP;
        await j9.appendAsync('draft-confirm', { draftId: d11b, disposition: 'add-to-study', taskKey: card11B.taskKey });
        failFirstRefresh11b = true;
        release11b();
        const r13_11bFirstErr = await add11bP;
        const pendingCreated11b = j9.readDrafts().find((d) => d.draftId === d11b)?.pendingCreatedTaskKey || null;
        await br9.reconcilePendingWithdrawals();
        await baseR13.backend.refresh();
        const r13_11bReconciledAKeptB =
          Boolean(pendingCreated11b) &&
          pendingCreated11b !== card11B.taskKey &&
          !baseR13.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === pendingCreated11b) &&
          baseR13.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === card11B.taskKey);

        // R13-12 (Codex #11): Verification backend.refresh() failing AFTER durable suspend in Undo
        //        conditionally unsuspends with exact parent so active Add & backend.queue stay in sync!
        let failPostSuspendRefresh12 = false;
        let sawSuspendMut12 = false;
        const br12 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({
          ...baseR13,
          backend: {
            ...baseR13.backend,
            mutate: async (t, tk, d) => {
              const r = await baseR13.backend.mutate(t, tk, d);
              if (t === 'suspend' && d?.on === true && failPostSuspendRefresh12) sawSuspendMut12 = true;
              return r;
            },
            refresh: async () => {
              if (sawSuspendMut12 && failPostSuspendRefresh12) {
                failPostSuspendRefresh12 = false;
                throw new Error('r13-12-verify-refresh-fail');
              }
              return baseR13.backend.refresh();
            },
          },
          intentJournal: j9,
          intentStorage: window.localStorage,
        });
        const req12 = await br12.dispatchIntentAction({ type: 'card-request', surface: '検証補償語', reading: 'けんしょうほしょうご', contextSentence: '文', generateDraft: false });
        const d12 = 'draft:' + req12.cmdId;
        await j9.updateDraftAsync(d12, {
          draftId: d12, requestCmdId: req12.cmdId, word: '検証補償語', surface: '検証補償語', reading: 'けんしょうほしょうご', meaning: 'verify comp', sentenceJa: '文', status: 'ready',
        });
        const c12 = await br12.dispatchIntentAction({ type: 'draft-confirm', draftId: d12, disposition: 'add-to-study' });
        const tk12 = c12.data.taskKey;
        failPostSuspendRefresh12 = true;
        const r13_12UndoErr = await br12.dispatchIntentAction({ type: 'undo', targetCmdId: c12.cmdId }).then(() => null, (e) => e?.message || 'err');
        await baseR13.backend.refresh();
        const r13_12InSyncAfterCompensate =
          j9.readProjection().drafts[d12]?.disposition === 'add-to-study' &&
          baseR13.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === tk12);

        // R13-13 (Codex #12):
        // (13a) Unsuspend receipt write failure immediately conditionally re-suspends card!
        const card13a = await baseR13.backend.createManualCard({ word: '領収失敗語', reading: 'りょうしゅうしっぱいご', meaning: 'receipt fail', example: '文', note: '' });
        await baseR13.backend.mutate('suspend', card13a.taskKey, { on: true });
        await baseR13.backend.refresh();
        let failReceiptWrite13a = true;
        const j13aWrap = {
          ...j9,
          updateDraftAsync: async (did, patch, lockedWriter) => {
            if (failReceiptWrite13a && patch?.pendingUnsuspendEventId) {
              failReceiptWrite13a = false;
              throw new Error('r13-13a-receipt-fail');
            }
            return lockedWriter ? lockedWriter.updateDraftAsync(did, patch) : j9.updateDraftAsync(did, patch);
          },
        };
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(j13aWrap, {
          storage: window.localStorage, learner: 'test-alice-r13', storageKey: key9, delegateWrites: true, baseJournal: j9,
        });
        const br13a = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({ ...baseR13, intentJournal: j13aWrap });
        await j9.updateDraftAsync('draft:r13-13a', {
          draftId: 'draft:r13-13a', word: '領収失敗語', surface: '領収失敗語', reading: 'りょうしゅうしっぱいご', taskKey: card13a.taskKey, status: 'ready',
        });
        const r13_13aReceiptErr = await br13a.dispatchIntentAction({ type: 'draft-confirm', draftId: 'draft:r13-13a', disposition: 'add-to-study' }).then(() => null, (e) => e?.message || 'err');
        await baseR13.backend.refresh();
        const r13_13aCardResuspended = !baseR13.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === card13a.taskKey);

        // (13b) Unsuspend receipt persists -> verification refresh fails -> switching to Save withdraws card!
        const card13b = await baseR13.backend.createManualCard({ word: '領収切替語', reading: 'りょうしゅうきりかえご', meaning: 'receipt switch', example: '文', note: '' });
        await baseR13.backend.mutate('suspend', card13b.taskKey, { on: true });
        await baseR13.backend.refresh();
        let sawUnsuspend13b = false;
        let failVerify13b = true;
        const br13b = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({
          ...baseR13,
          backend: {
            ...baseR13.backend,
            mutate: async (t, tk, d) => {
              const r = await baseR13.backend.mutate(t, tk, d);
              if (t === 'suspend' && d?.on === false && tk === card13b.taskKey) sawUnsuspend13b = true;
              return r;
            },
            refresh: async () => {
              if (sawUnsuspend13b && failVerify13b) { failVerify13b = false; throw new Error('r13-13b-refresh-fail'); }
              return baseR13.backend.refresh();
            },
          },
          intentJournal: j9,
          intentStorage: window.localStorage,
        });
        await j9.updateDraftAsync('draft:r13-13b', {
          draftId: 'draft:r13-13b', word: '領収切替語', surface: '領収切替語', reading: 'りょうしゅうきりかえご', taskKey: card13b.taskKey, status: 'ready',
        });
        const r13_13bAddErr = await br13b.dispatchIntentAction({ type: 'draft-confirm', draftId: 'draft:r13-13b', disposition: 'add-to-study' }).then(() => null, (e) => e?.message || 'err');
        // Now learner switches to Save instead of retrying Add -> MUST adopt proven receipt & withdraw card!
        await br9.dispatchIntentAction({ type: 'draft-confirm', draftId: 'draft:r13-13b', disposition: 'save', taskKey: card13b.taskKey });
        await baseR13.backend.refresh();
        const r13_13bSaveWithdrewReceiptCard = !baseR13.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === card13b.taskKey);

        // R13-14 (Codex #13): Newly created card suspended by another handle BEFORE final lock ->
        //        Add STILL verifies live non-suspended eligibility & unsuspends so card ends queued!
        let suspendNewCardBeforeLock = true;
        const br14 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({
          ...baseR13,
          backend: {
            ...baseR13.backend,
            createManualCard: async (p) => {
              const created = await baseR13.backend.createManualCard(p);
              if (suspendNewCardBeforeLock && created?.taskKey) {
                suspendNewCardBeforeLock = false;
                // Another handle suspends the newly created card BEFORE Tab 1 enters the final commit lock!
                await baseR13.backend.mutate('suspend', created.taskKey, { on: true });
                await baseR13.backend.refresh();
              }
              return created;
            },
          },
          intentJournal: j9,
          intentStorage: window.localStorage,
        });
        const req14 = await br14.dispatchIntentAction({ type: 'card-request', surface: '作成直後停止語', reading: 'さくせいちょくごていしご', contextSentence: '文', generateDraft: false });
        const d14 = 'draft:' + req14.cmdId;
        await j9.updateDraftAsync(d14, {
          draftId: d14, requestCmdId: req14.cmdId, word: '作成直後停止語', surface: '作成直後停止語', reading: 'さくせいちょくごていしご', meaning: 'live susp check', sentenceJa: '文', status: 'ready',
        });
        const c14 = await br14.dispatchIntentAction({ type: 'draft-confirm', draftId: d14, disposition: 'add-to-study' });
        await baseR13.backend.refresh();
        const r13_14CreatorCardActiveInQueue =
          Boolean(c14?.data?.taskKey) &&
          baseR13.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === c14.data.taskKey) &&
          j9.readDrafts().find((d) => d.draftId === d14)?.backendIntroducedEligibility === true;

        j9.dispose();
        baseR13.backend.dispose();
        window.localStorage.removeItem(key9);
        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;

        return {
          r13_1aAliceCustomSawZeroBob,
          r13_1bAliceIgnoredBobAndDidNotOverwrite,
          r13_2aUnverifiedErr,
          r13_2aUnverifiedZeroWrites,
          r13_2bMutableNoLockErr,
          r13_2bMutableReconciled,
          r13_3DismissNoLockErr,
          r13_3DismissNotPersistedWhenLocked,
          r13_3DismissPersistedWithLock,
          r13_3DraftGenBlockedWithoutLocks,
          r13_4CorridorWriteErr,
          r13_4RuntimeErr,
          r13_4GlobalRetracted,
          r13_5BothRejectedSingleOnReady,
          r13_6OwnerErr,
          r13_6ConcurrentErr,
          r13_6GlobalCleared,
          r13_8ReadoptErr,
          r13_8GlobalClearedAfterReadoptFail,
          r13_9SavePreservedAndReconciledA,
          r13_9DiscardPreservedAndReconciledA,
          r13_10BothOmittedExternalAfterRefresh,
          r13_11aFirstErr,
          r13_11aUndoWithdrew,
          r13_11bFirstErr,
          r13_11bReconciledAKeptB,
          r13_12UndoErr,
          r13_12InSyncAfterCompensate,
          r13_13aReceiptErr,
          r13_13aCardResuspended,
          r13_13bAddErr,
          r13_13bSaveWithdrewReceiptCard,
          r13_14CreatorCardActiveInQueue,
        };
      })()`);

      expect(res.r13_1aAliceCustomSawZeroBob).toBe(true);
      expect(res.r13_1bAliceIgnoredBobAndDidNotOverwrite).toBe(true);
      expect(res.r13_2aUnverifiedErr).toBe('intent-journal-backing-unverified');
      expect(res.r13_2aUnverifiedZeroWrites).toBe(true);
      expect(res.r13_2bMutableNoLockErr).toBe('intent-journal-lock-required');
      expect(res.r13_2bMutableReconciled).toBe(true);
      expect(res.r13_3DismissNoLockErr).toBe('intent-journal-lock-required');
      expect(res.r13_3DismissNotPersistedWhenLocked).toBe(true);
      expect(res.r13_3DismissPersistedWithLock).toBe(true);
      expect(res.r13_3DraftGenBlockedWithoutLocks).toBe(true);
      expect(res.r13_4CorridorWriteErr).toBe('shared-host-superseded');
      expect(res.r13_4RuntimeErr).toBe('shared-host-superseded');
      expect(res.r13_4GlobalRetracted).toBe(true);
      expect(res.r13_5BothRejectedSingleOnReady).toBe(true);
      expect(res.r13_6OwnerErr).toBe('shared-host-superseded');
      expect(res.r13_6ConcurrentErr).toBe('shared-host-superseded');
      expect(res.r13_6GlobalCleared).toBe(true);
      expect(res.r13_8ReadoptErr).toBe('shared-host-superseded');
      expect(res.r13_8GlobalClearedAfterReadoptFail).toBe(true);
      expect(res.r13_9SavePreservedAndReconciledA).toBe(true);
      expect(res.r13_9DiscardPreservedAndReconciledA).toBe(true);
      expect(res.r13_10BothOmittedExternalAfterRefresh).toBe(true);
      expect(res.r13_11aFirstErr).toBe('r13-11a-refresh-fail');
      expect(res.r13_11aUndoWithdrew).toBe(true);
      expect(res.r13_11bFirstErr).toBe('r13-11b-refresh-fail');
      expect(res.r13_11bReconciledAKeptB).toBe(true);
      expect(res.r13_12UndoErr).toBe('r13-12-verify-refresh-fail');
      expect(res.r13_12InSyncAfterCompensate).toBe(true);
      expect(res.r13_13aReceiptErr).toBe('r13-13a-receipt-fail');
      expect(res.r13_13aCardResuspended).toBe(true);
      expect(res.r13_13bAddErr).toBe('r13-13b-refresh-fail');
      expect(res.r13_13bSaveWithdrewReceiptCard).toBe(true);
      expect(res.r13_14CreatorCardActiveInQueue).toBe(true);

      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 180000);

  it('Round 14 architectural closure: learner-scoped storage proxy & delayed event isolation, read-only post-commit delivery preserving installId, immutable backing conflict, single canonical delegateWrites lock, background draft binding revalidation & retry UI, strict 5-tuple runtime & host-owned retraction, first-adoption snapshot integrity, per-task backendObligations map, exact refresh-before-catalog order, WAL-before-unsuspend & atomic conversion, independent per-task Undo, and live non-suspended Add recovery', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    try {
      await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__BUNKI_STUDY_BRIDGE__?.registerIntentJournalBacking), null, {
        timeout: 20000,
      });

      const res = await page.evaluate(`(async () => {
        const ssr = await import('./shared-study-runtime.mjs');
        const ssa = await import('./study-engine-adapter.mjs');
        const ssc = await import('./shared-study-content.mjs');
        const sss = await import('./shared-study-storage.mjs');
        const ij = await import('./vendor/shared-study-engine/client/player/intent-journal.mjs');
        const eng = await import('./vendor/shared-study-engine/client/engine.mjs');
        const { content } = await ssc.loadSharedContent();
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const t0 = Date.now();
        const initPermits = async ({ store }) => {
          const ev = {
            v: 4, id: '@server:1', learner: store.scope.learner, install: '@server', dseq: 1, base: 0, ts: t0,
            epoch: 0, policy: 'nsrs-policy-v1', type: 'permit-grant',
            data: { install: store.scope.installation, permitIds: Array.from({ length: 12 }, (_, i) => 'r14-p-' + (i + 1)), ...eng.dayBounds(t0, 'Asia/Tokyo') },
          };
          await store.reconcile({ events: [{ seq: 1, rt: t0, authority: 'server', event: ev, bodyHash: eng.payloadHash(ev) }], head: 1 });
        };

        // R14-1 (Codex #1): Delayed Alice StorageEvent arriving AFTER Bob wrote to same localStorage key
        //       MUST NOT overwrite Bob's disk bytes, and Alice's learner-scoped proxy MUST reject mismatch!
        const aliceAd1 = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r14-1-' + t0 }),
          identity: { environment: 'test-r14-1', learner: 'alice-r14-1', installation: 'inst-a14-1', mode: 'fresh' },
        });
        const key1 = aliceAd1.intentJournal.storageKey;
        await aliceAd1.intentJournal.appendAsync('queue-pin', { taskKey: 'word:アリス遅延ピン' });
        const aliceStaleRaw1 = window.localStorage.getItem(key1);
        const bobDiskRaw1 = JSON.stringify({
          version: 1,
          format: 'nsrs-intent-journal/v1',
          learner: 'bob-r14-1',
          lastPulledSeq: 0,
          entries: [{ format: 'nsrs-intent-journal/v1', cmdId: 'bob-r14-cmd-1', learner: 'bob-r14-1', installId: 'inst-b14-1', type: 'queue-pin', data: { taskKey: 'word:ボブ保護ピン' }, createdAt: t0, durability: 'pending', serverSeq: null }],
          drafts: [],
          historicalPreviewDismissed: false,
          dismissedHistoricalKeys: [],
        });
        window.localStorage.setItem(key1, bobDiskRaw1);
        window.dispatchEvent(new StorageEvent('storage', { key: key1, newValue: aliceStaleRaw1, storageArea: window.localStorage }));
        await new Promise((r) => setTimeout(r, 40));
        const aliceWriteErr1 = await aliceAd1.intentJournal.appendAsync('queue-pin', { taskKey: 'word:アリス書込阻止' }).then(() => null, (e) => e?.message || 'err');
        const r14_1BobUntouched = window.localStorage.getItem(key1) === bobDiskRaw1 && aliceWriteErr1 === 'intent-journal-learner-mismatch';
        aliceAd1.intentJournal.dispose();
        aliceAd1.backend.dispose();
        window.localStorage.removeItem(key1);

        // R14-2 (Codex #2): Post-commit delivery preserves pending command installId, calls 0 transport/sync,
        //       triggers 0 clean-peer setItem calls, and delivers A's commit to peer B!
        const key2 = 'bunki-shared-study:intent-journal:v1:test-r14-2:alice-r14-2';
        window.localStorage.removeItem(key2);
        const ad2A = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r14-2a-' + t0 }),
          identity: { environment: 'test-r14-2', learner: 'alice-r14-2', installation: 'inst-writer-a', mode: 'fresh' },
        });
        const ad2B = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r14-2b-' + t0 }),
          identity: { environment: 'test-r14-2', learner: 'alice-r14-2', installation: 'inst-peer-b', mode: 'fresh' },
        });
        // Seed a pending entry from an external installation 'inst-other-device' directly into disk!
        const seededOtherCmd = {
          format: 'nsrs-intent-journal/v1',
          cmdId: 'inst-other-device:intent:1:1:abcdef',
          learner: 'alice-r14-2',
          installId: 'inst-other-device',
          type: 'queue-pin',
          data: { taskKey: 'word:他端末ピン' },
          createdAt: t0,
          durability: 'pending',
          serverSeq: null,
        };
        window.localStorage.setItem(key2, JSON.stringify({
          version: 1, format: 'nsrs-intent-journal/v1', learner: 'alice-r14-2',
          lastPulledSeq: 0, entries: [seededOtherCmd], drafts: [],
          historicalPreviewDismissed: false, dismissedHistoricalKeys: [],
        }));
        let syncCalls2 = 0;
        const origSyncA = ad2A.intentJournal.sync;
        const origSyncB = ad2B.intentJournal.sync;
        ad2A.intentJournal.sync = async (...args) => { syncCalls2 += 1; return origSyncA(...args); };
        ad2B.intentJournal.sync = async (...args) => { syncCalls2 += 1; return origSyncB(...args); };
        let setItemCalls2 = 0;
        const origSetItem2 = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
          if (k === key2) setItemCalls2 += 1;
          return origSetItem2.call(this, k, v);
        };
        window.bunkiSharedStudyHost = null;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const br2A = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(ad2A);
        try {
          await br2A.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:配信確認ピン' });
        } finally {
          Storage.prototype.setItem = origSetItem2;
        }
        const diskEntries2 = JSON.parse(window.localStorage.getItem(key2) || '{}').entries || [];
        const otherAfter2 = diskEntries2.find((e) => e.cmdId === seededOtherCmd.cmdId);
        const r14_2PreservedInstallAndZeroSync =
          syncCalls2 === 0 &&
          setItemCalls2 === 1 &&
          otherAfter2?.installId === 'inst-other-device' &&
          ad2B.intentJournal.readProjection().pinnedTaskKeys.includes('word:配信確認ピン') &&
          ad2A.intentJournal.readProjection().pinnedTaskKeys.includes('word:配信確認ピン');
        ad2A.intentJournal.dispose();
        ad2B.intentJournal.dispose();
        ad2A.backend.dispose();
        ad2B.backend.dispose();
        window.localStorage.removeItem(key2);

        // R14-3 (Codex #3): Immutable frozen journalBackingMeta, conflict rejection, and adapter/journal learner verification!
        const j3 = ij.createLocalIntentJournal({ storage: null, storageKey: 'k-r14-3', learner: 'alice-r14-3', installId: 'inst-3' });
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(j3, { storage: null, learner: 'alice-r14-3', storageKey: 'k-r14-3' });
        const meta3 = globalThis.__BUNKI_JOURNAL_BACKING_META__.get(j3);
        const r14_3Frozen = Object.isFrozen(meta3);
        let r14_3ConflictErr = null;
        try {
          window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(j3, { storage: window.localStorage, learner: 'alice-r14-3', storageKey: 'k-r14-3' });
        } catch (e) { r14_3ConflictErr = e?.message || 'err'; }
        let r14_3LearnerRegErr = null;
        try {
          window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(j3, { storage: null, learner: 'bob-r14-3', storageKey: 'k-r14-3' });
        } catch (e) { r14_3LearnerRegErr = e?.message || 'err'; }
        let r14_3AdapterCreateErr = null;
        try {
          await ssa.createBunkiStudyAdapter({
            content,
            storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r14-3-' + t0 }),
            identity: { environment: 'test-r14-3', learner: 'bob-r14-3', installation: 'inst-b3', mode: 'fresh' },
            intentJournal: j3,
          });
        } catch (e) { r14_3AdapterCreateErr = e?.message || 'err'; }
        let r14_3BridgeMismatchErr = null;
        try {
          window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({
            identity: { environment: 'test-r14-3', learner: 'bob-r14-3', installation: 'inst-b3' },
            backend: { learner: 'bob-r14-3', readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
            intentJournal: j3,
          });
        } catch (e) { r14_3BridgeMismatchErr = e?.message || 'err'; }
        j3.dispose();

        // R14-4 (Codex #4): ONE canonical nsrs-intent-journal:<key> lock for delegateWrites (ZERO bunki-draft-confirm:)
        //       AND blocked by held canonical lock!
        const key4 = 'bunki-shared-study:intent-journal:v1:test-r14-4:alice-r14-4';
        window.localStorage.removeItem(key4);
        const ad4 = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r14-4-' + t0 }),
          identity: { environment: 'test-r14-4', learner: 'alice-r14-4', installation: 'inst-4', mode: 'fresh' },
        });
        const lockNames4 = [];
        const origLock4 = navigator.locks.request.bind(navigator.locks);
        let overrideHit4 = 0;
        const j4Wrap = {
          ...ad4.intentJournal,
          appendAsync: async (t, d, lockedWriter) => {
            overrideHit4 += 1;
            return lockedWriter ? lockedWriter.appendAsync(t, d) : ad4.intentJournal.appendAsync(t, d);
          },
        };
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(j4Wrap, {
          storage: window.localStorage, learner: 'alice-r14-4', storageKey: key4, delegateWrites: true, baseJournal: ad4.intentJournal,
        });
        const br4 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter({ ...ad4, intentJournal: j4Wrap });
        await br4.reconcilePendingWithdrawals();
        navigator.locks.request = (name, ...rest) => {
          lockNames4.push(name);
          return origLock4(name, ...rest);
        };
        let r14_4BlockedWhileHeld = false;
        try {
          let held4, release4;
          const held4P = new Promise((r) => { held4 = r; });
          const hold4P = origLock4('nsrs-intent-journal:' + key4, async () => {
            held4();
            await new Promise((r) => { release4 = r; });
          });
          await held4P;
          let pin4Done = false;
          const pin4P = br4.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:統一ロック' }).then((r) => { pin4Done = true; return r; });
          await new Promise((r) => setTimeout(r, 25));
          r14_4BlockedWhileHeld = !pin4Done;
          release4();
          await hold4P;
          await pin4P;
          await br4.dismissHistoricalPreview(['hist-key-4']);
        } finally {
          navigator.locks.request = origLock4;
        }
        const r14_4OnlyCanonicalLock =
          overrideHit4 === 1 &&
          r14_4BlockedWhileHeld &&
          lockNames4.length >= 2 &&
          lockNames4.every((n) => n === 'nsrs-intent-journal:' + key4) &&
          !lockNames4.some((n) => String(n).startsWith('bunki-draft-confirm:'));
        ad4.intentJournal.dispose();
        ad4.backend.dispose();
        window.localStorage.removeItem(key4);

        // R14-5 (Codex #5): Background draft job revalidates captured binding on write AND surfaces
        //       retryable persistence failures in getFailedDraftJobs() + Words -> Drafts UI Retry button!
        const key5 = 'bunki-shared-study:intent-journal:v1:test-r14-5:alice-r14-5';
        window.localStorage.removeItem(key5);
        const ad5Base = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r14-5-' + t0 }),
          identity: { environment: 'test-r14-5', learner: 'alice-r14-5', installation: 'inst-5', generation: 'G1-5', mode: 'fresh' },
        });
        let hook5Entered, releaseHook5;
        const hook5EnteredP = new Promise((r) => { hook5Entered = r; });
        const host5 = {
          identity: { environment: 'test-r14-5', learner: 'alice-r14-5', installation: 'inst-5', generation: 'G1-5', mode: 'fresh' },
          generation: 'G1-5',
          requestCardDraft: async (req) => {
            hook5Entered();
            await new Promise((r) => { releaseHook5 = r; });
            return { word: req.surface, surface: req.surface, reading: req.reading, meaning: 'generated', status: 'ready' };
          },
        };
        window.bunkiSharedStudyHost = host5;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(ad5Base, host5);
        const br5 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const req5 = await br5.dispatchIntentAction({ type: 'card-request', surface: '検証背景語', reading: 'けんしょうはいけいご', contextSentence: '背景文。' });
        await hook5EnteredP;
        // Tamper captured host binding generation BEFORE generator finishes!
        host5.identity.generation = 'G-TAMPERED-5';
        host5.generation = 'G-TAMPERED-5';
        releaseHook5();
        const jobRes5 = await req5.draftJobPromise;
        const d5AfterTamper = ad5Base.intentJournal.readDrafts().find((d) => d.draftId === 'draft:' + req5.cmdId);
        const failedJobs5 = br5.getFailedDraftJobs();
        const r14_5TamperRejectedAndTracked =
          jobRes5?.ok === false &&
          jobRes5?.error?.message === 'shared-host-superseded' &&
          d5AfterTamper?.status !== 'ready' &&
          failedJobs5.some((j) => j.draftId === 'draft:' + req5.cmdId && j.retryable === true);

        // (5b) Transient persistence failure surfaces Retry button in Words -> Drafts -> click Retry succeeds!
        host5.identity.generation = 'G1-5';
        host5.generation = 'G1-5';
        host5.requestCardDraft = async (req) => ({ word: req.surface, surface: req.surface, reading: req.reading, meaning: '再試行成功', status: 'ready' });
        let failDraftPersistOnce5 = true;
        const j5Wrap = {
          ...ad5Base.intentJournal,
          updateDraftAsync: async (did, patch, lockedWriter) => {
            if (failDraftPersistOnce5 && patch?.status === 'ready') {
              failDraftPersistOnce5 = false;
              throw new Error('transient-draft-quota-5');
            }
            return lockedWriter ? lockedWriter.updateDraftAsync(did, patch) : ad5Base.intentJournal.updateDraftAsync(did, patch);
          },
        };
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(j5Wrap, {
          storage: window.localStorage, learner: 'alice-r14-5', storageKey: key5, delegateWrites: true, baseJournal: ad5Base.intentJournal,
        });
        const ad5Retry = { ...ad5Base, intentJournal: j5Wrap };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(ad5Retry, host5);
        const br5Retry = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const req5b = await br5Retry.dispatchIntentAction({ type: 'card-request', surface: '再試行語', reading: 'さいしこうご', contextSentence: '再試行の文。' });
        const jobRes5b = await req5b.draftJobPromise;
        // Open Words -> Drafts tab and verify Retry button renders & works!
        if (!document.querySelector('#tab-words, #tab-dictionary')) {
          document.getElementById('enter-shelf')?.click();
          await new Promise((r) => setTimeout(r, 100));
        }
        document.querySelector('#tab-words, #tab-dictionary')?.click();
        for (let i = 0; i < 20 && !document.getElementById('words-tab-drafts'); i += 1) await new Promise((r) => setTimeout(r, 40));
        document.getElementById('words-tab-drafts')?.click();
        for (let i = 0; i < 20 && !document.querySelector('[data-draft-retry="true"]'); i += 1) await new Promise((r) => setTimeout(r, 40));
        const retryBtn5 = document.querySelector('[data-draft-retry="true"][data-draft-id="draft:' + req5b.cmdId + '"]');
        const r14_5bRetryUiShown = Boolean(retryBtn5 && jobRes5b?.ok === false);
        retryBtn5?.click();
        for (let i = 0; i < 25; i += 1) {
          const dNow = ad5Base.intentJournal.readDrafts().find((d) => d.draftId === 'draft:' + req5b.cmdId);
          if (dNow?.status === 'ready') break;
          await new Promise((r) => setTimeout(r, 40));
        }
        const r14_5bRetryRecovered =
          ad5Base.intentJournal.readDrafts().find((d) => d.draftId === 'draft:' + req5b.cmdId)?.status === 'ready' &&
          br5Retry.getFailedDraftJobs().length === 0;
        document.getElementById('back')?.click();
        await new Promise((r) => setTimeout(r, 40));
        ad5Base.intentJournal.dispose();
        ad5Base.backend.dispose();
        window.localStorage.removeItem(key5);

        // R14-6 (Grok #1): Host-path strict 5-tuple rejects resolveIdentity() missing mode (zero allowNullModeInA)!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const host6NoMode = {
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r14-6-' + t0 }),
          identity: { environment: 'test-r14-6', learner: 'alice-r14-6', installation: 'inst-6', generation: 'G1-6', mode: 'fresh' },
          resolveIdentity: async () => ({ environment: 'test-r14-6', learner: 'alice-r14-6', installation: 'inst-6', generation: 'G1-6' }),
        };
        window.bunkiSharedStudyHost = host6NoMode;
        const r14_6NoModeErr = await ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');

        // R14-7 (Grok #2): Unshared candidate disposal ONLY — failed 3rd attempt NEVER disposes live published adapter!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const db7 = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r14-7-' + t0 });
        let step7 = 0;
        const host7 = {
          withAdapter: async (cb) => {
            step7 += 1;
            const ad = await cb({
              storage: db7,
              identity: { environment: 'test-r14-7', learner: 'alice-r14-7', installation: 'inst-7', generation: 'G1-7', mode: 'fresh' },
            });
            return ad;
          },
          onReady: async () => {
            if (step7 === 1) throw new Error('r14-7-transient-onready');
          },
        };
        window.bunkiSharedStudyHost = host7;
        const err7_1 = await ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        const pub7 = await ssr.sharedStudyRuntime();
        // Force a 3rd failing attempt with a bad binding -> published adapter MUST stay alive!
        const origWith7 = host7.withAdapter;
        host7.withAdapter = async () => { throw new Error('r14-7-third-fail'); };
        const err7_3 = await ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        host7.withAdapter = origWith7;
        const cap7 = await pub7.backend.capture(null, {
          surface: '生存語', lemma: '生存語', reading: 'せいぞんご', kind: 'lookup', location: 'typed', source: { venue: 'bunki-corridor' },
        });
        const r14_7PublishedAlive = err7_1 === 'r14-7-transient-onready' && err7_3 === 'r14-7-third-fail' && cap7?.kind === 'durable';
        pub7.backend.dispose();

        // R14-8 (Codex #6): Early-validation failure retracts host's OWN stale publication,
        //       while Host A returning Host B's valid adapter NEVER retracts Host B's global publication!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const host8B = {
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r14-8b-' + t0 }),
          identity: { environment: 'test-r14-8', learner: 'bob-r14-8', installation: 'inst-8b', generation: 'GB', mode: 'fresh' },
        };
        window.bunkiSharedStudyHost = host8B;
        const ad8B = await ssr.sharedStudyRuntime();
        const host8A = {
          withAdapter: async () => ad8B,
        };
        window.bunkiSharedStudyHost = host8A;
        const err8Cross = await ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        const r14_8HostBPreserved = err8Cross === 'shared-host-superseded' && window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === ad8B;
        // Now test early resolveIdentity failure retracting host's OWN stale publication!
        let valid8Self = true;
        const host8Self = {
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r14-8s-' + t0 }),
          identity: { environment: 'test-r14-8s', learner: 'self-8', installation: 'inst-8s', generation: 'GS', mode: 'fresh' },
          resolveIdentity: async () => (valid8Self ? { environment: 'test-r14-8s', learner: 'self-8', installation: 'inst-8s', generation: 'GS', mode: 'fresh' } : null),
        };
        window.bunkiSharedStudyHost = host8Self;
        const ad8Self = await ssr.sharedStudyRuntime();
        valid8Self = false;
        const err8Early = await ssr.sharedStudyRuntime().then(() => null, (e) => e?.message || 'err');
        const r14_8EarlyRetractedOwn = err8Early === 'shared-host-superseded' && window.__BUNKI_ACTIVE_STUDY_ADAPTER__ === null;
        ad8B.backend.dispose();
        ad8Self.backend.dispose();

        // R14-9 (Codex #7): getBridgeForAdapter does NOT pre-capture adapterAdoptedMeta;
        //       rejected null re-adoption leaves adapterOwnerHost uncorrupted!
        const ad9 = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r14-9-' + t0 }),
          identity: { environment: 'test-r14-9', learner: 'alice-r14-9', installation: 'inst-9', generation: 'G1-9', mode: 'fresh' },
        });
        window.bunkiSharedStudyHost = null;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        // Call getBridgeForAdapter BEFORE first adoptSharedStudyAdapter!
        window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(ad9);
        const host9 = {
          identity: { environment: 'test-r14-9', learner: 'alice-r14-9', installation: 'inst-9', generation: 'G1-9', mode: 'fresh' },
          generation: 'G1-9',
        };
        window.bunkiSharedStudyHost = host9;
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(ad9, host9);
        // Attempt invalid null re-adoption -> MUST reject AND preserve host9 as owner!
        const err9Null = await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(ad9, null).then(() => null, (e) => e?.message || 'err');
        // Re-adopting with host9 MUST still succeed; mutating host9.identity.generation MUST reject!
        const readopt9Ok = await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(ad9, host9).then((r) => r === ad9, () => false);
        host9.identity.generation = 'G2-MUTATED';
        host9.generation = 'G2-MUTATED';
        const err9Mut = await window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(ad9).dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:改竄拒否' }).then(() => null, (e) => e?.message || 'err');
        const r14_9FirstAdoptIntact = err9Null === 'shared-host-superseded' && readopt9Ok && err9Mut === 'shared-host-superseded';
        ad9.intentJournal.dispose();
        ad9.backend.dispose();

        // --- GROUP C: Per-Task backendObligations + WAL + Refresh-Before-Catalog (Items #10–#16) ---
        const keyC = 'bunki-shared-study:intent-journal:v1:test-r14-c:test-alice-r14-c';
        window.localStorage.removeItem(keyC);
        const baseC = await ssa.createBunkiStudyAdapter({
          content,
          storage: sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r14-c-' + t0 }),
          identity: { environment: 'test-r14-c', learner: 'test-alice-r14-c', installation: 'inst-r14-c', mode: 'fresh' },
          initialize: initPermits,
        });
        window.bunkiSharedStudyHost = null;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        const brC = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(baseC);
        await brC.reconcilePendingWithdrawals();

        // R14-10 (Codex #8): Independent per-task obligations A (withdraw), B (suspend-compensate), C (created)
        //        NEVER overwrite or drop each other!
        const c10A = await baseC.backend.createManualCard({ word: '独立義務A', reading: 'どくりつぎむえー', meaning: 'A', example: '文', note: '' });
        const c10B = await baseC.backend.createManualCard({ word: '独立義務B', reading: 'どくりつぎむびー', meaning: 'B', example: '文', note: '' });
        const c10C = await baseC.backend.createManualCard({ word: '独立義務C', reading: 'どくりつぎむしー', meaning: 'C', example: '文', note: '' });
        const req10 = await brC.dispatchIntentAction({ type: 'card-request', surface: '独立義務B', reading: 'どくりつぎむびー', contextSentence: '文', generateDraft: false });
        const d10 = 'draft:' + req10.cmdId;
        await baseC.intentJournal.updateDraftAsync(d10, {
          draftId: d10, requestCmdId: req10.cmdId, word: '独立義務B', surface: '独立義務B', reading: 'どくりつぎむびー',
          taskKey: c10B.taskKey, backendIntroducedEligibility: true, status: 'ready',
          backendObligations: {
            [c10A.taskKey]: { kind: 'withdraw', eventId: null, preHead: null, installId: null },
            [c10C.taskKey]: { kind: 'created', eventId: null, preHead: null, installId: null },
          },
        });
        await baseC.intentJournal.appendAsync('draft-confirm', { draftId: d10, disposition: 'add-to-study', taskKey: c10B.taskKey });
        // Now settle B via Save -> ONLY B cleared, BOTH A and C preserved!
        await brC.dispatchIntentAction({ type: 'draft-confirm', draftId: d10, disposition: 'save', taskKey: c10B.taskKey });
        const obsAfterSaveB = baseC.intentJournal.readDrafts().find((d) => d.draftId === d10)?.backendObligations || {};
        const r14_10PreservedAC =
          obsAfterSaveB[c10A.taskKey]?.kind === 'withdraw' &&
          obsAfterSaveB[c10C.taskKey]?.kind === 'created' &&
          !obsAfterSaveB[c10B.taskKey];
        await brC.reconcilePendingWithdrawals();
        await baseC.backend.refresh();
        const obsAfterRec10 = baseC.intentJournal.readDrafts().find((d) => d.draftId === d10)?.backendObligations || {};
        const r14_10ReconciledAll =
          Object.keys(obsAfterRec10).length === 0 &&
          !baseC.backend.queue({ module: 'kotoba' }).some((e) => [c10A.taskKey, c10B.taskKey, c10C.taskKey].includes(e.taskKey));

        // R14-11 (Codex #9): Exact ['refresh', 'catalog'] call order (0 catalog before refresh) on Save & Discard!
        const callLog11 = [];
        const ad11 = {
          ...baseC,
          backend: {
            ...baseC.backend,
            refresh: async () => { callLog11.push('refresh'); return baseC.backend.refresh(); },
            catalogEntries: () => { callLog11.push('catalog'); return baseC.backend.catalogEntries(); },
          },
        };
        const br11 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(ad11);
        await br11.reconcilePendingWithdrawals();
        await baseC.intentJournal.updateDraftAsync('draft:r14-11-save', {
          draftId: 'draft:r14-11-save', word: '順序保存語', surface: '順序保存語', reading: 'じゅんじょほぞんご', status: 'ready',
        });
        callLog11.length = 0;
        await br11.dispatchIntentAction({ type: 'draft-confirm', draftId: 'draft:r14-11-save', disposition: 'save' });
        const saveFirstIdxRef = callLog11.indexOf('refresh');
        const saveFirstIdxCat = callLog11.indexOf('catalog');
        const r14_11SaveRefreshFirst = saveFirstIdxRef === 0 && (saveFirstIdxCat === -1 || saveFirstIdxCat > saveFirstIdxRef);
        await baseC.intentJournal.updateDraftAsync('draft:r14-11-disc', {
          draftId: 'draft:r14-11-disc', word: '順序破棄語', surface: '順序破棄語', reading: 'じゅんじょはきご', status: 'ready',
        });
        callLog11.length = 0;
        await br11.dispatchIntentAction({ type: 'draft-confirm', draftId: 'draft:r14-11-disc', disposition: 'discard' });
        const discFirstIdxRef = callLog11.indexOf('refresh');
        const discFirstIdxCat = callLog11.indexOf('catalog');
        const r14_11DiscRefreshFirst = discFirstIdxRef === 0 && (discFirstIdxCat === -1 || discFirstIdxCat > discFirstIdxRef);

        // R14-12 (Codex #10): Persist created-card obligation A BEFORE terminal discard & transfer to otherActive!
        let pause12 = false;
        let entered12, release12;
        const entered12P = new Promise((r) => { entered12 = r; });
        let createdTk12 = null;
        const ad12 = {
          ...baseC,
          backend: {
            ...baseC.backend,
            createManualCard: async (p) => {
              const r = await baseC.backend.createManualCard(p);
              createdTk12 = r.taskKey;
              if (pause12) {
                pause12 = false;
                entered12();
                await new Promise((res) => { release12 = res; });
              }
              return r;
            },
          },
        };
        const br12 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(ad12);
        const req12_1 = await br12.dispatchIntentAction({ type: 'card-request', surface: '移譲作成語', reading: 'いじょうさくせいご', contextSentence: '文1', generateDraft: false });
        const d12_1 = 'draft:' + req12_1.cmdId;
        await baseC.intentJournal.updateDraftAsync(d12_1, {
          draftId: d12_1, requestCmdId: req12_1.cmdId, word: '移譲作成語', surface: '移譲作成語', reading: 'いじょうさくせいご', meaning: 'tr', sentenceJa: '文1', status: 'ready',
        });
        pause12 = true;
        const add12P = br12.dispatchIntentAction({ type: 'draft-confirm', draftId: d12_1, disposition: 'add-to-study' });
        await entered12P;
        // Commit terminal discard on d12_1 AND active studyable draft d12_2 reusing createdTk12!
        await baseC.intentJournal.appendAsync('draft-confirm', { draftId: d12_1, disposition: 'discard' });
        const c12_2 = await baseC.intentJournal.appendAsync('draft-confirm', { draftId: 'draft:r14-12-other', disposition: 'add-to-study', taskKey: createdTk12 });
        release12();
        await add12P;
        await baseC.backend.refresh();
        const d12_2Owned = baseC.intentJournal.readDrafts().find((d) => d.draftId === 'draft:r14-12-other')?.backendIntroducedEligibility === true;
        const d12_1Cleared = Object.keys(baseC.intentJournal.readDrafts().find((d) => d.draftId === d12_1)?.backendObligations || {}).length === 0;
        const tk12StillQueued = baseC.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === createdTk12);
        await brC.dispatchIntentAction({ type: 'undo', targetCmdId: c12_2.cmdId });
        await baseC.backend.refresh();
        const r14_12WithdrewOnUndo = !baseC.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === createdTk12);
        const r14_12TransferredAndWithdrewOnUndo = d12_2Owned && d12_1Cleared && tk12StillQueued && r14_12WithdrewOnUndo;

        // R14-13 (Codex #11): Independent per-task Undo NEVER suspends B to settle obligations[A],
        //        and NEVER deletes obligations[A] when withdrawing A fails!
        const c13A = await baseC.backend.createManualCard({ word: '独立取消A', reading: 'どくりつとりけしえー', meaning: 'A13', example: '文', note: '' });
        const c13B = await baseC.backend.createManualCard({ word: '外部既存B', reading: 'がいぶきぞんびー', meaning: 'B13', example: '文', note: '' });
        let failSuspendA13 = true;
        const ad13 = {
          ...baseC,
          backend: {
            ...baseC.backend,
            mutate: async (t, tk, d) => {
              if (t === 'suspend' && d?.on === true && tk === c13A.taskKey && failSuspendA13) {
                failSuspendA13 = false;
                throw new Error('fail-suspend-A-13');
              }
              return baseC.backend.mutate(t, tk, d);
            },
          },
        };
        const br13 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(ad13);
        const req13 = await br13.dispatchIntentAction({ type: 'card-request', surface: '外部既存B', reading: 'がいぶきぞんびー', contextSentence: '文', generateDraft: false });
        const d13 = 'draft:' + req13.cmdId;
        await baseC.intentJournal.updateDraftAsync(d13, {
          draftId: d13, requestCmdId: req13.cmdId, word: '外部既存B', surface: '外部既存B', reading: 'がいぶきぞんびー',
          taskKey: c13B.taskKey, backendIntroducedEligibility: false, status: 'ready',
          backendObligations: { [c13A.taskKey]: { kind: 'created', eventId: null, preHead: null, installId: null } },
        });
        const c13ConfirmB = await baseC.intentJournal.appendAsync('draft-confirm', { draftId: d13, disposition: 'add-to-study', taskKey: c13B.taskKey });
        await br13.dispatchIntentAction({ type: 'undo', targetCmdId: c13ConfirmB.cmdId });
        await baseC.backend.refresh();
        const bStillQueued13 = baseC.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === c13B.taskKey);
        const aObStillKept13 = Boolean(baseC.intentJournal.readDrafts().find((d) => d.draftId === d13)?.backendObligations?.[c13A.taskKey]);
        await brC.reconcilePendingWithdrawals();
        await baseC.backend.refresh();
        const r14_13IndependentUndoOk =
          bStillQueued13 &&
          aObStillKept13 &&
          !baseC.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === c13A.taskKey) &&
          baseC.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === c13B.taskKey);

        // R14-14 (Codex #12) + R14-16 (Codex #14):
        //        Verification refresh fails AND post-compensation refresh ALSO fails ->
        //        persists obligations[tk] = { kind: 'suspend-compensate', eventId };
        //        retrying Add while compensation fails REJECTS & preserves obligation;
        //        once compensation succeeds, retrying Add verifies suspended === false and clears obligation!
        let failTwoRefreshes14 = 0;
        let sawSusp14 = false;
        let failCompMut16 = false;
        const ad14 = {
          ...baseC,
          backend: {
            ...baseC.backend,
            mutate: async (t, tk, d) => {
              if (t === 'suspend' && d?.on === false && failCompMut16) {
                throw new Error('comp-blocked-16');
              }
              const r = await baseC.backend.mutate(t, tk, d);
              if (t === 'suspend' && d?.on === true && failTwoRefreshes14 > 0) sawSusp14 = true;
              return r;
            },
            refresh: async () => {
              if (sawSusp14 && failTwoRefreshes14 > 0) {
                failTwoRefreshes14 -= 1;
                throw new Error('post-comp-refresh-fail-14');
              }
              return baseC.backend.refresh();
            },
          },
        };
        const br14 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(ad14);
        const req14 = await br14.dispatchIntentAction({ type: 'card-request', surface: '補償検証語', reading: 'ほしょうけんしょうご', contextSentence: '文', generateDraft: false });
        const d14 = 'draft:' + req14.cmdId;
        await baseC.intentJournal.updateDraftAsync(d14, {
          draftId: d14, requestCmdId: req14.cmdId, word: '補償検証語', surface: '補償検証語', reading: 'ほしょうけんしょうご', meaning: 'comp', sentenceJa: '文', status: 'ready',
        });
        const c14Add = await br14.dispatchIntentAction({ type: 'draft-confirm', draftId: d14, disposition: 'add-to-study' });
        const tk14 = c14Add.data.taskKey;
        failTwoRefreshes14 = 2; // Fails BOTH verify refresh AND post-compensation refresh!
        const r14_14UndoErr = await br14.dispatchIntentAction({ type: 'undo', targetCmdId: c14Add.cmdId }).then(() => null, (e) => e?.message || 'err');
        const ob14AfterUndo = baseC.intentJournal.readDrafts().find((d) => d.draftId === d14)?.backendObligations?.[tk14] || null;
        // Also simulate tk14 left suspended while Add is still committed (e.g. compensation mutate itself failed) ->
        await baseC.backend.mutate('suspend', tk14, { on: true });
        await baseC.backend.refresh();
        const suspendedHead16 = baseC.backend.readProjection().tasks[tk14]?.head || null;
        await baseC.intentJournal.updateDraftAsync(d14, {
          backendObligations: { [tk14]: { kind: 'suspend-compensate', eventId: suspendedHead16, preHead: null, installId: null } },
          backendPendingWithdrawTaskKey: tk14,
          pendingWithdrawEventId: suspendedHead16,
        });
        failCompMut16 = true;
        const r14_16RetryAddBlockedErr = await br14.dispatchIntentAction({ type: 'draft-confirm', draftId: d14, disposition: 'add-to-study' }).then(() => null, (e) => e?.message || 'err');
        const ob16StillKept = baseC.intentJournal.readDrafts().find((d) => d.draftId === d14)?.backendObligations?.[tk14]?.kind === 'suspend-compensate';
        failCompMut16 = false;
        await br14.dispatchIntentAction({ type: 'draft-confirm', draftId: d14, disposition: 'add-to-study' });
        await baseC.backend.refresh();
        const r14_16RecoveredLive =
          baseC.backend.readProjection().tasks[tk14]?.suspended === false &&
          baseC.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === tk14) &&
          !baseC.intentJournal.readDrafts().find((d) => d.draftId === d14)?.backendObligations?.[tk14];

        // R14-15 (Codex #13): WAL persisted BEFORE unsuspend mutate -> failing BOTH eventId write AND
        //        re-suspend leaves pre-mutation WAL -> Save proves WAL & ATOMICALLY converts
        //        unsuspend-intent -> withdraw BEFORE attempting withdrawal (surviving withdrawal failure)!
        const c15 = await baseC.backend.createManualCard({ word: '先行記録語', reading: 'せんこうきろくご', meaning: 'wal', example: '文', note: '' });
        await baseC.backend.mutate('suspend', c15.taskKey, { on: true });
        await baseC.backend.refresh();
        let sawWalBeforeMutate15 = false;
        let failResuspend15 = true;
        let failSaveWithdrawOnce15 = false;
        const j15Wrap = {
          ...baseC.intentJournal,
          updateDraftAsync: async (did, patch, lockedWriter) => {
            if (patch?.pendingUnsuspendEventId) {
              throw new Error('fail-ev-receipt-15');
            }
            return lockedWriter ? lockedWriter.updateDraftAsync(did, patch) : baseC.intentJournal.updateDraftAsync(did, patch);
          },
        };
        window.__BUNKI_STUDY_BRIDGE__.registerIntentJournalBacking(j15Wrap, {
          storage: window.localStorage, learner: 'test-alice-r14-c', storageKey: keyC, delegateWrites: true, baseJournal: baseC.intentJournal,
        });
        const ad15 = {
          ...baseC,
          intentJournal: j15Wrap,
          backend: {
            ...baseC.backend,
            mutate: async (t, tk, d) => {
              if (t === 'suspend' && d?.on === false && tk === c15.taskKey) {
                const diskNow15 = JSON.parse(window.localStorage.getItem(keyC) || '{}');
                const draftOnDisk15 = (diskNow15.drafts || []).find((x) => x.draftId === 'draft:r14-15');
                sawWalBeforeMutate15 =
                  draftOnDisk15?.backendObligations?.[c15.taskKey]?.kind === 'unsuspend-intent' &&
                  draftOnDisk15?.backendObligations?.[c15.taskKey]?.eventId === null &&
                  Boolean(draftOnDisk15?.backendObligations?.[c15.taskKey]?.preHead);
              }
              if (t === 'suspend' && d?.on === true && tk === c15.taskKey && failResuspend15) {
                failResuspend15 = false;
                throw new Error('resuspend-down-15');
              }
              if (t === 'suspend' && d?.on === true && tk === c15.taskKey && failSaveWithdrawOnce15) {
                failSaveWithdrawOnce15 = false;
                throw new Error('save-withdraw-down-15');
              }
              return baseC.backend.mutate(t, tk, d);
            },
          },
        };
        const br15 = window.__BUNKI_STUDY_BRIDGE__.getBridgeForAdapter(ad15);
        await baseC.intentJournal.updateDraftAsync('draft:r14-15', {
          draftId: 'draft:r14-15', word: '先行記録語', surface: '先行記録語', reading: 'せんこうきろくご', taskKey: c15.taskKey, status: 'ready',
        });
        const err15Add = await br15.dispatchIntentAction({ type: 'draft-confirm', draftId: 'draft:r14-15', disposition: 'add-to-study' }).then(() => null, (e) => e?.message || 'err');
        // Now ONLY pre-mutation WAL (eventId: null, preHead, installId) is on disk while c15 is unsuspended!
        failSaveWithdrawOnce15 = true;
        const err15Save = await br15.dispatchIntentAction({ type: 'draft-confirm', draftId: 'draft:r14-15', disposition: 'save', taskKey: c15.taskKey }).then(() => null, (e) => e?.message || 'err');
        const ob15AfterFailedSave = baseC.intentJournal.readDrafts().find((d) => d.draftId === 'draft:r14-15')?.backendObligations?.[c15.taskKey] || null;
        await brC.dispatchIntentAction({ type: 'draft-confirm', draftId: 'draft:r14-15', disposition: 'save', taskKey: c15.taskKey });
        await baseC.backend.refresh();
        const r14_15WalAtomicOk =
          sawWalBeforeMutate15 &&
          err15Add === 'fail-ev-receipt-15' &&
          err15Save === 'save-withdraw-down-15' &&
          ob15AfterFailedSave?.kind === 'withdraw' &&
          !baseC.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === c15.taskKey);

        baseC.intentJournal.dispose();
        baseC.backend.dispose();
        window.localStorage.removeItem(keyC);
        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;

        return {
          r14_1BobUntouched,
          r14_2PreservedInstallAndZeroSync,
          r14_3Frozen,
          r14_3ConflictErr,
          r14_3LearnerRegErr,
          r14_3AdapterCreateErr,
          r14_3BridgeMismatchErr,
          r14_4OnlyCanonicalLock,
          r14_5TamperRejectedAndTracked,
          r14_5bRetryUiShown,
          r14_5bRetryRecovered,
          r14_6NoModeErr,
          r14_7PublishedAlive,
          r14_8HostBPreserved,
          r14_8EarlyRetractedOwn,
          r14_9FirstAdoptIntact,
          r14_10PreservedAC,
          r14_10ReconciledAll,
          r14_11SaveRefreshFirst,
          r14_11DiscRefreshFirst,
          r14_12Detail: { d12_2Owned, d12_1Cleared, tk12StillQueued, r14_12WithdrewOnUndo },
          r14_12TransferredAndWithdrewOnUndo,
          r14_13IndependentUndoOk,
          r14_14UndoErr,
          r14_14PersistedCompOb: ob14AfterUndo?.kind === 'suspend-compensate' && Boolean(ob14AfterUndo?.eventId),
          r14_16RetryAddBlockedErr,
          r14_16ObStillKept: ob16StillKept,
          r14_16RecoveredLive,
          r14_15WalAtomicOk,
        };
      })()`);

      expect(res.r14_1BobUntouched).toBe(true);
      expect(res.r14_2PreservedInstallAndZeroSync).toBe(true);
      expect(res.r14_3Frozen).toBe(true);
      expect(res.r14_3ConflictErr).toBe('intent-journal-backing-conflict');
      expect(res.r14_3LearnerRegErr).toBe('intent-journal-learner-mismatch');
      expect(res.r14_3AdapterCreateErr).toBe('intent-journal-learner-mismatch');
      expect(res.r14_3BridgeMismatchErr).toBe('intent-journal-learner-mismatch');
      expect(res.r14_4OnlyCanonicalLock).toBe(true);
      expect(res.r14_5TamperRejectedAndTracked).toBe(true);
      expect(res.r14_5bRetryUiShown).toBe(true);
      expect(res.r14_5bRetryRecovered).toBe(true);
      expect(res.r14_6NoModeErr).toBe('shared-host-superseded');
      expect(res.r14_7PublishedAlive).toBe(true);
      expect(res.r14_8HostBPreserved).toBe(true);
      expect(res.r14_8EarlyRetractedOwn).toBe(true);
      expect(res.r14_9FirstAdoptIntact).toBe(true);
      expect(res.r14_10PreservedAC).toBe(true);
      expect(res.r14_10ReconciledAll).toBe(true);
      expect(res.r14_11SaveRefreshFirst).toBe(true);
      expect(res.r14_11DiscRefreshFirst).toBe(true);
      expect(res.r14_12Detail).toEqual({
        d12_2Owned: true,
        d12_1Cleared: true,
        tk12StillQueued: true,
        r14_12WithdrewOnUndo: true,
      });
      expect(res.r14_12TransferredAndWithdrewOnUndo).toBe(true);
      expect(res.r14_13IndependentUndoOk).toBe(true);
      expect(res.r14_14UndoErr).toBe('post-comp-refresh-fail-14');
      expect(res.r14_14PersistedCompOb).toBe(true);
      expect(res.r14_16RetryAddBlockedErr).toBe('comp-blocked-16');
      expect(res.r14_16ObStillKept).toBe(true);
      expect(res.r14_16RecoveredLive).toBe(true);
      expect(res.r14_15WalAtomicOk).toBe(true);

      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 180000);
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
