/**
 * A kanji sense inside one word, attested by that word's own selected glosses.
 *
 * The old word sheet reused the isolated kanji meaning. Here the gloss list is
 * the only evidence: a candidate sense must appear as a whole word or phrase
 * in it, and the first gloss with a clear match wins (exact before an ordinary
 * inflection). The per-character readings only decide whether the word may be
 * split at all: an opaque whole-word reading supplies no anchors and is left
 * blank rather than guessed from a literal character.
 *
 * Pure: no I/O, network, shared state or extra data.
 */

const QUALIFICATION = /\([^()]*\)|\[[^[\]]*\]|\{[^{}]*\}|（[^（）]*）|【[^【】]*】/gu;

// grammar words and light, generic verbs never stand as a kanji's sense here
const FUNCTION_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'nor', 'but', 'if', 'then', 'than', 'so', 'as', 'of', 'to',
  'in', 'on', 'at', 'by', 'for', 'from', 'with', 'without', 'into', 'onto', 'over', 'under',
  'about', 'after', 'before', 'between', 'through', 'during', 'up', 'down', 'out', 'off',
  'again', 'further', 'once', 'here', 'there', 'when', 'where', 'why', 'how', 'all', 'any',
  'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such', 'no', 'not', 'only', 'own',
  'same', 'too', 'very', 'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might',
  'must', 'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'do', 'does', 'did', 'done',
  'doing', 'have', 'has', 'had', 'having', 'i', 'me', 'my', 'we', 'our', 'you', 'your', 'he',
  'him', 'his', 'she', 'her', 'it', 'its', 'they', 'them', 'their', 'this', 'that', 'these',
  'those', 'who', 'whom', 'whose', 'which', 'what',
]);
const GENERIC_WORDS = new Set([
  'go', 'goes', 'going', 'went', 'gone', 'come', 'comes', 'coming', 'came',
  'get', 'gets', 'getting', 'got', 'gotten', 'make', 'makes', 'making', 'made',
  'take', 'takes', 'taking', 'took', 'taken', 'give', 'gives', 'giving', 'gave', 'given',
  'put', 'puts', 'putting', 'use', 'uses', 'used', 'using', 'thing', 'things',
]);

/** Drop parenthesised (or bracketed) qualifications, including nested ones. */
function withoutQualifications(text) {
  let out = String(text ?? '');
  let previous;
  do {
    previous = out;
    out = out.replace(QUALIFICATION, ' ');
  } while (out !== previous);
  return out;
}

/** A qualified candidate is not the word's own unqualified sense. */
function unqualified(text) {
  return typeof text === 'string' && text.trim() !== '' && withoutQualifications(text) === text;
}

/** Lowercase, accent-free words; punctuation and apostrophes never join tokens. */
function kanjiGlossTokens(text) {
  const flat = withoutQualifications(text)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/gu, '')
    .toLowerCase()
    .replace(/[\u2018\u2019']/gu, '')
    .replace(/[^a-z0-9]+/gu, ' ')
    .trim();
  return flat ? flat.split(' ') : [];
}

/** 0 for the same word, 1 for an ordinary inflection, -1 otherwise. */
function inflection(gloss, meaning) {
  if (gloss === meaning) return 0;
  const g = gloss;
  const m = meaning;
  // plural / third person singular
  if (g === m + 's' || g === m + 'es') return 1;
  if (m.endsWith('y') && g === m.slice(0, -1) + 'ies') return 1;
  // past tense
  if (g === m + 'ed') return 1;
  if (m.endsWith('e') && g === m + 'd') return 1;
  if (m.endsWith('y') && g === m.slice(0, -1) + 'ied') return 1;
  // present participle / gerund
  if (g === m + 'ing') return 1;
  if (m.endsWith('e') && g === m.slice(0, -1) + 'ing') return 1;
  if (m.endsWith('ie') && g === m.slice(0, -2) + 'ying') return 1;
  // a doubled final consonant (worshipping → worship, stopped → stop)
  for (const suffix of ['ing', 'ed']) {
    if (!g.endsWith(suffix)) continue;
    const stem = g.slice(0, -suffix.length);
    const tail = stem[stem.length - 1];
    if (stem.length >= 3 && tail === stem[stem.length - 2] && stem.slice(0, -1) === m) return 1;
  }
  // -ation names the action of an -ate verb (participation → participate)
  if (g.endsWith('ation') && g.slice(0, -5) + 'ate' === m) return 1;
  return -1;
}

/** Best inflection rank of a whole candidate phrase in a gloss, or -1. */
function matchRank(gloss, candidate) {
  let best = -1;
  for (let at = 0; at + candidate.length <= gloss.length; at++) {
    let rank = 0;
    for (let i = 0; i < candidate.length; i++) {
      const found = inflection(gloss[at + i], candidate[i]);
      if (found < 0) {
        rank = -1;
        break;
      }
      if (found > rank) rank = found;
    }
    if (rank >= 0 && (best < 0 || rank < best)) {
      best = rank;
      if (best === 0) break;
    }
  }
  return best;
}

/** The complete KANJIDIC2 list when the caller supplies it; otherwise the isolated gloss,
 *  which still has to be attested by this word's glosses before it can be returned. */
function candidateTexts(char, data) {
  if (typeof data.meanings === 'function') {
    let full;
    try {
      full = data.meanings(char);
    } catch {
      full = undefined;
    }
    if (Array.isArray(full)) return full.filter(unqualified);
    if (unqualified(full)) return [full];
  }
  const isolated = data.kanji?.[char]?.m;
  return unqualified(isolated) ? [isolated] : [];
}

function senseFor(char, glosses, data) {
  const candidates = candidateTexts(char, data)
    .map((text) => ({ text, tokens: kanjiGlossTokens(text) }))
    .filter(({ tokens }) => tokens.length && !(tokens.length === 1 &&
      (FUNCTION_WORDS.has(tokens[0]) || GENERIC_WORDS.has(tokens[0]))));
  for (const gloss of glosses) {
    let best = null;
    let bestRank = Infinity;
    for (const candidate of candidates) {
      const rank = matchRank(gloss, candidate.tokens);
      if (rank >= 0 && rank < bestRank) {
        best = candidate.text;
        bestRank = rank;
        if (rank === 0) break;
      }
    }
    if (best != null) return best;
  }
  return '';
}

/**
 * @param {{ chars?: string[], word?: string, reading?: string, glosses?: string[], readings?: string[] }} request
 * @param {{ kanji?: object, dict?: object, kanjiWords?: object, meanings?: (char: string) => string[] }} data
 * @returns {{ char: string, meaning: string }[]} one row per character, in word order
 */
export function kanjiSensesInWord(request, data) {
  const entry = request && typeof request === 'object' ? request : {};
  const corpus = data && typeof data === 'object' ? data : {};
  const chars = Array.isArray(entry.chars)
    ? entry.chars
    : typeof entry.chars === 'string' ? Array.from(entry.chars) : [];
  if (!chars.length) return [];

  // only the selection's first two substantive glosses: later distant or
  // figurative senses must not supply a kanji's label
  const glosses = (Array.isArray(entry.glosses)
    ? entry.glosses
    : typeof entry.glosses === 'string' ? [entry.glosses] : [])
    .filter((text) => typeof text === 'string' && text.trim())
    .map(kanjiGlossTokens)
    .filter((tokens) => tokens.length)
    .slice(0, 2);

  // An opaque multi-kanji whole reading has no per-character anchors and must
  // not be split with literal character senses. A sound change after the first
  // kanji can blank one anchor while the rest of the reading still supports it.
  const anchored = chars.length <= 1 ||
    (Array.isArray(entry.readings) &&
      entry.readings.slice(0, chars.length).some((reading) => String(reading ?? '').trim() !== ''));
  if (!anchored) return chars.map((char) => ({ char, meaning: '' }));

  return chars.map((char) => ({ char, meaning: senseFor(char, glosses, corpus) }));
}
