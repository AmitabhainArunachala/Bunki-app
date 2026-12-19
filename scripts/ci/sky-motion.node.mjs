/* global AbortController */
// Test the real timing passed to the browser using only synthetic dimensions.
// A delay on the first paint should leave the journey legible at 15 Hz too.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const text = readFileSync(
  resolve(
    process.env.BUNKI_SOURCE || process.cwd(),
    'prototypes/corridor/living-world/lw-modal.mjs',
  ),
  'utf8',
);
function fixture(reduced = false) {
  const ctx = {
    AbortController,
    cur: { skyLetters: true, kanjiSpec: { strokes: [1] } },
    skyWord: { frame: {} },
    view: 'craft',
    alive: true,
    reduceMotion: { matches: reduced, addEventListener() {} },
    inInk: true,
    strokePaths: (a) => a,
    skyRegistration: () => ({ x: 15, y: 44, scale: 0.24 }),
    dialog: { addEventListener() {} },
  };
  const moves = [];
  const surface = {
    getBoundingClientRect: () => ({}),
    addEventListener() {},
    animate: (frames, options) => {
      const a = {
        frames,
        options,
        currentTime: 0,
        rate: 1,
        cancel() {
          this.cancelled = true;
        },
        play() {
          this.playing = true;
        },
        pause() {
          this.paused = true;
        },
      };
      moves.push(a);
      return a;
    },
  };
  ctx.$ = () => surface;
  ctx.opener = { isConnected: true, closest: () => surface };
  const first = text.indexOf('let travel = null;'),
    last = text.indexOf('function resizeAll()', first);
  assert.ok(first >= 0 && last > first);
  return {
    ...vm.runInNewContext(text.slice(first, last) + ';({travelWord,endTravel})', ctx),
    moves,
  };
}
function measure({ duration, easing }) {
  const [x, y, z, w] = easing
    .slice(easing.indexOf('(') + 1, -1)
    .split(',')
    .map(Number);
  assert.ok([x, y, z, w].every((n) => Number.isFinite(n) && n >= 0 && n <= 1));
  const f = (a, b, t) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3;
  return (ms) => {
    let lo = 0,
      hi = 1;
    for (let i = 0; i < 36; i++) {
      const m = (lo + hi) / 2;
      if (f(x, z, m) < ms / duration) lo = m;
      else hi = m;
    }
    return f(y, w, (hi + lo) / 2);
  };
}
test('a late first frame still shows the rising stroke before the midpoint', () => {
  const { travelWord, moves } = fixture();
  travelWord();
  const o = moves[0].options,
    p = measure(o);
  assert.ok(o.duration <= 300);
  assert.ok(p(16) > 0.01 && p(16) < 0.125, 'a gentle start with no stationary beat');
  assert.ok(p(67) < 0.46 && p(67) > 0.18, 'a missed paint does not skip the approach');
  assert.ok(p(120) > 0.55 && p(120) < 0.8, 'recognizable mid-flight');
  assert.ok(p(200) > 0.91 && p(200) < 0.98);
  for (let i = 1; i <= o.duration; i++) assert.ok(p(i) >= p(i - 1));
  assert.ok(p(o.duration) > 0.99999);
});
test('reversal reuses the same timeline and returns before the curtain closes', () => {
  for (const ms of [0, 1, 28, 62, 80, 104, 141, 167, 265, 283]) {
    const { travelWord, moves, endTravel } = fixture();
    travelWord();
    const a = moves[0];
    a.currentTime = ms;
    travelWord(true);
    assert.equal(moves.length, 1);
    assert.equal(a.currentTime, ms);
    assert.ok(!a.cancelled);
    if (ms === 0) assert.ok(a.paused);
    else {
      assert.ok(a.playing);
      assert.ok(a.playbackRate <= -1);
      assert.ok(ms / Math.abs(a.playbackRate) <= 155);
    }
    endTravel();
    assert.ok(a.cancelled);
  }
});
test('reduced motion never attempts a letter flight in either direction', () => {
  const { travelWord, moves } = fixture(true);
  travelWord();
  travelWord(true);
  assert.equal(moves.length, 0);
});
