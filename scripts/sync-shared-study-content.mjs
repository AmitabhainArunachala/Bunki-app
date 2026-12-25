#!/usr/bin/env node
/** Generate frozen identity bindings, never infer identity from current text. */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { correctCatalog, readCorrections } from './deck-corrections.mjs';
import {
  buildSharedStudyBinding,
  verifySharedDictionaryArtifact,
} from './shared-study-binding.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2),
  source = args[args.indexOf('--source') + 1];
if (!args.includes('--source') || !source)
  throw Error('Usage: --source /reviewed/content-directory [--check]');
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const hash = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const registry = read(resolve(source, 'registry.json')),
  // the packs carry this repository's corrections, so the catalog they are compared with needs them too
  catalog = correctCatalog(read(resolve(source, 'catalog.json')), readCorrections(repo));
const deckIds = ['n2', 'n1', 'senmon', 'kotoba-master'];
const packPaths = Object.fromEntries(
  deckIds.map((id) => [id, resolve(repo, `prototypes/corridor/decks/${id}/deck.json`)]),
);
const buildBytes = readFileSync(resolve(source, 'BUILD.json'));
const dictionaryBuild = JSON.parse(buildBytes.toString('utf8'));
const isV2Sharded = dictionaryBuild.dictionaryFormat === 'nsrs-offline-dictionary/v2-sharded';
let dictionary;
let dictionaryFiles;
if (isV2Sharded) {
  const manifestRel = dictionaryBuild.dictionaryManifestPath || 'dictionary-v2/manifest.json';
  const manifestBytes = readFileSync(resolve(source, manifestRel));
  const v2Manifest = JSON.parse(manifestBytes.toString('utf8'));
  dictionary = {
    format: 'bunki-shared-dictionary/v2-sharded',
    buildSha256: hash(resolve(source, 'BUILD.json')),
    manifestPath: manifestRel,
    manifestSha256: hash(resolve(source, manifestRel)),
    manifestBytes: manifestBytes.length,
    contentHash: v2Manifest.contentHash,
    coreChunkCount: v2Manifest.core.chunks.length,
    coreMaxChunkJsonBytes: v2Manifest.core.maxChunkJsonBytes,
    coreTotalGzipBytes: v2Manifest.core.totalGzipBytes,
    coreJsonBytes: v2Manifest.core.totalJsonBytes,
    shardCount: v2Manifest.shards.length,
    maxShardJsonBytes: v2Manifest.maxShardJsonBytes,
    totalGzipBytes: v2Manifest.totals.totalGzipBytes,
    totalJsonBytes: v2Manifest.totals.totalJsonBytes,
  };
  dictionaryFiles = [
    manifestRel,
    ...v2Manifest.core.chunks.map((c) => `dictionary-v2/${c.path}`),
    ...v2Manifest.shards.map((s) => `dictionary-v2/${s.path}`),
  ];
} else {
  const dictionaryBytes = readFileSync(resolve(source, 'dictionary.json.gz'));
  dictionary = {
    format: 'bunki-shared-dictionary/v1',
    buildSha256: hash(resolve(source, 'BUILD.json')),
    bytes: dictionaryBytes.length,
    sha256: dictionaryBuild.dictionarySha256,
    jsonSha256: dictionaryBuild.dictionaryJSONSha256,
    jsonBytes: dictionaryBuild.dictionaryJSONBytes,
  };
  dictionaryFiles = ['dictionary.json.gz'];
}
const grammarAssets = Object.fromEntries(
  ['registry.json', 'grammar.json', 'grammar-reviews.json'].map((name) => [
    name,
    hash(resolve(source, name)),
  ]),
);
const manifest = buildSharedStudyBinding({
  registry,
  catalog,
  packs: Object.fromEntries(
    Object.entries(packPaths).map(([id, path]) => [id, { deck: read(path), sha256: hash(path) }]),
  ),
  source: {
    registrySha256: hash(resolve(source, 'registry.json')),
    catalogSha256: hash(resolve(source, 'catalog.json')),
  },
  grammarAssets,
  dictionary,
  dictionaryBuild,
});
await verifySharedDictionaryArtifact(
  manifest,
  buildBytes,
  isV2Sharded ? source : readFileSync(resolve(source, 'dictionary.json.gz')),
);
// Canonical grammar preparation authenticates the complete frozen registry.
// These are reviewed static content artifacts, never learner records.
for (const name of [...Object.keys(manifest.grammarAssets), 'BUILD.json', ...dictionaryFiles]) {
  const target = resolve(repo, 'prototypes/corridor/data/shared-study', name),
    bytes = readFileSync(resolve(source, name));
  if (args.includes('--check')) {
    if (!readFileSync(target).equals(bytes)) throw Error(`Shared content asset is stale: ${name}`);
  } else {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
  }
}
if (isV2Sharded) {
  const legacyMonolith = resolve(repo, 'prototypes/corridor/data/shared-study/dictionary.json.gz');
  if (existsSync(legacyMonolith)) {
    if (args.includes('--check')) throw Error('Legacy dictionary.json.gz must be removed');
    rmSync(legacyMonolith);
  }
}
// Two-space JSON, the form this tree has always held: a delivery then reads as the cards it adds.
const bytes = `${JSON.stringify(manifest, null, 2)}\n`,
  destination = resolve(repo, 'prototypes/corridor/data/shared-study-content.json');
if (args.includes('--check')) {
  if (readFileSync(destination, 'utf8') !== bytes) throw Error('Shared content binding is stale');
} else writeFileSync(destination, bytes);
console.log(
  JSON.stringify({
    checked: args.includes('--check'),
    ...manifest.counts,
    bytes: Buffer.byteLength(bytes),
    source: manifest.source,
  }),
);
