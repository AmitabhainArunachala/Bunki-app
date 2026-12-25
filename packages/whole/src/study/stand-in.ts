import { REASONS } from '../core/decision';
import type { Reason } from '../core/decision';
import type { Card, Due, ItemId, Ms, NoteId, Ref, StudyDay } from '../core/types';
import type { Answer, EngineSettings, Seat, Weighed } from './types';

/** A stand-in for the connected engine: fixed steps, no formula, answers taken in the order they arrive.
 *  It exists so that the door runs end to end before the record does. It's never shipped. */
const MINUTE = 60_000;
const DAY = 86_400_000;
const POLICY: Ref = 'stand-in-steps@1';

export interface StandIn extends Seat {
  /** breaks the stand-in on purpose, for the test that has to catch it */
  breakIt(how: 'help-moves-the-date' | null): void;
}

export function standInSeat(
  items: readonly ItemId[],
  settings: EngineSettings = { learnerTimezone: 'Asia/Tokyo', newPerDayTotal: 2 },
): StandIn {
  const cards = new Map<string, Card>(
    items.map((item) => [
      `card:${item}`,
      {
        key: `card:${item}`,
        item,
        revision: `${item}@1`,
        head: null,
        state: 0,
        stability: 0,
        difficulty: 0,
        reps: 0,
        lapses: 0,
        suspended: false,
        known: false,
        due: null,
      } satisfies Card,
    ]),
  );
  const before = new Map<NoteId, Card>();
  const lastGrade = new Map<string, Answer['grade']>();
  const started = new Map<string, Ms>();
  let broken: 'help-moves-the-date' | null = null;

  const due = (answer: Answer, add: Ms, unit: Due['unit'], reason: string): Due => ({
    at: answer.at + add,
    unit,
    because: answer.note,
    policy: POLICY,
    provisional: true,
    reason,
  });

  /** what would come of it; without a next card nothing is there to write */
  const weigh = (
    note: NoteId,
    reason: Reason,
    card: Card | null,
    write: () => void = () => undefined,
  ): Weighed => {
    const { effect } = REASONS[reason];
    const moved = effect === 'counted' && card?.due ? { due: card.due } : {};
    return { decision: { note, effect, reason, ...moved }, card, write };
  };

  function answered(answer: Answer): Weighed {
    const card = cards.get(answer.card);
    if (!card) return weigh(answer.note, 'no-card', null);
    const helped = answer.help.some((h) => h.before === 'answer');
    if (helped && broken === 'help-moves-the-date') {
      const moved = { ...card, due: due(answer, DAY, 'days', 'broken on purpose') };
      return weigh(answer.note, 'with-help', moved, () => void cards.set(card.key, moved));
    }
    if (helped) return weigh(answer.note, 'with-help', card);
    if (answer.tryNo !== 1) return weigh(answer.note, 'second-try', card);
    if (card.due !== null && card.due.at > answer.at) return weigh(answer.note, 'not-due', card);

    const again = answer.grade === 'again';
    const graduates = !again && card.state !== 0 && lastGrade.get(card.key) !== 'again';
    const next: Card = {
      ...card,
      head: answer.note,
      state: graduates ? 2 : 1,
      reps: card.reps + 1,
      lapses: card.lapses + (again && card.state === 2 ? 1 : 0),
      due: again
        ? due(answer, MINUTE, 'minutes', 'again: one minute')
        : graduates
          ? due(answer, 7 * DAY, 'days', 'known twice: a week')
          : due(answer, 10 * MINUTE, 'minutes', 'first time right: ten minutes'),
    };
    return weigh(answer.note, 'first-answer-due', next, () => {
      before.set(answer.note, card);
      if (card.state === 0) started.set(card.key, answer.at);
      lastGrade.set(card.key, answer.grade);
      cards.set(card.key, next);
    });
  }

  return {
    cards: () => [...cards.values()],
    settings: () => settings,
    newCardsOn: (day: StudyDay) =>
      [...started.values()].filter((at) => at >= day.startsAt && at < day.endsAt).length,
    answer: answered,
    undo(note) {
      const was = before.get(note);
      if (!was || cards.get(was.key)?.head !== note) return weigh(note, 'not-the-last', null);
      return weigh(note, 'undo', was, () => {
        cards.set(was.key, was);
        before.delete(note);
        if (was.state === 0) started.delete(was.key);
      });
    },
    breakIt(how) {
      broken = how;
    },
  };
}
