/** R12a · review-face-reading-once. The back of a kanji card in the review names each reading one time.
 *
 * Two readings are the same when only a hyphen parts them: び and -び are read the same, the hyphen says that a word
 * stands before it. ひ and び are two readings, and な.み is another entry than なみ.
 * What a change must give this check: the lines keep beginning with "On readings" and "Kun readings".
 * How it could be true for nothing, and what stands against that: a card that shows no readings, or only some, repeats
 * none. So every reading the app's own data gives the kanji has to be on the card, hyphens aside. */
/* global fetch */
import { answerCard, readingLines, startReview, turnCard } from './lib.mjs';
import { learner } from './learner.mjs';

const KANJI = '日人方生';

export const check = {
  id: 'R12a',
  needs: 'browser',
  async run(t) {
    const { page } = await t.open({ go: '?room=tray', record: learner({ due: KANJI }) });
    await startReview(page);
    const plain = (reading) => reading.replace(/[-‐－]/gu, '');
    const twice = [];
    const lost = [];
    for (let i = 0; i < KANJI.length; i++) {
      const ch = (await page.locator('.review-front').first().innerText()).trim();
      if (!KANJI.includes(ch)) throw new Error(`the review shows ${ch}, which was not waiting`);
      await turnCard(page);
      const lines = await readingLines(page);
      const shown = lines.flatMap(({ readings }) => readings);
      if (!shown.length) throw new Error(`no reading was found on the card of ${ch}`);
      const again = shown.filter((one, k) => shown.findIndex((o) => plain(o) === plain(one)) !== k);
      if (again.length) twice.push(`${ch} (${again.join(', ')})`);
      const known = await page.evaluate(async (one) => {
        const data = await (await fetch('data/share_alike/kanji.json')).json();
        const { on = [], kun = [] } = data.kanji[one];
        return [...on, ...kun];
      }, ch);
      if (!known.length) throw new Error(`the data has no reading for ${ch}`);
      if (known.some((one) => !shown.some((o) => plain(o) === plain(one)))) lost.push(ch);
      if (!i) await t.shot(page);
      if (i < KANJI.length - 1) await answerCard(page);
    }
    return {
      ok: !twice.length && !lost.length,
      saw: twice.length
        ? `the review card names a reading twice for ${twice.join('; ')}`
        : lost.length
          ? `the review card leaves out readings of ${lost.join(', ')}`
          : `the review cards of ${[...KANJI].join(' ')} name each of their readings once`,
    };
  },
};
