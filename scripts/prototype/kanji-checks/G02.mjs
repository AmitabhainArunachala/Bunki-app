/** G02 · scoreboard-runs. One command says for every row of the run whether it is true or false, and ends well while
 * rows are still false: it measures the climb and holds nobody up.
 *
 * The whole board is not run inside the board. The runner is started on a small stand-in for the app in which three rows
 * are false for a known reason, and has to print one line for each, in order, with the word "false", and end with 0.
 * How it could be true for nothing: a board that runs and leaves rows out. So every row of the run needs a check file of
 * its own that the runner can load, and the runner's own list has to be the list of the seed. */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HOST, isFile, runScript, some, WALL } from './source.mjs';

const RUNNER = 'scripts/prototype/kanji-scoreboard.mjs';
const SEED = 'docs/KANJI_STUDY_SUBSYSTEM/year-end-build/scoreboard.seed.json';
const TRIED = ['P01', 'W01', 'W02'];
/** Prints the runner's rows, and those whose check is missing or is no check. */
const ASK = `
const [runner] = process.argv.slice(-1);
const { rowsOf } = await import(runner);
const listed = rowsOf('run').map(({ id }) => id);
const empty = [];
for (const id of listed) {
  const { check } = await import(new URL('kanji-checks/' + id + '.mjs', runner)).catch((error) => {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    return {};
  });
  if (check?.id !== id || typeof check.run !== 'function') empty.push(id);
}
console.log(JSON.stringify({ listed, empty }));
`;

export const check = {
  id: 'G02',
  needs: 'source',
  async run(t) {
    if (!isFile(t, RUNNER)) return { ok: false, saw: 'there is no scoreboard to run' };
    const wanted = t
      .json(SEED)
      .rows.filter(({ window }) => window === 'run')
      .map(({ id }) => id);
    // asked in a process of its own: this board is still running and cannot be loaded a second time from inside
    const asked = await runScript(t, [
      '--input-type=module',
      '-e',
      ASK,
      pathToFileURL(t.file(RUNNER)).href,
    ]);
    if (asked.code !== 0) throw new Error(`the runner's list cannot be read: ${asked.err}`);
    const { listed, empty } = JSON.parse(asked.out);
    if (listed.join() !== wanted.join())
      return {
        ok: false,
        saw: `the runner lists ${listed.length} rows, the seed ${wanted.length}`,
      };

    // an app of two files whose Wall still loads the host and reads the sky's global name
    const stand = mkdtempSync(join(tmpdir(), 'kanji-scoreboard-'));
    try {
      const put = (path, text) => {
        mkdirSync(dirname(join(stand, path)), { recursive: true });
        writeFileSync(join(stand, path), text);
      };
      put(HOST, 'function posterHost() {\n  return { openEntry() {} };\n}\nposterHost();\n');
      put(
        `${WALL}/wall.mjs`,
        "export const mount = () => import('../corridor.js');\nwindow.__SKY__?.setPaused(true);\n",
      );
      // the stand-in is no checkout, and on a pull request GitHub names the branch the change goes into
      const { code, out } = await runScript(
        t,
        [t.file(RUNNER), '--repo', stand, '--only', TRIED.join(), '--no-github'],
        { more: { GITHUB_BASE_REF: 'next' } },
      );
      const lines = out
        .split('\n')
        .filter((line) => /^(?:true|false|broken|unwritten|unmeasured)\s/u.test(line));
      const right =
        lines.length === TRIED.length &&
        lines.every((line, index) => new RegExp(`^false\\s+${TRIED[index]}\\s`, 'u').test(line));
      return {
        ok: code === 0 && right && !empty.length,
        saw:
          `on a stand-in with ${TRIED.length} false rows the runner printed ${lines.length} lines` +
          `${right ? '' : ' and not the right ones'} and ended with ${code}; ` +
          (empty.length
            ? `${empty.length} of ${wanted.length} rows have no check: ${some(empty, 8)}`
            : `all ${wanted.length} rows of the run have a check`),
      };
    } finally {
      rmSync(stand, { recursive: true, force: true });
    }
  },
};
