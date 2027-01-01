import { isPoint, type PointId } from './points';
import { wrote, type When } from './record';
import { cleared, sentences } from './session';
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

/** The half is left, or the page is closed: what is new since then belongs to it. */
export function leaveHalf(page: Page, half: Half): Page {
  const halves = sentences(page.text).map((text): Page['halves'][number] => {
    const same = page.halves.find((h) => h.text === text);
    if (same) return same;
    // begun in one half and written on in another
    const begun = page.halves.find((h) => !ENDED.test(h.text) && text.startsWith(h.text));
    const before = begun
      ? (begun.alone ?? (begun.half === 'alone' ? [0, begun.text.length] : null))
      : null;
    const from = before?.[0] ?? begun?.text.length ?? 0;
    const alone: Span | null = half === 'alone' ? [from, text.length] : before;
    const all = alone?.[0] === 0 && alone[1] === text.length;
    return { text, half: all ? 'alone' : 'led', alone };
  });
  return { ...page, halves };
}

export type Came = Pick<Written, 'half' | 'way' | 'pieces' | 'own' | 'changed'> & {
  range: Span;
  text: string;
};

/** More than a particle between two pieces: a word in kanji or katakana, or three letters. */
const isWritten = (text: string): boolean =>
  /[\p{Script=Han}\p{Script=Katakana}]|\p{Script=Hiragana}{3}/u.test(text);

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
    const was = page.halves[i];
    const half = ways.length > 0 ? 'led' : (was?.half ?? 'led');
    const [a0, a1] = was?.alone ?? (was?.half === 'alone' ? [0, text.length] : [0, 0]);
    const own = (range: Span): Came['own'][number] => ({
      range,
      half: range[0] >= at + a0 && range[1] <= at + a1 ? 'alone' : 'led',
    });
    // of a sentence with a changed piece in it nobody can say which part is whose
    const rest =
      ways.length === 0 ? [own([at, end])] : changed.length > 0 ? [] : between(here, at, end);
    return { text, range: [at, end], half, way, pieces, own: rest, changed: changed.length };

    function between(all: Placed[], start: number, stop: number): Came['own'] {
      const edges = [start, ...all.flatMap((p) => [p.at, p.end]), stop];
      const gaps = edges.flatMap((x, k): Span[] => (k % 2 === 0 ? [[x, edges[k + 1]!]] : []));
      return gaps.filter(([x, z]) => isWritten(page.text.slice(x, z))).map(own);
    }
  });
}

export const noteWritten = (book: Book, page: Page, now: When): Book => {
  if (page.care) return book;
  const all = cameBy(page);
  return wrote(
    book,
    page,
    all.map(({ half, way, pieces, own, changed }) => ({ half, way, pieces, own, changed })),
    all.map((c) => c.range),
    now,
  );
};

/** The sentences of a closed page as they were noted, or none for a page of which nothing is known. */
export const notedOn = (book: Book, page: Page): (Written & { text: string })[] =>
  book.notes.flatMap((n) => {
    if (n.kind !== 'written' || n.place.page !== page.id) return [];
    const whole = n.way === 'own' && n.pieces.length === 0;
    const { own = whole ? [{ range: n.place.range, half: n.half }] : [], changed = 0 } =
      n as Partial<Written>;
    return [{ ...n, own, changed, text: page.text.slice(...n.place.range) }];
  });

/** What the writer wrote on a closed page without a piece, stretch by stretch. */
export const ownOn = (book: Book, page: Page): { at: number; text: string; half: Half }[] =>
  notedOn(book, page).flatMap((n) =>
    n.own.map(({ range, half }) => ({ at: range[0], text: page.text.slice(...range), half })),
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
  const pagesById = new Map(book.pages.map((p) => [p.id, p]));
  const writtenByPage = new Map<string, Written[]>();
  for (const n of book.notes) {
    if (n.kind !== 'written' || !pagesById.has(n.place.page)) continue;
    const whole = n.way === 'own' && n.pieces.length === 0;
    const { own = whole ? [{ range: n.place.range, half: n.half }] : [], changed = 0 } =
      n as Partial<Written>;
    const list = writtenByPage.get(n.place.page) ?? [];
    list.push({ ...n, own, changed });
    writtenByPage.set(n.place.page, list);
  }
  const aloneByPage = new Map<string, string[]>();
  for (const n of book.notes) {
    if (n.kind !== 'offer' || n.event !== 'alone') continue;
    const list = aloneByPage.get(n.pageId) ?? [];
    list.push(n.target);
    aloneByPage.set(n.pageId, list);
  }
  for (const page of book.pages) {
    if (!cleared(page)) continue;
    const noted = writtenByPage.get(page.id) ?? [];
    for (const { range, way } of noted.flatMap((n) => n.pieces)) {
      const piece = page.pieces.find((p) => p.put === page.text.slice(...range));
      if (!piece) continue;
      count(out.pieces, piece.ja, way);
      for (const id of piece.points ?? []) count(out.points, id, way);
      for (const j of JOINTS) if (piece.ja.includes(j)) count(out.joints, j, way);
    }
    for (const n of noted)
      for (const { range, half } of n.own) {
        const at = range[0];
        const text = page.text.slice(...range);
        const how = half === 'alone' ? 'alone' : 'own';
        for (const id of page.uses.find((u) => u.at === at)?.points ?? [])
          count(out.points, id, how);
        for (const j of JOINTS) if (text.includes(j)) count(out.joints, j, how);
      }
    const seenLines = new Set<string>();
    for (const l of page.ownLines ?? []) {
      if (seenLines.has(l.ja)) continue;
      seenLines.add(l.ja);
      const target = l.target;
      if (target.startsWith('joint:')) count(out.joints, target.slice('joint:'.length), 'alone');
      else if (target.startsWith('point:')) {
        const id = target.slice('point:'.length);
        if (isPoint(id)) count(out.points, id, 'alone');
      }
    }
    for (const target of aloneByPage.get(page.id) ?? []) {
      if ((page.ownLines ?? []).some((l) => l.target === target)) continue;
      if (target.startsWith('joint:')) count(out.joints, target.slice('joint:'.length), 'alone');
      else if (target.startsWith('point:')) {
        const id = target.slice('point:'.length);
        if (isPoint(id)) count(out.points, id, 'alone');
      }
    }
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
const ja = (n: number): string => NUMBERS[n - 1] ?? `${n}個`;
const en = (n: number): string => WORDS[n - 1] ?? String(n);

/**
 * One quiet line at the end of a page. It goes by the pieces and by what was written between them,
 * so that a mixed sentence says both. No total, and nothing to keep up.
 */
export function sayHow(
  all: Pick<Came, 'pieces' | 'own' | 'changed'>[],
): { ja: string; en: string } | null {
  let own = 0;
  let lent = 0;
  for (const c of all) {
    const alone = c.pieces.filter((p) => p.way === 'own').length;
    own += c.own.length + alone;
    lent += c.pieces.length - alone + c.changed;
  }
  if (lent + own === 0) return null;
  if (lent === 0)
    return own === 1
      ? { ja: '今日の一つは、自分で。', en: 'One today, and it’s your own.' }
      : { ja: `今日は${ja(own)}、ぜんぶ自分で。`, en: `${en(own)} today, all your own.` };
  if (own === 0) return { ja: `今日は${ja(lent)}借りました。`, en: `${en(lent)} borrowed today.` };
  return {
    ja: `今日は${ja(lent)}借りて、${ja(own)}は自分で。`,
    en: `${en(lent)} borrowed today, ${en(own).toLowerCase()} your own.`,
  };
}
