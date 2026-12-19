import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync as bytes } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const root = 'prototypes/corridor/',
  mod = 'modules/reader-sense-boundaries.mjs';
const text = (p) => bytes(p, 'utf8');
test('Every annotated position is available before the first Reader layout', async () => {
  const source = JSON.parse(text(root + 'data/articles/senses.json'));
  assert.equal(source.schemaVersion, 1);
  const raw = text(root + mod);
  assert.doesNotMatch(raw, /^\s*import\b|\bfetch\s*\(/m);
  const leaf = await import(pathToFileURL(resolve(root, mod)).href);
  assert.deepEqual(Object.keys(leaf), ['READER_SENSE_OFFSETS']);
  const index = leaf.READER_SENSE_OFFSETS;
  assert.ok(Object.isFrozen(index));
  const expected = Object.fromEntries(
    Object.entries(source.articles).map(([key, records]) => {
      const positions = Object.keys(records)
        .map(Number)
        .sort((a, b) => a - b);
      assert.ok(positions.every((n) => Number.isSafeInteger(n) && n >= 0));
      assert.ok(Object.isFrozen(index[key]));
      return [key, positions];
    }),
  );
  assert.deepEqual(index, expected);
  assert.ok(Object.keys(index).length >= 142);
  assert.ok(Object.values(index).flat().length >= 1029);
  assert.match(
    text(root + 'modules/dictionary.mjs'),
    /import\s*\{\s*READER_SENSE_OFFSETS\s*\}\s*from\s*['"]\.\/reader-sense-boundaries\.mjs['"]/,
  );
});
test('Reader boundaries ship with the first boot and pass the same syntax checks', () => {
  for (const file of [root + 'sw.js', 'scripts/build-corridor-site.mjs']) {
    const src = text(file);
    assert.equal(src.split("'" + mod + "'").length, 2, file);
    assert.ok(
      src.includes(
        "'modules/dictionary.mjs',\n" + (file.endsWith('sw.js') ? '  ' : '    ') + "'" + mod + "',",
      ),
      file,
    );
  }
});
