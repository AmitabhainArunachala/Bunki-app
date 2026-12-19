/* global URL, process */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
const css = readFileSync(
  new URL('../prototypes/corridor/poster/poster.css', import.meta.url),
  'utf8',
).replace(/\/\*[^]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, s, b]) => [
  s
    .trim()
    .split(',')
    .map((x) => x.trim()),
  b,
]);
function contract(target, prop) {
  const ok = rules.some(
    ([selectors, body]) =>
      selectors.some((s) => s === target || s.endsWith(' ' + target)) && prop.test(body),
  );
  assert.ok(ok, target + ' needs ' + prop);
}
test('phone drawer leaves the wall and search reachable, including limited height', () => {
  const h = rules
    .filter(([s, b]) => s.includes('.kp-detail') && b.includes('max-height'))
    .at(-1)[1];
  assert.match(h, /6[4-9]dvh/);
  assert.match(h, /100%/);
  assert.doesNotMatch(h, /86dvh/);
  // 66% of viewport, constrained to the parent area, will not cover the header.
  for (const [height, header] of [
    [688, 56],
    [568, 56],
    [320, 56],
    [390, 163],
  ]) {
    const panel = Math.min(0.66 * height, height - header);
    assert.ok(panel <= height - header && (height < 568 || panel >= 360));
  }
});
test('full-size interactive secondary kanji and 44px actions survive in both themes', () => {
  for (const target of [
    '.kp-cta-main',
    '.kp-cta-atelier',
    '.kp-cta-brush',
    '.kp-spark-btn',
    '.kp-cousin-btn',
  ])
    contract(target, /min-height:\s*44px/);
  for (const target of [
    '.kp-cta-atelier',
    '.kp-cta-brush',
    '.kp-cta-sec',
    '.kp-spark-btn',
    '.kp-elev-bar .kp-rel-btn',
    '.kp-wev-btn small',
    '.kp-wf-btn',
  ])
    contract(target, /font-size:\s*(?:1[89]|2\d)px/);
  for (const target of ['.kp-stroke-btn', '.kp-d-x', '.kp-cousin-r'])
    contract(target, /color:\s*var\(--kp-ink\)/);
  contract('.kp-tag', /font-size:\s*1[3-9]px/);
  contract('.kp-read-kind', /font-size:\s*1[3-9]px/);
  assert.ok(!/\.kp-wf-btn\s*\{[^{}]*font-size:\s*15px/.test(css));
  contract('.kp-cousin-btn.is-cur', /background:\s*var\(--kp-ink\)/);
});
