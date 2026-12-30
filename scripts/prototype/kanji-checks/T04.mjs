/** T04 · quest-verifiers-run. The two programs that guard a learner's quests in the kanji course run for every change,
 * with the built modules they ask for.
 *
 * What a change must give this check: cases in tools/corridor-verifier-contracts.test.mjs that start both programs with
 * `--modules=<folder of a built site>` and are red when one ends with an exit other than 0. Both print how many of their
 * cases passed and end with 1 when one did not.
 * `needs` says 'browser' only because that is how a check is given the built site: the run hands its folder to the unit
 * tests as KAIRO_SITE_DIR, as the required check does.
 * How it could be true for nothing: a program asked for a single case (`--case=`), or one that lost its failing cases. So
 * neither may be asked for less than everything, and a demand of the ground that is gone from one of them, an assertion as
 * well as a case, needs its line on the paper of T03, docs/KANJI_STUDY_SUBSYSTEM/year-end-build/judged-scripts.json. */
import { heldByTheCheck } from './T01.mjs';

const TWO = ['verify-m4-quests.mjs', 'verify-m4-quest-adapter.mjs'];

export const check = {
  id: 'T04',
  needs: 'browser',
  async run(t) {
    const files = TWO.map((name) => `prototypes/corridor/tools/${name}`);
    const { ok, ready, saw } = await heldByTheCheck(
      t,
      files.map((file) => [file, 0]),
    );
    const faults = [];
    for (const { script, args } of ready) {
      if (!args.some((one) => /^--modules(?:=.|$)/u.test(one)))
        faults.push(`${script.split('/').at(-1)} gets no --modules`);
      if (args.some((one) => one.startsWith('--case')))
        faults.push(`${script.split('/').at(-1)} is asked for one case only`);
    }
    return { ok: ok && !faults.length, saw: [saw, ...faults].join('; ') };
  },
};
