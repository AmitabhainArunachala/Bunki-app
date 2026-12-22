/** A grade moves straight on (the owner's must): in the deck player's four-choice mode a right answer shows 「正解」 for a
 * moment and the next card comes by itself; a wrong answer stays until the learner goes on. The player's own `commit`
 * and `leaveSoon` are lifted from mount.js and run with stand-ins for the page and the clock: no browser. */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { describe, test } from 'vitest';
import * as player from '../prototypes/corridor/decks/player/engine.js';
import { corridorDeclarations } from './corridor-declarations.mjs';

const source = corridorDeclarations('decks/player/mount.js', [
  'RIGHT_SHOWN_MS',
  'leaveSoon',
  'commit',
]);

function sitting() {
  const timers = [];
  const listeners = new Map();
  const went = [];
  const page = { isConnected: true };
  const queue = ['a', 'b'];
  const ctx = {
    root: { isConnected: true, querySelector: () => page },
    storage: {},
    deck: { id: 'd' },
    index: { cards: new Map() },
    state: { cards: {} },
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
    pass: null,
  };
  const box = vm.createContext({
    ...player,
    ctx,
    ui,
    mountRequest: 1,
    sittingNow: () => ({}),
    cardMode: () => 'choice',
    admitDeckGrade: async () => ({
      result: 'graded',
      r: { before: ctx.state, state: ctx.state },
    }),
    changeOf: () => ({}),
    askToKeepStorage() {},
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
  vm.runInContext(`${source}\n;globalThis.commit = commit;`, box);
  const tick = () => timers.filter((t) => t.live).forEach((t) => ((t.live = false), t.run()));
  return { ui, page, timers, listeners, went, tick, answer: (r) => box.commit(r, { stay: true }) };
}

describe('four choices', () => {
  test('a right answer goes on by itself, within a second', async () => {
    const f = sitting();
    await f.answer(player.RATINGS.good);
    assert.equal(f.timers.length, 1);
    assert.ok(f.timers[0].ms > 0 && f.timers[0].ms <= 1000);
    assert.deepEqual(f.went, [], '「正解」 is shown first');
    f.tick();
    assert.deepEqual(f.went, ['good']);
    assert.equal(f.listeners.size, 0);
  });

  test('a wrong answer waits for the learner', async () => {
    const f = sitting();
    await f.answer(player.RATINGS.again);
    assert.equal(f.timers.length, 0);
    assert.deepEqual(f.went, []);
  });

  test('a touch in that moment keeps the answer on screen, and going on by hand never skips a card', async () => {
    const touched = sitting();
    await touched.answer(player.RATINGS.good);
    touched.listeners.get('pointerdown')();
    touched.tick();
    assert.deepEqual(touched.went, []);

    const byHand = sitting();
    await byHand.answer(player.RATINGS.good);
    byHand.ui.pos = 1; // 次へ, pressed without a pointer (a screen reader, a script)
    byHand.tick();
    assert.deepEqual(byHand.went, []);
  });
});
