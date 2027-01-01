import { mark } from './session';
import { alike, appendDraft, counted, KEY, laidAside, marksIn, parse, type Shelf } from './store';
import type { Book, Note, Page } from './types';

export interface DraftPage {
  page: Page;
  notes: Note[];
}

const from = (book: Book, page: Page): DraftPage => ({
  page,
  notes: book.notes.filter((n) => n?.place?.page === page.id),
});

/** The questions are withdrawn on exchange. They and a safety mark alone
 * don't make two copies of the same writing into different drafts. */
function same(a: Page, b: Page): boolean {
  const writing = (p: Page) => ({
    ...p,
    asked: [],
    asks: [],
    ahead: null,
    tomorrow: null,
    care: false,
  });
  return alike(writing(a), writing(b));
}

export function drafts(shelf: Shelf): DraftPage[] {
  const shown: DraftPage[] = [];
  for (const raw of laidAside(shelf)) {
    const copy = parse(raw);
    if (!copy) continue;
    for (const p of copy.pages) {
      // A damaged copy stays on the shelf, without breaking access to other days.
      if (
        typeof p.day !== 'string' ||
        !p.day ||
        !Array.isArray(p.asked) ||
        [...p.looks, ...p.more].some((l) => !Array.isArray(l.tries))
      )
        continue;
      if (shown.some((d) => d.page.id === p.id && same(d.page, p))) continue;
      shown.push(from(copy, p));
    }
  }
  return shown.sort(({ page: a }, { page: b }) => b.day.localeCompare(a.day) || b.begun - a.begun);
}

export function alternatives(all: DraftPage[], book: Book): DraftPage[] {
  if (!all.length) return [];
  const current = new Map(book.pages.map((p) => [p.id, p]));
  return all.filter(({ page }) => {
    const on = current.get(page.id);
    return !on || !same(on, page);
  });
}

/** Prefix coverage is useful during typing but not for a deliberate exchange.
 * Put the entire displaced version, including its own notes, away first. */
function archive(shelf: Shelf, draft: DraftPage): void {
  const { page, notes } = draft;
  for (const raw of laidAside(shelf)) {
    const b = parse(raw);
    if (b?.pages.some((p) => alike(from(b, p), draft))) return;
  }
  appendDraft(shelf, page, notes);
}

/** Drop questions made on either version, including ones lent to later days. */
function withdraw(p: Page, id: string, questions: Set<string>): Page {
  const own = p.id === id;
  const asks = p.asks?.filter((q) => !own && !q.from.some((f) => f.page === id));
  const asked = p.asked.filter((q) => !own && !questions.has(q));
  const clear = own || p.ahead?.from?.some((f) => f.page === id);
  return { ...p, asked, ...(asks && { asks }), ...(clear && { ahead: null, tomorrow: null }) };
}

/** Only the explicitly chosen page enters the book. No lesson runs and no
 * observation is made. The last write is the single replacement of the book. */
export function exchange(
  shelf: Shelf,
  book: Book,
  choice: DraftPage,
  unfinished: Page | null,
  current: () => boolean,
): string | null {
  const { page, notes } = choice;
  const { id } = page;
  const on = book.pages.find((p) => p.id === id);
  const prior = on && from(book, on);
  if (prior) archive(shelf, prior);
  // An autosave may have failed, or the helper may have supplied a later version.
  const stored = parse(shelf.get(KEY));
  const last = stored?.pages.find((p) => p.id === id);
  if (stored && last) {
    const disk = from(stored, last);
    if (!alike(disk, prior)) archive(shelf, disk);
  }
  if (unfinished) archive(shelf, from(book, unfinished));

  const held = laidAside(shelf);
  const copies = [...book.pages, ...held.flatMap((raw) => parse(raw)?.pages ?? [])];
  const ids = new Set([
    ...held.flatMap(marksIn),
    ...book.pages.filter((p) => p.care).map((p) => p.id),
  ]);
  const questions = new Set(copies.flatMap((p) => (p.id === id && p.ahead ? [p.ahead.ja] : [])));
  for (const p of book.pages)
    for (const q of p.asks ?? []) if (q.from.some((f) => f.page === id)) questions.add(q.ja);
  const pages = book.pages.map((p) => (p.id === id ? page : p));
  if (!prior) {
    const i = pages.findIndex((p) => p.begun > page.begun);
    pages.splice(i < 0 ? pages.length : i, 0, page);
  }
  const next = mark(
    {
      ...book,
      pages: pages.map((p) => withdraw(p, id, questions)),
      notes: [...book.notes.filter((n) => n.place.page !== id), ...notes].sort(
        (a, b) => a.at - b.at,
      ),
    },
    ids,
    copies,
  );
  const changed = counted(book, next);
  const raw = JSON.stringify(changed);
  if (!drafts(shelf).some((d) => alike(d, choice)) || !current()) return null;
  shelf.set(KEY, raw);
  return raw;
}
