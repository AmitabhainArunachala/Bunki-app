/* global AbortController */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildEncounterIndex } from '../build-encounter-index.mjs';
import { makeOccurrence } from '../../prototypes/corridor/modules/second-encounter.mjs';
import { readingLeaves } from '../../prototypes/corridor/modules/reading-leaves.mjs';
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
const ask = (n, i, o = {}) =>
  readingLeaves({
    origin: makeOccurrence(books[n], i),
    mode: 'explore',
    eligible: (id) => ids.includes(id),
    loadArticle: article,
    loadIndex: () => manifest,
    ...o,
  });
const at = (list, n, i) => list.some((e) => e.target.passage === ids[n] && e.target.index === i);
test('reader requests a specific comparison or a different ordinary passage, both ends retain their exact identity', async () => {
  const on = await ask(5, 63, { intent: 'compare' });
  assert.equal(on[0].key, 'street');
  assert.equal(on[0].target.index, 375);
  assert.ok(on[0].note[1].includes('Kobe'));
  assert.ok(at(on, 6, 402));
  const river = await ask(4, 97, {
    intent: 'compare',
    loadIndex: async () => {
      throw Error('offline');
    },
  });
  assert.ok(at(river, 8, 691));
  assert.equal(river[0].origin.index, 97);
  assert.equal(river[0].relation, 'usage');
  const k = await ask(6, 375, { intent: 'compare' });
  assert.ok(at(k, 6, 6));
  const o = await ask(7, 245, { intent: 'compare' });
  assert.equal(o[0].target.index, 165);
  assert.equal(o[0].origin.index, 245);
  assert.deepEqual(await ask(7, 245, { intent: 'fresh' }), []);
});
test('choose fresh reading by actual evidence, do not fabricate a sense, admit supported inflections', async () => {
  const one = await ask(0, 4, { intent: 'fresh', level: 'N5' });
  assert.ok(at(one, 1, 0) && at(one, 2, 0));
  const target = one[0].target;
  const next = await ask(0, 4, {
    intent: 'fresh',
    level: 'N5',
    getEvidence: ({ candidates }) => [
      {
        anchor: candidates.find((e) => e.passage === target.passage && e.index === target.index),
        kind: 'kept',
        at: 100,
      },
    ],
  });
  assert.notEqual(next[0].target.passage, target.passage);
  assert.equal(next.find((c) => c.target.passage === target.passage).evidence.target, 'kept');
  for (const x of next) {
    assert.ok(x.origin.index === 4);
    assert.ok(!x.note || x.key === 'station');
    assert.ok(x.sourceTitle && x.targetTitle);
  }
  const inflected = await ask(0, 71, { intent: 'fresh', level: 'N5' });
  assert.ok(at(inflected, 3, 24));
  assert.equal(inflected.find((e) => e.target.index === 24).relation, 'inflection');
  const old = await ask(0, 4, { intent: 'trace', getEvidence: () => [] });
  assert.deepEqual(old, []);
  const trace = await ask(0, 4, {
    intent: 'trace',
    getEvidence: () => [{ anchor: target, kind: 'seen', at: 200 }],
  });
  assert.equal(trace.length, 1);
  assert.equal(trace[0].target.passage, target.passage);
});
test('decline follow-ups outside reading, during stale load, on retracted eligibility and source drift', async () => {
  for (const mode of ['before-attempt', 'review', 'study', null, undefined]) {
    let count = 0;
    assert.deepEqual(
      await ask(0, 4, { mode, loadIndex: () => count++, loadArticle: () => count++ }),
      [],
    );
    assert.equal(count, 0);
  }
  let allowed = true;
  assert.deepEqual(
    await ask(0, 4, {
      eligible: () => allowed,
      getEvidence: async () => {
        allowed = false;
        return [];
      },
    }),
    [],
  );
  const c = new AbortController();
  assert.deepEqual(
    await ask(0, 4, {
      signal: c.signal,
      getEvidence: () => {
        c.abort();
        return [];
      },
    }),
    [],
  );
  assert.deepEqual(await ask(0, 4, { eligible: () => false }), []);
  assert.deepEqual(
    await ask(0, 4, {
      loadArticle: (id) => {
        let a = article(id);
        if (id === ids[0]) a.tokens[4].s = '町';
        return a;
      },
    }),
    [],
  );
  assert.deepEqual(await ask(0, 4, { intent: 'surprise' }), []);
});
