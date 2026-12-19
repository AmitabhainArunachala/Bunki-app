import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeChartShelf } from '../../prototypes/corridor/sky/star7/chart-shelf.mjs';
class Element {
  constructor(tag, doc) {
    Object.assign(this, {
      tagName: tag.toUpperCase(),
      ownerDocument: doc,
      children: [],
      listeners: {},
      dataset: {},
      attrs: {},
      value: '',
      className: '',
      text: '',
      open: false,
      style: {},
      isConnected: true,
    });
  }
  append(...nodes) {
    for (const n of nodes) {
      if (typeof n === 'string') this.text += n;
      else {
        n.parentNode = this;
        this.children.push(n);
      }
    }
  }
  appendChild(n) {
    this.append(n);
    return n;
  }
  replaceChildren(...nodes) {
    this.text = '';
    this.children = [];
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
    this.text = String(t);
    this.children = [];
  }
  addEventListener(k, f) {
    (this.listeners[k] ??= []).push(f);
  }
  removeEventListener(k, f) {
    this.listeners[k] = this.listeners[k]?.filter((x) => x !== f);
  }
  fire(k, v = {}) {
    let e = { target: this, currentTarget: this, preventDefault() {}, stopPropagation() {}, ...v };
    for (const f of this.listeners[k] || []) f(e);
    this['on' + k]?.(e);
  }
  click() {
    this.fire('click');
  }
  remove() {
    this.isConnected = false;
    if (this.parentNode)
      this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
  }
  focus() {
    this.ownerDocument.activeElement = this;
  }
  scrollIntoView() {}
  scrollTo() {}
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
const many = (el, cls) => all(el).filter((c) => c.className.split(/\s+/).includes(cls));
const one = (el, cls) => {
  const found = many(el, cls)[0];
  assert.ok(found, cls);
  return found;
};
function setup(ja = false) {
  const doc = {
    createElement(tag) {
      return new Element(tag, doc);
    },
  };
  const root = doc.createElement('div'),
    from = doc.createElement('button');
  root.append(from);
  const calls = [];
  const regions = Array.from('人言手水木糸宀一', (mark, i) => ({
    i,
    mark,
    ja: mark + 'の世界',
    en: 'Realm ' + mark,
    families: [i],
  }));
  const families = new Map(
    regions.map((r) => [
      r.i,
      {
        ci: r.i,
        sign: r.mark,
        region: r.i,
        en: 'Family ' + r.mark,
        ja: r.mark + 'の仲間',
        members: [r.i],
      },
    ]),
  );
  const character = (k) => ({ kind: 'kanji', id: k, text: regions[k].mark, ci: k, words: [] });
  const word = { kind: 'word', id: 42, text: '沸騰', reading: 'ふっとう', members: [2, 4] };
  const index = {
    families,
    regions,
    character,
    word: (i) => (i === 42 ? word : null),
    find: (q) => (q === 'ふっとう' ? [word] : q === '水' ? [character(3)] : []),
    next: (r) => (r === 1 ? null : r),
    count: (r) => (r === 1 ? 1 : 0),
    recent: () => [1],
    seen: (i) => i === 1,
    visit: () => assert.fail('browsing never records a visit'),
  };
  const shelf = makeChartShelf(root, { index, ja, choose: (kind, id) => calls.push([kind, id]) });
  return { shelf, root, calls, from, doc };
}
test('all eight regions, glyphs and words are real controls with distinct whole-word routing', () => {
  const { shelf, root, calls, from, doc } = setup();
  shelf.show(3, from);
  assert.equal(shelf.dialog.open, true);
  const regions = one(root, 'nc-regions');
  assert.equal(regions.children.length, 8);
  assert.equal(regions.children[3].getAttribute('aria-pressed'), 'true');
  assert.match(one(root, 'nc-list').textContent, /Family 水/u);
  regions.children[0].click();
  assert.match(one(root, 'nc-list').textContent, /Family 人/u);
  const go = many(root, 'nc-row').find((b) => b.textContent.includes('Family 人'));
  go.click();
  assert.deepEqual(calls, [['family', 0]]);
  assert.equal(shelf.dialog.open, false);
  shelf.show(0, from);
  const q = one(root, 'nc-query');
  q.value = 'ふっとう';
  q.fire('input');
  let hits = many(root, 'nc-row');
  assert.equal(hits.length, 1);
  assert.match(hits[0].textContent, /沸騰/u);
  assert.match(hits[0].textContent, /ふっとう/u);
  hits[0].click();
  assert.deepEqual(calls.at(-1), ['word', 42]);
  shelf.show(3, from);
  q.value = '水';
  q.fire('input');
  one(root, 'nc-row').click();
  assert.deepEqual(calls.at(-1), ['kanji', 3]);
  shelf.show(0, from);
  q.value = 'unmatched';
  q.fire('input');
  assert.equal(many(root, 'nc-row').length, 0);
  assert.ok(one(root, 'nc-list').textContent.length);
  shelf.close();
  assert.equal(doc.activeElement, from);
  shelf.destroy();
  shelf.destroy();
  assert.equal(many(root, 'nc-sheet').length, 0);
  assert.equal(calls.length, 3);
});
test('native dialog, Japanese controls, cancellation and no HTML or storage dependencies', () => {
  const { shelf, root, calls, from } = setup(true);
  shelf.show(1, from);
  assert.equal(shelf.dialog.tagName, 'DIALOG');
  assert.match(root.textContent, /言の仲間/u);
  assert.doesNotMatch(root.textContent, /Family|Realm|visited|Search|Close/iu);
  one(root, 'nc-close').click();
  assert.ok(!shelf.dialog.open);
  assert.deepEqual(calls, []);
  shelf.destroy();
  const s = readFileSync(
    new URL('../../prototypes/corridor/sky/star7/chart-shelf.mjs', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(
    s,
    /innerHTML|insertAdjacentHTML|fetch\s*\(|localStorage|sessionStorage|setInterval|eval\(/u,
  );
});
