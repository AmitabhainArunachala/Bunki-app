/** What comes in from outside: one box, whatever the door (contracts 14, 17, 18). Imports the core's words only. */
import type { Ms, Place, Ref, Target, Words } from '../core/types';

export type WayIn = 'podcast' | 'file' | 'youtube' | 'phone' | 'chrome' | 'typed' | 'other-ai';
/** decided by the source and never by the press */
export type May = 'keep the sound' | 'play it there' | 'name it only';
export type Sure = 'checked' | 'heard' | 'guessed' | 'nothing yet';

export interface Source {
  title: string;
  maker?: string;
  address?: string;
  may: May;
}

export interface Catch {
  /** device and a count: sending it twice is still one */
  id: string;
  at: Ms;
  door: WayIn;
  /** the same line, caught a second time */
  also?: { door: WayIn; at: Ms }[];
  source: Source;
  from?: Ms;
  to?: Ms;
  line?: string;
  word?: string;
  picture?: Ref;
  sound?: Ref;
  sure: Sure;
}

/** Lines you can touch beside a film or a talk. */
export interface RailLine {
  from: Ms;
  to: Ms;
  text: string;
  words: { at: [number, number]; on: Target | null }[];
}
export interface Rail {
  source: Ref;
  by: 'maker' | 'our ear' | 'file' | 'you';
  lines: RailLine[];
}

/** One press of 今の. */
export interface Press {
  id: string;
  at: Ms;
  /** what the player's own clock said */
  second?: Ms;
  /** the line as the learner said or typed it */
  typed?: string;
  word?: string;
}

/** What an adapter hands the box: the catch, and the place with its second where there is a text to stand on. */
export interface Caught {
  catch: Catch;
  place?: Place;
  /** a door that switched itself off says so, in both languages */
  off?: Words;
}

export interface Adapter<From> {
  door: WayIn;
  press(from: From, press: Press): Caught;
}

export type Shelf = 'card' | 'over' | 'no entry yet' | 'waiting' | 'asleep';

export interface Put {
  kept: Catch;
  as: 'new' | 'same' | 'joined';
  shelf: Shelf;
}

/** The one door every new card goes through. Stands in for the study ring until step 5 wires it. */
export interface CardDoor {
  /** how many new cards the day still allows */
  room(): number;
  hasEntry(word: string): boolean;
  /** as new, without a date until its first answer */
  make(c: Catch): void;
}

export interface Box {
  put(c: Catch): Put;
  shelf(id: string): Shelf | undefined;
  find(id: string): Catch | undefined;
  waiting(): Catch[];
  asleep(): Catch[];
  all(): Catch[];
}
