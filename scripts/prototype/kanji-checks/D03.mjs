/** D03 · see-on-the-wall. From a kanji's own page one press shows that kanji on the Wall, in the middle; closing the Wall
 * leads back to the same page.
 *
 * What a change must give this check: a button or link on the kanji page with the words "See on the Wall" (in any case)
 * or, in Japanese, words that hold 一覧表 or 壁. The Wall keeps its handle `window.__BUNKI_POSTER__` with `getCamera()` and
 * `zoomToKanji()`: the middle is judged by asking the Wall to go to that kanji and seeing that it was there already.
 * How it could be true for nothing, and what stands against that: the button could open the Wall just as it was left. So
 * three kanji from far-apart places on the Wall are pressed one after the other, and each has to be in the middle. */
/* global document, performance, requestAnimationFrame, window */
import { canBePressed, comes, leaveWall, wallShows } from './lib.mjs';

const KANJI = ['海', '一', '鬱'];

export const check = {
  id: 'D03',
  needs: 'browser',
  async run(t) {
    const { page } = await t.open({ go: `?kanji=${KANJI[0]}` });
    const stands = (ch, timeout) =>
      comes(
        page,
        (one) =>
          document.querySelector('#sheet:not([hidden])')?.innerText.includes(one) &&
          window.__BUNKI_OPEN_ENTRY,
        ch,
        timeout,
      );
    const places = new Set();
    for (const ch of KANJI) {
      if (ch !== KANJI[0])
        await page.evaluate((one) => window.__BUNKI_OPEN_ENTRY.open('kanji', one), ch);
      if (!(await stands(ch, 15_000))) throw new Error(`the page of ${ch} did not open`);
      const door = page
        .locator('#sheet')
        .locator('button, a')
        .filter({ hasText: /see on the wall|一覧表|壁/iu })
        .first();
      if (!(await door.count()))
        return { ok: false, saw: `the page of ${ch} has no control "See on the Wall"` };
      if (!(await canBePressed(door)))
        return { ok: false, saw: `"See on the Wall" on the page of ${ch} cannot be pressed` };
      const page1 = await page.locator('#sheet').innerText();
      await door.tap();
      if (!(await wallShows(page)))
        return { ok: false, saw: `"See on the Wall" on the page of ${ch} opens no Wall` };
      // The Wall draws itself once more when its later files are there, and the camera may still be on its way. It has arrived when it aims at the same place for half a second and has had time to.
      const aim = () =>
        page.evaluate(() => {
          const { x, y, zoom } = window.__BUNKI_POSTER__.getCamera();
          return { x, y, zoom };
        });
      // a card that covers a part of the Wall may push the middle a little
      const near = (now, tile) =>
        Math.abs(now.x - tile.x) * now.zoom < 65 && Math.abs(now.y - tile.y) * now.zoom < 200;
      await page.waitForLoadState('networkidle', { timeout: 15_000 });
      const found = await page.evaluate(async (one) => {
        const wall = window.__BUNKI_POSTER__;
        const seen = [];
        const began = performance.now();
        const since = () => performance.now() - began;
        while (since() < 5000) {
          const { x, y, zoom } = wall.getCamera();
          seen.push({ x, y, zoom });
          const old = seen.at(-30);
          if (since() > 1500 && old && old.x === x && old.y === y && old.zoom === zoom) break;
          await new Promise((next) => requestAnimationFrame(next));
        }
        wall.zoomToKanji(one);
        return seen.at(-1);
      }, ch);
      if (!near(found, await aim()))
        return { ok: false, saw: `the Wall opens, but ${ch} is not in its middle` };
      await t.shot(page, ch);
      const there = await aim();
      places.add(`${Math.round(there.x)},${Math.round(there.y)}`);
      await leaveWall(page);
      const same = await comes(
        page,
        (head) => document.querySelector('#sheet:not([hidden])')?.innerText.slice(0, 60) === head,
        page1.slice(0, 60),
        5_000,
      );
      if (!same) return { ok: false, saw: `closing the Wall does not return to the page of ${ch}` };
    }
    if (places.size !== KANJI.length) throw new Error('the Wall gives one place for several kanji');
    return {
      ok: true,
      saw: `the pages of ${KANJI.join(' ')} each open the Wall at their kanji, and closing it returns`,
    };
  },
};
