// Second encounter: find a word met in one article again in another.
// Pure functions over caller-supplied data. Nothing here reads a clock, stores state or grades.

// Easiest to hardest, so the array position is the difficulty.
const LEVELS = Object.freeze(['N5', 'N4', 'N3', 'N2', 'N1']);
// Weakest to strongest evidence when time does not decide. Other verbs are not evidence.
const EVIDENCE_KINDS = Object.freeze(['seen', 'kept', 'recalled', 'confused']);
const MODES = Object.freeze(['explore', 'after-attempt']);

const SENTENCE_DELIMITER = /[。！？]/u;
// Japanese dialogue nests: a 『』 pair may sit inside a 「」 pair.
const QUOTE_OPENER = new Map([
  ['「', '」'],
  ['『', '』'],
]);
const QUOTE_CLOSER = new Set(['」', '』']);
const HAN = /\p{Script=Han}/u;
const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const FOLDABLE_KATAKANA = /[ァ-ヶヽヾ]/gu;
const KATAKANA_TO_HIRAGANA = 0x60;
const HIRAGANA_READING = /^[ぁ-ゖ][ぁ-ゖゝゞー]*$/u;

const isObject = (value) => typeof value === 'object' && value !== null;
const isNonblank = (value) => typeof value === 'string' && value.trim() !== '';
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
const listOf = (value) => (Array.isArray(value) ? value : []);
const knownLevel = (level) => (LEVELS.includes(level) ? level : null);
const hasDelimiter = (text) => SENTENCE_DELIMITER.test(text);

// Returns the hiragana form, or null when the text is not purely kana. ー is kept as written.
function normalizeReading(text) {
  if (typeof text !== 'string') return null;
  const folded = text
    .normalize('NFKC')
    .replace(FOLDABLE_KATAKANA, (kana) =>
      String.fromCharCode(kana.charCodeAt(0) - KATAKANA_TO_HIRAGANA),
    );
  return HIRAGANA_READING.test(folded) ? folded : null;
}

// Only a missing reading may come from the surface. An invalid explicit one is never repaired.
function tokenReading({ s, r }) {
  const missing = r === undefined || r === null || r === '';
  return normalizeReading(missing ? s : r);
}

// Kanji marked as non-content (a suffix, say) is still a word; non-content kana is a particle.
// A surface or base holding sentence punctuation is never one lexical word.
function isLexical({ s, b, c }) {
  return (
    isNonblank(s) &&
    isNonblank(b) &&
    JAPANESE.test(s) &&
    JAPANESE.test(b) &&
    !hasDelimiter(s) &&
    !hasDelimiter(b) &&
    (c !== false || HAN.test(s))
  );
}

// One bad surface shifts every later offset, so it invalidates the whole article.
function isArticle(article) {
  return (
    isObject(article) &&
    isNonblank(article.id) &&
    Array.isArray(article.tokens) &&
    // Spreading turns holes into undefined; every() alone would skip them.
    [...article.tokens].every(
      (token) => isObject(token) && typeof token.s === 'string' && token.s !== '',
    )
  );
}

// Marks code units covered by a matched Japanese quotation pair. A stack is enough because
// nesting is well formed; an unmatched opener covers nothing, so it cannot swallow later
// sentences. UTF-16 indexes are used throughout, matching JavaScript string offsets.
function dialogueCoverage(text) {
  const delta = new Int32Array(text.length + 1);
  const open = [];
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const closer = QUOTE_OPENER.get(char);
    if (closer !== undefined) {
      open.push({ start: i, closer });
      continue;
    }
    if (open.length === 0 || !QUOTE_CLOSER.has(char)) continue;
    const top = open[open.length - 1];
    if (top.closer !== char) continue;
    open.pop();
    delta[top.start] += 1;
    delta[i + 1] -= 1;
  }
  const covered = new Uint8Array(text.length);
  let depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    depth += delta[i];
    covered[i] = depth > 0 ? 1 : 0;
  }
  return covered;
}

// Sentences come from the joined text, so moving token boundaries cannot change them.
// A run such as ！？ closes one sentence; delimiters with no phrase before them stand alone.
// Delimiters covered by dialogue stay with the speaker and the enclosing sentence.
function splitSentences(text) {
  const counts = new Map();
  const sentences = [];
  const covered = dialogueCoverage(text);
  let start = 0;
  let i = 0;
  while (i < text.length) {
    if (!SENTENCE_DELIMITER.test(text[i]) || covered[i] !== 0) {
      i += 1;
      continue;
    }
    let end = i + 1;
    while (
      end < text.length &&
      SENTENCE_DELIMITER.test(text[end]) &&
      covered[end] === 0
    ) {
      end += 1;
    }
    const quote = text.slice(start, end);
    const nth = counts.get(quote) ?? 0;
    counts.set(quote, nth + 1);
    sentences.push({ quote, nth, start, end });
    start = end;
    i = end;
  }
  if (start < text.length) {
    const quote = text.slice(start);
    const nth = counts.get(quote) ?? 0;
    counts.set(quote, nth + 1);
    sentences.push({ quote, nth, start, end: text.length });
  }
  return sentences.map((sentence) => ({
    ...sentence,
    count: counts.get(sentence.quote),
  }));
}

// Text, not the tokenizer's placement of a full stop, identifies a sentence.
// Keep the original target token and article index. If a plain separator
// straddles the edge, only its printed part belongs here. Never split a word
// or transfer its reading, lookup or ruby to a fragment.
export function occurrenceSentence(tokens, index) {
  if (!Array.isArray(tokens) || !Number.isInteger(index) || index < 0 || index >= tokens.length) return null;
  let offset = 0;
  for (const [i, token] of tokens.entries()) {
    if (!token || typeof token.s !== 'string' || !token.s) return null;
    if (i < index) offset += token.s.length;
  }
  const part = splitSentences(tokens.map(t => t.s).join('')).find(s => s.end > offset);
  if (!part || offset + tokens[index].s.length > part.end) return null;
  let start = index, end = index + 1, lo = offset, hi = offset + tokens[index].s.length;
  while (lo > part.start) lo -= tokens[--start].s.length;
  while (hi < part.end) hi += tokens[end++].s.length;
  const line = tokens.slice(start, end);
  if (lo < part.start) {
    if (Object.keys(line[0]).some(k => k !== 's')) return null;
    line[0] = { s: line[0].s.slice(part.start - lo) };
  }
  if (hi > part.end) {
    const last = line.length - 1;
    if (Object.keys(line[last]).some(k => k !== 's')) return null;
    line[last] = { s: line[last].s.slice(0, part.end - hi) };
  }
  return { tokens: line, start, targetOffset: index - start };
}

// A quote is one complete sentence, or the final unterminated fragment of its passage.
function isOneSentence(quote) {
  if (typeof quote !== 'string' || quote === '') return false;
  const sentences = splitSentences(quote);
  return sentences.length === 1 && sentences[0].quote === quote;
}

/** Every lexical occurrence in text order; [] for a malformed article. */
export function articleOccurrences(article) {
  if (!isArticle(article)) return [];
  const { id, tokens } = article;
  const level = knownLevel(article.authorLevel);
  const sentences = splitSentences(tokens.map((token) => token.s).join(''));
  const occurrences = [];
  let current = 0;
  let start = 0;
  tokens.forEach((token, index) => {
    while (start >= sentences[current].end) current += 1;
    const sentence = sentences[current];
    const end = start + token.s.length;
    const reading = isLexical(token) ? tokenReading(token) : null;
    // A token that crosses a sentence boundary has no single quote to be anchored in.
    if (reading !== null && end <= sentence.end) {
      occurrences.push({
        passage: id,
        quote: sentence.quote,
        nth: sentence.nth,
        count: sentence.count,
        offset: start - sentence.start,
        surface: token.s,
        word: token.b,
        reading,
        index,
        level,
      });
    }
    start = end;
  });
  return occurrences;
}

/** The anchor of the token at `index`, or null when that token is not a lexical occurrence. */
export function makeOccurrence(article, index) {
  return articleOccurrences(article).find((occurrence) => occurrence.index === index) ?? null;
}

// What makes an occurrence itself. index and level are required shape, but are hints that may go
// stale, so they stay out of identity.
function identityOf({ passage, quote, nth, offset, surface, word, reading, count }) {
  return [passage, quote, nth, offset, surface, word, reading, count];
}

// JSON keeps field boundaries unambiguous whatever characters the fields contain.
const identityKey = (anchor) => JSON.stringify(identityOf(anchor));

function sameIdentity(occurrence, anchor) {
  return (
    occurrence.passage === anchor.passage &&
    occurrence.quote === anchor.quote &&
    occurrence.nth === anchor.nth &&
    occurrence.count === anchor.count &&
    occurrence.offset === anchor.offset &&
    occurrence.surface === anchor.surface &&
    occurrence.word === anchor.word &&
    occurrence.reading === anchor.reading
  );
}

// Checks that an anchor is coherent in itself; only resolveOccurrence proves it is still current.
function hasIdentity(anchor) {
  return (
    isObject(anchor) &&
    isNonblank(anchor.passage) &&
    isOneSentence(anchor.quote) &&
    isCount(anchor.nth) &&
    isCount(anchor.count) &&
    anchor.nth < anchor.count &&
    isCount(anchor.offset) &&
    isNonblank(anchor.surface) &&
    JAPANESE.test(anchor.surface) &&
    !hasDelimiter(anchor.surface) &&
    anchor.quote.slice(anchor.offset, anchor.offset + anchor.surface.length) === anchor.surface &&
    isNonblank(anchor.word) &&
    JAPANESE.test(anchor.word) &&
    !hasDelimiter(anchor.word) &&
    typeof anchor.reading === 'string' &&
    normalizeReading(anchor.reading) === anchor.reading &&
    isCount(anchor.index) &&
    (anchor.level === null || LEVELS.includes(anchor.level))
  );
}

/** The current token index of an anchor, or null. Any identity mismatch withholds the result. */
export function resolveOccurrence(article, anchor) {
  if (!hasIdentity(anchor)) return null;
  // Offset and ordinal narrow the scan first; the remaining identity fields are then compared
  // directly, never through a serialized copy of every sentence on the page.
  for (const occurrence of articleOccurrences(article)) {
    if (occurrence.offset !== anchor.offset || occurrence.nth !== anchor.nth) continue;
    if (sameIdentity(occurrence, anchor)) return occurrence.index;
  }
  return null;
}

function isEvent(event) {
  return (
    isObject(event) &&
    EVIDENCE_KINDS.includes(event.kind) &&
    Number.isFinite(event.at) &&
    event.at >= 0 &&
    hasIdentity(event.anchor)
  );
}

const isAttempt = ({ kind }) => kind === 'recalled' || kind === 'confused';

// Between attempts the latest wins. Otherwise strength decides, so a tie stays 'confused' and
// seeing or keeping a word never overrides an attempt.
function supersedes(event, held) {
  if (!held) return true;
  if (isAttempt(event) && isAttempt(held) && event.at !== held.at) return event.at > held.at;
  return EVIDENCE_KINDS.indexOf(event.kind) > EVIDENCE_KINDS.indexOf(held.kind);
}

// One pass over history, so candidates can look their evidence up by identity.
function evidenceByOccurrence(history) {
  const strongest = new Map();
  for (const event of listOf(history)) {
    if (!isEvent(event)) continue;
    const key = identityKey(event.anchor);
    if (supersedes(event, strongest.get(key))) strongest.set(key, event);
  }
  return strongest;
}

// The same passage or a copied sentence is an echo of the origin, not a second encounter.
function isElsewhere(candidate, origin) {
  return candidate.passage !== origin.passage && candidate.quote !== origin.quote;
}

// 'repeat' claims the same written and spoken form, not the same sense. 'contrast' is only ever
// a reviewed pair from the caller; a shared reading or lemma alone relates nothing.
function relationTo(origin, candidate, reviewed) {
  const sameForm =
    candidate.surface === origin.surface &&
    candidate.word === origin.word &&
    candidate.reading === origin.reading;
  if (sameForm) return 'repeat';
  return reviewed.has(identityKey(candidate)) ? 'contrast' : null;
}

// Level fit as [band, distance]: in range, then unlabelled, then harder than the learner.
// With no known learner level there is nothing to compare, so every text fits equally.
function levelFit(level, learnerLevel) {
  if (learnerLevel === null) return [0, 0];
  if (level === null) return [1, 0];
  const gap = LEVELS.indexOf(level) - LEVELS.indexOf(learnerLevel);
  return [gap > 0 ? 2 : 0, Math.abs(gap)];
}

// Lower is better, field by field. The trailing identity and hints make the order total, so the
// choice cannot depend on list order.
function rankOf({ target, relation, evidence }, learnerLevel, preferredRelation) {
  const [band, distance] = levelFit(target.level, learnerLevel);
  return [
    band,
    evidence === null ? 0 : 1,
    relation === preferredRelation ? 0 : 1,
    distance,
    ...identityOf(target),
    target.index,
    target.level ?? '',
  ];
}

// Plain < compares strings by code unit, which no locale can change.
function ranksBefore(a, b) {
  const at = a.findIndex((value, position) => value !== b[position]);
  return at !== -1 && a[at] < b[at];
}

// Named fields only, so private data attached to a candidate never leaves with it.
function copyAnchor(anchor) {
  const { passage, quote, nth, count, offset, surface, word, reading, index } = anchor;
  const level = knownLevel(anchor.level);
  return { passage, quote, nth, count, offset, surface, word, reading, index, level };
}

/**
 * The best other place to meet the origin word, or null. Articles are not available here, so the
 * caller must pass the returned target through resolveOccurrence before opening it.
 */
export function nextEncounter(options) {
  // The mode is read alone first: during a test nothing else may even be looked at.
  if (!MODES.includes(options?.mode)) return null;
  const { origin, candidates, history, contrasts, level } = options;
  if (!hasIdentity(origin)) return null;

  const evidence = evidenceByOccurrence(history);
  const evidenceFor = (anchor) => evidence.get(identityKey(anchor))?.kind ?? null;
  const reviewed = new Set(listOf(contrasts).filter(hasIdentity).map(identityKey));
  const originEvidence = evidenceFor(origin);
  const preferredRelation = originEvidence === 'confused' ? 'contrast' : 'repeat';
  const learnerLevel = knownLevel(level) ?? knownLevel(origin.level);

  let best = null;
  for (const candidate of listOf(candidates)) {
    if (!hasIdentity(candidate)) continue;
    if (!isElsewhere(candidate, origin)) continue;
    const relation = relationTo(origin, candidate, reviewed);
    if (relation === null) continue;
    const choice = { target: copyAnchor(candidate), relation, evidence: evidenceFor(candidate) };
    const rank = rankOf(choice, learnerLevel, preferredRelation);
    if (best === null || ranksBefore(rank, best.rank)) best = { ...choice, rank };
  }
  if (best === null) return null;
  return {
    target: best.target,
    relation: best.relation,
    evidence: { origin: originEvidence, target: best.evidence },
  };
}
