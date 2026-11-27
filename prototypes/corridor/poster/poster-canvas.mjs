// BUNKI Interactive Kanji Wall — High-DPI Spatial Broadsheet Engine
// • Renders all 2,133–2,576 kanji on a crisp Kyoto Museum Washi broadsheet with 0% idle CPU
// • 650ms spring-physics FLIP morphing whenever Order, Sheet Mode, or Filters change!
// • Cursor-centered trackpad pinch zoom (0.75x -> 6.5x) + damped inertia pan + drag pan
// • 3-Stage Edward Tufte Semantic Zoom: Whole Wall -> Reading/Meaning -> Full Specimen Cards ON the sheet!
// • Real-Time Relational X-Ray: whisper-thin arcs & glow linking Phonetic Sound Cores, Radical Siblings & Word Partners!
// • Live Architectural Minimap with draggable viewport lens!

import { PAPER_STOCKS } from './poster-data.mjs';

const MINCHO_STACK = '"Shippori Mincho B1", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", Georgia, serif';
const SANS_STACK = '-apple-system, BlinkMacSystemFont, "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif';

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

function hexToRgba(hex, alpha) {
  if (!hex || !hex.startsWith('#')) return `rgba(24,32,43,${alpha})`;
  let h = hex.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

export function createPosterCanvas(stageEl, minimapCanvas, callbacks = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'kp-canvas';
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', 'Interactive 2,136 Japanese Kanji Broadsheet');
  stageEl.append(canvas);

  const ctx = canvas.getContext('2d', { alpha: false });
  const mctx = minimapCanvas?.getContext('2d') || null;

  // Viewport & Camera state (world coords in logical poster px)
  const cam = {
    x: 0, y: 0, zoom: 1,
    tx: 0, ty: 0, tZoom: 1,
    vx: 0, vy: 0,
    minZoom: 0.45,
    maxZoom: 6.2,
  };

  let vw = 1280;
  let vh = 760;
  let dpr = Math.min(2, window.devicePixelRatio || 1);

  // Broadsheet layout geometry
  const sheet = {
    x: 0, y: 0, w: 1520, h: 920,
    cell: 28, gap: 2,
    cols: 52,
    padX: 54, padTop: 52, padBottom: 42,
    titleJa: '常用漢字一覧表',
    subtitle: '',
    groups: [],       // { id, title, shortMark, sub, y, h, count, knownCount, filterSpec, colRect }
    marginTicks: [],  // { label, y, filterSpec }
    groupHeaders: [], // hit rects for clicking group headers in Grouped mode
  };

  // Persistent tile registry for smooth spring-physics FLIP morphing across remixes!
  const tileByChar = new Map();
  let visibleTiles = []; // sorted array of active tile objects
  let allRenderTiles = []; // including exiting/fading tiles during transitions
  let orderedChars = []; // for keyboard ← ↑ → ↓ spatial walking

  // Interaction state
  let hoverChar = null;
  let selectedChar = null;
  let xrayMode = 'smart'; // 'smart' | 'sound' | 'radical' | 'off'
  let paper = PAPER_STOCKS[0];
  let colorBy = 'mono';
  let sheetMode = 'wall';
  let dataRef = null;

  // Relational X-Ray sets for currently hovered/selected kanji
  let xrayFocusChar = null;
  let xraySoundSet = new Set();
  let xrayRadSet = new Set();
  let xrayPartnerSet = new Set();

  // Morph animation state
  let morphStart = 0;
  const MORPH_MS = 580;
  let morphing = false;
  let rafId = 0;
  let dirty = true;
  let minimapDirty = true;

  // Drag pan state
  let dragging = false;
  let dragMoved = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragLastX = 0;
  let dragLastY = 0;
  let miniDragging = false;

  function scheduleDraw() {
    dirty = true;
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  function resize() {
    const rect = stageEl.getBoundingClientRect();
    vw = Math.max(300, Math.round(rect.width || window.innerWidth));
    vh = Math.max(240, Math.round(rect.height || window.innerHeight - 120));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    canvas.style.width = `${vw}px`;
    canvas.style.height = `${vh}px`;
    if (minimapCanvas) {
      const mw = 156, mh = 96;
      minimapCanvas.width = Math.round(mw * dpr);
      minimapCanvas.height = Math.round(mh * dpr);
    }
    minimapDirty = true;
    scheduleDraw();
  }

  function screenToWorld(sx, sy) {
    return {
      x: (sx - vw * 0.5) / cam.zoom + cam.x,
      y: (sy - vh * 0.5) / cam.zoom + cam.y,
    };
  }

  function worldToScreen(wx, wy) {
    return {
      x: (wx - cam.x) * cam.zoom + vw * 0.5,
      y: (wy - cam.y) * cam.zoom + vh * 0.5,
    };
  }

  // Recompute X-Ray relational neighborhoods whenever hover/selected kanji changes
  function recomputeXRay() {
    const focus = hoverChar || selectedChar;
    if (focus === xrayFocusChar && xrayFocusChar !== null) return;
    xrayFocusChar = focus;
    xraySoundSet.clear();
    xrayRadSet.clear();
    xrayPartnerSet.clear();
    if (!focus || !dataRef || xrayMode === 'off') return;

    const it = dataRef.byChar.get(focus);
    if (!it) return;

    // 1) Keisei Phonetic Sound Cousins
    if (xrayMode === 'smart' || xrayMode === 'sound') {
      const coreKey = it.phoneticCore || (dataRef.phoneticSeriesMap.has(it.char) ? it.char : null);
      if (coreKey) {
        const series = dataRef.phoneticSeriesMap.get(coreKey);
        if (series) {
          for (const m of series.members) {
            if (m.char !== focus) xraySoundSet.add(m.char);
          }
        }
      }
    }

    // 2) Radical Siblings
    if (xrayMode === 'smart' || xrayMode === 'radical') {
      for (const t of visibleTiles) {
        if (t.char !== focus && t.item.radNum === it.radNum && !t.dim) {
          xrayRadSet.add(t.char);
        }
      }
    }

    // 3) Top Compound Word Partners
    if (xrayMode === 'smart') {
      const partners = dataRef.getCompoundPartners?.(focus) || [];
      for (const p of partners) {
        if (p.char !== focus) xrayPartnerSet.add(p.char);
      }
    }
  }

  // Compute exact museum broadsheet geometry for all visible kanji & start spring morph!
  function setLayout({ data, groups, matchSet, colorMode, mode, paperStock, titleJa, subtitle, animate = true, autoFit = false }) {
    dataRef = data;
    colorBy = colorMode;
    sheetMode = mode;
    if (paperStock) paper = paperStock;
    sheet.titleJa = titleJa || '常用漢字一覧表';
    sheet.subtitle = subtitle || '';

    const totalItems = groups.reduce((acc, g) => acc + g.items.length, 0);
    const isWall = mode === 'wall';
    const isPortrait = vw < 680;

    // Choose museum broadsheet proportions cleanly tailored to viewport & count!
    const availW = Math.max(320, vw - (isPortrait ? 20 : 64));
    const availH = Math.max(320, vh - (isPortrait ? 30 : 54));
    const cell = 28;
    const gap = 2;
    const step = cell + gap;

    let cols;
    if (isPortrait) {
      cols = totalItems <= 16 ? Math.max(4, Math.min(8, totalItems)) : totalItems <= 120 ? 10 : 14;
    } else if (totalItems <= 16) {
      cols = Math.max(4, Math.min(10, totalItems));
    } else if (totalItems <= 90) {
      cols = Math.min(16, Math.max(10, Math.ceil(Math.sqrt(totalItems * 1.45))));
    } else if (totalItems <= 260) {
      cols = Math.min(24, Math.max(14, Math.ceil(Math.sqrt(totalItems * 1.55))));
    } else if (totalItems <= 600) {
      cols = Math.min(34, Math.max(20, Math.ceil(Math.sqrt(totalItems * 1.6))));
    } else {
      const targetAspect = clamp(availW / availH, 1.28, 1.88);
      cols = clamp(Math.round(Math.sqrt(totalItems * targetAspect)), 36, 62);
    }

    const padX = isPortrait ? 26 : (totalItems > 400 ? 58 : 48);
    const padTop = 56;
    const padBottom = 46;
    const rawGridW = cols * step - gap;
    // Give focused subsets (like 8-kanji sound families) an elegant exhibition plate minimum width!
    const minPlateW = isPortrait ? 340 : (totalItems <= 60 ? 540 : 420);
    const sheetW = Math.max(minPlateW, rawGridW + padX * 2);
    const gridOffsetX = Math.max(padX, Math.round((sheetW - rawGridW) * 0.5));

    sheet.cell = cell;
    sheet.gap = gap;
    sheet.cols = cols;
    sheet.padX = padX;
    sheet.gridOffsetX = gridOffsetX;
    sheet.padTop = padTop;
    sheet.padBottom = padBottom;
    sheet.groups = [];
    sheet.marginTicks = [];
    sheet.groupHeaders = [];

    const now = performance.now();
    const nextVisible = [];
    const nextCharSet = new Set();
    const nextOrdered = [];
    const isDark = Boolean(paper.dark);

    let cursorY = padTop;

    // Decide whether Grouped Mode should use a crisp Multi-Column Swiss Catalog Layout!
    // (When there are many small families like Phonetic Series or Radical Families, 3-column Swiss catalog looks museum-grade!)
    const nonEmptyGroups = groups.filter((g) => g.items.length > 0);
    const avgGroupSize = nonEmptyGroups.length ? totalItems / nonEmptyGroups.length : totalItems;
    const useMultiColCatalog = !isWall && !isPortrait && nonEmptyGroups.length >= 12 && avgGroupSize <= 26;

    if (isWall) {
      let idx = 0;
      let lastTickY = -999;
      for (const g of nonEmptyGroups) {
        const startRow = Math.floor(idx / cols);
        const tickY = cursorY + startRow * step + cell * 0.5;
        if (g.shortMark && tickY - lastTickY >= 16 && nonEmptyGroups.length > 1) {
          sheet.marginTicks.push({ label: g.shortMark, y: tickY, filterSpec: g.filterSpec });
          lastTickY = tickY;
        }
        for (const it of g.items) {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const tx = gridOffsetX + col * step + cell * 0.5;
          const ty = cursorY + row * step + cell * 0.5;
          assignTile(it, tx, ty, idx, totalItems);
          idx++;
        }
      }
      const rows = Math.max(1, Math.ceil(totalItems / cols));
      cursorY += rows * step - gap + padBottom;
    } else if (useMultiColCatalog) {
      // Multi-Column Swiss Exhibition Catalog (3 balanced architectural columns!)
      const catCols = 3;
      const colGap = 32;
      const innerW = sheetW - padX * 2;
      const colW = Math.floor((innerW - colGap * (catCols - 1)) / catCols);
      const cellsPerCol = Math.max(6, Math.floor((colW + gap) / step));
      const colY = new Array(catCols).fill(padTop);

      for (const g of nonEmptyGroups) {
        // Place each group in whichever column is currently shortest (balanced masonry flow!)
        let bestC = 0;
        for (let c = 1; c < catCols; c++) {
          if (colY[c] < colY[bestC]) bestC = c;
        }
        const gx = padX + bestC * (colW + colGap);
        const gy = colY[bestC];
        const headH = 24;
        const knownCount = g.items.filter((x) => x.srsTier !== 'unseen').length;
        const gMeta = {
          id: g.id,
          title: g.title,
          shortMark: g.shortMark,
          sub: g.sub,
          y: gy,
          headH,
          count: g.items.length,
          knownCount,
          filterSpec: g.filterSpec,
          headRect: { x: gx, y: gy, w: colW, h: headH },
          compact: true,
        };
        sheet.groups.push(gMeta);
        sheet.groupHeaders.push(gMeta);

        const bodyY = gy + headH + 7;
        for (let i = 0; i < g.items.length; i++) {
          const it = g.items[i];
          const c = i % cellsPerCol;
          const r = Math.floor(i / cellsPerCol);
          const tx = gx + c * step + cell * 0.5;
          const ty = bodyY + r * step + cell * 0.5;
          assignTile(it, tx, ty, nextVisible.length, totalItems);
        }
        const rows = Math.max(1, Math.ceil(g.items.length / cellsPerCol));
        colY[bestC] = bodyY + rows * step - gap + 20;
      }
      cursorY = Math.max(...colY) + padBottom - 10;
    } else {
      for (const g of nonEmptyGroups) {
        const headH = 26;
        const knownCount = g.items.filter((x) => x.srsTier !== 'unseen').length;
        const headRect = { x: gridOffsetX, y: cursorY, w: rawGridW, h: headH };
        const gMeta = {
          id: g.id,
          title: g.title,
          shortMark: g.shortMark,
          sub: g.sub,
          y: cursorY,
          headH,
          count: g.items.length,
          knownCount,
          filterSpec: g.filterSpec,
          headRect,
          compact: false,
        };
        sheet.groups.push(gMeta);
        sheet.groupHeaders.push(gMeta);
        cursorY += headH + 8;

        for (let i = 0; i < g.items.length; i++) {
          const it = g.items[i];
          const col = i % cols;
          const row = Math.floor(i / cols);
          const tx = gridOffsetX + col * step + cell * 0.5;
          const ty = cursorY + row * step + cell * 0.5;
          assignTile(it, tx, ty, nextVisible.length, totalItems);
        }
        const rows = Math.max(1, Math.ceil(g.items.length / cols));
        cursorY += rows * step - gap + 22;
      }
      cursorY += padBottom - 10;
    }

    function assignTile(it, tx, ty, orderIdx, total) {
      const dim = Boolean(matchSet && !matchSet.has(it.char));
      const color = data.colorFor(it, colorBy, isDark);
      const srsDot = it.srsTier !== 'unseen' ? it.srsTierMeta[isDark ? 'darkColor' : 'color'] : null;
      const unseenSrs = colorBy === 'srs' && it.srsTier === 'unseen';
      let t = tileByChar.get(it.char);
      if (!t) {
        t = {
          char: it.char,
          item: it,
          sx: tx, sy: ty,
          x: tx, y: ty,
          tx, ty,
          sa: 0, a: animate ? 0 : 1, ta: 1,
          delay: 0,
          color, srsDot, dim, unseenSrs,
        };
        tileByChar.set(it.char, t);
      } else {
        t.item = it;
        t.sx = t.x;
        t.sy = t.y;
        t.sa = t.a;
        t.tx = tx;
        t.ty = ty;
        t.ta = 1;
        t.color = color;
        t.srsDot = srsDot;
        t.dim = dim;
        t.unseenSrs = unseenSrs;
      }
      // Subtle spatial wave stagger across the sheet during remix (0..110ms)
      t.delay = animate ? (orderIdx / Math.max(1, total)) * 95 : 0;
      if (!animate) {
        t.x = tx; t.y = ty; t.a = 1;
      }
      nextVisible.push(t);
      nextCharSet.add(it.char);
      nextOrdered.push(it.char);
    }

    // Any previously visible tile not in next set fades out cleanly
    const exiting = [];
    for (const t of visibleTiles) {
      if (!nextCharSet.has(t.char)) {
        t.sx = t.x; t.sy = t.y; t.sa = t.a;
        t.ta = 0;
        t.delay = 0;
        if (animate && t.a > 0.04) exiting.push(t);
        else t.a = 0;
      }
    }

    sheet.w = sheetW;
    sheet.h = Math.max(220, cursorY);
    sheet.x = 0;
    sheet.y = 0;

    visibleTiles = nextVisible;
    allRenderTiles = animate ? [...exiting, ...nextVisible] : nextVisible;
    orderedChars = nextOrdered;

    if (animate) {
      morphStart = now;
      morphing = true;
    } else {
      morphing = false;
    }

    xrayFocusChar = null;
    recomputeXRay();

    if (autoFit) {
      fitToScreen(animate);
    }
    minimapDirty = true;
    scheduleDraw();
  }

  let lastFitZoom = 1;
  function fitToScreen(smooth = true) {
    const isPortrait = vw < 680;
    const padW = isPortrait ? 14 : 62;
    const padH = isPortrait ? 64 : 68; // clears floating bottom-right control pill cleanly!
    const scaleX = (vw - padW) / Math.max(200, sheet.w);
    const scaleY = (vh - padH) / Math.max(180, sheet.h);
    let targetZoom = Math.min(scaleX, scaleY);
    if ((sheetMode === 'grouped' || isPortrait) && sheet.h > sheet.w * 1.35) {
      targetZoom = clamp(scaleX * 0.97, isPortrait ? 0.65 : 0.72, 1.55);
      cam.tx = sheet.w * 0.5;
      cam.ty = Math.min(sheet.h * 0.5, (vh * 0.5) / targetZoom - 12);
    } else {
      targetZoom = clamp(targetZoom, 0.45, 2.15);
      cam.tx = sheet.w * 0.5;
      cam.ty = sheet.h * 0.5 + (isPortrait ? 0 : 8 / targetZoom);
    }
    lastFitZoom = targetZoom;
    cam.tZoom = targetZoom;
    cam.minZoom = Math.min(0.45, targetZoom * 0.72);
    cam.vx = 0; cam.vy = 0;
    if (!smooth) {
      cam.x = cam.tx; cam.y = cam.ty; cam.zoom = cam.tZoom;
    }
    scheduleDraw();
  }

  function zoomBy(factor, pivotSx = vw * 0.5, pivotSy = vh * 0.5) {
    const before = screenToWorld(pivotSx, pivotSy);
    const nextZ = clamp(cam.tZoom * factor, cam.minZoom, cam.maxZoom);
    // Keep world point locked right under cursor!
    const afterX = before.x - (pivotSx - vw * 0.5) / nextZ;
    const afterY = before.y - (pivotSy - vh * 0.5) / nextZ;
    cam.tZoom = nextZ;
    cam.tx = clamp(afterX, -140, sheet.w + 140);
    cam.ty = clamp(afterY, -140, sheet.h + 140);
    scheduleDraw();
  }

  function zoomToKanji(ch, targetZoom = 2.6) {
    const t = tileByChar.get(ch);
    if (!t) return;
    cam.tZoom = clamp(Math.max(cam.tZoom, targetZoom), cam.minZoom, cam.maxZoom);
    cam.tx = t.tx;
    cam.ty = t.ty;
    cam.vx = 0; cam.vy = 0;
    scheduleDraw();
  }

  function hitTest(sx, sy) {
    const w = screenToWorld(sx, sy);
    // Check group headers first when in grouped mode
    if (sheetMode === 'grouped') {
      for (const gh of sheet.groupHeaders) {
        const r = gh.headRect;
        if (gh.filterSpec && w.x >= r.x && w.x <= r.x + r.w && w.y >= r.y && w.y <= r.y + r.h) {
          return { kind: 'group', group: gh };
        }
      }
    }
    // Check margin tick filters in Wall mode
    const tickAnchorX = sheet.gridOffsetX || sheet.padX;
    if (sheetMode === 'wall' && w.x >= tickAnchorX - 42 && w.x <= tickAnchorX - 4) {
      for (const tk of sheet.marginTicks) {
        if (tk.filterSpec && Math.abs(w.y - tk.y) <= 10) {
          return { kind: 'tick', tick: tk };
        }
      }
    }
    // Fast spatial check against visible tiles
    const half = (sheet.cell + sheet.gap) * 0.52;
    for (let i = visibleTiles.length - 1; i >= 0; i--) {
      const t = visibleTiles[i];
      if (Math.abs(w.x - t.x) <= half && Math.abs(w.y - t.y) <= half) {
        return { kind: 'tile', tile: t };
      }
    }
    return null;
  }

  // === POINTER, TRACKPAD PINCH & INERTIA PAN ===
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    if (e.ctrlKey || e.metaKey) {
      // Smooth cursor-centered trackpad pinch zoom!
      const factor = Math.exp(-e.deltaY * 0.0085);
      zoomBy(factor, sx, sy);
    } else {
      // Velvet two-finger trackpad pan across the broadsheet!
      const speed = 1.05 / cam.zoom;
      cam.tx = clamp(cam.tx + e.deltaX * speed, -100, sheet.w + 100);
      cam.ty = clamp(cam.ty + e.deltaY * speed, -100, sheet.h + 100);
      scheduleDraw();
    }
  }, { passive: false });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dragging = true;
    dragMoved = false;
    dragStartX = dragLastX = e.clientX;
    dragStartY = dragLastY = e.clientY;
    cam.vx = 0; cam.vy = 0;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('is-grabbing');
  });

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (dragging) {
      const dx = e.clientX - dragLastX;
      const dy = e.clientY - dragLastY;
      dragLastX = e.clientX;
      dragLastY = e.clientY;
      if (Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 4) dragMoved = true;
      if (dragMoved) {
        const invZ = 1 / cam.zoom;
        cam.tx = clamp(cam.tx - dx * invZ, -120, sheet.w + 120);
        cam.ty = clamp(cam.ty - dy * invZ, -120, sheet.h + 120);
        cam.vx = -dx * invZ * 0.45;
        cam.vy = -dy * invZ * 0.45;
        scheduleDraw();
      }
      return;
    }

    const hit = hitTest(sx, sy);
    const nextHover = hit?.kind === 'tile' ? hit.tile.char : null;
    canvas.style.cursor = hit ? 'pointer' : 'grab';
    if (nextHover !== hoverChar) {
      hoverChar = nextHover;
      recomputeXRay();
      callbacks.onHover?.(hoverChar ? dataRef?.byChar.get(hoverChar) : null, {
        soundCount: xraySoundSet.size,
        radCount: xrayRadSet.size,
        partnerCount: xrayPartnerSet.size,
      });
      scheduleDraw();
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false;
    canvas.classList.remove('is-grabbing');
    try { canvas.releasePointerCapture(e.pointerId); } catch {}
    if (!dragMoved) {
      const rect = canvas.getBoundingClientRect();
      const hit = hitTest(e.clientX - rect.left, e.clientY - rect.top);
      if (hit?.kind === 'tile') {
        selectedChar = hit.tile.char;
        xrayFocusChar = null;
        recomputeXRay();
        callbacks.onSelect?.(hit.tile.char);
        scheduleDraw();
      } else if (hit?.kind === 'group' && hit.group.filterSpec) {
        callbacks.onGroupClick?.(hit.group.filterSpec);
      } else if (hit?.kind === 'tick' && hit.tick.filterSpec) {
        callbacks.onGroupClick?.(hit.tick.filterSpec);
      }
    } else {
      scheduleDraw();
    }
  });

  canvas.addEventListener('dblclick', (e) => {
    const rect = canvas.getBoundingClientRect();
    const hit = hitTest(e.clientX - rect.left, e.clientY - rect.top);
    if (hit?.kind === 'tile') {
      if (cam.tZoom > 2.8) fitToScreen(true);
      else zoomToKanji(hit.tile.char, 3.4);
    } else {
      fitToScreen(true);
    }
  });

  canvas.addEventListener('pointerleave', () => {
    if (hoverChar) {
      hoverChar = null;
      recomputeXRay();
      callbacks.onHover?.(null);
      scheduleDraw();
    }
  });

  // Minimap click & drag navigation!
  if (minimapCanvas) {
    const panFromMinimap = (e) => {
      const rect = minimapCanvas.getBoundingClientRect();
      const nx = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      const ny = clamp((e.clientY - rect.top) / rect.height, 0, 1);
      cam.tx = nx * sheet.w;
      cam.ty = ny * sheet.h;
      cam.vx = 0; cam.vy = 0;
      scheduleDraw();
    };
    minimapCanvas.addEventListener('pointerdown', (e) => {
      miniDragging = true;
      minimapCanvas.setPointerCapture(e.pointerId);
      panFromMinimap(e);
    });
    minimapCanvas.addEventListener('pointermove', (e) => {
      if (miniDragging) panFromMinimap(e);
    });
    minimapCanvas.addEventListener('pointerup', (e) => {
      miniDragging = false;
      try { minimapCanvas.releasePointerCapture(e.pointerId); } catch {}
    });
  }

  // === MAIN RENDER LOOP (Runs ONLY when dirty or animating — 0% idle CPU!) ===
  function tick(now) {
    rafId = 0;
    let keepGoing = false;

    // 1) Camera spring damping + inertia
    if (!dragging && (Math.abs(cam.vx) > 0.08 || Math.abs(cam.vy) > 0.08)) {
      cam.tx = clamp(cam.tx + cam.vx, -100, sheet.w + 100);
      cam.ty = clamp(cam.ty + cam.vy, -100, sheet.h + 100);
      cam.vx *= 0.86;
      cam.vy *= 0.86;
      keepGoing = true;
    } else {
      cam.vx = 0; cam.vy = 0;
    }

    const dx = cam.tx - cam.x;
    const dy = cam.ty - cam.y;
    const dz = cam.tZoom - cam.zoom;
    if (Math.abs(dx) > 0.12 || Math.abs(dy) > 0.12 || Math.abs(dz) > 0.0012) {
      cam.x += dx * 0.22;
      cam.y += dy * 0.22;
      cam.zoom += dz * 0.22;
      keepGoing = true;
    } else {
      cam.x = cam.tx; cam.y = cam.ty; cam.zoom = cam.tZoom;
    }

    // 2) Spring-physics FLIP morphing across all tiles!
    if (morphing) {
      const elapsed = now - morphStart;
      let stillMoving = false;
      for (const t of allRenderTiles) {
        const localT = clamp((elapsed - t.delay) / MORPH_MS, 0, 1);
        if (localT < 1) stillMoving = true;
        const e = easeOutCubic(localT);
        // Subtle perpendicular arc bow during long flights so morph feels alive, never robotic!
        const distX = t.tx - t.sx;
        const distY = t.ty - t.sy;
        const bow = Math.sin(localT * Math.PI) * Math.min(26, Math.hypot(distX, distY) * 0.06);
        t.x = lerp(t.sx, t.tx, e);
        t.y = lerp(t.sy, t.ty, e) - bow;
        t.a = lerp(t.sa, t.ta, e);
      }
      if (!stillMoving) {
        morphing = false;
        allRenderTiles = visibleTiles;
        minimapDirty = true;
      } else {
        keepGoing = true;
      }
    }

    draw();
    drawMinimap();
    // Auto-show Minimap ONLY when sheet overflows viewport (zero clutter on full-wall fit!)
    const overflows = (sheet.w * cam.zoom > vw * 0.96) || (sheet.h * cam.zoom > vh * 0.96);
    callbacks.onCamera?.(cam.zoom, overflows);

    dirty = false;
    if (keepGoing || dirty) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function draw() {
    ctx.save();
    ctx.scale(dpr, dpr);

    // 1) Gallery Desk Background
    ctx.fillStyle = paper.desk;
    ctx.fillRect(0, 0, vw, vh);

    // World Transform
    ctx.translate(vw * 0.5, vh * 0.5);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    // Compute visible world frustum for razor-fast culling!
    const visL = cam.x - (vw * 0.5) / cam.zoom - 60;
    const visR = cam.x + (vw * 0.5) / cam.zoom + 60;
    const visT = cam.y - (vh * 0.5) / cam.zoom - 60;
    const visB = cam.y + (vh * 0.5) / cam.zoom + 60;

    // 2) Monumental Washi Broadsheet Paper Plate with soft elevation shadow
    ctx.save();
    ctx.shadowColor = paper.dark ? 'rgba(0,0,0,0.55)' : 'rgba(18,22,30,0.16)';
    ctx.shadowBlur = 34 / Math.sqrt(cam.zoom);
    ctx.shadowOffsetY = 10 / Math.sqrt(cam.zoom);
    ctx.fillStyle = paper.sheet;
    ctx.fillRect(0, 0, sheet.w, sheet.h);
    ctx.restore();

    // Crisp outer museum registration hairline + inner framing rule
    ctx.strokeStyle = paper.sheetEdge;
    ctx.lineWidth = Math.max(0.6, 1 / cam.zoom);
    ctx.strokeRect(0.5, 0.5, sheet.w - 1, sheet.h - 1);

    // Subtle 4 corner Swiss print crop/registration ticks
    const tickL = 10;
    ctx.strokeStyle = paper.marginRule;
    ctx.beginPath();
    // TL
    ctx.moveTo(12, 22); ctx.lineTo(12, 12); ctx.lineTo(22, 12);
    // TR
    ctx.moveTo(sheet.w - 22, 12); ctx.lineTo(sheet.w - 12, 12); ctx.lineTo(sheet.w - 12, 22);
    // BL
    ctx.moveTo(12, sheet.h - 22); ctx.lineTo(12, sheet.h - 12); ctx.lineTo(22, sheet.h - 12);
    // BR
    ctx.moveTo(sheet.w - 22, sheet.h - 12); ctx.lineTo(sheet.w - 12, sheet.h - 12); ctx.lineTo(sheet.w - 12, sheet.h - 22);
    ctx.stroke();

    // Broadsheet Typographic Colophon Header (collision-proof at EVERY plate width!)
    const innerW = Math.max(160, sheet.w - sheet.padX * 2);
    ctx.fillStyle = paper.inkMid;
    ctx.font = `600 12.5px ${MINCHO_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let titleStr = sheet.titleJa;
    const maxTitleW = innerW * (sheet.subtitle && innerW >= 620 ? 0.56 : 0.96);
    while (titleStr.length > 6 && ctx.measureText(titleStr).width > maxTitleW) {
      titleStr = `${titleStr.slice(0, -2)}…`;
    }
    ctx.fillText(titleStr, sheet.padX, 25);

    if (sheet.subtitle) {
      ctx.fillStyle = paper.inkSoft;
      ctx.font = `500 9.5px ${SANS_STACK}`;
      const subW = ctx.measureText(sheet.subtitle).width;
      if (innerW >= 620 && ctx.measureText(titleStr).width + subW + 24 <= innerW) {
        ctx.textAlign = 'right';
        ctx.fillText(sheet.subtitle, sheet.w - sheet.padX, 25);
      } else {
        let subStr = sheet.subtitle;
        while (subStr.length > 10 && ctx.measureText(subStr).width > innerW) {
          subStr = `${subStr.slice(0, -2)}…`;
        }
        ctx.textAlign = 'left';
        ctx.fillText(subStr, sheet.padX, 38);
      }
    }

    // Fine rule beneath paper colophon
    ctx.strokeStyle = paper.gridLine;
    ctx.lineWidth = Math.max(0.5, 0.9 / cam.zoom);
    ctx.beginPath();
    ctx.moveTo(sheet.padX, 45);
    ctx.lineTo(sheet.w - sheet.padX, 45);
    ctx.stroke();

    // Subtle Kyoto Museum Hanko Colophon Stamp at bottom-right margin of the Washi broadsheet!
    if (sheet.w >= 460 && sheet.h >= 240) {
      const hx = sheet.w - sheet.padX - 18;
      const hy = sheet.h - 24;
      ctx.save();
      ctx.strokeStyle = hexToRgba(paper.accentShu, 0.52);
      ctx.lineWidth = 1;
      ctx.strokeRect(hx, hy, 18, 13);
      ctx.fillStyle = hexToRgba(paper.accentShu, 0.68);
      ctx.font = `700 7.2px ${MINCHO_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('分岐', hx + 9, hy + 6.8);
      ctx.fillStyle = paper.inkSoft;
      ctx.font = `500 8.5px ${SANS_STACK}`;
      ctx.textAlign = 'right';
      ctx.fillText('BUNKI KANJI ARCHIVE', hx - 6, hy + 6.8);
      ctx.restore();
    }

    // Wall mode: delicate Swiss marginalia section markers printed along left margin!
    if (sheetMode === 'wall' && sheet.marginTicks.length) {
      const tickX = sheet.gridOffsetX || sheet.padX;
      ctx.font = `600 9.5px ${MINCHO_STACK}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (const tk of sheet.marginTicks) {
        if (tk.y < visT || tk.y > visB) continue;
        ctx.fillStyle = paper.inkSoft;
        ctx.fillText(tk.label, tickX - 10, tk.y);
        ctx.strokeStyle = paper.marginRule;
        ctx.beginPath();
        ctx.moveTo(tickX - 6, tk.y);
        ctx.lineTo(tickX - 2, tk.y);
        ctx.stroke();
      }
    }

    // Grouped mode: crisp Swiss section headers + live per-group SRS progress micro-bars!
    if (sheetMode === 'grouped') {
      for (const g of sheet.groups) {
        if (g.y + g.headH < visT || g.y > visB) continue;
        const r = g.headRect;
        ctx.fillStyle = paper.ink;
        ctx.font = `700 ${g.compact ? 11.8 : 13}px ${MINCHO_STACK}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        const lblRight = g.knownCount > 0 ? `${g.knownCount}/${g.count} SRS` : `${g.count}`;
        ctx.font = `500 10px ${SANS_STACK}`;
        const rightW = ctx.measureText(lblRight).width + 10;

        ctx.font = `700 ${g.compact ? 11.8 : 13}px ${MINCHO_STACK}`;
        let gTitle = g.title;
        const maxTitle = Math.max(80, r.w - rightW);
        while (gTitle.length > 5 && ctx.measureText(gTitle).width > maxTitle) gTitle = `${gTitle.slice(0, -2)}…`;
        ctx.fillText(gTitle, r.x, r.y + 16);

        if (g.sub && !g.compact) {
          const tw = ctx.measureText(gTitle).width;
          if (tw + 70 < maxTitle) {
            ctx.fillStyle = paper.inkSoft;
            ctx.font = `400 10.5px ${SANS_STACK}`;
            ctx.fillText(`  ${g.sub}`, r.x + tw + 4, r.y + 16);
          }
        }

        // Right-aligned count + quiet SRS progress ratio
        ctx.textAlign = 'right';
        ctx.font = `500 10px ${SANS_STACK}`;
        ctx.fillStyle = paper.inkMid;
        ctx.fillText(lblRight, r.x + r.w, r.y + 16);

        // Rule below header (with subtle colored SRS progress fill!)
        ctx.strokeStyle = paper.marginRule;
        ctx.lineWidth = Math.max(0.6, 0.9 / cam.zoom);
        ctx.beginPath();
        ctx.moveTo(r.x, r.y + 22);
        ctx.lineTo(r.x + r.w, r.y + 22);
        ctx.stroke();

        if (g.knownCount > 0) {
          ctx.strokeStyle = paper.accentGold;
          ctx.lineWidth = Math.max(1.2, 1.8 / cam.zoom);
          ctx.beginPath();
          ctx.moveTo(r.x, r.y + 22);
          ctx.lineTo(r.x + r.w * (g.knownCount / Math.max(1, g.count)), r.y + 22);
          ctx.stroke();
        }
      }
    }

    // === 3-STAGE SEMANTIC ZOOM DETERMINATION ===
    // Stage 0 (Overview): pure monumental kanji
    // Stage 1 (Medium: zoom >= 1.75): crisp kanji + English gloss/reading + light cell frame
    // Stage 2 (Close-up: zoom >= 3.1): full archival specimen card right on the wall!
    const z = cam.zoom;
    const semanticStage = z >= 3.1 ? 2 : z >= 1.75 ? 1 : 0;
    const cell = sheet.cell;
    const half = cell * 0.5;
    const colored = colorBy !== 'mono';
    const hasXRay = Boolean(xrayFocusChar && xrayMode !== 'off' && (xraySoundSet.size || xrayRadSet.size || xrayPartnerSet.size));

    // 3) Draw Tiles (batched carefully for razor-crisp typography!)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const mainFontSize = semanticStage === 2 ? 12.6 : semanticStage === 1 ? 15.6 : 19.2;
    const mainFont = `500 ${mainFontSize}px ${MINCHO_STACK}`;
    const selectedFont = `700 ${mainFontSize}px ${MINCHO_STACK}`;

    let hoverTile = null;
    let selectedTile = null;

    // Pass A: Tile Backgrounds & Hairline Specimen Frames
    for (const t of allRenderTiles) {
      if (t.a <= 0.02) continue;
      if (t.x + half < visL || t.x - half > visR || t.y + half < visT || t.y - half > visB) continue;

      const isSel = t.char === selectedChar;
      const isHov = t.char === hoverChar;
      if (isHov) hoverTile = t;
      if (isSel) selectedTile = t;

      const isSound = hasXRay && xraySoundSet.has(t.char);
      const isRad = hasXRay && xrayRadSet.has(t.char);
      const isPart = hasXRay && xrayPartnerSet.has(t.char);

      const x0 = t.x - half;
      const y0 = t.y - half;

      // Background wash
      if (isSel && !colored) {
        ctx.fillStyle = paper.ink;
        ctx.fillRect(x0 + 0.5, y0 + 0.5, cell - 1, cell - 1);
      } else if (isSel && colored && t.color) {
        ctx.fillStyle = hexToRgba(t.color, paper.dark ? 0.28 : 0.20);
        ctx.fillRect(x0 + 0.5, y0 + 0.5, cell - 1, cell - 1);
      } else if (isSound) {
        ctx.fillStyle = hexToRgba(paper.accentShu, paper.dark ? 0.24 : 0.14);
        ctx.fillRect(x0 + 0.5, y0 + 0.5, cell - 1, cell - 1);
      } else if (isPart) {
        ctx.fillStyle = hexToRgba(paper.accentGold, paper.dark ? 0.22 : 0.15);
        ctx.fillRect(x0 + 0.5, y0 + 0.5, cell - 1, cell - 1);
      } else if (isRad) {
        ctx.fillStyle = hexToRgba(paper.accentAi, paper.dark ? 0.18 : 0.09);
        ctx.fillRect(x0 + 0.5, y0 + 0.5, cell - 1, cell - 1);
      } else if (colored && t.color && !t.dim && !t.unseenSrs) {
        ctx.fillStyle = hexToRgba(t.color, paper.dark ? 0.16 : 0.11);
        ctx.fillRect(x0 + 0.5, y0 + 0.5, cell - 1, cell - 1);
      }

      // Crisp hairline specimen box at Semantic Stage 1 & 2, or X-ray ring
      if (isSel) {
        ctx.strokeStyle = colored && t.color ? t.color : paper.ink;
        ctx.lineWidth = Math.max(1.2, 1.8 / z);
        ctx.strokeRect(x0 + 0.8, y0 + 0.8, cell - 1.6, cell - 1.6);
      } else if (isSound) {
        ctx.strokeStyle = hexToRgba(paper.accentShu, 0.72);
        ctx.lineWidth = Math.max(0.8, 1.1 / z);
        ctx.strokeRect(x0 + 0.6, y0 + 0.6, cell - 1.2, cell - 1.2);
      } else if (isPart) {
        ctx.strokeStyle = hexToRgba(paper.accentGold, 0.72);
        ctx.lineWidth = Math.max(0.8, 1.0 / z);
        ctx.strokeRect(x0 + 0.6, y0 + 0.6, cell - 1.2, cell - 1.2);
      } else if (semanticStage >= 1 && !t.dim) {
        ctx.strokeStyle = paper.gridLine;
        ctx.lineWidth = Math.max(0.35, 0.6 / z);
        ctx.strokeRect(x0 + 0.4, y0 + 0.4, cell - 0.8, cell - 0.8);
      }
    }

    // Pass B: Whisper-Thin Relational X-Ray Silk Arcs (drawn BEHIND glyphs so text stays 100% razor legible!)
    const anchorTile = hoverTile || selectedTile;
    if (anchorTile && hasXRay && !morphing) {
      ctx.save();
      // Sound Core cousins -> warm Vermilion silk arcs
      if (xraySoundSet.size > 0) {
        ctx.strokeStyle = hexToRgba(paper.accentShu, paper.dark ? 0.46 : 0.34);
        ctx.lineWidth = Math.max(0.7, 1.15 / z);
        for (const ch of xraySoundSet) {
          const target = tileByChar.get(ch);
          if (!target || target.a < 0.5) continue;
          drawSilkArc(ctx, anchorTile.x, anchorTile.y, target.x, target.y, 0.14);
        }
      }
      // Compound word partners -> delicate Gold dashed threads
      if (xrayPartnerSet.size > 0) {
        ctx.strokeStyle = hexToRgba(paper.accentGold, paper.dark ? 0.52 : 0.42);
        ctx.lineWidth = Math.max(0.65, 1.0 / z);
        ctx.setLineDash([3 / z, 3 / z]);
        for (const ch of xrayPartnerSet) {
          const target = tileByChar.get(ch);
          if (!target || target.a < 0.5) continue;
          drawSilkArc(ctx, anchorTile.x, anchorTile.y, target.x, target.y, -0.10);
        }
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    // Pass C: Crisp Vector Kanji Glyphs (font set ONCE outside loop for blistering speed!)
    ctx.font = mainFont;
    for (const t of allRenderTiles) {
      if (t.a <= 0.02) continue;
      if (t.x + half < visL || t.x - half > visR || t.y + half < visT || t.y - half > visB) continue;
      if (t === hoverTile) continue; // drawn elevated on top in Pass E!

      const isSel = t === selectedTile;
      const isXHit = hasXRay && (xraySoundSet.has(t.char) || xrayRadSet.has(t.char) || xrayPartnerSet.has(t.char));

      let alpha = t.a;
      if (t.dim) alpha *= 0.14;
      else if (t.unseenSrs && !isSel && !isXHit) alpha *= 0.28;
      else if (hasXRay && !isSel && !isXHit) alpha *= 0.42;

      ctx.globalAlpha = alpha;

      if (isSel && !colored) {
        ctx.fillStyle = paper.sheet;
      } else if (hasXRay && xraySoundSet.has(t.char) && !colored) {
        ctx.fillStyle = paper.accentShu;
      } else if (colored && t.color) {
        ctx.fillStyle = t.color;
      } else {
        ctx.fillStyle = paper.ink;
      }

      const glyphY = semanticStage === 2 ? t.y - 2.6 : semanticStage === 1 ? t.y - 2.4 : t.y + 0.5;
      if (isSel) {
        ctx.font = selectedFont;
        ctx.fillText(t.char, t.x, glyphY);
        ctx.font = mainFont;
      } else {
        ctx.fillText(t.char, t.x, glyphY);
      }

      // Quiet corner dot indicating Bunki SRS-tracked kanji even in Monochrome mode!
      if (t.srsDot && !t.dim) {
        ctx.globalAlpha = Math.min(1, t.a * 0.92);
        ctx.fillStyle = t.srsDot;
        if (semanticStage === 2) {
          // Live SRS confidence micro-bar right along bottom of specimen tile!
          const bw = (cell - 6) * clamp((t.item.srsScore || 24) / 100, 0.14, 1);
          ctx.fillRect(t.x - half + 3, t.y + half - 2.4, bw, 1.4);
        } else {
          ctx.beginPath();
          ctx.arc(t.x + half - 3.2, t.y - half + 3.2, 1.65, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Pass D: Semantic Zoom Micro-Typography (Stage 1: Meaning/Reading · Stage 2: Full Specimen Card!)
    if (semanticStage >= 1 && !morphing) {
      const subFont = `500 ${semanticStage === 2 ? 3.5 : 4.2}px ${SANS_STACK}`;
      const rdFont = `500 3.4px ${MINCHO_STACK}`;
      const badgeFont = `600 2.7px ${SANS_STACK}`;

      for (const t of visibleTiles) {
        if (t.a <= 0.2 || t.dim || t === hoverTile) continue;
        if (t.x + half < visL || t.x - half > visR || t.y + half < visT || t.y - half > visB) continue;

        const isSel = t === selectedTile;
        const isXHit = hasXRay && (xraySoundSet.has(t.char) || xrayRadSet.has(t.char) || xrayPartnerSet.has(t.char));
        ctx.globalAlpha = hasXRay && !isSel && !isXHit ? 0.35 : (t.unseenSrs ? 0.32 : 0.88);

        if (semanticStage === 1) {
          ctx.font = subFont;
          ctx.fillStyle = isSel && !colored ? paper.sheet : paper.inkMid;
          const shortGloss = t.item.meaning.length > 9 ? `${t.item.meaning.slice(0, 8)}…` : t.item.meaning;
          ctx.fillText(shortGloss, t.x, t.y + half - 4.4);
        } else {
          // Stage 2: Museum Specimen Card right on the paper!
          // Top-left Grade stamp
          ctx.font = badgeFont;
          ctx.textAlign = 'left';
          ctx.fillStyle = isSel && !colored ? paper.sheet : paper.inkSoft;
          ctx.fillText(t.item.gradeMeta.ja, t.x - half + 2.2, t.y - half + 3.4);

          // Top-right Stroke count
          ctx.textAlign = 'right';
          ctx.fillText(`${t.item.strokes}画`, t.x + half - 2.2, t.y - half + 3.4);

          // Bottom centered: reading + short English gloss
          ctx.textAlign = 'center';
          ctx.font = rdFont;
          ctx.fillStyle = isSel && !colored ? paper.sheet : paper.accentShu;
          const rd = (t.item.reading || '').slice(0, 5);
          if (rd) ctx.fillText(rd, t.x, t.y + 5.6);

          ctx.font = subFont;
          ctx.fillStyle = isSel && !colored ? paper.sheet : paper.inkMid;
          const gloss = t.item.meaning.length > 10 ? `${t.item.meaning.slice(0, 9)}…` : t.item.meaning;
          ctx.fillText(gloss, t.x, t.y + 9.8);
        }
      }
      ctx.textAlign = 'center';
    }

    // Pass E: Tactile Optical Watchmaker's Loupe on Hovered Kanji!
    if (hoverTile && hoverTile.a > 0.2) {
      const t = hoverTile;
      const lift = clamp(1.36 / Math.pow(z, 0.22), 1.08, 1.46);
      const box = cell * lift;
      const bx = t.x - box * 0.5;
      const by = t.y - box * 0.5 - 1.5 / z;

      ctx.save();
      ctx.globalAlpha = 1;
      ctx.shadowColor = paper.dark ? 'rgba(0,0,0,0.65)' : 'rgba(16,22,34,0.28)';
      ctx.shadowBlur = 16 / z;
      ctx.shadowOffsetY = 5 / z;
      ctx.fillStyle = paper.sheet;
      ctx.fillRect(bx, by, box, box);
      ctx.restore();

      ctx.globalAlpha = 1;
      ctx.strokeStyle = colored && t.color ? t.color : paper.accentShu;
      ctx.lineWidth = Math.max(1.0, 1.6 / z);
      ctx.strokeRect(bx, by, box, box);

      ctx.fillStyle = colored && t.color ? t.color : paper.ink;
      ctx.font = `600 ${Math.round(mainFontSize * lift * 10) / 10}px ${MINCHO_STACK}`;
      ctx.fillText(t.char, t.x, by + box * (semanticStage >= 1 ? 0.42 : 0.52));

      if (semanticStage >= 1) {
        ctx.font = `500 ${4.1 * lift * 0.88}px ${SANS_STACK}`;
        ctx.fillStyle = paper.inkMid;
        const g = t.item.meaning.length > 10 ? `${t.item.meaning.slice(0, 9)}…` : t.item.meaning;
        ctx.fillText(g, t.x, by + box * 0.80);
      }

      if (t.srsDot) {
        ctx.fillStyle = t.srsDot;
        ctx.beginPath();
        ctx.arc(bx + box - 4, by + 4, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawSilkArc(c, x1, y1, x2, y2, curveDir) {
    const mx = (x1 + x2) * 0.5;
    const my = (y1 + y2) * 0.5;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const offset = Math.min(85, dist * Math.abs(curveDir)) * Math.sign(curveDir);
    const cx = mx - (dy / dist) * offset;
    const cy = my + (dx / dist) * offset;
    c.beginPath();
    c.moveTo(x1, y1);
    c.quadraticCurveTo(cx, cy, x2, y2);
    c.stroke();
  }

  // Offscreen static minimap buffer so drawing the moving viewport box is < 0.1ms!
  const miniBuffer = document.createElement('canvas');
  function rebuildMinimapBuffer(mw, mh) {
    miniBuffer.width = Math.round(mw * dpr);
    miniBuffer.height = Math.round(mh * dpr);
    const bctx = miniBuffer.getContext('2d');
    bctx.scale(dpr, dpr);
    bctx.fillStyle = paper.sheet;
    bctx.fillRect(0, 0, mw, mh);

    const sx = mw / Math.max(1, sheet.w);
    const sy = mh / Math.max(1, sheet.h);
    const dotW = Math.max(1.2, sheet.cell * sx);
    const dotH = Math.max(1.2, sheet.cell * sy);
    const colored = colorBy !== 'mono';

    for (const t of visibleTiles) {
      if (t.dim) continue;
      if (t.unseenSrs) {
        bctx.fillStyle = paper.gridLine;
      } else if (colored && t.color) {
        bctx.fillStyle = t.color;
      } else if (t.srsDot) {
        bctx.fillStyle = t.srsDot;
      } else {
        bctx.fillStyle = paper.inkSoft;
      }
      bctx.fillRect(t.tx * sx - dotW * 0.5, t.ty * sy - dotH * 0.5, dotW, dotH);
    }
    minimapDirty = false;
  }

  function drawMinimap() {
    if (!mctx || !minimapCanvas) return;
    const mw = minimapCanvas.width / dpr;
    const mh = minimapCanvas.height / dpr;
    if (minimapDirty) rebuildMinimapBuffer(mw, mh);

    mctx.save();
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.clearRect(0, 0, minimapCanvas.width, minimapCanvas.height);
    mctx.drawImage(miniBuffer, 0, 0);
    mctx.scale(dpr, dpr);

    // Draw live viewport frame in vermilion ink
    const sx = mw / Math.max(1, sheet.w);
    const sy = mh / Math.max(1, sheet.h);
    const visL = cam.x - (vw * 0.5) / cam.zoom;
    const visT = cam.y - (vh * 0.5) / cam.zoom;
    const visW = vw / cam.zoom;
    const visH = vh / cam.zoom;

    const rx = clamp(visL * sx, 1, mw - 6);
    const ry = clamp(visT * sy, 1, mh - 6);
    const rw = clamp(visW * sx, 6, mw - rx - 1);
    const rh = clamp(visH * sy, 6, mh - ry - 1);

    mctx.fillStyle = hexToRgba(paper.accentShu, 0.14);
    mctx.fillRect(rx, ry, rw, rh);
    mctx.strokeStyle = paper.accentShu;
    mctx.lineWidth = 1.25;
    mctx.strokeRect(rx, ry, rw, rh);
    mctx.restore();
  }

  // Keyboard spatial walking across the wall (← ↑ → ↓)
  function stepSelection(dir) {
    if (!orderedChars.length) return null;
    if (!selectedChar) {
      selectedChar = orderedChars[0];
    } else {
      const idx = orderedChars.indexOf(selectedChar);
      if (idx < 0) selectedChar = orderedChars[0];
      else {
        const delta = dir === 'left' ? -1 : dir === 'right' ? 1 : dir === 'up' ? -sheet.cols : sheet.cols;
        const nextIdx = clamp(idx + delta, 0, orderedChars.length - 1);
        selectedChar = orderedChars[nextIdx];
      }
    }
    xrayFocusChar = null;
    recomputeXRay();
    const t = tileByChar.get(selectedChar);
    if (t && cam.zoom > 1.2) {
      // Gently keep selected tile in frame
      cam.tx = lerp(cam.tx, t.tx, 0.5);
      cam.ty = lerp(cam.ty, t.ty, 0.5);
    }
    scheduleDraw();
    return selectedChar;
  }

  return {
    canvas,
    resize,
    setLayout,
    fitToScreen,
    zoomBy,
    zoomToKanji,
    stepSelection,
    setSelected(ch) {
      selectedChar = ch;
      xrayFocusChar = null;
      recomputeXRay();
      scheduleDraw();
    },
    setPaper(paperStock) {
      paper = paperStock;
      minimapDirty = true;
      scheduleDraw();
    },
    setXRayMode(mode) {
      xrayMode = mode;
      xrayFocusChar = null;
      recomputeXRay();
      scheduleDraw();
    },
    getZoom: () => cam.tZoom,
    getVisibleCount: () => visibleTiles.length,
    getVisibleChars: () => orderedChars,
    getXRayCounts: () => ({ sound: xraySoundSet.size, radical: xrayRadSet.size, partner: xrayPartnerSet.size }),
    forceRedraw() { minimapDirty = true; scheduleDraw(); },
  };
}
