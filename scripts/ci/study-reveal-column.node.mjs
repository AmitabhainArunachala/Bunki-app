import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const raw = readFileSync(
  new URL('../../prototypes/corridor/decks/player/shared-frame.html', import.meta.url),
  'utf8',
);
const css = raw
  .split('<style>')[1]
  .split('</style>')[0]
  .replace(/\/\*[\s\S]*?\*\//gu, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].map(([, s, d]) => ({
  s: s.trim(),
  keys: Object.fromEntries(
    d
      .trim()
      .split(';')
      .filter(Boolean)
      .map((x) => x.split(':').map((p) => p.trim())),
  ),
}));
const phone = rules.filter((r) => r.s.includes('[data-study="front"]'));
const numberPx = (x) => {
  assert.match(x, /^\d+px$/u);
  return parseInt(x, 10);
};

test('An answer preserves the same type, top, inset and Japanese measure as its front', () => {
  const same = phone.filter(
    (r) => r.s.includes('[data-study="back"]') && r.s.includes('[data-vocabulary-back]'),
  );
  const pad = same.find((r) => r.keys['padding-inline']),
    text = same.find((r) => r.keys['max-width']);
  assert.match(pad.s, /\.study-card:has\(> \[data-vocabulary-back\]\)/u);
  assert.equal(text.s.match(/\[data-passage="passage"\]/gu).length, 2);
  assert.equal(text.keys['max-width'], '18em');
  assert.ok(numberPx(pad.keys['padding-top']) >= 10);
  for (const r of same)
    assert.ok(
      Object.keys(r.keys).every((k) => ['padding-inline', 'padding-top', 'max-width'].includes(k)),
    );
});

test('Keep the font preference and a full ruby lane while freeing the last two lines on a phone', () => {
  const sizes = rules.find((r) => r.keys['--study-ruby-size']).keys;
  assert.equal(sizes['--study-passage-size'], '1.25rem');
  assert.equal(sizes['--study-ruby-size'], '.75rem');
  const base = rules.find((r) => r.s.endsWith('[data-focus] [data-passage="passage"]')).keys;
  assert.match(
    base['font-size'],
    /^calc\(var\(--study-passage-size\) \* var\(--reading-multiplier, 1\)\)$/u,
  );
  const lead = Number(base['line-height']);
  for (const scale of [1, 1.25, 1.5, 2]) {
    const em = 20 * scale,
      ruby = 12 * scale;
    assert.ok(em * lead >= em + ruby + 4 * scale);
  }
  const top = numberPx(
    phone.find((r) => r.keys['padding-top'] && r.keys['padding-inline']).keys['padding-top'],
  );
  const hint = phone.find((r) => r.keys['row-gap']).keys;
  const gap = numberPx(hint['row-gap']),
    foot = numberPx(hint['padding-bottom']);
  assert.ok(gap >= 8 && foot >= 8);
  // Tightest observed frame of a 390 × 844 synthetic review, including the offline notice.
  assert.ok(2 + top + 15 * 20 * lead + gap + 20 + foot <= 625);
  assert.ok(
    phone.every(
      (r) =>
        !Object.keys(r.keys).some((k) =>
          [
            'position',
            'font-size',
            'display',
            'overflow',
            'visibility',
            'transform',
            'zoom',
          ].includes(k),
        ),
    ),
  );
});
