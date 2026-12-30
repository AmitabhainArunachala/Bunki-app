/* global URL, process */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { buildPosterData, ORDER_MODES } from '../prototypes/corridor/poster/poster-data.mjs';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

// Deliberately limited dictionaries. 情 is restricted to one of its listed on-readings
// to catch silent loss of voicing. None of these fixtures is a learner record.
function fixture() {
  const rec = (c, rad, part, ...on) => ({ c, rad, m: c, st: 12, kr: 5, on, parts: [...part] });
  const records = [
    rec('戠', 62, '', 'ショク', 'シキ', 'シ'),
    rec('職', 128, '耳戠', 'ショク', 'ソク'),
    rec('織', 120, '糸戠', 'ショク', 'シキ'),
    rec('識', 149, '言戠', 'シキ'),
    rec('組', 120, '糸且', 'ソ'),
    rec('且', 1, '', 'ショ', 'ソ', 'ショウ'),
    rec('祖', 113, '且', 'ソ'),
    rec('租', 115, '禾且', 'ソ'),
    rec('青', 174, '', 'セイ', 'ショウ'),
    rec('清', 85, '青', 'セイ', 'ショウ', 'シン'),
    rec('晴', 72, '日青', 'セイ'),
    rec('精', 119, '米青', 'セイ', 'ショウ'),
    rec('情', 61, '青', 'ジョウ'),
    rec('請', 149, '言青', 'セイ', 'シン', 'ショウ'),
    rec('生', 100, '', 'セイ', 'ショウ'),
    rec('文', 67, '', 'ブン', 'モン'),
    rec('蚊', 142, '虫文', 'ブン'),
    rec('紋', 120, '糸文', 'モン'),
  ];
  return buildPosterData({
    getAllKanji: () => Object.fromEntries(records.map((r) => [r.c, r])),
    getKanjiStanding: (ch) => ({ kept: ch === '職', started: ch === '職' }),
  });
}

function lines(dataRef, selectedChar, relationLens = 'sound') {
  const src = readFileSync(
    new URL('../prototypes/corridor/poster/poster-canvas.mjs', import.meta.url),
    'utf8',
  );
  const a = src.indexOf('  function recomputeRelations('),
    b = src.indexOf('\n  function ', a + 8);
  assert.ok(a >= 0 && b > a);
  const relationMap = new Map();
  vm.runInNewContext(src.slice(a, b) + '\nrecomputeRelations()', {
    selectedChar,
    relationLens,
    dataRef,
    relationMap,
    relationFocusChar: null,
    relationFocusLens: null,
    vividColor: () => '',
    visibleTiles: [],
  });
  return relationMap;
}

test('shape, dictionary radical, sound and whole word remain separate', () => {
  const d = fixture();
  assert.equal(d.byChar.get('組').radNum, d.byChar.get('織').radNum);
  assert.ok(!d.byChar.get('組').parts.includes('戠'));
  assert.equal(lines(d, '組', 'parts').has('戠'), false);
  assert.equal(lines(d, '組').has('戠'), false);
  assert.equal(lines(d, '戠').has('組'), false);
  assert.equal(lines(d, '組').get('且').label, 'そ');
  assert.equal(lines(d, '組', 'words').size, 0);
  assert.ok(lines(d, '文', 'parts').has('紋') && lines(d, '文', 'parts').has('蚊'));
  assert.equal(lines(d, '蚊').has('紋'), false);
});

test('a connective glyph with two readings is not a transitive sound relation', () => {
  const d = fixture();
  const family = d.readingFamily('職');
  assert.equal(family.core, '戠');
  assert.deepEqual(family.members.map((m) => m.char).sort(), [...'職織戠'].sort());
  assert.equal(family.sound, 'しょく');
  assert.equal(d.byChar.get('職').phoneticSound, 'しょく');
  assert.equal(d.byChar.get('識').phoneticSound, 'しき');
  assert.deepEqual(d.readingFamily('織').readingsByChar.get('職'), ['しょく']);
  assert.deepEqual(d.readingFamily('織').readingsByChar.get('識'), ['しき']);
  assert.equal(d.readingFamily('生'), null);
  assert.equal(d.readingFamily('?'), null);
  assert.equal(lines(d, '識').has('職'), false);
  assert.equal(lines(d, '職').has('識'), false);
  assert.equal(lines(d, '識').get('織').label, 'しき');
  assert.equal(lines(d, '織').get('職').label, 'しょく');
});

test('keep dakuten and exact per-edge readings, with an attested written part', () => {
  const d = fixture();
  assert.equal(lines(d, '青').has('情'), false);
  assert.equal(lines(d, '青').has('生'), false);
  assert.equal(lines(d, '青', 'parts').has('情'), true);
  assert.equal(d.byChar.get('情').phoneticCore, null);
  assert.equal(d.readingFamily('情'), null);
  assert.equal(lines(d, '晴').get('請').label, 'せい');
  assert.deepEqual(lines(d, '清').get('請').label.split('・').sort(), ['せい', 'しょう'].sort());
  for (const it of d.items)
    for (const [ch, edge] of lines(d, it.char)) {
      assert.notEqual(ch, it.char);
      const family = d.readingFamily(it.char),
        match = d.byChar.get(ch);
      const shared = family.readingsByChar.get(ch);
      assert.ok(shared.length && edge.label === shared.join('・'));
      for (const reading of shared) {
        for (const glyph of [it, match, d.byChar.get(family.core)])
          assert.ok(glyph.on.includes(reading));
      }
      for (const glyph of [it, match])
        assert.ok(glyph.char === family.core || glyph.parts.includes(family.core));
    }
});

test('frontier only cites a shared reading, without promoting anyone into review', () => {
  const d = fixture();
  d.syncSrs();
  assert.equal(d.byChar.get('識').isFrontier, false);
  assert.match(d.byChar.get('織').frontierReason, /しょく/);
  assert.doesNotMatch(d.byChar.get('織').frontierReason, /しき|verified|keisei/i);
  assert.equal(d.byChar.get('織').kanjiStudy.enrolled, false);
  assert.equal(d.srsCounts.enrolled, 1);
  assert.doesNotMatch(
    JSON.stringify(ORDER_MODES.find((x) => x.id === 'phonetic')),
    /音符|verified|keisei/i,
  );
});

// Row L01: one list says which kanji belongs to which Kanken level, the Wall's (sky/star7/wall.json).
const read = (path) =>
  JSON.parse(readFileSync(new URL(`../prototypes/corridor/${path}`, import.meta.url), 'utf8'));

test('the Wall’s list gives the level of a kanji, the kanji of a level and their numbers', async () => {
  const { kankenList } = await import('../prototypes/corridor/modules/kanji-levels.mjs');
  const wall = read('sky/star7/wall.json');
  const list = kankenList(wall);
  assert.equal(kankenList(wall), list, 'one list is read once');
  assert.deepEqual(list.levels, wall.wall.levels);
  assert.equal(list.total, [...wall.wall.chars].length);
  let sum = 0;
  for (const level of list.levels) {
    const kanji = list.kanjiOf(level);
    assert.ok(kanji.length, level);
    assert.ok(
      kanji.every((c) => list.levelOf(c) === level),
      level,
    );
    sum += kanji.length;
  }
  assert.equal(sum, list.total);
  assert.equal(list.levelOf('一'), '10級');
  assert.equal(list.levelOf('芸'), '7級');
  assert.equal(list.levelOf('剝'), '2級');
  // a form the list does not have is in no level
  assert.equal(list.levelOf('剥'), null);
  assert.equal(list.has('剥'), false);
  assert.deepEqual(list.kanjiOf('配当外'), []);
  // before the list is there nothing is said, and nothing is guessed
  for (const none of [undefined, null, {}, { wall: {} }, { wall: { chars: '' } }])
    assert.equal(kankenList(none), null);
});

/** Me's rows, by the real function over an invented record, with and without the Wall's list. */
async function meRows(wall, taken) {
  const { corridorDeclarations } = await import('./corridor-declarations.mjs');
  const { kankenList } = await import('../prototypes/corridor/modules/kanji-levels.mjs');
  const S = { taken, srs: {}, suspended: {} };
  for (const { t, id } of taken) S.srs[`${t}:${id}`] = { state: 2 };
  return vm
    .runInNewContext(
      `${corridorDeclarations('modules/learner.mjs', ['meListMissing', 'meHorizons'])}\nmeHorizons([])`,
      {
        S,
        D: { wall, kanken: { 一: { kk: '10級' } } },
        kankenList,
        ME_DECKS: [],
        ME_FIELDS: [],
        tx: (ja, en) => en,
        meNum: (n) => n.toLocaleString('en-US'),
        srsKey: (t, id) => `${t}:${id}`,
        owns: (o, k) => Object.prototype.hasOwnProperty.call(o, k),
      },
    )
    .find(({ id }) => id === 'kanken');
}

test('Me counts the kanji of the Kanken levels by the Wall’s list, and says nothing before it is there', async () => {
  const wall = read('sky/star7/wall.json');
  const taken = [
    { t: 'kanji', id: '芸' },
    { t: 'word', id: '一人', label: '一人' },
    { t: 'kanji', id: '剥' },
  ];
  const row = await meRows(wall, taken);
  assert.equal(row.of, [...wall.wall.chars].length);
  assert.equal(row.n, 3, '芸, 一 and 人; 剥 is in no level');
  assert.equal(row.met, 3);
  assert.equal(row.counting, false);
  const waiting = await meRows(undefined, taken);
  assert.equal(waiting.counting, true);
  assert.equal(waiting.of, null);
  assert.equal(waiting.n, 0);
});
