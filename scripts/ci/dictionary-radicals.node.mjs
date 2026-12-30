// Stage beside radical-index.mjs for the pure fixture. Optional argv[2] is
// prototypes/corridor/data/share_alike for an exhaustive edition contract.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRadicalIndex } from '../../prototypes/corridor/modules/radical-index.mjs';

const radInfo = Object.fromEntries(
  [
    [30, '口', 'くち', 'くちへん', 'left'],
    [31, '囗', 'くにがまえ', 'くにがまえ', 'enclosure'],
    [32, '土', 'つち', 'つちへん', 'left'],
    [33, '士', 'さむらい', 'さむらい', 'standalone'],
    [72, '日', 'ひ', 'ひへん', 'left'],
    [74, '月', 'つき', 'つきへん', 'left'],
    [85, '水', 'みず', 'さんずい', 'left', '氵'],
    [130, '肉', 'にく', 'にくづき', 'left', '⺼'],
    [163, '邑', 'おおざと', 'おおざと', 'right', '阝'],
    [164, '酉', 'ひよみのとり', 'とりへん', 'left'],
    [170, '阜', 'おか', 'こざとへん', 'left', '阝'],
  ].map(([n, c, base, name, posEn, variant]) => [n, { n, c, base, name, posEn, var: variant }]),
);

function row(c, n, st, skip, alt) {
  return [
    c,
    {
      character_form: c,
      strokeCounts: [st],
      radicals: { classical: n, nelson_c: alt },
      queryCodes: { skip: [skip] },
    },
  ];
}
const entries = Object.fromEntries([
  row('場', 32, 12, '1-3-9'),
  row('土', 32, 3, '4-3-2'),
  row('型', 32, 9, '2-6-3'),
  row('報', 32, 12, '1-8-4'),
  row('時', 72, 10, '1-4-6'),
  row('地', 32, 6, '1-3-3'),
  row('壷', 33, 11, '2-3-8'),
  row('士', 33, 3, '4-3-2'),
  row('海', 85, 9, '1-3-6'),
  row('酒', 164, 10, '1-3-7', 85),
  row('都', 163, 11, '1-8-3'),
  row('陸', 170, 11, '1-3-8'),
  row('肝', 130, 7, '1-4-3'),
  row('月', 74, 4, '3-2-2'),
  row('塚', 32, 12, '1-3-9'),
  row('塚', 32, 13, '1-3-10'),
  row('𠮟', 30, 5, '1-3-2'),
  row('国', 31, 8, '3-3-5'),
]);
const fixture = {
  kanjiIndexes: { schemaVersion: 1, counts: { entries: 10384 }, entries },
  kanji: {
    場: { rad: 32, parts: ['土'] },
    時: { rad: 72, parts: ['日', '寺', '土'] },
    壷: { rad: 32, parts: ['士', '土'] },
    酒: { rad: 85, parts: ['氵', '水', '酉'] },
    壴: { rad: 33 },
  },
  radInfo,
  radicals: { 土: { kanji: ['地', '場', '地'] } },
  partsGraph: {
    parts: [
      ['土', 'soil'],
      ['型', 'form'],
      ['圧', 'no-index'],
      ['海', 'sea'],
      ['水', 'water'],
    ].map(([literal, id]) => ({ literal, id })),
    relations: [
      { kind: 'component', from: 'form', to: 'soil' },
      { kind: 'component', from: 'no-index', to: 'soil' },
      { kind: 'component', from: 'sea', to: 'water' },
      { kind: 'phonetic', from: 'sea', to: 'soil' },
    ],
    aliases: { 氵: 'water' },
  },
};
test('radical identities, family membership and position from indexed kanji', () => {
  const before = JSON.stringify(fixture);
  const index = createRadicalIndex(fixture);
  assert.equal(index.complete, false); // a dishonest count is insufficient
  assert.equal(index.group(32).complete, false);
  assert.equal(index.group(32).total, 7);
  assert.deepEqual(index.group(32).chars, ['土', '地', '型', '報', '場', '塚', '塚']);
  assert.equal(index.forKanji('場').name, 'つちへん');
  assert.equal(index.forKanji('場').position, 'left');
  assert.equal(index.forKanji('場').display, '土');
  assert.equal(index.forKanji('場').base, 'つち');
  assert.equal(index.forKanji('場').glyph, '土');
  for (const ch of ['土', '型', '報']) {
    assert.equal(index.forKanji(ch).name, 'つち');
    assert.equal(index.forKanji(ch).position, null);
  }
  assert.equal(index.forKanji('海').display, '氵');
  assert.equal(index.forKanji('海').name, 'さんずい');
  assert.equal(index.forKanji('酒').number, 164);
  assert.equal(index.forKanji('酒').position, null);
  assert.equal(index.forKanji('壷').number, 33);
  assert.equal(index.forKanji('時').number, 72);
  assert.equal(index.forKanji('壴'), null);
  assert.equal(index.forKanji('肝').number, 130);
  assert.equal(index.forKanji('肝').name, 'にくづき');
  assert.equal(index.forKanji('月').number, 74);
  assert.equal(index.forKanji('陸').name, 'こざとへん');
  assert.equal(index.forKanji('陸').position, 'left');
  assert.equal(index.forKanji('都').name, 'おおざと');
  assert.equal(index.forKanji('都').position, 'right');
  assert.deepEqual(index.numbersFor('阝'), [163, 170]);
  assert.deepEqual(index.numbersFor('口'), [30]);
  assert.deepEqual(index.numbersFor('囗'), [31]);
  assert.deepEqual(index.numbersFor('月'), [74]);
  assert.deepEqual(index.numbersFor('⺼'), [130]);
  assert.deepEqual(index.group(30).chars, ['𠮟']);
  assert.deepEqual(index.shape('土').chars, ['地', '型', '時', '壷', '場']);
  assert.deepEqual(index.shape('土').outside, ['圧']);
  assert.deepEqual(index.shape('氵').chars, ['酒']); // no graph alias expansion to 水
  assert.deepEqual(index.shape('水').chars, ['海', '酒']);
  assert.equal(index.shape(''), null);
  assert.equal(index.forKanji('場面'), null);
  assert.equal(index.forKanji('__proto__'), null);
  assert.equal(index.forKanji('\uD800'), null);
  assert.deepEqual(index.numbersFor('toString'), []);
  for (const n of [null, 0, '32', NaN, 215, 1.5]) assert.equal(index.group(n), null);
  assert.equal(index.group(32), index.group(index.forKanji('場').number));
  assert.throws(() => index.group(32).chars.pop(), TypeError);
  assert.throws(() => index.numbersFor('阝').reverse(), TypeError);
  assert.throws(() => {
    index.forKanji('場').name = '土';
  }, TypeError);
  assert.throws(() => index.shape('土').chars.shift(), TypeError);
  assert.equal(JSON.stringify(fixture), before);
  assert.equal(createRadicalIndex({ kanji: fixture.kanji, radInfo }).forKanji('場'), null);
  for (const [ch, patch] of [
    ['場', { queryCodes: { skip: ['2-3-9'] } }],
    ['場', { queryCodes: { skip: ['1-8-4'] } }],
    ['場', { queryCodes: { skipMisclassification: [{ code: '1-3-9' }] } }],
    ['報', { queryCodes: { skip: ['1-3-9'] } }],
  ]) {
    const copy = { ...entries, [ch]: { ...entries[ch], ...patch } };
    const changed = createRadicalIndex({ radInfo, kanjiIndexes: { entries: copy } });
    assert.equal(changed.forKanji(ch).position, null);
  }
  const bad = createRadicalIndex({
    radInfo,
    kanjiIndexes: {
      entries: {
        場: { ...entries.場, character_form: '土' },
        壷: { ...entries.壷, radicals: { classical: '33' } },
        地: { ...entries.地, radicals: { classical: 32.5 } },
        土: { ...entries.土, radicals: { nelson_c: 32 } },
      },
    },
  });
  assert.equal(bad.coverage.numbered, 0);
  assert.equal(bad.coverage.invalid, 4);
  assert.equal(bad.complete, false);
});
if (process.argv[2]) {
  const load = (stem) => JSON.parse(readFileSync(join(process.argv[2], stem + '.json'), 'utf8'));
  const canonical = load('kanji-indexes'),
    reference = load('reference-extra');
  const { kanji, radicals } = load('kanji');
  const data = {
    kanji,
    radicals,
    radInfo: load('radicals214'),
    kanjiIndexes: canonical,
    referenceExtra: reference,
  };
  const idx = createRadicalIndex(data);
  assert.ok(idx.complete);
  assert.deepEqual(idx.coverage, { numbered: 10384, matchedFacts: true, invalid: 0 });
  const seen = new Set();
  const rows = canonical.entries;
  for (let n = 1; n <= 214; n++) {
    const group = idx.group(n);
    assert.ok(group.complete && group.total > 0 && group.total === group.chars.length);
    let previous = null;
    for (const ch of group.chars) {
      assert.equal(rows[ch].radicals.classical, n);
      assert.equal(idx.group(idx.forKanji(ch).number), group);
      assert.ok(!seen.has(ch));
      seen.add(ch);
      if (previous !== null) {
        const delta = rows[ch].strokeCounts[0] - rows[previous].strokeCounts[0];
        assert.ok(delta > 0 || (delta === 0 && ch.codePointAt(0) > previous.codePointAt(0)));
      }
      previous = ch;
    }
  }
  assert.equal(seen.size, 10384);
  for (const [ch, , n] of reference.kanjiFacts) assert.equal(idx.forKanji(ch).number, n);
  assert.equal(idx.group(32).total, 220);
  assert.equal(
    idx.group(32).chars.filter((ch) => idx.forKanji(ch).name === 'つちへん').length,
    161,
  );
  assert.equal(idx.group(75).total, 531);
  assert.equal(idx.group(85).total, 525);
  assert.ok(idx.group(32).chars.includes('塚') && idx.group(32).chars.includes('塚'));
  assert.equal(idx.forKanji('織').name, 'いとへん');
  assert.equal(idx.forKanji('識').name, 'ごんべん');
  assert.equal(idx.forKanji('職').name, 'みみへん');
  assert.equal(idx.forKanji('雨').name, 'あめ');
  assert.equal(idx.forKanji('雪').name, 'あめかんむり');
  assert.equal(idx.forKanji('門').name, 'もん');
  assert.equal(idx.forKanji('閑').name, 'もんがまえ');
  for (const [ch, n] of Object.entries({
    酒: 164,
    頼: 181,
    壷: 33,
    聞: 128,
    問: 30,
    化: 21,
    鳴: 196,
    文: 67,
    組: 120,
    場: 32,
    阝: 170,
  })) {
    assert.equal(idx.forKanji(ch).number, n);
  }
  assert.deepEqual(idx.numbersFor('阝'), [163, 170]);
  assert.ok(idx.shape('土').chars.includes('時') && !idx.group(32).chars.includes('時'));
  assert.ok(idx.shape('門').chars.includes('聞') && !idx.group(169).chars.includes('聞'));
  const conflicts = Object.entries(kanji).filter(
    ([ch, rec]) => seen.has(ch) && idx.forKanji(ch).number !== rec.rad,
  );
  assert.equal(conflicts.length, 57);
  for (const ch of '劦厽壴夋甶菐') assert.equal(idx.forKanji(ch), null);
  const altered = reference.kanjiFacts.map((row) =>
    row[0] === '場' ? ['場', row[1], 33, null] : row,
  );
  assert.equal(
    createRadicalIndex({ ...data, referenceExtra: { ...reference, kanjiFacts: altered } }).complete,
    false,
  );
}
