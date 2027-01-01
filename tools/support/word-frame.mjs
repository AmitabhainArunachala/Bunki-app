/* global AbortController */
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect } from 'vitest';

const read = (name) => readFileSync('prototypes/corridor/' + name, 'utf8');
const app = read('corridor.js'),
  rail = read('modules/return.mjs'),
  pins = read('prototype-layer.mjs'),
  voice = read('modules/voice-layer.mjs');
function part(source, first, last) {
  const start = source.indexOf(first),
    end = source.indexOf(last, start);
  if (start < 0 || end < 0) throw Error(first);
  return source.slice(start, end);
}
const fn = (name) => part(app, 'function ' + name + '(', '\n}') + '\n}';

// A committed mutation dirties the layout until the next geometry read or
// paint. A resize delivery has to leave layout alone, even on a wrapped row.
export function openWordFrame({ overflow = 0, speaking = false, trail } = {}) {
  let dirty = false,
    observing = false,
    phase = 'open',
    serial = 0,
    builds = 0,
    draws = 0;
  const counts = {},
    frames = new Map(),
    observers = new Set();
  const write = () => {
    if (observing) throw Error('ResizeObserver loop completed with undelivered notifications.');
    dirty = true;
  };
  const measure = (value) => {
    if (dirty) counts[phase] = (counts[phase] || 0) + 1;
    dirty = false;
    return value;
  };
  const during = (name, action) => {
    const old = phase;
    phase = name;
    try {
      return action();
    } finally {
      phase = old;
    }
  };
  const props = (target = {}) =>
    new Proxy(target, {
      set(o, k, v) {
        write();
        o[k] = v;
        return true;
      },
      deleteProperty(o, k) {
        if (k in o) write();
        return delete o[k];
      },
    });
  const noop = () => {};
  function box(left = 0, top = 0, width = 393, height = 45) {
    const attrs = new Map(),
      vars = new Map();
    let x = 0,
      y = 0;
    return {
      dataset: props(),
      isConnected: true,
      classList: { contains: () => false },
      children: [],
      style: props({
        setProperty(k, v) {
          write();
          vars.set(k, v);
        },
        getPropertyValue: (k) => vars.get(k) || '',
        removeProperty: (k) => vars.delete(k),
      }),
      addEventListener: noop,
      removeEventListener: noop,
      hasAttribute: (k) => attrs.has(k),
      getAttribute: (k) => attrs.get(k),
      setAttribute(k, v) {
        write();
        attrs.set(k, v);
      },
      toggleAttribute(k, on) {
        if (on !== attrs.has(k)) {
          write();
          if (on) attrs.set(k, '');
          else attrs.delete(k);
        }
      },
      querySelector: () => null,
      querySelectorAll: () => [],
      closest: () => null,
      matches: () => false,
      contains: () => false,
      isEqualNode(other) {
        return this === other;
      },
      getBoundingClientRect() {
        return measure({ left, top, width, height, right: left + width, bottom: top + height });
      },
      getClientRects: () => measure([{}]),
      get clientWidth() {
        return measure(width);
      },
      get clientHeight() {
        return measure(height);
      },
      get clientTop() {
        return measure(0);
      },
      get clientLeft() {
        return measure(0);
      },
      get scrollWidth() {
        return measure(width + (this === thread ? overflow : 0));
      },
      get scrollLeft() {
        return measure(x);
      },
      set scrollLeft(v) {
        write();
        x = this.snapLeft?.(v) ?? v;
      },
      get scrollTop() {
        return measure(y);
      },
      set scrollTop(v) {
        write();
        y = v;
      },
    };
  }
  let footerHeight = 109;
  const bar = box(),
    foot = box(0, 550, 393, 109),
    dock = box();
  const back = box(5, 0, 44),
    gate = box(175, 0, 44),
    save = box(319, 0, 70);
  foot.getBoundingClientRect = () => measure({ height: footerHeight });
  bar.querySelector = () => gate;
  bar.querySelectorAll = (q) => (q.includes('button') ? [back, gate, save] : []);
  function makeThread() {
    const strip = box(0, 45, 393, 44);
    const outside = box(12, 45, 44),
      step = box(58, 45, 80);
    strip.dataset.scale = 'word';
    strip.children = [outside, step];
    strip.replaceWith = (next) => {
      strip.isConnected = false;
      next.parentElement = sheet;
      thread = next;
      sheet.childNodes[1] = next;
    };
    strip.querySelector = (q) =>
      q.includes('scale-out') ? outside : q.includes('aria-current') ? step : null;
    step.parentElement = strip;
    step.getAttribute = () => 'step';
    if (trail) {
      const handlers = new Map();
      strip.addEventListener = (type, fn) => handlers.set(type, fn);
      strip.removeEventListener = (type) => handlers.delete(type);
      strip.input = (type) => handlers.get(type)?.();
      const label = (item, start, size) => {
        item.getBoundingClientRect = () =>
          box(
            58 + start * trail.scale - strip.scrollLeft,
            45,
            size * trail.scale,
          ).getBoundingClientRect();
        return item;
      };
      const before = trail.before;
      strip.children = [outside, label(box(), 0, before - 2), label(step, before, 80)];
      if (!trail.last) strip.children.push(label(box(), before + 82, 100));
      // A final word can only reach the sticky edge if the rail grants enough end padding.
      const end = () =>
        58 +
        (before + (trail.last ? 80 : 182)) * trail.scale +
        (parseFloat(strip.style.paddingInlineEnd) || 12);
      Object.defineProperty(strip, 'scrollWidth', { get: () => measure(Math.max(393, end())) });
      strip.snapLeft = (x) => Math.max(0, Math.min(end() - 393, x ? x + trail.snap : 0));
    }
    return strip;
  }
  let thread = makeThread();
  dock.querySelector = () => foot;
  const node = { t: 'word', id: '学校' },
    S = { stack: [node] },
    body = box(),
    html = box(0, 0, 393, 659);
  const root = { parentElement: body },
    trial = box();
  html.dataset.plLang = 'en';
  const sheet = box(0, 0, 393, 659);
  sheet.id = 'sheet';
  thread.parentElement = sheet;
  const select = (q) =>
    q.includes('sheet-bar')
      ? bar
      : q.includes('scale-thread')
        ? thread
        : q.includes('data-word-sheet-footer')
          ? foot
          : q.includes('ws-footer-frame')
            ? dock
            : null;
  sheet.querySelector = select;
  sheet.childNodes = [bar, thread, dock];
  sheet.insertBefore = (item, before) => {
    write();
    draws++;
    sheet.childNodes.splice(
      before ? sheet.childNodes.indexOf(before) : sheet.childNodes.length,
      0,
      item,
    );
  };
  const document = {
    body,
    documentElement: html,
    activeElement: body,
    getElementById: (id) => (id === 'sheet' ? sheet : id === 'bunki-prototype-root' ? root : null),
    querySelector: (q) => (q === '#sheet' ? sheet : null),
    querySelectorAll: () => [],
  };
  const getComputedStyle = (element) =>
    measure({
      position: 'fixed',
      visibility: 'visible',
      flexDirection: 'row',
      columnGap: '2px',
      paddingInlineStart: '12px',
      paddingInlineEnd: element?.style.paddingInlineEnd || '12px',
      getPropertyValue: () => '',
    });
  function requestAnimationFrame(f) {
    const owner = phase;
    frames.set(++serial, () => during(owner, f));
    return serial;
  }
  class ResizeObserver {
    constructor(f) {
      this.f = f;
      observers.add(this);
    }
    observe() {}
    disconnect() {
      observers.delete(this);
    }
  }
  const common = { document, getComputedStyle, ResizeObserver, requestAnimationFrame };
  const pin = runInNewContext(
    part(pins, 'const practiceOnceOpen =', 'function schedule()') + '\nplaceFramePins',
    {
      ...common,
      root,
      schedule: noop,
      rail: trial,
      intro: { hidden: true },
      sheet: { open: false },
      pointing: false,
      lang: () => 'en',
    },
  );
  root.sheetPins = (metrics) => during('pins', () => pin(metrics));
  let data = 'first';
  const composed = runInNewContext(
    '(function(sheet,node){' +
      part(app, 'if (!node.familyExample) enhanceJapaneseProse(sheet);', '\n}') +
      '})',
    { recordEpoch: 1, enhanceJapaneseProse: noop },
  );
  sheet.innerHTML = data;
  composed(sheet, node);
  const ctx = {
    ...common,
    S,
    AbortController,
    window: {
      addEventListener: noop,
      visualViewport: { scale: 1, height: 659, offsetTop: 0, addEventListener: noop },
    },
    cancelAnimationFrame: (id) => frames.delete(id),
    queueMicrotask: noop,
    scaleThread: makeThread,
    sanitizeKanjiFamilyExposure: noop,
    holdRestoredPlace: noop,
    wordGlyphMounts: new WeakMap(),
    keptPages: new Map(),
    pagePrebuilt: null,
    kanjiWorldVisit: null,
    personalHost: null,
    pageTransition: null,
    standingSlip: () => false,
    ladderReturning: null,
    wordSheetGesture: null,
    recordEpoch: 1,
    activatePendingLookupReadings: noop,
    activateKanjiStructure: noop,
    activateKanjiFamily: noop,
    adoptSaveMenuOwner: noop,
    reconcileSheetActionLines: noop,
    indexWordPlaces: () => ({ byKey: new Map(), byElement: new Map() }),
    refreshWordFooter: () => true,
    composePage() {
      builds++;
      const item = {
        remove() {
          write();
          sheet.childNodes.splice(sheet.childNodes.indexOf(item), 1);
        },
      };
      return composed(
        {
          dataset: {},
          innerHTML: data,
          childNodes: [bar, thread, item, dock],
          querySelector: select,
          querySelectorAll: () => [],
          getAttribute: () => '',
        },
        node,
      );
    },
  };
  runInNewContext(
    [
      fn('renderSheet'),
      fn('mountSheetFrame'),
      fn('mountPageEffects'),
      fn('rememberWordPlace'),
      fn('sameSlip'),
      fn('refreshMountedWord'),
      fn('refreshWordSheet'),
      part(rail, 'function threadRest(', 'function paintRoomScaleThread('),
    ].join('\n'),
    ctx,
  );
  for (const [name, owner] of Object.entries({
    mountSheetFrame: 'frame',
    revealMountedScaleCurrent: 'thread',
    refreshMountedWord: 'late',
  })) {
    const real = ctx[name];
    ctx[name] = (...args) => during(owner, () => real(...args));
  }
  const lines = Array.from({ length: 3 }, () => ({
    dataset: props(),
    append(mark) {
      write();
      controls.push(mark);
    },
  }));
  let controls;
  const doc = {
    documentElement: html,
    defaultView: {
      setTimeout: (fn) => requestAnimationFrame(fn),
      requestAnimationFrame,
      getComputedStyle,
    },
    querySelectorAll(q) {
      if (q === 'marks') return controls;
      if (q === 'lines') return lines;
      return speaking && q.includes('.is-speaking') ? [controls[0]] : [];
    },
  };
  const scan = runInNewContext(
    part(
      voice,
      'function mountMarks(root = doc)',
      '/* ------------------------------------------------------------------ the Speak room',
    ) +
      part(voice, 'let scan = 0;', '// the selection button') +
      '\nrescan',
    {
      doc,
      VOICE_CONTROL: 'marks',
      voiceless: () => false,
      isStoredPreview: false,
      manualPassage: false,
      RULES: [{ id: 'example', find: 'lines', read: () => ({ sentences: [{ text: '学校' }] }) }],
      markOf: noop,
      neverHeard: () => false,
      spokenText: noop,
      makeMark: () => box(),
      turnOf: new WeakMap(),
      mountStudyCard: noop,
      mountPracticeOnceAudio: noop,
      readBands: {},
      soonNear: noop,
      spoken: null,
      rgbaOf: () => true,
      groundUp: (control) => control,
      over: noop,
      contrast: (_, control) => (speaking && control === controls[1] ? 2 : 5),
      toneFor: (control) => measure(controls.indexOf(control)),
      applyTone: (control, tone) => control.style.setProperty('--tone', String(tone)),
      FLOOR: { rest: 3 },
      requestAnimationFrame,
    },
  );
  function paint() {
    const pending = [...frames.values()];
    frames.clear();
    for (const f of pending) f();
    dirty = false;
  }
  function settle() {
    for (let i = 0; i < 6 && frames.size; i++) paint();
    expect(frames.size).toBe(0);
  }
  function refresh() {
    during('late', () => ctx.refreshWordSheet(node));
  }
  function deliver() {
    observing = true;
    try {
      for (const observer of observers) observer.f();
    } finally {
      observing = false;
    }
  }
  function finish() {
    if (!bar.hasAttribute('data-pl-bar')) root.sheetPins();
    settle();
    // A newly observed rail gets its first delivery after layout, even if it fits.
    dirty = false;
    deliver();
    settle();
    expect(thread.style.getPropertyValue('--thread-reserve')).toBe('58px');
    controls = [];
    during('voice', scan);
    settle();
    expect(controls).toHaveLength(3);
    expect(controls.every((c) => c.dataset.vtLook === '|')).toBe(true);
    expect(trial.dataset.plCell).toBeTruthy();
    expect(sheet.style.getPropertyValue('--sheet-foot-size')).toBe(footerHeight + 'px');
    const result = { ...counts };
    for (const key of Object.keys(counts)) delete counts[key];
    return result;
  }
  write();
  ctx.mountPageEffects(sheet, node);
  return {
    ctx,
    node,
    sheet,
    box,
    get tones() {
      return controls.map((control) => control.style.getPropertyValue('--tone'));
    },
    finish,
    refresh,
    paint,
    settle,
    change: () => {
      data = 'second';
      footerHeight = 154;
    },
    get draws() {
      return draws;
    },
    get builds() {
      return builds;
    },
    resize() {
      footerHeight += 20;
      deliver();
    },
  };
}
