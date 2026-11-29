// BUNKI Kanji Wall — Interactive KanjiVG Brush Stroke-Order Player
// Lazy-loads local share_alike/strokes.json (2,136 Jōyō kanji vector paths, viewBox 0 0 109 109).

const HERE = new URL('.', import.meta.url);
const SVG_NS = 'http://www.w3.org/2000/svg';

let strokesCache = null;
let strokesPromise = null;

export function loadStrokeAtlas() {
  if (strokesCache) return Promise.resolve(strokesCache);
  if (strokesPromise) return strokesPromise;
  const url = new URL('../data/share_alike/strokes.json', HERE).href;
  strokesPromise = fetch(url)
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      strokesCache = j?.strokes || {};
      return strokesCache;
    })
    .catch(() => {
      strokesCache = {};
      return strokesCache;
    });
  return strokesPromise;
}

// Extract starting (x, y) point from an SVG path "M18.2,37.75..." for clean stroke number badges
function pathStartPoint(d) {
  const m = /M\s*([+-]?\d*\.?\d+)[,\s]+([+-]?\d*\.?\d+)/i.exec(String(d || ''));
  if (!m) return null;
  return { x: parseFloat(m[1]), y: parseFloat(m[2]) };
}

const startPointsCache = new Map();

export function getStrokePaths(ch) {
  const paths = strokesCache?.[ch];
  return Array.isArray(paths) && paths.length ? paths : null;
}

export function getStrokeStartPoints(ch) {
  if (!strokesCache) return null;
  if (startPointsCache.has(ch)) return startPointsCache.get(ch);
  const paths = strokesCache[ch];
  if (!Array.isArray(paths) || !paths.length) {
    startPointsCache.set(ch, null);
    return null;
  }
  const pts = [];
  for (let i = 0; i < paths.length; i++) {
    const pt = pathStartPoint(paths[i]);
    if (pt) pts.push({ n: i + 1, x: pt.x, y: pt.y });
  }
  startPointsCache.set(ch, pts.length ? pts : null);
  return pts.length ? pts : null;
}

export function createStrokeBox(container, opts = {}) {
  let activeChar = '';
  let showNumbers = Boolean(opts.showNumbers);
  let animTimers = [];
  let isPlaying = false;

  function clearTimers() {
    for (const t of animTimers) clearTimeout(t);
    animTimers = [];
    isPlaying = false;
  }

  function renderFallbackGlyph(ch) {
    container.innerHTML = `<span class="kp-stroke-fallback" lang="ja">${ch}</span>`;
  }

  function renderPaths(ch, paths, animate = false) {
    clearTimers();
    if (!paths || !paths.length) {
      renderFallbackGlyph(ch);
      return;
    }

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 109 109');
    svg.setAttribute('class', 'kp-stroke-svg');
    svg.setAttribute('aria-label', `${ch} stroke order (${paths.length} strokes)`);

    // Subtle 田 calligraphy practice crosshair guide
    const guide = document.createElementNS(SVG_NS, 'g');
    guide.setAttribute('class', 'kp-stroke-guide');
    guide.innerHTML = `
      <line x1="54.5" y1="4" x2="54.5" y2="105" stroke-dasharray="2.5 3.5"/>
      <line x1="4" y1="54.5" x2="105" y2="54.5" stroke-dasharray="2.5 3.5"/>
    `;
    svg.append(guide);

    // Ghost strokes underneath so the silhouette stays anchored while writing
    const ghostG = document.createElementNS(SVG_NS, 'g');
    ghostG.setAttribute('class', 'kp-stroke-ghosts');
    const inkG = document.createElementNS(SVG_NS, 'g');
    inkG.setAttribute('class', 'kp-stroke-inks');
    const numG = document.createElementNS(SVG_NS, 'g');
    numG.setAttribute('class', 'kp-stroke-nums');

    const inkEls = [];
    paths.forEach((d, idx) => {
      const gPath = document.createElementNS(SVG_NS, 'path');
      gPath.setAttribute('d', d);
      ghostG.append(gPath);

      const p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', d);
      inkG.append(p);
      inkEls.push(p);

      if (showNumbers) {
        const pt = pathStartPoint(d);
        if (pt) {
          const txt = document.createElementNS(SVG_NS, 'text');
          txt.setAttribute('x', String(Math.max(7, Math.min(101, pt.x - 2))));
          txt.setAttribute('y', String(Math.max(10, Math.min(103, pt.y - 2))));
          txt.textContent = String(idx + 1);
          numG.append(txt);
        }
      }
    });

    svg.append(ghostG, inkG);
    if (showNumbers) svg.append(numG);

    container.innerHTML = '';
    container.append(svg);

    if (!animate) return;
    isPlaying = true;

    // Measure and animate sequentially with crisp brush pacing
    let delay = 40;
    const total = inkEls.length;
    const stepMs = total <= 6 ? 270 : total <= 12 ? 210 : 160;

    inkEls.forEach((p, idx) => {
      let len = 120;
      try { len = Math.max(20, p.getTotalLength()); } catch {}
      p.style.strokeDasharray = `${len}`;
      p.style.strokeDashoffset = `${len}`;
      p.style.transition = 'none';
      const dur = Math.max(160, Math.min(340, Math.round(len * 2.1)));
      const t = setTimeout(() => {
        p.classList.add('is-active-stroke');
        p.style.transition = `stroke-dashoffset ${dur}ms cubic-bezier(.32, .05, .25, 1)`;
        p.style.strokeDashoffset = '0';
        const doneT = setTimeout(() => {
          p.classList.remove('is-active-stroke');
          if (idx === total - 1) isPlaying = false;
        }, dur + 30);
        animTimers.push(doneT);
      }, delay);
      animTimers.push(t);
      delay += stepMs;
    });
  }

  async function setKanji(ch, animate = false) {
    activeChar = ch;
    renderFallbackGlyph(ch);
    const atlas = await loadStrokeAtlas();
    if (activeChar !== ch) return; // stale async race guard
    const paths = atlas[ch];
    if (paths && paths.length) {
      renderPaths(ch, paths, animate);
    }
  }

  function replay() {
    if (!activeChar) return;
    if (strokesCache && strokesCache[activeChar]) {
      renderPaths(activeChar, strokesCache[activeChar], true);
    } else {
      void setKanji(activeChar, true);
    }
  }

  function setShowNumbers(on) {
    showNumbers = Boolean(on);
    if (activeChar && strokesCache && strokesCache[activeChar]) {
      renderPaths(activeChar, strokesCache[activeChar], false);
    }
  }

  return {
    setKanji,
    replay,
    setShowNumbers,
    isPlaying: () => isPlaying,
    hasStrokes: (ch) => Boolean(strokesCache?.[ch]?.length),
    destroy: clearTimers,
  };
}
