// A restore replaces the whole learner record. A backup from before the journey (1.2.3) brings none, and that is not damage:
// the journey starts anew and kanji reviews open the next day. One that is lost at any other time still holds reviews.
// The same on the real record host: prototypes/corridor/tools/verify-journey-record.mjs, cases P7 and P8.
import { fileURLToPath, URL } from 'node:url';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';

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
