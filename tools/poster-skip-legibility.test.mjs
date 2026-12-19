/* global URL, process */
// Bundled poster. Includes the actual inline declarations, which supersede mobile CSS.
// This is a source contract. Final fit, focus order and tapability require a browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
const read = (name) =>
  readFileSync(new URL('../prototypes/corridor/poster/' + name, import.meta.url), 'utf8');
const source = read('poster-app.mjs');
const css = read('poster.css').replace(/\/\*[\s\S]*?\*\//g, '');
const a = source.indexOf("} else if (state.filterTab === 'skip') {");
const b = source.indexOf('wrap.append(prev)', a);
assert.ok(a >= 0 && b > a);
const skip = source.slice(a, b);
const rules = Array.from(css.matchAll(/([^{}]+)\{([^{}]+)\}/g), ([, selectors, decl]) => ({
  selectors: selectors.trim().replace(/['"]/g, ''),
  props: Object.fromEntries(
    decl
      .split(';')
      .map((pair) => pair.trim().split(/\s*:\s*/, 2))
      .filter(([k, v]) => k && v),
  ),
}));
const property = (q, key, needed) => {
  const values = rules
    .filter((r) => q.test(r.selectors) && r.props[key])
    .map((r) => r.props[key].replace(/\s*!important$/, ''));
  assert.ok(
    values.some(needed),
    String(q) + ' ' + key + ' required, observed ' + JSON.stringify(values),
  );
};
const atLeast = (n) => (v) => /^\d+(?:\.\d+)?px$/.test(v) && parseFloat(v) >= n;
const sized = (q) => {
  property(q, 'font-size', atLeast(18));
  property(q, 'min-height', atLeast(44));
};
const scope = /\[data-el=pop-scope\]/;
const control = /\[data-el=btn-ext\]|\[data-pop=scope\]/;
const item = /\[data-scope-id\]|\[data-el=pop-scope\].*\.kp-pop-item\b/;
const description = /(?:\[data-el=pop-scope\]|\[data-scope-id\]).*\.kp-pop-item-sub/;
const filter = /\[data-el=pop-filter\]/;
const jumps = /\[data-sk-jump\]|\.kp-skip-(?:preview|builder).*\.kp-skip-ch\b/;
test('language-sensitive SKIP actions do not retain tiny inline text or height overrides', () => {
  const relevant = [
    skip.match(/<button[^>]*\bdata-sk-sc=[^>]*>/)?.[0],
    skip.match(/<label\b[^>]*>[\s\S]*?\bdata-sk-alts\b/)?.[0],
    skip.match(/<button[^>]*\bdata-sk-apply\b[^>]*>/)?.[0],
    ...Array.from(skip.matchAll(/more\.style.*$/gm), (m) => m[0]),
  ];
  for (const t of relevant) {
    assert.ok(t);
    for (const m of t.matchAll(/(font-size|height|min-height)\s*:\s*([\d.]+)px/g)) {
      assert.ok(Number(m[2]) >= (m[1] === 'font-size' ? 18 : 44), m[0]);
    }
  }
  assert.match(skip, /more\.dataset\.skMore/);
});
test('scope opener and options have Japanese type and fingertip floors', () => {
  sized(control);
  sized(item);
});
test('scope explanation wraps to expose both corpus counts and unmapped numbers', () => {
  property(description, 'white-space', (v) => v === 'normal');
  property(description, 'overflow', (v) => v === 'visible');
  property(description, 'overflow-wrap', (v) => /anywhere|break-word/.test(v));
  property(description, 'font-size', atLeast(18));
});
test('SKIP scope and alternate-reading label remain large enough after wrapping', () => {
  sized(/\[data-sk-sc\]/);
  sized(/\.kp-skip-builder.*label|label:has\(\[data-sk-alts\]\)|\.kp-skip-alts/);
  assert.ok(/flexWrap\s*=\s*'wrap'|flex-wrap:\s*wrap/.test(skip));
});
test('explicit extra mapped matches button wraps and remains a native control', () => {
  sized(/\[data-sk-more/);
  property(/\[data-sk-more/, 'white-space', (v) => v === 'normal');
  assert.match(skip, /more\.type = 'button'/);
  assert.match(skip, /querySelector\('\[data-sk-sc="kkld"\]'\)\?\.focus/);
});
test('interactive standard and cross-reference kanji respect the secondary kaisho floor', () => {
  sized(jumps);
  property(jumps, 'min-width', atLeast(44));
  assert.equal((skip.match(/data-sk-jump="/g) || []).length, 2);
});
test('the apply action is a wrapping touch target after the additional offer', () => {
  property(/\[data-sk-apply\]/, 'min-height', atLeast(44));
  property(/\[data-sk-apply\]/, 'white-space', (v) => v === 'normal');
});
test('small screens do not leave an oversized popover anchored to an offset opener', () => {
  for (const q of [scope, filter]) {
    property(q, 'max-height', (v) => /(?:d|s)?vh/.test(v));
    property(q, 'max-width', (v) => /(?:%|vw)/.test(v));
    const popup = rules.some((r) => q.test(r.selectors) && r.props.position === 'fixed');
    const wrapper = rules.some(
      (r) =>
        /\.kp-menu-wrap/.test(r.selectors) &&
        (q.test(r.selectors) || /\[data-pop=(?:scope|filter)\]/.test(r.selectors)) &&
        r.props.position === 'static',
    );
    assert.ok(popup || wrapper, 'move ' + q + ' off the trigger offset at narrow widths');
  }
  assert.ok(
    rules.some((r) => /\.kp-pop-body\b/.test(r.selectors) && r.props['overflow-y'] === 'auto'),
  );
  assert.ok(
    rules.some((r) => /\.kp-pop-scroll\b/.test(r.selectors) && r.props['overflow-y'] === 'auto'),
  );
});
