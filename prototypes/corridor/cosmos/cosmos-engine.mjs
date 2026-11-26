// BUNKI Cosmos (宇宙) — 2026 Modern 3D GPU Engine
// Three.js WebGL2 + ACESFilmicToneMapping + UnrealBloomPass + 4096x4096 Retina Glyph Atlas
// + Smooth GPU 3D Morphing (Galaxy <-> 4-Sided Kyoto Kanji Tower <-> My Sky)
// + Sweeping GPU Kyoto Color+Scale Shockwave + Volumetric Realm Nebulae
// + Curved Glowing 3D Silk Constellation Arcs with Traveling Photons + Apple-Grade Spring Camera

import * as THREE from './vendor/three-bundle.mjs';
import { EffectComposer, RenderPass, UnrealBloomPass, OutputPass } from './vendor/three-bundle.mjs';

const ATLAS_GRID = 48; // 48x48 = 2,304 crisp high-DPI cells!
const ATLAS_SIZE = 4096;
const CELL_PX = ATLAS_SIZE / ATLAS_GRID;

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

    // WebGL flipY = true: canvas row 0 is UV v = 1.0 - inv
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
  uniform float uTowerMix;   // 0 = billboard in space, 1 = flush on 4 Kyoto Tower walls
  uniform float uWave;       // -0.2..1.35 Kyoto Tower vertical color+scale shockwave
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
    float ang = arc * 0.55 * (aState.z - 0.5) * 2.0;
    float cs = cos(ang), sn = sin(ang);
    center.xz = mat2(cs, -sn, sn, cs) * center.xz;
    center.y += arc * 4.5 * sin(aState.z * 6.2831);

    // Gentle living cosmic breath when floating in space (locks architectural-crisp on Tower!)
    float floatAmt = (1.0 - uTowerMix) * 0.24;
    center.y += sin(uTime * 0.85 + aState.z * 6.2831) * floatAmt;
    center.x += cos(uTime * 0.62 + aState.z * 9.4247) * floatAmt * 0.6;

    // Sweeping vertical Kyoto Tower color + scale shockwave
    float wavePass = smoothstep(aState.w - 0.07, aState.w + 0.03, uWave) * uTowerMix;
    float waveRim = exp(-abs(uWave - aState.w) * 26.0) * step(0.005, uWave) * step(uWave, 1.24) * uTowerMix;

    bool isHover = abs(aIdx - uHoverIdx) < 0.4;
    bool isFocus = abs(aIdx - uFocusIdx) < 0.4;

    float baseScale = mix(aScaleA, aScaleB, m);
    // In Kyoto Color mode, beginner kanji bloom organically larger on the tower face!
    float colorScaleBoost = mix(1.0, aGradeScale * 0.86, wavePass);
    float hotScale = isFocus ? 1.48 : (isHover ? 1.32 : 1.0);
    float scale = baseScale * colorScaleBoost * hotScale * (1.0 + waveRim * 0.28);

    // Camera-aligned billboard basis
    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

    // Architectural Tower face basis (flush with each of the 4 monolith walls, zero mirroring!)
    vec3 faceN = normalize(mix(aNormA, aNormB, m));
    vec3 faceRight = normalize(cross(vec3(0.0, 1.0, 0.0), faceN));
    vec3 faceUp = vec3(0.0, 1.0, 0.0);

    vec3 rightV = normalize(mix(camRight, faceRight, uTowerMix));
    vec3 upV    = normalize(mix(camUp, faceUp, uTowerMix));

    // Slight forward pop on Tower when hovered/focused or color-boosted so larger kanji never z-fight
    vec3 pop = faceN * (uTowerMix * (0.04 + wavePass * (aGradeScale - 0.9) * 0.16 + (isHover || isFocus ? 0.45 : 0.0)));
    vec3 worldPos = center + pop + rightV * (position.x * scale) + upV * (position.y * scale);

    vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    vLocal = uv;
    vUv = aUvRect.xy + uv * aUvRect.zw;

    // Color synthesis:
    // - Galaxy / My Sky: rich saturated mineral jewel colors kept below bloom threshold so every glyph stays razor-sharp;
    //   mastered kintsugi gold, due embers, and focused stars cross the selective HDR bloom threshold!
    // - Kyoto Tower: crisp architectural ivory monochrome -> sweeping radiant JLPT stained-glass color!
    vec3 goldCol = vec3(1.0, 0.83, 0.44);
    vec3 dueCol  = vec3(1.0, 0.56, 0.24);
    vec3 ivory   = vec3(0.95, 0.92, 0.86);

    vec3 spaceCol = mix(aColor, ivory, 0.16) * 0.84;
    if (aState.x > 1.25) {
      // Due for FSRS review: pulsing luminous amber ember!
      float pulse = 0.65 + 0.35 * sin(uTime * 3.4 + aState.z * 6.2831);
      spaceCol = mix(dueCol, goldCol, pulse) * (1.16 + 0.22 * pulse);
    } else if (aState.x > 0.75) {
      // Lit / mastered FSRS star: bright radiant kintsugi gold!
      spaceCol = goldCol * 1.22;
    } else if (aState.x > 0.30) {
      // Growing star: soft luminous gold-tinted mineral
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
    float distFade = smoothstep(260.0, 38.0, dist);
    vAlpha = clamp(aState.y * (0.34 + 0.66 * distFade), 0.04, 1.0);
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
    // Delicate jewel aura + crisp hairline kintsugi orbital ring on focused/hovered star (zero white blowout!)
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
    // Volumetric curved 3D glowing silk ribbon with traveling twin firefly photons!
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
    gl_PointSize = clamp(aSize * (240.0 / max(10.0, -mv.z)), 1.0, 5.5);
    gl_Position = projectionMatrix * mv;
  }
`;

const STARFIELD_FS = /* glsl */ `
  varying vec3 vCol;
  varying float vTwinkle;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = exp(-d * d * 4.5) * vTwinkle * 0.72;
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

    this.mode = 'galaxy'; // 'galaxy' | 'tower' | 'mysky'
    this.towerColorOn = false;
    this.filter = 'all';
    this.hoverIdx = -1;
    this.focusIdx = -1;

    // Smooth GPU transition state
    this.morph = 1.0;
    this.morphStart = 0;
    this.morphDur = 880;
    this.towerMix = 0.0;
    this.targetTowerMix = 0.0;
    this.wave = -0.25;
    this.targetWave = -0.25;

    // Critically-damped 3D Spring Camera Rig (elevated observatory view over the 8-arm spiral!)
    this.camState = {
      target: new THREE.Vector3(0, 0, 0),
      goalTarget: new THREE.Vector3(0, 0, 0),
      yaw: 0.38,
      goalYaw: 0.38,
      pitch: 0.54,
      goalPitch: 0.54,
      dist: 102,
      goalDist: 102,
      autoSpin: 0.022,
    };
    this.lastInteract = 0;

    this._initRenderer();
    this._initAtmosphere();
    this._initKyotoMonolith();
    this._initKanjiInstances();
    this._initConstellationArcs();
    this._initBurstSystem();
    this._bindInput();

    this.resize();
    // Apply responsive initial framing on portrait mobile screens
    const initD = this._responsiveDist(102);
    this.camState.dist = initD;
    this.camState.goalDist = initD;
    this.lastTs = performance.now();
    this.raf = requestAnimationFrame((ts) => this._loop(ts));
  }

  _responsiveDist(baseDist) {
    const aspect = this.camera?.aspect || 1.6;
    return aspect < 1.0 ? baseDist * Math.min(2.15, 1.32 / Math.max(0.45, aspect)) : baseDist;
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
    this.renderer.toneMappingExposure = 1.06;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#030712');
    this.scene.fog = new THREE.FogExp2('#030712', 0.0026);

    this.camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.2, 460);

    // Real Post-Processing Pipeline: RenderPass -> Selective HDR UnrealBloomPass -> OutputPass!
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1024, 768), 0.42, 0.48, 0.88);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);
  }

  _initAtmosphere() {
    // 1) 4,000 Twinkling 3D Parallax Star-Dust Points
    const count = 4000;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const palette = [
      new THREE.Color('#c8deff'),
      new THREE.Color('#ffe8b6'),
      new THREE.Color('#8cd7ea'),
      new THREE.Color('#d2baff'),
    ];
    for (let i = 0; i < count; i++) {
      const r = 75 + Math.random() * 170;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3 + 0] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph) * 0.75;
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
      const c = palette[i % palette.length];
      col[i * 3 + 0] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      sizes[i] = 0.8 + Math.random() * 2.4;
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

    // 2) 8 Soft Volumetric Luminous Mineral Nebulae anchored to the 8 Elemental Realms
    this.nebulaTex = makeNebulaTexture();
    this.nebulaGroup = new THREE.Group();
    this.data.realms.forEach((rm, idx) => {
      const ctr = this.data.realmCenters[idx];
      const mat = new THREE.SpriteMaterial({
        map: this.nebulaTex,
        color: new THREE.Color(rm.color),
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(ctr[0] * 1.15, ctr[1], ctr[2] * 1.15);
      sp.scale.set(58, 36, 1);
      this.nebulaGroup.add(sp);
    });
    // Central deep indigo galactic core glow (rich velvet, never washed-out white!)
    const coreMat = new THREE.SpriteMaterial({
      map: this.nebulaTex,
      color: new THREE.Color('#1c4488'),
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const coreSp = new THREE.Sprite(coreMat);
    coreSp.scale.set(72, 44, 1);
    this.nebulaGroup.add(coreSp);
    this.scene.add(this.nebulaGroup);
  }

  _initKyotoMonolith() {
    // Sleek architectural obsidian-lacquer & brushed gold-hairline 3D Kyoto Tower monolith
    const { height, halfBox } = this.data.towerDims;
    const size = halfBox * 2 - 0.55;
    const h = height + 4.0;

    this.towerGroup = new THREE.Group();
    const boxGeo = new THREE.BoxGeometry(size, h, size);
    this.towerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#060d1c'),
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

    // Subtle illuminated floor pedestal + architectural crown ring on the Kyoto Tower monument!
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
      this.attrPosA.set(s.galaxyPos, i * 3);
      this.attrPosB.set(s.galaxyPos, i * 3);
      this.attrNormA.set([0, 0, 1], i * 3);
      this.attrNormB.set([0, 0, 1], i * 3);
      this.attrColor.set(s.realm.rgb, i * 3);
      this.attrGradeColor.set(s.lvlInfo.rgb, i * 3);
      this.attrScaleA[i] = s.galaxyScale;
      this.attrScaleB[i] = s.galaxyScale;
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

  _initConstellationArcs() {
    // Dynamic curved glowing 3D silk ribbons connecting focused kanji to its siblings & cousins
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
    // Celebratory golden particle shockwave burst when lighting a star!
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
    const stars = this.data.stars;
    const N = stars.length;

    // Snapshot current positions into A, write new layout into B for silky GPU flight!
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
      } else {
        this.attrPosB.set(s.galaxyPos, o);
        this.attrNormB.set([0, 0, 1], o);
        this.attrScaleB[i] = s.galaxyScale;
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

    // Frame the camera gracefully for each architectural space (auto-scaled for portrait phones!)
    if (newMode === 'tower') {
      this.camState.goalTarget.set(0, 0, 0);
      this.camState.goalDist = this._responsiveDist(104);
      this.camState.goalPitch = 0.09;
      this.camState.goalYaw = 0.56;
      this.camState.autoSpin = 0.055;
    } else if (newMode === 'mysky') {
      this.camState.goalTarget.set(0, 0, 8);
      this.camState.goalDist = this._responsiveDist(52);
      this.camState.goalPitch = 0.14;
      this.camState.goalYaw = 0.0;
      this.camState.autoSpin = 0.012;
    } else {
      this.camState.goalTarget.set(0, 0, 0);
      this.camState.goalDist = this._responsiveDist(102);
      this.camState.goalPitch = 0.54;
      this.camState.autoSpin = 0.022;
    }

    this.clearArcs();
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

      if (focusStar && !neighborSet.has(i)) alpha = Math.min(alpha, 0.14);
      if (neighborSet.has(i)) alpha = 1.0;

      this.attrState[i * 4 + 1] = alpha;
    }
    this.kanjiGeo.attributes.aState.needsUpdate = true;
  }

  focusStar(idx) {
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
    this.camState.goalDist = this.mode === 'tower' ? 18.0 : 26.0;
    if (this.mode === 'tower') {
      // Swing camera smoothly to face the exact Kyoto Tower wall holding this kanji!
      const n = star.towerNormal;
      this.camState.goalYaw = Math.atan2(n[0], n[2]);
      this.camState.goalPitch = 0.04;
    } else {
      // Gently elevate angle on focused star so its 3D curved silk arcs unfurl across space!
      this.camState.goalPitch = 0.28;
    }
    this.lastInteract = performance.now();
    this._buildArcsFor(star);
    this.refreshStates();
  }

  _buildArcsFor(star) {
    this.clearArcs();
    const { radSiblings, soundCousins } = this.data.getNeighbors(star);
    const origin = this.getStarWorldPos(star.idx);

    const addSilkTube = (targetStar, rgb, radius = 0.085) => {
      const dest = this.getStarWorldPos(targetStar.idx);
      const mid = origin.clone().add(dest).multiplyScalar(0.5);
      const dist = origin.distanceTo(dest);
      if (dist < 0.2) return;
      // Graceful 3D lift outward from origin so silk ribbons arch smoothly through deep space!
      const liftDir = mid.lengthSq() > 0.01 ? mid.clone().normalize() : new THREE.Vector3(0, 1, 0);
      const lift = liftDir.multiplyScalar(Math.min(11, dist * 0.22));
      lift.y += Math.min(6, dist * 0.14);
      mid.add(lift);

      const curve = new THREE.QuadraticBezierCurve3(origin, mid, dest);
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
    };

    // Radical meaning family -> radiant realm-mineral silk ribbons
    radSiblings.slice(0, 6).forEach((s) => addSilkTube(s, star.radMeta.rgb || star.realm.rgb, 0.08));
    // Shared companion-part cousins -> radiant kintsugi-gold silk ribbons
    soundCousins.slice(0, 5).forEach((s) => addSilkTube(s, [1.0, 0.84, 0.48], 0.095));
    this.arcTargetOpacity = 0.95;
  }

  clearArcs() {
    while (this.arcGroup.children.length) {
      const c = this.arcGroup.children.pop();
      c.geometry?.dispose?.();
    }
    this.arcTargetOpacity = 0;
  }

  resetView() {
    this.focusStar(-1);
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
    } else {
      this.camState.goalTarget.set(0, 0, 0);
      this.camState.goalDist = this._responsiveDist(102);
      this.camState.goalPitch = 0.54;
      this.camState.goalYaw = 0.38;
    }
  }

  // Analytical high-speed screen-space nearest-star picker (respects front faces & generous magnetic radius!)
  pickAt(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const W = rect.width;
    const H = rect.height;
    if (W <= 0 || H <= 0) return null;

    const v = new THREE.Vector3();
    const camPos = this.camera.position;
    const stars = this.data.stars;
    let bestIdx = -1;
    let bestScore = Infinity;
    let bestScreen = null;

    for (let i = 0; i < stars.length; i++) {
      if (this.attrState[i * 4 + 1] < 0.08) continue;
      v.copy(this.getStarWorldPos(i));
      // On Kyoto Tower, cull back-facing monolith walls cleanly so front kanji always win!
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
    return bestIdx >= 0 ? { idx: bestIdx, star: stars[bestIdx], screen: bestScreen } : null;
  }

  _bindInput() {
    const cv = this.canvas;
    let dragging = false;
    let dragStart = { x: 0, y: 0, moved: 0, button: 0 };
    let pinchScalePrev = 1;
    let deepPinchAccum = 0;

    // Silky Apple-Maps/Figma Trackpad & Mouse Wheel handling
    this._onWheel = (e) => {
      if (this.paused) return;
      e.preventDefault();
      this.lastInteract = performance.now();

      if (e.altKey) {
        // Option + two-finger slide -> 3D orbit!
        this.camState.goalYaw -= e.deltaX * 0.0055;
        this.camState.goalPitch = Math.max(-1.18, Math.min(1.18, this.camState.goalPitch + e.deltaY * 0.0045));
      } else if (e.ctrlKey || Math.abs(e.deltaY) >= 100 && e.deltaX === 0) {
        // Trackpad pinch (ctrlKey) or mouse wheel -> silky distance flight!
        const factor = e.ctrlKey ? Math.exp(e.deltaY * 0.011) : Math.exp(Math.sign(e.deltaY) * 0.18);
        const nextDist = this.camState.goalDist * factor;
        this.camState.goalDist = Math.max(7.2, Math.min(230, nextDist));

        // Gentle magnetic pull toward hovered star while pinching in!
        if (factor < 0.995 && this.hoverIdx >= 0 && this.focusIdx < 0) {
          const hp = this.getStarWorldPos(this.hoverIdx);
          this.camState.goalTarget.lerp(hp, 0.14);
        }
        // Threshold pinch-through directly into Living World when already zoomed close on a focused star!
        if (this.focusIdx >= 0 && this.camState.goalDist <= 8.2 && factor < 0.99) {
          deepPinchAccum += (1 - factor);
          if (deepPinchAccum > 0.24) {
            deepPinchAccum = 0;
            this.cb.onPinchThrough?.(this.data.stars[this.focusIdx]);
          }
        } else {
          deepPinchAccum = 0;
        }
      } else {
        // Two-finger slide -> silky screen-aligned pan!
        const panScale = this.camState.dist * 0.00145;
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
        this.camState.goalTarget.addScaledVector(right, e.deltaX * panScale);
        this.camState.goalTarget.addScaledVector(up, -e.deltaY * panScale);
        // Clamp pan gently within cosmos bounds so you never get lost in empty space
        this.camState.goalTarget.clampLength(0, 78);
      }
    };

    // Safari native trackpad gesture pinch + rotation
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
      const nextIdx = hit ? hit.idx : -1;
      if (nextIdx !== this.hoverIdx) {
        this.hoverIdx = nextIdx;
        this.kanjiMat.uniforms.uHoverIdx.value = nextIdx;
        cv.classList.toggle('is-pointing', nextIdx >= 0);
      }
      this.cb.onHover?.(hit);
    };

    this._onUp = (e) => {
      if (!dragging) return;
      dragging = false;
      cv.classList.remove('is-dragging');
      if (dragStart.moved <= 6) {
        const hit = this.pickAt(e.clientX, e.clientY);
        if (hit) {
          this.focusStar(hit.idx);
          this.cb.onSelect?.(hit.star);
        } else {
          this.focusStar(-1);
          this.cb.onSelect?.(null);
        }
      }
    };

    this._onDbl = (e) => {
      const hit = this.pickAt(e.clientX, e.clientY);
      if (hit) {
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
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  }

  _loop(ts) {
    if (!this.alive) return;
    this.raf = requestAnimationFrame((t) => this._loop(t));
    if (this.paused) return;

    const dt = Math.min(0.05, Math.max(0.004, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    const t = ts * 0.001;

    // 1) Update GPU morph progress (Galaxy <-> Kyoto Tower <-> My Sky)
    if (this.morph < 1.0) {
      this.morph = Math.min(1.0, (ts - this.morphStart) / this.morphDur);
      this.kanjiMat.uniforms.uMorph.value = this.morph;
    }

    const smooth = 1 - Math.exp(-dt * 6.5);
    this.towerMix += (this.targetTowerMix - this.towerMix) * smooth;
    this.kanjiMat.uniforms.uTowerMix.value = this.towerMix;

    // Update Kyoto Tower obsidian & gold monolith visibility
    const showTower = this.towerMix > 0.02;
    this.towerGroup.visible = showTower;
    if (showTower) {
      this.towerMat.opacity = this.towerMix * 0.92;
      this.towerEdgeMat.opacity = this.towerMix * 0.52;
      this.towerRingMat.opacity = this.towerMix * 0.36;
    }
    this.nebulaGroup.visible = this.towerMix < 0.96;
    this.nebulaGroup.children.forEach((sp, i) => {
      sp.material.opacity = (i === this.nebulaGroup.children.length - 1 ? 0.34 : 0.22) * (1 - this.towerMix * 0.72);
    });

    // Sweeping vertical Kyoto Tower color shockwave
    const waveSpeed = this.targetWave > this.wave ? 0.72 : 1.25;
    if (Math.abs(this.targetWave - this.wave) > 0.002) {
      this.wave += Math.sign(this.targetWave - this.wave) * Math.min(Math.abs(this.targetWave - this.wave), dt * waveSpeed);
      this.kanjiMat.uniforms.uWave.value = this.wave;
    }

    // Smooth constellation silk arc opacity
    this.arcOpacity += (this.arcTargetOpacity - this.arcOpacity) * (1 - Math.exp(-dt * 8));
    this.arcMat.uniforms.uOpacity.value = this.arcOpacity;
    this.arcMat.uniforms.uTime.value = t;

    // Celebratory star-awakening golden burst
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

    // 2) Silky critically-damped 3D Spring Camera
    const c = this.camState;
    if (ts - this.lastInteract > 2200 && this.focusIdx < 0) {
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

    this.kanjiMat.uniforms.uTime.value = t;
    this.starfieldMat.uniforms.uTime.value = t;
    this.starfield.rotation.y = t * 0.008;

    this.composer.render();
  }

  destroy() {
    this.alive = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this._onResize);
    this.clearArcs();
    this.atlasTex?.dispose?.();
    this.nebulaTex?.dispose?.();
    this.renderer?.dispose?.();
  }
}
