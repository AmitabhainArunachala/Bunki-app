import { fingerprint } from '../core/fingerprint';
import type { Id, Ms } from '../core/types';
import { memoryShelf, openStore, type LearnerStore } from './store';
import { LARGEST_BODY, type Allowance, type Copy, type Refusal, type Shelf } from './types';

export interface HouseOptions {
  /** the one engine this server takes; a device on another one is asked to update first */
  engine: string;
  now: () => Ms;
  allowance?: Allowance;
  dayOf?: (at: Ms) => number;
  shelfFor?: (learner: Id) => Shelf;
}

const HOUR = 3_600_000;
/** Stand-in until the core hands in its day rule: the day turns at four, counted in UTC. */
export const dayAtFour = (at: Ms): number => Math.floor((at - 4 * HOUR) / (24 * HOUR));
export const SAFE_NAME = /^[a-z0-9-]{8,64}$/;

export type House = ReturnType<typeof createHouse>;

/** Many learners, each with a store of their own and a lock on its address. */
export function createHouse(options: HouseOptions) {
  const { engine, now } = options;
  const allowance = options.allowance ?? { notesPerDay: 5000, bodyBytes: LARGEST_BODY };
  const dayOf = options.dayOf ?? dayAtFour;
  const shelves = new Map<Id, Shelf>();
  const shelfFor = (learner: Id): Shelf => {
    const have = shelves.get(learner);
    if (have) return have;
    const shelf = options.shelfFor ? options.shelfFor(learner) : memoryShelf();
    shelves.set(learner, shelf);
    return shelf;
  };
  const stores = new Map<Id, LearnerStore>();
  const copies = new Map<Id, Copy>();
  const safe = new Map<Id, { last: number; at: Ms }>();

  const open = (learner: Id, lock: string): LearnerStore => {
    const shelf = shelfFor(learner);
    const store = openStore({ learner, lock, shelf, now, allowance, dayOf });
    stores.set(learner, store);
    return store;
  };
  const find = (learner: Id): LearnerStore | undefined => {
    if (!SAFE_NAME.test(learner)) return undefined;
    const have = stores.get(learner);
    if (have) return have;
    return shelfFor(learner).lines().length > 0 ? open(learner, '') : undefined;
  };
  const whole = (copy: Copy): boolean =>
    copy.form === 1 && fingerprint(copy.pages.flat().join('\n')) === copy.print;

  const enter = (learner: Id, key: string): LearnerStore | Refusal => {
    const store = find(learner);
    if (!store) return 'not-found';
    return store.opens(fingerprint(key)) ? store : 'locked';
  };

  return {
    engine,
    enter,

    /** A new learner: nameless, known only by an address and the key that opens it. */
    found(learner: Id, key: string): LearnerStore | Refusal {
      if (!SAFE_NAME.test(learner) || key.length < 16) return 'locked';
      if (find(learner)) return 'taken';
      return open(learner, fingerprint(key));
    },

    /** One learner goes, and nobody else notices. */
    forget(learner: Id, key: string): true | Refusal {
      const store = enter(learner, key);
      if (typeof store === 'string') return store;
      shelfFor(learner).clear();
      for (const place of [stores, shelves, copies, safe]) place.delete(learner);
      return true;
    },

    /** The nightly copy of every store. */
    night(): { learner: Id; last: number }[] {
      return [...stores].map(([learner, store]) => {
        const copy = store.copy(engine);
        copies.set(learner, copy);
        return { learner, last: copy.last };
      });
    },

    /** A copy that nobody has opened counts as none. Opening reads every page and compares the fingerprint. */
    openCopy(learner: Id): Copy | Refusal {
      const copy = copies.get(learner);
      if (!copy) return 'not-found';
      if (!whole(copy)) return 'broken-copy';
      safe.set(learner, { last: copy.last, at: copy.at });
      return copy;
    },

    /** The last copy that was opened and compared, for the one line the learner reads; null when there is none. */
    safeCopy: (learner: Id): { last: number; at: Ms } | null => safe.get(learner) ?? null,

    /** The way back: a whole copy into an empty place, never over a living store. */
    putBack(copy: Copy, key: string): LearnerStore | Refusal {
      if (!SAFE_NAME.test(copy.learner)) return 'not-found';
      if (copy.engine !== engine) return 'old-engine';
      if (!whole(copy)) return 'broken-copy';
      if (find(copy.learner)) return 'not-empty';
      const first = JSON.parse(copy.pages[0]?.[0] ?? '{}') as { lock?: string };
      if (first.lock !== fingerprint(key)) return 'locked';
      const shelf = shelfFor(copy.learner);
      for (const line of copy.pages.flat()) shelf.add(line);
      return open(copy.learner, first.lock);
    },
  };
}
