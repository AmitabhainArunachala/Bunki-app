// One supported origin. A missing event says nothing about prior reading.
// Read-only. Consent, permission, text and records all come from the caller and stay in this call.
import { articleOccurrences, resolveOccurrence } from './second-encounter.mjs';
import { copyOriginal, hasSameMetadata, isAdmitted, stampOriginal, uniqueOriginal, originalEdition } from './encounter-library.mjs';
import { publicCaptureRoute, compatibleCompanion, projectEncounterEvidence, projectInvitationOrigins } from './encounter-evidence.mjs';
import { partnerHints, readingStarts } from './encounter-pairs.mjs';
import { readingLeaves, unmarkedLines } from './reading-leaves.mjs';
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
const captureHint = (row) => !publicCaptureRoute(row) ? null : ({
  kind: CAPTURE_KINDS.get(row.kind),
  recognized: row.kind === 'known',
  at: row.ts,
  passage: row.contextTaskKey,
  matches: ({ quote, surface, word }) =>
    quote === row.contextSentence && surface === row.surface && word === row.lemma,
});
const takenHint = (row) => ({
  kind: 'kept',
  at: row.ts,
  passage: row.ctx.p,
  matches: ({ index, word }) => index === row.ctx.i && word === row.id,
});

// Where a source might be, as [passage, hints] with the strongest first. This proves nothing.
function shortlist(captures, taken, rows, reserve = false) {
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
  if (reserve && byText.size === MAX_SOURCES) {
    // Only rank the overflow. Prefer a still unopposed difficulty or a
    // Keep over another possibly corrected report. A later Know in that
    // book can be for a different word, so it never disproves anything.
    const latest = new Map();
    for (const h of hints) if (h.recognized && !latest.has(h.passage)) latest.set(h.passage, h.at);
    const overflow = hints.filter(h => h.kind !== 'seen' && !byText.has(h.passage));
    const next = overflow.find(h => h.kind === 'kept' || (latest.get(h.passage) ?? -1) <= h.at) || overflow[0];
    if (next) byText.set(next.passage, hints.filter(h => h.passage === next.passage));
  }
  return [...byText];
}

function plausibleAnchors(article, hints) {
  const occurrences = articleOccurrences(article);
  const anchors = new Map();
  for (const { matches } of hints) {
    if (anchors.size === MAX_ANCHORS) break;
    const anchor = attempt(() => occurrences.find(matches));
    if (anchor) anchors.set(anchor.index, anchor);
  }
  return [...anchors.values()];
}

const GRADES = ['N5','N4','N3','N2','N1'];
const adjacent = (a, b) => GRADES.includes(a) && GRADES.includes(b) &&
  Math.abs(GRADES.indexOf(a) - GRADES.indexOf(b)) === 1;

function recordedSense(row) {
  if (!Array.isArray(row) || ![3, 4].includes(row.length)) return null;
  const [seq, k, source, lead] = row;
  if (typeof seq !== 'string' || !/^[1-9]\d*$/u.test(seq) || !Number.isSafeInteger(Number(seq)) ||
      !Number.isSafeInteger(k) || k < 0 || !['agree', 'review', 'third:a', 'third:b', 'pair:ac'].includes(source) ||
      (row.length === 4 && (!Number.isSafeInteger(lead) || lead < 0))) return null;
  return seq + ':' + k;
}

// Additional exclusions only. This cannot authorize a passage, prove an
// encounter or substitute for readingLeaves and its exact resume witness.
export function adjacentRepeat(leaf, lead, selected, tokenAt, senseAt) {
  return attempt(() => {
    const {origin, target} = leaf;
    if (leaf.key !== null || leaf.relation !== 'repeat' || lead.level !== selected ||
        !adjacent(selected, target.level) || target.passage === lead.passage ||
        origin.surface !== target.surface || origin.word !== target.word ||
        origin.reading !== target.reading || !isText(origin.reading) ||
        [origin, target].some(a => a.count !== 1 || a.quote.split(a.surface).length !== 2)) return false;
    // The two plain fronts must not prompt each other, including on Back.
    const fold = s => s.normalize('NFKC').replace(/\s/gu, '').replace(/[ァ-ヶ]/gu,
      k => String.fromCharCode(k.charCodeAt(0) - 0x60));
    const cues = (a,b) => [b.word, b.surface, b.reading].some(w => fold(a.quote).includes(fold(w)));
    if (cues(lead,target) || cues(target,lead) || cues(origin,lead)) return false;
    const a = tokenAt(origin), b = tokenAt(target);
    if (!compatibleCompanion(a,b)) return false;
    // No pins means only "same form". A pending, one-sided, malformed
    // or competing sense must never be presented as a second encounter.
    const left = senseAt(origin.passage, origin.index), right = senseAt(target.passage, target.index);
    if (left == null && right == null) return true;
    const pin = recordedSense(left);
    return !!pin && pin === recordedSense(right) && [a,b].every(t =>
      [t.seq,t.entrySeq].every(s => s == null || String(s) === left[0]));
  }) === true;
}

// Only two already annotated occurrences can break a tie. A missing pin,
// a name, a pronunciation or a shared reading alone says nothing about sense.
// Preserve all the other readings and the position of each authored contrast.
function favorRecordedSense(leaves, senseAt, live) {
  const first = leaves[0];
  if (leaves.length < 2 || typeof senseAt !== 'function' || first.key !== null ||
      !['repeat', 'inflection'].includes(first.relation)) return;
  const peers = leaves.filter(leaf => leaf.key === null && leaf.relation === first.relation &&
    leaf.target.level === first.target.level);
  if (peers.length < 2) return;
  const pin = (anchor) => attempt(() => {
    if (!live()) return null;
    return recordedSense(senseAt(anchor.passage, anchor.index));
  });
  const origin = pin(first.origin);
  if (!origin) return;
  const same = new Set(peers.filter(leaf => pin(leaf.target) === origin));
  if (!same.size || !live()) return;
  // Stable within both groups, including any earlier companion preference.
  const ordered = [...same, ...peers.filter(leaf => !same.has(leaf))];
  let i = 0;
  for (const [slot, leaf] of leaves.entries()) {
    if (peers.includes(leaf)) leaves[slot] = ordered[i++];
  }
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
    attempt(() => uniqueOriginal(catalog, id) === rows.get(id)) === true &&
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
  const articles = new Map(), editions = new Map();
  const currentArticle = (id) => {
    const article = articles.get(id);
    return eligible(id) && attempt(() => matchesRow(article, rows.get(id))) === true &&
      editions.get(id) === originalEdition(article)
      ? article
      : null;
  };
  const loadArticle = async (id) => {
    if (!eligible(id)) return null;
    if (!openings.has(id)) {
      if (openings.size === MAX_ARTICLES) return null;
      const row = rows.get(id);
      if (Array.isArray(row.tokens)) editions.set(id, originalEdition(row));
      openings.set(
        id,
        Array.isArray(row.tokens)
          ? row
          : (async () => getArticle(id, { signal }))().catch(() => null),
      );
    }
    const article = await openings.get(id);
    if (!live() || !eligible(id)) return null;
    if (!editions.has(id)) editions.set(id, originalEdition(article));
    articles.set(id, article);
    return currentArticle(id);
  };
  let index;
  const loadIndexOnce = () => {
    if (!live()) return null;
    index ??= (async () => loadIndex({ signal }))();
    return index;
  };

  // Raw articles are passed on: their tokens carry sequence claims that the adapter checks.
  const project = (view, origins = false, latest = null) =>
    (origins ? projectInvitationOrigins : projectEncounterEvidence)({
      origin: view.origin,
      candidates: view.candidates,
      articles: view.articles,
      eligible,
      personalHost: false,
      freshInvitation: true,
      captures: latest ? latest.recent : captures,
      taken: latest ? latest.saved : taken,
      savedAnswerFor: guardedSavedAnswerFor,
    });

  // The same proven origin event must survive a later projection with the same records.
  const evidenceFor = (passage, anchor, kind, at, latest = null) => (view) => {
    if (!live()) return [];
    const events = project(view, false, latest);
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
  // A curiosity must never occupy the last opening needed to find
  // fresh reading for a confusion or Keep. Still inspect all sources
  // of the same strength before choosing one of them.
  // A raw "unsure" can be newer than a still useful Keep, but older
  // than a correction. Keep one reserve inside the eight-book limit.
  // No extra text opens until the original and both reports agree.
  const ranked = shortlist(captures, taken, rows, true);
  const sources = ranked.slice(0, MAX_SOURCES);
  const reserve = ranked[MAX_SOURCES];
  const urgent = ([, hints]) => hints.some(h => h.kind !== 'seen');
  const later = sources.filter(group => !urgent(group));
  let retired = false;
  async function collect(groups) {
    for (const [passage, hints] of groups) {
      const article = await loadArticle(passage);
      if (!live()) return false;
      if (article === null) continue;
      const [origin, ...candidates] = plausibleAnchors(article, hints);
      if (origin === undefined) continue;
      const view = { origin, candidates, articles: [article] };
      const confirmed = project(view, true);
      for (const { kind, at, anchor, recognized } of confirmed) {
        proven.push({ kind, at, passage, anchor, recognized });
      }
      // Ask the same projector for the unfiltered chronology. A lookup,
      // a tie, an unproved source or a different occurrence cannot retire
      // a slot. Keep the corrected exposure available as ordinary reading.
      if (live() && !retired && reserve && hints.some(h => h.kind === 'confused') &&
          confirmed.some(e => e.recognized) && confirmed.every(e => e.kind === 'seen')) {
        const prior = projectEncounterEvidence({
          ...view, eligible, personalHost:false, captures,
        });
        retired = prior.some(e => e.kind === 'confused' && confirmed.some(now =>
          now.recognized && now.anchor.index === e.anchor.index && now.at > e.at));
      }
      if (!live()) return false;
    }
    proven.sort(byStrength);
    return live();
  }
  if (!await collect(sources.filter(urgent))) return null;
  if (retired && !await collect([reserve])) return null;

  const stands = (anchor, title) => {
    const article = currentArticle(anchor.passage);
    return (
      article !== null &&
      article.title === title &&
      resolveOccurrence(article, anchor) === anchor.index
    );
  };
  // The helper's original can be outside the library route for the
  // requested word. Validate it against the same index before relying on
  // a weak tie-break. Nothing here opens an additional article.
  async function standingCompanions(events, anchor, reason, unseen) {
    if (!index) return null;
    const published = await index.catch(() => null);
    if (!live() || published?.v !== 1 || !Array.isArray(published.p)) return null;
    const groups = new Map();
    for (const event of events) {
      if (!groups.has(event.passage)) groups.set(event.passage, []);
      groups.get(event.passage).push(event);
    }
    const checked = await Promise.all([...groups].map(async ([id, group]) => {
      try {
        if (!live()) return null;
        const article = currentArticle(id);
        const pins = published.p.filter(row => Array.isArray(row) && row[0] === id);
        if (!article || pins.length !== 1 || !live()) return null;
        const snapshot = copyOriginal(article);
        if (!snapshot || await stampOriginal(snapshot) !== pins[0][1]) return null;
        return { id, group, snapshot };
      } catch { return null; }
    }));
    if (!live()) return [];
    // Journal readers return a snapshot. Undo, an intervening correction,
    // loss of the active Keep, or a different owner can retire that snapshot.
    const recent = attempt(() => options.getCaptures());
    if (!live() || !Array.isArray(recent)) return null;
    const saved = attempt(() => options.getTaken());
    if (!live() || !Array.isArray(saved)) return null;
    // A journal update while the articles loaded can also retire the
    // reason or expose a destination. Never promote such a stale front.
    const scope = [anchor, ...unseen.map(leaf => leaf.target)];
    const current = [...new Set(scope.map(event => event.passage))].map(currentArticle);
    if (!live() || current.includes(null)) return null;
    const history = evidenceFor(anchor.passage, anchor, reason.kind, reason.at, {recent, saved})({
      origin: anchor, candidates: scope.slice(1), articles: current,
    });
    if (!history.length || !live() || (!options.currentEvidence &&
        unmarkedLines(unseen,history).length !== unseen.length)) return null;
    const confirmed = [], conflicts = new Set();
    // A late "unsure" can concern a different sentence of the same
    // word. The initial selection vetoes such a companion across the
    // bounded shortlist. Apply that same veto to the current journal,
    // without opening any more articles or promoting any new reason.
    for (const [id, hints] of shortlist(recent, saved, rows, retired)) {
      if (!live()) return null;
      if (!hints.some(h => h.kind === 'confused')) continue;
      const article = currentArticle(id);
      if (!article || !live()) return [];
      const [origin, ...candidates] = plausibleAnchors(article, hints);
      if (!origin) continue;
      const now = project({origin, candidates, articles:[article]}, true, {recent, saved});
      if (!live()) return null;
      for (const e of now) if (e.kind === 'confused') conflicts.add(e.anchor.word);
    }
    for (const item of checked) {
      if (!item || !live()) continue;
      const { id, group, snapshot } = item;
      const article = currentArticle(id);
      if (!article || !live() ||
          attempt(() => JSON.stringify(copyOriginal(article))) !== JSON.stringify(snapshot)) continue;
      const [origin, ...candidates] = group.map(e => e.anchor);
      const now = project({origin, candidates, articles:[article]}, true, {recent, saved});
      if (!live()) return [];
      for (const e of now) if (e.kind === 'confused') conflicts.add(e.anchor.word);
      for (const prior of group) if (now.some(e => e.kind === prior.kind && e.at === prior.at &&
          e.anchor.index === prior.anchor.index && e.recognized === prior.recognized)) confirmed.push(prior);
    }
    return confirmed.filter(e => !conflicts.has(e.anchor.word));
  }

  // A disclosure is a presentation preference for this visit to the app.
  // It cannot make a candidate eligible, supply evidence, or change its owner.
  const age = options.disclosedAt || (() => -1);
  // The journal may have changed while another book or a companion was
  // loading. Recheck in one synchronous turn, with the original reason,
  // exact ink and already verified alternatives. Never fetch another text.
  function confirmFront(anchor, leaves, reason, permits = options.freshTarget) {
    if (!live()) return [];
    if (typeof options.currentEvidence !== 'function') return leaves;
    const recent = options.currentEvidence();
    if (!live() || !Array.isArray(recent?.recent) || !Array.isArray(recent?.saved)) return [];
    const exact = leaf => stands(leaf.origin, leaf.sourceTitle) && stands(leaf.target, leaf.targetTitle) &&
      (!permits || permits(leaf.target.passage));
    const viable = leaves.filter(exact);
    if (!live() || !viable.length) return [];
    const candidates = viable.map(leaf => leaf.target);
    const articles = [...new Set([anchor.passage, ...candidates.map(t => t.passage)])].map(currentArticle);
    if (!live() || articles.includes(null)) return [];
    const view = { origin:anchor, candidates, articles };
    const history = reason.kind === 'reading' ? project(view, false, recent) :
      evidenceFor(anchor.passage, anchor, reason.kind, reason.at, recent)(view);
    if (!live() || (reason.kind !== 'reading' && !history.length)) return [];
    return unmarkedLines(viable, history).filter(exact);
  }
  async function offer(anchor, leaves, reason, checkedLater = false) {
    const { passage, index, word, reading } = anchor;
    const source = { passage, index, word, reading };
    const unseen = leaves.filter(leaf => age(leaf.target.quote) < 0);
    if (!live()) return null;
    if (unseen.length > 1 && reason.kind !== 'reading') {
      // The ordinary ranking has already chosen the source, relation and
      // level. A recognized companion can break an exact tie without
      // changing the question, its text, its proof or its answer.
      const first = unseen[0];
      const priorEvidence = proven.filter(event =>
        (event.recognized || (event.kind === 'kept' && typeof options.studiedWord === 'function')) &&
        event.anchor.word !== anchor.word && event.anchor.word !== first.target.word &&
        !proven.some(other => other.kind === 'confused' && other.anchor.word === event.anchor.word));
      const support = priorEvidence.length || checkedLater ? await standingCompanions(priorEvidence, anchor, reason, unseen) : [];
      if (!support || !live()) return null;
      const firstToken = support.length ? currentArticle(first.target.passage)?.tokens[first.target.index] : null;
      const comparable = text => text.normalize('NFKC').replace(/\s/gu, '');
      const matches = (a,b) => a.surface === b.surface && a.word === b.word && a.reading === b.reading;
      const best = support.length ? unseen.findIndex(({target, key, relation}) => {
        if (!live() || key !== first.key || relation !== first.relation ||
            target.level !== first.target.level || !matches(target, first.target)) return false;
        const article = currentArticle(target.passage);
        if (!article || !live() || attempt(() => compatibleCompanion(firstToken, article.tokens[target.index])) !== true) return false;
        return articleOccurrences(article).some(other => {
          if (other.quote !== target.quote || other.nth !== target.nth || other.index === target.index) return false;
          return support.some(({anchor: old, recognized}) => {
            if (old.passage === target.passage || comparable(old.quote) === comparable(target.quote) ||
                !matches(other, old) || !live()) return false;
            const prior = currentArticle(old.passage);
            if (!prior || resolveOccurrence(prior, old) !== old.index || !live()) return false;
            const left = prior.tokens[old.index], right = article.tokens[other.index];
            if (attempt(() => compatibleCompanion(left, right)) !== true || !live()) return false;
            if (recognized) return true;
            return attempt(() => options.studiedWord(old, left)) === true && live() &&
              attempt(() => options.studiedWord(other, right)) === true && live();
          });
        });
      }) : -1;
      if (!live() || ((priorEvidence.length || checkedLater) && !unseen.every(leaf => stands(leaf.origin, leaf.sourceTitle) &&
          stands(leaf.target, leaf.targetTitle) &&
          (!options.freshTarget || options.freshTarget(leaf.target.passage)))) || !live()) return null;
      if (best > 0) unseen.unshift(...unseen.splice(best, 1));
    }
    if (reason.kind !== 'reading') favorRecordedSense(unseen, options.senseAt, live);
    const valid = new Set(confirmFront(anchor, leaves, reason));
    if (!valid.size || !live()) return null;
    const remaining = unseen.filter(leaf => valid.has(leaf));
    if (remaining.length) return { source, leaves: remaining, ...reason };
    leaves = [...valid];
    // Keep the strongest real reason when the corpus has only a repeat.
    // Give it an honest re-read heading and never loop through the same pages.
    const oldest = leaves.reduce((a,b) => age(a.target.quote) <= age(b.target.quote) ? a : b);
    return live() ? { source, leaves: [oldest], ...reason, reread: true } : null;
  }
  const tried = new Set(), missed = [];
  for (const seenOnly of [false, true]) {
    if (seenOnly && !await collect(later)) return null;
    for (const { kind, at, passage, anchor } of proven.filter(event => (event.kind === 'seen') === seenOnly)) {
      // Only the strongest event of an occurrence speaks for it.
      const key = JSON.stringify([passage, anchor.index]);
      if (tried.has(key) || !automaticExampleLine(anchor.quote, '', anchor.quote.slice(anchor.offset + anchor.surface.length))) continue;
      tried.add(key);

      // The library returns at most four matches before history removes
      // familiar lines. Only an exhausted ordinary search may look farther.
      const verify = evidenceFor(passage, anchor, kind, at);
      let checked;
      const search = async skip => {
        const found = await readingLeaves({
          origin: anchor, mode: 'explore', intent: 'fresh', unmarked: true,
          freshTarget: skip ? id => !skip.has(id) &&
            (options.freshTarget === undefined || options.freshTarget(id) === true)
            : options.freshTarget,
          eligible, loadArticle, loadIndex: loadIndexOnce, level, signal,
          getEvidence(view) {
            const history = verify(view);
            if (!skip && history.length && view.candidates.length === 4) {
              checked = { ids: new Set(view.candidates.map(a => a.passage)), history };
            }
            return history;
          },
        });
        if (!live()) return [];
        return found.filter(leaf => leaf.evidence.origin === kind && leaf.evidence.target === null &&
          leaf.origin.index === anchor.index && stands(leaf.origin, leaf.sourceTitle) &&
          stands(leaf.target, leaf.targetTitle));
      };
      const unseen = leaf => age(leaf.target.quote) < 0;
      let leaves = await search(null);
      if (!live()) return null;
      if (checked && openings.size < MAX_ARTICLES && !partnerHints(anchor, 'explore').length &&
          !leaves.some(unseen)) {
        if (!live()) return null;
        const extra = await search(checked.ids);
        // A replaced disclosure list must not merge two live menus on Back.
        if (!live() || leaves.some(unseen) || !live()) return null;
        // The second group cannot rediscover a recorded sentence in a
        // different book. Keep the older choices for the honest reread.
        leaves = unmarkedLines([...leaves, ...extra], checked.history);
      }
      if (!live()) return null;
      if (leaves.length === 0) {
        if (missed.length < MAX_ANCHORS) missed.push({anchor, kind, at, passage});
        continue;
      }
      // Only deliberate recognition can break an existing tie. Never
      // spend an extra opening on a bare lookup to a different text.
      const helpers = !seenOnly && leaves.length > 1
        ? later.filter(([, hints]) => hints.some(h => h.recognized))
        : [];
      if (helpers.length && !await collect(helpers)) return null;
      return offer(anchor, leaves, { kind, at }, helpers.length > 0);
    }
  }
  if (options.includeOpening !== true || !live()) return null;

  // The primary front has already been selected. A secondary door can use
  // up to two remaining openings and the same index, never a second search.
  async function nearby(lead) {
    const budget = openings.size + 2;
    const allowed = id => live() && adjacent(level, rows.get(id)?.authorLevel) &&
      options.adjacentTarget(id) === true && live();
    const tokenAt = a => currentArticle(a.passage)?.tokens[a.index];
    const load = id => openings.has(id) || openings.size < budget ? loadArticle(id) : null;
    for (const {anchor, kind, at, passage} of missed) {
      if (!live() || age(lead.quote) >= 0) return null;
      const leaves = await readingLeaves({
        origin:anchor, mode:'explore', intent:'fresh', unmarked:true, level, signal,
        eligible, freshTarget:allowed, loadArticle:load, loadIndex:loadIndexOnce,
        getEvidence:evidenceFor(passage, anchor, kind, at),
      });
      if (!live()) return null;
      const ready = leaves.filter(leaf => leaf.evidence.origin === kind && leaf.evidence.target === null &&
        leaf.origin.index === anchor.index && age(leaf.target.quote) < 0 &&
        adjacentRepeat(leaf, lead, level, tokenAt, options.senseAt));
      if (!ready.length) continue;
      const [leaf] = confirmFront(anchor, ready, {kind,at}, allowed);
      if (leaf && live() && age(lead.quote) < 0 && age(leaf.target.quote) < 0 && live())
        return {leaf, kind, at};
    }
    return null;
  }

  // With no proven word route, a published reading can still be worthwhile.
  // Prefer an authored origin in a book the learner finished, then one at
  // the chosen level. Finishing a book says nothing about knowing this word.
  const levels = ['N5','N4','N3','N2','N1'];
  const goal = levels.indexOf(level);
  const seeds = [];
  for (const hint of readingStarts()) {
    if (!eligible(hint.passage) || !live()) continue;
    const finish = options.finishedAt?.(hint.passage);
    if (!live()) return null;
    const at = Number.isFinite(finish) && finish > 0 ? finish : 0;
    const band = levels.indexOf(hint.level);
    if (band < 0 || (goal >= 0 ? band > goal + 1 : !at && band > 0)) continue;
    const fit = goal < 0 ? band : (band > goal ? levels.length : goal - band);
    seeds.push({ hint, at, fit, age: age(hint.quote) });
  }
  seeds.sort((a,b) => b.at - a.at || a.fit - b.fit || a.age - b.age);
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
    const next = await offer(anchor, leaves, { kind: 'reading' });
    if (!next?.reread) {
      if (next && missed.length && GRADES.includes(level) && options.manualLevel === level &&
          next.leaves[0].target.level === level && typeof options.adjacentTarget === 'function' &&
          typeof options.currentEvidence === 'function' && typeof options.senseAt === 'function') {
        next.adjacent = nearby(next.leaves[0].target).catch(() => null);
      }
      return next;
    }
    again ??= next;
  }
  return live() && again && again.leaves.every(leaf =>
    stands(leaf.origin, leaf.sourceTitle) && stands(leaf.target, leaf.targetTitle) &&
      (!options.freshTarget || options.freshTarget(leaf.target.passage))) &&
    confirmFront(again.leaves[0].origin, again.leaves, again).length && live() ? again : null;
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
