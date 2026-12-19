import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import process from 'node:process';
import { URL } from 'node:url';
import { renderStickyWordFooter } from '../prototypes/corridor/modules/word-sheet.mjs';
const { structuredClone } = globalThis;
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
const path = (f) => new URL('../prototypes/corridor/' + f, import.meta.url);
const text = (f) => readFileSync(path(f), 'utf8');
const helper = path('modules/pinned-word-study.mjs');
const api = existsSync(helper) ? await import(helper.href) : {};
const fn = (k) => {
  assert.equal(typeof api[k], 'function', k + ' required');
  return api[k];
};
const noteGuid = 'nsrs-v-57284f7ddb4a',
  contractId = 'vocabulary.read.v1',
  passageId = 'nn-57284f7ddb-4f01bdf9';
const taskKey = JSON.stringify([noteGuid, contractId, passageId]);
const contentRevision = '0efc649864a29b034e9e7a7bdd74211dea2126b8f0c9537561aadc4d32347574';
const term = '運営',
  reading = 'うんえい',
  id = 'bunki-read-n2-japan-us-chip-fab';
const sample = () => JSON.parse(text('data/articles/' + id + '.json'));
const original = {
  noteGuid,
  contractId,
  passageId,
  taskKey,
  contentRevision,
  term,
  reading,
  module: 'n1',
  player: { deckId: 'n1', cardId: passageId, wordId: 'nn-57284f7ddb' },
  contentReady: true,
};
function source() {
  const p = sample(),
    node = { t: 'word', id: term, from: { passage: id, index: 245 } };
  const row = { t: 'word', id: term, ctx: { p: id, i: 245, scope: 'sent' } };
  const sentence = {
    p,
    index: 245,
    start: 235,
    end: 249,
    quote: p.tokens
      .slice(235, 249)
      .map((t) => t.s)
      .join(''),
  };
  return { node, row, sentence, reading, passageId: id };
}
test('the two hits in the real article are different occurrences', () => {
  const c = source();
  assert.equal(c.sentence.quote, '資金は日本が出し、同社は技術と運営を担う。');
  assert.deepEqual(c.sentence.p.tokens[165], c.sentence.p.tokens[245]);
});
test('Back witness is immutable across later navigation and sense changes', () => {
  const a = source(),
    make = fn('pinnedSourceKey'),
    key = make(a);
  assert.ok(typeof key === 'string' && key);
  assert.equal(make(source()), key);
  const c = source();
  c.node.from.index = c.row.ctx.i = c.sentence.index = 165;
  const ts = c.sentence.p.tokens;
  let start = 165,
    end = 166;
  while (start && ts[start - 1].s !== '。') start--;
  while (end < ts.length && ts[end - 1].s !== '。') end++;
  Object.assign(c.sentence, {
    start,
    end,
    quote: ts
      .slice(start, end)
      .map((t) => t.s)
      .join(''),
  });
  assert.notEqual(make(c), key);
  a.sentence.p.tokens[240].s = '変化';
  assert.notEqual(make(a), key);
});
for (const [name, mutate] of Object.entries({
  'other saved occurrence': (c) => (c.row.ctx.i = 165),
  'other node': (c) => (c.node.from.index = 165),
  'wrong passage': (c) => (c.passageId = 'elsewhere'),
  'missing token': (c) => (c.sentence.p.tokens.length = 245),
  'wrong quote': (c) => (c.sentence.quote = '別の引用'),
  'other token reading': (c) => (c.sentence.p.tokens[245].r = 'べつ'),
  'wrong kept word': (c) => (c.row.id = '別'),
  unkept: (c) => (c.row = null),
}))
  test('source rejects ' + name, () => {
    let c = source();
    mutate(c);
    assert.ok(!fn('pinnedSourceKey')(c));
  });
function fixture() {
  const entry = structuredClone(original);
  const task = { taskKey, contentRevision, head: null, module: 'n1', card: null };
  const projection = { tasks: { [taskKey]: task }, introductions: {}, captures: [], appliedSeq: 1 };
  const intent = { pinnedTaskKeys: [taskKey], excludedTaskKeys: [] };
  const previous = { ...entry, taskKey: 'other', term: '他' };
  const queue = [previous, entry];
  const catalog = [entry];
  const backend = {
    learner: 'mock',
    installation: 'synth',
    queue: () => queue,
    readProjection: () => projection,
    catalogEntries: () => catalog,
    todayAllowance: () => ({ startsAt: 200, endsAt: 800 }),
    restoreAttempt: (a) => a,
  };
  const pinnedStudy = {
    taskKey,
    contentRevision,
    term,
    reading,
    module: 'n1',
    deckId: 'n1',
    isCurrent: () => true,
  };
  const reads = [],
    calls = [];
  const saved = {
    v: 1,
    taskKey,
    practice: false,
    learnAhead: false,
    revealed: true,
    thinkMs: 40,
    savedAt: 300,
    attempt: {
      id: 'existing',
      taskKey,
      mode: 'scored',
      module: 'n1',
      contentRevision,
      parent: null,
      learnAhead: false,
      base: 1,
      hesitation: {},
    },
  };
  const preferences = {
    getItem: (k) => {
      reads.push(k);
      return null;
    },
  };
  let current = null;
  const app = {
    read: () => ({ screen: current ? 'study' : 'home', current }),
    showTask: (e, p, l, s) => {
      calls.push([e, p, l, s]);
      current = { entry: e, attempt: { ...saved.attempt } };
    },
  };
  const opt = {
    pinnedStudy,
    backend,
    catalog,
    intent,
    initialModule: 'n1',
    preferences,
    app,
    now: () => 400,
  };
  return {
    opt,
    entry,
    task,
    projection,
    intent,
    queue,
    catalog,
    backend,
    pinnedStudy,
    reads,
    calls,
    saved,
    preferences,
    app,
  };
}
for (const reuse of [false, true])
  test('ready exact queue member behind unrelated head, resume=' + reuse, async () => {
    const c = fixture();
    if (reuse)
      c.preferences.getItem = (k) => {
        c.reads.push(k);
        return JSON.stringify(c.saved);
      };
    assert.equal(await fn('startPinnedStudy')(c.opt), true);
    assert.deepEqual(c.calls, [[c.entry, false, false, null]]);
    assert.equal(c.calls[0][0], c.entry);
    assert.ok(c.reads.includes('nihongo.pregrade-attempt.v1:mock:synth'));
  });
test('an untouched front of another card yields, its shown answer or its lookup never does', () => {
  for (const [revealed, looked, learnAhead, starts] of [
    [false, false, false, 1],
    [false, false, true, 0],
    [true, false, false, 0],
    [false, true, false, 0],
  ]) {
    const c = fixture(),
      attempt = structuredClone(c.saved.attempt);
    let current = null;
    Object.assign(c.saved, {
      taskKey: 'other',
      revealed,
      thinkMs: revealed ? 40 : null,
      learnAhead,
    });
    Object.assign(c.saved.attempt, { taskKey: 'other', learnAhead });
    c.projection.tasks.other = { ...c.task, taskKey: 'other' };
    c.projection.captures = [{ attemptId: looked ? c.saved.attempt.id : 'elsewhere' }];
    c.app.read = () => ({ screen: current ? 'study' : 'home', current });
    c.app.showTask = (entry, ...rest) => {
      c.calls.push([entry, ...rest]);
      current = { entry, attempt: { ...attempt, id: 'fresh' }, revealed: false };
    };
    c.preferences.getItem = () => JSON.stringify(c.saved);
    assert.equal(fn('startPinnedStudy')(c.opt), starts === 1);
    assert.equal(c.calls.length, starts);
  }
  {
    // the same record without a fault does open: every refusal below is the fault's own
    const c = fixture();
    c.projection.tasks.other = { ...c.task, taskKey: 'other' };
    Object.assign(c.saved, {
      taskKey: 'other',
      revealed: false,
      thinkMs: null,
      attempt: { ...c.saved.attempt, taskKey: 'other' },
    });
    let current = null;
    c.app.read = () => ({ screen: current ? 'study' : 'home', current });
    c.app.showTask = (entry) => {
      current = { entry, attempt: { ...fixture().saved.attempt, id: 'fresh' }, revealed: false };
    };
    c.preferences.getItem = () => JSON.stringify(c.saved);
    assert.equal(fn('startPinnedStudy')(c.opt), true);
  }
  for (const broken of [
    { savedAt: 401 },
    { attempt: { ...fixture().saved.attempt, taskKey: 'other', base: 2 } },
    { v: 2 },
    { taskKey: '' },
    { revealed: 'no' },
    { attempt: { taskKey: 'third' } },
    { attempt: null },
  ]) {
    const c = fixture();
    c.projection.tasks.other = { ...c.task, taskKey: 'other' };
    Object.assign(
      c.saved,
      {
        taskKey: 'other',
        revealed: false,
        thinkMs: null,
        attempt: { ...c.saved.attempt, taskKey: 'other' },
      },
      broken,
    );
    c.preferences.getItem = () => JSON.stringify(c.saved);
    assert.equal(fn('startPinnedStudy')(c.opt), false, JSON.stringify(broken));
    assert.deepEqual(c.calls, [], JSON.stringify(broken));
  }
});
for (const [reason, mutate] of Object.entries({
  'stale after mount': (c) => (c.pinnedStudy.isCurrent = () => false),
  'owner check threw': (c) =>
    (c.pinnedStudy.isCurrent = () => {
      throw Error();
    }),
  'no pin': (c) => (c.intent.pinnedTaskKeys = []),
  excluded: (c) => (c.intent.excludedTaskKeys = [taskKey]),
  introduced: (c) => (c.projection.introductions[taskKey] = {}),
  'existing card': (c) => (c.task.card = {}),
  'not eligible': (c) => c.queue.pop(),
  'catalog missing': (c) => (c.catalog.length = 0),
  'not unique': (c) =>
    c.catalog.push({
      ...original,
      noteGuid: 'alt',
      taskKey: JSON.stringify(['alt', contractId, passageId]),
    }),
  'other reading': (c) => (c.entry.reading = 'ほか'),
  alias: (c) => (c.pinnedStudy.taskKey = 'word:運営'),
  'other contract': (c) => (c.entry.contractId = 'grammar.cloze.v1'),
  'foreign module': (c) => (c.opt.initialModule = 'n2'),
  'malformed binding': (c) => (c.entry.player.cardId = 'else'),
  'wrong queue revision': (c) => (c.queue[1] = { ...c.entry, contentRevision: '0'.repeat(64) }),
  'wrong live revision': (c) => (c.task.contentRevision = '1'.repeat(64)),
  'wrong parent revision': (c) => (c.pinnedStudy.contentRevision = '2'.repeat(64)),
  'read error': (c) =>
    (c.preferences.getItem = () => {
      throw Error();
    }),
  'pending malformed': (c) => (c.preferences.getItem = () => '{'),
  'pending off target': (c) => (c.saved.taskKey = c.saved.attempt.taskKey = 'other'),
  'pending mismatched': (c) => (c.saved.attempt.taskKey = 'wrong'),
  'stale pending': (c) => (c.saved.savedAt = 50),
  'future pending': (c) => (c.saved.savedAt = 500),
  'bad reveal flag': (c) => (c.saved.revealed = 'no'),
  'not restorable': (c) => (c.backend.restoreAttempt = () => null),
  'different restored ID': (c) => (c.backend.restoreAttempt = (a) => ({ ...a, id: 'else' })),
  'existing live attempt': (c) =>
    (c.app.read = () => ({ screen: 'study', current: { entry: c.queue[0] } })),
  'late change': (c) =>
    (c.preferences.getItem = () => {
      c.pinnedStudy.isCurrent = () => false;
      return null;
    }),
}))
  test('zero starts for ' + reason, async () => {
    const c = fixture();
    c.preferences.getItem = () => JSON.stringify(c.saved);
    mutate(c);
    assert.equal(await fn('startPinnedStudy')(c.opt), false);
    assert.deepEqual(c.calls, []);
  });
function footer(pinned, hook) {
  const nodes = [];
  const doc = {
    createElement: (tag) => {
      const e = {
        tag,
        dataset: {},
        childElementCount: 0,
        setAttribute() {},
        append() {
          this.childElementCount++;
        },
        addEventListener(k, f) {
          this[k] = f;
        },
      };
      nodes.push(e);
      return e;
    },
  };
  renderStickyWordFooter(
    doc,
    {
      targetTaskKey: taskKey,
      eligibility: { canStudyNext: !pinned, canUnpin: pinned, canSkip: true },
    },
    { tx: (a, b) => b, onStudyPinned: hook },
  );
  return Object.fromEntries(
    nodes.filter((e) => e.dataset.wordAction).map((e) => [e.dataset.wordAction, e]),
  );
}
test('explicit accessible action does not replace pin, unpin or skip', () => {
  const seen = [],
    hook = (a) => seen.push(a);
  assert.deepEqual(Object.keys(footer(false, hook)).sort(), ['skip', 'study-next']);
  assert.deepEqual(Object.keys(footer(true, undefined)).sort(), ['skip', 'unpin']);
  const buttons = footer(true, hook);
  assert.deepEqual(Object.keys(buttons).sort(), ['skip', 'study-pinned', 'unpin']);
  const b = buttons['study-pinned'];
  assert.equal(b.tag, 'button');
  assert.equal(b.type, 'button');
  assert.equal(b.textContent, 'Study');
  assert.equal(seen.length, 0);
  b.click();
  assert.equal(seen.length, 1);
  assert.equal(seen[0].invoker, b);
  assert.equal(seen[0].taskKey, taskKey);
});
test('real reader to paired player seams, optional in-memory port only', () => {
  const host = text('corridor.js'),
    mount = text('decks/player/shared-mount.mjs'),
    frame = text('decks/player/shared-frame.mjs');
  assert.match(host, /onStudyPinned/);
  assert.match(host, /pinnedStudy/);
  assert.match(host, /modules\/pinned-word-study\.mjs/);
  assert.match(mount, /bunkiStudyPort\s*=\s*Object.freeze\(\{[^}]*pinnedStudy/);
  assert.match(frame, /port\.pinnedStudy/);
  assert.match(frame, /startPinnedStudy\s*\(/);
  assert.doesNotMatch(mount, /searchParams\.set\(['"](?:pinnedStudy|taskKey|contentRevision)/);
  assert.doesNotMatch(
    text('modules/pinned-word-study.mjs'),
    /\.(?:snapshotAttempt|grade|createManualCard|setItem|removeItem|reviewIntent|commitReview|submitGrade)\s*\(/,
  );
});
