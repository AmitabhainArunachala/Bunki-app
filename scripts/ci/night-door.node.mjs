/* global setTimeout */
// The door to the new sky (sky/night-door.mjs): shut in this repository, sound only for files of its own folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NIGHT, nightPlan, layNight } from '../../prototypes/corridor/sky/night-door.mjs';

const mount = readFileSync(
  new URL('../../prototypes/corridor/sky/mount.mjs', import.meta.url),
  'utf8',
);
const open = {
  base: '/_night/',
  bridge: 'bridge/bridge.mjs',
  styles: ['bridge/bridge.css', 'field/field.css'],
  modules: ['voice/say.mjs'],
  pictures: ['air/tsuki.webp'],
};

test('this repository carries today’s sky only: the switch is off', () => {
  assert.equal(NIGHT, null);
  assert.equal(nightPlan(), null);
});

test('an open switch gives addresses inside its own folder', () => {
  assert.deepEqual(nightPlan(open), {
    bridge: '/_night/bridge/bridge.mjs',
    styles: ['/_night/bridge/bridge.css', '/_night/field/field.css'],
    modules: ['/_night/voice/say.mjs'],
    pictures: ['/_night/air/tsuki.webp'],
  });
  assert.deepEqual(nightPlan({ base: '/_night/', bridge: 'bridge/bridge.mjs' }), {
    bridge: '/_night/bridge/bridge.mjs',
    styles: [],
    modules: [],
    pictures: [],
  });
});

test('a switch that names anything else counts as off', () => {
  for (const wrong of [
    { ...open, base: 'https://elsewhere.example/_night/' },
    { ...open, base: '//elsewhere.example/' },
    { ...open, base: '/_night' },
    { ...open, base: '/a/b/' },
    { ...open, bridge: '../corridor.js' },
    { ...open, bridge: '/bridge/bridge.mjs' },
    { ...open, bridge: 'bridge/bridge.css' },
    { ...open, bridge: undefined },
    { ...open, styles: ['bridge/../../x.css'] },
    { ...open, styles: 'bridge/bridge.css' },
    { ...open, modules: ['https://elsewhere.example/x.mjs'] },
    { ...open, modules: ['voice/say.js'] },
    { ...open, pictures: ['air/tsuki.webp?x=1'] },
    'on',
    1,
  ])
    assert.equal(nightPlan(wrong), null, JSON.stringify(wrong));
});

test('the page takes the new sky’s sheets, pictures and modules once', () => {
  const made = [];
  const attrs = new Set();
  const doc = {
    documentElement: { hasAttribute: (n) => attrs.has(n), setAttribute: (n) => attrs.add(n) },
    createElement: (tag) => ({ tag }),
    head: { append: (e) => made.push(e) },
  };
  assert.equal(layNight(doc, nightPlan(open)), true);
  assert.equal(layNight(doc, nightPlan(open)), false);
  assert.deepEqual(
    made.map((e) => [e.tag, e.rel || e.type, e.href || e.src]),
    [
      ['link', 'stylesheet', '/_night/bridge/bridge.css'],
      ['link', 'stylesheet', '/_night/field/field.css'],
      ['link', 'preload', '/_night/air/tsuki.webp'],
      ['script', 'module', '/_night/voice/say.mjs'],
    ],
  );
});

// the mount's own function, run by itself (its time limits cut to a few milliseconds)
const lift = (name) => {
  const at = mount.search(new RegExp(`^(?:async )?function ${name}\\(`, 'mu'));
  assert.ok(at >= 0, name);
  return mount.slice(at, mount.indexOf('\n}', at) + 2);
};
const quick = (text) => text.replace(/'(the new sky’s [a-z]+)'(?:, \d+)?\)/gu, "'$1', 5)");

test('a door that never answers does not hold today’s sky back', async () => {
  const open = new Function(
    'doorRead',
    'opened',
    `const window = {}, document = { querySelector: () => null }, FILES_WAIT_MS = 5;
    const settle = (state) => opened.push(state), engineChoice = () => 'star7';
    const mountStars = (kind) => opened.push(kind), mountStreet = () => opened.push('kyoto');
    ${lift('inTime')}
    ${quick(lift('mountOnce'))}
    return mountOnce();`,
  );
  for (const door of [new Promise(() => {}), Promise.resolve(null)]) {
    const opened = [];
    const late = new Promise((done) => setTimeout(() => done('still waiting'), 500));
    assert.notEqual(await Promise.race([open(door, opened), late]), 'still waiting');
    assert.deepEqual(opened, ['star7']);
  }
});

test('a new sky whose files never come gives way to today’s sky', async () => {
  const run = new Function(
    'night',
    'door',
    'log',
    `const doorRead = Promise.resolve(door), status = {}, document = {}, console = { warn() {} };
    const json = null, joinSkyContext = null, CONTEXT = [], gaveBack = false, FILES_WAIT_MS = 5;
    let standing = '';
    const settle = (state) => log.push(state), leaveStanding = () => log.push('left');
    ${lift('inTime')}
    ${quick(lift('openNight'))}
    return openNight();`,
  );
  // a module that never finishes loading, as a request that hangs leaves it
  const bridge = 'data:text/javascript,await new Promise(() => {})';
  const log = [];
  const late = new Promise((done) => setTimeout(() => done('still waiting'), 500));
  assert.equal(await Promise.race([run({ bridge }, { layNight() {} }, log), late]), false);
  assert.deepEqual(log, ['loading', 'left']);
});

test('the mount reads the one switch and keeps today’s sky as the way back', () => {
  assert.equal(mount.split("import(here('night-door.mjs'))").length, 2, 'one read of the door');
  assert.match(
    mount,
    /if \(engineKind === 'star7' && night && \(await openNight\(\)\)\) return undefined;/u,
  );
  assert.doesNotMatch(mount, /_night/u, 'the mount names no private address: only the switch does');
  const body = mount.slice(
    mount.indexOf('async function openNight()'),
    mount.indexOf('async function mountStars('),
  );
  assert.match(
    body,
    /catch \(error\) \{[\s\S]*leaveStanding\(\);\s*return false;/u,
    'a failed new sky gives way',
  );
});
