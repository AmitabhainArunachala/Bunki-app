import type { Ref, Target, Words } from '../../core/types';

/** A place in the sky's own catalogue. */
export type SkyId = `${'k' | 'w' | 'family' | 'part'}:${number}`;

/** The sky as it hands itself over, under its own names. */
export interface SkyVolume {
  save(): string;
  restore(seat: string): void;
  fly(id: SkyId): void;
  close(): void;
}

export interface SkyHooks {
  onOpen(id: SkyId, button: number): void;
}

/** The door. Today's sky and the new one both come in through it; the shell hands it over. */
export type SkyDoor = (at: HTMLElement, hooks: SkyHooks) => Promise<SkyVolume>;

export interface SkyWord {
  sky: SkyId;
  on: Target;
  label: Words;
}

export interface SkyTable {
  words: readonly SkyWord[];
  toTarget(id: SkyId): Target | undefined;
  toSky(key: string): SkyId | undefined;
}

const fits: Record<string, readonly Target['kind'][]> = {
  k: ['kanji'],
  w: ['word'],
  part: ['part'],
  // a family has no kind of its own among the five: it goes to the sign at its head
  family: ['kanji', 'part'],
};

/** The table from the sky's ids to our keys. A fault in it stops the build, not the learner. */
export function buildSkyTable(words: readonly SkyWord[]): SkyTable {
  const bySky = new Map<SkyId, Target>();
  const byKey = new Map<string, SkyId>();
  for (const word of words) {
    const shelf = word.sky.slice(0, word.sky.indexOf(':'));
    if (!fits[shelf]?.includes(word.on.kind)) {
      throw new Error(`sky table: ${word.sky} cannot be a ${word.on.kind}`);
    }
    if (bySky.has(word.sky)) throw new Error(`sky table: ${word.sky} stands twice`);
    bySky.set(word.sky, word.on);
    // a family and its head sign share a key; the sign's own light wins the way back
    if (!byKey.has(word.on.id) || shelf !== 'family') byKey.set(word.on.id, word.sky);
  }
  return {
    words,
    toTarget: (id) => bySky.get(id),
    toSky: (key) => byKey.get(key),
  };
}

const SEAT = 'sky-seat:';

/** The sky's saved view, in the shape the return carries. */
export function seatRef(seat: string): Ref {
  return `${SEAT}${encodeURIComponent(seat)}@1`;
}

export function seatOf(ref: Ref | undefined): string | undefined {
  if (!ref?.startsWith(SEAT) || !ref.endsWith('@1')) return undefined;
  return decodeURIComponent(ref.slice(SEAT.length, -2));
}
