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
function room({ keep = true } = {}) {
  const document = node('document');
  document.documentElement = node('html', document);
  document.body = node('body', document.documentElement);
  const root = node('app', document.body);
  const card = node('card', root);
  const box = node('engine box', root);
  const sheet = node('sheet', document.body);
  const row = node('button in the sheet', sheet);
  const outer = { over: () => null };
  const frame = {
    size: { left: 0, top: 0, width: 393, height: 852 },
    getBoundingClientRect: () => frame.size,
    ownerDocument: { elementFromPoint: (x, y) => outer.over(y / 852) ?? frame },
  };
  const win = { document, frameElement: frame, innerWidth: 393, innerHeight: 852 };
  const inner = { over: () => null };
  document.elementFromPoint = (x, y) => inner.over(y / 852) ?? card;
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
  return { win, root, card, box, sheet, row, frame, inner, outer, engine, press, document };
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
const LAYERS = {
  "the room's own sheet": (r) => (r.inner.over = () => r.sheet),
  'a dialog or page of the app': (r) => (r.outer.over = () => ({ name: 'dialog' })),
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
      if (sheet) r.inner.over = () => r.sheet;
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
    r.inner.over = () => r.box;
    r.press('3');
    expect(r.engine).toEqual(['3']);
  });

  it('a button of the layer still takes Enter and Space, and the engine hears neither', () => {
    const r = room();
    r.inner.over = () => r.sheet;
    for (const key of ['Enter', ' ']) expect(r.press(key, r.row).prevented).toBe(false);
    expect(r.engine).toEqual([]);
  });

  it('Tab and the shortcuts of the browser keep their own work under a layer', () => {
    const r = room();
    r.inner.over = () => r.sheet;
    expect(r.press('Tab').prevented).toBe(false);
    expect(r.press('r', r.document.body, { metaKey: true }).prevented).toBe(false);
    expect(r.engine).toEqual([]);
  });

  it('a small thing on the glass covers nothing; more than half does', () => {
    const r = room();
    const small = { name: 'toast' };
    r.outer.over = (part) => (part > 0.7 ? small : null);
    expect(cardInSight(r)).toBe(true);
    r.outer.over = (part) => (part > 0.4 ? small : null);
    expect(cardInSight(r)).toBe(false);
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
