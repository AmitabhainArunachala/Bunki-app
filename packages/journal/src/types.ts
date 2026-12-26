/** One thing to mend. `quote` stands letter for letter in the learner's page. */
export interface Slip {
  quote: string;
  better: string;
  /** a question or a pointer that doesn't give the answer away */
  hint: string;
  why: string;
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

export interface Look extends Slip {
  /** where the quotation begins in the page */
  at: number;
  tries: string[];
  /** the learner has seen the mended words */
  shown: boolean;
  /** said of a try that differs from the mended words */
  also: { fits: boolean; why: string } | null;
}

export type Step = 'writing' | 'looking' | 'done';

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
  /** the line the next session begins with */
  tomorrow: string | null;
}

export interface Habit {
  when: string;
  where: string;
  minutes: number;
}

export interface Book {
  v: 1;
  habit: Habit | null;
  pages: Page[];
}
