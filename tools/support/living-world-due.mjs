import { readFileSync } from 'node:fs';
import { URL } from 'node:url';

import * as core from '../../prototypes/corridor/vendor/shared-study-engine/client/vendor/srs-core.mjs';
import * as fsrs from '../../prototypes/corridor/vendor/shared-study-engine/client/vendor/ts-fsrs.mjs';

const pin = JSON.parse(
  readFileSync(
    new URL(
      '../../prototypes/corridor/vendor/shared-study-engine/client/vendor/fsrs-pin.json',
      import.meta.url,
    ),
    'utf8',
  ),
);

// A card that is already due clears decideReview's not-due gate, so the only thing left to
// vary is the attempt itself: its answer and help earn credit (or lose it) on their own.
export function dueDecision(evidence) {
  const scheduler = core.createScheduler(fsrs, pin);
  const start = new Date('2026-10-10T09:00:00Z');
  let card = fsrs.createEmptyCard(start);
  for (const offset of [0, 600000]) {
    card = scheduler.next(card, new Date(start.getTime() + offset), 3).card;
  }
  const now = new Date(card.due.getTime() + 60 * 60e3);
  return core.decideReview(evidence, card, { now });
}
