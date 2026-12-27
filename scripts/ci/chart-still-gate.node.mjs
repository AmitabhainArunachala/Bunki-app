// Exercise the actual private corridor.js hunk, replacing the two lazy imports with explicit fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { loadForPage } from '../../prototypes/corridor/modules/host.mjs';
const app = readFileSync(new URL('../../prototypes/corridor/corridor.js', import.meta.url), 'utf8');
const start = app.indexOf('let posterReady = null;');
const end = app.indexOf("if (typeof window !== 'undefined' && !window.__CORRIDOR_BUNDLE__", start);
assert.ok(start >= 0 && end > start);
const source = app.slice(start, end);
assert.match(
  app,
  /if \(!over && stillHome\(\)\) \{[\s\S]{1,280}navStation\('nav-chart'[\s\S]{1,280}navStation\('nav-wall'/u,
);
function host(lang = 'bi') {
  const log = [],
    initial = { isConnected: true },
    S = { ready: true, lang, view: 'drift', stack: [], navigationDepartures: 0 };
  const D = {
    kanji: { 文: {} },
    dict: { 沸騰: { r: 'ふっとう' }, 文: { r: 'ふみ' } },
    words: { 文: { r: 'ぶん' }, 入口: { r: 'いりぐち' } },
  };
  const context = {
    S,
    D,
    recordEpoch: 1,
    referenceExtraTask: null,
    loadForPage,
    window: {
      __bunkiSkyApp: { state: 'gave-back' },
      __SKY__: null,
      __BUNKI_OPEN_ENTRY: {
        has: (kind, text) => !!D.kanji[text] || !!D.dict[text],
        open: (kind, key) => log.push(kind + ' ' + key),
      },
    },
    document: {
      getElementById: () => initial,
      documentElement: { hasAttribute: () => false },
      querySelector: () => null,
    },
    closeGateMenu: () => {
      S.navOpen = false;
      log.push('close');
    },
    bi: () => S.lang === 'bi',
    tx: (ja, en) => (S.lang === 'bi' ? en : ja),
    showReaderToast: (s) => log.push(s),
    lookup: (key) => D.dict[key],
    posterHost: () => ({}),
    load: async (id) => {
      log.push(id);
      if (id === 'wall') return { mountKanjiPoster: () => ({ open: () => log.push('wall open') }) };
      if (context.blocked) throw Error('fixture refused');
      return {
        showStillChart: async (o) => {
          context.chart = o;
          log.push('chart open');
        },
      };
    },
  };
  const isolated = source
    .replace("import('./poster/poster-app.mjs')", "load('wall')")
    .replace("import('./sky/star7/chart-still.mjs')", "load('chart')");
  assert.equal(isolated.includes('import('), false);
  vm.runInNewContext(isolated, context, { timeout: 300 });
  return { S, context, log, initial };
}
test('No chart or Wall door on working 3D, unrelated room, active page or frozen bundle', async () => {
  for (const mutate of [
    (h) => (h.context.window.__SKY__ = {}),
    (h) => (h.context.window.__bunkiSkyApp.state = 'mounted'),
    (h) => (h.context.window.__bunkiSkyApp.state = 'loading'),
    (h) => (h.context.window.__CORRIDOR_BUNDLE__ = true),
    (h) => (h.S.view = 'reader'),
    (h) => (h.S.view = 'tray'),
    (h) => h.S.stack.push({}),
    (h) => (h.S.ready = false),
  ]) {
    const h = host();
    mutate(h);
    assert.equal(h.context.stillHome(), false);
    await h.context.openStillDoor('chart');
    await h.context.openStillDoor('wall');
    assert.equal(h.log.length, 0);
  }
});
test('Wall reuses its mount. Opening the chart alone imports the chart, in the selected language', async () => {
  for (const lang of ['ja', 'bi']) {
    const { context: c, log } = host(lang);
    assert.ok(c.stillHome());
    await c.bootKanjiPoster();
    await c.openStillDoor('wall');
    assert.deepEqual(log, ['wall', 'close', 'wall open']);
    await c.openStillDoor('chart');
    assert.equal(c.chart.ja, lang === 'ja');
    assert.equal(c.chart.reading('入口'), 'いりぐち');
    assert.equal(c.chart.reading('文'), 'ふみ');
    assert.equal(c.chart.open({ kind: 'word', text: '文', reading: 'ぶん' }), false);
    assert.equal(c.chart.open({ kind: 'word', text: '沸騰', reading: 'ふっとう' }), true);
    assert.equal(c.chart.open({ kind: 'kanji', text: '文' }), true);
    assert.equal(c.chart.open({ kind: 'kanji', text: '丐' }), false);
    assert.deepEqual(log.slice(-2), ['word 沸騰', 'kanji 文']);
  }
});
test('Delayed import cannot visit after changing owner, room, theme language, gate, serial or detour', async () => {
  for (const mutate of [
    (h) => h.context.recordEpoch++,
    (h) => (h.S.view = 'reader'),
    (h) => (h.S.lang = 'ja'),
    (h) => (h.initial.isConnected = false),
    (h) => (h.S.wordEntrySerial = 1),
    (h) => h.S.navigationDepartures++,
    (h) => (h.S.navOpen = true),
    (h) => (h.context.window.__SKY__ = {}),
  ]) {
    const h = host();
    const pending = h.context.openStillDoor('chart');
    mutate(h);
    await pending;
    assert.equal(h.log.includes('chart open'), false);
  }
});
test('Failed lazy imports provide a localized return to Search and never draw a fake surface', async () => {
  const { context, log } = host('ja');
  context.blocked = true;
  await context.openStillDoor('chart');
  assert.ok(log.at(-1).includes('検索'));
  assert.equal(context.chart, undefined);
});
