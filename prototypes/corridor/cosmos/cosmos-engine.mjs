// BUNKI Cosmos (ベロ藍の宇宙) — Blended 2026 Three.js Ukiyo-e Sky & 3D Kanji Engine
// Unites Bunki main's Hokusai Prussian-blue night sky, Full Moon, River of Heaven,
// seamless Washi cloud sea horizon, and foreground living Japanese words with:
//   - Three.js WebGL2 + ACESFilmicToneMapping + Selective HDR UnrealBloomPass
//   - 4096x4096 Retina Kanji Atlas + 2048x2048 Living Word Atlas
//   - 4 Live GPU-Morphing 3D Spaces: 宙 Sky | 渦 Galaxy | 塔 Kyoto Tower | 星 My Sky
//   - Volumetric Curved 3D Glowing Silk Constellation Ribbons (TubeGeometry) + Fireflies
//   - Live Reactivity to Bunki's Native Theme Seal (藍 / 墨 / 朱 / 赤富士 / 夜 / 浪 / 緑青)

import * as THREE from './vendor/three-bundle.mjs';
import { EffectComposer, RenderPass, UnrealBloomPass, OutputPass } from './vendor/three-bundle.mjs';

const ATLAS_GRID = 48; // 48x48 = 2,304 crisp high-DPI kanji cells
const ATLAS_SIZE = 4096;
const CELL_PX = ATLAS_SIZE / ATLAS_GRID;

// Official Bunki Ukiyo-e Night Sky Palettes (from Bunki main's sky.js LOOKS)
export const BUNKI_LOOKS = {
  hokusai:  { c: ['#040a1b', '#081737', '#0e2c5c', '#2560a1'], mistA: '#7fb2e0', mistM: '#d3e3ee', paper: '#f1e9d3', moon: '#fbf3df', band: '#2560a1', darkPaper: false },
  sumi:     { c: ['#050506', '#101113', '#22252a', '#5a5f68'], mistA: '#9a9ea6', mistM: '#cfd0d2', paper: '#f4efe2', moon: '#faf6ea', band: '#4a4f58', darkPaper: false },
  shu:      { c: ['#1c0503', '#3d0906', '#74110b', '#c24a30'], mistA: '#e09a78', mistM: '#f6c9a8', paper: '#faf6ec', moon: '#fff3dc', band: '#8e281a', darkPaper: false },
  akafuji:  { c: ['#06101f', '#0e2340', '#1c3d6b', '#5a86ae'], mistA: '#d99b7c', mistM: '#f0c6a6', paper: '#f6e8d4', moon: '#ffe9cf', band: '#3a5d8a', darkPaper: false },
  iwa:      { c: ['#120903', '#27150a', '#3f2412', '#8b5a2e'], mistA: '#c99561', mistM: '#dcae80', paper: '#e6bd92', moon: '#f3d6ae', band: '#6c4220', darkPaper: false },
  keyblock: { c: ['#050505', '#0b0b0b', '#151413', '#2c2a27'], mistA: '#8d8a84', mistM: '#cfcabd', paper: '#f4efe2', moon: '#faf6ea', band: '#2c2a27', darkPaper: false },
  rokusho:  { c: ['#070504', '#120e0a', '#251e16', '#3f5247'], mistA: '#6f8f7c', mistM: '#a9b8a0', paper: '#161b18', moon: '#efe8d8', band: '#344c40', darkPaper: true },
  yoru:     { c: ['#04060f', '#0a1024', '#141d3f', '#2a3a6e'], mistA: '#4e5880', mistM: '#2d3a64', paper: '#0c1224', moon: '#e8d8b0', band: '#243462', darkPaper: true },
  nami:     { c: ['#030b14', '#0a1c2e', '#1a3450', '#3f7098'], mistA: '#5f8aad', mistM: '#2e4e6e', paper: '#0b1826', moon: '#f4f1e6', band: '#2c5478', darkPaper: true },
  hakuu:    { c: ['#090705', '#17120c', '#30271b', '#5c4a30'], mistA: '#7a684e', mistM: '#463928', paper: '#18120c', moon: '#f0e2c2', band: '#4a3a24', darkPaper: true },
  kaku:     { c: ['#02070a', '#061016', '#0d1921', '#17443f'], mistA: '#2f7d70', mistM: '#17443f', paper: '#0d1921', moon: '#cfe9e2', band: '#17443f', darkPaper: true },
};

function buildGlyphAtlas(stars) {
  const cv = document.createElement('canvas');
  cv.width = ATLAS_SIZE;
  cv.height = ATLAS_SIZE;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  const fontSize = Math.floor(CELL_PX * 0.72);
  ctx.font = `600 ${fontSize}px "Shippori Mincho B1", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif`;

  const uvRects = new Float32Array(stars.length * 4);
  const inv = 1 / ATLAS_GRID;
  const pad = inv * 0.04;

  for (let i = 0; i < stars.length; i++) {
    const col = i % ATLAS_GRID;
    const row = Math.floor(i / ATLAS_GRID);
    const cx = (col + 0.5) * CELL_PX;
    const cy = (row + 0.52) * CELL_PX;
    ctx.fillText(stars[i].char, cx, cy);

    uvRects[i * 4 + 0] = col * inv + pad;
    uvRects[i * 4 + 1] = 1.0 - (row + 1) * inv + pad;
    uvRects[i * 4 + 2] = inv - pad * 2;
    uvRects[i * 4 + 3] = inv - pad * 2;
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return { tex, uvRects };
}

function buildWordAtlas(words) {
  const cols = 6;
  const rows = 8;
  const W = 2048;
  const H = 2048;
  const cellW = W / cols;
  const cellH = H / rows;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const uvRects = new Float32Array(words.length * 4);
  const invX = 1 / cols;
  const invY = 1 / rows;
  const padX = invX * 0.03;
  const padY = invY * 0.04;

  for (let i = 0; i < Math.min(words.length, cols * rows); i++) {
    const w = words[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = (col + 0.5) * cellW;
    const cy = (row + 0.50) * cellH;
    const len = [...w.word].length;
    const fontSize = len <= 2 ? 98 : len === 3 ? 82 : 68;
    ctx.font = `600 ${fontSize}px "Shippori Mincho B1", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif`;

    // Soft Prussian-ink woodblock backing shadow (dark RGB preserved in WORD_FS for print-shop crispness!)
    ctx.save();
    ctx.shadowColor = 'rgba(5, 14, 32, 0.88)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#061024';
    ctx.fillText(w.word, cx, cy + 2);
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.fillText(w.word, cx, cy);

    uvRects[i * 4 + 0] = col * invX + padX;
    uvRects[i * 4 + 1] = 1.0 - (row + 1) * invY + padY;
    uvRects[i * 4 + 2] = invX - padX * 2;
    uvRects[i * 4 + 3] = invY - padY * 2;
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return { tex, uvRects };
}

function makeNebulaTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const rad = g.createRadialGradient(128, 128, 4, 128, 128, 128);
  rad.addColorStop(0.0, 'rgba(255,255,255,0.45)');
  rad.addColorStop(0.32, 'rgba(255,255,255,0.16)');
  rad.addColorStop(0.68, 'rgba(255,255,255,0.04)');
  rad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  g.fillStyle = rad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// === UKIYO-E HOKUSAI NIGHT SKY DOME + FULL MOON + SEAMLESS WASHI CLOUD HORIZON ===
const SKY_DOME_VS = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_DOME_FS = /* glsl */ `
  uniform float uTime;
  uniform vec2 uRes;
  uniform vec3 uC0;
  uniform vec3 uC1;
  uniform vec3 uC2;
  uniform vec3 uC3;
  uniform vec3 uMistA;
  uniform vec3 uMistM;
  uniform vec3 uPaper;
  uniform vec3 uMoonCol;
  uniform vec3 uBandCol;
  uniform float uMoonAlpha;
  uniform float uMistHeight;
  uniform float uFocusDim;

  varying vec3 vDir;

  float h12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float vn(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(h12(i), h12(i + vec2(1.0, 0.0)), f.x),
      mix(h12(i + vec2(0.0, 1.0)), h12(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  float fbm(vec2 p) {
    float a = 0.5, s = 0.0;
    for (int i = 0; i < 4; i++) {
      s += a * vn(p);
      p = p * 2.04 + vec2(17.1, 9.2);
      a *= 0.5;
    }
    return s;
  }

  void main() {
    vec3 d = normalize(vDir);
    vec2 suv = gl_FragCoord.xy / max(uRes, vec2(1.0));
    float e = d.y;

    // Seamless continuous 3D sky projection coordinates (ZERO atan branch-cut seam anywhere on the 360 sphere!)
    vec2 dirPlane = d.xz * 2.15;

    // 1) Hokusai Prussian-blue bokashi sky bands (deep zenith -> rich indigo -> warm horizon blue)
    float s = e + 0.020 * (vn(dirPlane * 1.4 + vec2(e * 3.8, 3.1)) - 0.5);
    vec3 c = mix(uC1, uC0, smoothstep(0.14, 0.48, s));
    c = mix(uC2, c, smoothstep(-0.08, 0.18, s));
    c = mix(uC3, c, smoothstep(-0.34, -0.04, s));

    // 2) Subtle pigment clouds & River of Heaven (天の川) arcing seamlessly across the 360 dome
    vec2 q = dirPlane * 0.95 + vec2(uTime * 0.004, e * 2.6);
    float w = fbm(q * 1.15 + vec2(0.0, uTime * 0.008));
    float cl = fbm(q * 1.85 + vec2(w * 1.4, -w * 1.1));
    float riverWave = 0.16 + 0.085 * (d.x * d.z * 2.0 + 0.35 * d.x);
    float river = exp(-pow((e - riverWave) / 0.115, 2.0));
    float upFade = smoothstep(-0.22, 0.06, e);
    c += uC3 * (0.42 * smoothstep(0.36, 0.84, cl) * river + 0.14 * smoothstep(0.50, 0.90, cl)) * upFade;
    c += uMistA * 0.055 * river * smoothstep(0.32, 0.82, w) * upFade;

    // 3) Woodblock Full Moon (月) in upper-right sky with crater seas & two drifting mist strips!
    vec3 moonDir = normalize(vec3(0.42, 0.25, -0.87));
    float moonR = 0.082;
    float md = length(d - moonDir);
    float mo = max(md - moonR, 0.0) / moonR;
    float halo = (0.24 * exp(-pow(mo / 0.9, 1.25)) + 0.14 * exp(-pow(mo / 3.2, 1.15))) * uMoonAlpha;
    c += mix(uMoonCol, uC3 * 1.35, 0.45) * halo;

    float disc = (1.0 - smoothstep(moonR - 0.003, moonR + 0.003, md)) * uMoonAlpha;
    if (disc > 0.001) {
      vec3 mr = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir));
      vec3 mu = cross(moonDir, mr);
      vec2 ml = vec2(dot(d, mr), dot(d, mu)) / moonR;
      vec3 mc = uMoonCol * (0.91 + 0.09 * smoothstep(0.28, 0.72, fbm(ml * 1.8 + 4.3)));
      mc *= 1.0 - 0.08 * smoothstep(0.45, 1.05, length(ml - vec2(-0.28, 0.24)));
      float wob = 0.045 * sin(ml.x * 3.1 + uTime * 0.12) + 0.09 * (vn(vec2(ml.x * 2.2 + uTime * 0.025, 3.7)) - 0.5);
      float b1 = (1.0 - smoothstep(0.055, 0.135, abs(ml.y + 0.18 - wob)))
        * smoothstep(-1.12, -0.50, ml.x) * (1.0 - smoothstep(0.28, 0.94, ml.x));
      float b2 = (1.0 - smoothstep(0.038, 0.108, abs(ml.y + 0.44 + wob * 0.7)))
        * smoothstep(-0.42, 0.12, ml.x) * (1.0 - smoothstep(0.72, 1.18, ml.x));
      float strip = max(b1, b2);
      c = mix(c, mix(mc, uBandCol, 0.76 * strip), disc);
    }

    // Gently dim deep sky when inspecting a focused star so silk ribbons pop
    c *= (1.0 - 0.34 * uFocusDim);

    // 4) Seamless Rolling Washi Cloud Sea Horizon (continuous screen + continuous 3D parallax, ZERO vertical seam!)
    float h = uMistHeight;
    float cloudX = suv.x * 4.8 + d.x * 1.35 + d.z * 0.65 + uTime * 0.018;
    float cloud1 = fbm(vec2(cloudX, suv.y * 8.2 + 1.4));
    float cloud2 = fbm(vec2(cloudX * 1.65 - uTime * 0.022, suv.y * 12.5 + 6.2));
    float mistTop = h + (cloud1 - 0.45) * 0.095;
    float mistBand = 1.0 - smoothstep(0.03, mistTop, suv.y);

    float paperBlend = 1.0 - smoothstep(0.0, h * 0.46, suv.y);
    vec3 cloudCol = mix(uMistA, uMistM, smoothstep(0.28, 0.78, cloud1 * 0.65 + cloud2 * 0.35));
    cloudCol = mix(cloudCol, uPaper, smoothstep(0.12, 0.88, paperBlend + (cloud2 - 0.5) * 0.25));
    c = mix(c, cloudCol, clamp(mistBand * 0.96, 0.0, 1.0));
    float seam = 1.0 - smoothstep(0.0, 0.042, suv.y);
    c = mix(c, uPaper, seam);

    gl_FragColor = vec4(c, 1.0);
  }
`;

const KANJI_VS = /* glsl */ `
  attribute vec4 aUvRect;
  attribute vec3 aPosA;
  attribute vec3 aPosB;
  attribute vec3 aNormA;
  attribute vec3 aNormB;
  attribute vec3 aColor;
  attribute vec3 aGradeColor;
  attribute float aScaleA;
  attribute float aScaleB;
  attribute float aGradeScale;
  attribute vec4 aState; // x=mastery, y=filterAlpha, z=phase, w=towerHNorm
  attribute float aIdx;

  uniform float uTime;
  uniform float uMorph;
  uniform float uTowerMix;
  uniform float uSkyMix;     // 1 in 宙 Sky (calm atmospheric stars behind living words), 0 in Galaxy/Tower/MySky
  uniform float uWave;
  uniform float uHoverIdx;
  uniform float uFocusIdx;

  varying vec2 vUv;
  varying vec2 vLocal;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vGlow;
  varying float vIsHot;
  varying float vTowerMode;

  float easeInOut(float t) {
    return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5;
  }

  void main() {
    float m = easeInOut(clamp(uMorph, 0.0, 1.0));
    vec3 center = mix(aPosA, aPosB, m);

    // Graceful luminous firefly swirl arc mid-transition!
    float arc = sin(m * 3.14159265);
    float ang = arc * 0.52 * (aState.z - 0.5) * 2.0;
    float cs = cos(ang), sn = sin(ang);
    center.xz = mat2(cs, -sn, sn, cs) * center.xz;
    center.y += arc * 4.2 * sin(aState.z * 6.2831);

    // Gentle living cosmic breath when floating in space (locks architectural-crisp on Tower!)
    float floatAmt = (1.0 - uTowerMix) * 0.22;
    center.y += sin(uTime * 0.80 + aState.z * 6.2831) * floatAmt;
    center.x += cos(uTime * 0.58 + aState.z * 9.4247) * floatAmt * 0.6;

    // Sweeping vertical Kyoto Tower color + scale shockwave
    float wavePass = smoothstep(aState.w - 0.07, aState.w + 0.03, uWave) * uTowerMix;
    float waveRim = exp(-abs(uWave - aState.w) * 26.0) * step(0.005, uWave) * step(uWave, 1.24) * uTowerMix;

    bool isHover = abs(aIdx - uHoverIdx) < 0.4;
    bool isFocus = abs(aIdx - uFocusIdx) < 0.4;

    float baseScale = mix(aScaleA, aScaleB, m);
    float colorScaleBoost = mix(1.0, aGradeScale * 0.86, wavePass);
    float hotScale = isFocus ? 1.48 : (isHover ? 1.32 : 1.0);
    float scale = baseScale * colorScaleBoost * hotScale * (1.0 + waveRim * 0.28);

    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

    vec3 faceN = normalize(mix(aNormA, aNormB, m));
    vec3 faceRight = normalize(cross(vec3(0.0, 1.0, 0.0), faceN));
    vec3 faceUp = vec3(0.0, 1.0, 0.0);

    vec3 rightV = normalize(mix(camRight, faceRight, uTowerMix));
    vec3 upV    = normalize(mix(camUp, faceUp, uTowerMix));

    vec3 pop = faceN * (uTowerMix * (0.04 + wavePass * (aGradeScale - 0.9) * 0.16 + (isHover || isFocus ? 0.45 : 0.0)));
    vec3 worldPos = center + pop + rightV * (position.x * scale) + upV * (position.y * scale);

    vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    vLocal = uv;
    vUv = aUvRect.xy + uv * aUvRect.zw;

    vec3 goldCol = vec3(1.0, 0.83, 0.44);
    vec3 dueCol  = vec3(1.0, 0.56, 0.24);
    vec3 ivory   = vec3(0.95, 0.92, 0.86);

    // Rich Japanese mineral jewel tones in Galaxy; softer serene celestial tint in 宙 Sky so foreground words lead!
    vec3 mineralCol = mix(aColor, ivory, 0.22);
    vec3 skyTint = mix(aColor, vec3(0.84, 0.92, 1.0), 0.44);
    vec3 spaceCol = mix(mineralCol, skyTint, uSkyMix) * mix(0.84, 0.78, uSkyMix);

    if (aState.x > 1.25) {
      float pulse = 0.65 + 0.35 * sin(uTime * 3.4 + aState.z * 6.2831);
      spaceCol = mix(dueCol, goldCol, pulse) * (1.16 + 0.22 * pulse);
    } else if (aState.x > 0.75) {
      spaceCol = goldCol * 1.22;
    } else if (aState.x > 0.30) {
      spaceCol = mix(aColor, goldCol, 0.68) * 1.08;
    }

    vec3 towerMono = mix(ivory * 0.80, goldCol * 1.18, step(0.4, aState.x));
    vec3 towerColor = aGradeColor * (0.94 + (aGradeScale - 1.0) * 0.18);
    vec3 towerCol = mix(towerMono, towerColor, wavePass);

    vec3 finalCol = mix(spaceCol, towerCol, uTowerMix);
    finalCol += vec3(1.0, 0.86, 0.52) * waveRim * 1.45;
    if (isFocus) finalCol = mix(finalCol, vec3(1.0, 0.94, 0.78), 0.42) * 1.16;
    else if (isHover) finalCol = mix(finalCol, vec3(1.0, 0.96, 0.86), 0.32) * 1.08;

    vColor = finalCol;
    float dist = max(1.0, -mvPos.z);
    float distFade = smoothstep(240.0, 36.0, dist);
    float skyCalm = mix(1.0, 0.68, uSkyMix * step(aState.x, 0.2));
    vAlpha = clamp(aState.y * (0.30 + 0.70 * distFade) * skyCalm, 0.04, 1.0);
    if (isFocus || isHover) vAlpha = 1.0;

    float masteryGlow = aState.x > 0.3 ? 0.42 : 0.0;
    vGlow = clamp(masteryGlow + waveRim * 0.75 + (isFocus ? 0.52 : isHover ? 0.32 : 0.0), 0.0, 1.0);
    vIsHot = (isFocus || isHover) ? 1.0 : 0.0;
    vTowerMode = uTowerMix;
  }
`;

const KANJI_FS = /* glsl */ `
  uniform sampler2D uAtlas;

  varying vec2 vUv;
  varying vec2 vLocal;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vGlow;
  varying float vIsHot;
  varying float vTowerMode;

  void main() {
    float glyphA = texture2D(uAtlas, vUv).a;
    float d = length(vLocal - 0.5) * 2.0;
    float halo = exp(-d * d * 5.2) * vGlow * (1.0 - vTowerMode * 0.76) * 0.24;
    float ring = smoothstep(0.032, 0.0, abs(d - 0.92)) * vIsHot * 0.72;

    float outA = clamp(max(glyphA, halo + ring), 0.0, 1.0) * vAlpha;
    if (outA < 0.015) discard;

    vec3 ringTint = vec3(1.0, 0.84, 0.48);
    vec3 col = vColor * (0.90 + glyphA * 0.16) + ringTint * ring * 0.55;
    gl_FragColor = vec4(col, outA);
  }
`;

// === FLOATING 3D LIVING JAPANESE WORDS (宙 Sky Foreground!) ===
const WORD_VS = /* glsl */ `
  attribute vec4 aUvRect;
  attribute vec3 aPos;
  attribute float aScale;
  attribute float aPhase;
  attribute float aTier; // 1 = flagship/user warm gold, 0 = everyday luminous ivory
  attribute float aIdx;

  uniform float uTime;
  uniform float uWordMix;
  uniform float uHoverWIdx;
  uniform float uFocusWIdx;
  uniform float uFocusDim;

  varying vec2 vUv;
  varying vec2 vLocal;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vHot;

  void main() {
    bool isHover = abs(aIdx - uHoverWIdx) < 0.4;
    bool isFocus = abs(aIdx - uFocusWIdx) < 0.4;

    vec3 center = aPos;
    center.y += sin(uTime * 0.52 + aPhase * 6.2831) * 0.42;
    center.x += cos(uTime * 0.34 + aPhase * 9.4247) * 0.30;

    float hotMul = isFocus ? 1.24 : (isHover ? 1.14 : 1.0);
    float wScale = aScale * hotMul * 5.2;
    float hScale = aScale * hotMul * 3.85;

    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 worldPos = center + camRight * (position.x * wScale) + camUp * (position.y * hScale);

    vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    vLocal = uv;
    vUv = aUvRect.xy + uv * aUvRect.zw;

    vec3 goldWord  = vec3(0.95, 0.85, 0.60);
    vec3 ivoryWord = vec3(0.88, 0.88, 0.86);
    vec3 col = mix(ivoryWord, goldWord, aTier);
    if (isFocus) col = vec3(0.98, 0.90, 0.68);
    else if (isHover) col = vec3(0.98, 0.92, 0.74);
    vColor = col;

    float dist = max(1.0, -mvPos.z);
    float distFade = smoothstep(110.0, 22.0, dist);
    float dim = (uFocusDim > 0.5 && !isFocus) ? 0.22 : 1.0;
    vAlpha = uWordMix * (0.50 + 0.50 * distFade) * dim;
    if (isFocus || isHover) vAlpha = uWordMix;
    vHot = (isFocus || isHover) ? 1.0 : 0.0;
  }
`;

const WORD_FS = /* glsl */ `
  uniform sampler2D uWordAtlas;
  varying vec2 vUv;
  varying vec2 vLocal;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vHot;

  void main() {
    if (vAlpha < 0.015) discard;
    vec4 s = texture2D(uWordAtlas, vUv);
    // Preserve dark Prussian-ink woodblock drop-shadow RGB from canvas atlas so calligraphy stays razor-sharp!
    float lineY = smoothstep(0.018, 0.0, abs(vLocal.y - 0.16));
    float lineX = smoothstep(0.22, 0.30, vLocal.x) * (1.0 - smoothstep(0.70, 0.78, vLocal.x));
    float ul = lineY * lineX * vHot * 0.82;

    float outA = clamp(max(s.a, ul), 0.0, 1.0) * vAlpha;
    if (outA < 0.015) discard;

    vec3 glyphCol = s.rgb * vColor;
    vec3 col = mix(glyphCol, vec3(0.96, 0.82, 0.48), ul * (1.0 - s.a));
    gl_FragColor = vec4(col, outA);
  }
`;

const ARC_VS = /* glsl */ `
  attribute vec3 aCol;
  varying vec2 vUv;
  varying vec3 vCol;
  void main() {
    vUv = uv;
    vCol = aCol;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ARC_FS = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vCol;
  void main() {
    float t = vUv.x;
    float ends = smoothstep(0.0, 0.10, t) * smoothstep(1.0, 0.90, t);
    float pulse1 = exp(-pow(fract(t - uTime * 0.36) - 0.5, 2.0) * 42.0);
    float pulse2 = exp(-pow(fract(t - uTime * 0.36 + 0.5) - 0.5, 2.0) * 58.0);
    float firefly = pulse1 + pulse2 * 0.55;
    float a = clamp(0.32 + 0.68 * firefly, 0.0, 1.0) * ends * uOpacity;
    vec3 col = vCol * (0.95 + firefly * 1.15) + vec3(1.0, 0.92, 0.72) * pulse1 * 0.55;
    gl_FragColor = vec4(col, a);
  }
`;

const STARFIELD_VS = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aCol;
  uniform float uTime;
  varying vec3 vCol;
  varying float vTwinkle;
  void main() {
    vCol = aCol;
    vTwinkle = 0.55 + 0.45 * sin(uTime * 1.2 + aPhase * 6.2831);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * (240.0 / max(10.0, -mv.z)), 1.0, 5.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const STARFIELD_FS = /* glsl */ `
  varying vec3 vCol;
  varying float vTwinkle;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = exp(-d * d * 4.5) * vTwinkle * 0.75;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vCol, a);
  }
`;

export class CosmosEngine {
  constructor(canvas, data, callbacks = {}) {
    this.canvas = canvas;
    this.data = data;
    this.cb = callbacks;
    this.alive = true;
    this.paused = false;

    this.mode = 'sky'; // 'sky' (default blended Hokusai Living Sky) | 'galaxy' | 'tower' | 'mysky'
    this.towerColorOn = false;
    this.filter = 'all';
    this.hoverIdx = -1;
    this.focusIdx = -1;
    this.hoverWordIdx = -1;
    this.focusWordIdx = -1;

    // Smooth GPU transition state
    this.morph = 1.0;
    this.morphStart = 0;
    this.morphDur = 880;
    this.towerMix = 0.0;
    this.targetTowerMix = 0.0;
    this.skyMix = 1.0;
    this.targetSkyMix = 1.0;
    this.wordMix = 1.0;
    this.targetWordMix = 1.0;
    this.moonAlpha = 1.0;
    this.targetMoonAlpha = 1.0;
    this.mistHeight = 0.24;
    this.targetMistHeight = 0.24;
    this.wave = -0.25;
    this.targetWave = -0.25;

    // Critically-damped 3D Spring Camera Rig
    // In default 宙 Sky mode: camera stands gently at origin looking out into the Hokusai Moon & Living Words panorama!
    this.camState = {
      target: new THREE.Vector3(0, 2.0, -24),
      goalTarget: new THREE.Vector3(0, 2.0, -24),
      yaw: 0.0,
      goalYaw: 0.0,
      pitch: 0.03,
      goalPitch: 0.03,
      dist: 34,
      goalDist: 34,
      autoSpin: 0.008,
    };
    this.lastInteract = 0;

    this._initRenderer();
    this._initUkiyoSkyDome();
    this._initAtmosphere();
    this._initKyotoMonolith();
    this._initKanjiInstances();
    this._initFloatingWords();
    this._initConstellationArcs();
    this._initBurstSystem();
    this._bindInput();

    this.resize();
    const initD = this._responsiveDist(34);
    this.camState.dist = initD;
    this.camState.goalDist = initD;
    this.lastTs = performance.now();
    this.raf = requestAnimationFrame((ts) => this._loop(ts));
  }

  _responsiveDist(baseDist) {
    const aspect = this.camera?.aspect || 1.6;
    return aspect < 1.0 ? baseDist * Math.min(2.1, 1.30 / Math.max(0.45, aspect)) : baseDist;
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#081737');

    this.camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.2, 520);

    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1024, 768), 0.36, 0.45, 0.90);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);
  }

  _initUkiyoSkyDome() {
    const lk = BUNKI_LOOKS.hokusai;
    const geo = new THREE.SphereGeometry(320, 48, 32);
    this.skyUniforms = {
      uTime: { value: 0 },
      uRes: { value: new THREE.Vector2(1920, 1080) },
      uC0: { value: new THREE.Color(lk.c[0]) },
      uC1: { value: new THREE.Color(lk.c[1]) },
      uC2: { value: new THREE.Color(lk.c[2]) },
      uC3: { value: new THREE.Color(lk.c[3]) },
      uMistA: { value: new THREE.Color(lk.mistA) },
      uMistM: { value: new THREE.Color(lk.mistM) },
      uPaper: { value: new THREE.Color(lk.paper) },
      uMoonCol: { value: new THREE.Color(lk.moon) },
      uBandCol: { value: new THREE.Color(lk.band) },
      uMoonAlpha: { value: 1.0 },
      uMistHeight: { value: 0.24 },
      uFocusDim: { value: 0.0 },
    };
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_DOME_VS,
      fragmentShader: SKY_DOME_FS,
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
    });
    this.skyDome = new THREE.Mesh(geo, this.skyMat);
    this.skyDome.renderOrder = -10;
    this.skyDome.frustumCulled = false;
    this.scene.add(this.skyDome);
  }

  setLook(themeId = 'hokusai', paperRgb = null) {
    const lk = BUNKI_LOOKS[themeId] || BUNKI_LOOKS.hokusai;
    this.skyUniforms.uC0.value.set(lk.c[0]);
    this.skyUniforms.uC1.value.set(lk.c[1]);
    this.skyUniforms.uC2.value.set(lk.c[2]);
    this.skyUniforms.uC3.value.set(lk.c[3]);
    this.skyUniforms.uMistA.value.set(lk.mistA);
    this.skyUniforms.uMistM.value.set(lk.mistM);
    this.skyUniforms.uMoonCol.value.set(lk.moon);
    this.skyUniforms.uBandCol.value.set(lk.band);
    if (Array.isArray(paperRgb) && paperRgb.length === 3) {
      this.skyUniforms.uPaper.value.setRGB(paperRgb[0], paperRgb[1], paperRgb[2], THREE.SRGBColorSpace);
    } else {
      this.skyUniforms.uPaper.value.set(lk.paper);
    }
    return lk;
  }

  _initAtmosphere() {
    // 1) 3,600 Fine White-Pigment Woodblock Spatter Stars on the Celestial Dome
    const count = 3600;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const palette = [
      new THREE.Color('#f4efe0'),
      new THREE.Color('#d8e8ff'),
      new THREE.Color('#ffe8b8'),
      new THREE.Color('#b8daf2'),
    ];
    for (let i = 0; i < count; i++) {
      const r = 110 + Math.random() * 140;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3 + 0] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph) * 0.78 + 20;
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
      const c = palette[i % palette.length];
      col[i * 3 + 0] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      sizes[i] = 0.7 + Math.random() * 2.1;
      phases[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    this.starfieldMat = new THREE.ShaderMaterial({
      vertexShader: STARFIELD_VS,
      fragmentShader: STARFIELD_FS,
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.starfield = new THREE.Points(geo, this.starfieldMat);
    this.scene.add(this.starfield);

    // 2) 8 Luminous Mineral Realm Nebulae (blossom in Galaxy & My Sky, whisper softly in 宙 Sky)
    this.nebulaTex = makeNebulaTexture();
    this.nebulaGroup = new THREE.Group();
    this.data.realms.forEach((rm, idx) => {
      const ctr = this.data.realmCenters[idx];
      const mat = new THREE.SpriteMaterial({
        map: this.nebulaTex,
        color: new THREE.Color(rm.color),
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(ctr[0] * 1.15, ctr[1], ctr[2] * 1.15);
      sp.scale.set(58, 36, 1);
      this.nebulaGroup.add(sp);
    });
    this.scene.add(this.nebulaGroup);
  }

  _initKyotoMonolith() {
    const { height, halfBox } = this.data.towerDims;
    const size = halfBox * 2 - 0.55;
    const h = height + 4.0;

    this.towerGroup = new THREE.Group();
    const boxGeo = new THREE.BoxGeometry(size, h, size);
    this.towerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#071328'),
      transparent: true,
      opacity: 0.0,
      depthWrite: true,
    });
    this.towerCore = new THREE.Mesh(boxGeo, this.towerMat);
    this.towerGroup.add(this.towerCore);

    const edges = new THREE.EdgesGeometry(boxGeo);
    this.towerEdgeMat = new THREE.LineBasicMaterial({
      color: new THREE.Color('#f0c870'),
      transparent: true,
      opacity: 0.0,
    });
    this.towerEdges = new THREE.LineSegments(edges, this.towerEdgeMat);
    this.towerGroup.add(this.towerEdges);

    const ringGeo = new THREE.RingGeometry(size * 0.72, size * 0.76, 64);
    ringGeo.rotateX(-Math.PI / 2);
    this.towerRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#f0c870'),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
    });
    const baseRing = new THREE.Mesh(ringGeo, this.towerRingMat);
    baseRing.position.y = -h * 0.5 - 0.4;
    this.towerGroup.add(baseRing);

    const crownGeo = new THREE.RingGeometry(size * 0.54, size * 0.57, 4);
    crownGeo.rotateX(-Math.PI / 2);
    crownGeo.rotateY(Math.PI / 4);
    const crownRing = new THREE.Mesh(crownGeo, this.towerRingMat);
    crownRing.position.y = h * 0.5 + 0.35;
    this.towerGroup.add(crownRing);

    this.towerGroup.visible = false;
    this.scene.add(this.towerGroup);
  }

  _initKanjiInstances() {
    const stars = this.data.stars;
    const N = stars.length;
    const { tex, uvRects } = buildGlyphAtlas(stars);
    this.atlasTex = tex;

    const base = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.attributes.position = base.attributes.position;
    geo.attributes.uv = base.attributes.uv;
    geo.instanceCount = N;

    this.attrPosA = new Float32Array(N * 3);
    this.attrPosB = new Float32Array(N * 3);
    this.attrNormA = new Float32Array(N * 3);
    this.attrNormB = new Float32Array(N * 3);
    this.attrColor = new Float32Array(N * 3);
    this.attrGradeColor = new Float32Array(N * 3);
    this.attrScaleA = new Float32Array(N);
    this.attrScaleB = new Float32Array(N);
    this.attrGradeScale = new Float32Array(N);
    this.attrState = new Float32Array(N * 4);
    const idxs = new Float32Array(N);

    for (let i = 0; i < N; i++) {
      const s = stars[i];
      idxs[i] = i;
      // Start in 宙 Sky layout!
      this.attrPosA.set(s.skyPos, i * 3);
      this.attrPosB.set(s.skyPos, i * 3);
      this.attrNormA.set([0, 0, 1], i * 3);
      this.attrNormB.set([0, 0, 1], i * 3);
      this.attrColor.set(s.realm.rgb, i * 3);
      this.attrGradeColor.set(s.lvlInfo.rgb, i * 3);
      this.attrScaleA[i] = s.skyScale;
      this.attrScaleB[i] = s.skyScale;
      this.attrGradeScale[i] = s.lvlInfo.towerScale;
      this.attrState[i * 4 + 0] = s.mastery;
      this.attrState[i * 4 + 1] = 1.0;
      this.attrState[i * 4 + 2] = (Math.sin(i * 78.233) * 43758.5453) % 1;
      if (this.attrState[i * 4 + 2] < 0) this.attrState[i * 4 + 2] += 1;
      this.attrState[i * 4 + 3] = s.towerHNorm;
    }

    geo.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(uvRects, 4));
    geo.setAttribute('aPosA', new THREE.InstancedBufferAttribute(this.attrPosA, 3));
    geo.setAttribute('aPosB', new THREE.InstancedBufferAttribute(this.attrPosB, 3));
    geo.setAttribute('aNormA', new THREE.InstancedBufferAttribute(this.attrNormA, 3));
    geo.setAttribute('aNormB', new THREE.InstancedBufferAttribute(this.attrNormB, 3));
    geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(this.attrColor, 3));
    geo.setAttribute('aGradeColor', new THREE.InstancedBufferAttribute(this.attrGradeColor, 3));
    geo.setAttribute('aScaleA', new THREE.InstancedBufferAttribute(this.attrScaleA, 1));
    geo.setAttribute('aScaleB', new THREE.InstancedBufferAttribute(this.attrScaleB, 1));
    geo.setAttribute('aGradeScale', new THREE.InstancedBufferAttribute(this.attrGradeScale, 1));
    geo.setAttribute('aState', new THREE.InstancedBufferAttribute(this.attrState, 4));
    geo.setAttribute('aIdx', new THREE.InstancedBufferAttribute(idxs, 1));

    this.kanjiGeo = geo;
    this.kanjiMat = new THREE.ShaderMaterial({
      vertexShader: KANJI_VS,
      fragmentShader: KANJI_FS,
      uniforms: {
        uAtlas: { value: tex },
        uTime: { value: 0 },
        uMorph: { value: 1.0 },
        uTowerMix: { value: 0.0 },
        uSkyMix: { value: 1.0 },
        uWave: { value: -0.25 },
        uHoverIdx: { value: -1 },
        uFocusIdx: { value: -1 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.kanjiMesh = new THREE.Mesh(geo, this.kanjiMat);
    this.kanjiMesh.frustumCulled = false;
    this.scene.add(this.kanjiMesh);
  }

  _initFloatingWords() {
    const words = this.data.floatingWords || [];
    if (!words.length) {
      this.wordMesh = null;
      return;
    }
    const N = Math.min(words.length, 48);
    const { tex, uvRects } = buildWordAtlas(words);
    this.wordAtlasTex = tex;

    const base = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.attributes.position = base.attributes.position;
    geo.attributes.uv = base.attributes.uv;
    geo.instanceCount = N;

    const pos = new Float32Array(N * 3);
    const scale = new Float32Array(N);
    const phase = new Float32Array(N);
    const tier = new Float32Array(N);
    const idxs = new Float32Array(N);

    for (let i = 0; i < N; i++) {
      const w = words[i];
      pos.set(w.skyPos, i * 3);
      scale[i] = w.scale;
      phase[i] = (i * 0.6180339) % 1;
      tier[i] = (w.isUser || w.isFlagship || i < 12) ? 1.0 : 0.0;
      idxs[i] = i;
    }

    geo.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(uvRects, 4));
    geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(pos, 3));
    geo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scale, 1));
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    geo.setAttribute('aTier', new THREE.InstancedBufferAttribute(tier, 1));
    geo.setAttribute('aIdx', new THREE.InstancedBufferAttribute(idxs, 1));

    this.wordMat = new THREE.ShaderMaterial({
      vertexShader: WORD_VS,
      fragmentShader: WORD_FS,
      uniforms: {
        uWordAtlas: { value: tex },
        uTime: { value: 0 },
        uWordMix: { value: 1.0 },
        uHoverWIdx: { value: -1 },
        uFocusWIdx: { value: -1 },
        uFocusDim: { value: 0.0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.wordMesh = new THREE.Mesh(geo, this.wordMat);
    this.wordMesh.frustumCulled = false;
    this.wordMesh.renderOrder = 3;
    this.scene.add(this.wordMesh);
  }

  _initConstellationArcs() {
    this.arcGroup = new THREE.Group();
    this.arcMat = new THREE.ShaderMaterial({
      vertexShader: ARC_VS,
      fragmentShader: ARC_FS,
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.arcOpacity = 0;
    this.arcTargetOpacity = 0;
    this.scene.add(this.arcGroup);
  }

  _initBurstSystem() {
    const N = 96;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const sz = new Float32Array(N);
    const ph = new Float32Array(N);
    this.burstVel = new Float32Array(N * 3);
    this.burstLife = 0;
    for (let i = 0; i < N; i++) {
      col[i * 3 + 0] = 1.0; col[i * 3 + 1] = 0.84; col[i * 3 + 2] = 0.45;
      sz[i] = 2.8 + Math.random() * 2.5;
      ph[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    this.burstGeo = geo;
    this.burstMat = new THREE.ShaderMaterial({
      vertexShader: STARFIELD_VS,
      fragmentShader: STARFIELD_FS,
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.burstPoints = new THREE.Points(geo, this.burstMat);
    this.burstPoints.visible = false;
    this.scene.add(this.burstPoints);
  }

  triggerBurst(starIdx) {
    const p = this.getStarWorldPos(starIdx);
    const pos = this.burstGeo.attributes.position.array;
    const N = pos.length / 3;
    for (let i = 0; i < N; i++) {
      pos[i * 3 + 0] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const spd = 4.5 + Math.random() * 14.0;
      this.burstVel[i * 3 + 0] = Math.sin(ph) * Math.cos(th) * spd;
      this.burstVel[i * 3 + 1] = Math.cos(ph) * spd;
      this.burstVel[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * spd;
    }
    this.burstGeo.attributes.position.needsUpdate = true;
    this.burstLife = 1.4;
    this.burstPoints.visible = true;
  }

  getStarWorldPos(idx) {
    const m = Math.max(0, Math.min(1, this.morph));
    const e = m < 0.5 ? 4 * m * m * m : 1 - Math.pow(-2 * m + 2, 3) * 0.5;
    const o = idx * 3;
    return new THREE.Vector3(
      this.attrPosA[o + 0] + (this.attrPosB[o + 0] - this.attrPosA[o + 0]) * e,
      this.attrPosA[o + 1] + (this.attrPosB[o + 1] - this.attrPosA[o + 1]) * e,
      this.attrPosA[o + 2] + (this.attrPosB[o + 2] - this.attrPosA[o + 2]) * e,
    );
  }

  setMode(newMode) {
    if (newMode === this.mode) return;
    this.mode = newMode;
    this.focusIdx = -1;
    this.focusWordIdx = -1;
    this.kanjiMat.uniforms.uFocusIdx.value = -1;
    if (this.wordMat) {
      this.wordMat.uniforms.uFocusWIdx.value = -1;
      this.wordMat.uniforms.uFocusDim.value = 0.0;
    }

    const stars = this.data.stars;
    const N = stars.length;
    const m = Math.max(0, Math.min(1, this.morph));
    const e = m < 0.5 ? 4 * m * m * m : 1 - Math.pow(-2 * m + 2, 3) * 0.5;

    for (let i = 0; i < N; i++) {
      const o = i * 3;
      for (let k = 0; k < 3; k++) {
        this.attrPosA[o + k] = this.attrPosA[o + k] + (this.attrPosB[o + k] - this.attrPosA[o + k]) * e;
        this.attrNormA[o + k] = this.attrNormA[o + k] + (this.attrNormB[o + k] - this.attrNormA[o + k]) * e;
      }
      this.attrScaleA[i] = this.attrScaleA[i] + (this.attrScaleB[i] - this.attrScaleA[i]) * e;

      const s = stars[i];
      if (newMode === 'tower') {
        this.attrPosB.set(s.towerPos, o);
        this.attrNormB.set(s.towerNormal, o);
        this.attrScaleB[i] = s.towerScale;
      } else if (newMode === 'mysky') {
        this.attrPosB.set(s.mySkyPos, o);
        this.attrNormB.set([0, 0, 1], o);
        this.attrScaleB[i] = s.mySkyScale;
      } else if (newMode === 'galaxy') {
        this.attrPosB.set(s.galaxyPos, o);
        this.attrNormB.set([0, 0, 1], o);
        this.attrScaleB[i] = s.galaxyScale;
      } else {
        this.attrPosB.set(s.skyPos, o);
        this.attrNormB.set([0, 0, 1], o);
        this.attrScaleB[i] = s.skyScale;
      }
    }

    this.kanjiGeo.attributes.aPosA.needsUpdate = true;
    this.kanjiGeo.attributes.aPosB.needsUpdate = true;
    this.kanjiGeo.attributes.aNormA.needsUpdate = true;
    this.kanjiGeo.attributes.aNormB.needsUpdate = true;
    this.kanjiGeo.attributes.aScaleA.needsUpdate = true;
    this.kanjiGeo.attributes.aScaleB.needsUpdate = true;

    this.morph = 0.0;
    this.morphStart = performance.now();
    this.targetTowerMix = newMode === 'tower' ? 1.0 : 0.0;
    this.targetSkyMix = newMode === 'sky' ? 1.0 : 0.0;
    this.targetWordMix = newMode === 'sky' ? 1.0 : 0.0;
    this.targetMoonAlpha = newMode === 'sky' ? 1.0 : (newMode === 'tower' ? 0.52 : 0.25);
    this.targetMistHeight = newMode === 'sky' ? 0.24 : (newMode === 'tower' ? 0.22 : 0.14);

    if (newMode === 'tower') {
      this.camState.goalTarget.set(0, 0, 0);
      this.camState.goalDist = this._responsiveDist(104);
      this.camState.goalPitch = 0.09;
      this.camState.goalYaw = 0.56;
      this.camState.autoSpin = 0.052;
    } else if (newMode === 'mysky') {
      this.camState.goalTarget.set(0, 0, 8);
      this.camState.goalDist = this._responsiveDist(52);
      this.camState.goalPitch = 0.14;
      this.camState.goalYaw = 0.0;
      this.camState.autoSpin = 0.012;
    } else if (newMode === 'galaxy') {
      this.camState.goalTarget.set(0, 0, 0);
      this.camState.goalDist = this._responsiveDist(102);
      this.camState.goalPitch = 0.54;
      this.camState.goalYaw = 0.38;
      this.camState.autoSpin = 0.022;
    } else {
      this.camState.goalTarget.set(0, 2.0, -24);
      this.camState.goalDist = this._responsiveDist(34);
      this.camState.goalPitch = 0.03;
      this.camState.goalYaw = 0.0;
      this.camState.autoSpin = 0.008;
    }

    this.clearArcs();
    this.refreshStates();
  }

  syncMySkyPositions() {
    if (this.mode !== 'mysky') return;
    const stars = this.data.stars;
    for (let i = 0; i < stars.length; i++) {
      const o = i * 3;
      this.attrPosA.set(this.attrPosB.subarray(o, o + 3), o);
      this.attrPosB.set(stars[i].mySkyPos, o);
      this.attrScaleA[i] = this.attrScaleB[i];
      this.attrScaleB[i] = stars[i].mySkyScale;
    }
    this.kanjiGeo.attributes.aPosA.needsUpdate = true;
    this.kanjiGeo.attributes.aPosB.needsUpdate = true;
    this.kanjiGeo.attributes.aScaleA.needsUpdate = true;
    this.kanjiGeo.attributes.aScaleB.needsUpdate = true;
    this.morph = 0.0;
    this.morphStart = performance.now();
  }

  setTowerColor(on) {
    this.towerColorOn = Boolean(on);
    this.targetWave = this.towerColorOn ? 1.32 : -0.25;
  }

  refreshStates(filter = this.filter) {
    this.filter = filter;
    const stars = this.data.stars;
    const focusStar = this.focusIdx >= 0 ? stars[this.focusIdx] : null;
    const neighborSet = new Set();
    if (focusStar) {
      neighborSet.add(focusStar.idx);
      const nb = this.data.getNeighbors(focusStar);
      nb.radSiblings.forEach((s) => neighborSet.add(s.idx));
      nb.soundCousins.forEach((s) => neighborSet.add(s.idx));
    }

    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      this.attrState[i * 4 + 0] = s.mastery;

      let alpha = 1.0;
      if (filter === 'due') alpha = s.mastery === 1.5 ? 1.0 : 0.10;
      else if (filter === 'lit') alpha = s.mastery > 0.2 ? 1.0 : 0.10;
      else if (filter && filter !== 'all') alpha = s.level === filter ? 1.0 : 0.12;

      if ((focusStar || this.focusWordIdx >= 0) && !neighborSet.has(i)) alpha = Math.min(alpha, 0.14);
      if (neighborSet.has(i)) alpha = 1.0;

      this.attrState[i * 4 + 1] = alpha;
    }
    this.kanjiGeo.attributes.aState.needsUpdate = true;
  }

  focusWord(wordIdx) {
    const words = this.data.floatingWords || [];
    if (wordIdx < 0 || wordIdx >= words.length) {
      this.focusWordIdx = -1;
      if (this.wordMat) {
        this.wordMat.uniforms.uFocusWIdx.value = -1;
        this.wordMat.uniforms.uFocusDim.value = 0.0;
      }
      this.focusStar(-1);
      return;
    }
    const w = words[wordIdx];
    this.focusWordIdx = wordIdx;
    this.focusIdx = w.linkedStar ? w.linkedStar.idx : -1;
    this.kanjiMat.uniforms.uFocusIdx.value = this.focusIdx;
    if (this.wordMat) {
      this.wordMat.uniforms.uFocusWIdx.value = wordIdx;
      this.wordMat.uniforms.uFocusDim.value = 1.0;
    }
    const origin = new THREE.Vector3(...w.skyPos);
    this.camState.goalTarget.copy(origin);
    this.camState.goalDist = 25.0;
    this.camState.goalPitch = 0.06;
    this.lastInteract = performance.now();

    // Unfurl delicate spun-silk 3D curved ribbons from this living word to its kanji & cousins!
    this.clearArcs();
    const linked = w.linkedStar;
    if (linked) {
      const { radSiblings, soundCousins } = this.data.getNeighbors(linked);
      const targets = [...(w.kanjiStars || []), ...radSiblings.slice(0, 4)];
      const seen = new Set();
      for (const s of targets) {
        if (!s || seen.has(s.idx)) continue;
        seen.add(s.idx);
        this._addSilkTube(origin, this.getStarWorldPos(s.idx), s.radMeta.rgb || s.realm.rgb, 0.036, 2.2);
      }
      for (const s of soundCousins.slice(0, 4)) {
        if (!s || seen.has(s.idx)) continue;
        seen.add(s.idx);
        this._addSilkTube(origin, this.getStarWorldPos(s.idx), [1.0, 0.84, 0.48], 0.042, 2.2);
      }
      this.arcTargetOpacity = 0.88;
    }
    this.refreshStates();
  }

  focusStar(idx) {
    this.focusWordIdx = -1;
    if (this.wordMat) {
      this.wordMat.uniforms.uFocusWIdx.value = -1;
      this.wordMat.uniforms.uFocusDim.value = idx >= 0 ? 1.0 : 0.0;
    }
    if (idx < 0 || idx >= this.data.stars.length) {
      this.focusIdx = -1;
      this.kanjiMat.uniforms.uFocusIdx.value = -1;
      this.clearArcs();
      this.refreshStates();
      return;
    }
    this.focusIdx = idx;
    this.kanjiMat.uniforms.uFocusIdx.value = idx;
    const star = this.data.stars[idx];
    const p = this.getStarWorldPos(idx);

    this.camState.goalTarget.copy(p);
    this.camState.goalDist = this.mode === 'tower' ? 18.0 : 25.0;
    if (this.mode === 'tower') {
      const n = star.towerNormal;
      this.camState.goalYaw = Math.atan2(n[0], n[2]);
      this.camState.goalPitch = 0.04;
    } else if (this.mode === 'sky') {
      this.camState.goalPitch = 0.14;
    } else {
      this.camState.goalPitch = 0.28;
    }
    this.lastInteract = performance.now();
    this._buildArcsFor(star);
    this.refreshStates();
  }

  _addSilkTube(origin, dest, rgb, radius = 0.045, startOffset = 1.4) {
    const dir = dest.clone().sub(origin);
    const dist = dir.length();
    if (dist < startOffset + 0.5) return;
    const p0 = origin.clone().addScaledVector(dir.normalize(), startOffset);
    const mid = p0.clone().add(dest).multiplyScalar(0.5);
    const liftDir = mid.lengthSq() > 0.01 ? mid.clone().normalize() : new THREE.Vector3(0, 1, 0);
    const lift = liftDir.multiplyScalar(Math.min(10, dist * 0.20));
    lift.y += Math.min(5.5, dist * 0.13);
    mid.add(lift);

    const curve = new THREE.QuadraticBezierCurve3(p0, mid, dest);
    const geo = new THREE.TubeGeometry(curve, 34, radius, 6, false);
    const vCount = geo.attributes.position.count;
    const cols = new Float32Array(vCount * 3);
    for (let i = 0; i < vCount; i++) {
      cols[i * 3 + 0] = rgb[0];
      cols[i * 3 + 1] = rgb[1];
      cols[i * 3 + 2] = rgb[2];
    }
    geo.setAttribute('aCol', new THREE.BufferAttribute(cols, 3));
    const mesh = new THREE.Mesh(geo, this.arcMat);
    this.arcGroup.add(mesh);
  }

  _buildArcsFor(star) {
    this.clearArcs();
    const { radSiblings, soundCousins } = this.data.getNeighbors(star);
    const origin = this.getStarWorldPos(star.idx);
    radSiblings.slice(0, 6).forEach((s) => this._addSilkTube(origin, this.getStarWorldPos(s.idx), star.radMeta.rgb || star.realm.rgb, 0.042, 1.4));
    soundCousins.slice(0, 5).forEach((s) => this._addSilkTube(origin, this.getStarWorldPos(s.idx), [1.0, 0.84, 0.48], 0.050, 1.4));
    this.arcTargetOpacity = 0.92;
  }

  clearArcs() {
    while (this.arcGroup.children.length) {
      const c = this.arcGroup.children.pop();
      c.geometry?.dispose?.();
    }
    this.arcTargetOpacity = 0;
  }

  resetView() {
    this.focusWord(-1);
    if (this.mode === 'tower') {
      this.camState.goalTarget.set(0, 0, 0);
      this.camState.goalDist = this._responsiveDist(104);
      this.camState.goalPitch = 0.09;
      this.camState.goalYaw = 0.56;
    } else if (this.mode === 'mysky') {
      this.camState.goalTarget.set(0, 0, 8);
      this.camState.goalDist = this._responsiveDist(52);
      this.camState.goalPitch = 0.14;
      this.camState.goalYaw = 0;
    } else if (this.mode === 'galaxy') {
      this.camState.goalTarget.set(0, 0, 0);
      this.camState.goalDist = this._responsiveDist(102);
      this.camState.goalPitch = 0.54;
      this.camState.goalYaw = 0.38;
    } else {
      this.camState.goalTarget.set(0, 2.0, -24);
      this.camState.goalDist = this._responsiveDist(34);
      this.camState.goalPitch = 0.03;
      this.camState.goalYaw = 0.0;
    }
  }

  // Analytical high-speed screen-space picker (checks foreground living words FIRST in 宙 Sky, then kanji!)
  pickAt(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const W = rect.width;
    const H = rect.height;
    if (W <= 0 || H <= 0) return null;

    const v = new THREE.Vector3();
    const camPos = this.camera.position;

    // 1) Check foreground living words in 宙 Sky mode first!
    if (this.wordMix > 0.5 && this.data.floatingWords?.length) {
      let bestW = -1;
      let bestScore = Infinity;
      let bestScreen = null;
      for (let i = 0; i < this.data.floatingWords.length; i++) {
        const w = this.data.floatingWords[i];
        v.set(...w.skyPos);
        const camDist = v.distanceTo(camPos);
        if (camDist < 2 || camDist > 115) continue;
        v.project(this.camera);
        if (v.z < -1 || v.z > 1) continue;
        const sx = (v.x * 0.5 + 0.5) * W;
        const sy = (-v.y * 0.5 + 0.5) * H;
        const dx = Math.abs(sx - px);
        const dy = Math.abs(sy - py);
        const halfW = Math.max(26, Math.min(84, (w.scale * 2.6 * H) / (camDist * 1.15)));
        const halfH = Math.max(16, Math.min(44, (w.scale * 1.3 * H) / (camDist * 1.15)));
        if (dx <= halfW && dy <= halfH) {
          const score = Math.hypot(dx * 0.7, dy) + camDist * 0.1;
          if (score < bestScore) {
            bestScore = score;
            bestW = i;
            bestScreen = { x: sx, y: sy };
          }
        }
      }
      if (bestW >= 0) {
        return { kind: 'word', wordIdx: bestW, wordObj: this.data.floatingWords[bestW], screen: bestScreen };
      }
    }

    // 2) Check all 2,200 kanji stars
    const stars = this.data.stars;
    let bestIdx = -1;
    let bestScore = Infinity;
    let bestScreen = null;

    for (let i = 0; i < stars.length; i++) {
      if (this.attrState[i * 4 + 1] < 0.08) continue;
      v.copy(this.getStarWorldPos(i));
      if (this.towerMix > 0.65) {
        const n = stars[i].towerNormal;
        const toCamX = camPos.x - v.x;
        const toCamZ = camPos.z - v.z;
        if (toCamX * n[0] + toCamZ * n[2] < 0.05) continue;
      }
      const camDist = v.distanceTo(camPos);
      if (camDist < 1.5 || camDist > 210) continue;
      v.project(this.camera);
      if (v.z < -1 || v.z > 1) continue;

      const sx = (v.x * 0.5 + 0.5) * W;
      const sy = (-v.y * 0.5 + 0.5) * H;
      const d = Math.hypot(sx - px, sy - py);
      const hitR = Math.max(14, Math.min(48, (this.attrScaleB[i] * H) / (camDist * 1.15)));
      if (d <= hitR) {
        const score = d + camDist * 0.09;
        if (score < bestScore) {
          bestScore = score;
          bestIdx = i;
          bestScreen = { x: sx, y: sy };
        }
      }
    }
    return bestIdx >= 0 ? { kind: 'kanji', idx: bestIdx, star: stars[bestIdx], screen: bestScreen } : null;
  }

  _bindInput() {
    const cv = this.canvas;
    let dragging = false;
    let dragStart = { x: 0, y: 0, moved: 0, button: 0 };
    let pinchScalePrev = 1;
    let deepPinchAccum = 0;

    this._onWheel = (e) => {
      if (this.paused) return;
      e.preventDefault();
      this.lastInteract = performance.now();

      if (e.altKey) {
        this.camState.goalYaw -= e.deltaX * 0.0055;
        this.camState.goalPitch = Math.max(-1.18, Math.min(1.18, this.camState.goalPitch + e.deltaY * 0.0045));
      } else if (e.ctrlKey || (Math.abs(e.deltaY) >= 100 && e.deltaX === 0)) {
        const factor = e.ctrlKey ? Math.exp(e.deltaY * 0.011) : Math.exp(Math.sign(e.deltaY) * 0.18);
        this.camState.goalDist = Math.max(7.2, Math.min(230, this.camState.goalDist * factor));

        if (factor < 0.995 && this.hoverIdx >= 0 && this.focusIdx < 0) {
          this.camState.goalTarget.lerp(this.getStarWorldPos(this.hoverIdx), 0.14);
        }
        if ((this.focusIdx >= 0 || this.focusWordIdx >= 0) && this.camState.goalDist <= 8.4 && factor < 0.99) {
          deepPinchAccum += (1 - factor);
          if (deepPinchAccum > 0.24) {
            deepPinchAccum = 0;
            if (this.focusWordIdx >= 0) this.cb.onPinchWord?.(this.data.floatingWords[this.focusWordIdx]);
            else if (this.focusIdx >= 0) this.cb.onPinchThrough?.(this.data.stars[this.focusIdx]);
          }
        } else {
          deepPinchAccum = 0;
        }
      } else {
        const panScale = this.camState.dist * 0.00145;
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
        this.camState.goalTarget.addScaledVector(right, e.deltaX * panScale);
        this.camState.goalTarget.addScaledVector(up, -e.deltaY * panScale);
        this.camState.goalTarget.clampLength(0, 78);
      }
    };

    this._onGestureStart = (e) => { if (this.paused) return; e.preventDefault(); pinchScalePrev = 1; };
    this._onGestureChange = (e) => {
      if (this.paused) return;
      e.preventDefault();
      this.lastInteract = performance.now();
      if (e.scale > 0) {
        const ratio = pinchScalePrev / e.scale;
        pinchScalePrev = e.scale;
        this.camState.goalDist = Math.max(7.2, Math.min(230, this.camState.goalDist * ratio));
      }
    };

    this._onDown = (e) => {
      if (this.paused) return;
      dragging = true;
      dragStart = { x: e.clientX, y: e.clientY, moved: 0, button: e.button };
      cv.classList.add('is-dragging');
      cv.setPointerCapture?.(e.pointerId);
      this.lastInteract = performance.now();
    };

    this._onMove = (e) => {
      if (this.paused) return;
      if (dragging) {
        const dx = e.clientX - dragStart.x;
        const dy = e.clientY - dragStart.y;
        dragStart.x = e.clientX;
        dragStart.y = e.clientY;
        dragStart.moved += Math.hypot(dx, dy);
        this.lastInteract = performance.now();
        if (e.shiftKey || dragStart.button === 2) {
          const panScale = this.camState.dist * 0.0018;
          const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
          const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
          this.camState.goalTarget.addScaledVector(right, -dx * panScale);
          this.camState.goalTarget.addScaledVector(up, dy * panScale);
          this.camState.goalTarget.clampLength(0, 78);
        } else {
          this.camState.goalYaw -= dx * 0.0052;
          this.camState.goalPitch = Math.max(-1.18, Math.min(1.18, this.camState.goalPitch + dy * 0.0044));
        }
        return;
      }

      const hit = this.pickAt(e.clientX, e.clientY);
      const nextK = hit?.kind === 'kanji' ? hit.idx : -1;
      const nextW = hit?.kind === 'word' ? hit.wordIdx : -1;
      if (nextK !== this.hoverIdx) {
        this.hoverIdx = nextK;
        this.kanjiMat.uniforms.uHoverIdx.value = nextK;
      }
      if (nextW !== this.hoverWordIdx) {
        this.hoverWordIdx = nextW;
        if (this.wordMat) this.wordMat.uniforms.uHoverWIdx.value = nextW;
      }
      cv.classList.toggle('is-pointing', nextK >= 0 || nextW >= 0);
      this.cb.onHover?.(hit);
    };

    this._onUp = (e) => {
      if (!dragging) return;
      dragging = false;
      cv.classList.remove('is-dragging');
      if (dragStart.moved <= 6) {
        const hit = this.pickAt(e.clientX, e.clientY);
        if (hit?.kind === 'word') {
          this.focusWord(hit.wordIdx);
          this.cb.onSelectWord?.(hit.wordObj);
        } else if (hit?.kind === 'kanji') {
          this.focusStar(hit.idx);
          this.cb.onSelect?.(hit.star);
        } else {
          this.focusWord(-1);
          this.cb.onSelect?.(null);
        }
      }
    };

    this._onDbl = (e) => {
      const hit = this.pickAt(e.clientX, e.clientY);
      if (hit?.kind === 'word') {
        this.focusWord(hit.wordIdx);
        this.cb.onPinchWord?.(hit.wordObj);
      } else if (hit?.kind === 'kanji') {
        this.focusStar(hit.idx);
        this.cb.onPinchThrough?.(hit.star);
      }
    };

    cv.addEventListener('wheel', this._onWheel, { passive: false });
    cv.addEventListener('gesturestart', this._onGestureStart, { passive: false });
    cv.addEventListener('gesturechange', this._onGestureChange, { passive: false });
    cv.addEventListener('pointerdown', this._onDown);
    cv.addEventListener('pointermove', this._onMove);
    cv.addEventListener('pointerup', this._onUp);
    cv.addEventListener('pointercancel', this._onUp);
    cv.addEventListener('dblclick', this._onDbl);
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
  }

  resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect?.width || window.innerWidth));
    const h = Math.max(1, Math.floor(rect?.height || window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
    this.skyUniforms.uRes.value.set(w * dpr, h * dpr);
  }

  _loop(ts) {
    if (!this.alive) return;
    this.raf = requestAnimationFrame((t) => this._loop(t));
    if (this.paused) return;

    const dt = Math.min(0.05, Math.max(0.004, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    const t = ts * 0.001;

    if (this.morph < 1.0) {
      this.morph = Math.min(1.0, (ts - this.morphStart) / this.morphDur);
      this.kanjiMat.uniforms.uMorph.value = this.morph;
    }

    const smooth = 1 - Math.exp(-dt * 6.5);
    this.towerMix += (this.targetTowerMix - this.towerMix) * smooth;
    this.skyMix += (this.targetSkyMix - this.skyMix) * smooth;
    this.wordMix += (this.targetWordMix - this.wordMix) * smooth;
    this.moonAlpha += (this.targetMoonAlpha - this.moonAlpha) * smooth;
    this.mistHeight += (this.targetMistHeight - this.mistHeight) * smooth;

    this.kanjiMat.uniforms.uTowerMix.value = this.towerMix;
    this.kanjiMat.uniforms.uSkyMix.value = this.skyMix;
    if (this.wordMat) {
      this.wordMat.uniforms.uWordMix.value = this.wordMix;
      this.wordMat.uniforms.uTime.value = t;
      this.wordMesh.visible = this.wordMix > 0.015;
    }

    const focusOn = (this.focusIdx >= 0 || this.focusWordIdx >= 0) ? 1.0 : 0.0;
    this.skyUniforms.uTime.value = t;
    this.skyUniforms.uMoonAlpha.value = this.moonAlpha * (1.0 - 0.55 * focusOn);
    this.skyUniforms.uMistHeight.value = this.mistHeight;
    this.skyUniforms.uFocusDim.value += (focusOn - this.skyUniforms.uFocusDim.value) * smooth;

    const showTower = this.towerMix > 0.02;
    this.towerGroup.visible = showTower;
    if (showTower) {
      this.towerMat.opacity = this.towerMix * 0.93;
      this.towerEdgeMat.opacity = this.towerMix * 0.55;
      this.towerRingMat.opacity = this.towerMix * 0.36;
    }

    // Nebulae shine richest in Galaxy & My Sky, gently quiet in 宙 Sky & Tower
    const nebStrength = (1 - this.towerMix * 0.85) * (1 - this.skyMix * 0.65);
    this.nebulaGroup.visible = nebStrength > 0.03;
    this.nebulaGroup.children.forEach((sp) => {
      sp.material.opacity = 0.24 * nebStrength;
    });

    const waveSpeed = this.targetWave > this.wave ? 0.72 : 1.25;
    if (Math.abs(this.targetWave - this.wave) > 0.002) {
      this.wave += Math.sign(this.targetWave - this.wave) * Math.min(Math.abs(this.targetWave - this.wave), dt * waveSpeed);
      this.kanjiMat.uniforms.uWave.value = this.wave;
    }

    this.arcOpacity += (this.arcTargetOpacity - this.arcOpacity) * (1 - Math.exp(-dt * 8));
    this.arcMat.uniforms.uOpacity.value = this.arcOpacity;
    this.arcMat.uniforms.uTime.value = t;

    if (this.burstLife > 0) {
      this.burstLife = Math.max(0, this.burstLife - dt);
      const pos = this.burstGeo.attributes.position.array;
      const drag = Math.exp(-dt * 2.6);
      for (let i = 0; i < pos.length; i++) {
        pos[i] += this.burstVel[i] * dt;
        this.burstVel[i] *= drag;
      }
      this.burstGeo.attributes.position.needsUpdate = true;
      this.burstMat.uniforms.uTime.value = t;
      if (this.burstLife <= 0) this.burstPoints.visible = false;
    }

    const c = this.camState;
    if (ts - this.lastInteract > 2200 && this.focusIdx < 0 && this.focusWordIdx < 0) {
      c.goalYaw += c.autoSpin * dt;
    }
    const camLerp = 1 - Math.exp(-dt * 8.5);
    c.target.lerp(c.goalTarget, camLerp);
    c.yaw += (c.goalYaw - c.yaw) * camLerp;
    c.pitch += (c.goalPitch - c.pitch) * camLerp;
    c.dist += (c.goalDist - c.dist) * camLerp;

    const cp = Math.cos(c.pitch);
    this.camera.position.set(
      c.target.x + Math.sin(c.yaw) * cp * c.dist,
      c.target.y + Math.sin(c.pitch) * c.dist,
      c.target.z + Math.cos(c.yaw) * cp * c.dist,
    );
    this.camera.lookAt(c.target);
    this.skyDome.position.copy(this.camera.position);

    this.kanjiMat.uniforms.uTime.value = t;
    this.starfieldMat.uniforms.uTime.value = t;
    this.starfield.rotation.y = t * 0.006;

    this.composer.render();
  }

  destroy() {
    this.alive = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this._onResize);
    this.clearArcs();
    this.atlasTex?.dispose?.();
    this.wordAtlasTex?.dispose?.();
    this.nebulaTex?.dispose?.();
    this.renderer?.dispose?.();
  }
}
