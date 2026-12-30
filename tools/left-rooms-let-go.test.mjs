/* global document, window, process, URL, setTimeout */
/** A room that was left is let go: shelf, article and back, eight times over, and the pages left behind are freed.
 * Two things kept them (30 December 2026): the line to come back to held its word as an element (every engine), and a
 * page transition's callbacks held both rooms, which WebKit never drops. In a long visit the app grew without end. */
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const CORRIDOR = join(REPO, 'prototypes/corridor');
const BROWSERS = !!process.env.CI || !!process.env.BUNKI_BROWSER;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};
const VISITS = 8;

let server;
let origin;
beforeAll(async () => {
  if (!BROWSERS) return;
  const made = new Map(
    buildCorridorModules(REPO).map((one) => [one.path.replace(/^\/+/u, ''), one.bytes]),
  );
  made.set(
    'build-identity.json',
    JSON.stringify({ schemaVersion: 1, product: 'KAIRO', files: [] }),
  );
  server = createServer((req, res) => {
    const path = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = path === '/' ? 'index.html' : path.replace(/^\/+/u, '');
    const file = resolve(CORRIDOR, rel);
    if (!file.startsWith(CORRIDOR + sep) || (!made.has(rel) && !existsSync(file))) {
      res.writeHead(404).end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(made.get(rel) ?? readFileSync(file));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  origin = `http://127.0.0.1:${server.address().port}`;
}, 120_000);
afterAll(() => new Promise((done) => (server ? server.close(done) : done())));

/** Runs in the page: `visits` articles opened from the shelf and left again; how many of the rooms left were freed. */
async function visitAndLeave(visits) {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const until = async (seen) => {
    for (let i = 0; i < 400 && !seen(); i += 1) await wait(50);
    if (!seen()) throw new Error(`waited in vain: ${seen}`);
  };
  const freed = { shelf: 0, article: 0 };
  const registry = new FinalizationRegistry((room) => (freed[room] += 1));
  const left = (room) => registry.register(document.querySelector('#app > main'), room);
  const doors = '[data-passage]:not([data-recommendation]) .shelf-open';
  await until(() => document.querySelectorAll(doors).length > visits);
  for (let i = 0; i < visits; i += 1) {
    left('shelf');
    document.querySelectorAll(doors)[i].click();
    await until(() => document.querySelector('#reader .tok'));
    await wait(350); // the change of room has ended
    left('article');
    document.querySelector('#tab-read').click();
    await until(() => document.querySelector(doors));
    await wait(350);
  }
  // Chromium cleans up when asked; WebKit does it once enough else has been made
  const most = () => freed.shelf >= visits - 2 && freed.article >= visits - 2;
  for (let i = 0; i < 150 && !most(); i += 1) {
    window.gc?.();
    const other = [];
    for (let j = 0; j < 200_000; j += 1) other.push({ j, text: `x${j}` });
    await wait(60);
  }
  return freed;
}

describe.skipIf(!BROWSERS).each([
  ['chromium', chromium, ['--mute-audio', '--js-flags=--expose-gc']],
  ['webkit', webkit, []],
])('rooms left behind, %s', (name, engine, args) => {
  it('are let go: all but the last ones', async () => {
    const browser = await engine.launch({ headless: true, args });
    try {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        serviceWorkers: 'block',
      });
      await context.route('**/v1/audio/**', (route) =>
        route.request().method() === 'POST' ? route.abort() : route.continue(),
      );
      const page = await context.newPage();
      await page.goto(`${origin}/?entry=shelf`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.body.dataset.ready === '1', null, {
        timeout: 30_000,
      });
      const freed = await page.evaluate(visitAndLeave, VISITS);
      expect(freed.shelf, 'shelves freed').toBeGreaterThanOrEqual(VISITS - 2);
      expect(freed.article, 'articles freed').toBeGreaterThanOrEqual(VISITS - 2);
    } finally {
      await browser.close();
    }
  }, 180_000);
});
