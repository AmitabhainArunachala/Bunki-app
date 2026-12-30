// BUNKI Interactive Kanji Wall V7 — Sensei's Shibui Atelier (Modal Practice Studio)
// Calm Washi/Sumi focus, generous Ma, Shuhitsu (朱筆) linguistic notes, velocity-tapered brush ink,
// animated vermilion KanjiVG replay overlay, honest 3-way self-check, and append-only local evidence
// (bunki.poster.practice.v1). Strictly separate from Quiet Writing Room (#stroke-page) & zero silent FSRS writes.

import { loadStrokeAtlas, getStrokePaths, getStrokeStartPoints, MISSING_KANJIVG_MESSAGE } from '../modules/stroke-player.mjs';
import { kataToHira } from '../living-world/lw-data.mjs';
import { romajiToHiragana } from '../modules/romaji-kana.mjs';
import { KANKEN_LEVELS } from './poster-data.mjs';

const SVG_NS = 'http://www.w3.org/2000/svg';
const ITEM_VERSION = 'atelier-10kyu-v1';

// Hand-authored, copyright-clean flagship curriculum for 音 (10級 / Grade 1)
// Covers all 3 core readings (おん・おと・ね), Partner-Kanji Gloss ruby (楽・色・物), and strict 10級-only compounds!
const CURATED_READING_ITEMS = {
  音: {
    showcase: [
      {
        word: '音楽',
        wordReading: 'おんがく',
        targetReading: 'おん',
        meaning: 'music',
        strict10: false,
        sentence: [
          { text: 'あさ、へやで ' },
          { target: true, segments: [{ ch: '音' }, { ch: '楽', ruby: 'がく', partner: true }] },
          { text: ' を きく。' },
        ],
        distractors: ['おとがく', 'ねがく', 'いんがく'],
        shuhitsu: 'In Sino-Japanese compounds like 音楽 (music) or 発音 (pronunciation), 音 takes its On’yomi 「おん」.',
      },
      {
        word: '足音',
        wordReading: 'あしおと',
        targetReading: 'おと',
        meaning: 'footsteps',
        strict10: true,
        sentence: [
          { text: 'ろうかから ちいさな ' },
          { target: true, segments: [{ ch: '足' }, { ch: '音' }] },
          { text: ' が きこえる。' },
        ],
        distractors: ['あしね', 'そくおん', 'あしおん'],
        shuhitsu: 'Both 足 (foot) and 音 (sound) are 10級. For physical sounds in daily life, 音 takes its Kun’yomi 「おと」.',
      },
      {
        word: '音色',
        wordReading: 'ねいろ',
        targetReading: 'ね',
        meaning: 'tone color, timbre',
        strict10: false,
        sentence: [
          { text: 'ふえの やさしい ' },
          { target: true, segments: [{ ch: '音' }, { ch: '色', ruby: 'いろ', partner: true }] },
          { text: ' が ひびく。' },
        ],
        distractors: ['おといろ', 'おんしょく', 'おんいろ'],
        shuhitsu: 'A poetic Kun’yomi: 音 reads 「ね」 in 音色 (timbre/tone) and 本音 (one’s true feelings).',
      },
    ],
    strict: [
      {
        word: '足音',
        wordReading: 'あしおと',
        targetReading: 'おと',
        meaning: 'footsteps',
        strict10: true,
        sentence: [
          { text: 'ろうかから ちいさな ' },
          { target: true, segments: [{ ch: '足' }, { ch: '音' }] },
          { text: ' が きこえる。' },
        ],
        distractors: ['あしね', 'そくおん', 'あしおん'],
        shuhitsu: '足 (10級) + 音 (10級) → 「あしおと」 (footsteps). Both characters belong to Grade 1.',
      },
      {
        word: '本音',
        wordReading: 'ほんね',
        targetReading: 'ね',
        meaning: 'true feelings / real motive',
        strict10: true,
        sentence: [
          { text: 'ともだちに じぶんの ' },
          { target: true, segments: [{ ch: '本' }, { ch: '音' }] },
          { text: ' を はなす。' },
        ],
        distractors: ['ほんおと', 'ほんおん', 'もとおと'],
        shuhitsu: '本 (10級) + 音 (10級) → 「ほんね」 — watch for the subtle 「ね」 Kun’yomi!',
      },
      {
        word: '五十音',
        wordReading: 'ごじゅうおん',
        targetReading: 'おん',
        meaning: 'the 50-sound Japanese syllabary',
        strict10: true,
        sentence: [
          { text: 'ひらがなの ' },
          { target: true, segments: [{ ch: '五' }, { ch: '十' }, { ch: '音' }] },
          { text: ' を おぼえる。' },
        ],
        distractors: ['ごじゅうおと', 'ごじゅうね', 'いそおと'],
        shuhitsu: '五・十・音 are all 10級! In this 3-kanji compound, 音 takes its On’yomi 「おん」.',
      },
    ],
  },
};

const CURATED_WRITING_PROMPTS = {
  音: [
    {
      before: 'めざましの ',
      cueKana: 'おと',
      after: ' で めが さめた。',
      meaning: 'sound (awakened by the alarm)',
      word: '音',
      shuhitsu: '立 (5 strokes: top dot, horizontal, two slanted dots, long dividing bar) balances evenly over 日 (4 strokes) = 9 strokes.',
    },
    {
      before: 'ろうかから あし',
      cueKana: 'おと',
      after: ' が きこえる。',
      meaning: 'sound (in 足音 · footsteps)',
      word: '足音',
      shuhitsu: 'Keep the 5th stroke (the long horizontal bar) widest so 立 forms a steady roof over 日.',
    },
  ],
};

const CURATED_STROKE_NOTES = {
  音: '立 (strokes 1–5) finishes with the wide horizontal divider before 日 (strokes 6–9: left vertical, top-right bend, inner bar, closing base).',
};

function escHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// A counter or a word part is written with a dash where the rest of the word goes: ～本, read ～ほん.
const AFFIX_MARKS = /[～〜~‐－]/g;

/** The readings that are right for a word, as a learner types them: ほん for ～ほん, いく and ゆく for いく; ゆく,
 * けっこん for けっこん (する). The first one is the one the choices and the hint use.
 * With the word, a reading has to read all that stands there: おかねもち for お金持ち, where the list has かねもち too, and
 * both verbs of 回る、回す. Where none fits the kana of the word, all of them stay. */
export function plainReadings(reading, word = '') {
  const between = word.includes('、') ? /[;；]/ : /[;；、]/;
  const all = [...new Set(String(reading || '').replace(/[(（][^)）]*[)）]/g, '').split(between).map(normalizeKanaInput).filter(Boolean))];
  const kana = new RegExp(`^${[...normalizeKanaInput(word)].map((sign) => (/[ぁ-ゖー]/.test(sign) ? sign : '.+')).join('')}$`);
  const whole = all.filter((one) => kana.test(one));
  return whole.length ? whole : all;
}

/** Where a kanji stands in the Wall's own level table: 0 for 10級, one more for each harder level, -1 for no level. */
export function levelRank(it) {
  return KANKEN_LEVELS.findIndex((level) => level.id === it?.kk);
}

function tx(ja, en) {
  return document.body.classList.contains('ui-bi') ? en : ja;
}

function levelName(it) {
  return levelRank(it) < 0 ? tx('漢検の級なし', 'No Kanken level') : tx(`漢検 ${it.kk}`, `Kanken ${it.kk}`);
}

function normalizeKanaInput(raw) {
  const s = String(raw || '').trim().toLowerCase().replace(AFFIX_MARKS, '');
  if (!s) return '';
  if (/^[a-z'\-\s]+$/.test(s)) {
    const compact = s.replace(/[\s\-]+/g, '');
    const fixed = compact
      .replace(/n'/g, 'nn')
      .replace(/(^|[^n])nn(?=[aiueoy])/g, '$1nnn')
      .replace(/(^|[^n])n$/g, '$1nn');
    return kataToHira(romajiToHiragana(fixed)).replace(/\s+/g, '');
  }
  return kataToHira(s).replace(/[\s・\-。、]/g, '');
}

function cleanReading(r) {
  return kataToHira(String(r || '').replace(/[-・.～〜~‐－]/g, '').trim());
}

function isKanjiChar(ch) {
  const cp = ch?.codePointAt(0) || 0;
  return (cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0x3400 && cp <= 0x4dbf);
}

export function createPosterPractice({
  root,
  data,
  host,
  audio,
  openBrushStudio,
  enrollKanjiExplicitly,
  onPracticeMutated,
}) {
  const overlay = document.createElement('div');
  overlay.className = 'kp-at-overlay is-hidden';
  overlay.hidden = true;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Sensei Shibui Atelier — Kanji Practice Studio');
  root.append(overlay);

  let openState = false;
  let strict10Only = false;
  let activeChar = '音';
  let activeStep = 'reading'; // 'reading' | 'strokes' | 'writing' | 'summary'
  let pickerOpen = false;
  let animTimers = [];

  // Per-kanji session state
  let readingItems = [];
  let readingIdx = 0;
  let readingUseChoice = false;
  let readingDone = false;
  let readingFirstAttempt = null;
  let readingRetries = 0;
  let readingResults = [];

  let strokeTargetIdx = 0; // 0-based index of highlighted stroke
  let strokePhase = 'ordinal'; // 'ordinal' | 'count' | 'done'
  let strokeOrdFirst = null;
  let strokeOrdRetries = 0;
  let strokeCntFirst = null;
  let strokeCntRetries = 0;
  let strokePassed = false;
  let strokeHelpUsed = false;

  let writeLadder = 'unaided'; // 'trace' | 'copy' | 'unaided'
  let writeUsedAssist = false;
  let writeChecked = false;
  let writeShowNums = false;
  let writeFirstStrokes = null;
  let writeRetries = 0;
  let writeOutcome = null;
  let writeStrokes = []; // Array<Array<{x,y,t,w}>>
  let writePromptIdx = 0;

  function clearTimers() {
    for (const t of animTimers) clearTimeout(t);
    animTimers = [];
  }

  // The kanji of one level, in the order the arrows and the picker walk them. The kanji without a level are one list too.
  function levelList(rank) {
    return data.items
      .filter((x) => levelRank(x) === rank)
      .sort((a, b) => a.strokes - b.strokes || a.radNum - b.radNum || a.char.codePointAt(0) - b.char.codePointAt(0));
  }

  // Whether a kanji belongs to the level of another one or to an easier level. Beside a kanji without a level, every level is easier.
  function withinLevel(ch, it) {
    const rank = levelRank(data.byChar.get(ch));
    const own = levelRank(it);
    return rank >= 0 && (own < 0 || rank <= own);
  }

  function strictNow(it) {
    return strict10Only && levelRank(it) >= 0;
  }

  // Gather all real words from Bunki's wordsMap for a target kanji (including 1-char words & words without English glosses!)
  function collectWordsForKanji(ch) {
    const it = data.byChar.get(ch);
    const rawMap = data.wordsMap || host.getAllWords?.() || {};
    const out = [];
    const seen = new Set();
    for (const [k, rec] of Object.entries(rawMap)) {
      const w = rec?.w || k;
      const r = rec?.r ? kataToHira(rec.r).trim() : '';
      if (!w || !r || !w.includes(ch) || w.length > 5 || seen.has(w)) continue;
      seen.add(w);
      const chars = [...w];
      const kanjiInWord = chars.filter((c) => isKanjiChar(c));
      const strict10 = kanjiInWord.every((c) => withinLevel(c, it));
      const rawMean = rec.g || (Array.isArray(rec.m) ? rec.m[0] : (rec.m || ''));
      const meaning = rawMean ? String(rawMean).split(/[;,]/)[0].trim() : '';
      const jlptNum = typeof rec.jlpt === 'number' ? rec.jlpt : Number(String(rec.jlpt || '').replace(/\D/g, '')) || 0;
      const rank = (w.length === 2 ? 0 : w.length === 1 ? 15 : 8) + (jlptNum ? (6 - jlptNum) * 10 : 55) + (meaning ? 0 : 12);
      out.push({ word: w, reading: r, meaning, strict10, kanjiInWord, rank });
    }
    out.sort((a, b) => a.rank - b.rank || a.word.length - b.word.length);
    return out;
  }

  // Estimate partner kanji ruby gloss cleanly from partner's known readings when present in wordReading
  function buildWordSegments(word, wordReading, targetChar) {
    const own = data.byChar.get(targetChar);
    const chars = [...word];
    return chars.map((c) => {
      if (c === targetChar || !isKanjiChar(c) || withinLevel(c, own)) return { ch: c };
      const pIt = data.byChar.get(c);
      if (!pIt) return { ch: c, partner: true };
      const cands = [...pIt.on, ...pIt.kun].map(cleanReading).filter(Boolean).sort((a, b) => b.length - a.length);
      const matched = cands.find((rd) => wordReading.includes(rd)) || pIt.reading || '';
      return { ch: c, ruby: matched, partner: true, partnerMean: pIt.meaning };
    });
  }

  function buildReadingSetForKanji(ch) {
    const it = data.byChar.get(ch);
    if (!it) return [];
    if (CURATED_READING_ITEMS[ch]) {
      return (strictNow(it) ? CURATED_READING_ITEMS[ch].strict : CURATED_READING_ITEMS[ch].showcase).map((x) => ({ ...x }));
    }

    const words = collectWordsForKanji(ch);
    const pool = strictNow(it)
      ? words.filter((w) => w.strict10)
      : [...words.filter((w) => w.strict10).slice(0, 2), ...words.filter((w) => !w.strict10).slice(0, 2), ...words.filter((w) => w.strict10).slice(2)];
    const dedup = [];
    const seenW = new Set();
    const seenR = new Set();
    for (const w of pool) {
      if (seenW.has(w.word)) continue;
      if (dedup.length < 3 && (!seenR.has(w.reading) || dedup.length === 0)) {
        seenW.add(w.word);
        seenR.add(w.reading);
        dedup.push(w);
      }
    }
    if (!dedup.length) {
      const rd = cleanReading(it.reading || it.kun[0] || it.on[0] || '');
      if (rd) {
        dedup.push({ word: ch, reading: rd, meaning: it.meaning, strict10: true, kanjiInWord: [ch] });
      }
    }

    return dedup.slice(0, 3).map((w) => {
      const segs = buildWordSegments(w.word, w.reading, ch);
      const readings = plainReadings(w.reading, w.word);
      const hasPartner = segs.some((s) => s.partner);
      const meanText = w.meaning || (w.word === ch ? it.meaning : `${it.meaning} compound`);
      const onMatch = it.on.map(cleanReading).find((r) => r && w.reading.includes(r));
      const kunMatch = it.kun.map(cleanReading).find((r) => r && w.reading.includes(r));
      const shuhitsu = onMatch
        ? `In 「${w.word}」 (${meanText}), ${ch} uses its On’yomi 「${onMatch}」.`
        : kunMatch
        ? `In 「${w.word}」 (${meanText}), ${ch} uses its Kun’yomi 「${kunMatch}」.`
        : `「${w.word}」 reads 「${w.reading}」 — meaning “${meanText}”.${hasPartner ? tx('むずかしい漢字には、ふりがなが付いています。', ' Harder kanji carry a small reading.') : ''}`;

      return {
        word: w.word,
        wordReading: w.word.includes('、') ? w.reading : readings[0] || w.reading,
        readings,
        targetReading: onMatch || kunMatch || w.reading,
        meaning: meanText,
        strict10: w.strict10,
        sentence: [
          { text: 'ことば：' },
          { target: true, segments: segs },
          { text: ` （${meanText}）` },
        ],
        distractors: buildWordDistractors(readings, it),
        shuhitsu,
      };
    });
  }

  function buildWordDistractors(readings, it) {
    const [correct = ''] = readings;
    const out = new Set();
    const rawHost = host.findReadingDistractors?.(correct, 6, false) || [];
    for (const d of rawHost) {
      const c = cleanReading(d);
      if (c && !readings.includes(c) && Math.abs(c.length - correct.length) <= 2) out.add(c);
      if (out.size >= 3) break;
    }
    // Add alternate readings of the same kanji or phonetic neighbors for crisp plausibility
    const altPool = [...(it?.on || []), ...(it?.kun || [])].map(cleanReading).filter((r) => r && !readings.includes(r));
    for (const a of altPool) {
      if (out.size >= 3) break;
      if (correct.length <= 2) out.add(a);
    }
    const fallback = ['おと', 'こう', 'せい', 'しん', 'かん', 'たい', 'めい', 'ぶん', 'みち', 'やま'];
    for (const f of fallback) {
      if (out.size >= 3) break;
      if (!readings.includes(f)) out.add(f);
    }
    return [...out].slice(0, 3);
  }

  function buildWritingPromptsForKanji(ch) {
    const it = data.byChar.get(ch);
    if (!it) return [];
    if (CURATED_WRITING_PROMPTS[ch]) return CURATED_WRITING_PROMPTS[ch];

    const words = collectWordsForKanji(ch);
    const preferred = words.find((w) => w.strict10 && w.word === ch)
      || words.find((w) => w.strict10 && w.word.length === 2)
      || words[0];

    const cueKana = preferred?.word === ch
      ? preferred.reading
      : (cleanReading(it.kun[0] || it.on[0] || it.reading || ''));

    const meaning = preferred?.meaning || it.meaning || '';
    const radHint = `${it.radObj?.displayChar || ''} (${it.radObj?.jaName || it.radObj?.en || 'radical'})`;
    return [{
      before: preferred && preferred.word !== ch ? `「${preferred.word.replace(ch, '＿')}」（${preferred.reading}）の ` : 'つぎの ことばの ',
      cueKana: cueKana || it.reading || '—',
      after: ' を かンじで かく。'.replace('かンじ', 'かんじ'),
      meaning: meaning ? `${it.meaning} · ${meaning}` : it.meaning,
      word: preferred?.word || ch,
      shuhitsu: `${ch} has ${it.strokes} strokes · radical ${radHint}${levelRank(it) < 0 ? '' : ` · ${it.gradeMeta?.label || ''}`}.`,
    }];
  }

  function pickStrokeOrdinal(ch, paths) {
    const n = paths?.length || 0;
    if (n <= 1) return 0;
    if (ch === '音' && n >= 5) return 4; // 5th stroke (long dividing bar under 立)
    return Math.min(n - 1, Math.max(1, Math.floor(n * 0.52)));
  }

  function resetKanjiSession(ch) {
    clearTimers();
    activeChar = ch;
    activeStep = 'reading';
    pickerOpen = false;

    readingItems = buildReadingSetForKanji(ch);
    readingIdx = 0;
    readingDone = false;
    readingFirstAttempt = null;
    readingRetries = 0;
    readingResults = [];

    const paths = getStrokePaths(ch);
    strokeTargetIdx = pickStrokeOrdinal(ch, paths);
    strokePhase = 'ordinal';
    strokeOrdFirst = null;
    strokeOrdRetries = 0;
    strokeCntFirst = null;
    strokeCntRetries = 0;
    strokePassed = false;
    strokeHelpUsed = false;

    writeLadder = 'unaided';
    writeUsedAssist = false;
    writeChecked = false;
    writeShowNums = false;
    writeFirstStrokes = null;
    writeRetries = 0;
    writeOutcome = null;
    writeStrokes = [];
    writePromptIdx = 0;
  }

  function kentenBadgeHtml(ev) {
    const pip = (lbl, val) => {
      const sym = val === 'unaided' ? '●' : val === 'assisted' ? '○' : '·';
      const cls = val === 'unaided' ? 'is-solid' : val === 'assisted' ? 'is-hollow' : '';
      return `<span class="kp-at-kpip ${cls}">${lbl} ${sym}</span>`;
    };
    return `${pip('読', ev?.reading)}${pip('画', ev?.strokes)}${pip('書', ev?.writing)}`;
  }

  function renderHeader(it) {
    const list = levelList(levelRank(it));
    const at = list.findIndex((x) => x.char === it.char);
    const ev = it.skillEvidence || {};
    const level = levelRank(it) < 0 ? '' : it.kk;

    return `
      <header class="kp-at-head">
        <div class="kp-at-head-l">
          <button type="button" class="kp-at-back" data-at="close" title="Return to Wall (Esc)">← Return to Wall</button>
          <div class="kp-at-kanji-nav">
            <button type="button" class="kp-at-navbtn" data-at="prev-k" title="${level ? tx(`前の${level}の漢字`, `Previous ${level} kanji`) : tx('前の漢字', 'Previous kanji')}">‹</button>
            <button type="button" class="kp-at-kpick-btn${pickerOpen ? ' is-active' : ''}" data-at="toggle-picker" title="${tx(`${levelName(it)}の${list.length}字から選ぶ`, `Choose from the ${list.length} kanji here · ${levelName(it)}`)}">
              <span class="kp-at-kpick-k" lang="ja">${it.char}</span>
              <span class="kp-at-kpick-meta">
                <span>${levelName(it)}${at >= 0 ? ` · ${at + 1}/${list.length}` : ''}</span>
                <small>${escHtml(it.meaning)}</small>
              </span>
              <span>▾</span>
            </button>
            <button type="button" class="kp-at-navbtn" data-at="next-k" title="${level ? tx(`次の${level}の漢字`, `Next ${level} kanji`) : tx('次の漢字', 'Next kanji')}">›</button>
          </div>
        </div>

        <nav class="kp-at-steps" aria-label="Practice modalities">
          <button type="button" class="kp-at-step${activeStep === 'reading' ? ' is-active' : ''}${ev.reading ? ' is-done' : ''}" data-at-step="reading">
            <span>1. 読 Reading</span>
            <span class="kp-at-step-dot">${ev.reading === 'unaided' ? '●' : ev.reading === 'assisted' ? '○' : ''}</span>
          </button>
          <button type="button" class="kp-at-step${activeStep === 'strokes' ? ' is-active' : ''}${ev.strokes ? ' is-done' : ''}" data-at-step="strokes">
            <span>2. 画 Strokes</span>
            <span class="kp-at-step-dot">${ev.strokes === 'unaided' ? '●' : ev.strokes === 'assisted' ? '○' : ''}</span>
          </button>
          <button type="button" class="kp-at-step${activeStep === 'writing' ? ' is-active' : ''}${ev.writing ? ' is-done' : ''}" data-at-step="writing">
            <span>3. 書 Writing</span>
            <span class="kp-at-step-dot">${ev.writing === 'unaided' ? '●' : ev.writing === 'assisted' ? '○' : ''}</span>
          </button>
          <button type="button" class="kp-at-step${activeStep === 'summary' ? ' is-active' : ''}" data-at-step="summary">
            <span>印 Sign-Off</span>
          </button>
        </nav>

        <div class="kp-at-head-r">
          <div class="kp-at-kenten" title="Local practice Kenten triad (● Unaided · ○ Assisted)">${kentenBadgeHtml(ev)}</div>
          <button type="button" class="kp-d-x" data-at="close" aria-label="Close Practice Studio">×</button>
        </div>
      </header>
    `;
  }

  function renderPickerDrawer() {
    if (!pickerOpen) return '';
    const it = data.byChar.get(activeChar);
    const list = levelList(levelRank(it));
    return `
      <div class="kp-at-picker" data-at-picker>
        <div class="kp-at-picker-head">
          <span>${tx(`${levelName(it)}・${list.length}字（選ぶと練習できます）`, `${levelName(it)} · all ${list.length} kanji (tap one to practice it)`)}</span>
          <button type="button" class="kp-at-mini" data-at="toggle-picker">Hide</button>
        </div>
        <div class="kp-at-picker-grid" lang="ja">
          ${list.map((k) => {
            const ev = k.skillEvidence || {};
            const hasAll = ev.reading && ev.strokes && ev.writing;
            const hasAny = ev.reading || ev.strokes || ev.writing;
            const enrolled = Boolean(k.kanjiStudy?.enrolled);
            return `
              <button type="button" class="kp-at-pcell${k.char === activeChar ? ' is-cur' : ''}${enrolled ? ' is-enrolled' : ''}${hasAll ? ' is-complete' : hasAny ? ' is-partial' : ''}" data-at-pick="${k.char}" title="${k.char} (${k.reading}) · ${k.meaning}">
                <span class="kp-at-pcell-k">${k.char}</span>
                <span class="kp-at-pcell-dots">${ev.reading === 'unaided' ? '●' : ev.reading ? '○' : '·'}${ev.strokes === 'unaided' ? '●' : ev.strokes ? '○' : '·'}${ev.writing === 'unaided' ? '●' : ev.writing ? '○' : '·'}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function renderSentenceHtml(parts) {
    return parts.map((p) => {
      if (p.text != null) return `<span>${escHtml(p.text)}</span>`;
      if (p.target) {
        const inner = p.segments.map((seg) => {
          if (seg.ruby) {
            return `<ruby class="kp-at-partner" title="Partner kanji gloss (${escHtml(seg.partnerMean || tx('むずかしい漢字', 'a harder kanji'))})">${escHtml(seg.ch)}<rt>${escHtml(seg.ruby)}</rt></ruby>`;
          }
          return `<span class="kp-at-tgt-ch">${escHtml(seg.ch)}</span>`;
        }).join('');
        return `<span class="kp-at-word-box">${inner}</span>`;
      }
      return '';
    }).join('');
  }

  // === STEP 1: FAMILY A — CONTEXTUAL WORD READING (読 · #6–#9) ===
  function renderReadingStep(it) {
    if (!readingItems.length) {
      return `
        <div class="kp-at-card">
          <div class="kp-at-eyebrow">Family A · Contextual Word Reading (読)</div>
          <p class="kp-at-note">No contextual reading item available for ${it.char} in the current word list.</p>
          <div class="kp-at-actions"><button type="button" class="kp-at-primary" data-at-step="strokes">Continue to 2. 画 Strokes →</button></div>
        </div>
      `;
    }
    const item = readingItems[readingIdx] || readingItems[0];
    const hasPartnerRuby = item.sentence.some((p) => p.target && p.segments.some((s) => s.ruby));
    const opts = [...new Set([item.wordReading, ...(item.distractors || [])])]
      .slice(0, 4)
      .sort((a, b) => ((a.charCodeAt(0) + activeChar.charCodeAt(0) + readingIdx) % 13) - ((b.charCodeAt(0) + activeChar.charCodeAt(0) + readingIdx) % 13));

    return `
      <div class="kp-at-card kp-at-reading-card">
        <div class="kp-at-card-top">
          <div>
            <div class="kp-at-eyebrow">Family A · Contextual Word Reading (読) · Item ${readingIdx + 1} of ${readingItems.length}</div>
            <h2 class="kp-at-prompt-title">Read the framed word in context</h2>
          </div>
          <div class="kp-at-read-ctrls">
            ${levelRank(it) < 0 ? '' : `<label class="kp-at-strict" title="${tx('どの漢字もこの級か、それよりやさしい級のことばだけを出します', 'Show only words whose kanji are all of this level or an easier one')}">
              <input type="checkbox" data-at="strict10" ${strict10Only ? 'checked' : ''} />
              <span>${it.kk === '10級' ? tx('10級の漢字だけ', 'Strict 10級 only') : tx('この級までの漢字だけ', 'Up to this level only')}</span>
            </label>`}
            <div class="kp-seg" role="group" aria-label="Reading input mode">
              <button type="button" class="kp-seg-btn${!readingUseChoice ? ' is-active' : ''}" data-at-rmode="typed" title="Unaided typed recall earns solid 読 ●">Type Kana (●)</button>
              <button type="button" class="kp-seg-btn${readingUseChoice ? ' is-active' : ''}" data-at-rmode="choice" title="4-choice assistance earns hollow 読 ○">4-Choice (○)</button>
            </div>
          </div>
        </div>

        <div class="kp-at-sentence" lang="ja">${renderSentenceHtml(item.sentence)}</div>
        <div class="kp-at-cue-meta">
          <span>Meaning: <b>${escHtml(item.meaning)}</b></span>
          ${item.strict10 && levelRank(it) >= 0 ? `<span class="kp-at-pill is-strict">${it.kk === '10級' ? tx('10級の漢字だけのことば', 'Strict 10級 word') : tx('この級までの漢字だけのことば', 'All kanji up to this level')}</span>` : ''}
          ${hasPartnerRuby ? '<span class="kp-at-pill">Partner-Kanji Gloss shown above higher-grade kanji</span>' : ''}
        </div>

        ${!readingUseChoice ? `
          <form class="kp-at-form" data-at-read-form>
            <div class="kp-at-input-row">
              <input type="text" class="kp-at-input" data-at-read-in
                placeholder="Type hiragana or romaji (e.g. ${escHtml(item.wordReading)} or romaji)…"
                autocomplete="off" spellcheck="false" ${readingDone ? 'disabled' : ''} />
              <span class="kp-at-preview" data-at-read-prev lang="ja"></span>
              <button type="submit" class="kp-at-primary" ${readingDone ? 'disabled' : ''}>Check</button>
            </div>
            <div class="kp-at-sub-hint">First-try unaided kana earns solid <b>読 ●</b> · Romaji converts live to hiragana.</div>
          </form>
        ` : `
          <div class="kp-at-choices" lang="ja">
            ${opts.map((rd) => `<button type="button" class="kp-at-choice" data-at-choice="${escHtml(rd)}" ${readingDone ? 'disabled' : ''}>${escHtml(rd)}</button>`).join('')}
          </div>
          <div class="kp-at-sub-hint">4-Choice mode provides recognition support and logs hollow <b>読 ○</b>.</div>
        `}

        <div class="kp-at-shuhitsu is-hidden" data-at-read-fb></div>

        <div class="kp-at-actions">
          ${readingDone ? `
            <button type="button" class="kp-at-primary" data-at="read-next">
              ${readingIdx + 1 < readingItems.length ? `Next Word (${readingIdx + 2}/${readingItems.length}) →` : 'Continue to 2. 画 Strokes →'}
            </button>
          ` : `
            <button type="button" class="kp-at-ghost" data-at="read-reveal">Show reading (assisted)</button>
            <button type="button" class="kp-at-ghost" data-at-step="strokes">Skip to Strokes ›</button>
          `}
        </div>
      </div>
    `;
  }

  // === STEP 2: FAMILY B — DETERMINISTIC KANJIVG STROKE ORDINAL (#26) & COUNT (#25) (画) ===
  function renderStrokesStep(it) {
    const paths = getStrokePaths(it.char);
    if (!paths || !paths.length) {
      return `
        <div class="kp-at-card">
          <div class="kp-at-eyebrow">Family B · Stroke Order & Count (画)</div>
          <p class="kp-at-note" data-stroke-state="missing-kanjivg" lang="ja">${MISSING_KANJIVG_MESSAGE}</p>
          <div class="kp-at-actions">
            <button type="button" class="kp-at-primary" data-at-step="writing">Continue to 3. 書 Writing →</button>
          </div>
        </div>
      `;
    }

    const total = paths.length;
    const ordNum = strokeTargetIdx + 1;
    const countChoices = [...new Set([
      Math.max(1, total - 2),
      Math.max(1, total - 1),
      total,
      total + 1,
      total + 2,
    ])].slice(0, 4).sort((a, b) => a - b);

    return `
      <div class="kp-at-card kp-at-strokes-card">
        <div class="kp-at-card-top">
          <div>
            <div class="kp-at-eyebrow">Family B · Stroke Order (#26) & Count (#25) (画) · KanjiVG Verified</div>
            <h2 class="kp-at-prompt-title">
              ${strokePhase === 'ordinal'
                ? `Which stroke number is highlighted in vermilion?`
                : strokePhase === 'count'
                ? `How many total strokes compose 「${it.char}」?`
                : `Stroke order verified for 「${it.char}」 (${total}画)`}
            </h2>
          </div>
          <div class="kp-at-badge">${strokePhase === 'ordinal' ? 'Part 1 of 2 · Ordinal' : strokePhase === 'count' ? 'Part 2 of 2 · Total Count' : 'Complete'}</div>
        </div>

        <div class="kp-at-stroke-layout">
          <div class="kp-at-stroke-stage">
            <div class="kp-at-svg-frame" data-at-stroke-svg></div>
            ${strokePhase !== 'ordinal' ? `
              <button type="button" class="kp-at-mini" data-at="stroke-replay">▶ Replay strokes 1–${ordNum}</button>
            ` : ''}
          </div>

          <div class="kp-at-stroke-panel">
            ${strokePhase === 'ordinal' ? `
              <div class="kp-at-sub-hint">The vermilion dot marks where that stroke begins. Choose its ordinal number:</div>
              <div class="kp-at-numgrid">
                ${Array.from({ length: total }, (_, i) => i + 1).map((n) => `
                  <button type="button" class="kp-at-numbtn" data-at-ord="${n}">${n}</button>
                `).join('')}
              </div>
              <div class="kp-at-actions" style="margin-top:10px">
                <button type="button" class="kp-at-ghost" data-at="stroke-reveal">Show animated order (assisted)</button>
              </div>
            ` : strokePhase === 'count' ? `
              <div class="kp-at-shuhitsu is-good" style="margin-bottom:10px">
                <span class="kp-at-shu-lbl">朱筆</span>
                <span>Stroke <b>#${ordNum}</b> confirmed! ${escHtml(CURATED_STROKE_NOTES[it.char] || `Watch how strokes 1–${ordNum} build the frame of 「${it.char}」.`)}</span>
              </div>
              <div class="kp-at-sub-hint">Now confirm the total stroke count of 「${it.char}」:</div>
              <div class="kp-at-numgrid is-wide">
                ${countChoices.map((n) => `<button type="button" class="kp-at-numbtn is-wide" data-at-cnt="${n}">${n}画</button>`).join('')}
              </div>
            ` : `
              <div class="kp-at-shuhitsu is-good">
                <span class="kp-at-shu-lbl">朱筆</span>
                <span><b>${it.char}</b> has <b>${total} strokes</b> (highlighted stroke was #${ordNum}). ${escHtml(CURATED_STROKE_NOTES[it.char] || `Radical ${it.radObj?.displayChar || ''} (${it.radObj?.jaName || it.radObj?.en || ''}).`)}</span>
              </div>
              <div class="kp-at-actions" style="margin-top:14px">
                <button type="button" class="kp-at-primary" data-at-step="writing">Continue to 3. 書 Writing →</button>
                <button type="button" class="kp-at-ghost" data-at="stroke-another">Test another stroke</button>
              </div>
            `}
            <div class="kp-at-shuhitsu is-hidden" data-at-stroke-fb></div>
          </div>
        </div>
      </div>
    `;
  }

  function mountStrokeQuestionSvg(it, { animateTo = 0, showNums = false } = {}) {
    const hostBox = overlay.querySelector('[data-at-stroke-svg]');
    if (!hostBox) return;
    const paths = getStrokePaths(it.char);
    if (!paths || !paths.length) return;
    clearTimers();

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 109 109');
    svg.setAttribute('class', 'kp-at-kvg');
    svg.innerHTML = `
      <g class="kp-at-kvg-grid">
        <line x1="54.5" y1="3" x2="54.5" y2="106" stroke-dasharray="2.5 3.5"/>
        <line x1="3" y1="54.5" x2="106" y2="54.5" stroke-dasharray="2.5 3.5"/>
      </g>
    `;

    const baseG = document.createElementNS(SVG_NS, 'g');
    const animG = document.createElementNS(SVG_NS, 'g');
    const numG = document.createElementNS(SVG_NS, 'g');
    numG.setAttribute('class', 'kp-at-kvg-nums');
    const pts = getStrokeStartPoints(it.char) || [];

    paths.forEach((d, idx) => {
      const p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', d);
      if (animateTo > 0) {
        p.setAttribute('class', 'kp-at-kvg-ghost');
      } else {
        p.setAttribute('class', idx === strokeTargetIdx ? 'kp-at-kvg-target' : 'kp-at-kvg-base');
      }
      baseG.append(p);
    });

    if (animateTo === 0 && pts[strokeTargetIdx]) {
      const pt = pts[strokeTargetIdx];
      const dot = document.createElementNS(SVG_NS, 'circle');
      dot.setAttribute('cx', String(pt.x));
      dot.setAttribute('cy', String(pt.y));
      dot.setAttribute('r', '3.3');
      dot.setAttribute('class', 'kp-at-kvg-dot');
      baseG.append(dot);
    }

    svg.append(baseG, animG, numG);
    hostBox.innerHTML = '';
    hostBox.append(svg);

    if (animateTo > 0) {
      const count = Math.min(animateTo, paths.length);
      let delay = 40;
      for (let i = 0; i < count; i++) {
        const p = document.createElementNS(SVG_NS, 'path');
        p.setAttribute('d', paths[i]);
        p.setAttribute('class', i === strokeTargetIdx ? 'kp-at-kvg-target' : 'kp-at-kvg-anim');
        animG.append(p);
        let len = 100;
        try { len = Math.max(18, p.getTotalLength()); } catch {}
        p.style.strokeDasharray = `${len}`;
        p.style.strokeDashoffset = `${len}`;
        const dur = Math.max(170, Math.min(320, Math.round(len * 2.0)));
        const t = setTimeout(() => {
          p.style.transition = `stroke-dashoffset ${dur}ms cubic-bezier(.32, .05, .25, 1)`;
          p.style.strokeDashoffset = '0';
          if (showNums && pts[i]) {
            const txt = document.createElementNS(SVG_NS, 'text');
            txt.setAttribute('x', String(Math.max(7, Math.min(101, pts[i].x - 2.4))));
            txt.setAttribute('y', String(Math.max(10, Math.min(103, pts[i].y - 2.4))));
            if (i === strokeTargetIdx) txt.setAttribute('class', 'is-target');
            txt.textContent = String(i + 1);
            numG.append(txt);
          }
        }, delay);
        animTimers.push(t);
        delay += 220;
      }
    }
  }

  // === STEP 3: FAMILY C — CALLIGRAPHIC BRUSH-INK WRITING & ANIMATED VERMILION OVERLAY (書 · #14, #23) ===
  function renderWritingStep(it) {
    const prompts = buildWritingPromptsForKanji(it.char);
    const pr = prompts[writePromptIdx % prompts.length] || prompts[0];
    const paths = getStrokePaths(it.char) || [];
    const expected = paths.length || it.strokes;
    const drawn = writeStrokes.length;
    const countMatch = drawn === expected;

    return `
      <div class="kp-at-card kp-at-writing-card">
        <div class="kp-at-card-top">
          <div>
            <div class="kp-at-eyebrow">Family C · Contextual Brush Writing (書) · Trace → Copy → Unaided Recall</div>
            <h2 class="kp-at-prompt-title">Write the kanji for the bracketed kana</h2>
          </div>
          <div class="kp-seg" role="group" aria-label="Writing assistance ladder">
            <button type="button" class="kp-seg-btn${writeLadder === 'trace' ? ' is-active' : ''}" data-at-ladder="trace" title="Faint ghost underlayer (logs ○)">Trace (○)</button>
            <button type="button" class="kp-seg-btn${writeLadder === 'copy' ? ' is-active' : ''}" data-at-ladder="copy" title="Reference specimen beside pad (logs ○)">Copy (○)</button>
            <button type="button" class="kp-seg-btn${writeLadder === 'unaided' ? ' is-active' : ''}" data-at-ladder="unaided" title="Blank pad — only Unaided Recall earns solid 書 ●">Unaided (●)</button>
          </div>
        </div>

        <div class="kp-at-write-cue" lang="ja">
          <span>${escHtml(pr.before)}</span><span class="kp-at-kana-box">${escHtml(pr.cueKana)}</span><span>${escHtml(pr.after)}</span>
          <span class="kp-at-write-mean">(${escHtml(pr.meaning)})</span>
        </div>

        <div class="kp-at-write-stage">
          <div class="kp-at-pad-col">
            <div class="kp-at-pad-wrap" data-at-pad-wrap>
              <div class="kp-at-pad-grid" aria-hidden="true"></div>
              <div class="kp-at-pad-trace${writeLadder === 'trace' ? '' : ' is-hidden'}" data-at-trace-svg></div>
              <canvas class="kp-at-pad-canvas" data-at-canvas width="560" height="560"></canvas>
              <div class="kp-at-pad-overlay${writeChecked ? '' : ' is-hidden'}" data-at-overlay-svg></div>
            </div>
            <div class="kp-at-pad-bar">
              <span class="kp-at-stroke-cnt" data-at-drawn-cnt>Drawn: <b>${drawn}</b></span>
              <div class="kp-at-pad-btns">
                <button type="button" class="kp-at-mini" data-at="pad-undo" ${!drawn || writeChecked ? 'disabled' : ''}>Undo</button>
                <button type="button" class="kp-at-mini" data-at="pad-clear" ${!drawn ? 'disabled' : ''}>Clear</button>
                ${writeChecked ? `<button type="button" class="kp-at-mini" data-at="pad-replay">▶ Replay</button>` : ''}
              </div>
            </div>
          </div>

          <div class="kp-at-write-side">
            ${writeLadder === 'copy' ? `
              <div class="kp-at-copy-ref">
                <div class="kp-at-copy-lbl">Copy Reference (assisted · ○)</div>
                <div class="kp-at-copy-k" lang="ja">${it.char}</div>
                <div class="kp-at-copy-sub">${expected} strokes · ${escHtml(it.radObj?.displayChar || '')} ${escHtml(it.radObj?.jaName || it.radObj?.en || '')}</div>
              </div>
            ` : ''}

            ${!writeChecked ? `
              <div class="kp-at-write-guide">
                <p>Draw naturally with mouse, trackpad, or stylus — brush width tapers with stroke speed.</p>
                <p class="kp-at-sub-hint">When ready, press <b>Check &amp; Compare</b> to watch the official vermilion KanjiVG strokes animate directly over your ink.</p>
                <div class="kp-at-actions" style="margin-top:12px">
                  <button type="button" class="kp-at-primary" data-at="pad-check">Check &amp; Compare →</button>
                  <button type="button" class="kp-at-ghost" data-at="pad-forgot">Forgot — show me</button>
                </div>
              </div>
            ` : `
              <div class="kp-at-compare-box">
                <div class="kp-at-compare-cnt${countMatch ? ' is-match' : ' is-diff'}">
                  ${drawn === 0
                    ? `Model revealed: 「${it.char}」 has ${expected} strokes.`
                    : countMatch
                    ? `✓ Stroke count matches: you drew ${drawn} strokes · 「${it.char}」 has ${expected}.`
                    : `You drew ${drawn} stroke${drawn === 1 ? '' : 's'} · 「${it.char}」 has ${expected} — compare against the vermilion replay.`}
                </div>
                <div class="kp-at-shuhitsu">
                  <span class="kp-at-shu-lbl">朱筆</span>
                  <span>${escHtml(pr.shuhitsu)}</span>
                </div>
                <div class="kp-at-self-q">Honest self-check — how did your brush ink compare?</div>
                <div class="kp-at-self-btns">
                  <button type="button" class="kp-at-self is-good" data-at-self="nailed">
                    <span>Nailed it</span>
                    <small>${!writeUsedAssist && writeLadder === 'unaided' && writeRetries === 0 ? 'Logs solid 書 ●' : 'Logs hollow 書 ○'}</small>
                  </button>
                  <button type="button" class="kp-at-self is-retry" data-at-self="close">
                    <span>Close — retry</span>
                    <small>Clear pad &amp; draw again</small>
                  </button>
                  <button type="button" class="kp-at-self is-forgot" data-at-self="forgot">
                    <span>Forgot — show me</span>
                    <small>Show stroke #s &amp; trace</small>
                  </button>
                </div>
              </div>
            `}

            <div class="kp-at-brush-door">
              <span>Want a quiet, kanji-only calligraphy sanctuary?</span>
              <button type="button" class="kp-at-link" data-at="open-quiet-brush">Open Quiet Writing Room (筆) →</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderTraceSvg(it) {
    const box = overlay.querySelector('[data-at-trace-svg]');
    if (!box) return;
    const paths = getStrokePaths(it.char) || [];
    if (!paths.length) { box.innerHTML = ''; return; }
    box.innerHTML = `
      <svg viewBox="0 0 109 109" class="kp-at-trace-svg" aria-hidden="true">
        ${paths.map((d) => `<path d="${d}" />`).join('')}
      </svg>
    `;
  }

  function playVermilionOverlay(it, { showNumbers = writeShowNums } = {}) {
    const box = overlay.querySelector('[data-at-overlay-svg]');
    if (!box) return;
    const paths = getStrokePaths(it.char) || [];
    if (!paths.length) return;
    clearTimers();

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 109 109');
    svg.setAttribute('class', 'kp-at-vermilion-svg');
    const pathG = document.createElementNS(SVG_NS, 'g');
    const numG = document.createElementNS(SVG_NS, 'g');
    numG.setAttribute('class', 'kp-at-kvg-nums');
    svg.append(pathG, numG);
    box.innerHTML = '';
    box.append(svg);

    const pts = getStrokeStartPoints(it.char) || [];
    let delay = 50;
    const stepMs = paths.length <= 6 ? 250 : paths.length <= 12 ? 195 : 155;

    paths.forEach((d, i) => {
      const p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', d);
      p.setAttribute('class', 'kp-at-vermilion-stroke');
      pathG.append(p);
      let len = 100;
      try { len = Math.max(18, p.getTotalLength()); } catch {}
      p.style.strokeDasharray = `${len}`;
      p.style.strokeDashoffset = `${len}`;
      const dur = Math.max(160, Math.min(310, Math.round(len * 2.0)));
      const t = setTimeout(() => {
        p.style.transition = `stroke-dashoffset ${dur}ms cubic-bezier(.32, .05, .25, 1)`;
        p.style.strokeDashoffset = '0';
        if (showNumbers && pts[i]) {
          const txt = document.createElementNS(SVG_NS, 'text');
          txt.setAttribute('x', String(Math.max(7, Math.min(101, pts[i].x - 2.4))));
          txt.setAttribute('y', String(Math.max(10, Math.min(103, pts[i].y - 2.4))));
          txt.textContent = String(i + 1);
          numG.append(txt);
        }
      }, delay);
      animTimers.push(t);
      delay += stepMs;
    });
  }

  function redrawBrushCanvas() {
    const canvas = overlay.querySelector('[data-at-canvas]');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = canvas.width / 280;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, 280, 280);

    const isDark = root.dataset.tone === 'dark';
    const inkColor = isDark ? '#f3ede0' : '#171e29';
    ctx.fillStyle = inkColor;
    ctx.strokeStyle = inkColor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const stroke of writeStrokes) {
      if (!stroke.length) continue;
      if (stroke.length === 1) {
        ctx.beginPath();
        ctx.arc(stroke[0].x, stroke[0].y, stroke[0].w * 0.5, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      for (let i = 1; i < stroke.length; i++) {
        const a = stroke[i - 1];
        const b = stroke[i];
        ctx.beginPath();
        ctx.lineWidth = (a.w + b.w) * 0.5;
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }

  function bindBrushCanvas() {
    const canvas = overlay.querySelector('[data-at-canvas]');
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(280 * dpr);
    canvas.height = Math.round(280 * dpr);
    redrawBrushCanvas();

    let drawing = false;
    let curStroke = null;
    let activePtr = null;

    const toPt = (ev) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((ev.clientX - r.left) / Math.max(1, r.width)) * 280,
        y: ((ev.clientY - r.top) / Math.max(1, r.height)) * 280,
        t: performance.now(),
      };
    };

    const updateCountDom = () => {
      const cntEl = overlay.querySelector('[data-at-drawn-cnt]');
      if (cntEl) cntEl.innerHTML = `Drawn: <b>${writeStrokes.length}</b>`;
      const undoBtn = overlay.querySelector('[data-at="pad-undo"]');
      const clrBtn = overlay.querySelector('[data-at="pad-clear"]');
      if (undoBtn) undoBtn.disabled = !writeStrokes.length || writeChecked;
      if (clrBtn) clrBtn.disabled = !writeStrokes.length;
    };

    canvas.addEventListener('pointerdown', (ev) => {
      if (writeChecked || ev.button > 0) return;
      ev.preventDefault();
      drawing = true;
      activePtr = ev.pointerId;
      try { canvas.setPointerCapture(ev.pointerId); } catch {}
      const p = toPt(ev);
      const pressure = ev.pressure && ev.pressure > 0 && ev.pressure !== 0.5 ? ev.pressure : 0.65;
      p.w = 7.4 + pressure * 2.2;
      curStroke = [p];
      writeStrokes.push(curStroke);
      redrawBrushCanvas();
      updateCountDom();
    });

    canvas.addEventListener('pointermove', (ev) => {
      if (!drawing || ev.pointerId !== activePtr || !curStroke) return;
      ev.preventDefault();
      const p = toPt(ev);
      const prev = curStroke[curStroke.length - 1];
      const dist = Math.hypot(p.x - prev.x, p.y - prev.y);
      if (dist < 1.3) return;
      const dt = Math.max(4, p.t - prev.t);
      const vel = dist / dt; // px/ms
      const targetW = Math.max(3.2, Math.min(9.8, 9.5 - vel * 3.8));
      p.w = prev.w * 0.62 + targetW * 0.38;
      curStroke.push(p);
      redrawBrushCanvas();
    });

    const endStroke = (ev) => {
      if (!drawing || ev.pointerId !== activePtr) return;
      drawing = false;
      curStroke = null;
      activePtr = null;
      try { canvas.releasePointerCapture(ev.pointerId); } catch {}
      updateCountDom();
    };
    canvas.addEventListener('pointerup', endStroke);
    canvas.addEventListener('pointercancel', endStroke);
  }

  // === STEP 4: CALM VERMILION HANKO SIGN-OFF SUMMARY ===
  function renderSummaryStep(it) {
    const ev = it.skillEvidence || { reading: null, strokes: null, writing: null, attemptCount: 0 };
    const ks = it.kanjiStudy || { enrolled: false, canEnroll: Boolean(it.inBunki) };
    const seal = (kanji, label, val) => {
      const cls = val === 'unaided' ? 'is-solid' : val === 'assisted' ? 'is-hollow' : 'is-empty';
      const desc = val === 'unaided' ? 'Unaided ●' : val === 'assisted' ? 'Assisted ○' : 'Not practiced yet';
      return `
        <div class="kp-at-hanko-card ${cls}">
          <div class="kp-at-hanko" lang="ja">${kanji}</div>
          <div class="kp-at-hanko-lbl">${label}</div>
          <div class="kp-at-hanko-st">${desc}</div>
        </div>
      `;
    };

    return `
      <div class="kp-at-card kp-at-summary-card">
        <div class="kp-at-eyebrow">Atelier Sign-Off · Local Practice History</div>
        <div class="kp-at-sum-hero">
          <div class="kp-at-sum-k" lang="ja">${it.char}</div>
          <div>
            <h2 class="kp-at-prompt-title">${escHtml(it.meaning)} <span class="kp-at-sum-rd" lang="ja">${escHtml([...new Set([it.on[0], it.kun[0]].filter(Boolean))].join('・'))}</span></h2>
            <div class="kp-at-sub-hint">
              ${levelName(it)}${levelRank(it) < 0 ? '' : ` · ${it.gradeMeta.label}`} · ${it.strokes} strokes · ${ev.attemptCount || 0} local practice log entr${(ev.attemptCount || 0) === 1 ? 'y' : 'ies'}
            </div>
          </div>
        </div>

        <div class="kp-at-hanko-row">
          ${seal('読', 'Contextual Reading', ev.reading)}
          ${seal('画', 'Stroke Order & Count', ev.strokes)}
          ${seal('書', 'Brush Writing', ev.writing)}
        </div>

        <div class="kp-at-enroll-panel">
          <div>
            <div class="kp-at-enroll-title">Bunki Review Schedule (Explicit Opt-In)</div>
            <div class="kp-at-sub-hint">
              ${ks.enrolled
                ? `「${it.char}」 is enrolled in your Bunki Review schedule (Maki-e Gold on the Wall).`
                : `Practice stays local until you choose to schedule 「${it.char}」 into Bunki Review.`}
            </div>
          </div>
          ${ks.canEnroll ? `
            <button type="button" class="kp-cta-enroll${ks.enrolled ? ' is-enrolled' : ''}" data-at="enroll" ${ks.enrolled ? 'disabled' : ''}>
              ${ks.enrolled ? '✓ Enrolled in Review' : `+ Start Review for ${it.char}`}
            </button>
          ` : '<span class="kp-at-pill">Archive reference only</span>'}
        </div>
        <div class="kp-at-shuhitsu is-hidden" data-at-enroll-fb></div>

        <div class="kp-at-actions">
          <button type="button" class="kp-at-primary" data-at="next-k">${levelRank(it) < 0 ? tx('次の漢字を練習する →', 'Practice Next Kanji →') : tx(`次の${it.kk}の漢字を練習する →`, `Practice Next ${it.kk} Kanji →`)}</button>
          <button type="button" class="kp-at-ghost" data-at="close">Return to Wall (see live Kenten marks)</button>
        </div>
      </div>
    `;
  }

  function render() {
    if (!openState) return;
    const it = data.byChar.get(activeChar);
    if (!it) { close(); return; }

    let stepHtml = '';
    if (activeStep === 'reading') stepHtml = renderReadingStep(it);
    else if (activeStep === 'strokes') stepHtml = renderStrokesStep(it);
    else if (activeStep === 'writing') stepHtml = renderWritingStep(it);
    else stepHtml = renderSummaryStep(it);

    overlay.innerHTML = `
      <div class="kp-at-shell">
        ${renderHeader(it)}
        ${renderPickerDrawer()}
        <main class="kp-at-main">
          ${stepHtml}
        </main>
        <footer class="kp-at-foot">
          <span class="kp-at-kept">${tx('練習の印は、この端末にだけ残ります。復習に入るのは、自分で選んだ漢字だけです。', 'Your practice marks are kept only on this device. A kanji goes into Review only when you choose it.')}</span>
        </footer>
      </div>
    `;

    wireEvents(it);
    if (pickerOpen) {
      // a level can hold hundreds of kanji: the list opens where this one stands
      const grid = overlay.querySelector('.kp-at-picker-grid');
      const cell = grid?.querySelector('.is-cur');
      if (cell) grid.scrollTop = cell.offsetTop - grid.offsetTop - (grid.clientHeight - cell.offsetHeight) / 2;
    }
    if (activeStep === 'strokes') {
      const animateTo = strokePhase === 'ordinal' ? 0 : strokeTargetIdx + 1;
      mountStrokeQuestionSvg(it, { animateTo, showNums: strokePhase !== 'ordinal' });
    } else if (activeStep === 'writing') {
      renderTraceSvg(it);
      bindBrushCanvas();
      if (writeChecked) playVermilionOverlay(it, { showNumbers: writeShowNums });
    } else if (activeStep === 'reading' && !readingUseChoice && !readingDone) {
      requestAnimationFrame(() => overlay.querySelector('[data-at-read-in]')?.focus());
    }
  }

  function stepToKanji(delta) {
    const list = levelList(levelRank(data.byChar.get(activeChar)));
    if (!list.length) return;
    const idx = list.findIndex((x) => x.char === activeChar);
    resetKanjiSession(list[(idx + delta + list.length) % list.length].char);
    render();
  }

  function wireEvents(it) {
    overlay.querySelectorAll('[data-at="close"]').forEach((b) => b.addEventListener('click', () => close()));
    overlay.querySelector('[data-at="prev-k"]')?.addEventListener('click', () => stepToKanji(-1));
    overlay.querySelectorAll('[data-at="next-k"]').forEach((b) => b.addEventListener('click', () => stepToKanji(1)));
    overlay.querySelectorAll('[data-at="toggle-picker"]').forEach((b) => b.addEventListener('click', () => {
      pickerOpen = !pickerOpen;
      render();
    }));
    overlay.querySelectorAll('[data-at-pick]').forEach((b) => b.addEventListener('click', () => {
      resetKanjiSession(b.dataset.atPick);
      render();
    }));
    overlay.querySelectorAll('[data-at-step]').forEach((b) => b.addEventListener('click', () => {
      activeStep = b.dataset.atStep;
      render();
    }));

    const strictChk = overlay.querySelector('[data-at="strict10"]');
    strictChk?.addEventListener('change', () => {
      strict10Only = strictChk.checked;
      readingItems = buildReadingSetForKanji(activeChar);
      readingIdx = 0;
      readingDone = false;
      readingFirstAttempt = null;
      readingRetries = 0;
      readingResults = [];
      render();
    });

    // === Family A Events ===
    overlay.querySelectorAll('[data-at-rmode]').forEach((b) => b.addEventListener('click', () => {
      readingUseChoice = b.dataset.atRmode === 'choice';
      render();
    }));

    const checkReadingAnswer = (rawVal, modeUsed) => {
      const item = readingItems[readingIdx];
      if (!item || readingDone) return;
      const ans = normalizeKanaInput(rawVal);
      if (!ans) return;
      if (readingFirstAttempt === null) readingFirstAttempt = ans;
      const fb = overlay.querySelector('[data-at-read-fb]');

      if ((item.readings || [item.wordReading]).includes(ans)) {
        readingDone = true;
        audio?.playKoto?.(4, 0.08);
        const unaided = modeUsed === 'typed' && readingRetries === 0;
        data.recordLocalPractice({
          target: it.char,
          scope: strictNow(it) ? 'atelier-10kyu-strict' : 'atelier-10kyu',
          itemVersion: ITEM_VERSION,
          family: 'reading',
          mode: unaided ? 'typed-unaided' : 'choice-assisted',
          firstAttempt: readingFirstAttempt,
          finalAttempt: ans,
          retries: readingRetries,
          helpUsed: !unaided,
          outcome: 'correct',
        });
        readingResults.push({ word: item.word, reading: item.wordReading, unaided });
        onPracticeMutated?.();
        render();
        const fbAfter = overlay.querySelector('[data-at-read-fb]');
        if (fbAfter) {
          fbAfter.className = 'kp-at-shuhitsu is-good';
          fbAfter.innerHTML = `<span class="kp-at-shu-lbl">朱筆</span><span><b>${escHtml(item.word)}（${escHtml(item.wordReading)}）</b> — ${escHtml(item.shuhitsu)}</span>`;
        }
      } else {
        readingRetries += 1;
        audio?.playWoodblock?.(260, 0.05);
        if (fb) {
          fb.className = 'kp-at-shuhitsu is-warn';
          fb.innerHTML = `<span class="kp-at-shu-lbl">朱筆</span><span>Not “${escHtml(ans)}”. Hint: “${escHtml(item.meaning)}” (${normalizeKanaInput(item.wordReading).length} kana, begins with 「${escHtml(item.wordReading[0])}」). Try again!</span>`;
        }
      }
    };

    const readForm = overlay.querySelector('[data-at-read-form]');
    const readIn = overlay.querySelector('[data-at-read-in]');
    const readPrev = overlay.querySelector('[data-at-read-prev]');
    if (readIn && readPrev) {
      readIn.addEventListener('input', () => {
        const conv = normalizeKanaInput(readIn.value);
        readPrev.textContent = conv ? `→ ${conv}` : '';
      });
    }
    readForm?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      checkReadingAnswer(readIn?.value || '', 'typed');
    });
    overlay.querySelectorAll('[data-at-choice]').forEach((b) => b.addEventListener('click', () => {
      const val = b.dataset.atChoice;
      const item = readingItems[readingIdx];
      if (val !== item?.wordReading) b.classList.add('is-wrong');
      checkReadingAnswer(val, 'choice');
    }));
    overlay.querySelector('[data-at="read-reveal"]')?.addEventListener('click', () => {
      const item = readingItems[readingIdx];
      if (!item) return;
      readingDone = true;
      data.recordLocalPractice({
        target: it.char,
        scope: strictNow(it) ? 'atelier-10kyu-strict' : 'atelier-10kyu',
        itemVersion: ITEM_VERSION,
        family: 'reading',
        mode: 'choice-assisted',
        firstAttempt: readingFirstAttempt || '(revealed)',
        finalAttempt: item.wordReading,
        retries: readingRetries + 1,
        helpUsed: true,
        outcome: 'revealed',
      });
      onPracticeMutated?.();
      render();
      const fbAfter = overlay.querySelector('[data-at-read-fb]');
      if (fbAfter) {
        fbAfter.className = 'kp-at-shuhitsu';
        fbAfter.innerHTML = `<span class="kp-at-shu-lbl">朱筆</span><span><b>${escHtml(item.word)}（${escHtml(item.wordReading)}）</b> — ${escHtml(item.shuhitsu)}</span>`;
      }
    });
    overlay.querySelector('[data-at="read-next"]')?.addEventListener('click', () => {
      if (readingIdx + 1 < readingItems.length) {
        readingIdx += 1;
        readingDone = false;
        readingFirstAttempt = null;
        readingRetries = 0;
        render();
      } else {
        activeStep = 'strokes';
        render();
      }
    });

    // === Family B Events ===
    const paths = getStrokePaths(it.char) || [];
    const expectedOrd = strokeTargetIdx + 1;
    const expectedTotal = paths.length;

    overlay.querySelectorAll('[data-at-ord]').forEach((b) => b.addEventListener('click', () => {
      const pick = Number(b.dataset.atOrd);
      if (strokeOrdFirst === null) strokeOrdFirst = pick;
      const fb = overlay.querySelector('[data-at-stroke-fb]');
      if (pick === expectedOrd) {
        audio?.playKoto?.(5, 0.08);
        strokePhase = 'count';
        render();
      } else {
        strokeOrdRetries += 1;
        b.classList.add('is-wrong');
        audio?.playWoodblock?.(260, 0.05);
        if (fb) {
          fb.className = 'kp-at-shuhitsu is-warn';
          fb.innerHTML = `<span class="kp-at-shu-lbl">朱筆</span><span>Not stroke #${pick} — trace top-to-bottom, left-to-right from the start of 「${it.char}」.</span>`;
        }
      }
    }));

    overlay.querySelector('[data-at="stroke-reveal"]')?.addEventListener('click', () => {
      strokeHelpUsed = true;
      strokePhase = 'count';
      render();
    });

    overlay.querySelectorAll('[data-at-cnt]').forEach((b) => b.addEventListener('click', () => {
      const pick = Number(b.dataset.atCnt);
      if (strokeCntFirst === null) strokeCntFirst = pick;
      const fb = overlay.querySelector('[data-at-stroke-fb]');
      if (pick === expectedTotal) {
        audio?.playKoto?.(6, 0.08);
        strokePassed = true;
        strokePhase = 'done';
        const totalRetries = strokeOrdRetries + strokeCntRetries;
        const unaided = !strokeHelpUsed && totalRetries === 0;
        data.recordLocalPractice({
          target: it.char,
          scope: 'atelier-10kyu',
          itemVersion: ITEM_VERSION,
          family: 'strokes',
          mode: unaided ? 'ordinal-unaided' : 'ordinal-assisted',
          firstAttempt: `ord:${strokeOrdFirst ?? expectedOrd},cnt:${strokeCntFirst}`,
          finalAttempt: `ord:${expectedOrd},cnt:${expectedTotal}`,
          retries: totalRetries,
          helpUsed: !unaided,
          outcome: 'correct',
        });
        onPracticeMutated?.();
        render();
      } else {
        strokeCntRetries += 1;
        b.classList.add('is-wrong');
        audio?.playWoodblock?.(260, 0.05);
        if (fb) {
          fb.className = 'kp-at-shuhitsu is-warn';
          fb.innerHTML = `<span class="kp-at-shu-lbl">朱筆</span><span>Not ${pick} strokes — count each unbroken brush stroke carefully.</span>`;
        }
      }
    }));

    overlay.querySelector('[data-at="stroke-replay"]')?.addEventListener('click', () => {
      mountStrokeQuestionSvg(it, { animateTo: expectedOrd, showNums: true });
    });

    overlay.querySelector('[data-at="stroke-another"]')?.addEventListener('click', () => {
      if (paths.length > 1) strokeTargetIdx = (strokeTargetIdx + 2) % paths.length;
      strokePhase = 'ordinal';
      strokeOrdFirst = null;
      strokeOrdRetries = 0;
      strokeCntFirst = null;
      strokeCntRetries = 0;
      render();
    });

    // === Family C Events ===
    overlay.querySelectorAll('[data-at-ladder]').forEach((b) => b.addEventListener('click', () => {
      writeLadder = b.dataset.atLadder;
      if (writeLadder !== 'unaided') writeUsedAssist = true;
      render();
    }));

    overlay.querySelector('[data-at="pad-undo"]')?.addEventListener('click', () => {
      if (!writeStrokes.length || writeChecked) return;
      writeStrokes.pop();
      redrawBrushCanvas();
      const cntEl = overlay.querySelector('[data-at-drawn-cnt]');
      if (cntEl) cntEl.innerHTML = `Drawn: <b>${writeStrokes.length}</b>`;
      overlay.querySelector('[data-at="pad-undo"]').disabled = !writeStrokes.length;
      overlay.querySelector('[data-at="pad-clear"]').disabled = !writeStrokes.length;
    });

    overlay.querySelector('[data-at="pad-clear"]')?.addEventListener('click', () => {
      clearTimers();
      writeStrokes = [];
      writeChecked = false;
      writeShowNums = false;
      render();
    });

    overlay.querySelector('[data-at="pad-check"]')?.addEventListener('click', () => {
      if (!writeStrokes.length) {
        const cntEl = overlay.querySelector('[data-at-drawn-cnt]');
        if (cntEl) cntEl.innerHTML = `<span style="color:var(--kp-shu)">Draw on the pad first (or click “Forgot — show me”)</span>`;
        return;
      }
      if (writeFirstStrokes === null) writeFirstStrokes = writeStrokes.length;
      writeChecked = true;
      writeShowNums = false;
      render();
    });

    overlay.querySelector('[data-at="pad-forgot"]')?.addEventListener('click', () => {
      writeUsedAssist = true;
      writeChecked = true;
      writeShowNums = true;
      if (writeFirstStrokes === null) writeFirstStrokes = writeStrokes.length;
      render();
    });

    overlay.querySelector('[data-at="pad-replay"]')?.addEventListener('click', () => {
      playVermilionOverlay(it, { showNumbers: writeShowNums });
    });

    overlay.querySelectorAll('[data-at-self]').forEach((b) => b.addEventListener('click', () => {
      const verdict = b.dataset.atSelf;
      const expected = (getStrokePaths(it.char) || []).length || it.strokes;
      if (verdict === 'nailed') {
        const unaided = !writeUsedAssist && writeLadder === 'unaided' && writeRetries === 0;
        writeOutcome = 'self-match';
        audio?.playKoto?.(7, 0.08);
        data.recordLocalPractice({
          target: it.char,
          scope: 'atelier-10kyu',
          itemVersion: ITEM_VERSION,
          family: 'writing',
          mode: unaided ? 'recalled-unaided' : 'writing-assisted',
          firstAttempt: `strokes:${writeFirstStrokes ?? writeStrokes.length}/${expected},ladder:${writeLadder}`,
          finalAttempt: `strokes:${writeStrokes.length}/${expected},self:nailed`,
          retries: writeRetries,
          helpUsed: !unaided,
          outcome: 'self-match',
        });
        onPracticeMutated?.();
        activeStep = 'summary';
        render();
      } else if (verdict === 'close') {
        data.recordLocalPractice({
          target: it.char,
          scope: 'atelier-10kyu',
          itemVersion: ITEM_VERSION,
          family: 'writing',
          mode: 'writing-assisted',
          firstAttempt: `strokes:${writeFirstStrokes ?? writeStrokes.length}/${expected},ladder:${writeLadder}`,
          finalAttempt: 'self:close-retry',
          retries: writeRetries,
          helpUsed: writeUsedAssist || writeLadder !== 'unaided',
          outcome: 'retry',
        });
        writeRetries += 1;
        writeStrokes = [];
        writeChecked = false;
        writeShowNums = false;
        onPracticeMutated?.();
        render();
      } else {
        writeUsedAssist = true;
        writeShowNums = true;
        data.recordLocalPractice({
          target: it.char,
          scope: 'atelier-10kyu',
          itemVersion: ITEM_VERSION,
          family: 'writing',
          mode: 'writing-assisted',
          firstAttempt: `strokes:${writeFirstStrokes ?? writeStrokes.length}/${expected},ladder:${writeLadder}`,
          finalAttempt: 'self:forgot',
          retries: writeRetries,
          helpUsed: true,
          outcome: 'forgot',
        });
        onPracticeMutated?.();
        playVermilionOverlay(it, { showNumbers: true });
      }
    }));

    overlay.querySelector('[data-at="open-quiet-brush"]')?.addEventListener('click', () => {
      openBrushStudio?.(it.char);
    });

    // === Summary Explicit Start Review ===
    overlay.querySelector('[data-at="enroll"]')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      const fb = overlay.querySelector('[data-at-enroll-fb]');
      btn.disabled = true;
      btn.textContent = 'Enrolling…';
      const res = await enrollKanjiExplicitly?.(it.char);
      if (res?.ok) {
        audio?.playKoto?.(5, 0.08);
        render();
      } else {
        btn.disabled = false;
        btn.textContent = `+ Start Review for ${it.char}`;
        if (fb) {
          fb.className = 'kp-at-shuhitsu is-warn';
          fb.innerHTML = `<span class="kp-at-shu-lbl">朱筆</span><span>Could not enroll 「${it.char}」 — study record unavailable or held.</span>`;
        }
      }
    });
  }

  async function open(ch = '音', opts = {}) {
    const target = data.byChar.has(ch) ? ch : (levelList(0)[0]?.char || '音');
    if (typeof opts.strict10Only === 'boolean') strict10Only = opts.strict10Only;
    openState = true;
    await loadStrokeAtlas();
    resetKanjiSession(target);
    if (opts.step) activeStep = opts.step;
    overlay.hidden = false;
    overlay.classList.remove('is-hidden');
    render();
  }

  function close({ silent = false } = {}) {
    clearTimers();
    openState = false;
    overlay.hidden = true;
    overlay.classList.add('is-hidden');
    overlay.innerHTML = '';
    if (!silent) onPracticeMutated?.();
  }

  return {
    open,
    close,
    isOpen: () => openState,
    getState: () => ({
      open: openState,
      char: activeChar,
      step: activeStep,
      strict10Only,
      readingIdx,
      writeLadder,
      writeChecked,
      writeStrokeCount: writeStrokes.length,
    }),
  };
}
