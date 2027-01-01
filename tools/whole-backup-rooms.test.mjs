/* global document, EventTarget, IDBObjectStore, indexedDB, Storage, localStorage */
/** One backup, taken in while a room or another window stands open (see whole-backup.mjs). */
import assert from 'node:assert/strict';
import { describe, it } from 'vitest';

import { readAppRecord } from '../prototypes/corridor/tools/record-test-support.mjs';
import {
  ENDED,
  ROOM_CLOSED,
  answerIn,
  answerRoomCard,
  device,
  exported,
  home,
  imported,
  press,
  roomAnswers,
  roomFrame,
  until,
} from './whole-backup.mjs';

describe('one backup holds everything a learner does', () => {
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
