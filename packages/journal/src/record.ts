import { named, type PointId } from './points';
import { sentenceAt } from './session';
import type { Book, Encounter, Form, Look, Note, Page } from './types';
import { changed } from './wall';

/** Days until a point is offered again, by how many days running it was right without help. */
const WAIT = [1, 2, 5, 12, 30];
/** Each time in another form, and each time with more of it left to the learner. */
const LADDER: readonly Form[] = ['gap', 'mend', 'turn', 'own'];

type Added = Note extends infer N ? (N extends Note ? Omit<N, 'form' | 'n'> : never) : never;

const add = (book: Book, notes: Added[]): Book => ({
  ...book,
  notes: [
    ...book.notes,
    ...notes.map((note, i) => ({ form: 1 as const, n: book.notes.length + i + 1, ...note })),
  ],
});

const about = (page: Page, l: Look): Pick<Note, 'on' | 'place'> => ({
  on: `pattern:${l.point}`,
  place: { page: page.id, range: [l.at, l.at + l.quote.length] },
});

export interface When {
  at: number;
  day: string;
}

/** The slips that were laid before the learner. Those still waiting behind them aren't noted. */
export const found = (book: Book, page: Page, looks: Look[], now: When): Book =>
  add(
    book,
    looks.map((l) => ({
      ...now,
      ...about(page, l),
      kind: 'judgment' as const,
      by: 'model' as const,
      says: 'slip' as const,
    })),
  );

/**
 * Slips that were put right while writing are noted when the page is done, since only then is it
 * sure where the right words stand, and whether they still do.
 */
export function mendedOnTheWay(book: Book, page: Page, now: When): Book {
  const notes = page.mends.flatMap((m): Added[] => {
    const at = page.text.lastIndexOf(m.better);
    if (at < 0) return [];
    const place = { page: page.id, range: [at, at + m.better.length] as [number, number] };
    return [
      { ...now, on: `pattern:${m.point}`, place, kind: 'judgment', by: 'model', says: 'slip' },
    ];
  });
  return page.care || notes.length === 0 ? book : add(book, notes);
}

export const standsBy = (book: Book, page: Page, l: Look, now: When): Book =>
  add(book, [{ ...now, ...about(page, l), kind: 'judgment', by: 'learner', says: 'stands' }]);

export const met = (
  book: Book,
  where: Pick<Note, 'on' | 'place'>,
  how: Pick<Encounter, 'as' | 'help' | 'right'>,
  now: When,
): Book => add(book, [{ ...now, on: where.on, place: where.place, kind: 'encounter', ...how }]);

export const metIn = (
  book: Book,
  page: Page,
  l: Look,
  how: Pick<Encounter, 'as' | 'help' | 'right'>,
  now: When,
): Book => met(book, about(page, l), how, now);

/** A weak point as it stands today. Worked out from the notes; nothing of it is stored. */
export interface Standing {
  key: string;
  point: PointId;
  /** the last place it was seen in */
  on: Note['on'];
  place: Note['place'];
  /** in how many places */
  seen: number;
  met: number;
  /** days running that it was right without help */
  sure: number;
  lastDay: string;
  /** the day from which it's offered again. Nothing is owed: it waits */
  from: string;
  next: Form;
}

export function dayAfter(day: string, days: number): string {
  const [y = 1970, m = 1, d = 1] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

const pointOf = (n: Note): PointId => n.on.slice('pattern:'.length) as PointId;

const keyOf = (n: Note): string =>
  named(pointOf(n)).each ? `${n.on}@${n.place.page}:${n.place.range[0]}` : n.on;

export function standings(book: Book): Standing[] {
  const all = new Map<string, Standing & { places: Set<string> }>();
  for (const n of book.notes) {
    const key = keyOf(n);
    const place = `${n.place.page}:${n.place.range[0]}`;
    const s = all.get(key);
    if (n.kind === 'judgment' && n.says === 'stands') {
      s?.places.delete(place);
      if (s?.places.size === 0) all.delete(key);
      continue;
    }
    if (n.kind === 'judgment') {
      const places = s?.places ?? new Set<string>();
      places.add(place);
      const base = { key, point: pointOf(n), on: n.on, place: n.place, seen: 0, met: s?.met ?? 0 };
      all.set(key, { ...base, sure: 0, lastDay: n.day, from: '', next: 'gap', places });
      continue;
    }
    if (!s) continue;
    s.met += 1;
    // mending it a minute after it was found shows nothing yet; what counts is another day
    if (n.right === false) s.sure = Math.max(0, s.sure - 1);
    else if (n.right && n.help === 'none' && n.day > s.lastDay) s.sure += 1;
    s.lastDay = n.day;
  }
  return [...all.values()].map(({ places, ...s }) => ({
    ...s,
    seen: places.size,
    from: dayAfter(s.lastDay, WAIT[Math.min(s.sure, WAIT.length - 1)] ?? 1),
    next: LADDER[s.sure % LADDER.length] ?? 'gap',
  }));
}

/** What to offer today: the least sure first, then what was seen most often. */
export const waiting = (book: Book, day: string): Standing[] =>
  standings(book)
    .filter((s) => s.from <= day)
    .sort((a, b) => a.sure - b.sure || b.seen - a.seen || a.lastDay.localeCompare(b.lastDay));

/** One small exercise. */
export interface Drill {
  as: Form;
  /** what stands on the page: a line with a hole, a line with a slip in it, or nothing */
  line: string;
  /** what's asked for, in English */
  en: string;
  answer: string;
  /** other answers that are right as well */
  others: string[];
  why: string;
  /** made from the learner's own page, without asking anybody */
  mine: boolean;
}

export const HOLE = '＿';

/** The learner's own line with a hole where the slip was. It needs nobody, so it's there at once. */
export function ownDrill(book: Book, s: Standing): Drill | null {
  const page = book.pages.find((p) => p.id === s.place.page);
  const l = page?.looks.find((x) => x.at === s.place.range[0]);
  if (!page || !l) return null;
  const line = sentenceAt(page, l.at, `${HOLE}`);
  const full = sentenceAt(page, l.at);
  const middle = changed(l.quote, l.better);
  const base = { en: '', others: [], why: l.why, mine: true };
  if (middle !== '' && line !== full) return { ...base, as: 'gap', line, answer: middle };
  return { ...base, as: 'mend', line: sentenceAt(page, l.at, null), answer: full };
}
