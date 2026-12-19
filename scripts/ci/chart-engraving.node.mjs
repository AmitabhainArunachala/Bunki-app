import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engrave } from '../../prototypes/corridor/sky/star7/chart-engraving.mjs';
const pins = Object.freeze(
  Array.from({ length: 8 }, (_, i) => {
    const t = (i * Math.PI) / 4,
      x = Math.cos(t),
      y = Math.sin(t);
    return Object.freeze({
      i,
      x: 195 + 126 * x,
      y: 400 + 126 * y,
      toX: 195 + 84 * x,
      toY: 390 + 78 * y,
    });
  }),
);
const seat = Object.freeze({ cx: 195, cy: 400, radius: 126, pins });
function probe(choose = -1, visit = -1, light = false, dpr = 2) {
  let log = [],
    depth = 0;
  const ctx = new Proxy(
    {},
    {
      get(o, k) {
        if (k in o) return o[k];
        return (...a) => {
          for (const n of a) if (typeof n === 'number') assert.ok(Number.isFinite(n));
          if (k === 'save') depth++;
          if (k === 'restore') assert.ok(--depth >= 0);
          log.push([k, ...a]);
          if (/Gradient/.test(k))
            return Object.defineProperty({ kind: k, at: log.length }, 'addColorStop', {
              value: (i, s) => {
                assert.ok(i >= 0 && i <= 1);
                log.push(['stop', i, s]);
              },
            });
        };
      },
      set(o, k, v) {
        log.push([k, v]);
        o[k] = v;
        return true;
      },
    },
  );
  const canvas = {
    width: 0,
    height: 0,
    getContext(type) {
      assert.equal(type, '2d');
      return ctx;
    },
  };
  const opt = {
    w: 390,
    h: 844,
    dpr,
    selected: choose,
    seen: pins.map((p) => p.i === visit),
    light,
  };
  engrave(canvas, seat, opt);
  assert.equal(depth, 0);
  assert.equal(canvas.width, 390 * Math.min(dpr, 2));
  assert.equal(canvas.height, 844 * Math.min(dpr, 2));
  assert.ok(log.length < 1750);
  for (const p of pins)
    assert.ok(
      log.some(
        ([method, x, y]) =>
          ['moveTo', 'lineTo', 'arc'].includes(method) && Math.hypot(p.toX - x, p.toY - y) < 0.02,
      ),
      'true anchor ' + p.i,
    );
  return log;
}
test('Anchors point at actual regions. Palette, focus and visits are independent', () => {
  const base = probe();
  assert.deepEqual(base, probe());
  assert.notDeepEqual(base, probe(1));
  assert.notDeepEqual(probe(1), probe(2));
  assert.notDeepEqual(base, probe(-1, 3));
  assert.notDeepEqual(base, probe(-1, -1, true));
  probe(0, 0, true, 3);
  probe(4, 6, false, 1);
});
test('Null context, zero size and fallback projection do not block navigation', () => {
  const c = { getContext: () => null };
  const opt = { w: 390, h: 844, dpr: 2, selected: -1, seen: [], light: false };
  engrave(c, seat, opt);
  engrave(c, null, opt);
  engrave(c, seat, { ...opt, w: 0 });
  const s = readFileSync(
    new URL('../../prototypes/corridor/sky/star7/chart-engraving.mjs', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(
    s,
    /performance\.now|Date\.|document\.|shadowBlur|\.fillText|requestAnimationFrame|Math\.random|\.filter\s*=/u,
  );
});

import { familyPositions } from '../../prototypes/corridor/sky/star7/chart-engraving.mjs';

function chartFixture(radius, start, winding) {
  const cx = 325,
    cy = 353;
  const counts = [38, 10, 10, 27, 24, 18, 41, 26];
  let n = 0;
  const groups = counts.map((count, i) => ({
    i,
    items: Array.from({ length: count }, () => ({ ci: n++, seen: false, next: false })),
  }));
  const points = groups.map(({ i }) => {
    const a = start + (winding * i * Math.PI) / 4,
      x = Math.cos(a),
      y = Math.sin(a);
    return {
      i,
      x: cx + x * radius,
      y: cy + y * radius,
      toX: cx + x * radius * 0.72,
      toY: cy + y * radius * 0.72,
    };
  });
  return [{ cx, cy, radius, pins: points }, groups];
}

test('each actual family once, stable through visits and reflection, with room for letters and hub', () => {
  const pos = (sectors) => sectors.flatMap((q) => q.marks.map((m) => [q.i, m.ci, m.x, m.y]));
  for (const r of [80, 81.25, 84, 116, 228, 390]) {
    for (const sweep of [-1, 1])
      for (const phase of [-2.84, 0.078, 0.71]) {
        const [seat, groups] = chartFixture(r, phase, sweep);
        const initial = familyPositions(seat, groups);
        const q = pos(initial);
        assert.deepEqual(
          q.map((x) => x[1]),
          Array.from({ length: 194 }, (_, i) => i),
        );
        assert.deepEqual(
          initial.map((s) => s.marks.length),
          groups.map((g) => g.items.length),
        );
        let nearest = Infinity;
        for (let a = 0; a < q.length; a++) {
          const [i, , x, y] = q[a],
            pin = seat.pins[i];
          const rho = Math.hypot(x - seat.cx, y - seat.cy);
          assert.ok(rho >= 46 - 1e-7 && rho <= r - 23 + 1e-7);
          const alignment =
            ((x - seat.cx) * (pin.x - seat.cx) + (y - seat.cy) * (pin.y - seat.cy)) / (rho * r);
          assert.ok(alignment >= Math.cos(0.33), 'Outside its real sector');
          for (let b = 0; b < a; b++)
            nearest = Math.min(nearest, Math.hypot(x - q[b][2], y - q[b][3]));
        }
        assert.ok(nearest > 2.72, 'Two marks merge');
        groups[6].items[0].seen = true;
        groups[6].items[1].next = true;
        const changed = familyPositions(seat, groups);
        assert.deepEqual(pos(changed), q);
        assert.equal(changed[6].marks[0].seen, true);
        assert.equal(changed[6].marks[1].next, true);
        assert.ok(changed[6].marks[0].ci === 127 && changed[6].marks[1].ci === 128);
        const first = initial[0].marks;
        assert.ok(sweep * (first[0].dx * first[1].dy - first[0].dy * first[1].dx) > 0);
      }
  }
});

test('incoherent geometry or duplicated families cannot produce a partial register', () => {
  for (const damage of [
    (s, g) => {
      g.length = 7;
    },
    (s, g) => {
      g[2].i = 1;
    },
    (s, g) => {
      g[1].items[0].ci = 0;
    },
    (s, g) => {
      g[0].items.length = 45;
    },
    (s, g) => {
      g[0].items[0].next = g[0].items[1].next = true;
    },
    (s, g) => {
      g[0].items[0].next = g[0].items[0].seen = true;
    },
    (s) => {
      s.radius = 79;
    },
    (s) => {
      s.pins[2].x = NaN;
    },
    (s) => {
      Object.assign(s.pins[2], s.pins[3], { i: 2 });
    },
  ]) {
    const [seat, groups] = chartFixture(81, 0.6, -1);
    damage(seat, groups);
    assert.equal(familyPositions(seat, groups), null);
  }
});

test('on both grounds the register keeps all true leader points and bounded path work', () => {
  const [seat, groups] = chartFixture(116, 2.87, -1);
  const capture = (light, selected) => {
    const calls = [];
    const ctx = new Proxy(
      {},
      {
        get(obj, key) {
          if (key in obj) return obj[key];
          return (...args) => {
            for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a));
            calls.push([key, ...args]);
            if (key === 'createRadialGradient')
              return {
                addColorStop(i, c) {
                  calls.push(['stop', i, c]);
                },
              };
          };
        },
        set(obj, k, v) {
          calls.push([k, typeof v === 'object' ? 'gradient' : v]);
          obj[k] = v;
          return true;
        },
      },
    );
    const canvas = { getContext: () => ctx };
    engrave(canvas, seat, { groups, light, selected, dpr: 4, w: 390, h: 844 });
    assert.equal(canvas.width, 780);
    assert.equal(canvas.height, 1688);
    assert.ok(calls.length < 1750);
    assert.equal(calls[0][0], 'save');
    assert.equal(calls.at(-1)[0], 'restore');
    for (const p of seat.pins) {
      assert.ok(
        calls.some(
          ([op, x, y], i) =>
            op === 'moveTo' &&
            p.x === x &&
            p.y === y &&
            calls[i + 1]?.[0] === 'lineTo' &&
            calls[i + 1][1] === p.toX &&
            calls[i + 1][2] === p.toY,
        ),
      );
    }
    return calls;
  };
  const initial = capture(false, 6);
  assert.deepEqual(initial, capture(false, 6));
  assert.notDeepEqual(initial, capture(false, 2));
  assert.notDeepEqual(initial, capture(true, 6));
  groups[6].items[0].next = true;
  assert.notDeepEqual(initial, capture(false, 6));
  groups[6].items[0].next = false;
  groups[6].items[0].seen = true;
  assert.notDeepEqual(initial, capture(false, 6));
});

import { runInNewContext } from 'node:vm';
test('the fitted chart alone owns type above its sectors. The river gets its name back on fallback', () => {
  const sky = readFileSync(
    new URL('../../prototypes/corridor/sky/star7/sky-world.js', import.meta.url),
    'utf8',
  );
  const start = sky.indexOf('/* its name, once and quietly:');
  const end = sky.indexOf("/* the river's milk:", start + 1);
  assert.ok(start > 0 && end > start);
  for (const ja of [true, false]) {
    const labels = [],
      occupied = [];
    const env = {
      W: { fonts: true, nightChart: { ready: true } },
      S: { small: true, px: 160, py: 385 },
      rv: { names: [0], nm: { on: 1, a: 1, q: 0, at: 9 } },
      rv3: [160, 222, 1],
      rvC: [0, 0, 0],
      st: {},
      ja,
      fnow: 10,
      dome: 1,
      foot: 628,
      Wd: 320,
      selK: 0,
      d: 2,
      stepA: 0.1,
      A: 1,
      hush: 1,
      WR_AL: 1,
      WR_DK: 1,
      ox: 0,
      oy: 0,
      mk: 0,
      tc: [1, 1, 1],
      tf: [1, 1, 1],
      riverAt: () => 1,
      wideOf: () => 70,
      clearAt: () => true,
      ygFree: () => 1,
      ygAdd: () => occupied.push(true),
      fadeTo: (a, b) => b,
      moonK: () => 1,
      edgeK: () => 1,
      lerp: () => 1,
      inkUnder() {},
      spriteFor: (id) => id,
      pushKno() {},
      pushLabel: (x, y, s, id) => labels.push(id),
    };
    const draw = runInNewContext('()=>{' + sky.slice(start, end) + '}', env);
    draw();
    assert.deepEqual(labels, []);
    assert.deepEqual(occupied, []);
    assert.equal(env.rv.nm.on, 0);
    assert.equal(env.rv.nm.a, 0);
    env.fnow++;
    env.W.nightChart.ready = false;
    draw();
    assert.deepEqual(labels, ja ? ['rvJ'] : ['rvJ', 'rvE']);
    assert.equal(occupied.length, 1);
    env.fnow++;
    env.W.nightChart.ready = true;
    draw();
    assert.equal(labels.length, ja ? 1 : 2, 'no fading text behind the new rose');
  }
});

test('under both papers, turning the register moves a leaf through a fixed light while retaining all marks', () => {
  const paint = (light, phase, preview) => {
    const [seat, groups] = chartFixture(81, phase, 1);
    const arcs = [],
      fills = [];
    const ctx = new Proxy(
      {
        arc(...p) {
          arcs.push(p);
        },
        fill() {
          fills.push([this.fillStyle, this.globalAlpha]);
        },
      },
      {
        get(o, k) {
          return k in o ? o[k] : () => {};
        },
      },
    );
    const copy = JSON.stringify(groups);
    engrave({ getContext: () => ctx }, seat, {
      w: 650,
      h: 706,
      dpr: 2,
      groups,
      light,
      selected: 6,
      preview,
    });
    assert.equal(JSON.stringify(groups), copy);
    const expected = familyPositions(seat, groups);
    assert.equal(expected.flatMap((s) => s.marks).length, 194);
    for (const leaf of expected) {
      const lift = leaf.i === preview ? 2.8 : 1.6;
      assert.ok(
        arcs.some(
          ([x, y, r, a]) =>
            Math.abs(x - (seat.cx + 0.6 * lift)) < 1e-6 &&
            Math.abs(y - (seat.cy + 0.8 * lift)) < 1e-6 &&
            Math.abs(r - leaf.outer) < 1e-6 &&
            Math.abs(a - (leaf.angle - 0.347)) < 1e-6,
        ),
        'cast in screen coordinates',
      );
    }
    const sheen = fills.find(([colour]) => colour === (light ? '#45658e' : '#7293cc'));
    assert.ok(sheen);
    return sheen[1];
  };
  for (const light of [true, false]) {
    assert.ok(paint(light, Math.PI, 4) > paint(light, 0, 4) + 0.08);
    assert.equal(paint(light, 0.3, null), paint(light, 0.3, 0), 'preview changes the lift alone');
  }
});
