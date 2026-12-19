// Draft location scripts/ci/sky-fast-turn.node.mjs. Read the real module seams.
// This checks motion arithmetic. A browser must still prove identity and drawn geometry.
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(
  new URL('../../prototypes/corridor/sky/star7/sky-world.js', import.meta.url),
  'utf8',
);
function section(left, right) {
  const a = source.indexOf(left),
    b = source.indexOf(right, a + left.length);
  assert.ok(a >= 0 && b > a && source.lastIndexOf(left) === a, 'Check source boundary ' + left);
  return source.slice(a, b);
}
const code = [
  section('    function handDrop()', '    /** A drag among the stars:'),
  section('    const handGap = (key)', '    function handScale('),
  section('    const zIn = { p: false, t: 0 };', '    const ZOOM_REST ='),
  section('    function starZoom(', 'if (dz > 0 && star.fzTo') + '}',
  '({starZoom,zIn,zoomVel,handFeed,zoomCoast})',
].join('\n');
const near = (a, b, tol = 1e-8) => assert.ok(Math.abs(a - b) < tol, a + ' vs ' + b);

function fixture() {
  let now = 1000;
  const hand = {},
    S = { t: 1, reduced: false },
    star = { sel: -1 };
  // Only placement and holdability are stubbed. Keep actual history, queue,
  // clock, take/drop, opposite input, coast start and each signed displacement.
  const { starZoom, zIn, zoomVel, handFeed, zoomCoast } = runInNewContext(
    code,
    {
      hand,
      S,
      star,
      NEXT: false,
      wh: {},
      vel: {},
      tgt: {},
      cam: { pitch: { x: 0, v: 0 } },
      performance: { now: () => now },
      handPick: (x) => ({ k: x < 200 ? 7 : 8 }),
      handFam: () => ({ ok: true }),
      handOpen: () => true,
      handAt: () => true,
      h4: [],
    },
    { timeout: 500, contextCodeGeneration: { strings: false, wasm: false } },
  );
  const send = (log, when, x = 150, pad = true) => {
    now = when;
    S.t = now / 1000;
    zIn.t = when;
    zIn.p = pad;
    starZoom(log, x, 275);
  };
  const feed = (ms = 17) =>
    handFeed(hand.zq, ms / 1000, (part) => {
      hand.zt += part;
    });
  const coast = (ms) => {
    now += ms;
    S.t = now / 1000;
    zoomCoast(ms / 1000);
    return hand.zt;
  };
  function stroke(delta = 0.0625, n = 6, period = 1000 / 60) {
    for (let i = 0; i < n; i++) {
      send(delta, 1000 + i * period);
      feed(period);
    }
    near(hand.zt, delta * n);
    assert.equal(hand.zq.length, 0);
    return now;
  }
  return { hand, star, S, send, feed, coast, stroke, zoomVel };
}

test('a real sign change brakes the previous stroke, including before the next paint', () => {
  for (const sign of [1, -1]) {
    const h = fixture(),
      last = h.stroke(sign * 0.0625, 5, 16);
    h.send(-sign * 0.002, last + 16);
    // The last two samples previously still voted for the old velocity.
    h.feed(8);
    near(h.hand.zt, sign * (0.3125 - 0.002));
    assert.equal(h.zoomVel(), 0);
    near(h.coast(8), sign * (0.3125 - 0.002));
    assert.equal(h.hand.zc, 0, 'old sign must not restart');
    h.send(-sign * 0.04, last + 32);
    h.feed(16);
    h.send(-sign * 0.04, last + 48);
    h.feed(16);
    const at = h.hand.zt;
    assert.ok((h.coast(16) - at) * sign < 0, 'a sustained opposite stroke can coast');
    const b = fixture();
    b.send(sign * 0.04, 1000);
    b.feed(8);
    b.send(sign * 0.04, 1032);
    b.feed(8);
    near(b.hand.zt, 0.05 * sign);
    b.send(-sign * 0.046, 1048);
    b.feed(8);
    near(b.hand.zt, 0.034 * sign);
    assert.equal(b.hand.zq.length, 0);
    b.feed(17);
    near(b.hand.zt, 0.034 * sign);
  }
});

test('coast is repaid when packets resume and a distant aim starts from its own pose', () => {
  const h = fixture(),
    last = h.stroke();
  const a = h.hand.zt;
  assert.ok(h.coast(16) > a && h.hand.zb > 0);
  h.send(0.0625, last + 32);
  h.feed(32);
  near(h.hand.zt, a + 0.0625);
  near(h.hand.zb, 0);
  h.coast(16);
  assert.ok(h.hand.zc > 0);
  h.send(-0.031, last + 64, 340);
  h.feed(32);
  assert.equal(h.hand.anc.k, 8);
  near(h.hand.zt, -0.031);
  assert.equal(h.hand.zh.length, 1);
  near(h.hand.zb, 0);
  h.coast(17);
  near(h.hand.zt, -0.031);
});

test('coast remains real and finite, with a calm illustrated neighbour by the next pickup', () => {
  for (const direction of [1, -1])
    for (const magnitude of [0.03125, 0.0625]) {
      const h = fixture();
      h.stroke(direction * magnitude);
      const release = h.hand.zt;
      for (let i = 0; i < 6; i++) h.coast(1000 / 60);
      const chosen = h.hand.zt;
      assert.ok(direction * h.hand.zc > 0.08 && direction * (chosen - release) > 0.002);
      for (const dt of [17, 18, 17]) h.coast(dt);
      assert.ok(direction * h.hand.zc > 0);
      const d = direction * (h.hand.zt - chosen);
      // A 180px radius, 52ms old point in a uniform projection, including
      // worst-case integer pointer rounding. This is not a 3D renderer test.
      assert.ok(
        d > 0 && 180 * Math.expm1(d) + Math.SQRT1_2 < 2,
        'coasting before input moved the second aim',
      );
      const step = h.hand.zt;
      for (let i = 0; i < 65; i++) h.coast(1000 / 60);
      assert.equal(h.hand.zc, 0);
      assert.ok(direction * (h.hand.zt - step) > 0);
    }
});

test('a five-step flick retains real momentum, downward speed, settling and the existing decay budget', () => {
  const h = fixture(),
    log = Math.log(1.3);
  h.stroke(log / 5, 5);
  let prev = log,
    prevSpeed = Infinity,
    a,
    b;
  for (let t = 10; t <= 1500; t += 10) {
    const z = h.coast(10);
    assert.ok(z >= prev && z - prev <= (log / 5) * 1.05);
    assert.ok(h.hand.zc >= 0 && h.hand.zc <= prevSpeed);
    prev = z;
    prevSpeed = h.hand.zc;
    if (t === 60) a = z;
    if (t === 360) b = z;
  }
  assert.ok(prev - log > 0.08 && prev - log < 1.2);
  const tau = 0.3 / Math.log((prev - a) / (prev - b));
  assert.ok(Math.abs(tau - 0.28) < 0.07, 'decay ' + tau);
  assert.equal(h.hand.zc, 0);
  near(h.coast(500), prev);
});

test('coast distance is independent of short or busy frame partitions through re-aim', () => {
  let reference;
  for (const steps of [
    Array(18).fill(1000 / 120),
    Array(9).fill(1000 / 60),
    [30, 30, 30, 30, 30],
    [11, 24, 48, 17, 50],
  ]) {
    const h = fixture();
    h.stroke();
    steps.forEach(h.coast);
    if (!reference) reference = { pos: h.hand.zt, velocity: h.hand.zc };
    near(reference.pos, h.hand.zt);
    near(reference.velocity, h.hand.zc);
  }
});

test('a glass pinch, slow deliberate motion, sparse delivery, reduced motion and notches cannot launch a glide', () => {
  for (const mode of ['glass', 'slow', 'sparse', 'reduced', 'notch', 'stale']) {
    const h = fixture();
    h.stroke(mode === 'slow' ? 0.012 : 0.0625, 6, mode === 'sparse' ? 66.7 : 1000 / 60);
    h.hand.glass = mode === 'glass';
    h.hand.zp = mode !== 'notch';
    h.S.reduced = mode === 'reduced';
    const held = h.hand.zt;
    near(h.coast(mode === 'stale' ? 91 : 17), held);
    assert.equal(h.hand.zc, 0);
  }
  const h = fixture();
  h.stroke();
  const at = h.coast(17);
  assert.ok(h.hand.zc > 0);
  h.S.reduced = true;
  near(h.coast(17), at);
  assert.equal(h.hand.zc, 0);
});
