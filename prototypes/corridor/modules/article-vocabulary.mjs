/** A derived view. The catalog is a set of base forms, never evidence
 * of the position or reading of a particular word. Source indices are
 * absolute. Calendar coverage includes proved AND withheld intervals. */
import { articlePointer, publicArticle } from './article-source.mjs';
import { calendarAllowsWord } from './calendar-readings.mjs';

const EMPTY = Object.freeze([]);
const NONE = Object.freeze({ forms: EMPTY, allows: () => false, exact: () => EMPTY });
const formsOf = p => Array.isArray(p?.readingFacets?.forms) ? p.readingFacets.forms : EMPTY;

// A drift check for the ordering of the packaged facet list. Release
// integrity requires byte comparison of the regenerated table as well.
function edition(p) {
  const raw = JSON.stringify([articlePointer(p), formsOf(p)]);
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) h = Math.imul(h ^ raw.charCodeAt(i), 16777619);
  return h >>> 0;
}

function warm(p, plan) {
  const { tokens } = p;
  if (plan?.valid !== true || plan.byIndex?.length !== tokens.length) return NONE;
  const bases = new Set(), exact = new Map(), blocked = new Uint32Array(tokens.length + 1);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i], free = calendarAllowsWord(plan, i);
    blocked[i + 1] = blocked[i] + Number(!free);
    if (!t.c || !t.b) continue;
    if (free) bases.add(t.b);
    if (t.s !== t.b) continue;
    // Historical tap rows have an article id but no occurrence index.
    // A mixture of embedded and free exact matches is ambiguous there.
    if (!free) exact.set(t.b, null);
    else if (exact.get(t.b) !== null) {
      if (!exact.has(t.b)) exact.set(t.b, []);
      exact.get(t.b).push(t);
    }
  }
  for (const rows of exact.values()) if (rows) Object.freeze(rows);
  return Object.freeze({
    forms: Object.freeze(formsOf(p).filter(b => bases.has(b))),
    // readerSourceEnd is inclusive. A joined word must be free throughout.
    allows: (index, last = index) => Number.isSafeInteger(index) && Number.isSafeInteger(last) &&
      index >= 0 && index <= last && last < tokens.length && blocked[index] === blocked[last + 1],
    exact: word => exact.get(word) || EMPTY,
  });
}

export function catalogExclusions(meta, article, plan) {
  if (meta?.id !== article?.id || meta?.file !== article?.file || !Array.isArray(article?.tokens))
    throw new Error('article identity mismatch');
  const view = warm({ ...meta, tokens: article.tokens }, plan);
  if (view === NONE) throw new Error('unaligned article ' + meta.id);
  const free = new Set(view.forms), omit = [];
  formsOf(meta).forEach((b, i) => { if (!free.has(b)) omit.push(i); });
  return [meta.id, edition(meta), omit];
}

function cold(p, table) {
  const row = table.get(p.id);
  if (!row || row[1] !== edition(p)) return NONE;
  const omit = new Set(row[2]);
  return Object.freeze({ ...NONE, forms: Object.freeze(formsOf(p).filter((_, i) => !omit.has(i))) });
}

export function createArticleVocabulary(calendarPlan, rows = []) {
  const table = new Map(rows.map(row => [row[0], row]));
  const cache = new WeakMap();
  return function articleVocabulary(p) {
    if (!p || typeof p !== 'object' || !publicArticle(p)) return NONE;
    const tokens = p.tokens, forms = formsOf(p), source = articlePointer(p);
    const old = cache.get(p);
    if (old && old.tokens === tokens && old.forms === forms && old.text === p.text &&
        old.paras === p.paras && old.rubySource === p.rubySource && old.source === source) return old.view;
    const view = Array.isArray(tokens) ? warm(p, calendarPlan(p)) : cold(p, table);
    // A missing plan can become available when loading completes.
    if (view !== NONE) cache.set(p, { tokens, forms, text: p.text, paras: p.paras,
      rubySource: p.rubySource, source, view });
    return view;
  };
}
