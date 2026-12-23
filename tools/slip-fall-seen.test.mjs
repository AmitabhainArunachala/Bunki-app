import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import vm from 'node:vm';
import { expect, test } from 'vitest';

/** The article's slip falls once, and the learner sees it (modules/return.mjs slipArrives). The browser walks in
 * word-and-kanji-page.test.mjs count the falls on a real page, but they meet a stalled machine only by chance: on
 * 2026-12-23 two of them counted no fall. Here the clock, the frames and the browser's own word that a fall has begun
 * are handed in, so each order of events is walked on purpose. */
const source = readFileSync(
  new URL('../prototypes/corridor/modules/return.mjs', import.meta.url),
  'utf8',
);
const from = source.indexOf('const SLIP_DROP_MS');
const code = source.slice(from, source.indexOf('\n}\n', from) + 2);

function room() {
  let now = 1000,
    frames = [],
    slip = null;
  const S = { view: 'reader', passageId: 'a' };
  const context = vm.createContext({
    S,
    performance: { now: () => now },
    requestAnimationFrame: (f) => frames.push(f),
  });
  vm.runInContext(code, context);
  /** One slip: marked as arriving or standing, and how far into its fall it is made to start. */
  const draw = () => {
    const listeners = [];
    const thread = {
      dataset: {},
      style: {},
      addEventListener: (type, f) => type === 'animationstart' && listeners.push(f),
      getAnimations: () =>
        thread.startTime == null
          ? []
          : [{ animationName: 'desk-slip-drop', startTime: thread.startTime }],
      startTime: null,
      tell: (event = {}) =>
        listeners.forEach((f) => f({ target: thread, animationName: 'desk-slip-drop', ...event })),
    };
    context.thread = thread;
    vm.runInContext("slipArrives(thread, 'reader')", context);
    slip = thread;
    return {
      falls: 'slipArrives' in thread.dataset,
      into: -Number.parseInt(thread.style.animationDelay ?? '0', 10) || 0,
    };
  };
  return {
    S,
    draw,
    wait: (ms) => (now += ms),
    leave: () => vm.runInContext("slipArrives(null, 'sky')", context),
    /** A frame draws the slip and its fall begins; the page is told so only at the next frame. */
    frame: () => {
      const due = frames;
      frames = [];
      due.forEach((f) => f(now));
      if ('slipArrives' in slip.dataset) slip.startTime ??= now;
    },
    tell: (event) => slip.tell(event),
  };
}
const top = { falls: true, into: 0 },
  stands = { falls: false, into: 0 };

test('a room drawn again before any frame falls from the top', () => {
  const r = room();
  expect(r.draw()).toEqual(top);
  r.wait(800);
  expect(r.draw()).toEqual(top);
});

test('a machine that stalls right after the first frame, then draws the room again, still shows the fall', () => {
  const r = room();
  r.draw();
  r.frame();
  r.wait(800);
  expect(r.draw()).toEqual(top);
});

test('a room drawn again during the fall carries it on from where it is', () => {
  const r = room();
  r.draw();
  r.frame();
  r.wait(16);
  r.tell();
  r.wait(184);
  expect(r.draw()).toEqual({ falls: true, into: 200 });
});

test('a room drawn again after the slip has landed stands, however late the page was told of the start', () => {
  for (const told of [16, 700]) {
    const r = room();
    r.draw();
    r.frame();
    r.wait(told);
    r.tell();
    r.wait(500);
    expect(r.draw(), `told after ${told} ms`).toEqual(stands);
    expect(r.draw()).toEqual(stands);
  }
  const r = room();
  r.draw();
  r.frame();
  r.wait(700);
  r.tell();
  expect(r.draw(), 'drawn again the moment it is told').toEqual(stands);
});

test('another animation inside the slip does not start its clock', () => {
  const r = room();
  r.draw();
  r.frame();
  r.wait(16);
  r.tell({ target: {}, animationName: 'desk-slip-drop' });
  r.tell({ animationName: 'cut-word' });
  r.wait(800);
  expect(r.draw()).toEqual(top);
});

test('a room left, or another article, is entered afresh', () => {
  const r = room();
  const land = () => {
    r.draw();
    r.frame();
    r.wait(16);
    r.tell();
    r.wait(600);
    expect(r.draw()).toEqual(stands);
  };
  land();
  r.leave();
  expect(r.draw()).toEqual(top);
  land();
  r.S.passageId = 'b';
  expect(r.draw()).toEqual(top);
});
