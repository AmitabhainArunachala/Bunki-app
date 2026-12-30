/* global Buffer, document, indexedDB, localStorage, process, sessionStorage, setTimeout, structuredClone, URL, window */
/**
 * One backup holds everything a learner does, walked in the built app (prototypes/corridor/modules/device-copy.mjs, the
 * export and import in corridor.js). An invented learner studies on one device: a saved word, a card of a shipped deck,
 * a card of a collection of their own, a look-up. One file goes to an empty device, and all of it is there. The same file
 * taken back on the first device, which has gone on since, takes no answer away. A changed file changes nothing.
 *
 * The app runs here as the production builder assembles it (KAIRO_SITE_DIR in CI, else assembled once for this file).
 */
import assert from 'node:assert/strict';
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { chromium } from 'playwright-core';
import { afterAll, beforeAll, describe, it } from 'vitest';

import { visitRecord } from '../prototypes/corridor/tools/navigation-runtime-support.mjs';
import { fixture } from '../prototypes/corridor/tools/personal-fixture.mjs';
import { readAppRecord } from '../prototypes/corridor/tools/record-test-support.mjs';
import { resolveCorridorSite } from '../scripts/resolve-corridor-site.mjs';

let site;
let server;
let origin;
let browser;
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
const serve = () =>
  createServer((request, response) => {
    let path = decodeURIComponent(new URL(request.url, 'http://site').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = join(site, path);
    if (!file.startsWith(site) || !existsSync(file)) return void response.writeHead(404).end();
    response.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    createReadStream(file).pipe(response);
  });

const DECK = 'bunki-cloze:n2';
const SECRET = 'invented-key-that-must-not-travel';
async function device(seed) {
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
const home = async (page) => {
  await page.goto(`${origin}/?entry=shelf&ui=en`);
  await page.waitForFunction(() => document.body.dataset.ready === '1');
};
async function answerDeckCard(page) {
  await page.goto(`${origin}/?deck=n2&ui=en`);
  await page.locator('#kp-start:visible').first().click();
  await page.locator('#kp-reveal:visible').first().click();
  const before = await page.evaluate((key) => localStorage.getItem(key), DECK);
  await page.locator('#kp-grade-good:visible').first().click();
  await page.waitForFunction(([key, was]) => localStorage.getItem(key) !== was, [DECK, before]);
}
/** one card of the collection of their own */
async function answerOwnCard(page) {
  const events = async () => (await beside(page)).rows[0]?.progress?.events.length || 0;
  const before = await events();
  await page.goto(`${origin}/?entry=shelf&ui=en&deck=personal`);
  await page.locator('[data-open]').click();
  await page.locator('.pc-controls [data-action="reveal"]').click();
  await page.locator('.pc-controls [data-grade="3"]').click();
  await until(async () => (await events()) > before);
}
/** one card of the SRS Study Room, which is paired with nothing here */
async function answerRoomCard(page) {
  const before = (await roomAnswers(page)).length;
  await home(page);
  await page.locator('#tab-study-room').click();
  const room = page.locator('#srs-study-room [data-study-room-frame]');
  await room.waitFor({ timeout: 60000 });
  const frame = await (await room.elementHandle()).contentFrame();
  await frame.locator('[data-start]:not(:disabled)').first().click();
  await frame.locator('[data-reveal]').first().click();
  await frame.locator('[data-grade="3"]').first().click();
  await until(async () => (await roomAnswers(page)).length > before);
}
async function until(done) {
  const end = Date.now() + 20000;
  while (!(await done())) {
    assert(Date.now() < end, 'it did not come about in time');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}
/** the names of the answers in the record the room opens */
const roomAnswers = (page) =>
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
const beside = (page) =>
  page.evaluate(async () => {
    const local = {};
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (/^bunki-cloze:|^bunki\.reading-encounters/u.test(key))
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
async function exported(page) {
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
async function imported(page, text) {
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

describe('one backup holds everything a learner does', () => {
  beforeAll(async () => {
    site = resolveCorridorSite();
    server = serve();
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: ['--no-sandbox'],
    });
  }, 300000);
  afterAll(async () => {
    await browser?.close();
    server?.close();
  });

  it('carries it to an empty device, and takes nothing away on the device it came from', async () => {
    const old = await device({
      v: 1,
      taken: [{ t: 'word', id: '電話', ts: Date.now() - 86400000 }],
    });
    await home(old.page);
    await answerDeckCard(old.page);
    await answerRoomCard(old.page);
    const room = await roomAnswers(old.page);
    assert.equal(room.length, 1);
    // a collection of their own, brought as a file, and one card of it answered
    await old.page.goto(`${origin}/?entry=shelf&ui=en&deck=personal`);
    await old.page.locator('.pc-file').waitFor({ state: 'attached' });
    await old.page.locator('.pc-file').setInputFiles({
      name: 'own-texts.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(await fixture())),
    });
    await old.page.locator('[data-action="confirm-import"]').click();
    await old.page.locator('.pc-controls [data-action="reveal"]').click();
    await old.page.locator('.pc-controls [data-grade="3"]').click();
    await old.page.waitForFunction(() =>
      /saved/iu.test(document.querySelector('.pc-status, [role="status"]')?.textContent || ''),
    );
    await home(old.page);
    await old.page.evaluate((key) => {
      localStorage.setItem('kairo-ai-provider-v1', JSON.stringify({ credential: key }));
      const { binding } = JSON.parse(localStorage.getItem('kairo-local-record-binding-v1'));
      localStorage.setItem(
        `bunki.reading-encounters.v1:standalone:${binding.accountId}:${binding.learnerId}`,
        JSON.stringify([
          { id: 'cap:1', ts: Date.now(), kind: 'lookup', surface: '駅', lemma: '駅' },
        ]),
      );
    }, SECRET);
    const was = await beside(old.page);
    assert.equal(was.rows.length, 1);
    assert.equal(was.rows[0].progress.events.length, 1, 'the answer in the collection is kept');
    const text = await exported(old.page);
    assert(!text.includes(SECRET), 'the key for the AI stays on the device');
    const file = JSON.parse(text);
    assert.deepEqual([file.format, file.version], ['kairo-backup', 1]);
    const { decks, room: answers, collections, lookups } = file.device.counts;
    assert.deepEqual([decks, answers, collections, lookups], [1, 1, 1, 1]);

    const fresh = await device();
    await home(fresh.page);
    // a changed file is refused whole, before any question
    const changed = structuredClone(file);
    changed.device.local[DECK] = changed.device.local[DECK].replace('"cards"', '"cards" ');
    const refused = await imported(fresh.page, JSON.stringify(changed));
    assert.equal(refused.asked, '');
    assert.match(refused.note, /could not finish/u);
    assert.deepEqual((await beside(fresh.page)).rows, []);

    await fresh.page.reload();
    await fresh.page.waitForFunction(() => document.body.dataset.ready === '1');
    const { asked } = await imported(fresh.page, text);
    assert.match(asked, /This replaces the current record in this browser/u);
    assert.match(
      asked,
      /Also: 1 study deck, 1 answer in the SRS Study Room, 1 collection of your own, 1 look-up\./u,
    );
    assert.doesNotMatch(asked, /is not included/u);
    assert.deepEqual(await beside(fresh.page), was);
    assert.deepEqual(
      (await readAppRecord(fresh.page)).taken.map((row) => row.id),
      ['電話'],
    );
    // the deck and the room go on from it: the next answer is added to the one that came
    assert.deepEqual(await roomAnswers(fresh.page), room);
    await answerRoomCard(fresh.page);
    const gone = await roomAnswers(fresh.page);
    assert.deepEqual([gone.length, gone.includes(room[0])], [2, true]);
    await answerDeckCard(fresh.page);
    const cards = JSON.parse((await beside(fresh.page)).local[DECK]).cards;
    for (const id of Object.keys(JSON.parse(was.local[DECK]).cards))
      assert(cards[id], 'the card that came is still there');
    assert.equal(Object.keys(cards).length, 2);
    await answerOwnCard(fresh.page);
    const own = (await beside(fresh.page)).rows;
    assert.equal(own[0].progress.events.length, 2);

    // the first device has gone on since; its own older file takes nothing away
    await answerDeckCard(old.page);
    await answerRoomCard(old.page);
    await answerOwnCard(old.page);
    const further = await roomAnswers(old.page);
    await home(old.page);
    const later = await beside(old.page);
    assert.notEqual(later.local[DECK], was.local[DECK]);
    assert.equal(later.rows[0].progress.events.length, 2);
    await imported(old.page, text);
    assert.deepEqual(await beside(old.page), later);
    assert.deepEqual(await roomAnswers(old.page), further);

    // a backup made before this existed still comes in, and leaves the decks alone
    const before = structuredClone(file);
    delete before.device;
    const earlier = await imported(old.page, JSON.stringify(before));
    assert.match(earlier.asked, /Separate deck progress is not included\./u);
    assert.deepEqual(await beside(old.page), later);

    // two devices that went on apart: the collection and the room here stay as they are, and the learner is told to keep
    // the file; the deck goes on with the file's answers, and offers this device's own again
    await home(fresh.page);
    const mine = (await beside(fresh.page)).local[DECK];
    const { asked: warned, note } = await imported(fresh.page, await exported(old.page));
    assert.match(warned, /“Put back an earlier record” in that deck brings this device’s back\./u);
    assert.match(
      note,
      /^検証用の文脈, SRS Study Room: this device has work of its own .* Keep the file\.$/u,
    );
    assert.deepEqual(await roomAnswers(fresh.page), gone);
    const now = await beside(fresh.page);
    assert.deepEqual(now.rows, own);
    assert.deepEqual(
      [now.local[DECK], now.local[`${DECK}:before-restore`]],
      [later.local[DECK], mine],
    );

    // with a note of their own in it, a backup names its learner, and an empty device takes that learner on
    await visitRecord(old.page);
    await old.page.locator('#personal-note-input').fill('駅で聞いたことば');
    await old.page.locator('#personal-note-save').click();
    await old.page.waitForFunction(
      () => document.querySelector('#personal-note-input')?.value === '',
    );
    const second = await exported(old.page);
    assert.equal(JSON.parse(second).version, 2);
    const third = await device();
    await home(third.page);
    assert.match((await imported(third.page, second)).asked, /This empty browser will adopt/u);
    assert.deepEqual(await beside(third.page), await beside(old.page));
    assert.equal((await readAppRecord(third.page)).taken[0].id, '電話');
    assert.deepEqual(await roomAnswers(third.page), further);
    for (const { context, errors } of [old, fresh, third]) {
      assert.deepEqual(errors, []);
      await context.close();
    }
  }, 240000);
});
