/* global document */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mountPageLight } from '../../prototypes/corridor/modules/page-light.mjs';
class N {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.listeners = {};
    this.attr = {};
    this.dataset = {};
    this.id = '';
    this.value = '';
    this.style = { setProperty: (k, v) => (this.style[k] = v) };
    this.ownerDocument = globalThis.document;
    this.isConnected = true;
    this._text = '';
  }
  set textContent(v) {
    this._text = String(v);
    this.children = [];
  }
  get textContent() {
    return this._text + this.children.map((n) => n.textContent).join('');
  }
  append(...nodes) {
    this.children.push(
      ...nodes.map((n) => (typeof n === 'string' ? document.createTextNode(n) : n)),
    );
  }
  appendChild(n) {
    this.append(n);
    n.parentNode = this;
    return n;
  }
  remove() {
    if (this.parentNode)
      this.parentNode.children = this.parentNode.children.filter((n) => n !== this);
    this.parentNode = null;
  }
  replaceChildren(...nodes) {
    this._text = '';
    this.children = [];
    this.append(...nodes);
  }
  setAttribute(k, v) {
    this.attr[k] = String(v);
    if (k === 'id') this.id = v;
  }
  getAttribute(k) {
    return this.attr[k] ?? null;
  }
  addEventListener(k, fn) {
    (this.listeners[k] ??= []).push(fn);
  }
  removeEventListener(k, fn) {
    this.listeners[k] = this.listeners[k]?.filter((f) => f !== fn) ?? [];
  }
  fire(k, v = {}) {
    let e = { target: this, currentTarget: this, preventDefault() {}, ...v };
    for (let fn of this.listeners[k] || []) fn(e);
    this['on' + k]?.(e);
  }
  click() {
    this.fire('click');
  }
  focus() {
    document.activeElement = this;
  }
}
globalThis.document = {
  activeElement: null,
  createElement: (t) => new N(t),
  createTextNode: (s) => {
    let n = new N('#text');
    n.textContent = s;
    return n;
  },
};
const walk = (n) => [n, ...n.children.flatMap(walk)];
const node = (n, id) => walk(n).find((x) => x.id === 'page-light-' + id);
const from = {
  passage: 'HIDDEN_A',
  quote: '町から町へ。',
  offset: 3,
  index: 41,
  nth: 0,
  count: 1,
  surface: '町',
  word: '町',
  reading: 'まち',
  level: 'N4',
};
const to = {
  passage: 'HIDDEN_B',
  quote: '🌉街の中の街だった。',
  offset: 6,
  index: 375,
  nth: 0,
  count: 1,
  surface: '街',
  word: '街',
  reading: 'まち',
  level: 'N2',
};
const third = { ...to, passage: 'HIDDEN_C', quote: 'やがて街へ。', offset: 3, index: 93 };
const first = {
  origin: from,
  target: to,
  sourceTitle: 'Old Town',
  targetTitle: 'Kobe',
  key: 'street',
  note: ['重なるところもあります。', 'They can overlap.'],
  title: ['二つのまち', 'Two towns'],
  relation: 'contrast',
  evidence: { origin: 'kept', target: null },
};
const second = {
  ...first,
  target: third,
  targetTitle: 'Bookstore',
  key: null,
  relation: 'repeat',
  note: null,
  title: null,
};
function start(options = {}) {
  const host = new N('div'),
    events = [],
    states = [];
  const opts = {
    language: 'en',
    intent: 'fresh',
    leaves: [first, second],
    onChange: (s) => states.push(s),
    openOccurrence: (a, b) => events.push(['read', a, b]),
    listen: (a, b) => events.push(['hear', a, b]),
    stop: () => events.push(['stop']),
    onClose: () => events.push(['back']),
    ...options,
  };
  const control = mountPageLight(host, opts);
  return { host, control, events, states };
}
test('one plain sentence up front, not even accessible-tree hints or links, no implicit sound', () => {
  const { host, control, events, states } = start();
  const dump = walk(host)
    .map((x) =>
      [x.textContent, x.id, JSON.stringify(x.attr), JSON.stringify(x.dataset), x.title].join(' '),
    )
    .join(' ');
  assert.ok(host.textContent.includes(to.quote));
  assert.doesNotMatch(dump, /HIDDEN|町|まち|Town|Kobe|Bookstore|overlap|やがて|kept/i);
  assert.ok(!walk(host).some((x) => ['MARK', 'RUBY', 'AUDIO', 'INPUT', 'A'].includes(x.tagName)));
  assert.equal(events.length, 0);
  const reveal = node(host, 'show');
  assert.ok(reveal);
  reveal.click();
  assert.ok(host.textContent.includes(from.quote));
  assert.ok(host.textContent.includes(to.quote));
  assert.ok(host.textContent.includes('They can overlap.'));
  assert.ok(host.textContent.includes('まち'));
  assert.deepEqual(
    walk(host)
      .filter((x) => x.tagName === 'MARK')
      .map((x) => x.textContent)
      .sort(),
    ['町', '街'].sort(),
  );
  assert.ok(states.at(-1).revealed);
  assert.ok(!events.some((e) => e[0] === 'hear'));
  assert.doesNotMatch(host.textContent, /HIDDEN/);
  const range = node(host, 'align');
  assert.equal(range.type, 'range');
  range.value = '91';
  range.fire('input');
  assert.equal(states.at(-1).align, 91);
  assert.ok(walk(host).some((x) => x.style['--pl-light'] === '91%'));
  node(host, 'listen-origin').click();
  assert.equal(events.at(-1)[1].index, 41);
  assert.equal(events.at(-1)[2], node(host, 'listen-origin'));
  const next = node(host, 'next');
  next.click();
  assert.equal(events.at(-1)[0], 'stop');
  assert.equal(states.at(-1).index, 1);
  assert.equal(states.at(-1).revealed, false);
  assert.ok(host.textContent.includes(third.quote));
  assert.ok(!host.textContent.includes(from.quote));
  control.destroy();
  let count = events.length;
  next.click();
  reveal.click();
  assert.equal(events.length, count);
});
test('deliberate comparison, exact detour, keyboard and restoring only the same pair', () => {
  let { host, states, events, control } = start({ intent: 'compare', language: 'ja' });
  assert.ok(host.textContent.includes('重なるところもあります。'));
  assert.doesNotMatch(host.textContent, /HIDDEN/);
  let t = node(host, 'read-target');
  t.click();
  let evt = events.at(-1);
  assert.deepEqual(evt.slice(0, 2), ['read', to]);
  assert.equal(evt[2], t.id);
  node(host, 'next').click();
  assert.ok(host.textContent.includes(third.quote));
  let state = states.at(-1);
  assert.equal(state.index, 1);
  assert.equal(state.revealed, true);
  let restored = start({ intent: 'compare', state });
  assert.ok(restored.host.textContent.includes(third.quote));
  let stale = start({ state, leaves: [second, first] });
  assert.ok(!stale.host.textContent.includes(from.quote));
  let wrong = start({ state: { index: 0, align: 72, revealed: true } });
  assert.ok(!wrong.host.textContent.includes(from.quote));
  let range = node(host, 'align');
  assert.ok(range.getAttribute('aria-label'));
  node(host, 'back').click();
  assert.equal(events.at(-1)[0], 'back');
  control.destroy();
});
test('invalid offsets cannot turn into marks and all controls have static, scalable alternatives', () => {
  const broken = start({ intent: 'compare', leaves: [{ ...first, target: { ...to, offset: 0 } }] });
  assert.ok(!node(broken.host, 'read-target'));
  assert.ok(node(broken.host, 'back'));
  assert.ok(!broken.host.textContent.includes(from.quote));
  const css = readFileSync(
    new URL('../../prototypes/corridor/rooms/page-light.css', import.meta.url),
    'utf8',
  );
  assert.match(css, /var\(--ink/);
  assert.match(css, /var\(--ground/);
  assert.match(css, /--pl-light/);
  assert.match(css, /focus-visible/);
  assert.match(css, /28px/);
  assert.match(css, /18px/);
  const code = readFileSync(
    new URL('../../prototypes/corridor/modules/page-light.mjs', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(code, /innerHTML|insertAdjacentHTML|localStorage|fetch\(|speechSynthesis/);
});

test('Page Light offers only playable excerpts and checks the exact anchor again on tap', () => {
  let available = from.passage;
  const { host, events } = start({ canListen: (a) => a.passage === available });
  node(host, 'show').click();
  const origin = node(host, 'listen-origin');
  assert.ok(origin);
  assert.equal(node(host, 'listen-target'), undefined);
  origin.click();
  assert.equal(events.at(-1)[1], from);
  const seen = events.length;
  available = to.passage;
  origin.click();
  assert.equal(events.length, seen);
  assert.equal(node(host, 'listen-origin'), undefined);
});

test('late voiceLayer arrival retires unplayable Page Light listen buttons via syncListen without losing focus', () => {
  let allowed = new Set([from.passage, to.passage]);
  const { host, control, events } = start({ canListen: (a) => allowed.has(a.passage) });
  node(host, 'show').click();
  assert.equal(typeof control.syncListen, 'function');
  const target = node(host, 'listen-target');
  assert.ok(node(host, 'listen-origin'));
  assert.ok(target);
  // Ordinary/paired mode keeps both controls untouched when syncListen runs.
  control.syncListen();
  assert.ok(node(host, 'listen-origin'));
  assert.ok(node(host, 'listen-target'));
  // Focus on a button retired by late stored-preview arrival moves safely to a live element.
  target.focus();
  assert.equal(document.activeElement, target);
  allowed = new Set([from.passage]);
  control.syncListen();
  assert.equal(node(host, 'listen-target'), undefined);
  assert.ok(node(host, 'listen-origin'));
  assert.notEqual(document.activeElement, target);
  assert.ok(walk(host).includes(document.activeElement));
  node(host, 'listen-origin').click();
  assert.equal(events.at(-1)[1], from);
  allowed = new Set();
  control.syncListen();
  assert.equal(node(host, 'listen-origin'), undefined);
  control.destroy();
  assert.doesNotThrow(() => control.syncListen());
});

test('syncListen starts fail-closed, reveals verified originals with displayAnchor in button order, and retires cleanly', () => {
  const filmOrigin = { ...from, quote: '（V4）町から町へ。', offset: 7 };
  const filmLeaf = { ...first, origin: filmOrigin };
  const strip = (a) => ({
    ...a,
    quote: a.quote.replace('（V4）', ''),
    offset: a.quote.replace('（V4）', '').indexOf(a.surface),
  });
  let allowed = new Set();
  const checked = [];
  const { host, control, events } = start({
    leaves: [filmLeaf, second],
    displayAnchor: strip,
    canListen: (a) => {
      checked.push(a.quote);
      return allowed.has(a.passage);
    },
  });
  node(host, 'show').click();
  // Displayed prose hides （V4）, while canListen received the verified original anchor.
  assert.ok(!host.textContent.includes('（V4）'));
  assert.ok(checked.includes('（V4）町から町へ。'));
  assert.equal(node(host, 'listen-origin'), undefined);
  assert.equal(node(host, 'listen-target'), undefined);
  // Layer loads with only origin recorded: syncListen reveals listen-origin in exact order (before next).
  allowed = new Set([filmOrigin.passage]);
  control.syncListen();
  const row = walk(host).find((x) => x.attr.class === 'pl-actions');
  assert.deepEqual(
    row.children.map((x) => x.id),
    [
      'page-light-read-origin',
      'page-light-read-target',
      'page-light-listen-origin',
      'page-light-next',
    ],
  );
  const revealedOrigin = node(host, 'listen-origin');
  assert.equal(revealedOrigin.getAttribute('data-excerpt-idle'), revealedOrigin.textContent);
  // Idempotent syncListen keeps the exact DOM node without duplicating buttons.
  control.syncListen();
  assert.equal(node(host, 'listen-origin'), revealedOrigin);
  // Pressing the revealed button passes the verified original anchor (with （V4）) to listen.
  revealedOrigin.click();
  assert.equal(events.at(-1)[0], 'hear');
  assert.equal(events.at(-1)[1], filmOrigin);
  assert.match(events.at(-1)[1].quote, /（V4）/u);
  // When target also becomes playable, syncListen reveals listen-target between listen-origin and next.
  allowed = new Set([filmOrigin.passage, to.passage]);
  control.syncListen();
  assert.deepEqual(
    row.children.map((x) => x.id),
    [
      'page-light-read-origin',
      'page-light-read-target',
      'page-light-listen-origin',
      'page-light-listen-target',
      'page-light-next',
    ],
  );
  // Retiring the focused origin button shifts focus cleanly to the remaining listen-target button.
  revealedOrigin.focus();
  assert.equal(document.activeElement, revealedOrigin);
  allowed = new Set([to.passage]);
  control.syncListen();
  assert.equal(node(host, 'listen-origin'), undefined);
  assert.equal(document.activeElement, node(host, 'listen-target'));
  // Also verify insertBefore zero-churn insertion path (real browser DOM).
  row.insertBefore = (child, ref) => {
    const i = row.children.indexOf(ref);
    if (i < 0) return row.appendChild(child);
    row.children.splice(i, 0, child);
    child.parentNode = row;
    return child;
  };
  const readOriginBefore = node(host, 'read-origin');
  const nextBefore = node(host, 'next');
  allowed = new Set([filmOrigin.passage, to.passage]);
  control.syncListen();
  assert.deepEqual(
    row.children.map((x) => x.id),
    [
      'page-light-read-origin',
      'page-light-read-target',
      'page-light-listen-origin',
      'page-light-listen-target',
      'page-light-next',
    ],
  );
  assert.equal(node(host, 'read-origin'), readOriginBefore);
  assert.equal(node(host, 'next'), nextBefore);
  control.destroy();
  assert.doesNotThrow(() => control.syncListen());
});

test('a return follows both anchors through a reordered list and refuses an ambiguous or changed pair', () => {
  const reading = start({ intent: 'compare' });
  node(reading.host, 'next').click();
  const slider = node(reading.host, 'align');
  slider.value = '74';
  slider.fire('input');
  const state = reading.states.at(-1);
  const back = start({
    intent: 'compare',
    leaves: [{ ...second, target: { ...third, index: 118 } }, first],
    state,
    focusId: 'page-light-read-target',
  });
  assert.ok(back.host.textContent.includes(third.quote));
  assert.equal(node(back.host, 'align').value, '74');
  assert.equal(document.activeElement, node(back.host, 'read-target'));
  assert.equal(back.states.at(-1).index, 0);
  for (const leaves of [
    [first],
    [second, second],
    [{ ...second, key: 'other' }],
    [{ ...second, relation: 'usage' }],
    [{ ...second, origin: { ...from, offset: 0 } }],
    [{ ...second, target: { ...third, reading: 'がい' } }],
  ]) {
    const stale = start({ intent: 'compare', state, leaves });
    assert.equal(node(stale.host, 'read-target'), undefined);
    assert.ok(node(stale.host, 'back'));
    assert.equal(stale.states.length, 0);
  }
});

test('only an opening and explicit turns advance the current app’s comparisons', () => {
  const recent = [],
    shown = [];
  const enter = (opts) =>
    start({
      intent: 'compare',
      recent,
      onChange(state, selected) {
        if (selected) recent.push(state.identity);
        shown.push(state);
      },
      ...opts,
    });
  let page = enter();
  assert.equal(recent.length, 1);
  assert.ok(page.host.textContent.includes(to.quote));
  const slider = node(page.host, 'align');
  slider.value = '99';
  slider.fire('input');
  const same = enter({ state: shown.at(-1) });
  assert.ok(same.host.textContent.includes(to.quote));
  assert.equal(node(same.host, 'align').value, '99');
  assert.equal(recent.length, 1);
  page = enter();
  assert.ok(page.host.textContent.includes(third.quote));
  assert.equal(node(page.host, 'align').value, '50');
  node(page.host, 'next').click();
  assert.equal(document.activeElement, node(page.host, 'title'));
  assert.equal(recent.length, 3);
  assert.ok(page.host.textContent.includes(to.quote));
  assert.ok(enter().host.textContent.includes(third.quote));
  assert.ok(enter({ recent: [] }).host.textContent.includes(to.quote));
  const plain = enter({ intent: 'fresh' });
  assert.ok(plain.host.textContent.includes(to.quote));
  assert.ok(!plain.host.textContent.includes(from.quote));
});

test('Japanese leads a comparison and the translation hook receives only its two displayed lines', () => {
  const seen = [];
  const englishLine = (_, anchor) => seen.push(anchor);
  const opts = {
    englishLine,
    leaves: [{ ...first, phrases: ['町へ', '街だった'] }, second],
    displayAnchor: (a, phrase) => (phrase ? { ...a, surface: phrase } : a),
  };
  const { host, events } = start({ ...opts, intent: 'compare' });
  assert.deepEqual(
    seen.map((a) => a.surface),
    ['町へ', '街だった'],
  );
  assert.ok(node(host, 'title').textContent.startsWith('町'));
  assert.ok(node(host, 'next').textContent.includes('1 / 2'));
  assert.equal(document.activeElement, node(host, 'title'));
  node(host, 'read-target').click();
  assert.equal(events.at(-1)[1], to);
  node(host, 'next').click();
  assert.deepEqual(seen.slice(2), [from, third]);
  start({ ...opts, intent: 'compare', language: 'ja' });
  const plain = start(opts);
  node(plain.host, 'show').click();
  assert.equal(seen.length, 4);
});

test('a Japanese prompt lets the reader try before opening the explanation, and Back keeps that choice', () => {
  const find = (x, cls) => walk(x.host).find((n) => n.getAttribute('class') === cls);
  const page = start({ intent: 'compare', language: 'en' });
  const question = find(page, 'pl-question');
  assert.equal(question.tagName, 'DETAILS');
  assert.equal(question.open, false);
  assert.equal(question.children[0].tagName, 'SUMMARY');
  assert.equal(find(page, 'pl-pair-title').textContent, first.title[0]);
  assert.equal(find(page, 'pl-pair-title').getAttribute('lang'), 'ja');
  assert.equal(find(page, 'pl-hint').textContent, first.title[1]);
  assert.equal(question.children[1].textContent, first.note[1]);
  const scrolls = [];
  question.scrollIntoView = (options) => scrolls.push(options.block);
  question.open = true;
  question.fire('toggle');
  assert.deepEqual(scrolls, ['nearest']);
  const state = page.states.at(-1);
  assert.equal(state.explained, true);
  const back = start({ intent: 'compare', leaves: [second, first], state, language: 'ja' });
  const restored = find(back, 'pl-question');
  assert.equal(restored.open, true);
  restored.scrollIntoView = question.scrollIntoView;
  restored.fire('toggle');
  assert.deepEqual(scrolls, ['nearest']);
  assert.equal(find(back, 'pl-hint'), undefined);
  assert.equal(find(back, 'pl-note').textContent, first.note[0]);
  node(page.host, 'next').click();
  assert.equal(find(page, 'pl-question'), undefined);
  assert.equal(page.states.at(-1).explained, false);
  question.open = false;
  question.fire('toggle');
  assert.equal(page.states.at(-1).index, 1);
  node(page.host, 'next').click();
  assert.equal(find(page, 'pl-question').open, false);
  const cold = start({ intent: 'fresh', state });
  assert.equal(find(cold, 'pl-question'), undefined);
  assert.equal(cold.host.textContent.includes(first.note[1]), false);
});

test('the slider can reach both ends of unequal sentences without shifting the other line', () => {
  let measure,
    disconnected = 0;
  document.defaultView = {
    scrollTo({ top }) {
      assert.equal(top, 0);
    },
    ResizeObserver: class {
      constructor(callback) {
        measure = callback;
      }
      observe() {}
      disconnect() {
        disconnected++;
      }
    },
  };
  try {
    const { host, control } = start({ intent: 'compare' });
    const strips = walk(host).filter((x) => x.getAttribute('class')?.startsWith('pl-strip '));
    assert.equal(strips.length, 2);
    for (const [i, strip] of strips.entries()) {
      strip.clientWidth = 250;
      strip.children[0].offsetLeft = i === 0 ? -94 : 45;
      Object.assign(strip.children[2], { offsetLeft: 160, offsetWidth: i === 0 ? 36 : 310 });
    }
    measure();
    assert.deepEqual(
      strips.map((s) => [s.style['--pl-left'], s.style['--pl-right']]),
      [
        ['114px', '0px'],
        ['0px', '240px'],
      ],
    );
    const range = node(host, 'align');
    for (const [v, pan] of [
      [50, '0'],
      [0, '1'],
      [15, '1'],
      [85, '-1'],
      [100, '-1'],
    ]) {
      range.value = String(v);
      range.fire('input');
      assert.equal(host.children[0].style['--pl-pan'], pan);
    }
    strips[1].clientWidth = 800;
    measure();
    assert.equal(strips[1].style['--pl-right'], '0px');
    node(host, 'next').click();
    assert.equal(disconnected, 1);
    assert.equal(host.children[0].style['--pl-pan'], '0');
    control.destroy();
    assert.equal(disconnected, 2);
  } finally {
    delete document.defaultView;
  }
});
