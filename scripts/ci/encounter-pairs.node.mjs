import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  makeOccurrence,
  resolveOccurrence,
} from '../../prototypes/corridor/modules/second-encounter.mjs';
import { partnerHints, readPair } from '../../prototypes/corridor/modules/encounter-pairs.mjs';
const read = (id) =>
  JSON.parse(
    readFileSync(
      new URL('../../prototypes/corridor/data/articles/' + id + '.json', import.meta.url),
    ),
  );
const pairs = [
  ['street', ['bunki-graded-n3-town', 63], ['bunki-read-n2-kobe-jain', 375]],
  ['kitano', ['bunki-read-n2-kobe-jain', 375], ['bunki-read-n2-kobe-jain', 6]],
  ['townname', ['bunki-graded-n3-town', 63], ['bunki-read-n2-kobe-jain', 402]],
  ['bridge', ['bunki-graded-n3-river', 97], ['bunki-essay-n2-creator-god', 691]],
  ['station', ['bunki-graded-n5-station', 4], ['bunki-graded-n4-bookshop', 0]],
  ['hear', ['bunki-graded-n3-nakaima-diary', 296], ['bunki-graded-n3-kojiki-book', 411]],
  ['write', ['bunki-graded-n3-river', 115], ['bunki-graded-n3-nakaima-diary', 723]],
  ['rain', ['bunki-graded-n4-bookshop', 31], ['bunki-graded-n3-nakaima-diary', 546]],
  ['operate', ['bunki-read-n2-japan-us-chip-fab', 165], ['bunki-read-n2-japan-us-chip-fab', 245]],
];
pairs.push(
  ['water-sound', ['bunki-graded-n5-kitchen', 42], ['bunki-graded-n5-morning', 28]],
  ['want-to-go', ['bunki-graded-n4-bicycle', 170], ['bunki-graded-n4-bookshop', 83]],
  ['tomorrow', ['bunki-graded-n4-bicycle', 170], ['bunki-graded-n4-market', 11]],
  ['save-time', ['bunki-read-n2-forgetting-curve', 94], ['bunki-read-n1-zazen-brainwaves', 435]],
  ['listen-while', ['bunki-graded-n4-market', 121], ['bunki-graded-n5-morning', 100]],
  ['asked', ['bunki-graded-n4-market', 121], ['bunki-graded-n3-gratitude-week', 396]],
  ['ask', ['bunki-graded-n4-market', 121], ['bunki-graded-n3-kojiki-book', 411]],
  ['shrine-visitors', ['bunki-essay-n2-feel-jingu-musubi', 523], ['bunki-read-n2-benzaiten', 55]],
  ['offer', ['bunki-essay-n2-feel-jingu-musubi', 523], ['bunki-read-n2-shoten-ganesha', 510]],
  ['kigasuru', ['bunki-graded-n4-letter', 158], ['bunki-graded-n3-nakaima-diary', 34]],
  ['kininatta', ['bunki-graded-n4-letter', 158], ['bunki-graded-n3-kojiki-book', 374]],
  ['search-place', ['bunki-graded-n5-morning', 177], ['bunki-graded-n4-bicycle', 31]],
  ['different', ['bunki-graded-n4-bookshop', 206], ['bunki-graded-n3-musubi-visual', 569]],
  ['clock-photo', ['bunki-graded-n5-station', 14], ['bunki-graded-n4-market', 154]],
  ['teach-tell', ['bunki-graded-n3-musubi-visual', 419], ['bunki-essay-n2-mountain', 233]],
);
test('both directions, independent of token number, with source-specific bilingual language', async () => {
  for (const [key, a, b] of pairs)
    for (const [[id, i], [id2, i2]] of [
      [a, b],
      [b, a],
    ]) {
      const book = read(id);
      const original = makeOccurrence(book, i);
      const sourceCopy = structuredClone(original);
      const options = {
        origin: original,
        mode: 'explore',
        eligible: () => true,
        loadArticle: read,
      };
      const hit = partnerHints(original, 'explore').find((row) => row.key === key);
      assert.equal(hit.passage, id2);
      assert.deepEqual(Object.keys(hit).sort(), ['key', 'passage']);
      const pair = await readPair(key, options);
      assert.equal(pair.key, key);
      assert.deepEqual(pair.origin, original);
      assert.deepEqual(pair.target, makeOccurrence(read(id2), i2));
      assert.equal(resolveOccurrence(read(id2), pair.target), i2);
      for (const a of [pair.title, pair.note]) {
        assert.match(a[0], /[ぁ-ん一-龯]/);
        assert.match(a[1], /[a-zA-Z ]/);
      }
      assert.ok(['contrast', 'reading', 'usage'].includes(pair.relation));
      assert.deepEqual(original, sourceCopy);
      pair.target.word = 'x';
      pair.note[0] = 'x';
      const again = await readPair(key, { ...options, mode: 'after-attempt' });
      assert.notEqual(again.note[0], 'x');
      assert.notEqual(again.target.word, 'x');
      const shifted = await readPair(key, {
        ...options,
        loadArticle(id) {
          const art = read(id);
          art.tokens.unshift({ s: '前の日', b: '日', r: 'ひ' }, { s: '。' });
          return art;
        },
      });
      assert.equal(shifted.target.index, i2 + 2);
    }
});
test('no card hint, no access before choosing to explore, stale sources and private or suspended turns fail closed', async () => {
  const [, [id, i]] = pairs[0],
    origin = makeOccurrence(read(id), i);
  assert.deepEqual(partnerHints(makeOccurrence(read(id), 2), 'explore'), []);
  assert.deepEqual(partnerHints({ ...origin, reading: 'ちょう' }, 'explore'), []);
  for (const mode of [null, undefined, 'before-attempt', 'study', 'grade', 'review']) {
    let reads = 0;
    assert.deepEqual(partnerHints(origin, mode), []);
    assert.equal(
      await readPair('street', { origin, mode, loadArticle: () => reads++, eligible: () => true }),
      null,
    );
    assert.equal(reads, 0);
  }
  const opts = { mode: 'explore', origin, loadArticle: read, eligible: () => true };
  for (const patch of [
    { eligible: () => false },
    { eligible: () => Promise.resolve(true) },
    { origin: { ...origin, count: 2 } },
    { eligible: null },
    { signal: { aborted: true } },
    {
      loadArticle: async () => {
        throw Error('offline');
      },
    },
    { loadArticle: () => ({}) },
  ])
    assert.equal(await readPair('street', { ...opts, ...patch }), null);
  for (const stale of ['bunki-graded-n3-town', 'bunki-read-n2-kobe-jain']) {
    const loadArticle = (x) => {
      const art = read(x);
      if (x === stale) art.tokens[x === id ? 63 : 375].r = 'がい';
      return art;
    };
    assert.equal(await readPair('street', { ...opts, loadArticle }), null);
  }
  let live = true;
  assert.equal(
    await readPair('street', {
      ...opts,
      eligible: () => live,
      loadArticle: async (id) => {
        live = false;
        return read(id);
      },
    }),
    null,
  );
});
test('the same sign, place, street and exact operation are not collapsed', async () => {
  const kobe = 'bunki-read-n2-kobe-jain',
    origin = makeOccurrence(read(kobe), 375);
  assert.deepEqual(
    partnerHints(origin, 'explore').map((p) => p.key),
    ['street', 'kitano'],
  );
  assert.equal(
    (await readPair('kitano', { origin, loadArticle: read, eligible: () => true, mode: 'explore' }))
      .target.reading,
    'がい',
  );
  assert.equal(
    (await readPair('street', { origin, loadArticle: read, eligible: () => true, mode: 'explore' }))
      .target.reading,
    'まち',
  );
  const ops = 'bunki-read-n2-japan-us-chip-fab';
  assert.equal(
    (
      await readPair('operate', {
        origin: makeOccurrence(read(ops), 245),
        loadArticle: read,
        eligible: () => true,
        mode: 'explore',
      })
    ).target.index,
    165,
  );
});

test('authored units such as 聞かれた start at the selected token and have an exact reading in either direction', async () => {
  let checked = 0;
  for (const [key, a, b] of pairs) {
    const get = ([id, index]) =>
      readPair(key, {
        origin: makeOccurrence(read(id), index),
        mode: 'explore',
        eligible: () => true,
        loadArticle: read,
      });
    const forward = await get(a),
      reverse = await get(b);
    assert.deepEqual(reverse.phrases, [...forward.phrases].reverse());
    for (const [side, anchor] of [forward.origin, forward.target].entries()) {
      const phrase = forward.phrases[side];
      if (!phrase) continue;
      assert.ok(
        phrase.startsWith(anchor.surface) && anchor.quote.startsWith(phrase, anchor.offset),
        key,
      );
      const { tokens } = read(anchor.passage);
      let spelling = '',
        kana = '';
      for (let i = anchor.index; spelling.length < phrase.length; i++) {
        spelling += tokens[i].s;
        assert.match(tokens[i].r, /^[ぁ-ゖー]+$/u, key);
        kana += tokens[i].r;
      }
      assert.equal(spelling, phrase);
      if (phrase === '聞かれた') assert.equal(kana, 'きかれた');
      if (phrase === '参拝客') assert.equal(kana, 'さんぱいきゃく');
      checked++;
    }
  }
  assert.equal(checked, 37);
});

test('the clue identifies both speakers in the actual question, then switches their roles', async () => {
  const pair = await readPair('asked', {
    origin: makeOccurrence(read('bunki-graded-n4-market'), 121),
    mode: 'explore',
    eligible: () => true,
    loadArticle: read,
  });
  assert.equal(pair.target.quote, '友達に「信じているの？」と聞かれた。');
  assert.match(pair.title[0], /友達に聞かれた.+？$/);
  assert.match(pair.note[0], /「信じているの？」.*友達に聞いた/);
  assert.match(
    pair.note[1],
    /My friend asked me.*Do you believe in it.*友達に聞いた.*I asked my friend/,
  );
});
