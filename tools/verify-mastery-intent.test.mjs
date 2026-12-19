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
import vm from 'node:vm';

import { chromium } from 'playwright-core';
import ts from 'typescript';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  DEPTH_NAMES,
  DEPTH_ORDER,
  DEPTH_OWNED_S,
  DEPTH_RECALLED_S,
  DEPTH_RECALL_R,
  computeFsrsRetrievability,
  masteryView,
  replay,
} from '../packages/domain/src/index.ts';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';
import { readAuthoredCorridor } from '../prototypes/corridor/tools/authored-corridor-source.mjs';
import { createBunkiStudyAdapter } from '../prototypes/corridor/study-engine-adapter.mjs';
import { createSharedStudySync } from '../prototypes/corridor/shared-study-sync.mjs';
import * as engine from '../prototypes/corridor/vendor/shared-study-engine/client/engine.mjs';
import * as fsrsApi from '../prototypes/corridor/vendor/shared-study-engine/client/vendor/ts-fsrs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');
const ENGINE_DIR = join(REPO, 'prototypes/corridor/vendor/shared-study-engine');

const FROZEN_REDUCER_SHA256 = '642ca6b6759de4cb137b3041670dab5457ad7d600603c58136bd923d14008686';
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

    // --- REAL Corridor authored wordDepth + depthIdentityMatch parity (WITHOUT domainMasteryView delegation!) ---
    const corridorSource = readAuthoredCorridor(join(REPO, 'prototypes/corridor')).source;
    const corridorAst = ts.createSourceFile(
      'corridor.js',
      corridorSource,
      ts.ScriptTarget.Latest,
      true,
    );
    const CORRIDOR_G2_NAMES = new Set([
      'DEPTH_ORDER',
      'DEPTH_RECALL_R',
      'DEPTH_RECALLED_S',
      'DEPTH_OWNED_S',
      'depthRank',
      'deeperDepth',
      'shallowerDepth',
      'encounterIdentity',
      'encounterKey',
      'depthIdentityMatch',
      'depthIndexMemo',
      'depthIndex',
      'depthRetrievability',
      'notYetReleased',
      'wordDepth',
      'MET_KEY_MAX',
      'MET_KINDS',
      'validMetKey',
      'validMetEntry',
      'validMetRoot',
      'metReadable',
      'KANA_VOWEL_ROWS',
      'kanaReadingKey',
      'KATA_TO_HIRA_OFFSET',
      'kataToHira',
      'entryKanaIndex',
      'wordCardIdentity',
      'wordAnswerIdentity',
      'savedAnswerFor',
      'wordSelection',
      'nonBlankMeanings',
      'srsKey',
      'srsSchedulerInstant',
      'owns',
      'plainRecord',
      'nonEmptyString',
      'finiteNumber',
      'safeJsonValue',
    ]);
    const corridorG2Code = corridorAst.statements
      .filter((stmt) => {
        const names = ts.isFunctionDeclaration(stmt)
          ? [stmt.name?.text]
          : ts.isVariableStatement(stmt)
            ? stmt.declarationList.declarations.map((d) => d.name.getText(corridorAst))
            : [];
        return names.some((n) => CORRIDOR_G2_NAMES.has(n));
      })
      .map((stmt) => stmt.getText(corridorAst))
      .join('\n');
    const corridorRows = new Map([
      ['1001', [1001, '未見', 'みけん', 'unseen', ['未見'], ['みけん'], ['unseen']]],
      ['1002', [1002, '出会う', 'であう', 'meet', ['出会う'], ['であう'], ['meet']]],
      ['1003', [1003, '再会', 'さいかい', 'reunion', ['再会'], ['さいかい'], ['reunion']]],
      ['1004', [1004, '新語', 'しんご', 'new word', ['新語'], ['しんご'], ['new word']]],
      ['1005', [1005, '学習', 'がくしゅう', 'study', ['学習'], ['がくしゅう'], ['study']]],
      ['1006', [1006, '記憶', 'きおく', 'memory', ['記憶'], ['きおく'], ['memory']]],
      ['1007', [1007, '馴染み', 'なじみ', 'familiar', ['馴染み'], ['なじみ'], ['familiar']]],
      ['1008', [1008, '確認', 'かくにん', 'confirm', ['確認'], ['かくにん'], ['confirm']]],
      ['1010', [1010, '既知', 'きち', 'known', ['既知'], ['きち'], ['known']]],
      [
        '1538330',
        [1538330, '訳', 'わけ', 'reason', ['訳'], ['わけ', 'やく'], ['reason', 'translation']],
      ],
      ['1600000', [1600000, '橋', 'はし', 'bridge', ['橋'], ['はし'], ['bridge']]],
    ]);
    const corridorCtx = vm.createContext({
      S: null,
      Date,
      Math,
      JSON,
      Set,
      Map,
      console: { log() {}, warn() {}, error() {} },
      D: { dict: {}, words: {}, kanji: {}, passages: [] },
      scheduler: {
        get_retrievability: (rawCard, at) =>
          tsScheduler.get_retrievability(
            { ...rawCard, due: new Date(rawCard.due), last_review: new Date(rawCard.last_review) },
            at,
            false,
          ),
      },
      dictionaryRowBySeq: (seq) => corridorRows.get(String(seq)) || null,
      dictionaryAnsweredForm: () => false,
      dictionaryRowsReadAs: () => [],
      // Deliberately omit domainMasteryView so Corridor runs its own independent reference logic!
    });
    vm.runInContext(
      `${corridorG2Code}\n;globalThis.__wordDepth=wordDepth;globalThis.__depthIdentityMatch=depthIdentityMatch;`,
      corridorCtx,
    );

    // Compare EVERY word fixture directly against REAL Corridor wordDepth using real Corridor met.version=1 format!
    const toCorridorMet = (met) => {
      if (!met || !met.entries) return null;
      const entries = {};
      for (const [k, entry] of Object.entries(met.entries)) {
        if (!entry) continue;
        const clean = { days: entry.days, first: entry.first, last: entry.last };
        if (entry.said) clean.said = entry.said;
        entries[k] = clean;
      }
      return { version: 1, entries };
    };
    for (const fx of fixtures) {
      if (fx.target.t !== 'word') continue;
      // For fixture 11 (訳 read やく beside わけ #1538330), Corridor marks 訳+やく as unresolved (capped at met, no ring)
      // when #1538330 only has reading わけ; test exact Corridor parity with real met.version=1!
      const cRecord = {
        taken: [],
        lists: {},
        srs: {},
        revlog: [],
        obslog: [],
        stats: {},
        suspended: {},
        deepWords: {},
        readDone: {},
        ...fx.record,
        met: toCorridorMet(fx.record.met),
      };
      const node = {
        t: 'word',
        id: fx.target.id,
        seq: fx.target.identity.seq,
        reading: fx.target.identity.reading,
      };
      const fromCorridor = corridorCtx.__wordDepth(node, cRecord, asOfMs);
      const fromDomain = masteryView(fx.target, cRecord, undefined, asOfMs);
      expect(fromDomain?.depth, `Corridor parity depth ${fx.name}`).toBe(fromCorridor?.depth);
      expect(fromDomain?.kept, `Corridor parity kept ${fx.name}`).toBe(fromCorridor?.kept);
      expect(fromDomain?.otherKept, `Corridor parity otherKept ${fx.name}`).toBe(
        fromCorridor?.otherKept,
      );
      expect(fromDomain?.cap, `Corridor parity cap ${fx.name}`).toBe(fromCorridor?.cap);
    }

    // Round 2 parity bug #4: matching seq with missing reading MUST report 'compatible' (at most encounter depth, NEVER 'owned')!
    const seqMissingReadingMatch = corridorCtx.__depthIdentityMatch(
      { id: '橋', kind: 'seq', seq: '1600000', reading: null },
      { id: '橋', kind: 'seq', seq: '1600000', reading: 'はし' },
    );
    expect(seqMissingReadingMatch).toBe('compatible');
    const missingReadingDomain = masteryView(
      {
        t: 'word',
        id: '橋',
        identity: { id: '橋', kind: 'seq', seq: '1600000', reading: null },
      },
      {
        met: {
          v: 1,
          entries: {
            [JSON.stringify([1, 'word', '橋', 'seq', '1600000', null])]: {
              days: 1,
              first: 20795,
              last: 20795,
              said: null,
            },
          },
        },
        srs: {
          'word:橋': { state: 2, stability: 45, due: isoOffset(40), last_review: isoOffset(-5) },
        },
        taken: [{ t: 'word', id: '橋', entrySeq: '1600000', cueReading: 'はし' }],
        revlog: [[asOfMs - 5 * dayMs, 'word:橋', 4]],
      },
      undefined,
      asOfMs,
    );
    expect(missingReadingDomain?.match).toBe('compatible');
    expect(missingReadingDomain?.kept).toBe(true);
    expect(missingReadingDomain?.depth).toBe('met');
    expect(missingReadingDomain?.review).toBeNull();

    // Round 2 parity bug #1: REAL @bunki/domain DerivedState uses ARRAY `memoryStates: MemoryState[]`!
    const domainArrayState = masteryView(
      { t: 'task', id: '構造', contractId: 'contract:vocab:1' },
      {
        memoryStates: [
          {
            contractId: 'contract:vocab:other',
            active: true,
            phase: 'new',
            stability: 0,
            dueAt: isoOffset(0),
            lastReviewedAt: null,
            schedulerAnchorAt: isoOffset(0),
          },
          {
            contractId: 'contract:vocab:1',
            active: true,
            phase: 'review',
            stability: 42,
            dueAt: isoOffset(38),
            lastReviewedAt: isoOffset(-4),
            schedulerAnchorAt: isoOffset(-4),
          },
        ],
      },
      undefined,
      asOfIso,
    );
    expect(domainArrayState?.depth).toBe('owned');
    expect(domainArrayState?.kept).toBe(true);
    expect(domainArrayState?.review?.stability).toBe(42);

    // Round 2 parity bug #2: REAL captures use `ts` (epoch ms) -> 2 distinct days produces 'again', NOT 'unmet'!
    const realTsCaptures = masteryView(
      { t: 'word', taskKey: 'vocab:real-ts', id: '指標' },
      {
        tasks: {},
        reviews: [],
        captures: [
          { targetTaskKey: 'vocab:real-ts', surface: '指標', ts: asOfMs - 3 * dayMs },
          { targetTaskKey: 'vocab:real-ts', surface: '指標', ts: asOfMs - 1 * dayMs },
        ],
      },
      undefined,
      asOfMs,
    );
    expect(realTsCaptures?.days).toBe(2);
    expect(realTsCaptures?.depth).toBe('again');

    // Round 2 parity bug #3: REAL @bunki/domain `gateDecisions` & shared-study `effectiveRating` release "Not yet"!
    const domainNotYetReleased = masteryView(
      { t: 'task', id: '解除語', contractId: 'contract:release:1' },
      {
        met: {
          v: 1,
          entries: {
            'contract:release:1': {
              days: 2,
              first: 20790,
              last: 20795,
              said: { value: 'not-yet', at: asOfMs - 2 * dayMs, cursor: 1 },
            },
          },
        },
        memoryStates: [
          {
            contractId: 'contract:release:1',
            phase: 'review',
            stability: 40,
            dueAt: isoOffset(35),
            lastReviewedAt: isoOffset(-1),
            schedulerAnchorAt: isoOffset(-1),
          },
        ],
        gateDecisions: [
          {
            eventId: 'ev-0',
            type: 'ReviewGraded',
            contractId: 'contract:release:1',
            admitted: true,
            effectiveGrade: 'hard',
            at: isoOffset(-3),
          },
          {
            eventId: 'ev-1',
            type: 'ReviewGraded',
            contractId: 'contract:release:1',
            admitted: true,
            effectiveGrade: 'good',
            at: isoOffset(-1),
          },
        ],
        observations: [
          {
            eventId: 'ev-1',
            type: 'ReviewGraded',
            tier: 'A',
            at: isoOffset(-1),
            contractId: 'contract:release:1',
            superseded: false,
          },
        ],
      },
      undefined,
      asOfIso,
    );
    expect(domainNotYetReleased?.depth).toBe('owned');
    expect(domainNotYetReleased?.cap).toBeNull();

    const sharedNotYetReleased = masteryView(
      { t: 'word', taskKey: 'vocab:shared-release', id: '回復' },
      {
        met: {
          v: 1,
          entries: {
            'vocab:shared-release': {
              days: 2,
              first: 20790,
              last: 20795,
              said: { value: 'not-yet', at: asOfMs - 2 * dayMs, cursor: 0 },
            },
          },
        },
        tasks: {
          'vocab:shared-release': {
            card: { state: 2, stability: 40, due: isoOffset(35), last_review: isoOffset(-1) },
          },
        },
        reviews: [
          {
            taskKey: 'vocab:shared-release',
            rawRating: 3,
            effectiveRating: 3,
            undoneAt: null,
            ts: asOfMs - dayMs,
          },
        ],
      },
      undefined,
      asOfIso,
    );
    expect(sharedNotYetReleased?.depth).toBe('owned');
    expect(sharedNotYetReleased?.cap).toBeNull();

    // Round 3 parity bug #5a: Corridor revlog `cursor > 0` MUST NOT skip earlier-indexed
    // domain `gateDecisions` when `occurredAt > said.at`!
    const cursorIndependentDomainRelease = masteryView(
      { t: 'task', id: '指標語', contractId: 'contract:cursor-bug' },
      {
        met: {
          v: 1,
          entries: {
            'contract:cursor-bug': {
              days: 2,
              first: 20790,
              last: 20795,
              said: { value: 'not-yet', at: asOfMs - 2 * dayMs, cursor: 5 },
            },
          },
        },
        memoryStates: [
          {
            contractId: 'contract:cursor-bug',
            phase: 'review',
            stability: 40,
            dueAt: isoOffset(35),
            lastReviewedAt: isoOffset(-1),
            schedulerAnchorAt: isoOffset(-1),
          },
        ],
        gateDecisions: [
          // Index 0 < cursor 5, but occurredAt (-1d) > said.at (-2d) -> MUST release "Not yet"!
          {
            eventId: 'ev-after-said',
            type: 'ReviewGraded',
            contractId: 'contract:cursor-bug',
            admitted: true,
            effectiveGrade: 'good',
            at: isoOffset(-1),
          },
        ],
        observations: [
          {
            eventId: 'ev-after-said',
            type: 'ReviewGraded',
            tier: 'A',
            at: isoOffset(-1),
            contractId: 'contract:cursor-bug',
            superseded: false,
          },
        ],
      },
      undefined,
      asOfIso,
    );
    expect(cursorIndependentDomainRelease?.depth).toBe('owned');
    expect(cursorIndependentDomainRelease?.cap).toBeNull();

    // Round 3 parity bug #5b: Unconfirmed Easy REJECTED by domain evidence gate (`gate.ts:323`)
    // MUST NEVER release "Not yet" (neither with gateDecisions nor in events-only fallback)!
    const rejectedEasyStillCapped = masteryView(
      { t: 'task', id: '未確認簡単', contractId: 'contract:easy-reject' },
      {
        met: {
          v: 1,
          entries: {
            'contract:easy-reject': {
              days: 2,
              first: 20790,
              last: 20795,
              said: { value: 'not-yet', at: asOfMs - 2 * dayMs, cursor: 0 },
            },
          },
        },
        memoryStates: [
          {
            contractId: 'contract:easy-reject',
            phase: 'review',
            stability: 40,
            dueAt: isoOffset(35),
            lastReviewedAt: isoOffset(-1),
            schedulerAnchorAt: isoOffset(-1),
          },
        ],
        gateDecisions: [
          {
            eventId: 'ev-easy-rej',
            type: 'ReviewGraded',
            contractId: 'contract:easy-reject',
            admitted: false,
            reason: 'easy_requires_user_confirmation',
            effectiveGrade: 'easy',
            at: isoOffset(-1),
          },
        ],
        events: [
          {
            eventId: 'ev-easy-rej',
            type: 'ReviewGraded',
            contractId: 'contract:easy-reject',
            grade: 'easy',
            occurredAt: isoOffset(-1),
          },
        ],
      },
      undefined,
      asOfIso,
    );
    expect(rejectedEasyStillCapped?.depth).toBe('again');
    expect(rejectedEasyStillCapped?.cap).toBe('not-yet');

    const eventsOnlyUnconfirmedEasy = masteryView(
      { t: 'task', id: '未確認簡単2', contractId: 'contract:easy-events-only' },
      {
        met: {
          v: 1,
          entries: {
            'contract:easy-events-only': {
              days: 2,
              first: 20790,
              last: 20795,
              said: { value: 'not-yet', at: asOfMs - 2 * dayMs, cursor: 0 },
            },
          },
        },
        memoryStates: [
          {
            contractId: 'contract:easy-events-only',
            phase: 'review',
            stability: 40,
            dueAt: isoOffset(35),
            lastReviewedAt: isoOffset(-1),
            schedulerAnchorAt: isoOffset(-1),
          },
        ],
        events: [
          {
            eventId: 'ev-easy-unconf',
            type: 'ReviewGraded',
            contractId: 'contract:easy-events-only',
            grade: 'easy',
            occurredAt: isoOffset(-1),
          },
        ],
      },
      undefined,
      asOfIso,
    );
    expect(eventsOnlyUnconfirmedEasy?.depth).toBe('again');
    expect(eventsOnlyUnconfirmedEasy?.cap).toBe('not-yet');

    // Round 4 Item 7a: Events-only path MUST reject contract_unknown and contract_invalid even with confirmed Easy!
    const unknownContractConfirmedEasy = masteryView(
      { t: 'task', id: '未知契約', contractId: 'contract:never-created' },
      {
        met: {
          v: 1,
          entries: {
            'contract:never-created': {
              days: 2,
              first: 20790,
              last: 20795,
              said: { value: 'not-yet', at: asOfMs - 2 * dayMs, cursor: 0 },
            },
          },
        },
        memoryStates: [
          {
            contractId: 'contract:never-created',
            phase: 'review',
            stability: 40,
            dueAt: isoOffset(35),
            lastReviewedAt: isoOffset(-1),
            schedulerAnchorAt: isoOffset(-1),
          },
        ],
        events: [
          {
            eventId: 'ev-unknown-easy',
            type: 'ReviewGraded',
            contractId: 'contract:never-created',
            grade: 'easy',
            userConfirmedEasy: true,
            tier: 'A',
            occurredAt: isoOffset(-1),
          },
        ],
      },
      undefined,
      asOfIso,
    );
    expect(unknownContractConfirmedEasy?.depth).toBe('again');
    expect(unknownContractConfirmedEasy?.cap).toBe('not-yet');

    const invalidContractConfirmedEasy = masteryView(
      { t: 'task', id: '無効契約', contractId: 'contract:invalid-free' },
      {
        met: {
          v: 1,
          entries: {
            'contract:invalid-free': {
              days: 2,
              first: 20790,
              last: 20795,
              said: { value: 'not-yet', at: asOfMs - 2 * dayMs, cursor: 0 },
            },
          },
        },
        memoryStates: [
          {
            contractId: 'contract:invalid-free',
            phase: 'review',
            stability: 40,
            dueAt: isoOffset(35),
            lastReviewedAt: isoOffset(-1),
            schedulerAnchorAt: isoOffset(-1),
          },
        ],
        events: [
          {
            eventId: 'ev-invalid-contract',
            type: 'ContractCreated',
            contractId: 'contract:invalid-free',
            targetComponentId: 'kc:無効契約',
            skill: 'meaning_to_production',
            responseModality: 'free',
            acceptedAnswers: ['invalid-closed-list-on-free'],
            occurredAt: isoOffset(-5),
          },
          {
            eventId: 'ev-invalid-easy',
            type: 'ReviewGraded',
            contractId: 'contract:invalid-free',
            grade: 'easy',
            userConfirmedEasy: true,
            tier: 'A',
            occurredAt: isoOffset(-1),
          },
        ],
      },
      undefined,
      asOfIso,
    );
    expect(invalidContractConfirmedEasy?.depth).toBe('again');
    expect(invalidContractConfirmedEasy?.cap).toBe('not-yet');

    // Round 4 Item 7b: Shared-study path MUST NEVER use array index to release a timestamped "Not yet" for undated review rows!
    const undatedSharedReviewStillCapped = masteryView(
      { t: 'word', taskKey: 'vocab:undated-not-yet', id: '日付無' },
      {
        met: {
          v: 1,
          entries: {
            'vocab:undated-not-yet': {
              days: 2,
              first: 20790,
              last: 20795,
              said: { value: 'not-yet', at: asOfMs - 2 * dayMs, cursor: 0 },
            },
          },
        },
        tasks: {
          'vocab:undated-not-yet': {
            card: { state: 2, stability: 40, due: isoOffset(35), last_review: isoOffset(-1) },
          },
        },
        reviews: [{ taskKey: 'vocab:undated-not-yet', rating: 4 }],
        captures: [],
      },
      undefined,
      asOfIso,
    );
    expect(undatedSharedReviewStillCapped?.depth).toBe('again');
    expect(undatedSharedReviewStillCapped?.cap).toBe('not-yet');

    // Round 4 Item 8: Passing ONLY real `replay(events)` output (NO separate `events` arg!) yields encounterDays === 2!
    const replayedDerived = replay([
      {
        eventId: 'ev-r4-cap-1',
        v: 1,
        occurredAt: isoOffset(-6),
        idempotencyKey: 'cap:r4:1',
        type: 'EncounterCaptured',
        encounterId: 'enc-r4-1',
        threadId: 'thread-r4-1',
        text: '周囲の状況を静かに観察した。',
        span: { start: 0, end: 2 },
        sourceRef: { sourceId: 'src-r4-1', kind: 'text' },
        provenance: {
          source: 'user_encounter',
          license: 'user_owned',
          modificationStatus: 'unmodified',
          reviewStatus: 'user_reviewed',
        },
      },
      {
        eventId: 'ev-r4-contract-1',
        v: 1,
        occurredAt: isoOffset(-5),
        idempotencyKey: 'contract:r4:1',
        type: 'ContractCreated',
        contractId: 'contract:r4-obs',
        contractVersion: 1,
        targetComponentId: 'kc:周囲',
        skill: 'form_to_meaning',
        cueModality: 'text',
        responseModality: 'choice',
        acceptedAnswers: ['surroundings'],
        hintPolicy: { hintsAllowed: false, maxHints: 0 },
        revealPolicy: { revealAllowed: true, revealIsRecorded: true },
        promptFamilyVersion: 'pf-meaning-v1',
      },
      {
        eventId: 'ev-r4-lookup-1',
        v: 1,
        occurredAt: isoOffset(-4),
        idempotencyKey: 'lookup:r4:1',
        type: 'LookupFrictionLogged',
        targetRef: { targetType: 'component', targetId: 'kc:周囲' },
        context: 'reading',
      },
      {
        eventId: 'ev-r4-expose-2',
        v: 1,
        occurredAt: isoOffset(-1),
        idempotencyKey: 'expose:r4:2',
        type: 'ExposureLogged',
        componentIds: ['kc:周囲', 'kc:状況'],
        experienceId: 'exp-r4-1',
        tier: 'D',
      },
    ]);
    // Verify ONLY replay(events) output is passed (zero `events` property!)
    expect('events' in replayedDerived).toBe(false);
    const replayOnlyEncounter = masteryView(
      { t: 'task', id: 'kc:周囲', contractId: 'contract:r4-obs', componentId: 'kc:周囲' },
      replayedDerived,
      undefined,
      asOfIso,
    );
    expect(replayOnlyEncounter?.days).toBe(2);
    expect(replayOnlyEncounter?.depth).toBe('again');

    // Round 5 Item 5: Events-only `masteryView` delegates directly to real `replay()` and MUST match
    // `replay()`-backed `masteryView` on all 3 edge cases:
    // (a) Good review with NO captured thread -> rejected (cap stays 'not-yet')
    // (b) Discrimination review on a 'learn' thread -> rejected (cap stays 'not-yet')
    // (c) Valid whole-text capture WITHOUT explicit span -> admitted (releases 'not-yet' cap!)
    const makeOwnedMemState = (contractId) => ({
      contractId,
      phase: 'review',
      stability: 40,
      dueAt: isoOffset(35),
      lastReviewedAt: isoOffset(-1),
      schedulerAnchorAt: isoOffset(-1),
    });
    const makeNotYetMet = (contractId) => ({
      v: 1,
      entries: {
        [contractId]: {
          days: 2,
          first: 20790,
          last: 20795,
          said: { value: 'not-yet', at: asOfMs - 2 * dayMs, cursor: 0 },
        },
      },
    });
    const r5EventsNoThread = [
      {
        eventId: 'ev-r5-nt-contract',
        v: 1,
        occurredAt: isoOffset(-5),
        idempotencyKey: 'r5:nt:contract',
        type: 'ContractCreated',
        contractId: 'contract:r5-no-thread',
        contractVersion: 1,
        targetComponentId: 'kc:孤立語',
        skill: 'form_to_meaning',
        cueModality: 'text',
        responseModality: 'choice',
        acceptedAnswers: ['isolated'],
        hintPolicy: { hintsAllowed: false, maxHints: 0 },
        revealPolicy: { revealAllowed: true, revealIsRecorded: true },
        promptFamilyVersion: 'pf-v1',
      },
      {
        eventId: 'ev-r5-nt-review',
        v: 1,
        occurredAt: isoOffset(-1),
        idempotencyKey: 'r5:nt:review',
        type: 'ReviewGraded',
        contractId: 'contract:r5-no-thread',
        grade: 'good',
        effectiveGrade: 'good',
        tier: 'A',
        context: 'standalone',
        revealedBeforeRecall: false,
        userConfirmedEasy: false,
        hintsUsed: 0,
        latencyMs: 1100,
      },
    ];
    const r5ReplayedNoThread = replay(r5EventsNoThread);
    const r5TargetNoThread = {
      t: 'task',
      id: 'kc:孤立語',
      contractId: 'contract:r5-no-thread',
      componentId: 'kc:孤立語',
    };
    const r5ViewNoThreadEvents = masteryView(
      r5TargetNoThread,
      {
        met: makeNotYetMet('contract:r5-no-thread'),
        memoryStates: [makeOwnedMemState('contract:r5-no-thread')],
        events: r5EventsNoThread,
      },
      undefined,
      asOfIso,
    );
    const r5ViewNoThreadReplayed = masteryView(
      r5TargetNoThread,
      {
        ...r5ReplayedNoThread,
        met: makeNotYetMet('contract:r5-no-thread'),
        memoryStates: [makeOwnedMemState('contract:r5-no-thread')],
      },
      undefined,
      asOfIso,
    );
    expect(r5ViewNoThreadEvents).toEqual(r5ViewNoThreadReplayed);
    expect(r5ViewNoThreadEvents?.depth).toBe('again');
    expect(r5ViewNoThreadEvents?.cap).toBe('not-yet');

    const r5EventsDiscLearn = [
      {
        eventId: 'ev-r5-dl-cap',
        v: 1,
        occurredAt: isoOffset(-6),
        idempotencyKey: 'r5:dl:cap',
        type: 'EncounterCaptured',
        encounterId: 'enc-r5-dl',
        threadId: 'thread-r5-dl',
        text: '区別',
        sourceRef: { sourceId: 'src-r5-dl', kind: 'text' },
        provenance: {
          source: 'user_encounter',
          license: 'user_owned',
          modificationStatus: 'unmodified',
          reviewStatus: 'user_reviewed',
        },
      },
      {
        eventId: 'ev-r5-dl-prom',
        v: 1,
        occurredAt: isoOffset(-5),
        idempotencyKey: 'r5:dl:prom',
        type: 'ThreadPromotionChanged',
        threadId: 'thread-r5-dl',
        from: 'captured',
        to: 'learn',
        origin: 'user',
      },
      {
        eventId: 'ev-r5-dl-contract',
        v: 1,
        occurredAt: isoOffset(-4),
        idempotencyKey: 'r5:dl:contract',
        type: 'ContractCreated',
        contractId: 'contract:r5-disc-learn',
        contractVersion: 1,
        targetComponentId: 'kc:区別',
        skill: 'discrimination',
        cueModality: 'text',
        responseModality: 'choice',
        acceptedAnswers: ['distinction'],
        hintPolicy: { hintsAllowed: false, maxHints: 0 },
        revealPolicy: { revealAllowed: true, revealIsRecorded: true },
        promptFamilyVersion: 'pf-v1',
      },
      {
        eventId: 'ev-r5-dl-review',
        v: 1,
        occurredAt: isoOffset(-1),
        idempotencyKey: 'r5:dl:review',
        type: 'ReviewGraded',
        contractId: 'contract:r5-disc-learn',
        grade: 'good',
        effectiveGrade: 'good',
        tier: 'A',
        context: 'standalone',
        revealedBeforeRecall: false,
        userConfirmedEasy: false,
        hintsUsed: 0,
        latencyMs: 1200,
      },
    ];
    const r5ReplayedDiscLearn = replay(r5EventsDiscLearn);
    const r5TargetDiscLearn = {
      t: 'task',
      id: 'kc:区別',
      contractId: 'contract:r5-disc-learn',
      componentId: 'kc:区別',
    };
    const r5ViewDiscLearnEvents = masteryView(
      r5TargetDiscLearn,
      {
        met: makeNotYetMet('contract:r5-disc-learn'),
        memoryStates: [makeOwnedMemState('contract:r5-disc-learn')],
        events: r5EventsDiscLearn,
      },
      undefined,
      asOfIso,
    );
    const r5ViewDiscLearnReplayed = masteryView(
      r5TargetDiscLearn,
      {
        ...r5ReplayedDiscLearn,
        met: makeNotYetMet('contract:r5-disc-learn'),
        memoryStates: [makeOwnedMemState('contract:r5-disc-learn')],
      },
      undefined,
      asOfIso,
    );
    expect(r5ViewDiscLearnEvents).toEqual(r5ViewDiscLearnReplayed);
    expect(r5ViewDiscLearnEvents?.depth).toBe('again');
    expect(r5ViewDiscLearnEvents?.cap).toBe('not-yet');

    const r5EventsWholeText = [
      {
        eventId: 'ev-r5-wt-cap',
        v: 1,
        occurredAt: isoOffset(-6),
        idempotencyKey: 'r5:wt:cap',
        type: 'EncounterCaptured',
        encounterId: 'enc-r5-wt',
        threadId: 'thread-r5-wt',
        text: '余韻',
        // Whole-text capture WITHOUT explicit span!
        sourceRef: { sourceId: 'src-r5-wt', kind: 'text' },
        provenance: {
          source: 'user_encounter',
          license: 'user_owned',
          modificationStatus: 'unmodified',
          reviewStatus: 'user_reviewed',
        },
      },
      {
        eventId: 'ev-r5-wt-prom',
        v: 1,
        occurredAt: isoOffset(-5),
        idempotencyKey: 'r5:wt:prom',
        type: 'ThreadPromotionChanged',
        threadId: 'thread-r5-wt',
        from: 'captured',
        to: 'learn',
        origin: 'user',
      },
      {
        eventId: 'ev-r5-wt-contract',
        v: 1,
        occurredAt: isoOffset(-4),
        idempotencyKey: 'r5:wt:contract',
        type: 'ContractCreated',
        contractId: 'contract:r5-whole-text',
        contractVersion: 1,
        targetComponentId: 'kc:余韻',
        skill: 'form_to_meaning',
        cueModality: 'text',
        responseModality: 'choice',
        acceptedAnswers: ['lingering resonance'],
        hintPolicy: { hintsAllowed: false, maxHints: 0 },
        revealPolicy: { revealAllowed: true, revealIsRecorded: true },
        promptFamilyVersion: 'pf-v1',
      },
      {
        eventId: 'ev-r5-wt-review',
        v: 1,
        occurredAt: isoOffset(-1),
        idempotencyKey: 'r5:wt:review',
        type: 'ReviewGraded',
        contractId: 'contract:r5-whole-text',
        grade: 'good',
        effectiveGrade: 'good',
        tier: 'A',
        context: 'standalone',
        revealedBeforeRecall: false,
        userConfirmedEasy: false,
        hintsUsed: 0,
        latencyMs: 900,
      },
    ];
    const r5ReplayedWholeText = replay(r5EventsWholeText);
    const r5TargetWholeText = {
      t: 'task',
      id: 'kc:余韻',
      contractId: 'contract:r5-whole-text',
      componentId: 'kc:余韻',
    };
    const r5ViewWholeTextEvents = masteryView(
      r5TargetWholeText,
      {
        met: makeNotYetMet('contract:r5-whole-text'),
        memoryStates: [makeOwnedMemState('contract:r5-whole-text')],
        events: r5EventsWholeText,
      },
      undefined,
      asOfIso,
    );
    const r5ViewWholeTextReplayed = masteryView(
      r5TargetWholeText,
      {
        ...r5ReplayedWholeText,
        met: makeNotYetMet('contract:r5-whole-text'),
        memoryStates: [makeOwnedMemState('contract:r5-whole-text')],
      },
      undefined,
      asOfIso,
    );
    expect(r5ViewWholeTextEvents).toEqual(r5ViewWholeTextReplayed);
    expect(r5ViewWholeTextEvents?.depth).toBe('owned');
    expect(r5ViewWholeTextEvents?.cap).toBeNull();

    // Round 5 Item 6: Lookup mastery target-type isolation — replayed lookup of kanji 日 (`targetType: 'kanji'`)
    // MUST NEVER credit word 日/ひ (`targetType: 'word'`) as met!
    const kanjiLookupReplayed = replay([
      {
        eventId: 'ev-r5-kanji-lookup',
        v: 1,
        occurredAt: isoOffset(-2),
        idempotencyKey: 'r5:kanji:lookup:hi',
        type: 'LookupFrictionLogged',
        targetRef: { targetType: 'kanji', targetId: '日' },
        context: 'reading',
      },
    ]);
    const wordHiFromKanjiLookup = masteryView(
      { t: 'word', id: '日', surface: '日', reading: 'ひ' },
      kanjiLookupReplayed,
      undefined,
      asOfIso,
    );
    expect(wordHiFromKanjiLookup?.depth).toBe('unmet');
    expect(wordHiFromKanjiLookup?.days).toBe(0);
    const kanjiHiFromKanjiLookup = masteryView(
      { t: 'kanji', id: '日' },
      kanjiLookupReplayed,
      undefined,
      asOfIso,
    );
    expect(kanjiHiFromKanjiLookup?.depth).toBe('met');
    expect(kanjiHiFromKanjiLookup?.days).toBe(1);

    // Round 6 Item 5: Normalize target.kind alongside target.t AND match lexeme lookups strictly against entity IDs (never threadId)!
    const wordHiWithKindAndComponent = masteryView(
      { kind: 'word', id: '日', reading: 'ひ', componentId: '日' },
      kanjiLookupReplayed,
      undefined,
      asOfIso,
    );
    expect(wordHiWithKindAndComponent?.depth).toBe('unmet');
    expect(wordHiWithKindAndComponent?.days).toBe(0);
    const builtWordHiWithKindAndComponent = learningCoreMod.masteryView(
      { kind: 'word', id: '日', reading: 'ひ', componentId: '日' },
      kanjiLookupReplayed,
      undefined,
      asOfIso,
    );
    expect(builtWordHiWithKindAndComponent?.depth).toBe('unmet');
    expect(builtWordHiWithKindAndComponent?.days).toBe(0);

    const lexeme123LookupReplayed = replay([
      {
        eventId: 'ev-r6-lexeme-123-lookup',
        v: 1,
        occurredAt: isoOffset(-1),
        idempotencyKey: 'r6:lexeme:lookup:123',
        type: 'LookupFrictionLogged',
        targetRef: { targetType: 'lexeme', targetId: '123' },
        context: 'reading',
      },
    ]);
    const unrelatedWordWithThread123 = masteryView(
      { kind: 'word', id: '猫', surface: '猫', reading: 'ねこ', threadId: '123' },
      lexeme123LookupReplayed,
      undefined,
      asOfIso,
    );
    expect(unrelatedWordWithThread123?.depth).toBe('unmet');
    expect(unrelatedWordWithThread123?.days).toBe(0);
    const builtUnrelatedWordWithThread123 = learningCoreMod.masteryView(
      { kind: 'word', id: '猫', surface: '猫', reading: 'ねこ', threadId: '123' },
      lexeme123LookupReplayed,
      undefined,
      asOfIso,
    );
    expect(builtUnrelatedWordWithThread123?.depth).toBe('unmet');
    expect(builtUnrelatedWordWithThread123?.days).toBe(0);

    // Round 3 parity bug #5c: Real `@bunki/domain` LookupFrictionLogged & ExposureLogged
    // observations carry `contractId: null` (replay.ts:381,399) and resolve via contracts + events!
    const domainNullContractObservations = masteryView(
      {
        t: 'task',
        id: 'comp:lex-obs-1',
        contractId: 'contract:obs:1',
        componentId: 'comp:lex-obs-1',
      },
      {
        contracts: [{ contractId: 'contract:obs:1', targetComponentId: 'comp:lex-obs-1' }],
        observations: [
          {
            eventId: 'ev-lookup-1',
            type: 'LookupFrictionLogged',
            tier: null,
            at: isoOffset(-4),
            contractId: null,
            superseded: false,
          },
          {
            eventId: 'ev-expose-2',
            type: 'ExposureLogged',
            tier: 'D',
            at: isoOffset(-1),
            contractId: null,
            superseded: false,
          },
          {
            eventId: 'ev-other-word',
            type: 'LookupFrictionLogged',
            tier: null,
            at: isoOffset(-2),
            contractId: null,
            superseded: false,
          },
        ],
        events: [
          {
            eventId: 'ev-lookup-1',
            type: 'LookupFrictionLogged',
            occurredAt: isoOffset(-4),
            targetRef: { targetType: 'component', targetId: 'comp:lex-obs-1' },
          },
          {
            eventId: 'ev-expose-2',
            type: 'ExposureLogged',
            occurredAt: isoOffset(-1),
            componentIds: ['comp:lex-obs-1', 'comp:other'],
          },
          {
            eventId: 'ev-other-word',
            type: 'LookupFrictionLogged',
            occurredAt: isoOffset(-2),
            targetRef: { targetType: 'component', targetId: 'comp:unrelated' },
          },
        ],
      },
      undefined,
      asOfIso,
    );
    expect(domainNullContractObservations?.days).toBe(2);
    expect(domainNullContractObservations?.depth).toBe('again');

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

  it('real Chromium 390x844 UI proof: sticky word-sheet footer, 1-4 key suppression, ungraded Practice once scroll restore, Reading Encounters dedupe & Drafts historical preview', async () => {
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

    // The card's own word stands once: Study's engine (84d2ad0) withholds a vocabulary card whose
    // word repeats in its passage without reviewed evidence of which one is meant. 研究者 still
    // repeats, so the passage stays long enough to scroll.
    const longSentence = '研究者は博士号を持つ。' + '研究者は学位を持つ。'.repeat(17);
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
        rubySegments: Array.from({ length: 18 }, (_, i) => [
          ['研究者', 'けんきゅうしゃ'],
          ['は', ''],
          i === 0 ? ['博士号', 'はくしごう'] : ['学位', 'がくい'],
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
        id: 'iphone-seed:' + dseq,
        learner,
        install: 'iphone-seed',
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
      now: () => nowMs,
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
          modeBadge: modal
            ?.querySelector('[data-practice-mode]')
            ?.getAttribute('data-practice-mode'),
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
        () =>
          document.querySelector('[data-practice-mode]')?.getAttribute('data-practice-mode') ===
          'transfer',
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

      // Real inline draft editor: open form, edit fields, save edit -> invalidates review & locks actions!
      await page.click('[data-draft-edit="draft-1"]');
      await page.waitForSelector('[data-draft-editor="draft-1"]');
      await page.fill(
        '[data-draft-editor="draft-1"] [data-draft-field="meaning"]',
        'to take shelter from sudden rain',
      );
      await page.fill(
        '[data-draft-editor="draft-1"] [data-draft-field="example"]',
        '急な雨で駅の前で雨宿りした。',
      );
      await page.click('[data-draft-save-edit="draft-1"]');
      await page.waitForSelector('[data-draft-editor="draft-1"]', { state: 'detached' });
      const afterEdit = await page.evaluate(() => {
        const card = document.querySelector('[data-draft-card="draft-1"]');
        return {
          editorClosed: !document.querySelector('[data-draft-editor="draft-1"]'),
          updatedText: card?.innerText || '',
          invalidated: card?.dataset.reviewInvalidated === 'true',
          warningShown: Boolean(card?.querySelector('[data-edit-invalidated-review]')),
          saveDisabled: Boolean(card?.querySelector('[data-draft-action="save"]')?.disabled),
          addDisabled: Boolean(card?.querySelector('[data-draft-action="add-to-study"]')?.disabled),
          studyNextDisabled: Boolean(
            card?.querySelector('[data-draft-action="save-and-study-next"]')?.disabled,
          ),
        };
      });
      expect(afterEdit.editorClosed).toBe(true);
      expect(afterEdit.updatedText).toContain('to take shelter from sudden rain');
      expect(afterEdit.updatedText).toContain('急な雨で駅の前で雨宿りした。');
      expect(afterEdit.invalidated).toBe(true);
      expect(afterEdit.warningShown).toBe(true);
      expect(afterEdit.saveDisabled).toBe(true);
      expect(afterEdit.addDisabled).toBe(true);
      expect(afterEdit.studyNextDisabled).toBe(true);

      // One-time historical preview dismissal persists and does not resurface unselected rows!
      await page.click('[data-historical-dismiss]');
      await page.waitForSelector('[data-historical-preview]', { state: 'detached' });
      const afterDismiss = await page.evaluate(() =>
        Boolean(document.querySelector('[data-historical-preview]')),
      );
      expect(afterDismiss).toBe(false);
      await page.click('[data-words-tab="encounters"]');
      await page.click('[data-words-tab="drafts"]');
      const stillDismissed = await page.evaluate(() =>
        Boolean(document.querySelector('[data-historical-preview]')),
      );
      expect(stillDismissed).toBe(false);

      expect(pageErrors).toEqual([]);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      await new Promise((resolveClose) => server.close(() => resolveClose()));
    }
  }, 30_000);

  it('Bunki createBunkiStudyAdapter wires live Intent Journal directly into backend.queue()', async () => {
    const fsrsPin = JSON.parse(
      readFileSync(join(ENGINE_DIR, 'client/vendor/fsrs-pin.json'), 'utf8'),
    );
    const k1 = '["n-b1","vocabulary.read.v1","p-b1"]';
    const k2 = '["n-b2","vocabulary.read.v1","p-b2"]';
    const k3 = '["n-b3","vocabulary.read.v1","p-b3"]';
    const registry = {
      tasks: [
        {
          taskKey: k1,
          noteGuid: 'n-b1',
          contractId: 'vocabulary.read.v1',
          passageId: 'p-b1',
          lexemeId: 'lex-b1',
        },
        {
          taskKey: k2,
          noteGuid: 'n-b2',
          contractId: 'vocabulary.read.v1',
          passageId: 'p-b2',
          lexemeId: 'lex-b2',
        },
        {
          taskKey: k3,
          noteGuid: 'n-b3',
          contractId: 'vocabulary.read.v1',
          passageId: 'p-b3',
          lexemeId: 'lex-b3',
        },
      ],
      notes: ['n-b1', 'n-b2', 'n-b3'].map((noteGuid) => ({ noteGuid, module: 'n2' })),
      passages: ['p-b1', 'p-b2', 'p-b3'].map((passageId) => ({
        passageId,
        sourceJaSha256: `rev-${passageId}`,
      })),
    };
    const catalog = [
      {
        taskKey: k1,
        noteGuid: 'n-b1',
        contractId: 'vocabulary.read.v1',
        passageId: 'p-b1',
        module: 'n2',
        term: '一番',
        reading: 'いちばん',
        meaning: 'first',
        ja: '一番。',
        en: 'First.',
        contentReady: true,
      },
      {
        taskKey: k2,
        noteGuid: 'n-b2',
        contractId: 'vocabulary.read.v1',
        passageId: 'p-b2',
        module: 'n2',
        term: '二番',
        reading: 'にばん',
        meaning: 'second',
        ja: '二番。',
        en: 'Second.',
        contentReady: true,
      },
      {
        taskKey: k3,
        noteGuid: 'n-b3',
        contractId: 'vocabulary.read.v1',
        passageId: 'p-b3',
        module: 'n2',
        term: '三番',
        reading: 'さんばん',
        meaning: 'third',
        ja: '三番。',
        en: 'Third.',
        contentReady: true,
      },
    ];
    const t0 = Date.parse('2026-12-09T09:00:00Z');
    const backing = new Map();
    const intentStorage = {
      getItem: (k) => backing.get(k) ?? null,
      setItem: (k, v) => backing.set(k, v),
    };
    const adapter = await createBunkiStudyAdapter({
      content: { registry, pin: fsrsPin, catalog },
      storage: engine.createMemoryAdapter(),
      identity: {
        learner: 'test-bunki-live-intent',
        environment: 'test-bunki',
        installation: 'bunkiweb-test-1',
        mode: 'fresh',
      },
      intentStorage,
      now: () => t0,
      initialize: async ({ store }) => {
        const grant = {
          v: 4,
          id: '@server:1',
          learner: 'test-bunki-live-intent',
          install: '@server',
          dseq: 1,
          base: 0,
          ts: t0,
          epoch: 0,
          policy: 'nsrs-policy-v1',
          type: 'permit-grant',
          data: {
            install: 'bunkiweb-test-1',
            permitIds: ['bp-1', 'bp-2'],
            ...engine.dayBounds(t0, 'Asia/Tokyo'),
          },
        };
        await store.reconcile({
          events: [
            {
              seq: 1,
              rt: t0,
              authority: 'server',
              event: grant,
              bodyHash: engine.payloadHash(grant),
            },
          ],
          head: 1,
        });
      },
    });
    try {
      expect(adapter.backend.queue().map((e) => e.taskKey)).toEqual([k1, k2, k3]);
      // Pin k3 (Tier 1) and skip k1 (Excluded) -> live backend.queue() immediately updates to [k3, k2]!
      adapter.intentJournal.append('queue-pin', { taskKey: k3 });
      adapter.intentJournal.append('new-skip', { taskKey: k1 });
      expect(adapter.backend.queue().map((e) => e.taskKey)).toEqual([k3, k2]);

      // Round 3 fix #2: Normal Bunki reconnect (`createSharedStudySync.synchronize()`) MUST automatically
      // push local pending intents AND pull remote intents from `/v1/intents`, then refresh the queue!
      const serverIntents = [
        {
          format: 'nsrs-intent-journal/v1',
          cmdId: 'mac-remote:pin:1',
          installId: 'mac-1',
          learner: 'test-bunki-live-intent',
          type: 'queue-pin',
          data: { taskKey: k2 },
          createdAt: t0 - 1000,
          durability: 'durable',
          serverSeq: 1,
        },
      ];
      let intentPushCalls = 0;
      let intentPullCalls = 0;
      const sync = createSharedStudySync({
        origin: 'https://sync.example',
        getCredential: async () => 'tok-bunki',
        automatic: false,
        online: () => true,
        visible: () => true,
        permits: { isPaired: () => true, reserve: async () => ({ granted: 0 }) },
        fetch: async (url, init = {}) => {
          const u = new URL(String(url));
          const jsonRes = (body, status = 200) => {
            const res = new globalThis.Response(JSON.stringify(body), {
              status,
              headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
            });
            Object.defineProperty(res, 'url', { value: String(url), configurable: true });
            return res;
          };
          if (u.pathname === '/v1/events') {
            return jsonRes({
              scope: {
                environment: 'test-bunki',
                learner: 'test-bunki-live-intent',
                installation: 'bunkiweb-test-1',
              },
              events: [],
              head: 1,
            });
          }
          if (u.pathname === '/v1/intents' && init.method === 'POST') {
            intentPushCalls += 1;
            const body = JSON.parse(String(init.body));
            const acks = [];
            for (const entry of body.entries) {
              const seq = serverIntents.length + 1;
              serverIntents.push({ ...entry, durability: 'durable', serverSeq: seq });
              acks.push({ cmdId: entry.cmdId, serverSeq: seq, durability: 'durable' });
            }
            return jsonRes({
              scope: body.scope,
              capability: 'intent-journal-v1',
              acks,
              headServerSeq: serverIntents.length,
            });
          }
          if (u.pathname === '/v1/intents') {
            intentPullCalls += 1;
            const after = Number(u.searchParams.get('after') || 0);
            const slice = serverIntents.filter((e) => e.serverSeq > after);
            return jsonRes({
              scope: {
                environment: 'test-bunki',
                learner: 'test-bunki-live-intent',
                installation: 'bunkiweb-test-1',
              },
              capability: 'intent-journal-v1',
              entries: slice,
              headServerSeq: serverIntents.length,
              hasMore: false,
            });
          }
          const nf = new globalThis.Response('not found', { status: 404 });
          Object.defineProperty(nf, 'url', { value: String(url), configurable: true });
          return nf;
        },
      });
      try {
        const res = await sync.attach(adapter);
        expect(res.state).toBe('up-to-date');
        expect(intentPushCalls).toBe(1);
        expect(intentPullCalls).toBe(1);
        expect(adapter.intentJournal.readProjection().pendingCount).toBe(0);
        // Remote Mac pin (seq 1: k2) precedes Bunki pin (seq 2: k3) in Tier-1 FIFO!
        expect(adapter.backend.queue().map((e) => e.taskKey)).toEqual([k2, k3]);
      } finally {
        sync.dispose();
      }
    } finally {
      adapter.backend.dispose();
    }
  });

  it('Round 4 Item 3: v4-only Worker CORS preflight TypeError never fails first open/v4 sync, and Worker upgrade drains pending intents on reconnect', async () => {
    const fsrsPin = JSON.parse(
      readFileSync(join(ENGINE_DIR, 'client/vendor/fsrs-pin.json'), 'utf8'),
    );
    const t0 = Date.UTC(2026, 11, 9, 4, 0, 0);
    const k1 = '["nsrs-v-r4-1","vocabulary.read.v1","p1"]';
    const k2 = '["nsrs-v-r4-2","vocabulary.read.v1","p2"]';
    const registry = {
      tasks: [
        {
          taskKey: k1,
          noteGuid: 'nsrs-v-r4-1',
          contractId: 'vocabulary.read.v1',
          passageId: 'p1',
          lexemeId: 'lex-r4-1',
        },
        {
          taskKey: k2,
          noteGuid: 'nsrs-v-r4-2',
          contractId: 'vocabulary.read.v1',
          passageId: 'p2',
          lexemeId: 'lex-r4-2',
        },
      ],
      notes: ['nsrs-v-r4-1', 'nsrs-v-r4-2'].map((noteGuid) => ({ noteGuid, module: 'n2' })),
      passages: ['p1', 'p2'].map((passageId) => ({
        passageId,
        sourceJaSha256: `rev-${passageId}`,
      })),
    };
    const catalog = [
      {
        taskKey: k1,
        noteGuid: 'nsrs-v-r4-1',
        contractId: 'vocabulary.read.v1',
        passageId: 'p1',
        module: 'n2',
        term: '一語',
        reading: 'いちご',
        meaning: 'word one',
        ja: '一語を読む。',
        en: 'Read one.',
        contentReady: true,
      },
      {
        taskKey: k2,
        noteGuid: 'nsrs-v-r4-2',
        contractId: 'vocabulary.read.v1',
        passageId: 'p2',
        module: 'n2',
        term: '二語',
        reading: 'にご',
        meaning: 'word two',
        ja: '二語を読む。',
        en: 'Read two.',
        contentReady: true,
      },
    ];
    const mem = new Map();
    const intentStorage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => {
        mem.set(k, String(v));
      },
      removeItem: (k) => {
        mem.delete(k);
      },
    };
    const scope = {
      environment: 'test-bunki',
      learner: 'test-bunki-v4-upgrade',
      installation: 'bunkiweb-upgrade-1',
    };
    const adapter = await createBunkiStudyAdapter({
      content: { registry, pin: fsrsPin, catalog },
      storage: engine.createMemoryAdapter(),
      identity: { ...scope, mode: 'fresh' },
      intentStorage,
      now: () => t0,
    });
    const eventTarget = new globalThis.EventTarget();
    let workerUpgraded = false;
    const serverIntents = [];
    const sync = createSharedStudySync({
      origin: 'https://sync.example',
      getCredential: async () => 'tok-bunki',
      automatic: true,
      online: () => true,
      visible: () => true,
      eventTarget,
      visibilityTarget: eventTarget,
      permits: { isPaired: () => true, reserve: async () => ({ granted: 0 }) },
      fetch: async (url, init = {}) => {
        const u = new URL(String(url));
        const jsonRes = (body, status = 200) => {
          const res = new globalThis.Response(JSON.stringify(body), {
            status,
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
          });
          Object.defineProperty(res, 'url', { value: String(url), configurable: true });
          return res;
        };
        if (u.pathname === '/v1/events') {
          return jsonRes({ scope, events: [], head: 0 });
        }
        if (u.pathname === '/v1/intents') {
          if (!workerUpgraded) {
            // Simulate browser CORS preflight TypeError on v4-only Worker!
            throw new TypeError('Failed to fetch');
          }
          if (init.method === 'POST') {
            const body = JSON.parse(String(init.body));
            const acks = [];
            for (const entry of body.entries) {
              const seq = serverIntents.length + 1;
              serverIntents.push({ ...entry, durability: 'durable', serverSeq: seq });
              acks.push({ cmdId: entry.cmdId, serverSeq: seq, durability: 'durable' });
            }
            return jsonRes({
              scope,
              capability: 'intent-journal-v1',
              acks,
              headServerSeq: serverIntents.length,
            });
          }
          return jsonRes({
            scope,
            capability: 'intent-journal-v1',
            entries: serverIntents,
            headServerSeq: serverIntents.length,
            hasMore: false,
          });
        }
        const nf = new globalThis.Response('not found', { status: 404 });
        Object.defineProperty(nf, 'url', { value: String(url), configurable: true });
        return nf;
      },
    });
    try {
      // 1. First open against v4-only Worker throwing CORS TypeError MUST succeed as up-to-date!
      const firstOpen = await sync.attach(adapter);
      expect(firstOpen.state).toBe('up-to-date');
      expect(firstOpen.error ?? null).toBeNull();
      expect(sync.getSyncState()).toBe('up-to-date');

      // 2. Pin locally while Worker is still v4-only -> v4 sync STILL stays up-to-date, pin remains pending!
      adapter.intentJournal.append('queue-pin', { taskKey: k2 });
      expect(adapter.intentJournal.readProjection().pendingCount).toBe(1);
      const stillV4 = await sync.synchronize();
      expect(stillV4.state).toBe('up-to-date');
      expect(stillV4.error ?? null).toBeNull();
      expect(adapter.intentJournal.readProjection().pendingCount).toBe(1);
      expect(serverIntents.length).toBe(0);

      // 3. Upgrade Worker to intent-journal-v1 and trigger normal reconnect (`online`) -> pending pin drains!
      workerUpgraded = true;
      eventTarget.dispatchEvent(new globalThis.Event('online'));
      await new Promise((r) => globalThis.setTimeout(r, 80));
      await sync.drain();
      expect(sync.getSyncState()).toBe('up-to-date');
      expect(adapter.intentJournal.readProjection().pendingCount).toBe(0);
      expect(serverIntents.length).toBe(1);
      expect(serverIntents[0].data.taskKey).toBe(k2);
    } finally {
      sync.dispose();
      adapter.backend.dispose();
    }
  });

  it('Round 7 Item 4: lookup mastery excludes contractId from entity targetIds AND defaults omitted t/kind to word (both TS and compiled learning-core.mjs)', () => {
    const asOfIso = '2026-12-09T12:00:00.000Z';
    const replayedContractCollision = replay([
      {
        eventId: 'ev-r7-lex-123',
        schemaVersion: 1,
        type: 'LookupFrictionLogged',
        occurredAt: '2026-12-08T10:00:00.000Z',
        source: 'reader',
        targetRef: { targetType: 'lexeme', targetId: '123' },
        frictionType: 'dictionary',
      },
    ]);
    const replayedKanjiDay = replay([
      {
        eventId: 'ev-r7-kanji-hi',
        schemaVersion: 1,
        type: 'LookupFrictionLogged',
        occurredAt: '2026-12-08T10:00:00.000Z',
        source: 'reader',
        targetRef: { targetType: 'kanji', targetId: '日' },
        frictionType: 'dictionary',
      },
    ]);

    for (const [label, fn] of [
      ['source TS masteryView', masteryView],
      ['compiled learning-core.mjs masteryView', learningCoreMod.masteryView],
    ]) {
      // (a) `{ lexemeId: '456', contractId: '123' }` and `{ contractId: '123' }` MUST NOT match lexeme `123` lookup!
      const contractCollision = fn(
        { lexemeId: '456', contractId: '123' },
        replayedContractCollision,
        undefined,
        asOfIso,
      );
      expect(contractCollision?.depth, `${label}: contractId 123 must not match lexeme 123`).toBe(
        'unmet',
      );
      expect(contractCollision?.days, `${label}: contractId 123 days`).toBe(0);

      const bareContractCollision = fn(
        { contractId: '123' },
        replayedContractCollision,
        undefined,
        asOfIso,
      );
      expect(
        bareContractCollision?.depth,
        `${label}: bare contractId 123 must not match lexeme 123`,
      ).toBe('unmet');
      expect(bareContractCollision?.days, `${label}: bare contractId 123 days`).toBe(0);

      // (b) `{ id: '日', componentId: '日' }` (omitting both t and kind -> defaults to 'word') MUST NOT match kanji `日` lookup!
      const defaultWordKind = fn(
        { id: '日', componentId: '日' },
        replayedKanjiDay,
        undefined,
        asOfIso,
      );
      expect(
        defaultWordKind?.depth,
        `${label}: default word kind must isolate kanji 日 lookup`,
      ).toBe('unmet');
      expect(defaultWordKind?.days, `${label}: default word kind days`).toBe(0);

      // (c) Round 8 Item 4a: `{ id: '日', componentId: '日', contractId: 'contract:日' }` (omitting t/kind WITH contractId)
      //     MUST STILL default to 'word' and isolate kanji `日` lookup!
      const defaultWordWithContract = fn(
        { id: '日', componentId: '日', contractId: 'contract:日' },
        replayedKanjiDay,
        undefined,
        asOfIso,
      );
      expect(
        defaultWordWithContract?.depth,
        `${label}: omitted t/kind with contractId must stay word`,
      ).toBe('unmet');
      expect(defaultWordWithContract?.days, `${label}: omitted t/kind with contractId days`).toBe(
        0,
      );

      // (d) Round 8 Item 4b: explicit `target.id` or `target.identity.id` whose value equals `contractId`
      //     MUST NOT be suppressed — it still matches lexeme `'123'` lookup!
      const explicitIdentityMatchingContract = fn(
        { identity: { id: '123', kind: 'core', seq: null, reading: null }, contractId: '123' },
        replayedContractCollision,
        undefined,
        asOfIso,
      );
      expect(
        explicitIdentityMatchingContract?.depth,
        `${label}: explicit identity.id === contractId must match lexeme 123`,
      ).toBe('met');
      expect(
        explicitIdentityMatchingContract?.days,
        `${label}: explicit identity.id === contractId days`,
      ).toBe(1);

      const explicitIdMatchingContract = fn(
        { id: '123', contractId: '123' },
        replayedContractCollision,
        undefined,
        asOfIso,
      );
      expect(
        explicitIdMatchingContract?.depth,
        `${label}: explicit target.id === contractId must match lexeme 123`,
      ).toBe('met');
      expect(
        explicitIdMatchingContract?.days,
        `${label}: explicit target.id === contractId days`,
      ).toBe(1);

      // (e) Round 9 Item 2: idempotency — passing `{ ...t, identity: direct.identity }` (where direct.identity.kind is 'task'
      //     because contractId is present) MUST return the EXACT same `unmet`, `0` days on kanji `日` lookup!
      const tWordWithContract = { id: '日', componentId: '日', contractId: 'contract:日' };
      const direct = fn(tWordWithContract, replayedKanjiDay, undefined, asOfIso);
      expect(direct?.depth, `${label}: direct depth`).toBe('unmet');
      expect(direct?.days, `${label}: direct days`).toBe(0);
      expect(direct?.identity?.kind, `${label}: direct identity.kind`).toBe('task');
      const roundTripped = fn(
        { ...tWordWithContract, identity: direct.identity },
        replayedKanjiDay,
        undefined,
        asOfIso,
      );
      expect(
        roundTripped?.depth,
        `${label}: round-tripped identity.kind=task MUST stay unmet on kanji 日 lookup`,
      ).toBe('unmet');
      expect(roundTripped?.days, `${label}: round-tripped identity.kind=task days`).toBe(0);

      // (f) Round 10 Item 3: `{ contractId: '123' }` + lexeme `'123'` lookup MUST stay `unmet`, `0` days
      //     across `{ ...t, identity: direct.identity }` (synthesized task identity MUST NEVER promote contractId to lexeme entity ID!).
      const tBareContract = { contractId: '123' };
      const directBare = fn(tBareContract, replayedContractCollision, undefined, asOfIso);
      expect(directBare?.depth, `${label}: direct bare contractId 123 depth`).toBe('unmet');
      expect(directBare?.days, `${label}: direct bare contractId 123 days`).toBe(0);
      expect(directBare?.identity?.kind, `${label}: direct bare contractId identity.kind`).toBe(
        'task',
      );
      const roundTrippedBare = fn(
        { ...tBareContract, identity: directBare.identity },
        replayedContractCollision,
        undefined,
        asOfIso,
      );
      expect(
        roundTrippedBare?.depth,
        `${label}: round-tripped bare contractId 123 MUST stay unmet`,
      ).toBe('unmet');
      expect(roundTrippedBare?.days, `${label}: round-tripped bare contractId 123 days`).toBe(0);

      // (g) Round 11 Item 5a: passing a returned `{ identity: { id: '123', kind: 'task', seq: null, reading: null } }`
      //     by itself STILL resolves its identity & stored task-key encounter days (never returning null)!
      const standaloneTaskKey = JSON.stringify([1, 'word', '123', 'task', null, null]);
      const standaloneTaskRecord = {
        met: {
          version: 1,
          entries: { [standaloneTaskKey]: { days: 1, first: 20400, last: 20400 } },
        },
      };
      const standaloneTaskView = fn(
        { identity: { id: '123', kind: 'task', seq: null, reading: null } },
        standaloneTaskRecord,
        undefined,
        asOfIso,
      );
      expect(
        standaloneTaskView,
        `${label}: standalone task identity must not return null`,
      ).not.toBeNull();
      expect(standaloneTaskView?.key, `${label}: standalone task identity key`).toBe(
        standaloneTaskKey,
      );
      expect(standaloneTaskView?.depth, `${label}: standalone task identity depth`).toBe('met');
      expect(standaloneTaskView?.days, `${label}: standalone task identity days`).toBe(1);

      // (h) Round 12 Item 7: `{ contractId: '123', seq: '999' }` (NO lexical entity ID) emits `kind: 'task'`
      //     and stays `unmet`, `0` days on a lexeme `'123'` lookup on BOTH direct and round-trip!
      const tContractWithSeq = { contractId: '123', seq: '999' };
      const directSeq = fn(tContractWithSeq, replayedContractCollision, undefined, asOfIso);
      expect(directSeq?.depth, `${label}: direct {contractId:123, seq:999} depth`).toBe('unmet');
      expect(directSeq?.days, `${label}: direct {contractId:123, seq:999} days`).toBe(0);
      expect(
        directSeq?.identity?.kind,
        `${label}: direct {contractId:123, seq:999} identity.kind`,
      ).toBe('task');
      expect(
        directSeq?.identity?.seq,
        `${label}: direct {contractId:123, seq:999} identity.seq`,
      ).toBe('999');
      const roundTrippedSeq = fn(
        { ...tContractWithSeq, identity: directSeq.identity },
        replayedContractCollision,
        undefined,
        asOfIso,
      );
      expect(
        roundTrippedSeq?.depth,
        `${label}: round-tripped {contractId:123, seq:999} MUST stay unmet`,
      ).toBe('unmet');
      expect(roundTrippedSeq?.days, `${label}: round-tripped {contractId:123, seq:999} days`).toBe(
        0,
      );

      // (i) Round 12 Item 7: genuine lexical `{ identity: { id: '橋', kind: 'seq', seq: 's1', reading: null },
      //     contractId: 'contract:reading-bridge' }` with capture for `'橋'` MUST return `met`, `1` day!
      const bridgeCaptureRecord = {
        captures: [{ surface: '橋', ts: '2026-12-08T10:00:00.000Z' }],
      };
      const lexicalSeqView = fn(
        {
          identity: { id: '橋', kind: 'seq', seq: 's1', reading: null },
          contractId: 'contract:reading-bridge',
        },
        bridgeCaptureRecord,
        undefined,
        asOfIso,
      );
      expect(
        lexicalSeqView?.depth,
        `${label}: lexical seq identity {id:橋, kind:seq} MUST match capture for 橋`,
      ).toBe('met');
      expect(lexicalSeqView?.days, `${label}: lexical seq identity {id:橋, kind:seq} days`).toBe(1);
    }
  });
});
