#!/usr/bin/env node
/**
 * Deterministic, self-contained generator and verifier for prototypes/corridor/data/manifest.json.
 *
 * Zero circular self-read: NEVER reads existing data/manifest.json.
 *   - Computes `counts` directly from real committed data files (`articles/index.json`,
 *     `articles/*.json`, `share_alike/{words,kanji,idioms}.json`, `proprietary_safe/sem.json`).
 *   - Reads `idiomCap` and `idiomCandidates` directly from `share_alike/idioms.json`, combined
 *     with committed static `grader` and `caps` metadata constants.
 *   - Validates declared pool ownership & structural firewall rules on EVERY file across
 *     all 5 licence pools (`proprietary_safe`, `share_alike`, `arphic_copyleft`, `gov_cc_by`,
 *     `original`) regardless of file extension — including cross-pool SHA-256 rejection of
 *     any `proprietary_safe/` byte payload copied into another pool under any filename.
 *   - Records `excludedFromPackagedRuntime` matching `scripts/corridor-assets.mjs`.
 *
 * Usage:
 *   node scripts/build-data-manifest.mjs          # regenerate data/manifest.json
 *   node scripts/build-data-manifest.mjs --check  # fail if committed manifest differs
 */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CORRIDOR_BUILD_ONLY_EXCLUDED_ASSETS } from './corridor-assets.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');

export const POOL_ORDER = Object.freeze([
  'proprietary_safe',
  'share_alike',
  'arphic_copyleft',
  'gov_cc_by',
  'original',
]);

// Committed static provenance for the corpus grader & build-time caps (mirrors build_corridor.py).
// Never read back from existing data/manifest.json.
const GRADER_META = Object.freeze({
  package: 'corpus.grading (PR #58)',
  tokenizer: 'fugashi + unidic-lite (UniDic 2.1.2 lineage)',
  substrate: 'ninjal-kyoiku-kihon-goi (6,103 words; CC BY 4.0)',
  substrateSha256: '80f190abebfe5fdfc52aec06a6c9c842eb4b1ff25b6687f135547a81902607af',
  law: 'three signals, never averaged; disagreement surfaced, never resolved',
});

const STATIC_CAPS = Object.freeze({
  kanjiWordCap: 60,
  radicalKanjiCap: 80,
  idiomTotalInSource: 4198,
});

const POOL_SPEC = Object.freeze({
  proprietary_safe: Object.freeze({
    licence: 'CC0-1.0 / CC BY 4.0 / proprietary-safe curated',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    description:
      'Commercial/proprietary-safe datasets (Kanken levels, semantic links, examples). Never merged on disk with share_alike or copyleft pools.',
  }),
  share_alike: Object.freeze({
    licence: 'CC BY-SA 4.0 / CC BY-SA 3.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    description:
      'Share-alike linguistic datasets derived from JMdict, KANJIDIC2, SKIP (Jack Halpern CC BY-SA 4.0), RADKFILE/KRADFILE, and KanjiVG (CC BY-SA 3.0).',
  }),
  arphic_copyleft: Object.freeze({
    licence: 'Arphic Public License',
    licenceFile: 'animcjk/ARPHIC-PUBLIC-LICENSE.txt',
    description:
      'AnimCJK brush stroke shards derived from Arphic PL KaitiM / MingTi2L fonts; isolated in arphic_copyleft with unaltered licence text and per-file Arphic Public License §2(a) notices.',
  }),
  gov_cc_by: Object.freeze({
    licence: 'CC BY 4.0 (文部科学省ウェブサイト利用規約 compatible)',
    licenceUrl: 'https://creativecommons.org/licenses/by/4.0/legalcode',
    attribution:
      '出典：文化審議会国語分科会「異字同訓」の漢字の使い分け例（報告）（文化庁，平成26年2月21日）を加工して作成',
    noEndorsement:
      'Edited and structured by the Bunki project from the Agency for Cultural Affairs (文化庁) report under the MEXT Website Terms of Use (compatible with CC BY 4.0). Not published or endorsed by the Government of Japan or the Agency for Cultural Affairs.',
    provenanceFile: 'iji-dokun/PROVENANCE.json',
    noticeFile: 'iji-dokun/NOTICE.txt',
    description:
      'Japanese government open-data publications reused under MEXT Website Terms of Use / Public Data License v1.0 (CC BY 4.0 compatible).',
  }),
  original: Object.freeze({
    licence: 'Bunki original',
    description:
      'Project-original tables and derived comparison manifests containing no third-party copyleft or share-alike geometry.',
  }),
});

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function walkFiles(baseDir, currentDir = baseDir) {
  const entries = readdirSync(currentDir).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const files = [];
  for (const name of entries) {
    if (name === '.DS_Store' || name === 'Thumbs.db') continue;
    const full = join(currentDir, name);
    const stat = lstatSync(full);
    if (stat.isSymbolicLink()) {
      throw new Error(`Refusing symlink inside licence pool: ${full}`);
    }
    if (stat.isDirectory()) {
      files.push(...walkFiles(baseDir, full));
    } else if (stat.isFile()) {
      files.push(relative(baseDir, full).split(sep).join('/'));
    } else {
      throw new Error(`Unsupported filesystem entry inside licence pool: ${full}`);
    }
  }
  return files;
}

/**
 * Inspect EVERY file's bytes and parsed structure (regardless of extension) to enforce
 * strict licence-pool ownership and prevent renamed/misplaced cross-pool contamination.
 */
export function validatePoolFileOwnership(
  pool,
  relFile,
  rawBytes,
  { proprietaryDigests = null } = {},
) {
  // 0. Extension-agnostic byte-digest firewall: NO non-proprietary_safe pool may carry
  //    any file whose bytes match a proprietary_safe/ payload (under any filename/extension).
  if (pool !== 'proprietary_safe' && proprietaryDigests instanceof Map) {
    const digest = sha256(rawBytes);
    if (proprietaryDigests.has(digest)) {
      throw new Error(
        `Cross-pool proprietary_safe payload match in data/${pool}/${relFile} (identical SHA-256 to proprietary_safe/${proprietaryDigests.get(digest)})`,
      );
    }
  }

  const text = rawBytes.toString('utf8');
  let doc = null;
  let parsedJson = false;
  if (relFile.endsWith('.json')) {
    try {
      doc = JSON.parse(text);
      parsedJson = true;
    } catch (err) {
      throw new Error(`Invalid JSON inside data/${pool}/${relFile}: ${err.message}`, {
        cause: err,
      });
    }
  } else {
    const trimmed = text.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        doc = JSON.parse(trimmed);
        parsedJson = true;
      } catch {
        parsedJson = false;
      }
    }
  }

  if (!parsedJson) {
    if (pool !== 'proprietary_safe' && /"pool"\s*:\s*"proprietary_safe"/u.test(text)) {
      throw new Error(
        `Pool ownership mismatch in non-JSON file data/${pool}/${relFile}: declares pool="proprietary_safe"`,
      );
    }
    if (pool !== 'arphic_copyleft' && text.includes('ARPHIC PUBLIC LICENSE')) {
      throw new Error(
        `Arphic copyleft payload forbidden outside arphic_copyleft/: data/${pool}/${relFile}`,
      );
    }
    return;
  }

  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    if (pool === 'arphic_copyleft' || pool === 'gov_cc_by') {
      throw new Error(`Expected JSON metadata object in data/${pool}/${relFile}`);
    }
    return;
  }

  // 1. Declared top-level `pool` MUST equal the directory pool.
  if (typeof doc.pool === 'string' && doc.pool !== pool) {
    throw new Error(
      `Pool ownership mismatch in data/${pool}/${relFile}: declared pool=${JSON.stringify(doc.pool)} != directory pool=${JSON.stringify(pool)}`,
    );
  }

  // 2. Non-proprietary_safe pools must NEVER contain proprietary_safe payloads (even if renamed or stripped of `pool`).
  if (pool !== 'proprietary_safe') {
    if (Array.isArray(doc.sem)) {
      throw new Error(
        `Proprietary semantic-link payload (top-level "sem" array) forbidden in data/${pool}/${relFile}`,
      );
    }
    if (doc.edges && typeof doc.edges === 'object' && !Array.isArray(doc.edges)) {
      throw new Error(
        `Proprietary semantic-edge map (top-level "edges" object) forbidden in data/${pool}/${relFile}`,
      );
    }
    if (
      doc.levels &&
      typeof doc.levels === 'object' &&
      !Array.isArray(doc.levels) &&
      !Object.hasOwn(doc, 'words')
    ) {
      throw new Error(
        `Proprietary level map (top-level "levels" object) forbidden in data/${pool}/${relFile}`,
      );
    }
    if (Array.isArray(doc.sources)) {
      for (const src of doc.sources) {
        if (!src || typeof src !== 'object') continue;
        if (src.pool === 'proprietary_safe') {
          throw new Error(
            `Cross-pool source (pool="proprietary_safe") forbidden in data/${pool}/${relFile}`,
          );
        }
        const srcPath = String(src.path || '');
        const isAllowedCcByExampleSource =
          pool === 'share_alike' &&
          relFile === 'kanji-family.json' &&
          /^prototypes\/corridor\/data\/proprietary_safe\/examples\/[^/]+\.json$/u.test(srcPath);
        if (
          !isAllowedCcByExampleSource &&
          (srcPath.includes('proprietary_safe/') ||
            /(?:^|\/)(?:sky-sem|sem|kanken)\.json$/u.test(srcPath))
        ) {
          throw new Error(
            `Cross-pool proprietary source path ${JSON.stringify(srcPath)} forbidden in data/${pool}/${relFile}`,
          );
        }
      }
    }
    if (doc.words && typeof doc.words === 'object' && !Array.isArray(doc.words)) {
      for (const [word, entry] of Object.entries(doc.words)) {
        if (entry && typeof entry === 'object' && Object.hasOwn(entry, 'meaningLinks')) {
          throw new Error(
            `Proprietary meaningLinks leaked on word ${JSON.stringify(word)} in data/${pool}/${relFile}`,
          );
        }
      }
    }
  }

  // 3. Arphic copyleft isolation & §2(a) notice enforcement.
  if (pool === 'arphic_copyleft') {
    if (doc.pool !== 'arphic_copyleft' || doc.licence !== 'Arphic Public License') {
      throw new Error(
        `Missing Arphic Public License pool/licence metadata in data/${pool}/${relFile}`,
      );
    }
    if (doc.licenceFile !== 'ARPHIC-PUBLIC-LICENSE.txt') {
      throw new Error(`Missing licenceFile="ARPHIC-PUBLIC-LICENSE.txt" in data/${pool}/${relFile}`);
    }
    if (typeof doc.modifiedDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(doc.modifiedDate)) {
      throw new Error(`Missing fixed YYYY-MM-DD modifiedDate in data/${pool}/${relFile}`);
    }
    if (
      typeof doc.modificationNotice !== 'string' ||
      !doc.modificationNotice.includes('§2(a)') ||
      !doc.modificationNotice.includes(doc.modifiedDate)
    ) {
      throw new Error(
        `Missing Arphic Public License §2(a) how+when modificationNotice in data/${pool}/${relFile}`,
      );
    }
  } else {
    if (
      doc.licence === 'Arphic Public License' ||
      doc.licenceFile === 'ARPHIC-PUBLIC-LICENSE.txt'
    ) {
      throw new Error(
        `Arphic copyleft payload forbidden outside arphic_copyleft/: data/${pool}/${relFile}`,
      );
    }
    if (
      typeof doc.shard === 'string' &&
      doc.entries &&
      typeof doc.entries === 'object' &&
      !Array.isArray(doc.entries)
    ) {
      const sample = Object.values(doc.entries)[0];
      if (
        sample &&
        typeof sample === 'object' &&
        Array.isArray(sample.strokes) &&
        Array.isArray(sample.medians)
      ) {
        throw new Error(
          `AnimCJK glyph shard forbidden outside arphic_copyleft/: data/${pool}/${relFile}`,
        );
      }
    }
  }

  // 4. Gov CC BY enforcement.
  if (pool === 'gov_cc_by') {
    if (doc.pool !== 'gov_cc_by' || doc.licence !== 'CC BY 4.0') {
      throw new Error(`Missing gov_cc_by / CC BY 4.0 metadata in data/${pool}/${relFile}`);
    }
    if (typeof doc.attribution !== 'string' || !doc.attribution.trim()) {
      throw new Error(`Missing required government attribution in data/${pool}/${relFile}`);
    }
    if (typeof doc.noEndorsement !== 'string' || !doc.noEndorsement.trim()) {
      throw new Error(`Missing required noEndorsement notice in data/${pool}/${relFile}`);
    }
    if (doc.words && typeof doc.words === 'object' && !Array.isArray(doc.words)) {
      for (const [word, entry] of Object.entries(doc.words)) {
        if (
          entry &&
          typeof entry === 'object' &&
          (Object.hasOwn(entry, 'skyReadings') || Object.hasOwn(entry, 'readingMatches'))
        ) {
          throw new Error(
            `share_alike sky.json reading metadata leaked on ${JSON.stringify(word)} in data/${pool}/${relFile}`,
          );
        }
      }
    }
  }

  // 5. Original equivalence manifest must never embed Arphic or KanjiVG stroke geometry.
  if (pool === 'original' && relFile === 'animcjk-equivalence.json') {
    if (doc.pool !== 'original') {
      throw new Error(`Expected pool="original" in data/original/${relFile}`);
    }
    if (Object.hasOwn(doc, 'strokes') || Object.hasOwn(doc, 'medians')) {
      throw new Error(`Stroke geometry must not appear inside data/original/${relFile}`);
    }
  }
}

function computeCountsAndCaps(dataDir) {
  const articlesIndex = JSON.parse(readFileSync(join(dataDir, 'articles/index.json'), 'utf8'));
  const shelf = Array.isArray(articlesIndex.articles) ? articlesIndex.articles : [];
  const existingArticleFiles = new Set();
  for (const row of shelf) {
    const filePath = join(dataDir, 'articles', row.file);
    if (!existsSync(filePath)) {
      throw new Error(`articles/index.json references missing file: ${row.file}`);
    }
    existingArticleFiles.add(row.file);
  }

  const wordsJson = JSON.parse(readFileSync(join(dataDir, 'share_alike/words.json'), 'utf8'));
  const kanjiJson = JSON.parse(readFileSync(join(dataDir, 'share_alike/kanji.json'), 'utf8'));
  const idiomsJson = JSON.parse(readFileSync(join(dataDir, 'share_alike/idioms.json'), 'utf8'));
  const semJson = JSON.parse(readFileSync(join(dataDir, 'proprietary_safe/sem.json'), 'utf8'));

  const counts = {
    passages: shelf.length,
    articleFiles: existingArticleFiles.size,
    words: Object.keys(wordsJson.words || {}).length,
    kanji: Object.keys(kanjiJson.kanji || {}).length,
    radicals: Object.keys(kanjiJson.radicals || {}).length,
    idioms: Array.isArray(idiomsJson.idioms) ? idiomsJson.idioms.length : 0,
    semHeads: Object.keys(semJson.edges || {}).length,
  };
  const caps = {
    kanjiWordCap: STATIC_CAPS.kanjiWordCap,
    radicalKanjiCap: STATIC_CAPS.radicalKanjiCap,
    idiomCap: idiomsJson.cap,
    idiomCandidates: idiomsJson.totalCandidates,
    idiomTotalInSource: STATIC_CAPS.idiomTotalInSource,
  };
  return { counts, caps };
}

export function buildDataManifest(
  repoRoot = REPO,
  dataDir = join(repoRoot, 'prototypes/corridor/data'),
) {
  // Refuse legacy un-firewalled locations
  for (const forbidden of [join(dataDir, 'share_alike/animcjk'), join(dataDir, 'parts-graph')]) {
    if (existsSync(forbidden)) {
      throw new Error(`Legacy un-firewalled path must not exist: ${relative(repoRoot, forbidden)}`);
    }
  }

  const pinPath = join(dataDir, 'jmdict-pin.json');
  if (!existsSync(pinPath)) {
    throw new Error('Missing prototypes/corridor/data/jmdict-pin.json');
  }
  const pinBytes = readFileSync(pinPath);
  const pinDoc = JSON.parse(pinBytes.toString('utf8'));

  const { counts, caps } = computeCountsAndCaps(dataDir);

  const pools = {};
  const poolMetadata = {};
  const poolFileDigests = {};
  const proprietaryDigests = new Map();

  for (const pool of POOL_ORDER) {
    const poolDir = join(dataDir, pool);
    if (!existsSync(poolDir)) {
      throw new Error(`Missing required licence pool directory: data/${pool}`);
    }
    const relFiles = walkFiles(poolDir).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    pools[pool] = relFiles;

    const digests = {};
    const digestPairs = [];
    let totalBytes = 0;
    for (const relFile of relFiles) {
      const raw = readFileSync(join(poolDir, relFile));
      const hash = sha256(raw);
      validatePoolFileOwnership(pool, relFile, raw, { proprietaryDigests });
      if (pool === 'proprietary_safe') {
        proprietaryDigests.set(hash, relFile);
      }
      digests[relFile] = { bytes: raw.length, sha256: hash };
      digestPairs.push([relFile, hash]);
      totalBytes += raw.length;
    }
    poolFileDigests[pool] = digests;
    poolMetadata[pool] = {
      ...POOL_SPEC[pool],
      fileCount: relFiles.length,
      totalBytes,
      poolSha256: sha256(JSON.stringify(digestPairs)),
    };
  }

  return {
    built: 'deterministic — no clock, no rng',
    grader: GRADER_META,
    counts,
    caps,
    jmdictPin: {
      path: 'prototypes/corridor/data/jmdict-pin.json',
      release: pinDoc.release,
      dictionaryDate: pinDoc.dictionaryDate,
      databaseVersion: pinDoc.databaseVersion,
      sha256: sha256(pinBytes),
    },
    excludedFromPackagedRuntime: [...CORRIDOR_BUILD_ONLY_EXCLUDED_ASSETS],
    pools,
    poolMetadata,
    poolFileDigests,
  };
}

export function encodeDataManifest(manifest) {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  let checkOnly = false;
  let customDataDir = null;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--check') checkOnly = true;
    else if (args[i] === '--data-dir' && args[i + 1]) customDataDir = resolve(args[++i]);
    else {
      console.error('Usage: node scripts/build-data-manifest.mjs [--check] [--data-dir <dir>]');
      process.exit(2);
    }
  }
  const dataDir = customDataDir || join(REPO, 'prototypes/corridor/data');
  const manifestPath = join(dataDir, 'manifest.json');
  const manifest = buildDataManifest(REPO, dataDir);
  const encoded = encodeDataManifest(manifest);

  if (encoded.includes('/Users/') || encoded.includes('/home/')) {
    console.error('FAIL: machine-absolute path leaked into data/manifest.json');
    process.exit(1);
  }

  if (checkOnly) {
    const actual = existsSync(manifestPath) ? readFileSync(manifestPath, 'utf8') : '';
    if (actual !== encoded) {
      console.error(
        'FAIL: prototypes/corridor/data/manifest.json differs from deterministic build-data-manifest.mjs output',
      );
      process.exit(1);
    }
  } else {
    writeFileSync(manifestPath, encoded, 'utf8');
  }

  const summary = Object.fromEntries(
    POOL_ORDER.map((pool) => [
      pool,
      {
        files: manifest.poolMetadata[pool].fileCount,
        bytes: manifest.poolMetadata[pool].totalBytes,
        poolSha256: manifest.poolMetadata[pool].poolSha256,
      },
    ]),
  );
  console.log(
    JSON.stringify(
      {
        output: relative(REPO, manifestPath) || manifestPath,
        check: checkOnly,
        sha256: sha256(Buffer.from(encoded, 'utf8')),
        counts: manifest.counts,
        jmdictRelease: manifest.jmdictPin.release,
        pools: summary,
      },
      null,
      2,
    ),
  );
}
