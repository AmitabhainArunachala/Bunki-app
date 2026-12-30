/** P01 · boundary-paper-is-true. There is one paper that says which files are the kanji module and through which methods
 * the app and the module speak to each other, and it is right: nobody has to search 47,000 lines to find out.
 *
 * What a change must give this check: two files in docs/KANJI_STUDY_SUBSYSTEM/.
 *   boundary.json, with four lists of names, every path counted from the top of the repository:
 *     folders  the folders that belong to the kanji module whole, prototypes/corridor/poster among them
 *     files    every file of the module: all files in those folders, and the module's files that lie elsewhere
 *     shared   the files that are not the module's own and that it may import or fetch; never the host, and never a
 *              file of the ring of modules that import the host (modules/seams-cycle-ratchet.json)
 *     port     the names of the methods that posterHost() returns, 16 at the ground
 *   BOUNDARY.md, the same for a reader: it names every file of `files` and every method of `port`.
 * How it could be true for nothing: a paper that lists little. So every file in the kanji folders has to be on it, the
 * Wall's folder is always one of them, a script of modules/ that is named for kanji has to stand on one of the two lists,
 * the files that took a kanji screen out of corridor.js (blocks.mjs) have to stand on `files` whatever they are called,
 * and the port is compared with the object posterHost() returns in the code. */
import { BLOCKS, moveOf } from './blocks.mjs';
import {
  APP,
  boundary,
  filesUnder,
  inFolder,
  isFile,
  PAPERS,
  portOf,
  some,
  WALL,
} from './source.mjs';

export const check = {
  id: 'P01',
  needs: 'source',
  async run(t) {
    const port = portOf(t).map(([name]) => name);
    const wall = filesUnder(t, WALL);
    const paper = boundary(t);
    if (!paper)
      return {
        ok: false,
        saw: `no boundary paper; today the Wall's folder holds ${wall.length} files and posterHost() returns ${port.length} methods`,
      };
    const faults = [];
    const fault = (list, what) => list.length && faults.push(`${what}: ${some(list)}`);
    const ring = t
      .json(`${APP}modules/seams-cycle-ratchet.json`)
      .cycleNodes.map((path) => APP + path);

    if (!paper.folders.includes(WALL)) faults.push(`${WALL} is not among the kanji folders`);
    fault(
      paper.folders.filter((folder) => !filesUnder(t, folder).length),
      'empty or missing folders',
    );
    const listed = new Set([...paper.files, ...paper.shared]);
    fault(
      [...listed].filter((path) => !isFile(t, path)),
      'listed and not on disk',
    );
    const inside = paper.folders.flatMap((folder) => filesUnder(t, folder));
    fault(
      inside.filter((path) => !paper.files.includes(path)),
      'in the kanji folders and left out',
    );
    fault(
      filesUnder(t, `${APP}modules`).filter(
        (path) => /\/kanji-[\w-]+\.mjs$/u.test(path) && !listed.has(path),
      ),
      'named for kanji and on neither list',
    );
    const homes = Object.keys(BLOCKS).flatMap((id) => {
      const { moved, homes: files } = moveOf(t, id);
      return moved ? files : [];
    });
    fault(
      [...new Set(homes)].filter((path) => !paper.files.includes(path)),
      'hold a moved kanji screen and are not among the files',
    );
    fault(
      paper.shared.filter((path) => ring.includes(path) || inFolder(paper.folders, path)),
      'listed as shared and not shareable',
    );
    fault(
      port.filter((name) => !paper.port.includes(name)),
      'methods the paper leaves out',
    );
    fault(
      paper.port.filter((name, at) => !port.includes(name) || paper.port.indexOf(name) !== at),
      'methods posterHost() does not return, or named twice',
    );
    if (!isFile(t, `${PAPERS}/BOUNDARY.md`)) faults.push('BOUNDARY.md is missing');
    else {
      const text = t.read(`${PAPERS}/BOUNDARY.md`);
      const named = (word) =>
        new RegExp(`(?<![\\w-])${word.replace(/[.$]/gu, '\\$&')}(?![\\w-])`, 'u').test(text);
      fault(
        [...paper.files.map((path) => path.split('/').at(-1)), ...paper.port].filter(
          (one) => !named(one),
        ),
        'not named in BOUNDARY.md',
      );
    }
    return {
      ok: !faults.length,
      saw: faults.length
        ? faults.join('; ')
        : `the paper lists ${paper.files.length} files, ${paper.shared.length} shared ones and the ${port.length} methods of the port, as the code has them`,
    };
  },
};
