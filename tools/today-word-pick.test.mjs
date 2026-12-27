/* global URL, setTimeout */
/** Today's word comes from his own study and says why (John, 2026-11-10: "how is the word connected to the user or the
 * study or progress? … it should be INSTRUCTIVE but accurate"). The actual todayWordOfDay and the why line are lifted
 * from the corridor and run over fixture records at a fixed clock; the first rule that yields a word wins:
 *   a  a word card due today whose latest answer was wrong (given before today)   "You missed this on 8 Nov."
 *   b  the word saved last (before today) that he has not studied                  "You saved this on 3 Nov."
 *   c  a word of today's reading he has neither marked known nor saved             "From today's reading."
 *   d  the next new word of the deck he studies                                    "Next in your N2 deck."
 * The pick holds all day for one record, and moves on once he studies or saves the word. */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, test } from 'vitest';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';

const json = (path) => JSON.parse(readFileSync(new URL(path, CORRIDOR), 'utf8'));
const D = {
  dict: json('data/share_alike/dict.json').words,
  words: json('data/share_alike/words.json').words,
  kanji: json('data/share_alike/kanji.json').kanji,
};
const source = [
  corridorDeclarations(
    'corridor.js',
    [
      'TODAY_JA_WORD',
      'srsKey',
      'plainRecord',
      'nonEmptyString',
      'metReadable',
      'wordStudied',
      'todayWordOfDay',
    ],
    [],
  ),
  corridorDeclarations(
    'corridor.js',
    ['todayKnownWords', 'todayFreshPool'],
    ['todayKnownWords', 'todayFreshPool'],
  ),
  corridorDeclarations('modules/drift.mjs', ['dayKey', 'startOfDay', 'todayHash', 'todayDueKeys']),
  corridorDeclarations('modules/drift.mjs', ['todayWordWhy'], ['todayWordWhy']),
  corridorDeclarations('modules/drift.mjs', [
    'todayKanji',
    'todayPartStrokes',
    'todayIsRadical',
    'todaySharedPart',
  ]),
].join('\n');

const at = (d, h = 10, m = 0) => new Date(2026, 10, d, h, m).getTime();
const iso = (ms) => new Date(ms).toISOString();
const card = (dueMs, state = 2) => ({
  due: iso(dueMs),
  state,
  stability: 3,
  difficulty: 5,
  reps: 3,
  lapses: 1,
  last_review: iso(dueMs - 86400000),
});
const PASSAGE = {
  id: 'wikinews:1403',
  readingFacets: {
    forms: [
      'ある',
      '世界',
      '自然',
      '遺産',
      '絶滅',
      '登録',
      '審議',
      '保全',
      '暫定',
      '推薦',
      '稜線',
      '哺乳',
      '流氷',
    ],
  },
};

/** One run of the actual pick at a clock, over one record, in one interface language. */
function run(
  record,
  { now = at(10, 9), read = PASSAGE, deck = null, ja = false, level = null } = {},
) {
  const NOW = now;
  class FixedDate extends Date {
    constructor(...args) {
      super(...(args.length ? args : [NOW]));
    }
    static now() {
      return NOW;
    }
  }
  const S = { taken: [], srs: {}, revlog: [], obslog: [], suspended: {}, met: null, ...record };
  const context = vm.createContext({
    D,
    S,
    Date: FixedDate,
    MONTHS_EN: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    PART_WRITTEN: {},
    LEARN_STAGE_DECKS: [
      ['n2', 'N2', 'N2'],
      ['n1', 'N1', 'N1'],
      ['senmon', '専門', 'Fields'],
    ],
    bi: () => !ja,
    tx: (jaText, en) => (ja ? jaText : en),
    savedAnswerFor: ({ id }) => ({ status: 'available', reading: D.dict[id]?.r || '' }),
    todayReadPick: () => (read ? { passage: read, count: 0 } : null),
    // The pick reads the reading's catalogue forms through articleVocabulary (1ffe42374), which drops forms a date
    // reading owns (pinned in prototypes/corridor/tools/test-vocabulary-ownership.mjs). This fixture has no date, so
    // its whole list stands.
    articleVocabulary: (p) => ({
      forms: Array.isArray(p?.readingFacets?.forms) ? p.readingFacets.forms : [],
    }),
    todayDeckNext: () => deck,
    todayQueue: () => ({ order: [], new: [], learn: [], review: [], held: 0 }),
    learnerLevel: () => level,
  });
  vm.runInContext(source, context);
  const pick = vm.runInContext('todayWordOfDay(null)', context);
  if (!pick) return null;
  context.pick = pick;
  const why = vm.runInContext(
    "typeof todayWordWhy === 'function' ? todayWordWhy(pick) : ''",
    context,
  );
  return { word: pick.word, reading: pick.reading, from: pick.from, why };
}

const knownKey = (id, reading) => JSON.stringify([1, 'word', id, 'core', null, reading]);

describe("Today's word from his own study", () => {
  test('a · a card due today that he last answered wrong: the latest such miss, and when', () => {
    const record = {
      taken: [
        { t: 'word', id: '談話', ts: at(1), started: at(1) },
        { t: 'word', id: '保全', ts: at(2), started: at(2) },
        { t: 'word', id: '推薦', ts: at(2), started: at(2) },
        { t: 'word', id: '審議', ts: at(4), started: at(4) },
        { t: 'word', id: '遺産', ts: at(3) },
      ],
      srs: {
        'word:談話': card(at(10, 8)),
        // missed later, but not due until tomorrow
        'word:保全': card(at(11, 8)),
        // missed later and due today, but the miss was taken back (undo)
        'word:推薦': card(at(10, 7)),
        // missed and due, but answered again today: he has studied it
        'word:審議': card(at(10, 8, 30), 1),
      },
      revlog: [
        [at(7), 'word:談話', 3, 2],
        [at(8), 'word:談話', 1, 2],
        [at(9), 'word:保全', 1, 2],
        [at(9, 11), 'word:推薦', 1, 2],
        [at(9, 11, 1), 'word:推薦', 0, 3],
        [at(9, 12), 'word:審議', 1, 2],
        [at(10, 8), 'word:審議', 1, 1],
      ],
    };
    expect(run(record)).toEqual({
      word: '談話',
      reading: 'だんわ',
      from: 'missed',
      why: 'You missed this on 8 Nov.',
    });
    expect(run(record, { ja: true }).why).toBe('11月8日にまちがえた語');
  });

  test('b · the word he saved last (before today) and has not studied, and when', () => {
    const record = {
      taken: [
        { t: 'word', id: '遺産', ts: at(3) },
        { t: 'word', id: '絶滅', ts: at(1) },
        // studied: it has a schedule
        { t: 'word', id: '登録', ts: at(5), started: at(5) },
        // saved today: Today keeps the day's word it had
        { t: 'word', id: '暫定', ts: at(10, 8) },
      ],
      srs: { 'word:登録': card(at(14)) },
      revlog: [[at(6), 'word:登録', 3, 0]],
    };
    expect(run(record)).toEqual({
      word: '遺産',
      reading: 'いさん',
      from: 'saved',
      why: 'You saved this on 3 Nov.',
    });
    expect(run(record, { ja: true }).why).toBe('11月3日に保存した語');
  });

  test('c · a word of today’s reading he has neither marked known nor saved', () => {
    const record = {
      taken: [{ t: 'word', id: '遺産', ts: at(3), started: at(3) }],
      srs: { 'word:遺産': card(at(20)) },
      revlog: [[at(3, 11), 'word:遺産', 3, 0]],
      met: {
        version: 1,
        entries: {
          [knownKey('稜線', 'りょうせん')]: {
            first: 1,
            last: 1,
            days: 1,
            said: { value: 'known', at: at(4), cursor: 1 },
          },
        },
      },
    };
    const seen = run(record);
    expect(seen.from).toBe('read');
    expect(seen.why).toBe("From today's reading.");
    expect(run(record, { ja: true }).why).toBe('今日の読み物から');
    expect(PASSAGE.readingFacets.forms).toContain(seen.word);
    // never a saved word, a word marked known, a kana-only word, or a word the core dictionary lacks
    expect(['遺産', '稜線', 'ある']).not.toContain(seen.word);
    expect(D.dict[seen.word]).toBeTruthy();
    expect(seen.reading).toBe(D.dict[seen.word].r);
    // his level first: an N1 or N2 word when the reading has one
    const level = (w) => Number(D.words[w]?.jlpt) || Number(String(D.dict[w]?.jlpt || '').slice(1));
    expect([1, 2]).toContain(level(seen.word));
  });

  test('d · the next new word of the deck he studies, named', () => {
    const deck = { term: '高学歴', reading: 'こうがくれき', deck: 'n2' };
    expect(run({}, { read: null, deck })).toEqual({
      word: '高学歴',
      reading: 'こうがくれき',
      from: 'deck',
      why: 'Next in your N2 deck.',
    });
    expect(run({}, { read: null, deck, ja: true }).why).toBe('N2デッキの次の語');
    expect(run({}, { read: null, deck: { ...deck, deck: 'senmon' } }).why).toBe(
      'Next in your Fields deck.',
    );
  });

  test('the empty record: today’s reading gives the word; with no reading and no deck there is none', () => {
    expect(run({}).from).toBe('read');
    expect(run({}, { read: null, deck: null })).toBeNull();
  });

  test('the first rule that yields wins: a miss outranks a saved word, a saved word the reading', () => {
    const record = {
      taken: [
        { t: 'word', id: '談話', ts: at(1), started: at(1) },
        { t: 'word', id: '遺産', ts: at(3) },
      ],
      srs: { 'word:談話': card(at(10, 8)) },
      revlog: [[at(8), 'word:談話', 1, 2]],
    };
    expect(run(record).from).toBe('missed');
    expect(run({ ...record, revlog: [[at(8), 'word:談話', 3, 2]] }).word).toBe('遺産');
  });

  test('one word all day for one record, and the next one once he studies or saves it', () => {
    const morning = run({}, { now: at(10, 6) });
    expect(run({}, { now: at(10, 23, 50) })).toEqual(morning);
    // he saves the reading's word: the next load moves on to another word of the reading
    const saved = run(
      { taken: [{ t: 'word', id: morning.word, ts: at(10, 12) }] },
      { now: at(10, 13) },
    );
    expect(saved.from).toBe('read');
    expect(saved.word).not.toBe(morning.word);
    // saving another word of the reading does not move the day's word
    const other = PASSAGE.readingFacets.forms.find(
      (w) => w !== morning.word && D.dict[w] && /\p{Script=Han}/u.test(w),
    );
    expect(
      run({ taken: [{ t: 'word', id: other, ts: at(10, 12) }] }, { now: at(10, 13) }).word,
    ).toBe(morning.word);
    // b: studying the saved word moves on to the one saved before it
    const record = {
      taken: [
        { t: 'word', id: '遺産', ts: at(3) },
        { t: 'word', id: '絶滅', ts: at(1) },
      ],
    };
    expect(run(record).word).toBe('遺産');
    const studied = {
      ...record,
      srs: { 'word:遺産': card(at(12)) },
      revlog: [[at(10, 8), 'word:遺産', 3, 0]],
    };
    expect(run(studied)).toMatchObject({ word: '絶滅', why: 'You saved this on 1 Nov.' });
  });
});

/** M10 (John, 2026-12-20: "LEVEL SLIDER IS SUPPOSSED TO ADJUST TNE ENTIRETY OF ALL THE CONTENTS"): the slider's level
 * (learnerLevel) picks today's word from the reading, nearest the level first, and the deck it falls back to is the one
 * at the level; below the decks (N3 to N5) there is none. With no level chosen the pick is as it was. */
describe("Today's word follows the learner's level", () => {
  const level = (w) =>
    Number(D.words[w]?.jlpt) || Number(String(D.dict[w]?.jlpt || '').slice(1)) || null;

  test('the reading’s word nearest the level: N4 at N5 (the reading has no N5 word), N3 at N3, N1 at N1', () => {
    expect(run({}, { level: 'N5' })).toMatchObject({ word: '世界', from: 'read' });
    expect(level(run({}, { level: 'N3' }).word)).toBe(3);
    expect(level(run({}, { level: 'N1' }).word)).toBe(1);
    // the level moves the word; no level keeps N1 and N2 first
    expect(run({}, { level: 'N5' }).word).not.toBe(run({}, { level: 'N1' }).word);
    expect([1, 2]).toContain(level(run({}).word));
  });

  const deckSource = corridorDeclarations('corridor.js', ['todayDeckAsk', 'todayDeckNext']);
  async function deckAsk(levelNow) {
    const asked = [];
    const context = vm.createContext({
      window: {},
      localStorage: { getItem: () => null },
      sharedStudyActive: () => false,
      dayKey: () => '2026-11-10',
      LEARN_STAGE_DECKS: [
        ['n2', 'N2', 'N2'],
        ['n1', 'N1', 'N1'],
        ['senmon', '専門', 'Fields'],
      ],
      learnerLevel: () => levelNow,
      loadDeckPlayer: () =>
        Promise.resolve({
          nextNewWord: (ids) => {
            asked.push(ids);
            return null;
          },
        }),
      todayDrawLateWord: () => {},
    });
    vm.runInContext(deckSource, context);
    vm.runInContext('todayDeckNext()', context);
    await new Promise((done) => setTimeout(done, 0));
    return asked;
  }

  test('the deck it falls back to is the deck at the level; none below N2; all three with no level', async () => {
    expect(await deckAsk('N1')).toEqual([['n1']]);
    expect(await deckAsk('N2')).toEqual([['n2']]);
    expect(await deckAsk('N5')).toEqual([]);
    expect(await deckAsk('N3')).toEqual([]);
    expect(await deckAsk(null)).toEqual([['n2', 'n1', 'senmon']]);
  });
});

/* Today's reading and the learner's level (M10: the slider changes the articles too). The real todayReadPick runs over the
 * shipped catalogue, and over made-up day articles laid beside it. */
const readingSource = [
  corridorDeclarations('corridor.js', ['ISO_DAY', 'LEADING_DROP_DAYS', 'shelfDay']),
  corridorDeclarations('modules/drift.mjs', [
    'byNewest',
    'newestDropDay',
    'leadingDropDays',
    'byLeadingDrops',
    'todayReadPick',
  ]),
  corridorDeclarations('modules/library.mjs', ['shelfStories']),
  corridorDeclarations('modules/worlds.mjs', ['storyLevel', 'storyVersions']),
  corridorDeclarations('modules/learner.mjs', ['levelDistance']),
].join('\n');
const CATALOGUE = json('data/articles/index.json').articles;
const stepOf = (p) => (p.authorLevel || p.readingFacets?.jlpt || '').replace('+', '');
const idsAt = (...levels) => CATALOGUE.filter((p) => levels.includes(stepOf(p))).map((p) => p.id);
const dayRow = (id, jlpt, basedOn) => ({
  id,
  title: id,
  file: `${id}.json`,
  source: 'bunki-day',
  addedAt: '2026-12-26',
  readingFacets: { jlpt, forms: [] },
  ...(basedOn ? { adaptation: { basedOn } } : {}),
});
const DAY_ROWS = [dayRow('made-up-n1', 'N1'), dayRow('made-up-n1-easy', 'N3', 'made-up-n1')];

function reading(level, { read = [], day = [], taken = [] } = {}) {
  const context = vm.createContext({
    D: { passages: [...CATALOGUE, ...day] },
    S: { readDone: Object.fromEntries(read.map((id) => [id, 1])), taken },
    owns: (o, k) => Object.hasOwn(o, k),
    learnerLevel: () => level,
    articleVocabulary: (p) => ({ forms: p.readingFacets?.forms || [] }),
  });
  vm.runInContext(readingSource, context);
  return vm.runInContext('todayReadPick()', context)?.passage;
}

describe("Today's reading at the learner's level", () => {
  test('a level with unread stories hands over one of them', () => {
    for (const level of ['N5', 'N4', 'N3', 'N2', 'N1']) expect(stepOf(reading(level))).toBe(level);
  });

  test('N5: once its stories are read the nearest level comes next, never the newest of all', () => {
    expect(stepOf(reading('N5', { read: idsAt('N5') }))).toBe('N4');
    expect(stepOf(reading('N5', { read: idsAt('N5', 'N4') }))).toBe('N3');
  });

  test('N4 and N3: the level below comes before the level above', () => {
    expect(stepOf(reading('N4', { read: idsAt('N4') }))).toBe('N5');
    expect(stepOf(reading('N4', { read: idsAt('N4', 'N5') }))).toBe('N3');
    expect(stepOf(reading('N3', { read: idsAt('N3') }))).toBe('N4');
    expect(stepOf(reading('N3', { read: idsAt('N3', 'N4') }))).toBe('N2');
  });

  test('a saved word draws a story from the nearest level only', () => {
    const word = CATALOGUE.find((p) => stepOf(p) === 'N1' && p.readingFacets.forms.length)
      .readingFacets.forms[0];
    const taken = [{ t: 'word', id: word }];
    expect(stepOf(reading('N5', { read: idsAt('N5'), taken }))).toBe('N4');
  });

  test('N3: a day’s article counts at the level of its N3 version', () => {
    const day = DAY_ROWS;
    expect(reading('N3', { day }).id).toBe('made-up-n1-easy');
    expect(reading('N1', { day }).id).toBe('made-up-n1');
    // read in either version, it is not handed over again while there are others at the level
    for (const id of ['made-up-n1', 'made-up-n1-easy']) {
      const next = reading('N3', { day, read: [id] });
      expect([stepOf(next), next.id.startsWith('made-up')]).toEqual(['N3', false]);
    }
  });

  test('with no level chosen the newest story comes, in its own version', () => {
    expect(reading(null, { day: DAY_ROWS }).id).toBe('made-up-n1');
  });
});
