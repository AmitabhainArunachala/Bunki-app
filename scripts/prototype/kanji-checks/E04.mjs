/** E04 · one-scheduler-untouched. A learner has one memory of each kanji: no kanji file has a scheduler of its own or
 * works out a due date, and the test that watches over it is the one that watched at the ground.
 *
 * It is true from the start and has to stay so for the whole run. Once it is pinned, other people's work may
 * change the test, because a new room of the app that goes through the one door has to be added to its lists. What may
 * never come onto them is a kanji file.
 * How it could be true for nothing: a test that was opened for one more file. So tools/srs-one-engine.test.mjs is
 * compared with the ground letter by letter before it is run, and the kanji files are read here once more by the names of
 * the scheduler's files, also when they reach one by way of another file.
 * At the ground one line of poster/poster-data.mjs compares a due date with its own clock. It serves only a host without
 * `getKanjiStanding`, which Bunki's always has, and the test does not see it. The row lets that line be and is false as
 * soon as there is a second. */
import {
  APP,
  atGround,
  boundary,
  git,
  GROUND,
  isFile,
  kanjiScripts,
  reached,
  short,
  some,
  unitTests,
} from './source.mjs';

const TEST = 'tools/srs-one-engine.test.mjs';
const SCHEDULER = /\/(?:srs-days|srs-core|ts-fsrs)\.mjs$/u;

/** Where a file compares a due date with a clock of its own. */
const ownClock = (path, text) =>
  text
    .split('\n')
    .flatMap((line, at) =>
      /^(?!\s*(?:\/\/|\*)).*(?:\bdue\w*\)?(?:\.getTime\(\))?\s*<=?\s*(?:now\b|Date\.now\(\))|(?:\bnow|Date\.now\(\))\s*>=?\s*[\w.]*\bdue\w*)/iu.test(
        line,
      )
        ? [`${short(path)}:${at + 1}`]
        : [],
    );

export const check = {
  id: 'E04',
  needs: 'source',
  async run(t) {
    const files = [...new Set([...kanjiScripts(t), ...(boundary(t)?.files ?? [])])].filter(
      (path) => /\.m?js$/u.test(path) && isFile(t, path),
    );
    const faults = [];
    const named = (text) => files.filter((path) => text.includes(`'${short(path)}'`));
    const letIn = named(t.read(TEST)).filter((path) => !named(atGround(t, TEST)).includes(path));
    if (letIn.length) faults.push(`${TEST} lets in ${some(letIn.map(short))}`);
    const same = t.read(TEST) === atGround(t, TEST);
    if (!same && !t.settled('E04')) faults.push(`${TEST} is not the one of the ground`);
    // the way through the host is W01's: until it is cut, the host itself stands between the Wall and the scheduler
    const ways = [...reached(t, files, { late: false })].filter(([path]) => SCHEDULER.test(path));
    if (ways.length)
      faults.push(
        `a kanji file reaches the scheduler: ${some(ways.map(([, way]) => way.map(short).join(' > ')))}`,
      );
    const own = files.flatMap((path) => ownClock(path, t.read(path)));
    const before = files.flatMap((path) => ownClock(path, atGround(t, path) ?? ''));
    if (own.length > before.length)
      faults.push(`a new place works out by itself what is due: ${some(own)}`);
    const { ok, passed, failed } = await unitTests(t, TEST);
    if (!ok) faults.push(`${TEST} fails: ${some(failed)}`);
    return {
      ok: !faults.length,
      saw: faults.length
        ? faults.join('; ')
        : `the test ${same ? `is the one of ${git(t, 'rev-parse', '--short=9', GROUND).trim()}` : 'names no kanji file more than at the ground'} and passes (${passed} cases); none of ${files.length} kanji scripts (${short(`${APP}poster`)} and what the paper lists) reaches the scheduler` +
          (own.length
            ? `; ${some(own)} keeps a clock of its own for a host that gives no standing, as at the ground`
            : ''),
    };
  },
};
