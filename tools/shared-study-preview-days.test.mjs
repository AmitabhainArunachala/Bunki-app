/* global URL, structuredClone */
// The Study Room on a device that is not connected (the candidate previews): its trial record has new cards on every
// study day, not only on the day it was first opened. Runs the real engine on a made-up record held in memory.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { SHARED_DECKS, decodeSharedContent } from '../prototypes/corridor/shared-study-content.mjs';
import { createBunkiStudyAdapter } from '../prototypes/corridor/study-engine-adapter.mjs';
import { grantPreviewDay } from '../prototypes/corridor/shared-study-preview-day.mjs';
import {
  createMemoryAdapter,
  dayBounds,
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
async function answer(room, count) {
  for (let i = 0; i < count; i++) {
    const [entry] = room.adapter.backend.queue();
    const attempt = room.adapter.begin(entry.taskKey);
    const { intents } = room.adapter.preview(attempt, 1500);
    await room.adapter.submit(intents[3]);
    room.clock.at += 30e3;
  }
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

describe('a record that is not this trial', () => {
  it('is never given cards by the app: only its own server grants them', async () => {
    const reconcile = vi.fn();
    for (const scope of [
      { learner: 'learner-1', environment: 'production', installation: 'phone-1' },
      { learner: SCOPE, environment: 'production', installation: 'test-bunki-x' },
      { learner: SCOPE, environment: SCOPE, installation: 'phone-1' },
    ])
      await expect(grantPreviewDay({ scope, reconcile, readState: vi.fn() })).rejects.toThrow(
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
      expect(readFileSync(app + file, 'utf8')).not.toMatch(/grantPreviewDay/u);
    const runtime = readFileSync(`${app}shared-study-runtime.mjs`, 'utf8');
    const host = runtime.slice(
      runtime.indexOf('    if (host) {'),
      runtime.indexOf("Error('shared-preview-profile-lock-required')"),
    );
    expect(host).not.toMatch(/grantPreviewDay/u);
  });
});
