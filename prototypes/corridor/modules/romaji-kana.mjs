// Live Romaji -> Hiragana engine for Bunki (Living World & Kanji Poster)
// Supports Hepburn, Kunrei-shiki, double-consonant sokuon (っ), syllabic ん, and native Japanese IME passthrough.

const DIGRAPHS_3 = {
  sha: 'しゃ', shi: 'し', shu: 'しゅ', she: 'しぇ', sho: 'しょ',
  cha: 'ちゃ', chi: 'ち', chu: 'ちゅ', che: 'ちぇ', cho: 'ちょ',
  tsu: 'つ',
  kya: 'きゃ', kyu: 'きゅ', kyo: 'きょ',
  gya: 'ぎゃ', gyu: 'ぎゅ', gyo: 'ぎょ',
  sya: 'しゃ', syu: 'しゅ', syo: 'しょ',
  zya: 'じゃ', zyu: 'じゅ', zyo: 'じょ',
  jya: 'じゃ', jyu: 'じゅ', jyo: 'じょ',
  tya: 'ちゃ', tyu: 'ちゅ', tyo: 'ちょ',
  dya: 'ぢゃ', dyu: 'ぢゅ', dyo: 'ぢょ',
  nya: 'にゃ', nyu: 'にゅ', nyo: 'にょ',
  hya: 'ひゃ', hyu: 'ひゅ', hyo: 'ひょ',
  bya: 'びゃ', byu: 'びゅ', byo: 'びょ',
  pya: 'ぴゃ', pyu: 'ぴゅ', pyo: 'ぴょ',
  mya: 'みゃ', myu: 'みゅ', myo: 'みょ',
  rya: 'りゃ', ryu: 'りゅ', ryo: 'りょ',
  lts: '', xts: ''
};

const DIGRAPHS_4 = {
  ltsu: 'っ', xtsu: 'っ', ccha: 'っちゃ', cchi: 'っち', cchu: 'っちゅ', ccho: 'っちょ'
};

const DIGRAPHS_2 = {
  ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ',
  ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご',
  sa: 'さ', si: 'し', su: 'す', se: 'せ', so: 'そ',
  za: 'ざ', zi: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ',
  ja: 'じゃ', ji: 'じ', ju: 'じゅ', je: 'じぇ', jo: 'じょ',
  ta: 'た', ti: 'ち', tu: 'つ', te: 'て', to: 'と',
  da: 'だ', di: 'ぢ', du: 'づ', de: 'で', do: 'ど',
  na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の',
  ha: 'は', hi: 'ひ', hu: 'ふ', fu: 'ふ', he: 'へ', ho: 'ほ',
  ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ',
  pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ',
  ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も',
  ya: 'や', yu: 'ゆ', yo: 'よ',
  ra: 'ら', ri: 'り', ru: 'る', re: 'れ', ro: 'ろ',
  wa: 'わ', wi: 'ゐ', we: 'ゑ', wo: 'を',
  nn: 'ん', "n'": 'ん',
  xa: 'ぁ', xi: 'ぃ', xu: 'ぅ', xe: 'ぇ', xo: 'ぉ',
  la: 'ぁ', li: 'ぃ', lu: 'ぅ', le: 'ぇ', lo: 'ぉ',
  fa: 'ふぁ', fi: 'ふぃ', fe: 'ふぇ', fo: 'ふぉ'
};

const VOWELS = { a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お', '-': 'ー' };
const SOKUON_CONSONANTS = new Set(['k', 'g', 's', 'z', 'j', 't', 'd', 'c', 'h', 'f', 'b', 'p', 'm', 'r', 'w']);
const VOWEL_OR_Y = new Set(['a', 'i', 'u', 'e', 'o', 'y', 'n', "'"]);

/** Convert Katakana to Hiragana while keeping Hiragana and Latin characters intact. */
export function katakanaToHiragana(str) {
  return String(str || '').replace(/[\u30a1-\u30f6]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60)
  );
}

/**
 * Live incremental romaji -> hiragana converter.
 * Keeps incomplete trailing consonants (e.g. "sh", "n", "k") as Latin while typing so
 * live input never swallows characters prematurely. Pass `finalize = true` on submit
 * to convert trailing "n" -> "ん".
 */
export function romajiToHiragana(rawInput, { finalize = false } = {}) {
  const input = katakanaToHiragana(String(rawInput || '')).toLowerCase();
  let out = '';
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    // Pass non-ASCII characters (already Hiragana / Japanese IME) straight through
    if (ch.charCodeAt(0) > 127) {
      out += ch;
      i += 1;
      continue;
    }

    // 4-char sequences (ltsu, ccha...)
    if (i + 4 <= input.length) {
      const s4 = input.slice(i, i + 4);
      if (DIGRAPHS_4[s4]) {
        out += DIGRAPHS_4[s4];
        i += 4;
        continue;
      }
    }

    // Double consonant sokuon (kk, tt, pp, ss, cc, etc.), except nn
    if (i + 1 < input.length && ch === input[i + 1] && SOKUON_CONSONANTS.has(ch)) {
      out += 'っ';
      i += 1;
      continue;
    }

    // 'tch' -> っ + ch...
    if (ch === 't' && input.slice(i + 1, i + 3) === 'ch') {
      out += 'っ';
      i += 1;
      continue;
    }

    // Syllabic 'n'
    if (ch === 'n') {
      const next = input[i + 1];
      if (!next) {
        out += finalize ? 'ん' : 'n';
        i += 1;
        continue;
      }
      if (next === 'n' || next === "'") {
        out += 'ん';
        i += 2;
        continue;
      }
      if (!VOWEL_OR_Y.has(next) && /[a-z]/.test(next)) {
        out += 'ん';
        i += 1;
        continue;
      }
    }

    // 3-char sequences (sha, chi, tsu, kyo...)
    if (i + 3 <= input.length) {
      const s3 = input.slice(i, i + 3);
      if (DIGRAPHS_3[s3]) {
        out += DIGRAPHS_3[s3];
        i += 3;
        continue;
      }
    }

    // 2-char sequences (ka, shi, ja...)
    if (i + 2 <= input.length) {
      const s2 = input.slice(i, i + 2);
      if (DIGRAPHS_2[s2]) {
        out += DIGRAPHS_2[s2];
        i += 2;
        continue;
      }
    }

    // Single vowels
    if (VOWELS[ch]) {
      out += VOWELS[ch];
      i += 1;
      continue;
    }

    // Keep pending consonant or punctuation intact while typing
    out += ch;
    i += 1;
  }

  return out;
}

/** Normalize a learner's reading submission for exact comparison against target hiragana. */
export function normalizeReadingAnswer(input) {
  return romajiToHiragana(String(input || '').trim(), { finalize: true })
    .replace(/[\s・　。、\-ー]/g, (m) => (m === 'ー' ? 'ー' : ''))
    .trim();
}
