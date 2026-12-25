import type { Ms, Ref, Sense, Standing, Target } from '../core/types';
import { howMuchOf } from './how-much';
import { bestOf, standBy } from './standing';
import { makeTable, newDay, refreshOne, unpack } from './table';
import { tonightOf } from './tonight';
import type {
  Answers,
  Because,
  Both,
  Cuts,
  HowMuch,
  Offer,
  Offered,
  Shelf,
  Sources,
  WhatStays,
} from './types';
import { whatStaysOf } from './what-stays';

export interface Parts {
  sources: Sources;
  shelf: Shelf;
  cuts: Cuts;
  answers: Answers;
  charsPerMinute?: number;
}

export interface StandingPart {
  /** from the table, for a whole page at once */
  standing(on: Target): Both<Standing>;
  /** when it is touched: the card or the note that put it there */
  because(on: Target): Both<Because>;
  /** several entries left for one word: the best known of them counts */
  standingOfAny(on: Target[]): Both<Standing>;
  howMuch(text: Ref, by: Sense): HowMuch | 'no text';
  whatStays(kind: Target['kind'], days: number, now: Ms): WhatStays;
  tonight(offers: Offer[], by: Sense): Offered[];
  /** after an answer, a look-up or a setting aside */
  changed(on: Target): void;
  /** at four in the morning */
  newDay(): void;
  /** the table as it stands; never part of the record, in no copy */
  bytes(): Uint8Array;
  /** throw it away and make it again */
  remake(): Uint8Array;
}

export function createStanding(parts: Parts): StandingPart {
  const { sources, shelf, cuts, answers } = parts;
  let table: Uint8Array | null = null;

  const work = (on: Target) => {
    const cards = sources.cardsFor(on);
    const marks = sources.marksFor(on);
    const day = sources.day();
    return { eye: standBy('eye', cards, marks, day), ear: standBy('ear', cards, marks, day) };
  };
  const worked = (on: Target): Both<Standing> => {
    const w = work(on);
    return { eye: w.eye.standing, ear: w.ear.standing };
  };
  const bytes = (): Uint8Array => (table ??= makeTable(shelf, worked));
  const standing = (on: Target): Both<Standing> => {
    const n = shelf.numberOf(on);
    return n === null ? worked(on) : unpack(bytes()[n] ?? 0);
  };
  const standingOfAny = (on: Target[]): Both<Standing> => {
    const all = on.map(standing);
    return { eye: bestOf(all.map((s) => s.eye)), ear: bestOf(all.map((s) => s.ear)) };
  };
  const howMuch = (text: Ref, by: Sense): HowMuch | 'no text' =>
    howMuchOf(cuts.cut(text), by, (on) => standingOfAny(on)[by], parts.charsPerMinute);

  return {
    standing,
    standingOfAny,
    because: (on) => {
      const w = work(on);
      return { eye: w.eye.because, ear: w.ear.because };
    },
    howMuch,
    whatStays: (kind, days, now) => whatStaysOf(answers.of(kind), days, now),
    tonight: (offers, by) => tonightOf(offers, (text) => howMuch(text, by)),
    changed: (on) => {
      if (table) refreshOne(table, shelf, worked, on);
    },
    newDay: () => {
      if (table) newDay(table, shelf, worked);
    },
    bytes,
    remake: () => (table = makeTable(shelf, worked)),
  };
}

export { KNOWN_FROM_DAYS, bestOf, standBy } from './standing';
export { makeTable, pack, unpack } from './table';
export { howMuchOf } from './how-much';
export { whatStaysOf, ENOUGH } from './what-stays';
export { tonightOf, OFFERED } from './tonight';
export type * from './types';
