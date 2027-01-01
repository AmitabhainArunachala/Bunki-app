/* global setTimeout, URL */
// A key pressed under a layer is not the card's (decks/player/card-keys.mjs). The engine's own key listener is stood in for
// by one on the same document, set up after the room's, as shared-frame.mjs does it.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  boxContext,
  cardInSight,
  ignoreHeldKeys,
  keepCardKeys,
  openInBunki,
  wordInBox,
} from '../prototypes/corridor/decks/player/card-keys.mjs';
import { planSafeClozePrompt } from '../prototypes/corridor/modules/cloze-annotation-guard.mjs';
import { corridorDeclarations, CORRIDOR } from './corridor-declarations.mjs';
import { fakeDocument } from './support/fake-dom.mjs';
import { createNode } from '../prototypes/corridor/vendor/shared-study-engine/client/player/presentation.mjs';
import { renderVocabularyEntry } from '../prototypes/corridor/vendor/shared-study-engine/client/player/vocabulary.mjs';

const { createRoomWordOpener, roomContextSpread, roomContextTokens } = vm.runInNewContext(
  `${corridorDeclarations('modules/word-entry.mjs', [
    'segmenter',
    'segments',
    'roomContextTokens',
    'roomContextSpread',
    'createRoomWordOpener',
  ])}\n({ createRoomWordOpener, roomContextSpread, roomContextTokens })`,
  { Intl },
);

/** The app's own comparison of two readings, lifted for every sandbox that asks a saved row for its sentence. */
const READING_KEY = corridorDeclarations('corridor.js', [
  'KATA_TO_HIRA_OFFSET',
  'kataToHira',
  'KANA_VOWEL_ROWS',
  'kanaReadingKey',
]);

/** What hands the keyboard back to a page that lies over the card: coverRoom asks for it. */
const PAGE_KEYS = ['pageKey', 'keepPageKey', 'keysBackToPage', 'pageTakesKey'];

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

/** M12: the engine's own small box names the word that was touched; Bunki's page of exactly that word opens in its place. */
describe('a word touched in the Study Room', () => {
  /** the box as the engine builds it (vendor/shared-study-engine/client/app/app.mjs openWord, player/vocabulary.mjs) */
  const piece = (text, kana = '') => ({
    cloneNode: () => {
      let left = kana;
      return {
        querySelectorAll: () => (kana ? [{ remove: () => (left = '') }] : []),
        get textContent() {
          return ` ${text}${left} `;
        },
      };
    },
  });
  const box = ({ term, reading, kana, lexical, parts = [] }) => {
    const at = {
      isConnected: true,
      closed: 0,
      querySelector(selector) {
        if (selector === '.popover-close') return { click: () => (at.closed += 1) };
        if (selector.startsWith('[data-lexical-reading]')) return lexical ? piece(lexical) : null;
        if (selector !== '[data-vocabulary-entry] .term-block' || !term) return null;
        return {
          querySelector: (inner) =>
            inner === 'h1' ? piece(term, kana) : reading ? piece(reading) : null,
        };
      },
      querySelectorAll: () => parts.map((part) => piece(part)),
    };
    return at;
  };
  afterEach(() => vi.unstubAllGlobals());

  it('is the word the box names, in the reading the box gives', () => {
    expect(wordInBox(box({ term: '支障', reading: 'ししょう' }))).toEqual({
      term: '支障',
      reading: 'ししょう',
    });
    // the furigana over the heading is no part of the word
    expect(wordInBox(box({ term: '上手', kana: 'うわて', reading: 'うわて' }))).toEqual({
      term: '上手',
      reading: 'うわて',
    });
    // the passage reads it one way, the dictionary's heading another: the heading's reading goes with the heading
    expect(wordInBox(box({ term: '日', reading: '', lexical: 'ひ' }))).toEqual({
      term: '日',
      reading: 'ひ',
    });
    expect(wordInBox(box({}))).toBe(null);
  });
  it('in a phrase is its one word when only helping verbs follow; content-word chunks keep the box headword', () => {
    const r1 = realEngineBox(makeDoc().doc, {
      surface: '読んでいる',
      term: '読んでいる',
      reading: 'よんでいる',
      parts: [
        { surface: '読んで', lemma: '読む', reading: 'よんで', gloss: 'to read' },
        { surface: 'いる', lemma: '居る', reading: 'いる', gloss: 'to be' },
      ],
    });
    expect(wordInBox(r1)).toEqual({ term: '読む', reading: 'よんで' });
    // 読書会 or 会社側 broken into 読書+会 / 会社+側 still names its own entry; the opener keeps the box if Bunki lacks it
    const r2 = realEngineBox(makeDoc().doc, {
      surface: '読書会',
      term: '読書会',
      reading: 'どくしょかい',
      parts: [
        { surface: '読書', lemma: '読書', reading: 'どくしょ', gloss: 'reading' },
        { surface: '会', lemma: '会', reading: 'かい', gloss: 'meeting' },
      ],
    });
    expect(wordInBox(r2).term).toBe('読書会');
  });

  const room = (open) => {
    let changed,
      standing = null;
    vi.stubGlobal(
      'MutationObserver',
      class {
        constructor(call) {
          changed = call;
        }
        observe() {}
      },
    );
    openInBunki({ root: { querySelector: () => standing }, open });
    return async (next) => {
      standing = next;
      changed();
      await new Promise((done) => setTimeout(done));
      return next;
    };
  };
  it("the box gives way to Bunki's page, and stays when Bunki has no such word or cannot say", async () => {
    const asked = [];
    const show = room((word) => {
      asked.push(word.term);
      if (word.term === '壊れた') return Promise.reject(new Error('dictionary-unread'));
      return Promise.resolve(word.term !== '造語');
    });
    expect((await show(box({ term: '支障', reading: 'ししょう' }))).closed).toBe(1);
    expect((await show(box({ term: '造語', reading: 'ぞうご' }))).closed).toBe(0);
    expect((await show(box({ term: '壊れた', reading: '' }))).closed).toBe(0);
    await show(null);
    expect(asked).toEqual(['支障', '造語', '壊れた']);
  });
  it('a box the learner has closed meanwhile brings no page any more', async () => {
    let standing;
    const show = room((_, stands) => {
      standing = stands;
      return new Promise(() => {});
    });
    const one = await show(box({ term: '支障' }));
    expect(standing()).toBe(true);
    one.isConnected = false;
    expect(standing()).toBe(false);
  });
  it('one box is asked about once, however often the room is drawn', async () => {
    let asked = 0;
    const show = room(() => {
      asked += 1;
      return false;
    });
    const one = box({ term: '支障' });
    await show(one);
    await show(one);
    expect(asked).toBe(1);
  });
  it('a key still held from closing the page does not answer the card; the next press does', () => {
    const heard = {};
    const press = (repeat) => {
      const event = {
        repeat,
        stopped: false,
        preventDefault() {},
        stopImmediatePropagation: () => (event.stopped = true),
      };
      heard.keydown(event);
      return event.stopped;
    };
    ignoreHeldKeys({ addEventListener: (type, call) => (heard[type] = call) });
    expect(press(true)).toBe(false); // held in the room itself: as ever
    heard.focus();
    expect([press(true), press(true)]).toEqual([true, true]);
    heard.keyup();
    expect([press(false), press(true)]).toEqual([false, false]);
    heard.focus();
    expect([press(false), press(true)]).toEqual([false, false]); // a fresh press counts at once
  });
});

/** Minimal tree node so ruby removal really changes textContent, as in a browser. */
function tnode(text, tag = '') {
  const kids = [];
  for (const t of Array.from(arguments).slice(1)) if (t && typeof t === 'object') kids.push(t);
  const self = {
    tag,
    kids,
    isConnected: true,
    parent: null,
    remove() {
      if (this.parent) {
        const at = this.parent.kids.indexOf(this);
        if (at >= 0) this.parent.kids.splice(at, 1);
      }
    },
    append(...items) {
      for (const k of items) {
        if (k && typeof k === 'object') {
          k.parent = self;
          kids.push(k);
        }
      }
    },
    cloneNode(deep) {
      const copy = tnode(text, tag);
      if (deep) {
        for (const k of kids) {
          const ck = k.cloneNode(true);
          ck.parent = copy;
          copy.kids.push(ck);
        }
      }
      return copy;
    },
    querySelectorAll(sel) {
      const out = [];
      const want = sel.split(',').map((s) => s.trim());
      const walk = (n) => {
        if (want.includes(n.tag)) out.push(n);
        for (const k of n.kids) walk(k);
      };
      walk(self);
      return out;
    },
    querySelector(sel) {
      return self.querySelectorAll(sel)[0] || null;
    },
    get textContent() {
      return text + kids.map((k) => k.textContent).join('');
    },
  };
  return self;
}
function rubyWord(surface, kana) {
  return tnode('', 'span', tnode(surface), tnode(kana, 'rt'));
}

describe('box context from the room card', () => {
  it('names the tapped surface and the passage sentence without ruby kana, from the visible passage', () => {
    const hiddenP = tnode('', 'p');
    hiddenP.kids.push(tnode('別の文'), rubyWord('犬', 'いぬ'));
    hiddenP.getClientRects = () => [];
    const shownP = tnode('', 'p');
    shownP.kids.push(rubyWord('読書会', 'どくしょかい'), tnode('に'), rubyWord('来た', 'きた'));
    shownP.getClientRects = () => [{}];
    const box = tnode('', 'aside');
    const root = { querySelectorAll: () => [hiddenP, shownP] };
    expect(boxContext(box, root, '読書会')).toEqual({
      surface: '読書会',
      sentence: '読書会に来た',
    });
    const sf = tnode('', 'span');
    sf.kids.push(tnode('読んで'));
    const box2 = tnode('', 'aside');
    box2.querySelector = (sel) => (sel === '.surface-form [data-vocabulary-source]' ? sf : null);
    expect(boxContext(box2, root, '読む').surface).toBe('読んで');
  });
});

const hira = (s) =>
  String(s || '').replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

function fakeBox(term, reading, onClose) {
  const at = {
    isConnected: true,
    closed: 0,
    querySelector(sel) {
      if (sel === '.popover-close') {
        return {
          click: () => {
            at.closed += 1;
            onClose?.(at);
          },
        };
      }
      if (sel === '[data-vocabulary-entry] .term-block' && term) {
        return {
          querySelector: (inner) =>
            inner === 'h1' ? tnode(term) : reading ? tnode(reading) : null,
        };
      }
      return null;
    },
    querySelectorAll: () => [],
  };
  return at;
}

describe('opening a room word opens exactly that word and reading, once', () => {
  const deps = (over = {}) => {
    const D = { dict: { 上手: { r: 'じょうず', p: 'noun' } } };
    const S = { view: 'study-room', stack: [] };
    const calls = [];
    const env = {
      D,
      S,
      kataToHira: hira,
      ensureRows: async () => [],
      rowsForForm: (t) => (D.dict[t] ? [['1']] : []),
      rowsReadAs: (t, r) => (t === '上手' && r === 'うわて' ? [['999', '上手', 'うわて']] : []),
      go: (node) => {
        calls.push(node);
        S.stack.push(node);
      },
      ...over,
    };
    return { env, calls, S };
  };

  it('上手 read うわて opens the うわて entry, never じょうず', async () => {
    const { env, calls } = deps();
    const open = createRoomWordOpener(env);
    expect(await open({ term: '上手', reading: 'ウワテ' }, () => true)).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ t: 'word', id: '上手', reading: 'うわて', seq: '999' });
    expect(calls[0].reading).not.toBe('じょうず');
  });

  it('a word Bunki does not have keeps the small box: no page, no close', async () => {
    const { env, calls } = deps();
    let closed = 0;
    const open = createRoomWordOpener(env);
    expect(
      await open(
        { term: '造語テスト', reading: 'ぞうご' },
        () => true,
        () => (closed += 1),
      ),
    ).toBe(false);
    expect(calls).toHaveLength(0);
    expect(closed).toBe(0);
  });

  it('a word Bunki answers only too late keeps the small box', async () => {
    let clock = 1000;
    const { env, calls } = deps({
      maxWait: 100,
      now: () => clock,
      ensureRows: async () => {
        clock += 500;
        return [];
      },
      rowsReadAs: () => [],
    });
    // 上手 is in core, so make core miss by asking for an unlisted form that rows only learn late
    env.D.dict = {};
    env.rowsReadAs = (t) => (clock > 1000 && t === '遅れ' ? [['5', '遅れ', 'おくれ']] : []);
    const open = createRoomWordOpener(env);
    expect(
      await open(
        { term: '遅れ', reading: 'おくれ' },
        () => true,
        () => {},
      ),
    ).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it('opens nothing when another page opened meanwhile or the room is gone', async () => {
    const { env, calls, S } = deps();
    S.stack.push({ t: 'word', id: '別' });
    const open = createRoomWordOpener(env);
    expect(await open({ term: '上手', reading: 'じょうず' }, () => true)).toBe(false);
    S.stack.length = 0;
    expect(await open({ term: '上手', reading: 'じょうず' }, () => false)).toBe(false);
    S.view = 'tray';
    expect(await open({ term: '上手', reading: 'じょうず' }, () => true)).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it('closes the small box before opening the page, and carries its sentence onto the node', async () => {
    const order = [];
    let openedNode = null;
    const { env } = deps({
      go: (node) => {
        order.push('go');
        openedNode = node;
        env.S.stack.push(node);
      },
    });
    const open = createRoomWordOpener(env);
    expect(
      await open(
        { term: '上手', reading: 'うわて', surface: '上手', sentence: '上手な解き方だ。' },
        () => true,
        () => order.push('close'),
      ),
    ).toBe(true);
    expect(order).toEqual(['close', 'go']);
    expect(openedNode).toMatchObject({
      contextSentence: '上手な解き方だ。',
      contextSurface: '上手',
    });
  });

  it('two quick touches open one page, and the stale touch never closes the newer box', async () => {
    let releaseFirst;
    const firstWait = new Promise((done) => (releaseFirst = done));
    const D = { dict: {} };
    const S = { view: 'study-room', stack: [] };
    const goes = [];
    let currentBox = null;
    let changed;
    vi.stubGlobal(
      'MutationObserver',
      class {
        constructor(fn) {
          changed = fn;
        }
        observe() {}
      },
    );
    const ensureRows = async (term) => {
      if (term === '遅い語') {
        await firstWait;
        D.dict[term] = { r: 'おそいご' };
      } else {
        D.dict[term] = D.dict[term] || { r: 'うわて' };
      }
      return [];
    };
    const realOpen = createRoomWordOpener({
      D,
      S,
      kataToHira: hira,
      ensureRows,
      rowsForForm: (t) => (D.dict[t] ? [['7']] : []),
      rowsReadAs: (t, r) => (D.dict[t]?.r === r && r === 'うわて' ? [['999', t, r]] : []),
      go: (node) => {
        goes.push(node);
        S.stack.push(node);
      },
    });
    try {
      openInBunki({ root: { querySelector: () => currentBox }, open: realOpen });
      const b1 = fakeBox('遅い語', 'おそいご', (b) => (b.isConnected = false));
      const b2 = fakeBox('上手', 'うわて', (b) => (b.isConnected = false));
      currentBox = b1;
      changed();
      await Promise.resolve();
      currentBox = b2;
      changed();
      await new Promise((done) => setTimeout(done, 10));
      releaseFirst();
      await new Promise((done) => setTimeout(done, 10));
      expect(goes).toHaveLength(1);
      expect(goes[0].id).toBe('上手');
      expect(S.stack).toHaveLength(1);
      expect(b2.closed).toBe(1);
      expect(b1.closed).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('a key still held from the page never grades on return', () => {
  it('keys pressed down on the parent page are held in the room until keyup, then a fresh press counts', () => {
    const pHear = {},
      fHear = {};
    const listen = (bag) => (type, fn) => {
      bag[type] = fn;
    };
    const win = { addEventListener: listen(fHear) };
    win.parent = { addEventListener: listen(pHear) };
    ignoreHeldKeys(win);
    const ev = (key, code, repeat = false) => ({
      key,
      code,
      repeat,
      stopped: false,
      prevented: false,
      stopImmediatePropagation() {
        this.stopped = true;
      },
      preventDefault() {
        this.prevented = true;
      },
    });
    // learner holds '3' down on the sheet's page, then closes it (focus returns to frame)
    pHear.keydown(ev('3', 'Digit3', false));
    fHear.focus();
    const rep1 = ev('3', 'Digit3', true);
    fHear.keydown(rep1);
    const nonRepeatFromParentHold = ev('3', 'Digit3', false);
    fHear.keydown(nonRepeatFromParentHold);
    expect([rep1.stopped, rep1.prevented, nonRepeatFromParentHold.stopped]).toEqual([
      true,
      true,
      true,
    ]);
    // while it is held, another fresh key (not the held one) is a normal press in the frame
    const other = ev('ArrowLeft', 'ArrowLeft', false);
    fHear.keydown(other);
    expect(other.stopped).toBe(false);
    // release '3' (keyup anywhere) -> next press grades normally again
    fHear.keyup(ev('3', 'Digit3', false));
    const fresh = ev('3', 'Digit3', false);
    fHear.keydown(fresh);
    expect(fresh.stopped).toBe(false);
  });
});

describe('the sentence touched is kept with the saved word and found again from it', () => {
  const loadJson = (rel) =>
    JSON.parse(readFileSync(new URL(`data/share_alike/${rel}`, CORRIDOR), 'utf8'));
  const matcherCode = (() => {
    const dict = loadJson('dict.json').words;
    const index = loadJson('dict-v2/index.json');
    const bySeq = new Map(index.entries.map((r) => [String(r[0]), r]));
    const code = [
      corridorDeclarations('modules/dictionary.mjs', [
        'reviewTokenMatcher',
        'tokenReading',
        'lemmaReading',
        'lemmaTakesForm',
        'kanaIru',
        'dictionaryReadingSupportsForm',
      ]),
      corridorDeclarations('corridor.js', [
        'KATA_TO_HIRA_OFFSET',
        'kataToHira',
        'readerReadingFits',
        'dictionaryRowBySeq',
      ]),
      '({ reviewTokenMatcher })',
    ].join('\n');
    const ctx = {
      D: { dict },
      dictionaryRowBySeq: (s) => bySeq.get(String(s)),
      dictionaryRowsForForm: (f) => index.entries.filter((r) => r[1] === f || r[4].includes(f)),
      READER_KANA: /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u,
      exampleIdentity: (id) => ({ forms: [id] }),
    };
    return { reviewTokenMatcher: vm.runInNewContext(code, ctx).reviewTokenMatcher, dict };
  })();

  it('saved taken item schema admits the sentence, and learningItemNode puts it back on the node', () => {
    const code = [
      corridorDeclarations('corridor.js', [
        'STORE_ITEM_TYPES',
        'plainRecord',
        'nonEmptyString',
        'finiteNumber',
        'optional',
        'safeJsonValue',
        'validTakenSource',
        'validTakenContext',
        'validSourceContextRef',
        'validTakenItem',
      ]),
      'validTakenItem',
    ].join('\n');
    const validTakenItem = vm.runInNewContext(code, {
      validKanjiRecord: () => false,
      owns: (obj, key) => Object.prototype.hasOwnProperty.call(obj, key),
    });
    const item = {
      t: 'word',
      id: '上手',
      label: '上手',
      kind: '言葉',
      kindEn: 'word',
      ts: 1700000000000,
      started: 1700000000000,
      entrySeq: '999',
      cueReading: 'うわて',
      from: null,
      ...roomContextSpread({
        contextSentence: 'この仕事の上手なやり方を教わった。',
        contextSurface: '上手',
      }),
    };
    expect(item.contextSentence).toBe('この仕事の上手なやり方を教わった。');
    expect(validTakenItem(item)).toBe(true);
    // through a JSON round trip (the store's own localStorage serialization)
    expect(validTakenItem(JSON.parse(JSON.stringify(item)))).toBe(true);

    const learningItemNode = vm.runInNewContext(
      `${corridorDeclarations('modules/study-host.mjs', ['learningItemNode'])}\nlearningItemNode`,
      {
        S: { taken: [item], teacherContexts: null },
        learningContextRef: () => null,
        roomContextSpread,
      },
    );
    const node = learningItemNode({ t: 'word', id: '上手' });
    expect(node).toMatchObject({
      t: 'word',
      id: '上手',
      seq: '999',
      reading: 'うわて',
      contextSentence: 'この仕事の上手なやり方を教わった。',
      contextSurface: '上手',
    });
  });

  it('takenContext finds that sentence again as a safe cloze of the saved reading, or null if answer mismatches', () => {
    const { reviewTokenMatcher } = matcherCode;
    const tctxCode = corridorDeclarations('modules/word-entry.mjs', [
      'takenContext',
      'roomTakenContext',
    ]);
    const runTaken = vm.runInNewContext(`${tctxCode}\ntakenContext`, {
      roomContextTokens,
      lookup: (id) => (id === '上手' ? { r: 'うわて' } : { r: 'よむ' }),
      D: { dict: { 上手: { p: 'noun' }, 読む: { p: 'godan verb' } }, passages: [] },
      tx: (ja) => ja,
      ensureArchiveIndex: () => Promise.resolve(),
      ensureArticle: () => Promise.resolve(),
      learnerSourceLabel: () => 'source',
      window: { __CORRIDOR_STANDALONE__: true },
    });
    const item = {
      t: 'word',
      id: '上手',
      entrySeq: '999',
      cueReading: 'うわて',
      contextSentence: '先輩に仕事の上手な進め方を教えてもらった。',
      contextSurface: '上手',
    };
    const matches = reviewTokenMatcher('上手', {
      status: 'available',
      reading: 'うわて',
      head: '上手',
      source: 'core',
    });
    const got = runTaken(item, matches);
    expect(got).not.toBe(null);
    expect(got.tokens.map((t) => t.s).join('')).toBe(item.contextSentence);
    expect(got.targetOffset).toBeGreaterThanOrEqual(0);
    expect(got.tokens[got.targetOffset].s).toBe('上手');
    const guard = planSafeClozePrompt(got.tokens, matches, ['うわて']);
    expect(guard.withhold).toBe(false);
    // only the target word's cell is blanked; no kana of うわて leaks into other cells
    const blanked = got.tokens.filter(
      (_, i) => guard.cells[i].length === 1 && guard.cells[i][0] === null,
    );
    expect(blanked).toHaveLength(1);
    expect(blanked[0].s).toBe('上手');
    // an answer-bound matcher that rejects this reading refuses the cloze
    expect(runTaken(item, () => false)).toBe(null);
  });

  it('inflected surface (読んで of 読む) keeps lemma reading よむ and blanks only that token', () => {
    const { reviewTokenMatcher } = matcherCode;
    const sentence = '本を読んでいる間に友だちが来た。';
    const built = roomContextTokens(sentence, {
      term: '読む',
      surface: '読んで',
      reading: 'よむ',
      pos: 'godan verb · transitive verb',
    });
    const matches = reviewTokenMatcher('読む', {
      status: 'available',
      reading: 'よむ',
      head: '読む',
      source: 'core',
    });
    const guard = planSafeClozePrompt(built.tokens, matches, ['よむ']);
    expect(guard.withhold).toBe(false);
    const blankedIdx = built.tokens.map((_, i) => i).filter((i) => guard.cells[i].includes(null));
    expect(blankedIdx).toEqual([built.targetOffset]);
    expect(built.tokens[built.targetOffset].s).toBe('読んで');
  });
});

describe('openInBunki supersedes an earlier touch still in flight', () => {
  it('an earlier promise resolving true after a second touch neither closes its box nor re-asks', async () => {
    let changed,
      current = null;
    vi.stubGlobal(
      'MutationObserver',
      class {
        constructor(fn) {
          changed = fn;
        }
        observe() {}
      },
    );
    try {
      const resolvers = [];
      const open = vi.fn(() => new Promise((done) => resolvers.push(done)));
      openInBunki({ root: { querySelector: () => current }, open });
      const b1 = fakeBox('上手', 'じょうず');
      const b2 = fakeBox('支障', 'ししょう');
      current = b1;
      changed();
      current = b2;
      changed();
      expect(open).toHaveBeenCalledTimes(2);
      resolvers[1](true);
      await new Promise((done) => setTimeout(done));
      resolvers[0](true);
      await new Promise((done) => setTimeout(done));
      expect(b2.closed).toBe(1);
      expect(b1.closed).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('the corridor wiring for a room word page', () => {
  const saveRow = (node) => {
    const code = [
      corridorDeclarations('modules/word-entry.mjs', ['roomContextSpread']),
      corridorDeclarations('corridor.js', ['captureStorePatch']),
      'captureStorePatch',
    ].join('\n');
    const fn = vm.runInNewContext(code, {
      NODE_KIND: { word: ['語', 'word'] },
      wordCapturePlan: () => ({}),
      D: { dict: {} },
      copyRecordWith: (obj, k, v) => ({ ...obj, [k]: v }),
    });
    const latest = { taken: [], srs: {}, suspended: {} };
    return fn(latest, node, node.id, 1700000000000, null, { start: true }).taken[0];
  };

  it('captureStorePatch itself keeps the sentence and tapped surface on the saved row', () => {
    const row = saveRow({
      t: 'word',
      id: '博士号',
      reading: 'はくしごう',
      contextSentence: '彼は博士号を取った。',
      contextSurface: '博士号',
    });
    expect(row.contextSentence).toBe('彼は博士号を取った。');
    expect(row.contextSurface).toBe('博士号');
  });

  it('the place pressed stays the place marked: on the page, on the saved row, from the row alone and in review', async () => {
    const sentence = '猫が鳴いた。隣の猫も鳴いた。';
    const start = (ex) =>
      ex.tokens
        .slice(0, ex.targetOffset)
        .map((token) => token.s)
        .join('').length;
    const takenContext = vm.runInNewContext(
      `${corridorDeclarations('modules/word-entry.mjs', ['takenContext', 'roomTakenContext'])}\ntakenContext`,
      {
        roomContextTokens,
        lookup: () => ({ r: 'ねこ' }),
        D: { dict: {}, passages: [] },
        tx: (ja) => ja,
      },
    );
    // the second 猫, which a search for the word would miss, and a word at the very start, whose place is 0
    for (const offset of [sentence.lastIndexOf('猫'), 0]) {
      const env = realOpenerEnv();
      const open = env.createRoomWordOpener({
        D: env.D,
        S: env.S,
        kataToHira: hiraOnly,
        ensureRows: async () => [],
        rowsForForm: env.rowsForForm,
        rowsReadAs: env.rowsReadAs,
        go: (node) => env.S.stack.push(node),
      });
      const word = { term: '猫', reading: 'ねこ', surface: '猫', sentence, offset };
      await open(
        word,
        () => true,
        () => {},
      );
      const [page] = env.S.stack;
      expect([page.contextOffset, start(env.roomWordExample(page))]).toEqual([offset, offset]);
      const row = saveRow(page);
      expect(row.contextOffset).toBe(offset);
      env.S.taken = [row];
      const later = { t: 'word', id: row.id, seq: row.entrySeq, reading: row.cueReading };
      expect(env.roomWordExample(later)).toBeNull();
      expect(start(env.roomWordExample({ ...later, roomWord: true }))).toBe(offset);
      expect(start(takenContext(row))).toBe(offset);
    }
  });

  const savedRefresh = (view) => {
    const calls = { render: 0, renderLayer: 0, controls: 0 };
    const code = [
      corridorDeclarations('corridor.js', ['refreshSavedPage']),
      'refreshSavedPage',
    ].join('\n');
    const fn = vm.runInNewContext(code, {
      S: { view, stack: [{ t: 'word', id: '博士号' }] },
      refreshWordSaveControls: () => (calls.controls += 1),
      renderLayer: () => (calls.renderLayer += 1),
      render: () => (calls.render += 1),
      layerPathFor: () => null,
      ladderPages: new Set(),
      nodeTitle: (n) => n.id,
    });
    fn({ t: 'word', id: '博士号' }, '博士号');
    return calls;
  };

  it('Save on a room or deck-player page redraws only the layer, never the room behind it', () => {
    for (const view of ['study-room', 'deckplay']) {
      expect(savedRefresh(view)).toEqual({ render: 0, renderLayer: 1, controls: 1 });
    }
    expect(savedRefresh('tray').render).toBe(1);
  });

  const layerLaw = (view, stackLen) => {
    const covered = [];
    const code = [
      corridorDeclarations('corridor.js', ['layerHidden', 'applyLayerLaw']),
      'applyLayerLaw',
    ].join('\n');
    const fn = vm.runInNewContext(code, {
      S: { view, stack: Array.from({ length: stackLen }), strokes: null },
      sharedDeckMount: { mount: { coverRoom: (on) => covered.push(on) } },
    });
    fn({ querySelector: () => null, children: [] });
    return covered;
  };

  it('applyLayerLaw covers the room while a page is up and uncovers it after, in room and deck frame', () => {
    for (const view of ['study-room', 'deckplay']) {
      expect(layerLaw(view, 1)).toEqual([true]);
      expect(layerLaw(view, 0)).toEqual([false]);
    }
    expect(layerLaw('tray', 1)).toEqual([]);
  });

  it('roomWordExample draws the card sentence with the target word marked, or null without it', () => {
    const code = [
      corridorDeclarations('modules/word-entry.mjs', [
        'segmenter',
        'segments',
        'roomContextTokens',
        'roomWordExample',
      ]),
      'roomWordExample',
    ].join('\n');
    const fn = vm.runInNewContext(code, {
      Intl,
      lookup: () => ({ r: 'はくしごう' }),
      D: { dict: { 博士号: { p: 'noun' } } },
      tx: (ja) => ja,
    });
    const ex = fn({
      id: '博士号',
      roomWord: true,
      contextSentence: '彼は博士号を取った。',
      contextSurface: '博士号',
    });
    expect(ex).not.toBe(null);
    expect(ex.own).toBe(true);
    expect(ex.tokens.map((t) => t.s).join('')).toBe('彼は博士号を取った。');
    expect(ex.tokens[ex.targetOffset].b).toBe('博士号');
    expect(fn({ id: '博士号', roomWord: true })).toBe(null);
  });

  it('Unknown on the page opened from the room asks for a card, as it did in the small box; no other page does', () => {
    const wants = vm.runInNewContext(
      `${corridorDeclarations('modules/word-entry.mjs', ['roomWordWantsCard'])}\nroomWordWantsCard`,
    );
    const room = { t: 'word', id: '博士号', roomWord: true };
    expect(wants(room, { kind: 'unknown', targetTaskKey: null })).toBe(true);
    expect(wants(room, { kind: 'unknown', targetTaskKey: 'deck-card' })).toBe(true);
    expect(wants(room, { kind: 'unsure', targetTaskKey: null })).toBe(true);
    // a word a deck already holds has its card, and a word he knows needs none
    expect(wants(room, { kind: 'unsure', targetTaskKey: 'deck-card' })).toBe(false);
    expect(wants(room, { kind: 'known', targetTaskKey: null })).toBe(false);
    // the same word opened anywhere else only keeps the mark
    expect(wants({ t: 'word', id: '博士号' }, { kind: 'unknown', targetTaskKey: null })).toBe(
      false,
    );
  });

  it('corridor.js hands roomWordDoor to the shared mount, for both the room and a deck frame', () => {
    const mount = read('decks/player/shared-mount.mjs');
    expect(read('corridor.js')).toContain('mount.takeWordDoor(roomWordDoor);');
    expect(mount).toContain('export function takeWordDoor(door)');
    expect(mount).toContain('pinnedStudy,words=roomWordDoor}={}');
    expect(mount).toContain('cards=roomCards,words=roomWordDoor,voiceOnReveal');
  });

  it('loading the shared mount never pulls in corridor.js, which would start the whole app', () => {
    const from = new Map([['decks/player/shared-mount.mjs', null]]);
    for (const path of from.keys()) {
      for (const [, next] of read(path).matchAll(
        /^\s*(?:import|export)\b[^'"`;]*?\bfrom\s*['"](\.[^'"]+)['"]|^\s*import\s*['"](\.[^'"]+)['"]/gmu,
      )) {
        const file = new URL(next, `file:///${path}`).pathname.slice(1);
        if (!from.has(file)) from.set(file, path);
      }
    }
    const chain = [];
    for (let path = 'corridor.js'; path && from.has(path); path = from.get(path))
      chain.unshift(path);
    expect(from.size, 'the walk read the study engine behind the mount').toBeGreaterThan(20);
    expect(chain.join(' -> ')).toBe('');
  });
});

/** Real engine box DOM on a small spec-shaped DOM: renderVocabularyEntry + app.mjs fold/chunk markup (app.mjs:3376, 3813-3820). */
function simpleSelector(sel) {
  const parts = { tag: null, id: null, classes: [], attrs: [] };
  let rest = sel.trim();
  rest = rest.replace(
    /\[([^\]=]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g,
    (_, name, v1, v2, v3) => {
      parts.attrs.push({ name: name.trim(), value: v1 ?? v2 ?? v3 ?? null });
      return '';
    },
  );
  const idMatch = rest.match(/#([A-Za-z0-9_-]+)/);
  if (idMatch) {
    parts.id = idMatch[1];
    rest = rest.replace(idMatch[0], '');
  }
  for (const m of rest.matchAll(/\.([A-Za-z0-9_-]+)/g)) parts.classes.push(m[1]);
  rest = rest.replace(/\.[A-Za-z0-9_-]+/g, '');
  if (rest.trim() && rest.trim() !== '*') parts.tag = rest.trim().toLowerCase();
  return parts;
}
function matchesSimple(el, s) {
  if (!el || el.nodeType !== 1) return false;
  if (s.tag && el.tagName.toLowerCase() !== s.tag) return false;
  if (s.id && el.getAttribute('id') !== s.id) return false;
  for (const cls of s.classes) if (!el.classList.contains(cls)) return false;
  for (const attr of s.attrs) {
    if (!el.hasAttribute(attr.name)) return false;
    if (attr.value !== null && el.getAttribute(attr.name) !== attr.value) return false;
  }
  return true;
}
function matchesSelector(el, selectorList, scopeRoot = null) {
  return String(selectorList)
    .split(',')
    .some((raw) => {
      const tokens = raw
        .replace(/:scope\s*>/g, ':scope > ')
        .replace(/\s*>\s*/g, ' > ')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      let idx = tokens.length - 1,
        cur = el;
      if (!matchesSimple(cur, simpleSelector(tokens[idx]))) return false;
      idx -= 1;
      while (idx >= 0) {
        if (tokens[idx] === '>') {
          idx -= 1;
          const parentSel = tokens[idx];
          cur = cur.parentNode;
          if (!cur) return false;
          if (
            parentSel === ':scope'
              ? cur !== scopeRoot
              : !matchesSimple(cur, simpleSelector(parentSel))
          )
            return false;
          idx -= 1;
        } else {
          const ancSel = tokens[idx];
          let p = cur.parentNode,
            found = null;
          while (p) {
            if (ancSel === ':scope' ? p === scopeRoot : matchesSimple(p, simpleSelector(ancSel))) {
              found = p;
              break;
            }
            p = p.parentNode;
          }
          if (!found) return false;
          cur = found;
          idx -= 1;
        }
      }
      return true;
    });
}
function connectedTo(doc, start) {
  for (let node = start; node; node = node.parentNode)
    if (node === doc.documentElement) return true;
  return false;
}
function inertInTree(node) {
  let cur = node;
  while (cur) {
    if (cur.inert || cur.hidden) return true;
    if (cur.parentNode) cur = cur.parentNode;
    else if (cur.ownerDocument?.defaultView?.frameElement)
      cur = cur.ownerDocument.defaultView.frameElement;
    else cur = null;
  }
  return false;
}
function makeDoc(parentWindow = null, frameElement = null) {
  const listeners = (self) => ({
    _listeners: [],
    addEventListener(type, fn, opts) {
      self._listeners.push({
        type,
        fn,
        capture: typeof opts === 'boolean' ? opts : !!opts?.capture,
      });
    },
    removeEventListener(type, fn) {
      self._listeners = self._listeners.filter((l) => !(l.type === type && l.fn === fn));
    },
    _fire(type, event, capture) {
      for (const l of [...self._listeners])
        if (l.type === type && l.capture === capture) {
          l.fn(event);
          if (event._stopped) break;
        }
    },
  });
  const win = Object.assign(new Object(), {
    document: null,
    parent: parentWindow || null,
    frameElement,
  });
  Object.assign(win, listeners(win));
  const doc = { defaultView: win, activeElement: null, hasFocus: () => doc._hasFocus !== false };
  Object.assign(doc, listeners(doc));
  win.document = doc;
  if (!win.parent) win.parent = win;

  class TextNode {
    constructor(text) {
      this.nodeType = 3;
      this.data = String(text);
      this.ownerDocument = doc;
      this.parentNode = null;
      this.childNodes = [];
    }
    get textContent() {
      return this.data;
    }
    set textContent(v) {
      this.data = String(v);
    }
    cloneNode() {
      return new TextNode(this.data);
    }
    remove() {
      this.parentNode?.removeChild(this);
    }
  }
  class El {
    constructor(tag) {
      this.nodeType = 1;
      this.tagName = String(tag).toUpperCase();
      this.ownerDocument = doc;
      this.parentNode = null;
      this.childNodes = [];
      this._attrs = new Map();
      this.style = {};
      this.inert = false;
      this.hidden = false;
      Object.assign(this, listeners(this));
    }
    get children() {
      return this.childNodes.filter((c) => c.nodeType === 1);
    }
    get firstElementChild() {
      return this.children[0] || null;
    }
    get className() {
      return this.getAttribute('class') || '';
    }
    set className(v) {
      this.setAttribute('class', v);
    }
    get classList() {
      return {
        contains: (c) => this.className.split(/\s+/).includes(c),
        add: (...cs) => {
          this.className = [
            ...new Set([...this.className.split(/\s+/).filter(Boolean), ...cs]),
          ].join(' ');
        },
      };
    }
    get isConnected() {
      return connectedTo(doc, this);
    }
    get textContent() {
      return this.childNodes.map((c) => c.textContent).join('');
    }
    set textContent(v) {
      this.replaceChildren();
      if (v !== '' && v != null) this.append(String(v));
    }
    setAttribute(name, value) {
      this._attrs.set(name, String(value));
      if (name === 'inert') this.inert = true;
    }
    getAttribute(name) {
      return this._attrs.has(name) ? this._attrs.get(name) : null;
    }
    hasAttribute(name) {
      return this._attrs.has(name);
    }
    removeAttribute(name) {
      this._attrs.delete(name);
      if (name === 'inert') this.inert = false;
    }
    append(...items) {
      for (const item of items.flat(Infinity)) {
        if (item == null || item === false) continue;
        const node = typeof item === 'object' ? item : new TextNode(String(item));
        node.parentNode?.removeChild(node);
        node.parentNode = this;
        this.childNodes.push(node);
      }
    }
    replaceChildren(...items) {
      for (const c of this.childNodes) c.parentNode = null;
      this.childNodes = [];
      this.append(...items);
    }
    removeChild(node) {
      const i = this.childNodes.indexOf(node);
      if (i >= 0) {
        this.childNodes.splice(i, 1);
        node.parentNode = null;
      }
      return node;
    }
    remove() {
      this.parentNode?.removeChild(this);
    }
    cloneNode(deep = false) {
      const copy = new El(this.tagName.toLowerCase());
      for (const [k, v] of this._attrs) copy.setAttribute(k, v);
      copy.inert = this.inert;
      copy.hidden = this.hidden;
      if (deep) for (const c of this.childNodes) copy.append(c.cloneNode(true));
      return copy;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children) {
          if (matchesSelector(c, sel, this)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
    getClientRects() {
      return [{}];
    }
    focus() {
      if (inertInTree(this)) return false;
      this.ownerDocument.activeElement = this;
      return true;
    }
    click() {
      this.dispatchEvent(makeDomEvent('click', { bubbles: true }));
    }
    dispatchEvent(event) {
      event.target = this;
      const chain = [this];
      for (let node = this.parentNode; node; node = node.parentNode) chain.push(node);
      chain.push(doc, win);
      for (let i = chain.length - 1; i >= 0; i -= 1) {
        if (event._stopped) return !event.defaultPrevented;
        chain[i]._fire(event.type, event, true);
      }
      for (let i = 0; i < chain.length; i += 1) {
        if (event._stopped) break;
        if (i === 0 || event.bubbles || chain[i] === this) chain[i]._fire(event.type, event, false);
      }
      return !event.defaultPrevented;
    }
  }
  doc.documentElement = new El('html');
  doc.body = new El('body');
  doc.documentElement.append(doc.body);
  doc.activeElement = doc.body;
  doc.createElement = (tag) => new El(tag);
  doc.createTextNode = (text) => new TextNode(text);
  doc.querySelectorAll = (sel) => doc.documentElement.querySelectorAll(sel);
  doc.querySelector = (sel) => doc.documentElement.querySelector(sel);
  doc.getElementById = (id) => doc.querySelector(`#${id}`);
  return { doc, win, El };
}
function makeDomEvent(type, init = {}) {
  return {
    type,
    bubbles: !!init.bubbles,
    key: init.key || '',
    code: init.code || '',
    repeat: !!init.repeat,
    defaultPrevented: false,
    _stopped: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {
      this._stopped = true;
    },
    stopImmediatePropagation() {
      this._stopped = true;
    },
  };
}

const engineBoxDict = { segments: () => null };
function realEngineBox(doc, { surface, term, reading, parts = null, lexical = null }) {
  const h = (tag, attrs, ...kids) => createNode(doc, tag, attrs, ...kids);
  const fold = (label, ...contents) =>
    h('details', { class: 'fold' }, h('summary', {}, label), ...contents);
  const entry = { term, reading, meaning: 'meaning', source: 'JMdict' };
  const mainEntry = renderVocabularyEntry(doc, entry, {
    dictionary: engineBoxDict,
    hideUnavailable: true,
  });
  const kids = [
    h('button', { class: 'popover-close' }, '閉じる'),
    lexical
      ? h(
          'div',
          {},
          mainEntry,
          h(
            'p',
            { class: 'reading', 'data-lexical-reading': '' },
            '辞書の見出しの読み：',
            h('span', { 'data-vocabulary-source': '' }, lexical),
          ),
        )
      : mainEntry,
    surface && surface !== term
      ? h(
          'p',
          { class: 'surface-form' },
          h('span', {}, '本文のタップ'),
          '：',
          h('span', { 'data-vocabulary-source': '' }, surface),
        )
      : null,
    parts
      ? h(
          'div',
          { class: 'lookup-parts', 'data-lookup-chunk': '' },
          h('h3', {}, '組み立て'),
          ...parts.map((part) =>
            fold(
              h(
                'span',
                { 'data-vocabulary-source': '' },
                `${part.surface} → ${part.lemma || part.surface}`,
              ),
              renderVocabularyEntry(
                doc,
                {
                  term: part.lemma || part.surface,
                  reading: part.reading,
                  meaning: part.gloss,
                  source: 'JMdict',
                },
                { dictionary: engineBoxDict, hideUnavailable: true },
              ),
            ),
          ),
        )
      : null,
  ];
  const box = h('aside', { class: 'word-popover', role: 'dialog' }, ...kids);
  return box;
}
function passageFromTokens(doc, pieces) {
  const h = (tag, attrs, ...kids) => createNode(doc, tag, attrs, ...kids);
  const p = h('p', { class: 'passage', 'data-passage': 'passage' });
  for (const piece of pieces) {
    if (piece.word) {
      const btn = h(
        'button',
        { type: 'button', class: `word${piece.target ? ' target' : ''}`, 'data-word': piece.word },
        piece.base,
      );
      if (piece.kana)
        btn.append(
          h('ruby', {}, '', h('rt', {}, h('span', { class: 'ruby-reading' }, piece.kana))),
        );
      // ruby must wrap base text, not trail it: build exact ruby shape
      if (piece.kana)
        btn.replaceChildren(
          h('ruby', {}, piece.base, h('rt', {}, h('span', { class: 'ruby-reading' }, piece.kana))),
        );
      p.append(btn);
    } else p.append(piece.text);
  }
  return p;
}

const realDict = JSON.parse(
  readFileSync(new URL('data/share_alike/dict.json', CORRIDOR), 'utf8'),
).words;
const realIndex = JSON.parse(
  readFileSync(new URL('data/share_alike/dict-v2/index.json', CORRIDOR), 'utf8'),
).entries;
const hiraOnly = (s) =>
  String(s || '').replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

function realOpenerEnv() {
  const D = {
    dict: realDict,
    words: {},
    passages: [],
    dictionaryIndex: realIndex,
    dictionaryByForm: new Map(),
    dictionaryCompleteForms: new Set(),
  };
  const S = {
    view: 'study-room',
    stack: [],
    taken: [],
    deepWords: {},
    srs: {},
    suspended: {},
    lists: {},
    lang: 'bi',
  };
  const rowsForForm = (form) => {
    const rows = realIndex.filter(
      (r) => r[1] === form || r[4]?.includes(form) || r[5]?.includes(form),
    );
    rows.sort(
      (a, b) => Number(b[1] === form) - Number(a[1] === form) || Number(a[0]) - Number(b[0]),
    );
    return rows;
  };
  const rowsReadAs = (form, reading) =>
    rowsForForm(form).filter((row) => row[5].some((kana) => hiraOnly(kana) === hiraOnly(reading)));
  const code = [
    READING_KEY,
    corridorDeclarations('modules/word-entry.mjs', [
      'segmenter',
      'segments',
      'roomContextTokens',
      'roomContextSpread',
      'createRoomWordOpener',
      'roomWordExample',
    ]),
    '({ createRoomWordOpener, roomContextTokens, roomContextSpread, roomWordExample })',
  ].join('\n');
  const api = vm.runInNewContext(code, {
    Intl,
    D,
    S,
    kataToHira: hiraOnly,
    tx: (ja, en) => (S.lang === 'bi' ? en : ja),
    lookup: (id) => (D.dict[id] ? { r: D.dict[id].r } : null),
  });
  return { ...api, D, S, rowsForForm, rowsReadAs };
}

describe('round three · real engine boxes open the word and come back whole', () => {
  it('helper phrases from real renderVocabularyEntry chunk boxes ignore nested 出典と確認 summaries', async () => {
    const { doc } = makeDoc();
    const cases = [
      [
        '読んでいる',
        'よんでいる',
        [
          { surface: '読んで', lemma: '読む', reading: 'よんで', gloss: 'read' },
          { surface: 'いる', lemma: '居る', reading: 'いる', gloss: 'be' },
        ],
        '読む',
      ],
      [
        '緊張する',
        'きんちょうする',
        [
          { surface: '緊張', lemma: '緊張', reading: 'きんちょう', gloss: 'tension' },
          { surface: 'する', lemma: '為る', reading: 'する', gloss: 'do' },
        ],
        '緊張',
      ],
      [
        'あふれている',
        'あふれている',
        [
          { surface: 'あふれ', lemma: 'あふれる', reading: 'あふれ', gloss: 'overflow' },
          { surface: 'ている', lemma: '居る', reading: 'いる', gloss: 'be' },
        ],
        'あふれる',
      ],
    ];
    for (const [surface, reading, parts, term] of cases) {
      const box = realEngineBox(doc, { surface, term: surface, reading, parts });
      const word = wordInBox(box);
      expect(word.term).toBe(term);
    }
  });

  it('bent part readings open the matching lemma row (待ち望んでいた -> 待ち望む まちのぞむ), and ひらいて picks ひらく never あく', async () => {
    const { createRoomWordOpener, rowsForForm, rowsReadAs, D, S } = realOpenerEnv();
    const mkOpen = () =>
      createRoomWordOpener({
        D,
        S: { view: 'study-room', stack: S.stack },
        kataToHira: hiraOnly,
        ensureRows: async () => [],
        rowsForForm,
        rowsReadAs,
        go: (node) => S.stack.push(node),
      });
    const open1 = mkOpen();
    expect(
      await open1(
        {
          term: '待ち望む',
          reading: 'まちのぞん',
          surface: '待ち望んでいた',
          sentence: 'ずっと待ち望んでいた知らせが届いた。',
          offset: 3,
        },
        () => true,
        () => {},
      ),
    ).toBe(true);
    expect(S.stack[0]).toMatchObject({ id: '待ち望む', reading: 'まちのぞむ' });
    S.stack.length = 0;

    const open2 = mkOpen();
    expect(
      await open2(
        { term: '開く', reading: 'ひらいて' },
        () => true,
        () => {},
      ),
    ).toBe(true);
    expect(S.stack[0]).toMatchObject({ id: '開く', reading: 'ひらく', seq: '1202440' });
    S.stack.length = 0;

    // the other reading's form あいて opens あく, never ひらく
    const open3 = mkOpen();
    expect(
      await open3(
        { term: '開く', reading: 'あいて' },
        () => true,
        () => {},
      ),
    ).toBe(true);
    expect(S.stack[0]).toMatchObject({ id: '開く', reading: 'あく' });
    expect(S.stack[0].reading).not.toBe('ひらく');
    S.stack.length = 0;
  });

  it('boxContext takes the touched word place in the passage without ruby, so 本 never marks 本当', () => {
    const { doc } = makeDoc();
    const p = passageFromTokens(doc, [
      { word: '本当', base: '本当', kana: 'ほんとう' },
      { text: 'に' },
      { word: '本', base: '本', kana: 'ほん', target: true },
      { text: 'を' },
      { word: '読', base: '読', kana: 'よ' },
      { text: 'んだ。' },
    ]);
    const root = doc.createElement('section');
    root.setAttribute('class', 'study');
    root.append(p);
    doc.body.append(root);
    const box = realEngineBox(doc, { surface: '本', term: '本', reading: 'ほん' });
    const ctx = boxContext(box, root, '本');
    expect(ctx).toMatchObject({ surface: '本', sentence: '本当に本を読んだ。', offset: 3 });

    const { roomContextTokens } = realOpenerEnv();
    const withOffset = roomContextTokens(ctx.sentence, {
      term: '本',
      surface: ctx.surface,
      reading: 'ほん',
      offset: ctx.offset,
    });
    const noOffset = roomContextTokens(ctx.sentence, {
      term: '本',
      surface: '本',
      reading: 'ほん',
    });
    for (const built of [withOffset, noOffset]) {
      expect(
        built.tokens
          .slice(0, built.targetOffset)
          .map((t) => t.s)
          .join(''),
      ).toBe('本当に');
      expect(built.tokens[built.targetOffset].s).toBe('本');
    }
  });

  it('h2-only "not in dictionary" box for の still opens Bunki\'s own row for の', async () => {
    const { doc } = makeDoc();
    const h = (tag, attrs, ...kids) => createNode(doc, tag, attrs, ...kids);
    const box = h(
      'aside',
      { class: 'word-popover', role: 'dialog' },
      h('button', { class: 'popover-close' }, '閉じる'),
      h(
        'div',
        {},
        h('h2', { 'data-vocabulary-entry': '' }, 'の'),
        h('p', {}, 'この語は辞書に見つかりませんでした。'),
      ),
    );
    expect(wordInBox(box)).toEqual({ term: 'の', reading: '' });
    const { createRoomWordOpener, rowsForForm, rowsReadAs, D, S } = realOpenerEnv();
    S.stack.length = 0;
    const open = createRoomWordOpener({
      D,
      S: { view: 'study-room', stack: S.stack },
      kataToHira: hiraOnly,
      ensureRows: async () => [],
      rowsForForm,
      rowsReadAs,
      go: (n) => S.stack.push(n),
    });
    expect(
      await open(
        { term: 'の', reading: '' },
        () => true,
        () => {},
      ),
    ).toBe(true);
    expect(S.stack[0].id).toBe('の');
  });

  it('part touched inside content-word chunk 案内文 opens that part (案内 or 文 in its reading), not 案内文', async () => {
    const { doc } = makeDoc();
    const parts = [
      { surface: '案内', lemma: '案内', reading: 'あんない', gloss: 'guidance' },
      { surface: '文', lemma: '文', reading: 'ぶん', gloss: 'sentence' },
    ];
    const { createRoomWordOpener, rowsForForm, rowsReadAs, D, S } = realOpenerEnv();
    const mkOpen = () =>
      createRoomWordOpener({
        D,
        S: { view: 'study-room', stack: S.stack },
        kataToHira: hiraOnly,
        ensureRows: async () => [],
        rowsForForm,
        rowsReadAs,
        go: (n) => S.stack.push(n),
      });
    S.stack.length = 0;
    const boxA = realEngineBox(doc, {
      surface: '案内',
      term: '案内文',
      reading: 'あんないぶん',
      parts,
    });
    expect(wordInBox(boxA)).toEqual({ term: '案内', reading: 'あんない' });
    expect(
      await mkOpen()(
        { ...wordInBox(boxA), surface: '案内' },
        () => true,
        () => {},
      ),
    ).toBe(true);
    expect(S.stack[0]).toMatchObject({ id: '案内', reading: 'あんない' });

    S.stack.length = 0;
    const boxB = realEngineBox(doc, {
      surface: '文',
      term: '案内文',
      reading: 'あんないぶん',
      parts,
    });
    expect(wordInBox(boxB)).toEqual({ term: '文', reading: 'ぶん' });
    expect(
      await mkOpen()(
        { ...wordInBox(boxB), surface: '文' },
        () => true,
        () => {},
      ),
    ).toBe(true);
    expect(S.stack[0]).toMatchObject({ id: '文', reading: 'ぶん', seq: '1505090' });
  });

  it('case 1b real shape without .surface-form still finds chunk surface in sentence', () => {
    const { doc } = makeDoc();
    const root = doc.createElement('section');
    root.setAttribute('class', 'study');
    const p = doc.createElement('p');
    p.setAttribute('class', 'passage');
    p.setAttribute('data-passage', 'passage');
    p.textContent = 'ずっと待ち望んでいた知らせが届いた。';
    root.append(p);
    const box = doc.createElement('aside');
    box.setAttribute('class', 'word-popover');
    const h1 = doc.createElement('h1');
    h1.textContent = '待ち望んでいた';
    box.append(h1);
    const ctx = boxContext(box, root, '待ち望む');
    const { roomContextTokens } = realOpenerEnv();
    expect(
      roomContextTokens(ctx.sentence, {
        term: '待ち望む',
        surface: ctx.surface,
        reading: 'まちのぞむ',
      }),
    ).not.toBe(null);
  });

  it('a key held on the page survives focus moving into the room until keyup; browser losing focus forgets it', () => {
    const parent = makeDoc(),
      frame = makeDoc(parent.win, null);
    const iframeEl = parent.doc.createElement('iframe');
    parent.doc.body.append(iframeEl);
    frame.win.frameElement = iframeEl;
    const btn = parent.doc.createElement('button');
    btn.setAttribute('id', 'sheet-back');
    const card = frame.doc.createElement('div');
    card.setAttribute('data-card', '');
    parent.doc.body.append(btn);
    frame.doc.body.append(card);

    ignoreHeldKeys(frame.win);
    btn.focus();
    btn.dispatchEvent(makeDomEvent('keydown', { key: '3', code: 'Digit3', bubbles: true }));
    // focus moves from page button into iframe: parent window sees capture blur on button and on window itself
    card.focus();
    const elementBlur = makeDomEvent('blur');
    btn.dispatchEvent(elementBlur);
    parent.win._fire('blur', makeDomEvent('blur'), true);
    parent.win._fire('blur', makeDomEvent('blur'), false);

    const rep = makeDomEvent('keydown', { key: '3', code: 'Digit3', repeat: true, bubbles: true });
    const nonRep = makeDomEvent('keydown', {
      key: '3',
      code: 'Digit3',
      repeat: false,
      bubbles: true,
    });
    card.dispatchEvent(rep);
    card.dispatchEvent(nonRep);
    expect([rep.defaultPrevented, nonRep.defaultPrevented]).toEqual([true, true]);

    // keyup releases it: the next fresh press counts
    parent.win._fire('keyup', makeDomEvent('keyup', { key: '3', code: 'Digit3' }), true);
    const fresh = makeDomEvent('keydown', { key: '3', code: 'Digit3', bubbles: true });
    card.dispatchEvent(fresh);
    expect(fresh.defaultPrevented).toBe(false);

    // the browser itself loses focus: the held key on the page is forgotten
    btn.focus();
    btn.dispatchEvent(makeDomEvent('keydown', { key: '2', code: 'Digit2', bubbles: true }));
    parent.doc.hasFocus = () => false;
    parent.win._fire('blur', makeDomEvent('blur'), true);
    const afterWindowLoss = makeDomEvent('keydown', { key: '2', code: 'Digit2', bubbles: true });
    card.dispatchEvent(afterWindowLoss);
    expect(afterWindowLoss.defaultPrevented).toBe(false);
  });
});

describe('round three · focus return and living deck behind the page', () => {
  function mountPair({ view }) {
    const parent = makeDoc();
    const app = parent.doc.createElement('div');
    app.setAttribute('id', 'app');
    const main = parent.doc.createElement('main');
    const host = parent.doc.createElement('section');
    host.setAttribute('id', 'srs-study-room');
    const deckSection = parent.doc.createElement('section');
    deckSection.setAttribute('data-shared-study', 'ready');
    const roomIframe = parent.doc.createElement('iframe'),
      deckIframe = parent.doc.createElement('iframe');
    host.append(roomIframe);
    deckSection.append(deckIframe);
    if (view === 'deckplay') main.append(deckSection);
    else parent.doc.body.append(host);
    app.append(main);
    parent.doc.body.append(app);
    const mkFrameDoc = (iframe) => {
      const fd = makeDoc(parent.win, iframe).doc;
      iframe.contentDocument = fd;
      const sec = fd.createElement('section');
      sec.setAttribute('class', 'study');
      const card = fd.createElement('div');
      card.setAttribute('data-card', '');
      sec.append(card);
      fd.body.append(sec);
      return { fd, card };
    };
    const roomF = mkFrameDoc(roomIframe),
      deckF = mkFrameDoc(deckIframe);
    const coverCode = [
      'let roomCovered = false, deckCovered = false;',
      corridorDeclarations('decks/player/shared-mount.mjs', [...PAGE_KEYS, 'coverRoom']),
      'coverRoom',
    ].join('\n');
    const coverRoom = vm.runInNewContext(coverCode, {
      document: parent.doc,
      ROOM_ID: 'srs-study-room',
      room: { frame: roomIframe },
      markRoomOpen: () => {},
    });
    const S = { view, stack: [], strokes: null };
    const applyLayerLaw = vm.runInNewContext(
      `${corridorDeclarations('corridor.js', ['layerHidden', 'applyLayerLaw'])}\napplyLayerLaw`,
      { S, sharedDeckMount: { mount: { coverRoom } } },
    );
    return {
      parent,
      app,
      main,
      host,
      roomIframe,
      coverRoom,
      S,
      applyLayerLaw,
      roomCard: roomF.card,
      deckCard: deckF.card,
    };
  }

  it('deckplay returns focus to the card only after <main> is no longer inert', () => {
    const t = mountPair({ view: 'deckplay' });
    let focusedWhileMainInert = null;
    const origFocus = t.deckCard.focus.bind(t.deckCard);
    t.deckCard.focus = (opts) => {
      focusedWhileMainInert = t.main.inert;
      return origFocus(opts);
    };
    const sheet = t.parent.doc.createElement('div');
    sheet.setAttribute('id', 'sheet');
    t.app.append(sheet);
    t.S.stack.push({ t: 'word', id: '支障', roomWord: true });
    t.applyLayerLaw(t.app);
    expect(t.main.inert).toBe(true);
    sheet.remove();
    t.S.stack.pop();
    t.applyLayerLaw(t.app);
    expect(focusedWhileMainInert).toBe(false);
    expect(t.main.inert).toBe(false);
    expect(t.deckCard.ownerDocument.activeElement).toBe(t.deckCard);
  });

  it('study-room returns focus to the card inside the room after coverRoom(false)', () => {
    const t = mountPair({ view: 'study-room' });
    const sheet = t.parent.doc.createElement('div');
    sheet.setAttribute('id', 'sheet');
    t.app.append(sheet);
    t.S.stack.push({ t: 'word', id: '支障', roomWord: true });
    t.applyLayerLaw(t.app);
    expect(t.host.inert).toBe(true);
    // showRoom runs during return and leaves host un-inerted before applyLayerLaw's coverRoom(false)
    t.host.inert = false;
    t.host.style.visibility = 'visible';
    t.S.stack.pop();
    sheet.remove();
    t.applyLayerLaw(t.app);
    expect(t.host.inert).toBe(false);
    expect(t.roomCard.ownerDocument.activeElement).toBe(t.roomCard);
  });

  it('roomStale from list Save, Move or Remove never rebuilds a living room or deck on close', () => {
    for (const view of ['deckplay', 'study-room', 'tray']) {
      const calls = { render: 0, layer: 0 };
      const S = {
        view,
        stack: [],
        taken: [],
        lists: { 復習ノート: [] },
        roomStale: true,
        strokes: null,
      };
      const code = corridorDeclarations('corridor.js', ['renderLayer']) + '\nrenderLayer';
      const renderLayer = vm.runInNewContext(code, {
        S,
        carryMountedWordGlyph: () => {},
        radicalVisits: { sync: () => {} },
        reviewExitUi: () => {},
        readerTicketSync: () => {},
        render: () => {
          calls.render += 1;
        },
        document: {
          getElementById: () => ({
            querySelectorAll: () => [],
            querySelector: () => null,
            children: [],
          }),
        },
        syncSheetActionVisit: () => {},
        closeSealStrip: () => {},
        foldReaderLayers: () => {},
        stopSentenceListening: () => {},
        removeMini: () => {},
        closeActivePracticeOnce: () => {},
        renderSheet: () => {},
        ladderPages: new Set(),
        adoptSaveMenuOwner: () => {},
        paintRoomScaleThread: () => {},
        syncChromeKeep: () => {},
        applyLayerLaw: () => {
          calls.layer += 1;
        },
        safelySyncStoreAlert: () => {},
        syncWalkSentinel: () => {},
        destroyKanjiSheetResources: () => {},
      });
      renderLayer();
      expect(calls.render).toBe(view === 'tray' ? 1 : 0);
      expect(S.roomStale).toBe(view === 'tray' ? true : false);
      if (view !== 'tray') expect(calls.layer).toBe(1);
    }
  });
});

describe('the saved sentence belongs to the card', () => {
  function saveSandbox(S, existingRow, { plan = { dedupe: true } } = {}) {
    const code = [
      READING_KEY,
      corridorDeclarations('corridor.js', ['captureStorePatch']),
      corridorDeclarations('modules/word-entry.mjs', [
        'roomContextSpread',
        'roomContextTokens',
        'segments',
        'segmenter',
        'roomWordExample',
      ]),
      '({ captureStorePatch, roomWordExample })',
    ].join('\n');
    return vm.runInNewContext(code, {
      S,
      D: { dict: realDict },
      NODE_KIND: { word: ['語', 'word'] },
      Intl,
      Number,
      Object,
      Set,
      wordCapturePlan: () => plan,
      promoteSavedItem: (rec, item, now) => ({
        taken: rec.taken.map((row) => (row === item ? { ...row, started: now } : row)),
      }),
      copyRecordWith: (obj, k, v) => ({ ...obj, [k]: v }),
      tx: (ja, en) => (S.lang === 'bi' ? en : ja),
      lookup: (id) => (realDict[id] ? { r: realDict[id].r } : null),
    });
  }

  it('an article keeps its own example when the word also has a saved study card', () => {
    const word = { t: 'word', id: '期待', seq: '1220570', reading: 'きたい' };
    const from = { passage: 'wikinews:1403', index: 4 };
    const article = { own: true, passage: from.passage, tokens: [{ s: '期待する。' }] };
    const row = {
      ...word,
      entrySeq: word.seq,
      cueReading: word.reading,
      contextSentence: '学校で期待が膨らむ。',
    };
    const { roomWordExample } = saveSandbox({ taken: [row] }, row);
    // Reloading a link to the word in the article uses the same node as a tap.
    const readerEntryNode = vm.runInNewContext(
      `${corridorDeclarations('modules/library.mjs', ['readerEntryNode'])}\nreaderEntryNode`,
      { readingToken: (token) => token, tokenReading: (token) => token.r },
    );
    const node = readerEntryNode({ b: word.id, seq: word.seq, r: word.reading }, from.index, {
      id: from.passage,
    });
    expect(node).toMatchObject({ ...word, from });
    const order = vm.runInNewContext(
      `${corridorDeclarations('modules/dictionary.mjs', ['exampleOrder'])}\nexampleOrder`,
      { ownSentenceExample: () => article, roomWordExample },
    );
    const bank = [{ en: 'One' }, { en: 'Two' }, { en: 'Three' }];
    expect(order(node, bank)).toEqual({
      first: [article, bank[0], bank[1]],
      more: [bank[2]],
      sensitive: [],
    });
    expect(roomWordExample({ ...row, roomWord: true, from })).toBeNull();
  });

  it('opening a word in the card sentence and going Back keeps the sentence on its original page', () => {
    const card = {
      t: 'word',
      id: '犬',
      reading: 'いぬ',
      roomWord: true,
      contextSentence: '庭に犬がいる。',
    };
    const other = { t: 'word', id: '庭', reading: 'にわ' };
    const S = { stack: [card], taken: [{ ...other, contextSentence: '庭が広い。' }] };
    const { roomWordExample } = saveSandbox(S, null);
    const current = () => roomWordExample(S.stack.at(-1));
    const first = current();
    expect(first.tokens.map((t) => t.s).join('')).toBe(card.contextSentence);
    S.stack.push(other);
    expect(current()).toBeNull();
    S.stack.pop();
    expect(current()).toEqual(first);
    delete card.roomWord;
    expect(current()).toBeNull();
  });

  it('search, Sky, lists and restored pages cannot borrow the saved sentence', () => {
    const row = {
      t: 'word',
      id: '博士号',
      entrySeq: '1474650',
      cueReading: 'はくしごう',
      contextSentence: '彼は博士号を取った。',
      contextSurface: '博士号',
      contextOffset: 2,
    };
    const S = { taken: [row], lang: 'bi' };
    const { roomWordExample } = saveSandbox(S, row, { plan: { dedupe: false } });
    const node = { t: 'word', id: '博士号', seq: '1474650', reading: 'はくしごう' };
    expect(roomWordExample(node)).toBeNull();
    const learningItemNode = vm.runInNewContext(
      `${corridorDeclarations('modules/study-host.mjs', ['learningItemNode'])}\nlearningItemNode`,
      { S: JSON.parse(JSON.stringify(S)), learningContextRef: () => null, roomContextSpread },
    );
    const restored = learningItemNode(node);
    expect(restored.contextSentence).toBe(row.contextSentence);
    expect(roomWordExample(restored)).toBeNull();
    expect(roomWordExample({ ...restored, roomWord: 'true' })).toBeNull();
    const ex = roomWordExample({ ...node, roomWord: true });
    expect(ex).not.toBe(null);
    expect(ex.tokens.map((t) => t.s).join('')).toBe('彼は博士号を取った。');
    expect(ex.tokens[ex.targetOffset].s).toBe('博士号');
  });

  it('one entry with two readings: a sentence saved with 上手 read かみて stands on no page read otherwise', () => {
    const saved = (cueReading, sentence, offset) => ({
      t: 'word',
      id: '上手',
      entrySeq: '1580400',
      cueReading,
      contextSentence: sentence,
      contextSurface: '上手',
      contextOffset: offset,
    });
    const S = { taken: [], lang: 'bi' };
    const { roomWordExample } = saveSandbox(S, null);
    const page = (row, node) => {
      S.taken = [row];
      const ex = roomWordExample({ t: 'word', id: '上手', roomWord: true, ...node });
      return ex && [ex.tokens.map((t) => t.s).join(''), ex.tokens[ex.targetOffset].r];
    };
    const stage = saved('かみて', '舞台の上手から出る。', 3);
    const above = saved('うわて', '彼のほうが一枚上手だった。', 7);
    const seq = '1580400';

    expect(page(stage, { seq, reading: 'うわて' })).toBe(null);
    expect(page(above, { seq, reading: 'かみて' })).toBe(null);
    // 上手 alone is the page read じょうず
    expect(page(stage, {})).toBe(null);
    expect(page(above, {})).toBe(null);
    expect(page(above, { seq: '1353320', reading: 'じょうず' })).toBe(null);

    expect(page(stage, { seq, reading: 'かみて' })).toEqual(['舞台の上手から出る。', 'かみて']);
    expect(page(above, { seq, reading: 'うわて' })).toEqual([
      '彼のほうが一枚上手だった。',
      'うわて',
    ]);
    // a door that names the reading but not the entry
    expect(page(above, { reading: 'うわて' })?.[0]).toBe('彼のほうが一枚上手だった。');
  });

  it('the same entry keeps its sentence when the reading is equal in other kana, or nobody recorded one', () => {
    const S = { taken: [], lang: 'bi' };
    const { roomWordExample } = saveSandbox(S, null);
    const page = (row, node) => {
      S.taken = [{ t: 'word', ...row }];
      const ex = roomWordExample({ t: 'word', id: row.id, roomWord: true, ...node });
      return ex?.tokens.map((t) => t.s).join('') ?? null;
    };
    const coffee = {
      id: 'コーヒー',
      entrySeq: '1049180',
      cueReading: 'コーヒー',
      contextSentence: '朝はコーヒーを飲む。',
      contextSurface: 'コーヒー',
    };
    for (const reading of ['コーヒー', 'こーひー', 'こおひい'])
      expect(page(coffee, { seq: 1049180, reading }), reading).toBe('朝はコーヒーを飲む。');

    const unread = {
      id: '辞書にない語',
      entrySeq: '9999999',
      contextSentence: 'これは辞書にない語だ。',
      contextSurface: '辞書にない語',
    };
    expect(page(unread, { seq: '9999999' })).toBe('これは辞書にない語だ。');
    expect(page(unread, { seq: '9999999', reading: 'じしょにないご' })).toBe(
      'これは辞書にない語だ。',
    );
  });

  it('never adds a sentence to a word already saved (the Save button cannot ask for it)', () => {
    const earlier = { t: 'word', id: '支障', ts: 1690000000000, contextSurface: '' };
    const S = { taken: [earlier], lang: 'bi' };
    const node = {
      t: 'word',
      id: '支障',
      reading: 'ししょう',
      contextSentence: '計画に支障が出た。',
      contextSurface: '支障',
    };
    const promoted = saveSandbox(S, earlier, {
      plan: { dedupe: true },
      start: true,
    }).captureStorePatch(
      { taken: [earlier], deepWords: {}, srs: {}, suspended: {} },
      node,
      '支障',
      1700000000000,
      null,
      { start: true },
    );
    expect(promoted.taken[0].contextSentence).toBeUndefined();
    expect(promoted.taken[0].ts).toBe(1690000000000);
    const kept = saveSandbox(S, earlier, { plan: { dedupe: true } }).captureStorePatch(
      { taken: [earlier], deepWords: {}, srs: {}, suspended: {} },
      node,
      '支障',
      1700000000000,
      null,
      { start: false },
    );
    expect(kept).toEqual({});
  });
});

describe('round four · touched word opens only the reading the card means', () => {
  it('cold homograph 角 (かど) never opens かく: waits for rows, and keeps the box offline', async () => {
    const { rowsForForm, rowsReadAs } = realOpenerEnv();
    const loaded = new Set(),
      goes = [];
    const openOnline = createRoomWordOpener({
      D: { dict: realDict },
      S: { view: 'study-room', stack: [] },
      kataToHira: hira,
      ensureRows: async (f) => {
        loaded.add(f);
      },
      rowsForForm: (f) => (loaded.has(f) ? rowsForForm(f) : []),
      rowsReadAs: (f, r) => (loaded.has(f) ? rowsReadAs(f, r) : []),
      go: (n) => goes.push(n),
    });
    expect(await openOnline({ term: '角', reading: 'かど' }, () => true)).toBe(true);
    expect(goes[0].reading).toBe('かど');
    expect(goes[0].reading).not.toBe('かく');

    const goesOff = [];
    const openOffline = createRoomWordOpener({
      D: { dict: realDict },
      S: { view: 'study-room', stack: [] },
      kataToHira: hira,
      ensureRows: async () => {
        throw new TypeError('Failed to fetch');
      },
      rowsForForm: () => [],
      rowsReadAs: () => [],
      go: (n) => goesOff.push(n),
    });
    expect(await openOffline({ term: '角', reading: 'かど' }, () => true)).toBe(false);
    expect(await openOffline({ term: '日本', reading: 'にっぽん' }, () => true)).toBe(false);
    expect(goesOff).toHaveLength(0);
  });

  it('asks formHeadword (dictionaryFormHeadword rule) for a bent form and never guesses きたる for 来た', async () => {
    const { rowsForForm, rowsReadAs } = realOpenerEnv();
    const asked = [],
      goes = [];
    const open = createRoomWordOpener({
      D: { dict: realDict },
      S: { view: 'study-room', stack: [] },
      kataToHira: hira,
      ensureRows: async () => {},
      rowsForForm,
      rowsReadAs,
      formHeadword: async (surface, lemma, reading) => {
        asked.push([surface, lemma, reading]);
        return { head: '来る', r: 'くる' };
      },
      go: (n) => goes.push(n),
    });
    expect(
      await open(
        { term: '来る', reading: 'きた', surface: '来た', formSurface: '来た' },
        () => true,
      ),
    ).toBe(true);
    expect(asked).toEqual([['来た', '来る', 'きた']]);
    expect(goes[0]).toMatchObject({ id: '来る', reading: 'くる' });
    expect(goes[0].reading).not.toBe('きたる');
  });

  it('openInBunki remembers the pressed word button: third 辛い marks offset 20, and formSurface rides along', async () => {
    const { doc } = makeDoc();
    const p = passageFromTokens(doc, [
      { text: 'この' },
      { word: '辛い', base: '辛い', kana: 'からい' },
      { text: '料理は' },
      { word: '辛い', base: '辛い', kana: 'からい' },
      { text: 'が、独り暮らしはもっと' },
      { word: '辛い', base: '辛い', kana: 'つらい' },
      { text: '。' },
    ]);
    const section = doc.createElement('section');
    section.setAttribute('class', 'study');
    section.append(p);
    doc.body.append(section);
    const btns = [...p.querySelectorAll('[data-word]')].filter(
      (b) => b.getAttribute('data-word') === '辛い',
    );
    const box = realEngineBox(doc, { surface: '辛い', term: '辛い', reading: 'つらい' });
    box.ownerDocument = doc;
    let changed,
      current = null;
    const opened = [];
    const origMO = globalThis.MutationObserver;
    globalThis.MutationObserver = class {
      constructor(fn) {
        changed = fn;
      }
      observe() {}
    };
    try {
      openInBunki({
        root: section,
        open: (w) => {
          opened.push(w);
          return Promise.resolve(false);
        },
      });
      section.addEventListener = section.addEventListener || (() => {});
      // makeDoc El records listeners and fires them with _fire
      section._fire('click', { target: { closest: () => btns[2] } }, true);
      current = box;
      const q = section.querySelector.bind(section);
      section.querySelector = (sel) => (sel === 'aside.word-popover' ? current : q(sel));
      changed();
      await new Promise((r) => setTimeout(r, 5));
      expect(opened).toHaveLength(1);
      expect(opened[0].offset).toBe(20);
      expect(opened[0].sentence.slice(opened[0].offset, opened[0].offset + 2)).toBe('辛い');
      expect(opened[0].sentence).toBe('この辛い料理は辛いが、独り暮らしはもっと辛い。');
    } finally {
      globalThis.MutationObserver = origMO;
    }
  });

  it('helper いた touched in 待ち望んでいた marks 待ち望ん, not the helper', () => {
    const { doc } = makeDoc();
    const root = doc.createElement('section');
    root.setAttribute('class', 'study');
    root.append(
      passageFromTokens(doc, [
        { text: 'ずっと' },
        { word: '待ち望ん', base: '待ち望ん', kana: 'まちのぞん' },
        { text: 'で' },
        { word: 'いた', base: 'いた' },
        { text: '知らせが届いた。' },
      ]),
    );
    doc.body.append(root);
    const box = realEngineBox(doc, {
      surface: 'いた',
      term: '待ち望んでいた',
      reading: 'まちのぞんでいた',
      parts: [
        { surface: '待ち望ん', lemma: '待ち望む', reading: 'まちのぞん', gloss: 'hope' },
        { surface: 'いた', lemma: '居る', reading: 'いた', gloss: 'be' },
      ],
    });
    const ctx = boxContext(box, root, '待ち望む');
    expect(ctx.surface).toBe('待ち望ん');
    expect(ctx.sentence.slice(ctx.offset, ctx.offset + ctx.surface.length)).toBe('待ち望ん');
  });

  it('a helper pressed in the second 空いている marks the second 空い, in the first the first', () => {
    const { doc } = makeDoc();
    const root = doc.createElement('section');
    root.setAttribute('class', 'study');
    const open = { word: '空い', base: '空い', kana: 'あい' };
    root.append(
      passageFromTokens(doc, [
        { text: '窓が' },
        open,
        { word: 'て', base: 'て' },
        { word: 'いる', base: 'いる' },
        { text: '。席も' },
        open,
        { word: 'て', base: 'て' },
        { word: 'いる', base: 'いる' },
        { text: '。' },
      ]),
    );
    doc.body.append(root);
    const sentence = '窓が空いている。席も空いている。';
    const words = root.querySelectorAll('[data-word]');
    const boxOf = (surface) =>
      realEngineBox(doc, {
        surface,
        term: '空いている',
        reading: 'あいている',
        parts: [
          { surface: '空い', lemma: '空く', reading: 'あく', gloss: 'be empty' },
          { surface: 'いる', lemma: '居る', reading: 'いる', gloss: 'be' },
        ],
      });
    const at = (n) => boxContext(boxOf(words[n].getAttribute('data-word')), root, '空く', words[n]);
    expect([0, 1, 2].map((n) => at(n).offset)).toEqual([2, 2, 2]);
    expect([3, 4, 5].map((n) => at(n).offset)).toEqual([10, 10, 10]);
    expect(at(5)).toEqual({ surface: '空い', sentence, offset: 10 });
    // して|しまった holds a second し, and here the stem is no button of its own (続|い)
    const cut = doc.createElement('section');
    cut.setAttribute('class', 'study');
    const pieces = (...list) => list.map((word) => ({ word, base: word }));
    cut.append(
      passageFromTokens(doc, [
        ...pieces('続い', 'て', 'しまっ', 'た'),
        { text: '。' },
        ...pieces('続', 'い', 'て', 'しまっ', 'た'),
      ]),
    );
    doc.body.append(cut);
    const cutWords = cut.querySelectorAll('[data-word]');
    const places = [...cutWords].map(
      (word) =>
        boxContext(
          realEngineBox(doc, {
            surface: word.getAttribute('data-word'),
            term: '続いてしまった',
            reading: 'つづいてしまった',
            parts: [
              { surface: '続い', lemma: '続く', reading: 'つづく', gloss: 'go on' },
              { surface: 'しまっ', lemma: '仕舞う', reading: 'しまう', gloss: 'finish' },
            ],
          }),
          cut,
          '続く',
          word,
        ).offset,
    );
    expect(places).toEqual([0, 0, 0, 0, 8, 8, 8, 8, 8]);
    // nobody knows which one was pressed: the first, as before
    expect(boxContext(boxOf('いる'), root, '空く')).toEqual({
      surface: '空い',
      sentence,
      offset: 2,
    });
  });

  it('roomWordExample never puts a じょうず sentence on うわて, nor a saved offset on a new sentence', () => {
    const row = {
      t: 'word',
      id: '上手',
      cueReading: 'じょうず',
      contextSentence: '日本語がとても上手ですね。',
      contextSurface: '上手',
      contextOffset: 7,
    };
    const S = { taken: [row], lang: 'bi' };
    const code = [
      READING_KEY,
      corridorDeclarations('modules/word-entry.mjs', [
        'segmenter',
        'segments',
        'roomContextTokens',
        'roomWordExample',
      ]),
      'roomWordExample',
    ].join('\n');
    const roomWordExample = vm.runInNewContext(code, {
      S,
      D: { dict: realDict },
      Intl,
      lookup: (id) => (realDict[id] ? { r: realDict[id].r } : null),
      tx: (ja, en) => en,
    });
    const page = { t: 'word', id: '上手', roomWord: true, seq: '1580400', reading: 'うわて' };
    expect(roomWordExample(page)).toBeNull();
    const ex = roomWordExample({
      ...page,
      contextSentence: '上手の相手でも上手に勝つ。',
      contextSurface: '上手',
    });
    const charAt = ex.tokens
      .slice(0, ex.targetOffset)
      .map((t) => t.s)
      .join('').length;
    expect(charAt).toBe(0);
  });

  it('coverRoom memory is reset by closeRoom and hideRoom', () => {
    const code = [
      'let roomCovered = false, deckCovered = false, toolsCarried = false;',
      corridorDeclarations('decks/player/shared-mount.mjs', [
        ...PAGE_KEYS,
        'coverRoom',
        'closeRoom',
        'hideRoom',
      ]),
      '({ coverRoom, closeRoom, hideRoom, covered: () => roomCovered })',
    ].join('\n');
    const host = { hidden: false, style: {}, inert: false, remove() {} };
    const fn = vm.runInNewContext(code, {
      ROOM_ID: 'srs-study-room',
      document: { getElementById: () => host, querySelector: () => null },
      markRoomOpen: () => {},
      room: null,
    });
    fn.coverRoom(true);
    expect(fn.covered()).toBe(true);
    fn.closeRoom();
    expect(fn.covered()).toBe(false);
    fn.coverRoom(true);
    fn.hideRoom();
    expect(fn.covered()).toBe(false);
  });

  it('a covered card that takes the keyboard gives it back to the page, and keeps it once it stands again', () => {
    const code = [
      'let roomCovered = false, deckCovered = false;',
      corridorDeclarations('decks/player/shared-mount.mjs', [...PAGE_KEYS, 'coverRoom']),
      '({ coverRoom })',
    ].join('\n');
    const heard = { focus: new Set(), keydown: new Set() };
    const frame = { contentWindow: { addEventListener: (type, fn) => heard[type].add(fn) } };
    const host = { hidden: false, style: {}, inert: false, querySelector: () => null };
    const control = () => {
      const self = { closest: () => sheet, focus: () => (doc.activeElement = self) };
      return self;
    };
    const [back, field] = [control(), control()];
    const pageHeard = [];
    const sheet = {
      contains: (n) => n === back || n === field,
      querySelector: () => back,
      dispatchEvent: (event) => pageHeard.push(event.key),
    };
    let leaves = null;
    let onPage = null;
    const doc = {
      activeElement: back,
      page: sheet,
      getElementById: (id) => (id === 'sheet' ? doc.page : host),
      querySelector: () => null,
      addEventListener: (type, fn) => (type === 'focusout' ? (leaves = fn) : (onPage = fn)),
      body: {},
    };
    const { coverRoom } = vm.runInNewContext(code, {
      ROOM_ID: 'srs-study-room',
      document: doc,
      markRoomOpen: () => {},
      room: { frame },
      setTimeout: (fn) => fn(),
      KeyboardEvent: class {
        constructor(type, { key }) {
          this.key = key;
        }
      },
    });
    // the engine gives its card the focus again after a redraw
    const cardTakesFocus = () => {
      if (doc.activeElement !== frame) leaves?.({ target: doc.activeElement });
      doc.activeElement = frame;
      for (const fn of heard.focus) fn();
      return doc.activeElement;
    };
    /** a key that reaches the card's own frame: what the card hears of it */
    const keyOnCard = (key, more = {}) => {
      let stopped = false;
      const event = { key, currentTarget: frame.contentWindow, preventDefault: () => {}, ...more };
      event.stopImmediatePropagation = () => (stopped = true);
      for (const fn of heard.keydown) fn(event);
      return stopped ? 'nothing' : key;
    };
    coverRoom(true);
    coverRoom(true);
    expect([heard.focus.size, heard.keydown.size]).toEqual([1, 1]);
    expect(cardTakesFocus()).toBe(back);
    // a field he is writing in gets it back itself, never the Back button
    field.focus();
    expect(cardTakesFocus()).toBe(field);
    // a key pressed before the page has the keyboard back is no answer to the card, and Escape is the page's
    for (const key of ['3', ' ', 'Enter', 'u']) expect(keyOnCard(key)).toBe('nothing');
    expect(keyOnCard('z', { metaKey: true })).toBe('nothing');
    expect(pageHeard).toEqual([]);
    expect(keyOnCard('Escape')).toBe('nothing');
    expect(pageHeard).toEqual(['Escape']);
    // the keyboard on nothing at all: Escape still steps back; on a control of the page's own it is not taken twice
    onPage({ key: 'Escape', currentTarget: doc, target: doc.body });
    expect(pageHeard).toEqual(['Escape', 'Escape']);
    onPage({ key: 'Escape', currentTarget: doc, target: back });
    expect(pageHeard).toEqual(['Escape', 'Escape']);
    doc.page = null;
    coverRoom(false);
    expect(cardTakesFocus()).toBe(frame);
    expect(keyOnCard('3')).toBe('3');
    expect(pageHeard).toEqual(['Escape', 'Escape']);
  });
});

describe('on the common build · the page over a study card', () => {
  /** The real openStrokePage, finalizeStrokePageClose, dismissSheet, refreshWordSheet and renderLayer over a small page. */
  const strokeRoom = (view) => {
    const { doc, html } = fakeDocument();
    const deck = html('iframe');
    // a card already turned, with an answer half typed
    const inside = fakeDocument();
    const answer = inside.html('input', { type: 'text' });
    answer.value = 'かど';
    inside.doc.body.append(inside.html('div', { 'data-face': 'back' }, answer));
    deck.contentDocument = inside.doc;
    const app = html(
      'div',
      { id: 'app' },
      html('main', {}, deck),
      html('section', { id: 'sheet' }),
    );
    doc.body.append(app);
    const S = {
      ready: true,
      view,
      stack: [{ t: 'kanji', id: '角' }],
      strokes: null,
      roomStale: false,
    };
    const calls = { render: 0, recede: [] };
    const nothing = () => {};
    const env = {
      S,
      document: doc,
      $: (selector) => doc.querySelector(selector),
      history: { state: null },
      radicalVisits: { sync: nothing },
      sharedDeckMount: { mount: { coverRoom: nothing } },
      renderSheet: (root) => root.append(html('section', { id: 'sheet' })),
      renderStrokePage: (root) => root.append(html('div', { id: 'stroke-page' })),
      recede: (options) => calls.recede.push(options),
      // what the app's full render does to a shared deck: its frame, and the card in it, is thrown away
      render: () => {
        calls.render += 1;
        app.replaceChildren(html('main'));
        if (S.stack.length) env.renderSheet(app);
        if (S.strokes) env.renderStrokePage(app);
      },
      readerTicketSync: null,
      readerTicketRetireFeedback: null,
      personalHost: null,
      pagePrebuilt: null,
      miniAnchor: null,
      wordSheetGesture: null,
      pageTransition: null,
      deferredWordSheetRefreshNode: null,
      kanjiWorldVisit: null,
      ladderReturning: null,
      standingSlip: () => null,
      wordGlyphMounts: new Map(),
      keptPages: new Map(),
    };
    for (const name of [
      'reviewExitUi',
      'cancelStrokeAnimation',
      'stopInkRoom',
      'carryMountedWordGlyph',
      'syncSheetActionVisit',
      'closeSealStrip',
      'foldReaderLayers',
      'stopSentenceListening',
      'removeMini',
      'adoptSaveMenuOwner',
      'paintRoomScaleThread',
      'paintCrumb',
      'safelySyncStoreAlert',
      'syncWalkSentinel',
    ])
      env[name] = nothing;
    const app_ = vm.runInNewContext(
      `let readerTicketIntent = null;
${corridorDeclarations('corridor.js', [
  'openStrokePage',
  'finalizeStrokePageClose',
  'dismissSheet',
  'layerHidden',
  'applyLayerLaw',
  'renderLayer',
  'LAYER_ROOMS',
  'layerPathFor',
  'refreshWordSheet',
])}
({ openStrokePage, finalizeStrokePageClose, dismissSheet, refreshWordSheet })`,
      env,
    );
    const page = () => app.querySelectorAll(':scope > #stroke-page').length;
    const card = () => {
      const face = app.querySelector('iframe')?.contentDocument.querySelector('[data-face]');
      return face ? [face.dataset.face, face.querySelector('input').value] : null;
    };
    return { ...app_, S, calls, page, app, card, deckStands: () => deck.isConnected };
  };

  it('the stroke page opens and closes over a shared deck without drawing the deck again', () => {
    const room = strokeRoom('deckplay');
    room.openStrokePage('角');
    expect([room.page(), room.calls.render, room.deckStands()]).toEqual([1, 0, true]);
    expect([room.app.querySelector('main').inert, room.app.querySelector('#sheet').inert]).toEqual([
      true,
      true,
    ]);
    room.finalizeStrokePageClose();
    expect([room.page(), room.calls.render, room.deckStands()]).toEqual([0, 0, true]);
    expect(room.app.querySelector('#sheet').inert).toBe(false);
    // closing everything from the stroke page leaves the deck standing too
    room.openStrokePage('角');
    room.dismissSheet();
    expect(room.calls.recede.map((row) => row.viaRender)).toEqual([false]);
  });

  it('every other room still draws itself under the stroke page, as before', () => {
    const room = strokeRoom('shelf');
    room.openStrokePage('角');
    expect([room.page(), room.calls.render]).toEqual([1, 1]);
    room.finalizeStrokePageClose();
    expect([room.page(), room.calls.render]).toEqual([0, 2]);
    room.openStrokePage('角');
    room.dismissSheet();
    expect(room.calls.recede.map((row) => row.viaRender)).toEqual([true]);
  });

  it("a kanji page's late data, arriving under its stroke page, keeps the deck, the turned card and the typed answer", () => {
    const late = (view) => {
      const room = strokeRoom(view);
      room.openStrokePage('角');
      const before = { renders: room.calls.render, sheet: room.app.querySelector('#sheet') };
      room.refreshWordSheet(room.S.stack[0]);
      return {
        renders: room.calls.render - before.renders,
        pageRedrawn: room.app.querySelector('#sheet') !== before.sheet,
        strokePages: room.page(),
        card: room.card(),
      };
    };
    expect(late('deckplay')).toEqual({
      renders: 0,
      pageRedrawn: true,
      strokePages: 1,
      card: ['back', 'かど'],
    });
    // every other room is drawn in full under the stroke page, as before
    expect(late('shelf')).toMatchObject({ renders: 1, pageRedrawn: true, strokePages: 1 });
  });

  it('a page opened from a study card has its own close button at the first depth; other pages keep Back alone', () => {
    const [line] = corridorDeclarations('corridor.js', ['composePage']).match(
      /closeBtn\.hidden = [^;]+;/u,
    );
    const hidden = (depth, node) =>
      vm.runInNewContext(`${line} closeBtn.hidden`, { closeBtn: {}, depth, node });
    expect(hidden(1, { t: 'word', id: '角', roomWord: true })).toBe(false);
    expect(hidden(1, { t: 'word', id: '角' })).toBe(true);
    expect(hidden(2, { t: 'word', id: '角' })).toBe(false);
  });

  const line = (text, more = {}) => ({ tokens: [{ s: text }], en: 'English', ...more });
  const order = (room, examples, own = null) =>
    vm.runInNewContext(
      `${corridorDeclarations('modules/dictionary.mjs', ['exampleOrder'])}\nexampleOrder`,
      { ownSentenceExample: () => own, roomWordExample: () => room, Number },
    )({ t: 'word', id: '角', from: { index: 0 } }, examples);

  it("the card's own sentence leads the page's examples, and Sources credits nobody for it", () => {
    const room = {
      tokens: [{ s: '角を曲がる。' }],
      targetOffset: 0,
      own: true,
      source: 'SRS Study Room',
    };
    const bank = ['一', '二', '三', '四'].map((text) => line(text));
    const page = order(room, bank);
    expect(page.first.map((ex) => ex.tokens[0].s)).toEqual(['角を曲がる。', '一', '二', '三']);
    expect(page.more.map((ex) => ex.tokens[0].s)).toEqual(['四']);
    const credits = vm.runInNewContext(
      `${corridorDeclarations('corridor.js', ['exampleCredits'])}\nexampleCredits`,
      { D: {} },
    )(page.first[0]);
    expect(credits.some((credit) => credit.attribution)).toBe(false);
    expect(order(null, bank).first.map((ex) => ex.tokens[0].s)).toEqual(['一', '二', '三']);
  });

  it("Practice once keeps drawing from the bank, never from the card's own sentence as if it were the bank's", () => {
    const [pick] = corridorDeclarations('corridor.js', ['renderWordNode']).match(
      /const contextExample = [^;]+;/u,
    );
    const practice = (leadExamples, ownEx = null) =>
      vm.runInNewContext(`${pick} contextExample`, { node: { t: 'word' }, ownEx, leadExamples });
    const room = line('角を曲がる。', { own: true }),
      bank = line('一');
    expect(practice([room, bank])).toBe(bank);
    expect(practice([bank])).toBe(bank);
    expect(practice([room])).toBe(null);
    const article = line('二', { own: true, passage: 'p' });
    expect(practice([room, article, bank], article)).toBe(article);
  });
});

describe('the record ends while a word page is open over the Study Room', () => {
  const NAMES = [
    'hearEnd',
    'element',
    'NIGHT_LOOKS',
    'ROOM_ID',
    'room',
    'roomCards',
    'roomWords',
    'roomLeave',
    'roomVoice',
    'toolsCarried',
    'ROOM_GROUND',
    'ROOM_TOOLS',
    'roomTools',
    'roomHost',
    'roomExit',
    'leaveRoom',
    'setRoomGround',
    'placeRoom',
    'roomMessage',
    'closeRoom',
    'markRoomOpen',
    ...PAGE_KEYS,
    'coverRoom',
    'hideRoom',
    'showRoom',
  ];
  /** The real room over a small page; `end()` is the notice the record's owner sends. */
  const open = async ({ paired = false } = {}) => {
    const { doc, html } = fakeDocument();
    doc.head = html('head');
    doc.documentElement.append(doc.head);
    let notice,
      opened = 0;
    const line = { line: ['閉じました', 'It was closed'], code: 'fixture' };
    const host = { onClosed: (run) => void (notice = run), closed: () => null };
    const mount = vm.runInNewContext(
      `${corridorDeclarations('decks/player/shared-mount.mjs', NAMES).replaceAll('import.meta.url', "'file:///room/shared-mount.mjs'")}
({ showRoom, closeRoom, coverRoom, hideRoom })`,
      {
        document: doc,
        window: { addEventListener() {}, removeEventListener() {} },
        URL,
        bunkiSharedStudyHost: paired ? host : undefined,
        onTrialReplaced: (_adapter, run) => void (notice = run),
        sharedStudyRuntime: async () => ((opened += 1), { platform: {} }),
        sharedPresentationBinding: () => ({}),
        openBunkiStudyVoice: async () => null,
        roomWordDoor: { open() {} },
      },
    );
    await mount.showRoom();
    const room = () => doc.getElementById('srs-study-room');
    return {
      ...mount,
      doc,
      room,
      opened: () => opened,
      end() {
        if (paired) host.closed = () => line;
        notice(line);
      },
      seen: () => !room().hidden && !room().inert && room().style.visibility !== 'hidden',
      says: () => room().querySelector('[role="alert"]')?.textContent,
    };
  };

  for (const paired of [false, true])
    it(`the line waits beneath the page and stands when the page closes (${paired ? 'paired' : 'unpaired'})`, async () => {
      const at = await open({ paired });
      at.coverRoom(true);
      at.end();
      expect([at.says(), at.seen()]).toEqual(['It was closed', false]);
      // Bunki draws the room again under the page, and once more when it closes: the line is not drawn over
      await at.showRoom();
      expect([at.says(), at.seen()]).toEqual(['It was closed', false]);
      at.coverRoom(false);
      await at.showRoom();
      expect([at.says(), at.seen(), at.opened()]).toEqual(['It was closed', true, 1]);
      expect(at.doc.activeElement.textContent).toBe('Try opening again');
    });

  it('once it is answered the room opens again, and a room left alone is not held by it', async () => {
    const again = await open();
    again.coverRoom(true);
    again.end();
    again.coverRoom(false);
    const [button] = again.room().querySelectorAll('button');
    button.onclick();
    await vi.waitFor(() => expect(again.opened()).toBe(2));
    expect([again.says(), again.seen()]).toEqual([undefined, true]);
    const left = await open();
    left.coverRoom(true);
    left.end();
    left.coverRoom(false);
    left.hideRoom();
    await left.showRoom();
    expect([left.says(), left.opened()]).toEqual([undefined, 2]);
  });

  it('with no page over it the line stands at once, as before', async () => {
    const at = await open();
    at.end();
    expect([at.says(), at.seen()]).toEqual(['It was closed', true]);
  });
});
