// Which unit test files the local loop runs, one name on each line.
//   node pick-units.mjs <checkout> plain     no browser, and at most 20 seconds by the repository's own table (about 320 files,
//                                            six minutes of file time): they hold most of the pinned lists and counts
//   node pick-units.mjs <checkout> browser   opens a browser, and at most 60 seconds
//   node pick-units.mjs <checkout> heavy     the rest, left to GitHub
// A file without a measured time counts as short. The pinned rows (tools/kanji-rungs-*) run in a step of their own.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import process from 'node:process';

const [root, which] = [resolve(process.argv[2]), process.argv[3]];
const read = (path) => readFileSync(join(root, path), 'utf8');
const { seconds } = JSON.parse(read('scripts/prototype/core-test-times.json'));
const names = read('scripts/ci/framework-rosters.json').match(/[\w/.-]+\.test\.m?[jt]sx?/gu);
/** Whether a file, or a helper that it imports from the tools beside it, starts a browser. */
const opens = (name, seen = new Set()) => {
  if (seen.has(name) || !existsSync(join(root, name))) return false;
  seen.add(name);
  const text = read(name);
  if (/playwright|chromium\.launch|webkit\.launch|startRoom|openBrowser/u.test(text)) return true;
  return [...text.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+\.mjs)['"]/gu)]
    .map(([, to]) => relative(root, resolve(join(root, dirname(name)), to)))
    .filter((to) => /(?:^|\/)(?:tools|scripts|tests?)\//u.test(to))
    .some((to) => opens(to, seen));
};
for (const name of [...new Set(names)].sort()) {
  if (!existsSync(join(root, name)) || /kanji-rungs-/u.test(name)) continue;
  const browser = opens(name);
  const short = (seconds[name] ?? 2) <= (browser ? 60 : 20);
  if (which === (short ? (browser ? 'browser' : 'plain') : 'heavy')) console.log(name);
}
