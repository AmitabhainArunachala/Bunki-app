// Real voice-layer host, real token and playback closures. No browser, clock, service or learner store.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { neverHeard } from '../../../prototypes/corridor/modules/day-articles.mjs';
import { spokenText } from '../../../prototypes/corridor/modules/voice-seam.mjs';
import * as layer from '../../../prototypes/corridor/modules/voice-layer.mjs';
import { calendarMember } from '../../../prototypes/corridor/modules/calendar-display.mjs';
import { articleVocabulary } from '../../../prototypes/corridor/modules/article-vocabulary-host.mjs';
import { readingTitle } from '../../../prototypes/corridor/modules/reader-english.mjs';
const file = (path) => readFileSync('prototypes/corridor/' + path, 'utf8');
const corridor = file('corridor.js'),
  voice = file('modules/voice-layer.mjs');
function excerpt(s, a, b) {
  const start = s.indexOf(a),
    end = s.indexOf(b, start + 1);
  assert.ok(
    start >= 0 && end > start && s.lastIndexOf(a) === start,
    'review the integration boundary ' + a,
  );
  return s.slice(start, end);
}
const none = () => {};
const last = { state: 'done', index: 1, total: 2, from: 0, voiced: true };
function element(tag, cls = '', text = '') {
  const handlers = new Map();
  const node = {
    tagName: tag.toUpperCase(),
    className: cls,
    textContent: text,
    dataset: {},
    style: { setProperty: none },
    children: [],
    isConnected: true,
    attributes: {},
    classList: { add: none, remove: none, contains: () => false },
    addEventListener(key, fn) {
      handlers.set(key, fn);
    },
    click() {
      return handlers.get('click')?.({
        currentTarget: node,
        target: node,
        preventDefault: none,
        stopPropagation: none,
      });
    },
    setAttribute(key, val) {
      this.attributes[key] = String(val);
      if (key.startsWith('data-'))
        this.dataset[key.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(val);
    },
    getAttribute(key) {
      return this.attributes[key] ?? null;
    },
    append(...els) {
      for (const x of els) {
        if (typeof x === 'string') continue;
        this.children.push(x);
        x.parentElement = this;
      }
    },
    appendChild(child) {
      this.append(child);
      return child;
    },
    prepend(...els) {
      for (const x of els.reverse()) {
        this.children.unshift(x);
        x.parentElement = this;
      }
    },
    contains(child) {
      return node === child || this.children.some((x) => x.contains(child));
    },
    descendants() {
      return this.children.flatMap((x) => [x, ...x.descendants()]);
    },
    querySelector(selector) {
      const key = selector.includes('offer')
        ? 'articleBreakOffer'
        : selector.includes('skip')
          ? 'articleBreakSkip'
          : null;
      return (
        this.descendants().find((x) => (key ? key in x.dataset : x.id === selector.slice(1))) ||
        null
      );
    },
    remove() {
      this.isConnected = false;
      if (this.parentElement)
        this.parentElement.children = this.parentElement.children.filter((x) => x !== this);
    },
    focus() {
      this.focused = true;
    },
  };
  return node;
}
function token(changes = {}) {
  return {
    s: 'わから',
    b: 'わかる',
    r: 'わから',
    p: '動詞',
    c: true,
    tag: { seq: '1606560', k: 0, glosses: ['to understand'] },
    ...changes,
  };
}
function fixture() {
  assert.equal(
    typeof layer.createArticlePractice,
    'function',
    'the real layer must provide the optional host',
  );
  const article = {
    id: 'first',
    tokens: [token(), { s: 'ない。' }, token(), { s: 'なかった。' }],
    paras: [0, 2],
  };
  const fresh = { id: 'second', tokens: [{ s: 'それが' }, token(), { s: 'んのだよ。' }] };
  const root = element('div'),
    footer = element('footer'),
    fin = element('button');
  root.id = 'reader';
  fin.id = 'read-fin';
  footer.append(fin);
  const anchors = new Map();
  for (const index of [0, 2]) {
    const span = element('span');
    span.dataset.index = String(index);
    span.dataset.para = String(index / 2);
    span.closest = () => root;
    root.append(span);
    anchors.set(index, span);
  }
  let view = { article, root, footer, readingId: 'read-1' };
  const launches = [],
    sources = new Map([
      [article.id, article],
      [fresh.id, fresh],
    ]);
  const candidate = { tokens: fresh.tokens, passage: fresh.id, start: 0, source: 'Other reading' };
  const options = {
    current: () => view,
    source: (id) => sources.get(id),
    el: element,
    tx: (_ja, en) => en,
    launch: (ctx) => launches.push(ctx),
    readingToken: (t) => ({ s: t.b, b: t.b, r: t.b, sense: t.tag }),
    findExamples: () => [candidate],
  };
  const api = layer.createArticlePractice(options);
  return {
    article,
    root,
    footer,
    fin,
    fresh,
    candidate,
    options,
    api,
    launches,
    anchors,
    view: () => view,
    change: (v) => {
      view = v;
    },
    note: (i, p = article, t = article.tokens[i], anchor = anchors.get(i)) =>
      api.lookup(p, t, i, anchor),
    observe() {
      this.note(0);
      this.note(2);
    },
    done: () => api.finish(api.begin(article), last),
    offer: () => footer.querySelector('[data-article-break-offer]'),
    skip: () => footer.querySelector('[data-article-break-skip]'),
  };
}
test('H01 completion offers once, never launches automatically, uses the exact source and invoker', () => {
  const x = fixture();
  x.observe();
  assert.equal(x.offer(), null);
  x.done();
  x.done();
  const button = x.offer();
  assert.ok(button);
  assert.ok(x.skip());
  assert.equal(button.type, 'button');
  assert.equal(button.textContent, 'Practice once');
  assert.equal(x.skip().textContent, 'Not now');
  assert.equal(x.footer.descendants().filter((e) => 'articleBreakOffer' in e.dataset).length, 1);
  assert.equal(x.launches.length, 0);
  button.click();
  assert.equal(x.launches.length, 1);
  const ctx = x.launches[0];
  assert.equal(ctx.invoker, button);
  assert.equal(ctx.surface, 'わから');
  assert.equal(ctx.gloss, 'to understand');
  assert.equal(ctx.transferSentence.ja, 'それがわからんのだよ。');
  assert.equal(ctx.transferSentence.passage, 'second');
  assert.equal(ctx.transferSentence.start, 0);
  assert.equal(ctx.transferSentence.source, 'Other reading');
});
test('H02 duplicate invocations and a foreign passage, token or detached anchor cannot establish repetition', () => {
  for (const name of [
    'same',
    'foreign',
    'token',
    'detached',
    'stale reading',
    'unknown article',
    'unknown reading',
  ]) {
    const x = fixture();
    x.note(0);
    if (name === 'same') x.note(0);
    if (name === 'foreign') x.note(2, { ...x.article, id: 'unrelated' });
    if (name === 'token') x.note(2, x.article, token());
    if (name === 'detached') {
      x.anchors.get(2).isConnected = false;
      x.note(2);
    }
    if (name === 'stale reading') {
      x.change({ ...x.view(), readingId: 'new' });
      x.note(2);
    }
    if (name === 'unknown article') {
      x.article.id = '';
      x.observe();
    }
    if (name === 'unknown reading') {
      x.change({ ...x.view(), readingId: '' });
      x.observe();
    }
    x.done();
    assert.equal(x.offer(), null, name);
  }
});
test('H03 abstain for changed meaning, reading, ungrounded source or repeated sentence', () => {
  for (const name of [
    'sense',
    'entry',
    'missing',
    'reading',
    'lemma',
    'mixed',
    'source',
    'same',
    'copy',
    'foreign tokens',
    'start',
    'unknown',
  ]) {
    const x = fixture(),
      t = x.fresh.tokens[1];
    if (name === 'sense') t.tag.k = 1;
    if (name === 'entry') t.tag.seq = '999';
    if (name === 'missing') t.tag = null;
    if (name === 'reading') t.r = 'べつ';
    if (name === 'lemma') t.b = '異なる';
    if (name === 'mixed') x.article.tokens[2].tag.k = 2;
    if (name === 'source') x.candidate.passage = 'not-loaded';
    if (name === 'same') x.candidate.passage = x.article.id;
    if (name === 'copy') x.article.tokens.push(...x.fresh.tokens.map((item) => ({ ...item })));
    if (name === 'foreign tokens') x.candidate.tokens = x.fresh.tokens.map((item) => ({ ...item }));
    if (name === 'start') x.candidate.start = 1;
    if (name === 'unknown') x.candidate.passage = '';
    x.observe();
    x.done();
    assert.equal(x.offer(), null, name);
  }
});
test('H04 Skip only concerns this visit. A stale click or completion cannot act on a reread', () => {
  const x = fixture();
  x.observe();
  x.done();
  const ticket = x.api.begin(x.article),
    old = x.offer(),
    skip = x.skip();
  assert.ok(old && skip);
  skip.click();
  assert.equal(x.offer(), null);
  x.observe();
  x.done();
  assert.equal(x.offer(), null);
  assert.equal(x.launches.length, 0);
  x.change({ ...x.view(), readingId: 'read-2' });
  x.done();
  assert.equal(x.offer(), null);
  x.observe();
  x.api.finish(ticket, last);
  assert.equal(x.offer(), null);
  x.done();
  const next = x.offer();
  assert.ok(next && old !== next);
  old.click();
  skip.click();
  assert.equal(x.offer(), next);
  assert.equal(x.launches.length, 0);
  x.change(null);
  next.click();
  assert.equal(x.launches.length, 0);
});
test('H05 only voiced completion of the current full article can offer', () => {
  for (const anomaly of [
    { state: 'error' },
    { state: 'stopped' },
    { state: 'paused' },
    { state: 'loading' },
    { index: 0 },
    { from: 1 },
    { voiced: false },
    { total: 0 },
    { index: -1 },
    { total: 1.5 },
  ]) {
    const x = fixture();
    x.observe();
    x.api.finish(x.api.begin(x.article), { ...last, ...anomaly });
    assert.equal(x.offer(), null, JSON.stringify(anomaly));
  }
  const x = fixture();
  x.observe();
  const ticket = x.api.begin(x.article);
  x.change(null);
  x.api.finish(ticket, last);
  assert.equal(x.offer(), null);
});

function observedDoor(
  x,
  index,
  { demo = false, restore = false, modality = 'pointer', visible = true } = {},
) {
  const p = x.article,
    span = x.anchors.get(index),
    token = p.tokens[index];
  const thunk = excerpt(
    corridor,
    'function wireTokenGestures(span, token, index, p) {',
    '\n/** A reader word the grader',
  );
  const mini = visible ? element('div') : null;
  const wire = runInNewContext(
    thunk + '\nwireTokenGestures;',
    {
      articleVocabulary,
      calendarMember,
      voiceLayer: { reader: { noteLookup: x.api.lookup } },
      document: { getElementById: (id) => (id === 'mini' ? mini : x.root) },
      S: { view: 'reader', passageId: p.id, stack: [] },
      activateWordLadder: (_node, opts) => opts.openStage({ restore, demo, meaningShown: false }),
      openReadingSlip: (_span, t, draw) => draw(t),
      showMini: () => mini,
      readerEntryNode: none,
      readerSentenceRow: none,
      readerWordNote: none,
      readerTakeNode: none,
      srsKey: () => '',
      setReaderTake: none,
      obsLog: none,
      displayPairs: (t) => [{ t: t.s }],
      wireReaderWordMenu: none,
      D: { dict: {} },
      readerTokenPainters: new Map(),
      readerTokenDoors: new WeakMap(),
    },
    { timeout: 1500 },
  );
  wire(span, token, index, p).quickLook(modality, { demo, restore });
}
test('H06 the actual reader token hook excludes demonstration, restoration, programmatic entry and a refused popup', () => {
  for (const variant of [
    { demo: true },
    { restore: true },
    { modality: 'programmatic' },
    { visible: false },
    {},
  ]) {
    const x = fixture();
    observedDoor(x, 0, { modality: 'keyboard' });
    observedDoor(x, 2, variant);
    x.done();
    assert.equal(!!x.offer(), Object.keys(variant).length === 0, JSON.stringify(variant));
  }
});
function playback(x, manualPassage = null) {
  const code =
    excerpt(voice, '  const sentencesToRead =', '  function articleSentences(') +
    excerpt(
      voice,
      '  function startReader(p, from = 0, { press = false } = {}) {',
      '\n  const readerApi =',
    );
  const runs = [];
  const start = runInNewContext(
    code + '\nstartReader;',
    {
      readingTitle,
      reader: { index: 0, rate: 1 },
      readSessions: 0,
      manualPassage,
      host: { passage: () => x.article },
      articlePractice: x.api,
      doc: { documentElement: { dataset: {} }, hidden: false },
      prime: none,
      pocket: { letGo: none, hold: none },
      showSentence: none,
      clearSpeaking: none,
      barChanged: none,
      voiceKeyOf: () => '',
      neverHeard,
      spokenText,
      articleSentences: () => [
        { text: 'one', recorded: true },
        { text: 'two', recorded: true },
      ],
      seam: {
        read: (cfg) => {
          runs.push(cfg);
          return { index: 0 };
        },
      },
    },
    { timeout: 1500 },
  );
  return (from = 0) => {
    start(x.article, from, { press: true });
    return runs.at(-1);
  };
}
test('H07 the actual reader owner callback gates completion before resetting the index', () => {
  for (const manual of [false, true])
    for (const run of [
      'done',
      'stale',
      'changed',
      'stopped',
      'error',
      'partial',
      'silent',
      'resume',
    ]) {
      const x = fixture();
      x.observe();
      const begin = playback(x, manual),
        owner = begin(run === 'resume' ? 1 : 0);
      assert.ok(owner, 'the eligible sentences must start the reader');
      if (run !== 'silent') owner.onSource('recorded');
      owner.onSentence(0);
      if (run !== 'partial') owner.onSentence(1);
      owner.onSentence(-1);
      if (run === 'stale') begin();
      if (run === 'changed') x.change({ ...x.view(), readingId: 'read-2' });
      owner.onState(['stopped', 'error'].includes(run) ? run : 'done');
      assert.equal(!!x.offer(), run === 'done', run);
    }
});
test('H08 the real layer installs the reader host and uses the fixed article policy', () => {
  const install = excerpt(
    corridor,
    '    voiceLayer = layer.installVoiceLayer({',
    '    // a reader, Settings, Page Light, or Living World drawn before',
  );
  for (const name of [
    'articlePractice',
    'findExamples',
    'readingToken',
    'launchUngradedPracticeOnce',
  ])
    assert.ok(install.includes(name), name);
  const bound = excerpt(voice, 'export function installVoiceLayer(host) {', '  const readerApi =');
  assert.match(bound, /createArticlePractice\(\s*host\.articlePractice\s*\)/);
  assert.match(voice, /noteLookup/);
  for (const name of [
    'createArticleBreakState',
    'recordReaderReveal',
    'evaluateArticleBreakOffer',
    'skipArticleBreakOffer',
  ]) {
    assert.ok(voice.includes(name + '('), name);
  }
});

test('Practice once accepts a normal bank recording and refuses a sensitive one even if directly requested', () => {
  const method = excerpt(corridor, '      approvePracticeOnce({', '      refreshListenRow:');
  const entries = [
    { tokens: [{ s: '山林' }] },
    { tokens: [{ s: 'first held' }], grim: true },
    { tokens: [{ s: 'second held' }], late: 5 },
  ];
  const D = { exampleBank: new Map([['山林', entries]]) };
  const accept = runInNewContext('({' + method + '}).approvePracticeOnce', { D });
  const plan = { sourceKind: 'bundled-example', word: '山林' };
  assert.equal(accept({ ...plan, text: '山林' }).ok, true);
  for (const text of ['first held', 'second held', 'other']) {
    assert.equal(accept({ ...plan, text }).ok, false);
  }
});
