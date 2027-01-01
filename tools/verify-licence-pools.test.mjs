/* global process */
/**
 * Licence-Pool Firewall verification suite (PR-4).
 *
 * Enforces strict pool separation, zero-circular deterministic manifests,
 * declared pool ownership, Arphic Public License §2(a) modification notices,
 * strict per-field allowlisted KANJIDIC2 index schemas, reading-verified
 * 文化庁「異字同訓」 lookups, single JMdict/KANJIDIC2 release pinning,
 * in-memory near.json + sky-sem.json join parity, and full-digest packaged
 * output integrity across:
 *   1. Source tree (`prototypes/corridor/data/`)
 *   2. Real packaged PWA site (`scripts/build-corridor-site.mjs`)
 *   3. Real staged iOS embedded site (`scripts/build-ios-host.mjs --prepare` + `--embed`)
 *   4. Real staged desktop host + verified bundled site (`prototypes/bunki-desktop/`).
 */
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, test } from 'vitest';
import {
  POOL_ORDER,
  buildDataManifest,
  encodeDataManifest,
  validatePoolFileOwnership,
} from '../scripts/build-data-manifest.mjs';
import {
  CORRIDOR_BUILD_ONLY_EXCLUDED_ASSETS,
  corridorAssetFiles,
} from '../scripts/corridor-assets.mjs';
import { verifyArtifact } from '../scripts/verify-release-gates.mjs';

const require = createRequire(import.meta.url);
const { verifyBundledArtifact } = require('../prototypes/bunki-desktop/lib/artifact.cjs');
const { stageDesktopHost } = require('../prototypes/bunki-desktop/tools/host-stage.cjs');
const {
  BUNDLED_SITE_RELATIVE_PATH,
  stageDesktopSite,
  verifyPackagedLicencePools,
  verifyStagedDesktopSite,
} = require('../prototypes/bunki-desktop/tools/site-stage.cjs');

const REPO = resolve(fileURLToPath(new globalThis.URL('..', import.meta.url)));
const CORRIDOR = join(REPO, 'prototypes/corridor');
const DATA = join(CORRIDOR, 'data');

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readJson = (absPath) => JSON.parse(readFileSync(absPath, 'utf8'));

// Exact SHA-256 of the two immutable G5 build-time provenance fixtures pinned
// in data/share_alike/parts-graph/g5-inputs.json (parts.contract.test.mjs).
// Retained in source only; excluded from packaged runtime outputs via corridor-assets.mjs.
const PINNED_LEGACY_G5_FIXTURES = Object.freeze({
  'share_alike/parts-graph/bricks.json':
    '0353bb29d949261c0da9e6c647c4c9dd767687382b190626949cc2b84c22516d',
  'share_alike/parts-graph/component-selection.json':
    'b9a528437188ff2d091ea8ab8e30a3e717dd2a4424032f53179c19ec279bfcf5',
});

// Exact SHA-256 pinned allowlist ONLY for pre-existing, non-pool files whose bytes are
// cryptographically locked by upstream/contract verifiers outside PR-4:
//   - data/shared-study/registry.json: pinned by scripts/shared-study-pin.json (PR-5a owner).
//   - data/articles/library-candidates/index.json (+ its 107 bodies whose exact SHA-256s
//     are pinned inside index.json.bodies): locked against docs/content/library-20261003.jsonl
//     by prototypes/corridor/tools/verify-library-prototype-shelf.mjs + verify-feed.mjs.
// ZERO exemptions exist inside any of the 5 licence pools or any PR-4 file.
const PINNED_SHARED_STUDY_REGISTRY_SHA256 =
  '7f85b0b587f88a0279311e52779ccaf70b84654555d0dda0316217147a8b5ad1';
const PINNED_LIBRARY_CANDIDATES_INDEX_SHA256 =
  'f6bcf53f8f898b058f0a0d5bcee4b6aec74f7bbe1d455167e67f3f9dc462cde6';
const BINARY_PACKAGED_EXT_RE = /\.(?:m4a|png|webp|woff2|jpg|jpeg|gz|ico|icns)$/iu;
// Exact canonical SHA-256 of the ordered 7,693-word / 8,276-edge joined neighbor map, by V14's rules on the checked
// readings of 2026-12-25 (cross-verified against frozen sky-lab-vnext/src/lexical-relations.js: 0 mismatches in the
// 7,426 rows no checked reading touches; the frozen map had 8,273 edges).
const PINNED_V14_ORDERED_WORD_EDGES_SHA256 =
  'ce0262e1ce8a37458f41b1ad638133fe94ea6f6f02901a404690970a7b88ad7c';

const ARPHIC_LICENSE_SHA256 = '3a5e90c0957524a89e48203febcd4492ca4393678abaa7e5b4d70f3ff32b386d';
const IJI_PDF_SHA256 = '57ad033db96d0d035992c5cc0ffd2703db16ef2e84ccdbdff92d6851c7c0d3fb';
const IJI_ATTRIBUTION =
  '出典：文化審議会国語分科会「異字同訓」の漢字の使い分け例（報告）（文化庁，平成26年2月21日）を加工して作成';
const IJI_SOURCE_URL =
  'https://www.bunka.go.jp/seisaku/bunkashingikai/kokugo/hokoku/pdf/ijidokun_140221.pdf';
const ISO_WALL_CLOCK_RE = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/u;

const DR_PATTERNS = {
  busy_people: /^\d+\.(?:\d+|A)$/u,
  crowley: /^\d{1,5}$/u,
  gakken: /^\d{1,5}$/u,
  halpern_kkd: /^\d{1,5}$/u,
  halpern_kkld: /^\d{1,5}$/u,
  halpern_kkld_2ed: /^\d{1,5}$/u,
  halpern_njecd: /^\d{1,5}$/u,
  heisig: /^\d{1,5}$/u,
  heisig6: /^\d{1,5}$/u,
  henshall: /^\d{1,5}$/u,
  henshall3: /^\d{1,5}$/u,
  jf_cards: /^\d{1,5}$/u,
  kanji_in_context: /^\d{1,5}$/u,
  kodansha_compact: /^\d{1,5}$/u,
  maniette: /^\d{1,5}$/u,
  moro: /^\d{1,5}(?:P|X|PX)?$/u,
  nelson_c: /^\d{1,5}$/u,
  nelson_n: /^\d{1,5}$/u,
  oneill_kk: /^\d{1,5}$/u,
  oneill_names: /^\d{1,4}A?$/u,
  sakade: /^\d{1,5}$/u,
  sh_kk: /^\d{1,5}$/u,
  sh_kk2: /^\d{1,5}$/u,
  tutt_cards: /^\d{1,5}$/u,
};
const QC_PATTERNS = {
  skip: /^\d+-\d+-\d+$/u,
  sh_desc: /^\d+[a-z]\d+\.\d+$/u,
  four_corner: /^\d{4}\.\d$/u,
  deroo: /^\d{1,4}$/u,
};
const ALLOWED_MISCLASS = new Set(['posn', 'stroke_count', 'stroke_and_posn', 'stroke_diff']);
const ALLOWED_RADICAL_KEYS = new Set(['classical', 'nelson_c']);
const ALLOWED_MORO_KEYS = new Set(['value', 'volume', 'page']);
const ALLOWED_INDEX_ENTRY_KEYS = new Set([
  'character_form',
  'dictionaryReferences',
  'queryCodes',
  'grade',
  'strokeCounts',
  'radicals',
  'frequency',
  'jlptLevel',
]);

function makeScratchDir(prefix) {
  const scratchParent =
    process.env.CI && process.env.RUNNER_TEMP
      ? join(process.env.RUNNER_TEMP, 'bunki-licence-firewall')
      : join(homedir(), '.dharma/bunki/verifier-receipts/licence-firewall');
  mkdirSync(scratchParent, { recursive: true });
  return mkdtempSync(join(scratchParent, prefix));
}

describe('1. Source tree — zero-circular data/manifest.json, declared pool ownership & 5-pool isolation', () => {
  test('data/manifest.json matches independent build-data-manifest.mjs --check with zero circular self-read', () => {
    const builderSrc = readFileSync(join(REPO, 'scripts/build-data-manifest.mjs'), 'utf8');
    // Must NEVER read existing data/manifest.json inside buildDataManifest
    expect(builderSrc).not.toContain('JSON.parse(readFileSync(manifestPath');
    // Single writer: build_corridor.py delegates manifest generation to scripts/build-data-manifest.mjs
    const buildCorridorPy = readFileSync(join(CORRIDOR, 'tools/build_corridor.py'), 'utf8');
    expect(buildCorridorPy).toContain('build-data-manifest.mjs');
    expect(buildCorridorPy).not.toContain('(out / "manifest.json").write_text');

    const expected = encodeDataManifest(buildDataManifest(REPO));
    const actual = readFileSync(join(DATA, 'manifest.json'), 'utf8');
    expect(actual).toBe(expected);
    const out = execFileSync(
      process.execPath,
      [join(REPO, 'scripts/build-data-manifest.mjs'), '--check'],
      {
        cwd: REPO,
        encoding: 'utf8',
      },
    );
    const parsed = JSON.parse(out);
    expect(parsed.check).toBe(true);
    expect(Object.keys(parsed.pools)).toEqual([...POOL_ORDER]);
    // Counts computed live from real files
    expect(parsed.counts).toEqual({
      passages: 156,
      articleFiles: 156,
      words: 8407,
      kanji: 2582,
      radicals: 926,
      idioms: 900,
      semHeads: 82,
    });
  }, 20_000);

  test('buildDataManifest rebuilds cleanly with NO pre-existing manifest.json and rejects misplaced proprietary_safe payloads', () => {
    const tmp = makeScratchDir('manifest-neg-');
    try {
      // Build a minimal valid data dir with ZERO pre-existing manifest.json
      const dataDir = join(tmp, 'data');
      mkdirSync(join(dataDir, 'articles'), { recursive: true });
      for (const pool of POOL_ORDER) mkdirSync(join(dataDir, pool), { recursive: true });
      writeFileSync(join(dataDir, 'articles/a1.json'), '{"id":"a1"}\n');
      writeFileSync(
        join(dataDir, 'articles/index.json'),
        JSON.stringify({ articles: [{ id: 'a1', file: 'a1.json' }] }),
      );
      copyFileSync(join(DATA, 'jmdict-pin.json'), join(dataDir, 'jmdict-pin.json'));
      writeFileSync(
        join(dataDir, 'share_alike/words.json'),
        JSON.stringify({ pool: 'share_alike', words: { 町: {} } }),
      );
      writeFileSync(
        join(dataDir, 'share_alike/kanji.json'),
        JSON.stringify({ pool: 'share_alike', kanji: { 町: {} }, radicals: { 田: {} } }),
      );
      writeFileSync(
        join(dataDir, 'share_alike/idioms.json'),
        JSON.stringify({ pool: 'share_alike', idioms: [], cap: 900, totalCandidates: 0 }),
      );
      writeFileSync(
        join(dataDir, 'proprietary_safe/sem.json'),
        JSON.stringify({ pool: 'proprietary_safe', edges: { 町: [] } }),
      );
      writeFileSync(
        join(dataDir, 'arphic_copyleft/index.json'),
        JSON.stringify({
          pool: 'arphic_copyleft',
          licence: 'Arphic Public License',
          licenceFile: 'ARPHIC-PUBLIC-LICENSE.txt',
          modifiedDate: '2026-12-08',
          modificationNotice: 'Modified on 2026-12-08 (Arphic Public License §2(a)).',
        }),
      );
      writeFileSync(
        join(dataDir, 'gov_cc_by/sample.json'),
        JSON.stringify({
          pool: 'gov_cc_by',
          licence: 'CC BY 4.0',
          attribution: IJI_ATTRIBUTION,
          noEndorsement: 'Not endorsed.',
        }),
      );
      writeFileSync(
        join(dataDir, 'original/orig.json'),
        JSON.stringify({ pool: 'original', entries: [] }),
      );

      // Succeeds with NO existing manifest.json at all
      expect(existsSync(join(dataDir, 'manifest.json'))).toBe(false);
      const fresh = buildDataManifest(REPO, dataDir);
      expect(fresh.counts).toEqual({
        passages: 1,
        articleFiles: 1,
        words: 1,
        kanji: 1,
        radicals: 1,
        idioms: 0,
        semHeads: 1,
      });

      // Negative 1: Copying proprietary_safe/sky-sem.json into share_alike/ under a disguised .json filename MUST FAIL
      const disguisedPath = join(dataDir, 'share_alike/innocent-extra.json');
      const skySemBytes = readFileSync(join(DATA, 'proprietary_safe/sky-sem.json'));
      writeFileSync(disguisedPath, skySemBytes);
      expect(() => buildDataManifest(REPO, dataDir)).toThrow(/Pool ownership mismatch/u);

      // Negative 2: Even if "pool" is stripped/rewritten to "share_alike", structural "sem" array MUST FAIL
      const stripped = JSON.parse(skySemBytes.toString('utf8'));
      stripped.pool = 'share_alike';
      writeFileSync(disguisedPath, JSON.stringify(stripped));
      expect(() => buildDataManifest(REPO, dataDir)).toThrow(/Proprietary semantic-link payload/u);
      rmSync(disguisedPath, { force: true });

      // Negative 3: Extension-agnostic cross-pool byte & JSON firewall — copying proprietary_safe/sky-sem.json
      // (both verbatim AND stripped) into share_alike/extras.txt MUST FAIL!
      copyFileSync(
        join(DATA, 'proprietary_safe/sky-sem.json'),
        join(dataDir, 'proprietary_safe/sky-sem.json'),
      );
      const txtDisguise = join(dataDir, 'share_alike/extras.txt');
      writeFileSync(txtDisguise, skySemBytes);
      expect(() => buildDataManifest(REPO, dataDir)).toThrow(
        /Cross-pool proprietary_safe payload match/u,
      );
      writeFileSync(txtDisguise, JSON.stringify(stripped));
      expect(() => buildDataManifest(REPO, dataDir)).toThrow(/Proprietary semantic-link payload/u);
      rmSync(txtDisguise, { force: true });

      // Negative 4: Copying proprietary_safe/sky-sem.json verbatim to original/extras.dat MUST ALSO FAIL
      const datDisguise = join(dataDir, 'original/extras.dat');
      writeFileSync(datDisguise, skySemBytes);
      expect(() => buildDataManifest(REPO, dataDir)).toThrow(
        /Cross-pool proprietary_safe payload match/u,
      );
      rmSync(datDisguise, { force: true });

      // Negative 5: Direct ownership validator rejects renamed sem.json / kanken.json copies in share_alike
      expect(() =>
        validatePoolFileOwnership(
          'share_alike',
          'disguised-sem.json',
          readFileSync(join(DATA, 'proprietary_safe/sem.json')),
        ),
      ).toThrow(/Pool ownership mismatch/u);
      const strippedSem = JSON.parse(readFileSync(join(DATA, 'proprietary_safe/sem.json'), 'utf8'));
      delete strippedSem.pool;
      expect(() =>
        validatePoolFileOwnership(
          'share_alike',
          'disguised-sem.json',
          Buffer.from(JSON.stringify(strippedSem)),
        ),
      ).toThrow(/Proprietary semantic-edge map/u);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('all 5 licence pools exist with exact digests, zero legacy leaks, zero private machine paths outside pinned G5 fixtures', () => {
    const manifest = readJson(join(DATA, 'manifest.json'));
    expect(manifest.built).toBe('deterministic — no clock, no rng');
    expect(Object.keys(manifest.pools)).toEqual([...POOL_ORDER]);
    expect(Object.keys(manifest.poolMetadata)).toEqual([...POOL_ORDER]);
    expect(manifest.excludedFromPackagedRuntime).toEqual([...CORRIDOR_BUILD_ONLY_EXCLUDED_ASSETS]);
    expect(existsSync(join(DATA, 'share_alike/animcjk'))).toBe(false);
    expect(existsSync(join(DATA, 'parts-graph'))).toBe(false);

    const manifestText = readFileSync(join(DATA, 'manifest.json'), 'utf8');
    expect(manifestText).not.toMatch(/\/Users\/|\/home\//u);
    expect(manifestText).not.toMatch(ISO_WALL_CLOCK_RE);

    for (const pool of POOL_ORDER) {
      const files = manifest.pools[pool];
      expect(files.length).toBeGreaterThan(0);
      for (const rel of files) {
        const abs = join(DATA, pool, rel);
        expect(existsSync(abs), `missing data/${pool}/${rel}`).toBe(true);
        const bytes = readFileSync(abs);
        const digest = sha256(bytes);
        expect(manifest.poolFileDigests[pool][rel]).toEqual({
          bytes: bytes.length,
          sha256: digest,
        });
        validatePoolFileOwnership(pool, rel, bytes);

        if (rel.endsWith('.json')) {
          const poolRel = `${pool}/${rel}`;
          if (Object.hasOwn(PINNED_LEGACY_G5_FIXTURES, poolRel)) {
            expect(digest).toBe(PINNED_LEGACY_G5_FIXTURES[poolRel]);
          } else {
            const text = bytes.toString('utf8');
            expect(text, `private machine path in data/${poolRel}`).not.toMatch(
              /\/Users\/|\/home\//u,
            );
          }
        }
      }
    }
  });

  test('radicals214.json is in share_alike, listed in manifest, and carries all 214 Kangxi radicals', () => {
    const manifest = readJson(join(DATA, 'manifest.json'));
    expect(manifest.pools.share_alike).toContain('radicals214.json');
    const radicals = readJson(join(DATA, 'share_alike/radicals214.json'));
    expect(Object.keys(radicals)).toHaveLength(214);
  });

  test('proprietary_safe/word-guide/ carries all 16 verified shards with pool metadata, manifest digests, and distribution parity', () => {
    const manifest = readJson(join(DATA, 'manifest.json'));
    const expectedShards = Array.from(
      { length: 16 },
      (_, idx) => `word-guide/w-${String(idx).padStart(2, '0')}.json`,
    );
    const actualShards = manifest.pools.proprietary_safe.filter((rel) =>
      rel.startsWith('word-guide/'),
    );
    expect(actualShards).toEqual(expectedShards);

    // Distribution metadata for proprietary_safe stays intact and non-empty
    const meta = manifest.poolMetadata.proprietary_safe;
    expect(meta.licence).toBe('CC0-1.0 / CC BY 4.0 / proprietary-safe curated');
    expect(meta.licenceUrl).toBe('https://creativecommons.org/publicdomain/zero/1.0/');
    expect(meta.description).toMatch(/proprietary-safe/u);

    const excludedSet = new Set(CORRIDOR_BUILD_ONLY_EXCLUDED_ASSETS);
    const sourceAssets = new Set(
      corridorAssetFiles(CORRIDOR).map((p) => p.slice(CORRIDOR.length + 1)),
    );
    let totalGuideWords = 0;
    for (const rel of expectedShards) {
      const abs = join(DATA, 'proprietary_safe', rel);
      expect(existsSync(abs), `missing data/proprietary_safe/${rel}`).toBe(true);
      const bytes = readFileSync(abs);
      expect(manifest.poolFileDigests.proprietary_safe[rel]).toEqual({
        bytes: bytes.length,
        sha256: sha256(bytes),
      });
      validatePoolFileOwnership('proprietary_safe', rel, bytes);
      const text = bytes.toString('utf8');
      expect(text, `private machine path in data/proprietary_safe/${rel}`).not.toMatch(
        /\/Users\/|\/home\//u,
      );
      const doc = JSON.parse(text);
      expect(doc.v).toBe(1);
      expect(doc.pool).toBe('proprietary_safe');
      expect(doc.words && typeof doc.words === 'object' && !Array.isArray(doc.words)).toBe(true);
      const wordCount = Object.keys(doc.words).length;
      expect(wordCount, `empty shard ${rel}`).toBeGreaterThan(0);
      totalGuideWords += wordCount;

      const siteRel = `data/proprietary_safe/${rel}`;
      expect(excludedSet.has(siteRel), `${siteRel} must not be excluded from distribution`).toBe(
        false,
      );
      expect(sourceAssets.has(siteRel), `corridorAssetFiles missing ${siteRel}`).toBe(true);
    }
    expect(totalGuideWords).toBeGreaterThan(0);

    // 108 earlier files + 16 guides + the next example shard. The two pins travel alongside.
    const exampleFiles = manifest.pools.proprietary_safe.filter((rel) =>
      rel.startsWith('examples/s-'),
    );
    const expectedExamples = Array.from(
      { length: 24 },
      (_, n) => 'examples/s-' + String(n).padStart(2, '0') + '.json',
    );
    expect(exampleFiles).toEqual(expectedExamples);
    const exampleMetadata = readJson(join(DATA, 'proprietary_safe/examples/manifest.json'));
    expect(exampleMetadata.sharding.sentenceShards).toBe(expectedExamples.length);
    let sentenceCount = 0;
    for (const rel of expectedExamples) {
      const file = readFileSync(join(DATA, 'proprietary_safe', rel));
      expect(manifest.poolFileDigests.proprietary_safe[rel]).toEqual({
        bytes: file.length,
        sha256: sha256(file),
      });
      expect(sourceAssets.has('data/proprietary_safe/' + rel)).toBe(true);
      expect(excludedSet.has('data/proprietary_safe/' + rel)).toBe(false);
      const rows = JSON.parse(file.toString('utf8'));
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.length).toBeLessThanOrEqual(2000);
      if (rel !== expectedExamples.at(-1)) expect(rows).toHaveLength(2000);
      sentenceCount += rows.length;
    }
    expect(exampleMetadata.coverage.sentences).toBe(sentenceCount);
    const distributedPoolFiles = POOL_ORDER.reduce(
      (sum, pool) =>
        sum + manifest.pools[pool].filter((rel) => !excludedSet.has(`data/${pool}/${rel}`)).length,
      0,
    );
    // 125 from the room's line + 114 from the second encounter (shelf-links x96, example-links x17, shape-tails.mjs)
    // and one for the words' other readings (other-readings.mjs), so that a question has one right answer;
    // and one for what a kanji means in everyday words (kanji-labels.mjs);
    // plus radical-strokes.json and radical-alikes.json for the one radical page
    expect(distributedPoolFiles).toBe(243);
    expect(distributedPoolFiles + 2).toBe(245);
  });
});

describe('2. share_alike/near.json — strict licence-pool firewall, isolated run & in-memory join parity', () => {
  test('build-near.py --check passes and runs cleanly in an isolated directory with ONLY sky.json (no sky-sem.json)', () => {
    const builderSrc = readFileSync(join(CORRIDOR, 'tools/build-near.py'), 'utf8');
    expect(builderSrc).not.toContain('open(SEM');
    expect(builderSrc).not.toMatch(/read_(?:bytes|text)\([^)]*sky-sem/u);

    const out = execFileSync('python3', ['-I', join(CORRIDOR, 'tools/build-near.py'), '--check'], {
      cwd: REPO,
      encoding: 'utf8',
    });
    expect(JSON.parse(out).check).toBe(true);

    // True runtime isolation proof: copy ONLY sky.json into an empty temp directory with no sky-sem.json
    const tmp = makeScratchDir('near-isolated-');
    try {
      const isoSky = join(tmp, 'sky.json');
      const isoNear = join(tmp, 'near.json');
      copyFileSync(join(DATA, 'share_alike/sky.json'), isoSky);
      execFileSync(
        'python3',
        ['-I', join(CORRIDOR, 'tools/build-near.py'), '--input', isoSky, '--output', isoNear],
        { cwd: tmp, encoding: 'utf8' },
      );
      expect(readFileSync(isoNear)).toEqual(readFileSync(join(DATA, 'share_alike/near.json')));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('near.json has zero meaningLinks, zero proprietary_safe refs, zero timestamps, exact share_alike ties', () => {
    const raw = readFileSync(join(DATA, 'share_alike/near.json'), 'utf8');
    expect(raw).not.toMatch(/\/Users\/|\/home\//u);
    expect(raw).not.toMatch(ISO_WALL_CLOCK_RE);

    const near = JSON.parse(raw);
    expect(near.pool).toBe('share_alike');
    expect(near.licence).toBe('CC BY-SA 4.0');
    expect(near.licenceUrl).toContain('creativecommons.org/licenses/by-sa/4.0');
    expect(near.built).toBe('deterministic — no clock, no rng');
    expect(near.sources).toHaveLength(1);
    expect(near.sources[0].path).toBe('prototypes/corridor/data/share_alike/sky.json');
    expect(near.sources[0].pool).toBe('share_alike');
    expect(near.sources[0].sha256).toBe(sha256(readFileSync(join(DATA, 'share_alike/sky.json'))));
    expect(Object.hasOwn(near.counts, 'wordsWithMeaningLinks')).toBe(false);

    for (const [word, entry] of Object.entries(near.words)) {
      expect(Object.hasOwn(entry, 'meaningLinks'), `meaningLinks leaked on ${word}`).toBe(false);
    }

    expect(near.counts).toEqual({
      words: 7693,
      wordsWithAnyNeighbour: 2962,
      wordsWithTheSameNativeReadingInAnotherKanji: 361,
      wordsThatSoundTheSameAsAnother: 1491,
      wordsOneSoundFromAnother: 2073,
      ofThoseOneWordInTwoKanjiByReadingAndFirstGloss: 22,
      kanji: 2035,
      kanjiWithAnyNeighbour: 806,
      kanjiSharingAKun: 333,
      kanjiSharingASoundPart: 418,
      kanjiDifferingInTheRadicalOnly: 256,
    });
  });

  test('in-memory join of share_alike/near.json + proprietary_safe/sky-sem.json matches V14 exact ordered edge-by-edge parity across all 8,276 word edges', async () => {
    const sky = readJson(join(DATA, 'share_alike/sky.json'));
    const near = readJson(join(DATA, 'share_alike/near.json'));
    const skySem = readJson(join(DATA, 'proprietary_safe/sky-sem.json'));
    const stars = readJson(join(CORRIDOR, 'sky/star6/sky-stars.json'));
    const hideSet = new Set(Array.isArray(stars.hide) ? stars.hide : []);

    expect(skySem.pool).toBe('proprietary_safe');
    expect(skySem.sem).toHaveLength(704);

    // Pure in-memory join following V14 lexical-relations.js exact REL_PRIO, direction & native ordering
    const REL_PRIO = { syn: 0, ant: 1, reg: 2, fam: 3, col: 4, thm: 5 };
    const wIdxByText = new Map();
    for (let wi = 0; wi < sky.words.length; wi += 1) {
      const wt = sky.words[wi]?.[0];
      if (wt && !wIdxByText.has(wt)) wIdxByText.set(wt, wi);
    }
    const semByWord = new Map();
    const pushSem = (word, edge) => {
      if (!semByWord.has(word)) semByWord.set(word, []);
      semByWord.get(word).push(edge);
    };
    const symmetric = new Set(['syn', 'ant', 'reg', 'fam']);
    for (const [a, b, rel, note] of skySem.sem) {
      pushSem(a, [b, rel, note, 'from here']);
      if (wIdxByText.has(b) && symmetric.has(rel)) pushSem(b, [a, rel, note, 'to here']);
    }

    const joinedWords = {};
    for (const [word, entry] of Object.entries(near.words)) joinedWords[word] = { ...entry };
    for (const [word, ml] of semByWord) {
      joinedWords[word] = { ...(joinedWords[word] || {}), meaningLinks: ml };
    }

    let joinedWordsCount = 0;
    let rawSemEdges = 0;
    let displayedSemEdges = 0;
    let rawShareAlikeEdges = 0;
    let displayedShareAlikeEdges = 0;
    let wordsWithMeaningLinks = 0;
    const orderedByWordIdx = new Map();
    const canonicalOrderedRows = [];

    for (let wi = 0; wi < sky.words.length; wi += 1) {
      const word = sky.words[wi][0];
      const entry = joinedWords[word] || null;
      if (!entry) {
        orderedByWordIdx.set(wi, {
          sameNative: [],
          soundsSame: [],
          similarSound: [],
          synonyms: [],
        });
        continue;
      }
      joinedWordsCount += 1;

      const nativeRaw = entry.sameNativeReadingOtherKanji || [];
      const sameRaw = entry.soundsTheSame || [];
      const apartRaw = entry.oneSoundApart || [];
      rawShareAlikeEdges += nativeRaw.length + sameRaw.length + apartRaw.length;

      const sameNative = [];
      const seenSame = new Set([wi]);
      const nativeSorted = [...nativeRaw].sort(
        (a, b) => (b[4] ? 1 : 0) - (a[4] ? 1 : 0) || (b[3] || 0) - (a[3] || 0),
      );
      for (const row of nativeSorted) {
        const owi = wIdxByText.get(row[0]);
        if (owi == null || hideSet.has(owi) || seenSame.has(owi)) continue;
        seenSame.add(owi);
        sameNative.push([row[0], owi, Boolean(row[4])]);
        displayedShareAlikeEdges += 1;
      }

      const soundsSame = [];
      for (const row of sameRaw) {
        const owi = wIdxByText.get(row[0]);
        if (owi == null || hideSet.has(owi) || seenSame.has(owi)) continue;
        seenSame.add(owi);
        soundsSame.push([row[0], owi]);
        displayedShareAlikeEdges += 1;
        if (soundsSame.length >= 6) break;
      }

      const similarSound = [];
      const seenApart = new Set([wi]);
      for (const row of apartRaw) {
        const owi = wIdxByText.get(row[0]);
        if (owi == null || hideSet.has(owi) || seenApart.has(owi)) continue;
        seenApart.add(owi);
        similarSound.push([row[0], owi]);
        displayedShareAlikeEdges += 1;
        if (similarSound.length >= 6) break;
      }

      const synonyms = [];
      if (entry.meaningLinks) {
        wordsWithMeaningLinks += 1;
        rawSemEdges += entry.meaningLinks.length;
        const sortedLinks = [...entry.meaningLinks].sort(
          (a, b) =>
            (REL_PRIO[a[1]] ?? 9) - (REL_PRIO[b[1]] ?? 9) ||
            (a[3] === 'from here' ? 0 : 1) - (b[3] === 'from here' ? 0 : 1),
        );
        const seenSem = new Set([wi]);
        for (const row of sortedLinks) {
          const [oText, rel, note, dir] = row;
          const owi = wIdxByText.get(oText);
          if (owi == null || hideSet.has(owi) || seenSem.has(owi)) continue;
          seenSem.add(owi);
          synonyms.push([oText, owi, rel, dir, note || '']);
          displayedSemEdges += 1;
          if (synonyms.length >= 6) break;
        }
      }

      orderedByWordIdx.set(wi, { sameNative, soundsSame, similarSound, synonyms });
      canonicalOrderedRows.push([wi, word, sameNative, soundsSame, similarSound, synonyms]);
    }

    expect(joinedWordsCount).toBe(3203);
    expect(wordsWithMeaningLinks).toBe(382);
    expect(rawSemEdges).toBe(1054);
    expect(rawShareAlikeEdges).toBe(7717);
    expect(rawSemEdges + rawShareAlikeEdges).toBe(8771);
    expect(displayedSemEdges).toBe(809);
    expect(displayedShareAlikeEdges).toBe(7467);
    expect(displayedSemEdges + displayedShareAlikeEdges).toBe(8276);

    // Unconditional CI-wide exact ordered 8,276-edge digest pin (holds even without local sky-lab-vnext!)
    expect(sha256(JSON.stringify(canonicalOrderedRows))).toBe(PINNED_V14_ORDERED_WORD_EDGES_SHA256);

    // Explicit ordered regression guard: 歩く's REL_PRIO-sorted semantic neighbours preserve 立ち止まる first
    const walkIdx = wIdxByText.get('歩く');
    expect(walkIdx).toBeTypeOf('number');
    expect(orderedByWordIdx.get(walkIdx).synonyms.map(([t, , rel, dir]) => [t, rel, dir])).toEqual([
      ['立ち止まる', 'ant', 'from here'],
      ['歩む', 'reg', 'from here'],
      ['散歩', 'fam', 'from here'],
      ['歩行', 'fam', 'from here'],
      ['徒歩', 'fam', 'from here'],
      ['歩道', 'fam', 'from here'],
    ]);

    // When frozen V14 sky-lab-vnext & pre-split near-it/near.json are present on disk, verify 0 mismatches
    // edge-by-edge across ALL 7,693 sky words against the actual frozen V14 createLexicalRelationsEngine!
    const v14ResolverPath = join(homedir(), '.dharma/bunki/sky-lab-vnext/src/lexical-relations.js');
    const preSplitNearPath = join(
      homedir(),
      '.dharma/bunki/PROGRAM/universe-level-up/near-it/near.json',
    );
    if (existsSync(v14ResolverPath) && existsSync(preSplitNearPath)) {
      const { createLexicalRelationsEngine } = await import(pathToFileURL(v14ResolverPath).href);
      const preSplitNear = readJson(preSplitNearPath);
      const iji = readJson(join(DATA, 'gov_cc_by/iji-dokun/in-the-sky.json'));
      const kanjiByChar = new Map();
      sky.kanji.forEach((k, idx) => {
        if (k?.[0] && !kanjiByChar.has(k[0])) kanjiByChar.set(k[0], idx);
      });
      const baseArgs = {
        starRecords: sky.kanji.map((k) => ({ ch: k[0], radPart: -1 })),
        wordRows: sky.words,
        wordsOf: stars.wordsOf,
        parts: sky.parts,
        wordByText: wIdxByText,
        kanjiByChar,
        ijiDokunData: iji,
        hideWordSet: hideSet,
      };
      const engPreSplit = createLexicalRelationsEngine({ ...baseArgs, nearData: preSplitNear });
      const engJoined = createLexicalRelationsEngine({
        ...baseArgs,
        nearData: { ...near, words: joinedWords },
      });

      const proj = (r) => ({
        sameNative: r.sameNative.map((x) => [x.text, x.id, x.sameWord]),
        soundsSame: r.soundsSame.map((x) => [x.text, x.id]),
        similarSound: r.similarSound.map((x) => [x.text, x.id]),
        synonyms: r.synonyms.map((x) => [x.text, x.id, x.rel, x.dir]),
      });

      // The checked list (tools/word-corrections.json) gave some words another reading, and so other neighbours; and its
      // meanings tell apart pairs whose old lines were the same (暑い, 熱い), which ends "one word in two kanji". Every
      // row those readings do not touch must still be the frozen one, in the same order but for that mark.
      const reread = new Set(
        readJson(join(CORRIDOR, 'tools/word-corrections.json'))
          .words.filter((row) => row[3])
          .map(([word]) => word),
      );
      const touched = (r) =>
        [...r.sameNative, ...r.soundsSame, ...r.similarSound].some(([text]) => reread.has(text));
      const unmarked = (r) => ({
        ...r,
        sameNative: r.sameNative.map(([text, id]) => [text, id]).sort((a, b) => a[1] - b[1]),
      });

      let v14EdgeTotal = 0;
      let v14Mismatches = 0;
      let rowsKept = 0;
      for (let wi = 0; wi < sky.words.length; wi += 1) {
        const ref = proj(engPreSplit.getWordRelations(wi));
        const got = proj(engJoined.getWordRelations(wi));
        const local = orderedByWordIdx.get(wi);
        const localProj = {
          sameNative: local.sameNative,
          soundsSame: local.soundsSame,
          similarSound: local.similarSound,
          synonyms: local.synonyms.map(([t, id, rel, dir]) => [t, id, rel, dir]),
        };
        v14EdgeTotal +=
          ref.sameNative.length +
          ref.soundsSame.length +
          ref.similarSound.length +
          ref.synonyms.length;
        if (JSON.stringify(got) !== JSON.stringify(localProj)) v14Mismatches += 1;
        if (reread.has(sky.words[wi][0]) || touched(ref) || touched(got)) continue;
        rowsKept += 1;
        if (JSON.stringify(unmarked(ref)) !== JSON.stringify(unmarked(got))) v14Mismatches += 1;
      }
      expect(v14Mismatches).toBe(0);
      expect(rowsKept).toBeGreaterThan(7000);
      expect(v14EdgeTotal).toBe(8273);
    }
  });
});

describe('3. gov_cc_by/iji-dokun/ — official 文化庁 dataset, CC BY 4.0, PDF verification & reading guard', () => {
  test('build-iji-dokun.py --check passes cleanly without external source directory', () => {
    const out = execFileSync(
      'python3',
      ['-I', join(CORRIDOR, 'tools/build-iji-dokun.py'), '--check'],
      {
        cwd: REPO,
        encoding: 'utf8',
      },
    );
    const parsed = JSON.parse(out);
    expect(parsed.check).toBe(true);
    expect(parsed.counts).toEqual({
      entries: 133,
      forms: 309,
      unverified: 0,
      skyWords: 290,
      byWordReadingEntries: 294,
      entriesMatchedInSky: 127,
    });
  });

  test('entries.json, in-the-sky.json, PROVENANCE.json, NOTICE.txt preserve structure, attribution, PDF verification & reading guard', () => {
    const dir = join(DATA, 'gov_cc_by/iji-dokun');
    for (const name of ['entries.json', 'in-the-sky.json', 'PROVENANCE.json', 'NOTICE.txt']) {
      const text = readFileSync(join(dir, name), 'utf8');
      expect(text, `private path in ${name}`).not.toMatch(/\/Users\/|\/home\//u);
      expect(text, `wall-clock timestamp in ${name}`).not.toMatch(ISO_WALL_CLOCK_RE);
    }

    const entriesDoc = readJson(join(dir, 'entries.json'));
    const skyDoc = readJson(join(dir, 'in-the-sky.json'));
    const provDoc = readJson(join(dir, 'PROVENANCE.json'));
    const noticeText = readFileSync(join(dir, 'NOTICE.txt'), 'utf8');

    for (const doc of [entriesDoc, skyDoc, provDoc]) {
      expect(doc.pool).toBe('gov_cc_by');
      expect(doc.licence).toBe('CC BY 4.0');
      expect(doc.licenceUrl).toBe('https://creativecommons.org/licenses/by/4.0/legalcode');
      expect(doc.attribution).toBe(IJI_ATTRIBUTION);
      expect(doc.noEndorsement).toMatch(/not published|not .*endorsed/iu);
      expect(doc.source.url).toBe(IJI_SOURCE_URL);
      expect(doc.source.sha256).toBe(IJI_PDF_SHA256);
      expect(doc.verification.verified_against_pdf).toBe(true);
      expect(doc.verification.unverified_count).toBe(0);
    }
    expect(noticeText).toContain(IJI_ATTRIBUTION);
    expect(noticeText).toContain(IJI_SOURCE_URL);
    expect(noticeText).toContain(IJI_PDF_SHA256);

    // Entries 005, 023, 043 visually verified verbatim against PDF
    const byId = new Map(entriesDoc.entries.map((e) => [e.id, e]));
    expect(entriesDoc.entries).toHaveLength(133);
    expect(byId.get('005')?.reading).toBe('あし');
    expect(byId.get('005')?.source_page).toBe(9);
    expect(byId.get('005')?.forms.map((f) => f.surface)).toEqual(['足', '脚']);
    expect(byId.get('005')?.verified_against_pdf).toBe(true);

    expect(byId.get('023')?.reading).toBe('うたう');
    expect(byId.get('023')?.source_page).toBe(11);
    expect(byId.get('023')?.forms.map((f) => f.surface)).toEqual(['歌う', '謡う']);
    expect(byId.get('023')?.forms[1]?.source_page).toBe(12);
    expect(byId.get('023')?.forms[1]?.ruby).toEqual([{ text: 'たかさご', over: '高砂' }]);
    expect(byId.get('023')?.verified_against_pdf).toBe(true);

    expect(byId.get('043')?.reading).toBe('かかる・かける');
    expect(byId.get('043')?.source_page).toBe(15);
    expect(byId.get('043')?.forms.map((f) => f.surface)).toEqual([
      '掛かる・掛ける',
      '懸かる・懸ける',
      '架かる・架ける',
      '係る',
      '賭ける',
    ]);
    expect(byId.get('043')?.verified_against_pdf).toBe(true);

    let totalForms = 0;
    for (const entry of entriesDoc.entries) {
      expect(entry.unsure).toBeUndefined();
      expect(entry.verified_against_pdf).toBe(true);
      expect(entry.source_page).toBeGreaterThanOrEqual(8);
      expect(entry.printed_page).toBe(entry.source_page - 4);
      for (const fn of entry.footnote_notes) expect(fn.note_scope).toBe('entry');
      for (const form of entry.forms) {
        totalForms += 1;
        expect(form.note_scope).toBe('form');
        expect(form.kanji).toBe(form.surface);
        expect(form.surfaces.join('・')).toBe(form.surface);
        expect(form.okurigana).toHaveLength(form.surfaces.length);
        for (let i = 0; i < form.surfaces.length; i += 1) {
          expect(form.surfaces[i].endsWith(form.okurigana[i])).toBe(true);
        }
      }
    }
    expect(totalForms).toBe(309);

    // 290 spelling-matched words + strictly-official 文化庁 byWordReading guard (ZERO share_alike readings copied!)
    expect(Object.keys(skyDoc.words)).toHaveLength(290);
    expect(Object.keys(skyDoc.byWordReading)).toHaveLength(294);
    // 本 carries ONLY 文化庁's もと (NEVER share_alike's ほん)
    expect(skyDoc.words['本'].officialReadings).toEqual(['もと']);
    expect(JSON.stringify(skyDoc.words['本'])).not.toContain('ほん');
    expect(skyDoc.byWordReading['本|もと']).toBeDefined();
    expect(skyDoc.byWordReading['本|ほん']).toBeUndefined();
    expect(skyDoc.byWordReading['下|もと']).toBeDefined();
    expect(skyDoc.byWordReading['下|した']).toBeUndefined();
    expect(skyDoc.byWordReading['止める|とめる']).toBeDefined();
    expect(skyDoc.byWordReading['止める|やめる']).toBeUndefined();
    expect(skyDoc.byWordReading['臭い|におい']).toBeDefined();
    expect(skyDoc.byWordReading['臭い|くさい']).toBeUndefined();
    expect(skyDoc.byWordReading['行く|いく']).toBeDefined();
    expect(skyDoc.byWordReading['行く|ゆく']).toBeDefined();
    expect(skyDoc.byWordReading['町|まち']).toBeDefined();
    expect(skyDoc.words['帰る'].group_source_page).toBe(14);
    expect(skyDoc.words['帰る'].source_page).toBe(15);

    for (const [word, row] of Object.entries(skyDoc.words)) {
      expect(typeof row.reading).toBe('string');
      expect(Array.isArray(row.officialReadings) && row.officialReadings.length > 0).toBe(true);
      expect(typeof row.means).toBe('string');
      expect(typeof row.examples).toBe('string');
      // ZERO share_alike sky.json reading metadata copied into gov_cc_by
      expect(Object.hasOwn(row, 'skyReadings')).toBe(false);
      expect(Object.hasOwn(row, 'readingMatches')).toBe(false);
      expect(Object.hasOwn(row, 'pdfPage')).toBe(false);
      expect(row.group_source_page).toBeGreaterThanOrEqual(8);
      expect(row.source_page).toBeGreaterThanOrEqual(row.group_source_page);
      expect(Array.isArray(row.others)).toBe(true);
      for (const other of row.others) {
        expect(Object.hasOwn(other, 'inTheSkyReadingMatched')).toBe(false);
      }
      expect(Array.isArray(row.footnotes)).toBe(true);
      expect(row.note_scope).toBe('form');
      expect(row.footnote_scope).toBe('entry');
      expect(row.verified_against_pdf).toBe(true);
      expect(word.endsWith(row.okurigana)).toBe(true);
      for (const r of row.officialReadings) {
        expect(
          skyDoc.byWordReading[`${word}|${r}`],
          `missing byWordReading ${word}|${r}`,
        ).toBeDefined();
      }
    }
  });
});

describe('4. arphic_copyleft/animcjk/ isolation and original/animcjk-equivalence.json split', () => {
  test('build-animcjk-equivalence.mjs --check passes and preserves 1947 approved + 187 rejected', () => {
    execFileSync(
      process.execPath,
      [join(CORRIDOR, 'tools/build-animcjk-equivalence.mjs'), '--check'],
      {
        cwd: REPO,
        encoding: 'utf8',
      },
    );

    const eqPath = join(DATA, 'original/animcjk-equivalence.json');
    expect(existsSync(eqPath)).toBe(true);
    expect(existsSync(join(DATA, 'share_alike/animcjk'))).toBe(false);
    expect(existsSync(join(DATA, 'arphic_copyleft/animcjk/equivalence.json'))).toBe(false);

    const eq = readJson(eqPath);
    expect(eq.pool).toBe('original');
    expect(eq.counts).toEqual({ checked: 2134, approved: 1947, rejected: 187 });
    expect(eq.approved).toHaveLength(1947);
    expect(Object.keys(eq.rejected)).toHaveLength(187);
    expect(eq.approved).toContain('永');
    expect(eq.approved).toContain('滅');
    expect(eq.approved).not.toContain('経');
    expect(eq.approved).not.toContain('衷');

    expect(eq.inputs.strokes.sha256).toBe(
      sha256(readFileSync(join(DATA, 'share_alike/strokes.json'))),
    );
    expect(Object.keys(eq.inputs.animcjkShards)).toHaveLength(16);
    for (let s = 0; s < 16; s += 1) {
      const sid = s.toString(16).padStart(2, '0');
      const shardBytes = readFileSync(join(DATA, `arphic_copyleft/animcjk/${sid}.json`));
      expect(eq.inputs.animcjkShards[sid].sha256).toBe(sha256(shardBytes));
    }
  });

  test('arphic_copyleft/animcjk/ keeps unaltered ARPHIC-PUBLIC-LICENSE.txt and per-file Arphic §2(a) how+when notices', () => {
    const dir = join(DATA, 'arphic_copyleft/animcjk');
    const licenseBytes = readFileSync(join(dir, 'ARPHIC-PUBLIC-LICENSE.txt'));
    expect(sha256(licenseBytes)).toBe(ARPHIC_LICENSE_SHA256);

    const checkArphicNotice = (doc, label) => {
      expect(doc.pool, label).toBe('arphic_copyleft');
      expect(doc.licence, label).toBe('Arphic Public License');
      expect(doc.licenceFile, label).toBe('ARPHIC-PUBLIC-LICENSE.txt');
      expect(doc.modifiedDate, label).toBe('2026-12-08');
      expect(doc.modificationNotice, label).toContain('Arphic Public License §2(a)');
      expect(doc.modificationNotice, label).toContain('2026-12-08');
      expect(doc.modificationNotice, label).toContain('ARPHIC-PUBLIC-LICENSE.txt');
      expect(doc.modificationNotice, label).not.toContain('Article 3(b)');
    };

    checkArphicNotice(readJson(join(dir, 'index.json')), 'index.json');
    let totalKanji = 0;
    for (let s = 0; s < 16; s += 1) {
      const sid = s.toString(16).padStart(2, '0');
      const shard = readJson(join(dir, `${sid}.json`));
      checkArphicNotice(shard, `${sid}.json`);
      expect(shard.shard).toBe(sid);
      totalKanji += Object.keys(shard.entries).length;
    }
    expect(totalKanji).toBe(2581);
  });

  test('runtime callers use arphic_copyleft/animcjk and original/animcjk-equivalence with zero stale share_alike/animcjk refs', () => {
    const corridorJs = readFileSync(join(CORRIDOR, 'corridor.js'), 'utf8');
    const worldsMjs = readFileSync(join(CORRIDOR, 'modules/worlds.mjs'), 'utf8');
    const writingRoom = readFileSync(join(CORRIDOR, 'tools/verify-writing-room.mjs'), 'utf8');
    const smokeSh = readFileSync(join(REPO, 'scripts/ci/smoke.sh'), 'utf8');

    expect(corridorJs).toContain("fetch('data/original/animcjk-equivalence.json')");
    expect(worldsMjs).toContain('fetch(`data/arphic_copyleft/animcjk/${sid}.json`)');
    for (const [label, src] of [
      ['corridor.js', corridorJs],
      ['modules/worlds.mjs', worldsMjs],
      ['tools/verify-writing-room.mjs', writingRoom],
      ['scripts/ci/smoke.sh', smokeSh],
    ]) {
      expect(src, `stale share_alike/animcjk in ${label}`).not.toContain('share_alike/animcjk');
      expect(src, `stale animcjk/equivalence.json in ${label}`).not.toContain(
        'animcjk/equivalence.json',
      );
    }
  });
});

describe('5. share_alike/parts-graph/ isolation', () => {
  test('parts-graph lives under data/share_alike/parts-graph with zero legacy path or stale callers', () => {
    expect(existsSync(join(DATA, 'parts-graph'))).toBe(false);
    const dir = join(DATA, 'share_alike/parts-graph');
    for (const name of [
      'graph.json',
      'unmapped.json',
      'g5-inputs.json',
      'g5-coverage.json',
      'bricks.json',
      'worlds-300.json',
    ]) {
      expect(existsSync(join(dir, name)), `missing parts-graph/${name}`).toBe(true);
    }
    for (const rel of [
      'prototypes/corridor/contracts/parts/build-parts-graph.mjs',
      'prototypes/corridor/contracts/parts/parts.contract.test.mjs',
      'prototypes/corridor/contracts/world/world.contract.test.mjs',
      'prototypes/corridor/tools/build_sky_radical_masks.py',
    ]) {
      const src = readFileSync(join(REPO, rel), 'utf8');
      expect(src, `stale data/parts-graph ref in ${rel}`).not.toContain('data/parts-graph');
      expect(src, `missing share_alike parts-graph ref in ${rel}`).toContain('parts-graph');
    }
  });
});

describe('6. share_alike/kanji-indexes.json strict allowlist, negative rejection tests, reconciliation & single JMdict/KANJIDIC2 pin', () => {
  test('build-kanji-indexes.py --check passes and rejects prose locators, bad grade, radicals.mnemonic, and prose in moro.page', () => {
    const out = execFileSync(
      'python3',
      ['-I', join(CORRIDOR, 'tools/build-kanji-indexes.py'), '--check'],
      {
        cwd: REPO,
        encoding: 'utf8',
      },
    );
    const parsed = JSON.parse(out);
    expect(parsed.check).toBe(true);
    expect(parsed.reconciliation).toEqual({
      entries: 10384,
      compatForms: 36,
      kkldReconciled: 2904,
      skipReconciled: 10384,
    });

    // Explicit negative unit probes proving strict per-field code regexes & closed structural schema
    const probeJson = execFileSync(
      'python3',
      [
        '-I',
        '-c',
        `import importlib.util, json
spec = importlib.util.spec_from_file_location("bki", ${JSON.stringify(join(CORRIDOR, 'tools/build-kanji-indexes.py'))})
mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
cases = {
    "heisig_remember": lambda: mod.validate_entry("亜", {"character_form": "亜", "strokeCounts": [7], "dictionaryReferences": {"heisig": "remember"}}),
    "over_16_chars": lambda: mod.validate_entry("亜", {"character_form": "亜", "strokeCounts": [7], "dictionaryReferences": {"heisig": "12345678901234567"}}),
    "grade_sentence": lambda: mod.validate_entry("亜", {"character_form": "亜", "strokeCounts": [7], "grade": "Junior high school kanji."}),
    "radicals_mnemonic": lambda: mod.validate_entry("亜", {"character_form": "亜", "strokeCounts": [7], "radicals": {"classical": 7, "mnemonic": "two lines"}}),
    "moro_prose_page": lambda: mod.validate_entry("亜", {"character_form": "亜", "strokeCounts": [7], "dictionaryReferences": {"moro": {"value": "123", "volume": 1, "page": "see page 42"}}}),
    "moro_extra_key": lambda: mod.validate_entry("亜", {"character_form": "亜", "strokeCounts": [7], "dictionaryReferences": {"moro": {"value": "123", "gloss": "asia"}}}),
    "skip_prose": lambda: mod.validate_entry("亜", {"character_form": "亜", "strokeCounts": [7], "queryCodes": {"skip": ["top-bottom"]}}),
    "sh_desc_prose": lambda: mod.validate_entry("亜", {"character_form": "亜", "strokeCounts": [7], "queryCodes": {"sh_desc": "1remember2.3"}}),
    "jlpt_bool": lambda: mod.validate_entry("亜", {"character_form": "亜", "strokeCounts": [7], "jlptLevel": True}),
}
results = {}
for name, fn in cases.items():
    try:
        fn()
        results[name] = "ACCEPTED"
    except ValueError as err:
        results[name] = f"REJECTED: {err}"
print(json.dumps(results))`,
      ],
      { cwd: REPO, encoding: 'utf8' },
    );
    const results = JSON.parse(probeJson);
    for (const [name, status] of Object.entries(results)) {
      expect(status, `expected ${name} to be rejected`).toMatch(/^REJECTED:/u);
    }

    // End-to-end CLI negative check: build-kanji-indexes.py --check rejects tampered sh_desc "1remember2.3"
    const tmp = makeScratchDir('kanji-idx-neg-');
    try {
      const tampered = readJson(join(DATA, 'share_alike/kanji-indexes.json'));
      tampered.entries['亜'].queryCodes.sh_desc = '1remember2.3';
      const tamperedPath = join(tmp, 'kanji-indexes-bad.json');
      writeFileSync(tamperedPath, `${JSON.stringify(tampered)}\n`);
      expect(() =>
        execFileSync(
          'python3',
          [
            '-I',
            join(CORRIDOR, 'tools/build-kanji-indexes.py'),
            '--check',
            '--output',
            tamperedPath,
          ],
          { cwd: REPO, encoding: 'utf8', stdio: 'pipe' },
        ),
      ).toThrow();
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('kanji-indexes.json enforces per-field code regexes, closed structural types, SKIP+EDRDG attribution, KKLD parity & no NFC/NFKC folding', () => {
    const raw = readFileSync(join(DATA, 'share_alike/kanji-indexes.json'), 'utf8');
    expect(raw).not.toMatch(/\/Users\/|\/home\//u);
    expect(raw).not.toMatch(ISO_WALL_CLOCK_RE);

    const doc = JSON.parse(raw);
    expect(doc.pool).toBe('share_alike');
    expect(doc.licence).toBe('CC BY-SA 4.0');
    expect(
      doc.sources.some((s) => s.licenceUrl === 'https://www.edrdg.org/edrdg/licence.html'),
    ).toBe(true);
    expect(
      doc.sources.some(
        (s) =>
          s.author === 'Jack Halpern' &&
          s.url === 'https://www.kanji.org/' &&
          s.licence === 'CC BY-SA 4.0',
      ),
    ).toBe(true);

    const entries = doc.entries;
    expect(Object.keys(entries)).toHaveLength(10384);

    // No blanket NFC/NFKC folding: CJK Compatibility Ideographs coexist distinctly with canonical forms
    for (const [compat, canon] of [
      ['塚', '塚'],
      ['隆', '隆'],
      ['欄', '欄'],
      ['猪', '猪'],
    ]) {
      expect(entries[compat]?.character_form).toBe(compat);
      expect(entries[canon]?.character_form).toBe(canon);
    }

    let compatCount = 0;
    for (const [ch, rec] of Object.entries(entries)) {
      expect(rec.character_form).toBe(ch);
      if (ch.normalize('NFC') !== ch || ch.normalize('NFKC') !== ch) compatCount += 1;
      for (const k of Object.keys(rec)) {
        expect(ALLOWED_INDEX_ENTRY_KEYS.has(k), `non-allowlisted key ${k} on ${ch}`).toBe(true);
      }

      // Closed structural types
      if (rec.grade !== undefined) {
        expect(Number.isInteger(rec.grade) && rec.grade >= 1 && rec.grade <= 10).toBe(true);
      }
      if (rec.strokeCounts !== undefined) {
        expect(Array.isArray(rec.strokeCounts) && rec.strokeCounts.length > 0).toBe(true);
        for (const n of rec.strokeCounts) expect(Number.isInteger(n) && n >= 1).toBe(true);
      }
      if (rec.radicals !== undefined) {
        for (const [rk, rv] of Object.entries(rec.radicals)) {
          expect(ALLOWED_RADICAL_KEYS.has(rk), `non-allowlisted radical key ${rk} on ${ch}`).toBe(
            true,
          );
          expect(Number.isInteger(rv) && rv >= 1 && rv <= 214).toBe(true);
        }
      }
      if (rec.frequency !== undefined) {
        expect(Number.isInteger(rec.frequency) && rec.frequency >= 1).toBe(true);
      }
      if (rec.jlptLevel !== undefined) {
        expect(Number.isInteger(rec.jlptLevel) && rec.jlptLevel >= 1 && rec.jlptLevel <= 4).toBe(
          true,
        );
      }

      for (const [t, v] of Object.entries(rec.dictionaryReferences || {})) {
        const pattern = DR_PATTERNS[t];
        expect(pattern, `non-allowlisted dr_type ${t} on ${ch}`).toBeDefined();
        const list = Array.isArray(v) ? v : [v];
        for (const item of list) {
          if (t === 'moro') {
            for (const mk of Object.keys(item)) expect(ALLOWED_MORO_KEYS.has(mk)).toBe(true);
            expect(item.value.length).toBeLessThanOrEqual(16);
            expect(item.value).toMatch(pattern);
            if (item.volume !== undefined)
              expect(Number.isInteger(item.volume) && item.volume >= 0).toBe(true);
            if (item.page !== undefined)
              expect(Number.isInteger(item.page) && item.page >= 0).toBe(true);
          } else {
            expect(typeof item).toBe('string');
            expect(item.length).toBeLessThanOrEqual(16);
            expect(item, `bad ${t} locator on ${ch}: ${item}`).toMatch(pattern);
          }
        }
      }
      for (const [t, v] of Object.entries(rec.queryCodes || {})) {
        if (t === 'skipMisclassification') {
          for (const item of v) {
            expect(item.code.length).toBeLessThanOrEqual(16);
            expect(item.code).toMatch(QC_PATTERNS.skip);
            expect(ALLOWED_MISCLASS.has(item.misclass)).toBe(true);
          }
        } else {
          const pattern = QC_PATTERNS[t];
          expect(pattern, `non-allowlisted qc_type ${t} on ${ch}`).toBeDefined();
          const list = Array.isArray(v) ? v : [v];
          for (const val of list) {
            expect(val.length).toBeLessThanOrEqual(16);
            expect(val).toMatch(pattern);
          }
        }
      }
    }
    expect(compatCount).toBe(36);

    // 100% reconciliation with all 2,904 kkld.json entries (0 mismatches)
    const kkld = readJson(join(DATA, 'share_alike/kkld.json'));
    const kkldFromIndexes = {};
    for (const [ch, rec] of Object.entries(entries)) {
      const dr = rec.dictionaryReferences || {};
      const pair = {};
      if (dr.halpern_kkld_2ed !== undefined) pair.ed2013 = Number(dr.halpern_kkld_2ed);
      if (dr.halpern_kkld !== undefined) pair.ed1999 = Number(dr.halpern_kkld);
      if (Object.keys(pair).length > 0) kkldFromIndexes[ch] = pair;
    }
    expect(Object.keys(kkldFromIndexes)).toHaveLength(2904);
    expect(kkldFromIndexes).toEqual(kkld.entries);
  }, 20_000);

  test('single JMdict/KANJIDIC2 release pin 3.6.2+20260803141815 is aligned across all consumers (incl. G5 reconciliation note)', () => {
    const pin = readJson(join(DATA, 'jmdict-pin.json'));
    expect(pin.release).toBe('3.6.2+20260803141815');
    const jmdictSha = pin.assets['jmdict-eng-3.6.2+20260803141815.json.zip'].sha256;
    const kanjidicSha = pin.assets['kanjidic2-en-3.6.2+20260803141815.json.zip'].sha256;

    const fetchPy = readFileSync(join(REPO, 'corpus/src/corpus/sources/jmdict/fetch.py'), 'utf8');
    expect(fetchPy).toContain(`PINNED_TAG = "${pin.release}"`);
    expect(fetchPy).toContain(jmdictSha);
    expect(fetchPy).toContain(kanjidicSha);

    const provYml = readFileSync(
      join(REPO, 'corpus/src/corpus/sources/jmdict/PROVENANCE.yml'),
      'utf8',
    );
    expect(provYml).toContain(`upstream_pin: "${pin.release}"`);
    expect(provYml).toContain(jmdictSha);
    expect(provYml).toContain(kanjidicSha);

    const dictV2 = readJson(join(DATA, 'share_alike/dict-v2/index.json'));
    expect(dictV2.source.pin).toBe(pin.release);
    expect(dictV2.source.jmdict.sha256).toBe(jmdictSha);
    expect(dictV2.source.kanjidic2.sha256).toBe(kanjidicSha);

    const refExtra = readJson(join(DATA, 'share_alike/reference-extra.json'));
    expect(refExtra.audit.kanjiFacts.release).toBe(pin.release);
    expect(refExtra.audit.kanjiFacts.archiveSha256).toBe(kanjidicSha);

    const skip = readJson(join(DATA, 'share_alike/skip.json'));
    const skipConv = skip.sources.find((s) => s.release);
    expect(skipConv.release).toBe(pin.release);
    expect(skipConv.sha256).toBe(kanjidicSha);

    const indexes = readJson(join(DATA, 'share_alike/kanji-indexes.json'));
    expect(indexes.provenance.release).toBe(pin.release);
    expect(indexes.sources.find((s) => s.release).sha256).toBe(kanjidicSha);

    const g5Note = pin.alignedConsumers.find((c) => c.path.endsWith('g5-coverage.json'));
    expect(g5Note?.reconciliation).toContain('2026-291');
    expect(g5Note?.reconciliation).toContain('2,136');

    expect(pin.upstreamAlignmentTarget.repo).toBe('nihongo-srs');
    expect(pin.upstreamAlignmentTarget.targetPr).toBe('PR-5.5');
    expect(pin.upstreamAlignmentTarget.targetRelease).toBe(pin.release);
  });
});

describe('7. Complete packaged outputs — full-digest parity across PWA, real iOS --embed, and Desktop staging', () => {
  test('every distributed pool file path + SHA-256 matches data/manifest.json with ZERO /Users/ or /home/ leaks across PWA, iOS, and Desktop', async () => {
    const manifest = readJson(join(DATA, 'manifest.json'));
    const excludedSet = new Set(CORRIDOR_BUILD_ONLY_EXCLUDED_ASSETS);

    // Expected complete set of distributed pool files (every file in all 5 pools minus build-only G5 provenance fixtures)
    const expectedDistributed = new Map();
    expectedDistributed.set(
      'data/manifest.json',
      sha256(readFileSync(join(DATA, 'manifest.json'))),
    );
    expectedDistributed.set(
      'data/jmdict-pin.json',
      sha256(readFileSync(join(DATA, 'jmdict-pin.json'))),
    );
    for (const pool of POOL_ORDER) {
      for (const rel of manifest.pools[pool]) {
        const siteRel = `data/${pool}/${rel}`;
        if (excludedSet.has(siteRel)) continue;
        expectedDistributed.set(siteRel, manifest.poolFileDigests[pool][rel].sha256);
      }
    }
    expect(expectedDistributed.size).toBe(245); // 243 distributed pool files (kanji-labels.mjs + other-readings.mjs + radical-strokes.json + radical-alikes.json + 108 prior + 16 guide shards + examples/s-23 + the second encounter's 114 shelf, example-link and shape-tail files) + data/manifest.json + data/jmdict-pin.json

    // Source corridorAssetFiles excludes the 2 build-only G5 provenance fixtures and includes all 245 distributed files
    const sourceAssets = new Set(
      corridorAssetFiles(CORRIDOR).map((p) => p.slice(CORRIDOR.length + 1)),
    );
    for (const excluded of excludedSet) {
      expect(
        sourceAssets.has(excluded),
        `build-only fixture leaked into corridorAssetFiles: ${excluded}`,
      ).toBe(false);
    }
    for (const siteRel of expectedDistributed.keys()) {
      expect(sourceAssets.has(siteRel), `corridorAssetFiles missing ${siteRel}`).toBe(true);
    }
    expect([...sourceAssets].some((p) => p.startsWith('data/share_alike/animcjk/'))).toBe(false);
    expect([...sourceAssets].some((p) => p.startsWith('data/parts-graph/'))).toBe(false);

    const tmpBase = makeScratchDir('packaged-all-');
    const pwaSite = join(tmpBase, 'pwa-site');
    const iosPrepOut = join(tmpBase, 'ios-prep');
    const iosTargetBuildDir = join(tmpBase, 'ios-target-build');
    const iosAppDir = join(iosTargetBuildDir, 'Kairo.app');
    const iosEmbeddedSite = join(iosAppDir, 'site');
    const desktopHostDir = join(tmpBase, 'desktop-host');
    const desktopBundledSite = join(
      tmpBase,
      'desktop-bundle/Bunki.app',
      BUNDLED_SITE_RELATIVE_PATH,
    );

    const assertCompletePackagedSite = (rootDir, label) => {
      const identity = verifyBundledArtifact(rootDir);
      const byPath = new Map(identity.files.map((f) => [f.path, f.sha256]));

      // 1. ZERO legacy paths and ZERO excluded build-only G5 provenance files
      for (const forbiddenPrefix of ['data/share_alike/animcjk/', 'data/parts-graph/']) {
        expect(
          [...byPath.keys()].some((p) => p.startsWith(forbiddenPrefix)),
          `${label}: leaked ${forbiddenPrefix}`,
        ).toBe(false);
      }
      for (const excluded of excludedSet) {
        expect(byPath.has(excluded), `${label}: build-only fixture shipped: ${excluded}`).toBe(
          false,
        );
        expect(
          existsSync(join(rootDir, excluded)),
          `${label}: build-only file on disk: ${excluded}`,
        ).toBe(false);
      }

      // 2. EVERY single distributed file in all 5 pools + manifest + jmdict-pin matches exact SHA-256 on disk and in build-identity.json
      for (const [siteRel, expectedSha] of expectedDistributed) {
        expect(byPath.get(siteRel), `${label}: build-identity mismatch on ${siteRel}`).toBe(
          expectedSha,
        );
        const bytes = readFileSync(join(rootDir, siteRel));
        expect(sha256(bytes), `${label}: disk digest mismatch on ${siteRel}`).toBe(expectedSha);
        // ZERO /Users/ or /home/ private machine paths across 100% of packaged pool files (ZERO exemptions!)
        const text = bytes.toString('utf8');
        expect(text, `${label}: private machine path leaked in ${siteRel}`).not.toMatch(
          /\/Users\/|\/home\//u,
        );
      }

      // 3. Every pool file present under data/<pool>/ in the packaged output is accounted for in manifest.json
      for (const pool of POOL_ORDER) {
        const poolPrefix = `data/${pool}/`;
        const shippedInPool = [...byPath.keys()].filter((p) => p.startsWith(poolPrefix)).sort();
        const expectedInPool = manifest.pools[pool]
          .map((rel) => `${poolPrefix}${rel}`)
          .filter((siteRel) => !excludedSet.has(siteRel))
          .sort();
        expect(shippedInPool, `${label}: unexpected file set in ${poolPrefix}`).toEqual(
          expectedInPool,
        );
      }

      // 4. guided/SAMURAI-PROVENANCE.md ships cleanly with sprite SHA-256 and ZERO /Users/ or /home/ paths
      const samuraiProv = readFileSync(join(rootDir, 'guided/SAMURAI-PROVENANCE.md'), 'utf8');
      expect(samuraiProv).toContain(
        '4073e2511a9b7379f3736355e9cda52fd878a7b1b778e24e79bfdf9cccc67848',
      );
      expect(samuraiProv).not.toMatch(/\/Users\/|\/home\//u);

      // 5. Scan 100% of ALL non-binary packaged files (+ build-identity.json) for /Users/ or /home/ leaks!
      //    ONLY upstream/contract-pinned pre-existing non-pool files with exact SHA-256 verification are allowed.
      const libIndexPath = 'data/articles/library-candidates/index.json';
      const libIndexBytes = readFileSync(join(rootDir, libIndexPath));
      expect(sha256(libIndexBytes), `${label}: pinned library-candidates index drifted`).toBe(
        PINNED_LIBRARY_CANDIDATES_INDEX_SHA256,
      );
      const libIndexDoc = JSON.parse(libIndexBytes.toString('utf8'));
      const pinnedNonPoolAllowlist = new Map([
        ['data/shared-study/registry.json', PINNED_SHARED_STUDY_REGISTRY_SHA256],
        [libIndexPath, PINNED_LIBRARY_CANDIDATES_INDEX_SHA256],
      ]);
      for (const [bodyFile, meta] of Object.entries(libIndexDoc.bodies || {})) {
        pinnedNonPoolAllowlist.set(`data/articles/library-candidates/${bodyFile}`, meta.sha256);
      }

      const buildIdentityText = readFileSync(join(rootDir, 'build-identity.json'), 'utf8');
      expect(buildIdentityText, `${label}: private path in build-identity.json`).not.toMatch(
        /\/Users\/|\/home\//u,
      );

      let scannedNonBinaryFiles = 0;
      for (const entry of identity.files) {
        if (BINARY_PACKAGED_EXT_RE.test(entry.path)) continue;
        scannedNonBinaryFiles += 1;
        const raw = readFileSync(join(rootDir, entry.path));
        if (!raw.includes('/Users/') && !raw.includes('/home/')) continue;

        // NEVER allow any exemption inside the 5 licence pools or manifest/jmdict-pin
        const inAnyPool =
          POOL_ORDER.some((pool) => entry.path.startsWith(`data/${pool}/`)) ||
          entry.path === 'data/manifest.json' ||
          entry.path === 'data/jmdict-pin.json';
        expect(
          inAnyPool,
          `${label}: private path leaked inside licence pool file ${entry.path}`,
        ).toBe(false);

        const expectedPinnedSha = pinnedNonPoolAllowlist.get(entry.path);
        expect(
          expectedPinnedSha,
          `${label}: unallowlisted private machine path in packaged file ${entry.path}`,
        ).toBeDefined();
        expect(
          sha256(raw),
          `${label}: SHA-256 mismatch on allowlisted non-pool file ${entry.path}`,
        ).toBe(expectedPinnedSha);
      }
      expect(scannedNonBinaryFiles).toBeGreaterThan(1500);
      return identity;
    };

    try {
      // 1. Real PWA build
      execFileSync(
        process.execPath,
        [join(REPO, 'scripts/build-corridor-site.mjs'), '--out', pwaSite],
        {
          cwd: REPO,
          encoding: 'utf8',
          timeout: 120_000,
        },
      );
      const pwaIdentity = assertCompletePackagedSite(pwaSite, 'PWA');
      const manifestSha = sha256(readFileSync(join(pwaSite, 'build-identity.json')));

      // 2. Real iOS host --prepare + --embed staging (exact Xcode Embed phase path)
      execFileSync(
        process.execPath,
        [
          join(REPO, 'scripts/build-ios-host.mjs'),
          '--site',
          pwaSite,
          '--artifact-sha256',
          pwaIdentity.artifactSha256,
          '--out',
          iosPrepOut,
          '--prepare',
        ],
        { cwd: REPO, encoding: 'utf8', timeout: 60_000 },
      );
      mkdirSync(iosAppDir, { recursive: true });
      const embedOut = execFileSync(
        process.execPath,
        [join(REPO, 'scripts/build-ios-host.mjs'), '--embed'],
        {
          cwd: REPO,
          encoding: 'utf8',
          timeout: 60_000,
          env: {
            ...process.env,
            KAIRO_SITE_DIR: pwaSite,
            KAIRO_ARTIFACT_SHA256: pwaIdentity.artifactSha256,
            KAIRO_MANIFEST_SHA256: manifestSha,
            TARGET_BUILD_DIR: iosTargetBuildDir,
            UNLOCALIZED_RESOURCES_FOLDER_PATH: 'Kairo.app',
          },
        },
      );
      expect(JSON.parse(embedOut).status).toBe('embedded');
      assertCompletePackagedSite(iosEmbeddedSite, 'iOS-embedded');

      // 3. Real Desktop host & site staging (exact production code path executed by tools/build.cjs)
      const desktopBuildSrc = readFileSync(
        join(REPO, 'prototypes/bunki-desktop/tools/build.cjs'),
        'utf8',
      );
      expect(desktopBuildSrc).toContain("require('./site-stage.cjs')");
      expect(desktopBuildSrc).toContain('stageDesktopSite(');
      expect(desktopBuildSrc).toContain('siteExtraResource(stagedSite.directory)');
      expect(desktopBuildSrc).toContain(
        'const bundled = path.join(appPath, BUNDLED_SITE_RELATIVE_PATH);',
      );
      // build.cjs MUST invoke verifyStagedDesktopSite on Bunki.app/Contents/Resources/site/corridor
      // TWICE: immediately after electron-builder emits Bunki.app AND again after codesign.
      const verifyCalls = desktopBuildSrc.match(
        /verifyStagedDesktopSite\(\{\s*site,\s*bundled,\s*expectedSha256:\s*before\.artifactSha256,\s*verifyArtifact\s*\}\)/gu,
      );
      expect(verifyCalls).toHaveLength(2);
      const builderPos = desktopBuildSrc.indexOf("require.resolve('electron-builder/cli.js')");
      const codesignPos = desktopBuildSrc.indexOf("run('codesign', ['--verify'");
      const firstVerifyPos = desktopBuildSrc.indexOf('verifyStagedDesktopSite({ site, bundled');
      const lastVerifyPos = desktopBuildSrc.lastIndexOf('verifyStagedDesktopSite({ site, bundled');
      expect(firstVerifyPos).toBeGreaterThan(builderPos);
      expect(firstVerifyPos).toBeLessThan(codesignPos);
      expect(lastVerifyPos).toBeGreaterThan(codesignPos);

      const stagedHost = await stageDesktopHost({ root: REPO, output: desktopHostDir });
      stagedHost.verifyInputs();
      stagedHost.verifyStaged();
      const stagedSite = stageDesktopSite({
        site: pwaSite,
        destination: desktopBundledSite,
        verifyArtifact,
      });
      expect(stagedSite.artifactSha256).toBe(pwaIdentity.artifactSha256);
      expect(stagedSite.extraResource).toEqual({
        from: stagedSite.directory,
        to: 'site/corridor',
        filter: ['**/*'],
      });
      const poolSummary = verifyPackagedLicencePools(stagedSite.directory);
      expect(poolSummary.verifiedDistributedFiles).toBe(245);
      assertCompletePackagedSite(stagedSite.directory, 'Desktop-staged');

      // Negative fail-closed proofs on Bunki.app/Contents/Resources/site/corridor:
      // (a) Tampering 1 byte of a pool file MUST make BOTH verifyPackagedLicencePools & verifyStagedDesktopSite THROW
      const targetPoolFile = join(stagedSite.directory, 'data/gov_cc_by/iji-dokun/in-the-sky.json');
      const origBytes = readFileSync(targetPoolFile);
      const mutatedBytes = Buffer.from(origBytes);
      mutatedBytes[mutatedBytes.length - 1] =
        mutatedBytes[mutatedBytes.length - 1] === 0x0a ? 0x20 : 0x0a;
      writeFileSync(targetPoolFile, mutatedBytes);
      expect(() => verifyPackagedLicencePools(stagedSite.directory)).toThrow(
        /Licence-pool asset SHA-256 mismatch in bundled desktop site: data\/gov_cc_by\/iji-dokun\/in-the-sky\.json/u,
      );
      expect(() =>
        verifyStagedDesktopSite({
          site: pwaSite,
          bundled: stagedSite.directory,
          expectedSha256: pwaIdentity.artifactSha256,
          verifyArtifact,
        }),
      ).toThrow();
      writeFileSync(targetPoolFile, origBytes);

      // (b) Dropping a single Arphic shard (07.json) MUST make BOTH verifyPackagedLicencePools & verifyStagedDesktopSite THROW
      rmSync(join(stagedSite.directory, 'data/arphic_copyleft/animcjk/07.json'));
      expect(() => verifyPackagedLicencePools(stagedSite.directory)).toThrow(
        /Missing licence-pool asset in bundled desktop site: data\/arphic_copyleft\/animcjk\/07\.json/u,
      );
      expect(() =>
        verifyStagedDesktopSite({
          site: pwaSite,
          bundled: stagedSite.directory,
          expectedSha256: pwaIdentity.artifactSha256,
          verifyArtifact,
        }),
      ).toThrow();

      // (c) Optional hook for release/CI runs with a freshly emitted Bunki.app bundle
      if (process.env.BUNKI_DESKTOP_APP) {
        const emittedBundledSite = join(process.env.BUNKI_DESKTOP_APP, BUNDLED_SITE_RELATIVE_PATH);
        verifyStagedDesktopSite({
          site: pwaSite,
          bundled: emittedBundledSite,
          expectedSha256: pwaIdentity.artifactSha256,
          verifyArtifact,
        });
        assertCompletePackagedSite(emittedBundledSite, 'Desktop-emitted-app');
      }
    } finally {
      rmSync(tmpBase, { recursive: true, force: true });
    }
  }, 180_000);

  test('iOS host and desktop packaging scripts have zero stale pool paths', () => {
    const iosBuild = readFileSync(join(REPO, 'scripts/build-ios-host.mjs'), 'utf8');
    const desktopBuild = readFileSync(
      join(REPO, 'prototypes/bunki-desktop/tools/build.cjs'),
      'utf8',
    );
    const artifactVerify = readFileSync(
      join(REPO, 'prototypes/bunki-desktop/lib/artifact.cjs'),
      'utf8',
    );

    for (const [label, src] of [
      ['scripts/build-ios-host.mjs', iosBuild],
      ['prototypes/bunki-desktop/tools/build.cjs', desktopBuild],
      ['prototypes/bunki-desktop/lib/artifact.cjs', artifactVerify],
    ]) {
      expect(src, `stale share_alike/animcjk in ${label}`).not.toContain('share_alike/animcjk');
      expect(src, `stale data/parts-graph in ${label}`).not.toContain('data/parts-graph');
    }

    const iosFiles = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(?:swift|js|mjs)$/u.test(entry.name)) iosFiles.push(full);
      }
    };
    walk(join(REPO, 'apps/kairo-ios'));
    for (const file of iosFiles) {
      const src = readFileSync(file, 'utf8');
      expect(src, `stale share_alike/animcjk in ${file}`).not.toContain('share_alike/animcjk');
      expect(src, `stale data/parts-graph in ${file}`).not.toContain('data/parts-graph');
    }
  });
});
