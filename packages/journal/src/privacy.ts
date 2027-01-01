import { relatedCopies } from './belongings';
import { mark } from './session';
import { KEY, laidAside, marksIn, parse, type Shelf } from './store';
import type { Book, Page } from './types';

/** A helper receives a book, never the separate copies on the shelf. Check for their marks
 * again just before sending. An ordinary marked page without a draft still has its usual
 * whole-book backup, but it must never be asked about or quoted on another page. */
export function protection(shelf: Shelf, book: Book): { marked: Book; local: Set<string> } {
  const held = laidAside(shelf);
  const copies = held.flatMap((raw) => parse(raw)?.pages ?? []);
  const all = [...book.pages, ...copies];
  const ids = relatedCopies(
    all,
    new Set([
      ...marksIn(shelf.get(KEY)),
      ...held.flatMap(marksIn),
      ...book.pages.filter((p) => p.care).map((p) => p.id),
    ]),
  );
  const local = relatedCopies(all, new Set(copies.filter((p) => ids.has(p.id)).map((p) => p.id)));
  const marked = book.pages.some((p) => !p.care && ids.has(p.id)) ? mark(book, ids) : book;

  // A quotation can in turn be borrowed by a third page.
  const borrowed = new Map<string, string[]>();
  function link(from: string, to: Page): void {
    if (from === to.id) return;
    if (!borrowed.has(from)) borrowed.set(from, []);
    borrowed.get(from)!.push(to.id);
  }
  for (const p of book.pages) {
    for (const line of p.ownLines ?? []) if (line.from && line.lent) link(line.from, p);
    for (const question of p.asks ?? []) for (const f of question.from) link(f.page, p);
    for (const f of p.ahead?.from ?? []) link(f.page, p);
  }
  for (const id of ids) {
    for (const borrower of borrowed.get(id) ?? []) {
      local.add(id);
      ids.add(borrower);
      local.add(borrower);
    }
  }
  return { marked, local };
}

export function publicPages(book: Book, local: Set<string>): Book {
  if (!local.size) return book;
  return {
    ...book,
    pages: book.pages.filter((p) => !local.has(p.id)),
    notes: book.notes.filter(
      (n) => !local.has(n.place.page) && (n.kind !== 'offer' || !local.has(n.pageId)),
    ),
    ...(book.changed && {
      changed: Object.fromEntries(Object.entries(book.changed).filter(([id]) => !local.has(id))),
    }),
  };
}
