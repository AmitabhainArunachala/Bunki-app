#!/usr/bin/env node
/** The kanji scoreboard: one true or false for each row of the year-end kanji build.
 *
 * It measures and never gates: it exits 0 while rows are false. A row that is true and pinned is held by
 * tools/kanji-rungs-1.test.mjs to -3, which run the same check inside the required check.
 *
 *   node scripts/prototype/kanji-scoreboard.mjs                         builds the site, runs every row that has a check
 *   node scripts/prototype/kanji-scoreboard.mjs --site <built site>     uses that site (or KAIRO_SITE_DIR)
 *   ... --repo <checkout>     the checkout whose source is read (default: this one). With --site and --repo a check
 *                             written here judges a build made somewhere else.
 *   ... --only D01,V01        only these rows
 *   ... --window all          also the rows that wait for the owner or for January (default: the 55 of this run)
 *   ... --json <file>         the results as JSON
 *   ... --shots <dir>         screenshots of what each browser row saw (outside the checkout)
 *   ... --no-github           leave out the rows that ask GitHub; they are then said to be not measured
 *
 * The rows are in docs/KANJI_STUDY_SUBSYSTEM/year-end-build/scoreboard.seed.json. Each check is one file,
 * scripts/prototype/kanji-checks/<ID>.mjs, and exports
 *
 *   export const check = { id, needs, run };
 *
 * `needs` is 'source' (reads or imports files of the checkout), 'browser' (opens the built site), 'github' (asks the
 * public record of what landed) or 'board' (runs last and reads the other rows' results in `t.results`). `run(t)`
 * returns { ok, saw }: `saw` is one plain line with what was found, for a true row as well as for a false one. A check
 * that cannot come to an answer throws: the row is then `broken`, which is never true and is shown apart from false,
 * because a check that did not find its page proves nothing.
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { clearTimeout, setTimeout } from 'node:timers';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, '../..');
export const BUILD = 'docs/KANJI_STUDY_SUBSYSTEM/year-end-build';
const CHECKS = join(HERE, 'kanji-checks');
const KINDS = ['source', 'browser', 'github', 'board'];
const REPOSITORY = 'AmitabhainArunachala/Bunki-app';

/** The rows of the seed, in the order of the climb. */
export function rowsOf(window = 'run') {
  const { rows } = JSON.parse(readFileSync(join(ROOT, BUILD, 'scoreboard.seed.json'), 'utf8'));
  return window === 'all' ? rows : rows.filter((row) => row.window === window);
}

/** The rows that are pinned: each has a paper row in year-end-build/held/<ID>.json. */
export function heldRows(root = ROOT) {
  const folder = join(root, BUILD, 'held');
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => ({
      file: `${BUILD}/held/${name}`,
      ...JSON.parse(readFileSync(join(folder, name), 'utf8')),
    }));
}

/** What stood on `next` where this version left it: the paper rows, and which of the checks this version has changed since.
 * It is always `next` that is asked, also in a round into `main`: the rows live on `next`, and there a rung is won or lost.
 * Null on a machine that does not know `next`, and for a folder that is no checkout. A round on GitHub fetches the
 * whole history, so it is red when `next` cannot be read there. */
export function before(root = ROOT) {
  const git = (...args) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
      .split('\n')
      .filter(Boolean);
  try {
    const [base] = git('merge-base', 'HEAD', 'origin/next');
    const checks = [
      'scripts/prototype/kanji-checks',
      'scripts/prototype/kanji-scoreboard.mjs',
      'tools/kanji-rungs-*.test.mjs',
    ];
    return {
      held: git('ls-tree', '--name-only', base, `${BUILD}/held/`),
      // the change that brings the checks in has none before it that it could touch
      touched: git('ls-tree', '--name-only', base, checks[0]).length
        ? git('diff', '--name-only', base, '--', ...checks)
        : [],
    };
  } catch (error) {
    if (process.env.GITHUB_BASE_REF && root === ROOT) throw error;
    return null;
  }
}

async function loadCheck(id) {
  const file = join(CHECKS, `${id}.mjs`);
  if (!existsSync(file)) return null;
  const { check } = await import(pathToFileURL(file).href);
  if (check?.id !== id || !KINDS.includes(check.needs) || typeof check.run !== 'function')
    throw new Error(`${id}.mjs does not export a check for ${id}`);
  return check;
}

/** What GitHub's public record says; the program `gh` carries the session's own access. */
function gh(path) {
  const out = execFileSync('gh', ['api', path.replace('{repo}', `repos/${REPOSITORY}`)], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return JSON.parse(out);
}

/** The built site a run works on: the one it was given, or a build of the checkout in a folder of its own, which
 * `remove()` takes away again. */
export function siteOf(root = ROOT, given = process.env.KAIRO_SITE_DIR || '') {
  if (given) return { path: resolve(given), remove() {} };
  const folder = join(homedir(), '.dharma', 'kanji-scoreboard');
  mkdirSync(folder, { recursive: true });
  const own = mkdtempSync(join(folder, 'run-'));
  execFileSync('node', ['scripts/build-corridor-site.mjs', '--out', join(own, 'site')], {
    cwd: root,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  return { path: join(own, 'site'), remove: () => rmSync(own, { recursive: true, force: true }) };
}

const UNSAVED = ' with changes that are in no commit';

/** The commit the source that is read stands on, and whether more is read than that commit holds; a folder that is no
 * checkout has none. */
function standsOn(root) {
  const git = (...args) =>
    execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  try {
    return `${git('rev-parse', 'HEAD')}${git('status', '--porcelain') ? UNSAVED : ''}`;
  } catch {
    return 'an unknown commit';
  }
}

/** The commit a built site was made from, as the site itself says it. */
function builtFrom(site) {
  const identity = join(resolve(site), 'build-identity.json');
  if (!existsSync(identity)) return 'an unknown commit';
  const { gitSha, sourceDirty } = JSON.parse(readFileSync(identity, 'utf8'));
  return `${gitSha}${sourceDirty ? UNSAVED : ''}`;
}

/** How long one row may take. A wait inside a page has no limit of its own, and one row may not hold up all the others. */
const LIMIT = 10 * 60_000;

/** Runs rows and gives one result for each: { id, needs, state, saw, ms }. The state is 'true', 'false', 'broken',
 * 'unwritten' (there is no check) or 'unmeasured' (it asks GitHub, and `github` is off).
 * `held` is for the run inside the required check: one page at a time, because other tests draw on the same machine, and
 * a check that would run a unit test file leaves it to the required check, which runs every file on the roster.
 * A check can ask `t.settled('M02')`: whether that row was pinned before this change. A comparison with the start of the
 * run proves the change that makes a row true. Afterwards only the state that was reached is asked for, so that nobody's
 * honest later work is stopped. */
export async function runRows(
  ids,
  { root = ROOT, site = '', shots = '', github = true, held = false } = {},
) {
  const results = new Map();
  const todo = { source: [], browser: [], github: [], board: [] };
  for (const id of ids) {
    const check = await loadCheck(id);
    const none = (state, saw) => results.set(id, { id, needs: check?.needs, state, saw, ms: 0 });
    if (!check) none('unwritten', 'no check yet');
    else if (check.needs === 'github' && !github) none('unmeasured', 'it asks GitHub');
    else todo[check.needs].push(check);
  }
  const then = before(root);
  const base = {
    root,
    held,
    settled: (id) => then?.held.includes(`${BUILD}/held/${id}.json`) ?? false,
    kept: new Map(), // answers that rows share, for this run alone: a second run asks anew
    file: (path) => join(root, path),
    read: (path) => readFileSync(join(root, path), 'utf8'),
    json: (path) => JSON.parse(readFileSync(join(root, path), 'utf8')),
    list: (path) => (existsSync(join(root, path)) ? readdirSync(join(root, path)) : []),
    load: (path) => import(pathToFileURL(join(root, path)).href),
    run: (command, args = [], options = {}) =>
      execFileSync(command, args, {
        cwd: root,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        ...options,
      }),
    gh,
  };
  const judge = async (check, t) => {
    const { id, needs } = check;
    const began = Date.now();
    const answer = (state, saw) =>
      results.set(id, { id, needs, state, saw, ms: Date.now() - began });
    let clock;
    const late = new Promise((_, reject) => {
      clock = setTimeout(
        () => reject(new Error(`no answer after ${LIMIT / 60_000} minutes`)),
        LIMIT,
      );
    });
    try {
      const { ok, saw } = await Promise.race([check.run(t), late]);
      if (typeof ok !== 'boolean' || !saw) throw new Error('the check gave no answer');
      answer(String(ok), saw);
    } catch (error) {
      const [first] = String(error?.message || error).split('\n');
      answer('broken', first.slice(0, 400));
    } finally {
      clearTimeout(clock);
    }
  };
  for (const check of [...todo.source, ...todo.github]) await judge(check, base);
  if (todo.browser.length) {
    const { startRoom } = await import('./kanji-checks/lib.mjs');
    const built = siteOf(root, site);
    let room;
    try {
      room = await startRoom({ site: built.path, shots });
      // two pages at a time: more of them drawing at once on four cores makes waits run out though nothing is wrong
      const queue = [...todo.browser];
      const worker = async () => {
        for (let check = queue.shift(); check; check = queue.shift()) {
          const phone = room.for(check.id);
          await judge(check, { ...base, ...phone });
          await phone.leave();
        }
      };
      await Promise.all(held ? [worker()] : [worker(), worker()]);
    } finally {
      await room?.close();
      built.remove();
    }
  }
  for (const check of todo.board) await judge(check, { ...base, results: new Map(results) });
  return ids.map((id) => results.get(id));
}

const SWITCHES = {
  help: { type: 'boolean' },
  only: { type: 'string', default: '' },
  window: { type: 'string', default: 'run' },
  site: { type: 'string', default: process.env.KAIRO_SITE_DIR || '' },
  repo: { type: 'string', default: ROOT },
  json: { type: 'string' },
  shots: { type: 'string' },
  'no-github': { type: 'boolean', default: false },
};

async function main(args) {
  let given;
  try {
    given = parseArgs({ args, options: SWITCHES }).values;
  } catch (error) {
    console.error(`${error.message}\nSee --help.`);
    return 2;
  }
  if (given.help) {
    const text = readFileSync(fileURLToPath(import.meta.url), 'utf8');
    console.log(text.slice(text.indexOf('/**') + 4, text.indexOf('*/')).replace(/^ \* ?/gmu, ''));
    return 0;
  }
  const only = given.only.split(',').filter(Boolean);
  const rows = rowsOf(only.length ? 'all' : given.window).filter(
    ({ id }) => !only.length || only.includes(id),
  );
  const unknown = only.filter((id) => !rows.some((row) => row.id === id));
  if (unknown.length || !rows.length) {
    console.error(`No such row: ${unknown.join(', ') || given.window}`);
    return 2;
  }
  const shots = given.shots && resolve(given.shots);
  if (shots) mkdirSync(shots, { recursive: true });
  const root = resolve(given.repo);
  const commit = standsOn(root);
  const built = given.site ? builtFrom(given.site) : commit;
  if (built !== commit)
    console.warn(`The site was built from ${built}, and the source that is read is ${commit}.\n`);
  else if (commit.endsWith(UNSAVED)) console.warn(`What is measured is ${commit}.\n`);
  const results = await runRows(
    rows.map(({ id }) => id),
    {
      root,
      site: given.site,
      shots,
      github: !given['no-github'],
    },
  );
  const byId = new Map(rows.map((row) => [row.id, row]));
  for (const { id, state, saw, ms } of results)
    console.log(
      `${state.padEnd(9)} ${id.padEnd(5)} ${byId.get(id).name} · ${saw} (${(ms / 1000).toFixed(1)} s)`,
    );
  const count = (state) => results.filter((result) => result.state === state).length;
  const inRun = results.filter(({ id }) => byId.get(id).window === 'run');
  console.log(
    `\n${inRun.filter(({ state }) => state === 'true').length} of ${inRun.length} rows of this run are true; ` +
      `${count('false')} false, ${count('broken')} broken, ${count('unwritten')} without a check, ` +
      `${count('unmeasured')} not measured.`,
  );
  if (given.json)
    writeFileSync(resolve(given.json), `${JSON.stringify({ commit, built, results }, null, 2)}\n`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exitCode = await main(process.argv.slice(2));
