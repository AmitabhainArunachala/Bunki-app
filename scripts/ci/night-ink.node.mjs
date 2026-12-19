import test from 'node:test';
import assert from 'node:assert/strict';
import { nightInk } from '../../prototypes/corridor/sky/star7/chart-ink.mjs';
test('the chart keeps its own language, ground, motion and hit targets', () => {
  assert.equal(typeof nightInk, 'string');
  assert.doesNotMatch(nightInk, /url\(|@import|animation:\s*\w+\s+[\d.]+s.*infinite/iu);
  for (const s of [
    'nc-chart',
    'nc-map',
    'nc-bar',
    'nc-panel',
    'nc-rose',
    'nc-pin',
    'nc-find',
    'nc-regions',
    'nc-sheet',
    'nc-row',
    'nc-glyph',
    'nc-mini',
    'nc-caption',
    'nc-tally',
    'nc-query',
    'nc-prior',
    'nc-close',
    'nc-list',
  ])
    assert.ok(nightInk.includes('.' + s), s);
  assert.match(nightInk, /--sky-mark/);
  assert.match(nightInk, /prefers-reduced-motion/u);
  assert.match(nightInk, /:focus-visible/u);
  assert.match(nightInk, /44px/u);
  assert.match(nightInk, /28px/u);
  assert.match(nightInk, /18px/u);
  assert.match(nightInk, /\[hidden\]/u);
  assert.match(nightInk, /safe-area-inset/u);
  assert.match(nightInk, /touch-action:\s*pan-y/u);
  assert.match(nightInk, /::backdrop/u);
  assert.match(nightInk, /\[aria-pressed/u);
  assert.match(nightInk, /overscroll-behavior/u);
  assert.match(nightInk, /forced-colors/u);
  assert.equal(nightInk.split('{').length, nightInk.split('}').length);
});
