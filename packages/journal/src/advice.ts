import { tally } from './came';
import { makeLesson } from './lesson';
import { isPoint, named, type PointId } from './points';
import { dayAfter, type When } from './record';
import { cleared } from './session';
import type { Book, OfferEvent, OfferNote, Page } from './types';

export interface Advice {
  /** `joint:ので` or `point:ni-de-place` */
  target: string;
  point: PointId;
  count: number;
  ja: string;
  en: string;
}

const NUM_JA = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const NUM_EN = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const timesJa = (n: number): string => `${NUM_JA[n] ?? n}回`;
const timesEn = (n: number): string => `${NUM_EN[n] ?? n} times`;

const offers = (book: Book): OfferNote[] =>
  book.notes.filter((n): n is OfferNote => n.kind === 'offer');

export function noteOffer(
  book: Book,
  what: { of: 'advice' | 'lesson'; target: string; pageId: string; event: OfferEvent },
  w: When,
): Book {
  if (book.pages.some((p) => p.id === what.pageId && p.care)) return book;
  const n = book.notes.length + 1;
  const note: OfferNote = {
    form: 1,
    n,
    at: w.at,
    day: w.day,
    kind: 'offer',
    ...what,
    on: 'pattern:other',
    place: { page: what.pageId, range: [-n, 0] },
  };
  return { ...book, notes: [...book.notes, note] };
}

/** The advice that stood on a finished page is noted as given when the page is left. */
export function noteAdviceGiven(book: Book, page: Page, today: string, w: When): Book {
  const adv = advice(book, page, today);
  if (!adv) return book;
  const { target } = adv;
  const given = (b: Book, of: 'advice' | 'lesson'): Book =>
    offerGivenOn(b, page.id, of, target)
      ? b
      : noteOffer(b, { of, target, pageId: page.id, event: 'given' }, w);
  const next = given(book, 'advice');
  return makeLesson(book, page, adv) && !lessonPutOffToday(book, today)
    ? given(next, 'lesson')
    : next;
}

/** A lesson that was put off with Not now is not offered again on the same day. */
export const lessonPutOffToday = (book: Book, day: string): boolean =>
  offers(book).some((n) => n.of === 'lesson' && n.event === 'put-off' && n.day === day);

export const offerGivenOn = (
  book: Book,
  pageId: string,
  of: 'advice' | 'lesson',
  target: string,
): boolean =>
  offers(book).some(
    (n) => n.pageId === pageId && n.of === of && n.target === target && n.event === 'given',
  );

/**
 * One line of advice about the writer, or none. Never while writing, never on a page that isn't
 * cleared, never the same target on the two pages after it was given, and a week away after two
 * put-offs.
 */
export function advice(book: Book, page: Page, today: string = page.day): Advice | null {
  if (page.step !== 'done' || !cleared(page)) return null;
  const t = tally(book);
  const candidates: { adv: Advice; joint: boolean }[] = [];
  for (const [j, c] of t.joints) {
    const borrowed = c.click + c.arrow + c.along;
    if (borrowed >= 2 && c.own + c.alone === 0)
      candidates.push({
        joint: true,
        adv: {
          target: `joint:${j}`,
          point: 'link-sentences',
          count: borrowed,
          ja: `〜${j}：${timesJa(borrowed)}借りました。まだ一人では書いていません。`,
          en: `You have borrowed 〜${j} ${timesEn(borrowed)} and not yet written it alone.`,
        },
      });
  }
  const clear = new Set(book.pages.filter(cleared).map((p) => p.id));
  const shown = new Map<PointId, number>();
  for (const n of book.notes)
    if (n.kind === 'encounter' && n.help === 'shown' && clear.has(n.place.page)) {
      const id = n.on.slice('pattern:'.length);
      if (isPoint(id)) shown.set(id, (shown.get(id) ?? 0) + 1);
    }
  const looksShown = new Map<PointId, number>();
  for (const p of book.pages)
    if (clear.has(p.id))
      for (const l of p.looks)
        if (l.shown) looksShown.set(l.point, (looksShown.get(l.point) ?? 0) + 1);
  for (const [id, count] of looksShown) if (count > (shown.get(id) ?? 0)) shown.set(id, count);
  for (const [id, count] of shown)
    if (count >= 2 && id !== 'other')
      candidates.push({
        joint: false,
        adv: {
          target: `point:${id}`,
          point: id,
          count,
          ja: `${named(id).ja}：見せて、${timesJa(count)}。`,
          en: `You asked “Show me” for ${named(id).en} ${timesEn(count)}.`,
        },
      });

  const i = book.pages.findIndex((p) => p.id === page.id);
  const earlier = (
    i >= 0 ? book.pages.slice(0, i) : book.pages.filter((p) => p.id !== page.id)
  ).slice(-2);
  // what was held back on a page marked `care` was never given
  const recentIds = new Set(earlier.filter((p) => !p.care).map((p) => p.id));
  const recentTargets = new Set(
    offers(book)
      .filter((n) => n.event === 'given' && recentIds.has(n.pageId))
      .map((n) => n.target),
  );
  const all = offers(book);
  candidates.sort((a, b) => b.adv.count - a.adv.count || Number(b.joint) - Number(a.joint));
  for (const { adv } of candidates) {
    const putOff = all.filter((n) => n.target === adv.target && n.event === 'put-off');
    if (putOff.length >= 2) {
      const lastDay = putOff.reduce((d, n) => (n.day > d ? n.day : d), '');
      if (today < dayAfter(lastDay, 7)) continue;
    }
    if (putOff.length === 0 && recentTargets.has(adv.target)) continue;
    if (all.some((n) => n.event === 'alone' && n.target === adv.target)) continue;
    return adv;
  }
  return null;
}
