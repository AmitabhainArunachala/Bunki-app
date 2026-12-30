// Which unit test files the local loop runs, one name on each line.
//   node pick-units.mjs <checkout> plain     no browser, and at most 20 seconds by the repository's own table (about 320 files,
//                                            six minutes of file time): they hold most of the pinned lists and counts
//   node pick-units.mjs <checkout> browser   opens a browser, and at most 60 seconds
//   node pick-units.mjs <checkout> heavy     the rest, left to GitHub
//   node pick-units.mjs <checkout> touching [<base>]   of those that open a browser, heavy ones up to four minutes included: the files
//                                            that name something the change touches (a file, an id, a class, a function).
//                                            The base is origin/next. With --why it says what each file was chosen for.
// A file without a measured time counts as short. The pinned rows (tools/kanji-rungs-*) run in a step of their own.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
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
/** What a change touches, as a test would name it: its files, and the ids, classes, marks and functions in its changed lines. */
const touched = (base) => {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const app = ['prototypes', 'packages', 'apps', 'scripts/prototype', ':!scripts/prototype/kanji-checks', ':!*.test.mjs'];
  const files = git('diff', '--name-only', `${base}...HEAD`, '--', ...app).split('\n').filter(Boolean).map((path) => basename(path));
  const lines = git('diff', '-U0', `${base}...HEAD`, '--', ...app).split('\n').filter((line) => /^[+-](?![+-])/u.test(line));
  const words = lines.flatMap((line) => [
    ...line.matchAll(/(?:^|[^\w-])[#.]([a-z][\w]*(?:-[\w]+)+)/gu), // #nav-wall, .today-line
    ...line.matchAll(/['"`]([a-z][a-z0-9]*(?:-[a-z0-9]+)+)['"`]/gu), // 'today-detail'
    ...line.matchAll(/\b(data-[a-z-]+)/gu),
    ...line.matchAll(/\bfunction (\w{6,})/gu),
  ]).map(([, word]) => word);
  // these stand on every screen and say nothing about a change
  const everywhere = /^(?:aria-|data-(?:act|el|view|room|ja|en|id)$|ui-bi$|l-(?:ja|en)$|(?:has-)?primary-tabs$|is-hidden$|first-screen$)/u;
  return { files: files.filter((file) => file !== 'corridor.js'), words: [...new Set(words)].filter((word) => !everywhere.test(word)) };
};
if (which === 'touching') {
  const base = process.argv[4]?.startsWith('--') ? 'origin/next' : process.argv[4] || 'origin/next';
  const { files, words } = touched(base);
  const pages = [...new Set(names)].filter((name) => existsSync(join(root, name)) && !/kanji-rungs-/u.test(name) && opens(name) && (seconds[name] ?? 2) <= 240);
  const texts = new Map(pages.map((name) => [name, read(name)]));
  // a word that stands in very many tests chooses nothing
  const telling = words.filter((word) => [...texts.values()].filter((text) => text.includes(word)).length <= 12);
  let sum = 0;
  for (const [name, text] of [...texts].sort()) {
    const why = [...files, ...telling].filter((word) => text.includes(word));
    if (!why.length) continue;
    sum += seconds[name] ?? 2;
    console.log(process.argv.includes('--why') ? `${name}  ${seconds[name] ?? '?'} s  ${why.slice(0, 8).join(' ')}` : name);
  }
  if (process.argv.includes('--why')) console.log(`about ${Math.round(sum)} s by the table`);
  process.exit(0);
}
for (const name of [...new Set(names)].sort()) {
  if (!existsSync(join(root, name)) || /kanji-rungs-/u.test(name)) continue;
  const browser = opens(name);
  const short = (seconds[name] ?? 2) <= (browser ? 60 : 20);
  if (which === (short ? (browser ? 'browser' : 'plain') : 'heavy')) console.log(name);
}
