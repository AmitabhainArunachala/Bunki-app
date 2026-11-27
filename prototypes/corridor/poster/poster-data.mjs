// BUNKI Interactive Kanji Poster (漢字一覧表) — Data, Ordering, Color & Natural Query Engine
// Driven 100% by Bunki's live runtime corpus (D.kanji, D.radInfo / radicals214.json, D.dict, D.words, D.kanjiWords, S.srs)

import { kataToHira, FLAGSHIP_KANJI, FLAGSHIP_WORDS, radicalMeta } from '../living-world/lw-data.mjs';
import { romajiToHiragana } from '../sakai/engine/romaji-kana.mjs';

// 8 classical semantic realms matching Bunki's sky-world.js REALMS
export const RADICAL_REALMS = [
  { id: 'people', name: 'People & Body',  mark: '人', color: '#c44b6c', darkColor: '#f07896', rads: new Set('人儿女子父毋老士臣氏己自身尸肉骨血歹疒足止走立尢癶夂夊舛頁首面目見耳鼻髟齒舌'.split('')) },
  { id: 'mind',   name: 'Speech & Heart', mark: '言', color: '#c7831b', darkColor: '#f2be5c', rads: new Set('口欠言曰音文心示鬼卜'.split('')) },
  { id: 'hand',   name: 'Hand & Action',  mark: '手', color: '#b5562c', darkColor: '#f08b5e', rads: new Set('手又寸廾爪勹支攵聿力'.split('')) },
  { id: 'nature', name: 'Water, Earth & Sky', mark: '水', color: '#1b7a8c', darkColor: '#48c6db', rads: new Set('水冫巛雨气風火土田山石厂阜谷穴金玉日月夕白赤靑青黃黄黑黒玄色'.split('')) },
  { id: 'life',   name: 'Plants & Animals', mark: '木', color: '#2b7d4b', darkColor: '#58c982', rads: new Set('生木片竹艸牛羊馬犬豕鹿虍鼠鳥隹飛羽魚貝虫角彐毛皮'.split('')) },
  { id: 'craft',  name: 'Thread & Food',  mark: '糸', color: '#7848ad', darkColor: '#b78ef0', rads: new Set('革糸幺麻巾衣疋禾米麥麦豆食酉甘辛香鹵鬯'.split('')) },
  { id: 'house',  name: 'Houses, Tools & Roads', mark: '宀', color: '#2e5ca8', darkColor: '#6ca4f5', rads: new Set('皿缶瓦臼斗匕工用耒网鼓卩斤刀弓矢弋戈矛殳宀冖襾亠广戶戸門囗冂匸凵几車舟行彳辵廴方邑里'.split('')) },
  { id: 'marks',  name: 'Numbers & Marks', mark: '一', color: '#5c6674', darkColor: '#9aa8bc', rads: new Set('一二八十丨丶丿乙亅厶彡小大長高比齊斉非无而釆入至干辰艮'.split('')) },
];

export const SCHOOL_GRADES = [
  { id: 'g1', kr: 1, short: 'G1', label: 'Grade 1', ja: '小1', color: '#c0392b', darkColor: '#f27263' },
  { id: 'g2', kr: 2, short: 'G2', label: 'Grade 2', ja: '小2', color: '#c46c19', darkColor: '#f29f4b' },
  { id: 'g3', kr: 3, short: 'G3', label: 'Grade 3', ja: '小3', color: '#9a7e15', darkColor: '#e5c74c' },
  { id: 'g4', kr: 4, short: 'G4', label: 'Grade 4', ja: '小4', color: '#277a4b', darkColor: '#55c785' },
  { id: 'g5', kr: 5, short: 'G5', label: 'Grade 5', ja: '小5', color: '#1a758a', darkColor: '#4bc0db' },
  { id: 'g6', kr: 6, short: 'G6', label: 'Grade 6', ja: '小6', color: '#2b549c', darkColor: '#6d9cf0' },
  { id: 'sec', kr: 7, short: 'Sec', label: 'Secondary (Jōyō)', ja: '中学', color: '#614a8c', darkColor: '#a68ce0' },
  { id: 'ext', kr: 11, short: '1級+', label: 'Beyond Jōyō (Pre-1 / 1)', ja: '準1・1級', color: '#7a5260', darkColor: '#c98da2' },
];

export const KANKEN_LEVELS = [
  { id: '10級', short: '10級', label: 'Kanken 10', sub: 'Grade 1', color: '#c0392b', darkColor: '#f27263' },
  { id: '9級',  short: '9級',  label: 'Kanken 9',  sub: 'Grade 2', color: '#c95c1e', darkColor: '#f58f50' },
  { id: '8級',  short: '8級',  label: 'Kanken 8',  sub: 'Grade 3', color: '#b57b14', darkColor: '#ebb54b' },
  { id: '7級',  short: '7級',  label: 'Kanken 7',  sub: 'Grade 4', color: '#68821d', darkColor: '#a6c949' },
  { id: '6級',  short: '6級',  label: 'Kanken 6',  sub: 'Grade 5', color: '#237d4f', darkColor: '#52cc8b' },
  { id: '5級',  short: '5級',  label: 'Kanken 5',  sub: 'Grade 6', color: '#17798a', darkColor: '#48c4db' },
  { id: '4級',  short: '4級',  label: 'Kanken 4',  sub: 'Mid School', color: '#2362a6', darkColor: '#5e9ef0' },
  { id: '3級',  short: '3級',  label: 'Kanken 3',  sub: 'Mid School', color: '#3b4e9c', darkColor: '#7a8ff0' },
  { id: '準2級', short: '準2', label: 'Kanken Pre-2', sub: 'High School', color: '#5f449c', darkColor: '#a084eb' },
  { id: '2級',  short: '2級',  label: 'Kanken 2',  sub: 'All Jōyō', color: '#7e3c8f', darkColor: '#c47ad6' },
  { id: '準1級', short: '準1', label: 'Kanken Pre-1', sub: 'Advanced', color: '#9c366b', darkColor: '#e072ac' },
  { id: '1級',  short: '1級',  label: 'Kanken 1',  sub: 'Master', color: '#8a233c', darkColor: '#de5b7b' },
];

export const JLPT_LEVELS = [
  { id: 'N5', short: 'N5', label: 'JLPT N5', sub: 'Foundations', color: '#c45b1a', darkColor: '#f59856' },
  { id: 'N4', short: 'N4', label: 'JLPT N4', sub: 'Basic',       color: '#9c7c14', darkColor: '#e6c34e' },
  { id: 'N3', short: 'N3', label: 'JLPT N3', sub: 'Everyday',    color: '#257d4e', darkColor: '#54cc8a' },
  { id: 'N2', short: 'N2', label: 'JLPT N2', sub: 'Fluent Core', color: '#2362a6', darkColor: '#66a3f2' },
  { id: 'N1', short: 'N1', label: 'JLPT N1', sub: 'Mastery',     color: '#6e459e', darkColor: '#b085eb' },
];

// Real FSRS-6 Memory Confidence Tiers
export const SRS_TIERS = [
  { id: 'due',      label: 'Due Now',  short: 'Due',      color: '#c43226', darkColor: '#f5695b', desc: 'Ready for review today' },
  { id: 'learning', label: 'Learning', short: 'Learning', color: '#c47a14', darkColor: '#f2b149', desc: 'Newly added or early reps' },
  { id: 'growing',  label: 'Growing',  short: 'Growing',  color: '#20639e', darkColor: '#5ba4eb', desc: 'Building multi-day stability' },
  { id: 'mastered', label: 'Strong',   short: 'Strong',   color: '#1d7d4d', darkColor: '#4cc989', desc: 'High FSRS confidence (≥ 21d)' },
  { id: 'unseen',   label: 'Unseen',   short: 'Unseen',   color: '#9c9689', darkColor: '#56647a', desc: 'Not yet in your SRS schedule' },
];

// Common English glosses for frequent Kangxi radicals (fallback if radMeta doesn't list)
const RAD_ENGLISH = {
  1: 'one', 2: 'line', 4: 'slash', 6: 'hook', 7: 'two', 8: 'lid', 9: 'person', 10: 'legs',
  12: 'eight', 14: 'cover', 15: 'ice', 16: 'table', 18: 'knife / sword', 19: 'power', 20: 'wrap',
  21: 'spoon', 22: 'box', 24: 'ten', 26: 'seal', 27: 'cliff', 29: 'right hand', 30: 'mouth',
  31: 'enclosure', 32: 'earth / soil', 33: 'scholar', 36: 'evening', 37: 'big', 38: 'woman',
  39: 'child', 40: 'roof', 41: 'inch / thumb', 42: 'small', 44: 'corpse / body', 46: 'mountain',
  47: 'river', 48: 'craft / work', 49: 'self', 50: 'cloth', 51: 'dry', 53: 'shelter', 54: 'stride',
  57: 'bow', 59: 'hair / pattern', 60: 'step', 61: 'heart / mind', 62: 'halberd', 63: 'door',
  64: 'hand', 66: 'strike / action', 67: 'writing', 69: 'axe', 70: 'direction', 72: 'sun / day',
  73: 'say', 74: 'moon / flesh', 75: 'tree / wood', 76: 'lack / yawn', 77: 'stop', 78: 'death',
  79: 'weapon', 80: 'mother', 82: 'fur', 84: 'air / spirit', 85: 'water', 86: 'fire', 87: 'claw',
  89: 'mix', 93: 'cow', 94: 'dog / beast', 96: 'jewel / king', 100: 'life', 101: 'use',
  102: 'rice field', 104: 'sickness', 106: 'white', 107: 'skin', 108: 'dish', 109: 'eye',
  111: 'arrow', 112: 'stone', 113: 'spirit / altar', 115: 'grain', 116: 'cave / hole', 117: 'stand',
  118: 'bamboo', 119: 'rice', 120: 'thread / silk', 122: 'net', 123: 'sheep', 124: 'feather',
  125: 'old', 128: 'ear', 130: 'flesh / meat', 131: 'minister', 132: 'self', 133: 'arrive',
  135: 'tongue', 137: 'boat', 140: 'grass / plant', 141: 'tiger', 142: 'insect', 143: 'blood',
  144: 'go', 145: 'clothing', 146: 'west / cover', 147: 'see', 148: 'horn', 149: 'speech / word',
  151: 'bean', 152: 'pig', 154: 'shell / money', 155: 'red', 156: 'run', 157: 'foot', 158: 'body',
  159: 'vehicle / car', 160: 'spicy', 162: 'walk / road', 163: 'village (right 阝)', 164: 'sake / jar',
  166: 'village', 167: 'metal / gold', 168: 'long', 169: 'gate', 170: 'mound / hill (left 阝)',
  172: 'short bird', 173: 'rain', 174: 'blue / green', 175: 'wrong', 176: 'face', 177: 'leather',
  180: 'sound', 181: 'head / page', 182: 'wind', 183: 'fly', 184: 'food / eat', 185: 'neck / head',
  186: 'fragrance', 187: 'horse', 188: 'bone', 189: 'tall', 195: 'fish', 196: 'bird', 198: 'deer',
  199: 'wheat', 200: 'hemp', 201: 'yellow', 203: 'black', 211: 'tooth', 212: 'dragon',
};

// Hiragana -> Romaji helper so typing "tehen", "sanzui", "ninben", "gonben", "risshinben" matches radicals214.json directly!
const HIRA_TO_ROMA = {
  きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo', しゃ: 'sha', しゅ: 'shu', しょ: 'sho',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho', にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
  ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo', みゃ: 'mya', みゅ: 'myu', みょ: 'myo',
  りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo', ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  じゃ: 'ja', じゅ: 'ju', じょ: 'jo', びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
  ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', を: 'wo', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'di', づ: 'zu', で: 'de', ど: 'do',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ー: '',
};

function hiraToRomaji(str) {
  const s = kataToHira(String(str || ''));
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === 'っ' && i + 1 < s.length) {
      const next = HIRA_TO_ROMA[s.slice(i + 1, i + 3)] || HIRA_TO_ROMA[s[i + 1]] || '';
      if (next) out += next[0];
      continue;
    }
    const two = HIRA_TO_ROMA[s.slice(i, i + 2)];
    if (two != null) { out += two; i++; continue; }
    out += HIRA_TO_ROMA[s[i]] ?? s[i];
  }
  return out;
}

function normalizeKanken(kk) {
  if (!kk) return '';
  if (kk === '1/準1級') return '1級';
  return kk;
}

function gradeMetaFor(kr, kk) {
  if (kr >= 1 && kr <= 6) return SCHOOL_GRADES[kr - 1];
  if ((kr >= 7 && kr <= 10) || ['4級', '3級', '準2級', '2級'].includes(kk)) return SCHOOL_GRADES[6];
  return SCHOOL_GRADES[7];
}

function kankenMetaFor(kk) {
  const norm = normalizeKanken(kk);
  return KANKEN_LEVELS.find((x) => x.id === norm) || KANKEN_LEVELS[KANKEN_LEVELS.length - 1];
}

function realmForRadicalChar(ch) {
  for (const r of RADICAL_REALMS) {
    if (r.rads.has(ch)) return r;
  }
  return RADICAL_REALMS[RADICAL_REALMS.length - 1];
}

export function buildPosterData(host) {
  const rawKanji = host.getAllKanji?.() || {};
  const radInfo = host.getRadInfo?.() || {};
  const wordsMap = host.getAllWords?.() || {};

  // Pre-compute cleanest JLPT level per kanji from Bunki's graded D.words!
  const bestJlptNum = new Map(); // char -> highest JLPT number (5 = N5 easiest .. 1 = N1 hardest)
  for (const rec of Object.values(wordsMap)) {
    if (!rec?.jlpt) continue;
    const lv = typeof rec.jlpt === 'number' ? rec.jlpt : Number(String(rec.jlpt).replace(/\D/g, ''));
    if (!lv || lv < 1 || lv > 5) continue;
    const chars = rec.k && rec.k.length ? rec.k : [...(rec.w || '')];
    for (const c of chars) {
      if (!rawKanji[c]) continue;
      const cur = bestJlptNum.get(c) || 0;
      if (lv > cur) bestJlptNum.set(c, lv);
    }
  }

  // Build searchable 214 Radical Directory directly from radicals214.json!
  const radicalsByNum = new Map();
  for (const [key, r] of Object.entries(radInfo)) {
    const num = Number(r.n ?? key);
    if (!num) continue;
    const ch = r.c || '';
    const v = r.var || '';
    const jaName = r.name || r.base || '';
    const jaBase = r.base || '';
    const romaName = hiraToRomaji(jaName);
    const romaBase = hiraToRomaji(jaBase);
    const en = RAD_ENGLISH[num] || radicalMeta(v || ch)?.name?.toLowerCase() || '';
    const realm = realmForRadicalChar(ch);
    radicalsByNum.set(num, {
      num,
      char: ch,
      variant: v,
      displayChar: v || ch,
      jaName,
      jaBase,
      romaName,
      romaBase,
      en,
      pos: r.pos || '',
      posEn: r.posEn || '',
      realm,
      count: 0,
      joyoCount: 0,
      searchBlob: `${ch} ${v} ${jaName} ${jaBase} ${romaName} ${romaBase} ${en}`.toLowerCase(),
    });
  }

  // Build complete Kanji items (all 2,582, tagging Joyo vs Beyond-Joyo cleanly!)
  const items = [];
  const byChar = new Map();
  const byPart = new Map();

  for (const [ch, rec] of Object.entries(rawKanji)) {
    if (!rec || [...ch].length !== 1) continue;
    const kr = typeof rec.kr === 'number' ? rec.kr : 0;
    const kkRaw = rec.kk || '';
    const kk = normalizeKanken(kkRaw);
    const isJoyo = (kr >= 1 && kr <= 10) || ['10級', '9級', '8級', '7級', '6級', '5級', '4級', '3級', '準2級', '2級'].includes(kk);
    const hasKanken = Boolean(kk && kk !== '配当外');
    // Skip obscure entries with neither meaning nor Kanken grade
    if (!rec.m && !hasKanken) continue;

    const radNum = typeof rec.rad === 'number' ? rec.rad : 0;
    const radObj = radicalsByNum.get(radNum) || {
      num: 0, char: '?', variant: '', displayChar: '?', jaName: '', jaBase: '',
      romaName: '', romaBase: '', en: '', realm: RADICAL_REALMS[RADICAL_REALMS.length - 1], searchBlob: '',
    };
    if (radicalsByNum.has(radNum)) {
      radObj.count += 1;
      if (isJoyo) radObj.joyoCount += 1;
    }

    const gradeMeta = gradeMetaFor(kr, kk);
    const kankenMeta = kankenMetaFor(kk);
    const kankenRank = KANKEN_LEVELS.findIndex((x) => x.id === kankenMeta.id);

    // Infer JLPT cleanly from real Bunki words first, then school grade fallback
    let jNum = bestJlptNum.get(ch) || 0;
    if (!jNum) {
      if (kr === 1) jNum = 5;
      else if (kr === 2) jNum = 4;
      else if (kr <= 4) jNum = 3;
      else if (kr <= 6) jNum = 2;
      else jNum = 1;
    }
    const jlpt = `N${jNum}`;
    const jlptMeta = JLPT_LEVELS.find((x) => x.id === jlpt) || JLPT_LEVELS[4];

    const onArr = (Array.isArray(rec.on) ? rec.on : []).map(kataToHira);
    const kunArr = (Array.isArray(rec.kun) ? rec.kun : []).map((x) => String(x).replace(/\./g, ''));
    const preferOn = onArr.length > 0 && (kr >= 3 || !kunArr.length || kunArr[0].length > 3);
    const reading = (preferOn ? onArr[0] : kunArr[0]) || onArr[0] || kunArr[0] || '';
    const meaning = rec.m ? String(rec.m).split(/[;,]/)[0].trim() : '—';
    const parts = Array.isArray(rec.parts) ? rec.parts.filter((p) => p && p !== ch) : [];
    const wordCount = host.getWordCount?.(ch) || 0;
    const isFlagship = Boolean(FLAGSHIP_KANJI[ch]);
    const flagshipWord = FLAGSHIP_KANJI[ch]?.primaryWord || '';

    // Main Kanji frequency score (lower = more fundamental everyday kanji)
    const mainScore = (isJoyo ? 0 : 10000) + (kr >= 1 && kr <= 6 ? kr * 120 : 900) - Math.min(wordCount, 200) * 2.2 + (rec.st || 12);

    const item = {
      char: ch,
      meaning,
      fullMeaning: rec.m || '',
      on: onArr,
      kun: kunArr,
      reading,
      strokes: typeof rec.st === 'number' ? rec.st : 12,
      kr,
      kk,
      kkRaw,
      isJoyo,
      gradeId: gradeMeta.id,
      gradeMeta,
      kankenMeta,
      kankenRank: kankenRank >= 0 ? kankenRank : 99,
      jlpt,
      jlptNum: jNum,
      jlptMeta,
      radNum,
      radObj,
      realm: radObj.realm,
      parts,
      wordCount,
      mainScore,
      isFlagship,
      flagshipWord,
      // Live FSRS-6 confidence fields populated by syncSrs()
      srsTier: 'unseen',
      srsTierMeta: SRS_TIERS[4],
      srsScore: 0, // 0..100 confidence
      srsDetail: 'Not yet in SRS',
      srsDays: 0,
      srsReps: 0,
      searchBlob: `${ch} ${meaning.toLowerCase()} ${(rec.m || '').toLowerCase()} ${onArr.join(' ')} ${kunArr.join(' ')} ${radObj.searchBlob} ${parts.join(' ')} ${jlpt.toLowerCase()} ${kk.toLowerCase()} ${flagshipWord}`,
    };

    items.push(item);
    byChar.set(ch, item);
    for (const p of parts) {
      if (!byPart.has(p)) byPart.set(p, []);
      byPart.get(p).push(item);
    }
  }

  // Sort default canonical order (School Grade -> Kanken -> Radical -> Strokes)
  items.sort((a, b) => a.kankenRank - b.kankenRank || a.radNum - b.radNum || a.strokes - b.strokes || a.char.codePointAt(0) - b.char.codePointAt(0));

  const radicalList = [...radicalsByNum.values()]
    .filter((r) => r.count > 0)
    .sort((a, b) => b.joyoCount - a.joyoCount || a.num - b.num);

  // Sync live FSRS-6 confidence across all 2,582 kanji from Bunki's real S.srs + keptState!
  function syncSrs() {
    const now = Date.now();
    const counts = { total: 0, known: 0, due: 0, learning: 0, growing: 0, mastered: 0, unseen: 0 };
    const tierById = Object.fromEntries(SRS_TIERS.map((t) => [t.id, t]));

    for (const it of items) {
      const kRec = host.getSrsRec?.('kanji', it.char) || null;
      const kept = Boolean(host.isKept?.('kanji', it.char));
      let wRec = null;
      if (!kRec) {
        const ws = host.getWordsForKanji?.(it.char, 6) || [];
        for (const w of ws) {
          const hit = host.getSrsRec?.('word', w.word);
          if (hit) { wRec = hit; break; }
        }
      }
      const rec = kRec || wRec;
      if (rec || kept) {
        const dueAt = rec?.due ? new Date(rec.due).getTime() : 0;
        const isDue = Boolean(dueAt && dueAt <= now);
        const days = Math.round(rec?.scheduled_days || rec?.stability || 0);
        const reps = rec?.reps || (kept ? 1 : 0);
        const stability = Number(rec?.stability || days || 0);

        let tierId = 'learning';
        let score = 28;
        let detail = kept && !rec ? 'Saved in Review (ready to study)' : `Learning · ${reps} rep${reps === 1 ? '' : 's'}`;
        if (isDue) {
          tierId = 'due';
          score = Math.min(70, 25 + Math.round(Math.min(stability, 20) * 2));
          detail = `Due for review now (${reps} rep${reps === 1 ? '' : 's'})`;
        } else if (days >= 21 || stability >= 21) {
          tierId = 'mastered';
          score = Math.min(100, 82 + Math.round(Math.min(days, 90) * 0.2));
          detail = `Strong memory · next in ${days}d`;
        } else if (days >= 4 || stability >= 4) {
          tierId = 'growing';
          score = Math.min(80, 48 + Math.round(days * 1.5));
          detail = `Growing · next in ${days}d`;
        }

        it.srsTier = tierId;
        it.srsTierMeta = tierById[tierId];
        it.srsScore = score;
        it.srsDays = days;
        it.srsReps = reps;
        it.srsDetail = detail;
        counts.known += 1;
        counts[tierId] += 1;
      } else {
        it.srsTier = 'unseen';
        it.srsTierMeta = tierById.unseen;
        it.srsScore = 0;
        it.srsDays = 0;
        it.srsReps = 0;
        it.srsDetail = 'Not yet in SRS';
        counts.unseen += 1;
      }
      counts.total += 1;
    }
    return counts;
  }

  // Group & order a list of kanji items cleanly for the chosen remix!
  function groupItems(list, orderBy) {
    const groups = [];
    const byKey = new Map();
    const push = (id, title, sub, itemsArr, sortKey = 0, filterSpec = null) => {
      if (!byKey.has(id)) {
        const g = { id, title, sub, items: [], sortKey, filterSpec };
        byKey.set(id, g);
        groups.push(g);
      }
      byKey.get(id).items.push(itemsArr);
    };

    if (orderBy === 'grade') {
      const orderIdx = Object.fromEntries(SCHOOL_GRADES.map((g, i) => [g.id, i]));
      for (const it of list) {
        const gm = it.gradeMeta;
        push(gm.id, `${gm.label} · ${gm.ja}`, '', it, orderIdx[gm.id], { type: 'grade', value: gm.id, label: `${gm.label} (${gm.ja})` });
      }
      groups.sort((a, b) => a.sortKey - b.sortKey);
      for (const g of groups) g.items.sort((a, b) => a.radNum - b.radNum || a.strokes - b.strokes);
    } else if (orderBy === 'kanken') {
      for (const it of list) {
        const km = it.kankenMeta;
        push(km.id, `${km.label} · ${km.id}`, km.sub, it, it.kankenRank, { type: 'kanken', value: km.id, label: `${km.label} (${km.id})` });
      }
      groups.sort((a, b) => a.sortKey - b.sortKey);
      for (const g of groups) g.items.sort((a, b) => a.radNum - b.radNum || a.strokes - b.strokes);
    } else if (orderBy === 'radical') {
      const realmIdx = Object.fromEntries(RADICAL_REALMS.map((r, i) => [r.id, i]));
      for (const it of list) {
        const r = it.radObj;
        const title = `${r.displayChar}${r.variant && r.variant !== r.char ? ` (${r.char})` : ''} ${r.jaName || r.jaBase}`;
        const sub = r.en ? `${r.en} · ${r.realm.name}` : r.realm.name;
        const sk = (realmIdx[r.realm.id] ?? 9) * 1000 + r.num;
        push(`rad:${r.num}`, title, sub, it, sk, { type: 'radical', value: r.num, label: `${r.displayChar} ${r.jaName || r.en}` });
      }
      groups.sort((a, b) => a.sortKey - b.sortKey);
      for (const g of groups) g.items.sort((a, b) => a.strokes - b.strokes || a.kankenRank - b.kankenRank);
    } else if (orderBy === 'jlpt') {
      const ord = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };
      for (const it of list) {
        const jm = it.jlptMeta;
        push(jm.id, `${jm.label}`, jm.sub, it, ord[jm.id] ?? 9, { type: 'jlpt', value: jm.id, label: jm.label });
      }
      groups.sort((a, b) => a.sortKey - b.sortKey);
      for (const g of groups) g.items.sort((a, b) => a.mainScore - b.mainScore);
    } else if (orderBy === 'strokes') {
      for (const it of list) {
        const st = it.strokes;
        push(`st:${st}`, `${st} Stroke${st === 1 ? '' : 's'}`, `${st}画`, it, st, { type: 'strokes', value: st, label: `${st} strokes` });
      }
      groups.sort((a, b) => a.sortKey - b.sortKey);
      for (const g of groups) g.items.sort((a, b) => a.kankenRank - b.kankenRank || a.radNum - b.radNum);
    } else {
      // 'main' — Main Everyday Kanji / Core Frequency
      const sorted = [...list].sort((a, b) => a.mainScore - b.mainScore);
      const bands = [
        { id: 'core1', title: 'Core 300 · Everyday Essentials', sub: 'Highest-frequency kanji across Japanese', slice: [0, 300] },
        { id: 'core2', title: 'Essential 301 – 800', sub: 'Core elementary & daily reading', slice: [300, 800] },
        { id: 'core3', title: 'Fluent 801 – 1,500', sub: 'News, books & conversation', slice: [800, 1500] },
        { id: 'core4', title: 'Full Jōyō & Beyond (1,501+)', sub: 'Complete mastery set', slice: [1500, 9999] },
      ];
      for (const b of bands) {
        const chunk = sorted.slice(b.slice[0], b.slice[1]);
        if (chunk.length) groups.push({ id: b.id, title: b.title, sub: b.sub, items: chunk, sortKey: b.slice[0], filterSpec: null });
      }
    }
    return groups;
  }

  // Smart natural-language parser & autocomplete for the typeable bar!
  // Recognizes: "grade 1", "g1", "小1", "kanken 1", "kanken pre-1", "1級", "tehen", "てへん", "扌",
  // "sanzui", "ninben", "gonben", "n5", "srs", "due", "mastered", "part:青", "kanjo", "情", etc.
  function suggestQueries(rawInput) {
    const q = String(rawInput || '').trim().toLowerCase();
    if (!q) return [];
    const hira = kataToHira(q);
    const romaHira = /^[a-z'\-\s]+$/.test(q) ? romajiToHiragana(q).replace(/\s+/g, '') : '';
    const out = [];
    const seen = new Set();
    const add = (key, entry) => { if (!seen.has(key)) { seen.add(key); out.push(entry); } };

    // 1) School Grades ("grade 1", "g1", "小1", "secondary", "elementary")
    const gMatch = /^(?:grade|g|小)\s*([1-6])$/.exec(q);
    if (gMatch) {
      const gm = SCHOOL_GRADES[Number(gMatch[1]) - 1];
      add(`grade:${gm.id}`, { kind: 'filter', type: 'grade', value: gm.id, title: `${gm.label} (${gm.ja})`, badge: 'Grade', count: items.filter((x) => x.gradeId === gm.id).length });
    }
    for (const gm of SCHOOL_GRADES) {
      if (gm.label.toLowerCase().includes(q) || gm.ja.includes(q) || gm.id === q) {
        add(`grade:${gm.id}`, { kind: 'filter', type: 'grade', value: gm.id, title: `${gm.label} (${gm.ja})`, badge: 'Grade', count: items.filter((x) => x.gradeId === gm.id).length });
      }
    }

    // 2) Kanken Levels ("kanken 1", "kanken pre-1", "kanken 10", "1級", "準1級")
    const kkClean = q.replace(/\s+/g, ' ');
    const kkPre = /^(?:kanken|漢検|kk)?\s*(?:pre[- ]?|jun[- ]?|準)\s*([12])(?:級)?$/.exec(kkClean);
    if (kkPre) {
      const id = `準${kkPre[1]}級`;
      const km = kankenMetaFor(id);
      add(`kanken:${id}`, { kind: 'filter', type: 'kanken', value: id, title: `${km.label} (${id})`, badge: 'Kanken', count: items.filter((x) => x.kk === id).length });
    }
    const kkNum = /^(?:kanken|漢検|kk)\s*([1-9]|10)(?:級)?$/.exec(kkClean) || /^([1-9]|10)級$/.exec(kkClean);
    if (kkNum) {
      const id = `${kkNum[1]}級`;
      const km = kankenMetaFor(id);
      add(`kanken:${id}`, { kind: 'filter', type: 'kanken', value: id, title: `${km.label} (${id})`, badge: 'Kanken', count: items.filter((x) => x.kk === id).length });
    }
    if (q.startsWith('kank') || q.startsWith('漢検')) {
      for (const km of KANKEN_LEVELS) {
        add(`kanken:${km.id}`, { kind: 'filter', type: 'kanken', value: km.id, title: `${km.label} (${km.id})`, badge: 'Kanken', count: items.filter((x) => x.kk === km.id).length });
      }
    }

    // 3) JLPT Levels
    for (const jm of JLPT_LEVELS) {
      if (jm.id.toLowerCase() === q || jm.label.toLowerCase().includes(q)) {
        add(`jlpt:${jm.id}`, { kind: 'filter', type: 'jlpt', value: jm.id, title: `${jm.label} · ${jm.sub}`, badge: 'JLPT', count: items.filter((x) => x.jlpt === jm.id).length });
      }
    }

    // 4) SRS Confidence filters ("srs", "known", "due", "learning", "growing", "mastered", "strong")
    if ('srs known review studied'.includes(q) && q.length >= 2) {
      add('srs:known', { kind: 'filter', type: 'srs', value: 'known', title: 'All Kanji Known by SRS', badge: 'SRS', count: items.filter((x) => x.srsTier !== 'unseen').length });
    }
    for (const st of SRS_TIERS) {
      if (st.id.includes(q) || st.label.toLowerCase().includes(q)) {
        add(`srs:${st.id}`, { kind: 'filter', type: 'srs', value: st.id, title: `SRS · ${st.label}`, badge: 'SRS', count: items.filter((x) => x.srsTier === st.id).length });
      }
    }

    // 5) Radicals by romaji ("tehen", "sanzui", "ninben"), hiragana ("てへん"), English ("hand"), or glyph ("扌", "手")!
    for (const r of radicalList) {
      const exact = r.char === q || r.variant === q || r.romaName === q || r.romaBase === q || r.jaName === hira || r.jaBase === hira || r.en === q;
      const partial = !exact && (
        (q.length >= 2 && (r.romaName.includes(q) || r.romaBase.includes(q) || r.en.includes(q) || r.jaName.includes(hira)))
        || (romaHira.length >= 2 && (r.jaName.includes(romaHira) || r.jaBase.includes(romaHira)))
      );
      if (exact || partial) {
        add(`rad:${r.num}`, {
          kind: 'filter',
          type: 'radical',
          value: r.num,
          title: `${r.displayChar}${r.variant && r.variant !== r.char ? ` / ${r.char}` : ''}  ${r.jaName || r.jaBase}${r.en ? ` · ${r.en}` : ''}`,
          badge: 'Radical',
          count: r.count,
          priority: exact ? 0 : 1,
        });
      }
    }

    // 6) Component / Part filter ("part:青" or single kanji that appears as a part in >= 3 kanji)
    const partMatch = /^part[:\s]+(.)$/.exec(q);
    const partChar = partMatch ? partMatch[1] : ([...q].length === 1 && byPart.has(q) ? q : '');
    if (partChar && (byPart.get(partChar)?.length || 0) >= 2) {
      const cnt = byPart.get(partChar).length;
      add(`part:${partChar}`, { kind: 'filter', type: 'part', value: partChar, title: `Contains component 「${partChar}」`, badge: 'Part', count: cnt });
    }

    // 7) Direct Kanji / Flagship Word / Meaning / Reading matches
    for (const [w, spec] of Object.entries(FLAGSHIP_WORDS)) {
      const kanaMatch = romaHira && (spec.reading.includes(romaHira) || spec.reading.includes(`${romaHira}う`));
      if (w.includes(q) || spec.reading.includes(hira) || kanaMatch || (spec.meaning || '').toLowerCase().includes(q)) {
        const it = byChar.get(spec.primaryKanji);
        if (it) add(`kanji:${it.char}`, { kind: 'kanji', item: it, title: `${it.char} · ${it.meaning} (${w} ${spec.reading})`, badge: it.gradeMeta.short });
      }
    }
    for (const it of items) {
      if (out.length >= 16) break;
      const exact = it.char === q || it.meaning.toLowerCase() === q || it.on.includes(hira) || it.kun.includes(hira) || (romaHira && (it.on.includes(romaHira) || it.kun.includes(romaHira)));
      if (exact) {
        add(`kanji:${it.char}`, { kind: 'kanji', item: it, title: `${it.char} · ${it.meaning} (${it.reading || '—'})`, badge: it.gradeMeta.short });
      }
    }
    if (out.length < 12 && q.length >= 2) {
      for (const it of items) {
        if (out.length >= 14) break;
        if (it.searchBlob.includes(q) || (romaHira && it.searchBlob.includes(romaHira))) {
          add(`kanji:${it.char}`, { kind: 'kanji', item: it, title: `${it.char} · ${it.meaning} (${it.reading || '—'})`, badge: it.gradeMeta.short });
        }
      }
    }

    return out.slice(0, 14);
  }

  function matchesFilter(it, filter) {
    if (!filter || filter.type === 'all') return true;
    if (filter.type === 'grade') return it.gradeId === filter.value;
    if (filter.type === 'kanken') return it.kk === filter.value;
    if (filter.type === 'jlpt') return it.jlpt === filter.value;
    if (filter.type === 'radical') return it.radNum === Number(filter.value);
    if (filter.type === 'realm') return it.realm.id === filter.value;
    if (filter.type === 'part') return it.char === filter.value || it.parts.includes(filter.value);
    if (filter.type === 'strokes') return it.strokes === Number(filter.value);
    if (filter.type === 'srs') {
      if (filter.value === 'known') return it.srsTier !== 'unseen';
      return it.srsTier === filter.value;
    }
    if (filter.type === 'text') {
      const q = String(filter.value || '').trim().toLowerCase();
      if (!q) return true;
      const romaHira = /^[a-z'\-\s]+$/.test(q) ? romajiToHiragana(q).replace(/\s+/g, '') : '';
      return it.searchBlob.includes(q) || (romaHira && it.searchBlob.includes(romaHira));
    }
    return true;
  }

  function colorFor(it, colorBy, isDark = false) {
    const key = isDark ? 'darkColor' : 'color';
    if (colorBy === 'mono') return null;
    if (colorBy === 'srs') return it.srsTierMeta[key];
    if (colorBy === 'grade') return it.gradeMeta[key];
    if (colorBy === 'kanken') return it.kankenMeta[key];
    if (colorBy === 'jlpt') return it.jlptMeta[key];
    if (colorBy === 'realm') return it.realm[key];
    return null;
  }

  const initialSrs = syncSrs();
  const joyoCount = items.filter((x) => x.isJoyo).length;

  return {
    items,
    joyoCount,
    totalCount: items.length,
    byChar,
    byPart,
    radicalsByNum,
    radicalList,
    srsCounts: initialSrs,
    syncSrs,
    groupItems,
    suggestQueries,
    matchesFilter,
    colorFor,
  };
}
