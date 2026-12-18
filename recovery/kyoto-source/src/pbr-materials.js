import * as THREE from 'three';

function hash2(x, y, seed = 1) {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

// Build the small periodic grid once. A texture pixel still interpolates the same four
// double-precision samples, with exactly the same coordinate wrapping and operation order.
function noiseAxis(size, freq, scale, bias, stride) {
  const offset = new Uint32Array(size);
  const mix = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const u = i / size * scale + bias;
    const g = ((u * freq) % freq + freq) % freq;
    const cell = Math.floor(g);
    const f = g - cell;
    offset[i] = cell * stride;
    mix[i] = f * f * (3 - 2 * f);
  }
  return { offset, mix };
}

function makeNoise(size, fx, fy, seed, { uScale = 1, vScale = 1, uBias = 0, vBias = 0 } = {}) {
  const stride = fx + 1;
  const grid = new Float64Array(stride * (fy + 1));
  for (let y = 0; y < fy; y++) {
    const row = y * stride;
    for (let x = 0; x < fx; x++) grid[row + x] = hash2(x, y, seed);
    grid[row + fx] = grid[row];
  }
  grid.copyWithin(fy * stride, 0, stride);
  const xs = noiseAxis(size, fx, uScale, uBias, 1);
  const ys = noiseAxis(size, fy, vScale, vBias, stride);
  return (x, y) => {
    const i = xs.offset[x] + ys.offset[y];
    const sx = xs.mix[x], sy = ys.mix[y];
    const a = grid[i], b = grid[i + 1], c = grid[i + stride], d = grid[i + stride + 1];
    return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
  };
}

function makeFbm(size, fx, fy, seed, octaves, transform) {
  const levels = [];
  for (let o = 0; o < octaves; o++) {
    levels.push(makeNoise(size, fx, fy, seed + o * 19, transform));
    fx *= 2;
    fy *= 2;
  }
  return (x, y) => {
    let val = 0, amp = 0.5;
    for (let o = 0; o < levels.length; o++) {
      val += amp * levels[o](x, y);
      amp *= 0.5;
    }
    return val;
  };
}

function tileColors(cols, rows, seed) {
  return Float64Array.from({ length: cols * rows }, (_, i) => hash2(i % cols, Math.floor(i / cols), seed));
}

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function hexToRgb(hex) {
  const c = new THREE.Color(hex);
  return [c.r * 255, c.g * 255, c.b * 255];
}

// Convert a seamless float heightfield [0..1] into a crisp OpenGL tangent-space Normal Map via 3x3 Sobel!
function heightToNormalDataTex(height, W, H, strength = 2.6) {
  const data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    const row = y * W;
    const top = y === 0 ? (H - 1) * W : row - W;
    const bottom = y + 1 === H ? 0 : row + W;
    for (let x = 0; x < W; x++) {
      const left = x === 0 ? W - 1 : x - 1;
      const right = x + 1 === W ? 0 : x + 1;
      const tl = height[top + left], t = height[top + x], tr = height[top + right];
      const l = height[row + left], r = height[row + right];
      const bl = height[bottom + left], b = height[bottom + x], br = height[bottom + right];
      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny =  dy * strength;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen; ny *= invLen; nz *= invLen;
      const idx = (y * W + x) * 4;
      data[idx + 0] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function scalarToDataTex(arr, W, H) {
  const data = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const v = Math.round(clamp01(arr[i]) * 255);
    const idx = i * 4;
    data[idx + 0] = v;
    data[idx + 1] = v;
    data[idx + 2] = v;
    data[idx + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function rgbToSrgbTex(rgb, W, H) {
  const data = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    data[i * 4 + 0] = Math.round(clamp01(rgb[i * 3 + 0] / 255) * 255);
    data[i * 4 + 1] = Math.round(clamp01(rgb[i * 3 + 1] / 255) * 255);
    data[i * 4 + 2] = Math.round(clamp01(rgb[i * 3 + 2] / 255) * 255);
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Deterministic multi-channel PBR Texture Set generator (Albedo sRGB + Sobel Normal + Roughness + AO).
 * Zero baked directional lighting in albedo; realistic physical scale and rain weathering.
 */
export function createPBRTextureSet(kind, size = 512, seed = 1) {
  const W = size, H = size;
  const rgb = new Float32Array(W * H * 3);
  const height = new Float32Array(W * H);
  const rough = new Float32Array(W * H);
  const ao = new Float32Array(W * H);

  let normalStrength = 2.8;

  if (kind === 'yakisugiCedar' || kind === 'naturalCedar') {
    const isCharred = kind === 'yakisugiCedar';
    const planks = 8;
    const baseRgb = isCharred ? [52, 43, 39] : [118, 86, 58];
    const hiRgb   = isCharred ? [78, 63, 55] : [152, 114, 78];
    normalStrength = isCharred ? 3.2 : 2.4;
    const plankNoise = Array.from({ length: planks }, (_, pIdx) => {
      const pVar = hash2(pIdx, 3, seed);
      const sample = makeFbm(W, 16, 4, seed + pIdx * 5, 4,
        { uScale: 2, vScale: 0.35, uBias: pVar * 0.7, vBias: pVar * 3.1 });
      return { pVar, sample };
    });
    const fineAt = makeNoise(W, 64, 16, seed + 41);
    const crackleAt = isCharred ? makeNoise(W, 32, 64, seed + 77) : null;
    const rainAt = makeNoise(W, 8, 4, seed + 99);
    const streakAt = makeNoise(W, 24, 4, seed + 13, { vScale: 0.25 });

    for (let y = 0; y < H; y++) {
      const v = y / H;
      for (let x = 0; x < W; x++) {
        const u = x / W;
        const pIdx = Math.floor(u * planks);
        const pu = (u * planks) - pIdx;
        const { pVar, sample } = plankNoise[pIdx];
        const groove = (pu < 0.045 || pu > 0.955) ? 0.0 : 1.0;
        const bevel = Math.min(1, Math.min(pu, 1 - pu) / 0.09);

        // Elongated vertical cedar grain + subtle charred alligator crackle for yakisugi
        const grain = sample(x, y);
        const fine = fineAt(x, y);
        const charCrackle = isCharred ? crackleAt(x, y) * 0.25 : 0;

        // Rain damp darkening & glossy sheen near lower capillary zone (v > 0.72)
        const wetBand = clamp01((v - 0.66) / 0.34) * (0.65 + 0.35 * rainAt(x, y));
        const streak = streakAt(x, y) * 0.14;

        const hVal = groove * (0.28 + 0.42 * bevel + 0.22 * grain + 0.08 * fine - charCrackle * 0.35);
        const shade = (0.76 + 0.24 * pVar) * (0.78 + 0.34 * grain) * (0.35 + 0.65 * bevel) * (1 - wetBand * 0.28 - streak);
        const t = clamp01(grain * 0.8 + pVar * 0.2);

        const idx = y * W + x;
        rgb[idx * 3 + 0] = (baseRgb[0] * (1 - t) + hiRgb[0] * t) * shade;
        rgb[idx * 3 + 1] = (baseRgb[1] * (1 - t) + hiRgb[1] * t) * shade;
        rgb[idx * 3 + 2] = (baseRgb[2] * (1 - t) + hiRgb[2] * t) * shade;
        height[idx] = hVal;
        rough[idx] = clamp01((isCharred ? 0.74 : 0.70) - grain * 0.12 - wetBand * 0.24 + (1 - bevel) * 0.15);
        ao[idx] = clamp01(0.32 + 0.68 * bevel * (0.85 + 0.15 * grain));
      }
    }
  } else if (kind === 'shikkuiPlaster') {
    const baseRgb = [132, 128, 120];
    normalStrength = 1.9;
    const trowelAt = makeFbm(W, 6, 6, seed, 4);
    const gritAt = makeNoise(W, 48, 48, seed + 23);
    const stainAt = makeFbm(W, 12, 4, seed + 55, 3, { vScale: 0.3 });
    const crackAt = makeFbm(W, 8, 8, seed + 89, 3, { uScale: 1.4, vScale: 1.4 });
    for (let y = 0; y < H; y++) {
      const v = y / H;
      for (let x = 0; x < W; x++) {
        const trowel = trowelAt(x, y);
        const grit = gritAt(x, y);
        const stain = stainAt(x, y);
        const topEaveDamp = clamp01(1 - v * 4.5) * 0.18;
        const crackWave = Math.abs(crackAt(x, y) - 0.5);
        const crack = crackWave < 0.012 ? (1 - crackWave / 0.012) * 0.35 : 0;

        const idx = y * W + x;
        const shade = (0.82 + 0.22 * trowel - stain * 0.16 - topEaveDamp - crack * 0.45);
        rgb[idx * 3 + 0] = baseRgb[0] * shade * (0.98 + 0.04 * grit);
        rgb[idx * 3 + 1] = baseRgb[1] * shade * (0.98 + 0.04 * grit);
        rgb[idx * 3 + 2] = (baseRgb[2] + 6 * stain) * shade;
        height[idx] = clamp01(0.5 + (trowel - 0.5) * 0.45 + (grit - 0.5) * 0.16 - crack);
        rough[idx]  = clamp01(0.84 + (grit - 0.5) * 0.10 - stain * 0.06);
        ao[idx]     = clamp01(0.88 - crack * 0.55 - topEaveDamp * 0.65);
      }
    }
  } else if (kind === 'darkCeramicTile' || kind === 'pharmacyTile') {
    const isPharm = kind === 'pharmacyTile';
    const cols = isPharm ? 12 : 10;
    const rows = isPharm ? 16 : 16;
    const baseRgb = isPharm ? [136, 146, 144] : [36, 68, 58]; // Showa bottle-green glaze vs clean pharmacy tile
    const groutRgb = isPharm ? [64, 70, 70] : [20, 26, 26];
    normalStrength = 3.0;
    const colors = tileColors(cols, rows, seed);
    const glazeAt = makeFbm(W, 8, 8, seed + 17, 3);
    for (let y = 0; y < H; y++) {
      const v = y / H;
      const rIdx = Math.floor(v * rows);
      const rv = (v * rows) - rIdx;
      for (let x = 0; x < W; x++) {
        const u = x / W;
        const offU = (u * cols + (rIdx % 2) * 0.5) % cols;
        const cIdx = Math.floor(offU);
        const cu = offU - cIdx;
        const grout = (cu < 0.06 || cu > 0.94 || rv < 0.08 || rv > 0.92);
        const edge = Math.min(1, Math.min(Math.min(cu, 1 - cu) / 0.12, Math.min(rv, 1 - rv) / 0.15));
        const tileVar = colors[rIdx * cols + cIdx];
        const glaze = glazeAt(x, y);
        const idx = y * W + x;
        if (grout) {
          rgb[idx * 3 + 0] = groutRgb[0];
          rgb[idx * 3 + 1] = groutRgb[1];
          rgb[idx * 3 + 2] = groutRgb[2];
          height[idx] = 0.12;
          rough[idx] = 0.92;
          ao[idx] = 0.42;
        } else {
          const s = (0.86 + 0.22 * tileVar) * (0.90 + 0.12 * glaze);
          rgb[idx * 3 + 0] = baseRgb[0] * s;
          rgb[idx * 3 + 1] = baseRgb[1] * s;
          rgb[idx * 3 + 2] = baseRgb[2] * s;
          height[idx] = 0.45 + 0.48 * edge + (glaze - 0.5) * 0.08;
          rough[idx] = clamp01((isPharm ? 0.34 : 0.28) + (1 - edge) * 0.18 + tileVar * 0.10);
          ao[idx] = clamp01(0.68 + 0.32 * edge);
        }
      }
    }
  } else if (kind === 'kawaraTile') {
    // Authentic ibushi-gin silver-charcoal wavy overlapping Kyoto clay roof tiles!
    const cols = 10, rows = 8;
    normalStrength = 4.2;
    const colors = tileColors(cols, rows, seed);
    const sheenAt = makeFbm(W, 10, 10, seed + 31, 3);
    for (let y = 0; y < H; y++) {
      const v = y / H;
      const rIdx = Math.floor(v * rows);
      const rv = (v * rows) - rIdx;
      for (let x = 0; x < W; x++) {
        const u = x / W;
        const cIdx = Math.floor(u * cols);
        const cu = (u * cols) - cIdx;
        const wave = 0.5 + 0.5 * Math.cos(cu * Math.PI * 2.0); // Raised cylindrical rib + concave trough
        const lap = rv < 0.14 ? rv / 0.14 : 1.0;
        const tileVar = colors[rIdx * cols + cIdx];
        const sheen = sheenAt(x, y);
        const idx = y * W + x;
        const base = 66 + tileVar * 22 + wave * 18 + sheen * 10;
        const shadowLap = 0.45 + 0.55 * lap;
        rgb[idx * 3 + 0] = base * 0.94 * shadowLap;
        rgb[idx * 3 + 1] = base * 0.98 * shadowLap;
        rgb[idx * 3 + 2] = base * 1.12 * shadowLap; // Smoked ibushi silver-indigo tint
        height[idx] = clamp01(0.18 + wave * 0.52 + rv * 0.24) * (0.4 + 0.6 * lap);
        rough[idx] = clamp01(0.46 + (1 - wave) * 0.18 + (1 - sheen) * 0.10);
        ao[idx] = clamp01(0.38 + 0.62 * lap * (0.72 + 0.28 * wave));
      }
    }
  } else if (kind === 'wetGranite' || kind === 'weatheredConcrete') {
    const isConc = kind === 'weatheredConcrete';
    const baseRgb = isConc ? [88, 94, 104] : [80, 86, 94];
    normalStrength = isConc ? 2.4 : 3.2;
    const macroAt = makeFbm(W, 6, 6, seed, 4);
    const grainAt = makeNoise(W, 48, 48, seed + 19);
    const streakAt = isConc ? makeNoise(W, 20, 4, seed + 61, { vScale: 0.2 }) : null;
    for (let y = 0; y < H; y++) {
      const v = y / H;
      for (let x = 0; x < W; x++) {
        const macro = macroAt(x, y);
        const grain = grainAt(x, y);
        const seamY = isConc && (Math.abs((v * 4) % 1) < 0.025) ? 0.55 : 1.0;
        const streak = isConc ? streakAt(x, y) * 0.22 : 0;
        const wet = isConc ? clamp01((v - 0.6) * 1.4) * 0.25 : 0.45 * macro;
        const idx = y * W + x;
        const s = (0.74 + 0.34 * macro + (grain - 0.5) * 0.16 - streak) * seamY * (1 - wet * 0.25);
        rgb[idx * 3 + 0] = baseRgb[0] * s;
        rgb[idx * 3 + 1] = baseRgb[1] * s;
        rgb[idx * 3 + 2] = (baseRgb[2] + 6) * s;
        height[idx] = clamp01((0.45 + 0.35 * macro + 0.20 * grain) * seamY);
        rough[idx] = clamp01((isConc ? 0.84 : 0.56) - wet * 0.26 + (grain - 0.5) * 0.14);
        ao[idx] = clamp01((0.72 + 0.28 * macro) * seamY);
      }
    }
  } else if (kind === 'shutterSteel') {
    // Corrugated dark Showa shop shutter
    const slats = 28;
    normalStrength = 3.8;
    const grimeAt = makeFbm(W, 8, 8, seed + 41, 3);
    for (let y = 0; y < H; y++) {
      const v = y / H;
      const sIdx = Math.floor(v * slats);
      const sv = (v * slats) - sIdx;
      const rib = Math.sin(sv * Math.PI);
      for (let x = 0; x < W; x++) {
        const grime = grimeAt(x, y);
        const wear  = clamp01((v - 0.55) * 1.6) * 0.22;
        const idx = y * W + x;
        const base = (58 + rib * 24) * (0.84 + 0.22 * grime - wear);
        rgb[idx * 3 + 0] = base * 0.94;
        rgb[idx * 3 + 1] = base * 1.00;
        rgb[idx * 3 + 2] = base * 1.10;
        height[idx] = 0.22 + 0.72 * rib;
        rough[idx] = clamp01(0.48 + grime * 0.24 + wear * 0.18);
        ao[idx] = clamp01(0.45 + 0.55 * rib);
      }
    }
  } else {
    // Painted iron / aged brass / rain-streaked glass fallback
    const isBrass = kind === 'agedBrass';
    const baseRgb = isBrass ? [168, 134, 74] : [58, 66, 78];
    normalStrength = 1.6;
    const baseAt = makeFbm(W, 8, 8, seed + 7, 3);
    const streakAt = makeNoise(W, 32, 6, seed + 29, { vScale: 0.25 });
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const m = baseAt(x, y);
        const streak = streakAt(x, y);
        const idx = y * W + x;
        const s = 0.80 + 0.24 * m + (streak - 0.5) * 0.10;
        rgb[idx * 3 + 0] = baseRgb[0] * s;
        rgb[idx * 3 + 1] = baseRgb[1] * s;
        rgb[idx * 3 + 2] = baseRgb[2] * s;
        height[idx] = 0.4 + 0.35 * m + 0.25 * streak;
        rough[idx] = clamp01((isBrass ? 0.36 : 0.52) + (1 - m) * 0.18);
        ao[idx] = 0.84 + 0.16 * m;
      }
    }
  }

  return {
    map: rgbToSrgbTex(rgb, W, H),
    normalMap: heightToNormalDataTex(height, W, H, normalStrength),
    roughnessMap: scalarToDataTex(rough, W, H),
    aoMap: scalarToDataTex(ao, W, H),
  };
}

/**
 * Rain-streaked translucent shopfront glass normal + roughness set.
 */
export function createRainGlassMaps(size = 256) {
  const W = size, H = size;
  const height = new Float32Array(W * H);
  const rough = new Float32Array(W * H);
  const streakAt = makeNoise(W, 36, 4, 17, { vScale: 0.18 });
  const dropAt = makeNoise(W, 48, 28, 33);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const streak = streakAt(x, y);
      const drop = Math.pow(dropAt(x, y), 4.0);
      const idx = y * W + x;
      height[idx] = clamp01(0.45 + streak * 0.22 + drop * 0.33);
      rough[idx] = clamp01(0.08 + (1 - streak) * 0.16 + drop * 0.08);
    }
  }
  return {
    normalMap: heightToNormalDataTex(height, W, H, 1.5),
    roughnessMap: scalarToDataTex(rough, W, H),
  };
}

/**
 * Builds a calibrated Blue-Hour Kyoto PMREM environment texture!
 * Gives every PBR material (wet cedar, glazed tiles, brass, glass, kawara roofs, granite)
 * authentic cool Aizome moonlight from above + warm lantern amber bounce from street level!
 */
export function createKyotoNightEnvMap(renderer) {
  const W = 512, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.00, '#0a1d3a'); // zenith moonlit indigo
  g.addColorStop(0.28, '#1b3b66'); // upper blue-hour sky
  g.addColorStop(0.46, '#385d8a'); // horizon cool-mist sheen
  g.addColorStop(0.54, '#6d4726'); // warm Kyoto street-level lantern bounce!
  g.addColorStop(0.72, '#2a1d18'); // wet cobblestone bounce
  g.addColorStop(1.00, '#0a0d14'); // ground nadir
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Soft warm street lantern reflection pools along the horizon band (for realistic glass & wet sheen!)
  const orbs = [
    [0.14, 0.51, 46, 'rgba(245,176,92,0.58)'],
    [0.36, 0.50, 38, 'rgba(232,148,74,0.52)'],
    [0.62, 0.52, 44, 'rgba(244,188,108,0.55)'],
    [0.84, 0.50, 34, 'rgba(130,192,208,0.40)'],
    [0.50, 0.18, 70, 'rgba(128,168,225,0.42)'], // cool moon patch
  ];
  for (const [fx, fy, rad, col] of orbs) {
    const rg = ctx.createRadialGradient(fx * W, fy * H, 2, fx * W, fy * H, rad);
    rg.addColorStop(0, col);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
  }

  const eqTex = new THREE.CanvasTexture(cv);
  eqTex.mapping = THREE.EquirectangularReflectionMapping;
  eqTex.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromEquirectangular(eqTex);
  eqTex.dispose();
  pmrem.dispose();
  return rt; // caller uses rt.texture as scene.environment and disposes rt on teardown!
}

// ============================================================================
// V11 PHOTOREALISTIC IMAGE-BACKED PBR & FACADE LOADERS
// Loads real architectural Kyoto photography and derives tangent-space Sobel
// normal maps, roughness maps, crevice AO, and warm-window emissive masks!
// ============================================================================
const _imgLoader = new THREE.TextureLoader();

// Where the street's pictures lie. The lab serves them from its own root; the app keeps them beside its bundle.
let _assetsBaseUrl = '/assets/kyoto';
export function setKyotoAssetsBase(url) {
  _assetsBaseUrl = String(url || '/assets/kyoto').replace(/\/+$/, '');
}

export function loadPhotorealTexture(url, {
  repeatX = 1,
  repeatY = 1,
  srgb = true,
  wrap = THREE.RepeatWrapping,
  trackTex = null,
  onLoad = null,
} = {}) {
  const tex = _imgLoader.load(`${_assetsBaseUrl}/${url}`, (loaded) => {
    loaded.needsUpdate = true;
    if (onLoad) onLoad(loaded);
  });
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (trackTex) trackTex(tex);
  return tex;
}

/**
 * Upgrades an existing MeshStandardMaterial asynchronously with a real
 * photorealistic Kyoto material scan + browser-derived Sobel Normal, Roughness & AO maps!
 * Procedural maps stay visible instantaneously with zero blank/black frames while decoding.
 */
export function upgradeMaterialWithPhotorealPBR(mat, url, {
  repeatX = 1,
  repeatY = 1,
  normStrength = 2.6,
  roughBase = 0.72,
  roughRange = 0.24,
  invertHeight = false,
  trackTex = null,
} = {}) {
  const colorTex = loadPhotorealTexture(url, {
    repeatX,
    repeatY,
    srgb: true,
    trackTex,
    onLoad(loaded) {
      const img = loaded.image;
      if (!img || !img.width || !img.height) return;
      const S = 512;
      const cv = document.createElement('canvas');
      cv.width = S;
      cv.height = S;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, S, S);
      const px = ctx.getImageData(0, 0, S, S).data;

      const height = new Float32Array(S * S);
      const rough = new Float32Array(S * S);
      const ao = new Float32Array(S * S);

      for (let i = 0; i < S * S; i++) {
        const r = px[i * 4 + 0] / 255;
        const g = px[i * 4 + 1] / 255;
        const b = px[i * 4 + 2] / 255;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const h = invertHeight ? (1.0 - lum) : lum;
        height[i] = h;
        // Darker crevices = higher roughness + deeper AO; raised ridges catch damp Kyoto moonlight
        rough[i] = clamp01(roughBase + (0.5 - h) * roughRange);
        ao[i] = clamp01(0.45 + h * 0.55);
      }

      const normTex = heightToNormalDataTex(height, S, S, normStrength);
      const roughTex = scalarToDataTex(rough, S, S);
      const aoTex = scalarToDataTex(ao, S, S);
      for (const t of [normTex, roughTex, aoTex]) {
        t.repeat.set(repeatX, repeatY);
        t.anisotropy = 8;
        if (trackTex) trackTex(t);
      }

      mat.map = loaded;
      mat.normalMap = normTex;
      mat.roughnessMap = roughTex;
      mat.aoMap = aoTex;
      mat.needsUpdate = true;
    },
  });
  return colorTex;
}

/**
 * Upgrades a Kyoto secondary-building material with a real photographed 3-story
 * Showa machiya elevation + automatically extracted 2600K shoji-window emissive mask
 * + Sobel architectural normal relief!
 */
export function upgradeBuildingFacadePhotoreal(mat, url, {
  repeatX = 1,
  repeatY = 1,
  offsetX = 0,
  offsetY = 0,
  emissiveBoost = 1.0,
  trackTex = null,
} = {}) {
  loadPhotorealTexture(url, {
    repeatX,
    repeatY,
    srgb: true,
    trackTex,
    onLoad(loaded) {
      const img = loaded.image;
      if (!img || !img.width || !img.height) return;
      const S = 512;
      const cv = document.createElement('canvas');
      cv.width = S;
      cv.height = S;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, S, S);
      const px = ctx.getImageData(0, 0, S, S).data;

      const emData = new Uint8Array(S * S * 4);
      const height = new Float32Array(S * S);
      const rough = new Float32Array(S * S);

      for (let i = 0; i < S * S; i++) {
        const r = px[i * 4 + 0] / 255;
        const g = px[i * 4 + 1] / 255;
        const b = px[i * 4 + 2] / 255;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        height[i] = lum;

        // Extract ONLY authentic warm shoji interior windows (high R, warm R-B delta) -> ZERO glowing concrete!
        const warmth = Math.max(0, (r - b * 1.12));
        const winMask = clamp01((r - 0.30) * 2.6) * clamp01(warmth * 3.8);
        const eScale = winMask * emissiveBoost;
        emData[i * 4 + 0] = Math.round(clamp01(r * eScale) * 255);
        emData[i * 4 + 1] = Math.round(clamp01(g * eScale * 0.92) * 255);
        emData[i * 4 + 2] = Math.round(clamp01(b * eScale * 0.78) * 255);
        emData[i * 4 + 3] = 255;

        // Windows glossy (0.28), weathered slate/plaster matte (0.82)
        rough[i] = clamp01(0.84 - winMask * 0.54 - (lum * 0.12));
      }

      const emTex = new THREE.DataTexture(emData, S, S, THREE.RGBAFormat);
      emTex.colorSpace = THREE.SRGBColorSpace;
      emTex.wrapS = emTex.wrapT = THREE.RepeatWrapping;
      emTex.generateMipmaps = true;
      emTex.minFilter = THREE.LinearMipmapLinearFilter;
      emTex.magFilter = THREE.LinearFilter;
      emTex.anisotropy = 8;
      emTex.needsUpdate = true;

      const normTex = heightToNormalDataTex(height, S, S, 2.4);
      const roughTex = scalarToDataTex(rough, S, S);

      for (const t of [loaded, emTex, normTex, roughTex]) {
        t.repeat.set(repeatX, repeatY);
        t.offset.set(offsetX, offsetY);
        if (t !== loaded && trackTex) trackTex(t);
      }

      mat.map = loaded;
      mat.emissiveMap = emTex;
      mat.normalMap = normTex;
      mat.normalScale = new THREE.Vector2(0.95, 0.95);
      mat.roughnessMap = roughTex;
      mat.needsUpdate = true;
    },
  });
}
