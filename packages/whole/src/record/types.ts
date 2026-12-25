/** What the list beside the study engine is made of. Imports only the shared words. */
import type { Id, Ms, Note, NoteId, Ref } from '../core/types';

/** One note as it lies in the list. `bytes` is the note as first written; nobody writes it anew. */
export interface Row {
  key: NoteId;
  /** also a kind no app of today knows */
  kind: string;
  at: Ms;
  bytes: string;
  /** the letter of the device that holds it: on the outside, never compared */
  carrier: Id;
}

export interface PageAsk {
  kind?: string;
  /** the position handed back as `next` by the page before */
  after?: number;
  limit: number;
}
export interface Page {
  rows: Row[];
  next: number | null;
}

/** The one interface both stores stand behind: memory and the browser's database. */
export interface RowStore {
  get(key: NoteId): Promise<Row | null>;
  /** writes only when the key is free, and hands back the row that stands there */
  add(row: Row): Promise<Row>;
  page(ask: PageAsk): Promise<Page>;
  count(kind?: string): Promise<number>;
}

/** All a reader may look at without knowing the kind. */
export interface Outside {
  key: NoteId;
  device: Id;
  /** null when the note names nobody */
  learner: Id | null;
  n: number;
  kind: string;
  form: number;
  must: string[];
  seen: NoteId[];
  at: Ms;
}

/** Why something wasn't taken: a code of the core's checks, or one of these. */
export type Refusal =
  | 'text-unknown'
  | 'other-edition'
  | 'own-text-inside'
  | 'pointer-missing'
  | 'not-a-note'
  | 'same-number-other-words'
  | 'other-learner'
  | 'no-attempt-no-cause'
  | 'store-rewrote-a-row'
  | (string & {});

export type Kept = { ok: true; row: Row; fresh: boolean } | { ok: false; reason: Refusal[] };

/** A note before the list has given it its number. */
export type Draft<B> = Omit<Note<B>, 'id'>;

/** The texts a place may point into. The shell hands this in; the list never opens a text store itself. */
export interface Texts {
  /** a text of ours by its pointer, or one of the learner's own */
  look(source: Ref): { text: string; sha256: string; own: boolean } | null;
  /** is this a pointer to a text of the learner's own that is kept apart? */
  own(ref: Ref): boolean;
}

export interface Drawer {
  readonly device: Id;
  /** whose list it is; nobody else's note goes in */
  readonly learner: Id;
  /** our own note: checked, numbered from device and attempt, written once. The same note again gets the row that's
   *  there; another one under the same attempt is refused. */
  write<B>(draft: Draft<B>, cause?: string): Promise<Kept>;
  /** a note from another device or a copy: only its outside is read, and it is kept as it came */
  take(bytes: string): Promise<Kept>;
  get(key: NoteId): Promise<Row | null>;
  page(ask: PageAsk): Promise<Page>;
  count(kind?: string): Promise<number>;
}

/** The learner's own texts, apart from the notes, so that one can be erased for good. */
export interface OwnTexts {
  /** under a name of its own, the device and the attempt it was written in. A name never stands for other words */
  keep(text: string, name: Id): Promise<Ref>;
  /** null when erased, unknown, or still covered */
  read(ref: Ref): Promise<string | null>;
  has(ref: Ref): boolean;
  erase(ref: Ref): Promise<void>;
  /** the list of erased things: it lives in a place of its own and only grows */
  erased(): Promise<Ref[]>;
  /** put texts back from a copy. Until today's erased list has come (`null`), every text stays covered. */
  putBack(texts: [Ref, string][], erasedNow: Ref[] | null): Promise<void>;
  covered(): boolean;
}
