/** R16 · writing-room-back-in-one-step. Whoever leaves the quiet writing room is back where they came from after one
 * step, and no empty sheet of paper opens behind them.
 *
 * What a change must give this check: nothing new. The room is `#stroke-page` with its own Back, `#strokes-back`. It is
 * entered from a kanji page (`#strokes-door`) and from the Wall (筆 in the panel of a kanji, `data-act="open-brush"`).
 * Should the button of the kanji page lead to a writing pad one day, the room is judged from the Wall alone.
 * How it could be true for nothing, and what stands against that: the room closes for a moment and then comes back by
 * itself, sometimes too fast to be seen. So the page is watched for a second and a half after the room has gone. All three
 * ways out are taken one after the other in both places: the room's own Back, Escape, and the phone's Back. */
/* global document, history, performance, requestAnimationFrame */
import { comes, openWallAt, pressWallBrush } from './lib.mjs';

const CH = '海';
const WAYS = {
  'its own Back': (page) => page.locator('#strokes-back').first().tap(),
  Escape: (page) => page.keyboard.press('Escape'),
  "the phone's Back": (page) => page.evaluate(() => history.back()),
};

const roomStands = (page, timeout = 10_000) =>
  comes(page, () => document.querySelector('#stroke-page')?.getClientRects().length, null, timeout);

/** The two places the room is opened from: how to get there and how to know it again. */
const PLACES = {
  'the kanji page': {
    async enter(t) {
      const { page } = await t.open({ go: `?kanji=${CH}` });
      return page;
    },
    async press(page) {
      await page.locator('#sheet').waitFor({ state: 'visible' });
      const door = page.locator('#sheet #strokes-door');
      if (await door.count()) await door.tap();
    },
    stands: (page) =>
      page.evaluate((ch) => {
        const sheet = document.querySelector('#sheet');
        return !!sheet?.getClientRects().length && sheet.innerText.includes(ch);
      }, CH),
  },
  'the Wall': {
    async enter(t) {
      const { page } = await t.open({ go: '' });
      await openWallAt(page, CH);
      return page;
    },
    press: pressWallBrush,
    stands: (page) =>
      page.evaluate((ch) => {
        const panel = document.querySelector(
          ':root[data-poster-open] #bunki-poster-root [data-el="detail"]',
        );
        return !!panel?.getClientRects().length && panel.dataset.glyph === ch;
      }, CH),
  },
};

export const check = {
  id: 'R16',
  needs: 'browser',
  async run(t) {
    const wrong = [];
    const seen = [];
    for (const [place, { enter, press, stands }] of Object.entries(PLACES)) {
      const page = await enter(t);
      for (const [way, leave] of Object.entries(WAYS)) {
        await press(page);
        if (!(await roomStands(page))) {
          if (place === 'the Wall') throw new Error('筆 on the Wall did not open the writing room');
          break;
        }
        await t.shot(page, `${place === 'the Wall' ? 'wall' : 'page'}-room`);
        await leave(page);
        const after = await page.evaluate(async () => {
          const room = () => document.querySelector('#stroke-page');
          const began = performance.now();
          let gone = 0;
          for (;;) {
            const now = performance.now();
            if (!gone && !room()) gone = now;
            if (gone && room()) return 'comes back';
            if (gone && now - gone > 1500) return 'gone';
            if (!gone && now - began > 4000) return 'still stands';
            await new Promise((next) => requestAnimationFrame(next));
          }
        });
        await t.shot(page, `${place === 'the Wall' ? 'wall' : 'page'}-after`);
        const from = `${way} in the writing room opened from ${place}`;
        // what follows a way out that fails starts from another place, so it says nothing about the other ways
        const fault =
          after !== 'gone'
            ? `after ${from} a writing room ${after}`
            : !(await stands(page)) && `${from} does not return to ${place}`;
        if (fault) {
          wrong.push(fault);
          break;
        }
        seen.push(from);
      }
      await page.context().close();
    }
    return {
      ok: !wrong.length,
      saw: wrong.length
        ? wrong.join('; ')
        : `one step leaves the writing room for good and returns to where it was opened from (${seen.length} ways tried)`,
    };
  },
};
