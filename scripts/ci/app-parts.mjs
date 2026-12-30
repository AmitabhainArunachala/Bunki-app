// The parts of the app: every job has one owner. Read this before you write anything the learner sees or hears.
// If the job is here, call its owner, and make the owner better where it falls short: then every screen gets better.
// A second one of your own does not get in: scripts/ci/four-walls.mjs counts them in every change.
//
//   job    what the learner gets            use    what to call
//   main   the file that owns the job       files  the files that help it: a new one goes here, and one of them names it.
//                                                  A folder (`name/`) stands for all in it when main is in there too
//
// A job that is really new gets a line of its own with `why`: which parts you looked at, and why none of them can do
// it. The reader of the change says yes or no to that sentence.
const M = 'modules/';
export const PARTS = [
  // kanji
  {
    job: "a kanji's strokes, written by the brush",
    main: `${M}stroke-player.mjs`,
    use: 'mountStrokePlayer',
    files: ['corridor-ink.js'],
  },
  {
    job: 'a sheet to write a kanji on',
    main: 'poster/poster-practice.mjs',
    use: 'createPosterPractice',
  },
  { job: 'the page of a kanji', main: `${M}kanji-sheet.mjs`, use: 'renderCanonicalKanjiSheet' },
  {
    job: 'all kanji on one wall, by level',
    main: 'poster/poster-app.mjs',
    use: 'mountKanjiPoster',
    files: ['poster/poster-canvas.mjs', 'poster/poster-data.mjs', 'poster/poster-games.mjs'],
  },
  {
    job: 'the parts, radicals and families of a kanji',
    main: `${M}kanji-parts.mjs`,
    use: 'createKanjiPartsIndex',
    files: [`${M}radical-room.mjs`, `${M}shape-families.mjs`, `${M}radical-index.mjs`],
  },
  // words
  { job: 'the quick look at a touched word', main: 'corridor.js', use: 'showMini' },
  {
    job: 'the page of a word',
    main: `${M}word-sheet.mjs`,
    use: 'renderCanonicalWordSheet',
    files: [`${M}word-entry.mjs`, `${M}word-guide.mjs`],
  },
  {
    job: 'the picture that says a word',
    main: `${M}word-art.mjs`,
    use: 'mountWordArt',
    files: [`${M}art-entry.mjs`],
  },
  {
    job: 'the dictionary, and which word stands here',
    main: `${M}dictionary.mjs`,
    use: 'readerJoinedToken',
    files: ['dictionary-worker.js', `${M}library.mjs`],
  },
  {
    job: 'example sentences',
    main: `${M}word-examples.mjs`,
    use: 'createWordExamples',
    files: [`${M}example-library.mjs`, `${M}public-examples.mjs`],
  },
  {
    job: 'words that get mixed up',
    main: `${M}lexical-relations.mjs`,
    use: 'createLexicalRelationsResolver',
  },
  { job: 'readings printed over the kanji', main: 'corridor.js', use: 'rubyNode' },
  {
    job: 'kana typed with Latin letters, and whether a typed reading is right',
    main: `${M}romaji-kana.mjs`,
    use: 'normalizeReadingAnswer',
  },
  // sound
  {
    job: 'Japanese read aloud, in the four agreed voices',
    main: `${M}voice-seam.mjs`,
    use: 'createVoiceSeam',
    files: [
      `${M}voice-layer.mjs`,
      `${M}voice-client.mjs`,
      `${M}voice-clip-store.mjs`,
      `${M}voice-level.mjs`,
      `${M}voice-lines.mjs`,
      `${M}voice-readings.mjs`,
      `${M}voice-bands.mjs`,
      `${M}voice-tone.mjs`,
      `${M}voice.mjs`,
    ],
  },
  {
    job: 'a chosen passage read aloud',
    main: `${M}read-selection.mjs`,
    use: 'installReadSelection',
  },
  { job: 'a talk out loud', main: 'speak.js', use: 'createSpeakRoom', files: ['speak-core.mjs'] },
  { job: 'a question to the tutor in writing', main: `${M}teacher.mjs`, use: 'renderAiTutor' },
  // learning
  { job: 'when a card comes back', main: `${M}srs-days.mjs`, use: 'createScheduler' },
  { job: 'the review of a card', main: 'corridor.js', use: 'renderReview' },
  {
    job: 'a gap that does not give its answer away',
    main: `${M}cloze-annotation-guard.mjs`,
    use: 'planSafeClozePrompt',
  },
  {
    job: 'a deck to study',
    main: 'decks/player/mount.js',
    use: 'render',
    files: ['decks/player/engine.js'],
  },
  { job: 'what this learner knows', main: `${M}study-host.mjs`, use: 'learnerModel' },
  {
    job: 'why answers fail and what helps next',
    main: `${M}learning-loop.mjs`,
    use: 'createLearningLoop',
    files: [`${M}learning-map.mjs`, `${M}learning-room.mjs`],
  },
  {
    job: 'meeting a word again in another text',
    main: `${M}second-encounter.mjs`,
    use: 'nextEncounter',
    files: [`${M}encounter-library.mjs`, `${M}reading-invitation.mjs`],
  },
  { job: 'a test paper', main: 'assessment-view.mjs', use: 'createAssessmentView' },
  // keeping
  {
    job: "saving in the learner's record",
    main: 'corridor.js',
    use: 'commitStorePatch',
    files: ['record-app.mjs'],
  },
  {
    job: "the learner's own copy of everything",
    main: 'record-host.mjs',
    use: 'exportBackup',
    files: ['corridor.js', `${M}device-copy.mjs`],
  },
  { job: 'where a saved word goes', main: `${M}save-places.mjs`, use: 'placeOf' },
  { job: 'the way back to where you were', main: `${M}return.mjs`, use: 'returnToReaderLine' },
  // look
  { job: 'colours, type and the looks', main: 'corridor.css', use: '--ink' },
  { job: 'the row of rooms', main: `${M}study-doors.mjs`, use: 'studyDoors' },
  { job: 'the sky', main: 'sky/mount.mjs', use: 'mount' },
];

/** Whether a new file of the app belongs to a job: it helps the owner and is joined to it, or it opens a job and says why. */
export function belongs(file, files, parts = PARTS) {
  const last = (path) => path.split('/').at(-1);
  return parts.some(({ main, files: helpers = [], why = '' }) => {
    if (file === main) return why.trim().length >= 60;
    const folder = helpers.find((one) => one.endsWith('/') && file.startsWith(one));
    if (folder) return main.startsWith(folder) && why.trim().length >= 60;
    if (!helpers.includes(file)) return false;
    return [main, ...helpers].some(
      (other) =>
        other !== file &&
        (files.get(other)?.includes(last(file)) || files.get(file)?.includes(last(other))),
    );
  });
}
