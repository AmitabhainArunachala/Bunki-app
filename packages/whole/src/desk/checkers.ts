/** Two independent checkers behind one interface. Each gets the question and nothing of the other's answer. */
import type { Checker, CheckerQuestion, DeskLine, Says, Slip } from './types';

export class DeskError extends Error {
  constructor(
    readonly reason: string,
    detail: string,
  ) {
    super(`${reason}: ${detail}`);
    this.name = 'DeskError';
  }
}

/** Two checkers from two families, or none at all. */
export function pair(first: Checker, second: Checker): readonly [Checker, Checker] {
  if (first.family === second.family)
    throw new DeskError('same-family', `${first.id} and ${second.id} are both ${first.family}`);
  if (first.id === second.id) throw new DeskError('same-checker', first.id);
  return [first, second];
}

export function question(line: DeskLine): CheckerQuestion {
  return Object.freeze({
    written: line.written,
    shown: line.shown,
    ...(line.context ? { context: line.context } : {}),
  });
}

/** Ask both at once; each call gets its own frozen question. A checker that fails says unsure. */
export async function askBoth(
  checkers: readonly [Checker, Checker],
  line: DeskLine,
): Promise<[Says, Says]> {
  const ask = (checker: Checker): Promise<Says> =>
    checker
      .check(question(line))
      .catch((): Says => ({ says: 'unsure', why: `${checker.id} did not answer` }));
  return Promise.all([ask(checkers[0]), ask(checkers[1])]);
}

/** A stand-in until step 0.3 puts a real checker behind the interface: it knows a list of slips and is blind to some. */
export function standInChecker(
  id: string,
  family: string,
  knows: readonly Slip[],
  blindTo: readonly string[] = [],
): Checker {
  return {
    id,
    family,
    check(q) {
      const slip = knows.find((s) => s.written === q.written && s.shown === q.shown);
      if (!slip || blindTo.includes(slip.id)) return Promise.resolve({ says: 'right' });
      return Promise.resolve({ says: 'wrong', right: slip.right });
    },
  };
}
