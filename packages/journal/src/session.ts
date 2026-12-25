import type { Book, Habit, Look, Page, Reply, Slip } from './types';

/** How many things are looked at together. The rest is there for whoever wants it. */
export const TOGETHER = 3;
export const STATIONS = 14;

export const emptyBook = (): Book => ({ v: 1, habit: null, pages: [] });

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
    tomorrow: null,
  };
  return { book: { ...book, pages: [...book.pages, page] }, page };
}

export function put(book: Book, page: Page): Book {
  return { ...book, pages: book.pages.map((p) => (p.id === page.id ? page : p)) };
}

export const settle = (book: Book, habit: Habit): Book => ({ ...book, habit });

/** The line that the last finished page left for today. */
export function fromLastTime(book: Book, page: Page): string | null {
  const before = book.pages.filter((p) => p.id !== page.id && p.tomorrow !== null);
  return before[before.length - 1]?.tomorrow ?? null;
}

const look = (page: Page, s: Slip): Look => ({
  ...s,
  at: page.text.indexOf(s.quote),
  tries: [],
  shown: false,
  also: null,
});

/** The answer has come. It belongs to the page as it was sent: if the page has changed since, it's void. */
export function receive(page: Page, sent: string, reply: Reply): Page | null {
  if (page.step !== 'writing' || page.text !== sent) return null;
  const looks = reply.slips.map((s) => look(page, s));
  return {
    ...page,
    step: 'looking',
    looks: looks.slice(0, TOGETHER),
    more: looks.slice(TOGETHER),
    missing: reply.missing.map((m) => ({ ...m, kept: true })),
    care: reply.care,
  };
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

export function more(page: Page): Page {
  return {
    ...page,
    looks: [...page.looks, ...page.more.slice(0, TOGETHER)],
    more: page.more.slice(TOGETHER),
  };
}

/** The page with what was looked at put right. The page as written stays beside it. */
export function mended(page: Page): string {
  let out = page.text;
  for (const l of [...page.looks].sort((a, b) => b.at - a.at))
    out = out.slice(0, l.at) + l.better + out.slice(l.at + l.quote.length);
  return out;
}

export function sentences(text: string): string[] {
  return (text.match(/[^。！？!?\n]+[。！？!?]?/gu) ?? []).map((s) => s.trim()).filter(Boolean);
}

/** Tomorrow begins with one line of today: the one with the first thing mended, or the last one written. */
export function lineForTomorrow(page: Page): string | null {
  if (page.care) return null;
  const all = sentences(mended(page));
  const first = page.looks[0];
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
