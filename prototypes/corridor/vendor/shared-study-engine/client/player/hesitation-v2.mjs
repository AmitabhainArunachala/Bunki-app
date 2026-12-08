/** Pure, non-mutating per-modality hesitation evidence engine (hesitation-evidence-v2).
 *
 * Evidence-only: NEVER mutates FSRS ratings, intervals, stability, difficulty, or due dates.
 * - Tracks per-modality baselines strictly independently (never cross-contaminating modalities).
 * - Binds timing strictly to first reveal / first answer.
 * - Permanently invalidates samples on background suspend / visibility hidden (e.g. iOS 30s suspend)
 *   or |Δwall - Δmonotonic| > 1500 ms clock jump, including final-interval heartbeat checks.
 * - Requires >= 20 distinct valid reviews per modality before emitting calibrated hesitation bands.
 * - Preserves unknown keys and future format versions opaquely byte-for-byte without stripping.
 */

export const HESITATION_V2_FORMAT = 'hesitation-evidence-v2';
export const HESITATION_V2_MIN_SAMPLES = 20;
export const HESITATION_V2_CLOCK_JUMP_MS = 1500;
export const HESITATION_V2_DEFAULT_HEARTBEAT_GAP_MS = 5000;
export const CHOSEN_RATING_POLICY = 'chosen-v1';

const deepFreeze = (value) => {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
};

const finiteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

function quantile(sorted, p) {
  if (!sorted.length) return null;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return Math.round(sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo));
}

/**
 * Inspect monotonic & wall-clock bounds plus optional heartbeat intervals.
 * Any background suspend, visibility hidden transition, or |Δwall - Δmonotonic| > 1500 ms
 * permanently invalidates the sample so it can NEVER enter a baseline or percentile.
 */
function detectTimingInvalidation({
  monotonicStartMs,
  monotonicBoundMs,
  wallStartMs,
  wallBoundMs,
  visibilityHidden = false,
  backgroundSuspended = false,
  heartbeats = null,
  heartbeatSummary = null,
  invalidReasonOverride = null,
  maxHeartbeatGapMs = HESITATION_V2_DEFAULT_HEARTBEAT_GAP_MS,
}) {
  if (typeof invalidReasonOverride === 'string' && invalidReasonOverride.trim()) {
    return { valid: false, invalidReason: invalidReasonOverride.trim(), wallDriftMs: null };
  }
  if (backgroundSuspended === true || visibilityHidden === true) {
    return { valid: false, invalidReason: 'background-suspend', wallDriftMs: null };
  }
  if (
    !finiteNumber(monotonicStartMs) ||
    !finiteNumber(monotonicBoundMs) ||
    !finiteNumber(wallStartMs) ||
    !finiteNumber(wallBoundMs)
  ) {
    return { valid: false, invalidReason: 'clock-jump', wallDriftMs: null };
  }
  const monotonicDelta = monotonicBoundMs - monotonicStartMs;
  const wallDelta = wallBoundMs - wallStartMs;
  if (monotonicDelta < 0 || wallDelta < 0) {
    return {
      valid: false,
      invalidReason: 'clock-jump',
      wallDriftMs: Math.round(wallDelta - monotonicDelta),
    };
  }
  const totalDrift = wallDelta - monotonicDelta;
  if (Math.abs(totalDrift) > HESITATION_V2_CLOCK_JUMP_MS) {
    return {
      valid: false,
      invalidReason: 'clock-jump',
      wallDriftMs: Math.round(totalDrift),
    };
  }
  if (Array.isArray(heartbeats)) {
    let prevMono = monotonicStartMs;
    let prevWall = wallStartMs;
    for (const beat of heartbeats) {
      if (!beat || typeof beat !== 'object' || !finiteNumber(beat.monotonicMs) || !finiteNumber(beat.wallMs)) {
        return { valid: false, invalidReason: 'clock-jump', wallDriftMs: Math.round(totalDrift) };
      }
      // Ignore heartbeats occurring strictly after the first-reveal/first-answer bound
      // (including post-reveal hide/suspend transitions), without hiding later in-window beats.
      if (beat.monotonicMs > monotonicBoundMs) continue;
      if (beat.monotonicMs < monotonicStartMs || beat.wallMs < wallStartMs) {
        return { valid: false, invalidReason: 'clock-jump', wallDriftMs: Math.round(totalDrift) };
      }
      if (beat.hidden === true || beat.backgroundSuspended === true) {
        return {
          valid: false,
          invalidReason: 'background-suspend',
          wallDriftMs: Math.round(totalDrift),
        };
      }
      const dMono = beat.monotonicMs - prevMono;
      const dWall = beat.wallMs - prevWall;
      if (dMono < 0 || dWall < 0) {
        return {
          valid: false,
          invalidReason: 'clock-jump',
          wallDriftMs: Math.round(dWall - dMono),
        };
      }
      if (Math.abs(dWall - dMono) > HESITATION_V2_CLOCK_JUMP_MS) {
        return {
          valid: false,
          invalidReason:
            dWall > HESITATION_V2_CLOCK_JUMP_MS && dMono < dWall - HESITATION_V2_CLOCK_JUMP_MS
              ? 'background-suspend'
              : 'clock-jump',
          wallDriftMs: Math.round(dWall - dMono),
        };
      }
      if (finiteNumber(maxHeartbeatGapMs) && maxHeartbeatGapMs > 0 && (dWall > maxHeartbeatGapMs || dMono > maxHeartbeatGapMs)) {
        return {
          valid: false,
          invalidReason: 'background-suspend',
          wallDriftMs: Math.round(dWall - dMono),
        };
      }
      prevMono = beat.monotonicMs;
      prevWall = beat.wallMs;
    }
    // Final-interval heartbeat check: verify interval between last in-window heartbeat and bound instant
    // against both clock drift and silent suspend gaps (even when monotonic clock continues during sleep).
    const finalMono = monotonicBoundMs - prevMono;
    const finalWall = wallBoundMs - prevWall;
    if (finalMono < 0 || finalWall < 0) {
      return {
        valid: false,
        invalidReason: 'clock-jump',
        wallDriftMs: Math.round(finalWall - finalMono),
      };
    }
    if (Math.abs(finalWall - finalMono) > HESITATION_V2_CLOCK_JUMP_MS) {
      return {
        valid: false,
        invalidReason:
          finalWall > HESITATION_V2_CLOCK_JUMP_MS && finalMono < finalWall - HESITATION_V2_CLOCK_JUMP_MS
            ? 'background-suspend'
            : 'clock-jump',
        wallDriftMs: Math.round(finalWall - finalMono),
      };
    }
    if (finiteNumber(maxHeartbeatGapMs) && maxHeartbeatGapMs > 0 && (finalWall > maxHeartbeatGapMs || finalMono > maxHeartbeatGapMs)) {
      return {
        valid: false,
        invalidReason: 'background-suspend',
        wallDriftMs: Math.round(finalWall - finalMono),
      };
    }
  } else if (heartbeatSummary && typeof heartbeatSummary === 'object') {
    if (typeof heartbeatSummary.invalidReason === 'string' && heartbeatSummary.invalidReason.trim()) {
      return {
        valid: false,
        invalidReason: heartbeatSummary.invalidReason.trim(),
        wallDriftMs: finiteNumber(heartbeatSummary.wallDriftMs)
          ? Math.round(heartbeatSummary.wallDriftMs)
          : Math.round(totalDrift),
      };
    }
    const prevMono = finiteNumber(heartbeatSummary.lastBeatMono) ? heartbeatSummary.lastBeatMono : monotonicStartMs;
    const prevWall = finiteNumber(heartbeatSummary.lastBeatWall) ? heartbeatSummary.lastBeatWall : wallStartMs;
    const finalMono = monotonicBoundMs - prevMono;
    const finalWall = wallBoundMs - prevWall;
    if (finalMono < 0 || finalWall < 0) {
      return {
        valid: false,
        invalidReason: 'clock-jump',
        wallDriftMs: Math.round(finalWall - finalMono),
      };
    }
    if (Math.abs(finalWall - finalMono) > HESITATION_V2_CLOCK_JUMP_MS) {
      return {
        valid: false,
        invalidReason:
          finalWall > HESITATION_V2_CLOCK_JUMP_MS && finalMono < finalWall - HESITATION_V2_CLOCK_JUMP_MS
            ? 'background-suspend'
            : 'clock-jump',
        wallDriftMs: Math.round(finalWall - finalMono),
      };
    }
    if (finiteNumber(maxHeartbeatGapMs) && maxHeartbeatGapMs > 0 && (finalWall > maxHeartbeatGapMs || finalMono > maxHeartbeatGapMs)) {
      return {
        valid: false,
        invalidReason: 'background-suspend',
        wallDriftMs: Math.round(finalWall - finalMono),
      };
    }
  }
  return { valid: true, invalidReason: null, wallDriftMs: Math.round(totalDrift) };
}

/**
 * Capture a single immutable hesitation-evidence-v2 sample.
 * Timing binds strictly to firstRevealMs / firstAnswerMs (whichever occurs earliest).
 */
export function captureHesitationSample({
  reviewId,
  taskKey = null,
  modality,
  monotonicStartMs,
  monotonicEndMs = null,
  firstRevealMs = null,
  firstAnswerMs = null,
  wallStartMs,
  wallEndMs = null,
  firstRevealWallMs = null,
  firstAnswerWallMs = null,
  visibilityHidden = false,
  backgroundSuspended = false,
  heartbeats = null,
  heartbeatSummary = null,
  invalidReasonOverride = null,
  maxHeartbeatGapMs = HESITATION_V2_DEFAULT_HEARTBEAT_GAP_MS,
  extra = null,
} = {}) {
  if (typeof reviewId !== 'string' || !reviewId.trim()) {
    throw new TypeError('hesitation-v2-review-id-required');
  }
  if (typeof modality !== 'string' || !modality.trim()) {
    throw new TypeError('hesitation-v2-modality-required');
  }

  let boundTo = 'end';
  let monotonicBoundMs = monotonicEndMs;
  let wallBoundMs = wallEndMs;

  const hasReveal = finiteNumber(firstRevealMs);
  const hasAnswer = finiteNumber(firstAnswerMs);
  if (hasReveal && (!hasAnswer || firstRevealMs <= firstAnswerMs)) {
    boundTo = 'first-reveal';
    monotonicBoundMs = firstRevealMs;
    wallBoundMs = finiteNumber(firstRevealWallMs)
      ? firstRevealWallMs
      : finiteNumber(wallEndMs) && finiteNumber(monotonicEndMs) && monotonicEndMs >= firstRevealMs
        ? wallEndMs - (monotonicEndMs - firstRevealMs)
        : wallEndMs;
  } else if (hasAnswer) {
    boundTo = 'first-answer';
    monotonicBoundMs = firstAnswerMs;
    wallBoundMs = finiteNumber(firstAnswerWallMs)
      ? firstAnswerWallMs
      : finiteNumber(wallEndMs) && finiteNumber(monotonicEndMs) && monotonicEndMs >= firstAnswerMs
        ? wallEndMs - (monotonicEndMs - firstAnswerMs)
        : wallEndMs;
  }

  // Also check full start→end wall-vs-monotonic drift when monotonicEndMs/wallEndMs are provided
  // alongside a first-reveal bound, so a clock jump before reveal cannot slip through.
  const boundCheck = detectTimingInvalidation({
    monotonicStartMs,
    monotonicBoundMs,
    wallStartMs,
    wallBoundMs,
    visibilityHidden,
    backgroundSuspended,
    heartbeats,
    heartbeatSummary,
    invalidReasonOverride,
    maxHeartbeatGapMs,
  });

  const elapsedMs =
    boundCheck.valid && finiteNumber(monotonicStartMs) && finiteNumber(monotonicBoundMs)
      ? Math.round(monotonicBoundMs - monotonicStartMs)
      : null;

  const sample = {
    ...(extra && typeof extra === 'object' && !Array.isArray(extra) ? structuredClone(extra) : {}),
    format: HESITATION_V2_FORMAT,
    reviewId,
    taskKey,
    modality,
    boundTo,
    elapsedMs,
    valid: boundCheck.valid,
    permanentlyInvalid: !boundCheck.valid,
    invalidReason: boundCheck.invalidReason,
    wallDriftMs: boundCheck.wallDriftMs,
    mutatesFsrs: false,
  };
  return deepFreeze(sample);
}

/**
 * Compute an isolated per-modality baseline over distinct valid reviews.
 * Never mixes samples across modalities; never includes permanently invalid samples.
 * Requires >= minSamples (default 20) distinct valid reviews before calibration.
 */
export function computeModalityBaseline(
  samples,
  { modality, minSamples = HESITATION_V2_MIN_SAMPLES } = {},
) {
  if (typeof modality !== 'string' || !modality.trim()) {
    throw new TypeError('hesitation-v2-modality-required');
  }
  const seenReviewIds = new Set();
  const seenAttemptIds = new Set();
  const validValues = [];
  let invalidCount = 0;

  for (const raw of Array.isArray(samples) ? samples : []) {
    if (!raw || typeof raw !== 'object') continue;
    // Strictly require exact hesitation-evidence-v2 format; opaque future formats never calibrate v2.
    if (raw.format !== HESITATION_V2_FORMAT) continue;
    if (raw.modality !== modality) continue;
    if (typeof raw.reviewId !== 'string' || !raw.reviewId.trim()) continue;
    const reviewId = raw.reviewId.trim();
    const attemptId = typeof raw.attemptId === 'string' && raw.attemptId.trim() ? raw.attemptId.trim() : null;
    if (raw.valid !== true || raw.permanentlyInvalid === true || !finiteNumber(raw.elapsedMs) || raw.elapsedMs < 0) {
      invalidCount += 1;
      continue;
    }
    if (seenReviewIds.has(reviewId) || (attemptId && seenAttemptIds.has(attemptId))) continue;
    seenReviewIds.add(reviewId);
    if (attemptId) seenAttemptIds.add(attemptId);
    validValues.push(raw.elapsedMs);
  }

  validValues.sort((a, b) => a - b);
  const sampleCount = validValues.length;
  if (sampleCount < minSamples) {
    return deepFreeze({
      format: HESITATION_V2_FORMAT,
      modality,
      status: 'insufficient-samples',
      calibrated: false,
      sampleCount,
      invalidCount,
      minSamples,
      medianMs: null,
      p75Ms: null,
      p90Ms: null,
      madMs: null,
      mutatesFsrs: false,
    });
  }

  const medianMs = quantile(validValues, 0.5);
  const p75Ms = quantile(validValues, 0.75);
  const p90Ms = quantile(validValues, 0.9);
  const deviations = validValues.map((value) => Math.abs(value - medianMs)).sort((a, b) => a - b);
  const madMs = quantile(deviations, 0.5);

  return deepFreeze({
    format: HESITATION_V2_FORMAT,
    modality,
    status: 'calibrated',
    calibrated: true,
    sampleCount,
    invalidCount,
    minSamples,
    medianMs,
    p75Ms,
    p90Ms,
    madMs,
    mutatesFsrs: false,
  });
}

/**
 * Evaluate a single hesitation sample against its own modality baseline.
 * Pure & non-mutating: NEVER modifies FSRS card/rating/interval/stability/difficulty/due.
 */
export function evaluateHesitationV2(
  sample,
  historySamples = [],
  { minSamples = HESITATION_V2_MIN_SAMPLES } = {},
) {
  if (!sample || typeof sample !== 'object' || typeof sample.modality !== 'string') {
    throw new TypeError('hesitation-v2-sample-required');
  }
  const baseline = computeModalityBaseline(historySamples, {
    modality: sample.modality,
    minSamples,
  });
  if (sample.valid !== true || sample.permanentlyInvalid === true || !finiteNumber(sample.elapsedMs)) {
    return deepFreeze({
      format: HESITATION_V2_FORMAT,
      modality: sample.modality,
      reviewId: sample.reviewId ?? null,
      status: 'invalid-sample',
      permanentlyInvalid: true,
      invalidReason: sample.invalidReason ?? 'clock-jump',
      band: null,
      elapsedMs: null,
      baseline,
      mutatesFsrs: false,
    });
  }
  if (!baseline.calibrated) {
    return deepFreeze({
      format: HESITATION_V2_FORMAT,
      modality: sample.modality,
      reviewId: sample.reviewId ?? null,
      status: 'insufficient-samples',
      permanentlyInvalid: false,
      invalidReason: null,
      band: null,
      elapsedMs: sample.elapsedMs,
      baseline,
      mutatesFsrs: false,
    });
  }

  let band = 'fluent';
  if (sample.elapsedMs > baseline.p90Ms) band = 'prolonged';
  else if (sample.elapsedMs > baseline.p75Ms) band = 'hesitant';
  else if (sample.elapsedMs > baseline.medianMs) band = 'steady';

  return deepFreeze({
    format: HESITATION_V2_FORMAT,
    modality: sample.modality,
    reviewId: sample.reviewId ?? null,
    status: 'calibrated',
    permanentlyInvalid: false,
    invalidReason: null,
    band,
    elapsedMs: sample.elapsedMs,
    baseline,
    mutatesFsrs: false,
  });
}

/**
 * Opaque unknown-payload peer contract: preserves unknown keys and future format
 * versions verbatim without stripping, mutating, or rejecting.
 */
export function preserveOpaqueHesitationPayload(envelope) {
  if (envelope === null || typeof envelope !== 'object') {
    throw new TypeError('hesitation-envelope-object-required');
  }
  return structuredClone(envelope);
}

export function serializeHesitationEnvelope(envelope) {
  return JSON.stringify(preserveOpaqueHesitationPayload(envelope));
}

export function deserializeHesitationEnvelope(raw) {
  const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  return preserveOpaqueHesitationPayload(parsed);
}
