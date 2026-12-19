/**
 * Deterministic publisher for the two admitted article catalogs only.
 * From repository root:
 *   node prototypes/corridor/tools/build-shelf-evidence.mjs --root prototypes/corridor --metrics
 *   node prototypes/corridor/tools/build-shelf-evidence.mjs --root prototypes/corridor --create NEW --forms PRIVATE.json
 *   node prototypes/corridor/tools/build-shelf-evidence.mjs --root prototypes/corridor --compare EXISTING
 * Stage files relative to data/. Never place --forms in the app or either staged output.
 */
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import {
  SHELF_MANIFEST, SHELF_POOLS, SHELF_SHARDS, shelfArticleAllowed, shelfArticleMaterial,
  shelfEnd, shelfFile, shelfHashShard, shelfWitness,
} from '../modules/shelf-evidence.mjs';

const check = (ok, why) => { if (!ok) throw new Error(why); };
const hash = text => createHash('sha256').update(text, 'utf8').digest('hex');
const compact = value => JSON.stringify(value);
const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const nonempty = value => typeof value === 'string' && !!value.trim();
const safeFile = path => {
  check(lstatSync(path).isFile(), 'expected a regular source file');
  return readFileSync(path, 'utf8');
};
function directory(path) {
  check(lstatSync(path).isDirectory(), 'expected an ordinary directory');
  return path;
}

export function packagedShelfInputs(root) {
  const data = directory(join(realpathSync(root), 'data'));
  const dir = directory(join(data, 'articles'));
  const json = path => JSON.parse(safeFile(path));
  return {
    dictionaryPin: json(join(data, 'jmdict-pin.json')),
    index: json(join(dir, 'index.json')),
    archive: json(join(dir, 'archive-index.json')),
    sidecar: json(join(dir, 'senses.json')),
    readArticle(meta) {
      // Always validate before resolving anything supplied by a catalog.
      const archived = meta?.file?.startsWith('archive/');
      check(shelfArticleAllowed(meta, archived), 'inadmissible source');
      if (archived) directory(join(dir, 'archive'));
      return json(join(dir, meta.file));
    },
  };
}

// A build may only *reduce* visibility. Runtime uses the original canonical
// policy and the live built-in catalog, both before and after hydration.
function exclusions(index) {
  const policy = index?.libraryVisibility;
  if (policy == null) return [];
  check(policy.schema === 1 && policy.kind === 'bunki-library-visibility' &&
    policy.id === 'library-20261003-apply-cuts' && typeof policy.active === 'boolean' &&
    Array.isArray(policy.hideIds) && policy.hideIds.every(nonempty), 'unsupported visibility policy');
  return policy.active ? policy.hideIds : [];
}

function validateArticle(meta, body, archived, notes) {
  check(shelfArticleAllowed(body, archived) &&
    ['id', 'file', 'source', 'pool', 'licence', 'attribution', 'title'].every(key => body[key] === meta[key]) &&
    (body.url || '') === (meta.url || ''), 'source identity mismatch: ' + meta.id);
  check(nonempty(body.text) && Array.isArray(body.tokens) && body.tokens.length &&
    body.tokens.every(t => typeof t?.s === 'string' && t.s.length &&
      (t.f == null || Array.isArray(t.f))), 'missing text or malformed tokens: ' + meta.id);
  check(notes && typeof notes === 'object' && !Array.isArray(notes) &&
    Object.keys(notes).every(k => /^(0|[1-9][0-9]*)$/u.test(k) && Number(k) < body.tokens.length &&
      Array.isArray(notes[k])), 'out-of-range or invalid sense record: ' + meta.id);
}

/**
 * Index exact written bases, not substrings. An entry keeps all repeats,
 * including unresolvable tokens. Group equal witnesses per form and store
 * integer triples [document ordinal, sentence start, token offset].
 * Entry identity from pinned dictionary details stays in the bank publisher.
 */
export function createShelfIndex({ dictionaryPin, index, archive, sidecar, readArticle, signal }) {
  const pin = dictionaryPin?.release;
  check(nonempty(pin) && sidecar?.schemaVersion === 1 && sidecar.pin === pin &&
    sidecar.articles && typeof sidecar.articles === 'object' && !Array.isArray(sidecar.articles),
    'missing or stale sense sidecar');
  check(Array.isArray(index?.articles) && index.articles.length && Array.isArray(archive?.articles) &&
    typeof readArticle === 'function', 'missing public catalogs');
  const hidden = new Set([...exclusions(index), ...exclusions(archive)]);
  const ids = new Set(), files = new Set(), docs = [], forms = new Set();
  const buckets = SHELF_POOLS.map(() => Array.from({ length: SHELF_SHARDS }, () => new Map()));
  const metrics = { curated: 0, archive: 0, hidden: 0, duplicateArchive: 0, content: 0,
    withoutBase: 0, indexed: 0, forms: 0, byPool: Object.create(null), witnesses: Object.create(null) };
  const count = (table, key) => { table[key] = (table[key] || 0) + 1; };
  for (const [catalog, archived] of [[index, false], [archive, true]]) {
    const local = new Set();
    for (const meta of catalog.articles) {
      signal?.throwIfAborted();
      check(nonempty(meta?.id) && !local.has(meta.id), 'duplicate or missing catalog id');
      local.add(meta.id);
      // Mirror ensureArchiveIndex. A curated address always outranks the same archive ID.
      if (archived && ids.has(meta.id)) { metrics.duplicateArchive++; continue; }
      ids.add(meta.id);
      if (hidden.has(meta.id) || meta.hidden === true || meta.published === false || meta.libraryCandidate) {
        metrics.hidden++;
        continue;
      }
      check(shelfArticleAllowed(meta, archived) && !files.has(meta.file), 'unadmitted source or duplicate path');
      files.add(meta.file);
      const body = readArticle(meta);
      const notes = Object.hasOwn(sidecar.articles, meta.id) ? sidecar.articles[meta.id] : {};
      validateArticle(meta, body, archived, notes);
      const poolIndex = SHELF_POOLS.indexOf(meta.pool), document = docs.length;
      docs.push([meta.id, poolIndex, Number(archived), hash(shelfArticleMaterial(body))]);
      metrics[archived ? 'archive' : 'curated']++;
      let start = 0;
      for (let i = 0; i < body.tokens.length; i++) {
        const t = body.tokens[i];
        if (t.c === true) {
          metrics.content++;
          if (!nonempty(t.b)) metrics.withoutBase++;
          else {
            const witness = shelfWitness(t, Object.hasOwn(notes, i) ? notes[i] : null,
              body.tokens[i - 1], body.tokens[i + 1]);
            const key = compact(witness), bucket = buckets[poolIndex][shelfHashShard(t.b)];
            if (!bucket.has(t.b)) bucket.set(t.b, new Map());
            const variants = bucket.get(t.b);
            if (!variants.has(key)) variants.set(key, [...witness, []]);
            variants.get(key)[6].push(document, start, i - start);
            forms.add(t.b);
            count(metrics.witnesses, witness[0] ? witness[3] : 'noLemma');
            count(metrics.byPool, meta.pool);
            metrics.indexed++;
          }
        }
        if (shelfEnd(t)) start = i + 1;
      }
    }
  }
  check(Object.keys(sidecar.articles).every(id => ids.has(id)), 'stale sidecar passage');
  check(metrics.content === metrics.indexed + metrics.withoutBase, 'incomplete census');
  metrics.forms = forms.size;
  const hashes = SHELF_POOLS.map(() => []), bins = new Map();
  let counted = 0;
  for (const [poolId, pool] of SHELF_POOLS.entries()) {
    for (let shard = 0; shard < SHELF_SHARDS; shard++) {
      signal?.throwIfAborted();
      const bucket = buckets[poolId][shard], rows = Object.create(null);
      for (const key of [...bucket.keys()].sort(cmp)) {
        const variants = bucket.get(key);
        rows[key] = [...variants.keys()].sort(cmp).map(k => variants.get(k));
        for (const group of rows[key]) counted += group[6].length / 3;
      }
      const bytes = compact({ v: 1, pin, pool, shard, rows });
      hashes[poolId].push(hash(bytes));
      bins.set(shelfFile(pool, shard), bytes);
      bucket.clear();
    }
  }
  check(counted === metrics.indexed, 'postings mismatch');
  // No source prose or dictionary definitions. Preserve source pointers for
  // downstream attribution and bind the precise R3 and dictionary editions.
  const manifest = {
    v: 1, pin, shards: SHELF_SHARDS, pools: SHELF_POOLS, docs, hashes,
    catalogs: ['articles/index.json', 'articles/archive-index.json'],
    sidecar: ['articles/senses.json', hash(compact(sidecar))],
    dictionary: ['jmdict-pin.json', hash(compact(dictionaryPin))],
  };
  return { manifest, forms, bins, metrics };
}

function filesBelow(path, prefix = '') {
  const out = [];
  for (const item of readdirSync(directory(path), { withFileTypes: true })) {
    const name = prefix + item.name;
    if (item.isDirectory()) out.push(...filesBelow(join(path, item.name), name + '/'));
    else {
      check(item.isFile(), 'unexpected non-file in staging');
      out.push(name);
    }
  }
  return out.sort(cmp);
}

export function emitShelfIndex(result, { create, compare, signal } = {}) {
  check(!(create && compare), 'choose one output operation');
  signal?.throwIfAborted();
  const manifest = compact(result.manifest);
  const plan = [...result.bins, [SHELF_MANIFEST, manifest]];
  const bytes = plan.reduce((n, [, value]) => n + Buffer.byteLength(value), 0);
  const lookupBytes = Array.from({ length: SHELF_SHARDS }, (_, shard) =>
    SHELF_POOLS.reduce((n, pool) => n + Buffer.byteLength(result.bins.get(shelfFile(pool, shard))), 0));
  if (create || compare) {
    const root = resolve(create || compare);
    if (create) {
      mkdirSync(root, { mode: 0o700 });
      for (const pool of SHELF_POOLS) {
        mkdirSync(join(root, pool), { mode: 0o700 });
        mkdirSync(join(root, pool, 'shelf-links'), { mode: 0o700 });
      }
      mkdirSync(join(root, 'articles'), { mode: 0o700 });
    } else check(compact(filesBelow(root)) === compact(plan.map(([name]) => name).sort(cmp)), 'staged file set differs');
    for (const [name, value] of plan) {
      signal?.throwIfAborted();
      const path = join(root, name);
      if (create) writeFileSync(path, value, { flag: 'wx', mode: 0o600 });
      else check(safeFile(path) === value, 'staged file differs: ' + name);
    }
  }
  return { manifestSha256: hash(manifest), bytes, manifestBytes: Buffer.byteLength(manifest),
    largestLookupBytes: Math.max(...lookupBytes), files: plan.length };
}

export function buildShelfIndex({ root, create, compare, forms, signal }) {
  check(root && !(create && compare), 'expected corridor root and one output operation');
  if (forms) {
    check(!compare && create, 'write private form list only with fresh staging');
    const parent = realpathSync(dirname(resolve(forms)));
    const src = realpathSync(root), dst = resolve(create);
    check([src, dst].every(dir => parent !== dir && !parent.startsWith(dir + sep)),
      'private form list must stay outside source and staging');
  }
  const result = createShelfIndex({ ...packagedShelfInputs(root), signal });
  const plan = emitShelfIndex(result, { create, compare, signal });
  if (forms) writeFileSync(forms, compact([...result.forms].sort(cmp)), { flag: 'wx', mode: 0o600 });
  return { pin: result.manifest.pin, ...result.metrics, ...plan };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { values } = parseArgs({ options: {
    root: { type: 'string' }, create: { type: 'string' }, compare: { type: 'string' },
    forms: { type: 'string' }, metrics: { type: 'boolean' },
  } });
  check([values.create, values.compare, values.metrics].filter(Boolean).length === 1,
    'specify exactly one of --create, --compare or --metrics');
  console.log(compact(buildShelfIndex(values)));
}
