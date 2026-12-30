// Exercise real doorway, navigation, reader and return functions with authored text and synthetic UI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers';
import { runInNewContext } from 'node:vm';
import { mountPaperQuest } from '../../prototypes/corridor/modules/paper-quest.mjs';

const read = (rel) =>
  readFileSync(new URL('../../prototypes/corridor/' + rel, import.meta.url), 'utf8');
const app = read('corridor.js');
const functionText = (name, source = app) => {
  const at = source.indexOf('function ' + name + '(');
  assert.ok(at >= 0, name);
  return source.slice(at, source.indexOf('\n}', at) + 2);
};
const turn = () => new Promise((resolve) => setImmediate(resolve));
const stories = ['n4-bookshop', 'n3-river', 'n3-nakaima-diary'].map((key) =>
  JSON.parse(read('data/articles/bunki-graded-' + key + '.json')),
);

test('both Practice layouts, shelf Tools and the resolved word sheet use the isolated room', () => {
  assert.equal((app.match(/practice\.append\(paperQuestDoor\('learn'\)\)/gu) || []).length, 2);
  assert.ok(app.includes("readTools.append(paperQuestDoor('read'))"));
  assert.ok(app.includes('!unresolved && paperQuestWord(label, shownReading)'));
  assert.ok(app.includes("S.view === 'paper-quest') renderPaperQuest(main)"));
  assert.match(read('index.html'), /rel="stylesheet" href="rooms\/paper-quest\.css"/u);
  assert.ok(app.includes("import('./modules/paper-quest.mjs')"));
  assert.ok(app.includes('paperQuestController.destroy()'));
  assert.doesNotMatch(
    functionText('renderPaperQuest'),
    /localStorage|submitCommand|setReaderTake|gradeReview|saveRecord|onFinish/u,
  );
});

function fixture(view = 'search') {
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
      if (this.id === 'paper-quest-source') window.scrollY = 91;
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
  const holds = [];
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
    recordDeparted: false,
    readingVisits: 0,
    roomTransitionUpdating: true,
    roomTransition: (fn) => fn(),
    recordReady: (e = ctx.recordEpoch) => e === ctx.recordEpoch,
    normalizeReadingKey: (s) => s,
    bi: () => true,
    tx: (_, en) => en,
    keepScroll: noop,
    returnToReaderLine: noop,
    // Back ends in the app's own finishClampedReturn; it asks for a hold only where the page came back short.
    holdPlace: (distance) => holds.push(distance()),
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
      if (S.view === 'paper-quest') {
        S.tabRoot = null;
        api.renderPaperQuest(main, ctx.load);
      }
    },
    back() {
      api.returnFromNavigation();
    },
    load: async () => ({ mountPaperQuest }),
  };
  const block = [
    'paperQuestReady',
    'leavePaperQuestForTab',
    'keepDoorReturn',
    'enterTab',
    'paperQuestDoor',
    'paperQuestWord',
    'renderPaperQuest',
    'keepNavigationReturn',
    'returnFromNavigation',
    'learningSourceBackLabel',
    'learningSourceCaller',
    'resumeLearningSource',
    'restoreLearningSourceCaller',
    'openPassage',
  ]
    .map((name) => functionText(name))
    .concat(functionText('finishClampedReturn', read('modules/return.mjs')))
    .join('\n');
  api = runInNewContext(
    'let paperQuestController=null, learningSourceVisit=null;\n' +
      block +
      '\n({enterTab,paperQuestDoor,paperQuestWord,renderPaperQuest,returnFromNavigation,learningSourceBackLabel,resumeLearningSource,dispose(){paperQuestController?.destroy();paperQuestController=null;}})',
    ctx,
  );
  const open = () => {
    const d = api.paperQuestDoor(view === 'search' ? 'word' : view === 'shelf' ? 'read' : 'learn');
    main.append(d);
    d.click();
  };
  return { api, ctx, find, open, main, hits, holds, stack, S, doc, window };
}

test('every door and the first page name the level the three stories really have', async () => {
  const levels = stories.map((story) => story.authorLevel);
  assert.deepEqual(levels, ['N4', 'N3', 'N3']);
  const named = `${levels[0]} to ${levels.at(-1)}`;
  for (const [view, from] of Object.entries({ shelf: 'read', dojo: 'learn', search: 'word' })) {
    const { api } = fixture(view);
    const door = api.paperQuestDoor(from);
    const text = [door, ...door.children].map((node) => node.textContent).join(' ');
    assert.ok(text.includes(named), `${from}: ${text}`);
    assert.doesNotMatch(text.replace(named, ''), /N[1-5]/u);
  }
  const { find, open } = fixture('dojo');
  open();
  await turn();
  assert.ok(find(named), 'the first page');
  assert.match(find(named).className, /\bpq-level\b/u, 'a quiet line, not part of the name');
  assert.match(
    read('rooms/paper-quest.css'),
    /\.pq-head h2 \.pq-level \{[^}]*font: 400 [^}]*--color-muted/u,
  );
});

test('three doors, real source, focus, route, search context and no changed selection', async () => {
  for (const view of ['search', 'dojo', 'shelf']) {
    const { api, find, open, hits, holds, stack, S, doc, window } = fixture(view);
    open();
    await turn();
    assert.equal(S.view, 'paper-quest');
    assert.ok(find('Three Lost Bookmarks'));
    assert.ok(!find('三枚のしおり'));
    find('tab-1').click();
    find('pick-1').click();
    window.scrollY = 235;
    const old = find('source');
    old.click();
    old.click();
    assert.deepEqual(hits, [97]);
    assert.equal(S.passageId, stories[1].id);
    assert.equal(S.view, 'reader');
    assert.match(api.learningSourceBackLabel(), /bookmarks/iu);
    assert.equal(api.resumeLearningSource(), true);
    await turn();
    assert.equal(S.view, 'paper-quest');
    assert.ok(find('source') && doc.activeElement === find('source'));
    assert.equal(window.scrollY, 235);
    find('close').click();
    assert.equal(S.view, view);
    assert.equal(S.stack, stack);
    assert.equal(S.tabRoot, view);
    assert.equal(S.readerReturn.view, 'tray');
    assert.equal(S.navQ, 'はし');
    assert.equal(S.searchLens, 'words');
    assert.equal(window.scrollY, 412);
    assert.deepEqual(holds, []);
    assert.deepEqual([...S.revealed], [5]);
    if (view === 'search') assert.equal(S.sheetReturnFocus, 'paper-quest-word');
    assert.equal(S.navigationReturns.length, 0);
  }
});

test('a press on a door the room draws again before its change still opens the bookmarks, and Back finds the new door', async () => {
  for (const [view, from] of [
    ['dojo', 'learn'],
    ['shelf', 'read'],
    ['search', 'word'],
  ]) {
    const { api, ctx, find, main, S } = fixture(view);
    const changes = [];
    ctx.roomTransition = (change) => changes.push(change);
    const drawn = () => {
      const door = api.paperQuestDoor(from);
      main.replaceChildren(door);
      return door;
    };
    drawn().click();
    const again = drawn();
    changes.shift()();
    await turn();
    assert.equal(S.view, 'paper-quest', from);
    assert.equal(S.navigationReturns.at(-1).focus, again.id);
    find('close').click();
    assert.equal(S.view, view);

    // the learner went to another room, or pressed twice: the late change opens nothing more
    drawn().click();
    S.view = 'me';
    changes.shift()();
    assert.equal(S.view, 'me');
    S.view = view;
    const twice = drawn();
    twice.click();
    twice.click();
    changes.shift()();
    changes.shift()();
    assert.equal(S.navigationReturns.length, 1);
  }
});

test('no unresolved pronunciation, graded or nested entry, stale identity or late import', async () => {
  const { api, ctx, open, find, S } = fixture();
  assert.ok(api.paperQuestWord('橋', 'はし'));
  assert.ok(!api.paperQuestWord('端', 'たん'));
  assert.ok(!api.paperQuestWord('嘴', 'はし'));
  for (const view of ['review', 'mock', 'tests', 'lessons', 'guided']) {
    S.navigationReturns = [{ view }];
    assert.ok(!api.paperQuestWord('橋', 'はし'));
  }
  S.navigationReturns = [];
  let resolve;
  ctx.load = () =>
    new Promise((done) => {
      resolve = done;
    });
  open();
  ctx.recordEpoch++;
  resolve({ mountPaperQuest });
  await turn();
  assert.ok(!find('pick-0'));
  find('Back').click();
  assert.equal(S.view, 'shelf');
  assert.equal(S.stack.length, 0);
});

test('failed module load gives a usable retry and Escape without stealing overlay shortcuts', async () => {
  const { ctx, open, find, S } = fixture('dojo');
  let unavailable = true;
  ctx.load = async () => {
    if (unavailable) throw Error('private.json');
    return { mountPaperQuest };
  };
  open();
  await turn();
  assert.ok(find('Back'));
  unavailable = false;
  find('Try again').click();
  await turn();
  assert.ok(find('pick-0'));
  const escape = () =>
    find('paper-quest-host').handlers.keydown({ key: 'Escape', preventDefault() {} });
  S.navOpen = true;
  escape();
  assert.equal(S.view, 'paper-quest');
  S.navOpen = false;
  escape();
  assert.equal(S.view, 'dojo');
});

test('switching straight to the shelf retires only the abandoned game and leaves a later lookup usable', async () => {
  for (const source of [false, true])
    for (const departure of ['shelf', 'dojo', 'tests']) {
      const { api, open, find, S } = fixture('dojo');
      const before = { destination: 'dojo', view: 'shelf' };
      S.navigationReturns.push(before);
      open();
      await turn();
      if (source) {
        find('pick-0').click();
        find('source').click();
        assert.equal(S.view, 'reader');
      }
      const left = S.view;
      api.enterTab({ view: departure }, null, false);
      assert.equal(S.view, departure);
      // the game stands aside: the room holds only the way back to it
      assert.equal(S.navigationReturns.length, 2);
      assert.equal(S.navigationReturns[0], before);
      assert.ok(!S.navigationReturns.some((frame) => frame.paperQuest));
      if (departure === 'shelf') assert.ok(api.paperQuestWord('端', 'はし'));
      assert.equal(api.returnFromNavigation(), true);
      await turn();
      assert.equal(S.view, left);
      if (source) assert.equal(api.resumeLearningSource(), true);
      await turn();
      assert.equal(S.view, 'paper-quest');
      assert.ok(find(source ? 'source' : 'pick-0'));
      find('close').click();
      assert.equal(S.view, 'dojo');
      assert.equal(S.navigationReturns.length, 1);
      assert.equal(S.navigationReturns[0], before);
    }
});

test('a nested settings detour and Back preserve the visit', async () => {
  const { api, open, find, S } = fixture('dojo');
  open();
  await turn();
  find('pick-0').click();
  api.enterTab({ view: 'me' }, null, false);
  assert.equal(S.view, 'me');
  assert.equal(S.navigationReturns.length, 2);
  assert.equal(api.returnFromNavigation(), true);
  await turn();
  assert.ok(find('source'));
  find('close').click();
  assert.equal(S.view, 'dojo');
});

test('a window that does not own the record still opens the bookmarks; a record that leaves ends the visit', async () => {
  // The previews are framed beside the compare board, so the same build is often open twice. Only one window owns
  // the record; the game writes nothing to it, so the other window's door must still open it (FIX.md, 2026-12-20).
  const { ctx, open, find, S, main, api } = fixture();
  ctx.recordReady = () => false;
  open();
  await turn();
  assert.equal(S.view, 'paper-quest');
  assert.ok(find('pick-0'), 'the game is mounted in a window without the record');
  find('close').click();
  ctx.recordDeparted = true;
  const door = api.paperQuestDoor('word');
  main.append(door);
  assert.equal(door.disabled, true, 'a departed record leaves the door closed');
  door.click();
  assert.notEqual(S.view, 'paper-quest');
});
