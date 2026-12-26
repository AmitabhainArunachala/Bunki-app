import { ownOn, standing, wants } from './came';
import type { PointId } from './points';
import { dayAfter } from './record';
import { sameWords } from './tree';
import type { Ahead, Book, Branch, Depth, Less, Level, Page, Span, Taken } from './types';

/**
 * The grey fades. A piece out of the tree that was used on an earlier day comes back with less of
 * itself each time it's written out by hand: first its particles and joining words are left open,
 * then all but the English, then everything. Written then, it's the writer's own and doesn't come
 * back. Pressing it whole is always possible, and changes nothing. All of it is worked out from the
 * pages; nothing is counted up anywhere.
 */
export interface Phrase extends Branch {
  level: Level;
  open: Span[] | null;
  cue: string | null;
  less: Less;
  known: boolean;
  /** the last day it was used on */
  last: string;
}

const bare = (ja: string): string => ja.replace(/[、。！？]+$/u, '');

/** The pieces used before `day`, as they come back on it. */
export function phrases(book: Book, day: string): Phrase[] {
  interface Used {
    piece: Taken;
    open: Span[] | null;
    cue: string | null;
    /** the days on which it was written out by hand although some of it was missing */
    days: Set<string>;
    /** written alone: once in the half without help, or on two days in the other one */
    alone: Map<string, number>;
    last: string;
  }
  const all: Used[] = [];
  for (const page of book.pages) {
    if (page.day >= day) continue;
    for (const { text, half } of ownOn(book, page))
      for (const u of all) {
        const words = bare(u.piece.ja);
        if (words.length > 3 && text.includes(words))
          u.alone.set(page.day, Math.max(half === 'alone' ? 2 : 1, u.alone.get(page.day) ?? 0));
      }
    for (const { piece } of standing(page)) {
      let u = all.find((x) => sameWords(x.piece, piece));
      if (!u) {
        u = { piece, open: null, cue: null, days: new Set(), alone: new Map(), last: '' };
        all.push(u);
      }
      u.last = page.day;
      if (piece.ja === u.piece.ja) u.open ??= piece.open;
      u.cue ??= piece.cue;
      if (piece.less > 0 && (piece.way === 'along' || piece.way === 'own')) u.days.add(page.day);
      if (piece.way === 'own') u.alone.set(page.day, 1);
    }
  }
  return all.map(({ piece: { ja, parts, en, level }, open, cue, days, alone, last }) => {
    const known = [...alone.values()].reduce((a, b) => a + b, 0) > 1;
    // an empty line has to say what it's for: without a cue the English stays
    const step = Math.min(cue === null ? 2 : 3, 1 + days.size) as Less;
    // without anything to leave open the first step is skipped; not known yet, it comes back whole
    const less = known || open === null ? 0 : step === 1 && open.length === 0 ? 2 : step;
    return { ja, parts, en, level, open, cue, less, known, last };
  });
}

/** The words with a line for every letter that's left to the writer. */
export const veil = (ja: string, open: Span[]): string =>
  [...ja].map((c, i) => (open.some(([a, b]) => i >= a && i < b) ? '＿' : c)).join('');

/**
 * What of a piece stands in grey behind what has been typed of it. `left` is what's still to come,
 * and it can begin in the middle of a reading.
 */
export function grey(p: { ja: string; open: Span[] | null; less: Less }, left: string): string {
  if (p.less === 0) return left;
  if (p.less > 1) return '';
  let same = 0;
  while (same < left.length && left.at(-1 - same) === p.ja.at(-1 - same)) same += 1;
  const end = veil(p.ja, p.open ?? []).slice(p.ja.length - same);
  return left.slice(0, left.length - same) + end;
}

/** Pieces that may be offered again on this page, the longest unseen first. */
export const comeAgain = (all: Phrase[], page: Page): string[] =>
  all
    .filter((p) => !p.known && !page.text.includes(p.ja))
    .sort((a, b) => a.last.localeCompare(b.last))
    .slice(0, 8)
    .map((p) => p.ja);

/** The depth of the middle column: what the last pages show, and at first a little below that. */
export function middle(book: Book): 2 | 3 | 4 {
  const shown = book.pages.flatMap((p) => p.shows ?? []).slice(-5);
  const mid = shown.sort((a, b) => a - b)[Math.floor(shown.length / 2)] ?? 2;
  return Math.min(4, Math.max(2, mid)) as 2 | 3 | 4;
}

/** The question the last page left for this one. */
export function aheadFor(book: Book, page: Page): Ahead | null {
  const i = book.pages.findIndex((p) => p.id === page.id);
  return book.pages[i - 1]?.ahead ?? null;
}

/** What the end of a page wants to know. */
export interface Closing {
  /** pieces of earlier days with which tomorrow's answer might begin */
  fits: string[];
  /** pieces whose gaps, points or cue nobody has named yet */
  open: string[];
  /** the sentences written without help */
  own: string[];
  asked: string[];
  /** what tomorrow's question may ask for without saying so */
  wants: string | null;
}

/** As many as are sent, and as come back. */
const someOwn = (book: Book, page: Page) => ownOn(book, page).slice(0, 12);
const unsaid = (p: Taken): boolean => p.open === null || p.cue === null;

export function closing(book: Book, page: Page): Closing {
  const tomorrow = phrases(book, dayAfter(page.day, 1));
  const put = book.pages.flatMap((p) => p.pieces).filter(unsaid);
  return {
    fits: comeAgain(tomorrow, { ...page, text: '' }),
    open: [...new Set(put.map((p) => p.ja))].slice(-12),
    own: someOwn(book, page).map((n) => n.text),
    asked: [aheadFor(book, page)?.ja ?? '', ...page.asked].filter(Boolean).slice(-6),
    wants: wants(book),
  };
}

export interface Closed {
  ahead: Ahead | null;
  open: Map<string, Pick<Phrase, 'cue'> & { open: Span[]; points: PointId[] }>;
  /** the points in each of the writer's own sentences, in their order */
  uses: PointId[][];
  shows: Depth | null;
  care: boolean;
}

/** The answer goes to the page it was asked about, which may lie under a newer one by now. */
export const closed = (book: Book, id: string, c: Closed): Book => ({
  ...book,
  pages: book.pages.map((p) => {
    const pieces = p.pieces.map((x) => (unsaid(x) ? { ...x, ...c.open.get(x.ja) } : x));
    if (p.id !== id) return { ...p, pieces };
    const uses = someOwn(book, p).map(({ at }, i) => ({ at, points: c.uses[i] ?? [] }));
    return { ...p, pieces, uses, ahead: c.ahead, shows: c.shows };
  }),
});
