/* global AbortController, Event, EventTarget */
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const app = readFileSync('prototypes/corridor/corridor.js', 'utf8');
const module = readFileSync('prototypes/corridor/modules/return.mjs', 'utf8');
function source(name, text = app) {
  const i = text.indexOf('function ' + name + '(');
  assert.ok(i > 0, name);
  return text.slice(i, text.indexOf('\n}', i) + 2);
}
const held = `let letPlaceGo = null;\n${source('holdPlace', module)}\n`;

test('a return can finish after render, only outside a stacked sheet', () => {
  const body = source('returnFromNavigation');
  // The clamp moved into the helper, which can now also return to a word door.
  const held = [];
  const finish = runInNewContext(source('finishClampedReturn', module) + '\nfinishClampedReturn', {
    window: { scrollY: 100 },
    holdPlace: (distance) => held.push(distance()),
  });
  for (const target of [NaN, 50, 100, 101, 102]) finish(target);
  assert.deepEqual(held, [2]);
  assert.match(
    body,
    /render\(\);\s+window.scrollTo\(0, home.scroll\);\s+if \(!home.stack.length\) \{[^}]+\}?[^}]+const aligned = [^;]+;\s+if \(!aligned\) finishClampedReturn\(home\.scroll, home\.focus\);/,
  );
});

function mounted(y = 610) {
  const root = { isConnected: true };
  const document = {
    app: {},
    getElementById: (id) => (id === 'app' ? document.app : null),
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
  runInNewContext(
    held + source('finishClampedReturn', module) + '\nfinishClampedReturn(1000)',
    model,
  );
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
  assert.deepEqual(r.seen, [r.root, r.document.app]);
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

/** The article: its marked word stands `under` px below the top of the text, whatever is laid above the text. */
function article({ above = 0, height = 3000, left = { scroll: 377, y: 400 } } = {}) {
  const r = mounted(0);
  const { model, S, win, document } = r;
  const under = left.scroll + left.y;
  const page = { above, drawn: true };
  const word = {
    getClientRects: () => [{}],
    top: () => under + page.above - win.scrollY,
  };
  Object.assign(S, { view: 'reader', stack: [], readerScroll: left.scroll });
  S.readerLine = { passageId: 'sea', scroll: left.scroll, index: 46, y: left.y };
  document.documentElement.scrollHeight = height + above;
  win.scrollY = left.scroll;
  r.actions.length = 0;
  model.scaleLineTop = (token) => token.top();
  model.readerTokenAtIndex = (index) => (index === 46 && page.drawn ? page.redrawn || word : null);
  // mounted() has put holdPlace into this model already
  const back = () =>
    runInNewContext(
      source('readerLineAway', module) +
        source('returnToReaderLine', module) +
        '\nreturnToReaderLine()',
      model,
    );
  const lay = (px) => {
    page.above += px;
    r.grow(document.documentElement.scrollHeight - 600 + px);
  };
  return { ...r, S, win, page, word, back, lay, actions: r.actions, y: () => word.top() };
}

test('Back gives the article its line, not its number, when a notice was laid above the text', () => {
  const r = article({ above: 126 });
  assert.equal(r.y(), 526);
  assert.equal(r.back(), true);
  assert.equal(r.y(), 400);
  assert.equal(r.win.scrollY, 503);
});

test('the line holds while the page grows after Back, until the reader moves', () => {
  const r = article();
  assert.equal(r.back(), true);
  assert.deepEqual(r.actions, [], 'a line that stands where it stood is not touched');
  r.lay(126);
  assert.equal(r.y(), 400);
  r.lay(-23);
  assert.equal(r.y(), 400);
  r.win.dispatchEvent(new Event('wheel'));
  r.lay(80);
  assert.equal(r.y(), 480);
});

test('a scroll that comes without a wheel or a touch ends it too', () => {
  const r = article();
  r.back();
  r.win.scrollY = 900;
  r.win.dispatchEvent(new Event('scroll'));
  r.lay(126);
  assert.equal(r.win.scrollY, 900);
});

test('a phone turned on its side lets the line go', () => {
  const r = article();
  r.win.innerWidth = 390;
  r.back();
  r.win.innerWidth = 844;
  r.lay(-900);
  assert.equal(r.win.scrollY, 377);
  r.lay(126);
  assert.equal(r.win.scrollY, 377);
});

test('an article drawn again is found by its word', () => {
  const r = article({ above: 126 });
  r.page.redrawn = { ...r.word };
  r.word.top = () => assert.fail('the old word is not asked');
  assert.equal(r.back(), true);
  assert.equal(r.win.scrollY, 503);
});

test('the line keeps no element: it would keep its whole old article in memory', () => {
  const r = article();
  r.win.scrollY = 377;
  const line = runInNewContext(source('readerLine', module) + '\nreaderLine(377)', {
    ...r.model,
    S: r.S,
    scaleReaderIndex: () => 46,
    readerTokenAtIndex: () => r.word,
    scaleLineTop: (token) => token.top(),
  });
  assert.deepEqual({ ...line }, { passageId: 'sea', scroll: 377, index: 46, y: 400 });
});

for (const [name, change] of Object.entries({
  'another article': (r) => (r.S.passageId = 'new'),
  'a place given since': (r) => (r.S.readerScroll = 0),
  'a word that is gone': (r) => (r.page.drawn = false),
  'no line': (r) => (r.S.readerLine = null),
})) {
  test('the line says nothing about ' + name, () => {
    const r = article({ above: 126 });
    change(r);
    assert.equal(r.back(), false);
    assert.deepEqual(r.actions, []);
  });
}
