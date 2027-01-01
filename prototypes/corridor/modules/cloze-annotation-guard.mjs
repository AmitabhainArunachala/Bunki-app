/**
 * Unified cloze & phonetic-annotation safety guard (zero-import leaf module).
 *
 * Enforces the hidden-answer protection contract across Review, Learn, and reading probes:
 *   1. Never alters original token surfaces or stored learner answers; all normalization
 *      runs strictly on a comparison copy.
 *   2. Proves owner spans for phonetic parentheticals and suppresses the full owned note
 *      whenever any participating owner token is hidden.
 *   3. Preserves original M19 behavior when the masked target sits strictly inside an
 *      unmasked owner's phonetic note (e.g. 学校（＿＿＿）).
 *   4. Fails closed (WITHHOLD -> safe: false, cells: null) whenever a masked token crosses
 *      a closing annotation delimiter, targets a bare delimiter, leaves zero gaps, or
 *      leaves any suspected or residual exposure of an asked reading (including invisible
 *      format characters, iteration marks, half-width corner brackets, mixed brackets,
 *      lenticular/equals notes, and unproved/unread hidden kanji).
 */

const VOICED_KANA = {
  う: 'ゔ',
  か: 'が', き: 'ぎ', く: 'ぐ', け: 'げ', こ: 'ご',
  さ: 'ざ', し: 'じ', す: 'ず', せ: 'ぜ', そ: 'ぞ',
  た: 'だ', ち: 'ぢ', つ: 'づ', て: 'で', と: 'ど',
  は: 'ば', ひ: 'び', ふ: 'ぶ', へ: 'べ', ほ: 'ぼ',
};

const SMALL_KANA = {
  ぁ: 'あ', ぃ: 'い', ぅ: 'う', ぇ: 'え', ぉ: 'お',
  ゃ: 'や', ゅ: 'ゆ', ょ: 'よ', ゎ: 'わ', ゕ: 'か', ゖ: 'け',
};

const KANA_ONLY = /^[ぁ-ゖー]+$/u;
const HAS_KANA = /[ぁ-ゖ]/u;
const HAN = /[\p{Script=Han}々〆ヶ]/u;
const STOP = /[、。，．,.!?！？「」『』｢｣（）()：:；;\n]/u;
const ENDS_IN_TSU = /[くつちきふ]$/u;

const BRACKET_PAIRS = {
  '（': '）', '(': ')', '【': '】', '〔': '〕', '［': '］', '[': ']',
  '〖': '〗', '〘': '〙', '〚': '〛', '〝': '〟',
  '《': '》', '〈': '〉', '｛': '｝', '{': '}', '＜': '＞', '<': '>',
};
const BRACKET_CLOSERS = new Set(Object.values(BRACKET_PAIRS));
const MIXED_ROUND = { '(': '）', '（': ')' };
const SEPARATOR = /[、,，;；:：／/＝=。．.!?！？\n（）()【】〔〕［］〖〗〘〙〚〛〝〟《》〈〉「」『』｢｣“”‘’｛｝{}＜＞<>＿\[\]]/u;
const READING_MARKER = /(?:(?:音|訓|おん|くん|正しい|ただしい)?(?:読み方|よみかた)|(?:音|訓|おん|くん)(?:読み|よみ)|(?:ふり|振り|フリ)(?:がな|仮名|ガナ)|(?:ルビ|るび)|(?:発音|はつおん)|(?:カナ|かな|仮名)表記|reading|pronunciation|(?:読み|よみ)(?=[はがのを:=→⇒|・\s「『"“'‘(\[【〔〖《〈]))/giu;
const TRAILING_READING = /([ぁ-ゖァ-ヶー・\s「『"“'‘]+?)(?:と読む|とよむ|という読み方?|というよみ(?:かた)?)/gu;
const POST_BLANK_GLOSS = /_+\s*[:=→⇒]\s*([^。．.!?\n]+)/gu;
const GLOSS_DELIM_LEAD = /^[:=→⇒|・\-\s「『"“'‘(\[]+/u;
const GLOSS_PARTICLE_LEAD = /^[はがのを]/u;
const GLOSS_TRAIL_COPULA = /(?:など)?(?:です|だ|である|と読む|とよむ|という読み方?|というよみ(?:かた)?|という|になります|となる)$/u;
const GLOSS_TRAIL_PUNCT = /[」』"”'’)\]】〕〗〙〛》〉\s]+$/u;
const GLOSS_SPLIT = /[、,;:\/=|・\-\s「」『』"“”'‘’()\[\]{}【】〔〕〖〗〘〙〚〛《》〈〉]+/u;

function toHiragana(text) {
  return text
    .replace(/[ァ-ヶ]/gu, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(/ヽ/gu, 'ゝ')
    .replace(/ヾ/gu, 'ゞ');
}

function expandIterationMarks(text) {
  if (!/[ゝゞ]/u.test(text)) return text;
  let out = '';
  let prev = '';
  for (const ch of text) {
    if (ch === 'ゝ' || ch === 'ゞ') {
      if (prev) {
        const base = prev.normalize('NFD').replace(/[\u3099\u309a]/gu, '');
        const emitted = ch === 'ゞ' ? (VOICED_KANA[base] || prev) : base;
        out += emitted;
        prev = emitted;
      }
      continue;
    }
    out += ch;
    prev = HAS_KANA.test(ch) ? ch : '';
  }
  return out;
}

const INVISIBLE_OR_COMBINING = /[\p{Cf}\p{Mn}\u00AD\u034F\u115F\u1160\u17B4\u17B5\u3164\uFFA0]/gu;
const STRICT_REJECT = /[\p{Cf}\p{Mn}\u00AD\u034F\u115F\u1160\u17B4\u17B5\u3164\uFFA0｜|ゝゞヽヾ]/u;

/** Strict kana normalization used only to prove clean ownership of a phonetic parenthetical. */
function strictKana(value) {
  const nfc = String(value || '').normalize('NFC');
  if (STRICT_REJECT.test(nfc)) return '';
  return toHiragana(nfc.normalize('NFKC').replace(/[・\s]/gu, ''));
}

/** Comparison-copy-only defensive kana normalization (never written back to rendered/stored text). */
export function compareKana(value) {
  const cleaned = String(value || '')
    .normalize('NFKC')
    .replace(INVISIBLE_OR_COMBINING, '')
    .replace(/[・\s]/gu, '');
  return expandIterationMarks(toHiragana(cleaned));
}

function plainKana(value) {
  return value
    .normalize('NFD')
    .replace(/[\u3099\u309a]/gu, '')
    .replace(/[ぁぃぅぇぉゃゅょゎゕゖ]/gu, (ch) => SMALL_KANA[ch]);
}

function shortenLongVowels(value) {
  return plainKana(value)
    .replace(/ー/gu, '')
    .replace(/([おこそとのほもよろうくすつぬふむゆる])う/gu, '$1')
    .replace(/([おこそとのほもよろ])お/gu, '$1')
    .replace(/([えけせてねへめれ])い/gu, '$1');
}

function readingStandsIn(sound, part) {
  const a = plainKana(sound);
  const b = plainKana(part);
  if (!a || !b) return false;
  if (b.includes(a)) return true;
  if (a.length > 1 && ENDS_IN_TSU.test(a) && b.includes(`${a.slice(0, -1)}っ`)) return true;
  if ((part.includes('ー') || sound.includes('ー')) && shortenLongVowels(sound).length > 1) {
    if (shortenLongVowels(part).includes(shortenLongVowels(sound))) return true;
  }
  return false;
}

function roundBrackets(text) {
  const pairs = [];
  const stack = [];
  for (let p = 0; p < text.length; p++) {
    const ch = text[p];
    if (ch === '（' || ch === '(') {
      stack.push(p);
    } else if ((ch === '）' || ch === ')') && stack.length) {
      const open = stack.pop();
      if (!stack.length) pairs.push([open, p + 1]);
    }
  }
  if (stack.length) {
    for (const m of text.slice(stack[0] + 1).matchAll(/[（(][^（）()]*[）)]/gu)) {
      pairs.push([stack[0] + 1 + m.index, stack[0] + 1 + m.index + m[0].length]);
    }
  }
  return pairs;
}

function noteStretches(text) {
  const out = [];
  const stack = [];
  for (let p = 0; p < text.length; p++) {
    const ch = text[p];
    if (BRACKET_PAIRS[ch]) {
      stack.push(p);
    } else if (BRACKET_CLOSERS.has(ch)) {
      const k = stack.findLastIndex((o) => BRACKET_PAIRS[text[o]] === ch || MIXED_ROUND[text[o]] === ch);
      if (k < 0) out.push([0, p + 1, false]);
      else {
        out.push([stack[k], p + 1, false]);
        stack.length = k;
      }
    }
  }
  for (const o of stack) out.push([o, text.length, false]);
  for (const m of text.matchAll(/「[^「」]{1,16}」|『[^『』]{1,16}』|｢[^｢｣]{1,16}｣|“[^“”]{1,16}”|‘[^‘’]{1,16}’/gu)) {
    out.push([m.index, m.index + m[0].length, false]);
  }
  out.push([0, text.length, true]);
  return out;
}

function validRoundNote(text, open, end) {
  if (end - open < 3) return false;
  const stack = [];
  for (let i = open; i < end; i++) {
    const c = text[i];
    if (c === '(' || c === '（') stack.push(c === '(' ? ')' : '）');
    else if (c === ')' || c === '）') {
      if (stack.pop() !== c) return false;
    }
    if (!stack.length && i < end - 1) return false;
  }
  return stack.length === 0;
}

function denseArray(value) {
  if (!Array.isArray(value)) return false;
  for (let i = 0; i < value.length; i++) {
    if (!Object.hasOwn(value, i)) return false;
  }
  return true;
}

function expandPartCandidates(rawParts, whole) {
  const out = [];
  const kanaRun = [];
  const flushRun = () => {
    if (kanaRun.length >= 2) out.push(kanaRun.join(''));
    kanaRun.length = 0;
  };
  for (const raw of rawParts) {
    const k = compareKana(raw);
    const cleaned = k.replace(/[\p{Script=Latin}\p{N}\p{S}\p{P}]/gu, (ch) => (ch === 'ー' ? ch : ''));
    const item = whole ? cleaned : k;
    if (item) out.push(item);
    if (!whole && cleaned && cleaned !== item) out.push(cleaned);
    if (!whole && /[｜|]/u.test(raw)) {
      const barStripped = compareKana(raw.replace(/[｜|]/gu, ''));
      if (barStripped && barStripped !== item && barStripped !== cleaned) out.push(barStripped);
    }
    if (!whole) {
      if (cleaned && KANA_ONLY.test(cleaned)) kanaRun.push(cleaned);
      else if (item) flushRun();
    }
  }
  if (!whole) flushRun();
  return out;
}

function glossCandidates(rawClause) {
  const variants = new Set();
  const trimDecor = (s) => s.replace(GLOSS_DELIM_LEAD, '').replace(GLOSS_TRAIL_PUNCT, '');
  const pushWithStrips = (s) => {
    const base = trimDecor(s);
    if (!base) return;
    variants.add(base);
    const noTrail = trimDecor(base.replace(GLOSS_TRAIL_COPULA, ''));
    if (noTrail) variants.add(noTrail);
    if (GLOSS_PARTICLE_LEAD.test(base)) {
      const noLead = trimDecor(base.slice(1));
      if (noLead) {
        variants.add(noLead);
        const noBoth = trimDecor(noLead.replace(GLOSS_TRAIL_COPULA, ''));
        if (noBoth) variants.add(noBoth);
      }
    }
  };
  pushWithStrips(rawClause);
  const out = new Set();
  for (const variant of variants) {
    const rawPieces = variant.split(GLOSS_SPLIT).filter(Boolean);
    const expandedPieces = [];
    for (const piece of rawPieces) {
      expandedPieces.push(piece);
      const stripped = piece.replace(GLOSS_TRAIL_COPULA, '');
      if (stripped && stripped !== piece) expandedPieces.push(stripped);
    }
    for (const c of expandPartCandidates(expandedPieces, false)) out.add(c);
    // Also join contiguous kana runs across stripped tail pieces (e.g. "しん、ぶんです" -> ["しん","ぶん"]).
    const tailStrippedPieces = rawPieces.map((p) => p.replace(GLOSS_TRAIL_COPULA, '')).filter(Boolean);
    for (const c of expandPartCandidates(tailStrippedPieces, false)) out.add(c);
    // Catch quoted kana split by conjunction と/や inside an explicit reading gloss (e.g. "「しん」と「ぶん」").
    const conj = [];
    for (const p of tailStrippedPieces) {
      const k = compareKana(p);
      if (k === 'と' || k === 'や') continue;
      if (KANA_ONLY.test(k)) conj.push(k);
      else {
        if (conj.length >= 2) out.add(conj.join(''));
        conj.length = 0;
      }
    }
    if (conj.length >= 2) out.add(conj.join(''));
  }
  return [...out];
}

function glossMatches(candidates, sounds, unread) {
  if (unread && candidates.some((p) => KANA_ONLY.test(p))) return true;
  return sounds.some((x) => candidates.some((p) =>
    p === x || (x.length > 1 && readingStandsIn(x, p))));
}

function explicitReadingResiduals(seen, sounds, unread) {
  const clean = seen.normalize('NFKC').replace(INVISIBLE_OR_COMBINING, '');
  const hits = [];
  const checkClause = (start, rawClause) => {
    const cands = glossCandidates(rawClause);
    if (glossMatches(cands, sounds, unread)) hits.push([start, start + rawClause.length]);
  };
  for (const m of clean.matchAll(READING_MARKER)) {
    const tailStart = m.index + m[0].length;
    const prefix = clean.slice(0, m.index);
    const inCorner = prefix.lastIndexOf('「') > prefix.lastIndexOf('」');
    const inDoubleCorner = prefix.lastIndexOf('『') > prefix.lastIndexOf('』');
    const inCurly = prefix.lastIndexOf('“') > prefix.lastIndexOf('”');
    const rest = clean.slice(tailStart, tailStart + 48);
    let end = rest.search(/[。．.!?\n】〕〗〙〛》〉)\]}]/u);
    if (end < 0) end = rest.length;
    if (inCorner) {
      const q = rest.indexOf('」');
      if (q >= 0 && q < end && (rest.indexOf('「') < 0 || rest.indexOf('「') > q)) end = q;
    }
    if (inDoubleCorner) {
      const q = rest.indexOf('』');
      if (q >= 0 && q < end && (rest.indexOf('『') < 0 || rest.indexOf('『') > q)) end = q;
    }
    if (inCurly) {
      const q = rest.indexOf('”');
      if (q >= 0 && q < end && (rest.indexOf('“') < 0 || rest.indexOf('“') > q)) end = q;
    }
    checkClause(m.index, rest.slice(0, end));
  }
  for (const m of clean.matchAll(TRAILING_READING)) {
    checkClause(m.index, m[1]);
  }
  for (const m of clean.matchAll(POST_BLANK_GLOSS)) {
    checkClause(m.index, m[1]);
  }
  return hits;
}

/**
 * Determine which parenthetical annotations are proven owned by preceding tokens,
 * and whether any suspected or residual exposure of an asked reading remains.
 */
export function findNoteOwners(tokens, hidden = new Set(), answers = []) {
  const at = [];
  let offset = 0;
  for (const token of tokens) {
    const s = String(token?.s ?? '');
    at.push(offset);
    offset += s.length;
  }
  const text = tokens.map((token) => String(token?.s ?? '')).join('');
  const proven = [];
  const suspected = [];

  for (const [open, end] of roundBrackets(text)) {
    const rawParts = text.slice(open + 1, end - 1).split(/[、,，;；:：／/＝=（）()]/u);
    const strictParts = rawParts.map(strictKana).filter(Boolean);
    const parts = expandPartCandidates(rawParts, false);
    const last = at.findLastIndex((p) => p < open);
    const starts = new Set();
    const aligned = new Set();
    const equal = validRoundNote(text, open, end);
    if (last >= 0 && at[last] + String(tokens[last]?.s ?? '').length === open) {
      for (const part of strictParts.filter((p) => KANA_ONLY.test(p))) {
        let sound = '';
        for (let i = last; i >= 0; i--) {
          const own = strictKana(tokens[i]?.r || tokens[i]?.s);
          if (!own) break;
          sound = own + sound;
          if (!part.endsWith(sound)) break;
          aligned.add(i);
          if (sound === part && equal) {
            if (HAN.test(text.slice(at[i], open))) starts.add(at[i]);
            break;
          }
        }
      }
    }
    for (const start of [...starts].sort((a, b) => a - b)) proven.push([start, open, end]);
    const owned = Math.min(open, ...starts);
    if ([...hidden].some((i) => at[i] >= owned && at[i] < open)) continue;
    let from = open;
    while (from > 0 && !STOP.test(text[from - 1])) from--;
    const risky = [...hidden].filter((i) => {
      if (!(at[i] >= from && at[i] < owned && HAN.test(String(tokens[i]?.s ?? '')))) return false;
      if (aligned.has(i)) return true;
      const sounds = [tokens[i]?.r, ...answers].map(compareKana).filter((x) => HAS_KANA.test(x));
      if (!sounds.length) return parts.some((p) => KANA_ONLY.test(p));
      return sounds.some((x) =>
        (x.length > 1 || !/[ぁ-ヶ]/u.test(text.slice(at[i], open))) &&
        parts.some((p) => readingStandsIn(x, p)));
    });
    if (risky.length) suspected.push([Math.min(...risky.map((i) => at[i])), open, end]);
  }

  const gone = proven.filter(([start, open]) => [...hidden].some((i) => at[i] >= start && at[i] < open));
  const residual = [];
  if (hidden.size) {
    const blank = new Set();
    tokens.forEach((token, i) => {
      if (hidden.has(i)) {
        const len = String(token?.s ?? '').length;
        for (let k = 0; k < len; k++) blank.add(at[i] + k);
      }
    });
    for (const [, open, end] of gone) {
      for (let k = open; k < end; k++) blank.add(k);
    }
    const sounds = [...new Set([
      ...[...hidden].filter((i) => HAN.test(String(tokens[i]?.s ?? ''))).map((i) => tokens[i]?.r),
      ...answers,
    ].map(compareKana).filter((x) => HAS_KANA.test(x)))];
    const unread = [...hidden].some((i) =>
      HAN.test(String(tokens[i]?.s ?? '')) &&
      ![tokens[i]?.r, ...answers].map(compareKana).some((x) => HAS_KANA.test(x)));
    for (const [from, to, whole] of noteStretches(text)) {
      let seen = '';
      for (let k = from; k < to; k++) seen += blank.has(k) ? '＿' : text[k];
      const parts = expandPartCandidates(seen.split(SEPARATOR), whole);
      if (
        (unread && !whole && parts.some((p) => KANA_ONLY.test(p))) ||
        sounds.some((x) => parts.some((p) =>
          p === x ||
          (!whole && readingStandsIn(x, p)) ||
          (x.length > 1 && KANA_ONLY.test(p) && readingStandsIn(x, p))))
      ) {
        residual.push([from, to]);
      }
      if (whole) {
        for (const hit of explicitReadingResiduals(seen, sounds, unread)) residual.push(hit);
      }
    }
  }
  return { proven, suspected, residual };
}

/**
 * Plan one cell per token (visible strings, null for a gap, [] if suppressed).
 * Strict WITHHOLD contract: returns null for malformed input, any masked token crossing
 * a closing delimiter (from < n.end && to > n.end), any bare-delimiter mask, or any
 * masked input that emits zero gaps.
 */
export function planCloze(surfaces, masked, notes, opts = {}) {
  const blankTarget = opts.blankTarget !== false;
  if (!denseArray(surfaces) || !denseArray(masked) || surfaces.length !== masked.length || !denseArray(notes)) {
    return null;
  }
  const starts = new Set();
  let total = 0;
  for (let i = 0; i < surfaces.length; i++) {
    const s = surfaces[i];
    if (typeof s !== 'string' || !s.length || !s.isWellFormed() || typeof masked[i] !== 'boolean') {
      return null;
    }
    starts.add(total);
    total += s.length;
  }
  const text = surfaces.join('');

  const ranges = [];
  let previousEnd = 0;
  for (let i = 0; i < notes.length; i++) {
    const note = notes[i];
    if (!denseArray(note) || note.length !== 3) return null;
    const [start, open, end] = note;
    if (
      !Number.isSafeInteger(start) || !Number.isSafeInteger(open) || !Number.isSafeInteger(end) ||
      !starts.has(start) || start >= open || open >= end || end > total
    ) {
      return null;
    }
    const last = ranges.at(-1);
    if (last && open === last.open && end === last.end) {
      if (start < previousEnd) return null;
      last.start = Math.min(last.start, start);
    } else {
      previousEnd = last?.end ?? 0;
      if (start < previousEnd || !validRoundNote(text, open, end)) return null;
      ranges.push({ start, open, end });
    }
  }

  const cells = [];
  let from = 0;
  let next = 0;
  let suppress = false;
  let hasAnyMasked = false;
  let hasAnyGap = false;

  for (let i = 0; i < surfaces.length; i++) {
    const s = surfaces[i];
    const to = from + s.length;
    const n = ranges[next];
    if (masked[i]) hasAnyMasked = true;

    // Unanimous 3-lead contract: a boolean mask crossing a closing delimiter cannot prove the suffix safe.
    if (n && masked[i] && from < n.end && to > n.end) return null;
    if (n && masked[i] && from < n.open && to > n.start) suppress = true;

    if (!n || to <= n.open) {
      if (masked[i]) hasAnyGap = true;
      cells.push([masked[i] && blankTarget ? null : s]);
    } else if (suppress) {
      const cell = [];
      if (from < n.open) {
        if (masked[i]) {
          hasAnyGap = true;
          cell.push(blankTarget ? null : s.slice(0, n.open - from));
        } else {
          cell.push(s.slice(0, n.open - from));
        }
      }
      if (to > n.end) cell.push(s.slice(n.end - from));
      cells.push(cell);
    } else if (masked[i]) {
      // Masking a bare delimiter without targeting inner reading content cannot form a valid gap.
      if (!(from < n.end - 1 && to > n.open + 1)) return null;
      const cell = [];
      if (from === n.open) cell.push(s[0]);
      hasAnyGap = true;
      cell.push(blankTarget ? null : s.slice(from === n.open ? 1 : 0, to === n.end ? -1 : undefined));
      if (to === n.end) cell.push(s[s.length - 1]);
      cells.push(cell);
    } else {
      cells.push([s]);
    }

    if (n && to >= n.end) {
      next++;
      suppress = false;
    }
    from = to;
  }

  if (hasAnyMasked && !hasAnyGap) return null;
  return cells;
}

/**
 * Unified caller-level guard used by Review, Learn, and reading probes.
 * When `blankTarget` is false (e.g. reading probes where the kanji stays visible and
 * only its reading must stay hidden), proven owned annotations are still suppressed and
 * any suspected/residual reading leak still withholds the context sentence.
 */
export function planSafeClozePrompt(tokens, maskedOrPredicate, answers = [], opts = {}) {
  if (!denseArray(tokens) || !tokens.length) {
    return { safe: false, withhold: true, cells: null, proven: [], suspected: [], residual: [], suppressedAnnotationIndices: new Set(), annotationIndices: new Set() };
  }
  const surfaces = [];
  const masked = [];
  const hidden = new Set();
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const s = token?.s;
    if (typeof s !== 'string' || !s.length || !s.isWellFormed()) {
      return { safe: false, withhold: true, cells: null, proven: [], suspected: [], residual: [], suppressedAnnotationIndices: new Set(), annotationIndices: new Set() };
    }
    surfaces.push(s);
    const isHidden = typeof maskedOrPredicate === 'function' ? Boolean(maskedOrPredicate(token, i)) : Boolean(maskedOrPredicate?.[i]);
    masked.push(isHidden);
    if (isHidden) hidden.add(i);
  }
  const blankTarget = opts.blankTarget !== false;
  if (!hidden.size) {
    return { safe: false, withhold: true, cells: null, proven: [], suspected: [], residual: [], suppressedAnnotationIndices: new Set(), annotationIndices: new Set() };
  }
  const cleanAnswers = Array.isArray(answers) ? answers.filter((x) => typeof x === 'string' && x.trim()) : [];
  const { proven, suspected, residual } = findNoteOwners(tokens, hidden, cleanAnswers);

  const annotationIndices = new Set();
  const suppressedAnnotationIndices = new Set();
  let offset = 0;
  for (let i = 0; i < tokens.length; i++) {
    const to = offset + surfaces[i].length;
    for (const [, open, end] of proven) {
      if (offset < end && to > open) annotationIndices.add(i);
    }
    offset = to;
  }

  if (suspected.length || residual.length) {
    return { safe: false, withhold: true, cells: null, proven, suspected, residual, suppressedAnnotationIndices, annotationIndices };
  }

  const cells = planCloze(surfaces, masked, proven, { blankTarget });
  if (!cells) {
    return { safe: false, withhold: true, cells: null, proven, suspected, residual, suppressedAnnotationIndices, annotationIndices };
  }

  // Selecting a question needs a clue. Drawing an already selected mask still preserves punctuation.
  if (blankTarget && opts.requireClue !== false && !cells.some((cell) => cell.some((text) => text && /[\p{L}\p{N}]/u.test(text)))) {
    return { safe: false, withhold: true, printWord: true, cells: null, proven, suspected, residual, suppressedAnnotationIndices, annotationIndices };
  }

  // When blankTarget is false (reading probe), each target token's planned surface stays visible.
  // Withhold if any rendered target surface lacks kanji (printed in kana) or directly exposes an asked reading.
  if (!blankTarget) {
    const sounds = [...new Set([
      ...[...hidden].map((i) => tokens[i]?.r),
      ...cleanAnswers,
    ].map(compareKana).filter((x) => HAS_KANA.test(x)))];
    for (const i of hidden) {
      const rendered = cells[i].filter((part) => typeof part === 'string').join('');
      const norm = compareKana(rendered);
      if (!rendered || !HAN.test(rendered) || sounds.some((x) => norm === x || readingStandsIn(x, norm))) {
        return { safe: false, withhold: true, cells: null, proven, suspected, residual: [[i, i + 1]], suppressedAnnotationIndices, annotationIndices };
      }
    }
  }

  cells.forEach((cell, i) => {
    if (cell.length === 0) suppressedAnnotationIndices.add(i);
  });
  return { safe: true, withhold: false, cells, proven, suspected, residual, suppressedAnnotationIndices, annotationIndices };
}

/**
 * Build Learn stage card parts (`[{ text, at }]`) using the exact same cloze safety plan.
 * Returns null if the sentence prompt must be withheld (caller falls back to bare word).
 */
export function buildSafeLearnParts(tokens, maskedOrPredicate, answers = []) {
  const plan = planSafeClozePrompt(tokens, maskedOrPredicate, answers);
  if (plan.withhold || !plan.cells) return null;
  const parts = [];
  let text = '';
  let seen = 0;
  let prevWasNull = false;
  for (const cell of plan.cells) {
    for (const piece of cell) {
      if (piece === null) {
        if (!prevWasNull) {
          parts.push({ text, at: seen });
          text = '';
          seen += 1;
          prevWasNull = true;
        }
      } else if (piece.length) {
        text += piece;
        prevWasNull = false;
      }
    }
  }
  if (!seen) return null;
  parts.push({ text, at: -1 });
  return parts;
}
