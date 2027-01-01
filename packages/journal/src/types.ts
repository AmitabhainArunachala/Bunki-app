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
  /** the page says that somebody may be in danger: nothing is mended today. Null where it isn't said */
  care: boolean | null;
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

/** A few letters with the way they are typed before they're converted. Kana is typed as it stands. */
export interface Part {
  ja: string;
  kana: string;
}

/** A stretch of a sentence that can come next. */
export interface Branch {
  ja: string;
  /** the same words cut up, each kanji stretch with its own reading where one was given */
  parts: Part[];
  en: string;
}

/**
 * How words came onto a page: a choice was clicked, the grey was taken with the arrow, it was typed
 * along, or they came out of one's own head.
 */
export type Way = 'click' | 'arrow' | 'along' | 'own';

/** The two halves: led by the choices, or alone (修行), where help comes only after the writing. */
export type Half = 'led' | 'alone';

/**
 * How much of a piece is left to the writer: nothing; its particles and joining words; all but the
 * English; everything but the question.
 */
export type Less = 0 | 1 | 2 | 3;

/** A stretch of letters, from the first to behind the last. */
export type Span = [number, number];

/** A piece out of the tree that went onto a page, and how. */
export interface Taken extends Branch {
  level: Level;
  /** the letters as they stand on the page, which can be kana where `ja` has kanji */
  put: string;
  way: Way;
  less: Less;
  /** its particles and joining words, as places in `ja`; null as long as nobody has said which */
  open: Span[] | null;
  /** the points of grammar in it; null as long as nobody has said which */
  points: PointId[] | null;
  /** what one says it for, in a few words of English that don't give it away; null while unsaid */
  cue: string | null;
}

/** The question the next page begins with. It grows out of the last line of this one. */
export interface Ahead {
  ja: string;
  en: string;
  /** pieces from earlier pages with which an answer can begin */
  fits: string[];
  /** the other pages that were in the request it answers, if that's known */
  from?: From[];
}

/** 1 is N5 and 5 is N1. */
export type Depth = 1 | 2 | 3 | 4 | 5;

/** An offer to put right what was just typed. Nothing is changed unless it's taken. */
export interface Mend {
  quote: string;
  better: string;
  why: string;
  point: PointId;
}

/** Where words come from: a page, and the number of its text when they were taken. */
export interface From {
  page: string;
  seal: number | undefined;
}

/** Words on their way to the tutor or to another page, with all the pages they come from. */
export interface Told {
  ja: string;
  from: From[];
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
  /**
   * The same questions with the pages they come from, and among them always the page on which they
   * were made. One that isn't in here, or doesn't say so, is shown and told to nobody.
   */
  asks?: Told[];
  looks: Look[];
  more: Look[];
  missing: (Missing & { kept: boolean })[];
  care: boolean;
  /**
   * Somebody has read the page and found no danger in it, with the words that this is a number out
   * of. It's missing on a page nobody has read, and on every page from before it was kept.
   */
  seal?: number | undefined;
  /** what was put right on the way, by taking an offer while writing */
  mends: Mend[];
  /** the pieces of the tree that went onto the page, in the order they were put there */
  pieces: Taken[];
  /**
   * In which half each sentence was written, as far as the half has been left. `alone` is the part of
   * it that was written in the half without help.
   */
  halves: { text: string; half: Half; alone?: Span | null }[];
  /** the points of grammar that stand in the writer's own sentences, by where the sentence begins */
  uses: { at: number; points: PointId[] }[];
  ahead: Ahead | null;
  /** how hard the Japanese is that the writer wrote alone, or null when there was none */
  shows: Depth | null;
  /** the line the next session begins with */
  tomorrow: string | null;
  /**
   * Lines finished alone in a small lesson; they never change `text`. The first `lent` letters are
   * quoted from the page `from`, which was read with the number `seal`.
   */
  ownLines?: { ja: string; target: string; from?: string; seal?: number; lent?: number }[];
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
  place: { page: string; range: [number, number] };
}

interface Pointed extends Noted {
  on: `pattern:${PointId}`;
}

/**
 * Somebody said something about a stretch of a page. What the model says is a proposal and counts
 * for nothing until the learner has said the same, or has written the right words.
 */
export interface Judgment extends Pointed {
  kind: 'judgment';
  by: 'model' | 'learner';
  says: 'slip' | 'stands';
}

/** A point stood in front of the learner, who did something with it. */
export interface Encounter extends Pointed {
  kind: 'encounter';
  as: Form;
  help: 'none' | 'hint' | 'shown';
  /** null when nobody could say */
  right: boolean | null;
}

/**
 * A sentence went onto a page: in which half, and how. `way` is the least that the writer did in
 * it. A page without such notes is from before they were kept, and nothing is known about it.
 */
export interface Written extends Noted {
  kind: 'written';
  half: Half;
  way: Way;
  pieces: { range: Span; way: Way; less: Less }[];
  /** what the writer wrote between and after the pieces, or the whole sentence */
  own: { range: Span; half: Half }[];
  /** borrowed pieces that were written over in part, so that they have no place of their own */
  changed: number;
}

export type OfferEvent = 'given' | 'taken' | 'put-off' | 'alone';

/** A coaching offer or what became of it. Only added, never rewritten. */
export interface OfferNote {
  form: 1;
  n: number;
  at: number;
  day: string;
  kind: 'offer';
  of: 'advice' | 'lesson';
  target: string;
  pageId: string;
  event: OfferEvent;
  /** older versions read every non-written note's `on` and `place`; these never match a standing */
  on: 'pattern:other';
  place: { page: string; range: [number, number] };
}

export type Note = Judgment | Encounter | Written | OfferNote;

export type Level = 1 | 2 | 3;

export interface Book {
  v: 1;
  habit: Habit | null;
  pages: Page[];
  notes: Note[];
  /** led one step at a time, or free. Either can be changed at any moment */
  led: boolean;
  level: Level;
  /** raised by every save */
  count?: number;
  /**
   * For each page the count at which it was last changed. It stands here and not on the page: a
   * backup is put back only where nothing on a page says otherwise.
   */
  changed?: Record<string, number>;
}
