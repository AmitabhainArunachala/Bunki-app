import type {
  Ability,
  Card,
  CardKey,
  Ms,
  NoteId,
  Ref,
  Sense,
  StudyDay,
  Target,
} from '../core/types';

export interface Both<T> {
  eye: T;
  ear: T;
}
export type Because = NoteId | CardKey | null;

/** A worked-out card together with what the shared Card does not say: what it asks, and its interval. */
export interface CardView {
  card: Card;
  on: Target;
  ability: Ability;
  intervalDays: number;
}

/** A line of the list beside the engine that moves where a target stands. */
export interface Mark {
  note: NoteId;
  on: Target;
  by: Sense;
  at: Ms;
  what: 'looked-up' | 'caught' | 'explained' | 'i-know-this' | 'set-aside' | 'taken-back';
}

/** Read only. Standing writes nothing and keeps nothing. */
export interface Sources {
  cardsFor(on: Target): CardView[];
  marksFor(on: Target): Mark[];
  /** the study engine's own day rule */
  day(): StudyDay;
}

/** The desk's shelf: every target, and every meaning of a word, has a running number there. */
export interface Shelf {
  size: number;
  numberOf(on: Target): number | null;
  targetAt(n: number): Target | null;
}

/** One running word. `on` holds the entries left for it: none, one, or several where nobody told the meanings apart. */
export interface CutWord {
  on: Target[];
  /** false for particles, names and numbers */
  carries: boolean;
}
export interface Cut {
  by: 'desk' | 'browser';
  words: CutWord[];
  chars: number;
  /** a sound's length, where the text is heard */
  length?: Ms;
}
export interface Cuts {
  cut(text: Ref): Cut | null;
}

export interface HowMuch {
  of: number;
  known: number;
  due: Target[];
  learning: Target[];
  fresh: Target[];
  minutes: number;
  /** who cut the text into words; the browser's cut is the rougher one */
  cut: 'desk' | 'browser';
}

/** One question the study engine asked, as far as `whatStays` needs it. */
export interface Asked {
  on: Target;
  at: Ms;
  right: boolean;
  helped: boolean;
}
export interface Answers {
  of(kind: Target['kind']): Asked[];
}

export interface WhatStays {
  days: number;
  of: number;
  right: number;
  share: number | 'not enough yet';
  /** first right answer is not that long ago yet */
  tooYoung: number;
  /** old enough, and not asked since */
  notAskedSince: number;
}

export interface Offer {
  text: Ref;
  taste: number;
}
export interface Offered {
  text: Ref;
  much: HowMuch | 'no text';
}
