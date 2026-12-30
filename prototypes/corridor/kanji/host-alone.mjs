/**
 * The module's own door: a made-up learner whose answers stay in this browser, under this page's own name. It never sees a
 * real study record. Bunki's own door will offer the same eight functions.
 */
import { SKILLS } from './contract.mjs';
import { chance } from './questions.mjs';

const KEY = 'bunki-kanji-alone:v1';
const DAY = 86_400_000;

/** somebody who has finished 10級, is well into 9級 and has begun 8級 */
export function madeUpAnswers(levels, now) {
  const random = chance(7);
  const reach = { '10級': 1, '9級': 0.82, '8級': 0.24 };
  const answers = [];
  for (const level of levels) {
    const known = level.chars.slice(0, Math.round((reach[level.id] ?? 0) * level.chars.length));
    known.forEach((char, i) => {
      const nearEdge = level.id !== '10級' && i > known.length * 0.7;
      for (const skill of SKILLS) {
        const times = !nearEdge ? 2 : random() < (skill === 'write' ? 0.3 : 0.75) ? 1 : 0;
        for (let t = 0; t < times; t += 1) answers.push({ at: now - (30 - t * 12 + Math.floor(random() * 6)) * DAY, char, skill, right: true, helped: false, given: '' });
      }
    });
  }
  return answers;
}

export function hostAlone({ levels, now = Date.now(), storage = localStorage }) {
  const read = () => { try { return JSON.parse(storage.getItem(KEY)); } catch { return null; } };
  const kept = read() ?? { answers: madeUpAnswers(levels, now) };
  const save = () => { try { storage.setItem(KEY, JSON.stringify(kept)); } catch { /* a full or closed store: the sitting still works */ } };
  return {
    marks: async () => kept.answers,
    note(answer) { kept.answers.push(answer); save(); },
    standing: async () => new Map(),
    start() {},
    ask() {},
    open() {},
    play: () => false,
    leave() {},
    begin(answers) { kept.answers = answers; save(); },
  };
}
