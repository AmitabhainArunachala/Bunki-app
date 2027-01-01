import { emptyBook, mark, STATIONS } from './session';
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
    ownLines: Array.isArray(p.ownLines) ? p.ownLines : [],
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

const marked = (b: Book): string[] => b.pages.flatMap((p) => (p.care ? p.id : []));

/** What somebody typed on a page: the text, the tries on its corrections, the lines of its own. */
const typed = (p: Page): string[][] => [
  [p.text],
  [...p.looks, ...p.more].flatMap((l) => (l.again ? [...l.tries, l.again.line] : l.tries)),
  (p.ownLines ?? []).map((l) => l.ja),
];
export const alike = (a: unknown, b: unknown): boolean =>
  a === b || JSON.stringify(a) === JSON.stringify(b);
/** The same page but for the question over it, which changes each time the page is only opened. */
const still = (a: Page, b: Page): boolean =>
  a === b || alike({ ...a, asked: 0, asks: 0 }, { ...b, asked: 0, asks: 0 });

/**
 * The book as it's saved now. A page that was changed or got a note since `was` takes over the new
 * count. Where another window has saved meanwhile, `there` is its count, and only what was typed
 * here goes above it.
 */
export function counted(was: Book, now: Book, there = 0): Book {
  const own = Math.max(was.count ?? 0, now.count ?? 0);
  const top = Math.max(own, there);
  const old = new Map(was.pages.map((p) => [p.id, p]));
  const noted = new Set(now.notes.slice(was.notes.length).map((n) => n.place.page));
  const changed = { ...now.changed };
  for (const p of now.pages) {
    const o = old.get(p.id);
    if (noted.has(p.id) || !o || !still(o, p))
      changed[p.id] = (alike(o ? typed(o) : [[''], [], []], typed(p)) ? own : top) + 1;
  }
  return { ...now, count: top + 1, changed };
}

/** The page with the lines of its own that it has in the other copy. */
function withLines(p: Page, other: Page): Page {
  const own = p.ownLines ?? [];
  const has = (l: (typeof own)[number]): boolean =>
    own.some((x) => x.target === l.target && x.ja === l.ja);
  return { ...p, ownLines: [...own, ...(other.ownLines ?? []).filter((l) => !has(l))] };
}

/**
 * Two copies of a book become one, page by page. Of a page that both have, the one saved later goes
 * on; where the counts are equal, as on every page from before they were kept, this browser's own.
 */
function join(here: Book, copy: Book): Book {
  const at = (b: Book, id: string): number => b.changed?.[id] ?? 0;
  const mine = new Map(here.pages.map((p) => [p.id, p]));
  const theirs = new Map(copy.pages.map((p) => [p.id, p]));
  const wins = (id: string): boolean =>
    theirs.has(id) && (!mine.has(id) || at(copy, id) > at(here, id));
  const all = [...here.pages, ...copy.pages.filter((p) => !mine.has(p.id))].map((p) => {
    const other = theirs.get(p.id) ?? p;
    return wins(p.id) ? withLines(other, p) : withLines(p, other);
  });
  all.sort((a, b) => a.begun - b.begun);
  // the last one that isn't finished lies on top
  const top = all.filter((p) => p.step !== 'done' && p.text !== '').at(-1) ?? all.at(-1);
  const pages = [...all.filter((p) => p !== top), ...all.filter((p) => p === top)];
  const notes = [
    ...here.notes.filter((n) => !wins(n.place.page)),
    ...copy.notes.filter((n) => wins(n.place.page)),
  ].sort((a, b) => a.at - b.at);
  // the one saved later, but a book without a habit, or only opened, has chosen nothing yet
  const chose = (b: Book): number => (b.habit ? 2 : Number(b.pages.some((p) => p.text !== '')));
  const count = (b: Book): number => b.count ?? 0;
  const order = (a: Book, b: Book): number => chose(b) - chose(a) || count(b) - count(a);
  const most = Math.max(count(here), count(copy));
  const changed = { ...here.changed };
  for (const [id, n] of Object.entries(copy.changed ?? {})) changed[id] = Math.max(n, at(here, id));
  return {
    ...[here, copy].sort(order)[0]!,
    pages: pages.map((p, i) => ({ ...p, station: i % STATIONS })),
    notes,
    ...(most > 0 && { count: most, changed }),
  };
}

/** Whether all that was typed on the other page stands on this one, as it is or as a beginning. */
const covers = (p: Page, other: Page): boolean =>
  typed(other).every((all, i) => all.every((w) => typed(p)[i]?.some((x) => x.startsWith(w))));

/**
 * Lays pages aside, each state of them once and as a small book of its own. Gives back those for
 * which there's no room, with some to spare: the book that goes on must not be the one that lacks it.
 */
export const layAside = (shelf: Shelf, pages: Page[]): Page[] =>
  pages.filter((page) => {
    const held = laidAside(shelf).flatMap((raw) => parse(raw)?.pages ?? []);
    if (held.some((p) => p.id === page.id && covers(p, page))) return false;
    let n = 1;
    while (shelf.get(`${KEY}.unread.${n}`) !== null) n += 1;
    const raw = JSON.stringify({ ...emptyBook(), pages: [page] });
    try {
      for (const spare of [20_000, 0]) shelf.set(`${KEY}.unread.${n}`, raw + ' '.repeat(spare));
      return false;
    } catch {
      return true;
    }
  });

/**
 * Opens the book. What can't be read is laid aside under a key of its own and never written over.
 * `copy` is the second copy kept outside the browser. Both are joined page by page, the marks and the
 * lines of a page's own from either, and a page that loses words by it is laid aside. Those that
 * found no room are added to `owed`.
 */
export function take(shelf: Shelf, copy: Book | null, now: number, owed: Page[] = []): Book {
  const raw = shelf.get(KEY);
  const here = parse(raw);
  if (raw !== null && here === null) shelf.set(`${KEY}.unread.${now}`, raw);
  const book = here && copy ? join(here, copy) : (here ?? copy ?? emptyBook());
  const both = [here, copy].filter((b) => b !== null);
  const pages = both.flatMap((b) => b.pages);
  const held = marksIn(shelf.get(MARKS));
  const ids = new Set([...laidAside(shelf).flatMap(marksIn), ...both.flatMap(marked)]);
  try {
    // also of a page that only one copy has: that copy may be gone tomorrow
    if ([...ids].some((id) => !held.includes(id))) shelf.set(MARKS, JSON.stringify([...ids]));
  } catch {
    // the browser is full: the marks still hold as long as the book is open
  }
  const on = new Map(book.pages.map((p) => [p.id, p]));
  const lost = pages.filter((p) => !covers(on.get(p.id) ?? p, p));
  owed.push(...layAside(shelf, lost));
  const late = new Set(pages.flatMap((p) => (ids.has(p.id) && (!p.care || p.ahead) ? p.id : [])));
  return late.size > 0 ? mark(book, late, pages) : book;
}

/**
 * The ids of the marked pages, beside the book and among what is laid aside. The version before
 * this one can put an older copy in the place of the whole book, and the marks would go with it.
 */
const MARKS = `${KEY}.unread.0`;
/** The marked pages in such a list, or in a whole book that was laid aside. */
function marksIn(raw: string | null): string[] {
  try {
    const v: unknown = JSON.parse(raw ?? '[]');
    if (isBook(v)) return marked(v);
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Putting back a saved copy lays its list and its book here as well, from 1 or 2 on without a gap. */
function laidAside(shelf: Shelf): string[] {
  const all: string[] = [];
  for (let n = 0; ; n += 1) {
    const raw = shelf.get(`${KEY}.unread.${n}`);
    if (raw !== null) all.push(raw);
    else if (n > 1) return all;
  }
}

export function lay(shelf: Shelf, book: Book): void {
  shelf.set(KEY, JSON.stringify(book));
  const held = marksIn(shelf.get(MARKS));
  const fresh = marked(book).filter((id) => !held.includes(id));
  if (fresh.length > 0) shelf.set(MARKS, JSON.stringify([...held, ...fresh]));
}
