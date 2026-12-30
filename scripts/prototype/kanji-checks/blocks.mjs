/** The four blocks of kanji screens that leave the big file (rows M01 to M05): the names each one declares at the ground,
 * and how far its move has come.
 *
 * A block has moved when none of its names is declared in corridor.js any more, each is declared in exactly one script of
 * the app beside those that already had a name of its own like it, those scripts are loaded from corridor.js, and what
 * arrived is as large as what left. Once the row is settled only the first is asked for: the moved screens are then
 * changed where they stand, and that was the aim of the move. */
import {
  appScripts,
  atGround,
  declarationsOf,
  HOST,
  once,
  reached,
  short,
  some,
} from './source.mjs';
import { runTests, weakened } from './W04.mjs';

export const BLOCKS = {
  M01: {
    what: 'the page of the writing room',
    tests: [],
    names: `setStrokeChrome renderStrokePage`.split(/\s+/u),
  },
  M02: {
    what: 'the kanji course',
    tests: ['tools/level-window.test.mjs', 'tools/word-first.test.mjs'],
    names:
      `kanjiCourseApplyHelp kanjiCourseRememberHelp KANJI_LEDGER_LIMITS kanjiDeepFreeze kanjiDataProperty kanjiPlainData kanjiPlainList kanjiCourseRowValid kanjiCourseJourney KANJI_LEDGER_FULL kanjiCourseLedger kanjiCourseCapture kanjiCourseLedgerBefore kanjiCourseSnapshot kanjiCourseAct KANJI_REVIEW_STATE kanjiCoursePrepareReview JOURNEY_WRITES kanjiJourney kanjiJourneyModule kanjiJourneyDevice KANJI_JOURNEY_DAY_FULL adoptJourney kanjiJourneyRun kanjiJourneyFor kanjiJourneyTick kanjiJourneyId kanjiJourneyReason kanjiJourneyEnter kanjiJourneyRemember kanjiJourneyAct kanjiJourneyPrepare kanjiJourneyRetained kanjiJourneyAdmission kanjiJourneyFence kanjiJourneySettle kanjiCourseHookLine reportKanjiCourseAttempt openKanjiCourseUnit renderKanjiCourseDoor M4_COPY kanjiQuestModule KANJI_QUEST_STRUCTURAL KANJI_QUEST_FAILED kanjiQuestAdopt kanjiQuestOwner kanjiQuestFor kanjiQuestLoading kanjiQuestDoor kanjiQuestLessonRows kanjiQuestLeave startKanjiCourseUnit renderKanjiCourseMenu renderKanjiCourse`.split(
        /\s+/u,
      ),
  },
  M03: {
    what: 'the kanji finder',
    tests: [
      'tools/level-window.test.mjs',
      'tools/word-web-kanji-order.test.mjs',
      'tools/kodansha-map.test.mjs',
      'tools/owed-3-search-map-city.test.mjs',
    ],
    names:
      `renderKanjidex kdxLevelGrade skipState renderSkipLookup renderKdxGrid renderKdxParts renderKdxShapeGrid kdxPartGrid renderKdxStrokes renderKdxRadical kanjiFreqPromise kanjiFreqError ensureKanjiFrequency FREQ_BANDS renderKdxFrequency renderKdxLevel kkldPromise kkldError ensureKkld kkldOrderMemo kkldOrder kkldMarks KKLD_MAP_CELL KKLD_MAP_GAP renderKkldMap renderKdxKkld renderKdxText _KDX_NPTS _kdxTmpl _kdxTemplates _kdxStrokeDist _kdxDist`.split(
        /\s+/u,
      ),
  },
  M04: {
    what: 'the family and structure panels',
    tests: ['tools/word-first.test.mjs'],
    names:
      `kanjiFamilyTask kanjiFamilyRuntime kanjiFamilyError kanjiFamilyMounts kanjiFamilyExposures kanjiFamilyExamples kanjiFamilyViews kanjiFamilyTicket kanjiFamilyTicketCurrent kanjiFamilyStamp kanjiFamilyStampCurrent loadKanjiFamily sanitizeKanjiFamilyExposure openKanjiFamilyExample renderKanjiFamily kanjiFamilyResolveExample renderFamilyExampleNode kanjiStructureTask kanjiStructureModel kanjiStructureError kanjiStructureMounts loadKanjiStructure renderKanjiStructure kanjiWorldVisit KANJI_WORLD_SCENES KANJI_WORLD_DOORS kanjiWorldEligible openKanjiWorldEncounter`.split(
        /\s+/u,
      ),
  },
};

const groundHost = (t) => declarationsOf(t, HOST, atGround(t, HOST));
/** The lines and bytes of some names in one file; two names in one statement count once. */
function sizeOf(rows, text, names) {
  const lines = text.split('\n');
  const pieces = new Map(
    rows.filter(({ name }) => names.has(name)).map(({ from, to }) => [from, to]),
  );
  let count = 0;
  let bytes = 0;
  for (const [from, to] of pieces) {
    count += to - from + 1;
    bytes += Buffer.byteLength(lines.slice(from - 1, to).join('\n'));
  }
  return { lines: count, bytes };
}

/** How far the move of one block has come: { moved, saw, homes, lines }. */
export const moveOf = (t, id) =>
  once(t, `move ${id}`, () => {
    const { names: list, what } = BLOCKS[id];
    const names = new Set(list);
    const settled = t.settled(id);
    const before = groundHost(t);
    const unknown = list.filter((name) => !before.some((one) => one.name === name));
    if (unknown.length) throw new Error(`the ground declares no ${some(unknown)}`);
    const size = sizeOf(before, atGround(t, HOST), names);

    const here = declarationsOf(t, HOST).filter(({ name }) => names.has(name));
    if (here.length) {
      const lines = sizeOf(here, t.read(HOST), names).lines;
      return {
        moved: false,
        lines: size.lines,
        homes: [],
        saw: `${here.length} of the ${list.length} declarations of ${what} are in corridor.js, ${lines} lines from line ${Math.min(...here.map(({ from }) => from))} on`,
      };
    }
    const places = new Map(list.map((name) => [name, []]));
    for (const path of appScripts(t)) {
      if (path === HOST) continue;
      const own = declarationsOf(t, path).filter(({ name }) => names.has(name));
      if (!own.length) continue;
      const old = atGround(t, path);
      const had = new Set(old === null ? [] : declarationsOf(t, path, old).map(({ name }) => name));
      for (const { name } of own) if (!had.has(name)) places.get(name).push(path);
    }
    const faults = [];
    const lost = list.filter((name) => !places.get(name).length);
    const twice = list.filter((name) => places.get(name).length > 1);
    if (lost.length && !settled) faults.push(`left corridor.js and stand nowhere: ${some(lost)}`);
    if (twice.length && !settled) faults.push(`stand in more than one file: ${some(twice)}`);
    const homes = [...new Set([...places.values()].flat())];
    const loaded = reached(t, [HOST]);
    const idle = homes.filter((path) => !loaded.has(path));
    if (idle.length) faults.push(`the app never loads ${some(idle.map(short))}`);
    const now = homes.reduce(
      (sum, path) => sum + sizeOf(declarationsOf(t, path), t.read(path), names).bytes,
      0,
    );
    if (now < size.bytes * 0.9 && !settled)
      faults.push(`${size.bytes} bytes left corridor.js and ${now} arrived`);
    return {
      moved: !faults.length,
      lines: size.lines,
      homes,
      saw: faults.length
        ? `${what}: ${faults.join('; ')}`
        : settled
          ? `none of the ${list.length} declarations of ${what} is back in corridor.js`
          : `all ${list.length} declarations of ${what} (${size.lines} lines) stand in ${some(homes.map(short))}`,
    };
  });

/** What M02, M03 and M04 decide: the block has moved, and the test files that name it demand what they did and pass. */
export async function movedWithItsTests(t, id) {
  const { moved, saw } = moveOf(t, id);
  const { tests } = BLOCKS[id];
  const lost = weakened(t, id, tests);
  if (!moved || lost.length)
    return {
      ok: false,
      saw: [saw, ...lost.map((one) => `a test demands less: ${one}`)].join('; '),
    };
  const { passed, bad } = await runTests(t, tests);
  return {
    ok: !bad.length,
    saw: bad.length
      ? `${saw}, but ${some(bad)} does not pass`
      : `${saw}; ${tests.length} test files that name it demand what they did and pass (${passed} cases)`,
  };
}
