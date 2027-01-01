import { accept, build, type Ask, type Draft } from '../ask';
import type { When } from '../record';
import * as s from '../session';
import { alike, counted, KEY, lay, layAside, parse, take, type Shelf } from '../store';
import type { Book, From, Page } from '../types';
import type { Lead } from '../wall';
import type { Going } from './drill';
import { el } from './dom';
import { follow, helper, say, send } from './line';

/** What lies on the desk right now. Only the book is kept; the rest is gone when the page closes. */
interface Desk {
  book: Book;
  /** Exact last read or write. An older app may change words without changing the count. */
  seen: string | null;
  /** pages from another copy of the book that should be laid aside and found no room */
  owed: Page[];
  page: Page;
  /** an older page being read again, or null for the one that lies open */
  reading: Page | null;
  chosen: number | null;
  busy: 'lead' | 'look' | null;
  silent: boolean;
  lead: (Lead & { from: From[] }) | null;
  drill: Going | null;
  /** the point offered today has been done or put off */
  offered: boolean;
  /** tomorrow's question is on its way */
  coming: boolean;
}

export const desk = {
  seen: null,
  owed: [],
  reading: null,
  chosen: null,
  busy: null,
  silent: false,
  lead: null,
  drill: null,
  offered: false,
  coming: false,
} as unknown as Desk;

/**
 * Led only where somebody answers, and never on a marked page, since each step would send it. The
 * wish itself stays in the book for a place where that works.
 */
export const isLed = (): boolean => desk.book.led && helper.here && !desk.page.care;

/** The gate for what was taken from other pages a while ago and is shown now. */
export const mayQuote = (from: readonly From[]): boolean => s.holds(desk.book, from);

export const pageOf = (id: string): Page | undefined => desk.book.pages.find((p) => p.id === id);

/**
 * The one way to the tutor. What goes out is put together here and at this moment (`build`), and
 * `from` says which other pages are in it. Null when nothing is left to ask, or nobody is there. An
 * answer that is heard while it comes in ends with '' when it was whole.
 */
export function tell<K extends Ask['kind']>(
  draft: Draft<K>,
  live?: { signal: AbortSignal; hear: (soFar: string) => void },
): { ask: Extract<Ask, { kind: K }>; from: From[]; raw: Promise<string | null> } | null {
  const { ask, from } = build(desk.book, draft);
  const body = accept(ask);
  if (body === null || !helper.here) return null;
  const raw = live
    ? follow(body, live.signal, live.hear).then((whole) => (whole ? '' : null))
    : say(body);
  return { ask, from, raw };
}

export const shelf: Shelf = {
  get: (k) => localStorage.getItem(k),
  set: (k, v) => localStorage.setItem(k, v),
};

export const saved = el('p', { className: 'saved', attr: { role: 'status' } });

/** Only on the trial page: how many days it has been moved on, to see how things come back. */
export const trial = document.documentElement.dataset['trial'] !== undefined;
const AHEAD = 'bunki.journal.trial.ahead';
export const ahead = (): number => (trial ? Number(shelf.get(AHEAD) ?? 0) : 0);
export const moveOn = (): void => shelf.set(AHEAD, String(ahead() + 1));

export const clock = (): Date => new Date(Date.now() + ahead() * 86_400_000);
export const now = (): When => ({ at: clock().getTime(), day: s.dayOf(clock()) });

let sending = 0;

/** Keep the starting point of unsaved edits across retries when the browser is full. */
let unsaved: Book | null = null;

/** The book that another window has saved, or a backup put back, since. Every save and send asks. */
export function newer(): Book | null {
  try {
    const raw = shelf.get(KEY);
    return raw !== desk.seen ? parse(raw, desk.book.count ?? 0) : null;
  } catch {
    return null; // a browser that can't be asked doesn't stop anybody from saving
  }
}

/**
 * Kept at once in this browser, and a moment later as a file on this computer. If another window has
 * saved a newer book, this one is joined into it as at opening, or stays here if there's no room.
 */
export function keep(next: Book): void {
  const there = newer();
  const on = next.pages.find((p) => p.id === desk.page.id);
  let owed: Page[] = [];
  unsaved ??= desk.book;
  desk.book = counted(desk.book, next, there?.count);
  try {
    const both =
      there && take(shelf, desk.book, Date.now(), owed, { screen: unsaved, stored: desk.seen });
    if (owed.length > 0) throw new Error('no room for the page that gives way');
    const book = both ? counted(there, both) : desk.book;
    desk.seen = lay(shelf, book);
    desk.book = book;
    unsaved = null;
    saved.textContent = '残しました · kept on this device';
    // the other window's words may lie on the desk now, and the rest of this very press go over them
    const came = book.pages.filter((p) => p.id === on?.id && p.text !== on.text);
    owed = desk.owed = layAside(shelf, [...desk.owed, ...came]);
  } catch {
    saved.textContent =
      '残せませんでした · the browser is full; copy your page before you close it';
  }
  // what lies on the desk is always the page as it stands in the book
  const fresh = (x: Page): Page => pageOf(x.id) ?? x;
  desk.page = fresh(desk.page);
  desk.reading = desk.reading && fresh(desk.reading);
  if (on && !alike(on, desk.page)) draw();
  window.clearTimeout(sending);
  // what found no room in this browser still stands in the file
  if (owed.length === 0) sending = window.setTimeout(() => newer() ?? void send(desk.book), 1200);
}

/** Whether all that lies on the desk lies in this browser too. */
export const isKept = (): boolean => unsaved === null;

/** The page is left. What another window has saved since isn't written over. */
export function leave(): void {
  if (!isKept()) return keep(desk.book);
  const there = newer();
  if (there) {
    // A legacy writer or an imported backup didn't set aside our version for us.
    if ((there.count ?? 0) <= (desk.book.count ?? 0))
      desk.owed.push(...layAside(shelf, desk.book.pages, there));
    return;
  }
  desk.seen = lay(shelf, desk.book);
}

export function keepPage(page: Page): void {
  desk.page = page;
  keep(s.put(desk.book, page));
}

let paint = (): void => undefined;
export const painted = (f: () => void): void => {
  paint = f;
};
export const draw = (): void => paint();
