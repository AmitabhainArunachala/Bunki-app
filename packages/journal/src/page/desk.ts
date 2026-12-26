import type { When } from '../record';
import * as s from '../session';
import { lay, type Shelf } from '../store';
import type { Book, Page } from '../types';
import type { Lead } from '../wall';
import type { Going } from './drill';
import { el } from './dom';
import { helper, send } from './line';

/** What lies on the desk right now. Only the book is kept; the rest is gone when the page closes. */
interface Desk {
  book: Book;
  page: Page;
  /** an older page being read again, or null for the one that lies open */
  reading: Page | null;
  chosen: number | null;
  busy: 'lead' | 'look' | null;
  silent: boolean;
  lead: Lead | null;
  drill: Going | null;
  /** the point offered today has been done or put off */
  offered: boolean;
  /** tomorrow's question is on its way */
  coming: boolean;
}

export const desk = {
  reading: null,
  chosen: null,
  busy: null,
  silent: false,
  lead: null,
  drill: null,
  offered: false,
  coming: false,
} as unknown as Desk;

/** Led only where somebody answers. The wish itself stays in the book for a place where that works. */
export const isLed = (): boolean => desk.book.led && helper.here;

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

/** Kept at once in this browser, and a moment later as a file on this computer. */
export function keep(book: Book): void {
  desk.book = book;
  try {
    lay(shelf, book);
    saved.textContent = '残しました · kept on this device';
  } catch {
    saved.textContent =
      '残せませんでした · the browser is full; copy your page before you close it';
  }
  window.clearTimeout(sending);
  sending = window.setTimeout(() => void send(desk.book), 1200);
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
