// Seven walls (the first four gave the file its name): what a change may only leave as it was or make fewer. The version the change started
// from (the merge base with the target branch) and the change itself are measured by this same script,
// so no number is stored.
//   1 places that judge the learner, or choose for them, by rules of their own
//   2 places that keep learner work and are missing from the learner's own copy
//   3 pages and panels for one word beside the quick look
//   4 colours written by hand in the stylesheets
//   5 places that write a kanji's strokes by themselves beside the app's brush
//   6 places that make sound by themselves
//   7 new files that belong to no job on the list of the app's parts (app-parts.mjs)
//
//   node scripts/ci/four-walls.mjs [target branch, origin/next by default]
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import {
  APP,
  fileAt,
  filesAt,
  filesHere,
  lineOf,
  mergeBase,
  treeOf,
  walkFunctions,
} from './app-source.mjs';
import { belongs, partOf } from './app-parts.mjs';
import { missingFromCopy } from './learner-places.mjs';

const K = ts.SyntaxKind;

/*
 * Wall 1. A place counts when one named function
 *  - weighs a card: compares its state with a number, or its stability, lapses, reps, interval, due
 *    time or recall chance by size with anything but zero, or for equality with a number that isn't
 *    zero (either way round; `due > 0` asks whether there is any and is free, and so are the ending
 *    of a plural and the check that a state is from 0 to 3); or
 *  - weighs an answer: compares the grade in a row of the review or observation log; or
 *  - puts things in order (sort) and reads the schedule, a log, or what was read, done or marked.
 * The three files that own the schedule do not count. LISTED_JUDGES are the ones this rule can't see.
 * It does not see: a second rule inside a function that counts already, a rule reached through a
 * helper (`if (isHard(card))` counts at the helper), a first or best one picked without a sort, a value
 * put into a variable or through Number() first, a set of states ([2, 3].includes(card.state)), a
 * field under a new name, and minified code.
 */
const SCHEDULE_OWNERS =
  /(?:^|\/)(?:vendor\/srs-core|vendor\/ts-fsrs|modules\/srs-days)\.mjs$|\/kyoto\.mjs$/u;
const CARD_FIELDS = new Set([
  'stability',
  'lapses',
  'reps',
  'scheduled_days',
  'elapsed_days',
  'due',
  'retrievability',
  'difficulty',
]);
const LEARNER_LOGS = new Set(['revlog', 'obslog']);
const LEARNER_RECORD = new Set(['srs', 'lessonsDone', 'readDone', 'readerPos', ...LEARNER_LOGS]);
// When a listed function is renamed or moves, write its new name here in place of the old one. The old
// name still counts in the version the change started from, because that version's own list has it.
// A wrapper left under the old name counts as well, next to the new one: let its callers call the new
// function and take the wrapper out in the same change. Must it stay for now, leave its name here and
// the new one off: the wrapper then stands for the place, as long as the rule doesn't see the new one.
export const LISTED_JUDGES = [
  'assessment-learning.mjs assessmentLearningSummary',
  'corridor.js buildYomiPool',
  'drift-layer.js rePri',
  'modules/learner.mjs meReadUnaided',
  'modules/reading-invitation.mjs chooseInvitation',
  'modules/study-host.mjs focusPool',
];

/*
 * Wall 3. LISTED_WORD_SURFACES were read by hand. Beside them a named function counts when it builds
 * elements, shows a reading and a meaning, and calls what it makes a pop, slip, mini, sheet, card or
 * panel. The quick look itself (showMini) doesn't count. It does not see a second surface inside a
 * function that counts already, one put together by several functions, one that names its parts
 * otherwise, or the street sky (minified: no names).
 */
const QUICK_LOOK = 'corridor.js showMini';
export const LISTED_WORD_SURFACES = [
  'corridor.js renderWordNode',
  'corridor.js renderKeptWordNode',
  'corridor.js openSealStrip',
  'corridor.js wwPlate',
  'corridor.js renderReview',
  'modules/word-sheet.mjs renderCanonicalWordSheet',
  'modules/library.mjs renderReaderChoice',
  'modules/drift.mjs renderTodayWord',
  'drift-layer.js openCard',
  'decks/player/mount.js drawPop',
  'decks/player/mount.js answerBlock',
  'decks/context-dense/mount.js paintCard',
  'decks/personal/mount.mjs answer',
  'poster/poster-app.mjs buildWordFocusDom',
  'living-world/lw-modal.mjs renderScene',
  'sky/star6/sky-web.js showWordCard',
  'sky/star7/word-inlay.mjs makeWordInlay',
  'vendor/shared-study-engine/client/app/app.mjs openWord',
  'vendor/shared-study-engine/client/player/vocabulary.mjs renderVocabularyEntry',
];
const READING = /^(?:reading|r|kana|yomi)$/u;
const MEANING = /^(?:gloss|glosses|m|meaning|meanings|senses|mEn|gl)$/u;
const READING_PART = /(?:^|[\s"'._#-])(?:reading|yomi|kana|rd|ruby)(?=$|[\s"'._:>-])/u;
const MEANING_PART = /(?:^|[\s"'._#-])(?:gloss|meaning|mean|sense)(?=$|[\s"'._:>-])/u;
const PANEL_PART =
  /(?:^|[\s"'._#-])(?:pop|popover|popup|slip|mini|sheet|card|panel)(?=$|[\s"'._:>-])/u;
const BUILDS = new Set(['createElement', 'append', 'innerHTML', 'replaceChildren']);

/*
 * Walls 5 and 6. The app's best brush and its voices are parts anybody can call, and still a new page drew its kanji
 * with a plain line (30 December 2026). A named function counts for wall 5 when it lets a line draw itself (a path's
 * length or its dashes) in a file that speaks of kanji, and for wall 6 when it opens a player, a sound context or
 * the device's voice. The owners of these jobs, named below, don't count, so that they can be made better freely.
 * The walls don't see a second drawing inside a function that counts already, one on a canvas, one made by the
 * stylesheet alone, or a still kanji set as an outline.
 */
const DRAWS_ITSELF =
  /^(?:pathLength|getTotalLength|strokeDasharray|strokeDashoffset|stroke-dasharray|stroke-dashoffset)$/u;
const DRAWS_IN_TEXT = /pathLength=|stroke-dash(?:array|offset)/u;
const SOUNDS = /^(?:Audio|AudioContext|webkitAudioContext|SpeechSynthesisUtterance)$/u;
const SOUND_ELEMENT = /<audio\b/iu;
const OF_KANJI = /kanji|漢字|筆順|書き順/iu;
const STROKES = 'modules/stroke-player.mjs';
const VOICES = 'modules/voice-layer.mjs';
// By name and not from the list, or a new line there would open a hole here.
const own = (names) => new Set(names.split(' ').map((file) => APP + file));
const OWN_STROKES = own(`${STROKES} corridor-ink.js`);
const OWN_SOUND = own(
  `${VOICES} modules/voice-seam.mjs modules/voice-client.mjs modules/voice.mjs modules/live-voice-bridge.mjs guided-moments.mjs living-world/lw-foley.mjs speak.js speak-core.mjs`,
);

/** The signs that weigh, each with the one that says the same with the sides changed. */
const WEIGHS = new Map([
  [K.LessThanToken, K.GreaterThanToken],
  [K.GreaterThanToken, K.LessThanToken],
  [K.LessThanEqualsToken, K.GreaterThanEqualsToken],
  [K.GreaterThanEqualsToken, K.LessThanEqualsToken],
]);
const SAME = new Set([
  K.EqualsEqualsEqualsToken,
  K.ExclamationEqualsEqualsToken,
  K.EqualsEqualsToken,
  K.ExclamationEqualsToken,
]);

const plain = (node) => {
  let at = node;
  while (
    ts.isParenthesizedExpression(at) ||
    (ts.isBinaryExpression(at) &&
      [K.BarBarToken, K.QuestionQuestionToken].includes(at.operatorToken.kind))
  )
    at = at.expression ?? at.left;
  return at;
};
const nameOf = (node) => {
  const at = plain(node);
  return ts.isPropertyAccessExpression(at) ? at.name.text : ts.isIdentifier(at) ? at.text : '';
};
const isZero = (node) => ts.isNumericLiteral(plain(node)) && plain(node).text === '0';
const isFixed = (node) => {
  const at = plain(node);
  return ts.isNumericLiteral(at) || (ts.isIdentifier(at) && /^[A-Z][A-Z0-9_]+$/u.test(at.text));
};

/** A check that a state is one at all: from 0 (new) to 3 (relearning). */
const isAnyState = (sign, other) =>
  [K.GreaterThanEqualsToken, K.LessThanToken].includes(sign)
    ? isZero(other)
    : [K.LessThanEqualsToken, K.GreaterThanToken].includes(sign) && plain(other).text === '3';
/** The ending of a word after a number: `n === 1 ? '' : 's'`. */
const isPlural = ({ parent: { parent } }) =>
  ts.isConditionalExpression(parent) &&
  [parent.whenTrue, parent.whenFalse].every(
    (one) => ts.isStringLiteralLike(one) && /^(?:e?s)?$/u.test(one.text),
  );
/** Notes what comparing one side with the other says about a function. */
function compared(fact, sign, side, other) {
  if (!SAME.has(sign) && !WEIGHS.has(sign)) return;
  const name = nameOf(side);
  if (name === 'state' && isFixed(other) && !isAnyState(sign, other)) fact.weighsState = true;
  if (!isZero(other) && (WEIGHS.has(sign) || (isFixed(other) && !isPlural(side))))
    fact.weighs.add(name);
  const cell = plain(side);
  if (
    isFixed(other) &&
    ts.isElementAccessExpression(cell) &&
    /^[23]$/u.test(cell.argumentExpression.getText())
  )
    fact.weighsRow = true;
}

const seen = new WeakMap();
/** What the walls 1, 3, 5 and 6 need to know of every named function in a file. */
function factsOf(tree) {
  if (seen.has(tree)) return seen.get(tree);
  const facts = new Map();
  const top = { name: '(outside any function)', node: tree, top: true };
  walkFunctions(tree, (node, owner = top) => {
    if (!facts.has(owner.node))
      facts.set(owner.node, {
        name: owner.name,
        top: owner.top,
        line: lineOf(owner.node),
        fields: new Set(),
        weighs: new Set(),
      });
    const fact = facts.get(owner.node);
    if (ts.isIdentifier(node) || ts.isStringLiteralLike(node)) {
      if (DRAWS_ITSELF.test(node.text)) fact.draws = true;
      if (ts.isIdentifier(node) && SOUNDS.test(node.text)) fact.sounds = true;
    }
    if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) {
      if (DRAWS_IN_TEXT.test(node.text)) fact.draws = true;
      if (SOUND_ELEMENT.test(node.text)) fact.sounds = true;
      if (
        node.text === 'audio' &&
        ts.isCallExpression(node.parent) &&
        node.parent.arguments[0] === node
      )
        fact.sounds = true;
    }
    if (ts.isPropertyAccessExpression(node)) {
      const field = node.name.text;
      fact.fields.add(field);
      if (READING.test(field)) fact.reading = true;
      if (MEANING.test(field)) fact.meaning = true;
      if (BUILDS.has(field)) fact.builds = true;
      if (
        /^(?:sort|toSorted)$/u.test(field) &&
        ts.isCallExpression(node.parent) &&
        node.parent.arguments.length
      )
        fact.sorts = true;
    } else if (ts.isBindingElement(node))
      fact.fields.add((node.propertyName ?? node.name).getText());
    else if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) {
      if (READING_PART.test(node.text)) fact.reading = true;
      if (MEANING_PART.test(node.text)) fact.meaning = true;
      if (PANEL_PART.test(node.text)) fact.panel = true;
    } else if (ts.isBinaryExpression(node)) {
      const sign = node.operatorToken.kind;
      compared(fact, sign, node.left, node.right);
      compared(fact, WEIGHS.get(sign) ?? sign, node.right, node.left);
    } else if (ts.isCaseClause(node))
      compared(fact, K.EqualsEqualsEqualsToken, node.parent.parent.expression, node.expression);
  });
  const done = [...facts.values()];
  seen.set(tree, done);
  return done;
}

const reads = (fact, names) => [...fact.fields].some((field) => names.has(field));
const judges = (fact) =>
  fact.weighsState ||
  [...fact.weighs].some((field) => CARD_FIELDS.has(field) && fact.fields.has(field)) ||
  (fact.weighsRow && reads(fact, LEARNER_LOGS)) ||
  (fact.sorts && (reads(fact, LEARNER_RECORD) || reads(fact, CARD_FIELDS)));
const showsWord = (fact) => !fact.top && fact.builds && fact.reading && fact.meaning && fact.panel;

/** The names on a list as another version of this script has it; none if it has no such list. */
export function listIn(script, list) {
  const names = [];
  const visit = (node) => {
    if (
      ts.isVariableDeclaration(node) &&
      node.name.getText() === list &&
      ts.isArrayLiteralExpression(node.initializer)
    )
      names.push(...node.initializer.elements.map((one) => one.text));
    ts.forEachChild(node, visit);
  };
  visit(treeOf('list.mjs', script));
  return names;
}

function functionsWhere(files, listed, rule, skip = () => false) {
  const found = [];
  const names = new Set(listed);
  for (const [path, text] of files) {
    if (!path.startsWith(APP) || path.endsWith('.css') || skip(path)) continue;
    const file = path.slice(APP.length);
    for (const fact of factsOf(treeOf(path, text))) {
      const what = `${file} ${fact.name}`;
      if (names.has(what) || rule(fact, what)) found.push({ what, where: `${file}:${fact.line}` });
    }
  }
  return found;
}

/** A player that stands in the markup of a page itself; what its scripts do is counted with the functions. */
const playersIn = (files) =>
  [...files]
    .filter(([path]) => path.startsWith(APP) && path.endsWith('.html'))
    .flatMap(([path, html]) => {
      const blank = (text) => text.replace(/[^\n]/gu, ' ');
      const markup = html.replace(/<script\b[\s\S]*?<\/script>|<!--[\s\S]*?-->/giu, blank);
      const file = path.slice(APP.length);
      return [...markup.matchAll(/<audio\b/giu)].map(({ index }) => ({
        what: `${file} <audio>`,
        where: `${file}:${markup.slice(0, index).split('\n').length}`,
      }));
    });

/*
 * Wall 4. A literal colour in the value of a declaration: hex, rgb(), hsl(), hwb(), lab(), lch(),
 * oklab(), oklch(), color(), also as the fallback inside var(). The one place where the colours of the looks are
 * defined, the --names of the root itself in corridor.css, doesn't count; a --name with a colour of its own
 * anywhere else does. Named colours (white) and colours in scripts are not seen.
 */
const COLOUR =
  /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|(?<![\w-])(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch|color)\((?!\s*from\b)/giu;
const LOOKS = `${APP}corridor.css`;
/** Whether every selector of a rule is the root itself: nothing under it, beside it or before it. */
const onRoot = (selector) => {
  let flat = selector;
  for (let was = ''; was !== flat;) {
    was = flat;
    flat = flat.replace(/\([^()]*\)|\[[^[\]]*\]/gu, '');
  }
  return flat.split(',').every((one) => /^\s*(?::root|html)(?::?[\w.#-])*\s*$/u.test(one));
};

export function coloursIn(path, css) {
  const text = css.replace(/\/\*[\s\S]*?\*\/|url\([^)]*\)|"[^"\n]*"|'[^'\n]*'/gu, (gone) =>
    gone.replace(/[^\n]/gu, ' '),
  );
  const found = [];
  const open = [];
  let line = 1;
  for (const [all, body, end] of text.matchAll(/([^{};]*)([{};]|$)/gu)) {
    if (end === '{') open.push(body.trim());
    else {
      const [name] = body.split(':', 1);
      const isLook = path === LOOKS && name.trim().startsWith('--') && onRoot(open.at(-1) ?? '');
      if (!isLook)
        for (const colour of body.slice(name.length).matchAll(COLOUR)) {
          const at = line + body.slice(0, name.length + colour.index).split('\n').length - 1;
          found.push({
            what: `${path} ${open.at(-1) ?? ''} ${name.trim()}`.replace(/\s+/gu, ' '),
            where: `${path}:${at}`,
          });
        }
      if (end === '}') open.pop();
    }
    line += all.split('\n').length - 1;
  }
  return found;
}

export const WALLS = [
  {
    name: 'judges',
    counts: 'places that judge the learner or choose for them by rules of their own',
    help: "Ask the app's one schedule (modules/srs-days.mjs) or a place that already decides this.",
    find: (files, start) =>
      functionsWhere(files, [...LISTED_JUDGES, ...listIn(start, 'LISTED_JUDGES')], judges, (path) =>
        SCHEDULE_OWNERS.test(path),
      ),
  },
  {
    name: 'copy',
    counts: "places that keep learner work and are missing from the learner's own copy",
    help: "Keep it in the learner's record, which the copy holds, or put it in the copy in this change.",
    find: (files) => missingFromCopy(files),
  },
  {
    name: 'word',
    counts: 'pages and panels for one word beside the quick look',
    help: 'Open the quick look (openSlip) or the word page instead.',
    find: (files, start) =>
      functionsWhere(
        files,
        [...LISTED_WORD_SURFACES, ...listIn(start, 'LISTED_WORD_SURFACES')],
        (fact, what) => what !== QUICK_LOOK && showsWord(fact),
      ),
  },
  {
    name: 'colours',
    counts: 'colours written by hand in the stylesheets',
    help: 'Use a colour of the look: var(--name), from corridor.css.',
    find: (files) =>
      [...files]
        .filter(([path]) => path.endsWith('.css'))
        .flatMap(([path, css]) => coloursIn(path, css)),
  },
  {
    name: 'strokes',
    counts: "places that write a kanji's strokes by themselves",
    help: `Call the brush the app has: ${partOf(STROKES).call}, ${STROKES}. ${partOf(STROKES).not}.`,
    find: (files) =>
      functionsWhere(
        files,
        [],
        (fact) => !!fact.draws,
        (path) => OWN_STROKES.has(path) || !OF_KANJI.test(files.get(path)),
      ),
  },
  {
    name: 'sound',
    counts: 'places that make sound by themselves',
    help: `Ask the voice the app has: ${partOf(VOICES).call}, ${VOICES}. ${partOf(VOICES).not}.`,
    find: (files) => [
      ...functionsWhere(
        files,
        [],
        (fact) => !!fact.sounds,
        (path) => OWN_SOUND.has(path),
      ),
      ...playersIn(files),
    ],
  },
  {
    name: 'parts',
    counts:
      'files of the app beside the list of its parts, or opening a job there without a reason',
    help: 'Somebody may have built this already: look in scripts/ci/app-parts.mjs and call the owner of the job. A file that helps the owner goes on its line; a job that is really new gets a line with its reason.',
    find: (files) => {
      const app = new Map(
        [...files]
          .filter(([path]) => path.startsWith(APP) && !/\/(?:vendor|data)\//u.test(path))
          .map(([path, text]) => [path.slice(APP.length), text]),
      );
      return [...app.keys()]
        .filter((file) => !belongs(file, app))
        .map((file) => ({ what: `${file} `, where: file }));
    },
  },
];

/** Every place of every wall in one version; `start` is this script as it was where the change started. */
export const measure = (files, start = '') =>
  Object.fromEntries(WALLS.map((wall) => [wall.name, wall.find(files, start)]));

/** What is in the second list more often than in the first. */
function added(before, after) {
  const left = new Map();
  for (const { what } of before) left.set(what, (left.get(what) ?? 0) + 1);
  return after.filter(({ what }) => {
    const n = left.get(what) ?? 0;
    left.set(what, n - 1);
    return n <= 0;
  });
}

export function compare(before, after) {
  return WALLS.map(({ name, counts, help }) => ({
    name,
    counts,
    help,
    from: before[name].length,
    to: after[name].length,
    holds: after[name].length <= before[name].length,
    added: added(before[name], after[name]),
  }));
}

export function say({ counts, help, from, to, holds, added: news }) {
  if (holds)
    return `${from === to ? `Still ${to}` : `${from}, now ${to}`} ${counts}. The wall holds.`;
  const shown = news
    .slice(0, 12)
    .map(({ what, where }) => `  ${where}  ${what.replace(/^\S+\.(?:mjs|js|html|css) /u, '')}`);
  if (news.length > shown.length) shown.push(`  and ${news.length - shown.length} more`);
  return [
    `There were ${from} ${counts}, and this change makes it ${to}. New:`,
    ...shown,
    help,
  ].join('\n');
}

export function check(target = 'origin/next') {
  const base = mergeBase(target);
  const start = fileAt(base, 'scripts/ci/four-walls.mjs');
  return compare(measure(filesAt(base), start), measure(filesHere(), start));
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  for (const wall of check(process.argv[2])) {
    if (wall.holds) console.log(say(wall));
    else {
      console.log(
        `::error title=A wall did not hold::${say(wall).replaceAll('%', '%25').replaceAll('\n', '%0A')}`,
      );
      process.exitCode = 1;
    }
  }
