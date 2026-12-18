// KanjiVG Calligraphic Brush-Stroke Order Player (2,136 Joyo Kanji from data/share_alike/strokes.json)
// Matches Bunki's calm ceremony: faint ink guide underneath, stroke-by-stroke brush reveal with vermilion
// active tip, live stroke count, tap-to-replay, and full prefers-reduced-motion static numbered fallback.

import { loadKanjiStrokes, getCachedStrokes } from './corpus.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/**
 * Mounts an animated KanjiVG stroke-order SVG overlay inside `containerEl` (over or replacing the hero canvas).
 * Returns { play(), step(), stop(), destroy(), hasStrokes }.
 */
export function createStrokeOrderPlayer({ containerEl, ch, beforeTrace = null, onProgress = null, onComplete = null }) {
  let rafId = 0;
  let destroyed = false;
  let playing = false;
  let paths = [];
  let lengths = [];
  let svg = null;
  let stepIdx = -1;

  function stop() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    playing = false;
  }

  function clearSvg() {
    stop();
    if (svg && svg.parentNode) svg.remove();
    svg = null;
    paths = [];
    lengths = [];
  }

  function buildSvg(strokeStrings) {
    beforeTrace?.();
    clearSvg();
    svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 109 109');
    svg.setAttribute('class', 'fw-stroke-svg');
    svg.setAttribute('aria-label', `Stroke order for ${ch} (${strokeStrings.length} strokes)`);

    // Subtle traditional Japanese practice-grid crosshairs (十字線) at 8% opacity
    const grid = document.createElementNS(SVG_NS, 'g');
    grid.setAttribute('class', 'fw-stroke-grid');
    for (const [x1, y1, x2, y2] of [[54.5, 4, 54.5, 105], [4, 54.5, 105, 54.5]]) {
      const ln = document.createElementNS(SVG_NS, 'line');
      ln.setAttribute('x1', x1); ln.setAttribute('y1', y1);
      ln.setAttribute('x2', x2); ln.setAttribute('y2', y2);
      grid.appendChild(ln);
    }
    svg.appendChild(grid);

    // 1. Faint sumi silhouette guide underneath
    const guideG = document.createElementNS(SVG_NS, 'g');
    guideG.setAttribute('class', 'fw-stroke-guide');
    for (const d of strokeStrings) {
      const gp = document.createElementNS(SVG_NS, 'path');
      gp.setAttribute('d', d);
      guideG.appendChild(gp);
    }
    svg.appendChild(guideG);

    // 2. Active calligraphic ink strokes
    const inkG = document.createElementNS(SVG_NS, 'g');
    inkG.setAttribute('class', 'fw-stroke-ink');
    paths = strokeStrings.map((d) => {
      const p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', d);
      inkG.appendChild(p);
      return p;
    });
    svg.appendChild(inkG);

    // 3. Subtle stroke-start numbers (appear cleanly on reduced motion or completed trace)
    const numG = document.createElementNS(SVG_NS, 'g');
    numG.setAttribute('class', 'fw-stroke-nums');
    svg.appendChild(numG);

    containerEl.appendChild(svg);

    lengths = paths.map((p, idx) => {
      let len = 40;
      try { len = Math.max(8, p.getTotalLength()); } catch {}
      p.style.strokeDasharray = `${len.toFixed(1)}`;
      p.style.strokeDashoffset = `${len.toFixed(1)}`;
      // Compute start point for stroke number badge
      try {
        const pt = p.getPointAtLength(0);
        const t = document.createElementNS(SVG_NS, 'text');
        t.setAttribute('x', (pt.x + 2.2).toFixed(1));
        t.setAttribute('y', (pt.y - 1.6).toFixed(1));
        t.textContent = String(idx + 1);
        t.setAttribute('data-snum', String(idx));
        numG.appendChild(t);
      } catch {}
      return len;
    });

    return { svg, numG };
  }

  async function ensureLoaded() {
    const data = getCachedStrokes() || await loadKanjiStrokes();
    if (destroyed) return null;
    const strokeStrings = data?.strokes?.[ch];
    if (!Array.isArray(strokeStrings) || !strokeStrings.length) return null;
    return strokeStrings;
  }

  async function play() {
    const strokeStrings = await ensureLoaded();
    if (!strokeStrings || destroyed) {
      onComplete?.(false);
      return false;
    }

    buildSvg(strokeStrings);
    containerEl.classList.add('is-tracing');

    const total = paths.length;
    if (prefersReducedMotion()) {
      paths.forEach((p) => { p.style.strokeDashoffset = '0'; p.classList.add('is-done'); });
      svg.classList.add('show-nums');
      onProgress?.(total, total);
      onComplete?.(true);
      return true;
    }

    // Calm, legible calligraphic cadence (~1.6s - 3.6s depending on complexity)
    const perStrokeMs = Math.max(130, Math.min(260, Math.round(2400 / Math.max(4, total))));
    const gapMs = Math.round(perStrokeMs * 0.24);
    const stepMs = perStrokeMs + gapMs;
    const startAt = performance.now();
    playing = true;
    stepIdx = 0;

    function tick(now) {
      if (destroyed || !playing) return;
      const elapsed = now - startAt;
      let doneCount = 0;

      for (let i = 0; i < total; i++) {
        const sStart = i * stepMs;
        const local = elapsed - sStart;
        const p = paths[i];
        const len = lengths[i];
        if (local <= 0) {
          p.style.strokeDashoffset = `${len.toFixed(1)}`;
          p.classList.remove('is-active', 'is-done');
        } else if (local < perStrokeMs) {
          const u = local / perStrokeMs;
          // Natural calligraphic ease (brisk entry, controlled finish)
          const eased = 1 - Math.pow(1 - u, 2.2);
          p.style.strokeDashoffset = `${(len * (1 - eased)).toFixed(1)}`;
          p.classList.add('is-active');
          p.classList.remove('is-done');
          doneCount = i + 1;
        } else {
          p.style.strokeDashoffset = '0';
          p.classList.remove('is-active');
          p.classList.add('is-done');
          doneCount = i + 1;
        }
      }

      onProgress?.(doneCount, total);

      if (elapsed < total * stepMs + 220) {
        rafId = requestAnimationFrame(tick);
      } else {
        playing = false;
        svg?.classList.add('show-nums');
        onProgress?.(total, total);
        onComplete?.(true);
      }
    }

    rafId = requestAnimationFrame(tick);
    return true;
  }

  async function step() {
    const strokeStrings = await ensureLoaded();
    if (!strokeStrings || destroyed) return;
    if (!svg) {
      buildSvg(strokeStrings);
      containerEl.classList.add('is-tracing');
      stepIdx = -1;
    }
    stop();
    stepIdx = (stepIdx + 1) % strokeStrings.length;
    for (let i = 0; i < paths.length; i++) {
      const p = paths[i];
      if (i < stepIdx) {
        p.style.strokeDashoffset = '0';
        p.classList.remove('is-active');
        p.classList.add('is-done');
      } else if (i === stepIdx) {
        p.style.strokeDashoffset = '0';
        p.classList.add('is-active');
        p.classList.remove('is-done');
      } else {
        p.style.strokeDashoffset = `${lengths[i].toFixed(1)}`;
        p.classList.remove('is-active', 'is-done');
      }
    }
    svg.classList.add('show-nums');
    onProgress?.(stepIdx + 1, paths.length);
  }

  function closeTrace() {
    clearSvg();
    containerEl.classList.remove('is-tracing');
  }

  function destroy() {
    destroyed = true;
    closeTrace();
  }

  return { play, step, stop, closeTrace, destroy };
}
