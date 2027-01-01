/** The level is a window. Only what chooses what to show, and in which order, gets the learner's level; it never reaches
 * the memory, the dates of the cards or an entry (the owner's ten things the level never touches, 28 December 2026).
 *
 * tools/level-window.mjs reads the app's own source; no browser. Every function that asks for the level stands in ASKS with
 * what it chooses. A new one is red until somebody has written down what it chooses: if that isn't which, in which order,
 * or where a page opens, it mustn't ask. What lies behind the window stands in BEHIND: none of it may ask, get the level
 * from another function, or be handed it. Where the level goes into a property or into a call the program can't follow,
 * the place stands in CARRIED or OPEN with where it leads; what is made with it (a yes or no, an order) and goes straight
 * into a call behind the window stands in MADE_WITH. All were read by hand on 28 December 2026; a new one is red until it is
 * read. The planted faults at the end show that each of these roads is seen, and that an innocent chain is not.
 *
 * What the level has chosen may be saved like anything else. An article written by the teacher keeps the level it was
 * asked for as its own label, as any text has one.
 *
 * LEVEL_WINDOW_ROOT=<folder> reads a built app in place of this checkout. A finished build also carries the sky, which is
 * not in this repository's lists: there the names of its places come up as new and have to be read. */
import process from 'node:process';
import { beforeAll, describe, expect, test } from 'vitest';
import { CORRIDOR, filesNaming, LEVEL, readLevelRoads } from './level-window.mjs';

const ROOT = process.env.LEVEL_WINDOW_ROOT || CORRIDOR;

const WHICH = 'which are shown';
const ORDER = 'in which order';
const OPENS = 'where it opens';
const READINGS = 'which readings stand over the words';
const TEACHER = 'what the teacher is asked for';
const SOURCE = 'the level itself, or how far a thing lies from it';

const ASKS = {
  'modules/learner.mjs#learnerLevel': SOURCE,
  'modules/learner.mjs#levelDistance': SOURCE,
  'modules/learner.mjs#nearLevelFirst': SOURCE,
  'modules/learner.mjs#aboveLearnerLevel': SOURCE,
  'modules/learner.mjs#meHorizonsPart': OPENS, // the goal plate, when no goal is set
  'corridor.js#boot': WHICH, // the sky's words
  'corridor.js#createAssessmentRoom': OPENS,
  'corridor.js#drawYomiBatch': ORDER,
  'corridor.js#kdxLevelGrade': OPENS,
  'corridor.js#pageLightDoor': ORDER, // lines from other stories
  'corridor.js#posterHost': OPENS,
  'corridor.js#referenceLevelCollection': OPENS,
  'corridor.js#renderContextDeck': ORDER,
  'corridor.js#renderFocusSitting': WHICH,
  'corridor.js#renderGrammar': OPENS,
  'corridor.js#renderKanjiCourseMenu': OPENS,
  'corridor.js#renderReader': READINGS,
  'corridor.js#renderShelfBody': ORDER,
  'corridor.js#renderWordsDoors': WHICH,
  'corridor.js#renderYoji': OPENS,
  'corridor.js#speakHost': TEACHER,
  'corridor.js#todayDeckNext': WHICH,
  'corridor.js#todaySkyPicks': ORDER,
  'corridor.js#todayWordOfDay': WHICH,
  'corridor.js#wireTokenGestures': READINGS,
  'corridor.js#yojiInOrder': ORDER,
  'modules/dictionary.mjs#exampleLevelFirst': ORDER,
  'modules/dictionary.mjs#thesClusters': ORDER,
  'modules/drift.mjs#todayReadPick': WHICH,
  'modules/kanji-sheet.mjs#renderCanonicalKanjiSheet': ORDER, // the page's words and set phrases
  'modules/library.mjs#archiveNear': ORDER,
  'modules/library.mjs#nearArchive': ORDER,
  'modules/library.mjs#renderRadicalPage': ORDER,
  'modules/library.mjs#shelfDailySix': ORDER,
  'modules/line-readings.mjs#lineReadings': READINGS, // a film's sentence, drawn as the articles are
  'modules/rooms/films/film-known.mjs#gapFor': WHICH, // the word a kept sentence asks for
  'modules/rooms/films/film-known.mjs#newIn': WHICH, // the words of a sentence that are marked as new
  'modules/study-host.mjs#decksInOrder': ORDER,
  'modules/study-host.mjs#focusPool': WHICH,
  'modules/study-host.mjs#guidedDoorLine': WHICH,
  'modules/study-host.mjs#kanjiCourseEasier': WHICH, // grades already below the level
  'modules/study-host.mjs#lessonOrder': ORDER,
  'modules/study-host.mjs#lessonsDeckRow': WHICH,
  'modules/study-host.mjs#renderLearnStage': WHICH,
  'modules/teacher.mjs#chosenLevelLine': TEACHER,
  'modules/teacher.mjs#readingAtLevel': TEACHER,
  'modules/teacher.mjs#readingStart': OPENS,
  'modules/worlds.mjs#livingWords': ORDER,
  'modules/worlds.mjs#nearStories': ORDER,
  'modules/worlds.mjs#nearerVersion': WHICH, // of an article told at two levels
  'modules/worlds.mjs#paintTok': READINGS,
  'modules/worlds.mjs#renderKanjiNode': ORDER,
  'modules/worlds.mjs#wwDefault': WHICH, // the word web's word of the day
  'poster/poster-app.mjs#mountKanjiPoster': OPENS,
};

/** Behind the window, and yet they put a list in order: the kanji page is handed nearLevelFirst for the words written with
 * the kanji and for its set phrases. All of them stay on the page; of more than 24 set phrases the nearest 24 stand before
 * "show all" (allowed by the lead, 28 December 2026). Named is every unit the level may come through; a second one is red. */
const ORDERS_A_LIST = {
  'modules/kanji-sheet.mjs#renderCanonicalKanjiSheet': ['modules/learner.mjs#nearLevelFirst'],
  'modules/kanji-sheet.mjs#createKanjiSheetController': [
    'modules/kanji-sheet.mjs#renderCanonicalKanjiSheet',
  ],
};

/** What is made with the level and goes straight into a call behind the window: called < caller, the property that brings it
 * if there is one, and the unit it comes from. */
const MADE_WITH = {
  'the kanji page: in which order its words stand, and how many there are': [
    'modules/kanji-sheet.mjs#renderCanonicalKanjiSheet < modules/worlds.mjs#renderKanjiNode < nearLevelFirst: modules/learner.mjs#nearLevelFirst',
    'modules/kanji-sheet.mjs#ksEl < modules/kanji-sheet.mjs#renderCanonicalKanjiSheet < modules/learner.mjs#nearLevelFirst',
    'modules/kanji-sheet.mjs#ksTx < modules/kanji-sheet.mjs#renderCanonicalKanjiSheet < modules/learner.mjs#nearLevelFirst',
  ],
  'the new cards of the day: in which order; which word waits; what to read afterwards': [
    ...['context-dense/mount.js', 'player/mount.js', 'player/shared-mount.mjs'].flatMap((file) => [
      `decks/${file}#render < corridor.js#renderContextDeck < newOrder: modules/learner.mjs#nearLevelFirst`,
      `decks/${file}#render < corridor.js#renderDeckPlay < next: modules/drift.mjs#todayReadPick`,
    ]),
    'decks/player/mount.js#nextNewWord < corridor.js#todayDeckNext < modules/learner.mjs#learnerLevel',
  ],
  'the word of the day and the article of the day, looked up': [
    'modules/worlds.mjs#wwModel < corridor.js#renderWordWeb < modules/worlds.mjs#wwDefault',
    'modules/word-examples.mjs#discoveryArticle < modules/drift.mjs#todayWordInPlace < modules/drift.mjs#todayReadPick',
  ],
  'readings above the words: shown or not': [
    'modules/capture.mjs#setTouchReadingShown < modules/worlds.mjs#paintTok < modules/learner.mjs#aboveLearnerLevel',
  ],
  'a page painted again, or left': [
    ...['context-dense/mount.js', 'player/mount.js', 'player/shared-mount.mjs'].map(
      (file) => `decks/${file}#render < corridor.js#renderContextDeck < onLeave: corridor.js#back`,
    ),
    'decks/player/shared-mount.mjs#showRoom < corridor.js#renderStudyRoom < leave: corridor.js#back',
    'modules/kanji-sheet.mjs#renderCanonicalKanjiSheet < modules/worlds.mjs#renderKanjiNode < corridor.js#render',
    'modules/word-sheet.mjs#appendCanonicalWordSheetLayers < corridor.js#renderWordNode < onStudyPinned: corridor.js#refreshWordSheet',
    'modules/word-sheet.mjs#refreshWordFooter < corridor.js#refreshMountedWord < corridor.js#composePage',
  ],
};

/** The level laid into a property. */
const CARRIED = {
  'a line on the page that names the level': [
    'corridor.js#el > textContent',
    'corridor.js#renderYoji > textContent',
    'modules/study-host.mjs#lessonOrder > title',
    'assessment-view.mjs#node > textContent',
  ],
  'the tests: which papers stand there': [
    'corridor.js#createAssessmentRoom > initialLevel',
    'assessment-view.mjs#createAssessmentView > examOfficial',
    'assessment-view.mjs#createAssessmentView > examOlder',
    'assessment-view.mjs#createAssessmentView > examWritten',
  ],
  'Speak: one line of what the live teacher is told': [
    'corridor.js#speakHost > level',
    'speak.js#createSpeakRoom > level',
    'speak.js#createSpeakRoom > session',
  ],
  'the written teacher: what is asked for': [
    'corridor.js#aiConverse > body',
    'corridor.js#aiConverse > messages',
    'corridor.js#generatePersonalReading > settings',
    'modules/teacher.mjs#aiAsk > content',
    'modules/teacher.mjs#readingAtLevel > startingLevel',
  ],
  'the next reading after a practice: which is suggested': [
    'corridor.js#sentenceReadingOptions > startingLevel',
    'sentence-practice.mjs#recommendSentenceReadings > preferredLevel',
  ],
  'lines from other stories, the shelf and the archive: in which order': [
    'corridor.js#pageLightDoor > level',
    'corridor.js#renderShelfBody > level',
    'modules/library.mjs#archiveNear > nearLevel',
  ],
  'the poster and the reference room: where they open': [
    'corridor.js#posterHost > learnerLevel',
    'poster/poster-app.mjs#mountKanjiPoster > host',
    'poster/poster-app.mjs#mountKanjiPoster > levelFollowed',
    'corridor.js#keepNavigationReturn > pendingReferenceCollection',
  ],
  'the gap in a film card: a safe tap wins, otherwise words below the level rank lower': [
    'modules/rooms/films/film-known.mjs#gapFor > level',
    'modules/rooms/films/film-known.mjs#gapIn > level',
  ],
  'the deck of the day, by its name': ['corridor.js#todayDeckNext > print'],
  'the goal in Me: the level stands chosen there, and is kept when the learner sets the goal': [
    'modules/learner.mjs#meGoalAsk > level',
    'modules/learner.mjs#meGoalPlate > goal',
    'modules/learner.mjs#meGoalPlate > level',
    'modules/learner.mjs#meHorizonsPart > level',
  ],
};

/** The level given to a call the program can't follow. */
const OPEN = {
  'where the level itself is kept, and the sky that follows it': [
    'corridor.js#boot > setLevel',
    'modules/learner.mjs#meSetGoal > setItem',
    'modules/learner.mjs#meSetGoal > setLevel',
    'modules/learner.mjs#setLearnerLevel > setItem',
  ],
  'a line of text on its way to the page, with its English': [
    'corridor.js#jaFlow > get',
    'corridor.js#jaFlow > set',
    'corridor.js#jaWordGroups > segment',
    'modules/further-english.mjs#get > delete',
    'modules/further-english.mjs#get > fetch',
    'modules/further-english.mjs#get > get',
    'modules/further-english.mjs#get > set',
    'modules/study-host.mjs#lessonsDeckRow > row',
  ],
  'a room loaded late, named in CARRIED': [
    'corridor.js#bootKanjiPoster > mountKanjiPoster',
    'corridor.js#createAssessmentRoom > createAssessmentView',
    'corridor.js#generatePersonalReading > prepareReadingRequest',
    'corridor.js#renderSentenceReadingSuggestions > recommendSentenceReadings',
    'corridor.js#renderSpeak > createSpeakRoom',
    'assessment-view.mjs#createAssessmentView > olderSets',
  ],
  'the way back to a reference page': [
    'corridor.js#keepNavigationReturn > push',
    'corridor.js#renderLevels > open',
  ],
  'what the teacher is asked, and the name of a suggested reading': [
    'corridor.js#aiConverse > fetch',
    'reading-controller.mjs#readingSettings > parseGenerationSettings',
    'sentence-practice.mjs#recommendSentenceReadings > push',
    'sentence-practice.mjs#recommendSentenceReadings > sha256Hex',
  ],
};

/** The storage key may stand only where the level is kept and in the sky, which reads it before the app is there. */
const KEY_STANDS_IN = ['modules/learner.mjs', 'sky/star6/sky-web.js'];

const BEHIND = {
  'the memory': {
    files: [
      /^record-(?:app|binding|controller|host|sync)\.mjs$/u,
      /^(?:journey-lifecycle|shared-study-sync|study-engine-adapter)\.mjs$/u,
      /^assessment-(?:controller|v2-controller|received|learning|finalization)\.mjs$/u,
      /^modules\/(?:capture|save-places|encounter-evidence|shelf-evidence)\.mjs$/u,
      /^vendor\/shared-study-engine\/client\/(?:store|sync|replay|materializer)\.mjs$/u,
      /^vendor\/shared-study-engine\/client\/(?:storage|schema)\//u,
    ],
    functions: {
      'corridor.js': [
        'hydrateStore',
        'storeEnvelope',
        'commitStorePatch',
        'commitCapture',
        'captureStorePatch',
        'wordCapturePlan',
        'promoteSavedItem',
        'startSavedItem',
        'savedAnswerFor',
        'commitReadDone',
        'commitLearningEnrollment',
        'kanjiCourseCapture',
        'buildReplicaCapturePayload',
        'buildExportRecord',
        'domainMasteryView',
        'depthRetrievability',
      ],
      'modules/study-host.mjs': ['learnerModel'],
      'modules/word-entry.mjs': [
        'keptState',
        'keptStarWhy',
        'wordSaveFacts',
        'saveOne',
        'unsaveEverywhere',
      ],
    },
  },
  'the dates of the cards': {
    files: [
      /^modules\/(?:srs-days|study-day)\.mjs$/u,
      /^decks\/(?:player|personal|context-dense)\//u,
      /^vendor\/shared-study-engine\/client\/vendor\//u,
    ],
    functions: {
      'corridor.js': [
        'srsCardOf',
        'srsSchedulePolicy',
        'buildSrsScheduler',
        'srsStoredRecord',
        'srsReviewLogRow',
        'srsNewCards',
        'srsDueItems',
        'srsReviewsDoneToday',
        'todayQueue',
        'reviewSrsSignature',
        'buildCorridorFsrsProjection',
        'mintReviewAttemptId',
      ],
      'modules/study-host.mjs': ['srsForecast', 'srsWhen', 'srsLearnerPolicy'],
      'modules/drift.mjs': ['todayDueKeys'],
      'modules/worlds.mjs': ['wwDueToday'],
    },
  },
  'an entry': {
    files: [
      /^dictionary-worker\.js$/u,
      /^modules\/(?:word-guide|word-sheet|kanji-sheet|word-examples|lexical-relations)\.mjs$/u,
      /^modules\/(?:grammar-definition|kanji-parts|kanji-context|kanji-in-word|word-art)\.mjs$/u,
      /^modules\/article-(?:source|vocabulary|words)\.mjs$/u,
    ],
    functions: {
      'modules/dictionary.mjs': [
        'lookup',
        'senseRecord',
        'dictionaryRowsFor',
        'dictionaryRowsForForm',
        'dictionaryDetailsFor',
        'ensureDictionaryDetails',
        'posLine',
        'wordExamples',
        'inlineWordReading',
      ],
      'modules/worlds.mjs': ['wwModel'],
    },
  },
};

/** What is behind the window, by name; a file or a function that is gone is an error, never a silent pass. */
function behind(units) {
  const found = new Map();
  for (const [what, { files, functions }] of Object.entries(BEHIND)) {
    for (const file of files) {
      const inside = units.filter((key) => file.test(key.split('#')[0]));
      if (!inside.length) throw new Error(`${what}: no function left in ${file}`);
      for (const key of inside) found.set(key, what);
    }
    for (const [path, names] of Object.entries(functions)) {
      for (const name of names) {
        const key = `${path}#${name}`;
        if (!units.includes(key))
          throw new Error(`${what}: ${key} is gone; name what does its work now`);
        found.set(key, what);
      }
    }
  }
  return found;
}

const listed = (lists) => Object.values(lists).flat();
const beside = (found, lists) => ({
  new: found.filter((one) => !listed(lists).includes(one)),
  gone: listed(lists).filter((one) => !found.includes(one)),
});

function judge(roads) {
  const guarded = behind(roads.units);
  return {
    asks: beside(roads.askers, [Object.keys(ASKS)]),
    key: beside(roads.naming, [KEY_STANDS_IN]),
    carried: beside(roads.carried, CARRIED),
    open: beside(roads.open, OPEN),
    leaks: roads.reached
      .filter((key) => guarded.has(key))
      .flatMap((key) =>
        ORDERS_A_LIST[key]
          ? roads
              .through(key)
              .filter((one) => !ORDERS_A_LIST[key].includes(one))
              .map((one) => `${guarded.get(key)}: ${key} < ${one}`)
          : [`${guarded.get(key)}: ${roads.road(key).join(' < ')}`],
      )
      .sort(),
    made: beside(
      [...roads.madeWith]
        .filter(([key]) => guarded.has(key))
        .flatMap(([key, by]) =>
          [...by].flatMap(([one, from]) => [...from].map((it) => `${key} < ${one} < ${it}`)),
        ),
      MADE_WITH,
    ),
    handed: [...roads.handed]
      .filter(([key]) => guarded.has(key))
      .flatMap(([key, by]) =>
        [...by].map((one) => `${guarded.get(key)}: ${key} is handed the level by ${one}`),
      )
      .sort(),
  };
}
const NOTHING = { new: [], gone: [] };

let app;
let seen;
beforeAll(() => {
  app = readLevelRoads(new Map(), ROOT);
  seen = judge(app);
}, 120_000);

describe('the level is a window', () => {
  test('the app was read whole', () => {
    expect(app.units).toContain(LEVEL);
    expect(app.units.length).toBeGreaterThan(5000);
    expect(app.reached.length).toBeGreaterThan(app.askers.length);
  });

  test('learning module names are unambiguous across the corridor and its modules', () => {
    const units = app.units.filter((u) => /^(corridor\.js|modules\/[^#]+\.mjs)#/u.test(u));
    for (const unit of units.filter((u) => u.startsWith('modules/learning-'))) {
      const suffix = unit.slice(unit.indexOf('#'));
      expect(
        units.filter((u) => u.endsWith(suffix)),
        unit,
      ).toEqual([unit]);
    }
  });

  test('whoever asks for the level is named here with what it chooses', () => {
    expect(seen.asks).toEqual(NOTHING);
  });

  test('the storage key stands in the two places that keep and read it, and nowhere else', () => {
    expect(seen.key).toEqual(NOTHING);
  });

  test('where the level goes into a property or an unknown call, the place has been read', () => {
    expect(seen.carried, 'laid into a property').toEqual(NOTHING);
    expect(seen.open, 'given to a call that cannot be followed').toEqual(NOTHING);
  });

  test('the memory, the dates and an entry never get the level', () => {
    expect(seen.leaks).toEqual([]);
    expect(seen.handed).toEqual([]);
    expect(seen.made, 'made with the level, straight into a call').toEqual(NOTHING);
  });

  describe('planted faults', () => {
    const changed = new Map();
    const plant = (path, before, after) => {
      const text = changed.get(path) ?? app.texts.get(path);
      if (text.split(before).length !== 2)
        throw new Error(`plant: ${before} stands not once in ${path}`);
      changed.set(
        path,
        text.replace(before, () => after),
      );
    };
    const inside = (path, head, line) => plant(path, head, `${head}\n  ${line}`);
    const atEnd = (path, text) =>
      changed.set(path, `${changed.get(path) ?? app.texts.get(path)}\n${text}\n`);
    let found;

    beforeAll(() => {
      // asked by the function that says which cards are due
      inside(
        'corridor.js',
        'function srsDueItems(now = new Date()) {',
        "if (learnerLevel() === 'N5') return [];",
      );
      // got through another: what a save writes down leans on the distance from the level
      inside(
        'corridor.js',
        'function promoteSavedItem(record, item, now) {',
        'if (plantedLean(item)) return record;',
      );
      atEnd('corridor.js', 'const plantedLean = (item) => levelDistance(item.level) > 1;');
      // an entry that gives back no meaning for a word far from the level
      inside(
        'modules/dictionary.mjs',
        'function senseRecord(rec, sense) {',
        'if (rec && levelDistance(wordLevelNumber(rec.r)) > 2) return null;',
      );
      atEnd(
        'modules/dictionary.mjs',
        "import { levelDistance, wordLevelNumber } from './learner.mjs';",
      );
      // the kanji page, which may put its words in order, leaves some out as well: through a second function of its own,
      // and through a second one laid beside the first
      plant(
        'modules/kanji-sheet.mjs',
        'const coreWords = deps.D?.kanjiWords?.[k.c] || [];',
        'const coreWords = (deps.D?.kanjiWords?.[k.c] || []).filter(plantedEasy).filter(deps.plantedBeside);',
      );
      atEnd(
        'modules/kanji-sheet.mjs',
        "import { aboveLearnerLevel as plantedAbove } from './learner.mjs';\nconst plantedEasy = (word) => !plantedAbove(word);",
      );
      plant(
        'modules/worlds.mjs',
        '    nearLevelFirst: (items, wordOf) =>',
        '    plantedBeside: (word) => !aboveLearnerLevel(word),\n    nearLevelFirst: (items, wordOf) =>',
      );
      // a yes or no made with the level, straight into the memory, by one who may ask
      inside(
        'corridor.js',
        "function renderFocusSitting(focus, n = '03', asRow = false) {",
        'savedAnswerFor(null, aboveLearnerLevel(focus));',
      );
      // asked under another name
      atEnd(
        'modules/srs-days.mjs',
        "import { learnerLevel as plantedName } from './learner.mjs';\nexport function plantedRenamed(days) { return plantedName() === 'N1' ? days + 1 : days; }",
      );
      // asked through a module that is loaded late
      atEnd(
        'modules/study-day.mjs',
        "export async function plantedLate() { const late = await import('./learner.mjs'); return late.learnerLevel(); }",
      );

      // handed over: by way of a name, as a method of a module, as a method of an unknown object, as a function, in a .then
      atEnd(
        'corridor.js',
        `import * as plantedModule from './modules/word-entry.mjs';
function plantedByName() { const planted = learnerLevel(); savedAnswerFor(null, planted); }
function plantedByModule() { plantedModule.saveOne(learnerLevel()); }
function plantedByObject(memory) { memory.commitCapture({ level: learnerLevel() }); }
function plantedAsFunction() { captureStorePatch(null, null, learnerLevel); }
function plantedInThen(ready) { ready.then(learnerLevel).then(storeEnvelope); }
function plantedUnknown(memory) { memory.plantedKeep(learnerLevel()); }
function plantedLaidDown(item) { item.plantedLevel = learnerLevel(); }`,
      );
      // the answer of a .then used further, inside the memory
      atEnd(
        'journey-lifecycle.mjs',
        "import { nearLevelFirst as plantedOrder } from './modules/learner.mjs';\nconst plantedChooser = (rows) => plantedOrder(rows, (one) => one);\nexport async function plantedWaits(ready) { const rows = await ready.then(plantedChooser); return rows[0]; }",
      );
      // innocent: a chain that stands alone hands nothing back, and a save that is followed by a fresh page is no leak
      atEnd(
        'record-host.mjs',
        "import { nearLevelFirst as plantedPaint } from './modules/learner.mjs';\nconst plantedPage = (rows) => { plantedPaint(rows, (one) => one); };\nexport function plantedInnocent(ready) { ready.then(plantedPage).catch(plantedPage); return true; }",
      );
      // the key read past the one place that keeps the level
      atEnd('record-sync.mjs', "export const plantedKey = 'kairo-exam-level-v1';");
      found = judge(readLevelRoads(changed, ROOT));
    }, 120_000);

    test('asked by itself, under another name, or through a module loaded late', () => {
      expect(found.asks.new).toEqual(
        expect.arrayContaining([
          'corridor.js#srsDueItems',
          'corridor.js#plantedLean',
          'modules/dictionary.mjs#senseRecord',
          'modules/srs-days.mjs#plantedRenamed',
          'modules/study-day.mjs#plantedLate',
        ]),
      );
      expect(found.leaks).toEqual(
        expect.arrayContaining([
          `the dates of the cards: corridor.js#srsDueItems < ${LEVEL}`,
          `the dates of the cards: modules/srs-days.mjs#plantedRenamed < ${LEVEL}`,
          `the dates of the cards: modules/study-day.mjs#plantedLate < ${LEVEL}`,
          `an entry: modules/dictionary.mjs#senseRecord < modules/learner.mjs#levelDistance < ${LEVEL}`,
        ]),
      );
    });

    test('got through another, also when a .then stands between', () => {
      expect(found.leaks).toContain(
        `the memory: corridor.js#promoteSavedItem < corridor.js#plantedLean < modules/learner.mjs#levelDistance < ${LEVEL}`,
      );
      expect(found.leaks).toContain(
        `the memory: journey-lifecycle.mjs#plantedWaits < journey-lifecycle.mjs#plantedChooser < modules/learner.mjs#nearLevelFirst < ${LEVEL}`,
      );
    });

    test('the kanji page: a second road beside the one that is let through', () => {
      expect(found.leaks).toContain(
        'an entry: modules/kanji-sheet.mjs#renderCanonicalKanjiSheet < modules/kanji-sheet.mjs#plantedEasy',
      );
      expect(found.made.new).toContain(
        'modules/kanji-sheet.mjs#renderCanonicalKanjiSheet < modules/worlds.mjs#renderKanjiNode < plantedBeside: modules/learner.mjs#aboveLearnerLevel',
      );
    });

    test('a yes or no made with the level, straight into the memory', () => {
      expect(found.made.new).toContain(
        'corridor.js#savedAnswerFor < corridor.js#renderFocusSitting < modules/learner.mjs#aboveLearnerLevel',
      );
    });

    test('handed over: by name, as a method, as a function, out of a .then', () => {
      // each hand-over flows on to further functions, and those are named too
      expect(found.handed).toEqual(
        expect.arrayContaining([
          'the memory: corridor.js#captureStorePatch is handed the level by corridor.js#plantedAsFunction',
          'the memory: corridor.js#commitCapture is handed the level by corridor.js#plantedByObject',
          'the memory: corridor.js#savedAnswerFor is handed the level by corridor.js#plantedByName',
          'the memory: corridor.js#storeEnvelope is handed the level by corridor.js#plantedInThen',
          'the memory: modules/word-entry.mjs#saveOne is handed the level by corridor.js#plantedByModule',
        ]),
      );
    });

    test('a call nobody knows, and a property, are named and not passed over', () => {
      expect(found.open.new).toContain('corridor.js#plantedUnknown > plantedKeep');
      expect(found.carried.new).toContain('corridor.js#plantedLaidDown > plantedLevel');
    });

    test('the key: read elsewhere, or renamed', () => {
      expect(found.key.new).toEqual(['record-sync.mjs']);
      const renamed = new Map(
        [...app.texts].map(([path, text]) => [
          path,
          text.replaceAll('kairo-exam-level-v1', 'kairo-exam-level-v2'),
        ]),
      );
      expect(beside(filesNaming(renamed), [KEY_STANDS_IN]).gone).toEqual(KEY_STANDS_IN);
    });

    test('innocent: a chain that stands alone', () => {
      expect(found.leaks.filter((one) => one.includes('plantedInnocent'))).toEqual([]);
    });
  });
});
