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
  // The fixture paints immediately. Keep the deadlines, skip the animation waits.
  globalThis.setTimeout = (fn, ms) => delay(fn, ms < 1000 ? 0 : ms);
  const events = {};
  let url = 'about:blank';
  let menu = false;
  const page = {
    on(name, fn) { events[name] = fn; },
    url() { return url; },
    goto(to) {
      if (to !== 'about:blank' && process.env.FAULT === 'stop') throw Error('stopped during navigation');
      url = to;
      if (url !== 'about:blank') console.log('visit', url);
    },
    touchscreen: { tap() {
      if (menu && process.env.FAULT === 'late') events.pageerror(Error('broken destinations'));
      menu = true;
    } },
    evaluate(fn, arg) { return fn(arg); },
  };
  globalThis.document = { querySelector: () => ({ innerText: 'The first screen is ready' }) };
  globalThis.window = { __eyes: {
    state: () => ({ room: process.env.WITHOUT_SKY ? 'tray' : 'drift', stands: true,
                    whole: true, names: [['A', 1, 1, 1]], menu, view: 'sky' }),
    find: () => ({ x: 1, y: 1 }),
    shape: () => 'stable',
    faults() {
      console.log('audit', url);
      return process.env.FAULT === 'covered' ? ['covered word'] : [];
    },
    old: () => process.env.FAULT === 'old' ? ['older sky'] : [],
  }};
  const context = { addInitScript() {}, route() {}, newPage() { return page; } };
  const fixture = { launch() {
    console.log('launch');
    return { newContext() { return context; }, async close() {} };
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
