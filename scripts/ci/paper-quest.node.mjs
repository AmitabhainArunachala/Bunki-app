import { setImmediate } from 'node:timers';
// Headless behavior test for the library bookmarks. Visual layout and history require the real host.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mountPaperQuest } from '../../prototypes/corridor/modules/paper-quest.mjs';

const source = (path) =>
  readFileSync(new URL('../../prototypes/corridor/' + path, import.meta.url), 'utf8');
const documents = ['n4-bookshop', 'n3-river', 'n3-nakaima-diary'].map((suffix) =>
  JSON.parse(source('data/articles/bunki-graded-' + suffix + '.json')),
);
const words = ['端', '橋', '箸'];
const ids = documents.map((a) => a.id);
const anchors = ['ページのはしに短い言葉', 'はしの下に小さな看板', 'はしを置いて話を聞き直した'];
const details = ['ここへもう一度行きたい', '渡し場', '友達の表情'];
const wrongs = ['小さな印をつけました', '昔', '宿題の返事を待っていた'];
const ending = 'しかし、違う場所で何度も会うと、その言葉は少しずつ道になります。';
const good = ['pick-0', 'pick-1', 'pick-1'];
const miss = ['pick-1', 'pick-0', 'pick-0'];
const turn = () => new Promise((resolve) => setImmediate(resolve));
class Element {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase();
    this.ownerDocument = doc;
    this.parentNode = null;
    this.children = [];
    this._text = '';
    this.dataset = {};
    this.attributes = {};
    this.handlers = new Map();
    this.className = '';
    this.style = {};
    this.classList = {
      add: (...names) => {
        this.className += ' ' + names.join(' ');
      },
      contains: (name) => this.className.split(/\s+/u).includes(name),
    };
  }
  get textContent() {
    return this._text + this.children.map((c) => c.textContent).join('');
  }
  set textContent(v) {
    this.replaceChildren();
    this._text = String(v);
  }
  setAttribute(a, b) {
    this.attributes[a] = String(b);
    if (a === 'data-pq') this.dataset.pq = String(b);
    if (['class', 'type', 'lang'].includes(a)) this[a === 'class' ? 'className' : a] = String(b);
  }
  getAttribute(a) {
    return this.attributes[a] ?? null;
  }
  append(...nodes) {
    for (const n of nodes) {
      const el = typeof n === 'string' ? this.ownerDocument.createTextNode(n) : n;
      el.parentNode = this;
      this.children.push(el);
    }
  }
  appendChild(el) {
    this.append(el);
    return el;
  }
  remove() {
    if (this.parentNode) this.parentNode.children.splice(this.parentNode.children.indexOf(this), 1);
    this.parentNode = null;
  }
  replaceChildren(...nodes) {
    for (const c of this.children) c.parentNode = null;
    this.children = [];
    this._text = '';
    this.append(...nodes);
  }
  addEventListener(name, fn) {
    this.handlers.set(name, fn);
  }
  removeEventListener(name, fn) {
    if (this.handlers.get(name) === fn) this.handlers.delete(name);
  }
  click() {
    if (this.disabled) return;
    const e = { currentTarget: this, target: this, preventDefault() {} };
    (this.handlers.get('click') ?? this.onclick)?.call(this, e);
  }
  get isConnected() {
    return this === this.ownerDocument.root || !!this.parentNode?.isConnected;
  }
  contains(el) {
    return all(this).includes(el);
  }
  focus() {
    this.ownerDocument.activeElement = this;
  }
}
function all(el) {
  return [el, ...el.children.flatMap(all)];
}
const get = async (id) => structuredClone(documents[ids.indexOf(id)]);
function mount(options = {}) {
  const doc = {
    createElement: (tag) => new Element(tag, doc),
    createTextNode: (t) => {
      const el = new Element('text', doc);
      el.textContent = t;
      return el;
    },
  };
  const root = (doc.root = new Element('div', doc));
  const events = { opened: [], finished: [], closed: 0, changes: [] };
  const game = mountPaperQuest(root, {
    language: 'bi',
    getArticle: get,
    onClose: () => {
      events.closed++;
    },
    onChange: (value) => events.changes.push(structuredClone(value)),
    openOccurrence: (value) => events.opened.push(structuredClone(value)),
    onFinish: (value) => events.finished.push(structuredClone(value)),
    ...options,
  });
  const by = (key) => all(root).find((el) => el.dataset.pq === key);
  const button = (key) => {
    const el = by(key);
    assert.ok(el, 'Missing button ' + key + ' in ' + root.textContent);
    assert.equal(el.tagName, 'BUTTON');
    assert.equal(el.type, 'button');
    assert.ok(el.textContent.trim() || el.getAttribute('aria-label'));
    return el;
  };
  const click = (key) => button(key).click();
  const ui = () =>
    root.textContent +
    all(root)
      .map((el) => (el.title || '') + (el.getAttribute('aria-label') || ''))
      .join('');
  return { root, game, events, button, click, ui, by };
}

test('three independent books, follow side paths, exact source links, reversible ending, no stale reward', async () => {
  const h = mount();
  await turn();
  assert.ok(h.root.textContent.includes('三枚のしおり'));
  assert.ok(h.root.textContent.includes('Three Lost Bookmarks'));
  assert.ok(all(h.root).some((el) => el.classList.contains('paper-quest')));
  assert.ok(all(h.root).some((el) => el.lang === 'ja'));
  assert.ok(
    all(h.root).some((el) => el.getAttribute('aria-live') || el.getAttribute('role') === 'status'),
  );
  assert.doesNotMatch(h.ui(), /[端箸橋]|bunki-|\.json/u);
  for (const i of [0, 2, 1]) {
    if (i !== 0) h.click('tab-' + i);
    assert.ok(h.ui().includes(anchors[i]), h.ui());
    assert.ok(!h.ui().includes(words[i]));
    assert.ok(!h.by('source'));
    assert.ok(!h.ui().includes(details[i]));
    const before = h.ui();
    h.click(miss[i]);
    assert.notEqual(h.ui(), before);
    assert.ok(h.ui().includes(wrongs[i]));
    assert.ok(!h.ui().includes(words[i]));
    assert.equal(h.events.finished.length, 0);
    assert.ok(!h.by('source'));
    const right = h.button(good[i]);
    right.click();
    right.click();
    assert.ok(h.ui().includes(words[i]) && h.ui().includes(details[i]), h.ui());
    assert.ok(h.ui().includes(documents[i].title));
    h.click('source');
    const link = h.events.opened.at(-1);
    assert.equal(link.id, ids[i]);
    assert.equal(link.index, [66, 97, 400][i]);
    assert.equal(h.events.finished.length, i === 1 ? 1 : 0);
  }
  assert.equal(h.events.opened.length, 3);
  assert.ok(h.ui().includes(ending));
  assert.ok(h.ui().includes('雨の日の古本屋'));
  assert.deepEqual(
    h.events.finished[0].map(({ id, index }) => [id, index]),
    ids.map((id, i) => [id, [66, 97, 400][i]]),
  );
  assert.deepEqual(h.events.changes.at(-1), h.game.snapshot());
  const state = JSON.parse(JSON.stringify(h.game.snapshot()));
  h.game.destroy();
  const b = mount({ state, language: 'ja' });
  await turn();
  assert.ok(b.ui().includes(ending));
  assert.ok(!b.ui().includes('Three Lost Bookmarks'));
  assert.equal(b.events.finished.length, 0);
  b.click('tab-0');
  b.click('source');
  assert.equal(b.events.opened[0].index, 66);
  b.click('again');
  assert.doesNotMatch(b.ui(), /[端箸橋]/u);
  assert.ok(!b.ui().includes(ending));
  b.click('close');
  assert.equal(b.events.closed, 1);
});

test('changing the order changes the open page, unfinished state reopens that page, indexes are rediscovered from text', async () => {
  const h = mount({
    language: 'en',
    getArticle: async (id) => {
      const d = await get(id);
      d.tokens.unshift({ s: '端', r: 'はし' }, { s: '。' });
      return d;
    },
  });
  await turn();
  assert.ok(h.ui().includes('Three Lost Bookmarks'));
  h.click('pick-0');
  h.click('source');
  assert.equal(h.events.opened[0].index, 68);
  h.click('tab-2');
  const state = structuredClone(h.game.snapshot());
  assert.ok(h.ui().includes(anchors[2]));
  h.game.destroy();
  const fresh = mount({ state });
  await turn();
  assert.ok(fresh.ui().includes(anchors[2]));
  fresh.click('tab-0');
  fresh.click('source');
  assert.equal(fresh.events.opened[0].index, 66);
  assert.ok(!fresh.ui().includes(ending));
});

test('wrong file, changed reading, changed sentence or repeated anchor blocks the jump, with a way out and a retry', async () => {
  for (const breakIt of [
    (d) => {
      d.id = ids[1];
    },
    (d) => {
      d.tokens[66].r = 'たん';
    },
    (d) => {
      d.tokens[65].s = '×';
    },
    (d) => {
      d.tokens = [...d.tokens, ...d.tokens];
    },
    (d) => {
      d.tokens = [];
    },
    () => {
      throw new Error('data/articles/private.json');
    },
  ]) {
    let corrupt = true;
    const h = mount({
      state: { page: 500, done: ['x'] },
      getArticle: async (id) => {
        const d = await get(id);
        if (corrupt && id === ids[0]) breakIt(d);
        return d;
      },
    });
    await turn();
    assert.ok(!h.by('source'));
    h.button('close');
    assert.doesNotMatch(h.ui(), /private|\.json|bunki-/u);
    corrupt = false;
    h.click('retry');
    await turn();
    assert.ok(h.ui().includes(anchors[0]));
    assert.deepEqual(h.events.finished, []);
    h.game.destroy();
  }
});

test('disposed mounts cannot replace content when an earlier request resolves', async () => {
  let resume;
  const wait = new Promise((resolve) => {
    resume = resolve;
  });
  const h = mount({
    getArticle: async (id) => {
      await wait;
      return get(id);
    },
  });
  const close = h.button('close');
  h.game.destroy();
  h.root.textContent = '別の本';
  close.click();
  resume();
  await turn();
  assert.equal(h.root.textContent, '別の本');
  assert.equal(h.events.closed, 0);
});

test('no scheduler, hidden storage, audio or raw HTML; motion and keyboard CSS opt in', () => {
  const code = source('modules/paper-quest.mjs'),
    css = source('rooms/paper-quest.css');
  assert.doesNotMatch(
    code,
    /innerHTML|localStorage|sessionStorage|indexedDB|\bfetch\(|new Audio|speechSynthesis|ts-fsrs|submitCommand|gradeReview/u,
  );
  for (const token of [
    '.paper-quest',
    ':focus-visible',
    'prefers-reduced-motion',
    '--color-ink',
    '--color-surface',
    '--font-headword',
    '44px',
  ])
    assert.ok(css.includes(token), token);
});

test('all six journeys fit all three bookmarks without unlocking the ending early', async () => {
  for (let first = 0; first < 3; first++)
    for (const stride of [1, 2]) {
      const h = mount({ language: 'ja' });
      await turn();
      for (let position = 0; position < 3; position++) {
        const page = (first + position * stride) % 3;
        h.click('tab-' + page);
        assert.ok(!h.ui().includes(words[page]));
        assert.ok(!h.ui().includes(ending));
        h.click(good[page]);
        assert.ok(h.ui().includes(details[page]));
        assert.equal(h.events.finished.length, position === 2 ? 1 : 0);
      }
      h.click('again');
      h.game.destroy();
      assert.equal(h.events.finished.length, 1);
    }
});

test('only current controls change the story; disposing an old controller cannot erase another surface', async () => {
  const h = mount();
  await turn();
  const forgotten = h.button('pick-0');
  h.click('tab-2');
  forgotten.click();
  assert.ok(h.ui().includes(anchors[2]));
  assert.ok(!h.ui().includes('端'));
  h.click('pick-1');
  const jump = h.button('source');
  h.click('tab-1');
  jump.click();
  assert.deepEqual(h.events.opened, []);
  h.game.destroy();
  h.root.textContent = '読書';
  h.game.destroy();
  assert.equal(h.root.textContent, '読書');
});

test('re-segmenting neighbors and adding another homograph leave the original occurrence intact', async () => {
  for (let page = 0; page < 3; page++) {
    let expected;
    const h = mount({
      getArticle: async (id) => {
        const d = await get(id);
        if (id === ids[page]) {
          const index = d.tokens.findIndex((t) => t.s === words[page]);
          d.tokens.splice(index - 4, 3, {
            s: d.tokens
              .slice(index - 4, index - 1)
              .map((t) => t.s)
              .join(''),
          });
          d.tokens.unshift({ s: words[page], r: 'はし' }, { s: 'の' }, { s: '話' }, { s: '。' });
          expected = index + 2;
        }
        return d;
      },
    });
    await turn();
    h.click('tab-' + page);
    h.click(good[page]);
    h.click('source');
    assert.equal(h.events.opened[0].id, ids[page]);
    assert.equal(h.events.opened[0].index, expected);
    h.game.destroy();
  }
});

test('only verified text is quoted and retry is safe even after leaving', async () => {
  const h = mount({
    getArticle: async (id) => {
      const d = await get(id);
      if (id === ids[0]) d.tokens = d.tokens.slice(0, 100);
      return d;
    },
  });
  await turn();
  assert.ok(!h.ui().includes(ending));
  assert.ok(!h.by('source'));
  h.button('retry');
  h.game.destroy();
  let resume;
  const wait = new Promise((resolve) => {
    resume = resolve;
  });
  const p = mount({
    getArticle: async (id) => {
      await wait;
      return get(id);
    },
  });
  p.click('close');
  const after = p.root.textContent;
  resume();
  await turn();
  assert.equal(p.root.textContent, after);
  assert.equal(p.events.closed, 1);
});

test('a deliberate source return focuses its book once, a normal page turn stays in the scene', async () => {
  const first = mount({ focusSource: true });
  await turn();
  first.click('pick-0');
  const state = first.game.snapshot();
  assert.notEqual(first.root.ownerDocument.activeElement, first.button('source'));
  first.game.destroy();
  const visit = mount({ state, focusSource: true });
  await turn();
  const source = visit.button('source');
  assert.equal(source.id, 'paper-quest-source');
  assert.equal(visit.root.ownerDocument.activeElement, source);
  visit.click('tab-1');
  visit.click('tab-0');
  assert.notEqual(visit.root.ownerDocument.activeElement, visit.button('source'));
  const again = mount({ state });
  await turn();
  assert.notEqual(again.root.ownerDocument.activeElement, again.button('source'));
});

test('returns to the same unresolved side choice with no answers attached, then changes direction', async () => {
  for (const language of ['ja', 'en', 'bi']) {
    for (const i of [0, 1, 2]) {
      const h = mount({ language });
      await turn();
      h.click('tab-' + i);
      h.click(miss[i]);
      const saved = JSON.stringify(h.game.snapshot());
      assert.doesNotMatch(saved, /[ぁ-ん一-龯]|bunki|\.json|https?:/u);
      const oldMiss = h.button(miss[i]);
      const oldClose = h.button('close');
      const before = h.ui();
      h.game.destroy();
      oldMiss.click();
      oldClose.click();
      assert.equal(h.events.closed, 0);
      const b = mount({ language, state: JSON.parse(saved) });
      await turn();
      assert.equal(b.ui(), before);
      assert.ok(!b.by('source'));
      assert.ok(!b.ui().includes(words[i]));
      b.click(good[i]);
      assert.ok(b.ui().includes(words[i]));
      assert.equal(b.button('source').id, 'paper-quest-source');
      b.click('source');
      assert.deepEqual(b.events.opened, [{ id: ids[i], index: [66, 97, 400][i] }]);
      assert.deepEqual(b.events.finished, []);
      b.game.destroy();
    }
  }
});

test('source content from a later revision fails safely and can be retried for focus return', async () => {
  const h = mount();
  await turn();
  h.click('pick-0');
  const state = h.game.snapshot();
  h.game.destroy();
  let wrong = true;
  const b = mount({
    state,
    focusSource: true,
    getArticle: async (id) => {
      const article = await get(id);
      if (wrong && id === ids[2]) article.title = '秘密の情報 private.json';
      return article;
    },
  });
  await turn();
  assert.ok(!b.ui().includes('秘密'));
  assert.ok(!b.ui().includes('private'));
  assert.ok(!b.by('source'));
  wrong = false;
  b.click('retry');
  await turn();
  assert.ok(b.root.ownerDocument.activeElement === b.button('source'));
  b.game.destroy();
});

test('a replay can complete a fresh visit while the obsolete ending stays inert', async () => {
  const h = mount();
  await turn();
  let obsolete;
  for (const route of [
    [1, 2, 0],
    [0, 1, 2],
  ]) {
    for (const i of route) {
      h.click('tab-' + i);
      h.click(good[i]);
      obsolete?.click();
      assert.ok(h.ui().includes(words[i]));
    }
    assert.ok(h.ui().includes(ending));
    obsolete = h.button('again');
    obsolete.click();
    assert.ok(!h.ui().includes(ending));
  }
  assert.equal(h.events.finished.length, 2);
  assert.deepEqual(h.events.finished[0], h.events.finished[1]);
  h.game.destroy();
});

test('corrupting any one of the three side lines is never silently accepted', async () => {
  for (const page of [0, 1, 2]) {
    const h = mount({
      getArticle: async (id) => {
        const d = await get(id);
        if (id === ids[page]) {
          const words = d.tokens.map((t) => t.s).join('');
          const where = words.indexOf(wrongs[page]);
          let pos = 0;
          for (const token of d.tokens) {
            pos += token.s.length;
            if (pos > where) {
              token.s = '×';
              break;
            }
          }
        }
        return d;
      },
    });
    await turn();
    assert.ok(h.by('retry'), 'Need retry after altered side line in ' + page);
    assert.ok(!h.by('source'));
    h.game.destroy();
  }
});

test('restored links stay in keyboard order and only a newly fitted ribbon slips', async () => {
  const h = mount();
  await turn();
  for (const i of [2, 0, 1]) {
    h.click('tab-' + i);
    assert.ok(!all(h.root).some((el) => el.classList.contains('pq-slip')));
    h.click(good[i]);
    const fitted = h.button('tab-' + i);
    assert.ok(fitted.classList.contains('pq-slip'));
    assert.equal(all(h.root).filter((el) => el.classList.contains('pq-slip')).length, 1);
    assert.ok(h.root.ownerDocument.activeElement?.isConnected);
  }
  const state = h.game.snapshot();
  h.game.destroy();
  const back = mount({ state, focusSource: true });
  await turn();
  assert.ok(!all(back.root).some((el) => el.classList.contains('pq-slip')));
  for (const el of all(back.root).filter((el) => el.tagName === 'BUTTON')) {
    assert.ok(
      (el.tabIndex ?? 0) >= 0 && (el.getAttribute('tabindex') ?? 0) >= 0,
      'natural tab order for ' + el.dataset.pq,
    );
  }
  assert.ok(back.root.ownerDocument.activeElement === back.button('source'));
  assert.match(source('rooms/paper-quest.css'), /\.paper-quest\s+\.pq-tab\.pq-slip/u);
  back.game.destroy();
});

test('Play again clears the sticky toolbar, preserving the new reading focus and obsolete-action guard', async () => {
  const h = mount();
  await turn();
  const head = h.button('close').parentNode;
  const calls = [];
  head.scrollIntoView = (options) =>
    calls.push([options?.block, options?.behavior, h.root.ownerDocument.activeElement]);
  for (const i of [1, 0, 2]) {
    h.click('tab-' + i);
    h.click(good[i]);
  }
  const again = h.button('again');
  assert.equal(calls.length, 0);
  again.click();
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].slice(0, 2), ['center', 'instant']);
  const focus = h.root.ownerDocument.activeElement;
  assert.equal(calls[0][2], focus);
  assert.ok(h.root.contains(focus));
  assert.ok(!head.contains(focus));
  again.click();
  assert.equal(calls.length, 1);
  h.game.destroy();
});
