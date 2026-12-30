/* global document, window, process, getComputedStyle, setInterval, performance, URL, console */
// The Menu sign stands upright. Found on the build of 2026-12-28 by a first-time visitor: on a phone, with the list
// of all destinations open, the sign lay on its side at the top of the window and its name read from top to bottom.
// A rule of August turned the sign a quarter while its list was open; it was a round glyph then. Since 2026-12-21 the
// sign is a gate with its name printed under it, and both turned with it. Over the night sky the sign is shown only
// while its list is open, so there it was never seen any other way. The sign now keeps its bearing, open or closed.
//
// The path under the head stands still. Found on the same build: on a word's page, some seconds after it opened, the
// whole path jumped 74 px to the right under a finger. The first door of the path, 宙, does what Home above it does
// and stood in the row at no width; where the build carries the sky, the sky turns it into the door to the stars
// when it can offer a visit and back when it cannot, and each turn moved every place of the path. There the door's
// room now stands from the first paint, and the door waits in it unprinted.
//
// And its places keep one width. Found while watching that row: before the door came, the places went back and forth
// between two widths, six or seven times in a page's first three seconds. The app draws the row again whenever it
// draws the page again, and the mark that gives the places their widths (data-pl-edge, set by the layer that keeps
// the head's tools reachable) came back about a tenth of a second after each new row. The layer now marks a new row
// in the moment it is drawn.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';
import { withSkyMark } from '../scripts/build-whole.mjs';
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

/**
 * A visitor in a window of that size, reading English. With `sky`, the page comes as the whole build writes it: with
 * the mark of a build that carries the sky on its html element, in the page's own source, before anything is painted.
 * With `woven`, also with the mark of the sky's rooms woven into the page (data-weave), which the build writes there
 * as well; the path's places take their widths from it on a phone.
 */
async function visitor(browser, size, { sky = false, woven = false } = {}) {
  const context = await browser.newContext({ ...size, serviceWorkers: 'block' });
  // tests are silent: no voice request leaves the page
  await context.route('**/v1/audio/**', (route) =>
    route.request().method() === 'POST' ? route.abort() : route.continue(),
  );
  if (sky)
    await context.route(`${origin}/**`, async (route) => {
      if (route.request().resourceType() !== 'document') return route.fallback();
      const response = await route.fetch();
      const page = withSkyMark(await response.text());
      return route.fulfill({
        response,
        body: woven
          ? page.replace('<html data-new-sky', '<html data-new-sky data-weave="sky"')
          : page,
      });
    });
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

  it.each([
    ['a phone', PHONE],
    ['a Mac', MAC],
  ])(
    'is not turned, and its name reads along the line, on %s',
    (where, size) =>
      withOneSecondTry(`the Menu sign on ${where}`, async () => {
        const { context, page, errors } = await visitor(browser, size);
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

const WORD = '?read=bunki-essay-n1-city&word=%E8%81%B7%E6%A5%AD';

/**
 * The path under a word's head through one turn of its first door, read in one go with nothing of the app in
 * between: as it waits, with the door turned into the door to the stars the way the sky turns it, and with the door
 * turned back. In one go, because the app draws the path's row again several times in a page's first seconds, and a
 * door drawn again has lost what the sky did to it (the sky sees to its doors on every frame).
 * Of each: the room the door takes, whether it is printed and takes a press, and where every other place begins.
 */
function pathThroughATurn() {
  const row = document.querySelector('#sheet > .scale-thread');
  const door = row.querySelector(':scope > [data-scale-out]');
  const asItStands = () => {
    const style = getComputedStyle(door);
    return {
      room: Math.round(door.getBoundingClientRect().width * 10) / 10,
      printed: !/^rgba\(.*,\s*0\)$|^transparent$/u.test(style.color),
      pressed: style.pointerEvents !== 'none',
      places: [...row.children]
        .filter((place) => place !== door && place.getClientRects().length)
        .map((place) => [
          place.textContent.trim().slice(0, 12) || place.className,
          Math.round(place.getBoundingClientRect().left * 10) / 10,
        ]),
    };
  };
  const waiting = asItStands();
  door.toggleAttribute('data-night-trip', true);
  const toStars = asItStands();
  door.toggleAttribute('data-night-trip', false);
  return {
    home: !!document.querySelector('#sheet > .sheet-bar[data-bar="sheet"] > .bar-home'),
    waiting,
    toStars,
    gone: asItStands(),
  };
}

/**
 * Runs in the page from before its first script: every tenth of a second, where the path under a word's head stands,
 * whether it carries the mark that gives its places their widths, and how wide each place but the first door is.
 */
function readThePathEveryTenthOfASecond() {
  window.__pathRead = [];
  setInterval(() => {
    const row = document.querySelector('#sheet > .scale-thread');
    if (!row || !row.getClientRects().length) return;
    const door = row.querySelector(':scope > [data-scale-out]');
    window.__pathRead.push({
      t: Math.round(performance.now()),
      marked: row.hasAttribute('data-pl-edge'),
      places: [...row.children]
        .filter((place) => place !== door && place.getClientRects().length)
        .map((place) => [
          place.textContent.trim().slice(0, 12) || place.className,
          Math.round(place.getBoundingClientRect().width * 10) / 10,
        ]),
    });
  }, 100);
}

describe.skipIf(!BROWSERS).each([
  ['chromium', chromium, ['--mute-audio']],
  ['webkit', webkit, []],
])('the path under a word’s head when its first door turns, %s', (name, engine, args) => {
  let browser;
  beforeAll(async () => {
    browser = await engine.launch({ headless: true, args });
  }, 60_000);
  /** One case, with the one second try the test browser gets when it itself gives up on opening a page. */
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

  /** A word's page, opened from its article, with the path under its head standing. */
  async function wordPage(size, sky, { woven = false, first = null } = {}) {
    const seen = await visitor(browser, size, { sky, woven });
    if (first) await seen.context.addInitScript(first);
    await seen.page.goto(`${origin}/${WORD}`, { waitUntil: 'domcontentloaded' });
    await seen.page.waitForFunction(() => document.body.dataset.ready === '1');
    await seen.page.locator('#sheet > .scale-thread > [data-scale-home]').waitFor();
    await seen.page.waitForTimeout(500);
    return seen;
  }

  it.each([
    ['a phone', PHONE],
    ['a Mac', MAC],
  ])(
    'where the build carries the sky, no place moves when the door to the stars comes or goes, on %s',
    (where, size) =>
      withOneSecondTry(`the path of a word’s page on ${where}`, async () => {
        const { context, page, errors } = await wordPage(size, true);
        try {
          expect(
            await page.evaluate(() => document.documentElement.hasAttribute('data-new-sky')),
            'the page carries the mark of a build with the sky',
          ).toBe(true);
          const { home, waiting, toStars, gone } = await page.evaluate(pathThroughATurn);
          expect(home, 'the head has Home, so 宙 in the path is its twin').toBe(true);
          expect(waiting.places.length, 'the path has places').toBeGreaterThan(1);
          expect(toStars.places, 'the places when the door to the stars has come').toEqual(
            waiting.places,
          );
          expect(toStars.room, 'the door to the stars has its room').toBeGreaterThan(44);
          expect(toStars).toMatchObject({ printed: true, pressed: true });
          // while it waits it keeps that room, prints nothing and takes no press
          expect(waiting).toMatchObject({ room: toStars.room, printed: false, pressed: false });
          expect(gone, 'the path when the door has gone').toEqual(waiting);
          expect(errors).toEqual([]);
        } finally {
          await context.close();
        }
      }),
    120_000,
  );

  it(
    'where the build carries no sky, the twin of Home keeps no room, on a phone',
    () =>
      withOneSecondTry('the path of a word’s page without the sky', async () => {
        const { context, page, errors } = await wordPage(PHONE, false);
        try {
          expect(
            await page.evaluate(() => document.documentElement.hasAttribute('data-new-sky')),
            'the page carries no mark of the sky',
          ).toBe(false);
          expect(await page.evaluate(pathThroughATurn)).toMatchObject({
            home: true,
            waiting: { room: 0 },
          });
          expect(errors).toEqual([]);
        } finally {
          await context.close();
        }
      }),
    120_000,
  );

  it.each([
    ['a phone', PHONE],
    ['a Mac', MAC],
  ])(
    'every place of the path keeps one width through the page’s first three seconds, on %s',
    (where, size) =>
      withOneSecondTry(`the widths of the path of a word’s page on ${where}`, async () => {
        const { context, page, errors } = await wordPage(size, true, {
          woven: true,
          first: readThePathEveryTenthOfASecond,
        });
        try {
          // three seconds from the first reading that found the path; a page busy with opening lets fewer than
          // thirty readings through, and a row without its mark waits for the same free moment a reading waits for
          await page.waitForFunction(
            () =>
              window.__pathRead.length &&
              window.__pathRead.at(-1).t - window.__pathRead[0].t >= 3000,
          );
          const read = await page.evaluate(() =>
            window.__pathRead.filter((one) => one.t - window.__pathRead[0].t <= 3000),
          );
          const widths = new Map();
          for (const one of read)
            for (const [place, wide] of one.places)
              widths.set(place, (widths.get(place) || new Set()).add(wide));
          expect(
            [...widths]
              .filter(([, seen]) => seen.size > 1)
              .map(([place, seen]) => [place, ...seen]),
            'the places that had more than one width',
          ).toEqual([]);
          expect(
            read.filter((one) => !one.marked).map((one) => `${one.t} ms`),
            'the readings that found the path without the mark that gives its places their widths',
          ).toEqual([]);
          expect(errors).toEqual([]);
        } finally {
          await context.close();
        }
      }),
    120_000,
  );
});
