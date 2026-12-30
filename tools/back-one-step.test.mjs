/* global URL, structuredClone */
/**
 * Back goes one step, from every room, and only the resting first screen leaves the app.
 *
 * The corridor's own functions are lifted by name and run over a model of one browser tab: the page before the app, the
 * app's page, and the entries the app adds. The model keeps the rule both engines have: an entry added while nobody has
 * pressed anything is passed over at the next Back, together with the page under it.
 */
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';

const source = readFileSync(new URL('../prototypes/corridor/corridor.js', import.meta.url), 'utf8');
const from = source.indexOf("\naddEventListener('popstate', () => {");
const popstate = source.slice(from, source.indexOf('\n});\n', from) + 4);
const watching = source.indexOf(
  "\nif (typeof MutationObserver === 'function') {\n  const watch = ",
);
const dialogs = source.slice(watching, source.indexOf('\n}\n', watching) + 3);
const WALK = [
  'walkArmed',
  'walkConsuming',
  'walkStepping',
  'walkAhead',
  'walkResuming',
  'walkOwed',
  'walkLate',
];
const OWN = [
  ...['keepNavigationReturn', 'returnFromNavigation', 'keepDoorReturn', 'returnThroughDoor'],
  ...['leavePaperQuestForTab', 'back', 'backToSky', 'stepOutOfDialog', 'enterTab'],
  ...[
    'skyReadPending',
    'openSearchPage',
    'closeWorldPicker',
    'leaveSentencePractice',
    'canWalkBack',
  ],
  ...['syncWalkSentinel', 'resumeWalkEntry', 'openAssessmentDoor', 'assessmentLeaveVisit'],
  ...['leaveAssessmentDoor', 'takeWalkStep', 'startReview'],
];
const lifted = corridorDeclarations(
  'corridor.js',
  [...WALK, ...OWN],
  ['walkStepping', 'walkAhead', 'walkResuming', 'walkOwed', 'walkLate', 'keepDoorReturn'].concat([
    ...['returnThroughDoor', 'backToSky', 'stepOutOfDialog', 'resumeWalkEntry', 'takeWalkStep'],
  ]),
);

const IDLE =
  'keepScroll rememberSheet invokerKey restoreDialogInvoker returnScroll finishClampedReturn returnToReaderLine readerTicketDeparture readerTicketReturned readerTicketRevoke readerTicketRoute readerTicketRouteEqual readerTicketValid retireScaleReturn scaleSource scaleOut passage foldWordLadder returnToLivingPlace speakBack endFocus clearPendingReview endLessonRun closePracticeHistory leaveMockRun saveReaderPosition stopReadAloud closeStrokePage openStrokePage closeSavePlace closeVocabularyListPopover closeSealStrip restoreTodayPoint restoreTodayReader restoreLearningSourceCaller readerSpeakCurrent validPinnedReturn worldPickerEsc worldPickerTab resumePendingReview mintReviewAttemptId readerTicketAttach persistPendingReview focusKanjiReadingReview';

function app(view = 'drift') {
  const entries = [{ page: 'before' }, { page: 'app', state: null }];
  const traversals = [];
  const drawings = [];
  const timers = new Map();
  let at = 1;
  let pressed = true;
  let listener = () => {};
  let dialog = null;
  let wall = 0; // the steps the kanji Wall still has to fold; 0 when it is not open
  let whileDrawing = null;
  let changed = () => {};
  const watched = [];
  const waiting = [];
  let busy = false;
  let id = 0;
  const S = {
    ...{ view, stack: [], navigationReturns: [], navOpen: false, strokes: null, driftDepth: 0 },
    ...{
      trayFrom: null,
      readerReturn: null,
      tabRoot: null,
      shelfScroll: 0,
      passageId: 'an-article',
    },
  };
  const land = (to) => {
    if (to === at || to < 0 || to >= entries.length) return;
    at = to;
    if (entries[at].page !== 'app') return;
    // the browser moves at once; a page still busy with the last move hears of this one when it is done
    waiting.push(at);
    if (busy) return;
    busy = true;
    while (waiting.length) {
      waiting.shift();
      listener();
    }
    busy = false;
  };
  const context = createContext({
    ...Object.fromEntries(IDLE.split(' ').map((name) => [name, () => null])),
    S,
    Event: class {
      constructor(type) {
        this.type = type;
      }
    },
    MutationObserver: class {
      constructor(run) {
        changed = run;
      }
      observe(target, what) {
        watched.push([target, what]);
      }
    },
    todayQueue: () => ({ order: [{ t: 'word', id: 'a word' }], held: 0 }),
    recordReady: () => true,
    preserveVisibleDrafts: () => true,
    placesLayout: () => false,
    // the learning loop's room stands in the lessons and has a sitting of its own (modules/learning-room.mjs)
    learningRoom: () => ({ active: () => S.sitting === true, stop: () => (S.sitting = false) }),
    plainRecord: (value) => !!value && typeof value === 'object' && !Array.isArray(value),
    render: () => {
      const press = whileDrawing;
      whileDrawing = null;
      press?.();
      context.syncWalkSentinel();
    },
    recede: () => {
      S.stack = S.stack.slice(0, -1);
      context.render();
    },
    roomTransition: (change) => {
      drawings.push(change);
    },
    toShelf: () => {
      S.view = 'shelf';
      context.render();
    },
    setTimeout: (run) => {
      id += 1;
      timers.set(id, run);
      return id;
    },
    clearTimeout: (timer) => timers.delete(timer),
    addEventListener: (_type, run) => {
      listener = run;
    },
    navigator: {
      get userActivation() {
        return { isActive: pressed };
      },
    },
    location: { href: 'app' },
    window: { scrollY: 0, scrollTo: (_x, y) => (S.scrolledTo = y) },
    document: {
      body: 'body',
      documentElement: 'html',
      activeElement: null,
      contains: () => false,
      getElementById: () => null,
      removeEventListener() {},
      querySelector: (what) =>
        dialog ?? (wall && what.includes('html[data-poster-open]') ? 'the open Wall' : null),
      querySelectorAll: () => (dialog ? [dialog] : []),
    },
    openDialogs: () => (dialog ? [dialog] : []),
    mountedWall: {
      back() {
        if (!wall) return false;
        ui.wall(wall - 1);
        return true;
      },
    },
    history: {
      get state() {
        return entries[at].state ?? null;
      },
      pushState(state) {
        entries.splice(at + 1);
        entries.push({ page: 'app', state: structuredClone(state), unasked: !pressed });
        at = entries.length - 1;
      },
      back: () => traversals.push(-1),
      forward: () => traversals.push(1),
    },
  });
  runInContext(
    `let readerTicket = null, learningSourceVisit = null, personalHost = null, worldPickerEls = null, worldPickerOpener = null,
      ladderVisit = null, ladderReturning = null, sealStrip = null, sealPending = null, referenceLibrary = null,
      pendingReferenceCollection = null, readerPosTimer = 0, recordEpoch = 1, mockHistoryBrowse = null,
      receivedPracticeSelection = null, assessmentDoor = null, guidedRoom = null, guidedFrom = '', sourceLineView = null, roomTransitionUpdating = false;
    const leavePublisherReading = toShelf, leaveSourceReading = toShelf, leaveBundledSourceVisit = toShelf, leaveReceivedPractice = toShelf;
    const draw = (change) => { roomTransitionUpdating = true; try { change(); } finally { roomTransitionUpdating = false; } };
    const openStones = () => { worldPickerEls = [{ remove() {} }]; };
    const stones = () => !!worldPickerEls;
    ${lifted}
    ${popstate}
    ${dialogs}`,
    context,
  );
  const call = (code) => runInContext(code, context);
  const move = () => {
    while (traversals.length && entries[at].page === 'app') land(at + traversals.shift());
  };
  /** Everything the app has begun is finished: history moves, the rooms' cuts, the timers. */
  const settle = () => {
    for (;;) {
      move();
      if (drawings.length) {
        context.pending = drawings.shift();
        call('draw(pending)');
      } else if (timers.size) {
        const [timer, run] = timers.entries().next().value;
        timers.delete(timer);
        run();
      } else return;
    }
  };
  const ui = {
    S,
    window: context.window,
    call,
    move,
    settle,
    inApp: () => entries[at].page === 'app',
    place: () => (entries[at].page === 'app' ? S.view : 'out of the app'),
    /** a press on something in the page */
    press(code) {
      pressed = true;
      call(code);
      settle();
    },
    tab: (name) => ui.press(`enterTab({ view: '${name}' }, null, S.view === 'drift')`),
    /** the browser's or the phone's own Back; nobody presses anything in the page */
    device() {
      pressed = false;
      let to = at - 1;
      if (entries[at].unasked) {
        while (to > 0 && entries[to].unasked) to -= 1;
        to -= 1;
      }
      land(Math.max(0, to));
    },
    back() {
      ui.device();
      settle();
      return ui.place();
    },
    dialog(value) {
      dialog = value;
    },
    /** a dialog that stands in the page all the time is shown: only its `open` changes */
    show(value) {
      dialog = value;
      if (
        watched.some(
          ([on, what]) => on === 'html' && what.subtree && what.attributeFilter?.includes('open'),
        )
      )
        changed([{ target: { nodeName: 'DIALOG' }, addedNodes: [], removedNodes: [] }]);
      settle();
    },
    /** the kanji Wall opens over the screen, or folds a step: the page is told by the mark on its root */
    wall(steps) {
      wall = steps;
      if (
        watched.some(
          ([on, what]) => on === 'html' && what.attributeFilter?.includes('data-poster-open'),
        )
      )
        changed([{ target: { nodeName: 'HTML' }, addedNodes: [], removedNodes: [] }]);
    },
    wallSteps: () => wall,
    /** the page is so busy that its own step onto the entry is given up, and arrives after all; the last press is fresh */
    late() {
      pressed = true;
      traversals.length = 0;
      settle();
      listener();
      settle();
    },
    /** something that happens while the page draws the next room */
    drawing(press) {
      whileDrawing = press;
    },
  };
  call('render()');
  settle();
  return ui;
}

describe('Back goes one step', () => {
  it('retraces every tab to the place it was pressed, and leaves from the first screen only', () => {
    const ui = app();
    for (const room of ['tray', 'dojo', 'shelf', 'study-room', 'me', 'search', 'tray', 'dojo'])
      ui.tab(room);
    const walk = ['tray', 'search', 'me', 'study-room', 'shelf', 'dojo', 'tray', 'drift'];
    for (const room of walk) expect(ui.back()).toBe(room);
    expect(ui.S.navigationReturns).toHaveLength(0);
    expect(ui.back()).toBe('out of the app');
  });

  it('Settings goes back to Me, and Me to the room it was opened from', () => {
    const ui = app();
    ui.tab('dojo');
    ui.tab('me');
    ui.press("keepNavigationReturn('settings', null); S.view = 'settings'; render()");
    expect([ui.back(), ui.back(), ui.back()]).toEqual(['me', 'dojo', 'drift']);
    expect(ui.inApp()).toBe(true);
  });

  it('no room is a dead end, even one that was opened by its address', () => {
    const rooms =
      'tray study-room shelf dojo tests search me kagami srs-stats settings paper-quest page-light ai speak levels lessons mock guided probe deckplay contextdeck personaldeck saved list browse airead feed source-inbox source-reader publisher kanjidex grammar yoji thesaurus archive reader sentence-practice review aiquiz a-room-of-tomorrow';
    for (const room of rooms.split(' ')) {
      const ui = app(room);
      const seen = [room];
      while (seen.length < 6 && seen.at(-1) !== 'drift') {
        const place = ui.back();
        expect(place, `${seen.join(' > ')} > Back`).not.toBe('out of the app');
        expect(seen, `${seen.join(' > ')} > Back`).not.toContain(place);
        seen.push(place);
      }
      expect(seen.at(-1), seen.join(' > ')).toBe('drift');
      expect(ui.back(), seen.join(' > ')).toBe('out of the app');
    }
  });

  it('a room with layers of its own closes them before it goes back through its door', () => {
    const ui = app();
    ui.tab('dojo');
    ui.press(
      "keepDoorReturn('lessons', null, { late: true }); S.view = 'lessons'; S.lessonRun = { at: 3 }; render()",
    );
    ui.call('endLessonRun = () => { S.lessonRun = null; render(); }');
    expect(ui.back()).toBe('lessons');
    expect(ui.S.lessonRun).toBe(null);
    expect([ui.back(), ui.back()]).toEqual(['dojo', 'drift']);
  });

  it('a sitting about what lies behind the misses ends at the first Back, and the lessons at the second', () => {
    const ui = app();
    ui.tab('dojo');
    ui.press(
      "keepDoorReturn('lessons', null, { late: true }); S.view = 'lessons'; S.sitting = true; render()",
    );
    ui.S.lessonsScroll = 420;
    expect(ui.back()).toBe('lessons');
    expect(ui.S.sitting).toBe(false);
    expect(ui.S.scrolledTo).toBe(420);
    expect([ui.back(), ui.back()]).toEqual(['dojo', 'drift']);
  });

  it('a card folded by a press on the first screen does not swallow the next Back', () => {
    const ui = app();
    ui.press('ladderVisit = { anchor: { isConnected: true } }; syncWalkSentinel()');
    ui.press('ladderVisit = null');
    expect(ui.back()).toBe('out of the app');
  });

  it('the JLPT room goes back to the button it was opened by', () => {
    for (const room of ['dojo', 'shelf', 'tray']) {
      const ui = app();
      ui.tab(room);
      ui.press('openAssessmentDoor(null)');
      expect(ui.place()).toBe('mock');
      expect([ui.back(), ui.back()]).toEqual([room, 'drift']);
    }
  });

  it('a detour out of sentence practice comes back to the same sentence', () => {
    const ui = app();
    ui.tab('dojo');
    ui.press("S.sentencePracticeView = { sentence: 7 }; S.view = 'sentence-practice'; render()");
    ui.press("keepNavigationReturn('ai'); S.sentencePracticeView = null; S.view = 'ai'; render()");
    expect(ui.back()).toBe('sentence-practice');
    expect(ui.S.sentencePracticeView).toEqual({ sentence: 7 });
  });

  it('a review goes back to the room it was started in', () => {
    for (const room of 'tray list browse saved search dojo tests guided sentence-practice'.split(
      ' ',
    )) {
      const ui = app();
      ui.tab('dojo');
      ui.press(`S.view = '${room}'; S.sentencePracticeView = { sentence: 7 }; render()`);
      if (room === 'guided') ui.S.trayFrom = { view: 'guided', scroll: 0 };
      ui.press('startReview([])');
      expect(ui.place()).toBe('review');
      // a sentence's card opens the practice page of its own sentence, and Back returns to the card
      ui.press(
        "S.sentencePracticeView = { sentence: 9, returnView: 'review' }; S.view = 'sentence-practice'; render()",
      );
      expect([ui.back(), ui.back()]).toEqual(['review', room]);
      if (room === 'sentence-practice') expect(ui.S.sentencePracticeView).toEqual({ sentence: 7 });
      if (room === 'guided') expect(ui.S.trayFrom).toBe(null);
    }
  });

  it('the door of the room one stands in keeps the way back to a reading game', () => {
    const ui = app('shelf');
    ui.press("keepNavigationReturn('paper-quest', null); S.view = 'paper-quest'; render()");
    ui.S.navigationReturns.at(-1).paperQuest = { epoch: 1, tabRoot: 'shelf', readerReturn: null };
    ui.press("keepDoorReturn('dojo', null); S.view = 'dojo'; render()");
    ui.tab('dojo');
    expect([ui.back(), ui.back(), ui.back()]).toEqual(['paper-quest', 'shelf', 'drift']);
  });

  it('a tab closes the reading game it leaves, and Back brings the game back', () => {
    const ui = app('dojo');
    ui.press("keepNavigationReturn('paper-quest', null); S.view = 'paper-quest'; render()");
    ui.S.navigationReturns.at(-1).paperQuest = { epoch: 1, tabRoot: 'dojo', readerReturn: null };
    ui.tab('shelf');
    expect(ui.S.navigationReturns.some((frame) => frame.paperQuest)).toBe(false);
    expect(ui.back()).toBe('paper-quest');
    expect(ui.S.navigationReturns.at(-1).paperQuest).toBeTruthy();
    expect([ui.back(), ui.back()]).toEqual(['dojo', 'drift']);
  });
});

describe('the one history entry', () => {
  it('two quick Backs go two rooms, before either is drawn', () => {
    const ui = app();
    ui.tab('tray');
    ui.tab('dojo');
    ui.device();
    ui.move();
    ui.device();
    ui.settle();
    expect(ui.place()).toBe('drift');
    expect(ui.back()).toBe('out of the app');
  });

  it('a second Back that comes while the page still draws the first one stays in the app', () => {
    const ui = app();
    ui.tab('tray');
    ui.press("S.stack = [{ t: 'word' }]; render()");
    // the first closes the word over Today, the second leaves Today
    ui.drawing(() => ui.device());
    expect(ui.back()).toBe('drift');
    expect(ui.S.stack).toHaveLength(0);
    expect(ui.back()).toBe('out of the app');
  });

  it('its own step onto the entry, come after it was given up, is not a press', () => {
    const ui = app();
    for (const room of ['tray', 'dojo', 'shelf']) ui.tab(room);
    ui.device();
    ui.late();
    expect(ui.place()).toBe('dojo');
    expect([ui.back(), ui.back(), ui.back()]).toEqual(['tray', 'drift', 'out of the app']);
  });

  it('stands after a step that changed nothing: a draft that is not saved keeps its room', () => {
    const ui = app();
    ui.tab('dojo');
    ui.press(
      "keepDoorReturn('sentence-practice', null, { late: true }); S.view = 'sentence-practice'; render(); preserveVisibleDrafts = () => false",
    );
    expect([ui.back(), ui.back(), ui.back()]).toEqual(Array(3).fill('sentence-practice'));
    ui.call('preserveVisibleDrafts = () => true');
    expect([ui.back(), ui.back()]).toEqual(['dojo', 'drift']);
  });

  it('closes the Look stones and stays in the room', () => {
    const ui = app();
    ui.tab('tray');
    ui.press('openStones(); syncWalkSentinel()');
    expect(ui.back()).toBe('tray');
    expect(ui.call('stones()')).toBe(false);
    expect(ui.back()).toBe('drift');
    expect(ui.inApp()).toBe(true);
  });

  it('closes a dialog alone, by its own cancel, over a room and over the first screen', () => {
    for (const room of ['tray', 'drift']) {
      const ui = app();
      if (room !== 'drift') ui.tab(room);
      const heard = [];
      ui.dialog({
        closest: () => null,
        querySelectorAll: () => [],
        dispatchEvent: (event) => heard.push(event.type) > 0,
        close: () => ui.dialog(null),
      });
      ui.press('syncWalkSentinel()');
      expect(ui.back()).toBe(room);
      expect(heard).toEqual(['cancel']);
      if (room !== 'drift') expect(ui.back()).toBe('drift');
      expect(ui.back()).toBe('out of the app');
    }
  });

  it('closes the report over the first screen and over a depth of the sky, which stays as it is', () => {
    for (const depth of [0, 2]) {
      const ui = app();
      const surfaced = [];
      ui.window.bunkiDriftSurface = () => surfaced.push('up');
      ui.press(`S.driftDepth = ${depth}; syncWalkSentinel()`);
      ui.show({
        closest: (root) => (root === '#bunki-reports-root' ? {} : null),
        querySelectorAll: () => [],
        dispatchEvent: () => true,
        close: () => ui.show(null),
      });
      expect(ui.back()).toBe('drift');
      expect(ui.call("document.querySelector('dialog[open]')")).toBe(null);
      expect(surfaced).toEqual([]);
      if (depth) {
        ui.back();
        expect(surfaced).toEqual(['up']);
        ui.press('S.driftDepth = 0; syncWalkSentinel()');
      }
      expect(ui.back()).toBe('out of the app');
    }
  });
});

describe('the kanji Wall over a screen', () => {
  it('folds a step at each Back and leaves the screen under it alone', () => {
    for (const [room, depth] of [
      ['dojo', 0],
      ['drift', 0],
      ['drift', 2],
    ]) {
      const ui = app();
      const surfaced = [];
      ui.window.bunkiDriftSurface = () => surfaced.push('up');
      if (room !== 'drift') ui.tab(room);
      ui.press(`S.driftDepth = ${depth}; syncWalkSentinel()`);
      ui.wall(2); // a chosen kanji lies on the Wall
      ui.settle();
      expect([ui.back(), ui.wallSteps()]).toEqual([room, 1]);
      expect([ui.back(), ui.wallSteps()]).toEqual([room, 0]);
      expect(surfaced).toEqual([]);
      if (depth) ui.press('S.driftDepth = 0; syncWalkSentinel()');
      if (room !== 'drift') expect(ui.back()).toBe('drift');
      expect(ui.back()).toBe('out of the app');
    }
  });

  it('is closed by the first Back on the old front door too, which has no step of its own', () => {
    const ui = app('entry');
    ui.wall(1);
    ui.settle();
    expect([ui.back(), ui.wallSteps()]).toEqual(['entry', 0]);
    expect(ui.back()).toBe('out of the app');
  });
});

describe('the Study Room’s own way back', () => {
  const room = corridorDeclarations(
    'decks/player/shared-mount.mjs',
    ['roomLeave', 'leaveRoom'],
    ['roomLeave'],
  );
  it('asks the app for its Back, and presses Today only where nobody answers', () => {
    const pressed = [];
    const context = createContext({
      pressed,
      document: {
        getElementById: (id) =>
          id === 'tab-today' ? { id, click: () => pressed.push('Today') } : null,
        querySelectorAll: () => [],
      },
    });
    runInContext(
      `${room}\nroomLeave = () => pressed.push('Back'); leaveRoom(); roomLeave = null; leaveRoom();`,
      context,
    );
    expect(pressed).toEqual(['Back', 'Today']);
    expect(source).toMatch(/\.showRoom\(\{[\s\S]{0,400}?leave: \(\) => back\(\)/u);
  });
});
