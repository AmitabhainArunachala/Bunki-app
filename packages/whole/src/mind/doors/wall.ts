import type { Id, Proposal } from '../../core/types';
import { door } from './list';

/** What code holds and the mind doesn't write: the learner's own line, and the checked entries. */
export interface Ground {
  said: string;
  entry(id: Id): { readings: readonly string[] } | null;
}

export type Struck = 'unsigned' | 'door' | 'quote' | 'entry' | 'reading';
export type Passed = { pass: true; idea: 'yours' | 'the mind' } | { pass: false; struck: Struck };

/** Is this door on the list? Do the letters it quotes stand in what you said? Does the entry exist? Does the reading agree? */
export function ask(p: Proposal, ground: Ground): Passed {
  if (!p.signed || !p.signed.who || !p.signed.version) return { pass: false, struck: 'unsigned' };
  // a slip or a better line asks for no door; everything else has to name one of ours
  if ('door' in p && !door(p.door)) return { pass: false, struck: 'door' };
  const quotes = p.quotes ?? [];
  // letter for letter, in UTF-16 units, no tidying: a word the learner never wrote is thrown away with what rests on it
  for (const q of quotes) {
    if (q.length === 0 || !ground.said.includes(q)) return { pass: false, struck: 'quote' };
  }
  const entry = p.entry === undefined ? null : ground.entry(p.entry);
  if (p.entry !== undefined && !entry) return { pass: false, struck: 'entry' };
  if (p.reading !== undefined && (!entry || !entry.readings.includes(p.reading)))
    return { pass: false, struck: entry ? 'reading' : 'entry' };
  return { pass: true, idea: quotes.length > 0 ? 'yours' : 'the mind' };
}

/** The wall keeps count of what it struck out. Nobody sees a struck proposal; the count goes to the desk. */
export function createWall(ground: () => Ground) {
  const struck: Record<Struck, number> = { unsigned: 0, door: 0, quote: 0, entry: 0, reading: 0 };
  return {
    ask(p: Proposal): Passed {
      const said = ask(p, ground());
      if (!said.pass) struck[said.struck] += 1;
      return said;
    },
    struck: (): Readonly<Record<Struck, number>> => ({ ...struck }),
  };
}
export type Wall = ReturnType<typeof createWall>;
