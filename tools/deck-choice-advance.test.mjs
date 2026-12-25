/** A grade moves straight on (the owner's must): in the deck player's four-choice mode a right answer shows 「正解」 for a
 * moment and the next card comes by itself; a wrong answer stays until the learner goes on. And a pick is practice that
 * doesn't count (the owner, 2026-12-22): it never touches the record. The player's own `practise`, `leaveSoon`,
 * `learningCards` and `settle` are lifted from mount.js and run with stand-ins for the page and the clock: no browser. */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { describe, test } from 'vitest';
import * as player from '../prototypes/corridor/decks/player/engine.js';
import { corridorDeclarations } from './corridor-declarations.mjs';

const source = corridorDeclarations('decks/player/mount.js', [
  'RIGHT_SHOWN_MS',
  'leaveSoon',
  'practise',
  'learningCards',
  'settle',
]);

const LEARNING = {
  due: '2026-12-20T00:00:00.000Z',
  state: 1,
  reps: 1,
  lapses: 0,
  stability: 1,
  difficulty: 5,
  elapsed_days: 0,
  scheduled_days: 0,
  learning_steps: 0,
};

function sitting({ queue = ['a', 'b'], state = { cards: {} } } = {}) {
  const timers = [];
  const listeners = new Map();
  const went = [];
  const page = { isConnected: true };
  const ctx = {
    root: { isConnected: true, querySelector: () => page },
    storage: {},
    deck: {
      id: 'd',
      words: queue.map((id) => ({ id: `w-${id}`, term: id, cards: [{ id }] })),
    },
    index: {
      cards: new Map(queue.map((id) => [id, { card: {}, word: { id: `w-${id}`, term: id } }])),
    },
    prefs: { mode: 'choice' },
    state,
  };
  const ui = {
    screen: 'study',
    queue,
    pos: 0,
    shown: 'null',
    revealed: true,
    done: 0,
    right: 0,
    log: [],
    practised: new Set(),
    pass: null,
  };
  const box = vm.createContext({
    ...player,
    ctx,
    ui,
    // the one way into the record: a pick must never come near it
    admitDeckGrade: () => assert.fail('a four-choice pick was graded'),
    writeLedger: () => assert.fail('a four-choice pick was written'),
    buriedToday: () => () => false,
    paint() {},
    window: {
      addEventListener: (type, handler) => listeners.set(type, handler),
      removeEventListener: (type) => listeners.delete(type),
    },
    setTimeout: (run, ms) => timers.push({ run, ms, live: true }),
    clearTimeout: (id) => id && (timers[id - 1].live = false),
    next: (dir) => {
      went.push(dir);
      ui.pos += 1;
    },
  });
  vm.runInContext(`${source}\n;globalThis.practise = practise; globalThis.settle = settle;`, box);
  const tick = () => timers.filter((t) => t.live).forEach((t) => ((t.live = false), t.run()));
  return { ui, page, timers, listeners, went, tick, answer: box.practise, settle: box.settle };
}

describe('four choices', () => {
  test('a right answer goes on by itself, within a second', () => {
    const f = sitting();
    f.answer(true);
    assert.equal(f.timers.length, 1);
    assert.ok(f.timers[0].ms > 0 && f.timers[0].ms <= 1000);
    assert.deepEqual(f.went, [], '「正解」 is shown first');
    f.tick();
    assert.deepEqual(f.went, ['good']);
    assert.equal(f.listeners.size, 0);
  });

  test('a wrong answer waits for the learner', () => {
    const f = sitting();
    f.answer(false);
    assert.equal(f.timers.length, 0);
    assert.deepEqual(f.went, []);
  });

  test('a touch in that moment keeps the answer on screen, and going on by hand never skips a card', () => {
    const touched = sitting();
    touched.answer(true);
    touched.listeners.get('pointerdown')();
    touched.tick();
    assert.deepEqual(touched.went, []);

    const byHand = sitting();
    byHand.answer(true);
    byHand.ui.pos = 1; // 次へ, pressed without a pointer (a screen reader, a script)
    byHand.tick();
    assert.deepEqual(byHand.went, []);
  });

  test('a pick is practice: the record, the word and its due date stay as they were', () => {
    const state = { ...player.normalizeState(null, 'd'), cards: { a: LEARNING } };
    const before = JSON.stringify(state);
    for (const ok of [true, false]) {
      const f = sitting({ state });
      f.answer(ok);
      assert.equal(JSON.stringify(state), before);
      assert.equal(f.ui.undo, null, 'nothing was written, so nothing is offered to take back');
      assert.deepEqual([f.ui.done, f.ui.right, f.ui.log[0].practice], [1, ok ? 1 : 0, true]);
    }
  });

  test('a card answered that way is still due, but is not asked twice in one sitting', () => {
    // a is in a learning step that is due now, the one kind of card a sitting brings straight back
    const f = sitting({ state: { ...player.normalizeState(null, 'd'), cards: { a: LEARNING } } });
    f.settle();
    assert.equal(f.ui.queue[0], 'a');
    f.answer(false);
    f.ui.pos = 1;
    f.settle();
    assert.deepEqual([...f.ui.queue.slice(1)], ['b']);
    f.answer(true);
    f.ui.pos = 2;
    f.settle();
    assert.deepEqual([...f.ui.queue.slice(2)], []);
    assert.equal(f.ui.pause, null);
  });
});
