import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const file = (name) =>
  readFileSync(new URL('../../prototypes/corridor/' + name, import.meta.url), 'utf8');
const css = file('tighten.css').replace(/\/\*[\s\S]*?\*\//g, '');
const source = file('corridor.js');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]+)\}/g)].map(([, selector, styles]) => ({
  selector,
  styles,
}));
test('a reset by the house button shorthand keeps the recovery step in every blocked room', () => {
  assert.match(css, /--control-step:\s*14;/);
  assert.ok(
    rules.some(
      (r) =>
        r.selector.includes('.chip:not(') && r.styles.includes('font: 600 var(--type-control)'),
    ),
  );
  assert.match(css, /--tc-h:\s*44px/);
  for (const key of ['room-state', 'store-warning-live', 'record-hint', 'study-paused']) {
    assert.ok(source.includes(key), key);
    const rule = rules.find(
      (r) =>
        r.selector.includes('.' + key) &&
        r.selector.includes('button') &&
        r.styles.includes('--type-control:'),
    );
    assert.ok(rule, key);
    assert.match(rule.styles, /--type-control:\s*max\(18px, 1rem, var\(--type-lead, 18px\)\)/);
    for (const size of ['width', 'height'])
      assert.ok(rule.styles.includes('min-' + size + ': var(--tc-h, 44px)'));
    assert.match(rule.styles, /max-width:\s*100%/);
    assert.match(rule.styles, /white-space:\s*normal/);
    assert.match(rule.styles, /overflow-wrap:\s*anywhere/);
  }
});
