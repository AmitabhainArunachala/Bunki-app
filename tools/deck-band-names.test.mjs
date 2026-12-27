/* global document, window, process, getComputedStyle, URL, console */
// The names under Notes and Look on a deck's card. Found on the build of 2026-12-27: while a card is studied, the two
// stand in the end of the deck's band, each a stamp with its name in 9 px under it. The band is the look's deep
// pigment in every look, and the names were printed in the look's ink (Notes) and the look's red (Look): in the looks
// whose ink is that same pigment the name could not be read at all (from the window's pixels, 1.2 to 1.4 to 1 in
// Hokusai, Sumi and Keyblock). The names are now the band's own words, in the ink the band prints its words in.
import { existsSync, readFileSync } from 'node:fs';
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
const sheet = (name) => readFileSync(join(CORRIDOR, name), 'utf8');

/** The looks the app offers, from the table its own Look button reads (look-seal.js). */
const LOOKS = [
  ...sheet('look-seal.js')
    .match(/var SEALS = \{([^}]+)\}/u)[1]
    .matchAll(/([a-z]+): '/gu),
].map(([, look]) => look);

/** Every rule of a sheet whose declarations hold `needle`: [selector, declarations]. */
const rulesWith = (css, needle) =>
  [...css.replace(/\/\*[\s\S]*?\*\//gu, '').matchAll(/([^{}]+)\{([^{}]*)\}/gu)]
    .filter(([, , body]) => body.includes(needle))
    .map(([, selector, body]) => [selector.trim(), body]);

describe('the rule for the names under Notes and Look on a deck’s card', () => {
  it('the app has its eleven looks in the table this test reads', () => {
    expect(LOOKS.length).toBeGreaterThanOrEqual(11);
    expect(LOOKS).toEqual(expect.arrayContaining(['hokusai', 'sumi', 'nami']));
  });

  it('prints both names in the band’s own ink, by one rule that names no look', () => {
    const rules = rulesWith(sheet('rooms/cards.css'), 'color: var(--deck-band-ink)').filter(
      ([selector]) => selector.includes('.seal-caption'),
    );
    expect(rules).toHaveLength(1);
    const [selector] = rules[0];
    expect(selector).toContain('#bunki-prototype-root .pl-open');
    expect(selector).toContain('#bunki-look-seal');
    expect(selector).toContain("html[data-room='deckplay']");
    expect(selector).not.toMatch(/data-theme/u);
  });

  it('the band’s ink reaches Notes and Look wherever it is defined, by day and by night', () => {
    const defined = rulesWith(sheet('editorial.css'), '--deck-band-ink:');
    expect(defined.length).toBeGreaterThanOrEqual(2);
    for (const [selector] of defined) {
      expect(selector).toContain('#bunki-prototype-root .pl-rail');
      expect(selector).toContain('#bunki-look-seal');
    }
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

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true };
const MAC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };

/** A colour as the browser reports it, as three numbers from 0 to 255. */
const rgb = (text) => {
  const wide = text.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/u);
  if (wide) return wide.slice(1, 4).map((v) => Number(v) * 255);
  return text
    .match(/[\d.]+/gu)
    .slice(0, 3)
    .map(Number);
};
const light = (colour) => {
  const [r, g, b] = rgb(colour).map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** How well one colour reads on another, as the contrast checks of the app count it. */
const reads = (ink, ground) => {
  const [hi, lo] = [light(ink), light(ground)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
};

/** The deck's band and the two names in its end, as they stand. */
function namesOnTheBand() {
  const band = document.querySelector('#app .kp-top-study[data-bar="deck"]');
  const b = band.getBoundingClientRect();
  return {
    look: document.documentElement.dataset.theme || 'hokusai',
    band: getComputedStyle(band).backgroundColor,
    // the band's own words: its way back
    words: getComputedStyle(band.querySelector('[data-bar-back]')).color,
    names: ['#prototype-open', '#bunki-look-seal'].map((of) => {
      const name = document.querySelector(`${of} > .seal-caption`);
      const n = name.getBoundingClientRect();
      const middle = [n.left + n.width / 2, n.top + n.height / 2];
      return {
        of,
        printed: name.checkVisibility() && n.width > 0 && !!name.textContent.trim(),
        ink: getComputedStyle(name).color,
        size: parseFloat(getComputedStyle(name).fontSize),
        onTheBand:
          middle[0] >= b.left &&
          middle[0] <= b.right &&
          middle[1] >= b.top &&
          middle[1] <= b.bottom,
      };
    }),
  };
}

describe.skipIf(!BROWSERS).each([
  ['chromium', chromium, ['--mute-audio']],
  ['webkit', webkit, []],
])('the names under Notes and Look on a deck’s card, %s', (name, engine, args) => {
  let browser;
  beforeAll(async () => {
    browser = await engine.launch({ headless: true, args });
  }, 60_000);
  afterAll(async () => {
    await browser?.close();
  });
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

  it.each([
    ['a phone', PHONE],
    ['a Mac', MAC],
  ])(
    'in every look both names are the band’s own words and read on it, before and after the answer, on %s',
    (where, size) =>
      withOneSecondTry(`a deck’s card on ${where}`, async () => {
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
        const asked = (seen) => {
          expect(seen.names.map((n) => n.printed)).toEqual([true, true]);
          for (const n of seen.names) {
            expect(n.ink, `${seen.look}: the ink of the name in ${n.of}`).toBe(seen.words);
            expect(n.onTheBand, `${seen.look}: the name in ${n.of} stands on the band`).toBe(true);
            expect(
              reads(n.ink, seen.band),
              `${seen.look}: the name in ${n.of}, ${n.ink} on ${seen.band}`,
            ).toBeGreaterThanOrEqual(4.5);
          }
        };
        try {
          await page.goto(`${origin}/?deck=n2`, { waitUntil: 'domcontentloaded' });
          for (const look of LOOKS) {
            // the app reads the chosen look when a page opens
            await page.evaluate((id) => window.localStorage.setItem('kairo-theme', id), look);
            await page.goto(`${origin}/?deck=n2`, { waitUntil: 'domcontentloaded' });
            await page.waitForFunction(() => document.body.dataset.ready === '1');
            await page.locator('#kp-start').click();
            await page.locator('#kp-card .kp-target').first().waitFor();
            await page.locator('#bunki-look-seal > .seal-caption').waitFor();
            await page.locator('#prototype-open > .seal-caption').waitFor();
            const front = await page.evaluate(namesOnTheBand);
            expect(front.look).toBe(look);
            asked(front);
            await page.locator('#kp-reveal').click();
            await page.locator('#kp-grade-good').waitFor();
            asked(await page.evaluate(namesOnTheBand));
          }
          expect(errors).toEqual([]);
        } finally {
          await context.close();
        }
      }),
    300_000,
  );
});
