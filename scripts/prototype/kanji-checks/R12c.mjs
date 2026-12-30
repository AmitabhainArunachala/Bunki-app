/** R12c · undo-chip-clear-of-the-card. The button that takes the last grade back never lies over the words of the card.
 *
 * The words of the card are what stands on its paper, and the line at its head: how many cards are left, or the clock of
 * a timed sitting. On the paper alone the button has never been seen to lie; it lies on that line.
 * What a change must give this check: the button keeps its class `.review-undo` or its words ("undo last grade",
 * ひとつ戻す), the card its class `.review-face`, the count `.anki-counts` and the clock `#focus-clock`. A count or a clock
 * that is gone, or stands elsewhere, is no fault.
 * How it could be true for nothing, and what stands against that: with no grade given there is no button. So a first card
 * is answered, and the button has to be seen and pressable. The front and the back of the next cards are looked at, a
 * long one among them, in the ordinary review and in the timed sitting, and also when the page is scrolled as far as it
 * goes: a button that stays while the card moves can lie over it then. */
/* global NodeFilter, document, getComputedStyle, innerHeight, scrollTo */
import { answerCard, canBePressed, startKanjiSitting, startReview, turnCard } from './lib.mjs';
import { learner } from './learner.mjs';

const KANJI = '日生上行';

/** The words of the card that lie under the button, at the top of the page and at its end. */
async function under(page) {
  const undo = page
    .locator('.review-undo')
    .or(page.getByRole('button', { name: /undo last grade|ひとつ戻す/iu }))
    .first();
  await undo.waitFor({ state: 'visible' });
  const at = async () =>
    page.evaluate(
      async (chip) => {
        await Promise.all(
          document.getAnimations().map((one) => {
            const { iterations = 1 } = one.effect?.getTiming() || {};
            return iterations === Infinity ? null : one.finished.catch(() => {});
          }),
        );
        const box = chip.getBoundingClientRect();
        const nodes = [];
        for (const [name, part] of [
          ['the card', '.review-face'],
          ['the count of cards left', '.anki-counts'],
          ['the clock', '#focus-clock'],
        ]) {
          const root = document.querySelector(part);
          if (!root) continue;
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) nodes.push([name, walker.currentNode]);
        }
        const hit = [];
        let texts = 0;
        for (const [name, node] of nodes) {
          if (!node.nodeValue.trim() || chip.contains(node)) continue;
          if (getComputedStyle(node.parentElement).visibility === 'hidden') continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
          if (!rects.length) continue;
          if (name === 'the card') texts += 1;
          if (
            rects.some(
              (r) =>
                r.left < box.right &&
                box.left < r.right &&
                r.top < box.bottom &&
                box.top < r.bottom,
            )
          )
            hit.push(`${name} ("${node.nodeValue.trim().slice(0, 24)}")`);
        }
        return { texts, hit, end: document.documentElement.scrollHeight - innerHeight };
      },
      await undo.elementHandle(),
    );
  await page.evaluate(() => scrollTo(0, 0));
  const top = await at();
  if (!top.texts) throw new Error('no words were found on the review card');
  if (!(await canBePressed(undo))) throw new Error('the undo button cannot be pressed');
  const hit = [...top.hit];
  for (let y = 40; y <= top.end; y += 40) {
    await page.evaluate((to) => scrollTo(0, to), y);
    hit.push(...(await at()).hit);
  }
  await page.evaluate(() => scrollTo(0, 0));
  return hit;
}

export const check = {
  id: 'R12c',
  needs: 'browser',
  async run(t) {
    const faults = [];
    let looked = 0;
    for (const timed of [false, true]) {
      const { page } = await t.open({
        go: timed ? '?room=dojo' : '?room=tray',
        record: learner({ due: KANJI }),
      });
      if (timed) await startKanjiSitting(page);
      else await startReview(page);
      await turnCard(page);
      await answerCard(page);
      for (let i = 0; i < 3; i++) {
        const ch = (await page.locator('.review-front').first().innerText()).trim();
        for (const side of ['front', 'back']) {
          if (side === 'back') await turnCard(page);
          const hit = await under(page);
          looked += 1;
          if (hit.length)
            faults.push({
              where: timed ? 'in the timed sitting' : 'in the review',
              what: `${hit[0]} on the ${side} of ${ch}`,
            });
          if (!i) await t.shot(page, `${timed ? 'timed' : 'review'}-${side}`);
        }
        if (i < 2) await answerCard(page);
      }
    }
    const first = faults.filter((one, i) => faults.findIndex((o) => o.where === one.where) === i);
    return {
      ok: !faults.length,
      saw: faults.length
        ? `the undo button lies over ${first.map(({ where, what }) => `${what} ${where}`).join(' and over ')} (${faults.length} of ${looked} sides)`
        : `the undo button lies over no word of the card, its count or its clock on ${looked} sides`,
    };
  },
};
