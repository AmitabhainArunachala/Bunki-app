/* global URL */
// A key pressed under a layer is not the card's (decks/player/card-keys.mjs). The engine's own key listener is stood in for
// by one on the same document, set up after the room's, as shared-frame.mjs does it.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { cardInSight, keepCardKeys } from '../prototypes/corridor/decks/player/card-keys.mjs';

const KEYS = ['1', '2', '3', '4', ' ', 'Enter', 'ArrowLeft', 'ArrowRight', 'u', 'p', 'e', '?'];

/** a small page: a node knows its parent, and a key travels down (capture) and up again (bubble) as in a browser */
function node(name, parent = null) {
  const heard = [];
  const self = {
    name,
    parent,
    heard,
    closest(selector) {
      for (let at = self; at; at = at.parent)
        if (at.name.startsWith('button') && selector.split(',').includes('button')) return at;
      return null;
    },
    addEventListener: (type, fn, capture = false) => heard.push({ type, fn, capture }),
    contains(other) {
      for (let at = other; at; at = at.parent) if (at === this) return true;
      return false;
    },
  };
  return self;
}
const read = (path) =>
  readFileSync(new URL(`../prototypes/corridor/${path}`, import.meta.url), 'utf8');
/** a screen of its own: what lies on it, the last on top. A point off the screen shows nothing, as in a browser. */
function screenOf(document, size, ground) {
  const lying = [];
  document.defaultView = size;
  document.elementFromPoint = (x, y) => {
    if (x < 0 || y < 0 || x >= size.innerWidth || y >= size.innerHeight) return null;
    const on = ({ left, top, width, height }) =>
      x >= left && x < left + width && y >= top && y < top + height;
    return lying.findLast((one) => on(one.box))?.node ?? ground(on);
  };
  document.querySelectorAll = () => lying.filter((one) => one.layer).map((one) => one.node);
  return (node, box, { layer = false, under = false } = {}) => {
    node.getBoundingClientRect = () => box;
    lying[under ? 'unshift' : 'push']({ node, box, layer });
    return node;
  };
}
const FULL = { left: 0, top: 0, width: 393, height: 852 };
function room({ keep = true, frameBox = FULL, screen = FULL } = {}) {
  const document = node('document');
  document.documentElement = node('html', document);
  document.body = node('body', document.documentElement);
  const root = node('app', document.body);
  const card = node('card', root);
  const box = node('engine box', root);
  const scrim = node('scrim', document.body);
  const sheet = node('sheet', document.body);
  const row = node('button in the sheet', sheet);
  const app = node('app document');
  const frame = node('frame', app);
  Object.assign(frame, { size: frameBox, ownerDocument: app });
  frame.getBoundingClientRect = () => frame.size;
  const win = {
    document,
    frameElement: frame,
    innerWidth: frameBox.width,
    innerHeight: frameBox.height,
  };
  const inRoom = screenOf(document, win, () => card);
  const inApp = screenOf(app, { innerWidth: screen.width, innerHeight: screen.height }, (on) =>
    on(frame.size) ? frame : app,
  );
  if (keep) keepCardKeys({ win, root });
  const engine = [];
  document.addEventListener('keydown', (event) => engine.push(event.key));
  const press = (key, target = document.body, more = {}) => {
    let stopped = false;
    const event = {
      key,
      target,
      type: 'keydown',
      prevented: false,
      ...more,
      preventDefault: () => (event.prevented = true),
      stopPropagation: () => (stopped = true),
      stopImmediatePropagation: () => (stopped = true),
    };
    const path = [];
    for (let at = target; at; at = at.parent) path.push(at);
    const turn = (at, capture) => {
      for (const one of at.heard)
        if (!stopped && one.type === event.type && one.capture === capture) one.fn(event);
    };
    for (const at of [...path].reverse()) if (!stopped) turn(at, true);
    for (const at of path) if (!stopped) turn(at, false);
    return event;
  };
  return {
    win,
    root,
    card,
    box,
    scrim,
    sheet,
    row,
    app,
    frame,
    inRoom,
    inApp,
    engine,
    press,
    document,
  };
}
/** the engine's own key handler, cut from its file, with a Today that Enter starts and a card that is turned and graded */
function engineOn(r) {
  const file = read('vendor/shared-study-engine/client/app/app.mjs');
  const from = file.indexOf('  function onKey(event){');
  const to = file.indexOf("  document.addEventListener('keydown',onKey);", from);
  expect(from).toBeGreaterThan(0);
  expect(to).toBeGreaterThan(from);
  const did = [];
  const start = {
    click() {
      did.push('start');
      Object.assign(engine, { screen: 'study', current: { revealed: false, committed: false } });
    },
  };
  const engine = {
    document: { querySelector: () => null },
    win: { performance: { now: () => 1000 }, getSelection: () => null },
    main: { querySelector: (selector) => (selector.includes('data-start') ? start : null) },
    screen: 'today',
    current: null,
    busy: false,
    pop: null,
    lastReview: null,
    lastInputSource: '',
    revealCard(card) {
      did.push('turn');
      Object.assign(card, { revealed: true, revealedAt: 0 });
    },
    grade: (rating) => did.push(`grade ${rating}`),
  };
  vm.runInNewContext(`${file.slice(from, to)}\nthis.onKey = onKey;`, engine);
  r.document.addEventListener('keydown', engine.onKey);
  return did;
}
const openSheet = (r) => {
  r.inRoom(r.scrim, FULL);
  r.inRoom(r.sheet, { left: 0, top: 452, width: 393, height: 400 }, { layer: true });
};
const CORNER = { left: 300, top: 12, width: 80, height: 60 };
const LAYERS = {
  "the room's own sheet": openSheet,
  'a narrow panel of the room': (r) => r.inRoom(r.sheet, CORNER, { layer: true }),
  'a small dialog of the app': (r) => r.inApp(node('dialog', r.app), CORNER, { layer: true }),
  'a page of the app': (r) => r.inApp(node('page', r.app), FULL),
  'a room put away': (r) => (r.frame.size = { left: 0, top: 0, width: 0, height: 0 }),
};

describe('the card in the Study Room gets a key only when one sees it', () => {
  for (const [layer, lay] of Object.entries(LAYERS))
    for (const key of KEYS)
      it(`${layer}: ${key === ' ' ? 'Space' : key} does not reach the engine`, () => {
        for (const on of ['body', 'card']) {
          // without the rule the same key does reach it: this is what the rule is for
          const open = room({ keep: false });
          lay(open);
          open.press(key, on === 'card' ? open.card : open.document.body);
          expect(open.engine).toEqual([key]);
          const kept = room();
          lay(kept);
          const event = kept.press(key, on === 'card' ? kept.card : kept.document.body);
          expect(kept.engine).toEqual([]);
          expect(event.prevented).toBe(true);
        }
      });

  // seen in the build of 27 December 2026, in Safari's engine and Chromium: a card started, turned and graded under the sheet
  it('Today with the Colour sheet open, a press on its heading or a look chosen with the mouse, then Enter, Space, 3: nothing starts and nothing is written', () => {
    const walk = ({ keep, sheet, on = (r) => r.document.body }) => {
      const r = room({ keep });
      const did = engineOn(r);
      if (sheet) openSheet(r);
      for (const key of ['Enter', ' ', '3']) r.press(key, on(r));
      return did;
    };
    // both presses leave the focus on the page's body; that is where the keys then go
    expect(walk({ keep: false, sheet: true })).toEqual(['start', 'turn', 'grade 3']);
    expect(walk({ keep: true, sheet: true })).toEqual([]);
    // Chromium keeps the focus on the look that was chosen
    expect(walk({ keep: true, sheet: true, on: (r) => r.row })).toEqual([]);
    // the sheet closed again: the same three keys are the room's
    expect(walk({ keep: true, sheet: false })).toEqual(['start', 'turn', 'grade 3']);
  });

  it('nothing over the card: every key reaches the engine, untouched', () => {
    for (const key of KEYS) {
      const r = room();
      expect(r.press(key).prevented).toBe(false);
      expect(r.press(key, r.card).prevented).toBe(false);
      expect(r.engine).toEqual([key, key]);
    }
  });

  it("the engine's own boxes keep their keys", () => {
    const r = room();
    r.inRoom(r.box, FULL, { layer: true });
    r.press('3');
    expect(r.engine).toEqual(['3']);
  });

  it('a button of the layer still takes Enter and Space, and the engine hears neither', () => {
    const r = room();
    openSheet(r);
    for (const key of ['Enter', ' ']) expect(r.press(key, r.row).prevented).toBe(false);
    expect(r.engine).toEqual([]);
  });

  it('Tab and the shortcuts of the browser keep their own work under a layer', () => {
    const r = room();
    openSheet(r);
    expect(r.press('Tab').prevented).toBe(false);
    expect(r.press('r', r.document.body, { metaKey: true }).prevented).toBe(false);
    expect(r.engine).toEqual([]);
  });

  it('a small thing that is no layer covers nothing; more than half does', () => {
    const lay = (top) => {
      const r = room();
      r.inApp(node('line', r.app), { left: 0, top, width: 393, height: 852 - top });
      return cardInSight(r);
    };
    expect(lay(600)).toBe(true);
    expect(lay(400)).toBe(false);
  });

  it('a layer left standing under the room, or off the screen, holds nothing', () => {
    const r = room();
    r.app.querySelectorAll = () => [under, away];
    const under = node('dialog', r.app);
    under.getBoundingClientRect = () => CORNER;
    const away = node('dialog', r.app);
    away.getBoundingClientRect = () => ({ left: 0, top: 900, width: 393, height: 400 });
    expect(cardInSight(r)).toBe(true);
  });

  const SCREENS = {
    'a frame taller than the window, at its top': [1280, 700, 0, 1600],
    'a frame taller than the window, scrolled to its end': [1280, 700, -900, 1600],
    'a low window': [1280, 320, 0, 852],
    'the smallest phone, 320 wide': [320, 568, 0, 568],
  };
  for (const [name, [width, height, top, tall]] of Object.entries(SCREENS))
    it(`${name}: nothing open, every key arrives; a sheet over it, none`, () => {
      const at = {
        screen: { left: 0, top: 0, width, height },
        frameBox: { left: 0, top, width, height: tall },
      };
      for (const key of KEYS) {
        const bare = room(at);
        expect(bare.press(key).prevented).toBe(false);
        expect(bare.engine).toEqual([key]);
        const covered = room(at);
        covered.inApp(node('page', covered.app), at.screen);
        covered.press(key);
        expect(covered.engine).toEqual([]);
      }
    });

  it('the page opened by itself, outside the app, keeps its keys', () => {
    const r = room();
    r.win.frameElement = null;
    expect(cardInSight(r)).toBe(true);
  });

  it("the room sets the rule up before the engine's own listener", () => {
    const frame = read('decks/player/shared-frame.mjs');
    const rule = frame.indexOf('if(room)keepCardKeys({win:window,root});');
    expect(rule).toBeGreaterThan(0);
    expect(rule).toBeLessThan(frame.indexOf('mountStudyApp(root,{'));
  });
});
