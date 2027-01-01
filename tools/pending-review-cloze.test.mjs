/* global process, structuredClone, TextEncoder, setTimeout, clearTimeout */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { studyDayKey } from '../prototypes/corridor/modules/study-day.mjs';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

const read = (name) => readFileSync('prototypes/corridor/' + name, 'utf8');
const main = read('corridor.js');
const begin = main.indexOf('\nconst PENDING_REVIEW_KEY');
const stop = main.indexOf('\nfunction startReview(', begin);
assert.ok(begin > 0 && stop > begin);
const binding = read('modules/word-entry.mjs').match(/^function wordPresentationKey\([\s\S]*?^\}/m);
assert.ok(binding);
const program = new Script(
  [
    "'use strict';",
    main.slice(begin, stop),
    binding[0],
    '({ persistPendingReview, restorePendingReviewOnBoot, warm:typeof preparePendingReviewOnBoot==="function"?preparePendingReviewOnBoot:null })',
  ].join('\n'),
);

const task = { t: 'word', id: 'cloze-fixture' };
const key = 'word:cloze-fixture';
const answer = {
  status: 'available',
  seq: 456,
  head: 'KEEP_OUT_HEAD',
  reading: 'KEEP_OUT_READING',
  meanings: ['KEEP_OUT_GLOSS'],
};
const face = (label, passage = null) => ({
  passage,
  start: passage ? 0 : null,
  targetOffset: null,
  tokens: [
    { s: label, r: label, b: label, c: false },
    { s: 'KEEP_OUT_TARGET', r: answer.reading, b: task.id, c: true },
    { s: '。', c: false },
  ],
});
const old = face('KEEP_OUT_FIRST', 'KEEP_OUT_ARTICLE');
const other = face('KEEP_OUT_SECOND', 'KEEP_OUT_OTHER');
const bank = { ...face('KEEP_OUT_BANK'), en: 'KEEP_OUT_ENGLISH' };
function open(storage, shelf, examples = [], { cold = false, paired = false } = {}) {
  const renders = [],
    reads = [];
  const S = {
    review: null,
    view: 'home',
    reviewMore: false,
    srs: { [key]: { reps: 3, stability: 5, state: 2, due: '2026-01-02' } },
  };
  const schedule = JSON.stringify(S.srs);
  const D = {
    passages: shelf.map((row) => ({ id: row.passage, ...(cold ? {} : { tokens: row.tokens }) })),
    exampleBank: new Map(cold ? [] : [[task.id, examples]]),
  };
  const ctx = program.runInNewContext({
    studyDayKey,
    structuredClone,
    TextEncoder,
    Date,
    setTimeout,
    clearTimeout,
    S,
    D,
    srsCore: {},
    crypto: { randomUUID: () => '00000000-0000-4000-8000-000000000001' },
    window: { addEventListener() {}, setTimeout, clearTimeout },
    localStorage: {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, v),
      removeItem: (k) => storage.delete(k),
    },
    sharedStudyActive: () => paired,
    srsKey: (t, id) => t + ':' + id,
    savedAnswerFor: () => answer,
    todayQueue: () => ({ order: [task], ahead: [], held: 0 }),
    reviewTokenMatcher: () => (t) => t.b === task.id && t.r === answer.reading,
    takenContext: () => null,
    findExamples: (_id, cap = 4) =>
      [
        ...shelf.filter((ex) => D.passages.find((p) => p.id === ex.passage)?.tokens),
        ...(D.exampleBank.get(task.id) ?? []),
      ].slice(0, cap),
    async ensureArticle(article) {
      reads.push(article.id);
      article.tokens = shelf.find((row) => row.passage === article.id)?.tokens;
      return article;
    },
    async ensureBankExamples(id) {
      reads.push('bank');
      D.exampleBank.set(id, examples);
      return examples;
    },
    render() {
      renders.push(S.review?.clozeSnapshot?.tokens[0].s);
    },
  });
  return {
    save(prompt, revealed) {
      S.view = 'review';
      S.review = {
        queue: [task],
        ix: 0,
        revealed,
        promptMode: 'cloze',
        promptItemKey: key,
        clozeSnapshot: prompt,
        scope: null,
      };
      ctx.persistPendingReview(S.review);
      assert.ok(storage.size);
      assert.doesNotMatch(JSON.stringify([...storage]), /KEEP_OUT_/);
      return S.review.attemptId;
    },
    async resume() {
      await ctx.warm?.();
      ctx.restorePendingReviewOnBoot();
      assert.equal(JSON.stringify(S.srs), schedule);
      return S.review;
    },
    renders,
    reads,
  };
}
for (const revealed of [false, true]) {
  for (const cold of [false, true]) {
    for (const prompt of [old, bank]) {
      test(`same cloze despite changed source order, revealed=${revealed}, cold=${cold}, bank=${!prompt.passage}`, async () => {
        const storage = new Map();
        const id = open(storage, [old], [bank]).save(prompt, revealed);
        const next = open(storage, [other, old], [bank], { cold });
        const rv = await next.resume();
        assert.equal(rv?.attemptId, id);
        assert.equal(rv.revealed, revealed);
        assert.equal(rv.clozeSnapshot?.tokens[0].s, prompt.tokens[0].s);
        // the bank's sentence brings its English back with it, from the bank and never from the device's storage
        assert.equal(rv.clozeSnapshot?.en, prompt.en);
        assert.deepEqual(next.renders, [prompt.tokens[0].s]);
        assert.ok(!next.reads.includes(other.passage), 'do not warm an unrelated article');
        assert.doesNotMatch(JSON.stringify([...storage]), /KEEP_OUT_/);
      });
    }
  }
}
for (const [label, rows] of [
  ['missing', [other]],
  ['edited', [face('KEEP_OUT_CHANGED', old.passage)]],
]) {
  test('A source that is ' + label + ' cannot silently substitute a new sentence', async () => {
    const storage = new Map();
    open(storage, [old]).save(old, true);
    const next = open(storage, rows, [bank]);
    assert.equal(await next.resume(), null);
    assert.deepEqual(next.renders, []);
  });
}
test('an unpaired prompt cannot prefetch or resume in a paired session', async () => {
  const storage = new Map();
  open(storage, [old]).save(old, true);
  const next = open(storage, [old], [bank], { cold: true, paired: true });
  assert.equal(await next.resume(), null);
  assert.deepEqual(next.reads, []);
});
