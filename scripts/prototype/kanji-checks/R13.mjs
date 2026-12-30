/** R13 · wall-fits-a-phone. On a phone every button of the Wall lies in the window and is free to be pressed, and no kanji
 * that can be pressed is too small to read.
 *
 * What a change must give this check: nothing new. The views are walked in views.mjs: the Wall as it opens, its five
 * menus, its two trays, a search, one level alone with its quick practice, and the panel of one kanji. A control in a list
 * that can be swiped counts where it is seen. A menu or panel may lie over what stood there before.
 * How it could be true for nothing: controls taken away. So the views have to open by their own buttons, and each has to
 * have controls.
 * The kanji are measured where they stand alone, on a button or on the sheet. On the sheet a kanji can be pressed when a
 * tap on it opens it; the sheet is tried as it opens, after Fit, and as far out as the learner can go. A sheet that is
 * seen from afar may show smaller kanji when a tap there comes nearer instead of opening one. */
import { some } from './source.mjs';
import { measure, settle, walkWall } from './views.mjs';

export const check = {
  id: 'R13',
  needs: 'browser',
  async run(t) {
    const faults = new Map();
    const small = new Set();
    const views = [];
    const add = (one, view) => faults.set(one, faults.get(one) ?? view);
    const page = await walkWall(t, 'en', async (name, seen) => {
      const found = await seen.evaluate(measure);
      if (!found.controls) throw new Error(`no controls in ${name}`);
      views.push(`${name}: ${found.controls}`);
      for (const one of found.faults) add(one, name);
      for (const one of found.small) small.add(one);
      if (name === 'one kanji' || name.startsWith('the Wall'))
        await t.shot(seen, name.replace(/\W/gu, '-'));
    });

    // the sheet itself
    const sheet = '#bunki-poster-root .kp-canvas';
    const button = (which) => page.locator(`#bunki-poster-root [data-zoom="${which}"]`);
    const kanjiNow = async () => {
      await settle(page);
      return page.evaluate((selector) => {
        const wall = globalThis.__BUNKI_POSTER__;
        const box = globalThis.document.querySelector(selector).getBoundingClientRect();
        return {
          zoom: wall.getCamera().zoom,
          middle: [0.3, 0.5, 0.7].map((part) => [
            box.left + box.width * part,
            box.top + box.height * part,
          ]),
          kanji: globalThis.__written
            .filter(({ text }) => /^\p{Script=Han}$/u.test(text) && wall.data.byChar.has(text))
            .map(({ text, size, x, y }) => ({ text, size, x: x + box.left, y: y + box.top }))
            .filter(
              ({ x, y }) =>
                x > box.left + 40 && x < box.right - 40 && y > box.top + 60 && y < box.bottom - 60,
            ),
        };
      }, sheet);
    };
    const sizes = [];
    const opens = async (x, y) => {
      await page.touchscreen.tap(x, y);
      return page.evaluate(
        () =>
          new Promise((done) => {
            globalThis.setTimeout(
              () =>
                done(
                  Boolean(globalThis.__BUNKI_POSTER__.state.selectedChar) &&
                    globalThis.document
                      .querySelector('#bunki-poster-root [data-el="detail"]')
                      .checkVisibility(),
                ),
              250,
            );
          }),
      );
    };
    const tryIt = async (name) => {
      const { kanji, middle } = await kanjiNow();
      const [least] = [...kanji].sort((a, b) => a.size - b.size);
      const size = least ? Math.round(least.size * 10) / 10 : 0;
      sizes.push(least ? `${size}px ${name}` : `none ${name}`);
      if (least?.size >= 17.95) return;
      // where no kanji is written a tap may still open one: a few places are tried
      const places = least ? [[least.x, least.y]] : middle;
      for (const [x, y] of places)
        if (await opens(x, y)) {
          small.add(
            least
              ? `${least.text} at ${size}px on the sheet ${name}`
              : `a kanji nobody can read on the sheet ${name}`,
          );
          await page
            .locator('#bunki-poster-root [data-act="close-detail"]')
            .evaluate((node) => node.click());
          return;
        }
    };
    // the views end with a sheet that was moved: the first height is tried on a Wall that was just opened
    await page.evaluate(() => {
      globalThis.__BUNKI_POSTER__.setCamera(globalThis.__firstCamera, false);
    });
    await tryIt('as it opens');
    await button('fit').tap();
    await tryIt('after Fit');
    for (let zoom = Infinity, turn = 0; turn < 12; turn += 1) {
      await button('out').tap();
      const now = (await kanjiNow()).zoom;
      if (now >= zoom) break;
      zoom = now;
    }
    await tryIt('from afar');
    return {
      ok: !faults.size && !small.size,
      saw: [
        faults.size
          ? `${faults.size} controls out of place: ${some([...faults].map(([one, view]) => `${one} (${view})`))}`
          : `every control lies free in the window in ${views.length} views`,
        small.size
          ? `kanji under 18px that can be pressed: ${some([...small])}`
          : `kanji on the sheet: ${sizes.join(', ')}`,
      ].join('; '),
    };
  },
};
