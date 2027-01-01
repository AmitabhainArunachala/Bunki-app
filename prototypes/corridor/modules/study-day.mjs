/**
 * The study day, Anki's rule: a day of study runs from 04:00 to 04:00 on the learner's own clock, never from midnight and
 * never by UTC. Anki counts the days since a card's last review this way (rslib scheduler/timing.rs, `rollover` 4 by
 * default), and so do its queue and its daily limits. A sitting that runs past midnight is still one day; an answer in the
 * evening and one the next morning are a day apart.
 *
 * Pure: no storage, no imports, no ambient clock beyond a default argument. The month of seals on Me asks this file, since
 * its seals are filed by the study day. Article dates and file names keep the calendar's own midnight.
 */
export const DAY_STARTS_AT_HOUR = 4;
const HOUR = 3_600_000;
const pad = (n) => String(n).padStart(2, '0');
const calendarKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** `now` on a wall clock set back by the hours before the study day starts: its calendar date is the study day's date */
export const studyClock = (now = new Date()) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() - DAY_STARTS_AT_HOUR, now.getMinutes(), now.getSeconds(), now.getMilliseconds());

/** the study day `now` belongs to, 'YYYY-MM-DD' */
export const studyDayKey = (now = new Date()) => calendarKey(studyClock(now));

/** the study day `back` days before `now`'s, by the calendar (a day may be 23 or 25 hours long) */
export function studyDayKeyBefore(back, now = new Date()) {
  const at = studyClock(now);
  return calendarKey(new Date(at.getFullYear(), at.getMonth(), at.getDate() - back));
}

/** the last millisecond of `now`'s study day (epoch ms) */
export function endOfStudyDay(now = new Date()) {
  const at = studyClock(now);
  return new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1, DAY_STARTS_AT_HOUR).getTime() - 1;
}

/** the [from, to) epoch-ms bounds of `now`'s study day, 04:00 to the next 04:00 by the local clock */
export function studyDayRange(now = new Date()) {
  const at = studyClock(now);
  return [new Date(at.getFullYear(), at.getMonth(), at.getDate(), DAY_STARTS_AT_HOUR).getTime(), endOfStudyDay(now) + 1];
}

/** ms to add to an instant so that its UTC date is its study day, by the clock in force at `now`. FSRS counts whole UTC
 * dates (ts-fsrs dateDiffInDays); an instant moved by this counts study days instead */
export const studyDayShift = (now = new Date()) => -now.getTimezoneOffset() * 60_000 - DAY_STARTS_AT_HOUR * HOUR;
