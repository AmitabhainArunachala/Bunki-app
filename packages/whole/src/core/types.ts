/** The shared words of the whole app: keys, places and records. Every ring may import this file; it imports nothing. */

export type Id = string;
/** a time or a length in milliseconds */
export type Ms = number;
/** `id@version`; what it points to never changes */
export type Ref = `${string}@${string}`;
/** device letter and running number */
export type NoteId = `${string}:${number}`;
export type ItemId = string;
export type CardKey = string;

/** What a learner reads stands in both languages. */
export interface Words {
  en: string;
  ja: string;
}
/** a word read and the same word heard are two things */
export type Sense = 'eye' | 'ear';
export type Ability = 'read' | 'hear' | 'say' | 'write';

export type Target =
  | { kind: 'word'; id: `entry:${string}#s${number}` } // one meaning of one entry
  | { kind: 'kanji'; id: `kanji:${string}` }
  | { kind: 'part'; id: `part:${string}` }
  | { kind: 'pattern'; id: `pattern:${string}` } // 〜わけじゃない
  | {
      kind: 'contrast';
      id: `contrast:${string}`;
      a: Target;
      b: Target;
      by: 'sound' | 'form' | 'use';
    };
// 酒 and 鮭, 待つ and 持つ, は and が

/** Whatever happened. Added, never rewritten. An answer to the study engine's own question, and a look-up, stay what they are:
 *  the engine's v4 event. Everything else is a Note and lives in the list beside the engine (section 5). */
export interface Note<B> {
  form: number; // version of this form
  id: { device: Id; n: number };
  learner: Id;
  epoch: number; // goes up when a device loses its right to write
  base: number; // the last server position this device had seen
  seen: NoteId[]; // what else it rested on; an answer by its attempt (section 5)
  at: Ms;
  zone: string; // the device's clock, right or wrong, and its zone
  rules: Id; // the day rule and formula in force
  kind: 'encounter' | 'judgment' | 'control';
  must?: string[]; // what a reader has to understand before it may count this note
  attempt?: { device: Id; id: Id }; // the half-finished answer it belongs to. That number exists before the grade does
  body: B;
}

/** Something stood in front of the learner. */
export interface Encounter {
  place: Place;
  on?: Target;
  asked?: ItemId;
  by: Sense;
  gave: 'mouth' | 'hand' | 'keys' | 'head' | 'nothing';
  outcome: 'answer' | 'silence-meant' | 'no-answer' | 'mic-dead';
  response?: Ref; // the answer as given, kept apart so that it can be erased
  help: Help[];
  tryNo: number;
  took?: Ms;
}

export interface Signature {
  who: Id;
  version: string;
}

/** Somebody said something about it: the learner, a judge, us, or a model with a guess. */
export interface Judgment {
  about: NoteId;
  by: Signature;
  says: Ref;
  sure: number | null;
  why: Ref;
}

/** A text as it stood when its fingerprint was taken. A place points into one of these. */
export interface Edition {
  source: Ref;
  sha256: string;
  text: string;
}

export interface Place {
  source: Ref;
  sha256: string;
  range: [number, number];
  surface: string | Ref; // both ends are checked against the text; a Ref when the text is the learner's own
  cue?: [Ms, Ms];
  seat?: Ref; // seconds of a sound; the sky's saved view
}

export interface Help {
  cue: 'reading' | 'meaning' | 'sound' | 'picture' | 'choices' | 'clock' | 'seen-today';
  at: Ms;
  before: 'answer' | 'reveal';
}

/** What the learner is asked. Two views of the same answer never earn two grades. */
export interface Item {
  id: ItemId;
  on: Target;
  ability: Ability;
  contract: Id;
  places: Place[];
  oldKeys: string[];
}

/** Worked out by the study engine. Can be thrown away and worked out again. */
export interface Card {
  key: CardKey;
  item: ItemId;
  revision: Ref;
  head: NoteId | null;
  state: 0 | 1 | 2 | 3;
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  suspended: boolean;
  known: boolean /* two flags: taking a card back clears the first, not the second */;
  due: Due | null;
}
export interface Due {
  at: Ms;
  unit: 'minutes' | 'days';
  because: NoteId;
  policy: Ref;
  provisional: boolean;
  reason: string;
}

/** What happened to a note. The learner can read it. */
export interface Decision {
  note: NoteId;
  effect: 'counted' | 'practice' | 'left-out' | 'waiting' | 'held';
  reason: string;
  due?: Due;
}
export interface Receipt {
  note: NoteId;
  body: string /* fingerprint */;
  savedAt: Ms;
  server?: number;
}

/** What a room hands over when it's left. */
export interface Return {
  room: Id;
  place?: Place;
  scroll: number;
  focus?: Id;
  draft?: Ref;
  cue?: Ms;
  seat?: Ref;
  phase: 'reading' | 'editing' | 'revealed';
  attempt?: Attempt;
}

/** A half-finished answer, kept as one piece. Sent again after a lost receipt, it gives back the grade that exists. */
export interface Attempt {
  id: Id;
  question: Ref;
  parent: NoteId | null;
  cursor: number;
  help: Help[];
  grade?: NoteId;
}

/** A study day turns at four in the learner's own zone. */
export interface StudyDay {
  day: string;
  zone: string;
  startsAt: Ms;
  endsAt: Ms;
}

/** Changes only when the learner has done something (contracts, section 16). */
export type HowWell = 'new' | 'met' | 'learning' | 'known' | 'resting';
/** today: one of its cards is asked today, whatever else is true of it */
export interface Standing {
  well: HowWell;
  today: boolean;
}

export type Level = 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
export type HotWhy =
  | 'failed'
  | 'looked up'
  | 'caught'
  | 'slipped'
  | 'missed by ear'
  | 'missed in a game'
  | 'missed on a paper';

/** The first sheet for a mind (contracts, section 19): one page, written by code, read only. Every line names the note it rests on. */
export interface LearnerCard {
  form: number;
  at: Ms;
  level: { set: Level; reads: Level; hears: Level; says: Level };
  hot: { on: Target; why: HotWhy; times: number; last: NoteId }[];
  pairs: { on: Target; times: number; last: NoteId }[];
  avoids: { on: Target; read: number; last: NoteId }[];
  due: { today: number; on: { is: Target; card: CardKey }[] };
  hand: {
    on: Target;
    what: 'a stroke missing' | 'order' | 'another sign';
    times: number;
    last: NoteId;
  }[];
  wishes: { said: Ref; note: NoteId }[];
  days: { usually: string; minutes: number };
}

/** The second sheet: where the learner stands, anew for every turn. */
export interface Now {
  room: Id;
  place?: Place;
  letters?: string;
  on?: Target;
  line?: { source: Ref; at: Ms; text?: string };
  card?: { on: Target; phase: 'asked' | 'shown' };
  last: { on: Target; right: boolean; help: boolean; took: Ms }[];
}

export type LineId = Id;
/** One line of ours, as a learner reads it. A gap `{name:key}` stands where a number belongs. */
export interface Line extends Words {
  id: LineId;
  /** needed before a voice may say it */
  reading?: string;
  /** the notes it rests on; "how do you know?" opens them */
  rests: NoteId[];
  /** the mind's own guess: shown with たぶん and "have this checked" */
  guess?: boolean;
}

/** A door the mind would like opened. Code looks whether it's on the list. */
export interface DoorCall {
  door: string;
  input: unknown;
}

interface Proposed {
  signed: Signature & { sure: number | null };
  /** letters it says the learner wrote or said */
  quotes?: string[];
  /** the entry it rests on, and a reading it wants to show */
  entry?: Id;
  reading?: string;
}
/** What the mind or a judge hands over. It's nothing more until code has asked its four questions (contracts, section 21). */
export type Proposal =
  | (Proposed & { kind: 'slip' | 'better-line'; line: Id; better?: string })
  | (Proposed & DoorCall & { kind: 'card' | 'door' | 'page' });
