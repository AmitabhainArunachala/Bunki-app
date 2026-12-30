/** L04 · unit-table-arrives. Nothing changes for the learner yet. The order of study that was worked out in November,
 * 152 units over the 2,136 everyday kanji, is in the repository, so that a later step can teach from it.
 *
 * What a change must give this check:
 *   docs/KANJI_STUDY_SUBSYSTEM/units/units.json   { "units": [ { "id", "title", "prerequisites": [ids], "kanji" } ] },
 *     where `kanji` is a list of the characters, or of objects that name the character as `glyph`
 *   docs/KANJI_STUDY_SUBSYSTEM/units/README.md    the paper: what the table is, where it comes from, what it is not
 * The table exists as a draft in commit e65b4e532a1b40f28b483e13397aacf03671aa9f of the branch
 * claude/l3b-wave-20261107, in prototypes/corridor/data/kanji-units/manifest-draft/MANIFEST-DRAFT.md, as one fenced block
 * of JSON. Its lines on who wrote it name a maker of models; leave those out.
 * How it could be true for nothing: 152 empty or invented units. So the units, their kanji and the order have to be the
 * draft's, by a mark of the whole table that is written below. That, the number and "no screen reads it" are true of its
 * arrival. Once the row is settled the table may be corrected and taught from, and only its own order is asked for. */
import { createHash } from 'node:crypto';
import { appScripts, some } from './source.mjs';

const FOLDER = 'docs/KANJI_STUDY_SUBSYSTEM/units/';
/** The draft's units as `id:kanji`, one line each. */
const DRAFT = '57672fc1b43b8fad5af4138487588ae6bc9d4406ac67d19cf805ed08c3c28e57';
const glyphs = (unit) => [...(unit.kanji ?? [])].map((one) => one?.glyph ?? one);

export const check = {
  id: 'L04',
  needs: 'source',
  run(t) {
    const missing = ['units.json', 'README.md'].filter((name) => !t.list(FOLDER).includes(name));
    if (missing.length)
      return {
        ok: false,
        saw: `there is no ${missing.map((name) => FOLDER + name).join(' and no ')}`,
      };
    const { units } = t.json(`${FOLDER}units.json`);
    if (!Array.isArray(units)) throw new Error(`${FOLDER}units.json has no list \`units\``);
    const all = units.flatMap(glyphs);
    const ids = new Set(units.map(({ id }) => id));
    const core = t.json('prototypes/corridor/data/share_alike/kanji.json');
    const known = new Set([
      ...t.json('prototypes/corridor/sky/star7/wall.json').wall.chars,
      ...Object.keys(core.kanji ?? core),
    ]);
    const faults = [];
    const settled = t.settled('L04');
    if (ids.size !== units.length || (units.length !== 152 && !settled))
      faults.push(`${units.length} units with ${ids.size} names, not 152`);
    const twice = [...new Set(all.filter((one, at) => all.indexOf(one) !== at))];
    if (twice.length) faults.push(`in two units: ${some(twice)}`);
    const unknown = all.filter((one) => !known.has(one));
    if (unknown.length) faults.push(`not known to the app: ${some(unknown)}`);
    const loose = units.filter(({ prerequisites = [] }) =>
      prerequisites.some((id) => !ids.has(id)),
    );
    if (loose.length)
      faults.push(`come after a unit that is not there: ${some(loose.map(({ id }) => id))}`);
    const mark = createHash('sha256')
      .update(units.map((unit) => `${unit.id}:${glyphs(unit).join('')}`).join('\n'))
      .digest('hex');
    if (mark !== DRAFT && !settled)
      faults.push('the units and their kanji are not those of the draft');
    const paper = t.read(`${FOLDER}README.md`);
    if (
      paper.length < 400 ||
      !paper.includes(String(units.length)) ||
      !paper.includes('units.json')
    )
      faults.push('the paper does not say what the table is');
    const readers = appScripts(t).filter((path) =>
      /KANJI_STUDY_SUBSYSTEM\/units|\bunits\/units\.json|kanji-units\//u.test(t.read(path)),
    );
    if (readers.length && !settled) faults.push(`a screen reads it already: ${some(readers)}`);
    return {
      ok: !faults.length,
      saw: faults.length
        ? faults.join('; ')
        : `${units.length} units with ${all.length} kanji, none twice, all known to the app` +
          (readers.length ? '' : '; no screen reads the table'),
    };
  },
};
