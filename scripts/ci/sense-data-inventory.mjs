#!/usr/bin/env node
/** The data the Sense gate stands on, written from the disk: every file the app is served under data/articles/ and
 * data/share_alike/dict-v2/, by its hash (sense-data-inventory.json). The gate's admission compares a run's own
 * files with it, so a change of that data shows as a change of that file, in the same commit.
 *
 *   node scripts/ci/sense-data-inventory.mjs           says what is behind the disk (exit 1), changes nothing
 *   node scripts/ci/sense-data-inventory.mjs --write   renews the inventory, and the sidecar's hash where the
 *                                                      English-rung expectations pin it
 *
 * Nobody edits the list by hand: scripts/ci/vh-voice-report-contracts.test.mjs fails while it is behind. */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const CORRIDOR = join(REPO, 'prototypes/corridor');
const INVENTORY = fileURLToPath(new URL('./sense-data-inventory.json', import.meta.url));
// the same two folders the gate's admission reads out of a run's files (vh-voice-report-contracts.mjs)
const FOLDERS = ['data/articles', 'data/share_alike/dict-v2'];
const SIDECAR = 'prototypes/corridor/data/articles/senses.json';
const RUNG = 'prototypes/corridor/tools/reader-english-rung-expectations.json';
const ABOUT =
  'Written by scripts/ci/sense-data-inventory.mjs --write from the files on disk; never edited by hand. ' +
  'sha256 is the digest the Sense gate compares a run with: of the list of [path, hash], sorted by path.';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const byPath = ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0);

/** [path, hash] of every file under the two folders, sorted the way the gate's admission sorts them. */
export function senseDataOnDisk(corridor = CORRIDOR) {
  const walk = (folder) =>
    readdirSync(join(corridor, folder), { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(`${folder}/${entry.name}`) : [`${folder}/${entry.name}`],
    );
  return FOLDERS.flatMap(walk)
    .map((path) => [path, sha256(readFileSync(join(corridor, path)))])
    .sort(byPath);
}

/** The digest the gate's admission forms over a run's files. */
export const senseDataDigest = (files) => sha256(JSON.stringify(files));

/** The inventory as it is written down: { sha256, files: [[path, hash], …] }. */
export function senseDataInventory(file = INVENTORY) {
  const written = JSON.parse(readFileSync(file, 'utf8'));
  return { sha256: written.sha256, files: Object.entries(written.files) };
}

/** What the written inventory says otherwise than the disk: one line for each file. */
export function senseDataDifference(written, disk = senseDataOnDisk()) {
  const was = new Map(written.files);
  const now = new Map(disk);
  return [
    ...disk.filter(([path]) => !was.has(path)).map(([path]) => `not listed: ${path}`),
    ...disk
      .filter(([path, hash]) => was.has(path) && was.get(path) !== hash)
      .map(([path]) => `changed: ${path}`),
    ...written.files.filter(([path]) => !now.has(path)).map(([path]) => `gone: ${path}`),
    ...(written.sha256 === senseDataDigest(disk) ? [] : ['the digest is behind']),
  ];
}

/** The expectations of the English rung pin the sidecar's hash beside the fact they stand on (no row of the sidecar
 * for their occurrence). The fact is the test's to hold; the hash follows the file. */
function rungPins(repo = REPO) {
  const text = readFileSync(join(repo, RUNG), 'utf8');
  const pinned = new Set(
    JSON.parse(text)
      .entries.map((entry) => entry.senseRecord)
      .filter((record) => record?.path === SIDECAR)
      .map((record) => record.sha256),
  );
  const now = sha256(readFileSync(join(repo, SIDECAR)));
  pinned.delete(now);
  return { text, behind: [...pinned], now };
}

function main(args) {
  const disk = senseDataOnDisk();
  const rung = rungPins();
  if (!args.includes('--write')) {
    const lines = senseDataDifference(senseDataInventory(), disk);
    if (rung.behind.length) lines.push(`the sidecar's hash is behind in ${RUNG}`);
    for (const line of lines.slice(0, 40)) console.log(line);
    if (lines.length > 40) console.log(`… and ${lines.length - 40} more`);
    console.log(
      lines.length
        ? 'Behind the disk. Renew with: node scripts/ci/sense-data-inventory.mjs --write'
        : `${disk.length} files, as on disk.`,
    );
    return lines.length ? 1 : 0;
  }
  const digest = senseDataDigest(disk);
  writeFileSync(
    INVENTORY,
    `${JSON.stringify({ about: ABOUT, sha256: digest, files: Object.fromEntries(disk) }, null, 2)}\n`,
  );
  if (rung.behind.length) {
    let text = rung.text;
    for (const old of rung.behind) text = text.replaceAll(old, rung.now);
    writeFileSync(join(REPO, RUNG), text);
  }
  console.log(`${disk.length} files written down, digest ${digest}.`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
