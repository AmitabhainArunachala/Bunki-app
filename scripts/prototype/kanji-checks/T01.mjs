/** T01 · twelve-passing-scripts-on-the-required-check. Twelve test scripts for kanji pass today, but no machine runs
 * them. When this is true they run for every change, with every one of their 135 cases, and a skipped case is red.
 *
 * What a change must give this check: cases in tools/corridor-verifier-contracts.test.mjs that start each script and
 * demand its count, as `requireContracts(file, cases)` does. A script that has gained cases may be asked for more.
 * How it could be true for nothing: a script that is named and may fail, a smaller count, or a case that is skipped.
 * So each case is played with a bad exit, a missing case and a skipped case, and then run for real. A script that was
 * emptied counts as well as one that is gone: an assertion that is no longer there needs its line on the paper of T03. */
import { onTheCheck, playContracts } from './contracts.mjs';
import { some } from './source.mjs';
import { paperOf, unexplained } from './T03.mjs';

const TOOLS = 'prototypes/corridor/tools/';
/** The scripts and the cases they had at the ground. */
export const TWELVE = [
  ['test-kanji-course.mjs', 33],
  ['test-kanji-structure.mjs', 14],
  ['test-kanji-structure-ui.mjs', 13],
  ['test-kanji-context.mjs', 12],
  ['test-kanji-rare-readings.mjs', 5],
  ['test-kanji-reference-facts.mjs', 6],
  ['kanji-context-host.test.mjs', 14],
  ['test-radical-visits.mjs', 5],
  ['test-shape-families.mjs', 11],
  ['test-shape-labels.mjs', 7],
  ['test-stroke-speed-control.mjs', 9],
  ['test-wall-locator.mjs', 6],
].map(([name, cases]) => [TOOLS + name, cases]);

/** What rows T01 to T04 have in common: the scripts are asked for strictly, the cases that ask for them pass, and no
 * script has lost a demand that the paper of T03 does not explain (T03 itself judges its paper more closely). */
export async function heldByTheCheck(t, scripts, { judge = true } = {}) {
  const { ready, missing, weak } = await onTheCheck(t, scripts);
  if (missing.length || weak.length)
    return {
      ok: false,
      ready,
      saw:
        `${ready.length} of ${scripts.length} scripts run in the required check` +
        (missing.length ? `; no machine runs ${some(missing)}` : '') +
        (weak.length ? `; ${some(weak)}` : ''),
    };
  const paper = judge ? paperOf(t) : {};
  const emptied = judge ? scripts.flatMap(([file]) => unexplained(t, file, paper[file])) : [];
  if (emptied.length)
    return {
      ok: false,
      ready,
      saw: `all ${scripts.length} scripts run in the required check, and ${emptied.length} demands are gone: ${some(emptied, 3)}`,
    };
  const run = await playContracts(
    t,
    ready.map(({ name }) => name),
  );
  const cases = ready.reduce((sum, one) => sum + (one.cases ?? 0), 0);
  return {
    ok: run.ok && !run.failed.length && !run.left,
    ready,
    saw:
      `all ${scripts.length} scripts run in the required check${cases ? ` with ${cases} cases` : ''}; ` +
      (run.failed.length ? `these fail now: ${some(run.failed)}` : 'they pass, none skipped'),
  };
}

export const check = {
  id: 'T01',
  needs: 'source',
  async run(t) {
    const { ok, saw } = await heldByTheCheck(t, TWELVE);
    return { ok, saw };
  },
};
