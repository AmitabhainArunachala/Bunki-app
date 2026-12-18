// Canonical Truth-Corrected Bunki Corpus Loader & mount.mjs Payload Normalizer
// Supports BOTH standalone /data/* files AND universe-trunk mount.mjs pre-joined Blob URLs!

const HAN = /[\u3400-\u9fff\uf900-\ufaff]/;

const SYMMETRIC_RELS = new Set(['ant', 'col', 'fam', 'thm']);

async function fetchJsonSafe(url, fallback = null, signal = undefined) {
  if (!url) return fallback;
  try {
    const r = await fetch(url, signal ? { signal } : undefined);
    return r.ok ? await r.json() : fallback;
  } catch {
    return fallback;
  }
}

let cachedStrokesPromise = null;
let cachedStrokesData = null;
let cachedNearData = null;
let cachedIjiDokunData = null;
let cachedHideWordSet = new Set();

export function getCachedNearData() {
  return cachedNearData;
}
export function getCachedIjiDokunData() {
  return cachedIjiDokunData;
}
export function getCachedHideWordSet() {
  return cachedHideWordSet;
}

export function loadKanjiStrokes(strokesUrl = '/data/strokes.json') {
  if (cachedStrokesData) return Promise.resolve(cachedStrokesData);
  if (!cachedStrokesPromise) {
    cachedStrokesPromise = fetchJsonSafe(strokesUrl, { strokes: {}, meta: {} }).then((raw) => {
      cachedStrokesData = {
        strokes: raw?.strokes || {},
        meta: raw?.meta || {},
      };
      return cachedStrokesData;
    });
  }
  return cachedStrokesPromise;
}

export function getCachedStrokes() {
  return cachedStrokesData;
}

/**
 * Normalize either:
 *  A) mount.mjs pre-joined blobs (opt.dataUrl has numeric sem, opt.contextUrl has wordSent/wordSentAt/articles/sentences/grammar)
 *  B) standalone /data/* pool files
 * Applies ALL Truth-Round corrections (familyTitles, sentSkip, link rank sorting, directional sem notes, multi-series phonetics).
 */
export async function loadBunkiCorpus(opt = {}, signal = undefined) {
  const isJoinedMount = Boolean(opt.dataUrl && opt.starsUrl);

  const [starsData, skyData, kanaData, radmaskData, nearData, ijiDokunData] = await Promise.all([
    fetchJsonSafe(opt.starsUrl || '/data/sky-stars.json', null, signal),
    fetchJsonSafe(opt.dataUrl || '/data/sky.json', null, signal),
    fetchJsonSafe(opt.kanaUrl || '/data/sky-kana.json', { words: [] }, signal),
    fetchJsonSafe(opt.radmaskUrl || '/data/sky-radmask.json', { m: [], grid: 24 }, signal),
    fetchJsonSafe(opt.nearUrl || '/data/near.json', { words: {}, kanji: {} }, signal),
    fetchJsonSafe(opt.ijiDokunUrl || '/data/iji-dokun-in-the-sky.json', { words: {} }, signal),
  ]);

  if (!starsData || !skyData) {
    throw new Error('Bunki corpus: required sky-stars.json or sky.json failed to load');
  }

  cachedNearData = nearData || { words: {}, kanji: {} };
  cachedIjiDokunData = ijiDokunData || { words: {} };
  cachedHideWordSet = new Set(Array.isArray(starsData.hide) ? starsData.hide : []);

  let semRows = [];
  let joinedContext = null;
  let rawContextPools = [];

  if (isJoinedMount) {
    semRows = skyData.sem || [];
    if (opt.contextUrl) {
      joinedContext = await fetchJsonSafe(opt.contextUrl, null, signal);
    }
  } else {
    const [semData, ctxOrig, ctxProp, ctxSa] = await Promise.all([
      fetchJsonSafe('/data/sky-sem.json', { sem: [] }, signal),
      fetchJsonSafe('/data/sky-context-orig.json', {}, signal),
      fetchJsonSafe('/data/sky-context-prop.json', {}, signal),
      fetchJsonSafe('/data/sky-context-sa.json', {}, signal),
    ]);
    semRows = semData?.sem || [];
    rawContextPools = [ctxOrig, ctxSa, ctxProp].filter(Boolean);
  }

  const { realms = [], constellations = [], stars = [], wordsOf = [] } = starsData;
  const { kanji: kanjiRows = [], words: wordRows = [], parts = [], sound: soundSeries = [] } = skyData;
  const kanaWords = kanaData?.words || [];
  const radMasks = radmaskData?.m || [];
  const radGrid = radmaskData?.grid || 24;

  // 1. Truth-Round familyTitles lookup (verify key matches before applying!)
  const familyTitleRows = starsData.familyTitles?.rows || {};
  const familyTitles = new Map();
  for (const c of constellations) {
    const ft = familyTitleRows[String(c.i)];
    if (ft && ft.key === c.key) {
      familyTitles.set(c.i, ft);
    }
  }

  // 2. Truth-Round sentSkip lookup: Map<wordIdx, Set<sentenceId>>
  const sentSkipRows = starsData.sentSkip?.rows || {};
  const sentSkipMap = new Map();
  for (const [wiKey, sids] of Object.entries(sentSkipRows)) {
    const wi = Number(wiKey);
    if (Number.isInteger(wi) && Array.isArray(sids)) {
      sentSkipMap.set(wi, new Set(sids));
    }
  }

  // 3. Fast word & kanji lookups
  const wordByText = new Map();
  for (let wi = 0; wi < wordRows.length; wi++) {
    const wt = wordRows[wi]?.[0];
    if (wt && !wordByText.has(wt)) wordByText.set(wt, wi);
  }
  const kanjiByChar = new Map();
  for (let ki = 0; ki < kanjiRows.length; ki++) {
    const ch = kanjiRows[ki]?.[0];
    if (ch && !kanjiByChar.has(ch)) kanjiByChar.set(ch, ki);
  }

  // 4. Directional Semantic Index (preserves nuance direction like "one register softer"!)
  const semByWord = new Map();
  for (const row of semRows) {
    if (!row || row.length < 3) continue;
    const [a, b, rel, note] = row;
    const i1 = typeof a === 'number' ? a : wordByText.get(a);
    const i2 = typeof b === 'number' ? b : wordByText.get(b);
    if (i1 == null || i2 == null || i1 === i2) continue;

    let l1 = semByWord.get(i1);
    if (!l1) { l1 = []; semByWord.set(i1, l1); }
    l1.push({ wi: i2, rel, note: note || '', dir: 'out' });

    let l2 = semByWord.get(i2);
    if (!l2) { l2 = []; semByWord.set(i2, l2); }
    // Keep note on reverse ONLY when relation is genuinely symmetric; otherwise mark as incoming!
    l2.push({
      wi: i1,
      rel,
      note: SYMMETRIC_RELS.has(rel) ? (note || '') : (note ? `← ${wordRows[i1]?.[0] || ''}: ${note}` : ''),
      dir: 'in',
    });
  }

  // 5. Sentences, Articles & Grammar (filtered through Truth-Round sentSkip & sorted by rank!)
  const sentences = new Map(); // sid -> [sid, artId, jaText, enText]
  const articles = new Map();  // artId -> [artId, id, title, titleEn, level, label]
  const sentByWord = new Map(); // wi -> [{ sid, pos, len, rank }]
  const grammarList = [];

  if (joinedContext) {
    (joinedContext.articles || []).forEach((a, ai) => {
      articles.set(ai, [ai, ...a]);
    });
    (joinedContext.sentences || []).forEach((s, si) => {
      sentences.set(si, [si, s[0], s[1], s[2]]);
    });
    const ws = joinedContext.wordSent || {};
    const wsa = joinedContext.wordSentAt || {};
    for (const [wiKey, sids] of Object.entries(ws)) {
      const wi = Number(wiKey);
      const skip = sentSkipMap.get(wi);
      const ats = wsa[wiKey] || [];
      const out = [];
      for (let q = 0; q < sids.length; q++) {
        const sid = sids[q];
        if (skip && skip.has(sid)) continue;
        const at = ats[q] || [-1, 0];
        out.push({ sid, pos: at[0], len: at[1], rank: q });
        if (out.length >= 6) break;
      }
      if (out.length) sentByWord.set(wi, out);
    }
    (joinedContext.grammar || []).forEach((g, idx) => {
      grammarList.push({
        idx, id: g[0], p: g[1], lv: g[2] || 'N3',
        mEn: g[3] || '', mJa: g[4] || '', form: g[5] || '',
        ex: g[6] || [], words: (g[7] || []).map((wi) => wordRows[wi]?.[0]).filter(Boolean),
      });
    });
  } else {
    const rawLinksByWord = new Map();
    for (const pool of rawContextPools) {
      for (const a of (pool.articles || [])) articles.set(a[0], a);
      for (const s of (pool.sentences || [])) sentences.set(s[0], s);
      for (const lk of (pool.links || [])) {
        const [wText, sid, pos, len, rank = 99] = lk;
        const wi = wordByText.get(wText);
        if (wi == null) continue;
        const skip = sentSkipMap.get(wi);
        if (skip && skip.has(sid)) continue;
        let arr = rawLinksByWord.get(wi);
        if (!arr) { arr = []; rawLinksByWord.set(wi, arr); }
        arr.push({ sid, pos, len, rank });
      }
      for (const g of (pool.grammar || [])) {
        grammarList.push({
          idx: grammarList.length, id: g[1], p: g[2], lv: g[3] || 'N3',
          mEn: g[4] || '', mJa: g[5] || '', form: g[6] || '',
          ex: g[7] || [], words: g[8] || [],
        });
      }
    }
    for (const [wi, arr] of rawLinksByWord.entries()) {
      arr.sort((a, b) => (a.rank - b.rank) || (a.sid - b.sid));
      const seenSid = new Set();
      const kept = [];
      for (const item of arr) {
        if (seenSid.has(item.sid)) continue;
        seenSid.add(item.sid);
        kept.push(item);
        if (kept.length >= 6) break;
      }
      if (kept.length) sentByWord.set(wi, kept);
    }
  }

  // 6. Multi-membership Verified Phonetic Series (soundByKanji: Map<ki, number[]>)
  const soundByKanji = new Map();
  for (let si = 0; si < soundSeries.length; si++) {
    const members = soundSeries[si]?.[2] || [];
    for (const ki of members) {
      let arr = soundByKanji.get(ki);
      if (!arr) { arr = []; soundByKanji.set(ki, arr); }
      if (!arr.includes(si)) arr.push(si);
    }
  }

  // 7. Part -> Kanji index (sorted by word frequency)
  const partToKanji = Array.from({ length: parts.length }, () => []);
  for (let ki = 0; ki < kanjiRows.length; ki++) {
    const k = kanjiRows[ki];
    const pList = k[5] || [];
    for (const pi of pList) if (partToKanji[pi]) partToKanji[pi].push(ki);
    const radP = k[8];
    if (radP >= 0 && partToKanji[radP] && !pList.includes(radP)) partToKanji[radP].push(ki);
    const sndP = k[6];
    if (sndP >= 0 && partToKanji[sndP] && !pList.includes(sndP) && sndP !== radP) partToKanji[sndP].push(ki);
  }
  for (const list of partToKanji) {
    list.sort((a, b) => (kanjiRows[b]?.[9] || 0) - (kanjiRows[a]?.[9] || 0));
  }
  const partIdxByChar = new Map();
  for (let pi = 0; pi < parts.length; pi++) {
    if (parts[pi]?.[0] && !partIdxByChar.has(parts[pi][0])) partIdxByChar.set(parts[pi][0], pi);
  }

  // The public example sentences come cut into tokens ("let 's meet on sunday ."): set back as a person writes them.
  for (const row of sentences.values()) {
    if (typeof row[3] !== 'string' || !/ (['’]\w|n't|[.,!?;:])/.test(row[3])) continue;
    const joined = row[3].replace(/ (['’]\w|n['’]t|[.,!?;:])/g, '$1').replace(/\bi\b/g, 'I')
      .replace(/\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)days?|january|february|april|june|july|august|september|october|november|december|japan(?:ese)?|tokyo|kyoto|osaka|english|america)\b/g, (m) => m[0].toUpperCase() + m.slice(1)).trim();
    row[3] = joined.charAt(0).toUpperCase() + joined.slice(1);
  }

  // 8. Living Sky Sentence Pool: clean short sentences with 3..8 distinct sky kanji
  //    (sentSkip is headword-specific — applied per word in sentByWord above, NEVER as a global sentence ban!)
  const livingSentences = [];
  const livingByKanji = new Map();
  for (const [sid, row] of sentences.entries()) {
    const [, artId, jaText, enText] = row;
    if (!jaText || jaText.length < 7 || jaText.length > 34) continue;
    const seq = [];
    const seenCh = new Set();
    for (let i = 0; i < jaText.length; i++) {
      const ch = jaText[i];
      if (!HAN.test(ch)) continue;
      const ki = kanjiByChar.get(ch);
      if (ki != null) {
        seq.push({ ki, ch, charIndex: i });
        seenCh.add(ch);
      }
    }
    if (seenCh.size < 3 || seq.length > 9) continue;
    const entry = { sid, artId, jaText, enText: enText || '', seq };
    const lIdx = livingSentences.length;
    livingSentences.push(entry);
    for (const ch of seenCh) {
      const ki = kanjiByChar.get(ch);
      let arr = livingByKanji.get(ki);
      if (!arr) { arr = []; livingByKanji.set(ki, arr); }
      if (arr.length < 10) arr.push(lIdx);
    }
    if (livingSentences.length >= 1600) break;
  }

  // Kick off background lazy preload of KanjiVG strokes (2,136 kanji) so first Kanji World opens instantly!
  loadKanjiStrokes(opt.strokesUrl || '/data/strokes.json');

  return {
    realms,
    constellations,
    stars,
    wordsOf,
    readIn: starsData.readIn || null,
    staleReadings: Array.isArray(starsData.furiganaStale) ? new Set(starsData.furiganaStale) : null,
    kanjiRows,
    wordRows,
    parts,
    soundSeries,
    soundByKanji,
    kanaWords,
    radMasks,
    radGrid,
    familyTitles,
    sentSkipMap,
    wordByText,
    kanjiByChar,
    semByWord,
    sentences,
    articles,
    sentByWord,
    grammarList,
    partToKanji,
    partIdxByChar,
    livingSentences,
    livingByKanji,
    nearData: cachedNearData,
    ijiDokunData: cachedIjiDokunData,
    hideWordSet: cachedHideWordSet,
  };
}
