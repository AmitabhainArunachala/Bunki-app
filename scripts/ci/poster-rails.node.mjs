import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = (p) =>
  readFileSync(new URL('../../prototypes/corridor/' + p, import.meta.url), 'utf8');
test('the poster owns its screen, including when the feedback rails are top-layer popovers', () => {
  const app = source('poster/poster-app.mjs');
  assert.ok(app.includes("document.documentElement.setAttribute('data-poster-open', '1')"));
  assert.ok(app.includes("document.documentElement.removeAttribute('data-poster-open')"));
  for (const [f, id, cls] of [
    ['prototype-layer.css', 'bunki-prototype-root', 'pl-rail'],
    ['maintenance/report-client.css', 'bunki-reports-root', 'br-rail'],
  ]) {
    const css = source(f).replace(/\/\*[\s\S]*?\*\//gu, '');
    const selector = 'html[data-poster-open="1"] #' + id + ' .' + cls;
    const blocks = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)];
    const match = blocks.filter((m) =>
      m[1]
        .replaceAll("'", '"')
        .split(',')
        .map((s) => s.trim())
        .includes(selector),
    );
    assert.equal(match.length, 1, selector);
    assert.match(match[0][2], /display:\s*none\s*!important/u);
    assert.ok(css.includes('data-practice-once-modal'));
  }
});
