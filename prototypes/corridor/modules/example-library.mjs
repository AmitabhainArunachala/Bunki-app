// One address for a printed word, its attested reading, and optional dictionary
// sense. A lookup never writes to the learner record or changes article tokens.
import { sha256 } from './nihongo-speech/schema/event.mjs';
import {
  EXAMPLE_MANIFEST_SHA256, exampleIndexFile, exampleTarget, exampleCandidates,
  exampleReading, examplePackMatches, exampleRowMatches, readExampleManifest, readExampleIndex,
} from './example-evidence.mjs';
import { SHELF_MANIFEST, SHELF_POOLS, shelfArticleAllowed, shelfArticleMaterial, shelfHashShard, shelfEnd, shelfWitness, findShelfExamples, shelfIndexFile } from './shelf-evidence.mjs';
import { calendarPlan, calendarAllowsWord } from './calendar-context.mjs';

const SHELF_SHA = '73903bfcafbb6064f2e055789645c6aa32612cd81c91fc12bad590c95daaafe6';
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
  loadText, eligible, loadArticle, label, creditLabel, inflate,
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
          eligible: visible, manifestSha256: shelf,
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

const text = s => typeof s === 'string' && s.trim() && !/[\uD800-\uDFFF]/u.test(s);
const gap = s => s !== undefined && /[ \t\r\n　]/u.test(s);
const only = (rows, id) => {
  const r = rows.filter(a => a?.id === id);
  return r.length === 1 ? r[0] : null;
};

// q = keep[at], BEFORE skip and study-level sorting. The caller also compares the actual painted
// term, ruby, highlighted surface, source and sentence on each live caption check.
function sourceMark(C, { wi, q, si, form, reading, seq = null }, skip = []) {
  const ids = C?.wordSent?.[wi], marks = C?.wordSentAt?.[wi], m = marks?.[q];
  const row = C?.sentences?.[si], ai = row?.[0], sentence = row?.[1], article = C?.articles?.[ai];
  if (![wi,q,si,ai].every(canonical) || ![form,reading,sentence,article?.[0],article?.[1]].every(text) ||
      !Array.isArray(ids) || ids[q] !== si || new Set(ids).size !== ids.length ||
      !Array.isArray(skip) || skip.includes(si) || !Array.isArray(marks) || marks.length !== ids.length ||
      !Array.isArray(m) || m.length !== 2 || !canonical(m[0]) || !canonical(m[1]) || !m[1] ||
      !Array.isArray(article) || C.articles.filter(a => a?.[0] === article[0]).length !== 1) return null;
  const chars = [...sentence]; // Python counted code points, both UI and reader use UTF-16.
  if (m[0] + m[1] > chars.length) return null;
  const from = chars.slice(0,m[0]).join('').length;
  const surface = chars.slice(m[0],m[0]+m[1]).join('');
  if (!text(surface)) return null;
  return Object.freeze({wi,q,si,ai,form,reading,seq,passage:article[0],title:article[1],
    sentence,from,to:from+surface.length,surface});
}

function locateSkyMark(mark,p) {
  if (!mark || p?.id !== mark.passage || p.title !== mark.title || !text(p.text) ||
      !Array.isArray(p.tokens)) return null;
  const at = p.text.indexOf(mark.sentence);
  if (at < 0 || p.text.indexOf(mark.sentence,at+1) >= 0) return null;
  const start = at + mark.from, end = at + mark.to;
  let offset = 0, index = -1;
  for (let i=0;i<p.tokens.length;i++) {
    const s = p.tokens[i]?.s;
    if (typeof s !== 'string' || !s || /[\uD800-\uDFFF]/u.test(s)) return null;
    if (!p.text.startsWith(s,offset)) {
      while (gap(p.text[offset])) offset++;
      if (!p.text.startsWith(s,offset)) return null;
    }
    if (offset === start && offset+s.length === end) index = i;
    offset += s.length;
  }
  while (gap(p.text[offset])) offset++;
  const t = p.tokens[index];
  if (offset !== p.text.length || !t || t.s !== mark.surface || t.b !== mark.form || t.c !== true) return null;
  return Object.freeze({index,start,end,sentenceStart:at,sentenceEnd:at+mark.sentence.length});
}

// Both kinds of source qualify against the same pinned publisher files.
// Cache verified books only. An abandoned lookup never owns a later one.
const skyBooks = new Map();
async function skyBook(form,load,live) {
  const file = checked(exampleIndexFile(form));
  if (skyBooks.has(file)) return skyBooks.get(file);
  const manifest = checked(readExampleManifest(await load(ROOT+'lex-manifest.json'),sha256));
  if (!live()) return null;
  const raw = checked(await load(ROOT+file));
  if (!live()) return null;
  const book = checked(readExampleIndex(raw,manifest,form,sameRaw(raw,await digest(raw))));
  skyBooks.set(file,book);
  if (skyBooks.size > 3) skyBooks.delete(skyBooks.keys().next().value);
  return book;
}
function skyArticle(host,id) {
  const p = only(host.catalogue(),id);
  return p && shelfArticleAllowed(p,false) && !p.sourceContext && !p.sourceContextRef &&
    p.by !== 'sensei' && host.eligible(p) === true ? p : null;
}

// Keep the actual token and article revision from placement through the
// proof handoff. The reader checks the same witness again after navigation.
function skyPosition(mark,p,validRow,seal) {
  const loc = locateSkyMark(mark,p);
  if (!loc) return null;
  const {index} = loc, tokens = p.tokens, t = tokens[index];
  const lemma = exampleReading(mark.reading), [observed,,,kind] = shelfWitness(t);
  if (!lemma || lemma !== observed || kind !== 'token' ||
      !calendarAllowsWord(calendarPlan(p),index)) return null;
  const material = shelfArticleMaterial(p), tokenReading = t.r, printed = p.text;
  return {index, confirm(hit) {
    if (!hit || hit.form !== mark.form || hit.reading !== lemma || !hit.seq ||
        hit.passage !== mark.passage || hit.index !== index || hit.tokens[hit.offset] !== t ||
        (mark.seq != null && String(mark.seq) !== hit.seq)) return null;
    const published = () => {
      try {
        return !!validRow() && p.tokens === tokens && tokens[index] === t &&
          p.text === printed && p.title === mark.title && t.s === mark.surface && t.b === mark.form && t.r === tokenReading &&
          (t.entrySeq == null || String(t.entrySeq) === hit.seq);
      } catch { return false; }
    };
    const validOccurrence = () => {
      try {
        return published() && shelfArticleMaterial(p) === material && calendarAllowsWord(calendarPlan(p),index);
      } catch { return false; }
    };
    if (!validOccurrence()) return null;
    return Object.freeze({...mark,...loc,seq:hit.seq,tokenReading,revision:seal || sha256(material),published,validOccurrence});
  }};
}

// A second passage may never replace a marked occurrence from the sky.
export async function skySourceOccurrence(request,host) {
  try {
    const mark = sourceMark(request.context,request,request.skip);
    if (!mark || mark.title !== request.title || mark.sentence !== request.sentence ||
        mark.surface !== request.surface || mark.from !== request.from || !host.current()) return null;
    const {passage:id,form,reading,seq} = mark;
    const p = skyArticle(host,id);
    const validRow = () => !!p && skyArticle(host,id) === p;
    const live = () => host.current() === true && validRow();
    if (!live() || await host.hydrate(p) !== p || !live()) return null;
    const place = skyPosition(mark,p,validRow);
    if (!place) return null;
    const load = file => live() ? host.loadText(file) : null;
    const book = await skyBook(form,load,live);
    if (!book || !live()) return null;
    const selected = shelfIndexFile(p.pool,form);
    const [hit] = await findShelfExamples({
      personalHost:false, book, form, query:{form,reading,seq}, purpose:'reading', fit:'exact', cap:1,
      manifestSha256:SHELF_SHA, sha256,
      loadShard:file => file === SHELF_MANIFEST || file === selected ? load(file) : null,
      eligible:(key,opts) => key === id && opts.pool === p.pool && !opts.archive && live(),
      loadArticle:key => key === id && live() ? p : null,
      accept:hit => hit.passage === id && hit.index === place.index && live(),
    });
    return live() ? place.confirm(hit) : null;
  } catch { return null; }
}

// A literal reading in a short, self-contained line. Never trim, add
// punctuation, or infer a sentence from a substring of a longer token.
function skyLine(p,index,form) {
  const tokens = p.tokens;
  if (tokens[index]?.s !== form) return null;
  let left = index, right = index;
  while (left && !shelfEnd(tokens[left-1])) left--;
  while (right < tokens.length && !shelfEnd(tokens[right])) right++;
  if (right === tokens.length) return null;
  const sentence = tokens.slice(left,right+1).map(t=>t.s).join('');
  const chars = [...sentence];
  if (chars.length < 8 || chars.length > 68 || /[\r\n]|^[\s、，。]/u.test(sentence)) return null;
  const pairs = {'「':'」','『':'』','（':'）','【':'】','〈':'〉','《':'》','(':')'};
  const stack = [];
  for (const c of chars) {
    if (pairs[c]) stack.push(pairs[c]);
    else if ('」』）】〉》)'.includes(c) && stack.pop() !== c) return null;
  }
  if (stack.length) return null;
  const from = tokens.slice(left,index).reduce((n,t)=>n+t.s.length,0);
  return {sentence,from,to:from+form.length,surface:form};
}

// Only for a deliberately opened word with no authored links whatsoever.
// The selected band's published articles get first refusal within a single
// four-body budget. Nothing here nominates a sense, archive or saved item.
export async function skyShelfOccurrence(input,host) {
  try {
    const {context:C,wi,form,reading,seq,code=''} = input;
    if (!canonical(wi) || !text(form) || !exampleReading(reading) || privateSource(input) ||
        privateSource(C) || !Array.isArray(C?.articles) || !C.wordSent || !C.wordSentAt ||
        input.skip != null || input.sense != null || input.q != null || input.si != null ||
        (typeof code !== 'string' || code !== '' && !/^N[1-5]$/u.test(code))) return null;
    const vacant = () => !Object.hasOwn(C.wordSent,wi) && !Object.hasOwn(C.wordSentAt,wi);
    const live = () => host.current() === true && vacant() && input.context === C &&
      input.wi === wi && input.form === form && input.reading === reading && input.seq === seq &&
      (input.code ?? '') === code && input.skip == null;
    if (!live()) return null;
    const load = file => live() ? host.loadText(file) : null;
    const book = await skyBook(form,load,live), query = {form,reading,seq};
    if (!book || !live() || !exampleTarget(book,form,query)) return null;
    const titles = new Map(), pages = new Map(), files = new Map(), seals = new Map();
    for (const row of C.articles) if (Array.isArray(row))
      titles.set(row[0],titles.has(row[0]) ? null : row);
    // Use the browser's asynchronous SHA-256 for the large strings. The
    // shelf still compares every byte with the publisher's pinned digest.
    const seal = async value => {
      const raw = await value;
      if (typeof raw !== 'string' || !live()) return null;
      seals.set(raw,await digest(raw));
      return live() ? raw : null;
    };
    const loadShard = file => {
      if (!live()) return null;
      if (!files.has(file)) files.set(file,seal(load(file)));
      return files.get(file);
    };
    for (const first of code ? [true,false] : [false]) {
      let chosen;
      const eligible = (id,{pool,archive}) => {
        const row = titles.get(id);
        if (archive || !row || !live() || first !== (code !== '' && row[3]?.replace(/\+$/u,'') === code)) return false;
        const p = skyArticle(host,id);
        return p?.pool === pool && p.title === row[1];
      };
      const [hit] = await findShelfExamples({
        personalHost:false,book,form,query,purpose:'reading',fit:'exact',cap:1,
        manifestSha256:SHELF_SHA,sha256:raw=>seals.get(raw),loadShard,eligible,
        async loadArticle(id,options) {
          if (!eligible(id,options) || pages.size >= 4) return null;
          const p = skyArticle(host,id);
          pages.set(id,p);
          if (!p || await host.hydrate(p) !== p || !eligible(id,options) || skyArticle(host,id) !== p) return null;
          return await seal(shelfArticleMaterial(p)) && skyArticle(host,id) === p ? p : null;
        },
        accept({passage,index}) {
          const p = pages.get(passage), row = titles.get(passage);
          if (!p || !live() || skyArticle(host,passage) !== p) return false;
          const line = skyLine(p,index,form);
          if (!line) return false;
          const title = p.title, level = row[3], revision = seals.get(shelfArticleMaterial(p));
          if (!revision) return false;
          const mark = {...line,wi,form,reading,seq,passage,title,level};
          chosen = skyPosition(mark,p,()=>skyArticle(host,passage) === p &&
            row[0] === passage && row[1] === title && row[3] === level && C.articles.includes(row),revision);
          return chosen?.index === index;
        },
      });
      if (!live()) return null;
      if (hit) {
        // A mounted word keeps the single proof, never the raw lookup files.
        const result = chosen?.confirm(hit) ?? null;
        files.clear(); seals.clear(); pages.clear(); titles.clear();
        return result;
      }
      if (pages.size >= 4) break;
    }
  } catch { /* Incomplete package or a retired visit. */ }
  return null;
}
