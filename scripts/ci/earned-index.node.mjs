import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const src = readFileSync(
  new URL('../../prototypes/corridor/modules/learner.mjs', import.meta.url),
  'utf8',
);
const start = src.indexOf('function meDeckWords(');
assert.ok(start > 0);
const fragment = src.slice(start, src.indexOf('\n}', start) + 2);
test('failed and malformed deck labels can retry, coalesce and remain read-only', async () => {
  for (const malformed of [true, false]) {
    const meDeckIndex = new Map();
    const deck = {
      words: [{ id: 'n', term: '確認', reading: 'かくにん', cards: [{ id: 'n-1' }] }],
    };
    let calls = 0;
    const fetch = async () => {
      calls++;
      if (calls === 1 && !malformed) throw Error('offline');
      return { ok: true, json: async () => (calls === 1 ? { words: {} } : deck) };
    };
    const read = vm.runInNewContext('(' + fragment + ')', {
      URL,
      window: {},
      document: { baseURI: 'https://example.invalid/' },
      meDeckIndex,
      fetch,
    });
    const request = () =>
      new Promise((resolve) => {
        const ready = read('n1', resolve);
        if (ready) resolve(ready);
      });
    assert.deepEqual(await Promise.all([request(), request()]), [null, null]);
    assert.equal(calls, 1);
    const [a, b] = await Promise.all([request(), request()]);
    assert.equal(calls, 2);
    assert.equal(a, b);
    assert.equal(a.cards.get('n-1').term, '確認');
    assert.equal(await request(), a);
    assert.equal(calls, 2);
  }
});
