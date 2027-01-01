/**
 * Static article links. No fetch, storage, rendering, speech or browser globals.
 * The caller pins the publisher's manifest and supplies the authenticated bank
 * owner book for this spelling. Neither a bank sentence nor a warm article is
 * required. Preserve *all* source addresses until after evidence is checked.
 */
import { exampleEmbeddedNoun, exampleFit, exampleLemma, exampleOccurrenceTarget, exampleReading, exampleTarget } from './example-evidence.mjs';

export const SHELF_POOLS = Object.freeze(['original', 'proprietary_safe', 'share_alike']);
export const SHELF_SHARDS = 32;
export const SHELF_MANIFEST = 'articles/shelf-links.json';
const digest = value => typeof value === 'string' && /^[0-9a-f]{64}$/u.test(value);
const uint = value => Number.isSafeInteger(value) && value >= 0;
const text = value => typeof value === 'string' && !!value.trim();
const sequence = value => {
  if (Number.isSafeInteger(value)) value = String(value);
  return typeof value === 'string' && /^[1-9][0-9]*$/u.test(value) ? value : '';
};
const idPattern = /^[a-z0-9][a-z0-9:_-]*$/u;
const sources = [
  ['bunki-original-reading-catalog', 'bunki-wp9b-reading-catalog', 'bunki-v11-reading-catalog'],
  ['ja.wikinews', 'aozorabunko-clean', 'env.go.jp', 'mhlw.go.jp', 'gov-online.go.jp',
    'kantei.go.jp', 'jp.globalvoices.org', 'bunki-v11-historical', 'mext.go.jp/sports', 'mext.go.jp'],
  ['ja.wikipedia'],
];

// This allowlist complements (never replaces) current library visibility.
// Only the two packaged catalogs are authors of source addresses.
const restricted = row => !!(row?.private || row?.imported || row?.personal || row?.personalHost || row?.userGenerated);
export function shelfArticleAllowed(row, archive) {
  if (!row || restricted(row) || row.libraryCandidate || row.hidden || row.published === false || typeof archive !== 'boolean' || !text(row.id) || !idPattern.test(row.id) ||
      !text(row.file) || !/^(archive\/)?[a-z0-9][a-z0-9_-]*\.json$/u.test(row.file) ||
      row.file.startsWith('archive/') !== archive || (archive && row.source !== 'ja.wikinews') ||
      !sources[SHELF_POOLS.indexOf(row.pool)]?.includes(row.source) ||
      !text(row.licence) || !text(row.attribution) || !text(row.title)) return false;
  return true;
}

// A stamp binds attribution, article identity, actual text, token boundaries,
// readings, lexical evidence and paragraph breaks. Never hash display-only
// translation data or the mutable UI fields on a loaded article.
export function shelfArticleMaterial(p) {
  return JSON.stringify([p.id, p.file, p.pool, p.source, p.licence, p.attribution, p.url || '',
    p.title, p.text, p.paras ?? null, p.tokens.map(t =>
      [t.s, t.b, t.r, t.p, t.c, t.f?.map(pair => [pair.t, pair.r]), t.seq, t.sense, t.senseBase])]);
}

export function shelfHashShard(form) {
  if (!text(form)) return -1;
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(form)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h & (SHELF_SHARDS - 1);
}
export function shelfFile(pool, shard) {
  return SHELF_POOLS.includes(pool) && uint(shard) && shard < SHELF_SHARDS
    ? pool + '/shelf-links/' + String(shard).padStart(2, '0') + '.json' : null;
}
export function shelfIndexFile(pool, form) {
  return shelfFile(pool, shelfHashShard(form));
}

// The reader, ownSentenceExample and alignEnglish use exactly these boundaries.
export const shelfEnd = token => !!token?.s && '。！？'.includes(token.s);

function lemma(t) {
  if (t?.c !== true || !text(t.s) || !text(t.b)) return '';
  if (t.f == null) return t.s === t.b ? exampleReading(t.r) : '';
  if (!Array.isArray(t.f) || t.f.some(part => !part || !text(part.t))) return '';
  return exampleLemma([t.s, t.b, t.r, 1, t.p,
    t.f.map(part => part.r == null ? [part.t] : [part.t, part.r])]);
}

// [lemma reading, explicit entry, zero-based sense, status, POS, noun run]. An empty reading
// or a withheld status preserves coverage without authorizing a display hit.
// An untagged occurrence must resolve *independently* of the requested entry.
export function shelfWitness(t, sidecar = null, prev = null, next = null) {
  const reading = lemma(t);
  const pos = text(t.p) ? t.p : null;
  const embedded = Number(exampleEmbeddedNoun(pos, prev?.p, next?.p));
  const fail = why => [reading, null, null, why, pos, embedded];
  if (t.senseBase != null && t.senseBase !== 0) return fail('conflict');
  const seqs = [t.seq], senses = [];
  if (t.sense != null) {
    if (uint(t.sense)) senses.push(t.sense);
    else if (typeof t.sense === 'object' && uint(t.sense.k) &&
             (t.sense.senseBase == null || t.sense.senseBase === 0)) {
      seqs.push(t.sense.seq);
      senses.push(t.sense.k);
    } else return fail('conflict');
  }
  if (sidecar !== null) {
    if (!Array.isArray(sidecar)) return fail('conflict');
    if (sidecar[0] === 'name' || sidecar[0] === 'reading') return fail(sidecar[0]);
    if (![3, 4].includes(sidecar.length) || !sequence(sidecar[0]) || !uint(sidecar[1]) ||
        !text(sidecar[2]) || (sidecar.length === 4 && !uint(sidecar[3]))) return fail('conflict');
    seqs.push(sidecar[0]);
    senses.push(sidecar[1]);
  }
  const ids = new Set(seqs.filter(v => v != null).map(sequence));
  if (ids.size > 1 || ids.has('') || new Set(senses).size > 1 || (senses.length && !ids.size)) return fail('conflict');
  return [reading, [...ids][0] ?? null, senses[0] ?? null, sidecar ? 'sidecar' : 'token', pos, embedded];
}

function sameWitness(actual, hit) {
  const [reading, seq, sense, status] = shelfWitness(actual);
  return status === 'token' && reading === hit.reading &&
    (hit.evidence === 'sidecar'
      ? (seq === null || seq === hit.seq) && (sense === null || sense === hit.sense)
      : seq === hit.explicitSeq && sense === hit.sense);
}

const allowed = (eligible, hit) => {
  try { return eligible(hit.passage, { pool: hit.pool, archive: hit.archive }) === true; }
  catch { return false; }
};

function selected(hit, preferred) {
  return hit.passage === preferred?.passage && hit.index === preferred.index;
}

// Buckets and the manifest here have passed the pinned digest checks below.
// The internal collector deliberately has no output cap or sentence dedupe.
function collect(manifest, bins, opts, target) {
  const { book, form, fit, purpose, preferred, eligible } = opts;
  const hits = [];
  for (let poolId = 0; poolId < bins.length; poolId++) {
    const bin = bins[poolId], pool = SHELF_POOLS[poolId];
    if (!bin || bin.v !== 1 || bin.pool !== pool || bin.shard !== shelfHashShard(form) ||
        bin.pin !== manifest.pin || !bin.rows || !Object.hasOwn(bin.rows, form)) continue;
    const entries = bin.rows[form];
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) {
      if (!Array.isArray(entry) || entry.length !== 7) continue;
      const [reading, explicitSeq, sense, evidence, pos, embedded, refs] = entry;
      if (!['token', 'sidecar'].includes(evidence) || !reading || exampleReading(reading) !== reading ||
          (explicitSeq !== null && sequence(explicitSeq) !== explicitSeq) ||
          (sense !== null && (!uint(sense) || !explicitSeq)) || (evidence === 'sidecar' && sense === null) ||
          ![0, 1].includes(embedded) || !Array.isArray(refs) || refs.length % 3 !== 0) continue;
      // Never inject target.seq when the article didn't establish a sequence.
      const occurrence = { reading, pos, embeddedNoun: !!embedded };
      if (explicitSeq !== null) occurrence.proof = { seq: explicitSeq, reading, senseBase: 0,
        ...(sense === null ? {} : { sense }) };
      const owner = exampleOccurrenceTarget(book, form, occurrence);
      if (!owner || exampleFit(target, owner, purpose) !== fit) continue;
      for (let i = 0; i < refs.length; i += 3) {
        const doc = refs[i], start = refs[i + 1], offset = refs[i + 2];
        if (![doc, start, offset, start + offset].every(uint)) continue;
        const row = manifest.docs[doc];
        if (!Array.isArray(row) || row.length !== 4 || row[1] !== poolId ||
            ![0, 1].includes(row[2]) || !digest(row[3]) || !text(row[0]) || !idPattern.test(row[0])) continue;
        const hit = { passage: row[0], pool, archive: !!row[2], doc, start, offset, index: start + offset,
          form, reading, seq: owner.seq, explicitSeq, sense, evidence, fit };
        if (allowed(eligible, hit)) hits.push(hit);
      }
    }
  }
  return hits.sort((a, b) => Number(selected(b, preferred)) - Number(selected(a, preferred)) ||
    a.doc - b.doc || a.index - b.index);
}

function sourceRow(p, hit) {
  const { start, index, form } = hit;
  if (!shelfArticleAllowed(p, hit.archive) || p.id !== hit.passage || p.pool !== hit.pool ||
      !Array.isArray(p.tokens) || index >= p.tokens.length ||
      (start > 0 && !shelfEnd(p.tokens[start - 1]))) return null;
  const t = p.tokens[index];
  if (t?.c !== true || t.b !== form || !sameWitness(t, hit)) return null;
  let end = start;
  while (end < p.tokens.length) {
    if (shelfEnd(p.tokens[end++])) break;
  }
  if (index >= end) return null;
  // The sealed address counts from the preceding stop. Narrow the displayed
  // text only after verifying that original address and the exact occurrence.
  let first = start;
  if (Array.isArray(p.paras)) {
    for (const boundary of p.paras) {
      if (!uint(boundary)) continue;
      if (boundary <= index) first = Math.max(first, boundary);
      else end = Math.min(end, boundary);
    }
  }
  const { doc, explicitSeq, ...row } = hit;
  return { ...row, start: first, offset: index - first, tokens: p.tokens.slice(first, end) };
}

async function pinned(path, expected, { loadShard, sha256, signal }) {
  if (!digest(expected) || signal?.aborted) return null;
  try {
    const data = await loadShard(path, { signal });
    if (!data || signal?.aborted) return null;
    const raw = typeof data === 'string' ? data : JSON.stringify(data);
    if (sha256(raw) !== expected) return null;
    // A caller can cache the raw string. Do not retain its mutable objects.
    return JSON.parse(raw);
  } catch { return null; }
}

// No caps before evidence and live eligibility. The second budget prevents
// a very common word with missing bodies from causing a corpus-wide fetch.
export async function findShelfExamples(options = {}) {
  const { personalHost, form, query, book, manifestSha256, loadShard, loadArticle, eligible, sha256,
    signal, cap = 6, fit = 'exact', purpose = 'example' } = options;
  if (personalHost !== false || signal?.aborted || !text(form) || !query || !book ||
      restricted(query) || restricted(options.preferred) ||
      !uint(cap) || !cap || cap > 12 ||
      !['example', 'reading', 'sense'].includes(purpose) || !['exact', 'alternate'].includes(fit) ||
      (fit === 'alternate' && purpose !== 'example') ||
      [loadShard, loadArticle, eligible, sha256].some(f => typeof f !== 'function')) return [];
  const target = exampleTarget(book, form, query);
  if (!target || (purpose === 'sense' && target.sense == null)) return [];
  const manifest = await pinned(SHELF_MANIFEST, manifestSha256, options);
  if (signal?.aborted || manifest?.v !== 1 || manifest.pin !== book.pin ||
      manifest.shards !== SHELF_SHARDS || !Array.isArray(manifest.docs) || !Array.isArray(manifest.hashes)) return [];
  const shard = shelfHashShard(form);
  const bins = await Promise.all(SHELF_POOLS.map((pool, i) =>
    pinned(shelfFile(pool, shard), manifest.hashes[i]?.[shard], options)));
  if (signal?.aborted) return [];
  const hits = collect(manifest, bins, { ...options, fit, purpose }, target);
  const incomplete = () => options.onIncomplete?.();
  // The reader replaces film codes with Japanese captions at the same token
  // offsets. Verify the indexed text and tokens, keeping the live catalogue's
  // identity, attribution and paragraph breaks. Return only displayed rows.
  const matchesIndex = (article, doc) => {
    const body = options.indexedBody ? options.indexedBody(article) : article;
    if (!body || body.id !== article.id || body.tokens.length !== article.tokens.length) return false;
    const source = body === article ? article : { ...article, text: body.text, tokens: body.tokens };
    return sha256(shelfArticleMaterial(source)) === manifest.docs[doc][3];
  };
  const loaded = new Map(), shown = new Set(), out = [];
  const maxLoads = Math.min(16, Math.max(4, cap * 2));
  for (const hit of hits) {
    if (signal?.aborted) return [];
    if (!allowed(eligible, hit)) continue;
    if (!loaded.has(hit.doc)) {
      if (loaded.size >= maxLoads) { incomplete(); continue; }
      let verified = null;
      try {
        const p = await loadArticle(hit.passage, { pool: hit.pool, archive: hit.archive, signal });
        if (signal?.aborted) return [];
        if (allowed(eligible, hit) && shelfArticleAllowed(p, hit.archive) &&
            p.id === hit.passage && p.pool === hit.pool && text(p.text) && Array.isArray(p.tokens) &&
            matchesIndex(p, hit.doc)) verified = p;
      } catch { /* Unavailable locally. A following hit can still be useful. */ }
      if (!verified) incomplete();
      loaded.set(hit.doc, verified);
    }
    const row = sourceRow(loaded.get(hit.doc), hit);
    if (!row || !allowed(eligible, hit)) { incomplete(); continue; }
    const key = hit.doc + ':' + row.start;
    if (shown.has(key)) continue;
    if (options.accept && !options.accept({passage:hit.passage, index:hit.index})) continue;
    out.push(hit);
    shown.add(key);
    if (out.length === cap) break;
  }
  if (signal?.aborted) return [];
  // Another body may have arrived while awaiting the next article. Re-check
  // retained references at handoff, once per selected document.
  const same = new Set(), result = [];
  for (const hit of out) {
    if (!allowed(eligible, hit)) { incomplete(); continue; }
    const p = loaded.get(hit.doc);
    try {
      if (!shelfArticleAllowed(p, hit.archive)) { incomplete(); continue; }
      if (!same.has(hit.doc) && !matchesIndex(p, hit.doc)) { incomplete(); continue; }
      same.add(hit.doc);
      const row = sourceRow(p, hit);
      if (row) result.push(row);
      else incomplete();
    } catch { incomplete(); }
  }
  return signal?.aborted ? [] : result;
}
