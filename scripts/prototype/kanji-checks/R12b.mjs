/** R12b · review-face-no-empty-line. A kanji that has only on readings, or only kun readings, shows no line for the other
 * kind on its review card.
 *
 * What a change must give this check: the lines keep beginning with "On readings" and "Kun readings".
 * How it could be true for nothing, and what stands against that: a card without any readings has no empty line either,
 * and neither has a kanji with both kinds. So four kanji with one kind only are turned, and each has to show the line for
 * the kind it has. */
import { answerCard, readingLines, startReview, turnCard } from './lib.mjs';
import { learner } from './learner.mjs';

/** 駅 and 央 have no kun reading, 畑 and 込 no on reading. */
const KANJI = '駅央畑込';

export const check = {
  id: 'R12b',
  needs: 'browser',
  async run(t) {
    const { page } = await t.open({ go: '?room=tray', record: learner({ due: KANJI }) });
    await startReview(page);
    const empty = [];
    for (let i = 0; i < KANJI.length; i++) {
      const ch = (await page.locator('.review-front').first().innerText()).trim();
      if (!KANJI.includes(ch)) throw new Error(`the review shows ${ch}, which was not waiting`);
      await turnCard(page);
      const lines = await readingLines(page);
      const kinds = lines.filter(({ readings }) => readings.length);
      if (!kinds.length) throw new Error(`no reading was found on the card of ${ch}`);
      if (kinds.length === 2)
        throw new Error(`${ch} has both kinds of readings and proves nothing`);
      for (const { says, readings } of lines) if (!readings.length) empty.push(`${ch} (${says})`);
      if (!i) await t.shot(page);
      if (i < KANJI.length - 1) await answerCard(page);
    }
    return {
      ok: !empty.length,
      saw: empty.length
        ? `the review card has a reading line with nothing in it for ${empty.join(', ')}`
        : `the review cards of ${[...KANJI].join(' ')} show only the kind of reading they have`,
    };
  },
};
