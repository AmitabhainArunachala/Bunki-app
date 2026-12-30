/** The kanji changes of this run that have landed, read from GitHub: every pull request merged into `next` after the
 * ground of the run whose branch name begins with `claude/kanji-`. Used by G03 and G04. A change from any other branch that
 * touches the kanji module's own files is named beside them and not judged: it may belong to another line of work. */
import { GROUND, git, once } from './source.mjs';

/** The time the ground itself was made: the merge of pull request 385. */
export const groundTime = (t) =>
  Date.parse(git(t, 'show', '-s', '--format=%cI', GROUND).trim().split('\n').at(-1));

/** Every pull request that was merged into `next` after the ground, the oldest first. */
const landedChanges = (t) =>
  once(t, 'landed changes', () => {
    const since = groundTime(t);
    const found = [];
    for (let page = 1; page <= 10; page += 1) {
      const rows = t.gh(
        `{repo}/pulls?state=closed&base=next&sort=updated&direction=desc&per_page=100&page=${page}`,
      );
      if (!Array.isArray(rows)) throw new Error('GitHub gave no list of pull requests');
      found.push(...rows);
      if (rows.length < 100 || Date.parse(rows.at(-1).updated_at) < since) break;
    }
    return found
      .filter((one) => Date.parse(one.merged_at ?? 0) > since && one.merge_commit_sha !== GROUND)
      .sort((a, b) => a.merged_at.localeCompare(b.merged_at));
  });
const ofThisRun = (one) => one.head.ref.startsWith('claude/kanji-');
export const landedKanjiChanges = (t) => landedChanges(t).filter(ofThisRun);

const KANJI_FILE =
  /^(?:prototypes\/corridor\/(?:poster\/|modules\/kanji-)|docs\/KANJI_STUDY_SUBSYSTEM\/year-end-build\/held\/)/u;
/** A half sentence that names the changes from other branches that touched the kanji module's files; empty when none did. */
export function besideThem(t) {
  const names = once(t, 'kanji changes from other branches', () =>
    landedChanges(t)
      .filter((one) => !ofThisRun(one))
      .filter(({ number }) => {
        for (let page = 1; ; page += 1) {
          const files = t.gh(`{repo}/pulls/${number}/files?per_page=100&page=${page}`);
          if (
            files.some((one) =>
              [one.filename, one.previous_filename].some((path) => KANJI_FILE.test(path ?? '')),
            )
          )
            return true;
          if (files.length < 100) return false;
        }
      })
      .map((one) => `#${one.number} (${one.head.ref})`),
  );
  return names.length ? `; from other branches, not judged here: ${names.join(', ')}` : '';
}

/** The newest run of each check on one commit, by its name; with a time, the newest one that had begun by then. */
export function checkRuns(t, sha, by = null) {
  const byName = new Map();
  for (let page = 1; ; page += 1) {
    const { check_runs: runs } = t.gh(
      `{repo}/commits/${sha}/check-runs?filter=all&per_page=100&page=${page}`,
    );
    for (const run of runs) {
      if (by && !(Date.parse(run.started_at) <= Date.parse(by))) continue;
      const before = byName.get(run.name);
      if (!before || before.id < run.id) byName.set(run.name, run);
    }
    if (runs.length < 100) return byName;
  }
}

export const REQUIRED = 'next / core';
/** How a run ended, or how it stands; with a time, how it stood then. */
export const said = (run, by = null) => {
  if (!run) return 'not run';
  if (run.status !== 'completed') return run.status;
  return by && Date.parse(run.completed_at) > Date.parse(by) ? 'still running' : run.conclusion;
};
