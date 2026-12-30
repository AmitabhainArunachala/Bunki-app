/* global document, window, process, getComputedStyle, URL, console */
// The Menu sign stands upright. Found on the build of 2026-12-28 by a first-time visitor: on a phone, with the list
// of all destinations open, the sign lay on its side at the top of the window and its name read from top to bottom.
// A rule of August turned the sign a quarter while its list was open; it was a round glyph then. Since 2026-12-21 the
// sign is a gate with its name printed under it, and both turned with it. Over the night sky the sign is shown only
// while its list is open, so there it was never seen any other way. The sign now keeps its bearing, open or closed.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';
import { lookAgain, saidAgain } from '../scripts/prototype/second-try.mjs';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const CORRIDOR = join(REPO, 'prototypes/corridor');
const BROWSERS = !!process.env.CI || !!process.env.BUNKI_BROWSER;

describe('the sheets’ rules for the Menu sign', () => {
  /** Every rule of the app's own sheets that styles the sign itself, in any state: [sheet, selector, what it sets]. */
  const rules = readdirSync(CORRIDOR)
    .filter((name) => name.endsWith('.css'))
    .flatMap((name) =>
      [...readFileSync(join(CORRIDOR, name), 'utf8').matchAll(/([^{}]+)\{([^{}]*)\}/gu)]
        .filter(([, selector]) =>
          selector
            .split(',')
            .some(
              (part) =>
                !part.includes('::') && /\.nav-symbol(?:[.:[][^\s>+~]*)?$/u.test(part.trim()),
            ),
        )
        .map(([, selector, sets]) => [name, selector.trim().replace(/\s+/gu, ' '), sets]),
    );

  it('turn it in no state', () => {
    // the net holds something: the sign's own rule, its open state and its focus ring at the least
    expect(rules.length).toBeGreaterThanOrEqual(3);
    for (const [sheet, selector, sets] of rules)
      expect(sets, `${sheet}: ${selector}`).not.toMatch(/rotate/u);
  });
});

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

/** The app from its source, with the compiled modules a build would add. */
function startSite() {
  const compiled = new Map(
    buildCorridorModules(REPO).map((entry) => [entry.path.replace(/^\/+/, ''), entry.bytes]),
  );
  compiled.set(
    'build-identity.json',
    JSON.stringify({ schemaVersion: 1, product: 'KAIRO', files: [] }),
  );
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = path === '/' ? 'index.html' : path.replace(/^\/+/, '');
    const file = resolve(CORRIDOR, rel);
    if (!file.startsWith(CORRIDOR + sep) || (!compiled.has(rel) && !existsSync(file))) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(compiled.get(rel) ?? readFileSync(file));
  });
  return new Promise((done) =>
    server.listen(0, '127.0.0.1', () =>
      done({ server, origin: `http://127.0.0.1:${server.address().port}` }),
    ),
  );
}

let server;
let origin;
beforeAll(async () => {
  if (BROWSERS) ({ server, origin } = await startSite());
}, 120_000);
afterAll(async () => {
  await new Promise((done) => (server ? server.close(done) : done()));
});

const PHONE = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true };
const MAC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };

/** The sign as it stands: whether its list is open, how far it is turned, and its name with the room the name takes. */
function signAsItStands() {
  const sign = document.querySelector('#ginga-symbol');
  const name = sign.querySelector(':scope > .seal-caption');
  const [a, b] = (/matrix\(([^)]+)\)/u.exec(getComputedStyle(sign).transform)?.[1] || '1, 0')
    .split(',')
    .map(Number);
  const room = name.getBoundingClientRect();
  return {
    open: sign.classList.contains('open'),
    turned: Math.round((Math.atan2(b, a) * 180) / Math.PI),
    word: name.textContent.trim(),
    wide: Math.round(room.width * 10) / 10,
    tall: Math.round(room.height * 10) / 10,
  };
}

describe.skipIf(!BROWSERS).each([
  ['chromium', chromium, ['--mute-audio']],
  ['webkit', webkit, []],
])('the Menu sign with its list open, %s', (name, engine, args) => {
  let browser;
  beforeAll(async () => {
    browser = await engine.launch({ headless: true, args });
  }, 60_000);
  /**
   * One case, with the one second try the test browser gets when it itself gives up on opening a page
   * (scripts/prototype/second-try.mjs): said in the log at once, a fresh browser, the whole case again. Nothing else
   * gets a second try.
   */
  const withOneSecondTry = (where, look) =>
    lookAgain(
      look,
      async () => {
        await browser.close().catch(() => {});
        browser = await engine.launch({ headless: true, args });
      },
      () => console.log(saidAgain([`${where} · ${name}`])),
    );
  afterAll(async () => {
    await browser?.close();
  });

  async function visitor(size) {
    const context = await browser.newContext({ ...size, serviceWorkers: 'block' });
    // tests are silent: no voice request leaves the page
    await context.route('**/v1/audio/**', (route) =>
      route.request().method() === 'POST' ? route.abort() : route.continue(),
    );
    await context.addInitScript(() => {
      if (!window.location.origin.startsWith('http')) return;
      window.localStorage.setItem('kairo-ui-lang', 'en');
      window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    return { context, page, errors };
  }

  it.each([
    ['a phone', PHONE],
    ['a Mac', MAC],
  ])(
    'is not turned, and its name reads along the line, on %s',
    (where, size) =>
      withOneSecondTry(`the Menu sign on ${where}`, async () => {
        const { context, page, errors } = await visitor(size);
        try {
          await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
          await page.waitForFunction(() => document.body.dataset.ready === '1');
          await page.locator('#ginga-symbol > .seal-caption').waitFor();
          await page.waitForTimeout(500);
          const closed = await page.evaluate(signAsItStands);
          expect(closed, 'the sign before it is pressed').toMatchObject({
            open: false,
            turned: 0,
            word: 'Menu',
          });
          expect(closed.wide, 'its name reads along the line').toBeGreaterThan(closed.tall);

          await page.locator('#ginga-symbol').click();
          await page.locator('#ginga-symbol.open').waitFor();
          await page.waitForTimeout(500);
          // with its list open it is the same sign: nothing of it has turned, and its name takes the same room
          expect(await page.evaluate(signAsItStands), 'the sign with its list open').toEqual({
            ...closed,
            open: true,
          });
          expect(errors).toEqual([]);
        } finally {
          await context.close();
        }
      }),
    120_000,
  );
});
