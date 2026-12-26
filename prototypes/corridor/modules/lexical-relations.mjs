/**
 * Zero-import Lexical Relations & Official 文化庁「異字同訓」 Leaf (PR-6.5).
 *
 * Strict invariants:
 *   - ZERO static imports, ZERO `export ... from`, ZERO dynamic `import()`.
 *   - ZERO UTF-16 code-unit slicing or code-unit indexing (astral & IVS safe).
 *   - Pure in-memory join of `share_alike/near.json` + `proprietary_safe/sky-sem.json`
 *     (NEVER mutates inputs; NEVER writes proprietary data into share_alike objects;
 *     unconditionally strips any foreign `meaningLinks` on `nearData`).
 *   - Exact V14 edge-by-edge parity across all 8,276 word edges and 1,896 kanji edges.
 *   - Strict reading-aware lookup of `gov_cc_by/iji-dokun/` with full CC BY 4.0 +
 *     source URL + no-endorsement attribution, kept strictly separate from app `synonyms`.
 */

export const REL_META = Object.freeze({
  syn: Object.freeze({ ja: '類義', en: 'synonym' }),
  ant: Object.freeze({ ja: '対義', en: 'opposite' }),
  reg: Object.freeze({ ja: '語感', en: 'register' }),
  col: Object.freeze({ ja: '共起', en: 'goes with' }),
  fam: Object.freeze({ ja: '同族', en: 'same family' }),
  thm: Object.freeze({ ja: '主題', en: 'same theme' }),
});

export const REL_PRIO = Object.freeze({
  syn: 0,
  ant: 1,
  reg: 2,
  fam: 3,
  col: 4,
  thm: 5,
});

const LR_SYMMETRIC_SEM_RELS = new Set(['syn', 'ant', 'reg', 'fam']);

export const DEFAULT_IJI_DOKUN_ATTRIBUTION =
  '出典：文化審議会国語分科会「異字同訓」の漢字の使い分け例（報告）（文化庁，平成26年2月21日）を加工して作成';

function lrOwns(obj, key) {
  return obj !== null && obj !== undefined && Object.prototype.hasOwnProperty.call(obj, key);
}

/**
 * Astral-safe CJK Han ideograph check (BMP + Ext A + Compatibility + Astral Ext B–I).
 */
function lrIsHanCodePoint(cp) {
  if (!Number.isInteger(cp)) return false;
  return (
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0x20000 && cp <= 0x323af) ||
    (cp >= 0x2f800 && cp <= 0x2fa1f)
  );
}

/**
 * Convert katakana scalars (U+30A1..U+30F6) to hiragana ONLY for reading-key lookup.
 * Strips tilde/space markers like `build-iji-dokun.py:to_hiragana`.
 * NEVER call this on kanji surfaces and NEVER apply NFC/NFKC!
 */
export function normalizeReadingKey(reading) {
  if (typeof reading !== 'string') return '';
  const trimmed = reading.trim();
  if (!trimmed) return '';
  const out = [];
  for (const ch of Array.from(trimmed)) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x30a1 && cp <= 0x30f6) {
      out.push(String.fromCodePoint(cp - 0x60));
    } else if (ch === '～' || ch === '〜' || ch === ' ' || ch === '\u3000') {
      continue;
    } else {
      out.push(ch);
    }
  }
  return out.join('').trim();
}

function lrExtractHanScalars(text) {
  const out = [];
  for (const ch of Array.from(String(text || ''))) {
    if (lrIsHanCodePoint(ch.codePointAt(0))) out.push(ch);
  }
  return out;
}

function lrFirstGloss(s) {
  return String(s || '')
    .split(/[;,]/u)[0]
    .trim();
}

function lrFirstExample(exStr) {
  const parts = String(exStr || '')
    .split('。')
    .map((x) => x.trim())
    .filter(Boolean);
  if (!parts.length) return '';
  return `${parts.slice(0, 2).join('。')}。`;
}

function lrFormatStepReason(raw) {
  const s = String(raw || '').trim();
  const paren = s.match(/\(([^)]+)\)/u);
  if (paren) return paren[1].trim();
  if (s.includes('small っ')) return 'small っ';
  if (s.includes('long or a short vowel')) return 'long / short vowel';
  if (s.includes('an ん')) return '± ん';
  return s;
}

function lrDefinePush(arr, item) {
  Object.defineProperty(arr, arr.length, {
    value: item,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}

function lrCloneValue(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    const out = new Array(value.length);
    for (let i = 0; i < value.length; i += 1) {
      if (lrOwns(value, i)) {
        Object.defineProperty(out, i, {
          value: lrCloneValue(value[i]),
          enumerable: true,
          writable: true,
          configurable: true,
        });
      }
    }
    return out;
  }
  const out = Object.create(null);
  for (const k of Object.keys(value)) {
    Object.defineProperty(out, k, {
      value: lrCloneValue(value[k]),
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return out;
}

// ============================================================================
// 1. Pure In-Memory Join: share_alike/near.json + proprietary_safe/sky-sem.json
// ============================================================================

/**
 * Join `share_alike/near.json` and `proprietary_safe/sky-sem.json` purely in memory
 * using exact V14 symmetric direction rules (`syn`, `ant`, `reg`, `fam` mirror `'to here'`
 * when the target exists in `wordRows`).
 *
 * Strict pool firewall:
 *   - NEVER mutates `nearData`, `skySemData`, or `wordRows` (deep-copies nested arrays/objects).
 *   - UNCONDITIONALLY strips any `meaningLinks` present on `nearData` so `share_alike`
 *     can NEVER inject app synonyms even when `skySemData` is null/omitted.
 */
export function joinNearAndSkySem({ nearData = null, skySemData = null, wordRows = [] } = {}) {
  const wIdxByText = new Map();
  for (let wi = 0; wi < wordRows.length; wi += 1) {
    const wt = wordRows[wi]?.[0];
    if (wt && !wIdxByText.has(wt)) wIdxByText.set(wt, wi);
  }

  const semByWord = new Map();
  const pushSem = (word, edge) => {
    let list = semByWord.get(word);
    if (!list) {
      list = [];
      semByWord.set(word, list);
    }
    lrDefinePush(list, edge);
  };

  if (skySemData && Array.isArray(skySemData.sem)) {
    for (const row of skySemData.sem) {
      if (!Array.isArray(row) || row.length < 3) continue;
      const [a, b, rel, note = ''] = row;
      pushSem(a, [b, rel, lrCloneValue(note), 'from here']);
      if (wIdxByText.has(b) && LR_SYMMETRIC_SEM_RELS.has(rel)) {
        pushSem(b, [a, rel, lrCloneValue(note), 'to here']);
      }
    }
  }

  const joinedWords = Object.create(null);
  const srcWords = nearData?.words || {};
  for (const word of Object.keys(srcWords)) {
    const entry = srcWords[word];
    // Deep-copy every word record into a null-prototype object so mutating returned
    // arrays/objects NEVER mutates nearData and inherited prototype properties never leak.
    const copy = lrCloneValue(entry && typeof entry === 'object' ? entry : Object.create(null));
    // UNCONDITIONAL firewall: `meaningLinks` may ONLY originate from `skySemData.sem`.
    delete copy.meaningLinks;
    joinedWords[word] = copy;
  }

  for (const [word, ml] of semByWord) {
    const merged = Object.create(null);
    if (lrOwns(joinedWords, word)) {
      const existing = joinedWords[word];
      for (const k of Object.keys(existing)) {
        Object.defineProperty(merged, k, {
          value: existing[k],
          enumerable: true,
          writable: true,
          configurable: true,
        });
      }
    }
    Object.defineProperty(merged, 'meaningLinks', {
      value: lrCloneValue(ml),
      enumerable: true,
      writable: true,
      configurable: true,
    });
    joinedWords[word] = merged;
  }

  const joinedKanji = Object.create(null);
  const srcKanji = nearData?.kanji || {};
  for (const ch of Object.keys(srcKanji)) {
    const entry = srcKanji[ch];
    joinedKanji[ch] = lrCloneValue(
      entry && typeof entry === 'object' ? entry : Object.create(null),
    );
  }

  return {
    words: joinedWords,
    kanji: joinedKanji,
    stats: {
      joinedWordEntries: Object.keys(joinedWords).length,
      wordsWithMeaningLinks: semByWord.size,
      kanjiEntries: Object.keys(joinedKanji).length,
    },
  };
}

// ============================================================================
// 2. Official 文化庁「異字同訓」 Reading-Aware Indexing & Attribution
// ============================================================================

/**
 * Derive official hiragana readings strictly from 文化庁 entry readings + surface okurigana,
 * matching `prototypes/corridor/tools/build-iji-dokun.py:official_readings_for_surface`:
 *   1. Single entry reading → that reading.
 *   2. 1:1 positional pairing when `surfaces.length === reads.length` and `reads[si].endsWith(oku)`.
 *      Prevents `乗る|のせる` and `載る|のせる` from slipping through suffix matching!
 *   3. Otherwise, strict okurigana suffix filter (NEVER falls back to unmatched readings!).
 */
function lrDeriveOfficialReadingsForSurface(entryReadings, surfaces, okuriList, surfaceIndex) {
  const reads = entryReadings.map(normalizeReadingKey).filter(Boolean);
  if (reads.length === 0) return [];
  if (reads.length === 1) return [...reads];

  const oku = normalizeReadingKey(okuriList[surfaceIndex] ?? '');
  if (
    Array.isArray(surfaces) &&
    surfaces.length === reads.length &&
    surfaceIndex >= 0 &&
    surfaceIndex < reads.length
  ) {
    if (!oku || reads[surfaceIndex].endsWith(oku)) {
      return [reads[surfaceIndex]];
    }
  }

  if (oku) {
    return reads.filter((r) => r.endsWith(oku));
  }
  return [...reads];
}

function lrExtractIjiAttribution(ijiDokunSky, ijiDokunEntries) {
  const doc = ijiDokunSky || ijiDokunEntries || {};
  const src = doc.source || ijiDokunEntries?.source || ijiDokunSky?.source || {};
  return {
    pool: doc.pool || 'gov_cc_by',
    attribution: doc.attribution || src.attribution || DEFAULT_IJI_DOKUN_ATTRIBUTION,
    licence: doc.licence || src.licence || 'CC BY 4.0',
    licenceUrl:
      doc.licenceUrl || src.licenceUrl || 'https://creativecommons.org/licenses/by/4.0/legalcode',
    noEndorsement:
      doc.noEndorsement ||
      src.noEndorsement ||
      'Edited and structured by the Bunki project from the Agency for Cultural Affairs (文化庁) report under the MEXT Website Terms of Use (compatible with CC BY 4.0). This dataset is not published, sponsored, or endorsed by the Government of Japan or the Agency for Cultural Affairs (文化庁).',
    source: {
      title: src.title || '「異字同訓」の漢字の使い分け例（報告）',
      by: src.by || '文化審議会国語分科会（文化庁）',
      date: src.date || '平成26年2月21日',
      dateIso: src.dateIso || '2014-02-21',
      url:
        src.url ||
        'https://www.bunka.go.jp/seisaku/bunkashingikai/kokugo/hokoku/pdf/ijidokun_140221.pdf',
      termsTitle: src.termsTitle || '文部科学省ウェブサイト利用規約',
      termsUrl: src.termsUrl || 'https://www.mext.go.jp/b_menu/1351168.htm',
      ...(src.sha256 ? { sha256: src.sha256 } : {}),
    },
  };
}

function lrSplitSurfaceTokens(text) {
  return String(text || '')
    .split(/[・、／/]/u)
    .map((part) => part.replace(/[（(][^）)]*[）)]/gu, '').replace(/[*＊]+$/gu, '').trim())
    .filter(Boolean);
}

function lrTrailingHiragana(surface) {
  const scalars = Array.from(String(surface || ''));
  let i = scalars.length;
  while (i > 0) {
    const cp = scalars[i - 1].codePointAt(0);
    if (cp >= 0x3041 && cp <= 0x3096) i -= 1;
    else break;
  }
  return scalars.slice(i).join('');
}

function lrDeriveSiblingReadingsMap(groupReadings, surfaces, okuriList, extraSurfaces = [], preferredReading = '') {
  const map = {};
  const allBySurface = {};
  const reads = (Array.isArray(groupReadings) ? groupReadings : [])
    .map(normalizeReadingKey)
    .filter(Boolean);
  const normPref = normalizeReadingKey(preferredReading);
  const surfList = Array.isArray(surfaces) ? surfaces : [];
  const okuList = Array.isArray(okuriList) ? okuriList : [];
  const pickPreferred = (list) => (normPref && list.includes(normPref) ? normPref : list[0] || '');
  for (let si = 0; si < surfList.length; si += 1) {
    const s = surfList[si];
    if (!s) continue;
    const derived = lrDeriveOfficialReadingsForSurface(reads, surfList, okuList, si);
    if (derived.length) {
      allBySurface[s] = derived;
      map[s] = pickPreferred(derived);
    }
  }
  for (const extra of extraSurfaces) {
    const s = String(extra || '').trim();
    if (!s || map[s]) continue;
    if (reads.length === 1) {
      allBySurface[s] = [reads[0]];
      map[s] = reads[0];
      continue;
    }
    const trailing = normalizeReadingKey(lrTrailingHiragana(s));
    if (trailing) {
      const hits = reads.filter((r) => r.endsWith(trailing));
      if (hits.length) {
        allBySurface[s] = hits;
        map[s] = pickPreferred(hits);
      }
    }
  }
  return { readingBySurface: map, readingsBySurface: allBySurface };
}

function lrBuildOfficialRecordFromSkyRow(row, meta, surfaceFallback = '', preferredReading = '') {
  const surface = row.surface || surfaceFallback;
  const groupReadings = String(row.reading || String(row.group || '').replace(/^\d+:/u, ''))
    .split('・')
    .map((r) => normalizeReadingKey(r))
    .filter(Boolean);
  const officialReadings = Array.isArray(row.officialReadings)
    ? [...row.officialReadings]
    : [...groupReadings];
  const normPref = normalizeReadingKey(preferredReading);

  return {
    id: row.id || '',
    group: row.group || '',
    reading: row.reading || '',
    ...(normPref ? { selectedReading: normPref } : {}),
    officialReadings,
    surface,
    okurigana: row.okurigana ?? '',
    examples: row.examples || '',
    note: row.note || row.means || '',
    means: row.means || row.note || '',
    note_scope: row.note_scope || 'form',
    source_page: row.source_page ?? null,
    group_source_page: row.group_source_page ?? row.source_page ?? null,
    printed_page: row.printed_page ?? null,
    others: Array.isArray(row.others)
      ? row.others.map((o) => {
          const written = o.written || o.surface || '';
          const okurigana = Array.isArray(o.okurigana) ? [...o.okurigana] : [String(o.okurigana ?? '')];
          const inTheSky = Array.isArray(o.inTheSky) ? [...o.inTheSky] : [];
          const splitSurfaces = lrSplitSurfaceTokens(written);
          const { readingBySurface, readingsBySurface } = lrDeriveSiblingReadingsMap(
            groupReadings,
            splitSurfaces,
            okurigana,
            inTheSky,
            normPref,
          );
          return {
            written,
            surface: o.surface || written,
            okurigana,
            note: o.note || o.means || '',
            means: o.means || o.note || '',
            note_scope: o.note_scope || 'form',
            examples: o.examples || '',
            group_source_page: o.group_source_page ?? row.group_source_page ?? null,
            source_page: o.source_page ?? null,
            printed_page: o.printed_page ?? null,
            inTheSky,
            readingBySurface,
            readingsBySurface,
          };
        })
      : [],
    footnotes: Array.isArray(row.footnotes) ? [...row.footnotes] : [],
    footnote_scope: row.footnote_scope || 'entry',
    verified_against_pdf: Boolean(row.verified_against_pdf),
    attribution: meta.attribution,
    licence: meta.licence,
    licenceUrl: meta.licenceUrl,
    noEndorsement: meta.noEndorsement,
    source: { ...meta.source },
  };
}

function lrBuildEntriesLookup(ijiDokunEntries, meta) {
  const bySurfaceReading = new Map();
  const bySurface = new Map();

  if (!ijiDokunEntries || !Array.isArray(ijiDokunEntries.entries)) {
    return { bySurfaceReading, bySurface };
  }

  for (const entry of ijiDokunEntries.entries) {
    const entryReadings = Array.isArray(entry.readings)
      ? entry.readings.map(normalizeReadingKey).filter(Boolean)
      : String(entry.reading || '')
          .split('・')
          .map(normalizeReadingKey)
          .filter(Boolean);

    const forms = Array.isArray(entry.forms) ? entry.forms : [];
    for (let fi = 0; fi < forms.length; fi += 1) {
      const form = forms[fi];
      const surfaces =
        Array.isArray(form.surfaces) && form.surfaces.length
          ? form.surfaces
          : [form.surface || form.kanji].filter(Boolean);
      const okuriList = Array.isArray(form.okurigana) ? form.okurigana : [];

      const others = forms
        .filter((_, idx) => idx !== fi)
        .map((other) => {
          const otherSurfaces =
            Array.isArray(other.surfaces) && other.surfaces.length
              ? other.surfaces
              : lrSplitSurfaceTokens(other.surface || other.kanji || '');
          const otherOkuri = Array.isArray(other.okurigana) ? [...other.okurigana] : [''];
          const { readingBySurface, readingsBySurface } = lrDeriveSiblingReadingsMap(
            entryReadings,
            otherSurfaces,
            otherOkuri,
          );
          return {
            written: other.surface || other.kanji || '',
            surface: other.surface || other.kanji || '',
            okurigana: otherOkuri,
            note: other.note || other.means || '',
            means: other.means || other.note || '',
            note_scope: other.note_scope || 'form',
            examples: other.examples || '',
            group_source_page: entry.source_page ?? null,
            source_page: other.source_page ?? entry.source_page ?? null,
            printed_page: other.printed_page ?? entry.printed_page ?? null,
            inTheSky: [],
            readingBySurface,
            readingsBySurface,
          };
        });

      for (let si = 0; si < surfaces.length; si += 1) {
        const surface = surfaces[si];
        const okuri = okuriList[si] ?? '';
        const officialReadings = lrDeriveOfficialReadingsForSurface(
          entryReadings,
          surfaces,
          okuriList,
          si,
        );

        const record = {
          id: entry.id || '',
          group: entry.group || '',
          reading: entry.reading || '',
          officialReadings: [...officialReadings],
          surface,
          okurigana: okuri,
          examples: form.examples || '',
          note: form.note || form.means || '',
          means: form.means || form.note || '',
          note_scope: form.note_scope || 'form',
          source_page: form.source_page ?? entry.source_page ?? null,
          group_source_page: entry.source_page ?? null,
          printed_page: form.printed_page ?? entry.printed_page ?? null,
          others,
          footnotes: Array.isArray(entry.footnotes) ? [...entry.footnotes] : [],
          footnote_scope: 'entry',
          verified_against_pdf: Boolean(entry.verified_against_pdf),
          attribution: meta.attribution,
          licence: meta.licence,
          licenceUrl: meta.licenceUrl,
          noEndorsement: meta.noEndorsement,
          source: { ...meta.source },
        };

        if (!bySurface.has(surface)) bySurface.set(surface, record);
        for (const r of officialReadings) {
          const key = `${surface}|${r}`;
          if (!bySurfaceReading.has(key)) bySurfaceReading.set(key, record);
        }
      }
    }
  }

  return { bySurfaceReading, bySurface };
}

function lrCreateIjiDokunIndex(ijiDokunSky, ijiDokunEntries) {
  const meta = lrExtractIjiAttribution(ijiDokunSky, ijiDokunEntries);
  const skyByWordReading = ijiDokunSky?.byWordReading || null;
  const skyWords = ijiDokunSky?.words || null;
  const entriesIdx = lrBuildEntriesLookup(ijiDokunEntries, meta);

  function getOfficialIjiDokun({ surface, reading = null, fallbackUnfiltered = false } = {}) {
    if (typeof surface !== 'string' || surface.length === 0) return null;
    // NEVER apply NFC/NFKC to `surface`; normalize katakana→hiragana ONLY on `reading`.
    const hasReading = typeof reading === 'string' && reading.trim().length > 0;

    if (hasReading) {
      const normReading = normalizeReadingKey(reading);
      if (!normReading) return null;
      const key = `${surface}|${normReading}`;
      if (skyByWordReading && lrOwns(skyByWordReading, key)) {
        return lrBuildOfficialRecordFromSkyRow(skyByWordReading[key], meta, surface, normReading);
      }
      if (entriesIdx.bySurfaceReading.has(key)) {
        const hit = entriesIdx.bySurfaceReading.get(key);
        return {
          ...hit,
          selectedReading: normReading,
          officialReadings: [...hit.officialReadings],
          others: hit.others.map((o) => {
            const preferredMap = { ...(o.readingBySurface || {}) };
            if (o.readingsBySurface) {
              for (const [surf, reads] of Object.entries(o.readingsBySurface)) {
                if (Array.isArray(reads) && reads.includes(normReading)) {
                  preferredMap[surf] = normReading;
                }
              }
            }
            return {
              ...o,
              okurigana: [...o.okurigana],
              inTheSky: [...o.inTheSky],
              readingBySurface: preferredMap,
              readingsBySurface: o.readingsBySurface ? { ...o.readingsBySurface } : {},
            };
          }),
          footnotes: [...hit.footnotes],
          source: { ...hit.source },
        };
      }
      // Reading was explicitly supplied and did NOT match any official 文化庁 reading → reject!
      return null;
    }

    if (!fallbackUnfiltered) return null;

    if (skyWords && lrOwns(skyWords, surface)) {
      return lrBuildOfficialRecordFromSkyRow(skyWords[surface], meta, surface);
    }
    if (entriesIdx.bySurface.has(surface)) {
      const hit = entriesIdx.bySurface.get(surface);
      return {
        ...hit,
        officialReadings: [...hit.officialReadings],
        others: hit.others.map((o) => ({
          ...o,
          okurigana: [...o.okurigana],
          inTheSky: [...o.inTheSky],
        })),
        footnotes: [...hit.footnotes],
        source: { ...hit.source },
      };
    }
    return null;
  }

  return {
    meta,
    getOfficialIjiDokun,
  };
}

/**
 * Standalone reading-aware 文化庁「異字同訓」 lookup helper.
 */
export function lookupOfficialIjiDokun({
  surface,
  reading = null,
  fallbackUnfiltered = false,
  ijiDokunSky = null,
  ijiDokunEntries = null,
} = {}) {
  return lrCreateIjiDokunIndex(ijiDokunSky, ijiDokunEntries).getOfficialIjiDokun({
    surface,
    reading,
    fallbackUnfiltered,
  });
}

/**
 * Index ALL official 文化庁「異字同訓」 source groups referencing kanji `ch`
 * (whether `ch` appears in a headword form, an official example, a usage note,
 * or an entry footnote), grouped cleanly by source group ID with per-form
 * `readingBySurface` preserved on every clickable form.
 */
export function collectKanjiOfficialIjiGroups(
  ch,
  { ijiDokunEntries = null, ijiDokunSky = null } = {},
) {
  if (typeof ch !== 'string' || !ch) return [];
  const hasChar = (text) => Array.from(String(text || '')).includes(ch);
  const meta = lrExtractIjiAttribution(ijiDokunSky, ijiDokunEntries);
  const entries = Array.isArray(ijiDokunEntries?.entries) ? ijiDokunEntries.entries : [];
  const results = [];

  for (const entry of entries) {
    const forms = Array.isArray(entry.forms) ? entry.forms : [];
    const entryReadings = Array.isArray(entry.readings)
      ? entry.readings.map(normalizeReadingKey).filter(Boolean)
      : String(entry.reading || '')
          .split('・')
          .map(normalizeReadingKey)
          .filter(Boolean);

    let primaryIdx = -1;
    let rolePriority = 99;
    const matchRoles = [];
    const addRole = (role) => {
      if (!matchRoles.includes(role)) matchRoles.push(role);
    };

    for (let fi = 0; fi < forms.length; fi += 1) {
      const form = forms[fi];
      const surfaces =
        Array.isArray(form.surfaces) && form.surfaces.length
          ? form.surfaces
          : lrSplitSurfaceTokens(form.surface || form.kanji || '');
      const inHeadword =
        surfaces.some(hasChar) || hasChar(form.surface) || hasChar(form.kanji);
      const inExample = hasChar(form.examples);
      const inNote = hasChar(form.note || form.means);

      if (inHeadword) {
        addRole('headword');
        if (rolePriority > 0) {
          rolePriority = 0;
          primaryIdx = fi;
        }
      }
      if (inExample) {
        addRole('example');
        if (rolePriority > 1) {
          rolePriority = 1;
          primaryIdx = fi;
        }
      }
      if (inNote) {
        addRole('note');
        if (rolePriority > 2) {
          rolePriority = 2;
          primaryIdx = fi;
        }
      }
    }

    const footnotes = Array.isArray(entry.footnotes) ? [...entry.footnotes] : [];
    if (footnotes.some(hasChar)) {
      addRole('footnote');
      if (primaryIdx < 0 && forms.length > 0) {
        rolePriority = 3;
        primaryIdx = 0;
      }
    }

    if (!matchRoles.length || primaryIdx < 0) continue;

    const primaryForm = forms[primaryIdx];
    const primarySurfaces =
      Array.isArray(primaryForm.surfaces) && primaryForm.surfaces.length
        ? primaryForm.surfaces
        : lrSplitSurfaceTokens(primaryForm.surface || primaryForm.kanji || '');
    const primaryOkuri = Array.isArray(primaryForm.okurigana) ? [...primaryForm.okurigana] : [''];
    const primaryReadingsMaps = lrDeriveSiblingReadingsMap(
      entryReadings,
      primarySurfaces,
      primaryOkuri,
    );

    const others = forms
      .filter((_, idx) => idx !== primaryIdx)
      .map((other) => {
        const otherSurfaces =
          Array.isArray(other.surfaces) && other.surfaces.length
            ? other.surfaces
            : lrSplitSurfaceTokens(other.surface || other.kanji || '');
        const otherOkuri = Array.isArray(other.okurigana) ? [...other.okurigana] : [''];
        const otherReadingsMaps = lrDeriveSiblingReadingsMap(entryReadings, otherSurfaces, otherOkuri);
        return {
          written: other.surface || other.kanji || '',
          surface: other.surface || other.kanji || '',
          okurigana: otherOkuri,
          note: other.note || other.means || '',
          means: other.means || other.note || '',
          note_scope: other.note_scope || 'form',
          examples: other.examples || '',
          group_source_page: entry.source_page ?? null,
          source_page: other.source_page ?? entry.source_page ?? null,
          printed_page: other.printed_page ?? entry.printed_page ?? null,
          inTheSky: [],
          ...otherReadingsMaps,
        };
      });

    results.push({
      id: entry.id || '',
      group: entry.group || '',
      reading: entry.reading || entryReadings.join('・'),
      officialReadings: [...entryReadings],
      surface: primaryForm.surface || primaryForm.kanji || primarySurfaces[0] || '',
      surfaces: [...primarySurfaces],
      ...primaryReadingsMaps,
      okurigana: primaryOkuri.filter(Boolean).join('・'),
      examples: primaryForm.examples || '',
      note: primaryForm.note || primaryForm.means || '',
      means: primaryForm.means || primaryForm.note || '',
      note_scope: primaryForm.note_scope || 'form',
      source_page: primaryForm.source_page ?? entry.source_page ?? null,
      group_source_page: entry.source_page ?? null,
      printed_page: primaryForm.printed_page ?? entry.printed_page ?? null,
      matchRole: matchRoles[0],
      matchRoles,
      _rolePriority: rolePriority,
      others,
      footnotes,
      footnote_scope: 'entry',
      verified_against_pdf: Boolean(entry.verified_against_pdf),
      attribution: meta.attribution,
      licence: meta.licence,
      licenceUrl: meta.licenceUrl,
      noEndorsement: meta.noEndorsement,
      source: { ...meta.source },
    });
  }

  results.sort((a, b) => a._rolePriority - b._rolePriority || String(a.id).localeCompare(String(b.id)));
  return results.map(({ _rolePriority: _ignored, ...rec }) => rec);
}

// ============================================================================
// 3. Full V14 Lexical Relations Resolver (Words + Kanji + Official 異字同訓)
// ============================================================================

export function createLexicalRelationsResolver({
  sky = null,
  starRecords = null,
  wordRows = null,
  wordsOf = null,
  parts = null,
  wordByText = null,
  kanjiByChar = null,
  nearData = null,
  skySemData = null,
  ijiDokunSky = null,
  ijiDokunEntries = null,
  hideWordSet = null,
} = {}) {
  const resolvedWordRows = Array.isArray(wordRows)
    ? wordRows
    : Array.isArray(sky?.words)
      ? sky.words
      : [];
  const resolvedParts = Array.isArray(parts) ? parts : Array.isArray(sky?.parts) ? sky.parts : [];
  // Exact sky.json column schema:
  //   k[0] = char, k[1] = meaning, k[2] = on-readings[], k[8] = radical part index (`radPart`).
  const resolvedStarRecords = Array.isArray(starRecords)
    ? starRecords
    : Array.isArray(sky?.kanji)
      ? sky.kanji.map((k) => ({
          ch: k[0],
          meaning: k[1] || '',
          on: Array.isArray(k[2]) ? k[2] : [],
          radPart: Number.isInteger(k[8]) ? k[8] : -1,
        }))
      : [];
  const resolvedHideSet = hideWordSet instanceof Set ? hideWordSet : new Set(hideWordSet || []);

  const wIdxByText = new Map();
  for (let wi = 0; wi < resolvedWordRows.length; wi += 1) {
    const wt = resolvedWordRows[wi]?.[0];
    if (wt && !wIdxByText.has(wt)) wIdxByText.set(wt, wi);
  }
  const resolveWordIdx = (txt) => wordByText?.get(txt) ?? wIdxByText.get(txt) ?? null;

  const kIdxByChar = kanjiByChar instanceof Map ? kanjiByChar : new Map();
  if (!(kanjiByChar instanceof Map)) {
    for (let ki = 0; ki < resolvedStarRecords.length; ki += 1) {
      const ch = resolvedStarRecords[ki]?.ch;
      if (ch && !kIdxByChar.has(ch)) kIdxByChar.set(ch, ki);
    }
  }

  // Pure in-memory join of share_alike/near.json + proprietary_safe/sky-sem.json
  const joined = joinNearAndSkySem({
    nearData,
    skySemData,
    wordRows: resolvedWordRows,
  });
  const nearWords = joined.words;
  const nearKanji = joined.kanji;

  const ijiIndex = lrCreateIjiDokunIndex(ijiDokunSky, ijiDokunEntries);
  const { getOfficialIjiDokun } = ijiIndex;

  function compoundsForKanji(ch, selfWord = '', max = 3) {
    const ki = kIdxByChar.get(ch);
    if (ki == null) return [];
    const list = wordsOf?.[ki] || [];
    const out = [];
    for (const wi of list) {
      if (resolvedHideSet.has(wi)) continue;
      const wt = resolvedWordRows[wi]?.[0];
      if (!wt || wt === ch || wt === selfWord) continue;
      if (wt.startsWith('～') || wt.startsWith('~') || wt.endsWith('～') || wt.endsWith('~')) {
        continue;
      }
      if (!out.includes(wt)) out.push(wt);
      if (out.length >= max) break;
    }
    return out;
  }

  /**
   * Reading-verified official note lookup for a neighbour word.
   * Requires `otherReading` to match an official 文化庁 reading BOTH on direct index
   * lookup AND on `selfOfficial.others` sibling fallback (never attaches wrong-reading notes).
   */
  function findOfficialForOther(selfOfficial, otherWord, otherReading) {
    const normOtherReading = normalizeReadingKey(otherReading);
    if (!normOtherReading) return null;

    const direct = getOfficialIjiDokun({ surface: otherWord, reading: normOtherReading });
    if (direct) {
      return {
        means: direct.means || '',
        examples: lrFirstExample(direct.examples || ''),
      };
    }

    if (selfOfficial?.others) {
      const groupReads = String(selfOfficial.reading || '')
        .split('・')
        .map(normalizeReadingKey)
        .filter(Boolean);
      const effectiveGroupReads =
        groupReads.length > 0
          ? groupReads
          : Array.isArray(selfOfficial.officialReadings)
            ? selfOfficial.officialReadings.map(normalizeReadingKey).filter(Boolean)
            : [];

      for (const o of selfOfficial.others) {
        const oSurfaces = String(o.surface || o.written || '')
          .split('・')
          .map((s) => s.trim())
          .filter(Boolean);
        const si = oSurfaces.indexOf(otherWord);
        if (si === -1) continue;
        const oOkuri = Array.isArray(o.okurigana) ? o.okurigana : [String(o.okurigana ?? '')];
        const allowedReads = lrDeriveOfficialReadingsForSurface(
          effectiveGroupReads,
          oSurfaces,
          oOkuri,
          si,
        );
        if (!allowedReads.includes(normOtherReading)) continue;
        return {
          means: o.means || '',
          examples: lrFirstExample(o.examples || ''),
        };
      }
    }
    return null;
  }

  // --------------------------------------------------------------------------
  // Word Relations (Exact V14 edge order + strict official/synonym separation)
  // --------------------------------------------------------------------------
  const wordCache = new Map();

  function getWordRelations(wi) {
    if (wordCache.has(wi)) return wordCache.get(wi);
    const w = resolvedWordRows[wi];
    const empty = {
      hasOfficialIji: false,
      officialIjiDokun: null,
      selfOfficial: null,
      selfCompounds: [],
      sameNative: [],
      soundsSame: [],
      sameReading: [],
      confused: [],
      synonyms: [],
      similarSound: [],
    };
    if (!w) return empty;

    const wText = w[0];
    const wRead = w[1] || '';
    const entry = lrOwns(nearWords, wText) ? nearWords[wText] : null;
    const officialIjiDokun = getOfficialIjiDokun({ surface: wText, reading: wRead });

    if (!entry && !officialIjiDokun) {
      wordCache.set(wi, empty);
      return empty;
    }

    let hasOfficialIji = Boolean(officialIjiDokun);
    const selfOfficial = officialIjiDokun
      ? {
          id: officialIjiDokun.id,
          group: officialIjiDokun.group,
          reading: officialIjiDokun.reading || wRead,
          officialReadings: officialIjiDokun.officialReadings,
          surface: officialIjiDokun.surface,
          okurigana: officialIjiDokun.okurigana,
          note: officialIjiDokun.note,
          means: officialIjiDokun.means,
          note_scope: officialIjiDokun.note_scope,
          source_page: officialIjiDokun.source_page,
          group_source_page: officialIjiDokun.group_source_page,
          printed_page: officialIjiDokun.printed_page,
          examples: lrFirstExample(officialIjiDokun.examples || ''),
          others: officialIjiDokun.others.map((o) => ({
            written: o.written || '',
            surface: o.surface || '',
            means: o.means || '',
            examples: lrFirstExample(o.examples || ''),
            inTheSky: o.inTheSky || [],
          })),
          footnotes: officialIjiDokun.footnotes || [],
          verified_against_pdf: officialIjiDokun.verified_against_pdf,
          attribution: officialIjiDokun.attribution,
          licence: officialIjiDokun.licence,
          licenceUrl: officialIjiDokun.licenceUrl,
          noEndorsement: officialIjiDokun.noEndorsement,
          source: officialIjiDokun.source,
        }
      : null;

    if (!entry) {
      const onlyIji = { ...empty, hasOfficialIji, officialIjiDokun, selfOfficial };
      wordCache.set(wi, onlyIji);
      return onlyIji;
    }

    const selfChars = lrExtractHanScalars(wText);
    const selfCompounds = selfChars.length === 1 ? compoundsForKanji(selfChars[0], wText, 3) : [];

    // 1A. Same native reading in another kanji (exact V14 sort: sameWord desc, score desc)
    const sameNative = [];
    const seenSameId = new Set([wi]);
    const nativeRows = [...(entry.sameNativeReadingOtherKanji || [])].sort(
      (a, b) => (b[4] ? 1 : 0) - (a[4] ? 1 : 0) || (b[3] || 0) - (a[3] || 0),
    );
    for (const row of nativeRows) {
      const [oText, oRead, oGloss, , isOneWordTwoKanji] = row;
      const owi = resolveWordIdx(oText);
      if (owi == null || resolvedHideSet.has(owi) || seenSameId.has(owi)) continue;
      seenSameId.add(owi);
      const effectiveRead = oRead || resolvedWordRows[owi]?.[1] || wRead;
      const off = findOfficialForOther(officialIjiDokun, oText, effectiveRead);
      if (off?.means) hasOfficialIji = true;
      const oChars = lrExtractHanScalars(oText);
      const oCompounds =
        isOneWordTwoKanji && oChars.length === 1 ? compoundsForKanji(oChars[0], oText, 3) : [];
      sameNative.push({
        kind: 'w',
        id: owi,
        text: oText,
        reading: effectiveRead,
        reason: oRead || wRead,
        sameWord: Boolean(isOneWordTwoKanji),
        gloss: lrFirstGloss(oGloss || resolvedWordRows[owi]?.[2] || ''),
        officialMeans: off?.means || '',
        officialEx: off?.examples || '',
        compounds: oCompounds,
        note: off?.means || lrFirstGloss(oGloss || resolvedWordRows[owi]?.[2] || ''),
      });
    }

    // 1B. Other words with the exact same reading (soundsTheSame, cap 6)
    const soundsSame = [];
    for (const row of entry.soundsTheSame || []) {
      const [oText, oRead, oGloss] = row;
      const owi = resolveWordIdx(oText);
      if (owi == null || resolvedHideSet.has(owi) || seenSameId.has(owi)) continue;
      seenSameId.add(owi);
      const effectiveRead = oRead || resolvedWordRows[owi]?.[1] || wRead;
      const off = findOfficialForOther(officialIjiDokun, oText, effectiveRead);
      if (off?.means) hasOfficialIji = true;
      soundsSame.push({
        kind: 'w',
        id: owi,
        text: oText,
        reading: effectiveRead,
        reason: oRead || wRead,
        sameWord: false,
        gloss: lrFirstGloss(oGloss || resolvedWordRows[owi]?.[2] || ''),
        officialMeans: off?.means || '',
        officialEx: off?.examples || '',
        compounds: [],
        note: off?.means || lrFirstGloss(oGloss || resolvedWordRows[owi]?.[2] || ''),
      });
      if (soundsSame.length >= 6) break;
    }

    const sameReading = [...sameNative, ...soundsSame];

    // 2. One sound apart (oneSoundApart, cap 6)
    const similarSound = [];
    const seenApart = new Set([wi]);
    for (const row of entry.oneSoundApart || []) {
      const [oText, oRead, oGloss, , stepReason] = row;
      const owi = resolveWordIdx(oText);
      if (owi == null || resolvedHideSet.has(owi) || seenApart.has(owi)) continue;
      seenApart.add(owi);
      const shortStep = lrFormatStepReason(stepReason);
      similarSound.push({
        kind: 'w',
        id: owi,
        text: oText,
        reading: oRead || resolvedWordRows[owi]?.[1] || '',
        reason: shortStep,
        fullReason: stepReason || '',
        gloss: lrFirstGloss(oGloss || resolvedWordRows[owi]?.[2] || ''),
        note: lrFirstGloss(oGloss || resolvedWordRows[owi]?.[2] || ''),
      });
      if (similarSound.length >= 6) break;
    }

    // 3. App-generated semantic links STRICTLY from sky-sem.json (NEVER populated from iji-dokun!)
    const synonyms = [];
    const seenSem = new Set([wi]);
    const ownMeaningLinks =
      lrOwns(entry, 'meaningLinks') && Array.isArray(entry.meaningLinks) ? entry.meaningLinks : [];
    const sortedLinks = [...ownMeaningLinks].sort(
      (a, b) =>
        (REL_PRIO[a[1]] ?? 9) - (REL_PRIO[b[1]] ?? 9) ||
        (a[3] === 'from here' ? 0 : 1) - (b[3] === 'from here' ? 0 : 1),
    );
    for (const row of sortedLinks) {
      const [oText, rel, note, dir] = row;
      const owi = resolveWordIdx(oText);
      if (owi == null || resolvedHideSet.has(owi) || seenSem.has(owi)) continue;
      seenSem.add(owi);
      const rm = REL_META[rel] || { ja: rel, en: '' };
      const gloss = lrFirstGloss(resolvedWordRows[owi]?.[2] || '');
      synonyms.push({
        kind: 'w',
        id: owi,
        text: oText,
        reading: resolvedWordRows[owi]?.[1] || '',
        rel,
        isAnt: rel === 'ant',
        reason: `${rm.ja}${rm.en ? ` · ${rm.en}` : ''}`,
        dir,
        gloss,
        note: note || gloss,
      });
      if (synonyms.length >= 6) break;
    }

    const res = {
      hasOfficialIji,
      officialIjiDokun,
      selfOfficial,
      selfCompounds,
      sameNative,
      soundsSame,
      sameReading,
      confused: [],
      synonyms,
      similarSound,
    };
    wordCache.set(wi, res);
    return res;
  }

  function getWordRelationsBySurface(surface, reading = '') {
    const wi = resolveWordIdx(surface);
    if (wi == null) return null;
    // The sky has one row per spelling. Its sound matches for 年 (とし) don't belong to 年 (ねん).
    const requested = normalizeReadingKey(reading);
    if (requested && requested !== normalizeReadingKey(resolvedWordRows[wi]?.[1])) return null;
    return getWordRelations(wi);
  }

  // --------------------------------------------------------------------------
  // Kanji Relations (Exact V14 1,896-edge parity)
  // --------------------------------------------------------------------------
  const kanjiCache = new Map();

  function getKanjiRelations(ki) {
    if (kanjiCache.has(ki)) return kanjiCache.get(ki);
    const sr = resolvedStarRecords[ki];
    const empty = {
      hasOfficialIji: false,
      officialIjiDokun: null,
      selfOfficial: null,
      selfCompounds: [],
      sameKunReading: '',
      sharedLookalikePart: '',
      soundPartMeta: null,
      sameReading: [],
      confused: [],
      synonyms: [],
      similarSound: [],
    };
    if (!sr) return empty;

    const ch = sr.ch;
    const entry = lrOwns(nearKanji, ch) ? nearKanji[ch] : null;
    if (!entry) {
      kanjiCache.set(ki, empty);
      return empty;
    }

    let hasOfficialIji = false;
    let officialIjiDokun = null;
    let selfOfficial = null;
    let sameKunReading = '';
    const selfCompounds = compoundsForKanji(ch, ch, 3);

    // 1. Same native kun reading (sameKun)
    const sameReading = [];
    const seenKun = new Set([ki]);
    for (const row of entry.sameKun || []) {
      const [oCh, kunRaw, oGloss] = row;
      const oki = kIdxByChar.get(oCh);
      if (oki == null || seenKun.has(oki)) continue;
      seenKun.add(oki);

      const cleanKun = String(kunRaw || '').replace(/\./gu, '');
      if (!sameKunReading) sameKunReading = cleanKun;
      const okuri = String(kunRaw || '').includes('.') ? String(kunRaw).split('.')[1] : '';
      const selfWord = ch + okuri;
      const otherWord = oCh + okuri;

      const sIji = getOfficialIjiDokun({ surface: selfWord, reading: cleanKun });
      if (sIji && !officialIjiDokun) {
        hasOfficialIji = true;
        officialIjiDokun = sIji;
        selfOfficial = {
          word: selfWord,
          id: sIji.id,
          group: sIji.group,
          reading: sIji.reading || cleanKun,
          means: sIji.means || '',
          examples: lrFirstExample(sIji.examples || ''),
          attribution: sIji.attribution,
          licence: sIji.licence,
          licenceUrl: sIji.licenceUrl,
          noEndorsement: sIji.noEndorsement,
          source: sIji.source,
        };
      }
      const oOff = findOfficialForOther(sIji, otherWord, cleanKun);
      if (oOff?.means) hasOfficialIji = true;

      sameReading.push({
        kind: 'k',
        id: oki,
        text: oCh,
        reading: cleanKun,
        reason: kunRaw || cleanKun,
        wordForm: otherWord,
        gloss: lrFirstGloss(oGloss || resolvedStarRecords[oki]?.meaning || ''),
        officialMeans: oOff?.means || '',
        officialEx: oOff?.examples || '',
        compounds: compoundsForKanji(oCh, oCh, 3),
        note: oOff?.means || lrFirstGloss(oGloss || resolvedStarRecords[oki]?.meaning || ''),
      });
    }

    // 2. Look-alikes that differ in the radical only (differsInTheRadicalOnly)
    const confused = [];
    const lookMeta = entry.differsInTheRadicalOnly || null;
    const sharedLookalikePart = lookMeta?.sharedPart || '';
    if (lookMeta?.kanji?.length) {
      const seenLook = new Set([ki]);
      const selfRad = sr.radPart >= 0 ? resolvedParts[sr.radPart]?.[0] || '' : '';
      for (const row of lookMeta.kanji) {
        const [oCh, oGloss, oRad, oOn] = row;
        const oki = kIdxByChar.get(oCh);
        if (oki == null || seenLook.has(oki)) continue;
        seenLook.add(oki);
        const radDiff = oRad && selfRad ? `部 ${oRad} vs ${selfRad}` : oRad ? `部 ${oRad}` : '';
        confused.push({
          kind: 'k',
          id: oki,
          text: oCh,
          reading: oOn || resolvedStarRecords[oki]?.on?.[0] || '',
          reason: `共通「${sharedLookalikePart}」${radDiff ? ` · ${radDiff}` : ''}`,
          radical: oRad || '',
          gloss: lrFirstGloss(oGloss || resolvedStarRecords[oki]?.meaning || ''),
          note: `${radDiff ? `${radDiff} · ` : ''}${lrFirstGloss(oGloss || resolvedStarRecords[oki]?.meaning || '')}`,
        });
      }
    }

    // 3. Same sound part & reading (sameSoundPart)
    const similarSound = [];
    const sndMeta = entry.sameSoundPart || null;
    const soundPartMeta = sndMeta
      ? { part: sndMeta.part || '', reading: sndMeta.reading || '' }
      : null;
    if (sndMeta?.kanji?.length) {
      const seenSnd = new Set([ki]);
      for (const row of sndMeta.kanji) {
        const [oCh, oGloss] = row;
        const oki = kIdxByChar.get(oCh);
        if (oki == null || seenSnd.has(oki)) continue;
        seenSnd.add(oki);
        similarSound.push({
          kind: 'k',
          id: oki,
          text: oCh,
          reading: sndMeta.reading || resolvedStarRecords[oki]?.on?.[0] || '',
          reason: `${sndMeta.part} · ${sndMeta.reading}`,
          gloss: lrFirstGloss(oGloss || resolvedStarRecords[oki]?.meaning || ''),
          note: lrFirstGloss(oGloss || resolvedStarRecords[oki]?.meaning || ''),
        });
      }
    }

    const res = {
      hasOfficialIji,
      officialIjiDokun,
      selfOfficial,
      selfCompounds,
      sameKunReading,
      sharedLookalikePart,
      soundPartMeta,
      sameReading,
      confused,
      synonyms: [],
      similarSound,
    };
    kanjiCache.set(ki, res);
    return res;
  }

  function getKanjiRelationsByChar(ch) {
    const ki = kIdxByChar.get(ch);
    if (ki == null) return null;
    return getKanjiRelations(ki);
  }

  return {
    getWordRelations,
    getWordRelationsBySurface,
    getKanjiRelations,
    getKanjiRelationsByChar,
    getOfficialIjiDokun,
    ijiDokunAttribution: ijiIndex.meta,
    joinStats: joined.stats,
  };
}
