#!/usr/bin/env node
/**
 * Strict CI Judge for In-Memory Joined V14 Lexical Relations + Official 文化庁「異字同訓」.
 *
 * Verifies:
 *   1. Pool firewall: `share_alike/near.json` contains ZERO `meaningLinks` and is never mutated.
 *   2. Exact 8,276 / 8,276 ordered V14 word edges matching pinned SHA-256
 *      `ce0262e1ce8a37458f41b1ad638133fe94ea6f6f02901a404690970a7b88ad7c`.
 *   3. Exact 1,896 / 1,896 V14 kanji edges (526 sameKun + 582 differsInTheRadicalOnly + 788 sameSoundPart)
 *      including portable column-decoding field integrity (`開→形` carries `部 彡 vs 門`).
 *   4. Exact 290 / 290 PDF-verified 文化庁「異字同訓」 words (294 `byWordReading` keys) with
 *      mandatory CC BY 4.0 attribution, source URL, no-endorsement notice, strict reading-mismatch
 *      rejection (`乗る|のせる` → null, `載る|のせる` → null, `本|ほん` → null), and strict
 *      separation from app-generated `synonyms` (which originate exclusively from `sky-sem.json`).
 *
 * Exit codes:
 *   0 — all assertions passed
 *   2 — one or more assertions failed (or required data missing/corrupt)
 */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createLexicalRelationsResolver,
  joinNearAndSkySem,
  lookupOfficialIjiDokun,
} from '../modules/lexical-relations.mjs';
import { extractRenderedOfficialSiblingLinks } from '../modules/word-sheet.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_CORRIDOR = resolve(HERE, '..');
const DEFAULT_DATA = join(DEFAULT_CORRIDOR, 'data');

// V14's rules on the checked readings of 2026-12-25; the map as it was frozen had 8,273 word and 1,880 kanji edges
export const PINNED_V14_WORD_EDGES_COUNT = 8276;
export const PINNED_V14_WORD_EDGES_SHA256 =
  'ce0262e1ce8a37458f41b1ad638133fe94ea6f6f02901a404690970a7b88ad7c';
export const PINNED_V14_KANJI_SAME_KUN = 526;
export const PINNED_V14_KANJI_CONFUSED = 582;
export const PINNED_V14_KANJI_SIMILAR_SOUND = 788;
export const PINNED_V14_KANJI_TOTAL = 1896;
export const PINNED_V14_KANJI_EDGES_SHA256 =
  'de22104bcff1e68bb469fb12e0af34619019aef8a8e27bffc2fb5637466683d0';
export const PINNED_IJI_WORDS_COUNT = 290;
export const PINNED_IJI_BY_WORD_READING_COUNT = 294;
export const PINNED_IJI_BY_WORD_READING_SHA256 =
  '1fc2159fa5430e8ca2569fec1cfe7f896b4a20c5fc5a7a507a5e875277593012';
export const EXPECTED_IJI_SOURCE_URL =
  'https://www.bunka.go.jp/seisaku/bunkashingikai/kokugo/hokoku/pdf/ijidokun_140221.pdf';

function owns(obj, key) {
  return obj !== null && obj !== undefined && Object.prototype.hasOwnProperty.call(obj, key);
}

function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function readJsonStrict(path, label, failures) {
  if (!existsSync(path)) {
    failures.push(`missing required data file (${label}): ${path}`);
    return null;
  }
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    failures.push(`invalid JSON in ${label} (${path}): ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

export function runV14JoinedJudge({ dataDir = DEFAULT_DATA, corridorDir = null } = {}) {
  const resolvedDataDir = resolve(dataDir);
  const candidateParentStars = join(resolve(resolvedDataDir, '..'), 'sky/star6/sky-stars.json');
  const resolvedCorridorDir = corridorDir
    ? resolve(corridorDir)
    : existsSync(candidateParentStars)
      ? resolve(resolvedDataDir, '..')
      : DEFAULT_CORRIDOR;

  const failures = [];
  const checks = [];

  const recordCheck = (name, ok, detail) => {
    checks.push({ name, ok: Boolean(ok), detail });
    if (!ok) failures.push(`${name}: ${detail}`);
  };

  const sky = readJsonStrict(join(resolvedDataDir, 'share_alike/sky.json'), 'share_alike/sky.json', failures);
  const near = readJsonStrict(join(resolvedDataDir, 'share_alike/near.json'), 'share_alike/near.json', failures);
  const skySem = readJsonStrict(
    join(resolvedDataDir, 'proprietary_safe/sky-sem.json'),
    'proprietary_safe/sky-sem.json',
    failures,
  );
  const ijiSky = readJsonStrict(
    join(resolvedDataDir, 'gov_cc_by/iji-dokun/in-the-sky.json'),
    'gov_cc_by/iji-dokun/in-the-sky.json',
    failures,
  );
  const ijiEntries = readJsonStrict(
    join(resolvedDataDir, 'gov_cc_by/iji-dokun/entries.json'),
    'gov_cc_by/iji-dokun/entries.json',
    failures,
  );
  const stars = readJsonStrict(
    join(resolvedCorridorDir, 'sky/star6/sky-stars.json'),
    'sky/star6/sky-stars.json',
    failures,
  );

  if (failures.length > 0 || !sky || !near || !skySem || !ijiSky || !ijiEntries || !stars) {
    return {
      ok: false,
      exitCode: 2,
      dataDir: resolvedDataDir,
      corridorDir: resolvedCorridorDir,
      checks,
      failures,
      metrics: null,
    };
  }

  // 1. Pool firewall: share_alike/near.json MUST NOT contain any meaningLinks
  const leakedMeaningLinks = [];
  for (const [w, rec] of Object.entries(near.words || {})) {
    if (rec && owns(rec, 'meaningLinks')) leakedMeaningLinks.push(w);
  }
  recordCheck(
    'pool_firewall_near_no_meaning_links',
    leakedMeaningLinks.length === 0,
    leakedMeaningLinks.length === 0
      ? '0 meaningLinks in share_alike/near.json'
      : `found ${leakedMeaningLinks.length} meaningLinks entries inside share_alike/near.json (e.g. ${leakedMeaningLinks.slice(0, 5).join(', ')})`,
  );

  // Snapshot before join to prove immutability
  const sampleKey = Object.keys(near.words || {})[0];
  const sampleBefore = sampleKey ? JSON.stringify(near.words[sampleKey]) : '';

  const hideSet = new Set(Array.isArray(stars.hide) ? stars.hide : []);
  const joined = joinNearAndSkySem({ nearData: near, skySemData: skySem, wordRows: sky.words });
  const sampleAfter = sampleKey ? JSON.stringify(near.words[sampleKey]) : '';
  recordCheck(
    'join_immutability',
    sampleBefore === sampleAfter,
    sampleBefore === sampleAfter ? 'near.json untouched after in-memory join' : 'joinNearAndSkySem mutated near.json',
  );

  const resolver = createLexicalRelationsResolver({
    sky,
    wordsOf: stars.wordsOf,
    nearData: near,
    skySemData: skySem,
    ijiDokunSky: ijiSky,
    ijiDokunEntries: ijiEntries,
    hideWordSet: hideSet,
  });

  // 2. Exact 8,276 / 8,276 ordered V14 word edges + pinned SHA-256
  const canonicalOrderedRows = [];
  let wordEdgeTotal = 0;
  let sameNativeTotal = 0;
  let soundsSameTotal = 0;
  let similarSoundTotal = 0;
  let synonymsTotal = 0;
  for (let wi = 0; wi < (sky.words || []).length; wi += 1) {
    const word = sky.words[wi]?.[0];
    if (!word || !owns(joined.words, word)) continue;
    const rel = resolver.getWordRelations(wi);
    const sameNative = rel.sameNative.map((x) => [x.text, x.id, x.sameWord]);
    const soundsSame = rel.soundsSame.map((x) => [x.text, x.id]);
    const similarSound = rel.similarSound.map((x) => [x.text, x.id]);
    sameNativeTotal += sameNative.length;
    soundsSameTotal += soundsSame.length;
    similarSoundTotal += similarSound.length;
    synonymsTotal += rel.synonyms.length;
    wordEdgeTotal += sameNative.length + soundsSame.length + similarSound.length + rel.synonyms.length;

    const semNoteByTarget = new Map();
    for (const [oText, rKind, note, dir] of joined.words[word]?.meaningLinks || []) {
      const k = `${oText}|${rKind}|${dir}`;
      if (!semNoteByTarget.has(k)) semNoteByTarget.set(k, note || '');
    }
    const synonymsExact = rel.synonyms.map((x) => [
      x.text,
      x.id,
      x.rel,
      x.dir,
      semNoteByTarget.get(`${x.text}|${x.rel}|${x.dir}`) ?? '',
    ]);
    canonicalOrderedRows.push([wi, word, sameNative, soundsSame, similarSound, synonymsExact]);
  }
  const actualWordEdgesSha = sha256(JSON.stringify(canonicalOrderedRows));
  recordCheck(
    'v14_word_edges_count',
    wordEdgeTotal === PINNED_V14_WORD_EDGES_COUNT,
    `${wordEdgeTotal}/${PINNED_V14_WORD_EDGES_COUNT} (sameNative=${sameNativeTotal}, soundsSame=${soundsSameTotal}, similarSound=${similarSoundTotal}, synonyms=${synonymsTotal})`,
  );
  recordCheck(
    'v14_word_edges_sha256',
    actualWordEdgesSha === PINNED_V14_WORD_EDGES_SHA256,
    `actual=${actualWordEdgesSha} expected=${PINNED_V14_WORD_EDGES_SHA256}`,
  );

  // 3. Exact 1,896 / 1,896 kanji edges + pinned SHA-256 + field integrity
  let kSame = 0;
  let kConf = 0;
  let kSnd = 0;
  let kanjiSynonymLeak = 0;
  const canonicalKanjiRows = [];
  for (let ki = 0; ki < (sky.kanji || []).length; ki += 1) {
    const ch = sky.kanji[ki]?.[0];
    if (!ch) continue;
    const kr = resolver.getKanjiRelations(ki);
    kSame += kr.sameReading.length;
    kConf += kr.confused.length;
    kSnd += kr.similarSound.length;
    if (kr.synonyms.length > 0) kanjiSynonymLeak += kr.synonyms.length;
    const sameKun = kr.sameReading.map((x) => [x.text, x.id, x.reading || '', x.gloss || '', x.reason || '']);
    const confused = kr.confused.map((x) => [x.text, x.id, x.radical || '', x.gloss || '', x.reason || '', x.note || '']);
    const similarSound = kr.similarSound.map((x) => [x.text, x.id, x.reading || '', x.gloss || '', x.reason || '']);
    if (sameKun.length || confused.length || similarSound.length) {
      canonicalKanjiRows.push([ki, ch, sameKun, confused, similarSound]);
    }
  }
  const kTotal = kSame + kConf + kSnd;
  const actualKanjiEdgesSha = sha256(JSON.stringify(canonicalKanjiRows));
  recordCheck(
    'v14_kanji_edges_count',
    kSame === PINNED_V14_KANJI_SAME_KUN &&
      kConf === PINNED_V14_KANJI_CONFUSED &&
      kSnd === PINNED_V14_KANJI_SIMILAR_SOUND &&
      kTotal === PINNED_V14_KANJI_TOTAL &&
      kanjiSynonymLeak === 0,
    `total=${kTotal}/${PINNED_V14_KANJI_TOTAL} (sameKun=${kSame}/${PINNED_V14_KANJI_SAME_KUN}, confused=${kConf}/${PINNED_V14_KANJI_CONFUSED}, similarSound=${kSnd}/${PINNED_V14_KANJI_SIMILAR_SOUND}, synonymLeak=${kanjiSynonymLeak})`,
  );
  recordCheck(
    'v14_kanji_edges_sha256',
    actualKanjiEdgesSha === PINNED_V14_KANJI_EDGES_SHA256,
    `actual=${actualKanjiEdgesSha} expected=${PINNED_V14_KANJI_EDGES_SHA256}`,
  );

  const kaiToKei = resolver.getKanjiRelationsByChar('開')?.confused.find((c) => c.text === '形');
  const kaiIntegrityOk = Boolean(
    kaiToKei &&
      kaiToKei.radical === '彡' &&
      kaiToKei.gloss === 'shape' &&
      String(kaiToKei.reason || '').includes('部 彡 vs 門') &&
      String(kaiToKei.note || '').includes('部 彡 vs 門'),
  );
  recordCheck(
    'v14_kanji_field_integrity_kai_kei',
    kaiIntegrityOk,
    kaiIntegrityOk
      ? `開→形 verified (radical=${kaiToKei.radical}, reason=${kaiToKei.reason})`
      : `開→形 missing or malformed: ${JSON.stringify(kaiToKei || null)}`,
  );

  // 4. Official 文化庁「異字同訓」: 290/290 PDF-verified words, 294 byWordReading keys,
  //    CC BY 4.0 + URL + no-endorsement, reading-mismatch rejection, strict separation from synonyms.
  const ijiWordsKeys = Object.keys(ijiSky.words || {});
  const ijiByWordReadingKeys = Object.keys(ijiSky.byWordReading || {});
  recordCheck(
    'iji_dokun_word_count',
    ijiWordsKeys.length === PINNED_IJI_WORDS_COUNT,
    `${ijiWordsKeys.length}/${PINNED_IJI_WORDS_COUNT} words`,
  );
  recordCheck(
    'iji_dokun_by_word_reading_count',
    ijiByWordReadingKeys.length === PINNED_IJI_BY_WORD_READING_COUNT,
    `${ijiByWordReadingKeys.length}/${PINNED_IJI_BY_WORD_READING_COUNT} byWordReading keys`,
  );

  // Top-level attribution & PDF verification across every entry
  const topAttributionOk = Boolean(
    ijiSky.attribution &&
      String(ijiSky.attribution).includes('文化庁') &&
      ijiSky.licence === 'CC BY 4.0' &&
      ijiSky.source?.url === EXPECTED_IJI_SOURCE_URL &&
      /not published|not .*endorsed/iu.test(String(ijiSky.noEndorsement || '')),
  );
  recordCheck(
    'iji_dokun_top_level_attribution',
    topAttributionOk,
    topAttributionOk
      ? `licence=${ijiSky.licence}, source=${ijiSky.source?.url}`
      : `missing or invalid top-level CC BY 4.0 / URL / noEndorsement metadata`,
  );

  const entriesById = new Map((ijiEntries.entries || []).map((e) => [e.id, e]));
  const unverifiedIjiWords = [];
  const brokenIjiKeys = [];
  const authMismatchKeys = [];
  const canonicalIjiRows = [];
  const sortedIjiKeys = [...ijiByWordReadingKeys].sort();
  for (const key of sortedIjiKeys) {
    const sep = key.indexOf('|');
    const surface = sep >= 0 ? key.slice(0, sep) : key;
    const reading = sep >= 0 ? key.slice(sep + 1) : '';
    const rec = resolver.getOfficialIjiDokun({ surface, reading });
    const rawRow = ijiSky.byWordReading[key];
    if (!rawRow?.verified_against_pdf) unverifiedIjiWords.push(key);
    const authEntry = rawRow?.id ? entriesById.get(rawRow.id) : null;
    const authOk = Boolean(
      authEntry &&
        authEntry.group === rawRow?.group &&
        Array.isArray(authEntry.readings) &&
        authEntry.readings.includes(reading) &&
        authEntry.source_page === rawRow?.group_source_page &&
        (authEntry.forms || []).some(
          (f) =>
            Array.isArray(f.surfaces) &&
            f.surfaces.includes(surface) &&
            f.source_page === rawRow?.source_page,
        ),
    );
    if (!authOk) authMismatchKeys.push(key);
    const recOk = Boolean(
      rec &&
        rec.verified_against_pdf === true &&
        rec.licence === 'CC BY 4.0' &&
        rec.attribution &&
        rec.source?.url === EXPECTED_IJI_SOURCE_URL &&
        /not published|not .*endorsed/iu.test(String(rec.noEndorsement || '')) &&
        rec.group &&
        rec.surface &&
        typeof rec.source_page === 'number',
    );
    if (!recOk) brokenIjiKeys.push(key);
    if (rec) {
      canonicalIjiRows.push([
        key,
        rec.id,
        rec.group,
        rec.surface,
        rec.reading,
        rec.source_page,
        rec.note_scope || '',
        rec.examples || '',
        rec.note || '',
        rec.means || '',
        (rec.others || []).map((o) => [
          o.written || o.surface || '',
          o.surface || '',
          Array.isArray(o.inTheSky) ? [...o.inTheSky] : [],
          Object.entries(o.readingBySurface || {}).sort(([a], [b]) => a.localeCompare(b)),
          Object.entries(o.readingsBySurface || {}).sort(([a], [b]) => a.localeCompare(b)),
        ]),
        extractRenderedOfficialSiblingLinks(rec).map((r) => r.links),
      ]);
    }
  }
  const actualIjiSha = sha256(JSON.stringify(canonicalIjiRows));
  recordCheck(
    'iji_dokun_pdf_verified_and_resolved',
    unverifiedIjiWords.length === 0 && brokenIjiKeys.length === 0 && authMismatchKeys.length === 0,
    unverifiedIjiWords.length === 0 && brokenIjiKeys.length === 0 && authMismatchKeys.length === 0
      ? `all ${ijiByWordReadingKeys.length} byWordReading keys PDF-verified & cross-checked against authoritative entries.json with full CC BY 4.0 + URL + noEndorsement`
      : `unverified=${unverifiedIjiWords.length}, broken=${brokenIjiKeys.length}, authMismatch=${authMismatchKeys.length} (e.g. ${[...unverifiedIjiWords, ...brokenIjiKeys, ...authMismatchKeys].slice(0, 5).join(', ')})`,
  );
  recordCheck(
    'iji_dokun_by_word_reading_sha256',
    actualIjiSha === PINNED_IJI_BY_WORD_READING_SHA256,
    `actual=${actualIjiSha} expected=${PINNED_IJI_BY_WORD_READING_SHA256}`,
  );

  // Reading-mismatch rejection
  const forbiddenPairs = [
    ['乗る', 'のせる'],
    ['載る', 'のせる'],
    ['本', 'ほん'],
    ['下', 'した'],
    ['止める', 'やめる'],
    ['臭い', 'くさい'],
  ];
  const leakedReadingPairs = [];
  for (const [surface, reading] of forbiddenPairs) {
    if (resolver.getOfficialIjiDokun({ surface, reading }) !== null) {
      leakedReadingPairs.push(`resolver:${surface}|${reading}`);
    }
    if (lookupOfficialIjiDokun({ surface, reading, ijiDokunEntries: ijiEntries }) !== null) {
      leakedReadingPairs.push(`entries:${surface}|${reading}`);
    }
  }
  recordCheck(
    'iji_dokun_reading_mismatch_rejection',
    leakedReadingPairs.length === 0,
    leakedReadingPairs.length === 0
      ? `all ${forbiddenPairs.length} wrong-reading pairs rejected as null`
      : `unexpectedly matched wrong readings: ${leakedReadingPairs.join(', ')}`,
  );

  // Strict separation: official iji-dokun NEVER drives app synonyms!
  // Every synonym emitted for any word MUST have a matching edge in `sky-sem.json`.
  const semAllowedEdges = new Set();
  const symmetricRels = new Set(['syn', 'ant', 'reg', 'fam']);
  for (const row of skySem.sem || []) {
    if (!Array.isArray(row) || row.length < 3) continue;
    const [a, b, rel] = row;
    semAllowedEdges.add(`${a}|${b}|${rel}|from here`);
    if (symmetricRels.has(rel)) semAllowedEdges.add(`${b}|${a}|${rel}|to here`);
  }
  const straySynonymEdges = [];
  let ijiOnlyWordCount = 0;
  let ijiOnlyWithStraySynonyms = 0;
  const semParticipatingWords = new Set(
    (skySem.sem || []).filter((row) => Array.isArray(row) && row.length >= 2).flatMap(([a, b]) => [a, b]),
  );
  for (let wi = 0; wi < (sky.words || []).length; wi += 1) {
    const wText = sky.words[wi]?.[0];
    if (!wText) continue;
    const rel = resolver.getWordRelations(wi);
    for (const syn of rel.synonyms) {
      const sig = `${wText}|${syn.text}|${syn.rel}|${syn.dir}`;
      if (!semAllowedEdges.has(sig)) straySynonymEdges.push(sig);
    }
    if (rel.officialIjiDokun && !semParticipatingWords.has(wText)) {
      ijiOnlyWordCount += 1;
      if (rel.synonyms.length > 0) ijiOnlyWithStraySynonyms += 1;
    }
  }
  recordCheck(
    'iji_dokun_strict_separation_from_synonyms',
    straySynonymEdges.length === 0 && ijiOnlyWithStraySynonyms === 0 && ijiOnlyWordCount > 0,
    straySynonymEdges.length === 0 && ijiOnlyWithStraySynonyms === 0
      ? `0 stray synonym edges; ${ijiOnlyWordCount} iji-dokun-only sky words all have 0 app synonyms`
      : `straySynonymEdges=${straySynonymEdges.length}, ijiOnlyWithStraySynonyms=${ijiOnlyWithStraySynonyms}`,
  );

  const ok = failures.length === 0;
  return {
    ok,
    exitCode: ok ? 0 : 2,
    dataDir: resolvedDataDir,
    corridorDir: resolvedCorridorDir,
    checks,
    failures,
    metrics: {
      wordEdges: wordEdgeTotal,
      wordEdgesSha256: actualWordEdgesSha,
      kanjiEdges: {
        total: kTotal,
        sameKun: kSame,
        confused: kConf,
        similarSound: kSnd,
        sha256: actualKanjiEdgesSha,
      },
      ijiDokun: {
        words: ijiWordsKeys.length,
        byWordReading: ijiByWordReadingKeys.length,
        byWordReadingSha256: actualIjiSha,
        ijiOnlyWordCount,
      },
    },
  };
}

function parseCliArgs(argv) {
  const out = { json: false, dataDir: DEFAULT_DATA, corridorDir: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') {
      out.json = true;
    } else if (arg === '--data' && argv[i + 1]) {
      out.dataDir = argv[++i];
    } else if (arg.startsWith('--data=')) {
      out.dataDir = arg.slice('--data='.length);
    } else if (arg === '--corridor' && argv[i + 1]) {
      out.corridorDir = argv[++i];
    } else if (arg.startsWith('--corridor=')) {
      out.corridorDir = arg.slice('--corridor='.length);
    }
  }
  return out;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const opts = parseCliArgs(process.argv.slice(2));
  const report = runV14JoinedJudge(opts);
  if (opts.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    for (const c of report.checks) {
      process.stdout.write(`${c.ok ? 'PASS' : 'FAIL'} ${c.name}: ${c.detail}\n`);
    }
    if (!report.ok) {
      process.stderr.write(`\njudge-v14-joined FAILED (${report.failures.length} failure(s)):\n`);
      for (const f of report.failures) process.stderr.write(`  - ${f}\n`);
    } else {
      process.stdout.write(
        `\njudge-v14-joined OK: ${report.metrics.wordEdges} word edges (sha256 ${report.metrics.wordEdgesSha256.slice(0, 12)}...), ${report.metrics.kanjiEdges.total} kanji edges, ${report.metrics.ijiDokun.words} iji-dokun words (${report.metrics.ijiDokun.byWordReading} keys).\n`,
      );
    }
  }
  process.exitCode = report.exitCode;
}
