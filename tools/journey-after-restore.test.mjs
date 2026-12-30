// A restore replaces the whole learner record. A backup from before the journey (1.2.3) brings none, and that is not damage:
// the journey starts anew and kanji reviews open the next day. One that is lost at any other time still holds reviews.
// The same on the real record host: prototypes/corridor/tools/verify-journey-record.mjs, cases P7 and P8.
import { fileURLToPath, URL } from 'node:url';
import { build } from 'esbuild';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { endOfStudyDay } from '../prototypes/corridor/modules/study-day.mjs';

const path = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));
const { outputFiles } = await build({
  entryPoints: [path('prototypes/corridor/journey-lifecycle.mjs')],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  plugins: [
    {
      name: 'record-core',
      setup(builder) {
        builder.onResolve({ filter: /modules\/record-core\.mjs$/ }, () => ({
          path: path('scripts/corridor-record-entry.ts'),
        }));
      },
    },
  ],
});
const { createLifecycle, digest } = await import(
  /* @vite-ignore */ `data:text/javascript;base64,${globalThis.Buffer.from(outputFiles[0].contents).toString('base64')}`
);

const scope = { accountId: 'made-up-account', learnerId: 'made-up-learner' };
function shelf() {
  const saved = {
    status: 'active',
    migrationId: 'm',
    scope,
    revision: 0,
    commands: [],
    record: {},
  };
  const time = { now: Date.parse('2026-12-27T12:00:00+09:00') };
  let id = 0;
  const receipt = (type, journey) => {
    const committedRevision = ++saved.revision;
    saved.commands.push({
      format: 'kairo-local-command-receipt',
      version: 1,
      changeId: `change-${committedRevision}`,
      type,
      scope,
      committedRevision,
      ...(journey ? { journey } : {}),
    });
  };
  const endOfDay = (date) => new Date(date).setHours(23, 59, 59, 999);
  const open = async () => {
    const lifecycle = createLifecycle({
      port: {
        snapshot: () => globalThis.structuredClone(saved),
        binding: () => ({ epoch: 1 }),
        nextId: () => `journey-${++id}`,
        commit: (_expected, root, { action, generation, journeyId }) => {
          saved.record.m4Journey = root;
          receipt('journey.lifecycle/1', { action, generation, journeyId });
          return { outcome: 'published', acknowledged: true, rootHash: digest(root) };
        },
      },
      device: { read: () => undefined, write: () => true, remove: () => true },
      buildId: 'build',
      core: { endOfDay, validItem: () => true },
      clock: () => time.now,
      enabled: true,
      validateCapture: (entries) => entries,
    });
    return { lifecycle, phase: (await lifecycle.ready).phase };
  };
  return {
    saved,
    open,
    nextDay: () => (time.now = endOfDay(time.now) + 60_000),
    restore: (record) => {
      saved.record = record;
      receipt('host.restore/1');
    },
  };
}

describe('the journey after a backup is restored', () => {
  it('starts anew when the backup is from before the journey, and reviews open the next day', async () => {
    const app = shelf();
    expect((await app.open()).phase).toBe('cold-activation');
    const first = app.saved.record.m4Journey.id;
    app.restore({});
    expect((await app.open()).phase).toBe('cold-activation');
    const second = app.saved.record.m4Journey.id;
    expect(second).not.toBe(first);
    app.nextDay();
    const { lifecycle, phase } = await app.open();
    expect(phase).toBe('active');
    await expect((async () => lifecycle.assertReviewable())()).resolves.not.toThrow();
    expect(app.saved.record.m4Journey.id).toBe(second);
  });

  it('still holds reviews when the journey is lost without a restore, or after one', async () => {
    const app = shelf();
    await app.open();
    delete app.saved.record.m4Journey;
    expect((await app.open()).phase).toBe('missing-root-hold');
    app.restore({});
    await app.open();
    expect(app.saved.record.m4Journey).toBeTruthy();
    delete app.saved.record.m4Journey;
    const { lifecycle, phase } = await app.open();
    expect(phase).toBe('missing-root-hold');
    expect(app.saved.record.m4Journey).toBeUndefined();
    await expect((async () => lifecycle.assertReviewable())()).rejects.toThrow('root-unavailable');
  });
});

describe('the kanji course over the days, by the app’s own study day (04:00 to 04:00)', () => {
  /** one device: its two marks stay on it, and it is opened at a time of the learner's own clock */
  function device(saved = {}) {
    const marks = new Map(Object.entries(saved));
    const record = {
      status: 'active',
      migrationId: 'm',
      scope,
      revision: 0,
      commands: [],
      record: {},
    };
    const storage = { full: false };
    const at = async (buildId, now) => {
      const lifecycle = createLifecycle({
        port: {
          snapshot: () => globalThis.structuredClone(record),
          binding: () => ({ epoch: 1 }),
          nextId: () => 'journey-1',
          commit: (_expected, root, { action, generation, journeyId }) => {
            if (storage.full) return { outcome: 'not-saved', acknowledged: false };
            record.record.m4Journey = root;
            const committedRevision = ++record.revision;
            record.commands.push({
              format: 'kairo-local-command-receipt',
              version: 1,
              changeId: `change-${committedRevision}`,
              type: 'journey.lifecycle/1',
              scope,
              committedRevision,
              journey: { action, generation, journeyId },
            });
            return { outcome: 'published', acknowledged: true, rootHash: digest(root) };
          },
        },
        device: {
          read: (key) => globalThis.structuredClone(marks.get(key)),
          write: (key, value) => Boolean(marks.set(key, value)),
          remove: (key) => {
            marks.delete(key);
            return true;
          },
        },
        buildId,
        core: { endOfDay: endOfStudyDay, validItem: () => true },
        clock: () => now,
        enabled: true,
        validateCapture: (entries) => entries,
      });
      await lifecycle.ready;
      return lifecycle;
    };
    const open = async (buildId, ...time) =>
      (await at(buildId, new Date(...time).getTime())).inspect().phase;
    return { marks, storage, open: Object.assign(open, { at }) };
  }

  it('holds reviews for the rest of the day a new version arrives, and no longer', async () => {
    const { open } = device();
    expect(await open('one', 2026, 11, 20, 12)).toBe('cold-activation');
    expect(await open('one', 2026, 11, 21, 12)).toBe('active');
    expect(await open('two', 2026, 11, 22, 12)).toBe('build-changed');
    expect(await open('two', 2026, 11, 22, 20)).toBe('help-write-hold');
    const days = [];
    for (let day = 23; day < 29; day += 1) days.push(await open('two', 2026, 11, day, 12));
    expect(days).toEqual(Array(6).fill('active'));
  });

  it('counts the hours after midnight to the evening before: a hold made at 01:00 ends at 04:00', async () => {
    const { open } = device();
    await open('one', 2026, 11, 20, 12);
    expect(await open('one', 2026, 11, 21, 12)).toBe('active');
    expect(await open('two', 2026, 11, 22, 1)).toBe('build-changed');
    expect(await open('two', 2026, 11, 22, 3, 30)).toBe('help-write-hold');
    expect(await open('two', 2026, 11, 22, 4, 30)).toBe('active');
  });

  describe('after a flight east on the same day', () => {
    const { env } = globalThis.process;
    const home = env.TZ;
    beforeEach(() => {
      env.TZ = 'America/Los_Angeles';
    });
    afterEach(() => {
      if (home === undefined) delete env.TZ;
      else env.TZ = home;
    });

    // held at 10:10 in Los Angeles until 04:00 there; opened again ten minutes later in the other zone
    const flights = [
      { zone: 'Asia/Tokyo', again: [13, 2, 20], late: [13, 19, 59], free: [13, 20, 1] },
      { zone: 'America/Denver', again: [12, 11, 20], late: [13, 4, 59], free: [13, 5, 1] },
    ];
    it.each(flights.flatMap((flight) => [true, false].map((earlier) => ({ ...flight, earlier }))))(
      'a hold ends when it was to end: $zone, opened before the new version: $earlier',
      async ({ zone, again, late, free, earlier }) => {
        const { open } = device();
        await open('one', 2026, 9, 10, 12);
        expect(await open('one', 2026, 9, 11, 12)).toBe('active');
        if (earlier) expect(await open('one', 2026, 9, 12, 10)).toBe('active');
        expect(await open('two', 2026, 9, 12, 10, 10)).toBe('build-changed');
        env.TZ = zone;
        for (const at of [again, [13, 4, 1], late])
          expect(await open('two', 2026, 9, ...at)).not.toBe('active');
        expect(await open('two', 2026, 9, ...free)).toBe('active');
        expect(await open('two', 2026, 9, 14, 12)).toBe('active');
      },
    );

    it.each(['America/Los_Angeles', 'America/Denver', 'Asia/Tokyo'])(
      'a hold the record could not keep still stands on its marker: %s',
      async (zone) => {
        const { open, storage } = device();
        await open('one', 2026, 9, 11, 12);
        expect(await open('one', 2026, 9, 12, 12)).toBe('active');
        const shown = new Date(2026, 9, 13, 3, 30).getTime();
        storage.full = true;
        expect((await open.at('one', shown)).holdAtDeadline(null).held).toBe(true);
        storage.full = false;
        env.TZ = zone;
        expect((await open.at('one', shown + 2 * 60000)).inspect().phase).toBe('help-write-hold');
        expect((await open.at('one', shown + 31 * 60000)).inspect().phase).toBe('active');
      },
    );
  });

  it('lets go of a mark that an earlier version dated a day too late, though the app is opened every day', async () => {
    const { marks, open } = device();
    await open('one', 2026, 11, 20, 12);
    expect(await open('one', 2026, 11, 21, 12)).toBe('active');
    marks.set('bunki-journey:hold', {
      day: '2026-12-23',
      journeyId: 'journey-1',
      reason: 'build-changed',
    });
    expect(await open('one', 2026, 11, 22, 12)).toBe('clock-reversal');
    expect(await open('one', 2026, 11, 23, 12)).toBe('help-write-hold');
    expect(await open('one', 2026, 11, 24, 12)).toBe('active');
    expect(await open('one', 2026, 11, 25, 12)).toBe('active');
  });
});
