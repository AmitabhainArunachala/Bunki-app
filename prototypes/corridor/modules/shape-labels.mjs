/**
 * A part's lookup slot, a count for its written form and a headword's count
 * are different facts. None establishes a position inside a family member.
 * Search terms are display aids only. Never add glyphs to the shape graph.
 */
import { RADICAL_POSITIONAL_FORMS } from './kanji-parts.mjs';
import { shapeHeadwordStrokes } from '../data/share_alike/shape-tails.mjs';

// Existing SKIP filing slots for fragments. These are useful for finding
// shapes, including a few which are indexed differently as characters.
// Keep this separate from a visual count and from the whole-kanji filter.
const wheelSlots = Object.freeze({
  '亻': 2, '氵': 3, '扌': 3, '艹': 3, '乂': 2, '𠂉': 2, '辶': 3, '⻌': 3, '灬': 4, '彑': 3, '阝': 3, '⺕': 3,
  '刂': 2, '攵': 4, '王': 4, '三': 3, '𠂊': 2, '⻖': 3, '忄': 3, '廿': 4, '中': 4, '⺤': 4, '䒑': 3, '罒': 5,
  '千': 3, '丁': 2, '天': 4, 'マ': 2, '龶': 4, '龰': 4, '旦': 5, '古': 5, 'つ': 1, '西': 6, '九': 2, '⺌': 3,
  '氺': 5, '耂': 4, '戸': 4, '七': 2, '夫': 4, '由': 5, '⻏': 3, '吉': 6, '⺨': 3, '业': 5, '早': 6, '兄': 5,
  '少': 4, '礻': 4, '可': 5, '共': 6, '覀': 6, '未': 5, '各': 6, '林': 8, '了': 2, '勿': 4, '衤': 5, '且': 5,
  '甫': 7, '川': 3, '云': 4, '母': 5, '正': 5, '戌': 6, '戍': 6, '者': 8, '反': 4, '冊': 5, '从': 4, '曲': 6,
  '氷': 5, '束': 7, '莫': 10, '亡': 3, '飠': 8,
});

const labelOwn = (table, key) => table != null && Object.hasOwn(table, key) ? table[key] : null;
const count = n => Number.isSafeInteger(n) && n > 0 ? n : null;
const labelText = s => typeof s === 'string' ? s.trim() : '';
const kana = s => s.replace(/[ァ-ヶ]/gu, c => String.fromCodePoint(c.codePointAt(0) - 96));
const unique = values => [...new Set(values.filter(Boolean))];
const labelOne = values => values.length === 1 ? values[0] : '';
const firstSense = row => {
  // The old core meanings are clipped at 36 characters. Only complete,
  // short first senses are useful in a narrow shape finder.
  const sense = labelText(row?.m).split(/[;(,]/u)[0].replace(/\bradical\b.*$/iu, '').trim().toLowerCase();
  return /^[a-z][a-z '-]{0,24}$/u.test(sense) ? sense : '';
};

export function createShapeLabels({ radicals, kanji, radInfo }, {
  forms = RADICAL_POSITIONAL_FORMS, headwords = shapeHeadwordStrokes, slots = wheelSlots,
} = {}) {
  const byForm = new Map(), byVariant = new Map(), byRole = new Map();
  for (const row of forms) {
    if (row.form === row.radicalGlyph) continue;
    if (!byForm.has(row.form)) byForm.set(row.form, []);
    byForm.get(row.form).push(row);
  }
  for (const row of Object.values(radInfo || {})) {
    if (!labelText(row?.name)) continue;
    const table = row.var ? byVariant : byRole;
    const key = row.var || row.c;
    if (!table.has(key)) table.set(key, []);
    table.get(key).push(labelText(row.name));
  }
  const rows = new Map();
  for (const [c, r] of Object.entries(radicals || {})) {
    if (r?.c !== c || [...c].length !== 1 || /[\ud800-\udfff\p{Variation_Selector}]/u.test(c)) continue;
    const k = labelOwn(kanji, c)?.c === c ? kanji[c] : null;
    const exact = byForm.get(c) || [];
    const counts = unique(exact.map(v => count(v.visualStrokes)));
    const fixed = exact.length && exact.every(v => count(v.visualStrokes) &&
      Array.isArray(v.alternateVisualStrokes) && !v.alternateVisualStrokes.length);
    // A reference number is never evidence for the ring's stroke ticks.
    const visual = fixed && counts.length === 1 ? counts[0] : null;
    const index = count(r.st);
    const wheel = index || count(labelOwn(slots, c));
    const entry = count(labelOwn(headwords, c)) || count(k?.st);
    const useForm = !index && visual && (!wheel || wheel === visual);
    const useSlot = index || (wheel && (exact.length || !k));
    const kind = useForm ? 'form' : useSlot ? 'index' : entry ? 'entry' : wheel ? 'index' : 'shape';
    const st = kind === 'form' ? visual : kind === 'index' ? wheel : entry;

    // A variant can have two identities (阝). Never pick the last one in a
    // reverse lookup. A role like さんずい belongs to 氵, not to 水.
    const formNames = unique(exact.flatMap(v => labelText(v.name).split('（')[0].split('・')));
    const roles = formNames.length ? formNames : unique(byVariant.get(c) || []);
    const name = labelText(r.name) || roles.join('・');
    const readings = [...(Array.isArray(k?.kun) ? k.kun : []), ...(Array.isArray(k?.on) ? k.on : [])]
      .filter(s => typeof s === 'string' && /^[ぁ-ゖァ-ヶー]+$/u.test(s));
    const reading = readings.find(s => /^[ぁ-ゖー]+$/u.test(s)) || '';
    const parent = labelOne(unique(exact.map(v => v.radicalGlyph)));
    const parentRow = labelOwn(kanji, parent);
    const related = parentRow?.c === parent ? firstSense(parentRow) : '';
    const gloss = firstSense(k);
    // きへん finds 木 and ごんべん finds 言 without labelling every use
    // as a left-side radical. A named variant keeps its own exact door.
    const terms = unique([labelText(r.name), ...roles, ...(byRole.get(c) || []), ...readings].map(kana));
    rows.set(c, {
      c, st, kind, wheel, entry, name, reading, gloss, terms,
      // A parent gloss helps find an attested variant, without relabelling it.
      senses: unique([gloss, related]),
      ticks: kind === 'form' ? visual : 0,
      ambiguous: !labelText(r.name) && roles.length > 1,
    });
  }
  return rows;
}

let labelCached;
export function shapeLabelsFor(data) {
  const { radicals, kanji, radInfo } = data;
  if (!labelCached || labelCached.radicals !== radicals || labelCached.kanji !== kanji || labelCached.radInfo !== radInfo) {
    labelCached = { radicals, kanji, radInfo, labels: createShapeLabels(data) };
  }
  return labelCached.labels;
}

export function shapeSearch(labels, raw) {
  const q = labelText(raw);
  // Exact glyphs always win, including kana used in the part table. No
  // Unicode compatibility folding of glyphs and no substitution of aliases.
  if (labels.has(q)) return new Map([[q, labels.get(q)]]);
  const query = kana(q.toLowerCase().replace(/[０-９]/gu, c => String.fromCodePoint(c.codePointAt(0) - 0xfee0)));
  const number = /^([1-9]\d?)\s*(?:画|strokes?)?$/u.exec(query);
  const matches = new Map();
  if (!query) return matches;
  for (const [c, label] of labels) {
    if (number) {
      const n = Number(number[1]);
      if (label.st === n) matches.set(c, label);
      else if (label.entry === n) {
        // A learner can arrive by the exact character's dictionary count.
        // Keep these matches under their own heading. The wheel is unchanged.
        matches.set(c, { ...label, st:n, kind:'entry', alternate:true, ticks:0 });
      }
    } else if (label.terms.some(term => term.includes(query)) ||
      (query.length > 1 && label.senses.some(term => term.includes(query)))) {
      matches.set(c, label);
    }
  }
  return matches;
}

export function shapeHeading(tx, kind, n) {
  if (!count(n)) return tx('形で探す', 'By shape');
  const en = n + (n === 1 ? ' stroke' : ' strokes');
  if (kind === 'form') return tx('この形で' + n + '画', 'This form · ' + en);
  if (kind === 'entry') return tx('単字の索引 · ' + n + '画', 'Character entry · ' + en);
  return tx('部品索引 · ' + n + '画', 'Part index · ' + en);
}
