/**
 * From answers to bars. Pure, and blind to the order the answers come in: what counts is on how many different study
 * days a kanji was got right without help. So no bar can fall, neither with time nor with a wrong answer.
 */
import { SKILLS } from './contract.mjs';

export const RULE =
  'A kanji colours a bar lightly the first time you get it right without help, and fully when you get it right again on a later day. Nothing fades.';

export const NONE = 0;
export const LIGHT = 1;
export const FULL = 2;

const blank = () => ({ read: [], know: [], write: [] });

/** char → { read, know, write }, each the study days it was right without help, the earliest first */
export function daysRight(answers, dayOf) {
  const all = new Map();
  for (const { at, char, skill, right, helped } of answers) {
    if (!right || helped || !SKILLS.includes(skill)) continue;
    if (!all.has(char)) all.set(char, blank());
    const days = all.get(char)[skill];
    const day = dayOf(new Date(at));
    if (!days.includes(day)) days.push(day);
  }
  for (const skills of all.values()) for (const skill of SKILLS) skills[skill].sort();
  return all;
}

/** how far one kanji is in one skill */
export const markOf = (days, char, skill) => Math.min(FULL, days.get(char)?.[skill].length ?? 0);

/** the three bars of a set of kanji: { read: { light, full, total }, … }; light counts the kanji that are not full yet */
export function barsOf(chars, days) {
  const bars = {};
  for (const skill of SKILLS) {
    const marks = chars.map((char) => markOf(days, char, skill));
    bars[skill] = {
      light: marks.filter((m) => m === LIGHT).length,
      full: marks.filter((m) => m === FULL).length,
      total: chars.length,
    };
  }
  return bars;
}

/** a level is complete when its three bars are full */
export const isComplete = (bars) => SKILLS.every((skill) => bars[skill].total > 0 && bars[skill].full === bars[skill].total);

/** how dark a kanji stands on the path, 0 to 1: the share of its six steps that are taken */
export const strengthOf = (days, char) => SKILLS.reduce((sum, skill) => sum + markOf(days, char, skill), 0) / (SKILLS.length * FULL);
