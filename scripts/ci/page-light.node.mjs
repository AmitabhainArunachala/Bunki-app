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
  get childElementCount() {
    return this.children.filter((child) => child.tagName !== '#TEXT').length;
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
  // Each sentence owns its read and listen controls. The page turn follows both groups.
  const actionRows = () =>
    walk(host)
      .filter((x) => x.attr.class === 'pl-actions' || x.attr.class === 'pl-turn')
      .map((row) => row.children.map((x) => x.id));
  allowed = new Set([filmOrigin.passage]);
  control.syncListen();
  assert.deepEqual(actionRows(), [
    ['page-light-read-origin', 'page-light-listen-origin'],
    ['page-light-read-target'],
    ['page-light-back', 'page-light-next'],
  ]);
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
  // When the target becomes playable its button appears beside its own passage.
  allowed = new Set([filmOrigin.passage, to.passage]);
  control.syncListen();
  const bothPlayable = [
    ['page-light-read-origin', 'page-light-listen-origin'],
    ['page-light-read-target', 'page-light-listen-target'],
    ['page-light-back', 'page-light-next'],
  ];
  assert.deepEqual(actionRows(), bothPlayable);
  // Retiring the focused origin button shifts focus cleanly to the remaining listen-target button.
  revealedOrigin.focus();
  assert.equal(document.activeElement, revealedOrigin);
  allowed = new Set([to.passage]);
  control.syncListen();
  assert.equal(node(host, 'listen-origin'), undefined);
  assert.equal(document.activeElement, node(host, 'listen-target'));
  // Reinstating the origin preserves the other controls and current focus.
  const listenTargetBefore = node(host, 'listen-target');
  const readOriginBefore = node(host, 'read-origin');
  const nextBefore = node(host, 'next');
  allowed = new Set([filmOrigin.passage, to.passage]);
  control.syncListen();
  assert.deepEqual(actionRows(), bothPlayable);
  assert.equal(node(host, 'listen-target'), listenTargetBefore);
  assert.equal(document.activeElement, listenTargetBefore);
  assert.equal(node(host, 'read-origin'), readOriginBefore);
  assert.equal(node(host, 'next'), nextBefore);
  control.destroy();
  assert.doesNotThrow(() => control.syncListen());
});

for (const language of ['en', 'ja'])
  test(language + ' a reread is named without disclosing the link', () => {
    const { host, control, events, states } = start({
      language,
      reread: true,
      personalized: true,
      leaves: [first],
    });
    assert.equal(
      node(host, 'title').textContent,
      language === 'en' ? 'Read this line again' : 'この一文をもう一度',
    );
    assert.ok(host.textContent.includes(to.quote));
    const text = walk(host)
      .map((n) =>
        [n.textContent, n.id, n.title, JSON.stringify(n.attr), JSON.stringify(n.dataset)].join(' '),
      )
      .join(' ');
    assert.doesNotMatch(text, /HIDDEN|町|まち|Town|Kobe|overlap|kept|復習|覚え/iu);
    assert.equal(events.length, 0);
    assert.equal(states.at(-1).revealed, false);
    assert.ok(!walk(host).some((n) => ['MARK', 'RUBY', 'AUDIO', 'INPUT', 'A'].includes(n.tagName)));
    node(host, 'show').click();
    assert.equal(states.at(-1).revealed, true);
    assert.equal(node(host, 'next'), undefined);
    assert.ok(node(host, 'back'));
    control.destroy();
  });

test('each cited title and gloss opens its own verified passage or word only while mounted', () => {
  const words = [];
  const { host, events, control } = start({
    intent: 'compare',
    openWord: (anchor, button) => words.push([anchor, button]),
  });
  for (const [side, anchor] of [
    ['origin', from],
    ['target', to],
  ]) {
    const cite = node(host, 'cite-' + side);
    const gloss = node(host, 'word-' + side);
    assert.equal(cite.tagName, 'BUTTON');
    assert.equal(gloss.tagName, 'BUTTON');
    assert.ok(gloss.textContent.includes(anchor.surface));
    assert.ok(gloss.textContent.includes(anchor.reading));
    gloss.click();
    assert.deepEqual(words.at(-1), [anchor, gloss]);
    cite.click();
    assert.deepEqual(events.at(-1), ['read', anchor, cite.id]);
  }
  const stale = node(host, 'word-origin');
  control.destroy();
  stale.click();
  assert.equal(words.length, 2);
});
