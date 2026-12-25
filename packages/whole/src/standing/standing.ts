import type { HowWell, Sense, Standing, StudyDay } from '../core/types';
import type { Because, CardView, Mark } from './types';

/** An interval of this many days or more is known. */
export const KNOWN_FROM_DAYS = 21;

export interface Stand {
  standing: Standing;
  because: Because;
}

const senseOf = (ability: CardView['ability']): Sense | null =>
  ability === 'read' ? 'eye' : ability === 'hear' ? 'ear' : null;

const isLearning = (c: CardView): boolean => !c.card.known && c.intervalDays < KNOWN_FROM_DAYS;

function weaker(a: CardView, b: CardView): CardView {
  const la = isLearning(a);
  if (la !== isLearning(b)) return la ? a : b;
  if (a.intervalDays !== b.intervalDays) return a.intervalDays < b.intervalDays ? a : b;
  return a.card.key <= b.card.key ? a : b;
}

/** Where one target stands for one sense. Of several cards the weakest speaks; those set aside only when there is no other. */
export function standBy(sense: Sense, cards: CardView[], marks: Mark[], day: StudyDay): Stand {
  const mine = cards.filter((c) => senseOf(c.ability) === sense);
  const live = mine.filter((c) => !c.card.suspended);
  if (live.length > 0) {
    const weakest = live.reduce(weaker);
    const today = live.some((c) => c.card.due !== null && c.card.due.at < day.endsAt);
    return {
      standing: { well: isLearning(weakest) ? 'learning' : 'known', today },
      because: weakest.card.key,
    };
  }
  const first = mine[0];
  if (first) return { standing: { well: 'resting', today: false }, because: first.card.key };

  const lines = marks
    .filter((m) => m.by === sense)
    .sort((a, b) => a.at - b.at || (a.note < b.note ? -1 : a.note > b.note ? 1 : 0));
  let said: Mark | null = null;
  let last: Mark | null = null;
  for (const m of lines) {
    last = m;
    if (m.what === 'i-know-this' || m.what === 'set-aside') said = m;
    else if (m.what === 'taken-back') said = null;
  }
  if (said) {
    const well: HowWell = said.what === 'i-know-this' ? 'known' : 'resting';
    return { standing: { well, today: false }, because: said.note };
  }
  if (last) return { standing: { well: 'met', today: false }, because: last.note };
  return { standing: { well: 'new', today: false }, because: null };
}

const RANK: Record<HowWell, number> = { known: 4, learning: 3, met: 2, new: 1, resting: 0 };

/** Where nobody has told the meanings of a word apart, the best known of them counts. */
export function bestOf(all: Standing[]): Standing {
  let best: Standing = { well: 'new', today: false };
  let seen = false;
  let today = false;
  for (const s of all) {
    today = today || s.today;
    if (!seen || RANK[s.well] > RANK[best.well]) best = s;
    seen = true;
  }
  return { well: best.well, today };
}
