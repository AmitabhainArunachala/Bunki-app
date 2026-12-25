import { editionOf, exactPlace, stillThere } from '../../src/core/place';
import type { Place, Receipt, Return } from '../../src/core/types';
import { createHost, createRooms, createWayBack } from '../../src/host/index';
import type {
  Given,
  Host,
  HostSide,
  Keep,
  Met,
  Question,
  Room,
  Rooms,
  WayBack,
} from '../../src/host/index';
import { createPlayer, silentSpeakers } from '../../src/player/index';
import type { Player, SilentSpeaker } from '../../src/player/index';

export const TEXT = '猫が窓のそばで待っている。';
const edition = editionOf('text:stand-in@1', TEXT);

/** a place in the invented learner's text: 窓 */
export const place = (start = 2, end = 3): Place => {
  const found = exactPlace(edition, [start, end]);
  if (!found.ok) throw new RangeError(found.say.en);
  return found.place;
};

/** the same letters still stand there */
export const fits = (there: Place | undefined): boolean =>
  there !== undefined && stillThere(edition, there).ok;

export interface StandInRoom extends Room {
  host: Host | null;
  /** what it was given when it was entered, newest last */
  cameWith: (Return | undefined)[];
  /** where the learner stands in it now */
  spot: Return;
}

export function standInRoom(id: string, breaks?: 'enter' | 'exit'): StandInRoom {
  const room: StandInRoom = {
    manifest: {
      id,
      name: { en: `Stand-in ${id}`, ja: `仮の部屋 ${id}` },
      step: '0.3',
      replaces: [],
      plate: { firstLineKB: 1, memoryMB: 1 },
      needs: [],
    },
    host: null,
    cameWith: [],
    spot: { room: id, scroll: 0, phase: 'reading' },
    enter(host, _at, back) {
      if (breaks === 'enter') throw new Error('stand-in: broken on purpose');
      room.host = host;
      room.cameWith.push(back);
      if (back) room.spot = back;
      return Promise.resolve();
    },
    exit() {
      if (breaks === 'exit') throw new Error('stand-in: broken on purpose');
      return room.spot;
    },
  };
  return room;
}

export function memoryKeep(): Keep & { text: string | null } {
  const keep = {
    text: null as string | null,
    read: () => keep.text,
    write(text: string) {
      keep.text = text;
    },
  };
  return keep;
}

export interface Bench {
  standing: HostSide;
  rooms: Rooms;
  way: WayBack;
  player: Player;
  voice: SilentSpeaker;
  shown: Question[];
  /** the learner answers the open question */
  answer(given?: Partial<Given>): void;
  written: Met[];
  opened: unknown[];
}

export function bench(list: Room[], keep?: Keep): Bench {
  const rooms = createRooms();
  list.forEach((room) => rooms.add(room));
  const way = createWayBack(keep);
  const speakers = silentSpeakers();
  const time = 0;
  const player = createPlayer({ speakers, clock: () => time });
  const shown: Question[] = [];
  const written: Met[] = [];
  const opened: unknown[] = [];
  let settle: ((given: Given) => void) | null = null;
  const standing = createHost({
    rooms,
    way,
    player,
    at: {} as HTMLElement,
    show(question) {
      shown.push(question);
      return new Promise<Given>((resolve) => {
        settle = resolve;
      });
    },
    entry(what) {
      opened.push(what);
      return Promise.resolve();
    },
    write(met): Promise<Receipt> {
      written.push(met);
      return Promise.resolve({ note: `a:${written.length}`, body: 'stand-in', savedAt: time });
    },
  });
  return {
    standing,
    rooms,
    way,
    player,
    voice: speakers.recording,
    shown,
    answer(given) {
      settle?.({ attempt: 'attempt:1', outcome: 'answer', help: [], ...given });
      settle = null;
    },
    written,
    opened,
  };
}
