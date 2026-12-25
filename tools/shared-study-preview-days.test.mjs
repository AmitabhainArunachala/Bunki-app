/* global URL, structuredClone */
// The Study Room on a device that is not connected (the candidate previews): its trial record has new cards on every
// study day, not only on the day it was first opened. Runs the real engine on a made-up record held in memory.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SHARED_DECKS, decodeSharedContent } from '../prototypes/corridor/shared-study-content.mjs';
import { createBunkiStudyAdapter } from '../prototypes/corridor/study-engine-adapter.mjs';
import {
  grantOnOpening,
  grantPreviewDay,
} from '../prototypes/corridor/shared-study-preview-day.mjs';
import {
  createMemoryAdapter,
  dayBounds,
  payloadHash,
  studyDayAllowance,
} from '../prototypes/corridor/vendor/shared-study-engine/client/engine.mjs';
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

async function open({ storage, at, fresh = false }) {
  const clock = { at };
  const now = () => clock.at;
  let n = 0;
  const grant = ({ store }) => grantPreviewDay(store, { now });
  const adapter = await createBunkiStudyAdapter({
    content: structuredClone(content),
    storage,
    identity: {
      learner: SCOPE,
      environment: SCOPE,
      installation: 'test-bunki-day-check',
      mode: fresh ? 'fresh' : 'open',
    },
    now,
    uuid: () => `${at}-${++n}`,
    canRequestNewCards: true,
    isOnline: () => true,
    transport: { reserveNewPermits: grant },
    initialize: grant,
    intentStorage: null,
  });
  const view = () =>
    studyDayView(adapter.backend.readProjection(), adapter.catalog, {
      at: now(),
      installation: 'test-bunki-day-check',
      queue: adapter.backend.queue(),
      canRequestPermits: true,
    });
  return { adapter, clock, now, view };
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
    const room = await open({ storage, at: FIRST, fresh: true });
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

  it('keeps every answer when the time zone changes and the page stays open past midnight', async () => {
    const storage = createMemoryAdapter();
    const first = await open({ storage, at: FIRST, fresh: true });
    await answer(first, 1, 4);
    const [[known, card]] = learned(first).cards;
    first.adapter.backend.dispose();
    // the evening before that card is due again; in New York its day is over ten hours sooner than here
    const midnight = dayBounds(Date.parse(card.due), 'Asia/Tokyo').startsAt;
    const room = await open({ storage, at: midnight - HOUR / 3 });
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

describe('the opening of the trial room itself', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.doUnmock('../prototypes/corridor/shared-study-content.mjs');
    vi.doUnmock('../prototypes/corridor/shared-study-storage.mjs');
    vi.resetModules();
  });
  /** the page's own runtime on this storage; installed: the device already has the record */
  async function runtime(storage, { installed = true } = {}) {
    const kept = new Map(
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
      for (const grant of [grantPreviewDay, (store) => grantOnOpening(store, { existing: true })])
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
      expect(readFileSync(app + file, 'utf8')).not.toMatch(/grantPreviewDay|grantOnOpening/u);
    const runtime = readFileSync(`${app}shared-study-runtime.mjs`, 'utf8');
    const host = runtime.slice(
      runtime.indexOf('    if (host) {'),
      runtime.indexOf("Error('shared-preview-profile-lock-required')"),
    );
    expect(host).not.toMatch(/grantPreviewDay|grantOnOpening/u);
  });
});
