/** P02 · kanji-papers-kept-current. Whoever comes after this run can read, for each thing that was made true, where the
 * learner meets it, which data stand behind it, what the learner does, what that does to the study record, and which
 * test holds it.
 *
 * What a change must give this check: one paper row for each true row of this run,
 * docs/KANJI_STUDY_SUBSYSTEM/year-end-build/held/<ID>.json, with these six fields in words:
 *   row       the row's id
 *   surface   the screen or the part of the repository
 *   data      the data it stands on, with their revision
 *   action    what the learner does there
 *   record    what that does to the study record, and be it nothing
 *   test      the test that holds it, by its path
 * Left out are the rows that ask GitHub (G01, G03, G04), which no test of the repository can hold, and this row itself.
 * How it could be true for nothing: rows of empty or repeated words. So each field has to say something of its own, and
 * the test it names has to exist. It runs last and needs the whole board, so with `--only` it gives no answer. */
import { isFile, some } from './source.mjs';

const FOLDER = 'docs/KANJI_STUDY_SUBSYSTEM/year-end-build/';
const FIELDS = ['surface', 'data', 'action', 'record', 'test'];
const APART = new Set(['G01', 'G03', 'G04', 'P02']);

export const check = {
  id: 'P02',
  needs: 'board',
  run(t) {
    const seed = `${FOLDER}scoreboard.seed.json`;
    if (!isFile(t, seed))
      return { ok: false, saw: 'the papers of this build are not here, so no true row has one' };
    const rows = t.json(seed).rows.filter(({ id, window }) => window === 'run' && !APART.has(id));
    const measured = rows.filter(({ id }) => ['true', 'false'].includes(t.results.get(id)?.state));
    if (measured.length < rows.length * 0.8)
      throw new Error(`only ${measured.length} of ${rows.length} rows were measured with this one`);
    const papers = new Map();
    for (const name of t.list(`${FOLDER}held`).filter((one) => one.endsWith('.json'))) {
      const paper = t.json(`${FOLDER}held/${name}`);
      papers.set(name.slice(0, -5), paper);
    }
    const holds = measured.filter(({ id }) => t.results.get(id).state === 'true');
    const missing = holds.filter(({ id }) => !papers.has(id)).map(({ id }) => id);
    const poor = [];
    for (const { id } of holds) {
      const paper = papers.get(id);
      if (!paper) continue;
      const words = FIELDS.map((field) => String(paper[field] ?? '').trim());
      const thin = FIELDS.filter(
        (field, at) => words[at].length < 8 || words.indexOf(words[at]) < at,
      );
      if (paper.row !== id) thin.push('row');
      const tests = words[4].match(/[\w./-]+\.(?:mjs|cjs|js|ts)\b/gu) ?? [];
      if (
        !tests.length ||
        tests.some(
          (path) =>
            !t.list(path.slice(0, path.lastIndexOf('/') + 1)).includes(path.split('/').at(-1)),
        )
      )
        thin.push('a test that exists');
      if (thin.length) poor.push(`${id} (${[...new Set(thin)].join(', ')})`);
    }
    const said = `${holds.length} rows of this run are true`;
    return {
      ok: holds.length > 0 && !missing.length && !poor.length,
      saw: [
        said,
        missing.length ? `without a paper row: ${some(missing, 8)}` : '',
        poor.length ? `not filled: ${some(poor)}` : '',
        holds.length && !missing.length && !poor.length ? 'and each has its paper row, filled' : '',
      ]
        .filter(Boolean)
        .join('; '),
    };
  },
};
