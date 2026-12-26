// @vitest-environment node
/* global process */
import { strict as assert } from 'node:assert';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { assertReleaseSuccessor, assertStudySuccessor } from './support/shared-study-successor.mjs';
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

test('the Study CSS import keeps every prior approval except its five reviewed paths', () => {
  const prior = readFileSync(
    new URL('fixtures/shared-study-successor-20261217.json', import.meta.url),
  );
  const active = readFileSync(new URL('fixtures/shared-study-css-20261217.json', import.meta.url));
  assert.equal(digest(prior), '6b954b4c502b830825b095188dfc8bb12e05e6b22f5fd668f5f75c53cdc9f065');
  assert.equal(digest(active), 'd956d8671c7b9e61242dc2de7fc3d8d75e8213e7eff3b367be886c5cbcabaa21');
  const old = JSON.parse(prior);
  const next = JSON.parse(active);
  assert.equal(old.anchor, '7ab20f51ee1fa29f4f02da397b3ef39df187d5ee');
  assert.equal(next.anchor, old.anchor);
  assert.equal(old.sourceCommit, 'b77373845804d4cabd2c8567508083041e8c36ff');
  assert.equal(next.sourceCommit, 'e527b4695f1cc6ad7778429fdd44c352b5345352');
  assert.equal(
    old.closureSha256,
    '64b15032cc34f0ae987924cd5311866270630ca92d1ae9cc6125c96808e04c7d',
  );
  assert.equal(
    next.closureSha256,
    '62aa2a7716cf50833b7d8d3f7569d8763950007b42b93849305814f6e5cb22ad',
  );
  const byPath = new Map(old.changes.map((row) => [row.path, row]));
  const vendor = 'prototypes/corridor/vendor/shared-study-engine/';
  const css = vendor + 'client/app/app.css';
  const manifest = vendor + 'engine-manifest.json';
  assert.equal(byPath.size, 12);
  assert.equal(next.changes.length, 13);
  assert.deepEqual(
    next.changes.filter((row) => !byPath.has(row.path)).map((row) => row.path),
    [css],
  );
  const replaced = next.changes.filter((row) => byPath.get(row.path)?.after !== row.after);
  assert.deepEqual(
    replaced.map((row) => row.path),
    [
      'prototypes/corridor/contracts/learner-state/w4-engine-shape.json',
      css,
      manifest,
      'scripts/shared-study-pin.json',
      'scripts/shared-study-release.json',
    ],
  );
  for (const row of next.changes) {
    const before = byPath.get(row.path);
    if (before) assert.equal(before.before, row.before);
    if (!replaced.includes(row)) assert.deepEqual(row, before);
  }

  // The incomplete import has the new CSS and manifest but all three old metadata files.
  const mixed = next.changes.map((row) =>
    row.path === css || row.path === manifest ? row : byPath.get(row.path),
  );
  const raw = (rows) =>
    rows
      .map((row) => ':100644 100644 ' + row.before + ' ' + row.after + ' M\t' + row.path + '\n')
      .join('');
  const good = raw(next.changes);
  const bad = raw(mixed);
  const previous = raw(old.changes);
  assert.equal(digest(good), '04fe6fbbae2192a3a214ce390ca824a8ed5a425dced986ff73901d02782f9930');
  assert.equal(digest(bad), '6fee1bc3323b2538a4890b6e9dc88ee8f109ce14a440af14d511e66411911d97');
  assert.equal(
    digest(previous),
    'ee4334d2721cfcf2e900dcea509903715eb967a7ee2bbeaa6b745b7e84680467',
  );
  const tree = next.changes
    .map((row) => '100644 blob ' + row.before + '\t' + row.path + '\0')
    .join('');
  const check = (work, index) =>
    assertStudySuccessor({
      changes: next.changes,
      tree,
      work,
      index,
      others: '',
      read: () => assert.fail('unexpected byte read'),
    });
  for (const rejected of [bad, previous]) {
    assert.throws(() => check(rejected, rejected), /index differs/);
    assert.throws(() => check(good, rejected), /index differs/);
    assert.throws(() => check(rejected, good), /working tree differs/);
  }
});

test('PWA refresh replaces four import records and keeps every engine and host byte approved', () => {
  const prior = readFileSync(new URL('fixtures/shared-study-css-20261217.json', import.meta.url));
  const active = readFileSync(new URL('fixtures/shared-study-pwa-20261217.json', import.meta.url));
  assert.equal(digest(prior), 'd956d8671c7b9e61242dc2de7fc3d8d75e8213e7eff3b367be886c5cbcabaa21');
  assert.equal(digest(active), 'b3ba6d3fb08552c70ee9fbefdb8019c47c63dff07d16d468972a528116a1d40a');
  const css = JSON.parse(prior);
  const pwa = JSON.parse(active);
  assert.equal(pwa.anchor, '7ab20f51ee1fa29f4f02da397b3ef39df187d5ee');
  assert.equal(css.anchor, pwa.anchor);
  assert.equal(css.sourceCommit, 'e527b4695f1cc6ad7778429fdd44c352b5345352');
  assert.equal(pwa.sourceCommit, 'f0900f4d01eb2bba8528b6c6fc9f494000bdc05b');
  assert.equal(
    pwa.closureSha256,
    'bf2ee447d9a0cdca3efeb7dbfd6a149a23612497e54df491fd32fc48053a51d9',
  );
  assert.equal(css.changes.length, 13);
  assert.equal(pwa.changes.length, 13);
  const changed = [];
  for (const [index, row] of pwa.changes.entries()) {
    const prev = css.changes[index];
    assert.equal(row.path, prev.path);
    assert.equal(row.before, prev.before);
    if (row.after === prev.after) {
      assert.deepEqual(row, prev);
    } else {
      assert.notEqual(row.sha256, prev.sha256);
      changed.push(row.path);
    }
  }
  assert.deepEqual(changed, [
    'prototypes/corridor/contracts/learner-state/w4-engine-shape.json',
    'prototypes/corridor/vendor/shared-study-engine/engine-manifest.json',
    'scripts/shared-study-pin.json',
    'scripts/shared-study-release.json',
  ]);

  // Use the real guard for every stale subset, including all four old records together.
  const raw = (rows) =>
    rows
      .map((row) => ':100644 100644 ' + row.before + ' ' + row.after + ' M\t' + row.path + '\n')
      .join('');
  const good = raw(pwa.changes);
  assert.equal(digest(good), '0d3d6e68f4235f3ffd469f7675386218865d50607f124dcca4845d45b241b7ff');
  const tree = pwa.changes
    .map((row) => '100644 blob ' + row.before + '\t' + row.path + '\0')
    .join('');
  const check = (work, index) =>
    assertStudySuccessor({
      changes: pwa.changes,
      tree,
      work,
      index,
      others: '',
      read: () => assert.fail('unexpected byte read'),
    });
  const mixtures = new Set();
  for (let mask = 1; mask < 1 << changed.length; mask++) {
    const mixed = pwa.changes.map((row, index) => {
      const bit = changed.indexOf(row.path);
      return bit >= 0 && mask & (1 << bit) ? css.changes[index] : row;
    });
    const bad = raw(mixed);
    mixtures.add(bad);
    assert.throws(() => check(bad, bad), /index differs/);
    assert.throws(() => check(good, bad), /index differs/);
    assert.throws(() => check(bad, good), /working tree differs/);
  }
  assert.equal(mixtures.size, 15);
  assert.ok(mixtures.has(raw(css.changes)));
});

test('the joined voice and Mac sync import names every file it replaced, and no older file passes beside it', () => {
  const read = (name) => readFileSync(new URL('fixtures/' + name, import.meta.url));
  const active = read('shared-study-voice-20261217.json');
  assert.equal(digest(active), '61b9f9244ee7862a3f5b0d06b50110e0c35e3c9d67c4f549b40022186f99b32b');
  const pwa = JSON.parse(read('shared-study-pwa-20261217.json'));
  const voice = JSON.parse(active);
  assert.equal(voice.anchor, pwa.anchor);
  assert.equal(voice.sourceCommit, 'af40a35ef1cada33cf4726446173b4b74224faba');
  const prior = new Map(pwa.changes.map((row) => [row.path, row]));
  const changed = voice.changes.filter((row) => prior.get(row.path)?.after !== row.after);
  assert.deepEqual(
    changed.map((row) => row.path),
    [
      'prototypes/corridor/contracts/learner-state/w4-engine-shape.json',
      'prototypes/corridor/vendor/shared-study-engine/client/app/app.mjs',
      'prototypes/corridor/vendor/shared-study-engine/client/app/card-audio.mjs',
      'prototypes/corridor/vendor/shared-study-engine/client/app/prod-native-sync.mjs',
      'prototypes/corridor/vendor/shared-study-engine/client/audio/speak-join.mjs',
      'prototypes/corridor/vendor/shared-study-engine/client/audio/speech-player.mjs',
      'prototypes/corridor/vendor/shared-study-engine/client/audio/speech-queue.mjs',
      'prototypes/corridor/vendor/shared-study-engine/engine-manifest.json',
      'scripts/shared-study-pin.json',
      'scripts/shared-study-release.json',
    ],
  );
  const raw = (rows) =>
    rows
      .map((row) => ':100644 100644 ' + row.before + ' ' + row.after + ' M\t' + row.path + '\n')
      .join('');
  const good = raw(voice.changes);
  const tree = voice.changes
    .map((row) => '100644 blob ' + row.before + '\t' + row.path + '\0')
    .join('');
  const check = (work, index) =>
    assertStudySuccessor({
      changes: voice.changes,
      tree,
      work,
      index,
      others: '',
      read: () => assert.fail('unexpected byte read'),
    });
  // each replaced file put back to what it was before this import (or left out, when it was untouched)
  for (const row of changed) {
    const old = raw(
      voice.changes.flatMap((r) =>
        r.path !== row.path ? [r] : prior.has(r.path) ? [prior.get(r.path)] : [],
      ),
    );
    assert.throws(() => check(good, old), /index differs/);
    assert.throws(() => check(old, good), /working tree differs/);
  }
  assert.throws(() => check(raw(pwa.changes), raw(pwa.changes)), /index differs/);
});

test('the import of the joined builds names every file it replaced, and the voice import no longer passes', () => {
  const read = (name) => readFileSync(new URL('fixtures/' + name, import.meta.url));
  const active = read('shared-study-joined-20261217.json');
  assert.equal(digest(active), 'd30613aea98f2b58344e94b9d087822f0ab32338b66fd5bc0f4df80f08399872');
  const voice = JSON.parse(read('shared-study-voice-20261217.json'));
  const joined = JSON.parse(active);
  assert.equal(joined.anchor, voice.anchor);
  assert.equal(joined.sourceCommit, '6876017574450749182629cd84a77254e10fe418');
  const prior = new Map(voice.changes.map((row) => [row.path, row]));
  assert.deepEqual(
    joined.changes.map((row) => [row.path, row.before]),
    voice.changes.map((row) => [row.path, row.before]),
  );
  const changed = joined.changes.filter((row) => prior.get(row.path).after !== row.after);
  assert.deepEqual(
    changed.map((row) => row.path),
    [
      'prototypes/corridor/contracts/learner-state/w4-engine-shape.json',
      'prototypes/corridor/vendor/shared-study-engine/client/app/app.mjs',
      'prototypes/corridor/vendor/shared-study-engine/engine-manifest.json',
      'scripts/shared-study-pin.json',
      'scripts/shared-study-release.json',
    ],
  );
  const raw = (rows) =>
    rows
      .map((row) => ':100644 100644 ' + row.before + ' ' + row.after + ' M\t' + row.path + '\n')
      .join('');
  const good = raw(joined.changes);
  const tree = joined.changes
    .map((row) => '100644 blob ' + row.before + '\t' + row.path + '\0')
    .join('');
  const check = (work, index) =>
    assertStudySuccessor({
      changes: joined.changes,
      tree,
      work,
      index,
      others: '',
      read: () => assert.fail('unexpected byte read'),
    });
  for (const row of changed) {
    const old = raw(joined.changes.map((r) => (r.path === row.path ? prior.get(r.path) : r)));
    assert.throws(() => check(good, old), /index differs/);
    assert.throws(() => check(old, good), /working tree differs/);
  }
  assert.throws(() => check(raw(voice.changes), raw(voice.changes)), /index differs/);
});

test('the SRS Study Room import names every file it replaced or added, and the joined import no longer passes', () => {
  const read = (name) => readFileSync(new URL('fixtures/' + name, import.meta.url));
  const active = read('shared-study-room-20261219.json');
  assert.equal(digest(active), '581d526d544a9ef4f84e2cca146009b76be27d6febe88ad5b8bc494fa37d0269');
  const joined = JSON.parse(read('shared-study-joined-20261217.json'));
  const room = JSON.parse(active);
  assert.equal(room.anchor, joined.anchor);
  assert.equal(room.sourceCommit, '84d2ad08d27d042871bddc7f7ec67e689ce1be42');
  const prior = new Map(joined.changes.map((row) => [row.path, row]));
  // Every path the joined import replaced is still named, from the same historical bytes.
  for (const row of joined.changes)
    assert.equal(room.changes.find((r) => r.path === row.path)?.before, row.before, row.path);
  assert.deepEqual(
    room.changes.filter((row) => !prior.has(row.path)).map((row) => row.path),
    [
      'prototypes/corridor/data/shared-study-content.json',
      'prototypes/corridor/vendor/shared-study-engine/client/player/content-ready.mjs',
      'prototypes/corridor/vendor/shared-study-engine/client/player/passage-reading-evidence.mjs',
      'prototypes/corridor/vendor/shared-study-engine/client/player/passage-reading-rules.mjs',
      'prototypes/corridor/vendor/shared-study-engine/client/player/vocabulary.mjs',
    ],
  );
  const changed = room.changes.filter(
    (row) => prior.has(row.path) && prior.get(row.path).after !== row.after,
  );
  assert.deepEqual(
    changed.map((row) => row.path),
    [
      'prototypes/corridor/contracts/learner-state/w4-engine-shape.json',
      'prototypes/corridor/shared-study-pairing.mjs',
      'prototypes/corridor/vendor/shared-study-engine/client/app/app.mjs',
      'prototypes/corridor/vendor/shared-study-engine/client/audio/speak-join.mjs',
      'prototypes/corridor/vendor/shared-study-engine/engine-manifest.json',
      'scripts/shared-study-pin.json',
      'scripts/shared-study-release.json',
    ],
  );
  const raw = (rows) =>
    rows
      .map((row) => ':100644 100644 ' + row.before + ' ' + row.after + ' M\t' + row.path + '\n')
      .join('');
  const good = raw(room.changes);
  const tree = room.changes
    .map((row) => '100644 blob ' + row.before + '\t' + row.path + '\0')
    .join('');
  const check = (work, index) =>
    assertStudySuccessor({
      changes: room.changes,
      tree,
      work,
      index,
      others: '',
      read: () => assert.fail('unexpected byte read'),
    });
  for (const row of changed) {
    const old = raw(room.changes.map((r) => (r.path === row.path ? prior.get(r.path) : r)));
    assert.throws(() => check(good, old), /index differs/);
    assert.throws(() => check(old, good), /working tree differs/);
  }
  assert.throws(() => check(raw(joined.changes), raw(joined.changes)), /index differs/);
});

test('the speaker-only import names every file it replaced and the one it removed, and the Study Room import no longer passes', () => {
  const read = (name) => readFileSync(new URL('fixtures/' + name, import.meta.url));
  const active = read('shared-study-speaker-only-20261223.json');
  assert.equal(digest(active), '45e0c7b0f8eb8210123f8a60b3d0655bb569506d131daaf8435fbb1496c3e527');
  const room = JSON.parse(read('shared-study-room-20261219.json'));
  const speaker = JSON.parse(active);
  assert.equal(speaker.anchor, room.anchor);
  assert.equal(speaker.sourceCommit, '16d01c81bb7193116da308b137a21d954ec2ad5d');
  for (const row of room.changes)
    assert.equal(speaker.changes.find((r) => r.path === row.path)?.before, row.before, row.path);
  const engine = 'prototypes/corridor/vendor/shared-study-engine/client/';
  const removed = speaker.changes.filter((row) => row.after === null);
  assert.deepEqual(
    removed.map((row) => row.path),
    [engine + 'app/ear.mjs'],
  );
  const ZERO = '0'.repeat(40);
  const raw = (rows) =>
    rows
      .map((row) =>
        row.after === null
          ? ':100644 000000 ' + row.before + ' ' + ZERO + ' D\t' + row.path + '\n'
          : ':100644 100644 ' + row.before + ' ' + row.after + ' M\t' + row.path + '\n',
      )
      .join('');
  const good = raw(speaker.changes);
  const tree = speaker.changes
    .map((row) => '100644 blob ' + row.before + '\t' + row.path + '\0')
    .join('');
  const check = (work, index, changes = speaker.changes) =>
    assertStudySuccessor({
      changes,
      tree,
      work,
      index,
      others: '',
      read: () => assert.fail('unexpected byte read'),
    });
  // Everything the diffs can prove is proved before a byte is read, and the removed file is never read.
  assert.throws(() => check(good, good), /unexpected byte read/);
  // The removed file may not come back, in either tree, as itself or as other bytes.
  const kept = raw(speaker.changes.filter((row) => row.after !== null));
  assert.throws(() => check(good, kept), /index differs/);
  assert.throws(() => check(kept, good), /working tree differs/);
  const rewritten = raw(
    speaker.changes.map((row) => (row.after === null ? { ...row, after: 'a'.repeat(40) } : row)),
  );
  assert.throws(() => check(rewritten, good), /working tree differs/);
  // A removal carries no digest, and a kept file always does.
  const half = (patch) =>
    speaker.changes.map((row) => (row.after === null ? { ...row, ...patch } : row));
  assert.throws(() => check(good, good, half({ sha256: 'b'.repeat(64) })), /malformed after ID/);
  assert.throws(() => check(good, good, half({ after: undefined })), /malformed after ID/);
  assert.throws(() => check(raw(room.changes), raw(room.changes)), /index differs/);
});

test('the mended study cards change the content and its pin alone, and the speaker-only import no longer passes', () => {
  const read = (name) => readFileSync(new URL('fixtures/' + name, import.meta.url));
  const active = read('shared-study-card-corrections-20261225.json');
  assert.equal(digest(active), 'c343445bab6f6083c95c64f822a7dd4b64d12eac1b98a78c1864d3f15026d033');
  const speaker = JSON.parse(read('shared-study-speaker-only-20261223.json'));
  const mended = JSON.parse(active);
  for (const field of ['anchor', 'sourceCommit', 'closureSha256'])
    assert.equal(mended[field], speaker[field], field);
  assert.deepEqual(
    mended.changes.map((row) => [row.path, row.before]),
    speaker.changes.map((row) => [row.path, row.before]),
  );
  const changed = mended.changes.filter((row, i) => row.after !== speaker.changes[i].after);
  assert.deepEqual(
    changed.map((row) => row.path),
    ['prototypes/corridor/data/shared-study-content.json', 'scripts/shared-study-pin.json'],
  );
  const ZERO = '0'.repeat(40);
  const raw = (rows) =>
    rows
      .map((row) =>
        row.after === null
          ? ':100644 000000 ' + row.before + ' ' + ZERO + ' D\t' + row.path + '\n'
          : ':100644 100644 ' + row.before + ' ' + row.after + ' M\t' + row.path + '\n',
      )
      .join('');
  const tree = mended.changes
    .map((row) => '100644 blob ' + row.before + '\t' + row.path + '\0')
    .join('');
  const check = (work, index) =>
    assertStudySuccessor({
      changes: mended.changes,
      tree,
      work,
      index,
      others: '',
      read: () => assert.fail('unexpected byte read'),
    });
  assert.throws(() => check(raw(mended.changes), raw(mended.changes)), /unexpected byte read/);
  assert.throws(() => check(raw(speaker.changes), raw(speaker.changes)), /index differs/);
});

const candidate = {
  schemaVersion: 1,
  product: 'KAIRO',
  version: '1.3.0-rc.5',
  channel: 'rc',
  releasedOn: '2026-11-25',
  learnerDataEpoch: 1,
  migration: 'none',
  rollbackCompatible: true,
  notes: 'releases/1.3.0-rc.5.md',
};
const major = {
  ...candidate,
  version: '2.0.0',
  channel: 'stable',
  releasedOn: '2026-12-27',
  learnerDataEpoch: 2,
  migration: 'docs/migrations/journey-lifecycle-2-0-0.md',
  rollbackCompatible: false,
  notes: 'releases/2.0.0.md',
};
const written = (value, space = 2) => bytes(JSON.stringify(value, null, space) + '\n');
const released = (now, { index = now, before = written(candidate) } = {}) =>
  assertReleaseSuccessor({ before, index, work: now });

test('the release number may stand as it was or be raised by a whole release', () => {
  assert.equal(released(written(candidate)), 'unchanged');
  assert.equal(released(written(major)), 'released');
});
for (const [name, now, reason] of [
  [
    'another epoch under the same number',
    { ...candidate, learnerDataEpoch: 2 },
    /increasing release version/,
  ],
  [
    'a lower number',
    { ...candidate, version: '1.3.0-rc.4', notes: 'releases/1.3.0-rc.4.md' },
    /increasing/,
  ],
  ['a new epoch without a migration paper', { ...major, migration: 'none' }, /migration/],
  [
    'no way back without a major number',
    { ...major, version: '1.3.0', notes: 'releases/1.3.0.md' },
    /major release/,
  ],
  ['a field of its own', { ...major, engine: 'other' }, /release fields/],
]) {
  test('refuses in release.json: ' + name, () =>
    assert.throws(() => released(written(now)), reason),
  );
}
test('refuses release.json when only its writing changed, or Git and the disk disagree', () => {
  assert.throws(() => released(written(candidate, 4)), /increasing release version/);
  assert.throws(
    () => released(written(major), { index: written(candidate) }),
    /differs between Git/,
  );
  assert.throws(
    () => assertReleaseSuccessor({ before: written(candidate), index: '{}', work: '{}' }),
    /raw bytes/,
  );
});
