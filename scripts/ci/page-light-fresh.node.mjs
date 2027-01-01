/* global AbortController */
// Exercise real doorway, navigation, reader and return functions with authored text and synthetic UI.
import test from 'node:test';
import { readingInvitation } from '../../prototypes/corridor/modules/reading-invitation.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers';
import { runInNewContext } from 'node:vm';
import {
  prepareReadingLight,
  verifyLightAnchor,
} from '../../prototypes/corridor/modules/reading-light.mjs';
import { projectEncounterEvidence } from '../../prototypes/corridor/modules/encounter-evidence.mjs';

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
      readingInvitation,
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
  const offer = () => {
    const d = api.pageLightDoor(null, 'fresh');
    if (d) {
      main.append(d);
      d.click();
    }
    return d;
  };
  return {
    api,
    ctx,
    find,
    open,
    offer,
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

const seen = (ts = 100) => ({
  id: 'synthetic-' + ts,
  kind: 'lookup',
  ts,
  seq: ts,
  install: 'artificial',
  surface: '橋',
  lemma: '橋',
  reading: 'はし',
  source: {
    context: 'ある朝、橋の下に小さな看板を見つけた。',
    venue: 'bunki-corridor',
    corridorContextKey: stories[1].id,
  },
  contextSentence: 'ある朝、橋の下に小さな看板を見つけた。',
  contextTaskKey: stories[1].id,
  location: 'typed',
});
test('the ordinary invitation starts with an unmarked later sentence, from each permitted room', async () => {
  for (const view of ['shelf', 'tray', 'me']) {
    const { offer, ctx, heard, S, options } = fixture(view);
    let reads = 0;
    ctx.getCorridorStudyBridge = () => ({
      readCaptures: () => {
        reads++;
        return [seen()];
      },
    });
    assert.equal(reads, 0);
    const button = offer();
    await settle(10);
    assert.equal(button.id, 'page-light-fresh');
    assert.doesNotMatch(button.textContent, /橋|はし|bridge/i);
    assert.equal(S.view, 'page-light');
    const o = options();
    assert.ok(o);
    assert.equal(o.intent, 'fresh');
    assert.ok(reads > 0);
    assert.equal(o.leaves[0].origin.index, 97);
    assert.equal(o.leaves[0].target.index, 691);
    assert.equal(heard.length, 0);
    assert.ok(!o.state?.revealed);
    o.onClose();
    assert.equal(S.view, view);
    assert.equal(S.navigationReturns.length, 0);
  }
});
test('a visitor gets real beginner Japanese with no claimed previous encounter', async () => {
  const station = JSON.parse(read('data/articles/bunki-graded-n5-station.json'));
  stories.push(station);
  try {
    const { offer, options } = fixture('shelf');
    offer();
    await settle(10);
    const o = options();
    assert.equal(o.intent, 'fresh');
    assert.equal(o.leaves[0].origin.passage, station.id);
    assert.equal(o.leaves[0].origin.index, 4);
    assert.equal(o.leaves[0].target.passage, stories[0].id);
    assert.equal(o.leaves[0].evidence?.origin ?? null, null);
  } finally {
    stories.pop();
  }
});
test('no access to captures when a quiz, a private host, a pending review, an active return or a stale owner intervenes', async () => {
  for (const reason of [
    'review',
    'mock',
    'focus',
    'deckplay',
    'probe',
    'tests',
    'aiQuiz',
    'personalHost',
    'pending',
    'epoch',
    'returned',
  ]) {
    const { offer, ctx, options, S } = fixture(
      ['review', 'mock', 'deckplay', 'probe', 'tests'].includes(reason) ? reason : 'shelf',
    );
    if (reason === 'personalHost') ctx.personalHost = {};
    if (reason === 'pending') S.review = { pending: true };
    if (reason === 'focus' || reason === 'aiQuiz') S[reason] = {};
    if (reason === 'returned') S.navigationReturns.push({ view: 'tests' });
    let reads = 0;
    ctx.getCorridorStudyBridge = () => ({
      readCaptures: () => {
        reads++;
        return [seen()];
      },
    });
    offer();
    if (reason === 'epoch') ctx.recordEpoch++;
    await settle(8);
    assert.equal(reads, 0, reason);
    assert.equal(options(), null, reason);
  }
});
test('late activity is discarded if permission changes while a book loads', async () => {
  const { offer, ctx, options, S } = fixture('shelf');
  let loaded = 0;
  ctx.getCorridorStudyBridge = () => ({ readCaptures: () => [seen()] });
  for (const s of stories) {
    const row = { ...s };
    delete row.tokens;
    ctx.D.passages = ctx.D.passages.map((x) => (x.id === row.id ? row : x));
  }
  ctx.ensureArticle = async (d) => {
    loaded++;
    S.aiQuiz = {};
    await turn();
    return stories.find((p) => p.id === d.id);
  };
  offer();
  await settle(10);
  assert.ok(loaded);
  assert.equal(options(), null);
});
test('a quiz arriving inside a fresh visit revokes all later history and material reads', async () => {
  for (const reason of ['quiz', 'focus', 'pending', 'otherFrame', 'course', 'owner']) {
    const { S, ctx, offer, options } = fixture('shelf');
    const loader = ctx.load,
      access = [];
    Object.defineProperty(S, 'taken', {
      get() {
        access.push('taken');
        return [];
      },
    });
    ctx.getCorridorStudyBridge = () => ({
      readCaptures() {
        access.push('capture');
        return [seen()];
      },
    });
    ctx.ensureArticle = async (row) => {
      access.push('article');
      return row;
    };
    ctx.fetch = async () => {
      access.push('index');
      return { ok: false };
    };
    const revoke = () => {
      if (reason === 'quiz') S.aiQuiz = {};
      if (reason === 'focus') S.focus = {};
      if (reason === 'pending') S.review = { pending: true };
      if (reason === 'otherFrame') S.navigationReturns.unshift({ view: 'tests' });
      if (reason === 'course') S.navigationReturns.unshift({ kanjiCourseReturn: {} });
      if (reason === 'owner') ctx.recordEpoch++;
    };
    let probed = false;
    ctx.load = async () => ({
      ...(await loader()),
      async readingInvitation(opts) {
        assert.equal(opts.current(), true);
        revoke();
        await turn();
        probed = true;
        access.push(opts.current() ? 'still-open' : 'closed');
        if (opts.allowed(stories[1].id)) access.push('allowed');
        opts.getCaptures();
        opts.getTaken();
        await opts.loadIndex();
        await opts.getArticle(stories[1].id);
        return null;
      },
    });
    offer();
    await settle(9);
    assert.ok(probed, reason);
    assert.deepEqual(access, ['closed'], reason);
    assert.equal(options(), null, reason);
  }
});
test('after a handoff a delayed fresh reader cannot open a passage or play a late excerpt', async () => {
  for (const kind of ['audio', 'passage']) {
    const { ctx, S, offer, options, heard } = fixture('shelf');
    ctx.getCorridorStudyBridge = () => ({ readCaptures: () => [seen()] });
    const loader = ctx.load;
    ctx.load = async () => ({
      ...(await loader()),
      async verifyLightAnchor(anchor) {
        await turn();
        S.review = { pending: true };
        return anchor;
      },
    });
    offer();
    await settle(9);
    const visit = options();
    assert.ok(visit?.leaves.length);
    const row = visit.leaves[0];
    if (kind === 'audio') visit.listen(row.target, { isConnected: true });
    if (kind === 'passage') visit.openOccurrence(row.origin, 'page-light-read-origin');
    await settle(6);
    assert.deepEqual(heard, []);
    assert.notEqual(S.view, 'reader');
  }
});

test('A cold Study surface still reads the scoped journal on first entry, without warming a quiz or falling through between learners', async () => {
  const { offer, ctx, options, heard, S } = fixture('shelf');
  let reads = 0;
  ctx.studySurfaceReady = () => false;
  ctx.getCorridorStudyBridge = () => ({
    readCaptures() {
      reads++;
      return [seen()];
    },
  });
  assert.equal(reads, 0);
  offer();
  await settle(12);
  assert.equal(S.view, 'page-light');
  assert.ok(reads > 0);
  const o = options();
  assert.ok(o);
  assert.equal(o.leaves[0].origin.index, 97);
  assert.equal(o.leaves[0].target.index, 691);
  assert.ok(!o.state?.revealed);
  assert.equal(heard.length, 0);
  o.onClose();
  assert.equal(S.view, 'shelf');

  const blocked = fixture('shelf');
  blocked.ctx.studySurfaceReady = () => false;
  blocked.ctx.getCorridorStudyBridge = () => {
    throw new Error('unavailable');
  };
  const original = reads;
  blocked.S.review = { pending: true };
  assert.ok(!blocked.offer());
  await settle();
  assert.equal(reads, original);
  assert.ok(!blocked.options());
});

const tell = (o, revealed, other = {}) => {
  const l = o.leaves[0];
  o.onChange({ index: 0, revealed, align: 50, identity: { ...l, intent: o.intent, ...other } });
};
const again = async (x) => {
  assert.ok(x.offer());
  await settle(10);
  return x.options();
};
test('only a current plain-to-disclosed pair spends a front, with no change to the record', async () => {
  for (const how of [
    'closed',
    'ordinary',
    'restored',
    'stale',
    'wrong-anchor',
    'epoch',
    'paired',
    'quiz',
  ]) {
    const x = fixture('shelf');
    const rows = Object.freeze([Object.freeze(seen())]);
    x.ctx.getCorridorStudyBridge = () => ({ readCaptures: () => rows });
    const before = JSON.stringify([x.S.taken, x.S.readDone, x.S.readerPos, rows]);
    const o = await again(x);
    assert.equal(o.leaves.length, 1);
    if (how !== 'restored') tell(o, false);
    if (how === 'stale') o.onClose();
    if (how === 'quiz') x.S.review = { pending: true };
    if (how !== 'closed')
      tell(
        o,
        true,
        how === 'wrong-anchor' ? { target: { ...o.leaves[0].target, offset: 97 } } : {},
      );
    if (how === 'quiz') delete x.S.review;
    if (how !== 'stale') o.onClose();
    if (how === 'epoch') x.ctx.recordEpoch++;
    if (how === 'paired') x.ctx.bunkiSharedStudyHost = {};
    const next = await again(x);
    assert.notEqual(next, o);
    assert.equal(next.reread, how === 'ordinary', how);
    assert.equal(next.leaves[0].target.index, 691);
    assert.equal(next.leaves[0].evidence.target, null);
    assert.ok(!next.state?.revealed);
    next.onClose();
    assert.deepEqual(x.heard, []);
    assert.equal(JSON.stringify([x.S.taken, x.S.readDone, x.S.readerPos, rows]), before);
  }
});
test('a general opening follows a real goal or a finished volume, never a made-up encounter', async () => {
  const station = JSON.parse(read('data/articles/bunki-graded-n5-station.json'));
  const book = stories[0],
    river = stories[1],
    essay = stories.at(-1);
  for (const how of ['new', 'N3', 'N4', 'finished', 'removed', 'denied']) {
    const x = fixture('shelf');
    x.ctx.D.passages = [station, book, river, essay];
    // M10 · the learner's one level (learnerLevel: the slider's, else the Me goal) chooses the opening
    if (how === 'N3' || how === 'N4') x.ctx.learnerLevel = () => how;
    if (how === 'finished' || how === 'removed') x.S.readDone = { [river.id]: 1200 };
    if (how === 'removed') x.ctx.D.libraryDiscoverable = (r) => r.id !== river.id;
    if (how === 'denied') x.ctx.D.passages = [station, { ...book, private: true }];
    const o = await again(x);
    if (how === 'denied') {
      assert.equal(o.leaves.length, 0);
      o.onClose();
      continue;
    }
    assert.ok(o.leaves.length > 0, how);
    assert.equal(o.personalized, false);
    // with a level chosen, the line shown (from the other story) is at the level: its story is the one expected
    const leveled = how === 'N3' || how === 'N4';
    const expected = how === 'N4' ? book : how === 'N3' || how === 'finished' ? river : station;
    const [origin, target] = leveled ? ['target', 'origin'] : ['origin', 'target'];
    assert.equal(o.leaves[0][origin].passage, expected.id, how);
    assert.equal(o.leaves[0].evidence.origin, null);
    assert.equal(o.leaves[0].evidence.target, null);
    assert.notEqual(o.leaves[0][target].passage, expected.id);
    assert.equal(Object.hasOwn(x.S.readDone || {}, o.leaves[0].target.passage), false);
    assert.ok(!o.state?.revealed);
    assert.deepEqual(x.heard, []);
    o.onClose();
  }
});
test('same shared host across two rooms, replacement or retirement on a later click', async () => {
  const x = fixture('shelf'),
    host = { closed: () => false };
  x.ctx.bunkiSharedStudyHost = host;
  x.ctx.isSharedHostClosed = (h) => h.closed();
  x.ctx.getCorridorStudyBridge = () => ({ readCaptures: () => [seen()] });
  const o = await again(x);
  tell(o, false);
  tell(o, true);
  o.onClose();
  x.S.view = 'tray';
  const second = await again(x);
  assert.equal(second.reread, true);
  tell(second, false);
  host.closed = () => true;
  let accepted = false;
  await second.confirmPage(0, () => {
    accepted = true;
  });
  assert.equal(accepted, false);
  second.onClose();
  x.ctx.bunkiSharedStudyHost = { closed: () => false };
  x.S.view = 'me';
  const third = await again(x);
  assert.equal(third.reread, false);
  third.onClose();
});
