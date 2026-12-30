/** V03 · kanji-sitting-ends-with-a-summary. When a kanji-only sitting is over, the screen says how many kanji the learner
 * answered and leads back into the app.
 *
 * What a change must give this check: on the closing screen the number of different kanji stands beside the word kanji
 * ("12 kanji", 漢字 12 字, 12 字). A number of reviews is another number: a kanji answered twice is one kanji.
 * How it could be true for nothing, and what stands against that: the number could be fixed, or count grades. The first
 * card is answered "again" and comes back, so the two counts differ. The way back is pressed, and a room with something
 * in it has to stand there. After it an ordinary review is started, and the strip of the timed sitting may
 * not stand over it. The sitting's five minutes are not waited for: the page's clock is put forward. */
/* global document */
import { answerCards, comes, openReviewHome, startKanjiSitting, startReview } from './lib.mjs';
import { learner } from './learner.mjs';

/** Every number that the text calls a number of kanji. */
const kanjiNumbers = (text) =>
  [
    ...text.matchAll(
      /(\d+)\s+(?:\w+\s+)?(?:kanji|characters?)\b|(?:kanji|漢字)\D{0,12}(\d+)|(\d+)\s*(?:つの漢字|字)/giu,
    ),
  ].map((found) => Number(found[1] ?? found[2] ?? found[3]));

export const check = {
  id: 'V03',
  needs: 'browser',
  async run(t) {
    const { page, press } = await t.open({
      go: '?room=dojo',
      record: learner({ due: '日月火', dueWords: ['学校'] }),
    });
    await press(page.locator('.focus-chip', { hasText: /^\s*5/u }));
    await startKanjiSitting(page);
    const fronts = await answerCards(page, 2, (i) => (i ? 'good' : 'again'));
    await page.evaluate(() => {
      const Real = Date;
      const ahead = 6 * 60_000;
      globalThis.Date = new Proxy(Real, {
        construct: (target, args) =>
          args.length ? new target(...args) : new target(target.now() + ahead),
        get: (target, key) =>
          key === 'now' ? () => target.now() + ahead : Reflect.get(target, key),
      });
    });
    // the app looks at its clock about once a second, and may take the card away then
    await comes(
      page,
      () =>
        /complete|おわり|終わり/iu.test(document.querySelector('.focus-hud')?.innerText || '') ||
        !document.querySelector('#reveal'),
    );
    fronts.push(...(await answerCards(page, 60)));
    if (await page.locator('#reveal').count())
      throw new Error(`the sitting did not end after ${fronts.length} cards`);
    const kanji = new Set(fronts).size;
    const over = `after ${fronts.length} cards with ${kanji} kanji`;
    await comes(page, () => document.querySelector('#app main')?.innerText.trim(), null, 5_000);
    const text = (await page.locator('#app main').first().innerText()).replace(/\s+/gu, ' ').trim();
    await t.shot(page);
    if (text.length < 10) return { ok: false, saw: `${over} the screen is empty` };
    const named = kanjiNumbers(text);
    // the closing screen's own way back, not the Back of the bar above it, which every screen has
    const back = page
      .locator('#app main')
      .locator('button:visible, a:visible')
      .filter({ hasText: /\b(?:back|return|done|close)\b|戻|閉じ|へ$|終/iu })
      .first();
    if (!(await back.count())) return { ok: false, saw: `${over} the screen has no way back` };
    const says = (await back.innerText()).replace(/\s+/gu, ' ').trim();
    await back.tap();
    const room = await comes(
      page,
      () =>
        document.body.dataset.view !== 'review' &&
        (document.querySelector('#app main') || document.querySelector('#app')).innerText.trim()
          .length > 40,
      null,
      10_000,
    );
    if (!room) return { ok: false, saw: `${over} "${says}" leads to an empty screen` };
    // the ordinary review of the word that waits: nothing of the timed sitting may be left in it
    await openReviewHome(page);
    await startReview(page);
    const left = await page.locator('.focus-hud:visible').count();
    if (!named.includes(kanji) || named.some((n) => n !== kanji && n === fronts.length))
      return {
        ok: false,
        saw: `${over} the screen names no number of kanji: "${text.slice(0, 90)}"`,
      };
    if (left)
      return {
        ok: false,
        saw: `${over} "${says}" leaves the timed sitting on: its strip stands over the next ordinary review`,
      };
    return {
      ok: true,
      saw: `${over} the screen names ${kanji} kanji, and "${says}" leads back and ends the sitting`,
    };
  },
};
