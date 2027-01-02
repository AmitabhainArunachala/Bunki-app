import { protection, publicPages } from '../privacy';
import { accept, build, type Ask, type Draft } from '../ask';
import { exchange, type DraftPage } from '../drafts';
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
  /** Words still in an exercise field. Only an archived page gets this unfinished line. */
  line: (() => { ja: string; target: string } | null) | null;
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
  line: null,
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
  // A mark can arrive from a separate copy before its storage event.
  const safe = protectedBook(desk.book);
  if (!safe) return null;
  const { ask, from } = build(safe, draft);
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
  keys: () =>
    typeof localStorage.key === 'function'
      ? Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '')
      : undefined,
};

export const saved = el('p', { className: 'saved', attr: { role: 'status' } });
let localOnly = false;
let status = '';
const waiting =
  'この端末に残しました。次に書くときにもう一度コピーします。 · Saved here. We’ll try to copy it again on your next edit.';
const privacy =
  'プライバシーを守るため、一部の書きかけとそこから引用したページはこの端末だけに残します。 · To protect your privacy, some drafts and pages quoting them stay on this device.';

function report(message = status): void {
  status = message;
  const text = localOnly
    ? (message === noRoom || message === waiting ? message + ' · ' : '') + privacy
    : message;
  if (saved.textContent !== text) saved.textContent = text;
}

export function protectedBook(book: Book, backup = false): Book | null {
  try {
    const { marked, local } = protection(shelf, book);
    localOnly = local.size > 0;
    report();
    return backup ? publicPages(marked, local) : marked;
  } catch {
    return null;
  }
}

/** A restore can be smaller than the helper's file. Keep that file intact on exchange.
 * On the next edit carry its other days forward, then check the whole outgoing copy for
 * private pages. None of these additional days goes into the editor. */
function complete(book: Book, previous: Book | null): Book {
  if (!previous) return book;
  const present = new Set(book.pages.map((p) => p.id));
  const extra = previous.pages.filter((p) => !present.has(p.id));
  if (!extra.length) return book;
  const missing = new Set(extra.map((p) => p.id));
  const notes = previous.notes.filter((n) => missing.has(n.place.page));
  const changed = Object.fromEntries(extra.map((p) => [p.id, previous.changed?.[p.id] ?? 0]));
  return {
    ...book,
    pages: [...extra, ...book.pages],
    notes: [...notes, ...book.notes].sort((a, b) => a.at - b.at),
    changed: { ...book.changed, ...changed },
  };
}

/** Compare with the start of this run of edits, so a private keystroke never
 * cancels a pending public edit or causes unchanged pages to be sent again. */
let beforeSend: Book | null = null;
let helperBook: Book | null = null;
function sendLater(pending: Book, before: Book, exchange = false): void {
  beforeSend ??= before;
  window.clearTimeout(sending);
  sending = window.setTimeout(() => {
    if (pending !== desk.book || newer() !== null || desk.owed.length) return;
    const prior = beforeSend;
    beforeSend = null;
    const full = complete(pending, helperBook);
    if (exchange && pending !== full) return report(waiting);
    const safe = protectedBook(full, true);
    if (!safe) return report(waiting);
    if (!safe.pages.length) return;
    if (localOnly && prior) {
      const sent = new Set(safe.pages.map((p) => p.id));
      const visible = (book: Book) => ({
        pages: book.pages.filter((p) => sent.has(p.id)),
        notes: book.notes.filter((n) => sent.has(n.place.page)),
        led: book.led,
        level: book.level,
        habit: book.habit,
      });
      if (alike(visible(pending), visible(prior))) return;
    }
    void send(safe).then((ok) => {
      if (pending !== desk.book) return;
      if (ok) helperBook = safe;
      else if (helper.here && isKept()) report(waiting);
    });
  }, 1200);
}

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
let blockedBy: Book | null = null;
let restored: Book | null = null;
export const justRestored = (): boolean => desk.book === restored;
const noRoom = '残せませんでした · the browser is full; copy your page before you close it';

/** Only the backup importer fills this slot. Never put it in a book or send it to the helper. */
export const RESTORE = 'bunki.journal.trial.v1.restore';
let consumed = '';

export function listenForRestores(): void {
  try {
    const sign = shelf.get(RESTORE);
    consumed = sign ?? '';
    if (sign === null) shelf.set(RESTORE, '');
  } catch {
    // With no notice available a book still goes through the ordinary join.
  }
}

function notice(): string {
  const sign = shelf.get(RESTORE);
  return sign && sign !== consumed ? sign : '';
}

/** The restored pages have one new local edit, even for a file from before counts existed.
 * A writer still on the preceding book can reach that same count. The restore wins that tie.
 * Keep the clock in memory until a save, so the imported bytes themselves stay untouched. */
function imported(sign: string): { raw: string; book: Book } | undefined {
  if (!sign) return;
  try {
    const { id, raw, count, unchanged } = JSON.parse(sign) as {
      id: unknown;
      raw: unknown;
      count: number;
      unchanged?: Record<string, number>;
    };
    if (typeof id !== 'string' || typeof raw !== 'string') return;
    const previous = Number.isSafeInteger(count) && count >= 0 && count <= 1_000_000 ? count : 0;
    const book = parse(raw, previous);
    if (!book) return;
    const next = Math.max(previous, book.count ?? 0) + 1;
    const changed = Object.fromEntries(
      book.pages.map((page) => {
        const old = unchanged?.[page.id];
        const kept = old !== undefined && Number.isSafeInteger(old) && old >= 0 && old <= previous;
        return [page.id, kept ? Math.max(old, book.changed?.[page.id] ?? 0) : next];
      }),
    );
    return { raw, book: { ...book, count: next, changed } };
  } catch {
    // An incomplete notice gives no book priority.
    return;
  }
}

/** Opening can straddle an import while the helper is fetching its copy. */
export function opening(copy: Book | null): Book {
  helperBook = copy;
  const raw = shelf.get(KEY);
  const sign = notice();
  const backup = imported(sign);
  desk.seen = raw;
  // On a later visit use the clock only if these are still the imported bytes.
  // The helper participates in the normal join again.
  const earlier = !backup && imported(consumed);
  const base = earlier && earlier.raw === raw ? { ...earlier, existing: true } : undefined;
  const book = take(shelf, copy, Date.now(), desk.owed, backup ?? base);
  if (backup) {
    consumed = sign;
    if (backup.raw !== raw && !desk.owed.length && shelf.get(KEY) === raw)
      desk.seen = lay(shelf, book);
    restored = book;
  }
  return book;
}

/** Read the live shelf. Event payloads can be several writes behind. */
export function receiveBook(draft: Page | null, pending = desk.book): void {
  const raw = shelf.get(KEY);
  const sign = notice();
  // The book write can be observed between the reservation and its confirmation.
  if (sign.startsWith('?') || (raw === desk.seen && !sign)) return;
  const there = parse(raw, desk.book.count ?? 0);
  if (!there) return;
  const backup = imported(sign);
  window.clearTimeout(sending);
  beforeSend = null;
  const copy = draft ? s.put(pending, draft) : pending;
  const owed: Page[] = [];
  const prior = restored && desk.seen !== null ? { raw: desk.seen, book: restored } : undefined;
  const book = take(shelf, backup ? copy : desk.book, Date.now(), owed, backup ?? prior);
  if (!backup && copy !== desk.book) owed.push(...layAside(shelf, copy.pages, book, copy));
  if (shelf.get(KEY) !== raw || notice() !== sign) return;
  try {
    if (owed.length) throw new Error('no room for draft');
    // An ordinary save may have displaced a later page. Repair the shelf only after
    // the losing words are safe, without advancing the clock for a notification.
    desk.seen = backup?.raw === raw || alike(there, book) ? raw : lay(shelf, book);
  } catch {
    unsaved ??= desk.book;
    desk.book = pending;
    report(noRoom);
    return;
  }
  if (sign) consumed = sign;
  desk.book = book;
  restored = backup || prior ? book : null;
  blockedBy = unsaved = null;
  report('');
  showRestored();
}

export const afterImport = (): boolean => justRestored() || !!notice();

/** The book that another window has saved, or a backup put back, since. Every save and send asks. */
export function newer(): Book | null | undefined {
  try {
    const raw = shelf.get(KEY);
    const sign = notice();
    if (sign.startsWith('?')) return undefined;
    return raw !== desk.seen || sign ? parse(raw, desk.book.count ?? 0) : null;
  } catch {
    return undefined; // an unreadable shelf is no permission to replace it
  }
}

/**
 * Kept at once in this browser, and a moment later as a file on this computer. If another window has
 * saved a newer book, this one is joined into it as at opening, or stays here if there's no room.
 */
export function keep(next: Book): void {
  const there = newer();
  const on = next.pages.find((p) => p.id === desk.page.id);
  if (there && ((unsaved && !alike(there, blockedBy)) || afterImport()))
    return receiveBook(null, next);
  const editOnly = !there && !desk.owed.length;
  let owed: Page[] = [];
  unsaved ??= desk.book;
  const before = unsaved;
  desk.book = counted(desk.book, next, there?.count);
  try {
    if (there === undefined) throw new Error('cannot read the current book');
    const both =
      there && take(shelf, desk.book, Date.now(), owed, { screen: unsaved, stored: desk.seen });
    if (owed.length > 0) throw new Error('no room for the page that gives way');
    const book = both ? counted(there, both) : desk.book;
    desk.seen = lay(shelf, book);
    desk.book = book;
    restored = null;
    blockedBy = unsaved = null;
    report('残しました · kept on this device');
    // the other window's words may lie on the desk now, and the rest of this very press go over them
    const came = book.pages.filter((p) => p.id === on?.id && p.text !== on.text);
    owed = desk.owed = layAside(shelf, [...desk.owed, ...came]);
  } catch {
    blockedBy = there ?? null;
    report(noRoom);
  }
  // what lies on the desk is always the page as it stands in the book
  const fresh = (x: Page): Page => pageOf(x.id) ?? x;
  desk.page = fresh(desk.page);
  desk.reading = desk.reading && fresh(desk.reading);
  if (on && !alike(on, desk.page)) draw();
  window.clearTimeout(sending);
  // what found no room in this browser still stands in the file
  if (owed.length === 0) sendLater(desk.book, before);
  refreshDrafts(editOnly);
}

/** Whether all that lies on the desk lies in this browser too. */
export const isKept = (): boolean => unsaved === null;

/** The page is left. What another window has saved since isn't written over. */
export function leave(): void {
  if (justRestored()) return;
  if (!isKept()) return keep(desk.book);
  const there = newer();
  if (there === undefined) return;
  if (there) {
    // A legacy writer or an imported backup didn't set aside our version for us.
    if ((there.count ?? 0) <= (desk.book.count ?? 0))
      desk.owed.push(...layAside(shelf, desk.book.pages, there, desk.book));
    return;
  }
  desk.seen = lay(shelf, desk.book);
}

export function keepPage(page: Page): void {
  desk.page = page;
  keep(s.put(desk.book, page));
}

/** Use the live book, not the one under a preview opened before another save. */
export function chooseDraft(choice: DraftPage, opened: Book, field: Page | null): boolean {
  if (newer()) {
    receiveBook(field);
    return false;
  }
  if (opened !== desk.book) {
    refreshDrafts();
    return false;
  }
  const current = (): boolean => opened === desk.book && !notice() && shelf.get(KEY) === desk.seen;
  if (!current()) return false;
  desk.owed = layAside(shelf, desk.owed);
  if (desk.owed.length) return false;
  const raw = exchange(shelf, opened, choice, field, current);
  if (!raw) {
    if (newer()) receiveBook(field);
    return false;
  }
  desk.seen = raw;
  desk.book = parse(raw)!;
  restored = blockedBy = unsaved = null;
  report('残しました · kept on this device');
  showRestored(choice.page.id);
  sendLater(desk.book, opened, true);
  return true;
}

/** A marked copy can arrive on its own, without a write to the main book. */
export function changedDrafts(field: Page | null): void {
  const safe = protectedBook(desk.book);
  if (!safe || safe === desk.book) return refreshDrafts();
  if (field) desk.owed.push(...layAside(shelf, [field], safe));
  desk.book = safe;
  if (beforeSend) sendLater(safe, beforeSend);
  showRestored();
}

let paint = (): void => undefined;
let showRestored: (id?: string) => void = () => undefined;
let refreshDrafts: (editOnly?: boolean) => void = () => undefined;
export const painted = (
  f: () => void,
  restoredPage: (id?: string) => void,
  refresh: (editOnly?: boolean) => void,
): void => {
  refreshDrafts = refresh;
  paint = f;
  showRestored = restoredPage;
};
export const draw = (): void => paint();
