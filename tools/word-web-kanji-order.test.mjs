/* global URL, Event, EventTarget */
/** John saw 職業 drawn with ぎょう on the left and しょく on the right: words.json lists many words' kanji out of
 * reading order (業 before 職). Builder C made the word web hang a word's kanji in reading order (wwKanjiOf); this
 * guards it over every such word in the data (owed repair 5, 2026-11-10: proved on the screen, kept by this test).
 * The web hangs the first kanji on the left branch (WW_KANJI_ANGLES), so reading order is left to right. */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, test } from 'vitest';
import { learnerGlosses } from '../prototypes/corridor/modules/word-guide.mjs';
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

test('a late example keeps the grammar target on the right, even when it was alone', () => {
  let grammar = { id: 'case', p: '写真', mEn: 'example' };
  let examples = [];
  const model = vm.runInNewContext(
    [
      corridorDeclarations('corridor.js', [
        'WW_W',
        'WW_CX',
        'WW_CY',
        'wwP',
        'WW_RING2_ORDER',
        'WW_KANJI_ANGLES',
      ]),
      corridorDeclarations('modules/worlds.mjs', ['wwModel']),
      'wwModel',
    ].join('\n'),
    {
      S: { taken: [] },
      D: { sem: {}, kanji: {}, kanjiWords: {} },
      wwWord: () => ({ senses: [] }),
      wwTrail: () => [],
      wwKanjiOf: () => [],
      wordKanjiContext: () => null,
      srsKey: () => 'word:写真',
      encounterTrail: () => null,
      wwShort: (s) => s,
      bi: () => false,
      wwGrammarFor: () => grammar,
      wwPassages: () => examples,
    },
  );
  const buttons = () =>
    Array.from(model({ type: 'word', key: '写真' }, {}).nodes, ({ type, key, x, y }) => [
      type,
      key,
      x,
      y,
    ]);
  const right = ['grammar', 'case', 316, 188];
  const left = ['passage', 'article:12', 44, 188];
  expect(buttons()).toEqual([right]);
  examples = [{ passage: 'article', start: 12 }];
  expect(buttons()).toEqual([left, right]);
  examples.push({ passage: 'article', start: 36 });
  expect(buttons()).toEqual([left, right]);
  grammar = null;
  expect(buttons()).toEqual([left, ['passage', 'article:36', 316, 188]]);
  examples.pop();
  expect(buttons()).toEqual([left]);
  examples = [];
  expect(buttons()).toEqual([]);
});

const openPlate = [
  corridorDeclarations(
    'modules/return.mjs',
    ['replaceWordWeb', 'wordOpenPress', 'guardWordOpen'],
    ['wordOpenPress', 'guardWordOpen'],
  ),
  corridorDeclarations('corridor.js', ['wwDetail', 'wwWatchPassages']),
  readFileSync(new URL('corridor.js', CORRIDOR), 'utf8')
    .split('\n')
    .find((line) =>
      line.startsWith("window.addEventListener('pointerdown', event => guardWordOpen(event),"),
    ) || '',
].join('\n');

for (const action of [
  'click',
  'repress',
  'prior-focus',
  'second-touch',
  'late-release',
  'pointercancel',
  'blur',
  'pagehide',
  'secondary',
  'leave',
  'idle',
]) {
  test('Open the full entry protects an unfocused press through a late example · ' + action, () => {
    const view = new EventTarget(),
      timers = [],
      frames = [],
      opened = [];
    let open,
      key = '或';
    // A touch need not focus Open or match :active while it waits for the click.
    const section = {
      isConnected: true,
      classList: { contains: () => false },
      contains: () => false,
      dataset: { wwCentre: 'word:或' },
      querySelector: (selector) =>
        selector === '[data-ww-holding]' && 'wwHolding' in open.dataset ? open : null,
      replaceWith: () => {
        section.isConnected = false;
      },
    };
    const host = vm.createContext({
      window: view,
      AbortController: globalThis.AbortController,
      document: { activeElement: null, getElementById: () => null },
      el: (_tag, kind) => {
        const node = Object.assign(new EventTarget(), { dataset: {}, append() {} });
        if (kind?.includes('ww-open')) {
          open = node;
          open.classList = { contains: (name) => kind.split(' ').includes(name) };
        }
        return node;
      },
      tx: (_ja, en) => en,
      go: (node) => opened.push(node.id),
      requestAnimationFrame: (callback) => frames.push(callback),
      setTimeout: (callback) => timers.push(callback),
      wwTrail: () => [{ type: 'word', key }],
      D: { exampleDesk: { ready: () => true } },
      sealStrip: null,
      sealPending: null,
      S: { stack: [] },
      wwPassages: () => [{}],
      renderWordWeb: () => ({}),
    });
    vm.runInContext(openPlate, host);
    host.wwDetail({ centre: { type: 'word', key }, marks: [], senses: [], examples: [] }, section);
    host.wwWatchPassages(section, 0);
    const pointer = (type, id = 41) => {
      const event = Object.assign(new Event(type), {
        pointerId: id,
        pointerType: 'touch',
        button: 0,
        isPrimary: id === 41,
      });
      Object.defineProperty(event, 'target', { value: open });
      view.dispatchEvent(event);
      open.dispatchEvent(event);
    };
    const frame = () => frames.splice(0).forEach((callback) => callback());
    if (action === 'secondary') pointer('pointerdown', 42);
    else if (action !== 'idle') {
      pointer('pointerdown');
      if (action === 'repress') {
        pointer('pointerup');
        pointer('pointerdown'); // the browser can reuse this ID before the old frame
      }
      if (action === 'prior-focus') {
        // Capture-phase blur from a previously focused child follows pointerdown.
        const blur = new Event('blur');
        Object.defineProperty(blur, 'target', { value: new EventTarget() });
        view.dispatchEvent(blur);
      }
      if (action === 'second-touch') pointer('pointerdown', 42);
      if (action === 'second-touch' || action === 'late-release') pointer('pointerup', 42);
      frame();
      timers.shift()();
      expect(section.isConnected).toBe(true);
      if (action === 'click' || action === 'repress') {
        pointer('pointerup');
        timers.shift()(); // touchend precedes the click
        expect(section.isConnected).toBe(true);
        open.dispatchEvent(new Event('click'));
      } else if (action === 'pagehide' || action === 'blur') view.dispatchEvent(new Event(action));
      else pointer('pointercancel');
      if (action === 'leave') key = '代る';
    }
    frame();
    timers.shift()();
    expect(opened).toEqual(action === 'click' || action === 'repress' ? ['或'] : []);
    expect(section.isConnected).toBe(action === 'leave');
    expect(timers).toEqual([]);
  });
}

test('a late example cannot replace a word under a finger before its hold commits', () => {
  const button = new EventTarget();
  button.dataset = {};
  const section = {
    isConnected: true,
    classList: { contains: () => false },
    contains: () => false,
    dataset: { wwCentre: 'word:元気' },
    querySelector: (selector) =>
      selector === '[data-ww-holding]' && button.dataset.wwHolding ? button : null,
    replaceWith: () => {
      section.isConnected = false;
    },
  };
  const timers = new Map();
  const host = vm.createContext({
    window: new EventTarget(),
    document: { activeElement: null, getElementById: () => null },
    warmSealStripFaces() {},
    GESTURE: { RING_MS: 150, MENU_MS: 650 },
    setTimeout(callback, delay) {
      timers.set(delay, callback);
      return delay;
    },
    clearTimeout: (id) => timers.delete(id),
    wwTrail: () => [{ type: 'word', key: '元気' }],
    D: { exampleDesk: { ready: () => true } },
    sealStrip: null,
    sealPending: null,
    S: { stack: [] },
    ladderPages: new WeakMap(),
    wwPassages: () => [{}],
    renderWordWeb: () => ({}),
  });
  vm.runInContext(corridorDeclarations('modules/return.mjs', ['replaceWordWeb']), host);
  vm.runInContext(
    corridorDeclarations('corridor.js', ['wireWordWebHold', 'wwWatchPassages']),
    host,
  );
  host.wireWordWebHold(button, () => ({ t: 'word', id: '健康' }));
  host.wwWatchPassages(section, 0);
  const touch = (type) =>
    button.dispatchEvent(Object.assign(new Event(type), { pointerType: 'touch', pointerId: 41 }));
  touch('pointerdown');
  timers.get(1800)();
  expect(section.isConnected).toBe(true);
  touch('pointercancel');
  timers.get(1800)();
  expect(section.isConnected).toBe(false);
});

test('a delayed example leaves the tapped reading and meaning in place until dismissal', () => {
  const timers = [];
  const word = { dataset: {}, isConnected: true };
  const section = {
    isConnected: true,
    classList: { contains: () => false },
    contains: (target) => target === word,
    dataset: { wwCentre: 'word:元気' },
    querySelector: (selector) =>
      selector === '[data-ladder-rung]' && word.dataset.ladderRung ? word : null,
    replaceWith: () => {
      section.isConnected = word.isConnected = false;
    },
  };
  const host = vm.createContext({
    window: new EventTarget(),
    document: { activeElement: null, getElementById: () => null },
    setTimeout: (callback) => timers.push(callback),
    queueMicrotask: globalThis.queueMicrotask,
    syncWalkSentinel() {},
    syncChromeKeep() {},
    refreshLadderRoom() {},
    readingSlipSerial: 0,
    ladderCleanupGeneration: 0,
    ladderVisit: null,
    calendarPress: () => false,
    standingSlip: () => false,
    slipAllowed: () => true,
    kataToHira: (text) => text,
    wwTrail: () => [{ type: 'word', key: '元気' }],
    D: { exampleDesk: { ready: () => true } },
    sealStrip: null,
    sealPending: null,
    S: { stack: [] },
    wwPassages: () => [{ target: '元気' }],
    renderWordWeb: () => ({}),
  });
  vm.runInContext(corridorDeclarations('modules/return.mjs', ['replaceWordWeb']), host);
  vm.runInContext(
    corridorDeclarations('corridor.js', [
      'activateWordLadder',
      'ladderGlossRung',
      'clearWordLadder',
      'wwWatchPassages',
    ]),
    host,
  );
  host.wwWatchPassages(section, 0);
  const options = {
    surface: '健康',
    reading: 'けんこう',
    readingVisible: () => false,
    reveal() {},
    gloss() {},
  };
  for (const step of ['reading', 'gloss']) {
    expect(host.activateWordLadder(word, options)).toBe(step);
    timers.shift()();
    expect(word.isConnected).toBe(true);
    expect(word.dataset.ladderRung).toBe(step);
  }
  host.clearWordLadder();
  timers.shift()();
  expect(section.isConnected).toBe(false);
  expect(timers).toHaveLength(0);
});

test('a late example waits while the page of a word on the plate stands over it, and comes after Back', () => {
  const anchor = {},
    page = { t: 'word', id: '元気' },
    timers = [];
  const section = {
    isConnected: true,
    classList: { contains: () => false },
    contains: (node) => node === anchor,
    dataset: { wwCentre: 'word:元気' },
    querySelector: () => null,
    replaceWith: () => {
      section.isConnected = false;
    },
  };
  const S = { stack: [page] };
  const host = vm.createContext({
    window: new EventTarget(),
    document: { activeElement: null, getElementById: () => null },
    setTimeout: (callback) => timers.push(callback),
    wwTrail: () => [{ type: 'word', key: '元気' }],
    D: { exampleDesk: { ready: () => true } },
    sealStrip: null,
    sealPending: null,
    S,
    ladderPages: new WeakMap([[page, { anchor }]]),
    wwPassages: () => [{}],
    renderWordWeb: () => ({}),
  });
  vm.runInContext(corridorDeclarations('modules/return.mjs', ['replaceWordWeb']), host);
  vm.runInContext(corridorDeclarations('corridor.js', ['wwWatchPassages']), host);
  host.wwWatchPassages(section, 0);
  timers.shift()();
  expect(section.isConnected).toBe(true);
  S.stack = [];
  timers.shift()();
  expect(section.isConnected).toBe(false);
});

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
  'listedLevelNumber',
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

test('the context cards begin at the level: at N1 with a word an N1 list names, not with one no list names', () => {
  const order = /newOrder: \(cards\) => (.+),$/mu.exec(
    readFileSync(new URL('corridor.js', CORRIDOR), 'utf8'),
  )[1];
  const targets = json('decks/context-dense/deck.json').cards.map(({ target }) => ({ target }));
  const levels = (level) =>
    JSON.parse(
      levelWorld({ level })(
        `JSON.stringify(((cards) => ${order})(${JSON.stringify(targets)}).map((card) => listedLevelNumber(card.target)))`,
      ),
    );
  expect(levels('N5')[0]).toBe(5);
  expect(levels('N3').slice(0, 10)).toEqual(Array(10).fill(3));
  const n1 = levels('N1');
  const named = n1.filter((level) => level === 1).length;
  expect(named).toBeGreaterThan(20);
  expect(n1.slice(0, named)).toEqual(Array(named).fill(1));
  // nothing is left out: the words no list names follow the N1 words
  expect(n1[named]).toBeNull();
  expect(n1).toHaveLength(targets.length);
});

test('the last choice of a level counts, on the slider or as a test under Me', () => {
  const kept = new Map();
  const moved = [];
  const me = vm.createContext({
    localStorage: {
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, value) => kept.set(key, String(value)),
    },
    window: { __DRIFT__: { setLevel: (level) => moved.push(level) } },
  });
  const names = ['ME_GOAL_KEY', 'ME_LEVELS', 'LEVEL_KEY', 'levelHere'];
  const parts = ['meGoal', 'meSetGoal', 'learnerLevel', 'setLearnerLevel'];
  vm.runInContext(corridorDeclarations('modules/learner.mjs', [...names, ...parts], parts), me);
  const run = (code) => vm.runInContext(code, me);
  run('setLearnerLevel("N3")');
  run('meSetGoal({ level: "N2", year: 2027, month: 6 })');
  expect(run('learnerLevel()')).toBe('N2');
  expect(moved).toEqual(['N2']);
  // the slider again: its choice stands, also when only the sitting changes under Me
  run('setLearnerLevel("N4")');
  run('meSetGoal({ level: "N2", year: 2027, month: 11 })');
  expect(run('learnerLevel()')).toBe('N4');
  run('meSetGoal({ none: true })');
  expect(run('learnerLevel()')).toBe('N4');
  run('meSetGoal({ level: "N1", year: 2027, month: 6 })');
  expect(run('learnerLevel()')).toBe('N1');
  expect(moved).toEqual(['N2', 'N1']);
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
const BATCH3 = ['yojiInOrder', 'kdxLevelGrade'];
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
    corridorDeclarations('modules/learning-map.mjs', [
      'visitInParts',
      'withdrawalsInParts',
      'lessonWithdrawals',
    ]),
    corridorDeclarations('modules/learner.mjs', LEVEL_NAMES, LEVEL_NAMES),
    corridorDeclarations(
      'corridor.js',
      [
        'JLPT_RANK',
        'jlptRank',
        'drawYomiBatch',
        'speakHost',
        'THES_RELS',
        'JLPT_LANES',
        'KANKEN_LANES',
        'LANE_CACHE',
        'laneMembers',
        'LESSON_SIZE',
        'TODAY_JA_WORD',
        'TODAY_SKY_WORD',
        'TODAY_SKY_CAP',
        'TODAY_SKY_MISS_DAYS',
        'todaySkyPicks',
        ...BATCH3,
      ],
      BATCH3,
    ),
    corridorDeclarations('modules/study-host.mjs', [
      'focusPool',
      'kanjiCourseEasier',
      'nextCourseUnit',
      'lessonLaneIds',
      'lessonOrder',
      'decksInOrder',
      'guidedDoorLine',
      'lessonsDeckRow',
    ]),
    corridorDeclarations('modules/library.mjs', ['shelfDailySix']),
    corridorDeclarations('modules/drift.mjs', ['todayKanji', 'todaySkyWord']),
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

/** The tutor's own surfaces with a made-up tutor: what each one sends it. Nothing leaves this test. */
const TUTOR_LEVEL = ['chosenLevelLine', 'aiQuizAsk', 'readingAtLevel', 'readingStart'];
function tutorPage(level, readingSettings = null) {
  const sent = [];
  const nodes = [];
  const el = (tag, cls = '', textContent = '') => {
    const node = { tag, cls, textContent, children: [], dataset: {}, on: {}, isConnected: true };
    Object.assign(node, {
      append: (...rows) => node.children.push(...rows),
      setAttribute() {},
      addEventListener: (kind, run) => (node.on[kind] = run),
    });
    nodes.push(node);
    return node;
  };
  const quiz = Array(5).fill({ q: '問', opts: ['a', 'b', 'c', 'd'], right: 0, why: 'why' });
  const S = {
    taken: [{ t: 'word', id: '学校' }],
    aiQuiz: null,
    aiReading: null,
    aiReadings: [],
    readingSettings,
  };
  const defaults = {
    genre: 'explainer',
    interests: [],
    startingLevel: null,
    challenge: 'comfortable',
  };
  const context = vm.createContext({
    S,
    D: { passages: [], libraryDiscoverable: () => true },
    el,
    biLabel: (tag, cls, ja, en) => el(tag, cls, en),
    withEn: (node) => node,
    tx: (ja, en) => en,
    ROOM_NAMES: { rooms: { airead: ['読み物', 'Reading'] } },
    learnerLevel: () => level,
    aiKey: () => 'made-up',
    aiAsk: async (system, user, meta) => {
      sent.push({ system, user, surface: meta.surface });
      return meta.surface === 'quiz' ? JSON.stringify(quiz) : '';
    },
    generatePersonalReading: async (settings) => sent.push({ surface: 'reading', settings }),
    commitStorePatch: async (patch) => Object.assign(S, patch(S)),
    readingModule: { readingSettings: (raw) => ({ ...defaults, ...raw }) },
    aiReadingJob: null,
    aiReadingNotice: '',
    recordWritable: () => true,
    recordEpoch: 1,
    canonicalRecordJson: JSON.stringify,
    kagamiLevel: (n) => (n ? `N${n}` : null),
    wordArchiveRef: () => 'word:made-up',
    aiSheetNotes: new Map(),
    aiLastReply: async () => null,
    aiSheetTurn: () => 1,
    aiSheetSettle: () => {},
  });
  vm.runInContext(
    [
      corridorDeclarations('corridor.js', [
        'aiQuizPending',
        'aiQuizStarting',
        'aiQuizStart',
        'renderAiReading',
        'sentenceReadingOptions',
      ]),
      corridorDeclarations(
        'modules/teacher.mjs',
        ['aiQuizParse', 'renderAiExamples', ...TUTOR_LEVEL],
        TUTOR_LEVEL,
      ),
      'aiQuizCommit = async () => true;',
    ].join('\n'),
    context,
  );
  const run = (code) => vm.runInContext(code, context);
  const byId = (id) => nodes.find((node) => node.id === id);
  return { S, sent, nodes, run, el, byId };
}

test('the tutor’s quiz and its examples are written at the chosen level; no level, none is named', async () => {
  for (const level of ['N5', 'N2', null]) {
    const { sent, nodes, run } = tutorPage(level);
    await run('aiQuizStart()');
    run('renderAiExamples(el("div"), { id: "学校" }, { r: "がっこう", jlpt: 5, m: ["school"] })');
    await nodes.find((node) => node.textContent === 'write examples at my level').on.click();
    expect(sent.map((row) => row.surface)).toEqual(['quiz', 'examples']);
    for (const { user } of sent) {
      if (level) expect(user).toContain(`Level the learner has chosen: ${level}.`);
      else expect(user).not.toContain('has chosen');
    }
  }
});

test('Your reading starts at the chosen level and follows it, until another is chosen there', async () => {
  const start = async (level, settings) => {
    const page = tutorPage(level, settings);
    page.run('renderAiReading(el("main"))');
    const select = page.byId('airead-startingLevel');
    const shown = select.children.find((option) => option.value === select.value).textContent;
    await page.byId('airead-make').on.click();
    return [
      shown,
      page.sent[0].settings.startingLevel,
      page.S.readingSettings.startingLevel,
      page.run('sentenceReadingOptions(null).startingLevel'),
    ];
  };
  // what the page shows, what the tutor is asked for, what is kept as the learner's own choice, what practice goes on with
  expect(await start('N3', null)).toEqual(['Your level (N3)', 'N3', null, 'N3']);
  expect(await start('N1', { startingLevel: null })).toEqual(['Your level (N1)', 'N1', null, 'N1']);
  expect(await start('N3', { startingLevel: 'N5' })).toEqual(['N5', 'N5', 'N5', 'N5']);
  expect((await start(null, null)).slice(1)).toEqual([null, null, null]);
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

/** The rooms that came after: the lessons page, the deck list, the shelf's six and Today's stars. */
const KANKEN = json('data/proprietary_safe/kanken.json').levels;
const room = (level, extra = {}) => {
  const run = levelApp(level, extra);
  run(`D.kanken = ${JSON.stringify(KANKEN)}`);
  run(`window = { BunkiKanjiCourse: {
    listUnits: () => ${units()}, lessonId: (unit, kind) => unit + ':' + kind,
  } }`);
  return run;
};

test('the lessons page leads with the group and the lanes nearest the level; every lane stays; no level, as before', () => {
  const order = (level) => room(level)('lessonOrder()');
  const words = ['N5', 'N4', 'N3', 'N2']; // the word lessons hold no N1 lane
  const none = order(null);
  expect([...none.groups]).toEqual(['course', 'word', 'kanji']);
  expect([...none.word]).toEqual(words);
  expect(none.kanji[0]).toBe('10級');
  expect(order('N5')).toEqual(none);
  const n1 = order('N1');
  expect([...n1.groups]).toEqual(['kanji', 'word', 'course']);
  expect(n1.kanji[0]).toBe('準2級');
  expect(n1.word[0]).toBe('N2');
  expect(n1.title[1]).toContain('N1');
  // a heading that promises the entrance's order stands only over lanes nobody moved
  expect(none.title[1]).toBe('From the entrance, in order');
  expect(order('N3').word[0]).toBe('N3');
  expect(order('N3').title[1]).toBe('Nearest N3 first');
  expect(order('N4').title[1]).toBe('Nearest N4 first');
  const n2 = order('N2');
  expect([...n2.groups]).toEqual(['word', 'kanji', 'course']);
  expect([n2.word[0], n2.kanji[0]]).toEqual(['N2', '4級']);
  for (const lanes of [n1, n2, order('N3'), order('N4')]) {
    expect([...lanes.groups].sort()).toEqual(['course', 'kanji', 'word']);
    expect([...lanes.word].sort()).toEqual([...words].sort());
    expect([...lanes.kanji].sort()).toEqual([...none.kanji].sort());
  }
});

test('the course’s next unit: at N3 one with a kanji at N3, else the first not done', () => {
  const next = (level) => room(level)('nextCourseUnit().id');
  expect(next(null)).toBe('shapes');
  expect(next('N5')).toBe('shapes');
  expect(next('N3')).toBe('sound-clues');
});

test('the deck list: the deck at the level first; below N2, where no deck lies, that level’s words in short lessons', () => {
  const decks = `[{ id: 'n2' }, { id: 'n1' }, { id: 'senmon' }, { id: 'kotoba-mine' }]`;
  const ids = (level) => {
    const run = room(level);
    run(`DOJO_DECKS = ${decks}; tx = (ja, en) => en`);
    return run(`(() => { const out = []; lessonsDeckRow((id, title, sub) => out.push(title, sub));
      return [...out, ...decksInOrder().map((deck) => deck.id)]; })()`);
  };
  const rest = ['senmon', 'kotoba-mine'];
  expect([...ids(null)]).toEqual(['n2', 'n1', ...rest]);
  expect([...ids('N1')]).toEqual(['n1', 'n2', ...rest]);
  expect([...ids('N2')]).toEqual(['n2', 'n1', ...rest]);
  expect([...ids('N5')]).toEqual(['N5 words · in short lessons', '706 words', 'n2', 'n1', ...rest]);
  expect(ids('N3')[0]).toBe('N3 words · in short lessons');
});

test('the context cards: words a JLPT list names at the level first, the unlisted ones as N1; none lost', () => {
  const deck = json('decks/context-dense/deck.json');
  const [, order] = /newOrder: (\(cards\) => .*?),\n\s+onAnswer/su.exec(
    readFileSync(new URL('corridor.js', CORRIDOR), 'utf8'),
  );
  const first = (level) => {
    const cards = (deck.cards || deck).map(({ target }) => ({ target }));
    const run = room(level);
    const out = [...run(`(${order})(${JSON.stringify(cards)})`)].map((card) => card.target);
    expect([...out].sort()).toEqual(cards.map((card) => card.target).sort());
    return {
      out,
      listed: out.slice(0, 19).map((w) => run(`listedLevelNumber(${JSON.stringify(w)})`)),
    };
  };
  const plain = (deck.cards || deck).map((card) => card.target);
  expect(first(null).out).toEqual(plain);
  // the deck holds one N5 word, no N4 one and eighteen at N3
  expect(first('N5').listed).toEqual([5, ...Array(18).fill(3)]);
  expect(first('N1').listed.every((n) => n === 1 || n === null)).toBe(true);
});

test('the guided practice says it has N2 only when another level is chosen', () => {
  const line = (level) => {
    const run = room(level);
    run('tx = (ja, en) => en');
    return run('guidedDoorLine()');
  };
  expect(line('N5')).toContain('N2 only for now');
  expect(line('N1')).toContain('N2 only for now');
  expect(line('N2')).toBe(line(null));
  expect(line(null)).not.toContain('N2');
});

test('the shelf’s six: nearest the level, no reading with a review open, none twice; no level, reviewed readings only', () => {
  const index = json('data/articles/index.json').articles.filter(
    (p) => !String(p.file || '').startsWith('archive/'),
  );
  const step = (p) => String(p.authorLevel || p.readingFacets?.jlpt || '').replace(/\+$/u, '');
  const at = (level, day = '2026-12-26') => {
    const lead = level ? index.find((p) => step(p) === level) : null;
    const run = room(level);
    run('storyLevel = (p) => ({ step: p.step })');
    const stories = JSON.stringify(index.map((p) => ({ ...p, step: step(p) })));
    const picks = run(`shelfDailySix(${stories}, ${JSON.stringify({ day, lead, level })})`);
    expect(new Set(picks.map((p) => p.id)).size).toBe(6);
    expect(picks.some((p) => p.id === lead?.id || p.pendingVerification)).toBe(false);
    return picks;
  };
  expect(at('N5').map((p) => p.step)).toEqual(['N5', 'N5', 'N5', 'N4', 'N4', 'N4']);
  expect(at('N1').map((p) => p.step)).toEqual(Array(6).fill('N1'));
  for (const p of [...at(null), ...at('N1'), ...at('N2')]) expect(p.review).toBe('approved');
  for (const p of at('N5')) expect(p.review).toBeUndefined();
  const ids = (picks) => picks.map((p) => p.id);
  expect(ids(at('N1'))).toEqual(ids(at('N1')));
  expect(ids(at('N1', '2026-12-27'))).not.toEqual(ids(at('N1')));
});

test('the shelf’s list: the preview’s candidate readings take their level’s place too; no level, they close the list', () => {
  const source = readFileSync(new URL('corridor.js', CORRIDOR), 'utf8');
  const [line] = / {2}matches = nearStories\([^\n]*\n/u.exec(source);
  const near =
    corridorDeclarations('modules/learner.mjs', ['levelDistance', 'nearLevelFirst']) +
    corridorDeclarations('modules/worlds.mjs', [
      'storyLevel',
      'storyVersions',
      'nearerVersion',
      'nearStories',
    ]);
  const list = (lean) => {
    const context = vm.createContext({ lean, D: { passages: [] } });
    vm.runInContext(
      `${near}
       let matches = ['N1','N5','N3'].map((authorLevel) => ({ authorLevel }));
       const candidateMatches = ['N3','N5','N1'].map((authorLevel) => ({ authorLevel, new: 1 }));
       ${line}
       globalThis.out = matches.map((p) => p.authorLevel + (p.new ? 'c' : ''));`,
      context,
    );
    return [...context.out];
  };
  expect(list('N5')).toEqual(['N5', 'N5c', 'N3', 'N3c', 'N1', 'N1c']);
  expect(list('N1')).toEqual(['N1', 'N1c', 'N3', 'N3c', 'N5', 'N5c']);
  expect(list(null)).toEqual(['N1', 'N5', 'N3', 'N3c', 'N5c', 'N1c']);
});

/** The real shelf page over the shipped catalogue and a made-up day beside it. What the page draws around its cards (the
 * masthead, the tools, the footers) is stood in for by one node that takes anything; each card is kept as what it stands for. */
const SHELF_PARTS = ['nearerVersion', 'nearStories', 'cardVersion'];
let shelfSource = null;
function shelfPage(level, { filters = {}, readerPos = {}, readDone = {} } = {}) {
  const row = (id, jlpt, basedOn) => ({
    id,
    title: id,
    file: `${id}.json`,
    source: 'bunki-day',
    addedAt: '2026-12-26',
    readingFacets: { jlpt, forms: [], topics: [] },
    ...(basedOn ? { adaptation: { basedOn } } : {}),
  });
  const day = [row('day-n1', 'N1'), row('day-n1-easy', 'N3', 'day-n1'), row('day-n2', 'N2')];
  shelfSource ??= [
    corridorDeclarations('corridor.js', [
      'ISO_DAY',
      'LEADING_DROP_DAYS',
      'shelfDay',
      'gatherSeries',
      'renderShelfBody',
    ]),
    corridorDeclarations('modules/drift.mjs', [
      'byNewest',
      'newestDropDay',
      'leadingDropDays',
      'byLeadingDrops',
    ]),
    corridorDeclarations('modules/library.mjs', [
      'shelfStories',
      'shelfDailyOrder',
      'shelfDailySix',
    ]),
    corridorDeclarations(
      'modules/worlds.mjs',
      ['storyLevel', 'storyVersions', 'storySeries', ...SHELF_PARTS],
      SHELF_PARTS,
    ),
    corridorDeclarations('modules/learner.mjs', ['levelDistance', 'nearLevelFirst']),
  ].join('\n');
  const cards = [];
  const node = new Proxy(function () {}, {
    get: (_, key) =>
      key === Symbol.toPrimitive ? () => '' : key === Symbol.iterator ? () => [].values() : node,
    set: () => true,
    apply: () => node,
  });
  const known = {
    D: {
      passages: [...json('data/articles/index.json').articles, ...day],
      libraryDiscoverable: () => true,
    },
    S: {
      query: '',
      taken: [],
      readDone,
      readerPos,
      shelfFilters: { sort: 'today', topic: '', jlpt: '', grade: '', text: '', ...filters },
    },
    learnerLevel: () => level,
    owns: (object, key) => Object.hasOwn(object, key),
    bi: () => true,
    tx: (ja, en) => en,
    placesLayout: () => false,
    shelfCurrentDay: () => '2026-12-27',
    allAssessmentEvidence: () => ({ priorities: { targets: [] } }),
    articleVocabulary: () => ({ forms: [] }),
    readingTitle: (p) => p.title,
    window: { __CORRIDOR_STANDALONE__: true },
    shelfCard: (p, rank) => {
      cards.push({ id: p.id, rank, level: stepOfRow(p) });
      return node;
    },
  };
  // a name the page asks for and this test does not hold is the node; what the lifted source or JavaScript itself has is not
  const names = new Proxy(known, {
    has: (_, key) =>
      typeof key === 'string' && key !== 'undefined' && !(key in globalThis && !(key in known)),
    get: (_, key) => (key === Symbol.unscopables ? undefined : key in known ? known[key] : node),
  });
  Function(
    'names',
    `with (names) { return (() => { ${shelfSource}\n return renderShelfBody(); })(); }`,
  )(names);
  return cards;
}
const stepOfRow = (p) => (p.authorLevel || p.readingFacets?.jlpt || '').replace('+', '');

test('the shelf at N3: a story that has an N3 version stands among the N3 ones, and its card is that version', () => {
  const ids = (cards) => cards.map((card) => card.id);
  const three = shelfPage('N3');
  expect(three[0]).toEqual({ id: 'day-n1-easy', rank: 'lead', level: 'N3' });
  expect(ids(three)).not.toContain('day-n1');
  // the same stories as with no level: only the order and the version of a card are another
  const originals = (cards) => ids(cards).map((id) => (id === 'day-n1-easy' ? 'day-n1' : id));
  const adapted = json('data/articles/index.json').articles.filter((p) => p.adaptation?.basedOn);
  const story = (id) => adapted.find((p) => p.id === id)?.adaptation.basedOn || id;
  const all = shelfPage(null);
  expect(originals(three).map(story).sort()).toEqual(ids(all).sort());
  // the levels run outward from N3 in the list
  const away = three
    .filter((card) => card.rank === 'row')
    .slice(6)
    .map((card) => Math.abs(3 - card.level.slice(1)));
  expect(away).toEqual([...away].sort());
});

test('the shelf: an original the learner has opened keeps its card; at N2, N1, with no level or in a filtered list all do', () => {
  const card = (cards) => cards.find((one) => one.id.startsWith('day-n1')).id;
  expect(card(shelfPage('N3', { readerPos: { 'day-n1': 0 } }))).toBe('day-n1');
  expect(card(shelfPage('N3', { readDone: { 'day-n1': 1 } }))).toBe('day-n1');
  expect(card(shelfPage('N3', { readerPos: { 'day-n1-easy': 900 } }))).toBe('day-n1-easy');
  for (const level of ['N2', 'N1', null]) {
    const cards = shelfPage(level);
    expect(cards.filter((one) => /easy|^adapt-/u.test(one.id))).toEqual([]);
  }
  expect(card(shelfPage('N3', { filters: { jlpt: 'N1' } }))).toBe('day-n1');
});

test('Today’s stars: his misses first whatever the level, then the story’s words and the day word’s family nearest it', () => {
  const stars = (level, revlog = [], obslog = []) => {
    const run = room(level, { S: { taken: [], revlog, obslog } });
    run(`D.kanjiWords = { 飲: ['飲む', '飲酒', '飲み物'] }; assessmentLearningModule = null;
      srsKey = (t, id) => t + ':' + id; todaySkyDeckMisses = () => []; notYetMarks = () => [];
      todaySkyWhy = () => ''; todayStoryWords = () => ['開催', '形式', '自然', '学校', '先生', '会社'];`);
    return [...run(`todaySkyPicks('飲む', null, {}).map((pick) => pick.word)`)];
  };
  expect(stars(null).slice(0, 4)).toEqual(['開催', '形式', '自然', '学校']);
  expect(stars('N5').slice(0, 4)).toEqual(['学校', '先生', '会社', '自然']);
  expect(stars('N1').slice(0, 4)).toEqual(['開催', '形式', '自然', '学校']);
  expect(stars(null).slice(-2)).toEqual(['飲酒', '飲み物']);
  expect(stars('N5').slice(-2)).toEqual(['飲み物', '飲酒']);
  expect(stars('N5', [[Date.now(), 'word:換算', 1]])[0]).toBe('換算');
  const now = Date.now();
  expect(
    stars('N5', [
      [now, 'word:換算', 1],
      [now + 1, 'word:換算', 0, 0],
    ]),
  ).not.toContain('換算');
  expect(
    stars(
      'N5',
      [],
      [
        [now, 'dojo', 'word:換算', 1],
        [now + 1, 'dojo', 'word:換算', 0],
      ],
    ),
  ).not.toContain('換算');
  expect(
    stars(
      'N5',
      [],
      [
        [now, 'dojo', 'word:換算', 1],
        [now + 1, 'dojo', 'word:換算', 3],
        [now + 2, 'dojo', 'word:換算', 0],
      ],
    )[0],
  ).toBe('換算');
});

test('the Living World: the words under a kanji stand nearest the level first; no level, the everyday ones as before', () => {
  // as the app builds it: the graded words first, the easiest level first, then the shorter ones
  const rank = (w) => (D.words[w]?.jlpt ? (5 - D.words[w].jlpt) * 10 : 190) + Math.min(w.length, 9);
  const listed = [
    ...new Set([...Object.values(D.words).map((row) => row.w), ...Object.keys(D.dict)]),
  ];
  const kanjiWords = {};
  const source = [
    corridorDeclarations('corridor.js', ['livingWorldHost']),
    corridorDeclarations('modules/worlds.mjs', ['livingWords'], ['livingWords']),
    corridorDeclarations('modules/learner.mjs', [
      'listedLevelNumber',
      'levelDistance',
      'nearLevelFirst',
    ]),
  ].join('\n');
  const under = (level, ch, limit) => {
    kanjiWords[ch] ??= listed
      .filter((w) => w.includes(ch))
      .sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
    const context = vm.createContext({
      D: { ...D, kanjiWords },
      learnerGlosses,
      learnerLevel: () => level,
    });
    vm.runInContext(source, context);
    return [...vm.runInContext('livingWorldHost()', context).findWords(ch, limit)];
  };
  const level = (word) => D.words[word]?.jlpt ?? (Number(D.dict[word].jlpt?.slice(1)) || null);
  const words = (rows) => rows.map((row) => row.word);
  expect(words(under(null, '生'))).toEqual(['先生', '学生', '生徒']);
  expect(words(under('N5', '生')).map(level)).toEqual([5, 5, 5]);
  expect(words(under('N1', '生')).map(level)).toEqual([1, 1, 1]);
  for (const want of ['N5', 'N4', 'N3', 'N2', 'N1']) {
    const away = words(under(want, '生', 40)).map((w) =>
      level(w) ? Math.abs(level(w) - want.slice(1)) : 9,
    );
    expect(away, want).toEqual([...away].sort((a, b) => a - b));
  }
  // the same words, each with its reading and meaning, in another order
  const all = (want) => under(want, '生', 999).map((row) => JSON.stringify(row));
  expect(all('N1').sort()).toEqual(all(null).sort());
});

/** The real page of the older news over the real archive, with the smallest page that keeps what is put on it. */
function olderNews(level, { articles, open = [] } = {}) {
  const NEAR = ['BAND_LEVEL', 'NOT_NEAR_LEVEL', 'nearArchive', 'archiveNear', 'archiveRow'];
  const el = (tag, cls, text) => ({
    tag,
    cls: cls || '',
    text,
    kids: [],
    dataset: {},
    append(...kids) {
      this.kids.push(...kids.filter(Boolean));
    },
    setAttribute() {},
    addEventListener() {},
  });
  const context = vm.createContext({
    D: { archive: articles || json('data/articles/archive-index.json').articles },
    S: { archiveYears: new Set(open), readDone: {} },
    ROOM_NAMES: { rooms: { archive: ['記事の書庫', 'Older news'] } },
    el,
    bi: () => true,
    tx: (ja, en) => en,
    owns: (object, key) => Object.hasOwn(object, key),
    learnerLevel: () => level,
    shelfPageHead: (page) => page.append(el('header', 'head')),
  });
  vm.runInContext(
    [
      corridorDeclarations('corridor.js', ['ISO_DAY', 'shelfDay', 'renderArchive']),
      corridorDeclarations('modules/drift.mjs', ['byNewest']),
      corridorDeclarations('modules/library.mjs', ['levelPhrase', ...NEAR], NEAR),
      corridorDeclarations('modules/learner.mjs', ['levelDistance', 'nearLevelFirst']),
    ].join('\n'),
    context,
  );
  const main = el('main');
  vm.runInContext('renderArchive', context)(main);
  const all = (node) => [node, ...node.kids.flatMap((kid) => (kid.kids ? all(kid) : []))];
  const parts = main.kids[0].kids;
  const near = parts.find((node) => node.dataset.nearLevel);
  const rows = (node) => all(node).filter((one) => one.dataset.passage);
  return {
    parts: parts.map((node) => (node === near ? 'near' : node.cls)),
    near: near && { level: near.dataset.nearLevel, rows: rows(near) },
    title: near && all(near).find((node) => node.tag === 'h2')?.text,
    list: rows(parts.at(-1)),
    years: all(parts.at(-1))
      .map((node) => node.dataset.year)
      .filter(Boolean),
  };
}

test('older news: a row of at most three near the chosen level stands above the list, which stays newest first', () => {
  const archive = json('data/articles/archive-index.json').articles;
  const bands = ['上級', '中級後半', '中級前半', '初級後半', '初級前半'];
  const step = (id) => {
    const { band } = archive.find((a) => a.id === id).grading.signals.jreadability;
    return bands.findIndex((name) => band.startsWith(name)) + 1;
  };
  const dates = (ids) => ids.map((id) => archive.find((a) => a.id === id).date);
  for (const [level, steps] of [
    ['N1', [1, 1, 1]],
    ['N2', [2, 2, 2]],
    ['N3', [3, 3, 3]],
    ['N4', [4, 3, 3]],
  ]) {
    const page = olderNews(level);
    expect(page.parts, level).toEqual(['head', 'near', 'shelf-sec']);
    expect(page.title).toBe('Near your level');
    const ids = page.near.rows.map((row) => row.dataset.passage);
    expect([page.near.level, ids.map(step)]).toEqual([level, steps]);
    const nearest = dates(ids.filter((id) => step(id) === steps.at(-1)));
    expect(nearest).toEqual([...nearest].sort().reverse());
    const open = archive.filter((a) => step(a.id) === steps.at(-1) && !KEPT_OUT.includes(a.id));
    const newest = dates(open.map((a) => a.id)).sort();
    expect(nearest[0]).toBe(newest.at(-1));
  }
  // the same card as in the list: an article that stands in both is drawn alike
  const { near, list } = olderNews('N2', { open: ['2026', '2025'] });
  const twin = list.find((row) => row.dataset.passage === near.rows[0].dataset.passage);
  expect(JSON.stringify(near.rows[0])).toBe(JSON.stringify(twin));
});

// swimsuit and gravure stories, crimes against people, bare result tables
const KEPT_OUT = [45137, 45128, 45031, 45224, 45221, 45216, 45197, 45048, 45114, 7172].map(
  (id) => `wikinews:${id}`,
);

test('older news: some stories never stand in the row near the level, and all of them stay in the list', () => {
  for (const level of ['N1', 'N2', 'N3', 'N4']) {
    const ids = olderNews(level).near.rows.map((row) => row.dataset.passage);
    expect(
      ids.filter((id) => KEPT_OUT.includes(id)),
      level,
    ).toEqual([]);
  }
  const list = olderNews('N3', { open: ['2026'] }).list.map((row) => row.dataset.passage);
  expect(KEPT_OUT.filter((id) => !list.includes(id))).toEqual([]);
});

test('older news: no level, or fewer than three articles within a step of it, and the page is as it was', () => {
  const before = olderNews(null, { open: ['2026'] });
  expect([before.parts, before.near]).toEqual([['head', 'shelf-sec'], undefined]);
  // two of the 686 are at N5 or N4
  expect(olderNews('N5').near).toBeUndefined();
  const three = json('data/articles/archive-index.json').articles.slice(0, 2);
  expect(olderNews('N1', { articles: three }).near).toBeUndefined();
  for (const level of ['N1', 'N3', 'N5']) {
    const page = olderNews(level, { open: ['2026'] });
    expect(page.years).toEqual(before.years);
    expect(page.list.map((row) => row.dataset.passage)).toEqual(
      before.list.map((row) => row.dataset.passage),
    );
  }
});

test('the word web shows a slow example only on the plate still asking for it', async () => {
  for (const away of [false, true]) {
    let resolve;
    const pending = new Promise((done) => {
      resolve = done;
    });
    const timers = [];
    let available = false;
    const section = {
      isConnected: true,
      classList: { contains: () => false },
      contains: () => false,
      dataset: { wwCentre: 'word:元気' },
      querySelector: () => null,
      replaceWith: () => {
        section.isConnected = false;
      },
    };
    let key = '元気';
    const host = vm.createContext({
      window: new EventTarget(),
      document: { activeElement: null, getElementById: () => null },
      setTimeout: (callback) => timers.push(callback),
      wwTrail: () => [{ type: 'word', key }],
      D: { exampleDesk: { ready: () => available } },
      ensureBankExamples: () => pending,
      sealStrip: null,
      sealPending: null,
      S: { stack: [] },
      wwPassages: () => (available ? [{ target: '元気' }] : []),
      renderWordWeb: () => ({}),
    });
    vm.runInContext(corridorDeclarations('modules/return.mjs', ['replaceWordWeb']), host);
    vm.runInContext(corridorDeclarations('corridor.js', ['wwWatchPassages']), host);
    host.wwWatchPassages(section, 0);
    // All five opportunities can expire before the example desk settles.
    for (let tick = 0; tick < 5; tick++) timers.shift()?.();
    expect(section.isConnected).toBe(true);
    if (away) key = '電話';
    available = true;
    resolve();
    await pending;
    await Promise.resolve();
    expect(section.isConnected).toBe(away);
  }
});

test.each([1, 6])(
  'after %i polls under an open slip the example arrives with focus on the same glyph',
  (polls) => {
    const timers = [];
    const glyph = { matches: (selector) => selector === '.ww-c-glyph' };
    let slip = {};
    let restored;
    const next = {
      querySelector: (selector) => ({
        focus: ({ preventScroll }) => {
          restored = [selector, preventScroll];
        },
      }),
    };
    const section = {
      isConnected: true,
      classList: { contains: () => false },
      contains: (node) => node === glyph,
      dataset: { wwCentre: 'word:元気' },
      querySelector: () => null,
      replaceWith: (replacement) => {
        expect(replacement).toBe(next);
        section.isConnected = false;
      },
    };
    const document = { activeElement: slip, getElementById: (id) => (id === 'mini' ? slip : null) };
    const host = vm.createContext({
      window: new EventTarget(),
      document,
      miniAnchor: glyph,
      setTimeout: (callback) => timers.push(callback),
      wwTrail: () => [{ type: 'word', key: '元気' }],
      D: { exampleDesk: { ready: () => true } },
      sealStrip: null,
      sealPending: null,
      S: { stack: [] },
      wwPassages: () => [{ target: '元気' }],
      renderWordWeb: () => next,
    });
    vm.runInContext(corridorDeclarations('modules/return.mjs', ['replaceWordWeb']), host);
    vm.runInContext(corridorDeclarations('corridor.js', ['wwWatchPassages']), host);
    host.wwWatchPassages(section, 0);
    for (let tick = 0; tick < polls; tick++) {
      timers.shift()?.();
      expect(section.isConnected).toBe(true);
      expect(restored).toBe(undefined);
    }
    // Escape returns focus to the headword button. No other gesture or refresh follows.
    slip = null;
    document.activeElement = glyph;
    timers.shift()?.();
    expect(section.isConnected).toBe(false);
    expect(restored).toEqual(['.ww-c-glyph', true]);
    expect(timers.length).toBe(0);
  },
);

for (const change of [false, true]) {
  test(
    change
      ? 'late examples redraw changed neighbours'
      : 'a late example leaves the same pressed neighbour in place',
    async () => {
      const dataset = { wwCentre: 'word:元気' };
      const held = { key: '健康', isConnected: true, isEqualNode: (other) => other.key === '健康' };
      const cards = [held];
      const rows = [];
      const passage = { key: 'bank:3', target: '元気' };
      const sentence = { text: '元気です。', source: passage.key };
      const translation = { text: 'I am well.' };
      const layer = {
        querySelector: () => null,
        append: (...items) => cards.push(...items),
      };
      const replacements = [];
      const section = {
        dataset,
        isConnected: true,
        classList: { contains: () => false, add() {} },
        contains: () => false,
        querySelectorAll: () => [held],
        querySelector(selector) {
          if (selector === '.ww-nodes') return layer;
          if (selector === '.ww-actions') return { before: (...items) => rows.push(...items) };
          if (selector === '.ww-wires' || selector === '.ww-legend') {
            return { replaceWith: (item) => replacements.push(item) };
          }
          return null;
        },
        replaceWith() {
          section.isConnected = held.isConnected = false;
        },
      };
      const next = {
        dataset,
        querySelector: (selector) => (selector === '.ww-n-passage' ? passage : selector),
        querySelectorAll: (selector) =>
          selector.startsWith('.ww-node:not')
            ? [{ key: change ? '電話' : '健康' }]
            : selector.includes('.ww-n-passage')
              ? [passage]
              : [sentence, translation],
      };
      let arrive;
      const pending = new Promise((resolve) => {
        arrive = resolve;
      });
      const host = vm.createContext({
        window: { scrollY: 0 },
        document: { activeElement: null, getElementById: () => null },
        wwTrail: () => [{ type: 'word', key: '元気' }],
        D: { exampleDesk: { ready: () => false } },
        ensureBankExamples: () => pending,
        sealStrip: null,
        sealPending: null,
        S: { stack: [] },
        wwPassages: () => [passage],
        renderWordWeb: () => next,
      });
      vm.runInContext(corridorDeclarations('modules/return.mjs', ['replaceWordWeb']), host);
      vm.runInContext(corridorDeclarations('corridor.js', ['wwWatchPassages']), host);
      host.wwWatchPassages(section, 0);
      // WebKit can settle the pending example after mouseup but before click.
      arrive();
      await pending;
      if (change) {
        expect(held.isConnected).toBe(false);
        return;
      }
      expect(held.isConnected).toBe(true);
      expect(cards[0]).toBe(held);
      expect(cards).toEqual([held, passage]);
      expect(rows).toEqual([sentence, translation]);
      expect(replacements.sort()).toEqual(['.ww-legend', '.ww-wires']);
    },
  );
}

test('a changing word or grammar slot stays protected after pointerup and before click', () => {
  for (const kind of ['.ww-node', '.ww-c-glyph']) {
    const view = new EventTarget();
    const frames = [];
    const layer = { dataset: {} };
    const button = { dataset: {}, parentElement: layer };
    const glyph = { closest: (selector) => (selector.split(', ').includes(kind) ? button : null) };
    const host = vm.createContext({
      window: view,
      AbortController: globalThis.AbortController,
      requestAnimationFrame: (callback) => frames.push(callback),
    });
    vm.runInContext(
      corridorDeclarations(
        'modules/return.mjs',
        ['wordOpenPress', 'guardWordOpen'],
        ['wordOpenPress', 'guardWordOpen'],
      ),
      host,
    );
    host.guardWordOpen({ target: glyph, pointerId: 42, isPrimary: true, button: 0 });
    expect(layer.dataset.wwHolding).toBe('1');
    view.dispatchEvent(Object.assign(new Event('pointerup'), { pointerId: 42 }));
    // The ordinary hold release clears its own marker on the button.
    delete button.dataset.wwHolding;
    expect(layer.dataset.wwHolding).toBe('1');
    frames.splice(0).forEach((frame) => frame());
    expect(layer.dataset.wwHolding).toBe(undefined);
  }
});
