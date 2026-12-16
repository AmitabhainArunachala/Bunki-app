/**
 * NIGHT-102 Integrated Judge #2 — Undo means undo (authored under NIGHT-102R).
 *
 * Exercises REAL `todaySkyPicks` and `speakHost().learning()` lifted from
 * `prototypes/corridor/corridor.js` + REAL `selectPlants` from
 * `prototypes/corridor/speak-core.mjs`.
 *
 * Exact reproduction from pinned spec:
 *   revlog = [
 *     [t, "word:着実", 1, 2, 1, 0.8, 1, 2, 0.2, 3],
 *     [t + 1, "word:着実", 0, 0]
 *   ]
 *
 * Expected on unchanged base (`1d85a5ef0`, `6bdc66b9b`):
 *   - GREEN controls pass (unrevoked 着実 miss appears in Sky & Speak; revoking 2nd of 2 misses
 *     still keeps 1st miss; independent non-revoked reason survives).
 *   - RED assertion FAILS because `todaySkyPicks` ignores `[t+1, "word:着実", 0, 0]` and keeps
 *     recommending 着実 as `kind: 'missed'` to Sky and Speak!
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const { corridorDeclarations } = await import(
  pathToFileURL(resolve(ROOT, 'tools/corridor-declarations.mjs')).href
);
const { selectPlants } = await import(
  pathToFileURL(resolve(ROOT, 'prototypes/corridor/speak-core.mjs')).href
);
const identityMod = await import(
  pathToFileURL(resolve(ROOT, 'prototypes/corridor/contracts/identity/identity.mjs')).href
);
const projectionMod = await import(
  pathToFileURL(resolve(ROOT, 'prototypes/corridor/contracts/learner-projection/projection.mjs')).href
);

const liftedSource = corridorDeclarations(
  'corridor.js',
  [
    'TODAY_SKY_WORD',
    'TODAY_SKY_CAP',
    'TODAY_SKY_MISS_DAYS',
    'todaySkyPicks',
    'speakHost',
  ],
  [],
);

function makeHarness({ revlog = [], obslog = [], taken = [], notYet = [] }) {
  const dict = {
    '着実': { w: '着実', r: 'ちゃくじつ' },
    '意識': { w: '意識', r: 'いしき' },
    '組織': { w: '組織', r: 'そしき' },
  };
  const ctx = {
    Date,
    Math,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    RegExp,
    JSON,
    TODAY_JA_WORD: /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々〆ヶ]+$/u,
    S: {
      taken,
      revlog,
      obslog,
      readDone: {},
      assessmentLearning: null,
      suspended: {},
    },
    D: {
      passages: [],
      dict,
      kanjiWords: {},
    },
    scheduler: null,
    assessmentLearningModule: null,
    identityContract: identityMod,
    learnerProjectionContract: projectionMod,
    resolveOccurrenceReading: identityMod.resolveOccurrenceReading,
    projectSurvivingRevlog: projectionMod.projectSurvivingRevlog,
    srsKey: (t, id) => `${t}:${id}`,
    todaySkyDeckMisses: () => [],
    todaySkyWhy: (kind, meta) => (meta?.times ? `${kind}:${meta.times}` : kind),
    notYetMarks: () => notYet,
    todaySkyWord: (w) => /\p{Script=Han}/u.test(w || ''),
    todayKanji: (w) => [...String(w || '')].filter((c) => /\p{Script=Han}/u.test(c)),
    todayQueue: () => null,
    todayWordOfDay: () => null,
    todayReadPick: () => null,
    lookup: (w) => dict[w] || null,
    tokenReading: (tok) => (tok && typeof tok.r === 'string' ? tok.r : ''),
    speakSentence: () => null,
    appendJapaneseLookup: () => null,
    openSlip: () => null,
    readingToken: (x) => x,
    wordSaveFacts: () => null,
    wordCaptureState: () => null,
    saveOne: () => null,
    toggleWordSave: () => false,
    tx: (_ja, en) => en,
    bi: () => false,
    render: () => {},
    ensureArticle: async () => {},
  };
  vm.createContext(ctx);
  vm.runInContext(`${liftedSource}\nthis.__exported = { todaySkyPicks, speakHost, S };`, ctx, {
    filename: 'corridor-lifted-102-undo.js',
  });
  return ctx.__exported;
}

test('GREEN CONTROL: unrevoked 着実 miss appears in todaySkyPicks and Speak selectPlants', () => {
  const t = Date.now() - 60_000;
  const h = makeHarness({
    revlog: [[t, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3]],
  });
  const picks = h.todaySkyPicks('', null, null);
  assert.ok(picks.some((p) => p.word === '着実' && p.kind === 'missed'));
  const plants = selectPlants(h.speakHost().learning(null));
  assert.ok(plants.some((p) => p.word === '着実' && p.kind === 'missed'));
});

test('NIGHT-102 RED ON BASE: revoking sole 着実 miss removes it from todaySkyPicks, speakHost().learning, and selectPlants without mutating revlog', () => {
  const t = Date.now() - 60_000;
  const revlog = [
    [t, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3],
    [t + 1, 'word:着実', 0, 0],
  ];
  const h = makeHarness({ revlog });

  const picks = h.todaySkyPicks('', null, null);
  assert.equal(
    picks.some((p) => p.word === '着実'),
    false,
    `revoked sole 着実 miss must NOT appear in todaySkyPicks, got ${JSON.stringify(picks)}`,
  );

  const learning = h.speakHost().learning(null);
  assert.equal(
    learning.picks.some((p) => p.word === '着実'),
    false,
    `revoked sole 着実 miss must NOT appear in speakHost().learning`,
  );

  const plants = selectPlants(learning);
  assert.equal(
    plants.some((p) => p.word === '着実'),
    false,
    `revoked sole 着実 miss must NOT appear in Speak selectPlants`,
  );

  // Append-only ledger invariant: revlog must remain completely untouched
  assert.equal(h.S.revlog.length, 2, 'read-only projection must never mutate S.revlog');
});

test('NIGHT-102: undoing 2nd of 2 着実 misses preserves 1st valid miss', () => {
  const t = Date.now() - 120_000;
  const h = makeHarness({
    revlog: [
      [t, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3],
      [t + 30_000, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3],
      [t + 31_000, 'word:着実', 0, 1], // undo ONLY index 1
    ],
  });
  const picks = h.todaySkyPicks('', null, null);
  assert.ok(
    picks.some((p) => p.word === '着実' && p.kind === 'missed'),
    'earlier valid miss at index 0 must survive when only index 1 is undone',
  );
  const plants = selectPlants(h.speakHost().learning(null));
  assert.ok(plants.some((p) => p.word === '着実' && p.kind === 'missed'));
});

test('NIGHT-102: independent non-revoked reason (e.g., notYet mark) survives revocation of the sole miss', () => {
  const t = Date.now() - 60_000;
  const h = makeHarness({
    revlog: [
      [t, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3],
      [t + 1, 'word:着実', 0, 0],
    ],
    notYet: [{ key: 'word:着実', at: t - 5000 }],
  });
  const picks = h.todaySkyPicks('', null, null);
  const pick = picks.find((p) => p.word === '着実');
  assert.ok(pick, 'independent notYet mark must survive revocation of the miss');
  assert.equal(
    pick.kind,
    'unknown',
    `surviving reason must be 'unknown' (notYet), NOT revoked 'missed' (got ${JSON.stringify(pick)})`,
  );
});
