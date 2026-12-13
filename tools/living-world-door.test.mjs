/* global process */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import vm from 'node:vm';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { resolveLivingEntry } from '../prototypes/corridor/living-world/lw-data.mjs';
import * as srsCore from '../prototypes/corridor/vendor/shared-study-engine/client/vendor/srs-core.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

const entry = resolveLivingEntry('清水', {});
const node = { t: 'word', id: entry.term, reading: entry.reading };
const other = { ...node, reading: 'きよみず' };
const roomOptions = { doorMeaning: entry.meaning };

const source = [
  corridorDeclarations('modules/host.mjs', ['owns']),
  corridorDeclarations('modules/dictionary.mjs', ['dictionaryRowsForForm', 'lookup']),
  corridorDeclarations('modules/word-entry.mjs', [
    'keptState',
    'wordCaptureState',
    'toggleTaken',
    'wordPresentationKey',
    'listReading',
    'listGloss',
    'listToMarkdown',
  ]),
  corridorDeclarations('modules/study-host.mjs', ['presentReviewAnswer', 'reviewAnswerAvailable']),
  corridorDeclarations('corridor.js', [
    'plainRecord',
    'finiteNumber',
    'nonEmptyString',
    'safeJsonValue',
    'optional',
    'STORE_ITEM_TYPES',
    'validTakenSource',
    'validTakenContext',
    'validSourceContextRef',
    'validTakenItem',
    'validDeepWord',
    'validInstant',
    'validStoredCard',
    'srsKey',
    'NODE_KIND',
    'READER_KANA',
    'KATA_TO_HIRA_OFFSET',
    'kataToHira',
    'KANA_VOWEL_ROWS',
    'kanaReadingKey',
    'wordSelection',
    'nonBlankMeanings',
    'savedAnswerFor',
    'wordStudied',
    'wordAnswerIdentity',
    'wordCardIdentity',
    'wordNodeIdentity',
    'sameWordIdentity',
    'wordCapturePlan',
    'captureStorePatch',
    'commitCapture',
    'capturePending',
    'keepInFlight',
    'keepWord',
    'assertWordAnswerPresented',
    'srsWordAnswerIdentity',
    'srsWordRests',
    'srsNewCards',
    'srsDoneMemo',
    'srsReviewsDoneToday',
    'SRS_LEARN_AHEAD_MS',
    'todayQueue',
    'livingWorldHost',
    'hookCardFacts',
  ]),
].join('\n');

function fixture() {
  const S = { v: 1, taken: [], deepWords: {}, srs: {}, revlog: [], suspended: {} };
  const ctx = vm.createContext({
    S,
    srsCore,
    D: { dict: {}, words: {} },
    personalHost: null,
    recordEpoch: 1,
    recordWritable: () => true,
    recordFailure: (code) => assert.fail(code),
    async commitStorePatch(produce) {
      // Keep the write pending for one microtask, as with the queued record producer.
      await Promise.resolve();
      Object.assign(S, produce(S));
      return true;
    },
  });
  vm.runInContext(source, ctx);
  return ctx;
}

async function savedRoomWord() {
  const ctx = fixture();
  const result = await ctx.keepWord(node, node.id, roomOptions);
  assert.equal(result.status, 'created');
  assert.equal(ctx.S.deepWords.清水.r, 'しみず');
  assert.deepEqual(globalThis.structuredClone(ctx.S.deepWords.清水.m), []);
  assert.equal(ctx.S.deepWords.清水.door.v, 1);
  assert.equal(ctx.S.deepWords.清水.door.r, 'しみず');
  assert.equal(ctx.S.deepWords.清水.door.m?.[0], 'pure spring water');
  return ctx;
}

test('room Add respects a reading-only answer present only in the latest record', () => {
  const ctx = fixture();
  // As in test-word-saved-answer.mjs, the page and the queued producer see different records.
  const latest = { ...ctx.S, deepWords: { 清水: { r: 'きよみず', m: [] } } };
  assert.equal(ctx.validDeepWord(latest.deepWords.清水), true);
  assert.throws(
    () =>
      ctx.captureStorePatch(latest, node, node.id, 123, null, {
        promote: false,
        doorReading: true,
        ...roomOptions,
      }),
    (error) => error.code === 'word-identity-conflict',
  );
});

test('a different reading cannot bring back an unstudied room card after removal', async () => {
  const ctx = await savedRoomWord();
  assert.equal(await ctx.toggleTaken(node, node.id), true);
  assert.equal(ctx.S.taken.length, 0);
  assert.equal(ctx.S.deepWords.清水.door.r, 'しみず');
  const result = await ctx.keepWord(other, other.id);
  assert.deepEqual(
    { status: result.status, cues: Array.from(ctx.S.taken, (row) => row.cueReading) },
    { status: 'held', cues: [] },
  );
});

test('a restored row with a conflicting cue cannot be graded as the marked answer', async () => {
  const ctx = await savedRoomWord();
  const item = { ...ctx.S.taken[0], cueReading: 'きよみず', started: 1 };
  const record = { ...ctx.S, taken: [item] };
  assert.equal(ctx.validTakenItem(item), true);
  assert.equal(ctx.validDeepWord(record.deepWords.清水), true);
  const rv = { queue: [item], ix: 0, revealed: true };
  const shown = ctx.presentReviewAnswer(rv, record);
  assert.equal(shown.answer.status, 'mismatch');
  assert.deepEqual([ctx.reviewAnswerAvailable(item, record), shown.state], [false, 'unavailable']);
  assert.throws(() => ctx.assertWordAnswerPresented(rv, item, record), /word-answer-unavailable/);
});

test('room Add keeps its meaning when a reading-only keep is already in flight', async () => {
  const ctx = fixture();
  const first = ctx.keepWord(node, node.id);
  const add = ctx.keepWord(node, node.id, roomOptions);
  assert.equal((await first).status, 'created');
  assert.equal((await add).status, 'already-kept');
  assert.equal(ctx.S.taken.length, 1);
  const saved = ctx.S.deepWords.清水;
  assert.deepEqual([saved.door?.m?.[0], saved.door?.r], ['pure spring water', 'しみず']);
  assert.deepEqual(globalThis.structuredClone(saved.m), []);
});

test('Review and other decks use the same reading for the daily answer mark', async () => {
  const ctx = await savedRoomWord();
  const item = { ...ctx.S.taken[0], started: 1 };
  ctx.S.taken = [item];
  const sameKey = srsCore.wordIdentity(item.id, 'しみず');
  const otherKey = srsCore.wordIdentity(item.id, 'きよみず');
  const reserved = ctx.srsWordAnswerIdentity(item);
  assert.deepEqual(
    {
      reserved,
      sameWordRestsInDeck: srsCore.buriedHere(
        { [reserved]: ['corridor'] },
        item.id,
        'しみず',
        'deck:n2',
      ),
      otherReadingHidesCard: ctx.srsWordRests(item, { [otherKey]: ['deck:n2'] }),
    },
    { reserved: sameKey, sameWordRestsInDeck: true, otherReadingHidesCard: false },
  );
});

// Run the queued producer with the durable roots, leaving lookup on the page's older roots.
function queuedKeep(ctx, latest, target, options = {}) {
  const patch = ctx.captureStorePatch(latest, target, target.id, 123, null, {
    promote: false,
    doorReading: true,
    ...options,
  });
  return { ...latest, ...patch };
}

test('room Add completes a matching row saved after the page was read', () => {
  const ctx = fixture();
  const row = { t: 'word', id: node.id, label: node.id, cueReading: node.reading, ts: 42 };
  const latest = { ...ctx.S, taken: [row], deepWords: { 清水: { r: node.reading, m: [] } } };
  const next = queuedKeep(ctx, latest, node, roomOptions);
  assert.deepEqual(globalThis.structuredClone(next.taken), [row]);
  assert.equal(next.deepWords.清水.door?.m?.[0], entry.meaning);
});

test('room Add supplies its own meaning when only the stale page has a snapshot', async () => {
  const ctx = await savedRoomWord();
  await ctx.toggleTaken(node, node.id);
  const latest = { ...ctx.S, taken: [], deepWords: {} };
  const next = queuedKeep(ctx, latest, node, roomOptions);
  assert.equal(next.taken.length, 1);
  assert.deepEqual([...next.deepWords.清水.m], []);
  assert.equal(ctx.savedAnswerFor(next.taken[0], next).meanings[0], entry.meaning);
});

test('a keep without a reading cannot overwrite the latest reading with the page reading', () => {
  const ctx = fixture();
  ctx.S.deepWords.清水 = { r: other.reading, m: [] };
  const latest = { ...ctx.S, deepWords: { 清水: { r: node.reading, m: [] } } };
  const next = queuedKeep(ctx, latest, { t: 'word', id: node.id });
  assert.deepEqual([next.deepWords.清水.r, next.taken[0].cueReading], [node.reading, node.reading]);
});

test('a failed keep with no reading, snapshot or dictionary leaves no stranded row', async () => {
  const ctx = fixture();
  const result = await ctx.keepWord({ t: 'word', id: node.id }, node.id);
  assert.ok(['held', 'failed'].includes(result.status));
  assert.deepEqual(
    Array.from(ctx.S.taken, (row) => row.id),
    [],
  );
});

test('a restored mark with a whitespace-only reading cannot authorise grading', () => {
  const ctx = fixture();
  const item = { t: 'word', id: node.id, label: node.id, ts: 42, started: 1 };
  ctx.S.taken = [item];
  ctx.S.deepWords.清水 = { r: ' ', m: [], door: { v: 1, r: ' ', m: [entry.meaning] } };
  const rv = { queue: [item], ix: 0, revealed: true };
  ctx.presentReviewAnswer(rv, ctx.S);
  assert.throws(() => ctx.assertWordAnswerPresented(rv, item, ctx.S), /word-answer-unavailable/);
});

test('a restored mark with a mixed-type meaning list cannot authorise grading', async () => {
  const ctx = await savedRoomWord();
  const item = { ...ctx.S.taken[0], started: 1 };
  ctx.S.taken = [item];
  ctx.S.deepWords.清水.door.m = [4, entry.meaning, false];
  const rv = { queue: [item], ix: 0, revealed: true };
  ctx.presentReviewAnswer(rv, ctx.S);
  assert.throws(() => ctx.assertWordAnswerPresented(rv, item, ctx.S), /word-answer-unavailable/);
});

test('one saved card produces one Markdown list item even with a multiline mark', async () => {
  const ctx = await savedRoomWord();
  ctx.dayKey = () => '2026-12-12';
  ctx.S.deepWords.清水.door.m = ['spring\n- 別の語'];
  const note = ctx.listToMarkdown('Review', ctx.S.taken);
  assert.equal(note.split('\n').filter((line) => line.startsWith('- ')).length, 1, note);
});

function deckWord(id, term) {
  const url = new URL(`../prototypes/corridor/decks/${id}/deck.json`, import.meta.url);
  return JSON.parse(readFileSync(url, 'utf8')).words.find((word) => word.term === term);
}

const reviewDay = new Date(2026, 11, 12, 11);
const dueCard = {
  state: 2,
  due: '2026-12-11T00:00:00.000Z',
  last_review: '2026-12-09T00:00:00.000Z',
  stability: 2,
  difficulty: 4,
  elapsed_days: 2,
  scheduled_days: 2,
  reps: 3,
  lapses: 0,
  learning_steps: 0,
};

function dailyStorage(words) {
  const record = { day: '2026-12-12', words };
  return { getItem: (key) => (key === srsCore.ANSWERED_KEY ? JSON.stringify(record) : null) };
}

test('a deck answer rests the same saved reading with an alternate long-vowel spelling', () => {
  const ctx = fixture();
  const word = deckWord('kotoba-master', 'ぎいぎい');
  const item = {
    t: 'word',
    id: word.term,
    label: word.term,
    cueReading: 'ギーギー',
    ts: 42,
    started: 1,
  };
  ctx.S.taken = [item];
  ctx.S.deepWords[item.id] = { r: item.cueReading, m: ['with a (heavy) creak'] };
  ctx.S.srs[`word:${item.id}`] = dueCard;
  ctx.S.stats = {};
  ctx.dayKey = srsCore.dayOf;
  ctx.srsNewPerDay = () => 20;
  ctx.srsReviewsPerDay = () => 200;
  assert.equal(ctx.validStoredCard(dueCard), true);
  assert.equal(ctx.kanaReadingKey(word.reading), ctx.kanaReadingKey(item.cueReading));
  const deckKey = srsCore.wordIdentity(word.term, word.reading);
  ctx.localStorage = dailyStorage({ [deckKey]: ['deck:kotoba-master'] });
  assert.deepEqual(
    Array.from(ctx.todayQueue(reviewDay).review, (row) => row.id),
    [],
  );
});

test('a Living World attempt cannot grade a marked kana word with a contradictory row cue', () => {
  const ctx = fixture();
  const id = 'はじめて';
  const key = `word:${id}`;
  ctx.D.words[id] = { w: id, r: id, g: '', jlpt: null, k: [], fromText: true };
  const room = resolveLivingEntry(id, ctx.livingWorldHost());
  const task = { kind: 'word', term: room.term, reading: room.reading };
  const row = { t: 'word', id, label: id, cueReading: 'べつ', ts: 42, started: 1 };
  ctx.S.taken = [row];
  ctx.S.deepWords[id] = { r: id, m: [], door: { v: 1, r: id, m: ['for the first time'] } };
  ctx.S.srs[key] = dueCard;
  assert.equal(ctx.savedAnswerFor(row).reason, 'reading-conflict');
  // Follow reportHookAttempt's binding and decision without publishing a grade.
  const bound = srsCore.bindTarget(task, null, ctx.hookCardFacts(ctx.S, task, key));
  const record = bound.eligible ? ctx.S.srs[bound.key] : null;
  const result = srsCore.decideReview(
    {
      kind: 'attempt',
      surface: 'world:living-world',
      item: task,
      tests: 'reading',
      answer: { rating: 3 },
      revealed: true,
      answeredAt: reviewDay.getTime(),
      help: [],
    },
    record && { ...record, due: new Date(record.due), last_review: new Date(record.last_review) },
    { now: reviewDay },
  );
  assert.equal(result.write, false);
});

test('room Add preserves a different saved reading even when the named entry has no gloss', async () => {
  const ctx = fixture();
  ctx.S.deepWords.清水 = { seq: '1234567', r: other.reading, m: [] };
  assert.equal(ctx.validDeepWord(ctx.S.deepWords.清水), true);

  await ctx.keepWord(node, node.id, roomOptions);
  assert.equal(ctx.S.deepWords.清水.r, other.reading);
});

function queueAgainst(ctx, latest) {
  ctx.commitStorePatch = async (produce) => {
    await Promise.resolve();
    const patch = produce(latest);
    Object.assign(ctx.S, latest, patch);
    return true;
  };
}

test('starting a word with a page answer must not leave a started row with no answer', async () => {
  const ctx = fixture();
  ctx.S.deepWords.清水 = { r: node.reading, m: ['clear water'] };
  assert.equal(ctx.savedAnswerFor(node).status, 'available');
  queueAgainst(ctx, { ...ctx.S, deepWords: {} });

  await ctx.toggleTaken(node, node.id);
  const stranded = ctx.S.taken.filter(
    (row) => row.started && ctx.savedAnswerFor(row).reason === 'no-record',
  );
  assert.deepEqual(
    Array.from(stranded, (row) => row.id),
    [],
  );
});

test('a keep without a reading can use the answer present only in the latest record', async () => {
  const ctx = fixture();
  const latest = { ...ctx.S, deepWords: { 清水: { r: node.reading, m: ['clear water'] } } };
  assert.equal(ctx.savedAnswerFor(node, latest).status, 'available');
  queueAgainst(ctx, latest);

  const result = await ctx.keepWord({ t: 'word', id: node.id }, node.id);
  assert.equal(result.status, 'created', result.reason);
  assert.equal(ctx.S.taken[0]?.cueReading, node.reading);
});

test('a deck mark for the sigh フー must not rest the words-layer noun ふう (manner)', () => {
  const ctx = fixture();
  const id = 'ふう';
  const item = { t: 'word', id, label: id, cueReading: id, ts: 42, started: 1 };
  ctx.D.words[id] = { w: id, r: id, g: 'manner', jlpt: null, k: [], fromText: true };
  ctx.S.taken = [item];
  ctx.S.srs[`word:${id}`] = dueCard;
  ctx.S.stats = {};
  ctx.dayKey = srsCore.dayOf;
  ctx.srsNewPerDay = () => 20;
  ctx.srsReviewsPerDay = () => 200;
  assert.equal(ctx.savedAnswerFor(item).source, 'words-layer');
  const deckKey = srsCore.wordIdentity(id, 'フー');
  assert.notEqual(deckKey, srsCore.wordIdentity(id, item.cueReading));
  assert.equal(ctx.kanaReadingKey('フー'), ctx.kanaReadingKey(item.cueReading));
  const due = () => Array.from(ctx.todayQueue(reviewDay).review, (row) => row.id);
  ctx.localStorage = dailyStorage({});
  assert.deepEqual(due(), [id]);
  ctx.localStorage = dailyStorage({ [deckKey]: ['deck:n2'] });
  assert.deepEqual(due(), [id]);
});
