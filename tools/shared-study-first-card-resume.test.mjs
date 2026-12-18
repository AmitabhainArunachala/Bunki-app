import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { setTimeout } from 'node:timers';
import { URL } from 'node:url';
import vm from 'node:vm';

import {
  decodeSharedContent,
  SHARED_DECKS,
} from '../prototypes/corridor/shared-study-content.mjs';
import {
  createBunkiStudyAdapter,
  createBunkiAttempt,
} from '../prototypes/corridor/study-engine-adapter.mjs';
import { startWhenReady } from '../prototypes/corridor/shared-study-presentation.mjs';
import {
  createMemoryAdapter,
  dayBounds,
  payloadHash,
} from '../prototypes/corridor/vendor/shared-study-engine/client/engine.mjs';
import { corridorDeclarations } from './corridor-declarations.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

const root = new URL('../prototypes/corridor/', import.meta.url);
const readJson = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const binding = readJson('data/shared-study-content.json');
const pin = readJson('vendor/shared-study-engine/client/vendor/fsrs-pin.json');
const decks = Object.fromEntries(SHARED_DECKS.map((id) => [id, readJson(`decks/${id}/deck.json`)]));
const content = decodeSharedContent(binding, decks, pin);

const selected = [
  ...content.catalog.filter((e) => e.module === 'n2').slice(0, 2),
  ...content.catalog.filter((e) => e.module === 'n1').slice(0, 2),
  ...content.catalog.filter((e) => e.module === 'grammar').slice(0, 1),
];
const keys = new Set(selected.map((e) => e.taskKey));
const guids = new Set(selected.map((e) => e.noteGuid));
const passages = new Set(selected.map((e) => e.passageId));
const small = {
  pin,
  catalog: selected,
  registry: {
    tasks: content.registry.tasks.filter((e) => keys.has(e.taskKey)),
    notes: content.registry.notes.filter((e) => guids.has(e.noteGuid)),
    passages: content.registry.passages.filter((e) => passages.has(e.passageId)),
  },
};

function makeStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    key: (i) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
}

function permitGrant(learner, installation, at, count = 5, seq = 1) {
  const event = {
    v: 4,
    id: `@server:${seq}`,
    learner,
    install: '@server',
    dseq: seq,
    base: seq - 1,
    ts: at,
    epoch: 0,
    policy: 'nsrs-policy-v1',
    type: 'permit-grant',
    data: {
      install: installation,
      permitIds: Array.from({ length: count }, (_, i) => `permit-${seq}-${i}`),
      ...dayBounds(at, 'Asia/Tokyo'),
    },
  };
  return { seq, rt: at, authority: 'server', event, bodyHash: payloadHash(event) };
}

async function createPairedHarness(initialNow = Date.parse('2026-12-17T03:00:00Z')) {
  let currentNow = initialNow;
  let seq = 0;
  const now = () => currentNow;
  const uuid = () => `uuid-${++seq}`;
  const identity = { environment: 'test-first-card', learner: 'test-learner-1', installation: 'test-install-a', mode: 'fresh' };
  const storage = createMemoryAdapter();
  const intentStorage = makeStorage();
  const events = [permitGrant(identity.learner, identity.installation, initialNow, 5, 1)];
  const adapter = await createBunkiStudyAdapter({
    content: small,
    storage,
    identity,
    now,
    uuid,
    intentStorage,
    isPaired: true,
    online: () => true,
    initialize: async ({ store }) => store.reconcile({ events, head: events.length }),
  });
  const pregradeKey = `bunki-shared-study:appearance:nihongo.pregrade-attempt.v1:${identity.learner}:${identity.installation}`;
  return {
    adapter,
    intentStorage,
    pregradeKey,
    advanceNow: (ms) => {
      currentNow += ms;
    },
    getNow: now,
  };
}

function makeFakeTodayButton(rowsByDeck, openCalls, chooseCalls) {
  class FakeEl {
    constructor(tag, className = '', text = '') {
      this.tagName = tag.toUpperCase();
      this.className = className;
      this.textContent = text;
      this.children = [];
      this.dataset = {};
      this.isConnected = true;
      this.listeners = new Map();
    }

    append(...nodes) {
      this.children.push(...nodes);
    }

    insertBefore(node, ref) {
      const i = this.children.indexOf(ref);
      if (i >= 0) this.children.splice(i, 0, node);
      else this.children.push(node);
    }

    get lastChild() {
      return this.children.at(-1) ?? null;
    }

    addEventListener(type, fn) {
      this.listeners.set(type, fn);
    }

    click() {
      this.listeners.get('click')?.();
    }
  }
  const source = corridorDeclarations('modules/study-host.mjs', ['nextDeckSitting', 'todayDeckDoor']);
  const ctx = {
    DOJO_DECKS: [
      { id: 'n2', ja: 'N2', en: 'N2' },
      { id: 'n1', ja: 'N1', en: 'N1' },
    ],
    el: (tag, cls, text) => new FakeEl(tag, cls, text),
    tx: (_ja, en) => en,
    openDeck: (id, opts) => openCalls.push({ id, opts }),
    sharedStudyActive: () => true,
    window: { __CORRIDOR_STANDALONE__: false },
    localStorage: makeStorage(),
  };
  vm.runInNewContext(source, ctx);
  const button = ctx.todayDeckDoor(
    async () => ({ summary: async (id) => rowsByDeck[id] }),
    () => chooseCalls.push(true),
  );
  return button;
}

test('brand-new paired learner with a revealed first card resumes in one tap with zero credit', async () => {
  const { adapter, intentStorage, pregradeKey, getNow } = await createPairedHarness();
  const n2Entry = selected.find((e) => e.module === 'n2');
  const attempt = adapter.begin(n2Entry.taskKey);
  intentStorage.setItem(
    pregradeKey,
    JSON.stringify({
      v: 1,
      taskKey: n2Entry.taskKey,
      attempt,
      revealed: true,
      thinkMs: 1200,
      practice: false,
      learnAhead: false,
      savedAt: getNow(),
    }),
  );

  const n2 = await adapter.summary('n2');
  const n1 = await adapter.summary('n1');
  const grammar = await adapter.summary('shared-grammar');
  assert.equal(n2.lastReviewedAt, 0);
  assert.equal(n2.pendingAttemptAt, getNow());
  assert.equal(n1.pendingAttemptAt, 0);
  assert.equal(grammar.pendingAttemptAt, 0);
  // Zero review credit was written.
  assert.equal(adapter.backend.readProjection().reviews.length, 0);

  const openCalls = [];
  const chooseCalls = [];
  const button = makeFakeTodayButton({ n2, n1, 'shared-grammar': grammar }, openCalls, chooseCalls);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(button.dataset.stageDeck, 'n2');
  button.click();
  assert.equal(JSON.stringify(openCalls), JSON.stringify([{ id: 'n2', opts: { autoStart: 'resume' } }]));
  assert.equal(chooseCalls.length, 0);
});

test('Learn uses the same paired receipt for a first revealed vocabulary or grammar card across level changes', async () => {
  const source = corridorDeclarations('modules/study-host.mjs', ['nextDeckSitting', 'levelSitting', 'deckSittingButton']);
  for (const [module, id] of [['n2', 'n2'], ['grammar', 'shared-grammar']]) {
    const { adapter, intentStorage, pregradeKey, getNow } = await createPairedHarness();
    const entry = selected.find(e => e.module === module);
    const saved = JSON.stringify({ v: 1, taskKey: entry.taskKey, attempt: adapter.begin(entry.taskKey),
      revealed: true, thinkMs: 1200, practice: false, learnAhead: false, savedAt: getNow() });
    intentStorage.setItem(pregradeKey, saved);
    const before = JSON.stringify(adapter.backend.readProjection());
    const rows = await Promise.all(['n2','n1','shared-grammar'].map(async key => [key,key,await adapter.summary(key)]));
    const receipt = rows.find(row => row[0] === id)[2];
    assert.equal(receipt.authority, 'shared-v4');
    assert.equal(receipt.pendingAttemptAt, getNow());
    assert.equal(receipt.lastReviewedAt, 0);
    for (const level of ['', 'N5', 'N1']) {
      const opened = [];
      const ctx = {
        sharedStudyActive: () => true, tx: (_ja, en) => en, openDeck: (key, options) => opened.push([key, options]),
        el: (_tag, _cls, textContent) => ({ dataset: {}, textContent, append(child) { this.label = child.textContent; },
          addEventListener(type, listener) { this[type] = listener; } }),
      };
      vm.runInNewContext(source, ctx);
      const selectedRow = ctx.levelSitting(rows, level);
      assert.equal(selectedRow[0], id);
      const button = ctx.deckSittingButton(selectedRow, level);
      assert.match(button.label, /Resume/u);
      assert.equal(opened.length, 0);
      button.click();
      const options = { autoStart:'resume', ...(level ? { freshLevel: level } : {}) };
      assert.deepEqual(JSON.parse(JSON.stringify(opened)), [[id, options]]);
    }
    assert.equal(intentStorage.getItem(pregradeKey), saved);
    assert.equal(JSON.stringify(adapter.backend.readProjection()), before);
  }
});

test('learner who undid their sole review still resumes a revealed card in one tap', async () => {
  const { adapter, intentStorage, pregradeKey, advanceNow, getNow } = await createPairedHarness();
  const n2Entry = selected.find((e) => e.module === 'n2');
  const first = createBunkiAttempt(adapter, n2Entry.taskKey);
  first.reveal(900);
  await first.grade(3);
  const proj = adapter.backend.readProjection();
  const task = proj.tasks[n2Entry.taskKey];
  const effect = proj.effects[task.head];
  advanceNow(1000);
  await adapter.submit(adapter.backend.command('undo', { taskKey: task.taskKey, parent: task.head, target: effect.root }));
  assert.equal((await adapter.summary('n2')).lastReviewedAt, 0);

  advanceNow(1000);
  const nextEntry = adapter.backend.queue({ module: 'n2' })[0];
  const attempt = adapter.begin(nextEntry.taskKey);
  intentStorage.setItem(
    pregradeKey,
    JSON.stringify({
      v: 1,
      taskKey: nextEntry.taskKey,
      attempt,
      revealed: true,
      thinkMs: 400,
      practice: false,
      learnAhead: false,
      savedAt: getNow(),
    }),
  );
  const sum = await adapter.summary('n2');
  assert.equal(sum.lastReviewedAt, 0);
  assert.equal(sum.pendingAttemptAt, getNow());
});

test('a revealed pending card in another deck takes priority over ordinary due work', async () => {
  const { adapter, intentStorage, pregradeKey, advanceNow, getNow } = await createPairedHarness();
  const n1Entry = selected.find((e) => e.module === 'n1');
  const first = createBunkiAttempt(adapter, n1Entry.taskKey);
  first.reveal(500);
  await first.grade(1); // Again -> becomes due again shortly
  advanceNow(20 * 60 * 1000);

  const n2Entry = selected.find((e) => e.module === 'n2');
  const n2Attempt = adapter.begin(n2Entry.taskKey);
  intentStorage.setItem(
    pregradeKey,
    JSON.stringify({
      v: 1,
      taskKey: n2Entry.taskKey,
      attempt: n2Attempt,
      revealed: true,
      thinkMs: 700,
      practice: false,
      learnAhead: false,
      savedAt: getNow(),
    }),
  );

  const n1 = await adapter.summary('n1');
  const n2 = await adapter.summary('n2');
  const grammar = await adapter.summary('shared-grammar');
  assert.ok(n1.lastReviewedAt > 0);
  assert.equal(n2.lastReviewedAt, 0);
  assert.equal(n2.pendingAttemptAt, getNow());

  const openCalls = [];
  const chooseCalls = [];
  const button = makeFakeTodayButton({ n2, n1, 'shared-grammar': grammar }, openCalls, chooseCalls);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(button.dataset.stageDeck, 'n2');
  button.click();
  assert.equal(JSON.stringify(openCalls), JSON.stringify([{ id: 'n2', opts: { autoStart: 'resume' } }]));
});

test('unrevealed, practice, future-timestamp, or impossible-base pending slots are rejected', async () => {
  const { adapter, intentStorage, pregradeKey, getNow } = await createPairedHarness();
  const n2Entry = selected.find((e) => e.module === 'n2');
  const attempt = adapter.begin(n2Entry.taskKey);
  const basePayload = {
    v: 1,
    taskKey: n2Entry.taskKey,
    attempt,
    revealed: true,
    thinkMs: 600,
    practice: false,
    learnAhead: false,
    savedAt: getNow(),
  };

  const invalidVariants = [
    ['untouched unrevealed front', { ...basePayload, revealed: false, thinkMs: null }],
    ['practice attempt', { ...basePayload, practice: true }],
    ['future savedAt', { ...basePayload, savedAt: getNow() + 60_000 }],
    ['impossible base > appliedSeq', { ...basePayload, attempt: { ...attempt, base: 999_999 } }],
    ['negative thinkMs', { ...basePayload, thinkMs: -5 }],
  ];
  for (const [label, payload] of invalidVariants) {
    intentStorage.setItem(pregradeKey, JSON.stringify(payload));
    const sum = await adapter.summary('n2');
    assert.equal(sum.pendingAttemptAt, 0, `Expected pendingAttemptAt=0 for ${label}`);
  }
});

test('midnight rollover rejects first-ever unintroduced card at 00:01 while preserving due card <=5m with valid reviewContext', async () => {
  // 2026-12-17 23:59:00 Asia/Tokyo = 2026-12-17T14:59:00.000Z
  const beforeMidnight = Date.parse('2026-12-17T14:59:00.000Z');
  const { adapter, intentStorage, pregradeKey, advanceNow, getNow } = await createPairedHarness(beforeMidnight);
  const n2Entry = selected.find((e) => e.module === 'n2');
  const firstEverAttempt = adapter.begin(n2Entry.taskKey);
  const prevDay = adapter.dayAllowance(getNow());
  intentStorage.setItem(
    pregradeKey,
    JSON.stringify({
      v: 1,
      taskKey: n2Entry.taskKey,
      attempt: firstEverAttempt,
      revealed: true,
      thinkMs: 800,
      practice: false,
      learnAhead: false,
      savedAt: getNow(),
      reviewContext: {
        learner: adapter.identity.learner,
        installation: adapter.identity.installation,
        timezone: prevDay.timezone,
        day: prevDay.day,
      },
    }),
  );
  // Same day (23:59 JST): valid!
  assert.equal((await adapter.summary('n2')).pendingAttemptAt, beforeMidnight);
  // Advance 2 minutes across Asia/Tokyo midnight to 00:01 JST: brand-new unintroduced card MUST NOT carry!
  advanceNow(2 * 60 * 1000);
  assert.equal(
    (await adapter.summary('n2')).pendingAttemptAt,
    0,
    'unintroduced first-ever card saved at 23:59 must be rejected after learner midnight (matching Study app.mjs:1310)',
  );

  // Now verify an already-introduced DUE card saved at 23:59 JST DOES carry at 00:01 JST (<= 5 min),
  // and expires after 5 minutes (00:04:01 JST) or with mismatched reviewContext.
  const startDay2 = Date.parse('2026-12-18T14:00:00.000Z'); // 23:00 JST
  const dueHarness = await createPairedHarness(startDay2);
  const dueEntry = selected.find((e) => e.module === 'n2');
  const graded = createBunkiAttempt(dueHarness.adapter, dueEntry.taskKey);
  graded.reveal(500);
  await graded.grade(1); // Again -> becomes due again in ~1 min
  dueHarness.advanceNow(59 * 60 * 1000); // 23:59 JST — now introduced & due!
  const dueSavedAt = dueHarness.getNow();
  const dueDay = dueHarness.adapter.dayAllowance(dueSavedAt);
  const dueAttempt = dueHarness.adapter.begin(dueEntry.taskKey);
  const dueRecord = {
    v: 1,
    taskKey: dueEntry.taskKey,
    attempt: dueAttempt,
    revealed: true,
    thinkMs: 450,
    practice: false,
    learnAhead: false,
    savedAt: dueSavedAt,
    reviewContext: {
      learner: dueHarness.adapter.identity.learner,
      installation: dueHarness.adapter.identity.installation,
      timezone: dueDay.timezone,
      day: dueDay.day,
    },
  };
  dueHarness.intentStorage.setItem(dueHarness.pregradeKey, JSON.stringify(dueRecord));
  // Advance 2 min -> 00:01 JST (within 300s midnight bridge) -> ACCEPTED with exact attempt identity!
  dueHarness.advanceNow(2 * 60 * 1000);
  assert.equal((await dueHarness.adapter.summary('n2')).pendingAttemptAt, dueSavedAt);
  // Wrong reviewContext.day -> REJECTED!
  dueHarness.intentStorage.setItem(
    dueHarness.pregradeKey,
    JSON.stringify({ ...dueRecord, reviewContext: { ...dueRecord.reviewContext, day: '2026-01-01' } }),
  );
  assert.equal((await dueHarness.adapter.summary('n2')).pendingAttemptAt, 0);
  // Restore valid reviewContext, advance past 300s bridge (total 301s after 23:59) -> REJECTED!
  dueHarness.intentStorage.setItem(dueHarness.pregradeKey, JSON.stringify(dueRecord));
  dueHarness.advanceNow(181 * 1000);
  assert.equal((await dueHarness.adapter.summary('n2')).pendingAttemptAt, 0);
});

test('backlog day (51+ due cards): startWhenReady prefers [data-study-all] when resuming a revealed pending attempt, avoiding 50-card custom session', () => {
  const clicks = [];
  const makeRoot = ({ hasStudyAll }) => {
    const startBtn = { disabled: false, click: () => clicks.push('start') };
    const allBtn = { disabled: false, click: () => clicks.push('study-all') };
    const win = {
      MutationObserver: class {
        observe() {}
        disconnect() {}
      },
      setTimeout: () => 1,
      clearTimeout: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const doc = { visibilityState: 'visible', defaultView: win, addEventListener: () => {}, removeEventListener: () => {} };
    return {
      isConnected: true,
      ownerDocument: doc,
      querySelector(sel) {
        if (sel === '[data-start]') return startBtn;
        if (sel === '[data-study-all]:not(:disabled)') return hasStudyAll ? allBtn : null;
        return null;
      },
    };
  };
  const app = { read: () => ({ screen: 'today', current: null, pendingIntent: null, practiceOnceOpen: false, module: 'n2' }) };

  // With backlog ([data-study-all] present) + revealed pending attempt -> clicks [data-study-all] (beginToday(null))
  startWhenReady({ app, root: makeRoot({ hasStudyAll: true }), module: 'n2', ready: () => true, preferStudyAll: () => true });
  // With backlog + NO pending attempt -> clicks [data-start] (ordinary 50-card backlog offer)
  startWhenReady({ app, root: makeRoot({ hasStudyAll: true }), module: 'n2', ready: () => true, preferStudyAll: () => false });
  // Without backlog + revealed pending attempt -> falls back to [data-start]
  startWhenReady({ app, root: makeRoot({ hasStudyAll: false }), module: 'n2', ready: () => true, preferStudyAll: () => true });
  assert.deepEqual(clicks, ['study-all', 'start', 'start']);
});

test('shared-mount forwards resume and shared-frame guards start=resume with shared midnight/backlog validator', () => {
  const mountSrc = readFileSync(new URL('decks/player/shared-mount.mjs', root), 'utf8');
  const frameSrc = readFileSync(new URL('decks/player/shared-frame.mjs', root), 'utf8');
  assert.ok(mountSrc.includes("autoStart==='resume'?'resume'"));
  assert.ok(frameSrc.includes("const startMode=fresh?.mode??params.get('start');"));
  assert.ok(frameSrc.includes("['1','due','resume'].includes(startMode)"));
  assert.ok(frameSrc.includes('readRestorableRevealedPending('));
  assert.ok(frameSrc.includes('preferStudyAll:()=>hasRestorableRevealedPending()'));
  assert.ok(frameSrc.includes("if(mode==='resume')return hasRestorableRevealedPending()"));
  // Run the actual decision and callbacks. A selected level takes precedence
  // over a stale URL and must still belong to this mounted port at activation.
  const declaration = frameSrc.match(/const startMode=[^;]+;/u)?.[0];
  const start = frameSrc.indexOf("if(['1','due','resume'].includes(startMode))");
  const end = frameSrc.indexOf('if(startAutoStage)', start);
  assert.ok(declaration && start > 0 && end > start);
  for (const [mode, url, pending, due, ready, allowed] of [
    [null, 'resume', true, false, true, true], [null, 'resume', false, true, true, false],
    ['resume', '1', false, false, true, false], ['resume', '1', true, false, true, true],
    ['resume', '1', true, false, false, false], ['due', '1', false, true, true, true],
    ['due', '1', false, false, true, false], ['1', 'resume', false, false, true, true],
    ['invalid', 'resume', true, true, true, null],
  ]) {
    let request;
    const port = {}, element = { bunkiStudyPort: port };
    const ctx = {
      app: {}, disposeStart: null, root: { isConnected: true }, initialModule: 'n1',
      port, window: { frameElement: element }, params: { get: key => key === 'start' ? url : null },
      fresh: mode == null ? null : { mode, current: () => ready }, preferences: {},
      adapter: { dayAllowance() {}, now: () => 1 }, readRestorableRevealedPending: () => pending,
      backend: { learner: 'fixture', installation: 'local', queue: () => [{ taskKey: 'first' }],
        readProjection: () => ({ introductions: { first: due } }) },
      startWhenReady: opts => { request = opts; },
    };
    vm.runInNewContext(declaration + frameSrc.slice(start, end), ctx);
    assert.equal(request?.ready() ?? null, allowed);
    if (!request) continue;
    assert.equal(request.preferStudyAll(), pending);
    if (mode) {
      element.bunkiStudyPort = {};
      assert.equal(request.ready(), false);
      element.bunkiStudyPort = port;
      ctx.root.isConnected = false;
      assert.equal(request.ready(), false);
    }
  }
});
