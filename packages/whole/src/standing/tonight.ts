import type { Ref } from '../core/types';
import type { HowMuch, Offer, Offered } from './types';

/** Three things are offered and never a list. */
export const OFFERED = 3;
/** Of today's words three count at most. */
export const DUE_COUNTS_TO = 3;
/** A stand-in: from this share on a text counts as one the learner can follow. */
export const FOLLOWS_FROM = 0.9;

const dueOf = (m: HowMuch | 'no text'): number =>
  m === 'no text' ? -1 : Math.min(DUE_COUNTS_TO, m.due.length);
const follows = (m: HowMuch | 'no text'): number =>
  m !== 'no text' && m.known / m.of >= FOLLOWS_FROM ? 1 : 0;

/** Today's words first, then whether the learner can follow it, then taste. */
export function tonightOf(offers: Offer[], much: (text: Ref) => HowMuch | 'no text'): Offered[] {
  return offers
    .map((o) => ({ o, m: much(o.text) }))
    .sort(
      (a, b) =>
        dueOf(b.m) - dueOf(a.m) ||
        follows(b.m) - follows(a.m) ||
        b.o.taste - a.o.taste ||
        (a.o.text < b.o.text ? -1 : a.o.text > b.o.text ? 1 : 0),
    )
    .slice(0, OFFERED)
    .map(({ o, m }) => ({ text: o.text, much: m }));
}
