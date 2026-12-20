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
const LEVEL_NAMES = ['KANKEN_BAND', 'wordLevelNumber', 'aboveLearnerLevel'];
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
