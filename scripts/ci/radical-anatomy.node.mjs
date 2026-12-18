import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { describeRadical } from '../../prototypes/corridor/modules/kanji-parts.mjs';
import {
  groupRadicalMembers,
  isCoreN5ToN3,
  kanjiSemanticEquation,
  radicalConfusableTwins,
  radicalHeroStrokes,
  radicalOriginStages,
  radicalStrokeIndices,
  savedWordsByKanji,
} from '../../prototypes/corridor/modules/radical-anatomy.mjs';

const load = (path) => readFileSync(new URL('../../prototypes/corridor/' + path, import.meta.url), 'utf8');
const strokesFile = JSON.parse(load('data/share_alike/strokes.json'));
const strokes = strokesFile.strokes;
const kmeta = strokesFile.meta;
const kanjiFile = JSON.parse(load('data/share_alike/kanji.json'));
const kanji = kanjiFile.kanji;
const radicals = kanjiFile.radicals;
const radInfo = JSON.parse(load('data/share_alike/radicals214.json'));
const extra = JSON.parse(load('data/share_alike/reference-extra.json'));
const words = JSON.parse(load('data/share_alike/words.json')).words;
const classicalMap = new Map(extra.kanjiFacts.map(([c, , n]) => [c, n]));

const BANNED_INTERNAL_RE = /\b(?:kvg:|kanjivg-|example-shard-|kanjidic2:|part:)/iu;

test('radical-anatomy.mjs stays a pure zero-import leaf', () => {
  const src = load('modules/radical-anatomy.mjs');
  assert.doesNotMatch(src, /^\s*import\s+/mu);
  assert.doesNotMatch(src, /^\s*export\s+[^;]*\s+from\s+/mu);
  assert.doesNotMatch(src, /\bimport\s*\(/u);
});

test('Upgrade 1: KanjiVG stroke highlighting hits 100% of 厂, 广, and 尸 kanji with strokes', () => {
  for (const [num, glyph, expectedCount] of [
    [27, '厂', 81],
    [53, '广', 36],
    [44, '尸', 43],
  ]) {
    const rad = describeRadical(radInfo[num]);
    const cMembers = extra.kanjiFacts.filter(([c, , n]) => n === num && kanji[c] && c !== glyph).map(([c]) => c);
    const inside = (radicals[glyph]?.kanji || []).filter((c) => !cMembers.includes(c) && c !== glyph && kanji[c]);
    const all = [...new Set([...cMembers, ...inside])];
    let matched = 0;
    for (const c of all) {
      if (!strokes[c]) continue;
      const idx = radicalStrokeIndices(c, strokes[c], rad, { isClassical: cMembers.includes(c) });
      assert(idx.length >= 2, `${glyph} failed to highlight ${c}`);
      assert(idx.every((i) => Number.isInteger(i) && i >= 0 && i < strokes[c].length), `${c} index bounds`);
      matched++;
    }
    assert.equal(matched, expectedCount, `${glyph} matched count`);
  }

  const rad27 = describeRadical(radInfo[27]);
  const rad53 = describeRadical(radInfo[53]);
  // True 厂 kanji
  assert.deepEqual(radicalStrokeIndices('原', strokes['原'], rad27, { isClassical: true }), [0, 1]);
  assert.deepEqual(radicalStrokeIndices('厚', strokes['厚'], rad27, { isClassical: true }), [0, 1]);
  assert.deepEqual(radicalStrokeIndices('厳', strokes['厳'], rad27, { isClassical: true }), [3, 4]);
  // Nested & 反 sub-family
  assert.deepEqual(radicalStrokeIndices('岸', strokes['岸'], rad27, { isClassical: false }), [3, 4]);
  assert.deepEqual(radicalStrokeIndices('坂', strokes['坂'], rad27, { isClassical: false }), [3, 4]);
  assert.deepEqual(radicalStrokeIndices('飯', strokes['飯'], rad27, { isClassical: false }), [8, 9]);
  // Visual cousin 店: on 厂 page, strokes [1, 2] glow while top dot [0] stays distinct; on 广 page all 3 [0, 1, 2] glow
  assert.deepEqual(radicalStrokeIndices('店', strokes['店'], rad27, { isClassical: false }), [1, 2]);
  assert.deepEqual(radicalStrokeIndices('店', strokes['店'], rad53, { isClassical: true }), [0, 1, 2]);

  // Verbatim non-Joyo true-radical members (庄, 庇, 廛 on 广; 尹, 屎 on 尸) also highlight cleanly
  const rad44 = describeRadical(radInfo[44]);
  for (const ch of ['庄', '庇', '廛']) {
    const p = radicalHeroStrokes(ch, null, strokes);
    assert(p && p.length >= 6, `verbatim KanjiVG paths for ${ch}`);
    assert.deepEqual(radicalStrokeIndices(ch, p, rad53, { isClassical: true }), [0, 1, 2], `${ch} highlights all 3 广 strokes`);
  }
  for (const ch of ['尹', '屎']) {
    const p = radicalHeroStrokes(ch, null, strokes);
    assert(p && p.length >= 4, `verbatim KanjiVG paths for ${ch}`);
    assert(radicalStrokeIndices(ch, p, rad44, { isClassical: true }).length >= 3, `${ch} highlights 尸 strokes`);
  }
});

test('Upgrade 2: Hero stroke paths, origin stages, and confusable twins for 厂, 广, and 尸', () => {
  assert.equal(radicalHeroStrokes('厂', null, strokes)?.length, 2);
  assert.equal(radicalHeroStrokes('广', null, strokes)?.length, 3);
  assert.equal(radicalHeroStrokes('尸', null, strokes)?.length, 3);

  const stages27 = radicalOriginStages(27, describeRadical(radInfo[27]));
  assert.deepEqual(
    stages27.map((s) => s.id),
    ['modern', 'oracle', 'seal'],
  );
  assert(stages27[1].paths.length >= 1 && stages27[2].paths.length >= 1);
  assert(stages27.every((s) => s.noteEn && s.noteJa && !BANNED_INTERNAL_RE.test(s.noteEn)));

  const twins27 = radicalConfusableTwins(27, radInfo);
  assert.deepEqual(
    twins27.map((t) => t.glyph),
    ['广', '尸'],
  );
  assert.match(twins27[0].hintEn, /madare/i);
  assert.match(twins27[0].hintEn, /\+top dot/i);
  assert.match(twins27[1].hintEn, /shikabane/i);

  // Reciprocal links back to 厂
  assert(radicalConfusableTwins(53, radInfo).some((t) => t.number === 27));
  assert(radicalConfusableTwins(44, radInfo).some((t) => t.number === 27));
});

test('Upgrade 3: 厂 structural grouping cleanly separates True Radical, Nested, 反 Sub-Family, and 广 Visual Cousins', () => {
  const rad27 = describeRadical(radInfo[27]);
  const c27 = extra.kanjiFacts.filter(([c, , n]) => n === 27 && kanji[c] && c !== '厂').map(([c]) => c);
  const everyday = c27.filter((c) => kmeta[c]?.jlpt);
  const rest = c27.filter((c) => !everyday.includes(c));
  const inside = radicals['厂'].kanji.filter((c) => !c27.includes(c) && c !== '厂' && kanji[c]);

  const clusters = groupRadicalMembers({
    rad: rad27,
    chars: c27,
    everyday,
    rest,
    inside,
    left: [],
    foot: [],
    elsewhere: everyday,
    kanjiMap: kanji,
    classicalMap,
  });

  assert.equal(clusters.length, 4);
  assert.equal(clusters[0].titleEn, 'True Radical (がんだれ)');
  assert.equal(clusters[1].titleEn, 'Nested Component');
  assert.equal(clusters[2].titleEn, 'Shared Sub-Family (反)');
  assert.equal(clusters[3].titleEn, 'Visual Cousins (广 まだれ)');

  // Verify specific memberships from spec
  for (const ch of ['原', '厚', '厳', '厘', '厄']) assert(clusters[0].chars.includes(ch), `${ch} in True Radical`);
  for (const ch of ['岸', '炭', '灰']) assert(clusters[1].chars.includes(ch), `${ch} in Nested Component`);
  for (const ch of ['坂', '板', '返', '飯', '販']) assert(clusters[2].chars.includes(ch), `${ch} in 反 Sub-Family`);
  for (const ch of ['店', '広', '度', '庫']) assert(clusters[3].chars.includes(ch), `${ch} in Visual Cousins`);

  // No overlap and zero dropped kanji
  const flat = clusters.flatMap((cl) => cl.chars);
  assert.equal(flat.length, new Set(flat).size, 'no duplicate kanji across clusters');
  assert.equal(flat.length, c27.length + inside.length, 'every kanji preserved');
  // True 厂 and Nested must never contain 广 kanji
  for (const ch of [...clusters[0].chars, ...clusters[1].chars, ...clusters[2].chars]) {
    assert(!(kanji[ch]?.parts || []).includes('广'), `${ch} leaked a 广 kanji out of Visual Cousins`);
  }
});

test('Upgrade 4: Curated semantic equations cover 100% of 厂, 广, and 尸 with clean fallback for others', () => {
  for (const [num, glyph] of [
    [27, '厂'],
    [53, '广'],
    [44, '尸'],
  ]) {
    const rad = describeRadical(radInfo[num]);
    const cMembers = extra.kanjiFacts.filter(([c, , n]) => n === num && kanji[c] && c !== glyph).map(([c]) => c);
    const inside = (radicals[glyph]?.kanji || []).filter((c) => !cMembers.includes(c) && c !== glyph && kanji[c]);
    for (const c of new Set([...cMembers, ...inside])) {
      for (const lang of ['en', 'ja']) {
        const eq = kanjiSemanticEquation(c, rad, { kanjiMap: kanji, lang });
        assert(eq?.curated, `missing curated equation for ${c} (${lang})`);
        assert(eq.text.includes('→'), `equation for ${c} missing arrow`);
        assert(!BANNED_INTERNAL_RE.test(eq.text), `banned internal id in equation for ${c}`);
      }
    }
  }
  const gen = kanjiSemanticEquation('原', describeRadical(radInfo[27]), { kanjiMap: kanji, lang: 'en' });
  assert.match(gen.text, /厂 cliff \+ 泉 spring →/u);

  const fallback = kanjiSemanticEquation('明', describeRadical(radInfo[72]), {
    kanjiMap: kanji,
    mainPartsFn: (ch) => kanji[ch]?.parts || [],
    shortMeaningFn: (ch, rec) => String(rec?.m || '').toLowerCase(),
    lang: 'en',
  });
  assert(fallback && fallback.text.includes('日') && fallback.text.includes('月'));
});

test('Upgrade 5: Learner lens classification (N5–N3 Core & My Saved Words) stays read-only and accurate', () => {
  const D = { kmeta, words };
  assert.equal(isCoreN5ToN3('原', D), true);
  assert.equal(isCoreN5ToN3('店', D), true);
  assert.equal(isCoreN5ToN3('坂', D), true);
  assert.equal(isCoreN5ToN3('岸', D), true);
  assert.equal(isCoreN5ToN3('厘', D), false);
  assert.equal(isCoreN5ToN3('厓', D), false);

  const S = {
    stack: [{ t: 'word', id: '原稿' }, { t: 'kanji', id: '原' }],
    taken: [
      { t: 'word', id: '原因', ts: 200 },
      { t: 'word', id: '原稿', ts: 100 },
      { t: 'word', id: '店員', ts: 150 },
      { t: 'kanji', id: '厚', ts: 50 },
    ],
    lists: {
      reading: [{ t: 'word', id: '反対', ts: 300 }],
    },
  };
  const before = JSON.stringify(S);
  const map = savedWordsByKanji(S);
  assert.equal(JSON.stringify(S), before, 'savedWordsByKanji must never mutate learner state');
  // Breadcrumb word 原稿 is prioritized first for 原
  assert.deepEqual(map.get('原')?.words, ['原稿', '原因']);
  assert.deepEqual(map.get('店')?.words, ['店員']);
  assert.deepEqual(map.get('反')?.words, ['反対']);
  assert.equal(map.get('厚')?.direct, true);
  assert.equal(map.has('厄'), false);
});
