/* global URL */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import {
  CORRIDOR_NAMES,
  corridorSandbox,
  liftCorridor,
} from '../prototypes/corridor/tools/srs-hooks-corridor-layer.mjs';
import { savedCards } from '../prototypes/corridor/modules/save-places.mjs';
import * as core from '../prototypes/corridor/modules/srs-days.mjs';
import * as fsrsApi from '../prototypes/corridor/vendor/shared-study-engine/client/vendor/ts-fsrs.mjs';
import { createStandaloneIntentJournal } from '../prototypes/corridor/study-engine-adapter.mjs';
import { orderNewCardQueue } from '../prototypes/corridor/vendor/shared-study-engine/client/player/intent-journal.mjs';

const { test } = process.env.VITEST ? await import('vitest') : await import('node:test');
const read = (name) =>
  readFileSync(new URL('../prototypes/corridor/' + name, import.meta.url), 'utf8');
const source = read('corridor.js');
const pin = JSON.parse(read('data/fsrs-pin.json'));
const review = liftCorridor(source, ['renderReview']);
const practice = liftCorridor(review.slice(review.indexOf('{') + 1, -1), [
  'takenRow',
  'drillRec',
  'drillOnly',
]);
const program = [
  liftCorridor(source, [
    ...CORRIDOR_NAMES,
    'buildCorridorFsrsProjection',
    'standaloneNewCardIntents',
    'assertWordAnswerPresented',
    'commitDrillGrade',
    'srsCardOf',
    'wordStudied',
    'renderReviewUndo',
    'srsDueItems',
    'srsDueNow',
    'srsNewCards',
    'todayQueue',
    'srsDoneMemo',
    'srsReviewsDoneToday',
    'srsNewPerDay',
    'srsReviewsPerDay',
    'validNewPerDay',
    'validReviewsPerDay',
    'NEW_PER_DAY_DEFAULT',
    'REVIEWS_PER_DAY_DEFAULT',
    'NEW_PER_DAY_MAX',
    'REVIEWS_PER_DAY_MIN',
    'REVIEWS_PER_DAY_MAX',
    'SRS_LEARN_AHEAD_MS',
    'savedItemNeedsStart',
    'promoteSavedItem',
    'posterHost',
  ]),
  liftCorridor(read('modules/word-entry.mjs'), ['wordPresentationKey']),
  liftCorridor(read('modules/study-host.mjs'), [
    'presentReviewAnswer',
    'srsCardKind',
    'focusPool',
    'srsWhen',
    'srsForecast',
  ]),
  liftCorridor(read('modules/drift.mjs'), ['trayLine']),
  'globalThis.practice = item => {' + practice + ' return drillOnly; };',
].join('\n');
const clock = () => new Date(2026, 11, 18, 15, 30);
const day = core.dayOf(clock());
const skey = 'word:上手';
const readings = ['うわて', 'じょうず'];
const peer = 'deck:other';
const copy = (x) => JSON.parse(JSON.stringify(x));

function fixture(reading, state = 0, { cap = 1, started = true } = {}) {
  const row = { t: 'word', id: '上手', ...(started ? { started: 1 } : {}) };
  const record = {
    taken: [row],
    srs: {},
    revlog: [],
    stats: {},
    suspended: {},
    deepWords: {},
    srsPrefs: { newPerDay: cap, reviewsPerDay: 10 },
  };
  if (reading === readings[0]) {
    row.entrySeq = '1580400';
    record.deepWords.上手 = { seq: row.entrySeq, r: reading, m: ['upper part'] };
  }
  if (state !== null)
    record.srs[skey] =
      state === 0
        ? copy(fsrsApi.createEmptyCard(clock()))
        : {
            state,
            due: clock().toISOString(),
            last_review: new Date(+clock() - 86400000).toISOString(),
            stability: 8,
            difficulty: 5,
            elapsed_days: 1,
            scheduled_days: 1,
            reps: 3,
            lapses: 0,
            learning_steps: 0,
          };
  const dict = { 上手: { r: readings[1], m: ['skillful'] } };
  const b = corridorSandbox(program, { core, fsrsApi, pin, record, dict, clock });
  Object.assign(b.S, copy(record));
  b.storage.removeItem = (k) => b.storage.m.delete(k);
  let stamp = +clock();
  b.journal = createStandaloneIntentJournal({
    storage: b.storage,
    storageKey: 'synthetic-intents',
    learner: 'test-learner',
    installId: 'test-device',
    getFsrsProjection: () => b.sandbox.buildCorridorFsrsProjection(),
    now: () => ++stamp,
  });
  const bridge = { intentJournal: b.journal };
  Object.assign(b.sandbox, {
    studyEngine: { orderNewCardQueue },
    sharedStudyOwnsIntents: () => false,
    getCorridorStudyBridge: () => bridge,
    standaloneBridgeState: { bridge },
  });
  b.intent = (type, taskKey = skey) => b.journal.appendAsync(type, { taskKey });
  b.mark = (r) =>
    assert.ok(core.noteAnswered(b.storage, core.wordIdentity('上手', r), peer, clock()));
  b.marks = () => core.answeredToday(b.storage, clock());
  b.due = () => b.sandbox.srsDueItems(clock());
  b.today = () => b.sandbox.todayQueue(clock());
  b.reveal = (resume = false) => {
    const { S, sandbox } = b;
    let rv = (S.review = {
      queue: [S.taken[0]],
      ix: 0,
      revealed: true,
      history: [],
      done: { again: 0, hard: 0, good: 0, easy: 0 },
    });
    const show = () => {
      const shown = sandbox.presentReviewAnswer(rv, b.box.record);
      assert.equal(shown.state, 'shown');
      assert.equal(shown.answer.reading, reading);
    };
    show();
    if (resume) {
      sandbox.persistPendingReview(rv);
      S.review = null;
      rv = S.review = sandbox.resumePendingReview(null, { requireActive: true });
      assert.ok(rv?.revealed);
      show();
    }
    return { rv, item: rv.queue[0], skey, key: 'good', rating: 3 };
  };
  return b;
}

for (const [reading, other] of [readings, [...readings].reverse()]) {
  for (const state of [null, 0, 1, 2, 3]) {
    const fresh = state === null || state === 0;
    const learning = state === 1 || state === 3;
    const label = reading + ' / ' + (state ?? 'absent');
    test('both queues, daily room and cross-deck marks · ' + label, () => {
      for (const mark of [null, reading, other])
        for (const cap of [0, 1]) {
          const b = fixture(reading, state, { cap });
          if (mark) b.mark(mark);
          const show = (learning || mark !== reading) && (!fresh || cap > 0);
          const q = b.today();
          assert.deepEqual(
            [b.due().length, q.order.length, q.new.length, q.learn.length, q.review.length],
            [+show, +show, +(show && fresh), +(show && learning), +(show && state === 2)],
            JSON.stringify({ mark, cap }),
          );
          assert.equal(
            b.sandbox.srsCardKind(b.S.taken[0]),
            fresh ? 'new' : learning ? 'learn' : 'due',
          );
        }
    });
    test('a peer answer can first appear at the record write · ' + label, async () => {
      for (const mark of [other, reading]) {
        const b = fixture(reading, state);
        const args = b.reveal(true);
        const before = copy(b.box.record);
        const write = b.sandbox.recordApp.write;
        let entered = false;
        b.sandbox.recordApp.write = (produce) =>
          write((...params) => {
            // The tab sees its peer's completed mark only after admission sampled storage.
            assert.equal(entered, false);
            entered = true;
            assert.deepEqual(b.marks(), {});
            b.mark(mark);
            return produce(...params);
          });
        const allowed = learning || mark !== reading;
        const graded = await b.lifted.admitStandardGrade(args);
        assert.equal(entered, true);
        assert.equal(graded, allowed);
        assert.equal(b.box.writes, +allowed);
        assert.equal(b.box.record.revlog.length, +allowed);
        assert.equal(b.box.record.stats[day]?.nnew ?? 0, +(allowed && fresh));
        assert.equal(!!b.marks()['上手|' + reading]?.includes('corridor'), allowed);
        assert.ok(b.marks()['上手|' + mark].includes(peer));
        if (!allowed) assert.deepEqual(b.box.record, before);
      }
    });
    test('admission checks the shown reading after the lock · ' + label, async () => {
      for (const resume of [false, true])
        for (const mark of [reading, other, null]) {
          const b = fixture(reading, state);
          const args = b.reveal(resume);
          const release = b.locks.hold();
          const pending = b.lifted.admitStandardGrade(args);
          assert.equal(b.box.writes, 0);
          if (mark) b.mark(mark);
          release();
          const allowed = learning || mark !== reading;
          assert.equal(await pending, allowed);
          assert.equal(b.box.writes, +allowed);
          assert.equal(b.box.record.revlog.length, +allowed);
          assert.equal(b.box.record.stats[day]?.nnew ?? 0, +(allowed && fresh));
          assert.equal(!!b.marks()['上手|' + reading]?.includes('corridor'), allowed);
          if (mark) assert.ok(b.marks()['上手|' + mark].includes(peer));
        }
    });
  }

  test('a peer first seen when we merge the marks still wins · ' + reading, async () => {
    for (const state of [0, 2]) {
      // The peer finished under the same lock. Its mark reaches this tab at the
      // lock, the record producer, the reservation or the merge respectively.
      for (const firstRead of [1, 2, 3, 4]) {
        const b = fixture(reading, state);
        const args = b.reveal(true);
        const before = copy(b.box.record);
        b.mark(other);
        const storage = b.storage;
        const key = core.ANSWERED_KEY;
        const get = storage.getItem.bind(storage);
        const stale = get(key);
        b.mark(reading);
        const published = b.marks();
        let reads = 0;
        storage.getItem = (k) => (k === key && ++reads < firstRead ? stale : get(k));
        assert.equal(await b.lifted.admitStandardGrade(args), false);
        assert.ok(reads >= firstRead);
        assert.equal(b.box.writes, 0);
        assert.deepEqual(b.box.record, before);
        assert.deepEqual(b.marks(), published);
      }
    }
  });

  test('a late peer leaves the previous marks intact · ' + reading, async () => {
    for (const previous of [false, true]) {
      const b = fixture(reading);
      const args = b.reveal();
      const id = core.wordIdentity('上手', reading);
      if (previous) assert.ok(core.noteAnswered(b.storage, id, 'corridor', clock()));
      b.mark(other);
      const original = copy(b.box.record);
      const write = b.sandbox.recordApp.write;
      let published;
      b.sandbox.recordApp.write = (produce) =>
        write((...params) => {
          b.mark(reading);
          published = b.marks();
          return produce(...params);
        });
      assert.equal(await b.lifted.admitStandardGrade(args), false);
      assert.equal(b.box.writes, 0);
      assert.deepEqual(b.box.record, original);
      assert.deepEqual(b.marks(), published);
      assert.equal(b.marks()[id].includes('corridor'), previous);
      assert.equal(b.marks()[id].includes(peer), true);
      assert.equal(b.marks()[core.wordIdentity('上手', other)].includes(peer), true);
    }
  });

  test(
    'a single grade spends one slot and Undo restores the exact predecessor · ' + reading,
    async () => {
      for (const state of [0, null]) {
        const b = fixture(reading, state);
        const before = copy(b.box.record.srs);
        const args = b.reveal(true);
        const pending = b.lifted.admitStandardGrade(args);
        assert.equal(await b.lifted.admitStandardGrade(args), false);
        assert.equal(await pending, true);
        assert.equal(b.box.record.stats[day].nnew, 1);
        assert.equal(b.box.record.revlog[0][3], 0);
        assert.equal(b.box.writes, 1);
        let undo;
        b.sandbox.biLabel = () => ({
          addEventListener: (_, fn) => {
            undo = fn;
          },
        });
        b.sandbox.renderReviewUndo({ append() {} }, args.rv);
        assert.equal(await undo(), true);
        assert.deepEqual(copy(b.box.record.srs), before);
        assert.equal(b.box.record.stats[day].nnew, 0);
        assert.equal(b.box.record.stats[day].n, 0);
        assert.equal(b.box.record.revlog.length, 2);
        assert.deepEqual(copy(b.box.record.revlog[1].slice(1)), [skey, 0, 0]);
      }
    },
  );

  test(
    'unstarted, explicit start, Study next, Skip, stale answer and practice · ' + reading,
    async () => {
      const b = fixture(reading, 0, { started: false });
      const item = b.S.taken[0];
      assert.equal(b.sandbox.savedItemNeedsStart(item), true);
      assert.equal(b.today().order.length + b.due().length, 0);
      assert.equal(await b.lifted.admitStandardGrade(b.reveal()), false);
      b.S.focus = {};
      assert.equal(b.sandbox.practice(item), true);
      const args = b.reveal();
      const next = b.scheduler.repeat(b.sandbox.srsCardOf(item, clock()), clock())[3].card;
      assert.equal(await b.sandbox.commitDrillGrade({ ...args, next, now: clock() }), true);
      assert.equal(b.box.record.srs[skey].state, 0);
      assert.equal(b.box.record.revlog.length, 0);
      assert.equal(b.box.record.obslog.length, 1);
      assert.deepEqual(Object.keys(b.marks()), []);
      b.S.focus = null;
      const patch = b.sandbox.promoteSavedItem(b.S, item, +clock());
      assert.equal(patch.taken[0].started, +clock());
      await b.intent('queue-pin');
      assert.equal(b.today().new.length, 1);
      b.S.taken = patch.taken;
      await b.intent('new-skip');
      assert.equal(b.today().new.length + b.due().length, 0);
      for (const mutation of [
        'reading',
        'meaning',
        'suspend',
        'remove',
        'unstart',
        'not-due',
        'ownership',
      ]) {
        const r = fixture(reading);
        const grade = r.reveal();
        const release = r.locks.hold();
        const pending = r.lifted.admitStandardGrade(grade);
        const record = r.box.record;
        if (mutation === 'reading') r.box.record = fixture(other).box.record;
        if (mutation === 'meaning')
          (record.deepWords.上手 ?? r.sandbox.D.dict.上手).m = ['another meaning'];
        if (mutation === 'suspend') record.suspended[skey] = 1;
        if (mutation === 'remove') record.taken = [];
        if (mutation === 'unstart') delete record.taken[0].started;
        if (mutation === 'not-due')
          record.srs[skey] = {
            ...record.srs[skey],
            state: 2,
            due: new Date(+clock() + 2 * 86400000).toISOString(),
          };
        if (mutation === 'ownership') r.sandbox.recordEpoch++;
        release();
        assert.equal(await pending, false, mutation);
        assert.equal(r.box.writes, 0);
        assert.deepEqual(Object.keys(r.marks()), []);
      }
    },
  );
}

test('new cards respect room, scope, capture order and one schedule per key', () => {
  const b = fixture(readings[0]);
  b.S.taken.unshift({ t: 'word', id: '先', started: 1 });
  b.S.taken.push({ ...b.S.taken[1] });
  const ids = (items) => Array.from(items, (i) => i.id);
  assert.deepEqual(ids(b.today().new), ['先']);
  assert.deepEqual(ids(b.due()), ['先']);
  assert.deepEqual(ids(b.sandbox.todayQueue(clock(), [b.S.taken[1]]).new), ['上手']);
  b.S.srsPrefs.newPerDay = 2;
  assert.deepEqual(ids(b.today().new), ['先', '上手']);
  b.S.stats[day] = { n: 2, nnew: 2 };
  assert.equal(b.due().length + b.today().order.length, 0);
  b.S.stats[day] = { n: 10, nnew: 0 };
  b.S.revlog = Array.from({ length: 10 }, (_, i) => [+clock(), 'word:' + i, 3, 2]);
  assert.equal(b.today().new.length, 0);
  assert.equal(b.due().length, 2);
  b.S.stats[day].extra = 1;
  assert.deepEqual(ids(b.today().new), ['先']);
});

test('a peer mark, changed schedule or exhausted new allowance invalidates pending NEW', () => {
  for (const reason of ['same', 'other', 'spent', 'changed']) {
    const b = fixture(readings[0]);
    const { rv } = b.reveal();
    b.sandbox.persistPendingReview(rv);
    assert.ok(b.sandbox.readPendingReview()?.revealed);
    b.S.review = null;
    if (reason === 'same') b.mark(readings[0]);
    if (reason === 'other') b.mark(readings[1]);
    if (reason === 'spent') b.S.stats[day] = { n: 1, nnew: 1 };
    if (reason === 'changed') b.S.srs[skey].due = new Date(+clock() + 1000).toISOString();
    assert.equal(
      !!b.sandbox.resumePendingReview(null, { requireActive: true })?.revealed,
      reason === 'other',
      reason,
    );
    assert.equal(b.box.writes, 0);
  }
});

test('later learning, relearning and review steps keep their existing due boundaries', async () => {
  for (const state of [0, 1, 2, 3])
    for (const minutes of [10, 30, 2880]) {
      const b = fixture(readings[0], state);
      const due = new Date(+clock() + minutes * 60000).toISOString();
      b.S.srs[skey].due = b.box.record.srs[skey].due = due;
      const now = state === 0 || (state === 2 && minutes !== 2880);
      const early = (state === 1 || state === 3) && minutes === 10;
      assert.equal(b.today().order.length, +now);
      assert.equal(b.due().length, +now);
      assert.equal(b.today().ahead.length, +early);
      const args = b.reveal();
      assert.equal(await b.lifted.admitStandardGrade(args), now || early);
      assert.equal(b.box.writes, +(now || early));
    }
});

test('a failed first grade leaves no new count or reservation, a stale undo cannot overwrite a newer card', async () => {
  for (const mode of ['reject-after-producer', 'pre-write-refusal', 'mark-refusal']) {
    const b = fixture(readings[0]);
    const args = b.reveal();
    if (mode === 'mark-refusal') b.storage.refuse = true;
    else b.box.mode = mode;
    const original = copy(b.box.record);
    assert.equal(await b.lifted.admitStandardGrade(args), false);
    assert.deepEqual(copy(b.box.record), original);
    assert.deepEqual(Object.keys(b.marks()), []);
  }
  const b = fixture(readings[1]);
  const args = b.reveal();
  assert.equal(await b.lifted.admitStandardGrade(args), true);
  b.box.record = copy(b.box.record);
  b.box.record.srs[skey].stability++;
  const previous = copy(b.box.record);
  let undo, notice;
  b.sandbox.tx = (_ja, en) => en;
  b.sandbox.showReaderToast = (message) => {
    notice = message;
  };
  b.sandbox.biLabel = () => ({
    addEventListener: (_, fn) => {
      undo = fn;
    },
  });
  b.sandbox.renderReviewUndo({ append() {} }, args.rv);
  assert.equal(await undo(), false);
  assert.match(notice, /newer answer/);
  assert.deepEqual(copy(b.box.record), previous);
  assert.equal(b.box.writes, 1);
});

test('Study next can introduce an unstarted stored NEW', async () => {
  const b = fixture(readings[0], 0, { started: false });
  await b.intent('queue-pin');
  const args = b.reveal(true);
  assert.equal(await b.lifted.admitStandardGrade(args), true);
  assert.equal(b.box.record.stats[day].nnew, 1);
  assert.equal(b.box.record.revlog.length, 1);
  assert.equal(b.box.record.revlog[0][3], 0);
});

for (const origin of [0, null]) {
  test(
    'a displayed first grade survives changed limits but not Skip, state ' + (origin ?? 'absent'),
    async () => {
      for (const mutation of [
        'daily-spent',
        'lowered-cap',
        'review-spent',
        'raised-today',
        'revoked',
        'skip',
        'space',
      ]) {
        const b = fixture(readings[0], origin);
        const args = b.reveal(true);
        const release = b.locks.hold();
        const pending = b.lifted.admitStandardGrade(args);
        // Only the committed snapshot changes. The view still shows an open place.
        const latest = b.box.record;
        if (mutation === 'daily-spent') latest.stats[day] = { n: 1, again: 0, nnew: 1 };
        if (mutation === 'lowered-cap') latest.srsPrefs.newPerDay = 0;
        if (['review-spent', 'raised-today', 'revoked'].includes(mutation)) {
          latest.revlog = Array.from({ length: 10 }, (_, i) => [+clock(), 'word:' + i, 3, 2]);
          if (mutation === 'raised-today') latest.stats[day] = { n: 10, again: 0, extra: 1 };
          if (mutation === 'revoked') latest.revlog.push([+clock(), 'word:0', 0, 0]);
        }
        if (mutation === 'skip') await b.intent('new-skip');
        const allowed = mutation !== 'skip';
        Object.assign(b.S, copy(latest));
        assert.equal(
          b.today().new.length,
          Number(['raised-today', 'revoked', 'space'].includes(mutation)),
          mutation,
        );
        const before = copy(latest);
        release();
        assert.equal(await pending, allowed, mutation);
        assert.equal(b.box.writes, +allowed, mutation);
        assert.equal(!!b.marks()['上手|うわて']?.includes('corridor'), allowed, mutation);
        if (!allowed) assert.deepEqual(copy(b.box.record), before);
        else {
          assert.equal(b.box.record.stats[day].nnew, (before.stats[day]?.nnew || 0) + 1);
          assert.equal(b.box.record.revlog.length, before.revlog.length + 1);
          assert.equal(b.box.record.revlog.at(-1)[3], 0);
        }
      }
    },
  );
}

test('another window already graded this new word, so the old screen cannot grade its learning step', async () => {
  for (const origin of [null, 0]) {
    const a = fixture(readings[0], origin);
    const b = fixture(readings[0], origin);
    const first = a.reveal();
    const stale = b.reveal();
    assert.equal(await a.lifted.admitStandardGrade(first), true);
    const saved = copy(a.box.record);
    assert.equal(saved.srs[skey].state, 1);
    b.box.record = copy(saved);
    Object.assign(b.S, copy(saved));
    assert.equal(await b.lifted.admitStandardGrade(stale), false);
    assert.equal(b.box.writes, 0);
    assert.deepEqual(b.box.record, saved);
    assert.equal(stale.rv.queue.length, 0);
  }
});

test('a lowered limit keeps the displayed answer and stops the next new card', async () => {
  for (const origin of [null, 0]) {
    const b = fixture(readings[0], origin, { cap: 2 });
    const other = { t: 'kanji', id: '別', started: 1 };
    b.S.taken.push(other);
    b.box.record.taken.push(copy(other));
    const args = b.reveal();
    args.rv.scope = null;
    args.rv.queue = b.today().order;
    assert.equal(args.rv.queue.length, 2);
    const write = b.sandbox.recordApp.write;
    b.sandbox.recordApp.write = async (produce) => {
      const result = await write(produce);
      Object.assign(b.S, copy(b.box.record));
      return result;
    };
    b.box.record.srsPrefs.newPerDay = 1;
    assert.equal(await b.lifted.admitStandardGrade(args), true);
    assert.equal(b.S.stats[day].nnew, 1);
    assert.equal(b.today().new.length, 0);
    assert.equal(args.rv.queue.includes(other), false);
    assert.equal(b.S.srs['kanji:別'], undefined);
  }
});

test('a spent introduction allowance leaves due reviews, learning and practice alone', async () => {
  for (const state of [1, 2, 3]) {
    const b = fixture(readings[1], state, { cap: 0 });
    const args = b.reveal();
    assert.equal(await b.lifted.admitStandardGrade(args), true);
    assert.equal(b.box.record.stats[day].nnew, undefined);
  }
  const b = fixture(readings[0], 0, { cap: 0 });
  const args = b.reveal();
  b.S.focus = {};
  args.item.drillPass = true;
  assert.equal(b.sandbox.practice(args.item), true);
  const before = copy(b.box.record);
  const next = b.scheduler.repeat(b.sandbox.srsCardOf(args.item, clock()), clock())[3].card;
  assert.equal(await b.sandbox.commitDrillGrade({ ...args, next, now: clock() }), true);
  const { obslog, ...rest } = b.box.record;
  assert.equal(obslog.length, 1);
  assert.deepEqual(copy(rest), before);
});

test('both local task keys keep NEW unseen and respect an existing adapter task or introduction', async () => {
  const keys = [skey, 'corridor:' + skey];
  for (const origin of [null, 0, 1, 2, 3]) {
    const b = fixture(readings[0], origin);
    const original = copy(b.S.srs);
    const local = b.sandbox.buildCorridorFsrsProjection();
    for (const key of keys) {
      const card = local.tasks[key].card;
      if (origin === null || origin === 0) assert.equal(card, null);
      else assert.deepEqual(copy(card), original[skey]);
      await b.intent('queue-pin', key);
    }
    assert.deepEqual(
      [...b.journal.readProjection().pinnedTaskKeys],
      origin === null || origin === 0 ? keys : [],
    );
    for (const [task, introduced] of [keys, [...keys].reverse()]) {
      const base = {
        tasks: { [task]: { card: { state: 2, reps: 8 } } },
        introductions: { [introduced]: 1 },
      };
      const snapshot = copy(base);
      const combined = b.sandbox.buildCorridorFsrsProjection({
        backend: { readProjection: () => base },
      });
      assert.deepEqual(copy(combined.tasks[task]), snapshot.tasks[task]);
      assert.deepEqual(copy(combined.introductions), snapshot.introductions);
      assert.deepEqual([...b.journal.readProjection(combined).pinnedTaskKeys], []);
      assert.deepEqual(base, snapshot);
    }
    assert.deepEqual(copy(b.S.srs), original);
  }
});

test('a changed inbox choice during admission prevents the first write', async () => {
  for (const reading of readings)
    for (const origin of [null, 0])
      for (const change of ['queue-unpin', 'new-skip']) {
        const b = fixture(reading, origin, { started: change === 'new-skip' });
        if (change === 'queue-unpin') await b.intent('queue-pin');
        assert.equal(b.today().new.length, 1);
        const args = b.reveal(true);
        const release = b.locks.hold();
        const pending = b.lifted.admitStandardGrade(args);
        await b.intent(change);
        const latest = copy(b.box.record);
        const inQueue = b.today().new.length + b.due().length;
        release();
        assert.equal(await pending, false, change);
        assert.equal(inQueue, 0);
        assert.equal(b.box.writes, 0);
        assert.deepEqual(copy(b.box.record), latest);
        assert.deepEqual(Object.keys(b.marks()), []);
      }
});

for (const origin of [0, null]) {
  for (const change of ['due', 'due-in-list', 'due-outside', 'pin', 'pin-outside', 'due-focus']) {
    test(
      'the displayed grade survives a queue change · ' + change + ' · ' + (origin ?? 'absent'),
      async () => {
        const b = fixture(readings[0], origin);
        const args = b.reveal();
        const other = { t: 'word', id: '別', started: 1 };
        if (change.endsWith('outside')) args.rv.scope = [args.item];
        if (change === 'due-in-list') args.rv.scope = [args.item, other];
        if (change === 'due-focus') b.S.focus = { mode: 'due' };
        const release = b.locks.hold();
        const pending = b.lifted.admitStandardGrade(args);
        const latest = b.box.record;
        latest.taken.push(other);
        if (change.startsWith('due')) {
          latest.revlog = Array.from({ length: 9 }, (_, i) => [+clock(), 'word:' + i, 3, 2]);
          latest.srs['word:別'] = fixture(readings[0], 2).box.record.srs[skey];
        } else await b.intent('queue-pin', 'word:別');
        const before = copy(latest);
        Object.assign(b.S, copy(latest));
        const eligible = b.S.focus ? b.due() : b.sandbox.todayQueue(clock(), args.rv.scope).new;
        assert.equal(
          eligible.some((row) => row.id === args.item.id),
          change.endsWith('outside') || change === 'due-focus',
        );
        release();
        assert.equal(await pending, true);
        assert.equal(b.box.writes, 1);
        assert.equal(b.box.record.stats[day].nnew, 1);
        assert.deepEqual(b.box.record.srs['word:別'], before.srs['word:別']);
        assert.deepEqual(copy(b.box.record.revlog.slice(0, -1)), before.revlog);
      },
    );
  }
  test('Focus on a saved kanji respects new room · ' + (origin ?? 'absent'), () => {
    for (const cap of [0, 1]) {
      const b = fixture(readings[0], origin, { cap });
      const item = { t: 'kanji', id: '未', started: 1 };
      b.S.taken = [item];
      b.S.srs = origin === null ? {} : { 'kanji:未': b.S.srs[skey] };
      b.sandbox.learnerLevel = () => null;
      const pool = b.sandbox.focusPool('kanji');
      b.S.focus = { mode: 'kanji', pool, cursor: 1 };
      assert.equal(pool.length, 1);
      assert.equal(b.sandbox.practice(pool[0]), cap === 0);
    }
  });
}

function listView(state = 0, started = false) {
  const b = fixture(readings[0], state, { started });
  const buttons = [];
  const el = (tag, className) => {
    const result = {
      className,
      dataset: {},
      append() {},
      setAttribute() {},
      addEventListener(type, handler) {
        this[type] = handler;
      },
    };
    if (tag === 'button') buttons.push(result);
    return result;
  };
  Object.assign(b.sandbox, {
    el,
    tx: (_ja, en) => en,
    endOfStudyDay: core.endOfDay,
    savedCards,
    recordViewSurface: () => () => true,
    trayItemPending: new Set(),
    learningItemNode: (row) => row,
    depthDot: () => null,
    sameItem: (item) => (row) => row.t === item.t && row.id === item.id,
    isLeech: () => false,
    uiIcon: () => null,
    livingWorldHost: () => ({}),
    loadRadicalIndex() {},
    radicalVisits: {},
    loadKanjiStructure() {},
    learnerLevel() {},
  });
  const item = b.S.taken[0];
  b.sandbox.trayLine(item, new Set(), item, core.scheduledCard);
  return { b, item, start: buttons.find((button) => button.dataset.srsStart === skey) };
}

test('an imported NEW in the saved list offers Start without inventing a due review', async () => {
  for (const state of [null, 0]) {
    const { b, item, start } = listView(state);
    assert.ok(start);
    assert.equal(b.sandbox.srsWhen(item), 'not started');
    assert.equal(b.sandbox.srsForecast().unstarted, 1);
    assert.equal(b.sandbox.srsForecast().today, 0);
    const before = copy(b.box.record.srs);
    await start.click({ stopPropagation() {} });
    assert.equal(b.box.record.taken[0].started, +clock());
    assert.deepEqual(copy(b.box.record.srs), before);
    const active = listView(state, true);
    assert.equal(active.start, undefined);
    assert.equal(active.b.sandbox.srsWhen(active.item), 'new');
    assert.equal(active.b.sandbox.srsForecast().fresh, 1);
  }
});

test('the saved list never restarts a card already graded in another tab', async () => {
  const { b, start } = listView();
  assert.ok(start);
  b.box.record.srs[skey] = fixture(readings[0], 2).box.record.srs[skey];
  const before = copy(b.box.record);
  await start.click({ stopPropagation() {} });
  assert.equal(b.box.writes, 0);
  assert.deepEqual(copy(b.box.record), before);
  for (const state of [1, 2, 3]) assert.equal(listView(state).start, undefined);
});

test('a stored empty kanji card does not light the first-study star until Start', () => {
  for (const started of [false, true]) {
    const { b } = listView(0, started);
    b.S.taken = [{ t: 'kanji', id: '未', ...(started ? { started: 1 } : {}) }];
    b.S.srs = { 'kanji:未': b.S.srs[skey] };
    const status = b.sandbox.posterHost().getKanjiStanding('未');
    assert.equal(status.started, started);
    assert.equal(status.servableDue, false);
  }
});
