import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { URL } from 'node:url';
import { readerPinnedAction } from '../prototypes/corridor/modules/pinned-word-study.mjs';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
const article = JSON.parse(
  readFileSync(
    new URL(
      '../prototypes/corridor/data/articles/bunki-read-n2-japan-us-chip-fab.json',
      import.meta.url,
    ),
  ),
);
const term = '運営',
  reading = 'うんえい',
  noteGuid = 'nsrs-v-57284f7ddb4a',
  contractId = 'vocabulary.read.v1',
  passageId = 'nn-57284f7ddb-4f01bdf9';
const taskKey = JSON.stringify([noteGuid, contractId, passageId]),
  contentRevision = '0efc649864a29b034e9e7a7bdd74211dea2126b8f0c9537561aadc4d32347574';
const learner = 'test-pinned-review',
  installation = 'test-new-phone',
  day = '2026-12-16',
  timezone = 'Asia/Tokyo';
const startsAt = Date.parse('2026-12-15T15:00:00Z'),
  endsAt = startsAt + 86400000,
  now = startsAt + 1000;
// Two other cards that may stand unfinished in the engine's one slot, and the engine's record of one.
const waiting = (key) => ({
  taskKey: key,
  module: 'n2',
  contentRevision: 'r-' + key,
  head: 'h-' + key,
});
const held = (revealed, id = 'a', key = 'other', saved = {}, attempt = {}) =>
  JSON.stringify({
    v: 1,
    taskKey: key,
    attempt: {
      id,
      taskKey: key,
      mode: 'scored',
      module: 'n2',
      contentRevision: 'r-' + key,
      parent: 'h-' + key,
      learnAhead: false,
      base: 0,
      hesitation: {},
      ...attempt,
    },
    revealed,
    thinkMs: revealed ? 900 : null,
    practice: false,
    learnAhead: false,
    savedAt: now,
    ...saved,
  });
const { structuredClone } = globalThis;
// Read at call time: some cases put their own clock here.
const next = () => new Promise((r) => globalThis.setTimeout(r, 0));
function setup() {
  const p = structuredClone(article),
    row = { t: 'word', id: term, ctx: { p: p.id, i: 245, scope: 'sent' } };
  const node = { t: 'word', id: term, from: { passage: p.id, index: 245 }, ctxScope: 'sent' };
  const S = {
    stack: [node],
    taken: [row],
    view: 'reader',
    passageId: p.id,
    navigationReturns: [],
    navigationDepartures: 7,
    wordEntrySerial: 4,
  };
  const sentence = {
    p,
    index: 245,
    start: 235,
    end: 249,
    quote: p.tokens
      .slice(235, 249)
      .map((x) => x.s)
      .join(''),
  };
  const entry = {
    term,
    reading,
    noteGuid,
    contractId,
    passageId,
    taskKey,
    contentRevision,
    player: { deckId: 'n1', cardId: passageId, wordId: 'nn-57284f7ddb' },
    module: 'n1',
    contentReady: true,
  };
  const task = {
    taskKey,
    term,
    noteGuid,
    contractId,
    passageId,
    contentRevision,
    module: 'n1',
    group: 'n1',
    head: null,
    card: null,
    lexicalKey: '運営',
    suspended: false,
    known: false,
  };
  const projection = {
    tasks: { [taskKey]: task, other: waiting('other'), third: waiting('third') },
    captures: [],
    introductions: {},
    appliedSeq: 0,
    permits: {},
    permitGrants: [],
    settings: { topicsOff: {}, learnerTimezone: timezone },
    reviews: [],
    attempts: {},
  };
  const intent = {
    pinnedTaskKeys: [taskKey],
    excludedTaskKeys: [],
    skippedTaskKeys: [],
    taskStates: { [taskKey]: { state: 'pinned', satisfiedByFsrs: false } },
  };
  const intentJournal = { readProjection: () => intent };
  const log = { reserve: 0, refresh: 0, moves: [], alerts: 0, departs: 0, reads: 0 };
  const control = {
    ok: true,
    mode: 'good',
    online: true,
    paired: true,
    eligible: false,
    pending: null,
  };
  const allowance = { startsAt, endsAt, day, timezone, limit: 20 };
  const backend = {
    learner,
    installation,
    readProjection: () => projection,
    todayAllowance: () => allowance,
    catalogEntries: () => [entry],
    queue: ({ module } = {}) =>
      control.eligible
        ? control.mode === 'wrong-queue'
          ? [{ ...entry, contentRevision: '0'.repeat(64) }]
          : control.mode === 'one-queue' && !module
            ? []
            : control.mode === 'duplicate'
              ? [entry, entry]
              : [entry]
        : [],
    refresh: async () => {
      log.refresh++;
      if (control.mode === 'refresh-error') throw Error('offline');
      if (control.mode === 'empty') return;
      grant();
    },
  };
  function grant() {
    projection.permits.one = { install: installation, startsAt, endsAt, usedBy: null };
    projection.permitGrants = [{ startsAt, endsAt, count: 1 }];
    control.eligible = true;
  }
  let finish;
  const held = new Promise((resolve) => {
    finish = resolve;
  });
  const platform = {
    storageKind: 'bunki-shared',
    isPaired: () => control.paired,
    isOnline: () => control.online,
    canRequestNewCards: () => true,
    getSyncState: () => 'up-to-date',
    getSyncError: () => null,
    async requestNewCards() {
      log.reserve++;
      await held;
      if (control.mode === 'refuse') throw Error('offline');
      return control.mode === 'error'
        ? { state: 'error', error: 'offline' }
        : control.mode === 'unknown'
          ? {}
          : { state: 'up-to-date', error: null };
    },
  };
  const adapter = {
    backend,
    platform,
    identity: { learner, installation, environment: 'dev' },
    catalog: [entry],
    intentJournal,
    now: () => now,
  };
  const bridge = { adapter, intentJournal };
  const view = {
    localStorage: {
      getItem(k) {
        assert.equal(
          k,
          'bunki-shared-study:appearance:nihongo.pregrade-attempt.v1:' +
            learner +
            ':' +
            installation,
        );
        log.reads++;
        return control.pending;
      },
      setItem: () => assert.fail('the page wrote a slot'),
      removeItem: () => assert.fail('the page removed a slot'),
      clear: () => assert.fail('the page cleared the slots'),
    },
  };
  const invoker = {
    ownerDocument: { defaultView: view },
    isConnected: true,
    dataset: {},
    textContent: 'Study',
    setAttribute() {},
    removeAttribute() {},
    disabled: false,
  };
  const sheet = { contains: (el) => el === invoker, ownerDocument: invoker.ownerDocument };
  const deps = {
    S,
    node,
    taskKey,
    reading,
    bridge,
    sheet,
    currentAdapter: () => adapter,
    getCorridorStudyBridge: () => bridge,
    sharedStudyActive: () => true,
    wordCaptureState: () => 'taken',
    teacherSentence: () => sentence,
    readerTicketOwner: () => 1,
    readerTicketOwns: (owner) => owner === 1 && control.ok,
    isSharedDeck: (d) => d === 'n1',
    moduleForSharedDeck: () => 'n1',
    unavailable: () => log.alerts++,
    keepNavigationReturn(destination) {
      log.departs++;
      S.navigationReturns.push({ view: 'reader', destination, stack: S.stack, passageId: p.id });
      S.stack = [];
    },
    openDeck(deckId, { pinnedStudy }) {
      log.moves.push({ deckId, pinnedStudy });
      assert.equal(deckId, 'n1');
      assert.equal(pinnedStudy.taskKey, taskKey);
      assert.ok(pinnedStudy.depart(deckId));
      S.deckPlay = deckId;
      S.view = 'deckplay';
    },
  };
  const action = () => readerPinnedAction(deps);
  const press = (fn) => fn?.({ invoker, taskKey });
  return {
    log,
    platform,
    backend,
    control,
    adapter,
    action,
    press,
    grant,
    finish,
    S,
    p,
    row,
    invoker,
    intent,
    entry,
    task,
    projection,
    deps,
    allowance,
  };
}
function stayed(c, before = {}) {
  assert.equal(c.log.moves.length, 0);
  assert.equal(c.log.departs, 0);
  assert.equal(c.S.navigationReturns.length, 0);
  assert.equal(c.S.view, 'reader');
  assert.equal(c.projection.reviews.length, 0);
  assert.deepEqual(c.projection.attempts, {});
  assert.deepEqual(c.projection.introductions, before);
}
// The first press only says that another card waits; nothing is requested, opened or replaced by it.
const pressTwice = async (c) => {
  const reasons = [],
    { unavailable } = c.deps;
  c.deps.unavailable = (why) => reasons.push(why);
  c.press(c.action());
  await next();
  assert.deepEqual(reasons, ['card-waiting']);
  assert.equal(c.log.reserve, 0);
  assert.equal(c.control.pending, held(false));
  stayed(c);
  c.deps.unavailable = unavailable;
  c.press(c.action());
};
test('an untouched front of another card yields to the second press only', async () => {
  const c = setup();
  c.control.pending = held(false);
  c.projection.captures = [{ attemptId: 'someone-else' }];
  await pressTwice(c);
  c.finish();
  await next();
  await next();
  assert.equal(c.log.reserve, 1);
  assert.equal(c.log.moves.length, 1);
  assert.equal(c.log.alerts, 0);
  assert.equal(c.control.pending, held(false), 'the page itself never writes the slot');
});
for (const [what, slot, captures = []] of [
  ['a shown answer', held(true)],
  ['a front with a lookup', held(false), [{ attemptId: 'a' }]],
  ['a practice front', held(false, 'a', 'other', { practice: true }, { mode: 'practice' })],
  ['a step ahead', held(false, 'a', 'other', { learnAhead: true }, { learnAhead: true })],
  ['a chosen session', held(false, 'a', 'other', {}, { session: { id: 's' } })],
  ['a card graded elsewhere', held(false, 'a', 'other', {}, { parent: 'older' })],
  ['a card with a new text', held(false, 'a', 'other', {}, { contentRevision: 'older' })],
  ['a front without its time', held(false, 'a', 'other', { savedAt: undefined })],
  ['a front saved in the future', held(false, 'a', 'other', { savedAt: now + 1 })],
  ['a front from a record yet to come', held(false, 'a', 'other', {}, { base: 1 })],
  [
    'a bare record',
    '{"v":1,"taskKey":"other","attempt":{"id":"a","taskKey":"other"},"revealed":false}',
  ],
])
  test(what + ' is never replaced, however often Study is pressed', async () => {
    const c = setup(),
      reasons = [];
    c.deps.unavailable = (why) => reasons.push(why);
    c.projection.captures = captures;
    c.control.pending = slot;
    c.finish();
    for (let i = 0; i < 3; i += 1) {
      c.press(c.action());
      await next();
      await next();
    }
    assert.deepEqual(reasons, ['card-begun', 'card-begun', 'card-begun']);
    assert.equal(c.log.reserve, 0);
    assert.equal(c.control.pending, slot);
    stayed(c);
  });
for (const [what, later] of [
  ['a new front', held(false, 'b')],
  ['its answer shown', held(true)],
  ['a front of a third card', held(false, 'c', 'third')],
  ['an emptied slot', null],
])
  test('a late reply never opens over ' + what, async () => {
    const c = setup();
    c.projection.captures = [];
    c.control.pending = held(false);
    await pressTwice(c);
    await next();
    assert.equal(c.log.reserve, 1);
    c.control.pending = later;
    c.finish();
    await next();
    await next();
    stayed(c);
    assert.equal(c.control.pending, later);
    assert.ok(c.log.alerts > 0);
  });
for (const [what, change] of [
  ['another front', (c) => (c.control.pending = held(false, 'b'))],
  [
    'the same front saved again',
    (c) => (c.control.pending = held(false, 'a', 'other', { savedAt: now - 1 })),
  ],
  ['a button drawn anew', (c) => (c.redraw = true)],
  ['a sheet opened again', (c) => (c.S.wordEntrySerial += 1)],
  ['a visit left and resumed', (c) => (c.S.navigationDepartures += 1)],
  ['a new way to the word', (c) => (c.S.stack = [...c.S.stack])],
  ['a wait of fifteen seconds', (c) => (c.late = 15000)],
])
  test('the learner is told again after ' + what, async () => {
    const c = setup(),
      reasons = [],
      clock = Date.now;
    c.deps.unavailable = (why) => reasons.push(why);
    c.control.pending = held(false);
    try {
      const start = clock();
      Date.now = () => start;
      c.press(c.action());
      await next();
      change(c);
      if (c.late) Date.now = () => start + c.late;
      if (c.redraw) {
        const drawn = { ...c.invoker };
        c.deps.sheet.contains = (el) => el === drawn;
        c.action()({ invoker: drawn, taskKey });
      } else c.press(c.action());
      await next();
    } finally {
      Date.now = clock;
    }
    assert.deepEqual(reasons, ['card-waiting', 'card-waiting']);
    assert.equal(c.log.reserve, 0);
    stayed(c);
  });
test('one word covers one press: the next front is named again', async () => {
  const c = setup();
  c.control.pending = held(false);
  c.control.mode = 'refuse';
  await pressTwice(c);
  c.finish();
  await next();
  await next();
  assert.equal(c.log.reserve, 1);
  const reasons = [];
  c.deps.unavailable = (why) => reasons.push(why);
  c.press(c.action());
  await next();
  assert.deepEqual(reasons, ['card-waiting']);
  assert.equal(c.log.reserve, 1);
  stayed(c);
});
test('a lookup made on the waiting front while the reply is on its way keeps that front', async () => {
  const c = setup();
  c.projection.captures = [];
  c.control.pending = held(false);
  await pressTwice(c);
  await next();
  c.projection.captures.push({ attemptId: 'a' });
  c.finish();
  await next();
  await next();
  stayed(c);
  assert.equal(c.control.pending, held(false));
});
test('a new Keep cannot take over a request or its Back even at the exact same word and position', async () => {
  const c = setup();
  // An earlier Keep from the other occurrence, intentionally recontextualized.
  Object.assign(c.row, { ts: now, from: { passage: article.id, index: 165 } });
  const act = c.action();
  assert.equal(typeof act, 'function');
  c.press(act);
  c.finish();
  await next();
  await next();
  const { pinnedStudy } = c.log.moves[0];
  const [home] = c.S.navigationReturns;
  const active = () => [pinnedStudy.isCurrent(c.adapter), home.pinnedReturn()];
  c.S.taken = [structuredClone(c.row)];
  assert.deepEqual(active(), [true, true]);
  for (const replacement of [
    { ...c.row, ts: now + 1 },
    { ...c.row, from: { passage: article.id, index: 245 } },
    { ...c.row, from: null },
    { ...c.row, sourceContextRef: 'teacher-context:' + 'a'.repeat(64) },
    { ...c.row, by: 'sensei' },
  ]) {
    c.S.taken = [replacement];
    assert.deepEqual(active(), [false, false]);
  }
  assert.deepEqual(c.projection.introductions, {});
  assert.deepEqual(c.projection.reviews, []);
});
test('a consistent contextual sense keeps a core answer unnumbered', async () => {
  const c = setup();
  c.deps.node.sense = { seq: '1234567', k: 0 };
  c.press(c.action());
  c.finish();
  await next();
  await next();
  const { pinnedStudy } = c.log.moves[0];
  assert.equal(pinnedStudy.entrySeq, null);
  assert.equal(pinnedStudy.taskKey, taskKey);
  assert.equal(pinnedStudy.reading, reading);
  assert.equal(pinnedStudy.isCurrent(c.adapter), true);
  c.deps.node.sense.k = 1;
  assert.equal(pinnedStudy.isCurrent(c.adapter), false);
  assert.equal(c.S.navigationReturns[0].pinnedReturn(), false);
});
test('an opened visit ends when another card takes the slot, and survives its own card in it', async () => {
  const c = setup();
  c.projection.captures = [];
  c.control.pending = held(false);
  await pressTwice(c);
  c.finish();
  await next();
  await next();
  const { pinnedStudy } = c.log.moves[0];
  assert.equal(pinnedStudy.isCurrent(c.adapter), true);
  c.control.pending = held(false, 'b');
  assert.equal(pinnedStudy.isCurrent(c.adapter), false);
  c.control.pending = held(false, 'mine', taskKey);
  assert.equal(pinnedStudy.isCurrent(c.adapter), true);
});
test('a newly paired Reader can explicitly request exactly its pinned word without opening a different task', async () => {
  const c = setup(),
    act = c.action();
  assert.equal(typeof act, 'function', 'missing first-visit Study affordance');
  assert.equal(c.log.reserve, 0);
  stayed(c);
  c.press(act);
  c.press(act);
  await next();
  assert.equal(c.log.reserve, 1);
  stayed(c);
  c.finish();
  await next();
  await next();
  assert.equal(c.log.refresh, 1);
  assert.equal(c.log.moves.length, 1);
  assert.equal(c.log.departs, 1);
  assert.equal(c.log.moves[0].pinnedStudy.isCurrent(c.adapter), true);
  assert.equal(c.log.alerts, 0);
  assert.equal(c.projection.reviews.length, 0);
  assert.deepEqual(c.projection.attempts, {});
});
test('an already admitted task stays synchronous and never reserves', () => {
  const c = setup();
  c.grant();
  c.press(c.action());
  assert.equal(c.log.moves.length, 1);
  assert.equal(c.log.reserve, 0);
});
for (const [why, change] of Object.entries({
  offline: (c) => (c.control.online = false),
  unpaired: (c) => (c.control.paired = false),
  owner: (c) => (c.control.ok = false),
  disabled: (c) => (c.platform.canRequestNewCards = () => false),
  unbound: (c) => (c.deps.currentAdapter = () => null),
  unknown: (c) => (c.adapter.catalog = []),
  ambiguous: (c) => c.adapter.catalog.push({ ...c.entry }),
  unkept: (c) => (c.S.taken = []),
  source: (c) => (c.row.ctx.i = 165),
  malformedSource: (c) => (c.row.from = { passage: article.id, index: -1 }),
  malformedSave: (c) => (c.row.ts = NaN),
  malformedScope: (c) => (c.row.ctx.scope = 'another'),
  malformedSense: (c) => (c.deps.node.sense = { seq: '1234567', k: -1 }),
  conflictingEntry: (c) => {
    c.deps.node.sense = { seq: '1234567', k: 0 };
    c.deps.node.seq = '1234568';
  },
  conflictingSense: (c) => {
    c.deps.node.sense = { seq: '1234567', k: 0 };
    c.row.sense = { seq: '1234567', k: 1 };
  },
  reading: (c) => (c.entry.reading = 'べつ'),
  alias: (c) => (c.deps.taskKey = 'else'),
  excluded: (c) => (c.intent.excludedTaskKeys = [taskKey]),
  unpin: (c) => (c.intent.pinnedTaskKeys = []),
  introduced: (c) => (c.projection.introductions[taskKey] = {}),
  known: (c) => (c.task.known = true),
  suspended: (c) => (c.task.suspended = true),
  revision: (c) => (c.task.contentRevision = 'f'.repeat(64)),
  topic: (c) => (c.projection.settings.topicsOff.n1 = ['n1']),
  budget: (c) => (c.allowance.limit = 0),
  alreadyAllocated: (c) => (c.projection.permitGrants = [{ count: 20, startsAt, endsAt }]),
  permitButMissing: (c) =>
    (c.projection.permits.p = { install: installation, startsAt, endsAt, usedBy: null }),
}))
  test('no speculative reservation for ' + why, async () => {
    const c = setup();
    change(c);
    const before = structuredClone(c.projection.introductions);
    const act = c.action();
    c.press(act);
    c.finish();
    await next();
    stayed(c, before);
    assert.equal(c.log.reserve, 0);
  });
for (const mode of [
  'empty',
  'wrong-queue',
  'one-queue',
  'duplicate',
  'refuse',
  'error',
  'unknown',
  'refresh-error',
])
  test('no fallback on ' + mode, async () => {
    const c = setup();
    c.control.mode = mode;
    const act = c.action();
    assert.equal(typeof act, 'function');
    c.press(act);
    c.finish();
    await next();
    await next();
    assert.equal(c.log.reserve, 1);
    stayed(c);
    assert.ok(c.log.alerts > 0, 'must give unavailable feedback');
  });
for (const [reason, mutate] of Object.entries({
  owner: (c) => (c.control.ok = false),
  adapter: (c) => (c.deps.currentAdapter = () => ({})),
  lease: (c) => c.S.wordEntrySerial++,
  stack: (c) => (c.S.stack = c.S.stack.slice()),
  unpin: (c) => (c.intent.pinnedTaskKeys = []),
  text: (c) => (c.p.tokens[240].s = '変'),
  offline: (c) => (c.control.online = false),
  pending: (c) => (c.control.pending = '{"practice":false,"taskKey":"other"}'),
  lost: (c) => (c.invoker.isConnected = false),
  reading: (c) => (c.entry.reading = 'べつ'),
}))
  test('reject late ' + reason, async () => {
    const c = setup();
    const act = c.action();
    assert.equal(typeof act, 'function');
    c.press(act);
    await next();
    assert.equal(c.log.reserve, 1);
    mutate(c);
    c.finish();
    await next();
    await next();
    stayed(c);
  });
test('busy scored slot stays intact with zero reservations', async () => {
  const c = setup(),
    act = c.action();
  assert.equal(typeof act, 'function');
  const held = JSON.stringify({
    v: 1,
    taskKey: 'other',
    practice: false,
    attempt: { id: 'legacy', mode: 'scored' },
  });
  c.control.pending = held;
  c.press(act);
  c.finish();
  await next();
  stayed(c);
  assert.equal(c.log.reserve, 0);
  assert.equal(c.control.pending, held);
  assert.ok(c.log.alerts > 0);
});

// Same unintroduced word as the stock catalog. No topic tag is a valid group for this task.
function realVisit(label = 'Study') {
  const c = setup();
  c.task.group = null;
  c.task.lexicalKey = 'lexeme:' + noteGuid;
  c.invoker.id = 'word-study-pinned';
  c.invoker.textContent = label;
  const attrs = new Map();
  Object.assign(c.invoker, {
    setAttribute(k, v) {
      attrs.set(k, String(v));
    },
    removeAttribute(k) {
      attrs.delete(k);
    },
    getAttribute: (k) => attrs.get(k) ?? null,
  });
  c.invoker.ownerDocument.getElementById = (id) => (id === c.invoker.id ? c.invoker : null);
  return c;
}
function owns(c) {
  const guard = c.invoker.bunkiPinnedVisit;
  return typeof guard === 'function' && Object.isFrozen(guard) && guard(c.deps.node) === true;
}
function marker(c) {
  const prop = Object.getOwnPropertyDescriptor(c.invoker, 'bunkiPinnedVisit');
  assert.ok(prop);
  assert.equal(prop.enumerable, false);
  assert.equal(prop.writable, false);
  assert.equal(owns(c), true);
  assert.equal(prop.value({ ...c.deps.node }), false);
  assert.equal(c.invoker.getAttribute('aria-busy'), 'true');
  return prop.value;
}
for (const label of ['Study', '学習する'])
  test(
    'pending pin holds only the exact connected invoker while both empty and newly admitted queues are refreshed, ' +
      label,
    async () => {
      const c = realVisit(label),
        act = c.action();
      assert.equal(typeof act, 'function');
      assert.equal(owns(c), false);
      assert.equal(c.log.reserve, 0);
      assert.equal(c.invoker.textContent, label);
      c.press(act);
      await next();
      const guard = marker(c);
      assert.match(c.invoker.textContent, /…/);
      assert.ok(c.invoker.textContent.includes(label));
      assert.equal(c.log.reserve, 1);
      c.grant(); // the store refresh and journal notification can precede the request's own resolution
      assert.equal(guard(c.deps.node), true);
      c.press(act);
      await next();
      stayed(c);
      assert.equal(c.log.reserve, 1);
      c.finish();
      await next();
      await next();
      assert.equal(c.log.moves.length, 1);
      assert.equal(c.log.departs, 1);
      assert.equal(owns(c), false);
      assert.equal(guard(c.deps.node), false);
      assert.equal(c.log.alerts, 0);
      assert.equal(c.invoker.textContent, label);
      assert.notEqual(c.invoker.getAttribute('aria-busy'), 'true');
      assert.deepEqual(c.projection.reviews, []);
      assert.deepEqual(c.projection.introductions, {});
    },
  );
for (const [reason, mutate] of Object.entries({
  stale: (c) => (c.control.ok = false),
  moved: (c) => (c.S.stack = c.S.stack.slice()),
  visit: (c) => c.S.wordEntrySerial++,
  departed: (c) => c.S.navigationDepartures++,
  detached: (c) => (c.invoker.isConnected = false),
  source: (c) => (c.row.ctx.i = 165),
  newKeep: (c) => (c.S.taken = [{ ...c.row, ts: now + 1 }]),
  newSource: (c) => (c.row.from = { passage: article.id, index: 165 }),
  owner: (c) => (c.deps.currentAdapter = () => null),
  foreign: (c) => (c.backend.installation = 'test-foreign'),
  revoked: (c) => (c.intent.pinnedTaskKeys = []),
  closed: (c) => (c.S.stack = []),
  hidden: (c) => (c.S.view = 'search'),
}))
  test('pending refresh guard releases on ' + reason, async () => {
    const c = realVisit();
    const act = c.action();
    assert.equal(typeof act, 'function');
    c.press(act);
    await next();
    const guard = marker(c);
    mutate(c);
    assert.equal(guard(c.deps.node), false);
    c.finish();
    await next();
    await next();
    assert.equal(c.log.moves.length, 0);
    assert.equal(c.log.departs, 0);
    assert.equal(c.log.reserve, 1);
    assert.deepEqual(c.projection.reviews, []);
    assert.deepEqual(c.projection.introductions, {});
  });
test('blocked reservation clears label and guard, gives feedback and can retry intentionally', async () => {
  const c = realVisit('学習する');
  const act = c.action();
  c.control.mode = 'refuse';
  assert.equal(typeof act, 'function');
  c.press(act);
  await next();
  const prior = marker(c);
  c.finish();
  await next();
  await next();
  stayed(c);
  assert.equal(prior(c.deps.node), false);
  assert.equal(owns(c), false);
  assert.notEqual(c.invoker.getAttribute('aria-busy'), 'true');
  assert.equal(c.invoker.disabled, false);
  assert.equal(c.invoker.textContent, '学習する');
  assert.ok(c.log.alerts > 0);
  c.control.mode = 'good';
  c.press(act);
  await next();
  await next();
  assert.equal(c.log.reserve, 2);
  assert.equal(c.log.moves.length, 1);
  assert.equal(c.log.departs, 1);
});
test('same owner and source must survive the separate backend refresh too', async () => {
  const c = realVisit();
  let release;
  const block = new Promise((r) => (release = r));
  c.backend.refresh = async () => {
    c.grant();
    await block;
  };
  const act = c.action();
  assert.equal(typeof act, 'function');
  c.press(act);
  c.finish();
  await next();
  const guard = marker(c);
  assert.equal(c.control.eligible, true);
  c.press(act);
  await next();
  stayed(c);
  c.control.ok = false;
  release();
  await next();
  await next();
  stayed(c);
  assert.equal(guard(c.deps.node), false);
});
for (const [name, change] of Object.entries({
  wrongLearner: (c) => (c.backend.learner = 'test-other'),
  blockedWindow: (c) => (c.allowance.endsAt = now),
  wrongDay: (c) => (c.allowance.startsAt = now + 1),
  otherPlatform: (c) => (c.platform.storageKind = 'local'),
  wrongFlag: (c) => (c.platform.isOnline = () => 1),
  noRefresh: (c) => (c.backend.refresh = undefined),
  oversized: (c) => (c.allowance.limit = 201),
  incomplete: (c) => (c.projection.permitGrants = [{ count: '1', startsAt, endsAt }]),
  sibling: (c) => {
    c.projection.tasks.other = { taskKey: 'other', lexicalKey: c.task.lexicalKey };
    c.projection.reviews.push({ at: now, taskKey: 'other' });
  },
  half: (c) => (c.backend.queue = ({ module } = {}) => (module ? [c.entry] : [])),
  incompleteIntent: (c) => (c.intent.taskStates[taskKey].state = 'ignored'),
  unavailableStorage: (c) =>
    (c.invoker.ownerDocument.defaultView.localStorage.getItem = () => {
      throw Error('denied');
    }),
}))
  test('additional request refusal ' + name, async () => {
    const c = realVisit();
    change(c);
    const act = c.action();
    c.press(act);
    c.finish();
    await next();
    await next();
    assert.equal(c.log.reserve, 0);
    assert.equal(c.log.moves.length, 0);
    assert.equal(c.log.departs, 0);
    assert.equal(owns(c), false);
  });
test('wrong event task cannot authorize an otherwise admitted reservation', async () => {
  const c = realVisit(),
    act = c.action();
  assert.equal(typeof act, 'function');
  act({ invoker: c.invoker, taskKey: 'other' });
  await next();
  assert.equal(c.log.reserve, 0);
  stayed(c);
});
test('missing server permission after settled sync never opens a card', async () => {
  const c = realVisit();
  c.backend.refresh = async () => {
    c.control.eligible = true;
  };
  const act = c.action();
  assert.equal(typeof act, 'function');
  c.press(act);
  c.finish();
  await next();
  await next();
  assert.equal(c.log.reserve, 1);
  stayed(c);
  assert.ok(c.log.alerts > 0);
});
test('request completion is not permission to ignore an ungraded attempt before the transition callback', async () => {
  const c = realVisit();
  let handoff;
  c.deps.openDeck = (id, { pinnedStudy }) => {
    handoff = () => pinnedStudy.depart(id);
  };
  const act = c.action();
  assert.equal(typeof act, 'function');
  c.press(act);
  c.finish();
  await next();
  await next();
  assert.equal(typeof handoff, 'function');
  c.control.pending = 'held';
  assert.equal(handoff(), false);
  assert.equal(c.log.departs, 0);
  assert.equal(c.control.pending, 'held');
  assert.deepEqual(c.projection.reviews, []);
});

// Coalesce the two synchronous refreshes from a familiarity tap without swallowing the tap.
function activeVisit() {
  const c = realVisit(),
    events = new Set();
  c.log.settled = 0;
  c.deps.sheet.addEventListener = (kind, fn) => {
    if (kind === 'click') events.add(fn);
  };
  c.deps.sheet.removeEventListener = (kind, fn) => {
    if (kind === 'click') events.delete(fn);
  };
  c.deps.settled = () => {
    assert.equal(owns(c), false);
    c.log.settled++;
  };
  const other = {
    dataset: { familiarityTap: 'unsure' },
    closest: (s) => (s.includes('button') || s.includes('familiarity') ? other : null),
  };
  c.invoker.contains = (n) => n === c.invoker;
  c.tapElsewhere = () => {
    for (const fn of [...events]) fn({ type: 'click', target: other });
  };
  c.events = events;
  return c;
}
test('Not sure can cancel Study and both synchronous paints wait for one settled refresh', async () => {
  const c = activeVisit();
  c.press(c.action());
  await next();
  const guard = marker(c);
  assert.ok(c.events.size > 0);
  c.tapElsewhere();
  for (let i = 0; i < 2; i++) assert.equal(guard(c.deps.node), true);
  await next();
  assert.equal(guard(c.deps.node), false);
  assert.equal(c.log.settled, 1);
  assert.equal(c.events.size, 0);
  stayed(c);
  c.finish();
  await next();
  await next();
  stayed(c);
  assert.equal(c.log.alerts, 0);
  assert.equal(c.log.settled, 1);
  assert.equal(c.log.refresh, 0);
});
for (const mode of [
  'refuse',
  'error',
  'unknown',
  'empty',
  'wrong-queue',
  'refresh-error',
  'offline',
])
  test('settled ' + mode + ' repaints the live word once and reports a reason', async () => {
    const c = activeVisit();
    c.control.mode = mode;
    c.press(c.action());
    await next();
    marker(c);
    if (mode === 'offline') c.control.online = false;
    c.finish();
    await next();
    await next();
    stayed(c);
    assert.equal(owns(c), false);
    assert.equal(c.log.settled, 1);
    assert.equal(c.log.alerts, 1);
    assert.equal(c.events.size, 0);
  });
test('sheet close and reopen detaches the pending invoker without drawing or launching over the new visit', async () => {
  const c = activeVisit();
  c.press(c.action());
  await next();
  marker(c);
  c.S.stack = [];
  c.invoker.isConnected = false;
  c.S.wordEntrySerial++;
  c.S.stack = [{ ...c.deps.node }];
  c.finish();
  await next();
  await next();
  stayed(c);
  assert.equal(c.log.settled, 0);
  assert.equal(c.log.alerts, 0);
  assert.equal(c.events.size, 0);
});
test('deferred openDeck keeps one live lease until the real room transition, restores on a single departure', async () => {
  const c = activeVisit();
  let transition;
  c.deps.openDeck = (id, { pinnedStudy }) => {
    c.log.moves.push(id);
    transition = () => pinnedStudy.depart(id);
  };
  const act = c.action();
  c.press(act);
  await next();
  const guard = marker(c);
  c.finish();
  await next();
  await next();
  assert.equal(c.log.moves.length, 1);
  assert.equal(guard(c.deps.node), true);
  c.press(act);
  await next();
  assert.equal(c.log.reserve, 1);
  assert.equal(c.log.moves.length, 1);
  assert.equal(transition(), true);
  assert.equal(c.log.departs, 1);
  assert.equal(guard(c.deps.node), false);
  assert.equal(c.events.size, 0);
  assert.equal(c.log.settled, 0, 'successful departure itself renders and Back restores the page');
});
for (const where of ['request', 'refresh', 'transition'])
  test('one 8s deadline covers ' + where + ' and late success cannot navigate', async () => {
    const c = activeVisit(),
      orig = globalThis.setTimeout,
      clear = globalThis.clearTimeout;
    const timers = new Map();
    let delayed, release;
    const block = new Promise((resolve) => (release = resolve));
    if (where === 'refresh')
      c.backend.refresh = async () => {
        await block;
        c.grant();
      };
    if (where === 'transition')
      c.deps.openDeck = (id, { pinnedStudy }) => {
        delayed = () => pinnedStudy.depart(id);
      };
    let timer;
    try {
      globalThis.setTimeout = (fn, ms) => {
        const token = { unref() {} };
        timers.set(token, { fn, ms });
        return token;
      };
      globalThis.clearTimeout = (id) => timers.delete(id);
      const act = c.action();
      assert.equal(typeof act, 'function');
      c.press(act);
      if (where !== 'request') c.finish();
      for (let i = 0; i < 15; i++) await Promise.resolve();
      assert.equal(timers.size, 1);
      [timer] = timers.values();
      assert.equal(timer.ms, 8000);
      if (where === 'transition') assert.equal(typeof delayed, 'function');
      marker(c);
      timers.clear();
      timer.fn();
      for (let i = 0; i < 15; i++) await Promise.resolve();
    } finally {
      globalThis.setTimeout = orig;
      globalThis.clearTimeout = clear;
    }
    assert.equal(c.log.reserve, 1);
    assert.equal(c.log.alerts, 1);
    assert.equal(c.log.settled, 1);
    assert.equal(c.events.size, 0);
    assert.equal(owns(c), false);
    stayed(c);
    release();
    c.finish();
    await next();
    await next();
    if (delayed) assert.equal(delayed(), false);
    stayed(c);
    assert.equal(c.log.alerts, 1);
    assert.equal(c.log.settled, 1);
  });

// Judge negative controls. Never remove an existing introduction just to make the guard pass.
for (const [fault, inject] of Object.entries({
  missing: (map) => delete map[taskKey],
  altered: (map) => (map[taskKey].at = 1),
  extra: (map) => (map.other = {}),
}))
  test('the seeded introduction witness rejects ' + fault, () => {
    const c = setup();
    c.projection.introductions[taskKey] = {};
    const before = structuredClone(c.projection.introductions);
    stayed(c, before);
    inject(c.projection.introductions);
    assert.throws(() => stayed(c, before), assert.AssertionError);
  });
