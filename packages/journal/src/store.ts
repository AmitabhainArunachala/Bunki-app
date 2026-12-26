import { emptyBook } from './session';
import type { Book, Look, Page } from './types';

/** Where the book lies. Two calls, so that the app can give it a better place later. */
export interface Shelf {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

export const KEY = 'bunki.journal.trial.v1';

const isBook = (v: unknown): v is Book =>
  typeof v === 'object' &&
  v !== null &&
  (v as Book).v === 1 &&
  Array.isArray((v as Book).pages) &&
  (v as Book).pages.every(
    (p) => typeof p.id === 'string' && typeof p.text === 'string' && Array.isArray(p.looks),
  );

/** A book from an earlier version gets what it lacks. Nothing that stands in it is changed. */
function filled(b: Book): Book {
  const look = (l: Look): Look => ({ ...FRESH, ...l });
  const page = (p: Page): Page => ({
    ...p,
    looks: p.looks.map(look),
    more: p.more.map(look),
    mends: Array.isArray(p.mends) ? p.mends : [],
    pieces: (p.pieces ?? []).map((x) => ({ ...x, cue: x.cue ?? null })),
    halves: p.halves ?? [],
    uses: p.uses ?? [],
    ahead: p.ahead ?? null,
    shows: p.shows ?? null,
  });
  return { ...emptyBook(), ...b, pages: b.pages.map(page) };
}

const FRESH = { hintEn: '', point: 'other', again: null, stands: false } as const;

export function parse(raw: string | null): Book | null {
  if (raw === null) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return isBook(v) ? filled(v) : null;
  } catch {
    return null;
  }
}

/** Letters written, over all pages: the fuller of two copies is the one to go on with. */
const weight = (b: Book): number => b.pages.reduce((n, p) => n + 1 + p.text.length, 0);

/**
 * Opens the book. What can't be read is laid aside under a key of its own and never written over.
 * `copy` is the second copy kept outside the browser; it's used when it holds more.
 */
export function take(shelf: Shelf, copy: Book | null, now: number): Book {
  const raw = shelf.get(KEY);
  const here = parse(raw);
  if (raw !== null && here === null) shelf.set(`${KEY}.unread.${now}`, raw);
  if (here && copy) return weight(copy) > weight(here) ? copy : here;
  return here ?? copy ?? emptyBook();
}

export const lay = (shelf: Shelf, book: Book): void => shelf.set(KEY, JSON.stringify(book));
