/** Every room of the app under the one law, from the shell's own list: a new room is under it without its author writing
 *  anything here. */
import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Return } from '../../src/core/types';
import type { Host, Room } from '../../src/host/types';
import { createParts, inventedWord, standIns } from '../../src/parts/index';
import { createRoomList } from '../../src/shell/rooms';
import { smallRoom } from '../shell/small-room';
import { standInHost } from './host';
import { breaches } from './room-law';

/** the app closed and opened anew: new parts, new rooms, one card in the pile */
function everyRoom(): Map<string, Room> {
  const parts = createParts({ ports: standIns({ now: () => 1_800_000_000_000 }) });
  const question = {
    id: 'question:law',
    on: inventedWord('橋'),
    ability: 'read' as const,
    prompt: 'prompt:law@1' as const,
  };
  // the card comes a moment after the room was entered, and no second one follows
  const pile = [question];
  parts.memory.next = () =>
    new Promise((come) => {
      const next = pile.shift();
      if (next) setTimeout(() => come(next), 0);
    });
  const { list, word, open } = createRoomList(parts);
  open(inventedWord('橋'));
  return new Map([...list, word].map((room) => [room.manifest.id, room]));
}
const make = (id: string) => (): Room => {
  const room = everyRoom().get(id);
  if (!room) throw new Error(`the shell has no room "${id}"`);
  return room;
};
const ids = [...everyRoom().keys()];

/** What a room can't do yet, with the step that brings it. The day it can, this line goes. */
const NOT_YET: Record<string, string[]> = {
  // step 4: a talk left halfway opens again where it stood
  talk: ['the way back says nothing about where the learner stood'],
};

describe('what every room must pass', () => {
  it('the shell lists every folder in src/rooms, and each room stands under its own name', () => {
    const folders = readdirSync(new URL('../../src/rooms', import.meta.url));
    expect([...ids].sort()).toEqual(folders.filter((name) => !name.startsWith('.')).sort());
  });

  it.each(ids)('%s', async (id) => {
    expect(await breaches(make(id))).toEqual(NOT_YET[id] ?? []);
  });

  it('the smallest room, the example in docs/whole/ADD-A-ROOM.md', async () => {
    expect(await breaches(() => smallRoom())).toEqual([]);
  });
});

describe('broken on purpose, and caught', () => {
  const { manifest } = smallRoom('tea');
  const says = (at: HTMLElement): void => {
    at.textContent = 'One word · 一言';
  };
  /** a room with one thing wrong; the rest of it is a small room that keeps its scroll */
  const broken = (
    enter: (host: Host) => Promise<unknown>,
    exit: (scroll: number) => Return = (scroll) => ({ room: 'tea', scroll, phase: 'reading' }),
  ): (() => Room) => {
    return () => {
      let sheet: HTMLElement | null = null;
      return {
        manifest,
        async enter(host, at, back) {
          sheet = at;
          says(at);
          at.scrollTop = back?.scroll ?? 0;
          await enter(host);
        },
        exit: () => exit(sheet?.scrollTop ?? 0),
      };
    };
  };
  const nothing = () => Promise.resolve();

  it('a room that reads the clock, or the time on a receipt', async () => {
    expect(await breaches(broken(async () => Date.now()))).toEqual(['saw a date: Date.now']);
    const receipt = broken(async (host) => {
      const [one] = [await host.note({} as never)];
      return one.savedAt;
    });
    expect(await breaches(receipt)).toEqual(['saw a date: receipt.savedAt']);
  });

  it('a room that forgets where the learner stood, or names another room on the way back', async () => {
    const forgets = broken(nothing, () => ({ room: 'tea', scroll: 0, phase: 'reading' }));
    expect(await breaches(forgets)).toEqual([
      'the way back says nothing about where the learner stood',
    ]);
    const other = broken(nothing, (scroll) => ({ room: 'games', scroll, phase: 'reading' }));
    expect(await breaches(other)).toEqual(['the way back names "games", not "tea"']);
  });

  it('a room that remembers only as long as the app is open', async () => {
    const opened = () => {
      let visits = 0;
      return {
        ...broken(nothing)(),
        async enter(_host: Host, at: HTMLElement) {
          says(at);
          visits += 1;
        },
        exit: (): Return => ({
          room: 'tea',
          scroll: 0,
          phase: 'reading',
          focus: `visit-${visits}`,
        }),
      };
    };
    // the same count on both sides says nothing; a room that counts on is caught at the way back
    expect(await breaches(opened)).toEqual([
      'the way back says nothing about where the learner stood',
    ]);
    const inside = (() => {
      let touches = 0;
      return (): Room => ({
        ...broken(nothing)(),
        async enter(_host, at) {
          says(at);
          touches += 1;
        },
        exit: () => ({ room: 'tea', scroll: touches, phase: 'reading' }),
      });
    })();
    expect(await breaches(inside)).toEqual([
      'came back to another place: {"room":"tea","scroll":3,"phase":"reading"} for {"room":"tea","scroll":2,"phase":"reading"}',
    ]);
  });

  it('a room that calls for a sixth thing, or speaks one language', async () => {
    const sixth = broken(async (host) => (host as unknown as { store(): void }).store());
    expect(await breaches(sixth)).toEqual(['threw: host.store is not a function']);
    const english = () => ({
      ...broken(nothing)(),
      manifest,
      enter: async (_host: Host, at: HTMLElement) => void (at.textContent = 'One word'),
      exit: (): Return => ({ room: 'tea', scroll: 0, phase: 'reading' }),
    });
    expect(await breaches(english)).toContain('nothing on it reads in Japanese');
  });

  it('a host with a slow answer changes nothing in the law', async () => {
    const slow = standInHost({
      ask: () =>
        new Promise((done) =>
          setTimeout(() => done({ attempt: 'a', outcome: 'no-answer', help: [] }), 1),
        ),
    });
    expect(await breaches(make('tea'), slow)).toEqual([]);
  });
});
