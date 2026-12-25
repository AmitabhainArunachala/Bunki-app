/** The exact place (ticket 1-02): exactly these letters in exactly this edition, or an honest "not here any more".
 *  Letters are counted in UTF-16 units, start included, end not. The one maker of places: nobody else puts one together. */
import { fingerprint } from './fingerprint';
import { checkRange } from './letters';
import type { Edition, Place, Ref, Words } from './types';

export type Range = [number, number];
export type Why = 'outside' | 'half-a-letter' | 'other-edition' | 'other-letters';
export type Found = { ok: true; place: Place } | { ok: false; why: Why; say: Words };

const SAY: Record<Why, Words> = {
  outside: { en: 'That place lies outside this text.', ja: 'その位置はこの本文の外です。' },
  'half-a-letter': { en: 'That place cuts a letter in two.', ja: 'その位置は一文字の途中です。' },
  'other-edition': {
    en: "That isn't here any more: the text has changed.",
    ja: '本文が変わったため、その箇所はもうありません。',
  },
  'other-letters': { en: 'Other letters stand there now.', ja: 'そこには別の文字があります。' },
};
const no = (why: Why): Found => ({ ok: false, why, say: SAY[why] });

/** a text with its own fingerprint */
export function editionOf(source: Ref, text: string): Edition {
  return { source, sha256: fingerprint(text), text };
}

/** letters in, exactly these letters out */
export function exactPlace(edition: Edition, range: readonly [number, number]): Found {
  const letters = checkRange(edition.text, range);
  if (!letters.ok)
    return no(
      letters.faults.some((fault) => fault.code === 'cuts-a-letter') ? 'half-a-letter' : 'outside',
    );
  const { source, sha256 } = edition;
  return {
    ok: true,
    place: { source, sha256, range: [range[0], range[1]], surface: letters.value },
  };
}

/** Is this place still in this edition? It never goes looking for the same letters somewhere else. */
export function stillThere(edition: Edition, place: Place): Found {
  if (place.source !== edition.source || place.sha256 !== edition.sha256)
    return no('other-edition');
  const found = exactPlace(edition, place.range);
  if (!found.ok) return found;
  return found.place.surface === place.surface ? found : no('other-letters');
}

/** A place in a line of ours: the whole line, or letters that stand in it once. Letters that stand twice need a range. */
export function placeIn(source: Ref, line: string, letters: string = line): Place {
  const start = line.indexOf(letters);
  if (start < 0 || start !== line.lastIndexOf(letters))
    throw new RangeError(`"${letters}" does not stand exactly once in ${source}`);
  const found = exactPlace(editionOf(source, line), [start, start + letters.length]);
  if (!found.ok) throw new RangeError(`${source}: ${found.say.en}`);
  return found.place;
}

/** the word of a cut that holds these letters; -1 when the cut has none */
export function wordAt(words: readonly (readonly [number, number])[], range: Range): number {
  return words.findIndex(([start, end]) => start <= range[0] && range[1] <= end);
}

/** the letters of the nth piece of a cut text; null when the pieces don't make up the text */
export function pieceRange(text: string, pieces: readonly string[], n: number): Range | null {
  if (pieces.join('') !== text || !Number.isInteger(n) || n < 0 || n >= pieces.length) return null;
  const start = pieces.slice(0, n).join('').length;
  return [start, start + (pieces[n] ?? '').length];
}

/** which piece of another cut holds these letters, and that piece's own letters */
export function pieceAt(
  text: string,
  pieces: readonly string[],
  range: Range,
): { n: number; range: Range } | null {
  for (let n = 0; n < pieces.length; n += 1) {
    const piece = pieceRange(text, pieces, n);
    if (!piece) return null;
    if (piece[0] <= range[0] && range[1] <= piece[1]) return { n, range: piece };
  }
  return null;
}
