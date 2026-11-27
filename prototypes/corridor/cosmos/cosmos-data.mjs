// BUNKI Cosmos (宇宙) — Live Corpus & 3D Spatial Layout Engine
// Synthesizes all 2,136+ Joyo kanji directly from Bunki's real runtime data (D.kanji, D.radInfo, D.dict, D.kanjiWords, S.srs)
// into 3 rich, live-morphing 3D architectures:
//   1. GALAXY       — 8 Luminous Japanese Mineral Realms in a 3D spiral cosmos
//   2. KYOTO TOWER  — 4-Sided Illuminated 3D Kyoto Kanji Museum Monument (B&W <-> Color+Scale Shockwave)
//   3. MY SKY       — Gamified FSRS-6 Memory Constellation (Mastered Gold, Due Ember, N5->N1 Horizon)

import { radicalMeta, kataToHira, FLAGSHIP_KANJI, FLAGSHIP_WORDS } from '../living-world/lw-data.mjs';
import { romajiToHiragana } from '../sakai/engine/romaji-kana.mjs';

export const REALMS = [
  { id: 'water',  name: 'Water & Flow',    kanji: '水', color: '#38c7d8', rgb: [0.22, 0.78, 0.85], rads: new Set(['水', '氵', '雨', '冫', '魚', '舟']) },
  { id: 'heart',  name: 'Heart & Spirit',  kanji: '心', color: '#f05a7e', rgb: [0.94, 0.35, 0.49], rads: new Set(['心', '忄', '示', '礻', '鬼', '血']) },
  { id: 'speech', name: 'Voice & Thought', kanji: '言', color: '#f3c15b', rgb: [0.95, 0.76, 0.36], rads: new Set(['言', '口', '耳', '音', '目', '見', '頁', '舌']) },
  { id: 'nature', name: 'Wood & Earth',    kanji: '木', color: '#53c87a', rgb: [0.33, 0.78, 0.48], rads: new Set(['木', '艹', '艸', '竹', '山', '土', '石', '田', '禾', '米', '虫', '鳥', '馬', '犬', '犭']) },
  { id: 'light',  name: 'Sun, Fire & Sky', kanji: '日', color: '#ff9642', rgb: [1.00, 0.59, 0.26], rads: new Set(['日', '火', '灬', '月', '白', '光', '青', '風', '気']) },
  { id: 'human',  name: 'People & Craft',  kanji: '人', color: '#e678b8', rgb: [0.90, 0.47, 0.72], rads: new Set(['人', '亻', '女', '子', '手', '扌', '力', '父', '老', '身', '肉', '立']) },
  { id: 'weave',  name: 'Thread & Metal',  kanji: '糸', color: '#b48bff', rgb: [0.71, 0.55, 1.00], rads: new Set(['糸', '金', '衣', '衤', '巾', '貝', '玉', '王', '刀', '刂', '戈', '弓', '斤', '皿']) },
  { id: 'path',   name: 'Gates & Roads',   kanji: '門', color: '#6ca8ff', rgb: [0.42, 0.66, 1.00], rads: new Set(['門', '辶', '辵', '彳', '足', '車', '宀', '广', '尸', '戸', '阜', '阝', '邑', '囗', '行', '走']) },
];

// Grade / JLPT mineral-glass colors for the Kyoto Tower color shockwave
export const LEVEL_COLORS = {
  N5: { label: 'N5', name: 'Beginner',     hex: '#ffd36b', rgb: [1.00, 0.83, 0.42], towerScale: 1.95 },
  N4: { label: 'N4', name: 'Foundations',  hex: '#ff9452', rgb: [1.00, 0.58, 0.32], towerScale: 1.62 },
  N3: { label: 'N3', name: 'Everyday',     hex: '#f2668b', rgb: [0.95, 0.40, 0.55], towerScale: 1.36 },
  N2: { label: 'N2', name: 'Fluent Core',  hex: '#a985ff', rgb: [0.66, 0.52, 1.00], towerScale: 1.12 },
  N1: { label: 'N1', name: 'Deep Mastery', hex: '#58b8f0', rgb: [0.35, 0.72, 0.94], towerScale: 0.94 },
};

const RAD_EQUIV = { 水: '氵', 氵: '水', 心: '忄', 忄: '心', 手: '扌', 扌: '手', 人: '亻', 亻: '人', 艸: '艹', 艹: '艸', 辵: '辶', 辶: '辵' };

function hash01(i, salt = 1) {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function inferJlpt(rec) {
  // Kanken grade kr (1..6 = primary school, 7..10 = secondary) maps cleanly to learner difficulty tiers
  const kr = typeof rec.kr === 'number' ? rec.kr : 9;
  if (kr <= 1) return 'N5';
  if (kr === 2) return 'N4';
  if (kr <= 4) return 'N3';
  if (kr <= 6) return 'N2';
  return 'N1';
}

function realmForRadical(radChar, parts = []) {
  for (let i = 0; i < REALMS.length; i++) {
    if (REALMS[i].rads.has(radChar)) return i;
  }
  for (const p of parts) {
    for (let i = 0; i < REALMS.length; i++) {
      if (REALMS[i].rads.has(p)) return i;
    }
  }
  return (radChar.charCodeAt(0) || 0) % REALMS.length;
}

export function buildCosmosData(host) {
  const rawMap = host.getAllKanji?.() || {};
  const srsMap = host.getAllSrs?.() || {};
  const now = Date.now();

  // Filter to genuine Joyo/Kanken kanji with meanings & sort beginner-first
  const entries = [];
  for (const [ch, rec] of Object.entries(rawMap)) {
    if (!rec?.m || !rec.kk || [...ch].length !== 1) continue;
    const radChar = host.resolveRadChar?.(rec) || '';
    const kr = typeof rec.kr === 'number' ? rec.kr : 9;
    const st = typeof rec.st === 'number' ? rec.st : 12;
    entries.push({ ch, rec, radChar, kr, st });
  }
  entries.sort((a, b) => a.kr - b.kr || a.st - b.st || a.ch.codePointAt(0) - b.ch.codePointAt(0));
  const capped = entries.slice(0, 2200);

  // Build radical index & shared-component index for instant recursive graph exploration!
  const byRad = new Map();
  const byPart = new Map();
  const byChar = new Map();

  const stars = capped.map((e, idx) => {
    const { ch, rec, radChar, kr, st } = e;
    const parts = Array.isArray(rec.parts) ? rec.parts.filter((p) => p && p !== ch) : [];
    const visRad = (RAD_EQUIV[radChar] && parts.includes(RAD_EQUIV[radChar])) ? RAD_EQUIV[radChar] : (radChar || parts[0] || '日');
    const rMeta = radicalMeta(visRad);
    const realmIdx = realmForRadical(visRad, parts);
    const realm = REALMS[realmIdx];
    const level = inferJlpt(rec);
    const lvlInfo = LEVEL_COLORS[level];

    const onArr = (Array.isArray(rec.on) ? rec.on : []).map(kataToHira);
    const kunArr = (Array.isArray(rec.kun) ? rec.kun : []).map((x) => String(x).replace(/\./g, ''));
    const preferOn = onArr.length > 0 && (kr >= 3 || !kunArr.length || kunArr[0].length > 3);
    const primaryReading = (preferOn ? onArr[0] : kunArr[0]) || onArr[0] || kunArr[0] || '';
    const meaning = String(rec.m).split(/[;,]/)[0].trim();
    const otherPart = parts.find((p) => p !== visRad && p !== radChar && p !== RAD_EQUIV[visRad]) || '';

    const isFlagship = Boolean(FLAGSHIP_KANJI[ch]);
    const flagshipWord = FLAGSHIP_KANJI[ch]?.primaryWord || '';

    const star = {
      idx,
      char: ch,
      meaning,
      fullMeaning: rec.m,
      on: onArr,
      kun: kunArr,
      reading: primaryReading,
      kr,
      strokes: st,
      level,
      lvlInfo,
      radChar: visRad,
      radOfficial: radChar || visRad,
      radMeta: rMeta,
      otherPart,
      parts,
      realmIdx,
      realm,
      isFlagship,
      flagshipWord,
      mastery: 0, // 0=unseen, 0.5=learning, 1.0=mastered, 1.5=due
      srsInfo: '',
      // 3D layout coordinates filled below:
      skyPos: [0, 0, 0],
      skyScale: 1,
      galaxyPos: [0, 0, 0],
      galaxyScale: 1,
      towerPos: [0, 0, 0],
      towerNormal: [0, 0, 1],
      towerScale: 1,
      towerHNorm: 0,
      mySkyPos: [0, 0, 0],
      mySkyScale: 1,
      searchBlob: `${ch} ${meaning.toLowerCase()} ${rec.m.toLowerCase()} ${onArr.join(' ')} ${kunArr.join(' ')} ${rMeta.name.toLowerCase()} ${level.toLowerCase()} ${flagshipWord}`,
    };

    byChar.set(ch, star);
    const rKey = radChar || visRad;
    if (!byRad.has(rKey)) byRad.set(rKey, []);
    byRad.get(rKey).push(star);
    if (otherPart) {
      if (!byPart.has(otherPart)) byPart.set(otherPart, []);
      byPart.get(otherPart).push(star);
    }
    return star;
  });

  // =========================================================================
  // LAYOUT 0: SERENE HOKUSAI NIGHT SKY VAULT (宙 — Default Blended Arrival!)
  // All 2,200 Joyo kanji hang gracefully across the 3D Prussian-blue dome
  // behind the foreground drifting Japanese words, clearing the upper-right Moon!
  // =========================================================================
  const skyGolden = Math.PI * (3 - Math.sqrt(5));
  stars.forEach((s, i) => {
    const frac = i / Math.max(1, stars.length - 1);
    // Distribute around a broad 360-degree celestial canopy in true 3D depth
    const az = i * skyGolden + s.realmIdx * 0.42;
    // Elevation spans gently above the Washi cloud horizon up into the zenith
    const el = -0.14 + (hash01(s.idx, 11) - 0.12) * 0.88;
    const rad = 42.0 + Math.pow(frac, 0.72) * 68.0 + (hash01(s.idx, 12) - 0.5) * 10.0;
    const x = Math.sin(az) * Math.cos(el) * rad;
    const y = Math.sin(el) * rad * 0.78 + 7.5;
    const z = -Math.cos(az) * Math.cos(el) * rad;
    s.skyPos = [x, y, z];
    s.skyScale = s.isFlagship ? 1.85 : s.level === 'N5' ? 1.55 : s.level === 'N4' ? 1.32 : s.level === 'N3' ? 1.12 : s.level === 'N2' ? 0.96 : 0.84;
  });

  // =========================================================================
  // FLOATING LIVING JAPANESE WORDS (Drifting in the foreground of 宙 Sky!)
  // Combines learner's own FSRS words + Flagship Living Scenes + Everyday words
  // =========================================================================
  const rawLivingWords = host.getLivingWords?.(48) || [];
  const floatingWords = rawLivingWords.map((w, wi) => {
    const flagSpec = FLAGSHIP_WORDS[w.word] || null;
    const primaryChar = flagSpec?.primaryKanji || w.primaryKanji || w.kanjiChars[0];
    const linkedStar = byChar.get(primaryChar) || null;
    const kanjiStars = (w.kanjiChars || []).map((c) => byChar.get(c)).filter(Boolean);

    // Arrange foreground living words across a serene, balanced 3D Hokusai panorama:
    // First 16 iconic words float cleanly in the rich Prussian-blue sky (above the Washi mist, clear of the Moon & right rail!)
    let x, y, z;
    if (wi < 16) {
      const slots = [
        [-11.0,  7.5, -22], // 0: 感情
        [  1.5, 11.5, -24], // 1: 晴天
        [ -4.5,  1.0, -20], // 2: 静か
        [  9.5,  3.2, -23], // 3: 精神
        [-19.5,  2.8, -26], // 4: 組織
        [  3.2, -3.5, -21], // 5: 意識
        [ -1.5,  6.2, -28], // 6: 知識
        [ 14.5, -2.8, -25], // 7: 職業
        [-14.5, -3.8, -23], // 8: 触れる
        [  8.0, -7.2, -26], // 9: 悔しい
        [ -7.5, -7.0, -24], // 10: 読み
        [-18.0, 11.2, -27], // 11: お金
        [ 17.5,  2.2, -29], // 12: 時間
        [-22.5, -1.8, -28], // 13: 気持ち
        [ -9.0, 12.6, -26], // 14: 大切
        [  5.5,  7.4, -30], // 15: 世界
      ];
      [x, y, z] = slots[wi];
    } else {
      // Remaining 32 words sweep gracefully around the left, right & back 270-degree panorama
      // (leaving the front arrival cone clear so ZERO outer words overlap the 16 curated foreground words!)
      const frac = (wi - 16) / 31;
      const az = 0.78 + frac * (Math.PI * 2 - 1.56);
      const r = 42 + (wi % 4) * 9.5;
      x = Math.sin(az) * r;
      z = -Math.cos(az) * r;
      y = -1.5 + (hash01(wi + 31, 24) - 0.30) * 22.0;
    }

    return {
      idx: wi,
      word: w.word,
      reading: flagSpec?.reading || w.reading,
      meaning: flagSpec?.meaning || w.meaning,
      level: w.level || linkedStar?.level || 'N3',
      isFlagship: Boolean(flagSpec),
      isUser: Boolean(w.isUser),
      primaryChar,
      linkedStar,
      kanjiStars,
      skyPos: [x, y, z],
      scale: (w.isUser || flagSpec) ? 1.18 : 0.94,
      searchBlob: `${w.word} ${(flagSpec?.reading || w.reading)} ${(flagSpec?.meaning || w.meaning).toLowerCase()}`,
    };
  });

  // =========================================================================
  // LAYOUT 1: 3D LIVING SPIRAL GALAXY (8 Luminous Mineral Arms + Z Depth!)
  // =========================================================================
  const realmBuckets = Array.from({ length: REALMS.length }, () => []);
  for (const s of stars) realmBuckets[s.realmIdx].push(s);

  const realmCenters = [];
  for (let r = 0; r < REALMS.length; r++) {
    const bucket = realmBuckets[r];
    const baseAngle = (r / REALMS.length) * Math.PI * 2;
    // Place each luminous mineral nebula along the heart of its 3D spiral arm
    const coreR = 30;
    realmCenters.push([
      Math.cos(baseAngle + 0.45) * coreR,
      Math.sin(baseAngle * 2) * 3.5,
      Math.sin(baseAngle + 0.45) * coreR,
    ]);

    bucket.forEach((s, k) => {
      const frac = k / Math.max(1, bucket.length - 1);
      // Clean open galactic core + 8 clearly sculpted spiral arms with dark cosmic lanes between them!
      const radius = 12.0 + Math.pow(frac, 0.78) * 60.0;
      const swirl = baseAngle + frac * 1.55 + (hash01(s.idx, 1) - 0.5) * 0.22;
      const spreadY = (hash01(s.idx, 2) - 0.5) * (5.5 + frac * 12.5);
      const jitterR = (hash01(s.idx, 3) - 0.5) * 3.0;

      const x = Math.cos(swirl) * (radius + jitterR);
      const z = Math.sin(swirl) * (radius + jitterR);
      const y = spreadY + Math.sin(swirl * 2.0) * 2.4;

      s.galaxyPos = [x, y, z];
      // Balanced calligraphic hierarchy: beginner & flagship stars stand clearly without crowding
      s.galaxyScale = s.isFlagship ? 2.30 : s.level === 'N5' ? 2.02 : s.level === 'N4' ? 1.68 : s.level === 'N3' ? 1.38 : s.level === 'N2' ? 1.15 : 0.96;
    });
  }

  // =========================================================================
  // LAYOUT 2: REAL 3D 4-SIDED KYOTO KANJI MUSEUM TOWER!
  // 4 illuminated monolith faces (North, East, South, West) in dictionary order
  // =========================================================================
  const towerSorted = [...stars].sort((a, b) => a.radOfficial.codePointAt(0) - b.radOfficial.codePointAt(0) || a.strokes - b.strokes || a.kr - b.kr);
  const perFace = Math.ceil(towerSorted.length / 4);
  const cols = 16;
  const rows = Math.ceil(perFace / cols);
  const cellW = 1.72;
  const cellH = 1.72;
  const faceW = cols * cellW;
  const faceH = rows * cellH;
  const halfBox = faceW * 0.5 + 0.9; // Clean architectural gap at the 4 gold-trimmed corners

  const faceDefs = [
    { n: [0, 0, 1],  right: [1, 0, 0] },   // Front (+Z)
    { n: [1, 0, 0],  right: [0, 0, -1] },  // Right (+X)
    { n: [0, 0, -1], right: [-1, 0, 0] },  // Back (-Z)
    { n: [-1, 0, 0], right: [0, 0, 1] },   // Left (-X)
  ];

  towerSorted.forEach((s, ti) => {
    const faceIdx = Math.min(3, Math.floor(ti / perFace));
    const localIdx = ti - faceIdx * perFace;
    const row = Math.floor(localIdx / cols);
    const col = localIdx % cols;
    const fd = faceDefs[faceIdx];

    const u = (col + 0.5 - cols * 0.5) * cellW;
    const v = (rows * 0.5 - row - 0.5) * cellH;
    const x = fd.n[0] * halfBox + fd.right[0] * u;
    const y = v;
    const z = fd.n[2] * halfBox + fd.right[2] * u;

    s.towerPos = [x, y, z];
    s.towerNormal = fd.n;
    s.towerScale = 1.26;
    s.towerHNorm = Math.max(0, Math.min(1, (v + faceH * 0.5) / Math.max(1, faceH)));
  });

  // =========================================================================
  // LIVE FSRS-6 SYNC + MY SKY CONSTELLATION LAYOUT
  // =========================================================================
  function syncSrs() {
    const liveSrs = host.getAllSrs?.() || {};
    const stats = {
      total: stars.length,
      lit: 0,
      mastered: 0,
      due: 0,
      byLevel: { N5: { lit: 0, total: 0 }, N4: { lit: 0, total: 0 }, N3: { lit: 0, total: 0 }, N2: { lit: 0, total: 0 }, N1: { lit: 0, total: 0 } },
      dueStars: [],
    };

    const litList = [];
    const unlitList = [];
    const tNow = Date.now();

    for (const s of stars) {
      stats.byLevel[s.level].total += 1;
      const kRec = host.getSrsRec?.('kanji', s.char) || liveSrs[`kanji:${s.char}`] || liveSrs[`k:${s.char}`] || null;
      // Also check if any word containing this kanji is in S.srs!
      let wRec = null;
      if (!kRec) {
        const words = host.getWordsForKanji?.(s.char, 6) || [];
        for (const w of words) {
          const hit = host.getSrsRec?.('word', w.word) || liveSrs[`word:${w.word}`] || liveSrs[`w:${w.word}`];
          if (hit) { wRec = hit; break; }
        }
      }
      const rec = kRec || wRec;
      const kept = Boolean(host.isKept?.('kanji', s.char));
      if (rec || kept) {
        const isDue = Boolean(rec?.due && rec.due <= tNow);
        const days = Math.round(rec?.scheduled_days || 0);
        if (isDue) {
          s.mastery = 1.5;
          s.srsInfo = 'Due to rekindle now';
          stats.due += 1;
          stats.dueStars.push(s);
        } else if (days >= 7) {
          s.mastery = 1.0;
          s.srsInfo = `Strong memory · next in ${days}d`;
          stats.mastered += 1;
        } else {
          s.mastery = 0.85;
          s.srsInfo = days > 0 ? `Growing · next in ${days}d` : (rec ? `Learning (${rec.reps || 1} reps)` : 'Lit in Bunki Review');
        }
        stats.lit += 1;
        stats.byLevel[s.level].lit += 1;
        litList.push(s);
      } else {
        s.mastery = 0;
        s.srsInfo = 'Unlit — tap to awaken';
        unlitList.push(s);
      }
    }

    // Arrange My Sky: Your lit stars bloom in a radiant golden crown right in front;
    // unlit stars form concentric N5 -> N1 rings behind you waiting to be awakened!
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    litList.forEach((s, i) => {
      const r = 4.0 + Math.sqrt(i + 0.5) * 4.4;
      const a = i * goldenAngle;
      s.mySkyPos = [Math.cos(a) * r, Math.sin(a) * r * 0.72 + (s.mastery === 1.5 ? 2.5 : 0), 16 - Math.sqrt(i) * 0.9];
      s.mySkyScale = s.mastery === 1.5 ? 2.6 : 2.3;
    });

    const lvlZ = { N5: 2, N4: -12, N3: -28, N2: -46, N1: -66 };
    const lvlCount = { N5: 0, N4: 0, N3: 0, N2: 0, N1: 0 };
    for (const s of unlitList) {
      const k = lvlCount[s.level]++;
      const a = k * goldenAngle;
      const r = 10.0 + Math.sqrt(k + 1) * 3.1;
      s.mySkyPos = [Math.cos(a) * r, Math.sin(a) * r * 0.68, lvlZ[s.level] + (hash01(s.idx, 5) - 0.5) * 4];
      s.mySkyScale = s.level === 'N5' ? 1.8 : s.level === 'N4' ? 1.45 : 1.1;
    }

    return stats;
  }

  const initialStats = syncSrs();

  function getNeighbors(star) {
    // 1) Meaning siblings (same official Kangxi radical, beginner-first)
    const radList = (byRad.get(star.radOfficial) || []).filter((x) => x.char !== star.char).slice(0, 8);
    // 2) Shared companion-shape / sound-core cousins (e.g. 青 -> 清・晴・情・精・静!)
    const partList = star.otherPart
      ? (byPart.get(star.otherPart) || []).filter((x) => x.char !== star.char && !radList.includes(x)).slice(0, 6)
      : [];
    // 3) Everyday words from Bunki's live dictionary
    const words = host.getWordsForKanji?.(star.char, 6) || [];
    return { radSiblings: radList, soundCousins: partList, words };
  }

  function search(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return [];
    const hira = kataToHira(q);
    const romaHira = /^[a-z'\-\s]+$/.test(q) ? romajiToHiragana(q).replace(/\s+/g, '') : '';
    const kanaVariants = [hira];
    if (romaHira && romaHira !== hira) {
      kanaVariants.push(romaHira);
      // Handle common beginner long-vowel omissions like "kanjo" -> "かんじょう"
      if (/[おこそとのほもよろをごぞどぼぽょ]$/.test(romaHira)) kanaVariants.push(`${romaHira}う`);
    }
    const matchesKana = (target) => kanaVariants.some((k) => k && (target === k || target.includes(k)));

    // Check if query matches a flagship word directly (e.g. "kanjo" / "kanjou" / "感情" -> 情!)
    const hits = [];
    for (const [w, spec] of Object.entries(FLAGSHIP_WORDS)) {
      const m = (spec.meaning || '').toLowerCase();
      if (w.includes(q) || matchesKana(spec.reading || '') || m.includes(q)) {
        const st = byChar.get(spec.primaryKanji);
        if (st && !hits.includes(st)) hits.push(st);
      }
    }
    // Check direct kanji / reading / meaning match
    for (const s of stars) {
      if (hits.includes(s)) continue;
      if (
        s.char === q
        || kanaVariants.some((k) => k && (s.reading === k || s.on.includes(k) || s.kun.includes(k)))
        || s.meaning.toLowerCase() === q
      ) {
        hits.push(s);
      }
    }
    if (hits.length < 12) {
      for (const s of stars) {
        if (hits.includes(s)) continue;
        if (s.searchBlob.includes(q) || kanaVariants.some((k) => k && s.searchBlob.includes(k))) {
          hits.push(s);
          if (hits.length >= 16) break;
        }
      }
    }
    return hits.slice(0, 14);
  }

  return {
    stars,
    floatingWords,
    byChar,
    realms: REALMS,
    realmCenters,
    towerDims: { width: faceW, height: faceH, halfBox },
    stats: initialStats,
    syncSrs,
    getNeighbors,
    search,
  };
}
