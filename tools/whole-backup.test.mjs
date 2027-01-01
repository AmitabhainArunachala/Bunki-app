/* global Buffer, document, localStorage, structuredClone */
/** One backup, carried to other devices and back (see whole-backup.mjs). */
import assert from 'node:assert/strict';
import { describe, it } from 'vitest';

import { visitRecord } from '../prototypes/corridor/tools/navigation-runtime-support.mjs';
import { fixture } from '../prototypes/corridor/tools/personal-fixture.mjs';
import { readAppRecord } from '../prototypes/corridor/tools/record-test-support.mjs';
import {
  CONTEXT,
  DECK,
  SECRET,
  answerContextCard,
  answerDeckCard,
  answerOwnCard,
  answerRoomCard,
  asItIs,
  beside,
  device,
  exported,
  home,
  imported,
  openFrom,
  origin,
  press,
  roomAnswers,
  until,
} from './whole-backup.mjs';

describe('one backup holds everything a learner does', () => {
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
      openFrom(asItIs);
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
      openFrom(january);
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
});
