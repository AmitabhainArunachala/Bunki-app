/**
 * The deck player's engine (prototypes/corridor/decks/player/engine.js)
 * against the vendored ts-fsrs and the pinned parameters: a grade never
 * throws on a backward device clock (append-order-monotonic-clamp-v1), and
 * the review's earlier scheduler findings still reproduce unchanged.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { describe, expect, it } from 'vitest';

import * as engine from '../prototypes/corridor/decks/player/engine.js';
import * as fsrsApi from '../prototypes/corridor/vendor/shared-study-engine/client/vendor/ts-fsrs.mjs';
import { corridorDeclarations } from './corridor-declarations.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const pin = JSON.parse(
  readFileSync(resolve(HERE, '../prototypes/corridor/data/fsrs-pin.json'), 'utf8'),
);
const scheduler = engine.createScheduler(fsrsApi, pin);
const { grade, emptyState, effectiveReviewTime, preview, normalizeState, RATINGS } = engine;

const T = new Date('2026-10-04T09:00:00Z');
const MIN = 60e3;
const DAY = 864e5;
const deck = {
  id: 'demo',
  groups: [{ id: 'g' }],
  words: [
    {
      id: 'w',
      group: 'g',
      cards: [
        { id: 'c1', lv: 1 },
        { id: 'c2', lv: 2 },
      ],
    },
  ],
};

const firstGood = () => grade(fsrsApi, scheduler, emptyState('demo'), 'c1', RATINGS.good, T);

// Keep delivering the original pointer's events even after the player has replaced its card.
const swipeSource = corridorDeclarations('decks/player/mount.js', ['attachSwipe', 'cardMode']);
function startSwipe(mode) {
  const listeners = new Map();
  const ownerDocument = {
    addEventListener: (type, handler) => listeners.set(type, handler),
    removeEventListener: (type, handler) => {
      if (listeners.get(type) === handler) listeners.delete(type);
    },
  };
  const ui = { queue: ['c1', 'c2'], pos: 0, screen: 'study', shown: 'null', revealed: true };
  const answers = [];
  const box = vm.createContext({
    ui,
    motionOk: () => true,
    RATINGS,
    commit: (rating) => answers.push([ui.queue[ui.pos], rating]),
    next: (direction) => answers.push([ui.queue[ui.pos], direction]),
  });
  vm.runInContext(swipeSource, box);
  function draw() {
    if (box.ctx) {
      box.ctx.root.isConnected = false;
      box.ctx.root.querySelector('#kp-card').isConnected = false;
    }
    const face = {
      ownerDocument,
      isConnected: true,
      style: {},
      dataset: { card: ui.queue[ui.pos] },
      handlers: {},
      addEventListener(type, handler) {
        this.handlers[type] = handler;
      },
      setPointerCapture() {},
    };
    const root = { isConnected: true, querySelector: () => face };
    box.ctx = { root, prefs: { mode }, index: engine.indexDeck(deck) };
    box.attachSwipe(face);
    return face;
  }
  const face = draw();
  const { handlers } = face;
  const event = { pointerId: 1, target: face, clientX: 150, clientY: 10 };
  handlers.pointerdown(event);
  return {
    face,
    answers,
    listeners,
    ui,
    draw,
    move(dx, target = face) {
      event.clientX = 150 + dx;
      target.handlers.pointermove(event);
    },
    release: (target = face) => target.handlers.pointerup(event),
    replace() {
      ui.pos++;
      draw();
    },
  };
}

it('a language redraw keeps a full swipe on the same showing', () => {
  for (const mode of ['read', 'choice']) {
    const swipe = startSwipe(mode);
    swipe.move(130);
    swipe.draw();
    swipe.release();
    expect(swipe.answers).toEqual([['c1', mode === 'choice' ? 'good' : RATINGS.good]]);
  }
});

it('a drag can finish on the redrawn face but can answer only once', () => {
  for (const mode of ['read', 'choice']) {
    const swipe = startSwipe(mode);
    swipe.move(-50);
    const fresh = swipe.draw();
    swipe.move(-130, fresh);
    expect(fresh.dataset.swipe).toBe('again');
    swipe.release(fresh);
    swipe.release();
    expect(fresh.dataset.swipe).toBe('');
    expect(swipe.answers).toEqual([['c1', mode === 'choice' ? 'again' : RATINGS.again]]);
  }
});

it('losing capture on redraw still handles a lift or cancellation outside the card', () => {
  for (const end of ['pointerup', 'pointercancel']) {
    const swipe = startSwipe('read');
    swipe.move(130);
    swipe.draw();
    swipe.listeners.get(end)({ pointerId: 1 });
    expect(swipe.listeners.size).toBe(0);
    swipe.release();
    expect(swipe.answers).toEqual(end === 'pointerup' ? [['c1', RATINGS.good]] : []);
  }
});

it('a still connected face cannot answer once its queue entry changes', () => {
  const swipe = startSwipe('read');
  swipe.move(120);
  swipe.ui.queue[0] = 'c2';
  swipe.release();
  expect(swipe.answers).toEqual([]);
});

it('leaving the deck without a replacement cancels a pending swipe', () => {
  for (const mode of ['read', 'choice']) {
    const swipe = startSwipe(mode);
    swipe.move(120);
    swipe.face.isConnected = false;
    swipe.release();
    expect(swipe.answers).toEqual([]);
  }
});

it('a move for an earlier showing cannot drag the restored card', () => {
  const swipe = startSwipe('read');
  swipe.move(60);
  swipe.ui.queue = [...swipe.ui.queue];
  const fresh = swipe.draw();
  swipe.move(120);
  swipe.move(120, fresh);
  swipe.release(fresh);
  swipe.release();
  expect(fresh.style.transform).toBeFalsy();
  expect(fresh.dataset.swipe).toBeFalsy();
  expect(swipe.answers).toEqual([]);
});

it('an old swipe cannot answer the same card when it returns after Again or undo', () => {
  for (const mode of ['read', 'choice']) {
    for (const undo of [false, true]) {
      const swipe = startSwipe(mode);
      swipe.move(120);
      // settle builds a new queue. Undo restores a copy, even at the original position.
      swipe.ui.queue = undo ? [...swipe.ui.queue] : ['c1', 'c2', 'c1'];
      swipe.ui.pos = undo ? 0 : 2;
      swipe.draw();
      swipe.release();
      expect(swipe.answers).toEqual([]);
    }
  }
});

it('a swipe released after replacement cannot grade the next card', () => {
  const swipe = startSwipe('read');
  swipe.move(120);
  expect(swipe.face.dataset.swipe).toBe('good');
  swipe.replace();
  swipe.release();
  expect(swipe.face.style.transform).toBe('');
  expect(swipe.face.dataset.swipe).toBe('');
  expect(swipe.answers).toEqual([]);
});

it('a swipe released after replacement cannot skip the next choice', () => {
  const swipe = startSwipe('choice');
  swipe.move(-120);
  swipe.replace();
  swipe.release();
  expect(swipe.answers).toEqual([]);
});

it('a move on a replaced card clears the drag without starting another', () => {
  const swipe = startSwipe('read');
  swipe.move(60);
  swipe.replace();
  swipe.move(-120);
  expect(swipe.face.style.transform).toBe('');
  expect(swipe.face.dataset.swipe).toBe('');
  swipe.release();
  expect(swipe.answers).toEqual([]);
});

it('a swipe on the same card still grades a review or advances a choice once', () => {
  for (const [mode, dx, answer] of [
    ['read', 120, RATINGS.good],
    ['choice', -120, 'again'],
  ]) {
    const swipe = startSwipe(mode);
    swipe.move(dx);
    swipe.release();
    swipe.release();
    expect(swipe.answers).toEqual([['c1', answer]]);
  }
});

describe('kotoba player engine: review time never runs backward', () => {
  it('effectiveReviewTime lifts a clock behind the last review up to it', () => {
    expect(effectiveReviewTime(null, T)).toBe(T);
    expect(effectiveReviewTime({ last_review: '2026-10-03T09:00:00.000Z' }, T)).toBe(T);
    const later = effectiveReviewTime({ last_review: T.toISOString() }, new Date(T - DAY));
    expect(later.toISOString()).toBe(T.toISOString());
  });

  it('a grade one day behind the last review does not throw and keeps last_review >= T', () => {
    const s1 = firstGood();
    expect(s1.log.at(-1)).toEqual(['c1', RATINGS.good, T.toISOString()]);
    const back = new Date(T.getTime() - DAY);
    let s2;
    expect(() => {
      s2 = grade(fsrsApi, scheduler, s1, 'c1', RATINGS.good, back);
    }).not.toThrow();
    expect(new Date(s2.cards.c1.last_review).getTime()).toBeGreaterThanOrEqual(T.getTime());
    // clamped: [cardId, rating, effective time, raw device time]
    expect(s2.log.at(-1)).toEqual(['c1', RATINGS.good, T.toISOString(), back.toISOString()]);
    expect(() => preview(fsrsApi, scheduler, s2, 'c1', back)).not.toThrow();
  });

  it('a grade one minute behind does not throw; the clamp applies to any backward step', () => {
    // ts-fsrs itself only throws once the whole-day delta goes negative, but the
    // helper clamps every backward step, so this row also carries the raw time.
    const s1 = firstGood();
    const back = new Date(T.getTime() - MIN);
    let s2;
    expect(() => {
      s2 = grade(fsrsApi, scheduler, s1, 'c1', RATINGS.good, back);
    }).not.toThrow();
    expect(new Date(s2.cards.c1.last_review).getTime()).toBeGreaterThanOrEqual(T.getTime());
    expect(s2.log.at(-1)).toHaveLength(4);
    expect(s2.log.at(-1)).toEqual(['c1', RATINGS.good, T.toISOString(), back.toISOString()]);
  });

  it('a grade forward in time keeps the three-element log row', () => {
    const s2 = grade(
      fsrsApi,
      scheduler,
      firstGood(),
      'c1',
      RATINGS.good,
      new Date(T.getTime() + 10 * MIN),
    );
    expect(s2.log.at(-1)).toHaveLength(3);
  });
});

describe('kotoba player engine: earlier review findings unchanged (F03, F05 deferred)', () => {
  it('early_learning_requeue: Good on a new card is due in ten minutes', () => {
    const s = firstGood();
    expect(s.cards.c1.due).toBe('2026-10-04T09:10:00.000Z');
    expect((new Date(s.cards.c1.due) - T) / 1000).toBe(600);
    expect(s.cards.c1.state).not.toBe(2);
  });

  it('log_truncation: normalizeState keeps the last 5,000 rows', () => {
    const truncated = normalizeState(
      {
        ...emptyState('demo'),
        log: Array.from({ length: 5001 }, (_, i) => ['c1', 3, String(i)]),
      },
      deck,
    );
    expect(truncated.log).toHaveLength(5000);
    expect(truncated.log[0]).toEqual(['c1', 3, '1']);
  });
});

describe('kotoba player engine: a backup is checked before it can replace anything (F02, A21)', () => {
  const { inspectState } = engine;
  const envelope = { format: engine.STATE_FORMAT, version: engine.VERSION, deckId: 'demo' };

  it.each([
    ['{}', {}, 'empty'],
    ['[]', [], 'not-an-object'],
    ['null', null, 'not-an-object'],
    ['{"cards":{}}', { cards: {} }, 'empty'],
    ['another deck', { ...envelope, deckId: 'other', cards: firstGood().cards }, 'wrong-deck'],
    ['version 2', { ...envelope, version: 2, cards: firstGood().cards }, 'wrong-version'],
    ['a due that is not a date', { ...envelope, cards: { c1: { due: 'not-a-date' } } }, 'bad-card'],
  ])('inspectState refuses %s', (_, raw, reason) => {
    const seen = inspectState(raw, deck);
    expect(seen.ok).toBe(false);
    expect(seen.reason).toBe(reason);
  });

  it('inspectState accepts a valid backup and counts cards, orphans and answers', () => {
    const s1 = firstGood();
    const s2 = grade(fsrsApi, scheduler, s1, 'c2', RATINGS.again, new Date(T.getTime() + MIN));
    const raw = JSON.parse(JSON.stringify({ ...s2, cards: { ...s2.cards, gone: s2.cards.c1 } }));
    const before = JSON.stringify(raw);
    expect(inspectState(raw, deck)).toEqual({
      ok: true,
      reason: null,
      cards: 3,
      known: 2,
      orphans: 1,
      log: 2,
    });
    expect(JSON.stringify(raw)).toBe(before);
  });

  it('normalizeState keeps a record for a card no longer in the deck and drops a malformed one', () => {
    const good = firstGood().cards.c1;
    const state = normalizeState(
      {
        ...emptyState('demo'),
        cards: { c1: good, retired: good, c2: { ...good, stability: 'x' } },
      },
      deck,
    );
    expect(Object.keys(state.cards).sort()).toEqual(['c1', 'retired']);
    expect(state.cards.retired).toEqual(good);
  });

  it('an orphan does not take a slot from today’s new cards', () => {
    const orphan = { ...firstGood().cards.c1 };
    const state = { ...emptyState('demo'), cards: { retired: orphan } };
    expect(engine.introducedToday(state, T, deck)).toBe(0);
    expect(engine.buildQueue(deck, state, T, 1).fresh).toEqual(['c1']);
  });
});

describe('kotoba player engine: a card deleted on its first showing does not hold the word', () => {
  const mcd = {
    id: 'demo',
    groups: [{ id: 'g' }],
    words: [
      {
        id: 'w',
        group: 'g',
        cards: [
          { id: 'p1', type: 'word', passage: 1 },
          { id: 'p1k', type: 'kanji', passage: 1 },
          { id: 'p2', type: 'word', passage: 2 },
          { id: 'p3', type: 'word', passage: 3 },
        ],
      },
    ],
  };
  const deleted = (ids) => ({
    ...emptyState('demo'),
    suspended: Object.fromEntries(ids.map((id) => [id, { at: T.toISOString(), by: 'delete' }])),
  });

  it('counts waiting siblings without changing which cards start today', () => {
    const state = deleted(['p1']);
    const paused = engine.buildQueue(mcd, state, T, 0);
    const ready = engine.buildQueue(mcd, state, T, 15);
    expect(paused).toMatchObject({ active: 2, unseen: 2, queue: [] });
    expect(ready).toMatchObject({ active: 2, unseen: 2, queue: ['p2'] });
    expect(ready.unseen - ready.fresh.length).toBe(1);
    const first = engine.buildQueue(mcd, emptyState('demo'), T, 15, {
      skip: engine.skipFor('read'),
    });
    expect(first).toMatchObject({ active: 3, unseen: 3, queue: ['p1'] });
    expect(engine.buildQueue(mcd, { ...state, groupsOff: ['g'] }, T, 15)).toMatchObject({
      active: 0,
      unseen: 0,
      queue: [],
    });
  });

  it('the next passage becomes the first, skipping the culled passage’s 字 cards', () => {
    expect(engine.buildQueue(mcd, deleted(['p1']), T, 5).fresh).toEqual(['p2']);
    expect(engine.buildQueue(mcd, deleted(['p1', 'p2']), T, 5).fresh).toEqual(['p3']);
  });

  it('a culled 字 card alone leaves its passage in place', () => {
    expect(engine.buildQueue(mcd, deleted(['p1k']), T, 5).fresh).toEqual(['p1']);
  });

  it('after a shown card the unlock test reads the last shown card, as before', () => {
    const s = grade(fsrsApi, scheduler, deleted(['p1k']), 'p1', RATINGS.good, T);
    const later = new Date(T.getTime() + 2 * DAY);
    expect(engine.buildQueue(mcd, s, later, 5).fresh).toEqual([]);
  });

  it('the sentence deck: deleting sentence 1 unseen introduces sentence 2', () => {
    expect(engine.buildQueue(deck, deleted(['c1']), T, 5).fresh).toEqual(['c2']);
  });
});

describe('kotoba player engine: 読んで思い出す leaves 字 cards out without touching them (A37)', () => {
  const mcd = {
    id: 'demo',
    groups: [{ id: 'g' }],
    words: [
      {
        id: 'w',
        group: 'g',
        cards: [
          { id: 'p1', type: 'word', passage: 1 },
          { id: 'p1k', type: 'kanji', passage: 1 },
          { id: 'p2', type: 'word', passage: 2 },
        ],
      },
    ],
  };
  const skip = engine.skipFor('read');
  const record = (over) => ({
    due: new Date(T.getTime() + 10 * DAY).toISOString(),
    stability: 20,
    difficulty: 5,
    elapsed_days: 20,
    scheduled_days: 20,
    reps: 3,
    lapses: 0,
    state: 2,
    last_review: new Date(T.getTime() - 20 * DAY).toISOString(),
    introducedAt: new Date(T.getTime() - 40 * DAY).toISOString(),
    ...over,
  });
  const settled = { ...emptyState('demo'), cards: { p1: record() } };

  it('only the read mode skips, and only 字 cards', () => {
    expect(engine.skipFor('self')).toBeNull();
    expect(engine.skipFor('choice')).toBeNull();
    expect([{ type: 'kanji' }, { type: 'word' }, {}].map((c) => skip(c))).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('a new 字 card is passed over: the next passage opens after the word card settles', () => {
    expect(engine.buildQueue(mcd, settled, T, 5).fresh).toEqual(['p1k']);
    expect(engine.buildQueue(mcd, settled, T, 5, { skip }).fresh).toEqual(['p2']);
  });

  it('a due 字 card waits in read mode and is due again in 穴埋め, its record untouched', () => {
    const s = { ...settled, cards: { ...settled.cards, p1k: record({ due: T.toISOString() }) } };
    const before = JSON.stringify(s);
    expect(engine.buildQueue(mcd, s, T, 0, { skip }).due).toEqual([]);
    expect(engine.buildQueue(mcd, s, T, 0).due).toEqual(['p1k']);
    expect(engine.dueCount(mcd, s, T, { skip })).toBe(0);
    expect(JSON.stringify(s)).toBe(before);
  });

  it('a 字 learning step does not come back into a read sitting', () => {
    const s = {
      ...settled,
      cards: { ...settled.cards, p1k: record({ state: 1, due: T.toISOString() }) },
    };
    expect(engine.learningSoon(mcd, s, T, 0, { skip })).toEqual([]);
    expect(engine.learningSoon(mcd, s, T, 0).map((x) => x.id)).toEqual(['p1k']);
  });
});

describe('kotoba player engine: lookups[] (the tap on the back, STANDARD A44) is capture, never evidence', () => {
  const tap = { cardId: 'c1', where: 'p', surface: '人口', key: 'word:人口', depth: 1 };

  it('a ledger from before the tap reads as no lookups; well-formed rows are kept, malformed ones dropped', () => {
    const old = { ...emptyState('demo') };
    delete old.lookups;
    expect(normalizeState(old, deck).lookups).toEqual([]);
    const row = [T.toISOString(), 'c1', 'd', '利息', 'deck:w', 2];
    const kept = normalizeState(
      {
        ...emptyState('demo'),
        lookups: [row, ['x'], [T.toISOString(), 'c1', 'q', 'a', '', 1], 'bad'],
      },
      deck,
    );
    expect(kept.lookups).toEqual([row]);
  });

  it('logLookup adds one row and leaves every scheduler key the same object', () => {
    const before = firstGood();
    const after = engine.logLookup(before, tap, T);
    expect(after.lookups).toEqual([[T.toISOString(), 'c1', 'p', '人口', 'word:人口', 1]]);
    for (const key of ['cards', 'log', 'groupsOff', 'suspended', 'repairs', 'repairLog'])
      expect(after[key]).toBe(before[key]);
    expect(engine.buildQueue(deck, after, T, 5)).toEqual(engine.buildQueue(deck, before, T, 5));
    expect(normalizeState(JSON.parse(JSON.stringify(after)), deck).lookups).toEqual(after.lookups);
  });

  it('keeps the last LOOKUP_KEEP rows', () => {
    let s = emptyState('demo');
    s = {
      ...s,
      lookups: Array.from({ length: engine.LOOKUP_KEEP }, () => [
        T.toISOString(),
        'c1',
        'p',
        'a',
        '',
        1,
      ]),
    };
    const next = engine.logLookup(s, { ...tap, surface: 'last' }, T);
    expect(next.lookups).toHaveLength(engine.LOOKUP_KEEP);
    expect(next.lookups.at(-1)[3]).toBe('last');
  });
});
