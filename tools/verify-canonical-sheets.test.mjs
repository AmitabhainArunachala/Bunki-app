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
        // Attempt 2 starts (pending) -> issue a queue-pin DURING warmup!
        const duringWarmupBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        duringWarmupBridge.dispatchIntentAction({ type: 'queue-pin', taskKey: targetKey });
        await new Promise((r) => setTimeout(r, 15));
        // Now resolve Attempt 2 -> pre-warmup pin MUST migrate to realJournal (0 stranded!)
        resolveSecond();
        await new Promise((r) => setTimeout(r, 30));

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
        const req1 = bridge.dispatchIntentAction({ type: 'card-request', surface: '逡巡', reading: 'しゅんじゅん', contextSentence: '彼は逡巡した。' });
        await new Promise((r) => setTimeout(r, 15));
        bridge.dispatchIntentAction({ type: 'undo', targetCmdId: req1.cmdId });
        const statusAfterUndo = Object.values(testJournal.readProjection().cardRequests).find((r) => r.cmdId === req1.cmdId)?.status;
        resolveDeferred();
        await new Promise((r) => setTimeout(r, 20));
        const resurrected = window.__BUNKI_STUDY_BRIDGE__
          .projectDraftsWithIntent(testJournal.readDrafts(), testJournal.readProjection())
          .filter((d) => d.surface === '逡巡');

        // (b) Duplicate identical requests MUST produce ONLY 1 ready draft!
        const dup1 = bridge.dispatchIntentAction({ type: 'card-request', surface: '齟齬', reading: 'そご', contextSentence: '意見に齟齬がある。' });
        bridge.dispatchIntentAction({ type: 'card-request', surface: '齟齬', reading: 'そご', contextSentence: '意見に齟齬がある。' });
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
        const projAfterConfirm = testJournal.readProjection();
        const confirmCmdId = projAfterConfirm.drafts[sogoDrafts[0].draftId]?.cmdId || null;
        const pinnedAfterConfirm = projAfterConfirm.pinnedTaskKeys;
        const catalogAfterConfirm = bridge.getCatalog().map((c) => c.taskKey);

        const footerAfterConfirm = mountFooter();
        const footerUndoBtn = footerAfterConfirm.querySelector('[data-word-action="undo"]');
        const footerUndoTargetCmd = footerUndoBtn?.getAttribute('data-undo-cmd-id') || null;
        footerUndoBtn?.click();
        const projAfterFooterUndo = testJournal.readProjection();

        // (d) Re-confirm, then admit word:齟齬|そご in FSRS -> BOTH footer Undo AND inbox Undo MUST be suppressed!
        mountFooter().querySelector('[data-word-action="draft-add-to-study"]')?.click();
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

  it('verifies Round 4 invariants: learner A/B warm-up isolation, lossless two-pass/ack-gated migration, onReady ordering, exact suppressionId & empty clearedSuppressions digest, createManualCard + homograph separation, persistent cancelled draft, multi-article replica context, entrySeq conflict rejection, cold Poster 丐, official sibling preferred reading, prebuilt stroke listener cleanup, Sources anchors, and Wall chars + 㐆 partial Retry', async () => {
    const { context, page, errors } = await openCorridorPage({ width: 1440, height: 900 });
    try {
      // 1. Item #1 & #2: Learner A/B warm-up isolation + lossless two-pass migration +
      //    rejected append preserves source + confirmed draft stays confirmed +
      //    deferred draft job completes on active journal after adoption!
      const warmupMigrationCheck = await page.evaluate(`(async () => {
        const ij = await import('/vendor/shared-study-engine/client/player/intent-journal.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevLoader = window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__;
        const ls = globalThis.localStorage;
        const cleanPrefix = (prefix) => {
          for (const k of Object.keys(ls)) {
            if (k.startsWith(prefix)) ls.removeItem(k);
          }
        };
        cleanPrefix('bunki.intent-journal.v1:prewarmup:r4:');
        cleanPrefix('bunki.reading-encounters.v1:prewarmup:r4:');
        cleanPrefix('r4-test-');

        // (a) Learner A records a card request & confirms a draft during warm-up, plus starts a deferred job
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));
        let resolveDeferredForA;
        window.bunkiSharedStudyHost = {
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
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => new Promise(() => {});

        const bridgeA = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        bridgeA.dispatchIntentAction({ type: 'card-request', surface: '黎明', reading: 'れいめい', contextSentence: '黎明を迎える。' });
        const reqConfirmed = bridgeA.dispatchIntentAction({ type: 'card-request', surface: '刹那', reading: 'せつな', contextSentence: '刹那の光。' });
        await new Promise((r) => setTimeout(r, 25));
        bridgeA.dispatchIntentAction({
          type: 'draft-confirm',
          draftId: 'draft:' + reqConfirmed.cmdId,
          disposition: 'save-and-study-next',
        });
        bridgeA.addCapture({
          kind: 'unknown',
          surface: '黎明',
          reading: 'れいめい',
          contextTaskKey: 'article:r4-reload',
          contextSentence: '黎明を迎える。',
        });

        // (b) Adopting Learner B's adapter MUST NOT transfer Learner A's entries, drafts, or captures!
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
        };
        await window.__BUNKI_STUDY_BRIDGE__.migratePreWarmupBridgeToAdapter(bridgeA, adapterB);
        await new Promise((r) => setTimeout(r, 20));
        const leakedToB = journalB.readEntries().length + journalB.readDrafts().length + capturesB.length;
        const aStillIntactAfterB = Boolean(ls.getItem('bunki.intent-journal.v1:prewarmup:r4:learner-a'));

        // (c) Rejected append on Learner A's adapter MUST preserve source entries (zero data loss!)
        const failingAdapterA = {
          identity: { environment: 'r4', learner: 'learner-a', installation: 'inst-a' },
          catalog: [],
          backend: {
            readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }),
            capture: async () => Promise.reject(new Error('replica-offline-reject')),
          },
          intentJournal: {
            readEntries: () => [],
            readDrafts: () => [],
            append: () => { throw new Error('dest-append-rejected'); },
            updateDraft: () => { throw new Error('dest-draft-rejected'); },
          },
        };
        await window.__BUNKI_STUDY_BRIDGE__.migratePreWarmupBridgeToAdapter(bridgeA, failingAdapterA);
        await new Promise((r) => setTimeout(r, 20));
        const rawAfterFail = JSON.parse(ls.getItem('bunki.intent-journal.v1:prewarmup:r4:learner-a') || '{}');
        const pendingCapAfterFail = JSON.parse(ls.getItem('bunki.reading-encounters.v1:prewarmup:r4:learner-a:pending-replica') || '[]');

        // (d) Now real Learner A adapter arrives -> migration copies entries, rewrites draft-confirm draftId,
        //     clears pending capture ONLY after ack, AND deferred job completes on active journal A!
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
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapterA);
        await new Promise((r) => setTimeout(r, 30));

        // Resolve the deferred draft job started BEFORE adoption -> must write status:'ready' on journalA!
        resolveDeferredForA();
        await new Promise((r) => setTimeout(r, 30));

        const projA = journalA.readProjection();
        const draftsA = window.__BUNKI_STUDY_BRIDGE__.projectDraftsWithIntent(journalA.readDrafts(), projA);
        const setsunaDraft = draftsA.find((d) => d.surface === '刹那');
        const reimeiDraft = draftsA.find((d) => d.surface === '黎明');
        const pendingCapAfterAck = ls.getItem('bunki.reading-encounters.v1:prewarmup:r4:learner-a:pending-replica');

        // Cleanup
        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));
        cleanPrefix('bunki.intent-journal.v1:prewarmup:r4:');
        cleanPrefix('bunki.reading-encounters.v1:prewarmup:r4:');

        return {
          leakedToB,
          aStillIntactAfterB,
          preservedEntriesAfterFail: (rawAfterFail.entries || []).length,
          preservedCapsAfterFail: pendingCapAfterFail.length,
          setsunaConfirmedAfterAdopt: setsunaDraft?.projectedDisposition || null,
          reimeiStatusAfterAdopt: reimeiDraft?.status || null,
          acceptedCapturesACount: acceptedCapturesA.length,
          pendingCapAfterAck,
        };
      })()`);
      expect(warmupMigrationCheck.leakedToB).toBe(0);
      expect(warmupMigrationCheck.aStillIntactAfterB).toBe(true);
      expect(warmupMigrationCheck.preservedEntriesAfterFail).toBeGreaterThanOrEqual(3);
      expect(warmupMigrationCheck.preservedCapsAfterFail).toBe(1);
      expect(warmupMigrationCheck.setsunaConfirmedAfterAdopt).toBe('save-and-study-next');
      expect(warmupMigrationCheck.reimeiStatusAfterAdopt).toBe('ready');
      expect(warmupMigrationCheck.acceptedCapturesACount).toBe(1);
      expect(warmupMigrationCheck.pendingCapAfterAck).toBeNull();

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
        const reqSeibutsu = bridge.dispatchIntentAction({ type: 'card-request', surface: '生物', reading: 'せいぶつ', contextSentence: '海の生物を調べる。' });
        const reqNamamono = bridge.dispatchIntentAction({ type: 'card-request', surface: '生物', reading: 'なまもの', contextSentence: '夏は生物に気をつける。' });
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
        const cancelReq1 = bridge.dispatchIntentAction({ type: 'card-request', surface: '躊躇', reading: 'ちゅうちょ', contextSentence: '躊躇せずに進む。' });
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
        reopenedBridge.dispatchIntentAction({ type: 'card-request', surface: '躊躇', reading: 'ちゅうちょ', contextSentence: '躊躇せずに進む。' });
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
          requestCardDraft: async (req) => {
            genBCalls += 1;
            return { word: req.surface, surface: req.surface, reading: req.reading, meaning: 'from-b', status: 'ready' };
          },
        };

        // Case (a): A1 starts card-request, then IMMEDIATELY switch to B before microtask starts!
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapterA1);
        const bridgeA1 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        bridgeA1.dispatchIntentAction({ type: 'card-request', surface: '黎明', reading: 'れいめい', contextSentence: 'Aの文。' });
        window.bunkiSharedStudyHost = {
          identity: { environment: 'r5a', learner: 'r5-learner-b', installation: 'inst-b' },
          requestCardDraft: adapterB.requestCardDraft,
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapterB);
        await new Promise((r) => setTimeout(r, 30));

        // Case (b): Pre-warmup A2 starts deferred job, migrates to adapterA2, THEN switch to B while in flight!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.bunkiSharedStudyHost = {
          identity: { environment: 'r5a', learner: 'r5-learner-a2', installation: 'inst-a2' },
          requestCardDraft: (req) => new Promise((res) => {
            resolveA2 = () => res({ word: req.surface, surface: req.surface, reading: req.reading, meaning: 'migrated-a2', status: 'ready' });
          }),
        };
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => new Promise(() => {});
        const bridgePreA2 = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        bridgePreA2.dispatchIntentAction({ type: 'card-request', surface: '刹那', reading: 'せつな', contextSentence: 'A2の文。' });
        await new Promise((r) => setTimeout(r, 15));

        const journalA2 = ij.createLocalIntentJournal({ storage: null, learner: 'r5-learner-a2', installId: 'inst-a2' });
        const adapterA2 = {
          identity: { environment: 'r5a', learner: 'r5-learner-a2', installation: 'inst-a2' },
          catalog: [],
          backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
          intentJournal: journalA2,
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapterA2);
        // Switch away to Learner B BEFORE A2's deferred job finishes!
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
        cleanPrefix('bunki.intent-journal.v1:prewarmup:r5a:');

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
      expect(item1.a2Meaning).toBe('migrated-a2');
      expect(item1.bDraftCount).toBe(0);

      // 2. Items #2 & #3: Quota failure on async destination storage write preserves source entries intact,
      //    stale cmdIdMap hit missing from nextJournal re-appends cleanly, AND chronological
      //    [card-request(1), undo(1), card-request(2)] migrates to status === 'requested' (NOT 'cancelled')!
      const items2And3 = await page.evaluate(`(async () => {
        const ij = await import('/vendor/shared-study-engine/client/player/intent-journal.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevLoader = window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__;
        const ls = globalThis.localStorage;
        const cleanPrefix = (p) => { for (const k of Object.keys(ls)) if (k.startsWith(p)) ls.removeItem(k); };
        cleanPrefix('bunki.intent-journal.v1:prewarmup:r5chron:');

        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.bunkiSharedStudyHost = {
          identity: { environment: 'r5chron', learner: 'chron-learner', installation: 'inst-chron' },
        };
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => new Promise(() => {});

        const preBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const r1 = preBridge.dispatchIntentAction({
          type: 'card-request',
          surface: '齟齬',
          reading: 'そご',
          contextSentence: '意見の齟齬。',
          generateDraft: false,
        });
        preBridge.dispatchIntentAction({ type: 'undo', targetCmdId: r1.cmdId });
        preBridge.dispatchIntentAction({
          type: 'card-request',
          surface: '齟齬',
          reading: 'そご',
          contextSentence: '意見の齟齬。',
          generateDraft: false,
        });
        await preBridge.intentJournal.flush();

        // (a) Destination storage throws QuotaExceededError during async persist -> source MUST NOT be pruned!
        const quotaStorage = {
          getItem: () => null,
          setItem: () => { throw new DOMException('QuotaExceededError', 'QuotaExceededError'); },
          removeItem: () => {},
        };
        const quotaJournal = ij.createLocalIntentJournal({
          storage: quotaStorage,
          storageKey: 'r5-quota-dest',
          learner: 'chron-learner',
          installId: 'inst-chron',
        });
        const quotaAdapter = {
          identity: { environment: 'r5chron', learner: 'chron-learner', installation: 'inst-chron' },
          catalog: [],
          backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
          intentJournal: quotaJournal,
        };
        await window.__BUNKI_STUDY_BRIDGE__.migratePreWarmupBridgeToAdapter(preBridge, quotaAdapter);
        const sourceAfterQuota = JSON.parse(ls.getItem('bunki.intent-journal.v1:prewarmup:r5chron:chron-learner') || '{}');

        // (b) Inject a stale cmdIdMap entry pointing to a nonexistent cmdId in destination, then migrate cleanly!
        const metaKey = 'bunki.intent-journal.v1:prewarmup:r5chron:chron-learner:warmup-meta';
        const metaObj = JSON.parse(ls.getItem(metaKey) || '{}');
        metaObj.cmdIdMap = { 'r5chron:chron-learner': { [r1.cmdId]: 'ghost-missing-cmd-id' } };
        ls.setItem(metaKey, JSON.stringify(metaObj));

        const goodJournal = ij.createLocalIntentJournal({
          storage: null,
          learner: 'chron-learner',
          installId: 'inst-chron',
        });
        const goodAdapter = {
          identity: { environment: 'r5chron', learner: 'chron-learner', installation: 'inst-chron' },
          catalog: [],
          backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
          intentJournal: goodJournal,
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(goodAdapter);
        const reqs = Object.values(goodJournal.readProjection().cardRequests || {});
        const sogoReq = reqs.find((r) => r.surface === '齟齬') || null;
        const sourceAfterGood = ls.getItem('bunki.intent-journal.v1:prewarmup:r5chron:chron-learner');

        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));
        cleanPrefix('bunki.intent-journal.v1:prewarmup:r5chron:');

        return {
          sourceCountAfterQuota: (sourceAfterQuota.entries || []).length,
          destCountAfterQuota: quotaJournal.readEntries().length,
          sogoStatus: sogoReq?.status || null,
          goodEntryTypes: goodJournal.readEntries().map((e) => e.type),
          sourceAfterGood,
        };
      })()`);
      expect(items2And3.sourceCountAfterQuota).toBe(3);
      expect(items2And3.destCountAfterQuota).toBe(0);
      expect(items2And3.sogoStatus).toBe('requested');
      expect(items2And3.goodEntryTypes).toEqual(['card-request', 'undo', 'card-request']);
      expect(items2And3.sourceAfterGood).toBeNull();

      // 3. Item #4: Unbounded pending-captures outbox (501 captures -> #1 NOT dropped!) +
      //    simulated reload before lazy paired host readiness recovers & ack-drains ALL 501 captures
      //    while blocking a different Learner B from stealing them!
      const item4 = await page.evaluate(`(async () => {
        const ij = await import('/vendor/shared-study-engine/client/player/intent-journal.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevLoader = window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__;
        const ls = globalThis.localStorage;
        const cleanPrefix = (p) => { for (const k of Object.keys(ls)) if (k.startsWith(p)) ls.removeItem(k); };
        cleanPrefix('bunki.reading-encounters.v1:prewarmup:prod:paired-learner-');
        cleanPrefix('bunki.intent-journal.v1:prewarmup:prod:paired-learner-');

        // Production-style paired host with verified (environment, learner, pairingId) identity!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.bunkiSharedStudyHost = {
          kind: 'bunki-paired-study/v1',
          identity: { environment: 'prod', learner: 'paired-learner-a', installation: 'r5-pair-reload' },
          pairingId: 'r5-pair-reload',
          withAdapter: () => new Promise(() => {}),
        };
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => new Promise(() => {});
        const pairedBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const pairedScopeKey = pairedBridge.scope.scopeKey;
        for (let i = 1; i <= 501; i += 1) {
          pairedBridge.addCapture({
            id: 'r5-cap-' + i,
            kind: 'lookup',
            surface: '語' + i,
            reading: 'ご',
            contextSentence: '文' + i,
          });
        }
        const pendingKey = 'bunki.reading-encounters.v1:' + pairedScopeKey + ':pending-replica';
        const storedBeforeReload = JSON.parse(ls.getItem(pendingKey) || '[]');

        // Simulate cold reload: clear active bridge cache without passing prevBridge!
        const deliveredA = [];
        const adapterA = {
          identity: { environment: 'prod', learner: 'paired-learner-a', installation: 'r5-pair-reload' },
          pairingId: 'r5-pair-reload',
          catalog: [],
          backend: {
            readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }),
            capture: async (_a, c) => {
              deliveredA.push(c.surface);
              return { kind: 'durable', persisted: true, eventId: 'ev-' + deliveredA.length };
            },
          },
          intentJournal: ij.createLocalIntentJournal({ storage: null, learner: 'paired-learner-a', installId: 'r5-pair-reload' }),
        };
        const deliveredOtherPairSameLearner = [];
        const adapterOtherPair = {
          identity: { environment: 'prod', learner: 'paired-learner-a', installation: 'r5-pair-other' },
          pairingId: 'r5-pair-other',
          catalog: [],
          backend: {
            readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }),
            capture: async (_a, c) => {
              deliveredOtherPairSameLearner.push(c.surface);
              return { kind: 'durable', persisted: true, eventId: 'ev-op-' + deliveredOtherPairSameLearner.length };
            },
          },
          intentJournal: ij.createLocalIntentJournal({ storage: null, learner: 'paired-learner-a', installId: 'r5-pair-other' }),
        };
        const deliveredB = [];
        const adapterB = {
          identity: { environment: 'prod', learner: 'paired-learner-b', installation: 'r5-pair-b' },
          pairingId: 'r5-pair-b',
          catalog: [],
          backend: {
            readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }),
            capture: async (_a, c) => {
              deliveredB.push(c.surface);
              return { kind: 'durable', persisted: true, eventId: 'ev-b-' + deliveredB.length };
            },
          },
          intentJournal: ij.createLocalIntentJournal({ storage: null, learner: 'paired-learner-b', installId: 'r5-pair-b' }),
        };
        const dummy = {
          identity: { environment: 'other', learner: 'other-init', installation: 'inst-o' },
          catalog: [],
          backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
          intentJournal: ij.createLocalIntentJournal({ storage: null, learner: 'other-init', installId: 'inst-o' }),
        };
        const savedHost = window.bunkiSharedStudyHost;
        window.bunkiSharedStudyHost = null;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = dummy;
        window.__BUNKI_STUDY_BRIDGE__.getBridge(); // replaces corridorStudyBridgeCache cleanly (cold reload)
        window.bunkiSharedStudyHost = savedHost;

        // First: Learner B AND same-learner different pairing B arrive BEFORE Pairing A -> BOTH MUST claim 0!
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapterB);
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapterOtherPair);
        // Now exact matching Pairing A arrives -> recovers ALL 501 captures!
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(adapterA);
        const remainingAfterA = ls.getItem(pendingKey);

        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));
        cleanPrefix('bunki.reading-encounters.v1:prewarmup:prod:paired-learner-');
        cleanPrefix('bunki.intent-journal.v1:prewarmup:prod:paired-learner-');

        return {
          pairedScopeKey,
          storedBeforeReloadCount: storedBeforeReload.length,
          firstStoredSurface: storedBeforeReload[0]?.capture?.surface || null,
          deliveredACount: deliveredA.length,
          firstDeliveredA: deliveredA[0] || null,
          lastDeliveredA: deliveredA[deliveredA.length - 1] || null,
          remainingAfterA,
          deliveredBCount: deliveredB.length,
          deliveredOtherPairCount: deliveredOtherPairSameLearner.length,
        };
      })()`);
      expect(item4.pairedScopeKey).toBe('prewarmup:prod:paired-learner-a:r5-pair-reload');
      expect(item4.storedBeforeReloadCount).toBe(501);
      expect(item4.firstStoredSurface).toBe('語1');
      expect(item4.deliveredACount).toBe(501);
      expect(item4.firstDeliveredA).toBe('語1');
      expect(item4.lastDeliveredA).toBe('語501');
      expect(item4.remainingAfterA).toBeNull();
      expect(item4.deliveredBCount).toBe(0);
      expect(item4.deliveredOtherPairCount).toBe(0);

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

        // (a) Pre-warmup confirmed draft for 齟齬／そご
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.bunkiSharedStudyHost = {
          identity: { environment: 'test-r5m', learner: 'test-r5m-learner', installation: 'inst-r5m' },
        };
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => new Promise(() => {});
        const preBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const preReq = preBridge.dispatchIntentAction({
          type: 'card-request',
          surface: '齟齬',
          reading: 'そご',
          contextSentence: '意見の齟齬が生じた。',
          generateDraft: false,
        });
        preBridge.intentJournal.updateDraft('draft:' + preReq.cmdId, {
          draftId: 'draft:' + preReq.cmdId,
          requestCmdId: preReq.cmdId,
          word: '齟齬',
          surface: '齟齬',
          reading: 'そご',
          meaning: 'discrepancy',
          sentenceJa: '意見の齟齬が生じた。',
          taskKey: 'word:齟齬|そご',
          status: 'ready',
        });
        preBridge.dispatchIntentAction({
          type: 'draft-confirm',
          draftId: 'draft:' + preReq.cmdId,
          disposition: 'save-and-study-next',
        });

        // (b) Real createBunkiStudyAdapter with daily permits granted!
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

        // Adopt realAdapter -> pre-warmup confirmed 齟齬 MUST migrate into a real backend manual card!
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(realAdapter);
        await realAdapter.backend.refresh();
        const sogoDraftAfterAdopt = realAdapter.intentJournal.readDrafts().find((d) => d.surface === '齟齬') || null;
        const sogoTaskKey = sogoDraftAfterAdopt?.taskKey || null;
        const queueAfterAdopt = realAdapter.backend.queue({ module: 'kotoba' }).map((e) => e.taskKey);
        const beginSogoAttempt = sogoTaskKey ? realAdapter.begin(sogoTaskKey) : null;

        // Confirm 2 more manual cards (試験語甲, 試験語乙) -> summary('kotoba-master') counts all 3!
        const liveBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const confirmManual = async (surface, reading, meaning, sentenceJa) => {
          const req = liveBridge.dispatchIntentAction({ type: 'card-request', surface, reading, contextSentence: sentenceJa, generateDraft: false });
          const did = 'draft:' + req.cmdId;
          liveBridge.intentJournal.updateDraft(did, { draftId: did, requestCmdId: req.cmdId, word: surface, surface, reading, meaning, sentenceJa, status: 'ready' });
          const conf = await liveBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: did, disposition: 'add-to-study' });
          const d = liveBridge.intentJournal.readDrafts().find((x) => x.draftId === did);
          return { draftId: did, confirmCmdId: conf?.cmdId || null, taskKey: d?.taskKey || null };
        };
        await confirmManual('試験語甲', 'しけんごこう', 'manual word A', '試験語甲の例文。');
        const setsuna = await confirmManual('試験語乙', 'しけんごおつ', 'manual word B', '試験語乙の例文。');
        const summaryWith3 = await realAdapter.summary('kotoba-master');

        // Item #9: Pre-admission Undo on 刹那 MUST withdraw it from backend.queue()!
        await liveBridge.dispatchIntentAction({ type: 'undo', targetCmdId: setsuna.confirmCmdId });
        const queueAfterUndo = realAdapter.backend.queue({ module: 'kotoba' }).map((e) => e.taskKey);
        // Re-confirming 刹那 MUST restore it to backend.queue()!
        await liveBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: setsuna.draftId, disposition: 'add-to-study' });
        const queueAfterReconfirm = realAdapter.backend.queue({ module: 'kotoba' }).map((e) => e.taskKey);

        // Item #10a: Async add-to-study raced with discard preserves terminal discard & keeps card out of queue!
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
        const rRace = racedBridge.dispatchIntentAction({ type: 'card-request', surface: '試験語一', reading: 'しけんごいち', contextSentence: '試験語一の例文。', generateDraft: false });
        const raceDraftId = 'draft:' + rRace.cmdId;
        racedBridge.intentJournal.updateDraft(raceDraftId, {
          draftId: raceDraftId, requestCmdId: rRace.cmdId, word: '試験語一', surface: '試験語一', reading: 'しけんごいち',
          meaning: 'test term one', sentenceJa: '試験語一の例文。', status: 'ready',
        });
        const addPromise = racedBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: raceDraftId, disposition: 'add-to-study' });
        await new Promise((r) => setTimeout(r, 15));
        racedBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: raceDraftId, disposition: 'discard' });
        releaseRacedCreate();
        await addPromise;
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
        const rFail = failBridge.dispatchIntentAction({ type: 'card-request', surface: '会う', reading: 'あう', contextSentence: '駅で会う。', generateDraft: false });
        const failDraftId = 'draft:' + rFail.cmdId;
        failBridge.intentJournal.updateDraft(failDraftId, {
          draftId: failDraftId, requestCmdId: rFail.cmdId, word: '会う', surface: '会う', reading: 'あう',
          meaning: 'to meet', sentenceJa: '駅で会う。', taskKey: 'word:会う|あう', status: 'ready',
        });
        window.__BUNKI_OPEN_ENTRY.open('word', '会う');
        await new Promise((r) => setTimeout(r, 80));
        const failAddBtn = document.querySelector('[data-word-action="draft-add-to-study"]');
        failAddBtn?.click();
        await new Promise((r) => setTimeout(r, 80));
        const toastVisibleText = document.querySelector('#reader-toast')?.textContent || document.querySelector('.reader-toast')?.textContent || '';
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

  it('verifies Round 6 closure invariants: strict (env,learner,pairingId) isolation, serialized migration/generator handoff, single-flight adoption, prefix commit + meta-failure abort, monotonic outbox, host-scoped runtime, direct suppressionId, migrated discard, multi-draft task ownership, reversible discard & non-nested KanjiSheet official readings', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    try {
      await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__BUNKI_STUDY_BRIDGE__?.adoptSharedStudyAdapter), null, {
        timeout: 20000,
      });

      // 1. Items #1, #2, #4: Cross-env isolation (qa/alice vs prod/alice + identity-less host),
      //    serialized generator completion during open destination append, AND single-flight adoption!
      const items124 = await page.evaluate(`(async () => {
        const ij = await import('/vendor/shared-study-engine/client/player/intent-journal.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevLoader = window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__;
        const ls = globalThis.localStorage;
        const cleanPrefix = (p) => { for (const k of Object.keys(ls)) if (k.startsWith(p)) ls.removeItem(k); };
        cleanPrefix('bunki.intent-journal.v1:prewarmup:r6');

        // (a) Item #1: Retained qa/alice bridge MUST NOT deliver sentence to prod/alice OR identity-less host!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => new Promise(() => {});
        window.bunkiSharedStudyHost = {
          identity: { environment: 'r6-qa', learner: 'alice', installation: 'inst-qa' },
        };
        const retainedQaBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const prodCalls = [];
        window.bunkiSharedStudyHost = {
          identity: { environment: 'r6-prod', learner: 'alice', installation: 'inst-prod' },
          requestCardDraft: async (req) => { prodCalls.push(req.contextSentence); return { status: 'ready' }; },
        };
        retainedQaBridge.dispatchIntentAction({
          type: 'card-request',
          surface: '齟齬',
          reading: 'そご',
          contextSentence: 'QA秘密文1',
        });
        await new Promise((r) => setTimeout(r, 25));

        const anonHostCalls = [];
        window.bunkiSharedStudyHost = {
          requestCardDraft: async (req) => { anonHostCalls.push(req.contextSentence); return { status: 'ready' }; },
        };
        retainedQaBridge.dispatchIntentAction({
          type: 'card-request',
          surface: '黎明',
          reading: 'れいめい',
          contextSentence: 'QA秘密文2',
        });
        await new Promise((r) => setTimeout(r, 25));

        // Adopting prod/alice MUST NOT migrate qa/alice entries!
        const prodJournal = ij.createLocalIntentJournal({ storage: null, learner: 'alice', installId: 'inst-prod' });
        const prodAdapter = {
          identity: { environment: 'r6-prod', learner: 'alice', installation: 'inst-prod' },
          catalog: [],
          backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
          intentJournal: prodJournal,
        };
        await window.__BUNKI_STUDY_BRIDGE__.migratePreWarmupBridgeToAdapter(retainedQaBridge, prodAdapter);
        const leakedToProdCount = prodJournal.readEntries().length;

        // (b) Item #2: Hold destination card-request append open while A's generator resolves ->
        //     destination draft MUST end 'ready' (NEVER stale 'pending')!
        let releaseGen;
        let releaseDestAppend;
        let destAppendStarted;
        const destAppendStartedPromise = new Promise((r) => { destAppendStarted = r; });
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.bunkiSharedStudyHost = {
          identity: { environment: 'r6-handoff', learner: 'alice', installation: 'inst-h' },
          requestCardDraft: () => new Promise((res) => {
            releaseGen = () => res({ word: '刹那', surface: '刹那', reading: 'せつな', meaning: 'an instant', status: 'ready' });
          }),
        };
        const handoffBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        handoffBridge.dispatchIntentAction({
          type: 'card-request',
          surface: '刹那',
          reading: 'せつな',
          contextSentence: '刹那の光。',
        });
        await new Promise((r) => setTimeout(r, 15));
        const destHandoffJournal = ij.createLocalIntentJournal({ storage: null, learner: 'alice', installId: 'inst-h' });
        const origAppendAsync = destHandoffJournal.appendAsync.bind(destHandoffJournal);
        const heldDestJournal = {
          ...destHandoffJournal,
          appendAsync: async (type, data) => {
            if (type === 'card-request') {
              destAppendStarted();
              await new Promise((r) => { releaseDestAppend = r; });
            }
            return origAppendAsync(type, data);
          },
        };
        const handoffAdapter = {
          identity: { environment: 'r6-handoff', learner: 'alice', installation: 'inst-h' },
          catalog: [],
          backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
          intentJournal: heldDestJournal,
        };
        const migPromise = window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(handoffAdapter);
        await destAppendStartedPromise;
        // Resolve generator WHILE destination append is still held open!
        releaseGen();
        await new Promise((r) => setTimeout(r, 25));
        // Now release destination append!
        releaseDestAppend();
        await migPromise;
        await new Promise((r) => setTimeout(r, 25));
        const destHandoffDrafts = destHandoffJournal.readDrafts();
        const handoffDraftStatus = destHandoffDrafts[0]?.status || null;
        const handoffDraftMeaning = destHandoffDrafts[0]?.meaning || null;

        // (c) Item #4: Overlapping event + loader adoption MUST deduplicate into 1 destination command!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.bunkiSharedStudyHost = {
          identity: { environment: 'r6-sf', learner: 'alice', installation: 'inst-sf' },
        };
        const sfBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        sfBridge.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:単一' });
        const sfJournal = ij.createLocalIntentJournal({ storage: null, learner: 'alice', installId: 'inst-sf' });
        const sfAdapter = {
          identity: { environment: 'r6-sf', learner: 'alice', installation: 'inst-sf' },
          catalog: [],
          backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
          intentJournal: sfJournal,
        };
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = sfAdapter;
        // Fire event AND call adoptSharedStudyAdapter concurrently!
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(sfAdapter);
        await new Promise((r) => setTimeout(r, 25));
        const sfEntriesCount = sfJournal.readEntries().filter((e) => e.type === 'queue-pin').length;

        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));
        cleanPrefix('bunki.intent-journal.v1:prewarmup:r6');

        return {
          prodCalls,
          anonHostCalls,
          leakedToProdCount,
          handoffDraftStatus,
          handoffDraftMeaning,
          sfEntriesCount,
        };
      })()`);
      expect(items124.prodCalls).toEqual([]);
      expect(items124.anonHostCalls).toEqual([]);
      expect(items124.leakedToProdCount).toBe(0);
      expect(items124.handoffDraftStatus).toBe('ready');
      expect(items124.handoffDraftMeaning).toBe('an instant');
      expect(items124.sfEntriesCount).toBe(1);

      // 2. Items #5, #6, #7: Quota error on warmup-meta aborts pruning; missing mapped undo target
      //    refuses dangling undo; strict prefix break on [req1, undo1, req2]; persisted taskKeyRewriteMap;
      //    502 same-ms monotonic outbox IDs + fail-loud outbox retention!
      const items567 = await page.evaluate(`(async () => {
        const ij = await import('/vendor/shared-study-engine/client/player/intent-journal.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        const prevLoader = window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__;
        const ls = globalThis.localStorage;
        const cleanPrefix = (p) => { for (const k of Object.keys(ls)) if (k.startsWith(p)) ls.removeItem(k); };
        cleanPrefix('bunki.intent-journal.v1:prewarmup:r6p');
        cleanPrefix('bunki.reading-encounters.v1:prewarmup:r6p');

        // (a) Item #5a: Quota error writing warmup-meta MUST abort pruning (source preserved)!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => new Promise(() => {});
        window.bunkiSharedStudyHost = {
          identity: { environment: 'r6p-meta', learner: 'alice', installation: 'inst-m' },
        };
        const metaBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        metaBridge.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:保存' });
        await metaBridge.intentJournal.flush();
        const metaKey = 'bunki.intent-journal.v1:prewarmup:r6p-meta:alice:warmup-meta';
        const srcKey = 'bunki.intent-journal.v1:prewarmup:r6p-meta:alice';
        const origSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
          if (k === metaKey) throw new DOMException('Quota exceeded', 'QuotaExceededError');
          return origSetItem.call(this, k, v);
        };
        const metaDestJournal = ij.createLocalIntentJournal({ storage: null, learner: 'alice', installId: 'inst-m' });
        try {
          await window.__BUNKI_STUDY_BRIDGE__.migratePreWarmupBridgeToAdapter(metaBridge, {
            identity: { environment: 'r6p-meta', learner: 'alice', installation: 'inst-m' },
            catalog: [],
            backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
            intentJournal: metaDestJournal,
          });
        } finally {
          Storage.prototype.setItem = origSetItem;
        }
        const sourceKeptOnMetaQuota = Boolean(ls.getItem(srcKey));

        // (b) Item #5b: Undo retry with missing destination target MUST NOT append dangling undo or prune!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.bunkiSharedStudyHost = {
          identity: { environment: 'r6p-dangle', learner: 'alice', installation: 'inst-d' },
        };
        const dangleBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const dr = dangleBridge.dispatchIntentAction({ type: 'card-request', surface: '仮語', reading: 'かりご', generateDraft: false });
        dangleBridge.dispatchIntentAction({ type: 'undo', targetCmdId: 'nonexistent-target-cmd' });
        await dangleBridge.intentJournal.flush();
        const dangleDestJournal = ij.createLocalIntentJournal({ storage: null, learner: 'alice', installId: 'inst-d' });
        await window.__BUNKI_STUDY_BRIDGE__.migratePreWarmupBridgeToAdapter(dangleBridge, {
          identity: { environment: 'r6p-dangle', learner: 'alice', installation: 'inst-d' },
          catalog: [],
          backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
          intentJournal: dangleDestJournal,
        });
        const danglingUndosInDest = dangleDestJournal.readEntries().filter((e) => e.type === 'undo').length;
        const dangleSrcStillHasUndo = JSON.parse(ls.getItem('bunki.intent-journal.v1:prewarmup:r6p-dangle:alice') || '{"entries":[]}').entries.some((e) => e.type === 'undo');

        // (c) Item #6a: Failing ONLY undo in [req1, undo1, req2] breaks cleanly at undo1 -> retry stays 'requested'!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.bunkiSharedStudyHost = {
          identity: { environment: 'r6p-prefix', learner: 'alice', installation: 'inst-p' },
        };
        const prefixBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const pr1 = prefixBridge.dispatchIntentAction({ type: 'card-request', surface: '順序語', reading: 'じゅんじょご', contextSentence: '文1', generateDraft: false });
        prefixBridge.dispatchIntentAction({ type: 'undo', targetCmdId: pr1.cmdId });
        prefixBridge.dispatchIntentAction({ type: 'card-request', surface: '順序語', reading: 'じゅんじょご', contextSentence: '文1', generateDraft: false });
        await prefixBridge.intentJournal.flush();
        const prefixDest = ij.createLocalIntentJournal({ storage: null, learner: 'alice', installId: 'inst-p' });
        let failUndoOnce = true;
        const origPAppend = prefixDest.appendAsync.bind(prefixDest);
        const flakyUndoJournal = {
          ...prefixDest,
          appendAsync: async (type, data) => {
            if (type === 'undo' && failUndoOnce) { failUndoOnce = false; throw new Error('undo-transient'); }
            return origPAppend(type, data);
          },
        };
        const prefixAdapter = {
          identity: { environment: 'r6p-prefix', learner: 'alice', installation: 'inst-p' },
          catalog: [],
          backend: { readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }) },
          intentJournal: flakyUndoJournal,
        };
        await window.__BUNKI_STUDY_BRIDGE__.migratePreWarmupBridgeToAdapter(prefixBridge, prefixAdapter);
        const afterFirstPrefixCount = prefixDest.readEntries().length;
        // Retry with fresh persisted bridge -> exact chronological order preserved!
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(prefixAdapter);
        const prefixReqStatuses = Object.values(prefixDest.readProjection().cardRequests || {}).map((r) => r.status);

        // (d) Item #6b: Failing trailing queue-pin after createManualCard persists taskKeyRewriteMap -> retry pins real backend taskKey!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.bunkiSharedStudyHost = {
          identity: { environment: 'r6p-tkmap', learner: 'alice', installation: 'inst-tk' },
        };
        const tkBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const tkr = tkBridge.dispatchIntentAction({ type: 'card-request', surface: '再試行語', reading: 'さいしこうご', contextSentence: '例文', generateDraft: false });
        tkBridge.intentJournal.updateDraft('draft:' + tkr.cmdId, {
          draftId: 'draft:' + tkr.cmdId, requestCmdId: tkr.cmdId, word: '再試行語', surface: '再試行語',
          reading: 'さいしこうご', meaning: 'retry word', sentenceJa: '例文', taskKey: 'word:再試行語|さいしこうご', status: 'ready',
        });
        tkBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: 'draft:' + tkr.cmdId, disposition: 'add-to-study', taskKey: 'word:再試行語|さいしこうご' });
        tkBridge.dispatchIntentAction({ type: 'queue-pin', taskKey: 'word:再試行語|さいしこうご' });
        await tkBridge.intentJournal.flush();

        const tkDest = ij.createLocalIntentJournal({ storage: null, learner: 'alice', installId: 'inst-tk' });
        let failPinOnce = true;
        const origTkAppend = tkDest.appendAsync.bind(tkDest);
        const flakyPinJournal = {
          ...tkDest,
          appendAsync: async (type, data) => {
            if (type === 'queue-pin' && failPinOnce) { failPinOnce = false; throw new Error('pin-transient'); }
            return origTkAppend(type, data);
          },
        };
        const realCreatedKey = '["kotoba","manual:r6-retry","vocabulary.read.v1"]';
        const tkAdapter = {
          identity: { environment: 'r6p-tkmap', learner: 'alice', installation: 'inst-tk' },
          catalog: [],
          backend: {
            catalogEntries: () => [],
            readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }),
            createManualCard: async () => ({ kind: 'durable', taskKey: realCreatedKey, reused: false }),
          },
          intentJournal: flakyPinJournal,
        };
        await window.__BUNKI_STUDY_BRIDGE__.migratePreWarmupBridgeToAdapter(tkBridge, tkAdapter);
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(tkAdapter);
        const pinnedAfterRetry = tkDest.readProjection().pinnedTaskKeys;

        // (e) Item #7: 502 captures in EXACT SAME millisecond -> 502 unique IDs & all 502 reach replica;
        //     failed outbox setItem retains capture in memory & exposes outboxPersistError!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.bunkiSharedStudyHost = {
          identity: { environment: 'r6p-ob', learner: 'alice', installation: 'inst-ob' },
          pairingId: 'inst-ob',
        };
        const obBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const origDateNow = Date.now;
        Date.now = () => 1765000000000;
        const sameMsIds = new Set();
        try {
          for (let i = 1; i <= 502; i += 1) {
            const c = obBridge.addCapture({ kind: 'lookup', surface: '同刻' + i, reading: 'どうこく', contextSentence: '文' + i });
            sameMsIds.add(c.id);
          }
        } finally {
          Date.now = origDateNow;
        }
        const obDelivered = [];
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter({
          identity: { environment: 'r6p-ob', learner: 'alice', installation: 'inst-ob' },
          pairingId: 'inst-ob',
          catalog: [],
          backend: {
            readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }),
            capture: async (_a, c) => {
              obDelivered.push(c.surface);
              return { kind: 'durable', persisted: true, eventId: 'ev-ob-' + obDelivered.length };
            },
          },
          intentJournal: ij.createLocalIntentJournal({ storage: null, learner: 'alice', installId: 'inst-ob' }),
        });
        const obRemainingAfter502 = obBridge._peekPendingReplicaCaptures().length;

        // Fail-loud outbox retention on QuotaExceededError
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.bunkiSharedStudyHost = {
          identity: { environment: 'r6p-obq', learner: 'alice', installation: 'inst-obq' },
        };
        const obqBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const obqKey = 'bunki.reading-encounters.v1:prewarmup:r6p-obq:alice:pending-replica';
        Storage.prototype.setItem = function (k, v) {
          if (k === obqKey) throw new DOMException('Quota exceeded', 'QuotaExceededError');
          return origSetItem.call(this, k, v);
        };
        let quotaCap;
        try {
          quotaCap = obqBridge.addCapture({ kind: 'lookup', surface: '保留語', reading: 'ほりゅうご', contextSentence: '文' });
        } finally {
          Storage.prototype.setItem = origSetItem;
        }
        const retainedOnQuota = obqBridge._peekPendingReplicaCaptures().some((x) => x.capture?.surface === '保留語');

        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));
        cleanPrefix('bunki.intent-journal.v1:prewarmup:r6p');
        cleanPrefix('bunki.reading-encounters.v1:prewarmup:r6p');

        return {
          sourceKeptOnMetaQuota,
          danglingUndosInDest,
          dangleSrcStillHasUndo,
          afterFirstPrefixCount,
          prefixReqStatuses,
          pinnedAfterRetry,
          realCreatedKey,
          sameMsUniqueCount: sameMsIds.size,
          obDeliveredCount: obDelivered.length,
          obRemainingAfter502,
          hadOutboxPersistError: Boolean(quotaCap?.outboxPersistError),
          retainedOnQuota,
        };
      })()`);
      expect(items567.sourceKeptOnMetaQuota).toBe(true);
      expect(items567.danglingUndosInDest).toBe(0);
      expect(items567.dangleSrcStillHasUndo).toBe(true);
      expect(items567.afterFirstPrefixCount).toBe(1);
      expect(items567.prefixReqStatuses).toEqual(['requested']);
      expect(items567.pinnedAfterRetry).toContain(items567.realCreatedKey);
      expect(items567.sameMsUniqueCount).toBe(502);
      expect(items567.obDeliveredCount).toBe(502);
      expect(items567.obRemainingAfter502).toBe(0);
      expect(items567.hadOutboxPersistError).toBe(true);
      expect(items567.retainedOnQuota).toBe(true);

      // 3. Item #8: sharedStudyRuntime scopes prepared/in-flight adapters by (host, binding)
      //    AND never publishes stale host A after swap to host B!
      const item8 = await page.evaluate(`(async () => {
        const ssr = await import('/shared-study-runtime.mjs');
        const sss = await import('/shared-study-storage.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const prevAdapter = window.__BUNKI_ACTIVE_STUDY_ADAPTER__;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;

        const dbA = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r6-bind-a-' + Date.now() });
        const dbB = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r6-bind-b-' + Date.now() });
        const bindA = Object.freeze({
          storage: dbA,
          identity: Object.freeze({ environment: 'r6-rt', learner: 'learner-a', installation: 'inst-a', mode: 'fresh' }),
        });
        const bindB = Object.freeze({
          storage: dbB,
          identity: Object.freeze({ environment: 'r6-rt', learner: 'learner-b', installation: 'inst-b', mode: 'fresh' }),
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
        // Switch binding to B on SAME host -> MUST publish B, NEVER stale prepared A!
        activeBind = bindB;
        const gotB = await ssr.sharedStudyRuntime();
        const publishedLearnerAfterB = window.__BUNKI_ACTIVE_STUDY_ADAPTER__?.identity?.learner || null;
        gotB?.backend?.dispose?.();

        // Host swap mid-onReady: Host 1 pauses in onReady, Host 2 takes over and publishes -> Host 1 MUST NOT overwrite Host 2!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        let releaseHost1Ready;
        let host1EnteredReady;
        const host1EnteredPromise = new Promise((r) => { host1EnteredReady = r; });
        const db1 = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r6-swap-1-' + Date.now() });
        const db2 = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-r6-swap-2-' + Date.now() });
        const host1 = {
          withAdapter: async (fn) => fn({
            storage: db1,
            identity: { environment: 'r6-swap', learner: 'stale-1', installation: 'inst-s1', mode: 'fresh' },
          }),
          onReady: async () => { host1EnteredReady(); await new Promise((r) => { releaseHost1Ready = r; }); },
        };
        const host2 = {
          withAdapter: async (fn) => fn({
            storage: db2,
            identity: { environment: 'r6-swap', learner: 'fresh-2', installation: 'inst-s2', mode: 'fresh' },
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
          aRejected,
          gotBLearner: gotB?.identity?.learner || null,
          publishedLearnerAfterB,
          host1RejectedCode: res1?.rejected || null,
          finalPublishedLearner,
        };
      })()`);
      expect(item8.aRejected).toBe(true);
      expect(item8.gotBLearner).toBe('learner-b');
      expect(item8.publishedLearnerAfterB).toBe('learner-b');
      expect(item8.host1RejectedCode).toBe('shared-host-superseded');
      expect(item8.finalPublishedLearner).toBe('fresh-2');

      // 4. Item #9 & Item #15: Explicit-ID clear NEVER clears an unrelated ID-less suppression at same ms;
      //    real record-host returns suppressionIds directly; studied received card with prior undo-auto-add
      //    survives Remove -> Undo -> reconcile; AND collectKanjiOfficialIjiGroups('虞') is non-nested!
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

        // (a) Item #9a: Explicit-ID clear MUST NOT clear an unrelated ID-less suppression at the SAME ms!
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

        // Also check assessment-received reconciliation with explicit-ID clear vs ID-less view suppression!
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

        // Recipient via real record-host: receives assessment, starts/studies card WITH prior undo-auto-add suppression,
        // removes card via suppressAssessmentLearning -> MUST return outcome.suppressionIds directly!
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
        // Mark card as studied AND seed a prior undo-auto-add suppression at earlier timestamp!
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
        // Undo using the DIRECTLY returned suppressionId, restore studiedCard, and reconcile!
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
        // Explicit-ID clear vs ID-less suppression in reconciliation: inject an ID-less suppression at same ms!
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

        // (c) Item #15: KanjiSheet official form collector exposes flat readingBySurface['虞'] === 'おそれ'!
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

      // 5. Items #10, #11, #12, #13: Migrated [add-to-study, discard] withdraws card; concurrent undo+reconfirm;
      //    2 drafts sharing 1 task keep task active until BOTH undone; migration ownership failure does not prune;
      //    live append failure compensates; failed backend suspend keeps undo owner; failed discard recovers!
      const items10To13 = await page.evaluate(`(async () => {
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
        cleanPrefix('bunki.intent-journal.v1:prewarmup:test-r6m');
        cleanPrefix('bunki-shared-study:intent-journal:v1:test-r6m');
        cleanPrefix('bunki.intent-journal.v1:prewarmup:r6m');

        const { content } = await ssc.loadSharedContent();
        const t0 = Date.now();
        const mkAdapter = async (envName, learnerName, instName) => {
          const storage = sss.createSharedStudyStorage({ databaseName: 'bunki-shared-study-' + envName + '-' + Date.now() });
          return ssa.createBunkiStudyAdapter({
            content,
            storage,
            identity: { environment: envName, learner: learnerName, installation: instName, mode: 'fresh' },
            initialize: async ({ store }) => {
              const event = {
                v: 4, id: '@server:1', learner: learnerName, install: '@server', dseq: 1, base: 0,
                ts: t0, epoch: 0, policy: 'nsrs-policy-v1', type: 'permit-grant',
                data: { install: instName, permitIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'], ...eng.dayBounds(t0, 'Asia/Tokyo') },
              };
              await store.reconcile({ events: [{ seq: 1, rt: t0, authority: 'server', event, bodyHash: eng.payloadHash(event) }], head: 1 });
            },
          });
        };

        // (a) Item #10: Migrating [add-to-study, discard] rewrites discard to real taskKey & withdraws card from backend.queue()!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = () => new Promise(() => {});
        window.bunkiSharedStudyHost = {
          identity: { environment: 'test-r6m-disc', learner: 'test-r6-alice', installation: 'inst-d1' },
        };
        const preDiscBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const prd = preDiscBridge.dispatchIntentAction({ type: 'card-request', surface: '破棄移行語', reading: 'はきいこうご', contextSentence: '例文', generateDraft: false });
        const prdDraftId = 'draft:' + prd.cmdId;
        preDiscBridge.intentJournal.updateDraft(prdDraftId, {
          draftId: prdDraftId, requestCmdId: prd.cmdId, word: '破棄移行語', surface: '破棄移行語',
          reading: 'はきいこうご', meaning: 'discarded migrated', sentenceJa: '例文', taskKey: 'word:破棄移行語|はきいこうご', status: 'ready',
        });
        preDiscBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: prdDraftId, disposition: 'add-to-study', taskKey: 'word:破棄移行語|はきいこうご' });
        await preDiscBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: prdDraftId, disposition: 'discard', taskKey: 'word:破棄移行語|はきいこうご' });
        await preDiscBridge.intentJournal.flush();

        const discAdapter = await mkAdapter('test-r6m-disc', 'test-r6-alice', 'inst-d1');
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(discAdapter);
        await discAdapter.backend.refresh();
        const migratedDiscardEntries = discAdapter.intentJournal.readEntries().filter((e) => e.type === 'draft-confirm' && e.data?.disposition === 'discard');
        const migratedDiscardTaskKey = migratedDiscardEntries[0]?.data?.taskKey || null;
        const migratedDiscardInQueue = migratedDiscardTaskKey
          ? discAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === migratedDiscardTaskKey)
          : true;

        // (b) Item #11a: Immediate reconfirm raced during undo serializes cleanly -> card stays active in backend.queue()!
        const liveAdapter = await mkAdapter('test-r6m-live', 'test-r6-alice', 'inst-l1');
        let releaseSlowSuspend;
        let suspendStarted;
        const suspendStartedPromise = new Promise((r) => { suspendStarted = r; });
        const origMutate = liveAdapter.backend.mutate.bind(liveAdapter.backend);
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
        const rRace = liveBridge.dispatchIntentAction({ type: 'card-request', surface: '直列再確認語', reading: 'ちょくれつさいかくにんご', contextSentence: '例文', generateDraft: false });
        const dRace = 'draft:' + rRace.cmdId;
        liveBridge.intentJournal.updateDraft(dRace, {
          draftId: dRace, requestCmdId: rRace.cmdId, word: '直列再確認語', surface: '直列再確認語',
          reading: 'ちょくれつさいかくにんご', meaning: 'serialized reconfirm', sentenceJa: '例文', status: 'ready',
        });
        const firstConf = await liveBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: dRace, disposition: 'add-to-study' });
        const raceTk = firstConf.data.taskKey;
        const undoProm = liveBridge.dispatchIntentAction({ type: 'undo', targetCmdId: firstConf.cmdId });
        await suspendStartedPromise;
        // Fire immediate reconfirm WHILE undo is still awaiting suspend!
        const reconfProm = liveBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: dRace, disposition: 'add-to-study' });
        releaseSlowSuspend();
        await Promise.all([undoProm, reconfProm]);
        await liveAdapter.backend.refresh();
        const reconfDisp = liveAdapter.intentJournal.readProjection().drafts[dRace]?.disposition || null;
        const reconfInQueue = liveAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === raceTk);

        // (c) Item #11b: Two drafts sharing ONE real taskKey -> undoing draft 1 keeps draft 2's card active;
        //     undoing draft 2 afterwards cleanly withdraws it!
        const rs1 = liveBridge.dispatchIntentAction({ type: 'card-request', surface: '共有語', reading: 'きょうゆうご', contextSentence: '文A', generateDraft: false });
        const rs2 = liveBridge.dispatchIntentAction({ type: 'card-request', surface: '共有語', reading: 'きょうゆうご', contextSentence: '文B', generateDraft: false });
        const ds1 = 'draft:' + rs1.cmdId;
        const ds2 = 'draft:' + rs2.cmdId;
        liveBridge.intentJournal.updateDraft(ds1, { draftId: ds1, requestCmdId: rs1.cmdId, word: '共有語', surface: '共有語', reading: 'きょうゆうご', meaning: 'shared', sentenceJa: '文A', status: 'ready' });
        liveBridge.intentJournal.updateDraft(ds2, { draftId: ds2, requestCmdId: rs2.cmdId, word: '共有語', surface: '共有語', reading: 'きょうゆうご', meaning: 'shared', sentenceJa: '文B', status: 'ready' });
        const c1 = await liveBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: ds1, disposition: 'add-to-study' });
        const c2 = await liveBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: ds2, disposition: 'add-to-study' });
        const sharedTk = c1.data.taskKey;
        await liveBridge.dispatchIntentAction({ type: 'undo', targetCmdId: c1.cmdId });
        await liveAdapter.backend.refresh();
        const sharedActiveAfterUndo1 = liveAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === sharedTk);
        await liveBridge.dispatchIntentAction({ type: 'undo', targetCmdId: c2.cmdId });
        await liveAdapter.backend.refresh();
        const sharedActiveAfterUndo2 = liveAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.taskKey === sharedTk);

        // (d) Item #12a: Migration failing final ownership write MUST NOT prune source confirmation!
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = null;
        window.bunkiSharedStudyHost = {
          identity: { environment: 'r6m-own', learner: 'alice', installation: 'inst-o1' },
        };
        const ownPreBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const ro = ownPreBridge.dispatchIntentAction({ type: 'card-request', surface: '所有権語', reading: 'しょゆうけんご', contextSentence: '例文', generateDraft: false });
        const doId = 'draft:' + ro.cmdId;
        ownPreBridge.intentJournal.updateDraft(doId, {
          draftId: doId, requestCmdId: ro.cmdId, word: '所有権語', surface: '所有権語',
          reading: 'しょゆうけんご', meaning: 'owner word', sentenceJa: '例文', taskKey: 'word:所有権語|しょゆうけんご', status: 'ready',
        });
        ownPreBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: doId, disposition: 'add-to-study', taskKey: 'word:所有権語|しょゆうけんご' });
        await ownPreBridge.intentJournal.flush();
        const ownDestJournal = ij.createLocalIntentJournal({ storage: null, learner: 'alice', installId: 'inst-o1' });
        const origOwnUpdate = ownDestJournal.updateDraftAsync.bind(ownDestJournal);
        let failOwnershipOnce = true;
        const flakyOwnJournal = {
          ...ownDestJournal,
          updateDraftAsync: async (did, patch) => {
            if (patch?.backendEligibleByConfirmCmdId && failOwnershipOnce) {
              failOwnershipOnce = false;
              throw new Error('ownership-write-failed');
            }
            return origOwnUpdate(did, patch);
          },
        };
        const ownKey = '["kotoba","manual:r6-own","vocabulary.read.v1"]';
        const ownAdapter = {
          identity: { environment: 'r6m-own', learner: 'alice', installation: 'inst-o1' },
          catalog: [],
          backend: {
            catalogEntries: () => [],
            readProjection: () => ({ tasks: {}, introductions: {}, captures: [] }),
            createManualCard: async () => ({ kind: 'durable', taskKey: ownKey, reused: false }),
          },
          intentJournal: flakyOwnJournal,
        };
        await window.__BUNKI_STUDY_BRIDGE__.migratePreWarmupBridgeToAdapter(ownPreBridge, ownAdapter);
        const ownSourceNotPruned = JSON.parse(ls.getItem('bunki.intent-journal.v1:prewarmup:r6m-own:alice') || '{"entries":[]}').entries.some((e) => e.type === 'draft-confirm');
        // Retry succeeds cleanly without duplicating draft-confirm!
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(ownAdapter);
        const ownConfirmCountAfterRetry = ownDestJournal.readEntries().filter((e) => e.type === 'draft-confirm').length;
        const ownOwnerPersistedAfterRetry = Boolean(ownDestJournal.readDrafts().find((d) => d.backendEligibleByConfirmCmdId));

        // (e) Item #12b: Live confirmation failing append after createManualCard compensates (card absent from backend.queue())!
        let failLiveConfirmOnce = true;
        const origLiveAppend = liveAdapter.intentJournal.appendAsync.bind(liveAdapter.intentJournal);
        const compAdapter = {
          ...liveAdapter,
          intentJournal: {
            ...liveAdapter.intentJournal,
            appendAsync: async (type, data) => {
              if (type === 'draft-confirm' && failLiveConfirmOnce) {
                failLiveConfirmOnce = false;
                throw new Error('confirm-append-failed');
              }
              return origLiveAppend(type, data);
            },
          },
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(compAdapter);
        const compBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const rc = compBridge.dispatchIntentAction({ type: 'card-request', surface: '補償語', reading: 'ほしょうご', contextSentence: '例文', generateDraft: false });
        const dc = 'draft:' + rc.cmdId;
        compBridge.intentJournal.updateDraft(dc, { draftId: dc, requestCmdId: rc.cmdId, word: '補償語', surface: '補償語', reading: 'ほしょうご', meaning: 'compensated', sentenceJa: '例文', status: 'ready' });
        let liveCompThrew = false;
        try {
          await compBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: dc, disposition: 'add-to-study' });
        } catch { liveCompThrew = true; }
        await liveAdapter.backend.refresh();
        const compensatedCardInQueue = liveAdapter.backend.queue({ module: 'kotoba' }).some((e) => e.term === '補償語' || e.form === '補償語');

        // (f) Item #12c: Backend suspend returning { kind: 'failed' } keeps Undo owner intact!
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
        const rfs = fsBridge.dispatchIntentAction({ type: 'card-request', surface: '失敗停止語', reading: 'しっぱいていしご', contextSentence: '例文', generateDraft: false });
        const dfs = 'draft:' + rfs.cmdId;
        fsBridge.intentJournal.updateDraft(dfs, { draftId: dfs, requestCmdId: rfs.cmdId, word: '失敗停止語', surface: '失敗停止語', reading: 'しっぱいていしご', meaning: 'failed suspend', sentenceJa: '例文', status: 'ready' });
        const cfs = await fsBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: dfs, disposition: 'add-to-study' });
        failSuspendAsFailedKind = true;
        let undoFailedThrew = false;
        try {
          await fsBridge.dispatchIntentAction({ type: 'undo', targetCmdId: cfs.cmdId });
        } catch { undoFailedThrew = true; }
        const undoOwnerPreservedOnFail = liveAdapter.intentJournal.readDrafts().find((d) => d.draftId === dfs)?.backendEligibleByConfirmCmdId === cfs.cmdId;

        // (g) Item #13: Failed discard persistence -> storage recovers -> subsequent add-to-study SUCCEEDS!
        let failDiscardOnce = true;
        const origDiscAppend = liveAdapter.intentJournal.appendAsync.bind(liveAdapter.intentJournal);
        const recDiscAdapter = {
          ...liveAdapter,
          intentJournal: {
            ...liveAdapter.intentJournal,
            appendAsync: async (type, data) => {
              if (type === 'draft-confirm' && data?.disposition === 'discard' && failDiscardOnce) {
                failDiscardOnce = false;
                throw new DOMException('Quota exceeded', 'QuotaExceededError');
              }
              return origDiscAppend(type, data);
            },
          },
        };
        await window.__BUNKI_STUDY_BRIDGE__.adoptSharedStudyAdapter(recDiscAdapter);
        const rdBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const rrd = rdBridge.dispatchIntentAction({ type: 'card-request', surface: '回復破棄語', reading: 'かいふくはきご', contextSentence: '例文', generateDraft: false });
        const drd = 'draft:' + rrd.cmdId;
        rdBridge.intentJournal.updateDraft(drd, { draftId: drd, requestCmdId: rrd.cmdId, word: '回復破棄語', surface: '回復破棄語', reading: 'かいふくはきご', meaning: 'recovered discard', sentenceJa: '例文', status: 'ready' });
        let discardPersistThrew = false;
        try {
          await rdBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: drd, disposition: 'discard' });
        } catch { discardPersistThrew = true; }
        const recoveredAddResult = await rdBridge.dispatchIntentAction({ type: 'draft-confirm', draftId: drd, disposition: 'add-to-study' });
        const recoveredAddDisp = liveAdapter.intentJournal.readProjection().drafts[drd]?.disposition || null;

        discAdapter.backend.dispose();
        liveAdapter.backend.dispose();
        window.bunkiSharedStudyHost = prevHost;
        window.__BUNKI_ACTIVE_STUDY_ADAPTER__ = prevAdapter;
        window.__BUNKI_SHARED_STUDY_RUNTIME_LOADER__ = prevLoader;
        window.dispatchEvent(new Event('bunki-shared-study-adapter-ready'));
        cleanPrefix('bunki.intent-journal.v1:prewarmup:test-r6m');
        cleanPrefix('bunki-shared-study:intent-journal:v1:test-r6m');
        cleanPrefix('bunki.intent-journal.v1:prewarmup:r6m');

        return {
          migratedDiscardTaskKey,
          migratedDiscardRewritten: Boolean(migratedDiscardTaskKey && migratedDiscardTaskKey !== 'word:破棄移行語|はきいこうご'),
          migratedDiscardInQueue,
          reconfDisp,
          reconfInQueue,
          sharedActiveAfterUndo1,
          sharedActiveAfterUndo2,
          ownSourceNotPruned,
          ownConfirmCountAfterRetry,
          ownOwnerPersistedAfterRetry,
          liveCompThrew,
          compensatedCardInQueue,
          undoFailedThrew,
          undoOwnerPreservedOnFail,
          discardPersistThrew,
          recoveredAddOk: Boolean(recoveredAddResult?.cmdId),
          recoveredAddDisp,
        };
      })()`);
      expect(items10To13.migratedDiscardRewritten).toBe(true);
      expect(items10To13.migratedDiscardInQueue).toBe(false);
      expect(items10To13.reconfDisp).toBe('add-to-study');
      expect(items10To13.reconfInQueue).toBe(true);
      expect(items10To13.sharedActiveAfterUndo1).toBe(true);
      expect(items10To13.sharedActiveAfterUndo2).toBe(false);
      expect(items10To13.ownSourceNotPruned).toBe(true);
      expect(items10To13.ownConfirmCountAfterRetry).toBe(1);
      expect(items10To13.ownOwnerPersistedAfterRetry).toBe(true);
      expect(items10To13.liveCompThrew).toBe(true);
      expect(items10To13.compensatedCardInQueue).toBe(false);
      expect(items10To13.undoFailedThrew).toBe(true);
      expect(items10To13.undoOwnerPreservedOnFail).toBe(true);
      expect(items10To13.discardPersistThrew).toBe(true);
      expect(items10To13.recoveredAddOk).toBe(true);
      expect(items10To13.recoveredAddDisp).toBe('add-to-study');

      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 120000);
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
