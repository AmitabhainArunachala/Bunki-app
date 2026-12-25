/* global queueMicrotask, setTimeout */
// The door to the new sky (sky/night-door.mjs): shut in this repository, sound only for files of its own folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  NIGHT,
  nightPlan,
  layNight,
  liftNight,
} from '../../prototypes/corridor/sky/night-door.mjs';

const mount = readFileSync(
  new URL('../../prototypes/corridor/sky/mount.mjs', import.meta.url),
  'utf8',
);
const open = {
  base: '/_night/',
  bridge: 'bridge/bridge.mjs',
  styles: ['bridge/bridge.css', 'field/field.css'],
  modules: ['voice/say.mjs'],
  pictures: ['air/tsuki.webp'],
};

test('this repository carries today’s sky only: the switch is off', () => {
  assert.equal(NIGHT, null);
  assert.equal(nightPlan(), null);
});

test('an open switch gives addresses inside its own folder', () => {
  assert.deepEqual(nightPlan(open), {
    bridge: '/_night/bridge/bridge.mjs',
    styles: ['/_night/bridge/bridge.css', '/_night/field/field.css'],
    modules: ['/_night/voice/say.mjs'],
    pictures: ['/_night/air/tsuki.webp'],
  });
  assert.deepEqual(nightPlan({ base: '/_night/', bridge: 'bridge/bridge.mjs' }), {
    bridge: '/_night/bridge/bridge.mjs',
    styles: [],
    modules: [],
    pictures: [],
  });
  const street = { wide: 'bridge/seat.webp', tall: 'bridge/seat-tall.webp' };
  assert.deepEqual(nightPlan({ ...open, street }).street, {
    wide: '/_night/bridge/seat.webp',
    tall: '/_night/bridge/seat-tall.webp',
  });
});

test('a switch that names anything else counts as off', () => {
  for (const wrong of [
    { ...open, base: 'https://elsewhere.example/_night/' },
    { ...open, base: '//elsewhere.example/' },
    { ...open, base: '/_night' },
    { ...open, base: '/a/b/' },
    { ...open, bridge: '../corridor.js' },
    { ...open, bridge: '/bridge/bridge.mjs' },
    { ...open, bridge: 'bridge/bridge.css' },
    { ...open, bridge: undefined },
    { ...open, styles: ['bridge/../../x.css'] },
    { ...open, styles: 'bridge/bridge.css' },
    { ...open, modules: ['https://elsewhere.example/x.mjs'] },
    { ...open, modules: ['voice/say.js'] },
    { ...open, pictures: ['air/tsuki.webp?x=1'] },
    { ...open, street: { wide: 'bridge/seat.webp' } },
    { ...open, street: { wide: 'bridge/seat.webp', tall: 'https://elsewhere.example/x.webp' } },
    'on',
    1,
  ])
    assert.equal(nightPlan(wrong), null, JSON.stringify(wrong));
});

/** A page that holds what is appended to its head; `answer(part)` says what becomes of a style sheet. */
function pageOf(answer = (part) => part.onload()) {
  const made = [];
  const doc = {
    createElement: (tag) => {
      const part = { tag, remove: () => made.splice(made.indexOf(part), 1) };
      return part;
    },
    head: {
      append(part) {
        made.push(part);
        if (part.rel === 'stylesheet') queueMicrotask(() => answer(part));
      },
    },
  };
  return { doc, made };
}

test('the page takes the new sky’s sheets, pictures and modules once', async () => {
  const { doc, made } = pageOf();
  await layNight(doc, nightPlan(open));
  await layNight(doc, nightPlan(open));
  assert.deepEqual(
    made.map((e) => [e.tag, e.rel || e.type, e.href || e.src]),
    [
      ['link', 'stylesheet', '/_night/bridge/bridge.css'],
      ['link', 'stylesheet', '/_night/field/field.css'],
      ['link', 'preload', '/_night/air/tsuki.webp'],
      ['script', 'module', '/_night/voice/say.mjs'],
    ],
  );
});

test('a style sheet that does not come is told, and what was laid can be taken out again', async () => {
  const { doc, made } = pageOf((part) =>
    part.href.endsWith('field.css') ? part.onerror() : part.onload(),
  );
  await assert.rejects(layNight(doc, nightPlan(open)), /field\.css did not come/u);
  assert.equal(made.length, 4);
  liftNight(doc);
  assert.deepEqual(made, []);
  liftNight(doc);
});

// the mount's own function, run by itself (its time limits cut to a few milliseconds)
const lift = (name) => {
  const at = mount.search(new RegExp(`^(?:async )?function ${name}\\(`, 'mu'));
  assert.ok(at >= 0, name);
  return mount.slice(at, mount.indexOf('\n}', at) + 2);
};
const quick = (text) => text.replace(/'(the new sky’s [a-z]+)'(?:, \d+)?\)/gu, "'$1', 5)");

test('a door that never answers does not hold today’s sky back', async () => {
  const open = new Function(
    'doorRead',
    'opened',
    `const window = {}, document = { querySelector: () => null }, FILES_WAIT_MS = 5;
    const settle = (state) => opened.push(state), engineChoice = () => 'star7';
    const mountStars = (kind) => opened.push(kind), mountStreet = () => opened.push('kyoto');
    ${lift('inTime')}
    ${quick(lift('mountOnce'))}
    return mountOnce();`,
  );
  for (const door of [new Promise(() => {}), Promise.resolve(null)]) {
    const opened = [];
    const late = new Promise((done) => setTimeout(() => done('still waiting'), 500));
    assert.notEqual(await Promise.race([open(door, opened), late]), 'still waiting');
    assert.deepEqual(opened, ['star7']);
  }
});

const openNight = new Function(
  'night',
  'door',
  'log',
  'kept',
  `const doorRead = Promise.resolve(door), status = {}, console = { warn() {} }, window = {};
  const document = { getElementById: () => null }, host = null, lookOf = null, langOf = () => 'en', ownWords = null, covered = null;
  const json = null, joinSkyContext = null, CONTEXT = [], gaveBack = false, FILES_WAIT_MS = 5;
  let standing = '', lang = '', api = null;
  const makeHost = () => {}, drawSwitch = () => {}, settleIn = () => {}, sayGround = () => {}, switchTo = () => {};
  const oldHold = () => log.push('the old one sleeps'), oldFree = () => log.push('the old one wakes');
  const settle = (state) => log.push(state), leaveStanding = () => { standing = ''; log.push('left'); };
  const mountStars = (kind) => log.push('today’s ' + kind + (night ? ' behind an open door' : ''));
  ${lift('inTime')}
  ${quick(lift('openNight'))}
  ${lift('giveWay')}
  kept?.push(() => night);
  return openNight();`,
);
const doorOf = (log, laid = Promise.resolve()) => ({
  layNight: () => laid,
  liftNight: () => log.push('taken out'),
});
const bridgeOf = (body) => `data:text/javascript,${encodeURIComponent(body)}`;
const STANDS = bridgeOf(
  'export const prepareNight = async () => (host, app) => { globalThis.nightApp = app; return {}; };',
);

test('a new sky with a file that never comes, or without one of its style sheets, gives way to today’s sky', async () => {
  const never = new Promise(() => {});
  const missing = Promise.reject(new Error('field.css did not come'));
  missing.catch(() => {});
  for (const [bridge, laid] of [
    // a module that never finishes loading, as a request that hangs leaves it
    [bridgeOf('await new Promise(() => {})'), Promise.resolve()],
    [STANDS, never],
    [STANDS, missing],
  ]) {
    const log = [];
    const nights = [];
    const late = new Promise((done) => setTimeout(() => done('still waiting'), 500));
    const opened = openNight({ bridge }, doorOf(log, laid), log, nights);
    assert.equal(await Promise.race([opened, late]), false);
    assert.deepEqual(log, [
      'the old one sleeps',
      'loading',
      'the old one wakes',
      'left',
      'taken out',
    ]);
    assert.equal(nights[0](), null, 'the door stays shut for this visit');
  }
});

test('a new sky that fails after it stood gives way to today’s sky, once', async () => {
  const log = [];
  assert.equal(await openNight({ bridge: STANDS }, doorOf(log), log), true);
  const stood = ['the old one sleeps', 'loading', 'mounted'];
  assert.deepEqual(log, stood);
  globalThis.nightApp.fail(new Error('the drawing is lost'));
  globalThis.nightApp.fail(new Error('told twice'));
  delete globalThis.nightApp;
  assert.deepEqual(log, [...stood, 'the old one wakes', 'left', 'taken out', 'today’s star7']);
});

/** The older screen's switch (show, hide) as the mount holds it, with a clock that stands until it is moved. */
function olderScreen() {
  const drawing = [];
  const names = new Set();
  const layer = {
    inert: true,
    classList: {
      add: (n) => names.add(n),
      remove: (n) => names.delete(n),
      contains: (n) => names.has(n),
    },
    contains: () => false,
  };
  const heard = {};
  const hear = (type, run) => (heard[type] = [...(heard[type] || []), run]);
  const window = {
    addEventListener: hear,
    __DRIFT__: {
      show() {
        drawing.push('draws');
        layer.inert = false;
        layer.classList.add('active');
      },
      hide() {
        drawing.push('sleeps');
        layer.inert = true;
        layer.classList.remove('active');
      },
    },
  };
  const at = { now: 1000, timers: new Map(), next: 1 };
  const made = new Function(
    'window',
    'document',
    'performance',
    'setTimeout',
    'clearTimeout',
    `const OLD_SETTLE_MS = 6000, OLD_WAKE_MS = 1600, OLD_LEVEL_MS = 4000, OLD_HAND_MS = 60, OLD_DRAG_MS = 20000;
    let oldShow = null, oldHeld = false, oldUntil = 0, oldTimer = 0, settledIn = false, gaveBack = false;
    const oldSettleStop = () => {}, oldSettle = () => {}, skyStands = () => true;
    ${['oldSleep', 'oldWake', 'oldWrap', 'oldRest', 'oldHold', 'oldFree', 'oldGiveBack'].map(lift).join('\n')}
    return { oldHold, oldFree, oldRest, settled: () => { settledIn = true; } };`,
  )(
    window,
    {
      hidden: false,
      activeElement: null,
      getElementById: (id) =>
        ({ 'drift-layer': layer, lvl: { addEventListener: hear } })[id] || null,
    },
    { now: () => at.now },
    (run, ms) => (at.timers.set(at.next, [at.now + ms, run]), at.next++),
    (id) => at.timers.delete(id),
  );
  const pass = (ms) => {
    at.now += ms;
    for (const [id, [when, run]] of [...at.timers])
      if (when <= at.now) {
        at.timers.delete(id);
        run();
      }
  };
  const press = (type) => heard[type].forEach((run) => run());
  const stands = () => !layer.inert && names.has('active');
  return { ...made, app: window.__DRIFT__, drawing, pass, press, stands };
}

test('the older screen draws nothing while the new sky is the first screen, and the layer they share stands', () => {
  const w = olderScreen();
  w.oldHold();
  w.app.show(); // the app opens the first screen
  assert.ok(w.stands());
  w.app.hide(); // a room is opened
  assert.ok(!w.stands());
  w.app.show(); // and left again
  w.pass(60000);
  assert.ok(w.stands());
  assert.deepEqual(w.drawing, ['sleeps'], 'only the app’s own hide went through');
});

test('an older screen that has started is put to sleep, and wakes for a press on the level control only', () => {
  const w = olderScreen();
  w.app.show();
  w.oldHold();
  assert.ok(w.stands());
  assert.deepEqual(w.drawing.splice(0), ['draws', 'sleeps']);
  w.press('pointerdown');
  w.pass(5000);
  assert.deepEqual(w.drawing, ['draws'], 'awake as long as the finger stays');
  w.press('pointerup');
  w.pass(100);
  assert.deepEqual(w.drawing.splice(0), ['draws', 'sleeps']);
  assert.ok(w.stands());
  w.press('pointerup');
  w.pass(100);
  assert.deepEqual(w.drawing, [], 'a finger that leaves anything else wakes nothing');
});

test('when the new sky cannot stand the older screen runs again', () => {
  const w = olderScreen();
  w.oldHold();
  w.app.show();
  w.oldFree();
  assert.deepEqual(w.drawing.splice(0), ['draws']);
  w.app.show();
  assert.deepEqual(w.drawing.splice(0), ['draws'], 'the app’s own switch is back');
  w.oldHold();
  w.settled();
  w.drawing.splice(0);
  w.oldFree(); // after it stood: awake at first, then at rest under today's sky
  w.pass(7000);
  assert.deepEqual(w.drawing, ['draws', 'sleeps']);
  assert.ok(w.stands());
});

test('the mount reads the one switch and keeps today’s sky as the way back', () => {
  assert.equal(mount.split("import(here('night-door.mjs'))").length, 2, 'one read of the door');
  assert.match(
    mount,
    /if \(engineKind === 'star7' && night && \(await openNight\(\)\)\) return undefined;/u,
  );
  assert.doesNotMatch(mount, /_night/u, 'the mount names no private address: only the switch does');
  const body = mount.slice(
    mount.indexOf('async function openNight()'),
    mount.indexOf('async function mountStars('),
  );
  assert.match(
    body,
    /catch \(error\) \{[\s\S]*giveWay\(door, error\);\s*return false;/u,
    'a failed new sky gives way',
  );
});

test('what the page asked for early is handed over once; what failed there is asked for again', async () => {
  const asked = [];
  const early = new Map([
    ['/a.json', Promise.resolve({ ok: true, json: () => 'early' })],
    ['/b.json', Promise.reject(new Error('lost'))],
  ]);
  const window = { __bunkiEarly: (path) => early.get(path) };
  const get = async (path) => (asked.push(path), { ok: true, json: () => 'asked' });
  const json = new Function('window', 'fetch', 'here', `${lift('json')}\nreturn json;`);
  assert.equal(await json(window, get, (path) => path)('/a.json'), 'early');
  assert.deepEqual(asked, []);
  assert.equal(await json(window, get, (path) => path)('/b.json'), 'asked');
  assert.equal(await json(window, get, (path) => path)('/c.json'), 'asked');
  assert.equal(await json({}, get, (path) => path)('/a.json'), 'asked');
  assert.deepEqual(asked, ['/b.json', '/c.json', '/a.json']);
});
