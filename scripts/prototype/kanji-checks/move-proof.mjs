#!/usr/bin/env node
/** Shows a reader that a change moved code and did nothing else.
 *
 *   node scripts/prototype/kanji-checks/move-proof.mjs [commit, HEAD by default] [--base <commit>] [--from <path>]
 *
 * A move is: the block that left corridor.js (or `--from`) is the block that arrived in a script of the app, line for
 * line and in the same order, and nothing else changes in any script except the thin call that is left behind. The tool
 * takes the lines the commit removed from the old file and looks for them among the lines it added to other scripts of the
 * app, in runs as long as they come. Papers, tests and tools are no home for code; they are named with their size only.
 *
 * It prints every line that is no part of the move. The exit is 1, because the change is no pure move, when
 *   - a removed line stands in no script of the app,
 *   - lines arrived in another order than they left,
 *   - a line was taken out of another script, or
 *   - a line was added to another script beside the lines that arrived.
 * It is 2 when nothing left the old file: then the wrong commit or the wrong file was asked for. The lines added to the
 * old file, the call that is left behind, are printed for the reader and do not count. Nor do comments, lines that only
 * list imports or exports, and a new file's own name in a list of files.
 *
 * A line counts as the same when only the space before it changed, or when `export ` was put in front of it. */
import { execFileSync } from 'node:child_process';
import process from 'node:process';

const APP = 'prototypes/corridor/';
/** A script that a learner's phone loads. */
const isApp = (path) =>
  path.startsWith(APP) && /\.m?js$/u.test(path) && !/\/tools\/|\.test\./u.test(path);
const plain = (line) =>
  line.trim().replace(/^export (?=(?:async |function|const|let|class)\b)/u, '');

/** The added and removed lines of a commit by file, with their line numbers. */
export function changesIn(diff) {
  const files = new Map();
  let file = null;
  let [old, now] = [0, 0];
  for (const line of diff.split('\n')) {
    if (line.startsWith('diff --git ')) {
      file = null;
      continue;
    }
    if (file === null && (line.startsWith('--- ') || line.startsWith('+++ '))) {
      const path = line.slice(4).replace(/^"?[ab]\//u, '');
      if (line.startsWith('+++ ')) {
        file = path === '/dev/null' ? files.gone : path;
        files.set(file, { added: [], removed: [] });
      } else files.gone = path;
      continue;
    }
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/u.exec(line);
    if (hunk) [old, now] = [Number(hunk[1]), Number(hunk[2])];
    else if (file && line.startsWith('-'))
      files.get(file).removed.push({ at: old++, text: line.slice(1) });
    else if (file && line.startsWith('+'))
      files.get(file).added.push({ at: now++, text: line.slice(1) });
  }
  return files;
}

/** Finds each removed line among those added to the app's scripts, in runs as long as they come; among equal runs the next
 * one after the lines that arrived before it. */
export function follow(removed, files, from) {
  const arrived = [];
  for (const [path, { added }] of files)
    if (path !== from && isApp(path))
      for (const line of added) arrived.push({ path, ...line, used: false });
  const places = new Map();
  arrived.forEach((line, index) => {
    const key = plain(line.text);
    if (!places.has(key)) places.set(key, []);
    places.get(key).push(index);
  });
  const runs = [];
  const lost = [];
  const after = new Map(); // how far each file has been filled
  for (let i = 0; i < removed.length;) {
    let best = { length: 0, start: -1 };
    for (const start of places.get(plain(removed[i].text)) ?? []) {
      let length = 0;
      while (
        i + length < removed.length &&
        start + length < arrived.length &&
        !arrived[start + length].used &&
        arrived[start + length].path === arrived[start].path &&
        plain(arrived[start + length].text) === plain(removed[i + length].text)
      )
        length += 1;
      const later = start >= (after.get(arrived[start].path) ?? 0);
      if (length > best.length || (length === best.length && later && !best.later))
        best = { length, start, later };
    }
    // a bracket or an empty line alone is no sign of anything
    const run = removed.slice(i, i + best.length);
    if (best.length && run.some(({ text }) => /\w/u.test(text))) {
      for (let k = 0; k < best.length; k += 1) arrived[best.start + k].used = true;
      const { path, at } = arrived[best.start];
      runs.push({ from: removed[i].at, lines: best.length, path, at, later: best.later });
      after.set(path, best.start + best.length);
      i += best.length;
    } else {
      if (removed[i].text.trim()) lost.push(removed[i]);
      i += 1;
    }
  }
  return { runs, lost, beside: arrived.filter(({ used, text }) => !used && text.trim()) };
}

if (process.argv[1]?.endsWith('move-proof.mjs')) {
  const argv = process.argv.slice(2);
  const option = (name, fallback) => {
    const at = argv.indexOf(name);
    return at < 0 ? fallback : argv.splice(at, 2)[1];
  };
  const from = option('--from', `${APP}corridor.js`);
  const base = option('--base', null);
  const commit = argv[0] ?? 'HEAD';
  const git = (...args) =>
    execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const files = changesIn(
    git(
      'diff',
      '--no-color',
      '--no-ext-diff',
      '--no-renames',
      '-U0',
      base ?? `${commit}^1`,
      commit,
    ),
  );
  const old = files.get(from) ?? { added: [], removed: [] };
  const followed = follow(old.removed, files, from);
  const { runs, beside } = followed;
  const names = [...files.keys()].filter(Boolean).map((path) => path.split('/').at(-1));
  const wires = ({ text }) =>
    /^\s*(?:import|export) (?:[{*]|\w+ from )/u.test(text) ||
    /^\s*\/[/*]|^\s*\*/u.test(text) ||
    (/^\s*(['"])[^'"]+\1,?$/u.test(text) &&
      names.includes(
        text
          .replace(/['",\s]/gu, '')
          .split('/')
          .at(-1),
      ));
  const lost = followed.lost.filter((line) => !wires(line));
  const moved = runs.reduce((sum, run) => sum + run.lines, 0);
  const say = (title, lines, name = null) => {
    if (!lines.length) return;
    console.log(`\n${title}`);
    for (const line of lines) console.log(`  ${name ?? line.path}:${line.at}  ${line.text}`);
  };
  console.log(
    `${old.removed.length} lines left ${from}; ${moved} of them stand elsewhere, in ${runs.length} runs:`,
  );
  for (const run of runs)
    console.log(
      `  ${run.lines} lines from line ${run.from} now at ${run.path}:${run.at}${run.later ? '' : '  IN ANOTHER ORDER'}`,
    );
  say('REMOVED AND NOT FOUND AGAIN', lost, from);
  say('COMMENTS, IMPORTS AND EXPORTS THAT WENT OR CHANGED', followed.lost.filter(wires), from);
  say(
    `ADDED TO ${from}`,
    old.added.filter(({ text }) => text.trim()),
    from,
  );
  const more = beside.filter((line) => !wires(line));
  say('ADDED TO ANOTHER SCRIPT BESIDE THE MOVE', more);
  say('COMMENTS, IMPORTS, EXPORTS AND NAMES OF FILES THAT WERE ADDED', beside.filter(wires));
  const taken = [...files]
    .filter(([path]) => path !== from && isApp(path))
    .flatMap(([path, { removed }]) => removed.map((line) => ({ path, ...line })))
    .filter((line) => line.text.trim() && !wires(line));
  say('TAKEN OUT OF ANOTHER SCRIPT', taken);
  const others = [...files]
    .filter(([path]) => path !== from)
    .map(([path, { added, removed }]) => `  ${path}  +${added.length} -${removed.length}`);
  if (others.length) console.log(`\nALL OTHER FILES OF THE CHANGE\n${others.join('\n')}`);
  const turned = runs.filter(({ later }) => !later).length;
  const faults = [
    lost.length && `${lost.length} removed lines stand in no script of the app`,
    turned && `${turned} runs of lines arrived in another order`,
    taken.length && `${taken.length} lines were taken out of another script`,
    more.length && `${more.length} lines were added to another script beside the move`,
  ].filter(Boolean);
  if (!moved && !lost.length) {
    console.log(`\nNothing left ${from}: is this the right commit and the right file?`);
    process.exitCode = 2;
  } else {
    console.log(
      faults.length
        ? `\nThis is no pure move: ${faults.join('; ')}.`
        : '\nEvery line that left stands in a script of the app, in the same order and unchanged, and no other script changed.',
    );
    process.exitCode = faults.length ? 1 : 0;
  }
}
