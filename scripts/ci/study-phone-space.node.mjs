import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const doc = readFileSync(
  new URL('../../prototypes/corridor/decks/player/shared-frame.html', import.meta.url),
  'utf8',
);
const css = doc.slice(3310, doc.indexOf('</style>')).replace(/\/\*[\s\S]*?\*\//gu, '');
const rules = [
  ...css.matchAll(/@media\s*\(\s*max-width:\s*(\d+)px\s*\)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/gu),
]
  .filter((m) => Number(m[1]) >= 430 && Number(m[1]) <= 640)
  .map((m) => m[2])
  .join(' ');
const entries = [...rules.matchAll(/([^{}]+)\{([^}]+)\}/gu)];
const val = (selector, property) => {
  const body = entries.find(([, s]) => selector.test(s))?.[2];
  assert.ok(body, String(selector));
  const line = body
    .split(';')
    .map((r) => r.split(':').map((v) => v.trim()))
    .find((r) => r[0] === property);
  assert.ok(line, property);
  return line[1];
};
test('the phone gives the unrevealed line room for a further full glyph at 390 and 320', () => {
  const p = val(/\.study-card\s*$/u, 'padding-inline');
  assert.match(p, /^\d+px$/u);
  const inset = parseFloat(p);
  assert.ok(inset >= 8 && inset <= 11);
  const width = val(/\[data-passage=["']?passage["']?\]\s*$/u, 'max-width');
  assert.match(width, /^(?:17|18)em$/u);
  for (const w of [320, 390]) {
    const now = Math.min(20 * parseFloat(width), w - 24 - 2 - 2 * inset);
    const old = Math.min(320, w - 24 - 2 - 2 * 20);
    assert.ok(Math.floor(now / 20) > Math.floor(old / 20), w + ' pixels');
  }
});
test('padding stays positive and the first-card hint follows the text', () => {
  assert.ok(entries.length >= 3);
  for (const [, s, rule] of entries) {
    assert.match(s, /\[data-focus\]\[data-study=["']?front["']?\]/u);
    assert.doesNotMatch(
      rule,
      /display:|position:|font|line-height|visibility|opacity|overflow|transform|!important|margin|height\s*:/iu,
    );
  }
  const top = parseFloat(val(/\.study-card\s*$/u, 'padding-top'));
  const gap = parseFloat(val(/\.first-card-hint\s*$/u, 'padding-top'));
  assert.ok(top >= 10 && top <= 16);
  assert.ok(gap >= 0 && gap <= 4);
});
