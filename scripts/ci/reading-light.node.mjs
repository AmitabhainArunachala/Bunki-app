/* global AbortSignal */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildEncounterIndex } from '../build-encounter-index.mjs';
import { makeOccurrence } from '../../prototypes/corridor/modules/second-encounter.mjs';
const ids = [
  'bunki-graded-n5-station',
  'bunki-graded-n4-bicycle',
  'bunki-graded-n4-bookshop',
  'bunki-graded-n5-kitchen',
  'bunki-graded-n3-river',
  'bunki-graded-n3-town',
  'bunki-read-n2-kobe-jain',
  'bunki-read-n2-japan-us-chip-fab',
  'bunki-essay-n2-creator-god',
  'bunki-graded-n3-nakaima-diary',
  'bunki-graded-n3-kojiki-book',
];
function article(id) {
  return JSON.parse(
    readFileSync(
      new URL('../../prototypes/corridor/data/articles/' + id + '.json', import.meta.url),
    ),
  );
}
const books = ids.map(article);
const manifest = await buildEncounterIndex({ articles: books }, article);
import {
  prepareReadingLight,
  verifyLightAnchor,
} from '../../prototypes/corridor/modules/reading-light.mjs';
const env = () => ({
  catalog: books.map((book) => {
    const rest = { ...book };
    delete rest.tokens;
    return rest;
  }),
  allowed: (id) => ids.includes(id),
  getArticle: (p) => article(p.id),
  loadIndex: () => manifest,
  mode: 'explore',
  intent: 'compare',
  current: () => true,
});
const ref = (n, i) => {
  const a = makeOccurrence(books[n], i);
  return { passage: a.passage, index: i, word: a.word, reading: a.reading };
};
test('a deliberate comparison opens the precise source, independent of an offline sidecar', async () => {
  const source = ref(5, 63);
  const rows = await prepareReadingLight({
    ...env(),
    source,
    loadIndex() {
      throw Error('offline');
    },
  });
  assert.equal(rows[0].origin.index, 63);
  assert.equal(rows[0].target.index, 375);
  assert.equal(rows[0].target.passage, ids[6]);
  const double = await prepareReadingLight({ ...env(), source: ref(7, 245) });
  assert.equal(double[0].target.index, 165);
  const kobe = await prepareReadingLight({ ...env(), source: ref(6, 6) });
  assert.ok(kobe.some((r) => r.target.index === 375));
  for (const bad of [
    { ...source, passage: ids[1] },
    { ...source, reading: 'ちょう' },
    { ...source, word: '街' },
    { ...source, index: 64 },
    { ...source, reading: '' },
    { ...source, passage: 'archive/bad' },
    { ...source, index: '63' },
  ]) {
    assert.deepEqual(await prepareReadingLight({ ...env(), source: bad }), []);
  }
  const kata = await prepareReadingLight({ ...env(), source: { ...source, reading: 'マチ' } });
  assert.equal(kata[0].key, 'street');
});
test('a full dictionary search can start only an explicit exploration with exact reading, from admitted public ink', async () => {
  const word = { word: '駅', reading: 'えき' };
  let loads = 0;
  const base = {
    ...env(),
    source: word,
    getArticle: (p) => {
      loads++;
      return article(p.id);
    },
  };
  const rows = await prepareReadingLight(base);
  assert.ok(rows.length);
  assert.ok(rows.every((r) => r.origin.word === '駅' && r.origin.reading === 'えき'));
  assert.ok(loads <= 8);
  for (const rw of [
    { ...word, reading: 'むら' },
    { ...word, passage: '' },
    { ...word, index: 4 },
    { word: '駅' },
  ])
    assert.deepEqual(await prepareReadingLight({ ...env(), source: rw }), []);
  assert.deepEqual(await prepareReadingLight({ ...base, intent: 'fresh' }), []);
});
test('never load an article or record from a non-reading context, stale epoch, denied or ambiguous catalog', async () => {
  const source = ref(0, 4);
  let hits = 0;
  for (const invalid of [
    { current: () => false },
    { current: () => 1 },
    { allowed: () => false },
    { catalog: [...books, books[0]] },
    { mode: 'review' },
    { intent: 'test' },
    { mode: 'before-attempt' },
    { signal: AbortSignal.abort() },
  ]) {
    const opts = {
      ...env(),
      source,
      loadIndex: () => hits++,
      getArticle: () => hits++,
      getEvidence: () => hits++,
      ...invalid,
    };
    assert.deepEqual(await prepareReadingLight(opts), []);
  }
  assert.equal(hits, 0);
  let ok = true;
  let seen = new Set();
  const config = {
    ...env(),
    source,
    allowed: (id) => id !== ids[1],
    current: () => ok,
    intent: 'fresh',
    getArticle: (p) => {
      assert.ok(p.id !== ids[1]);
      assert.ok(!seen.has(p.id));
      seen.add(p.id);
      return article(p.id);
    },
    getEvidence: ({ articles, candidates, eligible }) => {
      assert.equal(eligible(ids[1]), false);
      assert.ok(articles.some((a) => a.id === ids[0]));
      assert.ok(candidates.length);
      ok = false;
      return [];
    },
  };
  assert.deepEqual(await prepareReadingLight(config), []);
  assert.equal(ok, false);
});
test('revalidate on every source or listening action using current token indices, never substitute a nearby word', async () => {
  const row = makeOccurrence(books[5], 63);
  const opts = env();
  assert.deepEqual(await verifyLightAnchor(row, opts), row);
  const reflow = article(ids[5]);
  let i = reflow.tokens.findIndex((t, j) => j < 63 && t.s.length > 1 && /^[ぁ-ん]+$/u.test(t.s));
  assert.ok(i >= 0);
  const t = reflow.tokens[i];
  reflow.tokens.splice(i, 1, { s: t.s.slice(0, 1) }, { s: t.s.slice(1) });
  const repaired = await verifyLightAnchor(row, { ...opts, getArticle: () => reflow });
  assert.deepEqual(repaired, { ...row, index: 64 });
  assert.equal(await verifyLightAnchor(row, { ...opts, allowed: () => false }), null);
  assert.equal(
    await verifyLightAnchor(row, {
      ...opts,
      getArticle: (p) => {
        let a = article(p.id);
        a.tokens[63].b = '街';
        return a;
      },
    }),
    null,
  );
  assert.equal(
    await verifyLightAnchor(row, {
      ...opts,
      getArticle: (p) => {
        let a = article(p.id);
        a.source = 'private';
        return a;
      },
    }),
    null,
  );
});
