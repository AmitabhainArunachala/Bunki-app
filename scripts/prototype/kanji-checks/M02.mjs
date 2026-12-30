/** M02 · course-screens-move-out. The kanji course looks and works as it did, and its 54 declarations no longer stand in the big
 * file.
 *
 * What a change must give this check: every name of the block in a script of the app that corridor.js loads, under the
 * same name; the list is in blocks.mjs. A test may point at the new file; every assertion it had stays.
 * How it could be true for nothing: names left over as empty shells, a file nobody loads, or a test made weaker. So the
 * size that arrives is compared with what left, the way from corridor.js is followed, and the tests are compared with the
 * ground and run. */
import { movedWithItsTests } from './blocks.mjs';

export const check = {
  id: 'M02',
  needs: 'source',
  run: (t) => movedWithItsTests(t, 'M02'),
};
