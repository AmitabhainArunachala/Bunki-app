import { gate, isCount } from './gate';
import type { Checked } from './gate';

/** Letters are counted in UTF-16 units, start included, end not. 𠮷 is two. */
export function letters(text: string): number {
  return text.length;
}

/** True when the position lies between the two halves of one letter. */
export function cutsALetter(text: string, at: number): boolean {
  if (at <= 0 || at >= text.length) return false;
  const before = text.charCodeAt(at - 1);
  const after = text.charCodeAt(at);
  return before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff;
}

/** Unit, order, both ends, and the letters in between. Gives back the letters the range names. */
export function checkRange(
  text: string,
  range: readonly [number, number],
  surface?: string,
  at = 'range',
): Checked<string> {
  const d = gate();
  const [start, end] = range;
  if (!isCount(start) || !isCount(end)) {
    d.no(at, 'not-whole', 'both ends are whole numbers of UTF-16 units, zero or more');
    return d.end(undefined);
  }
  if (start >= end)
    d.no(at, 'order', 'the start comes before the end, and at least one letter lies between');
  if (end > text.length)
    d.no(at, 'past-the-end', `the end ${end} lies past the text, which has ${text.length} units`);
  if (d.faults.length > 0) return d.end(undefined);
  if (cutsALetter(text, start))
    d.no(`${at}[0]`, 'cuts-a-letter', 'the start lies inside one letter');
  if (cutsALetter(text, end)) d.no(`${at}[1]`, 'cuts-a-letter', 'the end lies inside one letter');
  const between = text.slice(start, end);
  if (surface !== undefined && surface !== between)
    d.no(at, 'other-letters', 'the text holds other letters between these two ends');
  return d.end(between);
}
