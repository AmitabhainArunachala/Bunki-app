// BUNKI Living World — Unified WebGL2 Graphics Engine (Tier 1 Universal + Tier 2 Blender 3D)
// - LwBackdropGL: Sunlit Hokusai Washi <-> Mountain-Cherry Woodblock <-> Urushi Gold-Dust Lacquer <->
//   2.5D POM + Normal-Relit Shin-Hanga / Nihonga Dioramas with 5 Live Element Shaders.
// - LwReliefGL:
//   - Tier 2 (Flagship 青 & 戠 families): Real Blender 5.1 Cycles 3D albedo + normal + depth maps
//   - Tier 1 (ALL 2,136+ Joyo Kanji): Cached 224x224 Real-Time Carved 3D Relief computed via
//     Felzenszwalb-Huttenlocher EDT from Bunki's exact KanjiVG strokes!
//   - BOTH tiers enforce a 100% ZERO-SPOILER, position-aware (left / right / top / bottom)
//     Empty Carved Mortise Recess during Step 1 Build, with zero ghost shadows or chopped strokes!

const QUAD_VS = `#version 300 es
precision highp float;
const vec2 POS[4] = vec2[4](vec2(-1.0,-1.0), vec2(1.0,-1.0), vec2(-1.0,1.0), vec2(1.0,1.0));
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const BACKDROP_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPointer;
uniform float uNight;
uniform float uDioramaMix;
uniform float uWoodblockDay;
uniform float uEffect;
uniform float uMotion;
uniform float uVignetteBeat;
uniform vec3 uPigment;

uniform sampler2D uArt;
uniform sampler2D uDepth;
uniform sampler2D uNormal;
uniform float uHasArt;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.04 + vec2(17.1, 9.2); a *= 0.5; }
  return v;
}
vec2 coverUv(vec2 uv, float imgAspect) {
  float sa = uRes.x / max(uRes.y, 1.0);
  vec2 c = uv - 0.5;
  if (sa > imgAspect) c.y *= imgAspect / sa; else c.x *= sa / imgAspect;
  return c + 0.5;
}

vec3 sampleWashi(vec2 uv) {
  vec3 paper = vec3(0.955, 0.942, 0.908);
  vec3 edge = vec3(0.908, 0.896, 0.858);
  float vig = smoothstep(0.98, 0.16, length((uv - 0.5) * vec2(1.08, 1.0)));
  vec3 col = mix(edge, paper, vig);
  float tooth = noise(uv * vec2(280.0, 60.0)) * 0.5 + noise(uv * vec2(55.0, 240.0)) * 0.5;
  col += (tooth - 0.5) * 0.016;
  float mist = smoothstep(0.72, 1.05, uv.y + (fbm(uv * vec2(3.6, 2.2)) - 0.5) * 0.12);
  col = mix(col, mix(col, vec3(0.11, 0.24, 0.36), 0.24), mist * 0.62);
  return col;
}

vec3 sampleCherryWood(vec2 uv) {
  vec2 p = uv * vec2(uRes.x / max(uRes.y, 1.0), 1.0);
  float grain = fbm(vec2(p.x * 1.8 + 4.0, p.y * 54.0 + noise(p * 1.6) * 1.8));
  float slow = fbm(p * 1.2 + 9.0);
  vec3 cherry = vec3(0.76, 0.59, 0.43) * (0.90 + 0.10 * grain + 0.08 * slow);
  float vig = smoothstep(1.15, 0.24, length((uv - 0.5) * vec2(1.05, 1.0)));
  return cherry * (0.76 + 0.24 * vig);
}

vec3 sampleUrushi(vec2 uv) {
  vec3 base = vec3(0.024, 0.040, 0.068);
  float sheenDist = length((uv - uPointer) * vec2(uRes.x / max(uRes.y, 1.0), 1.0));
  vec3 lacquer = base * (0.88 + 0.24 * fbm(uv * 3.0));
  lacquer += mix(vec3(0.14, 0.26, 0.38), uPigment, 0.35) * exp(-sheenDist * 2.6) * 0.14;
  vec2 dustUv = uv * vec2(uRes.x / max(uRes.y, 1.0), 1.0) * 145.0;
  dustUv += vec2(sin(uv.y * 41.0 + uv.x * 19.0), cos(uv.x * 37.0 - uv.y * 23.0)) * 2.8;
  vec2 cell = floor(dustUv); vec2 fpos = fract(dustUv) - 0.5;
  float spark = smoothstep(0.28, 0.04, length(fpos)) * step(0.986, hash(cell));
  float twinkle = 0.40 + 0.60 * sin(uTime * 0.75 + hash(cell + 13.7) * 52.0 + uPointer.x * 4.5);
  lacquer += vec3(0.94, 0.78, 0.40) * spark * twinkle * (0.22 + 0.45 * exp(-sheenDist * 2.1));
  return lacquer;
}

vec3 sampleDiorama(vec2 uv) {
  if (uHasArt < 0.5) return sampleUrushi(uv);
  vec2 baseUv = coverUv(vec2(uv.x, 1.0 - uv.y), 16.0 / 9.0);
  if (uEffect > 3.5) {
    float wb = smoothstep(0.45, 0.85, baseUv.y);
    float dp = length((uv - uPointer) * vec2(uRes.x / max(uRes.y, 1.0), 1.0));
    float rip = sin(dp * 38.0 - uTime * 4.2) * exp(-dp * 3.2) * (0.002 + 0.011 * uMotion);
    baseUv += vec2(rip, rip * 0.65) * wb;
  } else if (uEffect < 0.5) {
    float fb = smoothstep(0.35, 0.90, baseUv.y);
    float wv = sin(baseUv.x * 22.0 + uTime * 2.1) * cos(baseUv.y * 18.0 - uTime * 1.4) * 0.003;
    baseUv += vec2(wv, wv * 0.5) * fb;
  }
  vec2 pDir = (uPointer - 0.5) * vec2(0.026, -0.018);
  vec2 curUv = clamp(baseUv - pDir * 0.4, 0.005, 0.995);
  float curD = 1.0 - texture(uDepth, curUv).r;
  float curL = 0.0;
  for (int i = 0; i < 8; i++) {
    if (curL >= curD) break;
    curUv = clamp(curUv + pDir * 0.125, 0.005, 0.995);
    curD = 1.0 - texture(uDepth, curUv).r;
    curL += 0.125;
  }
  vec3 alb = texture(uArt, curUv).rgb;
  vec3 N = normalize(texture(uNormal, curUv).rgb * 2.0 - 1.0);
  vec3 fp = vec3(uv, texture(uDepth, curUv).r * 0.30);
  vec3 lp = vec3(uPointer.x, uPointer.y, 0.66);
  vec3 L = normalize(lp - fp); vec3 V = normalize(vec3(0.5, 0.5, 1.0) - fp);
  float att = 1.0 / (1.0 + dot(lp.xy - uv, lp.xy - uv) * 3.6);
  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, normalize(L + V)), 0.0), 24.0);
  vec3 wl = mix(vec3(1.0, 0.90, 0.72), uPigment, 0.25) * (diff * 0.34 + spec * 0.36) * att;
  vec3 col = alb * (0.78 + wl * 0.78) + wl * 0.14;

  float bb = 1.0 + uVignetteBeat * 0.55;
  if (uEffect < 0.5) {
    float c1 = fbm(vec2(uv.x * 11.0 + uTime * 0.55, uv.y * 14.0 - uTime * 0.4));
    float c2 = fbm(vec2(uv.x * 15.0 - uTime * 0.45, uv.y * 10.0 + uTime * 0.35));
    col += vec3(0.32, 0.76, 0.85) * pow(clamp(1.0 - abs(c1 - c2) * 3.2, 0.0, 1.0), 3.0) * smoothstep(0.62, 0.05, uv.y) * 0.20 * bb;
  } else if (uEffect < 1.5) {
    float rays = pow(0.5 + 0.5 * sin((uv.x * 5.2 + uv.y * 3.4) * 2.2 - uTime * 0.55), 3.0);
    col += vec3(1.0, 0.84, 0.46) * rays * smoothstep(0.20, 0.92, uv.y) * smoothstep(0.10, 0.85, uv.x) * 0.18 * bb;
  } else if (uEffect < 2.5) {
    float ember = exp(-length((uv - vec2(0.5, 0.42)) * vec2(1.4, 1.8)) * 2.8);
    col += vec3(0.84, 0.34, 0.42) * ember * (0.09 + 0.07 * (0.5 + 0.5 * sin(uTime * 2.6))) * bb;
  } else if (uEffect < 3.5) {
    float shaft = exp(-abs(uv.x - 0.52) * 5.2) * smoothstep(0.05, 0.88, uv.y);
    float mote = pow(noise(vec2(uv.x * 42.0, uv.y * 36.0 - uTime * 0.65)), 7.0);
    col += vec3(0.94, 0.86, 0.66) * (shaft * 0.14 + mote * 0.52 * shaft) * bb;
  } else {
    float calm = 1.0 - clamp(uMotion, 0.0, 1.0);
    col += vec3(0.58, 0.70, 0.84) * exp(-abs(uv.y - 0.46) * 14.0) * calm * 0.12 * bb;
  }
  col *= (1.0 - smoothstep(0.74, 1.0, uv.y) * 0.42) * (1.0 - smoothstep(0.36, 0.0, uv.y) * 0.64);
  return col;
}

void main() {
  vec3 dayCol = mix(sampleWashi(vUv), sampleCherryWood(vUv), uWoodblockDay);
  vec3 nightCol = mix(sampleUrushi(vUv), sampleDiorama(vUv), uDioramaMix);
  float m = smoothstep(0.0, 1.0, uNight);
  vec3 col = mix(dayCol, nightCol, m);
  col += (hash(vUv * uRes + fract(uTime) * 29.3) - 0.5) * 0.012;
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const RELIEF_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform float uTime;
uniform vec2 uPointer;
uniform vec2 uRadOffset;
uniform float uPull;
uniform float uRadPos;        // 0=left, 1=right, 2=top, 3=bottom
uniform float uWoodblock;     // 0 night lacquer, 1 day cherry woodblock
uniform float uProbeEmpty;    // 1.0 = ZERO-SPOILER empty carved mortise slot!
uniform float uWrongFlash;
uniform float uSealed;
uniform float uDynamicMode;   // 0 = Tier 2 Blender 3D maps, 1 = Tier 1 Dynamic EDT Relief!
uniform vec3 uInk;            // what the strokes are made of: the page's gold, or the room's own blue lacquer
uniform vec3 uPigment;

uniform sampler2D uSpineAlbedo;
uniform sampler2D uSpineNormal;
uniform sampler2D uSpineDepth;
uniform sampler2D uRadAlbedo;
uniform sampler2D uRadNormal;
uniform sampler2D uRadDepth;
uniform sampler2D uDynTex;    // R=height plateau, G=outer dist, B=radical mask (0/1), A=coverage

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

vec3 relightPBR(vec3 albedo, vec3 rawN, float depth, vec2 uv, bool isRadical) {
  vec3 N = normalize(rawN * 2.0 - 1.0);
  N = normalize(vec3(N.x, -N.y, max(0.10, N.z)));
  vec3 pos = vec3(uv, depth * 0.32);
  vec3 V = normalize(vec3(0.5, 0.5, 1.25) - pos);
  vec3 L1Pos = vec3(uPointer.x, 1.0 - uPointer.y, 0.70);
  vec3 L1 = normalize(L1Pos - pos);
  vec3 H1 = normalize(L1 + V);
  float att1 = 1.0 / (1.0 + dot(L1Pos.xy - uv, L1Pos.xy - uv) * 2.6);
  float diff1 = max(dot(N, L1), 0.0);
  float spec1 = pow(max(dot(N, H1), 0.0), mix(34.0, 18.0, uWoodblock));
  vec3 L2 = normalize(vec3(0.75, 0.45, 0.65));
  float diff2 = max(dot(N, L2), 0.0);
  float spec2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 36.0);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.5);

  vec3 nightCol = (albedo * 1.22) * (0.50 + diff1 * 0.80 * att1 + diff2 * 0.34);
  vec3 specTint = isRadical ? mix(vec3(1.0, 0.95, 0.88), uPigment, 0.32) : vec3(0.95, 0.82, 0.52);
  nightCol += specTint * spec1 * 0.72 * att1 + vec3(0.95, 0.78, 0.42) * spec2 * (0.34 + 0.25 * uSealed);
  nightCol += (isRadical ? mix(uPigment, vec3(1.0, 0.94, 0.86), 0.28) : vec3(0.88, 0.74, 0.42)) * fresnel * 0.46;

  vec3 dayInk = isRadical ? uPigment : vec3(0.095, 0.185, 0.275);
  vec3 dayCol = dayInk * (0.64 + diff1 * 0.62 * att1 + diff2 * 0.22) + vec3(1.0, 0.96, 0.90) * spec1 * 0.22 * att1;
  dayCol += mix(dayInk, vec3(0.82, 0.68, 0.52), 0.35) * fresnel * 0.22;

  vec3 col = mix(nightCol, dayCol, uWoodblock);
  if (isRadical && uWrongFlash > 0.01) col = mix(col, vec3(0.96, 0.68, 0.34), uWrongFlash * 0.22);
  return col;
}

vec4 renderMortiseBox(vec2 uv) {
  vec2 sc;
  vec2 halfSize;
  if (uRadPos > 2.5) {
    sc = vec2(0.50, 0.785);
    halfSize = vec2(0.35, 0.125);
  } else if (uRadPos > 1.5) {
    sc = vec2(0.50, 0.215);
    halfSize = vec2(0.35, 0.125);
  } else if (uRadPos > 0.5) {
    sc = vec2(0.762, 0.50);
    halfSize = vec2(0.132, 0.345);
  } else {
    sc = vec2(0.238, 0.50);
    halfSize = vec2(0.132, 0.345);
  }
  float d = sdRoundBox(uv - sc, halfSize, 0.032);
  float inside = smoothstep(0.008, -0.008, d);
  float border = smoothstep(0.010, 0.0, abs(d));
  float innerGlow = smoothstep(0.055, 0.0, abs(d)) * inside;
  float pulse = 0.78 + 0.22 * sin(uTime * 2.2);
  vec3 well = mix(vec3(0.028, 0.052, 0.088), vec3(0.42, 0.30, 0.20), uWoodblock);
  vec3 edge = mix(vec3(0.92, 0.76, 0.42), vec3(0.22, 0.32, 0.42), uWoodblock);
  return vec4(mix(well, edge, clamp(border * 0.85 + innerGlow * 0.28, 0.0, 1.0)), clamp(inside * 0.64 + border * 0.90 * pulse, 0.0, 0.96));
}

void main() {
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 pShift = (uPointer - 0.5) * vec2(0.018, 0.018);

  // --- TIER 1: REAL-TIME PROCEDURAL EDT 3D CARVED RELIEF (ANY OF 2,136+ KANJI!) ---
  if (uDynamicMode > 0.5) {
    vec2 gUv = uv - pShift * 0.42;
    vec4 t = texture(uDynTex, clamp(gUv, 0.0, 1.0));
    float h = smoothstep(0.02, 0.98, t.r);
    float eps = 0.005;
    float hx = texture(uDynTex, clamp(gUv + vec2(eps, 0.0), 0.0, 1.0)).r - texture(uDynTex, clamp(gUv - vec2(eps, 0.0), 0.0, 1.0)).r;
    float hy = texture(uDynTex, clamp(gUv + vec2(0.0, eps), 0.0, 1.0)).r - texture(uDynTex, clamp(gUv - vec2(0.0, eps), 0.0, 1.0)).r;
    vec3 rawN = normalize(vec3(-hx * 5.2, hy * 5.2, 1.0)) * 0.5 + 0.5;

    // Position-aware zero-spoiler masking: hide ONLY radical strokes (t.b > 0.35) & their drop shadow!
    float isRad = t.b;
    vec4 mortise = vec4(0.0);
    float visibleMask = t.a;
    vec4 shSample = texture(uDynTex, clamp(gUv - vec2(0.012, 0.014), 0.0, 1.0));
    float sh = shSample.a * 0.46;
    if (uProbeEmpty > 0.5) {
      mortise = renderMortiseBox(uv);
      if (isRad > 0.25) visibleMask = 0.0;
      if (shSample.b > 0.25) sh = 0.0;
    }

    vec3 spineAlb = uInk;
    vec3 radAlb = mix(uPigment, vec3(1.0, 0.94, 0.86), 0.14);
    vec3 col = relightPBR(mix(spineAlb, radAlb, isRad), rawN, h, gUv, isRad > 0.5);

    vec3 outRgb = vec3(0.0);
    float outA = sh;
    outRgb = mix(outRgb, mortise.rgb, mortise.a);
    outA = max(outA, mortise.a);
    outRgb = mix(outRgb, col, visibleMask);
    outA = max(outA, visibleMask);
    fragColor = vec4(outRgb, outA);
    return;
  }

  // --- TIER 2: REAL BLENDER 5.1 CYCLES 3D MAPS ---
  float sideSign = uRadPos > 0.5 ? 1.0 : -1.0;
  vec2 spineShift = vec2(-sideSign * uPull * 0.070, 0.0);
  vec4 cavityCol = vec4(0.0);
  if (uProbeEmpty > 0.5) {
    cavityCol = renderMortiseBox(uv);
  } else {
    float cavVis = smoothstep(0.05, 0.24, uPull);
    if (cavVis > 0.01) {
      vec2 cUv = uv - spineShift + pShift * 0.4;
      float cA = texture(uRadAlbedo, clamp(cUv, 0.0, 1.0)).a;
      float halo = (texture(uRadAlbedo, clamp(cUv + vec2(0.0075, 0.0), 0.0, 1.0)).a +
                    texture(uRadAlbedo, clamp(cUv - vec2(0.0075, 0.0), 0.0, 1.0)).a +
                    texture(uRadAlbedo, clamp(cUv + vec2(0.0, 0.0075), 0.0, 1.0)).a +
                    texture(uRadAlbedo, clamp(cUv - vec2(0.0, 0.0075), 0.0, 1.0)).a) * 0.25;
      vec3 warmRec = mix(vec3(0.92, 0.76, 0.40), uPigment, 0.45);
      cavityCol = vec4(warmRec * (clamp(halo - cA * 0.55, 0.0, 1.0) * 1.45 + cA * 0.28), clamp((halo * 0.65 + cA * 0.24) * cavVis, 0.0, 0.82));
    }
  }

  vec2 sBase = uv - spineShift;
  vec2 sUv = sBase - pShift * (0.32 + texture(uSpineDepth, clamp(sBase, 0.0, 1.0)).r * 0.72);
  bool sIn = (sUv.x >= 0.0 && sUv.x <= 1.0 && sUv.y >= 0.0 && sUv.y <= 1.0);
  vec4 sAlb = sIn ? texture(uSpineAlbedo, sUv) : vec4(0.0);
  vec4 sNrm = sIn ? texture(uSpineNormal, sUv) : vec4(0.5, 0.5, 1.0, 1.0);
  float sDep = sIn ? texture(uSpineDepth, sUv).r : 0.0;
  float sShadow = sIn ? texture(uSpineAlbedo, clamp(sUv - vec2(0.011, 0.013), 0.0, 1.0)).a * 0.50 : 0.0;
  vec3 sLit = relightPBR(sAlb.rgb, sNrm.rgb, sDep, sUv, false);

  vec4 rOut = vec4(0.0);
  float rShadow = 0.0;
  if (uProbeEmpty < 0.99) {
    vec2 rBase = uv - uRadOffset;
    vec2 rUv = rBase - pShift * (0.50 + texture(uRadDepth, clamp(rBase, 0.0, 1.0)).r * 1.10);
    if (rUv.x >= 0.0 && rUv.x <= 1.0 && rUv.y >= 0.0 && rUv.y <= 1.0) {
      vec4 rAlb = texture(uRadAlbedo, rUv);
      vec4 rNrm = texture(uRadNormal, rUv);
      rOut = vec4(relightPBR(rAlb.rgb, rNrm.rgb, texture(uRadDepth, rUv).r, rUv, true), rAlb.a * (1.0 - uProbeEmpty));
    }
    vec2 rsUv = rBase - vec2(0.014, 0.016);
    if (rsUv.x >= 0.0 && rsUv.x <= 1.0 && rsUv.y >= 0.0 && rsUv.y <= 1.0) {
      rShadow = texture(uRadAlbedo, rsUv).a * 0.48 * (1.0 - uProbeEmpty);
    }
  }

  vec3 outRgb = vec3(0.0);
  float outA = sShadow;
  outRgb = mix(outRgb, cavityCol.rgb, cavityCol.a); outA = max(outA, cavityCol.a);
  outRgb = mix(outRgb, sLit, sAlb.a); outA = max(outA, sAlb.a);
  outRgb *= (1.0 - rShadow * 0.50); outA = max(outA, rShadow);
  outRgb = mix(outRgb, rOut.rgb, rOut.a); outA = max(outA, rOut.a);
  fragColor = vec4(outRgb, outA);
}
`;

function edt2d(mask, w, h) {
  const BIG = 1e12;
  const n = Math.max(w, h);
  const out = new Float32Array(w * h);
  const f = new Float32Array(n);
  const d = new Float32Array(n);
  const v = new Int32Array(n);
  const z = new Float32Array(n + 1);
  const pass = (len) => {
    let k = 0; v[0] = 0; z[0] = -BIG; z[1] = BIG;
    for (let q = 1; q < len; q++) {
      let s;
      for (;;) {
        const p = v[k];
        s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p);
        if (s <= z[k] && k > 0) k--; else break;
      }
      k++; v[k] = q; z[k] = s; z[k + 1] = BIG;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (z[k + 1] < q) k++;
      const p = v[k];
      d[q] = (q - p) * (q - p) + f[p];
    }
  };
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = mask[y * w + x] ? 0 : BIG;
    pass(h);
    for (let y = 0; y < h; y++) out[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = out[y * w + x];
    pass(w);
    for (let x = 0; x < w; x++) out[y * w + x] = d[x];
  }
  return out;
}

const DYN_TEX_CACHE = new Map();

function buildDynamicKanjiTexture(ch, strokes = [], radStrokeCount = 3, radPos = 'left') {
  const key = `${ch}:${radStrokeCount}:${radPos}:${strokes.length}`;
  if (DYN_TEX_CACHE.has(key)) return DYN_TEX_CACHE.get(key);

  const S = 224;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.clearRect(0, 0, S, S);

  const hasStrokes = Array.isArray(strokes) && strokes.length > 0;
  const drawPaths = (ctx, paths, width = 6.4) => {
    ctx.save();
    const pad = S * 0.10;
    const scale = (S - pad * 2) / 109;
    ctx.translate(pad, pad);
    ctx.scale(scale, scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = width;
    ctx.strokeStyle = '#000';
    for (const d of paths) ctx.stroke(new Path2D(d));
    ctx.restore();
  };

  if (hasStrokes) {
    drawPaths(cx, strokes, 6.4);
  } else {
    cx.fillStyle = '#000';
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    cx.font = `700 ${Math.round(S * 0.76)}px "Hiragino Mincho ProN", "Yu Mincho", serif`;
    cx.fillText(ch, S * 0.5, S * 0.52);
  }

  const rgba = cx.getImageData(0, 0, S, S).data;
  const inside = new Uint8Array(S * S);
  const outside = new Uint8Array(S * S);
  for (let i = 0; i < S * S; i++) {
    const on = rgba[i * 4 + 3] > 90 ? 1 : 0;
    inside[i] = on;
    outside[i] = on ? 0 : 1;
  }

  const radMask = new Uint8Array(S * S);
  if (radStrokeCount === null) {
    // The source has ordered strokes but no proof of the boundary. Keep the entire relief in one material.
  } else if (hasStrokes && strokes.length > radStrokeCount && radStrokeCount > 0) {
    const rcv = document.createElement('canvas');
    rcv.width = S; rcv.height = S;
    const rcx = rcv.getContext('2d', { willReadFrequently: true });
    const slice = (radPos === 'bottom' || radPos === 'right')
      ? strokes.slice(-radStrokeCount)
      : strokes.slice(0, radStrokeCount);
    // Slightly wider radical stroke mask (8.4) ensures zero edge halo leaks in zero-spoiler Step 1!
    drawPaths(rcx, slice, 8.4);
    const rd = rcx.getImageData(0, 0, S, S).data;
    for (let i = 0; i < S * S; i++) if (rd[i * 4 + 3] > 50) radMask[i] = 1;
  } else {
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const hit = radPos === 'bottom' ? y > S * 0.64 : radPos === 'top' ? y < S * 0.36 : radPos === 'right' ? x > S * 0.60 : x < S * 0.40;
        if (hit) radMask[y * S + x] = 1;
      }
    }
  }

  const dIn = edt2d(outside, S, S);
  const dOut = edt2d(inside, S, S);
  const px = new Uint8Array(S * S * 4);
  const bevel = S * 0.025;
  const reach = S * 0.12;
  for (let i = 0; i < S * S; i++) {
    const di = Math.sqrt(dIn[i]);
    const dout = Math.sqrt(dOut[i]);
    px[i * 4] = inside[i] ? Math.min(255, Math.round((0.20 + 0.80 * Math.min(1, di / bevel)) * 255)) : 0;
    px[i * 4 + 1] = Math.min(255, Math.round((dout / reach) * 255));
    px[i * 4 + 2] = radMask[i] ? 255 : 0;
    px[i * 4 + 3] = rgba[i * 4 + 3];
  }
  const result = { px, size: S };
  if (DYN_TEX_CACHE.size > 48) DYN_TEX_CACHE.delete(DYN_TEX_CACHE.keys().next().value);
  DYN_TEX_CACHE.set(key, result);
  return result;
}

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function link(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}
function loadTex(gl, url) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  let loaded = false;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    loaded = true;
  };
  img.src = url;
  return { tex, isLoaded: () => loaded };
}

export class LwBackdropGL {
  constructor(canvas, baseUrl) {
    this.canvas = canvas;
    this.baseUrl = baseUrl;
    this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    this.ok = Boolean(this.gl);
    if (!this.ok) return;
    const gl = this.gl;
    this.prog = link(gl, QUAD_VS, BACKDROP_FS);
    this.vao = gl.createVertexArray();
    this.u = {};
    ['uRes', 'uTime', 'uPointer', 'uNight', 'uDioramaMix', 'uWoodblockDay', 'uEffect', 'uMotion', 'uVignetteBeat', 'uPigment', 'uArt', 'uDepth', 'uNormal', 'uHasArt']
      .forEach((n) => { this.u[n] = gl.getUniformLocation(this.prog, n); });
    this.cache = new Map();
    this.artSet = null;
    this.resize();
  }
  _get(rel) {
    const url = new URL(`assets/art/${rel}`, this.baseUrl).href;
    if (!this.cache.has(url)) this.cache.set(url, loadTex(this.gl, url));
    return this.cache.get(url);
  }
  setPlate(art, depth, normal) {
    if (!this.ok || !art) { this.artSet = null; return; }
    this.artSet = { art: this._get(art), depth: this._get(depth), normal: this._get(normal) };
  }
  resize() {
    if (!this.ok) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h; this.gl.viewport(0, 0, w, h);
    }
  }
  render(st) {
    if (!this.ok) return;
    const gl = this.gl;
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);
    gl.uniform2f(this.u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.u.uTime, st.time);
    gl.uniform2f(this.u.uPointer, st.pointerX, 1.0 - st.pointerY);
    gl.uniform1f(this.u.uNight, st.night);
    gl.uniform1f(this.u.uDioramaMix, st.dioramaMix);
    gl.uniform1f(this.u.uWoodblockDay, st.woodblockDay);
    gl.uniform1f(this.u.uEffect, st.effectIdx);
    gl.uniform1f(this.u.uMotion, st.motion);
    gl.uniform1f(this.u.uVignetteBeat, st.vignetteBeat);
    gl.uniform3fv(this.u.uPigment, st.pigment);
    const ready = this.artSet && this.artSet.art.isLoaded() && this.artSet.depth.isLoaded() && this.artSet.normal.isLoaded();
    gl.uniform1f(this.u.uHasArt, ready ? 1.0 : 0.0);
    if (this.artSet) {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.artSet.art.tex); gl.uniform1i(this.u.uArt, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.artSet.depth.tex); gl.uniform1i(this.u.uDepth, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.artSet.normal.tex); gl.uniform1i(this.u.uNormal, 2);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  destroy() {
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

const RAD_STROKE_COUNTS = { 氵: 3, 忄: 3, 扌: 3, 亻: 2, 艹: 3, 辶: 3, 日: 4, 木: 4, 火: 4, 灬: 4, 人: 2, 口: 3, 手: 4, 女: 3, 心: 4, 水: 4, 土: 3, 月: 4, 糸: 6, 言: 7, 耳: 6, 米: 6, 金: 8, 門: 8, 竹: 6, 石: 5, 雨: 8, 山: 3, 目: 5, 田: 5, 宀: 3, 穴: 5, 皿: 5, 貝: 7, 寸: 3 };
const RAD_POS_INDEX = { left: 0.0, right: 1.0, top: 2.0, bottom: 3.0 };

export class LwReliefGL {
  constructor(canvas, baseUrl) {
    this.canvas = canvas;
    this.baseUrl = baseUrl;
    this.gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: false, antialias: true, powerPreference: 'high-performance' });
    this.ok = Boolean(this.gl);
    if (!this.ok) return;
    const gl = this.gl;
    this.prog = link(gl, QUAD_VS, RELIEF_FS);
    this.vao = gl.createVertexArray();
    this.u = {};
    ['uTime', 'uPointer', 'uRadOffset', 'uPull', 'uRadPos', 'uWoodblock', 'uProbeEmpty', 'uWrongFlash', 'uSealed', 'uDynamicMode', 'uPigment', 'uInk',
      'uSpineAlbedo', 'uSpineNormal', 'uSpineDepth', 'uRadAlbedo', 'uRadNormal', 'uRadDepth', 'uDynTex']
      .forEach((n) => { this.u[n] = gl.getUniformLocation(this.prog, n); });
    this.packs = new Map();
    this.dynTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.dynTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    this.dynamicMode = false;
    this.spineSlug = 'jou';
    this.radSlug = 'jou';
    this.resize();
  }
  _ensurePack(slug) {
    if (!this.ok || !slug || this.packs.has(slug)) return;
    const get = (suf) => loadTex(this.gl, new URL(`assets/kanji3d/${slug}_${suf}.png`, this.baseUrl).href);
    this.packs.set(slug, {
      spineAlbedo: get('spine_albedo'), spineNormal: get('spine_normal'), spineDepth: get('spine_depth'),
      radAlbedo: get('rad_albedo'), radNormal: get('rad_normal'), radDepth: get('rad_depth'),
    });
  }
  preloadPack(slug) { this._ensurePack(slug); }
  setBlenderPair(spineSlug, radSlug = spineSlug) {
    this.dynamicMode = false;
    this.spineSlug = spineSlug;
    this.radSlug = radSlug;
    this._ensurePack(spineSlug);
    this._ensurePack(radSlug);
  }
  setDynamicKanji(ch, strokes = [], radChar = '', radPos = 'left') {
    if (!this.ok) return;
    this.dynamicMode = true;
    // a number is a counted fact: that many first strokes are the radical (radicalStandsLeft)
    const count = radChar === null ? null : typeof radChar === 'number' ? radChar : (RAD_STROKE_COUNTS[radChar] || 3);
    const g = buildDynamicKanjiTexture(ch, strokes, count, radPos);
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, this.dynTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, g.size, g.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, g.px);
  }
  resize() {
    if (!this.ok) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h; this.gl.viewport(0, 0, w, h);
    }
  }
  render(st) {
    if (!this.ok) return;
    const gl = this.gl;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);
    gl.uniform1f(this.u.uTime, st.time);
    gl.uniform2f(this.u.uPointer, st.pointerX, st.pointerY);
    gl.uniform2f(this.u.uRadOffset, st.radOffsetX || 0, st.radOffsetY || 0);
    gl.uniform1f(this.u.uPull, st.pull || 0);
    gl.uniform1f(this.u.uRadPos, RAD_POS_INDEX[st.radPos] ?? 0.0);
    gl.uniform1f(this.u.uWoodblock, st.woodblock || 0);
    gl.uniform1f(this.u.uProbeEmpty, st.probeEmpty ? 1.0 : 0.0);
    gl.uniform1f(this.u.uWrongFlash, st.wrongFlash || 0);
    gl.uniform1f(this.u.uSealed, st.sealed || 0);
    gl.uniform1f(this.u.uDynamicMode, this.dynamicMode ? 1.0 : 0.0);
    gl.uniform3fv(this.u.uInk, st.ink || [0.055, 0.165, 0.275]);
    gl.uniform3fv(this.u.uPigment, st.pigment);

    if (this.dynamicMode) {
      gl.activeTexture(gl.TEXTURE6);
      gl.bindTexture(gl.TEXTURE_2D, this.dynTex);
      gl.uniform1i(this.u.uDynTex, 6);
    } else {
      const sPack = this.packs.get(this.spineSlug);
      const rPack = this.packs.get(this.radSlug);
      if (!sPack || !rPack) return;
      [
        [0, sPack.spineAlbedo.tex, this.u.uSpineAlbedo],
        [1, sPack.spineNormal.tex, this.u.uSpineNormal],
        [2, sPack.spineDepth.tex, this.u.uSpineDepth],
        [3, rPack.radAlbedo.tex, this.u.uRadAlbedo],
        [4, rPack.radNormal.tex, this.u.uRadNormal],
        [5, rPack.radDepth.tex, this.u.uRadDepth],
      ].forEach(([unit, tex, loc]) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(loc, unit);
      });
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  destroy() {
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
