/** M05 · host-smaller-and-ring-not-wider. The big file is really smaller by what moved out of it, and the new modules do
 * not lean on it in turn, so that the kanji module can one day stand without it.
 *
 * The lines moved are those of the declarations of every block that has moved whole (blocks.mjs); the comments that move
 * with them are more, and leave room for the lines that call the new files. The ring is the group of files that import
 * each other in a circle with corridor.js: today's has to lie inside the ground's list, file by file and import by
 * import, whatever the list in the checkout says. What else the tool that measures the ring looks at, such as which modules
 * import nothing at all, belongs to the repository's own test and not to this row.
 * How it could be true for nothing: with no block moved there is nothing to be shorter by, and the row is false. A new
 * file outside modules/ that imports the host would escape the tool that measures the ring, so every script of the app
 * that imports corridor.js at its start is compared with the ground as well. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BLOCKS, moveOf } from './blocks.mjs';
import {
  APP,
  appScripts,
  atGround,
  HOST,
  importsOf,
  runScript,
  short,
  some,
  tree,
} from './source.mjs';

const RATCHET = `${APP}modules/seams-cycle-ratchet.json`;
const lines = (text) => text.split('\n').length;

export const check = {
  id: 'M05',
  needs: 'source',
  async run(t) {
    const moved = Object.keys(BLOCKS)
      .map((id) => ({ id, ...moveOf(t, id) }))
      .filter((one) => one.moved);
    const shorter = lines(atGround(t, HOST)) - lines(t.read(HOST));
    const wanted = moved.reduce((sum, one) => sum + one.lines, 0);

    const folder = mkdtempSync(join(tmpdir(), 'kanji-ring-'));
    let ring;
    try {
      const list = join(folder, 'ratchet.json');
      writeFileSync(list, atGround(t, RATCHET));
      const { out, err } = await runScript(t, [
        `${APP}modules/verify-seams.mjs`,
        '--corridor',
        t.file(APP),
        '--ratchet',
        list,
        '--json',
      ]);
      if (!out.startsWith('{')) throw new Error(`the ring could not be read: ${err || out}`);
      ring = JSON.parse(out);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
    const leaning = appScripts(t).filter((path) => {
      if (!importsOf(t, path).some((one) => one.target === HOST && !one.late)) return false;
      const old = atGround(t, path);
      return (
        old === null ||
        !tree(old).body.some((one) => /(?:^|\/)corridor\.js$/u.test(one.source?.value ?? ''))
      );
    });
    const wider = [
      ...ring.offendingCycleEdges,
      ...leaning.map((path) => `${short(path)} -> corridor.js`),
    ].filter((one, at, all) => all.indexOf(one) === at);
    const size =
      `corridor.js is ${shorter} lines shorter than at the ground; ` +
      (moved.length
        ? `${moved.map(({ id }) => id).join(', ')} moved ${wanted} lines`
        : 'no kanji block has moved yet');
    return {
      ok: moved.length > 0 && shorter >= wanted && !wider.length,
      saw:
        `${size}; ` +
        (wider.length
          ? `the ring is wider: ${some(wider)}`
          : `the ring has ${ring.current.cycleNodeCount} files and ${ring.current.cycleEdgeCount} imports, none of them new`),
    };
  },
};
