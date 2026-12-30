/** G03 · walls-hold-per-change. No landed kanji change made the old main file longer, and none added a judge of the
 * learner, a store outside the learner's copy, a word panel or a hand-written colour.
 *
 * A landed kanji change is a pull request that was merged into `next` after the ground and whose branch name begins with
 * `claude/kanji-`. The size of corridor.js is measured here with git, at the merge base and at the landed head. The four
 * counts are measured by the job "next / core · walls" on the landed head, which compares them with the merge base.
 * A change from another branch that touches the kanji files is named and not judged.
 * How it could be true for nothing: with no landed change there is nothing to hold, so the row is then false. */
import { besideThem, checkRuns, landedKanjiChanges, said } from './landed.mjs';
import { git, HOST } from './source.mjs';

const WALLS = 'next / core · walls';

function commitHere(t, sha) {
  try {
    git(t, 'cat-file', '-e', `${sha}^{commit}`);
  } catch {
    git(t, 'fetch', '-q', 'origin', sha);
  }
}

/** Judges one pull request: { ok, saw }. */
export function wallsOf(t, pull) {
  const head = pull.head.sha;
  const into = pull.merged_at ? `${pull.merge_commit_sha}^1` : 'origin/next';
  if (pull.merged_at) commitHere(t, pull.merge_commit_sha);
  commitHere(t, head);
  const base = git(t, 'merge-base', into, head).trim();
  const size = (commit) => {
    const text = git(t, 'show', `${commit}:${HOST}`);
    return { lines: text.split('\n').length, bytes: Buffer.byteLength(text) };
  };
  const [from, to] = [size(base), size(head)];
  const [lines, bytes] = [to.lines - from.lines, to.bytes - from.bytes];
  const walls = said(checkRuns(t, head).get(WALLS));
  return {
    ok: lines <= 0 && bytes <= 0 && walls === 'success',
    saw: `#${pull.number}: corridor.js ${lines} lines, ${bytes} bytes; walls ${walls}`,
  };
}

export const check = {
  id: 'G03',
  needs: 'github',
  async run(t) {
    const landed = landedKanjiChanges(t);
    if (!landed.length) return { ok: false, saw: `no kanji change has landed yet${besideThem(t)}` };
    const judged = landed.map((pull) => wallsOf(t, pull));
    const broken = judged.filter(({ ok }) => !ok);
    return {
      ok: !broken.length,
      saw:
        (broken.length
          ? `${broken.length} of ${landed.length} landed changes broke a wall: ${broken.map(({ saw }) => saw).join(' · ')}`
          : `all ${landed.length} landed changes kept the walls: ${judged.map(({ saw }) => saw).join(' · ')}`) +
        besideThem(t),
    };
  },
};
