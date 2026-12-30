/** Invented learners for the browser rows. Nothing here comes from a real record. The shapes are the ones the app's own
 * reader accepts: a saved row `{ t, id, label, ts, started }`, and a card in `srs` under `<t>:<id>`. */
import '../../../tools/one-clock.mjs';

const DAY = 24 * 3600e3;

/** A card answered `ago` days before its due date, which lies `late` days in the past (or, negative, in the future). */
function reviewCard(now, late, ago = 5) {
  return {
    due: new Date(now - late * DAY).toISOString(),
    stability: ago,
    difficulty: 5,
    elapsed_days: 0,
    scheduled_days: ago,
    learning_steps: 0,
    reps: 3,
    lapses: 0,
    state: 2,
    last_review: new Date(now - (late + ago) * DAY).toISOString(),
  };
}

const items = (list, t) => [...list].map((one) => (typeof one === 'string' ? { t, id: one } : one));

/** A learner's record.
 *  due        kanji whose review day has come
 *  later      kanji with a review day in ten days
 *  fresh      kanji started and never yet answered (a new card)
 *  saved      kanji saved and not started: no card, nothing waits
 *  resting    kanji whose day has come but which the learner let rest
 *  dueWords, freshWords   the same for words
 *  more       other roots of the record, laid over it */
export function learner({
  due = '',
  later = '',
  fresh = '',
  saved = '',
  resting = '',
  dueWords = [],
  freshWords = [],
  more = {},
} = {}) {
  const now = Date.now();
  const taken = [];
  const srs = {};
  const suspended = {};
  const add = (row, card, started = true) => {
    const ts = now - 30 * DAY + taken.length * 1000;
    taken.push({ ...row, label: row.id, ts, ...(started ? { started: ts } : {}) });
    if (card) srs[`${row.t}:${row.id}`] = card;
  };
  items(due, 'kanji').forEach((row, i) => add(row, reviewCard(now, 2 + i / 100)));
  items(later, 'kanji').forEach((row) => add(row, reviewCard(now, -10, 20)));
  items(fresh, 'kanji').forEach((row) => add(row, null));
  items(saved, 'kanji').forEach((row) => add(row, null, false));
  items(resting, 'kanji').forEach((row) => {
    add(row, reviewCard(now, 3));
    suspended[`kanji:${row.id}`] = now - DAY;
  });
  items(dueWords, 'word').forEach((row, i) => add(row, reviewCard(now, 1 + i / 100)));
  items(freshWords, 'word').forEach((row) => add(row, null));
  return { v: 1, taken, srs, suspended, revlog: [], obslog: [], stats: {}, lists: {}, ...more };
}
