import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const src = readFileSync(
  new URL('../../prototypes/corridor/modules/return.mjs', import.meta.url),
  'utf8',
);
const lift = (n) => {
  const i = src.indexOf('function ' + n + '(');
  assert(i >= 0);
  return src.slice(i, src.indexOf('\n}', i) + 2);
};
function voyage(view, { gate = true, places = false, depth = 0 } = {}) {
  const S = { view, stack: [], driftDepth: depth };
  const changes = [],
    mounted = [];
  let current = null;
  const place = (t) => {
    current = t;
  };
  const chrome = { after: place };
  const root = {
    querySelector(sel) {
      if (sel === ':scope > .scale-thread') return current;
      if (sel === ':scope > .chrome') return chrome;
      throw Error(sel);
    },
    prepend: place,
  };
  const c = {
    root,
    S,
    gateFrame: () => gate,
    placesLayout: () => places,
    revealMountedScaleCurrent: (t) => mounted.push(t),
    // whether the slip drops in is its own check (tools/word-and-kanji-page.test.mjs)
    slipArrives: () => {},
  };
  c.scaleThread = () => {
    const scale = vm.runInContext('scaleName()', c) || (S.stack.length ? 'entry' : null);
    if (!scale) return null;
    return {
      dataset: { scale },
      remove() {
        assert.equal(this, current);
        current = null;
      },
      replaceWith(t) {
        assert.equal(this, current);
        place(t);
      },
    };
  };
  vm.createContext(c);
  vm.runInContext(lift('scaleName') + '\n' + lift('paintRoomScaleThread'), c);
  for (const t of [null, 'sent', 'word', 'kanji', 'radical', 'note', '-', '-', '-', '-', '-']) {
    if (t === '-') S.stack.pop();
    else if (t) S.stack.push({ t });
    const old = current;
    vm.runInContext('paintRoomScaleThread(root)', c);
    if (current) {
      assert.notEqual(current, old);
      assert.equal(current.dataset.scaleRoom, '');
      assert.equal(mounted.at(-1), current);
    }
    changes.push(current?.dataset.scale || null);
  }
  return changes;
}
test('a fixed page never inserts a second row under a room without its own path', () => {
  for (const view of [
    'search',
    'kanjidex',
    'yoji',
    'settings',
    'drift',
    'progress',
    'today',
    'shelf',
    'archive',
    'unknown-room',
  ]) {
    assert.deepEqual(voyage(view), Array(11).fill(null), view);
  }
});
test('rooms which already have a path keep its space and receive a fresh inert rail at every depth', () => {
  for (const [view, config, base] of [
    ['reader', {}, 'article'],
    ['drift', { depth: 2 }, 'sky'],
    ['shelf', { places: true }, 'shelf'],
    ['archive', { gate: false }, 'shelf'],
  ]) {
    assert.deepEqual(
      voyage(view, config),
      [
        base,
        'sentence',
        'word',
        'kanji',
        'part',
        'entry',
        'part',
        'kanji',
        'word',
        'sentence',
        base,
      ],
      view,
    );
  }
});
