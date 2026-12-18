// Exercise the public geometry and drawing commands with synthetic shelves.
// This suite never creates a browser, an image, a real canvas or a learner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paintValley, regionTitles, valleyView } from '../sky/star7/valley.mjs';

const tau = Math.PI * 2;
const frames = [
  [320, 568, 56], [375, 667, 56], [390, 844, 90], [428, 926, 0], [768, 1024, 64],
  [568, 320, 56], [667, 375, 56], [844, 390, 56], [932, 430, 90], [1366, 768, 52],
  [620, 556, 56], [619, 566, 56], [620, 567, 56], [1024, 768, 64], [2560, 1440, 72],
];

// Mirror the numeric box written to a pin by night-chart.drawSeat. Looking
// only at centres or uniform 44px squares would miss a named button's foot.
function bounds(p, ja) {
  const quarter = v => Math.round(v * 4) / 4;
  const height = p.showNames && (ja || p.width >= 82) ? 66 : 44;
  const x = quarter(p.x - p.width / 2), y = quarter(p.y - height / 2);
  return { i: p.i, x, y, right: x + Math.round(p.width), bottom: y + height };
}

function checkTargets(view, where) {
  assert.equal(view.points.length, 8, where);
  const boxes = [];
  for (const [i, p] of view.points.entries()) {
    assert.equal(p.i, i);
    assert.ok([p.x, p.y, p.width, p.label, p.z, p.k, p.depth].every(Number.isFinite), where);
    assert.ok(p.label >= 28 && p.k > 0 && p.z > 0 && p.depth >= 0 && p.depth <= 1, where);
    assert.ok(Math.abs(p.k * p.z - view.focal) < 1e-7, where);
    boxes.push(bounds(p, true));
  }
  for (const pins of [boxes, view.points.map(p => bounds(p, false))]) {
    for (const a of pins) {
      assert.ok(a.right - a.x >= 44 && a.bottom - a.y >= 44, where);
      assert.ok(a.x >= 56 && a.right <= view.w - 66, 'keep both rails clear ' + where);
      if (a.x < 0 || a.y < 0 || a.right > view.w || a.bottom > view.floor) {
        assert.fail(`${where}, target ${JSON.stringify(a)}, visible floor ${view.floor}`);
      }
      for (const b of pins) if (b.i < a.i && a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom) {
        assert.fail(`${where}, targets overlap ${JSON.stringify([a, b])}`);
      }
    }
  }
}

test('eight real destinations keep their rounded named and unnamed touch boxes clear through a full turn', () => {
  assert.equal(regionTitles.length, 8);
  const layouts = new Set();
  for (const dims of frames) for (const trail of [false, true]) {
    for (let n = -32; n <= 32; n++) {
      const where = `${dims} step ${n}/64 trail=${trail}`;
      const view = valleyView(...dims, tau * n / 64, false, trail);
      assert.ok(view, where);
      assert.equal(view.floor, dims[1] - dims[2]);
      checkTargets(view, where);
      layouts.add(view.tall ? 'tall' : view.flat ? 'flat' : 'stepped');
    }
  }
  assert.deepEqual(layouts, new Set(['tall', 'flat', 'stepped']));
});

test('narrowest usable short windows never expose overlapping edge targets', () => {
  for (const width of [252, 260, 280, 300, 310, 319, 320, 345, 346, 347]) {
    for (const height of [294, 366, 487, 488, 500, 517, 518]) for (const trail of [false, true]) {
      for (let step = 0; step < 32; step++) {
        const view = valleyView(width, height, 56, step * tau / 32, false, trail);
        const where = `${width}×${height}, foot=56, step ${step}/32, trail=${trail}`;
        assert.ok(view, where);
        checkTargets(view, where);
      }
    }
  }
});

test('reduced motion fixes all bearings and the ordinary projection closes continuously at one turn', () => {
  for (const dims of frames) {
    const still = valleyView(...dims, 0, true);
    for (const az of [-Math.PI, -.7, .6, Math.PI / 2, 3 * tau]) {
      assert.deepEqual(valleyView(...dims, az, true), still);
    }
    const a = valleyView(...dims, .35), b = valleyView(...dims, .35 + tau);
    const c = valleyView(...dims, -.35);
    assert.ok(c.points.some((p, i) => Math.abs(p.x - a.points[i].x) > .25));
    for (const [i, p] of a.points.entries()) {
      assert.ok(Math.hypot(p.x - b.points[i].x, p.y - b.points[i].y) < 1e-7);
    }
  }
});

function immutable(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(immutable);
    Object.freeze(value);
  }
  return value;
}

function shelves(visited = false) {
  return Array.from({ length: 8 }, (_, i) => ({
    i, items: Array.from({ length: i + 1 }, (_, n) => ({ ci: 10 * i + n, seen: visited && i === 3 && n === 2 })),
  }));
}

// Accept numeric drawing commands only. Record the lamps and gradients,
// never a pixel buffer. Invalid browser inputs (e.g. NaN) must be visible.
function recorder() {
  const lights = [], paints = new Set();
  let segments = 0, circles = 0, transform, resizes = 0, width, height, alpha;
  const finite = (...a) => { if (!a.every(Number.isFinite)) assert.fail('non-finite drawing command ' + a); };
  const pigment = c => {
    assert.ok(typeof c === 'string' && c.length && !/NaN|Infinity|undefined/.test(c));
    paints.add(c);
  };
  const gradient = {
    addColorStop(t, c) { assert.ok(t >= 0 && t <= 1); pigment(c); },
  };
  const ctx = {
    setTransform(...a) { finite(...a); transform = a; },
    set globalAlpha(a) { assert.ok(a >= 0 && a <= 1); alpha = a; },
    set fillStyle(c) { if (c !== gradient) pigment(c); },
    set strokeStyle(c) { if (c !== gradient) pigment(c); },
    set lineWidth(w) { assert.ok(w > 0 && Number.isFinite(w)); },
    createLinearGradient(x, y, u, v) { finite(x, y, u, v); return gradient; },
    createRadialGradient(...a) {
      finite(...a); assert.ok(a[2] >= 0 && a[5] > 0);
      lights.push(a);
      return gradient;
    },
    beginPath() {}, closePath() {}, fill() {}, stroke() {},
    fillRect(x, y, w, h) { finite(x, y, w, h); },
    arc(x, y, r, a, b) { finite(x, y, r, a, b); assert.ok(r > 0); circles++; },
    moveTo(x, y) { finite(x, y); },
    lineTo(x, y) { finite(x, y); segments++; },
  };
  const canvas = {
    getContext(kind) { assert.equal(kind, '2d'); return ctx; },
    get width() { return width; }, set width(n) { resizes++; width = n; },
    get height() { return height; }, set height(n) { resizes++; height = n; },
  };
  return { canvas, lights, paints, stats: () => ({ transform, alpha, segments, circles, resizes }) };
}

test('paint uses the projected centres, distinct day and night inks and a bounded reusable backing store', () => {
  for (const dims of [[390, 844, 90], [844, 390, 56], [2560, 1440, 72]]) {
    for (const phase of [-Math.PI / 2, 0, Math.PI / 2]) {
      const view = immutable(valleyView(...dims, phase));
      const palettes = [];
      for (const light of [false, true]) {
        const options = immutable({ dpr: 3, light, groups: shelves(true), active: 5, origin: 2 });
        const originals = structuredClone({ view, options });
        const { canvas, lights, paints, stats } = recorder();
        assert.equal(paintValley(canvas, view, options), true);
        const { w, h } = view;
        const ratio = Math.min(2, Math.sqrt(3500000 / (w * h)));
        assert.equal(canvas.width, Math.round(w * ratio)); assert.equal(canvas.height, Math.round(h * ratio));
        assert.deepEqual(stats().transform, [canvas.width / w, 0, 0, canvas.height / h, 0, 0]);
        assert.equal(stats().alpha, 1);
        assert.ok(stats().segments > 0 && stats().circles > 0);
        for (const p of view.points) {
          assert.ok(lights.some(([x, y]) => x === p.x && y === p.y), 'no landing at target ' + p.i);
        }
        const first = lights.slice();
        assert.equal(paintValley(canvas, view, options), true);
        assert.equal(stats().resizes, 2);
        assert.deepEqual(lights.slice(first.length), first);
        assert.deepEqual({ view, options }, originals);
        palettes.push(paints);
      }
      assert.notDeepEqual(...palettes);
    }
  }
});

test('a change of level removes exactly the absent families while the remaining lights hold their places', () => {
  const all = shelves(true);
  const kept = all.map(g => ({...g,items:g.items.filter(({ci}) => ci%2 === 0)}));
  const count = groups => groups.reduce((n,g) => n+g.items.length,0);
  for (const dims of [[320,568,168],[390,844,120],[930,420,90],[1440,960,94]]) {
    const view = immutable(valleyView(...dims, .72));
    const draw = (groups, focus=-1) => {
      const receipt = recorder();
      const state = structuredClone(view);
      if (focus >= 0) state.points[focus].label = 38;
      assert.ok(paintValley(receipt.canvas, immutable(state), {dpr:2,groups}));
      return receipt;
    };
    const base=draw(all), pinned=draw(all,3), filtered=draw(kept);
    assert.deepEqual(pinned.lights,base.lights);
    assert.equal(base.stats().circles,count(all));
    assert.equal(filtered.stats().circles,count(kept));
    const original = new Set(base.lights.map(t => t.join()));
    for(const lamp of filtered.lights)assert.ok(original.has(lamp.join()));
    // Exhausting the region removes its dust and lights. The native
    // chart still carries the region and its empty state.
    const empty=draw([]);
    assert.equal(empty.stats().circles,0);
    assert.equal(empty.lights.length,view.points.length);
  }
});

test('one actual family visit lights one extra window while keeping every address fixed', () => {
  const view = immutable(valleyView(390, 844, 56, .27));
  const count = visited => {
    const r = recorder();
    assert.equal(paintValley(r.canvas, view, immutable({
      dpr: 1, light: false, groups: shelves(visited), active: 7, origin: 1,
    })), true);
    return r.lights.length;
  };
  assert.equal(count(true) - count(false), 1);
});

test('active and origin lights follow distinct landing sites even when the sky is still', () => {
  for (const light of [false, true]) {
    const lights = (bearing, active, origin) => {
      const r = recorder(), view = immutable(valleyView(844, 390, 56, bearing, true, true));
      assert.equal(paintValley(r.canvas, view, immutable({ dpr: 1.25, light, groups: [], active, origin })), true);
      return r.lights;
    };
    const base = lights(0), one = lights(0, 0), two = lights(0, 0, 7);
    assert.equal(one.length, base.length + 1);
    assert.equal(two.length, one.length + 1);
    assert.deepEqual(lights(.93, 0, 0), one);
    assert.deepEqual(lights(-2.17, 0, 7), two);
    assert.notDeepEqual(lights(0, 2, 4), two);
  }
});

test('unusable geometry and missing drawing surfaces decline without touching the caller', () => {
  for (const args of [[251, 800, 0, 0], [390, 293, 56, 0], [390, 844, 0, NaN], [Infinity, 844, 0, 1]]) {
    assert.equal(valleyView(...args), null);
  }
  const view = immutable(valleyView(390, 844, 56, 0));
  for (const canvas of [null, {}, { getContext: () => null }, { getContext: () => ({}) }]) {
    assert.equal(paintValley(canvas, view, {}), false);
  }
  const { canvas, stats } = recorder();
  assert.equal(paintValley(canvas, null, {}), false);
  assert.equal(stats().resizes, 0);
});
