/**
 * Zero-import Kanji Identity, Positional Radical Disambiguation & Parts Index Leaf (PR-6.5).
 *
 * Strict invariants:
 *   - ZERO static imports, ZERO `export ... from`, ZERO dynamic `import()`.
 *   - ZERO UTF-16 code-unit slicing or code-unit indexing (astral & IVS safe).
 *   - Enforces Kimi's 4 separate orthographic/lexicographic identities:
 *       1. `raw_surface`          (unmodified single-glyph Unicode string, zero NFC/NFKC folding)
 *       2. `glyph_id`             (structured JIS2004/IVS glyph identity)
 *       3. `entry_id`             (canonical graph/lexicon lookup via explicit directed edges only)
 *       4. `DictionaryIndexEntry` (edition-scoped radical, visual stroke, residual, locator records)
 *   - NEVER computes naive `total_strokes - kangxi_radical_strokes` for shortened positional radicals,
 *     NEVER guesses a shortened form without character-specific evidence, and NEVER emits negative residuals.
 */

// ============================================================================
// Private Unicode Helpers (zero-import leaf; zero UTF-16 code-unit assumptions)
// ============================================================================

function kpOwns(obj, key) {
  return obj !== null && obj !== undefined && Object.prototype.hasOwnProperty.call(obj, key);
}

const KP_ANY_VARIATION_SELECTOR_RE = /\p{Variation_Selector}/u;

function kpIsVariationSelector(cp) {
  return (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0100 && cp <= 0xe01ef);
}

function kpIsCompatibilityIdeograph(cp) {
  return (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0x2f800 && cp <= 0x2fa1f);
}

function kpIsSurrogate(cp) {
  return cp >= 0xd800 && cp <= 0xdfff;
}

function kpHexCodePoint(cp) {
  return `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
}

/**
 * Strictly parse a SINGLE glyph surface:
 *   - Exactly ONE non-surrogate, non-variation-selector base Unicode scalar,
 *   - Optionally followed by AT MOST ONE variation selector (U+FE00..U+FE0F or U+E0100..U+E01EF).
 * Rejects empty strings, lone surrogates, lone variation selectors, repeated variation
 * selectors, and multi-character strings.
 */
function kpParseRawGlyph(raw) {
  if (typeof raw !== 'string' || raw.length === 0) {
    throw new TypeError('Kanji surface must be a non-empty single-glyph string');
  }
  const scalars = Array.from(raw);
  if (scalars.length > 2) {
    throw new TypeError(
      `Expected a single glyph (1 base scalar + at most 1 variation selector), got ${scalars.length} scalars: ${JSON.stringify(raw)}`,
    );
  }
  const codePoints = [];
  for (const scalar of scalars) {
    const cp = scalar.codePointAt(0);
    if (kpIsSurrogate(cp)) {
      throw new TypeError(`Lone UTF-16 surrogate rejected: ${kpHexCodePoint(cp)}`);
    }
    codePoints.push(cp);
  }
  if (KP_ANY_VARIATION_SELECTOR_RE.test(scalars[0])) {
    throw new TypeError(
      `Lone variation selector rejected without base glyph: ${kpHexCodePoint(codePoints[0])}`,
    );
  }
  let ivs = null;
  if (scalars.length === 2) {
    if (!kpIsVariationSelector(codePoints[1])) {
      throw new TypeError(
        `Multi-character string rejected (expected single glyph): ${JSON.stringify(raw)}`,
      );
    }
    ivs = scalars[1];
  }
  const baseScalar = scalars[0];
  const baseCodePoint = codePoints[0];
  return {
    raw_surface: raw,
    base_scalar: baseScalar,
    base_code_point: baseCodePoint,
    ivs,
    code_points: codePoints,
    unicode_hex: codePoints.map(kpHexCodePoint),
    is_compatibility_ideograph: kpIsCompatibilityIdeograph(baseCodePoint),
    is_astral: baseCodePoint > 0xffff,
  };
}

// ============================================================================
// Kangxi 214 Canonical Full Stroke Counts & Canonical Glyphs
// ============================================================================

const KP_KANGXI_STROKE_LIST = [
  0,
  // 1..6 (1 stroke)
  1, 1, 1, 1, 1, 1,
  // 7..29 (2 strokes)
  2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2,
  // 30..60 (3 strokes)
  3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3,
  // 61..94 (4 strokes)
  4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4,
  4,
  // 95..117 (5 strokes)
  5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5,
  // 118..146 (6 strokes)
  6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6,
  // 147..166 (7 strokes)
  7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7,
  // 167..175 (8 strokes)
  8, 8, 8, 8, 8, 8, 8, 8, 8,
  // 176..186 (9 strokes)
  9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9,
  // 187..194 (10 strokes)
  10, 10, 10, 10, 10, 10, 10, 10,
  // 195..200 (11 strokes)
  11, 11, 11, 11, 11, 11,
  // 201..204 (12 strokes)
  12, 12, 12, 12,
  // 205..208 (13 strokes)
  13, 13, 13, 13,
  // 209..210 (14 strokes)
  14, 14,
  // 211 (15 strokes)
  15,
  // 212..213 (16 strokes)
  16, 16,
  // 214 (17 strokes)
  17,
];

/* ---------- a radical as a learner meets it: what it means, what it is called, how that name is written ---------- */
const KP_RADICAL_ENGLISH = Object.freeze([
  'one', 'line', 'dot', 'slash', 'second', 'hook', 'two', 'lid',
  'person', 'legs', 'enter', 'eight', 'down box', 'cover', 'ice', 'table',
  'open box', 'knife', 'power', 'wrap', 'spoon', 'right open box', 'hiding enclosure', 'ten',
  'divination', 'seal', 'cliff', 'private', 'again', 'mouth', 'enclosure', 'earth',
  'scholar', 'go', 'go slowly', 'evening', 'big', 'woman', 'child', 'roof',
  'inch', 'small', 'lame', 'corpse', 'sprout', 'mountain', 'river', 'work',
  'oneself', 'cloth', 'dry', 'thread', 'dotted cliff', 'long stride', 'two hands', 'ceremony',
  'bow', 'snout', 'bristle', 'step', 'heart', 'spear', 'door', 'hand',
  'branch', 'strike', 'script', 'dipper', 'axe', 'square', 'not', 'sun',
  'say', 'moon', 'tree', 'lack', 'stop', 'death', 'weapon', 'do not',
  'compare', 'fur', 'clan', 'steam', 'water', 'fire', 'claw', 'father',
  'crossing', 'split wood', 'slice', 'fang', 'cow', 'dog', 'profound', 'jewel',
  'melon', 'tile', 'sweet', 'life', 'use', 'field', 'bolt of cloth', 'sickness',
  'footsteps', 'white', 'skin', 'dish', 'eye', 'spear', 'arrow', 'stone',
  'altar', 'track', 'grain', 'cave', 'stand', 'bamboo', 'rice', 'silk',
  'jar', 'net', 'sheep', 'feather', 'old', 'and', 'plow', 'ear',
  'brush', 'meat', 'minister', 'self', 'arrive', 'mortar', 'tongue', 'oppose',
  'boat', 'stopping', 'color', 'grass', 'tiger', 'insect', 'blood', 'go',
  'clothes', 'west', 'see', 'horn', 'speech', 'valley', 'bean', 'pig',
  'badger', 'shell', 'red', 'run', 'foot', 'body', 'cart', 'bitter',
  'morning', 'walk', 'village', 'wine', 'distinguish', 'village', 'metal', 'long',
  'gate', 'mound', 'slave', 'short-tailed bird', 'rain', 'blue', 'wrong', 'face',
  'leather', 'tanned leather', 'leek', 'sound', 'leaf', 'wind', 'fly', 'eat',
  'head', 'fragrant', 'horse', 'bone', 'tall', 'hair', 'fight', 'sacrificial wine',
  'cauldron', 'ghost', 'fish', 'bird', 'salt', 'deer', 'wheat', 'hemp',
  'yellow', 'millet', 'black', 'embroidery', 'frog', 'tripod', 'drum', 'rat',
  'nose', 'even', 'tooth', 'dragon', 'turtle', 'flute',
]);
const KP_RADICAL_WRITTEN_NAMES = Object.freeze({
  9: '人偏', 13: '同構', 14: 'ワ冠', 15: '二水', 16: '几繞', 17: '受け箱', 18: '立刀',
  20: '包構', 22: '匚構', 26: '節旁', 27: '雁垂', 30: '口偏', 31: '国構', 32: '土偏', 34: '冬頭',
  35: '夊繞', 38: '女偏', 39: '子偏', 40: 'ウ冠', 42: '小頭', 46: '山偏', 48: '工偏', 50: '巾偏',
  52: '糸頭', 53: '麻垂', 54: '延繞', 55: '二十脚', 56: '式構', 57: '弓偏', 59: '三旁', 60: '行人偏',
  61: '立心偏', 62: '戈旁', 63: '戸垂', 64: '手偏', 65: '支繞', 66: 'ノ文', 69: '斤旁', 70: '方偏',
  72: '日偏', 74: '月偏', 75: '木偏', 77: '止偏', 78: '歹偏', 84: '气構', 85: '三水', 86: '火偏',
  87: '爪冠', 91: '片偏', 93: '牛偏', 94: '獣偏', 96: '王偏', 102: '田偏', 103: '疋偏', 104: '病垂',
  105: '発頭', 106: '白偏', 109: '目偏', 110: '矛偏', 111: '矢偏', 112: '石偏', 113: '示偏', 115: '禾偏',
  116: '穴冠', 117: '立偏', 118: '竹冠', 119: '米偏', 120: '糸偏', 122: '網頭', 125: '老冠', 127: '耒偏', 128: '耳偏',
  129: '聿旁', 130: '肉月', 135: '舌偏', 136: '舞脚', 137: '舟偏', 138: '艮旁', 140: '草冠', 141: '虎頭',
  142: '虫偏', 144: '行構', 145: '衣偏', 146: '覆冠', 148: '角偏', 149: '言偏', 151: '豆偏', 153: '狢偏',
  154: '貝偏', 155: '赤偏', 156: '走繞', 157: '足偏', 158: '身偏', 159: '車偏', 162: '之繞', 163: '大里',
  164: '酉偏', 165: 'ノ米偏', 166: '里偏', 167: '金偏', 169: '門構', 170: '阜偏', 171: '隷旁', 172: '旧鳥',
  173: '雨冠', 177: '革偏', 181: '大貝', 184: '食偏', 187: '馬偏', 188: '骨偏', 190: '髪頭', 191: '闘構',
  194: '鬼繞', 195: '魚偏', 196: '鳥偏', 199: '麦繞', 200: '麻冠', 211: '歯偏',
});
const KP_RADICAL_PLACES = Object.freeze({
  left: ['左に立つ', 'stands on the left'],
  right: ['右に立つ', 'stands on the right'],
  top: ['上にのる', 'sits on top'],
  bottom: ['下につく', 'sits underneath'],
  enclosure: ['まわりを囲む', 'wraps around the rest'],
  hanging: ['上から左へ垂れる', 'hangs over the top and left'],
  wrap: ['左から下へまわる', 'runs down the left and along the bottom'],
  standalone: ['', ''],
});

/** One radical, named the same way wherever the app shows it: 土, つちへん, 土偏, "earth", "stands on the left".
 * `row` is its record in the radical table ({ n, c, var, name, posEn }). */
// the classical table prints the old letter; a learner meets the one written today
const KP_WRITTEN_TODAY = Object.freeze({ 63: '戸', 174: '青', 199: '麦', 201: '黄', 203: '黒', 210: '斉', 211: '歯', 213: '亀' });
// 火 has two shapes with two names: ひへん on the left (灯), れっか along the bottom (点)
const KP_FOOT_FORMS = Object.freeze({ 86: Object.freeze({ form: '灬', name: 'れっか', written: '烈火' }) });

export function describeRadical(row) {
  if (!row || !Number.isInteger(row.n)) return null;
  const [placeJa, placeEn] = KP_RADICAL_PLACES[row.posEn] || ['', ''];
  return Object.freeze({
    number: row.n,
    glyph: KP_WRITTEN_TODAY[row.n] || row.c,
    form: KP_FOOT_FORMS[row.n] ? '' : row.var || '',
    foot: KP_FOOT_FORMS[row.n] || null,
    name: row.name || '',
    base: row.base && row.base !== row.name ? row.base : '',
    strokes: KP_LEFT_FORM_STROKES[KP_FOOT_FORMS[row.n] ? '' : row.var] || KP_KANGXI_STROKE_LIST[row.n] || 0,
    written: KP_RADICAL_WRITTEN_NAMES[row.n] || '',
    english: KP_RADICAL_ENGLISH[row.n - 1] || '',
    placeJa,
    placeEn,
  });
}

// how many strokes a radical has in its left-hand form, where that is not the plain character's count
const KP_LEFT_FORM_STROKES = Object.freeze({ 氵: 3, 扌: 3, 忄: 3, 犭: 3, 礻: 4, 衤: 5, 亻: 2, 飠: 8, '⻊': 7, '⺼': 4, 牜: 4, 阝: 3, 冫: 2 });

function strokeBox(path) {
  const marks = String(path || '').match(/[a-z]|-?\d*\.?\d+/gi) || [];
  const takes = { m: 2, l: 2, t: 2, h: 1, v: 1, c: 6, s: 4, q: 4 };
  let x = 0, y = 0, command = '', at = 0;
  const xs = [], ys = [];
  while (at < marks.length) {
    if (/[a-z]/i.test(marks[at])) { command = marks[at]; at += 1; continue; }
    const kind = command.toLowerCase(), count = takes[kind];
    if (!count) return null;
    const values = marks.slice(at, at + count).map(Number);
    at += count;
    const from = command === kind ? [x, y] : [0, 0];
    if (kind === 'h') x = from[0] + values[0];
    else if (kind === 'v') y = from[1] + values[0];
    else { x = from[0] + values[count - 2]; y = from[1] + values[count - 1]; }
    xs.push(x); ys.push(y);
  }
  return xs.length ? { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) } : null;
}

/** Whether a kanji's radical stands on its left: つちへん is 場's name for 土, and 堂's 土 is plain つち. Read from the
 * kanji's own strokes (KanjiVG, 109 units wide, the left part written first) and the part it is written from first.
 * null: the strokes are not here to say. */
export function radicalStandsLeft(row, strokes, firstPart = '') {
  if (row?.posEn !== 'left' || !Array.isArray(strokes) || !strokes.length) return null;
  if (firstPart && firstPart !== row.c && firstPart !== row.var) return false;
  const count = KP_LEFT_FORM_STROKES[row.var] || getKangxiRadicalStrokes(row.n);
  if (!count || strokes.length <= count) return false;
  const boxes = strokes.map((stroke) => strokeBox(typeof stroke === 'string' ? stroke : stroke?.d));
  if (boxes.some((box) => !box)) return null;
  const own = boxes.slice(0, count), rest = boxes.slice(count);
  const middle = rest.reduce((sum, box) => sum + (box.left + box.right) / 2, 0) / rest.length;
  return Math.max(...own.map((box) => box.right)) <= 58 && Math.max(...own.map((box) => box.bottom)) >= 64 && middle > 50;
}

export function getKangxiRadicalStrokes(radicalNumber) {
  if (!Number.isInteger(radicalNumber) || radicalNumber < 1 || radicalNumber > 214) {
    return null;
  }
  return KP_KANGXI_STROKE_LIST[radicalNumber];
}

const KP_CORE_RADICAL_META = Object.freeze({
  1: { glyph: '一', name: 'いち', position: 'standalone' },
  3: { glyph: '丶', name: 'てん', position: 'standalone' },
  9: { glyph: '人', name: 'にんべん', position: 'left' },
  12: { glyph: '八', name: 'はち', position: 'top' },
  14: { glyph: '冖', name: 'わかんむり', position: 'top' },
  18: { glyph: '刀', name: 'りっとう', position: 'right' },
  24: { glyph: '十', name: 'じゅう', position: 'standalone' },
  30: { glyph: '口', name: 'くちへん', position: 'left' },
  31: { glyph: '囗', name: 'くにがまえ', position: 'enclosure' },
  32: { glyph: '土', name: 'つちへん', position: 'left' },
  40: { glyph: '宀', name: 'うかんむり', position: 'top' },
  46: { glyph: '山', name: 'やまへん', position: 'left' },
  61: { glyph: '心', name: 'りっしんべん', position: 'left' },
  64: { glyph: '手', name: 'てへん', position: 'left' },
  72: { glyph: '日', name: 'ひへん', position: 'left' },
  74: { glyph: '月', name: 'つきへん', position: 'left' },
  77: { glyph: '止', name: 'とめる', position: 'standalone' },
  80: { glyph: '毋', name: 'なかれ', position: 'standalone' },
  85: { glyph: '水', name: 'さんずい', position: 'left' },
  86: { glyph: '火', name: 'ひ・れっか', position: 'bottom' },
  87: { glyph: '爪', name: 'つめかんむり', position: 'top' },
  94: { glyph: '犬', name: 'けものへん', position: 'left' },
  96: { glyph: '玉', name: 'たまへん', position: 'left' },
  104: { glyph: '疒', name: 'やまいだれ', position: 'top-left' },
  109: { glyph: '目', name: 'めへん', position: 'left' },
  113: { glyph: '示', name: 'しめすへん', position: 'left' },
  116: { glyph: '穴', name: 'あなかんむり', position: 'top' },
  117: { glyph: '立', name: 'たつへん', position: 'left' },
  122: { glyph: '网', name: 'あみがしら', position: 'top' },
  125: { glyph: '老', name: 'おいかんむり', position: 'top' },
  130: { glyph: '肉', name: 'にくづき', position: 'left' },
  137: { glyph: '舟', name: 'ふねへん', position: 'left' },
  140: { glyph: '艸', name: 'くさかんむり', position: 'top' },
  145: { glyph: '衣', name: 'ころもへん', position: 'left' },
  162: { glyph: '辵', name: 'しんにょう', position: 'wrap' },
  163: { glyph: '邑', name: 'おおざと', position: 'right' },
  170: { glyph: '阜', name: 'こざとへん', position: 'left' },
  181: { glyph: '頁', name: 'おおがい', position: 'right' },
  199: { glyph: '麥', name: 'むぎ', position: 'left' },
});

// ============================================================================
// Positional & Variant Radical Form Table (Visual Strokes vs Kangxi Strokes)
// ============================================================================

export const RADICAL_POSITIONAL_FORMS = Object.freeze([
  Object.freeze({
    radicalNumber: 9,
    radicalGlyph: '人',
    form: '亻',
    position: 'left',
    name: 'にんべん',
    visualStrokes: 2,
    kangxiStrokes: 2,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 14,
    radicalGlyph: '冖',
    form: '冖',
    position: 'top',
    name: 'わかんむり',
    visualStrokes: 2,
    kangxiStrokes: 2,
    alternateVisualStrokes: [],
    lookalikeWith: ['宀 (#40, 3 strokes)', '穴 (#116, 5 strokes)'],
  }),
  Object.freeze({
    radicalNumber: 18,
    radicalGlyph: '刀',
    form: '刂',
    position: 'right',
    name: 'りっとう',
    visualStrokes: 2,
    kangxiStrokes: 2,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 30,
    radicalGlyph: '口',
    form: '口',
    position: 'left',
    name: 'くちへん',
    visualStrokes: 3,
    kangxiStrokes: 3,
    alternateVisualStrokes: [],
    lookalikeWith: ['囗 (#31 くにがまえ, enclosing)'],
  }),
  Object.freeze({
    radicalNumber: 31,
    radicalGlyph: '囗',
    form: '囗',
    position: 'enclosure',
    name: 'くにがまえ',
    visualStrokes: 3,
    kangxiStrokes: 3,
    alternateVisualStrokes: [],
    lookalikeWith: ['口 (#30 くち, non-enclosing)'],
  }),
  Object.freeze({
    radicalNumber: 40,
    radicalGlyph: '宀',
    form: '宀',
    position: 'top',
    name: 'うかんむり',
    visualStrokes: 3,
    kangxiStrokes: 3,
    alternateVisualStrokes: [],
    lookalikeWith: ['冖 (#14, 2 strokes)', '穴 (#116, 5 strokes)'],
  }),
  Object.freeze({
    radicalNumber: 61,
    radicalGlyph: '心',
    form: '忄',
    position: 'left',
    name: 'りっしんべん',
    visualStrokes: 3,
    kangxiStrokes: 4,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 61,
    radicalGlyph: '心',
    form: '⺗',
    position: 'bottom',
    name: 'したごころ',
    visualStrokes: 4,
    kangxiStrokes: 4,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 61,
    radicalGlyph: '心',
    form: '心',
    position: 'bottom',
    name: 'こころ',
    visualStrokes: 4,
    kangxiStrokes: 4,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 64,
    radicalGlyph: '手',
    form: '扌',
    position: 'left',
    name: 'てへん',
    visualStrokes: 3,
    kangxiStrokes: 4,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 64,
    radicalGlyph: '手',
    form: '手',
    position: 'bottom',
    name: 'て',
    visualStrokes: 4,
    kangxiStrokes: 4,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 72,
    radicalGlyph: '日',
    form: '日',
    position: 'left',
    name: 'ひへん',
    visualStrokes: 4,
    kangxiStrokes: 4,
    alternateVisualStrokes: [],
    lookalikeWith: ['月 (#74)', '肉月 (#130)'],
  }),
  Object.freeze({
    radicalNumber: 74,
    radicalGlyph: '月',
    form: '月',
    position: 'left',
    name: 'つきへん・ふなづき',
    visualStrokes: 4,
    kangxiStrokes: 4,
    alternateVisualStrokes: [],
    lookalikeWith: ['肉月 (#130 肉, 4 visual vs 6 Kangxi)', '舟 (#137, 6 strokes)', '日 (#72)'],
  }),
  Object.freeze({
    radicalNumber: 80,
    radicalGlyph: '毋',
    form: '毋',
    position: 'bottom',
    name: 'なかれ',
    visualStrokes: 4,
    kangxiStrokes: 4,
    alternateVisualStrokes: [5],
  }),
  Object.freeze({
    radicalNumber: 80,
    radicalGlyph: '毋',
    form: '母',
    position: 'bottom',
    name: 'はは',
    visualStrokes: 5,
    kangxiStrokes: 4,
    alternateVisualStrokes: [4],
  }),
  Object.freeze({
    radicalNumber: 85,
    radicalGlyph: '水',
    form: '氵',
    position: 'left',
    name: 'さんずい',
    visualStrokes: 3,
    kangxiStrokes: 4,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 85,
    radicalGlyph: '水',
    form: '氺',
    position: 'bottom',
    name: 'したみず',
    visualStrokes: 5,
    kangxiStrokes: 4,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 85,
    radicalGlyph: '水',
    form: '水',
    position: 'bottom',
    name: 'みず',
    visualStrokes: 4,
    kangxiStrokes: 4,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 86,
    radicalGlyph: '火',
    form: '灬',
    position: 'bottom',
    name: 'れっか',
    visualStrokes: 4,
    kangxiStrokes: 4,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 94,
    radicalGlyph: '犬',
    form: '犭',
    position: 'left',
    name: 'けものへん',
    visualStrokes: 3,
    kangxiStrokes: 4,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 94,
    radicalGlyph: '犬',
    form: '犬',
    position: 'right',
    name: 'いぬ',
    visualStrokes: 4,
    kangxiStrokes: 4,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 96,
    radicalGlyph: '玉',
    form: '王',
    position: 'left',
    name: 'たまへん・おうへん',
    visualStrokes: 4,
    kangxiStrokes: 5,
    alternateVisualStrokes: [],
    lookalikeWith: ['玉 (#96 standalone, 5 strokes)'],
  }),
  Object.freeze({
    radicalNumber: 96,
    radicalGlyph: '玉',
    form: '玉',
    position: 'standalone',
    name: 'たま',
    visualStrokes: 5,
    kangxiStrokes: 5,
    alternateVisualStrokes: [],
    lookalikeWith: ['王 (#96 たまへん, 4 strokes)'],
  }),
  Object.freeze({
    radicalNumber: 113,
    radicalGlyph: '示',
    form: '礻',
    position: 'left',
    name: 'しめすへん',
    visualStrokes: 4,
    kangxiStrokes: 5,
    alternateVisualStrokes: [],
    lookalikeWith: ['衤 (#145 ころもへん, 5 strokes — has extra right dot/stroke)'],
  }),
  Object.freeze({
    radicalNumber: 113,
    radicalGlyph: '示',
    form: '示',
    position: 'bottom',
    name: 'しめす',
    visualStrokes: 5,
    kangxiStrokes: 5,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 116,
    radicalGlyph: '穴',
    form: '穴',
    position: 'top',
    name: 'あなかんむり',
    visualStrokes: 5,
    kangxiStrokes: 5,
    alternateVisualStrokes: [],
    lookalikeWith: ['冖 (#14, 2 strokes)', '宀 (#40, 3 strokes)'],
  }),
  Object.freeze({
    radicalNumber: 122,
    radicalGlyph: '网',
    form: '罒',
    position: 'top',
    name: 'あみがしら',
    visualStrokes: 5,
    kangxiStrokes: 6,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 125,
    radicalGlyph: '老',
    form: '耂',
    position: 'top',
    name: 'おいかんむり',
    visualStrokes: 4,
    kangxiStrokes: 6,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 130,
    radicalGlyph: '肉',
    form: '⺼',
    position: 'left',
    name: 'にくづき',
    visualStrokes: 4,
    kangxiStrokes: 6,
    alternateVisualStrokes: [],
    lookalikeWith: ['月 (#74 つき/舟月, 4 strokes)', '舟 (#137, 6 strokes)'],
  }),
  Object.freeze({
    radicalNumber: 130,
    radicalGlyph: '肉',
    form: '月',
    position: 'left',
    name: 'にくづき',
    visualStrokes: 4,
    kangxiStrokes: 6,
    alternateVisualStrokes: [],
    lookalikeWith: ['月 (#74 つき/舟月, 4 strokes)', '舟 (#137, 6 strokes)'],
  }),
  Object.freeze({
    radicalNumber: 137,
    radicalGlyph: '舟',
    form: '舟',
    position: 'left',
    name: 'ふねへん',
    visualStrokes: 6,
    kangxiStrokes: 6,
    alternateVisualStrokes: [],
    lookalikeWith: ['月 (#74 舟月, 4 strokes)', '肉月 (#130, 4 strokes)'],
  }),
  Object.freeze({
    radicalNumber: 140,
    radicalGlyph: '艸',
    form: '艹',
    position: 'top',
    name: 'くさかんむり',
    visualStrokes: 3,
    kangxiStrokes: 6,
    alternateVisualStrokes: [4],
    note: '3 strokes in modern Jōyō; 4 strokes in traditional/Kangxi split-bar form; 6 strokes as full 艸',
  }),
  Object.freeze({
    radicalNumber: 140,
    radicalGlyph: '艸',
    form: '⺿',
    position: 'top',
    name: 'くさかんむり（旧4画）',
    visualStrokes: 4,
    kangxiStrokes: 6,
    alternateVisualStrokes: [3],
  }),
  Object.freeze({
    radicalNumber: 140,
    radicalGlyph: '艸',
    form: '艸',
    position: 'standalone',
    name: 'くさ',
    visualStrokes: 6,
    kangxiStrokes: 6,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 145,
    radicalGlyph: '衣',
    form: '衤',
    position: 'left',
    name: 'ころもへん',
    visualStrokes: 5,
    kangxiStrokes: 6,
    alternateVisualStrokes: [],
    lookalikeWith: ['礻 (#113 しめすへん, 4 strokes — lacks second right stroke)'],
  }),
  Object.freeze({
    radicalNumber: 145,
    radicalGlyph: '衣',
    form: '衣',
    position: 'bottom',
    name: 'ころも',
    visualStrokes: 6,
    kangxiStrokes: 6,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 162,
    radicalGlyph: '辵',
    form: '⻌',
    position: 'wrap',
    name: 'しんにょう（1点・3画）',
    visualStrokes: 3,
    kangxiStrokes: 7,
    alternateVisualStrokes: [4],
    note: '3 strokes in modern Jōyō 1-dot form; 4 strokes in traditional 2-dot 辶; 7 strokes as full Kangxi 辵',
  }),
  Object.freeze({
    radicalNumber: 162,
    radicalGlyph: '辵',
    form: '辶',
    position: 'wrap',
    name: 'しんにょう（2点・4画）',
    visualStrokes: 4,
    kangxiStrokes: 7,
    alternateVisualStrokes: [3],
    note: '4 strokes in traditional 2-dot JIS2004/Kangxi form; 3 strokes in modern Jōyō ⻌; 7 strokes as full 辵',
  }),
  Object.freeze({
    radicalNumber: 162,
    radicalGlyph: '辵',
    form: '辵',
    position: 'standalone',
    name: 'しんにょう（康熙本字7画）',
    visualStrokes: 7,
    kangxiStrokes: 7,
    alternateVisualStrokes: [],
  }),
  Object.freeze({
    radicalNumber: 163,
    radicalGlyph: '邑',
    form: '阝',
    position: 'right',
    name: 'おおざと',
    visualStrokes: 3,
    kangxiStrokes: 7,
    alternateVisualStrokes: [],
    lookalikeWith: ['阝 left (#170 阜 こざとへん, 3 visual vs 8 Kangxi)'],
  }),
  Object.freeze({
    radicalNumber: 163,
    radicalGlyph: '邑',
    form: '⻏',
    position: 'right',
    name: 'おおざと',
    visualStrokes: 3,
    kangxiStrokes: 7,
    alternateVisualStrokes: [],
    lookalikeWith: ['⻖ left (#170 阜 こざとへん)'],
  }),
  Object.freeze({
    radicalNumber: 170,
    radicalGlyph: '阜',
    form: '阝',
    position: 'left',
    name: 'こざとへん',
    visualStrokes: 3,
    kangxiStrokes: 8,
    alternateVisualStrokes: [],
    lookalikeWith: ['阝 right (#163 邑 おおざと, 3 visual vs 7 Kangxi)'],
  }),
  Object.freeze({
    radicalNumber: 170,
    radicalGlyph: '阜',
    form: '⻖',
    position: 'left',
    name: 'こざとへん',
    visualStrokes: 3,
    kangxiStrokes: 8,
    alternateVisualStrokes: [],
    lookalikeWith: ['⻏ right (#163 邑 おおざと)'],
  }),
]);

// Radicals that have shortened positional variants whose visual strokes differ from Kangxi full strokes
const KP_SHORTENED_VARIANT_RADICALS = new Set([
  61, 64, 85, 94, 96, 113, 122, 125, 130, 140, 145, 162, 163, 170,
]);

function kpFindPositionalFormSpec(radicalNumber, radicalForm, positionHint = null) {
  if (!radicalForm) return null;
  const matches = RADICAL_POSITIONAL_FORMS.filter(
    (entry) =>
      entry.form === radicalForm &&
      (radicalNumber == null || entry.radicalNumber === radicalNumber),
  );
  if (matches.length === 0) return null;
  if (matches.length === 1) return matches[0];
  if (positionHint) {
    const hinted = matches.find((entry) => entry.position === positionHint);
    if (hinted) return hinted;
  }
  return matches[0];
}

// ============================================================================
// Explicit Directed Variant Relations Registry (NO blanket NFC/NFKC!)
// ============================================================================

function kpMakeBidirectionalEdges(a, b, relAB, relBA, strokeDeltaAB, note) {
  return [
    Object.freeze({ from: a, to: b, relation: relAB, strokeDelta: strokeDeltaAB, note }),
    Object.freeze({
      from: b,
      to: a,
      relation: relBA,
      strokeDelta: strokeDeltaAB === 0 ? 0 : -strokeDeltaAB,
      note,
    }),
  ];
}

export const DIRECTED_VARIANT_RELATIONS = Object.freeze([
  // JIS2004 / 常用漢字表 2010 & CJK Compatibility Ideograph pairs
  ...kpMakeBidirectionalEdges(
    '填',
    '塡',
    'common-to-joyo2010-jis2004',
    'joyo2010-jis2004-to-common',
    0,
    '2010 Jōyō adopted 塡 (U+5861, 13 strokes, 真 with straight bottom); 填 (U+586B, 13 strokes) remains distinct glyph',
  ),
  ...kpMakeBidirectionalEdges(
    '頬',
    '頰',
    'common-to-joyo2010-jis2004',
    'joyo2010-jis2004-to-common',
    1,
    '2010 Jōyō adopted 頰 (U+9830, 16 strokes) vs common 頬 (U+982C, 15 strokes)',
  ),
  ...kpMakeBidirectionalEdges(
    '痩',
    '瘦',
    'shinjitai-to-kyujitai',
    'kyujitai-to-shinjitai',
    3,
    '2010 Jōyō 痩 (U+75E9, 12 strokes) vs traditional 瘦 (U+7626, 15 strokes)',
  ),
  ...kpMakeBidirectionalEdges(
    '麺',
    '麵',
    'shinjitai-to-kyujitai',
    'kyujitai-to-shinjitai',
    4,
    '2010 Jōyō 麺 (U+9EBA, 16 strokes) vs traditional 麵 (U+9EB5, 20 strokes)',
  ),
  ...kpMakeBidirectionalEdges(
    '剝',
    '剥',
    'joyo2010-jis2004-to-common',
    'common-to-joyo2010-jis2004',
    0,
    '2010 Jōyō 剝 (U+525D, 10 strokes) vs common 剥 (U+5265, 10 strokes); never conflate glyph_id',
  ),
  ...kpMakeBidirectionalEdges(
    '𠮟',
    '叱',
    'joyo2010-astral-to-bmp',
    'bmp-to-joyo2010-astral',
    0,
    '2010 Jōyō astral 𠮟 (U+20B9F, 5 strokes, 匕) vs BMP 叱 (U+53F1, 5 strokes, 七)',
  ),
  ...kpMakeBidirectionalEdges(
    '﨑',
    '崎',
    'cjk-compat-to-unified',
    'unified-to-cjk-compat',
    -1,
    'CJK Compatibility Ideograph 﨑 (U+FA11, 12 strokes, たつさき) vs unified 崎 (U+5D0E, 11 strokes); NFC would silently destroy 﨑',
  ),
  ...kpMakeBidirectionalEdges(
    '塚',
    '塚',
    'cjk-compat-to-unified',
    'unified-to-cjk-compat',
    -1,
    'CJK Compatibility Ideograph 塚 (U+FA10, 13 strokes, extra dot) vs unified 塚 (U+585A, 12 strokes); NFC would silently destroy 塚',
  ),
  ...kpMakeBidirectionalEdges(
    '者',
    '者',
    'cjk-compat-kyujitai-to-shinjitai',
    'shinjitai-to-cjk-compat-kyujitai',
    -1,
    'CJK Compatibility Ideograph / kyūjitai 者 (U+FA5B, 9 strokes, extra dot) vs shinjitai 者 (U+8005, 8 strokes); NFC would silently destroy 者',
  ),

  // Shinnyō 3-way directed relation (⻌ ↔ 辶 ↔ 辵)
  ...kpMakeBidirectionalEdges(
    '⻌',
    '辶',
    'radical-1dot-to-2dot',
    'radical-2dot-to-1dot',
    1,
    'Radical #162 shinnyō: modern 1-dot ⻌ (U+2ECC, 3 visual strokes) vs traditional 2-dot 辶 (U+8FB6, 4 visual strokes)',
  ),
  ...kpMakeBidirectionalEdges(
    '辶',
    '辵',
    'radical-positional-to-kangxi-full',
    'kangxi-full-to-radical-positional',
    3,
    'Radical #162: 2-dot wrap 辶 (U+8FB6, 4 strokes) vs full Kangxi 辵 (U+8FB5, 7 strokes)',
  ),
  ...kpMakeBidirectionalEdges(
    '⻌',
    '辵',
    'radical-positional-to-kangxi-full',
    'kangxi-full-to-radical-positional',
    4,
    'Radical #162: modern 1-dot wrap ⻌ (U+2ECC, 3 strokes) vs full Kangxi 辵 (U+8FB5, 7 strokes)',
  ),

  // Non-uniform 新字体 / 旧字体 fixtures
  ...kpMakeBidirectionalEdges(
    '為',
    '爲',
    'shinjitai-to-kyujitai',
    'kyujitai-to-shinjitai',
    3,
    'Non-uniform shinjitai/kyūjitai: 為 (9 strokes, classical 火 #86 / nelson_c 丶 #3) vs 爲 (12 strokes, 爪 #87)',
  ),
  ...kpMakeBidirectionalEdges(
    '並',
    '竝',
    'shinjitai-to-kyujitai',
    'kyujitai-to-shinjitai',
    2,
    'Non-uniform shinjitai/kyūjitai: 並 (8 strokes, classical 一 #1 / nelson_c 八 #12) vs 竝 (10 strokes, 立 #117)',
  ),
  ...kpMakeBidirectionalEdges(
    '毎',
    '每',
    'shinjitai-to-kyujitai',
    'kyujitai-to-shinjitai',
    1,
    'Non-uniform shinjitai/kyūjitai: 毎 (6 strokes, 毋 4 visual strokes + 2 top) vs 每 (7 strokes, 母 5 visual strokes + 2 top)',
  ),
  ...kpMakeBidirectionalEdges(
    '歩',
    '步',
    'shinjitai-to-kyujitai',
    'kyujitai-to-shinjitai',
    -1,
    'Reversed stroke delta: shinjitai 歩 has 8 strokes (少 below 止) while kyūjitai 步 has FEWER strokes (7 strokes)',
  ),
  ...kpMakeBidirectionalEdges(
    '歳',
    '歲',
    'shinjitai-to-kyujitai',
    'kyujitai-to-shinjitai',
    0,
    'Non-uniform zero-delta shift: 歳 (U+6B73, 13 strokes, 止 #77) vs 歲 (U+6B72, 13 strokes, 止 #77 with internal 步/戊 shift)',
  ),

  // Positional radical explicit relations (never silent alias conflation of glyph_id)
  ...kpMakeBidirectionalEdges(
    '艹',
    '艸',
    'radical-positional-to-kangxi-full',
    'kangxi-full-to-radical-positional',
    3,
    'Radical #140: 艹 (3 modern / 4 traditional visual strokes) vs full Kangxi 艸 (6 strokes)',
  ),
  ...kpMakeBidirectionalEdges(
    '忄',
    '心',
    'radical-positional-to-kangxi-full',
    'kangxi-full-to-radical-positional',
    1,
    'Radical #61: left 忄 (3 visual strokes) vs full 心 (4 strokes)',
  ),
  ...kpMakeBidirectionalEdges(
    '扌',
    '手',
    'radical-positional-to-kangxi-full',
    'kangxi-full-to-radical-positional',
    1,
    'Radical #64: left 扌 (3 visual strokes) vs full 手 (4 strokes)',
  ),
  ...kpMakeBidirectionalEdges(
    '氵',
    '水',
    'radical-positional-to-kangxi-full',
    'kangxi-full-to-radical-positional',
    1,
    'Radical #85: left 氵 (3 visual strokes) vs full 水 (4 strokes)',
  ),
  ...kpMakeBidirectionalEdges(
    '犭',
    '犬',
    'radical-positional-to-kangxi-full',
    'kangxi-full-to-radical-positional',
    1,
    'Radical #94: left 犭 (3 visual strokes) vs full 犬 (4 strokes)',
  ),
  ...kpMakeBidirectionalEdges(
    '礻',
    '示',
    'radical-positional-to-kangxi-full',
    'kangxi-full-to-radical-positional',
    1,
    'Radical #113: left 礻 (4 visual strokes) vs full 示 (5 strokes); distinct from 衤 #145 (5 strokes)',
  ),
  ...kpMakeBidirectionalEdges(
    '衤',
    '衣',
    'radical-positional-to-kangxi-full',
    'kangxi-full-to-radical-positional',
    1,
    'Radical #145: left 衤 (5 visual strokes) vs full 衣 (6 strokes); distinct from 礻 #113 (4 strokes)',
  ),
  ...kpMakeBidirectionalEdges(
    '⻖',
    '阜',
    'radical-positional-to-kangxi-full',
    'kangxi-full-to-radical-positional',
    5,
    'Radical #170: left ⻖/阝 こざとへん (3 visual strokes) vs full Kangxi 阜 (8 strokes)',
  ),
  ...kpMakeBidirectionalEdges(
    '⻏',
    '邑',
    'radical-positional-to-kangxi-full',
    'kangxi-full-to-radical-positional',
    4,
    'Radical #163: right ⻏/阝 おおざと (3 visual strokes) vs full Kangxi 邑 (7 strokes)',
  ),
  ...kpMakeBidirectionalEdges(
    '⺼',
    '肉',
    'radical-positional-to-kangxi-full',
    'kangxi-full-to-radical-positional',
    2,
    'Radical #130: 肉月 ⺼/月 (4 visual strokes) vs full Kangxi 肉 (6 strokes)',
  ),
  ...kpMakeBidirectionalEdges(
    '王',
    '玉',
    'radical-positional-to-kangxi-full',
    'kangxi-full-to-radical-positional',
    1,
    'Radical #96: たまへん 王 (4 visual strokes) vs full 玉 (5 strokes)',
  ),
]);

const KP_RELATIONS_FROM = new Map();
for (const edge of DIRECTED_VARIANT_RELATIONS) {
  if (!KP_RELATIONS_FROM.has(edge.from)) KP_RELATIONS_FROM.set(edge.from, []);
  KP_RELATIONS_FROM.get(edge.from).push(edge);
}

// ============================================================================
// Curated Positional / Lookalike / Non-Uniform Fixture Disambiguation Metadata
// ============================================================================

const KP_DISAMBIGUATION_FIXTURES = Object.freeze({
  院: Object.freeze({
    radicalNumber: 170,
    radicalGlyph: '阜',
    radicalName: 'こざとへん',
    radicalFormUsed: '阝',
    position: 'left',
    visualStrokes: 3,
    totalStrokes: 10,
    etymologyClass: 'kozatoben-left-mound',
    lookalikeWarnings: [
      'Left 阝 is こざとへん (阜 #170, 3 visual / 8 Kangxi strokes), NOT right 阝 おおざと (邑 #163).',
    ],
  }),
  都: Object.freeze({
    radicalNumber: 163,
    radicalGlyph: '邑',
    radicalName: 'おおざと',
    radicalFormUsed: '阝',
    position: 'right',
    visualStrokes: 3,
    totalStrokes: 11,
    etymologyClass: 'oozato-right-settlement',
    lookalikeWarnings: [
      'Right 阝 is おおざと (邑 #163, 3 visual / 7 Kangxi strokes), NOT left 阝 こざとへん (阜 #170).',
    ],
  }),
  肝: Object.freeze({
    radicalNumber: 130,
    radicalGlyph: '肉',
    radicalName: 'にくづき',
    radicalFormUsed: '⺼',
    position: 'left',
    visualStrokes: 4,
    totalStrokes: 7,
    etymologyClass: 'nikuzuki',
    lookalikeWarnings: [
      'Left 月-shaped component is にくづき (肉 #130, 4 visual vs 6 Kangxi strokes), NOT つき/舟月 (月 #74) or 日 (#72).',
    ],
  }),
  服: Object.freeze({
    radicalNumber: 74,
    radicalGlyph: '月',
    radicalName: 'つきへん（舟月）',
    radicalFormUsed: '月',
    position: 'left',
    visualStrokes: 4,
    totalStrokes: 8,
    etymologyClass: 'funazuki',
    lookalikeWarnings: [
      'Classical radical is 月 #74 with 舟月 (boat-derived) etymology — distinguished from 肉月 (肉 #130), although Classic Nelson cross-lists 服 under #130.',
    ],
    crossListed: [
      Object.freeze({
        edition: 'nelson-classic',
        radicalNumber: 130,
        radicalGlyph: '肉',
        note: 'Classic Nelson cross-lists 服 under #130 肉 (にくづき).',
      }),
    ],
  }),
  明: Object.freeze({
    radicalNumber: 72,
    radicalGlyph: '日',
    radicalName: 'ひへん',
    radicalFormUsed: '日',
    position: 'left',
    visualStrokes: 4,
    totalStrokes: 8,
    etymologyClass: 'hi-sun',
    lookalikeWarnings: [
      'Radical is 日 #72 (left), NOT 月 #74 or 肉月 #130 even though 月 appears on the right.',
    ],
  }),
  船: Object.freeze({
    radicalNumber: 137,
    radicalGlyph: '舟',
    radicalName: 'ふねへん',
    radicalFormUsed: '舟',
    position: 'left',
    visualStrokes: 6,
    totalStrokes: 11,
    etymologyClass: 'fune-boat',
    lookalikeWarnings: [
      'Full 6-stroke 舟 #137 (ふねへん), distinct from 4-stroke 舟月 (月 #74, as in 服) and 肉月 (#130, as in 肝).',
    ],
  }),
  国: Object.freeze({
    radicalNumber: 31,
    radicalGlyph: '囗',
    radicalName: 'くにがまえ',
    radicalFormUsed: '囗',
    position: 'enclosure',
    visualStrokes: 3,
    totalStrokes: 8,
    etymologyClass: 'kunigamae-enclosure',
    lookalikeWarnings: ['Enclosing 囗 #31 (くにがまえ, 3 strokes), NEVER 口 #30 (くち).'],
  }),
  王: Object.freeze({
    radicalNumber: 96,
    radicalGlyph: '玉',
    radicalName: 'たま・おうへん',
    radicalFormUsed: '王',
    position: 'standalone',
    visualStrokes: 4,
    totalStrokes: 4,
    etymologyClass: 'tamahen-king-form',
    lookalikeWarnings: [
      '4-stroke 王 is filed under radical #96 玉 (5 Kangxi strokes); in compounds like 理 its たまへん form contributes 4 visual strokes, not 5.',
    ],
  }),
  玉: Object.freeze({
    radicalNumber: 96,
    radicalGlyph: '玉',
    radicalName: 'たま',
    radicalFormUsed: '玉',
    position: 'standalone',
    visualStrokes: 5,
    totalStrokes: 5,
    etymologyClass: 'tama-full',
    lookalikeWarnings: [
      '5-stroke standalone 玉 #96, contrasted with 4-stroke たまへん 王 form in compounds like 理.',
    ],
  }),
  理: Object.freeze({
    radicalNumber: 96,
    radicalGlyph: '玉',
    radicalName: 'たまへん',
    radicalFormUsed: '王',
    position: 'left',
    visualStrokes: 4,
    totalStrokes: 11,
    etymologyClass: 'tamahen-left',
    lookalikeWarnings: [
      'Left たまへん 王 has 4 visual strokes (residual 11 - 4 = 7, NOT naive 11 - 5 = 6 from full Kangxi 玉 #96).',
    ],
  }),
  快: Object.freeze({
    radicalNumber: 61,
    radicalGlyph: '心',
    radicalName: 'りっしんべん',
    radicalFormUsed: '忄',
    position: 'left',
    visualStrokes: 3,
    totalStrokes: 7,
    etymologyClass: 'risshinben',
    lookalikeWarnings: [
      'Left 忄 is 3 visual strokes (心 #61 has 4 Kangxi strokes); residual is 7 - 3 = 4.',
    ],
  }),
  持: Object.freeze({
    radicalNumber: 64,
    radicalGlyph: '手',
    radicalName: 'てへん',
    radicalFormUsed: '扌',
    position: 'left',
    visualStrokes: 3,
    totalStrokes: 9,
    etymologyClass: 'tehen',
    lookalikeWarnings: [
      'Left 扌 is 3 visual strokes (手 #64 has 4 Kangxi strokes); residual is 9 - 3 = 6.',
    ],
  }),
  海: Object.freeze({
    radicalNumber: 85,
    radicalGlyph: '水',
    radicalName: 'さんずい',
    radicalFormUsed: '氵',
    position: 'left',
    visualStrokes: 3,
    totalStrokes: 9,
    etymologyClass: 'sanzui',
    lookalikeWarnings: [
      'Left 氵 is 3 visual strokes (水 #85 has 4 Kangxi strokes); residual is 9 - 3 = 6.',
    ],
  }),
  猫: Object.freeze({
    radicalNumber: 94,
    radicalGlyph: '犬',
    radicalName: 'けものへん',
    radicalFormUsed: '犭',
    position: 'left',
    visualStrokes: 3,
    totalStrokes: 11,
    etymologyClass: 'kemonohen',
    lookalikeWarnings: [
      'Left 犭 is 3 visual strokes (犬 #94 has 4 Kangxi strokes); residual is 11 - 3 = 8.',
    ],
  }),
  礼: Object.freeze({
    radicalNumber: 113,
    radicalGlyph: '示',
    radicalName: 'しめすへん',
    radicalFormUsed: '礻',
    position: 'left',
    visualStrokes: 4,
    totalStrokes: 5,
    etymologyClass: 'shimesuhen',
    lookalikeWarnings: [
      'Left 礻 (しめすへん, 示 #113, 4 visual strokes) has ONE dot on the right — do NOT confuse with 衤 (ころもへん, 衣 #145, 5 visual strokes).',
    ],
  }),
  社: Object.freeze({
    radicalNumber: 113,
    radicalGlyph: '示',
    radicalName: 'しめすへん',
    radicalFormUsed: '礻',
    position: 'left',
    visualStrokes: 4,
    totalStrokes: 7,
    etymologyClass: 'shimesuhen',
    lookalikeWarnings: [
      'Left 礻 (しめすへん, 示 #113, 4 visual strokes) is distinct from 衤 (ころもへん, 衣 #145, 5 visual strokes).',
    ],
  }),
  神: Object.freeze({
    radicalNumber: 113,
    radicalGlyph: '示',
    radicalName: 'しめすへん',
    radicalFormUsed: '礻',
    position: 'left',
    visualStrokes: 4,
    totalStrokes: 9,
    etymologyClass: 'shimesuhen',
    lookalikeWarnings: [
      'Left 礻 (しめすへん, 示 #113, 4 visual strokes) is distinct from 衤 (ころもへん, 衣 #145, 5 visual strokes).',
    ],
  }),
  被: Object.freeze({
    radicalNumber: 145,
    radicalGlyph: '衣',
    radicalName: 'ころもへん',
    radicalFormUsed: '衤',
    position: 'left',
    visualStrokes: 5,
    totalStrokes: 10,
    etymologyClass: 'koromohen',
    lookalikeWarnings: [
      'Left 衤 (ころもへん, 衣 #145, 5 visual strokes) has TWO short strokes on the right — do NOT confuse with 礻 (しめすへん, 示 #113, 4 visual strokes).',
    ],
  }),
  補: Object.freeze({
    radicalNumber: 145,
    radicalGlyph: '衣',
    radicalName: 'ころもへん',
    radicalFormUsed: '衤',
    position: 'left',
    visualStrokes: 5,
    totalStrokes: 12,
    etymologyClass: 'koromohen',
    lookalikeWarnings: [
      'Left 衤 (ころもへん, 衣 #145, 5 visual strokes) is distinct from 礻 (しめすへん, 示 #113, 4 visual strokes).',
    ],
  }),
  初: Object.freeze({
    radicalNumber: 18,
    radicalGlyph: '刀',
    radicalName: 'かたな',
    radicalFormUsed: '刀',
    position: 'right',
    visualStrokes: 2,
    totalStrokes: 7,
    etymologyClass: 'katana-with-koromohen-crosslist',
    lookalikeWarnings: [
      'Classical radical is 刀 #18 (2 strokes, residual 5), while Classic Nelson cross-lists 初 under left 衤 (衣 #145, 5 visual strokes, residual 2); note 衤 vs 礻 lookalike.',
    ],
    crossListed: [
      Object.freeze({
        edition: 'nelson-classic',
        radicalNumber: 145,
        radicalGlyph: '衣',
        note: 'Classic Nelson cross-lists 初 under left 衤 (#145 衣, 5 visual strokes).',
      }),
    ],
  }),
  写: Object.freeze({
    radicalNumber: 14,
    radicalGlyph: '冖',
    radicalName: 'わかんむり',
    radicalFormUsed: '冖',
    position: 'top',
    visualStrokes: 2,
    totalStrokes: 5,
    etymologyClass: 'wakanmuri',
    lookalikeWarnings: [
      'Top 冖 (わかんむり, #14, 2 strokes, no top dot) — distinct from 宀 (うかんむり, #40, 3 strokes) and 穴 (あなかんむり, #116, 5 strokes).',
    ],
  }),
  安: Object.freeze({
    radicalNumber: 40,
    radicalGlyph: '宀',
    radicalName: 'うかんむり',
    radicalFormUsed: '宀',
    position: 'top',
    visualStrokes: 3,
    totalStrokes: 6,
    etymologyClass: 'ukanmuri',
    lookalikeWarnings: [
      'Top 宀 (うかんむり, #40, 3 strokes) — distinct from 冖 (#14, 2 strokes) and 穴 (#116, 5 strokes).',
    ],
  }),
  空: Object.freeze({
    radicalNumber: 116,
    radicalGlyph: '穴',
    radicalName: 'あなかんむり',
    radicalFormUsed: '穴',
    position: 'top',
    visualStrokes: 5,
    totalStrokes: 8,
    etymologyClass: 'anakanmuri',
    lookalikeWarnings: [
      'Top 穴 (あなかんむり, #116, 5 strokes) — distinct from 冖 (#14, 2 strokes) and 宀 (#40, 3 strokes).',
    ],
  }),
  道: Object.freeze({
    radicalNumber: 162,
    radicalGlyph: '辵',
    radicalName: 'しんにょう',
    radicalFormUsed: '⻌',
    position: 'wrap',
    visualStrokes: 3,
    totalStrokes: 12,
    etymologyClass: 'shinnyo-1dot-modern',
    lookalikeWarnings: [
      'Modern Jōyō 1-dot ⻌ uses 3 visual strokes (12 - 3 = 9 residual); traditional 2-dot 辶 uses 4 visual strokes (13 - 4 = 9); Kangxi full 辵 is 7 strokes (never 12 - 7 = 5).',
    ],
    variantStrokeNotes:
      '⻌ (3 strokes, modern Jōyō) / 辶 (4 strokes, traditional 2-dot) / 辵 (7 strokes, Kangxi full)',
  }),
  近: Object.freeze({
    radicalNumber: 162,
    radicalGlyph: '辵',
    radicalName: 'しんにょう',
    radicalFormUsed: '⻌',
    position: 'wrap',
    visualStrokes: 3,
    totalStrokes: 7,
    etymologyClass: 'shinnyo-1dot-modern',
    lookalikeWarnings: [
      'Modern Jōyō 1-dot ⻌ uses 3 visual strokes (7 - 3 = 4 residual); traditional 2-dot 辶 uses 4 strokes; Kangxi full 辵 is 7 strokes (naive 7 - 7 = 0 is wrong).',
    ],
    variantStrokeNotes:
      '⻌ (3 strokes, modern Jōyō) / 辶 (4 strokes, traditional 2-dot) / 辵 (7 strokes, Kangxi full)',
  }),
  花: Object.freeze({
    radicalNumber: 140,
    radicalGlyph: '艸',
    radicalName: 'くさかんむり',
    radicalFormUsed: '艹',
    position: 'top',
    visualStrokes: 3,
    totalStrokes: 7,
    etymologyClass: 'kusakanmuri',
    lookalikeWarnings: [
      'Modern Jōyō 艹 uses 3 visual strokes (7 - 3 = 4 residual); traditional split-bar 艹 uses 4 strokes; Kangxi full 艸 is 6 strokes (naive 7 - 6 = 1 is wrong).',
    ],
    variantStrokeNotes: '艹 (3 strokes modern / 4 strokes traditional) vs 艸 (6 Kangxi strokes)',
  }),
  草: Object.freeze({
    radicalNumber: 140,
    radicalGlyph: '艸',
    radicalName: 'くさかんむり',
    radicalFormUsed: '艹',
    position: 'top',
    visualStrokes: 3,
    totalStrokes: 9,
    etymologyClass: 'kusakanmuri',
    lookalikeWarnings: [
      'Modern Jōyō 艹 uses 3 visual strokes (9 - 3 = 6 residual); traditional split-bar 艹 uses 4 strokes; Kangxi full 艸 is 6 strokes.',
    ],
    variantStrokeNotes: '艹 (3 strokes modern / 4 strokes traditional) vs 艸 (6 Kangxi strokes)',
  }),
  // Non-uniform 新字体 / 旧字体 fixtures
  為: Object.freeze({
    radicalNumber: 86,
    radicalGlyph: '火',
    radicalName: 'れっか',
    radicalFormUsed: '灬',
    position: 'bottom',
    visualStrokes: 4,
    totalStrokes: 9,
    etymologyClass: 'non-uniform-shinjitai',
    lookalikeWarnings: [
      'Shinjitai 為 (9 strokes, classical 火 #86 / nelson_c 丶 #3) differs by 3 strokes AND radical from kyūjitai 爲 (12 strokes, 爪 #87).',
    ],
    variantStrokeNotes: '為 (9 strokes, shinjitai) ↔ 爲 (12 strokes, kyūjitai)',
    crossListed: [
      Object.freeze({
        edition: 'nelson-classic',
        radicalNumber: 3,
        radicalGlyph: '丶',
        note: 'Classic Nelson files 為 under #3 丶.',
      }),
    ],
  }),
  爲: Object.freeze({
    radicalNumber: 87,
    radicalGlyph: '爪',
    radicalName: 'つめかんむり',
    radicalFormUsed: '爫',
    position: 'top',
    visualStrokes: 4,
    totalStrokes: 12,
    etymologyClass: 'non-uniform-kyujitai',
    lookalikeWarnings: [
      'Kyūjitai 爲 (12 strokes, 爪 #87) differs by +3 strokes and radical from shinjitai 為 (9 strokes, 火 #86).',
    ],
    variantStrokeNotes: '爲 (12 strokes, kyūjitai) ↔ 為 (9 strokes, shinjitai)',
  }),
  並: Object.freeze({
    radicalNumber: 1,
    radicalGlyph: '一',
    radicalName: 'いち',
    radicalFormUsed: '一',
    position: 'bottom',
    visualStrokes: 1,
    totalStrokes: 8,
    etymologyClass: 'non-uniform-shinjitai',
    lookalikeWarnings: [
      'Shinjitai 並 (8 strokes, classical 一 #1 / nelson_c 八 #12) differs by 2 strokes and radical from kyūjitai 竝 (10 strokes, 立 #117).',
    ],
    variantStrokeNotes: '並 (8 strokes, shinjitai) ↔ 竝 (10 strokes, kyūjitai)',
    crossListed: [
      Object.freeze({
        edition: 'nelson-classic',
        radicalNumber: 12,
        radicalGlyph: '八',
        note: 'Classic Nelson files 並 under #12 八.',
      }),
    ],
  }),
  竝: Object.freeze({
    radicalNumber: 117,
    radicalGlyph: '立',
    radicalName: 'たつ',
    radicalFormUsed: '立',
    position: 'left',
    visualStrokes: 5,
    totalStrokes: 10,
    etymologyClass: 'non-uniform-kyujitai',
    lookalikeWarnings: [
      'Kyūjitai 竝 (10 strokes, 立 #117) differs by +2 strokes and radical from shinjitai 並 (8 strokes, 一 #1).',
    ],
    variantStrokeNotes: '竝 (10 strokes, kyūjitai) ↔ 並 (8 strokes, shinjitai)',
  }),
  // Grounded in shipped parts-graph + SKIP codes: 毎 (2-2-4, 毋=4, residual 2) vs 每 (2-2-5, 母=5, residual 2)
  毎: Object.freeze({
    radicalNumber: 80,
    radicalGlyph: '毋',
    radicalName: 'なかれ',
    radicalFormUsed: '毋',
    position: 'bottom',
    visualStrokes: 4,
    totalStrokes: 6,
    etymologyClass: 'non-uniform-shinjitai',
    lookalikeWarnings: [
      'Shinjitai 毎 uses 4-stroke 毋 (SKIP 2-2-4, 6 total, residual 2) vs kyūjitai 每 using 5-stroke 母 (SKIP 2-2-5, 7 total, residual 2).',
    ],
    variantStrokeNotes: '毎 (6 strokes, 毋=4, residual 2) ↔ 每 (7 strokes, 母=5, residual 2)',
  }),
  每: Object.freeze({
    radicalNumber: 80,
    radicalGlyph: '毋',
    radicalName: 'なかれ',
    radicalFormUsed: '母',
    position: 'bottom',
    visualStrokes: 5,
    totalStrokes: 7,
    etymologyClass: 'non-uniform-kyujitai',
    lookalikeWarnings: [
      'Kyūjitai 每 uses 5-stroke 母 (SKIP 2-2-5, 7 total, residual 2) vs shinjitai 毎 using 4-stroke 毋 (SKIP 2-2-4, 6 total, residual 2).',
    ],
    variantStrokeNotes: '每 (7 strokes, 母=5, residual 2) ↔ 毎 (6 strokes, 毋=4, residual 2)',
  }),
  者: Object.freeze({
    radicalNumber: 125,
    radicalGlyph: '老',
    radicalName: 'おいかんむり',
    radicalFormUsed: '耂',
    position: 'top',
    visualStrokes: 4,
    totalStrokes: 8,
    etymologyClass: 'non-uniform-shinjitai',
    lookalikeWarnings: [
      'Shinjitai 者 (U+8005, 8 strokes, 耂 4 visual vs 老 #125 6 Kangxi → residual 4) is distinct from kyūjitai CJK Compatibility Ideograph 者 (U+FA5B, 9 strokes with dot).',
    ],
    variantStrokeNotes: '者 (8 strokes, U+8005) ↔ 者 (9 strokes, U+FA5B, extra dot)',
  }),
  者: Object.freeze({
    radicalNumber: 125,
    radicalGlyph: '老',
    radicalName: 'おいかんむり',
    radicalFormUsed: '耂',
    position: 'top',
    visualStrokes: 4,
    totalStrokes: 9,
    etymologyClass: 'cjk-compat-kyujitai',
    lookalikeWarnings: [
      'Kyūjitai CJK Compatibility Ideograph 者 (U+FA5B, 9 strokes with extra dot) must NEVER be collapsed into 者 (U+8005, 8 strokes) via NFC/NFKC.',
    ],
    variantStrokeNotes: '者 (9 strokes, U+FA5B) ↔ 者 (8 strokes, U+8005)',
  }),
  歩: Object.freeze({
    radicalNumber: 77,
    radicalGlyph: '止',
    radicalName: 'とめる',
    radicalFormUsed: '止',
    position: 'top',
    visualStrokes: 4,
    totalStrokes: 8,
    etymologyClass: 'reversed-shinjitai-more-strokes',
    lookalikeWarnings: [
      'Non-uniform reversed delta: shinjitai 歩 has 8 strokes (MORE than kyūjitai 步 which has 7 strokes!).',
    ],
    variantStrokeNotes: '歩 (8 strokes, shinjitai) ↔ 步 (7 strokes, kyūjitai — fewer strokes!)',
  }),
  步: Object.freeze({
    radicalNumber: 77,
    radicalGlyph: '止',
    radicalName: 'とめる',
    radicalFormUsed: '止',
    position: 'top',
    visualStrokes: 4,
    totalStrokes: 7,
    etymologyClass: 'reversed-kyujitai-fewer-strokes',
    lookalikeWarnings: [
      'Non-uniform reversed delta: kyūjitai 步 has 7 strokes (FEWER than shinjitai 歩 which has 8 strokes!).',
    ],
    variantStrokeNotes: '步 (7 strokes, kyūjitai) ↔ 歩 (8 strokes, shinjitai)',
  }),
  直: Object.freeze({
    radicalNumber: 109,
    radicalGlyph: '目',
    radicalName: 'め',
    radicalFormUsed: '目',
    position: 'inner',
    visualStrokes: 5,
    totalStrokes: 8,
    etymologyClass: 'traditional-l-stroke-note',
    lookalikeWarnings: [
      '8 strokes in both modern and traditional Japanese print, but differs in the bottom L-stroke (wrapping left+bottom around 目 vs traditional straight vertical+bottom horizontal); Classic Nelson cross-lists under 十 #24.',
    ],
    variantStrokeNotes:
      '直 (8 strokes; modern continuous L-stroke vs traditional straight vertical form)',
    crossListed: [
      Object.freeze({
        edition: 'nelson-classic',
        radicalNumber: 24,
        radicalGlyph: '十',
        note: 'Classic Nelson files 直 under top 十 (#24).',
      }),
    ],
  }),
  歳: Object.freeze({
    radicalNumber: 77,
    radicalGlyph: '止',
    radicalName: 'とめる',
    radicalFormUsed: '止',
    position: 'top',
    visualStrokes: 4,
    totalStrokes: 13,
    etymologyClass: 'non-uniform-zero-delta-shift',
    lookalikeWarnings: [
      'Shinjitai 歳 (13 strokes, 止 #77) has the SAME total stroke count as kyūjitai 歲 (13 strokes), despite internal component restructuring (止+戊+小 vs 步+戌).',
    ],
    variantStrokeNotes:
      '歳 (13 strokes, shinjitai) ↔ 歲 (13 strokes, kyūjitai — same stroke count, component/radical-form shift)',
  }),
  歲: Object.freeze({
    radicalNumber: 77,
    radicalGlyph: '止',
    radicalName: 'とめる',
    radicalFormUsed: '止',
    position: 'top',
    visualStrokes: 4,
    totalStrokes: 13,
    etymologyClass: 'non-uniform-zero-delta-shift',
    lookalikeWarnings: [
      'Kyūjitai 歲 (U+6B72, 13 strokes, 止 #77) shares 13 strokes with shinjitai 歳 (U+6B73) while reorganizing the lower components.',
    ],
    variantStrokeNotes: '歲 (13 strokes, kyūjitai) ↔ 歳 (13 strokes, shinjitai)',
  }),
});

// Standalone radical-form disambiguation lookup when caller passes a radical glyph directly
const KP_RADICAL_GLYPH_HINTS = Object.freeze({
  阝: Object.freeze({
    defaultHint: 'left',
    byPosition: Object.freeze({
      left: {
        radicalNumber: 170,
        radicalGlyph: '阜',
        radicalName: 'こざとへん',
        radicalFormUsed: '阝',
        position: 'left',
        visualStrokes: 3,
        lookalikeWarnings: [
          'Left 阝 is こざとへん (阜 #170, 3 visual / 8 Kangxi). Right 阝 is おおざと (邑 #163, 3 visual / 7 Kangxi).',
        ],
      },
      right: {
        radicalNumber: 163,
        radicalGlyph: '邑',
        radicalName: 'おおざと',
        radicalFormUsed: '阝',
        position: 'right',
        visualStrokes: 3,
        lookalikeWarnings: [
          'Right 阝 is おおざと (邑 #163, 3 visual / 7 Kangxi). Left 阝 is こざとへん (阜 #170, 3 visual / 8 Kangxi).',
        ],
      },
    }),
  }),
  '⻖': Object.freeze({
    defaultHint: 'left',
    byPosition: Object.freeze({
      left: {
        radicalNumber: 170,
        radicalGlyph: '阜',
        radicalName: 'こざとへん',
        radicalFormUsed: '⻖',
        position: 'left',
        visualStrokes: 3,
        lookalikeWarnings: ['Left ⻖ is こざとへん (阜 #170, 3 visual / 8 Kangxi).'],
      },
    }),
  }),
  '⻏': Object.freeze({
    defaultHint: 'right',
    byPosition: Object.freeze({
      right: {
        radicalNumber: 163,
        radicalGlyph: '邑',
        radicalName: 'おおざと',
        radicalFormUsed: '⻏',
        position: 'right',
        visualStrokes: 3,
        lookalikeWarnings: ['Right ⻏ is おおざと (邑 #163, 3 visual / 7 Kangxi).'],
      },
    }),
  }),
  '⻌': Object.freeze({
    defaultHint: 'wrap',
    byPosition: Object.freeze({
      wrap: {
        radicalNumber: 162,
        radicalGlyph: '辵',
        radicalName: 'しんにょう（1点・3画）',
        radicalFormUsed: '⻌',
        position: 'wrap',
        visualStrokes: 3,
        lookalikeWarnings: [
          '1-dot ⻌ is 3 visual strokes (modern Jōyō); 2-dot 辶 is 4 visual strokes; full Kangxi 辵 is 7 strokes.',
        ],
      },
    }),
  }),
  辶: Object.freeze({
    defaultHint: 'wrap',
    byPosition: Object.freeze({
      wrap: {
        radicalNumber: 162,
        radicalGlyph: '辵',
        radicalName: 'しんにょう（2点・4画）',
        radicalFormUsed: '辶',
        position: 'wrap',
        visualStrokes: 4,
        lookalikeWarnings: [
          '2-dot 辶 is 4 visual strokes (traditional); 1-dot ⻌ is 3 visual strokes; full Kangxi 辵 is 7 strokes.',
        ],
      },
    }),
  }),
  辵: Object.freeze({
    defaultHint: 'standalone',
    byPosition: Object.freeze({
      standalone: {
        radicalNumber: 162,
        radicalGlyph: '辵',
        radicalName: 'しんにょう（本字7画）',
        radicalFormUsed: '辵',
        position: 'standalone',
        visualStrokes: 7,
        lookalikeWarnings: [
          'Full Kangxi 辵 is 7 strokes; positional wrap uses ⻌ (3 strokes) or 辶 (4 strokes).',
        ],
      },
    }),
  }),
  艹: Object.freeze({
    defaultHint: 'top',
    byPosition: Object.freeze({
      top: {
        radicalNumber: 140,
        radicalGlyph: '艸',
        radicalName: 'くさかんむり',
        radicalFormUsed: '艹',
        position: 'top',
        visualStrokes: 3,
        lookalikeWarnings: [
          '艹 is 3 strokes in modern Jōyō, 4 strokes in traditional split-bar form, and 6 strokes as full Kangxi 艸.',
        ],
      },
      traditional: {
        radicalNumber: 140,
        radicalGlyph: '艸',
        radicalName: 'くさかんむり（旧4画）',
        radicalFormUsed: '艹',
        position: 'top',
        visualStrokes: 4,
        lookalikeWarnings: [
          'Traditional split-bar 艹 is 4 strokes (3 in modern Jōyō; 6 as full Kangxi 艸).',
        ],
      },
    }),
  }),
  艸: Object.freeze({
    defaultHint: 'standalone',
    byPosition: Object.freeze({
      standalone: {
        radicalNumber: 140,
        radicalGlyph: '艸',
        radicalName: 'くさ',
        radicalFormUsed: '艸',
        position: 'standalone',
        visualStrokes: 6,
        lookalikeWarnings: [
          'Full Kangxi 艸 is 6 strokes; positional top form 艹 is 3 (modern) or 4 (traditional).',
        ],
      },
    }),
  }),
  忄: Object.freeze({
    defaultHint: 'left',
    byPosition: Object.freeze({
      left: {
        radicalNumber: 61,
        radicalGlyph: '心',
        radicalName: 'りっしんべん',
        radicalFormUsed: '忄',
        position: 'left',
        visualStrokes: 3,
        lookalikeWarnings: ['Left 忄 is 3 visual strokes vs 4 Kangxi strokes for 心 #61.'],
      },
    }),
  }),
  扌: Object.freeze({
    defaultHint: 'left',
    byPosition: Object.freeze({
      left: {
        radicalNumber: 64,
        radicalGlyph: '手',
        radicalName: 'てへん',
        radicalFormUsed: '扌',
        position: 'left',
        visualStrokes: 3,
        lookalikeWarnings: ['Left 扌 is 3 visual strokes vs 4 Kangxi strokes for 手 #64.'],
      },
    }),
  }),
  氵: Object.freeze({
    defaultHint: 'left',
    byPosition: Object.freeze({
      left: {
        radicalNumber: 85,
        radicalGlyph: '水',
        radicalName: 'さんずい',
        radicalFormUsed: '氵',
        position: 'left',
        visualStrokes: 3,
        lookalikeWarnings: ['Left 氵 is 3 visual strokes vs 4 Kangxi strokes for 水 #85.'],
      },
    }),
  }),
  犭: Object.freeze({
    defaultHint: 'left',
    byPosition: Object.freeze({
      left: {
        radicalNumber: 94,
        radicalGlyph: '犬',
        radicalName: 'けものへん',
        radicalFormUsed: '犭',
        position: 'left',
        visualStrokes: 3,
        lookalikeWarnings: ['Left 犭 is 3 visual strokes vs 4 Kangxi strokes for 犬 #94.'],
      },
    }),
  }),
  礻: Object.freeze({
    defaultHint: 'left',
    byPosition: Object.freeze({
      left: {
        radicalNumber: 113,
        radicalGlyph: '示',
        radicalName: 'しめすへん',
        radicalFormUsed: '礻',
        position: 'left',
        visualStrokes: 4,
        lookalikeWarnings: [
          'Left 礻 (示 #113, 4 visual strokes) has ONE dot on the right — distinct from 衤 (衣 #145, 5 visual strokes).',
        ],
      },
    }),
  }),
  衤: Object.freeze({
    defaultHint: 'left',
    byPosition: Object.freeze({
      left: {
        radicalNumber: 145,
        radicalGlyph: '衣',
        radicalName: 'ころもへん',
        radicalFormUsed: '衤',
        position: 'left',
        visualStrokes: 5,
        lookalikeWarnings: [
          'Left 衤 (衣 #145, 5 visual strokes) has TWO short strokes on the right — distinct from 礻 (示 #113, 4 visual strokes).',
        ],
      },
    }),
  }),
  冖: Object.freeze({
    defaultHint: 'top',
    byPosition: Object.freeze({
      top: {
        radicalNumber: 14,
        radicalGlyph: '冖',
        radicalName: 'わかんむり',
        radicalFormUsed: '冖',
        position: 'top',
        visualStrokes: 2,
        lookalikeWarnings: ['冖 (#14, 2 strokes) vs 宀 (#40, 3 strokes) vs 穴 (#116, 5 strokes).'],
      },
    }),
  }),
  宀: Object.freeze({
    defaultHint: 'top',
    byPosition: Object.freeze({
      top: {
        radicalNumber: 40,
        radicalGlyph: '宀',
        radicalName: 'うかんむり',
        radicalFormUsed: '宀',
        position: 'top',
        visualStrokes: 3,
        lookalikeWarnings: ['宀 (#40, 3 strokes) vs 冖 (#14, 2 strokes) vs 穴 (#116, 5 strokes).'],
      },
    }),
  }),
  穴: Object.freeze({
    defaultHint: 'top',
    byPosition: Object.freeze({
      top: {
        radicalNumber: 116,
        radicalGlyph: '穴',
        radicalName: 'あなかんむり',
        radicalFormUsed: '穴',
        position: 'top',
        visualStrokes: 5,
        lookalikeWarnings: ['穴 (#116, 5 strokes) vs 冖 (#14, 2 strokes) vs 宀 (#40, 3 strokes).'],
      },
    }),
  }),
  囗: Object.freeze({
    defaultHint: 'enclosure',
    byPosition: Object.freeze({
      enclosure: {
        radicalNumber: 31,
        radicalGlyph: '囗',
        radicalName: 'くにがまえ',
        radicalFormUsed: '囗',
        position: 'enclosure',
        visualStrokes: 3,
        lookalikeWarnings: ['Enclosing 囗 (#31 くにがまえ), distinct from 口 (#30 くち).'],
      },
    }),
  }),
  口: Object.freeze({
    defaultHint: 'left',
    byPosition: Object.freeze({
      left: {
        radicalNumber: 30,
        radicalGlyph: '口',
        radicalName: 'くちへん',
        radicalFormUsed: '口',
        position: 'left',
        visualStrokes: 3,
        lookalikeWarnings: ['口 (#30 くち), distinct from enclosing 囗 (#31 くにがまえ).'],
      },
    }),
  }),
  '⺼': Object.freeze({
    defaultHint: 'left',
    byPosition: Object.freeze({
      left: {
        radicalNumber: 130,
        radicalGlyph: '肉',
        radicalName: 'にくづき',
        radicalFormUsed: '⺼',
        position: 'left',
        visualStrokes: 4,
        lookalikeWarnings: [
          'にくづき ⺼ (肉 #130, 4 visual vs 6 Kangxi strokes) — distinct from 月 (#74) and 舟 (#137).',
        ],
      },
    }),
  }),
  月: Object.freeze({
    defaultHint: 'tsuki',
    byPosition: Object.freeze({
      tsuki: {
        radicalNumber: 74,
        radicalGlyph: '月',
        radicalName: 'つきへん',
        radicalFormUsed: '月',
        position: 'left',
        visualStrokes: 4,
        lookalikeWarnings: [
          '月 (#74 つき/舟月, 4 strokes) vs 肉月 (#130 肉, 4 visual vs 6 Kangxi strokes).',
        ],
      },
      funazuki: {
        radicalNumber: 74,
        radicalGlyph: '月',
        radicalName: 'つきへん（舟月）',
        radicalFormUsed: '月',
        position: 'left',
        visualStrokes: 4,
        lookalikeWarnings: [
          '舟月 (月 #74, 4 strokes) derives from 舟 (#137) and is distinct from 肉月 (#130).',
        ],
      },
      nikuzuki: {
        radicalNumber: 130,
        radicalGlyph: '肉',
        radicalName: 'にくづき',
        radicalFormUsed: '月',
        position: 'left',
        visualStrokes: 4,
        lookalikeWarnings: ['にくづき (肉 #130) has 4 visual strokes vs 6 Kangxi strokes.'],
      },
    }),
  }),
  罒: Object.freeze({
    defaultHint: 'top',
    byPosition: Object.freeze({
      top: {
        radicalNumber: 122,
        radicalGlyph: '网',
        radicalName: 'あみがしら',
        radicalFormUsed: '罒',
        position: 'top',
        visualStrokes: 5,
        lookalikeWarnings: ['罒 (#122 网, 5 visual vs 6 Kangxi strokes).'],
      },
    }),
  }),
});

// ============================================================================
// Edition Metadata for DictionaryIndexEntry Construction
// ============================================================================

const KP_DICTIONARY_EDITIONS = Object.freeze({
  moro: { edition: 'morohashi', locatorSystem: 'moro', usesNelsonRadical: false },
  nelson_c: { edition: 'nelson-classic', locatorSystem: 'nelson_c', usesNelsonRadical: true },
  nelson_n: { edition: 'nelson-new', locatorSystem: 'nelson_n', usesNelsonRadical: false },
  halpern_kkld: {
    edition: 'halpern-kkld-1999',
    locatorSystem: 'halpern_kkld',
    usesNelsonRadical: false,
  },
  halpern_kkld_2ed: {
    edition: 'halpern-kkld-2013',
    locatorSystem: 'halpern_kkld_2ed',
    usesNelsonRadical: false,
  },
  halpern_njecd: {
    edition: 'halpern-njecd',
    locatorSystem: 'halpern_njecd',
    usesNelsonRadical: false,
  },
  halpern_kkd: { edition: 'halpern-kkd', locatorSystem: 'halpern_kkd', usesNelsonRadical: false },
  kodansha_compact: {
    edition: 'kodansha-compact',
    locatorSystem: 'kodansha_compact',
    usesNelsonRadical: false,
  },
  gakken: { edition: 'gakken', locatorSystem: 'gakken', usesNelsonRadical: false },
  heisig: { edition: 'heisig-rtk', locatorSystem: 'heisig', usesNelsonRadical: false },
  heisig6: { edition: 'heisig-rtk6', locatorSystem: 'heisig6', usesNelsonRadical: false },
  henshall: { edition: 'henshall', locatorSystem: 'henshall', usesNelsonRadical: false },
  henshall3: { edition: 'henshall-3ed', locatorSystem: 'henshall3', usesNelsonRadical: false },
  kanji_in_context: {
    edition: 'kanji-in-context',
    locatorSystem: 'kanji_in_context',
    usesNelsonRadical: false,
  },
  oneill_kk: {
    edition: 'oneill-essential-kanji',
    locatorSystem: 'oneill_kk',
    usesNelsonRadical: false,
  },
  oneill_names: {
    edition: 'oneill-japanese-names',
    locatorSystem: 'oneill_names',
    usesNelsonRadical: false,
  },
  sh_kk: { edition: 'spahn-hadamitzky-1ed', locatorSystem: 'sh_kk', usesNelsonRadical: false },
  sh_kk2: { edition: 'spahn-hadamitzky-2ed', locatorSystem: 'sh_kk2', usesNelsonRadical: false },
  crowley: { edition: 'crowley', locatorSystem: 'crowley', usesNelsonRadical: false },
  sakade: { edition: 'sakade', locatorSystem: 'sakade', usesNelsonRadical: false },
  jf_cards: {
    edition: 'japan-foundation-cards',
    locatorSystem: 'jf_cards',
    usesNelsonRadical: false,
  },
  tutt_cards: { edition: 'tuttle-cards', locatorSystem: 'tutt_cards', usesNelsonRadical: false },
  busy_people: {
    edition: 'japanese-for-busy-people',
    locatorSystem: 'busy_people',
    usesNelsonRadical: false,
  },
  maniette: { edition: 'maniette', locatorSystem: 'maniette', usesNelsonRadical: false },
});

// ============================================================================
// Pure Standalone Exported Functions
// ============================================================================

/**
 * Classify a single raw glyph surface into its structured `glyph_id` WITHOUT
 * applying NFC or NFKC normalization. Rejects multi-character strings, lone
 * surrogates, and lone/repeated variation selectors.
 */
export function buildGlyphIdentity(raw) {
  const parsed = kpParseRawGlyph(raw);
  let variantClass = 'standard';
  if (parsed.ivs !== null) {
    variantClass = 'ivs-variant';
  } else if (parsed.is_compatibility_ideograph) {
    variantClass = 'cjk-compatibility-ideograph';
  } else if (parsed.is_astral) {
    variantClass = 'astral-ideograph';
  } else if (kpOwns(KP_RADICAL_GLYPH_HINTS, parsed.raw_surface)) {
    variantClass = 'radical-positional-form';
  } else if (KP_RELATIONS_FROM.has(parsed.raw_surface)) {
    const firstRel = KP_RELATIONS_FROM.get(parsed.raw_surface)[0].relation;
    if (firstRel.startsWith('joyo2010')) variantClass = 'jis2004-joyo-variant';
    else if (firstRel.startsWith('kyujitai')) variantClass = 'kyujitai';
    else if (firstRel.startsWith('shinjitai')) variantClass = 'shinjitai';
    else if (firstRel.startsWith('radical-')) variantClass = 'radical-positional-form';
    else variantClass = 'orthographic-variant';
  }

  return {
    id: `glyph:${parsed.unicode_hex.join('+')}`,
    raw_surface: parsed.raw_surface,
    base_scalar: parsed.base_scalar,
    ivs: parsed.ivs,
    code_points: parsed.code_points,
    unicode_hex: parsed.unicode_hex,
    is_compatibility_ideograph: parsed.is_compatibility_ideograph,
    is_astral: parsed.is_astral,
    variant_class: variantClass,
  };
}

/**
 * Return explicit directed variant relations originating from `rawSurface`
 * (never inferred via Unicode NFC/NFKC normalization).
 */
export function getVariantRelations(rawSurface) {
  if (typeof rawSurface !== 'string' || rawSurface.length === 0) return [];
  const edges = KP_RELATIONS_FROM.get(rawSurface);
  if (!edges) return [];
  return edges.map((e) => ({ ...e }));
}

/**
 * Compute residual strokes honestly using the attested visual stroke count of
 * the positional radical form (NEVER naive `totalStrokes - kangxiRadicalStrokes`
 * when a shortened positional radical is used, and NEVER returning an impossible
 * negative residual!).
 */
export function computeResidualStrokes({
  totalStrokes,
  radicalNumber,
  radicalForm = null,
  variantStrokeCount = null,
  positionHint = null,
}) {
  if (!Number.isInteger(totalStrokes) || totalStrokes <= 0) {
    throw new TypeError(`totalStrokes must be a positive integer (got ${String(totalStrokes)})`);
  }
  const kangxiRadicalStrokes = getKangxiRadicalStrokes(radicalNumber);
  if (kangxiRadicalStrokes === null) {
    throw new RangeError(
      `radicalNumber must be an integer in 1..214 (got ${String(radicalNumber)})`,
    );
  }

  const posSpec = kpFindPositionalFormSpec(radicalNumber, radicalForm, positionHint);
  let visualRadicalStrokes;
  if (Number.isInteger(variantStrokeCount) && variantStrokeCount > 0) {
    visualRadicalStrokes = variantStrokeCount;
  } else if (posSpec) {
    visualRadicalStrokes = posSpec.visualStrokes;
  } else {
    visualRadicalStrokes = kangxiRadicalStrokes;
  }

  const rawResidual = totalStrokes - visualRadicalStrokes;
  const naiveKangxiDiff = totalStrokes - kangxiRadicalStrokes;
  let residualStrokes = rawResidual;
  let warning = null;

  if (rawResidual < 0) {
    // Never emit an impossible negative residual stroke count!
    residualStrokes = null;
    warning = `Visual/Kangxi radical stroke count (${visualRadicalStrokes}) exceeds totalStrokes (${totalStrokes}) for radical #${radicalNumber}; character uses a simplified or non-standard radical form so residual strokes cannot be computed by subtraction.`;
  } else if (visualRadicalStrokes !== kangxiRadicalStrokes) {
    const label = radicalForm || posSpec?.form || `#${radicalNumber}`;
    warning = `Shortened/variant radical form '${label}' (radical #${radicalNumber}) has ${visualRadicalStrokes} visual strokes, not Kangxi full ${kangxiRadicalStrokes}; attested residual is ${residualStrokes} (naive ${totalStrokes} - ${kangxiRadicalStrokes} = ${naiveKangxiDiff} is wrong).`;
  }

  return {
    residualStrokes,
    visualRadicalStrokes,
    kangxiRadicalStrokes,
    naiveKangxiDiff,
    warning,
  };
}

function kpGetRadicalRecord(radicalNumber, radicals214) {
  const fromData = radicals214 ? radicals214[String(radicalNumber)] : null;
  const core = KP_CORE_RADICAL_META[radicalNumber] || null;
  return {
    number: radicalNumber,
    glyph: fromData?.c || core?.glyph || '',
    varForm: fromData?.var || null,
    name: fromData?.name || core?.name || '',
    baseName: fromData?.base || core?.name || '',
    position: fromData?.posEn || core?.position || 'standalone',
    kangxiStrokes: getKangxiRadicalStrokes(radicalNumber),
  };
}

function kpParseSkipTriples(idxEntry) {
  const raw = idxEntry?.queryCodes?.skip;
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const code of raw) {
    if (typeof code !== 'string') continue;
    const parts = code.split('-');
    if (parts.length !== 3) continue;
    const pat = Number(parts[0]);
    const a = Number(parts[1]);
    const b = Number(parts[2]);
    if (Number.isInteger(pat) && Number.isInteger(a) && Number.isInteger(b)) {
      out.push({ pat, a, b });
    }
  }
  return out;
}

function kpInferPositionFromSkips(skips, visualStrokes, preferredPosition = null) {
  if (!Array.isArray(skips) || skips.length === 0 || !Number.isInteger(visualStrokes)) {
    return null;
  }
  const candidates = new Set();
  for (const s of skips) {
    if (s.pat === 1) {
      if (s.a === visualStrokes) candidates.add('left');
      if (s.b === visualStrokes) candidates.add('right');
    } else if (s.pat === 2) {
      if (s.a === visualStrokes) candidates.add('top');
      if (s.b === visualStrokes) candidates.add('bottom');
    } else if (s.pat === 3) {
      if (s.a === visualStrokes) candidates.add('enclosure');
    }
  }
  if (candidates.size === 1) return [...candidates][0];
  if (candidates.size > 1 && preferredPosition && candidates.has(preferredPosition)) {
    return preferredPosition;
  }
  return null;
}

function kpSkipCompatibleWithSpecPosition(skips, specPosition, visualStrokes) {
  if (!Array.isArray(skips) || skips.length === 0) return true;
  if (specPosition === 'left') return skips.some((s) => s.pat === 1 && s.a === visualStrokes);
  if (specPosition === 'right') return skips.some((s) => s.pat === 1 && s.b === visualStrokes);
  if (specPosition === 'top') return skips.some((s) => s.pat === 2 && s.a === visualStrokes);
  if (specPosition === 'bottom') return skips.some((s) => s.pat === 2 && s.b === visualStrokes);
  if (specPosition === 'enclosure' || specPosition === 'wrap') {
    return skips.some((s) => s.pat === 3 && s.a === visualStrokes);
  }
  return true;
}

/**
 * Character-evidence-driven positional radical form inference.
 *
 * Rules (ZERO blind guessing of shortened forms or positions!):
 *   1. If `raw === radRec.glyph` (standalone radical itself, e.g. 心, 手, 水, 示, 衣):
 *      return standalone full radical (`position: 'standalone'`, `visualStrokes: kangxiStrokes`).
 *   2. Match explicit positional variant glyphs (`RADICAL_POSITIONAL_FORMS`) whenever attested
 *      in `kanjiRow.parts` / `pgComponents` — including equal-stroke positional variants
 *      (`亻` #9, `刂` #18, `灬` #86) as well as shortened variants (`忄`, `扌`, `氵`, `犭`, `王`,
 *      `礻`, `衤`, `⻌`, `辶`, `艹`, `阝`, `月`/`⺼`, `罒`, `耂`) — deriving placement strictly
 *      from character-specific SKIP/structural evidence (never blindly stamping `left` onto
 *      bottom `月` in `胃`/`背`!).
 *   3. For shortened-variant radicals (`KP_SHORTENED_VARIANT_RADICALS`), if neither variant nor
 *      full form is attested by character-specific evidence, return `{ unknown: true }` so callers
 *      emit `null` residual + explicit warning instead of fabricating a wrong residual.
 *   4. For radicals without shortened positional variants, verify `totalStrokes >= kangxiStrokes`;
 *      derive placement from SKIP evidence or `null` when uncertain.
 */
function kpInferPositionalFormForKanji({
  raw,
  radicalNumber,
  totalStrokes,
  kanjiRow,
  radicals214,
  idxEntry,
  pgComponents = [],
}) {
  const radRec = kpGetRadicalRecord(radicalNumber, radicals214);
  const kangxiStrokes = radRec.kangxiStrokes;

  // 1. Standalone radical character itself (e.g., 心, 手, 水, 示, 衣, 肉, 玉, 艸, 辵, 阜, 邑)
  if (raw === radRec.glyph) {
    return {
      form: radRec.glyph,
      position: 'standalone',
      name: radRec.baseName || radRec.name,
      visualStrokes: kangxiStrokes,
      lookalikeWith: null,
      note: null,
      unknown: false,
    };
  }

  const kdParts = Array.isArray(kanjiRow?.parts) ? kanjiRow.parts : [];
  const pgSet = new Set(pgComponents);
  const kdSet = new Set(kdParts);
  const skips = kpParseSkipTriples(idxEntry);

  // 2a. Explicit positional variant glyph in kanji.json parts or parts-graph components
  //     (covers BOTH equal-stroke positional forms like 亻/刂/灬 AND shortened forms!).
  const variantSpecs = RADICAL_POSITIONAL_FORMS.filter(
    (spec) => spec.radicalNumber === radicalNumber && spec.form !== radRec.glyph,
  );
  for (const spec of variantSpecs) {
    if (spec.form === '月' && radicalNumber === 130) {
      if (
        (kdSet.has('月') || pgSet.has('月') || kdSet.has('⺼') || pgSet.has('⺼')) &&
        !pgSet.has('肉')
      ) {
        const inferredPos = kpInferPositionFromSkips(skips, spec.visualStrokes, null);
        return { ...spec, position: inferredPos, unknown: false };
      }
      continue;
    }
    if (kdSet.has(spec.form) || pgSet.has(spec.form)) {
      // For radical #162, kdParts uses '辶' generically for modern 1-dot 3-stroke shinnyō too;
      // check SKIP `3-3-*` vs `3-4-*` when available!
      if (radicalNumber === 162) {
        if (skips.some((s) => s.pat === 3 && s.a === 3)) {
          return { ...kpFindPositionalFormSpec(162, '⻌'), unknown: false };
        }
        if (skips.some((s) => s.pat === 3 && s.a === 4)) {
          return { ...kpFindPositionalFormSpec(162, '辶'), unknown: false };
        }
        return { ...kpFindPositionalFormSpec(162, '⻌'), unknown: false };
      }
      // For radical #140 艹, distinguish 3-stroke modern vs 4-stroke traditional via SKIP
      if (radicalNumber === 140 && spec.form === '艹') {
        if (
          skips.some((s) => s.pat === 2 && s.a === 4) &&
          !skips.some((s) => s.pat === 2 && s.a === 3)
        ) {
          return { ...spec, visualStrokes: 4, unknown: false };
        }
      }
      // For equal-stroke positional variants (亻 #9, 刂 #18, 灬 #86, etc.):
      // ONLY defer to the full canonical radical if KanjiVG explicitly attests the full
      // radical glyph AND whole-character SKIP disagrees with the variant's position
      // (e.g. 燃 = 火 + 然 has left 火 in pgComponents and SKIP 1-4-12, NOT bottom 灬).
      // Otherwise (e.g. 点/無/煎 with 灬, 前 with 刂, 似 with 亻), PRESERVE the attested positional form!
      if (
        !KP_SHORTENED_VARIANT_RADICALS.has(radicalNumber) &&
        pgSet.has(radRec.glyph) &&
        !kpSkipCompatibleWithSpecPosition(skips, spec.position, spec.visualStrokes)
      ) {
        continue;
      }
      const skipPos = kpInferPositionFromSkips(skips, spec.visualStrokes, spec.position);
      const finalPos =
        skipPos ??
        (spec.form === '灬' && skips.some((s) => s.pat === 2)
          ? 'bottom'
          : skips.length === 0
            ? spec.position
            : spec.position === 'wrap'
              ? 'wrap'
              : null);
      return { ...spec, position: finalPos, unknown: false };
    }
  }

  // 2. Radicals that have shortened positional variants: require explicit character evidence!
  if (KP_SHORTENED_VARIANT_RADICALS.has(radicalNumber)) {
    // 2b. Unambiguous SKIP positional evidence for shortened form (only if full radical is NOT a pgComponent)
    const fullInPg = pgSet.has(radRec.glyph);
    if (!fullInPg && skips.length > 0) {
      if (radicalNumber === 61 && skips.some((s) => s.pat === 1 && s.a === 3)) {
        return { ...kpFindPositionalFormSpec(61, '忄'), unknown: false };
      }
      if (radicalNumber === 64 && skips.some((s) => s.pat === 1 && s.a === 3)) {
        return { ...kpFindPositionalFormSpec(64, '扌'), unknown: false };
      }
      if (radicalNumber === 85 && skips.some((s) => s.pat === 1 && s.a === 3)) {
        return { ...kpFindPositionalFormSpec(85, '氵'), unknown: false };
      }
      if (radicalNumber === 94 && skips.some((s) => s.pat === 1 && s.a === 3)) {
        return { ...kpFindPositionalFormSpec(94, '犭'), unknown: false };
      }
      if (radicalNumber === 96 && skips.some((s) => s.pat === 1 && s.a === 4)) {
        return { ...kpFindPositionalFormSpec(96, '王'), unknown: false };
      }
      if (radicalNumber === 113 && skips.some((s) => s.pat === 1 && s.a === 4)) {
        return { ...kpFindPositionalFormSpec(113, '礻'), unknown: false };
      }
      if (radicalNumber === 122 && skips.some((s) => s.pat === 2 && s.a === 5)) {
        return { ...kpFindPositionalFormSpec(122, '罒'), unknown: false };
      }
      if (radicalNumber === 125 && skips.some((s) => s.pat === 2 && s.a === 4)) {
        return { ...kpFindPositionalFormSpec(125, '耂'), unknown: false };
      }
      if (radicalNumber === 130) {
        const skipPos130 = kpInferPositionFromSkips(skips, 4, null);
        if (skipPos130 === 'left' || skipPos130 === 'bottom') {
          return {
            ...kpFindPositionalFormSpec(130, '⺼'),
            position: skipPos130,
            unknown: false,
          };
        }
      }
      if (radicalNumber === 140) {
        if (skips.some((s) => s.pat === 2 && s.a === 3)) {
          return { ...kpFindPositionalFormSpec(140, '艹'), visualStrokes: 3, unknown: false };
        }
        if (skips.some((s) => s.pat === 2 && s.a === 4)) {
          return { ...kpFindPositionalFormSpec(140, '艹'), visualStrokes: 4, unknown: false };
        }
      }
      if (radicalNumber === 145 && skips.some((s) => s.pat === 1 && s.a === 5)) {
        return { ...kpFindPositionalFormSpec(145, '衤'), unknown: false };
      }
      if (radicalNumber === 162) {
        if (skips.some((s) => s.pat === 3 && s.a === 3)) {
          return { ...kpFindPositionalFormSpec(162, '⻌'), unknown: false };
        }
        if (skips.some((s) => s.pat === 3 && s.a === 4)) {
          return { ...kpFindPositionalFormSpec(162, '辶'), unknown: false };
        }
      }
      if (radicalNumber === 163 && skips.some((s) => s.pat === 1 && s.b === 3)) {
        return { ...kpFindPositionalFormSpec(163, '阝', 'right'), unknown: false };
      }
      if (radicalNumber === 170 && skips.some((s) => s.pat === 1 && s.a === 3)) {
        return { ...kpFindPositionalFormSpec(170, '阝', 'left'), unknown: false };
      }
    }

    // 2c. Explicit full-radical component evidence (e.g. 思 has 心, 掌 has 手, 氷 has 水, 祭 has 示, 袋/表 have 衣)
    if (
      (fullInPg || kdSet.has(radRec.glyph)) &&
      (totalStrokes == null || totalStrokes >= kangxiStrokes)
    ) {
      let inferredPosition = kpInferPositionFromSkips(skips, kangxiStrokes, null);
      if (!inferredPosition) {
        if (skips.some((s) => s.pat === 2)) {
          // e.g. 掌 (2-5-7 with bottom 手) vs 表 (2-4-4 split 衣)
          inferredPosition =
            radicalNumber === 145 && skips.some((s) => s.pat === 2 && s.b < kangxiStrokes)
              ? 'integrated'
              : 'bottom';
        } else {
          inferredPosition = 'integrated';
        }
      }
      return {
        form: radRec.glyph,
        position: inferredPosition,
        name: radRec.baseName || radRec.name,
        visualStrokes: kangxiStrokes,
        lookalikeWith: null,
        note: null,
        unknown: false,
      };
    }

    // 2d. No character-specific evidence distinguishes shortened vs full radical form → refuse to guess!
    return {
      form: null,
      position: null,
      name: radRec.name,
      visualStrokes: null,
      lookalikeWith: null,
      note: `Radical #${radicalNumber} (${radRec.glyph}) has shortened positional forms; character-specific positional evidence is required rather than guessing.`,
      unknown: true,
    };
  }

  // 3. Radicals without shortened positional variants
  if (totalStrokes != null && kangxiStrokes != null && totalStrokes < kangxiStrokes) {
    return {
      form: null,
      position: null,
      name: radRec.name,
      visualStrokes: null,
      lookalikeWith: null,
      note: `Total stroke count (${totalStrokes}) is less than Kangxi radical #${radicalNumber} (${radRec.glyph}, ${kangxiStrokes} strokes); character uses a simplified radical form.`,
      unknown: true,
    };
  }
  const directSpec = kpFindPositionalFormSpec(radicalNumber, radRec.glyph);
  const inferredPos = kpInferPositionFromSkips(
    skips,
    directSpec?.visualStrokes ?? kangxiStrokes,
    directSpec?.position || radRec.position || null,
  );
  return {
    form: directSpec?.form || radRec.glyph,
    position: inferredPos,
    name: directSpec?.name || radRec.name,
    visualStrokes: directSpec?.visualStrokes ?? kangxiStrokes,
    lookalikeWith: directSpec?.lookalikeWith || null,
    note: directSpec?.note || null,
    unknown: false,
  };
}

/**
 * Disambiguate positional & lookalike radicals and compute honest residual strokes
 * for a single kanji or ambiguous radical glyph.
 */
export function disambiguateRadical(kanjiOrForm, context = {}) {
  const {
    partsGraph = null,
    radicals214 = null,
    kanjiIndexes = null,
    kanjiData = null,
    positionHint = null,
    variantStrokeCount = null,
    pgComponents = null,
  } = context;

  const glyph = buildGlyphIdentity(kanjiOrForm);
  const raw = glyph.raw_surface;
  const base = glyph.base_scalar;

  const indexEntries =
    kanjiIndexes?.entries || (kanjiIndexes && !kanjiIndexes.schemaVersion ? kanjiIndexes : null);
  const idxEntry =
    indexEntries && kpOwns(indexEntries, raw)
      ? indexEntries[raw]
      : indexEntries && glyph.ivs && kpOwns(indexEntries, base)
        ? indexEntries[base]
        : null;
  const kMap = kanjiData?.kanji || (kanjiData && !kanjiData.pool ? kanjiData : null);
  const kanjiRow = kMap && kpOwns(kMap, raw) ? kMap[raw] : null;

  // 1. Curated disambiguation fixture (exact surface match — never NFC/NFKC!)
  if (kpOwns(KP_DISAMBIGUATION_FIXTURES, raw)) {
    const fx = KP_DISAMBIGUATION_FIXTURES[raw];
    const totalStrokes = idxEntry?.strokeCounts?.[0] ?? fx.totalStrokes;
    const visualOverride =
      Number.isInteger(variantStrokeCount) && variantStrokeCount > 0
        ? variantStrokeCount
        : fx.visualStrokes;
    const strokeCalc = computeResidualStrokes({
      totalStrokes,
      radicalNumber: fx.radicalNumber,
      radicalForm: fx.radicalFormUsed,
      variantStrokeCount: visualOverride,
      positionHint: positionHint || fx.position,
    });
    const crossListed = [...(fx.crossListed || [])];
    if (
      idxEntry?.radicals?.nelson_c &&
      idxEntry.radicals.nelson_c !== fx.radicalNumber &&
      !crossListed.some((c) => c.edition === 'nelson-classic')
    ) {
      const nRec = kpGetRadicalRecord(idxEntry.radicals.nelson_c, radicals214);
      crossListed.push({
        edition: 'nelson-classic',
        radicalNumber: idxEntry.radicals.nelson_c,
        radicalGlyph: nRec.glyph,
        note: `Classic Nelson cross-lists ${raw} under #${idxEntry.radicals.nelson_c} ${nRec.glyph}.`,
      });
    }

    return {
      raw_surface: raw,
      glyph_id: glyph,
      radical_number: fx.radicalNumber,
      radical_glyph: fx.radicalGlyph,
      radical_name: fx.radicalName,
      radical_form_used: fx.radicalFormUsed,
      position: fx.position,
      radical_visual_strokes: strokeCalc.visualRadicalStrokes,
      kangxi_radical_strokes: strokeCalc.kangxiRadicalStrokes,
      total_strokes: totalStrokes,
      residual_strokes: strokeCalc.residualStrokes,
      naive_kangxi_diff: strokeCalc.naiveKangxiDiff,
      residual_warning: strokeCalc.warning,
      etymology_class: fx.etymologyClass,
      lookalike_warnings: [...fx.lookalikeWarnings],
      cross_listed_radicals: crossListed,
      variant_stroke_notes: fx.variantStrokeNotes || null,
    };
  }

  // 2. Standalone ambiguous radical glyph (e.g. 阝, ⻌, 辶, 辵, 艹, 忄, 扌, 氵, 犭, 礻, 衤, 冖, 宀, 穴, 囗, 口, ⺼, 月, 罒)
  if (kpOwns(KP_RADICAL_GLYPH_HINTS, raw)) {
    const hintEntry = KP_RADICAL_GLYPH_HINTS[raw];
    const resolvedKey =
      positionHint && kpOwns(hintEntry.byPosition, positionHint)
        ? positionHint
        : hintEntry.defaultHint;
    const spec = hintEntry.byPosition[resolvedKey];
    const visual =
      Number.isInteger(variantStrokeCount) && variantStrokeCount > 0
        ? variantStrokeCount
        : spec.visualStrokes;
    const kangxiStrokes = getKangxiRadicalStrokes(spec.radicalNumber);
    return {
      raw_surface: raw,
      glyph_id: glyph,
      radical_number: spec.radicalNumber,
      radical_glyph: spec.radicalGlyph,
      radical_name: spec.radicalName,
      radical_form_used: spec.radicalFormUsed,
      position: spec.position,
      radical_visual_strokes: visual,
      kangxi_radical_strokes: kangxiStrokes,
      total_strokes: visual,
      residual_strokes: 0,
      naive_kangxi_diff: visual - kangxiStrokes,
      residual_warning:
        visual !== kangxiStrokes
          ? `Positional radical form '${spec.radicalFormUsed}' has ${visual} visual strokes vs ${kangxiStrokes} Kangxi strokes for #${spec.radicalNumber} ${spec.radicalGlyph}.`
          : null,
      etymology_class: resolvedKey,
      lookalike_warnings: [...spec.lookalikeWarnings],
      cross_listed_radicals: [],
      variant_stroke_notes: null,
    };
  }

  // 3. Evidence-driven data resolution from partsGraph / kanji-indexes.json / kanji.json / radicals214.json
  const radicalNumber = idxEntry?.radicals?.classical ?? kanjiRow?.rad ?? null;
  const totalStrokes = idxEntry?.strokeCounts?.[0] ?? kanjiRow?.st ?? null;
  if (radicalNumber == null) {
    return {
      raw_surface: raw,
      glyph_id: glyph,
      radical_number: null,
      radical_glyph: null,
      radical_name: null,
      radical_form_used: null,
      position: positionHint || null,
      radical_visual_strokes: null,
      kangxi_radical_strokes: null,
      total_strokes: totalStrokes,
      residual_strokes: null,
      naive_kangxi_diff: null,
      residual_warning: null,
      etymology_class: null,
      lookalike_warnings: [],
      cross_listed_radicals: [],
      variant_stroke_notes: null,
    };
  }

  let resolvedPgComponents = Array.isArray(pgComponents) ? pgComponents : [];
  if (
    resolvedPgComponents.length === 0 &&
    partsGraph &&
    Array.isArray(partsGraph.parts) &&
    Array.isArray(partsGraph.relations)
  ) {
    const part = partsGraph.parts.find((p) => p?.literal === raw);
    if (part) {
      const byId = new Map(partsGraph.parts.map((p) => [p.id, p.literal]));
      resolvedPgComponents = partsGraph.relations
        .filter((r) => r.from === part.id && r.kind === 'component')
        .map((r) => byId.get(r.to))
        .filter(Boolean);
    }
  }

  const radRec = kpGetRadicalRecord(radicalNumber, radicals214);
  const inferred = kpInferPositionalFormForKanji({
    raw,
    radicalNumber,
    totalStrokes,
    kanjiRow,
    radicals214,
    idxEntry,
    pgComponents: resolvedPgComponents,
  });

  const crossListed = [];
  if (idxEntry?.radicals?.nelson_c && idxEntry.radicals.nelson_c !== radicalNumber) {
    const nRec = kpGetRadicalRecord(idxEntry.radicals.nelson_c, radicals214);
    crossListed.push({
      edition: 'nelson-classic',
      radicalNumber: idxEntry.radicals.nelson_c,
      radicalGlyph: nRec.glyph,
      note: `Classic Nelson cross-lists ${raw} under #${idxEntry.radicals.nelson_c} ${nRec.glyph}.`,
    });
  }

  if (inferred.unknown && !(Number.isInteger(variantStrokeCount) && variantStrokeCount > 0)) {
    return {
      raw_surface: raw,
      glyph_id: glyph,
      radical_number: radicalNumber,
      radical_glyph: radRec.glyph,
      radical_name: radRec.name,
      radical_form_used: null,
      position: null,
      radical_visual_strokes: null,
      kangxi_radical_strokes: radRec.kangxiStrokes,
      total_strokes: totalStrokes,
      residual_strokes: null,
      naive_kangxi_diff: totalStrokes != null ? totalStrokes - radRec.kangxiStrokes : null,
      residual_warning: inferred.note,
      etymology_class: null,
      lookalike_warnings: [],
      cross_listed_radicals: crossListed,
      variant_stroke_notes: inferred.note,
    };
  }

  const visualOverride =
    Number.isInteger(variantStrokeCount) && variantStrokeCount > 0
      ? variantStrokeCount
      : inferred.visualStrokes;
  const strokeCalc =
    totalStrokes != null
      ? computeResidualStrokes({
          totalStrokes,
          radicalNumber,
          radicalForm: inferred.form || radRec.glyph,
          variantStrokeCount: visualOverride,
          positionHint: positionHint || inferred.position || radRec.position,
        })
      : {
          residualStrokes: null,
          visualRadicalStrokes: visualOverride ?? radRec.kangxiStrokes,
          kangxiRadicalStrokes: radRec.kangxiStrokes,
          naiveKangxiDiff: null,
          warning: null,
        };

  return {
    raw_surface: raw,
    glyph_id: glyph,
    radical_number: radicalNumber,
    radical_glyph: radRec.glyph,
    radical_name: inferred.name || radRec.name,
    radical_form_used: inferred.form || radRec.glyph,
    position: inferred.position ?? null,
    radical_visual_strokes: strokeCalc.visualRadicalStrokes,
    kangxi_radical_strokes: strokeCalc.kangxiRadicalStrokes,
    total_strokes: totalStrokes,
    residual_strokes: strokeCalc.residualStrokes,
    naive_kangxi_diff: strokeCalc.naiveKangxiDiff,
    residual_warning: strokeCalc.warning,
    etymology_class: null,
    lookalike_warnings: inferred.lookalikeWith
      ? [`Lookalike radical family: ${inferred.lookalikeWith.join(', ')}`]
      : [],
    cross_listed_radicals: crossListed,
    variant_stroke_notes: inferred.note || null,
  };
}

function kpFormatRefLocator(refVal) {
  if (typeof refVal === 'string') return refVal;
  if (refVal && typeof refVal === 'object' && !Array.isArray(refVal)) {
    const parts = [];
    if (refVal.volume != null) parts.push(`vol.${refVal.volume}`);
    if (refVal.page != null) parts.push(`p.${refVal.page}`);
    if (refVal.value != null) parts.push(`#${refVal.value}`);
    return parts.join(' ');
  }
  return '';
}

// ============================================================================
// Pure In-Memory Kanji Parts Index Factory
// ============================================================================

export function createKanjiPartsIndex({
  partsGraph = null,
  radicals214 = null,
  kanjiIndexes = null,
  kanjiStructure = null,
  kanjiData = null,
} = {}) {
  const indexEntries =
    kanjiIndexes?.entries || (kanjiIndexes && !kanjiIndexes.schemaVersion ? kanjiIndexes : null);
  const kMap = kanjiData?.kanji || (kanjiData && !kanjiData.pool ? kanjiData : null);
  const structChars = kanjiStructure?.characters || null;

  const partById = new Map();
  const partByLiteral = new Map();
  const relationsByFrom = new Map();
  const relationsByTo = new Map();
  const componentLiteralsByLiteral = new Map();

  if (partsGraph && Array.isArray(partsGraph.parts)) {
    for (const part of partsGraph.parts) {
      if (part?.id && !partById.has(part.id)) partById.set(part.id, part);
      if (part?.literal && !partByLiteral.has(part.literal)) partByLiteral.set(part.literal, part);
    }
  }
  if (partsGraph && Array.isArray(partsGraph.relations)) {
    for (const rel of partsGraph.relations) {
      if (!rel?.from || !rel?.to) continue;
      if (!relationsByFrom.has(rel.from)) relationsByFrom.set(rel.from, []);
      relationsByFrom.get(rel.from).push(rel);
      if (!relationsByTo.has(rel.to)) relationsByTo.set(rel.to, []);
      relationsByTo.get(rel.to).push(rel);
      if (rel.kind === 'component') {
        const fromLit = partById.get(rel.from)?.literal;
        const toLit = partById.get(rel.to)?.literal;
        if (fromLit && toLit) {
          if (!componentLiteralsByLiteral.has(fromLit)) componentLiteralsByLiteral.set(fromLit, []);
          componentLiteralsByLiteral.get(fromLit).push(toLit);
        }
      }
    }
  }

  function directEntryIdFor(surface) {
    if (partByLiteral.has(surface)) return partByLiteral.get(surface).id;
    if (indexEntries && kpOwns(indexEntries, surface)) {
      const parsed = kpParseRawGlyph(surface);
      return `kanjidic2:${parsed.unicode_hex.join('+')}`;
    }
    if (kMap && kpOwns(kMap, surface)) {
      const parsed = kpParseRawGlyph(surface);
      return `kanji:${parsed.unicode_hex.join('+')}`;
    }
    return null;
  }

  function boundDisambiguateRadical(kanjiOrForm, opts = {}) {
    const parsed = kpParseRawGlyph(kanjiOrForm);
    const pgComps = componentLiteralsByLiteral.get(parsed.raw_surface) || [];
    return disambiguateRadical(kanjiOrForm, {
      partsGraph,
      radicals214,
      kanjiIndexes,
      kanjiData,
      pgComponents: pgComps,
      ...opts,
    });
  }

  /**
   * Resolve all 4 identities for a raw single-glyph Unicode string WITHOUT blanket NFC/NFKC:
   *   1. raw_surface
   *   2. glyph_id
   *   3. entry_id (+ direct_entry_id + explicit resolution_path)
   *   4. dictionary_index_entries (edition-scoped records)
   */
  function resolveIdentity(rawSurface) {
    const glyph_id = buildGlyphIdentity(rawSurface);
    const raw = glyph_id.raw_surface;
    const resolution_path = [];

    const direct_entry_id = directEntryIdFor(raw);
    let entry_id = direct_entry_id;
    let resolved_surface = raw;

    if (entry_id !== null) {
      resolution_path.push({ step: 'direct', surface: raw, entry_id });
    } else {
      if (glyph_id.ivs !== null) {
        const baseHit = directEntryIdFor(glyph_id.base_scalar);
        if (baseHit !== null) {
          entry_id = baseHit;
          resolved_surface = glyph_id.base_scalar;
          resolution_path.push({
            step: 'ivs-base-lookup',
            from: raw,
            to: glyph_id.base_scalar,
            entry_id: baseHit,
            note: 'IVS sequence preserved in raw_surface and glyph_id; entry lookup used base scalar.',
          });
        }
      }
      if (entry_id === null) {
        const edges = getVariantRelations(glyph_id.base_scalar);
        for (const edge of edges) {
          const targetEntry = directEntryIdFor(edge.to);
          if (targetEntry !== null) {
            entry_id = targetEntry;
            resolved_surface = edge.to;
            resolution_path.push({
              step: 'directed-variant',
              from: edge.from,
              to: edge.to,
              relation: edge.relation,
              strokeDelta: edge.strokeDelta,
              note: edge.note,
              entry_id: targetEntry,
            });
            break;
          }
        }
      }
    }

    const variant_relations = getVariantRelations(raw);
    const dictionary_index_entries = getDictionaryIndexEntries(raw);

    return {
      raw_surface: raw,
      glyph_id,
      entry_id,
      direct_entry_id,
      resolved_surface,
      resolution_path,
      variant_relations,
      dictionary_index_entries,
    };
  }

  /**
   * Build edition-scoped `DictionaryIndexEntry` records directly from `kanji-indexes.json`
   * for the exact `character_form` (zero silent NFC/NFKC lookup, zero negative residuals,
   * preserves all `nelson_c` cross-listings and all array-valued locators).
   */
  function getDictionaryIndexEntries(rawSurface) {
    const glyph = buildGlyphIdentity(rawSurface);
    const raw = glyph.raw_surface;
    const idxEntry = indexEntries && kpOwns(indexEntries, raw) ? indexEntries[raw] : null;
    if (!idxEntry) return [];

    const disambig = boundDisambiguateRadical(raw);
    const classicalRad = idxEntry.radicals?.classical ?? disambig.radical_number;
    const nelsonRad = idxEntry.radicals?.nelson_c ?? null;
    const totalStrokes = idxEntry.strokeCounts?.[0] ?? disambig.total_strokes;
    const altStrokesNote =
      Array.isArray(idxEntry.strokeCounts) && idxEntry.strokeCounts.length > 1
        ? `Alternate attested stroke counts: ${idxEntry.strokeCounts.join(', ')}.`
        : '';

    const classicalConsistent =
      totalStrokes != null &&
      disambig.radical_visual_strokes != null &&
      disambig.residual_strokes != null &&
      totalStrokes === disambig.radical_visual_strokes + disambig.residual_strokes;
    const classicalVisual = classicalConsistent ? disambig.radical_visual_strokes : null;
    const classicalResidual = classicalConsistent ? disambig.residual_strokes : null;
    const classicalMismatchNote =
      !classicalConsistent &&
      totalStrokes != null &&
      disambig.radical_visual_strokes != null &&
      disambig.residual_strokes != null
        ? `Attested edition total strokes (${totalStrokes}) disagrees with visual radical form '${disambig.radical_form_used}' (${disambig.radical_visual_strokes} + ${disambig.residual_strokes}); residual left unresolved to preserve total === visual + residual.`
        : '';

    const entries = [];

    // Helper for computing cross-listed Nelson radical strokes/residual without ever emitting negative or inconsistent values
    const computeEditionRadicalMetrics = (editionRad, editionLabel) => {
      const altRec = kpGetRadicalRecord(editionRad, radicals214);
      const altInferred = kpInferPositionalFormForKanji({
        raw,
        radicalNumber: editionRad,
        totalStrokes,
        kanjiRow: kMap?.[raw],
        radicals214,
        idxEntry,
        pgComponents: componentLiteralsByLiteral.get(raw) || [],
      });
      const noteParts = [
        `Cross-listed in ${editionLabel} under radical #${editionRad} ${altRec.glyph} (classical is #${classicalRad}).`,
      ];
      if (altInferred.unknown || totalStrokes == null) {
        if (altInferred.note) noteParts.push(altInferred.note);
        return {
          radGlyph: altRec.glyph,
          radForm: altInferred.form,
          radVisual: null,
          residual: null,
          noteParts,
        };
      }
      const calc = computeResidualStrokes({
        totalStrokes,
        radicalNumber: editionRad,
        radicalForm: altInferred.form || altRec.glyph,
        variantStrokeCount: altInferred.visualStrokes,
      });
      if (calc.warning) noteParts.push(calc.warning);
      const consistent =
        calc.residualStrokes !== null &&
        calc.visualRadicalStrokes !== null &&
        totalStrokes === calc.visualRadicalStrokes + calc.residualStrokes;
      return {
        radGlyph: altRec.glyph,
        radForm: altInferred.form || altRec.glyph,
        radVisual: consistent ? calc.visualRadicalStrokes : null,
        residual: consistent ? calc.residualStrokes : null,
        noteParts,
      };
    };

    // 1. KANJIDIC2 classical radical entry
    if (classicalRad != null) {
      entries.push({
        character_form: raw,
        edition: 'kanjidic2-classical',
        radical_number: classicalRad,
        radical_glyph:
          disambig.radical_glyph || kpGetRadicalRecord(classicalRad, radicals214).glyph,
        radical_form_used: disambig.radical_form_used,
        radical_visual_strokes: classicalVisual,
        residual_strokes: classicalResidual,
        total_strokes: totalStrokes,
        cross_listed: false,
        locator:
          classicalResidual !== null ? `${classicalRad}.${classicalResidual}` : `${classicalRad}.?`,
        locator_system: 'kanjidic2_classical',
        notes:
          [disambig.residual_warning, classicalMismatchNote, altStrokesNote]
            .filter(Boolean)
            .join(' ') || null,
      });
    }

    // 2. Edition-scoped dictionary references from kanji-indexes.json (handling array-valued refs!)
    const dicRefs = idxEntry.dictionaryReferences || {};
    let emittedNelsonClassic = false;

    for (const [refKey, refVal] of Object.entries(dicRefs)) {
      const meta = KP_DICTIONARY_EDITIONS[refKey];
      if (!meta) continue;

      const editionRad = meta.usesNelsonRadical && nelsonRad != null ? nelsonRad : classicalRad;
      const crossListed = Boolean(
        meta.usesNelsonRadical && nelsonRad != null && nelsonRad !== classicalRad,
      );
      if (refKey === 'nelson_c') emittedNelsonClassic = true;

      let radGlyph = disambig.radical_glyph;
      let radForm = disambig.radical_form_used;
      let radVisual = classicalVisual;
      let residual = classicalResidual;
      const noteParts = [];

      if (crossListed && editionRad != null) {
        const metrics = computeEditionRadicalMetrics(editionRad, meta.edition);
        radGlyph = metrics.radGlyph;
        radForm = metrics.radForm;
        radVisual = metrics.radVisual;
        residual = metrics.residual;
        noteParts.push(...metrics.noteParts);
      } else if (classicalMismatchNote) {
        noteParts.push(classicalMismatchNote);
      }
      if (altStrokesNote) noteParts.push(altStrokesNote);

      const values = Array.isArray(refVal) ? refVal : [refVal];
      for (const singleVal of values) {
        const locator = kpFormatRefLocator(singleVal);
        if (!locator) continue;
        entries.push({
          character_form: raw,
          edition: meta.edition,
          radical_number: editionRad,
          radical_glyph: radGlyph,
          radical_form_used: radForm,
          radical_visual_strokes: radVisual,
          residual_strokes: residual,
          total_strokes: totalStrokes,
          cross_listed: crossListed,
          locator,
          locator_system: meta.locatorSystem,
          notes: noteParts.join(' ') || null,
        });
      }
    }

    // 2b. Preserve ALL nelson_c radical cross-listings even when dictionaryReferences.nelson_c locator is absent!
    if (!emittedNelsonClassic && nelsonRad != null && nelsonRad !== classicalRad) {
      const metrics = computeEditionRadicalMetrics(nelsonRad, 'nelson-classic');
      metrics.noteParts.push(
        'No Classic Nelson entry number recorded in KANJIDIC2; radical cross-listing preserved.',
      );
      if (altStrokesNote) metrics.noteParts.push(altStrokesNote);
      entries.push({
        character_form: raw,
        edition: 'nelson-classic',
        radical_number: nelsonRad,
        radical_glyph: metrics.radGlyph,
        radical_form_used: metrics.radForm,
        radical_visual_strokes: metrics.radVisual,
        residual_strokes: metrics.residual,
        total_strokes: totalStrokes,
        cross_listed: true,
        locator: null,
        locator_system: 'nelson_c',
        notes: metrics.noteParts.join(' '),
      });
    }

    // 3. Query codes (SKIP, SH desc, Four-Corner, De Roo)
    const qc = idxEntry.queryCodes || {};
    if (Array.isArray(qc.skip)) {
      const misclassNote =
        Array.isArray(qc.skipMisclassification) && qc.skipMisclassification.length > 0
          ? `SKIP misclassifications noted: ${qc.skipMisclassification.map((m) => `${m.code} (${m.misclass})`).join(', ')}.`
          : null;
      for (const code of qc.skip) {
        entries.push({
          character_form: raw,
          edition: 'halpern-skip',
          radical_number: classicalRad,
          radical_glyph: disambig.radical_glyph,
          radical_form_used: disambig.radical_form_used,
          radical_visual_strokes: classicalVisual,
          residual_strokes: classicalResidual,
          total_strokes: totalStrokes,
          cross_listed: false,
          locator: code,
          locator_system: 'skip',
          notes: [misclassNote, classicalMismatchNote].filter(Boolean).join(' ') || null,
        });
      }
    }
    for (const [qcKey, editionName] of [
      ['sh_desc', 'spahn-hadamitzky-desc'],
      ['four_corner', 'four-corner'],
      ['deroo', 'deroo'],
    ]) {
      const rawVal = qc[qcKey];
      if (!rawVal) continue;
      const values = Array.isArray(rawVal) ? rawVal : [rawVal];
      for (const val of values) {
        entries.push({
          character_form: raw,
          edition: editionName,
          radical_number: classicalRad,
          radical_glyph: disambig.radical_glyph,
          radical_form_used: disambig.radical_form_used,
          radical_visual_strokes: classicalVisual,
          residual_strokes: classicalResidual,
          total_strokes: totalStrokes,
          cross_listed: false,
          locator: String(val),
          locator_system: qcKey,
          notes: classicalMismatchNote || null,
        });
      }
    }

    return entries;
  }

  /**
   * Pure in-memory component/relation read across parts-graph, kanji-structure, and kanji.json.
   */
  function getComponents(rawSurface) {
    const identity = resolveIdentity(rawSurface);
    const raw = identity.raw_surface;

    const directPart = partByLiteral.get(raw) || null;
    const resolvedPart =
      directPart ||
      (identity.entry_id && partById.has(identity.entry_id)
        ? partById.get(identity.entry_id)
        : null);

    const outgoing = resolvedPart
      ? (relationsByFrom.get(resolvedPart.id) || []).map((rel) => {
          const target = partById.get(rel.to);
          return {
            kind: rel.kind,
            id: rel.to,
            literal: target?.literal || null,
            provenance: rel.provenance ? { ...rel.provenance } : null,
          };
        })
      : [];

    const incoming = resolvedPart
      ? (relationsByTo.get(resolvedPart.id) || []).map((rel) => {
          const source = partById.get(rel.from);
          return {
            kind: rel.kind,
            id: rel.from,
            literal: source?.literal || null,
            provenance: rel.provenance ? { ...rel.provenance } : null,
          };
        })
      : [];

    const structureRecord = structChars && kpOwns(structChars, raw) ? structChars[raw] : null;
    const kanjiRow = kMap && kpOwns(kMap, raw) ? kMap[raw] : null;

    return {
      raw_surface: raw,
      glyph_id: identity.glyph_id,
      entry_id: identity.entry_id,
      direct_entry_id: identity.direct_entry_id,
      resolution_path: identity.resolution_path,
      parts_graph_id: resolvedPart?.id || null,
      has_kanjivg_paths: Boolean(resolvedPart?.paths?.length),
      stroke_count_from_paths: resolvedPart?.paths?.length ?? null,
      components: outgoing.filter((r) => r.kind === 'component'),
      relations_out: outgoing,
      relations_in_count: incoming.length,
      structure_tree: structureRecord?.tree || structureRecord?.groups || null,
      kanji_parts: Array.isArray(kanjiRow?.parts) ? [...kanjiRow.parts] : [],
      provenance: resolvedPart?.provenance ? { ...resolvedPart.provenance } : null,
    };
  }

  /**
   * Combined inspection view returning all 4 separate identities + radical disambiguation + components.
   */
  function inspectKanji(rawSurface, opts = {}) {
    const identity = resolveIdentity(rawSurface);
    const radical = boundDisambiguateRadical(rawSurface, opts);
    const components = getComponents(rawSurface);
    return {
      raw_surface: identity.raw_surface,
      glyph_id: identity.glyph_id,
      entry_id: identity.entry_id,
      direct_entry_id: identity.direct_entry_id,
      resolution_path: identity.resolution_path,
      variant_relations: identity.variant_relations,
      radical,
      dictionary_index_entries: identity.dictionary_index_entries,
      components,
    };
  }

  return {
    resolveIdentity,
    inspectKanji,
    disambiguateRadical: boundDisambiguateRadical,
    getVariantRelations,
    getDictionaryIndexEntries,
    computeResidualStrokes,
    getComponents,
  };
}
