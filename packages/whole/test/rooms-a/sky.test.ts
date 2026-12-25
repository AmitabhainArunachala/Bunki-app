import { describe, expect, it } from 'vitest';
import type { Return } from '../../src/core/types';
import {
  buildSkyTable,
  createSkyRoom,
  seatOf,
  seatRef,
  skyManifest,
} from '../../src/rooms/sky/index';
import type { SkyDoor, SkyHooks, SkyId, SkyWord } from '../../src/rooms/sky/index';
import { standInHost } from '../checks/host';
import { sheet } from '../checks/page';

const words: SkyWord[] = [
  {
    sky: 'w:5',
    on: { kind: 'word', id: 'entry:値上げ#s1' },
    label: { ja: '値上げ', en: 'price rise' },
  },
  { sky: 'k:42', on: { kind: 'kanji', id: 'kanji:門' }, label: { ja: '門', en: 'gate' } },
  {
    sky: 'family:58',
    on: { kind: 'kanji', id: 'kanji:門' },
    label: { ja: '門の仲間', en: 'the gate family' },
  },
];

/** A stand-in sky: no drawing, only the calls the real one has. */
function fakeSky() {
  const seen = {
    loads: 0,
    restored: [] as string[],
    flown: [] as SkyId[],
    closed: 0,
    view: 'home',
  };
  let hooks: SkyHooks | undefined;
  const door: SkyDoor = async (_at, given) => {
    seen.loads += 1;
    hooks = given;
    return {
      save: () => seen.view,
      restore: (seat) => {
        seen.restored.push(seat);
        seen.view = seat;
      },
      fly: (id) => {
        seen.flown.push(id);
        seen.view = `at ${id}`;
      },
      close: () => {
        seen.closed += 1;
      },
    };
  };
  return { door, seen, press: (id: SkyId) => hooks?.onOpen(id, 0) };
}

describe('the sky as a room', () => {
  const table = buildSkyTable(words);

  it('says what it replaces and what it may weigh', () => {
    expect(skyManifest.replaces).toEqual(['prototypes/corridor/sky/mount.mjs']);
    expect(skyManifest.plate.firstLineKB).toBeLessThanOrEqual(160);
  });

  it('onOpen becomes the host open, and the seat goes into the return', async () => {
    const sky = fakeSky();
    const { host, opened } = standInHost();
    const room = createSkyRoom({ door: sky.door, table, on: () => true });
    await room.enter(host, sheet().at);
    sky.seen.view = 'near 値上げ';
    sky.press('w:5');
    expect(opened).toEqual([{ kind: 'word', id: 'entry:値上げ#s1' }]);
    const back = room.exit();
    expect(back).toMatchObject({ room: 'sky', focus: 'entry:値上げ#s1' });
    expect(seatOf(back.seat)).toBe('near 値上げ');
    expect(sky.seen.closed).toBe(1);
  });

  it('comes back to the same seat', async () => {
    const sky = fakeSky();
    const room = createSkyRoom({ door: sky.door, table, on: () => true });
    const back: Return = {
      room: 'sky',
      scroll: 0,
      phase: 'reading',
      seat: seatRef('near 門, tilted'),
    };
    await room.enter(standInHost().host, sheet().at, back);
    expect(sky.seen.restored).toEqual(['near 門, tilted']);
    expect(sky.seen.flown).toEqual([]);
  });

  it('another room sends a word in, and the sky flies to its own light', async () => {
    const sky = fakeSky();
    const room = createSkyRoom({ door: sky.door, table, on: () => true });
    await room.enter(standInHost().host, sheet().at, {
      room: 'reader',
      scroll: 0,
      phase: 'reading',
      focus: 'kanji:門',
    });
    expect(sky.seen.flown).toEqual(['k:42']);
  });

  it('with the switch off nothing is loaded, and the words stand as doors', async () => {
    const sky = fakeSky();
    const { host, opened } = standInHost();
    const { at, root } = sheet();
    await createSkyRoom({ door: sky.door, table, on: () => false }).enter(host, at);
    expect(sky.seen.loads).toBe(0);
    const doors = root.all('BUTTON');
    expect(doors.map((d) => d.textContent)).toEqual(['値上げ', '門', '門の仲間']);
    doors[1]?.click();
    expect(opened).toEqual([{ kind: 'kanji', id: 'kanji:門' }]);
  });

  it('broken on purpose: a sky that cannot finish loading says so and shows the list', async () => {
    const { at, root } = sheet();
    const tooMany: SkyDoor = async () => {
      throw new Error('one star too many');
    };
    await createSkyRoom({ door: tooMany, table, on: () => true }).enter(standInHost().host, at);
    expect(root.textContent).toContain('The sky could not finish loading');
    expect(root.textContent).toContain('空を読み込めませんでした');
    expect(root.all('BUTTON')).toHaveLength(3);
  });

  it('broken on purpose: a light without a key opens nothing and says so', async () => {
    const sky = fakeSky();
    const { host, opened } = standInHost();
    const { at, root } = sheet();
    await createSkyRoom({ door: sky.door, table, on: () => true }).enter(host, at);
    sky.press('part:6');
    expect(opened).toEqual([]);
    expect(root.textContent).toContain('This light has no page yet');
  });

  it('broken on purpose: a table that names a light twice, or a kanji as a word, does not build', () => {
    expect(() => buildSkyTable([words[0]!, words[0]!])).toThrow('stands twice');
    expect(() => buildSkyTable([{ ...words[0]!, sky: 'k:7' }])).toThrow('cannot be a word');
  });

  it('writes nothing', async () => {
    const sky = fakeSky();
    const { host, calls } = standInHost();
    const room = createSkyRoom({ door: sky.door, table, on: () => true });
    await room.enter(host, sheet().at);
    sky.press('k:42');
    room.exit();
    expect(calls).toEqual(['open']);
  });

  it.todo(
    "step 0.3: the door loads today's sky (prototypes/corridor/sky/mount.mjs) and hands back save, restore, fly",
  );
  it.todo(
    "step 0.3: the new sky's createVolume comes in through the same door when its team delivers it",
  );
  it.todo("step 0.3: the table is checked against the sky's own catalogue when the site is built");
  it.todo('step 0.3: the first line is not later than before, measured with the switch on and off');
  it.todo(
    'step 0.3: the walk asks the six questions of every radical, kanji and sound on the sky lists',
  );
  it.todo('step 1: the way back from a star lands on the exact letter of the line it left');
});
