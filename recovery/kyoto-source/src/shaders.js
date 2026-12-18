import * as THREE from 'three';

// Shared deterministic rising rooftop lantern-word trajectory (used on BOTH GPU shader & CPU picking!)
export function evalRisingWordPos(basePos, t, out = new THREE.Vector3()) {
  const ph = basePos.x * 0.07 + basePos.z * 0.05;
  const fracPh = Math.abs(ph) - Math.floor(Math.abs(ph));
  const speed = 1.65 + fracPh * 1.25;
  const cycle = (((basePos.y - 30.0 + t * speed) % 124.0) + 124.0) % 124.0;
  out.set(
    basePos.x + Math.sin(t * 0.26 + ph + cycle * 0.038) * 2.2,
    30.0 + cycle,
    basePos.z + Math.cos(t * 0.22 + ph + cycle * 0.028) * 1.8
  );
  return out;
}

// ============================================================================
// 1. V10 LAYERED JAPANESE CELESTIAL SKY DOME ("AIZOME · SUMI-E · WASHI · KINPAKU")
//    - Visibly rich Aizome indigo (NEVER flat black, NEVER muddy grey-purple, NEVER AI magenta!)
//    - 3-frequency domain-warped sumi-e ink-wash cloud masses
//    - Subtle directional handmade washi paper fiber texture
//    - Sparse antique Kinpaku mineral-gold flecks along faint Milky Way sweep
//    - Altitude-attenuated Kyoto amber horizon glow
// ============================================================================
export function createCosmosBackdropMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uNebulaStrength: { value: 0.78 },
      uCityGlow: { value: 1.0 },
      uSkyReveal: { value: 0.35 },
      uWideSkyBlend: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uNebulaStrength;
      uniform float uCityGlow;
      uniform float uSkyReveal;
      uniform float uWideSkyBlend;
      varying vec3 vDir;

      float hash3(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float noise3(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash3(i+vec3(0,0,0)), hash3(i+vec3(1,0,0)), f.x),
              mix(hash3(i+vec3(0,1,0)), hash3(i+vec3(1,1,0)), f.x), f.y),
          mix(mix(hash3(i+vec3(0,0,1)), hash3(i+vec3(1,0,1)), f.x),
              mix(hash3(i+vec3(0,1,1)), hash3(i+vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }
      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.50;
        for (int i = 0; i < 4; i++) {
          v += a * noise3(p);
          p = p * 2.04 + vec3(7.3, 4.9, 2.7);
          a *= 0.48;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float elev = clamp(d.y, -1.0, 1.0);

        // Calibrated linear-space Aizome-Indigo celestial gradient (#020711 -> #07182F -> #0D2748)
        vec3 aizomeAbyss = vec3(0.0022, 0.0052, 0.0145);
        vec3 deepIndigo  = vec3(0.0065, 0.0175, 0.0440);
        vec3 rainIndigo  = vec3(0.0145, 0.0360, 0.0780);
        vec3 hanadaMist  = vec3(0.0260, 0.0560, 0.1060);

        vec3 col = mix(aizomeAbyss, rainIndigo, smoothstep(-0.24, 0.03, elev));
        col = mix(col, deepIndigo, smoothstep(0.04, 0.36, elev));
        col = mix(col, aizomeAbyss * 1.15, smoothstep(0.42, 0.92, elev));

        // 1. Low- & mid-frequency domain-warped sumi-e ink-wash cloud sweeps
        vec3 pBase = d * 2.3 + vec3(uTime * 0.0022, -uTime * 0.0012, uTime * 0.0018);
        vec3 warp = vec3(
          fbm(pBase + vec3(1.4, 2.8, 0.7)),
          fbm(pBase + vec3(5.2, 1.3, 3.9)),
          fbm(pBase + vec3(2.9, 6.1, 4.4))
        );
        float inkLarge = fbm(pBase + (warp - 0.5) * 1.35);
        float inkMed   = fbm(pBase * 2.4 - (warp - 0.5) * 0.85);
        float inkContrast = smoothstep(0.28, 0.82, inkLarge * 0.65 + inkMed * 0.35);

        // Multiplicative sumi-ink pooling gives REAL painterly dark/light tonal structure!
        col *= mix(0.68, 1.24, inkContrast);

        // 2. Subtle directional handmade Washi paper fiber texture (fine spatial frequency)
        float fiberA = noise3(vec3(d.x * 46.0, d.y * 14.0, d.z * 46.0));
        float fiberB = noise3(vec3(d.x * 16.0, d.y * 44.0, d.z * 16.0));
        float washi = (fiberA * 0.55 + fiberB * 0.45 - 0.5) * 0.014 * (0.5 + 0.5 * uWideSkyBlend);
        col += vec3(0.08, 0.13, 0.22) * washi;

        // 3. Sweeping Amanogawa (Milky Way River of Heaven) diagonal ink-and-gold silk sweep!
        float galCurve = d.y - (0.24 + 0.14 * sin(d.x * 2.1 + 0.4));
        float galAxis = d.x * 0.34 + d.z * 0.24 - galCurve * 0.88;
        float galBand = exp(-galAxis * galAxis * 4.4) * smoothstep(-0.04, 0.28, elev);
        float galCore = exp(-galAxis * galAxis * 14.0) * smoothstep(0.02, 0.32, elev);
        float cosmosVis = mix(0.30, 1.0, max(uSkyReveal, uWideSkyBlend));
        col += hanadaMist * (0.28 + galBand * 1.25 + galCore * 0.55) * inkContrast * uNebulaStrength * cosmosVis * 0.62;
        // Whisper-warm antique gold mineral mist tucked inside the Milky Way spine
        col += vec3(0.036, 0.028, 0.014) * galCore * inkMed * uNebulaStrength * cosmosVis * 0.55;

        // Sparse antique Kinpaku mineral-gold micro-flecks nestled inside the Milky Way ink folds!
        // Smooth circular sub-cell dot (NEVER hard 3D voxel square blocks!)
        vec3 fleckGrid = d * 195.0;
        vec3 fleckCell = floor(fleckGrid);
        vec3 fleckLocal = fract(fleckGrid) - 0.5;
        float fleckRnd = hash3(fleckCell);
        float fleckDot = exp(-dot(fleckLocal, fleckLocal) * 42.0);
        float fleckMask = step(0.9968, fleckRnd) * fleckDot * smoothstep(0.42, 0.86, inkMed) * (0.35 + 0.65 * galBand) * cosmosVis;
        float fleckTwinkle = 0.72 + 0.28 * sin(uTime * 1.3 + fleckRnd * 50.0);
        col += vec3(0.56, 0.41, 0.16) * fleckMask * fleckTwinkle * 0.48;

        // 4. Kyoto horizon sodium-amber + blue-hour mist underglow (attenuates cleanly with altitude)
        float horizon = (elev - 0.008) * 6.2;
        float horBand = exp(-horizon * horizon);
        vec3 cityAmber = vec3(0.115, 0.056, 0.022);
        vec3 cityIndigoMist = vec3(0.024, 0.046, 0.084);
        col += mix(cityAmber, cityIndigoMist, inkMed * 0.62 + uWideSkyBlend * 0.30)
             * horBand * (0.45 + 0.55 * inkContrast) * uCityGlow * 0.68;

        // Subtle atmospheric overcast mist when standing down in the rainy alley
        float rainVeil = (1.0 - uSkyReveal) * smoothstep(0.04, 0.55, elev) * inkContrast * 0.015;
        col += vec3(0.020, 0.036, 0.064) * rainVeil * uCityGlow;

        // Gentle edge tonal framing & fine 35mm film dither (zero gradient banding!)
        float grain = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.0045;
        col += grain;

        gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
      }
    `,
  });
}

// ============================================================================
// 2. V10 EIGHT-REALM MINERAL INK-WASH TERRITORIES (CONTROLLED ALPHA, ZERO FOG WASH!)
// ============================================================================
export function createNebulaCloudMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.72 },
      uWideSkyBlend: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3  aWorldPos;
      attribute vec3  aColor;
      attribute float aSize;
      attribute float aSeed;
      attribute float aBoost;

      uniform float uTime;
      uniform float uWideSkyBlend;
      varying vec2  vUv;
      varying vec3  vColor;
      varying float vFade;
      varying float vSeed;
      varying float vBoost;

      void main() {
        vUv = uv;
        vColor = pow(max(aColor, vec3(0.001)), vec3(2.2));
        vSeed = aSeed;
        vBoost = aBoost;

        vec3 wp = aWorldPos;
        wp.x += sin(uTime * 0.06 + aSeed * 10.0) * 3.5;
        wp.y += cos(uTime * 0.05 + aSeed * 14.0) * 1.4;

        vec4 mvCenter = modelViewMatrix * vec4(wp, 1.0);
        float d = max(1.0, -mvCenter.z);
        float nearClear = smoothstep(32.0, 120.0, d);
        float farKeep   = 1.0 - smoothstep(1350.0, 2200.0, d);
        vFade = nearClear * farKeep;

        float wideGrow = mix(1.0, 1.24, uWideSkyBlend);
        // Non-circular painterly brush stretch driven by seed!
        float ang = aSeed * 6.28318;
        float ca = cos(ang), sa = sin(ang);
        vec2 stretched = vec2(position.x * 1.38, position.y * 0.84) * aSize * wideGrow;
        mvCenter.xy += vec2(stretched.x * ca - stretched.y * sa, stretched.x * sa + stretched.y * ca);
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uWideSkyBlend;
      varying vec2  vUv;
      varying vec3  vColor;
      varying float vFade;
      varying float vSeed;
      varying float vBoost;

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

      void main() {
        vec2 uv = vUv - 0.5;
        // Organic ink-wash distortion so realm territories NEVER look like 8 circular radar blobs!
        float w1 = n2(vUv * 3.4 + vec2(vSeed * 8.0 + uTime * 0.008, vSeed * 4.0));
        float w2 = n2(vUv * 7.2 - vec2(vSeed * 5.0, uTime * 0.006));
        vec2 warped = uv + vec2(w1 - 0.5, w2 - 0.5) * 0.19;
        float r = length(warped);
        if (r > 0.5) discard;

        float body = exp(-r * r * 9.5) * (0.45 + 0.55 * smoothstep(0.22, 0.82, w1 * 0.62 + w2 * 0.38));
        float baseAlpha = mix(0.085, 0.145, uWideSkyBlend);
        float a = body * vFade * baseAlpha * vBoost * uIntensity;
        if (a < 0.003) discard;
        // Soft mineral pigment veil blended smoothly over Aizome indigo
        gl_FragColor = vec4(vColor * 0.52, clamp(a, 0.0, 0.24));
      }
    `,
  });
}

// ============================================================================
// 3. SUBORDINATE BACKGROUND STAR DUST + RISING KYOTO STREET EMBERS
// ============================================================================
export function createDeepParticlesMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uGlow: { value: 0.92 },
      uZoneDim: { value: 1.0 },
      uFocalDist: { value: 120.0 },
      uSkyReveal: { value: 0.35 },
      uWideSkyBlend: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      attribute vec3  aColor;
      attribute float aMag;
      attribute float aKind; // 0 = sky dust, 1 = rising golden street ember, 2 = deep dust

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uZoneDim;
      uniform float uSkyReveal;
      uniform float uWideSkyBlend;

      varying float vAlpha;
      varying vec3  vColor;
      varying float vBokeh;

      void main() {
        vec3 p = position;
        if (aKind > 0.5 && aKind < 1.5) {
          float rise = mod(p.y + uTime * (2.4 + aPhase * 2.8), 165.0);
          p.y = 6.0 + rise;
          p.x += sin(uTime * 0.42 + aPhase * 12.0 + rise * 0.03) * 2.8;
          p.z += cos(uTime * 0.36 + aPhase * 9.0 + rise * 0.025) * 2.8;
        } else {
          float drift = uTime * 0.12;
          p.y += sin(drift + aPhase * 6.283) * 0.45;
          p.x += cos(drift * 0.7 + aPhase * 4.7) * 0.40;
        }

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = -mv.z;
        if (dist < 1.8) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vAlpha = 0.0;
          vBokeh = 0.0;
          return;
        }

        float closeBokeh = 1.0 - smoothstep(14.0, 56.0, dist);
        vBokeh = closeBokeh * 0.80;

        float nearFade = smoothstep(2.5, 14.0, dist);
        float farFade = 1.0 - smoothstep(1250.0, 2200.0, dist);
        float twinkle = 0.88 + 0.12 * sin(uTime * (0.7 + aPhase * 1.1) + aPhase * 23.0);

        float isEmber = step(0.5, aKind) * (1.0 - step(1.5, aKind));
        float emberFade = isEmber > 0.5
          ? smoothstep(6.0, 22.0, p.y) * (1.0 - smoothstep(115.0, 165.0, p.y))
          : mix(0.24, 0.72, uSkyReveal);
        // Stay clearly subordinate to dedicated constellation stars in wide view!
        float subWide = isEmber > 0.5 ? (1.0 - uWideSkyBlend * 0.55) : mix(0.82, 0.52, uWideSkyBlend);

        vAlpha = twinkle * nearFade * farFade * aMag * emberFade * subWide * mix(uZoneDim, 1.0, isEmber * 0.3);
        vColor = aColor;

        float ptSz = aSize * uPixelRatio * (195.0 / dist) * (1.0 + closeBokeh * 1.8);
        gl_PointSize = clamp(ptSz, 0.9, 14.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uGlow;
      varying float vAlpha;
      varying vec3  vColor;
      varying float vBokeh;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float crisp = exp(-d * d * 38.0) + exp(-d * d * 10.0) * 0.16;
        float bokehDisc = (1.0 - smoothstep(0.30, 0.50, d)) * 0.44;
        float shape = mix(crisp, bokehDisc, vBokeh);
        gl_FragColor = vec4(vColor, shape * vAlpha * uGlow);
      }
    `,
  });
}

// ============================================================================
// 4. DEDICATED CONSTELLATION STARS LAYER (TRUE MAGNITUDE HIERARCHY AT d = 300..900!)
//    - Primary major stars: 3.5-5.0px bright ivory/gold core + 4-pt diffraction + 14-24px realm-tinted halo
//    - Secondary stars: 2.0-3.0px clean points
//    - Tertiary stars: 1.0-1.6px spectral pinpoints
//    - Gentle <4% shimmer (ZERO arcade blinking!)
// ============================================================================
export function createConstellationStarsMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uWideSkyBlend: { value: 0.0 },
      uSkyReveal: { value: 0.35 },
      uZoneBlend: { value: 0.0 },
      uFocusBlend: { value: 0.0 },
      uHoverConst: { value: -1.0 },
      uActiveZone: { value: -1.0 },
      uKeepOpenSky: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      attribute float aTier;      // 2.0 = primary major anchor/backbone, 1.0 = secondary, 0.0 = tertiary
      attribute vec3  aCoreCol;   // deterministic spectral core tint (blue-white / gofun / kinpaku / kohaku)
      attribute vec3  aRealmCol;  // subtle realm mineral pigment for outer halo only!
      attribute float aPhase;
      attribute float aKnown;
      attribute float aConstIdx;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uWideSkyBlend;
      uniform float uSkyReveal;
      uniform float uZoneBlend;
      uniform float uFocusBlend;
      uniform float uHoverConst;
      uniform float uActiveZone;
      uniform float uKeepOpenSky;

      varying float vTier;
      varying vec3  vCoreCol;
      varying vec3  vRealmCol;
      varying float vAlpha;
      varying float vPulse;

      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float d = -mv.z;
        if (d < 8.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vAlpha = 0.0;
          return;
        }

        float isHoverFam = 1.0 - step(0.5, abs(aConstIdx - uHoverConst));
        float isZoneFam  = 1.0 - step(0.5, abs(aConstIdx - uActiveZone));

        vTier = max(aTier, isHoverFam * 2.0);
        vec3 kinGold = vec3(1.0, 0.88, 0.56);
        vCoreCol = mix(aCoreCol, kinGold, max(aKnown * 0.72, isHoverFam * 0.85));
        vRealmCol = mix(aRealmCol, kinGold, isHoverFam * 0.55);
        vPulse = 0.965 + 0.035 * sin(uTime * 0.85 + aPhase * 31.4);

        // Screen-space consistent star sizing across d = 180..1050 (crisp diamonds at rest; hover blooms warmly!)
        float distNorm = clamp(820.0 / max(d, 140.0), 0.76, 1.44);
        float pxSize = aTier > 1.5
          ? mix(13.0, 18.8, uWideSkyBlend) * distNorm
          : aTier > 0.5
            ? mix(7.6, 10.2, uWideSkyBlend) * distNorm
            : mix(4.0, 4.8, uWideSkyBlend) * distNorm;
        pxSize *= (1.0 + isHoverFam * 0.48);

        gl_PointSize = clamp(pxSize * uPixelRatio, 2.0, 46.0 * uPixelRatio);

        float glyphHandOff = smoothstep(130.0, 270.0, d);
        float widePresence = max(glyphHandOff, uWideSkyBlend * (aTier > 1.5 ? 1.0 : aTier > 0.5 ? 0.82 : 0.48));
        float tierVis = aTier > 1.5 ? 1.0 : (aTier > 0.5 ? mix(0.78, 0.68, uWideSkyBlend) : mix(0.58, 0.40, uWideSkyBlend));
        float skyVis = mix(0.24, 1.0, max(uSkyReveal, uWideSkyBlend));
        // Fluid open-sky fractal mode keeps distant cosmos softly breathing at 0.28; Depth Corridor isolates to 0.00!
        float outerKeep = mix(0.0, 0.28, uKeepOpenSky) * (1.0 - isZoneFam);
        float zoneClear = mix(1.0, outerKeep, smoothstep(0.0, 0.75, uZoneBlend));
        float hoverDimOthers = mix(1.0, mix(0.68, 1.32, isHoverFam), step(-0.5, uHoverConst) * (1.0 - uZoneBlend));
        vAlpha = clamp(widePresence * tierVis * skyVis * zoneClear * hoverDimOthers * (1.0 - uFocusBlend * 0.88), 0.0, 1.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vTier;
      varying vec3  vCoreCol;
      varying vec3  vRealmCol;
      varying float vAlpha;
      varying float vPulse;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float r = length(uv);
        if (r > 0.5) discard;

        // Sharp incandescent core (3-5px inside 24px sprite for primary, tighter for secondary/tertiary)
        float coreK = vTier > 1.5 ? 92.0 : (vTier > 0.5 ? 58.0 : 40.0);
        float core  = exp(-r * r * coreK);
        // Subtle 4-point optical diffraction spikes ONLY on primary major stars
        float spike = 0.0;
        if (vTier > 1.5) {
          float sx = exp(-abs(uv.y) * 44.0) * exp(-abs(uv.x) * 6.8);
          float sy = exp(-abs(uv.x) * 44.0) * exp(-abs(uv.y) * 6.8);
          spike = (sx + sy) * 0.46;
        }
        // Soft realm-mineral outer halo (preserves bright ivory/gold core!)
        float halo = exp(-r * r * (vTier > 1.5 ? 11.5 : 16.0)) * (vTier > 1.5 ? 0.42 : 0.24);

        vec3 col = vCoreCol * (core * 1.45 + spike * 0.85) + mix(vRealmCol, vCoreCol, 0.32) * halo;
        float a = clamp((core + spike * 0.72 + halo) * vAlpha * vPulse, 0.0, 1.0);
        if (a < 0.008) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
  });
}

// ============================================================================
// 5. V10 SCREEN-SPACE CALLIGRAPHIC TAPERED CONSTELLATION RIBBONS
//    - COMPLETELY REPLACES 1px grey LineBasicMaterial spiderwebs!
//    - Screen-space consistent pixel width across d = 300..900 (major: 1.8-3.4px, minor: 0.9-1.4px)
//    - Tapered ends + brush swell in middle + bright luminous inner core + soft mineral halo!
// ============================================================================
export function createConstellationRibbonMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uResolution: { value: new THREE.Vector2(1728, 996) },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uWideSkyBlend: { value: 0.0 },
      uOpacity: { value: 0.88 },
      uZoneBlend: { value: 0.0 },
      uFocusBlend: { value: 0.0 },
      uSkyReveal: { value: 0.35 },
      uHoverConst: { value: -1.0 },
      uKeepOpenSky: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3  aOther;   // adjacent curve endpoint to compute exact screen-space tangent
      attribute float aSide;    // -1.0 or +1.0 ribbon edge
      attribute float aT;       // 0..1 along curved stroke for calligraphic taper!
      attribute float aMajor;   // 1.0 = one of 24 major constellations, 0.0 = secondary
      attribute vec3  aColor;   // realm mineral tint
      attribute float aConstIdx;

      uniform vec2  uResolution;
      uniform float uPixelRatio;
      uniform float uWideSkyBlend;
      uniform float uHoverConst;

      varying float vSide;
      varying float vT;
      varying float vMajor;
      varying vec3  vColor;
      varying float vDistFade;
      varying float vHoverFam;

      void main() {
        vec4 clipA = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec4 clipB = projectionMatrix * modelViewMatrix * vec4(aOther, 1.0);

        float camD = -(modelViewMatrix * vec4(position, 1.0)).z;
        vDistFade = smoothstep(26.0, 85.0, camD) * (1.0 - smoothstep(1450.0, 2200.0, camD));
        float isHov = 1.0 - step(0.5, abs(aConstIdx - uHoverConst));
        vHoverFam = isHov;

        vec2 ndcA = clipA.xy / max(0.001, clipA.w);
        vec2 ndcB = clipB.xy / max(0.001, clipB.w);
        vec2 dirPx = (ndcB - ndcA) * uResolution * 0.5;
        float lenPx = length(dirPx);
        vec2 tang = lenPx > 0.0001 ? (dirPx / lenPx) : vec2(1.0, 0.0);
        vec2 perp = vec2(-tang.y, tang.x);

        // Calligraphic brush profile: tapered tips, supple swell in body (blooms gracefully on hover!)
        float taper = 0.28 + 0.72 * sin(clamp(aT, 0.0, 1.0) * 3.14159265);
        float majorPx = mix(3.2, 4.6, uWideSkyBlend) * taper;
        float minorPx = mix(2.2, 2.2, uWideSkyBlend) * taper;
        float halfWpx = mix(minorPx, majorPx, max(aMajor, isHov)) * (0.5 + isHov * 0.25);

        vec2 offsetNdc = perp * aSide * (halfWpx * 2.0 / uResolution);
        clipA.xy += offsetNdc * clipA.w;
        gl_Position = clipA;

        vSide = aSide;
        vT = aT;
        vMajor = aMajor;
        vColor = aColor;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uWideSkyBlend;
      uniform float uOpacity;
      uniform float uZoneBlend;
      uniform float uFocusBlend;
      uniform float uSkyReveal;
      uniform float uHoverConst;
      uniform float uKeepOpenSky;

      varying float vSide;
      varying float vT;
      varying float vMajor;
      varying vec3  vColor;
      varying float vDistFade;
      varying float vHoverFam;

      void main() {
        float y = abs(vSide);
        float core = exp(-y * y * 13.0);
        float halo = exp(-y * y * 3.0) * 0.42;
        float endFade = smoothstep(0.0, 0.06, vT) * (1.0 - smoothstep(0.94, 1.0, vT));

        // Fluid celestial harmony: both major & secondary star figures weave continuously across Amanogawa!
        float tierOp = vMajor > 0.5
          ? mix(0.62, 0.86, uWideSkyBlend)
          : mix(0.36, 0.26, uWideSkyBlend);
        tierOp = mix(tierOp, 1.15, vHoverFam);
        float outerRibbonKeep = mix(0.0, 0.16, uKeepOpenSky);
        float zoneFade = mix(1.0, outerRibbonKeep, uZoneBlend);
        float vis = vDistFade * endFade * tierOp * uOpacity * mix(0.18, 1.0, max(uSkyReveal, uWideSkyBlend))
                  * zoneFade * (1.0 - uFocusBlend * 0.92);
        if (vis < 0.008) discard;

        vec3 kinpakuIvory = vec3(0.95, 0.88, 0.72);
        vec3 kinGold = vec3(1.0, 0.84, 0.48);
        vec3 col = mix(vColor, kinpakuIvory, 0.44 + core * 0.46);
        col = mix(col, kinGold, vHoverFam * 0.72);
        float a = clamp((core * 0.88 + halo) * vis, 0.0, 0.96);
        gl_FragColor = vec4(col, a);
      }
    `,
  });
}

// ============================================================================
// 6. V10 VOLUMETRIC KANJI FIELD (APPROACHABLE OPEN-SKY KANJI + OPTICAL DEPTH CORRIDORS!)
//    - Fixes Mend #12: kanji remain approachable down to camDist ~ 5.5!
//    - Smooth hand-off into dedicated stars/anchors in wide-sky view
//    - Retains V9's razor-sharp Depth Corridor optical rack focus (vFrontFade -> 0.03!)
// ============================================================================
export function createVolumetricKanjiMaterial(atlasTexture) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uAtlas: { value: atlasTexture },
      uTime: { value: 0 },
      uFocusIdx: { value: -1.0 },
      uHoverIdx: { value: -1.0 },
      uFocusFamily: { value: -1.0 },
      uFocusBlend: { value: 0.0 },
      uActiveZone: { value: -1.0 },
      uZoneBlend: { value: 0.0 },
      uLensMode: { value: 0.0 },
      uGlobalScale: { value: 1.0 },
      uGoldGlow: { value: 1.10 },
      uFocalDist: { value: 85.0 },
      uFogFar: { value: 1400.0 },
      uSkyReveal: { value: 0.35 },
      uWideSkyBlend: { value: 0.0 },
      uSentenceKi: { value: -1.0 },
      uKeepOpenSky: { value: 0.0 },
      uClear: { value: new THREE.Vector2(9, -9) },
      uBar: { value: new THREE.Vector3(9, 9, 9) },
    },
    vertexShader: /* glsl */ `
      attribute vec4  aUvRect;
      attribute vec4  aMeta;       // x: starIdx, y: constIdx, z: masteryStage, w: baseScale
      attribute vec3  aWorldPos;
      attribute vec2  aRoles;      // x: tier (0=core, 1=sibling), y: isFoundational

      uniform float uTime;
      uniform float uFocusIdx;
      uniform float uHoverIdx;
      uniform float uFocusFamily;
      uniform float uFocusBlend;
      uniform float uActiveZone;
      uniform float uZoneBlend;
      uniform float uLensMode;
      uniform float uGlobalScale;
      uniform float uFocalDist;
      uniform float uFogFar;
      uniform float uSkyReveal;
      uniform float uWideSkyBlend;
      uniform float uSentenceKi;
      uniform float uKeepOpenSky;
      uniform vec3 uBar;            // the family's own bar on a wide glass: left, right, lower edge
      uniform vec2 uClear;          // the glass that is free for kanji: below the rows at the top, above the controls at the foot (clip space)

      varying vec2  vUv;
      varying vec4  vUvRect;
      varying vec2  vQuadUv;
      varying float vMastery;
      varying float vFound;
      varying float vCamDist;
      varying float vDepthFade;
      varying float vHover;
      varying float vFocusDim;
      varying float vTier;
      varying float vInZone;
      varying float vLensGlow;
      varying float vCoc;
      varying float vWarmCity;
      varying float vEdgeFeather;
      varying float vFrontFade;
      varying float vSentLit;
      varying float vWideBlend;

      void main() {
        vUv = aUvRect.xy + uv * aUvRect.zw;
        vUvRect = aUvRect;
        vQuadUv = uv;
        vMastery = aMeta.z;
        vTier  = aRoles.x;
        vFound = aRoles.y;
        vWideBlend = uWideSkyBlend;

        float isSelf  = 1.0 - step(0.5, abs(aMeta.x - uFocusIdx));
        float isHover = 1.0 - step(0.5, abs(aMeta.x - uHoverIdx));
        float isSent  = 1.0 - step(0.5, abs(aMeta.x - uSentenceKi));
        float sameFam = 1.0 - step(0.5, abs(aMeta.y - uFocusFamily));
        float inZone  = 1.0 - step(0.5, abs(aMeta.y - uActiveZone));
        vHover = isHover;
        vSentLit = isSent;
        vInZone = inZone * uZoneBlend;

        vec3 wp = aWorldPos;
        float ph = aMeta.x * 0.713;
        float breath = mix(1.0, 0.12, vInZone);
        wp.y += sin(uTime * 0.42 + ph) * 0.12 * breath;
        wp.x += cos(uTime * 0.34 + ph * 1.3) * 0.08 * breath;

        vWarmCity = (1.0 - smoothstep(130.0, 240.0, wp.y)) * (1.0 - uZoneBlend);

        vec4 mvCenter = modelViewMatrix * vec4(wp, 1.0);
        float camDist = -mvCenter.z;
        vCamDist = camDist;

        if (camDist < 1.5) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        // Optical Circle-of-Confusion: tight optical rack-focus in Depth Corridors; crisp open depth in Fractal Galaxy!
        float zoneSpread = mix(28.0, 140.0, uKeepOpenSky);
        float focalSpread = mix(185.0, zoneSpread, vInZone);
        float signedDelta = camDist - uFocalDist;
        float defocus = abs(signedDelta) / focalSpread;
        float nearDefocus = (1.0 - smoothstep(6.0, 18.0, camDist)) * 0.65 * (1.0 - isHover);
        vCoc = clamp(max(smoothstep(0.18, 1.15, defocus) * mix(0.52, mix(0.94, 0.38, uKeepOpenSky), vInZone), nearDefocus), 0.0, 1.0);

        // Foreground planes dissolve cleanly ONLY in Depth Corridors (keep full spiral crisp in Fractal Galaxy!)
        float frontClear = 1.0 - smoothstep(8.0, 25.0, -signedDelta) * mix(0.97, 0.15, uKeepOpenSky);
        vFrontFade = mix(1.0, frontClear, vInZone);

        // Lens mode: All / Foundations / Known (strictly real learner record!)
        float isOwned = step(0.25, vMastery);
        float lensKeep = 1.0;
        float lensBoost = 0.0;
        if (uLensMode > 0.5 && uLensMode < 1.5) {
          lensKeep  = mix(0.06, 1.0, vFound);
          lensBoost = vFound * 0.80;
        } else if (uLensMode > 1.5) {
          lensKeep  = mix(0.06, 1.0, isOwned);
          lensBoost = isOwned * 0.88;
        }
        vLensGlow = max(lensBoost, isSent * 1.1);

        // Mend #12 fix: open-sky kanji remain approachable down to camDist = 5.5!
        float nearFade = smoothstep(4.5, 13.5, camDist);
        float focusNearClear = mix(1.0, smoothstep(14.0, 36.0, camDist), uFocusBlend);
        float zoneNearClear  = mix(1.0, smoothstep(55.0, 160.0, camDist), uZoneBlend * (1.0 - inZone));
        float depthFalloff = mix(
          clamp(480.0 / (camDist + 145.0), 0.20, 1.0),
          clamp(1.0 - abs(signedDelta) / 114.0, 0.16, 1.0),
          vInZone
        );
        // Clean hand-off in wide view: detailed kanji glyphs recede cleanly past d=340 so stars+anchors shine!
        float wideGlyphFade = mix(1.0, 1.0 - smoothstep(260.0, 480.0, camDist), (1.0 - vInZone) * (1.0 - isSent) * uWideSkyBlend);
        float farFade = 1.0 - smoothstep(uFogFar * 0.55, uFogFar, camDist);
        float skyMiegakure = mix(mix(0.26, 1.0, uSkyReveal), 1.0, max(vInZone, isSent));
        vDepthFade = nearFade * focusNearClear * zoneNearClear * depthFalloff * clamp(farFade, 0.18, 1.0) * skyMiegakure * wideGlyphFade;

        // V11: Clean complete isolation inside a Zone (non-zone kanji fade completely to 0.0!)
        float zoneDim = mix(1.0, inZone, smoothstep(0.0, 0.82, uZoneBlend));
        float famKeep = mix(0.0, 0.03, sameFam);   // behind an open kanji its family is a breath, not a second layer of writing
        vFocusDim = zoneDim * mix(1.0, famKeep, uFocusBlend) * mix(lensKeep, 1.0, max(vInZone * 0.75, isSent));

        float farCompact = mix(1.0, 0.88, smoothstep(190.0, 400.0, camDist) * (1.0 - vInZone));
        // Clear major/minor typographic hierarchy in mid-sky; balanced stately symmetry inside Zones!
        float tierScale = mix(1.12, 0.82, vTier * (1.0 - vInZone));
        float baseMetaSz = mix(aMeta.w, 3.05, vInZone * 0.78);
        float rawSz = baseMetaSz * uGlobalScale * farCompact * tierScale * (1.0 + isHover * 0.24 + isSent * 0.34 + lensBoost * 0.18);
        // Relaxed angular clamp in Zones & close-ups so kanji are genuinely commanding and crystal-readable!
        float maxAng = mix(mix(0.135, 0.24, isHover), 0.195, vInZone);
        float sz = min(rawSz, camDist * maxAng);
        sz *= mix(1.0, mix(0.60, 1.38, inZone), uZoneBlend);
        sz *= mix(1.0, 0.62, uFocusBlend);
        sz *= (1.0 - isSelf * smoothstep(0.10, 0.45, uFocusBlend));

        // a kanji that slides under a row of controls fades out whole; it is never cut in half by it
        float midY = projectionMatrix[1][1] * mvCenter.y / camDist;
        float halfY = projectionMatrix[1][1] * sz * 0.42 / camDist;
        float freeF = (1.0 - smoothstep(uClear.x - 0.01, uClear.x + 0.06, midY + halfY)) * smoothstep(uClear.y - 0.06, uClear.y + 0.01, midY - halfY);
        float midX = projectionMatrix[0][0] * mvCenter.x / camDist;
        float halfX = projectionMatrix[0][0] * sz * 0.42 / camDist;
        freeF *= 1.0 - step(uBar.x, midX + halfX) * step(midX - halfX, uBar.y) * smoothstep(uBar.z - 0.01, uBar.z + 0.05, midY + halfY);
        mvCenter.xy += position.xy * sz;
        vec4 clip = projectionMatrix * mvCenter;
        float ndcX = clip.x / max(0.001, clip.w);
        float ndcY = clip.y / max(0.001, clip.w);
        float topF   = 1.0 - smoothstep(0.76, 0.94, ndcY);
        float botF   = smoothstep(-0.95, -0.78, ndcY);
        float rightF = 1.0 - smoothstep(0.74, 0.86, ndcX);   // (the rail of heights has its names there)
        vEdgeFeather = mix(topF * botF * rightF, 1.0, vInZone) * freeF;
        gl_Position = clip;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform float uTime;
      uniform float uGoldGlow;

      varying vec2  vUv;
      varying vec4  vUvRect;
      varying vec2  vQuadUv;
      varying float vMastery;
      varying float vFound;
      varying float vCamDist;
      varying float vDepthFade;
      varying float vHover;
      varying float vFocusDim;
      varying float vTier;
      varying float vInZone;
      varying float vLensGlow;
      varying float vCoc;
      varying float vWarmCity;
      varying float vEdgeFeather;
      varying float vFrontFade;
      varying float vSentLit;
      varying float vWideBlend;

      float sampleGlyph(vec2 uv) {
        vec2 c = clamp(uv, vUvRect.xy + vUvRect.zw * 0.04, vUvRect.xy + vUvRect.zw * 0.96);
        return texture2D(uAtlas, c).a;
      }

      void main() {
        float sharpA = texture2D(uAtlas, vUv).a;
        float effCoc = vCoc * (1.0 - max(vHover, vSentLit) * 0.78);
        float glyphA = sharpA;

        if (effCoc > 0.06) {
          vec2 r1 = vUvRect.zw * (0.014 * effCoc);
          vec2 r2 = vUvRect.zw * (0.026 * effCoc);
          float bA = sharpA * 0.26
            + (sampleGlyph(vUv + vec2( r1.x, 0.0)) + sampleGlyph(vUv + vec2(-r1.x, 0.0))
             + sampleGlyph(vUv + vec2(0.0,  r1.y)) + sampleGlyph(vUv + vec2(0.0, -r1.y))) * 0.115
            + (sampleGlyph(vUv + vec2( r2.x,  r2.y)) + sampleGlyph(vUv + vec2(-r2.x,  r2.y))
             + sampleGlyph(vUv + vec2( r2.x, -r2.y)) + sampleGlyph(vUv + vec2(-r2.x, -r2.y))) * 0.070;
          glyphA = mix(sharpA, bA, effCoc * 0.86);
        }

        vec2 cUv = vQuadUv - 0.5;
        float rad = length(cUv);
        float starCore = exp(-rad * rad * 72.0);
        float isOwned   = step(0.75, vMastery);
        float isFragile = step(0.25, vMastery) * (1.0 - isOwned);

        float starBlend = smoothstep(185.0, 320.0, vCamDist) * (1.0 - vInZone) * (1.0 - vSentLit * 0.85);
        // Crisp 4-tap local dark ink backing behind sharp/in-zone strokes so kanji read with razor contrast!
        float inkBacking = 0.0;
        if (effCoc < 0.35 && starBlend < 0.5) {
          vec2 bo = vUvRect.zw * 0.016;
          inkBacking = max(max(sampleGlyph(vUv + vec2(bo.x, 0.0)), sampleGlyph(vUv - vec2(bo.x, 0.0))),
                           max(sampleGlyph(vUv + vec2(0.0, bo.y)), sampleGlyph(vUv - vec2(0.0, bo.y))));
        }
        float alpha = mix(max(glyphA, inkBacking * 0.52 * (0.45 + 0.55 * vInZone)), starCore * 0.82, starBlend);
        if (alpha < 0.014 || vEdgeFeather < 0.01 || vFrontFade < 0.015) discard;

        // V11 Bold High-Contrast Gofun Ivory (#F6F2E8), Moonlit Slate (#8AA3C0) & Kinpaku Gold (#F2D27C)
        vec3 gofunIvory  = vec3(0.965, 0.945, 0.900);
        vec3 moonSlate   = vec3(0.54, 0.64, 0.76);
        vec3 lanternWarm = vec3(0.92, 0.68, 0.40);

        float nearFocus = 1.0 - clamp(effCoc * 0.82, 0.0, 1.0);
        float tierLift  = max(vFound * 0.80, max(vInZone * 0.96, max(vHover, vSentLit)));
        vec3 baseCol = mix(moonSlate, gofunIvory, clamp(nearFocus * (0.42 + 0.58 * tierLift), 0.0, 1.0));
        baseCol = mix(baseCol, lanternWarm, vWarmCity * 0.26);

        // Owned antique kinpaku gold vs fragile warm amber breathing pulse!
        float shimmer = 0.96 + 0.04 * sin(uTime * 1.0 + vUv.x * 28.0);
        float fragilePulse = 0.74 + 0.26 * sin(uTime * 2.4 + vUv.y * 19.0);
        vec3 kinpakuCol = vec3(0.96, 0.83, 0.54) * shimmer * (0.94 + 0.12 * uGoldGlow);
        vec3 fragileCol = vec3(0.88, 0.56, 0.32) * fragilePulse;

        float goldAmt = clamp(isOwned * 0.94 + vFound * 0.14 + vLensGlow * 0.55, 0.0, 1.0);
        vec3 col = mix(baseCol, kinpakuCol, goldAmt * mix(0.55, 1.0, nearFocus));
        col = mix(col, fragileCol, isFragile * 0.85);

        // Apply subtle dark-indigo ink outline ONLY where backing extends outside the crisp stroke core
        vec3 darkInk = vec3(0.008, 0.018, 0.042);
        col = mix(darkInk, col, smoothstep(0.08, 0.42, mix(glyphA, 1.0, starBlend)));

        float halo = exp(-rad * rad * 13.0) * (0.09 * goldAmt * uGoldGlow + 0.03 * (1.0 - vTier) + vSentLit * 0.32 + vInZone * nearFocus * 0.06) * (1.0 - starBlend);
        col += mix(moonSlate, kinpakuCol, max(goldAmt, vSentLit)) * halo;
        col = min(col, vec3(0.99, 0.96, 0.90));
        col = mix(col, vec3(1.05, 0.94, 0.72), max(vHover * 0.72, vSentLit * 0.88));

        // Disciplined luminance separation so major/foundational glyphs & active Zones lead boldly!
        float maQuiet = mix(mix(0.54, 1.0, max(vFound, max(isOwned, isFragile))), 1.0, max(vInZone, max(vHover, vSentLit)));
        float tierBright = mix(1.0, 0.76, vTier) * maQuiet;
        float cocSoft = mix(1.0, mix(0.62, 0.38, vInZone), effCoc);
        float finalA = (alpha * tierBright * cocSoft + halo * 0.34) * vDepthFade * vFocusDim * vEdgeFeather * vFrontFade;
        finalA = clamp(finalA + max(vHover, vSentLit) * sharpA * 0.52, 0.0, 1.0);

        gl_FragColor = vec4(col, finalA);
      }
    `,
  });
}

// ============================================================================
// 7. RISING SKY-LANTERN ROOFTOP WORDS + CONSTELLATION COMPOUNDS + GRAMMAR + KANA
// ============================================================================
export function createVolumetricWordsMaterial(wordAtlas) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uAtlas: { value: wordAtlas },
      uTime: { value: 0 },
      uFocusBlend: { value: 0.0 },
      uActiveZone: { value: -1.0 },
      uZoneBlend: { value: 0.0 },
      uWordRange: { value: 210.0 },
      uGoldGlow: { value: 1.10 },
      uFocalDist: { value: 85.0 },
      uWideSkyBlend: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aUvRect;
      attribute vec3 aWorldPos;
      attribute vec4 aMeta;      // x: width, y: height, z: kind (0=everyday, 1=gold/rising, 2=kana, 3=grammar), w: constIdx
      attribute float aShow;     // 0..1: a rising word steps back where another, or a roof, stands in its place

      uniform float uTime;
      uniform float uFocusBlend;
      uniform float uActiveZone;
      uniform float uZoneBlend;
      uniform float uWordRange;
      uniform float uFocalDist;
      uniform float uWideSkyBlend;

      varying vec2  vUv;
      varying float vKind;
      varying float vAlpha;

      void main() {
        vUv = aUvRect.xy + uv * aUvRect.zw;
        vKind = aMeta.z;

        float inZone = 1.0 - step(0.5, abs(aMeta.w - uActiveZone));

        vec3 wp = aWorldPos;
        float ph = aWorldPos.x * 0.07 + aWorldPos.z * 0.05;
        float isStream = step(1.5, aMeta.z);
        float isRising = step(-2.5, aMeta.w) * step(aMeta.w, -1.5);
        float breath = mix(1.0, 0.16, inZone * uZoneBlend);

        float riseEnv = 1.0;
        if (isRising > 0.5) {
          float speed = 1.65 + fract(abs(ph)) * 1.25;
          float cycle = mod(wp.y - 30.0 + uTime * speed, 124.0);
          wp.y = 30.0 + cycle;
          wp.x += sin(uTime * 0.26 + ph + cycle * 0.038) * 2.2;
          wp.z += cos(uTime * 0.22 + ph + cycle * 0.028) * 1.8;
          riseEnv = smoothstep(0.0, 16.0, cycle) * (1.0 - smoothstep(94.0, 124.0, cycle));
        } else {
          wp.x += sin(uTime * 0.22 + ph) * mix(0.06, 0.9, isStream) * breath;
          wp.y += cos(uTime * 0.26 + ph) * mix(0.05, 0.5, isStream) * breath;
        }

        vec4 mvCenter = modelViewMatrix * vec4(wp, 1.0);
        float d = -mvCenter.z;
        if (d < 2.2) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        float isSpecial = step(0.5, aMeta.z);
        float isKana = step(1.5, aMeta.z) * (1.0 - step(2.5, aMeta.z));
        float isGram = step(2.5, aMeta.z);
        float maxD = mix(uWordRange * 0.65, uWordRange * 1.0, isSpecial)
          + isGram * 240.0
          + isRising * 120.0
          + inZone * uZoneBlend * 155.0;
        float nearFade = smoothstep(6.0, 18.0, d);
        float farFade = 1.0 - smoothstep(maxD * 0.45, maxD, d);
        float zoneDepthSoft = mix(
          1.0,
          clamp(1.0 - abs(d - uFocalDist) / 48.0, 0.04, 1.0) * (1.0 - smoothstep(8.0, 22.0, uFocalDist - d) * 0.96),
          inZone * uZoneBlend
        );
        // Step back cleanly in wide-sky view so minor floating words NEVER clutter the 8 realms & 24 titles!
        float wideClean = mix(1.0, 1.0 - uWideSkyBlend * 0.92, 1.0 - inZone * uZoneBlend);
        float zoneKeep = mix(1.0, inZone, uZoneBlend);
        float dim = mix(1.0, 0.03, uFocusBlend) * zoneKeep * zoneDepthSoft * riseEnv * wideClean;
        float baseOp = isKana > 0.5 ? 0.42 : isRising > 0.5 ? 0.78 : mix(0.68, 0.88, max(isSpecial, inZone * uZoneBlend));
        vAlpha = nearFade * farFade * dim * baseOp;

        float szClamp = isRising > 0.5 ? min(1.0, (d * 0.048) / max(0.01, aMeta.y)) : 1.0;
        // whole on the glass or not there: a word that the left edge would cut fades out
        float leftEnd = projectionMatrix[0][0] * (mvCenter.x - aMeta.x * szClamp * 0.5) / d;
        mvCenter.x += position.x * aMeta.x * szClamp;
        mvCenter.y += position.y * aMeta.y * szClamp;
        vec4 clip = projectionMatrix * mvCenter;
        float ndcX = clip.x / max(0.001, clip.w);
        float ndcY = clip.y / max(0.001, clip.w);
        float edgeF = (1.0 - smoothstep(0.74, 0.94, ndcY)) * (1.0 - smoothstep(0.78, 0.94, ndcX)) * smoothstep(-1.0, -0.94, leftEnd);
        vAlpha *= mix(edgeF, 1.0, inZone * uZoneBlend) * aShow;
        gl_Position = clip;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform float uGoldGlow;
      varying vec2  vUv;
      varying float vKind;
      varying float vAlpha;

      void main() {
        vec4 tex = texture2D(uAtlas, vUv);
        if (tex.a < 0.02 || vAlpha < 0.01) discard;
        vec3 everydayCol = vec3(0.84, 0.85, 0.88);
        vec3 goldCol     = vec3(0.94, 0.81, 0.54) * (0.92 + 0.10 * uGoldGlow);
        vec3 kanaCol     = vec3(0.56, 0.69, 0.84);
        vec3 gramCol     = vec3(0.46, 0.78, 0.72);
        vec3 col = vKind > 2.5 ? gramCol : (vKind > 1.5 ? kanaCol : (vKind > 0.5 ? goldCol : everydayCol));
        gl_FragColor = vec4(col, tex.a * vAlpha);
      }
    `,
  });
}

// ============================================================================
// 8. V10 BOLD WIDE-RANGE RADICAL SPIRIT ANCHORS (VISIBLE THROUGH d = 300..900+!)
//    - Solves John's uploaded screenshot: 24 Major Radical Spirits stay unmistakably readable at d=820!
//    - Screen-space adaptive size (40-72px visible cap height at d=820!)
//    - Subtle dark local halo + calligraphic Gofun/mineral body + antique Kinpaku upper-left edge!
// ============================================================================
export function createRadicalSpiritMaterial(wmAtlas) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uAtlas: { value: wmAtlas },
      uTime: { value: 0 },
      uOpacity: { value: 0.62 },
      uFocusBlend: { value: 0.0 },
      uActiveZone: { value: -1.0 },
      uZoneBlend: { value: 0.0 },
      uWideSkyBlend: { value: 0.0 },
      uSkyReveal: { value: 0.35 },
      uHoverConst: { value: -1.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec4  aUvRect;
      attribute vec3  aWorldPos;
      attribute vec3  aColor;
      attribute float aSize;
      attribute float aConstIdx;
      attribute float aWeight;   // 1.0 = one of 24 major anchors (top 3 per realm), 0..0.6 = secondary

      uniform float uTime;
      uniform float uFocusBlend;
      uniform float uActiveZone;
      uniform float uZoneBlend;
      uniform float uWideSkyBlend;
      uniform float uSkyReveal;
      uniform float uHoverConst;

      varying vec2  vUv;
      varying vec4  vUvRect;
      varying vec2  vLocalUv;
      varying vec3  vColor;
      varying float vFade;
      varying float vIsMajor;
      varying float vIsHover;

      void main() {
        vUv = aUvRect.xy + uv * aUvRect.zw;
        vUvRect = aUvRect;
        vLocalUv = uv;
        vColor = aColor;
        float isMajor = step(0.85, aWeight);
        float isHov = 1.0 - step(0.5, abs(aConstIdx - uHoverConst));
        float isActive = 1.0 - step(0.5, abs(aConstIdx - uActiveZone));
        vIsMajor = isMajor;
        vIsHover = isHov * (1.0 - uZoneBlend);

        vec3 wp = aWorldPos;
        wp.y += sin(uTime * 0.14 + aConstIdx * 0.7) * 0.65;

        vec4 mv = modelViewMatrix * vec4(wp, 1.0);
        float d = -mv.z;
        if (d < 18.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        float nearFade = smoothstep(30.0, 88.0, d);
        float farKeep  = (isMajor > 0.5 || isHov > 0.5)
          ? (1.0 - smoothstep(1350.0, 2000.0, d))
          : (1.0 - smoothstep(340.0, 680.0, d));
        float majorVis = mix(0.22 + aWeight * 0.24, 0.92, max(isMajor, isHov));
        float skyVis   = mix(0.12, 1.0, max(uSkyReveal, uWideSkyBlend));
        // Inside a Fractal Galaxy, fade spirit down to an ultra-quiet architectural shadow behind the whole spiral!
        float zoneVis = mix(1.0 - uZoneBlend, mix(0.0, 0.16, isActive), uZoneBlend);
        vFade = nearFade * farKeep * zoneVis * (1.0 - uFocusBlend) * majorVis * skyVis;

        float targetAng = (isMajor > 0.5 || isHov > 0.5)
          ? mix(0.052, 0.072, uWideSkyBlend)
          : mix(0.032, 0.030, uWideSkyBlend);
        float worldSz = max(aSize * 0.58, d * targetAng);
        worldSz = min(worldSz, d * 0.135);
        worldSz *= mix(1.0, 2.15, isActive * uZoneBlend);

        mv.xy += position.xy * worldSz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform float uOpacity;
      uniform float uWideSkyBlend;
      varying vec2  vUv;
      varying vec4  vUvRect;
      varying vec2  vLocalUv;
      varying vec3  vColor;
      varying float vFade;
      varying float vIsMajor;
      varying float vIsHover;

      float sA(vec2 o) {
        vec2 c = clamp(vUv + o * vUvRect.zw, vUvRect.xy + vUvRect.zw * 0.05, vUvRect.xy + vUvRect.zw * 0.95);
        return texture2D(uAtlas, c).a;
      }

      void main() {
        if (vFade < 0.01) discard;
        float edgeM = smoothstep(0.02, 0.11, vLocalUv.x) * smoothstep(0.98, 0.89, vLocalUv.x)
                    * smoothstep(0.02, 0.11, vLocalUv.y) * smoothstep(0.98, 0.89, vLocalUv.y);
        if (edgeM < 0.01) discard;

        float coreA = texture2D(uAtlas, vUv).a * edgeM;
        float bevelA = clamp(coreA - sA(vec2(0.014, -0.014)) * edgeM, 0.0, 1.0);
        if (coreA < 0.02) discard;

        vec3 mistSilver = vec3(0.62, 0.74, 0.88);
        vec3 kinpaku    = vec3(0.96, 0.82, 0.48);

        // V12 GOSSAMER INK-IN-STARLIGHT SPIRITS (barely-there whisper at rest ~0.11; awakens to ~0.58 gold on hover!)
        float grad = clamp(1.02 - (vLocalUv.x * 0.28 + (1.0 - vLocalUv.y) * 0.36), 0.36, 1.0);
        vec3 glyphCol = mix(vColor, mistSilver, 0.52) * grad + kinpaku * bevelA * (0.34 + vIsHover * 0.65);
        glyphCol = mix(glyphCol, kinpaku, vIsHover * 0.52);

        float majorAlpha = mix(0.10, 0.12, uWideSkyBlend);
        float minorAlpha = mix(0.07, 0.03, uWideSkyBlend);
        float baseAlpha = mix(minorAlpha, majorAlpha, vIsMajor);
        float outA = coreA * mix(baseAlpha, 0.58, vIsHover) * uOpacity * vFade;
        if (outA < 0.005) discard;
        gl_FragColor = vec4(glyphCol, clamp(outA, 0.0, 0.60));
      }
    `,
  });
}

// ============================================================================
// 9. SIGN-TO-SKY GOLDEN BÉZIER FILAMENT SHADER (DISTINCT FROM ORDINARY RIBBONS!)
// ============================================================================
export function createFilamentMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aT;
      varying float vT;
      void main() {
        vT = aT;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform float uOpacity;
      varying float vT;
      void main() {
        float head = 1.0 - smoothstep(uProgress - 0.10, uProgress + 0.02, vT);
        float pulse = exp(-pow(fract(vT - uTime * 0.45) - 0.5, 2.0) * 32.0);
        float endFade = smoothstep(0.0, 0.05, vT) * (1.0 - smoothstep(0.95, 1.0, vT));
        vec3 vermilion = vec3(0.84, 0.32, 0.22);
        vec3 gold = vec3(0.96, 0.82, 0.48);
        vec3 col = mix(vermilion, gold, smoothstep(0.15, 0.75, vT)) * (0.90 + 0.52 * pulse);
        float a = head * endFade * (0.50 + 0.50 * pulse) * uOpacity;
        if (a < 0.01) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
  });
}

// ============================================================================
// 10. LIVING READING SENTENCE SILK BEAM SHADER
// ============================================================================
export function createSentenceBeamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aT;
      varying float vT;
      void main() {
        vT = aT;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform float uOpacity;
      varying float vT;
      void main() {
        float trail = (1.0 - smoothstep(uProgress - 0.04, uProgress + 0.02, vT))
                    * smoothstep(uProgress - 0.52, uProgress - 0.08, vT);
        float tip = exp(-pow((vT - uProgress) * 28.0, 2.0));
        vec3 kinpaku = vec3(0.96, 0.84, 0.56);
        vec3 shuTip  = vec3(0.96, 0.46, 0.32);
        vec3 col = mix(kinpaku, shuTip, tip * 0.65) * (0.92 + 0.65 * tip);
        float a = (trail * 0.58 + tip * 0.95) * uOpacity;
        if (a < 0.01) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
  });
}
