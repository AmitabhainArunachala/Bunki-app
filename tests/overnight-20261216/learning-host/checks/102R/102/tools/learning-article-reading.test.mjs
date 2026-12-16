/**
 * NIGHT-102 Integrated Judge #1 — Reading in context (authored under NIGHT-102R).
 *
 * Exercises REAL `todaySkyPicks` and `speakHost().learning(articleId)` lifted from
 * `prototypes/corridor/corridor.js`, paired with REAL `selectPlants` from
 * `prototypes/corridor/speak-core.mjs` and REAL repository article JSONs:
 *   - Technology article: `global-voices-2026-07-28-65374.json` (id `global-voices:2026-07-28-65374`, 市場 = しじょう)
 *   - Physical market:    `bunki-graded-n4-market.json` (id `bunki-graded-n4-market`, 市場 = いちば)
 *
 * `revlog` is strictly EMPTY (zero reviews) so revocation fixes alone cannot pass this suite.
 *
 * Expected on unchanged base (`1d85a5ef0`, `6bdc66b9b`):
 *   - GREEN controls pass (article tokens attest distinct readings; 1 tap vs 2 taps threshold;
 *     physical market yields いちば; zero phantom reviews).
 *   - RED assertions FAIL on the technology article because Sky/speakHost().learning attaches
 *     dictionary-first reading いちば to `picks` and `selectPlants` drops `articleTaps`'s しじょう!
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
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

const TECH_ARTICLE = JSON.parse(
  readFileSync(resolve(ROOT, 'prototypes/corridor/data/articles/global-voices-2026-07-28-65374.json'), 'utf8'),
);
const MARKET_ARTICLE = JSON.parse(
  readFileSync(resolve(ROOT, 'prototypes/corridor/data/articles/bunki-graded-n4-market.json'), 'utf8'),
);

// Build a clean VM sandbox hosting the REAL corridor.js todaySkyPicks & speakHost declarations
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

function makeHarness({ passages, obslog = [], revlog = [], taken = [], dict }) {
  const realDict = dict || {
    // Real JMdict-first reading order where 市場 defaults to いちば
    '市場': { w: '市場', r: 'いちば' },
    '着実': { w: '着実', r: 'ちゃくじつ' },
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
      passages,
      dict: realDict,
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
    notYetMarks: () => [],
    todaySkyWord: (w) => /\p{Script=Han}/u.test(w || ''),
    todayKanji: (w) => [...String(w || '')].filter((c) => /\p{Script=Han}/u.test(c)),
    todayQueue: () => null,
    todayWordOfDay: () => null,
    todayReadPick: () => null,
    lookup: (w) => realDict[w] || null,
    tokenReading: (tok) => (tok && typeof tok.r === 'string' ? tok.r : ''),
    // Stubs only needed inside unrelated speakHost methods not exercised here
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
  vm.runInContext(`${liftedSource}\nthis.__exported = { todaySkyPicks, speakHost };`, ctx, {
    filename: 'corridor-lifted-102-reading.js',
  });
  return ctx.__exported;
}

test('GREEN CONTROL: repo articles genuinely attest 市場 as しじょう (tech) and いちば (physical market)', () => {
  const techReadings = [...new Set(TECH_ARTICLE.tokens.filter((t) => t.b === '市場').map((t) => t.r))];
  const marketReadings = [...new Set(MARKET_ARTICLE.tokens.filter((t) => t.b === '市場').map((t) => t.r))];
  assert.deepEqual(techReadings, ['しじょう']);
  assert.deepEqual(marketReadings, ['いちば']);
});

test('GREEN CONTROL: 1 depth-2 tap does not trigger Sky repeated-lookup pick; 2 taps (>=10 min) do, with revlog empty', () => {
  const now = Date.now();
  const oneTap = makeHarness({
    passages: [MARKET_ARTICLE],
    obslog: [[now - 3600_000, 'tap', 'word:市場', 2, MARKET_ARTICLE.id]],
    revlog: [],
  });
  const picks1 = oneTap.todaySkyPicks('', null, null);
  assert.equal(picks1.some((p) => p.word === '市場'), false, 'single tap must not create a Sky repeated-lookup pick');

  const twoTaps = makeHarness({
    passages: [MARKET_ARTICLE],
    obslog: [
      [now - 3600_000, 'tap', 'word:市場', 2, MARKET_ARTICLE.id],
      [now - 1800_000, 'tap', 'word:市場', 2, MARKET_ARTICLE.id],
    ],
    revlog: [],
  });
  const learning = twoTaps.speakHost().learning(MARKET_ARTICLE.id);
  const plants = selectPlants(learning);
  const marketPlant = plants.find((p) => p.word === '市場');
  assert.ok(marketPlant, '2 taps in physical-market article should plant 市場');
  assert.equal(marketPlant.reading, 'いちば', 'physical-market article must keep いちば');
});

test('NIGHT-102 RED ON BASE: tech article 市場 (2 depth-2 taps, revlog empty) preserves しじょう across Sky, speakHost().learning, and selectPlants', () => {
  const now = Date.now();
  const h = makeHarness({
    passages: [TECH_ARTICLE, MARKET_ARTICLE],
    obslog: [
      [now - 3600_000, 'tap', 'word:市場', 2, TECH_ARTICLE.id],
      [now - 1800_000, 'tap', 'word:市場', 2, TECH_ARTICLE.id],
    ],
    revlog: [], // strictly zero reviews!
  });

  const learning = h.speakHost().learning(TECH_ARTICLE.id);
  const skyEntry = learning.picks.find((p) => p.word === '市場');
  assert.ok(skyEntry, '2 taps in tech article must surface 市場 in Sky learning picks');
  assert.equal(
    skyEntry.reading,
    'しじょう',
    `Sky/speakHost().learning must carry tech-article occurrence reading しじょう, not dictionary-first ${JSON.stringify(skyEntry.reading)}`,
  );

  const plants = selectPlants(learning);
  const planted = plants.find((p) => p.word === '市場');
  assert.ok(planted, 'selectPlants must include 市場');
  assert.equal(
    planted.reading,
    'しじょう',
    `selectPlants must preserve しじょう from the tech article occurrence, got ${JSON.stringify(planted.reading)}`,
  );
});

test('NIGHT-102: ambiguous source with conflicting readings abstains rather than forcing dictionary-first', () => {
  const now = Date.now();
  const mixedArticle = {
    id: 'synthetic-mixed-market',
    title: '市場と市場',
    tokens: [
      { s: '市場', b: '市場', r: 'いちば' },
      { s: '市場', b: '市場', r: 'しじょう' },
    ],
  };
  const h = makeHarness({
    passages: [mixedArticle],
    obslog: [
      [now - 3600_000, 'tap', 'word:市場', 2, mixedArticle.id],
      [now - 1800_000, 'tap', 'word:市場', 2, mixedArticle.id],
    ],
    revlog: [],
  });
  const learning = h.speakHost().learning(mixedArticle.id);
  const plants = selectPlants(learning);
  const planted = plants.find((p) => p.word === '市場');
  // Either omitted entirely or reading explicitly empty/null — NEVER silently forced to いちば!
  assert.ok(
    !planted || !planted.reading,
    `ambiguous mixed-reading article without exact token index must abstain/omit, got ${JSON.stringify(planted)}`,
  );
});
