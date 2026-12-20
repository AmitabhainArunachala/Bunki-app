/**
 * Pure ESM. No browser, file, fetch or boot dependencies. Every sense is a
 * zero-based index into detail[3] for this exact sourcePin and sequence.
 *
 * lex-NN.json v1 lives in the dictionary pool. NN is decimal FNV-1a UTF-8 & 15.
 * {v,pin,bankHash,shard,per,count,packs,owners,rows}
 * owners[lookup] = [[seq, normalizedLemmaReading, permittedSenseIndexes], ...]
 * kanaBlocks[lookup] = [[seq, exclusivelyBoundRolesOrNull], ...] when needed.
 * Extra kana homophones block guesses. They are never additional owners.
 * rows[lookup] = [[sid, tokenOffset, actualBase, seq, normalizedLemmaReading,
 *                  permittedSenseIndexes, attestedSenseOrNull, sourceCode], ...]
 * sourceCode indexes the manifest's sources, copied from the bank manifest.
 * packs[n] = SHA-256 of UTF-8 JSON.stringify(the packed s-NN sentence array).
 * The original s-NN / ex-NN scheme, row positions and attribution are unchanged.
 */
const kanaOnly = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;
const hasHan = /\p{Script=Han}/u;
const digestPattern = /^[0-9a-f]{64}$/u;
const integer = n => Number.isSafeInteger(n) && n >= 0;
const own = (object, key) => object && Object.prototype.hasOwnProperty.call(object, key);
const sequence = value => {
  if (typeof value === 'number' && Number.isSafeInteger(value)) value = String(value);
  return typeof value === 'string' && /^[1-9][0-9]*$/u.test(value) ? value : '';
};

export function exampleReading(value) {
  if (typeof value !== 'string' || !value) return '';
  const kana = value.normalize('NFKC');
  return kanaOnly.test(kana) ? kana.replace(/[ァ-ヶ]/gu, ch => String.fromCharCode(ch.charCodeAt(0) - 96)) : '';
}

// Call at the boundary of an explicitly documented one-based source. Never
// guess the convention from a positive number; zero means the first sense.
export function exampleSenseIndex(value, base) {
  return integer(value) && (base === 0 || base === 1) && value >= base ? value - base : null;
}

function permitted(value) {
  if (!Array.isArray(value) || !value.length || !value.every(integer)) return null;
  const set = new Set(value);
  return set.size === value.length ? set : null;
}

function evidence(item) {
  if (!item || typeof item !== 'object' || (item.senseBase !== undefined && item.senseBase !== 0)) return null;
  const seq = sequence(item.seq), reading = exampleReading(item.reading);
  if (!seq || !reading) return null;
  const senses = permitted(item.senses);
  if (item.senses != null && !senses) return null;
  let sense = item.sense ?? null;
  if (sense && typeof sense === 'object') {
    if ((sense.seq != null && sequence(sense.seq) !== seq) || !integer(sense.k) ||
        (sense.senseBase !== undefined && sense.senseBase !== 0)) return null;
    sense = sense.k;
  }
  if (sense !== null && (!integer(sense) || (senses && !senses.has(sense)))) return null;
  return { seq, reading, senses, sense };
}

function allowsForm(target, form) {
  if (target.forms != null) {
    if (typeof form !== 'string' || !form) return false;
    if (Array.isArray(target.forms)) return target.forms.includes(form);
    return typeof target.forms.has === 'function' && target.forms.has(form);
  }
  if (target.form == null) return true;
  return typeof form === 'string' && !!form && target.form === form;
}

/**
 * target and occurrence = {seq,reading,form?,senses?,sense?}. 'reading'
 * requires the exact reading. 'sense' additionally requires affirmative
 * occurrence-level and target-level sense evidence. 'alternate' is NEVER a
 * recall answer. It may only be exposed with its actual pronunciation.
 */
export function exampleFit(target, occurrence, purpose = 'example') {
  if (!['example', 'reading', 'sense'].includes(purpose)) return null;
  const t = evidence(target), o = evidence(occurrence);
  if (!t || !o || t.seq !== o.seq || !allowsForm(target, occurrence.form)) return null;
  if (t.sense !== null && t.sense !== o.sense) return null;
  if (purpose === 'sense' && (t.sense === null || o.sense === null)) return null;
  if (o.sense !== null && t.sense === null && !t.senses?.has(o.sense)) return null;
  if (o.sense === null && t.senses && (!o.senses || [...o.senses].some(k => !t.senses.has(k)))) return null;
  if (t.reading === o.reading) return 'exact';
  if (purpose !== 'example') return null;
  if (o.sense !== null && (t.sense === o.sense || t.senses?.has(o.sense))) return 'alternate';
  if (!t.senses || !o.senses || t.senses.size !== o.senses.size) return null;
  return [...t.senses].every(k => o.senses.has(k)) ? 'alternate' : null;
}

export function exampleIndexShard(form) {
  if (typeof form !== 'string' || !form) return -1;
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(form)) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  return hash & 15;
}
export function exampleIndexFile(form) {
  const shard = exampleIndexShard(form);
  return shard === -1 ? null : 'lex-' + String(shard).padStart(2, '0') + '.json';
}

function validBook(book) {
  return book?.v === 1 && typeof book.pin === 'string' && book.pin.length > 0 &&
    digestPattern.test(book.bankHash) && integer(book.shard) && book.shard < 16 &&
    integer(book.per) && book.per > 0 && integer(book.count) && book.count > 0 &&
    Array.isArray(book.packs) && book.packs.length === Math.ceil(book.count / book.per) &&
    book.packs.every(value => typeof value === 'string' && digestPattern.test(value));
}

// Extra homophones are negative evidence only. They never become spelling
// owners. A POS can exclude an exclusively bound competitor only where the
// packed category is incompatible with every legal role of that competitor.
// 動詞 may itself be auxiliary. 名詞 can include a dependent prefix/suffix.
// Mixed roles, inherited/absent tags and unfamiliar POS remain competitive.
const incompatible = Object.freeze({
  pref: ['感動詞', '動詞', '形容詞', '副詞', '接続詞'],
  suf: ['感動詞', '動詞', '形容詞', '副詞', '接続詞'],
  'aux-v': ['感動詞', '形容詞', '副詞', '接続詞'],
  'aux-adj': ['感動詞', '動詞', '副詞', '接続詞'],
  aux: ['感動詞', '副詞', '接続詞'],
});
export function exampleBoundRoles(tags) {
  if (!Array.isArray(tags) || !tags.length ||
      !tags.every(tag => typeof tag === 'string' && own(incompatible, tag))) return null;
  return [...new Set(tags)].sort();
}

export function exampleKanaUnambiguous(contenders, seq, pos) {
  if (!Array.isArray(contenders) || !sequence(seq)) return false;
  let remaining = 0;
  for (const row of contenders) {
    if (!Array.isArray(row) || row.length !== 2 || !sequence(row[0])) return false;
    const roles = exampleBoundRoles(row[1]);
    if (roles && roles.every(role => incompatible[role].includes(pos))) continue;
    if (row[0] !== seq) return false;
    remaining++;
  }
  return remaining === 1;
}

function ownerFor(book, form, query) {
  if (!validBook(book) || exampleIndexShard(form) !== book.shard || !own(book.owners, form) ||
      !Array.isArray(book.owners[form]) || !query || (query.form != null && query.form !== form) ||
      (query.pin != null && query.pin !== book.pin) || (query.bankHash != null && query.bankHash !== book.bankHash)) return null;
  const reading = exampleReading(query.reading);
  const seq = query.seq == null ? null : sequence(query.seq);
  if (!reading || seq === '') return null;
  const matches = book.owners[form].filter(row => Array.isArray(row) && row[1] === reading &&
    (seq === null || seq === row[0]));
  if (matches.length !== 1) return null;
  const row = matches[0], legal = permitted(row[2]);
  if (!legal || !sequence(row[0]) || !book.kanaBlocks) return null;
  if (seq === null && own(book.kanaBlocks, form) &&
      !exampleKanaUnambiguous(book.kanaBlocks[form], row[0], query.pos)) return null;
  const target = { ...query, form, seq: row[0], reading, senses: query.senses ?? row[2] };
  const t = evidence(target);
  if (!t || !t.senses || [...t.senses].some(k => !legal.has(k))) return null;
  return target;
}

/** Use this for a shelf target when the core page has no explicit sequence. */
export function exampleTarget(book, form, query) {
  return ownerFor(book, form, query);
}

/**
 * A requested word and a witnessed use are different inputs. An unreviewed
 * token supplies {reading, pos, embeddedNoun}. The reading is obtained from
 * that token, never borrowed from a search result or the word being taught.
 * Nominal clients must supply the actual adjacency check. For a separately
 * attested use only, pass proof: {seq,reading,sense?,senseBase?:0} after
 * checking its source binding. A bare top-level target cannot serve as proof.
 */
export function exampleEmbeddedNoun(pos, previousPos, nextPos) {
  return pos === '名詞' && previousPos === '名詞' && nextPos === '名詞';
}

// Shared by the offline builder (before a book exists) and the shelf below.
export function exampleOccurrenceDecision(options, contenders, observed) {
  const fail = reason => ({ owner: null, sense: null, reason });
  if (!observed || observed.seq != null || observed.sense != null || observed.senses != null ||
      observed.senseBase != null || observed.forms != null) return fail('target-as-occurrence');
  const reading = exampleReading(observed.reading);
  if (!reading) return fail('unproved-form-or-ruby');
  if (!Array.isArray(options) || !options.length) return fail('outside-pinned-lexicon');
  const matches = options.filter(candidate => Array.isArray(candidate) && candidate[1] === reading);
  if (!matches.length) return fail('unsupported-reading');
  const { proof, pos, embeddedNoun } = observed;
  if (proof != null) {
    if ((proof.action != null && proof.action !== 'confirm') || exampleReading(proof.reading) !== reading)
      return fail('contradictory-proof');
    const seq = sequence(proof.seq);
    const owner = matches.find(candidate => candidate[0] === seq);
    if (!owner) return fail('contradictory-proof');
    const identity = evidence({ seq, reading, senses: owner[2], sense: proof.sense, senseBase: proof.senseBase });
    if (!identity?.senses) return fail('contradictory-proof');
    return { owner, sense: identity.sense, reason: null };
  }
  if (matches.length !== 1 || options.some(candidate => !Array.isArray(candidate) || candidate[0] !== matches[0][0]))
    return fail('competing-entries');
  if (typeof pos !== 'string' || !pos.trim()) return fail('unproved-part-of-speech');
  if (contenders && !exampleKanaUnambiguous(contenders, matches[0][0], pos))
    return fail('competing-kana-or-bound-role');
  if (embeddedNoun === true || (pos === '名詞' && embeddedNoun !== false)) return fail('possible-name-or-compound');
  return { owner: matches[0], sense: null, reason: null };
}

export function exampleOccurrenceTarget(book, form, observed) {
  if (!validBook(book) || !observed || exampleIndexShard(form) !== book.shard ||
      !own(book.owners, form) || !book.kanaBlocks ||
      (observed.form != null && observed.form !== form) ||
      (observed.pin != null && observed.pin !== book.pin) ||
      (observed.bankHash != null && observed.bankHash !== book.bankHash) ||
      (observed.proof?.pin != null && observed.proof.pin !== book.pin)) return null;
  const contenders = own(book.kanaBlocks, form) ? book.kanaBlocks[form] : null;
  const { owner, sense } = exampleOccurrenceDecision(book.owners[form], contenders, observed);
  return owner ? ownerFor(book, form, { seq: owner[0], reading: owner[1], sense }) : null;
}

function sameSpelling(a, b) {
  if (a === b) return true;
  if (hasHan.test(a) && hasHan.test(b)) return a.match(/\p{Script=Han}/gu).join('') === b.match(/\p{Script=Han}/gu).join('');
  const ra = exampleReading(a);
  return !!ra && ra === exampleReading(b);
}

// Iterate all possible addresses. A consumer with the sentence pack must
// still check the actual token and source before counting a hit.
export function* exampleCandidates(book, form, query, purpose, fit) {
  if (!['exact','alternate'].includes(fit) || (fit === 'alternate' && purpose !== 'example')) return;
  const target = ownerFor(book, form, query);
  if (!target || !own(book.rows, form) || !Array.isArray(book.rows[form])) return [];
  for (const item of book.rows[form]) {
    if (!Array.isArray(item) || item.length !== 8) continue;
    const [sid, offset, base, seq, reading, senses, sense, source] = item;
    if (!integer(sid) || sid >= book.count || !integer(offset) ||
        typeof base !== 'string' || !base || !integer(source) || !permitted(senses) ||
        (sense !== null && !integer(sense)) || !sequence(seq) || !exampleReading(reading)) continue;
    const owner = book.owners[form].find(o => Array.isArray(o) && o[0] === seq && o[1] === reading);
    const legal = permitted(owner?.[2]);
    if (!legal || senses.some(k => !legal.has(k))) continue;
    const hit = { sid, offset, form: base, seq, reading, senses, sense, source };
    // Alias rows come from the same entry with the same permitted spelling.
    // An explicit caller-owned form set may further restrict them.
    const accepted = target.forms == null && sameSpelling(form, base) ? { ...target, form: base } : target;
    if (exampleFit(accepted, hit, purpose) !== fit) continue;
    yield { ...hit, fit };
  }
}

// The small in-memory shortlist API is for consumers of the index only.
function collect(book, form, query, purpose, cap, fit) {
  if (!integer(cap) || cap === 0) return [];
  const hits = [], seen = new Set();
  for (const item of exampleCandidates(book, form, query, purpose, fit)) {
    if (seen.has(item.sid)) continue;
    seen.add(item.sid);
    hits.push(item);
    if (hits.length >= Math.min(cap, fit === 'alternate' ? 2 : 6)) break;
  }
  return hits;
}

export function exampleHits(book, form, target, purpose = 'example', cap = 6) {
  return collect(book, form, target, purpose, cap, 'exact');
}

export function exampleAlternates(book, form, target, cap = 2) {
  return collect(book, form, target, 'example', cap, 'alternate');
}

// A packed kana reading and the ruby calculated from it are ONE witness.
// Return the dictionary reading only for direct forms or bounded kana-ending
// alignment. A caller must still check it against the entry restrictions.
export function exampleLemma(token) {
  if (!Array.isArray(token) || token.length !== 6) return '';
  const [surface, base, raw, content, pos, pairs] = token;
  if (content !== 1 || typeof surface !== 'string' || !surface || typeof base !== 'string' || !base ||
      !Array.isArray(pairs) || !pairs.length) return '';
  const reading = exampleReading(raw);
  if (!reading) return '';
  let text = '', spoken = '';
  for (const part of pairs) {
    if (!Array.isArray(part) || ![1, 2].includes(part.length) || typeof part[0] !== 'string' || !part[0]) return '';
    if (part.length === 2 && !exampleReading(part[1])) return '';
    text += part[0];
    spoken += part[1] ?? part[0];
  }
  if (text !== surface || exampleReading(spoken) !== reading) return '';
  if (surface === base) return reading;
  if (pos !== '動詞' && pos !== '形容詞') return '';
  const left = [...surface], right = [...base];
  let i = 0;
  while (i < left.length && i < right.length && left[i] === right[i]) i += 1;
  if (!i) return '';
  const a = left.slice(i).join(''), b = right.slice(i).join('');
  if ((a && !exampleReading(a)) || (b && !exampleReading(b))) return '';
  const suffix = exampleReading(a);
  if (!reading.endsWith(suffix) || reading.length <= suffix.length) return '';
  return reading.slice(0, reading.length - suffix.length) + exampleReading(b);
}

// Check once when caching each requested sentence pack. Supply the app's
// sha256(text) helper. Do not hash per result or mutate the raw packed rows.
export function examplePackMatches(book, shard, rows, sha256) {
  if (!validBook(book) || !integer(shard) || shard >= book.packs.length ||
      !Array.isArray(rows) || rows.length !== Math.min(book.per, book.count - book.per * shard) ||
      typeof sha256 !== 'function') return false;
  return sha256(JSON.stringify(rows)) === book.packs[shard];
}
export function exampleRowMatches(hit, row) {
  if (!hit || !integer(hit.offset) || !Array.isArray(row?.[0]) || hit.source !== row[2]) return false;
  const token = row[0][hit.offset];
  return !!token && token[1] === hit.form && !!hit.reading && exampleLemma(token) === hit.reading;
}

// Every source names whom to credit. A licence is required, except for the
// bank's own original sentences: no licence and no outside address.
export function exampleSourceCredited(source) {
  return typeof source?.attribution === 'string' && !!source.attribution.trim() &&
    typeof source.licence === 'string' && (!!source.licence.trim() || (source.licence === '' && !source.url));
}

// Pin the compact, UTF-8 manifest in the installed code. A new reviewed index
// requires a new trusted value; never obtain it from the same fetch as the data.
export const EXAMPLE_MANIFEST_SHA256 = '68a0ba968fbc2bdc8ee530709d39d133d5ebc699ad6603a5c89bc48525f2b0ed';
const verifiedExampleManifests = new WeakSet();

function immutableJSON(value) {
  if (!value || typeof value !== 'object') return value;
  for (const key of Object.keys(value)) immutableJSON(value[key]);
  return Object.freeze(value);
}

// Pass response.text() directly. Verify before parsing. Supplying a different
// digest is only for an independently pinned build or an isolated fixture.
export function readExampleManifest(text, sha256, expected = EXAMPLE_MANIFEST_SHA256) {
  try {
    if (typeof text !== 'string' || text.length > 32768 || !digestPattern.test(expected) ||
        typeof sha256 !== 'function' || sha256(text) !== expected) return null;
    const data = JSON.parse(text);
    if (data.evidenceVersion !== 2 || !validBook({ ...data, shard: 0 }) || !Array.isArray(data.files) || data.files.length !== 16 ||
        !Array.isArray(data.sources) || !data.sources.length || !data.sources.every(exampleSourceCredited) ||
        !data.files.every((row, i) => row?.file === 'lex-' + String(i).padStart(2, '0') + '.json' &&
          integer(row.bytes) && row.bytes > 0 && digestPattern.test(row.sha256))) return null;
    const manifest = immutableJSON(data);
    verifiedExampleManifests.add(manifest);
    return manifest;
  } catch { return null; }
}

// One requested word, one verified shard, cached by the caller. A digest
// mismatch is a closed result; never fall back to unscreened spelling links.
export function readExampleIndex(text, manifest, form, sha256) {
  try {
    if (!verifiedExampleManifests.has(manifest) || typeof text !== 'string' || typeof sha256 !== 'function') return null;
    const index = exampleIndexShard(form);
    const expected = manifest.files[index];
    if (!expected || text.length > expected.bytes || new TextEncoder().encode(text).length !== expected.bytes ||
        sha256(text) !== expected.sha256) return null;
    const data = JSON.parse(text);
    if (!validBook(data) || data.shard !== index || data.pin !== manifest.pin || data.bankHash !== manifest.bankHash ||
        data.count !== manifest.count || data.per !== manifest.per ||
        !data.packs.every((digest, i) => digest === manifest.packs[i]) ||
        !data.kanaBlocks || Array.isArray(data.kanaBlocks) || typeof data.kanaBlocks !== 'object' ||
        !data.owners || !data.rows || Array.isArray(data.owners) || Array.isArray(data.rows) ||
        typeof data.owners !== 'object' || typeof data.rows !== 'object') return null;
    return immutableJSON(data);
  } catch { return null; }
}
