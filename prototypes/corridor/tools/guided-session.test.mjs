/** The guided session's pure parts: the state engine's evidence rules (ported from Codex's
 * engine-check.cjs) and the question sets against the reviewed bank they claim to copy.
 * Run: node --test prototypes/corridor/tools/guided-session.test.mjs */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import {
  createGuidedState,
  loadGuidedState,
  reduceGuidedState,
  saveGuidedState,
} from '../guided-session-engine.mjs';
import {
  guidedQuestionFromBankItem,
  loadGuidedIndex,
  loadGuidedSet,
  resolveBankQuestions,
  validateGuidedSet,
} from '../guided-session-content.mjs';

const corridor = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = async (path) => JSON.parse(readFileSync(resolve(corridor, path), 'utf8'));
const at = 1000;
const step = (state, event) => reduceGuidedState(state, { at, source: 'check', ...event });
const memoryStorage = () => {
  const memory = new Map();
  return {
    memory,
    getItem: (key) => (memory.has(key) ? memory.get(key) : null),
    setItem: (key, value) => memory.set(key, value),
  };
};

test('evidence rules survive the port', () => {
  let state = createGuidedState('set-a', ['q1', 'q2', 'q3']);
  state = step(state, { type: 'START' });
  state = step(state, { type: 'HELP', id: 'q1' });
  state = step(state, { type: 'COMMIT', id: 'q1', choice: 2, correct: false });
  state = step(state, { type: 'COMMIT', id: 'q1', choice: 1, correct: true });
  assert.equal(state.answers.q1.choice, 2, 'first committed answer is immutable');
  assert.equal(state.answers.q1.helpBefore, true, 'pre-answer help is preserved');
  state = step(state, { type: 'COMMIT', id: 'q2', choice: 1, correct: true });
  state = step(state, { type: 'HELP', id: 'q2' });
  assert.equal(
    state.answers.q2.helpBefore,
    false,
    'post-answer explanation is not pre-answer help',
  );
  state = step(state, { type: 'FLAG', id: 'q2' });
  state = step(state, { type: 'SAVE_EXIT' });
  state = step(state, { type: 'START' });
  assert.equal(state.view, 'question');
  state = step(state, { type: 'GO_TO', index: 99, count: 3 });
  assert.equal(state.index, 2, 'GO_TO clamps');

  const questions = [
    { id: 'q1', target: '点検', cards: ['word:点検', 'word:点検', 'nonsense'] },
    { id: 'q2', target: '〜ものの', cards: ['grammar:n2-mono-no'] },
    { id: 'q3', target: 'unused', cards: ['word:受付'] },
  ];
  state = step(state, { type: 'FINISH', questions });
  state = step(state, { type: 'FINISH', questions });
  assert.deepEqual(
    state.learn.map((row) => row.id),
    ['q1', 'q2'],
    'wrong and flagged, once each',
  );
  assert.deepEqual(
    state.learn[0].cards,
    [{ key: 'word:点検', status: 'pending' }],
    'cards deduped and checked',
  );

  state = step(state, { type: 'CARD_RESULT', id: 'q1', card: 'word:点検', status: 'added' });
  state = step(state, { type: 'CARD_RESULT', id: 'q1', card: 'word:点検', status: 'invented' });
  assert.equal(state.learn[0].cards[0].status, 'added', 'unknown statuses are refused');

  state = step(state, { type: 'REVIEW', id: 'q1' });
  state = step(state, { type: 'UNDO', id: 'q1' });
  assert.equal(state.learn[0].removed, false, 'a practised row cannot be removed');

  state = step(state, { type: 'FRESH_RESET', id: 'q1' });
  state = step(state, { type: 'FRESH_SELECT', choice: 2 });
  state = step(state, { type: 'FRESH_SELECT', choice: 1 });
  assert.equal(state.fresh.choice, 2, 'first fresh response is frozen');

  const beforeDraft = state.events.length;
  state = step(state, { type: 'DRAFT', text: '自分の文。' });
  assert.equal(state.draft, '自分の文。');
  assert.equal(state.events.length, beforeDraft, 'a draft is never written into the evidence log');
  assert.ok(!JSON.stringify(state.events).includes('自分の文'), 'the draft text is not in the log');
});

test('a word looked up before the first answer is recorded help; without help nothing is', () => {
  let state = step(createGuidedState('set-a', ['q1', 'q2', 'q3']), { type: 'START' });
  state = step(state, { type: 'LOOKUP', id: 'q1' });
  assert.equal(state.answers.q1.choice, null);
  assert.equal(state.answers.q1.correct, null, 'looking up a word never creates performance evidence');
  assert.deepEqual(state.learn, []);
  assert.equal(state.answers.q2.lookupBefore, false, 'help belongs only to the named question');
  const logged = state.events.length;
  state = step(state, { type: 'LOOKUP', id: 'q1' });
  assert.equal(state.events.length, logged, 'a second lookup on the same question records nothing new');
  state = step(state, { type: 'COMMIT', id: 'q1', choice: 1, correct: true });
  assert.deepEqual(
    [state.answers.q1.lookupBefore, state.answers.q1.helpBefore, state.answers.q1.explained],
    [true, false, false],
    'a lookup is help before the answer, not an opened explanation',
  );
  state = step(state, { type: 'COMMIT', id: 'q2', choice: 1, correct: true });
  assert.deepEqual(
    [state.answers.q2.lookupBefore, state.answers.q2.helpBefore],
    [false, false],
    'an answer given without help stays unassisted',
  );
  state = step(state, { type: 'LOOKUP', id: 'q2' });
  assert.equal(state.answers.q2.lookupBefore, false, 'a lookup after the answer does not rewrite it');
  assert.equal(state.answers.q2.correct, true);
  assert.equal(state.events.filter((event) => event.type === 'LOOKUP').length, 1);
  state = step(state, { type: 'HELP', id: 'q1' });
  assert.equal(state.answers.q1.helpBefore, false, 'an explanation after the answer does not rewrite lookup provenance');
  assert.equal(state.answers.q1.explained, true);
  state = step(state, { type: 'HELP', id: 'q3' });
  state = step(state, { type: 'LOOKUP', id: 'q3' });
  assert.deepEqual([state.answers.q3.helpBefore, state.answers.q3.lookupBefore], [true, true]);
  assert.equal(state.answers.q3.choice, null, 'both kinds of help still leave an unanswered question');
  assert.equal(step(state, { type: 'LOOKUP', id: 'unknown' }), state);
  const storage = memoryStorage();
  assert.equal(saveGuidedState(storage, 'k', state).ok, true);
  assert.equal(loadGuidedState(storage, 'k', 'set-a', ['q1', 'q2', 'q3']).state.answers.q1.lookupBefore, true);
  // a session saved before lookups existed still loads
  const legacy = JSON.parse(storage.getItem('k'));
  for (const answer of Object.values(legacy.answers)) delete answer.lookupBefore;
  storage.setItem('legacy', JSON.stringify(legacy));
  const loaded = loadGuidedState(storage, 'legacy', 'set-a', ['q1', 'q2', 'q3']);
  assert.equal(loaded.error, null);
  assert.equal(loaded.state.answers.q1.choice, 1);
  legacy.answers.q3.lookupBefore = 'yes';
  storage.setItem('malformed', JSON.stringify(legacy));
  assert.equal(loadGuidedState(storage, 'malformed', 'set-a', ['q1', 'q2', 'q3']).error, 'invalid-state');
});

test('saved words record their deck status and never touch answers', () => {
  let state = step(createGuidedState('set-a', ['q1', 'q2']), { type: 'START' });
  state = step(state, { type: 'COMMIT', id: 'q1', choice: 0, correct: true });
  const answers = JSON.stringify(state.answers);
  state = step(state, { type: 'SAVE_WORD', wordId: 'word_41', id: 'q1', status: 'added' });
  state = step(state, { type: 'SAVE_WORD', wordId: 'word_41', id: 'q2', status: 'added' });
  state = step(state, { type: 'SAVE_WORD', wordId: 'word_58', id: 'q1', status: 'failed' });
  state = step(state, { type: 'SAVE_WORD', wordId: 'word_2', id: 'unknown', status: 'added' });
  assert.deepEqual(state.savedWords, [{ wordId: 'word_41', sourceId: 'q1', status: 'added' }]);
  assert.equal(JSON.stringify(state.answers), answers);
  state = step(state, { type: 'REMOVE_WORD', wordId: 'word_41' });
  assert.equal(state.savedWords.length, 0);
});

test('storage: round trip, set identity, unreadable bytes, failed writes', () => {
  const storage = memoryStorage();
  let state = step(createGuidedState('set-a', ['q1', 'q2']), { type: 'START' });
  state = step(state, { type: 'COMMIT', id: 'q1', choice: 3, correct: false });
  assert.equal(saveGuidedState(storage, 'k', state).ok, true);
  const loaded = loadGuidedState(storage, 'k', 'set-a', ['q1', 'q2']);
  assert.equal(loaded.error, null);
  assert.equal(loaded.state.answers.q1.choice, 3);
  const other = loadGuidedState(storage, 'k', 'set-b', ['q1', 'q2']);
  assert.equal(other.error, 'invalid-state', 'a session never loads into another set');
  const fewer = loadGuidedState(storage, 'k', 'set-a', ['q1']);
  assert.equal(fewer.error, 'invalid-state', 'nor into a different question list');
  storage.memory.set('bad', '{broken');
  const broken = loadGuidedState(storage, 'bad', 'set-a', ['q1']);
  assert.equal(broken.error, 'invalid-state', 'bytes that are not JSON are unreadable, and kept aside');
  assert.equal(broken.state.answers.q1.choice, null);
  const refused = loadGuidedState(
    {
      getItem() {
        throw new Error('denied');
      },
    },
    'k',
    'set-a',
    ['q1'],
  );
  assert.equal(refused.error, 'denied', 'storage that refuses to read is not unreadable bytes');
  const failed = saveGuidedState(
    {
      setItem() {
        throw new Error('quota');
      },
    },
    'x',
    state,
  );
  assert.deepEqual(failed, { ok: false, error: 'quota' });
});

test('the N2 set validates and its six items are the reviewed bank items, byte for byte', async () => {
  const index = await loadGuidedIndex(readJson);
  assert.equal(index.length, 1);
  const set = await loadGuidedSet(index[0], readJson);
  assert.equal(set.questions.length, 6);
  const form = await readJson(set.source.formPath);
  assert.equal(form.id, set.source.formId);
  assert.equal(form.sha256, set.source.formSha256);
  const catalog = await readJson('data/assessment/catalog.json');
  const entry = catalog.entries.find((row) => row.id === set.source.formId);
  assert.equal(
    entry.formSha256,
    set.source.formSha256,
    'the catalog still serves the same reviewed form',
  );
  assert.equal(entry.review.status, 'ai-reviewed');
  for (const q of set.questions) {
    const bank = guidedQuestionFromBankItem(form, q.source.ref);
    assert.equal(bank.prompt, q.prompt, `${q.id} prompt`);
    assert.deepEqual(bank.options, [...q.options], `${q.id} options`);
    assert.equal(bank.correct, q.correct, `${q.id} key`);
    assert.equal(bank.passage, q.passage, `${q.id} passage`);
    assert.equal(bank.kind, q.kind, `${q.id} skill`);
    assert.equal(bank.itemSha256, q.source.itemSha256, `${q.id} item digest`);
  }
  // every card a Learn row may enrol names a real dictionary word or grammar entry
  const dict = (await readJson('data/share_alike/dict.json')).words;
  const grammar = (await readJson('data/original/grammar-v11.json')).entries;
  for (const card of set.questions.flatMap((q) => q.cards)) {
    if (card.t === 'word') assert.ok(dict[card.id], `${card.id} is in the core dictionary`);
    else
      assert.ok(
        grammar.some((row) => row.id === card.id),
        `${card.id} is a grammar entry`,
      );
  }
  for (const word of Object.values(set.words)) {
    assert.equal(
      dict[word.surface]?.r,
      word.reading,
      `${word.surface} reads ${word.reading} in the core dictionary`,
    );
  }
});

test('a bank-linked set resolves to the same questions, and refuses a changed item', async () => {
  const raw = await readJson('guided/sets/n2-living-thread-01.json');
  const linked = {
    ...raw,
    questions: raw.questions.map((q) => {
      const { prompt, options, correct, passage, kind, ...rest } = q;
      void prompt;
      void options;
      void correct;
      void passage;
      void kind;
      return { ...rest, bank: { itemId: q.source.ref, itemSha256: q.source.itemSha256 } };
    }),
  };
  const resolved = validateGuidedSet(await resolveBankQuestions(linked, readJson));
  const inline = validateGuidedSet(raw);
  assert.deepEqual(
    resolved.questions.map((q) => [q.id, q.kind, q.prompt, q.options, q.correct, q.passage]),
    inline.questions.map((q) => [q.id, q.kind, q.prompt, q.options, q.correct, q.passage]),
  );
  const tampered = structuredClone(linked);
  tampered.questions[0].bank.itemSha256 = '0'.repeat(64);
  await assert.rejects(
    resolveBankQuestions(tampered, readJson),
    /changed since this teaching was written/u,
  );
  const broken = structuredClone(raw);
  broken.questions[1].correct = 9;
  assert.throws(() => validateGuidedSet(broken), /no correct option/u);
  const missingBranch = structuredClone(raw);
  missingBranch.questions[2].branches = ['nowhere'];
  assert.throws(() => validateGuidedSet(missingBranch), /missing branch/u);
});

// Exercise Guided's actual host and capture producer. The page and the record can
// diverge between a tap and the point at which the store executes that producer.
function guidedDeckFixture() {
  const app = readFileSync(resolve(corridor, 'corridor.js'), 'utf8');
  function section(start, end) {
    const from = app.indexOf(start);
    const to = app.indexOf(end, from);
    assert.ok(from >= 0 && to > from, start);
    return app.slice(from, to);
  }
  const page = { taken: [], srs: {}, suspended: {}, revlog: [], lists: {}, deepWords: {} };
  const saved = structuredClone(page);
  const key = 'word:受付';
  const node = { t: 'word', id: '受付' };
  const same = (row) => row.t === node.t && row.id === node.id;
  const fixture = { page, saved, key, node, writes: 0 };
  const host = runInNewContext(
    [
      section('function setOwnRecordValue(', 'function optional('),
      section('function copyRecordWith(', 'function readHelpPatch('),
      section('function savedItemNeedsStart(', 'function startSavedItem('),
      section('function captureStorePatch(', 'function assertLearningSource('),
      section('function canonicalRecordJson(', 'function logicalArchiveRows('),
      section('const guidedTaken =', 'function openGuidedRoom('),
      'guidedHost()',
    ].join('\n'),
    {
      S: page,
      D: { dict: { 受付: {} } },
      crypto: globalThis.crypto,
      window: {},
      bi: () => true,
      maintenanceReports: null,
      guidedCardStatus: () => ({
        state: page.taken.some(same) ? 'taken' : 'take',
      }),
      recordEpoch: 1,
      recordWritable: () => true,
      recordReady: () => true,
      recordFailure: (why) => assert.fail(why),
      nodeTitle: (item) => item.id,
      syncTrayCount: () => {},
      srsKey: (t, id) => t + ':' + id,
      NODE_KIND: { word: ['言葉', 'Word'] },
      capturePending: new Set(),
      plainRecord: (v) => !!v && typeof v === 'object' && !Array.isArray(v),
      wordCapturePlan: (latest) => ({ dedupe: latest.taken.some(same) }),
      removeKept: (item, label) => {
        fixture.explicitRemoval = { item, label };
        return true;
      },
      owns: Object.hasOwn,
      declineWrite: (reason) => Object.assign(new Error(reason), { code: 'producer-declined' }),
      recordSha256: async (value) => {
        const bytes = new TextEncoder().encode(JSON.stringify(value));
        return Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex');
      },
      commitStorePatch: async (produce) => {
        let patch;
        try {
          if (fixture.retried) produce(fixture.retried);
          patch = produce(saved);
        } catch (error) {
          if (error?.code === 'producer-declined') return false;
          throw error;
        }
        Object.assign(saved, structuredClone(patch));
        Object.assign(page, structuredClone(saved));
        if (Object.keys(patch).length) fixture.writes++;
        return true;
      },
      // A broad toggle is unsafe even if the page saw a matching row.
      toggleTaken: () => assert.fail('cannot remove by spelling alone'),
    },
  );
  fixture.add = (options = {}) =>
    host.deck.add(node, node.id, {
      onAdded: (receipt) => {
        fixture.receipt = receipt;
      },
      ...options,
    });
  fixture.undo = (receipt = fixture.receipt) => host.deck.remove(node, receipt);
  return fixture;
}

test('only a committed new follow-up has an undo receipt, preserved across reload', async () => {
  const f = guidedDeckFixture();
  assert.equal(await f.add(), 'added');
  assert.match(f.receipt, /^[a-f0-9]{64}$/u);
  let state = step(createGuidedState('s', ['q']), {
    type: 'COMMIT',
    id: 'q',
    choice: 0,
    correct: false,
  });
  state = step(state, { type: 'FINISH', questions: [{ id: 'q', cards: [f.key] }] });
  const event = { type: 'CARD_RESULT', id: 'q', card: f.key, status: 'added' };
  const prior = step(state, event);
  const storage = memoryStorage();
  assert.equal(saveGuidedState(storage, 'prior', prior).ok, true);
  const legacy = loadGuidedState(storage, 'prior', 's', ['q']);
  assert.equal(legacy.error, null);
  assert.equal(legacy.state.learn[0].cards[0].receipt, undefined);
  state = step(state, { ...event, receipt: f.receipt });
  assert.equal(saveGuidedState(storage, 'current', state).ok, true);
  const loaded = loadGuidedState(storage, 'current', 's', ['q']);
  assert.equal(loaded.error, null);
  const receipt = loaded.state.learn[0].cards[0].receipt;
  assert.equal(receipt, f.receipt);
  assert.ok(!JSON.stringify(loaded.state.events).includes(receipt));
  assert.equal(await f.undo(receipt), true);
  assert.deepEqual(f.saved.taken, []);
  const previous = receipt;
  assert.equal(await f.add(), 'added');
  assert.notEqual(f.receipt, previous);
  // A retry after an external removal is another 'added' event. The
  // unchanged status must not leave the previous save's proof in place.
  const retried = step(loaded.state, { ...event, receipt: f.receipt });
  assert.equal(retried.learn[0].cards[0].receipt, f.receipt);
  assert.equal(loaded.state.learn[0].cards[0].receipt, previous);
  assert.equal(await f.undo(previous), 'kept');
  assert.equal(f.saved.taken.length, 1);
});

test('Guided keeps another save that wins the race and never owns an explicit start', async () => {
  const f = guidedDeckFixture();
  f.saved.taken.push({ ...f.node, ts: 1 });
  assert.equal(await f.add(), 'existing');
  assert.equal(f.receipt, undefined);
  assert.equal(f.writes, 0);
  const explicit = guidedDeckFixture();
  assert.equal(await explicit.add({ promote: true }), 'added');
  assert.ok(Number.isFinite(explicit.saved.taken[0].started));
  assert.equal(explicit.receipt, undefined);
  assert.equal(await explicit.undo(), 'kept');
  assert.equal(explicit.saved.taken.length, 1);
});

test('Guided refuses missing and unrelated receipts and protects newer record edits', async () => {
  for (const [name, mutate] of Object.entries({
    replacement: (record) => {
      delete record.taken[0].guidedOwner;
    },
    'same timestamp with edited content': (record) => {
      record.taken[0].label = '別のカード';
    },
    'new identity': (record) => {
      record.taken[0].entrySeq = '77';
    },
    started: (record) => {
      record.taken[0].started = 5;
    },
    scheduled: (record, key) => {
      record.srs[key] = { due: 44 };
    },
    reviewed: (record, key) => {
      record.revlog.push([3, key]);
    },
    suspended: (record, key) => {
      record.suspended[key] = 8;
    },
    assigned: (record) => {
      record.lists.仕事 = [{ t: 'word', id: '受付' }];
    },
    'new answer': (record) => {
      record.deepWords.受付 = { r: 'うけつけ' };
    },
    deleted: (record) => {
      record.taken = [];
    },
    duplicated: (record) => {
      record.taken.push({ ...record.taken[0] });
    },
  })) {
    const f = guidedDeckFixture();
    await f.add();
    assert.equal(await f.undo(null), 'kept');
    assert.equal(await f.undo('0'.repeat(64)), 'kept');
    mutate(f.saved, f.key); // intervention invisible on the rendered page
    const expected = structuredClone(f.saved);
    assert.equal(await f.undo(), 'kept', name);
    assert.deepEqual(f.saved, expected, name);
    assert.equal(f.writes, 1, name);
  }
});


test('only a reversible new capture carries a guided owner, including on a producer retry', async () => {
  for (const [name, mutate] of Object.entries({
    studied: (record, key) => { record.srs[key] = { due: 1 }; },
    listed: (record, key, node) => { record.lists.仕事 = [node]; },
    reviewed: (record, key) => { record.revlog.push([42, key]); },
    suspended: (record, key) => { record.suspended[key] = 19; },
  })) {
    for (const retry of [false, true]) {
      const f = guidedDeckFixture();
      if (retry) f.retried = structuredClone(f.saved);
      mutate(f.saved, f.key, f.node);
      assert.equal(await f.add(), 'added', name);
      assert.equal(f.receipt, undefined, name);
      assert.equal(Object.hasOwn(f.saved.taken[0], 'guidedOwner'), false, name);
      assert.equal(await f.undo(), 'kept', name);
    }
  }
});

test('a racing first save becomes started when Guided explicitly promotes it', async () => {
  const f = guidedDeckFixture();
  f.saved.taken.push({ ...f.node, ts: 42 });
  assert.equal(await f.add({ promote: true }), 'started');
  assert.equal(f.saved.taken.length, 1);
  assert.equal(f.saved.taken[0].ts, 42);
  assert.ok(Number.isFinite(f.saved.taken[0].started));
  assert.equal(f.receipt, undefined);
  assert.equal(await f.undo(), 'kept');
});

test('owner and receipt are optional but malformed values fail validation without overwriting recovery data', () => {
  const app = readFileSync(resolve(corridor, 'corridor.js'), 'utf8');
  const valid = runInNewContext(
    app.slice(app.indexOf('function plainRecord('), app.indexOf('function validListItem(')) +
      '\nvalidTakenItem',
    { owns: Object.hasOwn },
  );
  const row = { t: 'word', id: '受付' };
  assert.equal(valid(row), true);
  assert.equal(valid({ ...row, guidedOwner: 'owner' }), true);
  for (const guidedOwner of [123, null, '', {}]) {
    assert.equal(valid({ ...row, guidedOwner }), false);
  }
  let state = step(createGuidedState('s', ['q']), {
    type: 'COMMIT', id: 'q', choice: 0, correct: false,
  });
  state = step(state, { type: 'FINISH', questions: [{ id: 'q', cards: ['word:受付'] }] });
  const storage = memoryStorage();
  assert.equal(saveGuidedState(storage, 's', state).ok, true);
  const validBytes = storage.getItem('s');
  for (const receipt of ['bad', ['a'.repeat(64)], null, 123, 'a'.repeat(65)]) {
    state.learn[0].cards[0].receipt = receipt;
    assert.equal(saveGuidedState(storage, 's', state).ok, false);
    assert.equal(storage.getItem('s'), validBytes);
    const invalidBytes = JSON.stringify(state);
    storage.setItem('broken', invalidBytes);
    assert.equal(loadGuidedState(storage, 'broken', 's', ['q']).error, 'invalid-state');
    assert.equal(storage.getItem('broken'), invalidBytes);
  }
});
