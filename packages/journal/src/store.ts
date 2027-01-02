import { additions, from, relatedCopies } from './belongings';
import { emptyBook, mark, STATIONS } from './session';
import type { Book, Look, Note, Page } from './types';

/** Where the book lies. Two calls, so that the app can give it a better place later. */
export interface Shelf {
  get(key: string): string | null;
  set(key: string, value: string): void;
  /** A browser may also hold older, time-numbered copies. */
  keys?(): string[] | undefined;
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

/** A bad count must not give either a book or one of its pages priority. */
function checked(book: Book, known: number): Book {
  const valid = (n: number, limit: number): boolean =>
    Number.isSafeInteger(n) && n >= 0 && n <= limit;
  const { count, changed, ...rest } = book;
  // An early build used a number called changed for something unrelated.
  if (count === undefined && typeof changed !== 'object') return book;
  if (count === undefined || !valid(count, known + 1_000_000)) return rest;
  if (!changed) return book;
  const entries = Object.entries(changed).filter(([, n]) => valid(n, count));
  return { ...book, changed: Object.fromEntries(entries) };
}

export function parse(raw: string | null, known?: number): Book | null {
  if (raw === null) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (!isBook(v)) return null;
    // A file fetched before opening is checked against the browser's count in take.
    return filled(known === undefined ? v : checked(v, known));
  } catch {
    return null;
  }
}

const marked = (b: Book): string[] => b.pages.flatMap((p) => (p.care ? p.id : []));

/** A try belongs to one correction, even when it moves from more to looks. */
const attempts = (p: Page) =>
  [...p.looks, ...p.more].flatMap(({ at, quote, better, tries = [], again }) => [
    ...tries.map((line, i) => ({ at, quote, better, line, i })),
    ...(again ? [{ at, quote, better, line: again.line, i: -1 }] : []),
  ]);
const typed = (p?: Page): unknown[] =>
  p ? [p.text, attempts(p), (p.ownLines ?? []).map((l) => l.ja)] : ['', [], []];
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
      changed[p.id] = (alike(typed(o), typed(p)) ? own : top) + 1;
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

/** Before an edit, the book on screen may already include newer pages from the helper. */
interface Before {
  screen: Book;
  stored: string | null;
}

/**
 * Two copies of a book become one, page by page. Of a page that both have, the one saved later goes
 * on; where the counts are equal, as on every page from before they were kept, this browser's own.
 */
function join(here: Book, copy: Book, before?: Before): Book {
  const at = (b: Book, id: string): number => b.changed?.[id] ?? 0;
  const mine = new Map(here.pages.map((p) => [p.id, p]));
  const theirs = new Map(copy.pages.map((p) => [p.id, p]));
  const was = new Map(before?.screen.pages.map((p) => [p.id, p]));
  const seen = new Map(parse(before?.stored ?? null)?.pages.map((p) => [p.id, p]));
  const wins = (id: string): boolean => {
    const local = mine.get(id);
    const incoming = theirs.get(id);
    if (!incoming || !local) return !!incoming;
    // Compare each page with its own starting point. Only fresh typing here may
    // replace words another window changed, never just finishing the older page.
    if (local.text !== incoming.text) {
      if (before)
        return incoming.text !== (was.get(id)?.text ?? '') || local.text === seen.get(id)?.text;
      if (here.count === copy.count) return false;
    }
    if (before && !alike(typed(local), typed(incoming)))
      return (
        !alike(typed(was.get(id)), typed(incoming)) || alike(typed(seen.get(id)), typed(local))
      );
    return at(copy, id) > at(here, id);
  };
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

/** The page can grow, but a finished try or lesson line has to be there in full. */
function covers(p: Page, other: Page): boolean {
  if (p === other) return true;
  const kept = attempts(p);
  return (
    p.text.startsWith(other.text) &&
    attempts(other).every((t) => kept.some((k) => alike(k, t))) &&
    (other.ownLines ?? []).every((l) =>
      p.ownLines?.some((k) => k.target === l.target && k.ja === l.ja),
    )
  );
}

/** One append-only place shared by automatic saves and deliberate exchanges. */
export function appendDraft(shelf: Shelf, page: Page, notes: Note[], reserve = 0): void {
  let n = 1;
  while (shelf.get(`${KEY}.unread.${n}`) !== null) n++;
  const key = `${KEY}.unread.${n}`;
  const raw = JSON.stringify({ ...emptyBook(), pages: [page], notes });
  if (reserve) shelf.set(key, raw + ' '.repeat(reserve));
  shelf.set(key, raw);
  if (shelf.get(key) !== raw) throw new Error('Draft not kept');
}

/**
 * Lays pages aside, each state of them once and as a small book of its own. Gives back those for
 * which there's no room, with some to spare: the book that goes on must not be the one that lacks it.
 */
export function layAside(shelf: Shelf, pages: Page[], kept?: Book, source?: Book): Page[] {
  const on = new Map(kept?.pages.map((p) => [p.id, p]));
  return pages.filter((page) => {
    const winner = on.get(page.id);
    if (winner === page) return false;
    const notes = source?.notes.filter((n) => n.place.page === page.id) ?? [];
    const includes = (book: Book, p: Page): boolean => {
      if (p.id !== page.id || !covers(p, page)) return false;
      // A longer text may cover the words but still lack the correction or note.
      if (
        !notes.length &&
        !page.mends.length &&
        !page.looks.length &&
        !page.more.length &&
        !page.missing.length
      )
        return true;
      const saved = from(book, p);
      // An older state may be hidden by a newer note with its id. Still keep its original bytes.
      if (notes.some((n) => !saved.notes.some((kept) => alike(kept, n)))) return false;
      return !additions(saved, { page, notes });
    };
    if (kept && winner && includes(kept, winner)) return false;
    if (
      laidAside(shelf).some((raw) => {
        const b = parse(raw);
        return b?.pages.some((p) => includes(b, p));
      })
    )
      return false;
    try {
      appendDraft(shelf, page, notes, 20_000);
      return false;
    } catch {
      return true;
    }
  });
}

/**
 * Opens the book. What can't be read is laid aside under a key of its own and never written over.
 * `copy` is the second copy kept outside the browser. Both are joined page by page, the marks and the
 * lines of a page's own from either, and a page that loses words by it is laid aside. Those that
 * found no room are added to `owed`. After a restore, keep the browser book as it stands. The
 * other copy contributes only its safety marks and any drafts that need to be laid aside.
 */
export function take(
  shelf: Shelf,
  copy: Book | null,
  now: number,
  owed: Page[] = [],
  source?: Before | { raw: string; book: Book; existing?: boolean },
): Book {
  const raw = shelf.get(KEY);
  const backup = source && 'book' in source ? source : undefined;
  const before = source && 'screen' in source ? source : undefined;
  const here =
    backup?.existing && backup.raw === raw ? backup.book : parse(raw, before?.screen.count ?? 0);
  if (copy && !before) copy = checked(copy, here?.count ?? 0);
  if (raw !== null && here === null) shelf.set(`${KEY}.unread.${now}`, raw);
  // A sleeping window can miss the entire interval between an import and a save.
  // Only an exact match replaces the book. Otherwise join the two writes in order.
  let book = here ?? copy ?? emptyBook();
  if (backup && !backup.existing && here) {
    book = raw === backup.raw ? backup.book : join(backup.book, here);
  } else if (here && copy) book = join(here, copy, before);
  const both = [here, copy, backup?.book ?? null].filter((b) => b !== null);
  const pages = both.flatMap((b) => b.pages);
  const held = marksIn(shelf.get(MARKS));
  const separate = laidAside(shelf);
  const ids = relatedCopies(
    [...pages, ...separate.flatMap((raw) => parse(raw)?.pages ?? [])],
    new Set([...separate.flatMap(marksIn), ...both.flatMap(marked)]),
  );
  try {
    // also of a page that only one copy has: that copy may be gone tomorrow
    if ([...ids].some((id) => !held.includes(id))) shelf.set(MARKS, JSON.stringify([...ids]));
  } catch {
    // the browser is full: the marks still hold as long as the book is open
  }
  for (const source of both) owed.push(...layAside(shelf, source.pages, book, source));
  const late = new Set(pages.flatMap((p) => (ids.has(p.id) && (!p.care || p.ahead) ? p.id : [])));
  return late.size > 0 ? mark(book, late, pages) : book;
}

/**
 * The ids of the marked pages, beside the book and among what is laid aside. The version before
 * this one can put an older copy in the place of the whole book, and the marks would go with it.
 */
const MARKS = `${KEY}.unread.0`;
/** The marked pages in such a list, or in a whole book that was laid aside. */
export function marksIn(raw: string | null): string[] {
  try {
    const v: unknown = JSON.parse(raw ?? '[]');
    if (isBook(v)) return marked(v);
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Putting back a saved copy lays its list and its book here as well, from 1 or 2 on without a gap. */
export function laidAside(shelf: Shelf): string[] {
  const keys = shelf.keys?.();
  if (keys) {
    const prefix = KEY + '.unread.';
    const names = keys.filter((k) => k.startsWith(prefix) && /^\d+$/u.test(k.slice(prefix.length)));
    return names.flatMap((k) => shelf.get(k) ?? []);
  }
  const all: string[] = [];
  for (let n = 0; ; n += 1) {
    const raw = shelf.get(`${KEY}.unread.${n}`);
    if (raw !== null) all.push(raw);
    else if (n > 1) return all;
  }
}

export function lay(shelf: Shelf, book: Book): string {
  const raw = JSON.stringify(book);
  shelf.set(KEY, raw);
  const held = marksIn(shelf.get(MARKS));
  const fresh = marked(book).filter((id) => !held.includes(id));
  if (fresh.length > 0) shelf.set(MARKS, JSON.stringify([...held, ...fresh]));
  return raw;
}
