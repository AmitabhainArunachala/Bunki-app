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
const HEADS = json('data/proprietary_safe/sem.json').edges;
function levelWorld({ level = null, record = {}, clock = Date } = {}) {
  const context = vm.createContext({
    D: { ...D, sem: HEADS },
    S: { taken: [], srs: {}, obslog: [], ...record },
    Date: clock,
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

/** A word's level, measured here and not by the app's own wordLevelNumber: JLPT from words.json, else dict.json, else
 * the hardest kanji's Kanken rank (`kr`, 1 for 10級 up; the app reads the grade's name, `kk`). */
const RANK_LEVEL = [null, 5, 5, 4, 4, 3, 3, 2, 2]; // rank 9 (準2級) and beyond are N1
function measuredLevel(word) {
  const listed =
    Number(D.words[word]?.jlpt) || Number(String(D.dict[word]?.jlpt || '').slice(1)) || null;
  if (listed) return listed;
  const rank = Math.max(...[...word].map((c) => D.kanji[c]?.kr || 0));
  return rank ? (RANK_LEVEL[rank] ?? 1) : null;
}

/** Every word the web can open on at this level: the day is handed in and walked forward until no new word comes, so
 * the answer is the same whatever day this runs. (Read off the real calendar, this checked one word a day, and three of
 * the 61, 過酷, 逆境 and 試練, have no listed level: on their days it failed every change in the gate, 2026-12-22.) */
function wordsOfTheDay(level) {
  let day = 0;
  class Day extends Date {
    constructor(...args) {
      super(...(args.length ? args : [2027, 0, 1 + day, 12]));
    }
  }
  const pick = levelWorld({ level, clock: Day });
  const seen = new Set();
  // one full turn of the list, and as long again with nothing new
  for (let last = 0; day <= last * 2 + 7; day += 1) {
    const { key, why } = pick('wwDefault()');
    expect(why).toBe('day');
    if (!seen.has(key)) last = day;
    seen.add(key);
  }
  return [...seen];
}

test('the word web’s word of the day is at the learner’s level on every day there is (nearest it for N2)', () => {
  const heads = Object.keys(HEADS).filter(
    (w) => kanjiOf(w).length >= 2 && (D.dict[w] || D.words[w]),
  );
  const at = (...levels) => heads.filter((w) => levels.includes(measuredLevel(w))).sort();
  for (const n of [5, 4, 3, 1]) {
    expect(at(n).length, `N${n} has words`).toBeGreaterThan(1);
    expect(wordsOfTheDay(`N${n}`).sort(), `N${n}`).toEqual(at(n));
  }
  // the web has no N2 head: the nearest, N3 or N1
  expect(at(2)).toEqual([]);
  expect(wordsOfTheDay('N2').sort()).toEqual(at(1, 3));
  // no level chosen: every head takes its turn
  expect(wordsOfTheDay(null).sort()).toEqual([...heads].sort());
});

test('the learner’s own last look-up is the word web’s centre, whatever the level and the day', () => {
  const looked = { obslog: [[Date.now(), 'tap', 'word:開催', 2]] };
  expect(levelWorld({ level: 'N5', record: looked })('wwDefault()')).toEqual({
    type: 'word',
    key: '開催',
    why: 'looked',
  });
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
const SEM = json('data/proprietary_safe/sem.json').edges;
/** The next batch's helpers (build plan items 15 and 16): optional, so a base without them fails on behaviour. */
const BATCH3 = ['yojiInOrder', 'kanjiCourseEasier', 'kdxLevelGrade'];
let levelSource = null; // the lifted declarations: read and cut once, run in a fresh context per call
function levelApp(level, extra = {}) {
  const context = vm.createContext({
    D: { ...D, kmeta: KMETA, sem: SEM },
    S: { taken: [], ...(extra.S || {}) },
    lookup: (w) => D.dict[w] ?? null,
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
    corridorDeclarations(
      'corridor.js',
      ['JLPT_RANK', 'jlptRank', 'drawYomiBatch', 'speakHost', 'THES_RELS', ...BATCH3],
      BATCH3,
    ),
    corridorDeclarations('modules/study-host.mjs', ['focusPool']),
    corridorDeclarations(
      'modules/dictionary.mjs',
      ['exampleOrder', 'exampleLevelFirst', 'thesClusters'],
      ['exampleLevelFirst'],
    ),
    corridorDeclarations('modules/worlds.mjs', ['kankenLevels']),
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

/** M10, the next batch (build plan items 15 and 16, and the line from another story): the thesaurus groups, the
 * four-character idioms and the kanji course lead with what is nearest the learner's level, nothing removed; the kanji
 * finder opens its 漢検 lens on the level's grade; with no level chosen every order is as it was. */
let levelAt = null; // one context for every level read below
const noLevel = () => (levelAt ??= levelApp(null));
const levelOf = (word) => noLevel()(`wordLevelNumber(${JSON.stringify(word)})`);

test('the thesaurus groups whose head word is nearest the level come first; nothing removed; no level, reading order', () => {
  const heads = (level) => levelApp(level)('thesClusters().map((c) => c.w)');
  const none = heads(null);
  const n5 = heads('N5');
  const n1 = heads('N1');
  expect([...n5].sort()).toEqual([...none].sort());
  expect([...n1].sort()).toEqual([...none].sort());
  expect(levelOf(n5[0])).toBe(5);
  expect(levelOf(n1[0])).toBe(1);
  // at the level first, then outward, each step in reading order as before
  const away = (want) => (w) => Math.abs((levelOf(w) ?? 9) - want);
  expect(n1.map(away(1)).every((d, i, all) => !i || all[i - 1] <= d)).toBe(true);
  expect(n1.filter((w) => levelOf(w) === 1)).toEqual(none.filter((w) => levelOf(w) === 1));
  expect(n5).not.toEqual(none);
});

test('the idioms nearest the level first, in reading order within that; no level, reading order alone', () => {
  const idioms = JSON.stringify(json('data/share_alike/idioms.json').idioms.filter((i) => i.yoji));
  const order = (level) =>
    levelApp(level)(`yojiInOrder(${idioms}, learnerLevel()).map((i) => i.w)`);
  const none = order(null);
  const reading = JSON.parse(idioms)
    .sort((a, b) => (a.r < b.r ? -1 : a.r > b.r ? 1 : 0))
    .map((i) => i.w);
  expect(none).toEqual(reading);
  const n5 = order('N5');
  const n1 = order('N1');
  expect([...n5].sort()).toEqual([...reading].sort());
  expect(n5.slice(0, 20).map(levelOf)).toEqual(Array(20).fill(5));
  expect(n1.slice(0, 20).map(levelOf)).toEqual(Array(20).fill(1));
  expect(n5.filter((w) => levelOf(w) === 5)).toEqual(reading.filter((w) => levelOf(w) === 5));
});

let courseUnits = null; // the pilot kanji course, read once
function units() {
  if (!courseUnits) {
    const context = vm.createContext({});
    context.window = context;
    context.globalThis = context;
    vm.runInContext(readFileSync(new URL('kanji-course.js', CORRIDOR), 'utf8'), context);
    courseUnits = JSON.stringify(context.BunkiKanjiCourse.listUnits());
  }
  return courseUnits;
}

test('at N3 the kanji course’s units all below the level wait after the rest; N2 and N1 fold none (all would); below N3 none', () => {
  const easier = (level) =>
    levelApp(level)(`[...kanjiCourseEasier(${units()}, learnerLevel())].sort()`);
  const all = JSON.parse(units());
  expect(all.length).toBe(13);
  const n3 = easier('N3');
  // the units with a kanji at N3 or harder stay in front: sound-clues (情) and shiki-shoku (職識織)
  expect(all.filter((u) => !n3.includes(u.id)).map((u) => u.id)).toEqual([
    'sound-clues',
    'shiki-shoku',
  ]);
  expect(n3.length).toBe(11);
  for (const id of n3) {
    const unit = all.find((u) => u.id === id);
    for (const t of unit.targets)
      expect(noLevel()(`kanjiLevelNumber(${JSON.stringify(t.kanji)})`)).toBeGreaterThan(3);
  }
  // the pilot course reaches N3 at most: at N2 and N1 every unit is below, so none waits
  expect(easier('N2')).toEqual([]);
  expect(easier('N1')).toEqual([]);
  expect(easier('N4')).toEqual([]);
  expect(easier('N5')).toEqual([]);
  expect(easier(null)).toEqual([]);
});

test('the kanji finder opens its 漢検 lens on the easiest grade of the level’s band; no level, none', () => {
  const grade = (level) => levelApp(level)('kdxLevelGrade(learnerLevel())');
  expect(grade('N5')).toBe('10級');
  expect(grade('N4')).toBe('8級');
  expect(grade('N3')).toBe('6級');
  expect(grade('N2')).toBe('4級');
  expect(grade('N1')).toBe('準2級');
  expect(grade(null)).toBeNull();
});

/** The line from another story (Hold to the light) shows a line of the other story first: with a level chosen, the
 * opening starts where it can lead nearest that level. Real stories, the real encounter index. */
test('the line from another story comes from a story at the level (N5 to N1); no level, as before', async () => {
  const { readingInvitation } = await import(
    new URL('modules/reading-invitation.mjs', CORRIDOR).href
  );
  const catalog = json('data/articles/index.json').articles;
  const index = json('data/encounter-index.json');
  const levelOfStory = (id) => catalog.find((row) => row.id === id)?.authorLevel;
  const shown = async (level) => {
    const invited = await readingInvitation({
      mode: 'explore',
      personalHost: false,
      catalog,
      getArticle: async (id) => json(`data/articles/${catalog.find((row) => row.id === id).file}`),
      getTaken: () => [],
      getCaptures: () => [],
      savedAnswerFor: () => null,
      current: () => true,
      allowed: (id) =>
        !String(catalog.find((row) => row.id === id)?.file || '').startsWith('archive/'),
      loadIndex: async () => index,
      freshTarget: () => true,
      level,
      includeOpening: true,
      disclosedAt: () => -1,
      finishedAt: () => null,
    });
    return invited.leaves[0].target.passage;
  };
  expect(levelOfStory(await shown('N5'))).toBe('N5');
  expect(levelOfStory(await shown('N4'))).toBe('N4');
  expect(levelOfStory(await shown('N3'))).toBe('N3');
  expect(levelOfStory(await shown('N1'))).toBe('N1');
  // no level chosen: the opening it had (the station story's line in a nearby N4 story)
  expect(await shown(undefined)).toBe('bunki-graded-n4-bicycle');
}, 30000);
