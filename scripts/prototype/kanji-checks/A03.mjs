/** A03 · address-opens-offline. With no network at all, the kanji address still opens the Wall for a learner whose phone
 * has kept Bunki.
 *
 * What a change must give this check: the address of row A01. Everything the Wall needs has to be among the files that
 * sw.js keeps when it is installed.
 * How it could be true for nothing, and what stands against that: a page that was visited before has its files in the
 * browser's own memory, and a machine that is only told to be offline may still reach its server. So the worker is
 * installed from an empty page, Bunki is opened for the very first time afterwards, and by then the server is gone. */
/* global document, navigator, setTimeout */
import { createRequire } from 'node:module';
import { ADDRESS } from './A01.mjs';
import { wallShows } from './lib.mjs';
import { pressWall } from './wall.mjs';

export const check = {
  id: 'A03',
  needs: 'browser',
  async run(t) {
    const { startStaticHost } = createRequire(import.meta.url)(
      '../../../prototypes/bunki-desktop/lib/static-host.cjs',
    );
    const host = await startStaticHost({ site: t.site, port: 0 });
    let gone = false;
    try {
      const origin = host.origin.replace(/\/?$/u, '/');
      const { page, context } = await t.bare('installs-the-worker.html', '', origin);
      // A worker that cannot install, because one listed file is not there, is given up by the browser. One that is
      // still at it on a slow machine has not failed, and is no answer.
      const kept = await page.evaluate(async () => {
        const place = await navigator.serviceWorker.register('sw.js');
        for (let turn = 0; turn < 1_200; turn += 1) {
          if (place.active) return 'ready';
          if (!place.installing && !place.waiting) return 'given up';
          await new Promise((done) => setTimeout(done, 250));
        }
        return 'still at it';
      });
      if (kept === 'still at it')
        throw new Error('Bunki was still installing itself after five minutes');
      if (kept !== 'ready')
        return { ok: false, saw: 'Bunki does not install itself for use without a network' };
      await page.close();
      await host.close();
      gone = true;
      const first = await context.newPage();
      first.setDefaultTimeout(20_000);
      await first.goto(`${origin}${ADDRESS}`, { waitUntil: 'load' });
      await first.waitForFunction(() => document.body.dataset.ready === '1', null, {
        timeout: 60_000,
      });
      if (!(await wallShows(first, 12_000))) {
        const place = await first.evaluate(() => document.body.dataset.view);
        return {
          ok: false,
          saw: `without a network ${ADDRESS} opens Bunki at "${place}" and no Wall`,
        };
      }
      const kanji = await pressWall(first);
      await t.shot(first);
      await context.close();
      return kanji
        ? {
            ok: true,
            saw: `with the server gone, ${ADDRESS} opens the Wall, and ${kanji} opens on it`,
          }
        : { ok: false, saw: 'without a network the Wall stands, but a press on it opens no kanji' };
    } finally {
      if (!gone) await host.close();
    }
  },
};
