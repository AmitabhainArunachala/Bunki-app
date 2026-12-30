/**
 * The part of a backup beside the study record (prototypes/corridor/modules/device-copy.mjs): what travels, what never
 * does, and that putting it back takes no answer away. Every learner here is invented.
 */
/* global structuredClone, URL */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  addDevicePart,
  besideNote,
  importGuide,
  leftNote,
  refusalNote,
  unkeptNote,
  ROOM_LARGE,
  ROOM_UNREAD,
  UNREAD,
  carriedPlace,
  joinCollection,
  learnerOf,
  putDevicePart,
  readDevicePart,
  writesPart,
} from '../prototypes/corridor/modules/device-copy.mjs';
import { createEngine } from '../prototypes/corridor/decks/personal/engine.mjs';
import { mergeEnrichment } from '../prototypes/corridor/decks/personal/enrichment.mjs';
import { DB_NAME } from '../prototypes/corridor/decks/personal/store.mjs';
import { enrichmentFixture, fixture } from '../prototypes/corridor/tools/personal-fixture.mjs';
import * as srs from '../prototypes/corridor/modules/srs-days.mjs';
import { createStandaloneIntentJournal } from '../prototypes/corridor/study-engine-adapter.mjs';
import * as fsrs from '../prototypes/corridor/vendor/shared-study-engine/client/vendor/ts-fsrs.mjs';
import { DEVICE_PART, LEARNER_PLACES } from '../scripts/ci/learner-places.mjs';

const scope = { accountId: 'account-1', learnerId: 'learner-1' };
const me = learnerOf(scope);
const sha256 = async (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
function device(entries = {}, { room = Infinity } = {}) {
  const map = new Map(Object.entries(entries));
  const used = () => [...map.values()].reduce((n, text) => n + text.length, 0);
  return {
    map,
    all: () => Object.fromEntries([...map].sort(([a], [b]) => (a < b ? -1 : 1))),
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (key) => map.get(key) ?? null,
    setItem(key, text) {
      if (used() + text.length > room) throw new Error('QuotaExceededError');
      map.set(key, String(text));
    },
  };
}
const collections = (rows = []) => ({
  rows,
  list: async () => rows,
  check: async (row) => {
    if (!row?.id || !row.collection) throw new Error('bad collection');
    return row;
  },
  put: async (row) => void rows.push(row),
});
const roomOf = (text = null) => ({
  text,
  async read() {
    return this.text;
  },
  async put(one) {
    this.text = one;
  },
});
const ports = (storage, personal = collections(), who = scope, room = roomOf()) => ({
  storage,
  scope: who,
  personal,
  room,
  sha256,
  srs,
});
const TRIAL = 'test-bunki-shared-preview';
const roomText = (answers, installation = 'test-bunki-one') =>
  JSON.stringify({
    format: 'nsrs-replica-store/v1',
    storageRevision: 3,
    scope: { environment: TRIAL, learner: TRIAL, installation },
    canonical: Object.fromEntries([
      [
        '1',
        { bodyHash: 'g', event: { id: '@server:1', install: '@server', type: 'permit-grant' } },
      ],
      ...answers.map((hash, i) => [
        String(i + 2),
        {
          bodyHash: hash,
          event: { id: `${installation}:${i + 1}`, install: installation, type: 'review' },
        },
      ]),
    ]),
    local: {},
  });
const DONE = { failed: 0, apart: [], moved: false };
/** a part with a fingerprint that fits, however wrong it is otherwise */
const stamped = async (part) => {
  const { version, local, room, personal, left } = part;
  return { ...part, sha256: await sha256({ version, local, room, personal, left }) };
};
const at = (day) => new Date(Date.UTC(2031, 0, day)).toISOString();
/** A deck's ledger from the days on which each card was answered: { a: [1, 4] }. Only the first family keeps a log. */
const ledger = (family, deckId, cards) => {
  const days = Object.entries(cards).map(([id, d]) => [id, [d].flat()]);
  const card = (on) => ({ introducedAt: at(on[0]), last_review: at(on.at(-1)), reps: on.length });
  const log = days.flatMap(([id, on]) => on.map((d) => [id, 3, at(d)]));
  return JSON.stringify({
    format: family === 'bunki-cloze' ? 'bunki-cloze-state' : 'bunki-srs-deck-state',
    version: 1,
    deckId,
    cards: Object.fromEntries(days.map(([id, on]) => [id, card(on)])),
    ...(family === 'bunki-cloze' ? { log: log.sort((a, b) => (a[2] < b[2] ? -1 : 1)) } : {}),
  });
};
const LOOKS = `bunki.reading-encounters.v1:standalone:${me}`;
const NEXT = `bunki.intent-journal.v1:${me}`;
const full = () => ({
  'bunki-cloze:kotoba': ledger('bunki-cloze', 'kotoba', { a: 4, b: 9 }),
  'bunki-cloze:kotoba:before-restore': ledger('bunki-cloze', 'kotoba', { a: 2 }),
  'bunki-cloze:prefs:v3:kotoba': '{"speed":2}',
  'bunki-srs-deck:dense': ledger('bunki-srs-deck', 'dense', { x: 3 }),
  'bunki-srs-deck:dense:look': '{"vertical":true}',
  'kairo-guided-session-v1:first': '{"version":1}',
  'bunki-goal-v1': '{"v":1,"none":true}',
  'bunki.poster.practice.v1': '{"v":1,"entries":[]}',
  'bunki.journal.trial.v1': '{"v":1,"pages":[{"id":"p1","text":"今日は雨"}]}',
  [LOOKS]: JSON.stringify([{ id: 'c1', ts: 1, surface: '駅' }]),
  [NEXT]: JSON.stringify({
    learner: me,
    entries: [{ cmdId: 'bunki-corridor:account-1:intent:1', learner: me, surface: '駅' }],
  }),
});
const SECRET = {
  'kairo-ai-provider-v1': '{"credential":"TOP-SECRET"}',
  'kairo-ai-key': 'TOP-SECRET',
  'kairo-local-record-binding-v1': 'TOP-SECRET',
  'bunki.reading-encounters.v1:standalone:a-2:l-2': '[{"surface":"TOP-SECRET"}]',
  'bunki.intent-journal.v1:a-2:l-2': 'TOP-SECRET',
  'bunki.intent-journal.v1:local': 'TOP-SECRET',
  'bunki-cloze:prefs': 'TOP-SECRET',
  'something-new': 'TOP-SECRET',
};
const record = '{"format":"kairo-backup","version":2}';
const copyOf = async (storage, personal, fits = () => true) =>
  addDevicePart(record, { ...ports(storage, personal), fits }, true);
const partOf = async (storage, personal) =>
  JSON.parse((await copyOf(storage, personal)).text).device;

describe('the part of a backup beside the record', () => {
  it('comes back on an empty device exactly as it was, and a second time changes nothing', async () => {
    const own = [{ id: 'mine', collection: { title: '私の文' }, progress: { events: [1] } }];
    const part = await partOf(device({ ...full(), ...SECRET }), collections(own));
    expect(JSON.stringify(part)).not.toContain('TOP-SECRET');
    expect(part.counts).toEqual({ decks: 2, room: 0, collections: 1, lookups: 1, places: 11 });
    const there = device();
    const shelf = collections();
    const checked = await readDevicePart(part, ports(there, shelf));
    expect(there.length).toBe(0); // checking writes nothing
    expect(await putDevicePart(checked, ports(there, shelf))).toEqual(DONE);
    expect(there.map).toEqual(new Map(Object.entries(full()).sort(([a], [b]) => (a < b ? -1 : 1))));
    expect(shelf.rows).toEqual(own);
    const once = there.all();
    await putDevicePart(checked, ports(there, shelf));
    expect(there.all()).toEqual(once);
  });
  it('names no learner, and belongs to whoever the record is put back for', async () => {
    const text = (await copyOf(device(full()))).text;
    expect(text).not.toMatch(/account-1|learner-1/u);
    const who = { accountId: 'account-9', learnerId: 'learner-9' };
    const there = device();
    const to = ports(there, collections(), who);
    expect(await putDevicePart(await readDevicePart(JSON.parse(text).device, to), to)).toEqual(
      DONE,
    );
    const as = (one) =>
      one.replaceAll('account-1', 'account-9').replaceAll('learner-1', 'learner-9');
    for (const key of [LOOKS, NEXT]) expect(there.getItem(as(key))).toBe(as(full()[key]));
    expect(there.getItem(NEXT)).toBeNull();
  });
  it('changes ids where ids stand, and no word of the learner that looks like a mark', async () => {
    const ids = (n) => ({
      accountId: `local-account:${n}1111111-2222-4333-8444-555555555555`,
      learnerId: `local-learner:${n}6666666-7777-4888-9999-aaaaaaaaaaaa`,
    });
    const [here, away] = [ids(1), ids(2)];
    const of = ({ accountId, learnerId }) => `${accountId}:${learnerId}`;
    const said = '<learner> と <account> と <account>:<learner>';
    const looks = [{ id: 'cap:1:1', ts: 1, surface: '<learner>', contextSentence: said }];
    // the engine's own journal writes one of each kind of row, and a draft
    const from = device({
      [`bunki.reading-encounters.v1:standalone:${of(here)}`]: JSON.stringify(looks),
    });
    const next = (scope) => `bunki.intent-journal.v1:${of(scope)}`;
    const journal = createStandaloneIntentJournal({
      storage: from,
      storageKey: next(here),
      learner: of(here),
      installId: `bunki-corridor:${here.accountId}`,
    });
    const asked = journal.append('card-request', { surface: '<learner>', contextSentence: said });
    const draftId = `draft:${asked.cmdId}`;
    journal.append('queue-pin', { taskKey: 'word:1' });
    journal.append('undo', { targetCmdId: asked.cmdId });
    journal.append('draft-confirm', { draftId, disposition: 'save' });
    journal.updateDraft(draftId, { requestCmdId: asked.cmdId, surface: '<learner>', note: said });
    await journal.flush();
    const text = from.getItem(next(here));
    expect(text.split(said).length).toBe(3);

    const own = { ...ports(from, collections(), here), fits: () => true };
    const { text: file, left } = await addDevicePart(record, own, true);
    expect(left).toEqual([]);
    expect(file).not.toMatch(/1111111-|6666666-/u);
    for (const scope of [here, away]) {
      const there = device();
      const to = ports(there, collections(), scope);
      expect(await putDevicePart(await readDevicePart(JSON.parse(file).device, to), to)).toEqual(
        DONE,
      );
      const as = (one) =>
        one.replaceAll(here.accountId, scope.accountId).replaceAll(here.learnerId, scope.learnerId);
      expect(there.all()).toEqual(
        Object.fromEntries(Object.entries(from.all()).map(([key, one]) => [as(key), as(one)])),
      );
    }
  });
  it('leaves a backup as it was when there is nothing beside the record', async () => {
    expect(await copyOf(device(SECRET))).toEqual({ text: record, left: [], unread: false });
    expect(await readDevicePart(undefined, ports(device()))).toBeNull();
  });
  it('is read already and not yet written', async () => {
    expect(writesPart()).toBe(false);
    const nobody = async () => Promise.reject(new Error('read'));
    const closed = { ...ports(device(full()), { list: nobody }), room: { read: nobody } };
    expect(await addDevicePart(record, { ...closed, fits: () => false })).toEqual({
      text: record,
      left: [],
      unread: false,
    });
    const en = (_ja, text) => text;
    expect(importGuide(en)).toMatch(/Separate deck progress is excluded\.$/u);
    expect(importGuide(en, true)).toMatch(/A backup also holds your study decks/u);
  });
  it('never takes an answer away', async () => {
    const put = async (here, text, key = 'bunki-cloze:kotoba') => {
      const storage = device({ [key]: here });
      const part = await partOf(device({ [key]: text }));
      expect(
        await putDevicePart(await readDevicePart(part, ports(storage)), ports(storage)),
      ).toEqual(DONE);
      return storage.all();
    };
    const older = ledger('bunki-cloze', 'kotoba', { a: 4 });
    const newer = ledger('bunki-cloze', 'kotoba', { a: [4, 6], b: 7 });
    const other = ledger('bunki-cloze', 'kotoba', { a: [4, 5], c: 8 });
    // the same card answered on two devices, each without the other: neither goes on from the other, whatever the dates
    const [early, late] = [{ a: [1, 2] }, { a: 9 }].map((on) =>
      ledger('bunki-cloze', 'kotoba', on),
    );
    // one beginning, then one answer on each device
    const [left, right] = [5, 6].map((d) => ledger('bunki-cloze', 'kotoba', { a: [4, d] }));
    // what is here goes on from the file: it stays
    expect(await put(newer, older)).toEqual({ 'bunki-cloze:kotoba': newer });
    // the file goes on from what is here, or the two went different ways: both are kept
    for (const [here, file] of [
      [older, newer],
      [newer, other],
      [late, early],
      [early, late],
      [left, right],
      [right, left],
    ])
      expect(await put(here, file)).toEqual({
        'bunki-cloze:kotoba': file,
        'bunki-cloze:kotoba:before-restore': here,
      });
    // a ledger that cannot be read never takes the place of one that can
    expect(await put(newer, '{broken')).toEqual({
      'bunki-cloze:kotoba': newer,
      'bunki-cloze:kotoba:quarantine': '{broken',
    });
    const looks = (...ids) => JSON.stringify(ids.map((n) => ({ id: `c${n}`, ts: n })));
    expect(await put(looks(1, 3), looks(1, 2), LOOKS)).toEqual({ [LOOKS]: looks(1, 2, 3) });
    expect(await put('here', 'file', 'bunki-goal-v1')).toEqual({ 'bunki-goal-v1': 'here' });
  });
  it('knows whether one record of a deck goes on from another', () => {
    const { goesOnFrom } = srs;
    const cloze = (cards) => JSON.parse(ledger('bunki-cloze', 'kotoba', cards));
    const both = (now, was) => [goesOnFrom(now, was), goesOnFrom(was, now)];
    expect(both(cloze({ a: [1, 3], b: 2 }), cloze({ a: 1 }))).toEqual(['yes', 'no']);
    expect(both(cloze({ a: [1, 3] }), cloze({ a: [1, 3] }))).toEqual(['yes', 'yes']);
    // more answers and a later date, and still one answer of the other is missing: only the log tells
    const [more, less] = [cloze({ a: [1, 5, 6, 7] }), cloze({ a: [1, 4] })];
    expect(both(more, less)).toEqual(['no', 'no']);
    expect(both({ cards: more.cards }, { cards: less.cards })).toEqual(['unsure', 'no']);
    // two devices gave one more answer each to the same card: neither goes on from the other, with a log or without
    const [here, there] = [cloze({ a: [1, 3] }), cloze({ a: [1, 4] })];
    expect(both(here, there)).toEqual(['no', 'no']);
    expect(both({ cards: here.cards }, { cards: there.cards })).toEqual(['no', 'no']);
    // where the card has no date it began at, not even its only answer is known to be the same one
    const bare = (reps, at) => ({ cards: { a: { reps, last_review: at } } });
    expect(goesOnFrom(bare(2, '2030-01-05T09:00:00.000Z'), bare(1, null))).toBe('unsure');
    // the device's clock went back: the next answers stand at the instant of the last one, and are answers all the same
    const [before, since] = [cloze({ a: [1, 3] }), cloze({ a: [1, 3, 3] })];
    expect(both(since, before)).toEqual(['yes', 'no']);
    expect(both({ cards: since.cards }, { cards: before.cards })).toEqual(['unsure', 'no']);
    // what a deck itself would pass over is no answer: a damaged card, a log that is none
    expect(both({ cards: { x: null }, log: 'none' }, { cards: {} })).toEqual(['yes', 'yes']);
    // a card without a date still counts as one
    expect(both({ cards: { y: { reps: 1, last_review: null } } }, { cards: {} })).toEqual([
      'yes',
      'no',
    ]);
    // a log keeps 5,000 answers: what it has let go is not missing, and what it should still hold is
    const days = Array.from({ length: 5010 }, (_, i) => i + 1);
    const long = cloze({ a: days });
    const short = { ...long, log: long.log.slice(-5000) };
    expect(goesOnFrom(short, cloze({ a: days.slice(0, 40) }))).toBe('yes');
    expect(goesOnFrom(short, cloze({ a: 1 }))).toBe('yes');
    // nothing of the other log is left in the full one: its later answers may be this device's or another's
    expect(goesOnFrom(short, cloze({ a: days.slice(0, 5) }))).toBe('unsure');
    const apart = cloze({ a: days.slice(0, 40) });
    apart.log.splice(30, 0, ['a', 1, '2031-02-01T09:00:00.000Z']);
    expect(goesOnFrom(short, apart)).toBe('no');
  });
  it('tells the learner to keep the file where a deck without a log cannot tell', async () => {
    const dense = (cards) => ledger('bunki-srs-deck', 'dense', cards);
    const put = async (here, file) => {
      const storage = device({ 'bunki-srs-deck:dense': here });
      const part = await partOf(device({ 'bunki-srs-deck:dense': file }));
      const outcome = await putDevicePart(
        await readDevicePart(part, ports(storage)),
        ports(storage),
      );
      return { ...outcome, all: storage.all() };
    };
    // one answer, and further ones here since: that one is in them
    const one = dense({ a: 1 });
    const here = dense({ a: [1, 5, 6] });
    expect(await put(here, one)).toEqual({ ...DONE, all: { 'bunki-srs-deck:dense': here } });
    // several answers in the file, and later ones here: the second may have been given on the other device alone
    const outcome = await put(here, dense({ a: [1, 4] }));
    expect([outcome.failed, outcome.all]).toEqual([0, { 'bunki-srs-deck:dense': here }]);
    expect(unkeptNote(outcome, (_ja, en) => en)).toMatch(
      /^Study deck: this device has work of its own .* Keep the file\.$/u,
    );
    // so it is in a deck with a log, once the full log holds nothing of the file's
    const days = Array.from({ length: 5010 }, (_, i) => i + 1);
    const long = JSON.parse(ledger('bunki-cloze', 'kotoba', { a: days }));
    const full = JSON.stringify({ ...long, log: long.log.slice(-5000) });
    const storage = device({ 'bunki-cloze:kotoba': full });
    const file = await partOf(
      device({ 'bunki-cloze:kotoba': ledger('bunki-cloze', 'kotoba', { a: [1, 4] }) }),
    );
    expect(
      (await putDevicePart(await readDevicePart(file, ports(storage)), ports(storage))).apart,
    ).toEqual([':deck']);
    expect(storage.all()).toEqual({ 'bunki-cloze:kotoba': full });
  });
  it('sets a third, different text aside under the next free name', async () => {
    const [one, two, three] = [1, 2, 3].map((d) => ledger('bunki-srs-deck', 'dense', { [d]: d }));
    const storage = device({
      'bunki-srs-deck:dense': two,
      'bunki-srs-deck:dense:before-import': one,
    });
    const part = await partOf(device({ 'bunki-srs-deck:dense': three }));
    await putDevicePart(await readDevicePart(part, ports(storage)), ports(storage));
    expect(storage.all()).toEqual({
      'bunki-srs-deck:dense': three,
      'bunki-srs-deck:dense:before-import': one,
      'bunki-srs-deck:dense:before-import:2': two,
    });
  });
  it('is refused whole when anything in it does not hold', async () => {
    const good = await partOf(device(full()));
    const sealed = async (change) => {
      const part = structuredClone(good);
      change(part);
      return stamped(part);
    };
    const counted = (part) => void (part.counts.places += 1);
    for (const [why, part] of Object.entries({
      'an answer changed': { ...good, local: { ...good.local, 'bunki-goal-v1': 'N1' } },
      'a later version': { ...good, version: 2 },
      'an unknown field': { ...good, more: 1 },
      'no part at all': null,
      'a password': await sealed((p) => ((p.local['kairo-ai-key'] = 'x'), counted(p))),
      'another learner': await sealed((p) => ((p.local[NEXT] = '{}'), counted(p))),
      'a number': await sealed((p) => void (p.local['bunki-goal-v1'] = 1)),
      'a wrong count': await sealed(counted),
    }))
      await expect(readDevicePart(part, ports(device())), why).rejects.toThrow();
  });
  it('gives the record even when the rest does not fit, and names what is missing', async () => {
    const row = (title, size) => ({ id: title, collection: { title }, progress: 'x'.repeat(size) });
    const own = collections([row('大きい', 5000), row('小さい', 50)]);
    const fits = (most) => (text) => text.length <= most;
    const some = await copyOf(device(full()), own, fits(4500));
    expect(some.left).toEqual(['大きい']);
    const part = JSON.parse(some.text).device;
    expect([part.personal.length, part.left]).toEqual([1, ['大きい']]);
    expect((await readDevicePart(part, ports(device()))).left).toEqual(['大きい']);
    const none = await copyOf(device(full()), own, fits(100));
    expect(none).toEqual({ text: record, left: ['大きい', '小さい', ''], unread: false });
  });
  it('carries the Study Room of a device that is paired with nothing, whole', async () => {
    const text = roomText(['a', 'b']);
    const from = ports(device(), collections(), scope, roomOf(text));
    const made = await addDevicePart(record, { ...from, fits: () => true }, true);
    const part = JSON.parse(made.text).device;
    expect([part.room, part.counts.room]).toEqual([text, 2]);
    expect(besideNote(part, (_ja, en) => en)).toMatch(/^Also: 2 answers in the SRS Study Room\./u);
    const to = ports(device());
    expect(await putDevicePart(await readDevicePart(part, to), to)).toEqual(DONE);
    expect(to.room.text).toBe(text);
    // a room that is another learner's, or no such record at all, is refused
    for (const other of [roomText(['a'], 'nsrs-iphone'), '{}', 'x', text.replaceAll(TRIAL, 'l')])
      await expect(readDevicePart(await stamped({ ...part, room: other }), to)).rejects.toThrow();
  });
  it('says so when the Study Room does not fit, cannot be read, or cannot be joined', async () => {
    const en = (_ja, text) => text;
    const some = { ...ports(device(full())), room: roomOf(roomText(['a'.repeat(4000)])) };
    const large = await addDevicePart(
      record,
      { ...some, fits: (text) => text.length < 4000 },
      true,
    );
    expect([large.left, large.unread]).toEqual([[ROOM_LARGE], false]);
    expect(JSON.parse(large.text).device.room).toBe(null);
    // the room has no export of its own to send anybody to; a collection has
    expect(leftNote(large.left, en)).toBe('Too large to include: SRS Study Room.');
    expect(leftNote(['旅の文'], en)).toMatch(/Export each from its own screen\.$/u);
    expect(leftNote([''], en)).toMatch(/SRS Study Room.*could not be included/u);
    some.room.read = async () => Promise.reject(new Error('store-blocked'));
    const unread = await addDevicePart(record, { ...some, fits: () => true }, true);
    expect([unread.left, unread.unread]).toEqual([[ROOM_UNREAD], true]);
    expect(leftNote(unread.left, en)).toMatch(/Study Room could not be read/u);
    const part = JSON.parse(
      (
        await addDevicePart(
          record,
          { ...some, room: roomOf(roomText(['a'])), fits: () => true },
          true,
        )
      ).text,
    ).device;
    const to = ports(device());
    to.room.put = async () => Promise.reject(new Error('apart'));
    const outcome = await putDevicePart(await readDevicePart(part, to), to);
    expect(outcome).toEqual({ ...DONE, apart: [ROOM_LARGE] });
    expect(unkeptNote(outcome, en)).toMatch(/^SRS Study Room: this device has work of its own/u);
    expect(unkeptNote(DONE, en)).toBe('');
    // the room was in use while the file came in: that is no lack of space, and is not said to be one
    to.room.put = async () => Promise.reject(new Error('moved'));
    const moved = await putDevicePart(await readDevicePart(part, to), to);
    expect(moved).toEqual({ ...DONE, moved: true });
    expect(unkeptNote(moved, en)).toBe(
      'Your record is restored. The SRS Study Room changed while the file came in, so it stays as it is. ' +
        'Close other Bunki windows, reload, and import the same file again.',
    );
    expect(unkeptNote({ ...moved, failed: 1 }, en)).toMatch(
      /^Your record is restored, but [^.]+\. Free some space, [^.]+\. The SRS Study Room changed/u,
    );
  });
  it('never writes over a journal that has pages of its own', async () => {
    const KEY = 'bunki.journal.trial.v1';
    const book = (...pages) =>
      JSON.stringify({ v: 1, pages: pages.map(([id, text]) => ({ id, text })) });
    const after = async (here, file) => {
      const there = device(here ? { [KEY]: here } : {});
      const part = await partOf(device({ [KEY]: file }));
      let outcome;
      for (let twice = 0; twice < 2; twice += 1)
        outcome = await putDevicePart(await readDevicePart(part, ports(there)), ports(there));
      const told = unkeptNote(outcome, (_ja, en) => en);
      expect(told).toMatch(there.map.size > 1 ? /^Journal: this device has work/u : /^$/u);
      return there.all();
    };
    const short = book(['a', '雨']);
    const long = book(['a', '雨が降った'], ['b', '晴れ']);
    const other = book(['c', '雪']);
    expect(await after(null, long)).toEqual({ [KEY]: long });
    expect(await after(book(), long)).toEqual({ [KEY]: long });
    expect(await after(short, long)).toEqual({ [KEY]: long });
    expect(await after(long, short)).toEqual({ [KEY]: long });
    expect(await after(long, other)).toEqual({ [KEY]: long, [`${KEY}.unread.1`]: other });
    // a page written anew here is not the older one, however much longer that was
    const anew = book(['a', '晴れ']);
    expect(await after(anew, long)).toEqual({ [KEY]: anew, [`${KEY}.unread.1`]: long });
  });
  it('puts a journal back only where nothing that stands in the one here would go', async () => {
    const KEY = 'bunki.journal.trial.v1';
    const look = { quote: '雨は降', at: 0, tries: ['雨が降'], shown: true, also: null };
    const page = (more) => ({ id: 'a', step: 'write', text: '雨', looks: [], mends: [], ...more });
    const book = (more) => ({
      v: 1,
      habit: null,
      pages: [],
      notes: [],
      led: true,
      level: 1,
      ...more,
    });
    const after = async (here, file) => {
      const text = (one) => (typeof one === 'string' ? one : JSON.stringify(one));
      const there = device({ [KEY]: text(here) });
      const part = await partOf(device({ [KEY]: text(file) }));
      const { apart } = await putDevicePart(await readDevicePart(part, ports(there)), ports(there));
      const stands = there.all();
      expect(await putDevicePart(await readDevicePart(part, ports(there)), ports(there))).toEqual({
        ...DONE,
        apart,
      });
      expect(there.all(), 'a second time changes nothing').toEqual(stands);
      const aside = there.getItem(`${KEY}.unread.1`);
      return { book: JSON.parse(there.getItem(KEY)), aside, apart: apart.length };
    };
    const longer = book({ pages: [page({ step: 'look', text: '雨が降った' })] });
    const habit = { when: '朝', where: '机', minutes: 10 };
    // corrections, an offer taken or a note that the file lacks: this book stays whole, and the file's is laid aside
    for (const mine of [
      book({ pages: [page({ looks: [look] })] }),
      book({ pages: [page({ mends: [{ quote: '雨は', better: '雨が' }] })] }),
      book({ pages: [page()], notes: [{ form: 1, n: 1, kind: 'written' }] }),
      book({ pages: [page({ tomorrow: '晴れたら' })] }),
      book({ pages: [page({ kept: 'a field of a later day' })] }),
    ])
      expect(await after(mine, longer)).toEqual({
        book: mine,
        aside: JSON.stringify(longer),
        apart: 1,
      });
    // nothing of the kind: the longer page comes, and what this device chose stays chosen
    expect(await after(book({ pages: [page()], habit, led: false, level: 3 }), longer)).toEqual({
      book: { ...longer, habit, led: false, level: 3 },
      aside: null,
      apart: 0,
    });
    // a book only opened takes the file's as it is; a habit is filled in where none is
    const chosen = { ...longer, habit, led: false, level: 2 };
    expect((await after(book(), chosen)).book).toEqual(chosen);
    expect((await after(longer, chosen)).book).toEqual({ ...longer, habit });
    // the page went on here, with a correction seen since: its older file says nothing new
    const seen = book({ pages: [page({ step: 'end', looks: [look, look] })] });
    const unseen = book({ pages: [page({ looks: [{ ...look, tries: [], shown: false }] })] });
    expect(await after(seen, unseen)).toEqual({ book: seen, aside: null, apart: 0 });
    expect(await after(unseen, seen)).toEqual({ book: seen, aside: null, apart: 0 });
    // what the journal cannot read it lays aside itself; so does this, in either place
    expect(await after('{torn', longer)).toEqual({ book: longer, aside: '{torn', apart: 0 });
    expect(await after(longer, '{torn')).toEqual({ book: longer, aside: '{torn', apart: 0 });
    // two books that were only opened: the choices come from the file, as on a device where nothing was opened
    const opened = book({ led: false, level: 'N5' });
    const chose = book({ led: true, level: 'N2' });
    expect(await after(opened, chose)).toEqual({ book: chose, aside: null, apart: 0 });
    // pages or notes here make the choices here count, whichever book goes on
    for (const more of [{ pages: [page()] }, { notes: [{ form: 1, n: 1, kind: 'written' }] }]) {
      const begun = { ...opened, ...more };
      expect(await after(begun, chose)).toEqual({ book: begun, aside: null, apart: 0 });
    }
  });
  it('never puts a journal it cannot read into the live place, on an empty device either', async () => {
    const KEY = 'bunki.journal.trial.v1';
    for (const text of ['not-json', 'null', '[]', '{"v":1}', '{"v":1,"pages":[1]}']) {
      const there = device();
      const part = await partOf(device({ [KEY]: text }));
      for (const time of ['first', 'second']) {
        const said = await putDevicePart(await readDevicePart(part, ports(there)), ports(there));
        expect(said, `${text}, ${time}`).toEqual(DONE);
        expect(there.all(), `${text}, ${time}`).toEqual({ [`${KEY}.unread.1`]: text });
      }
      // the next file that can be read finds its place free
      const good = '{"v":1,"pages":[{"id":"p1","text":"今日は雨"}]}';
      const next = await partOf(device({ [KEY]: good }));
      await putDevicePart(await readDevicePart(next, ports(there)), ports(there));
      expect(there.all()).toEqual({ [KEY]: good, [`${KEY}.unread.1`]: text });
    }
  });
  it('lays the journal copies of two devices side by side, where the next backup finds both', async () => {
    const copy = (n) => `bunki.journal.trial.v1.unread.${n}`;
    const storage = device({ [copy(1)]: 'one here', [copy(2)]: 'both have it' });
    const file = await partOf(device({ [copy(1)]: 'one there', [copy(2)]: 'both have it' }));
    const all = {
      [copy(1)]: 'one here',
      [copy(2)]: 'both have it',
      [copy(3)]: 'one there',
    };
    for (const time of ['first', 'second']) {
      await putDevicePart(await readDevicePart(file, ports(storage)), ports(storage));
      expect(storage.all(), time).toEqual(all);
    }
    expect((await partOf(storage)).local).toEqual(all);
  });
  it('joins two histories of a collection only when one goes on from the other', async () => {
    const pin = JSON.parse(
      readFileSync(new URL('../prototypes/corridor/data/fsrs-pin.json', import.meta.url), 'utf8'),
    );
    const collection = await fixture();
    const engine = createEngine(collection, fsrs, pin);
    const answer = (progress, id, rating) =>
      engine.grade(progress, engine.queue(progress).next.id, rating, id, 1000);
    const one = answer(engine.fresh('one'), 'e1', 3);
    const row = (progress, more) => ({
      id: collection.id,
      revision: 4,
      collection,
      progress,
      ...more,
    });
    const join = (here, file) => joinCollection(here, file, { engine, mergeEnrichment });
    const [mine, theirs] = [answer(one, 'e2', 1), answer(one, 'e3', 3)];
    expect(join(row(mine), row(one))).toEqual(row(mine));
    expect(join(row(one), row(mine)).progress.events).toEqual(mine.events);
    expect(() => join(row(mine), row(theirs))).toThrow(/^apart$/u);
    expect(() => join(row(one), row(one, { collection: { contentDigest: 'other' } }))).toThrow(
      /^apart$/u,
    );
    // explanations: the later ones stand, whichever side has them; two of one number are not to be joined
    const early = await enrichmentFixture(collection);
    const late = { ...early, revision: 2, enrichmentHash: 'late' };
    const both = (here, file) =>
      join(row(one, { enrichment: here }), row(mine, { enrichment: file }));
    expect(both(late, early)).toEqual(row(mine, { enrichment: late }));
    expect(both(early, late)).toEqual(row(mine, { enrichment: late }));
    expect(both(early, undefined).enrichment).toEqual(early);
    expect(() => both(early, { ...early, enrichmentHash: 'x' })).toThrow(/^apart$/u);
  });
  it('gives the record when a store beside it cannot be read, and says so', async () => {
    const broken = { list: async () => Promise.reject(new Error('personal-store-blocked')) };
    const some = await copyOf(device(full()), broken);
    // it says so, and it counts as no full backup: the reminder stays
    expect([some.left, some.unread]).toEqual([[UNREAD], true]);
    expect(JSON.parse(some.text).device.counts.decks).toBe(2);
    expect(leftNote(some.left, (_ja, en) => en)).toMatch(/collections could not be read/u);
    const locked = {
      ...device(full()),
      length: 3,
      key: () => {
        throw new Error('SecurityError');
      },
    };
    const none = await copyOf(locked);
    expect(none).toEqual({ text: record, left: [''], unread: true });
    expect(leftNote(none.left, (_ja, en) => en)).toMatch(/could not be included/u);
    // even with nothing else there, a file with something missing says so when it is read
    const bare = JSON.parse((await copyOf(device(), broken)).text).device;
    expect((await readDevicePart(bare, ports(device()))).left).toEqual([UNREAD]);
  });
  it('leaves out a collection this version cannot read, and takes the rest', async () => {
    const own = collections([{ id: 'good', collection: { title: 'a' } }, { id: 'odd' }]);
    const checked = await readDevicePart(await partOf(device(full()), own), ports(device()));
    expect([checked.rows.map((row) => row.id), checked.unread]).toEqual([['good'], 1]);
    expect(besideNote(checked, (_ja, en) => en)).toMatch(
      /1 collection cannot be read by this version/u,
    );
  });
  it('tells a file from a newer version from a damaged one', async () => {
    const good = await partOf(device(full()));
    const why = async (part) => {
      const error = await readDevicePart(part, ports(device())).catch((e) => e);
      return refusalNote(error, (_ja, en) => en);
    };
    expect(await why({ ...good, version: 2 })).toMatch(/newer version/u);
    expect(await why({ ...good, sha256: 'x' })).toBe('');
    expect(refusalNote(new Error('invalid-json'), (_ja, en) => en)).toBe('');
  });
  it('says before the learner agrees what the file holds beside the record', () => {
    const say = (counts, left = []) => besideNote({ counts, left }, (_ja, en) => en);
    expect(besideNote(null, (_ja, en) => en)).toBe('Separate deck progress is not included.');
    expect(say({ decks: 0, collections: 0, lookups: 1 })).toBe(
      'Separate deck progress is not included. Also: 1 look-up. The newest 500 look-ups of both are kept.',
    );
    expect(say({ decks: 2, collections: 1, lookups: 0 }, ['旅の文'])).toBe(
      'Also: 2 study decks, 1 collection of your own. ' +
        'In your decks and collections, no answer on this device is deleted. ' +
        'Where the file has deck answers that this device lacks, the deck goes on with the file’s; “Put back an earlier record” in that deck brings this device’s back. ' +
        'Too large to include: 旅の文.',
    );
    expect(say({ decks: 0, collections: 1, lookups: 0 })).not.toMatch(/Put back|look-ups/u);
    // the deck without a log does not always offer it, and the question says so when the file has that deck
    const holding = (key) =>
      besideNote({ counts: { decks: 1 }, local: { [key]: '{}' }, left: [] }, (_ja, en) => en);
    expect(holding('bunki-srs-deck:bunki-context-dense-2026')).toMatch(
      /brings this device’s back\. The context deck may not offer it, but this device’s record is kept/u,
    );
    expect(holding('bunki-cloze:n2')).not.toMatch(/context deck/u);
    // the decks' own words for it
    for (const deck of ['player', 'context-dense'])
      expect(
        readFileSync(
          new URL(`../prototypes/corridor/decks/${deck}/mount.js`, import.meta.url),
          'utf8',
        ),
      ).toMatch(/前の記録に戻す.*Put back an earlier record/u);
  });
  it('says how much could not be kept, keeps what was there, and can be tried again', async () => {
    const here = { 'bunki-cloze:kotoba': ledger('bunki-cloze', 'kotoba', { z: 1 }) };
    const part = await partOf(device(full()));
    const tight = device(here, { room: here['bunki-cloze:kotoba'].length + 40 });
    expect(
      (await putDevicePart(await readDevicePart(part, ports(tight)), ports(tight))).failed,
    ).toBeGreaterThan(0);
    expect(tight.getItem('bunki-cloze:kotoba')).toBe(here['bunki-cloze:kotoba']);
    const roomy = device(tight.all());
    expect(await putDevicePart(await readDevicePart(part, ports(roomy)), ports(roomy))).toEqual(
      DONE,
    );
    for (const [key, text] of Object.entries(full()))
      if (!key.includes('before')) expect(roomy.getItem(key)).toBe(text);
    expect([...roomy.map.values()]).toContain(here['bunki-cloze:kotoba']);
  });
});

/* scripts/ci/learner-places.mjs lists every place the app keeps something, and the second of the four walls falls at a new
 * one that no backup carries. Here: what that list says of the backup is what the backup does. */
describe('the list of every place the app keeps something', () => {
  const kept = (kind) => LEARNER_PLACES.filter((place) => place.kind === kind);
  it('says of each whether a backup carries it, as it is', () => {
    const carried = (key) =>
      [me, `standalone:${me}`, 'x', '1'].some((part) => carriedPlace(key.replace('*', part), me));
    for (const { name, keys, copy } of kept('local'))
      expect(keys.every(carried), name).toBe(copy === DEVICE_PART);
    expect(kept('local').filter(({ copy }) => copy === DEVICE_PART)).toHaveLength(8);
    const stores = kept('database').filter(({ copy }) => copy === DEVICE_PART);
    expect(stores.flatMap(({ keys }) => keys)).toEqual([DB_NAME, 'bunki-shared-study-preview-v1']);
    for (const key of Object.keys(SECRET)) expect(carriedPlace(key, me), key).toBeNull();
  });
  it('knows the Study Room and the journal by the names their owners give them', () => {
    const text = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
    const own = text('prototypes/corridor/modules/device-copy.mjs');
    const day = text('prototypes/corridor/shared-study-preview-day.mjs');
    const run = text('prototypes/corridor/shared-study-runtime.mjs');
    const names = [
      /PREVIEW_SCOPE='([^']+)'/u.exec(day)[1],
      /NAMED='([^']+)'/u.exec(day)[1],
      /databaseName='([^']+)'/u.exec(run)[1],
      /PREVIEW_LOCK='([^']+)'/u.exec(run)[1],
    ];
    for (const name of names) expect(own).toContain(`'${name}'`);
    const trial = `bunki-shared-study:intent-journal:v1:${names[0]}:${names[0]}`;
    const journal = /KEY = '([^']+)'/u.exec(text('packages/journal/src/store.ts'))[1];
    for (const key of [trial, journal, `${journal}.unread.1797822009450`])
      expect(carriedPlace(key, me), key).not.toBe(null);
  });
});
