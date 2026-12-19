import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(
  new URL('../../prototypes/corridor/poster/poster.css', import.meta.url),
  'utf8',
);
test('the right wing reserves the off-centre seal and its speaking rings at the first line break', () => {
  const rules = css.slice(css.indexOf('@media (min-width: 821px) {')).split('}');
  const lane = rules.find(
    (s) =>
      s.includes(":not([data-fullscreen='1']) .kp-wing-r") && s.includes('padding-inline-start:'),
  );
  const gap = Number(
    rules.find((s) => s.includes('column-gap:'))?.match(/column-gap: (\d+)px/)?.[1],
  );
  const pad = Number(lane?.match(/padding-inline-start: (\d+)px/)?.[1]);
  assert.ok(gap / 2 + pad >= 24 + 44 + 24);
  assert.match(lane, /box-sizing: border-box/);
  assert.match(lane, /justify-self: end/);
});
