/* global AbortController, Event, EventTarget */
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const app = readFileSync('prototypes/corridor/corridor.js', 'utf8');
function source(name) {
  const i = app.indexOf('function ' + name + '(');
  assert.ok(i > 0, name);
  return app.slice(i, app.indexOf('\n}', i) + 2);
}

test('a return can finish after render, only outside a stacked sheet', () => {
  const body = source('returnFromNavigation');
  assert.match(
    body,
    /render\(\);\s+window.scrollTo\(0, home.scroll\);\s+if \(!home.stack.length\) \{\s+if \(home.scroll > window.scrollY \+ 1\) finishClampedReturn\(home.scroll\);/,
  );
});

function mounted(y = 610) {
  const root = { isConnected: true };
  const document = {
    body: {},
    documentElement: { scrollHeight: 1210 },
    querySelector: (q) => (q === '#app main' ? root : null),
  };
  const pending = new Map(),
    seen = [],
    actions = [];
  let retired = false,
    listener,
    serial = 0,
    frame;
  const S = { view: 'tray', stack: [], passageId: 'sea', navigationDepartures: 9 };
  const win = new EventTarget();
  Object.assign(win, {
    scrollY: y,
    scrollTo(x, requested) {
      actions.push(requested);
      this.scrollY = Math.min(document.documentElement.scrollHeight - 600, requested);
    },
  });
  const model = {
    S,
    window: win,
    document,
    recordEpoch: 8,
    AbortController,
    requestAnimationFrame(fn) {
      frame = fn;
      return 1;
    },
    cancelAnimationFrame() {
      frame = null;
    },
    setTimeout(fn, ms) {
      pending.set(++serial, { fn, ms });
      return serial;
    },
    clearTimeout(id) {
      pending.delete(id);
    },
    ResizeObserver: class {
      constructor(fn) {
        listener = fn;
      }
      observe(node) {
        seen.push(node);
      }
      disconnect() {
        retired = true;
      }
    },
  };
  runInNewContext(source('finishClampedReturn') + '\nfinishClampedReturn(1000)', model);
  return {
    S,
    win,
    model,
    document,
    root,
    seen,
    actions,
    pending,
    get retired() {
      return retired;
    },
    first() {
      frame?.();
    },
    grow(height) {
      document.documentElement.scrollHeight = 600 + height;
      listener?.();
    },
    fire(ms) {
      const task = [...pending.values()].find((t) => t.ms === ms);
      assert.ok(task);
      task.fn();
    },
  };
}

test('delayed content first clamps, then seats, then gains another row through native anchoring', () => {
  const r = mounted();
  assert.deepEqual(r.seen, [r.root, r.document.body]);
  r.first();
  assert.equal(r.win.scrollY, 610);
  r.win.scrollY += 44;
  r.grow(825);
  assert.equal(r.win.scrollY, 825);
  r.grow(1180);
  assert.equal(r.win.scrollY, 1000);
  r.win.scrollY += 44;
  r.grow(1224);
  assert.equal(r.win.scrollY, 1000);
  r.fire(240);
  assert.ok(r.retired);
  assert.equal(r.pending.size, 0);
  r.win.scrollY = 800;
  r.grow(1300);
  assert.equal(r.win.scrollY, 800);
});

for (const type of [
  'pointerdown',
  'touchstart',
  'wheel',
  'keydown',
  'pagehide',
  'visibilitychange',
]) {
  test('a ' + type + ' ends restoration immediately', () => {
    const r = mounted();
    r.win.dispatchEvent(new Event(type));
    r.first();
    r.grow(1300);
    assert.ok(r.retired);
    assert.equal(r.pending.size, 0);
    assert.deepEqual(r.actions, []);
  });
}

for (const [name, change] of Object.entries({
  'different passage': (r) => (r.S.passageId = 'new'),
  'detached main': (r) => (r.root.isConnected = false),
  'new detour': (r) => r.S.navigationDepartures++,
  'different record': (r) => r.model.recordEpoch++,
  'new stack': (r) => (r.S.stack = []),
  'new sheet': (r) => r.S.stack.push({}),
  'new view': (r) => (r.S.view = 'shelf'),
  menu: (r) => (r.S.navOpen = true),
  'hidden document': (r) => (r.document.hidden = true),
  'independent scroll': (r) => (r.win.scrollY = 511),
  expired: (r) => r.fire(3000),
})) {
  test('skip a stale viewport after ' + name, () => {
    const r = mounted();
    change(r);
    r.first();
    r.grow(1440);
    assert.ok(r.retired);
    assert.deepEqual(r.actions, []);
  });
}
test('an already seated document is never watched', () => {
  const r = mounted(1000);
  assert.equal(r.pending.size, 0);
  assert.deepEqual(r.seen, []);
});
