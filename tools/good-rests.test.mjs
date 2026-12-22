/* global URL */
/** A card answered Good never comes straight back (the owner's must). At a sitting's close "review now" shows the cards
 * still in a learning step early. It covers the cards that were waiting when it was pressed: one answered Good leaves
 * that pass and waits for its step, one answered Again is asked again. A timed block asks a card again after a short
 * step, but never one just answered Good. The learning steps themselves are the pin's and are not changed here.
 *
 * Node only: the corridor's own functions are lifted from its source and run with the real scheduler and srs-core. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, test } from 'vitest';
import * as contextEngine from '../prototypes/corridor/decks/context-dense/engine.js';
import * as player from '../prototypes/corridor/decks/player/engine.js';
import { createEngine } from '../prototypes/corridor/decks/personal/engine.mjs';
import { formatCorridorPauseWords } from '../prototypes/corridor/modules/srs-ui-copy.mjs';
import { fixture as personalFixture } from '../prototypes/corridor/tools/personal-fixture.mjs';
import * as srsCore from '../prototypes/corridor/vendor/shared-study-engine/client/vendor/srs-core.mjs';
import * as fsrs from '../prototypes/corridor/vendor/shared-study-engine/client/vendor/ts-fsrs.mjs';
import { corridorDeclarations } from './corridor-declarations.mjs';

const pin = JSON.parse(
  readFileSync(new URL('../prototypes/corridor/data/fsrs-pin.json', import.meta.url), 'utf8'),
);
const scheduler = srsCore.createScheduler(fsrs, pin);
const T = Date.parse('2026-12-15T05:00:00Z');
const MIN = 60_000;
const [AGAIN, HARD, GOOD] = [1, 2, 3];
const stored = (card) => ({
  ...card,
  due: card.due.toISOString(),
  last_review: card.last_review?.toISOString(),
});
const revive = (rec) => ({
  ...rec,
  due: new Date(rec.due),
  last_review: rec.last_review ? new Date(rec.last_review) : undefined,
});
/** a card given these answers, [minutes from T, rating], by the real scheduler */
const after = (...answers) =>
  stored(
    answers.reduce(
      (card, [m, rating]) => scheduler.next(card, new Date(T + m * MIN), rating).card,
      fsrs.createEmptyCard(new Date(T)),
    ),
  );
// three cards in a learning step, as a sitting leaves them: forgotten (1 minute), new and remembered (10 minutes), and a
// known card that was forgotten today (relearning, 10 minutes)
const DAY = 24 * 60;
const waiting = () => ({
  forgotten: after([-0.5, AGAIN]),
  fresh: after([-1, GOOD]),
  lapsed: after([-9 * DAY, GOOD], [-9 * DAY + 10, GOOD], [-0.8, AGAIN]),
});

/** Walk one early pass: `answer(id, nth)` gives each showing's rating. Returns the ids in the order they were shown. */
function walk({ next, grade, answer, limit = 30 }) {
  const shown = [];
  let at = T;
  while (shown.length < limit) {
    const id = next(new Date(at));
    if (!id) return shown;
    shown.push(id);
    grade(id, answer(id, shown.filter((x) => x === id).length), new Date(at + 3000));
    at += 5000;
  }
  assert.fail(`the pass never ends: ${shown.join(' ')}`);
}
const answers = (id, nth) => (id === 'forgotten' && nth < 3 ? AGAIN : GOOD);
function expectPass(shown) {
  assert.deepEqual([...shown].sort(), ['forgotten', 'forgotten', 'forgotten', 'fresh', 'lapsed']);
}

/* ---- the main review ---- */
const element = (tag = 'div', cls = '', text = '') => ({
  tag,
  className: cls,
  text,
  children: [],
  events: {},
  style: { setProperty() {} },
  classList: { add() {}, remove() {} },
  append(...nodes) {
    this.children.push(...nodes);
  },
  setAttribute() {},
  addEventListener(type, handler) {
    this.events[type] = handler;
  },
  find(match) {
    if (match(this)) return this;
    for (const child of this.children) {
      const hit = child.find?.(match);
      if (hit) return hit;
    }
    return null;
  },
});
const source = corridorDeclarations('corridor.js', [
  'srsKey',
  'reviewNextStep',
  'advanceReviewSession',
  'renderReview',
  'renderReviewUndo',
]);
function corridor(srs, { focus = null } = {}) {
  let now = T;
  const S = { view: 'review', focus, srs, suspended: {}, stats: {}, taken: [] };
  const rv = {
    queue: Object.keys(srs).map((id) => ({ t: 'word', id: id.slice(5), label: id })),
    ix: 0,
    history: [],
    done: { again: 0, hard: 0, good: 0, easy: 0 },
  };
  S.review = rv;
  class Clock extends Date {
    constructor(...args) {
      super(...(args.length ? args : [now]));
    }
    static now() {
      return now;
    }
  }
  const box = vm.createContext({
    S,
    srsCore,
    fsrsApi: fsrs,
    scheduler,
    formatCorridorPauseWords,
    Date: Clock,
    SRS_LEARN_AHEAD_MS: srsCore.LEARN_AHEAD_MS,
    TODAY_JA_WORD: /[一-龯]/u,
    el: element,
    todayLearning: element,
    biLabel: (tag, cls, ja) => element(tag, cls, ja),
    withEn: (node) => node,
    tx: (_ja, en) => en,
    bi: () => true,
    sharedStudyActive: () => false,
    renderReaderTicket() {},
    renderAiCoach() {},
    renderReviewNext() {},
    bindReviewExit() {},
    persistPendingReview() {},
    resetAssessmentQuestionReview() {},
    placesLayout: () => false,
    isLeech: () => false,
    render() {},
    clearTimeout() {},
    setTimeout: () => 1,
    reviewPauseTimer: null,
    canonicalRecordJson: JSON.stringify,
    commitReviewAction: (_rv, _item, producer, apply) => {
      Object.assign(S, producer(S));
      apply();
    },
  });
  vm.runInContext(source, box);
  const step = (at) => {
    now = at.getTime();
    return box.reviewNextStep(rv);
  };
  const next = (at) => {
    const got = step(at);
    return got.show === undefined ? null : rv.queue[rv.ix].id;
  };
  const grade = (id, rating, at) => {
    now = at.getTime();
    const key = `word:${id}`;
    const prev = S.srs[key];
    const card = prev ? revive(prev) : fsrs.createEmptyCard(at);
    const result = scheduler.next(card, at, rating).card;
    S.srs = { ...S.srs, [key]: stored(result) };
    const name = { 1: 'again', 2: 'hard', 3: 'good', 4: 'easy' }[rating];
    box.advanceReviewSession(rv, rv.queue[rv.ix], result, {
      key: name,
      prev,
      after: S.srs[key],
      early: rv.early,
    });
  };
  /** the close, drawn by the real renderer, and its "review now" button pressed */
  const press = () => {
    const main = element();
    box.renderReview(main);
    const button = main.find((node) => node.id === 'review-ahead');
    assert.ok(button, 'the close offers the early pass');
    button.events.click();
  };
  const undo = () => {
    const main = element();
    box.renderReviewUndo(main, rv);
    main.children[0].events.click();
  };
  return { S, rv, step, next, grade, press, undo };
}
const words = (cards) =>
  Object.fromEntries(Object.entries(cards).map(([id, card]) => [`word:${id}`, card]));

describe('"review now" in the main review', () => {
  test('Good is never served again in the pass; Again is', () => {
    const f = corridor(words(waiting()));
    assert.equal(f.step(new Date(T)).pause, true, 'nothing is early before the learner chooses');
    f.press();
    expectPass(walk({ next: f.next, grade: f.grade, answer: answers }));
  });

  test('after the pass the close stands, still counts the cards in a step, and offers the choice again', () => {
    const f = corridor(words(waiting()));
    f.step(new Date(T));
    f.press();
    walk({ next: f.next, grade: f.grade, answer: answers });
    const end = f.step(new Date(T + 60_000));
    assert.equal(end.pause, true);
    assert.ok(end.count >= 1);
    // a step that falls due while the close stands does not turn it into a card by itself
    assert.equal(f.step(new Date(T + 11 * MIN)).pause, true);
    f.press();
    assert.ok(f.next(new Date(T + 11 * MIN)));
  });

  test('undo brings the last card back on screen, in the same pass', () => {
    const f = corridor(words({ forgotten: waiting().forgotten }));
    f.step(new Date(T));
    f.press();
    assert.equal(f.next(new Date(T)), 'forgotten');
    f.grade('forgotten', GOOD, new Date(T + 1000));
    assert.equal(f.step(new Date(T + 2000)).pause, true);
    f.undo();
    assert.equal(f.next(new Date(T + 3000)), 'forgotten');
  });
});

describe('a timed block', () => {
  test('Good on a new card is not queued again; Again and Hard are', () => {
    for (const [rating, copies] of [
      [GOOD, 0],
      [AGAIN, 1],
      [HARD, 1],
    ]) {
      const f = corridor({}, { focus: { ended: false } });
      f.rv.queue = [{ t: 'word', id: 'new' }];
      f.grade('new', rating, new Date(T));
      assert.equal(f.rv.queue.length - f.rv.ix, copies, `rating ${rating}`);
    }
    // outside a block the step's own copy is kept: it is shown when it falls due
    const f = corridor({});
    f.rv.queue = [{ t: 'word', id: 'new' }];
    f.grade('new', GOOD, new Date(T));
    assert.equal(f.rv.queue.length, 2);
    assert.equal(f.next(new Date(T + 5000)), null);
    assert.equal(
      f.next(new Date(T + 10 * MIN)),
      null,
      'the close stands until the learner chooses',
    );
  });
});

describe('"review now" in the decks', () => {
  for (const [name, engine] of [
    ['the context deck', contextEngine],
    ['the deck player', player],
  ])
    test(`${name}: Good is never served again in the pass; Again is`, () => {
      const cards = waiting();
      const learning = () =>
        Object.entries(cards)
          .filter(([, card]) => card.state === 1 || card.state === 3)
          .map(([id, card]) => ({ id, due: Date.parse(card.due) }));
      let pass = new Set(Object.keys(cards));
      const step = (now, ahead) =>
        engine.nextInPass({ now, queue: [], learning: learning(), ahead, pass });
      assert.equal(step(new Date(T), false).pause, true);
      const shown = walk({
        next: (now) => step(now, true).show,
        grade: (id, rating, now) => {
          cards[id] = stored(scheduler.next(revive(cards[id]), now, rating).card);
          pass = engine.passAfter(pass, id, rating);
        },
        answer: answers,
      });
      expectPass(shown);
      const end = step(new Date(T + 60_000), true);
      assert.equal(end.pause, true);
      assert.equal(end.count, learning().length);
    });

  test('your own texts: Good is never served again in the pass; Again is', async () => {
    const engine = createEngine(await personalFixture(), fsrs, pin);
    let ledger = engine.fresh('synthetic');
    ledger.settings.newLimit = 3;
    let at = T;
    for (let i = 0; i < 3; i += 1) {
      ledger = engine.grade(
        ledger,
        engine.queue(ledger, at).next.id,
        i ? GOOD : AGAIN,
        `new-${i}`,
        0,
        at,
      );
      at += 2000;
    }
    const start = at;
    let pass = engine.passOf(ledger);
    assert.equal(pass.size, 3);
    const seen = [];
    for (let i = 0; i < 20; i += 1) {
      const { next } = engine.queue(ledger, at, { ahead: pass });
      if (!next) break;
      const nth = seen.filter((id) => id === next.id).length;
      const rating = nth === 0 && i === 0 ? AGAIN : GOOD;
      seen.push(next.id);
      ledger = engine.grade(ledger, next.id, rating, `early-${i}`, 0, at, pass);
      pass = engine.passAfter(pass, next.id, rating);
      at += 2000;
    }
    assert.ok(at - start < MIN);
    assert.equal(seen.length, 4, 'three cards, one of them asked again after Again');
    assert.equal(new Set(seen).size, 3);
    assert.equal(engine.queue(ledger, at, { ahead: pass }).next, null);
  });
});
