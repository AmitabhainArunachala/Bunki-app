import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const read = (p) =>
  readFileSync(new URL('../../prototypes/corridor/sky/' + p, import.meta.url), 'utf8');
const css = [];
const window = { BunkiSky: { css: (s) => css.push(s), tools: {} } };
const web = read('star6/sky-web.js'),
  wall = read('star7/wall.js');
for (const script of [web, wall]) runInNewContext(script, { window });
test('sky renderer receives scoped seal rules keeping labels beneath their own glyphs', () => {
  const rules = [...css.join('\n').matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(
    (r) => r[1].includes('.hand-seals') && r[1].includes('.tools'),
  );
  function has(name, re) {
    return rules.some((r) => name.test(r[1]) && re.test(r[2]));
  }
  assert.ok(web.includes("classList.add('hand-seals')"));
  assert.ok(has(/\.nm\b/, /position:\s*static/));
  assert.ok(has(/\.nm\b/, /opacity:\s*1\b/));
  for (const p of [/overflow-y:\s*auto/, /max-height:/, /touch-action:\s*pan-y/])
    assert.ok(has(/\.tools\b/, p));
  for (const p of [
    /min-height:\s*44px/,
    /min-width:\s*44px/,
    /flex-direction:\s*column/,
    /font-size:[^;]*\b(?:18|19|20|21|22)px/,
  ])
    assert.ok(has(/button/, p));
  assert.ok(has(/focus-visible/, /outline:/));
  assert.ok(has(/\[hidden\]/, /display:\s*none/));
  assert.ok(has(/\[aria-pressed/, /color:|border|background/));
  assert.ok(has(/\.tools\.away/, /visibility:\s*hidden/));
  assert.match(wall, /wall:\s*'wall'/i);
  assert.match(wall, /colour:\s*'colour'/i);
});
test('preserve single tap actions, names and lens bindings', () => {
  for (const key of ['star', 'form', 'sound', 'mean', 'read'])
    assert.ok(web.includes("W.setLens('" + key + "')"));
  for (const glyph of ['表', '俯', '正']) assert.ok(web.includes("seal('" + glyph + "'"));
  for (const k of [web, wall]) assert.match(k, /setAttribute\('aria-label',/);
  assert.ok(wall.includes('The wall: every kanji'));
  assert.ok(web.includes('bunki:open-poster'));
});
