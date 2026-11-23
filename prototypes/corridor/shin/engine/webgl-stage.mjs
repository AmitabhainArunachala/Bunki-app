// BUNKI · 深 (SHIN) — WebGL2 (GLSL ES 3.00) Dual-Pipeline Real-Time Graphics Engine
// 1) BackdropStageGL: Sunlit Washi Paper <-> Organic fBM Sumi-Ink Plunge <->
//    2.5D Parallax Occlusion & Normal-Map Relit Compound Bridge (組織) <->
//    Blue-Hour Sanctuary + Volumetric Piercing Cyan Sound Beam.
// 2) KanjiReliefGL: Real-Time 3-Light PBR Relighting + 2.5D Depth Parallax on
//    Headless Blender 5.1 Baked 3D KanjiVG Reliefs (albedo + 3D normal + 3D depth)
//    with Glowing Volumetric Cyan Cavity Recess when the 3D radical is pulled open!

const QUAD_VS = `#version 300 es
precision highp float;
const vec2 POS[4] = vec2[4](
  vec2(-1.0, -1.0),
  vec2( 1.0, -1.0),
  vec2(-1.0,  1.0),
  vec2( 1.0,  1.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

// =========================================================================
// PASS 1: FULL-SCREEN OPTICAL INK DISSOLVE + 2.5D COMPOUND BRIDGE + SANCTUARY
// =========================================================================
const BACKDROP_FS = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPointer;       // normalized [0..1]
uniform vec2 uPlungeOrigin;  // screen [0..1] of tapped kanji
uniform float uNight;        // 0.0 = sunlit washi paper, 1.0 = deep blue-hour obsidian
uniform float uBridgeMix;    // 0..1 blend of 2.5D relit soshiki-bridge compound scene
uniform float uSanctuaryMix; // 0..1 blend of blue-hour harbor sanctuary
uniform float uBeam;         // 0..1 volumetric piercing cyan sound beam
uniform float uBeamY;        // normalized Y of cyan sound beam
uniform vec3 uAccentRgb;     // canonical radical DNA color

uniform sampler2D uBridgeArt;
uniform sampler2D uBridgeDepth;
uniform sampler2D uBridgeNormal;
uniform sampler2D uSanctuaryArt;
uniform float uHasBridgeTex;
uniform float uHasSanctuaryTex;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.04 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return v;
}

// Aspect-preserving cover UV helper (16:9 image onto arbitrary screen aspect)
vec2 coverUv(vec2 uv, float imgAspect) {
  float screenAspect = uRes.x / max(uRes.y, 1.0);
  vec2 c = uv - 0.5;
  if (screenAspect > imgAspect) {
    c.y *= imgAspect / screenAspect;
  } else {
    c.x *= screenAspect / imgAspect;
  }
  return c + 0.5;
}

vec3 sampleWashiPaper(vec2 uv) {
  // Warm Japanese handmade washi paper + subtle top indigo 藍 horizon wash
  vec3 cream = vec3(0.955, 0.938, 0.896);
  vec3 warmEdge = vec3(0.912, 0.888, 0.832);
  float vig = smoothstep(0.95, 0.15, length((uv - 0.5) * vec2(1.1, 1.0)));
  vec3 col = mix(warmEdge, cream, vig);

  // Delicate horizontal washi fiber grain
  float fiber = noise(uv * vec2(260.0, 48.0)) * 0.55 + noise(uv * vec2(44.0, 220.0)) * 0.45;
  col += (fiber - 0.5) * 0.024;

  // Top Nihonga 藍 (ai-indigo) watercolor horizon mist
  float topMist = smoothstep(0.68, 1.04, uv.y + (fbm(uv * vec2(4.0, 2.5)) - 0.5) * 0.14);
  vec3 aiIndigo = vec3(0.11, 0.25, 0.37);
  col = mix(col, mix(col, aiIndigo, 0.42), topMist * 0.72);
  return col;
}

vec3 sampleBridge25D(vec2 uv) {
  if (uHasBridgeTex < 0.5) return vec3(0.025, 0.04, 0.075);

  vec2 baseUv = coverUv(vec2(uv.x, 1.0 - uv.y), 16.0 / 9.0);
  vec2 parallaxDir = (uPointer - 0.5) * vec2(0.036, -0.028);

  // 10-step Parallax Occlusion Mapping (POM) driven by semantic 2.5D depth map!
  float layerDepth = 1.0 / 10.0;
  float curLayer = 0.0;
  vec2 deltaUv = parallaxDir / 10.0;
  vec2 curUv = clamp(baseUv - parallaxDir * 0.42, 0.004, 0.996);
  float curDepthMap = 1.0 - texture(uBridgeDepth, curUv).r;

  for (int i = 0; i < 10; i++) {
    if (curLayer >= curDepthMap) break;
    curUv = clamp(curUv + deltaUv, 0.004, 0.996);
    curDepthMap = 1.0 - texture(uBridgeDepth, curUv).r;
    curLayer += layerDepth;
  }

  vec3 albedo = texture(uBridgeArt, curUv).rgb;
  vec3 N = normalize(texture(uBridgeNormal, curUv).rgb * 2.0 - 1.0);
  float depth = texture(uBridgeDepth, curUv).r;

  // Dynamic 3D pointer lantern light + cyan horizon fill + crimson silk specular!
  vec3 fragPos = vec3(uv, depth * 0.35);
  vec3 lightPos = vec3(uPointer.x, uPointer.y, 0.62);
  vec3 L = normalize(lightPos - fragPos);
  vec3 V = normalize(vec3(0.5, 0.5, 1.0) - fragPos);
  vec3 H = normalize(L + V);

  float dist = length(lightPos.xy - uv);
  float atten = 1.0 / (1.0 + dist * dist * 3.8);
  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, H), 0.0), 28.0);

  // Detect crimson silk pixels so they catch electric scarlet sheen when lit!
  float crimsonMask = clamp((albedo.r - max(albedo.g, albedo.b)) * 3.0, 0.0, 1.0);
  vec3 warmLight = vec3(1.0, 0.84, 0.62) * (diff * 0.42 + spec * 0.45) * atten;
  vec3 silkSheen = vec3(1.0, 0.22, 0.16) * (0.20 + spec * 0.85 * atten + 0.10 * sin(uTime * 2.2 + uv.x * 8.0)) * crimsonMask;

  // Preserve velvety batch-r5 dark shadows (blackPoint ~0.03)
  vec3 lit = albedo * (0.78 + warmLight * 0.9) + warmLight * 0.18 + silkSheen * 0.45;
  return lit;
}

vec3 sampleSanctuary(vec2 uv) {
  vec3 abyss = vec3(0.020, 0.034, 0.068);
  if (uHasSanctuaryTex < 0.5) return abyss;

  vec2 pShift = (uPointer - 0.5) * vec2(-0.018, 0.012);
  vec2 texUv = clamp(coverUv(vec2(uv.x, 1.0 - uv.y) + pShift, 16.0 / 9.0), 0.002, 0.998);
  vec3 img = texture(uSanctuaryArt, texUv).rgb;
  // Deepen zenith so foreground 3D Blender monuments command absolute contrast
  float zenith = smoothstep(0.28, 0.88, uv.y);
  vec3 col = mix(img * 0.88, abyss, zenith * 0.64);
  return col;
}

void main() {
  vec2 uv = vUv;

  // 1) Sunlit handmade washi paper (Gear 1 surface)
  vec3 dayCol = sampleWashiPaper(uv);

  // 2) Deep velvety batch-r5 blue-hour night world (Gear 2 depth)
  vec3 nightBase = vec3(0.020, 0.032, 0.064);
  vec3 sanctuaryCol = sampleSanctuary(uv);
  vec3 bridgeCol = sampleBridge25D(uv);

  vec3 nightCol = mix(nightBase, sanctuaryCol, uSanctuaryMix);
  nightCol = mix(nightCol, bridgeCol, uBridgeMix);

  // Subtle volumetric piercing cyan sound beam across Avenue / 3D Relief
  if (uBeam > 0.005) {
    float dy = abs(uv.y - uBeamY);
    float wave = sin(uv.x * 6.5 - uTime * 2.4) * 0.007;
    float dyW = abs((uv.y + wave) - uBeamY);
    float core = exp(-dyW * 150.0) * 1.15;
    float halo = exp(-dy * 18.0) * 0.34;
    float pulse = 0.86 + 0.14 * sin(uTime * 1.9 + uv.x * 3.5);
    vec3 cyan = vec3(0.26, 0.90, 1.0);
    nightCol += cyan * (core + halo) * pulse * uBeam;
  }

  // Gentle interactive atmospheric breath light in night world
  float pDist = length((uv - uPointer) * vec2(uRes.x / max(uRes.y, 1.0), 1.0));
  nightCol += mix(vec3(0.22, 0.72, 0.96), uAccentRgb, 0.35) * exp(-pDist * 3.4) * 0.075 * uNight;

  // 3) Organic sumi-ink plunge bloom from exact tapped word origin (100% spotless washi when uNight == 0!)
  float aspect = uRes.x / max(uRes.y, 1.0);
  float distFromOrigin = length((uv - uPlungeOrigin) * vec2(aspect, 1.0));
  float inkNoise = fbm(uv * 5.2 + vec2(uTime * 0.04, -uTime * 0.03));
  float maxR = 1.72;
  float frontier = uNight * (maxR + 0.56) - 0.24 - (distFromOrigin + (inkNoise - 0.5) * 0.28);
  float inkMask = smoothstep(-0.18, 0.22, frontier) * smoothstep(0.0, 0.06, uNight);

  // Warm charcoal-indigo ink ring right at the advancing wet edge!
  float wetRim = smoothstep(0.24, 0.0, abs(frontier)) * sin(clamp(uNight, 0.0, 1.0) * 3.14159);
  vec3 col = mix(dayCol, nightCol, inkMask);
  col = mix(col, vec3(0.05, 0.10, 0.18), wetRim * 0.52);

  // Ultra-fine film grain + subtle blue-hour vignette
  float grain = (hash(uv * uRes + fract(uTime) * 31.7) - 0.5) * 0.018;
  float edgeVig = smoothstep(1.18, 0.32, length((uv - 0.5) * vec2(1.1, 1.05)));
  col *= mix(1.0, 0.62 + 0.38 * edgeVig, inkMask);
  col += grain;

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

// =========================================================================
// PASS 2: REAL BLENDER-BAKED 3D ARCHITECTURAL KANJI PBR RELIGHTING SHADER
// =========================================================================
const KANJI3D_FS = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform float uTime;
uniform vec2 uPointer;       // local normalized [0..1] light & parallax cursor
uniform vec2 uRadOffset;     // UV offset when dragging 3D radical outward!
uniform float uPull;         // 0..1 unravel amount (illuminates glowing cyan cavity!)
uniform float uBeam;         // 0..1 piercing cyan sound beam lighting
uniform float uSealed;       // 0..1 warm gold mastery sheen
uniform vec3 uRadAccent;     // canonical radical DNA color
uniform float uHideRadical;  // 1.0 during Step 1 build probe (shows glowing hollow cavity!)

uniform sampler2D uSpineAlbedo;
uniform sampler2D uSpineNormal;
uniform sampler2D uSpineDepth;
uniform sampler2D uRadAlbedo;
uniform sampler2D uRadNormal;
uniform sampler2D uRadDepth;

vec3 relightLayer(vec3 albedo, vec3 rawN, float depth, vec2 uv, bool isRadical) {
  vec3 N = normalize(rawN * 2.0 - 1.0);
  // Flip Y normal to match screen-space Y-up conventions
  N = normalize(vec3(N.x, -N.y, max(0.08, N.z)));

  vec3 pos = vec3(uv, depth * 0.32);
  vec3 V = normalize(vec3(0.5, 0.5, 1.25) - pos);

  // Light 1: Interactive warm lantern light following finger/mouse in 3D
  vec3 L1Pos = vec3(uPointer.x, 1.0 - uPointer.y, 0.68);
  vec3 L1 = normalize(L1Pos - pos);
  vec3 H1 = normalize(L1 + V);
  float d1 = length(L1Pos.xy - uv);
  float att1 = 1.0 / (1.0 + d1 * d1 * 2.8);
  float diff1 = max(dot(N, L1), 0.0);
  float spec1 = pow(max(dot(N, H1), 0.0), isRadical ? 34.0 : 48.0);

  // Light 2: Piercing Cyan Sound-Beam directional rim light from right/center
  vec3 L2 = normalize(vec3(0.85, 0.12 * sin(uTime * 1.4), 0.55));
  vec3 H2 = normalize(L2 + V);
  float diff2 = max(dot(N, L2), 0.0);
  float spec2 = pow(max(dot(N, H2), 0.0), 38.0);
  float beamBoost = (0.35 + 0.85 * uBeam) * (isRadical ? 0.45 : 1.0);

  // Light 3: Glowing cyan hollow cavity bounce light when pulled open!
  vec3 L3 = normalize(vec3(0.32, 0.50, 0.25) - pos);
  float cavBounce = max(dot(N, L3), 0.0) * (uPull * 0.85 + uHideRadical * 0.55);

  // Fresnel rim outline for razor-sharp figure-ground separation over dark twilight
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.6);

  vec3 base = albedo * 1.18;
  vec3 col = base * (0.48 + diff1 * 0.82 * att1 + diff2 * 0.38 * beamBoost);
  // Specular highlights
  vec3 specTint = isRadical ? mix(vec3(1.0, 0.94, 0.88), uRadAccent, 0.35) : vec3(0.55, 0.94, 1.0);
  col += specTint * spec1 * (isRadical ? 0.78 : 0.92) * att1;
  col += vec3(0.30, 0.91, 1.0) * spec2 * 0.55 * beamBoost;

  // Fresnel architectural edge glow
  vec3 rimCol = isRadical ? mix(uRadAccent, vec3(1.0, 0.88, 0.82), 0.25) : mix(vec3(0.28, 0.88, 1.0), vec3(0.95, 0.78, 0.42), uSealed);
  col += rimCol * fresnel * (isRadical ? 0.58 : 0.62);

  // Cavity cyan bounce
  col += vec3(0.26, 0.92, 1.0) * cavBounce * 0.32;

  return col;
}

void main() {
  // Flip V because HTML images upload top-down while GL quad vUv is bottom-up
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 pShift = (uPointer - 0.5) * vec2(0.022, 0.022);
  // Subtle reciprocal recoil on spine (+X) so radical (-X) parts wide open with ZERO left-edge clipping!
  vec2 spineShift = vec2(uPull * 0.072, 0.0);

  // --- 1) GLOWING CYAN HOLLOW CAVITY RECESS ("its place, kept open") ---
  float cavVis = max(smoothstep(0.04, 0.22, uPull), uHideRadical);
  vec4 cavityCol = vec4(0.0);
  if (cavVis > 0.01) {
    vec2 cUv = uv - spineShift + pShift * 0.45;
    float cAlpha = texture(uRadAlbedo, clamp(cUv, 0.0, 1.0)).a;
    // Soft luminous halo around exact KanjiVG radical footprint
    float halo = 0.0;
    float r = 0.0085;
    halo += texture(uRadAlbedo, clamp(cUv + vec2( r,  0.0), 0.0, 1.0)).a;
    halo += texture(uRadAlbedo, clamp(cUv + vec2(-r,  0.0), 0.0, 1.0)).a;
    halo += texture(uRadAlbedo, clamp(cUv + vec2(0.0,  r), 0.0, 1.0)).a;
    halo += texture(uRadAlbedo, clamp(cUv + vec2(0.0, -r), 0.0, 1.0)).a;
    halo += texture(uRadAlbedo, clamp(cUv + vec2( r,  r) * 0.7, 0.0, 1.0)).a;
    halo += texture(uRadAlbedo, clamp(cUv + vec2(-r, -r) * 0.7, 0.0, 1.0)).a;
    halo *= (1.0 / 6.0);

    float edgeRing = clamp(halo - cAlpha * 0.58, 0.0, 1.0);
    float pulse = 0.85 + 0.15 * sin(uTime * 3.1 + uv.y * 12.0);
    vec3 cyanGlow = vec3(0.26, 0.92, 1.0) * (edgeRing * 1.85 + cAlpha * 0.34) * pulse;
    cavityCol = vec4(cyanGlow, clamp((halo * 0.78 + cAlpha * 0.32) * cavVis, 0.0, 0.92));
  }

  // --- 2) BLENDER-BAKED 3D ARCHITECTURAL SPINE (戠 / 且) ---
  vec2 sBaseUv = uv - spineShift;
  float sDepthRough = texture(uSpineDepth, clamp(sBaseUv, 0.0, 1.0)).r;
  vec2 sUv = sBaseUv - pShift * (0.35 + sDepthRough * 0.75);
  bool sInBounds = (sUv.x >= 0.0 && sUv.x <= 1.0 && sUv.y >= 0.0 && sUv.y <= 1.0);
  vec4 sAlb = sInBounds ? texture(uSpineAlbedo, sUv) : vec4(0.0);
  vec4 sNrm = sInBounds ? texture(uSpineNormal, sUv) : vec4(0.5, 0.5, 1.0, 1.0);
  float sDep = sInBounds ? texture(uSpineDepth, sUv).r : 0.0;

  // Soft dark obsidian drop shadow under spine
  float sShadow = sInBounds ? texture(uSpineAlbedo, clamp(sUv - vec2(0.012, 0.014), 0.0, 1.0)).a * 0.58 : 0.0;
  vec3 sLit = relightLayer(sAlb.rgb, sNrm.rgb, sDep, sUv, false);

  // --- 3) BLENDER-BAKED 3D SCULPTED RADICAL (糸 / 言 / 耳), DRAGGABLE IN REAL TIME! ---
  vec4 rOut = vec4(0.0);
  float rShadow = 0.0;
  if (uHideRadical < 0.99) {
    vec2 rBaseUv = uv - uRadOffset;
    float rDepthRough = texture(uRadDepth, clamp(rBaseUv, 0.0, 1.0)).r;
    vec2 rUv = rBaseUv - pShift * (0.55 + rDepthRough * 1.15);

    bool inBounds = (rUv.x >= 0.0 && rUv.x <= 1.0 && rUv.y >= 0.0 && rUv.y <= 1.0);
    if (inBounds) {
      vec4 rAlb = texture(uRadAlbedo, rUv);
      vec4 rNrm = texture(uRadNormal, rUv);
      float rDep = texture(uRadDepth, rUv).r;
      vec3 rLit = relightLayer(rAlb.rgb, rNrm.rgb, rDep, rUv, true);
      float rAlpha = rAlb.a * (1.0 - uHideRadical);
      rOut = vec4(rLit, rAlpha);
    }
    vec2 rsUv = rBaseUv - vec2(0.015 + uPull * 0.012, 0.018 + uPull * 0.010);
    if (rsUv.x >= 0.0 && rsUv.x <= 1.0 && rsUv.y >= 0.0 && rsUv.y <= 1.0) {
      rShadow = texture(uRadAlbedo, rsUv).a * 0.55 * (1.0 - uHideRadical);
    }
  }

  // --- COMPOSITE BACK-TO-FRONT (Pre-multiplied alpha clean output!) ---
  vec3 outRgb = vec3(0.0);
  float outA = 0.0;

  // Spine drop shadow
  outA = sShadow;
  // Cavity glow
  outRgb = mix(outRgb, cavityCol.rgb, cavityCol.a);
  outA = max(outA, cavityCol.a);
  // Spine 3D layer
  outRgb = mix(outRgb, sLit, sAlb.a);
  outA = max(outA, sAlb.a);
  // Radical cast shadow over spine
  outRgb *= (1.0 - rShadow * 0.55);
  outA = max(outA, rShadow);
  // Foreground 3D Radical relief
  outRgb = mix(outRgb, rOut.rgb, rOut.a);
  outA = max(outA, rOut.a);

  fragColor = vec4(outRgb, outA);
}
`;

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`Shader compile error: ${log}`);
  }
  return sh;
}

function createProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(`Program link error: ${gl.getProgramInfoLog(prog)}`);
  }
  return prog;
}

function createPlaceholderTexture(gl, rgba = [0, 0, 0, 0]) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

function loadTexture(gl, url) {
  const tex = createPlaceholderTexture(gl, [0, 0, 0, 0]);
  let loaded = false;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  const ready = new Promise((resolve) => {
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      loaded = true;
      resolve(true);
    };
    img.onerror = () => resolve(false);
  });
  img.src = url;
  return { tex, isLoaded: () => loaded, ready };
}

export class BackdropStageGL {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    this.ok = Boolean(this.gl);
    if (!this.ok) return;

    const gl = this.gl;
    this.prog = createProgram(gl, QUAD_VS, BACKDROP_FS);
    this.vao = gl.createVertexArray();
    this.u = {
      res: gl.getUniformLocation(this.prog, 'uRes'),
      time: gl.getUniformLocation(this.prog, 'uTime'),
      pointer: gl.getUniformLocation(this.prog, 'uPointer'),
      plungeOrigin: gl.getUniformLocation(this.prog, 'uPlungeOrigin'),
      night: gl.getUniformLocation(this.prog, 'uNight'),
      bridgeMix: gl.getUniformLocation(this.prog, 'uBridgeMix'),
      sanctuaryMix: gl.getUniformLocation(this.prog, 'uSanctuaryMix'),
      beam: gl.getUniformLocation(this.prog, 'uBeam'),
      beamY: gl.getUniformLocation(this.prog, 'uBeamY'),
      accentRgb: gl.getUniformLocation(this.prog, 'uAccentRgb'),
      bridgeArt: gl.getUniformLocation(this.prog, 'uBridgeArt'),
      bridgeDepth: gl.getUniformLocation(this.prog, 'uBridgeDepth'),
      bridgeNormal: gl.getUniformLocation(this.prog, 'uBridgeNormal'),
      sanctuaryArt: gl.getUniformLocation(this.prog, 'uSanctuaryArt'),
      hasBridgeTex: gl.getUniformLocation(this.prog, 'uHasBridgeTex'),
      hasSanctuaryTex: gl.getUniformLocation(this.prog, 'uHasSanctuaryTex'),
    };

    this.texCache = new Map();
    this.bridgeSet = {
      art: this._getTex('./assets/art/soshiki-bridge.jpg'),
      depth: this._getTex('./assets/art/soshiki-bridge-depth.png'),
      normal: this._getTex('./assets/art/soshiki-bridge-normal.png'),
    };
    this.sanctuaryTex = this._getTex('./assets/art/blue-hour-sanctuary.jpg');
    this.resize();
  }

  _getTex(url) {
    if (!this.texCache.has(url)) {
      this.texCache.set(url, loadTexture(this.gl, url));
    }
    return this.texCache.get(url);
  }

  setBridgeArt(artUrl, depthUrl, normalUrl) {
    if (!this.ok) return;
    this.bridgeSet = {
      art: this._getTex(artUrl),
      depth: this._getTex(depthUrl),
      normal: this._getTex(normalUrl),
    };
  }

  resize() {
    if (!this.ok) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.gl.viewport(0, 0, w, h);
    }
  }

  render(state) {
    if (!this.ok) return;
    const gl = this.gl;
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);

    gl.uniform2f(this.u.res, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.u.time, state.time);
    gl.uniform2f(this.u.pointer, state.pointerX, 1.0 - state.pointerY);
    gl.uniform2f(this.u.plungeOrigin, state.plungeX, 1.0 - state.plungeY);
    gl.uniform1f(this.u.night, state.night);
    gl.uniform1f(this.u.bridgeMix, state.bridgeMix);
    gl.uniform1f(this.u.sanctuaryMix, state.sanctuaryMix);
    gl.uniform1f(this.u.beam, state.beam);
    gl.uniform1f(this.u.beamY, state.beamY);
    gl.uniform3fv(this.u.accentRgb, state.accentRgb);

    const bReady =
      this.bridgeSet.art.isLoaded() &&
      this.bridgeSet.depth.isLoaded() &&
      this.bridgeSet.normal.isLoaded();
    gl.uniform1f(this.u.hasBridgeTex, bReady ? 1.0 : 0.0);
    gl.uniform1f(this.u.hasSanctuaryTex, this.sanctuaryTex.isLoaded() ? 1.0 : 0.0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.bridgeSet.art.tex);
    gl.uniform1i(this.u.bridgeArt, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.bridgeSet.depth.tex);
    gl.uniform1i(this.u.bridgeDepth, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.bridgeSet.normal.tex);
    gl.uniform1i(this.u.bridgeNormal, 2);

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.sanctuaryTex.tex);
    gl.uniform1i(this.u.sanctuaryArt, 3);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

export class KanjiReliefGL {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: false,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.ok = Boolean(this.gl);
    if (!this.ok) return;

    const gl = this.gl;
    this.prog = createProgram(gl, QUAD_VS, KANJI3D_FS);
    this.vao = gl.createVertexArray();
    this.u = {
      time: gl.getUniformLocation(this.prog, 'uTime'),
      pointer: gl.getUniformLocation(this.prog, 'uPointer'),
      radOffset: gl.getUniformLocation(this.prog, 'uRadOffset'),
      pull: gl.getUniformLocation(this.prog, 'uPull'),
      beam: gl.getUniformLocation(this.prog, 'uBeam'),
      sealed: gl.getUniformLocation(this.prog, 'uSealed'),
      radAccent: gl.getUniformLocation(this.prog, 'uRadAccent'),
      hideRadical: gl.getUniformLocation(this.prog, 'uHideRadical'),
      spineAlbedo: gl.getUniformLocation(this.prog, 'uSpineAlbedo'),
      spineNormal: gl.getUniformLocation(this.prog, 'uSpineNormal'),
      spineDepth: gl.getUniformLocation(this.prog, 'uSpineDepth'),
      radAlbedo: gl.getUniformLocation(this.prog, 'uRadAlbedo'),
      radNormal: gl.getUniformLocation(this.prog, 'uRadNormal'),
      radDepth: gl.getUniformLocation(this.prog, 'uRadDepth'),
    };

    this.packs = new Map();
    this.activeSlug = 'ori';
    this.preloadSlugs(['ori', 'shoku', 'shiki', 'kumi']);
    this.resize();
  }

  preloadSlugs(slugs) {
    if (!this.ok) return;
    for (const slug of slugs) {
      if (this.packs.has(slug)) continue;
      const base = `./assets/kanji3d/${slug}`;
      this.packs.set(slug, {
        spineAlbedo: loadTexture(this.gl, `${base}_spine_albedo.png`),
        spineNormal: loadTexture(this.gl, `${base}_spine_normal.png`),
        spineDepth: loadTexture(this.gl, `${base}_spine_depth.png`),
        radAlbedo: loadTexture(this.gl, `${base}_rad_albedo.png`),
        radNormal: loadTexture(this.gl, `${base}_rad_normal.png`),
        radDepth: loadTexture(this.gl, `${base}_rad_depth.png`),
      });
    }
  }

  setSlug(slug) {
    this.activeSlug = slug;
    if (!this.packs.has(slug)) this.preloadSlugs([slug]);
  }

  resize() {
    if (!this.ok) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.gl.viewport(0, 0, w, h);
    }
  }

  render(state) {
    if (!this.ok) return;
    const pack = this.packs.get(this.activeSlug);
    if (!pack) return;
    const gl = this.gl;

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);

    gl.uniform1f(this.u.time, state.time);
    gl.uniform2f(this.u.pointer, state.pointerX, state.pointerY);
    gl.uniform2f(this.u.radOffset, state.radOffsetX, state.radOffsetY);
    gl.uniform1f(this.u.pull, state.pull);
    gl.uniform1f(this.u.beam, state.beam);
    gl.uniform1f(this.u.sealed, state.sealed);
    gl.uniform3fv(this.u.radAccent, state.radAccent);
    gl.uniform1f(this.u.hideRadical, state.hideRadical ? 1.0 : 0.0);

    const binds = [
      [0, pack.spineAlbedo.tex, this.u.spineAlbedo],
      [1, pack.spineNormal.tex, this.u.spineNormal],
      [2, pack.spineDepth.tex, this.u.spineDepth],
      [3, pack.radAlbedo.tex, this.u.radAlbedo],
      [4, pack.radNormal.tex, this.u.radNormal],
      [5, pack.radDepth.tex, this.u.radDepth],
    ];
    for (const [unit, tex, loc] of binds) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(loc, unit);
    }

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
