import type { CardKey, HotWhy, LearnerCard, Ms, NoteId, Target } from '../core/types';
import { TOLD_TOKENS } from './types';

/** One thing the record shows, already worked out by code (the `standing` part does that from the notes). */
export interface Seen {
  note: NoteId;
  on: Target;
  why: HotWhy;
  at: Ms;
}

export interface CardFrom {
  at: Ms;
  level: LearnerCard['level'];
  seen: Seen[];
  /** read by eye; `said` when the learner has ever said it */
  read: { note: NoteId; on: Target; at: Ms; said: boolean }[];
  due: { is: Target; card: CardKey }[];
  hand: LearnerCard['hand'];
  wishes: LearnerCard['wishes'];
  days: LearnerCard['days'];
}

export const CARD_FORM = 1;
const KEEP = { hot: 10, pairs: 5, avoids: 3, due: 10, hand: 3 } as const;

/** Writes the learner's card. No model is asked; every line keeps the last note it rests on. */
export function writeCard(from: CardFrom): LearnerCard {
  const words = from.seen.filter((s) => s.on.kind !== 'contrast');
  const contrasts = from.seen.filter((s) => s.on.kind === 'contrast');
  const neverSaid = new Set(from.read.map((r) => r.on.id));
  for (const r of from.read) if (r.said) neverSaid.delete(r.on.id);
  const unsaid = from.read.filter((r) => neverSaid.has(r.on.id));

  return {
    form: CARD_FORM,
    at: from.at,
    level: from.level,
    hot: count(words, (s) => `${s.on.id}|${s.why}`)
      .slice(0, KEEP.hot)
      .map(({ first, times, last }) => ({ on: first.on, why: first.why, times, last: last.note })),
    pairs: count(contrasts, (s) => s.on.id)
      .slice(0, KEEP.pairs)
      .map(({ first, times, last }) => ({ on: first.on, times, last: last.note })),
    avoids: count(unsaid, (r) => r.on.id)
      .slice(0, KEEP.avoids)
      .map(({ first, times, last }) => ({ on: first.on, read: times, last: last.note })),
    due: { today: from.due.length, on: from.due.slice(0, KEEP.due) },
    hand: from.hand.slice(0, KEEP.hand),
    wishes: from.wishes,
    days: from.days,
  };
}

/** Groups by key and puts the most frequent first; among equals the latest. */
function count<T extends { at: Ms }>(
  all: T[],
  key: (one: T) => string,
): { first: T; times: number; last: T }[] {
  const groups = new Map<string, { first: T; times: number; last: T }>();
  for (const one of all) {
    const group = groups.get(key(one));
    if (!group) groups.set(key(one), { first: one, times: 1, last: one });
    else {
      group.times += 1;
      if (one.at >= group.last.at) group.last = one;
    }
  }
  return [...groups.values()].sort((a, b) => b.times - a.times || b.last.at - a.last.at);
}

/** Every note the card rests on. A line without one may not be on the card. */
export function restsOn(card: LearnerCard): NoteId[] {
  return [
    ...card.hot.map((l) => l.last),
    ...card.pairs.map((l) => l.last),
    ...card.avoids.map((l) => l.last),
    ...card.hand.map((l) => l.last),
    ...card.wishes.map((l) => l.note),
  ];
}

/** A rough count, about three letters to a token. The provider's own count replaces it in step 3. */
export function roughTokens(card: LearnerCard): number {
  return Math.ceil(JSON.stringify(card).length / 3);
}

export function fitsItsPage(card: LearnerCard): boolean {
  return roughTokens(card) <= TOLD_TOKENS.card;
}
