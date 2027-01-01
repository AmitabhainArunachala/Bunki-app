/* global AbortController */
// Exercise real doorway, navigation, reader and return functions with authored text and synthetic UI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers';
import { runInNewContext } from 'node:vm';
import {
  pagePair,
  prepareReadingLight,
  verifyLightAnchor,
} from '../../prototypes/corridor/modules/reading-light.mjs';
import { projectEncounterEvidence } from '../../prototypes/corridor/modules/encounter-evidence.mjs';

import { CORRIDOR_REQUIRED_ROOTS, CORRIDOR_SOURCE_ONLY_ASSETS } from '../corridor-assets.mjs';
import { pageLightHost } from '../../prototypes/corridor/modules/room-host.mjs';
import { createPageLightRoom } from '../../prototypes/corridor/modules/rooms/page-light/index.mjs';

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
  const doc = {
    createElement: (t) => new Element(t),
    // the way back asks for a long sentence card, and none stands here
    querySelector: (at) => (at === '#mini[data-flow="document"]' ? null : assert.fail(at)),
  };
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
    returnToReaderLine: noop,
    retireScaleReturn: noop,
    readerTicketDeparture: noop,
    readerTicketReturned: noop,
    invokerKey: (d) => d?.id,
    rememberSheet: (d) => {
      if (stack.length) stack[0].returnFocus = d.id;
    },
    restoreDialogInvoker: noop,
    finishClampedReturn: noop,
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
    studySurfaceReady: () => true,
    getCorridorStudyBridge: () => ({ readCaptures: () => [] }),
    savedAnswerFor: noop,
    fetch: async () => ({ ok: false }),
    voiceLayer: { stop: noop },
    cancelExcerptPlayback: noop,
    playNarratedExcerpt: (q, b, id) => heard.push([q, id]),
    load: async () => ({
      pagePair,
      prepareReadingLight,
      verifyLightAnchor,
      projectEncounterEvidence,
      mountPageLight(host, opt) {
        mount = opt;
        const target = el('button');
        target.id = 'page-light-read-target';
        host.append(target);
        if (opt.focusId === target.id) target.focus();
        return { destroy: noop };
      },
    }),
  };
  const room = createPageLightRoom(
    pageLightHost(() => ctx),
    ctx,
  );
  ctx.renderPageLight = room.renderPageLight;
  ctx.dispose = room.destroy;
  const block = [
    'leavePaperQuestForTab',
    'keepDoorReturn',
    'enterTab',
    'pageLightSource',
    'pageLightDoor',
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
    'var learningSourceVisit=null;\n' +
      block +
      '\n({enterTab,pageLightSource,pageLightDoor,renderPageLight,returnFromNavigation,learningSourceBackLabel,resumeLearningSource,dispose})',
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
    room,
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
  assert.match(api.learningSourceBackLabel(), /light/i);
  assert.equal(api.resumeLearningSource(), true);
  await settle();
  assert.equal(S.view, 'page-light');
  const after = options();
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
test('a particle page opens its own pair of lines, and Back returns to that page and that row', async () => {
  const files = new Map(
    JSON.parse(read('data/articles/index.json')).articles.map((row) => [row.id, row.file]),
  );
  const pair = pagePair('room-exit').choices[0];
  for (const { passage } of [pair.origin, pair.target])
    if (!stories.some((story) => story.id === passage))
      stories.push(JSON.parse(read('data/articles/' + files.get(passage))));
  for (const view of ['grammar', 'search', 'reader', 'shelf']) {
    const { api, S, stack, main, options, window, heard } = fixture(view);
    stack.splice(0, stack.length, { t: 'particle', id: 'wo' });
    const door = api.pageLightDoor({ pair: 'room-exit' }, 'compare');
    assert.equal(door.id, 'page-light-room-exit');
    main.append(door);
    door.click();
    await settle();
    assert.equal(S.view, 'page-light');
    const opt = options();
    assert.equal(opt.intent, 'compare');
    assert.equal(opt.leaves.length, 1);
    assert.equal(opt.leaves[0].origin.quote, pair.origin.quote);
    assert.equal(opt.leaves[0].target.quote, pair.target.quote);
    assert.equal(heard.length, 0);
    window.scrollY = 9;
    opt.onClose();
    assert.equal(S.view, view);
    assert.equal(S.stack[0].id, 'wo');
    assert.equal(S.stack[0].returnFocus, 'page-light-room-exit');
    assert.equal(window.scrollY, 412);
  }
  for (const view of ['review', 'tests', 'mock', 'lessons', 'guided']) {
    const { api } = fixture(view);
    assert.equal(api.pageLightDoor({ pair: 'room-exit' }, 'compare'), null, view);
  }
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
test('runtime imports, ordinary resolved sheet entry and both layouts are connected', async () => {
  const { S, open, options, ctx } = fixture();
  S.taken = Object.freeze([]);
  S.readDone = Object.freeze({ held: 1 });
  const { taken, readDone } = S;
  let occurrence;
  const openPassage = ctx.openPassage;
  ctx.openPassage = (id, args) => {
    occurrence = { id, args };
    openPassage(id, args);
  };
  open();
  await settle();
  const opt = options();
  const target = opt.leaves[0].target;
  opt.onChange({ index: 0, align: 25 });
  opt.openOccurrence(target, 'page-light-read-target');
  await settle();
  assert.equal(occurrence.id, target.passage);
  assert.equal(occurrence.args.selectTarget, false);
  assert.equal(occurrence.args.markPlace, true);
  assert.equal(S.taken, taken);
  assert.equal(S.readDone, readDone);
  const render = read('modules/rooms/page-light/index.mjs');
  assert.match(functionText('renderWordNode'), /pageLightSource\(node,\s*shownReading\)/u);
  assert.match(functionText('renderWordNode'), /pageLightDoor\(/u);
  assert.match(app, /S\.view === 'page-light'\) pageLightController\.renderPageLight\(main\)/u);
  assert.match(render, /verifyLightAnchor/);
  assert.match(render, /projectEncounterEvidence/);
  assert.match(render, /readCaptures/);
  assert.doesNotMatch(
    render + read('modules/room-host.mjs'),
    /localStorage|submitCommand|setReaderTake|gradeReview|saveRecord|projectReadingEncounters/,
  );
  assert.ok(app.includes('pageLightController.destroy()'));
  assert.ok((app.match(/'source-reader', 'paper-quest', 'page-light'/g) || []).length >= 2);
});

test('only the mounted room receives Listen refresh and one disposal', async () => {
  const { room, open, ctx } = fixture();
  const load = ctx.load;
  const calls = [];
  ctx.load = async () => ({
    ...(await load()),
    mountPageLight: () => ({
      syncListen: () => calls.push('sync'),
      destroy: () => calls.push('destroy'),
    }),
  });
  room.syncListen();
  open();
  await settle();
  fixture().room.destroy();
  room.syncListen();
  room.destroy();
  room.destroy();
  room.syncListen();
  assert.deepEqual(calls, ['sync', 'destroy']);
});

test('a load finishing after disposal cannot mount even while the old host is connected', async () => {
  const { room, open, ctx, options } = fixture();
  open();
  room.destroy();
  await settle();
  assert.equal(options(), null);
  ctx.render();
  await settle();
  assert.ok(options());
});

test('Listen follows the current voice and narration after the pair opens', async () => {
  const { ctx, open, options } = fixture();
  ctx.voiceLayer = null;
  open();
  await settle();
  const { leaves, canListen } = options();
  const { origin } = leaves[0];
  assert.equal(canListen(origin), false);
  ctx.articleNarration = {};
  ctx.voiceLayer = {
    canSayExcerpt: ({ text, sourceId, narration }) =>
      text === origin.quote && sourceId === origin.passage && narration === ctx.articleNarration,
  };
  assert.equal(canListen(origin), true);
  ctx.articleNarration = {};
  assert.equal(canListen(origin), true);
  ctx.voiceLayer = null;
  assert.equal(canListen(origin), false);
});

test('the host keeps changes on the navigation visit and closes an orphan to the shelf', async () => {
  const { ctx, S, main, room, open, options } = fixture();
  open();
  await settle();
  const visit = S.navigationReturns.at(-1).pageLight;
  const state = { index: 0, align: 42 };
  options().onChange(state);
  assert.equal(visit.state, state);
  assert.equal(visit.active, visit.choices[0]);
  options().onClose();
  options().onChange({ index: 0, align: 81 });
  assert.equal(visit.state, state);
  S.view = 'page-light';
  S.navigationReturns = [];
  room.renderPageLight(main, ctx.load);
  main.children.at(-1).children.at(-1).click();
  assert.equal(S.view, 'shelf');
});

test('comparison loads its three modules on entry and only a fresh invitation loads the fourth', () => {
  const room = read('modules/rooms/page-light/index.mjs');
  const adapter = read('modules/room-host.mjs');
  assert.doesNotMatch(room + adapter, /^\s*import\s/mu);
  const entry = room.indexOf('function renderPageLight(');
  assert.ok(entry >= 0 && !room.slice(0, entry).includes('import('));
  for (const name of ['page-light', 'reading-light', 'encounter-evidence']) {
    assert.ok(room.includes("import('../../" + name + ".mjs')"));
  }
  assert.match(
    room,
    /port\.visit\?\.intent === 'fresh'\s*\? \[import\('\.\.\/\.\.\/reading-invitation\.mjs'\)\] : \[\]/u,
  );
  assert.equal(room.match(/import\(/gu).length, 4);
});

test('both entry files are available offline, once, and are included in the packaged modules', () => {
  const shell = read('sw.js').match(/const SHELL = \[([\s\S]*?)\];/u)[1];
  assert.ok(CORRIDOR_REQUIRED_ROOTS.includes('modules'));
  for (const path of ['modules/room-host.mjs', 'modules/rooms/page-light/index.mjs']) {
    assert.equal(shell.split("'" + path + "'").length - 1, 1);
    assert.equal(CORRIDOR_SOURCE_ONLY_ASSETS.includes(path), false);
    assert.ok(app.includes("from './" + path + "'"));
    assert.ok(read(path).length > 0);
  }
});

test('the gloss uses the reader entry at the verified index and ignores a retired visit', async () => {
  const { ctx, open, options, find, room } = fixture();
  const seen = [];
  ctx.readerEntryNode = (token, index, passage) => {
    assert.equal(token, passage.tokens[index]);
    return { t: 'word', id: token.b, from: { passage: passage.id, index } };
  };
  ctx.go = (node, { invoker }) => seen.push([node, invoker]);
  open();
  await settle();
  const opt = options(),
    anchor = opt.leaves[0].target;
  const button = find('page-light-read-target');
  opt.openWord({ ...anchor, index: 0 }, button);
  await settle();
  assert.deepEqual(seen, [
    [
      { t: 'word', id: anchor.word, from: { passage: anchor.passage, index: anchor.index } },
      button,
    ],
  ]);
  opt.openWord(anchor, button);
  room.destroy();
  await settle();
  assert.equal(seen.length, 1);
});
