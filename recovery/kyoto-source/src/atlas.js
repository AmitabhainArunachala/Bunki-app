import * as THREE from 'three';

const MINCHO_FONT = '"Shippori Mincho B1", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", Georgia, serif';
const BRUSH_FONT  = '"Yuji Syuku", "Shippori Mincho B1", "Hiragino Mincho ProN", serif';

// 1. Razor-Crisp 4096x4096 GPU Kanji Glyph Atlas (high-contrast engraved calligraphy, zero muddy shadow!)
export function buildKanjiAtlas(kanjiRows) {
  const cols = 48;
  const rows = Math.ceil(kanjiRows.length / cols);
  const cell = 84;
  const W = cols * cell;
  const H = Math.min(4096, Math.ceil((rows * cell) / 64) * 64);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `500 62px ${MINCHO_FONT}`;

  const uvRects = new Float32Array(kanjiRows.length * 4);
  for (let i = 0; i < kanjiRows.length; i++) {
    const ch = kanjiRows[i][0];
    const cx = i % cols;
    const cy = Math.floor(i / cols);
    const px = cx * cell;
    const py = cy * cell;

    ctx.fillText(ch, px + cell * 0.5, py + cell * 0.52);

    uvRects[i * 4 + 0] = px / W;
    uvRects[i * 4 + 1] = 1.0 - (py + cell) / H;
    uvRects[i * 4 + 2] = cell / W;
    uvRects[i * 4 + 3] = cell / H;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;

  return { texture, uvRects };
}

// 2. High-Density 4096x4096 GPU Floating Words + Kana + Grammar Halo Atlas
export function buildWordAtlas(entries) {
  const cols = 25;
  const cellW = 162;
  const cellH = 38;
  const maxItems = Math.min(entries.length, 2675);
  const rows = Math.ceil(maxItems / cols);
  const W = cols * cellW;
  const H = Math.min(4096, Math.ceil((rows * cellH) / 64) * 64);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';

  const uvRects = new Float32Array(maxItems * 4);
  for (let i = 0; i < maxItems; i++) {
    const text = entries[i].text;
    const cx = i % cols;
    const cy = Math.floor(i / cols);
    const px = cx * cellW;
    const py = cy * cellH;

    const fs = text.length <= 2 ? 25 : text.length <= 4 ? 21 : text.length <= 7 ? 16 : 14;
    ctx.font = `400 ${fs}px ${MINCHO_FONT}`;
    ctx.fillText(text, px + cellW * 0.5, py + cellH * 0.54, cellW - 10);

    uvRects[i * 4 + 0] = px / W;
    uvRects[i * 4 + 1] = 1.0 - (py + cellH) / H;
    uvRects[i * 4 + 2] = cellW / W;
    uvRects[i * 4 + 3] = cellH / H;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  return { texture, uvRects, count: maxItems, aspect: cellW / cellH };
}

// 3. Crisp Expressive Yuji Syuku Sumi-Brush Radical Atlas (all 194 families)
export function buildWatermarkAtlas(constellations) {
  const cols = 14;
  const rows = Math.ceil(constellations.length / cols);
  const cell = 192;
  const W = cols * cell;
  const H = rows * cell;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `400 136px ${BRUSH_FONT}`;

  const uvRects = new Float32Array(constellations.length * 4);
  for (let i = 0; i < constellations.length; i++) {
    const ch = constellations[i].fig || constellations[i].key || '';
    const cx = i % cols;
    const cy = Math.floor(i / cols);
    const px = cx * cell;
    const py = cy * cell;

    ctx.fillStyle = '#ffffff';
    ctx.fillText(ch, px + cell * 0.5, py + cell * 0.53);

    uvRects[i * 4 + 0] = px / W;
    uvRects[i * 4 + 1] = 1.0 - (py + cell) / H;
    uvRects[i * 4 + 2] = cell / W;
    uvRects[i * 4 + 3] = cell / H;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;

  return { texture, uvRects };
}

// 3B. CHIAROSCURO 1024x1024 KURO-URUSHI SUMI-E HERO RELIEF FOR ACTIVE ZONES!
//     Carved obsidian brush calligraphy catching directional moonlit bronze sidelight — ZERO WordArt outline!
export function paintZoneHeroSpirit(canvas, ch) {
  const S = 1024;
  if (canvas.width !== S) { canvas.width = S; canvas.height = S; }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `400 735px ${BRUSH_FONT}`;

  // 1. Deep subtle obsidian shadow offset (+4, +6) for real carved bas-relief depth in darkness
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.filter = 'blur(14px)';
  ctx.fillText(ch, S * 0.5 + 8, S * 0.53 + 10);
  ctx.restore();

  // 2. Sculptural chiaroscuro brush body: whisper-soft antique bronze-silver grazing light from upper-left
  //    dissolving gently into deep smoked sumi-indigo toward lower-right (museum lacquer relief!)
  const grad = ctx.createLinearGradient(140, 100, 880, 920);
  grad.addColorStop(0.00, 'rgba(176, 148, 102, 0.16)'); // subtle grazing antique Nashiji light
  grad.addColorStop(0.38, 'rgba(72, 92, 134, 0.13)');   // smoked sumi-indigo midtone
  grad.addColorStop(0.75, 'rgba(28, 38, 62, 0.11)');    // deep sumi shadow
  grad.addColorStop(1.00, 'rgba(14, 20, 34, 0.06)');    // dissolving into obsidian void
  ctx.save();
  ctx.fillStyle = grad;
  ctx.fillText(ch, S * 0.5, S * 0.53);
  ctx.restore();

  // 3. Directional top-left specular bevel catch (ONLY upper-left edge catches a whisper of gold!)
  const bevel = document.createElement('canvas');
  bevel.width = S;
  bevel.height = S;
  const bctx = bevel.getContext('2d');
  bctx.textAlign = 'center';
  bctx.textBaseline = 'middle';
  bctx.font = `400 735px ${BRUSH_FONT}`;
  bctx.fillStyle = 'rgba(220, 188, 128, 0.28)';
  bctx.fillText(ch, S * 0.5 - 2.0, S * 0.53 - 2.0);
  bctx.globalCompositeOperation = 'destination-out';
  bctx.fillStyle = '#000000';
  bctx.fillText(ch, S * 0.5 + 0.8, S * 0.53 + 0.8);
  ctx.drawImage(bevel, 0, 0);
}

// 4. The hero kanji, in one ink (158 px in a kanji's world, 78 to 92 px in a word's fork).
//    Its radical was painted red through a 24x24 KanjiVG mask. That is a different letterform from this Mincho, so the red
//    stopped half way along strokes. Until the printed ink itself is taken apart, the kanji stays whole and plain.
export function renderHeroKanjiCanvas(canvas, ch, size = 172) {
  const dpr = Math.min(window.devicePixelRatio || 2, 2);
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `500 ${Math.round(size * 0.75)}px ${MINCHO_FONT}`;
  ctx.fillStyle = '#ece6d9';
  ctx.fillText(ch, size * 0.5, size * 0.53);
}
