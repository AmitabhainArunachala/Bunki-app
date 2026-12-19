/* global cancelAnimationFrame, document, getComputedStyle, requestAnimationFrame, window */
// Start on a settled Star7 word before the actual press. The returned
// function stops sampling. No pointer injection, product globals or time changes.
export async function watchArrival(page, char) {
  const observer = await page.evaluateHandle((letter) => {
    const sky = window.__SKY__,
      v = sky.W.star.wv,
      hit = v.lay.glyphs.filter((g) => g.ch === letter);
    if (v.a !== 1 || hit.length !== 1) throw Error('pick one settled, unrepeated letter');
    const box = sky.wrap.getBoundingClientRect();
    const from = [box.left + hit[0].x, box.top + v.lay.wy, v.lay.G];
    const frames = [];
    let id,
      seen = false,
      ended = false;
    function sample(t) {
      const dialog = document.querySelector('dialog.lw-dialog[open]');
      if (dialog) {
        const plate = dialog.querySelector('.lw-ink-body') || dialog.querySelector('.lw-print');
        const hasMark = dialog.querySelector('.lw-letters > button[aria-pressed="true"]');
        if (plate && hasMark) {
          seen = true;
          const rect = plate.getBoundingClientRect();
          const ink = [
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
            (rect.width * 109) / 136.25,
          ];
          frames.push({
            t,
            ink,
            closing: dialog.classList.contains('is-closing'),
            active: hasMark.textContent,
            count: plate.getAnimations().length,
            opacity: Number(getComputedStyle(dialog).opacity),
          });
        }
      } else if (seen) {
        ended = true;
        return;
      }
      if (frames.length < 360) id = requestAnimationFrame(sample);
    }
    id = requestAnimationFrame(sample);
    return () => {
      cancelAnimationFrame(id);
      return { from, frames, ended, letter };
    };
  }, char);
  return async () => {
    const result = await observer.evaluate(
      (stop) => new Promise((done) => requestAnimationFrame(() => done(stop()))),
    );
    await observer.dispose();
    return result;
  };
}

// Scope one normal open/rest/back. No scroll, material, letter, font or
// viewport changes. Use the *observed held frame* as the destination so
// the trajectory is independent of any transform written by the candidate.
export function judgeArrival(
  { from, frames, ended, letter },
  { still = false, tolerance = 2 } = {},
) {
  const errors = [];
  if (!ended || !frames.length) errors.push('missing close or print');
  const atRest = frames.filter((f) => !f.closing && !f.count && f.opacity > 0.98);
  const last = atRest.at(-1)?.ink;
  if (!last) return { errors: [...errors, 'no held print'] };
  const delta = last.map((n, i) => n - from[i]);
  const length = Math.hypot(...delta);
  if (!(length > 20) || !from.every(Number.isFinite))
    return { errors: [...errors, 'ambiguous baseline'] };
  let previous = null,
    closing = false,
    worst = 0;
  const inside = [],
    outside = [];
  for (const f of frames) {
    if (f.active !== letter || !f.ink.every(Number.isFinite)) {
      errors.push('wrong letter or box');
      break;
    }
    if (closing && !f.closing) errors.push('dialog reversed twice');
    closing = f.closing;
    const v = f.ink.map((n, i) => n - from[i]);
    const progress = v.reduce((sum, n, i) => sum + n * delta[i], 0) / (length * length);
    const bounded = Math.max(0, Math.min(1, progress));
    const miss = Math.hypot(...v.map((n, i) => n - delta[i] * bounded));
    worst = Math.max(worst, miss);
    if (miss > tolerance) errors.push('off the measured line');
    if (still && (f.count || Math.abs(progress - 1) * length > tolerance))
      errors.push('motion in still treatment');
    if (
      previous !== null &&
      (closing ? progress - previous : previous - progress) * length > tolerance
    )
      errors.push('backtracking');
    if (f.count && progress > 0.03 && progress < 0.97) (closing ? outside : inside).push(progress);
    previous = progress;
  }
  if (!closing) errors.push('no dismissal frames');
  if (
    !still &&
    (inside.length < 2 ||
      outside.length < 2 ||
      Math.min(...inside) > 0.55 ||
      Math.min(...outside) > 0.55 ||
      Math.max(...inside) < 0.55 ||
      Math.max(...outside) < 0.55)
  )
    errors.push('insufficient observed travel');
  return { errors: [...new Set(errors)], worst, inside: inside.length, outside: outside.length };
}
