/* global URL */
/** The reader's own functions over the real articles, the whole dictionary with its details and the sense sidecar, in
 * a VM: what a tap on a place opens (the reader's door, its entry node) and whether Save would keep the sentence there
 * for a word (ownSentenceExample). No browser: where the app asks the page which tokens a drawn word spans, the rows the
 * reader would draw answer. One instance holds about 100 MB; tests share it through `readerPlaces`. */
import { readFileSync } from 'node:fs';

import { corridorDeclarations } from './corridor-declarations.mjs';
import {
  addArticleWordDetails,
  articleWordAt,
  articleWordRows,
} from '../prototypes/corridor/modules/article-words.mjs';
import { READER_SENSE_OFFSETS } from '../prototypes/corridor/modules/reader-sense-boundaries.mjs';
import * as wordGuide from '../prototypes/corridor/modules/word-guide.mjs';

const corridor = new URL('../prototypes/corridor/', import.meta.url);
const json = (path) => JSON.parse(readFileSync(new URL(path, corridor), 'utf8'));
const words = (text) => text.trim().split(/\s+/u);

const FROM_CORRIDOR =
  words(`kataToHira KATA_TO_HIRA_OFFSET READER_KANA GODAN_ROW LEMMA_ONBIN LEMMA_NIDAN readerReadingFits
  WRITTEN_GLOSS_INDEX writtenGlosses dictionaryReadingSummaries dictionaryRowBySeq TE_FORM_AUXILIARY TE_FORM_NOTE
  SOUND_PLAIN SOUND_VOICED markSenseContext markTeFormAuxiliaries senseLed senseGlosses senseWeekdayBracket
  SENSE_CLASS LOOKUP_HELPER_POS SENSE_LATE SENSE_WEEKDAY SENSE_NUMBER SENSE_NUMBER_WORD SENSE_MUST_NOT
  SENSE_MUST_END senseNumberBefore GLOSS_MESSY GLOSS_LEAD inflateExampleToken ownSentenceExample articleEnglish`);
const FROM_DICTIONARY =
  words(`lookup dictionaryRowsForForm dictionaryReadingSupportsForm dictionarySummaryFor readingAsksIndex
  readyTokenReading readingForm kanaIru teFormAnswer teFormSenseGlosses teFormRecord dictionaryAnsweredForm
  readingTokenEntry readingToken tokenReading lemmaReading lemmaTakesForm dictionaryRowsReadAs narrowLemmaEntries
  kanjiReadingsOf soundChangeReadings soundChangeDoor OTHER_SPELLINGS otherLemmas alternateLemmaDoor
  READER_COMPOUND_POS readerCompoundEnd readerJoinedToken readerRenderedTokens glossaryCrossRefPlan senseNeighbours
  readerDoorLead senseRecord sidecarSense senseNegation senseChoice senseDoor senseIsQuick CUT_WORDS senseExpression
  senseMustRun senseSpelledReading dictionaryShardId dictionaryShardNumber normalizeGloss dictionaryCoreMatch
  dictionaryRowsFor dictionaryDetailRowsFor exampleKanji exampleReadingStem exampleSenseKey exampleOwnRows
  exampleIdentity exampleTokenIsWord exampleHoldsWord readerTokenAt wordStandsAt wordMayKeepSentence
  senseNameHeldText`);
// The card's Save: what it would save, and whether it is offered (the slip's wordSaveFacts).
const FROM_CORRIDOR_SAVE =
  words(`KANA_VOWEL_ROWS nonEmptyString plainRecord nonBlankMeanings srsKey wordStudied wordSelection
  savedAnswerFor wordAnswerIdentity kanaReadingKey entryKanaIndex readerSummaryFor explicitWordSnapshot
  sameWordIdentity wordNodeIdentity wordCardIdentity`);
const FROM_WORD_ENTRY = words('entryCueReading wordSaveFacts wordCaptureState');
/** Declarations a base may lack; a test then fails on what the app does, not on a missing name. */
const MAY_LACK = ['wordStandsAt', 'wordMayKeepSentence'];

let shared = null;
/** The one reader the tests of a process share. */
export const readerPlaces = () => (shared ??= makeReaderPlaces());

export function makeReaderPlaces() {
  const S = 'data/share_alike/';
  const entries = [...json(`${S}dict-v2/index.json`).entries, ...articleWordRows()];
  const byForm = new Map();
  for (const row of entries)
    for (const form of new Set([row[1], ...row[4], ...row[5]])) {
      if (!byForm.has(form)) byForm.set(form, []);
      byForm.get(form).push(row);
    }
  const details = new Map();
  for (let shard = 0; shard < 16; shard += 1)
    for (const entry of json(`${S}dict-v2/${shard.toString(16).padStart(2, '0')}.json`).entries)
      details.set(String(entry[0]), entry);
  addArticleWordDetails(details);
  const D = {
    dict: json(`${S}dict.json`).words,
    words: json(`${S}words.json`).words,
    kanji: {},
    passages: [],
    dictionaryMode: 'worker',
    dictionaryIndex: { entries, shardCount: 16 },
    dictionaryBySeq: new Map(entries.map((row) => [String(row[0]), row])),
    dictionaryByForm: { has: () => true, get: (form) => byForm.get(form) || [] },
    dictionaryCompleteForms: { has: () => true, add: () => {} },
    dictionaryDetails: details,
    senseSidecar: json('data/articles/senses.json').articles,
    exampleDesk: {},
  };
  const opened = new Map();
  const state = {};
  // The page, as far as the reader asks it: the drawn word over a token of the article that is open, with the last
  // token it spans (readerTokenAt reads data-index-end).
  const document = {
    querySelector(selector) {
      const at = Number(/^#reader \.tok\[data-index="(\d+)"\]$/u.exec(selector)?.[1] ?? NaN);
      const row = opened.get(state.passageId)?.rows.find((drawn) => drawn.index === at);
      if (!row) return null;
      const end = row.token.readerSourceEnd;
      return { dataset: { index: String(at), ...(end > at ? { indexEnd: String(end) } : {}) } };
    },
  };
  const env = {
    D,
    S: state,
    document,
    TOKEN_CONTEXT: new WeakMap(),
    READER_SENSE_OFFSETS,
    readerStudyNote: () => null,
    articleWordAt,
    learnerSourceLabel: (p) => p.id,
    isBareReading: () => false,
    tx: (_ja, en) => en,
    owns: (object, key) => Object.hasOwn(object, key),
    ...wordGuide,
  };
  const source = [
    corridorDeclarations('corridor.js', FROM_CORRIDOR),
    corridorDeclarations('modules/dictionary.mjs', FROM_DICTIONARY, MAY_LACK),
    corridorDeclarations('modules/library.mjs', ['readerEntryNode']),
    corridorDeclarations('corridor.js', FROM_CORRIDOR_SAVE),
    corridorDeclarations('modules/word-entry.mjs', FROM_WORD_ENTRY),
    corridorDeclarations('modules/capture.mjs', ['readerQuickRecord']),
    `return { wordSaveFacts, markSenseContext, markTeFormAuxiliaries, readerRenderedTokens, glossaryCrossRefPlan, readingToken,
      readerEntryNode, ownSentenceExample, lookup, senseRecord, exampleIdentity, exampleTokenIsWord,
      wordMayKeepSentence: typeof wordMayKeepSentence === 'function' ? wordMayKeepSentence : null };`,
  ].join('\n');
  const reader = new Function(...Object.keys(env), source)(...Object.values(env));
  const files = new Map(json('data/articles/index.json').articles.map((row) => [row.id, row.file]));
  /** An article as the app holds it once it is read: its tokens marked, and the rows the reader draws. */
  const article = (id, made = null) => {
    if (!opened.has(id)) {
      const passage = made || { ...json(`data/articles/${files.get(id)}`), id };
      reader.markTeFormAuxiliaries(passage.tokens);
      reader.markSenseContext(passage.tokens, id);
      D.passages.push(passage);
      opened.set(id, {
        passage,
        rows: reader.readerRenderedTokens(passage, reader.glossaryCrossRefPlan(passage)),
      });
    }
    return opened.get(id);
  };
  /** The row the reader draws over token `at`: one token, or the pieces it joined into one word. */
  const rowAt = (id, at) =>
    article(id).rows.find(
      (row) => row.index <= at && at <= (row.token.readerSourceEnd ?? row.index),
    );
  /** The sentence Save would keep for `word` opened from place `at`, or null. `desk` false: before the examples are
   * in, which happens in the reader, open on that article; so the article is open then, as it is in the app. */
  const keeps = (word, id, at, { desk = true } = {}) => {
    const index = rowAt(id, at).index;
    article(id);
    D.exampleDesk = desk ? {} : undefined;
    if (!desk) state.passageId = id;
    try {
      return reader.ownSentenceExample({ t: 'word', ...word, from: { passage: id, index } });
    } finally {
      D.exampleDesk = {};
      delete state.passageId;
    }
  };
  return {
    D,
    reader,
    ids: [...files.keys()],
    article,
    /** A text of a test's own, held as an article is: { id, tokens }. */
    add: (passage) => article(passage.id, passage),
    rowAt,
    /** What a tap at `at` opens: the reader's door. */
    door: (id, at) => reader.readingToken(rowAt(id, at).token),
    /** The first meaning the card shows there. */
    meaning: (id, at) => {
      const door = reader.readingToken(rowAt(id, at).token);
      return (
        reader.senseRecord(reader.lookup(door.b, door.seq ?? null, door.r), door.sense)?.m?.[0] ||
        ''
      );
    },
    /** The word a tap at `at` opens, as the card and the page get it (the reader's entry node). */
    opens: (id, at) => {
      const row = rowAt(id, at);
      return reader.readerEntryNode(row.token, row.index, article(id).passage);
    },
    /** The card a tap raises at `at`, as far as Save goes (the slip, showMini over the reader's door): the word its
     * Save would write, whether Save is offered there at all, and if not, why not. A learner with an empty record. */
    card: (id, at) => {
      const row = rowAt(id, at);
      const door = reader.readingToken(row.token);
      const quick = !(door.seq && !D.dict[door.b]);
      const facts = reader.wordSaveFacts(door, {
        reader: quick,
        from: { passage: id, index: row.index },
      });
      const why = facts.heldReason
        ? 'a name in its text'
        : facts.held
          ? quick && !D.dict[door.b]
            ? 'not in the quick dictionary'
            : 'no meaning'
          : facts.identityHeld
            ? 'no entry read this way'
            : null;
      return { door, word: facts.node, offered: !why, why };
    },
    /** The entries that, each chosen by its number at `at`, would all keep its sentence: several entries spelled and
     * read alike where nothing settles the place (解ける "to be solved" and "to melt" at 謎が解ける). One or none is
     * as it should be. */
    rivals: (id, at) => {
      const door = reader.readingToken(rowAt(id, at).token);
      const entries = [...new Set((door.sense?.candidates || []).map(([seq]) => String(seq)))];
      if (door.seq || entries.length < 2) return [];
      const kept = entries.filter((seq) =>
        keeps({ t: 'word', id: door.b, seq, reading: door.r }, id, at),
      );
      return kept.length > 1 ? kept : [];
    },
    keeps,
  };
}

/** From the learner's side: every word the reader draws and wires for a tap (a content word, joined from pieces or
 * not; wireTokenGestures), the card that tap raises, and what its Save would do. `state` of a place: 'no save' (the
 * card offers none, `why` says why), 'kept' (Save keeps the sentence), 'lost' (it does not), 'early' (it does not only
 * while the examples are still to come). `rivals` at a place: several entries that would each keep its sentence. `by`
 * marks the two kinds of place where the word is not proved by its token: 'joined' (the reader joins it from pieces,
 * the first of them no content word: 日本 語) and 'door' (neither the token nor the word drawn there has the card's
 * spelling, reading and sense, and no entry is numbered; the word stands because the reader's door opens it there:
 * 思い出せ is 思い出す, ごろ is ころ, 影 法師 read ぼうし is 法師). */
export function savedSentenceCount(R = readerPlaces()) {
  const tally = {
    articles: 0,
    words: 0,
    noSave: 0,
    save: 0,
    kept: 0,
    lost: 0,
    early: 0,
    rivals: 0,
  };
  const places = [];
  for (const id of R.ids) {
    tally.articles += 1;
    for (const row of R.article(id).rows) {
      if (!row.token?.c) continue;
      tally.words += 1;
      const card = R.card(id, row.index);
      const place = {
        id,
        index: row.index,
        shown: row.token.s,
        word: card.word.id,
        state: 'no save',
      };
      if (card.offered) {
        tally.save += 1;
        const raw = R.article(id).passage.tokens[row.index];
        const identity = R.reader.exampleIdentity(card.word.id, card.word);
        const proves = (token) => R.reader.exampleTokenIsWord(token, identity);
        if (!raw.c) place.by = 'joined';
        else if (!card.word.seq && !proves(raw) && !proves(row.token)) place.by = 'door';
        const on = !!R.keeps(card.word, id, row.index);
        place.state = !on
          ? 'lost'
          : R.keeps(card.word, id, row.index, { desk: false })
            ? 'kept'
            : 'early';
        const rivals = R.rivals(id, row.index);
        if (rivals.length) {
          tally.rivals += 1;
          place.rivals = rivals;
        }
      } else place.why = card.why;
      tally[place.state === 'no save' ? 'noSave' : place.state] += 1;
      places.push(place);
    }
  }
  return { tally, places };
}
