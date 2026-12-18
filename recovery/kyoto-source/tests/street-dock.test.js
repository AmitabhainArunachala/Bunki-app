import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

function declarations(file, selector) {
  const css = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const entries = [];
  for (const [,keys,body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!keys.split(',').some(key => key.trim() === selector)) continue;
    for (const line of body.split(';')) {
      const split = line.indexOf(':');
      if (split > 0) entries.push([line.slice(0, split).trim(), line.slice(split+1).trim()]);
    }
  }
  return Object.fromEntries(entries);
}
const base = key => declarations('style.css', key);
const app = key => declarations('app.css', key);

test('each street action keeps its intrinsic text width, including the dynamic lift', () => {
  for (const rule of [base('.city-nav-btn'), app('.city-nav-btn'), base('#btn-sign-lift')]) {
    assert.equal(rule['min-height'], '44px');
    assert.equal(rule['min-width'], '44px');
    assert.equal(rule.width, undefined);
    assert.equal(rule.position, undefined);
    assert.match(rule['font-size'], /rem/);
  }
  assert.match(base('.city-nav-btn').flex, /^(none|0 0 auto)$/);
  assert.match(base('.city-nav-sep').flex, /^(none|0 0 auto)$/);
  assert.equal(base('.city-nav-btn')['white-space'], 'nowrap');
  assert.equal(base('#btn-sign-lift[hidden]').display, 'none');
  assert.ok(base('.city-nav-btn:focus-visible').outline);
});

test('enlargement scrolls the street row within the host, never into the scene', () => {
  const street = base('.city-nav-dock');
  assert.equal(street['overflow-x'], 'auto');
  assert.equal(street['touch-action'], 'pan-x');
  assert.equal(street['flex-wrap'] || 'nowrap','nowrap');
  assert.ok(street['max-width'] && street['scroll-padding-inline']);
  assert.equal(app('.city-nav-dock')['overflow-x'], 'auto');
  assert.equal(app('.city-nav-dock').bottom, 'calc(var(--foot) + 6px)');
  assert.ok(base('.city-nav-btn')['scroll-snap-align'] === 'start');
});
