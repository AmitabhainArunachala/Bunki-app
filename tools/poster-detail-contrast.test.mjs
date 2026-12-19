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
// Resolve only the solid foreground and background tokens in the named rules.
// Runtime hover, blending and focus are separately checked by the owner.
function decl(selector) {
  const properties = {};
  for (const [, s, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!s.split(',').some((x) => x.trim() === selector)) continue;
    for (const line of body.split(';')) {
      const i = line.indexOf(':');
      if (i > 0) properties[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
  }
  return properties;
}
function luminance(hex) {
  assert.match(hex, /^#[0-9a-f]{6}$/i);
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((pair) => parseInt(pair, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
for (const paper of ['washi', 'ivory', 'indigo', 'sumi']) {
  test('solid button ink against ' + paper + ' accent backgrounds', () => {
    const root = '#bunki-poster-root';
    const theme = { ...decl(root), ...decl(root + "[data-paper='" + paper + "']") };
    const resolve = (value) => value.replace(/^var\((--[\w-]+)\)$/, (all, key) => theme[key]);
    for (const selector of [
      '.kp-cta-main',
      '.kp-stroke-btn.is-brush:hover',
      '.kp-cta-atelier:hover',
      '.kp-cta-brush:hover',
    ]) {
      const { color, background } = decl(selector);
      const a = luminance(resolve(color)),
        b = luminance(resolve(background));
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      assert.ok(ratio >= 4.5, selector + ' has only ' + ratio.toFixed(2) + ':1 against ' + paper);
    }
  });
}
