/* global URL, structuredClone, queueMicrotask */
// The Study Room on a device that is not connected (the candidate previews): its trial record has new cards on every
// study day, not only on the day it was first opened. Runs the real engine on a made-up record held in memory.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SHARED_DECKS, decodeSharedContent } from '../prototypes/corridor/shared-study-content.mjs';
import { createSharedStudyStorage } from '../prototypes/corridor/shared-study-storage.mjs';
import { createBunkiStudyAdapter } from '../prototypes/corridor/study-engine-adapter.mjs';
import {
  givesOwnDay,
  grantOnOpening,
  grantPreviewDay,
  settleAsSaved,
} from '../prototypes/corridor/shared-study-preview-day.mjs';
import {
  createMemoryAdapter,
  dayBounds,
  payloadHash,
  studyDayAllowance,
} from '../prototypes/corridor/vendor/shared-study-engine/client/engine.mjs';
import { watchLocalDayBudget } from '../prototypes/corridor/vendor/shared-study-engine/client/app/local-budget.mjs';
import { studyDayView } from '../prototypes/corridor/vendor/shared-study-engine/client/app/study-loop.mjs';

const SCOPE = 'test-bunki-shared-preview';
const HOUR = 3600e3;
const DAY = 24 * HOUR;
const FIRST = Date.parse('2026-12-14T21:30:00+09:00');
const read = (path) =>
  JSON.parse(readFileSync(new URL(`../prototypes/corridor/${path}`, import.meta.url)));
const whole = decodeSharedContent(
  read('data/shared-study-content.json'),
  Object.fromEntries(SHARED_DECKS.map((id) => [id, read(`decks/${id}/deck.json`)])),
  read('vendor/shared-study-engine/client/vendor/fsrs-pin.json'),
);
// a small part of the real cards: more than two days' worth, and quick to open
const catalog = whole.catalog.filter((entry) => entry.module === 'n2').slice(0, 60);
const only = (rows, key) => {
  const keep = new Set(catalog.map((entry) => entry[key]));
  return rows.filter((row) => keep.has(row[key]));
};
const content = {
  pin: whole.pin,
  catalog,
  registry: {
    tasks: only(whole.registry.tasks, 'taskKey'),
    notes: only(whole.registry.notes, 'noteGuid'),
    passages: only(whole.registry.passages, 'passageId'),
  },
};

// `waiting`: what is saved stays unsettled until the next opening, as the app before 25 December left it
async function open({
  storage,
  at,
  fresh = false,
  waiting = false,
  timezone = 'Asia/Tokyo',
  online = true,
  getIntentProjection = null,
  installation = 'test-bunki-day-check',
}) {
  const clock = { at };
  const now = () => clock.at;
  let n = 0;
  // the page's one lock (navigator.locks in the browser): settling and granting take turns
  let turn = Promise.resolve();
  const locked = (run) => {
    const mine = turn.then(run);
    turn = mine.catch(() => {});
    return mine;
  };
  const grant = ({ store }) => locked(() => grantPreviewDay(store, { now }));
  const adapter = await createBunkiStudyAdapter({
    content: structuredClone(content),
    storage,
    identity: {
      learner: SCOPE,
      environment: SCOPE,
      installation,
      mode: fresh ? 'fresh' : 'open',
      timezone,
    },
    now,
    uuid: () => `${at}-${++n}`,
    canRequestNewCards: true,
    ownDay: givesOwnDay,
    isOnline: () => online,
    transport: { reserveNewPermits: grant },
    initialize: async ({ store }) => {
      await grant({ store });
      if (!waiting) settleAsSaved(store, locked);
    },
    intentStorage: null,
    getIntentProjection,
  });
  /** until every saved change is settled, as the page does by itself a moment after each one */
  const settled = () =>
    vi.waitFor(async () =>
      expect(Object.keys((await adapter.store.readState()).local)).toHaveLength(0),
    );
  const view = () =>
    studyDayView(adapter.backend.readProjection(), adapter.catalog, {
      at: now(),
      installation: 'test-bunki-day-check',
      queue: adapter.backend.queue(),
      canRequestPermits: true,
    });
  return { adapter, clock, now, view, settled };
}
async function answer(room, count, rating = 3) {
  for (let i = 0; i < count; i++) {
    const [entry] = room.adapter.backend.queue();
    const attempt = room.adapter.begin(entry.taskKey);
    const { intents } = room.adapter.preview(attempt, 1500);
    expect((await room.adapter.submit(intents[rating])).kind).toBe('durable');
    room.clock.at += 30e3;
  }
}
/** what the learner's settings screen sends */
const change = ({ adapter: { backend, submit } }, key, value) =>
  submit(backend.command('settings', { key, value }));
/** every answer, and the schedule of every card that has one */
function learned({ adapter }) {
  const { reviews, tasks } = adapter.backend.readProjection();
  return structuredClone({
    answers: reviews.map((row) => [row.id, row.taskKey, row.at, row.effectiveRating]),
    cards: Object.values(tasks).flatMap((task) => (task.card ? [[task.taskKey, task.card]] : [])),
  });
}

describe('the trial record of a device that is not connected', () => {
  it('offers new cards on the first day, the second and the tenth, and keeps what was answered', async () => {
    const storage = createMemoryAdapter();
    const first = await open({ storage, at: FIRST, fresh: true });
    expect(first.view().newToday).toBe(20);
    await answer(first, 3);
    expect(first.view().newToday).toBe(17);
    const answered = structuredClone(first.adapter.backend.readProjection().reviews);
    first.adapter.backend.dispose();

    for (const days of [1, 9]) {
      const later = await open({ storage, at: FIRST + days * DAY });
      expect(later.view().newToday, `day ${days + 1}`).toBe(20);
      expect(later.view().finished, `day ${days + 1}`).toBe(false);
      const kept = later.adapter.backend.readProjection().reviews;
      expect(kept.map((row) => [row.id, row.at, row.effectiveRating])).toEqual(
        answered.map((row) => [row.id, row.at, row.effectiveRating]),
      );
      later.adapter.backend.dispose();
    }
  });

  it('gives a day its cards once, however often the room is opened', async () => {
    const storage = createMemoryAdapter();
    const room = await open({ storage, at: FIRST, fresh: true });
    await answer(room, 5);
    for (let i = 0; i < 3; i++)
      expect(await grantPreviewDay(room.adapter.store, { now: room.now })).toEqual({
        kind: 'already-granted',
        count: 0,
      });
    room.adapter.backend.dispose();
    const again = await open({ storage, at: FIRST + HOUR });
    expect(again.view().newToday).toBe(15);
    again.adapter.backend.dispose();
  });

  it('asks for the new day when the page stays open past the end of the day', async () => {
    const room = await open({ storage: createMemoryAdapter(), at: FIRST, fresh: true });
    await answer(room, 2);
    room.clock.at = dayBounds(FIRST, 'Asia/Tokyo').endsAt + HOUR;
    // the room counts what it may ask for, so Study can be started, and starting asks
    expect(room.view().availability.requestableNew).toBe(20);
    expect(room.adapter.platform.canRequestNewCards()).toBe(true);
    await room.adapter.platform.requestNewCards();
    await room.adapter.backend.refresh();
    expect(room.view().readyNew ?? room.view().availability.readyNew).toBe(20);
    room.adapter.backend.dispose();
  });

  it('gives the new day its cards without a connection, once, to a page that stays open', async () => {
    const room = await open({
      storage: createMemoryAdapter(),
      at: FIRST,
      fresh: true,
      online: false,
    });
    await answer(room, 2);
    await room.settled();
    const watch = watchLocalDayBudget({
      refresh: () => room.adapter.backend.refreshLocalDayBudget(),
      getProjection: () => room.adapter.backend.readProjection(),
      now: room.now,
      schedule: () => 0,
      cancel: () => {},
    });
    await watch.check();
    expect(room.view().newToday).toBe(18);
    room.clock.at = dayBounds(FIRST, 'Asia/Tokyo').endsAt + HOUR;
    await expect(room.adapter.platform.requestNewCards()).rejects.toThrow('offline');
    expect(room.view().availability.readyNew).toBe(0);
    await watch.check();
    await watch.check();
    expect(room.view().availability.readyNew).toBe(20);
    await answer(room, 1);
    expect(room.adapter.backend.readProjection().reviews).toHaveLength(3);
    watch.dispose();
    room.adapter.backend.dispose();
  });

  it('still opens on a device whose clock was set back', async () => {
    const storage = createMemoryAdapter();
    (await open({ storage, at: FIRST, fresh: true })).adapter.backend.dispose();
    const back = await open({ storage, at: FIRST - 2 * DAY });
    expect(studyDayAllowance(back.adapter.backend.readProjection(), FIRST).limit).toBe(20);
    back.adapter.backend.dispose();
  });
});

// No server ever settles this record's own changes, and the engine counts a day's cards from settled changes only. Left
// pending, a raised limit had its cards refused, and the refusal kept the whole room shut.
describe('a change the learner makes on a device that is not connected', () => {
  it('gives five more cards on the same day, and the room opens afterwards', async () => {
    const storage = createMemoryAdapter();
    const room = await open({ storage, at: FIRST, fresh: true });
    await answer(room, 3);
    const before = learned(room);
    const { limit, ...today } = room.adapter.backend.todayAllowance();
    const { preparation } = await room.adapter.backend.setNewTodayTotal(limit + 5, today);
    expect(preparation).toMatchObject({ status: 'ready', current: { limit: 25 } });
    expect(room.view().newToday).toBe(22);
    expect(learned(room)).toEqual(before);
    room.adapter.backend.dispose();
    for (const [at, cards] of [
      [FIRST + HOUR, 22],
      [FIRST + DAY, 20],
    ]) {
      const again = await open({ storage, at });
      expect(again.view().newToday).toBe(cards);
      expect(learned(again)).toEqual(before);
      again.adapter.backend.dispose();
    }
  });

  it.each([
    ['30 cards a day', 'newPerDayTotal', 30, { limit: 30, timezone: 'Asia/Tokyo' }],
    [
      '30 cards on every weekday',
      'studyPolicy',
      { version: 2, newByWeekday: Array(7).fill(30) },
      { limit: 30, timezone: 'Asia/Tokyo' },
    ],
    [
      'the time in New York',
      'learnerTimezone',
      'America/New_York',
      { limit: 20, timezone: 'America/New_York' },
    ],
  ])('starts %s on the next day, and opens on every later one', async (_, key, value, then) => {
    const storage = createMemoryAdapter();
    const room = await open({ storage, at: FIRST, fresh: true });
    await answer(room, 1);
    expect((await change(room, key, value)).kind).toBe('durable');
    await answer(room, 2);
    const before = learned(room);
    room.adapter.backend.dispose();
    for (const days of [1, 2, 5]) {
      const later = await open({ storage, at: FIRST + days * DAY });
      expect(later.adapter.backend.todayAllowance(), `day ${days + 1}`).toMatchObject(then);
      expect(later.view().newToday, `day ${days + 1}`).toBe(then.limit);
      expect(learned(later)).toEqual(before);
      later.adapter.backend.dispose();
    }
  });

  // An earlier version asked for the raised number at once. The engine refused, and that refusal stays in the record,
  // later than the answers and the change that still have to be settled.
  it('opens a record that was already shut, with every answer and the new number', async () => {
    const storage = createMemoryAdapter();
    const room = await open({ storage, at: FIRST, fresh: true, waiting: true });
    await answer(room, 2);
    await change(room, 'newPerDayTotal', 30);
    await answer(room, 1);
    const before = learned(room);
    const { store } = room.adapter;
    room.adapter.backend.dispose();
    const ts = FIRST + DAY;
    const day = dayBounds(ts, 'Asia/Tokyo');
    const { head, epoch } = await store.readState();
    const permitIds = Array.from({ length: 30 }, (_, i) => `preview-intro-${day.day}-${i + 1}`);
    const event = {
      v: 4,
      id: '@server:2',
      learner: SCOPE,
      install: '@server',
      dseq: 2,
      base: head,
      ts,
      epoch,
      policy: 'nsrs-policy-v1',
      type: 'permit-grant',
      data: { install: 'test-bunki-day-check', permitIds, ...day },
    };
    const row = { seq: head + 1, rt: ts, authority: 'server', event, bodyHash: payloadHash(event) };
    await store.reconcile({ events: [row], head: row.seq });
    expect((await store.readProjection()).outcomes[event.id].reason).toBe('daily-permit-budget');
    for (const [days, cards] of [
      [1, 20],
      [2, 30],
      [6, 30],
    ]) {
      const later = await open({ storage, at: FIRST + days * DAY + HOUR });
      expect(later.view().newToday, `day ${days + 1}`).toBe(cards);
      expect(learned(later)).toEqual(before);
      later.adapter.backend.dispose();
    }
  });

  it('keeps every answer that waited with a new time zone on a page left open past midnight', async () => {
    const storage = createMemoryAdapter();
    const first = await open({ storage, at: FIRST, fresh: true });
    await answer(first, 1, 4);
    const [[known, card]] = learned(first).cards;
    first.adapter.backend.dispose();
    // the evening before that card is due again; in New York its day is over ten hours sooner than here
    const midnight = dayBounds(Date.parse(card.due), 'Asia/Tokyo').startsAt;
    const room = await open({ storage, at: midnight - HOUR / 3, waiting: true });
    await change(room, 'learnerTimezone', 'America/New_York');
    await answer(room, 1);
    room.clock.at = midnight + HOUR / 2;
    await answer(room, 2);
    const before = learned(room);
    expect(
      before.answers.map(([, taskKey]) => taskKey).filter((key) => key === known),
    ).toHaveLength(2);
    room.adapter.backend.dispose();
    const later = await open({ storage, at: midnight + 8 * HOUR });
    expect(learned(later)).toEqual(before);
    later.adapter.backend.dispose();
    const next = await open({ storage, at: midnight + 2 * DAY });
    expect(next.adapter.backend.todayAllowance().timezone).toBe('America/New_York');
    expect(learned(next)).toEqual(before);
    next.adapter.backend.dispose();
  });
});

// Until a change is settled the engine judges it again at the time of every later save. It is settled as it is saved.
describe('what is saved on a page that stays open past midnight', () => {
  it('keeps an answer given after the time zone was changed that morning', async () => {
    const storage = createMemoryAdapter();
    const first = await open({ storage, at: FIRST, fresh: true });
    await answer(first, 1, 4);
    const [[known, card]] = learned(first).cards;
    first.adapter.backend.dispose();
    const day = dayBounds(Date.parse(card.due), 'Asia/Tokyo');
    const morning = await open({ storage, at: day.startsAt + 9 * HOUR });
    await change(morning, 'learnerTimezone', 'America/New_York');
    morning.adapter.backend.dispose();

    const room = await open({ storage, at: day.startsAt + 10 * HOUR });
    await answer(room, 1);
    const before = learned(room);
    expect(before.answers.map(([, taskKey]) => taskKey)).toEqual([known, known]);
    await room.settled();
    room.clock.at = day.endsAt + HOUR / 3;
    // any save does it: here the learner changes the daily limit
    await change(room, 'newPerDayTotal', 25);
    await room.settled();
    await room.adapter.backend.refresh();
    expect(learned(room)).toEqual(before);
    expect(room.adapter.backend.queue().map((entry) => entry.taskKey)).not.toContain(known);
    room.adapter.backend.dispose();
    const later = await open({ storage, at: day.endsAt + 8 * HOUR });
    expect(learned(later)).toEqual(before);
    later.adapter.backend.dispose();
  });

  it('gives five more cards beside a limit that was changed that morning', async () => {
    const room = await open({ storage: createMemoryAdapter(), at: FIRST, fresh: true });
    await change(room, 'newPerDayTotal', 40);
    await room.settled();
    room.clock.at = dayBounds(FIRST, 'Asia/Tokyo').endsAt + HOUR;
    await room.adapter.platform.requestNewCards();
    await room.adapter.backend.refresh();
    const { limit, ...today } = room.adapter.backend.todayAllowance();
    expect(limit).toBe(40);
    const { preparation } = await room.adapter.backend.setNewTodayTotal(limit + 5, today);
    expect(preparation).toMatchObject({ status: 'ready', current: { limit: 45 } });
    room.adapter.backend.dispose();
  });

  it.each([
    ['Pacific/Kiritimati', 'Pacific/Honolulu'],
    ['Pacific/Apia', 'Pacific/Pago_Pago'],
  ])('gives the first day in a new zone its cards, a whole day from %s to %s', async (from, to) => {
    const storage = createMemoryAdapter();
    const at = Date.parse('2026-12-10T02:00:00Z');
    const room = await open({ storage, at, fresh: true, timezone: from });
    await answer(room, 1);
    await change(room, 'learnerTimezone', to);
    await room.settled();
    const before = learned(room);
    room.adapter.backend.dispose();
    // the same date again, without one hour in common
    const later = await open({
      storage,
      at: dayBounds(at, from).endsAt + HOUR,
      timezone: from,
    });
    expect(later.adapter.backend.todayAllowance()).toMatchObject({
      day: '2026-12-10',
      timezone: to,
    });
    expect(later.view().availability.readyNew).toBe(20);
    expect(learned(later)).toEqual(before);
    await answer(later, 1);
    later.adapter.backend.dispose();
  });
});

describe('the opening of the trial room itself', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.doUnmock('../prototypes/corridor/shared-study-content.mjs');
    vi.doUnmock('../prototypes/corridor/shared-study-storage.mjs');
    vi.resetModules();
  });
  /** the page's own runtime on this storage; installed: the device already has the record */
  async function runtime(storage, { installed = true, databases = undefined, kept } = {}) {
    kept ??= new Map(
      installed ? [['bunki-shared-study:preview-install:v1', 'test-bunki-day-check']] : [],
    );
    vi.resetModules();
    vi.stubGlobal('localStorage', {
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, value) => kept.set(key, value),
      removeItem: (key) => kept.delete(key),
    });
    vi.stubGlobal('navigator', { onLine: true, locks: { request: async (_, run) => run() } });
    vi.doMock('../prototypes/corridor/shared-study-content.mjs', async (original) => ({
      ...(await original()),
      loadSharedContent: async () => ({ content: structuredClone(content), binding: {} }),
    }));
    vi.stubGlobal('indexedDB', databases);
    if (storage)
      vi.doMock('../prototypes/corridor/shared-study-storage.mjs', () => ({
        createSharedStudyStorage: () => storage,
      }));
    const { sharedStudyRuntime } = await import('../prototypes/corridor/shared-study-runtime.mjs');
    return { adapter: await sharedStudyRuntime({ local: true }) };
  }
  async function yesterday(storage) {
    const room = await open({ storage, at: Date.now() - DAY, fresh: true });
    await answer(room, 3);
    room.adapter.backend.dispose();
    return { before: learned(room), store: room.adapter.store };
  }

  it('opens a record that exists on a device that can write nothing', async () => {
    const storage = createMemoryAdapter();
    const { before } = await yesterday(storage);
    const full = {
      read: (scope) => storage.read(scope),
      compareAndSwap: async () => {
        throw new Error('the device is full');
      },
    };
    const room = await runtime(full);
    expect(learned(room)).toEqual(before);
    room.adapter.backend.dispose();
    // a first opening has no record to show, so there the refusal is still the answer
    await expect(runtime(full, { installed: false })).rejects.toThrow('storage-failed');
  });

  it('opens a record that holds something from a later version', async () => {
    const storage = createMemoryAdapter();
    const { before, store } = await yesterday(storage);
    const { head, epoch } = await store.readState();
    const event = {
      ...{ v: 5, id: 'later-device:1', learner: SCOPE, install: 'later-device', dseq: 1 },
      ...{ base: head, ts: Date.now(), epoch, policy: 'later', type: 'later', data: {} },
    };
    const row = { seq: head + 1, rt: event.ts, authority: 'device', event };
    await store.reconcile({ events: [{ ...row, bodyHash: payloadHash(event) }], head: row.seq });
    const room = await runtime(storage);
    expect(learned(room)).toEqual(before);
    room.adapter.backend.dispose();
  });

  const NAME = 'bunki-shared-study:preview-install:v1';
  const BEGUN = 'bunki-shared-study:preview-install:begun';
  const TRIAL = 'bunki-shared-study-preview-v1';
  /** As much of a browser's database as the engine's own adapter and the search for a name use. */
  function browserDatabases() {
    const all = new Map();
    const opened = [];
    const soon = (request, result) =>
      queueMicrotask(() => {
        request.result = result;
        request.onsuccess?.();
      });
    const connection = (stores) => ({
      objectStoreNames: { contains: (name) => stores.has(name) },
      createObjectStore: (name) => stores.set(name, new Map()),
      close() {},
      transaction(name) {
        const work = {};
        let open = 0;
        const ask = (answer) => {
          const request = {};
          open += 1;
          queueMicrotask(() => {
            request.result = answer();
            request.onsuccess?.();
            open -= 1;
            if (!open) queueMicrotask(() => work.oncomplete?.());
          });
          return request;
        };
        const rows = stores.get(name);
        if (!rows) throw Error('NotFoundError');
        work.objectStore = () => ({
          get: (key) => ask(() => structuredClone(rows.get(key))),
          getAllKeys: () => ask(() => [...rows.keys()]),
          put: (value, key) => ask(() => void rows.set(key, structuredClone(value))),
        });
        return work;
      },
    });
    return {
      opened,
      names: (database) =>
        [...(all.get(database)?.get('replicas')?.keys() ?? [])].map((key) => JSON.parse(key)[2]),
      databases: async () => [...all.keys()].map((name) => ({ name, version: 1 })),
      open(name) {
        opened.push(name);
        const request = {};
        const isNew = !all.has(name);
        if (isNew) all.set(name, new Map());
        const database = connection(all.get(name));
        request.result = database;
        if (isNew) queueMicrotask(() => request.onupgradeneeded?.());
        soon(request, database);
        return request;
      },
    };
  }
  const visit = async (databases, kept) => {
    const room = await runtime(null, { databases, kept });
    const { installation } = room.adapter.store.scope;
    return { ...room, installation, answers: () => learned(room) };
  };

  it('finds its record again when the first visit ended before the browser had kept the name', async () => {
    const databases = browserDatabases();
    const first = await visit(databases, new Map());
    await answer({ ...first, clock: { at: 0 } }, 3);
    const answers = first.answers();
    expect(answers.answers).toHaveLength(3);
    first.adapter.backend.dispose();
    // the record is on the disk, the name is not: what a browser killed within seconds leaves behind
    const kept = new Map();
    const second = await visit(databases, kept);
    expect(second.installation).toBe(first.installation);
    expect(second.answers()).toEqual(answers);
    expect([...kept]).toEqual([[NAME, first.installation]]);
    expect(databases.names(TRIAL)).toEqual([first.installation]);
    second.adapter.backend.dispose();
  });

  it('goes on under the name it had begun, whether the record was made or not', async () => {
    const databases = browserDatabases();
    const kept = new Map([[BEGUN, 'test-bunki-begun']]);
    const first = await visit(databases, kept);
    expect(first.installation).toBe('test-bunki-begun');
    expect([...kept]).toEqual([[NAME, 'test-bunki-begun']]);
    first.adapter.backend.dispose();
    // another record beside it: the name that was begun is known, so nothing is guessed
    const other = await visit(databases, new Map([[BEGUN, 'test-bunki-other']]));
    // exactly one record was there, so that one came back instead of a second one
    expect(other.installation).toBe('test-bunki-begun');
    other.adapter.backend.dispose();
  });

  it('takes none of several records by guess, and keeps them all', async () => {
    const databases = browserDatabases();
    const names = ['test-bunki-one', 'test-bunki-two'];
    for (const name of names) {
      const storage = createSharedStudyStorage({ databaseName: TRIAL, indexedDB: databases });
      const room = await open({ storage, at: Date.now(), fresh: true, installation: name });
      room.adapter.backend.dispose();
    }
    expect(databases.names(TRIAL)).toEqual(names);
    const kept = new Map();
    const third = await visit(databases, kept);
    expect(names).not.toContain(third.installation);
    expect(databases.names(TRIAL)).toEqual([...names, third.installation]);
    third.adapter.backend.dispose();
    // begun and made, but not yet kept: of the three it is the one that was named last
    const again = await visit(databases, new Map([[BEGUN, 'test-bunki-two']]));
    expect(again.installation).toBe('test-bunki-two');
    again.adapter.backend.dispose();
  });

  it('looks only into the trial database, and makes none by looking', async () => {
    const storage = createMemoryAdapter();
    const databases = browserDatabases();
    const kept = new Map();
    const { ownInstallation } = await import('../prototypes/corridor/shared-study-preview-day.mjs');
    const ask = () =>
      ownInstallation({
        ...{ storage, databaseName: TRIAL, databases },
        names: {
          getItem: (key) => kept.get(key) ?? null,
          setItem: (key, value) => kept.set(key, value),
          removeItem: (key) => kept.delete(key),
        },
      });
    const named = await ask();
    expect(named.existing).toBe(false);
    expect([...kept]).toEqual([[BEGUN, named.installation]]);
    expect(databases.opened).toEqual([]);
    // a paired record, and another learner's row in the trial's own database, are nobody's to take
    const paired = createSharedStudyStorage({
      databaseName: 'bunki-shared-study-paired-1',
      indexedDB: databases,
    });
    await paired.read({ environment: 'production', learner: 'learner-1', installation: 'phone-1' });
    const trial = createSharedStudyStorage({ databaseName: TRIAL, indexedDB: databases });
    await trial.compareAndSwap(
      { environment: 'production', learner: 'learner-1', installation: 'phone-1' },
      null,
      { storageRevision: 1 },
    );
    databases.opened.length = 0;
    kept.clear();
    const again = await ask();
    expect(again.existing).toBe(false);
    expect(again.installation).not.toBe('phone-1');
    expect(databases.opened).toEqual([TRIAL]);
    // a browser that cannot list its databases gives a new name, as before
    kept.clear();
    delete databases.databases;
    expect((await ask()).existing).toBe(false);
  });
});

describe('a record that is not this trial', () => {
  it('is never given cards by the app: only its own server grants them', async () => {
    const reconcile = vi.fn();
    for (const scope of [
      { learner: 'learner-1', environment: 'production', installation: 'phone-1' },
      { learner: SCOPE, environment: 'production', installation: 'test-bunki-x' },
      { learner: SCOPE, environment: SCOPE, installation: 'phone-1' },
    ])
      // the opening forgives a full device, never another learner's record
      for (const grant of [
        grantPreviewDay,
        (store) => grantOnOpening(store, { existing: true }),
        async (store) => settleAsSaved(store, (run) => run()),
      ])
        await expect(grant({ scope, reconcile, readState: vi.fn() })).rejects.toThrow(
          'preview-scope-required',
        );
    expect(reconcile).not.toHaveBeenCalled();
    // and the paired host's own files never reach for it
    const app = fileURLToPath(new URL('../prototypes/corridor/', import.meta.url));
    for (const file of [
      'shared-study-paired-host.mjs',
      'shared-study-pairing.mjs',
      'shared-study-sync.mjs',
    ])
      expect(readFileSync(app + file, 'utf8')).not.toMatch(
        /grantPreviewDay|grantOnOpening|settleAsSaved/u,
      );
    const runtime = readFileSync(`${app}shared-study-runtime.mjs`, 'utf8');
    const host = runtime.slice(
      runtime.indexOf('    if (host) {'),
      runtime.indexOf("Error('shared-preview-profile-lock-required')"),
    );
    expect(host).not.toMatch(/grantPreviewDay|grantOnOpening|settleAsSaved/u);
  });
});

describe("the room's quick queue", () => {
  it("is the engine's own queue: the same cards in the same order, with and without marked cards", async () => {
    const marks = { pinnedTaskKeys: [], excludedTaskKeys: [] };
    const room = await open({
      storage: createMemoryAdapter(),
      at: FIRST,
      fresh: true,
      getIntentProjection: () => marks,
    });
    const { adapter, now } = room;
    await answer(room, 3);
    await answer(room, 2, 1);
    await room.settled();
    const own = await adapter.engine.connect({
      store: adapter.store,
      now,
      getIntentProjection: () => marks,
    });
    const keys = (rows) => rows.map((entry) => entry.taskKey);
    const same = () => {
      for (const backlog of [false, true])
        for (const learningOnly of [false, true])
          for (const module of ['all', 'n2', 'n1']) {
            const asked = { module, learningOnly, backlog };
            expect(keys(adapter.backend.queue(asked)), JSON.stringify(asked)).toEqual(
              keys(own.queue(asked)),
            );
          }
      return keys(own.queue());
    };
    const plain = same();
    expect(keys(own.queue({ learningOnly: true })).length).toBeGreaterThan(0);
    marks.pinnedTaskKeys = [plain.at(-1), plain.at(-3)];
    marks.excludedTaskKeys = [plain.at(-2), plain.at(-5)];
    const marked = same();
    expect(marked).not.toEqual(plain);
    expect(marked).not.toContain(plain.at(-2));
    room.clock.at += DAY;
    same();
    // a list handed out belongs to who asked: emptying it changes no later answer in the same step
    const learning = adapter.backend.queue({ learningOnly: true });
    expect(learning.splice(0).length).toBeGreaterThan(0);
    expect(adapter.backend.queue({ learningOnly: true })).toHaveLength(
      own.queue({ learningOnly: true }).length,
    );
    own.dispose();
    adapter.backend.dispose();
  });
});
