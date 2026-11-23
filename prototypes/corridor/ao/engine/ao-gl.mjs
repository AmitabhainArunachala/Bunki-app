// BUNKI · 青 (AO) — WebGL2 (GLSL ES 3.00) Harmonized Woodblock/Lacquer & Living Diorama Engine
// 1) AoBackdropGL: Spotless Hokusai-ai Washi Paper <-> Organic Sumi-Ink Bloom <->
//    2.5D POM + Normal-Relit Nihonga Dioramas with 5 Live Element Shaders
//    (water caustics, morning sunbeams, heart ember/steam, dawn grain motes, interactive stillness pond!).
// 2) AoKanjiReliefGL: Real Blender 5.1 Cycles 3D Kanji Reliefs supporting BOTH:
//    - Night Urushi Lacquer + Kintsugi Gold Dust
//    - Day Mountain-Cherry Woodblock (harmonized with Bunki Lens!)
//    - Left OR Right radical mechanics (静 has 争 on the right!)
//    - ZERO-SPOILER Empty Carved Mortise Recess during Stage 1 Build!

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

const BACKDROP_FS = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPointer;
uniform vec2 uPlungeOrigin;
uniform float uNight;         // 0.0 = daylight washi, 1.0 = full night world
uniform float uDioramaMix;    // 0..1 blend of painted compound diorama
uniform float uLacquerMix;    // 0..1 blend of serene urushi lacquer + gold dust backdrop
uniform float uWoodblockDay;  // 0..1 day mountain-cherry woodblock mode on Layer 2
uniform float uEffect;        // 0=water, 1=sun, 2=heart, 3=grain, 4=still
uniform float uMotion;        // 0..1 smoothed cursor agitation (calms 静か pond when still!)
uniform float uVignetteBeat;  // 0..1 living animation pulse during Watch-It-Form
uniform vec3 uPigment;        // active canonical radical pigment RGB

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

// Harmonized with Claude Fable 5.2's Hokusai 藍 daylight washi surface
vec3 sampleWashi(vec2 uv) {
  vec3 paper = vec3(0.955, 0.942, 0.908);
  vec3 edge = vec3(0.908, 0.896, 0.858);
  float vig = smoothstep(0.98, 0.16, length((uv - 0.5) * vec2(1.08, 1.0)));
  vec3 col = mix(edge, paper, vig);

  // Subtle fine paper tooth (clean on phone & desktop)
  float tooth = noise(uv * vec2(280.0, 60.0)) * 0.5 + noise(uv * vec2(55.0, 240.0)) * 0.5;
  col += (tooth - 0.5) * 0.018;

  // Delicate top 藍 (Prussian indigo) mist matching Bunki's default day look
  float mist = smoothstep(0.72, 1.05, uv.y + (fbm(uv * vec2(3.6, 2.2)) - 0.5) * 0.12);
  vec3 aiBlue = vec3(0.11, 0.24, 0.36);
  col = mix(col, mix(col, aiBlue, 0.26), mist * 0.65);
  return col;
}

// Mountain-cherry woodblock table (harmonizes with Bunki Lens Day mode!)
vec3 sampleCherryWood(vec2 uv) {
  vec2 p = uv * vec2(uRes.x / max(uRes.y, 1.0), 1.0);
  float grain = fbm(vec2(p.x * 1.8 + 4.0, p.y * 54.0 + noise(p * 1.6) * 1.8));
  float slow = fbm(p * 1.2 + 9.0);
  vec3 cherry = vec3(0.72, 0.53, 0.37) * (0.90 + 0.10 * grain + 0.08 * slow);
  float vig = smoothstep(1.15, 0.24, length((uv - 0.5) * vec2(1.05, 1.0)));
  return cherry * (0.72 + 0.28 * vig);
}

// Deep urushi black-indigo lacquer + breathing gold maki-e dust (harmonizes with Bunki Lens Night mode!)
vec3 sampleUrushiLacquer(vec2 uv) {
  vec3 base = vec3(0.024, 0.040, 0.068);
  float sheenDist = length((uv - uPointer) * vec2(uRes.x / max(uRes.y, 1.0), 1.0));
  vec3 lacquer = base * (0.88 + 0.24 * fbm(uv * 3.0));
  lacquer += mix(vec3(0.14, 0.26, 0.38), uPigment, 0.35) * exp(-sheenDist * 2.6) * 0.14;

  // Organic hand-dusted maki-e gold flecks (warped so zero grid pattern ever appears!)
  vec2 dustUv = uv * vec2(uRes.x / max(uRes.y, 1.0), 1.0) * 145.0;
  dustUv += vec2(sin(uv.y * 41.0 + uv.x * 19.0), cos(uv.x * 37.0 - uv.y * 23.0)) * 2.8;
  vec2 cell = floor(dustUv);
  vec2 fpos = fract(dustUv) - 0.5;
  float spark = smoothstep(0.28, 0.04, length(fpos)) * step(0.986, hash(cell));
  float twinkle = 0.40 + 0.60 * sin(uTime * 0.75 + hash(cell + 13.7) * 52.0 + uPointer.x * 4.5);
  lacquer += vec3(0.94, 0.78, 0.40) * spark * twinkle * (0.22 + 0.45 * exp(-sheenDist * 2.1));
  return lacquer;
}

vec3 sampleDiorama(vec2 uv) {
  if (uHasArt < 0.5) return sampleUrushiLacquer(uv);

  vec2 baseUv = coverUv(vec2(uv.x, 1.0 - uv.y), 16.0 / 9.0);

  // Interactive stillness ripple for 静か (uEffect == 4): agitates with cursor motion, turns to mirror when still!
  if (uEffect > 3.5) {
    float waterBand = smoothstep(0.45, 0.85, baseUv.y);
    float distP = length((uv - uPointer) * vec2(uRes.x / max(uRes.y, 1.0), 1.0));
    float ripple = sin(distP * 38.0 - uTime * 4.2) * exp(-distP * 3.2) * (0.002 + 0.011 * uMotion);
    baseUv.x += ripple * waterBand;
    baseUv.y += ripple * 0.65 * waterBand;
  }

  // Subtle living water drift for 清水 (uEffect == 0)
  if (uEffect < 0.5) {
    float flowBand = smoothstep(0.35, 0.90, baseUv.y);
    float wv = sin(baseUv.x * 22.0 + uTime * 2.1) * cos(baseUv.y * 18.0 - uTime * 1.4) * 0.0032;
    baseUv += vec2(wv, wv * 0.5) * flowBand;
  }

  vec2 parallaxDir = (uPointer - 0.5) * vec2(0.032, -0.024);
  float layerDepth = 0.1;
  float curLayer = 0.0;
  vec2 deltaUv = parallaxDir * 0.1;
  vec2 curUv = clamp(baseUv - parallaxDir * 0.4, 0.005, 0.995);
  float curD = 1.0 - texture(uDepth, curUv).r;
  for (int i = 0; i < 10; i++) {
    if (curLayer >= curD) break;
    curUv = clamp(curUv + deltaUv, 0.005, 0.995);
    curD = 1.0 - texture(uDepth, curUv).r;
    curLayer += layerDepth;
  }

  vec3 albedo = texture(uArt, curUv).rgb;
  vec3 N = normalize(texture(uNormal, curUv).rgb * 2.0 - 1.0);
  float depth = texture(uDepth, curUv).r;

  vec3 fragPos = vec3(uv, depth * 0.32);
  vec3 lightPos = vec3(uPointer.x, uPointer.y, 0.66);
  vec3 L = normalize(lightPos - fragPos);
  vec3 V = normalize(vec3(0.5, 0.5, 1.0) - fragPos);
  vec3 H = normalize(L + V);
  float dist = length(lightPos.xy - uv);
  float atten = 1.0 / (1.0 + dist * dist * 3.6);
  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, H), 0.0), 26.0);

  vec3 warmLight = mix(vec3(1.0, 0.90, 0.72), uPigment, 0.25) * (diff * 0.36 + spec * 0.38) * atten;
  vec3 col = albedo * (0.76 + warmLight * 0.82) + warmLight * 0.14;

  // --- LIVE ELEMENT-SPECIFIC ATMOSPHERIC EFFECTS (ZERO SCI-FI NEON!) ---
  float beatBoost = 1.0 + uVignetteBeat * 0.55;
  if (uEffect < 0.5) {
    // 清水 Water: delicate refracted teal caustics across lower creek
    float c1 = fbm(vec2(uv.x * 11.0 + uTime * 0.55, uv.y * 14.0 - uTime * 0.4));
    float c2 = fbm(vec2(uv.x * 15.0 - uTime * 0.45, uv.y * 10.0 + uTime * 0.35));
    float caustic = pow(clamp(1.0 - abs(c1 - c2) * 3.2, 0.0, 1.0), 3.0);
    col += vec3(0.32, 0.76, 0.85) * caustic * smoothstep(0.62, 0.05, uv.y) * 0.22 * beatBoost;
  } else if (uEffect < 1.5) {
    // 晴天 Sun: warm diagonal golden crepuscular shafts breaking from top-right
    float rayAngle = uv.x * 5.2 + uv.y * 3.4;
    float rays = pow(0.5 + 0.5 * sin(rayAngle * 2.2 - uTime * 0.55), 3.0);
    float skyMask = smoothstep(0.20, 0.92, uv.y) * smoothstep(0.10, 0.85, uv.x);
    col += vec3(1.0, 0.84, 0.46) * rays * skyMask * 0.20 * beatBoost;
  } else if (uEffect < 2.5) {
    // 感情 Heart: warm breathing rose-amber lantern pulse (60bpm) + rising tea steam
    float pulse = 0.5 + 0.5 * sin(uTime * 2.6);
    float ember = exp(-length((uv - vec2(0.5, 0.42)) * vec2(1.4, 1.8)) * 2.8);
    float steam = fbm(vec2(uv.x * 6.0, uv.y * 4.0 - uTime * 0.38)) * smoothstep(0.25, 0.75, uv.y) * smoothstep(0.88, 0.42, uv.y);
    col += vec3(0.84, 0.34, 0.42) * ember * (0.10 + 0.08 * pulse) * beatBoost;
    col += vec3(0.95, 0.86, 0.78) * steam * 0.08 * beatBoost;
  } else if (uEffect < 3.5) {
    // 精神 Grain: serene vertical dawn shaft illuminating pearl-gold motes
    float shaft = exp(-abs(uv.x - 0.52) * 5.2) * smoothstep(0.05, 0.88, uv.y);
    float mote = pow(noise(vec2(uv.x * 42.0, uv.y * 36.0 - uTime * 0.65)), 7.0);
    col += vec3(0.94, 0.86, 0.66) * (shaft * 0.14 + mote * 0.55 * shaft) * beatBoost;
  } else {
    // 静か Still: when hand rests still (uMotion -> 0), a serene moon-indigo stillness sheen settles
    float calm = 1.0 - clamp(uMotion, 0.0, 1.0);
    float horiz = exp(-abs(uv.y - 0.46) * 14.0);
    col += vec3(0.58, 0.70, 0.84) * horiz * calm * 0.12 * beatBoost;
  }

  // Subtle top & bottom ink scrims so minimal typography always reads cleanly
  float topScrim = smoothstep(0.72, 1.0, uv.y) * 0.46;
  float botScrim = smoothstep(0.36, 0.0, uv.y) * 0.68;
  col *= (1.0 - topScrim) * (1.0 - botScrim);

  return col;
}

void main() {
  vec2 uv = vUv;
  vec3 dayPaper = sampleWashi(uv);
  vec3 woodDay = sampleCherryWood(uv);
  vec3 dayCol = mix(dayPaper, woodDay, uWoodblockDay);

  vec3 lacquerCol = sampleUrushiLacquer(uv);
  vec3 dioramaCol = sampleDiorama(uv);
  vec3 nightCol = mix(lacquerCol, dioramaCol, uDioramaMix);
  nightCol = mix(nightCol, lacquerCol, uLacquerMix * (1.0 - uDioramaMix));

  // Organic sumi-ink plunge bloom from exact clicked character (100% spotless day surface when uNight == 0!)
  float aspect = uRes.x / max(uRes.y, 1.0);
  float distO = length((uv - uPlungeOrigin) * vec2(aspect, 1.0));
  float n = fbm(uv * 5.0 + vec2(uTime * 0.035, -uTime * 0.025));
  float frontier = uNight * 2.34 - 0.28 - (distO + (n - 0.5) * 0.24);
  float inkMask = smoothstep(-0.16, 0.20, frontier) * smoothstep(0.0, 0.14, uNight);
  float wetRim = smoothstep(0.20, 0.0, abs(frontier)) * sin(clamp(uNight, 0.0, 1.0) * 3.14159) * smoothstep(0.0, 0.14, uNight);

  vec3 col = mix(dayCol, nightCol, inkMask);
  col = mix(col, vec3(0.05, 0.10, 0.16), wetRim * 0.48);

  float grain = (hash(uv * uRes + fract(uTime) * 29.3) - 0.5) * 0.015;
  col += grain;
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

// =========================================================================
// PASS 2: REAL BLENDER 5.1 3D KANJI SHADER (WOODBLOCK DAY + URUSHI NIGHT + ZERO-SPOILER MORTISE!)
// =========================================================================
const KANJI3D_FS = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform float uTime;
uniform vec2 uPointer;
uniform vec2 uRadOffset;
uniform float uPull;          // 0..1 unravel open on Layer 2
uniform float uRadSide;       // -1.0 = radical on left (清晴情精), +1.0 = radical on right (静)
uniform float uWoodblock;     // 0.0 = night urushi lacquer, 1.0 = day carved cherry woodblock
uniform float uProbeEmpty;    // 1.0 = Stage 1 ZERO-SPOILER empty carved mortise slot!
uniform float uWrongFlash;    // 0..1 soft warm amber-clay tint when previewing a wrong sibling kanji
uniform float uSealed;        // 0..1 warm gold mastery polish
uniform vec3 uPigment;        // canonical radical pigment RGB

uniform sampler2D uSpineAlbedo;
uniform sampler2D uSpineNormal;
uniform sampler2D uSpineDepth;
uniform sampler2D uRadAlbedo;
uniform sampler2D uRadNormal;
uniform sampler2D uRadDepth;

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

vec3 relightLayer(vec3 albedo, vec3 rawN, float depth, vec2 uv, bool isRadical) {
  vec3 N = normalize(rawN * 2.0 - 1.0);
  N = normalize(vec3(N.x, -N.y, max(0.10, N.z)));

  vec3 pos = vec3(uv, depth * 0.32);
  vec3 V = normalize(vec3(0.5, 0.5, 1.25) - pos);

  // Light 1: Warm movable lantern following pointer
  vec3 L1Pos = vec3(uPointer.x, 1.0 - uPointer.y, 0.70);
  vec3 L1 = normalize(L1Pos - pos);
  vec3 H1 = normalize(L1 + V);
  float d1 = length(L1Pos.xy - uv);
  float att1 = 1.0 / (1.0 + d1 * d1 * 2.6);
  float diff1 = max(dot(N, L1), 0.0);
  float spec1 = pow(max(dot(N, H1), 0.0), mix(34.0, 18.0, uWoodblock));

  // Light 2: Soft warm kintsugi gold studio rim (NO sci-fi cyan!)
  vec3 L2 = normalize(vec3(0.75, 0.45, 0.65));
  vec3 H2 = normalize(L2 + V);
  float diff2 = max(dot(N, L2), 0.0);
  float spec2 = pow(max(dot(N, H2), 0.0), 36.0);

  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.5);

  // Night Urushi Lacquer surface
  vec3 nightBase = albedo * 1.22;
  vec3 nightCol = nightBase * (0.50 + diff1 * 0.80 * att1 + diff2 * 0.34);
  vec3 specTint = isRadical ? mix(vec3(1.0, 0.95, 0.88), uPigment, 0.32) : vec3(0.95, 0.82, 0.52);
  nightCol += specTint * spec1 * 0.72 * att1;
  nightCol += vec3(0.95, 0.78, 0.42) * spec2 * (0.34 + 0.25 * uSealed);
  vec3 rimCol = isRadical ? mix(uPigment, vec3(1.0, 0.94, 0.86), 0.28) : vec3(0.88, 0.74, 0.42);
  nightCol += rimCol * fresnel * 0.46;

  // Day Carved Woodblock Ink surface (harmonizes directly with Claude's Lens!)
  vec3 dayInk = isRadical ? uPigment : vec3(0.095, 0.185, 0.275); // Prussian 藍 ink for 青, canonical pigment for radical!
  vec3 dayCol = dayInk * (0.64 + diff1 * 0.62 * att1 + diff2 * 0.22);
  dayCol += vec3(1.0, 0.96, 0.90) * spec1 * 0.22 * att1;
  dayCol += mix(dayInk, vec3(0.82, 0.68, 0.52), 0.35) * fresnel * 0.22;

  vec3 col = mix(nightCol, dayCol, uWoodblock);
  if (isRadical && uWrongFlash > 0.01) {
    col = mix(col, vec3(0.96, 0.68, 0.34), uWrongFlash * 0.22);
  }
  return col;
}

void main() {
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 pShift = (uPointer - 0.5) * vec2(0.020, 0.020);
  // Spine recoils AWAY from radical side so zero edge clipping whether radical is left or right!
  vec2 spineShift = vec2(-uRadSide * uPull * 0.070, 0.0);

  // --- 1) EITHER: Layer 2 Ghost Recess (when dragging) OR Stage 1 ZERO-SPOILER Empty Mortise Slot! ---
  vec4 cavityCol = vec4(0.0);

  if (uProbeEmpty > 0.5) {
    // 100% ZERO SPOILER! Clean carved geometric mortise box on uRadSide (NEVER reads uRadAlbedo!)
    vec2 slotCenter = vec2(uRadSide < 0.0 ? 0.238 : 0.762, 0.50);
    vec2 slotHalf = vec2(0.132, 0.345);
    float d = sdRoundBox(uv - slotCenter, slotHalf, 0.032);
    float inside = smoothstep(0.008, -0.008, d);
    float border = smoothstep(0.010, 0.0, abs(d));
    float innerGlow = smoothstep(0.055, 0.0, abs(d)) * inside;
    float pulse = 0.78 + 0.22 * sin(uTime * 2.2);

    vec3 wellFill = mix(vec3(0.028, 0.052, 0.088), vec3(0.42, 0.30, 0.20), uWoodblock);
    vec3 goldEdge = mix(vec3(0.92, 0.76, 0.42), vec3(0.22, 0.32, 0.42), uWoodblock);
    vec3 rgb = mix(wellFill, goldEdge, clamp(border * 0.85 + innerGlow * 0.28, 0.0, 1.0));
    float a = clamp(inside * 0.58 + border * 0.88 * pulse, 0.0, 0.95);
    cavityCol = vec4(rgb, a);
  } else {
    // On Layer 2 craft table ONLY (already looking at the completed kanji): soft warm gold recess when pulled open
    float cavVis = smoothstep(0.05, 0.24, uPull);
    if (cavVis > 0.01) {
      vec2 cUv = uv - spineShift + pShift * 0.4;
      float cA = texture(uRadAlbedo, clamp(cUv, 0.0, 1.0)).a;
      float halo = 0.0;
      float r = 0.0075;
      halo += texture(uRadAlbedo, clamp(cUv + vec2(r, 0.0), 0.0, 1.0)).a;
      halo += texture(uRadAlbedo, clamp(cUv + vec2(-r, 0.0), 0.0, 1.0)).a;
      halo += texture(uRadAlbedo, clamp(cUv + vec2(0.0, r), 0.0, 1.0)).a;
      halo += texture(uRadAlbedo, clamp(cUv + vec2(0.0, -r), 0.0, 1.0)).a;
      halo *= 0.25;
      float edgeRing = clamp(halo - cA * 0.55, 0.0, 1.0);
      vec3 warmRecess = mix(vec3(0.92, 0.76, 0.40), uPigment, 0.45);
      cavityCol = vec4(warmRecess * (edgeRing * 1.45 + cA * 0.28), clamp((halo * 0.65 + cA * 0.24) * cavVis, 0.0, 0.82));
    }
  }

  // --- 2) BLENDER 5.1 3D SPINE (青) ---
  vec2 sBaseUv = uv - spineShift;
  float sDepthRough = texture(uSpineDepth, clamp(sBaseUv, 0.0, 1.0)).r;
  vec2 sUv = sBaseUv - pShift * (0.32 + sDepthRough * 0.72);
  bool sIn = (sUv.x >= 0.0 && sUv.x <= 1.0 && sUv.y >= 0.0 && sUv.y <= 1.0);
  vec4 sAlb = sIn ? texture(uSpineAlbedo, sUv) : vec4(0.0);
  vec4 sNrm = sIn ? texture(uSpineNormal, sUv) : vec4(0.5, 0.5, 1.0, 1.0);
  float sDep = sIn ? texture(uSpineDepth, sUv).r : 0.0;
  float sShadow = sIn ? texture(uSpineAlbedo, clamp(sUv - vec2(0.011, 0.013), 0.0, 1.0)).a * 0.50 : 0.0;
  vec3 sLit = relightLayer(sAlb.rgb, sNrm.rgb, sDep, sUv, false);

  // --- 3) BLENDER 5.1 3D RADICAL (氵 / 日 / 忄 / 米 / 争) — HIDDEN WHEN uProbeEmpty == 1.0! ---
  vec4 rOut = vec4(0.0);
  float rShadow = 0.0;
  if (uProbeEmpty < 0.99) {
    vec2 rBaseUv = uv - uRadOffset;
    float rDepthRough = texture(uRadDepth, clamp(rBaseUv, 0.0, 1.0)).r;
    vec2 rUv = rBaseUv - pShift * (0.50 + rDepthRough * 1.10);
    bool rIn = (rUv.x >= 0.0 && rUv.x <= 1.0 && rUv.y >= 0.0 && rUv.y <= 1.0);
    if (rIn) {
      vec4 rAlb = texture(uRadAlbedo, rUv);
      vec4 rNrm = texture(uRadNormal, rUv);
      float rDep = texture(uRadDepth, rUv).r;
      vec3 rLit = relightLayer(rAlb.rgb, rNrm.rgb, rDep, rUv, true);
      rOut = vec4(rLit, rAlb.a * (1.0 - uProbeEmpty));
    }
    vec2 rsUv = rBaseUv - vec2(0.014, 0.016);
    if (rsUv.x >= 0.0 && rsUv.x <= 1.0 && rsUv.y >= 0.0 && rsUv.y <= 1.0) {
      rShadow = texture(uRadAlbedo, rsUv).a * 0.48 * (1.0 - uProbeEmpty);
    }
  }

  // --- COMPOSITE BACK-TO-FRONT ---
  vec3 outRgb = vec3(0.0);
  float outA = sShadow;
  outRgb = mix(outRgb, cavityCol.rgb, cavityCol.a);
  outA = max(outA, cavityCol.a);
  outRgb = mix(outRgb, sLit, sAlb.a);
  outA = max(outA, sAlb.a);
  outRgb *= (1.0 - rShadow * 0.50);
  outA = max(outA, rShadow);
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
    throw new Error(`Shader error: ${gl.getShaderInfoLog(sh)}`);
  }
  return sh;
}

function createProgram(gl, vsSrc, fsSrc) {
  const prog = gl.createProgram();
  gl.attachShader(prog, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(prog, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(`Link error: ${gl.getProgramInfoLog(prog)}`);
  }
  return prog;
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

export class AoBackdropGL {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    this.ok = Boolean(this.gl);
    if (!this.ok) return;
    const gl = this.gl;
    this.prog = createProgram(gl, QUAD_VS, BACKDROP_FS);
    this.vao = gl.createVertexArray();
    this.u = {};
    [
      'uRes', 'uTime', 'uPointer', 'uPlungeOrigin', 'uNight', 'uDioramaMix', 'uLacquerMix',
      'uWoodblockDay', 'uEffect', 'uMotion', 'uVignetteBeat', 'uPigment',
      'uArt', 'uDepth', 'uNormal', 'uHasArt',
    ].forEach((n) => { this.u[n] = gl.getUniformLocation(this.prog, n); });
    this.cache = new Map();
    this.artSet = null;
    this.resize();
  }

  _get(url) {
    if (!this.cache.has(url)) this.cache.set(url, loadTex(this.gl, url));
    return this.cache.get(url);
  }

  setPlate(artUrl, depthUrl, normalUrl) {
    if (!this.ok) return;
    this.artSet = {
      art: this._get(artUrl),
      depth: this._get(depthUrl),
      normal: this._get(normalUrl),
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

  render(st) {
    if (!this.ok) return;
    const gl = this.gl;
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);

    gl.uniform2f(this.u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.u.uTime, st.time);
    gl.uniform2f(this.u.uPointer, st.pointerX, 1.0 - st.pointerY);
    gl.uniform2f(this.u.uPlungeOrigin, st.plungeX, 1.0 - st.plungeY);
    gl.uniform1f(this.u.uNight, st.night);
    gl.uniform1f(this.u.uDioramaMix, st.dioramaMix);
    gl.uniform1f(this.u.uLacquerMix, st.lacquerMix);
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
}

export class AoKanjiReliefGL {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: false, antialias: true, powerPreference: 'high-performance' });
    this.ok = Boolean(this.gl);
    if (!this.ok) return;
    const gl = this.gl;
    this.prog = createProgram(gl, QUAD_VS, KANJI3D_FS);
    this.vao = gl.createVertexArray();
    this.u = {};
    [
      'uTime', 'uPointer', 'uRadOffset', 'uPull', 'uRadSide', 'uWoodblock',
      'uProbeEmpty', 'uWrongFlash', 'uSealed', 'uPigment',
      'uSpineAlbedo', 'uSpineNormal', 'uSpineDepth', 'uRadAlbedo', 'uRadNormal', 'uRadDepth',
    ].forEach((n) => { this.u[n] = gl.getUniformLocation(this.prog, n); });
    this.packs = new Map();
    this.spineSlug = 'jou';
    this.radSlug = 'jou';
    this.preload(['kiyoi', 'hare', 'jou', 'sei', 'shizu']);
    this.resize();
  }

  preload(slugs) {
    if (!this.ok) return;
    for (const s of slugs) {
      if (this.packs.has(s)) continue;
      const b = `./assets/kanji3d/${s}`;
      this.packs.set(s, {
        spineAlbedo: loadTex(this.gl, `${b}_spine_albedo.png`),
        spineNormal: loadTex(this.gl, `${b}_spine_normal.png`),
        spineDepth: loadTex(this.gl, `${b}_spine_depth.png`),
        radAlbedo: loadTex(this.gl, `${b}_rad_albedo.png`),
        radNormal: loadTex(this.gl, `${b}_rad_normal.png`),
        radDepth: loadTex(this.gl, `${b}_rad_depth.png`),
      });
    }
  }

  // Spine and radical can be set independently so Stage 1 can preview ANY wrong radical cleanly!
  setPair(spineSlug, radSlug = spineSlug) {
    this.spineSlug = spineSlug;
    this.radSlug = radSlug;
    this.preload([spineSlug, radSlug]);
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

  render(st) {
    if (!this.ok) return;
    const sPack = this.packs.get(this.spineSlug);
    const rPack = this.packs.get(this.radSlug);
    if (!sPack || !rPack) return;
    const gl = this.gl;

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);

    gl.uniform1f(this.u.uTime, st.time);
    gl.uniform2f(this.u.uPointer, st.pointerX, st.pointerY);
    gl.uniform2f(this.u.uRadOffset, st.radOffsetX, st.radOffsetY);
    gl.uniform1f(this.u.uPull, st.pull);
    gl.uniform1f(this.u.uRadSide, st.radSide);
    gl.uniform1f(this.u.uWoodblock, st.woodblock);
    gl.uniform1f(this.u.uProbeEmpty, st.probeEmpty ? 1.0 : 0.0);
    gl.uniform1f(this.u.uWrongFlash, st.wrongFlash || 0.0);
    gl.uniform1f(this.u.uSealed, st.sealed || 0.0);
    gl.uniform3fv(this.u.uPigment, st.pigment);

    const binds = [
      [0, sPack.spineAlbedo.tex, this.u.uSpineAlbedo],
      [1, sPack.spineNormal.tex, this.u.uSpineNormal],
      [2, sPack.spineDepth.tex, this.u.uSpineDepth],
      [3, rPack.radAlbedo.tex, this.u.uRadAlbedo],
      [4, rPack.radNormal.tex, this.u.uRadNormal],
      [5, rPack.radDepth.tex, this.u.uRadDepth],
    ];
    for (const [unit, tex, loc] of binds) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(loc, unit);
    }

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
