import type { Id } from '../core/types';

/** Which try an answer was. Whoever asks counts it, never a room: the same question asked again on the same study day
 *  is a later try, and its parent is the answer before it. */
export interface Tries {
  /** an answer came back to this asking */
  came(asking: Id, attempt: Id): number;
  /** the try behind an attempt; null when nobody here gave it out */
  of(attempt: Id): number | null;
}

/** `day` is the study day, empty as long as nobody can say it. */
export function createTries(day: () => string): Tries {
  const parents = new Map<Id, Id | null>();
  const last = new Map<Id, { attempt: Id; day: string }>();
  const of = (attempt: Id): number | null => {
    if (!parents.has(attempt)) return null;
    let n = 1;
    for (let up = parents.get(attempt); up; up = parents.get(up)) n += 1;
    return n;
  };
  return {
    of,
    came(asking, attempt) {
      if (!parents.has(attempt)) {
        const before = last.get(asking);
        const today = day();
        // no day yet: the study engine wasn't here, and that is a moment ago
        const sameDay = before?.day === today || before?.day === '';
        parents.set(attempt, before && sameDay ? before.attempt : null);
        last.set(asking, { attempt, day: today });
      }
      return of(attempt) ?? 1;
    },
  };
}
