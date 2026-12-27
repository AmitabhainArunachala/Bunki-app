// Run the CLI against a made-up page. The fixture engine cannot launch a real browser.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../whole-walk.mjs', import.meta.url));
const fixture = `
  import { createRequire } from 'node:module';
  import { setTimeout as delay } from 'node:timers';
  import { pathToFileURL } from 'node:url';
  const need = createRequire(process.argv[1]);
  const { FAULT } = process.env;
  // The fixture paints immediately. Fire the shutdown deadline immediately only for a hung browser.
  globalThis.setTimeout = (fn, ms) => delay(fn, ms < 1000 || (FAULT === 'hung' && ms === 5000) ? 0 : ms);
  const events = {};
  let url = 'about:blank';
  let menu = false;
  let presses = 0;
  const page = {
    on(name, fn) { events[name] = fn; },
    url() { return url; },
    async screenshot() {
      if (FAULT === 'picture') throw Error('camera failed');
      if (FAULT === 'missing') return null;
      if (FAULT === 'empty') return Buffer.alloc(0);
      const { PNG } = need('pngjs');
      return PNG.sync.write(new PNG({ width: 1, height: 1 }));
    },
    goto(to) {
      if (to !== 'about:blank' && FAULT === 'stop') throw Error('stopped during navigation');
      url = to;
      if (url !== 'about:blank') console.log('visit', url);
    },
    touchscreen: { tap() {
      presses++;
      if (menu && FAULT === 'late') events.pageerror(Error('broken destinations'));
      menu = true;
    } },
    evaluate(fn, arg) { return fn(arg); },
  };
  globalThis.document = { querySelector: () => ({ innerText: 'The first screen is ready' }) };
  globalThis.innerWidth = 393;
  globalThis.innerHeight = 659;
  globalThis.window = { __eyes: {
    state: () => ({ room: process.env.WITHOUT_SKY ? 'tray' : 'drift', stands: true,
                    whole: true, names: [['A', 1, 1, 1]], menu, char: presses ? '水' : '',
                    view: presses === 2 ? 'word' : 'sky' }),
    all: () => [{ dataset: { char: '水' } }],
    shown: () => true, over: () => false, middle: () => [120, 200], empty: () => [48, 48],
    find: () => ({ x: 1, y: 1 }),
    shape: () => 'stable',
    faults() {
      console.log('audit', url);
      if (FAULT === 'crash') events.crash?.();
      return FAULT === 'covered' ? ['covered word'] : [];
    },
    old: () => FAULT === 'old' ? ['older sky'] : [],
  }};
  const context = { addInitScript() {}, route() {}, newPage() { return page; } };
  const fixture = { launch() {
    console.log('launch');
    return { newContext() { return context; }, async close() {
      if (FAULT === 'close') throw Error('could not close');
      if (FAULT === 'last') events.pageerror(Error('error at shutdown'));
      if (FAULT === 'hung') return new Promise(() => {});
    } };
  }};
  need.cache[need.resolve('playwright')] = { loaded: true, exports: { fixture } };
  await import(pathToFileURL(process.argv[1]).href);
`;

function run(env) {
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', fixture, script], {
    encoding: 'utf8',
    timeout: 10000,
    env: { URL: 'https://app.invalid/', SIZE: '393x659', ENGINE: 'fixture', ...env },
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return { status: result.status, log: result.stdout + result.stderr };
}

test('invalid requests fail before launch, even when some paths are available', () => {
  for (const env of [
    { PATHS: 'unknown' },
    { PATHS: 'i,unknown' },
    { PATHS: 'i,i' },
    { PATHS: 'i,' },
    { PATHS: '' },
    { PATHS: 'i,a', WITHOUT_SKY: '1' },
    { PATHS: 'f', SLOW: '1' },
  ]) {
    const { status, log } = run(env);
    assert.equal(status, 2, JSON.stringify(env) + log);
    assert.match(log, /PATHS/u);
    assert.doesNotMatch(log, /launch|paths ok/u);
  }
});

test('without PATHS each mode attempts exactly its supported paths', () => {
  for (const [env, expected] of [
    [{}, 'abcdefghij'],
    [{ WITHOUT_SKY: '1' }, 'bcdehi'],
    [{ SLOW: '1' }, 'abcdeghij'],
  ]) {
    const { status, log } = run({ ...env, FAULT: 'stop' });
    assert.equal(status, 1, log);
    const stopped = log.matchAll(/ ([a-j]) NO .*stopped during navigation/gu);
    assert.deepEqual(
      Array.from(stopped, (match) => match[1]),
      [...expected],
      log,
    );
  }
});

test('i alone visits and checks the opening screen', () => {
  const { status, log } = run({ PATHS: 'i', WITHOUT_SKY: '1' });
  assert.equal(status, 0, log);
  assert.match(log, /visit https:\/\/app\.invalid\/\?room=tray\naudit https:\/\/app\.invalid/u);
  assert.match(log, /all 1 paths ok/u);
});

test('a stopped visit, covered word or old screen fails the solo audit', () => {
  for (const [FAULT, cause] of [
    ['stop', /stopped during navigation/u],
    ['covered', /covered word/u],
    ['old', /older sky/u],
  ]) {
    const { status, log } = run({ PATHS: 'i', FAULT });
    assert.equal(status, 1, log);
    assert.match(log, cause);
    assert.doesNotMatch(log, /paths ok/u);
  }
});

test('a healthy subset runs each requested path once', () => {
  const { status, log } = run({ PATHS: 'j,i' });
  assert.equal(status, 0, log);
  assert.match(log, /i ok .*\n[\s\S]*j ok .*\n.*all 2 paths ok/u);
});

test('a page error in j fails the walk even after i or without it', () => {
  for (const PATHS of ['i,j', 'j']) {
    const { status, log } = run({ PATHS, FAULT: 'late' });
    assert.equal(status, 1, log);
    assert.match(log, /broken destinations/u);
    assert.doesNotMatch(log, /paths ok/u);
  }
});

for (const [PATHS, OUT] of [
  ['i', '.'],
  ['a', ''],
]) {
  test(`path ${PATHS} requires a complete ${OUT ? 'screenshot' : 'opening film'}`, () => {
    const control = run({ PATHS, OUT });
    assert.equal(control.status, 0, control.log);
    for (const FAULT of ['picture', 'missing', 'empty']) {
      const { status, log } = run({ PATHS, OUT, FAULT });
      assert.equal(status, 1, FAULT + log);
      assert.match(log, /camera failed|missing picture/u);
      assert.doesNotMatch(log, /paths ok/u);
    }
  });
}

for (const [FAULT, cause] of [
  ['crash', /page crashed/u],
  ['close', /could not close/u],
  ['last', /error at shutdown/u],
  ['hung', /browser did not close/u],
]) {
  test(`no passing summary after ${FAULT}`, () => {
    const { status, log } = run({ PATHS: 'i', FAULT });
    assert([1, 2].includes(status), log);
    assert.match(log, cause);
    assert.doesNotMatch(log, /paths ok/u);
  });
}
