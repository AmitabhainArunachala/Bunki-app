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
  cpSync,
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
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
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

const ARPHIC_LICENSE_SHA256 =
  '3a5e90c0957524a89e48203febcd4492ca4393678abaa7e5b4d70f3ff32b386d';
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
  sh_desc: /^\d+[a-z]+\d+\.\d+$/u,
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
    expect(builderSrc).not.toContain("JSON.parse(readFileSync(manifestPath");
    // Single writer: build_corridor.py delegates manifest generation to scripts/build-data-manifest.mjs
    const buildCorridorPy = readFileSync(join(CORRIDOR, 'tools/build_corridor.py'), 'utf8');
    expect(buildCorridorPy).toContain('build-data-manifest.mjs');
    expect(buildCorridorPy).not.toContain('(out / "manifest.json").write_text');

    const expected = encodeDataManifest(buildDataManifest(REPO));
    const actual = readFileSync(join(DATA, 'manifest.json'), 'utf8');
    expect(actual).toBe(expected);
    const out = execFileSync(process.execPath, [join(REPO, 'scripts/build-data-manifest.mjs'), '--check'], {
      cwd: REPO,
      encoding: 'utf8',
    });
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
  });

  test('buildDataManifest rebuilds cleanly with NO pre-existing manifest.json and rejects misplaced proprietary_safe payloads', () => {
    const tmp = makeScratchDir('manifest-neg-');
    try {
      // Build a minimal valid data dir with ZERO pre-existing manifest.json
      const dataDir = join(tmp, 'data');
      mkdirSync(join(dataDir, 'articles'), { recursive: true });
      for (const pool of POOL_ORDER) mkdirSync(join(dataDir, pool), { recursive: true });
      writeFileSync(join(dataDir, 'articles/a1.json'), '{"id":"a1"}\n');
      writeFileSync(join(dataDir, 'articles/index.json'), JSON.stringify({ articles: [{ id: 'a1', file: 'a1.json' }] }));
      copyFileSync(join(DATA, 'jmdict-pin.json'), join(dataDir, 'jmdict-pin.json'));
      writeFileSync(join(dataDir, 'share_alike/words.json'), JSON.stringify({ pool: 'share_alike', words: { 町: {} } }));
      writeFileSync(join(dataDir, 'share_alike/kanji.json'), JSON.stringify({ pool: 'share_alike', kanji: { 町: {} }, radicals: { 田: {} } }));
      writeFileSync(join(dataDir, 'share_alike/idioms.json'), JSON.stringify({ pool: 'share_alike', idioms: [], cap: 900, totalCandidates: 0 }));
      writeFileSync(join(dataDir, 'proprietary_safe/sem.json'), JSON.stringify({ pool: 'proprietary_safe', edges: { 町: [] } }));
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
      writeFileSync(join(dataDir, 'original/orig.json'), JSON.stringify({ pool: 'original', entries: [] }));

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

      // Negative 1: Copying proprietary_safe/sky-sem.json into share_alike/ under a disguised filename MUST FAIL
      const disguisedPath = join(dataDir, 'share_alike/innocent-extra.json');
      const skySemBytes = readFileSync(join(DATA, 'proprietary_safe/sky-sem.json'));
      writeFileSync(disguisedPath, skySemBytes);
      expect(() => buildDataManifest(REPO, dataDir)).toThrow(/Pool ownership mismatch/u);

      // Negative 2: Even if "pool" is stripped/rewritten to "share_alike", structural "sem" array MUST FAIL
      const stripped = JSON.parse(skySemBytes.toString('utf8'));
      stripped.pool = 'share_alike';
      writeFileSync(disguisedPath, JSON.stringify(stripped));
      expect(() => buildDataManifest(REPO, dataDir)).toThrow(/Proprietary semantic-link payload/u);

      // Negative 3: Direct ownership validator rejects renamed sem.json / kanken.json copies in share_alike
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
        validatePoolFileOwnership('share_alike', 'disguised-sem.json', Buffer.from(JSON.stringify(strippedSem))),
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
        expect(manifest.poolFileDigests[pool][rel]).toEqual({ bytes: bytes.length, sha256: digest });
        validatePoolFileOwnership(pool, rel, bytes);

        if (rel.endsWith('.json')) {
          const poolRel = `${pool}/${rel}`;
          if (Object.hasOwn(PINNED_LEGACY_G5_FIXTURES, poolRel)) {
            expect(digest).toBe(PINNED_LEGACY_G5_FIXTURES[poolRel]);
          } else {
            const text = bytes.toString('utf8');
            expect(text, `private machine path in data/${poolRel}`).not.toMatch(/\/Users\/|\/home\//u);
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
      wordsWithAnyNeighbour: 2953,
      wordsWithTheSameNativeReadingInAnotherKanji: 348,
      wordsThatSoundTheSameAsAnother: 1482,
      wordsOneSoundFromAnother: 2089,
      ofThoseOneWordInTwoKanjiByReadingAndFirstGloss: 49,
      kanji: 2035,
      kanjiWithAnyNeighbour: 797,
      kanjiSharingAKun: 322,
      kanjiSharingASoundPart: 418,
      kanjiDifferingInTheRadicalOnly: 256,
    });
  });

  test('in-memory join of share_alike/near.json + proprietary_safe/sky-sem.json preserves 100% of 704 semantic links & 8,273 displayed word edges', () => {
    const sky = readJson(join(DATA, 'share_alike/sky.json'));
    const near = readJson(join(DATA, 'share_alike/near.json'));
    const skySem = readJson(join(DATA, 'proprietary_safe/sky-sem.json'));
    const stars = readJson(join(CORRIDOR, 'sky/star6/sky-stars.json'));
    const hideSet = new Set(Array.isArray(stars.hide) ? stars.hide : []);

    expect(skySem.pool).toBe('proprietary_safe');
    expect(skySem.sem).toHaveLength(704);

    // Pure in-memory join following the exact lexical-relations.js bidirectional + hideSet rule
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

    let joinedWordsCount = 0;
    let rawSemEdges = 0;
    let displayedSemEdges = 0;
    let rawShareAlikeEdges = 0;
    let displayedShareAlikeEdges = 0;
    let wordsWithMeaningLinks = 0;

    for (let wi = 0; wi < sky.words.length; wi += 1) {
      const word = sky.words[wi][0];
      const sa = near.words[word] || null;
      const ml = semByWord.get(word) || null;
      if (!sa && !ml) continue;
      joinedWordsCount += 1;

      const entry = { ...(sa || {}), ...(ml ? { meaningLinks: ml } : {}) };
      const native = entry.sameNativeReadingOtherKanji || [];
      const same = entry.soundsTheSame || [];
      const apart = entry.oneSoundApart || [];
      rawShareAlikeEdges += native.length + same.length + apart.length;

      const seenSame = new Set([wi]);
      for (const row of native) {
        const owi = wIdxByText.get(row[0]);
        if (owi == null || hideSet.has(owi) || seenSame.has(owi)) continue;
        seenSame.add(owi);
        displayedShareAlikeEdges += 1;
      }
      let soundsDisplayed = 0;
      for (const row of same) {
        const owi = wIdxByText.get(row[0]);
        if (owi == null || hideSet.has(owi) || seenSame.has(owi)) continue;
        seenSame.add(owi);
        displayedShareAlikeEdges += 1;
        soundsDisplayed += 1;
        if (soundsDisplayed >= 6) break;
      }
      const seenApart = new Set([wi]);
      let apartDisplayed = 0;
      for (const row of apart) {
        const owi = wIdxByText.get(row[0]);
        if (owi == null || hideSet.has(owi) || seenApart.has(owi)) continue;
        seenApart.add(owi);
        displayedShareAlikeEdges += 1;
        apartDisplayed += 1;
        if (apartDisplayed >= 6) break;
      }

      if (entry.meaningLinks) {
        wordsWithMeaningLinks += 1;
        rawSemEdges += entry.meaningLinks.length;
        const seenSem = new Set([wi]);
        let semCount = 0;
        for (const row of entry.meaningLinks) {
          const owi = wIdxByText.get(row[0]);
          if (owi == null || hideSet.has(owi) || seenSem.has(owi)) continue;
          seenSem.add(owi);
          displayedSemEdges += 1;
          semCount += 1;
          if (semCount >= 6) break;
        }
      }
    }

    expect(joinedWordsCount).toBe(3194);
    expect(wordsWithMeaningLinks).toBe(382);
    expect(rawSemEdges).toBe(1054);
    expect(rawShareAlikeEdges).toBe(7737);
    expect(rawSemEdges + rawShareAlikeEdges).toBe(8791);
    expect(displayedSemEdges).toBe(809);
    expect(displayedShareAlikeEdges).toBe(7464);
    expect(displayedSemEdges + displayedShareAlikeEdges).toBe(8273);
  });
});

describe('3. gov_cc_by/iji-dokun/ — official 文化庁 dataset, CC BY 4.0, PDF verification & reading guard', () => {
  test('build-iji-dokun.py --check passes cleanly without external source directory', () => {
    const out = execFileSync('python3', ['-I', join(CORRIDOR, 'tools/build-iji-dokun.py'), '--check'], {
      cwd: REPO,
      encoding: 'utf8',
    });
    const parsed = JSON.parse(out);
    expect(parsed.check).toBe(true);
    expect(parsed.counts).toEqual({
      entries: 133,
      forms: 309,
      unverified: 0,
      skyWords: 290,
      readingMatchedWords: 271,
      homographMismatches: 19,
      byWordReadingEntries: 272,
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

    // 290 spelling-matched words + reading-verified byWordReading guard + explicit group_source_page
    expect(Object.keys(skyDoc.words)).toHaveLength(290);
    expect(Object.keys(skyDoc.byWordReading)).toHaveLength(272);
    expect(skyDoc.words['本'].readingMatches).toBe(false);
    expect(skyDoc.words['本'].skyReadings).toEqual(['ほん']);
    expect(skyDoc.byWordReading['本|ほん']).toBeUndefined();
    expect(skyDoc.words['下'].readingMatches).toBe(false);
    expect(skyDoc.byWordReading['下|した']).toBeUndefined();
    expect(skyDoc.words['止める'].readingMatches).toBe(false);
    expect(skyDoc.byWordReading['止める|やめる']).toBeUndefined();
    expect(skyDoc.words['臭い'].readingMatches).toBe(false);
    expect(skyDoc.byWordReading['臭い|くさい']).toBeUndefined();
    expect(skyDoc.words['行く'].readingMatches).toBe(true);
    expect(skyDoc.byWordReading['行く|いく']).toBeDefined();
    expect(skyDoc.byWordReading['行く|ゆく']).toBeDefined();
    expect(skyDoc.byWordReading['町|まち']).toBeDefined();
    expect(skyDoc.words['帰る'].group_source_page).toBe(14);
    expect(skyDoc.words['帰る'].source_page).toBe(15);

    for (const [word, row] of Object.entries(skyDoc.words)) {
      expect(typeof row.reading).toBe('string');
      expect(typeof row.means).toBe('string');
      expect(typeof row.examples).toBe('string');
      expect(Array.isArray(row.skyReadings) && row.skyReadings.length > 0).toBe(true);
      expect(typeof row.readingMatches).toBe('boolean');
      expect(Object.hasOwn(row, 'pdfPage')).toBe(false);
      expect(row.group_source_page).toBeGreaterThanOrEqual(8);
      expect(row.source_page).toBeGreaterThanOrEqual(row.group_source_page);
      expect(Array.isArray(row.others)).toBe(true);
      expect(Array.isArray(row.footnotes)).toBe(true);
      expect(row.note_scope).toBe('form');
      expect(row.footnote_scope).toBe('entry');
      expect(row.verified_against_pdf).toBe(true);
      expect(word.endsWith(row.okurigana)).toBe(true);
    }
  });
});

describe('4. arphic_copyleft/animcjk/ isolation and original/animcjk-equivalence.json split', () => {
  test('build-animcjk-equivalence.mjs --check passes and preserves 1947 approved + 187 rejected', () => {
    execFileSync(process.execPath, [join(CORRIDOR, 'tools/build-animcjk-equivalence.mjs'), '--check'], {
      cwd: REPO,
      encoding: 'utf8',
    });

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

    expect(eq.inputs.strokes.sha256).toBe(sha256(readFileSync(join(DATA, 'share_alike/strokes.json'))));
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
      expect(src, `stale animcjk/equivalence.json in ${label}`).not.toContain('animcjk/equivalence.json');
    }
  });
});

describe('5. share_alike/parts-graph/ isolation', () => {
  test('parts-graph lives under data/share_alike/parts-graph with zero legacy path or stale callers', () => {
    expect(existsSync(join(DATA, 'parts-graph'))).toBe(false);
    const dir = join(DATA, 'share_alike/parts-graph');
    for (const name of ['graph.json', 'unmapped.json', 'g5-inputs.json', 'g5-coverage.json', 'bricks.json', 'worlds-300.json']) {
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
    const out = execFileSync('python3', ['-I', join(CORRIDOR, 'tools/build-kanji-indexes.py'), '--check'], {
      cwd: REPO,
      encoding: 'utf8',
    });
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
  });

  test('kanji-indexes.json enforces per-field code regexes, closed structural types, SKIP+EDRDG attribution, KKLD parity & no NFC/NFKC folding', () => {
    const raw = readFileSync(join(DATA, 'share_alike/kanji-indexes.json'), 'utf8');
    expect(raw).not.toMatch(/\/Users\/|\/home\//u);
    expect(raw).not.toMatch(ISO_WALL_CLOCK_RE);

    const doc = JSON.parse(raw);
    expect(doc.pool).toBe('share_alike');
    expect(doc.licence).toBe('CC BY-SA 4.0');
    expect(doc.sources.some((s) => s.licenceUrl === 'https://www.edrdg.org/edrdg/licence.html')).toBe(true);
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
          expect(ALLOWED_RADICAL_KEYS.has(rk), `non-allowlisted radical key ${rk} on ${ch}`).toBe(true);
          expect(Number.isInteger(rv) && rv >= 1 && rv <= 214).toBe(true);
        }
      }
      if (rec.frequency !== undefined) {
        expect(Number.isInteger(rec.frequency) && rec.frequency >= 1).toBe(true);
      }
      if (rec.jlptLevel !== undefined) {
        expect(Number.isInteger(rec.jlptLevel) && rec.jlptLevel >= 1 && rec.jlptLevel <= 4).toBe(true);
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
            if (item.volume !== undefined) expect(Number.isInteger(item.volume) && item.volume >= 0).toBe(true);
            if (item.page !== undefined) expect(Number.isInteger(item.page) && item.page >= 0).toBe(true);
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
  });

  test('single JMdict/KANJIDIC2 release pin 3.6.2+20260803141815 is aligned across all consumers (incl. G5 reconciliation note)', () => {
    const pin = readJson(join(DATA, 'jmdict-pin.json'));
    expect(pin.release).toBe('3.6.2+20260803141815');
    const jmdictSha = pin.assets['jmdict-eng-3.6.2+20260803141815.json.zip'].sha256;
    const kanjidicSha = pin.assets['kanjidic2-en-3.6.2+20260803141815.json.zip'].sha256;

    const fetchPy = readFileSync(join(REPO, 'corpus/src/corpus/sources/jmdict/fetch.py'), 'utf8');
    expect(fetchPy).toContain(`PINNED_TAG = "${pin.release}"`);
    expect(fetchPy).toContain(jmdictSha);
    expect(fetchPy).toContain(kanjidicSha);

    const provYml = readFileSync(join(REPO, 'corpus/src/corpus/sources/jmdict/PROVENANCE.yml'), 'utf8');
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
    expectedDistributed.set('data/manifest.json', sha256(readFileSync(join(DATA, 'manifest.json'))));
    expectedDistributed.set('data/jmdict-pin.json', sha256(readFileSync(join(DATA, 'jmdict-pin.json'))));
    for (const pool of POOL_ORDER) {
      for (const rel of manifest.pools[pool]) {
        const siteRel = `data/${pool}/${rel}`;
        if (excludedSet.has(siteRel)) continue;
        expectedDistributed.set(siteRel, manifest.poolFileDigests[pool][rel].sha256);
      }
    }
    expect(expectedDistributed.size).toBe(110); // 108 distributed pool files + data/manifest.json + data/jmdict-pin.json

    // Source corridorAssetFiles excludes the 2 build-only G5 provenance fixtures and includes all 110 distributed files
    const sourceAssets = new Set(corridorAssetFiles(CORRIDOR).map((p) => p.slice(CORRIDOR.length + 1)));
    for (const excluded of excludedSet) {
      expect(sourceAssets.has(excluded), `build-only fixture leaked into corridorAssetFiles: ${excluded}`).toBe(false);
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
    const desktopBundledSite = join(tmpBase, 'desktop-app/Contents/Resources/site/corridor');

    const assertCompletePackagedSite = (rootDir, label) => {
      const identity = verifyBundledArtifact(rootDir);
      const byPath = new Map(identity.files.map((f) => [f.path, f.sha256]));

      // 1. ZERO legacy paths and ZERO excluded build-only G5 provenance files
      for (const forbiddenPrefix of ['data/share_alike/animcjk/', 'data/parts-graph/']) {
        expect([...byPath.keys()].some((p) => p.startsWith(forbiddenPrefix)), `${label}: leaked ${forbiddenPrefix}`).toBe(false);
      }
      for (const excluded of excludedSet) {
        expect(byPath.has(excluded), `${label}: build-only fixture shipped: ${excluded}`).toBe(false);
        expect(existsSync(join(rootDir, excluded)), `${label}: build-only file on disk: ${excluded}`).toBe(false);
      }

      // 2. EVERY single distributed file in all 5 pools + manifest + jmdict-pin matches exact SHA-256 on disk and in build-identity.json
      for (const [siteRel, expectedSha] of expectedDistributed) {
        expect(byPath.get(siteRel), `${label}: build-identity mismatch on ${siteRel}`).toBe(expectedSha);
        const bytes = readFileSync(join(rootDir, siteRel));
        expect(sha256(bytes), `${label}: disk digest mismatch on ${siteRel}`).toBe(expectedSha);
        // 3. ZERO /Users/ or /home/ private machine paths across 100% of packaged pool files (ZERO exemptions!)
        const text = bytes.toString('utf8');
        expect(text, `${label}: private machine path leaked in ${siteRel}`).not.toMatch(/\/Users\/|\/home\//u);
      }

      // 4. Every pool file present under data/<pool>/ in the packaged output is accounted for in manifest.json
      for (const pool of POOL_ORDER) {
        const poolPrefix = `data/${pool}/`;
        const shippedInPool = [...byPath.keys()].filter((p) => p.startsWith(poolPrefix)).sort();
        const expectedInPool = manifest.pools[pool]
          .map((rel) => `${poolPrefix}${rel}`)
          .filter((siteRel) => !excludedSet.has(siteRel))
          .sort();
        expect(shippedInPool, `${label}: unexpected file set in ${poolPrefix}`).toEqual(expectedInPool);
      }
      return identity;
    };

    try {
      // 1. Real PWA build
      execFileSync(process.execPath, [join(REPO, 'scripts/build-corridor-site.mjs'), '--out', pwaSite], {
        cwd: REPO,
        encoding: 'utf8',
        timeout: 120_000,
      });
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

      // 3. Real desktop host staging + verified bundled site (exact build.cjs extraResources contract)
      const desktopBuildSrc = readFileSync(join(REPO, 'prototypes/bunki-desktop/tools/build.cjs'), 'utf8');
      expect(desktopBuildSrc).toContain("extraResources: [{ from: site, to: 'site/corridor', filter: ['**/*'] }");
      const beforeDesktop = verifyArtifact(pwaSite);
      expect(beforeDesktop.artifactSha256).toBe(pwaIdentity.artifactSha256);
      const stagedHost = await stageDesktopHost({ root: REPO, output: desktopHostDir });
      stagedHost.verifyInputs();
      stagedHost.verifyStaged();
      mkdirSync(dirname(desktopBundledSite), { recursive: true });
      cpSync(pwaSite, desktopBundledSite, { recursive: true, dereference: false });
      const afterDesktop = verifyArtifact(desktopBundledSite);
      expect(afterDesktop.artifactSha256).toBe(pwaIdentity.artifactSha256);
      assertCompletePackagedSite(desktopBundledSite, 'Desktop-bundled');
    } finally {
      rmSync(tmpBase, { recursive: true, force: true });
    }
  }, 180_000);

  test('iOS host and desktop packaging scripts have zero stale pool paths', () => {
    const iosBuild = readFileSync(join(REPO, 'scripts/build-ios-host.mjs'), 'utf8');
    const desktopBuild = readFileSync(join(REPO, 'prototypes/bunki-desktop/tools/build.cjs'), 'utf8');
    const artifactVerify = readFileSync(join(REPO, 'prototypes/bunki-desktop/lib/artifact.cjs'), 'utf8');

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
