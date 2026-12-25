/** The change to a newer version of the app (modules/app-update.mjs), with stand-ins for the browser's worker registration,
 * the page and the clock. The stand-ins keep the order a real browser showed: the new version is in charge first, and the
 * worker's answer comes a second later; or nothing comes at all, while the old worker still fetches something. What the
 * worker itself answers and refuses is tested on the worker (sw-shell.test.mjs). */
import { setImmediate as tick } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';
import { followUpdates } from '../prototypes/corridor/modules/app-update.mjs';

const settled = async () => {
  for (let i = 0; i < 12; i += 1) await tick();
};
const target = (own) => {
  const listeners = {};
  return Object.assign(own, {
    addEventListener: (type, run, { once } = {}) => (listeners[type] ??= []).push({ run, once }),
    async fire(type) {
      const heard = listeners[type] || [];
      listeners[type] = heard.filter((each) => !each.once);
      for (const each of heard) void each.run({ type });
      await settled();
    },
  });
};

/** An app that has just been opened. `refuses`: the reason the waiting version gives; without one it says nothing until
 * the test lets it take over (`changes`). `waits`: false when no newer version is there. */
async function opened({
  waits = true,
  refuses = '',
  first = false,
  idle = true,
  stored = {},
} = {}) {
  const f = { asked: 0, looked: 0, covered: 0, covers: 0, gone: [], timers: [], clock: 1e9, idle };
  const registration = target({ waiting: null, installing: null });
  registration.update = async () => {
    f.looked += 1;
    f.published?.();
  };
  f.newVersion = () => {
    registration.waiting = {
      postMessage(message, [port]) {
        f.asked += 1;
        expect(message).toEqual({ type: 'kairo-sw/update/v1', action: 'ACTIVATE_UPDATE' });
        if (refuses) port.postMessage({ activated: false, reason: refuses });
        f.answer = () => port.postMessage({ activated: true });
      },
    };
  };
  if (waits) f.newVersion();
  f.registration = registration;
  f.workers = target({ controller: first ? null : {}, getRegistration: async () => registration });
  f.page = target({ visibilityState: 'visible' });
  f.updates = followUpdates({
    workers: f.workers,
    page: f.page,
    idle: () => f.idle,
    store: () => ({
      getItem: (key) => stored[key] ?? null,
      setItem: (key, value) => (stored[key] = value),
    }),
    cover: () => {
      f.covered += 1;
      f.covers += 1;
      return () => (f.covered -= 1);
    },
    go: (address) => f.gone.push(address),
    now: () => f.clock,
    wait: (run, ms) => f.timers.push({ run, ms }),
  });
  f.changes = async () => {
    registration.waiting = null;
    f.workers.controller = {};
    await f.workers.fire('controllerchange');
    f.answer?.();
    await settled();
  };
  f.timeIsUp = async () => {
    for (const timer of f.timers.splice(0)) timer.run();
    await settled();
  };
  f.back = async () => {
    for (const state of ['hidden', 'visible']) {
      f.page.visibilityState = state;
      await f.page.fire('visibilitychange');
    }
  };
  await settled();
  return f;
}

describe('a newer version of the app', () => {
  it('takes over when the app is opened: covered, asked once, loaded again once', async () => {
    const f = await opened();
    expect(f).toMatchObject({ asked: 1, covered: 1, gone: [] });
    await f.changes();
    expect(f.gone).toEqual([null]);
    await f.timeIsUp();
    expect(f).toMatchObject({ asked: 1, covered: 1, gone: [null] });
  });

  it('asks nothing when none waits, and nothing on a first visit, whose own worker is no change', async () => {
    const none = await opened({ waits: false });
    expect(none).toMatchObject({ asked: 0, covers: 0, gone: [] });

    const first = await opened({ first: true, waits: false });
    await first.changes();
    expect(first).toMatchObject({ asked: 0, covers: 0, gone: [] });
    first.newVersion();
    await first.back();
    await first.changes();
    expect(first).toMatchObject({ asked: 1, gone: [null] });
  });

  it('leaves the page as it is when another window is open', async () => {
    const f = await opened({ refuses: 'other-clients-open' });
    expect(f).toMatchObject({ asked: 1, covered: 0, gone: [] });
    expect(await f.updates.change()).toBe('other-clients-open');
  });

  it('gives the page back when the old worker is still busy, and changes later, but not out of a card', async () => {
    const f = await opened();
    await f.timeIsUp();
    expect(f).toMatchObject({ covers: 1, covered: 0, gone: [] });
    f.idle = false;
    await f.changes();
    await f.back();
    expect(f.gone).toEqual([]);
    f.idle = true;
    await f.back();
    expect(f).toMatchObject({ covered: 1, gone: [null] });

    const resting = await opened();
    await resting.timeIsUp();
    await resting.changes();
    expect(resting.gone).toEqual([null]);
  });

  it('back at the front it asks when nothing is begun, and not before', async () => {
    const f = await opened({ waits: false, idle: false });
    f.newVersion();
    await f.back();
    expect(f.asked).toBe(0);
    f.idle = true;
    await f.back();
    expect(f.asked).toBe(1);
  });

  it('never loads the page in a circle, and never by itself where nothing can be noted', async () => {
    const f = await opened({ stored: { 'bunki-app-changed-at': String(1e9 - 5000) } });
    expect(f.asked).toBe(0);
    f.clock += 61_000;
    await f.back();
    expect(f.asked).toBe(1);

    const refused = await opened({ stored: Object.freeze({}) });
    await refused.back();
    expect(refused.asked).toBe(0);
  });

  it('an app that stays open looks for a newer version when it comes back, at most once an hour', async () => {
    const f = await opened({ waits: false });
    await f.back();
    expect(f.looked).toBe(0);
    f.clock += 61 * 60_000;
    await f.back();
    await f.back();
    expect(f.looked).toBe(1);
  });

  it('fetches the version that has what is missing, and opens it there when it is pressed', async () => {
    const f = await opened({ waits: false, idle: false });
    const coming = target({ state: 'installing' });
    f.published = () => (f.registration.installing = coming);
    let here = null;
    void f.updates.arrived().then((is) => (here = is));
    await settled();
    expect(here).toBe(null);
    f.newVersion();
    coming.state = 'installed';
    await coming.fire('statechange');
    expect(here).toBe(true);
    void f.updates.change('/?read=x');
    await settled();
    await f.changes();
    expect(f.gone).toEqual(['/?read=x']);
  });
});
