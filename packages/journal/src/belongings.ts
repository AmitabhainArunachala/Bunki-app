import type { Book, Look, Note, Page } from './types';

export interface DraftPage {
  page: Page;
  notes: Note[];
  /** The text already stands in the book. Only its missing work is offered. */
  extra?: true;
}

export const from = (book: Book, page: Page): DraftPage => ({
  page,
  notes: book.notes.filter((n) => n?.place?.page === page.id),
});

export const writing = (page: Page): string => JSON.stringify([page.day, page.text]);

// Property order in a file is immaterial. Array order (including the order of attempts) matters.
function content(value: unknown): string {
  return JSON.stringify(value, (_, v: unknown): unknown =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );
}

// Keep repeated attempts within a single copy, without multiplying them on every exchange.
function together<T>(left: T[], right: T[]): T[] {
  const counts = new Map<string, number>();
  for (const entry of left) {
    const key = content(entry);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const result = [...left];
  for (const entry of right) {
    const key = content(entry);
    const n = counts.get(key) ?? 0;
    if (n) counts.set(key, n - 1);
    else result.push(entry);
  }
  return result;
}

export function withNotes(id: string, notes: Note[]): Note[] {
  const known = new Map<string, Note>();
  for (const original of notes) {
    const note = {
      ...original,
      place: { ...original.place, page: id },
      ...(original.kind === 'offer' && { pageId: id }),
    };
    // n is only the position in one book. It can be reused on another page.
    const key =
      'id' in note && note.id != null && note.id !== ''
        ? 'id:' + content(note.id)
        : content({ ...note, n: undefined });
    const prior = known.get(key);
    if (!prior || prior.at < note.at) known.set(key, note);
  }
  return [...known.values()].sort((a, b) => a.at - b.at);
}

function corrections(left: Page, right: Page): Pick<Page, 'looks' | 'more'> {
  const looks = [...left.looks];
  const more = [...left.more];
  for (const next of [...right.looks, ...right.more]) {
    const matches = (l: Look): boolean =>
      l.at === next.at &&
      l.quote === next.quote &&
      l.better === next.better &&
      (!l.again || !next.again || l.again.line === next.again.line);
    const list = looks.some(matches) ? looks : more;
    const i = list.findIndex(matches);
    const was = list[i];
    if (!was) {
      (right.looks.includes(next) ? looks : more).push(next);
      continue;
    }
    const tries = together(was.tries, next.tries);
    const sameLast = tries.at(-1) === next.tries.at(-1);
    const verdict = tries.length === was.tries.length ? was.also : null;
    list[i] = {
      ...was,
      tries,
      again: was.again ?? next.again,
      shown: was.shown || next.shown,
      stands: was.stands || next.stands,
      also: verdict ?? (sameLast ? next.also : null),
    };
  }
  return { looks, more };
}

/** Keep the identity, progress and place of the first copy. Rebind references local to this text. */
export function combine(a: DraftPage, b: DraftPage): DraftPage {
  const { page: p } = a;
  const q = b.page;
  const lines = (q.ownLines ?? []).map((l) => (l.from === q.id ? { ...l, from: p.id } : l));
  return {
    page: {
      ...p,
      ...corrections(p, q),
      ownLines: together(p.ownLines ?? [], lines),
      mends: together(p.mends, q.mends),
      missing: together(p.missing, q.missing),
      care: p.care || q.care,
    },
    notes: withNotes(p.id, [...a.notes, ...b.notes]),
  };
}

/** A mark follows both an id through edits and identical writing across different ids. */
export function relatedCopies(pages: Page[], ids: Set<string>): Set<string> {
  if (!ids.size) return ids;
  const byText = new Map<string, string[]>();
  const byId = new Map<string, string[]>();
  for (const p of pages) {
    if (!p.text.trim()) continue;
    const key = writing(p);
    if (!byText.has(key)) byText.set(key, []);
    byText.get(key)!.push(p.id);
    if (!byId.has(p.id)) byId.set(p.id, []);
    byId.get(p.id)!.push(key);
  }
  // Set iteration visits added ids too. Each group need only be followed once.
  for (const id of ids) {
    for (const key of byId.get(id) ?? []) {
      for (const other of byText.get(key) ?? []) ids.add(other);
      byText.delete(key);
    }
  }
  return ids;
}

/** Does adding this copy bring any work that isn't already on the page? */
export function additions(live: DraftPage, draft: DraftPage): DraftPage | undefined {
  const joined = combine(live, draft);
  const on = live.page;
  const before = { ...on, ownLines: on.ownLines ?? [] };
  if (
    JSON.stringify({ ...joined.page, care: on.care }) === JSON.stringify(before) &&
    content(joined.notes) === content(withNotes(on.id, live.notes))
  )
    return;
  return { ...joined, extra: true };
}
