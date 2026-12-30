/** Before and after pictures of one slice, for the page the owner looks at.
 *
 *   node pair.mjs <steps.mjs> --repo <checkout with the checks> --before <built site> --after <built site> --out <folder>
 *
 * The steps file exports `pictures`: a list of { name, lang, go, record, store, init, before(page, lib), after(page, lib) }.
 * `before` runs on the old site, `after` on the new one; each leads to the moment that is worth a picture. A missing
 * `before` or `after` leaves that picture out. The pictures are taken on a phone of 390 by 844 at double size. */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const arg = (name) => argv[argv.indexOf(name) + 1];
const repo = resolve(arg('--repo'));
const out = resolve(arg('--out'));
mkdirSync(out, { recursive: true });
const need = createRequire(join(repo, 'package.json'));
const { chromium } = need('playwright-core');
const { startStaticHost } = need('./prototypes/bunki-desktop/lib/static-host.cjs');
const lib = await import(pathToFileURL(join(repo, 'scripts/prototype/kanji-checks/lib.mjs')).href);
const { pictures } = await import(pathToFileURL(resolve(argv[0])).href);

const browser = await chromium.launch();
try {
  for (const side of ['before', 'after']) {
    const host = await startStaticHost({ site: resolve(arg(`--${side}`)), port: 0 });
    const origin = host.origin.replace(/\/?$/u, '/');
    for (const picture of pictures) {
      const { name, lang = 'en', go = '', record, store = {}, init } = picture;
      if (typeof picture[side] !== 'function') continue;
      const context = await browser.newContext({
        ...lib.PHONE,
        deviceScaleFactor: 2,
        locale: lang === 'ja' ? 'ja-JP' : 'en-US',
        timezoneId: 'Asia/Tokyo',
      });
      await context.addInitScript(
        ([key, saved, more]) => {
          if (saved && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(saved));
          for (const [one, value] of Object.entries(more)) localStorage.setItem(one, value);
        },
        [lib.STORE_KEY, record ?? null, store],
      );
      if (init) await context.addInitScript(init);
      const page = await context.newPage();
      page.setDefaultTimeout(20_000);
      const address = new URL(go, origin);
      if (lang === 'ja') address.searchParams.set('ui', 'ja');
      await page.goto(address.href, { waitUntil: 'load' });
      await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60_000 });
      await picture[side](page, lib);
      await page.waitForTimeout(700);
      const file = join(out, `${name}-${side}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 82 });
      console.log(file);
      await context.close();
    }
    await host.close();
  }
} finally {
  await browser.close();
}
