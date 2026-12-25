import { describe, expect, it } from 'vitest';
import type { DoorCall, Line, NoteId, Target } from '../../src/core/types';
import {
  FACES,
  brokenThinker,
  createMind,
  handClock,
  plainRule,
  standInEar,
  standInJudge,
  standInThinker,
  standInVoice,
  writeCard,
  WAVE_MS,
  type Thinker,
  type Told,
  type Wave,
} from '../../src/mind/index';

const urge: Target = { kind: 'word', id: 'entry:1000#s1' };
const n = (i: number): NoteId => `a:${i}`;

/** An invented learner who has looked one word up three times and now has a finger on it. */
const told: Told = {
  face: 'takumi',
  card: writeCard({
    at: 0,
    level: { set: 'N3', reads: 'N3', hears: 'N4', says: 'N5' },
    seen: [1, 2, 3].map((i) => ({ note: n(i), on: urge, why: 'looked up' as const, at: i })),
    read: [],
    due: [],
    hand: [],
    wishes: [],
    days: { usually: 'evening', minutes: 20 },
  }),
  talk: [],
  now: { room: 'reader', on: urge, last: [] },
};

const quickLine: Line = {
  id: 'line:quick',
  en: 'Here it pushes somebody on.',
  ja: 'ここでは人を促しています。',
  rests: [],
};
const deepLine: Line = {
  id: 'line:deep',
  en: 'A longer thought.',
  ja: 'もう少し長い説明。',
  rests: [],
};

async function run(quick: Thinker | undefined, deep: Thinker | undefined, clock = handClock()) {
  const mind = createMind({ ...(quick ? { quick } : {}), ...(deep ? { deep } : {}) }, { clock });
  const seen: Wave[] = [];
  const done = mind.answer(told, (wave) => seen.push(wave));
  await clock.advance(WAVE_MS.deep + 1);
  return { ...(await done), seen };
}

describe('an answer in three waves', () => {
  it('shows our own line first, then the quick one, then the deep one', async () => {
    const clock = handClock();
    const { seen, missed } = await run(
      standInThinker('quick', [quickLine], 900, clock),
      standInThinker('deep', [deepLine], 4_000, clock),
      clock,
    );
    expect(seen.map((w) => [w.wave, w.took])).toEqual([
      ['own', 0],
      ['quick', 900],
      ['deep', 4_000],
    ]);
    expect(seen[0]?.lines[0]?.en).toBe(
      'This one has come up 3 times lately. Try it once before you look.',
    );
    expect(seen[0]?.lines[0]?.ja).toBe('最近3回出てきました。見る前に、一度思い出してみましょう。');
    expect(missed).toEqual([]);
  });

  it('drops a wave that comes after its limit (broken on purpose: a quick one that takes three seconds)', async () => {
    const clock = handClock();
    const { seen, missed } = await run(
      standInThinker('slow', [quickLine], 3_000, clock),
      undefined,
      clock,
    );
    expect(seen.map((w) => w.wave)).toEqual(['own']);
    expect(missed).toContainEqual({ wave: 'quick', why: 'late' });
  });

  it('drops the quick line when the deep one was there first', async () => {
    const clock = handClock();
    const { seen, missed } = await run(
      standInThinker('quick', [quickLine], 1_500, clock),
      standInThinker('deep', [deepLine], 1_000, clock),
      clock,
    );
    expect(seen.map((w) => w.wave)).toEqual(['own', 'deep']);
    expect(missed).toEqual([{ wave: 'quick', why: 'overtaken' }]);
  });

  it('stays quiet about a provider that fails, and still answers', async () => {
    const { seen, missed } = await run(brokenThinker('down'), undefined);
    expect(seen.map((w) => w.wave)).toEqual(['own']);
    expect(missed).toContainEqual({ wave: 'quick', why: 'failed' });
  });

  it('does not show a provider’s line that carries its own number', async () => {
    const clock = handClock();
    const lying: Line = {
      id: 'line:lying',
      en: 'You looked it up 12 times.',
      ja: '12回調べました。',
      rests: [],
    };
    const { seen, missed } = await run(
      standInThinker('lying', [lying], 500, clock),
      undefined,
      clock,
    );
    expect(seen.map((w) => w.wave)).toEqual(['own']);
    expect(missed).toContainEqual({ wave: 'quick', why: 'nothing to show' });
  });

  it.todo(
    'step 3: the first wave is the entry itself, drawn by the host within a third of a second',
  );
  it.todo(
    'step 3: a hint, a second try, and then always the answer; a look-up is answered at once',
  );
  it.todo('step 4: the third wave runs only where it is worth it');
});

describe('exchange of a provider', () => {
  it('works with no provider at all, only more quietly', async () => {
    const { seen, missed } = await run(undefined, undefined);
    expect(seen.map((w) => w.by)).toEqual(['plain-rule']);
    expect(missed.map((m) => m.why)).toEqual(['nobody there', 'nobody there']);
  });

  it('takes another provider in one place, and the caller sees the same shape', async () => {
    const clock = handClock();
    const mind = createMind({ quick: standInThinker('first', [quickLine], 100, clock) }, { clock });
    const ask = async () => {
      const done = mind.answer(told, () => {});
      await clock.advance(WAVE_MS.deep + 1);
      return (await done).shown.map((w) => w.by);
    };
    expect(await ask()).toEqual(['plain-rule', 'first']);
    mind.swap('quick', standInThinker('second', [quickLine], 100, clock));
    expect(await ask()).toEqual(['plain-rule', 'second']);
    mind.swap('quick', undefined);
    expect(await ask()).toEqual(['plain-rule']);
  });

  it('says nothing about a card that is still being asked', async () => {
    const said = await plainRule.think({
      ...told,
      now: { ...told.now, card: { on: urge, phase: 'asked' } },
    });
    expect(said.lines).toEqual([]);
  });

  it('has stand-ins for ear, judge and voice that need no network and make no sound', async () => {
    async function* nothing(): AsyncIterable<never> {}
    const first = async <T>(from: AsyncIterable<T>): Promise<T | undefined> => {
      for await (const one of from) return one;
      return undefined;
    };
    expect(await first(standInEar.hear(nothing()))).toEqual({ words: [], final: true });
    expect(await standInJudge.look('talk:x@1')).toEqual([]);
    expect((await first(standInVoice.say(quickLine, 'aki')))?.sound).toEqual({
      ref: 'sound:stand-in-aki@0',
      voice: 'aki',
    });
  });

  it.todo('step 3: the plain rule and every provider sit the same exam');
  it.todo(
    'step 3: a real provider behind Thinker, called through the server and never from the page',
  );
  it.todo('step 5: ear, judge and voice for a spoken turn (contracts, section 20)');
});

describe('a talk asks the same mind', () => {
  const all = async (from: AsyncIterable<Line | DoorCall>): Promise<string[]> => {
    const ids: string[] = [];
    for await (const piece of from) if ('ja' in piece) ids.push(piece.id);
    return ids;
  };

  it('what was heard goes in, the waves come out line by line, and a cut is remembered', async () => {
    const asked: Told[] = [];
    const listening: Thinker = {
      id: 'listening',
      think: (one) => {
        asked.push(one);
        return Promise.resolve({ lines: [quickLine] });
      },
    };
    const mind = createMind({ quick: listening }, { face: 'aki', now: () => 7 });
    const turn = mind.begin(told.card, told.now);
    turn.add([{ letters: 'きのう映画を見ました', from: 0, to: 900, sure: 0.9 }]);
    expect(await all(turn.answer())).toEqual(['plain:often', 'line:quick']);
    turn.cut('line:quick', 2);
    turn.add([{ letters: 'はい', from: 0, to: 300, sure: 0.9 }]);
    await all(turn.answer());

    expect(asked.map((one) => one.asked)).toEqual(['きのう映画を見ました', 'はい']);
    expect(asked[1]?.talk.find((past) => past.text === quickLine.ja)).toMatchObject({
      by: 'aki',
      cut: 2,
    });
  });

  it('broken on purpose: a mind that fails says nothing, and the talk goes on', async () => {
    const mind = createMind({ quick: brokenThinker('down') });
    const turn = mind.begin(told.card, { room: 'talk', last: [] });
    turn.add([{ letters: 'こんにちは', from: 0, to: 300, sure: 0.9 }]);
    expect(await all(turn.answer())).toEqual([]);
  });
});

describe('seven faces', () => {
  it('has four that speak and three that only write, and all say they are programs', () => {
    expect(FACES).toHaveLength(7);
    expect(FACES.filter((f) => f.speaks).map((f) => f.id)).toEqual([
      'sakura',
      'asahi',
      'aki',
      'takumi',
    ]);
    expect(FACES.every((f) => f.is === 'a program' && f.name.en && f.name.ja)).toBe(true);
  });

  it('turns off the faces, the voices or both with one switch', () => {
    const mind = createMind();
    expect(mind.who(told)).toMatchObject({ face: { id: 'takumi' }, aloud: true });
    mind.switch({ voices: false });
    expect(mind.who(told)).toMatchObject({ face: { id: 'takumi' }, aloud: false });
    mind.switch({ faces: false, voices: true });
    expect(mind.who(told)).toMatchObject({ face: { id: 'yohaku' }, aloud: false });
  });

  it.todo('step 5: a face sends the learner on to another one');
  it.todo('step 6: the cat repeats yesterday’s slip until the learner explains it');
});
