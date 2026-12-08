/* global URL, document, getComputedStyle, window */
/**
 * PR-5b Unified Mastery, Non-Mutating Hesitation v2, Synced Intent Journal,
 * Sticky Word-Sheet Footer, Ungraded Practice Once & Reading Encounters Proof Suite.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { chromium } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  DEPTH_NAMES,
  DEPTH_ORDER,
  DEPTH_OWNED_S,
  DEPTH_RECALLED_S,
  DEPTH_RECALL_R,
  computeFsrsRetrievability,
  masteryView,
} from '../packages/domain/src/index.ts';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';
import * as engine from '../prototypes/corridor/vendor/shared-study-engine/client/engine.mjs';
import * as fsrsApi from '../prototypes/corridor/vendor/shared-study-engine/client/vendor/ts-fsrs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');
const ENGINE_DIR = join(REPO, 'prototypes/corridor/vendor/shared-study-engine');

const FROZEN_REDUCER_SHA256 =
  '642ca6b6759de4cb137b3041670dab5457ad7d600603c58136bd923d14008686';
const FROZEN_FSRS_PIN_PAYLOAD_HASH =
  '56099b155f4928fbee57d66e7aaadfc52975698f47bc13f349eda07a75df21c1';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

describe('PR-5b masteryView, hesitation-v2, synced intent journal, and UI proofs', () => {
  let learningCoreMod;
  let tempDir;

  beforeAll(async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'bunki-pr5b-core-'));
    const built = buildCorridorModules(REPO);
    const core = built.find((entry) => entry.path === 'modules/learning-core.mjs');
    expect(core).toBeTruthy();
    const outPath = join(tempDir, 'learning-core.mjs');
    writeFileSync(outPath, core.bytes);
    learningCoreMod = await import(pathToFileURL(outPath).href);
  });

  afterAll(() => {
    if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  });

  it('12-fixture cross-surface masteryView parity across @bunki/domain, compiled learning-core.mjs, ts-fsrs oracle, and shared study', () => {
    const fsrsPin = JSON.parse(
      readFileSync(join(ENGINE_DIR, 'client/vendor/fsrs-pin.json'), 'utf8'),
    );
    const tsScheduler = fsrsApi.fsrs(
      fsrsApi.generatorParameters({
        request_retention: fsrsPin.requestRetention,
        maximum_interval: fsrsPin.maximumInterval,
        w: [...fsrsPin.w],
        enable_fuzz: fsrsPin.enableFuzz,
        enable_short_term: fsrsPin.enableShortTerm,
      }),
    );

    const asOfIso = '2026-12-09T12:00:00.000Z';
    const asOfMs = Date.parse(asOfIso);
    const dayMs = 86_400_000;
    const isoOffset = (daysDelta) => new Date(asOfMs + daysDelta * dayMs).toISOString();

    const makeWordIdentity = (id, seq, reading, kind = 'seq') => ({
      id,
      kind,
      seq,
      reading,
    });
    const encKey = (identity) =>
      JSON.stringify([1, 'word', identity.id, identity.kind, identity.seq, identity.reading]);

    const fixtures = [
      // 1. Unmet word
      {
        name: '01-unmet',
        target: {
          t: 'word',
          id: '未見',
          identity: makeWordIdentity('未見', '1001', 'みけん'),
        },
        record: { met: { v: 1, entries: {} }, srs: {}, taken: [], revlog: [] },
        expected: { depth: 'unmet', kept: false, otherKept: false, cap: null },
      },
      // 2. Met via 1-day EncounterEvidence only
      {
        name: '02-met-encounter-1-day',
        target: {
          t: 'word',
          id: '出会う',
          identity: makeWordIdentity('出会う', '1002', 'であう'),
        },
        record: {
          met: {
            v: 1,
            entries: {
              [encKey(makeWordIdentity('出会う', '1002', 'であう'))]: {
                days: 1,
                first: 20795,
                last: 20795,
                said: null,
              },
            },
          },
          srs: {},
          taken: [],
          revlog: [],
        },
        expected: { depth: 'met', kept: false, otherKept: false, cap: null },
      },
      // 3. EncounterEvidence caps at again even after 15 distinct days (never recalled/owned)
      {
        name: '03-again-encounter-multi-day-never-recalled',
        target: {
          t: 'word',
          id: '再会',
          identity: makeWordIdentity('再会', '1003', 'さいかい'),
        },
        record: {
          met: {
            v: 1,
            entries: {
              [encKey(makeWordIdentity('再会', '1003', 'さいかい'))]: {
                days: 15,
                first: 20770,
                last: 20795,
                said: null,
              },
            },
          },
          srs: {},
          taken: [],
          revlog: [],
        },
        expected: { depth: 'again', kept: false, otherKept: false, cap: null },
      },
      // 4. Kept New card (state=0) -> met
      {
        name: '04-new-card-met',
        target: {
          t: 'word',
          id: '新語',
          identity: makeWordIdentity('新語', '1004', 'しんご'),
        },
        record: {
          met: { v: 1, entries: {} },
          srs: {
            'word:新語': {
              state: 0,
              stability: 0,
              due: asOfIso,
              last_review: null,
            },
          },
          taken: [{ t: 'word', id: '新語', cueReading: 'しんご', entrySeq: '1004' }],
          revlog: [],
        },
        expected: { depth: 'met', kept: true, otherKept: false, cap: null },
      },
      // 5. Learning/Relearning card (state=1) -> again
      {
        name: '05-learning-card-again',
        target: {
          t: 'word',
          id: '学習',
          identity: makeWordIdentity('学習', '1005', 'がくしゅう'),
        },
        record: {
          met: { v: 1, entries: {} },
          srs: {
            'word:学習': {
              state: 1,
              stability: 2.5,
              due: isoOffset(1),
              last_review: isoOffset(0),
            },
          },
          taken: [{ t: 'word', id: '学習', cueReading: 'がくしゅう', entrySeq: '1005' }],
          revlog: [[asOfMs, 'word:学習', 3]],
        },
        expected: { depth: 'again', kept: true, otherKept: false, cap: null },
      },
      // 6. Recalled (state=2, S=12 >= 7, R >= 0.9)
      {
        name: '06-recalled-review-card',
        target: {
          t: 'word',
          id: '記憶',
          identity: makeWordIdentity('記憶', '1006', 'きおく'),
        },
        record: {
          met: { v: 1, entries: {} },
          srs: {
            'word:記憶': {
              state: 2,
              stability: 12,
              due: isoOffset(10),
              last_review: isoOffset(-2),
            },
          },
          taken: [{ t: 'word', id: '記憶', cueReading: 'きおく', entrySeq: '1006' }],
          revlog: [[asOfMs - 2 * dayMs, 'word:記憶', 3]],
        },
        expected: { depth: 'recalled', kept: true, otherKept: false, cap: null },
      },
      // 7. Owned (state=2, S=45 >= 30, R >= 0.9) — label caps at Familiar / なじみ, never mastered
      {
        name: '07-owned-review-card',
        target: {
          t: 'word',
          id: '馴染み',
          identity: makeWordIdentity('馴染み', '1007', 'なじみ'),
        },
        record: {
          met: { v: 1, entries: {} },
          srs: {
            'word:馴染み': {
              state: 2,
              stability: 45,
              due: isoOffset(40),
              last_review: isoOffset(-5),
            },
          },
          taken: [{ t: 'word', id: '馴染み', cueReading: 'なじみ', entrySeq: '1007' }],
          revlog: [[asOfMs - 5 * dayMs, 'word:馴染み', 4]],
        },
        expected: { depth: 'owned', kept: true, otherKept: false, cap: null },
      },
      // 8. "Not yet" caps owned card at again; Hard + revoked Good do NOT release it
      {
        name: '08-not-yet-cap-holds-on-hard-and-revoked-good',
        target: {
          t: 'word',
          id: '確認',
          identity: makeWordIdentity('確認', '1008', 'かくにん'),
        },
        record: {
          met: {
            v: 1,
            entries: {
              [encKey(makeWordIdentity('確認', '1008', 'かくにん'))]: {
                days: 3,
                first: 20790,
                last: 20795,
                said: { value: 'not-yet', at: asOfMs - 1000, cursor: 1 },
              },
            },
          },
          srs: {
            'word:確認': {
              state: 2,
              stability: 40,
              due: isoOffset(38),
              last_review: isoOffset(-2),
            },
          },
          taken: [{ t: 'word', id: '確認', cueReading: 'かくにん', entrySeq: '1008' }],
          revlog: [
            [asOfMs - 10 * dayMs, 'word:確認', 3],
            [asOfMs - 2 * dayMs, 'word:確認', 2], // Hard: does not release
            [asOfMs - 1 * dayMs, 'word:確認', 3], // Good at index 2...
            [asOfMs - 500, 'word:確認', 0, 2], // ...revoked by index 3!
          ],
        },
        expected: { depth: 'again', kept: true, otherKept: false, cap: 'not-yet' },
      },
      // 9. "Not yet" released strictly after an unrevoked Good/Easy scheduled review
      {
        name: '09-not-yet-released-after-unrevoked-good',
        target: {
          t: 'word',
          id: '確認',
          identity: makeWordIdentity('確認', '1008', 'かくにん'),
        },
        record: {
          met: {
            v: 1,
            entries: {
              [encKey(makeWordIdentity('確認', '1008', 'かくにん'))]: {
                days: 3,
                first: 20790,
                last: 20795,
                said: { value: 'not-yet', at: asOfMs - 1000, cursor: 1 },
              },
            },
          },
          srs: {
            'word:確認': {
              state: 2,
              stability: 40,
              due: isoOffset(38),
              last_review: isoOffset(-2),
            },
          },
          taken: [{ t: 'word', id: '確認', cueReading: 'かくにん', entrySeq: '1008' }],
          revlog: [
            [asOfMs - 10 * dayMs, 'word:確認', 3],
            [asOfMs - 1 * dayMs, 'word:確認', 3], // unrevoked Good at cursor=1
          ],
        },
        expected: { depth: 'owned', kept: true, otherKept: false, cap: null },
      },
      // 10. "I know this" (said='known') caps at again, never recalled/owned
      {
        name: '10-i-know-this-max-again',
        target: {
          t: 'word',
          id: '既知',
          identity: makeWordIdentity('既知', '1010', 'きち'),
        },
        record: {
          met: {
            v: 1,
            entries: {
              [encKey(makeWordIdentity('既知', '1010', 'きち'))]: {
                days: 1,
                first: 20795,
                last: 20795,
                said: { value: 'known', at: asOfMs, cursor: 0 },
              },
            },
          },
          srs: {},
          taken: [],
          revlog: [],
        },
        expected: { depth: 'again', kept: false, otherKept: false, cap: null },
      },
      // 11. Different reading / entry isolation (訳 read やく beside わけ #1538330) -> max met, no ring
      {
        name: '11-other-reading-isolation-max-met-no-ring',
        target: {
          t: 'word',
          id: '訳',
          identity: makeWordIdentity('訳', '1538330', 'やく'),
          cardIdentity: makeWordIdentity('訳', '1538330', 'わけ'),
        },
        record: {
          met: {
            v: 1,
            entries: {
              [encKey(makeWordIdentity('訳', '1538330', 'やく'))]: {
                days: 5,
                first: 20790,
                last: 20795,
                said: null,
              },
            },
          },
          srs: {
            'word:訳': {
              state: 2,
              stability: 50,
              due: isoOffset(45),
              last_review: isoOffset(-5),
            },
          },
          taken: [{ t: 'word', id: '訳', cueReading: 'わけ', entrySeq: '1538330' }],
          revlog: [[asOfMs - 5 * dayMs, 'word:訳', 4]],
        },
        expected: { depth: 'met', kept: false, otherKept: true, cap: 'identity' },
      },
      // 12. Backward-clock clamp + Kanji cardDepth parity
      {
        name: '12-backward-clock-and-kanji-parity',
        target: {
          t: 'kanji',
          id: '学',
          reading: 'がく',
        },
        record: {
          srs: {
            'kanji:学': {
              state: 2,
              stability: 35,
              due: isoOffset(40),
              last_review: isoOffset(2), // clock moved 2 days behind last_review -> clamped to 0 days -> R=1.0
            },
          },
          taken: [{ t: 'kanji', id: '学', cueReading: 'がく' }],
        },
        expected: { depth: 'owned', kept: true, otherKept: false, cap: null },
      },
    ];

    expect(DEPTH_ORDER).toEqual(['unmet', 'met', 'again', 'recalled', 'owned']);
    expect(DEPTH_RECALL_R).toBe(0.9);
    expect(DEPTH_RECALLED_S).toBe(7);
    expect(DEPTH_OWNED_S).toBe(30);
    expect(JSON.stringify(DEPTH_NAMES).toLowerCase()).not.toContain('mastered');

    for (const fx of fixtures) {
      const fromDomain = masteryView(fx.target, fx.record, undefined, asOfMs);
      const fromCompiled = learningCoreMod.masteryView(fx.target, fx.record, undefined, asOfMs);
      const fromIso = masteryView(fx.target, fx.record, undefined, asOfIso);

      // Exact parity between @bunki/domain, compiled modules/learning-core.mjs, and ISO vs epoch-ms asOf
      expect(fromCompiled, fx.name).toEqual(fromDomain);
      expect(fromIso, `${fx.name} ISO`).toEqual(fromDomain);

      expect(fromDomain?.depth, fx.name).toBe(fx.expected.depth);
      expect(fromDomain?.kept, fx.name).toBe(fx.expected.kept);
      expect(fromDomain?.otherKept, fx.name).toBe(fx.expected.otherKept);
      expect(fromDomain?.cap, fx.name).toBe(fx.expected.cap);

      // Cross-check FSRS-6 retrievability directly against pinned ts-fsrs@5.4.1
      if (fromDomain?.review && fromDomain.review.r !== null) {
        const skey = fx.target.t === 'kanji' ? `kanji:${fx.target.id}` : `word:${fx.target.id}`;
        const rawCard = fx.record.srs[skey];
        const lastDate = new Date(rawCard.last_review);
        const clamped = asOfMs < lastDate.getTime() ? lastDate : new Date(asOfMs);
        const oracleR = tsScheduler.get_retrievability(
          { ...rawCard, due: new Date(rawCard.due), last_review: lastDate },
          clamped,
          false,
        );
        expect(fromDomain.review.r, `${fx.name} R oracle`).toBe(oracleR);
        expect(computeFsrsRetrievability(rawCard, asOfIso)).toBe(oracleR);
      }
    }

    // Lapsed card (R < 0.9 despite high stability) drops from owned -> again
    const lapsed = masteryView(
      { t: 'word', taskKey: 'vocab:lapsed', id: '忘却' },
      {
        tasks: {
          'vocab:lapsed': {
            card: {
              state: 2,
              stability: 10,
              due: isoOffset(-50),
              last_review: isoOffset(-60),
            },
          },
        },
        reviews: [],
        captures: [],
      },
      undefined,
      asOfIso,
    );
    expect(lapsed?.review?.r).toBeLessThan(0.9);
    expect(lapsed?.depth).toBe('again');

    // Shared-study projection parity: 2+ capture days alone -> again; never recalled/owned
    const sharedEncounterOnly = masteryView(
      { t: 'word', taskKey: 'vocab:shared-1', id: '試験' },
      {
        tasks: { 'vocab:shared-1': { card: null } },
        reviews: [],
        captures: [
          { targetTaskKey: 'vocab:shared-1', surface: '試験', at: isoOffset(-3) },
          { targetTaskKey: 'vocab:shared-1', surface: '試験', at: isoOffset(-1) },
        ],
      },
      undefined,
      asOfIso,
    );
    expect(sharedEncounterOnly?.depth).toBe('again');
    expect(sharedEncounterOnly?.review).toBeNull();
  });

  it('preserves frozen FSRS reducer SHA-256, FSRS pin hash, locked chosen-v1, and byte-identical legacy v1.2.3 replay', () => {
    const actualReducerSha = sha256(readFileSync(join(ENGINE_DIR, 'client/replay.mjs')));
    expect(actualReducerSha).toBe(FROZEN_REDUCER_SHA256);

    const fsrsPin = JSON.parse(
      readFileSync(join(ENGINE_DIR, 'client/vendor/fsrs-pin.json'), 'utf8'),
    );
    expect(engine.payloadHash(fsrsPin)).toBe(FROZEN_FSRS_PIN_PAYLOAD_HASH);
    expect(engine.CHOSEN_RATING_POLICY).toBe('chosen-v1');

    const taskKey = '["n-legacy-1","vocabulary.read.v1","p-legacy-1"]';
    const registry = {
      tasks: [
        {
          taskKey,
          noteGuid: 'n-legacy-1',
          contractId: 'vocabulary.read.v1',
          passageId: 'p-legacy-1',
          lexemeId: 'lex-legacy-1',
        },
      ],
      notes: [{ noteGuid: 'n-legacy-1', module: 'n2' }],
      passages: [{ passageId: 'p-legacy-1', sourceJaSha256: 'rev-legacy-1' }],
    };
    const learner = 'learner-pr5b';
    const replayEngine = engine.createReplayEngine({
      registry,
      pin: fsrsPin,
      learner,
      epoch: 0,
      timezone: 'Asia/Tokyo',
    });
    const t0 = Date.parse('2026-12-09T02:00:00.000Z');
    const bounds = engine.dayBounds(t0, 'Asia/Tokyo');
    const grant = {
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
      data: { install: 'mac-1', permitIds: ['permit-legacy-1'], ...bounds },
    };
    const baseCanonical = [
      { seq: 1, rt: t0, authority: 'server', event: grant, bodyHash: engine.payloadHash(grant) },
    ];
    const baseProj = replayEngine.replay(baseCanonical);
    const baseHes = engine.hesitationEvidence(baseProj, { module: 'n2', base: 1 });

    // Legacy v1.2.3 review event without ratingPolicy field
    const legacyReview = {
      v: 4,
      id: 'mac-1:1',
      learner,
      install: 'mac-1',
      dseq: 1,
      base: 1,
      ts: t0 + 5000,
      epoch: 0,
      policy: 'nsrs-policy-v1',
      type: 'review',
      data: {
        taskKey,
        parent: null,
        contentRevision: 'rev-legacy-1',
        rawRating: 3,
        permitId: 'permit-legacy-1',
        learnAhead: false,
        attempt: {
          id: 'att-legacy-1',
          mode: 'scored',
          revealed: true,
          foregroundValid: true,
          thinkMs: 1200,
          helpBeforeAnswer: false,
        },
        hesitation: { ...baseHes, signalIds: [] },
      },
    };
    expect(legacyReview.data.ratingPolicy).toBeUndefined();
    const canonical = [
      ...baseCanonical,
      {
        seq: 2,
        rt: t0 + 5000,
        authority: 'device',
        event: legacyReview,
        bodyHash: engine.payloadHash(legacyReview),
      },
    ];
    const p1 = replayEngine.replay(canonical);
    const p2 = replayEngine.replay(canonical);
    expect(engine.canonicalStringify(p1)).toBe(engine.canonicalStringify(p2));
    expect(p1.tasks[taskKey].card).toBeTruthy();
  });

  it('verifies non-mutating per-modality hesitation-v2 and three-client offline Intent Journal golden convergence', () => {
    // --- Hesitation v2 ---
    const suspended = engine.captureHesitationSample({
      modality: 'vocabulary.read.v1',
      taskKey: 'vocab:1',
      reviewId: 'r-susp',
      monotonicStartMs: 1000,
      monotonicEndMs: 3000,
      wallStartMs: 1_700_000_000_000,
      wallEndMs: 1_700_000_032_000,
      backgroundSuspended: true,
    });
    expect(suspended.valid).toBe(false);
    expect(suspended.invalidReason).toBe('background-suspend');

    const jumped = engine.captureHesitationSample({
      modality: 'vocabulary.read.v1',
      taskKey: 'vocab:1',
      reviewId: 'r-jump',
      monotonicStartMs: 1000,
      monotonicEndMs: 2500,
      wallStartMs: 1_700_000_000_000,
      wallEndMs: 1_700_000_003_600, // 2100ms drift > 1500ms
    });
    expect(jumped.valid).toBe(false);
    expect(jumped.invalidReason).toBe('clock-jump');

    const samples = [suspended, jumped];
    for (let i = 0; i < 20; i += 1) {
      const revealMs = 900 + i * 100;
      samples.push(
        engine.captureHesitationSample({
          modality: 'vocabulary.read.v1',
          taskKey: `vocab:${i}`,
          reviewId: `vr-${i}`,
          monotonicStartMs: 0,
          firstRevealMs: revealMs,
          firstRevealWallMs: 1000 + revealMs,
          monotonicEndMs: 50_000, // post-reveal time MUST be ignored
          wallStartMs: 1000,
          wallEndMs: 51_000,
        }),
      );
    }
    for (let i = 0; i < 5; i += 1) {
      samples.push(
        engine.captureHesitationSample({
          modality: 'grammar.meaning.v1',
          taskKey: `grammar:${i}`,
          reviewId: `gr-${i}`,
          monotonicStartMs: 0,
          monotonicEndMs: 4000,
          wallStartMs: 1000,
          wallEndMs: 5000,
        }),
      );
    }
    const vocabBaseline = engine.computeModalityBaseline(samples, {
      modality: 'vocabulary.read.v1',
    });
    const grammarBaseline = engine.computeModalityBaseline(samples, {
      modality: 'grammar.meaning.v1',
    });
    expect(vocabBaseline.status).toBe('calibrated');
    expect(vocabBaseline.sampleCount).toBe(20);
    expect(grammarBaseline.status).toBe('insufficient-samples');
    expect(grammarBaseline.sampleCount).toBe(5);

    const futurePayload = {
      format: 'hesitation-evidence-v99',
      futureMetric: { alpha: 0.42 },
      nested: [1, 2, 3],
    };
    expect(engine.preserveOpaqueHesitationPayload(futurePayload)).toEqual(futurePayload);

    // --- Three-Client Offline Intent Journal Golden Trace ---
    const pinMac = engine.createIntentEntry({
      cmdId: 'cmd-pin-1',
      installId: 'mac-1',
      learner: 'learner-1',
      type: 'queue-pin',
      data: { taskKey: 'vocab:shared' },
      createdAt: 1000,
    });
    const pin2 = engine.createIntentEntry({
      cmdId: 'cmd-pin-2',
      installId: 'iphone-1',
      learner: 'learner-1',
      type: 'queue-pin',
      data: { taskKey: 'vocab:second' },
      createdAt: 1100,
    });
    const skipB = engine.createIntentEntry({
      cmdId: 'cmd-skip-b',
      installId: 'bunki-1',
      learner: 'learner-1',
      type: 'new-skip',
      data: { taskKey: 'vocab:skipped' },
      createdAt: 1200,
    });
    const undoPin1 = engine.createIntentEntry({
      cmdId: 'cmd-undo-1',
      installId: 'iphone-1',
      learner: 'learner-1',
      type: 'undo',
      data: { targetCmdId: 'cmd-pin-1' },
      createdAt: 1300,
    });
    const unknownFuture = {
      format: 'nsrs-intent-journal/v99',
      cmdId: 'cmd-future',
      installId: 'future-peer',
      learner: 'learner-1',
      type: 'future-op',
      data: { opaque: true },
      createdAt: 1400,
      durability: 'durable',
      serverSeq: 99,
    };

    const orderA = engine.acceptIntentEntries([], [pinMac, pin2, skipB, undoPin1], {
      learner: 'learner-1',
    });
    const orderB = engine.acceptIntentEntries([], [pin2, pinMac, skipB, undoPin1], {
      learner: 'learner-1',
    });

    // Once FSRS admits vocab:shared, both orders produce identical satisfaction + queue tiers!
    const fsrsAfterIntro = {
      tasks: {
        'vocab:shared': { card: { state: 1, stability: 2.3 } },
        'vocab:second': { card: null },
        'vocab:regular': { card: null },
        'vocab:skipped': { card: null },
      },
    };
    const candidates = [
      { taskKey: 'vocab:shared' },
      { taskKey: 'vocab:regular' },
      { taskKey: 'vocab:second' },
      { taskKey: 'vocab:skipped' },
    ];
    const projA = engine.projectIntentJournal([...orderA.entries, unknownFuture], fsrsAfterIntro);
    const projB = engine.projectIntentJournal([...orderB.entries, unknownFuture], fsrsAfterIntro);
    const qA = engine.orderNewCardQueue(candidates, projA, fsrsAfterIntro);
    const qB = engine.orderNewCardQueue(candidates, projB, fsrsAfterIntro);

    expect(projA.opaqueEntries).toEqual([unknownFuture]);
    expect(qA.tier1.map((c) => c.taskKey)).toEqual(['vocab:second']);
    expect(qA.tier2.map((c) => c.taskKey)).toEqual(['vocab:regular']);
    expect(qA.excluded.map((c) => c.taskKey)).toEqual(['vocab:skipped']);
    expect(qB.ordered.map((c) => c.taskKey)).toEqual(qA.ordered.map((c) => c.taskKey));
  });

  it(
    'real Chromium 390x844 UI proof: sticky word-sheet footer, 1-4 key suppression, ungraded Practice once scroll restore, Reading Encounters dedupe & Drafts historical preview',
    async () => {
      let browser;
      const server = createServer((req, res) => {
        const url = new URL(req.url || '/', 'http://127.0.0.1');
        if (url.pathname === '/__harness.html') {
          res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
          res.end(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link rel="stylesheet" href="/client/app/fonts.css" />
  <link rel="stylesheet" href="/client/app/app.css" />
  <link rel="stylesheet" href="/client/grammar/grammar.css" />
</head>
<body>
  <div id="app"></div>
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
      CHOSEN_RATING_POLICY,
    } from '/client/engine.mjs';
    import { mountStudyApp } from '/client/app/app.mjs';

    const fsrsPin = await fetch('/client/vendor/fsrs-pin.json').then(r => r.json());
    const themes = await fetch('/themes/tokens.json').then(r => r.json());
    localStorage.setItem('nihongo.interface-language.v1', 'en');

    const nowMs = Date.parse('2026-12-09T03:00:00.000Z');
    const learner = 'learner-ui-pr5b';
    const installation = 'bunki-ui-1';
    const task1 = JSON.stringify(['n-ui-1', 'vocabulary.read.v1', 'p-ui-1']);
    const task2 = JSON.stringify(['n-ui-2', 'vocabulary.read.v1', 'p-ui-2']);

    const longSentence = '研究者は博士号を持つ。'.repeat(18);
    const catalog = [
      {
        taskKey: task1,
        noteGuid: 'n-ui-1',
        contractId: 'vocabulary.read.v1',
        passageId: 'p-ui-1',
        module: 'n2',
        player: { deckId: 'n2' },
        contentRevision: 'rev-ui-1',
        translationVerified: true,
        term: '博士号',
        form: '博士号',
        reading: 'はくしごう',
        meaning: 'doctoral degree',
        ja: longSentence,
        rubySegments: Array.from({ length: 18 }, () => [
          ['研究者', 'けんきゅうしゃ'],
          ['は', ''],
          ['博士号', 'はくしごう'],
          ['を', ''],
          ['持', 'も'],
          ['つ。', ''],
        ]).flat(),
        defJa: '大学で授与される最高学位。'.repeat(30),
        en: 'The researcher holds a doctoral degree.',
      },
      {
        taskKey: task2,
        noteGuid: 'n-ui-2',
        contractId: 'vocabulary.read.v1',
        passageId: 'p-ui-2',
        module: 'n2',
        player: { deckId: 'n2' },
        contentRevision: 'rev-ui-2',
        translationVerified: true,
        term: '研究者',
        form: '研究者',
        reading: 'けんきゅうしゃ',
        meaning: 'researcher',
        ja: '新しい研究者が会議に参加した。',
        en: 'A new researcher joined the conference.',
      },
    ];

    const rawEngine = createReplayEngine({
      registry: {
        tasks: catalog,
        notes: catalog.map((c) => ({ noteGuid: c.noteGuid, module: c.module })),
        passages: catalog.map((c) => ({ passageId: c.passageId, sourceJaSha256: c.contentRevision })),
      },
      pin: fsrsPin,
      learner,
      timezone: 'Asia/Tokyo',
    });

    const store = await createFreshStore({
      adapter: createMemoryAdapter(),
      environment: 'qa',
      learner,
      newInstallationId: () => installation,
      now: () => nowMs,
      codec: { canonicalStringify, payloadHash, validateEvent },
      materialize: ({ canonical, ...options }) => rawEngine.replay(canonical, options),
    });

    // Seed permit + 2 repeat taps of 研究者 in same passage + 73 out-of-library captures (65 distinct surfaces)
    let seq = 0;
    let dseq = 0;
    const canonical = [];
    const pushServer = (event) => {
      seq += 1;
      canonical.push({ seq, rt: event.ts, authority: 'server', event, bodyHash: payloadHash(event) });
    };
    const pushDevice = (type, data, ts) => {
      dseq += 1;
      const base = seq;
      const event = {
        v: 4,
        id: 'mac-seed:' + dseq,
        learner,
        install: 'mac-seed',
        dseq,
        base,
        ts,
        epoch: 0,
        policy: 'nsrs-policy-v1',
        type,
        data,
      };
      seq += 1;
      canonical.push({ seq, rt: ts, authority: 'device', event, bodyHash: payloadHash(event) });
    };

    pushServer({
      v: 4,
      id: '@server:1',
      learner,
      install: '@server',
      dseq: 1,
      base: 0,
      ts: nowMs - 60000,
      epoch: 0,
      policy: 'nsrs-policy-v1',
      type: 'permit-grant',
      data: {
        install: installation,
        permitIds: ['permit-ui-1', 'permit-ui-2'],
        ...dayBounds(nowMs, 'Asia/Tokyo'),
      },
    });

    pushDevice(
      'capture',
      {
        surface: '研究者',
        lemma: '研究者',
        reading: 'けんきゅうしゃ',
        kind: 'unsure',
        location: 'passage',
        contextTaskKey: task1,
        contentRevision: 'rev-ui-1',
        revealed: true,
        span: { unit: 'utf16-code-unit', start: 0, end: 3 },
        targetTaskKey: task2,
      },
      nowMs - 50000,
    );
    pushDevice(
      'capture',
      {
        surface: '研究者',
        lemma: '研究者',
        reading: 'けんきゅうしゃ',
        kind: 'unknown',
        location: 'passage',
        contextTaskKey: task1,
        contentRevision: 'rev-ui-1',
        revealed: true,
        span: { unit: 'utf16-code-unit', start: 0, end: 3 },
        targetTaskKey: task2,
      },
      nowMs - 40000,
    );
    for (let i = 0; i < 73; i += 1) {
      const surfaceIdx = i < 65 ? i : i - 65; // 73 out-of-library captures -> 65 distinct surfaces
      pushDevice(
        'capture',
        {
          surface: '未知語' + surfaceIdx,
          reading: 'みちご' + surfaceIdx,
          kind: 'unknown',
          location: 'typed',
        },
        nowMs - 30000 + i * 10,
      );
    }

    await store.reconcile({ events: canonical, head: seq });

    const dictionary = {
      resolve: (info) =>
        info?.surface === '研究者'
          ? {
              kind: 'dictionary',
              surface: '研究者',
              lemma: '研究者',
              reading: 'けんきゅうしゃ',
              glosses: ['researcher', 'scholar', 'investigator', 'academic specialist'],
              deck: catalog[1],
              source: 'JMdict',
              sourceId: '1255430',
            }
          : null,
      segments: (_entry, text) => {
        const out = [];
        let idx = 0;
        while (idx < text.length) {
          if (text.startsWith('研究者', idx)) {
            out.push({ surface: '研究者', start: idx, end: idx + 3, isWord: true, reading: 'けんきゅうしゃ' });
            idx += 3;
          } else if (text.startsWith('博士号', idx)) {
            out.push({ surface: '博士号', start: idx, end: idx + 3, isWord: true, reading: 'はくしごう' });
            idx += 3;
          } else {
            out.push({ surface: text[idx], start: idx, end: idx + 1, isWord: false });
            idx += 1;
          }
        }
        return out;
      },
    };

    let uuidSeq = 0;
    const backend = await createReplicaBackend({
      store,
      engine: rawEngine,
      catalog,
      now: () => nowMs,
      uuid: () => 'ui-pr5b-' + ++uuidSeq,
    });

    const app = mountStudyApp(document.querySelector('#app'), {
      backend,
      catalog,
      themes,
      dictionary,
      platform: {
        storageKind: 'qa',
        drafts: [
          {
            draftId: 'draft-1',
            word: '検証',
            reading: 'けんしょう',
            meaning: 'verification',
            reviewed: true,
            reviewInvalidated: false,
            taskKey: null,
          },
        ],
      },
    });
    window.__PR5B__ = { app, backend, store, CHOSEN_RATING_POLICY };
  </script>
</body>
</html>`);
          return;
        }
        const safePath = resolve(ENGINE_DIR, '.' + url.pathname);
        if (!safePath.startsWith(ENGINE_DIR + sep) || !existsSync(safePath)) {
          res.writeHead(404);
          res.end('not found');
          return;
        }
        res.writeHead(200, {
          'content-type': MIME[extname(safePath)] || 'application/octet-stream',
        });
        res.end(readFileSync(safePath));
      });

      await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
      const port = server.address().port;
      const origin = `http://127.0.0.1:${port}`;

      try {
        browser = await chromium.launch({ headless: true });
        const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
        const page = await context.newPage();
        page.setDefaultTimeout(5000);
        const pageErrors = [];
        const consoleErrors = [];
        page.on('pageerror', (err) => pageErrors.push(err.message));
        page.on('console', (msg) => {
          if (msg.type() === 'error') consoleErrors.push(msg.text());
        });

        await page.goto(`${origin}/__harness.html`);
        try {
          await page.waitForFunction(() => Boolean(window.__PR5B__?.app), { timeout: 5000 });
        } catch (err) {
          throw new Error(
            `Harness failed to boot: ${err.message} | pageErrors=${JSON.stringify(pageErrors)} | consoleErrors=${JSON.stringify(consoleErrors)}`,
            { cause: err },
          );
        }

        // 1. Start study & reveal card
        await page.click('[data-start]');
        await page.waitForSelector('[data-card]');
        await page.click('[data-reveal]');
        await page.waitForSelector('[data-grade="3"]');

        // DESIGN-LAW.md legibility floor check on primary kanji & interactive words
        const typography = await page.evaluate(() => {
          const headword = document.querySelector('.term-block h1, [data-card] h1, .headword');
          const wordBtn = document.querySelector('[data-word]');
          const headSize = headword ? parseFloat(getComputedStyle(headword).fontSize) : 0;
          const wordSize = wordBtn ? parseFloat(getComputedStyle(wordBtn).fontSize) : 0;
          return {
            headSize,
            wordSize,
            overflowX: document.documentElement.scrollWidth > window.innerWidth,
          };
        });
        expect(typography.overflowX).toBe(false);
        expect(typography.headSize).toBeGreaterThanOrEqual(28);
        expect(typography.wordSize).toBeGreaterThanOrEqual(18);

        // 2. Open word popover on a mid-passage 研究者 token (leaving .study-card scrolled!)
        await page.locator('[data-word]', { hasText: '研究者' }).nth(8).click();
        await page.waitForSelector('.word-popover .word-popover-footer');

        // Scroll .study-card to an explicit non-zero position right before opening Practice once
        const scrollBefore = await page.evaluate(() => {
          const card = document.querySelector('.study-card');
          const mainEl = document.querySelector('main');
          if (card && card.scrollHeight > card.clientHeight + 20) {
            card.scrollTop = 140;
            return { target: 'card', value: Math.round(card.scrollTop) };
          }
          if (mainEl && mainEl.scrollHeight > mainEl.clientHeight + 20) {
            mainEl.scrollTop = 140;
            return { target: 'main', value: Math.round(mainEl.scrollTop) };
          }
          window.scrollTo(0, 140);
          return { target: 'window', value: Math.round(window.scrollY) };
        });
        expect(scrollBefore.value).toBeGreaterThan(0);

        const footerCheck = await page.evaluate(() => {
          const pop = document.querySelector('.word-popover');
          const footer = document.querySelector('.word-popover-footer');
          if (!pop || !footer) return null;
          pop.scrollTop = pop.scrollHeight;
          const popRect = pop.getBoundingClientRect();
          const footRect = footer.getBoundingClientRect();
          const style = getComputedStyle(footer);
          const visibleText = pop.innerText;
          const epistemicCount = pop.querySelectorAll('.capture-actions button').length;
          return {
            position: style.position,
            bottom: style.bottom,
            footLeft: footRect.left,
            footRight: footRect.right,
            footBottom: footRect.bottom,
            footHeight: footRect.height,
            popBottom: popRect.bottom,
            overflowX: document.documentElement.scrollWidth > window.innerWidth,
            hasRawInternalId: /\b(?:vocab:|grammar:|taskKey|cmdId)\b/.test(visibleText),
            epistemicCount,
            hasPracticeOnce: Boolean(footer.querySelector('[data-word-action="practice-once"]')),
            hasStudyNext: Boolean(footer.querySelector('[data-word-action="study-next"]')),
            hasSkip: Boolean(footer.querySelector('[data-word-action="skip"]')),
          };
        });
        expect(footerCheck).toBeTruthy();
        expect(footerCheck.position).toBe('sticky');
        expect(footerCheck.footHeight).toBeGreaterThan(0);
        expect(footerCheck.footRight).toBeLessThanOrEqual(390.5);
        expect(footerCheck.footBottom).toBeLessThanOrEqual(844.5);
        expect(footerCheck.overflowX).toBe(false);
        expect(footerCheck.hasRawInternalId).toBe(false);
        expect(footerCheck.epistemicCount).toBe(3);
        expect(footerCheck.hasPracticeOnce).toBe(true);
        expect(footerCheck.hasStudyNext).toBe(true);
        expect(footerCheck.hasSkip).toBe(true);

        // 3. Strictly suppress 1-4 FSRS rating keys while word popover is open
        for (const key of ['1', '2', '3', '4']) {
          await page.keyboard.press(key);
        }
        const reviewsAfterPopoverKeys = await page.evaluate(
          () => window.__PR5B__.backend.readProjection().reviews.length,
        );
        expect(reviewsAfterPopoverKeys).toBe(0);

        // 4. Launch voluntary ungraded Practice once -> Rehearsal + Transfer Check + 1-4 suppression + scroll restore
        await page.click('[data-word-action="practice-once"]');
        await page.waitForSelector('[data-practice-once-modal]');
        for (const key of ['1', '2', '3', '4']) {
          await page.keyboard.press(key);
        }
        const practiceState = await page.evaluate(() => {
          const modal = document.querySelector('[data-practice-once-modal]');
          return {
            modeBadge: modal?.querySelector('[data-practice-mode]')?.getAttribute('data-practice-mode'),
            hasRehearsalTab: Boolean(modal?.querySelector('[data-practice-switch="rehearsal"]')),
            hasTransferTab: Boolean(modal?.querySelector('[data-practice-switch="transfer"]')),
            answerHiddenInitially: !modal?.querySelector('[data-practice-once-answer]'),
            hasRevealButton: Boolean(modal?.querySelector('[data-practice-once-reveal]')),
          };
        });
        expect(practiceState.modeBadge).toBe('rehearsal');
        expect(practiceState.hasRehearsalTab).toBe(true);
        expect(practiceState.hasTransferTab).toBe(true);
        expect(practiceState.answerHiddenInitially).toBe(true);
        expect(practiceState.hasRevealButton).toBe(true);

        await page.click('[data-practice-once-reveal]');
        const glossVisibleAfterReveal = await page.evaluate(() =>
          Boolean(document.querySelector('[data-practice-once-answer]')),
        );
        expect(glossVisibleAfterReveal).toBe(true);

        await page.click('[data-practice-switch="transfer"]');
        const transferLabelled = await page.evaluate(
          () => document.querySelector('[data-practice-mode]')?.getAttribute('data-practice-mode') === 'transfer',
        );
        expect(transferLabelled).toBe(true);

        // Perturb scroll while Practice once modal is open to prove closePracticeOnce actively restores it!
        await page.evaluate((target) => {
          if (target === 'card') {
            const c = document.querySelector('.study-card');
            if (c) c.scrollTop = 0;
          } else if (target === 'main') {
            const m = document.querySelector('main');
            if (m) m.scrollTop = 0;
          } else {
            window.scrollTo(0, 0);
          }
        }, scrollBefore.target);

        await page.click('[data-practice-once-close]');
        await page.waitForFunction(() => !document.querySelector('[data-practice-once-modal]'));

        const afterPractice = await page.evaluate((target) => {
          const scrollVal =
            target === 'card'
              ? Math.round(document.querySelector('.study-card')?.scrollTop || 0)
              : target === 'main'
                ? Math.round(document.querySelector('main')?.scrollTop || 0)
                : Math.round(window.scrollY);
          return {
            scrollVal,
            reviewCount: window.__PR5B__.backend.readProjection().reviews.length,
            introCount: Object.keys(window.__PR5B__.backend.readProjection().introductions).length,
          };
        }, scrollBefore.target);
        expect(afterPractice.reviewCount).toBe(0);
        expect(afterPractice.introCount).toBe(0);
        expect(Math.abs(afterPractice.scrollVal - scrollBefore.value)).toBeLessThanOrEqual(2);

        // 5. Navigate to Words -> Reading Encounters (dedupe same-passage repeat taps into 1 row!)
        await page.evaluate(() => window.__PR5B__.app.navigate('words'));
        await page.waitForSelector('[data-words-tab="encounters"]');
        await page.click('[data-words-tab="encounters"]');
        await page.waitForSelector('[data-reading-encounters]');

        const encounterRows = await page.evaluate(() => {
          const rows = [...document.querySelectorAll('[data-encounter-row]')];
          const researcherRows = rows.filter((el) => el.dataset.encounterSurface === '研究者');
          return {
            researcherRowCount: researcherRows.length,
            researcherTapCount: Number(researcherRows[0]?.dataset.encounterCount || 0),
          };
        });
        expect(encounterRows.researcherRowCount).toBe(1);
        // 2 seeded captures + 1 live lookup click on 研究者 in the same passage -> 1 deduplicated row with count 3
        expect(encounterRows.researcherTapCount).toBe(3);

        // 6. Words -> Drafts: edit-invalidates-review + 4 dispositions + selectable 73->65 historical preview
        await page.click('[data-words-tab="drafts"]');
        await page.waitForSelector('[data-words-drafts]');

        const draftsCheck = await page.evaluate(() => {
          const card = document.querySelector('[data-draft-card="draft-1"]');
          const actions = [...document.querySelectorAll('[data-draft-action]')].map(
            (el) => el.dataset.draftAction,
          );
          const preview = document.querySelector('[data-historical-preview]');
          const checkboxes = [...document.querySelectorAll('[data-historical-select]')];
          return {
            hasCard: Boolean(card),
            actions,
            hasPreview: Boolean(preview),
            distinctSurfaceCheckboxes: checkboxes.length,
          };
        });
        expect(draftsCheck.hasCard).toBe(true);
        expect(draftsCheck.actions).toEqual([
          'save',
          'add-to-study',
          'save-and-study-next',
          'discard',
        ]);
        expect(draftsCheck.hasPreview).toBe(true);
        expect(draftsCheck.distinctSurfaceCheckboxes).toBe(65);

        // Edit invalidates review and disables save/add/study-next until re-reviewed
        await page.click('[data-draft-edit="draft-1"]');
        const afterEdit = await page.evaluate(() => {
          const card = document.querySelector('[data-draft-card="draft-1"]');
          return {
            invalidated: card?.dataset.reviewInvalidated === 'true',
            warningShown: Boolean(card?.querySelector('[data-edit-invalidated-review]')),
            saveDisabled: Boolean(card?.querySelector('[data-draft-action="save"]')?.disabled),
            addDisabled: Boolean(card?.querySelector('[data-draft-action="add-to-study"]')?.disabled),
            studyNextDisabled: Boolean(
              card?.querySelector('[data-draft-action="save-and-study-next"]')?.disabled,
            ),
          };
        });
        expect(afterEdit).toEqual({
          invalidated: true,
          warningShown: true,
          saveDisabled: true,
          addDisabled: true,
          studyNextDisabled: true,
        });

        expect(pageErrors).toEqual([]);
      } finally {
        await browser?.close();
        server.closeAllConnections?.();
        await new Promise((resolveClose) => server.close(() => resolveClose()));
      }
    },
    30_000,
  );
});
