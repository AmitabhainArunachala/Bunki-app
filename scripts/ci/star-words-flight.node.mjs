import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const src = readFileSync(
  new URL('../../prototypes/corridor/sky/star7/sky-world.js', import.meta.url),
  'utf8',
);
test('A star tap advances only the same word layout or opens the normal star on the last page', () => {
  const more = src.slice(src.indexOf('W.starMore = '), src.indexOf('W.starWhy = '));
  const lay = { steps: 2, open: 1, items: [{ step: 1, placed: true }] };
  let calls = 0;
  const W = { nightChart: { fanned: { lay, next: () => ++calls === 1 } } },
    star = { lay };
  vm.runInNewContext(more, { W, star }, { timeout: 500 });
  assert.equal(W.starMore(), true);
  assert.equal(lay.open, 1);
  assert.equal(calls, 1);
  assert.equal(W.starMore(), false);
  assert.equal(lay.open, 1);
  assert.equal(calls, 2);
  W.nightChart.fanned.lay = {};
  assert.equal(W.starMore(), true);
  assert.equal(lay.open, 2);
  assert.equal(calls, 2);
  W.nightChart = null;
  lay.open = 1;
  assert.equal(W.starMore(), true);
  assert.equal(lay.open, 2);
});
test('No simultaneous native labels, mate areas or word hit boxes underneath the live word group', () => {
  const ring = src.slice(
    src.indexOf('function starAnat('),
    src.indexOf('st.wHits.push({ wi, k: it.mates'),
  );
  const parts = ring.indexOf('lay.pts'),
    switchAt = ring.indexOf('nightChart?.fanned');
  assert.ok(parts > 0 && switchAt > parts && switchAt < ring.indexOf('r < lay.items.length'));
  assert.match(ring.slice(switchAt, ring.indexOf('r < lay.items.length')), /return\b/);
  // A family's native name stands down while the chart is fanned: its guard opens with that test and skips
  // the name before !sproj(c.NF ...). 67dd3a35b (18 Dec, "Carve the real projected forms into the sky ...")
  // folded the two guards into one; either form passes, a guard without the fanned test fails.
  assert.match(
    src,
    /if\s*\(\s*W\.nightChart\?\.fanned\s*(?:\)\s*continue;\s*if\s*\(\s*|\|\|\s*)!W\.fonts\s*\|\|[^;]*?!sproj\(c\.NF\b[^;]*\)\s*continue;/,
  );
});
