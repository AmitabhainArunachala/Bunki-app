import type { HowWell, Standing, Target } from '../core/types';
import type { Both, Shelf } from './types';

const WELL: readonly HowWell[] = ['new', 'met', 'learning', 'known', 'resting'];
const TODAY = 0b1000;
const TODAY_BITS = TODAY | (TODAY << 4);

const nibble = (s: Standing): number => WELL.indexOf(s.well) | (s.today ? TODAY : 0);
const fromNibble = (n: number): Standing => ({
  well: WELL[n & 0b111] ?? 'new',
  today: (n & TODAY) !== 0,
});

/** One byte: the low four bits for the eye, the high four for the ear; three for how well, one for today. */
export const pack = (s: Both<Standing>): number => nibble(s.eye) | (nibble(s.ear) << 4);
export const unpack = (byte: number): Both<Standing> => ({
  eye: fromNibble(byte & 0xf),
  ear: fromNibble(byte >> 4),
});

export type Read = (on: Target) => Both<Standing>;

function byteAt(shelf: Shelf, read: Read, n: number): number {
  const on = shelf.targetAt(n);
  return on ? pack(read(on)) : 0;
}

/** Worked out once at the start. Thrown away and made again, it is the same byte for byte. */
export function makeTable(shelf: Shelf, read: Read): Uint8Array {
  const table = new Uint8Array(shelf.size);
  for (let n = 0; n < shelf.size; n += 1) table[n] = byteAt(shelf, read, n);
  return table;
}

/** After an answer, a look-up or a setting aside: only that one is worked out again. */
export function refreshOne(table: Uint8Array, shelf: Shelf, read: Read, on: Target): void {
  const n = shelf.numberOf(on);
  if (n !== null && n >= 0 && n < table.length) table[n] = byteAt(shelf, read, n);
}

/** At four in the morning only the bit for today is made new. */
export function newDay(table: Uint8Array, shelf: Shelf, read: Read): void {
  for (let n = 0; n < table.length; n += 1) {
    const kept = (table[n] ?? 0) & ~TODAY_BITS;
    table[n] = kept | (byteAt(shelf, read, n) & TODAY_BITS);
  }
}
