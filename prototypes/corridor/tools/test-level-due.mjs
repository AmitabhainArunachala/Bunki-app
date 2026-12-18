// Run the actual room selectors with synthetic views, queues and bookmarks.
// No application mount, deck downloads or learner records.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { createLearningLevel, STOPS } from '../modules/learning-level.mjs';
import { createGuidedState, reduceGuidedState } from '../guided-session-engine.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
function lift(path, names) {
  const source = read(path);
  return names.split(' ').map(name => {
    const i = source.indexOf('function ' + name + '('), end = source.indexOf('\n}', i);
    assert.ok(i >= 0 && end > i, name);
    return source.slice(i, end + 2);
  }).join('\n');
}
const app = read('corridor.js');
const section = (from, to) => {
  const start = app.indexOf(from), end = app.indexOf(to, start);
  assert.ok(start >= 0 && end > start, from);
  return app.slice(start, end);
};
const script = [
  section('const learnUpdates =', 'function learnTestCounts('),
  section('const deckSummaryPending =', 'let learnStageAsked'),
  lift('modules/learning-level.mjs', 'levelPicker'),
  lift('modules/study-host.mjs', 'guidedDoorInJlptRoom levelSitting nextDeckSitting todayDeckDoor'),
  lift('corridor.js', 'renderTray deckBegun renderDojoDecks guidedPracticeOffer studyHallDoors renderStudyHall renderTests renderMock'),
].join('\n');
const index = JSON.parse(read('guided/sets/index.json')).sets;
const session = index[0];
const key = 'kairo-guided-session-v1:' + session.id;
const started = reduceGuidedState(createGuidedState(session.id, ['one']), { type: 'START' });
const noop = () => {};
function el(tag, className = '', textContent = '') {
  const events = {};
  return {
    tag, className, textContent, children: [], dataset: {}, isConnected: true,
    style: { setProperty: noop }, classList: { add: noop, remove: noop }, setAttribute: noop,
    addEventListener(type, fn) { events[type] = fn; },
    fire(type) { events[type]({ currentTarget: this }); },
    append(...children) {
      for (const c of children) { assert.ok(c && typeof c === 'object'); c.parentNode = this; this.children.push(c); }
    },
    after(c) { this.parentNode.append(c); },
    insertBefore(c, last) { this.children.splice(this.children.indexOf(last), 0, c); },
    get lastChild() { return this.children.at(-1); },
    nodes() { return [this, ...this.children.flatMap(c => c.nodes())]; },
    querySelector(q) {
      return this.nodes().find(n => q === '.' + n.className ||
        (q === '[data-exam-level][aria-pressed="true"]' && n.dataset.examLevel) ||
        (q === '[data-guided-door]' && n.dataset.guidedDoor));
    },
  };
}
function fixture(stop = 'N5') {
  const level = createLearningLevel(null);
  level.choose(stop);
  const store = new Map(), opens = [], rows = {}, redraws = [];
  const scope = {
    STOPS, learningLevel: level, el, tx: (ja, en) => en, bi: () => true, withEn: node => node,
    S: { view: 'tray', taken: [], srs: {}, lists: {} }, window: {},
    document: { createElement: el, createTextNode: text => el('text', '', text) },
    ROOM_NAMES: { rooms: { tray: ['今日','Today'], tests: ['試験','Tests'] } },
    localStorage: { getItem: k => store.get(k) ?? null },
    DOJO_DECKS: ['n1','n2','shared-grammar'].map(id => ({ id, en: id, ja: id })),
    deckSummaries: rows, OWN_LOOKUP_DECKS: [],
    loadDeckPlayer: async () => ({ summary: async id => rows[id] ?? null }),
    deckWordsBegun: () => 0, dojoMoreOpen: false, placesLayout: () => true, sharedStudyActive: () => true,
    learnHead: () => el('header'), openDeck: (id, options) => opens.push([id, options?.autoStart]),
    openGuidedRoom: from => opens.push(from), guidedRoom: null, speakAvailable: () => false,
    nextLevelLesson: noop, learnTestCounts: () => ({}), mockLengthsRow: noop, openAssessmentDoor: noop,
    renderFocusSitting: noop, paperQuestDoor: () => el('button'), practiceSelection: noop,
    mockHistoryBrowse: false, receivedPracticeSelection: null, assessmentViewModule: {},
    recordViewSurface: noop, todayWordOfDay: noop, todayReadPick: noop, recordEpoch: 1,
    todayDateline: () => '', todayScene: () => el('section'), requestAnimationFrame: noop,
    renderTodayLine: (a,b,button) => button, renderTodayRecord: () => el('details'), recordReady: () => true,
    pageLightDoor: noop, renderSentencePracticeLibrary: noop, recordSizeNudge: noop, sheetTakeLabel: () => 'Save',
    renderReadingPlaces: () => el('p'), renderRecordNotes: () => el('p'), renderPortRow: noop, renderNoteDoor: noop,
    render: () => redraws.push(level.value),
  };
  runInNewContext(script + '\nlearnScope(); globalThis.pendingReads = deckSummaryPending;', scope);
  function draw(fn, ...args) { const main = el('main'); fn(main, ...args); return main; }
  const decks = () => draw(scope.renderDojoDecks).nodes().filter(n => /^n[1-5]$/.test(n.dataset.deck));
  const tray = () => draw(scope.renderTray);
  const catalog = selected => {
    scope.assessmentRoom = { render(main) {
      if (selected) {
        const choice = el('button');
        choice.dataset.examLevel = selected;
        main.append(choice, el('div','exam-lengths'));
      }
      return true;
    }};
    return draw(scope.renderMock).querySelector('[data-guided-door]');
  };
  return { scope, store, opens, rows, redraws, level, draw, decks, tray, catalog };
}
const fresh = { lastReviewedAt: 8, fresh: 2, total: 2, due: 0 };
const due = { due: 1, total: 1, fresh: 0 };
const unfinished = { authority: 'shared-v4', pendingAttemptAt: 8, total: 0, due: 0, everyDue: 0, fresh: 0 };

test('Today picker changes the actual offer through All, Auto and each stop', async () => {
  const { rows, level, tray, redraws } = fixture('all');
  level.suggest({level: 'N2'});
  Object.assign(rows, { n1: fresh, n2: { ...fresh, lastReviewedAt: 4 } });
  for (const stop of STOPS) {
    const picker = tray().querySelector('.learning-level');
    picker.value = stop;
    picker.fire('change');
    assert.equal(redraws.at(-1), level.value);
    const door = tray().querySelector('.today-deck-door');
    await door._bunkiTodayReady;
    const expected = { auto: 'n2', all: 'n1', N1: 'n1', N2: 'n2' };
    assert.equal(door.dataset.stageDeck, expected[stop], stop);
  }
});

test('Today keeps off-level reviews and the unfinished first card ahead of fresh work', async () => {
  const { tray, rows, opens } = fixture();
  Object.assign(rows, { n1: due, n2: fresh });
  for (const pending of [false, true]) {
    if (pending) rows.n2 = unfinished;
    const door = tray().querySelector('.today-deck-door');
    await door._bunkiTodayReady;
    door.fire('click');
  }
  assert.deepEqual(opens, [['n1','due'], ['n2','resume']]);
});

test('A missing summary or another deck’s due total cannot advertise a new off-level deck', async () => {
  const { decks, rows, scope, level, store, opens } = fixture();
  scope.loadDeckPlayer = async () => ({ summary: async () => { throw new Error('summary unavailable'); } });
  assert.deepEqual(decks(), []);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(scope.pendingReads.size, 0);
  scope.window.__CORRIDOR_STANDALONE__ = true;
  assert.deepEqual(decks(), []);
  rows.n1 = { ...fresh, lastReviewedAt: 0, everyDue: 3 };
  assert.deepEqual(decks(), []);
  for (const work of [fresh, due, unfinished, { begun: 2 }]) {
    rows.n1 = work;
    assert.deepEqual(decks().map(d => d.dataset.deck), ['n1']);
  }
  delete rows.n1;
  scope.sharedStudyActive = () => false;
  store.set('bunki-cloze:n2', '{}');
  decks()[0].fire('click');
  assert.deepEqual(opens, [['n2', undefined]]);
  level.choose('N1');
  assert.deepEqual(decks().map(d => d.dataset.deck), ['n1','n2']);
});

test('A delayed per-deck result keeps the live level control, leaving a new dialog alone', async () => {
  for (const dialog of [false, true]) {
    const { scope, decks, draw } = fixture();
    scope.S.view = 'dojo';
    const page = scope.document, focus = [], frames = [], reads = [];
    const picker = { focus: () => focus.push('picker'), matches: q => q === 'select.learning-level' };
    const modal = { focus: () => focus.push('dialog') };
    page.body = {};
    page.activeElement = picker;
    scope.render = () => assert.fail('a delayed result may not replace the focused picker');
    scope.requestAnimationFrame = f => frames.push(f);
    let finish;
    const delayed = new Promise(resolve => { finish = resolve; });
    scope.loadDeckPlayer = async () => ({ summary: id => {
      reads.push(id); return id === 'n1' ? delayed : null;
    } });
    assert.equal(scope.learnDeckSummary('n1'), null);
    assert.equal(scope.learnDeckSummary('n1'), null);
    const main = draw(scope.renderDojoDecks);
    const list = main.querySelector('.dojo-decks');
    const visible = () => list.children.filter(n => /^n[1-5]$/.test(n.dataset.deck)).map(n => n.dataset.deck);
    main.querySelector = q => q === '#study-hall .dojo-decks' ? list : null;
    main.querySelectorAll = () => list.children;
    page.querySelector = q => q === '#app > main' ? main : null;
    assert.deepEqual(visible(), []);
    assert.deepEqual(focus, []);
    finish(unfinished);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(reads.filter(id => id === 'n1').length, 1);
    assert.equal(frames.length, 1);
    if (dialog) page.activeElement = modal;
    frames.shift()();
    assert.equal(page.activeElement, dialog ? modal : picker);
    assert.deepEqual(focus, [], 'no forced restoration or scroll');
    assert.deepEqual(visible(), ['n1'], 'the same list now contains the unfinished off-level card');
    scope.window.__CORRIDOR_STANDALONE__ = true;
    assert.deepEqual(decks().map(d => d.dataset.deck), ['n1']);
  }
});

test('A live exam choice takes precedence over mixed discovery. No guided button inside a question', () => {
  assert.deepEqual(index.map(s => s.level), ['N2']);
  const { scope, draw, level, catalog, opens } = fixture('all');
  const practice = () => [draw(scope.renderTests), draw(scope.renderStudyHall, scope.studyHallDoors())]
    .map(m => m.nodes().filter(n => n.dataset.studyDoor === 'guided').length);
  assert.deepEqual(practice(), [1,1]);
  assert.equal(catalog('N5'), undefined);
  catalog('N2').fire('click');
  assert.deepEqual(opens, ['mock']);
  assert.equal(catalog(null), undefined);
  for (const stop of ['N1','N2','N3','N4','N5']) {
    level.choose(stop);
    assert.deepEqual(practice(), stop === 'N2' ? [1,1] : [0,0]);
  }
});

test('A real N2 bookmark and an open exercise can be resumed under N5 without editing either', () => {
  const { scope, store, catalog, opens } = fixture();
  for (const row of ['no JSON', JSON.stringify({ ...started, set: 'wrong' }), JSON.stringify({ ...started, started: false })]) {
    store.set(key, row);
    assert.equal(catalog('N5'), undefined);
  }
  store.set(key, JSON.stringify(started));
  const button = scope.studyHallDoors().guided;
  assert.match(button.children[1].textContent, /N2.*Resume/);
  button.fire('click');
  catalog('N5').fire('click');
  assert.deepEqual(opens, ['tests','mock']);
  scope.guidedRoom = { snapshot: () => ({ ...started, finished: true, view: 'home' }) };
  assert.equal(catalog('N5'), undefined);
  scope.guidedRoom = { snapshot: () => ({ ...started, finished: true, view: 'expression' }) };
  assert.ok(catalog('N5'));
  assert.equal(store.get(key), JSON.stringify(started));
});
