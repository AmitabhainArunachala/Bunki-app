import type { Book, From, Habit, Look, Page, Reply, Slip, Told, Verdict } from './types';
import { changed } from './wall';

/** How many things are looked at together. The rest is there for whoever wants it. */
export const TOGETHER = 3;
export const STATIONS = 14;

export const emptyBook = (): Book => ({
  v: 1,
  habit: null,
  pages: [],
  notes: [],
  led: true,
  level: 1,
});

/** The learner's own calendar day. A page written before four in the morning belongs to the evening. */
export function dayOf(now: Date): string {
  const d = new Date(now.getTime());
  d.setHours(d.getHours() - 4);
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

export const last = (book: Book): Page | null => book.pages[book.pages.length - 1] ?? null;

/** The page that lies open, or a new one. An unfinished page stays open, whatever day it is. */
export function open(book: Book, now: Date, id: string): { book: Book; page: Page } {
  const before = last(book);
  if (before && (before.step !== 'done' || before.text === '')) return { book, page: before };
  const page: Page = {
    id,
    day: dayOf(now),
    station: book.pages.length % STATIONS,
    begun: now.getTime(),
    step: 'writing',
    text: '',
    asked: [],
    looks: [],
    more: [],
    missing: [],
    care: false,
    mends: [],
    pieces: [],
    halves: [],
    uses: [],
    ahead: null,
    shows: null,
    tomorrow: null,
    ownLines: [],
  };
  return { book: { ...book, pages: [...book.pages, page] }, page };
}

export function put(book: Book, page: Page): Book {
  return { ...book, pages: book.pages.map((p) => (p.id === page.id ? page : p)) };
}

export const settle = (book: Book, habit: Habit): Book => ({ ...book, habit });

/** A number out of the words themselves: other words, another number. */
export function numberOf(words: string): number {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < words.length; i += 1) {
    a = Math.imul(a ^ words.charCodeAt(i), 2654435761);
    b = Math.imul(b ^ words.charCodeAt(i), 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 2 ** 32 * (b & 0x1fffff) + (a >>> 0);
}

/** Somebody has read the page as it stands here, and found no danger in it. */
export const signed = (p: Page): Page => ({ ...p, seal: numberOf(p.text) });

/**
 * The one gate: may this page be quoted now, anywhere but on the page itself? Only if it was read
 * with exactly these words and nothing was found.
 */
export const cleared = (p: Page): boolean =>
  !p.care && p.seal !== undefined && p.seal === numberOf(p.text);

export const readAs = (p: Page): From => ({ page: p.id, seal: p.seal });

/** The same gate for words that were taken a while ago: may all the pages they come from be quoted? */
export const holds = (book: Book, from: readonly From[]): boolean =>
  from.every((f) => book.pages.some((p) => p.id === f.page && p.seal === f.seal && cleared(p)));

/**
 * The questions on a page that may be shown and told, each with the other pages it comes from. One
 * that doesn't say on which page it was made isn't believed, and a marked page has none.
 */
export const askedOn = (book: Book, page: Page): Told[] =>
  (page.care ? [] : (page.asks ?? [])).flatMap(({ ja, from }) => {
    const others = from.filter((f) => f.page !== page.id);
    return others.length < from.length && holds(book, others) ? [{ ja, from: others }] : [];
  });

/**
 * These pages are marked, and nothing of them goes on. A question that one of them left, here or in
 * another copy of it, is asked nowhere any more; what was answered stays.
 */
export function mark(book: Book, ids: ReadonlySet<string>, copies = book.pages): Book {
  const left = new Set(copies.flatMap((p) => (ids.has(p.id) && p.ahead ? [p.ahead.ja] : [])));
  const pages = book.pages.map((p) => ({
    ...p,
    ...(ids.has(p.id) && { care: true, ahead: null, tomorrow: null }),
    asked: p.asked.filter((q) => !left.has(q)),
  }));
  return { ...book, pages };
}

/** The line that the last finished page left for today. A page that isn't cleared leaves none. */
export const fromLastTime = (book: Book, page: Page): string | null =>
  book.pages.filter((p) => p.id !== page.id && p.tomorrow !== null && cleared(p)).at(-1)
    ?.tomorrow ?? null;

const look = (page: Page, s: Slip): Look => ({
  ...s,
  at: page.text.indexOf(s.quote),
  tries: [],
  shown: false,
  also: null,
  again: null,
  stands: false,
});

/** The answer has come. It belongs to the page as it was sent: if the page has changed since, it's void. */
export function receive(page: Page, sent: string, reply: Reply): Page | null {
  if (page.step !== 'writing' || page.text !== sent) return null;
  // a mark stays, whatever a later reading says
  const care = page.care || reply.care === true;
  const looks = care ? [] : reply.slips.map((s) => look(page, s));
  return {
    ...(reply.care === false ? signed(page) : page),
    step: 'looking',
    looks: looks.slice(0, TOGETHER),
    more: looks.slice(TOGETHER),
    missing: care ? [] : reply.missing.map((m) => ({ ...m, kept: true })),
    care,
  };
}

/** The same for a page that is closed already. It stays closed, with all that was found on it before. */
export function receiveLate(page: Page, sent: string, reply: Reply): Page | null {
  const next = receive({ ...page, step: 'writing' }, sent, reply);
  const { looks, more, missing } = page;
  const before = looks.length + more.length + missing.length > 0;
  return next && finish(before ? { ...next, looks, more, missing } : next);
}

/** Same words, whatever the spaces, the width and the full stop at the end. */
export function same(a: string, b: string): boolean {
  const plain = (s: string): string =>
    s
      .normalize('NFKC')
      .replace(/\s+/gu, '')
      .replace(/[。.、,!?！？]+$/u, '');
  return plain(a) === plain(b);
}

export function change(page: Page, at: number, to: Partial<Look>): Page {
  const map = (l: Look): Look => (l.at === at ? { ...l, ...to } : l);
  return { ...page, looks: page.looks.map(map), more: page.more.map(map) };
}

export function attempt(page: Page, at: number, line: string): Page {
  const l = [...page.looks, ...page.more].find((x) => x.at === at);
  const words = line.trim();
  if (!l || words === '') return page;
  return change(page, at, { tries: [...l.tries, words], shown: true, also: null });
}

export const show = (page: Page, at: number): Page => change(page, at, { shown: true });

/** The learner meant it that way. The page keeps it, and nothing of it comes back. */
export const stand = (page: Page, at: number): Page =>
  change(page, at, { shown: true, stands: true });

/** The whole sentence once more, without looking. */
export function sayAgain(page: Page, at: number, line: string, also: Verdict | null = null): Page {
  const words = line.trim();
  return words === '' ? page : change(page, at, { again: { line: words, also } });
}

export function more(page: Page): Page {
  return {
    ...page,
    looks: [...page.looks, ...page.more.slice(0, TOGETHER)],
    more: page.more.slice(TOGETHER),
  };
}

export interface Piece {
  text: string;
  /** the writer's own, a stretch put right, or the Japanese for a word left in English */
  by: 'writer' | 'mended' | 'word';
}

const LATIN = /[\p{Script=Latin}\d]/u;

/** Where a word left in English stands by itself, with the spaces that belonged to it. */
function standing(text: string, word: string): { at: number; end: number }[] {
  const out: { at: number; end: number }[] = [];
  const latin = (i: number): boolean => LATIN.test(text[i] ?? '');
  for (let i = text.indexOf(word); i >= 0; i = text.indexOf(word, i + word.length)) {
    let [at, end] = [i, i + word.length];
    if (latin(at - 1) || latin(end)) continue;
    if (text[at - 1] === ' ' && !latin(at - 2)) at -= 1;
    if (text[end] === ' ' && !latin(end + 1)) end += 1;
    out.push({ at, end });
  }
  return out;
}

/** The page put right, piece by piece. The page as written stays beside it. A marked page stands as written. */
export function pieces(page: Page): Piece[] {
  if (page.care) return [{ text: page.text, by: 'writer' }];
  const cuts = page.looks
    .filter((l) => !l.stands)
    .map((l) => ({
      at: l.at,
      end: l.at + l.quote.length,
      text: l.better,
      by: 'mended' as Piece['by'],
    }));
  for (const m of page.missing)
    for (const s of standing(page.text, m.en))
      if (cuts.every((c) => s.end <= c.at || c.end <= s.at))
        cuts.push({ ...s, text: m.ja, by: 'word' });
  const out: Piece[] = [];
  let from = 0;
  for (const { at, end, text, by } of cuts.sort((a, b) => a.at - b.at)) {
    out.push({ text: page.text.slice(from, at), by: 'writer' }, { text, by });
    from = end;
  }
  out.push({ text: page.text.slice(from), by: 'writer' });
  return out.filter((p) => p.text !== '');
}

export const mended = (page: Page): string =>
  pieces(page)
    .map((p) => p.text)
    .join('');

export function sentences(text: string): string[] {
  return (text.match(/[^。！？!?\n]+[。！？!?]?/gu) ?? []).map((s) => s.trim()).filter(Boolean);
}

/**
 * The sentence around a slip: put right, or with a hole where the slip was, or (null) as written.
 */
export function sentenceAt(page: Page, at: number, hole?: string | null): string {
  const ends = /[。！？!?\n]/u;
  let from = at;
  while (from > 0 && !ends.test(page.text[from - 1] ?? '')) from -= 1;
  const own = page.looks.find((l) => l.at === at);
  let to = at + (own?.quote.length ?? 0);
  while (to < page.text.length && !ends.test(page.text[to - 1] ?? '')) to += 1;
  if (hole === null) return page.text.slice(from, to).trim();
  let out = '';
  let last = from;
  for (const l of [...page.looks].sort((a, b) => a.at - b.at)) {
    if (l.at < last || l.at >= to || l.stands) continue;
    const middle = changed(l.quote, l.better);
    const open = l.at === at && hole !== undefined && middle !== '';
    // the hole goes where the two begin to differ, so that a letter they share isn't taken for it
    let head = 0;
    while (head < l.quote.length && l.quote[head] === l.better[head]) head += 1;
    const put = open
      ? l.better.slice(0, head) + hole + l.better.slice(head + middle.length)
      : l.better;
    out += page.text.slice(last, l.at) + put;
    last = l.at + l.quote.length;
  }
  return (out + page.text.slice(last, to)).trim();
}

/** Tomorrow begins with one line of today: the one with the first thing mended, or the last one written. */
export function lineForTomorrow(page: Page): string | null {
  if (page.care) return null;
  const all = sentences(mended(page));
  const first = page.looks.find((l) => !l.stands);
  const hit = first ? all.find((s) => s.includes(first.better.replace(/[。！？!?]+$/u, ''))) : null;
  return hit ?? all[all.length - 1] ?? null;
}

export const finish = (page: Page): Page => ({
  ...page,
  step: 'done',
  tomorrow: lineForTomorrow(page),
});

export function keepWord(page: Page, en: string, kept: boolean): Page {
  return { ...page, missing: page.missing.map((m) => (m.en === en ? { ...m, kept } : m)) };
}
