// The parts of the app: every job has one owner. Read this before you write anything the learner sees or hears.
// If the job is here, call its owner, and make the owner better where it falls short: then every screen gets better.
//
//   id     the short name a build contract uses
//   job    what the learner gets
//   main   the file that owns the job
//   call   the exact way in, with the options that matter: leave none of them out
//   like   a file where the app does it right. Open it and do the same
//   files  the files that help the owner: a new one goes here, and one of them names it
//          (a folder, `name/`, stands for all in it when main is in there too)
//   not    a way in that looks right and isn't
//
// The checks (scripts/ci/four-walls.mjs) see a new file that is on no line here, and some ways of drawing strokes, making
// sound, judging the learner and choosing colours. Everything else only a reader can see. So whoever reads a change looks
// first at every line it touches here: is the owner still the best one the app has?
//
// A job that is really new gets a line of its own with `why`: which parts you looked at, and why none of them can do it.
const M = 'modules/';
const C = 'corridor.js';
export const PARTS = [
  // kanji
  {
    id: 'strokes',
    job: "a kanji's strokes, written by the brush",
    main: `${M}stroke-player.mjs`,
    call: "mountStrokePlayer(el, { char, tier: 'auto', atlas, approvedSet, baseUrl, inkSpec, showNumbers: false })",
    like: `${M}kanji-sheet.mjs`,
    files: ['corridor-ink.js'],
    not: "without tier: 'auto' it draws a plain line of even width",
  },
  {
    id: 'write-sheet',
    job: 'a sheet to write a kanji on',
    main: 'poster/poster-practice.mjs',
    call: 'practice.open(ch)',
    like: 'poster/poster-app.mjs',
    not: 'outside the Wall: open() first, then openPractice(ch), both on what mountKanjiPoster gives back; createPosterPractice builds a second sheet',
  },
  {
    id: 'kanji-page',
    job: 'the page of a kanji',
    main: `${M}kanji-sheet.mjs`,
    call: "go({ t: 'kanji', id })",
    like: `${M}library.mjs`,
    not: 'renderCanonicalKanjiSheet draws the page inside go; calling it makes a second page',
  },
  {
    id: 'kanji-wall',
    job: 'all kanji on one wall, by level',
    main: 'poster/poster-app.mjs',
    call: 'mountKanjiPoster(posterHost())',
    like: C,
    files: [
      'poster/poster-canvas.mjs',
      'poster/poster-data.mjs',
      'poster/poster-games.mjs',
      `${M}kanji-doors.mjs`,
      C,
    ],
  },
  {
    id: 'kanji-parts',
    job: 'the parts a kanji is made of',
    main: `${M}kanji-parts.mjs`,
    call: 'D.partsIndex',
    like: `${M}worlds.mjs`,
    not: 'createKanjiPartsIndex builds a second index',
  },
  {
    id: 'radical-room',
    job: 'the room of a radical and its family',
    main: `${M}radical-room.mjs`,
    call: 'go(radicalDestination(number, from))',
    like: `${M}worlds.mjs`,
    files: [`${M}radical-index.mjs`, `${M}shape-families.mjs`],
  },
  {
    id: 'take-apart',
    job: 'a kanji taken apart and put together by hand',
    main: 'living-world/lw-modal.mjs',
    call: 'enterLiving({ text, word, opener })',
    like: C,
    not: 'openLivingWorld is the inside of it and does not see that the learner has left the page',
    files: [
      'living-world/lw-data.mjs',
      'living-world/lw-gl.mjs',
      'living-world/lw-strokes.mjs',
      'living-world/lw-particles.mjs',
      'living-world/lw-foley.mjs',
    ],
  },
  {
    id: 'kanji-course',
    job: 'the course from one kanji to the next',
    main: 'kanji-course.js',
    call: 'window.BunkiKanjiCourse',
    like: `${M}worlds.mjs`,
    files: ['kanji-family.js', 'journey-lifecycle.mjs'],
  },
  {
    id: 'level',
    job: 'the level of a kanji or a word',
    main: `${M}learner.mjs`,
    call: 'kanjiLevelNumber(char)',
    like: `${M}library.mjs`,
    not: 'for a word it is wordLevelNumber(word)',
  },
  // words
  {
    id: 'quick-look',
    job: 'the quick look at a touched word',
    main: `${M}word-entry.mjs`,
    call: 'openSlip(node, { anchor, from })',
    like: C,
    not: "showMini is the inside of it, for the reader alone: it lacks the word's identity, its Save and its sentence",
  },
  {
    id: 'word-page',
    job: 'the page of a word',
    main: `${M}word-sheet.mjs`,
    call: "go({ t: 'word', id })",
    like: C,
    files: [`${M}word-entry.mjs`, `${M}word-guide.mjs`],
    not: 'the page the learner sees is renderWordNode in corridor.js, which go opens; renderCanonicalWordSheet is called by no screen',
  },
  {
    id: 'grammar-page',
    job: 'the page of a grammar point',
    main: `${M}worlds.mjs`,
    call: "go({ t: 'grammar', id })",
    like: C,
  },
  {
    id: 'word-art',
    job: 'the picture that says a word',
    main: `${M}word-art.mjs`,
    call: 'mountWordArt(sheet, row, { lang })',
    like: C,
    files: [`${M}art-entry.mjs`],
  },
  {
    id: 'dictionary',
    job: 'the dictionary, and which word stands here',
    main: `${M}dictionary.mjs`,
    call: 'dictionaryRowsForForm(form)',
    like: `${M}library.mjs`,
    files: ['dictionary-worker.js'],
    not: 'the list is empty while the dictionary still loads: ask dictionaryAnsweredForm(form) first',
  },
  {
    id: 'examples',
    job: 'example sentences',
    main: `${M}dictionary.mjs`,
    call: 'findExamples(id, limit, node, matches)',
    like: `${M}voice-layer.mjs`,
    files: [`${M}word-examples.mjs`, `${M}example-library.mjs`, `${M}public-examples.mjs`],
    not: 'createWordExamples sets up a second desk of sentences',
  },
  {
    id: 'mixed-up',
    job: 'words that get mixed up',
    main: `${M}lexical-relations.mjs`,
    call: 'D.lexicalResolver',
    like: `${M}worlds.mjs`,
    not: 'createLexicalRelationsResolver builds a second one',
  },
  {
    id: 'furigana',
    job: 'readings printed over the kanji',
    main: C,
    call: 'rubyNode(pairs, { furigana, revealed })',
    like: `${M}word-entry.mjs`,
  },
  {
    id: 'kana-input',
    job: 'kana typed with Latin letters, and whether a typed reading is right',
    main: `${M}romaji-kana.mjs`,
    call: 'normalizeReadingAnswer(typed)',
    like: 'living-world/lw-data.mjs',
  },
  {
    id: 'search',
    job: 'search and its rows of results',
    main: `${M}lookup-rows.mjs`,
    call: 'presentResults({ el, results, input, hits, message, open })',
    like: C,
  },
  // sound
  {
    id: 'voice',
    job: 'Japanese read aloud, in the four agreed voices',
    main: `${M}voice-layer.mjs`,
    call: 'voiceLayer.sayWord({ text, word, button })',
    like: C,
    files: [
      `${M}voice-seam.mjs`,
      `${M}voice-client.mjs`,
      `${M}voice-clip-store.mjs`,
      `${M}voice-level.mjs`,
      `${M}voice-lines.mjs`,
      `${M}voice-readings.mjs`,
      `${M}voice-bands.mjs`,
      `${M}voice-tone.mjs`,
      `${M}voice.mjs`,
      `${M}live-voice-bridge.mjs`,
    ],
    not: 'createVoiceSeam makes a second voice with its own queue and stop. A module gets sayWord, or sayLine for a sentence, handed in by corridor.js, as speak.js does; activeVoiceLayer() only stops the voice',
  },
  {
    id: 'read-selection',
    job: 'a chosen passage read aloud, on every screen by itself',
    main: `${M}read-selection.mjs`,
    call: 'installReadSelection({ })',
    like: `${M}voice-layer.mjs`,
    not: 'the app does this once, for every screen; a new screen does nothing',
  },
  {
    id: 'effects',
    job: 'a sound that is not a voice',
    main: 'guided-moments.mjs',
    call: 'loadMoments()',
    like: 'guided-session.mjs',
    files: ['living-world/lw-foley.mjs'],
    not: 'it gives the small moving scenes with their sound; there is no call for a sound alone',
  },
  {
    id: 'talk',
    job: 'a talk out loud',
    main: 'speak.js',
    call: 'openSpeakRoom(room, scene, opener)',
    like: C,
    files: ['speak-core.mjs'],
  },
  {
    id: 'tutor',
    job: 'a question to the tutor in writing',
    main: `${M}teacher.mjs`,
    call: 'renderAiTutor(sheet, node)',
    like: C,
  },
  // learning
  {
    id: 'answer',
    job: 'an answer to a card, and when the card comes back',
    main: C,
    call: 'admitStandardGrade({ rv, item, key, skey, rating })',
    like: C,
    files: [`${M}srs-days.mjs`],
    not: "commitReviewAction only saves and works out no date; createScheduler doesn't know the learner's own settings, the app's one scheduler is exported by corridor.js",
  },
  {
    id: 'study-day',
    job: 'the day, which turns at four in the morning',
    main: `${M}study-day.mjs`,
    call: 'studyDayKey(now)',
    like: C,
  },
  {
    id: 'safe-gap',
    job: 'a gap that does not give its answer away',
    main: `${M}cloze-annotation-guard.mjs`,
    call: 'planSafeClozePrompt(tokens, matches, readings)',
    like: C,
  },
  {
    id: 'deck',
    job: 'a deck to study',
    main: 'decks/player/mount.js',
    call: 'openDeck(id, { autoStart })',
    like: C,
    files: ['decks/player/engine.js'],
  },
  {
    id: 'learner',
    job: 'what this learner knows',
    main: `${M}study-host.mjs`,
    call: 'learnerModel()',
    like: C,
  },
  {
    id: 'learning-loop',
    job: 'why answers fail and what helps next',
    main: `${M}learning-loop.mjs`,
    call: 'learningRoom()',
    like: `${M}study-host.mjs`,
    files: [`${M}learning-map.mjs`, `${M}learning-room.mjs`],
  },
  {
    id: 'second-encounter',
    job: 'meeting a word again in another text',
    main: `${M}second-encounter.mjs`,
    call: 'nextEncounter({ })',
    like: `${M}reading-leaves.mjs`,
    files: [`${M}encounter-library.mjs`, `${M}reading-invitation.mjs`],
  },
  {
    id: 'test-paper',
    job: 'a test paper',
    main: 'assessment-view.mjs',
    call: 'createAssessmentView({ })',
    like: C,
    not: 'the app does this once; a second call makes a second paper',
  },
  // keeping
  {
    id: 'record',
    job: "saving in the learner's record",
    main: C,
    call: 'commitStorePatch((latest) => ({ }))',
    like: C,
    files: ['record-app.mjs'],
  },
  {
    id: 'backup',
    job: "the learner's own copy of everything",
    main: 'record-host.mjs',
    call: 'recordApp.exportBackup()',
    like: C,
    files: [C, `${M}device-copy.mjs`],
  },
  {
    id: 'save-word',
    job: 'saving a word, and where it goes',
    main: `${M}word-entry.mjs`,
    call: 'toggleTaken(node, label, { promote, start })',
    like: C,
    files: [`${M}save-places.mjs`],
  },
  {
    id: 'back',
    job: 'the way back to where you were',
    main: C,
    call: 'back()',
    like: C,
    files: [`${M}return.mjs`],
  },
  // look
  {
    id: 'look',
    job: 'colours, type and the looks',
    main: 'corridor.css',
    call: 'var(--color-ink)',
    like: 'rooms/words.css',
    files: ['index.html', 'editorial.css'],
    not: 'the names --color-… stand in editorial.css; on the sky they are missing: there var(--ink)',
  },
  {
    id: 'menu',
    job: 'the menu and the row of tabs',
    main: `${M}learner.mjs`,
    call: 'primaryTabs()',
    like: C,
  },
  {
    id: 'rooms',
    job: 'the row of rooms in Learn',
    main: `${M}study-doors.mjs`,
    call: 'studyDoors({ })',
    like: C,
  },
  {
    id: 'article-page',
    job: 'the page of an article',
    main: C,
    call: 'openPassage(id, anchor)',
    like: `${M}library.mjs`,
  },
  {
    id: 'sky',
    job: 'the sky',
    main: 'sky/mount.mjs',
    call: 'goUniverse()',
    like: `${M}return.mjs`,
  },
  {
    id: 'toast',
    job: 'a short message to the learner',
    main: C,
    call: 'showReaderToast(text)',
    like: C,
  },
];

/** The line of a job by its owner, and every file on that line. */
export const partOf = (main) => PARTS.find((part) => part.main === main);
export const filesOf = (main) => [main, ...(partOf(main).files ?? [])];

/** Whether the app really makes the call where the list says so: its name, and every option the call spells out. */
export function calledRight({ call, like }, files) {
  const text = (files.get(like) ?? '').replace(/^\s*(?:export )?(?:async )?function .*$/gmu, '');
  const inside = [...call.matchAll(/(\w+): ('[^']*'|true|false)/gu)].map(
    ([, key, value]) => `${key}: ${value}`,
  );
  const names = [...call.matchAll(/[\w$]+\(/gu)].map(([name]) => name);
  const way = names.length && !call.startsWith('var(') ? names : [call];
  return [...way, ...inside].filter((one) => !text.includes(one));
}

const withoutRemarks = (text) => text.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gmu, '');

const known = new WeakMap();
/**
 * The helpers that are joined to the owner of a job: from the owner on, over other helpers, or by the place where the
 * app calls the owner. Two that only name each other belong to nobody.
 */
function joinedTo(main, like, helpers, files) {
  if (!known.has(files)) known.set(files, { text: new Map(), joined: new Map() });
  const { text, joined: done } = known.get(files);
  const key = [main, like, ...helpers].join('\n');
  if (done.has(key)) return done.get(key);
  const names = (from, to) => {
    if (!text.has(from)) text.set(from, withoutRemarks(files.get(from) ?? ''));
    return text.get(from).includes(to.split('/').at(-1));
  };
  const joined = new Set([main, ...helpers.filter((one) => names(like, one))]);
  for (const one of joined)
    for (const other of helpers) if (names(one, other) || names(other, one)) joined.add(other);
  done.set(key, joined);
  return joined;
}

/** Whether a new file of the app belongs to a job: it helps the owner and is joined to it, or it opens a job and says why. */
export function belongs(file, files, parts = PARTS) {
  return parts.some(({ main, like = main, files: helpers = [], why = '' }) => {
    if (file === main) return why.trim().length >= 60;
    const folder = helpers.find((one) => one.endsWith('/') && file.startsWith(one));
    if (folder) return main.startsWith(folder) && why.trim().length >= 60;
    if (!helpers.includes(file)) return false;
    return joinedTo(main, like, helpers, files).has(file);
  });
}
