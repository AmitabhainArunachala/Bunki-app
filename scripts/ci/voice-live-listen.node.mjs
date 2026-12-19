// From a disposable Bunki checkout. A callback ownership check, no DOM claims.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const src = readFileSync('prototypes/corridor/corridor.js', 'utf8');
const i = src.indexOf(
  "  listen.addEventListener('click', () => {",
  src.indexOf('function buildListenRow(p)'),
);
const j = src.indexOf('  listenRow.append(mark, listen, track, listenNote, rate);', i);
assert.ok(i > 0 && j > i);
for (const mode of ['live', 'detached', 'inert', 'changed article', 'other room']) {
  test('captured Listen handler ' + mode, () => {
    const p = { id: 'fixture' },
      calls = [];
    let click;
    const listen = {
      isConnected: mode !== 'detached',
      closest: (s) => s === '[inert]' && mode === 'inert',
      addEventListener(type, fn) {
        assert.equal(type, 'click');
        click = fn;
      },
    };
    const ctx = {
      p,
      live: {},
      listen,
      S: { view: mode === 'other room' ? 'deckplay' : 'reader' },
      passage: () => (mode === 'changed article' ? { id: 'new' } : p),
      cancelExcerptPlayback: () => calls.push('release'),
      voiceLayer: { reader: { toggle: (item) => calls.push(item) } },
    };
    runInNewContext(src.slice(i, j), ctx);
    click();
    assert.deepEqual(calls, mode === 'live' ? ['release', p] : []);
  });
}
