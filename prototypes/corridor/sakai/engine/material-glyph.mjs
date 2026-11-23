// Procedural batch-r5 Inhabited-Letter SVG Material Engine for ALL 41 Kanji
// Renders heavy obsidian comic/anime ink-edge silhouettes, sculpted riveted blue-steel phonetic spines
// with glowing amber architectural window specks, and vivid clipped material textures inside exact
// KanjiVG meaning-radical strokes (braided crimson thread, luminous water, carved gold speech, etc.).

import { RADICAL_STYLES } from '../data/universe-families.mjs';

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  return node;
}

/**
 * Inject one global hidden <svg> sprite of shared sculptural gradients, patterns, and glow filters
 * so every monolith across Atlas, Avenue, Unravel, and Recall shares crisp material textures.
 */
export function ensureMaterialDefs() {
  if (document.getElementById('sakai-material-defs')) return;

  const svg = el('svg', {
    id: 'sakai-material-defs',
    width: 0,
    height: 0,
    style: 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none',
    'aria-hidden': 'true'
  });

  const defs = el('defs');

  // 1. Blue-steel riveted architectural spine gradient (luminous sound avenues)
  const steelGrad = el('linearGradient', { id: 'sakai-steel-grad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  steelGrad.append(
    el('stop', { offset: '0%', 'stop-color': '#354e75' }),
    el('stop', { offset: '42%', 'stop-color': '#1f314d' }),
    el('stop', { offset: '100%', 'stop-color': '#111d30' })
  );
  defs.appendChild(steelGrad);

  // 2. Honest dark stone gradient (for non-beam dark family 毎)
  const darkStoneGrad = el('linearGradient', { id: 'sakai-dark-stone-grad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  darkStoneGrad.append(
    el('stop', { offset: '0%', 'stop-color': '#2b3342' }),
    el('stop', { offset: '55%', 'stop-color': '#1b212d' }),
    el('stop', { offset: '100%', 'stop-color': '#11151f' })
  );
  defs.appendChild(darkStoneGrad);

  // 3. Sealed warm dawn-gold architectural trim gradient
  const sealedSteelGrad = el('linearGradient', { id: 'sakai-steel-sealed', x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  sealedSteelGrad.append(
    el('stop', { offset: '0%', 'stop-color': '#495b78' }),
    el('stop', { offset: '48%', 'stop-color': '#283952' }),
    el('stop', { offset: '100%', 'stop-color': '#172233' })
  );
  defs.appendChild(sealedSteelGrad);

  // 4. Sculpted Material Patterns per radical texture family
  const makePattern = (id, size, bg, lines) => {
    const pat = el('pattern', {
      id,
      width: size,
      height: size,
      patternUnits: 'userSpaceOnUse'
    });
    pat.appendChild(el('rect', { width: size, height: size, fill: bg }));
    for (const l of lines) pat.appendChild(el(l.tag || 'path', l.attrs));
    defs.appendChild(pat);
  };

  // Braided crimson thread (糸) — high saturation vivid vermilion cord hatching
  makePattern('sakai-pat-thread', 7, '#ff3629', [
    { attrs: { d: 'M-1,2 L8,-1 M-1,5.5 L8,2.5 M-1,9 L8,6', stroke: '#ff9685', 'stroke-width': 0.9, opacity: 0.72 } },
    { attrs: { d: 'M0,-1 L7,6 M-2,4 L5,11', stroke: '#9c1008', 'stroke-width': 0.85, opacity: 0.65 } }
  ]);

  // Luminous cyan water ripple (氵, ⻌)
  makePattern('sakai-pat-water', 9, '#2fd3fc', [
    { attrs: { d: 'M0,3 Q2.25,1.2 4.5,3 T9,3 M0,7.5 Q2.25,5.7 4.5,7.5 T9,7.5', fill: 'none', stroke: '#c7f8ff', 'stroke-width': 1.05, opacity: 0.8 } },
    { attrs: { d: 'M0,5.2 Q2.25,6.8 4.5,5.2 T9,5.2', fill: 'none', stroke: '#0c688a', 'stroke-width': 0.8, opacity: 0.55 } }
  ]);

  // Carved amber-gold speech resonance (言)
  makePattern('sakai-pat-speech', 6, '#f5b547', [
    { attrs: { d: 'M0,2 L6,2 M0,5 L6,5', stroke: '#ffe7ad', 'stroke-width': 0.85, opacity: 0.75 } },
    { attrs: { d: 'M0,3.5 L6,3.5', stroke: '#996212', 'stroke-width': 0.75, opacity: 0.55 } }
  ]);

  // Luminous mineral cerulean ear waves (耳)
  makePattern('sakai-pat-ear', 8, '#4ec5f1', [
    { attrs: { d: 'M0,4 C2,1.5 6,6.5 8,4', fill: 'none', stroke: '#c9f3ff', 'stroke-width': 0.95, opacity: 0.76 } },
    { attrs: { d: 'M0,8 C2,5.5 6,10.5 8,8', fill: 'none', stroke: '#155a78', 'stroke-width': 0.8, opacity: 0.52 } }
  ]);

  // Ember coral heart pulse (忄, 月)
  makePattern('sakai-pat-heart', 7, '#ff5a4f', [
    { attrs: { d: 'M0,3.5 L3.5,0 L7,3.5', fill: 'none', stroke: '#ffb5ad', 'stroke-width': 0.9, opacity: 0.7 } },
    { attrs: { d: 'M0,6.8 L7,6.8', stroke: '#941f18', 'stroke-width': 0.75, opacity: 0.5 } }
  ]);

  // Dawn-gold solar rays (日)
  makePattern('sakai-pat-sun', 7, '#ffc857', [
    { attrs: { d: 'M-1,7 L7,-1 M3,7 L7,3', stroke: '#fff0c2', 'stroke-width': 1.0, opacity: 0.72 } },
    { attrs: { d: 'M0,3 L3,0', stroke: '#b37412', 'stroke-width': 0.7, opacity: 0.45 } }
  ]);

  // Verdigris-jade wood & botanical grain (木, 片, 艹)
  makePattern('sakai-pat-wood', 8, '#48c78e', [
    { attrs: { d: 'M2,0 Q3.4,4 2,8 M6,0 Q4.6,4 6,8', fill: 'none', stroke: '#b4f5d6', 'stroke-width': 0.85, opacity: 0.7 } },
    { attrs: { d: 'M4,0 L4,8', stroke: '#166341', 'stroke-width': 0.75, opacity: 0.48 } }
  ]);

  // Sculpted warm bronze / forged metal (扌, 力, 攵, 馬)
  makePattern('sakai-pat-bronze', 6, '#e09b52', [
    { attrs: { d: 'M0,1.5 L6,4.5 M0,4.5 L6,7.5', stroke: '#ffe0b8', 'stroke-width': 0.8, opacity: 0.68 } },
    { attrs: { d: 'M0,0 L6,3', stroke: '#7a4511', 'stroke-width': 0.8, opacity: 0.52 } }
  ]);

  // Milled ivory-gold grain / person / food (米, 食, 亻)
  makePattern('sakai-pat-grain', 6, '#e8ce89', [
    { tag: 'circle', attrs: { cx: 2, cy: 2, r: 0.85, fill: '#fff8de', opacity: 0.75 } },
    { tag: 'circle', attrs: { cx: 5, cy: 4.8, r: 0.75, fill: '#8a6d2c', opacity: 0.5 } }
  ]);

  // Nacreous currency shell (貝)
  makePattern('sakai-pat-shell', 7, '#e6be6c', [
    { attrs: { d: 'M0,3.5 Q3.5,0.5 7,3.5', fill: 'none', stroke: '#fff2cc', 'stroke-width': 0.9, opacity: 0.78 } },
    { attrs: { d: 'M0,6.5 Q3.5,3.5 7,6.5', fill: 'none', stroke: '#87631b', 'stroke-width': 0.75, opacity: 0.5 } }
  ]);

  // Carved mineral slate / stone / earth (土, 石, 頁, 阝, 争)
  makePattern('sakai-pat-mineral', 8, '#9cb7d4', [
    { attrs: { d: 'M0,2 L5,2 M3,6 L8,6', stroke: '#e1f0ff', 'stroke-width': 0.85, opacity: 0.65 } },
    { attrs: { d: 'M1,4 L6,4', stroke: '#3c5069', 'stroke-width': 0.8, opacity: 0.55 } }
  ]);

  // 5. Crisp architectural & luminous filters
  const spineFilter = el('filter', { id: 'sakai-spine-relief', x: '-18%', y: '-18%', width: '136%', height: '136%' });
  spineFilter.append(
    el('feDropShadow', { dx: '0.8', dy: '1.8', stdDeviation: '1.4', 'flood-color': '#02050b', 'flood-opacity': '0.96' }),
    el('feDropShadow', { dx: '-0.3', dy: '-0.4', stdDeviation: '0.7', 'flood-color': '#56ddff', 'flood-opacity': '0.24' })
  );
  defs.appendChild(spineFilter);

  const darkSpineFilter = el('filter', { id: 'sakai-dark-relief', x: '-18%', y: '-18%', width: '136%', height: '136%' });
  darkSpineFilter.append(
    el('feDropShadow', { dx: '0.8', dy: '1.8', stdDeviation: '1.5', 'flood-color': '#02050b', 'flood-opacity': '0.96' })
  );
  defs.appendChild(darkSpineFilter);

  const radFilter = el('filter', { id: 'sakai-rad-glow', x: '-28%', y: '-28%', width: '156%', height: '156%' });
  radFilter.append(
    el('feDropShadow', { dx: '0.5', dy: '1.3', stdDeviation: '1.2', 'flood-color': '#02050b', 'flood-opacity': '0.94' }),
    el('feDropShadow', { dx: '0', dy: '0', stdDeviation: '2.4', 'flood-color': 'currentColor', 'flood-opacity': '0.58' })
  );
  defs.appendChild(radFilter);

  const cavityFilter = el('filter', { id: 'sakai-cavity-glow', x: '-22%', y: '-22%', width: '144%', height: '144%' });
  cavityFilter.append(
    el('feDropShadow', { dx: '0', dy: '0', stdDeviation: '1.6', 'flood-color': '#4ce8ff', 'flood-opacity': '0.88' })
  );
  defs.appendChild(cavityFilter);

  svg.appendChild(defs);
  document.body.prepend(svg);
}

/** Extract small warm architectural window speck coordinates along KanjiVG spine paths. */
function extractWindowSpecks(paths, maxCount = 6) {
  const pts = [];
  for (let i = 0; i < paths.length && pts.length < maxCount; i++) {
    const m = /^M\s*(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)/.exec(paths[i]);
    if (!m) continue;
    const x = parseFloat(m[1]);
    const y = parseFloat(m[2]);
    // Keep specks spaced out cleanly so they read as tiny glowing tower windows
    if (pts.every(([px, py]) => Math.hypot(px - x, py - y) > 13)) {
      pts.push([x, y]);
    }
  }
  return pts;
}

/**
 * Append a multi-layered sculptural KanjiVG stroke group (silhouette + body + rim highlight + windows)
 * into `targetGroup`.
 */
export function renderSpineGroup(targetGroup, strokes, strokeIndices, {
  darkFamily = false,
  sealed = false,
  scale = 1,
  includeWindows = true,
  tagStrokes = false
} = {}) {
  targetGroup.innerHTML = '';
  targetGroup.setAttribute('filter', darkFamily ? 'url(#sakai-dark-relief)' : 'url(#sakai-spine-relief)');

  const outlineW = Number((11.6 * scale).toFixed(2));
  const bodyW = Number((7.1 * scale).toFixed(2));
  const rimW = Number((1.45 * scale).toFixed(2));
  const bodyStroke = darkFamily
    ? 'url(#sakai-dark-stone-grad)'
    : sealed
      ? 'url(#sakai-steel-sealed)'
      : 'url(#sakai-steel-grad)';
  const rimStroke = darkFamily
    ? '#7a8ea8'
    : sealed
      ? '#f3cc7a'
      : '#6ee2ff';

  const outlineLayer = el('g', { class: 'mg-spine-outline' });
  const bodyLayer = el('g', { class: 'mg-spine-body' });
  const rimLayer = el('g', { class: 'mg-spine-rim', transform: 'translate(-0.65, -0.85)' });

  const usedPaths = [];
  for (const idx of strokeIndices) {
    const d = strokes[idx];
    if (!d) continue;
    usedPaths.push(d);

    outlineLayer.appendChild(el('path', {
      d,
      fill: 'none',
      stroke: '#04070e',
      'stroke-width': outlineW,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round'
    }));

    const bodyPath = el('path', {
      d,
      fill: 'none',
      stroke: bodyStroke,
      'stroke-width': bodyW,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      class: 'mg-stroke mg-spine-stroke'
    });
    if (tagStrokes) {
      bodyPath.dataset.kanjiStroke = 'true';
      bodyPath.dataset.strokeIndex = String(idx);
    }
    bodyLayer.appendChild(bodyPath);

    rimLayer.appendChild(el('path', {
      d,
      fill: 'none',
      stroke: rimStroke,
      'stroke-width': rimW,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      opacity: darkFamily ? '0.32' : sealed ? '0.78' : '0.58'
    }));
  }

  targetGroup.append(outlineLayer, bodyLayer, rimLayer);

  if (includeWindows) {
    const winLayer = el('g', { class: 'mg-windows' });
    const specks = extractWindowSpecks(usedPaths, 6);
    specks.forEach(([x, y], i) => {
      winLayer.appendChild(el('rect', {
        x: (x - 0.8).toFixed(1),
        y: (y + 1.4).toFixed(1),
        width: '1.5',
        height: '2.1',
        rx: '0.3',
        fill: sealed ? '#ffe094' : '#f7b94c',
        opacity: i % 2 === 0 ? '0.88' : '0.62'
      }));
      if (i < 3) {
        winLayer.appendChild(el('rect', {
          x: (x + 1.4).toFixed(1),
          y: (y + 1.4).toFixed(1),
          width: '1.3',
          height: '2.1',
          rx: '0.3',
          fill: '#f7b94c',
          opacity: '0.55'
        }));
      }
    });
    targetGroup.appendChild(winLayer);
  }
}

/**
 * Render the vivid meaning-radical strokes with clipped procedural material texture,
 * heavy obsidian silhouette contour, and specular highlights.
 */
export function renderRadicalGroup(targetGroup, strokes, strokeIndices, radicalChar, {
  scale = 1,
  tagStrokes = false
} = {}) {
  targetGroup.innerHTML = '';
  const style = RADICAL_STYLES[radicalChar] || RADICAL_STYLES['糸'];
  targetGroup.style.color = style.accent;
  targetGroup.setAttribute('filter', 'url(#sakai-rad-glow)');

  const outlineW = Number((11.8 * scale).toFixed(2));
  const baseW = Number((7.5 * scale).toFixed(2));
  const sheenW = Number((1.7 * scale).toFixed(2));
  const patRef = `url(#sakai-pat-${style.pattern || 'thread'})`;

  const outlineLayer = el('g', { class: 'mg-rad-outline' });
  const baseLayer = el('g', { class: 'mg-rad-core' });
  const patternLayer = el('g', { class: 'mg-rad-pattern' });
  const sheenLayer = el('g', { class: 'mg-rad-sheen', transform: 'translate(-0.55, -0.65)' });

  for (const idx of strokeIndices) {
    const d = strokes[idx];
    if (!d) continue;

    outlineLayer.appendChild(el('path', {
      d,
      fill: 'none',
      stroke: '#04070e',
      'stroke-width': outlineW,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round'
    }));

    const corePath = el('path', {
      d,
      fill: 'none',
      stroke: style.accent,
      'stroke-width': baseW,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      class: 'mg-stroke mg-rad-stroke'
    });
    if (tagStrokes) {
      corePath.dataset.kanjiStroke = 'true';
      corePath.dataset.strokeIndex = String(idx);
    }
    baseLayer.appendChild(corePath);

    patternLayer.appendChild(el('path', {
      d,
      fill: 'none',
      stroke: patRef,
      'stroke-width': Number((baseW * 0.92).toFixed(2)),
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      opacity: '0.88'
    }));

    sheenLayer.appendChild(el('path', {
      d,
      fill: 'none',
      stroke: style.accentSoft,
      'stroke-width': sheenW,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-dasharray': style.pattern === 'thread' ? '3.5 2.5' : undefined,
      opacity: '0.74'
    }));
  }

  targetGroup.append(outlineLayer, baseLayer, patternLayer, sheenLayer);
}

/**
 * Render exact luminous cyan-dashed hollow cavity strokes ("its place, kept open").
 */
export function renderCavityGroup(targetGroup, strokes, strokeIndices, { scale = 1 } = {}) {
  targetGroup.innerHTML = '';
  targetGroup.setAttribute('filter', 'url(#sakai-cavity-glow)');

  for (const idx of strokeIndices) {
    const d = strokes[idx];
    if (!d) continue;
    // Outer translucent cyan halo
    targetGroup.appendChild(el('path', {
      d,
      fill: 'none',
      stroke: 'rgba(76, 232, 255, 0.24)',
      'stroke-width': Number((7.2 * scale).toFixed(2)),
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round'
    }));
    // Crisp luminous cyan dashed contour
    targetGroup.appendChild(el('path', {
      d,
      fill: 'none',
      stroke: '#6ceeff',
      'stroke-width': Number((1.65 * scale).toFixed(2)),
      'stroke-dasharray': '3.4 2.4',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      class: 'cavity-stroke'
    }));
  }
}

/**
 * Build a complete standalone procedural batch-r5 SVG monolith for Avenue or Atlas.
 */
export function createMonolithSvg(kanjiRecord, {
  darkFamily = false,
  sealed = false,
  className = 'monolith-svg',
  scale = 1
} = {}) {
  ensureMaterialDefs();
  const svg = el('svg', {
    class: className,
    viewBox: '0 0 109 109',
    role: 'img',
    'aria-label': `${kanjiRecord.char} (${kanjiRecord.meaning})`
  });

  const spineG = el('g', { class: 'monolith-spine-g' });
  const radG = el('g', { class: 'monolith-rad-g' });

  renderSpineGroup(spineG, kanjiRecord.strokes, kanjiRecord.spineIndices, {
    darkFamily,
    sealed,
    scale,
    includeWindows: true
  });
  renderRadicalGroup(radG, kanjiRecord.strokes, kanjiRecord.radicalIndices, kanjiRecord.radical, {
    scale
  });

  // Render spine first, then living radical on top so the radical's glow never gets clipped
  svg.append(spineG, radG);
  return svg;
}

/**
 * Build a sculptural phonetic-spine-only SVG monolith for Atlas station beacons.
 */
export function createSpineBeaconSvg(family, { sealed = false, className = 'atlas-spine-svg' } = {}) {
  ensureMaterialDefs();
  const svg = el('svg', {
    class: className,
    viewBox: '0 0 109 109',
    role: 'img',
    'aria-label': `${family.spine} family`
  });

  const g = el('g');
  // Center right-shifted borrowed spines like 戠 cleanly inside the 109x109 box
  if (family.spineBox && family.spineBox.cx > 60) {
    const shiftX = (54.5 - family.spineBox.cx).toFixed(1);
    g.setAttribute('transform', `translate(${shiftX}, 0)`);
  }

  const indices = family.spineStrokes.map((_, i) => i);
  renderSpineGroup(g, family.spineStrokes, indices, {
    darkFamily: !family.beam,
    sealed,
    scale: 1.02,
    includeWindows: true
  });

  svg.appendChild(g);
  return svg;
}
