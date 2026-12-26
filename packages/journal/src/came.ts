import type { PointId } from './points';
import { wrote, type When } from './record';
import { sentences } from './session';
import type { Book, Half, Page, Span, Taken, Way, Written } from './types';

/**
 * How everything on a page came there. The training wheels are counted as well: what was clicked,
 * taken with the arrow or typed along is told apart from what was written alone, and only that
 * shows that something is known.
 */
export interface Placed {
  at: number;
  end: number;
  piece: Taken;
}

/** The pieces that still stand on the page, each in its place. */
export function standing(page: Page): Placed[] {
  const out: Placed[] = [];
  let from = 0;
  for (const piece of page.pieces) {
    const at = page.text.indexOf(piece.put, from);
    if (at < 0) continue;
    from = at + piece.put.length;
    out.push({ at, end: from, piece });
  }
  return out;
}

const RANK: readonly Way[] = ['click', 'arrow', 'along', 'own'];
const ENDED = /[。！？!?]$/u;

/** A piece with a letter changed in it is still a borrowed one. */
const restOf = (text: string, piece: Taken): boolean => {
  const { put } = piece;
  for (let i = 0; i + 5 <= put.length; i += 1) if (text.includes(put.slice(i, i + 5))) return true;
  return false;
};

/** The half is left, or the page is closed: the sentences that are new since then belong to it. */
export function leaveHalf(page: Page, half: Half): Page {
  const was = (text: string): Half | undefined =>
    page.halves.find((h) => h.text === text)?.half ??
    // begun with the choices and finished alone is still a led sentence
    page.halves.find((h) => h.half === 'led' && !ENDED.test(h.text) && text.startsWith(h.text))
      ?.half;
  return {
    ...page,
    halves: sentences(page.text).map((text) => ({ text, half: was(text) ?? half })),
  };
}

export type Came = Pick<Written, 'half' | 'way' | 'pieces'> & { range: Span; text: string };

/** Each sentence with its half and how it came. The least that the writer did in it counts. */
export function cameBy(page: Page): Came[] {
  const on = standing(page);
  const gone = page.pieces.filter((p) => on.every((x) => x.piece !== p));
  let from = 0;
  return sentences(page.text).map((text, i) => {
    const at = page.text.indexOf(text, from);
    const end = (from = at + text.length);
    const here = on.filter((p) => p.at < end && p.end > at);
    const pieces = here.map(({ at: a, end: z, piece: { way, less } }) => ({
      range: [a, z] as Span,
      way,
      less,
    }));
    const changed = gone.filter((p) => restOf(text, p));
    const ways = [...pieces, ...changed].map((p) => p.way);
    const way = RANK.find((w) => ways.includes(w)) ?? 'own';
    const half = ways.length > 0 ? 'led' : (page.halves[i]?.half ?? 'led');
    return { text, range: [at, end], half, way, pieces };
  });
}

export const noteWritten = (book: Book, page: Page, now: When): Book => {
  const all = cameBy(page);
  return wrote(
    book,
    page,
    all.map(({ half, way, pieces }) => ({ half, way, pieces })),
    all.map((c) => c.range),
    now,
  );
};

/** The sentences of a closed page as they were noted, or none for a page of which nothing is known. */
export const notedOn = (book: Book, page: Page): (Written & { text: string })[] =>
  book.notes.flatMap((n) =>
    n.kind === 'written' && n.place.page === page.id
      ? [{ ...n, text: page.text.slice(...n.place.range) }]
      : [],
  );

/** How often in each way; `alone` is one's own in the half without help. */
export type Count = Record<Way | 'alone', number>;
export interface Tally {
  pieces: Map<string, Count>;
  points: Map<PointId, Count>;
  /** the words that join two thoughts, ので or けど */
  joints: Map<string, Count>;
}

const JOINTS = ['ので', 'のに', 'けど', 'たら', 'たり', 'ながら', 'ために', 'ように'] as const;

export function tally(book: Book): Tally {
  const out: Tally = { pieces: new Map(), points: new Map(), joints: new Map() };
  function count<K>(all: Map<K, Count>, key: K, how: keyof Count): void {
    const c = all.get(key) ?? { click: 0, arrow: 0, along: 0, own: 0, alone: 0 };
    c[how] += 1;
    all.set(key, c);
  }
  for (const page of book.pages)
    for (const n of notedOn(book, page)) {
      for (const { range, way } of n.pieces) {
        const piece = page.pieces.find((p) => p.put === page.text.slice(...range));
        if (!piece) continue;
        count(out.pieces, piece.ja, way);
        for (const id of piece.points ?? []) count(out.points, id, way);
        for (const j of JOINTS) if (piece.ja.includes(j)) count(out.joints, j, way);
      }
      if (n.way !== 'own' || n.pieces.length > 0) continue;
      const how = n.half === 'alone' ? 'alone' : 'own';
      const uses = page.uses.find((u) => u.at === n.place.range[0])?.points ?? [];
      for (const id of uses) count(out.points, id, how);
      for (const j of JOINTS) if (n.text.includes(j)) count(out.joints, j, how);
    }
  return out;
}

const borrowed = (c: Count): number => c.click + c.arrow + c.along;

/** What was borrowed often and never written alone: the quiet task of a later page. */
export function wants(book: Book): string | null {
  const open = [...tally(book).joints].filter(([, c]) => borrowed(c) > 1 && c.own + c.alone === 0);
  return open.sort(([, a], [, b]) => borrowed(b) - borrowed(a))[0]?.[0] ?? null;
}

const NUMBERS = ['一つ', '二つ', '三つ', '四つ', '五つ', '六つ', '七つ', '八つ', '九つ'];
const WORDS = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const ja = (n: number): string => NUMBERS[n - 1] ?? `${n}文`;
const en = (n: number): string => WORDS[n - 1] ?? String(n);

/** One quiet line at the end of a page. No total, and nothing to keep up. */
export function sayHow(all: Pick<Came, 'way'>[]): { ja: string; en: string } | null {
  const own = all.filter((c) => c.way === 'own').length;
  const lent = all.length - own;
  if (all.length === 0) return null;
  if (lent === 0)
    return own === 1
      ? { ja: '今日の一つは、自分で。', en: 'One sentence today, and it’s your own.' }
      : { ja: `今日は${ja(own)}、ぜんぶ自分で。`, en: `${en(own)} sentences today, all your own.` };
  if (own === 0)
    return {
      ja: `今日は${ja(lent)}借りました。`,
      en: `${en(lent)} borrowed today.`,
    };
  return {
    ja: `今日は${ja(lent)}借りて、${ja(own)}は自分で。`,
    en: `${en(lent)} borrowed today, ${en(own).toLowerCase()} your own.`,
  };
}
