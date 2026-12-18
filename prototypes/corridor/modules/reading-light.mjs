// Reading light: choose or revalidate one public reading occurrence. Glue only: admission,
// access, sidecar validation and request reuse stay in this invocation; readingLeaves decides.
import { articleOccurrences, makeOccurrence, resolveOccurrence } from './second-encounter.mjs';
import { copyOriginal, hashLemma, hasSameMetadata, isAdmitted, isObject, stampOriginal, publicOriginal, uniqueOriginal, originalEdition } from './encounter-library.mjs';
import { readingLeaves, resumeReadingLeaves } from './reading-leaves.mjs';
import { automaticExampleLine } from './word-examples.mjs';

const MODES = new Set(['explore', 'after-attempt']);
const INTENTS = new Set(['fresh', 'compare', 'trace']);
const LEVELS = Object.freeze(['N5', 'N4', 'N3', 'N2', 'N1']);
const STAMP = /^[0-9a-f]{64}$/;
const KATAKANA = /[ァ-ヶヽヾ]/gu;
const READING = /^[ぁ-ゖ][ぁ-ゖゝゞー]*$/u;
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isFunction = (value) => typeof value === 'function';
const aborted = (signal) => { try { return signal?.aborted === true; } catch { return true; } };
function normalizedReading(value) {
  if (typeof value !== 'string') return null;
  const folded = value.normalize('NFKC').replace(KATAKANA, (k) => String.fromCharCode(k.charCodeAt(0) - 0x60));
  return READING.test(folded) ? folded : null;
}
function catalogRows(catalog) {
  if (!Array.isArray(catalog)) return null;
  const rows = new Map();
  for (const row of catalog) {
    if (!isObject(row) || !isText(row.id)) continue;
    if (rows.has(row.id)) return null;
    rows.set(row.id, row);
  }
  return rows;
}
function validIndex(index) {
  if (!isObject(index) || index.v !== 1 || !Array.isArray(index.p) || !isObject(index.r) || Array.isArray(index.r)) return null;
  return [...index.p].every((p) => Array.isArray(p) && p.length === 2 && isText(p[0]) &&
    typeof p[1] === 'string' && STAMP.test(p[1])) ? index : null;
}
function bucketPositions(index, hash) {
  const bucket = Object.hasOwn(index.r, hash) ? index.r[hash] : [];
  if (!Array.isArray(bucket)) return null;
  const positions = [...bucket];
  return positions.every((p, i) => Number.isSafeInteger(p) && p >= 0 && p < index.p.length &&
    (i === 0 || positions[i - 1] < p)) ? positions : null;
}
function makeContext(options) {
  if (!isObject(options)) return null;
  const { current, allowed, getArticle, catalog, loadIndex, signal } = options;
  if (![current, allowed, getArticle].every(isFunction)) return null;
  const rows = catalogRows(catalog); if (rows === null) return null;
  const live = () => !aborted(signal);
  const currentOk = () => { try { return current() === true; } catch { return false; } };
  const accepted = new Map();
  const eligible = (id) => {
    try {
      if (!isText(id) || !live() || !currentOk() || allowed(id) !== true || !live() || !currentOk()) return false;
      const row = rows.get(id), admitted = accepted.get(id);
      return !!row && uniqueOriginal(catalog, id) === row && (!admitted ||
        (hasSameMetadata(row, admitted.body) && admitted.body.title === row.title &&
         originalEdition(admitted.body) === admitted.ink));
    } catch { return false; }
  };
  const articles = new Map(); const load = (id) => {
    if (!isText(id) || articles.has(id)) return articles.get(id) ?? Promise.resolve(null);
    const row = rows.get(id);
    if (!isObject(row) || !isAdmitted(row) || !eligible(id)) return Promise.resolve(null);
    articles.set(id, (async () => {
      const snapshot = { ...row }, entry = { ...row };
      const ink = row.tokens == null ? null : originalEdition(row);
      try {
        const result = await getArticle(entry), body = result === undefined ? entry : result;
        if (!live() || !eligible(id) || !publicOriginal(body) || body.id !== id ||
            !hasSameMetadata(body, snapshot) || body.title !== snapshot.title) return null;
        const verified = originalEdition(body);
        if (!verified || (ink && ink !== verified)) return null;
        accepted.set(id, { body, ink:verified });
        return eligible(id) ? body : null;
      } catch { return null; }
    })());
    return articles.get(id);
  };
  let pendingIndex = null; const getIndex = () => {
    if (!isFunction(loadIndex)) return Promise.resolve(null);
    if (pendingIndex === null) pendingIndex = (async () => {
      if (!live()) return null;
      try { const index = await loadIndex({ signal }); return live() ? index : null; } catch { return null; }
    })();
    return pendingIndex;
  };
  return { options, rows, live, currentOk, eligible, load, getIndex, hasIndex: isFunction(loadIndex) };
}
function evidenceHandler(context, originId) {
  const callback = context.options.getEvidence; if (!isFunction(callback)) return null;
  return async (argument) => {
    if (!context.live() || !context.eligible(originId)) return [];
    const input = isObject(argument) ? argument : {};
    const candidates = Array.isArray(input.candidates) ? input.candidates.map((c) => (isObject(c) ? { ...c } : c)) : input.candidates;
    return callback({ ...input, origin: isObject(input.origin) ? { ...input.origin } : input.origin, candidates,
      articles: Array.isArray(input.articles) ? [...input.articles] : input.articles, eligible: context.eligible });
  };
}
async function searchDictionary(context, source, reading) {
  const index = validIndex(await context.getIndex()); if (index === null || !context.live() || !context.currentOk()) return null;
  const positions = bucketPositions(index, hashLemma(source.word)); if (positions === null) return null;
  const plausible = [], seen = new Set();
  for (const position of positions) {
    const [id, stamp] = index.p[position]; if (seen.has(id)) continue; seen.add(id);
    const row = context.rows.get(id);
    if (isObject(row) && isAdmitted(row) && context.eligible(id)) plausible.push({ id, stamp, level: LEVELS.indexOf(row.authorLevel) });
  }
  const rank = (level) => (level < 0 ? LEVELS.length : level);
  plausible.sort((a, b) => rank(a.level) - rank(b.level) || (a.id < b.id ? -1 : 1));
  for (const { id, stamp } of plausible.slice(0, 3)) {
    if (!context.live() || !context.eligible(id)) continue;
    const body = await context.load(id);
    if (!context.live()) return null;
    if (body === null || !context.eligible(id)) continue;
    const original = copyOriginal(body);
    if (original === null || !context.eligible(id) || (await stampOriginal(original)) !== stamp) continue;
    if (!context.live()) return null;
    const match = articleOccurrences(body).find((o) => o.word === source.word &&
      o.reading === reading && automaticExampleLine(o.quote, '', o.quote.slice(o.offset + o.surface.length)));
    if (match) return makeOccurrence(body, match.index);
  }
  return null;
}
/** The reading choices for one source, or [] when anything needed to prove it is not live. */
export async function prepareReadingLight(options) {
  try {
    if (!isObject(options) || !MODES.has(options.mode) || !INTENTS.has(options.intent)) return [];
    const { source } = options; if (!isObject(source)) return [];
    const context = makeContext(options); if (context === null || !context.live() || !context.currentOk()) return [];
    if (Object.hasOwn(options, 'resume')) {
      // The original dictionary lookup or suggestion selected a specific
      // pair. Its query cannot rediscover it reliably after a detour.
      const bookmark = options.resume, origin = bookmark?.active?.origin;
      if (!origin || source.word !== origin.word || normalizedReading(source.reading) !== origin.reading ||
          ('passage' in source ? source.passage !== origin.passage : options.intent !== 'compare')) return [];
      return await resumeReadingLeaves({
        mode: options.mode, intent: options.intent, eligible: context.eligible,
        freshTarget: options.intent === 'fresh' ? options.freshTarget : undefined,
        loadArticle: context.load, loadIndex: context.hasIndex ? context.getIndex : null,
        getEvidence: evidenceHandler(context, origin.passage), level: options.level, signal: options.signal,
      }, bookmark);
    }
    let origin;
    if ('passage' in source || 'index' in source) {
      const { passage: id, index, word } = source;
      if (!isText(id) || !Number.isSafeInteger(index) || index < 0 || !isText(word)) return [];
      const reading = normalizedReading(source.reading); if (reading === null || !context.eligible(id)) return [];
      const body = await context.load(id); if (body === null || !context.live() || !context.eligible(id)) return [];
      const actual = makeOccurrence(body, index);
      if (actual === null || actual.index !== index || actual.word !== word || actual.reading !== reading) return [];
      origin = actual;
    } else {
      if (!isText(source.word)) return [];
      const reading = normalizedReading(source.reading);
      if (reading === null || options.intent !== 'compare' || !context.hasIndex) return [];
      origin = await searchDictionary(context, source, reading);
      if (origin === null || !context.live() || !context.currentOk()) return [];
    }
    if (!context.eligible(origin.passage)) return [];
    const args = { origin, mode: options.mode, intent: options.intent, eligible: context.eligible,
      loadArticle: context.load, signal: options.signal };
    if (options.intent === 'fresh') { args.freshTarget = options.freshTarget; args.unmarked = options.unmarked === true; }
    if (options.level !== undefined) args.level = options.level;
    if (context.hasIndex) args.loadIndex = async () => {
      const index = validIndex(await context.getIndex());
      if (index === null || !context.live() || !context.eligible(origin.passage)) throw new Error('unusable index');
      return index;
    };
    const evidence = evidenceHandler(context, origin.passage); if (evidence !== null) args.getEvidence = evidence;
    return await readingLeaves(args);
  } catch {
    return [];
  }
}
/** Re-resolve an old source or target against a fresh body loaded under the same policy. */
export async function verifyLightAnchor(anchor, options) {
  try {
    if (!isObject(anchor) || !isText(anchor.passage)) return null;
    if (options && Object.hasOwn(options, 'resume')) {
      const active = options.resume?.active;
      if (!active) return null;
      const leaves = await prepareReadingLight({ ...options,
        resume: { ...options.resume, choices: [active] } });
      if (leaves.length !== 1 || options.current() !== true || aborted(options.signal)) return null;
      const { origin, target } = leaves[0];
      const exact = actual => ['passage','quote','nth','count','offset','word','surface','reading']
        .every(key => actual[key] === anchor[key]);
      return [origin, target].find(exact) ?? null;
    }
    const context = makeContext(options);
    if (!context || !context.live() || !context.currentOk() || !context.eligible(anchor.passage)) return null;
    const body = await context.load(anchor.passage); if (body === null || !context.live() || !context.eligible(anchor.passage)) return null;
    const index = resolveOccurrence(body, anchor); if (index === null) return null;
    const occurrence = makeOccurrence(body, index);
    return occurrence !== null && context.live() && context.eligible(anchor.passage) ? occurrence : null;
  } catch {
    return null;
  }
}
