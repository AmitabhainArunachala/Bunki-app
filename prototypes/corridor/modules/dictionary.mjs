/** dictionary seam: split out of corridor.js (G3); now edited here directly. */
import { articleWordAt } from './article-words.mjs';
import { articleWordNote, entryFacts, learnerGlosses, rowMeansEntry, sentenceKanaSense, sentenceTeSense, sentenceWordSense, wordSenseLead, wordSenseRef } from './word-guide.mjs';
import { READER_SENSE_OFFSETS } from './reader-sense-boundaries.mjs';
import { ANNOTATION_DIGITS, articleEnglish, D, nearLevelFirst, wordLevelNumber, DICTIONARY_INDEX_PATH, DICTIONARY_SHARD_PATH, EXAMPLE_DIR, GLOSS_LEAD, GLOSS_MESSY, GODAN_ROW, GODAN_TE, JOYO_MARKS, KATA_TO_HIRA_OFFSET, LEMMA_NIDAN, LEMMA_ONBIN, LOOKUP_HELPER_POS, PARTICLE_BY_SURFACE, PART_WRITTEN, POS_FAMILY, POS_PLAIN, POS_SEGMENT_CODE, READER_KANA, REL, ROMAJI, ROOM_NAMES, S, SENSE_BY_ANCHOR, SENSE_CLASS, SENSE_GAVE_UP, SENSE_LATE, SENSE_MUST_END, SENSE_MUST_NOT, SENSE_NUMBER, SENSE_NUMBER_WORD, SENSE_TAG_EN, SENSE_TAG_JA, SENSE_WAIT_MS, SENSE_WEEKDAY, SLIP_OWN_MEANING, SOUND_PLAIN, SOUND_VOICED, TE_FORM_AUXILIARY, TE_FORM_NOTE, THES_RELS, TOKEN_CONTEXT, YOMI_DAKUTEN, YOMI_HANDAKU, afterPressLands, annotationKana, bi, boxLeadGloss, cacheDictionaryFormRows, cacheDictionaryRow, dictionaryQueryOpening, dictionaryReadingSummaries, dictionaryRowBySeq, dictionaryWorkerRequest, writtenGlosses, diveFromMini, el, ensureDictionaryIndex, ensureDictionaryShard, ensureSenseSidecar, fetchData, findLookupOccurrence, go, heroSource, installProseWordRoving, jaGroupSegments, jlptRank, kataToHira, lookupWordKey, nonEmptyString, openJapaneseLookup, ownSentenceExample, placeKinsoku, proseWordRovers, quietUsageTags, readerReadingFits, readerTokenLead, refreshWordSheet, render, renderWordWeb, senseGlosses, senseLed, senseNumberBefore, sensePatch, senseWeekdayBracket, setGlossLine, setLookupStop, tx, waitForLookupNameReadings, wireReaderWordMenu, withEn, yomiVariantCache } from '../corridor.js';
import { readerQuickRecord, readerQuickRecordAsRead, readerTakeCurrent, seatGlossRow, seatInlineGloss, setTouchReadingShown } from './capture.mjs';
import { readerReadingMissText } from './library.mjs';
import { learnerSourceLabel } from './article-source.mjs';
import { aiTeachingSubject } from './teacher.mjs';
import { recordNoteExpected } from './voice.mjs';
import { roomWordExample, wordCaptureState, wordSaveFacts } from './word-entry.mjs';
import { GRAMMARS, beyondJoyo } from './worlds.mjs';
import { openSlip } from './word-entry.mjs';

function lookup(id, seq = null, requestedReading = '', requestedGloss = '') {
  // the older list's level goes with its own readings: 我 われ takes none from 我 が, 何 "なん; なに" has both
  const gradedAs = (r) => (D.words?.[id]?.r?.split('; ').includes(r) ? D.words[id].jlpt : undefined);
  const full = D.dict[id];
  // Reader and lesson tokens were editorially resolved into the boot core.
  // Opening the larger index must never make their immediate reading/meaning
  // jump to a different homograph merely because its ent_seq sorts first.
  // R · that holds with no reading asked, or the core's own. A reading the
  // text gives that the core does not carry (年 read ねん in 令和8年; the
  // core's 年 is とし) names the full dictionary's first entry read that way
  // once the form's rows are at hand; with none at hand the core answers, and
  // its caller sees that the two readings differ.
  const wanted = !seq && full && requestedReading ? kataToHira(String(requestedReading)) : '';
  const readAs = wanted && wanted !== kataToHira(String(full.r || ''))
    ? dictionaryRowsForForm(id).find((row) => dictionaryReadingSummaries(row).some((summary) =>
      kataToHira(summary[0]) === wanted && dictionaryReadingSupportsForm(row, summary[0], id))) || null
    : null;
  if (!seq && full && !readAs) {
    // a listed word without a class takes it from the entry it stands for, once that is here (居る, 超える)
    const own = !full.p && D.dictionaryCompleteForms?.has(id)
      ? dictionaryRowsForForm(id).find((row) => dictionaryReadingSupportsForm(row, full.r, id) && rowMeansEntry(full, row)) : null;
    const p = own ? entryFactsFor(id, id, own, true).p : full.p;
    return { head: id, r: full.r, m: full.m, p, jlpt: full.jlpt, graded: gradedAs(full.r), k: full.k || [], alt: full.alt };
  }
  const indexed = seq ? dictionaryRowBySeq(seq) : readAs || dictionaryRowsForForm(id)[0];
  if (indexed) {
    const [entrySeq, defaultHead, defaultReading, defaultGloss, written, kana, glosses] = indexed;
    const glossIndex = requestedGloss
      ? indexed[6]?.findIndex((gloss) => normalizeGloss(gloss) === normalizeGloss(requestedGloss))
      : -1;
    const glossSummary = glossIndex >= 0 ? dictionaryGlossSummary(indexed, glossIndex) : null;
    const requestedSummary =
      glossSummary && (!requestedReading || kataToHira(glossSummary[0]) === kataToHira(requestedReading))
        ? glossSummary
        : dictionarySummaryFor(indexed, requestedReading, id);
    const [reading, displayHead, firstGloss] = requestedSummary ||
      dictionarySummaryFor(indexed, requestedReading, id) || [defaultReading, defaultHead, defaultGloss];
    // A search hit can name another spelling in the same entry (留まる and
    // 止まる). The index names one display form per gloss. Only the loaded
    // senses can prove that the chosen spelling also takes that gloss.
    let head = displayHead;
    if (seq && requestedReading && requestedSummary && requestedSummary === glossSummary &&
        id !== displayHead && written?.includes(id) && dictionaryReadingSupportsForm(indexed, reading, id)) {
      const detail = D.dictionaryDetails?.get(String(entrySeq));
      const permits = (scope, value) => Array.isArray(scope) && (scope[0] === '*' || scope.includes(value));
      if (detail && String(detail[0]) === String(entrySeq) &&
          detail[1]?.some(([text]) => text === id) &&
          detail[2]?.some(([kanaForm, , , forms]) => kanaForm === reading && permits(forms, id)) &&
          detail[3]?.some((sense) => permits(sense[1], id) && permits(sense[2], reading) &&
            sense[10]?.some(([meaning]) => meaning === firstGloss))) head = id;
    }
    // A spelling-specific reading may rule out the default, e.g. 槽
    // shares ふね with 船 but means a tank. A deliberate English search
    // for “ship” still opens the canonical 船 under its original sense.
    const permitted = writtenGlosses(indexed, id, reading);
    const exact = permitted && (!requestedGloss || permitted.includes(requestedGloss));
    if (exact) head = id;
    const available = exact ? permitted : glosses || [];
    const first = exact ? requestedGloss || permitted[0] : firstGloss;
    const orderedMeanings = first ? [first, ...available.filter((gloss) => gloss !== first)] : available;
    return {
      seq: entrySeq,
      head,
      r: reading,
      m: orderedMeanings,
      ...entryFactsFor(id, head, indexed, !!seq),
      k: [...head].filter((c) => /[一-鿌々]/.test(c)),
      alt: written?.find((form) => form !== head) || null,
      written: written || [],
      kana: kana || [],
    };
  }
  // A word taken from the deep tier keeps a snapshot in the record itself, so
  // reviews and lists resolve it on any device without re-opening the index.
  const kept = !seq && S.deepWords ? S.deepWords[id] : null;
  if (kept) {
    return {
      head: id,
      r: kept.r || '',
      m: kept.m || [],
      p: kept.p,
      jlpt: kept.jlpt,
      graded: gradedAs(kept.r),
      k: kept.k || [...id].filter((c) => /[一-鿌々]/.test(c)),
      alt: kept.alt,
    };
  }
  // A stable JMdict sequence names one lexical entry, not merely its printed
  // spelling. Falling back to the spelling-keyed core here would silently
  // answer a homograph with whichever sense happened to win the legacy bundle.
  if (seq != null && seq !== '') return null;
  const old = D.words[id];
  if (old) return { head: id, r: old.r, m: old.g ? [old.g] : [], jlpt: old.jlpt, k: old.k || [] };
  return null;
}

function embeddedDictionaryJson(name) {
  const node = document.getElementById(`corridor-dictionary-${name}`);
  if (!node) return null;
  const parsed = JSON.parse(node.textContent);
  // The standalone keeps source bytes in inert nodes for self-containment.
  // Once a file has become real JS data, retaining the raw text as well would
  // nearly double its phone-memory cost.
  node.remove();
  return parsed;
}

async function loadDictionaryJson(name) {
  const embedded = embeddedDictionaryJson(name);
  if (embedded) return embedded;
  const path = name === 'index' ? DICTIONARY_INDEX_PATH : DICTIONARY_SHARD_PATH(name);
  const res = await fetchData(path);
  if (!res.ok) throw new Error(`${path} → ${res.status}`);
  return res.json();
}

function hasEmbeddedDictionaryIndex() {
  return window.__CORRIDOR_STANDALONE__ === true || !!document.getElementById('corridor-dictionary-index');
}

/** An entry's own class and level (word-guide.mjs entryFacts), never those of another entry with its spelling. */
function entryFactsFor(id, head, row, named) {
  return entryFacts(id, head, row, { detail: D.dictionaryDetails?.get(String(row[0])), dict: D.dict, words: D.words, named,
    reads: dictionaryReadingSupportsForm });
}

function dictionaryCoreMatch(form, row) {
  const core = D.dict?.[form];
  if (!core) return { compatible: false, reading: false, gloss: false };
  const coreGlosses = new Set((core.m || []).map(normalizeGloss));
  const summaries = dictionaryReadingSummaries(row)
    .filter((summary) => dictionaryReadingSupportsForm(row, summary[0], form))
    .map((summary) => [summary[0], form, summary[2]]);
  const reading = summaries.some((summary) => !!core.r && kataToHira(core.r) === kataToHira(summary[0]));
  const gloss = summaries.some((summary) => !!summary[2] && coreGlosses.has(normalizeGloss(summary[2])));
  const compatible = summaries.some(
    (summary) =>
      !!core.r &&
      kataToHira(core.r) === kataToHira(summary[0]) &&
      !!summary[2] &&
      coreGlosses.has(normalizeGloss(summary[2])),
  );
  return { compatible, reading, gloss };
}

function dictionaryGlossSummary(row, glossIndex) {
  if (!Array.isArray(row) || !Number.isInteger(glossIndex) || glossIndex < 0) return null;
  const glosses = Array.isArray(row[6]) ? row[6] : [];
  const kana = Array.isArray(row[5]) ? row[5] : [];
  const encoded = Array.isArray(row[10]) ? row[10] : [];
  const mapping = encoded[glossIndex];
  if (
    glossIndex >= glosses.length ||
    !Array.isArray(mapping) ||
    !Number.isInteger(mapping[0]) ||
    mapping[0] < 0 ||
    mapping[0] >= kana.length
  ) {
    return null;
  }
  return [kana[mapping[0]] || row[2] || '', mapping[1] || row[1] || '', glosses[glossIndex] || row[3] || ''];
}

function dictionaryReadingSupportsForm(row, reading, form) {
  if (!Array.isArray(row) || !form) return false;
  const kana = Array.isArray(row[5]) ? row[5] : [];
  const kanaIndex = kana.findIndex((candidate) => kataToHira(candidate) === kataToHira(reading || ''));
  if (kanaIndex < 0) return false;
  if (kataToHira(kana[kanaIndex]) === kataToHira(form) && kana.includes(form)) return true;
  const written = Array.isArray(row[4]) ? row[4] : [];
  const writtenIndex = written.indexOf(form);
  if (writtenIndex < 0) return false;
  const scope = Array.isArray(row[11]) ? row[11][kanaIndex] : null;
  if (scope === 0) return true;
  if (scope === 1) return false;
  return Array.isArray(scope) && scope.includes(writtenIndex);
}

function dictionarySummaryFor(row, requestedReading = '', requestedHead = '') {
  const summaries = dictionaryReadingSummaries(row);
  if (!summaries.length) return null;
  const reading = kataToHira(requestedReading || '');
  if (reading) {
    const exact = summaries.find(
      (summary) =>
        kataToHira(summary[0]) === reading &&
        (!requestedHead || dictionaryReadingSupportsForm(row, summary[0], requestedHead)),
    );
    if (exact) return requestedHead ? [exact[0], requestedHead, exact[2]] : exact;
    return summaries.find((summary) => kataToHira(summary[0]) === reading) || summaries[0];
  }
  const forHead = requestedHead
    ? summaries.find((summary) => dictionaryReadingSupportsForm(row, summary[0], requestedHead))
    : null;
  return forHead ? [forHead[0], requestedHead, forHead[2]] : summaries[0];
}

function validDictionaryRow(row, previousSeq = -1) {
  return (
    Array.isArray(row) &&
    row.length >= 12 &&
    /^\d+$/.test(String(row[0])) &&
    Array.isArray(row[4]) &&
    Array.isArray(row[5]) &&
    Array.isArray(row[6]) &&
    Array.isArray(row[7]) &&
    Array.isArray(row[9]) &&
    Array.isArray(row[10]) &&
    Array.isArray(row[11]) &&
    row[10].length === row[6].length &&
    row[11].length === row[5].length &&
    Number(row[0]) > previousSeq
  );
}

function dictionaryRowsForForm(form) {
  if (!D.dictionaryIndex || !form) return [];
  const key = String(form);
  if (D.dictionaryCompleteForms?.has(key) && D.dictionaryByForm?.has(key)) {
    return D.dictionaryByForm.get(key);
  }
  if (!Array.isArray(D.dictionaryIndex.entries)) return [];
  const rows = [];
  for (const row of D.dictionaryIndex.entries) {
    if (row[1] === key || row[4].includes(key) || row[5].includes(key)) rows.push(row);
  }
  const core = D.dict?.[key];
  const score = (row) => {
    const [, head, , , written, kana, , , common] = row;
    const match = dictionaryCoreMatch(key, row);
    return (
      Number(match.compatible) * 32 +
      Number(match.gloss) * 16 +
      Number(match.reading) * 8 +
      Number(head === key) * 2 +
      Number(common) +
      Number(!!core?.alt && [...written, ...kana].includes(core.alt))
    );
  };
  rows.sort((left, right) => score(right) - score(left) || Number(left[0]) - Number(right[0]));
  D.dictionaryByForm.set(key, rows);
  D.dictionaryCompleteForms?.add(key);
  return rows;
}

async function ensureDictionaryRowBySeq(seq) {
  await ensureDictionaryIndex();
  const cached = dictionaryRowBySeq(seq);
  if (cached || D.dictionaryMode === 'main') return cached;
  const message = await dictionaryWorkerRequest('rowBySeq', { seq: String(seq) });
  return message.result.row ? cacheDictionaryRow(message.result.row) : null;
}

async function ensureDictionaryRowsForForm(form) {
  await ensureDictionaryIndex();
  const key = String(form || '');
  if (!key) return [];
  if (D.dictionaryCompleteForms?.has(key) || D.dictionaryMode === 'main') {
    return dictionaryRowsForForm(key);
  }
  const message = await dictionaryWorkerRequest('rowsForForm', { form: key });
  if (message.result.form !== key) throw new Error('dictionary worker returned the wrong form');
  return cacheDictionaryFormRows(key, message.result.rows);
}

async function ensureDictionaryRowsForNode(node) {
  if (!node) return [];
  if (node.seq) {
    const row = await ensureDictionaryRowBySeq(node.seq);
    return row ? [row] : [];
  }
  const rows = await ensureDictionaryRowsForForm(node.id);
  if (node.reading && rows.length) {
    const reading = kataToHira(node.reading);
    const chosen = rows.find((row) =>
      dictionaryReadingSummaries(row).some(
        (summary) =>
          kataToHira(summary[0]) === reading && dictionaryReadingSupportsForm(row, summary[0], node.id),
      ),
    );
    if (chosen) node.dictionaryResolvedSeq = String(chosen[0]);
  }
  // R · a core spelling's node carrying a reading the core does not becomes the entry that reading names (or the
  // closest), so its header, senses and Save agree once the rows are here (readingToken)
  if (!node.seq && D.dict?.[node.id] && readingAsksIndex(node.id, node.reading)) {
    const named = readingToken({ b: node.id, s: node.id, r: node.reading });
    if (named.seq) node.seq = named.seq;
  }
  return rows;
}

function dictionaryRowsFor(node) {
  if (!D.dictionaryIndex || !node) return [];
  if (node.seq) {
    const row = dictionaryRowBySeq(node.seq);
    return row ? [row] : [];
  }
  return dictionaryRowsForForm(node.id);
}

function dictionaryDetailRowsFor(node) {
  const rows = dictionaryRowsFor(node);
  if (node?.seq || !rows.length) return rows;
  const core = D.dict?.[node.id];
  const compatibleRows = core ? rows.filter((row) => dictionaryCoreMatch(node.id, row).compatible) : rows;
  if (core && !compatibleRows.length) return [];
  if (compatibleRows.length <= 1) return compatibleRows;
  const chosen =
    compatibleRows.find((row) => String(row[0]) === String(node.dictionaryResolvedSeq || '')) ||
    compatibleRows[0];
  if (chosen) node.dictionaryResolvedSeq = String(chosen[0]);
  return chosen ? [chosen] : [];
}

function dictionaryShardNumber(seq) {
  let hash = 0x811c9dc5;
  for (const character of String(seq)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash & (D.dictionaryIndex.shardCount - 1);
}

function dictionaryShardId(seq) {
  return dictionaryShardNumber(seq).toString(16).padStart(2, '0');
}

async function ensureDictionaryDetails(node) {
  await ensureDictionaryIndex();
  await ensureDictionaryRowsForNode(node);
  const rows = dictionaryDetailRowsFor(node);
  const missing = rows.filter((row) => !D.dictionaryDetails?.has(String(row[0])));
  await Promise.all([...new Set(missing.map((row) => dictionaryShardId(row[0])))].map(ensureDictionaryShard));
  return rows.map((row) => D.dictionaryDetails?.get(String(row[0]))).filter(Boolean);
}

function dictionaryDetailsFor(node) {
  return dictionaryDetailRowsFor(node)
    .map((row) => D.dictionaryDetails?.get(String(row[0])))
    .filter(Boolean);
}

function dictionaryTag(tag) {
  const pos = POS_PLAIN[tag] || POS_FAMILY.find(([family]) => family.test(tag))?.[1];
  if (pos) return tx(pos[0], pos[1]);
  const description = D.dictionaryIndex?.tags?.[tag] || tag;
  return tx(SENSE_TAG_JA[tag] || description, SENSE_TAG_EN[tag] || description);
}

function posCode(tag) {
  return POS_PLAIN[tag] || POS_FAMILY.some(([family]) => family.test(tag)) ? tag : POS_SEGMENT_CODE[tag] || tag;
}

function posLine(tags) {
  const codes = tags.map(posCode);
  const verbClass = codes.some((code) => /^v5/u.test(code)) ? 'v5' : codes.some((code) => /^v1($|-)/u.test(code)) ? 'v1'
    : codes.some((code) => /^v2/u.test(code)) ? 'v2' : codes.some((code) => /^v4/u.test(code)) ? 'v4' : null;
  const transitivity = ['vi', 'vt'].filter((code) => codes.includes(code));
  const jaTrans = transitivity.map((code) => (code === 'vi' ? '自動詞' : '他動詞')).join('・');
  const enTrans = transitivity.map((code) => (code === 'vi' ? 'intransitive' : 'transitive')).join(' and ');
  const suru = codes.some((code) => /^vs($|-)/u.test(code));
  const kuru = codes.includes('vk');
  const zuru = codes.includes('vz');
  const auxVerb = codes.includes('aux-v');
  const JA_CLASS = { v5: '五段', v1: '一段', v2: '二段', v4: '四段' };
  const EN_CLASS = { v5: 'godan', v1: 'ichidan', v2: 'nidan', v4: 'yodan' };
  const classText = verbClass
    ? S.lang === 'ja'
      ? transitivity.length
        ? `動詞（${JA_CLASS[verbClass]}・${jaTrans}${verbClass === 'v2' || verbClass === 'v4' ? '・古語' : ''}）`
        : `${JA_CLASS[verbClass]}動詞${verbClass === 'v2' || verbClass === 'v4' ? '（古語）' : ''}`
      : `${verbClass === 'v2' || verbClass === 'v4' ? 'archaic ' : ''}${EN_CLASS[verbClass]} verb${transitivity.length ? `, ${enTrans}` : ''}`
    : null;
  const suruOwn = !verbClass && transitivity.length;
  const suruText = suru
    ? S.lang === 'ja'
      ? suruOwn ? `する動詞（${jaTrans}）` : 'する動詞'
      : `suru verb${suruOwn ? `, ${enTrans}` : ''}`
    : null;
  const kuruText = kuru
    ? S.lang === 'ja'
      ? transitivity.length ? `動詞（カ変・${jaTrans}）` : 'カ変動詞'
      : `kuru verb${transitivity.length ? `, ${enTrans}` : ''}`
    : null;
  const zuruText = zuru
    ? S.lang === 'ja'
      // Hfix-2d r3 · school grammar files 信ずる・感ずる under サ変; the label names the ずる form inside the
      // one pair of parens (no nesting, no wave dash: the JA label set is kana, kanji, parens, ・)
      ? transitivity.length ? `動詞（サ変・ずる・${jaTrans}）` : '動詞（サ変・ずる）'
      : `zuru verb${transitivity.length ? `, ${enTrans}` : ''}`
    : null;
  // 〜ていく・〜てみる: an aux-v with a class is the subsidiary verb, in that class, not a 助動詞
  const auxClass = auxVerb && (verbClass || suru || kuru || zuru)
    ? S.lang === 'ja'
      ? `補助動詞（${verbClass ? JA_CLASS[verbClass] : suru ? 'サ変' : kuru ? 'カ変' : 'サ変・ずる'}）`
      : `${verbClass ? EN_CLASS[verbClass] : suru ? 'suru' : kuru ? 'kuru' : 'zuru'} subsidiary verb`
    : null;
  const pieces = [];
  let verbsEmitted = false;
  for (const code of codes) {
    if (/^v[1254]/u.test(code) || /^vs($|-)/u.test(code) || code === 'vk' || code === 'vz') {
      if (!verbsEmitted) {
        // 〜ていく・〜てみる: the subsidiary verb stands instead of the class composite
        for (const text of auxClass ? [auxClass] : [classText, suruText, kuruText, zuruText]) if (text) pieces.push(text);
        verbsEmitted = true;
      }
      continue;
    }
    if (code === 'vi' || code === 'vt') {
      if (!verbsEmitted && !classText && !suruText && !kuruText && !zuruText && !auxClass) pieces.push(dictionaryTag(code));
      continue;
    }
    if (code === 'aux-v') {
      // alone it stays 助動詞; with a class it is the auxClass composite above; beside the copula the
      // copula's own line already says it (です・だ read 助動詞（断定） once, Hfix-2d r3)
      if (!auxClass && !codes.includes('cop')) pieces.push(dictionaryTag(code));
      continue;
    }
    if (code === 'adv' && codes.includes('adv-to')) continue; // one family once: 副詞（と） / to-adverb covers it
    pieces.push(dictionaryTag(code));
  }
  return [...new Set(pieces)].join(' · ');
}

function kanjiReadingsInWord(chars, reading, word = '') {
  const hira = String(reading || '').replace(/[\u30a1-\u30f6]/gu, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
  const kata = String(reading || '').replace(/[\u3041-\u3096]/gu, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60));
  // one candidate list per kanji, built once; w is the kana the word itself writes right after the kanji
  // (hiragana only; 々, another kanji, katakana or the word's end stop the run)
  const candLists = [];
  let wordPos = 0;
  for (const c of chars) {
    const k = D.kanji[c];
    const at = word ? word.indexOf(c, wordPos) : -1;
    const w = at < 0 ? '' : /^[ぁ-ゖ]+/u.exec(word.slice(at + 1))?.[0] || '';
    if (at >= 0) wordPos = at + 1;
    const list = [];
    if (k) {
      for (const on of k.on || []) list.push({ on: true, base: on, suffix: '', w });
      for (const kun of k.kun || []) {
        const dot = kun.indexOf('.');
        list.push({ on: false, base: dot < 0 ? kun : kun.slice(0, dot), suffix: dot < 0 ? '' : kun.slice(dot + 1), w });
      }
    }
    candLists.push(list);
  }
  // the fits at a position, longest first: a parenthesised written okurigana (書く か（く）, 三つ みっ（つ）,
  // 食べ物 た（べ） from た.べる), a plain reading, then a compound's unwritten span (試合 あい)
  const fitsFor = (i, pos) => {
    const fits = [];
    for (const cand of candLists[i]) {
      const space = (cand.on ? kata : hira).slice(pos);
      if (!cand.base || !space.startsWith(cand.base)) continue;
      if (cand.suffix) {
        if (cand.w) {
          // a dotted kun asks the word to write its okurigana — exactly it or its written first part when a
          // compound cuts it; the rest of the suffix is the stem's own grammar, not something this word writes
          if (!(cand.suffix === cand.w || cand.suffix.startsWith(cand.w))) continue;
          if (!space.startsWith(cand.w, cand.base.length)) continue;
          fits.push({ display: `${cand.base}（${cand.w}）`, consume: cand.base.length + cand.w.length, rank: 0, consumedW: true });
        } else {
          // nothing written after the kanji (a compound's inside, or 々): the kun may name the whole
          // span this kanji reads here, without claiming okurigana (試合 あい, never あ（い）)
          if (!space.startsWith(cand.suffix, cand.base.length)) continue;
          fits.push({ display: cand.base + cand.suffix, consume: cand.base.length + cand.suffix.length, rank: 2 });
        }
      } else {
        fits.push({ display: cand.base, consume: cand.base.length, rank: 1 });
      }
    }
    fits.sort((a, b) => b.consume - a.consume || a.rank - b.rank);
    const seen = new Set();
    return fits.filter((fit) => !seen.has(fit.display) && (seen.add(fit.display), true));
  };
  // a dotted kun's bare stem (死人 シ・ニン, 古巣 ふる・す, 一月 ひと・つき, 見本 み・ホン): never a greedy
  // choice — it stands only when every later kanji still matches (r4: a span may not eat the next kanji's kana)
  const stemsFor = (i, pos) => {
    const stems = [];
    for (const cand of candLists[i]) {
      if (cand.on || !cand.suffix || cand.w || !cand.base) continue;
      if (hira.slice(pos).startsWith(cand.base) && !stems.some((s) => s.display === cand.base)) stems.push({ display: cand.base, consume: cand.base.length });
    }
    return stems.sort((a, b) => b.consume - a.consume);
  };
  // the move after a fit: the reading position plus, when the fit didn't itself spend it, the kana the word
  // writes between this kanji and the next (男の人: おとこ steps の before ひと). No kana, no step.
  const advance = (i, pos, f) => {
    let mid = pos + f.consume;
    const w = candLists[i][0]?.w || '';
    if (!f.consumedW && w) {
      if (!hira.startsWith(w, mid)) return -1;
      mid += w.length;
    }
    return mid;
  };
  // a path is complete only at the end of the reading, and no kanji may match after a blank one
  // (r4 review: 男の人 is not お・と, 一生 is not い, 脱出 is not だ)
  const fullFrom = (i, pos, memo) => {
    if (i >= chars.length) return pos === hira.length;
    const key = `${i}:${pos}`;
    if (!memo.has(key)) memo.set(key, [...fitsFor(i, pos), ...stemsFor(i, pos)].some((f) => {
      const mid = advance(i, pos, f);
      return mid >= 0 && fullFrom(i + 1, mid, memo);
    }));
    return memo.get(key);
  };
  const out = [];
  let pos = 0;
  let complete = !!hira;
  for (let i = 0; i < chars.length; i++) {
    const memo = new Map();
    const fits = hira ? fitsFor(i, pos) : [];
    let chosen = fits.find((f) => { const mid = advance(i, pos, f); return mid >= 0 && fullFrom(i + 1, mid, memo); });
    if (!chosen) chosen = stemsFor(i, pos).find((f) => { const mid = advance(i, pos, f); return mid >= 0 && fullFrom(i + 1, mid, memo); });
    if (chosen) pos = advance(i, pos, chosen);
    else {
      complete = false;
      if (fits[0]) pos += fits[0].consume; // no full path: the r3 greedy seat, unchanged
    }
    out.push((chosen || fits[0]) ? (chosen || fits[0]).display : '');
  }
  if (pos !== hira.length) complete = false;
  // A two-kanji word written with no kana between or after them can still be read as two dictionary
  // readings when the boundary carries rendaku or a doubled consonant (運河 うんが, 日記 にっき,
  // 切手 きって). This fallback runs only after the ordinary full path failed, and only for a word
  // that is exactly the two adjacent characters. A split must spend the whole provided reading,
  // must make a real voicing/gemination change, and must be unique; otherwise the old result stands.
  if (!complete && hira && chars.length === 2 && word === chars[0] + chars[1]) {
    const toHira = (text) => String(text || '').replace(/[\u30a1-\u30f6]/gu, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
    const toKata = (text) => String(text || '').replace(/[\u3041-\u3096]/gu, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60));
    const voiced = {
      か: 'が', き: 'ぎ', く: 'ぐ', け: 'げ', こ: 'ご',
      さ: 'ざ', し: 'じ', す: 'ず', せ: 'ぜ', そ: 'ぞ',
      た: 'だ', ち: 'ぢ', つ: 'づ', て: 'で', と: 'ど',
      は: 'ば', ひ: 'び', ふ: 'ぶ', へ: 'べ', ほ: 'ぼ',
    };
    const semiVoiced = { は: 'ぱ', ひ: 'ぴ', ふ: 'ぷ', へ: 'ぺ', ほ: 'ぽ' };
    // the consonants a っ may stand before: k/s/t/p for ち・つ, k/p for く・き (学校 がっこう, 六本 ろっぽん)
    const geminateBefore = {
      ち: 'かきくけこさしすせそたちつてとぱぴぷぺぽ',
      つ: 'かきくけこさしすせそたちつてとぱぴぷぺぽ',
      く: 'かきくけこぱぴぷぺぽ',
      き: 'かきくけこぱぴぷぺぽ',
    };
    const formsFor = (char, first) => {
      const k = D.kanji[char];
      const rows = [];
      if (!k) return rows;
      for (const on of k.on || []) {
        const normal = toHira(on);
        const forms = [{ text: normal, changed: false }];
        if (first && normal.length >= 2 && geminateBefore[normal.slice(-1)]) {
          forms.push({ text: normal.slice(0, -1) + 'っ', changed: true, last: normal.slice(-1) });
        }
        rows.push({ on: true, forms });
      }
      for (const kun of k.kun || []) {
        const dot = kun.indexOf('.');
        const base = dot < 0 ? kun : kun.slice(0, dot);
        const suffix = dot < 0 ? '' : kun.slice(dot + 1);
        const normal = toHira(base) + toHira(suffix);
        if (!normal) continue;
        const forms = [{ text: normal, changed: false }];
        if (first && !suffix && normal.length >= 2 && geminateBefore[normal.slice(-1)]) {
          forms.push({ text: normal.slice(0, -1) + 'っ', changed: true, last: normal.slice(-1) });
        }
        // a verified kun ending in .る may trade that る for っ at a t/k/s/p boundary (切手 き.る + て)
        if (first && suffix === 'る' && geminateBefore[toHira(base).slice(-1)]) {
          forms.push({ text: toHira(base) + 'っ', changed: true, last: toHira(base).slice(-1), wide: true });
        }
        rows.push({ on: false, forms });
      }
      return rows;
    };
    const splits = new Map();
    for (const a of formsFor(chars[0], true)) {
      for (const b of formsFor(chars[1], false)) {
        if (!b.forms[0]?.text) continue;
        for (const af of a.forms) {
          const bNormal = b.forms[0].text;
          const bForms = [{ text: bNormal, changed: false }];
          const head = bNormal.slice(0, 1);
          if (voiced[head]) bForms.push({ text: voiced[head] + bNormal.slice(1), changed: true });
          if (semiVoiced[head]) bForms.push({ text: semiVoiced[head] + bNormal.slice(1), changed: true });
          for (const bf of bForms) {
            if (!af.text || !bf.text || af.text + bf.text !== hira) continue;
            if (!af.changed && !bf.changed) continue;
            if (af.last && !(af.wide ? geminateBefore['ち'] : geminateBefore[af.last]).includes(bf.text.slice(0, 1))) continue;
            const pair = [a.on ? toKata(af.text) : toHira(af.text), b.on ? toKata(bf.text) : toHira(bf.text)];
            splits.set(pair.join('\u0000'), pair);
          }
        }
      }
    }
    if (splits.size === 1) return [...splits.values()][0];
  }
  return out;
}

/** 常用まで on one token's pairs: a pair holding a kanji beyond jōyō (a mark takes the kanji before it) is set in its
 * reading. The kanji it sets in kana go into `changed` when one is given (the dial's note, joyoDialChanges). */
function joyoPairs(pairs, changed = null) {
  let before = '';
  return pairs.map((pair) => {
    const rare = [];
    for (const ch of pair.t) {
      const mark = JOYO_MARKS.test(ch);
      if (beyondJoyo(mark ? before : ch)) rare.push(mark ? before : ch);
      if (!mark) before = ch;
    }
    if (!pair.r || !rare.length) return pair;
    for (const ch of rare) changed?.add(ch);
    return { t: pair.r };
  });
}

/** The kanji 常用まで sets in kana in this text, each once, in reading order (origin/claude/corridor-live-verify, dialNote). */
function joyoDialChanges(tokens) {
  const changed = new Set();
  for (const token of tokens || []) if (token.f) joyoPairs(token.f, changed);
  return [...changed];
}

function displayPairs(token) {
  const mode = S.dials.kanji;
  // Reading annotations never own the printed spelling. Reject a stale
  // alignment as a unit, even where only the final character has changed.
  // The fallback is the literal token, without an inferred reading.
  if (typeof token.s === 'string' && (!Array.isArray(token.f) || !token.f.length ||
      token.f.some(pair => typeof pair?.t !== 'string') || token.f.map(pair => pair.t).join('') !== token.s)) {
    return [{ t: mode === 2 && !token.f && token.r ? token.r : token.s }];
  }
  if (mode === 0) return token.f;
  if (mode === 2) {
    // all-kana converts KANJI runs to their readings and leaves kana runs
    // as written — flattening the whole token to its hiragana reading
    // rewrote katakana loanwords and proper nouns (みなみあふりか…),
    // misteaching standard orthography (P2, full-instrument review)
    if (!token.f) return [{ t: token.r || token.s }];
    return token.f.map((pair) => (pair.r ? { t: pair.r } : pair));
  }
  return joyoPairs(token.f);
}

function inlineWordReading(anchor, reading) {
  const ruby = anchor.querySelector('ruby');
  if (ruby) {
    const hidden = [...ruby.querySelectorAll('rt.hidden-rt')];
    hidden.forEach(rt => setTouchReadingShown(rt, true));
    return () => hidden.forEach(rt => setTouchReadingShown(rt, false));
  }
  const children = [...anchor.childNodes];
  const row = el('ruby');
  row.dataset.r = reading; // the reader's floating reading paints this value
  row.append(...children);
  row.append(el('rt', null, reading));
  anchor.append(row);
  return () => { if (row.parentNode === anchor) row.replaceWith(...children); };
}

function inlineGlossLine(text, waiting = false) {
  const line = el('span', 'tok-en');
  line.append(el('span', 'tok-en-text'));
  setGlossLine(line, text, waiting);
  return line;
}

function inlineWordGloss(anchor, english, pending = null, text = '', context = {}) {
  if (!pending) return seatGlossRow(anchor, inlineGlossLine(english));
  const { token } = pending;
  const door = pending.doorOf();
  const lead = (choice) => {
    if (!choice || choice.need) return english;
    const record = japaneseLookupRecord(text, { ...context, sense: choice });
    return (record && boxLeadGloss(record)) || english;
  };
  // The sense may have arrived since the lookup recorded pending.ready.
  const choice = senseChoice(token, door);
  if (!choice?.need || SENSE_GAVE_UP.has(token)) return seatGlossRow(anchor, inlineGlossLine(lead(choice)));
  const line = inlineGlossLine('', true);
  const cleanup = seatGlossRow(anchor, line);
  const after = (failed) => {
    if (!line.isConnected || !anchor.contains(line)) return;
    const current = senseChoice(token, door);
    if (current?.need && !failed && !SENSE_GAVE_UP.has(token)) return;
    const found = lead(current);
    setGlossLine(line, found);
    if (found) seatInlineGloss(line);
  };
  ensureSense(token, door).then(() => after(false), () => after(true));
  return cleanup;
}

function inlineTokenGloss(anchor, token) {
  return seatGlossRow(anchor, tokenGlossLine(token));
}

function tokenGlossLine(token, painted = null) {
  const reading = readyTokenReading(token);
  const sensing = () => !SENSE_GAVE_UP.has(token) && !!senseChoice(token, readingTokenEntry(token))?.need;
  const settled = !reading && !sensing();
  const line = inlineGlossLine(settled ? readerTokenLead(token) : '', !settled);
  if (settled) return line;
  Promise.resolve(reading).then(() => ensureSense(token, readingTokenEntry(token))).catch(() => {}).then(() => {
    if (!line.isConnected) return;
    // what the box leads with now: the sense's gloss, or (a sense that cannot be had) the word's own meaning, as the box
    const found = readerTokenLead(token);
    setGlossLine(line, found);
    if (found) { seatInlineGloss(line); painted?.(line); }
  });
  return line;
}

function readingLine(rt) {
  // the block whose lines the word stands in: past every inline box, and past a block that is itself the inside of an
  // inline box (the reader's word is an inline-flex door around a block row: its line is the paragraph's)
  const inlineLevel = (node) => !!node && /^inline|^ruby|^contents$/.test(getComputedStyle(node).display);
  let block = rt.parentElement;
  while (block && block !== document.body && (inlineLevel(block) || inlineLevel(block.parentElement))) block = block.parentElement;
  if (!block) return null;
  const box = block.getBoundingClientRect(), cs = getComputedStyle(block);
  return { left: box.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft),
    right: box.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight), block };
}

function japaneseLookupRecord(text, { reading = '', pos = '', sense = null, after = '', before = '' } = {}) {
  // R3 · the sense its text uses (senseChoice): an expression read whole (んだ, いけない), a name, another entry read
  // alike (もの the noun), or a sense of its own entry — its glosses first (senseRecord)
  if (sense?.door) {
    const door = sense.door;
    if (door.senseName) return senseRecord(null, door.sense);
    const rec = lookup(door.b, door.seq, door.r);
    return rec ? { ...senseRecord(rec, door.sense), head: door.b, r: door.r } : null;
  }
  const own = japaneseLookupEntryRecord(text, { reading, pos, after, before });
  if (!sense?.seq) return own;
  if (own?.seq ? String(own.seq) === sense.seq : senseIsQuick({ b: text, s: text, r: reading }, sense.seq)) return senseRecord(own, sense);
  return senseRecord(lookup(text, sense.seq, reading), sense);
}

/** M12 · the prose door's one resolver (John, 2026-12-20: "this type of things needs to aply APP WIDE in a broad and
 * first princiels sense"). A word its caller holds as a token (a reading or a part of speech: the reader's doors) is
 * looked up as given, its stored form. Printed prose carries neither, and falls back in this order:
 *   the inflected word in front of the reader, when the kana after the tapped text finish it and the exact entry is
 *     another part of speech (受け|て|いる: 受ける, never the noun 受け "popularity"; 出し|かね|ません: 出す, never
 *     出し "soup stock"; 対|して: 対する), and a kana piece the segmenter cut from its kanji is that kanji's word
 *     (近づ|き|ました: 近づく, never 来る; 聞|こ|えない: 聞こえる);
 *   the exact spelling, as before;
 *   a kana spelling the dictionary holds as a reading (たべる: 食べる; め: 目), unless the kana is a word's ending
 *     (話し|ます is no 升);
 *   the search's own de-inflection of the text (dictionaryInflectionCandidates);
 *   none: the caller opens a lone kanji's page or says there is no entry (openJapaneseLookup).
 * A particle, an ending, or a verb or adjective already in its dictionary form never starts another inflected word
 * (羽|の|ない is no 乗る; 多い|ため is no 多く), nor does a word turn into a shorter one (しかし|たいてい is no しか).
 * Every step reads rows already at hand (ensureJapaneseLookupRows). */
function japaneseLookupEntryRecord(text, { reading = '', pos = '', after = '', before = '' } = {}) {
  const printed = !reading && !pos;
  const whole = printed ? japaneseLookupCutRecord(text, before, after) : null;
  if (whole) return whole;
  const inflected = printed && after && !japaneseLookupWhole(text) ? japaneseLookupInflections(text, after) : [];
  // a rare entry never displaces the exact one (話し|まし|た keeps まし, never the archaic まする)
  const common = japaneseLookupFormsRecord(inflected.filter((form) => [...form].length >= [...text].length), { rare: false });
  if (common) return common;
  const own = japaneseLookupSpellingRecord(text, { reading, pos });
  if (own || !printed) return own;
  const ending = /^\p{Script=Hiragana}/u.test(text) && (!!before || japaneseLookupEndings().has(text));
  return japaneseLookupFormsRecord(inflected) || (!ending && japaneseLookupKanaRecord(text)) ||
    japaneseLookupFormsRecord(japaneseLookupInflections(text));
}

/** A kana piece the segmenter cut from the kanji before it (聞|こ|えない, 呼|ば|れる): the word it is part of, a form
 * that keeps the piece (話|し|ます: 話す, never 話る; 引|い|て: 引く), never a particle (読め|ば, 気|が: ば and し
 * straight after a kanji are a verb's) nor a suru noun (説明|し|て: する, by its own step). */
function japaneseLookupCutPiece(text, before = '') {
  return /^\p{Script=Hiragana}+$/u.test(text) && JAPANESE_LOOKUP_CUT.test(before) && !japaneseLookupWhole(text) &&
    (!PARTICLE_BY_SURFACE[text] || ((text === 'ば' || text === 'し') && /\p{Script=Han}$/u.test(before)));
}
function japaneseLookupCutRecord(text, before = '', after = '') {
  if (!japaneseLookupCutPiece(text, before)) return null;
  const kana = text.charAt(0);
  const keeps = (form) => {
    const last = form.slice(-1);
    return form.includes(text) || last === kana || !!GODAN_ROW[last]?.includes(kana) || !!LEMMA_ONBIN[last]?.includes(kana) ||
      (kana === 'っ' && /(?:行|い)く$/u.test(form));
  };
  return japaneseLookupFormsRecord(japaneseLookupInflections(before + text, after)
    .filter((form) => !form.endsWith('する') && keeps(form)), { rare: false });
}

/** A text that never starts another inflected word: a particle, an ending, the copula, or a verb or adjective already
 * in its dictionary form. */
function japaneseLookupWhole(text) {
  return japaneseLookupParticles().has(text) || japaneseLookupEndings().has(text) || JAPANESE_LOOKUP_COPULA.has(text) ||
    JAPANESE_LOOKUP_INFLECTING.test(D.dict?.[text]?.p || '');
}

/** The first of these dictionary forms whose entry says what it means, by its spelling or as the reading of a word
 * written with that ending (かぐ: 嗅ぐ, never 家具; never an ending's: ます is no 増す), a common word before a rare
 * one (対|して: 対する, not 対す). */
function japaneseLookupFormsRecord(forms, { rare: rareToo = true } = {}) {
  let rare = null;
  for (const form of forms) {
    const record = japaneseLookupSpellingRecord(form) ||
      (!japaneseLookupEndings().has(form) && japaneseLookupKanaRecord(form, { ending: true }));
    if (!record?.m?.length) continue;
    if (!record.seq || dictionaryRowBySeq(record.seq)?.[8]) return record;
    rare ||= record;
  }
  return rareToo ? rare : null;
}

/** The dictionary forms the text makes with the kana after it, the longest run first: the run itself when it is a
 * dictionary form (開|ける), then the search's de-inflection of it, a form still carrying a helper after its て
 * (ついている) after the plain verb (つく). Only the tapped word's own forms: a helper verb the ending names (かねる in
 * 出しかねません) is its own door, unless it is what was tapped. A noun followed by する's forms is that suru verb or
 * the noun itself (接続|される is 接続, never 接続る, a spelling of 繋がる), and する's own stems are する (説明|さ|せる). */
function japaneseLookupInflections(text, after = '') {
  const own = String(text || '');
  const lead = kataToHira(own).charAt(0);
  const kanji = /\p{Script=Han}/u.test(own);
  const helpers = japaneseLookupHelperVerbs();
  const chained = (form) => japaneseLookupChains().some((end) => form.length > end.length && form.endsWith(end));
  const forms = [];
  const add = (form) => {
    if (form !== own && !forms.includes(form) && (form.startsWith(lead) || !helpers.has(form))) forms.push(form);
  };
  // a form that keeps a kanji stem whole first (立て|ながら: 立てる, not 立つ; a kana stem may be a sound change: おい|て is
  // 置く), then a graded word, as the search ranks it (jlptRank: 行|って is 行く before 行う)
  const keeps = (form) => kanji && form.includes(own);
  const tails = after ? [...after].map((_, at, all) => all.slice(0, all.length - at).join('')) : [''];
  for (const tail of tails) {
    if (/[うくぐすつぬぶむるい]$/u.test(tail)) add(own + tail);
    const found = dictionaryInflectionCandidates(own + tail)
      .map((form, at) => ({ form, rank: chained(form) * 18 + !keeps(form) * 9 + jlptRank(D.dict?.[form]?.jlpt), at }))
      .sort((a, b) => a.rank - b.rank || a.at - b.at);
    for (const { form } of found) add(form);
  }
  if (/\p{Script=Han}$/u.test(own) && forms.includes(`${own}する`)) return [`${own}する`];
  if (JAPANESE_LOOKUP_SURU_STEMS.has(own) && forms.includes('する')) return ['する', ...forms.filter((form) => form !== 'する')].slice(0, 24);
  return forms.slice(0, 24);
}

/** The kana after a prose word that may finish it (受け|て|いる), from the segments that follow it; none when a
 * particle starts the next phrase (気|が|つかない: 気, never 気がつく). し and ば after a stem are する's and the
 * conditional's (対|し|て, 行|け|ば). */
function japaneseLookupAfter(segments, at) {
  let tail = '';
  for (let next = at + 1; next < segments.length && /^\p{Script=Hiragana}+$/u.test(segments[next]); next += 1) {
    if (next === at + 1 && japaneseLookupParticles().has(segments[next])) break;
    tail += segments[next];
  }
  return [...tail].slice(0, 10).join('');
}

let JAPANESE_LOOKUP_ENDINGS = null;
let JAPANESE_LOOKUP_HELPERS = null;
let JAPANESE_LOOKUP_CHAINS = null;
let JAPANESE_LOOKUP_PARTICLES = null;
/** The endings the search's rules take off a printed word (ます, た, ない, ている…): never a word of their own. */
function japaneseLookupEndings() {
  return JAPANESE_LOOKUP_ENDINGS || (JAPANESE_LOOKUP_ENDINGS = new Set(INFLECTION_RULES
    .filter(([ending, , kinds]) => ending && kinds.split(' ').includes('any')).map(([ending]) => ending)));
}
function japaneseLookupHelperVerbs() {
  return JAPANESE_LOOKUP_HELPERS || (JAPANESE_LOOKUP_HELPERS = new Set(INFLECTION_RULES
    .filter((rule) => rule[4] === 'aux').map(([ending]) => ending)));
}
/** A helper after a verb's て (ている, ておく, てしまう…), as the rules name them. */
function japaneseLookupChains() {
  return JAPANESE_LOOKUP_CHAINS || (JAPANESE_LOOKUP_CHAINS = [...new Set(INFLECTION_RULES
    .filter(([ending, , , made]) => made === 'te' && [...ending].length >= 3).map(([ending]) => ending))]);
}
/** The particles the app teaches (PARTICLES), less し and ば, which after a stem belong to the verb, and the other
 * common ones (ずつ, だけ, しか, さえ…). */
function japaneseLookupParticles() {
  return JAPANESE_LOOKUP_PARTICLES || (JAPANESE_LOOKUP_PARTICLES = new Set([...Object.keys(PARTICLE_BY_SURFACE)
    .filter((particle) => particle !== 'し' && particle !== 'ば'), 'ずつ', 'だけ', 'しか', 'さえ', 'こそ', 'ほど', 'くらい', 'ぐらい',
  'など', 'ばかり', 'でも', 'とか', 'けど', 'けれど', 'けれども', 'ので', 'のに']));
}
/** The copula's pieces (だ|った is no 抱く). */
const JAPANESE_LOOKUP_COPULA = new Set(['だ', 'だっ', 'です', 'でし', 'でしょ', 'じゃ']);
/** The word's earlier pieces end at its kanji, or a kana or two after it (聞|こ|えない, 近づ|き|ました). */
const JAPANESE_LOOKUP_CUT = /\p{Script=Han}\p{Script=Hiragana}{0,2}$/u;
/** する's stems: after a noun, さ|れる, し|て and せ|ず are する. */
const JAPANESE_LOOKUP_SURU_STEMS = new Set(['さ', 'し', 'せ']);
/** A core entry's part of speech that inflects: the word is already in its dictionary form (多い, 受ける). */
const JAPANESE_LOOKUP_INFLECTING = /\b(?:godan|ichidan|kuru) verb\b|\bi-adjective\b|\badj-ix\b|\bv5aru\b|\bv1-s\b/u;

/** A kana spelling the dictionary lists only as a reading (たべる of 食べる, め of 目): the entry a learner means, as the
 * search ranks it (jlptRank: the graded word first), then a common one, then the dictionary's own order. */
function japaneseLookupKanaRecord(text, { ending = false } = {}) {
  if (!/^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(String(text || ''))) return null;
  const rows = dictionaryRowsForForm(text).filter((row) => row[5].includes(text) &&
    (!ending || row[4].some((written) => written.endsWith(text.slice(-1)))));
  if (!rows.length) return null;
  const rank = (row) => jlptRank(D.dict?.[row[1]]?.jlpt) * 2 + (row[8] ? 0 : 1);
  const row = rows.reduce((best, next) => (rank(next) < rank(best) ? next : best));
  return lookup(row[1], row[0], text);
}

/** The rows every step of the prose door reads (japaneseLookupEntryRecord), fetched before the door answers. */
async function ensureJapaneseLookupRows(text, context = {}) {
  await ensureDictionaryRowsForForm(text);
  if (context.reading || context.pos) return;
  const forms = new Set(context.after && !japaneseLookupWhole(text) ? japaneseLookupInflections(text, context.after) : []);
  if (japaneseLookupCutPiece(text, context.before)) {
    for (const form of japaneseLookupInflections(context.before + text, context.after)) forms.add(form);
  }
  if (forms.size || !japaneseLookupSpellingRecord(text)) for (const form of japaneseLookupInflections(text)) forms.add(form);
  await Promise.all([...forms].map((form) => ensureDictionaryRowsForForm(form).catch(() => [])));
}

/** M6 · the dictionary form of a word handed over as it stands on a card (the SRS Study Room's Make a card and Unknown
 * send 聞い of 聞いて, no headword): the word the prose door opens for it (japaneseLookupRecord), read as printed text
 * with the kana after it in the sentence it came from, as appendJapaneseLookup reads them (japaneseLookupAfter). A
 * reading that came with it must be one that word takes (lemmaTakesForm: きい is 聞く's). Null when none is found. */
async function japaneseLookupDictionaryForm(surface, { reading = '', sentence = '' } = {}) {
  const text = String(surface || '').trim();
  if (!text) return null;
  const at = String(sentence || '').indexOf(text);
  const rest = at >= 0 ? String(sentence).slice(at + text.length) : '';
  const segmenter = rest && typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ja', { granularity: 'word' }) : null;
  const segments = segmenter ? [...segmenter.segment(rest)].map((part) => part.segment)
    : rest.split(/([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+)/u).filter(Boolean);
  const around = { after: japaneseLookupAfter(segments, -1) };
  await ensureJapaneseLookupRows(text, around).catch(() => {});
  const record = japaneseLookupRecord(text, around);
  if (!record?.head) return null;
  // the room may send the reading of the whole phrase the form stands in (きいて, for 聞い of 聞いて): the kana that follow
  // the form in the sentence are not part of its own reading
  const spoken = kataToHira(String(reading || ''));
  const readings = [spoken];
  for (let n = 1; n < spoken.length && n <= rest.length; n += 1) {
    if (spoken.endsWith(kataToHira(rest.slice(0, n)))) readings.push(spoken.slice(0, -n));
  }
  if (spoken && !readings.some((one) => lemmaTakesForm(record.r, one))) return null;
  return record;
}

/** M6 · the core headword of a word whose dictionary form is known: every word of the SRS Study Room's passages carries
 * its own (読む of 読ん, 無い of なく), so nothing is guessed. `reading` is the form's (よん) or its dictionary form's (よむ);
 * it tells apart the words one spelling has (入っ read はいっ is はいる, never いる). Of the spellings the core has for the
 * word, the headword is the one on the card (超える, for 越える), else one in kana for a form in kana (ない of なく, する of
 * し), else the lemma. A word the core reads another way (入る, はいる) goes by its entry's number. Null when the core has
 * none (つ of 三つ): it is never another word that sounds the same. */
async function dictionaryFormHeadword(surface, lemma, reading = '') {
  const text = String(surface || '').trim(), base = String(lemma || '').trim();
  if (!text || !base) return null;
  const core = D.dict || {}, itself = core[text];
  const hira = (kana) => kataToHira(String(kana || '')), spoken = hira(reading), inKana = READER_KANA.test(text);
  // a word inflects by its own last kana (読む, never 素), and the form may come with its ending (きた, はいった)
  const takes = (word, kana) => !spoken || hira(kana) === spoken || (hira(word).slice(-1) === hira(kana).slice(-1) &&
    [...spoken].some((_, n, all) => lemmaTakesForm(kana, all.slice(0, n + 1).join(''), '', word)));
  const nearest = (words) => (words.includes(text) ? text : words.find((word) => READER_KANA.test(word) === inKana) || words[0]);
  const own = Object.keys(core).filter((word) => word === base || core[word].alt === base);
  // the card's own spelling is a headword when it does not inflect the lemma; one in kana may be another word's (いる of
  // 居る is not 要る), so it must inflect by itself and name no other
  const stands = (readings) => !!itself && !itself.alt && hira(itself.r) === spoken && (JAPANESE_LOOKUP_INFLECTING.test(itself.p || '') ||
    /^[\p{Script=Katakana}ー]+$/u.test(text) || (!inKana && readings.some((kana) => hira(kana) === spoken)));
  if (stands([base, ...own.map((word) => core[word].r)])) return { head: text, r: itself.r };
  const fit = own.filter((word) => takes(word, core[word].r));
  if (fit.length) { const head = nearest(fit); return { head, r: core[head].r }; }
  // a lemma in kana is a word written so: never the entry of a kanji read alike (て is not 手)
  const rows = (await ensureDictionaryRowsForForm(base)).filter((row) => !READER_KANA.test(base) || row[1] === base)
    .flatMap((row) => row[5].filter((kana, k) => readerReadingFits(row, k, base) && takes(base, kana)).map((kana) => ({ row, kana })))
    .sort((one, other) => Number(hira(other.kana) === spoken) - Number(hira(one.kana) === spoken));
  if (stands(rows.map(({ kana }) => kana))) return { head: text, r: itself.r };
  const spelled = rows.flatMap(({ row, kana }) => [...row[4], ...row[5]].filter((word) =>
    hira(core[word]?.r) === hira(kana) && dictionaryCoreMatch(word, row).compatible));
  if (spelled.length) { const head = nearest(spelled); return { head, r: core[head].r }; }
  return core[base] && rows.length ? { head: base, r: rows[0].kana, seq: String(rows[0].row[0]) } : null;
}

function japaneseLookupSpellingRecord(text, { reading = '', pos = '' } = {}) {
  const wanted = kataToHira(String(reading || ''));
  const fits = (value) => !wanted || kataToHira(String(value || '')) === wanted;
  if (D.dict[text] && fits(D.dict[text].r)) return lookup(text);
  const helper = LOOKUP_HELPER_POS.has(pos);
  const rows = dictionaryRowsForForm(text);
  const row = rows.find((candidate) => (candidate[1] === text || (!helper && candidate[4].includes(text))) &&
    (!wanted || dictionaryReadingSummaries(candidate).some((summary) =>
      fits(summary[0]) && dictionaryReadingSupportsForm(candidate, summary[0], text))));
  if (row) return lookup(text, row[0], wanted ? reading : '');
  if (rows.length) return null;
  const kept = lookup(text);
  return kept && fits(kept.r) ? kept : null;
}

function lookupBlockWords(block) {
  return [...block.querySelectorAll('.japanese-lookup-word')].filter(word => word.closest('[data-lookup-block]') === block);
}

function japaneseLookupHelpId() {
  let help = document.getElementById('japanese-lookup-help');
  if (!help) {
    help = el('span');
    help.id = 'japanese-lookup-help';
    help.hidden = true;
    document.body.append(help);
  }
  // G5 · Shift+F10 is a hold: it keeps the word and opens its strip, and the help says so
  help.textContent = tx('←→: 語を選ぶ · Enter: ひらく · Shift+F10: 保存とほかの操作', '←/→: choose a word · Enter: open · Shift+F10: save and more');
  return help.id;
}

function lookupOccurrence(word) {
  const item = word.dataset.lookupItem, block = word.closest('[data-lookup-block]');
  if (!item || !block) return null;
  const twins = lookupItemBlocks(item).filter(other => other.textContent === block.textContent);
  return { item, text: word.dataset.lookupText, blockText: block.textContent, block: twins.indexOf(block),
    word: lookupBlockWords(block).indexOf(word) };
}

function lookupItemBlocks(item) {
  const words = [...document.querySelectorAll('[data-lookup-item]')].filter(word => word.dataset.lookupItem === item);
  return [...new Set(words.map(word => word.closest('[data-lookup-block]')).filter(Boolean))];
}

function annotationPieceReadings(piece, tokenReadings = []) {
  const out = new Set(tokenReadings);
  if (D.dict?.[piece]?.r) out.add(annotationKana(D.dict[piece].r));
  if ([...piece].length === 1) {
    const k = D.kanji?.[piece];
    for (const name of D.annotationNameReadings?.[piece] || []) out.add(annotationKana(name));
    for (const on of k?.on || []) out.add(annotationKana(on));
    for (const kun of k?.kun || []) {
      const bare = String(kun).replace(/-/gu, '');
      out.add(annotationKana(bare.replace(/\./gu, '')));
      out.add(annotationKana(bare.split('.')[0]));
    }
    for (const reading of ANNOTATION_DIGITS[piece.replace(/[０-９]/u, ch => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))] || []) out.add(reading);
    if (/^[\p{Script=Hiragana}\p{Script=Katakana}ー]$/u.test(piece)) out.add(annotationKana(piece));
  }
  out.delete('');
  return out;
}

function annotationReadsAs(text, end, wanted, tokenReadings, wordStarts) {
  if (!wanted) return false;
  const chars = [...text.slice(Math.max(0, end - 32), end)];
  let first = chars.length;
  while (first > 0 && /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々〆ヶ0-9０-９]/u.test(chars[first - 1])) first--;
  const run = chars.slice(first);
  const offsets = [end];
  for (let i = run.length - 1; i >= 0; i--) offsets.unshift(offsets[0] - run[i].length);
  const reach = Array.from({ length: run.length + 1 }, () => new Set());
  reach[run.length].add(wanted.length);
  for (let i = run.length - 1; i >= 0; i--) {
    for (let k = i + 1; k <= run.length; k++) {
      if (!reach[k].size) continue;
      const own = (tokenReadings.get(offsets[i]) || []).filter(([stop]) => stop === offsets[k]).map(([, reading]) => reading);
      for (const reading of annotationPieceReadings(run.slice(i, k).join(''), own)) {
        for (const at of reach[k]) if (at >= reading.length && wanted.slice(at - reading.length, at) === reading) reach[i].add(at - reading.length);
      }
    }
    if (reach[i].has(0) && (wordStarts ? wordStarts.has(offsets[i]) : i === 0)) return true;
  }
  return false;
}

function phoneticAnnotationCandidates(text) {
  return [...String(text).matchAll(/([\p{Script=Han}々〆ヶ][\p{Script=Hiragana}\p{Script=Katakana}ー]*)[（(]([\p{Script=Hiragana}\p{Script=Katakana}ー・\s]+)[）)]/gu)]
    // A split kana ending alone cannot prove the reading of the preceding kanji.
    .filter(match => !annotationKana(match[1]).endsWith(annotationKana(match[2])))
    .map(match => [match.index + match[1].length, match.index + match[0].length, match[2]]);
}

function phoneticAnnotationRanges(text, tokens = null) {
  const source = String(text);
  const matches = phoneticAnnotationCandidates(source);
  if (!matches.length) return [];
  const tokenReadings = new Map();
  let wordStarts = null;
  if (tokens) {
    wordStarts = new Set();
    let at = 0;
    for (const token of tokens) {
      const s = String(token.s || '');
      const reading = token.r || (/^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(s) ? s : '');
      if (reading) tokenReadings.set(at, [...(tokenReadings.get(at) || []), [at + s.length, annotationKana(reading)]]);
      wordStarts.add(at);
      at += s.length;
    }
  } else if (typeof Intl.Segmenter === 'function') {
    wordStarts = new Set([...new Intl.Segmenter('ja', { granularity: 'word' }).segment(source)].map(part => part.index));
  }
  return matches
    .filter(([open, , inner]) => annotationReadsAs(source, open, annotationKana(inner), tokenReadings, wordStarts))
    .map(([open, close]) => [open, close]);
}

function phoneticAnnotationIndices(tokens) {
  const ranges = phoneticAnnotationRanges(tokens.map(token => token.s).join(''), tokens);
  const marked = new Set();
  let offset = 0;
  tokens.forEach((token, index) => {
    if (ranges.some(([start, end]) => offset >= start && offset < end)) marked.add(index);
    offset += token.s.length;
  });
  return marked;
}

function appendJapaneseLookup(container, text, context = {}) {
  // `whole`: the caller knows the text is one word (市場調査), and one door opens it
  const segmenter = !context.whole && typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ja', { granularity: 'word' }) : null;
  const segments = context.whole ? [String(text)] : segmenter ? [...segmenter.segment(String(text))].map(part => part.segment)
    : String(text).split(/([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+)/u);
  // Q · one door per segment, as before; the segments of one word (jaGroupSegments) share a no-break span, so a line
  // never ends inside a word (挑|ん|だ, 正|倉|院) or a number (２０２６); a word too long for a short line (over 12
  // characters) keeps its doors' own breaks
  const groups = segmenter ? jaGroupSegments(segments.filter(Boolean)) : segments.map((segment) => [segment]);
  const wrapper = el('span', 'japanese-lookup-text');
  wrapper.dataset.japaneseLookup = 'true';
  // A caller whose block is split across several calls (a prompt around its underlined
  // target) names it, so the block still keeps exactly one Tab stop.
  const block = context.block || (container.dataset ? container : wrapper);
  block.dataset.lookupBlock = 'true';
  const help = japaneseLookupHelpId();
  // G3 · a phonetic parenthetical (a name's reading set after it) is not a door; when the name readings are not loaded
  // yet and the text may hold one, the prose waits for them (waitForLookupNameReadings)
  const annotations = phoneticAnnotationRanges(text);
  if (!D.annotationNameReadings && phoneticAnnotationCandidates(text).length > annotations.length) {
    waitForLookupNameReadings(wrapper, text, context, block);
    container.append(wrapper);
    return wrapper;
  }
  // the groups hold the same segments in the same order (jaGroupSegments mends and splits only within them), so the
  // offset of each segment is its place in the text
  let offset = 0;
  const inOrder = groups.flat();
  let groupStart = 0;
  for (const group of groups) {
    const first = groupStart;
    groupStart += group.length;
    // a number or a Latin word set as text is one unit too (full-width digits otherwise break between them: ２０|２６)
    const whole = group.length > 1 || /^[0-9０-９A-Za-zＡ-Ｚａ-ｚ.．,，%％]{2,}$/u.test(group[0]);
    const unit = whole && [...group.join('')].length <= 12 ? el('span', 'ja-unit') : null;
    // a line may end between two words: WebKit offers no break between two no-break spans side by side (Guided's lede
    // ran 考え方をひらき、 off the phone), so a <wbr> stands between the words
    if (wrapper.lastChild && !/^\s/u.test(group[0]) && !/[ \u00a0]$/u.test(wrapper.lastChild.textContent || '')) wrapper.append(document.createElement('wbr'));
    if (unit) wrapper.append(unit);
    const place = (node, segment) => {
      if (unit) unit.append(node);
      else if (context.kinsoku) placeKinsoku(wrapper, node, segment);
      else wrapper.append(node);
    };
    for (const [at, segment] of group.entries()) {
      const annotation = annotations.some(([start, end]) => offset >= start && offset < end);
      offset += segment.length;
      if (annotation || !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(segment)) {
        place(document.createTextNode(segment), segment);
        continue;
      }
      // M12 · what stands around the word in its text: the word's own earlier pieces, and the kana after it, so the door
      // can open the inflected word in front of the reader (受け|て|いる: 受ける; japaneseLookupEntryRecord)
      const around = { ...context, before: group.slice(0, at).join(''), after: japaneseLookupAfter(inOrder, first + at) };
      // The visible word is its own accessible name; the shared help says what it does. G3 · a word is a span, not a
      // button: the paragraph is one VoiceOver stop, and its words rove (installProseWordRoving, below)
      const word = el('span', 'japanese-lookup-word', segment);
      word.lang = 'ja';
      word.dataset.lookupText = segment;
      if (context.itemId) word.dataset.lookupItem = context.itemId;
      word.setAttribute('aria-describedby', help);
      word.setAttribute('aria-haspopup', 'dialog');
      word.addEventListener('click', event => {
        event.stopPropagation();
        if (diveFromMini(word, event)) return;
        void openJapaneseLookup(word, segment, around);
      });
      word.addEventListener('keydown', event => lookupWordKey(event, word));
      word.addEventListener('focus', () => setLookupStop(word));
      let menuRecord = null;
      const occurrence = () => context.itemId ? lookupOccurrence(word) : null;
      let menuOccurrence = null;
      const current = () => word.isConnected ? word : menuOccurrence && findLookupOccurrence(menuOccurrence);
      const entry = () => menuRecord ? { t: 'word', id: menuRecord.head || segment, ...(menuRecord.seq ? { seq: menuRecord.seq, reading: menuRecord.r } : {}) }
        : [...segment].length === 1 && D.kanji[segment] ? { t: 'kanji', id: segment } : null;
      wireReaderWordMenu(word, {
        target: { kind: 'word', id: segment }, label: segment, copyText: segment,
        prepare: async () => {
          menuOccurrence = occurrence();
          if (context.beforeOpen && !(await context.admit?.())) return false;
          await ensureJapaneseLookupRows(segment, around).catch(() => {});
          menuRecord = context.kanjiOnly ? null : japaneseLookupRecord(segment, around);
        },
        resolveAnchor: current,
        get entryAvailable() { return !!entry(); },
        // a lone kanji's door keeps the kanji, as its slip does
        save: () => context.kanjiOnly ? { g: null, held: false, node: entry(), state: wordCaptureState(entry()), identityHeld: false } : wordSaveFacts({ s: segment, b: menuRecord?.head || segment, r: menuRecord?.r || '', c: !!menuRecord,
          ...(menuRecord?.seq ? { seq: menuRecord.seq } : {}) }, { record: menuRecord }),
        quickLook: () => { const anchor = current(); if (anchor) void openJapaneseLookup(anchor, segment, around); },
        openEntry: async mode => {
          if (!entry() || (context.beforeOpen && !(await context.beforeOpen()))) return;
          const node = entry(), anchor = current();
          if (node && anchor) go(node, { invoker: anchor, instant: mode === 'keyboard' });
        },
      });
      place(word, segment);
    }
  }
  container.append(wrapper);
  installProseWordRoving(block, '.japanese-lookup-word');
  // A fragment or underlined assessment target may not be inside its named block yet.
  // Retire these newly created words directly; insertion order must not expose word controls.
  for (const word of wrapper.querySelectorAll('.japanese-lookup-word')) proseWordRovers.get(block).retire(word);
  return wrapper;
}

function inlineGloss(rec) {
  if (!rec?.m?.length) return null;
  const meanings = learnerGlosses(rec.head, rec, D.dict);
  const candidates = meanings
    .slice(0, 3)
    .map((s) => s.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (!candidates.length) return meanings[0];
  // THE FIRST SENSE WINS. JMdict orders senses by importance; picking the
  // shortest string across senses surfaced tag-stripped minor senses as THE
  // meaning — 半島 glossed "Korea" instead of "peninsula" (operator, on a
  // real phone, 2026-08-12). Shortening happens WITHIN the first sense
  // (comma cut); a later sense is a last resort only when the first cannot
  // be made to fit at all.
  let best = candidates[0];
  if (best.length > 18 && best.includes(',')) best = best.split(',')[0].trim();
  if (best.length > 24 && meanings === rec.m) {
    const shorter = candidates.slice(1).find((c) => c.length <= 18);
    if (shorter) best = shorter;
  }
  return best;
}

// Use a reading note only at its own position in the open article. It is
// display text, never an answer returned by lookup or readerQuickRecord.
function readerStudyNote(token, door = token) {
  if (S.view !== 'reader' || !token?.c || !door || door.b !== token.b ||
      door.seq || door.sense || door.senseName || door.te || door.kanjiOnly || door.readerChoice ||
      door.unfit || door.several || door.noFit || D.dict?.[token.b] || D.words?.[token.b]?.g ||
      S.deepWords?.[token.b]) return null;
  const at = TOKEN_CONTEXT.get(token);
  if (!at?.passage || at.passage !== S.passageId || at.tokens[at.index] !== token) return null;
  const p = D.passages.find(row => row.id === at.passage);
  if (p?.tokens !== at.tokens || (D.dictionaryIndex && (D.dictionaryMode === 'main' || D.dictionaryCompleteForms?.has(token.b)) && dictionaryRowsForForm(token.b).length)) return null;
  const note = articleWordNote(p, at.index);
  if (!note) return null;
  if (door.s === token.s && door.r === token.r && !door.inflected) return note;
  // readingForm keeps the printed spelling on an inflected door. Its new
  // reading must be the one attested for this exact verb or adjective.
  return note.baseReading && token.b !== token.s && door.inflected === token.s &&
    door.s === token.b && door.r === note.baseReading ? note : null;
}

function readerWordNote(p, token, door = token) {
  const hit = (Array.isArray(p?.wordNotes) ? p.wordNotes : []).find((n) => n && n.surface === token?.s && typeof n.note?.en === 'string' && n.note.en);
  if (hit) return hit.note;
  return p?.id === S.passageId ? readerStudyNote(token, door) : null;
}

function readerGlossMissText(form = '', reading = '', several = null) {
  if (form && D.dictionaryIndex && (D.dictionaryMode === 'main' || D.dictionaryCompleteForms?.has(String(form)))) {
    // R · asked, the full dictionary lists nothing for this spelling: the line says so, and promises no other look
    const rows = dictionaryRowsForForm(form);
    if (!rows.length) return tx('この表記の辞書項目はありません。', 'No dictionary entry for this spelling.');
    // R2 · asked and answered, it never says "Not in the quick dictionary" again: several entries read the text's way
    // stay the full entry's choice and are named (those the door narrowed to, when it did); none read so is said plainly
    const wanted = kataToHira(String(reading || ''));
    const read = wanted ? rows.filter((row) => row[5].some((kana, k) => kataToHira(kana) === wanted && readerReadingFits(row, k, form))) : [];
    if ((Array.isArray(several) && several.length > 1) || read.length > 1) {
      const heads = (Array.isArray(several) && several.length > 1 ? several : [...new Set(read.map((row) => row[1]))]).slice(0, 4);
      return tx(`複数の項目：${heads.join('・')}`, `Several entries: ${heads.join(' · ')}`);
    }
    if (wanted && !read.length) return tx('この読みの辞書項目はありません。', 'No dictionary entry for this reading.');
  }
  return tx('この語は簡易辞書にありません。「全項目」で全辞書を引けます。', 'Not in the quick dictionary. Full entry looks it up in the whole dictionary.');
}

function tokenReading(token) {
  return !token?.b || token.b === token.s ? String(token?.r || '') : lemmaReading(token);
}

function lemmaTakesForm(lemma, reading, pos = '', base = '') {
  const L = kataToHira(String(lemma || '')), r = kataToHira(String(reading || ''));
  if (!L || !r) return false;
  if (L === r) return true;
  const last = L.slice(-1), stem = L.slice(0, -1);
  const verb = ['動詞', '助動詞', '接尾辞', ''].includes(pos);
  const adjective = ['形容詞', '助動詞', '接尾辞', ''].includes(pos);
  const forms = [];
  if (adjective && last === 'い') forms.push(...['', 'く', 'かっ', 'けれ', 'かろ', 'き', 'し', 'かれ', 'から', 'かり', 'う', 'さ', 'け'].map((end) => stem + end));
  if (adjective && last === 'し') forms.push(...['', 'く', 'き', 'けれ', 'から', 'かり', 'かれ', 'かる', 'う'].map((end) => stem + end));
  if (verb) {
    if (/[すず]る$/u.test(L)) {
      const root = L.slice(0, -2);
      const ends = L.endsWith('ずる') ? ['じ', 'ざ', 'ぜ', 'ず', 'ずる', 'ずれ', 'じろ', 'ぜよ', 'じよう'] : ['し', 'さ', 'せ', 'す', 'する', 'すれ', 'しろ', 'せよ', 'しよう'];
      forms.push(...ends.map((end) => root + end));
    }
    if (L === 'くる' || (L.endsWith('くる') && /来る$/u.test(String(base)))) {
      forms.push(...['こ', 'き', 'く', 'くる', 'くれ', 'こい', 'こよ', 'こよう'].map((end) => L.slice(0, -2) + end));
    }
    const row = GODAN_ROW[last];
    if (row) {
      forms.push(...[...row, last, ...(LEMMA_ONBIN[last] || [])].map((kana) => stem + kana), `${stem}${row[3]}う`);
      if (/[いゆ]く$/u.test(L)) forms.push(`${stem}っ`);
    }
    if (last === 'る') {
      forms.push(...['', 'れ', 'ろ', 'よ', 'よう', 'ん'].map((end) => stem + end));
      const u = LEMMA_NIDAN[stem.slice(-1)];
      if (u) forms.push(...['', 'る', 'れ'].map((end) => stem.slice(0, -1) + u + end));
    }
    if (last === 'り') forms.push(...['ら', 'り', 'る', 'れ'].map((kana) => stem + kana));
  }
  return forms.includes(r);
}

function lemmaReading(token) {
  const s = String(token?.s || ''), b = String(token?.b || ''), r = kataToHira(String(token?.r || ''));
  if (!b || b === s || !r) return '';
  if (READER_KANA.test(b)) return b;
  const pos = String(token.p || '');
  const takes = (lemma) => lemmaTakesForm(lemma, r, pos, b);
  const listed = [...new Set([D.dict?.[b]?.r, ...dictionaryRowsForForm(b).flatMap((row) =>
    row[5].filter((kana, k) => readerReadingFits(row, k, b)))].filter(Boolean).map((kana) => kataToHira(String(kana))))];
  const surface = [...s], base = [...b];
  let shared = 0;
  while (shared < surface.length && shared < base.length && surface[shared] === base[shared]) shared += 1;
  const sTail = surface.slice(shared).join(''), bTail = base.slice(shared).join('');
  const kanaOnly = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]*$/u;
  const ending = kataToHira(sTail);
  const aligned = shared && kanaOnly.test(sTail) && kanaOnly.test(bTail) && r.endsWith(ending) && r.length > ending.length
    ? r.slice(0, r.length - ending.length) + kataToHira(bTail) : '';
  const confirmed = listed.includes(aligned);
  if (aligned && takes(aligned) && (confirmed || (!(sTail === '' && pos === '形容詞') && !listed.some(takes)))) return aligned;
  const read = listed.filter(takes);
  return read.length === 1 ? read[0] : '';
}

function kanaIru(token) {
  return token?.p === '動詞' && token.b === 'いる' && READER_KANA.test(String(token.s || ''));
}

function readingForm(token) {
  if (!token?.b || token.b === token.s) return kanaIru(token) ? { ...token, unfit: true } : token;
  const reading = lemmaReading(token);
  if (!reading) return { ...token, b: token.s };
  // a verb whose kana dictionary form the quick dictionary has only as a word of another class (かえる is 蛙 "frog", なす
  // 茄子 "eggplant", さる 猿 "monkey", かり 雁 "wild goose"), or as a verb of a class that cannot take the text's form (a
  // godan verb never stands as its bare stem: the い of ている is the ichidan 居る's, never the quick dictionary's godan
  // いる, 要る "to be needed"), is not that word: the form keeps its own reading — the label and the reading always name
  // the same form — and is marked unfit, so the quick dictionary's word never answers for it and its entry is chosen
  // among the verbs read so (readingToken: かえり → 帰る, なさ → 為す, い → いる 居る), or none (the quick dictionary's
  // class: its parts — "godan verb", "ichidan verb", a JMdict v… code)
  const core = D.dict?.[token.b];
  const parts = String(core?.p || '').split(' · ');
  const stemOnly = parts.some((part) => /^godan verb$|^v5/u.test(part)) && !parts.some((part) => /^ichidan verb$|^v1/u.test(part)) &&
    /る$/u.test(reading) && kataToHira(String(token.r || '')) === kataToHira(reading).slice(0, -1);
  const unfit = token.p === '動詞' && !!core?.p && kataToHira(String(core.r || '')) === kataToHira(reading) &&
    (!parts.some((part) => /verb/u.test(part) || /^v[0-9a-z]/u.test(part)) || stemOnly);
  return { ...token, s: token.b, r: reading, inflected: token.s, ...(unfit || kanaIru(token) ? { unfit: true } : {}) };
}

function teFormSenseGlosses(detail) {
  return (detail?.[3] || [])
    .filter((sense) => (sense?.[0] || []).some((pos) => pos === 'aux-v' || pos === 'exp')
      && (sense?.[8] || []).some((note) => TE_FORM_NOTE.test(String(note))))
    .map((sense) => (sense[10] || []).map((gloss) => String(gloss?.[0] || '')).filter(Boolean))
    .filter((glosses) => glosses.length);
}

function teFormAnswer(token, door = readingForm(token)) {
  if (!TE_FORM_AUXILIARY.has(token)) return null;
  const forms = [{ form: door.b, reading: tokenReading(door), lemma: true }];
  if (token.s !== door.b && D.dict?.[token.s]) forms.push({ form: token.s, reading: String(token.r || ''), lemma: false });
  for (const { form, reading, lemma } of forms) {
    if (!dictionaryAnsweredForm(form)) return { need: { forms: [form], shards: [] } };
    const read = dictionaryRowsReadAs(form, reading);
    const alt = D.dict?.[form]?.alt;
    const rows = lemma ? narrowLemmaEntries(read, reading, form, '動詞') : read.filter((row) => row[1] === form || (!!alt && row[4].includes(alt)));
    const missing = rows.filter((row) => !D.dictionaryDetails?.get(String(row[0])));
    if (missing.length) return { need: { forms: [], shards: [...new Set(missing.map((row) => dictionaryShardId(row[0])))] } };
    for (const row of rows) {
      const te = teFormSenseGlosses(D.dictionaryDetails.get(String(row[0])));
      if (!te.length) continue;
      if (lemma) return { door: { ...door, seq: String(row[0]), te } };
      // the text's own form is the word: no dictionary form rides beside it
      const written = { ...door, s: form, b: form, r: reading, seq: String(row[0]), te };
      delete written.inflected;
      delete written.unfit;
      return { door: written };
    }
  }
  return { none: true };
}

async function ensureTeFormAnswer(token, door) {
  for (let round = 0; round < 4; round += 1) {
    const need = teFormAnswer(token, door)?.need;
    if (!need) return;
    await Promise.all([...need.forms.map((form) => ensureDictionaryRowsForForm(form)), ...need.shards.map((id) => ensureDictionaryShard(id))]);
  }
}

function teFormRecord(rec, te) {
  if (!rec || !Array.isArray(te) || !te.length) return rec;
  const senses = te.flat();
  return { ...rec, m: [...new Set([...te.map((glosses) => glosses[0]), ...senses, ...(rec.m || []).filter((gloss) => !senses.includes(gloss))])] };
}

function senseNeighbours(token) {
  const at = TOKEN_CONTEXT.get(token);
  if (!at) return null;
  const { tokens, index } = at;
  return { prev: tokens[index - 1] || null, prev2: tokens[index - 2] || null, next: tokens[index + 1] || null,
    next2: tokens[index + 2] || null, before: tokens.slice(Math.max(0, index - 8), index), passage: at.passage, index,
    at: (offset) => tokens[index + offset] || null };
}

function sidecarSense(near) {
  const row = near?.passage ? D.senseSidecar?.[near.passage]?.[near.index] : null;
  if (!Array.isArray(row)) return null;
  if (row[0] === 'name') return { name: true, source: String(row[1] || '') };
  // a reading the text talks about, not a word (「いちちゅう」「さんちゅう」とは読まない): no dictionary meaning
  if (row[0] === 'reading') return { reading: true, source: String(row[1] || '') };
  return { seq: String(row[0]), k: Number(row[1]), source: String(row[2] || ''), ...(Number.isInteger(row[3]) ? { lead: row[3] } : {}) };
}

function senseNegation(token, near) {
  if (token.p !== '形容詞' || !['ない', '無い'].includes(String(token.b || '')) || !near?.prev) return false;
  const prev = String(near.prev.s || ''), prev2 = String(near.prev2?.s || '');
  // an adjective's く form, or an auxiliary's (たく: 行きたくない)
  const adjectiveKu = (t) => ['形容詞', '助動詞'].includes(t?.p) && /く$/u.test(String(t.s || ''));
  if (['で', 'じゃ', 'じゃあ'].includes(prev) || adjectiveKu(near.prev)) return true;
  // さも's: "if not so" (さもなくとも, さもなければ — 然もなければ is not in the shipped dictionary, and its ば is read
  // into the next word by the tokenizer: さも/なけれ/ばか)
  if (prev === 'さも') return true;
  return ['は', 'も', 'さえ'].includes(prev) && (['で', 'じゃ'].includes(prev2) || adjectiveKu(near.prev2));
}

function senseSpelledReading(token, near) {
  if (!near?.at || !READER_KANA.test(String(token?.s || ''))) return false;
  const kana = (t) => !!t && READER_KANA.test(String(t.s || ''));
  let open = -1, close = 1;
  while (kana(near.at(open))) open -= 1;
  while (kana(near.at(close))) close += 1;
  if (!/^[（(]$/u.test(String(near.at(open)?.s || '')) || !/^[）)]$/u.test(String(near.at(close)?.s || ''))) return false;
  let spelled = '';
  for (let k = open + 1; k < close; k += 1) spelled += String(near.at(k).s || '');
  spelled = kataToHira(spelled);
  let read = '';
  for (let back = 1; back <= 4 && near.at(open - back); back += 1) {
    const word = near.at(open - back);
    if (!word.r) return false;
    read = kataToHira(String(word.r)) + read;
    if (read === spelled) return true;
  }
  return false;
}

function senseMustRun(near, h) {
  const head = near.at(h);
  if (!head) return null;
  const s = String(head.s || ''), nai = ['ない', '無い'].includes(String(head.b || ''));
  const word = (k) => String(near.at(h + k)?.s || '');
  // the stem it follows: a verb's, an adjective's, an auxiliary's, or the copula's (でなければ, じゃなくちゃ)
  const before = near.at(h - 1);
  const stem = head.p === '助動詞' || ['動詞', '形容詞', '助動詞'].includes(before?.p) || ['で', 'じゃ'].includes(String(before?.s || ''));
  let verb, expression;
  if (nai && s === 'なく' && word(1) === 'て' && word(2) === 'は' && ['いけ', 'なら'].includes(word(3))) {
    verb = 3;
    expression = word(3) === 'いけ'
      ? { s: 'なくてはいけない', b: 'なくてはいけない', r: 'なくてはいけない', seq: '2255320', k: stem ? 1 : 0 }
      : { s: 'なくてはならない', b: 'なくてはならない', r: 'なくてはならない', seq: '2098150', k: stem ? 1 : 0 };
  } else if (nai && s === 'なく' && ['ちゃ', 'っちゃ'].includes(word(1))) {
    verb = ['いけ', 'なら'].includes(word(2)) ? 2 : null;
    // bare, it is "have to" only where the sentence ends on it (考えなくちゃ」); before a clause it is "unless"
    const must = stem && (verb !== null || !near.at(h + 2) || SENSE_MUST_END.test(word(2)));
    expression = { s: 'なくちゃ', b: 'なくちゃ', r: 'なくちゃ', seq: '2098160', k: must ? 1 : 0 };
  } else if (((nai && s === 'なけれ') || (head.b === 'ぬ' && s === 'ね')) && word(1) === 'ば' && ['なら', 'いけ', 'なり'].includes(word(2))) {
    verb = 2;
    expression = { s: 'なければならない', b: 'なければならない', r: 'なければならない', seq: '1632350', k: 0 };
  } else return null;
  // the verb is itself negated (ならない, ならぬ, ならん, なりません, いけません, ならなくなる)
  if (verb !== null && !SENSE_MUST_NOT.has(word(verb + 1))) return null;
  return { verb: verb === null ? null : h + verb, expression,
    ownHead: (head.p === '形容詞' && !stem) || (expression.seq === '2098160' && verb === null) };
}

// Words the tokenizer cuts in pieces and the quick dictionary does not hold, so that no piece could say what it belongs to
// (探照|灯): the pieces, the whole word's reading and its entry.
const CUT_WORDS = [
  [['探照', '灯'], 'たんしょうとう', '1661310'], [['波打', '際'], 'なみうちぎわ', '1471030'], [['券売', '機'], 'けんばいき', '1665430'],
  [['アメリカ', '合衆', '国'], 'アメリカがっしゅうこく', '1149840'], [['一神', '教'], 'いっしんきょう', '1163640'],
  [['臨済', '宗'], 'りんざいしゅう', '2088930'], [['ジャイナ', '教'], 'ジャイナきょう', '2163240'], [['盧舎那', '仏'], 'るしゃなぶつ', '2631010'],
  [['金殿', '玉楼'], 'きんでんぎょくろう', '1682420'], [['天上', '天下', '唯我', '独尊'], 'てんじょうてんげゆいがどくそん', '2852977'],
  [['茶飯', '事'], 'さはんじ', '1422820'], [['飲食料', '品'], 'いんしょくりょうひん', '2601300'], [['産官', '学'], 'さんかんがく', '2449450'],
  [['割', '増', '賃金'], 'わりましちんぎん', '1716560'], [['戦間', '期'], 'せんかんき', '2843300'], [['ウェル', 'ビーイング'], 'ウェルビーイング', '2863012'],
  [['欠かせ', 'ない'], 'かかせない', '2666380'], [['少なから', 'ず'], 'すくなからず', '1595600'], [['に', '於い', 'て'], 'において', '1009550'],
];

function senseExpression(token, near) {
  if (!near) return null;
  const next = String(near.next?.s || ''), prev = String(near.prev?.s || ''), prev2 = String(near.prev2?.s || '');
  const word = (offset) => String(near.at(offset)?.s || '');
  // the must family (senseMustRun): the token is the run's verb, its existence ない or a bare なくちゃ; the run's ん is
  // ぬ "not" (しなければならん), never the interjection the tokenizer's む is
  for (let h = 0; h >= -4; h -= 1) {
    const run = senseMustRun(near, h);
    if (!run) continue;
    if (run.verb === 0 || (h === 0 && run.ownHead)) return run.expression;
    if (run.verb === -1 && token.s === 'ん' && token.b === 'む') return { s: 'ん', b: 'ん', r: 'ん', seq: '2441300', k: 0 };
  }
  // a piece of a word cut in two or more is that word (CUT_WORDS). A particle or an auxiliary keeps its own card (欠かせ|ない),
  // and so does a last piece that is a word with what follows it (ジャイナ|教徒)
  if (!['助詞', '助動詞'].includes(token.p) && !(/^\p{Script=Han}/u.test(next) && D.dict?.[token.s + next])) {
    for (const [pieces, r, seq] of CUT_WORDS) {
      const at = pieces.indexOf(token.s);
      if (at >= 0 && pieces.every((piece, k) => word(k - at) === piece)) return { s: pieces.join(''), b: pieces.join(''), r, seq };
    }
  }
  // the explanatory ん is the particle (の); the auxiliary ん is negation (ませんでした, 知らん) and stays itself
  // (and before じゃ: いうんじゃア, the explanatory ん of んじゃ, as Grok's row has it)
  if (token.s === 'ん' && token.p !== '助動詞' && ['だ', 'だっ', 'だろ', 'だろう', 'じゃ', 'じゃあ', 'じゃア'].includes(next)) return { s: 'んだ', b: 'んだ', r: 'んだ', seq: '2849387' };
  if (token.s === 'ん' && token.p !== '助動詞' && ['です', 'でし', 'でしょ'].includes(next)) return { s: 'んです', b: 'んです', r: 'んです', seq: '2087820' };
  // いけない after ては/ちゃ is "must not" (its sense after the te-form); elsewhere "no good" (注意しないからいけない,
  // なかなかいけない) — never いける "to be good (at)"; いけ after に/へ (学校へはいけない) may be 行ける "can go", and stays
  if (token.b === 'いける' && token.s === 'いけ' && ['ない', 'ませ', 'ず'].includes(next)) {
    if (['ちゃ', 'じゃ'].includes(prev) || (prev === 'は' && ['て', 'で'].includes(prev2))) return { s: 'いけない', b: 'いけない', r: 'いけない', seq: '1000730' };
    const going = ['に', 'へ'].includes(prev) || (['は', 'も'].includes(prev) && ['に', 'へ'].includes(prev2));
    if (!going) return { s: 'いけない', b: 'いけない', r: 'いけない', seq: '1000730', k: 2 };
  }
  // 床に就く, "to go to bed; to be laid up" (床についていて, 床 read とこ), never 就く "to take (a seat)" nor 点く "to be lit"
  if (token.b === 'つく' && prev === 'に' && prev2 === '床' && kataToHira(String(near.prev2?.r || '')) === 'とこ') {
    return { s: '床につく', b: '床につく', r: 'とこにつく', seq: '1854590' };
  }
  // について, "about" (日本について), never つく "to be attached" or "to be lit"; 床について + いる (taken to bed) stays つく
  if (token.s === 'つい' && prev === 'に' && next === 'て' && !['い', 'いる', 'いた', 'いて', 'おり', 'おる'].includes(String(near.next2?.s || ''))) {
    return { s: 'について', b: 'について', r: 'について', seq: '1009780' };
  }
  // にとって, "to; for; concerning" (私にとって), never とる "to have (e.g. lunch)" or "to take (e.g. a joke)"
  if (token.s === 'とっ' && prev === 'に' && next === 'て') return { s: 'にとって', b: 'にとって', r: 'にとって', seq: '1009600' };
  // ない in its idioms: 勿体ない "wasteful", 違いない "sure", 間もなく "soon" — never "nonexistent"
  if (['ない', '無い'].includes(String(token.b || '')) && ['勿体', 'もったい'].includes(prev)) return { s: '勿体ない', b: '勿体ない', r: 'もったいない', seq: '1605250' };
  if (['ない', '無い'].includes(String(token.b || '')) && ['違い', 'ちがい'].includes(prev)) return { s: '違いない', b: '違いない', r: 'ちがいない', seq: '1610740' };
  if (token.s === 'なく' && prev === 'も' && prev2 === '間') return { s: '間もなく', b: '間もなく', r: 'まもなく', seq: '1215290' };
  // and more of them (Grok 2029): 相違ない "without doubt; certain", 間違いない "certain; sure", 何度となく "time after
  // time" (each of 何, 度 and なく), ともなく "without knowing (it)" (いつともなく), となく after a count the dictionary has no
  // entry for (何遍となく, いくつとなく), そこはかとなく "somehow; faintly" (そこ, かと and なく: the tokenizer's そこ/は/かと/なく)
  const nai = ['ない', '無い'].includes(String(token.b || ''));
  if (nai && prev === '相違') return { s: '相違ない', b: '相違ない', r: 'そういない', seq: '2027060' };
  if (nai && prev === '間違い') return { s: '間違いない', b: '間違いない', r: 'まちがいない', seq: '2006640', k: 0 };
  const nando = (h) => word(h) === '何' && word(h + 1) === '度' && word(h + 2) === 'と' && word(h + 3) === 'なく';
  if ([0, -1, -3].some(nando)) return { s: '何度となく', b: '何度となく', r: 'なんどとなく', seq: '2840609' };
  if (nai && token.s === 'なく' && prev === 'も' && prev2 === 'と') return { s: 'ともなく', b: 'ともなく', r: 'ともなく', seq: '2137120' };
  if (nai && token.s === 'なく' && prev === 'と' && (['何遍', '何回', 'いくつ', '幾つ'].includes(prev2)
    || (prev2 === 'つ' && ['いく', '幾'].includes(word(-3))))) return { s: 'となく', b: 'となく', r: 'となく', seq: '2208050' };
  const sokohaka = (h) => word(h) === 'そこ' && word(h + 1) === 'は' && word(h + 2) === 'かと' && word(h + 3) === 'なく';
  if ([0, -2, -3].some(sokohaka)) return { s: 'そこはかとなく', b: 'そこはかとなく', r: 'そこはかとなく', seq: '2569820' };
  // にかけて, a span (1月から3月にかけて), never かける "to hang up": かけ between に and て, with から before it
  if (token.s === 'かけ' && ['かける', '掛ける', '懸ける', '架ける'].includes(String(token.b || '')) && prev === 'に' && next === 'て'
    && (near.before || []).some((t) => t?.s === 'から')) return { s: 'にかけて', b: 'にかけて', r: 'にかけて', seq: '2034300', k: 0 };
  // につき, never つく "to be attached": "per" by a count (記事につき三行, １団体につき), につきまして "regarding" (never
  // 目につきました, "caught the eye")
  if (token.s === 'つき' && token.b === 'つく' && prev === 'に') {
    if (next === 'まし' && String(near.next2?.s || '') === 'て') return { s: 'につきまして', b: 'につきまして', r: 'につきまして', seq: '2872401' };
    const counted = (t) => !!t && (SENSE_NUMBER.test(String(t.s || '')) || SENSE_NUMBER_WORD.has(String(t.s || '')));
    if (counted(near.next) || counted(near.at(-3))) return { s: 'につき', b: 'につき', r: 'につき', seq: '1009850', k: 2 };
  }
  // 一発退場, sent off at once: 一発 "one try", never 発 the counter of gunshots; 性暴力, "sexual violence", never 性
  // "nature (of a person)"
  if (token.s === '発' && ['一', '１', '1'].includes(prev) && next === '退場') return { s: '一発', b: '一発', r: 'いっぱつ', seq: '1165730', k: 3 };
  if (token.s === '性' && next === '暴力') return { s: '性暴力', b: '性暴力', r: 'せいぼうりょく', seq: '2456730' };
  // 〜なりに, "in one's own way" (自分なりに), never the particle なり "or" nor 也's "sum of money"; a listing's last なり
  // before に (父母なり友なりに) is still the listing's
  if (token.s === 'なり' && ['接尾辞', '助詞'].includes(token.p) && next === 'に' && !(near.before || []).some((t) => t?.s === 'なり')) {
    return { s: 'なりに', b: 'なりに', r: 'なりに', seq: '2038230' };
  }
  // 一枚岩, the idiom (monolith; unity), never 枚 the counter of flat things
  if (token.s === '枚' && prev === '一' && next === '岩') return { s: '一枚岩', b: '一枚岩', r: 'いちまいいわ', seq: '1166750' };
  // 〜方がいい after a verb: "had better", after a negative "had better not" (しない方がいい), never one side of a comparison
  if (token.s === '方' && kataToHira(String(token.r || '')) === 'ほう' && next === 'が' && ['動詞', '助動詞'].includes(near.prev?.p)
    && ['いい', 'よい', '良い', 'よかっ', '良かっ'].includes(String(near.next2?.s || ''))) {
    return { s: '方がいい', b: '方がいい', r: 'ほうがいい', seq: '2160680', k: ['ない', 'ぬ', 'ん'].includes(prev) ? 1 : 0 };
  }
  return null;
}

function senseChoice(token, door) {
  if (!door || door.senseName) return null;
  const near = senseNeighbours(token);
  if (door.te) {
    // The auxiliary resolver already chose the entry. Carry the same verified
    // sense to the word page, without changing a reader's sidecar or identity.
    if (!Array.isArray(door.te) || !near || near.passage || door.sense || door.several || door.kanjiOnly ||
        door.noFit || door.unfit || token.b !== door.b || tokenReading(door) !== door.b) return null;
    const use = sentenceTeSense(token, near);
    if (!use || door.seq !== use.seq) return null;
    const detail = D.dictionaryDetails?.get(use.seq);
    const raw = detail?.[3]?.[use.k];
    if (!raw?.[0]?.includes('aux-v') || !door.te.some((group) => Array.isArray(group) && group[use.lead] === use.gloss) ||
        wordSenseLead({ id: door.b, seq: use.seq, sense: use }, door.b, door.r, [detail]) !== use.gloss) return null;
    const glosses = senseLed(senseGlosses(raw), use.lead);
    const sense = { seq: use.seq, k: use.k, lead: use.lead, glosses, why: ['phrase'], left: 1 };
    return { door: { ...door, te: [glosses], sense } };
  }
  // a reading, not a word: the kana the text spells a word's reading in after it (悉曇（しったん）: never 知る "to know"
  // for しっ, nor "yes" for ん, whatever entry its kana could name), or one the sidecar names. It has no dictionary
  // meaning; its card shows the text's own form
  const asReading = (why) => ({ door: { ...door, s: token.s, b: token.s, r: token.r, seq: undefined, senseName: true, inflected: undefined,
    unfit: undefined, several: undefined, noFit: undefined, readMiss: undefined, sense: { name: true, reading: true, why: [why] } } });
  // a piece of a word the dictionary lacks, or of a form it does not list, is that word (articleWordAt)
  const whole = articleWordAt(token, near);
  if (!whole && senseSpelledReading(token, near)) return asReading('reading');
  if (!whole && (door.kanjiOnly || door.noFit)) return null;
  // the sidecar is asked for with its article; a word tapped before it came waits for it (ensureSense)
  if (near?.passage && D.senseSidecar === undefined) return { need: { forms: [], shards: [] } };
  if (near?.passage && D.senseSidecar === null && door.unfit) return null;
  const side = sidecarSense(near);
  if (!whole && side?.reading) return asReading(`sidecar:${side.source}`);
  const expression = whole || senseExpression(token, near) || door.inSense;
  if (expression) {
    if (!dictionaryAnsweredForm(expression.b)) return { need: { forms: [expression.b], shards: [] } };
    const row = dictionaryRowsReadAs(expression.b, expression.r).find((candidate) => String(candidate[0]) === expression.seq);
    const detail = row ? D.dictionaryDetails?.get(expression.seq) : null;
    if (row && !detail) return { need: { forms: [], shards: [dictionaryShardId(expression.seq)] } };
    if (!detail) return null;
    // the sidecar's sense of the expression where it names one (一枚岩: the rock, or unity); else the expression's own
    // (方がいい after a negative: "had better not"), else the sense noted as following the te-form (いけない: "must
    // not"), else its first (んだ, んです: their one sense)
    const sided = side?.seq === expression.seq && detail[3][side.k] ? side : null;
    const k = sided ? sided.k : Number.isInteger(expression.k) ? expression.k
      : Math.max(0, detail[3].findIndex((sense) => (sense[8] || []).some((note) => TE_FORM_NOTE.test(String(note)))));
    const sense = { seq: expression.seq, k, glosses: senseLed(senseGlosses(detail[3][k]), sided?.lead),
      why: sided ? ['expression', `sidecar:${sided.source}`] : ['expression'], left: 1, entry: true };
    return { door: { ...door, s: expression.s, b: expression.b, r: expression.r, seq: expression.seq, sense, inflected: undefined, unfit: undefined, several: undefined,
      ...(whole ? { kanjiOnly: undefined, noFit: undefined, readMiss: undefined } : {}) } };
  }
  if (side?.name) return { door: { ...door, senseName: true, sense: { name: true, why: [`sidecar:${side.source}`] } } };
  const form = String(door.b || ''), reading = kataToHira(String(tokenReading(door) || ''));
  if (!form || !reading) return null;
  // A sentence example has no article sidecar. Keep the same core identity, and
  // use the verb sense supported by its immediate noun + particle (印鑑を押す).
  if (near && !near.passage && !side && !token.guideSense && token.p === '動詞' && near.prev?.p === '助詞') {
    const use = sentenceWordSense(TOKEN_CONTEXT.get(token)?.tokens, near.index, door, D.dict);
    if (use) return use;
  }
  if (!dictionaryAnsweredForm(form)) return { need: { forms: [form], shards: [] } };
  // a grammar word (an auxiliary verb, a suffix, a prefix) is only ever an entry headed by its own spelling, as the
  // lookup door has always chosen (ます is never 升 "measuring container"), or — written in kana — one JMdict usually
  // writes in kana (the classical copula なり: 也); a counter after a number may be one written otherwise and read
  // alike (一つ's つ: 箇, the general counter)
  const helper = LOOKUP_HELPER_POS.has(token.p);
  const counting = token.p === '接尾辞' && senseNumberBefore(near);
  const read = dictionaryRowsReadAs(form, reading);
  const hasCounter = (row) => (D.dictionaryDetails?.get(String(row[0]))?.[3] || []).some((sense) => (sense[0] || []).includes('ctr'));
  // the door's own entry: the one it names, else the one whose meaning the quick dictionary gives (お: 御, the polite prefix)
  const shown = door.seq ? null : D.dict?.[form]?.m?.[0];
  const mine = (row) => (door.seq ? String(row[0]) === String(door.seq) : !!shown && (row[6] || []).includes(shown));
  const usuallyKana = (row) => READER_KANA.test(form) && (D.dictionaryDetails?.get(String(row[0]))?.[3] || []).some((sense) => (sense[7] || []).includes('uk'));
  const rows = read.filter((row) => !helper || row[1] === form || mine(row) || usuallyKana(row) || (counting && hasCounter(row)))
    .sort((a, b) => mine(b) - mine(a));
  const asked = helper || counting ? read : rows;
  const missing = asked.filter((row) => !D.dictionaryDetails?.get(String(row[0])));
  if (missing.length) return { need: { forms: [], shards: [...new Set(missing.map((row) => dictionaryShardId(row[0])))] } };
  if (!rows.length) return null;
  let pairs = rows.flatMap((row, r) => (D.dictionaryDetails.get(String(row[0]))[3] || [])
    .map((sense, k) => ({ row, r, k, sense, seq: String(row[0]) })));
  // the sense the slip has shown: the door's own entry's sense holding the meaning it shows (the quick dictionary's
  // first gloss for a spelling it has), else its first
  const own = (pair) => pair.r === 0 && mine(pair.row);
  const before = pairs.find((pair) => own(pair) && shown && senseGlosses(pair.sense).includes(shown)) || pairs.find(own) || pairs[0];
  // candidates: the senses the rules left, [entry, sense], in order (the sidecar's builder asks two models among these)
  const result = (pair, why) => ({ seq: pair.seq, k: pair.k, glosses: senseGlosses(pair.sense), why, left: pairs.length,
    entries: new Set(pairs.map((candidate) => candidate.seq)).size, entry: !own(pair),
    candidates: pairs.map((candidate) => [candidate.seq, candidate.k]) });
  if (side) {
    const hit = pairs.find((pair) => pair.seq === side.seq && pair.k === side.k);
    if (hit) {
      const chosen = result(hit, [`sidecar:${side.source}`]);
      return Number.isInteger(side.lead) ? { ...chosen, glosses: senseLed(chosen.glosses, side.lead), lead: side.lead } : chosen;
    }
  }
  // A local construction may distinguish senses within an untagged
  // article word. Keep the entry, reading and spelling the reader opened.
  if (!side && near?.passage && !token.guideSense && !token.seq && !token.sense && !door.sense &&
      !door.unfit && !door.several && form === token.s && form === token.b && reading === token.r) {
    const { prev, next, next2, at } = near;
    let use;
    if (token.p === '名詞') {
      if (form === '先生' && prev?.s === '「' && next?.s === '、') use = { seq: '1387990', k: 1 }; // address
      if (form === '神宮' && prev?.s === '伊勢' && prev.r === 'いせ') use = { seq: '1364500', k: 1 };
      if (form === '願い' && prev?.s === 'お' && prev.p === '接頭辞' && next?.s === 'が' && next2?.b === 'ある')
        use = { seq: '1217900', k: 1 };
      if (form === '以下' && near.index === 0 && next?.s === 'は' && next2?.s === '、') use = { seq: '1155060', k: 2 };
    } else if (token.p === '副詞' && form === 'まだ') {
      // Vていない and Vてもらっていない, with an optional object. No search across clauses.
      const v = next?.p === '名詞' && next2?.s === 'を' ? 3 : 1;
      const te = i => at(i)?.p === '助詞' && ['て', 'で'].includes(at(i).s);
      const i = te(v + 1) && at(v + 2)?.b === 'もらう' && at(v + 2)?.p === '動詞' ? v + 3 : v + 1;
      if (at(v)?.p === '動詞' && te(i) && at(i + 1)?.b === 'いる' && at(i + 1)?.s === 'い' &&
          at(i + 2)?.s === 'ない' && at(i + 2).p === '助動詞') use = { seq: '1527110', k: 1 };
    }
    if (use && (!door.seq || String(door.seq) === use.seq)) {
      const hit = pairs.find(pair => pair.seq === use.seq && pair.k === use.k);
      const node = { id: form, seq: use.seq, sense: use };
      const lead = hit && wordSenseLead(node, form, reading, [D.dictionaryDetails.get(use.seq)]);
      if (lead && hit.row[6]?.includes(lead)) return result(hit, ['phrase']);
    }
  }
  // A usage example can name the sense its line was checked with, while the entry still says exactly that.
  const guide = token.guideSense;
  if (guide && !side && near && !near.passage && !token.seq && !token.sense && !door.unfit && !door.sense && form === token.b &&
      reading === guide.reading && (!door.seq || String(door.seq) === guide.seq)) {
    const hit = pairs.find((pair) => pair.seq === guide.seq && pair.k === guide.k);
    if (hit && wordSenseLead({ id: form, seq: guide.seq, sense: guide }, form, reading, [D.dictionaryDetails.get(guide.seq)]) === guide.gloss) {
      const chosen = { ...result(hit, ['phrase']), left: 1, entries: 1 };
      return guide.lead ? { ...chosen, glosses: senseLed(chosen.glosses, guide.lead), lead: guide.lead } : chosen;
    }
  }
  // For untagged examples only, a short construction can be stronger than the
  // predicted part of speech. Never attach an absent or re-numbered sense.
  // ほしい has no core entry. A lookup can name its dictionary entry before
  // this step, but must never override a token explicitly tagged by its author.
  const resolvedWant = form === 'ほしい' && !D.dict?.[form] && !token.seq;
  if (!side && near && !near.passage && form === reading && form === token.s &&
      (!door.seq || resolvedWant) && !door.sense && !door.several && !door.unfit) {
    const use = sentenceKanaSense(token, near);
    if (use && (!door.seq || door.seq === use.seq)) {
      const hit = pairs.find((pair) => pair.seq === use.seq && pair.k === use.k);
      const node = { id: form, seq: use.seq, sense: use };
      if (hit && wordSenseLead(node, form, reading, [D.dictionaryDetails.get(use.seq)]) === use.gloss) {
        const chosen = result(hit, ['phrase']);
        return use.lead ? { ...chosen, glosses: senseLed(chosen.glosses, use.lead), lead: use.lead } : chosen;
      }
    }
  }
  // the rules, each a test a sense passes or fails; the shown sense stays while it passes them all
  const pos = (pair) => pair.sense[0] || [];
  const written = READER_KANA.test(form) ? '' : form;
  const bracket = senseWeekdayBracket(token, near);
  const weekday = (pair) => senseGlosses(pair.sense).some((gloss) => SENSE_WEEKDAY.test(gloss));
  // a month counted: 月 read つき after a number (一月 ひとつき) or before に and a number (月に五十円), never the Moon
  const month = form === '月' && reading === 'つき' && (senseNumberBefore(near)
    || (String(near?.next?.s || '') === 'に' && SENSE_NUMBER.test(String(near?.next2?.s || ''))));
  const rules = [
    ['reading', (pair) => {
      const kana = pair.sense[2] || [], kanji = pair.sense[1] || [];
      return (!kana.length || kana[0] === '*' || kana.some((r) => kataToHira(String(r)) === reading))
        && (!written || !kanji.length || kanji[0] === '*' || kanji.includes(written));
    }],
    ...(counting ? [['counter', (pair) => pos(pair).some((code) => code === 'ctr' || code === 'suf' || code === 'n-suf')]] : []),
    ['weekday', (pair) => (bracket ? weekday(pair) : !weekday(pair))],
    ...(month ? [['month', (pair) => senseGlosses(pair.sense).includes('month')]] : []),
    ...(senseNegation(token, near) ? [['negation', (pair) => pos(pair).includes('aux-adj')]] : []),
    ...(SENSE_CLASS[token.p] ? [['class', (pair) => SENSE_CLASS[token.p](pos(pair))]] : []),
  ];
  if (before && rules.every(([, test]) => test(before))) return result(before, []);
  // the shown sense fails: each rule narrows the senses in turn, keeping at least one; within an entry a late sense
  // (archaic, obsolete, rare, dated, slang, vulgar) comes after the others; across entries the door's own first, then —
  // for a word written in kana — an entry JMdict usually writes in kana
  const why = [];
  for (const [name, test] of rules) {
    const fit = pairs.filter(test);
    if (fit.length && fit.length < pairs.length) { pairs = fit; why.push(name); }
  }
  const late = (pair) => (pair.sense[7] || []).some((code) => SENSE_LATE.has(code));
  const kanaWord = (pair) => READER_KANA.test(String(token.s || '')) && (D.dictionaryDetails.get(pair.seq)[3] || []).some((sense) => (sense[7] || []).includes('uk'));
  pairs = pairs.map((pair, at) => ({ pair, at }))
    .sort((a, b) => (own(b.pair) - own(a.pair)) || (kanaWord(b.pair) - kanaWord(a.pair)) || a.pair.r - b.pair.r
      || late(a.pair) - late(b.pair) || a.at - b.at)
    .map(({ pair }) => pair);
  return result(pairs[0], why);
}

function senseDoor(token, door) {
  const choice = senseChoice(token, door);
  if (!choice || choice.need) {
    // A spelling match alone cannot decide an article verb (注意がいる). Keep the
    // occurrence for the menu, slip and page until this sentence can answer.
    if (door.unfit && !door.te && !door.noFit && (choice?.need || D.senseSidecar === null) && senseNeighbours(token)?.passage) {
      return { ...door, seq: undefined, readerPending: { s: token.s, b: token.b, r: token.r || '' } };
    }
    return door;
  }
  if (choice.door) return choice.door;
  if (door.several && choice.entries > 1) return door;
  // a door keeps its identity (the quick dictionary's word, or its named entry) unless a rule or the sidecar moved its
  // sense to another entry; a door that named several entries is named by the one left
  const renamed = door.several || (choice.why.length > 0 && choice.entry && !senseIsQuick(door, choice.seq));
  return { ...door, ...(renamed ? { seq: choice.seq, several: undefined } : {}), sense: choice };
}

function senseIsQuick(door, seq) {
  const shown = !door.seq && D.dict?.[door.b]?.m?.[0];
  if (!shown) return false;
  const row = dictionaryRowsReadAs(door.b, tokenReading(door)).find((candidate) => (candidate[6] || []).includes(shown));
  return !!row && String(row[0]) === String(seq);
}

function senseRecord(rec, sense) {
  if (!sense) return rec;
  if (sense.name) return { r: rec?.r || '', m: [sense.reading ? tx('この文では読み方', 'a reading in this text') : tx('この文では名前', 'a name in this text')], senseName: true,
    senseKind: sense.reading ? 'reading' : 'name' };
  if (!rec || !Array.isArray(sense.glosses) || !sense.glosses.length) return rec;
  return { ...rec, m: [...new Set([...sense.glosses, ...(rec.m || [])])], senseGlosses: sense.glosses, sense: wordSenseRef(sense) };
}

function senseNameHeldText(kind) {
  return kind === 'reading' ? tx('文中に引かれた読み方で、復習する語ではありません。', 'A reading quoted in the text, not a word to review.')
    : tx('この文の名前で、復習する語ではありません。', 'A name in this text, not a word to review.');
}

function senseMoreElement(text) {
  const more = el('span', 'mini-gloss-more', text);
  more.lang = 'en';
  more.title = text;
  Object.assign(more.style, { fontWeight: '400', color: 'var(--mini-head-ink-2)', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden',
    textOverflow: 'ellipsis', maxWidth: '100%' });
  return more;
}

function senseMoreLine(glosses) {
  const more = [];
  for (const gloss of (glosses || []).slice(1, 3)) {
    if ([...more, gloss].join('; ').length > 64 && more.length) break;
    more.push(gloss);
  }
  return more.join('; ');
}

async function ensureSense(token, door) {
  // Repaints can join a touch's request, but never start another after a miss.
  await ensureSenseSidecar(false);
  for (let round = 0; round < 4; round += 1) {
    const need = senseChoice(token, door)?.need;
    if (!need) return;
    await Promise.all([...need.forms.map((form) => ensureDictionaryRowsForForm(form)), ...need.shards.map((id) => ensureDictionaryShard(id))]);
  }
}

function senseRefine(token, door, slip, redraw, anchor = null) {
  if (!slip || !senseChoice(token, door)?.need) return;
  slip.dataset.sense = 'pending';
  let touched = false, pressing = false;
  const touch = () => { touched = true; };
  const press = () => { touched = true; pressing = true; };
  const lift = () => { pressing = false; };
  slip.addEventListener('pointerdown', press, { capture: true });
  slip.addEventListener('keydown', touch, { capture: true });
  window.addEventListener('pointerup', lift, true);
  window.addEventListener('pointercancel', lift, true);
  const after = () => {
    // Hfix-1A · a press still down on the slip lands first (its click opens Save's menu or keeps the word); its meaning
    // arrives after it, in place
    if (pressing && slip.isConnected) { afterPressLands(after); return; }
    slip.removeEventListener('pointerdown', press, { capture: true });
    slip.removeEventListener('keydown', touch, { capture: true });
    window.removeEventListener('pointerup', lift, true);
    window.removeEventListener('pointercancel', lift, true);
    // Keep this slip quiet after four misses. A new visit can ask again.
    if (senseChoice(token, door)?.need) SENSE_GAVE_UP.add(token);
    if (!slip.isConnected) return;
    const waiting = !!slip.querySelector('[data-sense-wait]');
    // a word the sense leaves as it was (no sense chosen; several entries still named) keeps its slip untouched
    if (senseDoor(token, door) === door && !waiting) { delete slip.dataset.sense; return; }
    // brought up to its sense in place where its word and entry stay; drawn again only where they move — and a slip still
    // at its placeholder is never left there, touched or not. Hfix-1A (the lead's item 18): a slip a press has touched
    // (Save pressed, its menu open) is never drawn again; its meaning lands in place, the word's own where the sense
    // belongs to another door
    if ((!touched || waiting) && document.getElementById('mini') === slip && !sensePatch(slip, token, door, anchor)) {
      if (touched) senseFillInPlace(slip);
      else redraw();
    }
    else delete slip.dataset.sense;
  };
  ensureSense(token, door).then(after, after);
}

function senseFillInPlace(slip) {
  const wait = slip.querySelector('.mini-gloss[data-sense-wait]');
  const own = SLIP_OWN_MEANING.get(slip);
  delete slip.dataset.sense;
  if (!wait || !own) return;
  wait.className = 'mini-gloss';
  delete wait.dataset.senseWait;
  wait.style.removeProperty('font-weight');
  wait.style.removeProperty('color');
  if (!wait.getAttribute('style')) wait.removeAttribute('style');
  wait.textContent = own;
  slip.removeAttribute('aria-busy');
}

async function senseWithin(token, door, ms = SENSE_WAIT_MS) {
  if (!senseChoice(token, door)?.need) return true;
  let timer = null;
  await Promise.race([ensureSense(token, door).catch(() => {}), new Promise((resolve) => { timer = setTimeout(resolve, ms); })]);
  clearTimeout(timer);
  return !senseChoice(token, door)?.need;
}

function narrowLemmaEntries(rows, reading, form, pos = '') {
  const wanted = kataToHira(String(reading || ''));
  const level = (row) => Number(String(D.dict?.[row[1]]?.jlpt || '').match(/^N?([1-5])$/u)?.[1] || 0);
  const steps = [
    pos === '動詞' ? (row) => (row[6] || []).some((gloss) => /^to /u.test(String(gloss))) : null,
    pos === '形容詞' ? (row) => [row[1], ...row[4]].some((spelling) => /i-adjective|adj-ix|adj-ku/u.test(String(D.dict?.[spelling]?.p || ''))) : null,
    (row) => kataToHira(String(row[2] || '')) === wanted,
    (row) => row[1] === form,
    READER_KANA.test(String(form)) ? (row, kept) => level(row) > 0 && level(row) === Math.max(...kept.map(level)) : null,
  ];
  let kept = rows;
  for (const step of steps) {
    if (!step || kept.length < 2) continue;
    const fit = kept.filter((row) => step(row, kept));
    if (fit.length) kept = fit;
  }
  return kept;
}

function dictionaryRowsReadAs(form, reading) {
  const wanted = kataToHira(String(reading || ''));
  return wanted ? dictionaryRowsForForm(form).filter((row) => row[5].some((kana, k) => kataToHira(kana) === wanted && readerReadingFits(row, k, form))) : [];
}

// Spellings the texts print and the dictionary does not list, each read in its sentence: the text's form and reading,
// then the dictionary's, and where its first sense is not the one the sentence uses, the entry and that sense. A list and
// no rule: 呼子, 増 and 降 look the same and are a place, half of 割増 and a surname.
const OTHER_SPELLINGS = {
  '考 かんがえ': ['考え', 'かんがえ'], '借着 かりぎ': ['借り着', 'かりぎ'], '盛 さかん': ['盛ん', 'さかん', '1379750', 2], '速か すみやか': ['速やか', 'すみやか'],
  '大津浪 おおつなみ': ['大津波', 'おおつなみ'], '漂よう ただよう': ['漂う', 'ただよう'], '支う ささう': ['支える', 'ささえる'],
  '払い残す はらいのこす': ['払い残し', 'はらいのこし'], '深まり ふかまり': ['深まる', 'ふかまる'], '求 もと': ['求める', 'もとめる', '1229350', 2], '至 いた': ['至る', 'いたる'],
  '覚えさす おぼえさす': ['覚える', 'おぼえる'], '来れる これる': ['来る', 'くる'],
  'プラクチカル ぷらくちかる': ['プラクティカル', 'プラクティカル'], 'マジョリティ まじょりてぃ': ['マジョリティー', 'マジョリティー'],
  '受売 うけうり': ['受け売り', 'うけうり', '1329680', 1], '対じ たいじ': ['対峙', 'たいじ', '1410330', 1], '閃めく ひらめく': ['閃く', 'ひらめく', '1392480', 2],
  '備うる そなうる': ['備える', 'そなえる', '1244960', 1], 'こなせる こなせる': ['こなす', 'こなす', '1612850', 3],
  '呼び起こせる よびおこせる': ['呼び起こす', 'よびおこす', '1266300', 1], '扱える あつかえる': ['扱う', 'あつかう', '1153440', 1],
  'あつかえる あつかえる': ['扱う', 'あつかう', '1153440', 1],
};

/** The dictionary forms a form the dictionary does not list can lead to, as { b, r }: 解する is 解す, 感ずる is 感じる,
 * 書ける "can write" is 書く (`verb`: only a verb's entry will do), and a listed spelling is the dictionary's, with its
 * sense where it names one (OTHER_SPELLINGS). A verb form the word list explains itself (作れる "to be able to make") stays
 * as it is, and so does a study card's word (`k`): its own definition is written for the form it prints. */
function otherLemmas({ b, r, p, k }) {
  const form = String(b || ''), reading = String(r || ''), out = [];
  const ending = (from, to, verb = false) => {
    if (form.length > from.length && form.endsWith(from) && reading.endsWith(from)) out.push({ b: form.slice(0, -from.length) + to, r: reading.slice(0, -from.length) + to, verb });
  };
  ending('する', 'す');
  ending('ずる', 'じる');
  if (k) return out;
  const listed = OTHER_SPELLINGS[`${form} ${kataToHira(reading)}`];
  if (listed) out.push({ b: listed[0], r: listed[1], ...(listed[2] ? { seq: listed[2], k: listed[3] } : {}) });
  else if (p === '動詞' && !D.words?.[form]) for (const [last, row] of Object.entries(GODAN_ROW)) ending(`${row[2]}る`, last, true);
  return out;
}

function alternateLemmaDoor(door) {
  const verbal = (row) => (row[6] || []).some((gloss) => /^to /u.test(String(gloss)));
  for (const { b, r, verb, seq, k } of otherLemmas(door)) {
    if (seq) return { ...door, s: b, b, r, seq, inSense: { s: b, b, r, seq, k } };
    const quick = D.dict?.[b];
    if (quick && kataToHira(String(quick.r || '')) === kataToHira(r) && (!verb || /\bverb\b/u.test(String(quick.p || '')))) return { ...door, s: b, b, r };
    const rows = narrowLemmaEntries(dictionaryRowsReadAs(b, r).filter((row) => !verb || verbal(row)), r, b, door.p);
    if (rows.length === 1) return { ...door, s: b, b, r, seq: String(rows[0][0]) };
  }
  return null;
}

function soundChangeReadings(reading, listed = []) {
  const r = kataToHira(String(reading || ''));
  const plain = (text) => { const at = SOUND_VOICED.indexOf(text[0]); return at >= 0 ? SOUND_PLAIN[at] + text.slice(1) : ''; };
  const undone = r.endsWith('っ') ? [...'ちつくきう'].map((end) => r.slice(0, -1) + end) : [];
  const out = [...new Set([...undone, plain(r), ...undone.map(plain)])].filter((text) => text && text !== r);
  return undone.some((text) => listed.includes(text)) ? out.filter((text) => undone.includes(text)) : out;
}

function kanjiReadingsOf(char) {
  const k = D.kanji?.[char];
  return k ? { on: (k.on || []).map((on) => kataToHira(String(on))), kun: (k.kun || []).map((kun) => String(kun).replace(/\./gu, '')) } : null;
}

function soundChangeDoor(door) {
  const own = kataToHira(String(door.r || ''));
  const lone = [...String(door.b || '')].length === 1 ? kanjiReadingsOf(door.b) : null;
  if (!own) return null;
  if (!lone || ![...lone.on, ...lone.kun].includes(own)) {
    for (const reading of soundChangeReadings(own, lone ? [...lone.on, ...lone.kun] : [])) {
      if (D.dict?.[door.b] && kataToHira(String(D.dict[door.b].r || '')) === reading) return { ...door, r: reading, shown: door.r };
      const named = D.dict?.[door.b] ? lookup(door.b, null, reading)?.seq : null;
      if (named) return { ...door, r: reading, shown: door.r, seq: String(named) };
      const rows = D.dict?.[door.b] ? [] : dictionaryRowsReadAs(door.b, reading);
      if (rows.length === 1) return { ...door, r: reading, shown: door.r, seq: String(rows[0][0]) };
    }
  }
  if (lone && [own, ...soundChangeReadings(own)].some((reading) => lone.on.includes(reading))) return { ...door, kanjiOnly: true };
  return null;
}

function readerLookupAnswer(text, context = {}) {
  const reading = String(context.reading || '');
  if (!reading || !dictionaryAnsweredForm(text) || japaneseLookupRecord(text, context)) return {};
  const lone = [...String(text)].length === 1 ? kanjiReadingsOf(text) : null;
  const own = kataToHira(reading);
  if (!lone || ![...lone.on, ...lone.kun].includes(own)) {
    for (const variant of soundChangeReadings(own, lone ? [...lone.on, ...lone.kun] : [])) {
      if (japaneseLookupRecord(text, { ...context, reading: variant })) return { reading: variant, shown: reading };
    }
  }
  if (lone && [own, ...soundChangeReadings(own)].some((variant) => lone.on.includes(variant))) return { kanjiOnly: true };
  return {};
}

function readingAsksIndex(form, reading) {
  if (!form || !reading) return false;
  const core = D.dict?.[form];
  return !core || kataToHira(String(core.r || '')) !== kataToHira(String(reading));
}

function readyTokenReading(token) {
  const door = readingForm(token);
  const forms = new Set();
  // R2 · a door the quick dictionary cannot answer for (another class's word read alike) asks the full one too
  if (readingAsksIndex(door.b, tokenReading(door)) || door.unfit) forms.add(door.b);
  // R2 · an inflected word the quick dictionary does not settle asks for its dictionary form's rows (they may read it, or
  // name its entry), and a する/ずる form the quick dictionary lacks for its other spelling too (解する → 解す)
  if (token?.b && token.b !== token.s && (!D.dict?.[token.b] || door.b !== token.b)) {
    forms.add(token.b);
    if (!D.dict?.[token.b]) forms.add(token.b.replace(/する$/u, 'す').replace(/ずる$/u, 'じる'));
  }
  // and for the word a form the dictionary may not list leads to (過せる → 過す)
  if (forms.has(door.b)) for (const other of otherLemmas(door)) if (!D.dict?.[other.b] || other.seq) forms.add(other.b);
  const asked = [...forms].filter((form) => form && !dictionaryAnsweredForm(form));
  // N2 · a te-form auxiliary asks for the rows and the senses its answer needs (teFormAnswer)
  const auxiliary = teFormAnswer(token, door)?.need ? ensureTeFormAnswer(token, door) : null;
  if (!asked.length && !auxiliary) return null;
  return Promise.all([...asked.map((form) => ensureDictionaryRowsForForm(form)), ...(auxiliary ? [auxiliary] : [])])
    .then(() => undefined, () => undefined);
}

function readingToken(token) {
  // R3 · and the door carries the sense its text uses (senseDoor)
  return senseDoor(token, readingTokenEntry(token));
}

function readingTokenEntry(token) {
  // R2 · the door is the token as its dictionary form, read the way the text reads it (readingForm)
  const door = readingForm(token);
  // N2 · a te-form auxiliary is its auxiliary's entry, once JMdict's senses for it are at hand (teFormAnswer)
  const auxiliary = teFormAnswer(token, door)?.door;
  if (auxiliary) return auxiliary;
  const own = tokenReading(door);
  if (!own || (door.seq != null && door.seq !== '') || (!readingAsksIndex(door.b, own) && !door.unfit) || !D.dictionaryIndex) return door;
  const rows = dictionaryRowsForForm(door.b);
  // R2 · once the full dictionary has answered for the spelling, a word no entry is read so for may still be named: the
  // dictionary form it leads to (解する → 解す, 書ける → 書く), a sound change of an entry's reading (いっ → いち), a lone
  // kanji (寺 じ)
  const unnamed = () => (!dictionaryAnsweredForm(door.b) ? door
    : alternateLemmaDoor(door) || (door.inflected ? door : soundChangeDoor(door) || door));
  if (!rows.length) return unnamed();
  // N · an entry read otherwise counts as missing: the door names the full dictionary's entry read the token's way, or
  // none — never the form's first row, whose meaning belongs to another reading (訳 read やく is not わけ · reason)
  if (D.dict[door.b] && !door.unfit) {
    const named = lookup(door.b, null, own)?.seq;
    return named ? { ...door, seq: String(named) } : unnamed();
  }
  // a spelling the core lacks: only the one entry that lists this reading and permits it with this spelling, by that
  // reading's own restriction (readerReadingFits); several stay the full entry's explicit choice (D11's own matcher).
  // R2 · for a dictionary form, several narrow to the one that fits the token (おく: 置く, never 奥 or 億)
  let read = dictionaryRowsReadAs(door.b, own);
  // R2 · an unfit door's entry is a verb, never the noun read alike (かえる: 帰る, 変える, 返る, 替える — never 蛙)
  if (door.unfit) read = read.filter((row) => (row[6] || []).some((gloss) => /^to /u.test(String(gloss))));
  // N2 · and so does an unfit word itself (a kana いる: 居る, the entry headed いる, never 要る or 射る)
  if ((door.inflected || door.unfit) && read.length > 1) read = narrowLemmaEntries(read, own, door.b, door.p);
  // several left: the card names them (the narrowed ones: 炊く · 焚く for a verb, never the nouns 卓 · 宅)
  if (read.length === 1) return { ...door, seq: String(read[0][0]) };
  if (read.length) return { ...door, several: [...new Set(read.map((row) => row[1]))] };
  // an unfit door no verb is read so for (Kawaguchi's 同じかるべき: かり is only nouns) says so, never the nouns' names
  return door.unfit && dictionaryAnsweredForm(door.b) ? { ...door, noFit: true } : unnamed();
}

function readerTokenAtIndex(index, reader = document.getElementById('reader')) {
  const sourceIndex = Number(index);
  if (!reader || !Number.isInteger(sourceIndex) || sourceIndex < 0) return null;
  return reader.querySelector(`.tok[data-index="${sourceIndex}"]`) ||
    [...reader.querySelectorAll('.tok[data-index-end]')].find(token =>
      Number(token.dataset.index) <= sourceIndex && sourceIndex <= Number(token.dataset.indexEnd)) || null;
}

/** R · a word the tokenizer cut in two (自動|車, 半|導体). A run of kanji pieces (nouns, prefixes, suffixes, adjectival
 * nouns; never across `bounded`) is read from its first piece: the longest stretch of at most four pieces whose joined
 * spelling is one core-dictionary word, read exactly as its pieces read, is that one word, and the reading goes on
 * after it. The core is fixed once the app has started, so a text is always cut the same way. A particle is never a
 * piece (今日|は stays two), nor a numeral (二〇二|六年 would cut a date apart). The piece right after a number is that
 * number's counter, so it starts no two-piece word (七年|後, never 七|年後; 1990年|代; 15世紀|末); a longer one it may
 * (47|都道府県). After a prefix that joined nothing the run is left as the tokenizer cut it: the prefix belongs to a
 * word the core lacks (駄菓子|屋, never 駄|菓子屋). A prefix or suffix written in kana is a piece too (お|礼, 兄|さん,
 * お|父|さん, 複雑|さ), under the same proof and only in a word with a kanji piece: a learner meets お父さん, and the card
 * of 父 alone, read ちち, would send them the wrong way. A kana prefix that joined nothing is passed over, so the word
 * after it is read as before. Returns the index of the last piece of the word that starts at `index`, or `index` when
 * none does. */
const READER_COMPOUND_POS = new Set(['名詞', '接頭辞', '接尾辞', '形状詞']);
function readerCompoundEnd(tokens, index, bounded = () => false) {
  const kanji = (token) => /^[\p{Script=Han}々〆ヶ]+$/u.test(token?.s || '');
  const numeral = (token) => /^[0-9０-９〇一二三四五六七八九十百千万億兆]+$/u.test(token?.s || '');
  const affix = (token) => (token?.p === '接頭辞' || token?.p === '接尾辞') && /^\p{Script=Hiragana}+$/u.test(token.s || '');
  const piece = (at) => !!tokens[at]?.r && READER_COMPOUND_POS.has(tokens[at].p) && (kanji(tokens[at]) || affix(tokens[at])) && !numeral(tokens[at]);
  if (!piece(index)) return index;
  let start = index;
  while (start > 0 && !bounded(start) && piece(start - 1)) start -= 1;
  for (let at = start; at <= index; at += 1) {
    const counter = at > 0 && !bounded(at) && numeral(tokens[at - 1]);
    let end = at, surface = tokens[at].s, reading = kataToHira(tokens[at].r), written = kanji(tokens[at]);
    for (let next = at + 1; next - at < 4 && !bounded(next) && piece(next); next += 1) {
      surface += tokens[next].s;
      reading += kataToHira(tokens[next].r);
      written ||= kanji(tokens[next]);
      const entry = D.dict[surface];
      if (written && entry && kataToHira(String(entry.r || '')) === reading && !(counter && next === at + 1)) end = next;
    }
    if (at === index) return end;
    // a prefix that joined nothing binds to a word the core does not know (駄菓子): the rest of its run stays as cut
    if (end === at && tokens[at].p === '接頭辞' && kanji(tokens[at])) return index;
    at = end;
  }
  return index;
}

/** The one token a joined run of the reader's stands for (readerRenderedTokens): a katakana run is a plain name-like
 * word, as before; a compound (readerCompoundEnd) is the core's content word, its pieces' readings over their kanji. */
function readerJoinedToken(pieces, end) {
  const surface = pieces.map(piece => piece.s).join('');
  const reading = pieces.map(piece => piece.r || '').join('');
  if (pieces.every(piece => /^[\p{Script=Katakana}ー]+$/u.test(piece.s || ''))) {
    return { s: surface, b: surface, p: '名詞', r: reading, f: [{ t: surface }], c: false, readerSourceEnd: end };
  }
  // a piece written in kana reads as it is written: its cell carries no reading over it
  return { s: surface, b: surface, p: '名詞', r: reading,
    f: pieces.flatMap(piece => piece.f?.length ? piece.f : /^\p{Script=Hiragana}+$/u.test(piece.s) ? [{ t: piece.s }] : [{ t: piece.s, r: piece.r }]),
    c: true, readerSourceEnd: end };
}

function readerRenderedTokens(p, crossRefs) {
  const result = [];
  const breaks = new Set(p.paras || []);
  const katakanaNoun = token => token?.p === '名詞' && /^[\p{Script=Katakana}ー]{2,}$/u.test(token.s || '');
  const bounded = index => breaks.has(index) || crossRefs?.doors.has(index) || crossRefs?.skip.has(index);
  for (let index = 0; index < p.tokens.length; index += 1) {
    const original = p.tokens[index];
    let end = index;
    const free = !crossRefs?.doors.has(index) && !crossRefs?.skip.has(index);
    if (katakanaNoun(original) && free) {
      while (end + 1 < p.tokens.length && !bounded(end + 1) && katakanaNoun(p.tokens[end + 1])) end += 1;
    }
    const pieces = p.tokens.slice(index, end + 1);
    if (end > index && pieces.some(piece => !piece.c)) {
      if (crossRefs?.protectedSpan?.(index, end)) {
        for (let at = index; at <= end; at += 1) result.push({ index: at, token: p.tokens[at] });
      } else result.push({ index, token: readerJoinedToken(pieces, end) });
      index = end;
      continue;
    }
    end = free ? readerCompoundEnd(p.tokens, index, bounded) : index;
    if (end > index) {
      if (crossRefs?.protectedSpan?.(index, end)) {
        for (let at = index; at <= end; at += 1) result.push({ index: at, token: p.tokens[at] });
      } else result.push({ index, token: readerJoinedToken(p.tokens.slice(index, end + 1), end) });
      index = end;
    } else result.push({ index, token: original });
  }
  return result;
}

/** A sentence of an article, shown anywhere outside the reader, is cut as the reader cuts it: where the reader owns
 * one dictionary word over several raw tokens (自動|車, お|父|さん), the line draws that one word, so a tap raises the card
 * the reader raises. The raw slice, its offsets and its return address stay; only display cells are folded. `groups`
 * maps the offset of a word's first piece to the reader's joined token and each later piece's offset to null.
 * Proof, or the pieces stay as the tokenizer cut them: the slice is the article's own tokens at its place; the reader
 * prints the word at exactly those pieces, read as its pieces read; no piece carries a note, a calendar group, an
 * author's reading or a pinned sense.
 * The marked word: `hit(offset)` says whether a token is marked. A word over a marked piece stays apart (株式 marked
 * in 株式|会社), unless it is the marked word itself, spelled by the pieces from ex.targetOffset: then `split` is true
 * and the mark belongs to the joined word at that offset (groups.get(ex.targetOffset) is that word). A word of kanji
 * alone that is spelled so but not proven is still reported as `split`, with nothing folded: the caller decides
 * whether its first piece may carry the whole word's mark (a learner's own or saved sentence: never). A selection
 * never moves to a different repeat when the intended one fails. */
function sentenceReaderCut(ex, source, target, annotations, calendarPlan, hit = () => false) {
  const tokens = ex.tokens, groups = new Map();
  const at = Number.isSafeInteger(ex.targetOffset) && ex.targetOffset >= 0 && ex.targetOffset < tokens.length &&
    hit(ex.targetOffset) ? ex.targetOffset : -1;
  const first = tokens[at];
  let end = at;
  if (first?.s && typeof target === 'string' && first.b !== target && first.s !== target && target.startsWith(first.s)) {
    let surface = first.s;
    while (end < at + 3 && surface.length < target.length && tokens[end + 1]?.s) surface += tokens[++end].s;
    if (surface !== target) end = at;
  }
  // a word of kanji alone is taken for split by its spelling; one with kana in it (お父さん) only where the reader proves it
  const spelled = end > at;
  const cut = { groups, split: spelled && /^[\p{Script=Han}々〆ヶ]+$/u.test(target) };
  if (!source || source.index !== ex.start || source.passage !== ex.passage ||
      !calendarPlan?.valid || calendarPlan.byIndex?.length !== tokens.length) return cut;
  const p = D.passages.find(row => row.id === source.passage);
  if (!p?.tokens || p.rubySource === 'markup' || ex.rubySource === 'markup' ||
      !tokens.every((token, i) => token === p.tokens[source.index + i])) return cut;
  for (const { index, token } of readerRenderedTokens(p, glossaryCrossRefPlan(p))) {
    const offset = index - source.index, last = token.readerSourceEnd - source.index;
    // a compound the core dictionary proves (c); a run of katakana, joined in the reader as a plain name, stays as cut
    if (!Number.isSafeInteger(last) || offset < 0 || last <= offset || last >= tokens.length || !token.c) continue;
    const pieces = tokens.slice(offset, last + 1);
    const own = spelled && offset === at && last === end && token.b === target && token.s === target;
    if (!own && pieces.some((_, i) => hit(offset + i))) continue;
    if (!token.r || !Array.isArray(token.f) || token.f.map(piece => piece?.t).join('') !== token.s ||
        kataToHira(token.f.map(piece => piece?.r || piece?.t).join('')) !== kataToHira(token.r)) continue;
    if (pieces.some((piece, i) => annotations.has(offset + i) || calendarPlan.byIndex[offset + i] ||
        piece.rs === 'markup' || piece.seq != null || piece.sense != null)) continue;
    if (pieces.map(piece => piece.s).join('') !== token.s ||
        pieces.map(piece => piece.r || '').join('') !== token.r) continue;
    groups.set(offset, token);
    for (let i = offset + 1; i <= last; i += 1) groups.set(i, null);
    if (own) cut.split = true;
  }
  if (cut.split && !groups.get(at)) groups.clear();
  return cut;
}

function dictionaryAnsweredForm(form = '') {
  return !!form && !!D.dictionaryIndex && (D.dictionaryMode === 'main' || !!D.dictionaryCompleteForms?.has(String(form)));
}

function readerDoorGloss(door, token = door) {
  if (door.readerPending) return '';
  const kanji = door.kanjiOnly ? D.kanji?.[door.b] : null;
  if (kanji) return String(kanji.m || '').toLowerCase();
  const record = readerQuickRecordAsRead(door);
  return record?.m?.length ? inlineGloss(record) : readerStudyNote(token, door)?.lead || '';
}

function readerDoorLead(door, token = door) {
  if (door.readerPending) return '';
  const kanji = door.kanjiOnly ? D.kanji?.[door.b] : null;
  if (kanji) return String(kanji.m || '').toLowerCase();
  const note = readerStudyNote(token, door);
  if (note) return note.lead;
  // These first senses need the qualifier distinguishing a device screen,
  // a written classic, cold water or a negative. Keep the dictionary's line.
  const sense = door.sense;
  if (sense?.glosses?.[0] && ((sense.seq === '1527110' && sense.k === 1) ||
      (sense.k === 0 && ['1197610', '1265860', '1371260'].includes(sense.seq))) &&
      TOKEN_CONTEXT.get(token)?.passage) return sense.glosses[0];
  // The parenthetical is essential in “to do for (the sake of someone else)”
  // and “I want (you, them, etc.) to (do)”. Keep the verified phrase intact.
  if ((door.te || door.b === 'ほしい') && door.sense?.why?.includes('phrase') && door.sense.glosses?.[0]) {
    return door.sense.glosses[0];
  }
  return boxLeadGloss(readerQuickRecordAsRead(door));
}

function readerGlossLine(token) {
  // Ladder R2 · the sense its sentence uses, followed to its answer (tokenGlossLine); its spoken state follows the row
  return tokenGlossLine(token, (line) => {
    const word = line.closest('.tok[data-index]');
    if (word) nameReaderToken(word, token, Number(word.dataset.index), 'word');
  });
}

function tapLadderHint() {
  // G5 · a hold keeps the word (hold = seal) and opens its strip
  return tx('タップするたびに、読み、意味、詳しい項目へと進みます。長押し（または右クリック）で保存し、ほかの操作も。',
    'Tap for the reading, tap again for the meaning, then open the word. Press and hold to save it, and for more.');
}

function readerWordHint() {
  return tx('Enterで次の表示へ。Shift+F10で保存とほかの操作。Ctrl+Enterで詳しい項目。',
    'Enter: next word layer · Shift+F10: save and more · Ctrl+Enter: full entry');
}

function readerTokenState(token, index, kind) {
  if (kind === 'named') return S.revealed?.has(index) ? token.r || '' : '';
  if (kind !== 'word') return '';
  const showing = S.dials.furigana === 2 || S.revealed?.has(index);
  if (!showing && !S.glossed?.has(index)) return '';
  // R2 · the word's door (readingToken): an inflected word speaks for its dictionary form read the text's way
  const door = readingToken(token);
  const kanji = door.kanjiOnly ? D.kanji?.[door.b] : null;
  // N · as the text reads it: a word whose entry at hand is read otherwise says no meaning of another reading
  const quick = kanji ? null : readerQuickRecord(door);
  const record = kanji ? null : readerQuickRecordAsRead(door, quick);
  const parts = [];
  // R · the reading said is the one its ruby shows: the token's own, where its entry is read otherwise (R2: an inflected
  // word's ruby is its own reading too, never another row's reading of its dictionary form)
  const own = door.shown || tokenReading(door);
  const said = token.b && token.b !== token.s ? String(token.r || '')
    : own && !(record?.r && kataToHira(String(record.r)) === kataToHira(own)) ? own : record?.r;
  if (showing && said && said !== token.s) parts.push(said);
  if (S.glossed?.has(index)) parts.push(kanji ? String(kanji.m || '').toLowerCase() : record?.m?.length ? boxLeadGloss(record)
    : readerStudyNote(token, door)?.lead || (quick && !record ? readerReadingMissText(door.b) : readerGlossMissText(door.b, door.r, door.several)));
  return parts.join(' · ');
}

function nameReaderToken(span, token, index, kind) {
  span.dataset.proseLabel = token.s || token.b;
  if (span.dataset.proseSelected === 'true') span.setAttribute('aria-label', token.s || token.b);
  else span.removeAttribute('aria-label');
  const state = readerTokenState(token, index, kind);
  const host = span.parentElement?.classList.contains('token-door') ? span.parentElement : null;
  let node = host?.querySelector(':scope > .tok-state') || null;
  if (state && host) {
    if (!node) { node = el('span', 'tok-state visually-hidden'); node.id = `tok-state-${index}`; host.append(node); }
    node.hidden = true;
    node.textContent = state;
  } else { node?.remove(); node = null; }
  const ids = kind === 'word' ? ['reader-help-kind', node?.id, 'reader-help-word']
    : [node?.id, kind === 'named' ? 'reader-help-named' : 'reader-help-lookup'];
  span.dataset.proseDescription = ids.filter(Boolean).join(' ');
  if (span.dataset.proseSelected === 'true') span.setAttribute('aria-describedby', span.dataset.proseDescription);
  else span.removeAttribute('aria-describedby');
}

function readerHelp() {
  const help = el('div', 'visually-hidden reader-help');
  for (const [id, text] of [['reader-help-kind', tx('語', 'word')], ['reader-help-word', readerWordHint()],
    ['reader-help-named', tx('Enterで次の表示へ。Shift+F10で保存とほかの操作。', 'Enter: next word layer · Shift+F10: save and more')],
    ['reader-help-lookup', tx('読みと意味', 'reading and meaning')]]) {
    const line = el('span', null, text); line.id = id; help.append(line);
  }
  return help;
}

function glossaryCrossRefPlan(p) {
  if (!p.tokens) return null;
  const skip = new Set();
  const doors = new Map();
  const toks = p.tokens;
  if (p.source === 'isa-yasashii-glossary') {
    for (let i = 0; i + 4 < toks.length; i++) {
      if (toks[i].s !== '(' && toks[i].s !== '（') continue;
      if (toks[i + 1]?.s !== 'No' || toks[i + 2]?.s !== '.') continue;
      if (!/^[0-9]+$/.test(toks[i + 3]?.s || '')) continue;
      if (toks[i + 4].s !== ')' && toks[i + 4].s !== '）') continue;
      const target = D.passages.find((x) => x.id === `yasashii:${Number(toks[i + 3].s)}`);
      for (let k = i; k <= i + 4; k++) skip.add(k);
      if (target) doors.set(i, target);
      i += 4;
    }
  }
  const marked = new Set(READER_SENSE_OFFSETS[p.id] || []);
  // Keep a reviewed meaning unless the whole word itself says it (金 “money” in お金).
  const reviewedGloss = (at) => {
    const side = D.senseSidecar && sidecarSense({ passage: p.id, index: at });
    if (!side?.seq) return '';
    const detail = D.dictionaryDetails?.get(side.seq);
    if (detail) return senseLed(senseGlosses(detail[3][side.k]), side.lead)[0];
    const row = dictionaryRowBySeq(side.seq);
    if (row) {
      // The index flattens glosses across senses. Each sense gives its start and count.
      const [start, count] = row[12]?.[side.k] || [];
      const lead = side.lead ?? 0;
      return lead < count ? row[6][start + lead] : '';
    }
    // Until the worker supplies this row the core only knows its own reading and first gloss.
    const piece = toks[at], core = D.dict[piece.b];
    return side.k === 0 && !side.lead && core?.r && core.r === piece.r ? core.m[0] : '';
  };
  const protectedSpan = (start, end) => {
    const surface = toks.slice(start, end + 1).map((token) => token.s || '').join('');
    for (let at = start; at <= end; at += 1) {
      if (marked.has(at)) {
        // Only a dictionary compound qualifies. A katakana run would become a plain name.
        if (!/\p{Script=Han}/u.test(surface)) return true;
        const gloss = reviewedGloss(at);
        if (!gloss || !D.dict[surface]?.m.includes(gloss)) return true;
      }
      const expression = senseExpression(toks[at], senseNeighbours(toks[at]));
      if (expression && expression.b !== surface) return true;
    }
    return false;
  };
  return { skip, doors, protectedSpan };
}

function readerLayerParagraph() {
  const paragraphs = [...document.querySelectorAll('#reader > [data-reader-prose]')].filter((node) => node.querySelector('.tok[data-index]'));
  if (!paragraphs.length) return null;
  const ceiling = Math.max(0, document.querySelector('#app > .chrome')?.getBoundingClientRect().bottom || 0);
  const floor = Math.min(innerHeight, document.getElementById('primary-tabs')?.getBoundingClientRect().top || innerHeight);
  const box = (node) => node.getBoundingClientRect();
  const onGlass = (node) => box(node).bottom > ceiling + 24 && box(node).top < floor - 24;
  const current = readerTakeCurrent();
  const own = current ? readerTokenAtIndex(current.index)?.closest('[data-reader-prose]') : null;
  if (own && onGlass(own)) return own;
  const line = ceiling + (floor - ceiling) / 3;
  return paragraphs.find((node) => box(node).top <= line && box(node).bottom >= line)
    || paragraphs.find((node) => box(node).top >= ceiling && onGlass(node)) || paragraphs.find(onGlass) || null;
}

function readerLayerReading(token) {
  const pairs = Array.isArray(token.f) && token.f.length ? token.f : null;
  return pairs ? pairs.map((pair) => pair.r || pair.t).join('') : String(token.s || '');
}

function readingExpected(view) {
  return view ? recordNoteExpected(view) : { heads: [], tombstones: [], activeRestoreGenerations: [] };
}

function readingPlaceFailure(status, error) {
  status.textContent = ['reading-position-superseded', 'reading-position-choice-required'].includes(error?.code)
    ? tx('保存した場所が変わった。表示を確認して、続ける場所を選ぶ。', 'Your saved places changed. Check the choices and choose where to continue.')
    : tx('この場所を確認できなかった。保存した場所は残っている。', 'This place could not be verified. Your saved places are preserved.');
}

function thesClusters() {
  const out = [];
  for (const [w, edges] of Object.entries(D.sem)) {
    const near = edges.filter((e) => THES_RELS.includes(e.rel));
    if (near.length) out.push({ w, near });
  }
  // a paper thesaurus orders by reading, not by codepoint
  const key = (c) => lookup(c.w)?.r || c.w;
  out.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  // M10 · the groups whose head word is nearest the learner's level first, in reading order within that (a stable
  // sort; nothing removed; with no level chosen, reading order alone)
  return typeof nearLevelFirst === 'function' ? nearLevelFirst(out, (c) => wordLevelNumber(c.w)) : out;
}

function renderThesaurus(main) {
  // the word-web room: the plate first (window.openWordWeb lands here), the
  // paper thesaurus beneath it as the room's index of hand-written clusters
  main.append(el('h1', 'view-title ww-room-title', tx(...ROOM_NAMES.rooms.thesaurus)));
  const web = renderWordWeb({ room: true });
  if (web) main.append(web);
  main.append(el('h2', 'eyebrow thes-title', tx('類語辞典', 'Thesaurus')));
  const clusters = thesClusters();
  const sub = el('p', 'shelf-snippet intro');
  sub.textContent = tx(
    `${clusters.length} 語群。どの語もそのまま項目へひらく。`,
    `${clusters.length} groups of near words and how they differ. Any word opens its full entry.`,
  );
  main.append(sub);
  const PAGE = 12;
  const limit = Math.max(PAGE, S.thesShown || PAGE);
  for (const { w, near } of clusters.slice(0, limit)) {
    const block = el('div', 'thes-block');
    const rec = lookup(w);
    const head = el('button', 'thes-head');
    head.type = 'button';
    head.dataset.thes = w;
    head.append(el('span', 'thes-word', w));
    if (rec?.r && rec.r !== w) head.append(el('span', 'thes-reading', rec.r));
    if (rec?.m?.length) head.append(el('span', 'thes-gloss', rec.m[0]));
    head.addEventListener('click', () => go({ t: 'word', id: w }));
    block.append(head);
    for (const edge of near) {
      const row = el('button', 'sem-row');
      row.type = 'button';
      row.dataset.thesRow = edge.w;
      row.append(el('span', 'sem-word', edge.w));
      if (edge.rel !== 'syn') row.append(el('span', 'thes-rel', tx(...REL[edge.rel])));
      row.append(el('span', 'sem-note', edge.note));
      row.addEventListener('click', () => go({ t: 'word', id: edge.w }));
      block.append(row);
    }
    main.append(block);
  }
  if (clusters.length > limit) {
    const more = el('button', 'more-row list-more', tx(`さらに ${Math.min(PAGE, clusters.length - limit)} 群を見る · 残り ${clusters.length - limit}`, `Show more · ${clusters.length - limit} left`));
    more.type = 'button';
    more.id = 'thes-show-more';
    more.addEventListener('click', () => { S.thesShown = limit + PAGE; render(); });
    main.append(more);
  }
}

function hiraToKata(s) {
  return String(s || '').replace(/[぀-ゖ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + KATA_TO_HIRA_OFFSET));
}

function normalizeGloss(s) {
  let bare = String(s).toLowerCase();
  // the regex work is the whole index-build cost, and ~80% of glosses are
  // already clean — so pay for it only when the string actually needs it.
  if (GLOSS_MESSY.test(bare)) {
    bare = bare.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ');
  }
  bare = bare.trim();
  const sp = bare.indexOf(' ');
  if (sp > 0 && GLOSS_LEAD.has(bare.slice(0, sp))) return bare.slice(sp + 1);
  return bare;
}

/* A finite inflected-form fallback. It is not a tokenizer: for a Japanese
 * query it undoes known endings by rule, one after another (出しかねません:
 * ません → 出しかね, the stem of 出しかねる; かねる after a stem → 出し, the
 * stem of 出す), and proposes the dictionary spellings the query can be built
 * from, auxiliaries included (かねる). Every proposed spelling is then checked
 * against the real dictionary rows; nothing here creates an entry or claims
 * which homograph the user meant.
 *
 * A rule is [ending, replacement, the form kinds it applies to, the kind it
 * makes, 'aux' when the ending is itself a dictionary word]. Kinds: any (the
 * query as typed), v1 / v5 / vs / vk / adj (dictionary forms: ichidan, godan,
 * する, 来る, i-adjective), n (the word a する verb is made on), masu (the
 * stem before ます), neg (the stem before
 * ない), te (a form ending て/で), ta (a form ending た/だ). */
let INFLECTION_ROWS = null;
const INFLECTION_RULES = [
  // polite, wishing, while, imperative of respect: the stem before ます
  ['ませんでした', '', 'any', 'masu'],
  ['ません', '', 'any', 'masu'],
  ['ました', '', 'any', 'masu'],
  ['ましょう', '', 'any', 'masu'],
  ['まして', '', 'any', 'masu'],
  ['ます', '', 'any', 'masu'],
  ['なさい', '', 'any', 'masu'],
  ['ながら', '', 'any', 'masu'],
  ['たい', '', 'any adj', 'masu'],
  ['たがる', '', 'any v5', 'masu'],
  // i-adjectives (and ない, たい, which inflect as they do)
  ['くありませんでした', 'い', 'any', 'adj'],
  ['くありません', 'い', 'any', 'adj'],
  ['くなかった', 'い', 'any', 'adj'],
  ['くない', 'い', 'any', 'adj'],
  ['かったです', 'い', 'any', 'adj'],
  ['かった', 'い', 'any ta', 'adj'],
  ['くて', 'い', 'any te', 'adj'],
  ['ければ', 'い', 'any', 'adj'],
  ['かろう', 'い', 'any', 'adj'],
  ['いです', 'い', 'any', 'adj'],
  ['く', 'い', 'any', 'adj'],
  // negative: the stem before ない
  ['ない', '', 'any adj', 'neg'],
  ['ないで', '', 'any', 'neg'],
  ['ずに', '', 'any', 'neg'],
  ['ず', '', 'any', 'neg'],
  ['ぬ', '', 'any', 'neg'],
  // passive, potential, causative: ichidan verbs made on another stem
  ['させる', 'する', 'any v1', 'vs'],
  ['させる', '', 'any v1', 'neg'],
  ['せる', '', 'any v1', 'neg'],
  ['される', '', 'any v1', 'neg'],
  ['られる', '', 'any v1', 'neg'],
  ['れる', '', 'any v1', 'neg'],
  ['える', 'う', 'any v1', 'v5'],
  ['ける', 'く', 'any v1', 'v5'],
  ['げる', 'ぐ', 'any v1', 'v5'],
  ['せる', 'す', 'any v1', 'v5'],
  ['てる', 'つ', 'any v1', 'v5'],
  ['ねる', 'ぬ', 'any v1', 'v5'],
  ['べる', 'ぶ', 'any v1', 'v5'],
  ['める', 'む', 'any v1', 'v5'],
  ['れる', 'る', 'any v1', 'v5'],
  // auxiliaries after the te-form: the te-form
  ['ている', 'て', 'any v1', 'te'],
  ['でいる', 'で', 'any v1', 'te'],
  ['てる', 'て', 'any v1', 'te'],
  ['ておく', 'て', 'any v5', 'te'],
  ['でおく', 'で', 'any v5', 'te'],
  ['とく', 'て', 'any v5', 'te'],
  ['どく', 'で', 'any v5', 'te'],
  ['てしまう', 'て', 'any v5', 'te'],
  ['でしまう', 'で', 'any v5', 'te'],
  ['ちゃう', 'て', 'any v5', 'te'],
  ['じゃう', 'で', 'any v5', 'te'],
  ['てみる', 'て', 'any v1', 'te'],
  ['でみる', 'で', 'any v1', 'te'],
  ['ていく', 'て', 'any v5', 'te'],
  ['でいく', 'で', 'any v5', 'te'],
  ['てくる', 'て', 'any vk', 'te'],
  ['でくる', 'で', 'any vk', 'te'],
  ['てある', 'て', 'any v5', 'te'],
  ['てもらう', 'て', 'any v5', 'te'],
  ['でもらう', 'で', 'any v5', 'te'],
  ['てくれる', 'て', 'any v1', 'te'],
  ['でくれる', 'で', 'any v1', 'te'],
  ['てあげる', 'て', 'any v1', 'te'],
  ['であげる', 'で', 'any v1', 'te'],
  ['ていただく', 'て', 'any v5', 'te'],
  ['でいただく', 'で', 'any v5', 'te'],
  ['てほしい', 'て', 'any adj', 'te'],
  ['でほしい', 'で', 'any adj', 'te'],
  ['てください', 'て', 'any', 'te'],
  ['でください', 'で', 'any', 'te'],
  // past conditional and listing: the past
  ['たら', 'た', 'any', 'ta'],
  ['だら', 'だ', 'any', 'ta'],
  ['たり', 'た', 'any', 'ta'],
  ['だり', 'だ', 'any', 'ta'],
  // te-form and past: the dictionary form
  ['って', 'う', 'any te', 'v5'],
  ['って', 'つ', 'any te', 'v5'],
  ['って', 'る', 'any te', 'v5'],
  ['って', 'く', 'any te', 'v5'],
  ['いて', 'く', 'any te', 'v5'],
  ['いで', 'ぐ', 'any te', 'v5'],
  ['して', 'す', 'any te', 'v5'],
  ['して', 'する', 'any te', 'vs'],
  ['んで', 'む', 'any te', 'v5'],
  ['んで', 'ぶ', 'any te', 'v5'],
  ['んで', 'ぬ', 'any te', 'v5'],
  ['きて', 'くる', 'any te', 'vk'],
  ['て', 'る', 'any te', 'v1'],
  ['った', 'う', 'any ta', 'v5'],
  ['った', 'つ', 'any ta', 'v5'],
  ['った', 'る', 'any ta', 'v5'],
  ['った', 'く', 'any ta', 'v5'],
  ['いた', 'く', 'any ta', 'v5'],
  ['いだ', 'ぐ', 'any ta', 'v5'],
  ['した', 'す', 'any ta', 'v5'],
  ['した', 'する', 'any ta', 'vs'],
  ['んだ', 'む', 'any ta', 'v5'],
  ['んだ', 'ぶ', 'any ta', 'v5'],
  ['んだ', 'ぬ', 'any ta', 'v5'],
  ['きた', 'くる', 'any ta', 'vk'],
  ['た', 'る', 'any ta', 'v1'],
  // conditional and volitional
  ['えば', 'う', 'any', 'v5'],
  ['けば', 'く', 'any', 'v5'],
  ['げば', 'ぐ', 'any', 'v5'],
  ['せば', 'す', 'any', 'v5'],
  ['てば', 'つ', 'any', 'v5'],
  ['ねば', 'ぬ', 'any', 'v5'],
  ['べば', 'ぶ', 'any', 'v5'],
  ['めば', 'む', 'any', 'v5'],
  ['れば', 'る', 'any', 'v1'],
  ['れば', 'る', 'any', 'v5'],
  ['しよう', 'する', 'any', 'vs'],
  ['こよう', 'くる', 'any', 'vk'],
  ['よう', 'る', 'any', 'v1'],
  ['おう', 'う', 'any', 'v5'],
  ['こう', 'く', 'any', 'v5'],
  ['ごう', 'ぐ', 'any', 'v5'],
  ['そう', 'す', 'any', 'v5'],
  ['とう', 'つ', 'any', 'v5'],
  ['のう', 'ぬ', 'any', 'v5'],
  ['ぼう', 'ぶ', 'any', 'v5'],
  ['もう', 'む', 'any', 'v5'],
  ['ろう', 'る', 'any', 'v5'],
  // a verb that follows a stem (出しかねる, 読み切る, 食べ過ぎる): the stem, and the verb itself
  ['かねる', '', 'any v1', 'masu', 'aux'],
  ['兼ねる', '', 'any v1', 'masu', 'aux'],
  ['すぎる', '', 'any v1', 'masu', 'aux'],
  ['過ぎる', '', 'any v1', 'masu', 'aux'],
  ['はじめる', '', 'any v1', 'masu', 'aux'],
  ['始める', '', 'any v1', 'masu', 'aux'],
  ['つづける', '', 'any v1', 'masu', 'aux'],
  ['続ける', '', 'any v1', 'masu', 'aux'],
  ['おえる', '', 'any v1', 'masu', 'aux'],
  ['終える', '', 'any v1', 'masu', 'aux'],
  ['かける', '', 'any v1', 'masu', 'aux'],
  ['掛ける', '', 'any v1', 'masu', 'aux'],
  ['きれる', '', 'any v1', 'masu', 'aux'],
  ['切れる', '', 'any v1', 'masu', 'aux'],
  ['わすれる', '', 'any v1', 'masu', 'aux'],
  ['忘れる', '', 'any v1', 'masu', 'aux'],
  ['そびれる', '', 'any v1', 'masu', 'aux'],
  ['あげる', '', 'any v1', 'masu', 'aux'],
  ['上げる', '', 'any v1', 'masu', 'aux'],
  ['つける', '', 'any v1', 'masu', 'aux'],
  ['付ける', '', 'any v1', 'masu', 'aux'],
  ['きる', '', 'any v5', 'masu', 'aux'],
  ['切る', '', 'any v5', 'masu', 'aux'],
  ['だす', '', 'any v5', 'masu', 'aux'],
  ['出す', '', 'any v5', 'masu', 'aux'],
  ['おわる', '', 'any v5', 'masu', 'aux'],
  ['終わる', '', 'any v5', 'masu', 'aux'],
  ['こむ', '', 'any v5', 'masu', 'aux'],
  ['込む', '', 'any v5', 'masu', 'aux'],
  ['あう', '', 'any v5', 'masu', 'aux'],
  ['合う', '', 'any v5', 'masu', 'aux'],
  ['なおす', '', 'any v5', 'masu', 'aux'],
  ['直す', '', 'any v5', 'masu', 'aux'],
  ['そこなう', '', 'any v5', 'masu', 'aux'],
  ['損なう', '', 'any v5', 'masu', 'aux'],
  ['まくる', '', 'any v5', 'masu', 'aux'],
  ['ぬく', '', 'any v5', 'masu', 'aux'],
  ['抜く', '', 'any v5', 'masu', 'aux'],
  ['とおす', '', 'any v5', 'masu', 'aux'],
  ['通す', '', 'any v5', 'masu', 'aux'],
  ['つくす', '', 'any v5', 'masu', 'aux'],
  ['尽くす', '', 'any v5', 'masu', 'aux'],
  ['まわる', '', 'any v5', 'masu', 'aux'],
  ['回る', '', 'any v5', 'masu', 'aux'],
  ['あがる', '', 'any v5', 'masu', 'aux'],
  ['上がる', '', 'any v5', 'masu', 'aux'],
  ['かえす', '', 'any v5', 'masu', 'aux'],
  ['返す', '', 'any v5', 'masu', 'aux'],
  ['つく', '', 'any v5', 'masu', 'aux'],
  ['付く', '', 'any v5', 'masu', 'aux'],
  ['やすい', '', 'any adj', 'masu', 'aux'],
  ['にくい', '', 'any adj', 'masu', 'aux'],
  ['づらい', '', 'any adj', 'masu', 'aux'],
  ['がたい', '', 'any adj', 'masu', 'aux'],
  ['難い', '', 'any adj', 'masu', 'aux'],
  // a する verb: the word before する (勉強する: 勉強)
  ['する', '', 'any vs', 'n'],
  // a stem: the dictionary form
  ['い', 'う', 'masu', 'v5'],
  ['き', 'く', 'masu', 'v5'],
  ['ぎ', 'ぐ', 'masu', 'v5'],
  ['し', 'す', 'masu', 'v5'],
  ['ち', 'つ', 'masu', 'v5'],
  ['に', 'ぬ', 'masu', 'v5'],
  ['び', 'ぶ', 'masu', 'v5'],
  ['み', 'む', 'masu', 'v5'],
  ['り', 'る', 'masu', 'v5'],
  ['し', 'する', 'masu', 'vs'],
  ['き', 'くる', 'masu', 'vk'],
  ['', 'る', 'masu', 'v1'],
  ['わ', 'う', 'neg', 'v5'],
  ['か', 'く', 'neg', 'v5'],
  ['が', 'ぐ', 'neg', 'v5'],
  ['さ', 'す', 'neg', 'v5'],
  ['た', 'つ', 'neg', 'v5'],
  ['な', 'ぬ', 'neg', 'v5'],
  ['ば', 'ぶ', 'neg', 'v5'],
  ['ま', 'む', 'neg', 'v5'],
  ['ら', 'る', 'neg', 'v5'],
  ['し', 'する', 'neg', 'vs'],
  ['さ', 'する', 'neg', 'vs'],
  ['せ', 'する', 'neg', 'vs'],
  ['こ', 'くる', 'neg', 'vk'],
  ['', 'る', 'neg', 'v1'],
];

function dictionaryInflectionCandidates(query) {
  const q = String(query || '').trim();
  if (!q || q.length > 24 || !/[一-鿌぀-ゖァ-ヺ]/.test(q)) return [];
  const rules = INFLECTION_ROWS || (INFLECTION_ROWS = INFLECTION_RULES.map(([ending, replacement, kinds, made, aux]) =>
    ({ ending, replacement, kinds: new Set(kinds.split(' ')), made, aux: aux === 'aux' })));
  const dictionaryKinds = new Set(['v1', 'v5', 'vs', 'vk', 'adj', 'n']);
  const out = new Set();
  const add = (value) => {
    const form = String(value || '');
    if (form.length >= 2 && form.length <= 24) out.add(form);
  };
  // breadth first, so the forms the fewest steps away come first; bounded so a long query cannot run away
  const start = kataToHira(q);
  const seen = new Set([`${start}|any`]);
  const queue = [[start, 'any', 0]];
  for (let at = 0; at < queue.length && seen.size < 600; at += 1) {
    const [form, kind, depth] = queue[at];
    if (dictionaryKinds.has(kind)) add(form);
    if (depth >= 8) continue;
    for (const rule of rules) {
      if (!rule.kinds.has(kind) || !form.endsWith(rule.ending)) continue;
      const stem = form.slice(0, form.length - rule.ending.length);
      const next = stem + rule.replacement;
      if (!next || (rule.aux && !stem)) continue;
      if (rule.aux) add(rule.ending);
      const key = `${next}|${rule.made}`;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push([next, rule.made, depth + 1]);
    }
  }
  return [...out];
}

function dictionarySearchContext(query) {
  const q = String(query || '').trim();
  const hasKanji = /[一-鿌]/.test(q);
  const hasKana = /[぀-ゖァ-ヺ]/.test(q);
  const qh = hasKana ? kataToHira(q) : ROMAJI(q);
  return {
    q,
    hasKanji,
    hasKana,
    qh,
    qk: qh ? hiraToKata(qh) : null,
    ql: q.toLowerCase(),
    qn: hasKanji || hasKana ? '' : normalizeGloss(q),
    inflections: dictionaryInflectionCandidates(q),
  };
}

function dictionaryQueryKey(query) {
  return String(query || '').trim();
}

function dictionaryQueryError(query) {
  const key = dictionaryQueryKey(query);
  return D.dictionaryError || D.dictionarySearchErrors?.get(key) || null;
}

function dictionaryQueryToken(query) {
  const key = dictionaryQueryKey(query);
  if (dictionaryQueryError(key)) return 'error';
  if (dictionaryQueryOpening(key)) return 'opening';
  if (D.dictionarySearchCache?.has(key)) return 'full';
  return D.dictionaryState || 'core';
}

function activeDictionaryQuery() {
  const nav = document.getElementById('nav-search-input');
  if (nav?.value.trim()) return dictionaryQueryKey(nav.value);
  if (S.view === 'shelf') return dictionaryQueryKey(S.query);
  return '';
}

function readerTokenAt(articleId, index) {
  const p = D.passages?.find((entry) => entry.id === articleId);
  if (!p?.tokens || !Number.isInteger(index) || !p.tokens[index]) return null;
  const span = typeof document !== 'undefined' ? document.querySelector(`#reader .tok[data-index="${index}"]`) : null;
  const end = span?.dataset.indexEnd != null ? Number(span.dataset.indexEnd) : null;
  if (!Number.isInteger(end) || end <= index) return p.tokens[index];
  return readerJoinedToken(p.tokens.slice(index, end + 1), end);
}

function readerTokenNode(token) {
  if (!token || !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(String(token.s || ''))) return null;
  if (!token.c && PARTICLE_BY_SURFACE[token.s]) return null;
  const door = readingToken(token);
  if (!door || door.kanjiOnly || !nonEmptyString(door.b)) return null;
  return { t: 'word', id: door.b, ...(door.seq != null && door.seq !== '' ? { seq: String(door.seq) } : {}), reading: tokenReading(door) || '' };
}

function dictionaryEpoch() {
  return `${D.dictionaryIndex ? 1 : 0}:${D.dictionaryMode || ''}:${D.dictionaryState || ''}:${D.dictionaryCompleteForms?.size || 0}:${D.dictionaryByForm?.size || 0}`;
}

function yomiVariantsOf(ch) {
  if (yomiVariantCache.has(ch)) return yomiVariantCache.get(ch);
  const k = D.kanji?.[ch];
  const out = [];
  const add = (reading, type) => {
    const base = kataToHira(reading).replace(/-/g, '');
    if (!base) return;
    const seen = new Set();
    const sokuon = base.length >= 2 && 'つちくき'.includes(base.at(-1)) ? base.slice(0, -1) + 'っ' : null;
    for (const v of sokuon ? [base, sokuon] : [base]) {
      for (const head of [v[0], YOMI_DAKUTEN[v[0]], YOMI_HANDAKU[v[0]]]) {
        if (!head) continue;
        const form = head + v.slice(1);
        if (!seen.has(form)) {
          seen.add(form);
          out.push([form, type]);
        }
      }
    }
  };
  for (const on of k?.on || []) add(on, 'on');
  for (const kun of k?.kun || []) {
    add(kun.split('.')[0], 'kun'); // the stem alone (compound position)
    if (kun.includes('.')) add(kun.replace('.', ''), 'kun'); // stem + okurigana
  }
  out.sort((a, b) => b[0].length - a[0].length); // greedy: longest first
  yomiVariantCache.set(ch, out);
  return out;
}

function yomiReadingType(word, reading) {
  const target = kataToHira(reading || '');
  if (!target) return '熟';
  const chars = [...word];
  const step = (ci, rest, sawOn, sawKun) => {
    if (ci === chars.length) return rest === '' ? { sawOn, sawKun } : null;
    const ch = chars[ci];
    if (!/[一-鿿々]/.test(ch)) {
      const lit = kataToHira(ch);
      return rest.startsWith(lit) ? step(ci + 1, rest.slice(lit.length), sawOn, sawKun) : null;
    }
    const source = ch === '々' ? chars[ci - 1] : ch;
    for (const [form, type] of source ? yomiVariantsOf(source) : []) {
      if (!rest.startsWith(form)) continue;
      const hit = step(ci + 1, rest.slice(form.length), sawOn || type === 'on', sawKun || type === 'kun');
      if (hit) return hit;
    }
    return null;
  };
  const parsed = step(0, target, false, false);
  if (!parsed) return '熟';
  if (parsed.sawOn && parsed.sawKun) return '混';
  return parsed.sawOn ? '音' : '訓';
}

function exampleIdentity(id, node = null) {
  const key = String(id || '');
  const forms = new Set(key ? [key] : []);
  const own = node && node.id === key ? node : { t: 'word', id: key };
  const selected = !!(own.reading || own.seq);
  const core = D.dict?.[key];
  const letters = exampleKanji(key);
  const typed = kataToHira(String(own.reading || ''));
  const entries = key && D.dictionaryIndex ? dictionaryRowsForForm(key) : [];
  // A spelling can have several dictionary entries. An explicit reading is a
  // constraint even before the selected row has been loaded by the worker.
  const rows = !key || !D.dictionaryIndex ? [] : typed && !own.seq
    ? entries.filter(row => dictionaryReadingSupportsForm(row, typed, key))
    : dictionaryDetailRowsFor({ ...own });
  const shown = typed || kataToHira(String(own.seq ? rows[0]?.[5]?.[0] || '' : core?.r || rows[0]?.[5]?.[0] || ''));
  const missing = !!own.seq && !shown;
  const kanaHead = !letters && READER_KANA.test(key);
  const candidates = kanaHead && selected
    ? entries.filter(row => dictionaryReadingSupportsForm(row, shown, key)) : [];
  // Only a complete lookup can rule out a second ならう (習う vs 倣う).
  // For a shared reading, use a tagged token or its own written lemma.
  const certain = candidates.length === 1 && (!own.seq || String(candidates[0][0]) === String(own.seq));
  const ambiguous = kanaHead && selected && !certain;
  const supports = (row, form) => dictionaryReadingSupportsForm(row, shown, form);
  const taggedForms = new Set();
  if (core?.alt && (!selected || (kataToHira(core.r || '') === shown &&
      (certain || (!kanaHead && own.seq)) && rows.some(row => supports(row, core.alt))))) forms.add(core.alt);
  if (kanaHead && own.seq) {
    const named = candidates.some(row => String(row[0]) === String(own.seq));
    for (const row of rows) {
      for (const form of row[4] || []) {
        if (!supports(row, form)) continue;
        // A worker can return one entry before the list of competing entries.
        // Until the full list is known, a written alias needs its own sense tag.
        const shared = !named || candidates.some(other => String(other[0]) !== String(own.seq) && supports(other, form));
        (shared ? taggedForms : forms).add(form);
      }
    }
  }
  // A dictionary entry groups spellings for several senses. Keep okurigana
  // variants, but never let the alias 着く stand in for 履く or 空く for 開く.
  // A partially kana spelling can be completed with its own kanji (引きかえす).
  const sameSpelling = (form) => {
    const chars = exampleKanji(form);
    if (letters === chars) return true;
    if (!letters || !chars) return false;
    const [shorter, longer] = letters.length < chars.length ? [letters, chars] : [chars, letters];
    const partial = letters.length < chars.length ? key : form;
    if (shorter.length === longer.length || !/[ぁ-んァ-ン]/u.test(partial)) return false;
    let at = 0;
    for (const c of longer) if (c === shorter[at]) at += 1;
    return at === shorter.length;
  };
  for (const row of rows) {
    const written = Array.isArray(row?.[4]) ? row[4] : [];
    for (const form of written.length ? written : row[5] || []) {
      if (!sameSpelling(form)) continue;
      if (written.length && shown && !dictionaryReadingSupportsForm(row, shown, form)) continue;
      forms.add(form);
    }
  }
  // KT-6 (the lead's final ruling, 05:4x): the word's own entry is the one entry that writes its key with the word's own
  // reading and sense (exampleOwnRows; never a homograph: 首's こうべ entry is 頭's, 才's sense is not 歳's). Of its
  // spellings only those written with the key's own kanji are the word's (another okurigana: 押さえる, 代わる, 或る): a
  // sentence written with other kanji does not hold this word's written form (依る is not 因る, 機械 is not 器械, 表す is
  // not 現す), whatever entry the dictionary files it under. Never another entry's spelling.
  for (const row of exampleOwnRows(key)) {
    if (own.seq && String(own.seq) !== String(row[0])) continue;
    for (const form of row[4]) {
      if (exampleKanji(form) === letters && dictionaryReadingSupportsForm(row, shown, form)) forms.add(form);
    }
  }
  const readings = shown ? new Set([shown]) : null;
  if (!selected && readings && !letters) {
    for (const row of rows) {
      if (!row[4]?.length) for (const yomi of row[5] || []) readings.add(kataToHira(yomi));
    }
  }
  // Default pages may also show another attested pronunciation of the same
  // sense (私, 明日). A page opened on a particular reading keeps that reading.
  const others = [];
  if (shown && letters && D.dictionaryIndex) {
    const writtenRows = entries.filter((row) => Array.isArray(row?.[4]) && row[4].includes(key));
    const read = (row) => (row[5] || []).map((yomi) => kataToHira(String(yomi)));
    // Shared English glosses are not lexical identity (入る いる and はいる).
    const mine = writtenRows.filter(row => supports(row, key) && (!own.seq || String(own.seq) === String(row[0])));
    const said = new Set([shown, ...mine.flatMap(read)]);
    for (const row of writtenRows) {
      if (mine.includes(row)) {
        if (!selected) for (const yomi of read(row)) {
          if (dictionaryReadingSupportsForm(row, yomi, key)) readings.add(yomi);
        }
        continue;
      }
      for (const yomi of read(row)) if (!said.has(yomi)) others.push(yomi);
    }
  }
  const stem = exampleReadingStem(key, shown);
  const foreign = { whole: new Set(others), stems: new Set(others.map((yomi) => exampleReadingStem(key, yomi)).filter((yomi) => yomi && yomi !== stem)) };
  // a kana spelling is the same spelling in either kana: ドキドキ is どきどき, ガン is がん (癌)
  const kana = new Set([...forms].filter((form) => READER_KANA.test(form)).map((form) => kataToHira(form)));
  // The bank may join the letters of an initialism (ＣＭ, ＢＧＭ) in its reading.
  if (readings && /^[Ａ-ＺA-Z]{2,}$/u.test(key)) {
    for (const yomi of readings) if (yomi.includes('・')) readings.add(yomi.replaceAll('・', ''));
  }
  return { forms, kana, readings, foreign, selected, ambiguous, missing, taggedForms, seq: own.seq ? String(own.seq) : '' };
}

/** What the kanji of a word is read as, without the kana written after it: ひらく on 開く is ひら. */
function exampleReadingStem(form, reading) {
  const tail = kataToHira(String(form || '').match(/[\u3041-\u30ff]*$/u)?.[0] || '');
  return tail && reading.endsWith(tail) ? reading.slice(0, -tail.length) : reading;
}

function exampleKanji(form) {
  return (String(form || '').match(/\p{Script=Han}/gu) || []).join('');
}

function exampleSenseKey(gloss) {
  return normalizeGloss(String(gloss || '')).replace(/[.…]+/gu, ' ').replace(/\s+/gu, ' ').trim();
}

function exampleOwnRows(key) {
  const core = D.dict?.[key];
  if (!key || !core?.r || !D.dictionaryIndex || !exampleKanji(key)) return [];
  const reading = kataToHira(core.r);
  const senses = new Set((core.m || []).flatMap((gloss) => String(gloss).split(/;\s*/u)).map(exampleSenseKey).filter(Boolean));
  return dictionaryRowsForForm(key).filter((row) => Array.isArray(row?.[4]) && row[4].includes(key) &&
    (row[5] || []).some((kana) => kataToHira(kana) === reading && dictionaryReadingSupportsForm(row, kana, key)) &&
    (row[6] || []).some((gloss) => senses.has(exampleSenseKey(gloss))));
}

function exampleTokenIsWord(token, identity) {
  if (!token?.c || identity.missing) return false;
  const spelled = identity.forms.has(token.b) || (READER_KANA.test(String(token.b || '')) && identity.kana.has(kataToHira(String(token.b))));
  const tagged = token.sense?.seq || token.seq;
  if (!spelled && !(identity.seq && identity.seq === String(tagged) && identity.taggedForms?.has(token.b))) return false;
  if (identity.foreign?.whole.size) {
    if (token.s === token.b && token.r && identity.foreign.whole.has(kataToHira(String(token.r)))) return false;
    const kanji = (token.f || []).filter((pair) => pair?.r);
    if (token.s !== token.b && kanji.length === 1 && identity.foreign.stems.has(kataToHira(String(kanji[0].r)))) return false;
  }
  if (identity.seq && tagged && identity.seq !== String(tagged)) return false;
  if (identity.ambiguous && READER_KANA.test(String(token.b || '')) &&
      (!identity.seq || !tagged)) return false;
  if (!identity.readings) return true;
  const sound = kataToHira(String(token.r || (READER_KANA.test(token.s || '') ? token.s : '')));
  if (!sound) return false;
  if (identity.readings.has(sound)) return true;
  if (!identity.selected && token.s === token.b && READER_KANA.test(token.s) &&
      identity.kana.has(kataToHira(token.s))) return true;
  // Require positive evidence for inflections too. A dictionary label on its
  // own cannot decide whether 開い is あい or ひらい. 来る also admits き and こ.
  if (token.s === token.b) return false;
  for (const yomi of identity.readings) {
    if (lemmaTakesForm(yomi, sound, token.p, token.b)) return true;
    // The polite stem of the five honorific verbs ends in い (ください, なさい).
    if (/^(?:いらっしゃ|おっしゃ|くださ|なさ|ござ)る$/u.test(yomi) && sound === yomi.slice(0, -1) + 'い') return true;
    if (token.p === '形容詞' && yomi.endsWith('たい') && sound === yomi.slice(0, -2) + 'とう') return true;
  }
  return false;
}

function exampleHoldsWord(tokens, identity) {
  return Array.isArray(tokens) && tokens.some((token) => exampleTokenIsWord(token, identity));
}

/** Whether a word is the one that stands at a place in an article. The place is settled once, from the article and its
 * grammar, never from the entry a learner goes on to open there. What settles it: an entry the article names for the
 * token (its own tag, or its row in the sense sidecar: 注意が いる is 要る), else the entry the reader's own door names
 * (readingToken: a kana いる after the te-form is 居る, 済んで い ます), else a sense only one entry has. So a sentence
 * belongs to its own word (い saved as 居る keeps it: the word the door itself opens stands there) and to no other (要る
 * "to be needed", opened from the entries read いる at 禁止されて いる, does not). A sense that merely comes first among
 * several entries read alike decides nothing (白神山地に つぐ: 注ぐ, 次ぐ, 継ぐ): there, and wherever nothing settles the
 * place, a word that names an entry or a reading has to be proved by the token (spelling, reading, sense). The same
 * spelling alone proves nothing, and no sentence is better than a wrong one. Only the quick dictionary's own word of
 * that spelling stands by its spelling. */
function wordStandsAt(node, p, index) {
  const raw = p.tokens[index];
  if (!D.exampleDesk && !(node.seq || node.reading || D.dictionaryIndex || D.dict?.[node.id]?.r || raw.b !== node.id)) return !!raw.c;
  // The word at a place is the word the reader draws there: the token, or the word it joined from pieces, the first of
  // which may be no content word (日本 語, 副 作用, お 父 さん).
  const drawn = readerRenderedTokens(p, glossaryCrossRefPlan(p)).find(row => row.index === index)?.token ?? raw;
  if (!raw.c && !drawn.c) return false;
  // Where the reader's door names no entry, it opens the quick dictionary's own word. That word, as its card shows and
  // saves it (wordSaveFacts: no entry, no reading), stands there in whatever form the text has it: 思い出せ is 思い出す,
  // 中学生 ごろ is ころ, 影 法師 (ぼうし) is 法師. Not where the text reads another word: 通っ (とおっ) is not 通う (かよう).
  const opens = !drawn.c || drawn.sense?.seq || drawn.seq ? null : readingToken(drawn);
  const quick = opens && !opens.seq && !opens.unfit && !opens.senseName ? D.dict?.[opens.b] : null;
  const read = quick && opens.s === opens.b ? opens.r : '', lead = opens?.sense;
  if (quick && node.id === opens.b && !node.seq && !node.reading && (!read || kataToHira(String(read)) === kataToHira(String(quick.r || ''))) &&
      (!node.sense?.seq || !lead?.seq || (String(node.sense.seq) === String(lead.seq) && (node.sense.k ?? lead.k) === lead.k))) return true;
  const door = !raw.c || raw.sense?.seq || raw.seq ? null : readingToken(raw);
  if (door?.seq && node.id === door.b && String(node.seq ?? '') === String(door.seq) &&
      kataToHira(String(node.reading || '')) === kataToHira(String(door.r || tokenReading(door)))) return true;
  const sense = door?.sense;
  const decided = sense?.seq && (sense.entries === 1 || sense.left === 1 || (sense.why || []).some((why) => /^(?:sidecar:|phrase$|expression$)/u.test(why)));
  const entry = door?.seq ?? (decided ? sense.seq : null);
  const placed = (token) => (token === raw && entry ? { ...raw, seq: String(entry) } : token);
  const identity = exampleIdentity(node.id, node);
  if (!D.exampleDesk) return exampleTokenIsWord(placed(S.passageId === p.id ? readerTokenAt(p.id, index) : raw), identity);
  // A passage coordinate belongs to the word that was actually touched.
  // A related spelling opened from the same sheet must not inherit it.
  let found = placed(raw);
  if (!exampleTokenIsWord(found, identity) && (!raw.c || identity.selected || found.s !== node.id)) {
    found = placed(drawn);
    if (!exampleTokenIsWord(found, identity)) return false;
  }
  const seq = node.seq ?? node.sense?.seq, liveSeq = found.sense?.seq ?? found.seq;
  if (seq && liveSeq && String(seq) !== String(liveSeq)) return false;
  if (node.sense?.k != null && found.sense?.k != null && node.sense.k !== found.sense.k) return false;
  return !(node.reading && found.r && found.s === found.b && kataToHira(node.reading) !== kataToHira(found.r));
}
/** Whether a card of this word may carry the sentence at `from`; its context picker asks before it offers "this
 * sentence". The word has to stand there (wordStandsAt): 要る opened at 禁止されて いる is not given that sentence back.
 * Where the article's text is not at hand nobody can ask; then only the place the card itself was saved from counts. */
function wordMayKeepSentence(node, from, savedFrom = null) {
  const index = Number(from?.index), p = D.passages?.find((entry) => entry.id === from?.passage);
  if (!p?.tokens) return !!savedFrom && savedFrom.passage === from?.passage && Number(savedFrom.index) === index;
  return !!node.id && !!p.tokens[index] && wordStandsAt({ ...node, from }, p, index);
}

function bankExamplesFor(id, node = null, { includeSensitive = false } = {}) {
  const banked = D.exampleBank?.get(id);
  if (!banked?.length) return [];
  const identity = exampleIdentity(id, node);
  // The word page alone can request the separate, closed collection. A single
  // flagged match is no more suitable as a default than one in a longer list.
  return banked.filter((ex) => (includeSensitive || !(ex.grim || ex.late >= 4)) &&
    exampleHoldsWord(ex.tokens, identity));
}

// A review asks for the reading the learner saved. The shelf and bank may file
// homographs together, and a bank example may spell this entry another way.
function reviewTokenMatcher(id, answer) {
  if (answer?.status !== 'available' || !answer.reading) {
    const unavailable = () => false;
    return D.exampleDesk?.forAnswer(unavailable, null) ?? unavailable;
  }
  const reading = kataToHira(answer.reading);
  const forms = new Set([id, answer.head]);
  if (answer.source === 'core') {
    for (const form of exampleIdentity(id).forms) forms.add(form);
  } else if (answer.seq) {
    const row = dictionaryRowBySeq(answer.seq);
    for (const form of row?.[4] || []) {
      if (dictionaryReadingSupportsForm(row, reading, form)) forms.add(form);
    }
  }
  const kana = new Set([...forms].filter(form => form && READER_KANA.test(form)).map(kataToHira));
  const matcher = token => {
    if (!token?.c || !token.b) return false;
    if (!forms.has(token.b) && !(kana.size && READER_KANA.test(token.b) && kana.has(kataToHira(token.b)))) return false;
    const entry = token.sense?.seq || token.seq;
    if (answer.seq && entry && String(entry) !== String(answer.seq)) return false;
    const spoken = tokenReading(token) || (token.s === token.b && READER_KANA.test(token.s) ? token.s : '');
    return !!spoken && kataToHira(spoken) === reading;
  };
  return D.exampleDesk?.forAnswer(matcher, answer) ?? matcher;
}

function findExamples(id, cap = 4, node = null, matches = null, locked = null) {
  if (D.exampleDesk) return D.exampleDesk.find(id, cap, node, matches, locked);
  const out = [];
  const offer = row => {
    if (D.automaticExample?.(row) !== false ||
        (!node && matches && typeof locked === 'function' && locked(row) === true)) out.push(row);
  };
  const identity = node ? exampleIdentity(id, node) : null;
  for (const p of D.passages) {
    if (D.libraryDiscoverable?.(p) === false || D.discoveryArticle?.(p) === false || !p.tokens) continue; // not yet fetched — prefetch fills these in
    const boundaries = Array.isArray(p.paras) ? new Set(p.paras) : null;
    let sentence = [];
    let start = 0;
    let hit = -1;
    for (const [index, t] of p.tokens.entries()) {
      sentence.push(t);
      if (hit < 0 && (matches ? matches(t) : identity ? exampleTokenIsWord(t, identity) : t.c && t.b === id)) hit = sentence.length - 1;
      if (boundaries?.has(index + 1) || ['。', '！', '？'].includes(t.s)) {
        if (hit >= 0) offer({ tokens: sentence, targetOffset: hit, source: learnerSourceLabel(p), passage: p.id, start, en: articleEnglish(p, start, sentence.length) });
        sentence = [];
        start = index + 1;
        hit = -1;
        if (out.length >= cap) return out;
      }
    }
    if (hit >= 0 && sentence.length) offer({ tokens: sentence, targetOffset: hit, source: learnerSourceLabel(p), passage: p.id, start, en: articleEnglish(p, start, sentence.length) });
    if (out.length >= cap) return out;
  }
  // the bank fills what the shelf cannot — already-fetched sentences only
  // (ensureBankExamples warms this cache; callers refresh once it lands), and only the word's own (KT-6)
  const banked = matches ? (D.exampleBank?.get(id) || []).filter(ex => ex.tokens.some(matches)) : bankExamplesFor(id, node);
  if (banked.length) {
    const seen = new Set(out.map((ex) => ex.tokens.map((t) => t.s).join('')));
    for (const ex of banked) {
      // Saved-reading matchers may bypass bankExamplesFor. Filter before the cap.
      if (ex.grim || ex.late >= 4) continue;
      if (out.length >= cap) break;
      const text = ex.tokens.map((t) => t.s).join('');
      if (!seen.has(text)) {
        seen.add(text);
        offer(ex);
      }
    }
  }
  return out;
}

function exampleFnv(word) {
  let h = 0x811c9dc5;
  const bytes = new TextEncoder().encode(word);
  for (const b of bytes) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h & 15;
}

async function fetchExampleJson(path) {
  const res = await fetchData(`${EXAMPLE_DIR}/${path}`);
  if (!res.ok) throw new Error(`${path} → ${res.status}`);
  return res.json();
}

function readingTargets(model) {
  const result = [];
  // Reserve a few natural encounters for recent practice before filling the
  // rest from the established frontier. Provisional keys express interest,
  // not a claim of a measured struggle; exact evidence refs remain attached.
  for (const item of model.assessments?.priorities?.targets || []) {
    if (item.suppressed || result.length >= 4) continue;
    const subject = aiTeachingSubject(item.subject);
    if (!subject || !['word', 'grammar'].includes(subject.kind) ||
        result.some(target => target.kind === subject.kind && target.form === subject.form)) continue;
    result.push({ ...subject, reason: item.provisionalMisses ? 'interest' : 'recent-struggle',
      evidenceRefs: item.evidence.slice(-8).map(row => row.evidenceId) });
  }
  for (const item of model.frontier || []) {
    const [kind, ...parts] = item.key.split(':');
    const id = parts.join(':');
    const form = kind === 'word' && lookup(id) ? id :
      kind === 'grammar' ? GRAMMARS().find((grammar) => grammar.id === id)?.p : null;
    if (!form || form.length > 80 || result.some((target) => target.kind === kind && target.form === form)) continue;
    result.push({ kind, form, reason: 'recent-struggle' });
    if (result.length >= 12) break;
  }
  for (const item of model.assessments?.focus || []) {
    if (result.length >= 12) break;
    const subject = aiTeachingSubject(item.subject);
    if (!subject || !['word', 'grammar'].includes(subject.kind) ||
        result.some(target => target.kind === subject.kind && target.form === subject.form)) continue;
    result.push({ ...subject, reason: 'recent-struggle', evidenceRefs: item.evidenceIds.slice(-8) });
  }
  return result;
}

function conjugations(word, pos) {
  if (!pos || !word) return null;
  if (/godan verb/.test(pos)) {
    const last = word.slice(-1);
    const row = GODAN_ROW[last];
    if (!row) return null;
    const stem = word.slice(0, -1);
    const [a, i, e, o] = row;
    // 行く takes って in kana too, ゆく takes いって (ゆって is 言う), and 問う keeps its う (問うて)
    const te = /ゆく$/.test(word) ? `${word.slice(0, -2)}いって` : /(?:行く|いく)$/.test(word) || /v5k-s/.test(pos) ? `${stem}って`
      : /[問訪乞請]う$/.test(word) || /v5u-s/.test(pos) ? `${stem}うて` : stem + GODAN_TE[last];
    return [
      ['ます形', 'polite', `${stem}${i}ます`],
      ['て形', 'te-form', te],
      ['た形', 'past', te.replace(/て$/, 'た').replace(/で$/, 'だ')],
      ['ない形', 'negative', `${stem}${a}ない`],
      ['可能', 'potential', `${stem}${e}る`],
      ['ば形', 'conditional', `${stem}${e}ば`],
      ['意向形', 'volitional', `${stem}${o}う`],
      ['受身', 'passive', `${stem}${a}れる`],
      ['使役', 'causative', `${stem}${a}せる`],
      ['命令形', 'imperative', `${stem}${e}`],
    ];
  }
  if (/ichidan verb/.test(pos) && word.endsWith('る')) {
    const stem = word.slice(0, -1);
    return [
      ['ます形', 'polite', `${stem}ます`],
      ['て形', 'te-form', `${stem}て`],
      ['た形', 'past', `${stem}た`],
      ['ない形', 'negative', `${stem}ない`],
      ['可能・受身', 'potential / passive', `${stem}られる`],
      ['ば形', 'conditional', `${stem}れば`],
      ['意向形', 'volitional', `${stem}よう`],
      ['使役', 'causative', `${stem}させる`],
      ['命令形', 'imperative', `${stem}ろ`],
    ];
  }
  if (/suru verb/.test(pos) && !/godan|ichidan/.test(pos) && !/する$/.test(word)) {
    return [
      ['ます形', 'polite', `${word}します`],
      ['て形', 'te-form', `${word}して`],
      ['た形', 'past', `${word}した`],
      ['ない形', 'negative', `${word}しない`],
      ['可能', 'potential', `${word}できる`],
      ['ば形', 'conditional', `${word}すれば`],
      ['意向形', 'volitional', `${word}しよう`],
      ['受身', 'passive', `${word}される`],
    ];
  }
  if (/i-adjective/.test(pos) && word.endsWith('い') && !word.endsWith('いい')) {
    const stem = word.slice(0, -1);
    return [
      ['く形', 'adverbial', `${stem}く`],
      ['て形', 'te-form', `${stem}くて`],
      ['た形', 'past', `${stem}かった`],
      ['ない形', 'negative', `${stem}くない`],
      ['ば形', 'conditional', `${stem}ければ`],
    ];
  }
  return null;
}

/** A touched form of the table: the app's one quick look, with the form as it is printed, its own reading, the meaning that
 * stands on this page, and which form of which word it is. That word's page is the one under it, so the slip has no door to
 * a second copy of it: the next press, Back and Escape end on the form. It has no Save either, which would file the word's
 * card under the form's name; the page's own bar saves the word. */
function openPrintedForm(anchor, [ja, en, form], word, pos, focus) {
  // Whose form it is, is asked at the press: a page is built before it is on top, and an entry can be named after it is drawn.
  // Another entry of this spelling has another table (いる "to be", いる "to be needed"): a button left over from it says nothing.
  const page = S.stack.at(-1);
  const own = page?.t === 'word' && page.id === word ? lookup(word, page.seq, page.reading, page.matchedGloss) : null;
  if (!own || String(conjugations(word, own.p)) !== String(conjugations(word, pos))) return;
  // spelling, reading and meaning as the page heads them (renderWordNode)
  const chosen = page.readerChoice && page.matchedHead;
  const head = chosen || own.head || word;
  const read = (chosen && page.reading) || own.r || '';
  const gloss = (page.sense && wordSenseLead(page, head, read, dictionaryDetailsFor(page))) ||
    learnerGlosses(head, own, D.dict, page).find(nonEmptyString);
  // the word's reading with the ending this form prints: 問うて とうて. て and た of a word read ゆく are いって, いった (行く, 往く).
  // A word printed in kana reads as it is printed (ばてて, whose entry says バテる). A reading without the kana the form is
  // built on (高い read たっけー) cannot be given the ending: '' says no reading, where leaving it out would say the word's
  const kana = kataToHira(read);
  const last = form.startsWith(word) ? '' : word.slice(-1);
  const ending = form.slice(word.length - last.length);
  const stem = ending.startsWith('っ') && kana.endsWith('ゆく') ? `${read.slice(0, -2)}い` : read.slice(0, read.length - last.length);
  const reading = kana === kataToHira(word) ? form : read && kana.endsWith(kataToHira(last)) ? stem + ending : '';
  openSlip({ t: 'word', id: word, reading: read, ...(page.seq ? { seq: page.seq } : {}) }, {
    anchor, focus, entry: false, readingVisible: () => true,
    look: { label: form, surface: form, reading, ...(gloss ? { gloss, glossLang: 'en' } : {}) },
    note: tx(`${word}の${ja}`, `${word} · ${ja} · ${en}`),
  });
}

function renderConjugation(sheet, word, pos) {
  // a verb with forms of its own (ある, くれる, なさる, する) has no table rather than one with a wrong form in it
  if (/(?:ある|有る|在る|ゆく)$/.test(word) || /v1-s|v5aru|v5r-i|v5uru|vs-i/.test(pos)) return;
  const rows = conjugations(word, pos);
  if (!rows) return;
  const formsLabel = withEn(el('p', 'eyebrow', '活用'), 'conjugation', 'en-inline');
  formsLabel.dataset.sec = 'forms';
  sheet.append(formsLabel);
  const table = el('div', 'conj-table');
  // a second table on one page names its buttons apart, so a return finds the one that was touched
  const nth = sheet.querySelectorAll('.conj-table').length;
  for (const [ja, en, form] of rows) {
    const row = el('div', 'conj-row');
    const label = el('span', 'conj-label');
    label.append(document.createTextNode(ja));
    if (bi()) label.append(el('span', 'conj-en', en));
    row.append(label);
    const button = el('button', 'conj-form', form);
    if (nth) button.classList.add(`conj-form-${nth + 1}`);
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'dialog');
    button.addEventListener('click', (event) => openPrintedForm(button, [ja, en, form], word, pos, event.detail === 0));
    row.append(button);
    table.append(row);
  }
  sheet.append(table);
}

function relationTarget(tuple) {
  return Array.isArray(tuple) ? String(tuple[0] || '').replace(/・\d+$/, '') : '';
}

function relationReadingQualifier(value) {
  return typeof value === 'string' ? value.replace(/・\d+$/, '') : '';
}

function dictionaryRelationRoute(tuple, from) {
  const target = relationTarget(tuple);
  if (!target) return null;
  const rows = dictionaryRowsForForm(target);
  for (const qualifier of tuple.slice(1)) {
    const readingQualifier = relationReadingQualifier(qualifier);
    if (!readingQualifier) continue;
    for (const row of rows) {
      const summary = dictionaryReadingSummaries(row).find(
        (candidate) =>
          kataToHira(candidate[0]) === kataToHira(readingQualifier) &&
          dictionaryReadingSupportsForm(row, candidate[0], target),
      );
      if (summary) {
        return { t: 'word', id: target, seq: String(row[0]), reading: summary[0], from };
      }
    }
  }
  if (
    D.dictionaryMode === 'worker' &&
    D.dictionaryState === 'ready' &&
    !D.dictionaryCompleteForms?.has(target)
  ) {
    const reading = tuple.slice(1).map(relationReadingQualifier).find(Boolean) || '';
    return { t: 'word', id: target, from, dictionaryPendingLookup: true, ...(reading ? { reading } : {}) };
  }
  if (rows.length || lookup(target)) return { t: 'word', id: target, from };
  return null;
}

function renderDictionaryRelations(container, titleJa, titleEn, tuples, node) {
  if (!tuples?.length) return;
  const block = el('div', 'dictionary-relations');
  block.append(withEn(el('p', 'dictionary-rel-title', titleJa), titleEn, 'en-inline'));
  for (const tuple of tuples) {
    const target = relationTarget(tuple);
    if (!target) continue;
    const route = dictionaryRelationRoute(tuple, node.from);
    const routable = !!route;
    const row = el(routable ? 'button' : 'div', routable ? 'dictionary-rel' : 'dictionary-rel muted');
    if (routable) {
      row.type = 'button';
      row.addEventListener('click', async () => {
        let destination = route;
        if (route.dictionaryPendingLookup) {
          try {
            await ensureDictionaryRowsForForm(target);
            destination = dictionaryRelationRoute(tuple, node.from);
          } catch {
            return;
          }
        }
        if (!destination) return;
        const resolved = { ...destination };
        delete resolved.dictionaryPendingLookup;
        go(resolved);
      });
    }
    row.append(el('span', 'dictionary-rel-word', target));
    // The compact detail tuple may end with an internal source/sense integer.
    // Only JMdict's textual qualifiers belong in the visible relation note.
    const qualifier = tuple.slice(1).filter((value) => typeof value === 'string').join(' · ');
    if (qualifier) row.append(el('span', 'dictionary-rel-note', qualifier));
    if (routable) row.append(el('span', 'row-go', '›'));
    block.append(row);
  }
  container.append(block);
}

function renderDictionaryDetails(container, details, node) {
  details.forEach((entry, entryIndex) => {
    const [, kanjiForms, kanaForms, senses] = entry;
    const block = el('section', 'dictionary-entry');
    if (details.length > 1 || kanjiForms.length > 1 || kanaForms.length > 1) {
      const forms = el('div', 'dictionary-forms');
      const spellings = kanjiForms.map((form) => form[0]);
      if (spellings.length) forms.append(el('span', 'dictionary-spellings', spellings.join('・')));
      forms.append(el('span', 'dictionary-readings', kanaForms.map((form) => form[0]).join('・')));
      block.append(forms);
    }
    // a usage tag every sense of this entry carries (うかな書き on ため, 丁寧語 on よろしくお願いします): once, at the entry
    const usageOf = (sense) => [...(sense[5] || []), ...(sense[6] || []), ...(sense[7] || [])];
    const entryWideTags = senses.length
      ? [...new Set(usageOf(senses[0]).filter((tag) => senses.every((sense) => usageOf(sense).includes(tag))))]
      : [];
    if (entryWideTags.length) block.append(el('p', 'sense-usage dictionary-usage', quietUsageTags(entryWideTags)));
    let previousPos = '';
    senses.forEach((sense, senseIndex) => {
      const [
        partOfSpeech,
        appliesToKanji,
        appliesToKana,
        related,
        antonym,
        field,
        dialect,
        misc,
        info,
        languageSources,
        glosses,
      ] = sense;
      const section = el('div', 'dictionary-sense');
      section.append(el('span', 'dictionary-sense-number', String(senseIndex + 1)));
      const body = el('div', 'dictionary-sense-body');
      const pos = posLine(partOfSpeech);
      // Hfix-2d r2 · the part-of-speech line holds parts of speech only, printed when it changes (and always
      // on the sense this text uses); field, dialect and usage tags sit beside their own sense as quiet
      // bracketed tags, and a tag every sense carries shows once, at the entry
      const usageTags = [...new Set([...field, ...dialect, ...misc])].filter((tag) => !entryWideTags.includes(tag));
      const inText = node?.sense || SENSE_BY_ANCHOR.get(heroSource.get(node));
      const isTextSense = inText && String(inText.seq) === String(entry[0]) && Number(inText.k) === senseIndex;
      if (pos && (pos !== previousPos || isTextSense)) body.append(el('p', 'sense-pos', pos));
      if (pos) previousPos = pos;
      if (usageTags.length) body.append(el('p', 'sense-usage', quietUsageTags(usageTags)));
      const restrictions = [];
      if (appliesToKanji?.length && appliesToKanji[0] !== '*') {
        restrictions.push(tx(`${appliesToKanji.join('・')} の語義`, `for ${appliesToKanji.join('・')}`));
      }
      if (appliesToKana?.length && appliesToKana[0] !== '*') {
        restrictions.push(tx(`${appliesToKana.join('・')} の読み`, `with reading ${appliesToKana.join('・')}`));
      }
      if (restrictions.length) body.append(el('p', 'dictionary-restriction', restrictions.join(' · ')));
      const meanings = glosses.map((gloss) => {
        const [text, gender, type] = gloss;
        const marks = [type, gender].filter(Boolean);
        return marks.length ? `${text} (${marks.join(', ')})` : text;
      });
      if (meanings.length === 1) body.append(el('p', 'gloss', meanings[0]));
      else {
        const list = el('ul', 'dictionary-glosses');
        for (const meaning of meanings) list.append(el('li', null, meaning));
        body.append(list);
      }
      for (const note of info || []) body.append(el('p', 'dictionary-info', note));
      if (languageSources?.length) {
        const sources = languageSources
          .map(([lang, full, wasei, text]) =>
            [lang, text, full ? 'full form' : null, wasei ? 'wasei' : null].filter(Boolean).join(' · '),
          )
          .join('; ');
        body.append(el('p', 'dictionary-info', tx(`語源 ${sources}`, `source ${sources}`)));
      }
      renderDictionaryRelations(body, '関連する語', 'related words', related, node);
      renderDictionaryRelations(body, '対義語', 'opposites', antonym, node);
      // R3 · the sense the word's text uses, marked among them all (senseDoor): the node's, else the one the slip of the
      // word it was opened from showed
      if (isTextSense) {
        section.classList.add('dictionary-sense-in-text');
        section.setAttribute('aria-current', 'true');
        body.prepend(el('p', 'dictionary-info', tx('この文での意味', 'the meaning in this text')));
      }
      section.append(body);
      block.append(section);
    });
    if (entryIndex < details.length - 1) block.append(el('div', 'dictionary-entry-rule'));
    container.append(block);
  });
}

function dictionaryHomographChoices(form) {
  const choices = [];
  const seen = new Set();
  for (const row of dictionaryRowsForForm(form)) {
    for (const summary of dictionaryReadingSummaries(row)) {
      if (!dictionaryReadingSupportsForm(row, summary[0], form)) continue;
      const key = `${row[0]}\u0000${summary[0]}\u0000${summary[1]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const gloss = writtenGlosses(row, form, summary[0])?.[0] || summary[2];
      choices.push({ row, summary: [summary[0], form, gloss] });
    }
  }
  const enabledOnCore = !!D.dict?.[form];
  return choices.map((choice) => ({ ...choice, enabledOnCore }));
}

function homographLines(choices, isActive) {
  const lines = [];
  const byGloss = new Map();
  for (const choice of choices) {
    const gloss = String(choice.summary[2] || '').trim().toLowerCase();
    const key = gloss ? `${choice.row[0]}\u0000${gloss}` : null;
    const line = key ? byGloss.get(key) : null;
    if (line) { line.members.push(choice); continue; }
    const fresh = { members: [choice] };
    if (key) byGloss.set(key, fresh);
    lines.push(fresh);
  }
  return lines.map(({ members }) => {
    const active = members.find(isActive) || null;
    const head = active || members[0];
    return { head, also: members.filter((member) => member !== head), active: !!active };
  });
}

function dictionaryLoneDoor(node) {
  if (node.seq != null && node.seq !== '') return false;
  const choices = dictionaryHomographChoices(node.id);
  return choices.length === 1 && choices[0].enabledOnCore;
}

function renderDictionaryHomographs(container, node, { head = false } = {}) {
  const choices = dictionaryHomographChoices(node.id);
  const seqless = node.seq == null || node.seq === '';
  // a seq-less core sheet shows even a lone entry, as a door (D23 B2)
  const coreDoors = seqless && choices.some((choice) => choice.enabledOnCore);
  if (choices.length <= 1 && !coreDoors) return;
  // Hfix-1A · the lone door as the head of its entry's block: its spellings and reading, the senses under it say the rest
  head = head && choices.length === 1;
  const currentSeq = String(node.seq || node.dictionaryResolvedSeq || '');
  const currentReading = kataToHira(node.reading || lookup(node.id, node.seq)?.r || '');
  const block = el('div', head ? 'dictionary-homographs is-entry-head' : 'dictionary-homographs');
  // tighten pass (2026-11-10): a lone entry is one quiet door that names where it goes and never reprints the word above it
  const single = choices.length === 1;
  if (!single) block.append(withEn(
    el('p', 'dictionary-rel-title', `同じ形の ${choices.length} 項目`),
    `${choices.length} readings or entries share this form`,
    'en-inline',
  ));
  // only an explicit sheet's own entry is no door to itself; on a seq-less core sheet the
  // resolved entry the senses below come from is still a door (D23, Codex 16:20:08Z)
  const isActive = ({ row, summary, enabledOnCore }) => !(seqless && enabledOnCore) && String(row[0]) === currentSeq &&
    (!currentReading || kataToHira(summary[0]) === currentReading);
  for (const { head: primary, also, active } of homographLines(choices, isActive)) {
    const [seq] = primary.row;
    const [reading, headForm, primaryGloss] = primary.summary;
    const choice = el('button', active ? 'dictionary-homograph active' : 'dictionary-homograph');
    choice.type = 'button';
    choice.dataset.dictionaryEntry = String(seq);
    if (also.length) choice.dataset.alsoEntries = also.map((member) => String(member.row[0])).join(' ');
    choice.setAttribute('aria-pressed', String(active));
    const stack = el('span', 'row-stack');
    if (single) {
      choice.classList.add('dictionary-full-door');
      choice.dataset.entryReading = reading || '';
      stack.append(el('span', 'row-main', tx('辞書の項目をひらく', 'Full dictionary entry')));
    } else {
      const top = el('span', 'row-word');
      top.append(document.createTextNode(headForm));
      if (reading) top.append(el('span', 'row-reading', reading));
      if (also.length) {
        const readings = also.map((member) => member.summary[0]).filter(Boolean);
        const more = el('span', 'row-also', tx('ほかに ', 'also '));
        const kana = el('span', null, readings.join(tx('、', ', ')));
        kana.lang = 'ja';
        more.append(kana);
        top.append(more);
      }
      stack.append(top);
    }
    if (primaryGloss && !head) stack.append(el('span', 'row-gloss', primaryGloss));
    if (head) choice.setAttribute('aria-label', tx(`辞書の項目「${headForm}」${reading}をひらく`, `Open the dictionary entry ${headForm} ${reading}`));
    choice.append(stack, el('span', 'row-go', active ? '·' : '›'));
    choice.addEventListener('click', () => {
      // guard by CONTENT, not object identity — async dictionary resolution
      // can replace the stack-top object after this row rendered, and the
      // identity check made the tap a silent no-op
      const top = S.stack[S.stack.length - 1];
      if (active || !top || top.t !== 'word' || top.id !== node.id) return;
      // a homograph is a DOOR, not a correction: it PUSHES, so ← 戻る
      // returns to the entry the learner was reading (replacing the stack
      // top made back close the whole sheet — P1, full-instrument review). G1: it opens as every page does (go)
      go({ t: 'word', id: headForm, seq: String(seq), reading, from: node.from || null },
        { invoker: choice, from: choice.querySelector('.row-word') });
    });
    block.append(choice);
  }
  container.append(block);
}

function requestDictionaryDetails(node) {
  if (node.dictionaryPending || node.dictionaryReady) return;
  node.dictionaryPending = true;
  node.dictionaryError = null;
  ensureDictionaryDetails(node)
    .then(() => {
      node.dictionaryPending = false;
      node.dictionaryReady = true;
      refreshWordSheet(node);
    })
    .catch((err) => {
      node.dictionaryPending = false;
      node.dictionaryError = err;
      refreshWordSheet(node);
    });
}

/** A word page's sentences (John, 2026-12-17: "our example sentence need not be connected to source articles in the first
 * place", "some have english under them others don't"): everyday sentences with their English first, the shelf's own
 * sentences after them. Nothing untranslated stands beside a translated one. */
function wordExamples(node, { bankComing = false, includeSensitive = false, bankLimit = 6 } = {}) {
  // The example desk (modules/public-examples.mjs) replaces the bank map: its rows, bank and
  // article alike, have already passed its source, reading and wording checks.
  if (D.exampleDesk) return bankComing ? [] : D.exampleDesk.find(node.id, bankLimit, node);
  const banked = bankExamplesFor(node.id, node, { includeSensitive }).filter((ex) => ex.en);
  // the bank is a moment away: the shelf's sentences wait for it, so the page never swaps its first example
  if (bankComing) return [];
  const identity = exampleIdentity(node.id, node);
  const dict = D.dict || {};
  const hasRole = (word, role) => String(dict[word]?.p || '').split(' · ').includes(role);
  const bound = ['aux', 'n-suf', 'prefix', 'suffix'].some((role) => hasRole(node.id, role));
  // A token boundary is not always a word boundary. 不 + 安定 means the
  // opposite of 安定, and ええ + と is a hesitation rather than an answer.
  // Honorifics and plural markers leave their noun available in its own right.
  const embedded = (tokens, at) => {
    // A suffix needs a host. 晴れそうだ and 焼けるように actually teach
    // the selected use. A longer dictionary hit is not evidence against it.
    if (bound) return false;
    const token = tokens[at];
    const left = tokens[at - 1], right = tokens[at + 1];
    const polite = left?.p === '接頭辞' && ['お', 'ご', '御'].includes(left.s);
    const personal = right?.p === '接尾辞' &&
      ['さん', 'さま', '様', 'ちゃん', 'くん', '君', '氏', 'たち', '達', 'ら', 'ども', '方', 'がた'].includes(right.s);
    if (token.p === '名詞' || token.p === '形状詞') {
      if ((left?.p === '接頭辞' && !polite) || (right?.p === '接尾辞' && !personal)) return true;
      const noun = (t) => t?.p === '名詞' || t?.p === '代名詞';
      // Time words such as 来年 in 来年結婚する can modify the following verb.
      if (token.p === '名詞' && ((noun(left) && noun(right)) ||
          (noun(left) && !hasRole(left.b, 'adverb')) ||
          (noun(right) && !hasRole(token.b, 'adverb')))) return true;
    }
    // The bank can divide a fixed expression into several parts. Only
    // demote it for a longer attested form containing this very occurrence.
    for (let start = Math.max(0, at - 4); start <= at; start += 1) {
      let form = '';
      for (let end = start; end < tokens.length && end < start + 5; end += 1) {
        form += tokens[end].s;
        if (end < at || start === end || form === node.id || form === token.b) continue;
        if (start === at - 1 && polite && (end === at || token.p === '動詞')) continue;
        if (start === at && end === at + 1 && personal) continue;
        if (!Object.hasOwn(dict, form)) continue;
        // A verb ending can itself be indexed (思い切って). The verb is
        // still being used here, unless the whole is a separate expression.
        if (token.p === '動詞' && start === at && !hasRole(form, 'expression')) continue;
        if (start === at && token.p !== '感動詞' && !hasRole(form, 'i-adjective') &&
            tokens.slice(at + 1, end + 1).every((item) => item.p === '助詞' || item.p === '助動詞')) continue;
        return true;
      }
    }
    return false;
  };
  const withTarget = (ex) => {
    let targetOffset = -1, best = 0, part = false;
    ex.tokens.forEach((token, index) => {
      if (!exampleTokenIsWord(token, identity)) return;
      const tagged = identity.seq && String(token.sense?.seq || token.seq || '') === identity.seq;
      const rank = tagged ? 3 : token.b === node.id ? 2 : 1;
      if (rank < best) return;
      const inside = embedded(ex.tokens, index);
      if (rank > best || (part && !inside)) { targetOffset = index; best = rank; part = inside; }
    });
    return { example: { ...ex, targetOffset }, part };
  };
  const text = (ex) => ex.tokens.map((token) => token.s).join('');
  const seen = new Set();
  const everyday = [];
  for (const ex of banked) {
    const line = text(ex);
    if (seen.has(line)) continue;
    seen.add(line);
    everyday.push({ ...withTarget(ex), late: ex.late || 0, length: [...line].length });
  }
  // Order the whole bank before taking six. Keep everyday ahead of news
  // and the separate sensitive fold, then prefer a free use in a full line.
  const extra = (row) => Math.max(0, row.length - 32);
  everyday.sort((a, b) => a.late - b.late || extra(a) - extra(b) || Number(a.part) - Number(b.part) ||
    Number(a.length < 9) - Number(b.length < 9) || a.length - b.length);
  const shelf = findExamples(node.id, 4, node).filter((ex) => ex.passage && !seen.has(text(ex)))
    .filter((ex) => ex.en || !D.passages.find((p) => p.id === ex.passage)?.english);
  const ordinaryCount = everyday.filter(({ example, late }) => !example.grim && late < 4).length;
  return everyday.slice(0, bankLimit).map((row) => row.example)
    .concat(shelf.slice(0, ordinaryCount >= 3 ? 2 : 4).map((ex) => withTarget(ex).example));
}

function exampleOrder(node, examples) {
  const own = ownSentenceExample(node);
  // the shelf's copy of the same sentence (its bounds may differ by a bracket) is the word's own one, not another example
  const index = node.from?.index;
  const rest = [], sensitive = [];
  for (const ex of examples) {
    if (own && ex.passage === own.passage && Number.isInteger(ex.start) &&
        ex.start <= index && index < ex.start + ex.tokens.length) continue;
    if (ex.grim || ex.late >= 4) sensitive.push(ex);
    else rest.push(ex);
  }
  // M10 · the sentences nearest the learner's level first; the word's own sentence from his article still leads
  const near = typeof exampleLevelFirst === 'function' ? exampleLevelFirst(rest) : rest;
  const first = own ? [own, ...near.filter((ex) => ex.en).slice(0, 2)] : near.slice(0, 3);
  // the sentence the word was met in on a study card leads them all; it is the learner's, so Sources credits nobody
  const room = typeof roomWordExample === 'function' ? roomWordExample(node) : null;
  if (room) first.unshift({ ...room, credit: {} });
  return { first, more: near.filter((ex) => !first.includes(ex)), sensitive };
}

/** M10 · a word page's sentences nearest the learner's level first, as a stable sort (nothing removed). A sentence's
 * level is its hardest content word other than the word itself; a sentence with none known goes after the others. */
function exampleLevelFirst(examples) {
  return nearLevelFirst(examples, (ex) => {
    let hardest = null;
    (ex.tokens || []).forEach((token, index) => {
      if (!token?.c || index === ex.targetOffset) return;
      const n = wordLevelNumber(token.b || token.s);
      if (n != null) hardest = Math.min(hardest ?? 5, n);
    });
    return hardest;
  });
}

function partGloss(c, part) {
  const flesh = part === '月' && (D.kanji?.[c]?.parts || []).includes('肉');
  // a written form with no meaning of its own takes its standalone form's (亻 is person)
  return partMeaning(D.kanji?.[flesh ? '肉' : part]?.m) || partMeaning(D.kanji?.[(PART_WRITTEN[part] || [])[0]]?.m);
}

function partMeaning(text) {
  return String(text || '').split('(')[0].replace(/\s*\bradical\b.*$/iu, '').split(/[;,]/u)[0].replace(/\s{2,}/gu, ' ').trim().toLowerCase();
}

function displayKunReading(reading) {
  const value = String(reading || '');
  const dot = value.indexOf('.');
  return dot < 0 ? value : `${value.slice(0, dot)}（${value.slice(dot + 1)}）`;
}

export { sentenceReaderCut, wordExamples, lookup, joyoDialChanges, embeddedDictionaryJson, loadDictionaryJson, hasEmbeddedDictionaryIndex, dictionaryCoreMatch, dictionaryGlossSummary, dictionaryReadingSupportsForm, dictionarySummaryFor, validDictionaryRow, dictionaryRowsForForm, ensureDictionaryRowBySeq, ensureDictionaryRowsForForm, ensureDictionaryRowsForNode, dictionaryRowsFor, dictionaryDetailRowsFor, dictionaryShardNumber, dictionaryShardId, ensureDictionaryDetails, dictionaryDetailsFor, dictionaryTag, posCode, posLine, kanjiReadingsInWord, displayPairs, inlineWordReading, inlineGlossLine, inlineWordGloss, inlineTokenGloss, tokenGlossLine, readingLine, japaneseLookupRecord, japaneseLookupEntryRecord, ensureJapaneseLookupRows, japaneseLookupDictionaryForm, dictionaryFormHeadword, lookupBlockWords, japaneseLookupHelpId, lookupOccurrence, lookupItemBlocks, annotationPieceReadings, annotationReadsAs, phoneticAnnotationCandidates, phoneticAnnotationRanges, phoneticAnnotationIndices, appendJapaneseLookup, inlineGloss, readerWordNote, readerGlossMissText, tokenReading, lemmaTakesForm, lemmaReading, kanaIru, readingForm, teFormSenseGlosses, teFormAnswer, ensureTeFormAnswer, teFormRecord, senseNeighbours, sidecarSense, senseNegation, senseSpelledReading, senseMustRun, senseExpression, senseChoice, senseDoor, senseIsQuick, senseRecord, senseNameHeldText, senseMoreElement, senseMoreLine, ensureSense, senseRefine, senseFillInPlace, senseWithin, narrowLemmaEntries, dictionaryRowsReadAs, alternateLemmaDoor, soundChangeReadings, kanjiReadingsOf, soundChangeDoor, readerLookupAnswer, readingAsksIndex, readyTokenReading, readingToken, readingTokenEntry, readerTokenAtIndex, readerCompoundEnd, readerJoinedToken, readerRenderedTokens, dictionaryAnsweredForm, readerDoorGloss, readerDoorLead, readerGlossLine, tapLadderHint, readerWordHint, readerTokenState, nameReaderToken, readerHelp, glossaryCrossRefPlan, readerLayerParagraph, readerLayerReading, readingExpected, readingPlaceFailure, thesClusters, renderThesaurus, hiraToKata, normalizeGloss, dictionarySearchContext, dictionaryInflectionCandidates, dictionaryQueryKey, dictionaryQueryError, dictionaryQueryToken, activeDictionaryQuery, readerTokenAt, readerTokenNode, dictionaryEpoch, yomiVariantsOf, yomiReadingType, exampleIdentity, exampleKanji, exampleSenseKey, exampleOwnRows, exampleTokenIsWord, exampleHoldsWord, wordStandsAt, wordMayKeepSentence, bankExamplesFor, reviewTokenMatcher, findExamples, exampleFnv, fetchExampleJson, readingTargets, conjugations, renderConjugation, relationTarget, relationReadingQualifier, dictionaryRelationRoute, renderDictionaryRelations, renderDictionaryDetails, dictionaryHomographChoices, homographLines, dictionaryLoneDoor, renderDictionaryHomographs, requestDictionaryDetails, exampleOrder, exampleLevelFirst, partGloss, partMeaning, displayKunReading };
