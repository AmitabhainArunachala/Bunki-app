/* global setImmediate */
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const src = readFileSync(
  new URL('../../prototypes/corridor/modules/learner.mjs', import.meta.url),
  'utf8',
);
const fn = (name) => {
  const pos = src.indexOf('function ' + name + '(');
  assert.ok(pos >= 0, name);
  return src.slice(pos, src.indexOf('\n}', pos) + 2);
};
const now = new Date(2026, 10, 20, 17).getTime();
const stamp = (ago, hour = 10) => new Date(2026, 10, 20 - ago, hour).getTime();
const dayKey = (d) => [d.getFullYear(), d.getMonth(), d.getDate()].join('-');
const read = vm.runInNewContext('(' + fn('meReviewEvidence') + ')', { dayKey });
const entry = {
  noteGuid: 'test-card',
  contractId: 'vocabulary.read.v1',
  passageId: 'synthetic-1',
  module: 'n1',
  term: '証拠',
  reading: 'しょうこ',
  ja: '証拠を確かめた。',
  contentReady: true,
  contentRevision: '1'.repeat(64),
  player: { deckId: 'n1', cardId: 'synthetic-1', wordId: 'synthetic' },
};
entry.taskKey = JSON.stringify([entry.noteGuid, entry.contractId, entry.passageId]);
const key = entry.taskKey;
function fixture() {
  const p = { appliedSeq: 200, pending: [], reviews: [], outcomes: {}, tasks: {} };
  const task = (p.tasks[key] = {
    taskKey: key,
    noteGuid: entry.noteGuid,
    contract: entry.contractId,
    module: 'n1',
    passageId: entry.passageId,
    contentRevision: entry.contentRevision,
    card: { state: 2 },
  });
  const add = (ago, grade, k = key, module = 'n1', pending = false) => {
    p.tasks[k] ||= { taskKey: k, module, card: { state: 2 } };
    const id = 'test-' + (p.reviews.length + 1);
    const seq = pending ? null : p.reviews.length + 1;
    p.outcomes[id] = { seq, provisional: pending, status: 'applied' };
    if (pending) p.pending.push(id);
    const row = {
      taskKey: k,
      id,
      at: stamp(ago),
      dayStart: stamp(ago, 0),
      rawRating: grade,
      effectiveRating: grade,
      undoneAt: null,
      threshold: { signalIds: [] },
      foregroundValid: true,
      module,
      seq,
    };
    p.reviews.push(row);
    return row;
  };
  add(90, 4, 'grammar', 'grammar');
  const again = add(89, 1);
  for (let ago = 88; ago >= 2; ago -= 2) add(ago, 3, 'grammar', 'grammar');
  const good = add(1, 3);
  add(1, 4, 'manual', 'kotoba', true);
  return {
    p,
    task,
    again,
    good,
    add,
    view: (e = entry) => read(p, (k) => (k === key ? e : null), now),
  };
}
test('90 local calendar days, one review per applied event, no grammar/manual omissions or projection writes', () => {
  const f = fixture(),
    saved = JSON.stringify(f.p),
    v = f.view();
  assert.deepEqual([v.times.length, v.count, v.days, v.local], [48, 47, 46, 1]);
  assert.equal(v.examples.length, 1);
  assert.equal(v.examples[0].text, entry.ja);
  assert.equal(v.examples[0].lapsed, stamp(89));
  assert.equal(v.examples[0].home, stamp(1));
  const md = vm.runInNewContext('(' + fn('meDays') + ')', {
    dayKey,
    studyDayKey: dayKey,
    finiteNumber: Number.isFinite,
    S: { obslog: [[stamp(1), 'tap']] },
    meRevoked: () => new Set(),
  });
  const deck = { shared: true, ledger: { log: [[key, 4, new Date(stamp(0)).toISOString()]] } };
  const days = md([deck], v.times);
  assert.equal(days.days.size, 47);
  assert.equal(days.first.getTime(), stamp(90));
  assert.equal(days.days.get(dayKey(new Date(stamp(1)))).read, true);
  assert.equal(days.days.get(dayKey(new Date(stamp(1)))).cards, true);
  assert.equal(days.days.has(dayKey(new Date(stamp(0)))), false);
  assert.equal(JSON.stringify(f.p), saved);
});
test('untrusted reviews cannot create a return or inflate the local count', () => {
  for (const change of [
    (f) => (f.good.undoneAt = 201),
    (f) => (f.good.undoneAt = 110),
    (f) => (f.good.at = now + 1),
    (f) => (f.good.seq = 300),
    (f) => (f.good.rawRating = 0),
    (f) => (f.good.effectiveRating = 8),
    (f) => (f.p.outcomes[f.good.id].status = 'observation'),
    (f) => f.p.outcomes[f.good.id].seq++,
    (f) => f.p.reviews.push({ ...f.good }),
    (f) => (f.good.taskKey = 'missing'),
  ]) {
    const f = fixture();
    change(f);
    assert.equal(f.view().examples.length, 0, String(change));
    assert.equal(f.view().count, 46, String(change));
  }
  const f = fixture();
  f.p.updateRequired = { seq: 201 };
  assert.throws(() => f.view(), /projection unavailable/);
});
test('same-day repeats, different cards, hidden help, capped grades and later weak attempts are never promoted', () => {
  for (const change of [
    (f) => {
      f.good.at = stamp(89, 14);
      f.good.dayStart = stamp(89, 0);
    },
    (f) => (f.again.dayStart = f.good.dayStart),
    (f) => (f.good.effectiveRating = 2),
    (f) => f.good.threshold.signalIds.push('unsure'),
    (f) => (f.good.overrideId = 'x'),
    (f) => (f.good.foregroundValid = false),
    (f) => (f.again.threshold = null),
    (f) => (f.task.contentRevision = '2'.repeat(64)),
    (f) => (f.task.known = true),
    (f) => (f.task.suspended = true),
    (f) => (f.task.card.state = 3),
    (f) => (f.task.repair = {}),
    (f) => f.add(0, 1),
    (f) => f.add(0, 2),
    (f) => f.add(0, 4, key, 'n1', true),
    (f) => {
      f.good.taskKey = 'other';
      f.p.tasks.other = { ...f.task, taskKey: 'other' };
    },
  ]) {
    const f = fixture();
    change(f);
    assert.equal(f.view().examples.length, 0, String(change));
  }
  for (const value of [
    null,
    { ...entry, manual: true },
    { ...entry, contentReady: false },
    { ...entry, taskKey: 'other' },
    { ...entry, noteGuid: 'other' },
    { ...entry, player: null },
    { ...entry, term: 'internal:path/証拠' },
    { ...entry, ja: '別の文。' },
    { ...entry, ja: '証拠 /private/raw' },
  ]) {
    const result = fixture().view(value);
    assert.equal(result.examples.length, 0);
    assert.equal(result.count, 47);
  }
});
test('a later saved-card miss clears a previous return, an undo restores it, suspension hides it', () => {
  const k = 'word:synthetic';
  const S = {
    revlog: [
      [stamp(8), k, 1, 2],
      [stamp(8, 15), k, 3, 3],
    ],
    srs: { [k]: { state: 2 } },
    taken: [{ t: 'word', id: 'synthetic', label: entry.term }],
    suspended: {},
  };
  const home = vm.runInNewContext(fn('meRevoked') + '\n(' + fn('meCameHome') + ')', {
    S,
    Date: class extends Date {
      static now() {
        return now;
      }
    },
    finiteNumber: Number.isFinite,
    dayKey,
    studyDayKey: dayKey,
    srsKey: (t, id) => t + ':' + id,
    savedAnswerFor: () => ({ status: 'available', reading: entry.reading }),
  });
  assert.equal(home([]).length, 0);
  S.revlog.push([stamp(4), k, 3, 2]);
  assert.equal(home([])[0].home, stamp(4));
  assert.equal(home([])[0].saved, true);
  const grade = vm.runInNewContext('(' + fn('meReviewGrade') + ')', { tx: (ja) => ja });
  assert.equal(grade(3, true), 'ふつう');
  assert.equal(grade(3), '正解');
  S.revlog.push([stamp(1), k, 1, 2]);
  assert.equal(home([]).length, 0);
  S.revlog.push([stamp(0), k, 0, 3]);
  assert.equal(home([]).length, 1);
  S.suspended[k] = true;
  assert.equal(home([]).length, 0);
});

const settle = () => new Promise((resolve) => setImmediate(resolve));
function reader() {
  let clock = now,
    opens = 0,
    refreshes = 0,
    paints = 0,
    fallback = 0;
  const events = {},
    button = { setAttribute() {} },
    shared = () => true;
  const window = {
    navigator: { onLine: true },
    bunkiSharedStudyHost: {},
    addEventListener: (type, fn) => {
      events[type] = fn;
    },
  };
  const backend = {
    readProjection: () => p,
    refresh: async () => {
      refreshes++;
    },
  };
  const p = fixture().p,
    adapter = { backend, record: () => ({ cards: { a: { state: 2 } } }) };
  const bridge = (window.__BUNKI_STUDY_BRIDGE__ = {
    live: null,
    getAdapter() {
      return bridge.live;
    },
    async loadAdapter() {
      opens++;
      return (bridge.live = adapter);
    },
  });
  const fragment = src.slice(
    src.indexOf('function meDeckLedger('),
    src.indexOf('function meDeckWords('),
  );
  const api = vm.runInNewContext(
    fragment + '\n({ meDecks, meBindings, meReadShared, meRetry, meMasked })',
    {
      window,
      tx: (_, en) => en,
      ME_DECKS: [{ id: 'n1' }],
      render: () => {
        fallback++;
      },
      Date: class extends Date {
        static now() {
          return clock;
        }
      },
    },
  );
  const book = {
    isConnected: true,
    querySelector: () => button,
    ownerDocument: { activeElement: null },
    contains: () => false,
    querySelectorAll: () => [],
  };
  const visit = () => api.meReadShared(book, shared);
  api.meBindings.set(book, {
    host: window.bunkiSharedStudyHost,
    shared,
    repaint: () => {
      paints++;
      void visit();
    },
  });
  return {
    window,
    events,
    bridge,
    backend,
    adapter,
    book,
    api,
    visit,
    deck: () => api.meDecks(shared)[0],
    retry: () => api.meRetry(book, true),
    later: () => {
      clock += 10001;
    },
    counts: () => ({ opens, refreshes, paints, fallback }),
  };
}
test('uncached cold visit defers import. Reconnect restores the current view once, with no route remount', async () => {
  const f = reader();
  f.window.navigator.onLine = false;
  await f.visit();
  await f.visit();
  assert.equal(f.deck().unread, true);
  assert.deepEqual(f.counts(), { opens: 0, refreshes: 0, paints: 1, fallback: 0 });
  f.window.navigator.onLine = true;
  f.events.online();
  f.events.online();
  await settle();
  assert.deepEqual(f.counts(), { opens: 1, refreshes: 1, paints: 2, fallback: 0 });
  assert.ok(f.deck().ledger);
  for (const warm of [true, false]) {
    const g = reader();
    g.window.navigator.onLine = false;
    if (warm) g.bridge.live = g.adapter;
    else g.window.navigator.serviceWorker = { controller: {} };
    await g.visit();
    assert.equal(g.counts().refreshes, 1);
    assert.equal(g.counts().opens, warm ? 0 : 1);
    assert.ok(g.deck().ledger);
  }
});
test('same-sequence success repaints, cooldown never reveals stale totals, and manual retries coalesce', async () => {
  const f = reader();
  f.bridge.live = f.adapter;
  const ok = f.backend.refresh;
  f.backend.refresh = async () => {
    throw Error('offline');
  };
  await f.visit();
  assert.equal(f.deck().ledger, null);
  f.later();
  assert.equal(f.deck().ledger, null);
  f.backend.refresh = ok;
  f.retry();
  f.retry();
  await settle();
  assert.deepEqual(f.counts(), { opens: 0, refreshes: 1, paints: 2, fallback: 0 });
  assert.ok(f.deck().ledger);
});
test('online during an in-flight rejection gets one follow-up. Disconnected or changed owners get none', async () => {
  for (const stop of ['live', 'exit', 'replace']) {
    const f = reader();
    f.bridge.live = f.adapter;
    let reject;
    const ok = f.backend.refresh;
    f.backend.refresh = () =>
      new Promise((_, fail) => {
        reject = fail;
      });
    const flight = f.visit();
    f.events.online();
    if (stop === 'exit') f.book.isConnected = false;
    if (stop === 'replace') f.window.bunkiSharedStudyHost = {};
    f.backend.refresh = ok;
    reject(Error('bad read'));
    await flight;
    await settle();
    const live = stop === 'live';
    assert.deepEqual(f.counts(), {
      opens: 0,
      refreshes: live ? 1 : 0,
      paints: live ? 2 : 0,
      fallback: 0,
    });
  }
});
test('leaving a cold book and reconnecting elsewhere still allows a new visit during cooldown', async () => {
  const f = reader();
  f.window.navigator.onLine = false;
  await f.visit();
  f.book.isConnected = false;
  f.window.navigator.onLine = true;
  f.events.online();
  await settle();
  assert.equal(f.counts().opens, 0);
  f.book.isConnected = true;
  await f.visit();
  assert.ok(f.deck().ledger);
  assert.equal(f.counts().opens, 1);
});
