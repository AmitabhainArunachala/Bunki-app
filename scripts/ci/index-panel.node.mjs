import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
const src = readFileSync('prototypes/corridor/living-world/lw-modal.mjs', 'utf8');
const panel = runInNewContext('(' + src.match(/^function dictionaryPanel\([^]*?^}/m)?.[0] + ')');
const kanji = {
  文: [67, '文'], 斑: [67, '文'], 対: [41, '寸'], 済: [85, '水'], 静:[174, '靑'], 青:[174, '靑'],
  組: [120, '糸'], 織: [120, '糸', 'weave'], 職: [128, '耳'], 駅: [187, '馬'], 零: [0, '雨'],
};
const host = {
  getKanji(char) {
    const [rad, radChar, gloss] = kanji[char] || [];
    return { rad, radChar, m: gloss ? [gloss] : null };
  },
  findIndexContrasts: () => [...'斑文対済対零外'],
  findRadicalSiblings: () => [...'斑組青静織織職零'].map(char => ({ char })),
};
const get = (primaryKanji, radical, hasBlender3D = false, ja = false) =>
  panel({ primaryKanji, kanjiSpec: { radical }, hasBlender3D }, host, (j, e) => ja ? j : e);
const list = p => Array.from(p.items, item => item.char).join('');
test('ordinary contrast is separate from family and explains each true index', () => {
  const p = get('文', '文');
  assert.match(p.title, /文/);
  assert.equal(list(p), '対済');
  assert.match(p.items[0].caption, /寸/);
  assert.match(p.items[1].caption, /水/);
  assert.match(p.story, /other radicals/);
  assert.match(get('文', '文', false, true).story, /別の部首/);
});
test('thread separates the carved sound family from the dictionary drawer', () => {
  const p = get('組', '糸', true);
  assert.match(p.title, /糸/);
  assert.equal(list(p), '織');
  assert.equal(p.items[0].caption, 'weave');
  assert.doesNotMatch(p.title + p.story, /戠/);
});
test('a visible part need not be the dictionary radical', () => {
  for (const jp of [true, false]) {
    const p = get('静', '争', true, jp);
    assert.match(p.title, /靑/);
    assert.match(p.story, /争/);
    assert.match(p.story, /靑/);
    assert.equal(list(p), '青');
  }
});
test('no guesses for unknown indices', () => {
  assert.equal(get('零', '雨'), null);
  assert.equal(get('無', '火'), null);
  assert.equal(panel({ primaryKanji: '駅', kanjiSpec: { radical: '馬' } }, {getKanji: host.getKanji}, j=>j).items.length, 0);
});
