// Four walls: what a change may only leave as it was or make fewer. The version the change started
// from (the merge base with the target branch) and the change itself are measured by this same script,
// so no number is stored.
//   1 places that judge the learner, or choose for them, by rules of their own
//   2 places that keep learner work and are missing from the learner's own copy
//   3 pages and panels for one word beside the quick look
//   4 colours written by hand in the stylesheets
//
//   node scripts/ci/four-walls.mjs [target branch, origin/next by default]
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import {
  APP,
  filesAt,
  filesHere,
  lineOf,
  mergeBase,
  treeOf,
  walkFunctions,
} from './app-source.mjs';
import { missingFromCopy } from './learner-places.mjs';

const K = ts.SyntaxKind;

/*
 * Wall 1. A place counts when one named function
 *  - weighs a card: compares its state with a number, or its stability, lapses, reps, interval, due
 *    time or recall chance with anything but zero; or
 *  - weighs an answer: compares the grade in a row of the review or observation log; or
 *  - puts things in order (sort) and reads the schedule, a log, or what was read, done or marked.
 * The three files that own the schedule do not count. LISTED_JUDGES are the ones this rule can't see.
 * It does not see: a second rule inside a function that counts already, a rule reached through a
 * helper (`if (isHard(card))` counts at the helper), a first or best one picked without a sort, a value
 * put into a variable or through Number() first, a field under a new name, and minified code.
 */
const SCHEDULE_OWNERS =
  /(?:^|\/)(?:vendor\/srs-core|vendor\/ts-fsrs|modules\/srs-days)\.mjs$|\/kyoto\.mjs$|\.html$/u;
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
// A listed function that moves keeps its old name: 'modules/new.mjs pool, before corridor.js buildYomiPool'.
export const namesOf = (listed) => listed.split(', before ');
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

const WEIGHS = new Set([
  K.LessThanToken,
  K.GreaterThanToken,
  K.LessThanEqualsToken,
  K.GreaterThanEqualsToken,
]);
const SAME = new Set([K.EqualsEqualsEqualsToken, K.ExclamationEqualsEqualsToken]);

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

const seen = new WeakMap();
/** What the walls 1 and 3 need to know of every named function in a file. */
function factsOf(tree) {
  if (seen.has(tree)) return seen.get(tree);
  const facts = new Map();
  walkFunctions(tree, (node, owner) => {
    if (!owner) return;
    if (!facts.has(owner.node))
      facts.set(owner.node, {
        name: owner.name,
        line: lineOf(owner.node),
        fields: new Set(),
        weighs: new Set(),
      });
    const fact = facts.get(owner.node);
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
      const left = nameOf(node.left);
      const right = nameOf(node.right);
      if (SAME.has(sign) && left === 'state' && isFixed(node.right)) fact.weighsState = true;
      if (WEIGHS.has(sign) && !isZero(node.right)) fact.weighs.add(left).add(right);
      if ((SAME.has(sign) || WEIGHS.has(sign)) && isFixed(node.right)) {
        const cell = plain(node.left);
        if (ts.isElementAccessExpression(cell) && /^[23]$/u.test(cell.argumentExpression.getText()))
          fact.weighsRow = true;
      }
    }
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
const showsWord = (fact) => fact.builds && fact.reading && fact.meaning && fact.panel;

function functionsWhere(files, listed, rule, skip = () => false) {
  const found = [];
  const names = new Set(listed.flatMap(namesOf));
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

/*
 * Wall 4. A literal colour in the value of a declaration: hex, rgb(), hsl(), hwb(), lab(), lch(),
 * oklab(), oklch(), color(), also as the fallback inside var(). The one place where the colours of the looks are
 * defined, the --names on the root in corridor.css, doesn't count; a --name with a colour of its own
 * anywhere else does. Named colours (white) and colours in scripts are not seen.
 */
const COLOUR =
  /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|(?<![\w-])(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch|color)\((?!\s*from\b)/giu;
const LOOKS = `${APP}corridor.css`;
const ON_ROOT = /^(?::root|html)(?![\w\s-]*[\s>+~])/u;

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
      const isLook =
        path === LOOKS && name.trim().startsWith('--') && ON_ROOT.test(open.at(-1) ?? '');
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
    find: (files) =>
      functionsWhere(files, LISTED_JUDGES, judges, (path) => SCHEDULE_OWNERS.test(path)),
  },
  {
    name: 'copy',
    counts: "places that keep learner work and are missing from the learner's own copy",
    help: "Keep it in the learner's record, which the copy holds, or put it in the copy in this change.",
    find: missingFromCopy,
  },
  {
    name: 'word',
    counts: 'pages and panels for one word beside the quick look',
    help: 'Open the quick look (openSlip) or the word page instead.',
    find: (files) =>
      functionsWhere(
        files,
        LISTED_WORD_SURFACES,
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
];

/** Every place of every wall in one version. */
export const measure = (files) =>
  Object.fromEntries(WALLS.map((wall) => [wall.name, wall.find(files)]));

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

export const check = (target = 'origin/next') =>
  compare(measure(filesAt(mergeBase(target))), measure(filesHere()));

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
