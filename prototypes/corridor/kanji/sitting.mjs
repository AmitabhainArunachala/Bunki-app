/**
 * One sitting: which kanji, in which order, with which questions. Pure: the same input gives the same sitting.
 *
 * A step is { kind: 'meet', char } or { kind: 'ask', char, skill, again }. For each kanji the meaning is asked before the
 * reading and the reading before the writing, because each later question shows what an earlier one asks for.
 */
import { SKILLS } from './contract.mjs';
import { FULL, markOf } from './rule.mjs';

const ORDER = Object.freeze(['know', 'read', 'write']);
const RETRY_AFTER = 3;

/** can this skill of this kanji still move today? */
const movesToday = (days, char, skill, today) =>
  markOf(days, char, skill) < FULL && !(days.get(char)?.[skill] ?? []).includes(today);
const openSkills = (days, char, today) => ORDER.filter((skill) => movesToday(days, char, skill, today));
const begun = (days, char) => SKILLS.some((skill) => markOf(days, char, skill) > 0);

/**
 * The kanji of the next sitting on a level: first those begun on an earlier day, at most half the places while new ones
 * wait, then new ones in the level's own order. Kanji already asked today come last, so that a second sitting goes on.
 */
export function chooseKanji({ chars, days, today, size = 5, askedToday = new Set() }) {
  const open = chars.filter((char) => openSkills(days, char, today).length > 0);
  const waiting = open.filter((char) => begun(days, char) && !askedToday.has(char));
  const fresh = open.filter((char) => !begun(days, char) && !askedToday.has(char));
  const missed = open.filter((char) => askedToday.has(char));
  const places = fresh.length ? Math.max(Math.floor(size / 2), size - fresh.length) : size;
  const known = waiting.slice(0, places);
  const rest = [...fresh, ...waiting.slice(known.length), ...missed];
  return [...known, ...rest.slice(0, size - known.length)];
}

const groups = (list) => (list.length <= 3 ? [list] : [list.slice(0, Math.ceil(list.length / 2)), list.slice(Math.ceil(list.length / 2))]);
/** a round that would begin with the kanji just asked begins with the next one instead */
const turnedFrom = (last, list) => (list.length > 1 && list[0] === last ? [...list.slice(1), list[0]] : list);
/** the first place from `from` on where the kanji has no neighbour of its own kind; the end when there is none */
function quietPlace(steps, char, from) {
  for (let i = from; i < steps.length; i += 1) if (steps[i - 1]?.char !== char && steps[i].char !== char) return i;
  return steps.length;
}

/** the steps of a sitting; `teach: false` asks without meeting the kanji first */
export function planSitting({ chars, days, today, teach = true }) {
  const steps = [];
  const ask = (list, skill) => {
    const round = list.filter((char) => movesToday(days, char, skill, today));
    for (const char of turnedFrom(steps.at(-1)?.char, round)) steps.push({ kind: 'ask', char, skill, again: false });
  };
  for (const group of groups(chars)) {
    if (teach) for (const char of group) if (!begun(days, char)) steps.push({ kind: 'meet', char });
    ask(group, 'know');
    ask(group, 'read');
  }
  ask(chars, 'write');
  return steps;
}

export const beginSitting = (steps) => ({ steps, at: 0, results: [] });
export const stepOf = (sitting) => sitting.steps[sitting.at] ?? null;
export const isOver = (sitting) => sitting.at >= sitting.steps.length;

/** go on; `result` is { right, helped } after a question and nothing after a meeting */
export function goOn(sitting, result = null) {
  const step = stepOf(sitting);
  if (!step) return sitting;
  const steps = [...sitting.steps];
  const results = [...sitting.results];
  if (step.kind === 'ask') {
    const missed = !result.right || result.helped;
    results.push({ ...step, right: result.right, helped: result.helped || step.again });
    // once more after a few other steps; that answer has been shown, so it counts as helped
    if (missed && !step.again) {
      steps.splice(quietPlace(steps, step.char, sitting.at + 1 + RETRY_AFTER), 0, { ...step, again: true });
    }
  }
  return { steps, at: sitting.at + 1, results };
}
