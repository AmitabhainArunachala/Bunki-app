import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { describe, test } from 'vitest';
import { articleWordAt } from '../prototypes/corridor/modules/article-words.mjs';
import { READER_SENSE_OFFSETS } from '../prototypes/corridor/modules/reader-sense-boundaries.mjs';
import * as wordGuide from '../prototypes/corridor/modules/word-guide.mjs';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';

/** A touched word in an article opens the entry its sentence means. What decides it is printed in two places that have
 * to agree: the token's reading (the article) and the reviewed sense (senses.json). Where they disagree the app says
 * nothing and takes the first sense the reading allows. So every case here goes the way a touch goes: the words as the
 * reader draws them, the app's own readingToken and senseChoice, the shipped articles, senses and dictionary, and the
 * senses arriving after the touch, through the app's own ensureSense. Only reading a file is replaced. */
const json = (path) => JSON.parse(readFileSync(new URL(`data/${path}`, CORRIDOR), 'utf8'));
const index = json('share_alike/dict-v2/index.json');
const core = json('share_alike/dict.json').words;
const graded = json('share_alike/words.json').words;
const files = new Map(json('articles/index.json').articles.map((row) => [row.id, row.file]));

const names = (text) => text.trim().split(/\s+/u);
const source = [
  corridorDeclarations(
    'corridor.js',
    names(`senseSidecarPromise ensureSenseSidecar markSenseContext boxLeadGloss GLOSS_MESSY GLOSS_LEAD kataToHira
      KATA_TO_HIRA_OFFSET READER_KANA GODAN_ROW LEMMA_ONBIN LEMMA_NIDAN readerReadingFits WRITTEN_GLOSS_INDEX
      writtenGlosses dictionaryReadingSummaries dictionaryRowBySeq TE_FORM_AUXILIARY TE_FORM_NOTE SOUND_PLAIN
      SOUND_VOICED senseLed senseGlosses senseWeekdayBracket SENSE_CLASS LOOKUP_HELPER_POS SENSE_LATE SENSE_WEEKDAY
      SENSE_NUMBER SENSE_NUMBER_WORD SENSE_MUST_NOT SENSE_MUST_END senseNumberBefore`),
  ),
  corridorDeclarations(
    'modules/dictionary.mjs',
    names(`lookup dictionaryCoreMatch dictionaryGlossSummary normalizeGloss entryFactsFor dictionaryRowsForForm
      dictionaryReadingSupportsForm dictionarySummaryFor readingAsksIndex readingForm kanaIru teFormAnswer
      teFormSenseGlosses teFormRecord dictionaryAnsweredForm readingToken readingTokenEntry tokenReading lemmaReading
      lemmaTakesForm dictionaryRowsReadAs narrowLemmaEntries kanjiReadingsOf soundChangeReadings soundChangeDoor
      OTHER_SPELLINGS otherLemmas alternateLemmaDoor READER_COMPOUND_POS readerCompoundEnd readerJoinedToken
      readerRenderedTokens glossaryCrossRefPlan senseNeighbours sidecarSense senseNegation senseChoice senseDoor
      senseIsQuick ensureSense readyTokenReading CUT_WORDS senseExpression senseMustRun senseSpelledReading dictionaryShardId
      dictionaryShardNumber`),
  ),
  `return { markSenseContext, readerRenderedTokens, glossaryCrossRefPlan, readyTokenReading, readingToken,
    senseChoice, ensureSense };`,
].join('\n');

/** The reader with its article open and nothing else here yet: no senses, no page of the dictionary. */
function reader(id) {
  const D = {
    dict: core,
    words: graded,
    kanji: {},
    passages: [],
    dictionaryMode: 'worker',
    dictionaryIndex: { entries: index.entries, shardCount: index.shardCount },
    dictionaryBySeq: new Map(index.entries.map((row) => [String(row[0]), row])),
    dictionaryByForm: new Map(),
    dictionaryCompleteForms: new Set(),
    dictionaryDetails: new Map(),
  };
  const env = {
    D,
    // no saved card waits for these senses, and no page of a word is open
    S: { taken: [], stack: [] },
    TOKEN_CONTEXT: new WeakMap(),
    READER_SENSE_OFFSETS,
    window: {},
    readerStudyNote: () => null,
    articleWordAt,
    ...wordGuide,
    fetchData: async (path) => ({ ok: true, json: async () => json(path.replace(/^data\//u, '')) }),
    ensureDictionaryRowsForForm: async (form) => {
      D.dictionaryByForm.set(
        form,
        index.entries.filter(
          (row) => row[1] === form || row[4].includes(form) || row[5].includes(form),
        ),
      );
      D.dictionaryCompleteForms.add(form);
    },
    ensureDictionaryShard: async (shard) => {
      for (const entry of json(`share_alike/dict-v2/${shard}.json`).entries)
        D.dictionaryDetails.set(String(entry[0]), entry);
    },
  };
  const app = new Function(...Object.keys(env), source)(...Object.values(env));
  const passage = { ...json(`articles/${files.get(id)}`), id };
  const { tokens } = passage;
  app.markSenseContext(tokens, id);
  const drawn = app.readerRenderedTokens(passage, app.glossaryCrossRefPlan(passage));
  /** What the first touch on a word meets before its sense is here, and what stands there once it is. */
  const touch = async (at) => {
    const row = drawn.find(
      ({ index: start, token }) => start <= at && at <= (token.readerSourceEnd ?? start),
    );
    const { token } = row;
    const early = app.senseChoice(token, app.readingToken(token));
    await app.readyTokenReading(token);
    await app.ensureSense(token, app.readingToken(token));
    const door = app.readingToken(token);
    const { seq, k, glosses, why } = door.sense;
    return { early, word: token.s, reading: door.r, sense: `${seq}:${k}`, glosses, why };
  };
  return { tokens, touch };
}

const around = (tokens, from, to) =>
  tokens
    .slice(from, to)
    .map((token) => token.s)
    .join('');
const printed = (token) => token.f.map((part) => part.r ?? part.t).join('');
const ESSAY = 'bunki-essay-n1-nakaima-time-theory';
const ROSES = 'aozora:051034';
/** Applied from the reviewed senses, never the first sense that happened to be left. */
const reviewed = (word) => word.why.some((reason) => reason.startsWith('sidecar:'));

describe('中 in the essay on 中今', () => {
  test('the quoted 中 is the なか of 中今, and opens as the middle', async () => {
    const { tokens, touch } = reader(ESSAY);
    assert.equal(
      around(tokens, 282, 306),
      'この意味で「中」は、単なる中央ではなく、関係のただ中を示す比喩になり得る。',
    );
    const word = await touch(286);
    assert.equal(word.word, '中');
    assert.equal(word.reading, 'なか');
    assert.equal(printed(tokens[286]), 'なか');
    assert.equal(word.sense, '1423310:2');
    assert.equal(word.glosses[0], 'middle');
    assert.ok(!word.glosses.some((gloss) => /size|average|inside/u.test(gloss)));
    assert.ok(reviewed(word));
  });

  test('it is the same word as in 中今 where the essay first names it', async () => {
    const { tokens, touch } = reader(ESSAY);
    const here = await touch(286);
    for (const at of [67, 125]) {
      const there = await touch(at);
      assert.equal(tokens[at + 1].s, '今');
      assert.deepEqual([here.reading, here.sense], [there.reading, there.sense]);
    }
  });

  test('nothing is shown before the reviewed senses have arrived', async () => {
    const { early } = await reader(ESSAY).touch(286);
    assert.ok(early.need, 'the touched word waits, it does not guess');
    assert.equal(early.glosses, undefined);
  });
});

describe('その方 in 野ばら', () => {
  test('その方 points back to 南の方 and opens as the direction', async () => {
    const { tokens, touch } = reader(ROSES);
    assert.equal(
      around(tokens, 752, 781),
      '老人は、南の方を恋しがりました。その方には、せがれや、孫が住んでいました。',
    );
    const south = await touch(757);
    const there = await touch(766);
    assert.equal(there.word, '方');
    assert.equal(there.reading, 'ほう');
    assert.equal(printed(tokens[766]), 'ほう');
    assert.equal(there.sense, '1516930:0');
    assert.deepEqual([there.reading, there.sense], [south.reading, south.sense]);
    assert.equal(there.glosses[0], 'direction');
    assert.ok(!there.glosses.some((gloss) => /person|lady|gentleman/u.test(gloss)));
    assert.ok(reviewed(there));
  });
});

// Each of these is right as it stands. A rule that made every 中 なか or every その方 ほう would break one of them.
describe('the same characters elsewhere keep their own reading and meaning', () => {
  const kept = [
    ['中, a size (中小企業)', 'mhlw:stf-newpage_76152', 90, '中', 'ちゅう', '1620400:0', 'medium'],
    [
      '中, a school (小・中・高校)',
      'env:press-press_05584',
      528,
      '中',
      'ちゅう',
      '1620400:6',
      'junior',
    ],
    ['方, a person (その方はその頃)', 'aozora:049966-2', 653, '方', 'かた', '1516925:1', 'person'],
    [
      '方, a person (発見された方)',
      'env:press-press_05643',
      933,
      '方',
      'かた',
      '1516925:1',
      'person',
    ],
    ['方, a direction (南の方を)', ROSES, 757, '方', 'ほう', '1516930:0', 'direction'],
    ['方, a direction (北の方で)', ROSES, 1069, '方', 'ほう', '1516930:0', 'direction'],
    ['方, a direction (南の方へ)', ROSES, 1490, '方', 'ほう', '1516930:0', 'direction'],
    ['方, a way of doing (歩み方)', ROSES, 484, '方', 'かた', '1516925:2', 'method'],
    ['方, one side (限定した方が)', ESSAY, 622, '方', 'ほう', '1516930:4', 'indicates'],
  ];
  for (const [name, id, at, form, reading, sense, gloss] of kept)
    test(name, async () => {
      const word = await reader(id).touch(at);
      assert.deepEqual([word.word, word.reading, word.sense], [form, reading, sense]);
      assert.ok(word.glosses[0].startsWith(gloss), word.glosses[0]);
      assert.ok(reviewed(word));
    });

  test('the five 中 of 中今 in the essay are read なか', async () => {
    const { tokens, touch } = reader(ESSAY);
    for (const at of [67, 125, 381, 707, 845]) {
      const word = await touch(at);
      assert.equal(around(tokens, at - 1, at + 3), '「中今」');
      assert.equal(word.reading, 'なか');
      assert.match(word.sense, /^1423310:/u);
    }
  });
});
