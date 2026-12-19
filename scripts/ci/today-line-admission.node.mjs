/* global setImmediate */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const app = readFileSync(
  new URL('../../prototypes/corridor/modules/study-host.mjs', import.meta.url),
  'utf8',
);
const source = ['nextDeckSitting', 'todayDeckDoor']
  .map((n) => {
    const i = app.indexOf('function ' + n + '(');
    return app.slice(i, app.indexOf('\n}', i) + 2);
  })
  .join('\n');
async function visit(summary, { quiet = true, leave = false, detach = false, blank = false } = {}) {
  const calls = [];
  const el = () => ({
    dataset: {},
    isConnected: true,
    append() {},
    insertBefore() {},
    addEventListener(t, fn) {
      this[t] = fn;
    },
  });
  const ctx = {
    DOJO_DECKS: blank ? [] : [{ id: 'shared-grammar', ja: '文法', en: 'grammar' }],
    window: {},
    el,
    tx: (a, b) => b,
    sharedStudyActive: () => !blank,
    openDeck: (id, opts) => calls.push(opts.autoStart),
    localStorage: {},
  };
  if (quiet) ctx.S = { view: 'tray' };
  const make = runInNewContext(source + '\ntodayDeckDoor', ctx);
  const door = make(
    async () => ({ summary: async () => summary }),
    () => calls.push('choose'),
    quiet ? () => calls.push('quiet') : undefined,
  );
  if (leave) ctx.S.view = 'shelf';
  if (detach) door.isConnected = false;
  await new Promise((r) => setImmediate(r));
  door.click();
  return calls;
}
const row = { due: 0, everyDue: 0, fresh: 1, total: 1, lastReviewedAt: 100 };
test('prior two-argument and pending card behavior are independent of a new optional observer', async () => {
  assert.deepEqual(await visit({ ...row, pendingAttemptAt: 123 }, { quiet: false }), ['resume']);
  assert.deepEqual(await visit({ ...row, due: 1 }, { quiet: false }), ['due']);
  assert.deepEqual(await visit({ ...row, pendingAttemptAt: 123, due: 1 }), ['resume']);
  assert.deepEqual(await visit({ ...row, due: 1 }), ['due']);
});
test('never invite while due elsewhere, unconfirmed, stale, or detached', async () => {
  for (const r of [
    null,
    undefined,
    {},
    false,
    { ...row, everyDue: 1 },
    { ...row, due: NaN },
    { ...row, due: -2 },
  ]) {
    assert.equal((await visit(r)).includes('quiet'), false);
  }
  for (const state of [{ leave: true }, { detach: true }, { blank: true, leave: true }])
    assert.equal((await visit(row, state)).includes('quiet'), false);
  assert.deepEqual(await visit(row), ['quiet', true]);
  assert.deepEqual(await visit(null, { blank: true }), ['quiet', 'choose']);
});
