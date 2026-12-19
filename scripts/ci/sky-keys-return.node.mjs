import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (name) =>
  readFileSync(new URL('../../prototypes/corridor/' + name, import.meta.url), 'utf8');
function fn(file, name) {
  const i = file.indexOf('function ' + name + '(');
  assert.ok(i >= 0);
  return file.slice(i, file.indexOf('\n}', i) + 2);
}
function rig() {
  const calls = [],
    frames = [];
  const candidate = (id, show) => ({
    isConnected: true,
    matches: () => false,
    closest: () => null,
    getClientRects: () => (show ? [{}] : []),
    getBoundingClientRect: () => ({
      width: 50,
      height: 50,
      left: 4,
      right: 54,
      top: 2,
      bottom: 52,
    }),
    focus(options) {
      assert.ok(options.preventScroll);
      document.activeElement = this;
      calls.push(id);
    },
  });
  const rows = {
    other: [],
    art: [candidate('art', false)],
    read: [candidate('read', true)],
    gate: [candidate('gate', true)],
  };
  const document = {
    activeElement: {},
    documentElement: { hasAttribute: () => false },
    querySelectorAll: (s) => rows[s],
    querySelector: () => null,
  };
  const context = {
    S: { view: 'drift', stack: [], scaleVisit: {} },
    pageEpoch: 0,
    recordEpoch: 0,
    document,
    getComputedStyle: () => ({ visibility: 'visible', opacity: 1 }),
    innerWidth: 320,
    innerHeight: 688,
    requestAnimationFrame: (f) => frames.push(f),
  };
  vm.runInNewContext(fn(read('corridor.js'), 'focusScaleControl'), context);
  return {
    context,
    document,
    rows,
    calls,
    run(primary = 'art', other = ['read', 'gate']) {
      context.focusScaleControl(primary, context.S.scaleVisit, other);
      return () => frames.shift()?.(0);
    },
  };
}
test('first use the real visible star, then read, then its gate when Read is offstage', () => {
  const a = rig();
  const paint = a.run();
  assert.deepEqual(a.calls, []);
  paint();
  assert.deepEqual(a.calls, ['read']);
  const b = rig();
  b.rows.read = [];
  b.run()();
  assert.deepEqual(b.calls, ['gate']);
  const c = rig();
  const later = c.run();
  c.rows.art = c.rows.gate;
  later();
  assert.deepEqual(c.calls, ['gate']);
  const d = rig();
  d.run('read');
  assert.deepEqual(d.calls, ['read']);
});
test('an intervening focus, visit or blocking layer retires every delayed focus claim', () => {
  for (const update of [
    (c) => {
      c.recordEpoch++;
    },
    (c) => {
      c.pageEpoch++;
    },
    (c) => {
      c.S.scaleVisit = {};
    },
    (c) => {
      c.S.view = 'reader';
    },
    (c) => {
      c.document.activeElement = {};
    },
    (c) => {
      c.S.navOpen = true;
    },
    (c) => {
      c.S.stack.push({});
    },
    (c) => {
      c.document.hidden = true;
    },
    (c) => {
      c.document.querySelector = () => ({});
    },
    (c) => {
      c.document.documentElement.hasAttribute = () => true;
    },
  ]) {
    for (const alternatives of [[], ['read']]) {
      const x = rig();
      const later = x.run('art', alternatives);
      update(x.context);
      x.rows.art = x.rows.gate;
      later();
      assert.deepEqual(x.calls, []);
    }
  }
});
test('the native Wall releases its callback before the old opener can start another visit', () => {
  const src = read('poster/poster-app.mjs');
  const i = src.indexOf('function exitWall(');
  assert.ok(i > 0);
  const calls = [],
    ctx = {
      onWallExit() {
        calls.push('return');
        ctx.onWallExit = () => calls.push('second');
      },
      close() {
        calls.push('close');
        ctx.onWallExit = null;
      },
    };
  vm.runInNewContext(src.slice(i, src.indexOf('\n  }', i) + 4), ctx);
  ctx.exitWall();
  assert.deepEqual(calls, ['close', 'return']);
  ctx.exitWall();
  ctx.exitWall();
  assert.deepEqual(calls, ['close', 'return', 'close', 'second', 'close']);
});
