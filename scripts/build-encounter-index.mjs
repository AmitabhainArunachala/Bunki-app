// Builds the encounter sidecar: which published originals share a lemma, as hashes and positions.
// It holds routing hints only, never text. Validation, stamping and hashing live in the browser
// module that reads the sidecar, so the two sides cannot drift apart.
import { existsSync, realpathSync } from 'node:fs';
import { constants, lstat, open, realpath, rename, rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import {
  copyOriginal,
  hashLemma,
  hasSameMetadata,
  isAdmitted,
  isObject,
  stampOriginal,
} from '../prototypes/corridor/modules/encounter-library.mjs';
import { articleOccurrences } from '../prototypes/corridor/modules/second-encounter.mjs';

// The ids an active policy withholds. A policy that cannot be read exactly stops the build,
// because guessing could publish something that was meant to be hidden.
function hiddenIds(visibility) {
  if (visibility === undefined) return new Set();
  if (!isObject(visibility) || typeof visibility.active !== 'boolean') {
    throw new Error('libraryVisibility.active must be a boolean');
  }
  if (!visibility.active) return new Set();
  const { hideIds } = visibility;
  const isNonblank = (id) => typeof id === 'string' && id.trim() !== '';
  if (!Array.isArray(hideIds) || ![...hideIds].every(isNonblank)) {
    throw new Error('An active libraryVisibility needs hideIds made of nonblank strings');
  }
  const hidden = new Set(hideIds);
  if (hidden.size !== hideIds.length) throw new Error('libraryVisibility.hideIds has duplicates');
  return hidden;
}

// Eligible rows by id, decided entirely from the catalog before any article is read.
function eligibleRows(catalog) {
  if (!Array.isArray(catalog?.articles) || ![...catalog.articles].every(isObject)) {
    throw new Error('The catalog needs an articles array of objects');
  }
  const hidden = hiddenIds(catalog.libraryVisibility);
  const rows = new Map();
  for (const row of catalog.articles) {
    if (!isAdmitted(row) || hidden.has(row.id)) continue;
    if (rows.has(row.id)) throw new Error(`Duplicate eligible id: ${row.id}`);
    rows.set(row.id, row);
  }
  return rows;
}

/**
 * The sidecar { v, p: [[id, stamp]], r: { hash: [positions in p] } } for a catalog's originals.
 * `readArticle(id)` returns the parsed article. One bad article fails the whole build.
 */
export async function buildEncounterIndex(catalog, readArticle) {
  const rows = eligibleRows(catalog);
  const passages = [];
  const routes = new Map();
  // The default sort compares UTF-16 code units, which no locale can change.
  for (const id of [...rows.keys()].sort()) {
    const original = copyOriginal(await readArticle(id));
    if (original === null || !hasSameMetadata(rows.get(id), original)) {
      throw new Error(`${id} is missing, malformed or disagrees with its catalog row`);
    }
    const position = passages.length;
    passages.push([id, await stampOriginal(original)]);
    const hashes = new Set(articleOccurrences(original).map(({ word }) => hashLemma(word)));
    for (const hash of hashes) {
      if (!routes.has(hash)) routes.set(hash, []);
      routes.get(hash).push(position);
    }
  }
  // A lemma found in only one passage leads nowhere else.
  const shared = [...routes].filter(([, positions]) => positions.length > 1);
  return { v: 1, p: passages, r: Object.fromEntries(shared) };
}

// Parses one regular file and records its identity in `inputs`. O_NOFOLLOW refuses a symlink in
// the open itself, leaving no gap after a check; O_NONBLOCK stops a named pipe from hanging it.
async function readJson(path, inputs) {
  const flags = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;
  const file = await open(path, flags);
  try {
    const info = await file.stat({ bigint: true });
    if (!info.isFile()) throw new Error(`${path} is not a regular file`);
    inputs.push(info);
    return JSON.parse(await file.readFile('utf8'));
  } finally {
    await file.close();
  }
}

async function lstatIfPresent(path) {
  try {
    return await lstat(path, { bigint: true });
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

// Comparing device and inode also catches hard links, linked folders and case-insensitive names.
// Files the catalog lists but this run did not read are protected by name.
async function assertSafeOutput(output, inputs, catalog) {
  const name = basename(output).toLowerCase();
  const isListed = catalog.articles.some(
    ({ file }) => typeof file === 'string' && file.toLowerCase() === name,
  );
  if (isListed) throw new Error(`${output} has the name of a catalog article`);
  const existing = await lstatIfPresent(output);
  if (existing === null) return;
  if (!existing.isFile()) throw new Error(`${output} exists and is not a regular file`);
  if (inputs.some(({ dev, ino }) => dev === existing.dev && ino === existing.ino)) {
    throw new Error(`${output} is one of the source files`);
  }
}

// Renaming a finished file into place means a failure never leaves a partial sidecar behind.
async function writeOutput(output, text) {
  const temporary = `${output}.${process.pid}.tmp`;
  // 'wx' refuses an existing path, so the cleanup below only ever removes our own file.
  const file = await open(temporary, 'wx');
  try {
    try {
      await file.writeFile(text);
    } finally {
      await file.close();
    }
    await rename(temporary, output);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

async function main(args) {
  if (args.length !== 2 || args.includes('')) {
    throw new Error('Usage: node scripts/build-encounter-index.mjs <articles-dir> <output-path>');
  }
  const [articlesDir, output] = args;
  const root = await realpath(articlesDir);
  const inputs = [];
  const catalog = await readJson(join(root, 'index.json'), inputs);
  // Only admitted ids reach this callback, and their pattern has no path separators or dots.
  const index = await buildEncounterIndex(catalog, (id) =>
    readJson(join(root, `${id}.json`), inputs),
  );
  await assertSafeOutput(output, inputs, catalog);
  await writeOutput(output, JSON.stringify(index));
}

// Importing this file must do nothing, so the CLI runs only when it is the program itself.
const program = process.argv[1];
if (program && existsSync(program) && realpathSync(program) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
