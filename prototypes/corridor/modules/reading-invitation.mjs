// One supported origin. A missing event says nothing about prior reading.
// Read-only. Consent, permission, text and records all come from the caller and stay in this call.
import { articleOccurrences, resolveOccurrence } from './second-encounter.mjs';
import { copyOriginal, hasSameMetadata, isAdmitted, listedUnder } from './encounter-library.mjs';
import { captureLines, projectEncounterEvidence } from './encounter-evidence.mjs';
import { partnerHints, readingStarts } from './encounter-pairs.mjs';
import { readingLeaves } from './reading-leaves.mjs';
import { automaticExampleLine } from './word-examples.mjs';

// Strongest reason to meet a word again first.
const KINDS = Object.freeze(['confused', 'kept', 'seen']);
const CAPTURE_KINDS = new Map([
  ['lookup', 'seen'],
  ['known', 'seen'],
  ['unsure', 'confused'],
  ['unknown', 'confused'],
]);
const MAX_SOURCES = 3;
const MAX_ANCHORS = 12;
const MAX_ARTICLES = 8;

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isPresent = (value) => value !== undefined && value !== null && value !== '';

// A throwing callback or getter is the same as no answer.
function attempt(read) {
  try {
    return read();
  } catch {
    return null;
  }
}

const isPrivate = (entry) =>
  Boolean(entry.private || entry.personal || entry.userGenerated || entry.imported || entry.personalHost || entry.libraryCandidate) ||
  entry.by === 'sensei' ||
  isPresent(entry.sourceContext) ||
  isPresent(entry.sourceContextRef);
const isPublic = (entry) => !isPrivate(entry) && isAdmitted(entry);
const isWithdrawn = (row) =>
  Boolean(row.removed || row.suppressed || row.undone) || isPresent(row.undoneAt);

// Loaded text must be the well-formed public original that its current catalog row describes.
const matchesRow = (article, row) =>
  isPublic(article) &&
  hasSameMetadata(row, article) &&
  isText(article.title) &&
  article.title === row.title &&
  copyOriginal(article) !== null;

// Every row claims its id, even a private one, so a duplicate never makes another look unique.
function uniqueRows(rows) {
  const claims = new Map();
  for (const row of rows) {
    const id = attempt(() => row.id);
    if (isText(id)) claims.set(id, claims.has(id) ? null : row);
  }
  return [...claims.values()].filter((row) => row !== null);
}

// Ties keep their order, and the evidence adapter already lists equal events by index.
function byStrength(a, b) {
  if (a.kind !== b.kind) return KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind);
  if (a.at !== b.at) return b.at - a.at;
  if (a.passage === b.passage) return 0;
  return a.passage < b.passage ? -1 : 1;
}

// The word and sentence are read only by `matches`, once the text itself has been opened.
const captureHint = (row) => ({
  kind: CAPTURE_KINDS.get(row.kind),
  at: row.ts,
  passage: row.contextTaskKey,
  matches: (anchor, article) =>
    anchor.surface === row.surface && anchor.word === row.lemma &&
    captureLines(article, anchor).includes(row.contextSentence),
});
const takenHint = (row) => ({
  kind: 'kept',
  at: row.ts,
  passage: row.ctx.p,
  matches: ({ index, word }) => index === row.ctx.i && word === row.id,
});

// Where a source might be, as [passage, hints] with the strongest first. This proves nothing.
function shortlist(captures, taken, rows) {
  const hintsFrom = (records, toHint) =>
    uniqueRows(records).map((row) =>
      attempt(() => (isPrivate(row) || isWithdrawn(row) ? null : toHint(row))),
    );
  const words = taken.filter((row) => attempt(() => row.t) === 'word');
  const hints = [...hintsFrom(captures, captureHint), ...hintsFrom(words, takenHint)]
    .filter(
      (hint) =>
        hint !== null &&
        hint.kind !== undefined &&
        Number.isFinite(hint.at) &&
        hint.at >= 0 &&
        rows.has(hint.passage),
    )
    .sort(byStrength);

  const byText = new Map();
  for (const hint of hints) {
    if (byText.has(hint.passage)) byText.get(hint.passage).push(hint);
    else if (byText.size < MAX_SOURCES) byText.set(hint.passage, [hint]);
  }
  return [...byText];
}

function plausibleAnchors(article, hints) {
  const occurrences = articleOccurrences(article);
  const anchors = new Map();
  for (const { matches } of hints) {
    if (anchors.size === MAX_ANCHORS) break;
    const anchor = attempt(() => occurrences.find(item => matches(item, article)));
    if (anchor) anchors.set(anchor.index, anchor);
  }
  return [...anchors.values()];
}

async function chooseInvitation(options) {
  const { current, signal } = options;
  const live = () =>
    attempt(
      () =>
        (signal === undefined || signal === null || signal.aborted === false) &&
        current() === true,
    ) === true;
  if (!live()) return null;

  const { allowed, catalog } = options;
  if (!Array.isArray(catalog)) return null;
  const rows = new Map(uniqueRows(catalog).map((row) => [row.id, row]));
  // Asked again at every step. The permission callback may itself end the view.
  const eligible = (id) =>
    rows.has(id) &&
    attempt(() => isPublic(rows.get(id))) === true &&
    live() &&
    attempt(() => allowed(id)) === true &&
    live();
  for (const id of rows.keys()) {
    if (!eligible(id)) rows.delete(id);
  }
  // Without both a source and somewhere else to go, the records are never read.
  if (rows.size < 2 || !live()) return null;

  const captures = options.getCaptures();
  if (!Array.isArray(captures) || !live()) return null;
  const taken = options.getTaken();
  if (!Array.isArray(taken) || !live()) return null;
  const { getArticle, loadIndex, level, savedAnswerFor } = options;
  // A resolver may end the view. Check before every call, including a second row in one projection.
  const guardedSavedAnswerFor =
    typeof savedAnswerFor === 'function'
      ? (...args) => (live() ? savedAnswerFor(...args) : null)
      : savedAnswerFor;

  // One opening per text, failures included, shared by sources and destinations.
  const openings = new Map();
  const articles = new Map();
  const currentArticle = (id) => {
    const article = articles.get(id);
    return eligible(id) && attempt(() => matchesRow(article, rows.get(id))) === true
      ? article
      : null;
  };
  const loadArticle = async (id) => {
    if (!eligible(id)) return null;
    if (!openings.has(id)) {
      if (openings.size === MAX_ARTICLES) return null;
      const row = rows.get(id);
      openings.set(
        id,
        Array.isArray(row.tokens)
          ? row
          : (async () => getArticle(id, { signal }))().catch(() => null),
      );
    }
    articles.set(id, await openings.get(id));
    return currentArticle(id);
  };
  let index;
  const loadIndexOnce = () => {
    if (!live()) return null;
    index ??= (async () => loadIndex({ signal }))();
    return index;
  };

  // Raw articles are passed on: their tokens carry sequence claims that the adapter checks.
  const project = (view) =>
    projectEncounterEvidence({
      origin: view.origin,
      candidates: view.candidates,
      articles: view.articles,
      eligible,
      personalHost: false,
      freshInvitation: true,
      captures,
      taken,
      savedAnswerFor: guardedSavedAnswerFor,
    });

  // The same proven origin event must survive a later projection with the same records.
  const evidenceFor = (passage, anchor, kind, at) => (view) => {
    if (!live()) return [];
    const events = project(view);
    if (!live()) return [];
    const strongest = events
      .filter(
        (event) => event.anchor.passage === passage && event.anchor.index === anchor.index,
      )
      .sort(byStrength)[0];
    if (
      strongest === undefined ||
      strongest.kind !== kind ||
      strongest.at !== at ||
      strongest.anchor.passage !== passage ||
      strongest.anchor.index !== anchor.index
    ) {
      return [];
    }
    return events;
  };

  const proven = [];
  for (const [passage, hints] of shortlist(captures, taken, rows)) {
    const article = await loadArticle(passage);
    if (!live()) return null;
    if (article === null) continue;
    const [origin, ...candidates] = plausibleAnchors(article, hints);
    if (origin === undefined) continue;
    for (const { kind, at, anchor } of project({ origin, candidates, articles: [article] })) {
      proven.push({ kind, at, passage, anchor });
    }
    if (!live()) return null;
  }
  proven.sort(byStrength);

  const stands = (anchor, title) => {
    const article = currentArticle(anchor.passage);
    return (
      article !== null &&
      article.title === title &&
      resolveOccurrence(article, anchor) === anchor.index
    );
  };
  // A disclosure is a presentation preference for this visit to the app.
  // It cannot make a candidate eligible, supply evidence, or change its owner.
  const age = options.disclosedAt || (() => -1);
  function offer(anchor, leaves, reason) {
    const { passage, index, word, reading } = anchor;
    const source = { passage, index, word, reading };
    const unseen = leaves.filter(leaf => age(leaf.target.quote) < 0);
    if (!live()) return null;
    if (unseen.length) return { source, leaves: unseen, ...reason };
    // Keep the strongest real reason when the corpus has only a repeat.
    // Give it an honest re-read heading and never loop through the same pages.
    const oldest = leaves.reduce((a,b) => age(a.target.quote) <= age(b.target.quote) ? a : b);
    return live() ? { source, leaves: [oldest], ...reason, reread: true } : null;
  }
  const tried = new Set();
  for (const { kind, at, passage, anchor } of proven) {
    // Only the strongest event of an occurrence speaks for it.
    const key = JSON.stringify([passage, anchor.index]);
    if (tried.has(key) || !automaticExampleLine(anchor.quote, '', anchor.quote.slice(anchor.offset + anchor.surface.length))) continue;
    tried.add(key);

    // A fresh intent already keeps to other texts and other sentences.
    const found = await readingLeaves({
      origin: anchor,
      mode: 'explore',
      intent: 'fresh',
      unmarked: true, freshTarget: options.freshTarget,
      eligible,
      loadArticle,
      loadIndex: loadIndexOnce,
      level,
      signal,
      getEvidence: evidenceFor(passage, anchor, kind, at),
    });
    if (!live()) return null;
    const leaves = found.filter(
      (leaf) =>
        leaf.evidence.origin === kind &&
        leaf.evidence.target === null &&
        leaf.origin.index === anchor.index &&
        stands(leaf.origin, leaf.sourceTitle) &&
        stands(leaf.target, leaf.targetTitle),
    );
    if (!live()) return null;
    if (leaves.length === 0) continue;
    return offer(anchor, leaves, { kind, at });
  }
  if (options.includeOpening !== true || !live()) return null;

  // With no proven word route, a published reading can still be worthwhile.
  // Prefer an authored origin in a book the learner finished, then (M10) one
  // that can lead nearest the chosen level, since the line shown first comes
  // from another story, then one at the chosen level. Finishing a book says
  // nothing about knowing this word.
  const levels = ['N5','N4','N3','N2','N1'];
  const goal = levels.indexOf(level);
  // How far another story lies from the level, as the library ranks them: the closest not harder, then one step
  // harder; two steps harder, or outside the public catalogue, it is out of reach.
  const far = levels.length + 1;
  const storyFit = (passage) => {
    const row = rows.get(passage);
    const band = row && attempt(() => isPublic(row)) === true ? levels.indexOf(row.authorLevel) : -1;
    const gap = band - goal;
    return band < 0 || gap > 1 ? far : gap === 1 ? levels.length : -gap;
  };
  // Where a start can lead: its pair's other story and the stories the index lists under its word. A hint only.
  const routes = goal < 0 ? null : await Promise.resolve(loadIndexOnce()).catch(() => null);
  if (!live()) return null;
  const reach = (hint) => Math.min(far, ...[
    ...partnerHints(hint, 'explore').map(({ passage }) => passage),
    ...listedUnder(routes, hint.word),
  ].filter((passage) => passage !== hint.passage).map(storyFit));
  const seeds = [];
  for (const hint of readingStarts()) {
    if (!eligible(hint.passage) || !live()) continue;
    const finish = options.finishedAt?.(hint.passage);
    if (!live()) return null;
    const at = Number.isFinite(finish) && finish > 0 ? finish : 0;
    const band = levels.indexOf(hint.level);
    if (band < 0 || (goal >= 0 ? band > goal + 1 : !at && band > 0)) continue;
    const fit = goal < 0 ? band : (band > goal ? levels.length : goal - band);
    const near = goal < 0 ? 0 : reach(hint);
    seeds.push({ hint, at, near, fit, age: age(hint.quote) });
  }
  seeds.sort((a,b) => b.at - a.at || a.near - b.near || a.fit - b.fit || a.age - b.age);
  let again = null;
  const opened = new Set();
  for (const { hint } of seeds) {
    if (!live()) return null;
    if (!opened.has(hint.passage) && opened.size >= MAX_SOURCES) continue;
    opened.add(hint.passage);
    const article = await loadArticle(hint.passage);
    if (!article || !live()) continue;
    const index = resolveOccurrence(article, hint);
    if (index === null || !automaticExampleLine(hint.quote, '', hint.quote.slice(hint.offset + hint.surface.length))) continue;
    const anchor = { ...hint, index };
    const found = await readingLeaves({
      origin: anchor, mode: 'explore', intent: 'fresh', unmarked: true,
      freshTarget: options.freshTarget, eligible, loadArticle, loadIndex: loadIndexOnce,
      level, signal, getEvidence: project,
    });
    if (!live()) return null;
    const leaves = found.filter(leaf => leaf.evidence.target === null &&
      stands(leaf.origin, leaf.sourceTitle) && stands(leaf.target, leaf.targetTitle));
    if (!leaves.length || !live()) continue;
    const next = offer(anchor, leaves, { kind: 'reading' });
    if (!next?.reread) return next;
    again ??= next;
  }
  return live() && again && again.leaves.every(leaf =>
    stands(leaf.origin, leaf.sourceTitle) && stands(leaf.target, leaf.targetTitle) &&
      (!options.freshTarget || options.freshTarget(leaf.target.passage))) && live() ? again : null;
}

/** A proven source with no matching target event, or null if unavailable.
 * includeOpening explicitly permits a general reading, without a learner claim. */
export async function readingInvitation(options) {
  try {
    // Consent is decided first: during a test or on a personal host nothing else is looked at.
    if (options?.mode !== 'explore' || options.personalHost !== false) return null;
    return await chooseInvitation(options);
  } catch {
    return null;
  }
}
