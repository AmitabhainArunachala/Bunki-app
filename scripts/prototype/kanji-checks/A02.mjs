/** A02 · address-keeps-its-place. Whoever reloads the kanji address, or comes back from a kanji page opened there, stands
 * at the Wall again. Whoever has left the Wall and gone on to another tab stands at that tab after a reload.
 *
 * What a change must give this check: the address of row A01, and the Wall's own button to a kanji's page
 * (`data-act="open-page"`).
 * How it could be true for nothing, and what stands against that: a reload that shows the first screen with the Wall's
 * address, or a Back that leaves the app. So the Wall has to cover the phone after the reload, and the page that opens
 * has to be the page of the kanji that was pressed. And an address that stays in the bar for good would bring the Wall
 * back wherever the learner is, so the last step goes to Words and reloads there. */
/* global document, history */
import { ADDRESS, openAddress } from './A01.mjs';
import { comes, leaveWall, wallShows } from './lib.mjs';
import { pressWall } from './wall.mjs';

export const check = {
  id: 'A02',
  needs: 'browser',
  async run(t) {
    const { page, press, instead } = await openAddress(t);
    if (instead) return { ok: false, saw: `${instead}, so there is no place to keep` };
    await page.reload({ waitUntil: 'load' });
    if (!(await wallShows(page, 30_000)))
      return { ok: false, saw: `a reload at ${ADDRESS} shows the Wall no more` };
    const kanji = await pressWall(page);
    if (!kanji) throw new Error('a press on the Wall opened no kanji');
    await page.locator('#bunki-poster-root [data-act="open-page"]').tap();
    const shown = await comes(
      page,
      (one) => {
        const sheet = document.querySelector('#sheet');
        return !!sheet?.getClientRects().length && sheet.innerText.includes(one);
      },
      kanji,
    );
    if (!shown) throw new Error(`the page of ${kanji} did not open from the Wall`);
    await page.evaluate(() => history.back());
    if (!(await wallShows(page)))
      return {
        ok: false,
        saw: `Back from the page of ${kanji} does not lead to the Wall it was opened from`,
      };
    await t.shot(page);
    await leaveWall(page);
    await press('#tab-words');
    const onWords = () => document.body.dataset.view === 'search';
    if (!(await comes(page, onWords))) throw new Error('Words did not open after the Wall');
    await page.reload({ waitUntil: 'load' });
    if (!(await comes(page, onWords, null, 30_000)) || (await wallShows(page, 5_000)))
      return {
        ok: false,
        saw: 'whoever has left the Wall and reloads on Words does not stand on Words',
      };
    return {
      ok: true,
      saw: `after a reload the Wall stands at ${ADDRESS} again, Back from the page of ${kanji} leads to it, and a reload on Words stays on Words`,
    };
  },
};
