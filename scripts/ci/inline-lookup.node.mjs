/* global setImmediate */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source = readFileSync('prototypes/corridor/modules/dictionary.mjs', 'utf8');
const start = source.indexOf('function inlineWordGloss('),
  end = source.indexOf('function inlineTokenGloss(', start);
assert(start > 0 && end > start);
const original = 'medium',
  waits = () => new Promise((r) => setImmediate(r));
function walk(expected, opts = {}) {
  let resolve,
    reject,
    granted = !!opts.settled,
    attached = null;
  const wait = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  wait.catch(() => {});
  const token = { s: '中', b: '中', r: 'ちゅう' },
    door = { ...token, seq: '1620400' };
  const anchor = { isConnected: true, contains: (line) => line === attached && line.isConnected };
  const observed = [],
    calls = [];
  const paint = (line, text, loading = false) => {
    line.text = text;
    line.pending = loading;
    observed.push(text);
  };
  const plain = (text = '', loading = false) => {
    const line = { isConnected: false };
    paint(line, text, loading);
    return line;
  };
  const fixture = {
    inlineGlossLine: plain,
    setGlossLine: paint,
    seatGlossRow: (a, l) => {
      assert.equal(a, anchor);
      attached = l;
      l.isConnected = true;
      return () => {
        l.isConnected = false;
        attached = null;
      };
    },
    seatInlineGloss: (l) => assert.ok(anchor.contains(l)),
    ensureSense: (t, d) => {
      assert.equal(t, token);
      assert.equal(d, door);
      calls.push('ensure');
      return wait;
    },
    senseChoice: (t, d) => {
      assert.equal(t, token);
      assert.equal(d, door);
      return granted
        ? { seq: '1620400', k: expected === 'during' ? 2 : 3, glosses: [expected] }
        : { need: { forms: [], shards: [] } };
    },
    japaneseLookupRecord: (text, context) => {
      assert.equal(text, '中');
      assert.equal(context.reading, token.r);
      assert.equal(context.pos, '接尾辞');
      return { m: context.sense?.glosses ?? [original] };
    },
    boxLeadGloss: (r) => r.m[0],
    SENSE_GAVE_UP: new WeakSet(),
  };
  const pending = opts.noEntry ? undefined : { token, doorOf: () => door, ready: granted };
  const show = runInNewContext(source.slice(start, end) + '\ninlineWordGloss', fixture);
  const close = show(anchor, original, pending, '中', { reading: token.r, pos: '接尾辞' });
  const line = attached;
  return {
    close,
    line,
    observed,
    calls,
    arrive: () => {
      granted = true;
      resolve();
    },
    miss: () => reject(new Error('unavailable')),
  };
}
for (const [source, expected] of [
  ['wikinews:1403 #13', 'currently'],
  ['mhlw:stf-newpage_76152 #196', 'during'],
  ['mhlw #39', 'medium'],
]) {
  test(
    source + ' waits on tap two, then shows only this occurrence, without opening a card',
    async () => {
      const a = walk(expected);
      await waits();
      assert.equal(a.line.text, '');
      assert.equal(a.line.pending, true);
      assert.ok(a.observed.every((x) => x === ''));
      a.arrive();
      await waits();
      assert.equal(a.line.text, expected);
      assert.equal(a.line.pending, false);
      assert.deepEqual(a.observed.filter(Boolean), [expected]);
    },
  );
}
test('late answer never resurrects the old inline gloss', async () => {
  const old = walk('currently');
  old.close();
  const here = walk('during');
  old.arrive();
  await waits();
  assert.deepEqual(old.observed.filter(Boolean), []);
  assert.equal(here.line.text, '');
  here.arrive();
  await waits();
  assert.equal(here.line.text, 'during');
});
test('ordinary particle and non-Reader call sites retain their immediate gloss and cleanup', async () => {
  const a = walk(original, { noEntry: true });
  assert.equal(a.line.text, original);
  assert.equal(a.calls.length, 0);
  a.close();
  assert.equal(a.line.isConnected, false);
});
test('definitive lookup failure clears waiting and leaves existing word fallback', async () => {
  const a = walk('currently');
  await waits();
  assert.equal(a.line.text, '');
  a.miss();
  await waits();
  assert.equal(a.line.pending, false);
  assert.equal(a.line.text, original);
});
test('resolved between dispatch and paint never flashes fallback', async () => {
  const a = walk('currently', { settled: true });
  a.arrive();
  await waits();
  assert.equal(a.line.text, 'currently');
  assert.ok(!a.observed.includes(original));
});
