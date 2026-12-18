// Encounter library: finds other published originals that use a word the reader has just met.
// The sidecar index only suggests where to look. Every answer is rebuilt from article text that
// was loaded for this call, matched its stamp, and was still permitted when it was returned.
// The named helpers are shared with scripts/build-encounter-index.mjs, so both sides agree.
import { articleOccurrences, resolveOccurrence } from './second-encounter.mjs';

// Easiest to hardest, so the array position is the difficulty.
const LEVELS = Object.freeze(['N5', 'N4', 'N3', 'N2', 'N1']);
const DEFAULT_LIMIT = 3;
const MAX_LIMIT = 6;
const LOADS_PER_RESULT = 2;

const ORIGINAL_ID = /^bunki-(graded|essay|read)-n([1-5])-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const READ_SOURCE = 'bunki-original-reading-catalog';
const SOURCES = Object.freeze([
  'bunki-v11-reading-catalog',
  'bunki-wp9b-reading-catalog',
  READ_SOURCE,
]);
const READ_LANES = Object.freeze(['graded', 'essay', 'news']);
const REQUIRED_FIELDS = Object.freeze([
  'id',
  'file',
  'authorLevel',
  'lane',
  'source',
  'pool',
  'licence',
  'truncated',
]);
const METADATA_FIELDS = Object.freeze([...REQUIRED_FIELDS, 'review', 'hidden', 'published']);

const STAMP = /^[0-9a-f]{64}$/;
const INFLECTED_POS = Object.freeze(['動詞', '形容詞']);
const HAN_ONLY = /^\p{Script=Han}+$/u;
const HIRAGANA_ONLY = /^\p{Script=Hiragana}+$/u;

export const isObject = (value) => typeof value === 'object' && value !== null;
const isText = (value) => typeof value === 'string' && value !== '';
const isAbsent = (value) => value === undefined || value === null;
const isOptional = (value, type) => isAbsent(value) || typeof value === type;

// The kind and level an original's id declares, or null for anything that is not such an id.
function parseId(id) {
  const match = typeof id === 'string' ? ORIGINAL_ID.exec(id) : null;
  return match && { kind: match[1], level: `N${match[2]}` };
}
export const isOriginalId = id => parseId(id) !== null;


/**
 * The allowlist for published originals, applied alike to a catalog row and to an article body.
 * The optional flags must be absent or hold their publishable value; any other type is refused.
 */
export function isAdmitted(entry) {
  const declared = isObject(entry) ? parseId(entry.id) : null;
  if (declared === null) return false;
  const isRead = declared.kind === 'read';
  return (
    entry.file === `${entry.id}.json` &&
    entry.authorLevel === declared.level &&
    (isRead ? READ_LANES : [declared.kind]).includes(entry.lane) &&
    (isRead ? [READ_SOURCE] : SOURCES).includes(entry.source) &&
    entry.pool === 'original' &&
    entry.licence === 'Bunki original' &&
    entry.truncated === false &&
    [undefined, 'approved'].includes(entry.review) &&
    [undefined, false].includes(entry.hidden) &&
    [undefined, true].includes(entry.published)
  );
}

/**
 * Whether two admitted entries describe the same original. The optional flags are not compared:
 * admission already holds each side to them, and absent means the same as the allowed value.
 */
export function hasSameMetadata(row, original) {
  return REQUIRED_FIELDS.every((field) => row[field] === original[field]);
}

// A room reads one public original, never the first of two claims to the
// same ID. A private, imported or unpublished duplicate also owns its ID.
export function uniqueOriginal(catalog, id) {
  if (!Array.isArray(catalog) || !id) return null;
  let entry;
  for (const item of catalog) {
    if (item?.id !== id) continue;
    if (entry) return null;
    entry = item;
  }
  return publicOriginal(entry) ? entry : null;
}

export function publicOriginal(entry) {
  return isAdmitted(entry) && !entry.private && !entry.personal && !entry.imported &&
    !entry.personalHost && !entry.userGenerated && !entry.libraryCandidate && entry.by !== 'sensei' &&
    [undefined, null, ''].includes(entry.sourceContext) && [undefined, null, ''].includes(entry.sourceContextRef);
}

// Hold the publication and visible reading for one action. Token annotations
// added by the running reader (e.g. transient translations) are immaterial.
export function originalEdition(row) {
  try {
    if (!publicOriginal(row) || !isText(row.title)) return null;
    const copy = copyOriginal(row);
    return copy && JSON.stringify([row.title, copy, row.tokens.map(t => t.rs)]);
  } catch { return null; }
}

export function originalVisit(catalog, id) {
  const row = uniqueOriginal(catalog, id);
  if (!row) return null;
  const heading = () => JSON.stringify([row.title, ...METADATA_FIELDS.map(k => row[k])]);
  const before = heading();
  let ink = row.tokens == null ? null : originalEdition(row);
  if (row.tokens != null && !ink) return null;
  const current = () => uniqueOriginal(catalog, id) === row && heading() === before;
  const valid = () => !!ink && current() && originalEdition(row) === ink;
  return {
    row, valid,
    accept(body) {
      if (body !== row || !current()) return false;
      ink ??= originalEdition(row);
      return valid();
    },
  };
}

const isSegment = (segment) =>
  isObject(segment) && isText(segment.t) && isOptional(segment.r, 'string');

// Field types only. Whether ruby agrees with its surface matters just for inflections, below.
const isToken = (token) =>
  isObject(token) &&
  isText(token.s) &&
  isOptional(token.b, 'string') &&
  isOptional(token.c, 'boolean') &&
  isOptional(token.r, 'string') &&
  isOptional(token.p, 'string') &&
  (isAbsent(token.f) || (Array.isArray(token.f) && [...token.f].every(isSegment)));

/**
 * A private copy of an admitted, well-formed article holding only the fields that are stamped, or
 * null. Working on the copy means the text that was verified is exactly the text that is used,
 * even if the caller changes its own object while the digest is pending.
 */
export function copyOriginal(article) {
  if (!isAdmitted(article)) return null;
  const { tokens } = article;
  // Spreading turns holes into undefined; every() alone would skip them.
  if (!Array.isArray(tokens) || tokens.length === 0 || ![...tokens].every(isToken)) return null;
  return {
    ...Object.fromEntries(METADATA_FIELDS.map((field) => [field, article[field]])),
    tokens: tokens.map(({ s, b, c, r, p, f }) => ({
      s,
      b,
      c,
      r,
      p,
      f: f?.map((segment) => ({ t: segment.t, r: segment.r })),
    })),
  };
}

/** SHA-256 of a copied original. Arrays fix the field order, and JSON writes absent as null. */
export async function stampOriginal(original) {
  const canonical = JSON.stringify([
    METADATA_FIELDS.map((field) => original[field]),
    original.tokens.map(({ s, b, c, r, p, f }) => [
      s,
      b,
      c,
      r,
      p,
      f?.map((segment) => [segment.t, segment.r]),
    ]),
  ]);
  const bytes = new globalThis.TextEncoder().encode(canonical);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** FNV-1a over UTF-8, in base 36. Collisions are expected: this routes and never identifies. */
export function hashLemma(word) {
  let hash = 0x811c9dc5;
  for (const byte of new globalThis.TextEncoder().encode(word)) {
    hash = Math.imul(hash ^ byte, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

const isPassageList = (passages) =>
  Array.isArray(passages) &&
  [...passages].every(
    (entry, i) =>
      Array.isArray(entry) &&
      entry.length === 2 &&
      parseId(entry[0]) !== null &&
      typeof entry[1] === 'string' &&
      STAMP.test(entry[1]) &&
      (i === 0 || passages[i - 1][0] < entry[0]),
  );

const isBucket = (bucket, passageCount) =>
  Array.isArray(bucket) &&
  [...bucket].every(
    (position, i) =>
      Number.isSafeInteger(position) &&
      position >= 0 &&
      position < passageCount &&
      (i === 0 || bucket[i - 1] < position),
  );

// Lower is better: the closest level that is not harder, then one step harder. Null is withheld.
function levelRank(level, learnerLevel) {
  const gap = LEVELS.indexOf(level) - LEVELS.indexOf(learnerLevel);
  if (gap > 1) return null;
  return gap === 1 ? LEVELS.length : -gap;
}

// The source's stamp and the ranked places worth opening, or null when the index cannot be used.
// The source must be listed under its own word, otherwise the bucket says nothing about it.
function planRoute(index, source, learnerLevel, only = null, prefer = null) {
  if (!isObject(index) || index.v !== 1 || !isPassageList(index.p) || !isObject(index.r)) {
    return null;
  }
  const hash = hashLemma(source.word);
  const bucket = Object.hasOwn(index.r, hash) ? index.r[hash] : null;
  if (!isBucket(bucket, index.p.length)) return null;
  const listed = bucket.map((position) => {
    const [id, stamp] = index.p[position];
    const level = parseId(id).level, rank = levelRank(level, learnerLevel);
    // Prefer an easier selected band before the bounded reads. An
    // ineligible original stays ineligible even if its level matches.
    return { id, stamp, rank: rank !== null && level === prefer ? -1 : rank };
  });
  const self = listed.find(({ id }) => id === source.passage);
  if (self === undefined) return null;
  // Positions follow id order and sort() is stable, so ties stay in code unit order of id.
  const targets = listed
    .filter((entry) => entry !== self && entry.rank !== null && (only === null || entry.id === only))
    .sort((a, b) => a.rank - b.rank);
  return { stamp: self.stamp, targets };
}

// The Han stem of a verb or adjective when its ruby proves how the whole surface is read, or null.
// Nothing is sliced off by guesswork: the segments must rebuild both the surface and the reading.
export function provenStem(token, { surface, word, reading }) {
  if (!INFLECTED_POS.includes(token.p) || isAbsent(token.f) || token.f.length === 0) return null;
  const [stem, ...endings] = token.f;
  const ending = endings.map(({ t }) => t).join('');
  const isProven =
    HAN_ONLY.test(stem.t) &&
    isText(stem.r) &&
    HIRAGANA_ONLY.test(stem.r) &&
    endings.every(({ t, r }) => HIRAGANA_ONLY.test(t) && (isAbsent(r) || r === '' || r === t)) &&
    stem.t + ending === surface &&
    stem.r + ending === reading &&
    word.startsWith(stem.t) &&
    HIRAGANA_ONLY.test(word.slice(stem.t.length));
  return isProven ? stem : null;
}

// Both anchors already share a base. This adds the evidence that they inflect the same stem.
function isAlternateInflection(origin, target) {
  if (origin.anchor.surface === target.anchor.surface) return false;
  if (origin.token.p !== target.token.p) return false;
  const from = provenStem(origin.token, origin.anchor);
  const to = provenStem(target.token, target.anchor);
  return from !== null && to !== null && from.t === to.t && from.r === to.r;
}

// The first exact repeat in the passage, else the first proven inflection, else null. A repeat is
// the same written and spoken form and claims nothing about sense. A copied sentence is an echo.
function findMatch(original, origin) {
  const { surface, word, reading, quote } = origin.anchor;
  const sameBase = articleOccurrences(original).filter(
    (anchor) => anchor.word === word && anchor.quote !== quote,
  );
  return (
    sameBase.find((anchor) => anchor.surface === surface && anchor.reading === reading) ??
    sameBase.find((anchor) =>
      isAlternateInflection(origin, { anchor, token: original.tokens[anchor.index] }),
    ) ??
    null
  );
}

/**
 * Up to `limit` anchors, in other passages, for the word at `origin`; [] whenever anything needed
 * to prove them is missing. The caller decides when to explore and owns the UI and the evidence.
 * Loaders are given an article id and the signal, and nothing about the word or the reader.
 */
export async function findCandidates(origin, options) {
  const { loadIndex, loadArticle, eligible, level, preferLevel, limit = DEFAULT_LIMIT, signal } = options ?? {};
  if (![loadIndex, loadArticle, eligible].every((value) => typeof value === 'function')) return [];
  if (!Number.isSafeInteger(limit) || limit < 1) return [];
  if (!isObject(origin) || parseId(origin.passage) === null || !isText(origin.word)) return [];
  // Copied so that a caller reusing its object cannot change the question between awaits.
  // resolveOccurrence validates the remaining fields once the source text is available.
  const source = { ...origin };
  const learnerLevel = level ?? source.level;
  if (!LEVELS.includes(learnerLevel)) return [];
  const wanted = Math.min(limit, MAX_LIMIT);

  const isLive = () => isAbsent(signal) || signal.aborted === false;
  // Only a synchronous true is permission; a promise, a truthy value or an exception is not.
  const isAllowed = (id) => {
    try {
      return eligible(id) === true;
    } catch {
      return false;
    }
  };
  // Nothing continues without the source, so its permission is part of every check.
  const mayUse = (id) => isLive() && isAllowed(source.passage) && isAllowed(id);

  // A verified private copy, or null. Permission is asked again after each await.
  const openOriginal = async (id, stamp) => {
    if (!mayUse(id)) return null;
    try {
      const original = copyOriginal(await loadArticle(id, { signal }));
      if (original?.id !== id || !mayUse(id)) return null;
      const isCurrent = (await stampOriginal(original)) === stamp;
      return isCurrent && mayUse(id) ? original : null;
    } catch {
      return null;
    }
  };

  if (!mayUse(source.passage)) return [];
  let route;
  try {
    route = planRoute(await loadIndex({ signal }), source, learnerLevel, null, preferLevel);
  } catch {
    return [];
  }
  if (route === null || !mayUse(source.passage)) return [];
  // Filtered before the source is opened, so a word with nowhere to go costs no article read.
  const targets = route.targets.filter(({ id }) => isAllowed(id));
  if (targets.length === 0) return [];

  const sourceOriginal = await openOriginal(source.passage, route.stamp);
  if (sourceOriginal === null) return [];
  // The resolved index replaces source.index, which is a hint and may be stale.
  const sourceIndex = resolveOccurrence(sourceOriginal, source);
  if (sourceIndex === null) return [];
  const verifiedOrigin = { anchor: source, token: sourceOriginal.tokens[sourceIndex] };

  const found = [];
  let loads = 0;
  for (const { id, stamp } of targets) {
    if (found.length === wanted || loads === wanted * LOADS_PER_RESULT) break;
    if (!isAllowed(id)) continue;
    loads += 1;
    const original = await openOriginal(id, stamp);
    // A lost source or a cancellation ends the search; a bad destination is only skipped.
    if (!mayUse(source.passage)) return [];
    const match = original && findMatch(original, verifiedOrigin);
    if (match) found.push(match);
  }
  // An earlier choice may have been withdrawn while a later one was loading.
  const permitted = found.filter(({ passage }) => isAllowed(passage));
  return mayUse(source.passage) ? permitted : [];
}

// A detour returns to a particular pair. Recheck the two indexed originals
// and that precise relation without searching for a different occurrence.
// All cache keys live for this one validation only.
export function libraryWitness() {
  const proofs = new Map();
  const attest = async (article, stamp) => {
    const copy = copyOriginal(article);
    if (!copy) return null;
    const text = JSON.stringify(copy);
    let proof = proofs.get(article);
    if (!proof || proof.text !== text) {
      proof = { text, hash: stampOriginal(copy) };
      proofs.set(article, proof);
    }
    return (await proof.hash) === stamp ? copy : null;
  };
  return async ({ index, origin, target, source, other, level, current }) => {
    try {
      if (!current() || origin.passage === target.passage || origin.quote === target.quote ||
          origin.word !== target.word || source.id !== origin.passage || other.id !== target.passage) return null;
      const learner = level ?? origin.level;
      if (!LEVELS.includes(learner)) return null;
      const route = planRoute(index, origin, learner, target.passage);
      const destination = route?.targets.find(t => t.id === target.passage);
      if (!destination) return null;
      const left = await attest(source, route.stamp);
      if (!left || !current()) return null;
      const right = await attest(other, destination.stamp);
      if (!right || !current()) return null;
      const a = resolveOccurrence(left, origin), b = resolveOccurrence(right, target);
      if (a === null || b === null) return null;
      if (origin.surface === target.surface && origin.reading === target.reading) return 'repeat';
      return isAlternateInflection({ anchor: origin, token: left.tokens[a] },
        { anchor: target, token: right.tokens[b] }) ? 'inflection' : null;
    } catch { return null; }
  };
}
