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
