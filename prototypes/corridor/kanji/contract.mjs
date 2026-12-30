/**
 * The shapes every part of the kanji path shares. Only the lead changes this file.
 *
 * Row (one kanji, made by scripts/kanji/build.mjs):
 *   c        the kanji, one code point
 *   level    '10級' … '1級'
 *   label    what it means, short English
 *   means    every meaning the dictionary gives the kanji; no other kanji with one of these is offered as a wrong choice
 *   on, kun  official readings, in kana; kun with its ending after a dot ('た.べる')
 *   strokes  how many
 *   words    [{ w, r, split, gloss, flag? }]  r: every reading the dictionary allows for this spelling, the taught one first;
 *            split: [[text, reading or null], …] over the taught reading; the first word is the one that is taught
 *   sentence null or { parts: [[text, reading or null], …], at, en, src }  at: the part that holds the first word
 *   gaps     what the sources do not have: any of GAPS
 *   origin   { label, words, sentence }  where each came from
 *
 * Answer (kept by the host, never rewritten):
 *   { at: ms, char, skill: 'read'|'know'|'write', right: bool, helped: bool, given: string }
 */
export const LEVELS = Object.freeze(['10級', '9級', '8級', '7級', '6級', '5級', '4級', '3級', '準2級', '2級', '準1級', '1級']);
/** how many kanji each level holds on the official list, 10級 to 2級; the two above follow the approved list */
export const TOTALS = Object.freeze([80, 160, 200, 202, 193, 191, 313, 284, 328, 185]);
export const SKILLS = Object.freeze(['read', 'know', 'write']);
export const GAPS = Object.freeze(['word', 'sentence', 'strokes', 'label']);
export const HOST = Object.freeze(['standing', 'marks', 'note', 'start', 'ask', 'open', 'play', 'leave']);

const one = (s) => typeof s === 'string' && [...s].length === 1;
const text = (s) => typeof s === 'string' && s.trim() !== '';
const parts = (list) => Array.isArray(list) && list.length > 0 && list.every((p) => Array.isArray(p) && text(p[0]) && (p[1] === null || text(p[1])));
const joined = (list, i) => list.map((p) => (i ? p[1] ?? p[0] : p[0])).join('');

/** what is wrong with a row, in words; an empty list when it can be taught from */
export function rowFaults(row) {
  const faults = [];
  const need = (ok, what) => ok || faults.push(`${row?.c ?? '?'}: ${what}`);
  need(one(row?.c), 'not one kanji');
  need(LEVELS.includes(row?.level), 'no such level');
  need(Array.isArray(row?.gaps) && row.gaps.every((g) => GAPS.includes(g)), 'unknown gap');
  if (faults.length) return faults;
  const gap = (g) => row.gaps.includes(g);
  need(text(row.label) !== gap('label'), 'a label, or the gap written down');
  need(gap('label') || (Array.isArray(row.means) && row.means.length > 0 && row.means.every(text)), 'its meanings');
  need(Number.isInteger(row.strokes) && row.strokes > 0, 'stroke count');
  need(Array.isArray(row.on) && Array.isArray(row.kun) && row.on.length + row.kun.length > 0, 'a reading');
  need(Array.isArray(row.words) && row.words.length > 0 !== gap('word'), 'a word, or the gap written down');
  for (const word of row.words ?? []) {
    need(text(word.w) && word.w.includes(row.c), `the word ${word.w} does not hold the kanji`);
    need(Array.isArray(word.r) && word.r.length > 0 && word.r.every(text), `${word.w}: readings`);
    need(text(word.gloss), `${word.w}: meaning`);
    need(parts(word.split) && joined(word.split, 0) === word.w && joined(word.split, 1) === word.r?.[0], `${word.w}: split`);
  }
  need((row.sentence === null) === gap('sentence'), 'a sentence, or the gap written down');
  if (row.sentence) {
    need(parts(row.sentence.parts) && row.sentence.parts[row.sentence.at] !== undefined, 'sentence parts');
    need(row.sentence.parts?.[row.sentence.at]?.[0]?.includes(row.c), 'the sentence does not hold the kanji where it says');
    need(text(row.sentence.en) && text(row.sentence.src), 'sentence translation and source');
  }
  return faults;
}

/** what is wrong with an answer */
export function answerFaults(answer) {
  const faults = [];
  if (!Number.isFinite(answer?.at)) faults.push('when');
  if (!one(answer?.char)) faults.push('which kanji');
  if (!SKILLS.includes(answer?.skill)) faults.push('which skill');
  if (typeof answer?.right !== 'boolean' || typeof answer?.helped !== 'boolean') faults.push('right and helped');
  return faults;
}
