/* global document, MutationObserver, performance, window */
/** What the three files word-and-kanji-page*.test.mjs share: the app served from its source, one browser, and a page opened
 * on a clean record. Each file that imports this gets a server and a browser of its own. */
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright-core';
import { afterAll, beforeAll, expect } from 'vitest';

import { buildCorridorModules } from '../scripts/build-reading-module.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CORRIDOR = join(REPO, 'prototypes/corridor');
export const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

function startCorridorServer() {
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
export let origin, browser;
beforeAll(async () => {
  ({ server, origin } = await startCorridorServer());
  browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
}, 60000);
afterAll(async () => {
  await browser?.close();
  await new Promise((done) => server?.close(done));
});

/** Runs `use` on the named page, opened on a clean record (from the source, or from another server named by `base`). */
export async function onPage(
  {
    kind,
    id,
    width = 1440,
    height = 900,
    lang = 'bi',
    look = '',
    base = origin,
    slipCount = false,
    slipLate = 0,
  },
  use,
) {
  const context = await browser.newContext({
    viewport: { width, height },
    ...(base === origin ? {} : { serviceWorkers: 'block' }),
  });
  const errors = [];
  try {
    // tests are silent: no voice request leaves the page
    await context.route('**/v1/audio/**', (route) =>
      route.request().method() === 'POST' ? route.abort() : route.continue(),
    );
    await context.addInitScript(
      ([lang, look]) => {
        if (!window.location.origin.startsWith('http')) return;
        window.localStorage.setItem('kairo-ui-lang', lang);
        if (look) window.localStorage.setItem('kairo-theme', look);
        window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
      },
      [lang, look],
    );
    if (slipCount) await context.addInitScript(countSlips, slipLate);
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto(`${base}/index.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      () => !!window.__BUNKI_OPEN_ENTRY && !!window.__BUNKI_STUDY_BRIDGE__,
    );
    const open = async () => {
      await page.waitForFunction(
        ([kind, id]) => window.__BUNKI_OPEN_ENTRY.has(kind, id),
        [kind, id],
      );
      await page.evaluate(([kind, id]) => window.__BUNKI_OPEN_ENTRY.open(kind, id), [kind, id]);
      await page.waitForSelector(
        kind === 'word'
          ? '#sheet:has(> h2.headword) [data-word-sheet-footer="true"]'
          : `#sheet [data-canonical-kanji-sheet="${id}"] #kanji-books`,
      );
      if (kind === 'word') await page.waitForSelector('#sheet .dictionary-senses');
      await page.waitForSelector('#sheet > .scale-thread');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForFunction(() => !document.querySelector('.cut-word'));
    };
    await open();
    const value = await use(page, open);
    expect(errors).toEqual([]);
    return value;
  } finally {
    await context.close();
  }
}

/** Runs in the page from its first line: every start of the slip's drop (fresh when it starts at its top, a fall carried
 * on when it starts partway), every fall a learner sees begin, every slip mounted on the sheet or in the room, and every
 * refresh that rebuilds the word page around its slip (its headword composed again). A fall begins with a fresh start,
 * or with a carried one while no fall is under way: on a slow machine the first slip can be replaced before its own
 * start is told, and the fall is then seen from the slip that carries it on. With `late`, the first falling slip in the
 * room holds the page that long once it is mounted, as a slow machine does before its first frame. */
function countSlips(late = 0) {
  const slip = (window.__slips = {
    falls: { sheet: 0, room: 0 },
    drops: { sheet: 0, room: 0 },
    carried: 0,
    mounts: { sheet: 0, room: 0 },
    refreshes: 0,
  });
  const falling = { sheet: false, room: false };
  const place = (node) => (node.parentElement?.id === 'sheet' ? 'sheet' : 'room');
  document.addEventListener(
    'animationstart',
    (event) => {
      if (event.animationName !== 'desk-slip-drop') return;
      const where = place(event.target),
        fresh = event.elapsedTime === 0;
      if (fresh) slip.drops[where] += 1;
      else slip.carried += 1;
      if (fresh || !falling[where]) slip.falls[where] += 1;
      falling[where] = true;
    },
    true,
  );
  document.addEventListener(
    'animationend',
    (event) => {
      if (event.animationName === 'desk-slip-drop') falling[place(event.target)] = false;
    },
    true,
  );
  new MutationObserver((rows) => {
    for (const row of rows)
      for (const node of row.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.classList.contains('scale-thread')) {
          slip.mounts[row.target.id === 'sheet' ? 'sheet' : 'room'] += 1;
          if (late && row.target.id === 'app' && node.hasAttribute('data-slip-arrives')) {
            const until = performance.now() + late;
            late = 0;
            while (performance.now() < until);
          }
        } else if (row.target.id === 'sheet' && node.matches('h2.headword')) slip.refreshes += 1;
      }
  }).observe(document, { childList: true, subtree: true });
}
