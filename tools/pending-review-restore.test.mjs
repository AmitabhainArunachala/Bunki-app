/* global process, structuredClone, TextEncoder */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
import { Script } from 'node:vm';
import { studyDayKey } from '../prototypes/corridor/modules/study-day.mjs';

// Run from the repo root. Two isolated contexts share only synthetic persisted bytes.
// Use the real save, boot, answer presentation, grade admission and commit functions.
const source = (file) => readFileSync('prototypes/corridor/' + file, 'utf8');
const corridor = source('corridor.js');
function declaration(text, name) {
  const match = text.match(new RegExp('^(?:async )?function ' + name + '\\([\\s\\S]*?^\\}', 'm'));
  assert.ok(match, 'missing production declaration ' + name);
  return match[0];
}
const start = corridor.indexOf('\nconst PENDING_REVIEW_KEY');
const end = corridor.indexOf('\nfunction startReview(', start);
assert.ok(start >= 0 && end > start, 'missing production pending review declarations');
const program = new Script(
  [
    "'use strict';",
    corridor.slice(start, end),
    declaration(corridor, 'commitReviewAction'),
    declaration(corridor, 'assertWordAnswerPresented'),
    declaration(source('modules/word-entry.mjs'), 'wordPresentationKey'),
    declaration(source('modules/study-host.mjs'), 'presentReviewAnswer'),
    '({persistPendingReview,restorePendingReviewOnBoot,commitReviewAction,presentReviewAnswer,assertWordAnswerPresented,mintReviewAttemptId})',
  ].join('\n'),
  { filename: 'pending-review-production.js' },
);

const clock = Date.parse('2026-12-10T10:00:00Z');
class FixedDate extends Date {
  constructor(...args) {
    super(...(args.length ? args : [clock]));
  }
  static now() {
    return clock;
  }
}
const noop = () => {};
const srsKey = (type, id) => type + ':' + id;
const key = (item) => srsKey(item.t, item.id);
const item = (t) => ({ t, id: 'fixture-' + t, label: 'fixture' });
const answer = {
  status: 'available',
  seq: 123,
  head: 'PRIVATE_HEAD',
  reading: 'PRIVATE_READING',
  meanings: ['PRIVATE_MEANING'],
};
const schedule = {
  reps: 2,
  state: 2,
  due: '2026-12-09T10:00:00Z',
  stability: 2.45,
  difficulty: 4.7,
  lapses: 1,
};
function session(queue, storage = new Map(), options = {}) {
  let seq = 0;
  const frames = [];
  const events = {};
  const S = {
    srs: Object.fromEntries(queue.map((card) => [key(card), { ...schedule, ...options.srs }])),
    answer: { ...answer, ...options.answer },
    review: null,
    focus: null,
    view: 'home',
    reviewMore: false,
  };
  const before = JSON.stringify(S.srs);
  const api = program.runInNewContext({
    studyDayKey,
    S,
    srsCore: {},
    recordEpoch: 7,
    srsKey,
    structuredClone,
    TextEncoder,
    Date: FixedDate,
    crypto: { randomUUID: () => '00000000-0000-4000-8000-' + String(++seq).padStart(12, '0') },
    window: { addEventListener: (name, handler) => (events[name] = handler) },
    localStorage: {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    },
    sharedStudyActive: () => Boolean(options.paired),
    todayQueue: () => ({ order: structuredClone(queue), ahead: [], held: 0 }),
    savedAnswerFor: (_card, record = S) => record.answer,
    recordWritable: () => true,
    recordReady: (epoch) => epoch === 7,
    reviewExitAdmissions: new WeakMap(),
    reviewExitActivity: noop,
    retireCardSpeech: noop,
    focusKanjiReadingReview: noop,
    reviewExitUi: (fn) => fn(),
    settleReaderTicketNotice: noop,
    settleReviewExitNotice: noop,
    commitStorePatch: async (produce) => {
      produce(S, {});
      return !options.failed;
    },
    render() {
      const rv = S.review;
      frames.push({ revealed: rv.revealed, presentation: api.presentReviewAnswer(rv)?.state });
    },
  });
  function begin() {
    const first = queue[0];
    S.view = 'review';
    return (S.review = {
      queue: structuredClone(queue),
      ix: 0,
      attemptId: api.mintReviewAttemptId(),
      revealed: false,
      scope: null,
      declared: null,
      history: [],
      promptItemKey: first.t === 'word' ? key(first) : null,
      promptMode: first.t === 'word' ? 'word' : null,
      clozeSnapshot: null,
    });
  }
  function boot() {
    const resumed = api.restorePendingReviewOnBoot();
    assert.equal(Boolean(resumed), Boolean(S.review));
    assert.equal(JSON.stringify(S.srs), before, 'restoration must never write the schedule');
    return S.review;
  }
  return { api, S, storage, begin, boot, frames, events };
}
function saved(t = 'word', change = noop) {
  const ctx = session([item(t)]);
  const rv = ctx.begin();
  rv.revealed = true;
  change(rv);
  // The real reveal handler persists before render has populated rv.presented.
  ctx.api.persistPendingReview(rv);
  ctx.api.presentReviewAnswer(rv);
  return { ...ctx, rv };
}
function revise(storage, fields) {
  const [k, v] = [...storage].find(([, v]) => JSON.parse(v)?.attemptId) ?? [];
  assert.ok(k, 'positive fixture was not persisted');
  storage.set(k, JSON.stringify({ ...JSON.parse(v), ...fields }));
}
function mustNotGrade(ctx) {
  const rv = ctx.boot();
  if (!rv?.revealed) return;
  assert.notEqual(
    ctx.frames[0].presentation,
    'shown',
    'a different answer inherited a prior reveal',
  );
  assert.throws(
    () => ctx.api.assertWordAnswerPresented(rv, rv.queue[rv.ix], ctx.S),
    /word-answer-/,
  );
}

for (const t of ['word', 'kanji']) {
  test(t + ' keeps its identity and reveal after cold boot and due queue reorder', () => {
    const { storage, rv } = saved(t);
    const ctx = session([item(t === 'word' ? 'kanji' : 'word'), item(t)], storage);
    const resumed = ctx.boot();
    assert.equal(resumed?.attemptId, rv.attemptId);
    assert.equal(key(resumed.queue[resumed.ix]), key(item(t)));
    assert.equal(resumed.revealed, true);
    assert.equal(ctx.frames.length, 1);
    if (t === 'word') {
      assert.equal(ctx.frames[0].presentation, 'shown');
      ctx.api.assertWordAnswerPresented(resumed, resumed.queue[resumed.ix], ctx.S);
    }
    assert.doesNotMatch([...storage.values()].join(''), /PRIVATE_/);
  });
}
test('an unrevealed card stays unrevealed', () => {
  const { storage, rv } = saved('word', (rv) => (rv.revealed = false));
  const boot = session([item('word')], storage).boot();
  assert.equal(boot?.attemptId, rv.attemptId);
  assert.equal(boot.revealed, false);
});
for (const [part, delta] of Object.entries({
  reading: { reading: 'replacement' },
  meaning: { meanings: ['replacement'] },
  entry: { seq: 124 },
  unavailable: { status: 'missing' },
})) {
  test('word answer changed at boot — ' + part, () => {
    const { storage } = saved();
    mustNotGrade(session([item('word')], storage, { answer: delta }));
  });
}
test('pagehide cannot silently rebind a displayed answer to new content', () => {
  const { storage, S, events } = saved();
  S.answer.meanings = ['replacement'];
  events.pagehide();
  mustNotGrade(session([item('word')], storage, { answer: S.answer }));
});
for (const [field, value] of Object.entries({
  due: '2026-12-08T10:00:00Z',
  reps: 3,
  stability: 4.6,
})) {
  test('changed schedule rejects the saved attempt — ' + field, () => {
    const { storage } = saved();
    const ctx = session([item('word')], storage, { srs: { [field]: value } });
    assert.equal(ctx.boot(), null);
    assert.equal(ctx.frames.length, 0);
  });
}
for (const t of ['question', 'sentence']) {
  test(t + ' pregrade save preserves attempt identity while the card stays put', async () => {
    const ctx = session([item(t)]);
    const rv = ctx.begin();
    const old = rv.attemptId;
    assert.equal(
      await ctx.api.commitReviewAction(
        rv,
        rv.queue[0],
        () => ({}),
        () => {
          rv[t + 'AttemptId'] = 'response-1';
          rv.declared = 1;
          rv.revealed = true;
        },
      ),
      true,
    );
    assert.equal(rv.attemptId, old);
    assert.equal(rv[t + 'AttemptId'], 'response-1');
    assert.equal(rv.declared, 1);
  });
  test(
    t + ' cannot restore a revealed response with no verified response ID and declaration',
    () => {
      const { storage } = saved(t, (rv) => {
        rv[t + 'AttemptId'] = 'response-1';
        rv.declared = 0;
      });
      const ctx = session([item(t)], storage);
      const rv = ctx.boot();
      if (rv?.revealed) {
        assert.equal(rv[t + 'AttemptId'], 'response-1');
        assert.equal(rv.declared, 0);
        assert.fail('no authoritative response exists in this synthetic record');
      }
      assert.equal(
        ctx.frames.some((frame) => frame.revealed),
        false,
      );
    },
  );
}
test('a real advance mints a new attempt and clears the old prompt', async () => {
  const ctx = session([item('word'), item('kanji')]);
  const rv = ctx.begin();
  const old = rv.attemptId;
  assert.equal(
    await ctx.api.commitReviewAction(
      rv,
      rv.queue[0],
      () => ({}),
      () => {
        rv.ix++;
      },
    ),
    true,
  );
  assert.ok(rv.attemptId && rv.attemptId !== old);
  assert.equal(rv.promptItemKey, null);
  assert.equal(rv.promptMode, null);
});
test('failed save neither advances nor rotates the attempt', async () => {
  const ctx = session([item('word')], new Map(), { failed: true });
  const rv = ctx.begin();
  const old = rv.attemptId;
  assert.equal(
    await ctx.api.commitReviewAction(
      rv,
      rv.queue[0],
      () => ({}),
      () => {
        rv.ix++;
      },
    ),
    false,
  );
  assert.equal(rv.attemptId, old);
  assert.equal(rv.ix, 0);
});
for (const [label, fields] of Object.entries({
  'empty identity': { attemptId: '' },
  'blank identity': { attemptId: ' ' },
  'nonboolean reveal': { revealed: 'false' },
  'inactive review': { active: false },
  'out-of-range date': { savedAt: Number.MAX_VALUE },
  'malformed date': { savedAt: String(clock) },
  'foreign scope': { scopeKeys: ['kanji:other'] },
})) {
  test('invalid or inapplicable record cannot render — ' + label, () => {
    const { storage } = saved();
    revise(storage, fields);
    const ctx = session([item('word')], storage);
    assert.equal(ctx.boot(), null);
    assert.equal(ctx.frames.length, 0);
  });
}
test('malformed cloze data cannot reach the review renderer', () => {
  const { storage } = saved();
  revise(storage, { promptMode: 'cloze', clozeSnapshot: { tokens: null } });
  const ctx = session([item('word')], storage);
  assert.ok(!ctx.boot()?.clozeSnapshot);
});
test('storage excludes raw word answers and cloze content', () => {
  const { storage } = saved('word', (rv) => {
    rv.promptMode = 'cloze';
    rv.clozeSnapshot = {
      tokens: [{ s: 'PRIVATE_SURFACE', r: 'PRIVATE_READING', b: 'PRIVATE_BASE', c: true }],
      passage: 'PRIVATE_CONTEXT',
      start: 0,
      targetOffset: 0,
    };
  });
  assert.doesNotMatch([...storage.values()].join(''), /PRIVATE_/);
});
test('paired mode and missing due cards cannot resume an unpaired review', () => {
  for (const paired of [true, false]) {
    const { storage } = saved();
    const ctx = session([item(paired ? 'word' : 'kanji')], storage, { paired });
    assert.equal(ctx.boot(), null);
    assert.equal(ctx.frames.length, 0);
  }
});

// It imports the corridor fixture and the Study engine first: 3.5 s on a hosted test machine, 8.2 s on a loaded one
// (2026-12-21), past the default 5 s.
test('A second Reader → Review must attach the return door when resuming an ungraded attempt', async () => {
  const { fixtureSource } =
    await import('../prototypes/corridor/tools/corridor-fixture-source.mjs');
  const { readerTicketFixture } =
    await import('../prototypes/corridor/tools/srs-hooks-corridor-layer.mjs');
  const core = await import('../prototypes/corridor/modules/srs-days.mjs');
  const fsrsApi =
    await import('../prototypes/corridor/vendor/shared-study-engine/client/vendor/ts-fsrs.mjs');
  const f = readerTicketFixture(fixtureSource('prototypes/corridor'), {
    core,
    fsrsApi,
    pin: JSON.parse(source('data/fsrs-pin.json')),
  });
  const first = f.start();
  assert.ok(first.attemptId && f.ticket()?.rv === first);
  f.door().fire();
  f.flushTransition();
  f.flushFrames();
  assert.equal(f.S.view, 'reader');
  const next = f.start();
  assert.equal(next.attemptId, first.attemptId);
  assert.equal(f.box.writes, 0);
  assert.ok(f.ticket()?.rv === next, 'Reader ticket not bound to resumed review');
  assert.ok(f.door(), 'Reader return button absent');
}, 30_000);

// The actual answer buttons and commitReviewAction. Only the source read and
// the response store are controlled, so a late write can be distinguished.
async function readingCheck() {
  const { fakeDocument } = await import('./support/fake-dom.mjs');
  const { el } = fakeDocument();
  const { S, api, begin } = session([item('sentence'), { ...item('sentence'), id: 'second' }]);
  const rv = begin();
  const writes = [];
  let read;
  const controls = new Script(
    declaration(corridor, 'renderSentenceRecallControls') + '\nrenderSentenceRecallControls',
  ).runInNewContext({
    S,
    el,
    render: noop,
    focusKanjiReadingReview: noop,
    tx: (_, en) => en,
    biLabel: (tag, cls, _, en) => el(tag, cls, en),
    performance: { now: () => 1 },
    crypto: { randomUUID: api.mintReviewAttemptId },
    commitReviewAction: api.commitReviewAction,
    resolveTeacherSource: () => read.promise,
    assertKanjiPracticeSource: noop,
    sentencePracticeError: (e) => e.message,
    sentencePracticeModule: {
      selectSentencePractice: () => ({ plan: { kind: 'kanji-reading' } }),
      checkSentenceRecall: () => ({ mustRepeat: false }),
      sentenceRecallMode: () => 'kanji-reading',
      appendSentenceResponse: (_, response) => writes.push(response.text),
    },
  });
  function ask(value) {
    const main = el('main');
    controls(main, rv, rv.queue[rv.ix]);
    const field = main.querySelector('#sentence-recall-answer');
    field.value = value;
    field.dispatch('input');
    const button = main.querySelector('#sentence-recall-check');
    assert.equal(button.disabled, false);
    read = Promise.withResolvers();
    return { ...read, done: button.listeners.click[0]() };
  }
  const move = (ix) =>
    api.commitReviewAction(
      rv,
      rv.queue[rv.ix],
      () => ({}),
      () => {
        rv.ix = ix;
      },
    );
  return { ask, move, writes, rv };
}

test('a failed reading check stays on its own card only', async () => {
  const { ask, move, rv, writes } = await readingCheck();
  const current = ask('original');
  current.reject(new Error('changed reading'));
  await current.done;
  assert.equal(rv.sentenceSourceError, 'changed reading');
  assert.equal(rv.revealed, false);
  assert.deepEqual(writes, []);
  await move(1);
  assert.equal(rv.sentenceSourceError, '');
});

test('a late confirmation cannot reveal a card returned to by undo', async () => {
  const { ask, move, rv, writes } = await readingCheck();
  const old = ask('old');
  await move(1);
  await move(0);
  old.resolve();
  await old.done;
  assert.deepEqual(writes, []);
  assert.equal(rv.revealed, false);
});

for (const success of [true, false]) {
  test(
    'a previous source check cannot write or release the new attempt, success=' + success,
    async () => {
      const { ask, move, rv, writes } = await readingCheck();
      const old = ask('old');
      const card = rv.queue[0];
      const id = rv.attemptId;
      await move(1);
      await move(0);
      assert.equal(rv.queue[rv.ix], card);
      assert.notEqual(rv.attemptId, id);
      const fresh = ask('new');
      if (success) old.resolve();
      else old.reject(new Error('old failure'));
      await old.done;
      assert.equal(rv.sentenceSourceChecking, true);
      assert.equal(rv.sentenceSourceError, '');
      assert.equal(rv.revealed, false);
      assert.deepEqual(writes, []);
      fresh.resolve();
      await fresh.done;
      assert.equal(rv.sentenceSourceChecking, false);
      assert.equal(rv.revealed, true);
      assert.deepEqual(writes, ['new']);
    },
  );
}

test('a step falling due cannot take an active sentence response on redraw', async () => {
  const srsCore =
    await import('../prototypes/corridor/vendor/shared-study-engine/client/vendor/srs-core.mjs');
  const active = item('sentence');
  const next = { ...active, id: 'learning' };
  const step = { ...schedule, state: 1, due: new Date(clock).toISOString() };
  const S = { srs: { [key(active)]: schedule, [key(next)]: step } };
  const drawn = new Error('card selected');
  const render = new Script(
    declaration(corridor, 'reviewNextStep') +
      '\n' +
      declaration(corridor, 'renderReview') +
      '\nrenderReview',
  ).runInNewContext({
    S,
    srsCore,
    srsKey,
    Date: FixedDate,
    SRS_LEARN_AHEAD_MS: srsCore.LEARN_AHEAD_MS,
    renderReaderTicket: noop,
    sharedStudyActive: () => false,
    scheduler: {},
    fsrsApi: {},
    srsPauseEvery: () => {
      throw drawn;
    },
  });
  function redraw() {
    assert.throws(
      () => render({ classList: { remove: noop } }),
      (err) => err === drawn,
    );
    return S.review.queue[S.review.ix];
  }
  for (const progress of [
    { sentenceInput: 'とうろく' },
    { sentenceSourceChecking: true },
    { sentenceSourceError: 'unverified' },
  ]) {
    S.review = { queue: [active, next], ix: 0, ...progress };
    assert.equal(redraw(), active);
    assert.equal(S.review.queue[1], next);
    S.review.ix++;
    assert.equal(redraw(), next);
  }
  S.review = { queue: [active, next], ix: 0 };
  assert.equal(redraw(), next, 'without an active response the due learning step wins');
});
