import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(
  new URL('../../prototypes/corridor/poster/poster.css', import.meta.url),
  'utf8',
);
test('the two header groups reserve the centre for the persistent voice switch on wider views', () => {
  const block = css.slice(
    css.indexOf('@media (min-width: 821px) {'),
    css.indexOf('/* The initial 320px wall'),
  );
  assert.ok(block.includes("#bunki-poster-root:not([data-fullscreen='1']) .kp-bar"));
  assert.match(block, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(block, /column-gap: 104px/);
  assert.match(block, /\.kp-wing-r\)[^}]+flex-wrap: wrap/);
});
test('wall layout, back, order, scope and search have a common two-axis touch floor', () => {
  for (const name of [
    'btn',
    'back',
    'search',
    'smode-btn',
    'search-clr',
    'seg-btn',
    'rk-summary',
  ]) {
    const block = css
      .split('}')
      .find(
        (r) =>
          r.includes('.kp-head :is(') &&
          r.includes('.kp-' + name) &&
          r.includes('min-height: 44px') &&
          r.includes('min-width: 44px'),
      );
    assert.ok(block, name);
  }
  assert.match(css, /\.kp-head \.kp-search-wrap \.kp-search\s*\{ min-width: 44px/);
  assert.match(css, /\.kp-head \.kp-ac, \.kp-head \.kp-pop\s*\{ top: calc\(100% \+ 4px\)/);
});
