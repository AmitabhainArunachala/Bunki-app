import { build, type Closing, type Draft } from './ask';
import { ownOn, standing, wants } from './came';
import type { PointId } from './points';
import { dayAfter } from './record';
import { askedOn, cleared, holds, mark, mended, numberOf, readAs, signed } from './session';
import { sameWords } from './tree';
import type {
  Ahead,
  Book,
  Branch,
  Depth,
  From,
  Less,
  Level,
  Page,
  Span,
  Taken,
  Told,
} from './types';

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
  /** the pages out of which its words, its gaps and its cue are put together */
  from: From[];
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
    from: From[];
  }
  const all: Used[] = [];
  for (const page of book.pages) {
    if (page.day >= day || !cleared(page)) continue;
    for (const { text, half } of ownOn(book, page))
      for (const u of all) {
        const words = bare(u.piece.ja);
        if (words.length > 3 && text.includes(words))
          u.alone.set(page.day, Math.max(half === 'alone' ? 2 : 1, u.alone.get(page.day) ?? 0));
      }
    for (const { piece } of standing(page)) {
      let u = all.find((x) => sameWords(x.piece, piece));
      if (!u) {
        u = { piece, open: null, cue: null, days: new Set(), alone: new Map(), last: '', from: [] };
        all.push(u);
      }
      u.last = page.day;
      const { open, cue } = u;
      if (piece.ja === u.piece.ja) u.open ??= piece.open;
      u.cue ??= piece.cue;
      if (u.piece === piece || u.open !== open || u.cue !== cue) u.from.push(readAs(page));
      if (piece.less > 0 && (piece.way === 'along' || piece.way === 'own')) u.days.add(page.day);
      if (piece.way === 'own') u.alone.set(page.day, 1);
    }
  }
  return all.map(({ piece: { ja, parts, en, level }, open, cue, days, alone, last, from }) => {
    const known = [...alone.values()].reduce((a, b) => a + b, 0) > 1;
    // an empty line has to say what it's for: without a cue the English stays
    const step = Math.min(cue === null ? 2 : 3, 1 + days.size) as Less;
    // without anything to leave open the first step is skipped; not known yet, it comes back whole
    const less = known || open === null ? 0 : step === 1 && open.length === 0 ? 2 : step;
    return { ja, parts, en, level, open, cue, less, known, last, from };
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
export const comeAgain = (all: Phrase[], page: Page): Phrase[] =>
  all
    .filter((p) => !p.known && !page.text.includes(p.ja))
    .sort((a, b) => a.last.localeCompare(b.last))
    .slice(0, 8);

/** The depth of the middle column: what the last pages show, and at first a little below that. */
export function middle(book: Book): 2 | 3 | 4 {
  const shown = book.pages.flatMap((p) => (cleared(p) ? (p.shows ?? []) : [])).slice(-5);
  const mid = shown.sort((a, b) => a - b)[Math.floor(shown.length / 2)] ?? 2;
  return Math.min(4, Math.max(2, mid)) as 2 | 3 | 4;
}

/**
 * The question a page leaves for the next one, if it may be quoted. Where it isn't known out of
 * which pages it was made, it may have been any up to that day, and on that day.
 */
export function aheadOf(book: Book, page: Page | undefined): (Ahead & Told) | null {
  if (!page?.ahead) return null;
  const at = book.pages.findIndex((p) => p.id === page.id);
  const any = book.pages.filter((p, i) => i !== at && (i < at || p.day <= page.day));
  const from = [readAs(page), ...(page.ahead.from ?? any.map(readAs))];
  return holds(book, from) ? { ...page.ahead, from } : null;
}
/** The question that stands over this page. Over a marked one there's none. */
export const aheadFor = (book: Book, page: Page): (Ahead & Told) | null =>
  page.care ? null : aheadOf(book, book.pages[book.pages.findIndex((p) => p.id === page.id) - 1]);

/** As many as are sent, and as come back. */
const someOwn = (book: Book, page: Page) => ownOn(book, page).slice(0, 12);
const unsaid = (p: Taken): boolean => p.open === null || p.cue === null;

/** Words that stand on this very page, whether it may be quoted or not. */
export const here = (page: Pick<Page, 'id' | 'text'>, ja: string): Told => ({
  ja,
  from: [{ page: page.id, seal: numberOf(page.text) }],
});

/** What is asked at the end of a page. */
export function ending(book: Book, page: Page): Draft<'close'> {
  // this is the reading itself, so for it the page's own words count as read
  const pages = book.pages.map((p) => (p.id === page.id ? signed(p) : p));
  const read = { ...book, pages };
  const put = pages
    .filter(cleared)
    .flatMap((p) => standing(p).map(({ piece }) => ({ piece, from: [readAs(p)] })))
    .filter(({ piece }) => unsaid(piece))
    .map(({ piece: { ja }, from }): [string, Told] => [ja, { ja, from }]);
  const before = aheadFor(book, page);
  const joint = wants(read);
  return {
    ...{ kind: 'close', on: page.id, page: here(page, mended(page)) },
    fits: comeAgain(phrases(read, dayAfter(page.day, 1)), { ...page, text: '' }),
    open: [...new Map(put).values()].slice(-12),
    own: someOwn(book, page).map((n) => here(page, n.text)),
    asked: [...(before ? [before] : []), ...askedOn(book, page)].slice(-6),
    wants: joint === null ? null : { ja: joint, from: [] },
  };
}

/** The same as it would go out now. */
export const closing = (book: Book, page: Page): Closing => build(book, ending(book, page)).ask;

export interface Closed {
  ahead: Ahead | null;
  open: Map<string, Pick<Phrase, 'cue'> & { open: Span[]; points: PointId[] }>;
  /** the points in each of the writer's own sentences, in their order */
  uses: PointId[][];
  shows: Depth | null;
  /** null where the answer doesn't say, or isn't whole */
  care: boolean | null;
}

/** The answer goes to the page it was asked about, which may lie under a newer one by now. */
export function closed(book: Book, id: string, c: Closed): Book {
  const pages = book.pages.map((p) => {
    const pieces = p.pieces.map((x) => (unsaid(x) ? { ...x, ...c.open.get(x.ja) } : x));
    if (p.id !== id) return { ...p, pieces };
    const uses = someOwn(book, p).map(({ at }, i) => ({ at, points: c.uses[i] ?? [] }));
    const next = { ...p, pieces, uses, shows: c.shows, ahead: c.ahead };
    // what was sent is the mended page: only where that is the page itself were its words read
    return c.care === false && mended(p) === p.text ? signed(next) : next;
  });
  const next = { ...book, pages };
  // the mark stays with the page, wherever the writer is by now, and whatever a later answer says
  const marked = c.care || book.pages.some((p) => p.id === id && p.care);
  return marked ? mark(next, new Set([id]), book.pages) : next;
}
