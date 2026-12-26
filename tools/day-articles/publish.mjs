/**
 * Lays a finished day into the folder a host reads (services/day-articles/node.mjs). day.json comes last, so a day that is
 * still being laid, or broke off, is no day at all; one that stands already is only replaced when that is asked for.
 */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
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
  const root = join(to, day);
  const sheet = join(root, DAY_FILE);
  if (existsSync(sheet) && !again) throw new Error(`${day} stands already; --again replaces it`);
  const old = existsSync(sheet) ? `${sheet}.${Date.now()}.old` : null;
  if (old) renameSync(sheet, old);
  const digests = {};
  for (const [path, from] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    copyFileSync(from, join(root, path));
    digests[path] = sha256(readFileSync(from));
  }
  writeFileSync(
    `${sheet}.part`,
    JSON.stringify({
      schemaVersion: 1,
      kind: DAY_KIND,
      day,
      articles,
      words,
      ways,
      files: digests,
    }),
  );
  renameSync(`${sheet}.part`, sheet);
  return readDay(to, day);
}
