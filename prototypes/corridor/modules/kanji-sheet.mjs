/**
 * Canonical Dependency-Injected KanjiSheet (PR-7).
 *
 * Strict invariants:
 *   - ZERO imports from `../corridor.js` or any cyclic seam (imports ONLY from
 *     zero-import / acyclic sibling leaves: `./kanji-parts.mjs`, `./lexical-relations.mjs`,
 *     `./stroke-player.mjs`).
 *   - ZERO UTF-16 code-unit slicing on kanji surfaces (astral & IVS safe).
 *   - One order, each character drawn once (John, 2026-12-16): the character as the brush writes it, its readings,
 *     its meaning, its parts, the words that use it; then what is near it, practice, books and sources.
 *   - Strict 4-layer calm progressive disclosure (`DESIGN-LAW.md`):
 *       Layer 1 — Hero (`Read / Mean`): primary kanji >= 28px, readings, core meaning,
 *                 calm facts & mastery status. ZERO hero index numbers, ZERO raw internal IDs,
 *                 ZERO inline legalistic disclaimers.
 *       Layer 2 — `Write`, inside the hero: unified `stroke-player.mjs` (KanjiVG Tier 0 + approved AnimCJK
 *                 Tier 1); one calm line (MISSING_KANJIVG_MESSAGE) for unstroked
 *                 Wall kanji with zero broken controls.
 *       Layer 3 — `Built / Near` + visually separate Official 文化庁 fold
 *                 `「同じ訓読みの漢字の使い分け」`: ONE deduplicated visual breakdown
 *                 (a row per part of the character's own first level; the radical is marked on its row;
 *                 directed variants), V14 `Near` via `lexical-relations.mjs`
 *                 (all interactive secondary kanji >= 18px), strictly separate official fold.
 *       Layer 4 — `Use` (real compounds/idioms) + collapsed `Books & Dictionaries` fold
 *                 (edition-scoped `DictionaryIndexEntry` records, Kodansha, SKIP, Nelson,
 *                 Morohashi) + ONE collapsed `Sources` disclosure at the foot.
 *   - Unlocks ALL 5,477 Wall kanji cleanly via layered fallback resolution.
 */

import {
  createKanjiPartsIndex,
  disambiguateRadical,
  getVariantRelations,
} from './kanji-parts.mjs';
import {
  collectKanjiOfficialIjiGroups,
  createLexicalRelationsResolver,
  lookupOfficialIjiDokun,
} from './lexical-relations.mjs';
import {
  MISSING_KANJIVG_MESSAGE,
  hasKanjiVgStrokes,
  mountStrokePlayer,
} from './stroke-player.mjs';

// The Books shelf's display names, keyed by the edition id `kanji-parts.mjs` emits (DESIGN-LAW §4.1: an id is
// never a learner's label). Each is the book's own title, with its author where the title alone does not place
// it; the titles are the ones KANJIDIC2 documents for its dictionary references. Older ids keep their names.
/** A radical's own code, and the code the parts' table writes the same shape with. */
const KS_RADICAL_AS_WRITTEN = Object.freeze({
  '⻌': '辶', 攴: '攵', 戶: '戸', 彐: '彑', 夊: '夂', 曰: '日', '⺼': '月', 食: '飠', 靑: '青', 黃: '黄', 麥: '麦', 黑: '黒', 齒: '歯',
});
const KS_KKLD_TITLE = Object.freeze(['講談社 漢英学習字典', "The Kodansha Kanji Learner's Dictionary"]);
const KS_EDITION_LABELS = Object.freeze({
  'kanjidic2-classical': ['康熙部首', 'Classical radical (Kangxi)'],
  'nelson-classic': ['ネルソン漢英辞典', 'Classic Nelson'],
  'nelson-new': ['新ネルソン漢英辞典', 'New Nelson'],
  'halpern-njecd': ['新漢英字典（ハルペン）', 'New Japanese–English Character Dictionary (Halpern)'],
  'halpern-kkd': ['The Kodansha Kanji Dictionary（ハルペン）', 'The Kodansha Kanji Dictionary (Halpern)'],
  'halpern-kkld': [`${KS_KKLD_TITLE[0]}（1999年版）`, `${KS_KKLD_TITLE[1]}, 1999 edition`],
  'halpern-kkld-1999': [`${KS_KKLD_TITLE[0]}（1999年版）`, `${KS_KKLD_TITLE[1]}, 1999 edition`],
  'halpern-kkld-2ed': [`${KS_KKLD_TITLE[0]}（2013年版）`, `${KS_KKLD_TITLE[1]}, 2013 edition`],
  'halpern-kkld-2013': [`${KS_KKLD_TITLE[0]}（2013年版）`, `${KS_KKLD_TITLE[1]}, 2013 edition`],
  'heisig-5ed': ['Remembering the Kanji（第1〜5版）', 'Remembering the Kanji (Heisig), 1st–5th editions'],
  'heisig-6ed': ['Remembering the Kanji（第6版）', 'Remembering the Kanji (Heisig), 6th edition'],
  'heisig-rtk': ['Remembering the Kanji（第1〜5版）', 'Remembering the Kanji (Heisig), 1st–5th editions'],
  'heisig-rtk6': ['Remembering the Kanji（第6版）', 'Remembering the Kanji (Heisig), 6th edition'],
  'morohashi': ['大漢和辞典（諸橋）', 'Dai Kan-Wa Jiten (Morohashi)'],
  'morohashi-daikanwajiten': ['大漢和辞典（諸橋）', 'Dai Kan-Wa Jiten (Morohashi)'],
  'henshall': [
    'A Guide to Remembering Japanese Characters（Henshall）',
    'A Guide to Remembering Japanese Characters (Henshall)',
  ],
  'henshall-3ed': [
    'A Guide to Reading and Writing Japanese 第3版（Henshall）',
    'A Guide to Reading and Writing Japanese, 3rd edition (Henshall)',
  ],
  'gakken': ['A New Dictionary of Kanji Usage（学研）', 'A New Dictionary of Kanji Usage (Gakken)'],
  'crowley': [
    'The Kanji Way to Japanese Language Power（Crowley）',
    'The Kanji Way to Japanese Language Power (Crowley)',
  ],
  // KANJIDIC2's jf_cards is "Japanese Kanji Flashcards" (Hodges and Okazaki), not a Japan Foundation set.
  'japan-foundation-cards': [
    'Japanese Kanji Flashcards（Hodges・Okazaki）',
    'Japanese Kanji Flashcards (Hodges & Okazaki)',
  ],
  'kanji-in-context': ['Kanji in Context', 'Kanji in Context'],
  'kodansha-compact': ['講談社 コンパクト漢字ガイド', 'Kodansha Compact Kanji Guide'],
  'maniette': ['Les Kanjis dans la tête（Maniette）', 'Les Kanjis dans la tête (Maniette)'],
  'oneill-essential-kanji': ["Essential Kanji（O'Neill）", "Essential Kanji (O'Neill)"],
  'oneill-japanese-names': ["Japanese Names（O'Neill）", "Japanese Names (O'Neill)"],
  'sakade': [
    'A Guide to Reading and Writing Japanese（Sakade）',
    'A Guide to Reading and Writing Japanese (Sakade)',
  ],
  'sh-kk': ['Kanji & Kana（Spahn・Hadamitzky）', 'Kanji & Kana (Spahn & Hadamitzky)'],
  'sh-kk2': ['Kanji & Kana 2011年版（Spahn・Hadamitzky）', 'Kanji & Kana, 2011 edition (Spahn & Hadamitzky)'],
  'spahn-hadamitzky-1ed': ['Kanji & Kana（Spahn・Hadamitzky）', 'Kanji & Kana (Spahn & Hadamitzky)'],
  'spahn-hadamitzky-2ed': [
    'Kanji & Kana 2011年版（Spahn・Hadamitzky）',
    'Kanji & Kana, 2011 edition (Spahn & Hadamitzky)',
  ],
  'tuttle-cards': ['Tuttle 漢字カード', 'Tuttle Kanji Cards'],
  'busy-people': ['Japanese for Busy People', 'Japanese for Busy People'],
  'japanese-for-busy-people': ['Japanese for Busy People', 'Japanese for Busy People'],
  'halpern-skip': ['SKIP コード（ハルペン）', 'SKIP code (Halpern)'],
  'spahn-hadamitzky-desc': [
    'The Kanji Dictionary（Spahn・Hadamitzky）',
    'The Kanji Dictionary (Spahn & Hadamitzky)',
  ],
  'four-corner': ['四角号碼', 'Four-Corner code'],
  'deroo': ['2001 Kanji（De Roo）', '2001 Kanji (De Roo)'],
});

/** A book's display name. An id the table does not know is still never shown as it is spelt. */
function ksEditionLabel(deps, edition) {
  const pair = ksOwns(KS_EDITION_LABELS, edition) ? KS_EDITION_LABELS[edition] : null;
  if (pair) return ksTx(deps, pair[0], pair[1]);
  const words = String(edition || '')
    .split(/[-_\s]+/u)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1));
  return words.join(' ') || ksTx(deps, '辞書', 'Dictionary');
}

/**
 * What a book's row says beyond its number, in a learner's words. The parts index writes its notes for the
 * people who maintain it ("naive 8 - 6 = 2 is wrong", an edition id, a misclassification code); the shelf says
 * only the two things a reader looking the kanji up can use, and the radical a book files it under (set under
 * the book's name, where it differs) covers the rest (DESIGN-LAW §4.1, §4.2).
 */
function ksLearnerBookNotes(deps, entry) {
  const note = String(entry?.notes || '');
  if (!note) return [];
  const listed = (items) =>
    items.length > 1 ? `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}` : String(items[0]);
  const out = [];
  const counts = /Alternate attested stroke counts: ([\d,\s]+)\./u.exec(note);
  if (counts) {
    const total = Number(entry.total_strokes);
    const others = counts[1]
      .split(',')
      .map((n) => Number(n.trim()))
      .filter((n) => Number.isInteger(n) && n > 0 && n !== total);
    if (others.length) {
      out.push(
        ksTx(
          deps,
          `${others.join('画・')}画と数えることもある`,
          `Also counted as ${listed(others)} strokes`,
        ),
      );
    }
  }
  const skip = /SKIP misclassifications noted: ([^.]+)\./u.exec(note);
  if (skip) {
    const codes = [...skip[1].matchAll(/\d+-\d+-\d+/gu)].map((m) => m[0]);
    if (codes.length) {
      out.push(ksTx(deps, `${codes.join('・')} で引かれることもある`, `Often looked up as ${listed(codes)}`));
    }
  }
  return out;
}

const KS_INTERNAL_ID_RE = /^(?:kvg:|kanjivg-|example-shard-|kanjidic2:|kanji:U\+|part:)/iu;

const KS_IJI_DEFAULT_URL =
  'https://www.bunka.go.jp/seisaku/bunkashingikai/kokugo/hokoku/pdf/ijidokun_140221.pdf';

function ksOwns(obj, key) {
  return obj !== null && obj !== undefined && Object.prototype.hasOwnProperty.call(obj, key);
}

function ksEl(doc, tag, cls = '', text = null) {
  const node = doc.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function ksExternalLink(doc, href, label) {
  const safe = /^https:\/\//u.test(String(href || '')) ? String(href) : '';
  if (!safe) return doc.createTextNode(label || '');
  const a = doc.createElement('a');
  a.href = safe;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = label || safe;
  return a;
}

function ksTx(deps, ja, en) {
  if (typeof deps?.tx === 'function') return deps.tx(ja, en);
  if (typeof deps?.bi === 'function') return deps.bi() ? en : ja;
  return en;
}

function ksIsSingleHan(value) {
  if (typeof value !== 'string' || !value) return false;
  const scalars = Array.from(value);
  if (scalars.length !== 1) return false;
  const cp = scalars[0].codePointAt(0);
  if (cp == null || (cp >= 0xd800 && cp <= 0xdfff)) return false;
  return (
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0x20000 && cp <= 0x323af) ||
    (cp >= 0x2f800 && cp <= 0x2fa1f)
  );
}

function ksSplitWallReadings(raw) {
  return String(raw || '')
    .trim()
    .split(/\s+/u)
    .map((s) => s.trim())
    .filter(Boolean);
}

function ksExtractKanjidicSourceVersion(kanjiIndexes) {
  const prov = kanjiIndexes?.provenance;
  const srcWithHash = Array.isArray(kanjiIndexes?.sources)
    ? kanjiIndexes.sources.find((s) => typeof s?.sha256 === 'string' && /^[0-9a-f]{64}$/u.test(s.sha256))
    : null;
  if (!prov?.release || !prov?.dictionaryDate || !prov?.databaseVersion || !srcWithHash?.sha256) {
    return null;
  }
  return {
    schemaVersion: 1,
    release: prov.release,
    archiveSha256: srcWithHash.sha256,
    dictionaryDate: prov.dictionaryDate,
    databaseVersion: prov.databaseVersion,
  };
}

/**
 * Resolve a canonical display/saveable kanji record across ALL 5,477 Wall kanji
 * plus core `D.kanji`, `reference-extra.json`, `kanji-indexes.json`, and `BunkiSkipUI`.
 * Never mutates input sources.
 */
function buildWallKanjiRecord(
  id,
  {
    retained = null,
    coreKanji = null,
    referenceRecord = null,
    wallData = null,
    kanjiIndexes = null,
    skipRecord = null,
  } = {},
) {
  if (retained) return retained;
  if (coreKanji) return coreKanji;
  // Keep the exact source, including intentional empty arrays, on the save path.
  if (referenceRecord?.dictionaryOnly) return referenceRecord.c === id ? referenceRecord : null;

  const idxEntries = kanjiIndexes?.entries || null;
  const idxEntry = idxEntries && ksOwns(idxEntries, id) ? idxEntries[id] : null;
  const wallTuple = wallData?.info && ksOwns(wallData.info, id) ? wallData.info[id] : null;

  if (!referenceRecord && !idxEntry && !wallTuple && !skipRecord) return null;

  const on = referenceRecord?.on?.length
    ? [...referenceRecord.on]
    : skipRecord?.on?.length
      ? [...skipRecord.on]
      : wallTuple
        ? ksSplitWallReadings(wallTuple[0])
        : [];
  const kun = referenceRecord?.kun?.length
    ? [...referenceRecord.kun]
    : skipRecord?.kun?.length
      ? [...skipRecord.kun]
      : wallTuple
        ? ksSplitWallReadings(wallTuple[1])
        : [];
  const wallMeanings = wallTuple?.[2]
    ? String(wallTuple[2])
        .split(/[;,]/u)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const meanings = referenceRecord?.meanings?.length
    ? [...referenceRecord.meanings]
    : skipRecord?.meanings?.length
      ? [...skipRecord.meanings]
      : wallMeanings;
  const m =
    referenceRecord?.m ||
    skipRecord?.m ||
    (wallTuple?.[2] ? String(wallTuple[2]).trim() : meanings.join('; '));
  const st =
    referenceRecord?.st ??
    idxEntry?.strokeCounts?.[0] ??
    skipRecord?.st ??
    null;
  const rad =
    referenceRecord?.rad ??
    idxEntry?.radicals?.classical ??
    skipRecord?.rad ??
    null;
  const sourceVersion =
    skipRecord?.sourceVersion || ksExtractKanjidicSourceVersion(kanjiIndexes) || null;

  return {
    c: id,
    on,
    kun,
    completeOn: referenceRecord?.completeOn || on,
    completeKun: referenceRecord?.completeKun || kun,
    m,
    meanings,
    st,
    rad,
    parts: [],
    officialReadings: referenceRecord?.officialReadings || [],
    readingsState: referenceRecord?.readingsState || 'complete',
    joyoOutsideCore: Boolean(referenceRecord?.joyoOutsideCore),
    wallUnlocked: Boolean(wallTuple || idxEntry),
    skipFallback: Boolean(skipRecord?.skipFallback || (!coreKanji && (wallTuple || idxEntry))),
    ...(sourceVersion ? { sourceVersion } : {}),
  };
}

/**
 * Determine whether a key is a valid unlockable kanji (in D.kanji, 5,477 Wall set,
 * kanji-indexes.json, reference-extra, or SKIP index).
 */
function isWallOrCatalogKanji(
  key,
  {
    coreKanjiMap = null,
    wallData = null,
    wallCharsSet = null,
    kanjiIndexes = null,
    referenceRecords = null,
    skipRecord = null,
    skipLoaded = null,
    allowUnloadedSingleHan = false,
  } = {},
) {
  if (typeof key !== 'string' || !key) return false;
  if (coreKanjiMap && ksOwns(coreKanjiMap, key)) return true;
  if (wallCharsSet && wallCharsSet.has(key)) return true;
  if (wallData?.info && ksOwns(wallData.info, key)) return true;
  if (kanjiIndexes?.entries && ksOwns(kanjiIndexes.entries, key)) return true;
  if (referenceRecords && typeof referenceRecords.has === 'function' && referenceRecords.has(key)) {
    return true;
  }
  if (skipRecord) return true;
  // Admit unresolved single Han characters whenever ANY lookup catalog (wall, kanjiIndexes, or SKIP)
  // is not yet loaded so the sheet opens and offers a live Retry instead of failing closed early!
  const allCatalogsLoaded = Boolean(
    wallData &&
      kanjiIndexes?.entries &&
      (skipLoaded === null ? true : Boolean(skipLoaded)),
  );
  if (allowUnloadedSingleHan && !allCatalogsLoaded && ksIsSingleHan(key)) return true;
  return false;
}

function ksSanitizeComponentLiteral(lit, selfChar) {
  if (typeof lit !== 'string') return '';
  const trimmed = lit.trim();
  if (!trimmed || trimmed === selfChar) return '';
  if (KS_INTERNAL_ID_RE.test(trimmed)) return '';
  const scalars = Array.from(trimmed);
  if (scalars.length > 2) return '';
  return trimmed;
}

const activeStrokePlayersBySheet = new WeakMap();
const activeStrokeObserversBySheet = new WeakMap();
const activeStrokeRemountersBySheet = new WeakMap();
const pendingLoadRemountersBySheet = new WeakMap();

function destroyKanjiSheetResources(sheet) {
  if (!sheet || typeof sheet !== 'object') return;
  const handle = activeStrokePlayersBySheet.get(sheet);
  if (handle && typeof handle.destroy === 'function') {
    try {
      handle.destroy();
    } catch {
      /* ignore teardown errors */
    }
  }
  activeStrokePlayersBySheet.delete(sheet);
  const obs = activeStrokeObserversBySheet.get(sheet);
  if (obs && typeof obs.disconnect === 'function') {
    try {
      obs.disconnect();
    } catch {
      /* ignore */
    }
  }
  activeStrokeObserversBySheet.delete(sheet);
}

/**
 * Remount a stroked KanjiSheet's `mountStrokePlayer` instance when a cached sheet
 * is restored on Back navigation (preventing a destroyed handle from sitting dead).
 */
function remountKanjiSheetResources(sheet) {
  if (!sheet || typeof sheet !== 'object') return false;
  const finalizePendingLoad = pendingLoadRemountersBySheet.get(sheet);
  if (typeof finalizePendingLoad === 'function') {
    finalizePendingLoad();
  }
  if (activeStrokePlayersBySheet.has(sheet)) return true;
  const remount = activeStrokeRemountersBySheet.get(sheet);
  if (typeof remount === 'function') {
    remount();
    return true;
  }
  return false;
}

function registerKanjiStrokeHandle(sheet, handle) {
  if (!sheet || !handle) return;
  destroyKanjiSheetResources(sheet);
  activeStrokePlayersBySheet.set(sheet, handle);
  const root = sheet.ownerDocument?.body || sheet.ownerDocument?.documentElement || sheet.parentNode;
  const page = sheet.ownerDocument?.documentElement;
  const look = page?.getAttribute('data-theme') || '';
  if (root && typeof MutationObserver === 'function') {
    const observer = new MutationObserver(() => {
      if (!sheet.isConnected) {
        destroyKanjiSheetResources(sheet);
      } else if ((page?.getAttribute('data-theme') || '') !== look) {
        // another look: the ink and the ground are painted into the plate, so the plate is made afresh
        activeStrokeRemountersBySheet.get(sheet)?.();
      }
    });
    try {
      observer.observe(root, { childList: true, subtree: true });
      if (page) observer.observe(page, { attributes: true, attributeFilter: ['data-theme'] });
      activeStrokeObserversBySheet.set(sheet, observer);
    } catch {
      /* jsdom or non-node parent */
    }
  }
}

function ksCollectKanjiIjiEntries(ch, kanjiRel, deps) {
  const results = [];
  const seenGroup = new Set();
  const pushUnique = (rec) => {
    if (!rec) return;
    const key = String(rec.id || rec.group || rec.surface || '');
    if (!key || seenGroup.has(key)) return;
    seenGroup.add(key);
    results.push(rec);
  };

  const ijiEntries = deps?.ijiDokunEntries || deps?.D?.ijiDokunEntries || null;
  const ijiSky = deps?.ijiDokunSky || deps?.D?.ijiDokunSky || null;
  if (typeof deps?.getKanjiOfficialIjiEntries === 'function') {
    for (const rec of deps.getKanjiOfficialIjiEntries(ch) || []) {
      pushUnique(rec);
    }
  } else if (ijiEntries?.entries && Array.isArray(ijiEntries.entries)) {
    for (const rec of collectKanjiOfficialIjiGroups(ch, { ijiDokunEntries: ijiEntries, ijiDokunSky: ijiSky })) {
      pushUnique(rec);
    }
  }
  if (kanjiRel?.officialIjiDokun) {
    pushUnique(kanjiRel.officialIjiDokun);
  }
  if (!results.length && ijiSky?.words) {
    for (const surf of Object.keys(ijiSky.words)) {
      if (!Array.from(surf).includes(ch)) continue;
      const rec = lookupOfficialIjiDokun({
        surface: surf,
        ijiDokunSky: ijiSky,
        ijiDokunEntries: ijiEntries,
        fallbackUnfiltered: true,
      });
      if (rec) pushUnique(rec);
    }
  }
  return results;
}

function ksSplitOfficialForms(other) {
  const rawList = [];
  if (Array.isArray(other?.surfaces) && other.surfaces.length) {
    for (const s of other.surfaces) {
      const t = String(s || '').trim();
      if (t && !rawList.includes(t)) rawList.push(t);
    }
  }
  if (Array.isArray(other?.inTheSky) && other.inTheSky.length) {
    for (const s of other.inTheSky) {
      const t = String(s || '').trim();
      if (t && !rawList.includes(t)) rawList.push(t);
    }
  }
  const labelText = String(other?.surface || other?.written || '').trim();
  if (labelText) {
    for (const part of labelText.split(/[・、／/]/u)) {
      const t = part.replace(/[（(][^）)]*[）)]/gu, '').replace(/[*＊]+$/gu, '').trim();
      if (t && !rawList.includes(t)) rawList.push(t);
    }
  }
  return rawList;
}

function ksResolveSingleFormReading(formWord, item, rec, forms, idx) {
  if (item?.readingBySurface?.[formWord]) return item.readingBySurface[formWord];
  if (Array.isArray(item?.readings) && item.readings[idx]) return item.readings[idx];
  const groupReads = (
    Array.isArray(rec?.officialReadings) && rec.officialReadings.length
      ? rec.officialReadings
      : String(rec?.reading || String(rec?.group || '').replace(/^\d+:/u, ''))
          .split('・')
          .map((r) => r.trim())
          .filter(Boolean)
  );
  if (groupReads.length === 1) return groupReads[0];
  if (forms.length === groupReads.length && groupReads[idx]) return groupReads[idx];
  // Match by trailing hiragana okurigana
  const scalars = Array.from(String(formWord || ''));
  let i = scalars.length;
  while (i > 0) {
    const cp = scalars[i - 1].codePointAt(0);
    if (cp >= 0x3041 && cp <= 0x3096) i -= 1;
    else break;
  }
  const trailing = scalars.slice(i).join('');
  if (trailing) {
    const hit = groupReads.find((r) => r.endsWith(trailing));
    if (hit) return hit;
  }
  return '';
}

const KS_IJI_ROLE_LABELS = Object.freeze({
  headword: ['見出し語', 'Headword'],
  example: ['用例に出てくる', 'Used in an example'],
  note: ['説明に出てくる', 'Named in the note'],
  footnote: ['脚注に出てくる', 'Named in a footnote'],
});

/**
 * Visually Separate Official 文化庁 Fold — `「同じ訓読みの漢字の使い分け」`.
 * Strictly distinct from app-generated `Near` neighbours; preserves official
 * `group`, `surface`, `okurigana`, `examples`, `note`, `source_page` (a note stands in the card of the
 * form it belongs to, so its scope is never printed as a field).
 * Full CC BY 4.0 + MEXT URL + Terms of Use + no-endorsement legal attribution
 * lives in the ONE collapsed `Sources` disclosure at the foot (DESIGN-LAW.md §4.2, §5).
 */
function renderKanjiOfficialIjiFold(doc, records, deps) {
  if (!Array.isArray(records) || !records.length) return null;
  const fold = ksEl(doc, 'details', 'kj-sec kj-fold official-iji-dokun-fold');
  fold.dataset.officialIjiDokun = 'kanji';
  fold.dataset.officialIjiGroupCount = String(records.length);
  const summary = ksEl(doc, 'summary', 'official-iji-summary');
  const title = ksEl(doc, 'span', 'official-iji-title', '「同じ訓読みの漢字の使い分け」');
  title.lang = 'ja';
  const sub = ksEl(
    doc,
    'span',
    'official-iji-sub',
    ksTx(deps, '文化庁「異字同訓」', 'Same reading, different kanji: which one to write'),
  );
  summary.append(title, sub);
  fold.append(summary);

  const body = ksEl(doc, 'div', 'official-iji-body');

  for (const rec of records) {
    const card = ksEl(doc, 'article', 'official-iji-card official-iji-card-current');
    card.dataset.ijiGroup = rec.group || '';
    if (rec.id) card.dataset.ijiGroupId = rec.id;
    if (rec.matchRole) card.dataset.ijiMatchRole = rec.matchRole;
    if (rec.note_scope) card.dataset.noteScope = rec.note_scope;

    const cleanGroup = String(rec.group || '').replace(/^\d+:/u, '');
    const metaParts = [];
    if (cleanGroup) metaParts.push(cleanGroup);
    if (rec.matchRole && KS_IJI_ROLE_LABELS[rec.matchRole]) {
      const [rJa, rEn] = KS_IJI_ROLE_LABELS[rec.matchRole];
      metaParts.push(ksTx(deps, rJa, rEn));
    }
    if (rec.source_page != null) metaParts.push(`p. ${rec.source_page}`);
    if (metaParts.length) {
      // which group, why it is here and the report's page: a label line, outside the tap-to-look-up layer
      const metaEl = ksEl(doc, 'p', 'official-iji-meta', metaParts.join(' · '));
      metaEl.dataset.japaneseLookup = 'off';
      card.append(metaEl);
    }

    const head = ksEl(doc, 'div', 'official-iji-surface-line');
    const primaryForms = ksSplitOfficialForms(rec);
    if (primaryForms.length && typeof deps?.go === 'function') {
      for (let idx = 0; idx < primaryForms.length; idx += 1) {
        const formWord = primaryForms[idx];
        const formReading = ksResolveSingleFormReading(formWord, rec, rec, primaryForms, idx);
        const btn = ksEl(doc, 'button', 'official-iji-link-btn');
        btn.type = 'button';
        btn.dataset.ijiPrimaryForm = formWord;
        if (formReading) btn.dataset.ijiFormReading = formReading;
        const g = ksEl(doc, 'span', 'official-iji-surface', formWord);
        g.lang = 'ja';
        btn.append(g);
        btn.addEventListener('click', () =>
          deps.go(
            {
              t: 'word',
              id: formWord,
              ...(formReading ? { reading: formReading } : {}),
            },
            { invoker: btn },
          ),
        );
        head.append(btn);
      }
    } else {
      const surf = ksEl(doc, 'span', 'official-iji-surface', rec.surface || '');
      surf.lang = 'ja';
      head.append(surf);
    }
    const readingText = rec.reading || (rec.officialReadings || []).join('・');
    if (rec.okurigana && rec.okurigana !== rec.surface) {
      const oku = ksEl(doc, 'span', 'official-iji-okurigana', `（${rec.okurigana}）`);
      oku.lang = 'ja';
      head.append(oku);
    }
    if (readingText) {
      const readEl = ksEl(doc, 'span', 'official-iji-okurigana', readingText);
      readEl.lang = 'ja';
      head.append(readEl);
    }
    card.append(head);

    const exText = Array.isArray(rec.examples)
      ? rec.examples.filter(Boolean).join('・')
      : typeof rec.examples === 'string'
        ? rec.examples.trim()
        : '';
    if (exText) {
      const exEl = ksEl(doc, 'p', 'official-iji-examples', exText);
      exEl.lang = 'ja';
      card.append(exEl);
    }

    const noteText = rec.note || rec.means || '';
    if (noteText) {
      const noteEl = ksEl(doc, 'p', 'official-iji-note', noteText);
      noteEl.lang = 'ja';
      card.append(noteEl);
    }

    if (Array.isArray(rec.others) && rec.others.length) {
      const siblings = ksEl(doc, 'div', 'official-iji-siblings');
      const sibList = ksEl(doc, 'div', 'official-iji-siblings-list');
      for (const other of rec.others) {
        const forms = ksSplitOfficialForms(other);
        if (!forms.length) continue;
        const row = ksEl(doc, 'div', 'official-iji-card');
        const btnRow = ksEl(doc, 'div', 'official-iji-surface-line');
        for (let idx = 0; idx < forms.length; idx += 1) {
          const formWord = forms[idx];
          const formReading = ksResolveSingleFormReading(formWord, other, rec, forms, idx);
          if (typeof deps?.go === 'function') {
            const btn = ksEl(doc, 'button', 'official-iji-link-btn');
            btn.type = 'button';
            btn.dataset.ijiSibling = formWord;
            if (formReading) btn.dataset.ijiSiblingReading = formReading;
            const g = ksEl(doc, 'span', 'official-iji-surface', formWord);
            g.lang = 'ja';
            btn.append(g);
            btn.addEventListener('click', () =>
              deps.go(
                {
                  t: 'word',
                  id: formWord,
                  ...(formReading ? { reading: formReading } : {}),
                },
                { invoker: btn },
              ),
            );
            btnRow.append(btn);
          } else {
            const span = ksEl(doc, 'span', 'official-iji-surface', formWord);
            span.lang = 'ja';
            btnRow.append(span);
          }
        }
        row.append(btnRow);
        const otherEx = Array.isArray(other.examples)
          ? other.examples.filter(Boolean).join('・')
          : typeof other.examples === 'string'
            ? other.examples.trim()
            : '';
        if (otherEx) {
          const exEl = ksEl(doc, 'p', 'official-iji-examples', otherEx);
          exEl.lang = 'ja';
          row.append(exEl);
        }
        if (other.note || other.means) {
          const mSpan = ksEl(doc, 'p', 'official-iji-note', other.note || other.means);
          mSpan.lang = 'ja';
          row.append(mSpan);
        }
        sibList.append(row);
      }
      if (sibList.childElementCount) {
        siblings.append(sibList);
        card.append(siblings);
      }
    }

    if (Array.isArray(rec.footnotes) && rec.footnotes.length) {
      const fnList = ksEl(doc, 'ul', 'official-iji-footnotes');
      for (const fn of rec.footnotes) {
        const li = ksEl(doc, 'li', '', String(fn));
        li.lang = 'ja';
        fnList.append(li);
      }
      card.append(fnList);
    }
    body.append(card);
  }

  fold.append(body);
  return fold;
}

/** A tile's second line that is written with kanji is study text: marked `lang="ja"`, it takes the study size
 * (DESIGN-LAW §4.5) where a Latin gloss keeps the small one. */
function ksMarkJapanese(node) {
  if (/\p{Script=Han}/u.test(node.textContent || '')) node.lang = 'ja';
  return node;
}

/** Text that names kanji inside a Latin line ("The scene of 門, the part inside 開"): each run of Han is a span
 * of its own (`.kj-inline-kanji`), so the glyph keeps a legible size where the words around it are small. A line
 * with no Latin letters is Japanese throughout and is set as one piece, at its element's own size. */
function ksAppendWithKanji(doc, parent, text) {
  const line = String(text ?? '');
  if (!/[A-Za-z]/u.test(line)) {
    parent.append(doc.createTextNode(line));
    return parent;
  }
  for (const piece of line.split(/(\p{Script=Han}+)/u)) {
    if (!piece) continue;
    if (/^\p{Script=Han}+$/u.test(piece)) {
      const span = ksEl(doc, 'span', 'kj-inline-kanji', piece);
      span.lang = 'ja';
      parent.append(span);
    } else {
      parent.append(doc.createTextNode(piece));
    }
  }
  return parent;
}

/** The small second line of a tile. It stands inside a button, so a kanji in it is never under the floor: a Japanese
 * line is set larger as a whole (`lang`), a Latin line keeps its size and only its kanji are larger. */
function ksTileSub(doc, text) {
  const line = ksAppendWithKanji(doc, ksEl(doc, 'span', 'kj-tile-sub'), text);
  return /[A-Za-z]/u.test(text) ? line : ksMarkJapanese(line);
}

/** The radical a book files the kanji under, with its stroke split; `key` tells two filings apart. */
function ksBookRadical(entry) {
  if (!entry || entry.radical_glyph == null) return null;
  const glyph = String(entry.radical_glyph);
  const form =
    entry.radical_form_used && String(entry.radical_form_used) !== glyph ? String(entry.radical_form_used) : '';
  const strokes =
    entry.radical_visual_strokes != null && entry.residual_strokes != null
      ? [entry.radical_visual_strokes, entry.residual_strokes]
      : null;
  if (!glyph && !form && !strokes) return null;
  return { glyph, form, strokes, key: `${form}|${glyph}|${strokes ? strokes.join('+') : ''}` };
}

/** "門 · 8 strokes + 4 more" at the head of the shelf (`words`), "肉 · 4+2" in a row that differs. The glyph
 * is a span of its own so it stays legible beside the small Latin text. */
function ksAppendBookRadical(doc, deps, parent, radical, { words = false } = {}) {
  const glyphSpan = (text) => {
    const span = ksEl(doc, 'span', 'kj-books-glyph', text);
    span.lang = 'ja';
    return span;
  };
  if (radical.form) {
    parent.append(glyphSpan(radical.form));
    if (radical.glyph) parent.append(doc.createTextNode(' ('), glyphSpan(radical.glyph), doc.createTextNode(')'));
  } else if (radical.glyph) {
    parent.append(glyphSpan(radical.glyph));
  }
  if (radical.strokes) {
    const [own, rest] = radical.strokes;
    const split = words
      ? ksTx(
          deps,
          `${own}画 ＋ 残り ${rest}画`,
          `${own} ${own === 1 ? 'stroke' : 'strokes'} + ${rest} more`,
        )
      : `${own}+${rest}`;
    parent.append(doc.createTextNode(`${radical.glyph || radical.form ? ' · ' : ''}${split}`));
  }
  return parent;
}

/**
 * Collapsed `Books & Dictionaries` fold (Layer 4).
 * Holds ALL dictionary index numbers (Kodansha KKLD, Nelson Classic cross-listings,
 * Morohashi, Halpern SKIP, Heisig, Spahn-Hadamitzky, Four-Corner, DeRoo) with honest
 * visual/residual stroke counts — ZERO index noise in the hero!
 */
function renderKanjiBooksFold(doc, ch, node, { dictEntries = [], kkld = null, readingNotesEl = null }, deps) {
  const fold = ksEl(doc, 'details', 'kj-sec kj-fold kj-books-fold kj-reference');
  fold.id = 'kanji-books';
  fold.dataset.kanjiBooksFold = 'true';
  fold.open = Boolean(node?.booksOpen);
  fold.addEventListener('toggle', () => {
    if (node) node.booksOpen = fold.open;
  });

  const summary = ksEl(doc, 'summary', 'kj-books-summary');
  summary.append(
    ksEl(doc, 'span', 'kj-fold-title', ksTx(deps, '辞書索引', 'Books & Dictionaries')),
  );
  const count = dictEntries.length + (kkld ? 1 : 0);
  if (count > 0) {
    summary.append(ksEl(doc, 'span', 'kj-fold-count', String(dictEntries.length || count)));
  }
  fold.append(summary);

  const body = ksEl(doc, 'div', 'kj-fold-body kj-books-body');

  // The radical and its stroke split are the same for nearly every book, and so is a note about the character
  // itself: each is said once at the head of the shelf (DESIGN-LAW §4.3). A row says its own only where its
  // book files the kanji differently.
  const headEntry = dictEntries.find((entry) => entry?.edition === 'kanjidic2-classical') || dictEntries[0] || null;
  const headRadical = ksBookRadical(headEntry);
  const headNotes = ksLearnerBookNotes(deps, headEntry);
  if (headRadical) {
    const line = ksEl(doc, 'p', 'kj-books-radical');
    line.dataset.kanjiBooksRadical = 'true';
    line.dataset.japaneseLookup = 'off';
    line.append(doc.createTextNode(`${ksTx(deps, '部首', 'Radical')} `));
    ksAppendBookRadical(doc, deps, line, headRadical, { words: true });
    body.append(line);
  }
  if (headNotes.length) {
    const note = ksEl(doc, 'p', 'kj-books-note', headNotes.join(' · '));
    note.dataset.japaneseLookup = 'off';
    body.append(note);
  }

  // Kodansha: its two edition numbers stated once, the book's own order opened from its name, and the kanji
  // before and after this one in that order.
  const kkldStated = new Map();
  if (kkld && (kkld.ed2013 || kkld.ed1999)) {
    const [ed, number] = kkld.ed2013 ? ['ed2013', kkld.ed2013] : ['ed1999', kkld.ed1999];
    const kkldWrap = ksEl(doc, 'div', 'kj-books-kkld');
    const near = typeof deps?.kkldNeighbours === 'function' ? deps.kkldNeighbours(ed, number) : null;

    const line = ksEl(doc, 'div', 'kkld-chip kj-kkld-entry');
    line.id = 'kanji-kkld';
    line.dataset.japaneseLookup = 'off';
    const door = ksEl(doc, 'button', 'kj-kkld-door');
    door.type = 'button';
    door.id = 'kanji-kkld-door';
    door.setAttribute(
      'aria-label',
      ksTx(
        deps,
        `講談社の番号 ${number} をひらく（番号順のすべての字の中で）`,
        `Open Kodansha number ${number}, among every kanji in Kodansha order`,
      ),
    );
    door.append(
      ksEl(doc, 'span', 'kj-kkld-title', ksTx(deps, KS_KKLD_TITLE[0], KS_KKLD_TITLE[1])),
      ksEl(doc, 'span', 'row-go', '›'),
    );
    door.lastChild.setAttribute('aria-hidden', 'true');
    door.addEventListener('click', () => deps.openKodanshaLookup?.(ed, number, door));
    const numbersText =
      typeof deps?.kkldLine === 'function'
        ? deps.kkldLine(ch)
        : [
            kkld.ed2013 ? ksTx(deps, `2013年版 #${kkld.ed2013}`, `2013 ed. #${kkld.ed2013}`) : '',
            kkld.ed1999 ? ksTx(deps, `1999年版 #${kkld.ed1999}`, `1999 ed. #${kkld.ed1999}`) : '',
          ]
            .filter(Boolean)
            .join(' · ');
    line.append(door);
    if (numbersText) {
      line.append(doc.createTextNode(' '), ksEl(doc, 'span', 'kj-kkld-numbers', numbersText));
      if (kkld.ed2013) kkldStated.set('halpern-kkld-2013', String(kkld.ed2013));
      if (kkld.ed1999) kkldStated.set('halpern-kkld-1999', String(kkld.ed1999));
    }
    kkldWrap.append(line);

    const steps = ksEl(doc, 'div', 'kanji-kkld-steps');
    const makeStep = (id, at, forward, ja, en) => {
      const b = ksEl(doc, 'button', 'kanji-kkld-step');
      b.type = 'button';
      b.id = id;
      b.dataset.uiContentValue = at[1];
      b.setAttribute('aria-label', ksTx(deps, `${ja} ${at[0]} ${at[1]}`, `${en} ${at[0]}, ${at[1]}`));
      const arrow = ksEl(doc, 'span', 'kj-kkld-arrow', forward ? '›' : '‹');
      arrow.setAttribute('aria-hidden', 'true');
      const glyph = ksEl(doc, 'span', 'kj-tile-glyph', at[1]);
      glyph.lang = 'ja';
      const num = ksEl(doc, 'span', 'kj-kkld-number', String(at[0]));
      if (forward) b.append(num, glyph, arrow);
      else b.append(arrow, num, glyph);
      b.addEventListener('click', () => deps.go?.({ t: 'kanji', id: at[1], from: node?.from }, { invoker: b }));
      return b;
    };
    if (near?.prev) {
      steps.append(makeStep('kanji-kkld-prev', near.prev, false, '講談社の前の字', 'Previous in Kodansha order:'));
    }
    if (near?.next) {
      steps.append(makeStep('kanji-kkld-next', near.next, true, '講談社の次の字', 'Next in Kodansha order:'));
    }
    if (steps.childElementCount) kkldWrap.append(steps);
    body.append(kkldWrap);
  }

  // Edition-scoped DictionaryIndexEntry table from kanji-parts.mjs
  const rows = dictEntries.filter(
    (entry) => !(kkldStated.has(entry?.edition) && kkldStated.get(entry.edition) === String(entry.locator)),
  );
  if (rows.length) {
    const list = ksEl(doc, 'dl', 'kj-books-dl');
    // index numbers and book names, not prose to study: outside the tap-to-look-up layer
    list.dataset.japaneseLookup = 'off';
    for (const entry of rows) {
      const dt = ksEl(doc, 'dt', 'kj-book-edition', ksEditionLabel(deps, entry.edition));
      if (entry.cross_listed) {
        dt.append(
          ksEl(doc, 'span', 'kj-books-extra', ksTx(deps, ' 併載', ' cross-listed')),
        );
      }
      const dd = ksEl(doc, 'dd', 'kj-book-locator');
      if (entry.locator) {
        dd.append(ksEl(doc, 'span', 'kj-books-code', String(entry.locator)));
      }
      // a row's own line under its name: the radical this book files the kanji under, where that is not the
      // shelf's, and what else a reader looking it up can use
      const extra = ksEl(doc, 'dd', 'kj-books-extra kj-book-note');
      const radical = ksBookRadical(entry);
      if (radical && radical.key !== headRadical?.key) {
        extra.append(doc.createTextNode(`${ksTx(deps, '部首', 'radical')} `));
        ksAppendBookRadical(doc, deps, extra, radical, { words: false });
      }
      for (const line of ksLearnerBookNotes(deps, entry)) {
        if (headNotes.includes(line)) continue;
        if (extra.childNodes.length) extra.append(doc.createTextNode(' · '));
        extra.append(doc.createTextNode(line));
      }
      if (!entry.locator) dd.textContent = '—';
      // one ruled row a book: its name takes the width its own number leaves
      const row = ksEl(doc, 'div', 'kj-book-row');
      row.append(dt, dd);
      if (extra.childNodes.length) row.append(extra);
      list.append(row);
    }
    body.append(list);
  }

  if (readingNotesEl && readingNotesEl.childElementCount > 0) {
    // which table a reading comes from: source fine print, outside the tap-to-look-up layer
    readingNotesEl.dataset.japaneseLookup = 'off';
    body.append(readingNotesEl);
  }

  if (typeof deps?.hasSkipLookup === 'function' ? deps.hasSkipLookup() : Boolean(deps?.hasSkipLookup)) {
    const shapeDoor =
      typeof deps.entryRow === 'function'
        ? deps.entryRow(
            'kj-row',
            () => deps.go?.({ t: 'skip', id: 'skip:*', from: node?.from }, { invoker: shapeDoor }),
            ksEl(doc, 'span', 'row-main', ksTx(deps, '形と画数で引く', 'Look up by shape and strokes')),
          )
        : ksEl(doc, 'button', 'kj-row', ksTx(deps, '形と画数で引く', 'Look up by shape and strokes'));
    shapeDoor.id = 'kanji-shape-lookup';
    body.append(shapeDoor);
  }

  if (!body.childElementCount) return null;
  fold.append(body);
  return fold;
}

// Opening a common character can warm the stroke-count index before the
// readings arrive. An index number alone isn't an entry (圥, for example).
function needsKanjiLookup(record, deps) {
  if (deps.kanjiDataLoaded || typeof deps.loadMissingKanjiData !== 'function') return false;
  return !record || !!(record.wallUnlocked && !record.m && !record.on?.length && !record.kun?.length);
}

/** Whether another kanji has a page with something on it. A few have a record that knows only their shape. */
function hasKanjiPage(deps, ch) {
  if (typeof deps.kanjiEntryRecord !== 'function') return true;
  const record = deps.kanjiEntryRecord(ch);
  return !!(record && (record.on?.length || record.kun?.length || record.st));
}

/**
 * Render the canonical 4-layer KanjiSheet into `sheet` for `node` (`{ t: 'kanji', id }`).
 * All host state, data tables, and navigation callbacks arrive via `deps` (0 cycles!).
 */
function renderCanonicalKanjiSheet(sheet, node, deps = {}) {
  const doc = deps.document || sheet.ownerDocument || document;
  const ch = node?.id || '';
  const retained = deps.retainedKanjiRecord?.(ch) || null;
  const coreKanji = deps.D?.kanji?.[ch] || null;
  const referenceRecord = deps.kanjiReference?.(ch) || null;
  const skipRecord = deps.getSkipKanji?.(ch) || null;

  const k = buildWallKanjiRecord(ch, {
    retained,
    coreKanji,
    referenceRecord,
    wallData: deps.wallData || deps.D?.wall || null,
    kanjiIndexes: deps.kanjiIndexes || deps.D?.kanjiIndexes || null,
    skipRecord,
  });

  const pendingLookup = needsKanjiLookup(k, deps);
  if (!k || pendingLookup) {
    if (pendingLookup) {
      const pending = ksEl(doc, 'div', 'skip-entry-pending');
      sheet.append(pending);
      let settledState = null; // null | { ok: true } | { ok: false }
      const showRetry = () => {
        if (!pending.isConnected) return;
        const retry = ksEl(doc, 'button', 'skip-retry', ksTx(deps, '漢字の項目を再読込', 'Retry this kanji entry'));
        retry.type = 'button';
        retry.addEventListener('click', load);
        pending.replaceChildren(
          ksEl(doc, 'p', 'skip-error', ksTx(deps, '項目を読み込めませんでした。', 'This entry could not load.')),
          retry,
        );
      };
      const applySettled = () => {
        if (!settledState || !pending.isConnected) return;
        pendingLoadRemountersBySheet.delete(sheet);
        if (!settledState.ok) {
          showRetry();
          return;
        }
        const resolvedNow = buildWallKanjiRecord(ch, {
          retained: deps.retainedKanjiRecord?.(ch) || null,
          coreKanji: deps.D?.kanji?.[ch] || null,
          referenceRecord: deps.kanjiReference?.(ch) || null,
          wallData: deps.wallData || deps.D?.wall || null,
          kanjiIndexes: deps.kanjiIndexes || deps.D?.kanjiIndexes || null,
          skipRecord: deps.getSkipKanji?.(ch) || null,
        });
        const lookupComplete =
          typeof deps.isKanjiLookupReady === 'function' ? Boolean(deps.isKanjiLookupReady()) : true;
        if (needsKanjiLookup(resolvedNow, { ...deps, kanjiDataLoaded: lookupComplete })) {
          showRetry();
          return;
        }
        pending.remove();
        renderCanonicalKanjiSheet(sheet, node, { ...deps, kanjiDataLoaded: lookupComplete });
        deps.refreshSaveButton?.();
      };
      const load = () => {
        settledState = null;
        pendingLoadRemountersBySheet.delete(sheet);
        pending.replaceChildren(
          ksEl(doc, 'p', 'skip-status', ksTx(deps, '漢字の項目を読み込み中…', 'Loading this kanji entry…')),
        );
        Promise.resolve(deps.loadMissingKanjiData(ch))
          .then(() => {
            settledState = { ok: true };
            if (pending.isConnected) applySettled();
            else pendingLoadRemountersBySheet.set(sheet, applySettled);
          })
          .catch(() => {
            settledState = { ok: false };
            if (pending.isConnected) applySettled();
            else pendingLoadRemountersBySheet.set(sheet, applySettled);
          });
      };
      load();
      return;
    }
    sheet.append(
      ksEl(doc, 'div', 'sem-empty', ksTx(deps, 'この字の項目はまだありません。', 'There is no page for this kanji yet.')),
    );
    return;
  }

  // Trigger non-blocking background enrichment if lexical/index datasets haven't arrived yet
  if (typeof deps.ensureEnrichmentData === 'function') {
    deps.ensureEnrichmentData(sheet, node);
  }

  const display = deps.kanjiEntryRecord?.(ch, node?.referenceEntry) || k;
  const referenceView = deps.kanjiReferenceView?.(ch, display) || {
    meanings: display.meanings?.length ? display.meanings : display.m ? [display.m] : [],
    state: 'complete',
  };

  // Obtain or construct parts index & lexical resolver purely from injected data
  const partsIndex =
    deps.partsIndex ||
    createKanjiPartsIndex({
      partsGraph: deps.partsGraph || deps.D?.partsGraph || null,
      radicals214: deps.radicals214 || deps.D?.radicals214 || deps.D?.radInfo || null,
      kanjiIndexes: deps.kanjiIndexes || deps.D?.kanjiIndexes || null,
      kanjiStructure: deps.kanjiStructure || deps.D?.kanjiStructure || null,
      kanjiData: deps.D?.kanji || null,
    });

  let inspection = null;
  try {
    inspection = partsIndex.inspectKanji(ch);
  } catch {
    inspection = null;
  }

  const lexResolver =
    deps.lexicalResolver ||
    (deps.D?.sky && deps.D?.near
      ? createLexicalRelationsResolver({
          sky: deps.D.sky,
          wordsOf: deps.D.skyStars?.wordsOf || null,
          nearData: deps.D.near,
          skySemData: deps.D.skySem || null,
          ijiDokunSky: deps.D.ijiDokunSky || null,
          ijiDokunEntries: deps.D.ijiDokunEntries || null,
          hideWordSet: deps.D.skyStars?.hide ? new Set(deps.D.skyStars.hide) : null,
        })
      : null);

  const kanjiRel = lexResolver?.getKanjiRelationsByChar?.(ch) || null;

  const book = ksEl(doc, 'div', 'kj-book canonical-kanji-sheet');
  book.dataset.canonicalKanjiSheet = ch;

  // =========================================================================
  // LAYER 1 — HERO (`Read / Mean`): Calm, >= 28px primary kanji, ZERO index noise
  // =========================================================================
  const hero = ksEl(doc, 'div', 'kj-hero');
  const glyphEl = ksEl(doc, 'div', 'kj-glyph hero-glyph', k.c);
  glyphEl.lang = 'ja';
  glyphEl.dataset.uiContent = 'learning';
  hero.append(glyphEl);

  const meta = ksEl(doc, 'div', 'kj-hero-meta');
  const meaningText =
    referenceView.meanings?.length
      ? referenceView.meanings.join('; ')
      : k.m || ksTx(deps, '語義は未収録です。', 'Meaning not supplied.');
  meta.append(ksEl(doc, 'div', 'kj-mean hero-mean', meaningText));

  // Calm hero facts line: strokes · Kanken · JLPT · Radical · Mastery status (ZERO book/index numbers!)
  const facts = [];
  const totalStrokes = k.st ?? inspection?.radical?.total_strokes ?? null;
  if (Number.isInteger(totalStrokes) && totalStrokes > 0) {
    if (typeof deps.catalogChip === 'function') {
      facts.push(
        deps.catalogChip(
          `${totalStrokes} 画`,
          `${totalStrokes} ${totalStrokes === 1 ? 'stroke' : 'strokes'}`,
          'strokes',
          totalStrokes,
          node?.from,
        ),
      );
    } else {
      facts.push(
        ksEl(
          doc,
          'span',
          'kanji-fact',
          ksTx(deps, `${totalStrokes} 画`, `${totalStrokes} ${totalStrokes === 1 ? 'stroke' : 'strokes'}`),
        ),
      );
    }
  }
  const kkGrade = deps.D?.kanken?.[k.c]?.kk;
  if (kkGrade) {
    const gradeLabel = deps.kankenGradeLabel?.(kkGrade) || String(kkGrade);
    if (typeof deps.catalogChip === 'function') {
      const kankenChip = deps.catalogChip(`漢検 ${kkGrade}`, `Kanji Kentei ${gradeLabel}`, 'kanken', kkGrade, node?.from);
      kankenChip.textContent = ksTx(
        deps,
        `漢検 ${kkGrade}`,
        gradeLabel.startsWith('grade ') ? `Kanken ${gradeLabel.slice(6)}` : gradeLabel,
      );
      facts.push(kankenChip);
    } else {
      facts.push(ksEl(doc, 'span', 'kanji-fact', ksTx(deps, `漢検 ${kkGrade}`, `Kanken ${gradeLabel}`)));
    }
  }
  const jlptLevel = deps.D?.kmeta?.[k.c]?.jlpt;
  if (jlptLevel) {
    if (typeof deps.catalogChip === 'function') {
      facts.push(deps.catalogChip(`JLPT ${jlptLevel}`, `JLPT ${jlptLevel}`, 'jlpt', jlptLevel, node?.from));
    } else {
      facts.push(ksEl(doc, 'span', 'kanji-fact', `JLPT ${jlptLevel}`));
    }
  }

  const radicalClass = deps.renderKanjiClassifications?.(sheet, ch, node, { fact: true }) || null;
  if (radicalClass?.door) radicalClass.door.classList.add('kj-fact-radical');

  const statusLabel = typeof deps.kanjiMasteryLabel === 'function' ? deps.kanjiMasteryLabel(ch) : '';
  if (statusLabel) {
    const statusPill = ksEl(doc, 'span', 'kj-status-cue', statusLabel);
    statusPill.dataset.kanjiMastery = statusLabel;
    facts.push(statusPill);
  }

  if (facts.length || radicalClass?.door) {
    const line = ksEl(doc, 'p', 'kj-facts entry-facts');
    facts.forEach((fact, idx) => {
      if (idx > 0) line.append(ksEl(doc, 'span', 'kj-dot', '·'));
      line.append(fact);
    });
    if (radicalClass?.door) {
      line.append(radicalClass.door);
    }
    const inside = deps.lensDoor?.(k.c);
    if (inside) line.append(inside);
    meta.append(line);
  }

  // Readings (on / kun) inside Hero
  const kv = ksEl(doc, 'dl', 'kv kj-readings');
  const partial = !retained && !coreKanji && !referenceRecord && !skipRecord;
  const waiting = partial && deps.kanjiReadingsState?.();
  const readingsState = waiting === 'pending' || waiting === 'failed'
    ? waiting
    : partial && !display.on?.length && !display.kun?.length
      ? 'unavailable'
      : display.readingsState || (retained ? 'saved' : 'complete');
  kv.dataset.kanjiReadings = readingsState;
  if (retained && typeof deps.kanjiReadingsState === 'function') {
    kv.dataset.currentJoyoKunState = deps.kanjiReadingsState();
  }
  const officialOnly = new Set(display.officialReadings || []);
  const buildReadingLine = (list) => {
    const span = ksEl(doc, 'span', 'on');
    if (!list?.length) {
      span.textContent = '—';
      return span;
    }
    list.forEach((reading, idx) => {
      // KANJIDIC writes かたむ.く: the dot marks where the kanji ends. The page sets what follows it (the okurigana) in
      // a quieter ink and keeps the dot in the text only, for what reads the line
      const [stem, ...okuri] = String(reading).split('.');
      const item = ksEl(doc, 'span', 'reading-item', stem);
      if (okuri.length) {
        item.append(ksEl(doc, 'span', 'reading-okuri-dot', '.'), ksEl(doc, 'span', 'reading-okuri', okuri.join('.')));
      }
      if (officialOnly.has(reading)) item.append(ksEl(doc, 'sup', 'reading-official-mark', '*'));
      // the ・ between two readings is in the text; on the page a space does its work, so none hangs at a line's end
      if (idx < list.length - 1) item.append(ksEl(doc, 'span', 'reading-sep', '・'));
      span.append(item);
    });
    return span;
  };

  const dtOn = typeof deps.withEn === 'function' ? deps.withEn(ksEl(doc, 'dt', '', '音'), 'on') : ksEl(doc, 'dt', '', ksTx(deps, '音', 'on'));
  const ddOn = ksEl(doc, 'dd', 'kj-reading-on');
  ddOn.append(buildReadingLine(display.on));
  const dtKun = typeof deps.withEn === 'function' ? deps.withEn(ksEl(doc, 'dt', '', '訓'), 'kun') : ksEl(doc, 'dt', '', ksTx(deps, '訓', 'kun'));
  const ddKun = ksEl(doc, 'dd');
  ddKun.append(buildReadingLine(display.kun));
  if (!display.on?.length && !display.kun?.length && (display.dictionaryOnly || partial)) {
    const label = ksEl(doc, 'dt', '', ksTx(deps, '読み', 'Readings'));
    const message = display.dictionaryOnly
      ? ksTx(deps, 'この版には音訓の記載がありません。', 'This edition lists no on or kun reading.')
      : readingsState === 'pending'
        ? ksTx(deps, '読み込み中…', 'Loading…')
        : ksTx(deps, '今は読みを確認できません。', 'Readings are unavailable.');
    kv.append(label, ksEl(doc, 'dd', 'fine', message));
  } else kv.append(dtOn, ddOn, dtKun, ddKun);
  hero.append(kv, meta);
  book.append(hero);

  if ((!partial && readingsState === 'pending') || readingsState === 'failed') {
    const line = ksEl(
      doc,
      'p',
      'fine reading-source-note',
      partial
        ? ksTx(deps, '辞書を読み込めませんでした。', 'The dictionary could not load.')
        : readingsState === 'failed'
          ? ksTx(deps, 'すべての読みを読み込めなかった。いま見えているのはレッスン用に選んだ読みだけ。', 'Every reading could not be loaded — these are only the readings chosen for lessons.')
          : ksTx(deps, 'いま見えているのはレッスン用に選んだ読み。すべての読みを読み込み中…', 'These are the readings chosen for lessons — loading every reading…'),
    );
    line.id = 'kanji-readings-status';
    line.setAttribute('role', 'status');
    book.append(line);
    if (readingsState === 'failed' && typeof deps.loadReferenceExtra === 'function') {
      const retry =
        typeof deps.biLabel === 'function'
          ? deps.biLabel('button', 'chip', '再試行', 'Try again')
          : ksEl(doc, 'button', 'chip', ksTx(deps, '再試行', 'Try again'));
      retry.type = 'button';
      retry.id = 'kanji-readings-retry';
      retry.addEventListener('click', () => {
        void deps.loadReferenceExtra();
        deps.render?.();
      });
      book.append(retry);
    }
  }

  // Helper to create section containers
  const makeSection = (cls, ja, en) => {
    const sec = ksEl(doc, 'section', `kj-sec ${cls}`);
    sec.append(ksEl(doc, 'h2', 'eyebrow kj-label', ksTx(deps, ja, en)));
    return sec;
  };

  // =========================================================================
  // LAYER 2 — WRITE: Unified stroke-player.mjs (Tier 0 SVG + approved Tier 1 LBM)
  // =========================================================================
  const writeSec = makeSection('kj-write', '書く', 'Write');
  const strokesAtlas = deps.strokesAtlas || deps.D?.strokes || null;
  const strokePaths =
    typeof deps.strokePathsFor === 'function'
      ? deps.strokePathsFor(k.c)
      : strokesAtlas && ksOwns(strokesAtlas, k.c)
        ? strokesAtlas[k.c]
        : [];
  const hasStrokes =
    (Array.isArray(strokePaths) && strokePaths.length > 0) ||
    (strokesAtlas ? hasKanjiVgStrokes(k.c, strokesAtlas) : false);

  const playerWrap = ksEl(doc, 'div', 'kj-write-stage');
  playerWrap.dataset.kanjiWrite = hasStrokes ? 'stroked' : 'unstroked';

  if (hasStrokes) {
    const playerMount = ksEl(doc, 'div', 'kj-stroke-player-mount');
    playerWrap.append(playerMount);
    const mountOpts = {
      char: k.c,
      atlas: strokesAtlas || { [k.c]: strokePaths },
      approvedSet: deps.animcjkApproved || undefined,
      baseUrl: deps.baseUrl || undefined,
      speed: 'normal',
      tier: 'auto',
      inkSpec: typeof deps.strokeInkSpec === 'function' ? deps.strokeInkSpec : undefined,
      showNumbers: false,
    };
    const mountFreshPlayer = () => {
      playerMount.replaceChildren();
      const lookInk = typeof deps.strokeInkSpec === 'function' ? deps.strokeInkSpec(null, []).still : '';
      if (lookInk) playerMount.style.setProperty('--kp-ink', lookInk);
      const handle = mountStrokePlayer(playerMount, mountOpts);
      registerKanjiStrokeHandle(sheet, handle);
      return handle;
    };
    activeStrokeRemountersBySheet.set(sheet, mountFreshPlayer);
    // Defer mounting on detached prebuilt sheets so discarded prebuilds NEVER leak
    // matchMedia reduced-motion listeners; mountPageEffects calls remountKanjiSheetResources
    // immediately upon attachment.
    if (sheet.isConnected || !deps.deferStrokePlayerUntilConnected) {
      mountFreshPlayer();
    }
    if (typeof deps.openStrokePage === 'function') {
      const fullDoor = ksEl(doc, 'button', 'kj-stroke-practice-btn');
      fullDoor.type = 'button';
      fullDoor.id = 'strokes-door';
      fullDoor.dataset.action = 'entry.open';
      fullDoor.dataset.strokes = String(Array.isArray(strokePaths) ? strokePaths.length : totalStrokes || 0);
      fullDoor.setAttribute(
        'aria-label',
        ksTx(
          deps,
          `${k.c} の筆順をひらく — ${totalStrokes || strokePaths.length} 画`,
          `open the stroke order for ${k.c} — ${totalStrokes || strokePaths.length} ${(totalStrokes || strokePaths.length) === 1 ? 'stroke' : 'strokes'}`,
        ),
      );
      fullDoor.append(
        ksEl(doc, 'span', 'kj-stroke-text', ksTx(deps, '筆順を見る', 'See the stroke order')),
        ksEl(
          doc,
          'span',
          'kj-count',
          Number.isInteger(totalStrokes)
            ? ksTx(deps, `${totalStrokes} 画`, `${totalStrokes} ${totalStrokes === 1 ? 'stroke' : 'strokes'}`)
            : '',
        ),
      );
      fullDoor.addEventListener('click', (event) => {
        deps.interaction?.(
          { kind: 'entry.open', target: { kind: 'kanji', id: k.c } },
          event.detail === 0 ? 'keyboard' : 'pointer',
          'strokes-door',
        );
        deps.openStrokePage(k.c, { invoker: fullDoor });
      });
      playerWrap.append(fullDoor);
    }
  } else {
    destroyKanjiSheetResources(sheet);
    // Unstroked Wall kanji (3,341 chars): exact calm KanjiVG missing message, ZERO broken controls!
    const emptyBox = ksEl(doc, 'div', 'kj-stroke-missing');
    emptyBox.dataset.kanjiStrokeMissing = 'true';
    const msg = ksEl(doc, 'p', 'kj-stroke-missing-msg', MISSING_KANJIVG_MESSAGE);
    msg.lang = 'ja';
    emptyBox.append(msg);
    playerWrap.append(emptyBox);
    if (typeof deps.bi === 'function' && deps.bi()) {
      playerWrap.append(ksEl(doc, 'p', 'kj-stroke-missing-en', 'No stroke-order drawing for this kanji yet.'));
    }
  }
  writeSec.append(playerWrap);
  // the brush's character is the page's one large character: its stage stands over the printed one, in the same place
  // and at the same size (the sky lands a kanji on .hero-glyph; a character with no strokes keeps the printed one)
  if (hasStrokes) {
    hero.classList.add('has-brush');
    glyphEl.after(writeSec);
  }

  // =========================================================================
  // LAYER 3 — BUILT / NEAR + VISUALLY SEPARATE OFFICIAL 文化庁 FOLD
  // =========================================================================
  const builtSec = makeSection('kj-built', '字の組み立て', 'Parts');
  const radInfo = inspection?.radical || (() => {
    try {
      return disambiguateRadical(k.c, {
        radicals214: deps.radicals214 || deps.D?.radicals214 || deps.D?.radInfo || null,
        kanjiIndexes: deps.kanjiIndexes || deps.D?.kanjiIndexes || null,
        kanjiData: deps.D?.kanji || null,
      });
    } catch {
      return null;
    }
  })();
  const radForm = radicalClass?.variant || radInfo?.radical_form_used || radInfo?.radical_glyph || radicalClass?.whole || '';
  const radWhole = radInfo?.radical_glyph || radicalClass?.whole || radForm;

  // Directed variant badges (explicit edges only — zero silent folding!)
  const variants = inspection?.variant_relations || (() => {
    try {
      return getVariantRelations(k.c);
    } catch {
      return [];
    }
  })();
  if (Array.isArray(variants) && variants.length > 0) {
    const varRow = ksEl(doc, 'div', 'kj-variant-row');
    varRow.dataset.kanjiVariants = 'true';
    for (const v of variants) {
      const target = v.to;
      if (!target || target === k.c) continue;
      // a form without a page of its own is named here and is nothing to press
      const opens = hasKanjiPage(deps, target);
      const badge = ksEl(doc, opens ? 'button' : 'span', opens ? 'kj-variant-badge' : 'kj-variant-name');
      const g = ksEl(doc, 'span', 'kj-tile-glyph', target);
      g.lang = 'ja';
      // the relation names are DIRECTED_VARIANT_RELATIONS' own
      const relation = String(v.relation || '');
      const relLabel = /kyujitai-to-shinjitai$/u.test(relation)
        ? ksTx(deps, '新字体', 'modern form (shinjitai)')
        : /shinjitai-to-(?:cjk-compat-)?kyujitai$/u.test(relation)
          ? ksTx(deps, '旧字体', 'old form (kyūjitai)')
          : relation === 'kangxi-full-to-radical-positional'
            ? ksTx(deps, '部首としての形', 'its form as a radical')
            : relation === 'radical-positional-to-kangxi-full'
              ? ksTx(deps, 'もとの字', 'the full character')
              : ksTx(deps, '別の字形', 'another printed form');
      const delta = Math.abs(Number(v.strokeDelta) || 0);
      const strokesApart = delta
        ? v.strokeDelta > 0
          ? ksTx(deps, `${delta}画多い`, `${delta} more ${delta === 1 ? 'stroke' : 'strokes'}`)
          : ksTx(deps, `${delta}画少ない`, `${delta} fewer ${delta === 1 ? 'stroke' : 'strokes'}`)
        : '';
      badge.append(g, ' ', ksEl(doc, 'span', 'kj-variant-label', [relLabel, strokesApart].filter(Boolean).join(' · ')));
      if (opens) {
        badge.type = 'button';
        badge.dataset.variantTarget = target;
        badge.addEventListener('click', () => deps.go?.({ t: 'kanji', id: target, from: node?.from }, { invoker: badge }));
      }
      varRow.append(badge);
    }
    if (varRow.childElementCount) builtSec.append(varRow);
  }

  // ONE component breakdown: the character's own first level (傾 is 亻 and 頃; 頃's parts are named on its row and
  // stand on its own page), else every part on record. The radical is one of these rows, not a second list.
  const uniqueParts = [];
  const seenParts = new Set([k.c]);
  const addPartCandidate = (rawLit) => {
    const clean = ksSanitizeComponentLiteral(rawLit, k.c);
    if (!clean || seenParts.has(clean)) return;
    seenParts.add(clean);
    uniqueParts.push(clean);
  };
  const firstLevel = (c) => (typeof deps.mainParts === 'function' && deps.mainParts(c)) || [];
  for (const c of firstLevel(k.c)) addPartCandidate(c);
  if (uniqueParts.length < 2) {
    for (const c of inspection?.components?.components || []) addPartCandidate(c?.literal);
    for (const c of inspection?.components?.kanji_parts || []) addPartCandidate(c);
  }
  // the radical's table and the parts' table can write one shape under two codes (⻌ and 辶): it is one part, listed once
  const asWritten = (c) => KS_RADICAL_AS_WRITTEN[c] || c;
  const isRadical = (part) => part === radForm || part === radWhole || part === asWritten(radForm) || part === asWritten(radWhole);
  if (radForm && !isRadical(k.c) && !uniqueParts.some(isRadical)) uniqueParts.unshift(asWritten(radForm));

  if (uniqueParts.length) {
    const partsWrap = ksEl(doc, 'div', 'kj-parts-wrap');
    partsWrap.dataset.kanjiComponentsSingle = 'true';
    partsWrap.dataset.kanjiListedComponents = '1';
    const partsRow = ksEl(doc, 'div', 'kj-parts-row');
    const inEnglish = typeof deps.bi === 'function' && deps.bi();
    let radicalNamed = false;
    // The heading and the part share a contextual name, even when the same glyph has several names.
    const headRadical = deps.D?.radInfo?.[radicalClass?.door?.dataset.classicalRadical];
    const headRadicalName = radicalClass?.name || (headRadical?.c === radWhole ? headRadical.base || headRadical.name || '' : '');
    for (const partGlyph of uniqueParts) {
      const radical = !radicalNamed && isRadical(partGlyph);
      radicalNamed ||= radical;
      const radEntry = deps.D?.radicals?.[partGlyph];
      const kanjiEntry = deps.D?.kanji?.[partGlyph];
      const name =
        (radical && headRadicalName) || radEntry?.name || (radical ? radInfo?.radical_name_ja || deps.D?.radicals?.[radWhole]?.name : '') || '';
      const gloss =
        deps.partGloss?.(null, partGlyph) ||
        (radical ? radInfo?.radical_meaning_en || deps.partGloss?.(null, radWhole) : '') ||
        kanjiEntry?.m?.split(/[;,]/u)[0]?.trim() ||
        '';
      const title = (inEnglish ? gloss || name : name) || '';
      const detail = [];
      if (radical) {
        detail.push(ksTx(deps, '部首', name && name !== title ? `Radical ${name}` : 'Radical'));
        if (partGlyph !== radWhole) detail.push(ksTx(deps, `「${radWhole}」の変形`, `a form of ${radWhole}`));
      } else {
        const inner = firstLevel(partGlyph).filter((c) => c !== partGlyph);
        if (inner.length > 1) detail.push(inner.join(' ＋ '));
      }
      const tile = ksEl(doc, 'button', 'entry-row kj-part-tile');
      tile.type = 'button';
      tile.dataset.component = partGlyph;
      if (radical) tile.dataset.radical = partGlyph;
      const gSpan = ksEl(doc, 'span', 'kj-tile-glyph', partGlyph);
      gSpan.lang = 'ja';
      tile.append(gSpan);
      const said = ksEl(doc, 'span', 'kj-tile-meta');
      if (title) said.append(ksMarkJapanese(ksEl(doc, 'span', 'kj-tile-title', title)));
      if (detail.length) said.append(ksTileSub(doc, detail.join(' · ')));
      if (said.childElementCount) tile.append(said);
      const targetType = radEntry || radical ? 'radical' : 'kanji';
      // A bare part glyph can be ambiguous (阝). Keep the heading's numbered classification and form.
      if (radical && radicalClass?.open) {
        if (headRadical?.c === radWhole) tile.dataset.classicalRadical = String(headRadical.n);
        tile.addEventListener('click', () => radicalClass.open(tile));
      } else {
        tile.addEventListener('click', () => deps.go?.({ t: targetType, id: partGlyph, from: node?.from }, { invoker: tile }));
      }
      partsRow.append(tile);
    }
    partsWrap.append(partsRow);
    builtSec.append(partsWrap);
  } else {
    builtSec.append(
      ksEl(
        doc,
        'p',
        'fine',
        radWhole === k.c || radForm === k.c
          ? ksTx(deps, 'この字は、それ自体が部首です。', 'This character is itself a radical.')
          : ksTx(deps, 'この字は単独の基本字形です。', 'This character stands as a single base form.'),
      ),
    );
  }

  // Interactive component-occurrence stroke-group inspector & curated phonetic/semantic family card
  // (e.g., 戠 → 職 family edge). When curated family displays both phonetic & semantic roles,
  // renderKanjiFamily hides `[data-kanji-listed-components]` so component lists never duplicate.
  if (typeof deps.renderKanjiStructure === 'function') {
    deps.renderKanjiStructure(sheet, node);
    const structureEl = sheet.querySelector(':scope > [data-kanji-structure]');
    if (structureEl) {
      // it draws the character again, stroke group by stroke group: opened when asked for
      const inside = ksEl(doc, 'details', 'kj-inside');
      inside.append(ksEl(doc, 'summary', '', ksTx(deps, '字の中を見る', 'Look inside, part by part')), structureEl);
      builtSec.append(inside);
    }
  }
  if (typeof deps.renderKanjiFamily === 'function') {
    deps.renderKanjiFamily(sheet, node);
    const familyEl = sheet.querySelector(':scope > [data-kanji-family-surface]');
    if (familyEl) builtSec.append(familyEl);
  }

  // NEAR section (V14 same-kun, look-alikes differsInTheRadicalOnly, sound family sameSoundPart)
  const nearSec = makeSection('kj-near', '近い字', 'Near');
  const nearGroups = [];

  if (kanjiRel?.sameReading?.length) {
    nearGroups.push({
      key: 'same-kun',
      label: ksTx(
        deps,
        kanjiRel.sameKunReading ? `同じ訓読み（${kanjiRel.sameKunReading}）` : '同じ訓読み',
        kanjiRel.sameKunReading ? `Same kun reading (${kanjiRel.sameKunReading})` : 'Same kun reading',
      ),
      taught: kanjiRel.sameKunReading,
      items: kanjiRel.sameReading,
    });
  }

  const lookalikeItems =
    kanjiRel?.confused?.length
      ? kanjiRel.confused
      : (deps.confusablesFor?.(k.c) || []).map((c) => ({
          kind: 'k',
          text: c,
          reading: deps.D?.kanji?.[c]?.on?.[0] || '',
          reason: '',
          gloss: deps.D?.kanji?.[c]?.m?.split(/[;,]/u)[0]?.trim() || '',
          note: deps.D?.kanji?.[c]?.m?.split(/[;,]/u)[0]?.trim() || '',
        }));
  if (lookalikeItems.length) {
    nearGroups.push({
      key: 'lookalike',
      label: ksTx(
        deps,
        kanjiRel?.sharedLookalikePart ? `形が似ている字（共通「${kanjiRel.sharedLookalikePart}」）` : '形が似ている字',
        kanjiRel?.sharedLookalikePart ? `Look-alikes · shared ${kanjiRel.sharedLookalikePart}` : 'Look-alikes',
      ),
      taught: kanjiRel?.sharedLookalikePart,
      items: lookalikeItems,
      confusable: true,
    });
  }

  // a kanji that looks alike and sounds alike is one tile, which says both
  const alike = new Set(lookalikeItems.map((item) => item.text));
  const soundOnly = (kanjiRel?.similarSound || []).filter((item) => !alike.has(item.text));
  const soundToo = new Set((kanjiRel?.similarSound || []).map((item) => item.text).filter((c) => alike.has(c)));
  if (soundOnly.length) {
    const sp = kanjiRel.soundPartMeta;
    nearGroups.push({
      key: 'sound-family',
      label: ksTx(
        deps,
        sp?.part ? `音の仲間（${sp.part} · ${sp.reading}）` : '音の仲間',
        sp?.part ? `Sound family · ${sp.part} ${sp.reading}` : 'Sound family',
      ),
      taught: sp?.part ? [sp.part, sp.reading].filter(Boolean).join('|') : '',
      items: soundOnly,
    });
  }

  for (const group of nearGroups) {
    const sub = ksEl(doc, 'div', 'kj-near-group');
    sub.dataset.nearGroup = group.key;
    const subhead = ksAppendWithKanji(doc, ksEl(doc, 'h3', 'kj-near-subhead'), group.label);
    // a label over its tiles (the tiles are the doors), outside the tap-to-look-up layer
    subhead.dataset.japaneseLookup = 'off';
    if (group.taught) subhead.dataset.uiContentValue = group.taught;
    sub.append(subhead);
    const grid = ksEl(doc, 'div', 'kj-near-grid');
    for (const item of group.items) {
      const tile = ksEl(doc, 'button', 'kj-near-tile');
      tile.type = 'button';
      tile.dataset.nearKanji = item.text;
      tile.dataset.uiContentValue = [item.text, item.reading, item.radical].filter(Boolean).join('|');
      if (group.confusable) tile.dataset.confusable = item.text;
      const g = ksEl(doc, 'span', 'kj-tile-glyph', item.text);
      g.lang = 'ja';
      const info = ksEl(doc, 'span', 'kj-tile-meta');
      const topLine = [item.reading, item.gloss].filter(Boolean).join(' · ');
      if (topLine) info.append(ksEl(doc, 'span', 'kj-tile-title', topLine));
      // the heading has named the part they share; the tile says where this one differs
      const differs = [];
      if (item.radical) differs.push(ksTx(deps, `部首「${item.radical}」`, `radical ${item.radical}`));
      if (group.confusable && soundToo.has(item.text)) differs.push(ksTx(deps, '音も同じ', 'same sound'));
      if (differs.length) info.append(ksTileSub(doc, differs.join(' · ')));
      tile.append(g, info);
      tile.addEventListener('click', () => deps.go?.({ t: 'kanji', id: item.text, from: node?.from }, { invoker: tile }));
      grid.append(tile);
    }
    sub.append(grid);
    nearSec.append(sub);
  }

  // Visually separate Official 文化庁 fold
  const officialIjiRecords = ksCollectKanjiIjiEntries(k.c, kanjiRel, deps);
  const officialFold = renderKanjiOfficialIjiFold(doc, officialIjiRecords, deps);

  // =========================================================================
  // LAYER 4 — USE + COLLAPSED BOOKS & DICTIONARIES + ONE COLLAPSED SOURCES
  // =========================================================================
  const wordsSec = makeSection('kj-words', 'この字を含む語', 'Use');
  const coreWords = deps.D?.kanjiWords?.[k.c] || [];
  const listedSet = new Set(coreWords);
  const alternates = (deps.D?.kanjiAltWords?.get?.(k.c) || []).filter(([id]) => !listedSet.has(id));
  const refWords =
    !coreWords.length && !alternates.length ? deps.kanjiReferenceRows?.()?.words?.get(k.c) || [] : [];
  // M10 · within each group, the words nearest the learner's level first (the host's stable sort; nothing removed)
  const nearFirst = (list) =>
    typeof deps.nearLevelFirst === 'function' ? deps.nearLevelFirst(list, (item) => item.id) : list;
  const items = [
    ...nearFirst(coreWords.map((id) => ({ id }))),
    ...nearFirst(alternates.map(([id, form]) => ({ id, form }))),
    ...nearFirst(refWords.map(([seq, form, reading, gloss, tags]) => ({
      id: form,
      form,
      seq: String(seq),
      reading,
      gloss,
      tags,
    }))),
  ];

  // Fallback to sky.json words containing this kanji if still empty
  if (!items.length && Array.isArray(deps.D?.sky?.words)) {
    for (const row of deps.D.sky.words) {
      const wText = row?.[0];
      if (wText && Array.from(wText).includes(k.c)) {
        items.push({ id: wText, reading: row[1] || '', gloss: row[2] || '' });
        if (items.length >= 10) break;
      }
    }
  }

  wordsSec.querySelector('.kj-label').textContent = items.length
    ? refWords.length
      ? ksTx(deps, `この字を含む語 — ${items.length} 語`, 'words that contain it')
      : ksTx(deps, `よく使う語 — ${items.length} 語`, 'common compounds')
    : ksTx(deps, 'この字を含む語', 'words that contain it');

  if (items.length) {
    const rows = ksEl(doc, 'div', 'entry-rows');
    const makeRow = (item) => {
      const g = item.seq
        ? { r: item.reading, m: [item.gloss] }
        : deps.lookup?.(item.id) || (item.reading || item.gloss ? { r: item.reading, m: [item.gloss] } : null);
      const main = ksEl(doc, 'span', 'row-stack');
      const top = ksEl(doc, 'span', 'row-word');
      top.lang = 'ja';
      const label = deps.kanjiWordLabel?.(item, g);
      top.append(doc.createTextNode(label?.word || item.form || item.id));
      const reading = label?.reading ?? g?.r;
      if (reading) top.append(ksEl(doc, 'span', 'row-reading', reading));
      main.append(top);
      const gloss = [label?.meaning ?? g?.m?.[0], deps.writtenFormNote?.(item.tags)].filter(Boolean).join(' — ');
      if (gloss) main.append(ksEl(doc, 'span', 'row-gloss', gloss));
      const openNode = item.seq
        ? { t: 'word', id: item.form, seq: item.seq, reading: item.reading, from: node?.from }
        : { t: 'word', id: item.id, from: node?.from };
      const row =
        typeof deps.entryRow === 'function'
          ? deps.entryRow('entry-row compound', (invoker) => deps.go?.(openNode, { invoker }), main)
          : (() => {
              const btn = ksEl(doc, 'button', 'entry-row compound');
              btn.type = 'button';
              btn.append(main);
              btn.addEventListener('click', () => deps.go?.(openNode, { invoker: btn }));
              return btn;
            })();
      if (item.form) row.dataset.wordSpelling = item.form;
      if (item.seq) row.dataset.jmdictSeq = item.seq;
      return typeof deps.dimSelf === 'function' ? deps.dimSelf(row, k.c) : row;
    };
    const FIRST = 6;
    for (const item of node?.compoundsExpanded ? items : items.slice(0, FIRST)) rows.append(makeRow(item));
    wordsSec.append(rows);
    if (items.length > FIRST && !node?.compoundsExpanded) {
      const more =
        typeof deps.showAllRow === 'function'
          ? deps.showAllRow(
              items.length,
              FIRST,
              null,
              () => {
                if (node) node.compoundsExpanded = true;
                for (const item of items.slice(FIRST)) rows.append(makeRow(item));
              },
              'compounds',
            )
          : (() => {
              const btn = ksEl(doc, 'button', 'more-row kj-more', ksTx(deps, `すべて見る · ${items.length} 語`, `All ${items.length} words`));
              btn.type = 'button';
              btn.addEventListener('click', () => {
                if (node) node.compoundsExpanded = true;
                for (const item of items.slice(FIRST)) rows.append(makeRow(item));
                btn.remove();
              });
              return btn;
            })();
      more.textContent = ksTx(deps, `すべて見る · ${items.length} 語`, `All ${items.length} words`);
      more.classList.add('kj-more');
      wordsSec.append(more);
    }
  } else {
    const none = deps.kanjiReferenceRows?.()?.wordless?.has?.(k.c);
    const empty = ksEl(
      doc,
      'div',
      'sem-empty',
      none
        ? ksTx(deps, 'この漢字を使う言葉は辞書にありません。', 'No word with this kanji in the dictionary.')
        : ksTx(deps, 'この字を含む語はまだ収録されていません。部品から辿れます。', 'No listed word contains this kanji yet — continue through its parts.'),
    );
    if (none) empty.dataset.wordless = 'checked';
    wordsSec.append(empty);
  }

  // Idioms & set phrases
  const idiomSec = ksEl(doc, 'section', 'kj-sec kj-idioms');
  // M10 · nearest the learner's level first, as the words above (nothing removed)
  const sayings = deps.D?.idiomsByKanji?.[k.c] || [];
  const idioms = typeof deps.nearLevelFirst === 'function' ? deps.nearLevelFirst(sayings, (w) => w) : sayings;
  if (idioms.length && typeof deps.chipsFor === 'function') {
    idiomSec.append(
      ksEl(
        doc,
        'h2',
        'eyebrow kj-label',
        ksTx(
          deps,
          `熟語・慣用句 — ${idioms.length}`,
          idioms.length === 1 ? '1 idiom or set phrase' : `${idioms.length} idioms and set phrases`,
        ),
      ),
    );
    const FIRST_IDIOMS = 24;
    const chipOf = (w) => ({ label: w, sub: deps.D?.idioms?.[w]?.r || '' });
    const openIdiom = (item, invoker) => deps.go?.({ t: 'idiom', id: item.label, from: node?.from }, { invoker });
    const wrapDim = (elNode) => (typeof deps.dimSelf === 'function' ? deps.dimSelf(elNode, k.c) : elNode);
    const chips = wrapDim(
      deps.chipsFor((node?.idiomsExpanded ? idioms : idioms.slice(0, FIRST_IDIOMS)).map(chipOf), openIdiom, null, 'idiom'),
    );
    idiomSec.append(chips);
    if (idioms.length > FIRST_IDIOMS && !node?.idiomsExpanded && typeof deps.showAllRow === 'function') {
      idiomSec.append(
        deps.showAllRow(
          idioms.length,
          FIRST_IDIOMS,
          'kanji-idioms-more',
          () => {
            if (node) node.idiomsExpanded = true;
            chips.append(...wrapDim(deps.chipsFor(idioms.slice(FIRST_IDIOMS).map(chipOf), openIdiom, null, 'idiom')).children);
          },
          'idioms',
        ),
      );
    }
  }

  // Practice doors (source sentence, Rajōmon, Kanji Course, study fold)
  const practiceSec = makeSection('kj-practice', '練習', 'Practice');
  const doors = ksEl(doc, 'div', 'kanji-doors kj-doors');
  deps.renderSourceKanjiDoor?.(doors, node);
  const world = deps.kanjiWorldEligible?.(ch);
  if (world && typeof deps.entryRow === 'function') {
    const worldMain = ksEl(doc, 'span', 'row-stack');
    worldMain.append(ksEl(doc, 'span', 'row-title', ksTx(deps, '羅城門へ', 'Visit Rajōmon')));
    worldMain.append(
      ksAppendWithKanji(
        doc,
        ksEl(doc, 'span', 'row-gloss'),
        world === ch
          ? ksTx(deps, '羅城門で漢字の練習', 'Kanji practice at the gate')
          : ksTx(deps, `「${ch}」の中の「${world}」の場面`, `The scene of ${world}, the part inside ${ch}`),
      ),
    );
    const worldDoor = deps.entryRow(
      world === ch ? 'kj-row kj-row-world kanji-world-door' : 'kj-row kj-row-world kanji-world-door kanji-world-door-held',
      () => deps.openKanjiWorldEncounter?.(worldDoor, node),
      worldMain,
    );
    worldDoor.id = 'kanji-world-door';
    doors.append(worldDoor);
  }
  if (deps.seeOnWall) {
    const wallDoor = ksEl(doc, 'button', 'chip', ksTx(deps, '漢字一覧表で見る', 'See on the Wall'));
    wallDoor.type = 'button';
    wallDoor.id = 'kanji-wall-door';
    wallDoor.addEventListener('click', () => deps.seeOnWall());
    doors.append(wallDoor);
  }
  deps.renderKanjiCourseDoor?.(doors, node);
  if (doors.childElementCount) practiceSec.append(doors);
  deps.renderStudyFold?.(practiceSec, node, null);

  // Reading notes (inside collapsed Books & Dictionaries fold)
  const readingNotes = ksEl(doc, 'div', 'kj-reading-notes');
  const currentKun = deps.currentJoyoKunNote?.(ch);
  if (currentKun) readingNotes.append(currentKun);
  const tableStatus = deps.joyoOnNote?.(ch, display.on);
  if (tableStatus) readingNotes.append(tableStatus);
  if (officialOnly.size) {
    const official = ksEl(
      doc,
      'p',
      'fine reading-source-note',
      ksTx(deps, '* 常用漢字表（2010年）にある読み', '* a reading from the official Jōyō kanji table (2010)'),
    );
    official.id = 'kanji-reading-official';
    readingNotes.append(official);
  }

  // Collapsed `Books & Dictionaries` fold
  const kkld = deps.kkldOf?.(k.c) || null;
  const booksFold = renderKanjiBooksFold(
    doc,
    k.c,
    node,
    {
      dictEntries: inspection?.dictionary_index_entries || [],
      kkld,
      readingNotesEl: readingNotes,
    },
    deps,
  );

  // Assemble the layers in their one order (the brush is in the hero already)
  if (!hasStrokes) book.append(writeSec);
  book.append(builtSec, wordsSec);
  if (idiomSec.childElementCount) book.append(idiomSec);
  if (nearGroups.length) book.append(nearSec);
  if (officialFold) book.append(officialFold);
  if (practiceSec.childElementCount > 1) book.append(practiceSec);
  if (booksFold) book.append(booksFold);

  sheet.append(book);

  // =========================================================================
  // ONE Collapsed `Sources` Disclosure at the Foot (DESIGN-LAW.md:33)
  // =========================================================================
  const sourceNotes = [];
  if (referenceView.state === 'complete' && referenceView.referenceSource?.dictionaryDate) {
    const srcEl = ksEl(
      doc,
      'p',
      'fine',
      ksTx(
        deps,
        `辞書語義・索引 — KANJIDIC2 ${referenceView.referenceSource.dictionaryDate} (CC BY-SA 4.0)`,
        `Dictionary meanings & indexes — KANJIDIC2 ${referenceView.referenceSource.dictionaryDate} (CC BY-SA 4.0)`,
      ),
    );
    srcEl.dataset.kanjiMeaningsSource = referenceView.referenceSource.release || '';
    if (display.dictionaryOnly) {
      srcEl.append(doc.createTextNode(' · '), ksExternalLink(doc, 'https://www.edrdg.org/edrdg/licence.html', 'KANJIDIC2 © EDRDG'),
        doc.createTextNode(' · scriptin/jmdict-simplified · '), ksExternalLink(doc, 'https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0'));
    }
    sourceNotes.push(srcEl);
  } else if (k.sourceVersion?.dictionaryDate) {
    sourceNotes.push(
      ksEl(
        doc,
        'p',
        'fine',
        ksTx(
          deps,
          `漢字索引・読み — KANJIDIC2 ${k.sourceVersion.dictionaryDate} (CC BY-SA 4.0)`,
          `Kanji indexes & readings — KANJIDIC2 ${k.sourceVersion.dictionaryDate} (CC BY-SA 4.0)`,
        ),
      ),
    );
  }
  sourceNotes.push(
    ksEl(
      doc,
      'p',
      'fine',
      hasStrokes
        ? ksTx(deps, '筆順 — KanjiVG (CC BY-SA 3.0)', 'Stroke order — KanjiVG (CC BY-SA 3.0)')
        : ksTx(deps, '筆順 — KanjiVG 未収録 (CC BY-SA 3.0)', 'Stroke order — not in KanjiVG (CC BY-SA 3.0)'),
    ),
  );
  if (radicalClass?.notes?.length) sourceNotes.push(...radicalClass.notes);
  if (retained?.sourceVersion?.dictionaryDate) {
    sourceNotes.push(
      ksEl(
        doc,
        'p',
        'fine',
        ksTx(
          deps,
          `保存した回答の版: KANJIDIC2 ${retained.sourceVersion.dictionaryDate}`,
          `Saved answer edition: KANJIDIC2 ${retained.sourceVersion.dictionaryDate}`,
        ),
      ),
    );
  }
  if (officialIjiRecords.length) {
    const firstIji = officialIjiRecords[0];
    const licLabel = firstIji.licence || 'CC BY 4.0';
    const licUrl = firstIji.licenceUrl || 'https://creativecommons.org/licenses/by/4.0/legalcode';
    const pdfUrl = firstIji.source?.url || KS_IJI_DEFAULT_URL;
    const termsUrl = firstIji.source?.termsUrl || 'https://www.mext.go.jp/b_menu/1351168.htm';
    const termsTitle = firstIji.source?.termsTitle || '文部科学省ウェブサイト利用規約';
    const attrP = ksEl(doc, 'p', 'fine');
    attrP.append(
      doc.createTextNode(`${firstIji.attribution || ''} (`),
      ksExternalLink(doc, licUrl, licLabel),
      doc.createTextNode(') · '),
      ksExternalLink(doc, pdfUrl, pdfUrl),
    );
    sourceNotes.push(attrP);
    const termsP = ksEl(doc, 'p', 'fine');
    termsP.append(doc.createTextNode(`${termsTitle}: `), ksExternalLink(doc, termsUrl, termsUrl));
    sourceNotes.push(termsP);
    if (firstIji.noEndorsement) {
      sourceNotes.push(ksEl(doc, 'p', 'fine', firstIji.noEndorsement));
    }
  }

  // Attributions and licences are fine print, not text to study (DESIGN-LAW §4.2): the whole disclosure stays
  // outside the tap-to-look-up layer, so none of its words becomes a small control.
  if (typeof deps.toSources === 'function') {
    const box = deps.toSources(sheet, ...sourceNotes);
    if (box?.dataset) box.dataset.japaneseLookup = 'off';
  } else if (sourceNotes.length) {
    const existing = sheet.querySelector('details.entry-sources');
    const fold = existing || ksEl(doc, 'details', 'entry-sources');
    fold.dataset.japaneseLookup = 'off';
    if (!existing) {
      fold.append(ksEl(doc, 'summary', '', ksTx(deps, '出典・ライセンス', 'Sources')));
      sheet.append(fold);
    }
    const body = fold.querySelector('.sources-body') || (() => {
      const b = ksEl(doc, 'div', 'sources-body');
      fold.append(b);
      return b;
    })();
    body.append(...sourceNotes);
  }
}

/**
 * Dependency-injected KanjiSheet controller factory.
 */
function createKanjiSheetController(deps = {}) {
  return {
    hasKanji(key) {
      return isWallOrCatalogKanji(key, {
        coreKanjiMap: deps.D?.kanji || null,
        wallData: deps.wallData || deps.D?.wall || null,
        wallCharsSet: deps.wallCharsSet || deps.D?.wallChars || null,
        kanjiIndexes: deps.kanjiIndexes || deps.D?.kanjiIndexes || null,
        referenceRecords: deps.kanjiReferenceRows?.()?.records || null,
        skipRecord: deps.getSkipKanji?.(key) || null,
        skipLoaded: deps.skipLoaded ?? null,
        allowUnloadedSingleHan: true,
      });
    },
    resolveRecord(key) {
      return buildWallKanjiRecord(key, {
        retained: deps.retainedKanjiRecord?.(key) || null,
        coreKanji: deps.D?.kanji?.[key] || null,
        referenceRecord: deps.kanjiReference?.(key) || null,
        wallData: deps.wallData || deps.D?.wall || null,
        kanjiIndexes: deps.kanjiIndexes || deps.D?.kanjiIndexes || null,
        skipRecord: deps.getSkipKanji?.(key) || null,
      });
    },
    render(sheet, node, extraDeps = {}) {
      return renderCanonicalKanjiSheet(sheet, node, { ...deps, ...extraDeps });
    },
  };
}

export {
  KS_EDITION_LABELS,
  buildWallKanjiRecord,
  isWallOrCatalogKanji,
  destroyKanjiSheetResources,
  remountKanjiSheetResources,
  renderKanjiOfficialIjiFold,
  renderKanjiBooksFold,
  renderCanonicalKanjiSheet,
  createKanjiSheetController,
};
