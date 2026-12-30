/* global caches, document, getComputedStyle, navigator, process, structuredClone, window */
/**
 * PR-7 Canonical KanjiSheet & WordSheet, 5,477 Wall Kanji Unlock,
 * Strict V14 Joined Judge, Genuine 3-Client Replica/Intent Golden Parity,
 * Packaged Standalone & Offline PWA Launch, & Learner Journey Quarantine Retirement Suite.
 */
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  lstatSync,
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
import { assertReleaseSuccessor, assertStudySuccessor } from './support/shared-study-successor.mjs';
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

const FROZEN_REDUCER_SHA256 = '642ca6b6759de4cb137b3041670dab5457ad7d600603c58136bd923d14008686';
const PINNED_V14_WORD_EDGES_SHA256 =
  'ce0262e1ce8a37458f41b1ad638133fe94ea6f6f02901a404690970a7b88ad7c';
const PINNED_V14_KANJI_EDGES_SHA256 =
  'de22104bcff1e68bb469fb12e0af34619019aef8a8e27bffc2fb5637466683d0';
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

    window.__RUN_THREE_CLIENT_DRAFT_CONFIRM_GOLDEN__ = async function runThreeClientDraftConfirmGolden(orderName, reconnectOrder) {
      const learner = 'golden-3client-drafts';
      const t0 = Date.parse('2026-12-09T03:00:00.000Z');
      const alphaKey = JSON.stringify(['d-alpha', 'vocabulary.read.v1', 'p-1']);
      const betaKey = JSON.stringify(['d-beta', 'vocabulary.read.v1', 'p-1']);
      const gammaKey = JSON.stringify(['d-gamma', 'vocabulary.read.v1', 'p-1']);
      const deltaKey = JSON.stringify(['d-delta', 'vocabulary.read.v1', 'p-1']);
      const catalog = [
        { taskKey: alphaKey, noteGuid: 'd-alpha', contractId: 'vocabulary.read.v1', passageId: 'p-1', module: 'n2', player: { deckId: 'n2' }, contentRevision: 'rev-1', translationVerified: true, term: '会う', form: '会う', reading: 'あう', meaning: 'to meet', ja: '駅で会う。', en: 'Meet.' },
        { taskKey: betaKey, noteGuid: 'd-beta', contractId: 'vocabulary.read.v1', passageId: 'p-1', module: 'n2', player: { deckId: 'n2' }, contentRevision: 'rev-1', translationVerified: true, term: '開く', form: '開く', reading: 'ひらく', meaning: 'to open', ja: '窓を開く。', en: 'Open.' },
        { taskKey: gammaKey, noteGuid: 'd-gamma', contractId: 'vocabulary.read.v1', passageId: 'p-1', module: 'n2', player: { deckId: 'n2' }, contentRevision: 'rev-1', translationVerified: true, term: '上がる', form: '上がる', reading: 'あがる', meaning: 'to rise', ja: '気温が上がる。', en: 'Rise.' },
        { taskKey: deltaKey, noteGuid: 'd-delta', contractId: 'vocabulary.read.v1', passageId: 'p-1', module: 'n2', player: { deckId: 'n2' }, contentRevision: 'rev-1', translationVerified: true, term: '走る', form: '走る', reading: 'はしる', meaning: 'to run', ja: '公園を走る。', en: 'Run.' },
      ];
      const registry = {
        tasks: catalog,
        notes: catalog.map((c) => ({ noteGuid: c.noteGuid, module: c.module })),
        passages: [{ passageId: 'p-1', sourceJaSha256: 'rev-1' }],
      };
      const serverCanonical = [];
      let fsrsSeq = 0;
      const pushCanonicalServer = (event, authority = 'server') => {
        if (serverCanonical.some((row) => row.event.id === event.id)) return;
        fsrsSeq += 1;
        serverCanonical.push({ seq: fsrsSeq, rt: event.ts, authority, event, bodyHash: payloadHash(event) });
      };
      pushCanonicalServer({
        v: 4, id: '@server:1', learner, install: '@server', dseq: 1, base: 0, ts: t0, epoch: 0,
        policy: 'nsrs-policy-v1', type: 'permit-grant',
        data: { install: 'mac-desktop-1', permitIds: ['p-1', 'p-2', 'p-3', 'p-4'], ...dayBounds(t0, 'Asia/Tokyo') },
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
          return { entries: serverIntents.filter((e) => e.serverSeq > after), headServerSeq: intentSeq, hasMore: false };
        },
      });

      const makeClient = async (name, installId, clockOffsetMs) => {
        let uuidSeq = 0;
        const clientNow = () => t0 + clockOffsetMs;
        const replayEngine = createReplayEngine({ registry, pin: fsrsPin, learner, epoch: 0, timezone: 'Asia/Tokyo' });
        const store = await createFreshStore({
          adapter: createMemoryAdapter(), environment: 'qa', learner,
          newInstallationId: () => installId, now: clientNow,
          codec: { canonicalStringify, payloadHash, validateEvent },
          materialize: ({ canonical, ...options }) => replayEngine.replay(canonical, options),
        });
        await store.reconcile({ events: [...serverCanonical], head: fsrsSeq });
        let backend = null;
        const journal = createLocalIntentJournal({
          storage: makeMemoryStorage(), storageKey: 'draft-golden:' + name + ':' + orderName,
          learner, installId, getFsrsProjection: () => backend?.readProjection?.() || null, now: clientNow,
        });
        backend = await createReplicaBackend({
          store, engine: replayEngine, catalog,
          getIntentProjection: () => journal.readProjection(),
          now: clientNow, uuid: () => installId + '-d-' + ++uuidSeq,
        });
        await backend.refresh();
        return { name, installId, store, backend, journal };
      };

      const mac = await makeClient('mac', 'mac-desktop-1', 1000);
      const iphone = await makeClient('iphone', 'iphone-pwa-1', 2000);
      const bunki = await makeClient('bunki', 'bunki-wordsheet-1', 3000);
      const clients = { mac, iphone, bunki };

      const contentHashFor = (term, reading, meaning, example) =>
        payloadHash({ term, word: term, reading, meaning, example, note: '' });

      // Offline Round 1:
      // - Bunki creates card-requests (0 manual cards created yet!)
      const reqAlpha = await bunki.journal.appendAsync('card-request', { surface: '会う', reading: 'あう', contextTaskKey: null });
      const reqBeta = await bunki.journal.appendAsync('card-request', { surface: '開く', reading: 'ひらく', contextTaskKey: null });
      const reqGamma = await bunki.journal.appendAsync('card-request', { surface: '上がる', reading: 'あがる', contextTaskKey: null });
      const reqDelta = await bunki.journal.appendAsync('card-request', { surface: '走る', reading: 'はしる', contextTaskKey: null });
      const reqOmega = await bunki.journal.appendAsync('card-request', { surface: '齟齬', reading: 'そご', contextTaskKey: null });
      const dAlpha = 'draft:' + reqAlpha.cmdId;
      const dBeta = 'draft:' + reqBeta.cmdId;
      const dGamma = 'draft:' + reqGamma.cmdId;
      const dDelta = 'draft:' + reqDelta.cmdId;
      const dOmega = 'draft:' + reqOmega.cmdId;

      // - Mac confirms: dAlpha -> save (excludes alphaKey), dBeta -> save-and-study-next (pins betaKey Tier 1),
      //   dDelta -> discard (terminal exclusion of deltaKey)
      const saveAlphaCmd = await mac.journal.appendAsync('draft-confirm', {
        draftId: dAlpha, disposition: 'save', taskKey: alphaKey,
        contentHash: contentHashFor('会う', 'あう', 'to meet', '駅で会う。'),
      });
      await mac.journal.appendAsync('draft-confirm', {
        draftId: dBeta, disposition: 'save-and-study-next', taskKey: betaKey,
        contentHash: contentHashFor('開く', 'ひらく', 'to open', '窓を開く。'),
      });
      const discardDeltaCmd = await mac.journal.appendAsync('draft-confirm', {
        draftId: dDelta, disposition: 'discard', taskKey: deltaKey,
        contentHash: contentHashFor('走る', 'はしる', 'to run', '公園を走る。'),
      });

      // - iPhone confirms: dGamma -> add-to-study (Tier 2), dOmega -> save (taskKey: null) then Undo!
      await iphone.journal.appendAsync('draft-confirm', {
        draftId: dGamma, disposition: 'add-to-study', taskKey: gammaKey,
        contentHash: contentHashFor('上がる', 'あがる', 'to rise', '気温が上がる。'),
      });
      const saveOmegaCmd = await iphone.journal.appendAsync('draft-confirm', {
        draftId: dOmega, disposition: 'save', taskKey: null,
        contentHash: contentHashFor('齟齬', 'そご', 'discrepancy', '意見に齟齬が生じた。'),
      });
      await iphone.journal.appendAsync('undo', { targetCmdId: saveOmegaCmd.cmdId });
      // Attempting Undo on terminal discard MUST remain discarded!
      await iphone.journal.appendAsync('undo', { targetCmdId: discardDeltaCmd.cmdId });

      const syncAll = async () => {
        for (let round = 0; round < 2; round += 1) {
          for (const key of reconnectOrder) {
            const c = clients[key];
            const state = await c.store.readState();
            for (const row of Object.values(state.local || {}).sort((a, b) => (a.event.dseq || 0) - (b.event.dseq || 0))) {
              pushCanonicalServer(row.event, 'device');
            }
            await c.store.reconcile({ events: [...serverCanonical], head: fsrsSeq });
            await c.backend.refresh();
            await c.journal.sync({ syncClient: intentSyncClientFor(c.installId) });
            await c.backend.refresh();
          }
        }
      };

      await syncAll();

      // Round 2: Mac undoes dAlpha's 'save' (bringing alphaKey back to Tier 2), while Bunki explicitly
      // confirms dOmega as 'add-to-study' with a real manual card created via replica-backend!
      await mac.journal.appendAsync('undo', { targetCmdId: saveAlphaCmd.cmdId });
      const createdOmega = await bunki.backend.createManualCard({
        word: '齟齬', reading: 'そご', meaning: 'discrepancy', example: '意見に齟齬が生じた。', note: '',
      });
      await bunki.journal.appendAsync('draft-confirm', {
        draftId: dOmega, disposition: 'add-to-study', taskKey: createdOmega.taskKey,
        contentHash: contentHashFor('齟齬', 'そご', 'discrepancy', '意見に齟齬が生じた。'),
      });

      await syncAll();

      const summary = {};
      for (const name of ['mac', 'iphone', 'bunki']) {
        const c = clients[name];
        const fsrsProj = c.backend.readProjection();
        const intentProj = c.journal.readProjection();
        const ordered = orderNewCardQueue(c.backend.catalogEntries(), intentProj, fsrsProj).ordered.map((x) => x.taskKey);
        const draftByLabel = {
          alpha: intentProj.drafts[dAlpha] ? { disposition: intentProj.drafts[dAlpha].disposition, taskKey: intentProj.drafts[dAlpha].taskKey } : null,
          beta: intentProj.drafts[dBeta] ? { disposition: intentProj.drafts[dBeta].disposition, taskKey: intentProj.drafts[dBeta].taskKey } : null,
          gamma: intentProj.drafts[dGamma] ? { disposition: intentProj.drafts[dGamma].disposition, taskKey: intentProj.drafts[dGamma].taskKey } : null,
          delta: intentProj.drafts[dDelta] ? { disposition: intentProj.drafts[dDelta].disposition, taskKey: intentProj.drafts[dDelta].taskKey } : null,
          omega: intentProj.drafts[dOmega] ? { disposition: intentProj.drafts[dOmega].disposition, taskKey: intentProj.drafts[dOmega].taskKey } : null,
        };
        const projectionSha256 = await sha256Hex(canonicalStringify({
          tasks: fsrsProj.tasks,
          introductions: fsrsProj.introductions,
          manualCards: fsrsProj.manualCards,
          drafts: intentProj.drafts,
          pinnedTaskKeys: intentProj.pinnedTaskKeys,
          excludedTaskKeys: intentProj.excludedTaskKeys,
          ordered,
        }));
        const semanticSha256 = await sha256Hex(canonicalStringify({
          tasks: fsrsProj.tasks,
          introductions: fsrsProj.introductions,
          manualCards: fsrsProj.manualCards,
          draftByLabel,
          pinnedTaskKeys: intentProj.pinnedTaskKeys,
          excludedTaskKeys: intentProj.excludedTaskKeys,
          ordered,
        }));
        summary[name] = {
          ordered,
          pinnedTaskKeys: intentProj.pinnedTaskKeys,
          excludedTaskKeys: intentProj.excludedTaskKeys,
          draftDispositions: Object.fromEntries(
            Object.entries(intentProj.drafts).map(([k, v]) => [k, { disposition: v.disposition, taskKey: v.taskKey }]),
          ),
          manualCardKeys: Object.values(fsrsProj.manualCards || {}).map((m) => m.taskKey),
          admittedCount: Object.keys(fsrsProj.introductions || {}).length,
          projectionSha256,
          semanticSha256,
        };
        c.backend.dispose();
      }
      return { alphaKey, betaKey, gammaKey, deltaKey, omegaKey: createdOmega.taskKey, dAlpha, dBeta, dGamma, dDelta, dOmega, summary };
    };
  </script>
</body>
</html>`;

function startCorridorServer(rootDir = CORRIDOR, { useCompiledModules = true } = {}) {
  const compiled = useCompiledModules
    ? new Map(
        buildCorridorModules(REPO).map((entry) => [entry.path.replace(/^\/+/, ''), entry.bytes]),
      )
    : new Map();
  return new Promise((resolvePromise, reject) => {
    const server = createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (urlPath === '/__pr7_3client.html') {
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(THREE_CLIENT_HARNESS_HTML);
        return;
      }
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      if (useCompiledModules && rel === 'build-identity.json') {
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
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
    expect(report.metrics.wordEdges).toBe(8276);
    expect(report.metrics.wordEdgesSha256).toBe(PINNED_V14_WORD_EDGES_SHA256);
    expect(report.metrics.kanjiEdges).toEqual({
      sameKun: 526,
      confused: 582,
      similarSound: 788,
      total: 1896,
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
        cpSync(
          join(DATA, 'proprietary_safe/sky-sem.json'),
          join(dir, 'proprietary_safe/sky-sem.json'),
        );
        cpSync(join(DATA, 'gov_cc_by/iji-dokun'), join(dir, 'gov_cc_by/iji-dokun'), {
          recursive: true,
        });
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
      const semDrop = JSON.parse(
        readFileSync(join(dirDrop, 'proprietary_safe/sky-sem.json'), 'utf8'),
      );
      semDrop.sem = semDrop.sem.slice(50);
      writeFileSync(join(dirDrop, 'proprietary_safe/sky-sem.json'), JSON.stringify(semDrop));
      expectFailExit2(dirDrop);

      // Negative control C: strip noEndorsement from official iji-dokun
      const dirIji = copySubset('iji');
      const ijiTamper = JSON.parse(
        readFileSync(join(dirIji, 'gov_cc_by/iji-dokun/in-the-sky.json'), 'utf8'),
      );
      delete ijiTamper.noEndorsement;
      writeFileSync(join(dirIji, 'gov_cc_by/iji-dokun/in-the-sky.json'), JSON.stringify(ijiTamper));
      expectFailExit2(dirIji);

      // Negative control D (count-preserving): mutate kanji edge 一 -> 人 to 一 -> 会
      const dirKanjiSub = copySubset('kanji-sub');
      const nearKanjiSub = JSON.parse(
        readFileSync(join(dirKanjiSub, 'share_alike/near.json'), 'utf8'),
      );
      expect(nearKanjiSub.kanji['一'].sameKun[0][0]).toBe('人');
      nearKanjiSub.kanji['一'].sameKun[0][0] = '会';
      writeFileSync(join(dirKanjiSub, 'share_alike/near.json'), JSON.stringify(nearKanjiSub));
      expectFailExit2(dirKanjiSub);

      // Negative control E (count-preserving): reassign 会う|あう official record to 上がる|あがる
      const dirIjiSub = copySubset('iji-sub');
      const ijiSub = JSON.parse(
        readFileSync(join(dirIjiSub, 'gov_cc_by/iji-dokun/in-the-sky.json'), 'utf8'),
      );
      expect(ijiSub.byWordReading['会う|あう']).toBeTruthy();
      expect(ijiSub.byWordReading['上がる|あがる']).toBeTruthy();
      ijiSub.byWordReading['会う|あう'] = structuredClone(ijiSub.byWordReading['上がる|あがる']);
      writeFileSync(join(dirIjiSub, 'gov_cc_by/iji-dokun/in-the-sky.json'), JSON.stringify(ijiSub));
      expectFailExit2(dirIjiSub);

      // Negative control F (official sibling target tamper): drop 尊い from 貴い|とうとい's others!
      const dirIjiSibling = copySubset('iji-sibling');
      const ijiSib = JSON.parse(
        readFileSync(join(dirIjiSibling, 'gov_cc_by/iji-dokun/in-the-sky.json'), 'utf8'),
      );
      const toutoi = ijiSib.byWordReading['貴い|とうとい'];
      expect(toutoi).toBeTruthy();
      const origOthersLen = toutoi.others.length;
      toutoi.others = toutoi.others.filter(
        (o) => !String(o.written || o.surface || '').includes('尊'),
      );
      expect(toutoi.others.length).toBeLessThan(origOthersLen);
      writeFileSync(
        join(dirIjiSibling, 'gov_cc_by/iji-dokun/in-the-sky.json'),
        JSON.stringify(ijiSib),
      );
      expectFailExit2(dirIjiSibling);

      // Negative control G (Item #14 single-target rendered sibling tamper): remove ONLY 尊い from
      // `surface` and `inTheSky` while RETAINING `written` — WordSheet would stop rendering 尊い,
      // so the judge MUST fail non-zero!
      const dirIjiSingleTarget = copySubset('iji-single-target');
      const ijiSingle = JSON.parse(
        readFileSync(join(dirIjiSingleTarget, 'gov_cc_by/iji-dokun/in-the-sky.json'), 'utf8'),
      );
      const toutoiSingle = ijiSingle.byWordReading['貴い|とうとい'];
      const mikotoOther = toutoiSingle?.others?.find((o) =>
        String(o.written || '').includes('尊い'),
      );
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
      writeFileSync(
        join(dirIjiSingleTarget, 'gov_cc_by/iji-dokun/in-the-sky.json'),
        JSON.stringify(ijiSingle),
      );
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
    const kanjiIndexes = JSON.parse(
      readFileSync(join(DATA, 'share_alike/kanji-indexes.json'), 'utf8'),
    );
    const strokes = JSON.parse(
      readFileSync(join(DATA, 'share_alike/strokes.json'), 'utf8'),
    ).strokes;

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
    const ijiSky = JSON.parse(
      readFileSync(join(DATA, 'gov_cc_by/iji-dokun/in-the-sky.json'), 'utf8'),
    );
    const ijiEntries = JSON.parse(
      readFileSync(join(DATA, 'gov_cc_by/iji-dokun/entries.json'), 'utf8'),
    );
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
      await page.waitForFunction(
        () => typeof window.__RUN_THREE_CLIENT_GOLDEN__ === 'function',
        null,
        {
          timeout: 15000,
        },
      );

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

  it('converges across Mac, iPhone, and Bunki on card-request, save, add-to-study, save-and-study-next, discard & undo with frozen reducerSha256', async () => {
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
      await page.waitForFunction(
        () => typeof window.__RUN_THREE_CLIENT_DRAFT_CONFIRM_GOLDEN__ === 'function',
        null,
        {
          timeout: 15000,
        },
      );
      const orderA = await page.evaluate(() =>
        window.__RUN_THREE_CLIENT_DRAFT_CONFIRM_GOLDEN__('draft-order-A', [
          'mac',
          'iphone',
          'bunki',
        ]),
      );
      const orderB = await page.evaluate(() =>
        window.__RUN_THREE_CLIENT_DRAFT_CONFIRM_GOLDEN__('draft-order-B', [
          'bunki',
          'iphone',
          'mac',
        ]),
      );
      for (const run of [orderA, orderB]) {
        const macSum = run.summary.mac;
        for (const name of ['mac', 'iphone', 'bunki']) {
          const client = run.summary[name];
          expect(client.admittedCount).toBe(0);
          expect(client.pinnedTaskKeys).toEqual([run.betaKey]);
          expect(client.excludedTaskKeys).toEqual([run.deltaKey]);
          expect(client.ordered[0]).toBe(run.betaKey);
          expect(client.ordered).toContain(run.alphaKey);
          expect(client.ordered).toContain(run.gammaKey);
          expect(client.ordered).toContain(run.omegaKey);
          expect(client.ordered).not.toContain(run.deltaKey);
          expect(client.draftDispositions[run.dAlpha]).toBeUndefined();
          expect(client.draftDispositions[run.dBeta]).toEqual({
            disposition: 'save-and-study-next',
            taskKey: run.betaKey,
          });
          expect(client.draftDispositions[run.dGamma]).toEqual({
            disposition: 'add-to-study',
            taskKey: run.gammaKey,
          });
          expect(client.draftDispositions[run.dDelta]).toEqual({
            disposition: 'discard',
            taskKey: run.deltaKey,
          });
          expect(client.draftDispositions[run.dOmega]).toEqual({
            disposition: 'add-to-study',
            taskKey: run.omegaKey,
          });
          expect(client.manualCardKeys).toEqual([run.omegaKey]);
          expect(client.projectionSha256).toBe(macSum.projectionSha256);
        }
      }
      expect(orderA.summary.mac.semanticSha256).toBe(orderB.summary.mac.semanticSha256);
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
    await page.waitForFunction(
      () => !!window.__BUNKI_OPEN_ENTRY && !!window.__BUNKI_STUDY_BRIDGE__,
      null,
      {
        timeout: 20000,
      },
    );
    await page.waitForFunction(
      () =>
        window.__BUNKI_OPEN_ENTRY.has('kanji', '織') &&
        window.__BUNKI_OPEN_ENTRY.has('word', '会う'),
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
      expect(wallUnlocked).toEqual({
        view: 'drift',
        hasGai: true,
        hasAstralShika: true,
        hasHagu: true,
      });

      await page.evaluate(() => {
        window.__BUNKI_OPEN_ENTRY.open('kanji', '丐');
      });
      await page.waitForSelector('#sheet .canonical-kanji-sheet[data-canonical-kanji-sheet="丐"]', {
        timeout: 15000,
      });
      // Wait for async Wall/index lookup to resolve and enable #sheet-take Save button!
      await page.waitForFunction(
        () => {
          const takeBtn = document.getElementById('sheet-take');
          return Boolean(takeBtn && !takeBtn.disabled);
        },
        null,
        { timeout: 15000 },
      );

      const unstroked = await page.evaluate(() => {
        const sheet = document.getElementById('sheet');
        const glyph = sheet.querySelector('.kj-glyph.hero-glyph');
        return {
          glyphSize: parseFloat(getComputedStyle(glyph).fontSize),
          missingMsg:
            sheet.querySelector('[data-kanji-stroke-missing="true"]')?.textContent?.trim() || '',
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
      await page.waitForFunction(() => document.body.dataset.view === 'drift', null, {
        timeout: 10000,
      });
      await page.evaluate(() => window.__BUNKI_OPEN_ENTRY.open('kanji', '職'));
      await page.waitForSelector('#sheet .canonical-kanji-sheet[data-canonical-kanji-sheet="職"]', {
        timeout: 15000,
      });
      await page.waitForSelector('#sheet [data-family-edge="戠:phonetic-component-of:職"]', {
        timeout: 15000,
      });

      const shokuMetrics = await page.evaluate(() => {
        const sheet = document.getElementById('sheet');
        const visibleFlatLists = [
          ...sheet.querySelectorAll('[data-kanji-listed-components]'),
        ].filter((el) => !el.hidden && getComputedStyle(el).display !== 'none').length;
        return {
          hasStructureInspector: !!sheet.querySelector('[data-kanji-structure]'),
          hasCuratedFamilyEdge: !!sheet.querySelector(
            '[data-family-edge="戠:phonetic-component-of:職"]',
          ),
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
        const visibleComponentLists = [
          ...sheet.querySelectorAll(
            '[data-kanji-components-single], [data-kanji-listed-components]',
          ),
        ].filter((el) => !el.hidden && getComputedStyle(el).display !== 'none').length;
        const booksFold = sheet.querySelector('#kanji-books');
        const officialFold = sheet.querySelector('[data-official-iji-dokun="kanji"]');
        const nearSec = sheet.querySelector('[data-kanji-near-section="true"]');
        const sourcesFolds = sheet.querySelectorAll(':scope > details.entry-sources');
        const sourcesText = sourcesFolds[0]?.textContent || '';
        const strokesDoor = sheet.querySelector('#strokes-door');
        const newBadgeDoors = [...sheet.querySelectorAll('.lens-door, #kanji-world-door')].map(
          (el) => getComputedStyle(el, '::after').content,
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
          ? [...officialFold.querySelectorAll('article.official-iji-card')].map(
              (el) => el.dataset.ijiGroupId || '',
            )
          : [];
        const officialMatchRoles = officialFold
          ? [...officialFold.querySelectorAll('article.official-iji-card')].map(
              (el) => el.dataset.ijiMatchRole || '',
            )
          : [];
        return {
          glyphSize,
          minSecondarySize,
          secondaryCount: secondaryTiles.length,
          visibleComponentLists,
          hasStrokePlayer: !!sheet.querySelector(
            '[data-stroke-player], .kj-stroke-player-mount svg',
          ),
          hasStrokesDoor: !!strokesDoor,
          strokesDoorSvgCount: strokesDoor ? strokesDoor.querySelectorAll('svg').length : -1,
          hasOfficialFold: !!officialFold,
          officialSeparateFromNear:
            officialFold && nearSec ? !nearSec.contains(officialFold) : true,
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
            sourcesFolds[0]?.querySelector(
              'a[href="https://creativecommons.org/licenses/by/4.0/legalcode"]',
            ),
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
      expect([...kaiMetrics.officialGroupIds].sort()).toEqual([
        '004',
        '030',
        '067',
        '101',
        '104',
        '105',
        '108',
      ]);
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
        () =>
          !document.querySelector('#sheet .canonical-kanji-sheet[data-canonical-kanji-sheet="開"]'),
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
      // The page itself writes with the brush: the plain line diagram is only a fallback and a stepping aid.
      await page.waitForFunction(
        () =>
          document.querySelector('#sheet .kj-stroke-player-mount')?.dataset.tierActive ===
            'lbm-still' &&
          !!document.querySelector('#sheet .kj-stroke-player-mount canvas.sp-ink-canvas') &&
          !document.querySelector('#sheet .kj-stroke-player-mount .sp-stroke-num'),
        null,
        { timeout: 10000 },
      );
      const playBtn = page.locator('#sheet .kj-stroke-player-mount [data-sp-act="toggle-play"]');
      const beforePlay = await playBtn.textContent();
      await playBtn.click();
      await page.waitForFunction(
        (prev) => {
          const b = document.querySelector(
            '#sheet .kj-stroke-player-mount [data-sp-act="toggle-play"]',
          );
          const counter =
            document.querySelector('#sheet .kj-stroke-player-mount .sp-counter')?.textContent || '';
          return Boolean(
            b &&
            (b.textContent !== prev ||
              b.getAttribute('aria-pressed') === 'true' ||
              /\d+\/\d+/.test(counter)),
          );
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
        const mockAdapter = {
          catalog: [
            {
              taskKey: 'vocab:hiraku',
              term: '開く',
              form: '開く',
              reading: 'ひらく',
              entrySeq: '1589700',
            },
          ],
        };
        const hitHiraku = window.__BUNKI_STUDY_BRIDGE__.resolveTargetTaskKeyFor(
          mockAdapter,
          bridge.intentJournal,
          '開く',
          'ひらく',
          null,
        );
        const missAku = window.__BUNKI_STUDY_BRIDGE__.resolveTargetTaskKeyFor(
          mockAdapter,
          bridge.intentJournal,
          '開く',
          'あく',
          null,
        );
        const hitHirakuSeq = window.__BUNKI_STUDY_BRIDGE__.resolveTargetTaskKeyFor(
          mockAdapter,
          bridge.intentJournal,
          '開く',
          'ひらく',
          '1589700',
        );
        const missAkuSeq = window.__BUNKI_STUDY_BRIDGE__.resolveTargetTaskKeyFor(
          mockAdapter,
          bridge.intentJournal,
          '開く',
          'あく',
          '1589700',
        );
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
        readyActions: document.querySelectorAll(
          '[data-draft-id="draft-ready-1"] [data-draft-disposition]',
        ).length,
        pendingActions: document.querySelectorAll(
          '[data-draft-id="draft-pending-2"] [data-draft-disposition]',
        ).length,
        failedActions: document.querySelectorAll(
          '[data-draft-id="draft-failed-3"] [data-draft-disposition]',
        ).length,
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
        await page.click(
          `[data-draft-id="draft-ready-1"] [data-draft-disposition="${disposition}"]`,
        );
        await page.waitForSelector('[data-draft-id="draft-ready-1"] [data-draft-undo="true"]', {
          timeout: 5000,
        });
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
          const review = window.__KAIRO_SRS__.today().keys;
          const wishKey = proj.drafts['draft-ready-1']?.taskKey ?? null;
          return { badge, catalogKeys, pinnedKeys: proj.pinnedTaskKeys, ordered, review, wishKey };
        });
        expect(dispCheck.badge).not.toContain('save-and-study-next');
        expect(dispCheck.badge).not.toContain('add-to-study');
        if (dispCheck.badge.match(/^[A-Za-z]/)) {
          expect(dispCheck.badge).toBe(expectedEnBadge);
        }
        // each of the three keeps the word first: its card stands started in the record, and Review serves it
        const keptRow = (record) =>
          record.taken.find((row) => row.t === 'word' && row.id === '邂逅');
        expect(Number.isFinite(keptRow(await readAppRecord(page))?.started)).toBe(true);
        expect(dispCheck.review).toEqual(['word:邂逅']);
        // the card is the word's own, so a wish that names a card names that one, never the word with its reading
        expect(dispCheck.catalogKeys).toContain('word:邂逅');
        expect(dispCheck.wishKey).toBe(disposition === 'save' ? null : 'word:邂逅');
        if (disposition === 'save-and-study-next') {
          expect(dispCheck.pinnedKeys).toContain('word:邂逅');
          expect(dispCheck.ordered[0]).toBe('word:邂逅');
        }
        await page.click('[data-draft-id="draft-ready-1"] [data-draft-undo="true"]');
        await page.waitForFunction(
          () =>
            document.querySelectorAll('[data-draft-id="draft-ready-1"] [data-draft-disposition]')
              .length === 4,
          null,
          { timeout: 5000 },
        );
        const afterUndo = await page.evaluate(() => {
          const bridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
          return {
            keys: [
              ...bridge.getCatalog().map((c) => c.taskKey),
              ...bridge.intentJournal.readProjection().pinnedTaskKeys,
            ],
            review: window.__KAIRO_SRS__.today().keys,
          };
        });
        expect(keptRow(await readAppRecord(page))).toBeUndefined();
        expect(afterUndo.review).toEqual([]);
        for (const key of ['word:邂逅', 'word:邂逅|かいこう'])
          expect(afterUndo.keys).not.toContain(key);
      }
      await page.click('[data-draft-id="draft-ready-discard"] [data-draft-disposition="discard"]');
      await page.waitForFunction(
        () =>
          document.querySelectorAll(
            '[data-draft-id="draft-ready-discard"] [data-draft-disposition]',
          ).length === 0,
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
        const encRows = sheet.querySelectorAll(
          '[data-word-encounters-section="true"] .ws-encounter-row',
        );
        const kanjiGlyphs = [
          ...sheet.querySelectorAll('.ws-tile-word, .entry-row .row-glyph, .official-iji-surface'),
        ];
        const minKanjiSize = kanjiGlyphs.length
          ? Math.min(...kanjiGlyphs.map((el) => parseFloat(getComputedStyle(el).fontSize)))
          : 0;
        const footerRect = footer.getBoundingClientRect();
        const sourcesEl = sheet.querySelector(':scope > details.entry-sources');
        const sourcesSummaryRect =
          sourcesEl?.querySelector('summary')?.getBoundingClientRect() || null;
        const sourcesText = sourcesEl?.textContent || '';

        const rectsOverlap = (a, b) =>
          Boolean(
            a &&
            b &&
            a.width > 0 &&
            b.width > 0 &&
            a.left < b.right &&
            b.left < a.right &&
            a.top < b.bottom &&
            b.top < a.bottom,
          );
        const protoRail = document.querySelector('#bunki-prototype-root .pl-rail');
        const reportRail = document.querySelector('#bunki-reports-root .br-rail');
        const protoOverlap = protoRail
          ? rectsOverlap(protoRail.getBoundingClientRect(), footerRect)
          : false;
        const reportOverlap = reportRail
          ? rectsOverlap(reportRail.getBoundingClientRect(), footerRect)
          : false;

        return {
          footerSticky: getComputedStyle(footer).position === 'sticky',
          footerWithinViewport: footerRect.right <= window.innerWidth + 1,
          protoOverlap,
          reportOverlap,
          sourcesAboveFooter: Boolean(
            sourcesSummaryRect && sourcesSummaryRect.bottom <= footerRect.top + 2,
          ),
          overflowPx: document.documentElement.scrollWidth - window.innerWidth,
          hasNearSec: !!nearSec,
          hasOfficialFold: !!officialFold,
          officialSeparateFromNear:
            officialFold && nearSec ? !nearSec.contains(officialFold) : true,
          officialTitle:
            officialFold?.querySelector('.official-iji-title')?.textContent?.trim() || '',
          officialExamplesText: [
            ...(officialFold?.querySelectorAll('.official-iji-examples') || []),
          ]
            .map((e) => e.textContent.trim())
            .filter(Boolean)
            .join(' | '),
          officialSplitButtons: officialFold
            ? officialFold.querySelectorAll('.official-iji-link-btn').length
            : 0,
          officialHasNoInlineLegal: !(officialFold?.textContent || '').includes('CC BY 4.0'),
          sourcesCount: sheet.querySelectorAll(':scope > details.entry-sources').length,
          sourcesHasCcBy: sourcesText.includes('CC BY 4.0'),
          sourcesHasCcByUrl: Boolean(
            sourcesEl?.querySelector(
              'a[href="https://creativecommons.org/licenses/by/4.0/legalcode"]',
            ),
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

      // Epistemic familiarity tap (`unknown`), then Make a card: this page's own Save. The word is a started card in the
      // record and in Review at once, no card to check is asked for, and the news of the Save takes it back
      await page.click('[data-familiarity-tap="unknown"]');
      await page.waitForSelector('[data-familiarity-tap="unknown"][aria-pressed="true"]', {
        timeout: 5000,
      });
      const madeCard = async () => ({
        row: (await readAppRecord(page)).taken.find((row) => row.t === 'word' && row.id === '会う'),
        ...(await page.evaluate(() => ({
          review: window.__KAIRO_SRS__.today().keys,
          requests: window.__BUNKI_STUDY_BRIDGE__
            .getBridge()
            .intentJournal.readEntries()
            .filter((entry) => entry.type === 'card-request').length,
        }))),
      });
      const beforeCard = await madeCard();
      expect(beforeCard.row).toBeUndefined();
      await page.click('[data-word-action="make-card"]');
      await expect
        .poll(async () => (await madeCard()).review, { timeout: 5000 })
        .toEqual(['word:会う']);
      const afterCard = await madeCard();
      expect(Number.isFinite(afterCard.row?.started)).toBe(true);
      expect(afterCard.requests).toBe(beforeCard.requests);
      await expect.poll(() => page.locator('[data-word-action="make-card"]').count()).toBe(0);
      // the news stands in the bar at the bottom, or in the toast where there is no bar
      await page
        .locator('#saved-news-action:visible, #reader-toast button:visible')
        .first()
        .click({ timeout: 5000 });
      await page.waitForSelector('[data-word-action="make-card"]', { timeout: 5000 });
      await expect.poll(madeCard, { timeout: 5000 }).toEqual(beforeCard);

      // Voluntary ungraded `Practice once`:
      // seed a NON-EMPTY replica projection & store (tasks, permits, srs, revlog),
      // open -> suppress 1-4 -> verify Tab trap -> replace with second open -> close ->
      // verify invoker focus identity, 0px scroll drift, REAL post-close 1-4 firing cleanly,
      // & exact permits/tasks/srs/revlog untouched!
      await page.evaluate(() => {
        const sheet = document.getElementById('sheet');
        sheet.scrollTop = 180;
        const seededProj = {
          tasks: {
            'vocab:seed': { card: { state: 2, stability: 12.5, due: '2026-12-20T00:00:00.000Z' } },
          },
          introductions: { 'vocab:seed': 'inst:1' },
          permits: { 'p-seed-1': { id: 'p-seed-1', usedBy: null } },
          captures: [],
        };
        const curBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        window.__PR7_PREV_BRIDGE_OVERRIDE__ = window.__BUNKI_SHARED_INTENT_BRIDGE__;
        window.__BUNKI_SHARED_INTENT_BRIDGE__ = {
          ...curBridge,
          getFsrsProjection: () => structuredClone(seededProj),
        };
        window.__PR7_SEED_BEFORE__ = JSON.stringify(seededProj);
        const corBefore = window.__BUNKI_STUDY_BRIDGE__.readCorridorState();
        window.__PR7_CORRIDOR_BEFORE__ = JSON.stringify({
          srs: corBefore.srs,
          revlog: corBefore.revlog,
        });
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
          {
            surface: '会う',
            reading: 'あう',
            gloss: 'to meet',
            contextSentence: '駅で会う。',
            scrollContainer: sheet,
            invoker: btn,
          },
          { bi: () => true },
        );
      });
      expect(await page.locator('[data-practice-once-modal="true"]').count()).toBe(1);

      await page.click('[data-practice-once-reveal="true"]');
      expect(await page.isVisible('[data-practice-once-answer="true"]')).toBe(true);
      await page.click('[data-practice-once-return="true"]');
      await page.waitForSelector('[data-practice-once-modal="true"]', {
        state: 'detached',
        timeout: 5000,
      });
      await page.evaluate(() => new Promise((r) => window.requestAnimationFrame(() => r())));

      // REAL post-close 1-4 rating keys MUST NOT be swallowed by any leaked capture listener!
      await page.keyboard.press('1');
      await page.keyboard.press('3');

      const afterPractice = await page.evaluate(() => {
        window.removeEventListener('keydown', window.__PR7_RATING_LISTENER__);
        const bridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const fsrs = bridge.getFsrsProjection();
        const invokerRestored =
          document.activeElement === document.querySelector('[data-practice-once="true"]');
        const beforeSeed = JSON.parse(window.__PR7_SEED_BEFORE__);
        const beforeCor = JSON.parse(window.__PR7_CORRIDOR_BEFORE__);
        const afterCor = window.__BUNKI_STUDY_BRIDGE__.readCorridorState();
        if (window.__PR7_PREV_BRIDGE_OVERRIDE__ === undefined)
          delete window.__BUNKI_SHARED_INTENT_BRIDGE__;
        else window.__BUNKI_SHARED_INTENT_BRIDGE__ = window.__PR7_PREV_BRIDGE_OVERRIDE__;
        return {
          scrollTop: document.getElementById('sheet').scrollTop,
          scrollX: window.scrollX,
          scrollY: window.scrollY,
          invokerRestored,
          postCloseKeys: window.__PR7_RATING_KEYS__,
          tasksMatch: JSON.stringify(fsrs.tasks) === JSON.stringify(beforeSeed.tasks),
          introsMatch:
            JSON.stringify(fsrs.introductions) === JSON.stringify(beforeSeed.introductions),
          permitsMatch: JSON.stringify(fsrs.permits) === JSON.stringify(beforeSeed.permits),
          corridorSrsMatch: JSON.stringify(afterCor.srs) === JSON.stringify(beforeCor.srs),
          corridorRevlogMatch: JSON.stringify(afterCor.revlog) === JSON.stringify(beforeCor.revlog),
        };
      });
      const persistedAfterPractice = await readAppRecord(page);
      expect(JSON.stringify(persistedAfterPractice.srs)).toBe(
        JSON.stringify(persistedBeforePractice.srs),
      );
      expect(JSON.stringify(persistedAfterPractice.revlog)).toBe(
        JSON.stringify(persistedBeforePractice.revlog),
      );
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

  /* ============================================================================
   * TEST TRIAGE LEDGER (Round 15 Circuit-Breaker Architectural Simplification)
   * ----------------------------------------------------------------------------
   * Removed ~8,400 lines of R3–R14 white-box scaffolding tests that asserted on
   * deleted homemade mechanisms:
   *   - Cross-storage 2PC & WAL compensation (`backendObligations`, `mutate('suspend')`,
   *     `verifyWithdrawBackendEligibility`, `performGuardedWalUnsuspendInTx`,
   *     `reconcilePendingWithdrawals`) — replaced by vendor single-commit `appendAsync`
   *     + forward-only idempotent `createManualCard` (`vendor/.../app.mjs:3254-3315`).
   *   - Temporary `createLocalIntentJournal` writer & global handle registry
   *     (`withAtomicJournalTransaction`, `absorbHandle`, `delegateWrites`,
   *     `registerIntentJournalBacking`, `bunki-draft-confirm:`, `__BUNKI_JOURNAL_*`) —
   *     replaced by `intentJournal.appendAsync` / `updateDraftAsync` / `dismissHistoricalPreviewAsync`.
   *   - 1,172-line WeakMap `shared-study-runtime.mjs` adoption/retraction engine &
   *     boot/pairing/paired-host diffs — restored to base `4d93469f6` + ~110-line
   *     host-scoped `sharedStudyRuntime()`.
   *
   * Every Class-A behavioral & safety invariant AND every non-scaffolding PR-7
   * product contract is verified against PUBLIC surfaces in the 6 suites below:
   *   1. Structural Banned-Symbol Ratchet + Base File Parity + Line-Count Bounds
   *   2. Learner Isolation & Delayed StorageEvent Safety (all 3 envelope formats,
   *      custom non-localStorage isolation, corrupted JSON fail-closed quarantine)
   *   3. Canonical Vendor `draft-confirm`, `undo`, `addCapture`, & FSRS Invariance
   *   4. Durable Draft-Job Recovery Across Reload & Warming `Words` Safety
   *   5. Runtime & Paired-Host Lifecycle (`sharedStudyRuntime()` memoize/retry/swap/close)
   *   6. Preserved PR-7 Product Contracts (Assessment Remove->Undo + exact suppressionId
   *      + empty clearedSuppressions digest + concurrent Save, Poster & Deck Wall 丐,
   *      200 {} rejection & cold/partial 㐆 Retry)
   * ============================================================================ */

  it('Class-A #1: enforces structural banned-symbol ratchet, single createLocalIntentJournal import, base boot/pairing/paired-host parity, and compact runtime/adapter bounds', () => {
    const bannedSymbols = [
      'withAtomicJournalTransaction',
      'backendObligations',
      'reconcilePendingWithdrawals',
      'delegateWrites',
      'registerIntentJournalBacking',
      'absorbHandle',
      'verifyWithdrawBackendEligibility',
      'performGuardedWalUnsuspendInTx',
      'bunki-draft-confirm',
      'retractPublishedAdapter',
      '__BUNKI_JOURNAL_BACKING_META__',
      '__BUNKI_CANONICAL_JOURNAL_METHODS__',
      '__BUNKI_JOURNAL_HANDLES__',
      '__BUNKI_SCOPED_STORAGE_LISTENERS__',
      '__BUNKI_DISPOSED_ADAPTERS__',
      '__BUNKI_VALIDATE_RUNTIME_ADAPTER_OWNERSHIP__',
      '__BUNKI_ADAPTER_OWNER_HOST__',
      '__BUNKI_SHARED_STUDY_RUNTIME_LOADER__',
      '__BUNKI_ACTIVE_STUDY_ADAPTER__',
    ];

    const files = execFileSync(
      'python3',
      [
        '-c',
        `import pathlib, json; r=pathlib.Path(${JSON.stringify(CORRIDOR)}); print(json.dumps(sorted([str(p) for p in list(r.glob('*.js')) + list(r.glob('*.mjs')) + list((r/'modules').glob('*.mjs'))])))`,
      ],
      { encoding: 'utf8' },
    );
    const scanPaths = JSON.parse(files);
    const hits = [];
    const clijFiles = [];
    for (const filePath of scanPaths) {
      const content = readFileSync(filePath, 'utf8');
      for (const sym of bannedSymbols) {
        if (content.includes(sym)) hits.push(`${filePath}:${sym}`);
      }
      if (content.includes('createLocalIntentJournal')) {
        clijFiles.push(filePath.slice(REPO.length + 1));
      }
    }
    expect(hits).toEqual([]);
    expect(clijFiles).toEqual(['prototypes/corridor/study-engine-adapter.mjs']);

    // The 2026-12-16 approval remains mandatory on its original import and all three hosts.
    const historical = '7ab20f51ee1fa29f4f02da397b3ef39df187d5ee';
    // The named study import changes exactly 11 modules and its generated manifest.
    // Compare every changed path, Git mode and full blob ID. Any additional edit fails.
    const importBytes = readFileSync(
      join(REPO, 'tools/fixtures/shared-study-import-20261216.json'),
    );
    expect(createHash('sha256').update(importBytes).digest('hex')).toBe(
      'dba19fa51a16a154019f53f7128f85d0cf46e5bfc9151598905a15c74310b3c9',
    );
    const approved = JSON.parse(importBytes);
    const gitText = (...args) =>
      execFileSync('git', ['--no-replace-objects', ...args], { cwd: REPO, encoding: 'utf8' });
    const pin = JSON.parse(gitText('show', historical + ':scripts/shared-study-pin.json'));
    expect(pin.sourceCommit).toBe(approved.sourceCommit);
    expect(pin.closureSha256).toBe(approved.closureSha256);
    const baseDiff = execFileSync(
      'git',
      [
        'diff',
        '--raw',
        '--no-abbrev',
        '--no-renames',
        '--no-ext-diff',
        '--no-textconv',
        '--no-color',
        '4d93469f6b077d50bbe550063a36b9bb0c6b2bb3',
        historical,
        '--',
        'release.json',
        'prototypes/corridor/vendor/',
        'prototypes/corridor/shared-study-boot.mjs',
        'prototypes/corridor/shared-study-pairing.mjs',
        'prototypes/corridor/shared-study-paired-host.mjs',
      ],
      { cwd: REPO, encoding: 'utf8' },
    );
    const expected = Object.entries(approved.files).map(([name, blob]) => {
      const path = `prototypes/corridor/vendor/shared-study-engine/${name}`;
      const before = execFileSync(
        'git',
        ['rev-parse', `4d93469f6b077d50bbe550063a36b9bb0c6b2bb3:${path}`],
        {
          cwd: REPO,
          encoding: 'utf8',
        },
      ).trim();
      return `:100644 100644 ${before} ${blob} M\t${path}`;
    });
    expect(expected).toHaveLength(12);
    expect(baseDiff).toBe(expected.join('\n') + '\n');

    // Require the separately reviewed successor as a complete change, including both
    // device-read hosts, manual sync and the reviewed Study distribution. No mixed pairs.
    const successorBytes = readFileSync(
      join(REPO, 'tools/fixtures/shared-study-successor-20261217.json'),
    );
    expect(createHash('sha256').update(successorBytes).digest('hex')).toBe(
      '6b954b4c502b830825b095188dfc8bb12e05e6b22f5fd668f5f75c53cdc9f065',
    );
    const prior = JSON.parse(successorBytes);
    expect(prior.anchor).toBe(historical);
    expect(prior.changes).toHaveLength(12);

    // Keep the CSS approval immutable. The PWA approval stays on record too.
    const cssBytes = readFileSync(join(REPO, 'tools/fixtures/shared-study-css-20261217.json'));
    expect(createHash('sha256').update(cssBytes).digest('hex')).toBe(
      'd956d8671c7b9e61242dc2de7fc3d8d75e8213e7eff3b367be886c5cbcabaa21',
    );
    const css = JSON.parse(cssBytes);
    expect(css.anchor).toBe(historical);
    expect(css.changes).toHaveLength(13);

    const pwaBytes = readFileSync(join(REPO, 'tools/fixtures/shared-study-pwa-20261217.json'));
    expect(createHash('sha256').update(pwaBytes).digest('hex')).toBe(
      'b3ba6d3fb08552c70ee9fbefdb8019c47c63dff07d16d468972a528116a1d40a',
    );
    expect(JSON.parse(pwaBytes).anchor).toBe(historical);

    // The voice and Mac sync import (one export, 2026-12-17) stays on record.
    const voiceBytes = readFileSync(join(REPO, 'tools/fixtures/shared-study-voice-20261217.json'));
    expect(createHash('sha256').update(voiceBytes).digest('hex')).toBe(
      '61b9f9244ee7862a3f5b0d06b50110e0c35e3c9d67c4f549b40022186f99b32b',
    );
    expect(JSON.parse(voiceBytes).anchor).toBe(historical);

    // The import both builds share once joined (2026-12-17) stays on record.
    const joinedBytes = readFileSync(
      join(REPO, 'tools/fixtures/shared-study-joined-20261217.json'),
    );
    expect(createHash('sha256').update(joinedBytes).digest('hex')).toBe(
      'd30613aea98f2b58344e94b9d087822f0ab32338b66fd5bc0f4df80f08399872',
    );
    expect(JSON.parse(joinedBytes).anchor).toBe(historical);

    // The SRS Study Room import (Study 84d2ad0 with its 8,512-card content, 2026-12-19) stays on
    // record.
    const roomBytes = readFileSync(join(REPO, 'tools/fixtures/shared-study-room-20261219.json'));
    expect(createHash('sha256').update(roomBytes).digest('hex')).toBe(
      '581d526d544a9ef4f84e2cca146009b76be27d6febe88ad5b8bc494fa37d0269',
    );
    const room = JSON.parse(roomBytes);
    expect(room.anchor).toBe(historical);
    expect(room.changes).toHaveLength(22);

    // The speaker-only import (Study 16d01c8, 2026-12-23) stays on record: no voice by
    // itself, no 耳, larger cards, Sync on Today, and extra practice that returns to its session.
    const speakerBytes = readFileSync(
      join(REPO, 'tools/fixtures/shared-study-speaker-only-20261223.json'),
    );
    expect(createHash('sha256').update(speakerBytes).digest('hex')).toBe(
      '45e0c7b0f8eb8210123f8a60b3d0655bb569506d131daaf8435fbb1496c3e527',
    );
    expect(JSON.parse(speakerBytes).anchor).toBe(historical);

    // The mended study cards (decks/corrections.json, 2026-12-25) are the active approval: the same
    // engine, and a content file that differs only where a correction is written down.
    const correctionBytes = readFileSync(
      join(REPO, 'tools/fixtures/shared-study-card-corrections-20261225.json'),
    );
    expect(createHash('sha256').update(correctionBytes).digest('hex')).toBe(
      'c343445bab6f6083c95c64f822a7dd4b64d12eac1b98a78c1864d3f15026d033',
    );
    const review = JSON.parse(correctionBytes);
    expect(review.anchor).toBe(historical);
    expect(review.changes).toHaveLength(27);
    const currentPin = JSON.parse(
      readFileSync(join(REPO, 'scripts/shared-study-pin.json'), 'utf8'),
    );
    expect(currentPin.sourceCommit).toBe(review.sourceCommit);
    expect(currentPin.closureSha256).toBe(review.closureSha256);
    // The release number has its own rule (assertReleaseSuccessor below): frozen here, no release could ever pass.
    const scope = [
      'prototypes/corridor/vendor/',
      'prototypes/corridor/shared-study-boot.mjs',
      'prototypes/corridor/shared-study-pairing.mjs',
      'prototypes/corridor/shared-study-paired-host.mjs',
      'scripts/shared-study-pin.json',
      'scripts/shared-study-release.json',
      'prototypes/corridor/contracts/learner-state/w4-engine-shape.json',
      'prototypes/corridor/data/shared-study-content.json',
      'tools/fixtures/shared-study-import-20261216.json',
    ];
    const diff = (...flags) =>
      gitText(
        'diff',
        ...flags,
        '--raw',
        '--no-abbrev',
        '--no-renames',
        '--no-ext-diff',
        '--no-textconv',
        '--no-color',
        historical,
        '--',
        ...scope,
      );
    const tree = gitText('ls-tree', '-rz', historical, '--', ...scope);
    expect(tree.split('\0')).toHaveLength(368); // 367 blobs and the final delimiter
    assertStudySuccessor({
      changes: review.changes,
      tree,
      work: diff(),
      index: diff('--cached'),
      others: gitText('ls-files', '--others', '-z', '--', ...scope),
      read(path) {
        const file = join(REPO, path);
        const info = lstatSync(file);
        if (!info.isFile() || info.mode & 0o111) throw new Error('Unexpected mode: ' + path);
        return readFileSync(file);
      },
    });
    expect(gitText('ls-files', '--stage', '--', 'release.json')).toMatch(
      /^100644 [0-9a-f]{40} 0\trelease\.json\n$/u,
    );
    assertReleaseSuccessor({
      before: Buffer.from(gitText('show', historical + ':release.json')),
      index: Buffer.from(gitText('show', ':release.json')),
      work: readFileSync(join(REPO, 'release.json')),
    });

    const runtimeLines = readFileSync(join(CORRIDOR, 'shared-study-runtime.mjs'), 'utf8')
      .trimEnd()
      .split('\n').length;
    const adapterLines = readFileSync(join(CORRIDOR, 'study-engine-adapter.mjs'), 'utf8')
      .trimEnd()
      .split('\n').length;
    expect(runtimeLines).toBeLessThanOrEqual(115);
    expect(adapterLines).toBeLessThanOrEqual(225);
  });

  it('Class-A #2: enforces learner isolation across all 3 envelope formats, delayed StorageEvent guards, custom non-localStorage isolation, and corrupted-JSON quarantine via public createBunkiStudyAdapter', async () => {
    const { context, page, errors } = await openCorridorPage({ width: 1280, height: 800 });
    try {
      const result = await page.evaluate(`(async () => {
        const eng = await import('/vendor/shared-study-engine/client/engine.mjs');
        const adapterMod = await import('/study-engine-adapter.mjs');
        const fsrsPin = await fetch('/vendor/shared-study-engine/client/vendor/fsrs-pin.json').then((r) => r.json());
        const t0 = Date.parse('2026-12-09T04:00:00.000Z');
        const tk = JSON.stringify(['iso-1', 'vocabulary.read.v1', 'p-1']);
        const catalog = [{
          taskKey: tk, noteGuid: 'iso-1', contractId: 'vocabulary.read.v1', passageId: 'p-1',
          module: 'n2', player: { deckId: 'n2' }, contentRevision: 'rev-1', translationVerified: true,
          term: '会う', form: '会う', reading: 'あう', meaning: 'to meet', ja: '駅で会う。', en: 'Meet.',
        }];
        const content = {
          registry: { tasks: catalog, notes: [{ noteGuid: 'iso-1', module: 'n2' }], passages: [{ passageId: 'p-1', sourceJaSha256: 'rev-1' }] },
          pin: fsrsPin,
          catalog,
        };
        const cleanKeys = () => {
          for (const k of Object.keys(localStorage)) {
            if (k.startsWith('bunki-shared-study:intent-journal:v1:test-iso:')) localStorage.removeItem(k);
          }
        };
        cleanKeys();

        const alice = await adapterMod.createBunkiStudyAdapter({
          content, storage: eng.createMemoryAdapter(),
          identity: { learner: 'test-alice', environment: 'test-iso', installation: 'inst-a', mode: 'fresh' },
          now: () => t0,
        });
        const bob = await adapterMod.createBunkiStudyAdapter({
          content, storage: eng.createMemoryAdapter(),
          identity: { learner: 'test-bob', environment: 'test-iso', installation: 'inst-b', mode: 'fresh' },
          now: () => t0,
        });
        const distinctKeys = alice.intentJournal.storageKey !== bob.intentJournal.storageKey;
        await alice.intentJournal.appendAsync('queue-pin', { taskKey: tk });
        const aliceKey = alice.intentJournal.storageKey;

        // Fire delayed StorageEvents carrying Bob's pin in ALL 3 formats:
        // (1) Object with top-level learner='test-bob'
        // (2) Object WITHOUT top-level learner whose entries[] contains learner='test-bob'
        // (3) Legacy Array containing learner='test-bob'
        const bobEntry = {
          format: 'intent-journal/v1', cmdId: 'cmd-bob-1', type: 'queue-pin',
          learner: 'test-bob', installId: 'inst-b', createdAt: t0 + 50,
          durability: 'pending', serverSeq: null,
          data: { taskKey: JSON.stringify(['bob-foreign', 'vocabulary.read.v1', 'p-1']) },
        };
        const payloads = [
          JSON.stringify({ format: 'intent-journal/v1', learner: 'test-bob', entries: [bobEntry], drafts: [] }),
          JSON.stringify({ format: 'intent-journal/v1', entries: [bobEntry], drafts: [] }),
          JSON.stringify([bobEntry]),
        ];
        const fireStorage = (key, newValue) => {
          const ev = new Event('storage');
          Object.defineProperties(ev, {
            key: { value: key },
            newValue: { value: newValue },
            storageArea: { value: localStorage },
          });
          window.dispatchEvent(ev);
        };
        for (const payload of payloads) {
          fireStorage(aliceKey, payload);
        }
        await new Promise((r) => setTimeout(r, 40));
        const aliceSawBobEvent = alice.intentJournal.readEntries().some((e) => e.cmdId === 'cmd-bob-1');

        // Swap disk under aliceKey to each foreign format and verify Alice refuses BOTH read and overwrite!
        const diskProtected = [];
        for (const payload of payloads) {
          localStorage.setItem(aliceKey, payload);
          fireStorage(aliceKey, payload);
          await new Promise((r) => setTimeout(r, 30));
          let writeErr = '';
          try {
            await alice.intentJournal.appendAsync('new-skip', { taskKey: tk });
          } catch (err) {
            writeErr = String(err?.message || err);
          }
          diskProtected.push({
            preservedExact: localStorage.getItem(aliceKey) === payload,
            rejectedForeignWrite: writeErr.includes('intent-journal-learner-mismatch'),
          });
        }
        alice.intentJournal.dispose();
        bob.intentJournal.dispose();
        cleanKeys();

        // Custom non-localStorage intentStorage NEVER listens to global window storage events
        const customMap = new Map();
        const customStore = {
          getItem: (k) => (customMap.has(k) ? customMap.get(k) : null),
          setItem: (k, v) => { customMap.set(k, String(v)); },
          removeItem: (k) => { customMap.delete(k); },
        };
        const customAdapter = await adapterMod.createBunkiStudyAdapter({
          content, storage: eng.createMemoryAdapter(), intentStorage: customStore,
          identity: { learner: 'test-custom', environment: 'test-iso', installation: 'inst-c', mode: 'fresh' },
          now: () => t0,
        });
        const customKey = customAdapter.intentJournal.storageKey;
        const foreignSameKey = JSON.stringify({
          format: 'intent-journal/v1', learner: 'test-custom',
          entries: [{ ...bobEntry, cmdId: 'cmd-win-leak', learner: 'test-custom' }],
          drafts: [],
        });
        localStorage.setItem(customKey, foreignSameKey);
        fireStorage(customKey, foreignSameKey);
        await new Promise((r) => setTimeout(r, 30));
        const customIgnoredWindowEvent = !customAdapter.intentJournal.readEntries().some((e) => e.cmdId === 'cmd-win-leak');
        customAdapter.intentJournal.dispose();
        localStorage.removeItem(customKey);

        // Corrupted JSON on disk enters fail-closed read-only quarantine AND refuses writes without clobbering disk!
        const corruptKey = 'bunki-shared-study:intent-journal:v1:test-iso:test-corrupt';
        localStorage.setItem(corruptKey, '{not-valid-json');
        const corruptAdapter = await adapterMod.createBunkiStudyAdapter({
          content, storage: eng.createMemoryAdapter(),
          identity: { learner: 'test-corrupt', environment: 'test-iso', installation: 'inst-corrupt', mode: 'fresh' },
          now: () => t0,
        });
        const corruptReadOnly = corruptAdapter.intentJournal.isReadOnly();
        let corruptWriteErr = '';
        try {
          await corruptAdapter.intentJournal.appendAsync('queue-pin', { taskKey: tk });
        } catch (err) {
          corruptWriteErr = String(err?.message || err);
        }
        const corruptDiskUntouched = localStorage.getItem(corruptKey) === '{not-valid-json';
        corruptAdapter.intentJournal.dispose();
        cleanKeys();

        return {
          distinctKeys,
          aliceSawBobEvent,
          diskProtected,
          customIgnoredWindowEvent,
          corruptReadOnly,
          corruptWriteRejected: corruptWriteErr.length > 0,
          corruptDiskUntouched,
        };
      })()`);

      expect(result.distinctKeys).toBe(true);
      expect(result.aliceSawBobEvent).toBe(false);
      expect(result.diskProtected).toEqual([
        { preservedExact: true, rejectedForeignWrite: true },
        { preservedExact: true, rejectedForeignWrite: true },
        { preservedExact: true, rejectedForeignWrite: true },
      ]);
      expect(result.customIgnoredWindowEvent).toBe(true);
      expect(result.corruptReadOnly).toBe(true);
      expect(result.corruptWriteRejected).toBe(true);
      expect(result.corruptDiskUntouched).toBe(true);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 60000);

  it('Class-A #3: enforces canonical vendor draft-confirm, idempotent manual card confirm + retry, zero-backend Save/Discard/Undo, valid replica capture, and FSRS invariance via real createBunkiStudyAdapter', async () => {
    const { context, page, errors } = await openCorridorPage({ width: 1280, height: 800 });
    try {
      const result = await page.evaluate(`(async () => {
        const eng = await import('/vendor/shared-study-engine/client/engine.mjs');
        const adapterMod = await import('/study-engine-adapter.mjs');
        const fsrsPin = await fetch('/vendor/shared-study-engine/client/vendor/fsrs-pin.json').then((r) => r.json());
        const t0 = Date.parse('2026-12-09T05:00:00.000Z');
        const auKey = JSON.stringify(['cat-au', 'vocabulary.read.v1', 'p-1']);
        const hirakuKey = JSON.stringify(['cat-hiraku', 'vocabulary.read.v1', 'p-1']);
        const catalog = [
          { taskKey: auKey, noteGuid: 'cat-au', contractId: 'vocabulary.read.v1', passageId: 'p-1', module: 'n2', player: { deckId: 'n2' }, contentRevision: 'rev-1', translationVerified: true, term: '会う', form: '会う', reading: 'あう', meaning: 'to meet', ja: '駅で会う。', en: 'Meet.' },
          { taskKey: hirakuKey, noteGuid: 'cat-hiraku', contractId: 'vocabulary.read.v1', passageId: 'p-1', module: 'n2', player: { deckId: 'n2' }, contentRevision: 'rev-1', translationVerified: true, term: '開く', form: '開く', reading: 'ひらく', meaning: 'to open', ja: '窓を開く。', en: 'Open.' },
        ];
        const content = {
          registry: { tasks: catalog, notes: catalog.map((c) => ({ noteGuid: c.noteGuid, module: c.module })), passages: [{ passageId: 'p-1', sourceJaSha256: 'rev-1' }] },
          pin: fsrsPin,
          catalog,
        };
        const memStore = new Map();
        const intentStorage = {
          getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
          setItem: (k, v) => { memStore.set(k, String(v)); },
          removeItem: (k) => { memStore.delete(k); },
        };
        let uuidSeq = 0;
        const baseAdapter = await adapterMod.createBunkiStudyAdapter({
          content, storage: eng.createMemoryAdapter(), intentStorage,
          identity: { learner: 'test-vendor-contract', environment: 'test-vc', installation: 'inst-vc', mode: 'fresh' },
          now: () => t0, uuid: () => 'vc-u-' + ++uuidSeq,
          initialize: async ({ store }) => {
            const ev = {
              v: 4, id: '@server:1', learner: 'test-vendor-contract', install: '@server', dseq: 1, base: 0, ts: t0,
              epoch: 0, policy: 'nsrs-policy-v1', type: 'permit-grant',
              data: { install: 'inst-vc', permitIds: ['p-1', 'p-2', 'p-3'], ...eng.dayBounds(t0, 'Asia/Tokyo') },
            };
            await store.reconcile({ events: [{ seq: 1, rt: t0, authority: 'server', event: ev, bodyHash: eng.payloadHash(ev) }], head: 1 });
          },
        });
        await baseAdapter.backend.refresh();

        let mutateCalls = 0;
        let createManualCalls = 0;
        let failNextAppend = false;
        const spiedBackend = {
          ...baseAdapter.backend,
          mutate: (...args) => { mutateCalls += 1; return baseAdapter.backend.mutate?.(...args); },
          createManualCard: (...args) => { createManualCalls += 1; return baseAdapter.backend.createManualCard(...args); },
        };
        const spiedJournal = {
          ...baseAdapter.intentJournal,
          appendAsync: async (...args) => {
            if (failNextAppend) { failNextAppend = false; throw new Error('QuotaExceededError'); }
            return baseAdapter.intentJournal.appendAsync(...args);
          },
        };
        const liveAdapter = { ...baseAdapter, backend: spiedBackend, intentJournal: spiedJournal };
        const prevHost = window.bunkiSharedStudyHost;
        window.bunkiSharedStudyHost = {
          identity: baseAdapter.identity,
          withAdapter: async () => liveAdapter,
          requestCardDraft: async (req) => ({
            word: req.surface, term: req.surface, surface: req.surface,
            reading: req.reading, meaning: 'draft meaning for ' + req.surface,
            example: req.contextSentence || '例文。', sentenceJa: req.contextSentence || '例文。', note: '',
          }),
        };

        try {
          await window.__BUNKI_STUDY_BRIDGE__.loadAdapter();
          const bridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
          const snapFsrs = () => {
            const p = baseAdapter.backend.readProjection();
            return JSON.stringify({
              admitted: Object.entries(p.tasks || {}).filter(([, t]) => t?.card != null),
              auTask: p.tasks?.[auKey] || null,
              hirakuTask: p.tasks?.[hirakuKey] || null,
              introductions: p.introductions,
              permits: p.permits,
              reviews: p.reviews,
            });
          };
          const fsrsBefore = snapFsrs();

          // 1. Out-of-catalog card-request creates 0 manual cards before explicit confirm
          const reqEntry = await bridge.dispatchIntentAction({
            type: 'card-request', surface: '齟齬', reading: 'そご', contextSentence: '意見に齟齬が生じた。',
          });
          await bridge.whenDraftJobsIdle();
          const draftId = 'draft:' + reqEntry.cmdId;
          const readyDraft = baseAdapter.intentJournal.readDrafts().find((d) => d.draftId === draftId);
          const zeroCardsBeforeConfirm = createManualCalls === 0 && readyDraft?.status === 'ready' && readyDraft?.taskKey === null;

          // 2. Save on out-of-catalog draft -> 0 backend calls, exact vendor payload with taskKey: null & contentHash
          const saveEntry = await bridge.dispatchIntentAction({ type: 'draft-confirm', draftId, disposition: 'save' });
          const saveZeroBackend = mutateCalls === 0 && createManualCalls === 0;
          const savePayloadExact =
            saveEntry.data.draftId === draftId &&
            saveEntry.data.disposition === 'save' &&
            saveEntry.data.taskKey === null &&
            saveEntry.data.contentHash === window.__BUNKI_STUDY_BRIDGE__.draftContentHash(readyDraft);

          // 3. Undo Save -> 0 backend calls, un-labels draft cleanly
          await bridge.dispatchIntentAction({ type: 'undo', targetCmdId: saveEntry.cmdId });
          const undoZeroBackend = mutateCalls === 0 && createManualCalls === 0 && !baseAdapter.intentJournal.readProjection().drafts[draftId];

          // 4. Add to study with transient appendAsync failure -> retry reuses manual card idempotently (no duplicate!)
          failNextAppend = true;
          let failedOnce = false;
          try {
            await bridge.dispatchIntentAction({ type: 'draft-confirm', draftId, disposition: 'add-to-study' });
          } catch {
            failedOnce = true;
          }
          const addEntry = await bridge.dispatchIntentAction({ type: 'draft-confirm', draftId, disposition: 'add-to-study' });
          const manualKey = addEntry.data.taskKey;
          const manualCountAfterRetry = Object.keys(baseAdapter.backend.readProjection().manualCards || {}).length;
          await baseAdapter.backend.refresh();
          const queueAfterAdd = baseAdapter.backend.queue().map((q) => q.taskKey);

          // 5. Undo add-to-study (0 backend calls) -> re-confirm as save-and-study-next (Tier 1!) -> Undo unpins Tier 1!
          await bridge.dispatchIntentAction({ type: 'undo', targetCmdId: addEntry.cmdId });
          const pinConfirm = await bridge.dispatchIntentAction({ type: 'draft-confirm', draftId, disposition: 'save-and-study-next' });
          await baseAdapter.backend.refresh();
          const queueTier1 = baseAdapter.backend.queue().map((q) => q.taskKey);
          await bridge.dispatchIntentAction({ type: 'undo', targetCmdId: pinConfirm.cmdId });
          await baseAdapter.backend.refresh();
          const pinnedAfterUndo = baseAdapter.intentJournal.readProjection().pinnedTaskKeys;

          // 6. In-catalog Save & Discard exclude real catalog taskKey from backend.queue() with 0 backend calls!
          const reqAu = await bridge.dispatchIntentAction({ type: 'card-request', surface: '会う', reading: 'あう', contextSentence: '駅で会う。' });
          await bridge.whenDraftJobsIdle();
          const auDraftId = 'draft:' + reqAu.cmdId;
          const beforeCatalogConfirmManualCalls = createManualCalls;
          const saveAu = await bridge.dispatchIntentAction({ type: 'draft-confirm', draftId: auDraftId, disposition: 'save' });
          await baseAdapter.backend.refresh();
          const queueAfterAuSave = baseAdapter.backend.queue().map((q) => q.taskKey);
          const discardAu = await bridge.dispatchIntentAction({ type: 'draft-confirm', draftId: auDraftId, disposition: 'discard' });
          await bridge.dispatchIntentAction({ type: 'undo', targetCmdId: discardAu.cmdId });
          const auRemainsDiscarded = baseAdapter.intentJournal.readProjection().drafts[auDraftId]?.disposition === 'discard';
          const catalogConfirmZeroBackend = mutateCalls === 0 && createManualCalls === beforeCatalogConfirmManualCalls;

          // 7. Paired addCapture hits real backend.capture with valid schema -> 0 invalid-event, appears in readCaptures()
          const capRes = await bridge.addCapture({
            kind: 'unsure', surface: '会う', lemma: '会う', reading: 'あう',
            targetTaskKey: auKey, contextTaskKey: 'article:demo', contextSentence: '駅で会う。',
          });
          const replicaCaptures = bridge.readCaptures();

          // 8. FSRS admission/review/permit state completely untouched by Save, Skip, Study next, Undo, & capture!
          const fsrsAfter = snapFsrs();

          // 9. Once a card IS admitted to FSRS, Undo cannot clear its intent!
          const pinHiraku = await bridge.dispatchIntentAction({ type: 'queue-pin', taskKey: hirakuKey });
          const att = baseAdapter.backend.snapshotAttempt(hirakuKey);
          const rev = baseAdapter.backend.reviewIntent({ ...att, revealed: true, foregroundValid: true }, 3, 1200);
          await baseAdapter.backend.submitCommand(rev);
          await baseAdapter.backend.refresh();
          const undoAdmitted = await bridge.dispatchIntentAction({ type: 'undo', targetCmdId: pinHiraku.cmdId });
          const hirakuSatisfiedByFsrs = baseAdapter.intentJournal.readProjection().taskStates[hirakuKey]?.satisfiedByFsrs === true;

          return {
            zeroCardsBeforeConfirm,
            saveZeroBackend,
            savePayloadExact,
            undoZeroBackend,
            failedOnce,
            manualCountAfterRetry,
            manualInTier2: queueAfterAdd.includes(manualKey),
            manualAtTier1Head: queueTier1[0] === manualKey,
            pinnedAfterUndo,
            saveAuKey: saveAu.data.taskKey,
            auExcludedOnSave: !queueAfterAuSave.includes(auKey),
            auRemainsDiscarded,
            catalogConfirmZeroBackend,
            mutateCalls,
            capOk: Boolean(capRes && capRes.status !== 'invalid-event' && !capRes.error),
            replicaCaptureCount: replicaCaptures.length,
            fsrsUntouched: fsrsBefore === fsrsAfter,
            undoAdmittedRecorded: Boolean(undoAdmitted?.cmdId),
            hirakuSatisfiedByFsrs,
          };
        } finally {
          window.bunkiSharedStudyHost = prevHost;
          baseAdapter.backend.dispose();
        }
      })()`);

      expect(result.zeroCardsBeforeConfirm).toBe(true);
      expect(result.saveZeroBackend).toBe(true);
      expect(result.savePayloadExact).toBe(true);
      expect(result.undoZeroBackend).toBe(true);
      expect(result.failedOnce).toBe(true);
      expect(result.manualCountAfterRetry).toBe(1);
      expect(result.manualInTier2).toBe(true);
      expect(result.manualAtTier1Head).toBe(true);
      expect(result.pinnedAfterUndo).toEqual([]);
      expect(result.auExcludedOnSave).toBe(true);
      expect(result.auRemainsDiscarded).toBe(true);
      expect(result.catalogConfirmZeroBackend).toBe(true);
      expect(result.mutateCalls).toBe(0);
      expect(result.capOk).toBe(true);
      expect(result.replicaCaptureCount).toBe(1);
      expect(result.fsrsUntouched).toBe(true);
      expect(result.undoAdmittedRecorded).toBe(true);
      expect(result.hirakuSatisfiedByFsrs).toBe(true);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 60000);

  it('Class-A #4: recovers interrupted pending & missing card-request drafts across page reload with working Retry in Words -> Drafts, and opens Words safely while host is warming', async () => {
    const { context, page, errors } = await openCorridorPage({ width: 1280, height: 800 });
    try {
      const seededIds = await page.evaluate(async () => {
        const bridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const reqMissing = await bridge.dispatchIntentAction({
          type: 'card-request',
          surface: '邂逅',
          reading: 'かいこう',
          contextSentence: '思わぬ邂逅だった。',
          generateDraft: false,
        });
        const reqInterrupted = await bridge.dispatchIntentAction({
          type: 'card-request',
          surface: '齟齬',
          reading: 'そご',
          contextSentence: '計画に齟齬が生じた。',
          generateDraft: false,
        });
        await bridge.intentJournal.updateDraftAsync('draft:' + reqInterrupted.cmdId, {
          draftId: 'draft:' + reqInterrupted.cmdId,
          requestCmdId: reqInterrupted.cmdId,
          word: '齟齬',
          term: '齟齬',
          surface: '齟齬',
          reading: 'そご',
          sentenceJa: '計画に齟齬が生じた。',
          status: 'pending',
          retryable: false,
        });
        return {
          missingDraftId: 'draft:' + reqMissing.cmdId,
          interruptedDraftId: 'draft:' + reqInterrupted.cmdId,
        };
      });

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.body.dataset.ready === '1', null, {
        timeout: 25000,
      });
      await navigateToWordsRoom(page);
      await page.waitForSelector('#words-tab-drafts', { timeout: 10000 });
      await page.click('#words-tab-drafts');
      await page.waitForSelector(
        `[data-draft-retry="true"][data-draft-id="${seededIds.missingDraftId}"]`,
        { timeout: 5000 },
      );
      await page.waitForSelector(
        `[data-draft-retry="true"][data-draft-id="${seededIds.interruptedDraftId}"]`,
        { timeout: 5000 },
      );

      await page.click(
        `[data-draft-retry="true"][data-draft-id="${seededIds.interruptedDraftId}"]`,
      );
      await page.waitForFunction(
        (id) =>
          document.querySelectorAll(`[data-draft-id="${id}"] [data-draft-disposition]`).length ===
          4,
        seededIds.interruptedDraftId,
        { timeout: 10000 },
      );

      const warmingRes = await page.evaluate(`(async () => {
        const prevHost = window.bunkiSharedStudyHost;
        let resolveA;
        let markEntered;
        const entered = new Promise((r) => { markEntered = r; });
        const hostA = {
          identity: { environment: 'test-w', learner: 'test-a', installation: 'inst-a', mode: 'fresh' },
          withAdapter: () => new Promise((res) => { resolveA = res; markEntered(); }),
        };
        const hostB = {
          identity: { environment: 'test-w', learner: 'test-b', installation: 'inst-b', mode: 'fresh' },
          closed: () => true,
        };
        window.bunkiSharedStudyHost = hostA;
        const warmingBridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
        const dismissedBool = warmingBridge.intentJournal.isHistoricalPreviewDismissed();
        const dismissedKeys = warmingBridge.intentJournal.readDismissedHistoricalKeys();
        const pendingPin = warmingBridge.dispatchIntentAction({ type: 'queue-pin', taskKey: 'vocab:warm-1' });
        await entered;
        window.bunkiSharedStudyHost = hostB;
        resolveA({ identity: hostA.identity, backend: {}, intentJournal: { readProjection: () => ({}) } });
        let supersededErr = '';
        try {
          await pendingPin;
        } catch (err) {
          supersededErr = String(err?.message || err);
        }
        window.bunkiSharedStudyHost = prevHost;
        return { dismissedBool, dismissedKeys, supersededErr };
      })()`);

      expect(warmingRes.dismissedBool).toBe(false);
      expect(warmingRes.dismissedKeys).toEqual([]);
      expect(warmingRes.supersededErr).toContain('shared-host-superseded');
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 60000);

  it('Class-A #5: verifies sharedStudyRuntime() per-host memoization, failure reset (fresh -> open & onReady retry), and host swap/close rejection', async () => {
    const { context, page, errors } = await openCorridorPage({ width: 1280, height: 800 });
    try {
      const rt = await page.evaluate(`(async () => {
        const eng = await import('/vendor/shared-study-engine/client/engine.mjs');
        const rtMod = await import('/shared-study-runtime.mjs');
        const prevHost = window.bunkiSharedStudyHost;
        const sharedStorage = eng.createMemoryAdapter();
        let withAdapterCalls = 0;
        let onReadyCalls = 0;
        let failOnReadyOnce = true;

        let closedFlag = false;
        const host1 = {
          closed: () => closedFlag,
          withAdapter: async (build) => {
            withAdapterCalls += 1;
            const mode = withAdapterCalls === 1 ? 'fresh' : 'open';
            return build({
              storage: sharedStorage,
              intentStorage: null,
              identity: { learner: 'test-rt-1', environment: 'test-rt', installation: 'inst-rt-1', mode },
            });
          },
          onReady: async () => {
            onReadyCalls += 1;
            if (failOnReadyOnce) { failOnReadyOnce = false; throw new Error('transient-onReady-fail'); }
          },
        };
        window.bunkiSharedStudyHost = host1;
        let firstErr = '';
        try { await rtMod.sharedStudyRuntime(); } catch (err) { firstErr = String(err?.message || err); }
        const a1 = await rtMod.sharedStudyRuntime();
        const a2 = await rtMod.sharedStudyRuntime();
        const memoizedSame = a1 === a2 && withAdapterCalls === 2 && onReadyCalls === 2;

        closedFlag = true;
        let closedErr = '';
        try { await rtMod.sharedStudyRuntime(); } catch (err) { closedErr = String(err?.message || err); }

        let releaseSwap;
        let markSwapEntered;
        const swapEntered = new Promise((r) => { markSwapEntered = r; });
        const hostSwapA = {
          withAdapter: () => new Promise((res) => { releaseSwap = res; markSwapEntered(); }),
        };
        const hostSwapB = { closed: () => true };
        window.bunkiSharedStudyHost = hostSwapA;
        const pSwap = rtMod.sharedStudyRuntime();
        await swapEntered;
        window.bunkiSharedStudyHost = hostSwapB;
        releaseSwap(a1);
        let swapErr = '';
        try { await pSwap; } catch (err) { swapErr = String(err?.message || err); }

        window.bunkiSharedStudyHost = prevHost;
        a1.backend.dispose();
        return { firstErr, memoizedSame, closedErr, swapErr };
      })()`);

      expect(rt.firstErr).toContain('transient-onReady-fail');
      expect(rt.memoizedSame).toBe(true);
      expect(rt.closedErr).toContain('shared-host-superseded');
      expect(rt.swapErr).toContain('shared-host-superseded');
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 60000);

  it('Class-A #6: preserves PR-7 product contracts (Assessment Remove->Undo + exact suppressionId + empty clearedSuppressions digest + concurrent Save, Poster & Deck Wall 丐, 200 {} rejection & cold/partial 㐆 Retry)', async () => {
    const { context, page, errors } = await openCorridorPage({ width: 1440, height: 900 });
    try {
      const assessmentCheck = await page.evaluate(`(async () => {
        const core = await import('/modules/record-core.mjs');
        const al = await import('/assessment-learning.mjs');
        const af = await import('/assessment-finalization.mjs');
        const ar = await import('/assessment-received.mjs');
        const policy = {
          binding: { accountId: 'acct-r15', learnerId: 'learner-r15', sessionId: 'sess-r15' },
          schemaEpoch: 1, deletionEpoch: 0, mergePolicy: 'kairo-conservative-merge/1',
        };
        const scope = { accountId: policy.binding.accountId, learnerId: policy.binding.learnerId };
        const baseLearning = al.createAssessmentLearning(scope);
        const legacyDigest = core.encodeLocalJson(al.parseAssessmentLearning(baseLearning, scope)).sha256;
        const emptyClearedParsed = al.parseAssessmentLearning({ ...baseLearning, clearedSuppressions: [] }, scope);
        const emptyClearedDigest = core.encodeLocalJson(emptyClearedParsed).sha256;
        const emptyClearedHasKey = Object.hasOwn(emptyClearedParsed, 'clearedSuppressions');

        const sameMsIso = '2026-12-09T14:00:00.000Z';
        const cardRow = {
          t: 'word', id: '博物館', ts: 1700000000000, started: 1700000001000,
          assessmentRef: { followupId: 'f-15', evidenceId: 'e-15', actionId: 'a-15' },
        };
        const recInit = {
          v: 2, taken: [cardRow], deepWords: {}, lists: { 'My list': [{ t: 'word', id: '博物館', ts: 1700000000500 }] },
          srs: { 'word:博物館': { state: 2, stability: 14 } }, revlog: [[1700000002000, 'word:博物館', 4]],
          suspended: {}, assessmentLearning: baseLearning,
          assessmentLibraryV2: { format: 'kairo-assessment-library', v: 2, scope, attempts: [], activeAttemptId: null },
        };
        const suffix = Date.now() + '-' + Math.random().toString(36).slice(2, 6);
        const storeA = await core.IndexedDbReplicationStore.open({ databaseName: 'pr7-r15-a-' + suffix, policy, actor: { deviceId: 'dev-a', incarnationId: 'inc-a' } });
        const storeB = await core.IndexedDbReplicationStore.open({ databaseName: 'pr7-r15-b-' + suffix, policy, actor: { deviceId: 'dev-b', incarnationId: 'inc-b' } });
        for (const [st, seedId] of [[storeA, 'seed-a'], [storeB, 'seed-b']]) {
          await st.commitLocal({
            changeId: seedId, binding: policy.binding, expectedRevision: 0, occurredAt: '2026-12-09T13:59:00.000Z',
            mutations: [
              { kind: 'put', collection: 'learner-record', id: 'current', value: recInit },
              { kind: 'put', collection: 'learner-archive', id: 'current', value: { v: 1, rows: [] } },
            ],
            operations: [],
          });
        }
        const snapA0 = await storeA.snapshot();
        await storeA.commitLocal(af.prepareAssessmentSuppression({
          binding: policy.binding, snapshot: snapA0, meta: { changeId: 'chg-a', occurredAt: sameMsIso },
          input: { expectedRevision: snapA0.revision, scope, kind: 'remove', key: 'word:博物館' },
        }));
        const snapAfterA = await storeA.snapshot();
        const suppIdA = snapAfterA.replica.operations.find((o) => o.payload?.kind === 'learning.suppress/2').payload.suppressionId;

        const snapB0 = await storeB.snapshot();
        await storeB.commitLocal(af.prepareAssessmentSuppression({
          binding: policy.binding, snapshot: snapB0, meta: { changeId: 'chg-b', occurredAt: sameMsIso },
          input: { expectedRevision: snapB0.revision, scope, kind: 'remove', key: 'word:博物館' },
        }));
        const snapAfterB = await storeB.snapshot();
        const suppIdB = snapAfterB.replica.operations.find((o) => o.payload?.kind === 'learning.suppress/2').payload.suppressionId;

        const recAfterA = snapAfterA.documents.find((d) => d.collection === 'learner-record').value;
        const undoA = al.clearRemovedSuppression(recAfterA, { key: 'word:博物館', at: sameMsIso, reason: 'removed', suppressionId: suppIdA });
        await storeA.commitLocal({
          changeId: 'undo-a', binding: policy.binding, expectedRevision: snapAfterA.revision, occurredAt: '2026-12-09T14:00:05.000Z',
          mutations: [{ kind: 'put', collection: 'learner-record', id: 'current', value: { ...recAfterA, taken: [cardRow], lists: recInit.lists, ...undoA } }],
          operations: [],
        });
        const recAfterUndo = await storeA.snapshot();
        const planSingle = ar.prepareAssessmentReconciliation({
          binding: policy.binding, snapshot: recAfterUndo, meta: { changeId: 'rec-1', occurredAt: '2026-12-09T14:00:06.000Z' },
          resolveForm: () => null, resolveSubject: () => null,
        });
        if (planSingle) await storeA.commitLocal(planSingle);
        const snapSurvived = await storeA.snapshot();
        const survivedRec = snapSurvived.documents.find((d) => d.collection === 'learner-record').value;

        await storeA.commitReceive({
          deliveryId: 'deliv-b', expectedRevision: snapSurvived.revision,
          delivery: { binding: policy.binding, operations: snapAfterB.outbox },
          checkpoint: { channelId: 'sync-b', expected: null, next: 'cp-1' },
        });
        const snapWithB = await storeA.snapshot();
        const planBoth = ar.prepareAssessmentReconciliation({
          binding: policy.binding, snapshot: snapWithB, meta: { changeId: 'rec-2', occurredAt: '2026-12-09T14:00:07.000Z' },
          resolveForm: () => null, resolveSubject: () => null,
        });
        const afterBRec = planBoth?.mutations?.find((m) => m.collection === 'learner-record')?.value || null;
        await storeA.close();
        await storeB.close();
        return {
          legacyDigest,
          emptyClearedDigest,
          emptyClearedHasKey,
          survivedCard: survivedRec.taken.find((r) => r.id === '博物館') || null,
          survivedLists: survivedRec.lists,
          survivedStability: survivedRec.srs['word:博物館']?.stability,
          afterBSuppIds: (afterBRec?.assessmentLearning?.suppressions || []).map((s) => s.suppressionId),
          afterBRemoved: !afterBRec?.taken?.some((r) => r.id === '博物館'),
          suppIdB,
        };
      })()`);
      expect(assessmentCheck.emptyClearedDigest).toBe(assessmentCheck.legacyDigest);
      expect(assessmentCheck.emptyClearedHasKey).toBe(false);
      expect(assessmentCheck.survivedCard?.started).toBe(1700000001000);
      expect(assessmentCheck.survivedStability).toBe(14);
      expect(assessmentCheck.afterBSuppIds).toEqual([assessmentCheck.suppIdB]);
      expect(assessmentCheck.afterBRemoved).toBe(true);

      const concurrentSave = await page.evaluate(async () => {
        const b = window.__BUNKI_STUDY_BRIDGE__;
        const node = { t: 'word', id: '図書館' };
        const concurrent = b.commitStorePatch((latest) => ({
          taken: [
            ...latest.taken.filter((r) => !(r.t === 'word' && r.id === '図書館')),
            { t: 'word', id: '図書館', ts: 1700001234567 },
          ],
          lists: { ...latest.lists, Travel: [{ t: 'word', id: '図書館', ts: 1700001234567 }] },
        }));
        const keepOutcome = await b.keepWord(node, '図書館');
        await concurrent;
        const stateAfter = b.readCorridorState();
        return {
          status: keepOutcome.status,
          addition: keepOutcome.addition,
          ts: stateAfter.taken.find((r) => r.t === 'word' && r.id === '図書館')?.ts,
          travelCount: (stateAfter.lists?.Travel || []).length,
        };
      });
      expect(concurrentSave).toEqual({
        status: 'already-kept',
        addition: null,
        ts: 1700001234567,
        travelCount: 1,
      });

      const wallAgreement = await page.evaluate(async () => {
        const poster = window.__BUNKI_STUDY_BRIDGE__.getPosterHost();
        const deck = await window.__BUNKI_STUDY_BRIDGE__.getDeckHost();
        const lit = await poster.lightStarInFsrs('丐');
        const standing = poster.getKanjiStanding('丐');
        const compGai = deck ? deck.lookup({ k: '部品', s: '丐' }) : null;
        return { lit, standing, compGai: compGai ? { t: compGai.t, id: compGai.id } : null };
      });
      expect(wallAgreement.lit).toBe(true);
      expect(wallAgreement.standing.kept).toBe(true);
      expect(wallAgreement.standing.started).toBe(true);
      expect(wallAgreement.compGai).toEqual({ t: 'kanji', id: '丐' });

      await page.route('**/data/share_alike/near.json', async (route) => {
        await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      });
      const emptyNear = await page.evaluate(async () => {
        window.__BUNKI_STUDY_BRIDGE__.resetCanonicalDataset('near');
        await window.__BUNKI_STUDY_BRIDGE__.ensureCanonicalSheetData({
          needPartsGraph: false,
          rerender: false,
        });
        return window.__BUNKI_STUDY_BRIDGE__.getCanonicalDataState();
      });
      expect(emptyNear.datasets.near).toBe(false);
      await page.unroute('**/data/share_alike/near.json');
      const recoveredNear = await page.evaluate(async () => {
        await window.__BUNKI_STUDY_BRIDGE__.ensureCanonicalSheetData({
          needPartsGraph: false,
          rerender: false,
        });
        return window.__BUNKI_STUDY_BRIDGE__.getCanonicalDataState();
      });
      expect(recoveredNear.datasets.near).toBe(true);

      const partialCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const partialPage = await partialCtx.newPage();
      // Since 6b54458f0 a kanji outside the lesson and Jōyō inventories (㐆) reads its exact KANJIDIC2
      // pair from reference-extra.json, so that file is one of the lookup sources that fail here too.
      await partialPage.route(
        /kanji-indexes\.json|kanjidic|reference-extra|skip/i,
        async (route) => {
          if (route.request().url().endsWith('.json')) {
            await route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
          } else {
            await route.continue();
          }
        },
      );
      try {
        await partialPage.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
        await partialPage.waitForFunction(
          () => Boolean(window.__BUNKI_OPEN_ENTRY?.has('kanji', '㐆')),
          null,
          { timeout: 20000 },
        );
        await partialPage.evaluate(() => window.__BUNKI_OPEN_ENTRY.open('kanji', '㐆'));
        await partialPage.waitForSelector('#sheet .skip-retry', { timeout: 15000 });
        expect(await partialPage.locator('#sheet').textContent()).not.toContain(
          'This kanji is not in this layer',
        );
      } finally {
        await partialCtx.close();
      }

      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 90000);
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

    execFileSync(
      process.execPath,
      [join(REPO, 'scripts/build-corridor-site.mjs'), '--out', stagedDir],
      {
        cwd: REPO,
        stdio: 'pipe',
        env: { ...process.env, CI: '1', RUNNER_TEMP: tmpRoot, KAIRO_EVIDENCE_DIR: evDir },
      },
    );
    execFileSync(
      process.execPath,
      [join(CORRIDOR, 'tools/build-standalone.mjs'), standaloneHtmlPath],
      {
        cwd: REPO,
        stdio: 'pipe',
        env: {
          ...process.env,
          CI: '1',
          RUNNER_TEMP: tmpRoot,
          KAIRO_EVIDENCE_DIR: evDir,
          KAIRO_SITE_DIR: stagedDir,
        },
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

  it.each([
    ['清水', 'しみず'],
    ['晴天', 'せいてん'],
    ['感情', 'かんじょう'],
  ])(
    'standalone keepWord preserves the Living World reading for %s across reload',
    async (term, reading) => {
      const context = await browser.newContext({ offline: true, serviceWorkers: 'block' });
      try {
        await context.addInitScript(() => {
          window.HTMLMediaElement.prototype.play = async () => {};
          if (window.speechSynthesis) window.speechSynthesis.speak = () => {};
        });
        const page = await context.newPage();
        const ready = () => page.waitForFunction(() => document.body.dataset.ready === '1');
        await page.goto(pathToFileURL(standaloneHtmlPath).href);
        await ready();
        const keep = (answer) =>
          page.evaluate(
            async ([id, reading]) => {
              const node = { t: 'word', id, reading };
              return (await window.__BUNKI_STUDY_BRIDGE__.keepWord(node, id)).status;
            },
            [term, answer],
          );
        const report = (answer) =>
          page.evaluate(
            async ([term, reading]) => {
              const { write, reason } = await window.__KAIRO_HOOKS__.report({
                kind: 'attempt',
                surface: 'world:living-world',
                item: { kind: 'word', term, reading },
                tests: 'reading',
                answer: { rating: 3 },
                revealed: true,
                answeredAt: Date.now(),
                help: [],
              });
              return { write, reason };
            },
            [term, answer],
          );

        const practice = { write: false, reason: 'no-schedule' };
        expect(await report(reading)).toEqual(practice);
        const first = await keep(reading);
        const retry = await keep(reading);
        const saved = await readAppRecord(page);
        expect(saved.taken).toEqual([
          expect.objectContaining({ t: 'word', id: term, label: term }),
        ]);
        // M6: the keep is a card at once (started), with no schedule written by the keep itself
        expect(Number.isFinite(saved.taken[0].started)).toBe(true);
        expect(saved.srs).toEqual({});
        expect(saved.revlog).toEqual([]);

        await page.reload();
        await ready();
        const nextVisit = await report(reading);
        // A different reading must still be refused and must never replace the saved word.
        expect(await keep('べつ')).toBe('held');
        expect(await report('べつ')).toEqual({ write: false, reason: 'target-mismatch' });
        expect(await readAppRecord(page)).toEqual(saved);
        expect({ first, retry, nextVisit }).toEqual({
          first: 'created',
          retry: 'already-kept',
          nextVisit: practice,
        });
      } finally {
        await context.close();
      }
    },
    60000,
  );

  it('standalone keepWord repairs a stranded 清水 without replacing or starting it', async () => {
    const context = await browser.newContext({ offline: true, serviceWorkers: 'block' });
    try {
      await context.addInitScript(() => {
        window.HTMLMediaElement.prototype.play = async () => {};
        if (window.speechSynthesis) window.speechSynthesis.speak = () => {};
      });
      const page = await context.newPage();
      const ready = () => page.waitForFunction(() => document.body.dataset.ready === '1');
      await page.goto(pathToFileURL(standaloneHtmlPath).href);
      await ready();

      // The exact row left by Add in 02137f3b3, before the word had a saved answer.
      const stranded = {
        from: null,
        id: '清水',
        kind: '語',
        kindEn: 'word',
        label: '清水',
        t: 'word',
        ts: 1797107098895,
      };
      const seeded = await page.evaluate(
        (row) => window.__BUNKI_STUDY_BRIDGE__.commitStorePatch(() => ({ taken: [row] })),
        stranded,
      );
      expect(seeded).toBe(true);
      await page.reload();
      await ready();
      const before = await readAppRecord(page);
      expect(before.taken).toStrictEqual([stranded]);
      expect(before.deepWords?.清水).toBeUndefined();
      const keep = (reading) =>
        page.evaluate(async (reading) => {
          const node = { t: 'word', id: '清水', reading };
          return (await window.__BUNKI_STUDY_BRIDGE__.keepWord(node, node.id)).status;
        }, reading);

      expect(await keep('しみず')).toBe('already-kept');
      const repaired = await readAppRecord(page);
      expect(repaired.taken).toStrictEqual([{ ...stranded, cueReading: 'しみず' }]);
      expect(repaired.taken[0].started).toBeUndefined();
      expect(repaired.srs).toEqual({});
      expect(repaired.revlog).toEqual([]);

      await page.reload();
      await ready();
      expect(await readAppRecord(page)).toEqual(repaired);
      expect(await keep('しみず')).toBe('already-kept');
      expect(await keep('シミズ')).toBe('already-kept');
      expect(await keep('べつ')).toBe('held');
      expect(await readAppRecord(page)).toEqual(repaired);
    } finally {
      await context.close();
    }
  }, 60000);

  it('Living World offers Add on a return visit to repair a stranded 清水 without grading it', async () => {
    const context = await browser.newContext({ offline: true, serviceWorkers: 'block' });
    try {
      // The file bundle omits the room. Fulfil its modules from the packaged site on disk.
      await context.route('**/*', (route) => {
        const url = new globalThis.URL(route.request().url());
        const file = resolve(stagedDir, '.' + decodeURIComponent(url.pathname));
        if (
          url.origin !== stagedBaseUrl ||
          !file.startsWith(join(stagedDir, '/')) ||
          !existsSync(file)
        ) {
          return route.abort();
        }
        return route.fulfill({ path: file, contentType: MIME[extname(file)] });
      });
      await context.addInitScript(() => {
        window.HTMLMediaElement.prototype.play = async () => {};
        if (window.speechSynthesis) window.speechSynthesis.speak = () => {};
      });
      const page = await context.newPage();
      const room = page.locator('.lw-dialog');
      const enter = async () => {
        await page.waitForFunction(() => document.body.dataset.ready === '1');
        await page.evaluate(() =>
          window.dispatchEvent(
            new window.CustomEvent('bunki:sky-dive', { detail: { text: '清' } }),
          ),
        );
        await room.locator('[data-act="to-master"]:visible').first().waitFor();
      };
      await page.goto(stagedBaseUrl + '/index.html');
      await enter();
      // Reproduce the record left behind by the failed Add on the first visit.
      const stranded = {
        from: null,
        id: '清水',
        kind: '語',
        kindEn: 'word',
        label: '清水',
        t: 'word',
        ts: 1797107098895,
      };
      const seeded = await page.evaluate(
        (row) => window.__BUNKI_STUDY_BRIDGE__.commitStorePatch(() => ({ taken: [row] })),
        stranded,
      );
      expect(seeded).toBe(true);
      await page.reload();
      await enter();
      const before = await readAppRecord(page);
      expect(before.taken).toStrictEqual([stranded]);
      expect(before.deepWords?.清水).toBeUndefined();
      expect(before.srs).toEqual({});
      expect(before.revlog).toEqual([]);

      await room.locator('[data-act="to-master"]:visible').first().click();
      await room.locator('[data-el="s1-choices"] button').filter({ hasText: '氵' }).click();
      await room.locator('[data-act="s2-next"]').click();
      const input = room.locator('[data-el="s3-input"]');
      await input.waitFor();
      expect(await room.locator('[data-el="s3-word"]').innerText()).toBe('清水');
      await input.fill('しみず');
      await input.press('Enter');
      // The summary's word is drawn before the real report settles; its badge only after it, so wait for the badge.
      await room.locator('[data-el="s4-summary"]').filter({ hasText: '清水' }).waitFor();
      await room.locator('[data-el="s4-fsrs-badge"]').filter({ hasText: /\S/ }).waitFor();
      const add = room.locator('[data-act="enroll-srs"]');
      expect(await add.isVisible(), 'Add must be offered for the stranded word').toBe(true);
      expect(await add.innerText()).toContain('清水');
      expect(await readAppRecord(page)).toEqual(before);
      await add.click();
      await add.waitFor({ state: 'hidden' });

      const repaired = await readAppRecord(page);
      expect(repaired.taken).toStrictEqual([{ ...stranded, cueReading: 'しみず' }]);
      expect(repaired.deepWords.清水.r).toBe('しみず');
      expect(repaired.srs).toEqual({});
      expect(repaired.revlog).toEqual([]);
      await page.reload();
      await page.waitForFunction(() => document.body.dataset.ready === '1');
      expect(await readAppRecord(page)).toEqual(repaired);
    } finally {
      await context.close();
    }
  }, 180000);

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
        () =>
          Boolean(
            window.__BUNKI_OPEN_ENTRY?.has('kanji', '丐') &&
            window.__BUNKI_OPEN_ENTRY?.has('word', '会う'),
          ),
        null,
        { timeout: 25000 },
      );

      // 1. Extended Wall kanji 丐 in standalone file://
      await page.evaluate(() => window.__BUNKI_OPEN_ENTRY.open('kanji', '丐'));
      await page.waitForSelector('#sheet .canonical-kanji-sheet[data-canonical-kanji-sheet="丐"]', {
        timeout: 15000,
      });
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
      await page.waitForFunction(
        () => Boolean(window.__BUNKI_OPEN_ENTRY?.has('word', '会う')),
        null,
        {
          timeout: 20000,
        },
      );
      // Register SW explicitly (index.html auto-registers on https:; localhost/127.0.0.1 is also a SW secure context)
      await page.evaluate(async () => {
        if (!('serviceWorker' in navigator)) throw new Error('serviceWorker unsupported');
        await navigator.serviceWorker.register('./sw.js');
        const reg = await navigator.serviceWorker.ready;
        if (!reg.active) throw new Error('serviceWorker not active');
      });
      // Reload once while online so the active SW controls this window cleanly
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, {
        timeout: 15000,
      });
      await page.waitForFunction(
        async () => {
          const names = await caches.keys();
          for (const name of names) {
            const cache = await caches.open(name);
            const keys = await cache.keys();
            if (
              keys.some((req) => req.url.includes('sky/star7/wall.json')) &&
              keys.some((req) => req.url.includes('gov_cc_by/iji-dokun/in-the-sky.json'))
            ) {
              return true;
            }
          }
          return false;
        },
        null,
        { timeout: 20000 },
      );

      // Go completely offline and reload!
      isOffline = true;
      await context.setOffline(true);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(
        () =>
          Boolean(
            window.__BUNKI_OPEN_ENTRY?.has('kanji', '丐') &&
            window.__BUNKI_OPEN_ENTRY?.has('word', '会う'),
          ),
        null,
        { timeout: 20000 },
      );

      // 1. Open extended Wall kanji 丐 completely offline!
      await page.evaluate(() => window.__BUNKI_OPEN_ENTRY.open('kanji', '丐'));
      await page.waitForSelector('#sheet .canonical-kanji-sheet[data-canonical-kanji-sheet="丐"]', {
        timeout: 15000,
      });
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
