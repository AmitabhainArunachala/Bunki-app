// Parse parent Study imports without loading application code or private records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = new URL('../../prototypes/corridor/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const vendor = 'vendor/shared-study-engine/';
const client = vendor + 'client/';
const pin = client + 'vendor/fsrs-pin.json';
const boundaries = [
  'shared-study-paired-host.mjs',
  'shared-study-runtime.mjs',
  'shared-study-preview-day.mjs',
  'decks/player/shared-mount.mjs',
  // Explicit parent audio entry points. The Study UI stays lazy.
  client + 'app/browser-audio-pack-host.mjs',
  client + 'app/accepted-audio-host.mjs',
];
// The shared Node runner has no VM flag. Confine it to the graph parser.
const parser = fileURLToPath(new URL('./study-install-graph.mjs', import.meta.url));
const required = new Set(
  JSON.parse(
    execFileSync(process.execPath, ['--experimental-vm-modules', parser], {
      encoding: 'utf8',
      input: JSON.stringify(boundaries),
    }),
  ),
);
required.add(pin);
const entries = (kind) => {
  const section = read('sw.js')
    .split('const ' + kind + ' = [')[1]
    ?.split('\n];')[0];
  assert.ok(section, kind);
  return [...section.matchAll(/^\s*['"]([^'"]+)['"],?\s*(?:\/\/.*)?$/gmu)].map((m) => m[1]);
};
const listed = new Set([...entries('SHELL'), ...entries('BOOT_DATA')]);
function exact(paths) {
  for (const name of required) assert.ok(paths.has(name), 'missing ' + name);
  for (const name of paths) {
    if (name.startsWith(vendor) || name.startsWith('data/shared-study')) {
      assert.ok(required.has(name), 'unexpected ' + name);
    }
  }
}
const missing = [
  client + 'app/prod-native-sync.mjs',
  client + 'player/passage-reading-evidence.mjs',
];

test('the parent Study static imports ship before any frame warmup', () => {
  for (const name of missing) assert.ok(required.has(name), name);
  exact(listed);
});

test('a missing module, the whole UI, a corpus file or a font violates initial-install policy', () => {
  exact(required);
  for (const name of missing) {
    const paths = new Set(required);
    paths.delete(name);
    assert.throws(() => exact(paths), { message: 'missing ' + name });
  }
  for (const name of [
    client + 'app/app.mjs',
    'data/shared-study-content.json',
    client + 'app/fonts/test.woff2',
  ]) {
    assert.throws(() => exact(new Set([...required, name])), { message: 'unexpected ' + name });
  }
});
