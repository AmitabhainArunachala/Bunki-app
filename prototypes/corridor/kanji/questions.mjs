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

/**
 * What was typed, as kana, the likeliest way first; empty when nothing readable was typed. In Latin letters 'nn' before a
 * vowel can be meant two ways: 'konnan' as こんなん, or, as a Japanese keyboard takes it, 'kinnen' as きんえん.
 */
export function typedKana(input) {
  const typed = String(input ?? '').trim().toLowerCase();
  const ways = [typed.replace(/nn(?=[aiueoy])/gu, "n'n"), typed].map((way) => normalizeReadingAnswer(romajiToHiragana(way, { finalize: true })));
  return [...new Set(ways)].filter(Boolean);
}
export function isReading(question, input) {
  const typed = typedKana(input);
  return question.accept.some((reading) => typed.includes(normalizeReadingAnswer(reading)));
}

const SMALL = new Set(['a', 'an', 'the', 'to', 'of', 'be', 'in', 'on', 'up', 'out', 'and', 'or', 'for', 'by', 'at']);
const ideas = (label) => new Set(label.toLowerCase().replace(/[()]/gu, ' ').split(/[^a-z]+/u).filter((w) => w && !SMALL.has(w)).map((w) => w.slice(0, 5)));
const allIdeas = (row) => ideas([row.label, ...(row.means ?? [])].join(' '));
/** two kanji that share an idea in any of their meanings could both be right, so they never stand in one question */
export function sharesIdea(a, b) {
  const seen = allIdeas(a);
  return [...allIdeas(b)].some((idea) => seen.has(idea));
}

export function knowQuestion(row, levelRows, random) {
  const chosen = [row];
  for (const other of shuffled(levelRows, random)) {
    if (chosen.length === 4) break;
    if (other.label && chosen.every((one) => !sharesIdea(one, other))) chosen.push(other);
  }
  return { skill: 'know', char: row.c, options: shuffled(chosen, random).map((one) => one.label), answer: row.label };
}

/** the word with a gap where the kanji stands: parts { text, kana }, and in the gap's part `text` is cut round the gap */
export function writeQuestion(row) {
  const word = row.words[0] ?? null;
  const split = word?.split ?? [[row.c, row.on[0] ?? row.kun[0]]];
  const cue = split.map(([text, kana]) => {
    if (!text.includes(row.c)) return { text, kana };
    return { gap: true, around: text.split(row.c), kana: plain(kana ?? text) };
  });
  return { skill: 'write', char: row.c, label: row.label, gloss: word?.gloss ?? row.label, cue, strokes: row.strokes };
}

export function questionFor(skill, row, levelRows, random) {
  if (skill === 'read') return readQuestion(row);
  if (skill === 'know') return knowQuestion(row, levelRows, random);
  return writeQuestion(row);
}
