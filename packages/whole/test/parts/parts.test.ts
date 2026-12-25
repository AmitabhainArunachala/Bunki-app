/** The parts wired for one invented learner, with no screen and no room: who may move a date, which try it was, and one
 *  note for one deed. */
import { beforeAll, describe, expect, it } from 'vitest';
import { placeIn } from '../../src/core/place';
import type { Encounter, Id, Note, Ref } from '../../src/core/types';
import type { Given, Met, Question } from '../../src/host/types';
import { createParts, createTries, inventedWord, standIns } from '../../src/parts/index';
import type { Parts, StandIns } from '../../src/parts/index';
import { sharedEngine } from '../../src/study/index';

beforeAll(async () => void (await sharedEngine()), 60_000);

const NOON = Date.UTC(2026, 11, 25, 3);
const DAY = 86_400_000;
const LINE = { source: 'line:umbrella@1' as Ref, text: '傘を持って出かけました。' };

function open(own: Partial<Omit<StandIns, 'saved'>> = {}) {
  let at = NOON;
  const ports = standIns({ now: () => at, ...own });
  const parts = createParts({ ports, engine: sharedEngine() });
  parts.library.add(LINE.source, LINE.text);
  const notes = async () =>
    (await ports.rows.page({ limit: 100 })).rows.map(
      (row) => JSON.parse(row.bytes) as Note<Encounter>,
    );
  return { parts, ports, notes, later: (ms: number) => void (at += ms) };
}
/** the choice that says so */
const says = (parts: Parts, question: Question, text: string): Ref => {
  const found = question.choices?.find((ref) => parts.library.look(ref)?.text.includes(text));
  if (!found) throw new Error(`no choice says ${text}`);
  return found;
};
const gives = (attempt: Id, response?: Ref): Given => ({
  attempt,
  outcome: 'answer',
  help: [],
  ...(response ? { response } : {}),
});
const met = (over: Partial<Met> = {}): Met => ({
  place: placeIn(LINE.source, LINE.text, '傘'),
  by: 'eye',
  gave: 'keys',
  outcome: 'answer',
  help: [],
  ...over,
});
/** a room's own question */
const own: Question = {
  id: 'question:umbrella',
  on: inventedWord('傘'),
  ability: 'read',
  prompt: LINE.source,
};

describe('only what the study engine handed out moves a date', () => {
  it('broken on purpose: the same card with the same words, put together by somebody else, is nobody’s card', async () => {
    const { parts } = open();
    const card = await parts.memory.next();
    if (!card) throw new Error('no card today');
    const right = says(parts, card, 'bridge');
    const copy = structuredClone(card);
    expect(copy).toEqual(card);

    expect(parts.answered(copy, gives('try-1', right))).toBeNull();
    expect(parts.memory.cardsFor(card.on)).toEqual([]);
    expect(parts.memory.of('word')).toEqual([]);

    expect(parts.answered(card, gives('try-2', right))).toMatchObject({ effect: 'counted' });
    expect(parts.memory.cardsFor(card.on)[0]?.card).toMatchObject({ reps: 1 });
  });

  it('the card is what the engine made it: nobody writes on it on the way', async () => {
    const { parts } = open();
    const card = await parts.memory.next();
    expect(() => card!.choices!.pop()).toThrow(TypeError);
    expect(() => Object.assign(card!, { prompt: LINE.source })).toThrow(TypeError);
  });

  it('a second answer to the same asking is a second try, and counts for nothing', async () => {
    const { parts } = open();
    const card = await parts.memory.next();
    if (!card) throw new Error('no card today');
    expect(parts.answered(card, gives('try-1', says(parts, card, 'bridge')))?.effect).toBe(
      'counted',
    );
    const due = parts.memory.cardsFor(card.on)[0]?.card.due;
    expect(parts.answered(card, gives('try-2', says(parts, card, 'bridge')))).toMatchObject({
      effect: 'practice',
      reason: 'second-try',
    });
    expect(parts.memory.cardsFor(card.on)[0]?.card).toMatchObject({ reps: 1, due });
    expect(parts.memory.of('word')).toHaveLength(1);
  });

  it('a card that was handed out before the present one is taken by nobody', async () => {
    const { parts } = open();
    const first = await parts.memory.next();
    await parts.memory.next();
    expect(parts.answered(first!, gives('try-1'))).toBeNull();
    expect(parts.memory.of('word')).toEqual([]);
  });
});

describe('which try it was, the one writer says', () => {
  it('a room asks the same thing twice: the notes say first and second, and another question begins anew', async () => {
    const { parts, notes } = open();
    for (const attempt of ['try-1', 'try-2']) {
      parts.answered(own, gives(attempt));
      await parts.keep(met({ attempt }));
    }
    parts.answered({ ...own, id: 'question:other' }, gives('try-3'));
    await parts.keep(met({ attempt: 'try-3' }));
    expect((await notes()).map((note) => note.body.tryNo)).toEqual([1, 2, 1]);
  });

  it('on the next study day the first answer is a first try again', () => {
    let day = '2026-12-25';
    const tries = createTries(() => day);
    expect([tries.came('q', 'a'), tries.came('q', 'b'), tries.came('q', 'c')]).toEqual([1, 2, 3]);
    day = '2026-12-26';
    expect([tries.came('q', 'd'), tries.came('q', 'e')]).toEqual([1, 2]);
    // an answer from before the study engine was here belongs to the day it finds
    day = '';
    expect(tries.came('early', 'f')).toBe(1);
    day = '2026-12-27';
    expect([tries.came('early', 'g'), tries.came('q', 'h')]).toEqual([2, 1]);
    // what was counted stays counted
    expect([tries.of('c'), tries.came('q', 'c'), tries.of('nobody')]).toEqual([3, 3, null]);
  });

  it('the study day turns at four in the morning, not at midnight', async () => {
    const { parts, notes, later } = open();
    const answer = async (attempt: Id) => {
      parts.answered(own, gives(attempt));
      await parts.keep(met({ attempt }));
    };
    await parts.memory.next();
    await answer('noon');
    later(DAY - 9 * 3_600_000);
    await answer('three at night');
    later(2 * 3_600_000);
    await answer('five in the morning');
    expect((await notes()).map((note) => note.body.tryNo)).toEqual([1, 2, 1]);
  });

  it('broken on purpose: an attempt nobody here gave out is refused, and nothing is written', async () => {
    const { parts, ports } = open();
    await expect(parts.keep(met({ attempt: 'made-up' }))).rejects.toMatchObject({
      reason: ['unknown-attempt'],
    });
    expect(await ports.rows.count()).toBe(0);
  });
});

describe('one deed, one note', () => {
  it('the same note handed over twice under its attempt is one row, with the same receipt', async () => {
    const { parts, ports } = open();
    parts.answered(own, gives('try-1'));
    const first = await parts.keep(met({ attempt: 'try-1' }));
    expect(await parts.keep(met({ attempt: 'try-1' }))).toEqual(first);
    expect(await ports.rows.count()).toBe(1);
  });

  it('broken on purpose: other words under the same attempt are refused, and the first ones stand', async () => {
    const { parts, notes } = open();
    parts.answered(own, gives('try-1'));
    await parts.keep(met({ attempt: 'try-1' }));
    await expect(
      parts.keep(met({ attempt: 'try-1', place: placeIn(LINE.source, LINE.text, '出かけ') })),
    ).rejects.toMatchObject({ reason: ['same-number-other-words'] });
    expect((await notes()).map((note) => note.body.place.surface)).toEqual(['傘']);
  });

  it('broken on purpose: the receipt got lost on the way; the same touch again is still one row', async () => {
    const ports = standIns();
    const { add } = ports.rows;
    let lost = 0;
    const { parts, notes } = open({
      rows: {
        ...ports.rows,
        async add(row) {
          const kept = await add(row);
          if ((lost += 1) === 1) throw new Error('the page was busy');
          return kept;
        },
      },
    });
    const touch = met({ gave: 'nothing', outcome: 'no-answer' });
    await expect(parts.keep(touch)).rejects.toThrow('the page was busy');
    await parts.keep(touch);
    expect(await notes()).toHaveLength(1);
    // kept is kept: touched once more, it is a second note
    await parts.keep(touch);
    expect(await notes()).toHaveLength(2);
  });

  it('the learner’s own words are kept apart, once, also when their note had to be handed over again', async () => {
    const ports = standIns();
    let full = true;
    const { parts, notes } = open({
      rows: {
        ...ports.rows,
        add: (row) => (full ? Promise.reject(new Error('the disk is full')) : ports.rows.add(row)),
      },
      own: ports.own,
    });
    const line = met({ said: 'きのう映画を見ました' });
    await expect(parts.keep(line)).rejects.toThrow('the disk is full');
    full = false;
    await parts.keep(line);
    const [note] = await notes();
    expect(JSON.stringify(note)).not.toContain('映画');
    expect(await ports.own.read(note!.body.response!)).toBe('きのう映画を見ました');
  });

  it.todo('step 2: which attempts were given out is known again after the app was closed');
  it.todo(
    'step 2: a touch that was lost when the app was closed is handed over again under its attempt',
  );
});
