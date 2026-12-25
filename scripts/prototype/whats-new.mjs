#!/usr/bin/env node
/** "New in this build" tells the truth about this build, or this fails.
 *
 * prototypes/corridor/whats-new.mjs lists what changed since the last build the owner was shown (its SINCE). Every
 * commit since then that touches the app must say which row it belongs to, or why nobody can see it:
 *
 *   Whats-new: study-room                 a line of the commit message, one row id or several with commas
 *   Whats-new: none, only a comment       nothing a person can see, and the reason
 *
 * A commit written without the line is named in scripts/prototype/whats-new-commits.json instead. It fails when
 *   - a commit that touches the app says neither (a change with no row),
 *   - a commit names a row the list does not have,
 *   - a row has no commit since SINCE (a row with no change), or
 *   - SINCE is not in this build's history.
 *
 * When a build has been shown: move SINCE to that build's commit and its date, take every row out, and empty both
 * lists of whats-new-commits.json.
 *
 *   node scripts/prototype/whats-new.mjs        prints the rows with their commits, exit 1 on a problem
 * tools/whats-new.test.mjs runs it in the required check. */
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROWS, SINCE } from '../../prototypes/corridor/whats-new.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
/** what the app is made of; its checks, their tools and this list itself are not */
export const APP_PATHS = [
  'prototypes/corridor',
  ':(exclude)prototypes/corridor/tools',
  ':(exclude,glob)prototypes/corridor/**/*.test.mjs',
  ':(exclude)prototypes/corridor/modules/verify-seams.mjs',
  ':(exclude)prototypes/corridor/modules/seams-cycle-ratchet.json',
  ':(exclude)prototypes/corridor/whats-new.mjs',
];

/** the commits since `since` that touch the app, oldest last: { sha, title, message } */
export function appCommits(since, root = ROOT) {
  const git = (...args) =>
    execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  try {
    git('merge-base', '--is-ancestor', since, 'HEAD');
  } catch {
    throw new Error(
      `SINCE (${since.slice(0, 9)}) is not in this build's history. A shallow checkout needs its whole history (fetch-depth: 0); otherwise point SINCE at the last build that was shown.`,
    );
  }
  return git(
    'log',
    '--no-merges',
    '--format=%H%x1f%s%x1f%B%x1e',
    `${since}..HEAD`,
    '--',
    ...APP_PATHS,
  )
    .split('\x1e')
    .map((row) => row.trim())
    .filter(Boolean)
    .map((row) => {
      const [sha, title, message] = row.split('\x1f');
      return { sha, title, message };
    });
}

/** Pure: which row each commit belongs to, and everything that is wrong. */
export function accountFor({ commits, rows, named }) {
  const ids = new Set(rows.map((row) => row.id));
  const byRow = new Map(rows.map((row) => [row.id, []]));
  const problems = [];
  const listed = (sha) =>
    Object.entries(named.rows)
      .filter(([, shas]) => shas.some((part) => sha.startsWith(part)))
      .map(([id]) => id);
  for (const { sha, title, message } of commits) {
    const short = sha.slice(0, 9);
    const said = [...message.matchAll(/^whats-new:[ \t]*(.+)$/gim)].map((match) => match[1].trim());
    const quietly = Object.keys(named.none).some((part) => sha.startsWith(part));
    const wanted = new Set(listed(sha));
    let none = quietly;
    for (const line of said) {
      const why = /^none\b[\s,:.-]*(.*)$/iu.exec(line);
      if (why) {
        none = true;
        if (why[1].length < 8)
          problems.push(`${short} "${title}" says "none" without saying why nobody can see it.`);
      } else for (const id of line.split(',')) if (id.trim()) wanted.add(id.trim());
    }
    if (!wanted.size && !none)
      problems.push(
        `${short} "${title}" changes the app and no row of "New in this build" says so. Add its row to prototypes/corridor/whats-new.mjs and a line "Whats-new: <row id>" to the commit, or "Whats-new: none, <why nobody can see it>".`,
      );
    for (const id of wanted) {
      if (ids.has(id)) byRow.get(id).push(`${short} ${title}`);
      else
        problems.push(`${short} "${title}" names the row "${id}", which the list does not have.`);
    }
  }
  for (const [id, of] of byRow)
    if (!of.length)
      problems.push(
        `The row "${id}" has no change since the last build that was shown. An old row leaves the list.`,
      );
  return { byRow, problems };
}

export function checkWhatsNew(root = ROOT) {
  const named = JSON.parse(
    readFileSync(resolve(root, 'scripts/prototype/whats-new-commits.json'), 'utf8'),
  );
  return accountFor({ commits: appCommits(SINCE.sha, root), rows: ROWS, named });
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { byRow, problems } = checkWhatsNew();
  for (const [id, commits] of byRow) console.log(`${id}\n  ${commits.join('\n  ') || '(none)'}`);
  for (const problem of problems) console.error(`\nPROBLEM  ${problem}`);
  console.log(`\n${byRow.size} rows, ${problems.length} problems, counted from ${SINCE.date}.`);
  process.exit(problems.length ? 1 : 0);
}
