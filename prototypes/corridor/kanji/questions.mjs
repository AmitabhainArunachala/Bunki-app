/**
 * One kanji and one skill make one question, and the check of its answer. Pure. Every kanji with a row gets all three:
 * where no word is known, its own official readings are asked.
 */
import { katakanaToHiragana, normalizeReadingAnswer, romajiToHiragana } from '../modules/romaji-kana.mjs';

const plain = (reading) => katakanaToHiragana(reading).replace(/[.\-‐－]/gu, '');

/** a small seeded chance, so that a sitting can be repeated exactly */
export function chance(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function readQuestion(row) {
  const word = row.words[0] ?? null;
  const accept = word ? word.r : [...row.on, ...row.kun];
  return { skill: 'read', char: row.c, word: word?.w ?? row.c, gloss: word?.gloss ?? row.label, sentence: word ? row.sentence : null, accept: [...new Set(accept.map(plain))] };
}

/** what was typed, as kana; '' when nothing readable was typed */
export const typedKana = (input) => normalizeReadingAnswer(romajiToHiragana(String(input ?? '').trim(), { finalize: true }));
export const isReading = (question, input) => {
  const typed = typedKana(input);
  return typed !== '' && question.accept.some((reading) => normalizeReadingAnswer(reading) === typed);
};

const SMALL = new Set(['a', 'an', 'the', 'to', 'of', 'be', 'in', 'on', 'up', 'out', 'and', 'or', 'for', 'by', 'at']);
const ideas = (label) => new Set(label.toLowerCase().replace(/[()]/gu, ' ').split(/[^a-z]+/u).filter((w) => w && !SMALL.has(w)).map((w) => w.slice(0, 5)));
/** two labels that share an idea can both be right, so they never stand in one question */
export function sharesIdea(a, b) {
  const seen = ideas(a);
  return a === b || [...ideas(b)].some((idea) => seen.has(idea));
}

export function knowQuestion(row, levelRows, random) {
  const options = [row.label];
  for (const other of shuffled(levelRows, random)) {
    if (options.length === 4) break;
    if (other.c !== row.c && other.label && options.every((label) => !sharesIdea(label, other.label))) options.push(other.label);
  }
  return { skill: 'know', char: row.c, options: shuffled(options, random), answer: row.label };
}

export function writeQuestion(row) {
  const word = row.words[0] ?? null;
  const cue = word ? word.split.map(([text, kana]) => (text.includes(row.c) ? { gap: true, kana: plain(kana ?? text) } : { text, kana })) : [{ gap: true, kana: plain(row.on[0] ?? row.kun[0]) }];
  return { skill: 'write', char: row.c, label: row.label, gloss: word?.gloss ?? row.label, cue, strokes: row.strokes };
}

export function questionFor(skill, row, levelRows, random) {
  if (skill === 'read') return readQuestion(row);
  if (skill === 'know') return knowQuestion(row, levelRows, random);
  return writeQuestion(row);
}
