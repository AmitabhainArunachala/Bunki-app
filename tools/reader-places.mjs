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
  SENSE_MUST_END senseNumberBefore GLOSS_MESSY GLOSS_LEAD inflateExampleToken ownSentenceExample articleEnglish
  cacheDictionaryRow cacheDictionaryFormRows`);
const FROM_DICTIONARY =
  words(`lookup entryFactsFor dictionaryRowsForForm dictionaryReadingSupportsForm dictionarySummaryFor readingAsksIndex
  readyTokenReading readingForm kanaIru teFormAnswer teFormSenseGlosses teFormRecord dictionaryAnsweredForm
  readingTokenEntry readingToken tokenReading lemmaReading lemmaTakesForm dictionaryRowsReadAs narrowLemmaEntries
  kanjiReadingsOf soundChangeReadings soundChangeDoor OTHER_SPELLINGS otherLemmas alternateLemmaDoor
  READER_COMPOUND_POS readerCompoundEnd readerJoinedToken readerRenderedTokens glossaryCrossRefPlan senseNeighbours
  readerDoorLead senseRecord sidecarSense senseNegation senseChoice senseDoor senseIsQuick CUT_WORDS senseExpression
  senseMustRun senseSpelledReading dictionaryShardId dictionaryShardNumber normalizeGloss dictionaryCoreMatch
  dictionaryRowsFor dictionaryDetailRowsFor exampleKanji exampleReadingStem exampleSenseKey exampleOwnRows
  exampleIdentity exampleTokenIsWord exampleHoldsWord readerTokenAt wordStandsAt wordMayKeepSentence
  validDictionaryRow ensureDictionaryRowsForForm ensureTeFormAnswer ensureSense sentenceReaderCut`);
/** Declarations a base may lack; a test then fails on what the app does, not on a missing name. */
const MAY_LACK = ['wordStandsAt', 'wordMayKeepSentence', 'entryFactsFor', 'sentenceReaderCut'];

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
  // What the app fetches while it reads; a test that starts without the dictionary answers here, request by request.
  const net = {};
  const fetches =
    (name) =>
    (...asked) =>
      net[name](...asked);
  const env = {
    D,
    S: state,
    ensureDictionaryIndex: fetches('index'),
    dictionaryWorkerRequest: fetches('worker'),
    ensureSenseSidecar: fetches('senses'),
    ensureDictionaryShard: fetches('shard'),
    document,
    TOKEN_CONTEXT: new WeakMap(),
    READER_SENSE_OFFSETS,
    readerStudyNote: () => null,
    articleWordAt,
    learnerSourceLabel: (p) => p.id,
    isBareReading: () => false,
    ...wordGuide,
  };
  const source = [
    corridorDeclarations('corridor.js', FROM_CORRIDOR),
    corridorDeclarations('modules/dictionary.mjs', FROM_DICTIONARY, MAY_LACK),
    corridorDeclarations('modules/library.mjs', ['readerEntryNode']),
    `return { markSenseContext, markTeFormAuxiliaries, readerRenderedTokens, glossaryCrossRefPlan, readingToken,
      readerEntryNode, ownSentenceExample, lookup, senseRecord, readingTokenEntry, readyTokenReading, ensureSense,
      ensureDictionaryRowsForForm, dictionaryShardId,
      wordMayKeepSentence: typeof wordMayKeepSentence === 'function' ? wordMayKeepSentence : null,
      sentenceReaderCut: typeof sentenceReaderCut === 'function' ? sentenceReaderCut : null };`,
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
  return {
    D,
    net,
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
    /** The sentence Save would keep for `word` opened from place `at`, or null. `desk` false: before the examples are
     * in, which happens in the reader, open on that article; so the article is open then, as it is in the app. */
    keeps: (word, id, at, { desk = true } = {}) => {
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
    },
  };
}
