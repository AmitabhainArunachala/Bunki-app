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

/** Hold to the light, from Today, the shelf, Me, a grammar page or a word's page. `page` holds what stands there by id. */
function lightDoor(view, intent, offered) {
  const start = source.indexOf('function pageLightDoor(');
  assert(start >= 0, 'pageLightDoor exists');
  const changes = [];
  const page = {};
  const S = { view, tabRoot: view, readerReturn: null, navigationReturns: [] };
  const el = () => ({
    isConnected: true,
    append() {},
    focus() {},
    getBoundingClientRect: () => ({ top: 240 }),
    addEventListener(_, press) {
      this.click = press;
    },
  });
  const pageLightDoor = runInNewContext(
    `let recordEpoch = 3, personalHost = null, learningSourceVisit = null;\n${source.slice(start, source.indexOf('\n}', start) + 2)}\npageLightDoor;`,
    {
      S,
      el,
      tx: (_, en) => en,
      document: { getElementById: (id) => page[id] || null },
      recordReady: (epoch) => epoch === 3,
      roomTransition: (change) => changes.push(change),
      keepNavigationReturn: (destination, invoker) =>
        S.navigationReturns.push({ destination, view: S.view, focus: invoker.id }),
      todayPoint: (door) => ({ y: door.getBoundingClientRect().top }),
      render() {},
      window: { scrollTo() {} },
    },
  );
  /** The room draws its door, in the place of the one that stood there. */
  const draw = () => {
    const door = pageLightDoor(intent === 'fresh' ? null : { word: '橋' }, intent);
    if (offered) door.available = () => door.isConnected && offered();
    if (page[door.id]) {
      page[door.id].isConnected = false;
      page[door.id].getBoundingClientRect = () => ({ top: 0 });
    }
    page[door.id] = door;
    return door;
  };
  return { S, changes, draw };
}

test('a press on Hold to the light counts when its room draws the door again before the change', () => {
  for (const [view, intent] of [
    ['tray', 'fresh'],
    ['shelf', 'fresh'],
    ['me', 'fresh'],
    ['search', 'compare'],
    ['reader', 'compare'],
    ['grammar', 'compare'],
  ]) {
    const { S, changes, draw } = lightDoor(view, intent, intent === 'compare' && (() => true));
    draw().click();
    const again = draw();
    changes.shift()();
    assert.equal(S.view, 'page-light', `${view}: the press was lost`);
    const back = S.navigationReturns.at(-1);
    assert.equal(back.focus, again.id, 'Back finds the door that stands there now');
    if (view === 'tray')
      assert.equal(back.todayPoint.y, 240, 'and Today at the height it was pressed');
  }
});

test('a late change to Hold to the light opens nothing in another room, twice, or without its second story', () => {
  const { S, changes, draw } = lightDoor('shelf', 'fresh');
  draw().click();
  S.view = 'me';
  changes.shift()();
  assert.equal(S.view, 'me');
  S.view = 'shelf';
  const door = draw();
  door.click();
  door.click();
  while (changes.length) changes.shift()();
  assert.equal(S.view, 'page-light');
  assert.equal(S.navigationReturns.length, 1);

  let story = true;
  const word = lightDoor('search', 'compare', () => story);
  word.draw().click();
  story = false; // the story was taken back between the press and the change
  word.draw();
  word.changes.shift()();
  assert.equal(word.S.view, 'search');
});
