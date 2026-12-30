/* global Buffer, document, EventTarget, IDBObjectStore, indexedDB, Storage, localStorage, process, sessionStorage, setTimeout, structuredClone, URL, window */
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
let servers;
let origin; // the app with writing switched on
let asItIs;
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

const DECK = 'bunki-cloze:n2';
const CONTEXT = 'bunki-srs-deck:bunki-context-dense-2026'; // the one deck that keeps no log of its answers
/** what an open room says when an import has closed it: true also where the import then left the record here as it was */
const ENDED = '#srs-study-room [role="alert"]';
const ROOM_CLOSED =
  'A backup was imported, so this study screen was closed. Opened again, it goes on with the study record that is now on this device.';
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
async function answerContextCard(page) {
  await page.goto(`${origin}/?deck=context&ui=en`);
  await page.locator('#cd-start').click();
  await page.locator('#cd-got').click();
  const before = await page.evaluate((key) => localStorage.getItem(key), CONTEXT);
  await page.locator('#cd-good').click();
  await page.waitForFunction(([key, was]) => localStorage.getItem(key) !== was, [CONTEXT, before]);
}
/** one card of the collection of their own */
async function answerOwnCard(page) {
  const events = async () => (await beside(page)).rows[0]?.progress?.events.length || 0;
  const before = await events();
  await page.goto(`${origin}/?entry=shelf&ui=en&deck=personal`);
  await page.locator('[data-open]').click();
  await page.locator('.pc-controls [data-action="reveal"]').click();
  await press(page.locator('.pc-controls [data-grade="3"]'), async () => (await events()) > before);
}
/** the SRS Study Room's own page, once it can be answered in */
async function roomFrame(page) {
  const room = page.locator('#srs-study-room [data-study-room-frame]');
  await room.waitFor({ timeout: 60000 });
  const frame = await (await room.elementHandle()).contentFrame();
  await frame.locator('[data-start]:not(:disabled)').first().waitFor();
  return frame;
}
/** one card of the SRS Study Room, which is paired with nothing here */
async function answerRoomCard(page) {
  await home(page);
  await page.locator('#tab-study-room').click();
  await answerIn(page, await roomFrame(page));
}
async function answerIn(page, frame) {
  const before = (await roomAnswers(page)).length;
  await frame.locator('[data-start]:not(:disabled)').first().click();
  await frame.locator('[data-reveal]').first().click();
  const good = frame.locator('[data-grade="3"]').first();
  await press(good, async () => (await roomAnswers(page)).length > before);
}
/** Presses an answer. A page that draws itself anew between press and release loses the press, and the button still
 * stands there: then it is pressed again, as a learner would. */
async function press(button, done) {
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

  it('is read already by the app as it is, which goes on writing the file it always wrote', async () => {
    const january = origin;
    const from = await device();
    await home(from.page);
    await answerDeckCard(from.page);
    await answerRoomCard(from.page);
    const answers = await roomAnswers(from.page);
    await home(from.page);
    const deck = (page) => page.evaluate((key) => localStorage.getItem(key), DECK);
    const answered = await deck(from.page);
    const full = await exported(from.page);
    try {
      origin = asItIs;
      const to = await device();
      await home(to.page);
      const { asked } = await imported(to.page, full);
      assert.match(asked, /Also: 1 study deck, 1 answer in the SRS Study Room/u);
      assert.equal(await deck(to.page), answered);
      assert.deepEqual(await roomAnswers(to.page), answers);

      const file = await exported(to.page);
      assert.deepEqual(
        Object.keys(JSON.parse(file)).sort(),
        Object.keys(JSON.parse(full))
          .filter((key) => key !== 'device')
          .sort(),
      );
      const said = (id) => to.page.locator(id).textContent();
      assert.doesNotMatch(await said('#record-portability-status'), /deck|Study Room|collection/iu);
      assert.match(await said('#settings-import-guide'), /Separate deck progress is excluded/u);
      await until(async () => (await readAppRecord(to.page)).stats?.lastExportTs > 0);
      // taken back, that file says what it lacks and leaves the deck and the room alone
      const again = await imported(to.page, file);
      assert.match(again.asked, /Separate deck progress is not included/u);
      assert.equal(await deck(to.page), answered);
      assert.deepEqual(await roomAnswers(to.page), answers);
      for (const { context, errors } of [from, to]) {
        assert.deepEqual(errors, []);
        await context.close();
      }
    } finally {
      origin = january;
    }
  }, 240000);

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
    await press(old.page.locator('.pc-controls [data-grade="3"]'), async () =>
      Boolean((await beside(old.page)).rows[0]?.progress?.events.length),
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

  it('leaves every deck answer in the deck or one step away, whichever device takes the other’s file', async () => {
    const devices = [await device(), await device()];
    const answersOf = (text) => JSON.parse(text).log.map((row) => row.join(' '));
    const ledgerOf = async ({ page }) => (await beside(page)).local[DECK];
    for (const { page } of devices) {
      await home(page);
      await answerDeckCard(page); // the same first card, on each device by itself
      await answerContextCard(page);
    }
    const contextOf = async ({ page }) => (await beside(page)).local[CONTEXT];
    const context = [await contextOf(devices[0]), await contextOf(devices[1])];
    const [one, two] = context.map((text) => Object.entries(JSON.parse(text).cards)[0]);
    assert.equal(one[0], two[0]);
    assert.notEqual(one[1].last_review, two[1].last_review);
    const own = [];
    const files = [];
    for (const one of devices) {
      own.push(await ledgerOf(one));
      await home(one.page);
      files.push(await exported(one.page));
    }
    assert.equal(answersOf(own[0])[0].split(' ')[0], answersOf(own[1])[0].split(' ')[0]);
    assert.notDeepEqual(answersOf(own[0]), answersOf(own[1]));
    for (const [i, { page, context: browsing, errors }] of devices.entries()) {
      // read before the yes: which record the deck goes on with, and how this device's comes back
      const { asked } = await imported(page, files[1 - i]);
      assert.match(asked, /the deck goes on with the file’s; “Put back an earlier record”/u);
      assert.match(asked, /The context deck may not offer it/u);
      const inDeck = answersOf(await ledgerOf(devices[i]));
      await page.goto(`${origin}/?deck=n2&ui=en`);
      await page.locator('#kp-to-settings:visible').click();
      const back = page.locator('#kp-earlier button');
      await back.first().waitFor();
      assert.match(await back.first().textContent(), /Put back an earlier record/u);
      await back.first().click();
      const offered = answersOf(await page.locator('#kp-backup').inputValue());
      assert.deepEqual(
        new Set([...inDeck, ...offered]),
        new Set([...answersOf(own[0]), ...answersOf(own[1])]),
        'no answer of either device is out of reach',
      );
      await page.locator('#kp-restore[data-arm]').click();
      await until(async () => (await ledgerOf(devices[i])) !== files[1 - i]);
      assert.deepEqual(answersOf(await ledgerOf(devices[i])), answersOf(own[i]));
      // and the other one is offered in its turn
      await back.first().click();
      assert.deepEqual(answersOf(await page.locator('#kp-backup').inputValue()), inDeck);
      // the other family of decks: the file's record stands, and this device's own comes back by the same words
      assert.equal(await contextOf(devices[i]), context[1 - i]);
      await page.goto(`${origin}/?deck=context&ui=en`);
      await page.locator('#cd-put-back-1', { hasText: 'Put back an earlier record' }).click();
      await page.locator('#cd-import-replace').click();
      await until(async () => (await contextOf(devices[i])) === context[i]);
      await page.locator('#cd-put-back-1').waitFor();
      assert.deepEqual(errors, []);
      await browsing.close();
    }
  }, 240000);

  it('ends a room that stands open in another window, and counts no backup that could not read everything', async () => {
    const from = await device();
    await home(from.page);
    await answerRoomCard(from.page);
    const [first] = await roomAnswers(from.page);
    await home(from.page);
    // a journal on each device, so that the import ends with a word to the learner and its page stays as it is
    const journal = (page, text) =>
      page.evaluate(
        (book) => localStorage.setItem('bunki.journal.trial.v1', book),
        JSON.stringify({ v: 1, pages: [{ id: text, text }] }),
      );
    await journal(from.page, '今日は雨');
    const file = await exported(from.page);
    const lastExport = async (page) => (await readAppRecord(page)).stats?.lastExportTs || 0;
    await until(async () => (await lastExport(from.page)) > 0);

    const to = await device();
    await home(to.page);
    await journal(to.page, '明日は晴れ');
    // a room that was opened and left stands behind the page
    await to.page.locator('#tab-study-room').click();
    await (await roomFrame(to.page)).getByRole('button', { name: 'Back to Bunki' }).click();
    await to.page.locator('#srs-study-room').waitFor({ state: 'hidden' });
    const other = await to.context.newPage();
    other.setDefaultTimeout(20000);
    await home(other);
    await other.locator('#tab-study-room').click();
    await roomFrame(other);
    const { asked, note } = await imported(to.page, file);
    assert.match(asked, /1 answer in the SRS Study Room/u);
    assert.match(note, /^Journal: this device has work of its own/u);
    assert.equal(await to.page.locator('#srs-study-room').count(), 0, 'the old room is gone');
    // nothing more is answered into the record that was there: the room says why, and opens on the one in place
    assert.equal(await other.locator(ENDED).textContent(), ROOM_CLOSED);
    await other.locator('#srs-study-room button', { hasText: 'Try opening again' }).click();
    const reopened = await roomFrame(other);
    // and it is still Bunki's own room: the voice switch and the language stay the ones Bunki has
    const voice = () => other.evaluate(() => localStorage.getItem('kairo-voice-by-itself-v2'));
    assert.notEqual(await voice(), 'on');
    const bound = await other.evaluate(() => {
      const { bunkiStudyPort: port } = document.querySelector('[data-study-room-frame]');
      port.voiceOnReveal?.write(true);
      return [port.voiceOnReveal?.read(), port.language?.read()];
    });
    assert.deepEqual(bound, [true, 'en']);
    assert.equal(await voice(), 'on', 'a change made in the room is Bunki’s own');
    await answerIn(other, reopened);
    const now = await roomAnswers(other);
    assert.deepEqual([now.length, now.includes(first)], [2, true]);

    // a store that cannot be read is named, and the reminder to export stays due
    await home(to.page);
    await to.page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const request = indexedDB.open('bunki-personal-collections-v1', 2);
          request.onsuccess = () => (request.result.close(), resolve());
          request.onerror = () => reject(request.error);
        }),
    );
    const before = await lastExport(to.page);
    const part = JSON.parse(await exported(to.page)).device;
    assert.equal(part.counts.room, 2, 'the backup holds the answer given after the import');
    await until(async () =>
      /collections could not be read/u.test(
        await to.page.locator('#record-portability-status').textContent(),
      ),
    );
    await to.page.waitForFunction(() => !document.querySelector('#export-store').disabled);
    assert.equal(await lastExport(to.page), before);
    for (const { context, errors } of [from, to]) {
      assert.deepEqual(errors, []);
      await context.close();
    }
  }, 240000);

  it('loses no answer another window saves in the Study Room while a file goes in', async () => {
    const roomOf = (file) => JSON.parse(file).device.room;
    const from = await device();
    await home(from.page);
    await answerRoomCard(from.page);
    await home(from.page);
    const early = await exported(from.page);
    await answerRoomCard(from.page);
    await home(from.page);
    const later = roomOf(await exported(from.page));
    // The file goes in while another window saves an answer: `first` is this device's record before that answer. The answer
    // is saved either the moment the import has read the record, or the moment it has set the file's name. Without `first`,
    // what is saved is no answer, as when the room is given the day's new cards; it is saved `times` times.
    const meanwhile = async (page, first, at, times = 1) => {
      const module = await page.evaluateHandle("import('/modules/device-copy.mjs')");
      return page.evaluate(
        async ([before, file, when, often, { roomPort }]) => {
          const ask = (request) =>
            new Promise((resolve, reject) => {
              request.onsuccess = () => resolve(request.result);
              request.onerror = () => reject(request.error);
            });
          const name = 'bunki-shared-study:preview-install:v1';
          const own = localStorage.getItem(name);
          const db = await ask(indexedDB.open('bunki-shared-study-preview-v1'));
          const replicas = () => db.transaction('replicas', 'readwrite').objectStore('replicas');
          const rows = await ask(replicas().getAll());
          const answered = rows.find(({ scope }) => scope.installation === own);
          const key = JSON.stringify([
            answered.scope.environment,
            answered.scope.learner,
            answered.scope.installation,
          ]);
          if (before) await ask(replicas().put(before, key));
          let saved = 0;
          const save = () => {
            if (saved === (often ?? Infinity)) return;
            saved += 1;
            const storageRevision = answered.storageRevision + (before ? 0 : saved);
            replicas().put({ ...answered, storageRevision }, key);
          };
          const { getAll } = IDBObjectStore.prototype;
          const { setItem } = Storage.prototype;
          if (when === 'read')
            IDBObjectStore.prototype.getAll = function (...args) {
              const request = getAll.apply(this, args);
              request.addEventListener('success', save);
              return request;
            };
          else
            Storage.prototype.setItem = function (...args) {
              setItem.apply(this, args);
              if (args[0] === name && args[1] !== own) save();
            };
          const said = await roomPort.put(file).then(
            () => 'taken',
            (error) => error.message,
          );
          Object.assign(IDBObjectStore.prototype, { getAll });
          Object.assign(Storage.prototype, { setItem });
          db.close();
          return [saved > 0, said, localStorage.getItem(name) === own];
        },
        [first, later, at, Number.isFinite(times) ? times : null, module],
      );
    };
    /** every record of the room on this device, as the engine keeps it */
    const records = (page) =>
      page.evaluate(
        () =>
          new Promise((resolve) => {
            indexedDB.open('bunki-shared-study-preview-v1').onsuccess = ({ target }) => {
              const db = target.result;
              const all = db.transaction('replicas').objectStore('replicas').getAll();
              all.onsuccess = () => (db.close(), resolve(all.result));
            };
          }),
      );
    const answersIn = ({ local, canonical }) =>
      [...Object.values(local), ...Object.values(canonical)].filter(
        ({ event }) => event.type === 'review',
      ).length;

    // the file's record under the same name: the exchange fails, and the second look finds an answer the file lacks
    const same = await device();
    await home(same.page);
    await imported(same.page, early);
    await answerRoomCard(same.page);
    let here = await roomAnswers(same.page);
    await home(same.page);
    assert.deepEqual(await meanwhile(same.page, JSON.parse(roomOf(early)), 'read'), [
      true,
      'apart',
      true,
    ]);
    assert.deepEqual(
      await roomAnswers(same.page),
      here,
      'the answer saved meanwhile is still there',
    );

    // under a name of its own, in a room that was open without an answer: its name comes back
    const own = await device();
    await home(own.page);
    await own.page.locator('#tab-study-room').click();
    await roomFrame(own.page);
    const [empty] = await records(own.page);
    assert.equal(answersIn(empty), 0);
    await home(own.page);
    await answerRoomCard(own.page);
    here = await roomAnswers(own.page);
    assert.equal(here.length, 1);
    await home(own.page);
    // another window has that room open; what it is told must be true although nothing of the file came in
    const beside = await own.context.newPage();
    for (const at of ['read', 'named']) {
      await home(beside);
      await beside.locator('#tab-study-room').click();
      await roomFrame(beside);
      assert.deepEqual(await meanwhile(own.page, empty, at), [true, 'apart', true], at);
      assert.equal(await beside.locator(ENDED).textContent(), ROOM_CLOSED, at);
      await beside.locator('#srs-study-room button', { hasText: 'Try opening again' }).click();
      await roomFrame(beside);
      assert.deepEqual(await roomAnswers(beside), here, `${at}: the answer is still in the room`);
    }

    // what is saved meanwhile is no answer: the file still goes in, unless it never comes to rest
    const idle = await device();
    await home(idle.page);
    await idle.page.locator('#tab-study-room').click();
    await roomFrame(idle.page);
    await home(idle.page);
    assert.deepEqual(await meanwhile(idle.page, null, 'named', Infinity), [true, 'moved', true]);
    assert.deepEqual(await roomAnswers(idle.page), []);
    await home(idle.page);
    assert.deepEqual(await meanwhile(idle.page, null, 'named'), [true, 'taken', false]);
    assert.equal((await roomAnswers(idle.page)).length, 2);

    // a window that hears of the exchange too late: its room can no longer save under the name that nobody opens
    const late = await device();
    await home(late.page); // the window that opens first is the one that may import
    const other = await late.context.newPage();
    await other.addInitScript(() => {
      const { addEventListener } = EventTarget.prototype;
      EventTarget.prototype.addEventListener = function (type, ...rest) {
        if (!['storage', 'pageshow', 'visibilitychange'].includes(type))
          addEventListener.call(this, type, ...rest);
      };
    });
    await home(other);
    await other.locator('#tab-study-room').click();
    const frame = await roomFrame(other);
    await imported(late.page, early);
    here = await roomAnswers(late.page);
    assert.equal(here.length, 1);
    await frame.locator('[data-start]:not(:disabled)').first().click();
    const good = frame.locator('[data-grade="3"]').first();
    await press(frame.locator('[data-reveal]').first(), () => good.isVisible());
    const unsaved = frame.getByText('The save could not be confirmed.').first();
    await press(good, () => unsaved.isVisible());
    assert.deepEqual((await records(late.page)).map(answersIn).sort(), [0, 1]);
    assert.deepEqual(await roomAnswers(late.page), here);
    for (const { context } of [from, same, own, idle, late]) await context.close();
  }, 240000);
});
