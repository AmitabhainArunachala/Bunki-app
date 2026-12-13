// @vitest-environment node
/* global process */
import assert from 'node:assert/strict';
import { fileURLToPath, URL } from 'node:url';
import vm from 'node:vm';
import * as deckHostModule from '../prototypes/corridor/decks/player/host.js';
import * as studyEngine from '../prototypes/corridor/vendor/shared-study-engine/client/engine.mjs';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

const source = [
  corridorDeclarations('modules/host.mjs', ['owns']),
  corridorDeclarations('modules/word-entry.mjs', ['keptState', 'wordCaptureState']),
  corridorDeclarations('modules/capture.mjs', ['readerQuickRecord']),
  corridorDeclarations('corridor.js', [
    'KATA_TO_HIRA_OFFSET',
    'kataToHira',
    'KANA_VOWEL_ROWS',
    'kanaReadingKey',
    'LOOKUP_HELPER_POS',
    'plainRecord',
    'nonEmptyString',
    'nonBlankMeanings',
    'wordSelection',
    'savedAnswerFor',
    'srsKey',
    'NODE_KIND',
    'READER_KANA',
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
    'livingWorldHost',
    'resolveAssessmentSubject',
    'deckHostAdapter',
    'deckHost',
    'CORRIDOR_ENCOUNTERS_STORAGE_PREFIX',
    'activeDraftJobs',
    'getBridgeStorageHandle',
    'ownsActiveCardRequest',
    'readAdapterCatalogEntries',
    'normalizeMatchReading',
    'resolveTargetTaskKeyDetailedFor',
    'resolveTargetTaskKeyFor',
    'draftContentHash',
    'createBridgeForScope',
  ]),
  corridorDeclarations('modules/dictionary.mjs', [
    'dictionaryRowsForForm',
    'lookup',
    'japaneseLookupEntryRecord',
    'japaneseLookupRecord',
  ]),
].join('\n');

// The surname in env:press-press_05591 (token 870) has a reading but no sense annotation.
const surname = { reading: 'しみず', pos: '名詞' };
const token = { s: '清水', b: '清水', r: 'しみず' };

async function fixture({ marked = true } = {}) {
  const S = { v: 1, taken: [], deepWords: {}, srs: {}, revlog: [], suspended: {} };
  const D = {
    dict: { 学校: { r: 'がっこう', m: ['school'] } },
    // For C only, let Add save an ordinary dictionary answer with the same text.
    words: marked ? {} : { 清水: { r: 'しみず', g: 'pure spring water' } },
    dictionaryIndex: { entries: [] },
    dictionaryByForm: new Map(),
  };
  const ctx = vm.createContext({
    D,
    S,
    deckHostModule,
    // The engine hashes plain objects in its own realm. Copy the VM's flat draft fields across.
    studyEngine: { payloadHash: (fields) => studyEngine.payloadHash({ ...fields }) },
    personalHost: null,
    recordEpoch: 1,
    recordWritable: () => true,
    recordFailure: (code) => assert.fail(code),
    async commitStorePatch(produce) {
      Object.assign(S, produce(S));
      return true;
    },
    refreshBridgeUiSurfaces: () => {},
  });
  // Resolve enrollItem's import of the room's own entry data relative to corridor.js.
  vm.runInContext(source, ctx, {
    filename: fileURLToPath(new URL('corridor.js', CORRIDOR)),
    importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
  });
  const added = await ctx.livingWorldHost().enrollItem('word', '清水', '清水', 'しみず');
  assert.equal(added, true);
  assert.equal(S.taken.length, 1);
  assert.equal(S.taken[0].cueReading, 'しみず');
  if (marked) {
    assert.equal(S.deepWords.清水.door?.r, 'しみず');
  } else {
    assert.equal(S.deepWords.清水.door, undefined);
    delete D.words.清水; // Only the saved snapshot can answer the lookup now.
  }
  return ctx;
}

test('A — looking up the surname 清水 must not borrow the Living World meaning', async () => {
  const { japaneseLookupRecord } = await fixture();
  const record = japaneseLookupRecord('清水', surname);
  assert.deepEqual([...(record?.m ?? [])], []);
});

test('B — the saved 清水 card keeps its Living World reading and meaning', async () => {
  const { savedAnswerFor, S } = await fixture();
  const answer = savedAnswerFor(S.taken[0]);
  assert.equal(answer.status, 'available');
  assert.equal(answer.reading, 'しみず');
  assert.deepEqual([...answer.meanings], ['pure spring water']);
});

test('C — an unmarked dictionary snapshot for 清水 still answers the lookup', async () => {
  const { japaneseLookupRecord } = await fixture({ marked: false });
  const record = japaneseLookupRecord('清水', surname);
  assert.equal(record.head, '清水');
  assert.equal(record.r, 'しみず');
  assert.deepEqual([...record.m], ['pure spring water']);
});

test('D — a core dictionary word still answers with its own reading and meaning', async () => {
  const { japaneseLookupRecord } = await fixture();
  const record = japaneseLookupRecord('学校', { reading: 'がっこう', pos: '名詞' });
  assert.equal(record.head, '学校');
  assert.equal(record.r, 'がっこう');
  assert.deepEqual([...record.m], ['school']);
});

test('E — the reader quick record for 清水 must not borrow the Living World meaning', async () => {
  const { readerQuickRecord } = await fixture();
  const record = readerQuickRecord(token);
  assert.equal(record.r, 'しみず');
  assert.deepEqual([...record.m], []);
});

test('F — the room card cannot supply a dictionary answer for assessment subject word:清水', async () => {
  const { resolveAssessmentSubject, S } = await fixture();
  const subject = 'word:清水';
  assert.equal(resolveAssessmentSubject(subject, { subjects: [subject] }, S), null);
});

test('G — a local draft for 清水 must not borrow the Living World meaning', async () => {
  const { createBridgeForScope } = await fixture();
  // buildLocalDraftContent is private to the bridge. With no adapter, a card request uses it.
  const intentJournal = studyEngine.createLocalIntentJournal({
    learner: 'test-room',
    installId: 'test-device',
  });
  const bridge = createBridgeForScope({ scopeKey: 'test-room', intentJournal });
  await bridge.dispatchIntentAction({ type: 'card-request', surface: '清水', reading: 'しみず' });
  await bridge.whenDraftJobsIdle();
  const [draft] = intentJournal.readDrafts();
  assert.equal(draft.status, 'ready', draft.error);
  assert.equal(draft.surface, '清水');
  assert.equal(draft.reading, 'しみず');
  assert.equal(draft.meaning, '');
});

test('H — a deck token for 清水 must not show the Living World meaning in either gloss', async () => {
  const { deckHost } = await fixture();
  const entry = deckHost().lookup({ k: '語', ...token });
  assert.equal(entry.reading, 'しみず');
  assert.deepEqual([entry.gloss, entry.en], ['', '']);
});
