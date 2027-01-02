/**
 * The one door to the scheduler for every Bunki surface: the saved-word review, the deck player, the context deck, your
 * own texts, and the worlds, quests and courses that report through the review hook.
 *
 * It is the vendored schedule owner (srs-core.mjs) and the vendored FSRS-6 (ts-fsrs 5.4.1) unchanged, with Anki's rules
 * around them where those two differ from Anki. The memory formula is FSRS's own and is not touched here. What is added:
 *
 *   1. The study day. ts-fsrs counts whole UTC dates between two reviews, so in Japan its day turns at 09:00: two answers
 *      ten minutes apart could count as a day, and an evening and the next morning as none. Anki counts days of the
 *      learner's own clock from 04:00 (study-day.mjs). The queue, the due gate, the daily limits and "answered today" ask
 *      the same day, so a card is never offered on a day FSRS does not count.
 *   2. The learning steps. Hard on the first step waits the average of the first two (5½ minutes for 1m 10m), on a later
 *      step it repeats that step; a card whose step no longer exists (the learner chose a pace with fewer steps) stays on
 *      the last one instead of graduating; Easy leaves learning at least a day after Good would (Anki rslib
 *      scheduler/states/steps.rs, learning.rs, relearning.rs).
 *   3. The intervals of a known card. A remembered card whose new interval would come out a little shorter than its last one
 *      (within the spread Anki allows, 1 day and up) keeps the last one, Good is at least a day after Hard and Easy a day
 *      after Good, and the longest interval holds for every answer (review.rs, fuzz.rs).
 *
 * Checked number by number against Anki 26.11's own engine: tools/fixtures/anki/ and tools/srs-anki-parity.test.mjs.
 * No surface may build a scheduler, or decide a due date, any other way: tools/srs-one-engine.test.mjs.
 */
import * as core from '../vendor/shared-study-engine/client/vendor/srs-core.mjs';
import { endOfStudyDay, studyClock, studyDayKey, studyDayShift } from './study-day.mjs';

export * from '../vendor/shared-study-engine/client/vendor/srs-core.mjs';

const DAY = 86_400_000;
const [AGAIN, HARD, GOOD, EASY] = [1, 2, 3, 4];
const GRADES = [AGAIN, HARD, GOOD, EASY];
const UNIT = { m: 60, h: 3600, d: 86_400 };
const seconds = (step) => Number.parseFloat(step) * UNIT[step.at(-1)];
const time = (value) => (value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(value));
const moved = (value, by) => (value == null ? undefined : new Date(time(value) + by));

/** Anki's wait on a learning or relearning step, in seconds (steps.rs: again, hard, good) */
function stepSeconds(steps, index, grade) {
  if (grade === AGAIN) return steps[0];
  if (grade === GOOD) return steps[index + 1];
  if (index > 0) return steps[index];
  return steps.length > 1 ? (steps[0] + steps[1]) / 2 : Math.min(steps[0] * 1.5, steps[0] + 86_400);
}

/** Anki's floor under a remembered card's new interval (fuzz.rs minimum_review_fuzz_interval): past the last interval when
 * the new one is longer, the last interval itself when it lies within the new one's spread, else none */
function shortestReview(interval, last, longest) {
  if (Math.round(interval) > last) return last + 1;
  return last <= Math.min(longest, spreadEnd(Math.min(Math.max(interval, 1), longest))) ? last : 0;
}
/** the far end of Anki's spread around an interval: 1 day, plus a share of the days from 2.5, 7 and 20 on (fuzz.rs) */
function spreadEnd(interval) {
  if (interval < 2.5) return Math.round(interval);
  const share = (from, to, factor) => factor * Math.max(0, Math.min(interval, to) - from);
  return Math.round(interval + 1 + share(2.5, 7, 0.15) + share(7, 20, 0.1) + share(20, Infinity, 0.05));
}

/** Anki's rules around one ts-fsrs scheduler. `shift(at)`: ms from an instant to its study day's UTC date. */
function withAnkiDays(fsrs, shift) {
  const { parameters } = fsrs;
  const longest = parameters.maximum_interval;
  const learningSteps = Array.from(parameters.learning_steps, seconds);
  const relearningSteps = Array.from(parameters.relearning_steps, seconds);
  const stepsOf = (state) => (state === core.REVIEW || state === core.RELEARNING ? relearningSteps : learningSteps);

  /** the instant priced (never before the card's last review) and the card on the study day's clock, on a step that exists */
  function moment(card, now) {
    const at = core.reviewInstant(card.last_review, now instanceof Date ? now : new Date(now));
    const by = shift(at);
    const steps = stepsOf(card.state);
    const index = card.state === core.REVIEW || card.state === core.NEW ? 0 : Math.min(card.learning_steps || 0, Math.max(0, steps.length - 1));
    return { at, by, steps, index, card: { ...card, learning_steps: index, due: moved(card.due, by), last_review: moved(card.last_review, by) } };
  }
  /** the days each passing answer waits, from FSRS's own stabilities: { 2: Hard, 3: Good, 4: Easy } */
  function intervals(all, m) {
    const wanted = (grade) => all[grade].card.stability * fsrs.interval_modifier;
    const kept = (interval, least) => Math.min(longest, Math.max(Math.round(interval), least));
    if (m.card.state !== core.REVIEW) {
      const [hard, good, easy] = [HARD, GOOD, EASY].map((grade) => kept(wanted(grade), 1));
      return { [HARD]: hard, [GOOD]: good, [EASY]: kept(easy, good + 1) };
    }
    const last = m.card.scheduled_days;
    const floor = (grade, least) => Math.max(least, shortestReview(wanted(grade), last, longest));
    const hard = kept(wanted(HARD), floor(HARD, 1));
    const good = kept(wanted(GOOD), floor(GOOD, hard + 1));
    return { [HARD]: hard, [GOOD]: good, [EASY]: kept(wanted(EASY), floor(EASY, good + 1)) };
  }
  function answers(card, now) {
    const m = moment(card, now);
    const all = fsrs.repeat(m.card, new Date(m.at.getTime() + m.by));
    const days = intervals(all, m);
    return Object.fromEntries(GRADES.map((grade) => {
      const next = { ...all[grade].card, last_review: new Date(m.at.getTime()) };
      const graduated = next.state === core.REVIEW;
      if (graduated) next.scheduled_days = days[grade];
      next.due = new Date(m.at.getTime() + (graduated ? days[grade] * DAY : stepSeconds(m.steps, m.index, grade) * 1000));
      return [grade, { ...all[grade], card: next, log: { ...all[grade].log, due: moved(all[grade].log.due, -m.by), review: new Date(m.at.getTime()) } }];
    }));
  }

  const studied = Object.create(fsrs);
  studied.repeat = (card, now, handler) => {
    const out = answers(card, now);
    Object.defineProperty(out, Symbol.iterator, { value: function* () { for (const grade of GRADES) yield out[grade]; } });
    return typeof handler === 'function' ? handler(out) : out;
  };
  studied.next = (card, now, grade, handler) => {
    const item = answers(card, now)[grade];
    if (!item) throw new RangeError(`not a grade: ${grade}`);
    return typeof handler === 'function' ? handler(item) : item;
  };
  /** the chance of recall the scheduler itself prices: whole study days since the last review */
  studied.get_retrievability = (card, now = new Date(), format = true) => {
    let recall = 0;
    if (card.state !== core.NEW) {
      const m = moment(card, now);
      const days = Math.floor((m.at.getTime() + m.by) / DAY) - Math.floor(time(m.card.last_review) / DAY);
      recall = fsrs.forgetting_curve(days, Number(card.stability.toFixed(8)));
    }
    return format ? `${(recall * 100).toFixed(2)}%` : recall;
  };
  return studied;
}

/** The scheduler: the pin (data/fsrs-pin.json) with the learner's own policy ({ w, retention, learningSteps }), under
 * Anki's rules. shift: a surface whose record names a fixed zone passes its own; every other uses the device's clock. */
export const createScheduler = (fsrsApi, pin, learner = null, shift = studyDayShift) =>
  withAnkiDays(core.createScheduler(fsrsApi, pin, learner), shift);
/** The scheduler as it was until 2026-12-23 (days turning at 00:00 UTC), kept only to replay grades already given under it
 * by a record that stores its answers and not its dates (your own texts), so no date a learner was given is rewritten. */
export const createUtcDayScheduler = core.createScheduler;

/* ---- the same day for the queue, the due gate and today's answered words: srs-core's own rules on the study day */
export const dayOf = studyDayKey;

/** A backup can contain FSRS's empty card before the first answer. Only a graded card has a schedule. */
export const scheduledCard = (record) => record?.state === core.NEW ? undefined : record;
export const endOfDay = endOfStudyDay;
export const servable = (record, now, options = {}) => core.servable(record, now, { dayEnd: endOfStudyDay(now), ...options });
export const answeredToday = (storage, now) => core.answeredToday(storage, studyClock(now));
export const noteAnswered = (storage, identity, where, now) => core.noteAnswered(storage, identity, where, studyClock(now));
export const reserveAnswered = (storage, identity, where, now) => core.reserveAnswered(storage, identity, where, studyClock(now));
export const releaseAnswered = (storage, identity, where, now) => core.releaseAnswered(storage, identity, where, studyClock(now));
/** srs-core's admission, whose marks are filed under the study day; the surface still gets the real instant */
export async function admitAnswer({ clock = () => new Date(), commit, ...rest }) {
  let now = null;
  const admitted = await core.admitAnswer({
    ...rest,
    clock: () => studyClock((now = clock())),
    commit: (given) => commit({ ...given, now }),
  });
  return admitted.admitted ? { ...admitted, now } : admitted;
}
/** srs-core's decision for a hook's attempt, on the study day */
export function decideReview(evidence, record, { now, dayEnd = endOfStudyDay(now), ...rest } = {}) {
  const by = studyClock(now).getTime() - now.getTime();
  const card = record && { ...record, due: moved(record.due, by), last_review: moved(record.last_review, by) };
  return core.decideReview(evidence, card, { ...rest, now: studyClock(now), dayEnd: dayEnd + by });
}

/* ---- two records of one deck, from two devices or two days */
export const LOG_KEPT = 5000; // as many answers as a deck's log keeps
const answered = (card) => Date.parse(card?.last_review) || 0;
const rowsOf = ({ log }) => (Array.isArray(log) ? log : []).map((row) => JSON.stringify(row));
/** the same card as it was, or answered further since: begun at the same instant, more answers, a last one no earlier. It
 * may be the same instant, for a clock that went back is held at the answer before (reviewInstant). A damaged record holds
 * nothing to lose. */
const cardGoesOn = (now, was) => !was || (!!now && (!was.introducedAt || now.introducedAt === was.introducedAt) &&
  answered(now) >= answered(was) && (now.reps > was.reps || (answered(now) === answered(was) && now.reps === was.reps)));
/** of a card that goes on so: whether it alone shows that no answer is missing. It was not answered since, or that one had
 * only the answer it began with. */
const cardIsWhole = (now, was) => !(was?.reps > 0) || now.reps === was.reps || (was.reps === 1 && !!was.introducedAt);
/** Whether one record of a deck ({ cards, log }) goes on from another, so that every answer of that one is in this one.
 * 'yes'; 'no'; or 'unsure' where nothing can tell it from two devices that went on apart from one shared beginning: in a
 * deck that keeps no log, and where a full log has let go of every row the two may share. */
export function goesOnFrom(now, was) {
  if (!Object.entries(was.cards).every(([id, card]) => cardGoesOn(now.cards[id], card))) return 'no';
  const [mine, theirs] = [rowsOf(now), rowsOf(was)], held = new Set(mine), full = mine.length >= LOG_KEPT;
  const from = theirs.findIndex((row) => held.has(row));
  if (from >= 0) return theirs.slice(full ? from : 0).every((row) => held.has(row)) ? 'yes' : 'no';
  if (theirs.length && !full) return 'no';
  return Object.entries(was.cards).every(([id, card]) => cardIsWhole(now.cards[id], card)) ? 'yes' : 'unsure';
}
