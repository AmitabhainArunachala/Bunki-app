import { describe, expect, it } from 'vitest';
import type { Question } from '../../src/host/index';
import { FIVE, QuestionOpen, fiveAndNoMore, sameSpot } from '../../src/host/index';
import type { Return } from '../../src/core/types';
import { bench, fits, memoryKeep, place, standInRoom } from './stand-ins';

const question = (id: string): Question => ({
  id,
  on: { kind: 'kanji', id: 'kanji:窓' },
  ability: 'read',
  prompt: 'prompt:stand-in@1',
});

describe('the host: five calls and not one more', () => {
  it('hands a room exactly the five', () => {
    const { standing } = bench([]);
    expect(Object.keys(standing.host).sort()).toEqual([...FIVE].sort());
    expect(fiveAndNoMore(standing.host)).toEqual([]);
    expect(Object.isFrozen(standing.host)).toBe(true);
  });

  it('broken on purpose: a host with a sixth call is caught, and so is one with four', () => {
    const { standing } = bench([]);
    const six = { ...standing.host, storage: () => undefined };
    expect(fiveAndNoMore(six)).toEqual(['one more: storage']);
    const { note: _gone, ...four } = standing.host;
    expect(fiveAndNoMore(four)).toEqual(['missing: note']);
  });

  it('a room is entered with the host and nothing of the shell', async () => {
    const reader = standInRoom('reader');
    const { standing } = bench([reader]);
    await standing.go('reader');
    expect(reader.host).toBe(standing.host);
    expect(fiveAndNoMore(reader.host ?? {})).toEqual([]);
  });
});

describe('one question at a time', () => {
  it('refuses a second question while the first is open, and takes the next one after the answer', async () => {
    const { standing, shown, answer } = bench([]);
    const first = standing.host.ask(question('q1'));
    await expect(standing.host.ask(question('q2'))).rejects.toBeInstanceOf(QuestionOpen);
    expect(shown.map((q) => q.id)).toEqual(['q1']);
    expect(standing.asking()).toBe('q1');
    answer({ took: 1200 });
    await expect(first).resolves.toMatchObject({ outcome: 'answer', took: 1200 });
    expect(standing.asking()).toBeNull();
    const second = standing.host.ask(question('q2'));
    answer();
    await expect(second).resolves.toMatchObject({ attempt: 'attempt:1' });
  });

  it('what came back carries no date', async () => {
    const { standing, answer } = bench([]);
    const asked = standing.host.ask(question('q1'));
    answer();
    expect(Object.keys(await asked)).not.toContain('at');
  });
});

describe('note and open go through their seams', () => {
  it('a note resolves with a receipt from the one writer', async () => {
    const { standing, written } = bench([]);
    const receipt = await standing.host.note({
      place: place(),
      by: 'eye',
      gave: 'nothing',
      outcome: 'no-answer',
      help: [],
    });
    expect(written).toHaveLength(1);
    expect(receipt.note).toBe('a:1');
  });

  it('open hands the place to the full entry', async () => {
    const { standing, opened } = bench([]);
    await standing.host.open(place());
    expect(opened).toEqual([place()]);
  });
});

describe('one way back', () => {
  const spot: Return = {
    room: 'reader',
    place: place(),
    scroll: 412,
    focus: 'word:2',
    draft: 'draft:stand-in@1',
    phase: 'editing',
  };

  it('three rooms deep and three times back: the same letters, scroll, second and draft', async () => {
    const [reader, search, levels, sky] = ['reader', 'search', 'levels', 'sky'].map((id) =>
      standInRoom(id),
    );
    const { standing, way, player, voice } = bench([reader!, search!, levels!, sky!]);
    await standing.go('reader');
    reader!.spot = spot;
    player.press();
    standing.host.play({ ref: 'sound:stand-in@1', text: place() });
    voice.tick(3500);

    await standing.go('search');
    await standing.go('levels');
    await standing.go('sky');
    expect(way.depth()).toBe(3);

    await standing.back();
    await standing.back();
    const home = await standing.back();
    expect(way.depth()).toBe(0);
    const landed = reader!.cameWith.at(-1);
    expect(landed && sameSpot(landed, { ...spot, cue: 3500 })).toBe(true);
    expect(home?.cue).toBe(3500);
    expect(fits(landed?.place)).toBe(true);
  });

  it('broken on purpose: a way back that lands one letter off is caught', () => {
    const off: Return = { ...spot, place: { ...place(), range: [3, 4] } };
    expect(sameSpot(spot, off)).toBe(false);
    expect(fits(off.place)).toBe(false);
  });

  it('a room leaves by itself and the learner stands where they came from', async () => {
    const reader = standInRoom('reader');
    const search = standInRoom('search');
    const { standing, rooms } = bench([reader, search]);
    await standing.go('reader');
    reader.spot = spot;
    await standing.go('search');
    search.host?.leave({ room: 'search', scroll: 0, phase: 'reading' });
    await standing.settled();
    expect(rooms.current()).toBe('reader');
    expect(reader.cameWith.at(-1)).toEqual(spot);
  });

  it('a room cannot leave for another, and a record without a scroll is refused', async () => {
    const reader = standInRoom('reader');
    const { standing, rooms } = bench([reader]);
    await standing.go('reader');
    expect(() => standing.host.leave({ room: 'search', scroll: 0, phase: 'reading' })).toThrow(
      RangeError,
    );
    expect(() =>
      standing.host.leave({ room: 'reader', scroll: Number.NaN, phase: 'reading' }),
    ).toThrow(TypeError);
    expect(rooms.current()).toBe('reader');
  });

  it('a room with a broken record is left all the same, and the way back leads to its door', async () => {
    const reader = standInRoom('reader');
    const { standing, rooms } = bench([reader, standInRoom('search')]);
    await standing.go('reader');
    reader.spot = { ...spot, scroll: Number.NaN };
    await standing.go('search');
    expect(rooms.current()).toBe('search');
    expect(await standing.back()).toEqual({ room: 'reader', scroll: 0, phase: 'reading' });
    expect(rooms.current()).toBe('reader');
  });

  it('broken on purpose: a device that keeps nothing does not hold the learner fast', async () => {
    const refuse = () => {
      throw new Error('the storage is shut');
    };
    const { standing, rooms } = bench([standInRoom('reader'), standInRoom('search')], {
      read: refuse,
      write: refuse,
    });
    await standing.go('reader');
    await standing.go('search');
    expect((await standing.back())?.room).toBe('reader');
    expect(rooms.current()).toBe('reader');
  });

  it('the app was closed three rooms deep: the way back is on the device, whole', async () => {
    const keep = memoryKeep();
    const names = ['reader', 'search', 'levels', 'sky'];
    const before = bench(
      names.map((id) => standInRoom(id)),
      keep,
    );
    for (const id of names) await before.standing.go(id);
    expect(before.way.depth()).toBe(3);

    const rooms = names.map((id) => standInRoom(id));
    const after = bench(rooms, keep);
    expect(after.way.depth()).toBe(3);
    expect((await after.standing.back())?.room).toBe('levels');
    expect((await after.standing.back())?.room).toBe('search');
    expect((await after.standing.back())?.room).toBe('reader');
    expect(await after.standing.back()).toBeUndefined();
  });

  it('Home empties the way back on purpose', async () => {
    const { standing, way, rooms } = bench([standInRoom('reader'), standInRoom('search')]);
    await standing.go('reader');
    await standing.go('search');
    standing.home();
    expect(way.depth()).toBe(0);
    expect(rooms.current()).toBeNull();
  });

  it.todo(
    'step 1: the page over the text writes its own record when the full entry opens (ticket 1-03, do 2)',
  );
  it.todo('step 1: old records of contracts/return/return.mjs without an end are still understood');
  it.todo(
    'step 1: a half-finished answer travels in the record and the same attempt is asked again',
  );
  it.todo("step 1: the phone's own gesture ends in back(), in the sky too");
  it.todo("step 0.3: the sky's seat is put back through v.restore (ticket 0.3-05)");
});
