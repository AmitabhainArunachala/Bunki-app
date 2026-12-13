/* global process */
import assert from 'node:assert/strict';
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
