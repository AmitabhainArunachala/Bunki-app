// Exercise real anchored family float and release with measured phase, visibility and interruption controls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source = readFileSync('prototypes/corridor/sky/star7/sky-world.js', 'utf8');
const between = (a, b) => {
  const i = source.indexOf(a),
    j = source.indexOf(b, i + a.length);
  assert(i >= 0 && j > i && source.lastIndexOf(a) === i, 'source seam moved: ' + a);
  return source.slice(i, j);
};
const selected = [
  between('    const handOpen = () =>', '    /** Where a place on the wall'),
  between('    const familyAmplitude7 =', "    /** A family's float in the frame"),
  between('    function handDrop()', '    /** A drag has let go at rest.'),
  between('    function setDownZoom7()', '    /* (star7) THE PINCH KEEPS ITS MOMENTUM.'),
  between('    const zIn = { p: false, t: 0 };', '    const ZOOM_REST ='),
].join('\n');
const TAU = 2 * Math.PI;
const close = (a, b, e = 1e-8) => assert(Math.abs(a - b) <= e, a + ' differs from ' + b);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function fixture() {
  const S = { t: 19, reduced: false },
    W = { lens: 'star' },
    pinch = { ids: new Set() };
  const family = (i) => ({
    i,
    vis: true,
    ok: true,
    ab: 110,
    fx: 0,
    fy: 0,
    w1: TAU / 25,
    w2: TAU / 27,
    p1: (-S.t * TAU) / 25,
    p2: Math.PI / 2 - (S.t * TAU) / 27,
  });
  const [c, d] = [family(0), family(1)];
  const star = {
    ok: true,
    kk: 1,
    fzTo: 0,
    fzS: 0,
    fly: null,
    con: [0, 1],
    cons: [c, d],
    sel: -1,
    con1: 0,
    on: [1, 1],
    hold0: 0,
    hold1: 0,
    word: -1,
    wv: null,
    ank: null,
    ph: [0.82, 0.91, 0.1, 0.3],
  };
  const hand = {},
    clock = { now: () => 1000 };
  const take = (extras = {}) =>
    Object.assign(hand, {
      anc: { k: 0 },
      kind: 'zoom',
      s0: 1,
      zt: 0.18,
      dz: 0.18,
      glass: false,
      finishGlass: false,
      zh: [
        [970, 0.06],
        [985, 0.06],
        [1000, 0.06],
      ],
      zc: 0,
      zcDone: true,
      zp: true,
      zb: 0,
      zq: [],
      byCoast: false,
      ...extras,
    });
  take();
  const fn = runInNewContext(
    selected + '\n;({famFloat,starFloat,zoomDown,zoomVel,zoomCoast,handDrop,setDownZoom7})',
    { W, S, star, pinch, hand, performance: clock, lerp: (a, b, t) => a + (b - a) * t },
    { timeout: 500, contextCodeGeneration: { strings: false, wasm: false } },
  );
  const draw = (at, which = c) => {
    S.t = at;
    fn.famFloat(which, S.reduced ? 0 : at, star.con1);
    return [which.fx, which.fy];
  };
  const xy = (at, fig = true) => {
    draw(at);
    const value = [];
    fn.starFloat(0, c, fig, 70, 0, S.reduced ? 0 : at, value);
    return value;
  };
  return { S, W, star, hand, c, d, fn, take, draw, xy };
}
test('sparse arrival is not a flick; a genuinely fast delivery still coasts before release', () => {
  for (const [times, delta] of [
    [[0, 66.5, 116.4, 166.5, 214.9, 282.4], 0.0625],
    [[0, 66.7, 133.4, 200, 266.6, 333.3], 0.031],
  ]) {
    const { fn, take, hand, c } = fixture();
    take({ zcDone: false, zh: times.map((t) => [1000 + t - times.at(-1), delta]) });
    // Even retaining the entire observed set cannot invent a <=42 ms terminal pair.
    assert.equal(fn.zoomVel(), 0);
    fn.zoomDown(false, true);
    assert.equal(hand.zc, 0);
    assert.equal(hand.anc, null);
    assert(c.rest7);
  }
  const { fn, take, hand, c } = fixture();
  take({ zcDone: false });
  assert(fn.zoomVel() > 1.5);
  fn.zoomDown(false, true);
  assert(hand.zc > 0.08);
  assert.equal(hand.anc.k, 0);
  assert(!c.rest7);
  const from = hand.zt;
  for (let i = 0; i < 120 && hand.zc > 0; i++) fn.zoomCoast(1 / 60);
  assert.equal(hand.zc, 0);
  assert(hand.zt > from);
  fn.zoomDown(false, true);
  assert(c.rest7);
  assert.equal(hand.anc, null);
});
test('no release on cancellation, pointer re-aim, lost glyph, reduced motion, flight or selection', () => {
  for (const mode of [
    'cancel',
    'retarget',
    'empty',
    'wall',
    'hidden',
    'no-step',
    'reduced',
    'selected',
    'flight',
    'other-lens',
    'unresolved',
  ]) {
    const { fn, star, c, hand, S, W } = fixture();
    if (mode === 'empty') hand.anc = { ci: 0 };
    if (mode === 'wall') hand.anc = { w: [1, 0, 1] };
    if (mode === 'hidden') star.on[0] = 0;
    if (mode === 'no-step') hand.zh = [];
    if (mode === 'reduced') S.reduced = true;
    if (mode === 'selected') star.sel = 0;
    if (mode === 'flight') star.fly = {};
    if (mode === 'other-lens') W.lens = 'word';
    if (mode === 'unresolved') hand.s0 = 0;
    fn.zoomDown(mode === 'cancel', mode !== 'retarget');
    assert(!c.rest7, mode);
    assert.equal(hand.anc, null, mode);
  }
});
test('neither early release nor coast on the last coalesced glass step', () => {
  const { fn, take, hand, c } = fixture();
  take({ glass: true, zcDone: false, zq: [[0.03, 0.015, 0]] });
  fn.zoomDown(false);
  assert(hand.finishGlass);
  assert.equal(hand.zq[0][1], 0);
  assert.equal(hand.anc.k, 0);
  assert(!c.rest7);
  assert.equal(hand.zc, 0);
  // A failed solve takes the existing hard drop. A successful solve alone may set down.
  fn.handDrop();
  assert(!c.rest7);
  assert(!hand.finishGlass);
  take({ glass: true });
  fn.zoomDown(false);
  assert(c.rest7);
  assert.equal(hand.anc, null);
});
test('native oscillator, flight depth and unselected family remain live across a release', () => {
  const { fn, star, c, d, draw, xy, S } = fixture(),
    now = S.t,
    old = xy(now),
    background = draw(now, d);
  fn.zoomDown(false, true);
  assert(dist(xy(now), old) < 1e-9);
  const live = xy(now + 2.35);
  assert(dist(live, old) < 6);
  assert(dist(live, old) > 0.01);
  assert(dist(draw(now + 2.35, d), background) > 6, 'negative control must move visibly');
  // Both the family and its smaller field members retain their different depth.
  const near = xy(now + 2.35),
    far = xy(now + 2.35, false);
  close(near[0] - far[0], 0.38 * c.fx);
  close(near[1] - far[1], 0.38 * c.fy);
  const before = draw(now + 2.35);
  c.ab = 25;
  const after = draw(now + 2.35);
  close(after[0], (before[0] * (4.1 + 0.119 * 25)) / 16);
  star.sel = 0;
  star.hold1 = 1;
  assert(draw(now + 2.4).every((v) => v === 0));
  star.sel = -1;
  star.hold1 = 0;
  S.reduced = true;
  const reduced = xy(now + 2.5);
  assert(reduced.every((v) => v === 0));
  assert(!c.rest7);
});
test('absolute time, immediate reversal and repeated set-down converge without phase debt', () => {
  const { fn, S, c, xy, take, draw } = fixture();
  let time = S.t;
  for (let i = 0; i < 40; i++) {
    time += 0.34;
    take({
      zt: i % 2 ? 0.21 : -0.21,
      zh: [
        [960, 0.12],
        [980, -0.04],
        [1000, -0.03],
      ],
    });
    const before = xy(time);
    fn.zoomDown(false, true);
    close(dist(before, xy(time)), 0);
    assert.equal(c.rest7.at, time);
  }
  const early = xy(time + 1.95);
  for (let i = 0; i < 120; i++) close(dist(xy(time + 1.95), early), 0);
  const end = draw(time + 12.5);
  close(end[0], 16 * Math.sin((time + 12.5) * c.w1 + c.p1));
  close(end[1], 12.8 * Math.cos((time + 12.5) * c.w2 + c.p2));
  assert(!c.rest7);
  close(dist(end, draw(time + 12.501)), 0, 0.006);
});
test('sweep family phase, depth, role and 30/60/120 Hz against a release after a previous release', () => {
  const { fn, c, take, xy, S } = fixture();
  let t = S.t,
    maximum = 0;
  for (const hz of [30, 60, 120])
    for (const depth of [6, 66, 126])
      for (let i = 0; i < 12; i++)
        for (const fig of [true, false]) {
          c.ab = depth;
          c.w1 = TAU / 25;
          c.w2 = TAU / 25;
          c.p1 = (i * TAU) / 12 - c.w1 * t;
          c.p2 = Math.PI / 2 - c.p1;
          // Adversarial but physically bounded prior displacement. Never used to make a browser claim.
          c.rest7 = { at: t - 0.01, x: i % 2 ? 1 : -1, y: i % 3 ? 0.8 : -0.8 };
          const start = xy(t, fig);
          take();
          fn.zoomDown(false, true);
          for (let frame = 0; frame <= hz * 3; frame++) {
            const pt = xy(t + frame / hz, fig);
            maximum = Math.max(maximum, dist(pt, start));
            assert(Number.isFinite(maximum) && maximum <= 6);
          }
          t += 4;
        }
  assert(maximum > 1);
});
