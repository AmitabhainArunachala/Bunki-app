import test from 'node:test';
import assert from 'node:assert/strict';
import { chartBearing } from '../../prototypes/corridor/sky/star7/chart-bearing.mjs';
const tau = Math.PI * 2;
const actual = [34.486, 93.8685, 133.893, 185.9455, 251.1355, 300.0825, 356.778, 412.0765].map(
  (n) => (n * tau) / 431.363,
);
function sample(w, h, foot, phase, flip) {
  const x = w / 2,
    y = (h - foot) / 2;
  const points = actual.map((angle, i) => [
    x + (65 + i) * Math.cos(phase + angle * flip),
    y + (65 + i) * Math.sin(phase + angle * flip),
  ]);
  const before = JSON.stringify(points);
  const seat = chartBearing(w, h, foot, x, y, points);
  assert.ok(seat);
  assert.equal(before, JSON.stringify(points));
  const { pins, cx, cy, radius } = seat;
  assert.equal(pins.length, 8);
  assert.ok(radius >= 80);
  assert.ok(radius <= 0.45 * Math.min(w, h - foot));
  const errs = [];
  for (let i = 0; i < pins.length; i++) {
    const a = pins[i];
    assert.equal(a.i, i);
    assert.ok(Number.isFinite(a.x + a.y + a.toX + a.toY));
    assert.ok(Math.abs(Math.hypot(a.x - cx, a.y - cy) - radius) < 0.05);
    assert.ok(a.x - 22 >= 44 && a.x + 22 <= w - 68, 'level and lens controls at ' + w);
    assert.ok(a.y - 22 >= 116 && a.y + 22 <= h - foot - 124, 'title and escape actions at ' + h);
    assert.equal(a.toX, points[i][0]);
    assert.equal(a.toY, points[i][1]);
    const old = actual[i] * flip + phase;
    const sign = Math.cos(Math.atan2(a.y - cy, a.x - cx) - old);
    assert.ok(sign > 0.8, 'spoke should face its region');
    for (let j = 0; j < i; j++)
      assert.ok(Math.abs(a.x - pins[j].x) >= 45 || Math.abs(a.y - pins[j].y) >= 45);
    errs.push(Math.acos(Math.min(1, sign)));
  }
  return pins;
}
test('unfolds the actual nonuniform bearings into eight reachable positions with no crossings', () => {
  for (const [w, h, foot] of [
    [320, 640, 58],
    [390, 844, 60],
    [430, 915, 78],
    [768, 915, 60],
    [1366, 844, 54],
    [1680, 1000, 68],
  ]) {
    for (const f of [1, -1])
      for (let i = 0; i < 48; i++) {
        const pins = sample(w, h, foot, (i * tau) / 48, f);
        const next = sample(w, h, foot, (i * tau) / 48 + 0.0001, f);
        assert.ok(pins.every((p, k) => Math.hypot(next[k].x - p.x, next[k].y - p.y) < 0.2));
      }
  }
});
test('short, malformed or overlapping data keeps list navigation available instead', () => {
  const pts = actual.map((t) => [180 + 80 * Math.cos(t), 325 + 80 * Math.sin(t)]);
  for (const p of [
    null,
    [],
    pts.slice(0, 7),
    Array(8).fill([112, 67]),
    [...pts.slice(1), [NaN, 127]],
    pts.map(() => [180, 325]),
  ]) {
    assert.equal(chartBearing(360, 690, 60, 180, 325, p), null);
  }
  assert.equal(chartBearing(360, 370, 80, 180, 325, pts), null);
  assert.equal(chartBearing(200, 670, 80, 100, 325, pts), null);
  assert.equal(chartBearing(390, 844, -1, 195, 390, pts), null);
});
test('no missing or colliding pins even between all 48 broad bearings on a 320 phone', () => {
  for (const flip of [1, -1]) {
    let previous;
    for (let i = 0; i <= 3600; i++) {
      const phase = (i * tau) / 3600;
      const q = chartBearing(
        320,
        688,
        60,
        160,
        314,
        actual.map((a) => [
          160 + 63 * Math.cos(phase + flip * a),
          314 + 63 * Math.sin(phase + flip * a),
        ]),
      );
      assert.ok(q, 'missing ' + i);
      const { pins } = q;
      for (const p of pins) {
        assert.ok(p.x >= 66 && p.x <= 230 && p.y >= 138 && p.y <= 482);
        if (previous)
          assert.ok(Math.hypot(p.x - previous[p.i].x, p.y - previous[p.i].y) < 0.5, 'jump');
        for (const other of pins)
          if (other.i !== p.i)
            assert.ok(Math.abs(p.x - other.x) >= 45 || Math.abs(p.y - other.y) >= 45);
      }
      previous = pins;
    }
  }
});
