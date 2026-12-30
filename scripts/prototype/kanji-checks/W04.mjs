/** W04 · wall-works-as-before. The Wall lost its ties to the host and nothing a learner does on it changed: every case
 * that was written for it before still stands and passes, the owner's must that the level slider moves the Wall (M10)
 * among them.
 *
 * It is true only after W01, W02 and W03 are: before that nothing has been cut and "as before" says nothing.
 * "Unchanged" is read as: every case and every assertion of the ground is still in the file (same-tests.mjs), and cases
 * may be added. What prepares a case may change, because it has to: tools/poster-visit.test.mjs gives the Wall its sky as
 * `window.__SKY__` today, and after W02 it has to hand it over through the port.
 * How it could be true for nothing: tests that no longer ask for the old thing, or that are switched off. So the files are
 * compared with the ground, and then run: 16 files whole, and of tools/level-window.test.mjs the cases on the app (the
 * cases with planted faults prove the tool, not the Wall, and take half a minute more). */
import { lostDemands } from './same-tests.mjs';
import {
  atGround,
  git,
  GROUND,
  inPairs,
  isFile,
  nodeTests,
  once,
  some,
  unitTests,
} from './source.mjs';
import { check as W01 } from './W01.mjs';
import { check as W02 } from './W02.mjs';
import { check as W03 } from './W03.mjs';

const RAILS = 'scripts/ci/poster-rails.node.mjs';
const LEVEL = 'tools/level-window.test.mjs';
const ON_THE_APP = '^the level is a window (?!planted)';

/** The Wall's test files at the ground: 15 of its own, the owner's musts, the level's window and the rails. */
const wallTests = (t) =>
  once(t, 'wall tests', () => {
    const own = git(t, 'ls-tree', '--name-only', GROUND, 'tools/')
      .split('\n')
      .filter((path) => /^tools\/poster-[\w-]+\.test\.mjs$/u.test(path));
    if (own.length !== 15) throw new Error(`the ground has ${own.length} test files of the Wall`);
    return ['tools/musts.test.mjs', LEVEL, ...own, RAILS];
  });

/** Row E01 gives the way into the Wall its new name; a test that names it means the same thing by either. */
const oneName = (text) => text.replace(/\bmountKanjiPoster\b/gu, 'mountKanji');

/** Which of some test files lost a demand since the ground, in words, for a row. That comparison proves the change that
 * cuts the ties or moves a screen. Once the row is settled the files only have to be there and pass: somebody else may
 * have good reason to rename a case, or to build a must that stands in them as a todo. */
export const weakened = (t, id, files) =>
  files.flatMap((file) => {
    if (!isFile(t, file)) return [`${file} is gone`];
    if (t.settled(id)) return [];
    const [before, now] = [atGround(t, file), t.read(file)].map(oneName);
    const { lost } = lostDemands(before, now);
    return lost.length ? [`${file} lost ${lost.length}: ${some(lost, 2)}`] : [];
  });

/** Runs test files and names what does not pass. */
export async function runTests(t, files) {
  const results = await inPairs(
    files.map((file) => async () => {
      if (file.endsWith('.node.mjs')) {
        const run = await nodeTests(t, file);
        const bad = run.code !== 0 || !run.pass || run.skipped || run.todo;
        return { passed: run.pass ?? 0, bad: bad ? [file] : [] };
      }
      const run = await unitTests(t, file, file === LEVEL ? ON_THE_APP : '');
      const old = (atGround(t, file).match(/\b(?:test|it)\.todo\(/gu) ?? []).length;
      if (run.ok && run.left <= old) return { passed: run.passed, bad: [] };
      return { passed: run.passed, bad: [`${file} (${some(run.failed, 2) || 'cases left out'})`] };
    }),
  );
  return {
    passed: results.reduce((sum, one) => sum + one.passed, 0),
    bad: results.flatMap((one) => one.bad),
  };
}

export const check = {
  id: 'W04',
  needs: 'source',
  async run(t) {
    const cut = await Promise.all([W01, W02, W03].map(async (one) => [one.id, await one.run(t)]));
    const open = cut.filter(([, { ok }]) => !ok).map(([id]) => id);
    const files = wallTests(t);
    const lost = weakened(t, 'W04', files);
    if (open.length || lost.length)
      return {
        ok: false,
        saw: [
          open.length && `the ties are not cut yet (${open.join(', ')} false)`,
          lost.length
            ? `${lost.length} test files demand less than before: ${some(lost, 2)}`
            : `the ${files.length} test files of the Wall still demand all they did`,
        ]
          .filter(Boolean)
          .join('; '),
      };
    const { passed, bad } = await runTests(t, files);
    return {
      ok: !bad.length,
      saw: bad.length
        ? `${bad.length} of ${files.length} test files do not pass: ${some(bad, 3)}`
        : `the ties are cut, and the ${files.length} test files of the Wall pass with every demand they had (${passed} cases)`,
    };
  },
};
