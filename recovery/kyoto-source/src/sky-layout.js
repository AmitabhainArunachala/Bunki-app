import * as THREE from 'three';
import { REALM_MINERAL_PALETTE } from './palette.js';

const TAU = Math.PI * 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function seededHash(i) {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * V12 AMANOGAWA (天の川 · River of Heaven) FLUID CELESTIAL ARCHITECTURE
 *
 * Replaces rigid 8-clump polka-dot stamping with a sweeping, continuous 3D Milky Way
 * canopy arcing naturally across the Kyoto night sky. Every constellation breathes
 * with true 3D Z-depth parallax, and clicking ANY star/constellation unfurls a living
 * 3D golden-spiral fractal galaxy right inside the open cosmos — with its real related
 * Japanese compound words blooming in orbital rings around each kanji!
 */
export function buildAmanogawaUniverse({
  realms,
  constellations,
  stars,
  wordsOf,
  kanjiRows,
  wordRows,
  parts,
  soundSeries,
  soundByKanji,
  kanaWords,
  grammarList,
  familyTitles,
  wordByText,
  knownKanjiSet,
  fragileKanjiSet,
  skyOrigin,
}) {
  const constWordScore = new Float32Array(constellations.length);
  for (let ki = 0; ki < stars.length; ki++) {
    constWordScore[stars[ki][0]] += (wordsOf[ki]?.length || 0);
  }

  const kanjiLeverageOrder = stars.map((_, ki) => ({
    ki,
    score: (wordsOf[ki]?.length || 0) + (knownKanjiSet.has(kanjiRows[ki]?.[0]) ? 16 : 0),
  })).sort((a, b) => b.score - a.score);
  const foundationalSet = new Set(kanjiLeverageOrder.slice(0, 360).map((x) => x.ki));

  // Sweeping S-Curve Milky Way spine across the open night sky (rich 3D Z-depth, zero polka-dot stiffness!)
  const RIVER_REALMS = [
    { x: -395, y: 245, z: -38  }, // 0: lower-west river rise (People & Body)
    { x: -245, y: 365, z: -128 }, // 1: high-west celestial bend (Speech, Heart & Mind)
    { x:  -52, y: 418, z: -72  }, // 2: zenith arch (Hand & Action)
    { x:  175, y: 398, z: -26  }, // 3: luminous eastern crest (Water, Fire, Earth & Sky)
    { x:  388, y: 318, z: -112 }, // 4: eastern cascade (Plants & Animals)
    { x:  296, y: 205, z: -48  }, // 5: south-east tributary (Thread, Cloth & Food)
    { x:   24, y: 238, z: -158 }, // 6: deep central canyon (Houses, Tools & Roads)
    { x: -252, y: 192, z: -86  }, // 7: south-west stream (Numbers, Strokes & Marks)
  ];

  const realmRecords = realms.map((rm, idx) => {
    const anchor = RIVER_REALMS[idx % RIVER_REALMS.length];
    const ang = (idx / realms.length) * TAU + 0.35;
    return {
      ...rm,
      color: new THREE.Color(REALM_MINERAL_PALETTE[idx % REALM_MINERAL_PALETTE.length]),
      angle: ang,
      center: new THREE.Vector3(anchor.x, anchor.y, anchor.z),
    };
  });

  const constsByRealm = Array.from({ length: realms.length }, () => []);
  for (const c of constellations) (constsByRealm[c.realm] || constsByRealm[0]).push(c);

  const constRecords = new Array(constellations.length);
  const constByKey = new Map();
  const majorConstIndices = new Set();

  // Flowing, non-grid organic stream offsets along the local river tangent!
  const STREAM_OFFSETS = [
    { dx: -52, dy:  26, dz:  24 },
    { dx:  54, dy:  14, dz: -22 },
    { dx:  -4, dy: -46, dz:  12 },
  ];

  for (let ri = 0; ri < constsByRealm.length; ri++) {
    const list = constsByRealm[ri];
    list.sort((a, b) => (constWordScore[b.i] + b.n * 6) - (constWordScore[a.i] + a.n * 6));
    const rm = realmRecords[ri];
    const nextRm = realmRecords[(ri + 1) % realmRecords.length];
    const riverDir = nextRm.center.clone().sub(rm.center).normalize();
    const total = list.length;

    list.forEach((c, rank) => {
      const isMajor = rank < 3;
      if (isMajor) majorConstIndices.add(c.i);

      let cx, cy, cz;
      if (isMajor) {
        const so = STREAM_OFFSETS[rank];
        const twist = (ri * 0.42 - 0.8);
        const rx = so.dx * Math.cos(twist) - so.dy * Math.sin(twist);
        const ry = so.dx * Math.sin(twist) + so.dy * Math.cos(twist);
        cx = clamp(rm.center.x + rx, -490, 490);
        cy = clamp(rm.center.y + ry, 152, 495);
        cz = rm.center.z + so.dz;
      } else {
        // Secondary constellations flow organically along the river current bridging neighboring Realms!
        const satIdx = rank - 3;
        const satTot = Math.max(1, total - 3);
        const tFlow = (satIdx + 0.5) / satTot;
        const ang = satIdx * GOLDEN_ANGLE + ri * 1.15;
        const rad = 54 + Math.sqrt(tFlow) * 112;
        const driftAlong = (seededHash(c.i * 17 + 5) - 0.35) * 95;
        cx = clamp(rm.center.x + riverDir.x * driftAlong + Math.cos(ang) * rad * 1.18, -530, 530);
        cy = clamp(rm.center.y + riverDir.y * driftAlong * 0.65 + Math.sin(ang) * rad * 0.72, 148, 510);
        cz = clamp(rm.center.z + (seededHash(c.i * 29 + 7) - 0.5) * 150, -270, 85);
      }

      const ft = familyTitles.get(c.i);
      const displaySign = ft?.sign || c.key;
      const carryForm = ft?.carry || c.key;
      const displayRd = ft?.rd || c.nameJa || '';

      const rec = {
        ...c,
        displaySign,
        carryForm,
        nameJa: displayRd,
        rankInArm: rank,
        isMajor,
        center: new THREE.Vector3(cx, cy, cz),
        realmColor: rm.color,
        radius3D: isMajor ? clamp(22 + Math.sqrt(c.n) * 3.1, 24, 46) : clamp(14 + Math.sqrt(c.n) * 2.4, 14, 32),
      };
      constRecords[c.i] = rec;
      constByKey.set(c.key, c.i);
      if (carryForm !== c.key) constByKey.set(carryForm, c.i);
    });
  }

  // Gentle organic separation keeping natural flow without rigid clustering
  const _cdiff = new THREE.Vector3();
  for (let iter = 0; iter < 5; iter++) {
    for (let i = 0; i < constRecords.length; i++) {
      const a = constRecords[i];
      for (let j = i + 1; j < constRecords.length; j++) {
        const b = constRecords[j];
        _cdiff.subVectors(a.center, b.center);
        const minSep = (a.isMajor && b.isMajor) ? 78 : (a.isMajor || b.isMajor) ? 44 : 28;
        const dSq = _cdiff.lengthSq();
        if (dSq < minSep * minSep) {
          const d = Math.sqrt(dSq) || 0.01;
          const push = (minSep - d) * 0.34;
          _cdiff.divideScalar(d);
          const wA = a.isMajor && !b.isMajor ? 0.14 : 0.5;
          const wB = b.isMajor && !a.isMajor ? 0.14 : 0.5;
          a.center.addScaledVector(_cdiff, push * wA);
          b.center.addScaledVector(_cdiff, -push * wB);
          a.center.y = clamp(a.center.y, 148, 505);
          b.center.y = clamp(b.center.y, 148, 505);
        }
      }
    }
  }

  // As seen from the place where he comes up into the sky, no great star figure is drawn across another: two families that
  // stand one behind the other are moved apart sideways, each at its own depth, the smaller one further.
  const eye = { x: skyOrigin.x + 12, y: skyOrigin.y + 15, z: skyOrigin.z + 304 };
  const figureR = (c) => c.radius3D * (c.isMajor ? 0.86 : 0.62);
  for (let iter = 0; iter < 60; iter++) {
    let moved = false;
    for (let i = 0; i < constRecords.length; i++) {
      const a = constRecords[i];
      const da = eye.z - a.center.z;
      if (da < 60) continue;
      for (let j = i + 1; j < constRecords.length; j++) {
        const b = constRecords[j];
        const db = eye.z - b.center.z;
        if (db < 60) continue;
        const du = (a.center.x - eye.x) / da - (b.center.x - eye.x) / db;
        const dv = (a.center.y - eye.y) / da - (b.center.y - eye.y) / db;
        const need = figureR(a) / da + figureR(b) / db;
        const far = Math.hypot(du, dv);
        if (far >= need) continue;
        moved = true;
        const nx = far > 1e-5 ? du / far : 1, ny = far > 1e-5 ? dv / far : 0;
        const push = (need - far) * 0.5;
        const wA = a.isMajor === b.isMajor ? 0.5 : a.isMajor ? 0.2 : 0.8;
        a.center.x = clamp(a.center.x + nx * push * da * wA, -560, 560);
        a.center.y = clamp(a.center.y + ny * push * da * wA, 148, 520);
        b.center.x = clamp(b.center.x - nx * push * db * (1 - wA), -560, 560);
        b.center.y = clamp(b.center.y - ny * push * db * (1 - wA), 148, 520);
      }
    }
    if (!moved) break;
  }

  // Phonetic Sound clusters layout
  const soundGroupPos = new Map();
  const soundSeriesMeta = [];
  soundSeries.forEach((ser, idx) => {
    const cols = 10;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const sx = skyOrigin.x + (col - (cols - 1) * 0.5) * 68;
    const sy = skyOrigin.y + (Math.floor(soundSeries.length / cols) * 0.5 - row) * 44;
    const sz = skyOrigin.z - Math.abs(col - 4.5) * 14 + (seededHash(idx * 17) - 0.5) * 18;
    const pos = new THREE.Vector3(sx, clamp(sy, 150, 480), sz);
    soundGroupPos.set(idx, pos);
    soundSeriesMeta.push({
      idx, pos,
      ch: parts[ser[0]]?.[0] || '',
      reading: ser[1] || '',
      count: (ser[2] || []).length,
    });
  });

  // Build star records with authentic upright calligraphic figure geometry + rich 3D depth
  const starRecords = stars.map((s, ki) => {
    const [constIdx, role, u, v, , weight] = s;
    const fam = constRecords[constIdx] || constRecords[0];
    const kRow = kanjiRows[ki] || ['?', '', [], [], 0, [], -1, '', -1, 0];
    const ch = kRow[0];
    const wList = wordsOf[ki] || [];
    const masteryStage = knownKanjiSet.has(ch) ? 1.0 : fragileKanjiSet.has(ch) ? 0.5 : 0.0;
    const isFoundational = foundationalSet.has(ki) ? 1 : 0;

    const du = u - fam.at[0];
    const dv = v - fam.at[1];
    const h1 = seededHash(ki * 3 + 1) - 0.5;
    const h2 = seededHash(ki * 3 + 2) - 0.5;
    const h3 = seededHash(ki * 3 + 5) - 0.5;
    // Fluid sweeping Amanogawa flow: stretch outer stars gracefully along the cosmic river tangent so constellations weave into ONE living night sky!
    const spread = fam.isMajor ? 11.4 : 7.8;
    const flowAngle = 0.28 + Math.sin(fam.center.x * 0.0065) * 0.42;
    const flowDrift = role === 0 ? 0 : (h1 * 34.0);
    const perpDrift = role === 0 ? 0 : (h2 * 18.0);
    const posGalaxy = new THREE.Vector3(
      fam.center.x + du * spread + Math.cos(flowAngle) * flowDrift - Math.sin(flowAngle) * perpDrift + (role === 0 ? h1 * 1.8 : 0),
      fam.center.y + dv * spread + Math.sin(flowAngle) * flowDrift + Math.cos(flowAngle) * perpDrift + (role === 0 ? h2 * 1.8 : 0),
      fam.center.z + h3 * (role === 0 ? 16.0 : 38.0)
    );

    const sList = soundByKanji.get(ki);
    const sIdx = Array.isArray(sList) && sList.length ? sList[0] : null;
    let posSound;
    if (sIdx != null && soundGroupPos.has(sIdx)) {
      const sc = soundGroupPos.get(sIdx);
      const a = seededHash(ki * 5 + 1) * TAU;
      const b = (seededHash(ki * 5 + 2) - 0.5) * Math.PI;
      const rr = 6 + seededHash(ki * 5 + 3) * 18;
      posSound = new THREE.Vector3(
        sc.x + Math.cos(a) * Math.cos(b) * rr,
        sc.y + Math.sin(b) * rr * 0.72,
        sc.z + Math.sin(a) * Math.cos(b) * rr
      );
    } else {
      posSound = posGalaxy.clone();
    }

    const freqNorm = 1 - clamp(Math.log1p(wList.length) / Math.log1p(90), 0, 1);
    const angD = seededHash(ki * 7 + 1) * TAU;
    const radD = 24 + Math.pow(seededHash(ki * 7 + 2), 0.65) * (120 + freqNorm * 185);
    const posDepth = new THREE.Vector3(
      skyOrigin.x + Math.cos(angD) * radD,
      skyOrigin.y + Math.sin(angD) * radD * 0.58,
      skyOrigin.z + (masteryStage >= 0.75 ? (40 - seededHash(ki) * 32) : (-10 - freqNorm * 320))
    );

    const leverageBoost = clamp(Math.log1p(wList.length) / Math.log1p(55), 0, 1) * 0.56;
    const baseScale = role === 0
      ? 1.76 + Math.min(weight || 1, 1.3) * 0.44 + leverageBoost
      : 1.04 + Math.min(weight || 0.8, 1.1) * 0.30 + leverageBoost * 0.55;

    return {
      ki, ch,
      meaning: kRow[1] || '',
      on: kRow[2] || [],
      kun: kRow[3] || [],
      strokes: kRow[4] || 0,
      parts: kRow[5] || [],
      soundPart: kRow[6] ?? -1,
      soundReading: kRow[7] || '',
      radPart: kRow[8] ?? -1,
      constIdx, role,
      pos: posGalaxy.clone(),
      posGalaxy, posSound, posDepth,
      posZone: posGalaxy.clone(),
      targetPos: posGalaxy,
      baseScale,
      isKnown: masteryStage >= 0.75 ? 1 : 0,
      masteryStage,
      isFoundational,
      words: wList,
    };
  });

  const starsByConst = Array.from({ length: constRecords.length }, () => []);
  for (const sr of starRecords) (starsByConst[sr.constIdx] || starsByConst[0]).push(sr);
  for (const c of constRecords) c.n = starsByConst[c.i]?.length || c.n;

  // Gentle local repulsion preserving calligraphic backbone legibility
  const _diff = new THREE.Vector3();
  for (const grp of starsByConst) {
    if (grp.length < 2) continue;
    for (let iter = 0; iter < 4; iter++) {
      for (let i = 0; i < grp.length; i++) {
        const a = grp[i];
        for (let j = i + 1; j < grp.length; j++) {
          const b = grp[j];
          _diff.subVectors(a.posGalaxy, b.posGalaxy);
          const minSep = (a.role === 0 && b.role === 0) ? 5.8 : 8.2;
          const dSq = _diff.lengthSq();
          if (dSq < minSep * minSep) {
            const d = Math.sqrt(dSq) || 0.01;
            const push = (minSep - d) * 0.36;
            _diff.divideScalar(d);
            const mA = a.role === 0 ? 0.25 : 0.55;
            const mB = b.role === 0 ? 0.25 : 0.55;
            a.posGalaxy.addScaledVector(_diff, push * mA);
            b.posGalaxy.addScaledVector(_diff, -push * mB);
          }
        }
      }
    }
    for (const sr of grp) sr.pos.copy(sr.posGalaxy);
  }

  // Build Floating Words (rising rooftop lantern words + curated compounds + grammar + kana)
  const floatingWords = [];
  const usedWordIds = new Set();

  const rooftopCandidates = [
    '夜空', '星空', '夜景', '静か', '物語', '季節', '記憶', '風景', '時間', '世界',
    '言葉', '文化', '歴史', '自然', '自由', '未来', '希望', '音楽', '映画', '珈琲',
    '書店', '旅館', '温泉', '神社', '庭園', '伝統', '芸術', '建築', '文学', '写真',
    '書道', '陶器', '織物', '扇子', '彫刻', '絵画', '着物', '職人', '名物', '菓子',
    '旅行', '電車', '夢', '心', '光', '風', '雨', '海', '山', '森', '花', '道', '空',
  ];
  let rtIdx = 0;
  for (const txt of rooftopCandidates) {
    const wi = wordByText.get(txt);
    if (wi == null || usedWordIds.has(wi)) continue;
    usedWordIds.add(wi);
    const wRow = wordRows[wi];
    const ang = (rtIdx / 48) * TAU + seededHash(rtIdx * 13) * 0.3;
    const rad = 18 + seededHash(rtIdx * 19) * 86;
    const basePos = new THREE.Vector3(
      Math.cos(ang) * rad,
      40 + seededHash(rtIdx * 23) * 120,
      -68 + Math.sin(ang) * rad - seededHash(rtIdx * 29) * 55
    );
    floatingWords.push({
      kind: 1, wi, ki: -1, constIdx: -2, gi: -1,
      text: wRow[0], reading: wRow[1], meaning: wRow[2],
      offset: null,
      basePos: basePos.clone(),
      pos: basePos,
      scaleH: 2.0 + seededHash(rtIdx * 7) * 0.65,
    });
    rtIdx++;
  }

  const rankedStars = [...starRecords].sort((a, b) => (b.masteryStage - a.masteryStage) || (b.words.length - a.words.length));
  for (const sr of rankedStars) {
    if (floatingWords.length >= 2050) break;
    const candidates = sr.words
      .filter((wi) => !usedWordIds.has(wi))
      .map((wi) => ({ wi, row: wordRows[wi] }))
      .filter((x) => x.row && x.row[0] && x.row[0].length <= 4)
      .sort((a, b) => {
        const aIs2 = (a.row[0].length === 2 && a.row[0] !== sr.ch) ? 20 : (a.row[0] !== sr.ch ? 8 : 0);
        const bIs2 = (b.row[0].length === 2 && b.row[0] !== sr.ch) ? 20 : (b.row[0] !== sr.ch ? 8 : 0);
        return (bIs2 + (b.row[3] || 0)) - (aIs2 + (a.row[3] || 0));
      });
    const best = candidates[0];
    if (!best) continue;
    usedWordIds.add(best.wi);
    const wRow = best.row;
    const isGold = sr.isKnown || (wRow[3] || 0) >= 4;
    const offY = -(sr.baseScale * 1.48 + 0.95);
    floatingWords.push({
      kind: isGold ? 1 : 0,
      wi: best.wi, ki: sr.ki, constIdx: sr.constIdx, gi: -1,
      text: wRow[0], reading: wRow[1], meaning: wRow[2],
      offset: new THREE.Vector3(0, offY, 0.8),
      pos: sr.pos.clone().add(new THREE.Vector3(0, offY, 0.8)),
      scaleH: isGold ? 1.65 : 1.24,
    });
  }

  grammarList.forEach((g, idx) => {
    const t = idx / Math.max(1, grammarList.length);
    const ang = t * TAU * 2.0 + seededHash(idx * 17) * 0.4;
    const r = 185 + seededHash(idx * 23) * 235;
    const hy = skyOrigin.y + Math.sin(ang * 1.5) * 95 + (seededHash(idx * 29) - 0.5) * 90 + 38;
    floatingWords.push({
      kind: 3, wi: -1, ki: -1, constIdx: -3, gi: idx,
      text: g.p, reading: g.lv, meaning: g.mEn,
      offset: null,
      pos: new THREE.Vector3(skyOrigin.x + Math.cos(ang) * r, clamp(hy, 200, 480), skyOrigin.z + Math.sin(ang) * r),
      scaleH: 2.15,
    });
  });

  const kanaSample = kanaWords.slice(0, 300);
  kanaSample.forEach((kw, idx) => {
    if (!kw?.[0] || kw[0].length > 5) return;
    const ang = (idx / Math.max(1, kanaSample.length)) * TAU;
    const r = 310 + (seededHash(idx * 11) - 0.5) * 145;
    floatingWords.push({
      kind: 2, wi: -1, ki: -1, constIdx: -3, gi: -1,
      text: kw[0], reading: kw[0], meaning: kw[1] || '',
      offset: null,
      pos: new THREE.Vector3(
        skyOrigin.x + Math.cos(ang) * r,
        420 + seededHash(idx * 13) * 85,
        skyOrigin.z + Math.sin(ang) * r
      ),
      scaleH: 1.42,
    });
  });

  return {
    realmRecords,
    constsByRealm,
    constRecords,
    constByKey,
    majorConstIndices,
    constWordScore,
    soundSeriesMeta,
    starRecords,
    starsByConst,
    floatingWords,
  };
}

/**
 * Computes a LIVING 3D FRACTAL GALAXY SPIRAL for a clicked constellation!
 * - Core radical / top-frequency kanji bloom at the glowing nucleus
 * - Sibling kanji spiral outward on golden-angle 3D arms with zero collisions
 * - Returns both the glowing starlight branch vertices AND curated 3D related word satellites!
 */
/** How large a kanji of an open family is really drawn (the same sum as in its shader), in the world's own measure. */
export const zoneGlyphSize = (baseScale, dist, scale) => Math.min((baseScale * 0.22 + 3.05 * 0.78) * scale * 1.12, dist * 0.195) * 1.38;

export function layoutFractalGalaxy(fam, group, wordRows, focusKi = -1, { eyeDist = 118, glyph = 2.42 } = {}) {
  const c = fam.center;
  const sorted = [...group].sort((a, b) =>
    (b.ki === focusKi ? 2 : 0) - (a.ki === focusKi ? 2 : 0) ||
    (b.ch === fam.key || b.ch === fam.carryForm ? 1 : 0) - (a.ch === fam.key || a.ch === fam.carryForm ? 1 : 0) ||
    (b.words.length - a.words.length) ||
    (a.strokes - b.strokes)
  );

  const guideVerts = [];
  const wordSatellites = [];
  const usedWords = new Set();

  // Helper: push a graceful curved quadratic Bézier filament between two 3D stars!
  const _mid = new THREE.Vector3();
  const _pA = new THREE.Vector3();
  const _pB = new THREE.Vector3();
  function pushCurvedArc(a, b, bend = 0.16, segs = 5) {
    _mid.addVectors(a, b).multiplyScalar(0.5);
    const dx = b.x - a.x, dy = b.y - a.y;
    _mid.x += -dy * bend;
    _mid.y += dx * bend;
    _mid.z += 1.4;
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs, t1 = (s + 1) / segs;
      const u0 = 1 - t0, u1 = 1 - t1;
      _pA.set(
        u0 * u0 * a.x + 2 * u0 * t0 * _mid.x + t0 * t0 * b.x,
        u0 * u0 * a.y + 2 * u0 * t0 * _mid.y + t0 * t0 * b.y,
        u0 * u0 * a.z + 2 * u0 * t0 * _mid.z + t0 * t0 * b.z
      );
      _pB.set(
        u1 * u1 * a.x + 2 * u1 * t1 * _mid.x + t1 * t1 * b.x,
        u1 * u1 * a.y + 2 * u1 * t1 * _mid.y + t1 * t1 * b.y,
        u1 * u1 * a.z + 2 * u1 * t1 * _mid.z + t1 * t1 * b.z
      );
      guideVerts.push(_pA.x, _pA.y, _pA.z, _pB.x, _pB.y, _pB.z);
    }
  }

  // Place kanji along a luminous 3-arm logarithmic spiral galaxy (elliptical 16:9 composition — zero HUD clipping!)
  const numArms = sorted.length > 18 ? 3 : 2;
  const armPrev = new Array(numArms).fill(null);

  sorted.forEach((sr, idx) => {
    if (idx === 0) sr.posZone.set(c.x, c.y + 0.5, c.z + 18);
    else {
      const arm = (idx - 1) % numArms;
      const stepInArm = Math.floor((idx - 1) / numArms) + 1;
      const armT = Math.sqrt(stepInArm);
      const baseAng = (arm / numArms) * TAU + 0.32;
      const ang = baseAng + stepInArm * 0.46 + (arm % 2 ? 0.06 : -0.06);
      const radX = 16.5 + armT * 18.8;
      const radY = 10.6 + armT * 10.8;
      const zBowl = 14.5 - armT * 5.8 + Math.sin(ang * 2.0) * 4.2;
      sr.posZone.set(
        c.x + Math.cos(ang) * radX,
        c.y + Math.sin(ang) * radY,
        c.z + zBowl
      );
    }
    sr.targetPos = sr.posZone;
  });

  // From where he comes in, no kanji of the family stands on another: those that would are moved apart on the glass, each at its own depth.
  const eye = { x: c.x + eyeDist * 0.04, y: c.y + 1 + eyeDist * 0.02, z: c.z + 6 + eyeDist };
  const seen = sorted.map((sr) => {
    const d = Math.max(20, eye.z - sr.posZone.z);
    return { sr, d, u: (sr.posZone.x - eye.x) / d, v: (sr.posZone.y - eye.y) / d, r: (zoneGlyphSize(sr.baseScale, d, glyph) * 0.44) / d };
  });
  for (let iter = 0; iter < 160; iter++) {
    let moved = false;
    for (let i = 0; i < seen.length; i++) {
      const a = seen[i];
      for (let j = i + 1; j < seen.length; j++) {
        const b = seen[j];
        const du = a.u - b.u, dv = a.v - b.v;
        const ox = a.r + b.r - Math.abs(du), oy = (a.r + b.r) * 1.12 - Math.abs(dv);   // (a little more below: the kanji's own word stands there)
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        const wA = i === 0 ? 0 : 0.5;
        if (ox < oy) { const p = (du < 0 ? -ox : ox) * 0.9; a.u += p * wA; b.u -= p * (1 - wA); }
        else { const p = (dv < 0 ? -oy : oy) * 0.9; a.v += p * wA; b.v -= p * (1 - wA); }
      }
    }
    if (!moved) break;
  }
  for (const q of seen) { q.sr.posZone.x = eye.x + q.u * q.d; q.sr.posZone.y = eye.y + q.v * q.d; }

  sorted.forEach((sr, idx) => {
    if (idx === 0) for (let a = 0; a < numArms; a++) armPrev[a] = sr.posZone;
    else {
      const arm = (idx - 1) % numArms;
      const stepInArm = Math.floor((idx - 1) / numArms) + 1;
      // Graceful curved logarithmic spiral arm filament (NO messy crossing spiderweb chords!)
      const prevPos = armPrev[arm];
      if (prevPos) pushCurvedArc(prevPos, sr.posZone, stepInArm === 1 ? 0.14 : 0.09, 5);
      armPrev[arm] = sr.posZone;
    }
  });

  // Spawn real 3D Fractal Related Word Satellites around the nucleus & inner spiral arms!
  const maxKanjiForWords = Math.min(sorted.length, focusKi >= 0 ? 8 : 11);
  for (let i = 0; i < maxKanjiForWords; i++) {
    const sr = sorted[i];
    const perKanji = i === 0 ? (focusKi >= 0 ? 4 : 3) : (i < 6 ? 2 : 1);
    const cands = (sr.words || [])
      .filter((wi) => !usedWords.has(wi))
      .map((wi) => ({ wi, row: wordRows[wi] }))
      .filter((x) => x.row && x.row[0] && x.row[0].length >= 2 && x.row[0].length <= 4)
      .sort((a, b) => (b.row[3] || 0) - (a.row[3] || 0));

    let added = 0;
    for (const item of cands) {
      if (added >= perKanji || wordSatellites.length >= 22) break;
      usedWords.add(item.wi);
      const outDir = sr.posZone.clone().sub(c);
      const baseAng = (i === 0)
        ? (added / Math.max(1, perKanji)) * TAU - 0.35
        : Math.atan2(outDir.y, outDir.x) + (added === 0 ? 0.48 : -0.48);
      const rOrb = i === 0 ? 11.4 : 8.6;
      const wp = new THREE.Vector3(
        sr.posZone.x + Math.cos(baseAng) * rOrb * 1.24,
        sr.posZone.y + Math.sin(baseAng) * rOrb * 0.72,
        sr.posZone.z + 2.4
      );
      wordSatellites.push({
        wi: item.wi,
        ki: sr.ki,
        text: item.row[0],
        reading: item.row[1] || '',
        meaning: String(item.row[2] || '').split(',')[0],
        pos: wp,
        parentPos: sr.posZone.clone(),
        isCore: i === 0,
      });
      // Delicate curved golden tether connecting parent kanji star -> its orbiting compound word!
      pushCurvedArc(sr.posZone, wp, 0.10, 3);
      added++;
    }
  }

  return { sorted, guideVerts, wordSatellites };
}
