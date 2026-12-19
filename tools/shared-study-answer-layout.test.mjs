/* global URL, process */
// Embedded answer layout contract. The separate two-engine walk checks real geometry.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
const read = (path) =>
  readFileSync(new URL('../prototypes/corridor/' + path, import.meta.url), 'utf8');
const frame = read('decks/player/shared-frame.html');
const study = read('vendor/shared-study-engine/client/app/app.css');
const sha = (s) => createHash('sha256').update(s).digest('hex');
const end = frame.indexOf('</style>');
const fragment = frame.slice(3457, end);
const clean = fragment.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');

test('retains frame markup, imports, presentation, scale settings and bootstrap', () => {
  assert.equal(
    sha(frame.slice(0, 3457)),
    'bc8ea2f4f4397f4c111b9ae4ce48fc23244bac94494de58652e105df31422e3a',
  );
  assert.equal(
    sha(frame.slice(end)),
    '532853cdae260d6532ce5dbb4e334a491cbd0dfd5b7f83ecf6c5a6829cdb054b',
  );
  assert.doesNotMatch(
    clean,
    /<|!important|font-size|line-height|visibility|opacity|display:\s*none/i,
  );
});

// Read the small un-nested rules and width/orientation media blocks in this frame only.
function rules(width, height) {
  return clean.replace(/@media\s*([^{}]+)\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_, query, body) => {
    const matches = query.split(/\s+and\s+/).every((part) => {
      const term = part.replace(/[\s()]/g, '');
      if (term === 'orientation:landscape') return width > height;
      const match = /^(min|max)-width:([\d.]+)(px|em|rem)$/.exec(term);
      assert.ok(match, 'expected a plain width or orientation media query');
      const limit = Number(match[2]) * (match[3] === 'px' ? 1 : 16);
      return match[1] === 'min' ? width >= limit : width <= limit;
    });
    return matches ? body : '';
  });
}
function properties(css, suffix) {
  const result = {};
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selector.trim().endsWith(suffix)) continue;
    assert.match(selector.trim(), /^:root\[data-embedded=["']?1["']?\] #app \[data-focus\]/);
    for (const pair of body.split(';')) {
      const [name, value] = pair.split(':');
      if (name.trim()) result[name.trim()] = value.trim();
    }
  }
  return result;
}

test('compact landscape retains the two working columns, desktop stacks the answer under the text', () => {
  for (const [w, h, split] of [
    [980, 945, false],
    [900, 640, false],
    [844, 390, true],
    [667, 375, true],
    [375, 812, false],
    [390, 739, false],
    [320, 463, false],
  ]) {
    assert.equal(/grid-template-columns/.test(rules(w, h)), split, 'frame ' + w + 'x' + h);
  }
  const start = fragment.indexOf(
    '{',
    fragment.lastIndexOf('@media', fragment.indexOf('grid-template-columns')),
  );
  const stop = fragment.indexOf('\n}', fragment.indexOf('grid-template-columns')) + 1;
  assert.equal(
    sha(fragment.slice(start + 1, stop)),
    '93fdeb9f2d108b85cca48b4ca65eb06aa026f21bf762d27133dcf1e17000c371',
  );
});

test('uses the existing flexible scroller and positive gap between siblings', () => {
  assert.match(study, /#app \[data-focus\] \{[^}]*flex-direction:\s*column;[^}]*gap:\s*8px/);
  assert.match(
    study,
    /#app \[data-focus\] \.study-card \{[^}]*flex:\s*1;[^}]*min-height:\s*0;[^}]*overflow-y:\s*auto/,
  );
  assert.doesNotMatch(
    clean,
    /--decision-height|overflow(?:-y)?:|position:\s*(?:absolute|fixed|sticky)|transform:|height\s*:/,
  );
});

for (const [w, h, overlap] of [
  [980, 945, 80],
  [390, 739, 83],
  [320, 463, 83],
]) {
  test('reserves the full grade tray and final spacing at ' + w + 'x' + h, () => {
    const css = rules(w, h);
    const panel = properties(css, '.decision-panel');
    assert.ok(
      ['static', 'relative'].includes(panel.position),
      'grade panel would cover ' + overlap + 'px',
    );
    if (panel.position === 'relative') assert.equal(panel.inset, 'auto');
    assert.ok(['none', '0 0 auto'].includes(panel.flex) || panel['flex-shrink'] === '0');
    assert.equal(parseFloat(panel['margin-inline'] ?? '0'), w < 900 ? -12 : 0);
    const card = properties(css, '.study-card');
    assert.match(css, /\[data-focus\]\[data-study=["']?back["']?\]\s+\.study-card/);
    assert.equal(card['padding-bottom'], w < 900 ? '24px' : '32px');
  });
}
