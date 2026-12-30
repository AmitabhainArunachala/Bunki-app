/** V01 · kanji-waiting-row. The Review home says how many kanji wait today, in a row of their own, and says nothing about
 * kanji when none waits.
 *
 * The Review home is where the menu's Review row leads. What a change must give this check: one row there that can be
 * pressed and whose words hold "Kanji" and "waiting", in Japanese 漢字 and 待, and the number and no other number. Its id
 * is free. The row that starts today's whole review keeps its id `#review-start`.
 * How it could be true for nothing, and what stands against that: a count of all saved kanji, or of all started ones,
 * would often look right. So the first learner has kanji that are due, new, for a later day, saved only, and resting,
 * and words beside them. The second has more new kanji than a day takes, and words: there the kanji in the app's own queue
 * of today are the measure. The third has waiting words and no waiting kanji. */
/* global window */
import { canBePressed, openReviewHome, waitingKanjiRows } from './lib.mjs';
import { learner } from './learner.mjs';

/** The rows of the Review home that speak of waiting kanji, and how many cards the app says wait in all. */
async function home(t, { record, lang = 'en' }) {
  const { page } = await t.open({ go: '?room=dojo', lang, record });
  await openReviewHome(page);
  const start = page.locator('#review-start').first();
  const all = Number(/\d+/u.exec(await start.innerText())?.[0] ?? NaN);
  if (!Number.isInteger(all)) throw new Error('the Review home does not say how many cards wait');
  const rows = [];
  const found = waitingKanjiRows(page);
  for (let i = 0; i < (await found.count()); i++) {
    const says = (await found.nth(i).innerText()).replace(/\s+/gu, ' ').trim();
    const numbers = [...new Set(says.match(/\d+/gu) || [])].map(Number);
    rows.push({ says, numbers, live: await canBePressed(found.nth(i)) });
  }
  // the queue the review itself serves today
  const kanji = await page.evaluate(
    () => window.__KAIRO_SRS__.today().keys.filter((key) => key.startsWith('kanji:')).length,
  );
  return { page, all, kanji, rows };
}

export const check = {
  id: 'V01',
  needs: 'browser',
  async run(t) {
    const mixed = {
      ...{ due: '日月火', later: '水木', fresh: '金', saved: '土', resting: '山' },
      dueWords: ['学校', '先生'],
    };
    const wrong = [];
    const judge = (who, { rows }, n) => {
      if (!rows.length) wrong.push(`${who} there is no row for the ${n} waiting kanji`);
      else if (rows.length > 1) wrong.push(`${who} ${rows.length} rows speak of waiting kanji`);
      else if (rows[0].numbers.length !== 1 || rows[0].numbers[0] !== n)
        wrong.push(`${who} the row says "${rows[0].says}" and ${n} kanji wait`);
      else if (!rows[0].live) wrong.push(`${who} the row "${rows[0].says}" cannot be pressed`);
    };

    const first = await home(t, { record: learner(mixed) });
    if (first.all !== 6 || first.kanji !== 4)
      throw new Error(`the app counts ${first.all} waiting cards, ${first.kanji} of them kanji`);
    judge('with 3 due and 1 new kanji', first, 4);
    await t.shot(first.page);
    if (!first.rows.length)
      return {
        ok: false,
        saw: `the Review home says "6 waiting" and has no row for the 4 kanji among them`,
      };

    const japanese = await home(t, { record: learner(mixed), lang: 'ja' });
    judge('in Japanese', japanese, 4);

    const many = '一二三四五六七八九十百千上下左右中大小月火水木金土目耳口手足';
    const second = await home(t, {
      record: learner({ due: '日人', fresh: many, dueWords: ['学校', '先生'] }),
    });
    if (second.kanji >= [...many].length + 2 || second.kanji === second.all)
      throw new Error('the day takes every new kanji');
    judge(`with ${[...many].length} new kanji`, second, second.kanji);

    const none = await home(t, {
      record: learner({ ...mixed, due: '', fresh: '' }),
    });
    if (none.all !== 2) throw new Error(`the app counts ${none.all} waiting cards, not 2`);
    if (none.rows.length)
      wrong.push(`with no waiting kanji the row "${none.rows[0].says}" stands there`);
    return {
      ok: !wrong.length,
      saw: wrong.length
        ? wrong.join('; ')
        : `the Review home says "${first.rows[0].says}" for 4 waiting kanji, ${second.kanji} where the day's limit holds, and nothing for none`,
    };
  },
};
