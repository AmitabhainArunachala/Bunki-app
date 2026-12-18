import * as THREE from 'three';
import { rainyEvening } from './rainy-evening.js';
import { drawSignInk } from './sign-ink.js';
import { PALETTE } from './palette.js';
import {
  createPBRTextureSet,
  createRainGlassMaps,
  loadPhotorealTexture,
  upgradeMaterialWithPhotorealPBR,
  upgradeBuildingFacadePhotoreal,
} from './pbr-materials.js';
import { createCityColliderSystem } from './city-colliders.js';
import { COACH, WINDOW_Y, trainPosition, closestCarOffset, carriageLight, catchLetter, receiver, carriageGLSL } from './carriage-light.js';

const MINCHO = '"Shippori Mincho B1", "Hiragino Mincho ProN", "Yu Mincho", Georgia, serif';
const BRUSH  = '"Yuji Syuku", "Shippori Mincho B1", "Hiragino Mincho ProN", serif';
const SANS   = '"Hiragino Sans", "Noto Sans JP", system-ui, sans-serif';

function seeded(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// Ensure valid uv2 on any geometry that uses an aoMap (Three.js PBR contract!)
function ensureUv2(geo) {
  if (geo.attributes.uv && !geo.attributes.uv2) {
    geo.setAttribute('uv2', geo.attributes.uv.clone());
  }
  return geo;
}

// ============================================================================
// 1. V12 DETERMINISTIC AUTHORED KYOTO CRAFT & CULTURE BLUEPRINTS (N3-N1 CORPUS!)
// ============================================================================
const SHOP_BLUEPRINTS = [
  // ---- HERO 1: Foreground-Left Machiya Soba House ----
  {
    id: 'machiya-soba',
    establishmentType: 'soba',
    hero: true,
    side: -1,
    zCenter: 13.4,
    frontageM: 5.5,
    depthM: 8.8,
    storeys: 2,
    groundH: 2.85,
    upperH: 2.55,
    setbackX: 3.62,
    eaveProj: 0.80,
    recessDepth: 0.65,
    interiorDepth: 3.5,
    facadeMaterialSet: 'yakisugi-shikkui',
    interiorArchetype: 'soba',
    mainInteractiveText: '蕎麦',
    fallbackWords: ['蕎麦', '名物', '和食'],
    norenText: '蕎麦',
    subPlaqueText: '名物',
    lightTempHex: PALETTE.tempSoba,
    lightIntensity: 7.2,
    exteriorAccent: '#14233e',
    weatherSeed: 11,
  },
  // ---- HERO 2: Foreground-Right Kyoto Ceramics & Craft Atelier (陶器 · 工芸 N1/N2!) ----
  {
    id: 'tea-ceramics',
    establishmentType: 'tea',
    hero: true,
    side: 1,
    zCenter: 13.0,
    frontageM: 5.3,
    depthM: 8.6,
    storeys: 2,
    groundH: 2.85,
    upperH: 2.50,
    setbackX: 3.68,
    eaveProj: 0.78,
    recessDepth: 0.55,
    interiorDepth: 3.3,
    facadeMaterialSet: 'naturalCedar-shikkui',
    interiorArchetype: 'tea',
    mainInteractiveText: '陶器',
    fallbackWords: ['陶器', '工芸', '伝統'],
    norenText: '陶器',
    subPlaqueText: '工芸',
    glassDecalText: '陶器 · 伝統工芸',
    lightTempHex: PALETTE.tempTea,
    lightIntensity: 6.4,
    exteriorAccent: '#3d6658',
    weatherSeed: 23,
  },
  // ---- HERO 3: Mid-Left Antique Book & Calligraphy House (書物 · 書道 N3/N2!) ----
  {
    id: 'antique-bookshop',
    establishmentType: 'bookshop',
    hero: true,
    side: -1,
    zCenter: 6.8,
    frontageM: 4.9,
    depthM: 8.2,
    storeys: 2,
    groundH: 2.90,
    upperH: 2.65,
    setbackX: 3.74,
    eaveProj: 0.68,
    recessDepth: 0.52,
    interiorDepth: 3.5,
    facadeMaterialSet: 'timber-creamPlaster',
    interiorArchetype: 'bookshop',
    mainInteractiveText: '書物',
    fallbackWords: ['書物', '書店', '文学'],
    subPlaqueText: '書道',
    glassDecalText: '書物 · 文学堂',
    hoursText: '11:00–21:00',
    lightTempHex: PALETTE.tempBookshop,
    lightIntensity: 6.8,
    exteriorAccent: '#7a5a3a',
    weatherSeed: 37,
  },
  // ---- HERO 4: Mid-Right Showa Jazz Kissaten (喫茶店 · 音楽) ----
  {
    id: 'showa-kissaten',
    establishmentType: 'kissaten',
    hero: true,
    side: 1,
    zCenter: 6.0,
    frontageM: 5.6,
    depthM: 9.0,
    storeys: 2,
    groundH: 2.95,
    upperH: 2.75,
    setbackX: 3.60,
    eaveProj: 0.74,
    recessDepth: 0.58,
    interiorDepth: 3.6,
    facadeMaterialSet: 'greenTile-creamPlaster',
    interiorArchetype: 'kissaten',
    mainInteractiveText: '喫茶店',
    fallbackWords: ['喫茶店', '喫茶', '紅茶'],
    fasciaText: '喫茶店',
    glassDecalText: '音楽 · 紅茶',
    enamelText: '喫茶',
    lightTempHex: PALETTE.tempKissaten,
    lightIntensity: 7.0,
    exteriorAccent: '#1c3b32',
    weatherSeed: 47,
  },
  // ---- HERO 5: Deep-Left Traditional Kyoto Tavern (酒場 · 刺身 · 定食 N2/N1!) ----
  {
    id: 'traditional-izakaya',
    establishmentType: 'izakaya',
    hero: true,
    side: -1,
    zCenter: 0.5,
    frontageM: 4.4,
    depthM: 8.4,
    storeys: 2,
    groundH: 2.65,
    upperH: 2.45,
    setbackX: 3.56,
    eaveProj: 0.84,
    recessDepth: 0.62,
    interiorDepth: 3.4,
    facadeMaterialSet: 'yakisugi-wood',
    interiorArchetype: 'izakaya',
    mainInteractiveText: '酒場',
    fallbackWords: ['酒場', '刺身', '定食'],
    norenText: '酒場',
    subPlaqueText: '定食',
    lanternTexts: ['刺身', '酒場'],
    lightTempHex: PALETTE.tempIzakaya,
    lightIntensity: 7.4,
    exteriorAccent: '#983526',
    weatherSeed: 59,
  },
  // ---- HERO 6: Deep-Right Neighborhood Pharmacy & Clinic (薬局 · 医院 N2/N3!) ----
  {
    id: 'neighborhood-pharmacy',
    establishmentType: 'pharmacy',
    hero: true,
    side: 1,
    zCenter: -1.4,
    frontageM: 5.8,
    depthM: 9.2,
    storeys: 2,
    groundH: 3.00,
    upperH: 2.90,
    setbackX: 3.70,
    eaveProj: 0.65,
    recessDepth: 0.50,
    interiorDepth: 3.3,
    facadeMaterialSet: 'pharmacyTile',
    interiorArchetype: 'pharmacy',
    mainInteractiveText: '薬局',
    fallbackWords: ['薬局', '医院', '案内'],
    fasciaText: '京都薬局',
    hoursText: '9:00–20:30',
    lightTempHex: PALETTE.tempPharmacy,
    lightIntensity: 6.2,
    exteriorAccent: '#3d8873',
    weatherSeed: 71,
  },
  // ---- QUIET MA INTERVAL: Closed Showa Shutter Frontage ----
  {
    id: 'quiet-shutter-ma',
    establishmentType: 'closed',
    hero: true,
    side: -1,
    zCenter: -5.4,
    frontageM: 4.6,
    depthM: 8.0,
    storeys: 2,
    groundH: 2.75,
    upperH: 2.60,
    setbackX: 3.68,
    eaveProj: 0.62,
    recessDepth: 0.25,
    interiorDepth: 0.4,
    facadeMaterialSet: 'shutter-plaster',
    interiorArchetype: 'closed',
    mainInteractiveText: null,
    fallbackWords: [],
    lightTempHex: '#d9873f',
    lightIntensity: 0,
    exteriorAccent: '#2b3442',
    weatherSeed: 83,
  },
];

// Secondary Kyoto craft, theater, textile & artisan establishments (100% verified N3-N1 corpus words!)
const SECONDARY_BLUEPRINTS = [
  { id: 'back-kimono',  side: -1, zCenter: 20.6, frontageM: 5.2, storeys: 2, type: 'craft',   mainWord: '織物', style: 'machiya', temp: '#f0b86e' },
  { id: 'back-fan',     side:  1, zCenter: 20.2, frontageM: 5.2, storeys: 2, type: 'craft',   mainWord: '扇子', style: 'urban',   temp: '#e6ca96' },

  // Approaching crossing (z = -9..-38): rich N3-N1 Kyoto craft & cultural lane
  { id: 'sec-ryokan',   side:  1, zCenter: -9.6,  frontageM: 6.4, storeys: 3, type: 'ryokan',  mainWord: '旅館', style: 'machiya', temp: '#efa956' },
  { id: 'sec-textile',  side: -1, zCenter: -12.6, frontageM: 5.8, storeys: 2, type: 'craft',   mainWord: '織物', style: 'machiya', temp: '#f09e4c' },
  { id: 'sec-gallery',  side:  1, zCenter: -17.4, frontageM: 5.4, storeys: 3, type: 'gallery', mainWord: '絵画', style: 'urban',   temp: '#d5dde8' },
  { id: 'sec-sento',    side: -1, zCenter: -20.6, frontageM: 6.6, storeys: 2, type: 'sento',   mainWord: '温泉', style: 'machiya', temp: '#f0b05e' },
  { id: 'sec-carving',  side:  1, zCenter: -25.4, frontageM: 5.8, storeys: 3, type: 'craft',   mainWord: '彫刻', style: 'urban',   temp: '#e5c488' },
  { id: 'sec-wagashi',  side: -1, zCenter: -28.8, frontageM: 5.4, storeys: 2, type: 'sweets',  mainWord: '菓子', style: 'machiya', temp: '#f2c178' },
  { id: 'sec-theater',  side:  1, zCenter: -34.2, frontageM: 6.4, storeys: 4, type: 'theater', mainWord: '劇場', style: 'urban',   temp: '#eaab5c' },
  { id: 'sec-artisan',  side: -1, zCenter: -35.4, frontageM: 5.8, storeys: 3, type: 'craft',   mainWord: '職人', style: 'machiya', temp: '#e89d4e' },

  // Beyond crossing (z = -66..-106)
  { id: 'far-fan-l',    side: -1, zCenter: -68.0, frontageM: 6.8, storeys: 3, type: 'craft',   mainWord: '扇子', style: 'machiya', temp: '#efa656' },
  { id: 'far-museum-r', side:  1, zCenter: -68.5, frontageM: 6.6, storeys: 4, type: 'gallery', mainWord: '美術館', style: 'urban', temp: '#e8b66c' },
  { id: 'far-kimono-r', side:  1, zCenter: -77.5, frontageM: 7.2, storeys: 3, type: 'craft',   mainWord: '着物', style: 'urban',   temp: '#dfc89a' },
  { id: 'far-temple-l', side: -1, zCenter: -78.0, frontageM: 6.4, storeys: 2, type: 'machiya', mainWord: '寺院', style: 'machiya', temp: '#eca252' },
  { id: 'far-trad-r',   side:  1, zCenter: -92.0, frontageM: 8.2, storeys: 3, type: 'urban',   mainWord: '伝統', style: 'machiya', temp: '#ea9b48' },
];

// ============================================================================
// 2. V11 AUTHENTIC WEATHERED KYOTO SIGNAGE & GRAPHICS CANVAS GENERATORS
//    (ZERO flat white MS-Paint rectangles! Real dark yakisugi plaques, warm
//    slatted wooden andon lanterns, deep enamel, dyed cotton noren & chochin!)
// ============================================================================
function createWoodPlaqueTexture(text, subText = '', { darkWood = true, vertical = true } = {}) {
  const W = vertical ? 192 : 512;
  const H = vertical ? 512 : 144;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');

  // Deep weathered charred yakisugi or aged keyaki timber (never bright flat tan!)
  const g = ctx.createLinearGradient(0, 0, W, H);
  if (darkWood) {
    g.addColorStop(0, '#18120e');
    g.addColorStop(0.5, '#261c15');
    g.addColorStop(1, '#140f0c');
  } else {
    g.addColorStop(0, '#5a432d');
    g.addColorStop(0.55, '#473321');
    g.addColorStop(1, '#2f2115');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Fine organic woodgrain striations + knots + damp weathering
  for (let i = 0; i < (vertical ? W : H); i += 2) {
    const r = seeded(i * 9 + text.charCodeAt(0));
    ctx.fillStyle = r > 0.56 ? 'rgba(218,186,142,0.032)' : 'rgba(0,0,0,0.16)';
    if (vertical) ctx.fillRect(i, 0, 1.5, H);
    else ctx.fillRect(0, i, W, 1.5);
  }
  const damp = ctx.createLinearGradient(0, H * 0.65, 0, H);
  damp.addColorStop(0, 'rgba(0,0,0,0)');
  damp.addColorStop(1, 'rgba(4,4,6,0.48)');
  ctx.fillStyle = damp;
  ctx.fillRect(0, H * 0.65, W, H * 0.35);

  // Dark iron mounting edge bevel & subtle aged brass inner trim
  ctx.strokeStyle = 'rgba(8,8,10,0.72)';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, W - 8, H - 8);
  ctx.strokeStyle = darkWood ? 'rgba(212,178,118,0.22)' : 'rgba(20,14,10,0.42)';
  ctx.lineWidth = 2;
  ctx.strokeRect(12, 12, W - 24, H - 24);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chars = [...text];
  // Soft carved recessed shadow behind brushed antique gold/ivory kanji
  if (vertical) {
    const step = (H - 84) / Math.max(1, chars.length);
    const fs = Math.min(150, Math.floor(step * 0.86));
    ctx.font = `500 ${fs}px ${BRUSH}`;
    chars.forEach((ch, idx) => {
      const cy = 42 + step * (idx + 0.5);
      ctx.fillStyle = 'rgba(4,3,2,0.75)';
      ctx.fillText(ch, W * 0.5 + 2, cy + 3);
      ctx.fillStyle = darkWood ? '#f2deb0' : '#160f0a';
      drawSignInk(ctx, ch, W * 0.5, cy);
    });
  } else {
    const fs = Math.min(76, Math.floor((W - 48) / Math.max(2, chars.length) * 0.88));
    ctx.font = `500 ${fs}px ${MINCHO}`;
    ctx.fillStyle = 'rgba(4,3,2,0.75)';
    ctx.fillText(text, W * 0.5 + 2, H * 0.52 + 2);
    ctx.fillStyle = darkWood ? '#dfc89a' : '#160f0a';
    drawSignInk(ctx, text, W * 0.5, H * 0.52);
  }

  // Subtle vermilion artist hanko seal
  ctx.fillStyle = '#8f2c1f';
  ctx.fillRect(W - 34, H - 38, 16, 16);
  if (subText && vertical) {
    ctx.fillStyle = darkWood ? 'rgba(216,192,148,0.52)' : 'rgba(24,16,10,0.55)';
    ctx.font = `500 14px ${MINCHO}`;
    ctx.fillText(subText.slice(0, 6), W * 0.44, H - 28);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Authentic Kyoto wooden-frame slatted Andon lantern box (replaces bright white MS-Paint rectangles!)
function createAndonLanternTexture(text, subText = '', {
  coreHex = '#f0c074',
  midHex = '#b87638',
  edgeHex = '#4b2a14',
  inkHex = '#140c08',
  accentHex = '#982d1e',
} = {}) {
  const W = 224, H = 512;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');

  // Dark weathered charred cedar perimeter housing
  ctx.fillStyle = '#14100d';
  ctx.fillRect(0, 0, W, H);

  // Backlit hand-made washi paper panel with real incandescent center-to-corner falloff!
  const padX = 18, padY = 20;
  const g = ctx.createRadialGradient(W * 0.5, H * 0.44, 14, W * 0.5, H * 0.48, H * 0.52);
  g.addColorStop(0.0, coreHex);
  g.addColorStop(0.55, midHex);
  g.addColorStop(1.0, edgeHex);
  ctx.fillStyle = g;
  ctx.fillRect(padX, padY, W - padX * 2, H - padY * 2);

  // Fine organic washi paper fiber texture
  for (let y = padY; y < H - padY; y += 3) {
    ctx.fillStyle = seeded(y * 11 + text.charCodeAt(0)) > 0.5 ? 'rgba(255,244,218,0.04)' : 'rgba(32,16,6,0.06)';
    ctx.fillRect(padX, y, W - padX * 2, 1.5);
  }

  // Traditional wooden lattice muntins (top/bottom crossbars)
  ctx.fillStyle = '#18120e';
  ctx.fillRect(padX, padY + 34, W - padX * 2, 6);
  ctx.fillRect(padX, H - padY - 52, W - padX * 2, 6);

  // Sumi-e brush calligraphy
  const chars = [...text];
  const topY = padY + 46;
  const usableH = H - padY * 2 - 104;
  const stepY = usableH / Math.max(1, chars.length);
  const fs = Math.min(158, Math.floor(stepY * 0.92));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `500 ${fs}px ${BRUSH}`;
  ctx.fillStyle = inkHex;
  chars.forEach((ch, idx) => drawSignInk(ctx, ch, W * 0.5, topY + stepY * (idx + 0.5)));

  // Small crimson hanko stamp + quiet reading below crossbar
  ctx.fillStyle = accentHex;
  ctx.fillRect(W - padX - 24, H - padY - 34, 14, 14);
  if (subText) {
    ctx.fillStyle = 'rgba(20,12,8,0.72)';
    ctx.font = `500 15px ${MINCHO}`;
    ctx.fillText(subText.slice(0, 7), W * 0.44, H - padY - 26);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createBacklitFasciaTexture(text, {
  bgCore = '#182b24',
  bgEdge = '#0c1613',
  fgHex = '#e6d6b4',
  accentHex = '#b38b4d',
  sub = '',
} = {}) {
  const W = 512, H = 144;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');

  // Dark weathered steel/brass bezel housing
  ctx.fillStyle = '#111419';
  ctx.fillRect(0, 0, W, H);
  // Restrained internal backlighting gradient (never glaring uniform flat white!)
  const g = ctx.createRadialGradient(W * 0.5, H * 0.48, 20, W * 0.5, H * 0.5, W * 0.56);
  g.addColorStop(0, bgCore);
  g.addColorStop(1, bgEdge);
  ctx.fillStyle = g;
  ctx.fillRect(10, 10, W - 20, H - 20);

  // Subtle grime & rain shadow along upper lip
  const grime = ctx.createLinearGradient(0, 10, 0, 42);
  grime.addColorStop(0, 'rgba(0,0,0,0.42)');
  grime.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grime;
  ctx.fillRect(10, 10, W - 20, 32);

  // Fine metallic architectural pinstripe
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, W - 32, H - 32);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fgHex;
  const fs = text.length <= 3 ? 88 : text.length <= 5 ? 74 : 52;
  ctx.font = `500 ${fs}px ${MINCHO}`;
  drawSignInk(ctx, text, W * 0.5, sub ? H * 0.46 : H * 0.52);
  if (sub) {
    ctx.fillStyle = accentHex;
    ctx.font = `500 15px ${SANS}`;
    ctx.fillText(sub, W * 0.5, H * 0.84);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createKanbanSignTexture(text, subText = '', {
  bgTop = '#1c2f28',
  bgBot = '#0f1b17',
  fgHex = '#e6d8ba',
  accentHex = '#b38a4d',
  pharmacyCross = false,
} = {}) {
  const W = 208, H = 512;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');

  // Weathered dark wrought-iron box frame
  ctx.fillStyle = '#11151b';
  ctx.fillRect(0, 0, W, H);
  const pad = 12;
  const g = ctx.createRadialGradient(W * 0.5, H * 0.45, 16, W * 0.5, H * 0.5, H * 0.54);
  g.addColorStop(0, bgTop);
  g.addColorStop(1, bgBot);
  ctx.fillStyle = g;
  ctx.fillRect(pad, pad, W - pad * 2, H - pad * 2);

  // Subtle patina streaks & rain darkening along bottom
  const rEdge = ctx.createLinearGradient(0, H - 72, 0, H);
  rEdge.addColorStop(0, 'rgba(0,0,0,0)');
  rEdge.addColorStop(1, 'rgba(4,6,8,0.44)');
  ctx.fillStyle = rEdge;
  ctx.fillRect(pad, H - 72, W - pad * 2, 60);

  ctx.strokeStyle = 'rgba(218,196,154,0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(pad + 6, pad + 6, W - (pad + 6) * 2, H - (pad + 6) * 2);

  let topOff = 40;
  if (pharmacyCross) {
    ctx.fillStyle = '#338d6f';
    ctx.fillRect(W * 0.5 - 24, 38, 48, 14);
    ctx.fillRect(W * 0.5 - 7, 21, 14, 48);
    topOff = 88;
  }

  const chars = [...text];
  const usableH = H - topOff - 72;
  const stepY = usableH / Math.max(1, chars.length);
  const fs = Math.min(150, Math.floor(stepY * 0.90));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `500 ${fs}px ${MINCHO}`;
  ctx.fillStyle = fgHex;
  chars.forEach((ch, idx) => drawSignInk(ctx, ch, W * 0.5, topOff + stepY * (idx + 0.5)));

  if (!pharmacyCross) {
    ctx.fillStyle = accentHex;
    ctx.fillRect(W - 38, H - 46, 16, 16);
  }
  if (subText) {
    ctx.fillStyle = 'rgba(225,212,188,0.62)';
    ctx.font = `500 14px ${MINCHO}`;
    ctx.fillText(subText.slice(0, 7), W * 0.44, H - 36);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createChochinTexture(text, baseHex = '#8c2315', glowHex = '#f5a654') {
  const W = 512, H = 512;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');

  // Authentic oiled washi paper translucent radial glow (bright incandescent core -> smoked dark bamboo ends!)
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.00, '#180906');
  g.addColorStop(0.16, baseHex);
  g.addColorStop(0.48, glowHex);
  g.addColorStop(0.54, glowHex);
  g.addColorStop(0.84, baseHex);
  g.addColorStop(1.00, '#180906');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Horizontal warm core shimmer band
  const core = ctx.createRadialGradient(W * 0.25, H * 0.5, 12, W * 0.25, H * 0.5, 145);
  core.addColorStop(0, 'rgba(255,244,205,0.45)');
  core.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, W * 0.5, H);
  const core2 = ctx.createRadialGradient(W * 0.75, H * 0.5, 12, W * 0.75, H * 0.5, 145);
  core2.addColorStop(0, 'rgba(255,244,205,0.45)');
  core2.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = core2;
  ctx.fillRect(W * 0.5, 0, W * 0.5, H);

  // Fine dark bamboo spiral ribs
  ctx.fillStyle = 'rgba(20,8,4,0.42)';
  for (let y = 42; y < H - 42; y += 22) ctx.fillRect(0, y, W, 2.5);
  // Black urushi lacquer end caps
  ctx.fillStyle = '#0e0b0a';
  ctx.fillRect(0, 0, W, 40);
  ctx.fillRect(0, H - 40, W, 40);

  const chars = [...text].slice(0, 3);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#120a07';
  const fs = chars.length === 1 ? 164 : chars.length === 2 ? 116 : 84;
  ctx.font = `500 ${fs}px ${BRUSH}`;
  for (const cx of [W * 0.25, W * 0.75]) {
    if (chars.length === 1) drawSignInk(ctx, chars[0], cx, H * 0.52);
    else if (chars.length === 2) {
      drawSignInk(ctx, chars[0], cx, H * 0.36);
      drawSignInk(ctx, chars[1], cx, H * 0.66);
    } else {
      drawSignInk(ctx, chars[0], cx, H * 0.27);
      drawSignInk(ctx, chars[1], cx, H * 0.51);
      drawSignInk(ctx, chars[2], cx, H * 0.75);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createNorenTexture(text, { clothTop = '#101d36', clothBot = '#192b4c', inkHex = '#eae2d0', glowHem = 'rgba(245,176,92,0.16)' } = {}) {
  const W = 512, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  // 3 split hand-dyed linen panels with real gaps & subtle cloth fold shading!
  const gaps = [[0, 164], [174, 338], [348, 512]];
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, clothTop);
  g.addColorStop(1, clothBot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, 42);
  for (const [x0, x1] of gaps) {
    ctx.fillStyle = g;
    ctx.fillRect(x0, 40, x1 - x0, H - 40);
    // Subtle vertical cloth drape fold shadows
    const fold = ctx.createLinearGradient(x0, 0, x1, 0);
    fold.addColorStop(0.0, 'rgba(0,0,0,0.22)');
    fold.addColorStop(0.28, 'rgba(255,255,255,0.03)');
    fold.addColorStop(0.72, 'rgba(0,0,0,0.08)');
    fold.addColorStop(1.0, 'rgba(0,0,0,0.24)');
    ctx.fillStyle = fold;
    ctx.fillRect(x0, 40, x1 - x0, H - 40);
    // Subtle warm backlit shop glow seeping through bottom linen hem
    const hem = ctx.createLinearGradient(0, H * 0.62, 0, H);
    hem.addColorStop(0, 'rgba(0,0,0,0)');
    hem.addColorStop(1, glowHem);
    ctx.fillStyle = hem;
    ctx.fillRect(x0, H * 0.62, x1 - x0, H * 0.38);
  }

  // Woven horizontal slub cotton grain
  for (let y = 0; y < H; y += 3) {
    ctx.fillStyle = seeded(y * 7) > 0.5 ? 'rgba(255,245,230,0.028)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, W, 1);
  }

  // Restrained family crest circles (kamon) on flanking panels
  ctx.strokeStyle = 'rgba(234,226,208,0.26)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(82, 142, 24, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(430, 142, 24, 0, Math.PI * 2); ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = inkHex;
  const fs = text.length <= 1 ? 124 : text.length <= 2 ? 102 : 78;
  ctx.font = `500 ${fs}px ${BRUSH}`;
  drawSignInk(ctx, text, W * 0.5, H * 0.56);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ============================================================================
// 2B. V11 TRUE GLSL PARALLAX INTERIOR MAPPING SHADER
//     Projects real 16:9 photorealistic Kyoto shop interiors with genuine 3D
//     optical depth behind rain-streaked glass & 3D wooden koshi slats!
//     (ZERO procedural cylinder stools, ZERO flat ctx.fillRect boxes!)
// ============================================================================
function createParallaxInteriorMaterial(photoTex, {
  roomDepth = 0.28,
  glowBoost = 1.05,
  tintHex = '#ffffff',
} = {}) {
  return new THREE.ShaderMaterial({
    transparent: false,
    depthWrite: true,
    side: THREE.FrontSide,
    uniforms: {
      uPhoto: { value: photoTex },
      uRoomDepth: { value: roomDepth },
      uGlowBoost: { value: glowBoost },
      uTint: { value: new THREE.Color(tintHex) },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldRight;
      varying vec3 vWorldUp;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        // PlaneGeometry local axes: +X = uv.x right, +Y = uv.y up, +Z = outward street normal
        vWorldRight  = normalize(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0));
        vWorldUp     = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
        vWorldNormal = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uPhoto;
      uniform float uRoomDepth;
      uniform float uGlowBoost;
      uniform float uWetReturn;
      ${carriageGLSL}
      uniform vec3  uTint;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldRight;
      varying vec3 vWorldUp;

      void main() {
        // Compute physically correct view ray from camera into the recessed shop interior!
        vec3 V = normalize(cameraPosition - vWorldPos);
        float vx = dot(-V, vWorldRight);
        float vy = dot(-V, vWorldUp);
        float vz = max(0.36, dot(V, vWorldNormal));

        // Smooth edge-zeroed depth profile: edges pin cleanly to the real 3D doorway frame
        // while the deep center shifts with unmistakable 3D architectural parallax!
        float edgeX = min(vUv.x, 1.0 - vUv.x);
        float edgeY = min(vUv.y, 1.0 - vUv.y);
        float interiorMask = smoothstep(0.0, 0.24, edgeX) * smoothstep(0.0, 0.22, edgeY);
        float d = uRoomDepth * (0.28 + 0.72 * interiorMask);

        vec2 pOffset = clamp(vec2(vx, vy) * (d / vz), vec2(-0.18, -0.14), vec2(0.18, 0.14));
        // Mild zoom-in margin (0.86..0.92) so oblique parallax rays always sample rich interior pixels!
        vec2 centered = (vUv - 0.5) * 0.86 + 0.5;
        vec2 sampleUv = clamp(centered + pOffset, vec2(0.008), vec2(0.992));

        // WebGL2 SRGB8_ALPHA8 hardware-decodes sRGB -> Linear automatically!
        vec3 col = texture2D(uPhoto, sampleUv).rgb * uTint * uGlowBoost;

        // Subtle physical doorway reveal shadow (lintel overhang + jamb occlusion)
        float lintelAO = mix(0.42, 1.0, smoothstep(0.0, 0.22, 1.0 - vUv.y));
        float jambAO   = mix(0.62, 1.0, smoothstep(0.0, 0.14, edgeX));
        float floorAO  = mix(0.66, 1.0, smoothstep(0.0, 0.10, vUv.y));
        col *= lintelAO * jambAO * floorAO;

        // Gentle oblique glass Fresnel reflection of Kyoto night blue-hour mist
        float grazing = pow(1.0 - clamp(dot(V, vWorldNormal), 0.0, 1.0), 3.6);
        col += vec3(0.018, 0.032, 0.062) * grazing * 0.75;

        // Grazing rays pick up individual windows. A much softer return from
        // the wet threshold warms only the foot of the glass, behind the slats.
        vec3 coach = coachImage(vWorldPos, reflect(-V, normalize(vWorldNormal)), 0.021);
        col += coach * (0.035 + 0.13 * grazing) * jambAO * lintelAO;
        col += vec3(0.060, 0.039, 0.018) * uWetReturn * jambAO
             * (1.0 - smoothstep(0.08, 0.72, vUv.y)) * (0.35 + 0.65 * grazing);

        // Very subtle warm interior candle/lamp breathing (<2.5%, calm & organic)
        col *= 0.985 + 0.015 * sin(uTime * 1.4 + vWorldPos.z * 0.7);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function createGlassDecalTexture(title, sub = '', color = '#f0dec0') {
  const W = 512, H = 192;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.font = `500 ${title.length <= 3 ? 66 : 44}px ${MINCHO}`;
  drawSignInk(ctx, title, W * 0.5, sub ? H * 0.44 : H * 0.52);
  if (sub) {
    ctx.fillStyle = 'rgba(235,225,205,0.72)';
    ctx.font = `400 22px ${SANS}`;
    ctx.fillText(sub, W * 0.5, H * 0.78);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Secondary & skyline fallback facade atlas (upgraded asynchronously with kyoto-secondary-facade.jpg!)
function createDistantBuildingAtlas(style = 'machiya', seed = 1) {
  const W = 512, H = 512;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');

  // Readable moonlit Kyoto slate-indigo plaster / weathered timber walls (NEVER pitch black!)
  ctx.fillStyle = style === 'machiya' ? '#2a2d36' : '#243144';
  ctx.fillRect(0, 0, W, H);
  // Subtle masonry / cedar siding texture
  for (let y = 0; y < H; y += 24) {
    ctx.fillStyle = y % 48 === 0 ? 'rgba(210,226,248,0.035)' : 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, y, W, 3);
  }
  if (style === 'machiya') {
    for (let x = 0; x < W; x += 18) {
      ctx.fillStyle = seeded(x + seed * 7) > 0.5 ? 'rgba(255,236,210,0.025)' : 'rgba(0,0,0,0.16)';
      ctx.fillRect(x, 0, 14, H);
    }
  }

  const eCv = document.createElement('canvas');
  eCv.width = W; eCv.height = H;
  const eCtx = eCv.getContext('2d');
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, W, H);

  const rows = 4;
  const cols = style === 'machiya' ? 3 : 4;
  const padX = 34, gapX = 26;
  const ww = (W - padX * 2 - gapX * (cols - 1)) / cols;
  const wh = 62;

  for (let r = 0; r < rows; r++) {
    const wy = 28 + r * 124;
    // Floor cornice beam & subtle wet shadow underneath
    ctx.fillStyle = '#151c28';
    ctx.fillRect(0, wy + wh + 18, W, 14);
    ctx.fillStyle = 'rgba(165,195,235,0.09)';
    ctx.fillRect(0, wy + wh + 16, W, 2);

    for (let c = 0; c < cols; c++) {
      const wx = padX + c * (ww + gapX);
      const roll = seeded(seed * 53 + r * 17 + c * 7);
      // Restrained Kyoto evening window ratio (~34% softly lit with interior shading, ~66% dark sky-reflecting glass!)
      if (roll > 0.66) {
        const warm = roll > 0.76;
        const wg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        wg.addColorStop(0, warm ? '#c28546' : '#6c92ad');
        wg.addColorStop(0.55, warm ? '#8a5428' : '#43647d');
        wg.addColorStop(1, warm ? '#4e2b14' : '#263c50');
        ctx.fillStyle = wg;
        ctx.fillRect(wx, wy, ww, wh);
        eCtx.fillStyle = wg;
        eCtx.fillRect(wx, wy, ww, wh);

        // Curtains / shoji lattice / venetian blinds breaking up flat rectangles!
        ctx.fillStyle = '#141720';
        eCtx.fillStyle = '#000000';
        ctx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
        eCtx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
        ctx.fillRect(wx, wy + wh * 0.55, ww, 3);
        eCtx.fillRect(wx, wy + wh * 0.55, ww, 3);
        if (style === 'machiya') {
          for (let lx = wx + 14; lx < wx + ww; lx += 14) {
            ctx.fillRect(lx, wy, 2.5, wh);
            eCtx.fillRect(lx, wy, 2.5, wh);
          }
        } else {
          for (let by = wy + 6; by < wy + wh * 0.52; by += 8) {
            ctx.fillRect(wx + 2, by, ww - 4, 2.5);
            eCtx.fillRect(wx + 2, by, ww - 4, 2.5);
          }
        }
      } else {
        const dg = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
        dg.addColorStop(0, '#223654');
        dg.addColorStop(1, '#111c2e');
        ctx.fillStyle = dg;
        ctx.fillRect(wx, wy, ww, wh);
      }
      ctx.strokeStyle = '#0f141e';
      ctx.lineWidth = 5;
      ctx.strokeRect(wx, wy, ww, wh);
    }
  }

  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(eCv);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = 4;

  return { map, emissiveMap };
}

function createVendingMachineTexture() {
  const W = 256, H = 512;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#242b36';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#3c485a';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  const sg = ctx.createLinearGradient(0, 22, 0, 290);
  sg.addColorStop(0, '#c8e0ea');
  sg.addColorStop(0.55, '#e8f1f5');
  sg.addColorStop(1, '#a2c2d0');
  ctx.fillStyle = sg;
  ctx.fillRect(18, 22, W - 36, 268);

  const cans = ['#2d6d4c', '#c94032', '#2f659c', '#d49a38', '#447a5e', '#b85038'];
  for (let row = 0; row < 3; row++) {
    const ry = 46 + row * 82;
    for (let c = 0; c < 6; c++) {
      const cx = 28 + c * 34;
      ctx.fillStyle = cans[(row * 6 + c) % cans.length];
      ctx.fillRect(cx, ry, 22, 46);
      ctx.fillStyle = 'rgba(255,255,255,0.38)';
      ctx.fillRect(cx + 3, ry + 4, 4, 38);
    }
    ctx.fillStyle = row === 2 ? '#c74735' : '#2f7ab5';
    ctx.fillRect(22, ry + 52, W - 44, 10);
  }
  ctx.fillStyle = '#121822';
  ctx.fillRect(18, 306, W - 36, 182);
  ctx.fillStyle = 'rgba(225,238,244,0.82)';
  ctx.font = `500 22px ${MINCHO}`;
  ctx.textAlign = 'center';
  ctx.fillText('珈琲 · 茶 · 水', W * 0.5, 344);
  ctx.fillStyle = '#080b10';
  ctx.fillRect(32, 388, W - 64, 72);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTrainCarTexture() {
  const W = 512, H = 128;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');

  // Brushed Kyoto commuter stainless body + Hankyu/Keihan-inspired teal & brass livery band
  ctx.fillStyle = '#253142';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(210,226,245,0.12)';
  ctx.fillRect(0, 8, W, 12);
  ctx.fillStyle = '#2d6878';
  ctx.fillRect(0, H * 0.66, W, 10);
  ctx.fillStyle = '#c9a058';
  ctx.fillRect(0, H * 0.66 + 10, W, 3);

  const slots = [
    { x: 16, w: 68, door: false },
    { x: 96, w: 46, door: true },
    { x: 154, w: 88, door: false },
    { x: 254, w: 46, door: true },
    { x: 312, w: 88, door: false },
    { x: 412, w: 46, door: true },
    { x: 466, w: 32, door: false },
  ];
  for (const s of slots) {
    if (s.door) {
      ctx.strokeStyle = 'rgba(8,12,18,0.75)';
      ctx.lineWidth = 2;
      ctx.strokeRect(s.x, 12, s.w, 104);
      ctx.beginPath(); ctx.moveTo(s.x + s.w * 0.5, 12); ctx.lineTo(s.x + s.w * 0.5, 116); ctx.stroke();
    }
    const wy = s.door ? 20 : 22;
    const wh = s.door ? 48 : 44;
    const wg = ctx.createLinearGradient(s.x, wy, s.x, wy + wh);
    wg.addColorStop(0, s.door ? '#fff9e9' : '#fff1cf');
    wg.addColorStop(0.55, s.door ? '#f8dfb0' : '#eac076');
    wg.addColorStop(1, '#a87436');
    ctx.fillStyle = wg;
    ctx.fillRect(s.x + 3, wy, s.w - 6, wh);
    ctx.fillStyle = 'rgba(255,249,228,0.64)';
    ctx.fillRect(s.x + 4, wy + 1, s.w - 8, 2);
    if (s.door) {
      ctx.fillStyle = '#27303b';
      ctx.fillRect(s.x + s.w * 0.5 - 1.6, wy, 3.2, wh);
    }
    // Mullion + overhead strap + subtle passenger silhouette
    ctx.fillStyle = 'rgba(22,18,20,0.44)';
    if (!s.door) {
      ctx.fillRect(s.x + 6, wy + 5, s.w - 12, 2.5);
      const seat = s.x === 154 || s.x === 466 ? 0.62 : 0.36;
      ctx.beginPath(); ctx.arc(s.x + s.w * seat, wy + 25, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(s.x + s.w * seat - 7, wy + 31, 14, 13);
    }
  }
  // Small LED destination board above center door
  ctx.fillStyle = '#0a0d12';
  ctx.fillRect(262, 12, 30, 7);
  ctx.fillStyle = '#f0a648';
  ctx.fillRect(266, 14, 22, 3);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A box whose pattern keeps its true size on every face, however long the box is (a kerb of 66 m is not one tile pulled out). */
function boxAtScale(w, h, d, unit = 1.1) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];   // +x -x +y -y +z -z
  for (let i = 0; i < uv.count; i++) {
    const [a, b] = size[Math.floor(i / 4)];
    uv.setXY(i, uv.getX(i) * (a / unit), uv.getY(i) * (b / unit));
  }
  return geo;
}

/** 菰樽: a sake barrel in its woven straw, roped, with its name brushed on it. The same name goes round it three times. */
function createSakeBarrelTexture(name, ink = '#1a130c', band = '#8f2c1f') {
  const W = 1024, H = 320;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#d9c795'); g.addColorStop(0.5, '#e6d7a9'); g.addColorStop(1, '#b59f6c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 4) {   // the straw itself
    ctx.fillStyle = seeded(x * 3 + 5) > 0.5 ? 'rgba(96,70,30,0.16)' : 'rgba(255,248,214,0.14)';
    ctx.fillRect(x, 0, 1.6, H);
  }
  for (let y = 22; y < H; y += 34) { ctx.fillStyle = 'rgba(84,58,24,0.20)'; ctx.fillRect(0, y, W, 2); }
  const rope = (y, t) => {
    ctx.fillStyle = '#8a6c36'; ctx.fillRect(0, y, W, t);
    for (let x = -t; x < W; x += t) { ctx.strokeStyle = 'rgba(245,226,170,0.62)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y + t); ctx.lineTo(x + t, y); ctx.stroke(); }
  };
  rope(8, 16); rope(H - 26, 16);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let k = 0; k < 3; k++) {
    const cx = (k + 0.5) * (W / 3);
    ctx.fillStyle = band;
    ctx.beginPath(); ctx.arc(cx, H * 0.5, 112, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f3e7c4';
    ctx.beginPath(); ctx.arc(cx, H * 0.5, 101, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ink;
    ctx.font = `700 158px ${BRUSH}`;
    ctx.fillText(name, cx, H * 0.52);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/** A far block at night: floors, dark panes, a moonlit corner, and here and there somebody still up. */
function createTowerFace(seed, lit = 0.16) {
  const W = 256, H = 512, cols = 11, rows = 26;
  const make = () => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; return cv; };
  const a = make(), b = make();
  const ca = a.getContext('2d'), cb = b.getContext('2d');
  const wall = ca.createLinearGradient(0, 0, W, H);
  wall.addColorStop(0, '#9fb4d2'); wall.addColorStop(1, '#5f7797');
  ca.fillStyle = wall; ca.fillRect(0, 0, W, H);
  cb.fillStyle = '#000'; cb.fillRect(0, 0, W, H);
  const cw = (W - 20) / cols, rh = (H - 22) / rows;
  for (let r = 0; r < rows; r++) {
    ca.fillStyle = 'rgba(10,18,34,0.34)'; ca.fillRect(0, 14 + r * rh + rh * 0.74, W, 2);
    for (let c = 0; c < cols; c++) {
      const x = 10 + c * cw + cw * 0.18, y = 14 + r * rh + rh * 0.14, w = cw * 0.64, h = rh * 0.52;
      const roll = seeded(seed * 53 + r * 17 + c * 7);
      // whole corners of a block have gone to bed, others have not
      const awake = seeded(seed * 11 + Math.floor(r / 4) * 23 + Math.floor(c / 3) * 41);
      const on = roll < lit * (awake < 0.45 ? 0.25 : awake < 0.8 ? 1.0 : 2.4);
      const half = on && seeded(seed * 3 + r * 29 + c) > 0.55 ? 0.5 : 1;   // a curtain half drawn
      ca.fillStyle = '#25364f';
      ca.fillRect(x, y, w, h);
      if (!on) continue;
      const pick = seeded(seed * 31 + r * 5 + c * 3);
      cb.fillStyle = pick < 0.62 ? '#f2b765' : pick < 0.86 ? '#f3e2bd' : '#9fc4d8';
      cb.globalAlpha = 0.22 + Math.pow(seeded(r * 3 + c * 11 + seed), 1.6) * 0.78;
      cb.fillRect(x, y, w * half, h);
      cb.globalAlpha = 1;
    }
  }
  // the edges the moon finds
  ca.fillStyle = 'rgba(206,224,250,0.80)'; ca.fillRect(0, 0, 3, H); ca.fillRect(0, 0, W, 4);
  ca.fillStyle = 'rgba(8,14,26,0.55)'; ca.fillRect(W - 4, 0, 4, H);
  const wrap = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  return { map: wrap(a), emissiveMap: wrap(b) };
}

function createHaloTexture() {
  const S = 128;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(S, S);
  const half = S * 0.5;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r2 = dx * dx + dy * dy;
      const edge = Math.max(0, 1 - Math.sqrt(r2));
      // Tight core + short near glow + restrained far glow (zero hazy wash!)
      const a = (Math.exp(-r2 * 14.0) * 0.72 + Math.exp(-r2 * 5.2) * 0.28) * Math.min(1, edge * 4.5);
      const idx = (y * S + x) * 4;
      img.data[idx + 0] = 255;
      img.data[idx + 1] = 255;
      img.data[idx + 2] = 255;
      img.data[idx + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.needsUpdate = true;
  return tex;
}

function createPagodaRoofGeometry(baseW, topW, height) {
  const geo = new THREE.BufferGeometry();
  const rings = 5;
  const verts = [];
  const indices = [];
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const flare = Math.pow(1 - t, 1.58);
    const half = (topW + (baseW - topW) * flare) * 0.5;
    const y = Math.pow(t, 0.78) * height + Math.pow(1 - t, 3.0) * (height * 0.24);
    verts.push(
      -half, y, -half,
       half, y, -half,
       half, y,  half,
      -half, y,  half
    );
  }
  for (let r = 0; r < rings; r++) {
    for (let side = 0; side < 4; side++) {
      const next = (side + 1) % 4;
      const a = r * 4 + side, b = r * 4 + next;
      const c = (r + 1) * 4 + next, d = (r + 1) * 4 + side;
      indices.push(a, b, c, a, c, d);
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// 3. V11 PHOTOREALISTIC WET KYOTO ISHIDATAMI STREET SHADER
//    - Samples real photographed dark basalt Kyoto flagstones (mat-wet-ishidatami.jpg)!
//    - Derives crisp stone micro-normals from texture gradients for realistic puddles & rain!
//    - Dry/damp center stones stay dark rough basalt; gutter puddles reflect glowing shops!
// ============================================================================
function createWetCobblestoneMaterial(lightPosArr, lightColArr, stoneTex = null) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uFade: { value: 1.0 },
      uReflTex: { value: null },
      uHasRefl: { value: 0.0 },
      uStoneTex: { value: stoneTex },
      uHasStone: { value: stoneTex ? 1.0 : 0.0 },
      uLightPos: { value: lightPosArr },
      uLightCol: { value: lightColArr },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec4 vClipPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vClipPos = projectionMatrix * viewMatrix * wp;
        gl_Position = vClipPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float     uTime;
      uniform float     uFade;
      uniform sampler2D uReflTex;
      uniform float     uHasRefl;
      uniform sampler2D uStoneTex;
      uniform float     uHasStone;
      uniform vec3      uLightPos[16];
      uniform vec3      uLightCol[16];
      ${carriageGLSL}
      varying vec3      vWorldPos;
      varying vec4      vClipPos;

      float h21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float n2(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(h21(i), h21(i + vec2(1,0)), f.x),
          mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * n2(p); p *= 2.04; a *= 0.48; }
        return v;
      }
      float rainRing(vec2 p, float scale, float speed) {
        vec2 cell = floor(p * scale);
        vec2 f = fract(p * scale) - 0.5;
        float rnd = h21(cell);
        float age = fract(uTime * speed + rnd * 7.3);
        float rad = age * 0.45;
        float ring = exp(-pow((length(f) - rad) * 32.0, 2.0));
        return ring * (1.0 - age) * step(0.52, rnd);
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float absX = abs(p.x);
        float distFromCenter = length(p - vec2(0.0, -45.0));

        // Crossing zone: z in [-62, -40]
        float inCrossing = smoothstep(-63.5, -60.5, p.y) * (1.0 - smoothstep(-41.5, -38.5, p.y));

        // Sample REAL photographed Kyoto dark basalt ishidatami flagstones!
        vec2 sUv = p * 0.36;
        vec3 photoStone = vec3(0.025, 0.030, 0.038);
        vec2 stoneSlope = vec2(0.0);
        float mortar = 0.85;
        if (uHasStone > 0.5) {
          vec3 s0 = texture2D(uStoneTex, sUv).rgb;
          // Secondary rotated octave breaks long-distance tiling subtly
          vec3 sFar = texture2D(uStoneTex, vec2(sUv.y * 0.63 + 0.37, -sUv.x * 0.63 + 0.19)).rgb;
          float farMix = smoothstep(22.0, 68.0, length(cameraPosition - vWorldPos)) * 0.35;
          photoStone = mix(s0, sFar, farMix);

          float lumC = dot(s0, vec3(0.299, 0.587, 0.114));
          float lumX = dot(texture2D(uStoneTex, sUv + vec2(0.008, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
          float lumY = dot(texture2D(uStoneTex, sUv + vec2(0.0, 0.008)).rgb, vec3(0.299, 0.587, 0.114));
          stoneSlope = vec2(lumX - lumC, lumY - lumC) * 1.45 * (1.0 - inCrossing);
          // Dark recessed mossy mortar joints detected directly from stone scan luminance!
          mortar = mix(smoothstep(0.012, 0.048, lumC), 0.90 + 0.10 * n2(p * 4.5), inCrossing);
        }

        // Side stormwater drainage channel along curbs (|x| ~ 2.75..3.05) + slotted iron grates!
        float drainStrip = smoothstep(2.68, 2.74, absX) * (1.0 - smoothstep(3.04, 3.10, absX)) * (1.0 - inCrossing);
        float grateSlats = smoothstep(0.30, 0.42, fract(p.y * 7.5));
        vec2 mhPos = vec2(0.45, 7.2);
        float mhD = length(p - mhPos);
        float manhole = (1.0 - smoothstep(0.36, 0.40, mhD)) * (1.0 - inCrossing);
        float mhRing = exp(-pow((mhD - 0.34) * 38.0, 2.0));

        // Irregular gutter-biased standing water puddles (center crown stays darker, drier & ROUGHER!)
        float gutterBias = smoothstep(1.25, 2.75, absX) * (1.0 - smoothstep(2.95, 3.45, absX)) * (1.0 - inCrossing);
        float pNoise = fbm(p * 0.24 + vec2(3.1, 1.7));
        float puddleMask = smoothstep(0.55, 0.77, pNoise + gutterBias * 0.26) * (1.0 - drainStrip * 0.7);
        float stoneRoughness = mix(0.76 - mortar * 0.12, 0.08, puddleMask);
        float wetGloss = mix(0.16, 0.88, puddleMask) * (0.38 + 0.62 * mortar);
        float rings = (rainRing(p, 0.95, 0.95) + rainRing(p + vec2(2.9, 4.1), 1.35, 1.25)) * smoothstep(0.52, 0.86, puddleMask);

        // Night-calibrated moonlit Kyoto basalt stone albedo (wet dark charcoal-indigo, never beige!)
        vec3 asphaltCol = vec3(0.013, 0.017, 0.025) * (0.76 + 0.28 * n2(p * 3.8));
        vec3 stoneNight = photoStone * vec3(0.24, 0.29, 0.38) * (0.58 + 0.42 * mortar);
        vec3 baseStone = mix(stoneNight, asphaltCol, inCrossing);
        baseStone = mix(baseStone, vec3(0.007, 0.010, 0.015) * (0.45 + 0.55 * grateSlats), drainStrip * 0.88);
        baseStone = mix(baseStone, vec3(0.014, 0.018, 0.026) + vec3(0.012) * mhRing, manhole * 0.85);

        // Weathered crosswalk stripes & yellow tactile tenji paving at the crossing (z = -40..-62)
        float cw1 = smoothstep(-44.8, -44.4, p.y) * (1.0 - smoothstep(-40.8, -40.4, p.y));
        float cw2 = smoothstep(-61.2, -60.8, p.y) * (1.0 - smoothstep(-57.2, -56.8, p.y));
        float cwBar = smoothstep(0.16, 0.24, fract(p.x * 0.65)) * (1.0 - smoothstep(0.66, 0.74, fract(p.x * 0.65)));
        float cwMask = max(cw1, cw2) * cwBar * (1.0 - smoothstep(3.0, 3.4, absX));
        float tenji = smoothstep(-39.9, -39.7, p.y) * (1.0 - smoothstep(-39.1, -38.9, p.y)) * (1.0 - smoothstep(2.9, 3.2, absX));
        baseStone = mix(baseStone, vec3(0.13, 0.095, 0.022) * (0.76 + 0.24 * n2(p * 12.0)), tenji * 0.78);
        baseStone = mix(baseStone, vec3(0.10, 0.11, 0.125) * (0.64 + 0.36 * n2(p * 3.8)), cwMask * 0.72);

        // Contact ambient-occlusion shadow along curbs & walls
        float curbAO = 1.0 - smoothstep(2.45, 3.20, absX) * 0.54 * (1.0 - inCrossing);
        baseStone *= curbAO;

        // Physical Schlick Fresnel modulated by roughness + real stone micro-normal catch!
        vec3 V = normalize(cameraPosition - vWorldPos);
        float cosT = clamp(V.y + stoneSlope.y * 0.25, 0.02, 1.0);
        float fresnel = (0.02 + 0.98 * pow(1.0 - cosT, 4.4)) * (1.0 - stoneRoughness * 0.66);
        baseStone += vec3(0.018, 0.032, 0.058) * fresnel * (0.42 + 0.58 * mortar);

        // Broken planar reflection: crisp inside standing puddles, broken along real flagstone ridges!
        vec3 mirrorCol = vec3(0.0);
        if (uHasRefl > 0.5) {
          vec2 screenUv = (vClipPos.xy / max(0.001, vClipPos.w)) * 0.5 + 0.5;
          vec2 slope = stoneSlope * 0.26 + vec2(
            (n2(p * 4.5 + vec2(0.0, uTime * 0.3)) - 0.5) * 0.010,
            (n2(p * 6.5 - vec2(uTime * 0.25, 0.0)) - 0.5) * 0.016
          );
          vec2 uvDist = mix(slope, slope * 0.10, puddleMask) + vec2(rings * 0.009, -rings * 0.015);
          vec2 rUv = clamp(vec2(screenUv.x, 1.0 - screenUv.y) + uvDist, 0.004, 0.996);

          float stretch = mix(0.022, 0.0042, puddleMask);
          vec3 m = texture2D(uReflTex, rUv).rgb * 0.36
                 + texture2D(uReflTex, clamp(rUv + vec2(0.0,  stretch), 0.004, 0.996)).rgb * 0.21
                 + texture2D(uReflTex, clamp(rUv + vec2(0.0, -stretch), 0.004, 0.996)).rgb * 0.21
                 + texture2D(uReflTex, clamp(rUv + vec2(0.0,  stretch * 2.1), 0.004, 0.996)).rgb * 0.11
                 + texture2D(uReflTex, clamp(rUv + vec2(0.0, -stretch * 2.1), 0.004, 0.996)).rgb * 0.11;
          m = m / (vec3(1.0) + m * 0.72);
          mirrorCol = m * wetGloss * (0.20 + 0.64 * fresnel) * curbAO;
        }

        // Warm localized puddle pools & stone diffuse bounce from the 6 authored shops + crossing!
        vec3 lightBounce = vec3(0.0);
        for (int i = 0; i < 16; i++) {
          vec3 lp = uLightPos[i];
          vec3 lc = uLightCol[i];
          vec2 d2 = lp.xz - p;
          float dist2 = dot(d2, d2) + lp.y * lp.y * 0.65 + 3.2;
          float diffusePool = (3.4 / dist2) * (0.48 + 0.52 * mortar);
          float streak = exp(-d2.x * d2.x / (1.8 + lp.y * 0.16) - d2.y * d2.y / (8.5 + lp.y * 0.9));
          lightBounce += lc * (diffusePool * 0.095 + streak * wetGloss * (0.24 + 0.72 * fresnel) * 0.24);
        }
        lightBounce = lightBounce / (vec3(1.0) + lightBounce * 1.15);

        vec3 col = baseStone + mirrorCol * 0.76 + lightBounce * 0.78;
        // A narrow warm catch survives the half-resolution mirror filter.
        // The same cut stone that breaks the reflection distorts the train.
        vec3 reflected = vec3(-V.x, V.y, -V.z);
        reflected.xy += clamp(stoneSlope, -0.2, 0.2) * vec2(0.047, 0.072)
                      + vec2(rings * 0.001, -rings * 0.002);
        vec3 glint = coachImage(vWorldPos, reflected, mix(0.055, 0.012, puddleMask));
        float polish = (0.12 + 0.88 * mortar) * (0.45 + 0.55 * fresnel) * curbAO;
        col += glint * polish * mix(0.13, 0.36, wetGloss) * (1.0 - drainStrip);
        col += vec3(0.24, 0.30, 0.40) * rings * (0.14 + length(mirrorCol + lightBounce) * 0.45);

        // Blue-hour atmospheric distance mist
        float camD = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(camD * 0.0042, 1.45));
        col = mix(col, vec3(0.011, 0.020, 0.038), clamp(fogF, 0.0, 0.88));

        float edgeFade = 1.0 - smoothstep(130.0, 290.0, distFromCenter);
        float alpha = edgeFade * uFade;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

// ============================================================================
// 4. GPU TOROIDAL NIGHT RAIN SHADER
// ============================================================================
function createGpuRainMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
      uOpacity: { value: 0.11 },
    },
    vertexShader: /* glsl */ `
      attribute float aEnd;
      attribute float aSpeed;
      uniform float uTime;
      uniform vec3  uCamPos;
      varying float vFade;
      void main() {
        vec3 box = vec3(52.0, 44.0, 76.0);
        vec3 rel = position;
        rel.y -= uTime * aSpeed;
        vec3 wrapped = mod(rel - uCamPos + box * 0.5, box) - box * 0.5 + uCamPos;
        wrapped.y = mod(rel.y, 46.0);
        wrapped += vec3(-0.09, -1.35, 0.03) * aEnd;

        vec4 mv = modelViewMatrix * vec4(wrapped, 1.0);
        float d = -mv.z;
        vFade = smoothstep(2.5, 9.0, d) * (1.0 - smoothstep(28.0, 62.0, d))
              * smoothstep(0.0, 2.0, wrapped.y) * (1.0 - smoothstep(32.0, 44.0, wrapped.y))
              * (1.0 - aEnd * 0.55);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vFade;
      void main() {
        if (vFade < 0.01) discard;
        gl_FragColor = vec4(0.72, 0.83, 0.96, vFade * uOpacity);
      }
    `,
  });
}

// Only procedural CPU maps. Keep photo loading, signs, scene and camera initialization synchronous.
function* streetMaterials() {
  yield ['yakisugiSet', createPBRTextureSet('yakisugiCedar', 512, 11)];
  yield ['natCedarSet', createPBRTextureSet('naturalCedar', 512, 23)];
  yield ['shikkuiSet', createPBRTextureSet('shikkuiPlaster', 512, 37)];
  yield ['greenTileSet', createPBRTextureSet('darkCeramicTile', 512, 47)];
  yield ['pharmTileSet', createPBRTextureSet('pharmacyTile', 512, 59)];
  yield ['kawaraSet', createPBRTextureSet('kawaraTile', 512, 71)];
  yield ['graniteSet', createPBRTextureSet('wetGranite', 256, 83)];
  yield ['concreteSet', createPBRTextureSet('weatheredConcrete', 512, 97)];
  yield ['shutterSet', createPBRTextureSet('shutterSteel', 256, 107)];
  yield ['brassSet', createPBRTextureSet('agedBrass', 256, 113)];
  yield ['ironSet', createPBRTextureSet('paintedIron', 256, 127)];
  yield ['rainGlass', createRainGlassMaps(256)];
}

export async function prepareStreetMaterials(signal, owner) {
  if (signal.aborted) return null;
  const prepared = {};
  let start = performance.now();
  for (const [name, maps] of streetMaterials()) {
    prepared[name] = maps;
    // The engine owns every completed texture even if it is destroyed during the next yield.
    for (const texture of Object.values(maps)) owner.add(texture);
    if (!globalThis.document?.hidden && performance.now() - start >= 8) {
      if (typeof globalThis.scheduler?.yield === 'function') await globalThis.scheduler.yield();
      else await new Promise((resolve) => setTimeout(resolve, 0));
      if (signal.aborted) return null;
      start = performance.now();
    }
  }
  return prepared;
}

// ============================================================================
// 5. BUILD THE V10 AUTHORED KYOTO / TOKYO WORLD
// ============================================================================
export function createKyotoTokyoCity({ wordByText, wordRows, kanjiByChar, starRecords, prepared }) {
  const group = new THREE.Group();
  const colliders = createCityColliderSystem();
  const signTargets = [];
  const signMeshes = [];
  const occluderMeshes = [];
  const swayingLanterns = [];
  const disposables = { geos: new Set(), mats: new Set(), texs: new Set() };

  const trackGeo = (g) => { disposables.geos.add(g); return ensureUv2(g); };
  const trackMat = (m) => { disposables.mats.add(m); return m; };
  const trackTex = (t) => { disposables.texs.add(t); return t; };

  function resolvePool(list) {
    const out = [];
    const seen = new Set();
    for (const txt of list) {
      if (!txt || seen.has(txt)) continue;
      const wi = wordByText.get(txt);
      if (wi != null) {
        seen.add(txt);
        const row = wordRows[wi];
        out.push({ kind: 'w', id: wi, text: row[0], reading: row[1] || '', meaning: String(row[2] || '').split(',')[0] });
      } else if (txt.length === 1 && kanjiByChar.has(txt)) {
        seen.add(txt);
        const ki = kanjiByChar.get(txt);
        const sr = starRecords[ki];
        out.push({ kind: 'k', id: ki, text: sr.ch, reading: sr.on[0] || sr.kun[0]?.replace(/\./g, '') || '', meaning: sr.meaning });
      }
    }
    return out;
  }

  const surfaces = prepared || Object.fromEntries(streetMaterials());
  const {
    yakisugiSet, natCedarSet, shikkuiSet, greenTileSet, pharmTileSet, kawaraSet,
    graniteSet, concreteSet, shutterSet, brassSet, ironSet, rainGlass,
  } = surfaces;
  for (const maps of Object.values(surfaces)) {
    for (const texture of Object.values(maps)) trackTex(texture);
  }

  const makeStdMat = (set, opts = {}) => trackMat(new THREE.MeshStandardMaterial({
    map: set.map,
    normalMap: set.normalMap,
    normalScale: new THREE.Vector2(opts.normScale ?? 1.0, opts.normScale ?? 1.0),
    roughnessMap: set.roughnessMap,
    aoMap: set.aoMap,
    aoMapIntensity: opts.ao ?? 0.85,
    roughness: opts.roughness ?? 1.0,
    metalness: opts.metalness ?? 0.04,
    color: opts.color ? new THREE.Color(opts.color) : new THREE.Color('#ffffff'),
    envMapIntensity: opts.env ?? 1.15,
    side: opts.side ?? THREE.FrontSide,
  }));

  const matYakisugi  = makeStdMat(yakisugiSet,  { normScale: 1.25, env: 1.25, color: '#c4b8ad' });
  const matNatCedar  = makeStdMat(natCedarSet,  { normScale: 1.0,  env: 1.1 });
  const matShikkui   = makeStdMat(shikkuiSet,   { normScale: 1.0,  env: 0.95, color: '#9c978d' });
  const matCreamPlas = makeStdMat(shikkuiSet,   { normScale: 0.95, color: '#b4ac9e', env: 0.95 });
  const matGreenTile = makeStdMat(greenTileSet, { normScale: 1.15, env: 1.45, metalness: 0.08 });
  const matPharmTile = makeStdMat(pharmTileSet, { normScale: 0.9,  env: 1.35, metalness: 0.06, color: '#b8c4c0' });
  const matKawara    = makeStdMat(kawaraSet,    { normScale: 1.45, env: 1.65, metalness: 0.16, color: '#c6cfd9' });
  const matGranite   = makeStdMat(graniteSet,   { normScale: 1.1,  env: 1.45, metalness: 0.05 });
  // The kerb is wet grey stone. (With the stone's own shine the moon lay on it as a strip of loud blue water; its colour leans warm because the light on it is blue.)
  const matKerb      = makeStdMat(graniteSet,   { normScale: 0.35, env: 0.5, metalness: 0.0, roughness: 0.88 });
  matKerb.roughnessMap = null;
  matKerb.color.set('#ffdaa4').multiplyScalar(1.5);
  const matConcrete  = makeStdMat(concreteSet,  { normScale: 1.15, env: 1.0 });
  const matShutter   = makeStdMat(shutterSet,   { normScale: 1.25, env: 1.2, metalness: 0.36 });
  const matBrass     = makeStdMat(brassSet,     { normScale: 0.7,  env: 1.7, metalness: 0.78 });
  const matIron      = makeStdMat(ironSet,      { normScale: 0.85, env: 1.3, metalness: 0.52 });
  const matDarkTimber= makeStdMat(yakisugiSet,  { normScale: 0.9,  color: '#9e8f82', env: 1.05 });
  const matContactAO = trackMat(new THREE.MeshBasicMaterial({
    color: '#03050a', transparent: true, opacity: 0.56, depthWrite: false,
  }));

  // V11 UPGRADE: Upgrade core Kyoto architectural materials with REAL photographed PBR scans + Sobel normals!
  upgradeMaterialWithPhotorealPBR(matYakisugi,  'mat-yakisugi-cedar.jpg',  { repeatX: 1.4, repeatY: 1.4, normStrength: 3.0, roughBase: 0.74, roughRange: 0.24, trackTex });
  upgradeMaterialWithPhotorealPBR(matDarkTimber,'mat-yakisugi-cedar.jpg',  { repeatX: 1.6, repeatY: 1.6, normStrength: 2.6, roughBase: 0.72, roughRange: 0.22, trackTex });
  upgradeMaterialWithPhotorealPBR(matShikkui,   'mat-shikkui-plaster.jpg', { repeatX: 1.2, repeatY: 1.2, normStrength: 2.0, roughBase: 0.86, roughRange: 0.14, trackTex });
  upgradeMaterialWithPhotorealPBR(matCreamPlas, 'mat-shikkui-plaster.jpg', { repeatX: 1.2, repeatY: 1.2, normStrength: 1.9, roughBase: 0.84, roughRange: 0.14, trackTex });
  upgradeMaterialWithPhotorealPBR(matKawara,    'mat-kawara-tiles.jpg',    { repeatX: 2.2, repeatY: 1.6, normStrength: 3.8, roughBase: 0.52, roughRange: 0.28, trackTex });

  // V11 UPGRADE: Preload all 6 photorealistic 16:9 Kyoto shop interior plates + wet stone plate!
  const SHOP_INTERIOR_URLS = {
    soba:     'shop-soba-interior.jpg',
    bookshop: 'shop-bookshop-interior.jpg',
    tea:      'shop-tea-interior.jpg',
    kissaten: 'shop-kissaten-interior.jpg',
    izakaya:  'shop-izakaya-interior.jpg',
    pharmacy: 'shop-pharmacy-interior.jpg',
  };
  const shopPhotoTex = {};
  for (const [key, url] of Object.entries(SHOP_INTERIOR_URLS)) {
    shopPhotoTex[key] = loadPhotorealTexture(url, { wrap: THREE.ClampToEdgeWrapping, srgb: true, trackTex });
  }
  const wetStoneTex = loadPhotorealTexture('mat-wet-ishidatami.jpg', { wrap: THREE.RepeatWrapping, srgb: true, trackTex });
  const parallaxInteriorMats = [];

  const matShopGlass = trackMat(new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#33455e'),     // (a pale pane lit by its own lamp was a grey sheet before the shop)
    specularIntensity: 0.10,               // the lamps are seen as light in the room, not as bursts on the pane
    normalMap: rainGlass.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: rainGlass.roughnessMap,
    roughness: 0.46,
    metalness: 0.04,
    transparent: true,
    opacity: 0.15,
    clearcoat: 0.0,
    envMapIntensity: 1.85,
    depthWrite: false,
  }));

  const matAwningKissaten = trackMat(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2a1417'), roughness: 0.88, metalness: 0.02, envMapIntensity: 0.85,
  }));

  const haloTex = trackTex(createHaloTexture());

  // ---- DISCIPLINED KYOTO LIGHTING RIG (BLUE-HOUR MOONLIGHT + 6 AUTHORED SHOP INTERIOR LIGHTS!) ----
  // 1. Cool Aizome-indigo sky ambient + warm wet-street amber ground bounce (eliminates #000 shadow crush!)
  const hemiLight = new THREE.HemisphereLight('#6994c9', '#5a3a22', 1.45);
  group.add(hemiLight);
  // 2. Grazing blue-hour moonlight key catching kawara roof waves, cedar grain & plaster relief
  const moonLight = new THREE.DirectionalLight('#8eb4e4', 1.15);
  moonLight.position.set(-22, 42, 28);
  group.add(moonLight);
  // 3. Soft cool rim fill from down-alley sky gap
  const alleyFill = new THREE.DirectionalLight('#4f73a6', 0.48);
  alleyFill.position.set(16, 18, -55);
  group.add(alleyFill);

  // Shared light array for wet street reflections (16 balanced lights)
  const MAX_STREET_LIGHTS = 16;
  const sharedLightPos = Array.from({ length: MAX_STREET_LIGHTS }, () => new THREE.Vector3(0, -100, 0));
  const sharedLightCol = Array.from({ length: MAX_STREET_LIGHTS }, () => new THREE.Color(0, 0, 0));
  let streetLightCount = 0;
  function pushStreetLight(x, y, z, colorHex) {
    if (streetLightCount >= MAX_STREET_LIGHTS - 1) return; // keep slot 15 for live train!
    sharedLightPos[streetLightCount].set(x, y, z);
    sharedLightCol[streetLightCount].set(colorHex);
    streetLightCount++;
  }

  // ---- INSTANCED ARCHITECTURAL KIT MATRICES (1 DRAW CALL EACH -> 60 FPS DETAIL!) ----
  const rafterMats = [];
  const kawaraEndMats = [];
  const koshiMats = [];
  const pipeMats = [];
  const meterMats = [];
  const acMats = [];

  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3();
  const _e = new THREE.Euler();

  function pushInst(arr, px, py, pz, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    _p.set(px, py, pz);
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    arr.push(_m.clone());
  }

  // Human-scale 0.42m diameter traditional chochin lantern geometry
  const lanternProfile = [
    new THREE.Vector2(0.08, -0.32),
    new THREE.Vector2(0.16, -0.26),
    new THREE.Vector2(0.21, -0.12),
    new THREE.Vector2(0.22,  0.00),
    new THREE.Vector2(0.21,  0.12),
    new THREE.Vector2(0.16,  0.26),
    new THREE.Vector2(0.08,  0.32),
  ];
  const chochinGeo = trackGeo(new THREE.LatheGeometry(lanternProfile, 18));

  // Helper: Register interactive corpus-valid sign target (preserves click/hover/mastery/follow-to-sky!)
  function registerSignTarget(entry, mesh, pos, radius, archetype, halo = null, baseHaloColor = '#d5b45f', baseHaloOpacity = 0.14) {
    if (!entry) return null;
    const obj = {
      ...entry,
      mesh,
      halo,
      baseHaloColor,
      baseHaloOpacity,
      pos: pos.clone(),
      radius,
      archetype,
    };
    mesh.userData.signTarget = obj;
    signTargets.push(obj);
    signMeshes.push(mesh);
    return obj;
  }

  // ============================================================================
  // 5A. HERO AUTHORED SHOPFRONT BUILDER (12 TRUE SPATIAL LAYERS + REAL 3D INTERIORS!)
  // ============================================================================
  /** A wooden plaque with its small lamp over it: the brushed letters are lit, the wood stays dark. */
  const plaqueMat = (tex) => new THREE.MeshStandardMaterial({
    map: tex, roughness: 0.70, metalness: 0.04, emissiveMap: tex, emissive: new THREE.Color('#ffe2b4'), emissiveIntensity: 0.62,
  });
  function createEaveAssembly(side, faceX, yTop, zCenter, frontageM, projM, pitchRad = 0.28) {
    const dirIn = -side; // points toward alley center (x=0)
    // Sloped kawara tile roof plane
    const slopeLen = Math.hypot(projM + 0.18, projM * Math.tan(pitchRad));
    const roofMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(slopeLen, 0.11, frontageM + 0.12)), matKawara);
    roofMesh.position.set(faceX + dirIn * (projM * 0.46), yTop + 0.12, zCenter);
    roofMesh.rotation.z = side * pitchRad;
    group.add(roofMesh);

    // Timber fascia bargeboard & metal rain gutter along eave drip edge
    const dripX = faceX + dirIn * projM;
    const dripY = yTop - projM * Math.tan(pitchRad) * 0.45;
    const gutter = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.055, frontageM + 0.12, 8)), matIron);
    gutter.rotation.x = Math.PI * 0.5;
    gutter.position.set(dripX, dripY - 0.02, zCenter);
    group.add(gutter);

    // Instanced 90x120mm exposed wooden rafters beneath eave!
    const nRaf = Math.max(5, Math.floor(frontageM / 0.44));
    for (let i = 0; i < nRaf; i++) {
      const rz = zCenter - frontageM * 0.46 + (i / Math.max(1, nRaf - 1)) * (frontageM * 0.92);
      pushInst(rafterMats, faceX + dirIn * (projM * 0.44), yTop - 0.02, rz, projM * 0.98, 0.11, 0.085, 0, 0, side * pitchRad);
    }
    // Instanced wavy kawara cylindrical tile-end drums along front edge (nokimarugawara)!
    const nTiles = Math.max(8, Math.floor(frontageM / 0.30));
    for (let i = 0; i < nTiles; i++) {
      const tz = zCenter - frontageM * 0.48 + (i / Math.max(1, nTiles - 1)) * (frontageM * 0.96);
      pushInst(kawaraEndMats, dripX - dirIn * 0.04, dripY + 0.06, tz, 0.12, 0.11, 0.11, 0, 0, Math.PI * 0.5);
    }
    // Subtle dark contact AO shadow directly underneath eave
    const aoStrip = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(frontageM, 0.48)), matContactAO);
    aoStrip.position.set(faceX + dirIn * 0.02, yTop - 0.24, zCenter);
    aoStrip.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    group.add(aoStrip);
  }

  function createRecessedInterior(bp, faceX, openW, openH) {
    const { side, zCenter, interiorArchetype, lightTempHex, lightIntensity } = bp;
    const isPharm = interiorArchetype === 'pharmacy';

    // Real 0.58m physical dark doorway vestibule frame (jambs + ceiling soffit + threshold reveal)
    const vestD = 0.58;
    const vestMidX = faceX + side * (vestD * 0.5 + 0.08);
    const parallaxX = faceX + side * (vestD + 0.04);
    const vestMat = trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color(isPharm ? '#3a4642' : '#1d1510'),
      roughness: 0.85,
      metalness: 0.04,
    }));
    // The wall just inside the door is seen from the street through the pane: the room goes on round the corner there, its shelves and its lamps.
    const photoTex = shopPhotoTex[interiorArchetype] || shopPhotoTex.soba;
    const jambGeo = (from, to) => {
      const geo = trackGeo(new THREE.PlaneGeometry(vestD, openH + 0.08));
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, from + uv.getX(i) * (to - from), 0.08 + uv.getY(i) * 0.84);
      return geo;
    };
    const jambMat = trackMat(new THREE.MeshBasicMaterial({ map: photoTex, color: new THREE.Color(isPharm ? '#7f8c88' : '#8c7a62') }));
    const sideGeo = side > 0 ? jambGeo(0.80, 0.97) : jambGeo(0.20, 0.03);
    const sNorth = new THREE.Mesh(sideGeo, jambMat);
    sNorth.position.set(vestMidX, 0.16 + openH * 0.5, zCenter - openW * 0.5);
    group.add(sNorth);
    const sSouth = new THREE.Mesh(sideGeo, vestMat);
    sSouth.position.set(vestMidX, 0.16 + openH * 0.5, zCenter + openW * 0.5);
    sSouth.rotation.y = Math.PI;
    group.add(sSouth);
    const soffit = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(vestD, openW + 0.06)), vestMat);
    soffit.position.set(vestMidX, 0.16 + openH, zCenter);
    soffit.rotation.x = Math.PI * 0.5;
    group.add(soffit);

    // V11 PHOTOREALISTIC GLSL PARALLAX INTERIOR MAPPING PLANE!
    // Projects real 16:9 photographed Kyoto interiors with 3D view-angle parallax & zero toy primitives!
    const photo = shopPhotoTex[interiorArchetype] || shopPhotoTex.soba;
    const glowBoost = isPharm ? 0.68 : interiorArchetype === 'tea' ? 0.78 : interiorArchetype === 'bookshop' ? 0.96 : 0.92;
    const tintHex = isPharm ? '#dce8e4' : interiorArchetype === 'tea' ? '#f4e8d4' : '#fff2dc';
    const parallaxMat = trackMat(createParallaxInteriorMaterial(photo, {
      roomDepth: interiorArchetype === 'bookshop' || interiorArchetype === 'kissaten' ? 0.30 : 0.25,
      glowBoost,
      tintHex,
    }));
    parallaxInteriorMats.push(parallaxMat);

    const interiorPane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(openW + 0.08, openH + 0.06)), parallaxMat);
    interiorPane.position.set(parallaxX, 0.16 + openH * 0.5, zCenter);
    interiorPane.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    group.add(interiorPane);
    parallaxMat.userData.pane = interiorPane.position;

    // Real physical PointLight inside vestibule spilling warmly through glass & koshi onto wet basalt street!
    if (lightIntensity > 0) {
      // (it stood four centimetres from the pane, and the pane threw it back as a burst: it hangs under the eave, an arm's length out)
      const pt = new THREE.PointLight(lightTempHex, lightIntensity * 0.80, 13.5, 1.65);
      pt.position.set(faceX - side * 0.95, 0.16 + openH * 0.80, zCenter);
      group.add(pt);
      pushStreetLight(faceX - side * 0.35, 1.85, zCenter, lightTempHex);
    }
  }

  function createShopfrontFromBlueprint(bp) {
    const {
      side, zCenter, frontageM, depthM, groundH, upperH, setbackX, eaveProj,
      facadeMaterialSet, interiorArchetype,
    } = bp;
    const faceX = side * setbackX;
    const dirIn = -side; // points toward street center
    const totalH = groundH + upperH;

    // Select coordinated PBR materials per shop archetype
    let groundWallMat = matYakisugi;
    let upperWallMat  = matShikkui;
    let trimMat       = matDarkTimber;
    if (facadeMaterialSet === 'naturalCedar-shikkui') {
      groundWallMat = matNatCedar;
      upperWallMat  = matCreamPlas;
      trimMat       = matNatCedar;
    } else if (facadeMaterialSet === 'timber-creamPlaster') {
      groundWallMat = matDarkTimber;
      upperWallMat  = matCreamPlas;
      trimMat       = matDarkTimber;
    } else if (facadeMaterialSet === 'greenTile-creamPlaster') {
      groundWallMat = matGreenTile;
      upperWallMat  = matCreamPlas;
      trimMat       = matBrass;
    } else if (facadeMaterialSet === 'yakisugi-wood') {
      groundWallMat = matYakisugi;
      upperWallMat  = matYakisugi;
      trimMat       = matDarkTimber;
    } else if (facadeMaterialSet === 'pharmacyTile') {
      groundWallMat = matPharmTile;
      upperWallMat  = matPharmTile;
      trimMat       = matIron;
    } else if (facadeMaterialSet === 'shutter-plaster') {
      groundWallMat = matConcrete;
      upperWallMat  = matShikkui;
      trimMat       = matIron;
    }

    // 1. Register exact 3D AABB physical building collider (ground to roof ridge -> ZERO wall/roof clipping!)
    colliders.addBox(
      faceX,
      faceX + side * (depthM + 0.2),
      0,
      totalH + 1.1,
      zCenter - frontageM * 0.5,
      zCenter + frontageM * 0.5,
      bp.id
    );

    // 1B. Raised wet chiseled granite threshold + contact shadow
    const thresh = new THREE.Mesh(trackGeo(boxAtScale(0.85, 0.17, frontageM + 0.04)), matKerb);
    thresh.position.set(faceX + dirIn * 0.10, 0.085, zCenter);
    group.add(thresh);

    // 2. Ground-floor structural frame (side piers + top lintel + rear structural core behind recessed room!)
    const pierW = 0.58;
    const openW = frontageM - pierW * 2;
    const openH = groundH - 0.52;
    const pierGeo = trackGeo(new THREE.BoxGeometry(0.68, groundH, pierW));
    for (const sgn of [-1, 1]) {
      const pier = new THREE.Mesh(pierGeo, groundWallMat);
      pier.position.set(faceX + side * 0.34, groundH * 0.5, zCenter + sgn * (frontageM * 0.5 - pierW * 0.5));
      group.add(pier);
      // Corner timber/iron vertical post (hashira)
      const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, groundH, 0.16)), trimMat);
      post.position.set(faceX + dirIn * 0.03, groundH * 0.5, zCenter + sgn * (frontageM * 0.5 - 0.10));
      group.add(post);
    }
    // Ground lintel header
    const lintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.42, openW + 0.08)), groundWallMat);
    lintel.position.set(faceX + side * 0.34, groundH - 0.21, zCenter);
    group.add(lintel);

    // Structural rear envelope behind the interior room (for clean occlusion & building mass!)
    const rearD = Math.max(2.5, depthM - bp.interiorDepth - 0.2);
    const rearMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(rearD, groundH, frontageM)), groundWallMat);
    rearMesh.position.set(faceX + side * (bp.interiorDepth + 0.15 + rearD * 0.5), groundH * 0.5, zCenter);
    group.add(rearMesh);
    occluderMeshes.push(rearMesh);

    // 3. Upper-storey structural mass + authentic Kyoto upper windows (mushiko-mado / wood mullions)
    const upperBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(depthM, upperH, frontageM - 0.04)), upperWallMat);
    upperBox.position.set(faceX + side * (depthM * 0.5 + 0.08), groundH + upperH * 0.5, zCenter);
    group.add(upperBox);
    occluderMeshes.push(upperBox);

    // Upper-storey recessed windows with authentic warm shoji lattice / dark evening curtains (zero flat color blocks!)
    const nUpWin = frontageM > 5.2 ? 3 : 2;
    const upWinW = (frontageM - 1.2) / nUpWin - 0.26;
    const upWinH = upperH * 0.52;
    for (let w = 0; w < nUpWin; w++) {
      const wz = zCenter - (frontageM - 1.2) * 0.5 + (w + 0.5) * ((frontageM - 1.2) / nUpWin);
      const wy = groundH + upperH * 0.52;
      const isLit = seeded(bp.weatherSeed * 17 + w * 13) > 0.44;
      // Draw a realistic shoji-grid / sheer-curtain upper window canvas
      const wCv = document.createElement('canvas');
      wCv.width = 128; wCv.height = 128;
      const wCtx = wCv.getContext('2d');
      if (isLit) {
        const rg = wCtx.createRadialGradient(64, 72, 10, 64, 64, 86);
        rg.addColorStop(0.0, '#d89b52');
        rg.addColorStop(0.6, '#7a4b24');
        rg.addColorStop(1.0, '#2a1a10');
        wCtx.fillStyle = rg;
        wCtx.fillRect(0, 0, 128, 128);
        // Subtle indoor shadow silhouette / curtain fold
        wCtx.fillStyle = 'rgba(18,12,8,0.28)';
        wCtx.fillRect(0, 0, 26, 128);
        wCtx.fillRect(104, 0, 24, 128);
      } else {
        const dg = wCtx.createLinearGradient(0, 0, 0, 128);
        dg.addColorStop(0, '#16243a');
        dg.addColorStop(1, '#0b1220');
        wCtx.fillStyle = dg;
        wCtx.fillRect(0, 0, 128, 128);
      }
      // Fine wooden kumiko / shoji mullion latticework
      wCtx.fillStyle = '#120e0b';
      for (let gx = 0; gx <= 128; gx += 32) wCtx.fillRect(gx - 2, 0, 4, 128);
      for (let gy = 0; gy <= 128; gy += 32) wCtx.fillRect(0, gy - 2, 128, 4);
      wCtx.strokeStyle = '#0d0a08';
      wCtx.lineWidth = 8;
      wCtx.strokeRect(0, 0, 128, 128);
      const wTex = trackTex(new THREE.CanvasTexture(wCv));
      wTex.colorSpace = THREE.SRGBColorSpace;

      const wMat = trackMat(new THREE.MeshStandardMaterial({
        map: wTex,
        emissiveMap: isLit ? wTex : null,
        emissive: isLit ? new THREE.Color('#d49048') : new THREE.Color('#000000'),
        emissiveIntensity: isLit ? 0.58 : 0,
        roughness: 0.34,
        metalness: 0.08,
      }));
      const pane = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.10, upWinH, upWinW)), wMat);
      pane.position.set(faceX + side * 0.06, wy, wz);
      group.add(pane);
      // Outer window sill & top lintel
      const sill = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.09, upWinW + 0.18)), trimMat);
      sill.position.set(faceX + dirIn * 0.04, wy - upWinH * 0.5 - 0.04, wz);
      group.add(sill);
      // Machiya vertical slats over upper windows (kōshi / mushiko-mado)
      if (interiorArchetype === 'soba' || interiorArchetype === 'tea' || interiorArchetype === 'izakaya') {
        const nSlats = Math.max(4, Math.floor(upWinW / 0.16));
        for (let k = 0; k < nSlats; k++) {
          const kz = wz - upWinW * 0.46 + (k / Math.max(1, nSlats - 1)) * (upWinW * 0.92);
          pushInst(koshiMats, faceX + dirIn * 0.02, wy, kz, 0.05, upWinH, 0.035);
        }
      }
    }

    // 4. Layered Ground-Floor Eave + Upper Pitched Kawara Roof Silhouette!
    if (interiorArchetype === 'kissaten') {
      // Modest striped Showa cloth awning instead of machiya tile eave
      const awn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(eaveProj, 0.12, frontageM - 0.2)), matAwningKissaten);
      awn.position.set(faceX + dirIn * (eaveProj * 0.46), groundH + 0.04, zCenter);
      awn.rotation.z = side * 0.36;
      group.add(awn);
      // Brass awning side arms
      for (const sgn of [-1, 1]) {
        const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(eaveProj, 0.04, 0.04)), matBrass);
        arm.position.set(faceX + dirIn * (eaveProj * 0.46), groundH - 0.16, zCenter + sgn * (frontageM * 0.46));
        group.add(arm);
      }
    } else if (interiorArchetype === 'pharmacy') {
      // Shallow flat contemporary pharmacy canopy with metal trim
      const can = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(eaveProj, 0.16, frontageM)), matIron);
      can.position.set(faceX + dirIn * (eaveProj * 0.45), groundH + 0.02, zCenter);
      group.add(can);
    } else {
      createEaveAssembly(side, faceX, groundH, zCenter, frontageM, eaveProj, 0.28);
    }

    // Upper pitched kawara roof crowning the building (breaks flat-box skyline!)
    if (interiorArchetype !== 'pharmacy') {
      const roofSlope = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(depthM * 0.62, 0.22, frontageM + 0.16)), matKawara);
      roofSlope.position.set(faceX + side * (depthM * 0.24), totalH + 0.72, zCenter);
      roofSlope.rotation.z = side * 0.34;
      group.add(roofSlope);
      createEaveAssembly(side, faceX, totalH, zCenter, frontageM, 0.62, 0.30);
    } else {
      // Clean stepped contemporary parapet cornice
      const para = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(depthM + 0.12, 0.45, frontageM + 0.08)), matConcrete);
      para.position.set(faceX + side * (depthM * 0.5), totalH + 0.22, zCenter);
      group.add(para);
    }

    // 5. Recessed 3D Interior Room OR Closed Corrugated Shutter
    if (interiorArchetype === 'closed') {
      const shut = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, openH, openW)), matShutter);
      shut.position.set(faceX + side * 0.18, 0.16 + openH * 0.5, zCenter);
      group.add(shut);
      // Tiny warm amber light leak peeking under the shutter bottom seam!
      const leak = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.04, openW * 0.92)), trackMat(new THREE.MeshBasicMaterial({ color: '#e89844' })));
      leak.position.set(faceX + side * 0.12, 0.19, zCenter);
      group.add(leak);
      // Wall utility meter & parked Kyoto bicycle silhouette!
      pushInst(meterMats, faceX + dirIn * 0.08, 1.55, zCenter + frontageM * 0.42, 0.14, 0.32, 0.22);
      const bikeGrp = new THREE.Group();
      const wheelGeo = trackGeo(new THREE.TorusGeometry(0.32, 0.025, 6, 16));
      for (const dz of [-0.52, 0.52]) {
        const w = new THREE.Mesh(wheelGeo, matIron);
        w.rotation.y = Math.PI * 0.5;
        w.position.set(0, 0.34, dz);
        bikeGrp.add(w);
      }
      const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.05, 1.02)), matIron);
      frame.position.set(0, 0.60, 0);
      bikeGrp.add(frame);
      const handle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.04, 0.04)), matIron);
      handle.position.set(0, 0.94, 0.44);
      bikeGrp.add(handle);
      bikeGrp.position.set(faceX + dirIn * 0.38, 0.16, zCenter - 0.8);
      bikeGrp.rotation.y = 0.08;
      group.add(bikeGrp);
    } else {
      createRecessedInterior(bp, faceX, openW, openH);

      // 6. Glass / Kōshi Lattice / Bamboo Sudare Front Plane with Recessed Doorway Reveal!
      const glassX = faceX + side * 0.16;
      const glassPane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(openW, openH)), matShopGlass);
      glassPane.position.set(glassX, 0.16 + openH * 0.5, zCenter);
      glassPane.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      group.add(glassPane);

      // Mullions, kickplate & sliding door tracks
      const trackBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.10, 0.06, openW)), trimMat);
      trackBar.position.set(glassX, 0.19, zCenter);
      group.add(trackBar);
      const midMull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, openH, 0.07)), trimMat);
      midMull.position.set(glassX, 0.16 + openH * 0.5, zCenter + 0.35);
      group.add(midMull);

      // Brass door handle on bookshop / kissaten / tea
      if (interiorArchetype === 'bookshop' || interiorArchetype === 'kissaten' || interiorArchetype === 'tea') {
        const handle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.38, 8)), matBrass);
        handle.position.set(glassX + dirIn * 0.05, 1.12, zCenter + 0.18);
        group.add(handle);
      }

      // Real 3D kōshi vertical cedar slats on Soba & Izakaya (leaving entry door gap!)
      if (interiorArchetype === 'soba' || interiorArchetype === 'izakaya') {
        const koshiStartZ = zCenter - openW * 0.48;
        const koshiEndZ   = zCenter + openW * 0.06;
        const nK = Math.floor((koshiEndZ - koshiStartZ) / 0.12);
        for (let k = 0; k <= nK; k++) {
          const kz = koshiStartZ + k * 0.12;
          pushInst(koshiMats, glassX + dirIn * 0.04, 0.16 + openH * 0.5, kz, 0.055, openH, 0.042);
        }
        // Lower wooden kickplate under kōshi
        const kick = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.55, koshiEndZ - koshiStartZ)), groundWallMat);
        kick.position.set(glassX + dirIn * 0.02, 0.16 + 0.275, (koshiStartZ + koshiEndZ) * 0.5);
        group.add(kick);
      }
      // Woven half-lowered bamboo sudare blind & small wooden display ledge on Tea Shop!
      if (interiorArchetype === 'tea') {
        for (let sy = 0; sy < 11; sy++) {
          const by = 0.16 + openH - 0.10 - sy * 0.065;
          const slat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.032, openW * 0.62)), matNatCedar);
          slat.position.set(glassX + dirIn * 0.06, by, zCenter - openW * 0.16);
          group.add(slat);
        }
        const ledge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.08, openW * 0.64)), matNatCedar);
        ledge.position.set(faceX + dirIn * 0.10, 0.88, zCenter - openW * 0.16);
        group.add(ledge);
      }
      // Three barrels of sake beside the tavern's door, two below and one on top, as a tavern shows them.
      if (interiorArchetype === 'izakaya') {
        const R = 0.29, HGT = 0.50;
        const barrelGeo = trackGeo(new THREE.CylinderGeometry(R * 0.96, R, HGT, 22, 1, true));
        const lidGeo = trackGeo(new THREE.CircleGeometry(R * 0.93, 20));
        const lidMat = trackMat(new THREE.MeshStandardMaterial({ color: '#a98a5a', roughness: 0.82 }));
        const bx = faceX + dirIn * 0.36, bz = zCenter - frontageM * 0.44;
        const word = resolvePool(['酒', '名物'])[0];
        [['酒', 0.22, 0, 0, 0.2], ['祝', 0, 2 * R, 0, -0.2], ['酒', 0.11, R, HGT, 0.0]].forEach(([name, dx, dz, dy, turn], i) => {
          const tex = trackTex(createSakeBarrelTexture(name, '#1a130c', i === 1 ? '#27456b' : '#8f2c1f'));
          const mat = trackMat(new THREE.MeshStandardMaterial({ map: tex, color: '#9a7f56', roughness: 0.96 }));
          const barrel = new THREE.Mesh(barrelGeo, mat);
          barrel.position.set(bx + dirIn * dx, 0.17 + HGT * 0.5 + dy, bz + dz);
          barrel.rotation.y = Math.PI / 3 + turn;   // a name looks up the street, at whoever walks here
          group.add(barrel);
          const lid = new THREE.Mesh(lidGeo, lidMat);
          lid.rotation.x = -Math.PI * 0.5;
          lid.position.set(bx + dirIn * dx, 0.17 + HGT + dy - 0.015, bz + dz);
          group.add(lid);
          if (word) registerSignTarget(word, barrel, barrel.position, 0.34, 'barrel');
        });
      }
    }

    // Exterior real-world drainpipe & wall meter on corner
    pushInst(pipeMats, faceX + dirIn * 0.06, totalH * 0.5, zCenter + frontageM * 0.48, 0.085, totalH, 0.085);
    pushInst(meterMats, faceX + dirIn * 0.07, 1.85, zCenter - frontageM * 0.46, 0.13, 0.28, 0.20);
    if (zCenter < 5.0 && seeded(bp.weatherSeed * 19) > 0.45) {
      pushInst(acMats, faceX + dirIn * 0.20, groundH + 0.52, zCenter - frontageM * 0.34, 0.28, 0.44, 0.64);
    }

    // 7. COHESIVE ESTABLISHMENT SIGNAGE ENSEMBLE (HUMAN-SCALE, PHYSICALLY MOUNTED, CORPUS-VALID!)
    const entry = resolvePool(bp.fallbackWords || [])[0] || null;

    if (interiorArchetype === 'soba' || interiorArchetype === 'tea' || interiorArchetype === 'izakaya') {
      // Split cotton Noren hanging across doorway on bamboo pole (rich verified N3-N1 Kyoto words!)
      const norenWord = bp.norenText || (interiorArchetype === 'soba' ? '蕎麦' : interiorArchetype === 'tea' ? '陶器' : '酒場');
      const nTex = trackTex(createNorenTexture(norenWord, {
        clothTop: interiorArchetype === 'tea' ? '#2c4239' : interiorArchetype === 'izakaya' ? '#3d1c1c' : '#112240',
        clothBot: interiorArchetype === 'tea' ? '#3a5449' : interiorArchetype === 'izakaya' ? '#522524' : '#1a325a',
      }));
      const nW = interiorArchetype === 'tea' ? 1.65 : 1.95;
      const nH = 0.92;
      const nMat = trackMat(new THREE.MeshStandardMaterial({
        map: nTex, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.90,
      }));
      const nMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(nW, nH)), nMat);
      const nx = faceX + dirIn * 0.28;
      const ny = groundH - 0.78;
      const nz = zCenter + openW * 0.24;
      nMesh.position.set(nx, ny, nz);
      nMesh.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      group.add(nMesh);
      const rod = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.025, nW + 0.24, 6)), matNatCedar);
      rod.rotation.x = Math.PI * 0.5;
      rod.position.set(nx, ny + nH * 0.5 + 0.02, nz);
      group.add(rod);
      registerSignTarget(entry, nMesh, new THREE.Vector3(nx, ny, nz), 1.35, 'noren');

      // Carved vertical wooden plaque flush on pier post — ALSO interactive (名物 / 工芸 / 定食)!
      if (bp.subPlaqueText) {
        const pTex = trackTex(createWoodPlaqueTexture(bp.subPlaqueText, '', { darkWood: true }));
        const pMesh = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.36, 0.96, 0.07)),
          [matDarkTimber, matDarkTimber, matDarkTimber, matDarkTimber, matDarkTimber, matDarkTimber]
        );
        const pFaceMat = trackMat(plaqueMat(pTex));
        pMesh.material = [matDarkTimber, matDarkTimber, matDarkTimber, matDarkTimber, pFaceMat, pFaceMat];
        const px = faceX + dirIn * 0.24;
        // (the lantern hung before its first letter)
        const py = interiorArchetype === 'soba' ? 1.34 : 1.72;
        const pz = interiorArchetype === 'izakaya' ? zCenter + frontageM * 0.47 : zCenter - frontageM * 0.42;
        pMesh.position.set(px, py, pz);
        group.add(pMesh);
        const subEntry = resolvePool([bp.subPlaqueText])[0];
        if (subEntry) registerSignTarget(subEntry, pMesh, new THREE.Vector3(px, py, pz), 0.95, 'kanban');
      }

      // Human-scale 0.42m paper chochin lantern(s): 1 on soba, 2 on izakaya, 0 on tea!
      const lanterns = interiorArchetype === 'izakaya' ? (bp.lanternTexts || ['酒', '味']) : interiorArchetype === 'soba' ? ['蕎麦'] : [];
      lanterns.forEach((lTxt, li) => {
        const isRed = interiorArchetype === 'izakaya' && li === 0;
        const lTex = trackTex(createChochinTexture(lTxt, isRed ? '#bf3822' : '#cf7828', isRed ? '#f08642' : '#f0be64'));
        const lMesh = new THREE.Mesh(chochinGeo, trackMat(new THREE.MeshBasicMaterial({ map: lTex })));
        const lx = faceX + dirIn * 0.62;
        const ly = groundH - 0.58;
        const lz = zCenter - frontageM * 0.26 + li * 0.72;
        lMesh.position.set(lx, ly, lz);
        lMesh.rotation.y = Math.PI * 0.5; // Intact glyph points down the alley (+Z/-Z)!
        group.add(lMesh);

        const cord = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 5)), matIron);
        cord.position.set(lx, ly + 0.44, lz);
        group.add(cord);

        const hCol = isRed ? '#eb6c38' : '#e6a84c';
        const halo = new THREE.Sprite(trackMat(new THREE.SpriteMaterial({
          map: haloTex, color: new THREE.Color(hCol), transparent: true, opacity: 0.24,
          blending: THREE.AdditiveBlending, depthWrite: false,
        })));
        halo.position.set(lx + dirIn * 0.08, ly, lz);
        halo.scale.set(1.8, 1.8, 1);
        group.add(halo);

        const lEntry = resolvePool([lTxt, ...(bp.fallbackWords || [])])[0] || entry;
        const tObj = registerSignTarget(lEntry, lMesh, new THREE.Vector3(lx, ly, lz), 0.75, 'lantern', halo, hCol, 0.24);
        swayingLanterns.push({ mesh: lMesh, cord, halo, targetObj: tObj, phase: seeded(bp.weatherSeed + li * 13) * Math.PI * 2, baseX: lx });
      });

      // Subtle glass ceramic lettering on Tea shop
      if (bp.glassDecalText) {
        const dTex = trackTex(createGlassDecalTexture(bp.glassDecalText, '', '#ebd9b4'));
        const decal = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.5, 0.52)), trackMat(new THREE.MeshBasicMaterial({
          map: dTex, transparent: true, opacity: 0.85, depthWrite: false,
        })));
        decal.position.set(faceX + side * 0.14, 1.38, zCenter - openW * 0.16);
        decal.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
        group.add(decal);
      }
    } else if (interiorArchetype === 'bookshop') {
      // Attached vertical wooden fascia plaque (古書店, 0.34 x 1.25m) + painted glass name (古書 青灯堂)!
      const pTex = trackTex(createWoodPlaqueTexture(bp.subPlaqueText || '古書店', 'こしょてん', { darkWood: true }));
      const pMat = trackMat(plaqueMat(pTex));
      const plaque = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 1.32, 0.10)), [
        matDarkTimber, matDarkTimber, matDarkTimber, matDarkTimber, pMat, pMat,
      ]);
      const px = faceX + dirIn * 0.40;
      const py = groundH + 0.68;
      const pz = zCenter + frontageM * 0.34;
      plaque.position.set(px, py, pz);
      group.add(plaque);
      // Twin iron wall brackets mounting the plaque cleanly!
      for (const dy of [-0.40, 0.40]) {
        const br = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.05, 0.05)), matIron);
        br.position.set(faceX + dirIn * 0.11, py + dy, pz);
        group.add(br);
      }
      registerSignTarget(entry, plaque, new THREE.Vector3(px, py, pz), 1.1, 'kanban');

      const dTex = trackTex(createGlassDecalTexture(bp.glassDecalText, bp.hoursText, '#f0dec2'));
      const decal = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.75, 0.66)), trackMat(new THREE.MeshBasicMaterial({
        map: dTex, transparent: true, opacity: 0.90, depthWrite: false,
      })));
      decal.position.set(faceX + side * 0.14, 1.88, zCenter - 0.1);
      decal.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      group.add(decal);
    } else if (interiorArchetype === 'kissaten') {
      // 1) Authentic deep forest-enamel & antique brass Showa fascia (純喫茶)
      const fTex = trackTex(createBacklitFasciaTexture(bp.fasciaText || '純喫茶', {
        bgCore: '#1d362c', bgEdge: '#0d1915', fgHex: '#ead7b2', accentHex: '#b48d4e', sub: '珈琲 · 軽食',
      }));
      const fMat = trackMat(new THREE.MeshBasicMaterial({ map: fTex }));
      const fMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.54, 2.25)), [
        matIron, side > 0 ? fMat : matIron, matIron, matIron, matIron, matIron,
      ]);
      if (side < 0) fMesh.material[0] = fMat;
      fMesh.position.set(faceX + dirIn * 0.12, groundH + 0.42, zCenter);
      group.add(fMesh);

      // 2) Small projecting wrought-iron dark enamel & brass plaque (喫茶, 0.44 x 1.16m)
      const eTex = trackTex(createKanbanSignTexture(bp.enamelText || '喫茶', 'きっさ', {
        bgTop: '#1c3329', bgBot: '#0d1a15', fgHex: '#ecd8b0', accentHex: '#a87d42',
      }));
      const eMat = trackMat(new THREE.MeshBasicMaterial({ map: eTex }));
      const eMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44, 1.16, 0.12)), [
        matIron, matIron, matIron, matIron, eMat, eMat,
      ]);
      const ex = faceX + dirIn * 0.42;
      const ey = groundH + 0.92;
      const ez = zCenter + frontageM * 0.36;
      eMesh.position.set(ex, ey, ez);
      group.add(eMesh);
      for (const dy of [-0.36, 0.36]) {
        const br = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.40, 0.05, 0.05)), matIron);
        br.position.set(faceX + dirIn * 0.19, ey + dy, ez);
        group.add(br);
      }
      const halo = new THREE.Sprite(trackMat(new THREE.SpriteMaterial({
        map: haloTex, color: new THREE.Color('#dfa658'), transparent: true, opacity: 0.14,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })));
      halo.position.set(ex + dirIn * 0.06, ey, ez);
      halo.scale.set(2.0, 2.4, 1);
      group.add(halo);
      registerSignTarget(entry, eMesh, new THREE.Vector3(ex, ey, ez), 1.15, 'kanban', halo, '#dfa658', 0.14);
      registerSignTarget(resolvePool(['喫茶', '紅茶'])[0] || entry, fMesh, new THREE.Vector3(faceX + dirIn * 0.12, groundH + 0.42, zCenter), 1.35, 'kanban');

      // 3) Delicate brushed-gold window decal
      const dTex = trackTex(createGlassDecalTexture('喫茶', '音楽と珈琲', '#e8d2a8'));
      const decal = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.22, 0.50)), trackMat(new THREE.MeshBasicMaterial({
        map: dTex, transparent: true, opacity: 0.84, depthWrite: false,
      })));
      decal.position.set(faceX + side * 0.14, 1.82, zCenter - 0.65);
      decal.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      group.add(decal);
    } else if (interiorArchetype === 'pharmacy') {
      // 1) Restrained dark-teal medical canopy fascia (山本薬局 — never flat MS-Paint white!)
      const fTex = trackTex(createBacklitFasciaTexture(bp.fasciaText || '山本薬局', {
        bgCore: '#18372e', bgEdge: '#0d201b', fgHex: '#dcece6', accentHex: '#4da385', sub: '処方箋受付',
      }));
      const fMat = trackMat(new THREE.MeshBasicMaterial({ map: fTex }));
      const fMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.52, 2.75)), [
        matIron, side > 0 ? fMat : matIron, matIron, matIron, matIron, matIron,
      ]);
      fMesh.position.set(faceX + dirIn * 0.50, groundH + 0.30, zCenter);
      group.add(fMesh);

      // 2) Muted frosted dark-sage backlit pharmacy sign (薬局, 0.48 x 1.36m)
      const pTex = trackTex(createKanbanSignTexture('薬局', 'やっきょく', {
        bgTop: '#1b3d33', bgBot: '#0f251f', fgHex: '#ddeee8', pharmacyCross: true,
      }));
      const pMat = trackMat(new THREE.MeshBasicMaterial({ map: pTex }));
      const pMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 1.36, 0.14)), [
        matIron, matIron, matIron, matIron, pMat, pMat,
      ]);
      const px = faceX + dirIn * 0.48;
      const py = groundH + 1.12;
      const pz = zCenter + frontageM * 0.36;
      pMesh.position.set(px, py, pz);
      group.add(pMesh);
      for (const dy of [-0.42, 0.42]) {
        const br = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44, 0.055, 0.055)), matIron);
        br.position.set(faceX + dirIn * 0.22, py + dy, pz);
        group.add(br);
      }
      const halo = new THREE.Sprite(trackMat(new THREE.SpriteMaterial({
        map: haloTex, color: new THREE.Color('#6db8a0'), transparent: true, opacity: 0.13,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })));
      halo.position.set(px + dirIn * 0.06, py, pz);
      halo.scale.set(2.0, 2.6, 1);
      group.add(halo);
      registerSignTarget(entry, pMesh, new THREE.Vector3(px, py, pz), 1.25, 'kanban', halo, '#6db8a0', 0.13);
    }
  }

  for (const bp of SHOP_BLUEPRINTS) createShopfrontFromBlueprint(bp);

  // ============================================================================
  // 5B. SECONDARY SUPPORTING BUSINESSES (PHOTOREAL KYOTO FACADES + WARM ANDON SIGNAGE!)
  // ============================================================================
  const secAtlases = [
    createDistantBuildingAtlas('machiya', 11),
    createDistantBuildingAtlas('urban', 23),
    createDistantBuildingAtlas('machiya', 37),
    createDistantBuildingAtlas('urban', 49),
  ];
  for (const a of secAtlases) { trackTex(a.map); trackTex(a.emissiveMap); }

  // 4 shared photorealistic Kyoto 3-story machiya facade materials with extracted 2600K shoji window glow!
  const photorealFacadeMats = [
    { repeatX: 1.0, repeatY: 1.0, offsetX: 0.00, offsetY: 0.00, tint: '#c8d0dc', emTint: '#f5c07a', emInt: 1.05 },
    { repeatX: 1.2, repeatY: 1.0, offsetX: 0.33, offsetY: 0.00, tint: '#b6c2d2', emTint: '#eab470', emInt: 0.92 },
    { repeatX: 1.0, repeatY: 1.2, offsetX: 0.66, offsetY: 0.14, tint: '#c0c6cf', emTint: '#f2ba72', emInt: 0.98 },
    { repeatX: 1.4, repeatY: 1.1, offsetX: 0.18, offsetY: 0.06, tint: '#aebcd0', emTint: '#e2ae6c', emInt: 0.85 },
  ].map((cfg, i) => {
    const fallback = secAtlases[i % secAtlases.length];
    const m = trackMat(new THREE.MeshStandardMaterial({
      map: fallback.map,
      emissiveMap: fallback.emissiveMap,
      emissive: new THREE.Color(cfg.emTint),
      emissiveIntensity: cfg.emInt,
      color: new THREE.Color(cfg.tint),
      roughness: 0.80,
      metalness: 0.06,
      envMapIntensity: 1.05,
    }));
    upgradeBuildingFacadePhotoreal(m, 'kyoto-secondary-facade.jpg', {
      repeatX: cfg.repeatX,
      repeatY: cfg.repeatY,
      offsetX: cfg.offsetX,
      offsetY: cfg.offsetY,
      emissiveBoost: 1.15,
      trackTex,
    });
    return m;
  });

  const secPhotoKeys = ['soba', 'tea', 'bookshop', 'kissaten', 'izakaya'];

  SECONDARY_BLUEPRINTS.forEach((sb, idx) => {
    const faceX = sb.side * (3.65 + (seeded(idx * 17) - 0.5) * 0.35);
    const dirIn = -sb.side;
    const bDepth = 8.4 + seeded(idx * 23) * 3.0;
    const bH = sb.storeys * 2.85 + 0.6;
    const uMat = photorealFacadeMats[idx % photorealFacadeMats.length];

    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bDepth, bH, sb.frontageM - 0.12)), [
      sb.side < 0 ? uMat : matConcrete,
      sb.side > 0 ? uMat : matConcrete,
      matKawara, matConcrete, uMat, uMat,
    ]);
    body.position.set(faceX + sb.side * (bDepth * 0.5), bH * 0.5, sb.zCenter);
    group.add(body);
    occluderMeshes.push(body);
    colliders.addBox(
      faceX,
      faceX + sb.side * bDepth,
      0,
      bH + 0.8,
      sb.zCenter - sb.frontageM * 0.5,
      sb.zCenter + sb.frontageM * 0.5,
      sb.id
    );

    // Ground threshold + sloped eave
    const th = new THREE.Mesh(trackGeo(boxAtScale(0.65, 0.16, sb.frontageM)), matKerb);
    th.position.set(faceX + dirIn * 0.06, 0.08, sb.zCenter);
    group.add(th);
    createEaveAssembly(sb.side, faceX, 2.85, sb.zCenter, sb.frontageM, 0.68, 0.26);

    // Pitched kawara gable OR stepped parapet roof (properly seated over building envelope!)
    if (sb.style === 'machiya') {
      const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bDepth * 0.94, 0.24, sb.frontageM + 0.14)), matKawara);
      roof.position.set(faceX + sb.side * (bDepth * 0.48), bH + 0.34, sb.zCenter);
      roof.rotation.z = sb.side * 0.16;
      group.add(roof);
      if (sb.type === 'sento') {
        const chim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.62, 11.5, 10)), matConcrete);
        chim.position.set(faceX + sb.side * (bDepth * 0.78), bH + 4.8, sb.zCenter);
        group.add(chim);
      }
    } else {
      const para = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bDepth + 0.1, 0.42, sb.frontageM)), matConcrete);
      para.position.set(faceX + sb.side * (bDepth * 0.5), bH + 0.21, sb.zCenter);
      group.add(para);
    }

    // Ground-floor photographed Kyoto interior peek framed behind 3D wooden koshi slats (zero flat yellow squares!)
    const secPhoto = shopPhotoTex[secPhotoKeys[idx % secPhotoKeys.length]];
    const secIntMat = trackMat(createParallaxInteriorMaterial(secPhoto, {
      roomDepth: 0.20,
      glowBoost: 0.62,
      tintHex: sb.temp,
    }));
    parallaxInteriorMats.push(secIntMat);
    const winPane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(sb.frontageM * 0.66, 1.85)), secIntMat);
    winPane.position.set(faceX + dirIn * 0.02, 1.25, sb.zCenter);
    winPane.rotation.y = sb.side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    group.add(winPane);
    secIntMat.userData.pane = winPane.position;
    const nSecSlats = Math.max(5, Math.floor((sb.frontageM * 0.66) / 0.24));
    for (let k = 0; k <= nSecSlats; k++) {
      const kz = sb.zCenter - sb.frontageM * 0.33 + (k / nSecSlats) * (sb.frontageM * 0.66);
      pushInst(koshiMats, faceX + dirIn * 0.045, 1.25, kz, 0.045, 1.88, 0.036);
    }

    // Authentic Kyoto wooden slatted Andon lantern OR dark carved yakisugi plaque (ZERO white rectangles!)
    const entry = resolvePool([sb.mainWord])[0];
    if (entry && sb.zCenter < 18) {
      const useAndon = (idx % 3 !== 2);
      const kTex = trackTex(useAndon
        ? createAndonLanternTexture(entry.text, entry.reading, {
            coreHex: sb.style === 'machiya' ? '#f0be6e' : '#d8c5a0',
            midHex:  sb.style === 'machiya' ? '#b06d30' : '#7b684b',
            edgeHex: '#331c0d',
            accentHex: sb.type === 'ryokan' ? '#9c2c1e' : '#2a5178',
          })
        : createWoodPlaqueTexture(entry.text, entry.reading, { darkWood: true })
      );
      const kMat = trackMat(useAndon
        ? new THREE.MeshBasicMaterial({ map: kTex })
        : plaqueMat(kTex)
      );
      const signW = useAndon ? 0.46 : 0.46;
      const signH = useAndon ? 1.28 : 1.24;
      const kMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(signW, signH, 0.14)), [
        matDarkTimber, matDarkTimber, matDarkTimber, matDarkTimber, kMat, kMat,
      ]);
      const kx = faceX + dirIn * 0.44;
      const ky = Math.min(bH - 1.0, 3.45 + (idx % 3) * 0.72);
      const kz = sb.zCenter + (idx % 2 === 0 ? 0.6 : -0.6);
      kMesh.position.set(kx, ky, kz);
      group.add(kMesh);
      for (const dy of [-0.38, 0.38]) {
        const br = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.045, 0.045)), matIron);
        br.position.set(faceX + dirIn * 0.20, ky + dy, kz);
        group.add(br);
      }
      const halo = useAndon ? new THREE.Sprite(trackMat(new THREE.SpriteMaterial({
        map: haloTex, color: new THREE.Color(sb.temp), transparent: true, opacity: 0.14,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }))) : null;
      if (halo) {
        halo.position.set(kx + dirIn * 0.06, ky, kz);
        halo.scale.set(2.0, 2.6, 1);
        group.add(halo);
      }
      registerSignTarget(entry, kMesh, new THREE.Vector3(kx, ky, kz), 1.30, 'kanban', halo, sb.temp, 0.14);
      if (sb.zCenter > -38 && sb.zCenter < 16) {
        pushStreetLight(kx, ky, kz, sb.temp);
      }
    }
    pushInst(pipeMats, faceX + dirIn * 0.06, bH * 0.5, sb.zCenter + sb.frontageM * 0.46, 0.08, bH, 0.08);
  });

  // ---- COMMIT INSTANCED ARCHITECTURAL DETAILS (1 DRAW CALL EACH!) ----
  function addInstanced(geo, mat, mats) {
    if (!mats.length) return;
    const im = new THREE.InstancedMesh(trackGeo(geo), mat, mats.length);
    for (let i = 0; i < mats.length; i++) im.setMatrixAt(i, mats[i]);
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
  }
  addInstanced(new THREE.BoxGeometry(1, 1, 1), matDarkTimber, rafterMats);
  addInstanced(new THREE.CylinderGeometry(0.5, 0.5, 1, 8), matKawara, kawaraEndMats);
  addInstanced(new THREE.BoxGeometry(1, 1, 1), matDarkTimber, koshiMats);
  addInstanced(new THREE.CylinderGeometry(0.5, 0.5, 1, 6), matIron, pipeMats);
  addInstanced(new THREE.BoxGeometry(1, 1, 1), matIron, meterMats);
  addInstanced(new THREE.BoxGeometry(1, 1, 1), matConcrete, acMats);

  // ---- RAISED CHISELED GRANITE STREET CURBS (6.2m HUMAN-SCALE CURB-TO-CURB!) ----
  const curbGeoNear = trackGeo(boxAtScale(0.46, 0.16, 66));
  const curbGeoFar  = trackGeo(boxAtScale(0.46, 0.16, 46));
  for (const side of [-1, 1]) {
    const c1 = new THREE.Mesh(curbGeoNear, matKerb);
    c1.position.set(side * 3.34, 0.08, -6);
    group.add(c1);
    const c2 = new THREE.Mesh(curbGeoFar, matKerb);
    c2.position.set(side * 3.34, 0.08, -86);
    group.add(c2);
  }

  // ---- HUMAN-SCALE JAPANESE VENDING MACHINE (自動販売機) IN QUIET RECESS ----
  const vmTex = trackTex(createVendingMachineTexture());
  const vmFrontMat = trackMat(new THREE.MeshBasicMaterial({ map: vmTex }));
  const vmEntry = resolvePool(['茶', '紅茶', '水'])[0];
  const vmMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.76, 1.88, 1.18)), [
    vmFrontMat, matIron, matIron, matIron, matIron, matIron,
  ]);
  vmMesh.position.set(-3.24, 1.02, -16.8);
  group.add(vmMesh);
  const vmHalo = new THREE.Sprite(trackMat(new THREE.SpriteMaterial({
    map: haloTex, color: new THREE.Color('#8ec8dc'), transparent: true, opacity: 0.16,
    blending: THREE.AdditiveBlending, depthWrite: false,
  })));
  vmHalo.position.set(-2.75, 1.22, -16.8);
  vmHalo.scale.set(2.8, 3.0, 1);
  group.add(vmHalo);
  registerSignTarget(vmEntry, vmMesh, new THREE.Vector3(-3.24, 1.1, -16.8), 1.15, 'vending', vmHalo, '#8ec8dc', 0.16);
  pushStreetLight(-2.6, 1.3, -16.8, '#80c6dc');

  // ---- UTILITY POLES + TRANSFORMERS + CATENARY POWER LINES ----
  const poleCoords = [[-3.18, 17.0], [3.18, -5.2], [-3.18, -16.2], [3.18, -32.8], [-3.18, -66.0], [3.18, -82.0]];
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.10, 0.15, 9.8, 8));
  const armGeo  = trackGeo(new THREE.BoxGeometry(1.55, 0.09, 0.09));
  const trGeo   = trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.78, 10));
  for (const [px, pz] of poleCoords) {
    const pole = new THREE.Mesh(poleGeo, matIron);
    pole.position.set(px, 4.9, pz);
    group.add(pole);
    const arm1 = new THREE.Mesh(armGeo, matIron);
    arm1.position.set(px, 8.6, pz);
    group.add(arm1);
    const arm2 = new THREE.Mesh(armGeo, matIron);
    arm2.position.set(px, 7.7, pz);
    group.add(arm2);
    const tr = new THREE.Mesh(trGeo, matConcrete);
    tr.position.set(px - Math.sign(px) * 0.34, 7.1, pz);
    group.add(tr);
  }

  const wireVerts = [];
  function addCatenary(ax, ay, az, bx, by, bz, sag = 0.72) {
    const segs = 14;
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs, t1 = (s + 1) / segs;
      wireVerts.push(
        ax + (bx - ax) * t0, ay + (by - ay) * t0 - Math.sin(t0 * Math.PI) * sag, az + (bz - az) * t0,
        ax + (bx - ax) * t1, ay + (by - ay) * t1 - Math.sin(t1 * Math.PI) * sag, az + (bz - az) * t1
      );
    }
  }
  for (let i = 0; i < poleCoords.length - 1; i++) {
    const [x0, z0] = poleCoords[i];
    const [x1, z1] = poleCoords[i + 1];
    if (Math.abs(z0 - z1) > 38) continue;
    addCatenary(x0, 8.6, z0, x1, 8.6, z1, 0.78);
    addCatenary(x0, 7.7, z0, x1, 7.7, z1, 0.65);
  }
  // Cross-alley service drop wires at realistic roof-eave height
  for (const wz of [12.0, 2.5, -10.0, -24.0]) {
    addCatenary(-3.55, 6.4, wz, 3.55, 6.2, wz - 1.5, 0.52);
  }
  const wireGeo = trackGeo(new THREE.BufferGeometry());
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wireVerts, 3));
  group.add(new THREE.LineSegments(wireGeo, trackMat(new THREE.LineBasicMaterial({ color: '#101824', transparent: true, opacity: 0.84 }))));

  // ---- CROSS-STREET 3-LENS JAPANESE TRAFFIC SIGNALS & FLANKING KYOTO AVENUE BUILDINGS ----
  const trafficLenses = [];
  const offLampMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.4 }));
  for (const [tx, tz] of [[-5.6, -43.5], [5.6, -61.5]]) {
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.11, 5.8, 8)), matIron);
    pole.position.set(tx, 2.9, tz);
    group.add(pole);
    const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.09, 0.09)), matIron);
    arm.position.set(tx - Math.sign(tx) * 1.0, 5.5, tz);
    group.add(arm);
    const hx = tx - Math.sign(tx) * 1.55;
    const box = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.06, 0.34, 0.28)), matIron);
    box.position.set(hx, 5.5, tz);
    group.add(box);
    // 3 authentic compact horizontal lenses (left green, center amber, right red) with dark hoods!
    const lGreen = trackMat(new THREE.MeshBasicMaterial({ color: '#39b890' }));
    const lAmber = trackMat(new THREE.MeshBasicMaterial({ color: '#2b2416' }));
    const lRed   = trackMat(new THREE.MeshBasicMaterial({ color: '#2b1616' }));
    const lensMats = [lGreen, lAmber, lRed];
    [-0.31, 0.0, 0.31].forEach((dx, li) => {
      const rim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 12, 1, true)), offLampMat);
      rim.rotation.x = Math.PI * 0.5;
      rim.position.set(hx + dx, 5.5, tz + 0.18);
      group.add(rim);
      const lens = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.088, 12)), lensMats[li]);
      lens.position.set(hx + dx, 5.5, tz + 0.155);
      group.add(lens);
    });
    trafficLenses.push({ green: lGreen, amber: lAmber, red: lRed });
    pushStreetLight(hx, 5.2, tz, '#38b48c');
  }

  // Flanking photorealistic Kyoto buildings framing the left & right avenues of the Crossing!
  const crossingFlanks = [
    { x: -16.5, z: -69.5, w: 12.5, h: 12.2, d: 9.6, matIdx: 0 },
    { x: -29.5, z: -68.0, w: 12.0, h: 15.8, d: 10.4, matIdx: 2 },
    { x:  16.8, z: -69.2, w: 12.2, h: 13.5, d: 9.8, matIdx: 1 },
    { x:  30.2, z: -67.8, w: 13.0, h: 16.4, d: 10.6, matIdx: 3 },
    { x: -22.0, z: -36.5, w: 12.0, h: 11.4, d: 9.2, matIdx: 3 },
    { x:  22.0, z: -36.2, w: 12.0, h: 12.8, d: 9.2, matIdx: 0 },
  ];
  for (const cf of crossingFlanks) {
    const fMat = photorealFacadeMats[cf.matIdx % photorealFacadeMats.length];
    const bMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cf.w, cf.h, cf.d)), [
      fMat, fMat, matKawara, matConcrete, fMat, fMat,
    ]);
    bMesh.position.set(cf.x, cf.h * 0.5, cf.z);
    group.add(bMesh);
    colliders.addCenteredBox(cf.x, cf.h * 0.5, cf.z, cf.w, cf.h + 0.6, cf.d, 'crossing-flank');
    const eave = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cf.w + 0.5, 0.24, 1.1)), matKawara);
    eave.position.set(cf.x, 3.0, cf.z + cf.d * 0.5 + 0.35);
    eave.rotation.x = 0.24;
    group.add(eave);
  }

  // V12: Register physical 3D collider for elevated concrete viaduct deck & support piers!
  const viaductZ = -78;
  const viaductY = 12.2;
  colliders.addCenteredBox(0, viaductY + 0.4, viaductZ, 190, 3.0, 4.9, 'viaduct');
  for (const px of [-9.5, 9.5, -34, 34]) {
    colliders.addCenteredBox(px, (viaductY - 0.9) * 0.5, viaductZ, 2.2, viaductY, 2.8, 'viaduct-pier');
  }
  // Main concrete box girder deck with steel lower flange & drainage seams
  const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(190, 1.75, 4.4)), matConcrete);
  deck.position.set(0, viaductY, viaductZ);
  group.add(deck);
  const flange = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(190, 0.28, 4.7)), matIron);
  flange.position.set(0, viaductY - 0.92, viaductZ);
  group.add(flange);
  const parapet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(190, 0.72, 0.22)), matConcrete);
  parapet.position.set(0, viaductY + 1.24, viaductZ + 2.15);
  group.add(parapet);
  const topRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(190, 0.08, 0.08)), matIron);
  topRail.position.set(0, viaductY + 1.78, viaductZ + 2.15);
  group.add(topRail);

  // Tapered concrete support piers with flared column caps
  for (const px of [-9.5, 9.5, -34, 34]) {
    const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.85, viaductY - 0.9, 2.4)), matConcrete);
    pier.position.set(px, (viaductY - 0.9) * 0.5, viaductZ);
    group.add(pier);
    const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.75, 3.2)), matConcrete);
    cap.position.set(px, viaductY - 1.25, viaductZ);
    group.add(cap);
  }
  // Overhead steel catenary gantries & wires
  const mastGeo = trackGeo(new THREE.BoxGeometry(0.24, 5.2, 0.24));
  for (const mx of [-32, -12, 12, 32]) {
    const mast = new THREE.Mesh(mastGeo, matIron);
    mast.position.set(mx, viaductY + 3.4, viaductZ + 1.9);
    group.add(mast);
    const xArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.18, 4.2)), matIron);
    xArm.position.set(mx, viaductY + 5.6, viaductZ);
    group.add(xArm);
  }
  const catWire = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(180, 0.05, 0.05)), matIron);
  catWire.position.set(0, viaductY + 5.15, viaductZ);
  group.add(catWire);

  // Detailed 5-car Kyoto Commuter Train (bogies, HVAC, pantographs, headlights & ruby tail-light!)
  const trainGroup = new THREE.Group();
  const trainTex = trackTex(createTrainCarTexture());
  const trainFaceMat = trackMat(new THREE.MeshBasicMaterial({ map: trainTex }));
  const trainShellMat = trackMat(new THREE.MeshStandardMaterial({ color: '#243042', roughness: 0.45, metalness: 0.42 }));
  const carMats = [trainShellMat, trainShellMat, trainShellMat, trainShellMat, trainFaceMat, trainFaceMat];
  const carGeo = trackGeo(new THREE.BoxGeometry(COACH.length, COACH.height, COACH.depth));
  const bogieGeo = trackGeo(new THREE.BoxGeometry(2.2, 0.52, 2.1));
  const hvacGeo = trackGeo(new THREE.BoxGeometry(3.2, 0.36, 1.55));
  for (let c = -COACH.halfCount; c <= COACH.halfCount; c++) {
    const cx = c * COACH.pitch;
    const car = new THREE.Mesh(carGeo, carMats);
    car.position.set(cx, 0, 0);
    trainGroup.add(car);
    // Undercarriage bogies
    for (const bx of [-3.8, 3.8]) {
      const bog = new THREE.Mesh(bogieGeo, matIron);
      bog.position.set(cx + bx, -1.62, 0);
      trainGroup.add(bog);
    }
    const hvac = new THREE.Mesh(hvacGeo, matIron);
    hvac.position.set(cx, 1.64, 0);
    trainGroup.add(hvac);
  }
  const headGlow = new THREE.Sprite(trackMat(new THREE.SpriteMaterial({
    map: haloTex, color: new THREE.Color('#ffdfa0'), transparent: true, opacity: 0.48,
    blending: THREE.AdditiveBlending, depthWrite: false,
  })));
  headGlow.position.set(31.6, -0.35, 1.0);
  headGlow.scale.set(4.5, 2.6, 1);
  trainGroup.add(headGlow);
  const tailGlow = new THREE.Sprite(trackMat(new THREE.SpriteMaterial({
    map: haloTex, color: new THREE.Color('#d83e30'), transparent: true, opacity: 0.42,
    blending: THREE.AdditiveBlending, depthWrite: false,
  })));
  tailGlow.position.set(-31.6, -0.35, 1.0);
  tailGlow.scale.set(3.2, 2.0, 1);
  trainGroup.add(tailGlow);

  const trainLight = new THREE.PointLight(PALETTE.tempTrain, 12.0, 26, 1.6);
  trainLight.position.set(0, WINDOW_Y, COACH.depth * 0.5);
  trainGroup.add(trainLight);

  trainGroup.position.set(-80, viaductY + 2.85, viaductZ);
  group.add(trainGroup);

  const trainEntry = resolvePool(['電車', '駅', '旅行'])[0];
  let trainTargetObj = null;
  if (trainEntry) {
    trainTargetObj = {
      ...trainEntry, mesh: trainGroup.children[0],
      pos: new THREE.Vector3(0, viaductY + 2.85, viaductZ),
      radius: 10, archetype: 'train',
    };
    trainGroup.children.forEach((child) => {
      if (child.isMesh) { child.userData.signTarget = trainTargetObj; signMeshes.push(child); }
    });
    signTargets.push(trainTargetObj);
  }
  // The existing point represents the nearest occupied bay. Wet reflections
  // see every bay through one reference to the already painted train texture.
  const windowZ = viaductZ + COACH.depth * 0.5;
  const windowY = trainGroup.position.y + WINDOW_Y;
  const coachFrame = new THREE.Vector4(0, windowY, windowZ, 0);
  const coachUniforms = { uCoach: { value: coachFrame }, uCoachMap: { value: trainTex } };
  const signCatches = [];
  for (const sign of signTargets) {
    if (sign.archetype !== 'kanban') continue;
    const sides = sign.mesh.material;
    const face = Array.isArray(sides) ? sides[4] : sides;
    // The upper face is always the shared wood or iron frame. Never tint it.
    if (!face?.map || !face.color || face === sides[2]) continue;
    signCatches.push(catchLetter(face, sign.pos.x, sign.pos.z, windowZ));
  }
  for (const pane of parallaxInteriorMats) {
    Object.assign(pane.uniforms, coachUniforms);
    const pos = pane.userData.pane;
    const { sampleX, strength } = receiver(pos.x, pos.z, windowZ);
    pane.uniforms.uWetReturn = { value: 0 };
    signCatches.push((x, fade) => {
      pane.uniforms.uWetReturn.value = carriageLight(x, sampleX) * strength * fade;
    });
  }

  // ============================================================================
  // 5D. SIDE-OFFSET SHINTO TORII (SHRINE APPROACH) + ATMOSPHERIC DISTANT PAGODA
  //     (Separated by scale, occlusion & aerial perspective — NOT stacked centered like a logo!)
  // ============================================================================
  const toriiGrp = new THREE.Group();
  const matTorii = trackMat(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b83c2c'), roughness: 0.56, metalness: 0.06, envMapIntensity: 1.15,
  }));
  for (const tx of [-3.2, 3.2]) {
    const col = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.36, 7.6, 12)), matTorii);
    col.position.set(tx, 3.8, 0);
    toriiGrp.add(col);
    const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.46, 0.9, 12)), matGranite);
    base.position.set(tx, 0.45, 0);
    toriiGrp.add(base);
  }
  const kasagi = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.2, 0.52, 0.78)), matDarkTimber);
  kasagi.position.set(0, 7.75, 0);
  toriiGrp.add(kasagi);
  const shimaki = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.4, 0.42, 0.60)), matTorii);
  shimaki.position.set(0, 7.28, 0);
  toriiGrp.add(shimaki);
  const nuki = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.9, 0.36, 0.44)), matTorii);
  nuki.position.set(0, 5.95, 0);
  toriiGrp.add(nuki);

  const shrineEntry = resolvePool(['神社', '伝統', '文化'])[0];
  const plqTex = trackTex(createWoodPlaqueTexture(shrineEntry?.text || '神社', 'じんじゃ', { darkWood: true }));
  const plaque = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, 1.38, 0.18)), [
    matDarkTimber, matDarkTimber, matDarkTimber, matDarkTimber,
    trackMat(new THREE.MeshStandardMaterial({ map: plqTex, roughness: 0.6 })), matDarkTimber,
  ]);
  plaque.position.set(0, 6.65, 0.24);
  toriiGrp.add(plaque);
  // Flanking carved stone tōrō lanterns
  for (const tx of [-4.4, 4.4]) {
    const st = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 2.4, 0.55)), matGranite);
    st.position.set(tx, 1.2, 0.7);
    toriiGrp.add(st);
    const hl = new THREE.Sprite(trackMat(new THREE.SpriteMaterial({
      map: haloTex, color: new THREE.Color('#f2a854'), transparent: true, opacity: 0.30,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })));
    hl.position.set(tx, 2.55, 0.7);
    hl.scale.set(3.2, 3.2, 1);
    toriiGrp.add(hl);
  }
  const toriiPt = new THREE.PointLight('#e87c44', 6.5, 16, 1.7);
  toriiPt.position.set(0, 4.8, 1.2);
  toriiGrp.add(toriiPt);
  // Placed organically down left-offset shrine approach beyond crossing!
  toriiGrp.position.set(-7.6, 0, -94);
  toriiGrp.rotation.y = 0.24;
  group.add(toriiGrp);
  if (shrineEntry) {
    registerSignTarget(shrineEntry, plaque, new THREE.Vector3(-7.6, 6.65, -93.6), 3.6, 'shrine');
  }

  // Distant 5-Tier Yasaka Pagoda — offset right & deeper in misty distance (revealed naturally through roof gaps!)
  const cityBokehPos = [];
  const cityBokehCol = [];
  const cityBokehSz = [];
  const cWarm  = new THREE.Color('#ebb05c');
  const cIvory = new THREE.Color('#e5dfd0');
  const cCoral = new THREE.Color('#d2624c');
  const cSeiji = new THREE.Color('#5faab2');
  {
    const px = 19.5, pz = -148;
    const pagBodyMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1b2c44', roughness: 0.78, metalness: 0.05 }));
    const pagRoofMat = trackMat(new THREE.MeshStandardMaterial({ color: '#2b405c', roughness: 0.62, metalness: 0.14 }));
    const eaveWashMat = trackMat(new THREE.MeshBasicMaterial({ color: '#9a6838' }));
    for (let tier = 0; tier < 5; tier++) {
      const w = 12.6 - tier * 1.5;
      const h = 4.6;
      const ty = 10 + tier * 6.4;
      const core = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.56, h, w * 0.56)), pagBodyMat);
      core.position.set(px, ty, pz);
      group.add(core);
      const wash = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.64, 0.36, w * 0.64)), eaveWashMat);
      wash.position.set(px, ty + h * 0.36, pz);
      group.add(wash);
      const roof = new THREE.Mesh(trackGeo(createPagodaRoofGeometry(w * 1.24, w * 0.44, 2.7)), pagRoofMat);
      roof.position.set(px, ty + h * 0.44, pz);
      group.add(roof);
      cityBokehPos.push(px, ty + 0.8, pz + w * 0.34);
      cityBokehCol.push(cWarm.r, cWarm.g, cWarm.b);
      cityBokehSz.push(5.2 - tier * 0.4);
    }
    const spire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.32, 11.5, 8)), pagRoofMat);
    spire.position.set(px, 47.0, pz);
    group.add(spire);
  }

  // ============================================================================
  // 5E. 4-LAYER SCULPTURAL ROOFTOPS, LAYERED METROPOLIS SKYLINE & HIGASHIYAMA MIST RIDGES
  //     (Visible from Rooftops AND framing the bottom 8-14% of John's d=820 Wide Sky!)
  // ============================================================================
  const midFace = createTowerFace(5, 0.20), farFace = createTowerFace(17, 0.19);
  for (const f of [midFace, farFace]) { trackTex(f.map); trackTex(f.emissiveMap); }
  const midCityMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#2b4468', roughness: 0.78, metalness: 0.08, envMapIntensity: 0.9, map: midFace.map, emissiveMap: midFace.emissiveMap, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.62,
  }));
  const farCityMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#34527c', roughness: 0.85, metalness: 0.05, envMapIntensity: 0.8, map: farFace.map, emissiveMap: farFace.emissiveMap, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.58,
  }));
  const bareCityMat = trackMat(new THREE.MeshStandardMaterial({ color: '#22395a', roughness: 0.82, metalness: 0.06, envMapIntensity: 0.8 }));   // roofs, tanks and masts
  const gableRoofMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#253954', roughness: 0.66, metalness: 0.12,
  }));

  const skyline = [];   // [x0, x1, top, z0, z1] of every block: what can stand in front of a word over the roofs
  // 110 varied architectural blocks (sloped machiya roofs, stepped parapets, water tanks, aerials & warm windows!)
  for (let i = 0; i < 110; i++) {
    const ang = (i / 110) * Math.PI * 2 + seeded(i * 11) * 0.07;
    const layer = i < 38 ? 0 : i < 76 ? 1 : 2;
    const rad = layer === 0 ? (34 + seeded(i * 19) * 58)
              : layer === 1 ? (95 + seeded(i * 23) * 105)
              : (205 + seeded(i * 29) * 145);
    const tx = Math.cos(ang) * rad;
    const tz = Math.sin(ang) * rad - 55;
    // Keep hero alley & crossing completely clear!
    if (Math.abs(tx) < 15 && tz > -115 && tz < 36) continue;
    if (tz > -65 && tz < -38 && Math.abs(tx) < 62) continue;

    const tw = 9 + seeded(i * 31) * (layer === 2 ? 22 : 13);
    const td = 9 + seeded(i * 37) * (layer === 2 ? 18 : 11);
    const th = layer === 0 ? (10 + seeded(i * 41) * 18)
             : layer === 1 ? (18 + Math.pow(seeded(i * 43), 1.2) * 34)
             : (26 + Math.pow(seeded(i * 47), 1.25) * 58);

    let bMat;
    if (layer === 0) {
      // Near crossing & rooftop blocks use REAL photographed Kyoto Showa facades!
      bMat = photorealFacadeMats[i % photorealFacadeMats.length];
    } else if (layer === 1 && seeded(i * 53) > 0.22) {
      bMat = photorealFacadeMats[(i + 2) % photorealFacadeMats.length];
    } else {
      bMat = layer === 2 ? farCityMat : midCityMat;
    }

    const own = bMat === midCityMat || bMat === farCityMat;
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(tw, th, td)), own ? [bMat, bMat, bareCityMat, bareCityMat, bMat, bMat] : bMat);
    mesh.position.set(tx, th * 0.5, tz);
    group.add(mesh);
    skyline.push([tx - tw * 0.5 - 1, tx + tw * 0.5 + 1, th + 4, tz - td * 0.5, tz + td * 0.5]);

    // Sculptural roof silhouettes: sloped gables on low blocks, penthouses/tanks/aerials on taller towers!
    if (th < 24) {
      const gable = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(Math.max(tw, td) * 0.72, 4.2, 4)), gableRoofMat);
      gable.rotation.y = Math.PI * 0.25;
      gable.position.set(tx, th + 2.1, tz);
      group.add(gable);
    } else {
      const phW = tw * 0.46, phH = 3.2 + seeded(i * 59) * 4.5;
      const ph = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(phW, phH, td * 0.46)), bareCityMat);
      ph.position.set(tx + (seeded(i * 61) - 0.5) * tw * 0.24, th + phH * 0.5, tz);
      group.add(ph);
      if (seeded(i * 67) > 0.45) {
        const tank = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.1, 1.1, 2.4, 8)), bareCityMat);
        tank.position.set(tx - tw * 0.22, th + 1.2, tz + td * 0.15);
        group.add(tank);
      }
      if (th > 48) {
        const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.10, 0.22, 10.5, 5)), bareCityMat);
        mast.position.set(tx, th + phH + 5.2, tz);
        group.add(mast);
        cityBokehPos.push(tx, th + phH + 10.6, tz);
        cityBokehCol.push(0.92, 0.28, 0.22);
        cityBokehSz.push(4.0);
      }
    }

    // Sparse warm apartment/office window bokeh anchored cleanly to outer walls
    const nWins = 5 + Math.floor(seeded(i * 71) * 9);
    for (let w = 0; w < nWins; w++) {
      const face = w % 4;
      const fx = face === 0 ? tw * 0.51 : face === 1 ? -tw * 0.51 : (seeded(i * 73 + w) - 0.5) * tw * 0.84;
      const fz = face === 2 ? td * 0.51 : face === 3 ? -td * 0.51 : (seeded(i * 79 + w) - 0.5) * td * 0.84;
      cityBokehPos.push(tx + fx, 4 + seeded(i * 83 + w) * (th - 6), tz + fz);
      const pick = seeded(i * 89 + w);
      const col = pick < 0.62 ? cWarm : pick < 0.82 ? cIvory : pick < 0.92 ? cCoral : cSeiji;
      cityBokehCol.push(col.r, col.g, col.b);
      cityBokehSz.push(1.8 + seeded(i * 97 + w) * 2.6);
    }
  }

  // Distant Grounded Higashiyama & Kitayama Mountain Mist Horizons (craggy multi-octave Kyoto ridges!)
  const ridgeLayers = [
    { R: 920,  baseH: 48, amp1: 28, amp2: 16, seedOff: 1.3, colTop: '#132846', colBot: '#040a16' },
    { R: 1160, baseH: 74, amp1: 38, amp2: 22, seedOff: 4.7, colTop: '#1c375c', colBot: '#071326' },
  ];
  for (const rl of ridgeLayers) {
    const segs = 192;
    const rPos = [], rCol = [], rIdx = [];
    const cTop = new THREE.Color(rl.colTop);
    const cBot = new THREE.Color(rl.colBot);
    for (let i = 0; i <= segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const x = Math.cos(ang) * rl.R;
      const z = Math.sin(ang) * rl.R - 55;
      // Folded multi-octave mountain peaks (organic Higashiyama skyline, never smooth sine waves!)
      const p1 = 1.0 - Math.abs(Math.sin(ang * 2.5 + rl.seedOff));
      const p2 = 1.0 - Math.abs(Math.cos(ang * 6.0 + rl.seedOff * 2.1));
      const p3 = Math.sin(ang * 14.0 + rl.seedOff * 3.7) * 0.5 + 0.5;
      const p4 = Math.cos(ang * 29.0 + rl.seedOff) * 0.5 + 0.5;
      const h = rl.baseH + Math.pow(p1, 1.45) * rl.amp1 + Math.pow(p2, 1.7) * rl.amp2 + p3 * 9.5 + p4 * 3.8;
      rPos.push(x, -18, z, x, h, z);
      rCol.push(cBot.r, cBot.g, cBot.b, cTop.r, cTop.g, cTop.b);
      if (i < segs) {
        const a = i * 2, b = i * 2 + 1, c = (i + 1) * 2, d = (i + 1) * 2 + 1;
        rIdx.push(a, d, b, a, c, d);
      }
    }
    const rGeo = trackGeo(new THREE.BufferGeometry());
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
    rGeo.setAttribute('color', new THREE.Float32BufferAttribute(rCol, 3));
    rGeo.setIndex(rIdx);
    group.add(new THREE.Mesh(rGeo, trackMat(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.FrontSide }))));
  }

  // Valley city bokeh scattered across Kyoto basin
  for (let i = 0; i < 900; i++) {
    const ang = seeded(i * 13 + 7) * Math.PI * 2;
    const rad = 24 + Math.pow(seeded(i * 17 + 3), 0.72) * 340;
    const lx = Math.cos(ang) * rad;
    const lz = Math.sin(ang) * rad - 55;
    if (Math.abs(lx) < 10 && lz > -112 && lz < 34) continue;
    cityBokehPos.push(lx, 1.5 + seeded(i * 23) * 8.5, lz);
    const pick = seeded(i * 31);
    const col = pick < 0.64 ? cWarm : pick < 0.82 ? cIvory : pick < 0.92 ? cCoral : cSeiji;
    cityBokehCol.push(col.r, col.g, col.b);
    cityBokehSz.push(1.7 + seeded(i * 37) * 2.8);
  }

  const cbGeo = trackGeo(new THREE.BufferGeometry());
  cbGeo.setAttribute('position', new THREE.Float32BufferAttribute(cityBokehPos, 3));
  cbGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(cityBokehCol, 3));
  cbGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(cityBokehSz, 1));
  const cityBokehMat = trackMat(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uFade: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aSize;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float d = -mv.z;
        if (d < 4.0) { gl_Position = vec4(2.0); gl_PointSize = 0.0; vFade = 0.0; return; }
        vColor = aColor;
        vFade = (1.0 - smoothstep(640.0, 1250.0, d)) * smoothstep(6.0, 24.0, d);
        gl_PointSize = clamp(aSize * uPixelRatio * (185.0 / d), 1.4, 15.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uFade;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float disc = (1.0 - smoothstep(0.24, 0.50, d)) * 0.52 + exp(-d * d * 20.0) * 0.68;
        gl_FragColor = vec4(vColor, disc * vFade * uFade * 0.85);
      }
    `,
  }));
  group.add(new THREE.Points(cbGeo, cityBokehMat));

  // ---- WET KYOTO STREET PLANE (WITH REAL PHOTOGRAPHED ISHIDATAMI DARK BASALT!) ----
  const streetMat = trackMat(createWetCobblestoneMaterial(sharedLightPos, sharedLightCol, wetStoneTex));
  Object.assign(streetMat.uniforms, coachUniforms);
  const streetMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(760, 760)), streetMat);
  streetMesh.rotation.x = -Math.PI * 0.5;
  streetMesh.position.set(0, 0, -55);
  group.add(streetMesh);

  // ---- LOCALIZED SOBA / IZAKAYA COOKING STEAM WISPS ----
  const steamSprites = [];
  const steamSpots = [
    [-3.1, 1.8, 13.4, '#e6a65c'], // Soba house
    [-3.0, 1.6,  0.5, '#e8964a'], // Izakaya
    [ 3.0, 1.5, -9.6, '#b8cadc'], // Ryokan grate
    [-2.8, 1.6, -20.6, '#b6cadc'], // Sento bathhouse steam
  ];
  for (let i = 0; i < steamSpots.length; i++) {
    const [sx, sy, sz, colHex] = steamSpots[i];
    const sp = new THREE.Sprite(trackMat(new THREE.SpriteMaterial({
      map: haloTex, color: new THREE.Color(colHex), transparent: true, opacity: 0.055,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })));
    sp.position.set(sx, sy, sz);
    sp.scale.set(2.4, 2.2, 1);
    group.add(sp);
    steamSprites.push({ sp, baseY: sy, baseX: sx, speed: 0.35 + i * 0.08, phase: i * 1.7 });
  }

  // ---- GPU TOROIDAL NIGHT RAIN ----
  const rainCount = 1200;
  const rPos = new Float32Array(rainCount * 6);
  const rEnd = new Float32Array(rainCount * 2);
  const rSpd = new Float32Array(rainCount * 2);
  for (let i = 0; i < rainCount; i++) {
    const rx = (Math.random() - 0.5) * 52;
    const ry = Math.random() * 46;
    const rz = (Math.random() - 0.5) * 76;
    const spd = 34 + Math.random() * 18;
    rPos[i * 6 + 0] = rx; rPos[i * 6 + 1] = ry; rPos[i * 6 + 2] = rz;
    rPos[i * 6 + 3] = rx; rPos[i * 6 + 4] = ry; rPos[i * 6 + 5] = rz;
    rEnd[i * 2 + 0] = 0.0; rEnd[i * 2 + 1] = 1.0;
    rSpd[i * 2 + 0] = spd; rSpd[i * 2 + 1] = spd;
  }
  const rainGeo = trackGeo(new THREE.BufferGeometry());
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
  rainGeo.setAttribute('aEnd', new THREE.BufferAttribute(rEnd, 1));
  rainGeo.setAttribute('aSpeed', new THREE.BufferAttribute(rSpd, 1));
  const rainMat = trackMat(createGpuRainMaterial());
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  group.add(rainLines);

  const pedestrians = rainyEvening(THREE, { group, trackGeo, trackMat });

  // Layer 1 isolation for half-res wet-street reflection pass (skips stars/kanji!)
  group.traverse((obj) => {
    if (obj !== streetMesh && obj !== rainLines) obj.layers.enable(1);
  });

  function updateSignMastery(knownKanjiSet, fragileKanjiSet = null) {
    for (const sg of signTargets) {
      if (!sg.halo) continue;
      const chars = [...sg.text].filter((c) => /[\u4e00-\u9faf]/.test(c));
      if (!chars.length) continue;
      const knownCount = chars.filter((c) => knownKanjiSet.has(c)).length;
      const hasFragile = fragileKanjiSet ? chars.some((c) => fragileKanjiSet.has(c)) : false;
      if (knownCount === chars.length) {
        sg.halo.material.color.set(PALETTE.kinpakuGold);
        sg.halo.material.opacity = sg.archetype === 'lantern' ? 0.30 : 0.22;
        sg.masteryState = 'owned';
      } else if (hasFragile) {
        sg.halo.material.color.set(PALETTE.lanternAmber);
        sg.halo.material.opacity = sg.archetype === 'lantern' ? 0.26 : 0.18;
        sg.masteryState = 'fragile';
      } else {
        sg.halo.material.color.set(sg.baseHaloColor || PALETTE.kinpakuGold);
        sg.halo.material.opacity = sg.baseHaloOpacity ?? 0.14;
        sg.masteryState = 'unseen';
      }
    }
  }

  let trainCrossingNow = false;
  function update(t, dt, cameraPos, zoneBlend, focusBlend, reducedMotion = false) {
    const worldFade = (1.0 - zoneBlend * 0.96) * (1.0 - focusBlend * 0.88);
    streetMat.uniforms.uTime.value = reducedMotion ? 0 : t;
    streetMat.uniforms.uFade.value = worldFade;
    for (let i = 0; i < parallaxInteriorMats.length; i++) {
      parallaxInteriorMats[i].uniforms.uTime.value = reducedMotion ? 0 : t;
    }
    cityBokehMat.uniforms.uFade.value = (1.0 - zoneBlend * 0.92) * (1.0 - focusBlend * 0.85);
    group.visible = zoneBlend < 0.96;

    // 1. Gentle lantern breeze sway + fragile breathing
    for (const ln of swayingLanterns) {
      const sway = reducedMotion ? 0 : Math.sin(t * 1.15 + ln.phase) * 0.05;
      ln.mesh.rotation.z = sway;
      ln.mesh.position.x = ln.baseX + sway * 0.35;
      ln.cord.position.x = ln.baseX + sway * 0.18;
      ln.halo.position.x = ln.mesh.position.x;
      if (ln.targetObj) ln.targetObj.pos.x = ln.mesh.position.x;
    }
    for (const sg of signTargets) {
      if (sg.masteryState === 'fragile' && sg.halo) {
        sg.halo.material.opacity = (sg.baseHaloOpacity || 0.14) * (0.68 + 0.48 * (0.5 + 0.5 * Math.sin(reducedMotion ? 0 : t * 3.1)));
      }
    }

    // 2. Gliding 5-car Kyoto commuter train (gracefully visible across Alley & Crossing!)
    const trainX = trainPosition(t, reducedMotion);
    trainGroup.position.x = trainX;
    trainCrossingNow = Math.abs(trainX) < 34;
    if (trainTargetObj) trainTargetObj.pos.x = trainX;
    const attention = Math.max(0, 1 - Math.max(zoneBlend, focusBlend));
    const fade = attention * Math.max(0, Math.min(1, (74 - Math.abs(trainX)) / 8));
    coachFrame.set(trainX, windowY, windowZ, fade);
    trainLight.position.x = closestCarOffset(-trainX);
    const spill = carriageLight(trainX, 0) * fade;
    trainLight.intensity = 12.0 * spill;
    pedestrians.update(t, cameraPos, reducedMotion, spill);
    sharedLightPos[15].set(trainX + trainLight.position.x, windowY, windowZ);
    sharedLightCol[15].copy(trainLight.color).multiplyScalar(spill);
    for (const illuminate of signCatches) illuminate(trainX, fade);

    // 3. Kyoto 3-lens traffic signals
    const sigPhase = reducedMotion ? 0 : (t * 0.14) % 1.0;
    const isGreen = sigPhase < 0.60;
    const isAmber = !isGreen && sigPhase < 0.72;
    const isRed   = !isGreen && !isAmber;
    for (const tl of trafficLenses) {
      tl.green.color.set(isGreen ? '#39b890' : '#122420');
      tl.amber.color.set(isAmber ? '#d99a3c' : '#241d12');
      tl.red.color.set(isRed ? '#c84232' : '#261414');
    }

    // 4. Localized cooking & bathhouse steam wisps
    const steamFade = Math.max(0, 1 - Math.max(0, cameraPos.y - 26) / 38) * worldFade;
    for (const st of steamSprites) {
      st.sp.position.y = st.baseY + ((reducedMotion ? 0.6 : t * st.speed) % 2.4);
      st.sp.position.x = st.baseX + (reducedMotion ? 0 : Math.sin(t * 0.45 + st.phase) * 0.22);
      st.sp.material.opacity = 0.048 * steamFade;
    }

    // 6. GPU Toroidal rain (fades cleanly above rooftops!)
    const rainFade = reducedMotion ? 0 : Math.max(0, 1 - Math.max(0, cameraPos.y - 28) / 36) * worldFade;
    rainMat.uniforms.uTime.value = t;
    rainMat.uniforms.uCamPos.value.copy(cameraPos);
    rainMat.uniforms.uOpacity.value = 0.105 * rainFade;
    rainLines.visible = rainFade > 0.008;
  }

  function dispose() {
    pedestrians.dispose();
    for (const g of disposables.geos) g.dispose();
    for (const m of disposables.mats) m.dispose();
    for (const t of disposables.texs) t.dispose();
    disposables.geos.clear();
    disposables.mats.clear();
    disposables.texs.clear();
  }

  return {
    group,
    colliders,
    streetMesh,
    streetMat,
    signTargets,
    signMeshes,
    occluderMeshes,
    skyline,
    poles: poleCoords,
    cityBokehMat,
    updateSignMastery,
    isTrainCrossing: () => trainCrossingNow,
    update,
    dispose,
  };
}
