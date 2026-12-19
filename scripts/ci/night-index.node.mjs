import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeNightIndex } from '../../prototypes/corridor/sky/star7/night-index.mjs';
const read = (p) =>
  JSON.parse(readFileSync(new URL('../../prototypes/corridor/' + p, import.meta.url), 'utf8'));
const map = read('sky/star6/sky-stars.json');
const data = read('data/share_alike/sky.json');
function real() {
  const cons = map.constellations.map((c) => ({
    ...c,
    ft: map.familyTitles.rows[c.i],
    members: [],
  }));
  const con = Int16Array.from(map.stars, (r) => r[0]);
  con.forEach((c, k) => cons[c].members.push(k));
  const st = {
    ok: true,
    realms: map.realms.map((r) => ({ ...r, ja: '和' + r.i, en: r.name })),
    con,
    cons,
    words: map.wordsOf,
    hid: new Set(map.hide),
  };
  return { D: data, rdS: data.words.map((w) => w[1]), star: st };
}
test('every doorway is backed by the running world, including the inner star order', () => {
  const W = real(),
    n = makeNightIndex(W);
  assert.equal(n.regions.length, 8);
  assert.equal(n.regions.map((r) => r.mark).join(''), '人言手水木糸宀一');
  assert.equal(n.families.size, 194);
  const all = new Set(),
    words = new Set();
  for (const region of n.regions) {
    assert.ok(region.families.length && region.en && region.ja);
    for (const ci of region.families) {
      const f = n.families.get(ci);
      assert.equal(f.region, region.i);
      assert.equal(f.ci, ci);
      assert.ok(f.sign && f.members.length);
      for (const k of f.members) {
        assert.equal(W.star.con[k], ci);
        assert.ok(!all.has(k));
        all.add(k);
        const form = n.character(k);
        assert.equal(form.text, W.D.kanji[k][0]);
        assert.equal(form.ci, ci);
        for (const wi of form.words) {
          const w = n.word(wi);
          assert.ok(W.D.words[wi][4].includes(k));
          assert.ok(w.text.includes(form.text));
          assert.ok(w.members.includes(k));
          words.add(wi);
        }
      }
    }
  }
  assert.equal(all.size, 2035);
  assert.equal(words.size, 7692);
  assert.ok(!words.has(7206));
  assert.equal(n.word(7206), null);
  assert.equal(n.word(-1), null);
  assert.equal(n.character(9999), null);
});
test('whole words, variants and readings are not conflated with one star or a fragment', () => {
  const W = real(),
    n = makeNightIndex(W);
  for (const [q, i] of [
    [' 沸騰 ', 6185],
    ['えいご', 72],
    ['薬局', 4336],
    ['組織', 2260],
    ['ヤッキョク', 4336],
  ]) {
    const result = n.find(q);
    assert.ok(result.length > 0);
    assert.ok(result.some((a) => a.kind === 'word' && a.id === i));
    assert.equal(result[0].kind, 'word');
    assert.equal(result[0].text, W.D.words[i][0]);
  }
  for (const ch of ['語', '英', '文', '傾', '識', '糸']) {
    const hit = n.find(ch)[0];
    assert.equal(hit.kind, 'kanji');
    assert.equal(hit.text, ch);
  }
  assert.deepEqual(n.find(' '), []);
  assert.deepEqual(n.find('空想の天文台へ'), []);
  assert.ok(n.find('あ').length <= 24);
  const w = n.word(72);
  assert.deepEqual(w.members, [68, 69]);
  assert.equal(w.reading, 'えいご');
  assert.equal(n.find('えいご')[0].reading, 'えいご');
});
test('a family is visited deliberately in this instance, with a real next stop, even if original data changes', () => {
  const W = real();
  const n = makeNightIndex(W);
  const a = n.character(69).ci,
    b = n.character(68).ci,
    r = n.families.get(a).region;
  assert.equal(n.count(), 0);
  assert.equal(n.recent().length, 0);
  assert.equal(n.visit(-2), false);
  assert.equal(n.visit(a), true);
  n.visit(a);
  n.visit(b);
  n.visit(a);
  assert.equal(n.count(), 2);
  assert.equal(n.seen(a), true);
  assert.deepEqual(n.recent(), [a, b]);
  assert.ok(n.count(r) >= 1);
  const ci = n.next(r);
  assert.equal(n.families.get(ci).region, r);
  assert.notEqual(ci, a);
  for (const c of n.regions[r].families) n.visit(c);
  assert.equal(n.next(r), null);
  assert.ok(n.recent().length <= 8);
  assert.equal(makeNightIndex(W).count(), 0);
});
test('never infer a crossing from a shared token, a mismatched posting, or a malformed constellation', () => {
  const W = real();
  W.star.con = new Int16Array(W.star.con);
  W.star.con[69] = -1;
  W.star.cons[0].members.push(68);
  W.star.words = W.star.words.slice();
  W.star.words[68] = [6185, -1, 72, 72, 7206];
  W.rdS[72] = '';
  W.star.cons[1].realm = 29;
  const n = makeNightIndex(W);
  assert.equal(n.character(69), null);
  assert.ok(!n.families.has(1));
  assert.ok(!n.families.get(0)?.members.includes(68));
  assert.equal(n.word(72), null);
  assert.ok(!n.character(68).words.includes(6185));
  assert.equal(n.visit(1), false);
  assert.deepEqual(n.find(null), []);
  assert.equal(makeNightIndex({}), null);
  assert.equal(makeNightIndex(null), null);
});
