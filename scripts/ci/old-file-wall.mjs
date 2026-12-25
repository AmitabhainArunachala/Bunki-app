// The wall around the old main file: a change may shorten prototypes/corridor/corridor.js, never
// lengthen it. The file is compared with the version the change started from (the merge base with
// the target branch), so no number is stored and two changes cannot trip over each other. Bytes
// count as well as lines, so longer lines are no way round it.
//
//   node scripts/ci/old-file-wall.mjs [target branch, origin/next by default]
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

export const OLD_FILE = 'prototypes/corridor/corridor.js';

export function measure(text) {
  const lines = text === '' ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
  return { lines, bytes: Buffer.byteLength(text, 'utf8') };
}

/** What the change did to the old file, and whether the wall holds. */
export function compare(before, after) {
  const from = measure(before);
  const to = measure(after);
  const lines = to.lines - from.lines;
  const bytes = to.bytes - from.bytes;
  return { from, to, lines, bytes, holds: lines <= 0 && bytes <= 0 };
}

export function say({ from, to, lines, bytes, holds }) {
  const signed = (n) => (n > 0 ? `+${n}` : String(n));
  const sizes = `${from.lines} to ${to.lines} lines (${signed(lines)}), ${signed(bytes)} bytes`;
  if (holds) return `The old main file may only get shorter: ${sizes}. The wall holds.`;
  return [
    `The old main file may only get shorter, and this change makes it longer: ${sizes}.`,
    'Put the new code in a module of its own (prototypes/corridor/modules/ or packages/) and move',
    'enough old code out in the same change to make room for the line that calls it.',
  ].join('\n');
}

const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

export function check(target = 'origin/next') {
  const base = git('merge-base', 'HEAD', target).trim();
  return compare(git('show', `${base}:${OLD_FILE}`), readFileSync(OLD_FILE, 'utf8'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = check(process.argv[2]);
  if (result.holds) console.log(say(result));
  else {
    console.log(`::error title=The old main file grew::${say(result).replaceAll('\n', '%0A')}`);
    process.exitCode = 1;
  }
}
