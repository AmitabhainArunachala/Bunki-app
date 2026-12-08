/**
 * Corridor-specific UI button labels for learning-step pause prompts.
 * Zero scheduling, state, or identity logic: delegates strictly to canonical
 * `vendor/shared-study-engine/client/vendor/srs-core.mjs`.
 */
export const CORRIDOR_EARLY_STEP_LABELS = Object.freeze({
  ja: '次の学習ステップを少し早めに始める',
  en: 'Start the next learning step early',
});

/**
 * Formats canonical `srsCore.pauseWords(...)` output with Corridor's early-step
 * button copy while leaving all scheduling and due-gate decisions untouched.
 */
export function formatCorridorPauseWords(base, pause, lang = 'en', now = new Date()) {
  if (!base || !base.now || !pause?.canEarly) return base;
  const left = Math.max(0, pause.at - now.getTime());
  if (left < 30000) return base;
  return {
    ...base,
    now: lang === 'ja' ? CORRIDOR_EARLY_STEP_LABELS.ja : CORRIDOR_EARLY_STEP_LABELS.en,
  };
}

/**
 * Convenience wrapper around canonical `pauseWords` for UI callers and unit tests.
 */
export function corridorPauseWords(canonicalPauseWords, pause, lang = 'en', now = new Date()) {
  return formatCorridorPauseWords(canonicalPauseWords(pause, lang, now), pause, lang, now);
}
