/* global AbortController */
// Exercise real doorway, navigation, reader and return functions with authored text and synthetic UI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers';
import { runInNewContext } from 'node:vm';
import {
  prepareReadingLight,
  verifyLightAnchor,
} from '../../prototypes/corridor/modules/reading-light.mjs';
import { projectEncounterEvidence } from '../../prototypes/corridor/modules/encounter-evidence.mjs';

const read = (rel) =>
  readFileSync(new URL('../../prototypes/corridor/' + rel, import.meta.url), 'utf8');
const app = read('corridor.js');
const functionText = (name) => {
  const at = app.indexOf('function ' + name + '(');
  assert.ok(at >= 0, name);
  return app.slice(at, app.indexOf('\n}', at) + 2);
};
const turn = () => new Promise((resolve) => setImmediate(resolve));
const stories = ['n4-bookshop', 'n3-river', 'n3-nakaima-diary', 'n3-town'].map((key) =>
  JSON.parse(read('data/articles/bunki-graded-' + key + '.json')),
);

stories.push(JSON.parse(read('data/articles/bunki-essay-n2-creator-god.json')));
function fixture(view = 'reader') {
  let mount = null;
  const heard = [];
  const stack = view === 'search' ? [{ id: '橋', reading: 'はし', sheetScroll: 78 }] : [];
  const S = {
    view,
    tabRoot: view,
    stack,
    navQ: 'はし',
    searchLens: 'words',
    navigationReturns: [],
    readerPos: {},
    readerReturn: { view: 'tray' },
    revealed: new Set([5]),
    glossed: new Set(),
  };
  S.passageId = stories[1].id;
  S.taken = [];
  const window = {
    scrollY: 412,
    scrollTo(_x, y) {
      this.scrollY = y;
    },
  };
  const doc = { createElement: (t) => new Element(t) };
  class Element {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.ownerDocument = doc;
      this.children = [];
      this.style = {};
      this.dataset = {};
      this.handlers = {};
      this.textContent = '';
    }
    setAttribute(k, v) {
      this[k] = v;
    }
    append(...nodes) {
      for (const n of nodes) {
        if (typeof n !== 'string') n.parentNode = this;
        this.children.push(n);
      }
    }
    prepend(...nodes) {
      this.children.unshift(...nodes);
    }
    remove() {
      if (this.parentNode)
        this.parentNode.children = this.parentNode.children.filter((n) => n !== this);
      this.parentNode = null;
    }
    replaceChildren(...nodes) {
      for (const c of this.children) if (typeof c !== 'string') c.parentNode = null;
      this.children = [];
      this.append(...nodes);
    }
    addEventListener(k, fn) {
      this.handlers[k] = fn;
    }
    removeEventListener(k) {
      delete this.handlers[k];
    }
    click() {
      if (!this.disabled) this.handlers.click?.();
    }
    focus() {
      doc.activeElement = this;
      if (this.id === 'page-light-read-target') window.scrollY = 91;
      for (let p = this.parentNode; p; p = p.parentNode) p.handlers.focusin?.({ target: this });
    }
    get isConnected() {
      return this === main || Boolean(this.parentNode?.isConnected);
    }
  }
  const el = (t, cls, text = '') =>
    Object.assign(new Element(t), { className: cls, textContent: text });
  const main = el('main');
  const all = (e) => [e, ...e.children.filter((n) => typeof n !== 'string').flatMap(all)];
  const find = (k) =>
    all(main).find((n) => n.dataset.pq === k || n.id === k || n.textContent === k);
  doc.getElementById = find;
  const hits = [];
  const noop = () => {};
  let api;
  const ctx = {
    S,
    window,
    document: doc,
    el,
    D: { passages: stories },
    readerTicket: null,
    referenceLibrary: null,
    personalHost: null,
    pendingReferenceCollection: null,
    worldPickerEls: null,
    pageEpoch: 2,
    recordEpoch: 14,
    readingVisits: 0,
    roomTransitionUpdating: true,
    roomTransition: (fn) => fn(),
    recordReady: (e = ctx.recordEpoch) => e === ctx.recordEpoch,
    normalizeReadingKey: (s) => s,
    bi: () => true,
    tx: (_, en) => en,
    keepScroll: noop,
    retireScaleReturn: noop,
    readerTicketDeparture: noop,
    readerTicketReturned: noop,
    invokerKey: (d) => d?.id,
    rememberSheet: (d) => {
      if (stack.length) stack[0].returnFocus = d.id;
    },
    restoreDialogInvoker: noop,
    closeWorldPicker: noop,
    stopReadAloud: noop,
    ensureArticle: async (d) => d,
    passage: () => stories.find((d) => d.id === S.passageId),
    readerTokenAtIndex: (i) => ({
      scrollIntoView() {
        hits.push(i);
      },
      matches: () => true,
      classList: { contains: () => true },
    }),
    focusProseWord: noop,
    focusLearningSourceCaller: noop,
    requestAnimationFrame: (fn) => fn(),
    render() {
      api.dispose();
      main.replaceChildren();
      if (S.view === 'page-light') {
        S.tabRoot = null;
        api.renderPageLight(main, ctx.load);
      }
    },
    back() {
      api.returnFromNavigation();
    },
    targetedReadingVisit: -1,
    AbortController,
    queueMicrotask: globalThis.queueMicrotask,
    studySurfaceReady: () => true,
    getCorridorStudyBridge: () => ({ readCaptures: () => [] }),
    savedAnswerFor: noop,
    fetch: async () => ({ ok: false }),
    voiceLayer: { stop: noop },
    cancelExcerptPlayback: noop,
    playNarratedExcerpt: (q, b, id) => heard.push([q, id]),
    load: async () => ({
      prepareReadingLight,
      verifyLightAnchor,
      projectEncounterEvidence,
      mountPageLight(host, opt) {
        mount = opt;
        const target = el('button');
        target.id = 'page-light-read-target';
        target.offsetTop = 620;
        host.append(target);
        if (opt.focusId === target.id) target.focus();
        return { destroy: noop };
      },
    }),
  };
  const block = [
    'readerContextEnglish',
    'articleEnglish',
    'leavePaperQuestForTab',
    'enterTab',
    'pageLightSource',
    'pageLightDoor',
    'pageLightAccess',
    'renderPageLight',
    'keepNavigationReturn',
    'returnFromNavigation',
    'learningSourceBackLabel',
    'learningSourceCaller',
    'resumeLearningSource',
    'restoreLearningSourceCaller',
    'openPassage',
  ]
    .map(functionText)
    .join('\n');
  api = runInNewContext(
    'let pageLightController=null,learningSourceVisit=null;\n' +
      block +
      '\n({enterTab,pageLightSource,pageLightDoor,renderPageLight,returnFromNavigation,learningSourceBackLabel,resumeLearningSource,comparisonToken:()=>learningSourceVisit?.comparisonToken,dispose(){pageLightController?.destroy();pageLightController=null;}})',
    ctx,
  );
  const node = {
    t: 'word',
    id: '橋',
    reading: 'はし',
    from: { passage: stories[1].id, index: 97 },
  };
  const open = () => {
    const src = api.pageLightSource(node, 'はし');
    assert.ok(src);
    const d = api.pageLightDoor(src, 'compare');
    main.append(d);
    d.click();
  };
  return {
    api,
    ctx,
    find,
    open,
    main,
    hits,
    S,
    stack,
    doc,
    window,
    node,
    heard,
    options: () => mount,
  };
}
async function settle(n = 6) {
  while (n-- > 0) await turn();
}
test('ordinary source to a comparison then bridge essay and exact return, no audio unless tapped', async () => {
  const { api, open, hits, S, window, heard, options, find, doc } = fixture();
  open();
  await settle();
  assert.equal(S.view, 'page-light');
  let opt = options();
  assert.ok(opt);
  assert.equal(opt.intent, 'compare');
  assert.equal(opt.language, 'en');
  const row = opt.leaves[0];
  assert.equal(row.origin.index, 97);
  assert.equal(row.target.index, 691);
  assert.equal(heard.length, 0);
  opt.listen(row.origin, find('page-light-read-target'));
  await settle();
  assert.deepEqual(heard, [[row.origin.quote, row.origin.passage]]);
  opt.onChange({ index: 0, align: 87, identity: {} });
  window.scrollY = 328;
  opt.openOccurrence(row.target, 'page-light-read-target');
  await settle();
  assert.equal(S.view, 'reader');
  assert.deepEqual(hits, [691]);
  assert.equal(S.passageId, row.target.passage);
  assert.equal(
    api.comparisonToken(),
    stories.find((story) => story.id === S.passageId).tokens[691],
  );
  assert.match(api.learningSourceBackLabel(), /light/i);
  assert.equal(api.resumeLearningSource(), true);
  await settle();
  assert.equal(S.view, 'page-light');
  const after = options();
  assert.equal(api.comparisonToken(), undefined);
  assert.equal(after.state.align, 87);
  assert.equal(after.focusId, 'page-light-read-target');
  assert.equal(window.scrollY, 328);
  assert.equal(doc.activeElement.id, after.focusId);
  after.onClose();
  assert.equal(S.view, 'reader');
  assert.equal(S.passageId, row.origin.passage);
  assert.equal(window.scrollY, 412);
  opt.listen(row.target, find('page-light-read-target'));
  await settle();
  assert.equal(heard.length, 1);
});
test('mute personal or test paths, wrong token, stale epochs and deferred actions', async () => {
  let { api, S, node, ctx, open, options, heard, hits } = fixture();
  const source = (n = node) => api.pageLightSource(n, 'はし');
  assert.equal(source().index, 97);
  for (const n of [
    { ...node, from: { ...node.from, index: 96 } },
    { ...node, sourceContext: {} },
    { ...node, by: 'sensei' },
    { ...node, id: '箸' },
  ])
    assert.equal(source(n), null);
  for (let view of [
    'review',
    'lessons',
    'tests',
    'probe',
    'mock',
    'deckplay',
    'contextdeck',
    'aiquiz',
    'guided',
    'sentence-practice',
  ]) {
    S.navigationReturns = [{ view }];
    assert.equal(source(), null);
  }
  S.navigationReturns = [];
  ctx.personalHost = {};
  assert.equal(source(), null);
  ctx.personalHost = null;
  open();
  await settle();
  const opt = options();
  assert.ok(opt);
  const a = opt.leaves[0].target;
  ctx.recordEpoch++;
  opt.listen(a, { isConnected: true });
  opt.openOccurrence(a, 'page-light-read-target');
  await settle();
  assert.equal(heard.length + hits.length, 0);
  const b = fixture();
  let resolve;
  b.ctx.load = () => new Promise((r) => (resolve = r));
  b.open();
  await settle();
  b.ctx.recordEpoch++;
  resolve(await ctx.load());
  await settle();
  assert.equal(b.options(), null);
});
test('runtime imports, ordinary resolved sheet entry and both layouts are connected', () => {
  const render = functionText('renderPageLight');
  for (let name of ['page-light', 'reading-light', 'encounter-evidence'])
    assert.ok(app.includes("import('./modules/" + name + ".mjs')"));
  assert.match(functionText('renderWordNode'), /pageLightSource\(node,\s*shownReading\)/u);
  assert.match(functionText('renderWordNode'), /pageLightDoor\(/u);
  assert.match(app, /S\.view === 'page-light'\) renderPageLight\(main\)/u);
  assert.match(render, /selectTarget:\s*false/u);
  assert.match(render, /verifyLightAnchor/);
  assert.match(render, /projectEncounterEvidence/);
  assert.match(render, /readCaptures/);
  assert.doesNotMatch(
    render,
    /localStorage|submitCommand|setReaderTake|gradeReview|saveRecord|projectReadingEncounters/,
  );
  assert.ok(app.includes('pageLightController.destroy()'));
  assert.ok((app.match(/'source-reader', 'paper-quest', 'page-light'/g) || []).length >= 2);
});

test('the open app remembers at most 32 shown comparisons per owner and record generation', async () => {
  const { open, ctx, options } = fixture();
  open();
  await settle();
  const room = options();
  assert.equal(room.recent.length, 0);
  for (let i = 0; i < 40; i++) room.onChange({ identity: { n: i } }, true);
  room.onChange({ identity: { n: 99 } }, false);
  assert.equal(room.recent.length, 32);
  assert.equal(room.recent[0].n, 8);
  assert.equal(room.recent.at(-1).n, 39);
  room.onClose();
  open();
  await settle();
  assert.equal(options().recent, room.recent);
  const old = options();
  ctx.bunkiSharedStudyHost = {};
  old.onChange({ identity: { n: 50 } }, true);
  assert.equal(room.recent.at(-1).n, 39);
  old.onClose();
  open();
  await settle();
  assert.equal(options().recent.length, 0);
  options().onChange({ identity: { n: 51 } }, true);
  options().onClose();
  ctx.recordEpoch++;
  open();
  await settle();
  assert.equal(options().recent.length, 0);
});

test('comparison English follows the complete quote, never just the attribution after a question mark', async () => {
  const { open, ctx, options, main } = fixture();
  const p = JSON.parse(read('data/articles/bunki-graded-n3-gratitude-week.json'));
  const lines = JSON.parse(read('data/articles/en/' + p.file)).rows;
  ctx.D.passages = [...ctx.D.passages, p];
  open();
  await settle();
  const view = options();
  const anchor = {
    index: 396,
    passage: p.id,
    quote: '友達に「信じているの？」と聞かれた。',
    offset: 13,
    surface: '聞か',
    reading: 'きか',
  };
  assert.equal(anchor.quote.indexOf('聞か'), anchor.offset);
  const visible = view.displayAnchor(anchor, '聞かれた');
  assert.equal(visible.surface, '聞かれた');
  assert.equal(visible.reading, 'きかれた');
  assert.equal(anchor.surface, '聞か');
  assert.equal(view.displayAnchor(anchor, '別の文'), anchor);
  const draw = async (rows, copy = visible) => {
    p.english = rows;
    const line = ctx.el('p');
    line.hidden = true;
    main.append(line);
    view.englishLine(line, copy);
    await settle();
    return line;
  };
  const line = await draw(lines);
  assert.equal(line.textContent, '“Do you believe in it?” a friend asked me.');
  assert.equal(line.lang, 'en');
  assert.equal(line.hidden, false);
  assert.ok((await draw(lines.filter((row) => row[0] !== 386))).hidden);
  assert.ok((await draw(lines.filter((row) => row[0] !== 395))).hidden);
  assert.ok((await draw(lines, { ...visible, offset: 1 })).hidden);
  assert.ok(
    (await draw(lines, { ...visible, quote: visible.quote.replace('友達', '友人') })).hidden,
  );
  assert.ok((await draw([])).hidden);
  const before = ctx.el('p');
  main.append(before);
  delete p.english;
  const delayed = Promise.withResolvers();
  ctx.ensureArticleEnglish = async (book) => {
    await delayed.promise;
    book.english = lines;
  };
  view.englishLine(before, visible);
  await settle();
  view.onClose();
  delayed.resolve();
  await settle();
  assert.equal(before.textContent, '');
});

test('an English reply belongs to the exact request, even when the same file is reused', async () => {
  const { ctx } = fixture();
  const reply = Promise.withResolvers();
  ctx.fetch = () => reply.promise;
  const load = runInNewContext('(async ' + functionText('ensureArticleEnglish') + ')', ctx);
  const p = { id: 'first', file: 'one.json' };
  const stale = load(p);
  p.id = 'second';
  const response = (id) => ({ ok: true, json: async () => ({ id, rows: [[0, 1, id]] }) });
  reply.resolve(response('first'));
  await stale;
  assert.equal(p.english, undefined);
  assert.equal(p.englishMissed, undefined);
  await load(p);
  assert.equal(p.english, undefined);
  assert.equal(p.englishMissed, true);
  ctx.fetch = async () => response('second');
  assert.deepEqual(await load(p), [[0, 1, 'second']]);
  assert.equal(p.englishMissed, false);
});

test('a late translation keeps the returned reader control in place until the learner moves', async () => {
  const { api, ctx, doc, find, main, open, options, window } = fixture();
  const p = JSON.parse(read('data/articles/bunki-graded-n3-gratitude-week.json'));
  p.english = JSON.parse(read('data/articles/en/' + p.file)).rows;
  ctx.D.passages = [...ctx.D.passages, p];
  open();
  await settle();
  window.scrollY = 310;
  const id = 'page-light-read-target';
  find(id).offsetTop = 610;
  options().openOccurrence(options().leaves[0].target, id);
  await settle();
  api.resumeLearningSource();
  await settle();
  assert.equal(doc.activeElement.id, id);
  assert.equal(window.scrollY, 320);
  const paint = async () => {
    const line = ctx.el('p');
    main.append(line);
    options().englishLine(line, {
      passage: p.id,
      index: 396,
      quote: '友達に「信じているの？」と聞かれた。',
      offset: 13,
    });
    await settle();
    assert.match(line.textContent, /a friend asked me/);
  };
  find(id).offsetTop += 56;
  await paint();
  assert.equal(window.scrollY, 376);
  window.scrollY = 190;
  find(id).offsetTop += 84;
  await paint();
  assert.equal(window.scrollY, 190);
});
