// @vitest-environment node
/* global process, URL */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appendCanonicalWordSheetLayers, renderWordsInboxTabs } from '../prototypes/corridor/modules/word-sheet.mjs';
import { createIntentEntry, projectIntentJournal, sentenceContextHash } from '../prototypes/corridor/vendor/shared-study-engine/client/player/intent-journal.mjs';
import { projectReadingEncounters, projectHistoricalCapturePreview, wordActionEligibility } from '../prototypes/corridor/vendor/shared-study-engine/client/player/reading-encounters.mjs';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

const corridorSrc = readFileSync(
  new URL('../prototypes/corridor/corridor.js', import.meta.url),
  'utf8',
);

function extractFn(source, name) {
  const start = source.indexOf(`\nfunction ${name}(`);
  if (start < 0) throw new Error(`missing function ${name}`);
  const end = source.indexOf('\n}\n', start);
  if (end < 0) throw new Error(`unterminated function ${name}`);
  return source.slice(start + 1, end + 2);
}

function makeBridge({ storageHandle = null, adapter = null } = {}) {
  const fnSrc = extractFn(corridorSrc, 'createBridgeForScope');
  let seq = 0;
  const factory = new Function(
    'CORRIDOR_ENCOUNTERS_STORAGE_PREFIX',
    'getBridgeStorageHandle',
    'assertSharedHostActive',
    'refreshBridgeUiSurfaces',
    'buildCorridorFsrsProjection',
    'buildCorridorCatalog',
    'projectDraftsWithRecovery',
    'resolveTargetTaskKeyFor',
    'buildReplicaCapturePayload',
    'corridorCaptureSeq',
    `${fnSrc}; return createBridgeForScope;`,
  )(
    'bunki.reading-encounters.v1:',
    () => storageHandle,
    () => {},
    () => {},
    () => null,
    () => [],
    () => [],
    () => null,
    () => null,
    seq,
  );
  const intentJournal = {
    subscribe: () => () => {},
    readProjection: () => ({ pinnedTaskKeys: [], skippedTaskKeys: [], pendingCount: 0 }),
    readDrafts: () => [],
  };
  return factory({ scopeKey: 'standalone:test', adapter, intentJournal });
}

test('W-A (M36): standalone addCapture -> readCaptures fills source.context so projectReadingEncounters keeps the article sentence (localStorage & memory)', () => {
  const sentence = '資金は日本が出し、同社は技術と運営を担う。';

  // 1. Persisted localStorage path (including pre-existing capture saved only with contextSentence)
  const store = new Map();
  const storageHandle = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  const bridge = makeBridge({ storageHandle });
  bridge.addCapture({
    surface: '運営',
    lemma: '運営',
    reading: 'うんえい',
    contextSentence: sentence,
    ts: Date.UTC(2026, 11, 16, 15, 27, 0),
  });
  const storedRaw = JSON.parse(store.get('bunki.reading-encounters.v1:standalone:test'));
  assert.equal(storedRaw.length, 1);
  assert.equal(storedRaw[0].contextSentence, sentence);

  // Both the local sentence and a mirrored replica context are first-class witnesses.
  const rawProjected = projectReadingEncounters({ captures: storedRaw });
  assert.equal(rawProjected[0].contextSentence, sentence);

  // Through readCaptures(), source.context is populated and projectReadingEncounters preserves the sentence:
  const fromStorage = bridge.readCaptures();
  assert.equal(fromStorage.length, 1);
  assert.equal(fromStorage[0].source?.context, sentence);
  const projectedStorage = projectReadingEncounters({ captures: fromStorage });
  assert.equal(projectedStorage.length, 1);
  assert.equal(projectedStorage[0].contextSentence, sentence);
  assert.deepEqual(projectedStorage, rawProjected);

  // 2. In-memory fallback path (no storageHandle)
  const memBridge = makeBridge({ storageHandle: null });
  memBridge.addCapture({
    surface: '運営',
    lemma: '運営',
    reading: 'うんえい',
    contextSentence: sentence,
    ts: Date.UTC(2026, 11, 16, 15, 28, 0),
  });
  const fromMem = memBridge.readCaptures();
  assert.equal(fromMem.length, 1);
  assert.equal(fromMem[0].source?.context, sentence);
  const projectedMem = projectReadingEncounters({ captures: fromMem });
  assert.equal(projectedMem.length, 1);
  assert.equal(projectedMem[0].contextSentence, sentence);

  // 3. Backend path preserves both source.context and contextSentence
  const backendBridge = makeBridge({
    adapter: {
      backend: {
        capture: () => ({ ok: true }),
        readProjection: () => ({
          captures: [
            {
              id: 'cap-backend-1',
              ts: Date.UTC(2026, 11, 16, 15, 29, 0),
              surface: '運営',
              reading: 'うんえい',
              contextSentence: sentence,
            },
          ],
        }),
      },
    },
  });
  const fromBackend = backendBridge.readCaptures();
  assert.equal(fromBackend[0].source?.context, sentence);
  assert.equal(projectReadingEncounters({ captures: fromBackend })[0].contextSentence, sentence);
});

const loadState = new Function('studyEngine', [
  extractFn(corridorSrc, 'wordActionState'),
  extractFn(corridorSrc, 'wordInboxState'),
  'return wordInboxState;',
].join('\n'))({ projectReadingEncounters, projectHistoricalCapturePreview });

const term = { surface: '降る', reading: 'ふる', contextTaskKey: 'lesson' };
const rain = { ...term, contextSentence: '雨が降る。' };
const snow = { ...term, contextSentence: '雪が降る。' };
const capture = (word, ts = 1) => ({ kind: 'unknown', id: 'cap-' + ts, ts, ...word });
const command = (seq, type, data) => createIntentEntry({ cmdId: 'press:' + seq, learner: 'test',
  installId: 'press', type, data, durability: 'durable', serverSeq: seq, createdAt: 1000 + seq });
const request = command(1, 'card-request', rain);
const taskKey = 'word:test';
const draft = { draftId: 'draft:' + request.cmdId, requestCmdId: request.cmdId,
  word: rain.surface, reading: rain.reading, status: 'ready' };
const confirm = command(2, 'draft-confirm', { draftId: draft.draftId, disposition: 'save', taskKey });
const pin = command(3, 'queue-pin', { taskKey });

function state(captures, commands = [], drafts = [], fsrsProjection = {}, replica = false) {
  const adapter = replica ? { backend: { capture() { assert.fail('no capture writes'); }, readProjection: () => ({ captures }) } } : null;
  const bridge = makeBridge({ adapter, storageHandle: { getItem: () => JSON.stringify(captures) } });
  const intentProjection = projectIntentJournal(commands, fsrsProjection);
  return loadState({
    readCaptures: bridge.readCaptures,
    intentJournal: {
      readProjection: () => intentProjection, isHistoricalPreviewDismissed: () => false, readDismissedHistoricalKeys: () => [],
    },
    getFsrsProjection: () => fsrsProjection, getCatalog: () => [], getDraftsWithRecovery: () => drafts,
  });
}

// Exercise the actual button handlers. The fixture supplies only DOM primitives.
const doc = {
  createElement(tag) {
    const children = [], events = {};
    return { tag, ownerDocument: doc, dataset: {}, children, isConnected: true,
      get childElementCount() { return children.length; },
      append(...items) { children.push(...items); }, setAttribute(k, v) { this[k] = String(v); },
      querySelector: () => null, addEventListener(k, f) { events[k] = f; },
      click() { events.click?.({ currentTarget: this }); },
      check() { this.checked = true; events.change?.({ currentTarget: this }); } };
  },
};
const all = node => [node, ...node.children.flatMap(all)];
const pick = (node, key, value) => all(node).find(n => n.dataset[key] === value);
const footer = (node, key) => pick(node, 'wordAction', key);
const byRow = (panel, id) => pick(panel, 'encounterRow', id);
const action = (panel, id, key) => pick(byRow(panel, id), 'inboxAction', key);
const byClass = (node, cls) => all(node).find(n => n.className === cls);
function visit(snapshot, read = () => snapshot, check = wordActionEligibility) {
  const calls = [], opened = [], batches = [];
  const deps = {
    wordActionEligibility: check, encounters: snapshot.encounters, readWordActions: read, readInboxActions: read,
    onIntentAction: a => calls.push(a), onHistoricalRequest: items => batches.push(items), go: node => opened.push(node),
  };
  return { calls, opened, batches,
    inbox: (activeTab = 'encounters') => renderWordsInboxTabs(doc.createElement('main'), { ...snapshot, activeTab }, deps),
    sheet: (node, extra = {}) => appendCanonicalWordSheetLayers(doc.createElement('main'), node,
      { ...snapshot, surface: node.id, reading: node.reading, targetTaskKey: node.targetTaskKey, ...extra }, deps).stickyFooter,
  };
}

for (const replica of [false, true]) {
  test((replica ? 'replica' : 'local') + ' keeps conflicting claims visible but inert, including after reopening', () => {
    const bad = capture({ ...rain, source: { context: snow.contextSentence } }, 2);
    const view = state([capture(rain), bad], [request], [draft], {}, replica);
    assert.equal(view.historicalPreview.items.length, 0);
    assert.equal(view.encounters.length, 2);
    const v = visit(view), panel = v.inbox();
    assert.equal(action(panel, 'cap-2', 'make-card'), undefined);
    assert.equal(action(panel, 'cap-2', 'undo'), undefined);
    byClass(byRow(panel, 'cap-2'), 'ws-inbox-word-btn').click();
    const reopened = v.sheet(v.opened[0]);
    for (const name of ['make-card', 'undo', 'draft-save']) assert.equal(footer(reopened, name), undefined);
    action(panel, 'cap-1', 'undo').click();
    assert.deepEqual(v.calls.map(a => a.targetCmdId), [request.cmdId]);
    const preview = state([capture(rain), bad], [], [], {}, replica).historicalPreview;
    assert.equal(preview.items.length, 0);
    assert.equal(preview.withheld.length, 1);
  });
}

test('requests use the actual source, never a substituted practice sentence or a prior encounter', () => {
  const v = visit(state([capture(snow)]));
  const bare = { id: term.surface, reading: term.reading };
  const practice = { contextTaskKey: 'unrelated', contextSentence: snow.contextSentence };
  const layers = node => v.sheet(node, { ...practice, requestContext: node });
  for (const node of [bare, { ...bare, ...term }, { ...bare, ...rain }]) footer(layers(node), 'make-card').click();
  assert.deepEqual(v.calls.map(a => [a.contextTaskKey, a.contextSentence]), [[null, ''], ['lesson', ''], ['lesson', rain.contextSentence]]);
  const hash = sentenceContextHash(rain.contextSentence);
  assert.equal(footer(layers({ ...bare, ...snow, sentenceHash: hash }), 'make-card'), undefined);
  const h = visit(state([capture({ ...term, source: { sentenceHash: hash } })]));
  const panel = h.inbox();
  action(panel, 'cap-1', 'make-card').click();
  byClass(byRow(panel, 'cap-1'), 'ws-inbox-word-btn').click();
  footer(h.sheet(h.opened[0]), 'make-card').click();
  assert.deepEqual(h.calls.map(a => a.sentenceHash), [hash, hash]);
});

test('a request follows the same line to its confirmation, with or without the local draft', () => {
  for (const drafts of [[], [draft]]) {
    const view = state([capture(rain), capture(snow, 2)], [request, confirm], drafts);
    const v = visit(view), panel = v.inbox();
    action(panel, 'cap-1', 'undo').click();
    assert.equal(action(panel, 'cap-2', 'undo'), undefined);
    footer(v.sheet({ id: term.surface, ...rain }), 'undo').click();
    const sibling = v.sheet({ id: term.surface, ...snow });
    assert.equal(footer(sibling, 'undo'), undefined);
    assert.equal(footer(sibling, 'draft-save'), undefined);
    assert.deepEqual(v.calls.map(a => a.targetCmdId), [confirm.cmdId, confirm.cmdId]);
  }
});

test('a later pin, lost actor or admission prevents stale footer, inbox and draft Undo', () => {
  const snapshot = state([capture(rain)], [request, confirm], [draft]);
  let live = snapshot;
  const v = visit(snapshot, () => live);
  const controls = [action(v.inbox(), 'cap-1', 'undo'), footer(v.sheet({ id: term.surface, ...rain }), 'undo'),
    pick(v.inbox('drafts'), 'draftUndo', 'true')];
  for (const control of controls) control.click();
  assert.deepEqual(v.calls.map(a => a.targetCmdId), [confirm.cmdId, confirm.cmdId, confirm.cmdId]);
  for (live of [null, state([capture(rain)], [request, confirm, pin], [draft]),
      state([capture(rain)], [request, confirm], [draft], { introductions: { [taskKey]: { id: 'begun' } } })]) {
    for (const control of controls) control.click();
    assert.equal(v.calls.length, 3);
    if (live) assert.equal(pick(visit(live).inbox('drafts'), 'draftUndo', 'true'), undefined);
  }
});

test('a replacement observation cannot use an earlier checkmark or the earlier request button', () => {
  const stroke = { surface: '泳い', lemma: '泳ぐ', reading: 'およぐ', contextSentence: '泳いだ。',
    resolution: { status: 'dictionary', source: 'JMdict' } };
  const snapshot = state([capture(stroke)]);
  let live = snapshot;
  const v = visit(snapshot, () => live);
  const panel = v.inbox(), history = v.inbox('drafts');
  const make = action(panel, 'cap-1', 'make-card');
  const send = pick(history, 'historicalRequestSelected', 'true');
  byClass(history, 'ws-historical-check').check();
  make.click(); send.click();
  byClass(byRow(panel, 'cap-1'), 'ws-inbox-word-btn').click();
  footer(v.sheet(v.opened[0]), 'make-card').click();
  const pairs = [...v.calls, ...v.batches.flat()].map(item => [item.surface, item.reading, item.contextSentence]);
  assert.deepEqual(pairs, Array(3).fill(['泳ぐ', 'およぐ', '泳いだ。']));
  live = state([capture({ ...stroke, contextSentence: 'もう泳いだ。' })]);
  make.click(); send.click();
  assert.equal(v.calls.length, 2); assert.equal(v.batches.length, 1);
});

test('a newly materialized draft task never transfers the confirmation to another sentence', () => {
  for (const disposition of ['save-and-study-next', 'add-to-study', 'save']) {
    const confirmed = command(2, 'draft-confirm', { draftId: draft.draftId, disposition, taskKey });
    const fsrs = { tasks: { [taskKey]: { taskKey, card: null } } };
    const view = state([capture({ ...rain, targetTaskKey: taskKey }), capture({ ...snow, targetTaskKey: taskKey }, 2)],
      [request, confirmed], [draft], fsrs);
    const v = visit(view), panel = v.inbox();
    assert.equal(action(panel, 'cap-2', 'undo'), undefined);
    assert.equal(footer(v.sheet({ id: term.surface, ...snow, targetTaskKey: taskKey }), 'undo'), undefined);
    action(panel, 'cap-1', 'undo').click();
    footer(v.sheet({ id: term.surface, ...rain, targetTaskKey: taskKey }), 'undo').click();
    assert.deepEqual(v.calls.map(a => a.targetCmdId), [confirmed.cmdId, confirmed.cmdId]);
    const later = visit(state([capture({ ...snow, targetTaskKey: taskKey })], [request, confirmed, pin], [draft], fsrs));
    footer(later.sheet({ id: term.surface, ...snow, targetTaskKey: taskKey }), 'undo').click();
    assert.equal(later.calls[0].targetCmdId, pin.cmdId);
  }
});

test('a draft replaced after paint cannot be confirmed by a stale press', () => {
  const before = state([capture(rain)], [request], [draft]);
  let live = before;
  const v = visit(before, () => live);
  const controls = [footer(v.sheet({ id: term.surface, ...rain }), 'draft-save'),
    pick(v.inbox('drafts'), 'draftDisposition', 'save')];
  for (const b of controls) b.click();
  assert.deepEqual(v.calls.map(a => a.draftId), [draft.draftId, draft.draftId]);
  live = state([capture(rain)], [request], [{ ...draft, sentenceJa: snow.contextSentence }]);
  for (const b of controls) b.click();
  assert.equal(v.calls.length, 2);
});

test('a retained control verifies bridge and learner both before and after reading fresh state', () => {
  const owner = new Function('getCorridorStudyBridge', extractFn(corridorSrc, 'wordBridgeOwner') + ';return wordBridgeOwner;');
  const identity = { learner: 'one', installation: 'local', environment: 'synthetic' };
  const intentJournal = {};
  const adapter = { identity, backend: {}, intentJournal };
  const bridge = { adapter, intentJournal, scopeKey: 'synthetic' };
  let now = bridge;
  const access = owner(() => now)(bridge);
  assert.equal(access(() => 'current'), 'current');
  assert.equal(access(() => { identity.learner = 'two'; return 'stale'; }), null);
  assert.equal(access(() => assert.fail('stale before read')), null);
  identity.learner = 'one';
  now = { ...bridge };
  assert.equal(access(() => assert.fail('different host')), null);
  now = bridge;
  assert.equal(access(() => { throw Error('unavailable'); }), null);
});

test('imported Study engine binds a confirmed hash-only request to one line without recovering its text', () => {
  const hidden = (line, i) => capture({ ...term, source:{ sentenceHash:sentenceContextHash(line.contextSentence) },
    targetTaskKey: taskKey }, i);
  const first = hidden(rain, 1), second = hidden(snow, 2);
  const fsrsProjection = { tasks:{ [taskKey]: { taskKey, card:null } } };
  const req = command(1, 'card-request', { ...term, sentenceHash:first.source.sentenceHash });
  assert.equal(req.cmdId, request.cmdId);
  const saved = command(2, 'draft-confirm', { draftId:draft.draftId, disposition:'save-and-study-next', taskKey });
  const intentProjection = projectIntentJournal([req,saved], fsrsProjection);
  const direct = projectReadingEncounters({ captures:[first,second], fsrsProjection, intentProjection });
  assert.equal(direct.length,2);
  for (const c of [first,second]) {
    const row = direct.find(item => item.id === c.id);
    assert.equal(row.contextSentence, '');
    assert.equal(row.sentenceHash,c.source.sentenceHash);
    assert.equal(row.eligibility.undoTargetCmdId, c === first ? saved.cmdId : null);
  }
  for (const replica of [true,false]) {
    const view = state([first,second],[req,saved],[],fsrsProjection,replica);
    const v = visit(view), panel = v.inbox();
    assert.equal(action(panel,second.id,'undo'),undefined);
    action(panel,first.id,'undo').click();
    for (const c of [first,second]) {
      byClass(byRow(panel,c.id),'ws-inbox-word-btn').click();
      const opened = v.opened.at(-1);
      assert.equal(opened.sentenceHash,c.source.sentenceHash);
      assert.equal(!!opened.contextSentence,false);
      const undo = footer(v.sheet(opened), 'undo');
      if (c === first) undo.click(); else assert.equal(undo,undefined);
    }
    assert.deepEqual(v.calls.map(action => action.targetCmdId),[saved.cmdId,saved.cmdId]);
    assert.equal(JSON.stringify([v.calls,v.opened]).includes(rain.contextSentence),false);
    assert.equal(JSON.stringify([v.calls,v.opened]).includes(snow.contextSentence),false);
  }
});

test('a cached engine exposing draft confirmation as an ordinary task pin still cannot undo its sibling', () => {
  const saved = command(2,'draft-confirm',{ draftId:draft.draftId, disposition:'save-and-study-next', taskKey });
  const view = state([capture({ ...rain,targetTaskKey:taskKey }),capture({ ...snow,targetTaskKey:taskKey },2)],
    [request,saved],[draft],{tasks:{[taskKey]:{taskKey,card:null}}});
  const stale = actions => ({...actions,canUndo:true,undoTargetCmdId:saved.cmdId});
  const cached = opts => opts.targetTaskKey ? stale(wordActionEligibility(opts)) : wordActionEligibility(opts);
  const snapshot = { ...view, encounters:view.encounters.map(row => ({...row,eligibility:stale(row.eligibility)})) };
  const v = visit(snapshot, () => snapshot, cached), panel=v.inbox();
  assert.equal(action(panel,'cap-2','undo'),undefined);
  assert.equal(footer(v.sheet({id:term.surface,...snow,targetTaskKey:taskKey}),'undo'),undefined);
  action(panel,'cap-1','undo').click();
  footer(v.sheet({id:term.surface,...rain,targetTaskKey:taskKey}),'undo').click();
  assert.deepEqual(v.calls.map(a=>a.targetCmdId),[saved.cmdId,saved.cmdId]);
});
