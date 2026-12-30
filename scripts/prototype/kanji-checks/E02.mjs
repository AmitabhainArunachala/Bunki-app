/** E02 · entry-in-the-offline-lists. A learner who has opened Bunki once can open the Wall without a network: the one file
 * that starts it, and every script it needs, are on the list the app keeps for offline use.
 *
 * What a change must give this check: the entry file of E01, by its path, in the list `EXTRAS` or `SHELL` of
 * prototypes/corridor/sw.js, where the other files of the Wall stand.
 * How it could be true for nothing: the path in a comment, or the entry without what it imports. So the list is read as
 * code, the scripts the entry loads at once have to stand on it too, and tools/sw-shell.test.mjs is run. */
import { ENTRY, entryFiles } from './E01.mjs';
import { APP, reached, short, some, treeOf, unitTests, walk } from './source.mjs';
import { weakened } from './W04.mjs';

const TEST = 'tools/sw-shell.test.mjs';

export const check = {
  id: 'E02',
  needs: 'source',
  async run(t) {
    const listed = new Set();
    walk(treeOf(t, `${APP}sw.js`), (node) => {
      if (node.type === 'ArrayExpression')
        for (const one of node.elements)
          if (typeof one?.value === 'string') listed.add(one.value.replace(/^\.\//u, ''));
    });
    if (!listed.has('poster/poster.css'))
      throw new Error('the offline list of sw.js was not found');
    const [entry, ...more] = entryFiles(t);
    if (!entry || more.length)
      return {
        ok: false,
        saw: `there is no one entry file: ${more.length ? 'several files export' : 'no file exports'} ${ENTRY}`,
      };
    const missing = [...reached(t, [entry], { late: false }).keys()]
      .map(short)
      .filter((path) => !listed.has(path));
    if (missing.length) return { ok: false, saw: `not on the offline list: ${some(missing)}` };
    const lost = weakened(t, 'E02', [TEST]);
    const { ok, passed, failed } = await unitTests(t, TEST);
    return {
      ok: ok && !lost.length,
      saw: lost.length
        ? lost[0]
        : ok
          ? `${short(entry)} and what it loads are on the offline list, and the ${passed} cases of sw-shell pass`
          : `${short(entry)} is on the offline list, and sw-shell fails: ${some(failed)}`,
    };
  },
};
