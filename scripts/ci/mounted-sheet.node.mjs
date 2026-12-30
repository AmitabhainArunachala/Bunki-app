/* global AbortController */
// Exercise the actual sheet frame with a deterministic layout and event loop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const app = readFileSync('prototypes/corridor/corridor.js', 'utf8');
function actual(name, source = app) {
  const begin = source.indexOf('function ' + name + '('),
    end = source.indexOf('\n}', begin);
  assert.ok(begin >= 0 && end > begin, name);
  return source.slice(begin, end + 2);
}

function exercise({ footerHeight = 138, side = false, desired = 0, max = 3000 } = {}) {
  const events = () => {
    const all = [];
    return {
      addEventListener(name, fn, opts = {}) {
        all.push({ name, fn, opts });
      },
      removeEventListener(name, fn) {
        const i = all.findIndex((e) => e.name === name && e.fn === fn);
        if (i >= 0) all.splice(i, 1);
      },
      fire(name, target) {
        for (const e of all) if (e.name === name && !e.opts.signal?.aborted) e.fn({ target });
      },
      pending() {
        return all.filter((e) => !e.opts.signal?.aborted).map((e) => e.name);
      },
      live() {
        return all.filter((e) => !e.opts.signal?.aborted).length;
      },
    };
  };
  const style = new Map(),
    attrs = new Set(),
    observers = [],
    timers = new Map(),
    raf = new Map(),
    no = () => {};
  let serial = 0,
    top = 0,
    limit = max;
  const rect = (top, height) => ({ top, height, bottom: top + height });
  const box = (y, h) => ({
    y,
    h,
    clientTop: 0,
    scrollTop: 0,
    clientHeight: h,
    getBoundingClientRect() {
      return rect(this.y, this.h);
    },
    contains(el) {
      return el?.inBox === this;
    },
    matches(sel) {
      return sel === ':focus-visible';
    },
    closest() {
      return null;
    },
    dataset: {},
  });
  const bar = box(0, 45),
    thread = box(45, side ? 380 : 44),
    footer = footerHeight ? box(844 - footerHeight, footerHeight) : null;
  thread.flexDirection = side ? 'column' : 'row';
  thread.replaceWith = no;
  const sheet = {
    ...events(),
    isConnected: true,
    contains: (el) => !!el?.inSheet,
    getBoundingClientRect: () => rect(0, 844),
    clientTop: side ? 45 : 89,
    clientHeight: 844 - (side ? 45 : 89) - footerHeight,
    querySelector(sel) {
      if (sel.includes('.sheet-bar')) return bar;
      if (sel.includes('.scale-thread')) return thread;
      if (sel.includes('data-word-sheet-footer')) return footer;
      return null;
    },
    setAttribute: (name) => attrs.add(name),
    toggleAttribute: (name, wanted) => (wanted ? attrs.add(name) : attrs.delete(name)),
    style: {
      setProperty: (key, v) => style.set(key, v),
      getPropertyValue: (key) => style.get(key),
    },
    get scrollTop() {
      return top;
    },
    set scrollTop(y) {
      top = Math.min(limit, Math.max(0, y));
    },
  };
  const node = { t: 'word', sheetScroll: desired };
  const document = { activeElement: null, documentElement: { clientHeight: 844 } };
  const window = {
    ...events(),
    visualViewport: { ...events(), scale: 1, height: 844, offsetTop: 0 },
  };
  const S = { stack: [node], sheetScrollRestore: null, strokes: null };
  const ctx = {
    document,
    window,
    S,
    AbortController,
    setTimeout(callback, delay) {
      timers.set(++serial, { callback, delay });
      return serial;
    },
    clearTimeout: (id) => timers.delete(id),
    wordGlyphMounts: new WeakMap(),
    ResizeObserver: class {
      constructor(cb) {
        this.cb = cb;
        this.parts = [];
        observers.push(this);
      }
      observe(el) {
        this.parts.push(el);
      }
      disconnect() {
        this.disconnected = true;
      }
    },
    requestAnimationFrame: (fn) => {
      raf.set(++serial, fn);
      return serial;
    },
    cancelAnimationFrame: (id) => raf.delete(id),
    getComputedStyle: (el) => el,
    scaleThread: () => thread,
    queueMicrotask: no,
    revealMountedScaleCurrent: no,
    activatePendingLookupReadings: no,
    activateKanjiStructure: no,
    activateKanjiFamily: no,
    adoptSaveMenuOwner: no,
    reconcileSheetActionLines: no,
  };
  vm.runInNewContext(
    [
      actual(
        'holdRestoredPlace',
        readFileSync('prototypes/corridor/modules/word-entry.mjs', 'utf8'),
      ),
      actual('mountSheetFrame'),
      actual('mountPageEffects'),
    ].join('\n'),
    ctx,
  );
  const mount = () => ctx.mountPageEffects(sheet, node);
  mount();
  function flush() {
    const ready = [...raf.values()];
    raf.clear();
    for (const f of ready) f();
  }
  const focus = (y, h = 44, inBox = null) => {
    const el = { ...box(y, h), inSheet: true, inBox };
    document.activeElement = el;
    sheet.fire('focusin', el);
    return el;
  };
  return {
    timers,
    S,
    node,
    bar,
    thread,
    footer,
    sheet,
    style,
    attrs,
    observers,
    window,
    document,
    mount,
    flush,
    focus,
    limit: (n) => {
      limit = n;
    },
  };
}

test('nominal height, wrapped controls, side bookmark, keyboard, pinch and no footer', () => {
  const x = exercise(),
    resize = () => {
      x.observers[0].cb();
      x.flush();
    };
  assert.equal(x.style.get('--sheet-bar-size'), '45px');
  assert.equal(x.style.get('--sheet-path-size'), '44px');
  assert.equal(x.style.get('--sheet-foot-size'), '138px');
  x.footer.h = 196.25;
  x.bar.h = 89;
  resize();
  assert.equal(x.style.get('--sheet-foot-size'), '197px');
  assert.equal(x.style.get('--sheet-bar-size'), '89px');
  x.thread.flexDirection = 'column';
  x.thread.h = 380;
  resize();
  assert.ok(x.attrs.has('data-sheet-side'));
  assert.equal(x.style.get('--sheet-path-size'), '0px');
  x.window.visualViewport.height = 504;
  x.window.visualViewport.fire('resize');
  x.flush();
  assert.equal(x.style.get('--sheet-keys'), '340px');
  x.window.visualViewport.scale = 2;
  resize();
  assert.equal(x.style.get('--sheet-keys'), '0px');
  assert.equal(exercise({ footerHeight: 0 }).style.get('--sheet-foot-size'), '0px');
});

test('body focus below and above the real clip, then a clipped footer action, no churn', () => {
  const x = exercise();
  x.focus(733.25, 46);
  x.flush();
  assert.equal(x.sheet.scrollTop, 77);
  x.focus(55);
  x.flush();
  assert.equal(x.sheet.scrollTop, 40);
  x.focus(525);
  x.flush();
  assert.equal(x.sheet.scrollTop, 40);
  x.focus(836, 44, x.footer);
  x.flush();
  assert.equal(x.footer.scrollTop, 39);
  assert.equal(x.sheet.scrollTop, 40);
  x.focus(800);
  x.document.activeElement = null;
  x.flush();
  assert.equal(x.sheet.scrollTop, 40);
  x.focus(800);
  x.sheet.fire('wheel');
  x.flush();
  assert.equal(x.sheet.scrollTop, 40);
});

test('a newer scroll beats an old return, only an untouched clamp retries', () => {
  for (const [max, next, gesture, expect] of [
    [3000, 334, false, 334],
    [120, 40, false, 40],
    [120, 120, true, 120],
    [120, 120, false, 770],
  ]) {
    const x = exercise({ desired: 770, max });
    x.sheet.scrollTop = next;
    if (gesture) x.sheet.fire('pointerdown');
    x.limit(3000);
    x.flush();
    assert.equal(x.sheet.scrollTop, expect);
  }
});

test('kept page releases only its own visit, including pending focus and clamp work', () => {
  const x = exercise({ desired: 770, max: 120 });
  x.focus(810);
  const former = x.sheet.sheetFrame;
  former.release();
  assert.equal(x.node.sheetScroll, 120);
  // Only the separate scroll-anchor hold may survive the frame's abort.
  assert.deepEqual(x.sheet.pending(), ['wheel', 'pointerdown', 'keydown']);
  assert.equal(x.window.live() + x.window.visualViewport.live(), 0);
  assert.equal(x.timers.size, 1);
  const [hold] = x.timers.values();
  assert.equal(hold.delay, 1500);
  hold.callback();
  assert.equal(x.timers.size, 0);
  assert.equal(x.sheet.live() + x.window.live() + x.window.visualViewport.live(), 0);
  assert.ok(x.observers[0].disconnected);
  x.limit(3000);
  x.mount();
  x.flush();
  assert.equal(x.sheet.scrollTop, 120);
  former.release();
  assert.notEqual(x.sheet.sheetFrame, former);
  assert.ok(x.sheet.sheetFrame);
  x.focus(810);
  x.S.stack.push({});
  x.flush();
  assert.equal(x.sheet.scrollTop, 120);
});

test('the source link reserves its full hit area, including the space below its disclosure', () => {
  const css = readFileSync('prototypes/corridor/corridor.css', 'utf8');
  const links = css.match(/\.dictionary-credit a\s*\{[^}]+\}/g);
  assert.ok(links?.length);
  for (const rule of links) {
    assert.match(rule, /min-height:\s*var\(--tap\)/);
    assert.match(rule, /min-width:\s*var\(--tap\)/);
    assert.doesNotMatch(rule, /margin[^:]*:[^;]*-\d/);
  }
});
