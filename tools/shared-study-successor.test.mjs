// @vitest-environment node
/* global process */
import { strict as assert } from 'node:assert';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { assertStudySuccessor } from './support/shared-study-successor.mjs';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

const bytes = (text) => Buffer.from(text);
const digest = (data) => createHash('sha256').update(data).digest('hex');
const blob = (data) =>
  createHash('sha1')
    .update('blob ' + data.length + '\0')
    .update(data)
    .digest('hex');
const edited = ['pair.mjs', 'paired-host.mjs', 'pin.json', 'vendor/日.mjs'];
const unchanged = ['boot.mjs', 'release.json', 'vendor/keep.mjs'];
const names = [...edited, ...unchanged].sort();
function sample() {
  const before = (path) => bytes('old ' + path + '\n');
  const after = (path) => bytes('new ' + path + '\n');
  const tree = names
    .map((path) => '100644 blob ' + blob(before(path)) + '\t' + path + '\0')
    .join('');
  const changes = edited.map((path) => ({
    path,
    before: blob(before(path)),
    after: blob(after(path)),
    sha256: digest(after(path)),
  }));
  const work = changes
    .map((row) => ':100644 100644 ' + row.before + ' ' + row.after + ' M\t' + row.path + '\n')
    .join('');
  const read = (path) => (edited.includes(path) ? after(path) : before(path));
  return { changes, tree, work, index: work, others: '', read };
}
test('accepts the complete signed transition and reads every protected file', () => {
  const row = sample();
  const seen = new Set();
  const value = assertStudySuccessor({
    ...row,
    read(path) {
      seen.add(path);
      return row.read(path);
    },
  });
  assert.equal(value, true);
  assert.deepEqual([...seen].sort(), names);
});
for (const path of names) {
  test('rejects changed working bytes even if Git reports a clean match for ' + path, () => {
    const row = sample();
    assert.throws(() =>
      assertStudySuccessor({
        ...row,
        read(file) {
          return file === path ? Buffer.concat([row.read(file), bytes('!')]) : row.read(file);
        },
      }),
    );
  });
}
const mutations = [
  [
    'a mixed host and vendor pair',
    (r) => {
      r.work = r.work.split('\n').slice(2).join('\n');
    },
  ],
  [
    'untracked vendor input',
    (r) => {
      r.others = 'vendor/extra.mjs\0';
    },
  ],
  [
    'index-only change',
    (r) => {
      r.index = r.index.replace(' M\t', ' A\t');
    },
  ],
  [
    'working mode change',
    (r) => {
      r.work = r.work.replace(' 100644 ', ' 100755 ');
    },
  ],
  [
    'missing change in both views',
    (r) => {
      r.index = r.work = r.work.split('\n').slice(1).join('\n');
    },
  ],
  [
    'extra change',
    (r) => {
      r.work += r.work;
    },
  ],
  [
    'rename',
    (r) => {
      r.index = r.work = r.work.replace('pair.mjs', 'old-name.mjs');
    },
  ],
  [
    'altered predecessor',
    (r) => {
      r.changes[0].before = '0'.repeat(40);
    },
  ],
  [
    'changed SHA-256',
    (r) => {
      r.changes[1].sha256 = '0'.repeat(64);
    },
  ],
  [
    'changed blob ID',
    (r) => {
      r.changes[1].after = '0'.repeat(40);
    },
  ],
  [
    'historical mode drift',
    (r) => {
      r.tree = r.tree.replace('100644', '100755');
    },
  ],
  [
    'duplicate historical filename',
    (r) => {
      r.tree += r.tree;
    },
  ],
  [
    'missing historical name',
    (r) => {
      r.tree = r.tree.replace(/[^\0]+\tpair\.mjs\0/, '');
    },
  ],
  [
    'truncated tree',
    (r) => {
      r.tree = r.tree.slice(0, -1);
    },
  ],
  [
    'duplicate approval',
    (r) => {
      r.changes.push(r.changes[0]);
    },
  ],
  [
    'read failure',
    (r) => {
      r.read = () => {
        throw new Error('read');
      };
    },
  ],
];
for (const [label, mutate] of mutations) {
  test('rejects ' + label, () => {
    const input = sample();
    mutate(input);
    assert.throws(() => assertStudySuccessor(input));
  });
}
