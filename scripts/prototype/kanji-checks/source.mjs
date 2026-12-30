/** What the structure rows of the kanji scoreboard share: reading the app's source as a tree, the ground of the run, the
 * boundary paper, and running the repository's own tests once for all rows that ask for them.
 *
 * The boundary paper (rows P01, W01 to W03, E01, E04, M01 to M05) is docs/KANJI_STUDY_SUBSYSTEM/boundary.json. Its shape
 * is written down in P01.mjs. Every path in it is counted from the top of the repository. */
import { execFile } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, posix } from 'node:path';
import process from 'node:process';
import { promisify } from 'node:util';

const { parse } = createRequire(import.meta.url)('acorn');
const execute = promisify(execFile);

/** The version of `next` the run started from: the merge of pull request 385. */
export const GROUND = '41ec1c123d7ae42ad46f730732444d908f84fab1';
export const APP = 'prototypes/corridor/';
export const HOST = `${APP}corridor.js`;
export const WALL = `${APP}poster`;
export const PAPERS = 'docs/KANJI_STUDY_SUBSYSTEM';
const BOUNDARY = `${PAPERS}/boundary.json`;

/** Remembers one answer for one key of one checkout, so that rows do not repeat slow work: for the length of one run of the
 * scoreboard (`t.kept`), or of the program when a check is run by itself. */
const alone = new Map();
export function once(t, key, work) {
  const kept = t.kept ?? alone;
  const name = `${t.root}\n${key}`;
  if (!kept.has(name)) kept.set(name, work());
  return kept.get(name);
}

export const git = (t, ...args) => t.run('git', args, { stdio: ['ignore', 'pipe', 'pipe'] });

/** A clone that fetched only the newest commits does not hold the ground, and git then says of every file that it was not
 * there. So the ground itself is asked for first. */
const groundIsHere = (t) =>
  once(t, 'the ground is here', () => {
    try {
      git(t, 'cat-file', '-e', `${GROUND}^{commit}`);
      return true;
    } catch {
      throw new Error(
        `this clone does not hold ${GROUND.slice(0, 9)}, where the run began: git fetch --unshallow origin`,
      );
    }
  });

/** A file as it was at the ground, or null when it was not there. */
export const atGround = (t, path) =>
  groundIsHere(t) &&
  once(t, `ground ${path}`, () => {
    try {
      return git(t, 'show', `${GROUND}:${path}`);
    } catch (error) {
      if (/does not exist|exists on disk, but not in/u.test(String(error?.stderr))) return null;
      throw error;
    }
  });

/** Every file under a folder of the checkout, by its path from the top of the repository. */
export function filesUnder(t, folder) {
  if (!existsSync(t.file(folder))) return [];
  return readdirSync(t.file(folder), { withFileTypes: true })
    .flatMap((entry) => {
      const path = `${folder}/${entry.name}`;
      return entry.isDirectory() ? filesUnder(t, path) : [path];
    })
    .sort();
}
export const isFile = (t, path) => existsSync(t.file(path)) && statSync(t.file(path)).isFile();

export const tree = (text) =>
  parse(text, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
export const treeOf = (t, path) => once(t, `tree ${path}`, () => tree(t.read(path)));

/** Visits every node of a tree; `visit` may return false to leave out what is below. */
export function walk(node, visit, parent = null) {
  if (!node || typeof node.type !== 'string') return;
  if (visit(node, parent) === false) return;
  for (const key of Object.keys(node)) {
    if (key === 'loc') continue;
    const value = node[key];
    if (Array.isArray(value)) for (const one of value) walk(one, visit, node);
    else if (value && typeof value.type === 'string') walk(value, visit, node);
  }
}

const patternNames = (node) => {
  if (!node) return [];
  if (node.type === 'Identifier') return [node.name];
  if (node.type === 'ObjectPattern')
    return node.properties.flatMap((one) => patternNames(one.value ?? one.argument));
  if (node.type === 'ArrayPattern') return node.elements.flatMap(patternNames);
  return patternNames(node.left ?? node.argument);
};

/** What a file declares at its top: { name, node, from, to } for each name. Comments and strings do not count. */
export const declarationsOf = (t, path, text = null) =>
  once(t, `declared ${path} ${text === null ? '' : 'ground'}`, () =>
    (text === null ? treeOf(t, path) : tree(text)).body.flatMap((statement) => {
      const node = statement.declaration ?? statement;
      const names =
        node.type === 'VariableDeclaration'
          ? node.declarations.flatMap((one) => patternNames(one.id))
          : /^(?:Function|Class)Declaration$/u.test(node.type) && node.id
            ? [node.id.name]
            : [];
      const { start, end } = statement.loc;
      return names.map((name) => ({ name, node, from: start.line, to: end.line }));
    }),
  );

const literal = (node) =>
  node?.type === 'Literal' && typeof node.value === 'string'
    ? node.value
    : node?.type === 'TemplateLiteral' && node.quasis.length === 1
      ? node.quasis[0].value.cooked
      : null;

/** What a file brings in: { spec, target, late, line }. `target` is the path from the top of the repository, or null for
 * an address that is worked out while the app runs and cannot be read here. `text` is the file as it was at the ground. */
export const importsOf = (t, path, text = null) =>
  once(t, `imports ${path} ${text === null ? '' : 'ground'}`, () => {
    const found = [];
    const add = (node, spec, late) =>
      found.push({
        spec: spec ?? '(worked out while the app runs)',
        target:
          spec === null
            ? null
            : /^\.{0,2}\//u.test(spec)
              ? posix.normalize(posix.join(dirname(path), spec.replace(/[?#].*$/u, '')))
              : spec,
        late,
        line: node.loc.start.line,
      });
    walk(text === null ? treeOf(t, path) : tree(text), (node) => {
      if (/^(?:Import|ExportNamed|ExportAll)Declaration$/u.test(node.type) && node.source)
        add(node, node.source.value, false);
      if (node.type === 'ImportExpression') add(node, literal(node.source), true);
    });
    return found;
  });

/** The script files of the app itself: not vendored code, data, tools or tests. */
export const appScripts = (t) =>
  once(t, 'app scripts', () =>
    filesUnder(t, APP.slice(0, -1)).filter(
      (path) =>
        /\.m?js$/u.test(path) &&
        !/^(?:vendor|data|tools|contracts|node_modules)\//u.test(path.slice(APP.length)) &&
        !/\.test\.|\/verify-/u.test(path),
    ),
  );

/** Every file reached from some files by their imports, with the way there. */
export function reached(t, from, { late = true } = {}) {
  const way = new Map(from.map((path) => [path, [path]]));
  for (const path of way.keys())
    if (/\.m?js$/u.test(path) && isFile(t, path))
      for (const one of importsOf(t, path))
        if (one.target && (late || !one.late) && !way.has(one.target))
          way.set(one.target, [...way.get(path), one.target]);
  return way;
}

/** The boundary paper, or null while there is none. */
export function boundary(t) {
  if (!isFile(t, BOUNDARY)) return null;
  const paper = t.json(BOUNDARY);
  for (const part of ['folders', 'files', 'shared', 'port'])
    if (!Array.isArray(paper[part]) || paper[part].some((one) => typeof one !== 'string'))
      throw new Error(`${BOUNDARY} has no list of names under "${part}"`);
  return paper;
}
/** The kanji folders: those of the paper and, in any case, the Wall's. */
export const kanjiFolders = (t) => [...new Set([WALL, ...(boundary(t)?.folders ?? [])])];
export const inFolder = (folders, path) => folders.some((folder) => path.startsWith(`${folder}/`));
/** The scripts in the kanji folders. The Wall's folder is there today, so an empty answer is a fault of the check. */
export function kanjiScripts(t) {
  const found = kanjiFolders(t)
    .flatMap((folder) => filesUnder(t, folder))
    .filter((path) => /\.m?js$/u.test(path));
  if (!found.length) throw new Error('no script in the kanji folders');
  return found;
}

/** A top-level function or constant by its name, wherever the app declares it: the host first, then what it brings in. */
export function declaredIn(t, path, name) {
  const here = declarationsOf(t, path).find((one) => one.name === name);
  if (here) return { path, ...here };
  for (const { target, late } of importsOf(t, path))
    if (target && !late && isFile(t, target)) {
      const there = declarationsOf(t, target).find((one) => one.name === name);
      if (there) return { path: target, ...there };
    }
  return null;
}

const keyOf = (property) => property.key?.name ?? property.key?.value;

/** The port: every method of the object that posterHost() returns, as [name, the node that is its body, its file]. */
export function portOf(t) {
  const host = declaredIn(t, HOST, 'posterHost');
  if (!host) throw new Error('corridor.js knows no posterHost');
  const rows = [];
  const read = (object, path) => {
    for (const property of object.properties) {
      if (property.type !== 'SpreadElement') {
        rows.push([keyOf(property), property.value, path]);
        continue;
      }
      const from = property.argument.callee?.name ?? property.argument.name;
      const other = from && declaredIn(t, path, from);
      if (!other) throw new Error('posterHost() spreads something this check cannot follow');
      read(returned(other.node, from), other.path);
    }
  };
  read(returned(host.node, 'posterHost'), host.path);
  return rows;
}
function returned(node, name) {
  if (node.type === 'VariableDeclaration') {
    let init = node.declarations.find((one) => one.id.name === name)?.init;
    if (init?.type === 'CallExpression') [init] = init.arguments; // Object.freeze({ … })
    if (init?.type === 'ObjectExpression') return init;
    if (init?.body?.type === 'ObjectExpression') return init.body;
    node = init;
  }
  const out = node?.body?.body?.findLast?.((one) => one.type === 'ReturnStatement')?.argument;
  if (out?.type !== 'ObjectExpression') throw new Error(`${name}() returns no plain object`);
  return out;
}

/** The names a piece of the app reaches: its own identifiers, and those of the functions it calls by name, two steps deep. */
export function namesBehind(t, node, path, depth = 2) {
  const names = new Set();
  const look = (piece, file, left) =>
    walk(piece, (one) => {
      const name =
        one.type === 'Identifier' ? one.name : typeof one.value === 'string' ? one.value : null;
      if (name === null || names.has(name)) return;
      names.add(name);
      const next = left > 0 && one.type === 'Identifier' && declaredIn(t, file, name);
      if (next && next.node.type === 'FunctionDeclaration') look(next.node, next.path, left - 1);
    });
  look(node, path, depth);
  return names;
}

/** Where some files use a method of the port: `host.name` or `const { name } = host`. */
export function usesOfPort(t, files, name) {
  const found = [];
  for (const path of files)
    walk(treeOf(t, path), (node) => {
      const reads =
        node.type === 'MemberExpression' && !node.computed && node.property.name === name;
      const takes =
        node.type === 'VariableDeclarator' &&
        node.id.type === 'ObjectPattern' &&
        node.id.properties.some((one) => keyOf(one) === name);
      const from = (reads ? node.object : takes ? node.init : null)?.name;
      if (from && /host|port/iu.test(from)) found.push(`${short(path)}:${node.loc.start.line}`);
    });
  return found;
}

export const short = (path) => path.replace(APP, '');
/** A list in one line, cut after a few. */
export const some = (list, most = 4) =>
  list.slice(0, most).join(', ') + (list.length > most ? ` and ${list.length - most} more` : '');

// ---------------------------------------------------------------- the repository's own tests, run once for all rows

const environment = (t, more = {}) => {
  const env = { ...process.env, CI: '1', ...(t.site ? { KAIRO_SITE_DIR: t.site } : {}), ...more };
  // a run inside a test runner would hand its own switches to the run it starts
  for (const name of Object.keys(env))
    if (/^(?:VITEST|NODE_TEST_CONTEXT|TEST$|MODE$)/u.test(name)) delete env[name];
  return env;
};

async function output(t, command, args, limit, more) {
  try {
    const { stdout, stderr } = await execute(command, args, {
      cwd: t.root,
      env: environment(t, more),
      timeout: limit,
      maxBuffer: 64 * 1024 * 1024,
    });
    return { code: 0, out: stdout, err: stderr };
  } catch (error) {
    if (typeof error.code !== 'number')
      throw new Error(
        `${args.at(-1)} did not end within ${limit / 1000} s or could not be started`,
        { cause: error },
      );
    return { code: error.code, out: error.stdout, err: error.stderr };
  }
}

/** Runs a script by itself; the answer is its exit code and what it said. `more` is set in its environment. */
export const runScript = (t, args, { limit = 240_000, more = {} } = {}) =>
  once(t, `node ${args.join(' ')}`, () => output(t, process.execPath, args, limit, more));

/** Runs one file of node's own test runner and counts its cases. */
export const nodeTests = (t, file, args = []) =>
  once(t, `node test ${file} ${args.join(' ')}`, async () => {
    const { code, out } = await output(
      t,
      process.execPath,
      ['--test', '--test-reporter=tap', file, ...args],
      240_000,
    );
    const counts = Object.fromEntries(
      [...out.matchAll(/^# (tests|pass|fail|cancelled|skipped|todo) (\d+)$/gmu)].map((row) => [
        row[1],
        Number(row[2]),
      ]),
    );
    return { file, code, ...counts };
  });

/** Runs one file of the unit tests. `only` picks cases by a pattern on their names; the rest is then left out on purpose.
 * Inside the required check (`t.held`) a file on its roster is not played a second time: that check runs it whole and is
 * red when a case fails or is skipped. */
export const unitTests = (t, file, only = '') =>
  once(t, `unit ${file} ${only}`, async () => {
    if (t.held && onTheRoster(t, file)) return { file, ok: true, passed: 0, failed: [], left: 0 };
    const { code, out } = await output(
      t,
      process.execPath,
      [
        join(t.root, 'node_modules/vitest/vitest.mjs'),
        'run',
        '--reporter=json',
        '--maxWorkers=1',
        ...(only ? ['-t', only] : []),
        file,
      ],
      400_000,
    );
    const report = JSON.parse(out.slice(out.indexOf('{"')));
    const cases = report.testResults.flatMap((one) => one.assertionResults);
    const wanted = only
      ? cases.filter((one) => new RegExp(only, 'u').test(one.fullName.trim()))
      : cases;
    const count = (status) => wanted.filter((one) => one.status === status).length;
    const failed = wanted
      .filter((one) => one.status === 'failed')
      .map((one) => one.fullName.trim());
    // an error outside of every case fails the run although each case passed
    if (code && !failed.length) failed.push(`${file} ended with ${code}`);
    return {
      file,
      ok:
        !failed.length &&
        report.testResults.every((one) => one.status === 'passed') &&
        count('passed') > 0,
      passed: count('passed'),
      failed,
      left: wanted.length - count('passed') - count('failed'),
    };
  });

/** Runs jobs two at a time, so that the machine keeps room for the browser. */
export async function inPairs(jobs) {
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const index = next++;
      results[index] = await jobs[index]();
    }
  };
  await Promise.all([worker(), worker()]);
  return results;
}

/** Whether a unit-test file stands on the roster of the required check. */
export const onTheRoster = (t, file) =>
  readFileSync(t.file('scripts/ci/framework-rosters.json'), 'utf8').includes(JSON.stringify(file));
