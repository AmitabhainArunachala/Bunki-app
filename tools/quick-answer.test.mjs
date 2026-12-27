/* global URL */
/** The fast answers (the owner, 2026-12-22): on a turned card a tap on the right side or a swipe right is Good, on the
 * left Again, beside the grade buttons. What must never happen is a grade nobody meant, so most of this file is about the
 * taps that answer nothing. The real module runs on a small stand-in document: no browser. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, test } from 'vitest';
import {
  quickAnswers,
  SETTLE_MS,
  sideOf,
  swipeOf,
} from '../prototypes/corridor/decks/player/quick-answer.js';
import { corridorDeclarations } from './corridor-declarations.mjs';

const read = (path) =>
  readFileSync(new URL(`../prototypes/corridor/${path}`, import.meta.url), 'utf8');

function room({ swipe = false } = {}) {
  const on = { capture: {}, bubble: {} };
  let clock = 10_000;
  const state = { turned: true, key: 'card-1', selected: false, answers: [] };
  const plain = { closest: () => null };
  const surface = {
    contains: (node) => node !== outside,
    getBoundingClientRect: () => ({ left: 20, width: 400 }),
  };
  const outside = { closest: () => null };
  const doc = {
    defaultView: { getSelection: () => ({ isCollapsed: !state.selected }) },
    addEventListener: (type, run, how) =>
      (on[how === true ? 'capture' : 'bubble'][type] ||= []).push(run),
  };
  quickAnswers(doc, {
    swipe,
    now: () => clock,
    turned: () => (state.turned ? { key: state.key, surface, avoid: '.dock' } : null),
    answer: (side) => state.answers.push(side),
  });
  const fire = (type, e) => {
    for (const run of on.capture[type] || []) run(e);
    if (!e.stopped) for (const run of on.bubble[type] || []) run(e);
  };
  const at = (x, y = 300, more = {}) => ({
    pointerId: 1,
    isPrimary: true,
    button: 0,
    detail: 1,
    clientX: x,
    clientY: y,
    target: plain,
    ...more,
  });
  return {
    state,
    fire,
    at,
    outside,
    wait: (ms) => (clock += ms),
    /** a whole gesture: press, travel, release and the click a browser sends after it */
    tap(x, { to = x, dy = 0, ms = 80, onRelease, click = {}, ...more } = {}) {
      fire('pointerdown', at(x, 300, more));
      if (to !== x || dy) fire('pointermove', at(to, 300 + dy, more));
      clock += ms;
      fire('pointerup', at(to, 300 + dy, more));
      onRelease?.();
      fire('click', at(to, 300 + dy, { ...more, ...click }));
      return state.answers;
    },
  };
}

const matching = (selectorPart) => ({ closest: (css) => (css.includes(selectorPart) ? {} : null) });

describe('a side tap answers a turned card', () => {
  test('right is Good, left is Again', () => {
    assert.deepEqual(room().tap(400), ['good']);
    assert.deepEqual(room().tap(40), ['again']);
  });

  test('the middle half answers nothing', () => {
    for (const x of [130, 220, 310]) assert.deepEqual(room().tap(x), []);
  });

  test('sides are measured on the card, not on the screen', () => {
    assert.equal(sideOf(100, { left: 100, width: 400 }), 'again');
    assert.equal(sideOf(99, { left: 100, width: 400 }), null);
    assert.equal(sideOf(500, { left: 100, width: 400 }), 'good');
    assert.equal(sideOf(501, { left: 100, width: 400 }), null);
    assert.equal(sideOf(10, { left: 0, width: 0 }), null);
  });

  test('one tap is one answer', () => {
    const f = room();
    f.tap(400);
    f.fire('click', f.at(400)); // a click with no press of its own
    assert.deepEqual(f.state.answers, ['good']);
  });
});

describe('what answers nothing', () => {
  test('a card not yet turned, and the tap that turns it', () => {
    const f = room();
    f.state.turned = false;
    f.tap(400, { onRelease: () => (f.state.turned = true) });
    assert.deepEqual(f.state.answers, []);
  });

  test('a second tap on the heels of the turn; after a breath a tap answers', () => {
    const f = room();
    f.state.turned = false;
    f.tap(400, { onRelease: () => (f.state.turned = true) });
    f.wait(SETTLE_MS - 200);
    assert.deepEqual(f.tap(400), []);
    f.wait(SETTLE_MS);
    assert.deepEqual(f.tap(400), ['good']);
  });

  test('a button, a link, a fold, a word and the four grades’ own dock', () => {
    for (const part of ['button', 'a,', 'summary', '.dock'])
      assert.deepEqual(room().tap(400, { target: matching(part) }), [], part);
    // a word opens itself and stops its click there
    assert.deepEqual(room().tap(400, { click: { stopped: true } }), []);
    assert.deepEqual(room().tap(400, { click: { defaultPrevented: true } }), []);
  });

  test('a hold, a drag, a scroll, a second finger, a selection, the other mouse button', () => {
    assert.deepEqual(room().tap(400, { ms: 600 }), []);
    assert.deepEqual(room().tap(400, { dy: 60 }), []);
    assert.deepEqual(room().tap(400, { isPrimary: false }), []);
    assert.deepEqual(room().tap(400, { button: 2 }), []);
    const reading = room();
    reading.state.selected = true;
    assert.deepEqual(reading.tap(400), []);
    const scrolled = room();
    scrolled.fire('pointerdown', scrolled.at(400));
    scrolled.fire('pointercancel', scrolled.at(400));
    scrolled.fire('click', scrolled.at(400));
    assert.deepEqual(scrolled.state.answers, []);
  });

  test('a tap outside the card, and a key pressed as a click', () => {
    const f = room();
    assert.deepEqual(f.tap(400, { target: f.outside }), []);
    f.fire('click', f.at(0, 0, { detail: 0 }));
    assert.deepEqual(f.state.answers, []);
  });

  test('a card that changed under the finger, or a slip the press closed', () => {
    const f = room();
    assert.deepEqual(f.tap(400, { onRelease: () => (f.state.key = 'card-2') }), []);
    const slip = room();
    slip.state.turned = false; // open at the press: the room says no card may be answered
    slip.fire('pointerdown', slip.at(400));
    slip.state.turned = true;
    slip.fire('pointerup', slip.at(400));
    slip.fire('click', slip.at(400));
    assert.deepEqual(slip.state.answers, []);
  });
});

describe('swipes', () => {
  test('the player’s law: more than 90px, twice as far sideways as down', () => {
    assert.equal(swipeOf(91, 0), 'good');
    assert.equal(swipeOf(-91, 45), 'again');
    assert.equal(swipeOf(90, 0), null);
    assert.equal(swipeOf(120, 60), null);
  });

  test('a room that asks for swipes gets one answer for one swipe', () => {
    assert.deepEqual(room({ swipe: true }).tap(200, { to: 340 }), ['good']);
    assert.deepEqual(room({ swipe: true }).tap(300, { to: 160 }), ['again']);
    assert.deepEqual(room({ swipe: true }).tap(200, { to: 340, dy: 100 }), []);
  });

  test('the deck player reads its own swipes, so here they answer nothing twice', () => {
    assert.deepEqual(room().tap(200, { to: 340 }), []);
  });
});

describe('the two rooms', () => {
  const player = read('decks/player/mount.js');
  const corridor = read('corridor.js');

  test('the deck player grades through its one commit', () => {
    assert.match(
      player,
      /quickAnswers\(document, \{ turned: turnedCard, answer: \(side\) => commit\(RATINGS\[side\]\) \}\);/u,
    );
  });

  test('a deck card may be answered only turned, alone on screen, unsaved and not a four-choice', () => {
    const study = {};
    const source = corridorDeclarations('decks/player/mount.js', ['turnedCard']);
    const ask = (over = {}, page = {}) => {
      const ctx = {
        root: { isConnected: true, closest: () => null, querySelector: () => study },
        host: over.host ?? null,
      };
      const ui = {
        screen: 'study',
        revealed: true,
        pop: null,
        committing: null,
        queue: ['a'],
        pos: 0,
        ...over,
      };
      if (over.committing) ui.committing = ctx;
      const box = vm.createContext({
        ctx,
        ui,
        cardMode: () => over.mode || 'read',
        safely: (run) => run(),
        document: { querySelector: (css) => (page.open && css.includes(page.open) ? {} : null) },
      });
      vm.runInContext(`${source}\n;globalThis.turned = turnedCard;`, box);
      return box.turned();
    };
    assert.equal(ask().key, 'a');
    assert.equal(ask().surface, study);
    assert.match(ask().avoid, /\.kp-grades/u);
    assert.equal(ask({ revealed: false }), null);
    assert.equal(ask({ screen: 'home' }), null);
    assert.equal(ask({ pop: {} }), null);
    assert.equal(ask({ committing: true }), null);
    assert.equal(ask({ mode: 'choice' }), null);
    assert.equal(ask({ host: { slipOpen: () => true } }), null);
    assert.equal(ask({}, { open: 'dialog[open]' }), null);
  });

  test('the review room presses the row’s own buttons, so their laws hold', () => {
    const pressed = [];
    const row = { good: { disabled: false }, again: { disabled: false } };
    let wired;
    const from = corridor.indexOf('quickAnswers(document, {');
    const call = corridor.slice(from, corridor.indexOf('\n});', from) + 4);
    vm.runInContext(
      call,
      vm.createContext({
        reviewTurnedCard: null,
        quickAnswers: (_doc, room) => (wired = room),
        document: {
          querySelector: (css) => {
            const side = /g-(good|again)$/u.exec(css)[1];
            return row[side] && { ...row[side], click: () => pressed.push(side) };
          },
        },
      }),
    );
    assert.equal(wired.swipe, true);
    wired.answer('good');
    wired.answer('again');
    // a check that must repeat draws no Good, and a window that cannot save shuts its buttons
    delete row.good;
    wired.answer('good');
    row.again.disabled = true;
    wired.answer('again');
    assert.deepEqual(pressed, ['good', 'again']);
  });

  test('the four grades and their dates stay, and the bar under a turned card holds nothing else', () => {
    // each button says its own name and when the card returns: that is all a listener or a reader needs
    const node = (tag, cls, ...kids) => ({
      cls,
      kids: kids.flat().filter(Boolean),
      append(...more) {
        this.kids.push(...more);
      },
      setAttribute() {},
    });
    const words = (n) => (typeof n === 'string' ? n : n.kids.map(words).join(' '));
    for (const english of [true, false]) {
      const box = vm.createContext({
        ctx: { english, state: { cards: {} }, scheduler: null },
        fsrsApi: null,
        RATINGS: {},
        t: (ja, en) => (english ? (en ?? ja) : ja),
        el: node,
        btn: (cls, label, _run, attrs) => Object.assign(node('button', cls, label), attrs),
        preview: () => ({ again: 60e3, hard: 360e3, good: 600e3, easy: 6912e5 }),
        fmtWait: (ms) => (ms < 864e5 ? `${ms / 60e3} min` : `${ms / 864e5} days`),
        commit: () => {},
      });
      vm.runInContext(
        `${corridorDeclarations('decks/player/mount.js', ['GRADES', 'gradeBar'])}
        ;globalThis.bar = gradeBar('a');`,
        box,
      );
      assert.deepEqual(
        box.bar.kids.map((kid) => kid.id),
        ['kp-grade-again', 'kp-grade-hard', 'kp-grade-good', 'kp-grade-easy'],
      );
      assert.match(words(box.bar.kids[2]), english ? /^Good 10 min$/u : /正解 10 min$/u);
    }
  });

  test('no sentence tells how a card is turned or answered', () => {
    for (const source of [player, corridor])
      assert.doesNotMatch(source, /左右をタップ・スワイプ|Tap a side or swipe/u);
    assert.doesNotMatch(
      player,
      /tap the right side|to reveal the answer|右側をタップ|タップして答えを見る/iu,
    );
    // the button that turns the card has a name of its own
    assert.match(player, /btn\('kp-reveal', t\("答えを見る"\), reveal/u);
  });
});
