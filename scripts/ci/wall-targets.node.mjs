import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
const css = readFileSync('prototypes/corridor/poster/poster.css', 'utf8');
const src = readFileSync('prototypes/corridor/poster/poster-app.mjs', 'utf8');
test('Fullscreen hit area survives the compact button min-width reset', () => {
  assert.match(css, /\.kp-btn\.kp-btn-fs\s*{[^}]*min-width:\s*44px/);
  assert.match(src, /data-el="btn-fs" aria-label="Fullscreen Wall"/);
});
test('search, mode and clear share available space without covering the input', () => {
  for (const key of ['smode-btn', 'search-clr']) {
    assert.match(
      css,
      new RegExp('\\.kp-search-wrap \\.kp-' + key + '\\s*\\{[^}]*position:\\s*static'),
    );
  }
  assert.match(css, /\.kp-search-wrap \.kp-search\.has-smode\s*\{[^}]*flex:\s*1 1 0/);
  assert.match(src, /data-el="search"[^>]*placeholder="Search"/);
  assert.match(src, /id: 'all',[^\n]*ph: 'Search'/);
});
