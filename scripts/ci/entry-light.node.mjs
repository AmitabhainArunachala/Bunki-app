import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = (f) =>
  readFileSync(new URL('../../prototypes/corridor/' + f, import.meta.url), 'utf8');
const mount = source('sky/mount.mjs'),
  world = source('sky/star7/sky-world.js');
function clip(source, from, to) {
  const i = source.indexOf(from),
    j = source.indexOf(to, i + from.length);
  assert.ok(i >= 0 && j > i, from);
  return source.slice(i, j);
}
function seam(engine = 'star7', location = {}) {
  const dataset = {},
    listeners = new Map(),
    status = {};
  let time;
  const window = {
    addEventListener(kind, fn, { capture, passive }) {
      assert.ok(capture && passive);
      listeners.set(kind, fn);
    },
    removeEventListener(kind, fn, capture) {
      assert.equal(capture, true);
      assert.equal(listeners.get(kind), fn);
      listeners.delete(kind);
    },
  };
  const api = runInNewContext(
    clip(mount, 'function markStarEntry()', 'const here =') + '\nmarkStarEntry(); ({settle})',
    {
      window,
      document: { documentElement: { dataset } },
      location,
      status,
      engineChoice: () => engine,
      setTimeout: (fn, ms) => {
        assert.ok(ms > 0 && ms <= 1500);
        time = fn;
        return 41;
      },
      clearTimeout: (id) => {
        assert.equal(id, 41);
        time = null;
      },
    },
  );
  return {
    dataset,
    status,
    listeners,
    settle: api.settle,
    expire: () => time?.(),
    timer: () => time,
  };
}
test('Only a bare Star7 visit borrows the transient invitation, never a deep link or another owner', () => {
  for (const args of [
    ['kyoto'],
    ['v3'],
    ['one'],
    ['star6'],
    ['star7', { search: '?read=a' }],
    ['star7', { hash: '#pending' }],
    ['star7', { search: '?sky=1&skydir=star7' }],
  ]) {
    const q = seam(...args);
    assert.equal(q.dataset.bunkiEntry, undefined);
    assert.equal(q.listeners.size, 0);
    assert.equal(q.timer(), undefined);
  }
});
test('No input trap, no permanent missing invitation, and a late mount cannot rearm it', () => {
  for (const event of [
    'pointerdown',
    'keydown',
    'wheel',
    'gave-back',
    'off',
    'stood-down',
    'mounted',
    'timeout',
  ]) {
    const q = seam();
    assert.equal(q.dataset.bunkiEntry, 'stars');
    q.settle('loading');
    assert.equal(q.dataset.bunkiEntry, 'stars');
    if (event === 'timeout') q.expire();
    else if (['pointerdown', 'keydown', 'wheel'].includes(event)) q.listeners.get(event)();
    else q.settle(event, 'fixture');
    assert.equal(q.dataset.bunkiEntry, undefined, event);
    assert.equal(q.listeners.size, 0);
    assert.equal(q.timer(), null);
    q.settle('mounted');
    assert.equal(q.status.state, 'mounted');
    assert.equal(q.dataset.bunkiEntry, undefined);
  }
});
test('An intro is an extra measured host exclusion, including when its width exceeds that of a button', () => {
  const src = clip(mount, 'clear: () => {', 'canOpen: (t) =>');
  let show = true;
  const button = {
    getClientRects: () => [1],
    getBoundingClientRect: () => ({
      left: 11,
      top: 28,
      right: 55,
      bottom: 72,
      width: 44,
      height: 44,
    }),
  };
  const notice = {
    getClientRects: () => (show ? [1] : []),
    getBoundingClientRect: () => ({
      left: 0,
      top: 76,
      right: 234,
      bottom: 120,
      width: 234,
      height: 44,
    }),
  };
  const host = { getBoundingClientRect: () => ({ left: 10, top: 18, right: 330, bottom: 675 }) };
  const document = { querySelector: (sel) => (sel.includes('.pl-intro') ? notice : button) };
  const get = (standing) =>
    Array.from(
      runInNewContext('({' + src + '}).clear()', {
        document,
        host,
        standing,
        OVER_SKY: ['#prototype-open'],
      }),
      (r) => Array.from(r),
    );
  assert.deepEqual(get('star7'), [
    [1, 10, 44, 44],
    [0, 58, 224, 44],
  ]);
  assert.deepEqual(get('kyoto'), [[1, 10, 44, 44]]);
  show = false;
  assert.deepEqual(get('star7'), [[1, 10, 44, 44]]);
});
const ink = runInNewContext(
  clip(world, 'function entryInk(', 'function drawStars(') + '\n({entryInk,entryHit})',
);
const home = () => ({ sel: -1, word: -1, fly: { arrive: true }, entryK: -1, fzS: 0, fzTo: 0 });
test('The real arrival admits ink. Never confer that privilege on a different flight or a stale hand.', () => {
  const mode = (over = {}, priority = -1, handK = undefined, dim = 0, quiet = true) =>
    ink.entryInk({ ...home(), ...over }, priority, handK, dim, quiet);
  assert.equal(mode(), 'front');
  assert.equal(mode({ fly: null }), 'front');
  for (const o of [
    { fly: {} },
    { fly: { arrive: false } },
    { fly: { arc: true } },
    { word: 0 },
    { wv: {} },
    { wvOut: {} },
    { fzS: 0.02 },
    { fzTo: 1 },
    { sel: 1 },
  ])
    assert.equal(mode(o), 'none');
  assert.equal(mode({}, -1, undefined, 0.03), 'none');
  assert.equal(mode({}, -1, undefined, 0, false), 'none');
  assert.equal(mode({ entryK: 0, fly: null }, 0, 0), 'hold');
  assert.equal(mode({ entryK: 0, sel: 0, fly: { arc: true } }, 0), 'hold');
  for (const m of [
    mode({ entryK: 0 }, 1, 1),
    mode({ entryK: 1 }, 1, 0),
    mode({ entryK: 1, wv: {} }, 1, 1),
    mode({ entryK: 1 }, 1, 1, 0, false),
    mode({ entryK: -1 }, 1, 1),
    mode({ entryK: 1 }, 1),
  ])
    assert.equal(m, 'none');
});
test('Only painted text, never a blank atlas or dim retreat, earns an early hit', () => {
  const hit = ink.entryHit;
  assert.equal(hit(0.55, 18, false, true, 0.55), true);
  for (const p of [
    [1, 48, false, true, 0],
    [1, 48, false, true, 0.54],
    [0.54, 48, false, true, 1],
    [1, 17.9, false, true, 1],
    [1, 41, true, true, 1],
    [1, 48, false, true, NaN],
  ])
    assert.equal(hit(...p), false);
});
test('Attempt at most one type cut, at real projected size, after clearance. No allocation means no ink.', () => {
  const slice = clip(world, 'const early = !attempted && fig', 'st.on[k] = on ? 1 : 0;');
  function frame(over = {}) {
    let cuts = 0;
    const ctx = {
      k: 1,
      priority: -1,
      mode: 'front',
      attempted: false,
      fig: true,
      c: { i: 2, lit: { x: 1 } },
      cs: 29,
      frontCi: 2,
      opening: true,
      isSel: false,
      SA: { done: false },
      clearAt: () => true,
      ygFree: () => 1,
      root: false,
      X: 84,
      Y: 140,
      half: 17,
      m: 0.9,
      fall: 1,
      hullOn: false,
      farK: 1,
      sel: -1,
      flyHide: false,
      isAnk: false,
      mate: false,
      st: { ownK: [0, 0], on: [0, 0] },
      smooth: () => 1,
      WR_ON: 0.42,
      WR_OFF: 0.38,
      spriteFor: () => {
        cuts++;
        return {};
      },
      D: { kanji: [[], ['空']] },
      d: 2,
      CUT_MAX: 190,
      radMarks: () => null,
      ...over,
    };
    const q = runInNewContext(slice + '({on,leadReady,attempted})', ctx);
    return [q.on, q.leadReady, q.attempted, cuts];
  }
  assert.deepEqual(frame(), [true, true, true, 1]);
  for (const over of [
    { cs: 27.95 },
    { fig: false },
    { c: { i: 3, lit: { x: 1 } } },
    { clearAt: () => false },
    { ygFree: () => 0 },
    { farK: 0 },
    { fall: 0.1 },
    { attempted: true },
    { opening: false },
    { mode: 'hold', opening: false, priority: 0 },
  ])
    assert.deepEqual(frame(over), [false, false, !!over.attempted, 0]);
  assert.deepEqual(frame({ spriteFor: () => null }), [false, false, true, 0]);
  assert.deepEqual(frame({ SA: { done: true } }), [true, true, true, 0]);
  assert.deepEqual(frame({ mode: 'hold', opening: false, priority: 1, root: true }), [
    true,
    true,
    true,
    1,
  ]);
});
