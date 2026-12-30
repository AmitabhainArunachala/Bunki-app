/** The rungs of the kanji climb that hold. A row of the kanji scoreboard that has become true is pinned by a paper row of
 * its own, docs/KANJI_STUDY_SUBSYSTEM/year-end-build/held/<ID>.json, in the change that made it true. From then on its
 * check runs inside the required check, on the built site: a change that takes the rung away is red.
 *
 * The rows are shared out over tools/kanji-rungs-1.test.mjs to -3, so that they run in different parts of the required
 * check. What a row asks of GitHub cannot be asked there; that is held by the landing itself, which looks at every change
 * (`node scripts/prototype/kanji-checks/G04.mjs <number>`).
 *
 * Two things are read from `next`, because the change itself cannot be asked for them: no paper row may be taken away
 * together with its rung, and a change that wins a rung may not touch the checks. This needs the whole history, as some rows
 * do. Every workflow that runs the unit tests fetches it (`fetch-depth: 0`); one that did not would be red here. */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { describe, expect, it } from 'vitest';
import { before, heldRows, ROOT, rowsOf, runRows } from '../kanji-scoreboard.mjs';

export const PARTS = 3;
/** What a paper row says besides its id: where, on which data, what the learner does, what it writes, which test. */
const SAID = ['surface', 'data', 'action', 'record', 'test'];

const ask = (ids) =>
  runRows(ids, { site: process.env.KAIRO_SITE_DIR || '', github: false, held: true });
const lost = (results) => results.filter(({ state }) => !['true', 'unmeasured'].includes(state));

export function holdRungs(part) {
  const held = heldRows();
  const known = new Set(rowsOf('all').map(({ id }) => id));
  const mine = held.map(({ row }) => row).filter((_, index) => index % PARTS === part - 1);

  describe(`the rows of the kanji scoreboard that hold, part ${part} of ${PARTS}`, () => {
    it('each paper row names a row of the seed and says where it is, what the learner does and what it writes', () => {
      for (const row of held) {
        expect(known.has(row.row), `${row.file} names no row of the seed`).toBe(true);
        expect(row.file.endsWith(`/${row.row}.json`), `${row.file} is named for another row`).toBe(
          true,
        );
        for (const what of SAID)
          expect(
            String(row[what] ?? '').trim().length,
            `${row.file} says nothing under "${what}"`,
          ).toBeGreaterThan(7);
        // P02 asks for this too, and nothing holds that row: a file is named from the top of the repository
        const named = row.test.match(/[\w./-]+\.(?:mjs|cjs|js|ts)\b/gu) ?? [];
        expect(named.length, `${row.file} names no test`).toBeGreaterThan(0);
        expect(
          named.filter((file) => !existsSync(join(ROOT, file))),
          `${row.file} names a file that is not there`,
        ).toEqual([]);
      }
    });

    // once is enough, and a case left out would count as skipped, which the required check refuses
    if (part === 1)
      it('no rung is taken away, and a change that wins one leaves the checks alone', () => {
        const then = before();
        if (!then) return console.warn('next is not known here: nothing can be said of its rows');
        const files = held.map(({ file }) => file);
        expect(then.held.filter((file) => !files.includes(file))).toEqual([]);
        if (files.some((file) => !then.held.includes(file))) expect(then.touched).toEqual([]);
      });

    it('every one of them is still true', { timeout: 25 * 60_000 }, async () => {
      const first = lost(await ask(mine));
      // A slow machine can let a wait run out. A rung that is gone is still gone when it is asked again, alone.
      for (const { id, state, saw } of first) console.warn(`${id} was ${state} at first: ${saw}`);
      const second = first.length ? lost(await ask(first.map(({ id }) => id))) : [];
      expect(second.map(({ id, state, saw }) => [id, state, saw])).toEqual([]);
    });
  });
}
