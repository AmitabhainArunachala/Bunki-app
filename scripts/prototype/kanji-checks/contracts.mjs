/** Which scripts the required check really runs, and how strictly.
 *
 * tools/corridor-verifier-contracts.test.mjs starts scripts from inside the unit tests. This file reads what it does by
 * running its cases with a stand-in for the start of a script: the stand-in writes down which script was asked for and
 * gives back an answer of our choice. So a case may be written with any helper, in a loop or by hand; what counts is that
 * it asks for the script, passes on a good answer and fails on a bad one. */
import assert from 'node:assert/strict';
import { dirname, join, relative } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';
import { isFile, once, onTheRoster, tree, unitTests, walk } from './source.mjs';

export const CONTRACTS = 'tools/corridor-verifier-contracts.test.mjs';
/** The ways a case may start a script: the first gives back a row with the exit, the second throws on a bad one. */
const LAUNCHERS = { spawnSync: 'row', execFileSync: 'text' };

/** The few comparisons a contract needs; an unknown one stops the check instead of passing. */
function expectation(value, message, not = false) {
  const say = (ok, what) => {
    if (ok === not) throw new assert.AssertionError({ message: `${message ?? ''} ${what}` });
  };
  const checks = {
    toBe: (want) => say(Object.is(value, want), 'toBe'),
    toEqual: (want) => say(isDeepStrictEqual(value, want), 'toEqual'),
    toStrictEqual: (want) => say(isDeepStrictEqual(value, want), 'toStrictEqual'),
    toMatchObject: (want) =>
      say(
        Object.entries(want).every(([key, one]) => isDeepStrictEqual(value?.[key], one)),
        'toMatchObject',
      ),
    toBeUndefined: () => say(value === undefined, 'toBeUndefined'),
    toBeNull: () => say(value === null, 'toBeNull'),
    toBeFalsy: () => say(!value, 'toBeFalsy'),
    toBeTruthy: () => say(Boolean(value), 'toBeTruthy'),
    toMatch: (want) =>
      say(want instanceof RegExp ? want.test(value) : value.includes(want), 'toMatch'),
    toContain: (want) => say(value.includes(want), 'toContain'),
    toBeGreaterThan: (want) => say(value > want, 'toBeGreaterThan'),
    toBeGreaterThanOrEqual: (want) => say(value >= want, 'toBeGreaterThanOrEqual'),
    toHaveLength: (want) => say(value.length === want, 'toHaveLength'),
  };
  return new Proxy(checks, {
    get(all, name) {
      if (name === 'not') return expectation(value, message, !not);
      if (all[name]) return all[name];
      throw new Error(`the contracts use expect().${String(name)}, which this check does not know`);
    },
  });
}

/** The cases of the contracts file, each as { name, play(answer) }: `play` runs the case with that answer for every script
 * it starts and gives back the starts it made and the error it ended with. */
async function casesOf(t) {
  const text = t.read(CONTRACTS);
  const program = tree(text);
  for (const statement of program.body) {
    if (/^Export/u.test(statement.type)) throw new Error('the contracts file exports something');
    walk(statement, (one) => {
      if (one.type === 'AwaitExpression' || (one.type === 'ForOfStatement' && one.await))
        throw new Error('the contracts file waits at its top');
      return !/Function|^MethodDefinition$/u.test(one.type);
    });
  }
  let body = text;
  const given = {};
  const now = { answer: null, starts: null };
  const launcher =
    (kind) =>
    (command, args = []) => {
      now.starts.push([command, ...args].map(String));
      const { status, stdout } = now.answer();
      if (kind === 'row') return { status, stdout, stderr: '', signal: null, error: undefined };
      if (status) throw Object.assign(new Error('Command failed'), { status, stdout, stderr: '' });
      return stdout;
    };
  const cases = [];
  let odd = null;
  const plain = (name, ...rest) => {
    const work = rest.find((one) => typeof one === 'function');
    cases.push({ name: String(name), work, odd });
  };
  const each =
    (rows) =>
    (name, work, ...rest) =>
      rows.forEach((row, index) => {
        const values = Array.isArray(row) ? row : [row];
        let next = 0;
        const said = String(name).replace(/%[sdi]/gu, () => String(values[next++] ?? index));
        plain(said, () => work(...values), ...rest);
      });
  const off = () => {};
  Object.assign(plain, {
    each,
    for: (rows) => (name, work) => rows.forEach((row) => plain(name, () => work(row))),
    skip: Object.assign(off, { each: () => off }),
    todo: off,
    sequential: plain,
    concurrent: plain,
  });
  /** A word such as `test.fails` or `test.runIf(…)` that is not followed here counts against the cases it makes, and only
   * when one of them starts a script that is asked for. */
  const marked = (known, word) =>
    new Proxy(known, {
      apply(run, self, said) {
        // `runIf(…)` and the like are given a condition first and the case afterwards
        if (
          run === known &&
          Object.hasOwn(run, 'each') &&
          !said.some((one) => typeof one === 'function')
        )
          return marked(known, word);
        odd = word;
        try {
          const more = run(...said);
          return typeof more === 'function' ? marked(more, word) : more;
        } finally {
          odd = null;
        }
      },
      get: (all, name) => (typeof all[name] === 'function' ? marked(all[name], word) : all[name]),
    });
  const open = (known) =>
    new Proxy(known, {
      get: (all, name) =>
        name in all || typeof name === 'symbol' ? all[name] : marked(all, `${name}()`),
    });
  const group = Object.assign((name, work) => (typeof work === 'function' ? work() : undefined), {
    skip: off,
    each: (rows) => (name, work) =>
      rows.forEach((row) => work(...(Array.isArray(row) ? row : [row]))),
  });
  const stand = {
    test: open(plain),
    it: open(plain),
    describe: open(group),
    expect: (value, message) => expectation(value, message),
    beforeAll: (work) => cases.unshift({ name: '(before all)', work, before: true }),
    afterAll: off,
    beforeEach: off,
    afterEach: off,
  };
  for (const statement of program.body.filter((one) => one.type === 'ImportDeclaration').reverse())
    body =
      body.slice(0, statement.start) +
      body.slice(statement.start, statement.end).replace(/[^\n]/gu, ' ') +
      body.slice(statement.end);
  for (const statement of program.body.filter((one) => one.type === 'ImportDeclaration')) {
    const from = statement.source.value;
    const found =
      from === 'vitest'
        ? stand
        : await import(
            /^\.{1,2}\//u.test(from)
              ? pathToFileURL(join(dirname(t.file(CONTRACTS)), from)).href
              : from
          );
    for (const one of statement.specifiers) {
      const name = one.imported?.name ?? (one.type === 'ImportDefaultSpecifier' ? 'default' : '*');
      given[one.local.name] =
        /^(?:node:)?child_process$/u.test(from) && name !== '*'
          ? LAUNCHERS[name]
            ? launcher(LAUNCHERS[name])
            : () => {
                throw new Error(
                  `the contracts start a script with ${name}, which this check does not follow`,
                );
              }
          : name === '*'
            ? found
            : found[name];
    }
  }
  body = body.replaceAll('import.meta.url', JSON.stringify(pathToFileURL(t.file(CONTRACTS)).href));
  new Function(...Object.keys(given), `'use strict';\n${body}`)(...Object.values(given));
  return cases
    .filter((one) => one.work && !one.before)
    .map(({ name, work, odd: word }) => ({
      name,
      odd: word,
      async play(answer) {
        now.starts = [];
        now.answer = answer;
        let error = null;
        try {
          await work();
        } catch (thrown) {
          error = thrown;
        }
        return { starts: now.starts, error };
      },
    }));
}

const tap = ({ tests, pass = tests, skipped = 0, fail = 0, todo = 0 }) =>
  `# tests ${tests}\n# pass ${pass}\n# fail ${fail}\n# cancelled 0\n# skipped ${skipped}\n# todo ${todo}\n`;

/** How the contracts treat one script: null when no case starts it, else { name, cases, strict, args }. `cases` is the
 * number of cases it demands (null for a script that only has to end well); `strict` says that a bad exit, a missing case
 * and a skipped case each turn it red. */
export async function contractFor(t, script, atLeast = 0) {
  if (!isFile(t, CONTRACTS) || !onTheRoster(t, CONTRACTS)) return null;
  const all = await once(t, 'contract cases', () => casesOf(t));
  const names = (start) =>
    start.some((one) => one === script || relative(t.root, one) === script) ||
    start.some((one) => one.endsWith(`/${script}`));
  for (const one of all) {
    const first = await one.play(() => ({ status: 0, stdout: tap({ tests: atLeast }) }));
    const start = first.starts.find(names);
    if (!start) continue;
    const bad = await one.play(() => ({ status: 1, stdout: tap({ tests: atLeast }) }));
    const row = {
      name: one.name,
      args: start,
      cases: null,
      // a word this file does not know, or a case that is red on a good answer, proves nothing
      strict: Boolean(bad.error) && !one.odd && (atLeast > 0 || !first.error),
    };
    if (!atLeast) return row;
    for (let tests = 1; tests <= atLeast + 80 && row.cases === null; tests += 1)
      if (!(await one.play(() => ({ status: 0, stdout: tap({ tests }) }))).error) row.cases = tests;
    const skipped = await one.play(() => ({
      status: 0,
      stdout: tap({ tests: row.cases ?? atLeast, pass: (row.cases ?? atLeast) - 1, skipped: 1 }),
    }));
    const more = await one.play(() => ({
      status: 0,
      stdout: tap({ tests: (row.cases ?? atLeast) + 1 }),
    }));
    row.strict &&= Boolean(skipped.error) && Boolean(more.error);
    return row;
  }
  return null;
}

/** Runs the named cases of the contracts file for real, as the required check does. */
export const playContracts = (t, names) =>
  unitTests(
    t,
    CONTRACTS,
    `^(?:${[...new Set(names)].map((one) => one.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')).join('|')})$`,
  );

/** Whether a row of scripts is on the required check: { missing, weak, ready } with a line for each fault. */
export async function onTheCheck(t, scripts) {
  const ready = [];
  const missing = [];
  const weak = [];
  for (const [script, cases] of scripts) {
    const row = await contractFor(t, script, cases);
    const name = script.split('/').at(-1);
    if (!row) missing.push(name);
    else if (!row.strict) weak.push(`${name} may fail or skip and stay green`);
    else if (cases && (row.cases ?? 0) < cases)
      weak.push(`${name} is asked for ${row.cases ?? 'no count of'} cases, not ${cases}`);
    else ready.push({ script, ...row });
  }
  return { ready, missing, weak };
}
