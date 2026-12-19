import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { corridorDeclarations } from '../../tools/corridor-declarations.mjs';
import {
  resolveLivingEntry,
  indexComparison,
} from '../../prototypes/corridor/living-world/lw-data.mjs';

// The former dictionary panel is now the parts rows and the family door. The comparison question it once asked in
// practice was dropped with the lesson's radical step (John, 2026-12-19).
const kanji = {
  文: [67, '文'],
  斑: [67, '文'],
  対: [41, '寸'],
  済: [85, '水'],
  静: [174, '靑'],
  青: [174, '靑'],
  組: [120, '糸'],
  織: [120, '糸', 'weave'],
  職: [128, '耳'],
  駅: [187, '馬'],
  零: [0, '雨'],
};
const D = { kanji: {}, radInfo: {} };
const classical = new Map();
for (const [ch, [rad, c, m]] of Object.entries(kanji)) {
  D.kanji[ch] = { rad, m: [m || ch], kk: '8級' };
  if (rad) {
    D.radInfo[rad] = { c, n: rad };
    classical.set(ch, rad);
  }
}
const source = corridorDeclarations('corridor.js', ['livingWorldHost', 'livingParts']);
function fixture(ja = false) {
  const history = [];
  const tx = (j, e) => (ja ? j : e);
  const host = runInNewContext(source + '\nlivingWorldHost()', {
    D,
    tx,
    kanjiReferenceRows: () => ({ classical }),
    beginnerWords: () => [],
    livingWordFor: new Map(),
    partGloss: () => '',
    mainParts: (c) => (c === '静' ? ['青', '争'] : []),
    radicalInKanji(c) {
      const number = kanji[c]?.[0],
        glyph = D.radInfo[number]?.c;
      if (!glyph) return null;
      const form = glyph === '靑' ? '青' : glyph;
      return { number, glyph, form, name: form, english: 'part', visible: true, count: 1 };
    },
    keepLivingPlace: () => {},
    go: (node) => history.push(node),
  });
  host.findIndexContrasts = () => [...'斑文対済対零外'];
  return { host, tx, history };
}
test('thread separates the carved sound family from the dictionary drawer', () => {
  const { host, history } = fixture();
  const entry = resolveLivingEntry('組', host);
  assert.equal(entry.kanjiSpec.spine, '且');
  assert.ok(!entry.familyChars.includes('織'));
  const [part] = host.findParts('組');
  assert.equal(part.title, '糸');
  assert.doesNotMatch(part.title + part.sub, /戠/);
  const siblings = host.findRadicalSiblings('糸', '組');
  assert.equal(siblings.map((x) => x.char).join(''), '織');
  assert.equal(siblings[0].meaning, 'weave');
  host.openPart('組', part);
  assert.equal(history[0].value, 120);
  assert.equal(history[0].form, '糸');
});
test('a visible part need not be the dictionary radical', () => {
  for (const jp of [true, false]) {
    const { host, history } = fixture(jp);
    const entry = resolveLivingEntry('静', host);
    assert.equal(entry.kanjiSpec.radical, '争');
    const parts = host.findParts('静');
    const official = parts.find((p) => p.radical);
    assert.equal(parts.find((p) => p.glyph === '争').radical, false);
    assert.equal(official.glyph, '青');
    assert.equal(host.getKanji('静').radChar, '靑');
    assert.equal(
      host
        .findRadicalSiblings('靑', '静')
        .map((i) => i.char)
        .join(''),
      '青',
    );
    host.openPart('静', official);
    assert.equal(history[0].value, 174);
    assert.equal(history[0].form, '青');
  }
});
test('no guesses for unknown indices', () => {
  const { host, history } = fixture();
  for (const char of ['零', '無']) {
    assert.equal(host.describePart(char), null);
    assert.equal(indexComparison(resolveLivingEntry(char, host), host), null);
    host.openPart(char, null);
  }
  assert.equal(history.length, 0);
  assert.equal(host.findRadicalSiblings('馬', '駅').length, 0);
});
