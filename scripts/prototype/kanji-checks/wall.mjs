/** The Wall and its Atelier for the browser rows: the way in, and an invented record to stand behind it. */
import { setTimeout as delay } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { readAppRecord } from '../../../prototypes/corridor/tools/record-test-support.mjs';
import '../../../tools/one-clock.mjs';

const DAY = 24 * 3600e3;
export const PRACTICE_KEY = 'bunki.poster.practice.v1';

/** An invented learner's record, made today or so many days ago with no answer given since. Each group holds kanji:
 *  due       their review day has come; they come back after six days (dueLearning: after one, dueStrong: after sixty)
 *  learning  answered once, back tomorrow
 *  growing   back in eight days
 *  strong    back in sixty days
 *  resting   the learner let them rest
 *  started   in Review and never answered yet
 *  saved     saved, not in Review */
export function wallLearner(groups, daysAgo = 0) {
  const now = Date.now() - daysAgo * DAY;
  const cards = {
    due: [6, -1],
    dueLearning: [1, -1],
    dueStrong: [60, -1],
    learning: [1, 1],
    growing: [8, 8],
    strong: [60, 60],
    resting: [6, -1],
  };
  const record = { v: 1, taken: [], srs: {}, suspended: {}, revlog: [], obslog: [], stats: {} };
  for (const [group, kanji] of Object.entries(groups))
    for (const id of kanji) {
      const ts = now - 90 * DAY + record.taken.length * 1000;
      record.taken.push({
        t: 'kanji',
        id,
        label: id,
        ts,
        ...(group === 'saved' ? {} : { started: ts }),
      });
      if (group === 'resting') record.suspended[`kanji:${id}`] = now - DAY;
      if (!cards[group]) continue;
      const [days, until] = cards[group];
      record.srs[`kanji:${id}`] = {
        due: new Date(now + until * DAY).toISOString(),
        stability: days,
        difficulty: 5,
        elapsed_days: 0,
        scheduled_days: days,
        learning_steps: 0,
        reps: 3,
        lapses: 0,
        state: 2,
        last_review: new Date(now + (until - days) * DAY).toISOString(),
      };
    }
  return record;
}

/** Opens the app and, over it, the Wall as its doors do. */
export async function openWall(t, options = {}) {
  const opened = await t.open(options);
  const { page } = opened;
  await page.waitForFunction(() => globalThis.__BUNKI_POSTER__, null, { timeout: 60_000 });
  await page.evaluate(() => globalThis.__BUNKI_POSTER__.open());
  await page.locator('#bunki-poster-root [data-el="search"]').waitFor({ state: 'visible' });
  const english = await page.evaluate(() => globalThis.document.body.classList.contains('ui-bi'));
  if (english === (options.lang === 'ja'))
    throw new Error(`the app stands in ${english ? 'English' : 'Japanese'}`);
  return opened;
}

/** Opens the Atelier for one kanji, through the Wall's own door for it. */
export async function openAtelier(page, kanji) {
  await page.evaluate((ch) => globalThis.__BUNKI_POSTER__.openPractice(ch), kanji);
  await page.locator('.kp-at-overlay').waitFor({ state: 'visible' });
  await page.locator('.kp-at-kpick-k', { hasText: kanji }).waitFor({ state: 'visible' });
}

/** The study record as it lies on the device, read once it has been the same for a third of a second: the app writes a
 * change a moment after it was made. It lies in a store of its own; the copy in localStorage is only read when an old
 * record is taken over. */
export async function study(page) {
  let was = await readAppRecord(page);
  for (;;) {
    await delay(330);
    const now = await readAppRecord(page);
    if (isDeepStrictEqual(now, was)) return now;
    was = now;
  }
}

/** The roots of the record that a review or a saved kanji writes and that these two records do not have in common. */
export const changedRoots = (before, after) =>
  ['srs', 'revlog', 'suspended', 'taken', 'stats'].filter(
    (root) => !isDeepStrictEqual(before[root], after[root]),
  );

/** Presses one place of the open Wall as a finger does and gives the kanji whose panel opens, or null. The gap between two
 * kanji answers nothing, so a press without an answer is made again a little beside. */
export async function pressWall(page, across = 0.3, down = 0.3) {
  const box = await page.locator('.kp-canvas:visible').first().boundingBox();
  for (const [right, low] of [
    [0, 0],
    [9, 0],
    [0, 9],
    [9, 9],
  ]) {
    await page.touchscreen.tap(box.x + box.width * across + right, box.y + box.height * down + low);
    const kanji = await page
      .waitForFunction(
        () => {
          const panel = globalThis.document.querySelector('[data-el="detail"]:not(.is-hidden)');
          return panel?.getClientRects().length ? panel.dataset.glyph || null : null;
        },
        null,
        { timeout: 3_000 },
      )
      .then(
        (found) => found.jsonValue(),
        () => null,
      );
    if (kanji) return kanji;
  }
  return null;
}
