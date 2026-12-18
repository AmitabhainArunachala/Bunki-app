// One physical coordinate system for the five box bodies and their reflected windows.
// The door panes span canvas y 20..68. Seated windows span 22..66. Both centre on row 44.
export const COACH = Object.freeze({length:12.2, pitch:12.6, height:2.95, depth:2.5, halfCount:2});
export const WINDOW_V = 1 - 44 / 128;
export const WINDOW_Y = (WINDOW_V - 0.5) * COACH.height;

export function trainPosition(t, still) {
  return still ? 0 : ((t * 5.8 + 56) % 148) - 74;
}

export function closestCarOffset(dx) {
  return Math.max(-COACH.halfCount, Math.min(COACH.halfCount, Math.round(dx / COACH.pitch))) * COACH.pitch;
}

// Integrate each pane group into one broad source for diffuse receivers. No narrow window flicker.
// The light is already zero before the nearest-car index switches in the 40 cm coupling gap.
export function carriageLight(trainX, sampleX) {
  const dx = sampleX - trainX;
  const d = Math.abs(dx - closestCarOffset(dx));
  const u = Math.min(1, Math.max(0, (COACH.length * 0.5 - d) / 2.5));
  return u * u * (3 - 2 * u);
}

// A sign sees the train through the mouth of the 7 m lane at z=-42.
// Along the crossing itself the shop instead sees the track directly.
export function receiver(x, z, trackZ) {
  const dz = z - trackZ;
  const opening = Math.min(1, Math.max(0, (z + 42) / 14));
  const axis = x * (trackZ + 42) / Math.max(14, z + 42);
  return {
    sampleX: x + (axis - x) * opening,
    strength: dz > 0 ? 1 / (1 + 0.00016 * dz * dz) : 0,
  };
}

// Reuse the visible car texture and the existing coloured ink. Dark strokes stay dark.
// Values are linear-light gains, always applied to the original pigment, never compounded.
export function catchLetter(material, x, z, trackZ) {
  const pigment = material.emissiveMap === material.map ? material.emissive : material.color;
  const { r, g, b } = pigment;
  const { sampleX, strength } = receiver(x, z, trackZ);
  return (trainX, fade) => {
    const light = carriageLight(trainX, sampleX) * strength * fade;
    pigment.setRGB(r * (1 + 0.18 * light), g * (1 + 0.095 * light), b * (1 + 0.026 * light));
  };
}

// WebGL 2. A reflected ray meets the occupied side of the viaduct, in metres.
// The explicit mip level softens narrow mullions without a second render or dependent gradients.
export const carriageGLSL = /* glsl */ `
  uniform vec4 uCoach;
  uniform sampler2D uCoachMap;
  vec3 coachImage(vec3 origin, vec3 ray, float blur) {
    float span = origin.z - uCoach.z;
    if (span <= 3.0 || ray.z >= -0.03 || uCoach.w <= 0.0) return vec3(0.0);
    vec2 hit = origin.xy + ray.xy * (span / -ray.z);
    float band = 0.52 + blur * span;
    float high = abs(hit.y - uCoach.y) / band;
    float dx = hit.x - uCoach.x;
    if (high >= 1.0 || abs(dx) >= ${(COACH.pitch * COACH.halfCount + COACH.length * 0.5).toFixed(2)}) return vec3(0.0);

    // Intersection with the near mouth of the alley. A ray through a shop wall has no glint.
    float atMouth = mix(origin.x, hit.x, clamp((origin.z + 42.0) / span, 0.0, 1.0));
    float mouth = smoothstep(-42.0, -40.0, origin.z) * smoothstep(3.0, 3.65, abs(atMouth));
    // The parapet is about one metre in front of the glass, its top at y=13.8.
    float clearance = smoothstep(13.76, 14.05, mix(uCoach.y, origin.y, 1.0 / span));
    float body = dx - ${COACH.pitch.toFixed(2)} * floor(dx / ${COACH.pitch.toFixed(2)} + 0.5);
    float u = body / ${COACH.length.toFixed(2)} + 0.5;
    if (u <= 0.0 || u >= 1.0 || mouth >= 1.0 || clearance <= 0.0) return vec3(0.0);
    vec3 pane = textureLod(uCoachMap, vec2(u, ${WINDOW_V.toFixed(5)}), 2.0).rgb;
    float opening = smoothstep(0.12, 0.47, pane.r);
    float footprint = 1.0 - smoothstep(0.0, 1.0, high);
    return pane * (uCoach.w * footprint * opening * clearance * (1.0 - mouth));
  }
`;
