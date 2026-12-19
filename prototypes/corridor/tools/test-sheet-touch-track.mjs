import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('the overlay track can yield the edge without clipping, rescaling or suppressing a mouse track',()=>{
  const css=readFileSync(new URL('../editorial.css',import.meta.url),'utf8').replace(/\/\*[^]*?\*\//gu,'');
  const blocks=[...css.matchAll(/@media\s*\(\s*pointer\s*:\s*coarse\s*\)\s*\{([^]*?\}\s*)\}/gu)];
  const track=blocks.map(b=>b[1].trim()).filter(s=>/^#sheet\s*\{[^}]*scrollbar-width:/u.test(s));
  assert.equal(track.length,1);
  assert.match(track[0],/^#sheet\s*\{\s*scrollbar-width:\s*none;\s*\}$/u);
  assert.equal((css.match(/(?:^|\})\s*#sheet\s*\{[^}]*scrollbar-width:\s*none/gu)||[]).length,0);
  assert.match(css,/\.sheet-bar:has\(> \.bar-gate\) > \.sheet-take\s*\{[^}]*flex:\s*0 1 auto;/u);
});
