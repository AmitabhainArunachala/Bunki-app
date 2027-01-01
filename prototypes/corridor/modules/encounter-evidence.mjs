// Encounter evidence: a small, read-only projection of one learner's raw word encounters.
// Pure functions over caller-supplied data. Nothing here reads a clock, stores state or grades.
import { articleOccurrences, resolveOccurrence } from './second-encounter.mjs';
import { copyOriginal } from './encounter-library.mjs';
import { sentenceAround } from './word-guide.mjs';

const isObject = (value) => typeof value === 'object' && value !== null;
const isNonblank = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (value) => (Array.isArray(value) ? value : []);
const isTimestamp = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isSafeSeq = (value) => Number.isSafeInteger(value) && value >= 0;
const isPresent = (value) => value !== undefined && value !== null && value !== '';

// A malformed claim is never the same thing as an absent one.
const MALFORMED_SEQ = Symbol('malformed-sequence');

// A numeric seq and its exact string spelling name the same sequence.
function sequenceClaim(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === 'number') return isSafeSeq(value) ? String(value) : MALFORMED_SEQ;
  return isNonblank(value) ? value : MALFORMED_SEQ;
}

// The store keeps taken.entrySeq as a string, so even a safe number is malformed there.
function entrySeqClaim(value) {
  if (value === undefined || value === null) return null;
  return isNonblank(value) ? value : MALFORMED_SEQ;
}

// All present claims must parse and name the same sequence; null means none was supplied.
function agreedSeq(values) {
  let agreed = null;
  for (const value of values) {
    if (value === MALFORMED_SEQ) return MALFORMED_SEQ;
    if (value === null) continue;
    if (agreed === null) agreed = value;
    else if (agreed !== value) return MALFORMED_SEQ;
  }
  return agreed;
}

const CAPTURE_KINDS = new Map([
  ['lookup', 'seen'],
  ['known', 'seen'],
  ['unsure', 'confused'],
  ['unknown', 'confused'],
]);
const CAPTURE_KEYS = new Set([
  'id',
  'ts',
  'kind',
  'surface',
  'lemma',
  'reading',
  'targetTaskKey',
  'contextTaskKey',
  'contextSentence',
  'source',
  'location',
  'install',
  'seq',
]);
const LOCAL_SOURCE_KEYS = new Set(['context']);
const REPLICA_SOURCE_KEYS = new Set(['venue', 'corridorContextKey', 'context']);
const CREDIBLE_SOURCES = new Set(['core', 'selection', 'saved-legacy', 'words-layer']);
const SEQUENCE_SOURCES = new Set(['selection', 'saved-legacy']);

const WHITESPACE = /\s/u;
const FOLDABLE_KATAKANA = /[ァ-ヶヽヾ]/gu;
const KATAKANA_TO_HIRAGANA = 0x60;

// Ordinary kana folding is allowed; any other spelling is not a reading.
function foldedReading(value) {
  if (typeof value !== 'string') return null;
  const normalized = value.normalize('NFKC');
  if (normalized.trim() === '' || WHITESPACE.test(normalized)) return null;
  return normalized.replace(FOLDABLE_KATAKANA, (kana) =>
    String.fromCharCode(kana.charCodeAt(0) - KATAKANA_TO_HIRAGANA),
  );
}

const readingMatches = (value, expected) => {
  const folded = foldedReading(value);
  return folded !== null && folded === expected;
};

const hasOnlyKeys = (value, allowed) => Object.keys(value).every((key) => allowed.has(key));

// Identity is everything but the index and level hints.
function identityKey(anchor) {
  return JSON.stringify([
    anchor.passage,
    anchor.quote,
    anchor.nth,
    anchor.count,
    anchor.offset,
    anchor.surface,
    anchor.word,
    anchor.reading,
  ]);
}

const captureKey = (passage, quote, surface, word, reading) =>
  JSON.stringify([passage, quote, surface, word, reading]);

// A raw capture has no offset, so it may only refer to one literal word in one literal sentence.
function isUnambiguous(anchor) {
  return (
    anchor.count === 1 &&
    anchor.quote.indexOf(anchor.surface) === anchor.offset &&
    anchor.quote.indexOf(anchor.surface, anchor.offset + 1) === -1
  );
}

// A capture has no offset. The Reader can record a shorter line only at a real paragraph
// break. Keep the original dialogue-aware anchor and never promote a fragment to an anchor.
export function captureLines(article, anchor, tokens = article.tokens) {
  if (!isUnambiguous(anchor)) return [];
  const { index, quote, surface } = anchor;
  const lines = [quote];
  let cuts;
  try {
    const paras = article.paras;
    if (!Array.isArray(paras) || !paras.length) return lines;
    cuts = [...paras];
  } catch {
    return lines;
  }
  if (!cuts.every((at, i) => Number.isInteger(at) && at > 0 && at < tokens.length &&
      (!i || at > cuts[i - 1]))) return lines;
  const text = tokens.map(token => token.s).join('');
  const line = (i, paras) => {
    const { start, end } = sentenceAround(tokens, i, paras);
    return tokens.slice(start, end + 1).map(token => token.s).join('');
  };
  // A different paragraph can now yield even an old, once-unique quote. Check the whole
  // source, including words outside the caller's shortlist.
  if (text.indexOf(quote) !== text.lastIndexOf(quote) &&
      tokens.some((token, i) => i !== index && token.s === surface && line(i, cuts) === quote))
    lines.pop();
  const clipped = line(index, cuts);
  if (clipped !== quote && line(index) === quote &&
      text.indexOf(clipped) === text.lastIndexOf(clipped)) lines.push(clipped);
  return lines;
}

function indexArticles(articles) {
  const byId = new Map();
  for (const article of listOf(articles)) {
    if (!isObject(article) || Array.isArray(article)) continue;
    let id;
    try {
      id = article.id;
    } catch {
      continue;
    }
    if (!isNonblank(id)) continue;
    const list = byId.get(id);
    if (list) list.push(article);
    else byId.set(id, [article]);
  }
  return byId;
}

// A private or teacher-owned article is never a current public original.
function isPrivateArticle(article) {
  if (article.private || article.personalHost) return true;
  if (article.by === 'sensei') return true;
  if (isPresent(article.sourceContext)) return true;
  return isPresent(article.sourceContextRef);
}

function copyById(byId, id) {
  const list = byId.get(id);
  if (!list || list.length !== 1) return null;
  try {
    if (isPrivateArticle(list[0])) return null;
    const copy = copyOriginal(list[0]);
    return copy?.id === id ? copy : null;
  } catch {
    return null;
  }
}

// The raw token still carries the Reader's own seq/entrySeq; copyOriginal keeps only text.
function rawToken(raw, index) {
  try {
    const token = raw?.tokens?.[index];
    return isObject(token) ? token : null;
  } catch {
    return null;
  }
}

// Resolve the supplied anchor against the whitelisted current text and keep its fresh identity.
function resolveEntry(original, raw, anchor) {
  let index;
  try {
    index = resolveOccurrence(original, anchor);
  } catch {
    return null;
  }
  if (index === null) return null;
  let fresh;
  try {
    fresh = articleOccurrences(original).find((occurrence) => occurrence.index === index);
  } catch {
    return null;
  }
  return fresh === undefined
    ? null
    : { anchor: fresh, original, token: rawToken(raw, index) };
}

function isEligible(eligible, id) {
  try {
    return eligible(id) === true;
  } catch {
    return false;
  }
}

function captureIdCounts(captures) {
  const counts = new Map();
  for (const row of listOf(captures)) {
    if (!isObject(row) || Array.isArray(row)) continue;
    let id;
    try {
      id = row.id;
    } catch {
      continue;
    }
    if (!isNonblank(id)) continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

function buildCaptureIndex(anchors, byId) {
  const index = new Map();
  for (const entry of anchors) {
    const anchor = entry.anchor;
    const article = byId.get(anchor.passage)[0];
    for (const quote of captureLines(article, anchor, entry.original.tokens)) {
      const key = captureKey(anchor.passage, quote, anchor.surface, anchor.word, anchor.reading);
      // Two anchors the caller cannot tell apart from a raw row are ambiguous.
      index.set(key, index.has(key) ? null : entry);
    }
  }
  return index;
}

function captureMatch(row, captureIndex) {
  const {
    surface,
    lemma,
    reading,
    contextTaskKey,
    contextSentence,
    source,
  } = row;
  if (!isNonblank(surface) || !isNonblank(lemma)) return null;
  if (!isNonblank(contextTaskKey) || !isNonblank(contextSentence)) return null;
  const folded = foldedReading(reading);
  if (folded === null) return null;
  if (!isObject(source) || Array.isArray(source)) return null;
  // Replica bookkeeping may accompany a typed row, but proves nothing on its own.
  if (row.install !== undefined && !isNonblank(row.install)) return null;
  if (row.seq !== undefined && row.seq !== null && !isSafeSeq(row.seq)) return null;

  const replica = row.location !== undefined && row.location !== null;
  if (replica) {
    if (row.location !== 'typed') return null;
    if (!hasOnlyKeys(source, REPLICA_SOURCE_KEYS)) return null;
    if (source.venue !== 'bunki-corridor') return null;
    if (source.corridorContextKey !== contextTaskKey) return null;
  } else if (!hasOnlyKeys(source, LOCAL_SOURCE_KEYS)) {
    return null;
  }
  if (source.context !== contextSentence) return null;

  return (
    captureIndex.get(
      captureKey(contextTaskKey, contextSentence, surface, lemma, folded),
    ) ?? null
  );
}

function isIgnoredTaken(row) {
  if (!isObject(row) || Array.isArray(row)) return true;
  try {
    if (row.by === 'sensei') return true;
    if (row.private || row.personalHost) return true;
    if (row.removed || row.suppressed || row.undone) return true;
    if (isPresent(row.undoneAt)) return true;
    if (isPresent(row.sourceContext)) return true;
    return isPresent(row.sourceContextRef);
  } catch {
    return true;
  }
}

// Every word row claims its id before any filtering, even a tutor or hidden row. This keeps a
// duplicate from making the visible row look unique.
function takenIdCounts(taken) {
  const counts = new Map();
  for (const row of listOf(taken)) {
    try {
      if (!isObject(row) || Array.isArray(row)) continue;
      if (row.t !== 'word' || !isNonblank(row.id)) continue;
      counts.set(row.id, (counts.get(row.id) ?? 0) + 1);
    } catch {
      continue;
    }
  }
  return counts;
}

function takenMatches(row, entry) {
  const anchor = entry.anchor;
  if (!isObject(row.ctx) || Array.isArray(row.ctx)) return false;
  if (row.ctx.p !== anchor.passage || row.ctx.i !== anchor.index) return false;
  if (row.ctx.scope !== 'sent' && row.ctx.scope !== 'para') return false;

  const from = row.from;
  if (from === undefined || from === null) return isUnambiguous(anchor);
  if (!isObject(from) || Array.isArray(from)) return false;
  return from.passage === anchor.passage && from.index === anchor.index;
}

function hasReadingProof(row, entry, savedAnswerFor) {
  const anchor = entry.anchor;
  const hasExplicitReading = row.reading !== undefined && row.reading !== null;
  if (hasExplicitReading && !readingMatches(row.reading, anchor.reading)) return false;

  const hasCue = row.cueReading !== undefined && row.cueReading !== null;
  if (hasCue && !readingMatches(row.cueReading, anchor.reading)) return false;

  // Read every local sequence claim before filtering: a malformed claim is not a missing one.
  const rowSeq = sequenceClaim(row.seq);
  const rowEntrySeq = entrySeqClaim(row.entrySeq);
  const localSeq = agreedSeq([
    sequenceClaim(entry.token?.seq),
    sequenceClaim(entry.token?.entrySeq),
    rowSeq,
    rowEntrySeq,
  ]);
  if (localSeq === MALFORMED_SEQ) return false;

  // A word row that names its entry needs a saved selection or legacy answer to confirm it.
  const rowPinned = rowSeq !== null || rowEntrySeq !== null;

  if (typeof savedAnswerFor !== 'function') {
    // A supplied non-function resolver is malformed, not an absent one.
    if (savedAnswerFor !== undefined && savedAnswerFor !== null) return false;
    return !rowPinned && hasCue;
  }

  let answer;
  try {
    answer = savedAnswerFor({ t: 'word', id: row.id });
  } catch {
    return false;
  }
  // A promise is not an answer, and a resolver that throws does not prove anything.
  if (
    !isObject(answer) ||
    Array.isArray(answer) ||
    typeof answer.then === 'function'
  ) {
    return false;
  }
  if (answer.status !== 'available') return false;
  if (!CREDIBLE_SOURCES.has(answer.source)) return false;
  // A sequence-pinned answer must be authored by selection or legacy saves, not a lookup.
  if (rowPinned && !SEQUENCE_SOURCES.has(answer.source)) return false;
  if (!readingMatches(answer.reading, anchor.reading)) return false;

  const answerSeq = sequenceClaim(answer.seq);
  if (answerSeq === MALFORMED_SEQ) return false;
  if (agreedSeq([localSeq, answerSeq]) === MALFORMED_SEQ) return false;
  if (rowPinned && answerSeq === null) return false;
  return true;
}

function compareEvents(a, b) {
  if (a.at !== b.at) return a.at - b.at;
  if (a.kind !== b.kind) return a.kind < b.kind ? -1 : 1;
  if (a.anchor.passage !== b.anchor.passage) {
    return a.anchor.passage < b.anchor.passage ? -1 : 1;
  }
  if (a.anchor.index !== b.anchor.index) return a.anchor.index - b.anchor.index;
  const keyA = identityKey(a.anchor);
  const keyB = identityKey(b.anchor);
  return keyA < keyB ? -1 : keyA > keyB ? 1 : 0;
}

/**
 * Sanitized {kind, at, anchor} events for the origin and its currently valid candidates, or [].
 * The private-host check runs before any other input field is read.
 */
export function projectEncounterEvidence(options) {
  let personalHost;
  try {
    personalHost = options?.personalHost;
  } catch {
    return [];
  }
  if (personalHost !== false) return [];

  let origin;
  let candidates;
  let articles;
  let eligible;
  try {
    ({ origin, candidates, articles, eligible } = options);
  } catch {
    return [];
  }
  if (typeof eligible !== 'function') return [];
  if (!isObject(origin) || Array.isArray(origin)) return [];

  let originId;
  try {
    originId = origin.passage;
  } catch {
    return [];
  }
  if (!isNonblank(originId) || !isEligible(eligible, originId)) return [];

  const byId = indexArticles(articles);
  const originCopy = copyById(byId, originId);
  if (originCopy === null) return [];
  const originRaw = byId.get(originId)[0];
  const originEntry = resolveEntry(originCopy, originRaw, origin);
  if (originEntry === null) return [];

  let active;
  try { active = options.freshInvitation === true; } catch { return []; }
  const anchors = [];
  const anchorKeys = new Set();
  const addAnchor = (entry) => {
    const key = identityKey(entry.anchor);
    if (anchorKeys.has(key)) return;
    anchorKeys.add(key);
    anchors.push(entry);
  };
  addAnchor(originEntry);

  for (const candidate of listOf(candidates)) {
    try {
      if (!isObject(candidate) || Array.isArray(candidate)) continue;
      const id = candidate.passage;
      if (!isNonblank(id) || !isEligible(eligible, id)) continue;
      const copy = copyById(byId, id);
      if (copy === null) continue;
      const entry = resolveEntry(copy, byId.get(id)[0], candidate);
      if (entry === null) continue;
      addAnchor(entry);
      // For an unmarked front, prove earlier captures on any word in
      // the candidate sentence. Preserve each word's own exact anchor.
      if (id !== originId && active) {
        for (const anchor of articleOccurrences(copy)) {
          if (anchor.quote !== entry.anchor.quote) continue;
          addAnchor({ anchor, original: copy, token: rawToken(byId.get(id)[0], anchor.index) });
        }
      }
    } catch {
      continue;
    }
  }

  // Local records are only touched after the current text has proved the origin and candidates.
  let captures;
  let taken;
  let savedAnswerFor;
  try {
    ({ captures = [], taken = [], savedAnswerFor } = options);
  } catch {
    return [];
  }

  const events = [];
  const eventKeys = new Set();
  const emit = (kind, at, anchor) => {
    const key = JSON.stringify([kind, at, identityKey(anchor)]);
    if (eventKeys.has(key)) return;
    eventKeys.add(key);
    events.push({ kind, at, anchor });
  };

  // Only the invitation asks which self-rating still stands. Raw history
  // and every other evidence consumer keep the full sequence.
  const known = new Map();
  const captureIndex = buildCaptureIndex(anchors, byId);
  const captureIds = captureIdCounts(captures);
  for (const row of listOf(captures)) {
    try {
      if (!isObject(row) || Array.isArray(row)) continue;
      const id = row.id;
      if (!isNonblank(id) || captureIds.get(id) !== 1) continue;
      if (!hasOnlyKeys(row, CAPTURE_KEYS) || !isTimestamp(row.ts)) continue;
      const kind = CAPTURE_KINDS.get(row.kind);
      if (kind === undefined) continue;
      const entry = captureMatch(row, captureIndex);
      if (entry === null) continue;
      emit(kind, row.ts, entry.anchor);
      if (active && row.kind === 'known') {
        const key = identityKey(entry.anchor);
        known.set(key, Math.max(known.get(key) ?? -1, row.ts));
      }
    } catch {
      continue;
    }
  }

  const anchorsByWord = new Map();
  for (const entry of anchors) {
    const word = entry.anchor.word;
    const list = anchorsByWord.get(word);
    if (list) list.push(entry);
    else anchorsByWord.set(word, [entry]);
  }
  const takenIds = takenIdCounts(taken);
  for (const row of listOf(taken)) {
    try {
      if (isIgnoredTaken(row) || row.t !== 'word') continue;
      if (!isNonblank(row.id) || takenIds.get(row.id) !== 1) continue;
      if (!isTimestamp(row.ts)) continue;
      const list = anchorsByWord.get(row.id);
      if (!list) continue;
      const matches = list.filter((entry) => takenMatches(row, entry));
      if (matches.length !== 1) continue;
      if (!hasReadingProof(row, matches[0], savedAnswerFor)) continue;
      emit('kept', row.ts, matches[0].anchor);
    } catch {
      continue;
    }
  }

  events.sort(compareEvents);
  // A newer explicit Know it retires older uncertainty in this very
  // occurrence. A lookup cannot undo it. A tied time is inconclusive.
  return !active || !known.size ? events : events.filter(event => event.kind !== 'confused' ||
    (known.get(identityKey(event.anchor)) ?? -1) <= event.at);
}
