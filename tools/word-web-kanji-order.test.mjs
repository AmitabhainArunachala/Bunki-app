/* global URL */
/** John saw 職業 drawn with ぎょう on the left and しょく on the right: words.json lists many words' kanji out of
 * reading order (業 before 職). Builder C made the word web hang a word's kanji in reading order (wwKanjiOf); this
 * guards it over every such word in the data (owed repair 5, 2026-11-10: proved on the screen, kept by this test).
 * The web hangs the first kanji on the left branch (WW_KANJI_ANGLES), so reading order is left to right. */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, test } from 'vitest';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';

const json = (path) => JSON.parse(readFileSync(new URL(path, CORRIDOR), 'utf8'));
const D = {
  words: json('data/share_alike/words.json').words,
  dict: json('data/share_alike/dict.json').words,
  kanji: json('data/share_alike/kanji.json').kanji,
};
const web = vm.createContext({ D });
vm.runInContext(
  [
    corridorDeclarations('modules/worlds.mjs', ['wwKanjiOf']),
    corridorDeclarations('corridor.js', ['WW_W', 'WW_CX', 'WW_CY', 'wwP', 'WW_KANJI_ANGLES']),
  ].join('\n'),
  web,
);
const kanjiOf = (word) => [...vm.runInContext('wwKanjiOf', web)(word)];

test('職業 and the words stored out of order hang their kanji in reading order, the first on the left', () => {
  expect(D.words['職業'].k).toEqual(['業', '職']);
  expect(kanjiOf('職業')).toEqual(['職', '業']);
  expect(kanjiOf('外国人')).toEqual(['外', '国', '人']);
  expect(kanjiOf('意味')).toEqual(['意', '味']);
  expect(kanjiOf('鉛筆')).toEqual(['鉛', '筆']);
  // the first branch of a two- or three-kanji web is drawn left of the next
  const at = (n) => vm.runInContext(`WW_KANJI_ANGLES[${n}].map((a) => wwP(a, 102, 92)[0])`, web);
  for (const n of [2, 3, 4]) {
    const xs = at(n);
    for (let i = 1; i < xs.length; i += 1) expect(xs[i]).toBeGreaterThan(xs[i - 1]);
  }
});

test('every word whose stored kanji are out of reading order is drawn in reading order', () => {
  let reversed = 0;
  for (const [word, row] of Object.entries(D.words)) {
    const stored = [...new Set(row.k || [])].filter((c) => D.kanji[c]);
    const order = [...stored].sort((a, b) => [...word].indexOf(a) - [...word].indexOf(b));
    if (stored.every((c) => word.includes(c)) && stored.join('') !== order.join('')) {
      reversed += 1;
      expect(kanjiOf(word), word).toEqual(order);
    }
  }
  expect(reversed).toBeGreaterThan(2000);
});

/** M10 (John, 2026-12-20: "LEVEL SLIDER IS SUPPOSSED TO ADJUST TNE ENTIRETY OF ALL THE CONTENTS, from artile, to kanji to
 * words"): a word's level on the slider's scale (its JLPT level, else the core dictionary's, else its hardest kanji's
 * Kanken band), which words are above the learner's level (the reader shows their readings on its "on touch" dial),
 * and the word web's word of the day, chosen at the learner's level while his own last look-up still wins. */
const LEVEL_NAMES = [
  'KANKEN_BAND',
  'kankenLevelNumber',
  'kanjiLevelNumber',
  'wordLevelNumber',
  'aboveLearnerLevel',
  'levelDistance',
  'nearLevelFirst',
];
function levelWorld({ level = null, record = {} } = {}) {
  const context = vm.createContext({
    D: { ...D, sem: json('data/proprietary_safe/sem.json').edges },
    S: { taken: [], srs: {}, obslog: [], ...record },
    learnerLevel: () => level,
    wwTrail: () => [],
    wwDueToday: () => false,
  });
  vm.runInContext(
    [
      corridorDeclarations('modules/learner.mjs', LEVEL_NAMES, LEVEL_NAMES),
      corridorDeclarations('modules/worlds.mjs', ['wwKanjiOf', 'wwDefault']),
    ].join('\n'),
    context,
  );
  return (code) => vm.runInContext(code, context);
}

test('a word’s level: its own JLPT, else the dictionary’s, else its hardest kanji’s Kanken band', () => {
  const at = levelWorld();
  expect(at('wordLevelNumber("学校")')).toBe(5);
  expect(at('wordLevelNumber("形式")')).toBe(2);
  expect(at('wordLevelNumber("開催")')).toBe(1);
  // 流氷 has no JLPT level: 氷 is Kanken 7級 (N4), 流 8級 (N4)
  expect(at('wordLevelNumber("流氷")')).toBe(4);
  expect(at('wordLevelNumber("ある")')).toBeNull();
});

test('above the level: at N5 an N3 word is, an N5 word is not; at N1 none is; with no level none is', () => {
  expect(
    levelWorld({ level: 'N5' })('[aboveLearnerLevel("自然"), aboveLearnerLevel("学校")]'),
  ).toEqual([true, false]);
  expect(
    levelWorld({ level: 'N1' })('[aboveLearnerLevel("開催"), aboveLearnerLevel("自然")]'),
  ).toEqual([false, false]);
  expect(levelWorld()('aboveLearnerLevel("開催")')).toBe(false);
});

test('the word web’s word of the day is at the learner’s level (nearest it for N2); his last look-up still wins', () => {
  const centre = (level, record) => levelWorld({ level, record })('wwDefault()');
  // measured here, not by the app's own wordLevelNumber: JLPT from words.json, else dict.json
  const levelOf = (w) =>
    Number(D.words[w]?.jlpt) || Number(String(D.dict[w]?.jlpt || '').slice(1)) || null;
  expect(levelOf(centre('N5').key)).toBe(5);
  expect(levelOf(centre('N4').key)).toBe(4);
  expect(levelOf(centre('N3').key)).toBe(3);
  expect(levelOf(centre('N1').key)).toBe(1);
  // the web has no N2 head: the nearest, N3 or N1
  expect([1, 3]).toContain(levelOf(centre('N2').key));
  expect(centre('N5')).toMatchObject({ why: 'day' });
  // the learner's own look-up is the centre whatever the level
  const looked = { obslog: [[Date.now(), 'tap', 'word:開催', 2]] };
  expect(centre('N5', looked)).toEqual({ type: 'word', key: '開催', why: 'looked' });
});

/** M10, the next six (build plan items 9 to 14): what is nearest the learner's level comes first, nothing removed, and
 * with no level chosen every order is as it was. The reading check's Kanken bands and the kanji-only drill start at
 * the level's grades; the Speak tutor is told the level; a word page's sentences lead with the ones nearest the level,
 * behind the word's own sentence from his article. */
test('a kanji’s level is its Kanken band; nearest the level first, nothing removed; no level keeps the order', () => {
  const words = '["開催", "ある", "学校", "自然", "形式"]';
  const at5 = levelWorld({ level: 'N5' });
  expect(at5('[kanjiLevelNumber("一"), kanjiLevelNumber("鬱"), kanjiLevelNumber("a")]')).toEqual([
    5,
    1,
    null,
  ]);
  expect(at5(`nearLevelFirst(${words}, wordLevelNumber)`)).toEqual([
    '学校',
    '自然',
    '形式',
    '開催',
    'ある',
  ]);
  expect(levelWorld({ level: 'N1' })(`nearLevelFirst(${words}, wordLevelNumber)`)).toEqual([
    '開催',
    '形式',
    '自然',
    '学校',
    'ある',
  ]);
  expect(levelWorld()(`nearLevelFirst(${words}, wordLevelNumber)`)).toEqual(JSON.parse(words));
});

/** The app's own functions over the level helpers above, lifted with fakes for the rest. */
const KMETA = json('data/share_alike/strokes.json').meta;
let levelSource = null; // the lifted declarations: read and cut once, run in a fresh context per call
function levelApp(level, extra = {}) {
  const context = vm.createContext({
    D: { ...D, kmeta: KMETA },
    S: { taken: [], ...(extra.S || {}) },
    learnerLevel: () => level,
    FOCUS_BATCH: 20,
    focusKanjiItem: (c) => ({ t: 'kanji', id: c }),
    srsDueItems: () => [],
    bi: () => true,
    speakSentence: () => null,
    ownSentenceExample: () => extra.own || null,
  });
  levelSource ??= [
    corridorDeclarations('modules/learner.mjs', LEVEL_NAMES, LEVEL_NAMES),
    corridorDeclarations('corridor.js', ['JLPT_RANK', 'jlptRank', 'drawYomiBatch', 'speakHost']),
    corridorDeclarations('modules/study-host.mjs', ['focusPool']),
    corridorDeclarations(
      'modules/dictionary.mjs',
      ['exampleOrder', 'exampleLevelFirst'],
      ['exampleLevelFirst'],
    ),
  ].join('\n');
  vm.runInContext(levelSource, context);
  return (code) => vm.runInContext(code, context);
}

test('the reading check starts at the level’s Kanken bands and goes outward; no level, hardest first', () => {
  const kk = json('data/proprietary_safe/kanken.json').levels;
  const kr = Object.fromEntries(Object.values(kk).map((row) => [row.kk, row.kr]));
  const bands = ['10級', '9級', '5級', '3級', '準2級', '1級'];
  const pool = JSON.stringify(
    bands.map((band, i) => ({ w: `w${i}`, band, kr: kr[band], rt: '音', head: `h${i}` })),
  );
  const draw = (level) =>
    levelApp(level)(`drawYomiBatch(${pool}, new Set(), 6).map((it) => it.band)`);
  expect(draw(null)).toEqual(['1級', '準2級', '3級', '5級', '9級', '10級']);
  expect(draw('N5')).toEqual(['9級', '10級', '5級', '3級', '1級', '準2級']);
  expect(draw('N3')).toEqual(['5級', '3級', '1級', '準2級', '9級', '10級']);
  expect(draw('N1')).toEqual(['1級', '準2級', '3級', '5級', '9級', '10級']);
});

// each call sorts the whole common deck (CI's runner took 9 s for the first version of this test), so it has 30 s
test('the kanji-only drill starts at the level’s grades; his own kanji still come first; no level, at 一', () => {
  const first = (level, taken = []) =>
    levelApp(level, { S: { taken } })('focusPool("kanji").slice(0, 3).map((k) => k.id)');
  const none = levelApp(null);
  const band = (c) => none(`kanjiLevelNumber(${JSON.stringify(c)})`);
  const n5 = first('N5');
  const n1 = first('N1');
  expect(first(null)[0]).toBe('一');
  expect(n5.map(band)).toEqual([5, 5, 5]);
  expect(first('N3').map(band)).toEqual([3, 3, 3]);
  expect(n1.map(band)).toEqual([1, 1, 1]);
  expect(n1).not.toEqual(n5);
  expect(first('N5', [{ t: 'kanji', id: '鬱' }])[0]).toBe('鬱');
}, 30000);

test('the Speak tutor is told the learner’s level (none chosen: none)', () => {
  expect(levelApp('N4')('speakHost().level()')).toBe('N4');
  expect(levelApp('N1')('speakHost().level()')).toBe('N1');
  expect(levelApp(null)('speakHost().level()')).toBeNull();
});

test('a word page’s sentences nearest the level first, behind his article’s own sentence; nothing removed', () => {
  // the word itself (開催, N1) is not what makes a sentence hard: its other content words are
  const line = (id, other) => ({
    id,
    en: id,
    targetOffset: 0,
    tokens: [
      { s: '開催', b: '開催', c: true },
      { s: 'の', b: 'の', c: false },
      { s: other, b: other, c: true },
    ],
  });
  const offered = JSON.stringify([
    line('hard', '形式'),
    line('mid', '自然'),
    line('easy', '学校'),
    line('none', 'ある'),
  ]);
  const order = (level, own = null) => {
    const page = levelApp(level, { own })(`exampleOrder({ from: {} }, ${offered})`);
    return [...page.first, ...page.more].map((ex) => ex.id);
  };
  expect(order(null)).toEqual(['hard', 'mid', 'easy', 'none']);
  expect(order('N5')).toEqual(['easy', 'mid', 'hard', 'none']);
  expect(order('N1')).toEqual(['hard', 'mid', 'easy', 'none']);
  expect(order('N3')).toEqual(['mid', 'hard', 'easy', 'none']);
  const own = { id: 'own', en: 'own', passage: 'p', start: 0, tokens: [{ s: '開催', c: true }] };
  expect(order('N5', own)).toEqual(['own', 'easy', 'mid', 'hard', 'none']);
  expect(order('N1', own)[0]).toBe('own');
});
