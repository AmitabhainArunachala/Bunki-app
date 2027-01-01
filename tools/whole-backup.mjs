/* global Buffer, document, indexedDB, localStorage, process, sessionStorage, setTimeout, URL, window */
/**
 * One backup holds everything a learner does, walked in the built app (prototypes/corridor/modules/device-copy.mjs, the
 * export and import in corridor.js). An invented learner studies on one device: a saved word, a card of a shipped deck,
 * a card of a collection of their own, a look-up. One file goes to an empty device, and all of it is there. The same file
 * taken back on the first device, which has gone on since, takes no answer away. A changed file changes nothing.
 *
 * The app reads such a file already and does not write one yet (writesPart in device-copy.mjs). The walks run with
 * writing switched on, in what this file's own server hands out; the first one runs the app as it is.
 *
 * The app runs here as the production builder assembles it (KAIRO_SITE_DIR in CI, else assembled once for this file).
 *
 * This is what the walks share. whole-backup.test.mjs walks one file to other devices, whole-backup-rooms.test.mjs what
 * happens to a room that stands open meanwhile, side by side.
 */
import assert from 'node:assert/strict';
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { chromium } from 'playwright-core';
import { afterAll, beforeAll } from 'vitest';

import { visitRecord } from '../prototypes/corridor/tools/navigation-runtime-support.mjs';
import { resolveCorridorSite } from '../scripts/resolve-corridor-site.mjs';

let site;
let servers;
export let origin; // the app with writing switched on, unless a walk asks for the app as it is
export let asItIs;
/** The walks that follow open this address. */
export function openFrom(address) {
  origin = address;
}
export let browser;
const TYPES = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.html': 'text/html',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
};
const OFF = 'writesPart() { return false; }';
const serve = (writing) =>
  createServer((request, response) => {
    let path = decodeURIComponent(new URL(request.url, 'http://site').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = join(site, path);
    if (!file.startsWith(site) || !existsSync(file)) return void response.writeHead(404).end();
    response.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    if (!writing || path !== '/modules/device-copy.mjs')
      return void createReadStream(file).pipe(response);
    const own = readFileSync(file, 'utf8');
    assert.equal(
      own.split(OFF).length,
      2,
      'the one place that says whether Export writes the part',
    );
    response.end(own.replace(OFF, OFF.replace('false', 'true')));
  });

export const DECK = 'bunki-cloze:n2';
export const CONTEXT = 'bunki-srs-deck:bunki-context-dense-2026'; // the one deck that keeps no log of its answers
/** what an open room says when an import has closed it: true also where the import then left the record here as it was */
export const ENDED = '#srs-study-room [role="alert"]';
export const ROOM_CLOSED =
  'A backup was imported, so this study screen was closed. Opened again, it goes on with the study record that is now on this device.';
export const SECRET = 'invented-key-that-must-not-travel';
export async function device(seed) {
  const context = await browser.newContext({
    viewport: { width: 1180, height: 900 },
    acceptDownloads: true,
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  if (seed)
    await page.addInitScript((record) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('kairo-corridor-v1', JSON.stringify(record));
    }, seed);
  return { context, page, errors };
}
export const home = async (page) => {
  await page.goto(`${origin}/?entry=shelf&ui=en`);
  await page.waitForFunction(() => document.body.dataset.ready === '1');
};
export async function answerDeckCard(page) {
  await page.goto(`${origin}/?deck=n2&ui=en`);
  await page.locator('#kp-start:visible').first().click();
  await page.locator('#kp-reveal:visible').first().click();
  const before = await page.evaluate((key) => localStorage.getItem(key), DECK);
  await page.locator('#kp-grade-good:visible').first().click();
  await page.waitForFunction(([key, was]) => localStorage.getItem(key) !== was, [DECK, before]);
}
export async function answerContextCard(page) {
  await page.goto(`${origin}/?deck=context&ui=en`);
  await page.locator('#cd-start').click();
  await page.locator('#cd-got').click();
  const before = await page.evaluate((key) => localStorage.getItem(key), CONTEXT);
  await page.locator('#cd-good').click();
  await page.waitForFunction(([key, was]) => localStorage.getItem(key) !== was, [CONTEXT, before]);
}
/** one card of the collection of their own */
export async function answerOwnCard(page) {
  const events = async () => (await beside(page)).rows[0]?.progress?.events.length || 0;
  const before = await events();
  await page.goto(`${origin}/?entry=shelf&ui=en&deck=personal`);
  await page.locator('[data-open]').click();
  await page.locator('.pc-controls [data-action="reveal"]').click();
  await press(page.locator('.pc-controls [data-grade="3"]'), async () => (await events()) > before);
}
/** the SRS Study Room's own page, once it can be answered in */
export async function roomFrame(page) {
  const room = page.locator('#srs-study-room [data-study-room-frame]');
  await room.waitFor({ timeout: 60000 });
  const frame = await (await room.elementHandle()).contentFrame();
  await frame.locator('[data-start]:not(:disabled)').first().waitFor();
  return frame;
}
/** one card of the SRS Study Room, which is paired with nothing here */
export async function answerRoomCard(page) {
  await home(page);
  await page.locator('#tab-study-room').click();
  await answerIn(page, await roomFrame(page));
}
export async function answerIn(page, frame) {
  const before = (await roomAnswers(page)).length;
  await frame.locator('[data-start]:not(:disabled)').first().click();
  await frame.locator('[data-reveal]').first().click();
  const good = frame.locator('[data-grade="3"]').first();
  await press(good, async () => (await roomAnswers(page)).length > before);
}
/** Presses an answer. A page that draws itself anew between press and release loses the press, and the button still
 * stands there: then it is pressed again, as a learner would. */
export async function press(button, done) {
  for (let times = 0; times < 3; times += 1) {
    if (!times || (await button.isVisible())) await button.click();
    const end = Date.now() + 5000;
    while (Date.now() < end) {
      if (await done()) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  await until(done);
}
export async function until(done) {
  const end = Date.now() + 20000;
  while (!(await done())) {
    assert(Date.now() < end, 'it did not come about in time');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}
/** the names of the answers in the record the room opens */
export const roomAnswers = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.open('bunki-shared-study-preview-v1');
        request.onupgradeneeded = () => request.transaction.abort();
        request.onerror = (event) => (event.preventDefault(), resolve([]));
        request.onsuccess = () => {
          const all = request.result.transaction('replicas').objectStore('replicas').getAll();
          all.onsuccess = () => {
            request.result.close();
            const mine = localStorage.getItem('bunki-shared-study:preview-install:v1');
            const row = all.result.find(({ scope }) => scope.installation === mine);
            const events = [
              ...Object.values(row?.canonical || {}),
              ...Object.values(row?.local || {}),
            ];
            resolve(
              events
                .filter(({ event }) => event.type === 'review')
                .map(({ event, bodyHash }) => `${event.id} ${bodyHash}`)
                .sort(),
            );
          };
        };
      }),
  );
/** what is kept beside the record, as the app itself keeps it */
export const beside = (page) =>
  page.evaluate(async () => {
    const local = {};
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (/^bunki-(?:cloze|srs-deck):|^bunki\.reading-encounters/u.test(key))
        local[key.replace(/standalone:.+$/u, 'standalone:me')] = localStorage.getItem(key);
    }
    const rows = await new Promise((resolve, reject) => {
      const request = indexedDB.open('bunki-personal-collections-v1');
      request.onupgradeneeded = () => request.transaction.abort();
      request.onerror = (event) => (event.preventDefault(), resolve([]));
      request.onsuccess = () => {
        const all = request.result.transaction('collections').objectStore('collections').getAll();
        all.onsuccess = () => (request.result.close(), resolve(all.result));
        all.onerror = () => reject(all.error);
      };
    });
    return {
      local,
      rows: rows.map(({ id, collection, progress }) => ({ id, collection, progress })),
    };
  });
export async function exported(page) {
  await visitRecord(page);
  const download = page.waitForEvent('download');
  await page.locator('#export-store').click();
  const text = readFileSync(await (await download).path(), 'utf8');
  await page.waitForFunction(
    () => document.querySelector('#record-portability-status')?.textContent,
  );
  return text;
}
/** Chooses the file and says yes. Gives the question that was asked, or '' and the note when the file was refused. */
export async function imported(page, text) {
  await visitRecord(page);
  await page.locator('#import-store:enabled').waitFor();
  const asked = [];
  const answer = (dialog) => (asked.push(dialog.message()), dialog.accept());
  page.on('dialog', answer);
  await page.evaluate(() => (window.beforeImport = true));
  await page.locator('#import-file').setInputFiles({
    name: 'kairo-2031-01-01.json',
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  });
  await page.waitForFunction(
    () =>
      (!window.beforeImport && document.body?.dataset.ready === '1') ||
      (window.beforeImport && document.querySelector('#record-portability-status')?.textContent),
  );
  page.off('dialog', answer);
  assert(asked.length <= 1, 'asked once at most');
  return {
    asked: asked[0] || '',
    note: await page.evaluate(
      () => document.querySelector('#record-portability-status')?.textContent || '',
    ),
  };
}

beforeAll(async () => {
  site = resolveCorridorSite();
  servers = [serve(true), serve(false)];
  for (const server of servers)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  [origin, asItIs] = servers.map((server) => `http://127.0.0.1:${server.address().port}`);
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox'],
  });
}, 300000);
afterAll(async () => {
  await browser?.close();
  for (const server of servers || []) server.close();
});
