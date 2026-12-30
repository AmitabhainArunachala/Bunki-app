/* global URL, setTimeout */
/**
 * What the learning loop is told about Bunki (prototypes/corridor/modules/learning-map.mjs, learning-room.mjs), on Bunki's own
 * dictionary: the record read as evidence, what rests on what, and questions with exactly one right answer.
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createLearningLoop, parseEvent } from '../prototypes/corridor/modules/learning-loop.mjs';
import {
  createLearner,
  createLearningMap,
  itemOf,
  loopRow,
  recordEvents,
} from '../prototypes/corridor/modules/learning-map.mjs';
import {
  otherLabels,
  otherMeanings,
  otherReadings,
} from '../prototypes/corridor/data/share_alike/other-readings.mjs';
import { createLearningRoom, makeQuestion } from '../prototypes/corridor/modules/learning-room.mjs';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { lessonWord, sameSense } from '../prototypes/corridor/modules/word-guide.mjs';
import { lessonKanji } from '../prototypes/corridor/data/share_alike/kanji-labels.mjs';
import { rng } from './learning-loop-sim.mjs';
import { voicePage } from './support/voice-layer-page.mjs';

const json = (name) =>
  JSON.parse(
    readFileSync(
      new URL(`../prototypes/corridor/data/share_alike/${name}.json`, import.meta.url),
      'utf8',
    ),
  );
const dict = json('dict').words;
const kanji = lessonKanji(json('kanji').kanji);
const older = json('words').words;
const senseTags = json('dict').senseTags;
// worked out once a word, as the app keeps it
const worked = new Map();
const word = (id) => {
  if (!Object.hasOwn(dict, id)) return null;
  if (!worked.has(id)) worked.set(id, lessonWord(id, dict[id], { dict, words: older, senseTags }));
  return worked.get(id);
};
const words = Object.entries(dict)
  .filter(([w, r]) => r.k?.length && !/[;；、]/u.test(w)) // as the app hands them over: a row of several words is none
  .map(([w, r]) => [w, Number(r.jlpt?.slice(1)) || 0])
  .sort((a, b) => b[1] - a[1])
  .map(([w]) => w);
const others = (id) =>
  !Object.hasOwn(dict, id) || otherReadings[id] === ''
    ? null
    : (otherReadings[id] || '').split(' ').filter(Boolean);
const map = createLearningMap({ word, kanji, words, lines: () => 2 });
const DAY = 86400000;
const loop = createLearningLoop({ ...map, dayOf: (at) => Math.floor(at / DAY) });
const parts = (node) => map.graph.parts(node).map((p) => p.node);

describe('what rests on what', () => {
  it('divides a word into the readings its kanji really take there, and leaves it whole when they take none', () => {
    expect(parts('word:電話@reading')).toEqual(['kanji:電=デン@reading', 'kanji:話=ワ@reading']);
    expect(parts('word:食べる@reading')).toEqual(['kanji:食=た@reading']);
    // 今日 is read きょう as a whole: neither kanji is to blame
    expect(parts('word:今日@reading')).toEqual([]);
    // one kanji, two readings, two things to learn
    expect(parts('word:人口@reading')[0]).not.toBe(parts('word:人々@reading')[0]);
  });
  it('a relation is only ever drawn between things the dictionary has, and never in a circle back to itself', () => {
    for (const w of words.slice(0, 3000)) {
      for (const node of [`word:${w}@card`, `word:${w}@reading`, `word:${w}@meaning`]) {
        for (const p of parts(node)) {
          expect(p).not.toBe(node);
          const c = itemOf(p).split('=')[0];
          expect(p.startsWith('word:') ? !!word(c) : !!kanji[c], `${node} → ${p}`).toBe(true);
        }
      }
    }
  });
  it('a piece counts only when it is itself a kanji taught no later than the whole', () => {
    expect(parts('kanji:時@meaning')).not.toContain('kanji:寸@meaning');
    for (const [c, rec] of Object.entries(kanji))
      for (const p of parts(`kanji:${c}@meaning`))
        expect(kanji[itemOf(p)].kk, `${c} ${rec.kk}`).toMatch(/級$/u);
  });
  it('says how much a word has of its own: little when it is read from its kanji, everything when it is read as a whole', () => {
    const { alone } = map.graph;
    expect(alone('word:電気@reading')).toBeLessThan(0.3);
    expect(alone('word:今日@reading')).toBe(0.5);
    expect(alone('word:電気@card')).toBeLessThan(alone('word:電気@reading'));
  });
  it('a kanji is met in words where it is read that way', () => {
    const places = map.places('kanji:電=デン@reading');
    expect(places.length).toBeGreaterThanOrEqual(3);
    for (const w of places) expect(map.soundsIn(w).find((s) => s.char === '電').as).toBe('デン');
  });
});

describe('the record as evidence', () => {
  const t = 20000 * DAY;
  const record = {
    revlog: [
      [t, 'word:電話', 3],
      [t + 1, 'word:電車', 1],
      [t + 2, 'word:電車', 0, 1],
      [t + 3, 'word:電気', 1],
      [t + 4, 'sentence:x', 1],
    ],
    obslog: [
      [t + 10, 'dojo', 'word:電池', 1, 'kanji'],
      [t + 11, 'dojo', 'word:電池', 0],
      [t + 12, 'dojo', 'word:電灯', 3, 'kanji'],
      [t + 20, 'probe', 'word:電話', 1, 0],
      [t + 21, 'tap', 'word:電話', 2, 'a1'],
      [t + 22, 'tap', 'word:電話', 1, 'a1'],
      [t + 30, 'lesson', 'word:電話', 1, 'N5-1'],
      [t + 31, 'lesson', 'word:電話', 3, 'course:r1:unit:reading'],
      [t + 32, 'lesson', 'word:電話', 3, 'course:r1:unit:reading:assisted'],
      [t + 40, 'mock', 'word:電話', 1, 'n3-01'],
      [t + 41, 'sensei', 'word:電話', 1, 'misread', 'c1'],
      [t + 42, 'sensei', 'word:電話', 3, 'collocation', 'c1'],
      [t + 43, 'confuse', 'kanji:歩', 'kanji:足'],
      [t + 44, 'reveal', 'word:電話', 0],
      [t + 45, 'note', 'op', 'hello'],
      [t + 46, 'drift', 'word:電話', 1],
      [t + 47, 'params', 'fsrs', 'x'],
      loopRow(t + 50, 'kanji:電=デン@reading', true, { method: 'try', place: '電車' }),
    ],
    assessmentLearning: {
      followups: [
        {
          status: 'complete',
          completedAt: t + 60,
          evidence: [
            { id: 'e1', item: { id: 'q1' }, outcome: 'incorrect', subjects: ['word:電話'] },
            { id: 'e2', item: { id: 'q2' }, outcome: 'not-reached', subjects: ['word:電話'] },
          ],
        },
      ],
    },
  };
  const events = recordEvents(record, { notYet: [{ key: 'word:電流', at: t + 70 }] });
  const at = (id) => events.find((e) => e.id === id);

  it('each room says what it asked, and only that', () => {
    expect(events.every((e) => parseEvent(e))).toBe(true);
    expect(at('r0')).toMatchObject({ node: 'word:電話@card', ok: true });
    expect(at('o3')).toMatchObject({ node: 'word:電話@reading', ok: false });
    expect(at('o6')).toMatchObject({ node: 'word:電話@meaning', ok: false, guess: 0.25 });
    expect(at('o7')).toMatchObject({ node: 'word:電話@reading', ok: true, help: 'none' });
    expect(at('o8')).toMatchObject({ node: 'word:電話@reading', help: 'hint' });
    expect(at('o10')).toMatchObject({ node: 'word:電話@reading', ok: false });
    expect(at('o11')).toMatchObject({ node: 'word:電話@using', ok: true });
    expect(at('o12')).toMatchObject({ node: 'pair:歩|足@telling', ok: false });
    expect(events.filter((e) => e.node === 'word:電流@card')).toHaveLength(1);
    expect(events.filter((e) => e.id.startsWith('ae'))).toHaveLength(1);
  });
  it('an undone review, an undone drill, a furigana tap, a note and a dial are no evidence', () => {
    // a row may be read as several entries (its id and a letter): none of these rows gives even one
    const from = (row) => events.filter((e) => new RegExp(`^${row}(?![0-9])`, 'u').test(e.id));
    for (const row of ['r1', 'r2', 'r4', 'o0', 'o1', 'o5', 'o14', 'o15', 'o16'])
      expect(from(row), row).toEqual([]);
    // and the look-up beside it does
    expect(from('o4').length).toBeGreaterThan(0);
  });
  it("the loop's own row reads back as what was taught, how, and what was answered where", () => {
    const row = record.obslog.at(-1);
    expect(row.slice(1, 4)).toEqual(['lesson', 'kanji:電', 3]);
    const mine = events.filter((e) => e.id === 'l17t' || e.id === 'o17');
    expect(mine.map((e) => [e.type, e.node, e.method || e.place])).toEqual([
      ['taught', 'kanji:電=デン@reading', 'try'],
      ['answer', 'kanji:電=デン@reading', '電車'],
    ]);
  });
  it('does not count a lesson answer as later proof or a teaching trial at the study-day boundary', () => {
    const node = 'word:電話@reading';
    const state = loop.replay(
      recordEvents({
        obslog: [
          loopRow(9 * DAY, node, false, { place: 'plain' }),
          loopRow(10 * DAY, node, true, { method: 'show', place: '電話をかける' }),
        ],
      }),
    );
    expect(loop.settledAt(state, node)).toBe(Infinity);
    expect(loop.results(state)['word@reading']).toBeUndefined();
  });
  it('changes nothing in the record it reads', () => {
    const before = JSON.stringify(record);
    recordEvents(record);
    expect(JSON.stringify(record)).toBe(before);
  });
  it('a merge or learner switch with identical log ends cannot retain an earlier answer', () => {
    const logs = {
      revlog: [
        [t, 'word:電話', 3],
        [t + 1, 'word:電流', 1],
        [t + 2, 'word:電気', 3],
      ],
      obslog: [
        [t + 3, 'probe', 'word:電話', 3, 0],
        [t + 4, 'dojo', 'word:電車', 1, 'kanji'],
        [t + 5, 'probe', 'word:電気', 3, 0],
      ],
    };
    const read = createLearner(loop);
    expect(read(logs).open.size).toBe(2);
    const adopted = JSON.parse(JSON.stringify(logs));
    adopted.revlog[1][1] = 'word:水';
    adopted.obslog[1][2] = 'word:風';
    expect(read(adopted)).toEqual(loop.replay(recordEvents(adopted)));
    // A changed row can also share the same object identity as before.
    adopted.revlog[1][2] = 3;
    adopted.obslog[1][3] = 3;
    adopted.obslog.push([t + 6, 'probe', 'word:火', 1, 0]);
    expect(read(adopted)).toEqual(loop.replay(recordEvents(adopted)));
  });

  it('a long log with a replaced interior row needs a full read, even if it also grew', () => {
    const read = createLearner(loop);
    const revlog = Array.from({ length: 3100 }, (_, i) => [t + i, 'word:電話', 3]);
    read({ revlog });
    expect(read.quick({ revlog: revlog.map((r) => r.slice()) })).toBe(true);
    revlog[1000][2] = 1;
    revlog.push([t + 4000, 'word:電話', 3]);
    expect(read.quick({ revlog })).toBe(false);
  });

  it('a revocation delivered before the referenced review still applies on append', () => {
    const read = createLearner(loop);
    const revlog = [[t + 1, 'word:電話', 0, 1]];
    read({ revlog });
    revlog.push([t, 'word:電話', 1]);
    expect(read({ revlog })).toEqual(loop.replay(recordEvents({ revlog })));
  });

  it('reloads changed assessment evidence even when the followup id and status match', () => {
    const read = createLearner(loop);
    const sat = {
      id: 'same',
      status: 'complete',
      completedAt: t,
      evidence: [{ id: 'e', item: { id: 'q' }, outcome: 'incorrect', subjects: ['word:電話'] }],
    };
    const next = { assessmentLearning: { followups: [sat] } };
    expect(read(next).open.size).toBe(1);
    sat.evidence[0].outcome = 'correct';
    expect(read(next)).toEqual(loop.replay(recordEvents(next)));
  });

  it('copied schedule settings beside a long record do not keep requesting idle replay', () => {
    const read = createLearner(loop);
    const obslog = Array.from({ length: 3000 }, (_, i) => [t + i, 'note', 'op', 'text']);
    obslog.push([t + 3000, 'params', 'schedule', 0.9, [1, 10]]);
    read({ obslog });
    expect(read.quick({ obslog: JSON.parse(JSON.stringify(obslog)) })).toBe(true);
  });

  it('a furigana reveal is no attempt but prevents assisted reading proof, even on late sync', () => {
    const node = 'word:電話@reading';
    const show = [2 * DAY, 'tap', 'word:電話', 1, 'a1'];
    const answer = loopRow(2 * DAY + 1, node, true, { place: 'line1' });
    expect(recordEvents({ obslog: [show] })).toEqual([]);
    for (const tail of [
      [show, answer],
      [answer, show],
    ]) {
      const read = createLearner(loop);
      const obslog = [[DAY, 'probe', 'word:電話', 1, 0]];
      read({ obslog });
      for (const row of tail) {
        obslog.push(row);
        read({ obslog });
      }
      const state = read({ obslog });
      expect(loop.isOpen(state, node)).toBe(true);
      expect(state).toEqual(loop.replay(recordEvents({ obslog })));
      obslog.push(loopRow(3 * DAY, node, true, { place: 'line2' }));
      expect(loop.isOpen(read({ obslog }), node)).toBe(false);
    }
    const state = loop.replay(
      recordEvents({ obslog: [show, loopRow(2 * DAY + 1, 'word:電話@meaning', true)] }),
    );
    expect(state.entries.get('o1').help).toBe('none');
  });

  it('teaching on the first millisecond of a study day cannot prove itself', () => {
    const node = 'word:電話@reading';
    const obslog = [
      [t - DAY, 'probe', 'word:電話', 1, 0],
      loopRow(t, node, true, { method: 'try' }),
    ];
    const read = createLearner(loop);
    const state = read({ obslog });
    expect(loop.isOpen(state, node)).toBe(true);
    expect(loop.results(state)).toEqual({});
    obslog.push(loopRow(t + DAY, node, true, { place: 'line1' }));
    const retested = read({ obslog });
    expect(loop.isOpen(retested, node)).toBe(false);
    expect(loop.results(retested)).toEqual({ 'word@reading': { try: { n: 1, ok: 1 } } });
    expect(retested).toEqual(loop.replay(recordEvents({ obslog })));
  });

  it('a legacy recall declaration cannot duplicate a grade or outlive its undo as a miss', () => {
    for (const declared of [0, 1]) {
      const key = 'word:電話';
      const revlog = [[t, key, declared ? 3 : 1]];
      const obslog = [[t - 1, 'reveal', key, declared]];
      const read = createLearner(loop);
      expect(read({ revlog, obslog }).rate['word@card'].n).toBe(1);
      revlog.push([t + 1, key, 0, 0]);
      const undone = read({ revlog, obslog });
      expect(undone.rate).toEqual({});
      expect(undone.open.size).toBe(0);
    }
  });

  it('unverified papers cannot create or resolve a weakness or judge a teaching method', () => {
    const node = 'word:電話@card';
    const paper = {
      status: 'complete',
      completedAt: t + DAY,
      evidence: [
        { id: 'e', item: { id: 'q' }, outcome: 'correct', subjects: ['word:電話'] },
        { id: 'other', item: { id: 'r' }, outcome: 'incorrect', subjects: ['word:電気'] },
      ],
    };
    const obslog = [loopRow(t - DAY, node, false), loopRow(t, node, true, { method: 'show' })];
    for (const patch of [
      { status: 'stopped' },
      { status: 'pending-review' },
      { editorialAtStart: { status: 'unreviewed' } },
    ]) {
      const assessmentLearning = { followups: [{ ...paper, ...patch }] };
      const state = createLearner(loop)({ obslog, assessmentLearning });
      expect([...state.open]).toEqual([node]);
      expect(state.entries.size).toBe(3);
      expect(loop.results(state)).toEqual({});
      expect(state.rate['word@card'].n).toBe(2);
    }
  });

  it('a test whose key no person has checked is a reason to ask, and settles nothing', () => {
    const paper = (outcome, day) => ({
      status: 'complete',
      completedAt: t + day * DAY,
      editorialAtStart: { status: 'ai-reviewed-practice', policyVersion: 'bunki-machine-check/1' },
      evidence: [{ id: `e${day}`, item: { id: `q${day}` }, outcome, subjects: ['word:電話'] }],
    });
    const node = 'word:電話@test';
    const card = 'word:電話@card';
    const missed = { assessmentLearning: { followups: [paper('incorrect', 0)] } };
    const legacy = { obslog: [[t, 'mock', 'word:電話', 1, 'n3-01']] };
    // a miss there opens a difficulty
    expect([...createLearner(loop)(missed).open]).toEqual([node]);
    expect([...createLearner(loop)(legacy).open]).toEqual([card]);
    // a right answer there, on a later day and somewhere new, proves nothing and judges no teaching
    const taught = [loopRow(t - DAY, card, false), loopRow(t, card, true, { method: 'show' })];
    const right = [t + DAY, 'mock', 'word:電話', 3, 'n3-02'];
    const state = createLearner(loop)({ obslog: [...taught, right] });
    expect([...state.open]).toEqual([card]);
    expect(loop.results(state)).toEqual({});
    // the same answer where the key was checked does both
    const checked = createLearner(loop)({
      obslog: [...taught, loopRow(t + DAY, card, true, { place: 'plain2' })],
    });
    expect(checked.open.size).toBe(0);
  });

  it('every kind of missed test question leads somewhere', () => {
    for (const task of ['kanji-reading', 'paraphrase', 'orthography', 'contextual', 'usage']) {
      const evidence = [
        { id: 'e', task, item: { id: 'q' }, outcome: 'incorrect', subjects: ['word:電話'] },
      ];
      const paper = { id: 'f', status: 'complete', completedAt: t, evidence };
      const state = createLearner(loop)({ assessmentLearning: { followups: [paper] } });
      expect(loop.next(state, { now: t + 3600e3 }), task).toMatchObject({ do: 'ask' });
    }
  });

  it('only the single skill and subject asked by an assessment get evidence', () => {
    const key = 'word:点検';
    const item = (task, subjects) => ({
      task,
      id: task,
      item: { id: task },
      outcome: 'correct',
      subjects,
    });
    const paper = {
      status: 'complete',
      completedAt: t + DAY,
      evidence: [
        item('kanji-reading', [key, key]),
        item('paraphrase', ['word:あらかじめ']),
        item('orthography', ['word:繰り上げる']),
        item('usage', ['word:水', 'word:風']),
      ],
    };
    const record = { revlog: [[t, key, 1]], assessmentLearning: { followups: [paper] } };
    const state = createLearner(loop)(record);
    expect(loop.isOpen(state, 'word:点検@card')).toBe(true);
    expect(
      [...state.entries.values()]
        .filter((e) => e.id.startsWith('a'))
        .map((e) => e.node)
        .sort(),
    ).toEqual(['word:点検@reading', 'word:あらかじめ@meaning', 'word:繰り上げる@spelling'].sort());
  });

  it('one exchange contributes once per target and skill, and conflicting reports withdraw that signal', () => {
    const key = 'word:食べる';
    const obslog = [
      [t, 'sensei', key, 1, 'form-miss', 'turn-1'],
      [t, 'sensei', key, 1, 'particle-drop', 'turn-1'],
      [t, 'sensei', key, 1, 'misread', 'turn-1'],
      [t + 1, 'sensei', key, 1, 'form-miss', 'turn-2'],
    ];
    const read = createLearner(loop);
    const state = read({ obslog });
    expect(state.rate['word@using']).toEqual({ n: 2, ok: 0 });
    expect(state.rate['word@reading']).toEqual({ n: 1, ok: 0 });
    obslog.push([t, 'sensei', key, 3, 'prod-gap', 'turn-1']);
    const corrected = read({ obslog });
    expect(corrected).toEqual(loop.replay(recordEvents({ obslog })));
    expect(corrected.rate['word@using']).toEqual({ n: 1, ok: 0 });
    expect(corrected.rate['word@reading']).toEqual({ n: 1, ok: 0 });
    expect(createLearner(loop)({ obslog: obslog.reverse() }).rate).toEqual(corrected.rate);
  });

  it('keeps a tutor observation distinct from an independently checked answer', () => {
    const row = [t, 'sensei', 'word:食べる', 3, 'misread', 'turn-1'];
    const [one] = recordEvents({ obslog: [row] });
    expect(one).toMatchObject({ observedOnly: true, node: 'word:食べる@reading', ok: true });
  });

  it('keeping up with a growing record gives the same state as reading it from the start, an undo included', () => {
    const read = createLearner(loop);
    const roll = rng(4);
    const live = { revlog: [], obslog: [] };
    for (let i = 0; i < 240; i += 1) {
      const w = words[Math.floor(roll() * 40)];
      const now = t + i * 3600000;
      if (roll() < 0.5)
        live.obslog = [
          ...live.obslog,
          [
            now,
            'dojo',
            `word:${w}`,
            roll() < 0.1 && live.obslog.length ? 0 : roll() < 0.4 ? 1 : 3,
            'kanji',
          ],
        ];
      else
        live.revlog = [
          ...live.revlog,
          roll() < 0.05 && live.revlog.length
            ? [now, live.revlog[0][1], 0, 0]
            : [now, `word:${w}`, roll() < 0.3 ? 1 : 3],
        ];
      const a = read(live);
      if (i % 20 !== 19) continue;
      const b = loop.replay(recordEvents(live));
      expect([...a.open].sort()).toEqual([...b.open].sort());
      expect(loop.next(a, now + DAY)).toEqual(loop.next(b, now + DAY));
    }
  });
  it('a look-up, a grade taken back and a removed test leave a growing record as a fresh reading finds it', () => {
    // a common kanji stands under all of these words: help with one of them reaches the others
    const under = words.filter((w) => w.includes('人') || w.includes('大')).slice(0, 25);
    // five layers of what they rest on, two more than one answer reaches
    const nodes = new Set(under.map((w) => `word:${w}@card`));
    for (let layer = 0; layer < 5; layer += 1)
      for (const node of [...nodes]) for (const part of parts(node)) nodes.add(part);
    const asked = [...nodes].filter((n) => !n.endsWith('@card'));
    const roll = rng(31);
    const any = (list) => list[Math.floor(roll() * list.length)];
    const checked = (i) => ({
      ...record.assessmentLearning.followups[0],
      completedAt: t + i,
      evidence: [
        {
          id: `x${i}`,
          item: { id: `q${i}` },
          outcome: 'incorrect',
          subjects: [`word:${under[i]}`],
        },
      ],
    });
    const live = {
      revlog: [],
      obslog: [],
      assessmentLearning: { followups: [checked(1), checked(2), checked(3)] },
    };
    const read = createLearner(loop);
    const add = (row) => (live.obslog = [...live.obslog, row]);
    for (let i = 0; i < 900; i += 1) {
      // some of it comes late, from another device
      const now = t + i * 3600000 + i - (roll() < 0.4 ? Math.floor(roll() * 30) * 3600000 : 0);
      const key = `word:${any(under)}`;
      const kind = roll();
      if (kind < 0.1) add([now, 'tap', key, 1, `a${i}`]);
      else if (kind < 0.2) add([now, 'tap', key, 2, `a${i}`]);
      else if (kind < 0.55)
        add(
          loopRow(now, any(asked), roll() < 0.6, {
            method: any(['', '', 'show', 'try']),
            place: any(['plain', 'line1', '人口']),
          }),
        );
      else if (kind < 0.7) add([now, 'dojo', key, any([0, 1, 3, 3]), 'kanji']);
      else if (kind < 0.74 && live.revlog.length)
        live.revlog = [...live.revlog, [now, live.revlog.at(-1)[1], 0, live.revlog.length - 1]];
      else live.revlog = [...live.revlog, [now, key, roll() < 0.4 ? 1 : 3]];
      if (i === 350 || i === 650)
        live.assessmentLearning = { followups: live.assessmentLearning.followups.slice(1) };
      const state = read(live);
      if (i % 15 !== 14) continue;
      const fresh = loop.replay(recordEvents(live));
      expect(state).toEqual(fresh);
      expect(loop.shared(state)).toEqual(loop.shared(fresh));
      expect(loop.next(state, now + DAY)).toEqual(loop.next(fresh, now + DAY));
    }
  });
  it('a record read in parts takes in what arrives between two of them', () => {
    const rows = (from, n) =>
      Array.from({ length: n }, (_, i) => [
        t + from + i,
        'probe',
        `word:${words[(from + i) % 90]}`,
        i % 3 ? 3 : 1,
        0,
      ]);
    const live = {
      ...record,
      revlog: rows(0, 300).map(([at, , key, g]) => [at, key, g]),
      obslog: rows(300, 300),
    };
    const extra = { notYet: [{ key: 'word:電流', at: t }] };
    const read = createLearner(loop);
    const parts = read.inParts(live, extra, 50);
    let pauses = 0;
    while (!parts.next().done) {
      pauses += 1;
      if (pauses === 4) live.obslog.push(...rows(600, 20));
    }
    expect(pauses).toBeGreaterThan(12);
    expect(read(live, extra)).toEqual(loop.replay(recordEvents(live, extra)));
  });
  describe('getting a long record ready', () => {
    const MOST = 250;
    /** Reads it in parts → the state, and for each part how many rows it looked at and how much it sorted. */
    const inSteps = (live) => {
      let rows = 0;
      const seen = (list) =>
        new Proxy(list, {
          get(from, name) {
            if (typeof name === 'string' && /^\d+$/u.test(name)) rows += 1;
            return Reflect.get(from, name);
          },
        });
      const read = createLearner(loop);
      const steps = [];
      let sorted = 0;
      const { sort } = Array.prototype;
      const spy = vi.spyOn(Array.prototype, 'sort').mockImplementation(function (by) {
        sorted += this.length;
        return sort.call(this, by);
      });
      try {
        const parts = read.inParts(
          { ...live, revlog: seen(live.revlog || []), obslog: seen(live.obslog || []) },
          {},
          MOST,
        );
        for (let done = false; !done;) {
          rows = 0;
          sorted = 0;
          done = parts.next().done;
          steps.push({ rows, sorted });
        }
      } finally {
        spy.mockRestore();
      }
      return { state: read(live), steps };
    };
    const bounded = (steps) => {
      expect(steps.length).toBeGreaterThan(7000 / MOST);
      expect(Math.max(...steps.map((s) => s.rows))).toBeLessThanOrEqual(3 * MOST);
      expect(Math.max(...steps.map((s) => s.sorted))).toBeLessThanOrEqual(3 * MOST);
    };
    it('furigana opened 7,000 times, the newest first, is put in order in parts and not again for each', () => {
      const obslog = Array.from({ length: 7000 }, (_, i) => [t - i * 60000, 'tap', 'word:電話', 1]);
      const { state, steps } = inSteps({ obslog });
      expect(state).toEqual(loop.empty());
      bounded(steps);
      // each once, however late it comes
      expect(steps.reduce((n, s) => n + s.sorted, 0)).toBeLessThanOrEqual(7000);
    });
    it('an answer still finds the last reveal before it, in whatever order the rows stand', () => {
      const roll = rng(17);
      const obslog = Array.from({ length: 7000 }, (_, i) => {
        const at = t + Math.floor(roll() * 400) * 3600000;
        const key = `word:${words[Math.floor(roll() * 12)]}`;
        return i % 2 ? [at, 'tap', key, 1, 'a1'] : [at, 'probe', key, roll() < 0.5 ? 1 : 3, 0];
      });
      const plainly = (e) =>
        Math.max(
          ...obslog
            .filter((r) => r[1] === 'tap' && `${r[2]}@reading` === e.node && r[0] <= e.at)
            .map((r) => r[0]),
        );
      const found = recordEvents({ obslog });
      expect(found).toHaveLength(3500);
      for (const e of found.slice(0, 300)) expect(e.readingShownAt ?? -Infinity).toBe(plainly(e));
      const { state, steps } = inSteps({ obslog });
      bounded(steps);
      expect(state).toEqual(loop.replay(found));
    });
    it('grades taken back and doubled reports are found in parts too', () => {
      const roll = rng(23);
      const any = (list) => list[Math.floor(roll() * list.length)];
      const revlog = [];
      const obslog = [];
      for (let i = 0; i < 4000; i += 1) {
        const key = `word:${words[Math.floor(roll() * 200)]}`;
        const at = t + i * 60000;
        revlog.push(
          i && roll() < 0.1
            ? [at, key, 0, Math.floor(roll() * i)]
            : [at, key, roll() < 0.4 ? 1 : 3],
        );
        obslog.push(
          roll() < 0.3
            ? [at, 'sensei', key, any([1, 3]), any(['form-miss', 'prod-gap']), `turn${i >> 3}`]
            : [at, 'dojo', key, any([0, 1, 3, 3]), 'kanji'],
        );
      }
      const { state, steps } = inSteps({ revlog, obslog });
      bounded(steps);
      expect(state).toEqual(loop.replay(recordEvents({ revlog, obslog })));
    });
    it('a few new rows are quick to add, thousands at once are not, and both end the same', () => {
      const rows = (from, n) =>
        Array.from({ length: n }, (_, i) => [
          t + (from + i) * 120000,
          `word:${words[(from + i) % 300]}`,
          i % 5 ? 3 : 1,
        ]);
      const live = { revlog: rows(0, 4000), obslog: [] };
      const read = createLearner(loop);
      const state = read(live);
      live.revlog.push(...rows(4000, 20));
      expect(read.quick(live)).toBe(true);
      expect(read(live)).toBe(state);
      live.revlog.push(...rows(4020, 3000));
      live.obslog.push([t + 8000 * 120000, 'tap', 'word:電話', 2, 'a1']);
      expect(read.quick(live)).toBe(false);
      expect(read(live)).toEqual(loop.replay(recordEvents(live)));
      expect(read.quick(live)).toBe(true);
    });
  });
  it('passing over what led nowhere before finds the same steps in the same order', () => {
    const now = t + DAY + 3600000;
    const missed = words.slice(0, 120).map((w) => `word:${w}@reading`);
    const below = (nodes) => [...new Set(nodes.flatMap((n) => [n, ...parts(n)]))];
    // nothing can be asked about the newest forty; what the forty before them rest on has failed three times today
    const gone = below(missed.slice(80));
    const tired = below(missed.slice(40, 80).reverse()).filter((n) => !missed.includes(n));
    const state = loop.replay(
      recordEvents({
        obslog: [
          ...missed.map((n, i) => [t + i, 'probe', `word:${itemOf(n)}`, 1, 0]),
          ...tired.flatMap((n, i) => [1, 2, 3].map((k) => loopRow(t + DAY + i * 5 + k, n, false))),
        ],
      }),
    );
    const walk = (dead) => {
      const barred = new Set(gone);
      const left = (list) => (node) => (barred.has(node) ? [] : list(node));
      const room = createLearningLoop({
        graph: map.graph,
        activities: left(map.activities),
        methods: left(map.methods),
        dayOf: (at) => Math.floor(at / DAY),
      });
      const steps = [];
      for (let i = 0; i < 60; i += 1) {
        const step = room.next(state, now, dead && { dead });
        steps.push(step);
        if (step) barred.add(step.node);
        // what only rests today may lose its exercises too: then the words above it have something else to do
        barred.add(tired[i]);
      }
      return steps;
    };
    const dead = new Set();
    const steps = walk(dead);
    expect(steps.filter(Boolean).length).toBeGreaterThan(40);
    expect(dead.size).toBeGreaterThan(20);
    expect(steps).toEqual(walk());
  });
  it.each([
    ['revlog', [t + 1, 'word:電話', 1], [t + 1, 'word:電話', 3]],
    ['obslog', [t + 1, 'probe', 'word:電話', 1], [t + 1, 'probe', 'word:電話', 3]],
  ])('replays when a middle row changes in %s', (log, miss, correct) => {
    const read = createLearner(loop);
    const left = [t, 'word:電車', 3];
    const right = [t + 2, 'word:電気', 3];
    const live = { [log]: [left, miss, right] };
    expect(read(live).open.size).toBe(1);
    live[log] = [left, correct, right];
    expect(read(live)).toEqual(loop.replay(recordEvents(live)));
    correct[correct.length - 1] = 1;
    expect(read(live)).toEqual(loop.replay(recordEvents(live)));
  });
  it('replays changed assessment evidence and completion time even when its id and status stay the same', () => {
    const read = createLearner(loop);
    const followup = { id: 'followup', status: 'complete', completedAt: t, evidence: [] };
    const live = { assessmentLearning: { followups: [followup] } };
    expect(read(live).open.size).toBe(0);
    followup.evidence.push({
      id: 'e1',
      item: { id: 'q1' },
      outcome: 'incorrect',
      subjects: ['word:電話'],
    });
    expect(read(live)).toEqual(loop.replay(recordEvents(live)));
    followup.completedAt += DAY;
    expect(read(live)).toEqual(loop.replay(recordEvents(live)));
  });
});

describe('a record nobody meant to write', () => {
  it('an unfamiliar or damaged loop lesson name cannot crash replay or become an ordinary gloss quiz', () => {
    const obslog = [
      [DAY, 'lesson', 'word:電話', 1, 'loop|bad-id|-|plain'],
      [DAY, 'lesson', 'word:電話', 1, 'loop|reading|other|plain'],
      [DAY, 'lesson', 'word:電話', 1, 'loop|reading|'],
      [DAY + 1, 'probe', 'word:電気', 1, 0],
    ];
    expect([...createLearner(loop)({ obslog }).open]).toEqual(['word:電気@reading']);
  });

  it('a key with a line break in it is left out, and the rest is read', () => {
    const rows = [
      [DAY, 'probe', 'word:電\n話', 1, 0],
      [DAY + 1, 'probe', 'word:電話', 1, 0],
    ];
    expect([...loop.replay(recordEvents({ obslog: rows })).open]).toEqual(['word:電話@reading']);
  });
});

describe('the questions', () => {
  const data = { word, kanji, words, soundsIn: map.soundsIn };
  it('have four different answers, one of them right, and no other that would also be right', () => {
    const roll = rng(9);
    let made = 0;
    for (let i = 0; i < 900; i += 1) {
      const w = words[Math.floor(roll() * 5000)];
      const node = [`word:${w}@card`, `word:${w}@reading`, `word:${w}@meaning`][i % 3];
      const sound = parts(`word:${w}@reading`)[0];
      for (const [n, place] of [[node, 'plain'], ...(sound ? [[sound, w]] : [])]) {
        const q = makeQuestion(n, place, data, roll);
        if (!q) continue;
        made += 1;
        expect(new Set(q.options.map((o) => o.toLowerCase())).size).toBe(4);
        expect(q.options.filter((o) => o === q.right)).toHaveLength(1);
        if (n.startsWith('word:') && n.endsWith('@reading'))
          for (const o of q.options) if (o !== q.right) expect(word(w).readings).not.toContain(o);
      }
    }
    expect(made).toBeGreaterThan(1200);
  });
  it('never show the answer to a reading: the face is the written form alone', () => {
    const q = makeQuestion('kanji:電=デン@reading', '電話', data, rng(1));
    expect(q).toMatchObject({ face: '電話', mark: '電', right: 'でん' });
  });
});

describe('exactly one right answer', () => {
  const alsoMeans = (id, kind) =>
    ((kind === 'kanji' ? otherLabels : otherMeanings)[id] || '').split('|').filter(Boolean);
  const known = { word, kanji, words, soundsIn: map.soundsIn, others, alsoMeans };
  const unknown = { word, kanji, words, soundsIn: map.soundsIn };
  const ask = (node, place, data, times = 60) => {
    const roll = rng(4);
    return Array.from({ length: times }, () => makeQuestion(node, place, data, roll));
  };
  const offered = (rows) => new Set(rows.flatMap((q) => q.options));

  it('does not contrast two labels listed together for another common word', () => {
    const q = makeQuestion('word:パパ@meaning', 'plain', known, rng(153));
    expect(q.options.filter((m) => word('お父さん').also.includes(m))).toEqual([q.right]);
  });

  it('excludes standalone senses of a kanji even when its short label uses a synonym', () => {
    for (const [c, seed] of [
      ['川', 19],
      ['家', 589],
    ]) {
      const q = makeQuestion(`kanji:${c}@meaning`, 'plain', known, rng(seed));
      const valid = new Set([kanji[c].m, ...word(c).m].map((m) => m.toLowerCase()));
      expect(q.options.filter((o) => valid.has(o.toLowerCase()))).toEqual([q.right]);
    }
  });
  it('keeps even a short dictionary sense out of the wrong answers', () => {
    for (const [w, seed] of [
      ['氏', 13],
      ['無', 320],
      ['己', 485],
    ]) {
      const q = makeQuestion(`word:${w}@meaning`, 'plain', known, rng(seed));
      expect(q.options.filter((o) => word(w).m.includes(o))).toEqual([q.right]);
    }
  });
  it('waits for the full reading list, even when the core dictionary holds only one reading', () => {
    const pending = { ...known, others: () => null };
    for (const [w, seed] of [
      ['帰す', 2],
      ['毎月', 446],
    ]) {
      expect(makeQuestion(`word:${w}@reading`, 'plain', pending, rng(seed))).toBeNull();
      expect(makeQuestion(`word:${w}@card`, 'plain', pending, rng(seed))).toBeNull();
      expect(makeQuestion(`word:${w}@meaning`, 'plain', pending, rng(seed))).not.toBeNull();
      const q = makeQuestion(`word:${w}@reading`, 'plain', known, rng(seed));
      for (const reading of others(w)) expect(q.options).not.toContain(reading);
    }
    expect(makeQuestion('kanji:月=つき@reading', '毎月', pending, rng(1))).toBeNull();
  });
  it('a reading people do use for the word is never the wrong answer, whether or not the list has loaded', () => {
    for (const data of [known, unknown]) {
      expect(offered(ask('kanji:月=つき@reading', '毎月', data))).not.toContain('げつ');
      expect(offered(ask('word:毎月@reading', 'plain', data))).not.toContain('まいげつ');
      expect(offered(ask('word:年@reading', 'plain', data))).not.toContain('ねん');
      expect(offered(ask('word:人@reading', 'plain', data))).not.toContain('にん');
    }
  });
  it('asks every word in its everyday reading and meaning', () => {
    const said = (w) => [word(w).r, word(w).m[0]];
    expect(said('人')).toEqual(['ひと', 'person, people']);
    expect(said('文')).toEqual(['ぶん', 'sentence']);
    expect(said('仏')).toEqual(['ほとけ', 'Buddha']);
    expect(said('入る')).toEqual(['はいる', 'to enter, to go in']);
    expect(said('頭')).toEqual(['あたま', 'head']);
    expect(word('一定').m[0]).not.toMatch(/^to /u);
    expect(word('居る').m[0]).toBe('to be, to exist (of people, animals)');
    expect(word('そっち').m[0]).toBe('that way; there (near you)');
    expect(said('勉強')).toEqual(['べんきょう', 'study']);
    // where the list itself leads with the rarer word, or with a damaged line
    expect(said('我')).toEqual(['われ', 'I, oneself (literary)']);
    expect(said('生')).toEqual(['なま', 'raw, fresh']);
    expect(said('数')).toEqual(['かず', 'number, amount']);
    expect(said('横切る')).toEqual(['よこぎる', 'to cross (a road)']);
    // a row that names two words is not a word
    expect(word('回る、回す')).toBe(null);
    // the rarer reading is still no wrong answer
    expect(word('人').readings).toContain('じん');
    const list = Object.entries(dict).filter(([w, r]) => r.jlpt && older[w]?.g);
    expect(list.length).toBeGreaterThan(4200);
    for (const [w] of list) {
      if (!word(w)) continue;
      expect(word(w).r, w).not.toMatch(w.includes('～') ? /する\)/u : /[～()]/u);
      expect(word(w).m.join(' '), w).not.toMatch(/[ぁ-ヿ一-鿿]/u);
    }
  });
  it('teaches no slang, nothing out of use, and says when a word is honorific or humble', () => {
    expect(word('野菜').m).toEqual(['vegetable']);
    expect(word('今日').m).toEqual(['today, this day']);
    expect(word('お釣り').m).toEqual(['change (for a purchase)']);
    expect([word('なさる').note, word('いたす').note, word('学校').note]).toEqual([
      'hon',
      'hum',
      '',
    ]);
    // what is left out of the lesson is still kept from the wrong answers
    expect(word('野菜').also).toContain('marijuana');
  });
  it('asks what a kanji means only in words where it means that', () => {
    expect(map.places('kanji:代@meaning')).not.toContain('時代');
    for (const [c, w] of [
      ['校', '学校'],
      ['氷', '氷'],
      ['来', '来る'],
      ['道', '道'],
    ])
      expect(sameSense(kanji[c].m, word(w).m.join('; ')), c).toBe(true);
    for (const c of Object.keys(kanji))
      for (const w of map.places(`kanji:${c}@meaning`))
        expect(sameSense(kanji[c].m, word(w).m.slice(0, 2).join('; ')), `${c} ${w}`).toBe(true);
  });
  it('never offers another meaning or another spelling of the same sound as a wrong answer', () => {
    expect(offered(ask('word:堪える@meaning', 'plain', known))).not.toContain('to support');
    const sound = map.soundsIn('国歌')[0].as;
    const heard = offered(ask(`kanji:国=${sound}@reading`, '国歌', known));
    expect(heard).toContain('こっ');
    expect(heard).not.toContain('こく');
    const roll = rng(12);
    const same = (s) => s.replace(/ぢ/gu, 'じ').replace(/づ/gu, 'ず');
    for (let i = 0; i < 1500; i += 1) {
      const w = words[Math.floor(roll() * 5000)];
      const q = makeQuestion(`word:${w}@reading`, 'plain', known, roll);
      if (q) expect(new Set(q.options.map(same)).size, w).toBe(4);
    }
  });
  it('does not cut a word that is read as a whole', () => {
    for (const w of ['上手', '一人', '二人', '友達']) expect(map.soundsIn(w), w).toBe(null);
  });
  it('takes no near synonym as a wrong answer, and lets no ending or mark give the right one away', () => {
    const near = [
      ['死', /^Die/u],
      ['始', /^(Origin|First)/u],
      ['見', /Look|View/u],
    ];
    for (const [c, taboo] of near)
      for (const o of offered(ask(`kanji:${c}@meaning`, 'plain', known, 200)))
        if (o !== kanji[c].m) expect(o, c).not.toMatch(taboo);
    for (const o of offered(ask('word:教える@reading', 'plain', known)))
      expect(o).toMatch(/える$/u);
    for (const o of offered(ask('word:番号@reading', 'plain', known, 200)))
      expect(o).not.toMatch(/～/u);
    // few words end as these do, and each still gets its four answers
    for (const w of [
      '死ぬ',
      '借りる',
      '生まれる',
      '小さな',
      '過ぎる',
      '必ず',
      '亡くなる',
      '終わり',
      '捕まえる',
    ])
      for (const ability of ['reading', 'card'])
        for (const q of ask(`word:${w}@${ability}`, 'plain', known, 20)) {
          expect(q, `${w}@${ability}`).toBeTruthy();
          expect(q.options, w).toHaveLength(4);
        }
  });
  it('gives a verb wrong answers that are verbs', () => {
    let alike = 0;
    const rows = ask('word:入る@meaning', 'plain', known);
    for (const q of rows) alike += q.options.filter((o) => o.startsWith('to ')).length;
    expect(alike / (rows.length * 4)).toBeGreaterThan(0.95);
  });
  it('a sentence counts only when its English speaks of the sense that is taught', () => {
    expect(sameSense('head', 'My head hurts.')).toBe(true);
    expect(sameSense('head', 'She has brains.')).toBe(false);
    expect(sameSense('to buy', 'I bought a book.')).toBe(true);
    expect(sameSense('to stop, to quit', 'The car stopped.')).toBe(true);
    expect(sameSense('complaint', 'Don’t complain.')).toBe(true);
    expect(sameSense('I, me', 'My room is small, but I like it.')).toBe(true);
    expect(sameSense('to do', '')).toBe(false);
    for (const [sense, line] of [
      ['strong', 'He has the strength.'],
      ['to lie down', 'She is lying on the bed.'],
      ['to get up, to wake up', 'I got up at six.'],
      ['satisfaction', 'He was satisfied.'],
    ])
      expect(sameSense(sense, line), sense).toBe(true);
    for (const [sense, line] of [
      ['station', 'His physical state is good.'],
      ['car', 'Take care!'],
      ['flower', 'The river flows south.'],
      ['store', 'It is a long story.'],
      ['to put on', 'Put it away.'],
      ['to get up, to wake up', 'He got angry and gave up.'],
      ['important', 'They import oil.'],
      ['goods', 'It is a good day.'],
      ['liver', 'I live here.'],
    ])
      expect(sameSense(sense, line), sense).toBe(false);
  });
  it('a kanji standing alone is not asked with its own other readings', () => {
    const own = ['ひと', 'にん', 'じん'];
    const [reading] = map.soundsIn('人').map((s) => s.as);
    for (const q of ask(`kanji:人=${reading}@reading`, '人', known))
      expect(q.options.filter((o) => own.includes(o))).toEqual([q.right]);
  });
  it('a reading the word has as well is never a wrong answer, though the short index lacks it', () => {
    const also = {
      一文: ['いちもん', 'いちぶん'],
      一色: ['いっしょく', 'いっしき'],
      作文: ['さくぶん', 'さくもん'],
      良い: ['よい', 'いい'],
      怒る: ['おこる', 'いかる'],
      忙しい: ['いそがしい', 'せわしい'],
      叩く: ['たたく', 'はたく'],
      凹む: ['へこむ', 'くぼむ'],
      辺り: ['あたり', 'ほとり'],
      盛る: ['もる', 'さかる'],
      認める: ['みとめる', 'したためる'],
      行けない: ['いけない', 'ゆけない'],
    };
    for (const [w, said] of Object.entries(also))
      for (const q of ask(`word:${w}@reading`, 'plain', known, 200))
        expect(
          q.options.filter((o) => said.includes(o)),
          w,
        ).toHaveLength(1);
    const parts = [
      ['文', 'モン', '一文', 'ぶん'],
      ['色', 'ショク', '一色', 'しき'],
      ['怒', 'おこ', '怒る', 'いか'],
    ];
    for (const [c, sound, w, other] of parts)
      for (const q of ask(
        `kanji:${c}=${map.soundsIn(w).find((x) => x.char === c).as}@reading`,
        w,
        known,
        100,
      ))
        expect(q.options, `${w} ${sound}`).not.toContain(other);
  });
  it('a meaning the word or the kanji has as well is never a wrong answer', () => {
    // few words to choose from, so the one that must not be offered would be
    const few = {
      ...known,
      words: ['退く', '書く', '聞く', '歩く', '働く', '咲く', '吹く', '置く', '泣く'],
    };
    for (const q of ask('word:引く@meaning', 'plain', few, 50))
      expect(q.options.join()).not.toContain('to retreat');
    const some = { ...known, words: ['二', '山', '川', '火', '犬', '本', '雨', '魚', '牛', '花'] };
    for (const q of ask('kanji:両@meaning', 'plain', some, 50))
      expect(q.options).not.toContain('Two');
  });
  it('a kanji is asked only where it means what its label says, and not at all when it means nothing alone', () => {
    const at = (c) => map.places(`kanji:${c}@meaning`);
    for (const [c, w] of [
      ['勉', '勤勉'],
      ['田', '油田'],
      ['田', '塩田'],
      ['璃', '瑠璃'],
      ['曹', '法曹'],
    ])
      expect(at(c), w).not.toContain(w);
    expect(at('田')).toContain('田んぼ');
    for (const c of '呂噌董詮挨拶斐稽璃') {
      expect(makeQuestion(`kanji:${c}@meaning`, 'plain', known, rng(1)), c).toBe(null);
      expect(map.places(`kanji:${c}@meaning`)).toEqual([]);
    }
    expect(map.graph.parts('word:挨拶@meaning')).toEqual([]);
  });
  it('a word where the kanji is read two ways is no place to ask for either', () => {
    expect(map.places('kanji:日=ニチ@reading')).not.toContain('日曜日');
    expect(map.places('kanji:日=ひ@reading')).not.toContain('日曜日');
    expect(map.readsIn('電話', '電', 'デン')).toBe(true);
  });
  it('the mistake people make is still offered where it is a mistake', () => {
    expect(offered(ask('kanji:生=セイ@reading', '先生', known))).toContain('しょう');
  });
  it('no answer carries the marks of a dictionary', () => {
    for (const q of ask('kanji:音=オン@reading', '音楽', known))
      expect(q.options.join('')).not.toMatch(/[-‐.]/u);
  });
  it('a long word gets a question too', () => {
    for (const w of ['一生懸命', '発展途上国'])
      expect(ask(`word:${w}@reading`, 'plain', known, 20)).not.toContain(null);
  });
  it('a word written in kana is asked for its meaning, and says so', () => {
    expect(ask('word:あっさり@card', 'plain', known, 3).map((q) => q.asks)).toEqual([
      'meaning',
      'meaning',
      'meaning',
    ]);
    expect(ask('word:電話@card', 'plain', known, 1)[0].asks).toBe('both');
  });
});

describe('the room', () => {
  // just enough of a page to press its buttons
  class Node {
    constructor(tag, cls = '', text = '') {
      Object.assign(this, { tag, className: cls || '', textContent: text || '', kids: [] });
      this.dataset = {};
      this.classList = { add: (c) => (this.className += ` ${c}`) };
    }
    append(...kids) {
      this.kids.push(...kids);
    }
    addEventListener(_, press) {
      this.press = press;
    }
    get all() {
      return [this, ...this.kids.flatMap((k) => (k instanceof Node ? k.all : []))];
    }
    get said() {
      return this.all.map((n) => n.textContent).join(' ');
    }
  }
  let page = new Node('main');
  let focused = '';
  const real = globalThis.document;
  beforeAll(() => {
    globalThis.document = {
      createElement: (tag) => new Node(tag),
      getElementById: (id) => {
        const found = page.all.find((n) => n.id === id && !n.disabled);
        return found ? { focus: () => (focused = id) } : null;
      },
    };
  });
  afterAll(() => {
    globalThis.document = real;
  });
  const NOW = 100 * DAY + 3600000;
  function open(record, over = {}) {
    const host = {
      tx: (_, en) => en,
      el: (tag, cls, text) => new Node(tag, cls, text),
      button: (_, en, press, id) => Object.assign(new Node('button', '', en), { press, id }),
      record: () => record,
      notYet: () => [],
      save: async (rows) => (record.obslog.push(...rows), true),
      redraws: 0,
      redraw: () => {
        host.redraws += 1;
        focused = '';
        page = new Node('main');
        if (room.active()) room.render(page);
        else room.door();
      },
      leave: () => {},
      epoch: () => 1,
      word,
      kanji: () => kanji,
      words: () => words,
      others,
      sentences: () => [],
      fetch: async () => [],
      online: () => true,
      dayOf: (at) => Math.floor(at / DAY),
      now: () => NOW,
      roll: rng(3),
      whenIdle: (fn) => fn(),
      ...over,
    };
    const room = createLearningRoom(host);
    return { room, host };
  }
  const press = async (id) => {
    page.all.find((n) => n.id === id).press();
    await new Promise((done) => setTimeout(done, 0));
  };
  const settle = () => new Promise((done) => setTimeout(done, 20));
  const missed = (...rows) => ({
    revlog: [],
    obslog: rows.map(([day, w]) => [day * DAY, 'probe', `word:${w}`, 1, 0]),
  });

  it('a learner switch invalidates both the old result and the old answer buttons immediately', async () => {
    let epoch = 1;
    const previous = missed([97, '電話'], [98, '電気']);
    previous.obslog.push(loopRow(99 * DAY, 'word:電話@reading', true));
    const next = { revlog: [], obslog: [] };
    const { room, host } = open(previous, {
      epoch: () => epoch,
      record: () => (epoch === 1 ? previous : next),
      save: async (rows) => (next.obslog.push(...rows), true),
    });
    room.door();
    expect(room.standing('word:電話', 97 * DAY)).toBe('proved');
    room.begin();
    while (focused === 'cause-show' || focused === 'cause-ask') await press(focused);
    const stale = page.all.find((n) => n.className === 'lesson-option');
    epoch += 1;
    // The host does not redraw a room that is no longer in view.
    host.redraw = () => {};
    stale.press();
    await settle();
    expect(next.obslog).toEqual([]);
    expect(room.standing('word:電話', 97 * DAY)).toBe('');
    expect(room.active()).toBe(false);
  });
  it('drops outstanding redraws and the cached standing when the owner changes', () => {
    let epoch = 1;
    const waiting = [];
    const previous = missed([97, '電話']);
    previous.obslog.push(loopRow(99 * DAY, 'word:電話@reading', true));
    const { room, host } = open(previous, { epoch: () => epoch, whenIdle: (f) => waiting.push(f) });
    room.causes();
    waiting.pop()();
    expect(room.standing('word:電話', 97 * DAY)).toBe('proved');
    epoch += 1;
    expect(room.standing('word:電話', 97 * DAY)).toBe('');
    room.door();
    epoch += 1;
    waiting.pop()();
    expect(host.redraws).toBe(0);
  });

  it('an earlier question cannot write an answer into the next one', async () => {
    const record = missed([98, '電話'], [98, '電車']);
    const { room } = open(record);
    room.begin();
    while (focused === 'cause-show' || focused === 'cause-ask') await press(focused);
    const stale = page.all.find((n) => n.className === 'lesson-option');
    stale.press();
    await settle();
    await press('cause-next');
    expect(focused).not.toBe('cause-title');
    stale.press();
    await settle();
    expect(record.obslog).toHaveLength(3);
  });

  it('its words open once nothing is asked; until then the whole page counts as a question', async () => {
    const opened = [];
    const { room, host } = open(missed([98, '電話']), {
      openWord: (node, id, { kind, reading }) => {
        opened.push(id);
        if (kind === 'word') expect(reading).toBe(word(id).r);
        node.textContent = id;
      },
    });
    const face = () => page.all.find((n) => n.className === 'cause-room');
    room.begin();
    while (focused === 'cause-show' || focused === 'cause-ask') await press(focused);
    opened.length = 0;
    host.redraw();
    expect(opened).toEqual([]);
    expect(face().dataset.cardFace).toBe('question');
    const asked = page.all.find((n) => /cause-front/u.test(n.className)).said.replaceAll(' ', '');
    page.all.find((n) => n.className === 'lesson-option').press();
    await settle();
    expect(opened).toContain(asked);
    expect(face().dataset.cardFace).toBeUndefined();
  });

  it('a failed save prompts a retry of the same row, even after a rejected write', async () => {
    const writes = [];
    const { room } = open(missed([98, '電話']), {
      save: async ([row]) => {
        writes.push(row);
        if (writes.length === 1) throw new Error('offline');
        return writes.length > 2;
      },
    });
    room.begin();
    while (focused === 'cause-show' || focused === 'cause-ask') await press(focused);
    const answer = page.all.find((n) => n.className === 'lesson-option');
    answer.press();
    answer.press();
    await settle();
    expect(writes).toHaveLength(1);
    for (let i = 0; i < 2; i += 1) {
      expect(focused).toBe('cause-next');
      expect(page.said).toContain('Retry save');
      await press(focused);
    }
    expect(writes).toEqual([writes[0], writes[0], writes[0]]);
    expect(page.said).toContain('Next');
    expect(page.said).not.toContain('Retry save');
  });

  it('the door always names what was missed, also a kanji that is no longer asked by itself', async () => {
    const { room } = open({
      revlog: [],
      obslog: [[98 * DAY, 'lesson', 'kanji:挨', 1, 'loop|meaning|-|plain']],
    });
    room.door();
    await settle();
    expect(room.door()?.words).toEqual(['挨']);
  });

  it('offers the skipped reading as soon as its other readings are known', async () => {
    let ready = false;
    let finish;
    const pending = new Promise((done) => {
      finish = done;
    });
    const { room, host } = open(missed([98, '果物']), {
      others: (id) => (ready ? others(id) : null),
      prepare: () => pending,
    });
    room.door();
    expect(room.door()).toBeNull();
    const before = host.redraws;
    ready = true;
    finish();
    await settle();
    expect(host.redraws).toBe(before + 1);
    expect(room.door()?.words).toContain('果物');
  });

  it('retries a reading load that failed offline on the next visit, without a redraw loop', async () => {
    let attempts = 0;
    const { room, host } = open(missed([98, '果物']), {
      others: (id) => (attempts > 1 ? others(id) : null),
      prepare: async () => {
        attempts += 1;
        if (attempts === 1) throw new Error('offline');
      },
    });
    room.door();
    await settle();
    expect(attempts).toBe(1);
    expect(host.redraws).toBe(1);
    room.door();
    await settle();
    expect(attempts).toBe(2);
    expect(room.door()?.words).toContain('果物');
    expect(host.redraws).toBe(2);
  });

  it('marks the exact token in a sentence with another occurrence inside a compound', () => {
    const record = {
      revlog: [
        [80 * DAY, 'word:果物', 1],
        [90 * DAY, 'word:果物', 3],
      ],
      obslog: [loopRow(80 * DAY - 1, 'word:果物@card', true)],
    };
    const ja = '果物屋で果物を買った。';
    const sentence = (s) => {
      const { room } = open(record, { sentences: () => [s] });
      room.begin();
      return page.all.find((n) => n.className === 'cause-sentence');
    };
    const marked = sentence({ ja, at: 4 });
    expect(marked.kids[0]).toBe('果物屋で');
    expect(marked.kids[1].textContent).toBe('果物');
    expect(sentence({ ja, at: 2 })).toBeUndefined();
    expect(sentence({ ja })).toBeUndefined();
    expect(sentence({ ja: '果物を買う。' }).kids[1].textContent).toBe('果物');
  });

  it('retries a failed example on the next study day without refetching it on every redraw', async () => {
    const record = {
      revlog: [
        [80 * DAY, 'word:果物', 1],
        [90 * DAY, 'word:果物', 3],
      ],
      obslog: [loopRow(79 * DAY, 'word:果物@card', true)],
    };
    let now = NOW;
    let attempts = 0;
    const { room } = open(record, {
      now: () => now,
      fetch: async () => {
        attempts += 1;
        if (attempts === 1) throw new Error('temporary failure');
      },
      sentences: () => (attempts > 1 ? [{ ja: '果物を食べる。', at: 0 }] : []),
    });
    room.door();
    await settle();
    expect(room.door()).toBeNull();
    expect(attempts).toBe(1);
    now += DAY;
    room.door();
    await settle();
    expect(attempts).toBe(2);
    expect(room.door()?.words).toContain('果物');
  });

  it('keeps the daily limit when more words arrive after a partial batch', async () => {
    const waiting = words.filter((w) => /^\p{Unified_Ideograph}{2}$/u.test(w)).slice(0, 18);
    const record = { revlog: [], obslog: [] };
    const add = (start, end) => {
      for (let i = start; i < end; i += 1) {
        const w = waiting[i];
        record.revlog.push([80 * DAY + i, `word:${w}`, 1], [90 * DAY + i, `word:${w}`, 3]);
        record.obslog.push(loopRow(79 * DAY + i, `word:${w}@card`, true));
      }
    };
    let attempts = 0;
    add(0, 3);
    const { room } = open(record, { fetch: async () => (attempts += 1) });
    room.door();
    await settle();
    expect(attempts).toBe(3);
    add(3, waiting.length);
    room.door();
    await settle();
    expect(attempts).toBe(12);
  });

  it('never stands still on a word it can make no question for: the next one has its turn', async () => {
    const strange = '高校; 高等学校';
    const { room } = open(missed([97, '電話'], [98, strange]));
    room.door();
    room.begin();
    expect(page.said).not.toContain('That’s it for now');
    expect(page.said).toContain('電');
    expect(page.said).not.toContain(strange);
  });
  it('fetches a few sentences, not everything ever missed', async () => {
    const many = words.filter((w) => /^\p{Unified_Ideograph}{2}$/u.test(w)).slice(0, 300);
    const record = {
      revlog: many.flatMap((w, i) => [
        [80 * DAY + i, `word:${w}`, 1],
        [90 * DAY + i, `word:${w}`, 3],
      ]),
      obslog: [],
    };
    // a question about the bare word has been answered already, so only a sentence is left
    for (const w of many) record.obslog.push(loopRow(80 * DAY - 1, `word:${w}@card`, true));
    let fetches = 0;
    const { room, host } = open(record, { fetch: async () => (fetches += 1) });
    room.door();
    await settle();
    expect(fetches).toBeGreaterThan(0);
    expect(fetches).toBeLessThanOrEqual(12);
    expect(host.redraws).toBeLessThanOrEqual(1);
    room.door();
    await settle();
    expect(fetches).toBeLessThanOrEqual(12);
  });
  it('names words and kanji as a learner does, and counts only words as words', () => {
    const record = missed([97, '電話'], [97, '電気']);
    record.obslog.push(
      loopRow(98 * DAY, 'kanji:電=デン@reading', false, { place: '電車' }),
      [98 * DAY + 5, 'confuse', 'word:電気', 'word:電話'],
      [98 * DAY + 6, 'dojo', 'kanji:電', 1, 'kanji'],
    );
    const { room } = open(record);
    const door = room.door();
    expect(JSON.stringify([door, room.causes()])).not.toMatch(/[=|@:]\p{L}/u);
    for (const cause of room.causes()) {
      expect(cause.words).not.toContain(cause.kanji);
      expect(cause.words.length).toBeGreaterThan(1);
    }
  });
  it('draws again for everyone who asked while it was reading the record', () => {
    const waiting = [];
    let today = 0;
    const { room, host } = open(missed([98, '電話']), { whenIdle: (fn) => waiting.push(fn) });
    room.causes({ then: () => (today += 1) });
    expect(room.door()).toBeNull();
    for (const fn of waiting) fn();
    expect([today, host.redraws]).toEqual([1, 1]);
    expect(room.door()).not.toBeNull();
  });
  it('knows which miss was made good and which came after', () => {
    const at = (day) => day * DAY;
    const standing = (rows, key, day) => {
      const { room } = open({ revlog: [], obslog: rows });
      room.causes();
      return room.standing(key, at(day));
    };
    const meaning = [
      loopRow(at(90), 'kanji:電@meaning', false),
      loopRow(at(92), 'kanji:電@meaning', true, { place: '電話' }),
    ];
    const reading = [loopRow(at(95), 'kanji:電=デン@reading', false, { place: '電車' })];
    const mended = [loopRow(at(97), 'kanji:電=デン@reading', true, { place: '電気' })];
    expect(standing(meaning, 'kanji:電', 90)).toBe('proved');
    // another ability of the same kanji, missed since
    expect(standing([...meaning, ...reading], 'kanji:電', 95)).toBe('');
    expect(standing([...meaning, ...reading], 'kanji:電', 90)).toBe('proved');
    expect(standing([...reading, ...mended], 'kanji:電', 95)).toBe('proved');
    // missed in a study deck, which the loop does not read, after it was proved here
    const proved = [
      [at(90), 'probe', 'word:電話', 1, 0],
      loopRow(at(92), 'word:電話@reading', true),
    ];
    expect(standing(proved, 'word:電話', 90)).toBe('proved');
    expect(standing(proved, 'word:電話', 99)).toBe('');
  });
  it('a word missed once in Review is not shown as missed for ever: three good later days there are enough', () => {
    const word = 'word:電話';
    const revlog = [
      [60 * DAY, word, 3],
      [70 * DAY, word, 1],
      // got back the same evening, which says little
      [70 * DAY + 600000, word, 3],
      [71 * DAY, word, 3],
      [75 * DAY, word, 2],
    ];
    const at = (days) => {
      const { room } = open({ revlog: revlog.slice(0, days), obslog: [] });
      room.causes();
      return [room.standing(word, 70 * DAY), room.door()?.words];
    };
    expect(at(2)).toEqual(['', ['電話']]);
    expect(at(5)).toEqual(['back', ['電話']]);
    revlog.push([88 * DAY, word, 3]);
    expect(at(6)).toEqual(['proved', undefined]);
    // the third one taken back
    revlog.push([88 * DAY + 5000, word, 0, 5]);
    expect(at(7)[0]).toBe('back');
  });
  it('keeps the keyboard where the learner goes on from, at every step', async () => {
    const seen = new Set();
    for (let seed = 1; seed < 12; seed += 1) {
      const { room } = open(missed([98, '果物']), { roll: rng(seed) });
      room.door();
      room.begin();
      for (let i = 0; i < 12 && focused !== 'cause-title'; i += 1) {
        expect(focused).not.toBe('');
        seen.add(focused);
        if (focused === 'cause-prompt') {
          page.all.find((n) => n.className === 'lesson-option').press();
          await new Promise((done) => setTimeout(done, 0));
        } else await press(focused);
      }
      expect(focused).toBe('cause-title');
    }
    expect([...seen]).toEqual(expect.arrayContaining(['cause-ask', 'cause-prompt', 'cause-next']));
  });
  it('a record read before is not read again from the start while a page is being drawn', () => {
    const waiting = [];
    const obslog = Array.from({ length: 4000 }, (_, i) => [
      50 * DAY + i,
      'probe',
      `word:${words[i % 400]}`,
      i % 3 ? 3 : 1,
      0,
    ]);
    const record = { revlog: [], obslog };
    const marks = [];
    const { room } = open(record, { whenIdle: (fn) => waiting.push(fn), notYet: () => marks });
    room.causes();
    waiting.pop()();
    room.causes();
    expect(waiting).toHaveLength(0);
    marks.push({ key: 'word:電話', at: 99 * DAY });
    room.causes();
    expect(waiting).toHaveLength(1);
    expect(room.standing('word:電話', 1)).toBe('');
  });
  it('the door names the four newest things that can be asked about, each once', () => {
    const { room } = open(
      missed(
        [90, '果物'],
        [91, '電話'],
        [92, '時計'],
        [93, '学校'],
        [94, '電話'],
        [95, 'なにもない'],
        [96, '料理'],
      ),
    );
    room.causes();
    expect(room.causes()).toEqual([]);
    expect(room.door()).toEqual({ words: ['料理', '電話', '学校', '時計'], cause: '' });
  });
  describe('a long record', () => {
    const long = () => ({
      revlog: [],
      obslog: Array.from({ length: 4000 }, (_, i) => [
        50 * DAY + i,
        'probe',
        `word:${words[(i * 7) % 400]}`,
        i % 3 ? 3 : 1,
        0,
      ]),
    });
    /** a page on which every look at the clock takes three milliseconds, and whose idle jobs are run by hand */
    const slow = (record, over = {}) => {
      const jobs = [];
      let now = NOW;
      const whenIdle = (fn, begun = false) => jobs.push({ fn, begun });
      return { ...open(record, { now: () => (now += 3), whenIdle, ...over }), jobs };
    };
    const says = (room) => [
      room.door(),
      room.causes(),
      words.slice(0, 400).map((w) => room.standing(`word:${w}`, 50 * DAY)),
    ];
    /** runs the idle jobs until none is left → how many there were; `meanwhile` happens after the third */
    const run = (jobs, meanwhile = () => {}) => {
      let turns = 0;
      for (; jobs.length; turns += 1) {
        const { fn, begun } = jobs.shift();
        // the first waits for a quiet moment, the others only for the page to have had its turn
        expect(begun).toBe(turns > 0);
        fn();
        if (turns === 2) meanwhile();
      }
      return turns;
    };
    const plainly = () => {
      const { room, jobs } = slow(long());
      room.causes();
      return run(jobs);
    };
    it('is read a little at a time, and the room says the same as after reading it at once', () => {
      const record = long();
      const { room, host, jobs } = slow(record);
      expect(room.door()).toBeNull();
      // furigana opened and an answer given while it reads: they are added, nothing is read twice
      const turns = run(jobs, () => {
        expect(host.redraws).toBe(0);
        record.obslog.push(
          [99 * DAY, 'tap', 'word:電話', 1, 'a1'],
          [99 * DAY + 1, 'dojo', 'word:電話', 1],
        );
      });
      expect(turns).toBeGreaterThan(10);
      expect(turns).toBeLessThan(plainly() * 1.2);
      expect(host.redraws).toBe(1);
      const { room: atOnce } = open(record);
      atOnce.causes();
      expect(says(room)).toEqual(says(atOnce));
      expect(room.door()).not.toBeNull();
    });
    it('is read once more, again a little at a time, when a merge changes it meanwhile', () => {
      const record = long();
      const { room, jobs } = slow(record);
      room.causes();
      const merge = () => record.obslog.splice(10, 1, [50 * DAY + 10, 'probe', 'word:電話', 1, 0]);
      expect(run(jobs, merge)).toBeGreaterThan(plainly() * 1.5);
      const { room: atOnce } = open(record);
      atOnce.causes();
      expect(says(room)).toEqual(says(atOnce));
    });
    it.each(['nothing', 'an undo'])(
      'thousands of rows added at once are read a little at a time too, with %s in between',
      (what) => {
        const { obslog } = long();
        const record = { revlog: [], obslog };
        const { room, host, jobs } = slow(record);
        room.causes();
        run(jobs);
        expect(room.door()).not.toBeNull();
        const at = (i) => 60 * DAY + i * 1000;
        for (let i = 0; i < 12000; i += 1)
          obslog.push([at(i), 'dojo', `word:${words[(i * 7) % 400]}`, i % 5 ? 3 : 1, 'kanji']);
        host.redraws = 0;
        expect(room.causes()).toEqual([]);
        expect(jobs).toHaveLength(1);
        const undo = () =>
          what === 'an undo' && obslog.push([at(12000), 'dojo', obslog.at(-1)[2], 0]);
        expect(run(jobs, undo)).toBeGreaterThan(20);
        expect(host.redraws).toBe(0); // causes() was asked with nothing to draw again
        const { room: atOnce } = open(record);
        atOnce.causes();
        expect(says(room)).toEqual(says(atOnce));
        // a few more are added there and then
        obslog.push([at(12001), 'dojo', 'word:電話', 1, 'kanji']);
        expect(room.door()).not.toBeNull();
        expect(jobs).toHaveLength(0);
      },
    );
    it('is dropped half read when the learner changes, and a failure leaves the way open to try again', () => {
      let epoch = 1;
      let broken = false;
      const { room, host, jobs } = slow(long(), {
        epoch: () => epoch,
        dayOf: (at) => {
          if (broken) throw new Error('no calendar');
          return Math.floor(at / DAY);
        },
      });
      room.door();
      for (let i = 0; i < 4; i += 1) jobs.shift().fn();
      epoch += 1;
      jobs.shift().fn();
      expect(jobs).toHaveLength(0);
      room.door();
      jobs.shift().fn();
      broken = true;
      expect(() => {
        while (jobs.length) jobs.shift().fn();
      }).toThrow('no calendar');
      broken = false;
      expect([host.redraws, room.door()]).toEqual([0, null]);
      while (jobs.length) jobs.shift().fn();
      expect(host.redraws).toBe(1);
      expect(room.door()).not.toBeNull();
    });
  });
});

describe('the room, drawn on the page the app’s own voice layer listens to', () => {
  const NOW = 100 * DAY + 3600000;
  /** A word got back and due to be proved somewhere new: the first thing asked is that word in this sentence. */
  async function asked(id, cut, over = {}) {
    const page = await voicePage();
    vi.stubGlobal('document', page.doc);
    const main = page.html('main');
    const at = cut.slice(0, cut.indexOf(id)).join('').length;
    const record = {
      revlog: [
        [80 * DAY, `word:${id}`, 1],
        [90 * DAY, `word:${id}`, 3],
      ],
      obslog: [loopRow(80 * DAY - 1, `word:${id}@card`, true)],
    };
    const turned = [];
    const room = createLearningRoom({
      tx: (_, en) => en,
      el: page.el,
      button: (_, en, press, name) => {
        const node = page.html('button', { id: name }, en);
        node.addEventListener('click', press);
        return node;
      },
      record: () => record,
      notYet: () => [],
      save: async (rows) => (record.obslog.push(...rows), true),
      redraw: () => {
        main.replaceChildren();
        if (room.active()) room.render(main);
        page.show(main);
      },
      turn: (to) => turned.push(to),
      leave: () => {},
      epoch: () => 1,
      word: (w) => word(w) || (w === id ? { r: '', m: ['x'], readings: [] } : null),
      kanji: () => kanji,
      words: () => words,
      others: (w) => others(w) || [],
      sentences: (w) => (w === id ? [{ ja: cut.join(''), en: 'In English.', at, cut }] : []),
      fetch: async () => [],
      online: () => true,
      dayOf: (t) => Math.floor(t / DAY),
      now: () => NOW,
      roll: rng(3),
      whenIdle: (fn) => fn(),
      ...over,
    });
    room.begin();
    const says = () => {
      const mark = page.mark('lesson-sentence');
      if (!mark) return null;
      mark.click();
      const { texts } = page.now();
      page.finish();
      return texts;
    };
    return { page, main, room, turned, says, $: (at) => main.querySelector(at) };
  }
  afterAll(() => vi.unstubAllGlobals());
  const settle = () => new Promise((done) => setTimeout(done, 0));

  it.each([
    // the word itself is a pause, and the word written straight before it is not
    ['学校', ['明日', '学校', 'で', 'ね', '。'], ['明日', 'でね。']],
    // the same word in another spelling would say the answer: it is a pause too, its kana included
    ['子供', ['子供', 'を', '子ども', 'と', '書く', '。'], ['を', 'と書く。']],
    ['雨', ['雨', 'が', '大雨', 'に', 'なった', '。'], ['が', 'になった。']],
    // kana has no reading to give away
    ['りんご', ['この', 'りんご', 'は', '甘い', '。'], ['このりんごは甘い。']],
  ])(
    'while %s is asked its sentence is heard without the answer, then whole',
    async (id, cut, heard) => {
      const { says, $ } = await asked(id, cut);
      expect($('.cause-sentence').textContent).toContain(cut.join(''));
      expect(says()).toEqual(heard);
      $('.lesson-option').click();
      await settle();
      expect(says()).toEqual([cut.join('')]);
    },
  );

  it('nothing selected on the page is read out while it asks, its heading and its question included', async () => {
    const { page, $ } = await asked('学校', ['明日', '学校', 'で', 'ね', '。']);
    const shut = (at) => page.selection().context().onQuestion($(at));
    const parts = ['.card-kind', '.cause-sentence', '.cause-prompt', '.lesson-option'];
    expect(parts.map(shut)).toEqual([true, true, true, true]);
    $('.lesson-option').click();
    await settle();
    expect(parts.map(shut)).toEqual([false, false, false, false]);
  });

  it('keeping the answer changes the way on and nothing else, so a lookup or a voice begun meanwhile goes on', async () => {
    let kept;
    const { page, turned, $ } = await asked('学校', ['明日', '学校', 'で', 'ね', '。'], {
      save: () => new Promise((done) => (kept = done)),
    });
    $('.lesson-option').click();
    const sentence = $('.cause-sentence');
    expect($('#cause-next').disabled).toBe(true);
    page.mark('lesson-sentence').click();
    const read = page.now();
    const pages = turned.length;
    kept(true);
    await settle();
    expect($('#cause-next').disabled).toBe(false);
    expect($('.cause-sentence')).toBe(sentence);
    expect(page.now()).toBe(read);
    expect(turned).toHaveLength(pages);
  });

  it('the app is told of every page that turns, and of the sitting being left', async () => {
    const { room, turned, $ } = await asked('学校', ['明日', '学校', 'で', 'ね', '。']);
    $('.lesson-option').click();
    await settle();
    $('#cause-next').click();
    room.stop();
    expect(turned.at(-1)).toBeNull();
    expect(new Set(turned).size).toBe(turned.length);
    expect(turned.length).toBeGreaterThan(3);
  });

  it('a voice ends with the lesson’s page it was started on, and with nothing less', () => {
    const stops = [];
    const S = { view: 'lessons', stack: [], strokes: null, review: null, lessonPage: '1|teach' };
    const turn = vm.runInNewContext(
      corridorDeclarations('corridor.js', [
        'cardFaceKey',
        'reviewVoiceFace',
        'retireCardAudioOnFaceChange',
      ]) + ';retireCardAudioOnFaceChange',
      {
        S,
        voiceLayer: { stop: () => stops.push(S.lessonPage) },
        deviceVoice: { cancel() {} },
        readAloud: {},
        stopRecAudio() {},
      },
    );
    turn();
    turn();
    expect(stops).toEqual(['1|teach']);
    S.lessonPage = '1|ask';
    turn();
    S.lessonPage = null;
    turn();
    expect(stops).toEqual(['1|teach', '1|ask', null]);
  });
});

describe('the whole path on the real dictionary', () => {
  it('three words missed with one kanji in common lead to that reading, and mending it brings back all three', () => {
    const t = 20000 * DAY;
    const record = {
      revlog: [],
      obslog: ['電話', '電車', '電気'].flatMap((w, i) => [
        [t + i, 'dojo', `word:${w}`, 1, 'kanji'],
        [t + 10 + i, 'probe', `word:${w}`, 1, 0],
      ]),
    };
    const read = createLearner(loop);
    expect(loop.shared(read(record))[0]).toMatchObject({ node: 'kanji:電=デン@reading' });
    let knows = false;
    const asked = [];
    const steps = [];
    for (let i = 1; i < 60; i += 1) {
      // one sitting a day, eight steps at most
      const now = t + Math.floor(i / 8) * DAY + (i % 8) * 60000 + DAY;
      const step = loop.next(read(record), now);
      if (!step) continue;
      asked.push(step.node);
      steps.push(`${step.do} ${step.node}`);
      if (step.do === 'teach' && step.node === 'kanji:電=デン@reading') knows = true;
      const ok = /電/u.test(step.node) && /@(reading|card)$/u.test(step.node) ? knows : true;
      record.obslog = [
        ...record.obslog,
        loopRow(now, step.node, ok, {
          method: step.do === 'teach' ? step.method : '',
          place: step.place || 'plain',
        }),
      ];
    }
    expect(asked[0]).toBe('kanji:電=デン@reading');
    // it teaches the one thing that was missing and nothing else, and goes back to every word that failed
    expect(steps.filter((s) => s.startsWith('teach'))).toEqual(['teach kanji:電=デン@reading']);
    for (const w of ['電話', '電車', '電気']) expect(steps).toContain(`return word:${w}@reading`);
    const state = read(record);
    for (const w of ['電話', '電車', '電気'])
      for (const a of ['card', 'reading'])
        expect(loop.isOpen(state, `word:${w}@${a}`), `${w} ${a}`).toBe(false);
  });
});
