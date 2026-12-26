import type { PointId } from './points';

/** One thing to mend. `quote` stands letter for letter in the learner's page. */
export interface Slip {
  quote: string;
  better: string;
  /** a question or a pointer that doesn't give the answer away */
  hint: string;
  /** the same in English */
  hintEn: string;
  why: string;
  /** which weak point it belongs to */
  point: PointId;
}

/** A word the learner wrote in English because the Japanese one was missing. */
export interface Missing {
  en: string;
  ja: string;
  reading: string;
}

export interface Reply {
  slips: Slip[];
  missing: Missing[];
  /** the page says that somebody may be in danger: nothing is mended today */
  care: boolean;
}

/** What was said of a try that differs from our own version. */
export interface Verdict {
  fits: boolean;
  why: string;
}

export interface Look extends Slip {
  /** where the quotation begins in the page */
  at: number;
  tries: string[];
  /** the learner has seen the mended words */
  shown: boolean;
  also: Verdict | null;
  /** the whole sentence said once more, without looking */
  again: { line: string; also: Verdict | null } | null;
  /** the learner meant it this way, and it stays */
  stands: boolean;
}

export type Step = 'writing' | 'looking' | 'done';

/** An offer to put right what was just typed. Nothing is changed unless it's taken. */
export interface Mend {
  quote: string;
  better: string;
  why: string;
  point: PointId;
}

export interface Page {
  id: string;
  /** the learner's own calendar day, 2026-12-26 */
  day: string;
  /** which picture of the road it stands under */
  station: number;
  begun: number;
  step: Step;
  /** as written. Nothing but the learner's hand ever changes it */
  text: string;
  asked: string[];
  looks: Look[];
  more: Look[];
  missing: (Missing & { kept: boolean })[];
  care: boolean;
  /** what was put right on the way, by taking an offer while writing */
  mends: Mend[];
  /** the line the next session begins with */
  tomorrow: string | null;
}

export interface Habit {
  when: string;
  where: string;
  minutes: number;
}

/** In which form a point is met. `hear` is kept free for the day the journal has a voice. */
export type Form = 'mend' | 'again' | 'gap' | 'turn' | 'own' | 'hear';

/**
 * What the journal noticed, in the form that the app's list beside the study engine is made for:
 * only added, never rewritten, and never a reason to move a date of the study cards. The learner's
 * own words don't stand in it, only the place where they are to be found.
 */
interface Noted {
  form: 1;
  n: number;
  at: number;
  day: string;
  on: `pattern:${PointId}`;
  place: { page: string; range: [number, number] };
}

/** Somebody said something about a stretch of a page: the model with a guess, or the learner. */
export interface Judgment extends Noted {
  kind: 'judgment';
  by: 'model' | 'learner';
  says: 'slip' | 'stands';
}

/** A point stood in front of the learner, who did something with it. */
export interface Encounter extends Noted {
  kind: 'encounter';
  as: Form;
  help: 'none' | 'hint' | 'shown';
  /** null when nobody could say */
  right: boolean | null;
}

export type Note = Judgment | Encounter;

export type Level = 1 | 2 | 3;

export interface Book {
  v: 1;
  habit: Habit | null;
  pages: Page[];
  notes: Note[];
  /** led one step at a time, or free. Either can be changed at any moment */
  led: boolean;
  level: Level;
}
