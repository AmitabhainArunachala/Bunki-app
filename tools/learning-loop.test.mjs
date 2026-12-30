/**
 * The learning loop (prototypes/corridor/modules/learning-loop.mjs): what it decides, what it may never do, and how it holds up
 * against simulated learners. Nothing here shows that a person learns more; that needs people.
 */
/* global URL */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import {
  createLearningLoop,
  parseEvent,
  RULES,
} from '../prototypes/corridor/modules/learning-loop.mjs';
import { compare, rng, runLearner } from './learning-loop-sim.mjs';
import { fakeDocument } from './support/fake-dom.mjs';
import { lessonWord } from '../prototypes/corridor/modules/word-guide.mjs';

const DAY = 86400000;
// 電話 and 電車 share 電=デン; a card rests on its reading and its meaning
const EDGES = {
  'word:電話@card': [
    ['word:電話@reading', 0.9],
    ['word:電話@meaning', 0.9],
  ],
  'word:電車@card': [
    ['word:電車@reading', 0.9],
    ['word:電車@meaning', 0.9],
  ],
  'word:電気@card': [
    ['word:電気@reading', 0.9],
    ['word:電気@meaning', 0.9],
  ],
  'word:電話@reading': [
    ['kanji:電=デン@reading', 0.7],
    ['kanji:話=ワ@reading', 0.7],
  ],
  'word:電車@reading': [
    ['kanji:電=デン@reading', 0.7],
    ['kanji:車=シャ@reading', 0.7],
  ],
  'word:電気@reading': [
    ['kanji:電=デン@reading', 0.7],
    ['kanji:気=キ@reading', 0.7],
  ],
};
const graph = { parts: (id) => (EDGES[id] || []).map(([node, need]) => ({ node, need })) };
const PLACES = ['plain', 'here', 'there', 'elsewhere', 'far'];
const make = (over = {}) =>
  createLearningLoop({
    graph,
    activities: () => [{ id: 'ask', guess: 0.05, seconds: 8, places: PLACES }],
    methods: () => [{ id: 'show' }, { id: 'try' }],
    dayOf: (at) => Math.floor(at / DAY),
    ...over,
  });
let made = 0;
const answer = (day, node, ok, more = {}) => ({
  id: `e${String((made += 1)).padStart(5, '0')}`,
  at: day * DAY + made,
  type: 'answer',
  node,
  ok,
  help: 'none',
  place: 'plain',
  ...more,
});
const taught = (day, node, method = 'show') => ({
  id: `e${String((made += 1)).padStart(5, '0')}`,
  at: day * DAY + made,
  type: 'taught',
  node,
  method,
});
/** A state in a fixed order, empty counts left out, short enough to compare. */
const plain = (state) => {
  const tidy = (v) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
    if (v.n === 0) return undefined;
    const rows = Object.keys(v)
      .sort()
      .map((k) => [k, tidy(v[k])])
      .filter(([, x]) => x !== undefined);
    return rows.length ? Object.fromEntries(rows) : undefined;
  };
  const nodes = [...state.nodes]
    .map(([id, n]) => [
      id,
      n.own.map((e) => e.id),
      n.taught.map((e) => e.id),
      n.hints.map((h) => h.id),
    ])
    .filter(([, ...lists]) => lists.some((l) => l.length))
    .sort();
  const { tally, base, links, rate } = state;
  return JSON.stringify([[...state.open].sort(), tidy({ tally, base, links, rate }), nodes]);
};
const same = (a, b) => expect(plain(a) === plain(b)).toBe(true);

describe('the eight steps', () => {
  it('goes from a failed word down to the one reading that was missing, back up, and proves it somewhere new', () => {
    const loop = make();
    const state = loop.empty();
    const did = [];
    // this learner knows everything except 電=デン, until it is taught
    let knows = false;
    const holds = (id) =>
      id !== 'kanji:電=デン@reading' &&
      (EDGES[id] || []).every(([p]) => (p === 'kanji:電=デン@reading' ? knows : knows || holds(p)));
    loop.apply(state, answer(1, 'word:電話@card', false));
    // 2 · every explanation is on the table: both halves, the word itself, and a slip
    expect(
      loop
        .blame(state, 'word:電話@card')
        .map((c) => c.cause)
        .sort(),
    ).toEqual(['itself', 'part', 'part', 'slip']);
    for (let i = 0; i < 20; i += 1) {
      const step = loop.next(state, DAY + 60000 * (i + 1));
      if (!step) break;
      did.push(`${step.do} ${step.node}`);
      if (step.do === 'teach') {
        loop.apply(state, taught(1, step.node, step.method));
        if (step.node === 'kanji:電=デン@reading') knows = true;
      } else
        loop.apply(
          state,
          answer(1, step.node, step.node === 'kanji:電=デン@reading' ? knows : holds(step.node), {
            place: step.place,
          }),
        );
    }
    const at = (what) => did.indexOf(what);
    // 3 · asked, not assumed   4 · one level further down   5 · mended there, then back to the word that failed
    expect(at('ask word:電話@reading')).toBeGreaterThanOrEqual(0);
    expect(at('teach kanji:電=デン@reading')).toBeGreaterThan(at('ask word:電話@reading'));
    expect(at('return word:電話@card')).toBeGreaterThan(at('teach kanji:電=デン@reading'));
    expect(did.filter((d) => d === 'teach kanji:話=ワ@reading')).toEqual([]);
    // 6 · right on the same day closes nothing; on a later day, somewhere new, it does
    expect(loop.isOpen(state, 'word:電話@card')).toBe(true);
    const prove = loop.next(state, 3 * DAY);
    expect(prove.do).toBe('prove');
    const met = state.nodes.get(prove.node).own.map((e) => e.place);
    expect(met).not.toContain(prove.place);
    loop.apply(state, answer(3, 'word:電話@card', true, { place: 'far' }));
    expect(loop.isOpen(state, 'word:電話@card')).toBe(false);
  });

  it('asks before it teaches when it is not sure, and says how sure it is', () => {
    const loop = make();
    const state = loop.replay([answer(1, 'word:電話@card', false)]);
    const step = loop.next(state, DAY + 9e6);
    expect(step.do).toBe('ask');
    for (const c of step.causes) expect(c.p).toBeLessThan(1);
  });

  it('puts a cause shared by several failures before the newest single one', () => {
    const loop = make();
    const events = ['電話', '電車', '電気'].flatMap((w) => [
      answer(1, `word:${w}@card`, false),
      answer(1, `word:${w}@reading`, false),
      answer(1, `word:${w}@meaning`, true),
    ]);
    const state = loop.replay(events);
    const [first] = loop.shared(state);
    expect(first.node).toBe('kanji:電=デン@reading');
    expect(new Set(first.under.map((n) => n.split('@')[0])).size).toBe(3);
    // the other kanji each stand in one of the words only
    expect(loop.shared(state).map((r) => r.node)).not.toContain('kanji:話=ワ@reading');
    expect(loop.next(state, DAY + 9e6).node).toBe('kanji:電=デン@reading');
  });

  it('answers that show a part is there take it off the list of causes', () => {
    const loop = make();
    const miss = answer(1, 'word:電話@card', false);
    const p = (events) =>
      loop.blame(loop.replay(events), 'word:電話@card').find((c) => c.node === 'word:電話@reading')
        .p;
    expect(p([miss, answer(1, 'word:電話@reading', true, { place: 'here' })])).toBeLessThan(
      p([miss]) / 3,
    );
  });
});

describe('what it may never do', () => {
  const log = () => {
    const roll = rng(11);
    const ids = Object.keys(EDGES).concat('kanji:電=デン@reading', 'kanji:車=シャ@reading');
    return Array.from({ length: 160 }, (_, i) => {
      const id = ids[Math.floor(roll() * ids.length)];
      return roll() < 0.2
        ? taught(Math.floor(i / 8), id, roll() < 0.5 ? 'show' : 'try')
        : answer(Math.floor(i / 8), id, roll() < 0.6, {
            place: PLACES[Math.floor(roll() * 5)],
            help: roll() < 0.1 ? 'hint' : 'none',
          });
    });
  };
  const shuffled = (list, seed) => {
    const roll = rng(seed);
    return list
      .map((v) => [roll(), v])
      .sort((a, b) => a[0] - b[0])
      .map(([, v]) => v);
  };

  it('an answer taken back leaves no trace, in the state or in the next decision', () => {
    const loop = make();
    const events = log();
    const [gone, ...rest] = shuffled(events, 3);
    const kept = events.filter((e) => e !== gone && rest.includes(e));
    const never = loop.replay(kept);
    const withdrawn = events.reduce(loop.apply, loop.empty());
    loop.apply(withdrawn, { id: 'w1', at: 99 * DAY, type: 'withdrawn', of: gone.id });
    same(withdrawn, never);
    expect(loop.next(withdrawn, 100 * DAY)).toEqual(loop.next(never, 100 * DAY));
    // and the same when the withdrawal arrives before the answer does
    const early = [{ id: 'w1', at: 99 * DAY, type: 'withdrawn', of: gone.id }, ...events].reduce(
      loop.apply,
      loop.empty(),
    );
    same(early, never);
  });

  it('a preference for a way of teaching is given up when the evidence for it is withdrawn', () => {
    const loop = make({ rules: { trials: 3 } });
    const events = [];
    for (let i = 0; i < 12; i += 1) {
      const node = `word:w${i}@reading`;
      const good = i % 2 === 0;
      events.push(taught(1, node, good ? 'try' : 'show'), answer(5, node, good, { place: 'far' }));
    }
    const state = loop.replay(events);
    expect(loop.verdict(state, 'word@reading', ['show', 'try']).best).toBe('try');
    events
      .filter((e) => e.type === 'answer')
      .forEach((e, i) =>
        loop.apply(state, { id: `w${i}`, at: 9 * DAY, type: 'withdrawn', of: e.id }),
      );
    expect(loop.verdict(state, 'word@reading', ['show', 'try']).best).toBe(null);
    expect(loop.results(state)).toEqual({});
  });

  it('entries may arrive in any order, twice, or all at once', () => {
    const loop = make();
    const events = log();
    const want = loop.replay(events);
    for (const seed of [1, 2, 3])
      same(shuffled(events, seed).reduce(loop.apply, loop.empty()), want);
    same([...events, ...events].reduce(loop.apply, loop.empty()), want);
  });

  it('two learners share nothing', () => {
    const loop = make();
    const a = loop.replay(log());
    const before = plain(a);
    const b = loop.empty();
    for (const e of log())
      loop.apply(b, { ...e, id: `b${e.id}`, ...(e.type === 'answer' ? { ok: !e.ok } : {}) });
    expect(plain(a) === before).toBe(true);
    expect(plain(b) === before).toBe(false);
  });

  it('no belief falls because time has passed', () => {
    const loop = make();
    const state = loop.replay(log());
    const now = [...state.nodes.keys()].map((id) => loop.belief(state, id));
    loop.next(state, 20 * DAY);
    loop.next(state, 4000 * DAY);
    expect([...state.nodes.keys()].map((id) => loop.belief(state, id))).toEqual(now);
  });

  describe('a study clock that rejects non-finite timestamps', () => {
    const loop = make({ dayOf: (at) => new Date(at).toISOString().slice(0, 10) });
    const node = 'word:電話@meaning';

    it('weighs an answer given without help', () => {
      const state = loop.replay([answer(1, node, true)]);
      expect(loop.belief(state, node)).toBeGreaterThan(loop.belief(loop.empty(), node));
    });

    it('lets a later unaided whole settle an earlier miss on its part', () => {
      const whole = answer(2, 'word:電話@card', true);
      const state = loop.replay([answer(1, node, false), whole]);
      expect(loop.settledAt(state, node)).toBe(whole.at);
    });

    it('offers proof on a later day when there was no help', () => {
      const state = loop.replay([answer(1, node, false), answer(1, node, true, { place: 'here' })]);
      expect(loop.next(state, 2 * DAY)).toMatchObject({ do: 'prove', node });
    });

    it('can consider an earlier unaided success when diagnosing a miss', () => {
      const state = loop.replay([answer(1, node, true), answer(2, node, false)]);
      expect(loop.blame(state, node)).toEqual(
        expect.arrayContaining([expect.objectContaining({ cause: 'itself', node })]),
      );
    });
  });

  it('writes no grade and no date, reads no clock, calls no model and keeps nothing', () => {
    const code = readFileSync(
      new URL('../prototypes/corridor/modules/learning-loop.mjs', import.meta.url),
      'utf8',
    ).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gmu, '');
    expect(code).not.toMatch(
      /Date\b|Math\.random|fetch|localStorage|indexedDB|\bimport\b|revlog|stability|\bdue\b/u,
    );
    const loop = make();
    const state = loop.replay(log());
    const before = plain(state);
    loop.next(state, 30 * DAY);
    loop.shared(state);
    expect(plain(state) === before).toBe(true);
  });

  it('ends, even on a map that goes round in circles', () => {
    const ring = {
      parts: (id) =>
        ({
          'word:a@card': [{ node: 'word:b@card', need: 0.9 }],
          'word:b@card': [{ node: 'word:c@card', need: 0.9 }],
          'word:c@card': [{ node: 'word:a@card', need: 0.9 }],
        })[id] || [],
    };
    const loop = make({ graph: ring });
    const state = loop.replay(['a', 'b', 'c'].map((w) => answer(1, `word:${w}@card`, false)));
    expect(loop.next(state, DAY + 9e6)).not.toBe(null);
  });

  it('leaves a thing alone after it has failed three times in a day', () => {
    const loop = make({ graph: { parts: () => [] } });
    const state = loop.replay(
      Array.from({ length: RULES.rest }, () => answer(1, 'word:x@meaning', false)),
    );
    expect(loop.next(state, DAY + 9e6)).toBe(null);
    expect(loop.next(state, 2 * DAY)).not.toBe(null);
  });

  it('a whole is not proved on the day one of its parts was shown, and is once it stands alone on a later day', () => {
    const loop = make();
    const reading = 'kanji:電=デン@reading';
    const log = [
      answer(1, 'word:電話@reading', false),
      taught(3, reading, 'show'),
      answer(3, 'word:電話@reading', true, { place: 'line1' }),
    ];
    const state = loop.replay(log);
    expect(loop.isOpen(state, 'word:電話@reading')).toBe(true);
    // the same log in any order, and without the teaching, tells the same story
    expect(loop.isOpen(loop.replay([...log].reverse()), 'word:電話@reading')).toBe(true);
    const late = loop.replay([log[0], log[2]]);
    expect(loop.isOpen(late, 'word:電話@reading')).toBe(false);
    loop.apply(late, log[1]);
    expect(loop.isOpen(late, 'word:電話@reading')).toBe(true);
    loop.apply(late, { v: 1, id: 'gone', type: 'withdrawn', at: 9 * DAY, of: log[1].id });
    expect(loop.isOpen(late, 'word:電話@reading')).toBe(false);
    loop.apply(state, answer(5, 'word:電話@reading', true, { place: 'line2' }));
    expect(loop.isOpen(state, 'word:電話@reading')).toBe(false);
  });

  it('and leaves a part alone the same way, however often the word it belongs to comes back', () => {
    const loop = make();
    const state = loop.replay([answer(1, 'word:電話@card', false)]);
    const failed = {};
    for (let i = 0; i < 60; i += 1) {
      const step = loop.next(state, DAY + 60000 * (i + 1));
      if (!step) break;
      if (step.do === 'teach') loop.apply(state, taught(1, step.node, step.method));
      loop.apply(state, answer(1, step.node, false, { place: step.place || 'plain' }));
      failed[step.node] = (failed[step.node] || 0) + 1;
    }
    expect(Math.max(...Object.values(failed))).toBeLessThanOrEqual(RULES.rest);
    expect(loop.next(state, DAY + 5e7)).toBe(null);
  });

  it('never proves a thing where it was already met, with help, or on the day of the help', () => {
    const loop = make();
    const open = (events) => loop.isOpen(loop.replay(events), 'word:x@meaning');
    const miss = answer(1, 'word:x@meaning', false);
    expect(open([miss, answer(4, 'word:x@meaning', true)])).toBe(true);
    expect(open([miss, answer(4, 'word:x@meaning', true, { place: 'far', help: 'hint' })])).toBe(
      true,
    );
    expect(
      open([
        miss,
        taught(4, 'word:x@meaning'),
        answer(4, 'word:x@meaning', true, { place: 'far' }),
      ]),
    ).toBe(true);
    expect(open([miss, answer(4, 'word:x@meaning', true, { place: 'far' })])).toBe(false);
  });

  it('does not come back the same day to what was just answered right with help', () => {
    const loop = make({ graph: { parts: () => [] } });
    const [first, second] = ['word:電圧@card', 'word:電池@card'];
    const state = loop.replay([
      answer(1, second, false),
      answer(2, first, false),
      answer(3, first, false),
    ]);
    const evening = 3 * DAY + 9e6;
    for (let i = 0; loop.next(state, evening)?.node === first && i < 2; i += 1) {
      const step = loop.next(state, evening);
      if (step.do === 'teach') loop.apply(state, taught(3, first, step.method));
      loop.apply(state, answer(3, first, true, { help: 'hint', place: step.place || 'here' }));
    }
    expect(loop.next(state, evening)?.node).toBe(second);
    loop.apply(state, answer(3, second, true, { help: 'hint', place: 'here' }));
    expect(loop.next(state, evening)).toBe(null);
    expect(loop.isOpen(state, first)).toBe(true);
    expect(loop.next(state, 4 * DAY).node).toBe(first);
    // missed again after the helped answer: worth another look the same day
    loop.apply(state, answer(3, first, false, { place: 'there' }));
    expect(loop.next(state, evening).node).toBe(first);
  });

  it('a part that waits for tomorrow does not silence the other causes of the same miss', () => {
    const loop = make();
    const whole = 'word:電話@reading';
    for (const [resting] of EDGES[whole]) {
      const state = loop.replay([
        answer(3, resting, true, { help: 'hint', place: 'here' }),
        answer(3, whole, false),
      ]);
      const step = loop.next(state, 3 * DAY + 9e6);
      expect(step?.path[0]).toBe(whole);
      expect(step.node).not.toBe(resting);
    }
  });

  it('a part that has failed three times today does not hide the cause beside it', () => {
    const loop = make();
    const [whole, spent] = ['word:電話@reading', 'kanji:電=デン@reading'];
    const state = loop.replay([
      answer(3, whole, false),
      ...[1, 2, 3].map(() => answer(3, spent, false)),
    ]);
    expect(loop.next(state, 3 * DAY + 9e6)).toMatchObject({ node: 'kanji:話=ワ@reading' });
  });

  it('the whole is not asked again today while its likely cause only rests', () => {
    const loop = make();
    const [whole, spent, beside] = [
      'word:電話@reading',
      'kanji:電=デン@reading',
      'kanji:話=ワ@reading',
    ];
    const state = loop.replay([
      answer(3, whole, false),
      ...[1, 2, 3].map(() => answer(3, spent, false)),
      answer(3, beside, true, { place: 'here' }),
    ]);
    expect(loop.next(state, 3 * DAY + 9e6)).toBe(null);
    expect(loop.next(state, 4 * DAY)).not.toBe(null);
  });

  it.each([1, 9, 10, 11, 99, 100])(
    'a miss right after a helped answer at the same moment is seen, from row %i of the log',
    (row) => {
      const loop = make({ graph: { parts: () => [] } });
      const at = 3 * DAY;
      const helped = {
        ...answer(3, 'word:電@card', true, { help: 'hint' }),
        id: `o${row - 1}`,
        at,
      };
      const missed = { ...answer(3, 'word:電@card', false), id: `o${row}`, at };
      for (const events of [
        [helped, missed],
        [missed, helped],
      ]) {
        expect(loop.next(loop.replay(events), at + 1)?.node).toBe('word:電@card');
        const state = loop.empty();
        for (const event of events) loop.apply(state, event);
        expect(loop.next(state, at + 1)?.node).toBe('word:電@card');
        same(state, loop.replay(events));
      }
    },
  );

  it('an evening of right answers ends, although every reading was shown that day', () => {
    const loop = make();
    const cards = ['電話', '電車', '電気'].map((w) => `word:${w}@card`);
    const state = loop.replay(cards.flatMap((id) => [answer(1, id, false), answer(3, id, false)]));
    const asked = {};
    let step;
    for (let i = 0; i < 40 && (step = loop.next(state, 3 * DAY + 9e6)); i += 1) {
      if (step.do === 'teach') loop.apply(state, taught(3, step.node, step.method));
      loop.apply(state, answer(3, step.node, true, { help: 'hint', place: step.place || 'here' }));
      asked[step.node] = (asked[step.node] || 0) + 1;
    }
    expect(step).toBe(null);
    expect(Math.max(...Object.values(asked))).toBe(1);
    expect(loop.next(state, 4 * DAY)).not.toBe(null);
  });

  it('refuses an entry that does not say what it is', () => {
    for (const bad of [
      null,
      {},
      { id: 'a', at: 1, type: 'answer', node: 'word:x@card', ok: 1, help: 'none', place: 'p' },
      { id: 'a', at: 1, type: 'answer', node: '電話', ok: true, help: 'none', place: 'p' },
      { id: 'a', at: 1, type: 'taught', node: 'word:x@card' },
    ])
      expect(() => parseEvent(bad)).toThrow(/learning event/u);
  });
});

describe('learning to teach', () => {
  it('judges a way of teaching by the first unaided answer on a later day in a new place, and by nothing else', () => {
    const loop = make();
    const node = 'word:x@reading';
    const tally = (events) => loop.results(loop.replay(events))['word@reading'];
    expect(tally([taught(1, node), answer(1, node, true, { place: 'far' })])).toBe(undefined);
    expect(tally([taught(1, node), answer(3, node, true, { place: 'far', help: 'hint' })])).toBe(
      undefined,
    );
    expect(
      tally([
        answer(0, node, false, { place: 'far' }),
        taught(1, node),
        answer(3, node, true, { place: 'far' }),
      ]),
    ).toBe(undefined);
    expect(
      tally([taught(1, node), taught(2, node, 'try'), answer(3, node, true, { place: 'far' })]),
    ).toEqual({ try: { ok: 1, n: 1 } });
    expect(
      tally([
        taught(1, node),
        answer(3, node, false, { place: 'far' }),
        answer(4, node, true, { place: 'here' }),
      ]),
    ).toEqual({ show: { ok: 0, n: 1 } });
  });

  it('comes to prefer what holds later over what looks good the same day', () => {
    let recall = 0;
    let all = 0;
    for (let seed = 1; seed <= 6; seed += 1) {
      const r = runLearner({
        world: 'fits',
        level: 'middle',
        policy: 'loop',
        seed: 7000 + seed,
        days: 60,
      });
      const late = [...r.state.entries.values()].filter((e) => e.type === 'taught').slice(-60);
      recall += late.filter((e) => e.method === 'recall').length;
      all += late.length;
    }
    expect(recall / all).toBeGreaterThan(0.55);
  }, 30000);

  it('claims no best way when two ways do equally well', () => {
    let claimed = 0;
    for (let seed = 1; seed <= 40; seed += 1) {
      const loop = make();
      const roll = rng(seed);
      const events = Array.from({ length: 40 }, (_, i) => [
        taught(1, `word:s${seed}n${i}@reading`, i % 2 ? 'show' : 'try'),
        answer(4, `word:s${seed}n${i}@reading`, roll() < 0.6, { place: 'far' }),
      ]).flat();
      if (loop.verdict(loop.replay(events), 'word@reading', ['show', 'try']).best) claimed += 1;
    }
    expect(claimed).toBeLessThanOrEqual(6);
  });

  it('the results of others open the choice but cannot outvote a learner', () => {
    const pool = { 'word@reading': { show: { ok: 9000, n: 10000 }, try: { ok: 1000, n: 10000 } } };
    const loop = make({ pool });
    const events = Array.from({ length: 40 }, (_, i) => [
      taught(1, `word:n${i}@reading`, i % 2 ? 'show' : 'try'),
      answer(4, `word:n${i}@reading`, i % 2 === 0, { place: 'far' }),
    ]).flat();
    expect(loop.verdict(loop.replay(events), 'word@reading', ['show', 'try']).best).toBe('try');
  });
});

describe('what a fresh pair of eyes found', () => {
  const taught = (day, node) => ({
    id: `t${String((made += 1)).padStart(5, '0')}`,
    at: day * DAY + made,
    type: 'taught',
    node,
    method: 'show',
  });
  const SOUND = 'kanji:電=デン@reading';
  it('showing a word shows its reading and its kanji: neither is proved the same day', () => {
    const loop = make();
    const missed = answer(90, SOUND, false, { place: 'here' });
    const shown = taught(95, 'word:電話@card');
    const right = answer(95, SOUND, true, { place: 'there' });
    expect(loop.isOpen(loop.replay([missed, right]), SOUND)).toBe(false);
    const state = loop.replay([missed, shown, right]);
    expect(loop.isOpen(state, SOUND)).toBe(true);
    // on a later day it counts, and so it does when the teaching is taken back
    const later = answer(96, SOUND, true, { place: 'far' });
    expect(loop.isOpen(loop.replay([missed, shown, right, later]), SOUND)).toBe(false);
    loop.apply(state, { id: 'w1', at: 97 * DAY, type: 'withdrawn', of: shown.id });
    expect(loop.isOpen(state, SOUND)).toBe(false);
  });
  it('the parts of a word that was just shown are not offered as proof that day', () => {
    const loop = make();
    const state = loop.replay([
      answer(90, SOUND, false, { place: 'here' }),
      answer(91, SOUND, true, { place: 'here' }),
      taught(95, 'word:電話@card'),
    ]);
    expect(loop.next(state, 95 * DAY + 5000)).toBeNull();
    expect(loop.next(state, 96 * DAY + 5000)).toMatchObject({ do: 'prove', node: SOUND });
  });
  it('help from a whole is the same in any order of arrival', () => {
    const loop = make();
    const log = [
      answer(90, SOUND, false, { place: 'here' }),
      answer(91, 'word:電車@card', false),
      taught(95, 'word:電話@card'),
      answer(95, SOUND, true, { place: 'there' }),
      answer(95, 'word:電車@card', true, { place: 'there' }),
      taught(96, 'word:電気@card'),
      answer(97, 'word:電車@card', true, { place: 'far' }),
    ];
    const open = (events) => [...events.reduce(loop.apply, loop.empty()).open].sort();
    const roll = rng(5);
    const whole = [...loop.replay(log).open].sort();
    for (let i = 0; i < 60; i += 1) expect(open([...log].sort(() => roll() - 0.5))).toEqual(whole);
  });
  it('any number of difficulties nothing can be done about here take nobody’s place', () => {
    const loop = make({
      activities: (id) =>
        id.startsWith('grammar:') ? [] : [{ id: 'ask', guess: 0.05, seconds: 8, places: PLACES }],
      methods: (id) => (id.startsWith('grammar:') ? [] : [{ id: 'show' }]),
    });
    const log = [answer(80, 'word:電話@card', false)];
    for (let i = 0; i < 40; i += 1) log.push(answer(90, `grammar:g${i}@card`, false));
    for (let i = 0; i < 40; i += 1) {
      log.push(answer(85, `grammar:h${i}@card`, false), answer(91, `grammar:h${i}@card`, true));
    }
    expect(loop.next(loop.replay(log), 95 * DAY)?.root).toBe('word:電話@card');
  });
});

describe('a miss that ordinary reviews have made good', () => {
  const CARD = 'word:電話@card';
  const review = (day, ok = true, more = {}) => answer(day, CARD, ok, { place: 'review', ...more });
  const open = (events, id = CARD) => make().isOpen(make().replay(events), id);
  it('is closed by three unaided right answers on three later days, though every review is the same place', () => {
    const missed = [review(0), review(3, false)];
    expect(open([...missed, review(4), review(7)])).toBe(true);
    const log = [...missed, review(4), review(7), review(15)];
    expect(open(log)).toBe(false);
    const loop = make();
    const state = loop.replay(log);
    expect(loop.settledAt(state, CARD)).toBe(log.at(-1).at);
    expect(loop.next(state, 40 * DAY)).toBeNull();
    // the next miss opens it again, and the days before it count for nothing
    loop.apply(state, review(41, false));
    loop.apply(state, review(42));
    expect(loop.isOpen(state, CARD)).toBe(true);
  });
  it('is not closed by answers of one day, with help, on the day of help, taken back, or only observed by a model', () => {
    const missed = review(3, false);
    const two = [missed, review(4), review(7)];
    const last = review(15);
    expect(open([...two, last])).toBe(false);
    for (const [why, more] of Object.entries({
      'the day of the miss itself': [review(3), review(3)],
      'a day that has counted already': [review(7), review(7)],
      'a hint': [review(15, true, { help: 'hint' })],
      'its reading shown on that day': [review(15, true, { readingShownAt: 15 * DAY })],
      'taught on that day': [taught(15, 'word:電話@reading'), review(15)],
      'one of its kanji taught on that day': [taught(15, 'kanji:電=デン@reading'), review(15)],
      'a model that heard it': [review(15, true, { observedOnly: true })],
      'an answer taken back': [last, { id: 'gone', at: 16 * DAY, type: 'withdrawn', of: last.id }],
    }))
      expect(open([...two, ...more]), why).toBe(true);
  });
  it('counts for the reading and the meaning the card asks for, and never for a kanji inside the word', () => {
    const log = [
      review(3, false),
      answer(3, 'word:電話@reading', false),
      answer(3, 'word:電話@meaning', false),
      answer(3, 'kanji:電=デン@reading', false),
      // the word had been met in review before, so no review of it is a new place
      review(1),
      review(4),
      review(7),
    ];
    for (const half of ['reading', 'meaning']) expect(open(log, `word:電話@${half}`)).toBe(true);
    log.push(review(15));
    for (const half of ['reading', 'meaning']) expect(open(log, `word:電話@${half}`)).toBe(false);
    expect(open([...log, review(30), review(60)], 'kanji:電=デン@reading')).toBe(true);
    // a card missed in between says nothing about which half it was: the days are counted anew
    const broken = [...log.slice(0, -1), review(8, false), review(9), review(15)];
    expect(open(broken, 'word:電話@meaning')).toBe(true);
  });
  it('is closed by reviews only: one lesson question or drill answered again and again is no review', () => {
    for (const place of ['plain', 'drill:kanji', 'lesson:first']) {
      const again = (day, ok = true) =>
        answer(day, 'word:電話@reading', ok, { place, guess: 0.25 });
      expect(
        open([again(0, false), again(1), again(2), again(3), again(9)], 'word:電話@reading'),
      ).toBe(true);
      // nor do they make up the third day between two reviews; a wrong one there still starts the count anew
      const mixed = [
        review(0),
        review(3, false),
        review(4),
        answer(5, CARD, true, { place }),
        review(7),
      ];
      expect(open([answer(1, CARD, true, { place }), ...mixed])).toBe(true);
      const wrong = [...mixed.slice(0, 3), answer(5, CARD, false, { place }), review(7), review(9)];
      expect(open(wrong)).toBe(true);
    }
  });
  it('no review of a word closes a miss of a kanji in it, not even the first review of that word or of another', () => {
    const DEN = 'kanji:電=デン@reading';
    const missed = answer(3, DEN, false, { place: '電車' });
    const other = (day) => answer(day, 'word:電気@card', true, { place: 'review' });
    expect(open([missed, review(4)], DEN)).toBe(true);
    expect(
      open([review(1), missed, review(4), review(5), review(9), other(9), other(12)], DEN),
    ).toBe(true);
    // asked for itself somewhere new, or needed in a word asked somewhere new, it is still proved
    expect(open([missed, review(4), answer(5, DEN, true, { place: '電気' })], DEN)).toBe(false);
    expect(open([missed, answer(5, 'word:電話@reading', true, { place: 'plain' })], DEN)).toBe(
      false,
    );
  });
  it('comes to the same whatever order the entries arrive in', () => {
    const loop = make();
    const roll = rng(4242);
    const log = [
      review(1),
      review(3, false),
      answer(3, 'word:電話@meaning', false),
      taught(4, 'word:電話@meaning'),
      review(4),
      review(5),
      review(8, false),
      review(9),
      review(12),
      answer(13, 'word:電話@meaning', true),
      review(20),
      review(33),
    ];
    log.push({ id: 'undo', at: 34 * DAY, type: 'withdrawn', of: log[8].id });
    const whole = loop.replay(log);
    for (let i = 0; i < 80; i += 1) {
      const state = [...log].sort(() => roll() - 0.5).reduce(loop.apply, loop.empty());
      same(state, whole);
      for (const id of [CARD, 'word:電話@meaning'])
        expect(loop.settledAt(state, id)).toBe(loop.settledAt(whole, id));
    }
  });
});

describe('against simulated learners', () => {
  const run = (world, level, policies) =>
    compare({ world, level, learners: 6, policies, from: 150001 });
  it.each(['beginner', 'middle', 'advanced'])(
    '%s: where difficulties rest on their parts it beats repeating what was missed, on words never practised too',
    (level) => {
      const { loop, again } = run('fits', level, ['loop', 'again']);
      expect(loop.practised).toBeGreaterThan(again.practised);
      expect(loop.unseen).toBeGreaterThan(again.unseen);
    },
    30000,
  );
  it.each(['fits', 'half', 'flat', 'wrongmap'])(
    '%s: its gain comes from the diagnosis, the same steps with a cause picked at random do worse',
    (world) => {
      const { loop, guess } = run(world, 'middle', ['loop', 'guess']);
      expect(loop.practised).toBeGreaterThan(guess.practised);
    },
    30000,
  );
  it('where nothing rests on anything it is worse than plain repetition: it belongs beside the reviews, not in their place', () => {
    const { loop, again } = run('flat', 'beginner', ['loop', 'again']);
    expect(loop.practised).toBeLessThan(again.practised);
    expect(Math.abs(loop.unseen - again.unseen)).toBeLessThan(0.05);
  }, 30000);
});

describe('replay after synchronization', () => {
  it.each(['base', 'tally', 'links'])(
    'late help removes the last %s counter as in full replay',
    (key) => {
      const loop = make();
      const word = 'word:電話@reading';
      const given = {
        base: [answer(2, word, true)],
        tally: [taught(1, word, 'try'), answer(2, word, true, { place: 'line1' })],
        links: [answer(1, word, true), answer(2, 'kanji:電=デン@reading', true)],
      }[key];
      const late = {
        id: 'tap',
        type: 'seen',
        at: 2 * DAY,
        node: key === 'links' ? 'word:電気@reading' : word,
      };
      const state = loop.replay(given);
      expect(Object.keys(state[key])).toHaveLength(1);
      loop.apply(state, late);
      const replayed = loop.replay([...given, late]);
      expect(replayed[key]).toEqual({});
      expect(state[key]).toEqual(replayed[key]);
    },
  );

  describe('a long log', () => {
    // parts that hardly matter, and a chain longer than the three layers one answer reaches
    const deep = {
      ...EDGES,
      'word:電話@meaning': [['kanji:電@meaning', 0.9]],
      'kanji:電=デン@reading': [['kanji:田@meaning', 0.3]],
      'kanji:電@meaning': [['kanji:雨@meaning', 0.9]],
      'kanji:雨@meaning': [['kanji:水@meaning', 0.9]],
      'kanji:話=ワ@reading': [['kanji:言@meaning', 0.3]],
    };
    const loop = make({
      graph: { parts: (id) => (deep[id] || []).map(([node, need]) => ({ node, need })) },
    });
    const nodes = [
      ...new Set(Object.entries(deep).flatMap(([id, below]) => [id, ...below.map(([p]) => p)])),
    ];
    /** `n` entries, six a day: answers with and without help, look-ups, teaching and things taken back */
    const logOf = (n, seed) => {
      const roll = rng(seed);
      const any = (list) => list[Math.floor(roll() * list.length)];
      const log = [];
      for (let i = 0; i < n; i += 1) {
        const day = 1 + Math.floor(i / 6);
        const kind = roll();
        if (kind < 0.15) log.push(taught(day, any(nodes), any(['show', 'try'])));
        else if (kind < 0.3)
          log.push({ id: `look${i}`, at: day * DAY + i, type: 'seen', node: any(nodes) });
        else if (kind < 0.35 && i)
          log.push({ id: `undo${i}`, at: day * DAY + i, type: 'withdrawn', of: any(log).id });
        else
          log.push(
            answer(day, any(nodes), roll() < 0.6, {
              place: any(PLACES),
              help: any(['none', 'none', 'none', 'hint', 'shown']),
            }),
          );
      }
      return log;
    };
    it('gives the same read in parts of any size, at once, or entry by entry', () => {
      const log = logOf(600, 29);
      const whole = loop.replay(log);
      expect(whole.open.size).toBeGreaterThan(3);
      expect(log.reduce(loop.apply, loop.empty())).toEqual(whole);
      for (const most of [1, 7, 100, 5000]) {
        const parts = loop.replaying(log, most);
        let pauses = 0;
        let part = parts.next();
        for (; !part.done; part = parts.next()) {
          pauses += 1;
          // an answer in another state between two parts is worked out there and then
          expect(loop.apply(loop.empty(), answer(1, nodes[0], false)).open.size).toBe(1);
        }
        expect(pauses > 0).toBe(most < 5000);
        expect(part.value).toEqual(whole);
        expect([...part.value.open]).toEqual([...whole.open]);
      }
    });
    it('puts a log in order a part at a time, and starts again in parts when an answer is disputed', () => {
      const log = logOf(600, 31).reverse();
      const pausesOf = (events) => {
        const { sort } = Array.prototype;
        let longest = 0;
        const spy = vi.spyOn(Array.prototype, 'sort').mockImplementation(function (by) {
          longest = Math.max(longest, this.length);
          return sort.call(this, by);
        });
        const parts = loop.replaying(events, 50);
        let pauses = 0;
        let part = parts.next();
        for (; !part.done; part = parts.next()) pauses += 1;
        spy.mockRestore();
        expect(longest).toBeLessThanOrEqual(50);
        expect(part.value).toEqual(loop.replay(events));
        return pauses;
      };
      const plain = pausesOf(log);
      const one = log.find((e) => e.type === 'answer');
      expect(pausesOf([...log, { ...one, ok: !one.ok }])).toBeGreaterThan(plain);
    });
    /** without the empty shell of a thing whose only answer was taken back */
    const filled = (state) => ({
      ...state,
      nodes: new Map(
        [...state.nodes].filter(([, n]) => Object.values(n).some((list) => list?.length)),
      ),
    });
    it('help that arrives late takes back a proof below the layers it is filed on', () => {
      const missed = answer(1, 'kanji:水@meaning', false);
      const right = answer(5, 'kanji:雨@meaning', true, { place: 'far' });
      const state = [missed, right].reduce(loop.apply, loop.empty());
      expect(loop.isOpen(state, missed.node)).toBe(false);
      // the word was shown just before the kanji was answered: four layers above what had been missed
      const shown = { ...taught(5, 'word:電話@card'), at: right.at - 1 };
      loop.apply(state, shown);
      expect(loop.isOpen(state, missed.node)).toBe(true);
      expect(state).toEqual(loop.replay([missed, right, shown]));
    });
    it('gives the same in any order of arrival, at every moment on the way', () => {
      for (let seed = 1; seed <= 12; seed += 1) {
        const roll = rng(seed);
        const log = logOf(90, seed)
          .map((e) => [roll(), e])
          .sort(([a], [b]) => a - b)
          .map(([, e]) => e);
        const state = loop.empty();
        log.forEach((event, i) => {
          loop.apply(state, event);
          const fresh = loop.replay(log.slice(0, i + 1));
          expect(filled(state)).toEqual(filled(fresh));
          expect(loop.next(state, 20 * DAY)).toEqual(loop.next(fresh, 20 * DAY));
          expect(loop.shared(state)).toEqual(loop.shared(fresh));
        });
      }
    });
  });

  it('removes the last rate counter when the only answer is withdrawn', () => {
    const loop = make();
    const one = answer(1, 'word:電話@reading', true);
    const state = loop.replay([one]);
    loop.apply(state, { id: 'undo-only', type: 'withdrawn', of: one.id, at: 2 * DAY });
    expect(state.rate).toEqual(loop.replay([]).rate);
  });

  it('quarantines conflicting identities without counting either version or losing a separate answer', () => {
    const loop = make();
    const miss = answer(1, 'word:電話@reading', false);
    const hit = { ...miss, ok: true };
    const keep = answer(2, 'word:電車@reading', true);
    const expected = loop.replay([keep]);
    for (const rows of [
      [miss, keep, hit, miss],
      [hit, keep, miss, hit],
    ]) {
      const live = rows.reduce(loop.apply, loop.empty());
      expect(live.rate).toEqual(expected.rate);
      expect(live).toEqual(loop.replay(rows));
      same(live, expected);
    }
    const withdrawal = { id: 'withdrawal', type: 'withdrawn', at: 3 * DAY, of: keep.id };
    const conflict = { ...withdrawal, of: miss.id };
    const log = [keep, withdrawal, conflict, withdrawal];
    expect(log.reduce(loop.apply, loop.empty()).rate).toEqual(expected.rate);
    expect(loop.replay(log).rate).toEqual(expected.rate);
    expect(loop.replay([keep, { ...keep }])).toEqual(expected);
  });

  it('withdraws the same answer only once when two devices undo it', () => {
    const loop = make();
    const miss = answer(1, 'word:電話@reading', false);
    const kept = answer(1, 'word:電車@reading', true);
    const withdrawals = ['a', 'b'].map((id) => ({
      id,
      at: 2 * DAY,
      type: 'withdrawn',
      of: miss.id,
    }));
    const want = loop.replay([kept]);
    for (const rows of [
      [miss, kept, ...withdrawals],
      [...withdrawals, kept, miss],
      [withdrawals[1], miss, kept, withdrawals[0]],
    ]) {
      const state = rows.reduce(loop.apply, loop.empty());
      expect(state.rate).toEqual(want.rate);
      same(state, want);
      same(loop.replay(rows), want);
    }
  });
});

describe('fresh evidence at every level', () => {
  const word = 'word:電話@reading';
  const part = 'kanji:電=デン@reading';
  it('a correct answer with help uses up that place for proof and for teaching results', () => {
    const loop = make();
    const log = [
      answer(1, word, false),
      taught(2, word),
      answer(3, word, true, { help: 'hint', place: 'here' }),
      answer(4, word, true, { place: 'here' }),
    ];
    const state = loop.replay(log);
    expect(loop.isOpen(state, word)).toBe(true);
    expect(loop.results(state)).toEqual({});
    expect(loop.next(state, 5 * DAY).place).toBe('there');
    loop.apply(state, answer(5, word, true, { place: 'there' }));
    expect(loop.isOpen(state, word)).toBe(false);
    expect(loop.results(state)['word@reading'].show).toEqual({ ok: 1, n: 1 });
  });
  it('a repeated word in the same place cannot close its part, even after a late sync', () => {
    const loop = make();
    const first = answer(1, word, true);
    const miss = answer(2, part, false);
    const later = answer(3, word, true);
    const state = loop.replay([miss, later]);
    expect(loop.isOpen(state, part)).toBe(false);
    loop.apply(state, first);
    expect(loop.isOpen(state, part)).toBe(true);
    same(state, loop.replay([first, miss, later]));
    loop.apply(state, { id: 'remove', at: 4 * DAY, type: 'withdrawn', of: first.id });
    expect(loop.isOpen(state, part)).toBe(false);
  });
  it('help on a sibling disqualifies the whole as a witness, even if help arrives last', () => {
    const loop = make();
    const miss = answer(1, part, false);
    const hint = taught(2, 'kanji:話=ワ@reading');
    const hit = answer(2, word, true);
    const state = loop.replay([miss, hit]);
    loop.apply(state, hint);
    expect(loop.isOpen(state, part)).toBe(true);
    same(state, loop.replay([miss, hint, hit]));
    loop.apply(state, { id: 'undo-hint', at: 3 * DAY, type: 'withdrawn', of: hint.id });
    expect(loop.isOpen(state, part)).toBe(false);
  });
});

// Exercise the production callbacks with a queued record and no DOM.
function lessonHost(stubs) {
  const text = readFileSync(
    new URL('../prototypes/corridor/modules/study-host.mjs', import.meta.url),
    'utf8',
  );
  const source = text.slice(
    text.indexOf('let learningRoomHere'),
    text.indexOf('function renderCauseDoor'),
  );
  return vm.runInNewContext(source + '\nlearningRoom()', {
    createLearningRoom: (host) => host,
    lookup: () => null,
    lessonWord: () => null,
    sameSense: () => true,
    D: {},
    tx: null,
    el: null,
    ...stubs,
  });
}

it('a lost acknowledgement cannot append the same lesson answer twice', async () => {
  const answer = [101, 'lesson', 'word:電話', 1, 'loop|reading|-|plain'];
  const concurrent = [101, 'lesson', 'word:電車', 1, 'loop|reading|-|plain'];
  let latest = { obslog: [] },
    commit = 0;
  const host = lessonHost({
    commitStorePatch: async (produce) => {
      latest = { ...latest, ...produce(latest) };
      return ++commit > 1;
    },
  });
  expect(await host.save([answer])).toBe(false);
  latest = JSON.parse(JSON.stringify({ obslog: [...latest.obslog, concurrent] }));
  expect(await host.save([answer])).toBe(true);
  expect(latest).toEqual({ obslog: [answer, concurrent] });
});

it('respects hidden assessments and listed alternate answers before inferring a miss', () => {
  const attempt = (attemptId) => ({
    attemptId,
    form: { id: 'f' },
    evidence: ['other', 'listed'].map((optionId) => ({
      outcome: 'incorrect',
      item: { id: 'i' },
      response: { optionId },
    })),
  });
  const S = { assessmentLearning: { followups: [attempt('hidden'), attempt('visible')] } };
  const data = { S, assessmentAttemptVisible: (id) => id !== 'hidden' };
  const controller = {
    assessmentListedReading: (form, item, response) =>
      form.id === 'f' && item.id === 'i' && response.optionId === 'listed',
  };
  const host = lessonHost({ ...data, assessmentV2Module: controller });
  const evidence = host.record().assessmentLearning.followups;
  expect(evidence.map((f) => f.attemptId)).toEqual(['visible']);
  expect(evidence[0].evidence.map((e) => e.response.optionId)).toEqual(['other']);
  expect(
    lessonHost({ ...data, assessmentV2Module: null }).record().assessmentLearning?.followups ?? [],
  ).toHaveLength(0);
  expect(S.assessmentLearning.followups[1].evidence).toHaveLength(2);
});

it('keeps the verified occurrence when a word also appears inside another word', () => {
  const cut = ['公園', 'で', '園', 'の人に会う。'];
  const tokens = cut.map((s) => ({ s }));
  const wordExamples = () => [0, 2, -1].map((targetOffset) => ({ tokens, targetOffset }));
  const lookup = () => ({ r: 'えん' });
  expect(lessonHost({ wordExamples, lookup, kataToHira: String }).sentences('園')).toEqual([
    { ja: '公園で園の人に会う。', en: '', at: 3, cut, ex: { tokens, targetOffset: 2 } },
  ]);
});

it('a sentence that prints the reading beside its word is not asked about that word', () => {
  const line = (...cut) => ({ tokens: cut.map((s) => ({ s })), targetOffset: cut.indexOf('拙速') });
  const wordExamples = () => [
    line('拙速', '（', 'せっ', 'そく', '）', 'な', '選出', 'だ', '。'),
    line('それ', 'は', '拙速', 'に', 'すぎる', '。'),
  ];
  const host = lessonHost({ wordExamples, lookup: () => ({ r: 'せっそく' }), kataToHira: String });
  expect(host.sentences('拙速').map((s) => s.ja)).toEqual(['それは拙速にすぎる。']);
});

it('a short reading in brackets beside its word gives it away too, a short sound elsewhere does not', () => {
  const line = (...cut) => ({ tokens: cut.map((s) => ({ s })), targetOffset: cut.indexOf('丑') });
  const wordExamples = () => [
    line('今年', 'は', '丑', '（', 'うし', '）', '年', 'です', '。'),
    line('うし', '(', '丑', ')', 'の', '日', '。'),
    line('丑', '《', 'うし', '》', 'の', '年', 'だ', '。'),
    line('丑', '年', 'の', 'うしろ', 'の', '子', '年', '。'),
  ];
  const host = lessonHost({ wordExamples, lookup: () => ({ r: 'うし' }), kataToHira: String });
  expect(host.sentences('丑').map((s) => s.ja)).toEqual(['丑年のうしろの子年。']);
});

it('a word opens in the reading the lesson taught, also where the quick dictionary leads with another', () => {
  const doors = [];
  const host = lessonHost({
    lookup: (id) => ({ 人: { r: 'じん' }, 電話: { r: 'でんわ' } })[id],
    kataToHira: String,
    appendJapaneseLookup: (_, id, context) => doors.push([id, context.reading]),
  });
  host.openWord({}, '人', { kind: 'word', reading: 'ひと' });
  host.openWord({}, '電話', { kind: 'word', reading: 'でんわ' });
  host.openWord({}, '人', { kind: 'kanji' });
  expect(doors).toEqual([
    ['人', 'ひと'],
    ['電話', undefined],
    ['人', undefined],
  ]);
});

it('a word written with ～ or (な) opens the entry it has without the mark, read as it was taught', () => {
  const data = (name) =>
    JSON.parse(
      readFileSync(
        new URL(`../prototypes/corridor/data/share_alike/${name}.json`, import.meta.url),
        'utf8',
      ),
    );
  const { words: dict, senseTags } = data('dict');
  const { words } = data('words');
  const hira = (s) => s.replace(/[ァ-ヶ]/gu, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
  // what the box leads with: the first meaning of the entry read that way
  const entries = new Map();
  for (const [, , , , written, kana, glosses] of data('dict-v2/index').entries)
    for (const w of written)
      for (const k of kana)
        if (!entries.has(`${w} ${hira(k)}`)) entries.set(`${w} ${hira(k)}`, glosses[0]);
  const { doc } = fakeDocument();
  const opened = {};
  let now = '';
  const host = lessonHost({
    lookup: (id) => dict[id],
    kataToHira: hira,
    appendJapaneseLookup: (node, id, { reading }) => {
      opened[now] = reading ? `${id} ${hira(reading)}` : id;
      node.append(id);
    },
  });
  for (now of Object.keys(dict)) {
    const reading = lessonWord(now, dict[now], { dict, words, senseTags })?.r;
    const node = doc.createElement('p');
    host.openWord(node, now, { kind: 'word', reading });
    expect(node.textContent).toBe(now);
  }
  expect(opened).toMatchObject({
    '～月': '月 がつ',
    // 日 にち leads with "Sunday", and 切れ ぎれ and 口 ぐち are not listed: their own rows fit better
    '～日': '～日',
    '～切れ': '～切れ',
    '～口': '～口',
    '御～': '御 ご',
    '～通り': '通り どおり',
    '下品(な)': '下品(な)',
    建て: '建て',
    人: '人 ひと',
  });
  // these the full dictionary doesn't list in that reading, and the box says so
  const missing = Object.keys(opened).filter(
    (id) => opened[id].includes(' ') && opened[id] !== id && !entries.has(opened[id]),
  );
  expect(missing.sort()).toEqual(['値', '火口', '縁'].sort());
  expect(
    Object.keys(opened)
      .filter((id) => id.includes('～') && opened[id].includes(' ') && opened[id] !== id)
      .map((id) => `${opened[id]}: ${entries.get(opened[id])}`)
      .sort(),
  ).toMatchInlineSnapshot(`
    [
      "前 まえ: in front (of)",
      "家 か: -ist",
      "御 ご: honorific/polite/humble prefix",
      "月 がつ: month (of the year)",
      "沿い ぞい: along (a river, coast, railway, etc.)",
      "通り どおり: in accordance with",
    ]
  `);
});

it('the menu on a kanji in a lesson saves that kanji, not a word written the same', () => {
  const text = readFileSync(
    new URL('../prototypes/corridor/modules/dictionary.mjs', import.meta.url),
    'utf8',
  );
  const source = text.slice(
    text.indexOf('function appendJapaneseLookup('),
    text.indexOf('function inlineGloss(rec)'),
  );
  const { doc, el } = fakeDocument();
  const doors = [];
  const append = vm.runInNewContext(`${source}\nappendJapaneseLookup`, {
    el,
    document: doc,
    Intl,
    D: { annotationNameReadings: true, kanji: { 人: {} } },
    japaneseLookupHelpId: () => 'help',
    phoneticAnnotationRanges: () => [],
    phoneticAnnotationCandidates: () => [],
    japaneseLookupAfter: () => '',
    installProseWordRoving: () => {},
    proseWordRovers: { get: () => ({ retire: () => {} }) },
    wordSaveFacts: (token) => ({ node: { t: 'word', id: token.b } }),
    wordCaptureState: (node) => `state of ${node.t}`,
    wireReaderWordMenu: (_, door) => doors.push(door),
  });
  append(el('p'), '人', { whole: true, kanjiOnly: true });
  append(el('p'), '人', { whole: true });
  expect(doors.map((door) => door.save().node)).toEqual([
    { t: 'kanji', id: '人' },
    { t: 'word', id: '人' },
  ]);
  expect(doors[0].save()).toMatchObject({ held: false, state: 'state of kanji' });
});

it('an answered sentence is drawn from its source’s own words, so 年 stays ねん there', () => {
  const tokens = [
    { s: '年', r: 'ねん' },
    { s: '月見', r: 'つきみ' },
  ];
  const ex = { tokens, targetOffset: 1, passage: 'p', start: 4 };
  const drawn = [];
  const host = lessonHost({ renderSentenceTokens: (...call) => drawn.push(call) });
  const node = { querySelector: () => null };
  host.openSentence(node, { ex });
  const [[to, words, how]] = drawn;
  expect([to, words]).toEqual([node, tokens]);
  expect(words[0]).toBe(tokens[0]);
  expect(how).toMatchObject({ example: ex, targetLive: true, contextId: 'p', start: 4 });
  expect(tokens.map(how.matches)).toEqual([false, true]);
});

describe('simulation controls', () => {
  const simulate = (policy, options = {}) =>
    runLearner({
      policy,
      level: 'beginner',
      seed: 751,
      world: 'wrongmap',
      days: 4,
      ...options,
    });
  const events = (policy, options) => [...simulate(policy, options).state.entries.values()];
  const intake = (e) => /#d\d+$/u.test(e.place);
  it('compares the same daily cards irrespective of practice choices', () => {
    const agenda = (policy) =>
      events(policy)
        .filter(intake)
        .map((e) => e.place);
    expect(agenda('loop')).toEqual(agenda('again'));
    expect(agenda('guess')).toEqual(agenda('loop'));
  });
  it.each(['again', 'loop', 'guess'])('%s stays inside its daily practice budget', (policy) => {
    const days = new Map();
    for (const e of events(policy, { minutes: 1 })) {
      if (intake(e)) continue;
      const day = Math.floor(e.at / DAY);
      days.set(day, (days.get(day) || 0) + (e.type === 'taught' ? 20 : 8));
    }
    expect(Math.max(...days.values())).toBeLessThanOrEqual(60);
  });
  it('keeps held-out words out of the corrupted map and never teaches an ineligible card', () => {
    for (const policy of ['loop', 'guess']) {
      const log = events(policy, { days: 10 });
      expect(log.filter((e) => e.type === 'taught' && e.node.endsWith('@card'))).toEqual([]);
      expect(log.filter((e) => Number(/^word:(\d+)@/u.exec(e.node)?.[1]) >= 160)).toEqual([]);
    }
  });
});

it('a tutor observation is a lead, never proof or a verdict about the method', () => {
  const loop = make();
  const word = 'word:電話@reading';
  const part = 'kanji:電=デン@reading';
  const log = [answer(1, word, false), answer(1, part, false), taught(2, word)];
  for (const ok of [true, false]) {
    const reported = answer(4, word, ok, { observedOnly: true, place: 'talk:one' });
    const state = loop.replay([...log, reported]);
    expect(loop.results(state)).toEqual({});
    expect(loop.isOpen(state, word)).toBe(true);
    expect(loop.isOpen(state, part)).toBe(true);
    loop.apply(state, answer(6, word, true, { place: 'line1' }));
    expect(loop.results(state)['word@reading'].show).toEqual({ ok: 1, n: 1 });
    expect(loop.isOpen(state, part)).toBe(false);
  }
});

describe('causal evidence', () => {
  const w = 'word:x@reading',
    part = 'kanji:字@reading';
  const edge = { node: part, need: 0.7 };
  const loop = make({ graph: { parts: (id) => (id.startsWith('word:') ? [edge] : []) } });
  it('conditions a part on one new miss exactly once', () => {
    const state = loop.replay([answer(1, w, false)]);
    // P(part causes the miss) = prior hazard times likelihood, normalized
    // by P(miss) with two independent hazards and a possible slip.
    const hazard = 0.7 * 0.5,
      none = (1 - hazard) * 0.5;
    const expected = (hazard * 0.95) / (none * 0.1 + (1 - none) * 0.95);
    expect(loop.blame(state, w).find((c) => c.node === part).p).toBeCloseTo(expected, 8);
  });
  it('does not learn dependence from the future or repeated tries on one word', () => {
    const log = [answer(1, w, true), answer(2, 'word:y@reading', false), answer(3, part, false)];
    const one = loop.need(loop.replay(log), w, edge);
    expect(one).not.toEqual(edge.need);
    const attempts = [answer(1, w, true), ...log, answer(4, 'word:z@reading', false)];
    const state = attempts.reverse().reduce(loop.apply, loop.empty());
    expect(loop.need(state, w, edge)).toBe(one);
    same(state, loop.replay(attempts));
  });
});
