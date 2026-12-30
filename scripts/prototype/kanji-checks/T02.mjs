/** T02 · two-plain-verifiers-on-the-required-check. Two plain programs, one that looks at the shape finder in a browser
 * and one that reads the kanji facts, pass today and are run by nobody. When this is true a change that breaks what they
 * guard cannot land.
 *
 * What a change must give this check: cases in tools/corridor-verifier-contracts.test.mjs that start both programs and
 * are red when one ends with an exit other than 0.
 * How it could be true for nothing: a case that starts the program and does not look at its exit. Each case is played
 * with a bad exit first, and then run for real; and neither program may have lost a demand that nobody explains (T03.mjs). */
import { heldByTheCheck } from './T01.mjs';

export const check = {
  id: 'T02',
  needs: 'source',
  async run(t) {
    const { ok, saw } = await heldByTheCheck(t, [
      ['prototypes/corridor/tools/verify-skip-left-parts.mjs', 0],
      ['prototypes/corridor/tools/test-kanji-trust.mjs', 0],
    ]);
    return { ok, saw };
  },
};
