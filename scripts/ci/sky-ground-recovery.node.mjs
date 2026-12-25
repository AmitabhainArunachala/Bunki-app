import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const base = new URL('../../prototypes/corridor/', import.meta.url);
const read = (p) => readFileSync(new URL(p, base), 'utf8');
const src = read('sky/mount.mjs');
function fn(name) {
  const i = src.search(new RegExp('^(?:async )?function ' + name + '\\(', 'm'));
  assert.ok(i >= 0, name);
  return src.slice(i, src.indexOf('\n}', i) + 2);
}
function model({
  alreadyElsewhere = false,
  steal = false,
  hidden = false,
  covered = false,
  initial = 'star7',
  refusedAtSwitch = false,
} = {}) {
  const log = [];
  let choice = '';
  const make = (id) => ({
    isConnected: true,
    closest: () => null,
    focus(opts) {
      assert.equal(opts.preventScroll, true);
      document.activeElement = this;
      log.push(id);
    },
  });
  const gate = make('gate'),
    handoff = make('switch'),
    another = make('other');
  const document = {
    querySelector: () => null,
    activeElement: alreadyElsewhere ? another : handoff,
    body: {},
    hidden,
    getElementById: (id) => (id === 'ginga-symbol' ? gate : null),
  };
  Object.defineProperty(handoff, 'disabled', {
    set(v) {
      if (v && this === document.activeElement) document.activeElement = document.body;
    },
  });
  const ctx = {
    switchEl: handoff,
    document,
    streetRun: 0,
    standing: initial,
    // this model's build carries today's sky only: the new sky's door (sky/night-door.mjs) is shut
    night: null,
    covered: () => covered,
    status: {},
    gaveBack: false,
    switching: false,
    // Since Q03 (3182d4701, 17 Dec, "preserve live star7 API and clear stale kyoto choice on switch-time
    // GPU refusal") the switch probes the drawing before the standing sky leaves, and a street that stands
    // down clears the stored Kyoto choice. The model carries both: the standing sky's api (gone once it
    // leaves), and the stored choice. The context is lost after departure unless refusedAtSwitch.
    api: {},
    visitChoice: () => choice,
    leaveStanding: () => {
      ctx.api = null;
      log.push('leave');
    },
    keepVisitChoice: (v) => {
      choice = v;
      log.push(v);
    },
    dataUrl: 'local',
    settle: (s) => log.push(s),
    drawingRefused: () => {
      log.push('probe');
      return refusedAtSwitch || ctx.api === null ? 'no webgl2' : null;
    },
    giveBack: () => {
      ctx.gaveBack = true;
      handoff.isConnected = false;
      if (steal) document.activeElement = another;
      log.push('restore');
    },
  };
  vm.runInNewContext(['switchTo', 'mountStreet', 'mountStars', 'toStars'].map(fn).join('\n'), ctx);
  return { log, ctx, another };
}
test('loss after departure falls through the new ground, retries stars, and returns to a usable gate', async () => {
  const { ctx, log } = model();
  await ctx.switchTo('kyoto');
  assert.deepEqual(log, [
    'probe',
    'kyoto',
    'leave',
    'loading',
    'probe',
    'stars',
    'leave',
    'probe',
    'restore',
    'gate',
  ]);
  assert.equal(ctx.switching, false);
  assert.equal(ctx.status.kyoto, 'no webgl2');
  await ctx.switchTo('stars');
  assert.equal(log.length, 10);
});
test('lost context never steals focus from another route, background tab or intervening action', async () => {
  for (const opt of [
    { alreadyElsewhere: true },
    { steal: true },
    { hidden: true },
    { covered: true },
  ]) {
    const { ctx, log, another } = model(opt);
    await ctx.switchTo('kyoto');
    assert.equal(ctx.gaveBack, true);
    assert.equal(log.at(-1), 'restore');
    if (opt.alreadyElsewhere || opt.steal) assert.equal(ctx.document.activeElement, another);
  }
});
test('a successful return to the sky restores keyboard ownership to the same switch', async () => {
  const { ctx, log } = model({ initial: 'kyoto' });
  ctx.mountStars = async () => {
    log.push('stars-ready');
  };
  await ctx.switchTo('stars');
  assert.deepEqual(log, ['stars', 'leave', 'stars-ready', 'switch']);
});
test('a freshly installed chart brings all of its static imports, with GPU renderers still lazy', () => {
  const sw = read('sw.js'),
    start = sw.indexOf('const SHELL = [');
  assert.ok(start >= 0);
  const shell = sw.slice(start, sw.indexOf('\n];', start));
  const visit = new Set(['sky/star7/chart-still.mjs']);
  for (const path of visit) {
    assert.ok(shell.includes("'" + path + "'"), path);
    for (const [, name] of read(path).matchAll(/from\s*['"](\.\/[^'"]+\.mjs)['"]/g))
      visit.add('sky/star7/' + name.slice(2));
  }
  assert.ok(visit.size >= 4);
  for (const path of ['sky/kyoto/kyoto.mjs', 'sky/star7/sky-world.js'])
    assert.ok(!shell.includes("'" + path + "'"), path);
});
test('a refusal at the switch itself keeps the standing stars and hands the focus back to the switch', async () => {
  const { ctx, log } = model({ refusedAtSwitch: true });
  await ctx.switchTo('kyoto');
  assert.deepEqual(log, ['probe', 'switch']);
  assert.equal(ctx.standing, 'star7');
  assert.equal(ctx.gaveBack, false);
  assert.equal(ctx.status.kyoto, 'no webgl2');
});
