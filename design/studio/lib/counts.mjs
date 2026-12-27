// What the cards cost and how they ended, and what is left of the plan. The next batch is planned from these.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { WORK, readLines } from './store.mjs';
import { readRecord } from './record.mjs';

const mean = (list) => (list.length ? list.reduce((n, v) => n + v, 0) / list.length : null);
const NUMBERS = ['tries', 'tokens', 'minutes'];

export function counts(lib) {
  const rows = lib.cards.map((c) => {
    const [state, ...why] = String(c.state).split(': ');
    return { word: c.word, state, why: why.join(': '), ...Object.fromEntries(NUMBERS.map((k) => [k, typeof c.cost?.[k] === 'number' ? c.cost[k] : null])) };
  });
  const counted = rows.filter((r) => NUMBERS.every((k) => r[k] !== null));
  return { rows, counted: counted.length, mean: Object.fromEntries(NUMBERS.map((k) => [k, mean(counted.map((r) => r[k]))])) };
}

export const PLAN = join(WORK, 'plan-100.jsonl');

/** The plan, sorted by how far each word is. A word is in work once somebody has looked for a picture or a hand for it, not from reading about it. */
export function queue(lib) {
  if (!existsSync(PLAN)) return null;
  const cards = new Map(lib.cards.map((c) => [c.id, c]));
  const place = (word) => {
    const state = cards.get(word)?.state;
    if (/\bready\b|approved/u.test(state)) return 'done';
    if (/^held back/u.test(state)) return 'held back';
    return state || readRecord(word).rows.some((r) => r.step !== 'context') ? 'in work' : 'left';
  };
  const rows = readLines(PLAN).filter((r) => r.word).map((r) => ({ ...r, word: r.word.normalize('NFC') })).map((r) => ({ ...r, is: place(r.word), state: cards.get(r.word)?.state }));
  return Object.fromEntries(['done', 'in work', 'held back', 'left'].map((is) => [is, rows.filter((r) => r.is === is)]));
}
