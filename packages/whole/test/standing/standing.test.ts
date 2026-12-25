import { describe, expect, it } from 'vitest';

import type { HowWell, Sense, Standing, StudyDay, Target } from '../../src/core/types';
import { createStanding, standBy, unpack } from '../../src/standing/index';
import type { CardView, Cut, Mark } from '../../src/standing/types';

import { DAY, Learner, TARGETS, shelfOf, target } from './learner';

function bench(targets: Target[] = TARGETS) {
  const learner = new Learner();
  const part = createStanding({
    sources: learner,
    shelf: shelfOf(targets),
    cuts: learner,
    answers: learner,
  });
  return { learner, part };
}

const cutOf = (targets: Target[], by: Cut['by'] = 'desk'): Cut => ({
  by,
  chars: 1000,
  words: targets.map((on) => ({ on: [on], carries: true })),
});

describe('where every word stands', () => {
  it('a hundred targets, twenty of each kind, show what the record holds', () => {
    const { learner, part } = bench();
    const want: HowWell[] = [];
    TARGETS.forEach((on, n) => {
      const row = n % 5;
      if (row === 1) learner.mark(on, 'looked-up');
      if (row === 2) learner.card(on, { intervalDays: 4 });
      if (row === 3) learner.card(on, { intervalDays: 40 });
      if (row === 4) learner.card(on, { intervalDays: 40, suspended: true });
      want.push((['new', 'met', 'learning', 'known', 'resting'] as const)[row] ?? 'new');
    });
    expect(TARGETS.map((on) => part.standing(on).eye.well)).toEqual(want);
    expect([...part.bytes()].map((b) => unpack(b).eye.well)).toEqual(want);
    expect(TARGETS.every((on) => part.standing(on).ear.well === 'new')).toBe(true);
  });

  it('a known word whose card comes round today is both', () => {
    const { learner, part } = bench();
    const on = target('word', 0);
    const view = learner.card(on, { intervalDays: 30, dueAt: learner.now + 3_600_000 });
    expect(part.standing(on).eye).toEqual({ well: 'known', today: true });
    expect(part.because(on)).toEqual({ eye: view.card.key, ear: null });
  });

  it('eye and ear are two', () => {
    const { learner, part } = bench();
    const on = target('word', 1);
    learner.card(on, { ability: 'read', intervalDays: 60 });
    learner.mark(on, 'caught', 'ear');
    expect(part.standing(on)).toEqual({
      eye: { well: 'known', today: false },
      ear: { well: 'met', today: false },
    });
  });

  it('of several cards the weakest speaks, one set aside only when there is no other', () => {
    const { learner, part } = bench();
    const on = target('kanji', 2);
    learner.card(on, { intervalDays: 90 });
    const weak = learner.card(on, { intervalDays: 2 });
    learner.card(on, { intervalDays: 1, suspended: true, dueAt: learner.now });
    expect(part.standing(on).eye).toEqual({ well: 'learning', today: false });
    expect(part.because(on).eye).toBe(weak.card.key);
    const alone = target('kanji', 3);
    learner.card(alone, { suspended: true });
    part.changed(alone);
    expect(part.standing(alone).eye.well).toBe('resting');
  });

  it('the learner saying so makes it known, setting aside makes it rest, taking back undoes both', () => {
    const { learner, part } = bench();
    const on = target('pattern', 4);
    part.bytes();
    learner.mark(on, 'i-know-this');
    expect(part.standing(on).eye.well).toBe('new');
    part.changed(on);
    expect(part.standing(on).eye.well).toBe('known');
    learner.sleep();
    learner.mark(on, 'set-aside');
    part.changed(on);
    expect(part.standing(on).eye.well).toBe('resting');
    learner.sleep();
    learner.mark(on, 'taken-back');
    part.changed(on);
    expect(part.standing(on).eye.well).toBe('met');
  });

  it('a look-up turns new into met and nothing else', () => {
    const { learner, part } = bench();
    const before = Uint8Array.from(part.bytes());
    const on = target('part', 5);
    learner.mark(on, 'looked-up');
    part.changed(on);
    const after = part.bytes();
    const moved = [...after].flatMap((b, n) => (b === before[n] ? [] : [n]));
    expect(moved).toEqual([shelfOf(TARGETS).numberOf(on)]);
    expect(part.standing(on)).toEqual({
      eye: { well: 'met', today: false },
      ear: { well: 'new', today: false },
    });
  });

  it('thrown away and made again the table is the same byte for byte', () => {
    const { learner, part } = bench();
    TARGETS.forEach((on, n) => {
      if (n % 3 === 0)
        learner.card(on, {
          ability: n % 2 ? 'hear' : 'read',
          intervalDays: n,
          dueAt: learner.now + n * 3_600_000,
        });
      if (n % 7 === 0) learner.mark(on, 'explained', 'ear');
      part.changed(on);
    });
    const kept = Uint8Array.from(part.bytes());
    expect(part.remake()).toEqual(kept);
    expect(kept.length).toBe(100);
  });

  it('at four only the bit for today is made new', () => {
    const { learner, part } = bench();
    const on = target('word', 6);
    learner.card(on, { intervalDays: 30, dueAt: learner.now + DAY });
    const before = Uint8Array.from(part.bytes());
    learner.sleep();
    part.newDay();
    const after = part.bytes();
    expect([...after].every((b, n) => ((b ^ (before[n] ?? 0)) & 0b0111_0111) === 0)).toBe(true);
    expect(part.standing(on).eye).toEqual({ well: 'known', today: true });
    expect(part.remake()).toEqual(Uint8Array.from(after));
  });
});

describe('how much of a text a learner would follow', () => {
  function article() {
    const b = bench();
    const words = TARGETS.slice(0, 10);
    words
      .slice(0, 6)
      .forEach((on, n) =>
        b.learner.card(on, { intervalDays: 30, dueAt: b.learner.now + (n + 0.5) * DAY }),
      );
    b.learner.card(words[6] as Target, { intervalDays: 2, dueAt: b.learner.now + 3_600_000 });
    b.learner.mark(words[7] as Target, 'looked-up');
    b.learner.text('article@1', {
      by: 'desk',
      chars: 1000,
      words: [
        ...words.map((on) => ({ on: [on], carries: true })),
        { on: [], carries: false },
        { on: [], carries: true },
      ],
    });
    return { ...b, words };
  }

  it('counts the running words that carry meaning, as counted by hand', () => {
    const { part, words } = article();
    expect(part.howMuch('article@1', 'eye')).toEqual({
      of: 11,
      known: 6,
      due: [words[0], words[6]],
      learning: [words[6]],
      fresh: [words[8], words[9]],
      minutes: 4,
      cut: 'desk',
    });
    expect(part.howMuch('article@1', 'ear')).toMatchObject({ of: 11, known: 0 });
  });

  it('the number does not fall because a day went by', () => {
    const { learner, part } = article();
    const tonight = part.howMuch('article@1', 'eye');
    for (let night = 0; night < 5; night += 1) {
      learner.sleep();
      part.newDay();
      const morning = part.howMuch('article@1', 'eye');
      expect(morning).toMatchObject({ of: 11, known: 6 });
      expect(morning === 'no text' ? 0 : morning.due.length).toBeGreaterThanOrEqual(
        tonight === 'no text' ? 0 : 2,
      );
    }
  });

  it('broken on purpose: a rule that takes a due word out of the known is caught by the same check', () => {
    const fallsWithTheDay = (
      sense: Sense,
      cards: CardView[],
      marks: Mark[],
      day: StudyDay,
    ): Standing => {
      const s = standBy(sense, cards, marks, day).standing;
      return s.today && s.well === 'known' ? { well: 'learning', today: true } : s;
    };
    const { learner, words } = article();
    const knownBy = (rule: typeof fallsWithTheDay) =>
      words.filter(
        (on) =>
          rule('eye', learner.cardsFor(on), learner.marksFor(on), learner.day()).well === 'known',
      ).length;
    const right = (...a: Parameters<typeof fallsWithTheDay>) => standBy(...a).standing;
    const tonight = { right: knownBy(right), broken: knownBy(fallsWithTheDay) };
    learner.sleep();
    expect(knownBy(right)).toBe(tonight.right);
    expect(knownBy(fallsWithTheDay)).toBeLessThan(tonight.broken);
  });

  it('reading a text to its end changes no byte', () => {
    const { part } = article();
    const before = Uint8Array.from(part.bytes());
    part.howMuch('article@1', 'eye');
    part.howMuch('article@1', 'ear');
    expect(part.bytes()).toEqual(before);
  });

  it('where there is no text there is no percentage, and a browser cut says so', () => {
    const { learner, part } = bench();
    expect(part.howMuch('film@1', 'ear')).toBe('no text');
    learner.text('page@1', cutOf(TARGETS.slice(0, 3), 'browser'));
    expect(part.howMuch('page@1', 'eye')).toMatchObject({ cut: 'browser', of: 3 });
  });

  it('where several entries are left for a word the best known of them counts', () => {
    const { learner, part } = bench();
    const [a, b] = [target('word', 11), target('word', 12)];
    learner.card(b, { intervalDays: 50 });
    learner.text('page@2', { by: 'browser', chars: 20, words: [{ on: [a, b], carries: true }] });
    expect(part.howMuch('page@2', 'eye')).toMatchObject({ of: 1, known: 1, fresh: [] });
  });
});

describe('what stays', () => {
  function asked(count: number, rightLater: number) {
    const { learner, part } = bench();
    for (let n = 0; n < count; n += 1) {
      const on = target('word', n);
      learner.ask(on, 0, true);
      learner.ask(on, 6 * DAY, false);
      learner.ask(on, 8 * DAY, n < rightLater);
    }
    return { learner, part };
  }

  it('says not enough yet at 49 and gives the share counted by hand at 50', () => {
    expect(asked(49, 40).part.whatStays('word', 7, 100 * DAY)).toMatchObject({
      of: 49,
      share: 'not enough yet',
    });
    expect(asked(50, 40).part.whatStays('word', 7, 100 * DAY)).toMatchObject({
      of: 50,
      right: 40,
      share: 0.8,
    });
  });

  it('an answer six days old changes nothing in the figure for seven', () => {
    const { learner, part } = asked(50, 40);
    const before = part.whatStays('word', 7, 100 * DAY);
    learner.ask(target('word', 0), 6 * DAY + 1, false);
    expect(part.whatStays('word', 7, 100 * DAY)).toEqual(before);
  });

  it('what is too young or not asked since is left out and counted beside it', () => {
    const { learner, part } = asked(50, 50);
    learner.ask(target('word', 60), 99 * DAY, true);
    learner.ask(target('word', 61), 0, true);
    learner.ask(target('word', 62), 0, true, true);
    expect(part.whatStays('word', 7, 100 * DAY)).toMatchObject({
      of: 50,
      share: 1,
      tooYoung: 1,
      notAskedSince: 1,
    });
    expect(part.whatStays('kanji', 7, 100 * DAY)).toMatchObject({ of: 0, share: 'not enough yet' });
  });
});

describe('three things for tonight', () => {
  it('offers three and never a list: today’s words first, then what can be followed, then taste', () => {
    const { learner, part } = bench();
    const known = TARGETS.slice(0, 10);
    known.forEach((on) => learner.card(on, { intervalDays: 30 }));
    const due = TARGETS.slice(20, 25);
    due.forEach((on) => learner.card(on, { intervalDays: 30, dueAt: learner.now }));
    learner.text('easy@1', cutOf(known));
    learner.text('hard@1', cutOf(TARGETS.slice(40, 50)));
    learner.text('due-one@1', cutOf([...known, ...due.slice(0, 1)]));
    learner.text('due-all@1', cutOf([...TARGETS.slice(40, 44), ...due]));
    const offers = [
      { text: 'hard@1', taste: 9 },
      { text: 'easy@1', taste: 1 },
      { text: 'film@1', taste: 9 },
      { text: 'due-one@1', taste: 0 },
      { text: 'due-all@1', taste: 0 },
    ] as const;
    expect(part.tonight([...offers], 'eye').map((o) => o.text)).toEqual([
      'due-all@1',
      'due-one@1',
      'easy@1',
    ]);
  });
});

describe('open pieces', () => {
  it.todo(
    'step 2: the sources read the study engine’s worked-out cards and the list beside the engine',
  );
  it.todo(
    'step 2: the shelf’s running numbers come from the desk, all five kinds and each meaning of a word',
  );
  it.todo(
    'step 2: the day comes from the app’s own rule that turns at four, and whatStays counts by those days',
  );
  it.todo('step 2: thirty thousand targets are made in under a second on a four-year-old phone');
  it.todo('step 2: after an answer the table is right within a frame, measured');
  it.todo('step 2: a card that asks to say or to write speaks for neither eye nor ear yet');
  it.todo('step 2: whether a word set aside counts among the known in howMuch');
  it.todo(
    'step 3: the four lines are drawn as the browser’s own highlights; the switch off, today’s words, all',
  );
  it.todo(
    'step 3: the pace behind minutes is the learner’s own, and the share at which a text can be followed is set',
  );
  it.todo(
    'step 5: on a foreign page the browser cuts, and a mark appears only where one entry is left',
  );
  it.todo(
    'step 6: beside a film the ear’s standing counts, and a film without text says its level',
  );
});
