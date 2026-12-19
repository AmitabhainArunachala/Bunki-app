import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(
  new URL('../../prototypes/corridor/corridor.css', import.meta.url),
  'utf8',
);
test('Moving native words cannot own the landing controls’ hit plane; the reserved edge has a soft transition', () => {
  const rule = css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('}')
    .find(
      (r) =>
        r.includes('body.ginga') &&
        /data-view=['"]?drift/.test(r) &&
        r.includes('#drift-layer #sky') &&
        r.includes('clip-path'),
    );
  assert.ok(rule);
  assert.match(rule, /--sky-header:\s*calc\(\s*60px\s*\+\s*env\(safe-area-inset-top/);
  assert.match(rule, /clip-path:\s*inset\(var\(--sky-header\)\s+0(?:px)?\s+0/);
  assert.match(rule, /--sky-top:\s*calc\(var\(--sky-header\)\s*\+\s*var\(--sky-edge\)\)/);
  assert.ok(
    (
      css.match(
        /linear-gradient\(to bottom,\s*transparent var\(--sky-header,\s*0px\),\s*#000 var\(--sky-top\)/g,
      ) || []
    ).length >= 2,
  );
  assert.doesNotMatch(rule, /pointer-events:\s*none/);
});
