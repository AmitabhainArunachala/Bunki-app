import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(
  new URL('../../prototypes/corridor/sky/star7/word-inlay.mjs', import.meta.url),
  'utf8',
).split('const inlayInk')[1];
test('A narrow branch gives the complete sense both columns, keeps its kana beside the glyph and keeps wrapping', () => {
  const clean = css.replace(/\s+/g, ' ');
  assert.match(clean, /\.(?:nc-inlay )?\.?nc-branch\s*\{[^}]*container-type:\s*inline-size/);
  const narrow = clean.slice(clean.indexOf('@container'));
  assert.match(narrow, /@container\s*(?:[\w-]+\s*)?\(max-width:\s*1[3-7]\dpx\)/);
  assert.match(narrow, /\.nc-branch-head\s*\{[^}]*display:\s*grid/);
  assert.match(narrow, /\.nc-branch-side\s*\{[^}]*display:\s*contents/);
  const gloss = narrow.match(/\.nc-branch-gloss\s*\{([^}]+)}/)?.[1] || '';
  assert.match(gloss, /grid-column:\s*1\s*\/\s*-1/);
  assert.match(gloss, /hyphens:\s*none/);
  assert.match(gloss, /overflow-wrap:\s*(?:anywhere|break-word)/);
  assert.doesNotMatch(gloss, /ellipsis|nowrap|hidden|line-clamp/);
  assert.match(clean, /\.nc-branch-glyph\s*\{[^}]*font-size:\s*34px/);
  assert.match(clean, /\.nc-inlay button\s*\{[^}]*min-height:\s*48px/);
});
