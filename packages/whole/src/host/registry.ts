import type { Id, Return } from '../core/types';
import type { Host, Room } from './types';

export type Life = 'out' | 'entering' | 'in' | 'failed';

export class RoomError extends Error {
  constructor(
    readonly room: Id,
    readonly during: 'enter' | 'exit',
    cause: unknown,
  ) {
    super(`the room ${room} threw on ${during}`, { cause });
    this.name = 'RoomError';
  }
}

export interface Rooms {
  add(room: Room): void;
  ids(): Id[];
  life(id: Id): Life;
  current(): Id | null;
  /** throws a RoomError when the room throws; nothing is in afterwards */
  enter(id: Id, host: Host, at: HTMLElement, back?: Return): Promise<void>;
  /** the room's own record of where it stood; a room that throws here still leaves */
  leave(): Return | undefined;
  /** what went wrong last, for the shell to show */
  trouble(): RoomError | null;
}

export function createRooms(): Rooms {
  const rooms = new Map<Id, Room>();
  const lives = new Map<Id, Life>();
  let inside: Id | null = null;
  let last: RoomError | null = null;

  const room = (id: Id): Room => {
    const found = rooms.get(id);
    if (!found) throw new RangeError(`no room is called ${id}`);
    return found;
  };

  return {
    add(next) {
      const { id, name } = next.manifest;
      if (id === '') throw new TypeError('a room needs an id');
      if (rooms.has(id)) throw new RangeError(`the room ${id} is there already`);
      if (name.en.trim() === '' || name.ja.trim() === '') {
        throw new TypeError(`the room ${id} needs its name in English and in Japanese`);
      }
      rooms.set(id, next);
      lives.set(id, 'out');
    },
    ids: () => [...rooms.keys()],
    life: (id) => lives.get(id) ?? 'out',
    current: () => inside,
    trouble: () => last,
    async enter(id, host, at, back) {
      const next = room(id);
      if (inside !== null) throw new RangeError(`the room ${inside} has to be left first`);
      if (lives.get(id) === 'entering')
        throw new RangeError(`the room ${id} is being entered already`);
      lives.set(id, 'entering');
      try {
        await next.enter(host, at, back);
      } catch (cause) {
        lives.set(id, 'failed');
        last = new RoomError(id, 'enter', cause);
        throw last;
      }
      lives.set(id, 'in');
      inside = id;
    },
    leave() {
      if (inside === null) return undefined;
      const id = inside;
      inside = null;
      lives.set(id, 'out');
      try {
        // a room speaks only for itself
        return { ...room(id).exit(), room: id };
      } catch (cause) {
        last = new RoomError(id, 'exit', cause);
        return { room: id, scroll: 0, phase: 'reading' };
      }
    },
  };
}
