import type { Card, CardKey, Decision, Help, Ms, NoteId, StudyDay } from '../core/types';

export type Grade = 'again' | 'hard' | 'good' | 'easy';

/** One answer to the study engine's own question, as a device wrote it. No date stands in it. */
export interface Answer {
  note: NoteId;
  card: CardKey;
  grade: Grade;
  at: Ms;
  zone: string;
  help: Help[];
  /** 1 is the first try; a later one is practice */
  tryNo: number;
  /** the last answer on this card the device had seen when it wrote this one */
  knew: NoteId | null;
}

export interface Allowance {
  day: string;
  newCards: number;
  used: number;
  left: number;
}

/** The engine's own settings, handed through untouched. */
export interface EngineSettings {
  learnerTimezone: string;
  newPerDayTotal: number;
  newTodayOverrides?: Record<string, number>;
  studyPolicy?: { version: number; newByWeekday: number[] };
}

/** What this part uses of the shared study engine (client/engine.mjs). */
export interface SharedEngine {
  api: string;
  policy: string;
  dayBounds(at: Ms, zone?: string): { day: string; timezone: string; startsAt: Ms; endsAt: Ms };
  studyDayAllowance(
    projection: { settings: EngineSettings; pendingSettings?: unknown[] },
    at: Ms,
  ): { day: string; limit: number };
}

/** What would come of an answer, or of taking one back. Nothing is written until the door calls `write`. */
export interface Weighed {
  decision: Decision;
  /** the card as it would stand; null when there is none */
  card: Card | null;
  write(): void;
}

/** The learner's connected engine: today a stand-in, from step 2 the engine's replica backend over the record.
 *  It says what would come of a thing and writes nothing by itself. */
export interface Seat {
  cards(): Card[];
  settings(): EngineSettings;
  newCardsOn(day: StudyDay): number;
  answer(answer: Answer): Weighed;
  undo(note: NoteId, at: Ms): Weighed;
}

/** The one door. Card, Due and Decision are the only records that come out. */
export interface Study {
  /** the card that is asked now; only this one takes an answer */
  next(at: Ms): Card | null;
  card(key: CardKey): Card | null;
  /** throws a StudyRefusal, with nothing written, when the engine would move a date it may not */
  answer(answer: Answer): Decision;
  undo(note: NoteId, at: Ms): Decision;
  day(at: Ms): StudyDay;
  allowance(at: Ms): Allowance;
  /** answers from other devices, in the order they arrive: one Decision for each, a refused one among them */
  deliver(answers: readonly Answer[]): Decision[];
}
