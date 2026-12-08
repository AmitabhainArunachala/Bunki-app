/* global process */
/**
 * Licence-Pool Firewall verification suite (PR-4).
 *
 * Enforces strict pool separation, deterministic manifests, attribution &
 * modification notices, allowlisted index schemas, single JMdict/KANJIDIC2
 * release pinning, and packaged output integrity across:
 *   1. Source tree (`prototypes/corridor/data/`)
 *   2. Real packaged PWA site (`scripts/build-corridor-site.mjs`)
 *   3. iOS (`scripts/build-ios-host.mjs`, `apps/kairo-ios/`) and desktop
 *      (`prototypes/bunki-desktop/`) packaging contracts.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import {
  POOL_ORDER,
  buildDataManifest,
  encodeDataManifest,
} from '../scripts/build-data-manifest.mjs';
import { corridorAssetFiles } from '../scripts/corridor-assets.mjs';

const require = createRequire(import.meta.url);
const { verifyBundledArtifact } = require('../prototypes/bunki-desktop/lib/artifact.cjs');

const REPO = resolve(fileURLToPath(new globalThis.URL('..', import.meta.url)));
const CORRIDOR = join(REPO, 'prototypes/corridor');
const DATA = join(CORRIDOR, 'data');

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readJson = (absPath) => JSON.parse(readFileSync(absPath, 'utf8'));

// Exact SHA-256 of the two immutable G5 upstream fixtures whose bytes are pinned
// in data/share_alike/parts-graph/g5-inputs.json (parts.contract.test.mjs).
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
const LOCATOR_RE = /^[0-9A-Za-z._-]+$/u;

const ALLOWED_DR_TYPES = new Set([
  'busy_people',
  'crowley',
  'gakken',
  'halpern_kkd',
  'halpern_kkld',
  'halpern_kkld_2ed',
  'halpern_njecd',
  'heisig',
  'heisig6',
  'henshall',
  'henshall3',
  'jf_cards',
  'kanji_in_context',
  'kodansha_compact',
  'maniette',
  'moro',
  'nelson_c',
  'nelson_n',
  'oneill_kk',
  'oneill_names',
  'sakade',
  'sh_kk',
  'sh_kk2',
  'tutt_cards',
]);
const ALLOWED_QC_TYPES = new Set(['skip', 'skipMisclassification', 'sh_desc', 'four_corner', 'deroo']);
const ALLOWED_MISCLASS = new Set(['posn', 'stroke_count', 'stroke_and_posn', 'stroke_diff']);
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

describe('1. Source tree — deterministic data/manifest.json and 5-pool isolation', () => {
  test('data/manifest.json matches deterministic build-data-manifest.mjs --check', () => {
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
  });

  test('all 5 licence pools exist with exact digests, zero legacy leaks, zero private machine paths', () => {
    const manifest = readJson(join(DATA, 'manifest.json'));
    expect(manifest.built).toBe('deterministic — no clock, no rng');
    expect(Object.keys(manifest.pools)).toEqual([...POOL_ORDER]);
    expect(Object.keys(manifest.poolMetadata)).toEqual([...POOL_ORDER]);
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

describe('2. share_alike/near.json — strict licence-pool firewall', () => {
  test('build-near.py --check passes and never reads proprietary_safe/sky-sem.json', () => {
    const builderSrc = readFileSync(join(CORRIDOR, 'tools/build-near.py'), 'utf8');
    expect(builderSrc).not.toContain('open(SEM');
    expect(builderSrc).not.toMatch(/read_(?:bytes|text)\([^)]*sky-sem/u);
    const out = execFileSync('python3', ['-I', join(CORRIDOR, 'tools/build-near.py'), '--check'], {
      cwd: REPO,
      encoding: 'utf8',
    });
    const parsed = JSON.parse(out);
    expect(parsed.check).toBe(true);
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
});

describe('3. gov_cc_by/iji-dokun/ — official 文化庁 dataset, CC BY 4.0 & PDF visual verification', () => {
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
      entriesMatchedInSky: 127,
    });
  });

  test('entries.json, in-the-sky.json, PROVENANCE.json, NOTICE.txt preserve structure, attribution & PDF verification', () => {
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

    // Every form preserves full okurigana and note_scope='form'; every footnote stays entry-scoped
    let totalForms = 0;
    for (const entry of entriesDoc.entries) {
      expect(entry.unsure).toBeUndefined();
      expect(entry.verified_against_pdf).toBe(true);
      expect(entry.source_page).toBeGreaterThanOrEqual(8);
      expect(entry.printed_page).toBe(entry.source_page - 4);
      for (const fn of entry.footnote_notes) {
        expect(fn.note_scope).toBe('entry');
      }
      for (const form of entry.forms) {
        totalForms += 1;
        expect(form.note_scope).toBe('form');
        expect(form.kanji).toBe(form.surface);
        expect(form.surfaces.join('・')).toBe(form.surface);
        expect(form.okurigana).toHaveLength(form.surfaces.length);
        // Verify okurigana is never stripped from surface
        for (let i = 0; i < form.surfaces.length; i += 1) {
          expect(form.surfaces[i].endsWith(form.okurigana[i])).toBe(true);
        }
      }
    }
    expect(totalForms).toBe(309);

    // 290 sky words compatible with sky-lab-vnext/src/lexical-relations.js
    expect(Object.keys(skyDoc.words)).toHaveLength(290);
    for (const [word, row] of Object.entries(skyDoc.words)) {
      expect(typeof row.reading).toBe('string');
      expect(typeof row.means).toBe('string');
      expect(typeof row.examples).toBe('string');
      expect(Array.isArray(row.others)).toBe(true);
      expect(Array.isArray(row.footnotes)).toBe(true);
      expect(row.note_scope).toBe('form');
      expect(row.footnote_scope).toBe('entry');
      expect(row.verified_against_pdf).toBe(true);
      expect(word.endsWith(row.okurigana)).toBe(true);
      expect(row.source_page).toBeGreaterThanOrEqual(8);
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

    // Exact SHA-256 hashes of strokes.json and all 16 shards match disk
    expect(eq.inputs.strokes.sha256).toBe(sha256(readFileSync(join(DATA, 'share_alike/strokes.json'))));
    expect(Object.keys(eq.inputs.animcjkShards)).toHaveLength(16);
    for (let s = 0; s < 16; s += 1) {
      const sid = s.toString(16).padStart(2, '0');
      const shardBytes = readFileSync(join(DATA, `arphic_copyleft/animcjk/${sid}.json`));
      expect(eq.inputs.animcjkShards[sid].sha256).toBe(sha256(shardBytes));
    }
  });

  test('arphic_copyleft/animcjk/ keeps unaltered ARPHIC-PUBLIC-LICENSE.txt and per-file Article 3(b) notices', () => {
    const dir = join(DATA, 'arphic_copyleft/animcjk');
    const licenseBytes = readFileSync(join(dir, 'ARPHIC-PUBLIC-LICENSE.txt'));
    expect(sha256(licenseBytes)).toBe(ARPHIC_LICENSE_SHA256);

    const index = readJson(join(dir, 'index.json'));
    expect(index.pool).toBe('arphic_copyleft');
    expect(index.licence).toBe('Arphic Public License');
    expect(index.licenceFile).toBe('ARPHIC-PUBLIC-LICENSE.txt');
    expect(index.modificationNotice).toMatch(/Modified by Bunki/u);
    expect(index.modificationNotice).toContain('ARPHIC-PUBLIC-LICENSE.txt');

    let totalKanji = 0;
    for (let s = 0; s < 16; s += 1) {
      const sid = s.toString(16).padStart(2, '0');
      const shard = readJson(join(dir, `${sid}.json`));
      expect(shard.pool).toBe('arphic_copyleft');
      expect(shard.licence).toBe('Arphic Public License');
      expect(shard.licenceFile).toBe('ARPHIC-PUBLIC-LICENSE.txt');
      expect(shard.modificationNotice).toMatch(/Modified by Bunki/u);
      expect(shard.modificationNotice).toContain('ARPHIC-PUBLIC-LICENSE.txt');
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

describe('6. share_alike/kanji-indexes.json allowlist, reconciliation, and single JMdict/KANJIDIC2 pin', () => {
  test('build-kanji-indexes.py --check passes and generator rejects >16 char and prose locators', () => {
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

    // Hard generator rejection probe
    const probe = execFileSync(
      'python3',
      [
        '-I',
        '-c',
        `import importlib.util
spec = importlib.util.spec_from_file_location("bki", ${JSON.stringify(join(CORRIDOR, 'tools/build-kanji-indexes.py'))})
mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
rejected = []
for bad in ("12345678901234567", "keyword mnemonic", "意味の解説"):
    try:
        mod.check_locator("亜", "dictionaryReferences.heisig", bad)
    except ValueError:
        rejected.append(bad)
print(len(rejected))`,
      ],
      { cwd: REPO, encoding: 'utf8' },
    ).trim();
    expect(probe).toBe('3');
  });

  test('kanji-indexes.json enforces strict allowlist, <=16 char locators, SKIP+EDRDG attribution, KKLD parity, and no NFC/NFKC folding', () => {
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
      for (const [t, v] of Object.entries(rec.dictionaryReferences || {})) {
        expect(ALLOWED_DR_TYPES.has(t), `non-allowlisted dr_type ${t} on ${ch}`).toBe(true);
        const list = Array.isArray(v) ? v : [v];
        for (const item of list) {
          const val = t === 'moro' ? item.value : item;
          expect(typeof val).toBe('string');
          expect(val.length, `locator > 16 chars on ${ch}.${t}: ${val}`).toBeLessThanOrEqual(16);
          expect(val, `non-code locator on ${ch}.${t}: ${val}`).toMatch(LOCATOR_RE);
        }
      }
      for (const [t, v] of Object.entries(rec.queryCodes || {})) {
        expect(ALLOWED_QC_TYPES.has(t), `non-allowlisted qc_type ${t} on ${ch}`).toBe(true);
        if (t === 'skipMisclassification') {
          for (const item of v) {
            expect(item.code.length).toBeLessThanOrEqual(16);
            expect(item.code).toMatch(LOCATOR_RE);
            expect(ALLOWED_MISCLASS.has(item.misclass)).toBe(true);
          }
        } else {
          const list = Array.isArray(v) ? v : [v];
          for (const val of list) {
            expect(val.length).toBeLessThanOrEqual(16);
            expect(val).toMatch(LOCATOR_RE);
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

  test('single JMdict/KANJIDIC2 release pin 3.6.2+20260803141815 is aligned across all consumers', () => {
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

    expect(pin.upstreamAlignmentTarget.repo).toBe('nihongo-srs');
    expect(pin.upstreamAlignmentTarget.targetPr).toBe('PR-5.5');
    expect(pin.upstreamAlignmentTarget.targetRelease).toBe(pin.release);
  });
});

describe('7. Packaged outputs — real PWA site build + iOS & desktop bundle rules', () => {
  test('real build-corridor-site.mjs output preserves all 5 pools, notices, and zero legacy leaks, and passes iOS/desktop bundle verifier', () => {
    // Confirm corridorAssetFiles includes all required licence files from source
    const sourceAssets = corridorAssetFiles(CORRIDOR).map((p) => p.slice(CORRIDOR.length + 1));
    expect(sourceAssets).toContain('data/arphic_copyleft/animcjk/ARPHIC-PUBLIC-LICENSE.txt');
    expect(sourceAssets).toContain('data/gov_cc_by/iji-dokun/PROVENANCE.json');
    expect(sourceAssets).toContain('data/gov_cc_by/iji-dokun/in-the-sky.json');
    expect(sourceAssets).toContain('data/share_alike/near.json');
    expect(sourceAssets).toContain('data/share_alike/kanji-indexes.json');
    expect(sourceAssets).toContain('data/share_alike/parts-graph/graph.json');
    expect(sourceAssets).toContain('data/original/animcjk-equivalence.json');
    expect(sourceAssets.some((p) => p.startsWith('data/share_alike/animcjk/'))).toBe(false);
    expect(sourceAssets.some((p) => p.startsWith('data/parts-graph/'))).toBe(false);

    // Build a real packaged PWA site into an ephemeral external dir and always clean up in finally
    const scratchParent =
      process.env.CI && process.env.RUNNER_TEMP
        ? join(process.env.RUNNER_TEMP, 'bunki-licence-firewall')
        : join(homedir(), '.dharma/bunki/verifier-receipts/licence-firewall');
    mkdirSync(scratchParent, { recursive: true });
    const tmpBase = mkdtempSync(join(scratchParent, 'site-'));
    const siteDir = join(tmpBase, 'site');

    try {
      execFileSync(process.execPath, [join(REPO, 'scripts/build-corridor-site.mjs'), '--out', siteDir], {
        cwd: REPO,
        encoding: 'utf8',
        timeout: 120_000,
      });

      // Exact same artifact verifier used by BOTH iOS (scripts/build-ios-host.mjs) and desktop (prototypes/bunki-desktop/tools/build.cjs)
      const identity = verifyBundledArtifact(siteDir);
      const shipped = new Set(identity.files.map((f) => f.path));

      // Required firewalled pool outputs & attribution files shipped in packaged site
      for (const reqPath of [
        'data/manifest.json',
        'data/jmdict-pin.json',
        'data/arphic_copyleft/animcjk/ARPHIC-PUBLIC-LICENSE.txt',
        'data/arphic_copyleft/animcjk/index.json',
        'data/arphic_copyleft/animcjk/00.json',
        'data/arphic_copyleft/animcjk/0f.json',
        'data/gov_cc_by/iji-dokun/entries.json',
        'data/gov_cc_by/iji-dokun/in-the-sky.json',
        'data/gov_cc_by/iji-dokun/PROVENANCE.json',
        'data/gov_cc_by/iji-dokun/NOTICE.txt',
        'data/share_alike/near.json',
        'data/share_alike/kanji-indexes.json',
        'data/share_alike/parts-graph/graph.json',
        'data/share_alike/parts-graph/unmapped.json',
        'data/share_alike/radicals214.json',
        'data/original/animcjk-equivalence.json',
      ]) {
        expect(shipped.has(reqPath), `packaged site missing ${reqPath}`).toBe(true);
      }

      // Zero legacy un-firewalled paths in packaged build-identity.json or filesystem
      expect([...shipped].some((p) => p.startsWith('data/share_alike/animcjk/'))).toBe(false);
      expect([...shipped].some((p) => p.startsWith('data/parts-graph/'))).toBe(false);
      expect(existsSync(join(siteDir, 'data/share_alike/animcjk'))).toBe(false);
      expect(existsSync(join(siteDir, 'data/parts-graph'))).toBe(false);

      // Verify packaged bytes preserve firewall invariants
      expect(sha256(readFileSync(join(siteDir, 'data/arphic_copyleft/animcjk/ARPHIC-PUBLIC-LICENSE.txt')))).toBe(
        ARPHIC_LICENSE_SHA256,
      );
      const packagedNear = readJson(join(siteDir, 'data/share_alike/near.json'));
      expect(Object.values(packagedNear.words).some((e) => Object.hasOwn(e, 'meaningLinks'))).toBe(false);
      const packagedIji = readJson(join(siteDir, 'data/gov_cc_by/iji-dokun/in-the-sky.json'));
      expect(packagedIji.attribution).toBe(IJI_ATTRIBUTION);
      expect(packagedIji.verification.unverified_count).toBe(0);
    } finally {
      rmSync(tmpBase, { recursive: true, force: true });
    }
  }, 120_000);

  test('iOS host and desktop packaging scripts consume canonical built site with zero stale pool paths', () => {
    const iosBuild = readFileSync(join(REPO, 'scripts/build-ios-host.mjs'), 'utf8');
    const desktopBuild = readFileSync(join(REPO, 'prototypes/bunki-desktop/tools/build.cjs'), 'utf8');
    const artifactVerify = readFileSync(join(REPO, 'prototypes/bunki-desktop/lib/artifact.cjs'), 'utf8');

    // Both iOS and desktop verify & embed the complete build-corridor-site artifact intact (no stripping of data/ or licence files)
    expect(iosBuild).toContain('verifyBundledArtifact');
    expect(iosBuild).toContain('cpSync(site, staging');
    expect(desktopBuild).toContain('verifyBundledArtifact');
    expect(artifactVerify).toContain("build-identity.json");

    for (const [label, src] of [
      ['scripts/build-ios-host.mjs', iosBuild],
      ['prototypes/bunki-desktop/tools/build.cjs', desktopBuild],
      ['prototypes/bunki-desktop/lib/artifact.cjs', artifactVerify],
    ]) {
      expect(src, `stale share_alike/animcjk in ${label}`).not.toContain('share_alike/animcjk');
      expect(src, `stale data/parts-graph in ${label}`).not.toContain('data/parts-graph');
    }

    // Check apps/kairo-ios Swift sources have no stale pool paths
    const iosSwiftFiles = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(?:swift|js|mjs)$/u.test(entry.name)) iosSwiftFiles.push(full);
      }
    };
    walk(join(REPO, 'apps/kairo-ios'));
    for (const file of iosSwiftFiles) {
      const src = readFileSync(file, 'utf8');
      expect(src, `stale share_alike/animcjk in ${file}`).not.toContain('share_alike/animcjk');
      expect(src, `stale data/parts-graph in ${file}`).not.toContain('data/parts-graph');
    }
  });
});
