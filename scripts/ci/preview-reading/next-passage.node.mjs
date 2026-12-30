// The same example desk, word lookup, and reading offer as a real reader, with synthetic text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { wordSenseRef } from '../../../prototypes/corridor/modules/word-guide.mjs';
// New synthetic Japanese, with invented IDs. The coordinator supplies the modules under test.
// No boot code, actual article, saved profile, transport, grading or example file is used.
async function setupPractice({
  createPublicExamples,
  createArticlePractice,
  el,
  hostFor,
  launch,
  variant = 'warm-second',
  english = false,
}) {
  const tx = (ja, en) => (english ? en : ja);
  let epoch = 1,
    fetches = 0,
    resolves = 0,
    attempts = 0,
    permitted = true;
  const point = { seq: '900001', k: 0 };
  const token = () => ({
    s: '荷物',
    b: '荷物',
    r: 'にもつ',
    c: true,
    p: '名詞',
    seq: point.seq,
    sense: { ...point, left: 1, glosses: ['luggage'] },
  });
  const str = (s) => ({ s });
  const article = {
    id: 'desk-one',
    file: 'desk-one.json',
    title: '帰り道',
    paras: [0, 3],
    tokens: [
      str('駅で'),
      token(),
      str('を預けた。'),
      str('帰りに'),
      token(),
      str('を受け取った。'),
    ],
  };
  const other = {
    id: 'desk-two',
    file: 'desk-two.json',
    title: '引っ越しの日',
    paras: [0, 1],
    tokens: [str('朝だ。'), str('雨が降る前に'), token(), str('を運ぼう。')],
  };
  const first = article.tokens[1],
    second = article.tokens[4],
    focus = other.tokens[2];
  if (variant === 'competing') second.sense.k = 1;
  if (variant === 'uncertain') first.sense.left = 2;
  if (variant === 'sidecar') {
    first.sense.left = 2;
    first.sense.why = ['sidecar:fixture'];
  }
  if (variant === 'other-meaning') focus.sense.k = 3;
  if (variant === 'other-reading') focus.r = 'にもの';
  if (variant === 'other-entry') focus.sense.seq = '900002';
  if (variant === 'other-lemma') focus.b = '荷';
  if (variant === 'same-text') article.tokens.push(...structuredClone(other.tokens.slice(1)));
  if (variant === 'cue') other.tokens[3] = str('（ニモツ）を運ぼう。');
  if (variant === 'wrong-mention') other.tokens[1] = str('荷物が増えたので、');
  if (variant === 'cross-paragraph') other.paras = [0, 1, 3];
  if (variant === 'private') other.private = true;
  const places = new WeakMap(),
    copies = [],
    lookups = [];
  const readToken = (t) => ({ b: t.b, r: t.r, seq: t.seq, sense: t.sense });
  const pageAt = (t, i, p) => ({
    t: 'word',
    id: t.b,
    from: { passage: p.id, index: i },
    reading: t.r,
    seq: t.seq,
    sense: { seq: t.sense.seq, k: t.sense.k },
  });
  const example = {
    form: '荷物',
    reading: 'にもつ',
    seq: point.seq,
    sense: 0,
    fit: 'exact',
    source: '練習用の本',
    passage: other.id,
    index: 2,
    start: 1,
    targetOffset: 1,
    tokens: structuredClone(other.tokens.slice(1)),
  };
  if (variant === 'no-attestation') example.sense = null;
  if (variant === 'wrong-offset') {
    example.targetOffset = 2;
    example.index = 3;
  }
  if (variant === 'wrong-frame') example.tokens[2].s = 'を置こう。';
  if (variant === 'alternate') {
    example.fit = 'alternate';
    example.reading = 'にもの';
  }
  if (variant === 'bank') example.bank = true;
  const pages = [article, other];
  const source = (id) => pages.find((p) => p.id === id);
  const noFetch = () => {
    fetches++;
    throw new Error('No network or file reads allowed');
  };
  const desk = createPublicExamples({
    dictionary: () => ({ seq: point.seq, r: 'にもつ', p: '名詞' }),
    generation: () => epoch,
    permitted: () => permitted,
    passage: source,
    discoverable: () => true,
    hydrate: noFetch,
    openArchive: noFetch,
    fetchFile: noFetch,
    mark(row, p) {
      if (variant === 'unmarked') return;
      row.tokens.forEach((copy, j) => {
        copies.push(copy);
        places.set(copy, {
          tokens: variant === 'wrong-owner' ? [...p.tokens] : p.tokens,
          passage: p.id,
          index: row.start + j + Number(variant === 'wrong-index' && j === 0),
        });
      });
    },
    openLibrary: async () => ({
      createExampleLibrary: () => ({
        async resolve(query) {
          resolves++;
          lookups.push(structuredClone(query));
          return {
            exact: variant === 'alternate' ? [] : [structuredClone(example)],
            alternate: variant === 'alternate' ? [structuredClone(example)] : [],
            complete: true,
          };
        },
      }),
    }),
  });
  const index = variant === 'warm-first' ? 1 : 4;
  const entry = pageAt(article.tokens[index], index, article);
  if (variant === 'wrong-page') entry.from.index = 3;
  if (variant === 'cold') {
    /* intentionally no example entry */
  } else if (variant === 'wrong-purpose') await desk.ensure('荷物', null, () => true);
  else await desk.ensure('荷物', entry);
  const root = el('div', 'reader'),
    footer = el('footer', 'article-footer');
  const fin = el('button', 'chip read-fin', tx('読み終えた', 'Mark as finished'));
  fin.type = 'button';
  fin.id = 'read-fin';
  footer.append(fin);
  root.id = 'reader';
  const view = { article, root, footer, readingId: '1' };
  const launches = [];
  const find = (...args) => {
    attempts++;
    const rows = desk.find(...args);
    return variant === 'foreign-copy' ? structuredClone(rows) : rows;
  };
  const open = (ctx) => {
    launches.push(ctx);
    return launch?.(ctx, { tx });
  };
  const host = hostFor
    ? hostFor({ view, places, readToken, find, el, tx, open, pages })
    : {
        current: () => view,
        source,
        el,
        tx,
        launch: open,
        readingToken: readToken,
        wordPage: pageAt,
        examplePlace: (t) => places.get(t),
        findExamples: find,
      };
  const api = createArticlePractice(host);
  const anchors = new Map();
  for (const n of [1, 4]) {
    const a = el('button', 'tok content', '荷物');
    a.type = 'button';
    a.dataset.index = String(n);
    a.dataset.para = n === 1 ? '0' : '1';
    a.addEventListener('click', () => api.lookup(article, article.tokens[n], n, a));
    anchors.set(n, a);
    const line = el('p', 'reader-line');
    line.append(
      el('span', '', article.tokens[n - 1].s),
      a,
      el('span', '', article.tokens[n + 1].s),
    );
    root.append(line);
  }
  const done = (fields = {}) =>
    api.finish(api.begin(article), {
      state: 'done',
      voiced: true,
      from: 0,
      total: 2,
      index: 1,
      ...fields,
    });
  return {
    article,
    other,
    view,
    desk,
    entry,
    anchors,
    root,
    footer,
    fin,
    done,
    launches,
    copies,
    offer: () => footer.querySelector('[data-article-break-offer]'),
    skip: () => footer.querySelector('[data-article-break-skip]'),
    forget() {
      epoch++;
    },
    withdraw() {
      permitted = false;
    },
    counts: () => ({ fetches, resolves, attempts }),
    lookups,
  };
}
const root = resolve('prototypes/corridor');
const moduleAt = (name) => import(pathToFileURL(resolve(root, 'modules', name + '.mjs')).href);
const { createPublicExamples } = await moduleAt('public-examples');
const { createArticlePractice } = await moduleAt('voice-layer');
const read = (file) => readFileSync(resolve(root, file), 'utf8');
function between(raw, left, right, include = false) {
  const a = raw.indexOf(left),
    b = raw.indexOf(right, a + left.length);
  assert.ok(a >= 0 && b > a && a === raw.lastIndexOf(left), 'review the integration seam ' + left);
  return raw.slice(include ? a : a + left.length, b);
}
const hostText = between(
  read('corridor.js'),
  '      articlePractice: ',
  ',\n      approvePracticeOnce(',
);
const entryText = between(
  read('modules/library.mjs'),
  'function readerEntryNode(',
  '\nfunction readerChoiceTokenHolds(',
  true,
);
const findText = between(
  read('modules/dictionary.mjs'),
  'function findExamples(',
  '\nfunction exampleFnv(',
  true,
);
function hostFor({ view, places, readToken, find, el, tx, open, pages }) {
  const document = { body: {}, getElementById: (id) => (id === 'reader' ? view.root : null) };
  view.root.parentElement = view.footer.parentElement = {
    querySelector: (selector) => (selector === ':scope > .article-footer' ? view.footer : null),
  };
  const D = { passages: pages, exampleDesk: { find } };
  return runInNewContext(
    entryText + '\n' + findText + '\n(' + hostText + ')',
    {
      D,
      S: { view: 'reader', stack: [], passageId: view.article.id },
      passage: () => view.article,
      readingVisits: 1,
      document,
      window: {},
      wordSenseRef,
      TOKEN_CONTEXT: places,
      readingToken: readToken,
      tokenReading: (t) => t.r,
      tx,
      el,
      launchUngradedPracticeOnce: (_, ctx) => open(ctx),
    },
    { timeout: 1500 },
  );
}
function el(tag, cls = '', text = '') {
  const handlers = new Map();
  return {
    tag,
    className: cls,
    textContent: text,
    dataset: {},
    children: [],
    isConnected: true,
    attrs: {},
    setAttribute(k, v) {
      this.attrs[k] = v;
    },
    addEventListener(k, fn) {
      handlers.set(k, fn);
    },
    click() {
      handlers.get('click')?.();
    },
    focus() {
      this.focused = true;
    },
    contains(item) {
      return this === item || this.children.some((child) => child.contains(item));
    },
    setChildren(items) {
      this.children = items;
      for (const child of items) child.parentElement = this;
    },
    append(...items) {
      this.setChildren([...this.children, ...items]);
    },
    prepend(...items) {
      this.setChildren([...items, ...this.children]);
    },
    replaceChildren(...items) {
      for (const child of this.children) child.isConnected = false;
      this.setChildren(items);
    },
    remove() {
      this.isConnected = false;
      this.parentElement.children = this.parentElement.children.filter((n) => n !== this);
    },
    querySelector(key) {
      for (const child of this.children) {
        if (key === '#read-fin' && child.id === 'read-fin') return child;
        if (key === '[data-article-break-offer]' && 'articleBreakOffer' in child.dataset)
          return child;
        if (key === '[data-article-break-skip]' && 'articleBreakSkip' in child.dataset)
          return child;
        if (key === '[role=status]' && child.attrs.role === 'status') return child;
        const hit = child.querySelector(key);
        if (hit) return hit;
      }
      return null;
    },
  };
}
async function build(variant = 'warm-second') {
  return setupPractice({ createPublicExamples, createArticlePractice, el, variant, hostFor });
}
function observe(x) {
  x.anchors.get(1).click();
  x.anchors.get(4).click();
}
test('A warmed, exact word page supplies one voluntary sentence at the voiced end', async () => {
  for (const name of ['warm-first', 'warm-second', 'sidecar']) {
    const x = await build(name);
    const warm = x.desk.find('荷物', 12, x.entry);
    assert.equal(warm.length, 1, name);
    assert.notEqual(
      warm[0].tokens[1],
      x.other.tokens[2],
      'the public cache must keep returning copies',
    );
    assert.deepEqual(
      x.desk.find('荷物', 8, null, () => true),
      [],
      'the old request sees no row',
    );
    assert.equal(x.lookups[0].purpose, 'sense');
    assert.equal(x.lookups[0].preferred.index, name === 'warm-first' ? 1 : 4);
    observe(x);
    assert.equal(x.offer(), null);
    x.done();
    x.done();
    const door = x.offer();
    assert.ok(door, name);
    assert.equal(x.footer.children.length, 2);
    assert.equal(x.launches.length, 0);
    door.click();
    assert.equal(x.launches.length, 1);
    const ctx = x.launches[0];
    assert.equal(ctx.invoker, door);
    assert.equal(ctx.articlePrompt, true);
    assert.equal(ctx.reading, 'にもつ');
    assert.equal(ctx.gloss, 'luggage');
    assert.equal(ctx.transferSentence.passage, 'desk-two');
    assert.equal(ctx.transferSentence.start, 1);
    assert.equal(ctx.transferSentence.ja, '雨が降る前に荷物を運ぼう。');
    assert.equal(ctx.transferSentence.title, '引っ越しの日');
    assert.equal(ctx.transferSentence.sourceKind, 'bundled-passage');
    assert.equal(x.counts().resolves, 1);
    assert.equal(x.counts().fetches, 0);
    x.skip().click();
    x.done();
    door.click();
    assert.equal(x.offer(), null);
    assert.equal(x.fin.focused, true);
    assert.equal(x.launches.length, 1);
  }
});
test('Abstain for a cold or different request, an unproved sense, a foreign clone or an inexact window', async () => {
  for (const name of [
    'cold',
    'wrong-page',
    'wrong-purpose',
    'competing',
    'uncertain',
    'other-meaning',
    'other-lemma',
    'other-reading',
    'other-entry',
    'same-text',
    'cue',
    'wrong-mention',
    'cross-paragraph',
    'private',
    'no-attestation',
    'wrong-offset',
    'wrong-frame',
    'alternate',
    'bank',
    'unmarked',
    'wrong-owner',
    'wrong-index',
    'foreign-copy',
  ]) {
    const x = await build(name);
    observe(x);
    x.done();
    assert.equal(x.offer(), null, name);
    assert.equal(x.launches.length, 0, name);
    assert.equal(x.counts().resolves, name === 'cold' ? 0 : 1, name);
    assert.equal(x.counts().fetches, 0, name);
  }
});
test('Repetition and the voiced completion gates remain independent', async () => {
  for (const fields of [{ from: 1 }, { index: 0 }, { state: 'paused' }, { voiced: false }]) {
    const x = await build();
    observe(x);
    x.done(fields);
    assert.equal(x.offer(), null);
    assert.equal(x.counts().attempts, 0);
  }
  const x = await build();
  x.anchors.get(4).click();
  x.anchors.get(4).click();
  x.done();
  assert.equal(x.offer(), null);
  assert.equal(x.counts().attempts, 0);
});
test('A withdrawn proof cannot be launched from a retained button', async () => {
  for (const change of [
    (x) => x.forget(),
    (x) => x.withdraw(),
    (x) => {
      x.other.hidden = true;
    },
    (x) => {
      x.other.tokens[2].s = '小包';
    },
    (x) => {
      x.other.tokens[2].sense.k = 7;
    },
    (x) => {
      x.other.tokens = structuredClone(x.other.tokens);
    },
    (x) => {
      x.other.title += '続';
    },
    (x) => {
      x.article.tokens[4].sense.glosses[0] = 'different';
    },
    (x) => {
      x.article.tokens[4].sense.k = 1;
    },
    (x) => {
      x.article.tokens[1] = structuredClone(x.article.tokens[1]);
    },
  ]) {
    const x = await build();
    observe(x);
    x.done();
    const door = x.offer();
    assert.ok(door);
    change(x);
    door.click();
    door.click();
    assert.equal(x.launches.length, 0);
    assert.equal(x.offer(), null);
    assert.ok(x.footer.querySelector('[role=status]')?.textContent.includes('練習'));
    assert.equal(x.fin.focused, true);
    assert.equal(x.counts().fetches, 0);
    assert.equal(x.counts().resolves, 1);
  }
});
