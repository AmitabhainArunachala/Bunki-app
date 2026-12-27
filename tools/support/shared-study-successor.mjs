import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';

import { assertTransition } from '../../scripts/release/version.mjs';

const GIT_ID = /^[0-9a-f]{40}$/;
const SHA256 = /^[0-9a-f]{64}$/;

const reject = (message) => {
  throw new Error(message);
};

function parseTree(tree) {
  if (typeof tree !== 'string' || tree.length === 0 || tree[tree.length - 1] !== '\0') {
    reject('tree must be nonempty NUL-terminated ls-tree output');
  }

  const historical = new Map();
  let start = 0;
  while (start < tree.length) {
    const end = tree.indexOf('\0', start);
    const entry = tree.slice(start, end);
    if (entry === '') reject('tree contains an empty entry');

    const tab = entry.indexOf('\t');
    if (tab < 0) reject('malformed tree entry');
    const header = entry.slice(0, tab);
    const path = entry.slice(tab + 1);
    const prefix = '100644 blob ';
    if (!header.startsWith(prefix)) reject('tree entry is not a regular 100644 blob');

    const id = header.slice(prefix.length);
    if (!GIT_ID.test(id) || path === '') reject('malformed tree entry');
    if (historical.has(path)) reject('duplicate historical path');

    historical.set(path, id);
    start = end + 1;
  }
  return historical;
}

function validateChanges(changes, historical) {
  if (!Array.isArray(changes)) reject('changes must be an array');

  const approved = new Map();
  const ordered = [];
  for (const change of changes) {
    if (change === null || typeof change !== 'object' || Array.isArray(change)) {
      reject('malformed change');
    }
    const { path, before, after, sha256 } = change;
    if (typeof path !== 'string' || path === '') reject('malformed change path');
    if (typeof before !== 'string' || !GIT_ID.test(before)) reject('malformed before ID');
    // A removed file is named like any other change, with no successor bytes.
    if (after === null ? sha256 !== null : typeof after !== 'string' || !GIT_ID.test(after))
      reject('malformed after ID');
    if (after !== null && (typeof sha256 !== 'string' || !SHA256.test(sha256)))
      reject('malformed SHA-256');
    if (before === after) reject('successor ID must differ from original ID');
    if (approved.has(path)) reject('duplicate approved path');
    if (!historical.has(path) || historical.get(path) !== before) {
      reject('approved predecessor does not match the historical tree');
    }

    const row = { path, before, after, sha256 };
    approved.set(path, row);
    ordered.push(row);
  }
  return { approved, ordered };
}

export function assertStudySuccessor({ changes, tree, work, index, others, read }) {
  const historical = parseTree(tree);
  const { approved, ordered } = validateChanges(changes, historical);

  const expected = ordered
    .map(({ path, before, after }) =>
      after === null
        ? `:100644 000000 ${before} ${'0'.repeat(40)} D\t${path}\n`
        : `:100644 100644 ${before} ${after} M\t${path}\n`,
    )
    .join('');
  if (typeof index !== 'string' || index !== expected)
    reject('index differs from the approved change');
  if (typeof work !== 'string' || work !== expected)
    reject('working tree differs from the approved change');
  if (others !== '') reject('untracked paths are not allowed');
  if (typeof read !== 'function') reject('read must be a function');

  for (const [path, historicalId] of historical) {
    // Both diffs above already proved an approved removal; there are no bytes to read.
    if (approved.get(path)?.after === null) continue;
    const bytes = read(path);
    if (!(bytes instanceof Uint8Array)) reject('read must return raw bytes');

    const blob = createHash('sha1')
      .update('blob ' + bytes.byteLength + '\0')
      .update(bytes)
      .digest('hex');
    const change = approved.get(path);
    if (change) {
      if (blob !== change.after) reject('working blob ID differs from the approved successor');
      if (createHash('sha256').update(bytes).digest('hex') !== change.sha256) {
        reject('working bytes differ from the approved SHA-256');
      }
    } else if (blob !== historicalId) {
      reject('unchanged file differs from the historical blob');
    }
  }

  return true;
}

/** The product's release number is no part of the study engine: a release has to raise it. It is either exactly as it was
 * at the approval, or a whole release that the release rules themselves accept as the next one. An edit without a new
 * number, a lower number and a file that differs between Git and the disk all fail. */
export function assertReleaseSuccessor({ before, index, work }) {
  for (const bytes of [before, index, work])
    if (!(bytes instanceof Uint8Array)) reject('release.json must be given as raw bytes');
  if (Buffer.compare(index, work)) reject('release.json differs between Git and the working tree');
  if (!Buffer.compare(work, before)) return 'unchanged';
  const [previous, next] = [before, work].map((bytes) =>
    JSON.parse(Buffer.from(bytes).toString('utf8')),
  );
  assertTransition(previous, next);
  return 'released';
}
