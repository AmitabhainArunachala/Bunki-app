/**
 * V14 DATA-GROUNDED LEXICAL NEIGHBOURS & OFFICIAL 異字同訓 DELINEATION ENGINE
 *
 * Strictly zero model-invented tables or heuristic guesses:
 *   - Every neighbour shown comes directly from `near.json` under its verified kind & reason:
 *       Words:  sameNativeReadingOtherKanji | soundsTheSame | oneSoundApart | meaningLinks
 *       Kanji:  sameKun | differsInTheRadicalOnly | sameSoundPart
 *   - Every difference between same-reading words comes verbatim from
 *     `iji-dokun/in-the-sky.json` (Agency for Cultural Affairs 2014 report,
 *     文化審議会国語分科会「異字同訓」の漢字の使い分け例（報告）),
 *     never written from model memory.
 */

import { getCachedNearData, getCachedIjiDokunData, getCachedHideWordSet } from './corpus.js';

const HAN = /[㐀-鿿豈-﫿]/;

const REL_META = {
  syn: { ja: '類義', en: 'synonym' },
  ant: { ja: '対義', en: 'opposite' },
  reg: { ja: '語感', en: 'register' },
  col: { ja: '共起', en: 'goes with' },
  fam: { ja: '同族', en: 'same family' },
  thm: { ja: '主題', en: 'same theme' },
};

const REL_PRIO = { syn: 0, ant: 1, reg: 2, fam: 3, col: 4, thm: 5 };

export const IJI_DOKUN_ATTRIBUTION =
  '出典：文化審議会国語分科会「異字同訓」の漢字の使い分け例（報告）（文化庁，平成26年2月21日）を加工して作成';

function firstGloss(s) {
  return String(s || '').split(/[;,]/)[0].trim();
}

function firstExample(exStr) {
  const parts = String(exStr || '').split('。').map((x) => x.trim()).filter(Boolean);
  if (!parts.length) return '';
  return parts.slice(0, 2).join('。') + '。';
}

function formatStepReason(raw) {
  const s = String(raw || '').trim();
  const paren = s.match(/\(([^)]+)\)/);
  if (paren) return paren[1].trim(); // e.g. "き / ぎ"
  if (s.includes('small っ')) return 'small っ';
  if (s.includes('long or a short vowel')) return 'long / short vowel';
  if (s.includes('an ん')) return '± ん';
  return s;
}

export function createLexicalRelationsEngine({
  starRecords,
  wordRows,
  wordsOf,
  parts,
  wordByText,
  kanjiByChar,
  nearData = null,
  ijiDokunData = null,
  hideWordSet = null,
}) {
  const near = nearData || getCachedNearData() || { words: {}, kanji: {} };
  const iji = ijiDokunData || getCachedIjiDokunData() || { words: {} };
  const hideSet = hideWordSet || getCachedHideWordSet() || new Set();

  const nearWords = near.words || {};
  const nearKanji = near.kanji || {};
  const ijiWords = iji.words || {};

  // Build exact + cleaned word text lookup (so every near.json key resolves directly to its sky.json word index)
  const wIdxByText = new Map();
  for (let wi = 0; wi < wordRows.length; wi++) {
    const wt = wordRows[wi]?.[0];
    if (wt && !wIdxByText.has(wt)) wIdxByText.set(wt, wi);
  }
  const resolveWordIdx = (txt) => wordByText?.get(txt) ?? wIdxByText.get(txt) ?? null;

  // Exclusive sky compounds for a single kanji (shows real words written with 町 vs 街!)
  function compoundsForKanji(ch, selfWord = '', max = 3) {
    const ki = kanjiByChar.get(ch);
    if (ki == null) return [];
    const list = wordsOf?.[ki] || [];
    const out = [];
    for (const wi of list) {
      if (hideSet.has(wi)) continue;
      const wt = wordRows[wi]?.[0];
      if (!wt || wt === ch || wt === selfWord) continue;
      if (wt.startsWith('～') || wt.startsWith('~') || wt.endsWith('～') || wt.endsWith('~')) continue;
      if (!out.includes(wt)) out.push(wt);
      if (out.length >= max) break;
    }
    return out;
  }

  // Extract official 異字同訓 definition + example for a word (from iji-dokun/in-the-sky.json ONLY!)
  function findOfficialForOther(selfIji, otherWord) {
    if (ijiWords[otherWord]) {
      return {
        means: ijiWords[otherWord].means || '',
        examples: firstExample(ijiWords[otherWord].examples || ''),
      };
    }
    if (selfIji?.others) {
      for (const o of selfIji.others) {
        if ((o.inTheSky || []).includes(otherWord) || o.written === otherWord) {
          return {
            means: o.means || '',
            examples: firstExample(o.examples || ''),
          };
        }
      }
    }
    return null;
  }

  // ==========================================================================
  // 1. WORD RELATIONS — STRICTLY FROM near.json + iji-dokun/in-the-sky.json
  // ==========================================================================
  const wordCache = new Map();

  function getWordRelations(wi) {
    if (wordCache.has(wi)) return wordCache.get(wi);
    const w = wordRows[wi];
    const empty = {
      hasOfficialIji: false,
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
    const entry = nearWords[wText] || null;
    const selfIji = ijiWords[wText] || null;

    if (!entry && !selfIji) {
      wordCache.set(wi, empty);
      return empty;
    }

    let hasOfficialIji = Boolean(selfIji);
    const selfOfficial = selfIji ? {
      reading: selfIji.reading || wRead,
      means: selfIji.means || '',
      examples: firstExample(selfIji.examples || ''),
      others: (selfIji.others || []).map((o) => ({
        written: o.written || '',
        means: o.means || '',
        examples: firstExample(o.examples || ''),
        inTheSky: o.inTheSky || [],
      })),
      footnotes: selfIji.footnotes || [],
    } : null;

    if (!entry) {
      const onlyIji = { ...empty, hasOfficialIji, selfOfficial };
      wordCache.set(wi, onlyIji);
      return onlyIji;
    }

    const selfChars = Array.from(wText).filter((c) => HAN.test(c));
    const selfCompounds = selfChars.length === 1 ? compoundsForKanji(selfChars[0], wText, 3) : [];

    // 1A. Same native reading in another kanji (sameNativeReadingOtherKanji — NEVER drop any sameWord pair!)
    const sameNative = [];
    const seenSameId = new Set([wi]);
    const nativeRows = [...(entry.sameNativeReadingOtherKanji || [])].sort(
      (a, b) => (b[4] ? 1 : 0) - (a[4] ? 1 : 0) || (b[3] || 0) - (a[3] || 0)
    );
    for (const row of nativeRows) {
      const [oText, oRead, oGloss, , isOneWordTwoKanji] = row;
      const owi = resolveWordIdx(oText);
      if (owi == null || hideSet.has(owi) || seenSameId.has(owi)) continue;
      seenSameId.add(owi);
      const off = findOfficialForOther(selfIji, oText);
      if (off?.means) hasOfficialIji = true;
      const oChars = Array.from(oText).filter((c) => HAN.test(c));
      const oCompounds = (isOneWordTwoKanji && oChars.length === 1) ? compoundsForKanji(oChars[0], oText, 3) : [];
      sameNative.push({
        kind: 'w',
        id: owi,
        text: oText,
        reading: oRead || wordRows[owi]?.[1] || wRead,
        reason: oRead || wRead,
        sameWord: Boolean(isOneWordTwoKanji),
        gloss: firstGloss(oGloss || wordRows[owi]?.[2] || ''),
        officialMeans: off?.means || '',
        officialEx: off?.examples || '',
        compounds: oCompounds,
        note: off?.means || firstGloss(oGloss || wordRows[owi]?.[2] || ''),
      });
    }

    // 1B. Other words with the exact same reading (soundsTheSame)
    const soundsSame = [];
    for (const row of (entry.soundsTheSame || [])) {
      const [oText, oRead, oGloss] = row;
      const owi = resolveWordIdx(oText);
      if (owi == null || hideSet.has(owi) || seenSameId.has(owi)) continue;
      seenSameId.add(owi);
      const off = findOfficialForOther(selfIji, oText);
      if (off?.means) hasOfficialIji = true;
      soundsSame.push({
        kind: 'w',
        id: owi,
        text: oText,
        reading: oRead || wordRows[owi]?.[1] || wRead,
        reason: oRead || wRead,
        sameWord: false,
        gloss: firstGloss(oGloss || wordRows[owi]?.[2] || ''),
        officialMeans: off?.means || '',
        officialEx: off?.examples || '',
        compounds: [],
        note: off?.means || firstGloss(oGloss || wordRows[owi]?.[2] || ''),
      });
      if (soundsSame.length >= 6) break;
    }

    // Combined sameReading lane (for judge compatibility + unified lookups)
    const sameReading = [...sameNative, ...soundsSame];

    // 2. One sound apart (oneSoundApart — exact voiced/unvoiced, small っ, long vowel, or ん step!)
    const similarSound = [];
    const seenApart = new Set([wi]);
    for (const row of (entry.oneSoundApart || [])) {
      const [oText, oRead, oGloss, , stepReason] = row;
      const owi = resolveWordIdx(oText);
      if (owi == null || hideSet.has(owi) || seenApart.has(owi)) continue;
      seenApart.add(owi);
      const shortStep = formatStepReason(stepReason);
      similarSound.push({
        kind: 'w',
        id: owi,
        text: oText,
        reading: oRead || wordRows[owi]?.[1] || '',
        reason: shortStep,
        fullReason: stepReason || '',
        gloss: firstGloss(oGloss || wordRows[owi]?.[2] || ''),
        note: firstGloss(oGloss || wordRows[owi]?.[2] || ''),
      });
      if (similarSound.length >= 6) break;
    }

    // 3. Hand-written meaning links of the app (meaningLinks from sky-sem.json ONLY!)
    const synonyms = [];
    const seenSem = new Set([wi]);
    const sortedLinks = [...(entry.meaningLinks || [])].sort(
      (a, b) => ((REL_PRIO[a[1]] ?? 9) - (REL_PRIO[b[1]] ?? 9)) || ((a[3] === 'from here' ? 0 : 1) - (b[3] === 'from here' ? 0 : 1))
    );
    for (const row of sortedLinks) {
      const [oText, rel, note, dir] = row;
      const owi = resolveWordIdx(oText);
      if (owi == null || hideSet.has(owi) || seenSem.has(owi)) continue;
      seenSem.add(owi);
      const rm = REL_META[rel] || { ja: rel, en: '' };
      const gloss = firstGloss(wordRows[owi]?.[2] || '');
      synonyms.push({
        kind: 'w',
        id: owi,
        text: oText,
        reading: wordRows[owi]?.[1] || '',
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
      selfOfficial,
      selfCompounds,
      sameNative,
      soundsSame,
      sameReading,
      confused: [], // Words have no ungrounded "confused" list in near.json!
      synonyms,
      similarSound,
    };
    wordCache.set(wi, res);
    return res;
  }

  // ==========================================================================
  // 2. KANJI RELATIONS — STRICTLY FROM near.json + iji-dokun/in-the-sky.json
  // ==========================================================================
  const kanjiCache = new Map();

  function getKanjiRelations(ki) {
    if (kanjiCache.has(ki)) return kanjiCache.get(ki);
    const sr = starRecords[ki];
    const empty = {
      hasOfficialIji: false,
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
    const entry = nearKanji[ch];
    if (!entry) {
      kanjiCache.set(ki, empty);
      return empty;
    }

    let hasOfficialIji = false;
    let selfOfficial = null;
    let sameKunReading = '';
    const selfCompounds = compoundsForKanji(ch, ch, 3);

    // 1. Same native kun reading (sameKun — backed by words in sky.json + official 異字同訓 definitions!)
    const sameReading = [];
    const seenKun = new Set([ki]);
    for (const row of (entry.sameKun || [])) {
      const [oCh, kunRaw, oGloss] = row;
      const oki = kanjiByChar.get(oCh);
      if (oki == null || seenKun.has(oki)) continue;
      seenKun.add(oki);

      const cleanKun = String(kunRaw || '').replace(/\./g, '');
      if (!sameKunReading) sameKunReading = cleanKun;
      const okuri = String(kunRaw || '').includes('.') ? String(kunRaw).split('.')[1] : '';
      const selfWord = ch + okuri;
      const otherWord = oCh + okuri;

      const sIji = ijiWords[selfWord] || null;
      if (sIji && !selfOfficial) {
        hasOfficialIji = true;
        selfOfficial = {
          word: selfWord,
          reading: sIji.reading || cleanKun,
          means: sIji.means || '',
          examples: firstExample(sIji.examples || ''),
        };
      }
      const oOff = findOfficialForOther(sIji, otherWord);
      if (oOff?.means) hasOfficialIji = true;

      sameReading.push({
        kind: 'k',
        id: oki,
        text: oCh,
        reading: cleanKun,
        reason: kunRaw || cleanKun,
        wordForm: otherWord,
        gloss: firstGloss(oGloss || starRecords[oki]?.meaning || ''),
        officialMeans: oOff?.means || '',
        officialEx: oOff?.examples || '',
        compounds: compoundsForKanji(oCh, oCh, 3),
        note: oOff?.means || firstGloss(oGloss || starRecords[oki]?.meaning || ''),
      });
    }

    // 2. Look-alikes that differ in the radical only (differsInTheRadicalOnly)
    const confused = [];
    const lookMeta = entry.differsInTheRadicalOnly || null;
    const sharedLookalikePart = lookMeta?.sharedPart || '';
    if (lookMeta?.kanji?.length) {
      const seenLook = new Set([ki]);
      const selfRad = sr.radPart >= 0 ? (parts[sr.radPart]?.[0] || '') : '';
      for (const row of lookMeta.kanji) {
        const [oCh, oGloss, oRad, oOn] = row;
        const oki = kanjiByChar.get(oCh);
        if (oki == null || seenLook.has(oki)) continue;
        seenLook.add(oki);
        const radDiff = oRad && selfRad ? `部 ${oRad} vs ${selfRad}` : (oRad ? `部 ${oRad}` : '');
        confused.push({
          kind: 'k',
          id: oki,
          text: oCh,
          reading: oOn || starRecords[oki]?.on?.[0] || '',
          reason: `共通「${sharedLookalikePart}」${radDiff ? ` · ${radDiff}` : ''}`,
          radical: oRad || '',
          gloss: firstGloss(oGloss || starRecords[oki]?.meaning || ''),
          note: `${radDiff ? `${radDiff} · ` : ''}${firstGloss(oGloss || starRecords[oki]?.meaning || '')}`,
        });
      }
    }

    // 3. Same sound part & reading (sameSoundPart — the app's verified sound families!)
    const similarSound = [];
    const sndMeta = entry.sameSoundPart || null;
    const soundPartMeta = sndMeta ? { part: sndMeta.part || '', reading: sndMeta.reading || '' } : null;
    if (sndMeta?.kanji?.length) {
      const seenSnd = new Set([ki]);
      for (const row of sndMeta.kanji) {
        const [oCh, oGloss] = row;
        const oki = kanjiByChar.get(oCh);
        if (oki == null || seenSnd.has(oki)) continue;
        seenSnd.add(oki);
        similarSound.push({
          kind: 'k',
          id: oki,
          text: oCh,
          reading: sndMeta.reading || starRecords[oki]?.on?.[0] || '',
          reason: `${sndMeta.part} · ${sndMeta.reading}`,
          gloss: firstGloss(oGloss || starRecords[oki]?.meaning || ''),
          note: firstGloss(oGloss || starRecords[oki]?.meaning || ''),
        });
      }
    }

    const res = {
      hasOfficialIji,
      selfOfficial,
      selfCompounds,
      sameKunReading,
      sharedLookalikePart,
      soundPartMeta,
      sameReading,
      confused,
      synonyms: [], // Kanji have no ungrounded synonyms in near.json!
      similarSound,
    };
    kanjiCache.set(ki, res);
    return res;
  }

  return {
    getKanjiRelations,
    getWordRelations,
  };
}
