/** Real lazy entry points, with the import promises under test control. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import * as host from '../modules/host.mjs';

const { AbortController, Event, EventTarget, URL } = globalThis;
const source = readFileSync(new URL('../corridor.js', import.meta.url), 'utf8');
function between(a, b) {
  const i = source.indexOf(a), j = source.indexOf(b, i + 1);
  assert(i >= 0 && j > i, a);
  return source.slice(i, j);
}
const boot = between('if (!sharedBootDeferredRefs) bootKanjiPoster(', ';');
const loaders = [
  between('let pageLoads =', 'const DATA_RETRY_MS ='),
  between('let posterReady =', 'function stillHome('),
  'let kanjiJourneyModule = null, kanjiQuestModule = null;',
  between('async function adoptJourney(', 'function kanjiJourneyRun('),
  between('async function kanjiQuestAdopt(', 'function kanjiQuestOwner('),
].join('\n').replaceAll("import('./", "request('./");
assert.equal(loaders.match(/request\('\.\//g)?.length, 3);

function fixture() {
  const page = new EventTarget(), warnings = [], requests = [], effects = [];
  const recordApp = { journeyAuthority() {} };
  const journey = { epoch: 7, lifecycle: { inspect: () => ({ root: {} }) } };
  const context = vm.createContext({
    bindHostRoutes: host.bindHostRoutes, document: page,
    loadForPage: host.loadForPage, window: page, addEventListener: page.addEventListener.bind(page), AbortController,
    console: { warn: (...args) => warnings.push(args) },
    recordApp, recordEpoch: 7, kanjiJourney: journey, kanjiJourneyDevice: {}, kanjiQuestOwner: () => () => true,
    sharedBootDeferredRefs: false, srsCore: {}, JOURNEY_WRITES: false, kanjiJourneyRun: (_, run) => run(),
    mountedWall: null, referenceExtraTask: null, posterHost: () => ({}),
    request(path) {
      const promise = Promise.withResolvers();
      requests.push({ path, ...promise });
      return promise.promise;
    },
  });
  vm.runInContext(loaders, context);
  const modules = {
    wall: { mountKanjiPoster() { effects.push('wall'); return {}; } },
    quest: { quests: () => [], createQuestState: () => ({}), recoverCompleted() { effects.push('quest'); } },
    journey: {
      recordPort: () => ({}),
      createLifecycle() {
        effects.push('journey');
        return { inspect: () => ({ diagnostics: [] }), ready: Promise.resolve() };
      },
    },
  };
  const start = {
    wall: () => vm.runInContext(boot, context),
    quest: () => context.kanjiQuestAdopt(journey),
    journey: () => context.adoptJourney(7, recordApp),
  };
  return { page, context, start, modules, requests, warnings, effects };
}

for (const [name, path, label] of [
  ['wall', './poster/poster-app.mjs', 'kanji poster unavailable'],
  ['quest', './m4-quest.mjs', 'quests unavailable'],
  ['journey', './journey-lifecycle.mjs', 'journey unavailable'],
]) {
  test(name + ' starts no background request after departure', async () => {
    const f = fixture();
    f.page.dispatchEvent(new Event('beforeunload'));
    const pending = f.start[name]();
    assert.equal(f.requests.length, 0);
    await pending;
    assert.deepEqual(f.effects, []);
    assert.deepEqual(f.warnings, []);
  });

  test(name + ' reports the same error if the page is still here', async () => {
    const f = fixture();
    const call = f.start[name]();
    const error = new TypeError('Importing a module script failed.');
    assert.equal(f.requests[0].path, path);
    f.requests[0].reject(error);
    await call;
    assert.deepEqual(f.warnings, [[label, error]]);
    assert.deepEqual(f.effects, []);
  });

  for (const event of ['beforeunload', 'pagehide']) {
    for (const finish of ['resolve', 'reject']) {
      test(name + ' retires at ' + event + ' before a late ' + finish + ' and can load on return', async () => {
        const f = fixture();
        const call = f.start[name]();
        assert.equal(f.requests[0].path, path);
        f.page.dispatchEvent(new Event(event));
        await setImmediate();
        f.page.dispatchEvent(new Event('pageshow'));
        if (finish === 'resolve') f.requests[0].resolve(f.modules[name]);
        else f.requests[0].reject(new TypeError('Importing a module script failed.'));
        await call;
        assert.deepEqual(f.warnings, []);
        assert.deepEqual(f.effects, []);
        assert.equal(f.context.mountedWall, null);
        assert.equal(f.context.kanjiJourney.quest, undefined);
        const next = f.start[name]();
        assert.deepEqual(f.requests.map(r => r.path), [path, path]);
        f.requests[1].resolve(f.modules[name]);
        await next;
        assert.deepEqual(f.effects, [name]);
        assert.deepEqual(f.warnings, []);
      });
    }
  }
}

test('a user can still open the Wall after a cancelled navigation', async () => {
  const f = fixture();
  const pending = f.start.wall();
  f.page.dispatchEvent(new Event('beforeunload'));
  f.requests[0].reject(new TypeError('Importing a module script failed.'));
  await pending;
  const one = f.context.bootKanjiPoster(), two = f.context.bootKanjiPoster();
  assert.equal(one, two);
  assert.equal(f.requests.length, 2);
  f.requests[1].resolve(f.modules.wall);
  assert.equal(await one, f.context.mountedWall);
  assert.deepEqual(f.effects, ['wall']);
  assert.deepEqual(f.warnings, []);
});

test('a pending reference index cannot mount an abandoned Wall', async () => {
  const f = fixture(), index = Promise.withResolvers();
  f.context.referenceExtraTask = index.promise;
  const pending = f.start.wall();
  f.requests[0].resolve(f.modules.wall);
  await setImmediate();
  assert.deepEqual(f.effects, []);
  f.page.dispatchEvent(new Event('pagehide'));
  index.resolve();
  await pending;
  assert.deepEqual(f.effects, []);
  assert.deepEqual(f.warnings, []);
});

for (const name of ['journey', 'quest']) {
  test(name + ' still refuses a different record owner on the same page', async () => {
    const f = fixture();
    const call = f.start[name]();
    f.context.recordEpoch++;
    f.requests[0].resolve(f.modules[name]);
    await call;
    assert.deepEqual(f.effects, []);
    assert.deepEqual(f.warnings, []);
  });
}

for (const event of ['beforeunload', 'pagehide']) {
  test('shared route discovery retires pending and late requests at ' + event + ' and resumes on return', async () => {
    const { page } = fixture(), held = Promise.withResolvers(), calls = [];
    const address = 'https://app.test/api/voice-route.json';
    const env = {
      document: page,
      async fetch(url, options) {
        calls.push({ url, ...options });
        return calls.length === 1 ? held.promise : Response.json({ voice: true });
      },
    };
    const first = host.hostRoutes(env, address);
    assert.equal(host.hostRoutes(env, address), first);
    assert.equal(calls.length, 1);
    page.dispatchEvent(new Event(event));
    assert.equal(calls[0].signal?.aborted, true);
    for (const refresh of [false, true]) await assert.rejects(host.hostRoutes(env, address, refresh), { name: 'AbortError' });
    page.dispatchEvent(new Event('click'));
    await assert.rejects(host.hostRoutes(env, address), { name: 'AbortError' });
    assert.equal(calls.length, 1);
    page.dispatchEvent(new Event('pageshow'));
    const resumed = host.hostRoutes(env, address);
    assert.equal(calls[1].signal.aborted, false);
    assert.deepEqual(await resumed, { voice: true });
    held.resolve(Response.json({ voice: false }));
    await assert.rejects(first, { name: 'AbortError' });
    assert.equal(host.hostRoutes(env, address), resumed);
    assert.equal(calls.length, 2);
  });
}

test('the same active document still sees a real route failure and can retry and refresh', async () => {
  const { page } = fixture(), failure = new TypeError('interrupted');
  const address = 'https://app.test/api/voice-route.json';
  let attempts = 0;
  const env = { document: page, async fetch() {
    if (++attempts === 1) throw failure;
    return Response.json({ voice: attempts === 2 });
  } };
  await assert.rejects(host.hostRoutes(env, address), error => error === failure);
  assert.deepEqual(await host.hostRoutes(env, address), { voice: true });
  assert.deepEqual(await host.hostRoutes(env, address, true), { voice: false });
  assert.deepEqual(await host.hostRoutes(env, address), { voice: false });
  assert.equal(attempts, 3);
});

for (const type of ['pointerdown', 'keydown', 'click']) {
  test('a fresh ' + type + ' can discover the host again after a cancelled navigation', async () => {
    const { page } = fixture(), calls = [];
    const address = 'https://app.test/api/voice-route.json';
    const env = { document: page, async fetch(url, options) {
      calls.push(options.signal);
      return Response.json({ voice: true });
    } };
    page.dispatchEvent(new Event('beforeunload'));
    page.dispatchEvent(new Event(type));
    await assert.rejects(host.hostRoutes(env, address), { name: 'AbortError' });
    const press = new Event(type);
    Object.defineProperty(press, 'isTrusted', { value: true });
    page.dispatchEvent(press);
    assert.deepEqual(await host.hostRoutes(env, address), { voice: true });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].aborted, false);
    page.dispatchEvent(new Event('pagehide'));
    assert.equal(calls[0].aborted, true);
  });
}
