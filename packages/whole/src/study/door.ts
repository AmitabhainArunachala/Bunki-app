import { mayMoveDate } from '../core/dates';
import type { DateClaim } from '../core/dates';
import { REASONS } from '../core/decision';
import type { Reason } from '../core/decision';
import type { Card, CardKey, Decision, Ms, NoteId, StudyDay } from '../core/types';
import type { Allowance, Answer, Seat, SharedEngine, Study, Weighed } from './types';

export const DAY_TURNS_AT_HOUR = 4;
const HOUR = 3_600_000;

export class StudyRefusal extends Error {
  constructor(
    readonly code: 'date-moved-outside-the-list' | 'help-counted' | 'second-try-counted',
    readonly note: NoteId,
  ) {
    super(`study: ${code} (${note})`);
  }
}

const says = (note: NoteId, reason: Reason): Decision => ({
  note,
  effect: REASONS[reason].effect,
  reason,
});

export function createStudy({ engine, seat }: { engine: SharedEngine; seat: Seat }): Study {
  const find = (key: string): Card | null => seat.cards().find((c) => c.key === key) ?? null;
  /** the card that was handed out last; an answer to any other was not asked for */
  let asked: CardKey | null = null;

  function day(at: Ms): StudyDay {
    const zone = seat.settings().learnerTimezone;
    const b = engine.dayBounds(at - DAY_TURNS_AT_HOUR * HOUR, zone);
    return {
      day: b.day,
      zone,
      startsAt: b.startsAt + DAY_TURNS_AT_HOUR * HOUR,
      endsAt: b.endsAt + DAY_TURNS_AT_HOUR * HOUR,
    };
  }

  function allowance(at: Ms): Allowance {
    const today = day(at);
    const { limit } = engine.studyDayAllowance(
      { settings: seat.settings() },
      at - DAY_TURNS_AT_HOUR * HOUR,
    );
    const used = seat.newCardsOn(today);
    return { day: today.day, newCards: limit, used, left: Math.max(0, limit - used) };
  }

  /** Section 6, asked before anything is written: only the closed list moves a date. What it refuses leaves no trace. */
  function lawful(weighed: Weighed, claim: Omit<DateClaim, 'cause'>): Decision {
    const { decision, card } = weighed;
    const stood = card ? (find(card.key)?.due?.at ?? null) : null;
    if (decision.effect === 'counted') {
      const ruling = mayMoveDate({ ...claim, cause: decision.reason });
      if (!ruling.ok)
        throw new StudyRefusal(
          ruling.reason === 'with-help'
            ? 'help-counted'
            : ruling.reason === 'second-try'
              ? 'second-try-counted'
              : 'date-moved-outside-the-list',
          decision.note,
        );
    } else if (card && (card.due?.at ?? null) !== stood) {
      throw new StudyRefusal('date-moved-outside-the-list', decision.note);
    }
    weighed.write();
    return decision;
  }

  function counted(answer: Answer): Decision {
    const due = find(answer.card)?.due ?? null;
    return lawful(seat.answer(answer), {
      own: true,
      help: answer.help.some((h) => h.before === 'answer'),
      tryNo: answer.tryNo,
      due: due === null || due.at <= answer.at,
    });
  }

  function pick(at: Ms): Card | null {
    const open = seat.cards().filter((c) => !c.suspended && !c.known);
    const due = open
      .filter((c) => c.due !== null && c.due.at <= at)
      .sort((a, b) => (a.due?.at ?? 0) - (b.due?.at ?? 0));
    if (due[0]) return due[0];
    if (allowance(at).left === 0) return null;
    return open.find((c) => c.state === 0 && c.due === null) ?? null;
  }

  return {
    next(at) {
      const card = pick(at);
      asked = card?.key ?? null;
      return card;
    },
    card: find,
    answer: (answer) =>
      answer.card === asked ? counted(answer) : says(answer.note, 'not-offered'),
    undo: (note, at) => lawful(seat.undo(note, at), {}),
    day,
    allowance,
    deliver: (answers) =>
      answers.map((answer) => {
        try {
          return counted(answer);
        } catch (error) {
          if (error instanceof StudyRefusal) return says(answer.note, 'not-allowed');
          throw error;
        }
      }),
  };
}
