/** Pure frozen-content binding builder. Production inventory counts stay pinned;
 * small reviewed source excerpts can exercise this same builder in CI. */
/* global structuredClone, TextDecoder */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createGunzip } from 'node:zlib';
import { Readable } from 'node:stream';
import {
  GENERATED_DECK,
  sharedDictionaryBuild,
} from '../prototypes/corridor/shared-study-content.mjs';

/** The Study release's frozen inventory. A factory delivery adds personal cards on top of it and
 * never changes it (Nihongo Study, client/app/corpus-inventory.mjs). */
const FROZEN = { tasks: 8508, vocabulary: 7930 };

/** Is `content` the release's frozen identity registry plus factory-generated personal cards only?
 * Every frozen row stands unchanged and in place; each added task is a generated personal card,
 * and each added note, passage and lexeme belongs to one of them. */
export function assertAdditiveRegistry(frozen, content) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const lists = Object.keys(frozen).filter((key) => Array.isArray(frozen[key]));
  for (const key of new Set([...Object.keys(frozen), ...Object.keys(content)])) {
    if (key === 'counts' || lists.includes(key)) continue;
    if (!same(frozen[key], content[key]))
      throw Error(`Registry field differs from the release: ${key}`);
  }
  const added = {};
  for (const key of lists) {
    const rows = content[key];
    if (!Array.isArray(rows) || rows.length < frozen[key].length)
      throw Error(`Registry rows missing from the release: ${key}`);
    frozen[key].forEach((row, at) => {
      if (!same(row, rows[at])) throw Error(`Frozen registry row changed: ${key}[${at}]`);
    });
    added[key] = rows.slice(frozen[key].length);
  }
  const tasks = added.tasks ?? [];
  if (
    tasks.some(
      (task) => task.contractId !== 'vocabulary.read.v1' || task.player?.deckId !== GENERATED_DECK,
    )
  )
    throw Error('Unknown added task identity');
  const owned = {
    notes: new Set(tasks.map((task) => task.noteGuid)),
    passages: new Set(tasks.map((task) => task.passageId)),
    lexemes: new Set(tasks.map((task) => task.lexemeId)),
  };
  const id = { notes: 'noteGuid', passages: 'passageId', lexemes: 'lexemeId' };
  // an added row is new in name too, and a generated card brings its own note, passage and lexeme
  for (const [key, field] of Object.entries({ tasks: 'taskKey', ...id })) {
    const seen = new Set((frozen[key] ?? []).map((row) => row[field]));
    for (const row of added[key] ?? []) {
      if (seen.has(row[field])) throw Error(`Added registry row repeats an identity: ${key}`);
      seen.add(row[field]);
    }
    if (key !== 'tasks' && added[key]) {
      const own = new Set(added[key].map((row) => row[field]));
      if ([...owned[key]].some((value) => !own.has(value)))
        throw Error(`Added task borrows a release row: ${key}`);
    }
  }
  for (const key of lists) {
    if (key === 'tasks') continue;
    if (!owned[key] ? added[key].length : added[key].some((row) => !owned[key].has(row[id[key]])))
      throw Error(`Unbound added registry row: ${key}`);
  }
  return { added: tasks.length };
}

export function buildSharedStudyBinding({
  registry,
  catalog,
  packs,
  source,
  grammarAssets,
  dictionary,
  dictionaryBuild,
  expected,
}) {
  // Factory delivery: personal cards the Study card factory made after the frozen release. No Bunki
  // pack holds them, so the binding carries their text itself, shaped as one more pack.
  const generated = { id: GENERATED_DECK, words: [] };
  const factory = catalog.filter((entry) => entry.factoryGenerated === true);
  if (Object.hasOwn(packs, GENERATED_DECK)) throw Error('Generated cards are not a file pack');
  for (const entry of factory) {
    if (
      entry.contractId !== 'vocabulary.read.v1' ||
      entry.module !== 'kotoba' ||
      entry.player?.deckId !== GENERATED_DECK
    )
      throw Error('Unknown generated card');
    let word = generated.words.find((row) => row.id === entry.player.wordId);
    if (!word) {
      word = { id: entry.player.wordId, term: entry.term, reading: entry.reading, cards: [] };
      generated.words.push(word);
    }
    word.cards.push({
      id: entry.player.cardId,
      ja: entry.ja,
      form: entry.form,
      en: entry.en,
      ruby: entry.rubySegments,
    });
  }
  expected ??= {
    tasks: FROZEN.tasks + factory.length,
    vocabulary: FROZEN.vocabulary + factory.length,
  };
  const cards = new Map();
  for (const [id, pack] of [
    ...Object.entries(packs),
    ...(factory.length ? [[GENERATED_DECK, { deck: generated }]] : []),
  ])
    for (const word of pack.deck.words)
      for (const card of word.cards) {
        const key = JSON.stringify([id, card.id]);
        if (cards.has(key)) throw Error('Duplicate pack identity');
        cards.set(key, { word, card });
      }
  const tasks = new Map(registry.tasks.map((t) => [t.taskKey, t]));
  const notes = new Map(registry.notes.map((n) => [n.noteGuid, n]));
  const passages = new Map([
    ...registry.passages.map((p) => [p.passageId, p]),
    ...registry.examples.map((p) => [p.exampleId, p]),
  ]);
  const seen = new Set(),
    bound = new Set(),
    rows = [],
    grammar = [],
    presentation = [];
  for (const entry of catalog) {
    const task = tasks.get(entry.taskKey),
      passage = passages.get(entry.passageId);
    if (
      !task ||
      seen.has(entry.taskKey) ||
      entry.taskKey !== JSON.stringify([entry.noteGuid, entry.contractId, entry.passageId]) ||
      ['noteGuid', 'contractId', 'passageId'].some((k) => task[k] !== entry[k]) ||
      entry.contentRevision !== passage?.sourceJaSha256
    )
      throw Error('Frozen task or content revision mismatch');
    seen.add(entry.taskKey);
    const module = notes.get(task.noteGuid)?.module || task.player?.deckId || 'grammar';
    if (module !== entry.module || task.group !== undefined)
      throw Error('Unmapped module/group policy');
    const binding = task.player;
    if (entry.contractId === 'vocabulary.read.v1') {
      if (JSON.stringify(binding) !== JSON.stringify(entry.player))
        throw Error('Changed player identity');
      const key = JSON.stringify([binding.deckId, binding.cardId]),
        hit = cards.get(key);
      if (!hit || bound.has(key) || hit.word.id !== binding.wordId)
        throw Error('Missing or duplicate frozen pack card');
      if ((binding.deckId === GENERATED_DECK) !== (entry.factoryGenerated === true))
        throw Error('Unknown generated card');
      for (const [field, value] of Object.entries({
        ja: hit.card.ja,
        en: hit.card.en,
        form: hit.card.form,
        term: hit.word.term,
        reading: hit.word.reading,
      })) {
        if (entry[field] !== value) throw Error(`Pack content differs: ${key} ${field}`);
      }
      bound.add(key);
      // Carry all canonical card details that are not already supplied by the
      // adopted pack. This includes usage, word class and provenance; no dictionary.
      if (JSON.stringify(entry.rubySegments) !== JSON.stringify(hit.card.ruby))
        throw Error('Canonical passage readings differ from pack');
      presentation.push(
        Object.fromEntries(
          Object.entries(entry).filter(([key]) =>
            [
              'meaning',
              'defJa',
              'pos',
              'posClass',
              'note',
              'source',
              'collocations',
              'theme',
              'kanji',
              'factoryGenerated',
              'factoryProvenance',
            ].includes(key),
          ),
        ),
      );
    } else {
      if (
        !['grammar.meaning.v1', 'grammar.cloze.v1'].includes(entry.contractId) ||
        binding !== null
      )
        throw Error('Unsupported contract binding');
      const span = passage.clozeSpan;
      if (
        span?.unit !== 'unicode-codepoint' ||
        [...entry.ja].slice(span.start, span.end).join('') !== entry.form
      )
        throw Error('Frozen grammar target mismatch');
      grammar.push({
        ...Object.fromEntries(
          ['taskKey', 'term', 'form', 'reading', 'meaning', 'defJa', 'ja', 'en', 'grammarGuid'].map(
            (k) => [k, entry[k] ?? ''],
          ),
        ),
        targetSpan: span,
      });
    }
    // Tuple fields are documented by the decoder; no task identity is re-hashed.
    rows.push([
      task.noteGuid,
      task.contractId,
      task.passageId,
      task.lexemeId,
      module,
      passage.sourceJaSha256,
      ...(binding ? [binding.deckId, binding.wordId, binding.cardId] : []),
    ]);
  }
  if (
    seen.size !== tasks.size ||
    bound.size !== cards.size ||
    rows.length !== expected.tasks ||
    bound.size !== expected.vocabulary
  )
    throw Error('Incomplete frozen inventory');
  const manifest = {
    format: 'bunki-shared-content/v1',
    source,
    packs: Object.fromEntries(
      Object.entries(packs).map(([id, pack]) => [
        id,
        {
          sha256: pack.sha256,
          cards: [...cards.keys()].filter((k) => JSON.parse(k)[0] === id).length,
        },
      ]),
    ),
    counts: { tasks: rows.length, vocabulary: bound.size, grammar: grammar.length },
    rows,
    grammar,
    presentation,
  };
  if (factory.length) manifest.generated = generated;
  manifest.grammarAssets = grammarAssets;
  if (dictionary !== undefined) {
    manifest.dictionary = structuredClone(dictionary);
    sharedDictionaryBuild(manifest, dictionaryBuild);
  }
  return manifest;
}

function compareCodepoints(a, b) {
  if (a === b) return 0;
  const al = Array.from(a);
  const bl = Array.from(b);
  const n = Math.min(al.length, bl.length);
  for (let i = 0; i < n; i += 1) {
    const ca = al[i].codePointAt(0);
    const cb = bl[i].codePointAt(0);
    if (ca !== cb) return ca - cb;
  }
  return al.length - bl.length;
}

async function verifyGzipPayload(
  gzip,
  expectedGzipBytes,
  expectedGzipSha,
  expectedJsonBytes,
  expectedJsonSha,
  label,
) {
  const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
  if (gzip.byteLength !== expectedGzipBytes || hash(gzip) !== expectedGzipSha) {
    throw Error(`shared-dictionary-gzip-mismatch:${label}`);
  }
  const jsonHash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of Readable.from([gzip]).pipe(createGunzip())) {
    bytes += chunk.byteLength;
    if (bytes > expectedJsonBytes) throw Error(`shared-dictionary-json-byte-limit:${label}`);
    jsonHash.update(chunk);
  }
  if (bytes !== expectedJsonBytes || jsonHash.digest('hex') !== expectedJsonSha) {
    throw Error(`shared-dictionary-json-mismatch:${label}`);
  }
}

/** Streaming artifact check used by generation and the pinned-build verifier.
 * Supports both legacy v1 monoliths and v2-sharded passage dictionaries.
 * No dictionary model is reimplemented or parsed here; runtime uses canonical JS. */
export async function verifySharedDictionaryArtifact(binding, buildBytes, payloadOrDir) {
  const hash = (bytes) => createHash('sha256').update(bytes).digest('hex'),
    d = binding?.dictionary;
  const build = sharedDictionaryBuild(
    binding,
    JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buildBytes)),
  );
  if (hash(buildBytes) !== d.buildSha256) throw Error('shared-dictionary-build-hash');

  if (d.format === 'bunki-shared-dictionary/v2-sharded') {
    const readRel =
      typeof payloadOrDir === 'string'
        ? (rel) => readFileSync(resolve(payloadOrDir, rel))
        : typeof payloadOrDir?.readFile === 'function'
          ? (rel) => payloadOrDir.readFile(rel)
          : null;
    if (!readRel) throw Error('shared-dictionary-v2-reader-required');
    if (
      typeof payloadOrDir === 'string' &&
      existsSync(resolve(payloadOrDir, 'dictionary.json.gz'))
    ) {
      throw Error('shared-dictionary-legacy-monolith-present');
    }
    const manifestBytes = readRel(d.manifestPath);
    if (manifestBytes.byteLength !== d.manifestBytes || hash(manifestBytes) !== d.manifestSha256) {
      throw Error('shared-dictionary-manifest-mismatch');
    }
    const manifest = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(manifestBytes));
    if (
      manifest?.format !== 'nsrs-offline-dictionary/v2-sharded' ||
      manifest?.version !== 2 ||
      manifest?.maxShardJsonBytes !== d.maxShardJsonBytes ||
      manifest?.maxShardJsonBytes > 1500000 ||
      manifest?.contentHash !== d.contentHash ||
      !Array.isArray(manifest?.core?.chunks) ||
      manifest.core.chunks.length !== d.coreChunkCount ||
      manifest.core.maxChunkJsonBytes !== d.coreMaxChunkJsonBytes ||
      manifest.core.maxChunkJsonBytes > 1200000 ||
      !Array.isArray(manifest?.shards) ||
      manifest.shards.length !== d.shardCount
    ) {
      throw Error('shared-dictionary-manifest-invalid');
    }
    if (
      manifest.source?.jmdictRelease &&
      manifest.jmdictPin?.release &&
      manifest.source.jmdictRelease !== manifest.jmdictPin.release
    ) {
      throw Error('shared-dictionary-jmdict-release-mismatch');
    }
    const canonicalSummary = {
      format: manifest.format,
      version: manifest.version,
      core: {
        chunks: manifest.core.chunks.map((c) =>
          c.kind === 'entries'
            ? {
                id: c.id,
                kind: c.kind,
                path: c.path,
                gzipBytes: c.gzipBytes,
                gzipSha256: c.gzipSha256,
                jsonBytes: c.jsonBytes,
                jsonSha256: c.jsonSha256,
                count: c.count,
                firstKey: c.firstKey,
                lastKey: c.lastKey,
              }
            : {
                id: c.id,
                kind: c.kind,
                path: c.path,
                gzipBytes: c.gzipBytes,
                gzipSha256: c.gzipSha256,
                jsonBytes: c.jsonBytes,
                jsonSha256: c.jsonSha256,
                count: c.count,
                reviewedCount: c.reviewedCount,
              },
        ),
      },
      shards: manifest.shards.map((s) => ({
        id: s.id,
        path: s.path,
        gzipBytes: s.gzipBytes,
        gzipSha256: s.gzipSha256,
        jsonBytes: s.jsonBytes,
        jsonSha256: s.jsonSha256,
        passageCount: s.passageCount,
        firstKey: s.firstKey,
        lastKey: s.lastKey,
      })),
    };
    const expectedContentHash = hash(Buffer.from(JSON.stringify(canonicalSummary), 'utf8'));
    if (expectedContentHash !== d.contentHash) {
      throw Error('shared-dictionary-content-hash-mismatch');
    }
    if (
      typeof payloadOrDir === 'string' &&
      existsSync(resolve(payloadOrDir, 'dictionary-v2/core.json.gz'))
    ) {
      throw Error('shared-dictionary-legacy-core-monolith-present');
    }
    let coreTotalGzip = 0;
    let coreTotalJson = 0;
    for (const chunk of manifest.core.chunks) {
      if (
        !chunk.path?.startsWith('core/') ||
        chunk.jsonBytes > manifest.core.maxChunkJsonBytes ||
        chunk.jsonBytes > 1200000
      ) {
        throw Error(`shared-dictionary-core-chunk-bounds:${chunk.id}`);
      }
      await verifyGzipPayload(
        readRel(`dictionary-v2/${chunk.path}`),
        chunk.gzipBytes,
        chunk.gzipSha256,
        chunk.jsonBytes,
        chunk.jsonSha256,
        chunk.id,
      );
      coreTotalGzip += chunk.gzipBytes;
      coreTotalJson += chunk.jsonBytes;
    }
    if (coreTotalGzip !== d.coreTotalGzipBytes || coreTotalJson !== d.coreJsonBytes) {
      throw Error('shared-dictionary-core-totals-mismatch');
    }
    let totalGzipBytes = coreTotalGzip;
    let totalJsonBytes = coreTotalJson;
    let prevLastKey = null;
    for (const shard of manifest.shards) {
      if (
        shard.jsonBytes > manifest.maxShardJsonBytes ||
        shard.jsonBytes > 1500000 ||
        typeof shard.firstKey !== 'string' ||
        typeof shard.lastKey !== 'string' ||
        compareCodepoints(shard.firstKey, shard.lastKey) > 0 ||
        (prevLastKey !== null && compareCodepoints(prevLastKey, shard.firstKey) >= 0)
      ) {
        throw Error(`shared-dictionary-shard-bounds:${shard.id}`);
      }
      prevLastKey = shard.lastKey;
      await verifyGzipPayload(
        readRel(`dictionary-v2/${shard.path}`),
        shard.gzipBytes,
        shard.gzipSha256,
        shard.jsonBytes,
        shard.jsonSha256,
        shard.id,
      );
      totalGzipBytes += shard.gzipBytes;
      totalJsonBytes += shard.jsonBytes;
    }
    if (totalGzipBytes !== d.totalGzipBytes || totalJsonBytes !== d.totalJsonBytes) {
      throw Error('shared-dictionary-totals-mismatch');
    }
    return build;
  }

  const gzip = payloadOrDir;
  if (gzip.byteLength !== d.bytes || hash(gzip) !== d.sha256)
    throw Error('shared-dictionary-gzip-mismatch');
  const jsonHash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of Readable.from([gzip]).pipe(createGunzip())) {
    bytes += chunk.byteLength;
    if (bytes > d.jsonBytes) throw Error('shared-dictionary-json-byte-limit');
    jsonHash.update(chunk);
  }
  if (bytes !== d.jsonBytes || jsonHash.digest('hex') !== d.jsonSha256)
    throw Error('shared-dictionary-json-mismatch');
  return build;
}
