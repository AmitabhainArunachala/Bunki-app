/* global document, window, process, getComputedStyle, URL, console */
// Notes in the head. Found on the build of 2026-12-27: on a deck's front page, and on a Mac beside Look's open panel,
// the head showed Look and the report sign in the new form and Notes as the old stamp (試 in a box, a small caption
// under it, cut by the head's line). The head's rule for Notes waited for the app to pin it to the head, and in those
// two places the app pins nothing. Its two neighbours never asked for that. Notes now stands in the head wherever
// there is one.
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

describe('the head’s rule for Notes', () => {
  const css = readFileSync(join(CORRIDOR, 'bars.css'), 'utf8');

  it('does not wait for the app to pin Notes to the head', () => {
    expect(css).not.toMatch(/\.pl-rail\[data-pl-cell\]/u);
    expect(css).toContain('& > #bunki-prototype-root > .pl-rail > #prototype-open {');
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

/** Notes as it stands: what it prints, whether it is boxed, where it is from the window's right edge, and whether a
 * press on its middle reaches it. */
function notesAsItStands() {
  const button = document.querySelector('#prototype-open');
  const caption = button.querySelector(':scope > .seal-caption');
  const style = getComputedStyle(button);
  const r = button.getBoundingClientRect();
  const c = caption.getBoundingClientRect();
  const head = document.querySelector('#app > .chrome[data-bar="room"]').getBoundingClientRect();
  const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return {
    word: caption.textContent.trim(),
    wordSize: parseFloat(getComputedStyle(caption).fontSize),
    // the old stamp's sign 試 is printed at a size of its own; in the head it is not printed
    sign: parseFloat(style.fontSize),
    boxed:
      parseFloat(style.borderTopWidth) > 0 ||
      style.backgroundImage !== 'none' ||
      !/rgba\(0, 0, 0, 0\)|transparent/u.test(style.backgroundColor),
    fromRight: Math.round(window.innerWidth - r.right),
    top: Math.round(r.top),
    size: [Math.round(r.width), Math.round(r.height)],
    insideHead: c.top >= head.top - 0.5 && c.bottom <= head.bottom + 0.5,
    pressed: !!at && button.contains(at),
  };
}

describe.skipIf(!BROWSERS).each([
  ['chromium', chromium, ['--mute-audio']],
  ['webkit', webkit, []],
])('Notes in the head, %s', (name, engine, args) => {
  let browser;
  beforeAll(async () => {
    browser = await engine.launch({ headless: true, args });
  }, 60_000);
  /**
   * One case, with the one second try the test browser gets when it itself gives up on opening a page
   * (scripts/prototype/second-try.mjs): said in the log at once, a fresh browser, the whole case again. A case here
   * takes 5 to 9 s. Nothing else gets a second try.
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
  const open = async (page, address) => {
    await page.goto(`${origin}/${address}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.body.dataset.ready === '1');
    await page.locator('#app > .chrome[data-bar="room"] > .bar-gate').waitFor();
    await page.locator('#prototype-open').waitFor();
    await page.waitForTimeout(500);
  };
  /** Notes on the shelf, where the app pins it: the word, unboxed, inside the head, and it takes the press. */
  const usualNotes = async (page) => {
    await open(page, '?room=shelf');
    const usual = await page.evaluate(notesAsItStands);
    expect(usual).toMatchObject({
      word: 'Notes',
      sign: 0,
      boxed: false,
      insideHead: true,
      pressed: true,
    });
    expect(usual.wordSize).toBeGreaterThanOrEqual(9);
    return usual;
  };

  it.each([
    ['a phone', PHONE],
    ['a Mac', MAC],
  ])(
    'on a deck’s front page Notes is the word in its usual place, on %s',
    (where, size) =>
      withOneSecondTry(`a deck’s front page on ${where}`, async () => {
        const { context, page, errors } = await visitor(size);
        try {
          const usual = await usualNotes(page);
          await open(page, '?deck=n2');
          await page.waitForFunction(() => document.documentElement.dataset.room === 'deckplay');
          expect(await page.evaluate(notesAsItStands), 'Notes on the deck’s front page').toEqual(
            usual,
          );
          expect(errors).toEqual([]);
        } finally {
          await context.close();
        }
      }),
    120_000,
  );

  it(
    'on a Mac, beside Look’s open panel, Notes stays the word in its usual place',
    () =>
      withOneSecondTry('Look’s open panel on a Mac', async () => {
        const { context, page, errors } = await visitor(MAC);
        try {
          const usual = await usualNotes(page);
          await page.locator('#bunki-look-seal').click();
          await page.locator('.world-picker').waitFor();
          await page.waitForTimeout(500);
          expect(await page.evaluate(notesAsItStands), 'Notes beside Look’s panel').toEqual(usual);
          expect(errors).toEqual([]);
        } finally {
          await context.close();
        }
      }),
    120_000,
  );
});
