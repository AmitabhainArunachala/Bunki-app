/**
 * The dictionary entry format, bunki.entry/2.
 *
 * Every text an entry shows is a claim: the text, and a record of where it came from. The page can only show a claim, so
 * nothing without a record can reach a reader. Everything but the word, its reading, its meanings and its sources is
 * optional, and an entry without a field simply does not show that part.
 */
export const SCHEMA = 'bunki.entry/2';

export const SOURCE_TYPES = Object.freeze({
  corpus: 'A real sentence, taken word for word from a published text',
  primary_reference: 'From a published dictionary or reference work',
  ai_draft: 'Written by AI. No person has checked it',
  human_verified: 'Checked by a person',
  community_flagged: 'A reader has questioned this',
});
export const CONFIDENCE = Object.freeze({
  high: 'The source says exactly this',
  medium: 'Adapted from a named source, or checked against one',
  low: 'Nothing named backs this yet',
});
/** What "Show verified only" keeps. */
export const isVerified = (claim) => ['corpus', 'primary_reference', 'human_verified'].includes(claim.source_type);

export const KINDS = Object.freeze({ everyday: 'Everyday', news: 'News', business: 'Business', literary: 'Literary' });
export const ERROR_TAGS = Object.freeze({
  particle: 'Particle',
  transitivity: '自 or 他',
  meaning: 'Meaning',
  'word choice': 'Word choice',
  pitch: 'Pitch',
});

const text = (v) => typeof v === 'string' && v.trim() !== '';
const KANJI = /[㐀-鿿々]/u;
const CLAIM_KEYS = new Set(['field', 'text', 'source_type', 'source', 'license', 'confidence', 'reviewer_note', 'url', 'base', 'draft', 'review', 'was']);

/** Every fault in an entry, as plain sentences. An empty list is a valid entry. */
export function faults(entry) {
  const out = [];
  const need = (ok, say) => {
    if (!ok) out.push(say);
  };
  if (!entry || typeof entry !== 'object') return ['not an entry'];
  need(entry.schema === SCHEMA, `schema must be ${SCHEMA}`);
  for (const k of ['word', 'reading', 'slug']) need(text(entry[k]), `${k} is missing`);
  need(entry.lead?.$, 'lead is missing');
  need(Array.isArray(entry.senses) && entry.senses.length > 0, 'no meanings');
  const claims = entry.claims ?? {};
  const sources = entry.sources ?? {};
  for (const [id, c] of Object.entries(claims)) {
    need(text(c.text), `${id}: no text`);
    need(text(c.field), `${id}: no field`);
    need(c.source_type in SOURCE_TYPES, `${id}: unknown source_type ${c.source_type}`);
    need(c.confidence in CONFIDENCE, `${id}: unknown confidence ${c.confidence}`);
    need(text(c.license), `${id}: no license`);
    need(c.source in sources, `${id}: source ${c.source} is not in the list of sources`);
    need(c.reviewer_note === null || text(c.reviewer_note), `${id}: reviewer_note must be null or a text`);
    need(/^[0-9a-f]{8}$/u.test(c.base ?? ''), `${id}: no fingerprint of its draft`);
    for (const k of Object.keys(c)) need(CLAIM_KEYS.has(k), `${id}: unknown key ${k}`);
    if (c.source_type === 'human_verified') need(text(c.review?.by) && text(c.review?.at), `${id}: says a person checked it, but not who or when`);
    else need(!c.review, `${id}: has a review but is not marked human_verified`);
    if (c.source === 'bunki_ai') need(['ai_draft', 'human_verified', 'community_flagged'].includes(c.source_type), `${id}: AI text passed off as ${c.source_type}`);
    if (c.source_type === 'ai_draft') need(c.confidence !== 'high', `${id}: an unchecked AI draft cannot have high confidence`);
    if (c.source_type === 'corpus' && /^(sentence|old poem)$/u.test(c.field)) need(text(c.url) || text(sources[c.source]?.url), `${id}: a corpus sentence needs a link`);
  }
  for (const [k, s] of Object.entries(sources)) {
    need(text(s.name) && text(s.license), `source ${k}: needs a name and a licence`);
    need(s.url == null || /^https:\/\//u.test(s.url), `source ${k}: its link must start with https`);
  }
  const used = new Set();
  const walk = (v, path) => {
    if (Array.isArray(v)) v.forEach((q, i) => walk(q, `${path}[${i}]`));
    else if (v && typeof v === 'object') {
      if ('$' in v) {
        used.add(v.$);
        need(v.$ in claims, `${path}: points at ${v.$}, which has no record`);
      } else for (const [k, q] of Object.entries(v)) walk(q, path ? `${path}.${k}` : k);
    }
  };
  walk({ ...entry, claims: undefined, sources: undefined }, '');
  for (const id of Object.keys(claims)) need(used.has(id), `${id}: has a record but nothing shows it`);
  const numbers = (entry.senses ?? []).map((s) => s.n);
  need(numbers.every((n, i) => n === i + 1), 'meanings must be numbered 1, 2, 3 …');
  for (const s of entry.senses ?? []) need(s.full?.$, `meaning ${s.n}: the dictionary’s own text must always be kept`);
  for (const s of entry.sentences ?? []) {
    need(s.sense == null || numbers.includes(s.sense), `${s.ja?.$}: meaning ${s.sense} does not exist`);
    for (const k of s.kinds ?? []) need(k in KINDS, `${s.ja?.$}: unknown kind ${k}`);
    need(Array.isArray(s.words) && s.words.length > 0, `${s.ja?.$}: no word-by-word notes`);
    const whole = claims[s.ja?.$]?.text ?? '';
    let at = 0;
    let rest = whole;
    for (const w of s.words ?? []) {
      const i = whole.indexOf(w.w, at);
      need(i >= 0, `${s.ja?.$}: “${w.w}” is not in the sentence, or out of order`);
      if (i >= 0) at = i + w.w.length;
      need(!KANJI.test(w.w) || text(w.r), `${s.ja?.$}: “${w.w}” has no reading`);
      rest = rest.replace(w.w, ' ');
    }
    need(!KANJI.test(rest), `${s.ja?.$}: no notes on “${rest.replace(/[^㐀-鿿々]/gu, '')}”`);
  }
  if (entry.pitch) {
    const morae = moraeOf(entry.reading).length;
    need(Number.isInteger(entry.pitch.n) && entry.pitch.n >= 0 && entry.pitch.n <= morae, `pitch ${entry.pitch.n} does not fit ${morae} morae`);
    for (const f of entry.pitch.forms ?? []) need(f.n >= 0 && f.n <= moraeOf(f.r).length, `pitch of ${f.w}: ${f.n} does not fit ${f.r}`);
  }
  for (const q of entry.check ?? []) {
    need(q.tag in ERROR_TAGS, `practice ${q.id}: unknown tag ${q.tag}`);
    need(q.o?.length === 2 && (q.ok === 0 || q.ok === 1), `practice ${q.id}: needs two choices and one answer`);
  }
  for (const row of entry.use?.matrix?.rows ?? []) need(row.cells.length === entry.use.matrix.heads.length, `the row for ${row.p}: a cell is missing`);
  return out;
}

export const moraeOf = (r) => r.match(/[ぁ-ゖァ-ヺー][ゃゅょぁぃぅぇぉャュョァィゥェォ]*/gu) ?? [];
