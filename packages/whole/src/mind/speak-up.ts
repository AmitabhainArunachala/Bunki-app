import type { Id, Ms, NoteId } from '../core/types';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export const SPEAK_UP = {
  gap: 10 * MINUTE,
  aDay: 10,
  helpTakes: 2 * MINUTE,
  /** how long a kind stays quiet after one refusal, after two; after three it's off until switched on */
  quiet: [7 * DAY, 30 * DAY],
} as const;

export interface OfferState {
  /** the kind of line, such as "a word that keeps slipping" */
  kind: Id;
  /** the note in the record that gives the reason */
  reason?: NoteId;
  justFinished: boolean;
  somethingOpen: boolean;
  /** when the mind last spoke up by itself */
  lastAt: Ms | null;
  today: number;
  /** when this kind was turned down, oldest first; not answering is no refusal */
  refused: Ms[];
  /** the learner switched this kind on again after that time */
  switchedOnAt?: Ms;
  help: { ready: boolean; checked: boolean; takes: Ms };
}

export type NotNow =
  | 'no reason in the record'
  | 'in the middle of something'
  | 'spoke up too recently'
  | 'this kind was turned down'
  | 'the help is not ready';

/** All five have to hold. Code checks them; the mind is not asked. */
export function mayOffer(state: OfferState, now: Ms): { may: boolean; notNow: NotNow[] } {
  const notNow: NotNow[] = [];
  if (!state.reason) notNow.push('no reason in the record');
  if (!state.justFinished || state.somethingOpen) notNow.push('in the middle of something');
  if ((state.lastAt !== null && now - state.lastAt < SPEAK_UP.gap) || state.today >= SPEAK_UP.aDay)
    notNow.push('spoke up too recently');
  if (turnedDown(state, now)) notNow.push('this kind was turned down');
  if (!state.help.ready || !state.help.checked || state.help.takes >= SPEAK_UP.helpTakes)
    notNow.push('the help is not ready');
  return { may: notNow.length === 0, notNow };
}

function turnedDown(state: OfferState, now: Ms): boolean {
  const since = state.switchedOnAt ?? -Infinity;
  const refused = state.refused.filter((at) => at > since);
  const last = refused[refused.length - 1];
  if (last === undefined) return false;
  if (refused.length >= 3) return true;
  const quiet = refused.length === 2 ? SPEAK_UP.quiet[1] : SPEAK_UP.quiet[0];
  return now - last < quiet;
}
