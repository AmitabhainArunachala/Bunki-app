/**
 * NIGHT-102H3 Hostile Independent N2 Edge-Case Probe (v3).
 * Preserves v1 & v2 untouched; includes full speakHost stubs from NIGHT-102R2 so every H1..H8 executes cleanly.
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

function makeHost({ S, passages = [], readPick = null, dict = {}, kanjiWords = {}, proj = projection, idMod = identity }) {
  const ctx = {
    Date, Math, Set, Map, Array, Object, String, Number, Boolean, RegExp, JSON,
    S,
    D: { dict, passages, kanjiWords },
    scheduler: {},
    assessmentLearningModule: null,
    identityContract: idMod,
    learnerProjectionContract: proj,
    srsKey: (t, id) => `${t}:${id}`,
    todaySkyDeckMisses: () => [],
    notYetMarks: () => [],
    todaySkyWhy: (kind) => `why:${kind}`,
    todayKanji: (w) => [...String(w || '')].filter((c) => /\p{Script=Han}/u.test(c)),
    todayQueue: () => ({ order: [] }),
    todayWordOfDay: () => ({ word: '日本' }),
    todayReadPick: () => readPick,
    lookup: (w) => dict[w] || null,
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
  return runInNewContext(`${liftedSrc}\n;({ todaySkyPicks, speakHost })`, ctx);
}

test('H1 · Unavailable tapped article MUST NOT borrow reading from an UNRELATED readPick story', () => {
  const S = {
    taken: [],
    revlog: [],
    obslog: [
      [NOW - 900_000, 'tap', 'word:市場', 2, 'deleted-999'],
      [NOW, 'tap', 'word:市場', 2, 'deleted-999'],
    ],
  };
  const { todaySkyPicks } = makeHost({
    S,
    passages: [marketArticle],
    readPick: { passage: marketArticle },
    dict: { '市場': { r: 'いちば' } },
  });
  const picks = todaySkyPicks('日本', { order: [] }, { passage: marketArticle });
  const looked = picks.find((p) => p.word === '市場' && p.kind === 'looked');
  assert.equal(
    looked,
    undefined,
    `Unavailable tapped article 'deleted-999' leaked reading '${looked?.reading}' from unrelated story '${marketArticle.id}' into 'looked' pick!`,
  );
});

test('H2 · Unavailable tapped article MUST NOT borrow unrelated readPick reading for due/missed card without cueReading', () => {
  const S = {
    taken: [{ t: 'word', id: '市場' }],
    revlog: [],
    obslog: [
      [NOW, 'tap', 'word:市場', 2, 'deleted-999'],
    ],
  };
  const { todaySkyPicks } = makeHost({
    S,
    passages: [marketArticle],
    readPick: { passage: marketArticle },
    dict: { '市場': { r: 'いちば' } },
  });
  const picks = todaySkyPicks('日本', { order: [{ t: 'word', id: '市場', label: '市場' }] }, { passage: marketArticle });
  const due = picks.find((p) => p.word === '市場' && p.kind === 'due');
  assert.ok(due, 'due held card must remain in sky');
  assert.equal(
    due.reading,
    '',
    `Due held card tapped in unavailable 'deleted-999' must abstain ('') instead of borrowing '${due.reading}' from unrelated '${marketArticle.id}'`,
  );
});

test('H3 · Active scene articleB suppresses wrong reading when word was tapped in articleA and absent from articleB', () => {
  const S = {
    taken: [{ t: 'word', id: '市場' }],
    revlog: [],
    obslog: [
      [NOW - 900_000, 'tap', 'word:市場', 2, techArticle.id],
      [NOW, 'tap', 'word:市場', 2, techArticle.id],
    ],
  };
  const emptyOther = { id: 'other-scene', tokens: [{ s: '天気', b: '天気', r: 'てんき' }] };
  const { speakHost } = makeHost({
    S,
    passages: [techArticle, emptyOther],
    readPick: { passage: marketArticle },
    dict: { '市場': { r: 'いちば' } },
  });
  const learning = speakHost().learning(emptyOther.id);
  const pick = learning.picks.find((p) => p.word === '市場');
  if (pick) assert.notEqual(pick.reading, 'いちば', 'must never fall back to dictionary いちば in unrelated active scene');
  assert.equal(learning.articleTaps.find((t) => t.word === '市場'), undefined, 'articleTaps must only include taps from active scene articleId');
});

test('H4 · Bank tap on idiom: preserves non-article dictionary lookup (not blanked to empty string)', () => {
  const S = {
    taken: [],
    revlog: [],
    obslog: [
      [NOW - 900_000, 'tap', 'idiom:一期一会', 2, 'bank'],
      [NOW, 'tap', 'idiom:一期一会', 2, 'bank'],
    ],
  };
  const { todaySkyPicks, speakHost } = makeHost({
    S,
    passages: [techArticle],
    readPick: null,
    dict: { '一期一会': { r: 'いちごいちえ' } },
  });
  const picks = todaySkyPicks('日本', { order: [] }, null);
  const looked = picks.find((p) => p.word === '一期一会' && p.kind === 'looked');
  assert.ok(looked, 'bank-tapped idiom must appear in looked');
  const speak = speakHost().learning();
  const sp = speak.picks.find((p) => p.word === '一期一会');
  assert.equal(sp?.reading, 'いちごいちえ', `bank-tapped idiom reading should remain dictionary いちごいちえ, got '${sp?.reading}'`);
});

test('H5 · Exact S.revlog pass-through, single project() call, reviewSkippedCount descriptor, zero S mutation', () => {
  const revlog = [
    { bad: 'corrupt-row-1' },
    [NOW, 'word:市場', 1],
    null,
    { alsoBad: true },
  ];
  const S = { taken: [], revlog, obslog: [] };
  const snapshotBefore = JSON.stringify(S);
  const calls = [];
  const wrappedProj = {
    project(arg) {
      calls.push(arg);
      return projection.project(arg);
    },
  };
  const { todaySkyPicks } = makeHost({
    S,
    passages: [],
    readPick: null,
    dict: { '市場': { r: 'いちば' } },
    proj: wrappedProj,
  });
  const out = todaySkyPicks('日本', { order: [] }, null);
  assert.equal(calls.length, 1, 'project() must be called exactly once');
  assert.equal(calls[0].revlog, revlog, 'must pass exact S.revlog reference without slicing/filtering');
  assert.equal(JSON.stringify(S), snapshotBefore, 'must write nothing to S');
  const desc = Object.getOwnPropertyDescriptor(out, 'reviewSkippedCount');
  assert.ok(desc, 'reviewSkippedCount must be an own property');
  assert.equal(desc.enumerable, false);
  assert.equal(desc.writable, false);
  assert.equal(desc.configurable, false);
  assert.equal(typeof desc.value, 'number');
  assert.ok(desc.value >= 3, `expected >=3 skipped malformed rows, got ${desc.value}`);
  assert.equal(Object.keys(out).includes('reviewSkippedCount'), false);
  assert.equal(JSON.stringify(out).includes('reviewSkippedCount'), false);
});

test('H6 · Throwing project() withholds review misses only, preserves obslog/deck/due and reviewSkippedCount=0', () => {
  const S = {
    taken: [{ t: 'word', id: '元気', cueReading: 'げんき' }],
    revlog: [[NOW, 'word:市場', 1]],
    obslog: [[NOW, 'probe', 'word:天気', 1]],
  };
  const { todaySkyPicks } = makeHost({
    S,
    passages: [],
    readPick: null,
    dict: { '天気': { r: 'てんき' }, '元気': { r: 'げんき' } },
    proj: { project() { throw new Error('boom'); } },
  });
  const out = todaySkyPicks('日本', { order: [{ t: 'word', id: '元気', label: '元気' }] }, null);
  assert.equal(out.reviewSkippedCount, 0);
  assert.equal(out.find((p) => p.word === '市場'), undefined, 'revlog miss must be withheld when project throws');
  assert.ok(out.find((p) => p.word === '天気' && p.kind === 'missed'), 'obslog probe miss must survive');
  assert.ok(out.find((p) => p.word === '元気' && p.kind === 'due'), 'held due item must survive');
});

test('H7 · Newer bank tap never masks earlier real-article tap; unknown articleId never treated as bank', () => {
  const S = {
    taken: [],
    revlog: [],
    obslog: [
      [NOW - 1_800_000, 'tap', 'word:市場', 2, techArticle.id],
      [NOW - 900_000, 'tap', 'word:市場', 2, 'bank'],
      [NOW, 'tap', 'word:市場', 2, 'bank'],
      [NOW - 900_000, 'tap', 'word:天気', 2, 'unknown-article-xyz'],
      [NOW, 'tap', 'word:天気', 2, 'unknown-article-xyz'],
    ],
  };
  const { todaySkyPicks, speakHost } = makeHost({
    S,
    passages: [techArticle],
    readPick: null,
    dict: { '市場': { r: 'いちば' }, '天気': { r: 'てんき' } },
  });
  const picks = todaySkyPicks('日本', { order: [] }, null);
  const shijou = picks.find((p) => p.word === '市場' && p.kind === 'looked');
  assert.equal(shijou?.reading, 'しじょう', 'newer bank taps must never mask real techArticle tap');
  const tenki = picks.find((p) => p.word === '天気' && p.kind === 'looked');
  assert.equal(tenki, undefined, 'unknown articleId must abstain and never be treated as bank');
  const plants = selectPlants(speakHost().learning());
  const p = plants.find((x) => x.word === '市場');
  assert.equal(p?.reading, 'しじょう');
});

test('H8 · Green neighbor: tap matching readPick.passage.id (not in D.passages) resolves via matching readPick', () => {
  const S = {
    taken: [],
    revlog: [],
    obslog: [
      [NOW - 900_000, 'tap', 'word:市場', 2, techArticle.id],
      [NOW, 'tap', 'word:市場', 2, techArticle.id],
    ],
  };
  const { todaySkyPicks } = makeHost({
    S,
    passages: [],
    readPick: { passage: techArticle },
    dict: { '市場': { r: 'いちば' } },
  });
  const picks = todaySkyPicks('日本', { order: [] }, { passage: techArticle });
  const looked = picks.find((p) => p.word === '市場' && p.kind === 'looked');
  assert.equal(looked?.reading, 'しじょう', 'tap matching readPick.passage.id should resolve via passageById');
});
