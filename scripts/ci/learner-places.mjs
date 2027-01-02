// Every place in the browser where the app keeps something: first what the learner does, then the
// rest. A test compares both lists with the code (tools/old-file-wall.test.mjs) and the second of the
// four walls counts what is missing from the learner's own copy (scripts/ci/four-walls.mjs).
import ts from 'typescript';
import { APP, functionName, functionsNamed, lineOf, treeOf } from './app-source.mjs';

// The copy is Settings' "Export a backup". It holds the learner's record with its log of conversations
// and its operation history. The import puts back the same, and already what the learner does outside
// the record (DEVICE_PART), which Export adds once writesPart() there says so.
const BACKUP = [
  {
    file: 'record-host.mjs',
    inside: 'exportBackup',
    code: 'const backup = this.#backup(state.record, state.archive, journal);',
  },
];
// What stands beside the record: in the copy only while Export writes it. Which keys that part takes is
// said once, in CARRIED there, and tools/device-copy.test.mjs holds it against this list.
export const DEVICE_PART = [
  {
    file: 'modules/device-copy.mjs',
    inside: 'gather',
    code: 'return { local, rows: await personal.list().catch(or(UNREAD, [])), record: await room.read().catch(or(ROOM_UNREAD, null)), left };',
    and: { file: 'modules/device-copy.mjs', inside: 'writesPart', code: 'return true;' },
  },
];
// Drafts are first written into the record; the export waits for that and refuses without it.
const VIA_DRAFTS = [
  {
    file: 'corridor.js',
    inside: 'buildExportRecord',
    code: "if (!paused && !(await flushRecordDrafts())) return { text: null, warning: 'drafts-unsettled' };",
  },
];

/*
 * keys   where it is kept; * stands for a part that differs (a deck, an installation)
 * kind   local (localStorage), session (sessionStorage), database (IndexedDB) or cache;
 *        a list where one name is used in two of them
 * file   the app file that names it
 * copy   the statement that puts it in the copy and the function it stands in, or false
 * leaves what the copy leaves out of it on purpose, and the code that does so, with its function
 *        When the code of copy or leaves is renamed or moves, put the new one beside the old: the
 *        version the change started from still has the old one, and must count the same. The old one
 *        can go in a later change.
 * loses  whether work is lost when it goes; false for a place in a text or a card still in hand
 */
export const LEARNER_PLACES = [
  {
    name: 'the record: cards, answers, notes, lists, saved sources, tests, conversations',
    keys: ['kairo-local-record:*'],
    kind: 'database',
    file: 'record-binding.mjs',
    copy: BACKUP,
    leaves: {
      name: "answers to the learner's own imported test papers; the copy only names them",
      by: [
        {
          file: 'record-host.mjs',
          inside: 'portable',
          code: 'withoutPrivateAssessments(record)',
        },
      ],
    },
    loses: true,
  },
  {
    name: 'the record in its older place, moved into the database at the first start',
    keys: ['kairo-corridor-v1', 'bunki-drift-v1'],
    kind: 'local',
    file: 'record-controller.mjs',
    copy: BACKUP,
    loses: true,
  },
  {
    name: 'the conversations in their older place, moved the same way',
    keys: ['kairo-ai-log'],
    kind: 'database',
    file: 'corridor.js',
    copy: BACKUP,
    loses: true,
  },
  {
    name: 'a question to the teacher being written, until it is in the record',
    keys: ['kairo-teacher-draft-recovery-v1:*'],
    kind: 'local',
    file: 'teacher-draft-controller.mjs',
    copy: VIA_DRAFTS,
    loses: true,
  },
  {
    name: 'a practice sentence being written, until it is in the record',
    keys: ['kairo-sentence-draft-recovery-v1:*'],
    kind: 'local',
    file: 'sentence-draft-controller.mjs',
    copy: VIA_DRAFTS,
    loses: true,
  },
  {
    name: 'other text typed in a window and not yet saved',
    keys: ['kairo-record-drafts-v1'],
    kind: 'session',
    file: 'corridor.js',
    copy: false,
    loses: true,
  },
  {
    name: 'texts being brought in: a source, a file, an excerpt, a transcript',
    keys: [
      'kairo-source-capture-draft-v1:*',
      'kairo-file-capture-draft-v1:*',
      'kairo-listening-excerpt-draft-v1:*',
      'kairo-listening-transcript-draft-v1:*',
    ],
    kind: 'local',
    file: 'source-inbox.mjs',
    copy: false,
    loses: true,
  },
  {
    name: 'the decks: answers and schedule of each, with older ledgers set aside',
    keys: ['bunki-cloze:*'],
    kind: 'local',
    file: 'decks/player/mount.js',
    copy: DEVICE_PART,
    loses: true,
  },
  {
    name: 'the context deck: answers and schedule, with older ledgers set aside',
    keys: ['bunki-srs-deck:*'],
    kind: 'local',
    file: 'decks/context-dense/mount.js',
    copy: DEVICE_PART,
    loses: true,
  },
  {
    name: 'the personal collections: their cards and answers',
    keys: ['bunki-personal-collections-v1'],
    kind: 'database',
    file: 'decks/personal/store.mjs',
    copy: DEVICE_PART,
    loses: true,
  },
  {
    name: 'the study room on a device paired with nothing: every answer',
    keys: ['bunki-shared-study-preview-v1'],
    kind: 'database',
    file: 'shared-study-runtime.mjs',
    copy: DEVICE_PART,
    loses: true,
  },
  {
    name: 'the study room on a paired device: answers the server may not have yet',
    keys: ['bunki-shared-study-paired-*'],
    kind: 'database',
    file: 'shared-study-paired-host.mjs',
    copy: false,
    loses: true,
  },
  {
    name: 'words chosen to study next or to skip, and word cards being made (app alone)',
    keys: ['bunki.intent-journal.v1:*'],
    kind: 'local',
    file: 'corridor.js',
    copy: DEVICE_PART,
    loses: true,
  },
  {
    name: 'the same choices in the study room (the copy has those of a room paired with nothing)',
    keys: ['bunki-shared-study:intent-journal:v1:*'],
    kind: 'local',
    file: 'study-engine-adapter.mjs',
    copy: false,
    loses: true,
  },
  {
    name: 'words looked up while reading, with their sentence',
    keys: ['bunki.reading-encounters.v1:*'],
    kind: 'local',
    file: 'corridor.js',
    copy: DEVICE_PART,
    loses: true,
  },
  {
    name: 'a guided session: answers, own text, words saved, the session before it',
    keys: ['kairo-guided-session-v1:*'],
    kind: 'local',
    file: 'guided-session.mjs',
    copy: DEVICE_PART,
    loses: true,
  },
  {
    name: 'practice on the kanji poster: every attempt',
    keys: ['bunki.poster.practice.v1'],
    kind: 'local',
    file: 'poster/poster-data.mjs',
    copy: DEVICE_PART,
    loses: true,
  },
  {
    name: 'best scores in the poster games',
    keys: ['bunki.poster.games.best.v1'],
    kind: 'local',
    file: 'poster/poster-games.mjs',
    copy: DEVICE_PART,
    loses: true,
  },
  {
    name: 'spoken lines the learner kept, with their sound',
    keys: ['kairo-speak-audio'],
    kind: 'database',
    file: 'speak.js',
    copy: false,
    loses: true,
  },
  {
    name: "the writing journal: its pages, corrections and points, and a book it couldn't read",
    keys: ['bunki.journal.trial.v1', 'bunki.journal.trial.v1.unread.*'],
    kind: 'local',
    file: '/packages/journal/src/store.ts',
    copy: DEVICE_PART,
    loses: true,
  },
  {
    name: 'the last journal restore notice, a local duplicate for sleeping windows',
    keys: ['bunki.journal.trial.v1.restore'],
    kind: 'local',
    file: '/packages/journal/src/page/desk.ts',
    copy: false,
    loses: false,
  },
  {
    name: 'problem reports written by the learner, with pictures',
    keys: ['bunki-maintenance-reports-v1'],
    kind: 'database',
    file: 'maintenance/report-client.js',
    copy: false,
    loses: true,
  },
  {
    name: 'a note on the trial version being written',
    keys: ['bunki-prototype:note-draft:v1'],
    kind: 'local',
    file: 'prototype-layer.mjs',
    copy: false,
    loses: true,
  },
  {
    name: 'the review card in hand, not yet graded',
    keys: ['kairo-pending-review-v1'],
    kind: 'local',
    file: 'corridor.js',
    copy: false,
    loses: false,
  },
  {
    name: 'the study room card in hand, not yet graded',
    keys: [
      'nihongo.pregrade-attempt.v1:*',
      'bunki-shared-study:appearance:nihongo.pregrade-attempt.v1:*',
    ],
    kind: 'local',
    file: 'modules/pinned-word-study.mjs',
    copy: false,
    loses: false,
  },
  {
    name: "today's answered words, so another room does not ask them again",
    keys: ['bunki-srs:answered-today'],
    kind: 'local',
    file: 'vendor/shared-study-engine/client/vendor/srs-core.mjs',
    copy: false,
    loses: false,
  },
  {
    name: 'how long each study sitting took',
    keys: ['nihongo.session-timings.v1:*'],
    kind: 'local',
    file: 'vendor/shared-study-engine/client/app/session-timings.mjs',
    copy: false,
    loses: false,
  },
  {
    name: 'the place in a saved text',
    keys: ['kairo-source-line-v1:*'],
    kind: 'local',
    file: 'source-inbox.mjs',
    copy: false,
    loses: false,
  },
  {
    name: 'the place in a text being edited',
    keys: ['kairo-source-edit-resume-v1:*'],
    kind: 'local',
    file: 'corridor.js',
    copy: false,
    loses: false,
  },
  {
    name: 'the same place, for a reload of this window',
    keys: ['kairo-source-edit-place-v1:*'],
    kind: 'session',
    file: 'corridor.js',
    copy: false,
    loses: false,
  },
  {
    name: 'the last words walked through in the word web',
    keys: ['bunki-word-web-walk'],
    kind: 'session',
    file: 'corridor.js',
    copy: false,
    loses: false,
  },
];

/** Kept as well, and not the learner's work: what it is, the app file that names it, its kind, its keys. */
export const OTHER_PLACES = [
  [
    'look: theme, wash',
    'corridor.js',
    'local',
    'kairo-theme',
    'bunki-sky-wash',
    'bunki-look-linked',
  ],
  [
    'look of the sky, and the one tried in this tab',
    'corridor.js',
    ['local', 'session'],
    'bunki-sky-look',
  ],
  [
    'language and layout',
    'corridor.js',
    'local',
    'kairo-ui-lang',
    'kairo-layout',
    'bunki-trial-doors',
  ],
  [
    'folds and first-time hints',
    'corridor.js',
    'local',
    'bunki-today-detail',
    'kairo-word-ladder-demo-v1',
  ],
  ['English under a reading', 'corridor.js', 'local', 'bunki-reader-english'],
  [
    'stroke speed, writing, voice, highlight',
    'corridor.js',
    'local',
    'kairo-stroke-speed-v1',
    'kairo-word-brush-v1',
    'kairo-voice-by-itself-v2',
    'kairo-read-highlight-v1',
  ],
  [
    'goal, level and text size as chosen',
    'modules/learner.mjs',
    'local',
    'bunki-goal-v1',
    'kairo-exam-level-v1',
    'kairo-reading-size-v1',
  ],
  ['deck display choices', 'decks/player/mount.js', 'local', 'bunki-cloze:prefs:v3:*'],
  ['context deck look', 'decks/context-dense/mount.js', 'local', 'bunki-srs-deck:*:look'],
  [
    'study room look',
    'decks/player/shared-frame.mjs',
    'local',
    'bunki-srs-study-room:*',
    'bunki-shared-study:appearance:*',
  ],
  [
    'study room choices',
    'vendor/shared-study-engine/client/app/app.mjs',
    'local',
    'nihongo.interface-language.v1',
    'nihongo.qa.appearance.v1',
    'nihongo.interval-hints.v1',
    'nihongo.speak-on-reveal.v1',
    'nihongo.speaker-only.v1',
    'nihongo.swipe-grading.v1',
    'nihongo.speak-rate.v1',
    'nihongo.finish-ack.v1:*',
  ],
  [
    'study room reading highlight',
    'vendor/shared-study-engine/client/app/card-audio.mjs',
    'local',
    'nihongo.highlight-reading.v1',
  ],
  ['guided session helpers on or off', 'guided-moments.mjs', 'local', 'kairo-moments-v1'],
  [
    'trial version switches',
    'prototype-layer.mjs',
    'local',
    'bunki-prototype:intro-dismissed:v1',
    'bunki-prototype:ito-depth:v1',
  ],
  [
    'poster paper and sound',
    'poster/poster-app.mjs',
    'local',
    'bunki.poster.sound',
    'bunki.poster.paper',
  ],
  ['first screen', 'sky/mount.mjs', 'session', 'bunki-live:first-screen', 'bunki-sky-hero'],
  ['sky choice', 'world/choice.mjs', 'local', 'bunki-live:sky'],
  [
    'known kanji when the street runs outside the app; in the app the record fills it',
    'sky/kyoto/kyoto.mjs',
    'local',
    'bunki_v10_known_kanji',
  ],
  [
    'journal trial: days moved on',
    '/packages/journal/src/page/desk.ts',
    'local',
    'bunki.journal.trial.ahead',
  ],
  [
    'name of the record and a move of it in progress',
    'record-binding.mjs',
    'local',
    'kairo-local-record-binding-v1',
    'kairo-local-record-adoption-v1',
  ],
  ['return after a reload', 'corridor.js', 'session', 'kairo-retry-route-v1'],
  ['signal between windows', 'corridor.js', 'local', 'kairo-crossing-v1'],
  [
    'kanji course: day off and hold',
    'journey-lifecycle.mjs',
    'local',
    'bunki-journey:off-day',
    'bunki-journey:hold',
  ],
  [
    'sources the learner let an AI service read',
    'source-processing.mjs',
    'local',
    'kairo-source-processing-v1:*',
  ],
  ['AI service address and key', 'corridor.js', 'local', 'kairo-ai-provider-v1', 'kairo-ai-key'],
  ['report service address', 'corridor.js', 'local', 'kairo-report-relay-v1'],
  [
    'which draft report a window edits',
    'maintenance/report-client.js',
    'session',
    'bunki-reports-editor:*',
  ],
  ['speaking: key and cost', 'speak.js', 'local', 'kairo-speak-device-v1', 'kairo-speak-spend-v1'],
  ['voice pairing', 'modules/voice-client.mjs', 'database', 'bunki-voice'],
  ['voice clips made', 'modules/voice-clip-store.mjs', 'database', 'bunki-voice-clips-v*'],
  ['last voice state', 'modules/voice-layer.mjs', 'session', 'kairo-voice-last'],
  ['frame times', 'corridor.js', 'local', 'kairo-frames'],
  ['study pairing: this device', 'shared-study-pairing.mjs', 'database', 'bunki-study-device'],
  [
    'study pairing',
    'shared-study-pairing.mjs',
    'local',
    'bunki-shared-study:paired:v1',
    'bunki-shared-study:paired:v1:probe',
    'bunki-shared-study:ended:v1',
  ],
  [
    'name of the unpaired study record',
    'shared-study-preview-day.mjs',
    'local',
    'bunki-shared-study:preview-install:*',
  ],
  [
    'cards delivered',
    'shared-study-content-history.mjs',
    'local',
    'bunki-shared-study:content-history:v1:*',
  ],
  [
    'test papers brought in as files',
    'assessment-delivery.mjs',
    'database',
    'kairo-private-assessment',
  ],
  ['downloads: tests', 'assessment-delivery.mjs', 'cache', 'kairo-assessment-public:*'],
  [
    'downloads: the app and dictionary',
    'sw.js',
    'cache',
    'kairo:*',
    'kairo-dict-v2:*',
    'kairo-dict-control-v2:*',
  ],
  ['downloads: articles', 'modules/day-articles.mjs', 'cache', 'bunki-day-articles'],
  [
    'downloads: study sound',
    'vendor/shared-study-engine/client/app/browser-audio-pack-host.mjs',
    'database',
    'nihongo-audio-packs-v1-*',
  ],
  [
    'downloads: trial sound',
    'vendor/shared-study-engine/client/app/trial-audio.mjs',
    'cache',
    'nihongo-kore-trial-audio-v1',
  ],
  [
    'sound asked for',
    'vendor/shared-study-engine/client/app/private-audio-demand.mjs',
    'database',
    'nsrs-private-audio-demand-v1',
  ],
  ['time of the last app update', 'modules/app-update.mjs', 'local', 'bunki-app-changed-at'],
  [
    'films: light, dots under new words',
    'modules/rooms/films/index.mjs',
    'local',
    'kairo-films-light-v1',
    'kairo-films-marks-v1',
  ],
  [
    'films: how much of a scene goes onto a card',
    'modules/rooms/films/film-keep.mjs',
    'local',
    'kairo-films-scene-v1',
  ],
  [
    'test copy of the study room',
    'shared-study-test-host.mjs',
    'database',
    'bunki-shared-study-qa-*',
  ],
  [
    'test copy of the study room: its name',
    'shared-study-test-host.mjs',
    'local',
    'bunki-shared-study:qa:*',
  ],
  [
    'engine defaults the app always replaces: store',
    'vendor/shared-study-engine/client/storage/indexeddb.mjs',
    'database',
    'nsrs-replica-qa-v1',
  ],
  [
    'engine defaults the app always replaces: sound',
    'vendor/shared-study-engine/client/storage/audio-pack-indexeddb.mjs',
    'database',
    'nsrs-audio-pack-byte-store-v1',
  ],
  [
    'engine defaults the app always replaces: choices',
    'vendor/shared-study-engine/client/player/intent-journal.mjs',
    'local',
    'nihongo.intent-journal.v1:*',
  ],
  [
    'package not used by the app',
    '/packages/persistence/src/web/adapter.ts',
    'local',
    'bunki.persistence.web.v1',
  ],
].map(([name, file, kind, ...keys]) => ({ name, file, kind, keys }));

/** Names that look like a store's and are none: formats, catalogues, locks, channels. */
export const NOT_STORES = [
  'bunki-fsrs6-r090-defaults-v1',
  'bunki-shared-study-preview-profile-v1',
  'bunki-v11-historical',
  'bunki-v11-reading-catalog',
  'kairo-record:kairo-corridor-v1:kairo-ai-log',
  'kairo-record-hint-v1',
  'kairo-v17-dev',
  'nsrs-dict-v2-',
  'nsrs-dict-v2-manifest',
  'nsrs-policy-v1',
];

/** Writers whose key the code alone does not show, read by hand: file and function, and what they write. */
export const HAND_READ = {
  'corridor.js write': 'the two marks of the kanji course (journey-lifecycle.mjs)',
  'decks/context-dense/engine.js setAside': 'a deck ledger set aside, under the name of the deck',
  'modules/art-entry.mjs set': 'the width and sentence level of an entry page, named by that page',
  'modules/device-copy.mjs keep':
    'puts back what a backup brings, under keys of its own list (CARRIED) and one name of the study room',
  'modules/host.mjs setItem': 'passes on to localStorage what a caller names',
  'study-engine-adapter.mjs setItem': 'passes on the study choices of one learner',
  'sw.js pruneGeneration': 'an older download of the app',
  'sw.js drainGeneration': 'an older download of the app',
  'sw.js carryForwardPreservedAssets': 'an older download of the app',
  'vendor/shared-study-engine/client/app/app.mjs setItem': 'passes on a study room choice',
  'vendor/shared-study-engine/client/app/app.mjs savePendingAttempt': 'the card in hand',
  'vendor/shared-study-engine/client/app/app.mjs clearPendingAttempt': 'the card in hand',
  'vendor/shared-study-engine/client/player/intent-journal.mjs enqueueLockedReconcile':
    'the study choices, under the name the app gives',
  'vendor/shared-study-engine/client/player/intent-journal.mjs persist': 'the same',
  'vendor/shared-study-engine/client/player/intent-journal.mjs execute': 'the same',
  'packages/persistence/src/replication/indexeddb.ts open':
    "the record's database, named by the app",
  'packages/persistence/src/web/adapter.ts #persist': 'not used by the app',
};

/* ---- reading the code ---- */

const K = ts.SyntaxKind;
const TELLS =
  /setItem|indexedDB|IndexedDb|databaseName|caches\b|cacheStorage|localStorage|sessionStorage|\.open\(/u;
/** A constant that looks like the name of a store: ours by its first word, with a version in it. */
const STORE_NAME = /^(?:kairo|bunki|nihongo|nsrs)[-._:][^\s/]*v\d+(?:$|[-._:])/u;
/** The browser's stores by the name they go by. As a text, a store stands for its kind with a mark before it. */
const STORES = new Map([
  ['localStorage', '\0local'],
  ['sessionStorage', '\0session'],
  ['indexedDB', '\0database'],
  ['caches', '\0cache'],
]);
const EXAM_FORM = /^kairo-original-jlpt-/u;

const unwrap = (node) => {
  let at = node;
  while (ts.isParenthesizedExpression(at) || ts.isAsExpression(at) || ts.isNonNullExpression(at))
    at = at.expression;
  return at;
};
const isText = (node) => ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node);
const few = (texts) => [...new Set(texts)].slice(0, 60);
const crossed = (left, right) => few(left.flatMap((a) => right.map((b) => a + b)));
const isScope = (node) =>
  ts.isFunctionLike(node) || ts.isBlock(node) || ts.isSourceFile(node) || ts.isForStatement(node);
const scopeOf = (node) => {
  let at = node.parent;
  while (at && !isScope(at)) at = at.parent;
  return at;
};

/** What each file declares, and who is called where: enough to follow a key back to its text. */
const indexed = new WeakMap();
function indexFile(path, text) {
  const tree = treeOf(path, text);
  if (!indexed.has(tree)) indexed.set(tree, indexTree(tree));
  return { path, ...indexed.get(tree) };
}
function indexTree(tree) {
  const declared = new Map();
  const fields = new Map();
  const calls = new Map();
  const sinks = [];
  const texts = new Map();
  const exports = new Set();
  const add = (map, key, value) => map.set(key, [...(map.get(key) ?? []), value]);
  const visit = (node) => {
    if (ts.isExportSpecifier(node)) exports.add(node.name.text);
    else if (node.modifiers?.some((one) => one.kind === K.ExportKeyword))
      for (const one of node.declarationList?.declarations ?? [node])
        if (one.name) exports.add(one.name.getText());
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name))
      add(declared, node.name.text, { scope: scopeOf(node), value: node.initializer });
    else if (ts.isBindingElement(node) && STORES.has(node.propertyName?.getText()))
      add(declared, node.name.getText(), { scope: scopeOf(node), value: node.propertyName });
    else if (ts.isFunctionDeclaration(node) && node.name)
      add(declared, node.name.text, { scope: scopeOf(node), value: node });
    else if (ts.isParameter(node)) {
      const at = node.parent.parameters.indexOf(node);
      if (ts.isIdentifier(node.name))
        add(declared, node.name.text, {
          scope: node.parent,
          at,
          value: node.initializer,
          param: true,
        });
      else if (ts.isObjectBindingPattern(node.name))
        for (const part of node.name.elements)
          if (ts.isIdentifier(part.name))
            add(declared, part.name.text, {
              scope: node.parent,
              at,
              field: (part.propertyName ?? part.name).getText(),
              value: part.initializer,
              param: true,
            });
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === K.EqualsToken &&
      ts.isIdentifier(node.left)
    )
      add(declared, node.left.text, { later: node, value: node.right });
    const field = ts.isPropertyDeclaration(node)
      ? [node.name, node.initializer]
      : ts.isBinaryExpression(node) &&
        node.operatorToken.kind === K.EqualsToken &&
        ts.isPropertyAccessExpression(node.left) &&
        node.left.expression.kind === K.ThisKeyword && [node.left.name, node.right];
    if (field?.[1]) add(fields, field[0].getText(), field[1]);
    if (ts.isCallExpression(node)) {
      const called = unwrap(node.expression);
      const name = ts.isPropertyAccessExpression(called)
        ? called.name.text
        : ts.isIdentifier(called)
          ? called.text
          : '';
      add(calls, name, node);
      if (name === 'setItem' && node.arguments.length > 1)
        sinks.push({ node, key: node.arguments[0], kind: 'web', store: called.expression });
      if (name === 'open' && ts.isPropertyAccessExpression(called) && node.arguments.length) {
        const from = called.expression.getText();
        if (/cache/iu.test(from)) sinks.push({ node, key: node.arguments[0], kind: 'cache' });
        else if (/^(?:.*\.)?(?:indexedDB|idb|database|databases|factory)$/u.test(from))
          sinks.push({ node, key: node.arguments[0], kind: 'database' });
        else sinks.push({ node, key: node.arguments[0], store: called.expression });
      }
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === K.EqualsToken &&
      (ts.isPropertyAccessExpression(node.left) || ts.isElementAccessExpression(node.left)) &&
      /(?:^|\.)(?:localStorage|sessionStorage)$/u.test(node.left.expression.getText())
    )
      sinks.push({
        node,
        key: node.left.argumentExpression ?? node.left.name,
        kind: 'web',
        store: node.left.expression,
      });
    else if (ts.isPropertyAssignment(node) && node.name.getText() === 'databaseName')
      sinks.push({ node, key: node.initializer, kind: 'database', named: true });
    if (isText(node) || node.kind === K.TemplateHead)
      if (!texts.has(node.text)) texts.set(node.text, lineOf(node));
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return { declared, fields, calls, sinks, texts, exports };
}

const inside = (node, scope) => {
  for (let at = node; at; at = at.parent) if (at === scope) return true;
  return false;
};

/** The texts an expression can stand for, * where the code alone doesn't say. */
function reader(files) {
  const exported = (name) => {
    for (const file of files.values())
      for (const found of file.declared.get(name) ?? [])
        if (found.scope && ts.isSourceFile(found.scope) && found.value) return [file, found.value];
    return null;
  };
  const known = new Map();
  const read = (file, raw, depth) => {
    if (!raw || depth > 9) return ['*'];
    if (known.has(raw)) return known.get(raw);
    known.set(raw, ['*']);
    const texts = few(follow(file, unwrap(raw), depth));
    known.set(raw, texts);
    return texts;
  };
  const follow = (file, node, depth) => {
    if (isText(node)) return [node.text];
    if (ts.isTemplateExpression(node))
      return node.templateSpans.reduce(
        (done, span) =>
          crossed(crossed(done, read(file, span.expression, depth + 1)), [span.literal.text]),
        [node.head.text],
      );
    if (ts.isBinaryExpression(node)) {
      const sign = node.operatorToken.kind;
      if (sign === K.PlusToken)
        return crossed(read(file, node.left, depth + 1), read(file, node.right, depth + 1));
      if (sign === K.BarBarToken || sign === K.QuestionQuestionToken)
        return [...read(file, node.left, depth + 1), ...read(file, node.right, depth + 1)];
      return ['*'];
    }
    if (ts.isConditionalExpression(node))
      return [...read(file, node.whenTrue, depth + 1), ...read(file, node.whenFalse, depth + 1)];
    if (ts.isElementAccessExpression(node)) {
      const list = valueOf(file, node.expression);
      if (list && ts.isArrayLiteralExpression(list))
        return list.elements.flatMap((one) => read(file, one, depth + 1));
      return ['*'];
    }
    if (ts.isPropertyAccessExpression(node)) {
      if (STORES.has(node.name.text)) return [STORES.get(node.name.text)];
      if (node.expression.kind === K.ThisKeyword) {
        const values = file.fields.get(node.name.text) ?? [];
        return values.length ? values.flatMap((one) => read(file, one, depth + 1)) : ['*'];
      }
      const object = valueOf(file, node.expression);
      const field =
        object &&
        ts.isObjectLiteralExpression(object) &&
        object.properties.find((one) => one.name?.getText() === node.name.text);
      return field?.initializer ? read(file, field.initializer, depth + 1) : ['*'];
    }
    if (ts.isCallExpression(node)) {
      if (node.expression.getText() === 'String') return read(file, node.arguments[0], depth + 1);
      const made = ts.isIdentifier(node.expression) && valueOf(file, node.expression);
      if (made && ts.isFunctionLike(made) && made.body) {
        const given = ts.isBlock(made.body)
          ? made.body.statements.filter(ts.isReturnStatement).map((one) => one.expression)
          : [made.body];
        return given.length ? given.flatMap((one) => read(file, one, depth + 1)) : ['*'];
      }
      return ['*'];
    }
    if (!ts.isIdentifier(node)) return ['*'];
    const all = file.declared.get(node.text) ?? [];
    const near = all
      .filter((one) => one.scope && inside(node, one.scope))
      .sort((a, b) => b.scope.pos - a.scope.pos);
    const own = near.find((one) => one.param || one.value) ?? near[0];
    if (own?.param) return passed(file, own, depth);
    if (own) {
      const later = all.filter((one) => one.later && inside(one.later, own.scope));
      const values = [own, ...later]
        .map((one) => one.value)
        .filter((one) => one && !(isText(one) && one.text === ''));
      return values.length ? values.flatMap((one) => read(file, one, depth + 1)) : ['*'];
    }
    if (STORES.has(node.text)) return [STORES.get(node.text)];
    const [other, value] = exported(node.text) ?? [];
    return value ? read(other, value, depth + 1) : ['*'];
  };
  /** What callers hand to a parameter: in the same file, and for a file's own function where it is imported. */
  const passed = (file, own, depth) => {
    const name = functionName(own.scope);
    const preset = own.value ? read(file, own.value, depth + 1) : [];
    if (!name) return preset.length ? preset : ['*'];
    const shared = file.exports.has(name) && ts.isSourceFile(scopeOf(own.scope) ?? own.scope);
    const callsIn = (one) =>
      (one.calls.get(name) ?? []).filter(
        (call) => one === file || (ts.isIdentifier(call.expression) && !one.declared.has(name)),
      );
    const given = (shared ? [...files.values()] : [file]).flatMap((one) =>
      callsIn(one).flatMap((call) => {
        let value = call.arguments[own.at];
        if (value && own.field) {
          const object = valueOf(one, value) ?? unwrap(value);
          if (!ts.isObjectLiteralExpression(object)) return ['*'];
          const field = object.properties.find((part) => part.name?.getText() === own.field);
          value =
            field?.initializer ??
            (field && ts.isShorthandPropertyAssignment(field) ? field.name : null);
        }
        return value ? read(one, value, depth + 1) : [];
      }),
    );
    const every = [...preset, ...given];
    return every.length ? every : ['*'];
  };
  const valueOf = (file, raw) => {
    const node = unwrap(raw);
    if (ts.isCallExpression(node) && /^Object\.freeze$/u.test(node.expression.getText()))
      return unwrap(node.arguments[0]);
    if (!ts.isIdentifier(node)) return ts.isIdentifier(node) ? null : node;
    const own = (file.declared.get(node.text) ?? [])
      .filter((one) => one.scope && !one.param && inside(node, one.scope) && one.value)
      .sort((a, b) => b.scope.pos - a.scope.pos)[0];
    const value = own?.value ?? exported(node.text)?.[1];
    return value && value !== node ? valueOf(file, value) : null;
  };
  return (file, node) => read(file, node, 0);
}

const lead = (key) => key.split('*')[0];
const shown = (path) => (path.startsWith(APP) ? path.slice(APP.length) : path);

/**
 * Every store the code names. `named`: key to the places it is written or spelled at, with the kinds
 * of store it is written to there (web: localStorage or sessionStorage, the code alone doesn't say
 * which; none where it is only spelled). `unread`: writes whose key the code alone does not give, by
 * file and the function they stand in.
 */
export function storesIn(sources) {
  const files = new Map();
  for (const [path, text] of sources)
    if (
      !path.endsWith('.css') &&
      (TELLS.test(text) || /(?:kairo|bunki|nihongo|nsrs)[-._:]/u.test(text))
    )
      files.set(path, indexFile(path, text));
  const readKey = reader(files);
  const kindsOf = (file, { kind, store }) => {
    if (!store) return [kind];
    const seen = readKey(file, store).filter((one) => one.startsWith('\0'));
    return seen.length ? seen.map((one) => one.slice(1)) : kind ? [kind] : [];
  };
  const named = new Map();
  const unread = new Map();
  const note = (map, key, place) => map.set(key, [...(map.get(key) ?? []), place]);
  for (const file of files.values()) {
    for (const sink of file.sinks) {
      const place = `${shown(file.path)}:${lineOf(sink.node)}`;
      const kinds = kindsOf(file, sink);
      if (!kinds.length) continue;
      for (const key of readKey(file, sink.key))
        if (lead(key).length > 2) note(named, key, { at: place, kinds });
        else if (!sink.named) {
          let owner = sink.node;
          while (owner && !functionName(owner)) owner = owner.parent;
          note(unread, `${shown(file.path)} ${owner ? functionName(owner) : '(top)'}`, place);
        }
    }
    for (const [text, line] of file.texts)
      if (STORE_NAME.test(text) && !EXAM_FORM.test(text))
        note(named, text, { at: `${shown(file.path)}:${line}` });
  }
  return { named, unread, files };
}

const pattern = (key) =>
  new RegExp(
    `^${key
      .split('*')
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'))
      .join('.*')}$`,
    'u',
  );

const LISTED = [...LEARNER_PLACES, ...OTHER_PLACES];

const isKind = (kinds, kind) =>
  !kinds ||
  [kind]
    .flat()
    .some(
      (one) => kinds.includes(one) || (kinds.includes('web') && /^(?:local|session)$/u.test(one)),
    );

/** The listed key a name in the code belongs to: of the same kind of store, and the one that says most about it. */
function listedAs(name, kinds, places = LISTED) {
  return places
    .filter((place) => isKind(kinds, place.kind))
    .flatMap((place) => place.keys)
    .filter(
      (key) => pattern(key).test(name) || (key.endsWith('*') && lead(key).slice(0, -1) === name),
    )
    .sort((a, b) => lead(b).length - lead(a).length || b.length - a.length)[0];
}
/** The first place where a name is used for a store that is on no list. */
const unlisted = (name, uses, places) =>
  NOT_STORES.includes(name) ? null : uses.find(({ kinds }) => !listedAs(name, kinds, places));

/** Whether one of these pieces of code stands in its function, with the one it needs (`and`): as code, not in a comment or a text. */
const holds = (sources, pieces) =>
  pieces.some(({ file, inside: name, code, and }) => {
    const wanted = tokensOf(treeOf('code.mjs', code)).join('\n');
    const bodies = functionsNamed(treeOf(file, sources.get(APP + file) ?? ''), name);
    return (
      bodies.length > 0 &&
      (!and || holds(sources, [and])) &&
      bodies.every((body) => `\n${tokensOf(body.body).join('\n')}\n`.includes(`\n${wanted}\n`))
    );
  });
/** The words of a piece of code, without comments and without the named functions inside it. */
const tokensOf = (node) =>
  node
    .getChildren()
    .filter((child) => !ts.isJSDoc(child) && !functionName(child))
    .flatMap((child) => (child.getChildCount() ? tokensOf(child) : child.getText() || []));

/** What the lists and the code disagree about, one plain line each. */
export function disagreements(sources, { places = LISTED, handRead = HAND_READ } = {}) {
  const { named, unread, files } = storesIn(sources);
  const lines = [];
  for (const [name, uses] of named) {
    const use = unlisted(name, uses, places);
    if (use)
      lines.push(
        `${use.at} keeps something under "${name}", which is on neither list${listedAs(name, null, places) ? ` for a store of this kind (${use.kinds.join(', ')})` : ''}`,
      );
  }
  for (const [writer, at] of unread)
    if (!(writer in handRead))
      lines.push(`${at[0]} writes under a name the code doesn't show (${writer})`);
  for (const writer of Object.keys(handRead))
    if (!unread.has(writer)) lines.push(`${writer} is listed as read by hand and is gone`);
  for (const { leaves } of places)
    if (leaves && !holds(sources, leaves.by))
      lines.push(`the code that leaves out "${leaves.name}" is not where the list says`);
  for (const { file, keys: own } of places) {
    const path = file.startsWith('/') ? file.slice(1) : APP + file;
    const texts = [...(files.get(path)?.texts.keys() ?? [])];
    for (const key of own)
      if (
        !texts.some(
          (text) => text.length > 3 && (lead(key).startsWith(text) || text.startsWith(lead(key))),
        )
      )
        lines.push(`"${key}" is listed and ${file} no longer names it`);
  }
  return lines;
}

/** The learner's places a version has, and which of them its own copy leaves out. */
export function missingFromCopy(sources) {
  const { named } = storesIn(sources);
  const used = new Set(
    [...named].flatMap(([name, uses]) => uses.map(({ kinds }) => listedAs(name, kinds))),
  );
  const missing = LEARNER_PLACES.filter(({ leaves }) => leaves && holds(sources, leaves.by)).map(
    ({ file, leaves }) => ({ what: leaves.name, where: shown(file) }),
  );
  const inCopy = new Map(
    [BACKUP, DEVICE_PART, VIA_DRAFTS].map((one) => [one, holds(sources, one)]),
  );
  for (const place of LEARNER_PLACES)
    if (place.loses && !inCopy.get(place.copy))
      for (const key of place.keys)
        if (used.has(key))
          missing.push({ what: `${key} (${place.name})`, where: shown(place.file) });
  for (const [name, uses] of named) {
    const use = unlisted(name, uses);
    if (use) missing.push({ what: `${name} (on neither list yet)`, where: use.at });
  }
  return missing;
}
