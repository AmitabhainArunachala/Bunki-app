import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(
  new URL('../../prototypes/corridor/rooms/page-light.css', import.meta.url),
  'utf8',
);
const values = (selector) =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)]
    .filter(([, group]) => group.split(',').some((s) => s.trim() === selector))
    .map((m) => m[2])
    .join('\n');
test('the decorative Japanese pair is two unbroken, edge-masked strips beside the matched forms', () => {
  for (const side of ['pre', 'post']) {
    const block = values('.page-light .pl-' + side);
    assert.match(block, /white-space:\s*nowrap/u);
    assert.match(block, /18px/u);
    assert.match(block, /(?:inline-size|width):\s*max-content/u);
  }
  assert.match(values('.page-light .pl-pre'), /justify-self:\s*end/u);
  assert.match(values('.page-light .pl-post'), /justify-self:\s*start/u);
  assert.match(values('.page-light .pl-glyph'), /(?:28|30|32|34|36)px/u);
  assert.match(values('.page-light .pl-field'), /mask-image:/u);
  assert.match(values('.page-light .pl-field'), /overflow:\s*(?:hidden|clip)/u);
  assert.match(values('.page-light .pl-field'), /touch-action:\s*pan-y pinch-zoom/u);
});
test('the matched words travel in unison with a static reduced-motion alternative and complete real text', () => {
  const pair = values('.page-light .pl-strip');
  assert.match(pair, /transform:\s*translateX\([^;]*--pl-light/u);
  assert.match(
    css,
    /prefers-reduced-motion:\s*reduce\)[^{]*\{[^@]*\.pl-strip\s*\{[^}]*transform:\s*none/u,
  );
  assert.doesNotMatch(
    values('.page-light .pl-sentence'),
    /nowrap|overflow:\s*(?:hidden|clip)|max-block-size|display:\s*none/u,
  );
  assert.match(values('.page-light .pl-sentence'), /28px/u);
  assert.doesNotMatch(values('.page-light .pl-strip'), /transition:\s*(?:all|transform)/u);
});
