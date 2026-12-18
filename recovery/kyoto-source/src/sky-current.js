import * as THREE from 'three';

/* ------------------------------------------------------------------
 * A single open centripetal Catmull-Rom sweep through the realm centres.
 * The curve is C1 at every control point (no seam on the spine) and is
 * sampled analytically whenever the sky-current ribbon is woven below.
 * ------------------------------------------------------------------ */

const TAU = Math.PI * 2;
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const X_AXIS = new THREE.Vector3(1, 0, 0);

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth01 = (x) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
const fract = (x) => x - Math.floor(x);
const hash1 = (x) => fract(Math.sin(x * 127.1 + 311.7) * 43758.5453123);
const fineNoise = (x) => {
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  return hash1(i) * (1 - s) + hash1(i + 1) * s;
};

function makeSampler(realms) {
  const pts = (Array.isArray(realms) ? realms : []).map((realm) => {
    const centre = realm && realm.center;
    if (!centre) return new THREE.Vector3();
    if (Array.isArray(centre) || ArrayBuffer.isView(centre)) {
      return new THREE.Vector3(centre[0] || 0, centre[1] || 0, centre[2] || 0);
    }
    return new THREE.Vector3(centre.x || 0, centre.y || 0, centre.z || 0);
  });
  const n = pts.length;

  return function sample(t) {
    if (n === 0) return new THREE.Vector3();
    if (n === 1) return pts[0].clone();

    const s = clamp01(t) * (n - 1);
    const knot = Math.round(s);
    if (Math.abs(s - knot) < 1e-10) return pts[knot].clone();

    const i = Math.min(n - 2, Math.floor(s));
    const u = s - i;
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p0 = i > 0
      ? pts[i - 1]
      : p1.clone().multiplyScalar(2).sub(p2);
    const p3 = i + 2 < n
      ? pts[i + 2]
      : p2.clone().multiplyScalar(2).sub(p1);

    const d01 = Math.max(1e-5, p0.distanceTo(p1));
    const d12 = Math.max(1e-5, p1.distanceTo(p2));
    const d23 = Math.max(1e-5, p2.distanceTo(p3));
    const a = 0.5;
    const t0 = 0;
    const t1 = t0 + Math.pow(d01, a);
    const t2 = t1 + Math.pow(d12, a);
    const t3 = t2 + Math.pow(d23, a);
    const tt = t1 + u * (t2 - t1);

    const inv01 = 1 / (t1 - t0);
    const inv12 = 1 / (t2 - t1);
    const inv23 = 1 / (t3 - t2);
    const inv02 = 1 / (t2 - t0);
    const inv13 = 1 / (t3 - t1);

    const a1 = p0.clone().multiplyScalar((t1 - tt) * inv01)
      .addScaledVector(p1, (tt - t0) * inv01);
    const a2 = p1.clone().multiplyScalar((t2 - tt) * inv12)
      .addScaledVector(p2, (tt - t1) * inv12);
    const a3 = p2.clone().multiplyScalar((t3 - tt) * inv23)
      .addScaledVector(p3, (tt - t2) * inv23);

    const b1 = a1.multiplyScalar((t2 - tt) * inv02)
      .addScaledVector(a2, (tt - t0) * inv02);
    const b2 = a2.multiplyScalar((t3 - tt) * inv13)
      .addScaledVector(a3, (tt - t1) * inv13);

    return b1.multiplyScalar((t2 - tt) * inv12)
      .addScaledVector(b2, (tt - t1) * inv12);
  };
}

/** Sample the open sweep. Passing a knot time returns the real centre. */
export function sampleCurrent(realms, t) {
  return makeSampler(realms)(t);
}

/* ------------------------------------------------------------------
 * Ribbon construction: four broad silk leaves and seven fine gold glints.
 * Every leaf is a cross-swept strip with its own depth, tilt, lateral drift,
 * width breath, cross-camber and fine frayed edge. All leaves are indexed
 * into two meshes so the entire atmosphere costs two draws.
 * ------------------------------------------------------------------ */

const U_SEGMENTS = 192;
const U_ACROSS = 7;
const GOLD_SEGMENTS = 112;
const GOLD_ACROSS = 3;

const broadLeaves = [
  { width: 34, depth: -62, offsetN: 21, offsetB: 15, swayFreq: 0.71, swayFreq2: 1.37,
    liftFreq: 0.53, depthFreq: 0.47, depthSway: 12, phase: 0.07, phase2: 0.31, phase3: 0.61,
    widthFreq: 3.1, pinchFreq: 1.13, tilt: -0.21, twist: 0.34, curl: 4.6, curl2: 2.4,
    curlFreq: 1.11, fold: 5.0, fray: 1.15, frayFreq: 83, tone: 0.13, seed: 0.37 },
  { width: 27, depth: -96, offsetN: -17, offsetB: 12, swayFreq: 0.63, swayFreq2: 1.19,
    liftFreq: 0.59, depthFreq: 0.39, depthSway: 10, phase: 0.46, phase2: 0.14, phase3: 0.82,
    widthFreq: 2.6, pinchFreq: 1.41, tilt: 0.17, twist: -0.29, curl: 3.4, curl2: 2.0,
    curlFreq: 0.93, fold: 4.2, fray: 1.0, frayFreq: 91, tone: 0.39, seed: 1.73 },
  { width: 42, depth: -135, offsetN: 14, offsetB: -18, swayFreq: 0.49, swayFreq2: 1.47,
    liftFreq: 0.43, depthFreq: 0.51, depthSway: 15, phase: 0.23, phase2: 0.67, phase3: 0.05,
    widthFreq: 3.7, pinchFreq: 0.89, tilt: -0.33, twist: 0.41, curl: 5.6, curl2: 3.1,
    curlFreq: 1.29, fold: 6.4, fray: 1.3, frayFreq: 74, tone: 0.61, seed: 3.11 },
  { width: 24, depth: -177, offsetN: -11, offsetB: -14, swayFreq: 0.57, swayFreq2: 1.29,
    liftFreq: 0.67, depthFreq: 0.45, depthSway: 9, phase: 0.78, phase2: 0.42, phase3: 0.36,
    widthFreq: 2.9, pinchFreq: 1.27, tilt: 0.28, twist: -0.37, curl: 3.1, curl2: 1.7,
    curlFreq: 1.07, fold: 3.7, fray: 0.9, frayFreq: 88, tone: 0.82, seed: 4.49 },
];

const goldLeaves = [
  { width: 1.35, depth: -60, offsetN: 16, offsetB: 11, swayFreq: 0.83, swayFreq2: 1.53,
    liftFreq: 0.61, depthFreq: 0.55, depthSway: 7, phase: 0.12, phase2: 0.76, phase3: 0.28,
    widthFreq: 4.3, pinchFreq: 1.71, tilt: -0.36, twist: 0.31, curl: 1.0, curl2: 0.7,
    curlFreq: 1.37, fold: 0.8, fray: 0.28, frayFreq: 97, tone: 0.96, seed: 5.23 },
  { width: 0.82, depth: -68, offsetN: -19, offsetB: 9, swayFreq: 0.73, swayFreq2: 1.43,
    liftFreq: 0.51, depthFreq: 0.43, depthSway: 6, phase: 0.39, phase2: 0.22, phase3: 0.69,
    widthFreq: 5.1, pinchFreq: 1.39, tilt: 0.22, twist: -0.27, curl: 0.82, curl2: 0.56,
    curlFreq: 1.19, fold: 0.65, fray: 0.2, frayFreq: 103, tone: 0.9, seed: 6.71 },
  { width: 2.1, depth: -91, offsetN: 7, offsetB: -15, swayFreq: 0.61, swayFreq2: 1.61,
    liftFreq: 0.57, depthFreq: 0.49, depthSway: 8, phase: 0.68, phase2: 0.51, phase3: 0.17,
    widthFreq: 3.8, pinchFreq: 1.87, tilt: -0.19, twist: 0.35, curl: 1.2, curl2: 0.8,
    curlFreq: 1.33, fold: 1.1, fray: 0.32, frayFreq: 89, tone: 0.99, seed: 8.17 },
  { width: 0.62, depth: -113, offsetN: -10, offsetB: -10, swayFreq: 0.91, swayFreq2: 1.31,
    liftFreq: 0.47, depthFreq: 0.37, depthSway: 5, phase: 0.19, phase2: 0.83, phase3: 0.47,
    widthFreq: 5.7, pinchFreq: 1.57, tilt: 0.32, twist: -0.33, curl: 0.7, curl2: 0.45,
    curlFreq: 1.47, fold: 0.5, fray: 0.16, frayFreq: 109, tone: 0.88, seed: 9.43 },
  { width: 1.65, depth: -132, offsetN: 22, offsetB: 6, swayFreq: 0.55, swayFreq2: 1.21,
    liftFreq: 0.63, depthFreq: 0.53, depthSway: 7, phase: 0.57, phase2: 0.33, phase3: 0.91,
    widthFreq: 4.9, pinchFreq: 1.09, tilt: -0.29, twist: 0.29, curl: 1.05, curl2: 0.64,
    curlFreq: 1.23, fold: 0.9, fray: 0.25, frayFreq: 94, tone: 0.94, seed: 11.29 },
  { width: 0.95, depth: -151, offsetN: -14, offsetB: 14, swayFreq: 0.79, swayFreq2: 1.69,
    liftFreq: 0.41, depthFreq: 0.41, depthSway: 6, phase: 0.84, phase2: 0.62, phase3: 0.13,
    widthFreq: 4.1, pinchFreq: 1.63, tilt: 0.25, twist: -0.31, curl: 0.78, curl2: 0.5,
    curlFreq: 1.41, fold: 0.72, fray: 0.18, frayFreq: 101, tone: 0.92, seed: 12.77 },
  { width: 1.15, depth: -169, offsetN: 4, offsetB: -11, swayFreq: 0.67, swayFreq2: 1.11,
    liftFreq: 0.69, depthFreq: 0.59, depthSway: 5, phase: 0.31, phase2: 0.91, phase3: 0.53,
    widthFreq: 5.3, pinchFreq: 1.49, tilt: -0.24, twist: 0.33, curl: 0.9, curl2: 0.58,
    curlFreq: 1.31, fold: 0.8, fray: 0.22, frayFreq: 87, tone: 0.91, seed: 14.13 },
];

const scratchFrame = {
  p: new THREE.Vector3(),
  t: new THREE.Vector3(),
  n: new THREE.Vector3(),
  b: new THREE.Vector3(),
};

function frameAt(sampler, u, target) {
  const eps = 1.5e-3;
  const p = sampler(u);
  const a = sampler(Math.max(0, u - eps));
  const b = sampler(Math.min(1, u + eps));
  const tangent = b.sub(a);
  if (tangent.lengthSq() < 1e-12) tangent.set(1, 0, 0);
  tangent.normalize();
  target.t.copy(tangent);
  target.p.copy(p);
  target.n.crossVectors(tangent, Z_AXIS);
  if (target.n.lengthSq() < 1e-10) target.n.crossVectors(tangent, X_AXIS);
  target.n.normalize();
  target.b.crossVectors(tangent, target.n).normalize();
  return target;
}

function leafCentre(spec, u, frame, out) {
  const s1 = Math.sin(TAU * (u * spec.swayFreq + spec.phase) + spec.seed * 2.1);
  const s2 = Math.cos(TAU * (u * spec.swayFreq2 + spec.phase2) + spec.seed * 1.7);
  const s3 = Math.sin(TAU * (u * spec.liftFreq + spec.phase3) + spec.seed * 0.9);
  const nOff = spec.offsetN * (0.58 * s1 + 0.42 * s2) + 4.2 * Math.sin(TAU * u * 2.31 + spec.seed);
  const bOff = spec.offsetB * (0.58 * s2 - 0.42 * s1) + 3.4 * Math.cos(TAU * u * 1.73 + spec.seed * 3.0);
  out.copy(frame.p)
    .addScaledVector(frame.n, nOff)
    .addScaledVector(frame.b, bOff);
  out.z += spec.depth + spec.depthSway * Math.sin(TAU * (u * spec.depthFreq + spec.phase) + spec.seed);
  return out;
}

function leafWidth(spec, u) {
  const tip = smooth01(u / 0.055) * smooth01((1 - u) / 0.075);
  const swell = fineNoise(u * spec.widthFreq + spec.seed * 13.0);
  const pinch = 0.5 + 0.5 * Math.sin(TAU * (u * spec.pinchFreq + spec.phase2) + 1.3);
  return spec.width * tip * (0.43 + 0.57 * swell) * (0.78 + 0.22 * pinch);
}

function makeRibbonGeometry(sampler, specs, segments, across) {
  const rows = segments + 1;
  const total = specs.length * rows * across;
  const positions = new Float32Array(total * 3);
  const uvs = new Float32Array(total * 2);
  const tones = new Float32Array(total);
  const seeds = new Float32Array(total);
  const index = new Uint16Array(specs.length * segments * (across - 1) * 6);

  const centre = new THREE.Vector3();
  const widthDir = new THREE.Vector3();
  const vertex = new THREE.Vector3();
  let indexAt = 0;

  for (let leaf = 0; leaf < specs.length; leaf++) {
    const spec = specs[leaf];
    const base = leaf * rows * across;

    for (let row = 0; row < rows; row++) {
      const u = row / segments;
      const frame = frameAt(sampler, u, scratchFrame);
      leafCentre(spec, u, frame, centre);
      const width = leafWidth(spec, u);
      const angle = spec.tilt
        + spec.twist * Math.sin(TAU * (u + spec.phase))
        + 0.16 * Math.sin(TAU * u * 1.7 + spec.seed);
      widthDir.copy(frame.n).multiplyScalar(Math.cos(angle))
        .addScaledVector(frame.b, Math.sin(angle));

      for (let col = 0; col < across; col++) {
        const v = across === 1 ? 0.5 : col / (across - 1);
        const vv = v - 0.5;
        const edge = Math.abs(vv) * 2;
        const camber = 0.5 - Math.abs(vv);
        const fray = spec.fray * edge * edge * edge
          * (fineNoise(u * spec.frayFreq + spec.seed * 7.0) - 0.5);
        const side = vv * width + fray;
        const curl = spec.curl * camber
          * Math.sin(TAU * (u * spec.curlFreq + spec.phase) + spec.seed * 2.0)
          + spec.curl2 * Math.sin(TAU * (u * 0.8 + vv * 0.7) + spec.seed);
        const fold = spec.fold * vv * vv
          * Math.sin(TAU * (u * 0.6 + spec.phase2) + spec.seed * 4.0);

        vertex.copy(centre)
          .addScaledVector(widthDir, side)
          .addScaledVector(frame.b, curl)
          .addScaledVector(frame.n, fold);

        const at = base + row * across + col;
        positions[at * 3] = vertex.x;
        positions[at * 3 + 1] = vertex.y;
        positions[at * 3 + 2] = vertex.z;
        uvs[at * 2] = u;
        uvs[at * 2 + 1] = v;
        tones[at] = spec.tone;
        seeds[at] = spec.seed;
      }

      if (row < segments) {
        for (let col = 0; col < across - 1; col++) {
          const a = base + row * across + col;
          const b = a + 1;
          const c = a + across;
          const d = c + 1;
          index[indexAt++] = a;
          index[indexAt++] = c;
          index[indexAt++] = b;
          index[indexAt++] = b;
          index[indexAt++] = c;
          index[indexAt++] = d;
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('aTone', new THREE.BufferAttribute(tones, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

/* ------------------------------------------------------------------
 * GLSL: unlit additive silk. Long tangential fibres are formed by a
 * high-frequency v term; torn edges, transparent windows and rare mica
 * are gated by smooth deterministic functions. The gold leaves take a
 * separate branch to become sparse, filament-lit bronze shards.
 * ------------------------------------------------------------------ */

const vertexShader = /* glsl */ `
  attribute float aTone;
  attribute float aSeed;

  varying vec2 vUv;
  varying float vTone;
  varying float vSeed;
  varying float vDepth;

  void main() {
    vUv = uv;
    vTone = aTone;
    vSeed = aSeed;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uFade;
  uniform float uLight;
  uniform float uGold;
  uniform float uOpacity;

  varying vec2 vUv;
  varying float vTone;
  varying float vSeed;
  varying float vDepth;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float hash11(float n) {
    return fract(sin(n * 127.1 + 311.7) * 43758.5453123);
  }

  float noise11(float x) {
    float i = floor(x);
    float f = fract(x);
    float s = f * f * (3.0 - 2.0 * f);
    return mix(hash11(i), hash11(i + 1.0), s);
  }

  float silkWobble(float x, float seed) {
    return 0.5 + 0.5 * sin(x + seed * 6.2831853 + 1.7 * sin(x * 0.37 + seed * 11.0));
  }

  void main() {
    float u = clamp(vUv.x, 0.0, 1.0);
    float v = clamp(vUv.y, 0.0, 1.0);
    float edge = min(v, 1.0 - v);
    float seed = vSeed;

    float coarse = silkWobble(u * 11.0, seed);
    float thread = pow(0.5 + 0.5 * sin(v * 38.0 + 1.7 * sin(u * 11.0 + seed * 7.0)), 5.0);
    float micro = pow(0.5 + 0.5 * sin(v * 103.0 + 2.9 * sin(u * 7.0 + seed * 4.0) + u * 0.7), 15.0);
    float tip = smoothstep(0.0, 0.045, u) * smoothstep(0.0, 0.06, 1.0 - u);

    vec3 colour;
    float alpha;

    if (uGold > 0.5) {
      // Sparse antique-gold shards with a narrow filament core.
      float shard = smoothstep(0.54, 0.80,
        mix(noise11(u * 31.0 + seed * 17.0),
            noise11(u * 79.0 + seed * 5.0 + v * 2.0), 0.42));
      float fleck = smoothstep(0.38, 0.72,
        noise11(u * 113.0 + seed * 3.0 + 2.2 * noise11(v * 6.0 + seed)));
      float feather = smoothstep(0.01, 0.34, edge);
      float core = pow(1.0 - abs(v * 2.0 - 1.0), 2.1);
      float filament = pow(0.5 + 0.5 * sin(v * 57.0 + u * 1.1 + seed * 9.0), 9.0);
      alpha = tip * feather * (0.18 + 0.82 * shard) * (0.34 + 0.66 * fleck)
        * (0.34 + 0.66 * core) * uOpacity;
      colour = mix(vec3(0.46, 0.19, 0.035), vec3(1.0, 0.64, 0.17),
        0.28 + 0.56 * core + 0.22 * shard);
      colour += vec3(0.62, 0.39, 0.13) * filament * (0.35 + 0.65 * shard);
    } else {
      // Torn, feathered silk edge with a slowly flowing transparent veil.
      float tear = 0.030 + 0.085 * noise11(u * 9.0 + seed * 6.7)
        + 0.018 * sin(u * 61.0 + seed * 5.0);
      float body = smoothstep(tear, tear + 0.16, edge);
      body *= tip;

      float veil = smoothstep(0.62, 0.92,
        noise11(u * 23.0 + seed * 5.1 + 1.4 * noise11(v * 4.2 + seed)));
      body *= 1.0 - 0.44 * veil;
      body *= clamp(0.55 + 0.62 * thread + 0.16 * micro, 0.0, 1.35);

      vec3 deep = mix(vec3(0.016, 0.044, 0.245), vec3(0.022, 0.10, 0.40),
        0.5 + 0.5 * sin(u * 4.1 + seed * 3.0));
      vec3 turquoise = mix(vec3(0.016, 0.27, 0.30), vec3(0.032, 0.43, 0.42), coarse);
      vec3 mutedPeacock = vec3(0.028, 0.19, 0.185);
      vec3 mutedOchre = vec3(0.30, 0.17, 0.055);

      float palette = clamp(vTone + 0.26 * coarse + 0.10 * thread, 0.0, 1.0);
      colour = mix(deep, turquoise, smoothstep(0.16, 0.88, palette));
      colour = mix(colour, mix(mutedPeacock, mutedOchre, smoothstep(0.42, 0.95, palette)),
        uLight * 0.58);

      float irid = 0.5 + 0.5 * sin(u * 2.7 + v * 3.5 + seed * 14.0 - uTime * 0.032);
      colour += vec3(-0.010, 0.035, 0.045) * (irid - 0.5);
      float goldTrace = smoothstep(0.78, 1.0, thread) * smoothstep(0.10, 0.55, edge);
      colour = mix(colour, vec3(0.48, 0.235, 0.055), goldTrace * 0.16);

      vec2 cell = vec2(u * 640.0, v * 46.0 + seed * 37.0);
      float dust = hash21(floor(cell));
      float mica = smoothstep(0.985, 1.0, dust) * smoothstep(0.05, 0.45, edge);
      colour += vec3(0.68, 0.57, 0.39) * mica * 0.9;
      alpha = body * uOpacity + mica * 0.10;
    }

    // A barely perceptible depth wash keeps the layered leaves readable.
    colour *= mix(0.82, 1.06, smoothstep(80.0, 360.0, vDepth));
    gl_FragColor = vec4(colour, clamp(alpha * uFade, 0.0, 1.0));
  }
`;

function makeMaterial(gold, opacity) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFade: { value: 0 },
      uLight: { value: 0 },
      uGold: { value: gold ? 1 : 0 },
      uOpacity: { value: opacity },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    forceSinglePass: true,
    toneMapped: false,
  });
}

export function createSkyCurrent(realms) {
  const sampler = makeSampler(realms);
  const root = new THREE.Group();
  root.name = 'sky-current';
  root.visible = false;

  const broadGeometry = makeRibbonGeometry(sampler, broadLeaves, U_SEGMENTS, U_ACROSS);
  const goldGeometry = makeRibbonGeometry(sampler, goldLeaves, GOLD_SEGMENTS, GOLD_ACROSS);
  const broadMaterial = makeMaterial(false, 0.20);
  const goldMaterial = makeMaterial(true, 0.82);

  const broadMesh = new THREE.Mesh(broadGeometry, broadMaterial);
  broadMesh.name = 'sky-current-silk';
  broadMesh.frustumCulled = false;
  broadMesh.renderOrder = 1;

  const goldMesh = new THREE.Mesh(goldGeometry, goldMaterial);
  goldMesh.name = 'sky-current-glints';
  goldMesh.frustumCulled = false;
  goldMesh.renderOrder = 2;

  root.add(broadMesh, goldMesh);

  let disposed = false;

  function update(state = {}) {
    if (disposed) return;
    state = state || {};
    const sky = state.sky === undefined ? 1 : state.sky;
    const zone = state.zone === undefined ? 0 : state.zone;
    const focus = state.focus === undefined ? 0 : state.focus;
    const galaxy = state.galaxy === undefined ? true : state.galaxy;
    const reduced = state.reduced === true;
    const light = state.light === true;
    const time = Number.isFinite(state.time) ? state.time : 0;

    const visibility = galaxy === false
      ? 0
      : smooth01(sky) * (1 - smooth01(zone)) * (1 - smooth01(focus));

    for (const material of [broadMaterial, goldMaterial]) {
      const uniforms = material.uniforms;
      uniforms.uFade.value = visibility;
      uniforms.uLight.value = light ? 1 : 0;
      if (!reduced) uniforms.uTime.value = time;
    }
    root.visible = visibility > 0.002;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    root.visible = false;
    broadGeometry.dispose();
    goldGeometry.dispose();
    broadMaterial.dispose();
    goldMaterial.dispose();
    root.clear();
  }

  return { root, update, dispose };
}
