// Local Node fixtures. Exercise the production candidate via its public controls and host seam.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stillIndex, presentChart } from '../../prototypes/corridor/sky/star7/chart-still.mjs';

const synthetic = () => {
  const D = {
    kanji: [['沸'], ['湯'], ['騰'], ['丐']],
    words: [
      ['沸騰', 'bad', '', 1, [0, 2]],
      ['湯', 'ゆ', '', 1, [1]],
      ['沸; 湯', 'ふつ', '', 1, [0]],
      ['沸いた', 'わいた', '', 1, [0]],
      ['沸湯', 'ふっとう', '', 1, [0, 1]],
      ['沸', 'ふつ', '', 1, [0]],
      ['騰', 'とう', '', 1, [2]],
      ['逆', 'さか', '', 1, [0]],
      ['湯湯', 'ゆ', '', 1, [1, 1]],
    ],
  };
  const stars = {
    realms: [
      { i: 0, name: 'people and the body', mark: '人' },
      { i: 1, name: 'speech, heart and mind', mark: '言' },
    ],
    constellations: [
      { i: 0, key: '水', nameJa: 'さんずい', gloss: 'water', realm: 0, label: '水' },
      { i: 1, key: '馬', nameJa: 'うま', gloss: 'horse', realm: 1, label: '馬' },
      { i: 2, key: '古', nameJa: 'ふるい', gloss: 'old', realm: 1, label: '古' },
    ],
    stars: [
      [0, 0, 0, 0, 0, 2],
      [0, 1, 0, 0, 0, 1],
      [1, 0, 0, 0, 0, 2],
      [2, 0, 0, 0, 0, 3],
    ],
    wordsOf: [[0, 2, 3, 4, 5, 7], [1, 8], [0, 6], []],
    hide: [3],
    familyTitles: {
      rows: [
        { key: '水', sign: '氵' },
        { key: '違', sign: '偽' },
      ],
    },
  };
  const readings = {
    沸騰: 'ふっとう',
    湯: 'ゆ',
    '沸; 湯': 'ふつ',
    沸いた: 'わいた',
    沸湯: 'ふっとう',
    沸: 'ふつ; わく',
    騰: '',
    逆: 'さか',
    湯湯: 'ゆ',
  };
  const host = { hasGlyph: (g) => g !== '丐', reading: (k) => readings[k] };
  return { index: stillIndex(D, stars, host), D, stars, host };
};
test('hidden, malformed, one-way, wrong character, unverified family and ambiguous rows cannot open', () => {
  const { D, stars, host, index } = synthetic();
  assert.equal(index.families.size, 2);
  assert.equal(index.families.get(0).sign, '氵');
  assert.equal(index.families.get(1).sign, '馬');
  assert.deepEqual(index.families.get(0).members, [0, 1]);
  assert.equal(index.character(3), null);
  assert.equal(index.word(0).reading, 'ふっとう');
  for (const n of [2, 3, 4, 5, 6, 7, 8]) assert.equal(index.word(n), null, 'word ' + n);
  assert.equal(index.find('フットウ')[0].text, '沸騰');
  assert.equal(stillIndex(D, { ...stars, stars: [] }, host), null);
  assert.equal(stillIndex(D, { ...stars, hide: null }, host), null);
  assert.equal(stillIndex(null, stars, host), null);
  const broken = structuredClone(stars);
  broken.constellations[1].i = 0;
  assert.equal(stillIndex(D, broken, host).character(2), null);
});

class Element {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase();
    this.ownerDocument = doc;
    this.children = [];
    this.attrs = {};
    this.listeners = {};
    this.dataset = {};
    this.className = '';
    this.value = '';
    this.text = '';
    this.open = false;
    this.scrollTop = 0;
    this.scrollLeft = 0;
    this.classList = {
      add: (s) => (this.className += ' ' + s),
      toggle: (s, b) => {
        const c = new Set(this.className.split(/\s+/));
        if (b) c.add(s);
        else c.delete(s);
        this.className = [...c].join(' ');
      },
    };
  }
  get firstElementChild() {
    return this.children[0];
  }
  get isConnected() {
    return this === this.ownerDocument.body || !!this.parentNode?.isConnected;
  }
  append(...nodes) {
    for (const n of nodes) {
      n.parentNode = this;
      this.children.push(n);
    }
  }
  appendChild(n) {
    this.append(n);
    return n;
  }
  replaceChildren(...nodes) {
    for (const n of this.children) n.parentNode = null;
    this.children = [];
    this.text = '';
    this.append(...nodes);
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'class') this.className = String(v);
  }
  getAttribute(k) {
    return this.attrs[k] ?? null;
  }
  get textContent() {
    return this.text + this.children.map((c) => c.textContent).join('');
  }
  set textContent(t) {
    this.replaceChildren();
    this.text = String(t);
  }
  addEventListener(k, f) {
    (this.listeners[k] ??= []).push(f);
  }
  removeEventListener(k, f) {
    this.listeners[k] = this.listeners[k]?.filter((x) => x !== f);
  }
  fire(k, v = {}) {
    const e = {
      target: this,
      currentTarget: this,
      preventDefault() {},
      stopPropagation() {},
      ...v,
    };
    for (const f of this.listeners[k] || []) f(e);
  }
  click() {
    this.focus();
    this.fire('click');
  }
  remove() {
    if (this.parentNode)
      this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
    this.parentNode = null;
  }
  focus() {
    if (this.isConnected) this.ownerDocument.activeElement = this;
  }
  showModal() {
    assert.ok(!this.open);
    this.open = true;
  }
  close() {
    if (this.open) {
      this.open = false;
      this.fire('close');
    }
  }
}
const all = (el) => [el, ...el.children.flatMap(all)];
const many = (el, c) => all(el).filter((e) => e.className.split(/\s+/).includes(c));
function setup(ja = false) {
  const state = { calls: [], sheet: null, owner: true, misses: 0 };
  const { index } = synthetic();
  const doc = {
    createElement: (tag) => new Element(tag, doc),
    getElementById: (id) => (id === 'sheet' ? state.sheet : null),
  };
  const previous = globalThis.MutationObserver;
  globalThis.MutationObserver = class {
    constructor(fn) {
      state.changed = fn;
    }
    observe() {}
    disconnect() {
      state.gone = true;
    }
  };
  const body = (doc.body = doc.createElement('body')),
    gate = doc.createElement('button');
  body.append(gate);
  const host = {
    current: () => state.owner,
    ja,
    gate: () => gate,
    miss: () => state.misses++,
    open: (hit) => {
      state.calls.push(hit);
      if (state.throw) throw Error('blocked');
      return !state.refuse;
    },
  };
  const dispose = presentChart(doc, index, host);
  if (previous === undefined) delete globalThis.MutationObserver;
  else globalThis.MutationObserver = previous;
  const one = (cls) => {
    const e = many(body, cls)[0];
    assert.ok(Boolean(e), cls);
    return e;
  };
  const row = () => one('nc-row');
  const query = one('nc-query'),
    dialog = one('nc-sheet'),
    list = one('nc-list'),
    nav = one('nc-regions');
  const search = (s) => {
    query.value = s;
    query.fire('input');
  };
  return { state, index, doc, body, gate, dispose, one, row, dialog, query, list, nav, search };
}
test('A family is an actual member list. A nested page carries the same focus, membership and return', async () => {
  const { state, index, doc, one, row, dialog, nav, list, gate } = setup(true);
  assert.equal(dialog.getAttribute('aria-label'), '星図');
  assert.equal(index.count(), 0);
  list.scrollTop = 22;
  nav.scrollLeft = 30;
  row().click();
  assert.equal(index.count(), 1);
  assert.equal(state.calls.length, 0);
  assert.equal(dialog.open, true);
  assert.match(list.textContent, /仲間の一覧/u);
  assert.deepEqual(
    many(list, 'nc-glyph').map((el) => el.textContent),
    ['沸', '湯'],
  );
  const target = many(list, 'nc-row')[2];
  list.scrollTop = 19;
  target.click();
  assert.equal(dialog.open, false);
  assert.deepEqual(
    state.calls.map((r) => [r.kind, r.text]),
    [['kanji', '湯']],
  );
  state.sheet = { dataset: { node: 'kanji:湯' } };
  state.changed();
  state.sheet = { dataset: { node: 'word:湯' } };
  state.changed();
  assert.equal(dialog.open, false);
  state.sheet = null;
  state.changed();
  assert.ok(dialog.open);
  assert.equal(doc.activeElement.textContent, '湯漢字');
  assert.equal(list.scrollTop, 19);
  target.click();
  assert.equal(state.calls.length, 1);
  dialog.fire('keydown', { key: 'Escape' });
  assert.ok(dialog.open);
  assert.equal(list.scrollTop, 22);
  assert.equal(nav.scrollLeft, 30);
  assert.ok(doc.activeElement.textContent.includes('さんずい'));
  one('nc-close').click();
  await Promise.resolve();
  assert.equal(state.gone, true);
  assert.ok(doc.activeElement === gate);
});
test('Exact reading survives Refusal, an exception and a second attempt. Empty or stale results cannot open', async () => {
  const { state, doc, dialog, query, list, nav, row, search, dispose } = setup();
  assert.equal(dialog.getAttribute('aria-label'), 'Star chart');
  search('フットウ');
  const old = row();
  search('missing');
  old.click();
  assert.equal(state.calls.length, 0);
  assert.ok(dialog.open);
  search('ふっとう');
  list.scrollTop = 87;
  nav.scrollLeft = 21;
  state.refuse = true;
  row().click();
  await Promise.resolve();
  assert.equal(state.misses, 1);
  assert.ok(dialog.open);
  assert.equal(query.value, 'ふっとう');
  state.refuse = false;
  state.throw = true;
  row().click();
  assert.equal(state.misses, 2);
  assert.ok(dialog.open);
  state.throw = false;
  row().click();
  assert.equal(dialog.open, false);
  state.sheet = { dataset: { node: 'word:沸騰' } };
  state.changed();
  state.sheet = null;
  state.changed();
  await Promise.resolve();
  assert.equal(dialog.open, true);
  assert.equal(query.value, 'ふっとう');
  assert.equal(list.scrollTop, 87);
  assert.equal(nav.scrollLeft, 21);
  assert.equal(doc.activeElement.textContent, '沸騰Word · ふっとう');
  assert.equal(state.calls.at(-1).text, '沸騰');
  assert.equal(state.calls.at(-1).reading, 'ふっとう');
  dispose();
  dispose();
  assert.equal(state.gone, true);
});
test('Superseded opening, a foreign page and late dismissal cannot reopen a shelf', () => {
  for (const departure of ['new owner', 'wrong page']) {
    const { state, dialog, row, search, body } = setup();
    search('沸騰');
    row().click();
    if (departure === 'new owner') state.owner = false;
    else state.sheet = { dataset: { node: 'word:違う' } };
    state.changed();
    state.sheet = null;
    state.changed();
    assert.equal(state.gone, true);
    assert.equal(dialog.open, false);
    assert.equal(many(body, 'nc-sheet').length, 0);
  }
});
test('Read-only shelf may always be dismissed, and the next scene keeps its own controls', async () => {
  const { state, dialog, row, gate, doc } = setup();
  const stale = row();
  dialog.fire('cancel');
  await Promise.resolve();
  stale.click();
  assert.equal(state.gone, true);
  assert.equal(state.calls.length, 0);
  assert.ok(doc.activeElement === gate);
});
