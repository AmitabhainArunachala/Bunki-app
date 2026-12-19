import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const source = readFileSync('prototypes/corridor/poster/poster-app.mjs', 'utf8');
for (const [prefix, entry] of [
  ['prototype-layer', 'prototype-root .pl-rail'],
  ['maintenance/report-client', 'reports-root .br-rail'],
]) {
  test('every part of the menu belongs to navigation until the scrim closes, ' + prefix, () => {
    const css = readFileSync('prototypes/corridor/' + prefix + '.css', 'utf8');
    const sel = 'body:has(.nav-scrim) #bunki-' + entry;
    const place = css.indexOf(sel);
    assert.ok(place >= 0);
    assert.match(css.slice(place).split('}')[0], /display:\s*none\s*!important/);
  });
}
for (const method of ['openWord', 'openKanji'])
  test('do not offer an inert ' + method + ' when the renderer has returned control', () => {
    const at = source.indexOf(
      '?.[method]'.replace('[method]', method) + " !== 'function'",
      source.indexOf(
        method === 'openWord'
          ? 'const skyBtn = document.createElement'
          : 'const skyBtn = root.querySelector',
      ),
    );
    assert.ok(at > 0);
    const body = source.slice(at, at + 260);
    assert.match(body, /skyBtn\.classList\.toggle\(['"]is-hidden['"],\s*skyBtn\.disabled\)/);
  });
test('a real dictionary route remains separate from the renderer', () => {
  assert.match(source, /pageBtn\.disabled = typeof host\.openEntry !== 'function'/);
  assert.match(source, /pageBtn\.classList\.toggle\(['"]is-hidden['"], pageBtn\.disabled\)/);
});
