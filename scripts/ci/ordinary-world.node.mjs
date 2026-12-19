import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptedReadings,
  cardIdentity,
  resolveLivingEntry,
  indexComparison,
} from '../../prototypes/corridor/living-world/lw-data.mjs';

const radicalBases = {
  2: '丨',
  9: '人',
  30: '口',
  37: '大',
  39: '子',
  41: '寸',
  67: '文',
  72: '日',
  74: '月',
  75: '木',
  85: '水',
  128: '耳',
  130: '肉',
  163: '邑',
  169: '門',
  170: '阜',
  174: '靑',
  182: '風',
  187: '馬',
};
const variants = { 9: '亻', 85: '氵', 130: '⺼', 163: '阝', 170: '阝' };
const radInfo = Object.fromEntries(
  Object.entries(radicalBases).map(([id, c]) => [id, { n: +id, c, var: variants[id] }]),
);
// Reduced real component rows. Ranking is intentionally synthetic.
const row = (rad, parts, m, kr = 3, extra = {}) => ({
  rad,
  parts: [...parts],
  m,
  kr,
  kk: '8級',
  st: 10,
  on: [],
  kun: [],
  ...extra,
});
const kanji = {
  文: row(67, '亠乂', 'Sentence', 1, { on: ['ブン', 'モン'], kun: ['ふみ', 'あや'] }),
  斑: row(67, '王玉文亠乂', 'Spot', 7),
  斐: row(67, '非文亠乂', 'Beautiful', 8),
  対: row(41, '文亠乂寸', 'Vis-a-vis', 1),
  済: row(85, '氵水斉齊文亠乂二', 'Settle (debt, etc.)', 1),
  海: row(85, '氵水毎丿毋母', 'Sea'),
  氷: row(85, '水丶', 'Ice'),
  池: row(85, '氵水也乙', 'Pond'),
  中: row(2, '口丨', 'In'),
  問: row(30, '門口', 'Question'),
  聞: row(128, '門耳', 'Hear'),
  門: row(169, '', 'Gate'),
  開: row(169, '門开幵干十', 'Open'),
  院: row(170, '阜完宀冖元二儿八', 'Institute'),
  陸: row(170, '阜坴土儿八丿', 'Land'),
  部: row(163, '咅立亠口邑', 'Section'),
  都: row(163, '者耂老土日邑', 'Metropolis'),
  肝: row(130, '月肉干十', 'Liver'),
  腕: row(130, '月肉宛宀冖夗夕卩', 'Arm'),
  服: row(74, '月肉卩又', 'Clothing'),
  月: row(74, '', 'Moon'),
  風: row(182, '几丿虫中口丨', 'Wind'),
  字: row(39, '宀冖子', 'Character'),
  学: row(39, '冖子', 'Study', 1, { on: ['ガク'], kun: ['まな.ぶ'] }),
  林: row(75, '木', 'Grove'),
  青: row(174, '龶月', 'Blue'),
  人: row(9, '', 'Person'),
  日: row(72, '', 'Day'),
  沸: row(85, '氵水弗弓丿丨', 'Seethe', 9, { on: ['フツ'], kun: ['わ.く', 'わ.かす'] }),
  騰: row(187, '月肉駦龹二人馬灬', 'Leaping up', 9, { on: ['トウ'], kun: ['あが.る'] }),
  大: row(37, '', 'Large', 1, { on: ['ダイ'], kun: ['おお'] }),
  今: row(9, '人一', 'Now', 2, { on: ['コン'], kun: ['いま'] }),
  // Synthetic missing-index row. No 辶 / 日 / 木 may be chosen by familiarity or default.
  未: row(null, '木', 'Unknown'),
  作: row(9, '亻人乍丿', 'Make'),
};
const dict = {
  作文: { r: 'さくぶん', m: ['writing (an essay, prose, etc.)', 'composition'], jlpt: 'N5' },
  今日: { r: 'きょう', m: ['today'] },
  大人: { r: 'おとな', m: ['adult'] },
  学校: { r: 'がっこう', m: ['school'] },
  沸騰: { r: 'ふっとう', m: ['boiling'] },
  開く: { r: 'ひらく', m: ['to open'], alt: '拓く' },
};
import { corridorDeclarations } from '../../tools/corridor-declarations.mjs';
import { learnerGlosses } from '../../prototypes/corridor/modules/word-guide.mjs';
import { kanjiExampleWord } from '../../prototypes/corridor/modules/kanji-example-words.mjs';
const actualHost = [
  corridorDeclarations('corridor.js', [
    'livingWorldHost',
    'beginnerWords',
    'livingWordFor',
    'practiceExampleRows',
  ]),
  corridorDeclarations('modules/library.mjs', ['kanjiPartsDeep']),
  'livingWorldHost()',
].join('\n');
function inventoryHost(D, ja = false) {
  // These inventory fixtures carry a numbered index, not the position of a part in its stroke data.
  const classical = new Map(Object.entries(D.kanji).map(([c, k]) => [c, k.rad]));
  const api = vm.runInNewContext(actualHost, {
    D,
    learnerGlosses,
    kanjiReferenceRows: () => ({ classical }),
    tx: (jp, en) => (ja ? jp : en),
    kanjiExampleWord,
    mainParts: (c) => D.kanji[c]?.parts || [],
    radicalInKanji: () => null,
  });
  // Keep all the index-only checks. No positional hints are supplied to the resolver.
  delete api.describePart;
  return api;
}
function make(ja = false) {
  return inventoryHost(
    { kanji, radInfo, dict, words: {}, kanjiWords: { 文: ['作文'] }, strokes: {} },
    ja,
  );
}
const host = make(),
  read = (c) => resolveLivingEntry(c, host);
const siblings = (c, form = radInfo[kanji[c].rad]?.c) =>
  Array.from(host.findRadicalSiblings(form, c, 4), (x) => x.char);
const points = (e) => [...e.familyChars];

describe('Ordinary Living World relationships', () => {
  it('keeps dictionary radical and flat shape matches separate', () => {
    assert.deepEqual(siblings('文'), ['斑', '斐']);
    assert.deepEqual(points(read('文')), ['文', '斑', '斐']);
    assert.ok(siblings('門').includes('開'));
    assert.ok(!siblings('門').includes('問'));
    assert.ok(!siblings('門').includes('聞'));
    assert.deepEqual(siblings('風'), []);
    assert.deepEqual(points(read('風')), ['風']);
  });
  it('matches the numbered index even when two glyphs look alike', () => {
    for (const [base, same, other, variant] of [
      ['部', '都', '院', '阝'],
      ['院', '陸', '部', '阝'],
      ['肝', '腕', '服', '月'],
      ['海', '氷', '文', '氵'],
    ]) {
      assert.ok(siblings(base, variant).includes(same));
      assert.ok(!siblings(base, variant).includes(other));
      const rail = points(read(base));
      assert.ok(rail.includes(same));
      assert.ok(!rail.includes(other));
    }
  });
  it('never promotes a familiar part into the official index or a flat list into a diagram', () => {
    for (const key of [...'文中海字林問聞部院肝服青風']) {
      const entry = read(key),
        actual = radInfo[kanji[key].rad];
      // A separately sourced display variant may be shown beside the base.
      const base = entry.indexRadical?.char || entry.radical?.char;
      assert.equal(base, actual.c, key);
      assert.equal(entry.kanjiSpec.spine || '', '', key);
      assert.doesNotMatch(
        entry.kanjiSpec.story,
        /gives .*core meaning|anchors the meaning|keeps this same color/i,
        key,
      );
    }
    const unknown = read('未');
    assert.equal(unknown.kanjiSpec.radical || '', '');
    assert.deepEqual(points(unknown), ['未']);
  });
  it('guards even a host with duplicates, mixed candidates, or a stale candidate index', () => {
    const mixed = {
      ...host,
      findRadicalSiblings: () => [...'対斑斑済斐文'].map((char) => ({ char })),
    };
    const entry = resolveLivingEntry('文', mixed);
    assert.deepEqual(points(entry), ['文', '斑', '斐']);
  });
  it('preserves curated components apart from the ordinary index', () => {
    for (const c of '織職識') {
      assert.equal(read(c).kanjiSpec.spine, '戠');
      assert.ok(!points(read(c)).includes('組'));
    }
    assert.equal(read('組').kanjiSpec.spine, '且');
    assert.equal(read('組織').primaryKanji, '織');
    assert.equal(read('組織').reading, 'そしき');
  });
});

describe('Whole word and labels', () => {
  it('does not cut a lexical sense at an internal comma', () => {
    assert.equal(host.findBeginnerWord('文')?.meaning, 'writing (an essay, prose, etc.)');
    assert.ok(read('文').kanjiSpec.story.includes('作文'));
    assert.ok(read('文').kanjiSpec.story.includes('さくぶん'));
    assert.ok(resolveLivingEntry('文', make(true)).kanjiSpec.story.includes('作文'));
    assert.doesNotMatch(
      resolveLivingEntry('文', make(true)).kanjiSpec.story,
      /gives|anchors|everyday|known|writing/i,
    );
  });
  it('rejects an unrelated example even if the candidate list is stale', () => {
    const bad = {
      ...host,
      findBeginnerWord: () => ({ word: '学校', reading: 'がっこう', meaning: 'school' }),
    };
    const e = resolveLivingEntry('文', bad);
    assert.ok(!e.beginnerWord);
    assert.ok(!e.kanjiSpec.story.includes('学校'));
  });
  it('keeps whole-word readings and glosses separate from the first known glyph', () => {
    for (const [term, reading] of [
      ['今日', 'きょう'],
      ['大人', 'おとな'],
      ['学校', 'がっこう'],
      ['開く', 'ひらく'],
      ['沸騰', 'ふっとう'],
    ]) {
      const e = read(term);
      assert.equal(e.term, term);
      assert.equal(e.reading, reading);
      assert.deepEqual(cardIdentity(e), { kind: 'word', id: term });
      assert.deepEqual(acceptedReadings(e), [reading]);
    }
    const absent = read('学校外');
    assert.deepEqual(acceptedReadings(absent), []);
    assert.notEqual(absent.meaning, 'Study');
    assert.notEqual(absent.wordSpec.meaning, 'Study');
    const noGloss = resolveLivingEntry('学校', {
      ...host,
      getWord: () => ({ reading: 'がっこう' }),
    });
    assert.notEqual(noGloss.meaning, 'Study');
  });
});

it('checks the full installed ordinary inventory and rejects all cross-index neighbours', () => {
  const read = (name) =>
    JSON.parse(
      readFileSync(
        new URL('../../prototypes/corridor/data/share_alike/' + name + '.json', import.meta.url),
      ),
    );
  const data = read('kanji').kanji,
    radicals = read('radicals214');
  const h = inventoryHost({ kanji: data, radInfo: radicals });
  const checked = new Set();
  let edges = 0;
  for (const [ch, rec] of Object.entries(data)) {
    const e = resolveLivingEntry(ch, h);
    if (e.tier === 2) continue;
    assert.ok(radicals[rec.rad]?.c, ch);
    assert.equal(e.radical.char, radicals[rec.rad].c, ch);
    assert.equal(e.kanjiSpec.spine, '', ch);
    assert.equal(e.kanjiSpec.radPos, null, ch);
    assert.equal(e.familyChars[0], ch);
    assert.equal(new Set(e.familyChars).size, e.familyChars.length);
    for (const neighbour of e.familyChars.slice(1)) {
      assert.equal(data[neighbour].rad, rec.rad, ch + ' / ' + neighbour);
      edges++;
    }
    checked.add(ch);
  }
  assert.equal(checked.size, 2573);
  assert.ok(edges > 7000, 'must preserve a useful, navigable index');
});

it('a similar written form becomes a counterexample only if its index differs', () => {
  // Compare these exact dictionary classifications without treating a visible 文
  // in 対 or 済 as a wrong answer to the separate shape question.
  const exercise = indexComparison(read('文'), { ...host, findIndexContrasts: () => ['対', '済'] });
  const filtered = indexComparison(read('文'), host);
  assert.ok(filtered);
  assert.equal(filtered.answer, '斑');
  for (const option of filtered.choices)
    if (option.char !== filtered.answer) {
      assert.ok(!kanji[option.char].parts.includes('文'));
      assert.notEqual(option.number, kanji.文.rad);
    }
  assert.equal(exercise.answer, '斑');
  assert.deepEqual(exercise.choices.map((x) => x.char).sort(), ['斑', '対', '済'].sort());
  assert.equal(exercise.choices.find((x) => x.char === '対').radical, '寸');
  assert.equal(exercise.choices.find((x) => x.char === '済').radical, '水');
  assert.equal(indexComparison(read('風'), host), null);
  assert.equal(indexComparison(read('未'), host), null);
  assert.equal(indexComparison(read('職'), host), null);
  const stale = { ...host, findIndexContrasts: () => ['斑', '文', '対', '対', '未', '斐'] };
  assert.equal(indexComparison(read('文'), stale), null);
});

it('the actual index gives exactly one defensible choice across distant families', () => {
  const read = (name) =>
    JSON.parse(
      readFileSync(
        new URL('../../prototypes/corridor/data/share_alike/' + name + '.json', import.meta.url),
      ),
    );
  const kanji = read('kanji').kanji,
    radInfo = read('radicals214');
  const live = inventoryHost({ kanji, radInfo });
  const sample = [
    ...new Set([
      ...'文院部都服肝門問聞海雨村行橋語力風',
      ...Object.keys(kanji).filter((k, i) => i % 41 === 3),
    ]),
  ];
  const positions = new Set();
  let count = 0;
  for (const char of sample) {
    const entry = resolveLivingEntry(char, live);
    const exercise = indexComparison(entry, live);
    if (!exercise) {
      assert.ok(entry.tier === 2 || entry.familyChars.length === 1, char);
      continue;
    }
    const choices = exercise.choices;
    assert.equal(choices.length, 3);
    assert.equal(new Set(choices.map((c) => kanji[c.char].rad)).size, 3);
    assert.ok(!choices.some((c) => c.char === char));
    for (const choice of choices) assert.equal(choice.radical, radInfo[kanji[choice.char].rad].c);
    const valid = choices.filter((c) => kanji[c.char].rad === kanji[char].rad);
    assert.equal(valid.length, 1);
    assert.equal(valid[0].char, exercise.answer);
    positions.add(choices.indexOf(valid[0]));
    count++;
  }
  assert.ok(count >= 50);
  assert.equal(positions.size, 3);
});

it('parts loaded after opening reconstruct the comparison without changing a pending answer', () => {
  let ready = false;
  const gradual = {
    ...host,
    getKanji(ch) {
      const rec = host.getKanji(ch);
      return ready || !rec ? rec : { ...rec, rad: null, radChar: '' };
    },
  };
  const entry = resolveLivingEntry('文', gradual);
  assert.deepEqual(entry.familyChars, ['文']);
  assert.equal(indexComparison(entry, gradual), null);
  const before = JSON.stringify(entry);
  ready = true;
  assert.equal(indexComparison(entry, gradual)?.answer, '斑');
  assert.equal(JSON.stringify(entry), before);
});
