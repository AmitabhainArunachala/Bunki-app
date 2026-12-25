import { isCount, isText } from './gate';
import type { Reason } from './decision';

/** What may move a date (contracts, section 6). A closed list: everything else moves nothing. */
export const DATE_MOVERS = [
  {
    rule: 1,
    cause: 'first-answer-due',
    what: "the study engine's own question, answered the first time, without help, when it was due",
  },
  {
    rule: 2,
    cause: 'early-answer',
    what: 'the same, early, when nothing else is waiting and half of a step of minutes has passed; marked as early',
  },
  { rule: 3, cause: 'import', what: 'an import, with its source and its days' },
  { rule: 4, cause: 'undo', what: 'undo' },
  { rule: 4, cause: 'set-aside', what: 'setting aside' },
  { rule: 4, cause: 'known', what: 'I know this' },
  { rule: 4, cause: 'take-back', what: 'taking either back' },
  {
    rule: 5,
    cause: 'question-withdrawn',
    what: 'a question we withdraw: its date is frozen until the old answers have been looked at',
  },
  {
    rule: 6,
    cause: 'new-rule',
    what: 'a new rule the owner has said yes to, from a set day on; old answers keep their old rule',
  },
] as const;

/** Named in the contract as not in the list. Anything else is refused just the same. */
export const MOVES_NOTHING = [
  'look-up',
  'reading-past',
  'choice',
  'clock',
  'second-try',
  'seen-today',
  'game',
  'talk',
  'model',
] as const;

export type DateCause = (typeof DATE_MOVERS)[number]['cause'];

export interface DateClaim {
  cause: string;
  /** the study engine's own question */
  own?: boolean;
  tryNo?: number;
  help?: boolean;
  due?: boolean;
  nothingWaiting?: boolean;
  /** how much of the step of minutes has passed, 0 to 1 */
  stepPassed?: number;
  source?: string;
  days?: number;
  approved?: boolean;
  from?: number;
}

export type DateRuling =
  | { ok: true; rule: 1 | 2 | 3 | 4 | 5 | 6; cause: DateCause; early: boolean; freezes: boolean }
  | { ok: false; reason: Reason; why: string };

function no(reason: Reason, why: string): DateRuling {
  return { ok: false, reason, why };
}

/** Says yes only to the closed list, and only when what the rule asks for is there. */
export function mayMoveDate(claim: DateClaim): DateRuling {
  const mover = DATE_MOVERS.find((m) => m.cause === claim.cause);
  if (!mover) return no('noted', `"${claim.cause}" is not in the list of what may move a date`);
  const yes: DateRuling = {
    ok: true,
    rule: mover.rule,
    cause: mover.cause,
    early: false,
    freezes: false,
  };

  if (mover.rule === 1 || mover.rule === 2) {
    if (claim.own !== true) return no('noted', "only the study engine's own question moves a date");
    if (claim.help !== false) return no('with-help', 'an answer with help is practice');
    if (claim.tryNo !== 1) return no('second-try', 'only the first try counts');
    if (mover.rule === 1)
      return claim.due === true
        ? yes
        : no('not-due', 'it was not due; an early answer has its own rule');
    if (claim.nothingWaiting !== true) return no('not-due', 'something else is still waiting');
    if (typeof claim.stepPassed !== 'number' || !(claim.stepPassed >= 0.5))
      return no('not-due', 'less than half of the step has passed');
    return { ...yes, early: true };
  }
  if (mover.rule === 3)
    return isText(claim.source) && isCount(claim.days)
      ? yes
      : no('noted', 'an import needs its source and its days');
  if (mover.rule === 5) return { ...yes, freezes: true };
  if (mover.rule === 6)
    return claim.approved === true && isCount(claim.from)
      ? yes
      : no('noted', 'a new rule needs the yes of the owner and its set day');
  return yes;
}
