#!/usr/bin/env node
// One command makes the whole app: the new street, this repository's site and the folder that joins them with the sky.
//
//   node scripts/whole.mjs --sky <private sky folder> --out <new folder> [--street <folder>] [--entries <folder>] [--journal <folder>] [--app <folder>]
//
// --sky     the private sky's folder: owners/, recordings/ (map.json and the clips) and voice-route.json
// --street  the new street's source, with its build-app.mjs and its installed packages (left out: street/ in the sky)
// --entries the finished word entries, see scripts/build-whole.mjs (left out: every word opens its page as before)
// --journal the journal's page made by scripts/build-journal.mjs (left out: the app shows no way to it)
// --app     a checkout of this repository, installed (left out: the one this script stands in)
// --out     where scripts/build-corridor-site.mjs may write: under ~/.dharma, or in bunki-builds on another disk
//
// Every part is built from a commit: changes that are not committed are refused (in what the build takes: the whole app,
// the sky's owners/, the street's folder), and so is a commit that moves while the build runs. The recordings and the
// voice route are in no repository; the result says how many there are and carries the hash of their map. What the
// builders say goes into one log beside the result (<out>.log).
// The last line, alone on standard output, names the three commits, the files and the root hash. scripts/whole-check.mjs
// says whether the result is good.
import { execFileSync, spawn } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = resolve(fileURLToPath(import.meta.url), '../..');
const PACKAGES = ['vite', 'postcss', 'three'];
/** What the build takes from each folder, and what therefore has to be committed there. Beside it may lie anything. */
const TAKEN = { app: '.', sky: 'owners', street: '.' };
// a repository named by the caller's surroundings (a git hook sets these) is not the one that is asked about
const ENV = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !/^GIT_/u.test(name)),
);

class Refusal extends Error {}
const refuse = (why) => {
  throw new Refusal(why);
};

/** The commit a folder stands at. Refused when anything that the build takes from it is not committed. */
function commitOf(name, folder) {
  const git = (...args) =>
    execFileSync('git', ['-C', folder, ...args], {
      encoding: 'utf8',
      env: ENV,
      stdio: 'pipe',
    }).trim();
  let commit;
  try {
    commit = git('rev-parse', 'HEAD');
  } catch {
    refuse(`the ${name}’s folder stands in no repository: ${folder}`);
  }
  const changes = git('status', '--porcelain', '--untracked-files=normal', '--', TAKEN[name]);
  if (changes)
    refuse(
      `the ${name} has changes that are not committed:\n${changes.split('\n').slice(0, 12).join('\n')}`,
    );
  return commit;
}

export async function makeWhole({
  app = HERE,
  sky,
  street,
  entries,
  journal,
  out,
  say = () => {},
}) {
  street ??= sky && join(sky, 'street');
  const folders = { app, sky, street };
  for (const [name, path] of Object.entries({ ...folders, out }))
    if (typeof path !== 'string' || !isAbsolute(path)) refuse(`--${name} wants an absolute folder`);
  if (existsSync(out)) refuse('the output folder already stands; choose a new one');
  const packages = join(street, 'node_modules');
  const lacking = PACKAGES.filter((name) => !existsSync(join(packages, name, 'package.json')));
  if (lacking.length)
    refuse(`the street’s packages are not installed (${lacking.join(', ')} in ${packages})`);
  const commits = () =>
    Object.fromEntries(
      Object.entries(folders).map(([name, folder]) => [name, commitOf(name, folder)]),
    );
  const from = commits();

  const log = `${out}.log`;
  const parts = `${out}.parts-${process.pid}`;
  const began = Date.now();
  mkdirSync(parts, { recursive: true });
  writeFileSync(log, '');
  const note = (line) => {
    appendFileSync(log, `[${Math.round((Date.now() - began) / 1000)} s] ${line}\n`);
    say(line);
  };
  /** One builder, its words in the log. When it fails, its last words are the reason. */
  const run = async (what, script, ...args) => {
    note(`${what}: ${script}`);
    const child = spawn(process.execPath, [script, ...args], {
      env: ENV,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let last = '';
    for (const stream of [child.stdout, child.stderr])
      stream.on('data', (words) => {
        appendFileSync(log, words);
        last = (last + words).slice(-1500);
      });
    const code = await new Promise((done) => child.on('error', done).on('close', done));
    if (code !== 0) refuse(`${what} could not be built (${code}):\n${last.trim()}`);
  };

  try {
    note(`app ${from.app}, sky ${from.sky}, street ${from.street}, node ${process.version}`);
    await run('the street', join(street, 'build-app.mjs'), '--out', join(parts, 'street'));
    await run(
      'the site',
      join(app, 'scripts/build-corridor-site.mjs'),
      '--out',
      join(parts, 'site'),
    );
    note('the whole');
    const { buildWhole } = await import(pathToFileURL(join(app, 'scripts/build-whole.mjs')).href);
    const id = await buildWhole({
      site: join(parts, 'site'),
      sky,
      street: join(parts, 'street'),
      streetSource: street,
      entries,
      journal,
      out: join(parts, 'whole'),
      link: ['site', 'street'], // these two were made for this build and go away with their folder
    });
    const now = commits();
    for (const name of Object.keys(from))
      if (now[name] !== from[name])
        refuse(`the ${name} moved from ${from[name]} to ${now[name]} during the build`);
    if (id.site.gitSha !== from.app || id.site.sourceDirty !== false)
      refuse(`the site says it was built from ${id.site.gitSha}, not from ${from.app}`);
    renameSync(join(parts, 'whole'), out);
    const line = [
      `whole build ${out}: app ${from.app.slice(0, 12)}, sky ${from.sky.slice(0, 12)}, street ${from.street.slice(0, 12)}`,
      `${id.files.length} files, ${Math.round(id.bytes / 2 ** 20)} MiB`,
      `${id.recordings.clips} recordings (map ${id.recordings.mapSha256.slice(0, 12)}, voice route ${id.voiceRouteSha256.slice(0, 12)})`,
      `root ${id.rootSha256}`,
    ].join(', ');
    if (id.first?.missing.length)
      note(`named for the opening, but no longer in the app: ${id.first.missing.join(', ')}`);
    note(`${id.site.clipsLeftOut} clips in voices nobody hears are left out`);
    appendFileSync(log, `${line}\n`);
    return { ...id, line, log };
  } catch (error) {
    appendFileSync(log, `not built: ${error.message}\n`);
    throw error;
  } finally {
    rmSync(parts, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opt = {};
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 2)
    if (/^--(?:app|sky|street|entries|journal|out)$/u.test(args[i]) && args[i + 1])
      opt[args[i].slice(2)] = args[i + 1];
    else opt.bad = args[i];
  if (opt.bad || !opt.sky || !opt.out) {
    console.error(
      /^\/\/ {3}(node .*)$/mu.exec(readFileSync(fileURLToPath(import.meta.url), 'utf8'))[1],
    );
    process.exit(2);
  }
  try {
    console.log((await makeWhole({ ...opt, say: (line) => console.error(line) })).line);
  } catch (error) {
    // (a builder's own refusal has a plain sentence too; anything else keeps its trace)
    console.error(/Refusal/u.test(error?.constructor?.name) ? `Refused: ${error.message}` : error);
    process.exit(1);
  }
}
