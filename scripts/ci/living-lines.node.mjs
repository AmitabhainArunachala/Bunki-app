import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { corridorDeclarations } from '../../tools/corridor-declarations.mjs';
import {
  resolveLivingEntry,
  plainReadingPrompt,
} from '../../prototypes/corridor/living-world/lw-data.mjs';

const source = corridorDeclarations('corridor.js', [
  'livingWordChoices',
  'livingPlainLines',
  'livingSentenceProof',
  'practiceExampleRows',
  'livingReadingLines',
  'acceptsLivingReview',
  'FLAGSHIP_LIVING',
  'sameWordIdentity',
  'wordCardIdentity',
]);
const matcher = corridorDeclarations('modules/dictionary.mjs', ['reviewTokenMatcher']);
const row = (text = '学校で遊んだ。', r = 'がっこう', seq = '') => {
  const [before, after] = text.split('学校');
  return {
    bank: true,
    late: 0,
    en: 'I played at school.',
    tokens: [{ s: before }, { s: '学校', c: true, b: '学校', r, seq }, { s: after }],
  };
};
function env(rows = [], seq = '') {
  const D = {
    exampleBank: new Map([['学校', rows]]),
    dict: { 学校: { r: 'がっこう' }, 清水: { r: 'しみず' } },
  };
  const state = {
    D,
    recordEpoch: 4,
    plainRecord: (v) => v && typeof v === 'object',
    owns: Object.hasOwn,
    nonEmptyString: (v) => !!v,
    tokenReading: (t) => t.r,
    kataToHira: (s) => s,
    READER_KANA: /^[ぁ-ん]+$/u,
    exampleIdentity: () => ({ forms: ['学校'] }),
    dictionaryRowBySeq: () => null,
  };
  const f = vm.runInNewContext(
    source +
      '\n' +
      matcher +
      '\n({add:w=>livingWordChoices.add(w),readingLines:livingReadingLines,acceptsLivingReview})',
    state,
  );
  const entry = {
    kind: 'word',
    term: '学校',
    reading: 'がっこう',
    wordSpec: { warmPassage: '学校に行った。' },
  };
  const latest = { taken: [{ t: 'word', id: '学校' }] };
  if (seq) {
    const word = Object.freeze({
      id: '学校',
      term: '学校',
      seq,
      reading: entry.reading,
      identity: { kind: 'seq', seq, reading: entry.reading },
      epoch: 4,
    });
    f.add(word);
    entry.sheetWord = word;
    Object.assign(latest.taken[0], { entrySeq: seq, cueReading: entry.reading });
  }
  const p = plainReadingPrompt(entry, f);
  const evidence = {
    tests: 'reading',
    item: { kind: 'word', term: '学校', reading: 'がっこう', ...(seq ? { seq } : {}) },
    help: [],
  };
  const binding = { plainLine: p.proof, livingWord: entry.sheetWord, typedFirst: true };
  const ok = (ev = {}, b = {}, record = latest) =>
    f.acceptsLivingReview({ ...evidence, ...ev }, { ...binding, ...b }, record);
  return { state, f, p, ok, entry, binding, latest };
}

test('an unseen exact reading and a first unaided typed response bind to the same saved card', () => {
  const { p, ok, state } = env([row('学校に行った。'), row()]);
  assert.equal(p.text, '学校で遊んだ。');
  assert.equal(p.english, 'I played at school.');
  assert.deepEqual(Object.keys(p.proof), []);
  assert.ok(Object.isFrozen(p.proof));
  assert.equal(ok(), true);
  for (const what of ['wrong-attempt', 'multiple-choice-chips', 'audio-reading'])
    assert.equal(ok({ help: [{ what }] }), false);
  assert.equal(ok({ help: null }), false);
  assert.equal(ok({ tests: 'meaning' }), false);
  assert.equal(ok({ item: { kind: 'word', term: '学校', reading: 'がく' } }), false);
  assert.equal(ok({ item: { kind: 'kanji', literal: '学' } }), false);
  assert.equal(ok({}, { plainLine: { ...p.proof } }), false);
  assert.equal(ok({}, { typedFirst: false }), false);
  state.recordEpoch++;
  assert.equal(ok(), false);
});
test('no evidence, visible answers, repeated terms, ambiguous rows, warm reuse and fragments remain practice only', () => {
  for (const rows of [
    [],
    [row('学校に行った。')],
    [{ ...row(), en: '' }],
    [{ ...row(), late: 1 }],
    [{ ...row(), grim: true }],
    [{ ...row(), bank: false }],
    [row('学校。')],
    [row('学校で遊んだ')],
    [row('学校（がっこう）で遊んだ。')],
    [row('学校Gakkouで遊んだ。')],
    [row('学校で遊んだ。', 'こう')],
    [row('学校で遊んだ。', '')],
    [row('学校で遊んだ。', 'がっこう', '88')],
    [{ ...row(), tokens: [...row().tokens, { s: '学校。' }] }],
    [{ ja: '学校で遊んだ。' }],
  ]) {
    const { ok, p } = env(rows);
    assert.equal(p.proof, null, JSON.stringify(rows));
    assert.equal(p.text, '学校');
    assert.equal(ok(), false);
  }
});
test('a selected dictionary row needs the same row on the exact token and in the current card', () => {
  const rows = [row('学校で遊んだ。', 'がっこう', '39')];
  assert.equal(env(rows, '38').ok(), false);
  assert.equal(env([row()], '39').ok(), false);
  const { ok, binding } = env(rows, '39');
  assert.equal(ok(), true);
  assert.equal(ok({}, { livingWord: { ...binding.livingWord } }), false);
  assert.equal(
    ok({}, {}, { taken: [{ t: 'word', id: '学校', entrySeq: '38', cueReading: 'がっこう' }] }),
    false,
  );
});
test('the sentence about drinking water stays plain and uses the word the sentence calls for', () => {
  const { f } = env();
  const entry = resolveLivingEntry('清', f);
  const p = plainReadingPrompt(entry, f);
  assert.equal(p.text, '古いお寺の庭で、清水を飲んだ。');
  assert.ok(p.proof);
  assert.doesNotMatch(p.text, /ruby|しみず|きよみず|せいすい/);
});

// Lookups can reach the same bank through reader, review, the word web or the
// dictionary. A sensitive example is a separate reading choice on the word page.
function bankRoutes(entries, own = null, passages = []) {
  const D = { exampleBank: new Map([['山林', entries]]), passages };
  const module = corridorDeclarations('modules/dictionary.mjs', [
    'bankExamplesFor',
    'findExamples',
    'wordExamples',
    'exampleOrder',
  ]);
  const isTarget = (tok) => tok.b === '山林';
  const api = vm.runInNewContext(
    module + ';({bankExamplesFor,findExamples,wordExamples,exampleOrder})',
    {
      D,
      S: {},
      exampleIdentity: () => ({}),
      exampleHoldsWord: (ts) => ts.some(isTarget),
      exampleTokenIsWord: isTarget,
      ownSentenceExample: () => own,
      articleEnglish: (p) => p.english,
      learnerSourceLabel: (p) => p.id,
    },
  );
  const node = {
    t: 'word',
    id: '山林',
    from: own ? { passage: own.passage, index: 1 } : undefined,
  };
  const offered = api.wordExamples(node, { includeSensitive: true });
  return {
    tap: api.wordExamples(node),
    web: api.bankExamplesFor(node.id),
    review: api.findExamples(node.id, 1, null, isTarget),
    related: api.findExamples(node.id, 1),
    ordered: api.exampleOrder(node, offered),
  };
}
const bankFixture = (id, attrs = {}) =>
  Object.freeze({
    id,
    bank: true,
    en: id,
    late: 0,
    tokens: [{ s: id }, { s: '山林', b: '山林', c: true, r: 'さんりん' }],
    ...attrs,
  });
for (const attr of [{ grim: true, late: 5 }, { grim: true }, { late: 4 }]) {
  test(
    'A flagged sentence is never a default when it is the only match ' + JSON.stringify(attr),
    () => {
      const item = bankFixture('held', attr);
      const { tap, web, review, related, ordered } = bankRoutes(Object.freeze([item]));
      for (const rows of [tap, web, review, related, ordered.first, ordered.more])
        assert.equal(rows.length, 0);
      assert.equal(ordered.sensitive.length, 1);
      assert.equal(ordered.sensitive[0].en, 'held');
      assert.equal(ordered.sensitive[0].targetOffset, 1);
    },
  );
}
test('Filtering precedes the review cap and keeps ordinary, news and a deliberately opened paragraph', () => {
  const own = { ...bankFixture('source'), bank: false, passage: 'original', own: true };
  const clean = bankFixture('everyday');
  const news = bankFixture('news', { late: 1 });
  const flagged = bankFixture('held', { grim: true, late: 4 });
  const frozen = Object.freeze([flagged, clean, news]);
  const { tap, web, review, related, ordered } = bankRoutes(frozen, own);
  assert.deepEqual(
    Array.from(tap, (ex) => ex.id),
    ['everyday', 'news'],
  );
  assert.deepEqual(
    Array.from(web, (ex) => ex.id),
    ['everyday', 'news'],
  );
  assert.equal(review[0], clean);
  assert.equal(related[0], clean);
  assert.equal(ordered.first[0], own);
  assert.deepEqual(
    Array.from(ordered.first, (ex) => ex.id),
    ['source', 'everyday', 'news'],
  );
  assert.equal(ordered.more.length, 0);
  assert.deepEqual(
    Array.from(ordered.sensitive, (ex) => ex.id),
    ['held'],
  );
  assert.deepEqual(frozen, [flagged, clean, news]);
});

test('Closed examples never reduce an ordinary word page’s four article suggestions', () => {
  const held = [1, 2, 3].map((i) => bankFixture('held' + i, { grim: true, late: 4 }));
  const shelf = [1, 2, 3, 4].map((i) => ({
    ...bankFixture('article' + i),
    english: 'From article ' + i,
  }));
  const { tap, ordered } = bankRoutes(held, null, shelf);
  const ids = (rows) => Array.from(rows, (row) => row.passage);
  assert.deepEqual(
    ids(tap),
    shelf.map((row) => row.id),
  );
  assert.deepEqual(ids([...ordered.first, ...ordered.more]), ids(tap));
  assert.equal(ordered.sensitive.length, 3);
});
