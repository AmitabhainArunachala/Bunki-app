/** Finding a word: sure, a choice when it is unsure, or unknown. Pure; the dictionary stands behind an interface. */
import type { Of } from './target';
import { wordNumber, type WordNumber } from './number';
import { wordId } from './adapters/identity';

/** one entry of a dictionary, as far as finding needs it */
export interface Entry {
  seq: string;
  spelling: string;
  reading: string;
  senses: readonly string[];
}
export interface Dictionary {
  /** every entry written this way, in the dictionary's own order */
  entries(spelling: string): readonly Entry[];
}
/** what the text knows about the word that was touched */
export interface Touch {
  spelling: string;
  reading?: string;
  seq?: string | number | null;
  sense?: number;
}
export type Finding =
  | { state: 'sure'; target: Of<'word'>; number: WordNumber }
  | { state: 'choice'; choices: Of<'word'>[]; number: WordNumber }
  | { state: 'unknown'; spelling: string; number: WordNumber };

/** katakana to hiragana, for comparing two readings */
export function hira(reading: string): string {
  return reading.replace(/[\u30a1-\u30f6]/gu, (kana) =>
    String.fromCharCode(kana.charCodeAt(0) - 0x60),
  );
}

export function findWord(dictionary: Dictionary, touch: Touch): Finding {
  const all = dictionary.entries(touch.spelling);
  const wanted = touch.reading ? hira(touch.reading) : '';
  const read = wanted ? all.filter((entry) => hira(entry.reading) === wanted) : all;
  const number = wordNumber(touch.seq, read.length === 1 ? read[0]?.seq : null);
  const sense = touch.sense ?? 1;
  const target = (entry: Entry): Of<'word'> => ({ kind: 'word', id: wordId(entry, sense) });

  if (number.seq !== null) {
    const named = all.find((entry) => entry.seq === number.seq);
    if (named) return { state: 'sure', target: target(named), number };
    // the text names a number the dictionary doesn't hold: its own spelling and reading still make one name
    if (touch.reading) {
      const own = { seq: number.seq, spelling: touch.spelling, reading: touch.reading, senses: [] };
      return { state: 'sure', target: target(own), number };
    }
  }
  if (read.length > 1) return { state: 'choice', choices: read.map(target), number };
  return { state: 'unknown', spelling: touch.spelling, number };
}
