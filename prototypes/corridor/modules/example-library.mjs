// One address for a printed word, its attested reading, and optional dictionary
// sense. A lookup never writes to the learner record or changes article tokens.
import { sha256 } from './nihongo-speech/schema/event.mjs';
import {
  EXAMPLE_MANIFEST_SHA256, exampleIndexFile, exampleTarget, exampleCandidates,
  exampleReading, examplePackMatches, exampleRowMatches, readExampleManifest, readExampleIndex,
} from './example-evidence.mjs';
import { SHELF_MANIFEST, SHELF_POOLS, shelfArticleAllowed, shelfArticleMaterial, shelfHashShard, findShelfExamples, shelfIndexFile } from './shelf-evidence.mjs';

const SHELF_SHA = '29f7a5a534ab4bae891f15a60a8ea10da0b6a780fc8f2c2e9e1d78a30ce65994';
const ROOT = 'share_alike/example-links/';
const BANK = 'proprietary_safe/examples/';
const copy = value => JSON.parse(JSON.stringify(value));
const unavailable = () => ({ exact: [], alternate: [], complete: false });
const digest = async raw => {
  if (!globalThis.crypto?.subtle) return sha256(raw);
  const bytes = new TextEncoder().encode(raw);
  const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
};
const privateSource = value => value?.private || value?.personal || value?.personalHost ||
  value?.userGenerated || value?.imported || value?.libraryCandidate;
const canonical = n => Number.isSafeInteger(n) && n >= 0;
function request(input) {
  if (!input || privateSource(input) || privateSource(input.preferred) || privateSource(input.sense) ||
      typeof input.form !== 'string' || !input.form.trim() || !exampleReading(input.reading) ||
      !['example', 'reading', 'sense'].includes(input.purpose ?? 'example')) return null;
  const { form, pos, preferred } = input;
  const sense = input.sense?.k ?? input.sense;
  const rawId = input.seq ?? input.sense?.seq;
  if ((rawId != null && typeof rawId !== 'string' && !Number.isSafeInteger(rawId)) ||
      (rawId != null && !/^[1-9][0-9]*$/u.test(String(rawId))) ||
      (input.sense?.seq != null && String(input.sense.seq) !== String(rawId)) ||
      (input.senseBase != null && input.senseBase !== 0) ||
      (input.sense?.senseBase != null && input.sense.senseBase !== 0) ||
      (sense != null && !canonical(sense)) || (input.purpose === 'sense' && sense == null)) return null;
  const query = { form, reading: exampleReading(input.reading), seq: rawId == null ? null : String(rawId),
    sense: sense ?? null, pos: typeof pos === 'string' ? pos : null };
  const address = typeof preferred?.passage === 'string' && canonical(preferred.index)
    ? { passage: preferred.passage, index: preferred.index } : null;
  return { query, preferred: address, purpose: input.purpose ?? 'example' };
}
export function exampleRequestKey(input) {
  const r = request(input);
  return r ? JSON.stringify(r) : null;
}

// Bounded, single-flight package cache. A rejected or corrupted response
// cannot replace a good file or stick as "there are no sentences".
function cache(limit) {
  const jobs = new Map();
  return (key, work) => {
    const job = jobs.get(key) || Promise.resolve().then(work);
    jobs.delete(key);
    jobs.set(key, job);
    if (jobs.size > limit) jobs.delete(jobs.keys().next().value);
    job.catch(() => { if (jobs.get(key) === job) jobs.delete(key); });
    return job;
  };
}
function checked(value) {
  if (value == null || value === false) throw new Error('Unverified examples');
  return value;
}
const sameRaw = (raw, seal) => value => value === raw ? seal : sha256(value);

// Package descriptors are trusted host inputs. Query data never selects a
// manifest, digest, path, lesson, provider or local record.
export function createExampleLibrary({
  loadText, eligible, loadArticle, indexedBody, label, creditLabel, inflate,
  permitted, beginShelf, translate, allowToken = () => true,
}, { owners = EXAMPLE_MANIFEST_SHA256, shelf = SHELF_SHA } = {}) {
  const indexes = cache(5), sets = cache(4), printed = cache(15), header = cache(2);
  const manifest = () => header(ROOT, async () => {
    const raw = await loadText(ROOT + 'lex-manifest.json');
    return checked(readExampleManifest(raw, sha256, owners));
  });
  const index = (form, source) => {
    const file = checked(exampleIndexFile(form));
    return indexes(file, async () => {
      const raw = await loadText(ROOT + file);
      return checked(readExampleIndex(raw, source, form, sameRaw(raw, await digest(raw))));
    });
  };
  const pack = (book, n) => sets(n, async () => {
    const name = 's-' + String(n).padStart(2, '0') + '.json';
    const raw = await loadText(BANK + name);
    const rows = JSON.parse(raw);
    const canonicalText = JSON.stringify(rows);
    checked(examplePackMatches(book, n, rows, sameRaw(canonicalText, await digest(canonicalText))));
    return rows;
  });
  const readPrint = (file, seal) => printed(file, async () => {
    const raw = await loadText(file);
    checked(typeof raw === 'string' && await digest(raw) === seal);
    return raw;
  });
  async function resolve(input, { signal } = {}) {
    const r = request(input);
    if (!r || signal?.aborted || permitted() !== true) return unavailable();
    const { query, purpose, preferred } = r, { form } = query;
    const activeRequest = JSON.stringify(r);
    const live = () => !signal?.aborted && permitted() === true && exampleRequestKey(input) === activeRequest;
    let complete = true;
    const recover = () => { complete = false; return []; };
    try {
      const source = await manifest();
      if (!live()) return unavailable();
      const book = await index(form, source);
      if (!live()) return unavailable();
      const target = exampleTarget(book, form, query);
      if (!target) return { exact: [], alternate: [], complete: true };
      const visible = (id, {pool, archive}) => live() && eligible(id, {pool, archive}) === true;
      const seenSheets = new Map();
      const articles = async () => {
        // Verify the four lookup files once. Only their hashes may select
        // a source body. No learner text is interpolated into a fetch.
        const headerText = await readPrint(SHELF_MANIFEST, shelf);
        const listing = JSON.parse(headerText);
        const pages = new Map([[SHELF_MANIFEST, headerText]]);
        const seals = new Map([[headerText, shelf]]);
        const paths = SHELF_POOLS.map(pool => shelfIndexFile(pool, form));
        await Promise.all(paths.map(async (file, i) => {
          const seal = listing.hashes[i][shelfHashShard(form)];
          try {
            if (!live()) return;
            const text = await readPrint(file, seal);
            pages.set(file, text); seals.set(text, seal);
          } catch { complete = false; }
        }));
        if (!live()) return [];
        if (beginShelf) {
          try { if (await beginShelf() === false) complete = false; }
          catch { complete = false; } // available titles can still be verified
        }
        if (!live()) return [];
        const rows = await findShelfExamples({
          personalHost: false, book, query, form, preferred, purpose, signal, cap: 6,
          eligible: visible, manifestSha256: shelf, indexedBody,
          onIncomplete() { complete = false; },
          accept(hit) {
            const page = seenSheets.get(hit.passage);
            if (!page) return false;
            // The host can compute a span plan once per article. Neither its
            // rows nor any mutable nested field points into the reader.
            page.planTokens ||= copy(page.article.tokens);
            return allowToken(page.planTokens, hit.index, hit.passage) === true;
          },
          loadShard: file => pages.get(file), sha256: text => seals.get(text) || sha256(text),
          async loadArticle(id, options) {
            if (!visible(id, options)) return null;
            try {
              const article = checked(await loadArticle(id, options));
              seenSheets.set(id, { article, material: shelfArticleMaterial(article) });
              return article;
            } catch { complete = false; return null; }
          },
        });
        const out = [];
        for (const hit of rows) {
          const article = seenSheets.get(hit.passage)?.article;
          if (!article || !visible(hit.passage, hit) || !shelfArticleAllowed(article,hit.archive)) {
            complete = false;
            continue;
          }
          out.push({ ...hit, tokens:copy(hit.tokens), targetOffset:hit.offset, target:hit.form, source:label({ title:article.title, sourceLabel:article.sourceLabel, id:article.id }) });
        }
        return out;
      };
      // Four full packs may remain warm across lookups. Independently,
      // retain just the relevant rows per requested file for this visit,
      // including a failed read. Interleaving does not trigger a reload.
      const portions = new Map();
      async function bankRow(hit) {
        const n = Math.floor(hit.sid / book.per);
        if (!portions.has(n)) {
          if (portions.size >= 12) { complete = false; return null; }
          const part = new Map();
          portions.set(n,part);
          try {
            const group = await pack(book,n);
            if (!live()) return null;
            for (const ref of book.rows[form]) {
              const sid = ref?.[0];
              if (canonical(sid) && Math.floor(sid / book.per) === n) part.set(sid,group[sid % book.per]);
            }
          } catch { complete = false; return null; }
        }
        if (!live()) return null;
        const row = portions.get(n).get(hit.sid);
        if (!exampleRowMatches(hit, row)) { complete = false; return null; }
        const tokens = copy(row[0]).map(inflate);
        if (!tokens.every((t,i) => t?.s === row[0][i][0] && t?.b === row[0][i][1] && t?.r === row[0][i][2])) {
          complete = false;
          return null;
        }
        if (allowToken(copy(tokens), hit.offset) !== true) return null;
        const src = source.sources[hit.source];
        if (!src) { complete = false; return null; }
        let en = row[1] || '';
        if (!en && translate) {
          try { en = await translate(hit.sid, copy(row), copy(src)); } catch { complete = false; }
        }
        if (!live()) return null;
        return {
          ...hit, tokens, bank:true, en:en || '', translated:!!en && !row[1],
          targetOffset:hit.offset, target:hit.form, sourceIndex:hit.source, source:creditLabel(copy(src)),
          credit:{ attribution:src.attribution, licence:src.licence || '', url:src.url || '' },
        };
      }
      const key = row => JSON.stringify([row.tokens.map(t => t.s).join(''), row.reading]);
      async function readRows(fit, count) {
        const out = [], accepted = new Set(), phrases = new Set();
        // A damaged offset or an unsupported date span cannot consume a
        // sentence slot. Bound the actual package reads separately.
        for (const hit of exampleCandidates(book,form,target,purpose,fit)) {
          if (!live()) return [];
          if (accepted.has(hit.sid)) continue;
          try {
            const row = await bankRow(hit);
            if (!row) continue;
            const identity = key(row);
            if (phrases.has(identity)) continue;
            accepted.add(hit.sid);
            phrases.add(identity);
            out.push(row);
            if (out.length === count) break;
          } catch { complete = false; }
        }
        return out;
      }
      const [lines, bank] = await Promise.all([articles().catch(recover), readRows('exact',6)]);
      if (!live()) return unavailable();
      const other = purpose === 'example' ? await readRows('alternate',2) : [];
      if (!live()) return unavailable();
      const distinctKeys = new Set();
      const distinct = row => {
        const identity = key(row);
        if (distinctKeys.has(identity)) return false;
        distinctKeys.add(identity);
        return true;
      };
      // Articles are mutable while an earlier lookup is waiting for
      // translation. Validate policy, body and every retained reference
      // after the last await. Equal replacements with intact content are OK.
      const stable = new Set();
      const fromShelf = lines.filter(row => {
        const { article, material } = seenSheets.get(row.passage);
        if (!visible(row.passage,row) || !shelfArticleAllowed(article,row.archive)) {
          complete = false;
          return false;
        }
        if (!stable.has(article)) {
          if (material !== shelfArticleMaterial(article)) { complete = false; return false; }
          stable.add(article);
        }
        if (JSON.stringify(article.tokens.slice(row.start,row.start+row.tokens.length)) !== JSON.stringify(row.tokens)) {
          complete = false;
          return false;
        }
        return true;
      }).filter(distinct);
      if (!live()) return unavailable();
      return { exact:[...fromShelf,...bank.filter(distinct)], alternate:other.filter(distinct), complete };
    } catch { return unavailable(); }
  }
  return Object.freeze({ resolve });
}
