/* global document */
import { test } from 'node:test';
import assert from 'node:assert/strict';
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
    return n;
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
  focus() {}
}
globalThis.document = {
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

const named = (host, cls) =>
  walk(host).find((x) => x.getAttribute('class')?.split(' ').includes(cls));
test('a sealed comparison has no hidden controls. Once requested both sentences share a directly movable light', () => {
  const { host, control, events, states } = start();
  assert.equal(named(host, 'pl-device'), undefined);
  assert.equal(node(host, 'align'), undefined);
  node(host, 'show').click();
  const field = named(host, 'pl-field'),
    root = named(host, 'page-light');
  const all = walk(host),
    range = node(host, 'align');
  assert.ok(
    all.indexOf(field) < all.indexOf(range) &&
      all.indexOf(range) < all.indexOf(named(host, 'pl-leaf')),
  );
  assert.ok(all.indexOf(named(host, 'pl-note')) < all.indexOf(named(host, 'pl-leaf')));
  assert.equal(field.getAttribute('lang'), 'ja');
  assert.equal(named(host, 'pl-device').getAttribute('aria-hidden'), 'true');
  field.getBoundingClientRect = () => ({ width: 250, left: 20, right: 270, height: 120 });
  let held, freed;
  field.setPointerCapture = (i) => (held = i);
  field.releasePointerCapture = (i) => (freed = i);
  const send = (kind, x, extra = {}) =>
    field.fire('pointer' + kind, {
      isPrimary: true,
      button: 0,
      pointerId: 5,
      clientX: x,
      clientY: 40,
      ...extra,
    });
  send('down', 30, { isPrimary: false });
  send('down', 260, { button: 2 });
  assert.equal(range.value, '50');
  send('down', 70);
  assert.equal(range.value, '20');
  assert.equal(held, 5);
  send('move', 245, { pointerId: 8 });
  assert.equal(range.value, '20');
  send('move', 320);
  assert.equal(range.value, '100');
  send('move', 210);
  assert.equal(root.style['--pl-light'], '76%');
  assert.equal(range.value, '76');
  assert.equal(states.at(-1).align, 76);
  assert.equal(states.at(-1).revealed, true);
  send('move', -22);
  assert.equal(range.value, '0');
  send('up', 145);
  assert.equal(range.value, '50');
  assert.equal(freed, 5);
  send('move', 10);
  assert.equal(range.value, '50');
  send('down', 220);
  send('cancel', 25);
  send('move', 270);
  assert.equal(range.value, '80');
  send('down', 95);
  send('move', NaN);
  send('lostpointercapture', 25);
  field.fire('lostpointercapture', { pointerId: 5 });
  send('move', 230);
  assert.equal(range.value, '30');
  assert.equal(events.length, 0);
  const old = states.length;
  control.destroy();
  send('down', 220);
  assert.equal(states.length, old);
});
test('a pressure point also changes which side of both words is lit, including keyboard and stationary buttons', () => {
  const { host } = start({ intent: 'compare' });
  const range = node(host, 'align'),
    root = named(host, 'page-light');
  const mode = () => root.getAttribute('data-light-region');
  assert.equal(mode(), 'word');
  range.value = '21';
  range.fire('input');
  assert.equal(mode(), 'before');
  const stations = walk(host).filter((x) => x.getAttribute('class') === 'pl-station');
  stations[2].click();
  assert.equal(mode(), 'after');
  assert.equal(range.value, '85');
  assert.equal(walk(host).filter((x) => x.getAttribute('aria-pressed') === 'true').length, 1);
});
