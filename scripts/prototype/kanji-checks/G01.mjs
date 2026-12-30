/** G01 · ground-required-check-green. The version the kanji work starts from is a sound one: the required check passed on
 * it, and both size walls hold in the checkout that is judged.
 *
 * The ground is 41ec1c123, a merge commit. GitHub runs the required check on the head of a pull request and never on the
 * merge, so the check run is read on the merged head, d1a8cfa78, and only counts because the two have the same files.
 * How it could be true for nothing: a check run of another commit, or a merge that changed something. The two trees are
 * compared, and the name and result of the run are read from GitHub each time. */
import { checkRuns, REQUIRED, said } from './landed.mjs';
import { git, GROUND } from './source.mjs';

export const check = {
  id: 'G01',
  needs: 'github',
  async run(t) {
    const treeAt = (commit) => git(t, 'rev-parse', `${commit}^{tree}`).trim();
    const [, head] = git(t, 'show', '-s', '--format=%P', GROUND).trim().split(' ');
    const same = treeAt(GROUND) === treeAt(head);
    const run = said(checkRuns(t, head).get(REQUIRED));
    const walls = ['old-file-wall', 'four-walls'].map((name) => {
      try {
        t.run('node', [`scripts/ci/${name}.mjs`, 'origin/next'], {
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        return [name, 'holds'];
      } catch (error) {
        if (!/^::error title=/mu.test(String(error.stdout))) throw error;
        return [name, 'does not hold'];
      }
    });
    return {
      ok: same && run === 'success' && walls.every(([, state]) => state === 'holds'),
      saw:
        `"${REQUIRED}" on ${head.slice(0, 9)}: ${run}; its files are ${same ? '' : 'not '}those of the ground ` +
        `${GROUND.slice(0, 9)}; ${walls.map((one) => one.join(' ')).join(', ')}`,
    };
  },
};
