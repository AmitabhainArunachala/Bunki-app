/**
 * Lays a finished day into the folder a host reads (services/day-articles/node.mjs). The day is laid and read back beside
 * its place first, under a name no host takes for a day; only a whole one moves in. One that stands already is replaced
 * when that is asked for, and is kept beside it: until the new one is whole, nothing of the old one is touched.
 */
import {
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

import { DAY_FILE, DAY_KIND, readDay, sha256 } from '../../services/day-articles/node.mjs';

/** `files`: { path in the day: where it lies now }. Returns the day as the host will read it. */
export async function publishDay({
  to,
  day,
  articles,
  words = [],
  ways = [],
  files,
  again = false,
}) {
  const place = join(to, day);
  if (existsSync(join(place, DAY_FILE)) && !again)
    throw new Error(`${day} stands already; --again replaces it`);
  const beside = mkdtempSync(join(to, `.${day}-`));
  try {
    const digests = {};
    for (const [path, from] of Object.entries(files)) {
      const at = join(beside, day, path);
      mkdirSync(dirname(at), { recursive: true });
      copyFileSync(from, at, constants.COPYFILE_FICLONE);
      digests[path] = sha256(readFileSync(from));
    }
    const sheet = { schemaVersion: 1, kind: DAY_KIND, day, articles, words, ways, files: digests };
    writeFileSync(join(beside, day, DAY_FILE), JSON.stringify(sheet));
    await readDay(beside, day);
    const old = existsSync(place) ? join(to, `.${day}.${Date.now()}.old`) : null;
    if (old) renameSync(place, old);
    try {
      renameSync(join(beside, day), place);
    } catch (error) {
      if (old) renameSync(old, place);
      throw error;
    }
  } finally {
    rmSync(beside, { recursive: true, force: true });
  }
  return readDay(to, day);
}
