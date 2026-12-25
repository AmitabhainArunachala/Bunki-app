import type { Id, Place, Receipt, Return, Target } from '../core/types';
import type { Player } from '../player/player';
import type { Rooms } from './registry';
import { refusal } from './return';
import type { WayBack } from './return';
import type { Given, Host, Met, Question } from './types';

export const FIVE = ['open', 'ask', 'play', 'note', 'leave'] as const;

/** What a host lacks or has too much of. An empty list means five calls and not one more. */
export function fiveAndNoMore(host: object): string[] {
  const has = Object.keys(host);
  return [
    ...FIVE.filter((call) => !has.includes(call)).map((call) => `missing: ${call}`),
    ...has
      .filter((call) => !(FIVE as readonly string[]).includes(call))
      .map((call) => `one more: ${call}`),
  ];
}

export class QuestionOpen extends Error {
  constructor(readonly open: Id) {
    super(`the question ${open} is still open`);
    this.name = 'QuestionOpen';
  }
}

/** Everything the host leans on. The shell puts the real ones in. */
export interface HostSeams {
  rooms: Rooms;
  way: WayBack;
  player: Player;
  at: HTMLElement;
  /** where the learner lands when there is nothing left to go back to */
  first?: Id;
  /** puts one question in front of the learner */
  show(question: Question): Promise<Given>;
  /** the full entry over the room */
  entry(what: Place | Target): Promise<void>;
  /** the record's one writer; resolves when it's on the device */
  write(met: Met): Promise<Receipt>;
}

/** The shell's side. Rooms get `host` and nothing else. */
export interface HostSide {
  host: Host;
  /** into another room; where you stood goes on the way back */
  go(room: Id): Promise<void>;
  /** key, button or the phone's own gesture */
  back(): Promise<Return | undefined>;
  /** Home: the way back is emptied on purpose */
  home(): void;
  /** every move asked for so far has ended */
  settled(): Promise<void>;
  asking(): Id | null;
}

export function createHost(seams: HostSeams): HostSide {
  const { rooms, way, player, at } = seams;
  let asking: Id | null = null;
  let moving: Promise<unknown> = Promise.resolve();

  // the second of a running sound belongs to the way back
  const stamp = (record: Return): Return => {
    const second = player.at();
    return record.cue === undefined && second !== undefined
      ? { ...record, cue: Math.round(second) }
      : record;
  };

  // a room that can't say where it stood is left all the same; the way back leads to its door
  const whole = (record: Return): Return =>
    refusal(record) ? { room: record.room, scroll: 0, phase: 'reading' } : record;

  const queue = <T>(move: () => Promise<T>): Promise<T> => {
    const next = moving.then(move, move);
    moving = next.catch(() => undefined);
    return next;
  };

  const comeHome = async (): Promise<Return | undefined> => {
    const home = way.pop();
    const to = home?.room ?? seams.first;
    if (to !== undefined) await rooms.enter(to, host, at, home);
    return home;
  };

  const host: Host = Object.freeze({
    open: (what: Place | Target) => seams.entry(what),
    async ask(question: Question) {
      if (asking !== null) throw new QuestionOpen(asking);
      asking = question.id;
      try {
        return await seams.show(question);
      } finally {
        asking = null;
      }
    },
    play: (sound) => player.play(sound),
    note: (met: Met) => seams.write(met),
    leave(back: Return) {
      const here = rooms.current();
      if (here === null || back.room !== here)
        throw new RangeError(`only the room that is open may leave, and ${back.room} is not`);
      const wrong = refusal(back);
      if (wrong) throw wrong;
      rooms.leave();
      void queue(comeHome).catch(() => undefined);
    },
  } satisfies Host);

  return {
    host,
    go: (to) =>
      queue(async () => {
        const from = rooms.leave();
        if (from) way.push(whole(stamp(from)));
        try {
          await rooms.enter(to, host, at);
        } catch (error) {
          // you always come home
          if (from) await comeHome();
          throw error;
        }
      }),
    back: () =>
      queue(async () => {
        if (way.depth() === 0 && rooms.current() !== null && rooms.current() === seams.first)
          return undefined;
        rooms.leave();
        return comeHome();
      }),
    home() {
      way.empty();
      rooms.leave();
      if (seams.first !== undefined) void queue(comeHome).catch(() => undefined);
    },
    settled: () => moving.then(() => undefined),
    asking: () => asking,
  };
}
