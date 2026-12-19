import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chartBearing } from '../../prototypes/corridor/sky/star7/chart-bearing.mjs';
import { nightInk } from '../../prototypes/corridor/sky/star7/chart-ink.mjs';
test('The instrument follows the projected disc wherever all eight thumb targets fit', () => {
  for (const [w, h, foot] of [
    [320, 688, 56],
    [390, 844, 56],
    [1280, 844, 56],
    [1440, 920, 40],
  ]) {
    const x = w / 2,
      y = h * (w < 720 ? 0.56 : 0.43);
    for (let step = 0; step < 360; step++) {
      const angle = (i) => (step * Math.PI) / 180 - (i * Math.PI) / 4;
      const p = Array.from({ length: 8 }, (_, i) => [
        x + 123 * Math.cos(angle(i)),
        y + 123 * Math.sin(angle(i)),
      ]);
      const seat = chartBearing(w, h, foot, x, y, p);
      assert.ok(seat);
      const ex = seat.radius * Math.max(...p.map((_, i) => Math.abs(Math.sin(angle(i)))));
      const ey = seat.radius * Math.max(...p.map((_, i) => Math.abs(Math.cos(angle(i)))));
      const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
      assert.ok(Math.abs(seat.cx - clamp(x, 44 + ex + 23, w - 68 - ex - 23)) < 0.05);
      assert.ok(Math.abs(seat.cy - clamp(y, 116 + ey + 23, h - foot - 124 - ey - 23)) < 0.05);
      assert.ok(Math.hypot(x - seat.cx, y - seat.cy) < 50);
    }
  }
});
test('The trail stays readable above the chart and its search does not disappear mid-typing', () => {
  assert.match(nightInk, /\.trail\.on[^{}]*\.nc-bar\s*\{[^}]*top:\s*calc\((?:9[6-9]|10[0-8])px/);
  assert.match(nightInk, /\.nc-sheet(?:\[open\])?\s*\{[^}]*\bheight:\s*min\([^}]*dvh/);
  const s = readFileSync(
    new URL('../../prototypes/corridor/sky/star7/chart-shelf.mjs', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(s, /attr\(query,\s*'placeholder',\s*words\.find\)/);
  assert.match(s, /attr\(query,\s*'aria-label',\s*words\.find\)/);
});
