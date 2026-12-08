#!/usr/bin/env node
/**
 * Deterministic generator and verifier for prototypes/corridor/data/manifest.json.
 *
 * Preserves all existing top-level fields (`built`, `grader`, `counts`, `caps`)
 * while enumerating and SHA-256-digesting all 5 licence pools deterministically:
 *   - proprietary_safe
 *   - share_alike
 *   - arphic_copyleft
 *   - gov_cc_by
 *   - original
 *
 * Usage:
 *   node scripts/build-data-manifest.mjs          # regenerate data/manifest.json
 *   node scripts/build-data-manifest.mjs --check  # fail if committed manifest differs
 */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');

export const POOL_ORDER = Object.freeze([
  'proprietary_safe',
  'share_alike',
  'arphic_copyleft',
  'gov_cc_by',
  'original',
]);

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
      'AnimCJK brush stroke shards derived from Arphic PL KaitiM / MingTi2L fonts; isolated in arphic_copyleft with unaltered licence text and per-file Article 3(b) modification notices.',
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

export function buildDataManifest(repoRoot = REPO) {
  const dataDir = join(repoRoot, 'prototypes/corridor/data');
  const manifestPath = join(dataDir, 'manifest.json');
  const existing = JSON.parse(readFileSync(manifestPath, 'utf8'));

  // Refuse legacy un-firewalled locations
  for (const forbidden of [
    join(dataDir, 'share_alike/animcjk'),
    join(dataDir, 'parts-graph'),
  ]) {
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

  const pools = {};
  const poolMetadata = {};
  const poolFileDigests = {};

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
    grader: existing.grader,
    counts: existing.counts,
    caps: existing.caps,
    jmdictPin: {
      path: 'prototypes/corridor/data/jmdict-pin.json',
      release: pinDoc.release,
      dictionaryDate: pinDoc.dictionaryDate,
      databaseVersion: pinDoc.databaseVersion,
      sha256: sha256(pinBytes),
    },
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
  const checkOnly = args.includes('--check');
  if (args.some((a) => a !== '--check')) {
    console.error('Usage: node scripts/build-data-manifest.mjs [--check]');
    process.exit(2);
  }
  const manifestPath = join(REPO, 'prototypes/corridor/data/manifest.json');
  const manifest = buildDataManifest(REPO);
  const encoded = encodeDataManifest(manifest);

  if (encoded.includes('/Users/') || encoded.includes('/home/')) {
    console.error('FAIL: machine-absolute path leaked into data/manifest.json');
    process.exit(1);
  }

  if (checkOnly) {
    const actual = existsSync(manifestPath) ? readFileSync(manifestPath, 'utf8') : '';
    if (actual !== encoded) {
      console.error('FAIL: prototypes/corridor/data/manifest.json differs from deterministic build-data-manifest.mjs output');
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
        output: 'prototypes/corridor/data/manifest.json',
        check: checkOnly,
        sha256: sha256(Buffer.from(encoded, 'utf8')),
        jmdictRelease: manifest.jmdictPin.release,
        pools: summary,
      },
      null,
      2,
    ),
  );
}
