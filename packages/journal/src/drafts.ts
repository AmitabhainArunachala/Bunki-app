import {
  additions,
  combine,
  from,
  relatedCopies,
  withNotes,
  writing,
  type DraftPage,
} from './belongings';
import { mark } from './session';
import { alike, appendDraft, counted, KEY, laidAside, marksIn, parse, type Shelf } from './store';
import type { Book, Page } from './types';

export type { DraftPage } from './belongings';

function readable(p: Page): boolean {
  return (
    Array.isArray(p.asked) &&
    Array.isArray(p.missing) &&
    [...p.looks, ...p.more].every(
      (l) =>
        Array.isArray(l.tries) &&
        l.tries.every((t) => typeof t === 'string') &&
        (!l.again || typeof l.again.line === 'string'),
    ) &&
    (p.ownLines ?? []).every((l) => typeof l?.ja === 'string')
  );
}

function hasWords(p: Page): boolean {
  return (
    !!p.text.trim() ||
    !!p.ownLines?.some((l) => l.ja.slice(l.lent ?? 0).trim()) ||
    [...p.looks, ...p.more].some((l) => l.tries.some((t) => t.trim()) || l.again?.line.trim())
  );
}

function markList(raw: string): boolean {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) && value.every((id) => typeof id === 'string');
  } catch {
    return false;
  }
}

export function drafts(shelf: Shelf, unread?: () => void): DraftPage[] {
  const shown = new Map<string, DraftPage>();
  for (const raw of laidAside(shelf)) {
    const copy = parse(raw);
    if (!copy || !Array.isArray(copy.notes)) {
      if (!markList(raw)) unread?.();
      continue;
    }
    if (copy.notes.some((n) => typeof n?.place?.page !== 'string')) unread?.();
    for (const p of copy.pages) {
      if (!readable(p)) {
        unread?.();
        continue;
      }
      const item = from(copy, typeof p.day === 'string' ? p : { ...p, day: '' });
      const key = writing(item.page);
      const previous = shown.get(key);
      shown.set(
        key,
        previous
          ? combine(previous, item)
          : { page: item.page, notes: withNotes(p.id, item.notes) },
      );
    }
  }
  return [...shown.values()]
    .filter((d) => hasWords(d.page))
    .sort(({ page: a }, { page: b }) => b.day.localeCompare(a.day) || b.begun - a.begun);
}

export function alternatives(all: DraftPage[], book: Book): DraftPage[] {
  if (!all.length) return [];
  const current = new Map(book.pages.map((p) => [writing(p), p]));
  return all.flatMap((draft) => {
    const on = current.get(writing(draft.page));
    if (!on) return [draft];
    const extra = additions(from(book, on), draft);
    return extra ? [extra] : [];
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
  const ids = relatedCopies(
    copies,
    new Set([...held.flatMap(marksIn), ...book.pages.filter((p) => p.care).map((p) => p.id)]),
  );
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
  // An exchange inserts notes in date order. Normal edits append them.
  // Only the page taking those notes has changed, even if other notes now stand last.
  const changed = counted(book, { ...next, notes: book.notes });
  changed.notes = next.notes;
  if (!alike(prior?.notes, notes)) changed.changed![id] = changed.count!;
  const raw = JSON.stringify(changed);
  const available = alternatives(drafts(shelf), book);
  if (!available.some((d) => alike(d, choice)) || !current()) return null;
  shelf.set(KEY, raw);
  return raw;
}
