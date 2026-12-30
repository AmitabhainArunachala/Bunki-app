// Run via the coordinator's private check against the projected source.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const root = resolve('prototypes/corridor');
assert(root, 'SHEET_CORRIDOR must point to a private projected prototypes/corridor');
const code = readFileSync(resolve(root, 'corridor.js'), 'utf8');
const { renderStickyWordFooter, refreshWordFooter } = await import(
  pathToFileURL(resolve(root, 'modules/word-sheet.mjs'))
);
function part(left, right) {
  const a = code.indexOf(left),
    b = code.indexOf(right, a);
  assert(a > 0 && b > a, left);
  return code.slice(a, b);
}

function pressFixture() {
  const node = { t: 'word', id: '山' },
    active = { closest: () => null },
    sheet = { isConnected: true, contains: (el) => el === active };
  const S = { stack: [node] },
    pages = new Map(),
    paint = [],
    callbacks = new Map(),
    events = {},
    mounts = new WeakMap([[sheet, { node }]]);
  let next = 0,
    live = sheet;
  const c = vm.createContext({
    S,
    keptPages: pages,
    wordGlyphMounts: mounts,
    pageTransition: null,
    document: {
      activeElement: active,
      querySelector: () => null,
      getElementById: (id) => (id === 'sheet' ? live : null),
    },
    window: {
      addEventListener: (name, cb) => {
        events[name] = cb;
      },
    },
    requestAnimationFrame: (f) => {
      callbacks.set(++next, f);
      return next;
    },
    cancelAnimationFrame: (n) => callbacks.delete(n),
    pagePrebuilt: null,
    kanjiWorldVisit: null,
    personalHost: null,
    refreshMountedWord: (s) => paint.push(s),
    standingSlip: () => null,
    ladderReturning: null, // no word is on its way back into the text
    render: () => assert.fail('whole render'),
    renderLayer: () => assert.fail('layer redraw'),
  });
  vm.runInContext(
    part('let wordSheetGesture = null;', '// A second redraw') +
      part('function refreshWordSheet(node,', '/* ------------------------------------ D11'),
    c,
  );
  return {
    c,
    events,
    sheet,
    S,
    pages,
    node,
    paint,
    down: (i, key = false) =>
      c.beginWordSheetGesture(
        key
          ? { currentTarget: sheet, target: active, type: 'keydown', key: i }
          : { currentTarget: sheet, target: active, type: 'pointerdown', button: 0, pointerId: i },
        node,
      ),
    up: (i, name = 'pointerup') => events[name]({ type: name, key: i, pointerId: i }),
    arrival: () => c.refreshWordSheet(node),
    dismiss: () => {
      live = null;
      sheet.isConnected = false;
    },
    frame() {
      const batch = [...callbacks.values()];
      callbacks.clear();
      for (const fn of batch) fn();
    },
  };
}

test('all fingers, cancellation, Space and Enter block background commits until the native click', () => {
  for (const key of [' ', 'Enter']) {
    const f = pressFixture();
    f.down(4);
    f.down(9);
    f.down(key, true);
    f.arrival();
    f.arrival();
    f.up(9, 'pointercancel');
    f.up(4);
    f.frame();
    assert.deepEqual(f.paint, []);
    f.up(key, 'keyup');
    f.arrival();
    assert.deepEqual(f.paint, []);
    f.down(10);
    f.frame();
    assert.deepEqual(f.paint, []);
    f.up(10);
    f.frame();
    assert.deepEqual(f.paint, [f.sheet]);
    f.frame();
    assert.equal(f.paint.length, 1);
  }
});

test('Back, nested same-spelling, stale mount and loss of focus never repaint another visit', () => {
  const a = pressFixture();
  a.down(1);
  a.arrival();
  a.up(1);
  a.dismiss();
  a.frame();
  a.arrival();
  assert.deepEqual(a.paint, []);
  const b = pressFixture();
  b.down(1);
  b.arrival();
  b.up(1);
  b.pages.set(b.node, 'old page');
  const other = { ...b.node };
  b.S.stack.push(other);
  b.pages.set(other, 'new page');
  b.c.releaseWordSheetGesture(b.sheet);
  b.frame();
  b.arrival();
  assert.equal(b.pages.has(b.node), false);
  assert.equal(b.pages.get(other), 'new page');
  assert.deepEqual(b.paint, []);
  const d = pressFixture();
  d.down(' ', true);
  d.arrival();
  d.events.blur();
  d.frame();
  assert.deepEqual(d.paint, [d.sheet]);
  const e = pressFixture();
  e.down(1);
  e.arrival();
  e.up(1);
  e.c.releaseWordSheetGesture(e.sheet);
  e.frame();
  assert.deepEqual(e.paint, [], 'even reusing the retained DOM later cannot revive the old press');
});

class Element {
  constructor(tag) {
    this.tag = tag;
    this.attrs = {};
    this.dataset = {};
    this.children = [];
    this.events = {};
    this.detachments = 0;
  }
  get childElementCount() {
    return this.children.length;
  }
  get attributes() {
    return Object.entries(this.attrs).map(([name, value]) => ({ name, value }));
  }
  getAttribute(n) {
    return this.attrs[n] ?? null;
  }
  setAttribute(n, v) {
    this.attrs[n] = String(v);
  }
  removeAttribute(n) {
    delete this.attrs[n];
  }
  hasAttribute(n) {
    return n in this.attrs;
  }
  set className(v) {
    this.setAttribute('class', v);
  }
  get className() {
    return this.getAttribute('class') || '';
  }
  addEventListener(k, f) {
    (this.events[k] ??= []).push(f);
  }
  click() {
    for (const f of this.events.click || []) f({ currentTarget: this });
  }
  append(...items) {
    for (const item of items) this.insertBefore(item, null);
  }
  remove() {
    if (!this.parent) return;
    const a = this.parent.children;
    a.splice(a.indexOf(this), 1);
    this.detachments++;
    this.parent = null;
  }
  insertBefore(item, before) {
    item.remove();
    const i = before ? this.children.indexOf(before) : this.children.length;
    this.children.splice(i, 0, item);
    item.parent = this;
  }
  querySelectorAll(sel) {
    const query = sel.replace(':scope > ', '');
    return this.children.filter((el) =>
      query[0] === '.' ? el.className.split(' ').includes(query.slice(1)) : el.tag === query,
    );
  }
  querySelector(sel) {
    return this.querySelectorAll(sel)[0];
  }
}
test('live footer has exactly one current binding per control after rows grow and actions change', () => {
  const calls = [],
    doc = { createElement: (t) => new Element(t) };
  const make = (i) =>
    renderStickyWordFooter(
      doc,
      {
        surface: '山',
        reading: 'やま',
        contextSentence: 'synthetic-' + i,
        targetTaskKey: i > 1 ? 'T' + i : null,
        currentSignal: i === 3 ? 'unsure' : 'unknown',
      },
      {
        onFamiliarityTap: (data) => calls.push(['signal', i, data]),
        onIntentAction: (data) => calls.push(['intent', i, data]),
        onPracticeOnce: (data) => calls.push(['practice', i, data]),
      },
    );
  const old = make(0),
    [unknown, unsure, known] = old.children[0].children,
    [makeCard, practice] = old.children[1].children;
  for (let i = 1; i <= 3; i++) {
    assert(refreshWordFooter(old, make(i)));
    assert.equal(old.children[0].children[1], unsure);
    assert.equal(old.children[1].children.at(-1), practice);
    for (const button of [unknown, unsure, known, practice]) assert.equal(button.detachments, 0);
  }
  assert.equal(unsure.getAttribute('aria-pressed'), 'true');
  makeCard.click();
  assert.equal(calls.length, 0, 'retired action lost its live binding');
  unsure.click();
  practice.click();
  old.children[1].children[0].click();
  assert.deepEqual(
    calls.map(([name, i]) => [name, i]),
    [
      ['signal', 3],
      ['practice', 3],
      ['intent', 3],
    ],
  );
  assert.equal(calls[0][2].kind, 'unsure');
  assert.equal(calls[0][2].targetTaskKey, 'T3');
  assert.equal(calls[1][2].invoker, practice);
  assert.equal(calls[1][2].contextSentence, 'synthetic-3');
  assert.equal(calls[2][2].type, 'queue-pin');
  assert.equal(calls[2][2].taskKey, 'T3');
});
