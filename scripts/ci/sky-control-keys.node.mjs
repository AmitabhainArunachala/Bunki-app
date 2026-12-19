import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const sky = (name) => readFileSync('prototypes/corridor/sky/' + name, 'utf8');
const web = sky('star6/sky-web.js'),
  world = sky('star7/sky-world.js');
const section = (s, a, b) => {
  const p = s.indexOf(a),
    q = s.indexOf(b, p + 1);
  assert.ok(p >= 0 && q > p, a);
  return s.slice(p, q);
};
test('key ownership follows the composed button across the shadow host while retaining the chart, canvas and Escape routes', () => {
  const gate = section(world, 'if (W.nightChart?.key(e)) return;', "if (e.key === 'Escape') {");
  for (const name of ['.tools', '.nc-inlay', '.ui button', '.hint[tabindex]', 'canvas', 'other']) {
    for (const key of ['Enter', 'ArrowUp', 'Escape']) {
      const t = { matches: (q) => q === name, closest: (q) => q.split(', ').includes(name) };
      const call = (chart, owned = true) =>
        runInNewContext('(function(){' + gate + 'return true;})()', {
          e: { key, target: {}, composedPath: () => [t] },
          W: { nightChart: { key: () => chart } },
          wrap: { contains: (r) => owned && t === r },
        });
      assert.equal(call(true), undefined);
      const captures =
        name === '.tools' ||
        name === '.nc-inlay' ||
        name === '.hint[tabindex]' ||
        (name === '.ui button' && key === 'Enter');
      assert.equal(call(false), key !== 'Escape' && captures ? undefined : true, name + key);
      if (name !== '.hint[tabindex]') assert.equal(call(false, false), true);
    }
  }
});
test('the changing edge keeps its controls, honors text composition and reveals focus inside the rail only', () => {
  const S = {
      unbind() {
        this.called = true;
      },
    },
    ev = new Map(),
    state = {},
    root = {};
  const rows = [],
    seen = new Set();
  const tools = {
    setAttribute: (k, v) => (state[k] = v),
    querySelectorAll: () => rows.filter((b) => !b.hidden && !b.disabled),
    scrollTop: 0,
    clientHeight: 88,
    scrollHeight: 220,
    isConnected: true,
    addEventListener: (k, v) => ev.set(k, v),
    removeEventListener: (k, v) => {
      if (v === ev.get(k)) ev.delete(k);
    },
    getRootNode: () => root,
    contains: (b) => rows.includes(b),
    toggleAttribute: (k, v) => (state[k] = v),
    getBoundingClientRect: () => ({ top: 40, bottom: 128, height: 88 }),
    style: { setProperty: (k, v) => (state[k] = v) },
  };
  const add = () => {
    const b = {
      closest: () => b,
      matches: () => true,
      hasAttribute: () => false,
      setAttribute: (k, v) => (b[k] = v),
      focus: (arg) => {
        assert.equal(arg.preventScroll, true);
        root.activeElement = b;
        seen.add(b);
      },
      getBoundingClientRect() {
        const y = 40 + tools.querySelectorAll().indexOf(b) * 44 - tools.scrollTop;
        return { top: y, bottom: y + 44, height: 44 };
      },
    };
    rows.push(b);
    return b;
  };
  const first = add();
  add().hidden = true;
  add().disabled = true;
  const middle = add();
  add();
  add();
  const last = add();
  const start = "tools.setAttribute('role', 'group');";
  const block = section(web, start, 'before?.();') + 'before?.();\n};';
  let prior = false;
  S.unbind = () => {
    prior = true;
  };
  runInNewContext(block, {
    S,
    window: {},
    W: { lens: 'star' },
    tools,
    lensBtn: { star: first, read: middle },
    opt: { lang: 'ja' },
  });
  assert.equal(first['aria-pressed'], 'true');
  assert.equal(middle['aria-pressed'], 'false');
  assert.equal(state.role, 'group');
  assert.equal(state['data-overflow'], true);
  const key = (key, opts = {}) => {
    let yes = false;
    ev.get('keydown')({
      target: root.activeElement,
      key,
      preventDefault() {
        yes = true;
      },
      ...opts,
    });
    return yes;
  };
  root.activeElement = first;
  for (const opts of [
    { isComposing: true },
    { keyCode: 229 },
    { shiftKey: true },
    { ctrlKey: true },
    { altKey: true },
    { metaKey: true },
    { defaultPrevented: true },
  ])
    assert.equal(key('End', opts), false);
  assert.equal(key('Enter'), false);
  assert.equal(key('Tab'), false);
  assert.equal(key('ArrowDown'), true);
  assert.equal(root.activeElement, middle);
  assert.equal(key('End'), true);
  assert.equal(root.activeElement, last);
  assert.equal(tools.scrollTop, 132);
  ev.get('scroll')();
  assert.equal(state['--rail-y'], '53px');
  assert.equal(key('Home'), true);
  assert.equal(root.activeElement, first);
  assert.equal(tools.scrollTop, 0);
  const late = add();
  assert.equal(key('End'), true);
  assert.equal(root.activeElement, late);
  assert.ok(seen.has(late));
  S.unbind();
  assert.equal(ev.size, 0);
  assert.ok(prior);
});
