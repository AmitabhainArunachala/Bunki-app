// @vitest-environment node
/* global process */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

const corridorPath = resolve('prototypes/corridor/corridor.js');
const source = readFileSync(corridorPath, 'utf8');

function extractOpenMineOrSaved() {
  const start = source.indexOf('const openMineOrSaved = (event) => {');
  assert(start >= 0, 'openMineOrSaved helper exists in renderDojoDecks');
  const end = source.indexOf('if (placesLayout()) {', start);
  assert(end > start, 'openMineOrSaved precedes placesLayout branch');
  const tail = source.slice(end, end + 650);
  assert(
    tail.includes("row('mine',") && tail.includes('openMineOrSaved'),
    'both places and default mine rows bind openMineOrSaved',
  );
  return source.slice(start, end) + '\nopenMineOrSaved;';
}

const helperSrc = extractOpenMineOrSaved();

function makeHarness({ places = false, reviewTransitions = false, initialListOpen = true } = {}) {
  const calls = [];
  const S = { view: 'dojo', listOpen: initialListOpen };
  const fn = runInNewContext(helperSrc, {
    S,
    placesLayout: () => places,
    startReview: () => {
      calls.push('startReview');
      if (reviewTransitions) S.view = 'review';
    },
    roomTransition: (cb) => {
      calls.push('roomTransition');
      cb();
    },
    keepNavigationReturn: (view, invoker) => {
      calls.push(['keepNavigationReturn', view, invoker?.id || null]);
    },
    render: () => calls.push(['render', S.view, S.listOpen]),
    window: { scrollTo: (x, y) => calls.push(['scrollTo', x, y]) },
  });
  return { fn, S, calls };
}

test('Q05 #11: Saved words row resumes/starts review when due or pending review exists', () => {
  for (const places of [false, true]) {
    const { fn, S, calls } = makeHarness({
      places,
      reviewTransitions: true,
      initialListOpen: true,
    });
    fn({ currentTarget: { id: 'dojo-mine' } });
    assert.equal(S.view, 'review');
    assert.equal(S.listOpen, true, 'must not alter listOpen when review starts');
    assert.deepEqual(calls, ['startReview']);
  }
});

test('Q05 #11: Saved words row falls back to search (listOpen=false) preserving Back in default layout when no review starts', () => {
  const { fn, S, calls } = makeHarness({
    places: false,
    reviewTransitions: false,
    initialListOpen: true,
  });
  fn({ currentTarget: { id: 'dojo-mine' } });
  assert.equal(S.view, 'search');
  assert.equal(S.listOpen, false);
  assert.deepEqual(calls, [
    'startReview',
    'roomTransition',
    ['keepNavigationReturn', 'search', 'dojo-mine'],
    ['render', 'search', false],
    ['scrollTo', 0, 0],
  ]);
});

test('Q05 #11: Saved words row falls back to saved view preserving Back in places layout when no review starts', () => {
  const { fn, S, calls } = makeHarness({
    places: true,
    reviewTransitions: false,
    initialListOpen: true,
  });
  fn({ currentTarget: { id: 'dojo-mine' } });
  assert.equal(S.view, 'saved');
  assert.equal(S.listOpen, true, 'places layout keeps listOpen untouched');
  assert.deepEqual(calls, [
    'startReview',
    'roomTransition',
    ['keepNavigationReturn', 'saved', 'dojo-mine'],
    ['render', 'saved', true],
    ['scrollTo', 0, 0],
  ]);
});

/** The door's own code; `roomTransition` runs the change when it is told to, as a browser does after its picture. */
function bookmarksDoor(view) {
  const start = source.indexOf('function paperQuestDoor(');
  assert(start >= 0, 'paperQuestDoor exists');
  const changes = [];
  const S = { view, tabRoot: view, readerReturn: null, navigationReturns: [] };
  const el = () => ({
    style: {},
    isConnected: true,
    append() {},
    addEventListener(_, press) {
      this.click = press;
    },
  });
  const paperQuestDoor = runInNewContext(
    `let recordEpoch = 3;\n${source.slice(start, source.indexOf('\n}', start) + 2)}\npaperQuestDoor;`,
    {
      S,
      el,
      tx: (_, en) => en,
      paperQuestReady: (epoch) => epoch === 3,
      roomTransition: (change) => changes.push(change),
      keepNavigationReturn: (destination, invoker) =>
        S.navigationReturns.push({ destination, view: S.view, focus: invoker.id }),
      render() {},
      window: { scrollTo() {} },
    },
  );
  return { S, changes, paperQuestDoor };
}

test('a press on Three Lost Bookmarks counts when its room draws the door again before the change', () => {
  for (const [view, from] of [
    ['dojo', 'learn'],
    ['tests', 'learn'],
    ['shelf', 'read'],
    ['search', 'word'],
  ]) {
    const { S, changes, paperQuestDoor } = bookmarksDoor(view);
    const pressed = paperQuestDoor(from);
    pressed.click();
    pressed.isConnected = false; // a count arrived: Learn is drawn again, with a door of the same id
    const again = paperQuestDoor(from);
    changes.shift()();
    assert.equal(S.view, 'paper-quest', `${view}: the press was lost`);
    assert.equal(
      S.navigationReturns.at(-1).focus,
      again.id,
      'Back finds the door that stands there now',
    );
  }
});

test('a late change opens nothing once the learner is in another room, and a second press adds no step', () => {
  const { S, changes, paperQuestDoor } = bookmarksDoor('dojo');
  paperQuestDoor('learn').click();
  S.view = 'me';
  changes.shift()();
  assert.equal(S.view, 'me');
  S.view = 'dojo';
  const door = paperQuestDoor('learn');
  door.click();
  door.click();
  while (changes.length) changes.shift()();
  assert.equal(S.view, 'paper-quest');
  assert.equal(S.navigationReturns.length, 1);
});

/** Hold to the light with the app's own doors: from Today, the shelf, Me, a grammar page's pair or a word's page. */
function lightDoor(view, intent) {
  const code = (name) => {
    const start = source.indexOf(`function ${name}(`);
    assert(start >= 0, `${name} exists`);
    return source.slice(start, source.indexOf('\n}', start) + 2);
  };
  const changes = [];
  let button = null;
  let sheet = null;
  const S = { view, tabRoot: view, readerReturn: null, stack: [], navigationReturns: [] };
  const document = { getElementById: (id) => (button?.id === id ? button : null) };
  const story = (id, word) => ({
    id,
    title: id,
    tokens: [{ b: word, s: word, r: 'はし', c: true }],
  });
  const stories = [story('a', '橋'), story('b', '橋'), story('c', '箸'), story('d', '箸')];
  const el = () => ({
    style: { setProperty() {}, removeProperty() {} },
    isConnected: true,
    top: 240,
    append() {},
    focus() {},
    getBoundingClientRect() {
      return { top: this.top };
    },
    addEventListener(_, press) {
      this.click = press;
    },
  });
  const app = runInNewContext(
    `let recordEpoch = 3, personalHost = null, learningSourceVisit = null;
     const comparisonOffers = new WeakMap();
     ${['pageLightSource', 'bindComparisonDoor', 'pageLightDoor'].map(code).join('\n')}
     ({ pageLightSource, bindComparisonDoor, pageLightDoor });`,
    {
      S,
      D: { passages: stories, libraryDiscoverable: (row) => !row.hidden },
      el,
      tx: (_, en) => en,
      document,
      normalizeReadingKey: (reading) => reading,
      recordReady: (epoch) => epoch === 3,
      roomTransition: (change) => changes.push(change),
      keepNavigationReturn: (destination, invoker) =>
        S.navigationReturns.push({ destination, view: S.view, focus: invoker.id }),
      todayPoint: (door) => ({ y: door.getBoundingClientRect().top }),
      render() {},
      window: { scrollTo() {} },
    },
  );
  /** The room is drawn anew: the door that stood there is gone, and a word's page takes its proof back. */
  const draw = async (pair = 'going-home') => {
    if (button) Object.assign(button, { isConnected: false, top: 0 });
    sheet?.offerComparison.retire();
    if (sheet) sheet.isConnected = false;
    sheet = null;
    if (intent === 'fresh') return (button = app.pageLightDoor(null, 'fresh'));
    if (view === 'grammar') return (button = app.pageLightDoor({ pair }, 'compare'));
    const node = S.stack.at(-1);
    const from = app.pageLightSource(node, node.reading);
    const door = (button = app.pageLightDoor(from, 'compare'));
    sheet = { isConnected: true, contains: (one) => one === door, querySelector: () => null };
    const [origin, target] = stories
      .filter((row) => row.tokens[0].b === node.id && !row.hidden)
      .map(({ id }) => ({
        passage: id,
        index: 0,
        word: node.id,
        surface: node.id,
        reading: 'はし',
      }));
    app.bindComparisonDoor(sheet, door, node, from, node.reading, async () => ({
      prepareReadingLight: async () => [{ origin, target }],
    }));
    await sheet.offerComparison();
    return door;
  };
  const show = (word, more = {}) => {
    S.stack = [{ t: 'word', id: word, reading: 'はし', ...more }];
    return draw();
  };
  const remove = () => {
    button.isConnected = false;
    button = null;
  };
  return { S, changes, draw, show, remove, stories };
}

test('a press on Hold to the light counts when its room draws the door again before the change', async () => {
  for (const [view, intent] of [
    ['tray', 'fresh'],
    ['shelf', 'fresh'],
    ['me', 'fresh'],
    ['grammar', 'compare'],
    ['search', 'compare'],
  ]) {
    const { S, changes, draw, show } = lightDoor(view, intent);
    const pressed = await (view === 'search' ? show('橋') : draw());
    pressed.click();
    const again = await draw();
    changes.shift()();
    assert.equal(S.view, 'page-light', `${view}: the press was lost`);
    const back = S.navigationReturns.at(-1);
    assert.equal(back.focus, again.id, 'Back finds the door that stands there now');
    if (view === 'tray')
      assert.equal(back.todayPoint.y, 240, 'and Today at the height it was pressed');
  }
});

test('a late change to Hold to the light opens nothing in another room, and a second press adds no step', async () => {
  const { S, changes, draw } = lightDoor('shelf', 'fresh');
  (await draw()).click();
  S.view = 'me';
  changes.shift()();
  assert.equal(S.view, 'me');
  S.view = 'shelf';
  const door = await draw();
  door.click();
  door.click();
  while (changes.length) changes.shift()();
  assert.equal(S.view, 'page-light');
  assert.equal(S.navigationReturns.length, 1);
});

test('a late change opens the pressed word and its two stories, or nothing', async () => {
  const cases = {
    'another word stands there': ({ show }) => show('箸'),
    'another word, and the old second story is gone': ({ show, stories }) => {
      stories[1].hidden = true;
      return show('箸');
    },
    'another sense of the same word': async ({ S, draw }) => {
      S.stack[0].seq = 123;
      await draw();
    },
    'the second story is gone': ({ stories }) => (stories[1].hidden = true),
    'the second story is gone after a redraw': async ({ draw, stories }) => {
      await draw();
      stories[1].hidden = true;
    },
    'a third story has taken its place': async ({ draw, stories }) => {
      stories[1].hidden = true;
      stories.push({ ...stories[1], id: 'e', title: 'e', hidden: false });
      await draw();
    },
    'no door stands there': ({ remove }) => remove(),
  };
  const opened = [];
  for (const [name, happens] of Object.entries(cases)) {
    const room = lightDoor('search', 'compare');
    (await room.show('橋')).click();
    await happens(room);
    room.changes.shift()();
    if (room.S.view !== 'search' || room.S.navigationReturns.length) opened.push(name);
  }
  assert.deepEqual(opened, []);
});

test('a late change on a grammar page opens the pressed pair only while that pair stands there', async () => {
  const { S, changes, draw } = lightDoor('grammar', 'compare');
  (await draw('going-home')).click();
  await draw('water-sound');
  changes.shift()();
  assert.equal(S.view, 'grammar');
  assert.equal(S.navigationReturns.length, 0);
});
