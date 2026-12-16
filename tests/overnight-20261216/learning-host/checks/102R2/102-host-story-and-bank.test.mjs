/**
 * NIGHT-102R2 Suite 3 (for NIGHT-102 HOST rev 2): Supplemental HOST Evidence Boundaries.
 *
 * Resolves strictly from `process.cwd()` using pinned `tools/corridor-declarations.mjs`,
 * `prototypes/corridor/modules/drift.mjs` (`todaySkyWord`), `prototypes/corridor/speak-core.mjs`
 * (`selectPlants`), `corridor.js`, and real `identity.mjs` + `projection.mjs`.
 * Preserves original integrated judges (`55de0873`, `dcc76064`), `context-n2.mjs`, and `story-n2.mjs`
 * completely untouched.
 *
 * Covers every HOST boundary required by tickets/NIGHT-102R2.md:
 *   1. Green controls: full unfiltered S.revlog passed to projection, unavailable modules fail closed
 *      without reconstructing article evidence, older/ignored single non-story tap vs held exact cue.
 *   2. Active story (`todayReadPick`) vs no story & unrelated current source with same form:
 *      - Single tap + same story (`しじょう`) -> Sky & winning plant carry `しじょう` (never `いちば`).
 *      - Mixed story (`しじょう` + `いちば`) or empty-token story with form still listed -> MUST abstain
 *        from Sky, articleTaps, and selectPlants (Stage-5 `today's story` must never launder dictionary `いちば`).
 *      - Unrelated active/story source with same form does not override active attested reading.
 *   3. `bank` sentence-practice taps vs missing/unloaded articles:
 *      - Two spaced `bank`-only depth-2 taps keep legitimate non-article suggestion (not dropped as missing article).
 *      - Active tech article + newer `bank` taps preserve active tech `しじょう` in Sky and `selectPlants`.
 *      - Active tech article + more recent physical market (`いちば`) taps keep active tech `しじょう` winning
 *        in `selectPlants(learning(tech.id))` (never mixing `いちば` into the tech conversation).
 *   4. Held exact cue & held due item without cue:
 *      - Active contextual abstention/suppression never erases a legitimately due held card or its exact cue.
 *      - A held due card without `cueReading` stays preserved without fabricating a contradictory article reading.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';

const ROOT = process.cwd();
const P = 'prototypes/corridor';
const load = (rel) => import(pathToFileURL(resolve(ROOT, rel)).href);

const { corridorDeclarations } = await load('tools/corridor-declarations.mjs');
const identity = await load(`${P}/contracts/identity/identity.mjs`);
const projection = await load(`${P}/contracts/learner-projection/projection.mjs`);
const { selectPlants } = await load(`${P}/speak-core.mjs`);

const liftedSrc = [
  corridorDeclarations('modules/drift.mjs', ['todaySkyWord']),
  corridorDeclarations('corridor.js', [
    'TODAY_JA_WORD',
    'TODAY_SKY_WORD',
    'TODAY_SKY_CAP',
    'TODAY_SKY_MISS_DAYS',
    'todaySkyPicks',
    'speakHost',
    'srsReviewLogRow',
    'validReviewRow',
    'finiteNumber',
    'nonEmptyString',
  ]),
].join('\n');

const loadArticle = (id) => JSON.parse(readFileSync(resolve(ROOT, `${P}/data/articles/${id}.json`), 'utf8'));
const techArticle = loadArticle('global-voices-2026-07-28-65374');
const marketArticle = loadArticle('bunki-graded-n4-market');
const NOW = Date.now() - 60_000;

const { srsReviewLogRow } = runInNewContext(`${liftedSrc}\n;({ srsReviewLogRow })`, { Date });
const makeGrade = (key, at = NOW) =>
  Array.from(srsReviewLogRow(key, { state: 0 }, { due: new Date(at + 30_000), stability: 0.25, difficulty: 4, scheduled_days: 0 }, 1, new Date(at)));
const spacedTaps = (sourceId, word = '市場', endAt = NOW, gap = 900_000) => [
  [endAt - gap, 'tap', `word:${word}`, 2, sourceId],
  [endAt, 'tap', `word:${word}`, 2, sourceId],
];

const DICT = {
  市場: { w: '市場', r: 'いちば' },
  組織: { w: '組織', r: 'そしき' },
  着実: { w: '着実', r: 'ちゃくじつ' },
  意識: { w: '意識', r: 'いしき' },
};

function runScenario({
  story = null,
  passages = [techArticle, marketArticle],
  obslog = [],
  revlog = [],
  active = null,
  taken = [],
  marks = [],
  noModules = false,
  refuseProjection = false,
} = {}) {
  const S = { taken, revlog, obslog, readDone: {}, suspended: {}, assessmentLearning: null };
  const snapshotBefore = JSON.stringify(S);
  const calls = { exactRevlogRefs: [], idQueries: [] };
  const today = taken.length ? { order: taken } : null;

  const ctx = {
    Date, Math, Set, Map, Array, Object, String, Number, RegExp, JSON,
    S,
    D: { dict: DICT, passages, kanjiWords: {} },
    scheduler: {},
    assessmentLearningModule: null,
    identityContract: noModules ? null : {
      ...identity,
      resolveOccurrenceReading(args) {
        calls.idQueries.push({ word: args.word, hasFallback: args.fallbackReadings !== undefined });
        return identity.resolveOccurrenceReading(args);
      },
    },
    learnerProjectionContract: noModules ? null : {
      ...projection,
      project(args) {
        calls.exactRevlogRefs.push(args.revlog === S.revlog);
        if (refuseProjection) throw new Error('diagnostic-refusal');
        return projection.project(args);
      },
    },
    srsKey: (t, id) => `${t}:${id}`,
    todaySkyDeckMisses: () => [],
    todaySkyWhy: (kind) => kind,
    notYetMarks: () => marks,
    todayKanji: () => [],
    todayQueue: () => today,
    todayWordOfDay: () => null,
    todayReadPick: () => story,
    lookup: (w) => DICT[w] || null,
    tokenReading: (t) => t?.r || '',
    speakSentence: () => null,
    appendJapaneseLookup: () => null,
    openSlip: () => null,
    readingToken: (t) => t,
    wordSaveFacts: () => null,
    wordCaptureState: () => null,
    saveOne: () => null,
    toggleWordSave: () => false,
    tx: (_, en) => en,
    bi: () => false,
    render: () => {},
    ensureArticle: async () => {},
  };

  const { todaySkyPicks, speakHost } = runInNewContext(`${liftedSrc}\n;({ todaySkyPicks, speakHost })`, ctx);
  const sky = todaySkyPicks('', today, story);
  const learning = speakHost().learning(active);
  const plants = selectPlants(learning);
  assert.equal(JSON.stringify(S), snapshotBefore, 'HOST queries must never mutate learner state S');
  return { sky, learning, plants, calls };
}

const byWord = (list, word) => list.filter((x) => x.word === word);

test('GREEN CONTROL: unfiltered full revlog passed to projection, unavailable modules abstain, and held exact cue survives absent article', () => {
  const revlog = [makeGrade('word:着実', NOW), [NOW + 500, 'word:着実', 0, 0]];
  const res = runScenario({
    revlog,
    obslog: spacedTaps('missing-article-id', '市場'),
    taken: [{ t: 'word', id: '市場', label: '市場', cueReading: 'しじょう' }],
    active: 'missing-article-id',
  });
  assert.ok(res.calls.exactRevlogRefs.length >= 1 && res.calls.exactRevlogRefs.every(Boolean), 'must pass complete unfiltered S.revlog');
  assert.equal(byWord(res.sky, '着実').length, 0, 'revoked sole miss stays absent');
  const heldSky = byWord(res.sky, '市場')[0];
  assert.ok(heldSky && heldSky.kind === 'due', 'held due card survives missing article');
  const heldSpeak = byWord(res.learning.picks, '市場')[0];
  assert.equal(heldSpeak?.reading, 'しじょう', 'held exact cueReading preserved');

  // Unavailable modules omit article suggestion & review-derived misses cleanly without crash
  const unavail = runScenario({
    noModules: true,
    revlog: [makeGrade('word:着実', NOW)],
    obslog: spacedTaps(techArticle.id, '市場'),
    active: techArticle.id,
  });
  assert.equal(byWord(unavail.sky, '着実').length, 0);
  assert.equal(byWord(unavail.sky, '市場').length, 0);
  assert.equal(byWord(unavail.learning.articleTaps, '市場').length, 0);
});

test('NIGHT-102 HOST RED ON 21d6901e: Stage-5 today story cannot launder dictionary reading いちば on single tap, mixed story, or empty-token story', () => {
  const uniqueStory = { id: 'tech-story', readingFacets: { forms: ['市場'] }, tokens: [{ s: '市場', b: '市場', r: 'しじょう' }] };
  const mixedStory = {
    id: 'mixed-story',
    readingFacets: { forms: ['市場'] },
    tokens: [{ s: '市場', b: '市場', r: 'しじょう' }, { s: '市場', b: '市場', r: 'いちば' }],
  };
  const emptyStory = { id: 'empty-story', readingFacets: { forms: ['市場'] }, tokens: [] };

  // 1. Single tap + same unique story -> winning plant & Sky carry しじょう (NEVER dictionary いちば!)
  const singleWithStory = runScenario({
    passages: [uniqueStory],
    obslog: spacedTaps(uniqueStory.id, '市場').slice(0, 1),
    story: { passage: uniqueStory },
    active: uniqueStory.id,
  });
  const plant1 = byWord(singleWithStory.plants, '市場')[0];
  assert.equal(plant1?.reading, 'しじょう', 'active story with unique しじょう must never launder dictionary いちば');
  const sky1 = byWord(singleWithStory.sky, '市場')[0];
  if (sky1) assert.equal(sky1.reading, 'しじょう', 'Sky story entry must carry resolved しじょう');

  // 2. Mixed story (しじょう + いちば) -> MUST abstain across Sky, articleTaps, and selectPlants!
  const mixed = runScenario({
    passages: [mixedStory],
    obslog: spacedTaps(mixedStory.id, '市場'),
    story: { passage: mixedStory },
    active: mixedStory.id,
  });
  assert.equal(byWord(mixed.sky, '市場').length, 0, 'mixed story must not leak into Sky');
  assert.equal(byWord(mixed.learning.articleTaps, '市場').length, 0);
  assert.equal(byWord(mixed.plants, '市場').length, 0, 'mixed story must not leak into selectPlants');

  // 3. Empty tokens with form still in readingFacets.forms -> MUST abstain!
  const empty = runScenario({
    passages: [emptyStory],
    obslog: spacedTaps(emptyStory.id, '市場'),
    story: { passage: emptyStory },
    active: emptyStory.id,
  });
  assert.equal(byWord(empty.sky, '市場').length, 0, 'empty-token story must not leak dictionary いちば into Sky');
  assert.equal(byWord(empty.plants, '市場').length, 0, 'empty-token story must not leak into selectPlants');
});

test('NIGHT-102 HOST RED ON 21d6901e: two spaced bank-only taps stay eligible as non-article sentence practice', () => {
  const res = runScenario({
    obslog: spacedTaps('bank', '組織'),
    active: null,
  });
  const skyPick = byWord(res.sky, '組織')[0];
  assert.ok(skyPick && skyPick.kind === 'looked', 'two spaced bank-only taps must remain eligible in Sky (not dropped as missing article)');
  const speakPick = byWord(res.learning.picks, '組織')[0];
  assert.ok(speakPick && speakPick.reading === 'そしき', 'bank-only non-article pick preserves normal reading');
});

test('NIGHT-102 HOST RED ON 21d6901e: active tech article governs reading over newer bank taps AND newer physical market taps in selectPlants', () => {
  // Active tech article followed by newer bank taps -> tech しじょう preserved in Sky & selectPlants once
  const techThenBank = runScenario({
    obslog: [
      ...spacedTaps(techArticle.id, '市場', NOW - 3_600_000),
      ...spacedTaps('bank', '市場', NOW),
    ],
    active: techArticle.id,
  });
  assert.equal(byWord(techThenBank.sky, '市場')[0]?.reading, 'しじょう', 'newer bank tap must not erase active tech article reading in Sky');
  const plantsBank = byWord(techThenBank.plants, '市場');
  assert.equal(plantsBank.length, 1);
  assert.equal(plantsBank[0].reading, 'しじょう', 'selectPlants must carry しじょう once');

  // Active tech article + more recent physical market taps -> active tech article MUST govern selectPlants(learning(tech.id))
  const techPlusNewerMarket = runScenario({
    obslog: [
      ...spacedTaps(techArticle.id, '市場', NOW - 3_600_000),
      ...spacedTaps(marketArticle.id, '市場', NOW),
    ],
    active: techArticle.id,
  });
  const plantsMixed = byWord(techPlusNewerMarket.plants, '市場');
  assert.equal(plantsMixed.length, 1);
  assert.equal(plantsMixed[0].reading, 'しじょう', 'active tech article must govern selectPlants reading, never overridden by physical market いちば');
});

test('NIGHT-102 HOST RED ON 21d6901e: held due card without cueReading is not lost from active articleTaps or due picks', () => {
  const res = runScenario({
    obslog: spacedTaps(techArticle.id, '市場').slice(0, 1),
    taken: [{ t: 'word', id: '市場', label: '市場' }], // due card without explicit cueReading
    active: techArticle.id,
  });
  assert.equal(byWord(res.sky, '市場')[0]?.kind, 'due');
  const tap = byWord(res.learning.articleTaps, '市場')[0];
  assert.ok(tap && tap.reading === 'しじょう', 'held card without cueReading tapped in active tech article should resolve cleanly, not vanish');
});
