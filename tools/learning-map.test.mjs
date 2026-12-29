/* global URL */
/**
 * What the learning loop is told about Bunki (prototypes/corridor/modules/learning-map.mjs, learning-room.mjs), on Bunki's own
 * dictionary: the record read as evidence, what rests on what, and questions with exactly one right answer.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createLearningLoop, parseEvent } from '../prototypes/corridor/modules/learning-loop.mjs';
import {
  createLearner,
  createLearningMap,
  itemOf,
  loopRow,
  recordEvents,
} from '../prototypes/corridor/modules/learning-map.mjs';
import { makeQuestion } from '../prototypes/corridor/modules/learning-room.mjs';
import { rng } from './learning-loop-sim.mjs';

const json = (name) =>
  JSON.parse(
    readFileSync(
      new URL(`../prototypes/corridor/data/share_alike/${name}.json`, import.meta.url),
      'utf8',
    ),
  );
const dict = json('dict').words;
const { kanji } = json('kanji');
const older = json('words').words;
const word = (id) =>
  Object.hasOwn(dict, id)
    ? { r: dict[id].r, m: dict[id].m, readings: String(older[id]?.r || '').split('; ') }
    : null;
const words = Object.entries(dict)
  .filter(([, r]) => r.k?.length)
  .map(([w, r]) => [w, Number(r.jlpt?.slice(1)) || 0])
  .sort((a, b) => b[1] - a[1])
  .map(([w]) => w);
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
    const mine = events.filter((e) => e.id.startsWith('o17'));
    expect(mine.map((e) => [e.type, e.node, e.method || e.place])).toEqual([
      ['taught', 'kanji:電=デン@reading', 'try'],
      ['answer', 'kanji:電=デン@reading', '電車'],
    ]);
  });
  it('changes nothing in the record it reads', () => {
    const before = JSON.stringify(record);
    recordEvents(record);
    expect(JSON.stringify(record)).toBe(before);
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
