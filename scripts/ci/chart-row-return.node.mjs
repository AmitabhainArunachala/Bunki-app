import test from 'node:test';
import assert from 'node:assert/strict';
import { makeChartShelf } from '../../prototypes/corridor/sky/star7/chart-shelf.mjs';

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

test('during a flat chart visit, next and recent update the route only when requested', () => {
  const doc = { createElement: (tag) => new Element(tag, doc) };
  const body = (doc.body = doc.createElement('body'));
  const signs = ['人', '儿', '女', '言', '心'];
  let next = 1,
    recent = [4, 3];
  const seen = new Set();
  const index = {
    regions: [
      { i: 0, mark: '人', families: [0, 1, 2] },
      { i: 1, mark: '言', families: [3, 4] },
    ],
    families: new Map(
      signs.map((sign, ci) => [ci, { ci, sign, region: ci < 3 ? 0 : 1, members: [ci] }]),
    ),
    next: (r) => (r ? 3 : next),
    seen: (ci) => seen.has(ci),
    count: (r) => (r ? 0 : seen.size),
    recent: () => recent,
    character: (id) => ({ kind: 'kanji', id, ci: id, text: signs[id] }),
  };
  const shelf = makeChartShelf(body, {
    index,
    ja: true,
    pages: true,
    choose(kind, id) {
      assert.equal(kind, 'family');
      seen.add(id);
      next = 2;
      recent = [id, 3];
    },
  });
  const rows = () => many(body, 'nc-row'),
    order = () =>
      many(body, 'nc-glyph')
        .map((e) => e.textContent)
        .join('');
  shelf.show(0);
  const list = many(body, 'nc-list')[0];
  list.scrollTop = 113;
  assert.equal(order(), '儿人女心言');
  const old = rows()[0];
  old.click();
  assert.equal(order(), '儿');
  many(body, 'nc-family-back')[0].click();
  assert.equal(order(), '儿人女心言');
  assert.equal(doc.activeElement, rows()[0]);
  assert.equal(list.scrollTop, 113);
  assert.equal(rows()[0].getAttribute('data-seen'), 'true');
  old.click();
  assert.equal(order(), '儿人女心言');
  rows()[3].click();
  assert.equal(order(), '心');
  shelf.dialog.fire('keydown', { key: 'Escape' });
  assert.equal(order(), '儿人女心言');
  assert.equal(doc.activeElement, rows()[3]);
  many(body, 'nc-mark')[0].click();
  assert.equal(order(), '女人儿心言');
  shelf.close();
  recent = [3];
  next = 0;
  shelf.show(0);
  assert.equal(order(), '人儿女言');
});
