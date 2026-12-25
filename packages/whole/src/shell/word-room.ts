import type { Ref, Target } from '../core/types';
import type { Room } from '../host/types';
import { createWordPage, manifest } from '../rooms/word/index';
import type { WordReads } from '../rooms/word/index';

const SEAT = 'word-page:';
const seatOf = (on: Target | null): Ref =>
  `${SEAT}${encodeURIComponent(on ? JSON.stringify(on) : '')}@1`;
const onSeat = (seat: Ref | undefined): Target | null => {
  if (!seat?.startsWith(SEAT)) return null;
  const text = decodeURIComponent(seat.slice(SEAT.length, seat.lastIndexOf('@')));
  return text === '' ? null : (JSON.parse(text) as Target);
};

/** stands on the page nobody has an entry for */
const NOBODY: Target = { kind: 'kanji', id: 'kanji:〓' };

/** The one room of all word pages. The page that is open stands in the way back, so that back from a page
 *  opened on a page finds the first one again. */
export function createWordRoom(reads: WordReads): { room: Room; turnTo(on: Target | null): void } {
  const nothing: WordReads = { entry: () => undefined, standing: reads.standing };
  const next: (Target | null)[] = [];
  let on: Target | null = null;
  let page: Room = createWordPage(nothing, NOBODY);
  return {
    turnTo: (to) => void next.push(to),
    room: {
      manifest,
      enter(host, at, back) {
        on = back ? onSeat(back.seat) : (next.shift() ?? null);
        page = on ? createWordPage(reads, on) : createWordPage(nothing, NOBODY);
        return page.enter(host, at, back);
      },
      exit: () => ({ ...page.exit(), seat: seatOf(on) }),
    },
  };
}
