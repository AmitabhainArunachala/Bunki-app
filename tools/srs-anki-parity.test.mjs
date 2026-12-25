/**
 * Bunki's scheduler held to Anki's own, number by number.
 *
 * The reference is Anki 26.11's engine itself: tools/fixtures/anki/generate.py asks it what each of the four answers would
 * do at every step of 120 made-up histories, answered at every hour of a Japanese day, under three settings (the pin,
 * Gentle, and a learner's own weights). Bunki's scheduler (modules/srs-days.mjs, the only one any surface uses) must give
 * the same wait. Anki keeps its numbers in single precision and stores them rounded, so a wait that falls on a rounding
 * edge may differ by a day, or by two where the wait is long; nothing else may.
 */
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { describe, expect, it } from 'vitest';
import * as days from '../prototypes/corridor/modules/srs-days.mjs';
import * as raw from '../prototypes/corridor/vendor/shared-study-engine/client/vendor/srs-core.mjs';
import * as fsrsApi from '../prototypes/corridor/vendor/shared-study-engine/client/vendor/ts-fsrs.mjs';

const read = (path) => readFileSync(new globalThis.URL(path, import.meta.url), 'utf8');
const pin = JSON.parse(read('../prototypes/corridor/data/fsrs-pin.json'));
const anki = JSON.parse(read('./fixtures/anki/anki-26.11-histories.json'));
const DAY = 86_400_000;
const REVIEW = 2;
/** the histories' clock is Japan's whatever this machine's is: 9 hours east, the day from 04:00 */
const japan = () => 5 * 3_600_000;
const learnerOf = (policy) => ({
  w: policy.w,
  retention: policy.retention,
  learningSteps: policy.learningSteps,
});

/** every answer of every history, Bunki's beside Anki's, each step taken from the state Anki was in */
function compare(schedulerFor) {
  const rows = [];
  for (const policy of anki.policies) {
    const scheduler = schedulerFor(policy);
    for (const history of policy.histories) {
      let card = null;
      for (const [seconds, grade, answers] of history) {
        const at = new Date(seconds * 1000);
        const all = scheduler.repeat(card ?? fsrsApi.createEmptyCard(at), at);
        answers.forEach(([ankiDays, ankiSeconds, stability], i) => {
          const next = all[i + 1].card;
          rows.push({
            policy: policy.name,
            grade: i + 1,
            anki: [ankiDays, ankiSeconds],
            bunki:
              next.state === REVIEW
                ? [next.scheduled_days, 0]
                : [0, Math.round((next.due.getTime() - at.getTime()) / 1000)],
            memory: Math.abs(next.stability - stability) / stability,
          });
        });
        const [ankiDays, , stability, difficulty] = answers[grade - 1];
        card = { ...all[grade].card, stability, difficulty };
        if (ankiDays) {
          card.scheduled_days = ankiDays;
          card.due = new Date(at.getTime() + ankiDays * DAY);
        }
      }
    }
  }
  return rows;
}
const same = (row) => row.anki[0] === row.bunki[0] && row.anki[1] === row.bunki[1];

describe("Anki's own engine and Bunki's scheduler", () => {
  const rows = compare((policy) => days.createScheduler(fsrsApi, pin, learnerOf(policy), japan));

  it('compares the histories Anki answered', () => {
    expect(anki).toMatchObject({ anki: '26.11', dayStartsAt: 4, 'made-up': true });
    expect(anki.policies.map((p) => p.name)).toEqual(['pin', 'gentle', 'fitted']);
    expect(rows.length).toBe(6720);
  });

  it('waits exactly as long on every learning and relearning step', () => {
    expect(rows.filter((row) => row.anki[1] !== row.bunki[1])).toEqual([]);
  });

  it('gives the same number of days, but for a day or two on a rounding edge', () => {
    const off = rows.filter((row) => !same(row));
    const far = off.filter((row) => {
      const by = Math.abs(row.anki[0] - row.bunki[0]);
      return by > 1 && (by > 2 || by / row.anki[0] > 0.01);
    });
    expect(far).toEqual([]);
    expect(off.length / rows.length).toBeLessThan(0.01);
  });

  it('holds the same memory strength', () => {
    expect(rows.filter((row) => row.memory > 0.01)).toEqual([]);
  });

  it("would catch the days counted by UTC and the library's own steps, as they were until 2026-12-23", () => {
    const before = compare((policy) => raw.createScheduler(fsrsApi, pin, learnerOf(policy)));
    expect(before.filter((row) => !same(row)).length / before.length).toBeGreaterThan(0.1);
  });
});

describe('the pin', () => {
  // Anki 26.11's shipped defaults, read from its source (rslib/src/deckconfig/mod.rs and fsrs-rs 6.6.2 DEFAULT_PARAMETERS)
  it("is what Anki ships: FSRS-6's weights, 90 percent, 1m 10m and 10m", () => {
    expect(pin.w).toEqual([
      0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835,
      0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542,
    ]);
    expect(pin).toMatchObject({
      requestRetention: 0.9,
      maximumInterval: 36500,
      learningSteps: ['1m', '10m'],
      relearningSteps: ['10m'],
      enableShortTerm: true,
      enableFuzz: false,
    });
  });
});

/** a card answered at these instants (ms) with these grades, on Japan's clock */
function answered(scheduler, times, grades) {
  let card = fsrsApi.createEmptyCard(new Date(times[0]));
  const given = [];
  times.forEach((t, i) => {
    card = scheduler.next(card, new Date(t), grades[i]).card;
    given.push(card.state === REVIEW ? card.scheduled_days : 0);
  });
  return { card, given };
}
const start = Date.parse('2027-01-10T20:00:00+09:00');

describe('published FSRS-6 vectors', () => {
  const scheduler = days.createScheduler(fsrsApi, pin, null, japan);

  it('the memory state after Again, then five Goods at 0, 1, 3, 8 and 21 days', () => {
    let at = start;
    const times = [0, 0, 1, 3, 8, 21].map((wait) => (at += wait * DAY));
    const { card } = answered(scheduler, times, [1, 3, 3, 3, 3, 3]);
    expect(card.stability).toBeCloseTo(53.62691, 3);
    expect(card.difficulty).toBeCloseTo(6.3574867, 4);
  });

  it('the days after each of thirteen answers, each given when it was due', () => {
    let card = fsrsApi.createEmptyCard(new Date(start));
    let at = start;
    const given = [3, 3, 3, 3, 3, 3, 1, 1, 3, 3, 3, 3, 3].map((grade) => {
      card = scheduler.next(card, new Date(at), grade).card;
      at = card.due.getTime();
      return card.state === REVIEW ? card.scheduled_days : 0;
    });
    expect(given).toEqual([0, 2, 11, 46, 163, 498, 0, 0, 2, 4, 7, 12, 21]);
  });
});

describe('what must hold for every card', () => {
  /** a small fixed-seed generator, so a failure can be run again */
  function random(seed) {
    let state = seed;
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  it('Again is soonest, then Hard, Good and Easy; a known card never comes back the day it was answered well', () => {
    const next = random(20261223);
    const wrong = [];
    for (const policy of anki.policies) {
      const scheduler = days.createScheduler(fsrsApi, pin, learnerOf(policy), japan);
      for (let h = 0; h < 150; h += 1) {
        let at = start + Math.floor(next() * 90 * DAY);
        let card = fsrsApi.createEmptyCard(new Date(at));
        for (let step = 0; step < 12; step += 1) {
          const all = scheduler.repeat(card, new Date(at));
          const [again, hard, good, easy] = [1, 2, 3, 4].map((g) => all[g].card);
          const waits = [again, hard, good, easy].map((c) => c.due.getTime() - at);
          // equal only where both answers already wait the longest time there is, a hundred years
          const longest = pin.maximumInterval * DAY;
          const later = (a, b) => a < b || (a === longest && b === longest);
          if (!(waits[0] < waits[1] && later(waits[1], waits[2]) && later(waits[2], waits[3])))
            wrong.push({ waits, card });
          if (card.state === REVIEW && hard.scheduled_days < 1) wrong.push({ waits, card });
          if (easy.state !== REVIEW || easy.scheduled_days < 1) wrong.push({ waits, card });
          const grade = 1 + Math.floor(next() * 4);
          // the date shown before the answer is the date the answer saves
          const saved = scheduler.next(card, new Date(at), grade).card;
          if (saved.due.getTime() !== all[grade].card.due.getTime())
            wrong.push({ saved, shown: all[grade].card });
          card = saved;
          at = Math.max(
            at + 60_000,
            card.due.getTime() + Math.floor((next() - 0.3) * 20 * 3_600_000),
          );
        }
      }
    }
    expect(wrong.slice(0, 3)).toEqual([]);
  });

  it('a pace with fewer steps chosen in the middle of learning never lets a missed card out of learning', () => {
    const usual = days.createScheduler(fsrsApi, pin, null, japan);
    const gentle = days.createScheduler(
      fsrsApi,
      pin,
      { retention: 0.85, learningSteps: ['10m'] },
      japan,
    );
    const onSecondStep = usual.next(
      fsrsApi.createEmptyCard(new Date(start)),
      new Date(start),
      3,
    ).card;
    const missed = gentle.next(onSecondStep, new Date(start + 600_000), 1).card;
    expect(missed.state).not.toBe(REVIEW);
    expect(missed.due.getTime()).toBe(start + 1_200_000);
  });

  it('a clock set back after an answer neither throws nor shortens the wait', () => {
    const scheduler = days.createScheduler(fsrsApi, pin, null, japan);
    const { card } = answered(scheduler, [start, start + 600_000], [3, 3]);
    const next = scheduler.next(card, new Date(start - 3 * DAY), 3).card;
    expect(next.last_review.getTime()).toBe(start + 600_000);
    expect(next.due.getTime()).toBeGreaterThan(card.last_review.getTime());
  });
});

describe("the study day is the learner's own, from 04:00", () => {
  const module = new globalThis.URL('../prototypes/corridor/modules/srs-days.mjs', import.meta.url)
    .href;
  const fsrs = new globalThis.URL(
    '../prototypes/corridor/vendor/shared-study-engine/client/vendor/ts-fsrs.mjs',
    import.meta.url,
  ).href;
  const program = `
    const days = await import(${JSON.stringify(module)}), api = await import(${JSON.stringify(fsrs)});
    const pin = ${JSON.stringify(pin)}, scheduler = days.createScheduler(api, pin);
    const wait = (from, to) => {
      let card = api.createEmptyCard(new Date(from));
      card = scheduler.next(card, new Date(from), 3).card;
      return scheduler.next(card, new Date(to), 3).card.scheduled_days;
    };
    console.log(JSON.stringify({
      tenMinutes: Array.from({ length: 24 }, (_, h) => wait(new Date(2027, 0, 12, h, 52), new Date(2027, 0, 12, h, 52 + 10))),
      evening: wait(new Date(2027, 0, 12, 22, 0), new Date(2027, 0, 13, 7, 0)),
      pastMidnight: wait(new Date(2027, 0, 12, 23, 55), new Date(2027, 0, 13, 0, 5)),
      days: [days.dayOf(new Date(2027, 0, 13, 3, 59)), days.dayOf(new Date(2027, 0, 13, 4, 0))],
    }));`;
  const zones = ['Asia/Tokyo', 'UTC', 'America/New_York', 'Asia/Kolkata', 'Pacific/Auckland'];

  it.each(zones)(
    '%s: ten minutes apart is a day only across 04:00, and an evening and the next morning are a day',
    (zone) => {
      const run = spawnSync(process.execPath, ['--input-type=module', '-e', program], {
        encoding: 'utf8',
        env: { ...process.env, TZ: zone },
      });
      expect(run.stderr).toBe('');
      const out = JSON.parse(run.stdout);
      // one Good, then a second ten minutes later: 2 days, at any hour but the one the day turns in
      const oneDayApart = out.evening;
      expect(oneDayApart).toBeGreaterThan(2);
      expect(out.tenMinutes).toEqual(
        Array.from({ length: 24 }, (_, h) => (h === 3 ? oneDayApart : 2)),
      );
      expect(out.pastMidnight).toBe(2);
      expect(out.days).toEqual(['2027-01-12', '2027-01-13']);
    },
  );
});
