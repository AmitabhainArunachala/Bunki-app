/* global TextEncoder, clearTimeout, setTimeout */
// A synthetic, read-only host test. Use the actual queue, pending protocol and unchanged scheduler.
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const read = (path) => readFileSync('prototypes/corridor/' + path, 'utf8');
const host = read('corridor.js'),
  me = read('modules/learner.mjs'),
  adapter = read('study-engine-adapter.mjs');
const srsCore = await import('../../prototypes/corridor/modules/srs-days.mjs');
function cut(text, from, to) {
  const i = text.indexOf(from),
    j = text.indexOf(to, i + from.length);
  assert.ok(i >= 0 && j > i, from);
  return text.slice(i, j);
}
function fn(text, name) {
  return cut(text, 'function ' + name + '(', '\n}') + '\n}';
}
const pending = new Script(
  [
    fn(host, 'todayQueue'),
    fn(host, 'reviewNextStep'),
    fn(read('modules/word-entry.mjs'), 'wordPresentationKey'),
    cut(host, 'const PENDING_REVIEW_KEY', '\nfunction startReview('),
    '({todayQueue,reviewNextStep,persistPendingReview,restorePendingReviewOnBoot,preparePendingReviewOnBoot})',
  ].join('\n'),
);
const T = Date.parse('2026-12-15T05:00:00Z'),
  M = 60000;
const item = (id) => ({ t: 'word', id, started: 1 });
const key = (id) => 'word:' + id;
const rec = (minutes, state = 1) => ({
  state,
  due: new Date(T + minutes * M).toISOString(),
  reps: 2,
  stability: 3,
});
const ids = (items) => Array.from(items, (x) => x.id);
const answer = {
  status: 'available',
  seq: 12,
  head: 'SYNTHETIC_HEAD',
  reading: 'SYNTHETIC_READING',
  meanings: ['SYNTHETIC_GLOSS'],
};
const face = { tokens: [{ s: 'SYNTHETIC_TEXT', b: 'chosen', r: answer.reading, c: true }] };
function session(storage = new Map(), opt = {}) {
  const S = {
    taken: ['chosen', 'later', 'far', 'ordinary', 'outside'].map(item),
    stats: {},
    suspended: {},
    view: 'review',
    focus: null,
    srs: {
      'word:chosen': rec(10, opt.state ?? 1),
      'word:later': rec(17),
      'word:far': rec(21),
      // known cards due on a later study day (04:00 to 04:00): not due today
      'word:ordinary': rec(24 * 60, 2),
      'word:outside': rec(25 * 60, 2),
    },
  };
  let now = T;
  const D = { exampleBank: new Map() },
    reads = [];
  class Clock extends Date {
    constructor(...args) {
      super(...(args.length ? args : [now]));
    }
    static now() {
      return now;
    }
  }
  const localStorage = {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, v),
    removeItem: (k) => storage.delete(k),
  };
  const api = pending.runInNewContext({
    S,
    D,
    window: { addEventListener() {}, setTimeout, clearTimeout },
    localStorage,
    srsCore,
    Date: Clock,
    SRS_LEARN_AHEAD_MS: srsCore.LEARN_AHEAD_MS,
    setTimeout,
    clearTimeout,
    TextEncoder,
    srsKey: (t, id) => t + ':' + id,
    dayKey: () => 'fixed',
    studyDayKey: srsCore.dayOf,
    srsDueNow: (card, now) => srsCore.servable({ ...card, due: new Date(card.due) }, now),
    srsWordRests: () => false,
    srsNewCards: (rows) => rows,
    srsNewPerDay: () => 5,
    srsReviewsPerDay: () => opt.limit ?? 5,
    srsReviewsDoneToday: () => 0,
    sharedStudyActive: () => !!opt.shared,
    savedAnswerFor: () => opt.answer ?? answer,
    reviewTokenMatcher: () => (t) => t.b === 'chosen' && t.r === answer.reading,
    findExamples: () => D.exampleBank.get('chosen') ?? [],
    ensureBankExamples: async (id) => {
      reads.push(id);
      D.exampleBank.set(id, [face]);
    },
    render: () => {
      if (!S.review.revealed) S.shown = api.reviewNextStep(S.review);
    },
  });
  const addDue = (state = 2) => {
    S.taken.push(item('due'));
    S.srs[key('due')] = rec(-1, state);
  };
  const choose = ({ opened = true, revealed = false, scoped = false, cloze = false } = {}) => {
    const rv = (S.review = {
      queue: [item('chosen'), item('later')],
      ix: 0,
      scope: scoped ? [item('chosen')] : null,
      attemptId: 'synthetic-attempt',
      revealed: false,
      promptItemKey: key('chosen'),
      promptMode: cloze ? 'cloze' : 'word',
      clozeSnapshot: cloze ? face : null,
    });
    assert.equal(api.reviewNextStep(rv).pause, true);
    if (opened) {
      rv.ahead = true;
      assert.equal(api.reviewNextStep(rv).early, true);
    }
    rv.revealed = revealed;
    api.persistPendingReview(rv);
    assert.equal(storage.size, 1);
    assert.doesNotMatch([...storage.values()][0], /SYNTHETIC_/);
    return storage;
  };
  const boot = () => {
    const before = JSON.stringify(S.srs);
    assert.equal(api.restorePendingReviewOnBoot(), !!S.review);
    assert.equal(JSON.stringify(S.srs), before);
    return S.review;
  };
  return { S, api, storage, choose, boot, addDue, reads, setNow: (t) => (now = t) };
}
test('due totals omit all future steps and respect scope, suspension, learning state and caps', () => {
  const f = session();
  let q = f.api.todayQueue();
  assert.deepEqual(ids(q.order), []);
  assert.deepEqual(ids(q.learn), []);
  assert.deepEqual(ids(q.ahead), ['chosen', 'later']);
  // a known card is due all through its study day, not only from the minute it was last answered
  const sameDay = session();
  sameDay.S.srs[key('ordinary')] = rec(6, 2);
  assert.deepEqual(ids(sameDay.api.todayQueue().order), ['ordinary']);
  f.addDue();
  q = f.api.todayQueue();
  assert.deepEqual(ids(q.order), ['due']);
  assert.deepEqual(ids(q.ahead), []);
  assert.deepEqual(ids(f.api.todayQueue(new Date(T), [item('chosen')]).order), []);
  f.S.suspended[key('chosen')] = true;
  f.S.suspended[key('due')] = true;
  assert.deepEqual(ids(f.api.todayQueue().ahead), ['later']);
  const capped = session(new Map(), { limit: 0 });
  capped.addDue();
  assert.equal(capped.api.todayQueue().held, 1);
});
test('exact chosen front and revealed answer survive new due work, without advancing any other early card', () => {
  for (const state of [1, 3])
    for (const due of [1, 2])
      for (const revealed of [true, false]) {
        const f = session(session(new Map(), { state }).choose({ revealed }), { state });
        f.addDue(due);
        const rv = f.boot();
        assert.ok(rv);
        assert.equal(rv.attemptId, 'synthetic-attempt');
        assert.deepEqual(ids(rv.queue), ['chosen', 'due']);
        assert.equal(rv.revealed, revealed);
        assert.equal(rv.early, true);
        assert.ok(!rv.ahead);
        if (!revealed) {
          assert.equal(f.S.shown.show, 0);
          assert.equal(f.api.reviewNextStep(rv).show, 0);
        }
        rv.ix = 1;
        rv.revealed = false;
        assert.equal(f.api.reviewNextStep(rv).early, false);
        rv.queue.push(item('later'));
        rv.ix++;
        assert.equal(f.api.reviewNextStep(rv).pause, true);
        assert.deepEqual(ids(f.api.todayQueue().order), ['due']);
      }
});
test('a paused close does not silently grant an early answer, including a legacy hidden front', () => {
  for (const opts of [{ opened: false }, { opened: true }]) {
    const storage = session().choose(opts);
    const [k, v] = [...storage][0];
    const saved = JSON.parse(v);
    if (opts.opened) {
      delete saved.early;
      storage.set(k, JSON.stringify(saved));
    }
    const f = session(storage);
    const rv = f.boot();
    assert.ok(!rv || f.S.shown.pause);
    assert.ok(!rv?.early);
  }
  const old = session().choose({ revealed: true });
  const [k, v] = [...old][0];
  const record = JSON.parse(v);
  delete record.early;
  old.set(k, JSON.stringify(record));
  const f = session(old);
  f.addDue();
  assert.equal(f.boot()?.revealed, true);
});
test('scope and signature still bind restore. Stale, suspended, paired and out-of-window attempts stay closed', () => {
  for (const change of [
    (f) => (f.S.suspended[key('chosen')] = true),
    (f) => f.S.taken.shift(),
    (f) => f.S.srs[key('chosen')].stability++,
    (f) => f.setNow(T + 86400000),
    (f) => f.setNow(T - 11 * M),
    (f) => (f.S.focus = {}),
  ]) {
    const f = session(session().choose());
    f.addDue();
    change(f);
    assert.equal(f.boot() ?? null, null);
  }
  for (const opt of [{ shared: true }, { answer: { ...answer, reading: 'replacement' } }]) {
    const f = session(session().choose({ revealed: true }), opt);
    f.addDue();
    assert.equal(f.boot() ?? null, null);
  }
  const scoped = session(session().choose({ scoped: true }));
  scoped.addDue();
  assert.deepEqual(ids(scoped.boot().queue), ['chosen']);
  const crossed = session(session().choose());
  crossed.setNow(T + 10 * M);
  assert.ok(!crossed.boot().early);
});
for (const hour of [0, 4]) {
  const keep = hour === 0;
  for (const revealed of [false, true]) {
    test(`pending cloze at local ${hour}:00, revealed=${revealed}`, async () => {
      const boundary = new Date(2027, 0, 1, hour).getTime();
      const start = boundary - 1000;
      const at = (time, storage) => {
        const f = session(storage);
        for (const card of Object.values(f.S.srs)) {
          card.due = new Date(start + (Date.parse(card.due) - T)).toISOString();
        }
        f.setNow(time);
        return f;
      };
      const saved = at(start).choose({ cloze: true, revealed });
      // Even a source warmed before the boundary must be checked again on restore.
      const warm = at(start, new Map(saved));
      assert.equal(await warm.api.preparePendingReviewOnBoot(), true);
      warm.setNow(boundary + 1000);
      assert.equal(warm.boot()?.attemptId ?? null, keep ? 'synthetic-attempt' : null);

      const next = at(boundary, saved);
      assert.equal(await next.api.preparePendingReviewOnBoot(), keep);
      assert.deepEqual(next.reads, keep ? ['chosen'] : []);
      const rv = next.boot();
      if (keep) {
        assert.equal(rv?.attemptId, 'synthetic-attempt');
        assert.equal(rv.revealed, revealed);
        assert.equal(rv.clozeSnapshot.tokens[0].b, 'chosen');
      } else {
        assert.equal(rv ?? null, null);
        assert.equal(saved.size, 0);
      }
    });
  }
}
test('cold cloze prewarm and resume find the same early card despite a new due item', async () => {
  const f = session(session().choose({ cloze: true }));
  f.addDue();
  assert.equal(await f.api.preparePendingReviewOnBoot(), true);
  assert.deepEqual(f.reads, ['chosen']);
  assert.equal(f.boot().clozeSnapshot.tokens[0].b, 'chosen');
  const stale = session(session().choose({ cloze: true }));
  stale.addDue();
  stale.S.srs[key('chosen')].reps++;
  assert.equal(await stale.api.preparePendingReviewOnBoot(), false);
  assert.deepEqual(stale.reads, []);
});
function book() {
  const events = [],
    reads = [],
    S = {},
    D = {},
    window = { bunkiSharedStudyHost: {} };
  const projection = { appliedSeq: 10, pending: [], tasks: {}, reviews: [] },
    catalog = [];
  for (const [k, deck, flags] of [
    ['a', 'n1', {}],
    ['b', 'n1', {}],
    ['c', 'n1', { suspended: true }],
    ['d', 'n1', { known: true }],
    ['e', 'senmon', {}],
    ['f', 'senmon', { state: 1 }],
  ]) {
    projection.tasks[k] = { card: { state: flags.state ?? 2 }, ...flags };
    catalog.push({ taskKey: k, player: { deckId: deck, cardId: k + '-1' } });
    projection.reviews.push({
      taskKey: k,
      effectiveRating: 2,
      rawRating: 3,
      at: T,
      undoneAt: null,
    });
  }
  catalog.push({ taskKey: 'manual', manual: true, module: 'kotoba' });
  projection.tasks.manual = { card: { state: 2 } };
  projection.reviews.push({ taskKey: 'a', effectiveRating: 1, at: T - 86400000, undoneAt: T });
  const backend = {
    catalogEntries: () => catalog,
    readProjection: () => projection,
    refresh: async () => {},
  };
  const defs = cut(
    read('shared-study-content.mjs'),
    'export const SHARED_DECKS',
    'export function moduleForSharedDeck',
  ).replaceAll('export ', '');
  const bridge = (window.__BUNKI_STUDY_BRIDGE__ = {
    getAdapter: () => bridge.adapter,
    loadAdapter: async () => bridge.adapter,
  });
  const record = new Script(
    [
      defs,
      'const entries=new Map();',
      cut(adapter, '  const liveCatalog =', '  const readPending ='),
      cut(adapter, '  function supported(deckId)', '  return Object.freeze({engine,store,backend'),
      '({' + cut(adapter, '    record(deckId) {', '    async missedTerms(') + '})',
    ].join('\n'),
  ).runInNewContext({ backend }).record;
  bridge.adapter = { backend, record };
  const localStorage = {
    getItem: (k) => {
      reads.push(k);
      return JSON.stringify({
        version: 1,
        format: 'bunki-cloze-state',
        deckId: k.split(':')[1],
        cards: { legacy: { state: 2 } },
      });
    },
  };
  let current = T;
  const dayKey = (x) => x.toISOString().slice(0, 10);
  class Clock extends Date {
    static now() {
      return current;
    }
  }
  const api = new Script(
    [
      defs,
      cut(me, 'function meDeckLedger(', 'function meDeckWords('),
      fn(me, 'meRevoked'),
      fn(me, 'meDays'),
      fn(me, 'meHorizons'),
      '({meDecks,meDay:meDays,meHorizons,meReadShared,isSharedDeck})',
    ].join('\n'),
  ).runInNewContext({
    window,
    S,
    D,
    Date: Clock,
    localStorage,
    dayKey,
    studyDayKey: dayKey,
    finiteNumber: Number.isFinite,
    ME_DECKS: ['n1', 'n2', 'senmon', 'kotoba-master', 'kotoba-mcd', 'kotoba-mine'].map((id) => ({
      id,
    })),
    ME_FIELDS: [{ id: 'one' }, { id: 'two' }],
    tx: (_, en) => en,
    owns: Object.hasOwn,
    meNum: String,
    render: () => {
      events.push('render');
      if (events.length > 3) throw Error('render loop');
      void api.meReadShared(active, api.isSharedDeck);
    },
  });
  const active = { isConnected: true };
  const readBook = () => api.meReadShared(active, api.isSharedDeck);
  return {
    api,
    active,
    readBook,
    events,
    reads,
    backend,
    projection,
    record,
    window,
    bridge,
    advance: () => (current += 10001),
  };
}
test('Me uses shared authority only on mapped decks, deduplicates words, dates and fields and never mutates the projection', () => {
  const { api, reads, record, projection } = book(),
    saved = JSON.stringify(projection);
  const decks = api.meDecks(api.isSharedDeck);
  assert.deepEqual(reads, ['bunki-cloze:kotoba-mcd', 'bunki-cloze:kotoba-mine']);
  const n1 = decks.find((x) => x.id === 'n1'),
    fields = decks.find((x) => x.id === 'senmon');
  assert.deepEqual(Object.keys(n1.ledger.cards), ['a-1', 'b-1', 'c-1', 'd-1']);
  assert.deepEqual(Object.keys(n1.ledger.suspended), ['c-1', 'd-1']);
  assert.equal(n1.ledger.log.length, 4);
  assert.ok(n1.ledger.log.every((r) => r[1] === 2 && Date.parse(r[2]) === T));
  assert.equal(record('n2'), null);
  assert.equal(record('kotoba-master'), null);
  assert.throws(() => record('kotoba-mine'), /unmapped/);
  n1.index = {
    total: 3,
    cards: new Map(
      ['a', 'b', 'c', 'd'].map((k) => [k + '-1', { word: k === 'b' ? 'a' : k, term: k }]),
    ),
  };
  fields.index = {
    total: 2,
    cards: new Map([
      ['e-1', { word: 'e', term: 'e', group: 'one' }],
      ['f-1', { word: 'f', term: 'f', group: 'two' }],
    ]),
    groupList: [],
    groups: { one: 1, two: 1 },
  };
  const rows = api.meHorizons(decks),
    count = (id) => rows.find((x) => x.id === id).n;
  assert.deepEqual([count('n1'), count('field-one'), count('field-two')], [1, 1, 0]);
  assert.equal(api.meDay(decks).days.size, 1);
  assert.equal(api.meDay(decks).first.getTime(), T);
  assert.ok(api.meDecks(null).every((d) => d.ledger.cards.legacy));
  assert.equal(JSON.stringify(projection), saved);
});
test('pending offline events at one server sequence cause one redraw. Re-entry cannot loop', async () => {
  const f = book();
  let calls = 0,
    done;
  f.backend.refresh = () =>
    new Promise((r) => {
      calls++;
      done = r;
    });
  const read = f.readBook();
  await f.readBook();
  assert.equal(calls, 1);
  const prev = f.projection;
  f.backend.readProjection = () => ({ ...prev, pending: ['synthetic-pending'] });
  done();
  await read;
  assert.equal(f.events.length, 1);
  assert.equal(calls, 1);
  f.backend.refresh = async () => {};
  await f.readBook();
  assert.equal(f.events.length, 1);
  f.active.isConnected = false;
  f.backend.readProjection = () => prev;
  f.backend.refresh = async () => {
    f.backend.readProjection = () => ({ ...prev, appliedSeq: 11 });
  };
  await f.readBook();
  assert.equal(f.events.length, 1);
});
test('a failed cold or open read masks stale numbers, limits retries and recovers on a later visit', async () => {
  for (const cold of [true, false]) {
    const f = book(),
      ready = f.bridge.adapter;
    let calls = 0;
    const fail = async () => {
      calls++;
      throw Error('synthetic failure');
    };
    if (cold) {
      f.bridge.adapter = null;
      f.bridge.loadAdapter = fail;
    } else f.backend.refresh = fail;
    await f.readBook();
    await f.readBook();
    assert.equal(calls, 1);
    assert.equal(f.events.length, 1);
    const decks = f.api.meDecks(f.api.isSharedDeck);
    assert.ok(
      decks
        .filter((x) => f.api.isSharedDeck(x.id))
        .every((x) => x.unread && x.waiting && !x.ledger),
    );
    assert.ok(
      f.api
        .meHorizons(decks)
        .filter((x) => x.field || x.id === 'n1')
        .every((x) => x.counting && x.unread),
    );
    f.advance();
    f.bridge.adapter = ready;
    f.backend.refresh = async () => {};
    await f.readBook();
    assert.ok(f.api.meDecks(f.api.isSharedDeck)[0].ledger);
  }
});
test('a read belonging to an old host cannot blank, redraw or throttle the next account', async () => {
  const f = book();
  let old;
  f.backend.refresh = () => new Promise((_, reject) => (old = reject));
  const read = f.readBook();
  f.window.bunkiSharedStudyHost = {};
  let fresh = 0;
  f.backend.refresh = async () => {
    fresh++;
  };
  await f.readBook();
  old(Error('old host'));
  await read;
  assert.equal(fresh, 1);
  assert.equal(f.events.length, 0);
  assert.ok(f.api.meDecks(f.api.isSharedDeck)[0].ledger);
});
test('preserve invitation, shared mapping, opt-in speech default and adapter budget', () => {
  assert.match(
    host,
    /renderMe\(main, sharedStudyActive\(\) \? isSharedDeck : null\);[\s\S]{0,230}pageLightDoor\(null, 'fresh'\)/,
  );
  // The setting now controls reveal speech. Test the production preference and its default.
  const options = cut(host, 'const WORD_VOICE =', ';');
  const pref = new Script(
    options + ';\n' + fn(host, 'wordPref') + "\nwordPref('key','wordVoice',WORD_VOICE)",
  );
  for (const value of [null, 'other', 'off', 'on']) {
    assert.equal(
      pref.runInNewContext({ S: {}, localStorage: { getItem: () => value } }),
      value === 'on' ? 'on' : 'off',
    );
  }
  assert.match(me, /row\('settings-voice', \.\.\.VOICE_WORDS\.speakOnReveal/u);
  assert.match(host, /bySelf: \(\) => wordVoice\(\) === 'on'/u);
  assert.ok(me.includes('meReadShared(book, shared)'));
  assert.ok(me.includes('const decks = meDecks(shared);'));
  assert.ok(adapter.trimEnd().split('\n').length <= 225);
});
test('closed adapter during render never exposes a stale or private deck in its place', () => {
  const f = book();
  f.bridge.adapter.record = () => {
    throw Error('closed');
  };
  const decks = f.api.meDecks(f.api.isSharedDeck);
  assert.ok(
    decks.filter((x) => f.api.isSharedDeck(x.id)).every((x) => x.unread && x.waiting && !x.ledger),
  );
  assert.ok(f.reads.every((k) => k.endsWith('-mine') || k.endsWith('-mcd')));
});
