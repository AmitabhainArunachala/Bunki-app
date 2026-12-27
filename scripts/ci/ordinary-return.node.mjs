/* global AbortController */
// Only synthetic pages, geometry and a fake history sink. No browser or profile.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source = (path) =>
  readFileSync(new URL('../../prototypes/corridor/' + path, import.meta.url), 'utf8');
const app = source('corridor.js'),
  drift = source('modules/drift.mjs');
const fn = (name, s = app) => {
  const start = s.indexOf('function ' + name + '('),
    end = s.indexOf('\n}', start);
  assert.ok(start >= 0 && end > start, name);
  return s.slice(start, end + 2);
};
const branch = fn('back');
const left = branch.indexOf("    if (S.view === 'reader' && S.readerReturn?.today &&");
const right = branch.indexOf('    // an archive article returns to its stack', left);
assert.ok(left > 0 && right > left);
const extract =
  ['todayPoint', 'restoreTodayPoint', 'rememberTodayReader', 'restoreTodayReader', 'openPassage']
    .map((name) => fn(name))
    .join('\n') +
  '\n' +
  fn('todayUnfinished', drift) +
  '\nfunction step(){\n' +
  branch.slice(left, right) +
  '\n}\n({openPassage,step,todayUnfinished,restoreTodayPoint})';

function harness(sentinel = false) {
  const A = { id: 'A', tokens: [{ s: '前の文' }] },
    B = { id: 'B', tokens: [{ s: '今の文' }] };
  const D = { passages: [A, B], libraryDiscoverable: (r) => !r.withdrawn };
  const S = {
    view: 'tray',
    stack: [],
    readerScroll: 437,
    readerPos: { A: 9, B: 278 },
    revealed: new Set([4]),
    glossed: new Set([6]),
    readerTake: { p: 'A', i: 0 },
    passageId: 'A',
    readerReturn: { view: 'shelf', passageId: 'A' },
    trayFrom: sentinel ? 'reader' : { view: 'reader', scroll: 437 },
  };
  const body = {},
    doc = { body, activeElement: body },
    calls = [],
    listeners = {},
    motions = [];
  const win = {
    scrollY: 203,
    scrollTo(_, y) {
      this.scrollY = y;
    },
    addEventListener(k, f) {
      listeners[k] = f;
    },
  };
  const card = {
    todayReading: { row: B, place: 'title' },
    isConnected: true,
    getBoundingClientRect() {
      return { top: this.top - win.scrollY };
    },
    top: 289,
    getClientRects() {
      return [{}];
    },
    focus(o) {
      assert.equal(o.preventScroll, true);
      doc.activeElement = this;
    },
  };
  const other = { ...card, todayReading: { row: B, place: 'picture' } };
  const hero = {
    isConnected: true,
    querySelectorAll: () => [other, card],
    querySelector: (q) =>
      q === '.today-fresh' ? {} : q === '#page-light-fresh' ? hero.fresh : null,
  };
  doc.querySelector = () => hero;
  const noop = () => {};
  let resize = noop;
  const ctx = {
    S,
    D,
    window: win,
    document: doc,
    AbortController,
    recordEpoch: 12,
    pageEpoch: 0,
    readingVisits: 0,
    roomTransitionUpdating: true,
    readingSourceVisit: null,
    learningSourceVisit: null,
    targetedReadingVisit: -1,
    ResizeObserver: class {
      constructor(f) {
        resize = f;
      }
      observe() {}
      disconnect() {}
    },
    keepScroll: noop,
    stopReadAloud: noop,
    readerPosTimer: 1,
    render() {
      doc.activeElement = body;
    },
    requestAnimationFrame(f) {
      return motions.push(f);
    },
    cancelAnimationFrame: noop,
    clearTimeout: noop,
    setTimeout: noop,
    saveReaderPosition(id, y) {
      calls.push({ id, y });
    },
    passage: () => D.passages.find((r) => r.id === S.passageId),
    plainRecord: (x) => !!x && typeof x === 'object',
    owns: Object.hasOwn,
  };
  const api = runInNewContext(extract, ctx);
  const open = () => api.openPassage('B', { todayDoor: card, returnView: 'tray' });
  return {
    A,
    B,
    S,
    D,
    ctx,
    api,
    doc,
    win,
    card,
    other,
    calls,
    listeners,
    hero,
    open,
    flush() {
      for (const f of motions.splice(0)) f();
    },
    resize() {
      resize();
    },
  };
}
for (const sentinel of [false, true])
  test('A, Today, B, Back, Back using ' + (sentinel ? 'bookmark' : 'menu offset'), () => {
    const { S, win, open, flush, card, doc, api, calls, resize } = harness(sentinel);
    const oldTake = S.readerTake;
    open();
    flush();
    assert.equal(S.passageId, 'B');
    assert.equal(win.scrollY, 278);
    assert.equal(S.revealed.size, 0);
    win.scrollY = 918;
    card.top += 74;
    api.step();
    flush();
    assert.equal(S.view, 'tray');
    assert.equal(doc.activeElement, card);
    assert.deepEqual(calls, [{ id: 'B', y: 918 }]);
    assert.equal(card.getBoundingClientRect().top, 86);
    card.top += 38;
    resize();
    assert.equal(card.getBoundingClientRect().top, 86);
    api.step();
    resize();
    assert.equal(S.view, 'reader');
    assert.equal(S.passageId, 'A');
    assert.equal(S.readerTake, oldTake);
    assert.equal(S.readerReturn.passageId, 'A');
    assert.ok(S.revealed.has(4) && S.glossed.has(6));
    assert.equal(win.scrollY, 437);
  });
test('a removed origin or owner cannot come back through an old detour', () => {
  for (const loss of ['tokens', 'replaced', 'hidden', 'withdrawn', 'epoch']) {
    const { A, S, D, ctx, open, api, calls, flush } = harness();
    open();
    flush();
    if (loss === 'tokens') A.tokens = [...A.tokens];
    else if (loss === 'replaced') D.passages[0] = { ...A };
    else if (loss === 'epoch') ctx.recordEpoch++;
    else A[loss] = true;
    api.step();
    flush();
    if (loss === 'epoch') assert.deepEqual(calls, []);
    else api.step();
    assert.equal(S.view, 'shelf', loss);
  }
});
test('a delayed click rechecks exact catalog membership and owner', () => {
  for (const loss of ['detached', 'replaced', 'owner', 'room']) {
    const { ctx, card, D, S, open } = harness();
    let go;
    ctx.roomTransitionUpdating = false;
    ctx.roomTransition = (f) => {
      go = f;
    };
    open();
    assert.equal(typeof go, 'function');
    ctx.roomTransitionUpdating = true;
    if (loss === 'detached') card.isConnected = false;
    if (loss === 'replaced') D.passages[1] = { ...D.passages[1] };
    if (loss === 'owner') ctx.recordEpoch++;
    if (loss === 'room') S.view = 'shelf';
    assert.equal(go(), false);
    assert.equal(S.passageId, 'A');
    assert.equal(ctx.readingVisits, 0);
  }
});
test('a late fresh button regains its own place unless the learner already moved', () => {
  for (const action of [
    'none',
    'keydown',
    'pointerdown',
    'wheel',
    'focus',
    'owner',
    'sheet',
    'hidden',
  ]) {
    const { api, ctx, doc, card, win, S, hero, flush, listeners, resize } = harness();
    api.restoreTodayPoint({ epoch: 12, y: 60, scroll: 203 });
    flush();
    if (action === 'focus') doc.activeElement = {};
    if (action === 'owner') ctx.recordEpoch++;
    if (action === 'sheet') S.stack.push({});
    if (action === 'hidden') doc.hidden = true;
    listeners[action]?.();
    hero.fresh = card;
    resize();
    assert.equal(doc.activeElement === card, action === 'none', action);
    assert.equal(win.scrollY, action === 'none' ? 229 : 203, action);
  }
});
test('the Back button that was tapped may still hold the focus: Today returns to its place all the same', () => {
  for (const moved of [false, true]) {
    const { api, doc, card, win, hero, flush, resize } = harness();
    doc.activeElement = { id: 'back' };
    api.restoreTodayPoint({ epoch: 12, y: 60, scroll: 203 });
    flush();
    if (moved) doc.activeElement = { id: 'home' };
    hero.fresh = card;
    resize();
    assert.equal(
      win.scrollY,
      moved ? 203 : 229,
      moved ? 'the learner went on' : 'only Back was tapped',
    );
    assert.equal(doc.activeElement === card, !moved);
  }
});
test('the latest real tap wins even after a merge, without admitting retired or duplicate texts', () => {
  const { A, B, S, D, api } = harness();
  D.passages.push(
    { id: 'C', withdrawn: true },
    { id: 'D', private: true },
    { id: 'E', hidden: true },
    { id: 'F' },
    { id: 'F' },
    { id: 'G', published: false },
    { id: 'H' },
  );
  for (const row of D.passages) S.readerPos[row.id] = 512;
  const tap = (id, ts) => [ts, 'tap', 0, 0, id];
  S.obslog = [
    tap('A', 50),
    tap('B', 40),
    tap('A', 20),
    tap('C', 65),
    tap('D', 70),
    tap('E', 80),
    tap('F', 90),
    tap('G', 100),
    tap('H', 500),
    tap('B', Infinity),
  ];
  S.readDone = { H: 100 };
  assert.equal(api.todayUnfinished(), A);
  S.readDone.A = 90;
  assert.equal(api.todayUnfinished(), B);
  S.readerPos.B = 300;
  assert.equal(api.todayUnfinished(), null);
});
