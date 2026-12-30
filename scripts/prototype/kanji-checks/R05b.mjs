/** R05b · drill-miss-stays-a-miss. Whoever misses a reading in the quick practice and then finds it has a miss in the
 * practice marks, not a pass; and the practice leaves the days of review alone.
 *
 * What a change must give this check: nothing new. The marks are read where they are kept. A miss is a mark whose
 * `outcome` is none of `correct`, `self-match` and `pass`, the three that the app counts as passed. The mark may be made
 * when the question ends: tools/poster-detail-practice.test.mjs wants none between the miss and the right answer.
 * How it could be true for nothing: a practice that keeps no marks at all. So of six questions three are missed, one of
 * them twice, and the others answered at once, and each of the six needs its mark. The learner has cards for some of
 * the kanji; not one of them may change. The box that takes right answers into Review stays as it opens, not pressed. */
import { next, openDrill, press, question } from './drill.mjs';
import { some } from './source.mjs';
import { changedRoots, PRACTICE_KEY, study, wallLearner } from './wall.mjs';

const PASSED = new Set(['correct', 'self-match', 'pass']);
const QUESTIONS = 6;
const MISSES = new Map([
  [1, 1],
  [3, 2],
  [4, 1],
]);

export const check = {
  id: 'R05b',
  needs: 'browser',
  async run(t) {
    const record = wallLearner({ due: '一右雨', growing: '円王音', strong: '下火' });
    const { page } = await openDrill(t, '10級', { record });
    const before = await study(page);
    if (Object.keys(before.srs).length !== Object.keys(record.srs).length)
      throw new Error(`the app holds ${Object.keys(before.srs).length} of the invented cards`);
    const answers = [];
    for (;;) {
      const one = await question(page);
      const wrong = one.choices
        .filter((choice) => choice !== one.answer)
        .slice(0, MISSES.get(one.at) ?? 0);
      for (const choice of wrong) await press(page, choice);
      await press(page, one.answer);
      answers.push({ kanji: one.kanji, missed: wrong.length });
      if (answers.length === QUESTIONS) break;
      await next(page, one.at);
    }
    await page.waitForFunction(
      ([key, many]) =>
        new Set(
          JSON.parse(globalThis.localStorage.getItem(key) ?? '{}').entries?.map(
            (one) => one.target,
          ),
        ).size >= many,
      [PRACTICE_KEY, answers.length],
    );
    const marks = await page.evaluate(
      (key) => JSON.parse(globalThis.localStorage.getItem(key)).entries,
      PRACTICE_KEY,
    );
    const seals = await page.evaluate(
      (list) => {
        const { data } = globalThis.__BUNKI_POSTER__;
        return list.filter((one) => data.byChar.get(one).skillEvidence?.reading);
      },
      answers.map(({ kanji }) => kanji),
    );
    const after = await study(page);
    await t.shot(page);

    const missed = answers.filter((one) => one.missed);
    if (answers.length < QUESTIONS || missed.length !== MISSES.size)
      throw new Error(`${answers.length} questions, ${missed.length} of them missed`);
    const of = (kanji) => marks.filter((one) => one.target === kanji);
    const faults = [];
    const turned = missed.filter(({ kanji }) => of(kanji).some((one) => PASSED.has(one.outcome)));
    if (turned.length)
      faults.push(
        `${turned.length} of ${missed.length} missed answers are kept as passed: ${some(turned.map(({ kanji }) => `${kanji} as ${of(kanji)[0].outcome}`))}`,
      );
    const sealed = missed.filter(
      ({ kanji }) => seals.includes(kanji) && !turned.some((one) => one.kanji === kanji),
    );
    if (sealed.length)
      faults.push(`the Wall shows ${some(sealed.map(({ kanji }) => kanji))} as read after a miss`);
    const unsaid = answers.filter(
      (one) => !one.missed && !of(one.kanji).some((mark) => PASSED.has(mark.outcome)),
    );
    if (unsaid.length)
      faults.push(`right at once, and not kept so: ${some(unsaid.map(({ kanji }) => kanji))}`);
    const touched = changedRoots(before, after);
    if (touched.length) faults.push(`the study record changed: ${touched.join(', ')}`);
    return {
      ok: !faults.length,
      saw: faults.length
        ? faults.join('; ')
        : `${missed.length} missed answers of ${answers.length} are kept as missed, the others as right, and the ${Object.keys(before.srs).length} review cards are as they were`,
    };
  },
};
