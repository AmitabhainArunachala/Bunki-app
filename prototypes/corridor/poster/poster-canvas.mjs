// BUNKI Interactive Kanji Wall — High-DPI Spatial Broadsheet Engine
// • 3 Coherent, Order-Respecting Architectural Layouts:
//     1. Wall (Uniform museum broadsheet — calm, crisp monochrome default)
//     2. Grouped (Swiss exhibition catalog — 3/4-column masonry for Radicals & Verified Sound Families)
//     3. Scale (Ordered Proportional Strata — respects active Order! Foundational kanji monumental, rare finer — ZERO Unicode confetti!)
// • ZERO Mystery Cobwebs! Resting clicks select cleanly; explicit 1-at-a-time Connection Lenses:
//     - 'none' (Clean calm resting wall — default!)
//     - 'words' (Highlights compound word partners WITH crisp inline Japanese+English word pills like 「文化 culture」 right on the wall!)
//     - 'sound' (Highlights ONLY verified Keisei sound cousins with shared reading pills + delicate arcs!)
//     - 'radical' (Highlights ONLY official Kangxi radical family siblings in calm Indigo!)
//     - 'parts' (Highlights constituent parts inside & kanji built using this visual shape!)
// • 120fps Offscreen Broadsheet Cache + 3-Stage Semantic Zoom + Direct Trackpad/Safari/Touch Hand!

import { PAPER_STOCKS } from './poster-data.mjs';

const MINCHO_STACK = '"Shippori Mincho B1", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", Georgia, serif';
const SANS_STACK = '-apple-system, BlinkMacSystemFont, "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif';
const NOTCH = 4.000244140625;

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
function isNotchedWheel(d) {
  const a = Math.abs(d);
  if (a < 4) return false;
  const q = a / NOTCH;
  return (Math.abs(q - Math.round(q)) < 1e-4 && Math.abs(a - Math.round(a)) > 1e-6) || (a >= 100 && (a % 100 === 0 || a % 120 === 0));
}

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
  canvas.setAttribute('aria-label', 'Interactive Japanese Kanji Broadsheet');
  stageEl.append(canvas);

  const ctx = canvas.getContext('2d', { alpha: false });
  const mctx = minimapCanvas?.getContext('2d') || null;

  const cam = { x: 0, y: 0, zoom: 1, tx: 0, ty: 0, tZoom: 1, minZoom: 0.35, maxZoom: 9.0 };

  let vw = 1280;
  let vh = 760;
  let dpr = Math.min(2, window.devicePixelRatio || 1);

  const sheet = {
    x: 0, y: 0, w: 1520, h: 920,
    cell: 28, gap: 2, cols: 52,
    padX: 54, gridOffsetX: 54, padTop: 56, padBottom: 46,
    titleJa: '常用漢字一覧表',
    subtitle: '',
    groups: [],
    marginTicks: [],
    groupHeaders: [],
    scaleBands: [],
  };

  const tileByChar = new Map();
  let visibleTiles = [];
  let allRenderTiles = [];
  let orderedChars = [];

  // Clean, Explicit Single-Lens State (ZERO hidden cobwebs!)
  let hoverChar = null;
  let selectedChar = null;
  let relationLens = 'none'; // 'none' | 'words' | 'sound' | 'radical' | 'parts'
  let paper = PAPER_STOCKS[0];
  let colorBy = 'mono';
  let sheetMode = 'wall'; // 'wall' | 'grouped' | 'scale'
  let dataRef = null;

  // Computed explicit relation map for selectedChar: Map<char, { kind, label, sub, color }>
  let relationFocusChar = null;
  let relationFocusLens = 'none';
  let relationMap = new Map();

  // Live search preview highlight (lights up matching kanji on the wall AS YOU TYPE or hover search results!)
  let searchPreviewSet = null;   // Set<char> | null
  let searchPreviewFocus = null; // primary highlighted char (pulsing beacon!)
  let beaconChar = null;
  let beaconUntil = 0;

  // Kyoto Museum Wall Speed-Hunt hooks (runs live directly on the 2,136-kanji broadsheet!)
  let huntHandler = null;
  let huntRadarChar = null;
  let huntRadarOffset = { dx: 0, dy: 0 };

  function vividColor(kind) {
    if (kind === 'word') return paper.dark ? '#ffd15c' : '#a85a00';
    if (kind === 'sound') return paper.dark ? '#ff7a68' : '#c6281c';
    if (kind === 'radical') return paper.dark ? '#7ab8ff' : '#1850a0';
    return paper.dark ? '#54ebef' : '#0b787e';
  }

  let morphStart = 0;
  let morphDur = 520;
  let morphing = false;
  let rafId = 0;
  let dirty = true;
  let minimapDirty = true;

  const sheetCache = document.createElement('canvas');
  let sheetCacheScale = 0;
  let sheetCacheValid = false;

  const ptrs = new Map();
  let drag = null;
  let pinchDist = 0;
  let miniDragging = false;

  function invalidateCache() {
    sheetCacheValid = false;
    minimapDirty = true;
  }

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
      minimapCanvas.width = Math.round(156 * dpr);
      minimapCanvas.height = Math.round(96 * dpr);
    }
    minimapDirty = true;
    scheduleDraw();
  }

  function screenToWorld(sx, sy) {
    return { x: (sx - vw * 0.5) / cam.zoom + cam.x, y: (sy - vh * 0.5) / cam.zoom + cam.y };
  }

  // Compute ONLY the explicitly chosen relationship — 100% honest, labeled, zero noise!
  function recomputeRelations() {
    const focus = selectedChar;
    if (focus === relationFocusChar && relationLens === relationFocusLens) return;
    relationFocusChar = focus;
    relationFocusLens = relationLens;
    relationMap.clear();
    if (!focus || !dataRef || relationLens === 'none') return;

    const it = dataRef.byChar.get(focus);
    if (!it) return;

    if (relationLens === 'words') {
      const partners = dataRef.getCompoundPartners?.(focus) || [];
      for (const p of partners) {
        if (p.char === focus) continue;
        relationMap.set(p.char, {
          kind: 'word',
          label: p.word,
          reading: p.reading || '',
          sub: p.meaning || '',
          color: vividColor('word'),
        });
      }
    } else if (relationLens === 'sound') {
      const coreKey = it.phoneticCore || (dataRef.phoneticSeriesMap.has(it.char) ? it.char : null);
      if (coreKey) {
        const series = dataRef.phoneticSeriesMap.get(coreKey);
        if (series) {
          const stemSet = new Set(series.stems || []);
          const toStem = (h) => {
            const mp = { が:'か',ぎ:'き',ぐ:'く',げ:'け',ご:'こ',ざ:'さ',じ:'し',ず:'す',ぜ:'せ',ぞ:'そ',だ:'た',ぢ:'ち',づ:'つ',で:'て',ど:'と',ば:'は',び:'ひ',ぶ:'ふ',べ:'へ',ぼ:'ほ',ぱ:'は',ぴ:'ひ',ぷ:'ふ',ぺ:'へ',ぽ:'ほ' };
            let r = ''; for (const ch of String(h || '')) r += mp[ch] || ch; return r;
          };
          for (const m of series.members) {
            if (m.char === focus) continue;
            const sharedOn = m.on.find((o) => stemSet.has(toStem(o))) || m.on[0] || m.reading || series.sound;
            relationMap.set(m.char, {
              kind: 'sound',
              label: sharedOn,
              reading: m.char,
              sub: m.meaning || '',
              color: vividColor('sound'),
            });
          }
        }
      }
    } else if (relationLens === 'radical') {
      if (it.radNum > 0) {
        for (const t of visibleTiles) {
          if (t.char !== focus && t.item.radNum === it.radNum && !t.dim) {
            relationMap.set(t.char, {
              kind: 'radical',
              label: '',
              reading: t.item.reading || '',
              sub: t.item.meaning || '',
              color: vividColor('radical'),
            });
          }
        }
      }
    } else if (relationLens === 'parts') {
      // 1) Constituent parts INSIDE this kanji
      for (const p of it.parts) {
        if (p !== focus && dataRef.byChar.has(p)) {
          const pIt = dataRef.byChar.get(p);
          relationMap.set(p, { kind: 'part-in', label: `part of ${focus}`, reading: pIt?.reading || '', sub: pIt?.meaning || '', color: vividColor('radical') });
        }
      }
      // 2) Kanji visually CONTAINING this kanji as a building block
      for (const hostIt of (it.usedAsPartIn || [])) {
        if (hostIt.char !== focus && !relationMap.has(hostIt.char)) {
          relationMap.set(hostIt.char, { kind: 'part-out', label: `uses ${focus}`, reading: hostIt.reading || '', sub: hostIt.meaning || '', color: vividColor('part') });
        }
      }
    }
  }

  // Compute exact broadsheet layout for Wall / Grouped / Ordered Scale (ZERO Unicode scramble!)
  function setLayout({ data, groups, matchSet, colorMode, mode, paperStock, titleJa, subtitle, animate = true, autoFit = false }) {
    dataRef = data;
    colorBy = colorMode;
    sheetMode = mode;
    if (paperStock) paper = paperStock;
    sheet.titleJa = titleJa || '常用漢字一覧表';
    sheet.subtitle = subtitle || '';

    const nonEmptyGroups = groups.filter((g) => g.items.length > 0);
    const totalItems = nonEmptyGroups.reduce((acc, g) => acc + g.items.length, 0);
    const isWall = mode === 'wall';
    const isScale = mode === 'scale';
    const isPortrait = vw < 680;

    const cell = totalItems > 3000 ? 22 : 28;
    const gap = totalItems > 3000 ? 1.5 : 2;
    const step = cell + gap;

    const availW = Math.max(320, vw - (isPortrait ? 20 : 64));
    const availH = Math.max(320, vh - (isPortrait ? 30 : 54));

    let cols;
    if (isPortrait) {
      cols = totalItems <= 16 ? Math.max(4, Math.min(8, totalItems)) : totalItems <= 120 ? 10 : totalItems > 3000 ? 22 : 14;
    } else if (totalItems <= 16) {
      cols = Math.max(4, Math.min(10, totalItems));
    } else if (totalItems <= 90) {
      cols = Math.min(16, Math.max(10, Math.ceil(Math.sqrt(totalItems * 1.45))));
    } else if (totalItems <= 260) {
      cols = Math.min(24, Math.max(14, Math.ceil(Math.sqrt(totalItems * 1.55))));
    } else if (totalItems <= 600) {
      cols = Math.min(34, Math.max(20, Math.ceil(Math.sqrt(totalItems * 1.6))));
    } else if (totalItems > 3000) {
      const targetAspect = clamp(availW / availH, 1.38, 1.88);
      cols = clamp(Math.round(Math.sqrt(totalItems * targetAspect)), 76, 98);
    } else {
      const targetAspect = clamp(availW / availH, 1.28, 1.88);
      cols = clamp(Math.round(Math.sqrt(totalItems * targetAspect)), 36, 62);
    }

    const padX = isPortrait ? 26 : (totalItems > 400 ? 58 : 48);
    const padTop = 56;
    const padBottom = 46;

    sheet.cell = cell;
    sheet.gap = gap;
    sheet.cols = cols;
    sheet.padX = padX;
    sheet.padTop = padTop;
    sheet.padBottom = padBottom;
    sheet.groups = [];
    sheet.marginTicks = [];
    sheet.groupHeaders = [];
    sheet.scaleBands = [];

    const now = performance.now();
    const nextVisible = [];
    const nextCharSet = new Set();
    const nextOrdered = [];
    const isDark = Boolean(paper.dark);

    let sheetW = 0;
    let cursorY = padTop;

    if (isScale) {
      // === ORDERED PROPORTIONAL STRATA (Self-explaining! Respects active Order! Zero random Unicode confetti!) ===
      // Every group keeps its exact logical position; tile size scales smoothly with learner priority:
      // Elementary G1-G2 (monumental 2.05x) -> G3-G6 (1.48x) -> Secondary Joyo (1.08x) -> Pre-1/1 (0.78x)
      const baseUnit = totalItems > 3000 ? 18 : totalItems > 800 ? 22 : 28;
      const innerW = isPortrait ? 330 : (totalItems > 3000 ? 1920 : totalItems > 600 ? 1560 : Math.max(520, Math.min(1300, Math.ceil(Math.sqrt(totalItems * 2.1)) * 34)));
      sheetW = innerW + padX * 2;
      sheet.gridOffsetX = padX;

      const showBandHeaders = nonEmptyGroups.length >= 2 && nonEmptyGroups.length <= 16;
      let cy = padTop + 34; // Leaves crisp room for the on-paper Scale Priority Legend!
      let lastTickY = -999;

      for (const g of nonEmptyGroups) {
        if (showBandHeaders) {
          sheet.scaleBands.push({ y: cy, title: g.title, shortMark: g.shortMark, count: g.items.length, filterSpec: g.filterSpec });
          cy += 26;
        } else if (g.shortMark && cy - lastTickY >= 18 && nonEmptyGroups.length > 1) {
          sheet.marginTicks.push({ label: g.shortMark, y: cy + baseUnit * 0.65, filterSpec: g.filterSpec });
          lastTickY = cy;
        }
        let cx = 0;
        let rowH = 0;
        const gItems = g.items;
        for (let i = 0; i < gItems.length; i++) {
          const it = gItems[i];
          const mult = it.kr >= 1 && it.kr <= 2 ? 2.05
            : it.kr >= 3 && it.kr <= 6 ? 1.48
            : it.isJoyo ? 1.08
            : 0.78;
          const sz = Math.round(baseUnit * mult);
          const box = sz + 2;
          if (cx + box > innerW && cx > 0) {
            cx = 0;
            cy += rowH + 2;
            rowH = 0;
          }
          assignTile(it, padX + cx + sz * 0.5, cy + sz * 0.5, sz, nextVisible.length, totalItems);
          cx += box;
          if (sz > rowH) rowH = sz;
        }
        cy += rowH + (showBandHeaders ? 14 : 6);
      }
      cursorY = cy + padBottom - 4;
    } else {
      const rawGridW = cols * step - gap;
      const minPlateW = isPortrait ? 340 : (totalItems <= 60 ? 540 : 420);
      sheetW = Math.max(minPlateW, rawGridW + padX * 2);
      const gridOffsetX = Math.max(padX, Math.round((sheetW - rawGridW) * 0.5));
      sheet.gridOffsetX = gridOffsetX;

      const avgGroupSize = nonEmptyGroups.length ? totalItems / nonEmptyGroups.length : totalItems;
      const useMultiColCatalog = !isWall && !isPortrait && nonEmptyGroups.length >= 12 && avgGroupSize <= 48;

      if (isWall) {
        let idx = 0;
        let lastTickY = -999;
        for (const g of nonEmptyGroups) {
          const startRow = Math.floor(idx / cols);
          const tickY = cursorY + startRow * step + cell * 0.5;
          if (g.shortMark && tickY - lastTickY >= 15 && nonEmptyGroups.length > 1) {
            sheet.marginTicks.push({ label: g.shortMark, y: tickY, filterSpec: g.filterSpec });
            lastTickY = tickY;
          }
          for (const it of g.items) {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            assignTile(it, gridOffsetX + col * step + cell * 0.5, cursorY + row * step + cell * 0.5, cell, idx, totalItems);
            idx++;
          }
        }
        const rows = Math.max(1, Math.ceil(totalItems / cols));
        cursorY += rows * step - gap + padBottom;
      } else if (useMultiColCatalog) {
        const catCols = totalItems > 3000 ? 4 : 3;
        const colGap = 28;
        const innerW = sheetW - padX * 2;
        const colW = Math.floor((innerW - colGap * (catCols - 1)) / catCols);
        const cellsPerCol = Math.max(6, Math.floor((colW + gap) / step));
        const colY = new Array(catCols).fill(padTop);

        for (const g of nonEmptyGroups) {
          let bestC = 0;
          for (let c = 1; c < catCols; c++) if (colY[c] < colY[bestC]) bestC = c;
          const gx = padX + bestC * (colW + colGap);
          const gy = colY[bestC];
          const headH = 24;
          const knownCount = g.items.filter((x) => x.srsTier !== 'unseen' && x.srsTier !== 'frontier').length;
          const gMeta = {
            id: g.id, title: g.title, shortMark: g.shortMark, sub: g.sub,
            y: gy, headH, count: g.items.length, knownCount, filterSpec: g.filterSpec,
            headRect: { x: gx, y: gy, w: colW, h: headH }, compact: true,
          };
          sheet.groups.push(gMeta);
          sheet.groupHeaders.push(gMeta);

          const bodyY = gy + headH + 7;
          for (let i = 0; i < g.items.length; i++) {
            const it = g.items[i];
            const c = i % cellsPerCol;
            const r = Math.floor(i / cellsPerCol);
            assignTile(it, gx + c * step + cell * 0.5, bodyY + r * step + cell * 0.5, cell, nextVisible.length, totalItems);
          }
          const rows = Math.max(1, Math.ceil(g.items.length / cellsPerCol));
          colY[bestC] = bodyY + rows * step - gap + 20;
        }
        cursorY = Math.max(...colY) + padBottom - 10;
      } else {
        for (const g of nonEmptyGroups) {
          const headH = 26;
          const knownCount = g.items.filter((x) => x.srsTier !== 'unseen' && x.srsTier !== 'frontier').length;
          const headRect = { x: gridOffsetX, y: cursorY, w: rawGridW, h: headH };
          const gMeta = {
            id: g.id, title: g.title, shortMark: g.shortMark, sub: g.sub,
            y: cursorY, headH, count: g.items.length, knownCount, filterSpec: g.filterSpec,
            headRect, compact: false,
          };
          sheet.groups.push(gMeta);
          sheet.groupHeaders.push(gMeta);
          cursorY += headH + 8;

          for (let i = 0; i < g.items.length; i++) {
            const it = g.items[i];
            const col = i % cols;
            const row = Math.floor(i / cols);
            assignTile(it, gridOffsetX + col * step + cell * 0.5, cursorY + row * step + cell * 0.5, cell, nextVisible.length, totalItems);
          }
          const rows = Math.max(1, Math.ceil(g.items.length / cols));
          cursorY += rows * step - gap + 22;
        }
        cursorY += padBottom - 10;
      }
    }

    function assignTile(it, tx, ty, tSize, orderIdx, total) {
      const dim = Boolean(matchSet && !matchSet.has(it.char));
      const color = data.colorFor(it, colorBy, isDark);
      const isKnown = it.srsTier !== 'unseen' && it.srsTier !== 'frontier';
      const srsDot = isKnown ? it.srsTierMeta[isDark ? 'darkColor' : 'color'] : null;
      const unseenSrs = colorBy === 'srs' && it.srsTier === 'unseen';
      const isFrontierSrs = colorBy === 'srs' && it.srsTier === 'frontier';
      let t = tileByChar.get(it.char);
      if (!t) {
        t = {
          char: it.char, item: it,
          sx: tx, sy: ty, x: tx, y: ty, tx, ty,
          sSize: tSize, size: tSize, tSize,
          sa: 0, a: animate ? 0 : 1, ta: 1,
          delay: 0,
          color, srsDot, dim, unseenSrs, isFrontierSrs,
        };
        tileByChar.set(it.char, t);
      } else {
        t.item = it;
        t.sx = t.x; t.sy = t.y; t.sa = t.a;
        t.sSize = t.size || tSize;
        t.tx = tx; t.ty = ty; t.tSize = tSize; t.ta = 1;
        t.color = color; t.srsDot = srsDot; t.dim = dim; t.unseenSrs = unseenSrs; t.isFrontierSrs = isFrontierSrs;
      }
      t.delay = animate ? (orderIdx / Math.max(1, total)) * (total > 3000 ? 55 : 85) : 0;
      if (!animate) { t.x = tx; t.y = ty; t.size = tSize; t.a = 1; }
      nextVisible.push(t);
      nextCharSet.add(it.char);
      nextOrdered.push(it.char);
    }

    const exiting = [];
    for (const t of visibleTiles) {
      if (!nextCharSet.has(t.char)) {
        t.sx = t.x; t.sy = t.y; t.sa = t.a; t.sSize = t.size;
        t.ta = 0; t.delay = 0;
        if (animate && totalItems <= 2800 && t.a > 0.04) exiting.push(t);
        else t.a = 0;
      }
    }

    sheet.w = sheetW;
    sheet.h = Math.max(220, cursorY);
    sheet.x = 0;
    sheet.y = 0;

    visibleTiles = nextVisible;
    allRenderTiles = animate && exiting.length ? [...exiting, ...nextVisible] : nextVisible;
    orderedChars = nextOrdered;

    if (animate) {
      morphStart = now;
      morphDur = totalItems > 3000 ? 380 : 520;
      morphing = true;
    } else {
      morphing = false;
    }

    relationFocusChar = null;
    recomputeRelations();
    invalidateCache();

    if (autoFit) fitToScreen(animate);
    scheduleDraw();
  }

  function fitToScreen(smooth = true) {
    const isPortrait = vw < 680;
    const padW = isPortrait ? 14 : 64;
    const padH = isPortrait ? 68 : 88;
    const scaleX = (vw - padW) / Math.max(200, sheet.w);
    const scaleY = (vh - padH) / Math.max(180, sheet.h);
    let targetZoom = Math.min(scaleX, scaleY);
    if ((sheetMode === 'grouped' || isPortrait) && sheet.h > sheet.w * 1.35) {
      targetZoom = clamp(scaleX * 0.97, isPortrait ? 0.55 : 0.65, 1.55);
      cam.tx = sheet.w * 0.5;
      cam.ty = Math.min(sheet.h * 0.5, (vh * 0.5) / targetZoom - 12);
    } else {
      targetZoom = clamp(targetZoom, 0.36, 2.15);
      cam.tx = sheet.w * 0.5;
      cam.ty = sheet.h * 0.5 + (isPortrait ? 0 : 10 / targetZoom);
    }
    cam.tZoom = targetZoom;
    cam.minZoom = Math.min(0.32, targetZoom * 0.72);
    if (!smooth) { cam.x = cam.tx; cam.y = cam.ty; cam.zoom = cam.tZoom; }
    scheduleDraw();
  }

  function zoomBy(factor, pivotSx = vw * 0.5, pivotSy = vh * 0.5, immediate = false) {
    const before = screenToWorld(pivotSx, pivotSy);
    const nextZ = clamp((immediate ? cam.zoom : cam.tZoom) * factor, cam.minZoom, cam.maxZoom);
    const afterX = before.x - (pivotSx - vw * 0.5) / nextZ;
    const afterY = before.y - (pivotSy - vh * 0.5) / nextZ;
    cam.tZoom = nextZ;
    cam.tx = clamp(afterX, -140, sheet.w + 140);
    cam.ty = clamp(afterY, -140, sheet.h + 140);
    if (immediate) { cam.zoom = cam.tZoom; cam.x = cam.tx; cam.y = cam.ty; }
    scheduleDraw();
  }

  function zoomToKanji(ch, targetZoom = 2.8) {
    const t = tileByChar.get(ch);
    if (!t) return;
    const normZ = targetZoom * (28 / Math.max(11, t.tSize || 28));
    cam.tZoom = clamp(Math.max(cam.tZoom, normZ), cam.minZoom, cam.maxZoom);
    cam.tx = t.tx;
    cam.ty = t.ty;
    scheduleDraw();
  }

  // Smoothly frame a set of kanji (e.g. selectedChar + all its Sound/Word connections) so NONE are off-screen!
  function frameChars(chars, smooth = true) {
    const tiles = [];
    for (const ch of (chars || [])) {
      const t = tileByChar.get(ch);
      if (t && t.ta > 0.2) tiles.push(t);
    }
    if (!tiles.length) return;
    if (tiles.length === 1) { zoomToKanji(tiles[0].char, 2.8); return; }

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const t of tiles) {
      const half = (t.tSize || sheet.cell) * 0.5;
      if (t.tx - half < minX) minX = t.tx - half;
      if (t.tx + half > maxX) maxX = t.tx + half;
      if (t.ty - half < minY) minY = t.ty - half;
      if (t.ty + half > maxY) maxY = t.ty + half;
    }
    // Generous room for vivid callout pills around the edges
    const padX = Math.max(96, (maxX - minX) * 0.14);
    const padY = Math.max(82, (maxY - minY) * 0.18);
    const boxW = Math.max(180, (maxX - minX) + padX * 2);
    const boxH = Math.max(150, (maxY - minY) + padY * 2);

    const availW = Math.max(240, vw - 48);
    const availH = Math.max(200, vh - 94); // clear bottom connection bar
    const z = clamp(Math.min(availW / boxW, availH / boxH), cam.minZoom, 3.0);

    cam.tZoom = z;
    cam.tx = clamp((minX + maxX) * 0.5, 0, sheet.w);
    cam.ty = clamp((minY + maxY) * 0.5 + 14 / z, 0, sheet.h);
    if (!smooth) { cam.x = cam.tx; cam.y = cam.ty; cam.zoom = cam.tZoom; }
    scheduleDraw();
  }

  // Click any optical zoom altitude (0=Wall, 1=Meanings, 2=Cards, 3=Microscope) to glide straight there!
  function zoomToStage(stageIdx) {
    if (stageIdx <= 0) { fitToScreen(true); return; }
    const targetZ = stageIdx === 1 ? 2.1 : stageIdx === 2 ? 3.45 : 5.2;
    const anchor = selectedChar ? tileByChar.get(selectedChar) : null;
    cam.tZoom = clamp(targetZ, cam.minZoom, cam.maxZoom);
    if (anchor) {
      cam.tx = anchor.tx;
      cam.ty = anchor.ty;
    } else {
      cam.tx = clamp(cam.x, 80, Math.max(80, sheet.w - 80));
      cam.ty = clamp(cam.y, 80, Math.max(80, sheet.h - 80));
    }
    scheduleDraw();
  }

  function hitTest(sx, sy) {
    const w = screenToWorld(sx, sy);
    if (sheetMode === 'grouped') {
      for (const gh of sheet.groupHeaders) {
        const r = gh.headRect;
        if (gh.filterSpec && w.x >= r.x && w.x <= r.x + r.w && w.y >= r.y && w.y <= r.y + r.h) {
          return { kind: 'group', group: gh };
        }
      }
    }
    const tickAnchorX = sheet.gridOffsetX || sheet.padX;
    if ((sheetMode === 'wall' || sheetMode === 'scale') && w.x >= tickAnchorX - 42 && w.x <= tickAnchorX - 4) {
      for (const tk of sheet.marginTicks) {
        if (tk.filterSpec && Math.abs(w.y - tk.y) <= 12) return { kind: 'tick', tick: tk };
      }
    }
    for (let i = visibleTiles.length - 1; i >= 0; i--) {
      const t = visibleTiles[i];
      const half = (t.size || sheet.cell) * 0.52;
      if (Math.abs(w.x - t.x) <= half && Math.abs(w.y - t.y) <= half) {
        return { kind: 'tile', tile: t };
      }
    }
    return null;
  }

  // === DIRECT CRISP HAND ===
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const u = e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? vh : 1;
    const dx = e.deltaX * u;
    const dy = e.deltaY * u;

    if (e.ctrlKey || e.metaKey) {
      zoomBy(Math.exp(-dy / 100), sx, sy, true);
    } else if (!dx && isNotchedWheel(dy)) {
      zoomBy(Math.exp(-Math.sign(dy) * 0.22), sx, sy, false);
    } else {
      const invZ = 1 / cam.zoom;
      cam.x = cam.tx = clamp(cam.x + dx * invZ, -120, sheet.w + 120);
      cam.y = cam.ty = clamp(cam.y + dy * invZ, -120, sheet.h + 120);
      scheduleDraw();
    }
  }, { passive: false });

  let gestureScale = 1;
  const onGesture = (e) => {
    e.preventDefault();
    if (e.type === 'gesturestart') { gestureScale = 1; return; }
    const sc = e.scale > 0 ? e.scale : 1;
    const rect = canvas.getBoundingClientRect();
    const sx = Number.isFinite(e.clientX) ? e.clientX - rect.left : vw * 0.5;
    const sy = Number.isFinite(e.clientY) ? e.clientY - rect.top : vh * 0.5;
    zoomBy(sc / gestureScale, sx, sy, true);
    gestureScale = sc;
  };
  canvas.addEventListener('gesturestart', onGesture, { passive: false });
  canvas.addEventListener('gesturechange', onGesture, { passive: false });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    ptrs.set(e.pointerId, [sx, sy]);
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    if (ptrs.size === 1) drag = { x: sx, y: sy, x0: sx, y0: sy, moved: 0 };
    else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      pinchDist = Math.hypot(a[0] - b[0], a[1] - b[1]);
      drag = null;
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (ptrs.has(e.pointerId)) {
      const prev = ptrs.get(e.pointerId);
      ptrs.set(e.pointerId, [sx, sy]);
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        const mx = (a[0] + b[0]) * 0.5;
        const my = (a[1] + b[1]) * 0.5;
        const invZ = 1 / cam.zoom;
        cam.x = cam.tx = clamp(cam.x - (sx - prev[0]) * 0.5 * invZ, -120, sheet.w + 120);
        cam.y = cam.ty = clamp(cam.y - (sy - prev[1]) * 0.5 * invZ, -120, sheet.h + 120);
        if (pinchDist > 0 && d > 0) zoomBy(d / pinchDist, mx, my, true);
        pinchDist = d;
        return;
      }
      if (drag) {
        drag.moved = Math.max(drag.moved, Math.hypot(sx - drag.x0, sy - drag.y0));
        if (drag.moved > 4) {
          canvas.classList.add('is-grabbing');
          const invZ = 1 / cam.zoom;
          cam.x = cam.tx = clamp(cam.x - (sx - drag.x) * invZ, -120, sheet.w + 120);
          cam.y = cam.ty = clamp(cam.y - (sy - drag.y) * invZ, -120, sheet.h + 120);
          scheduleDraw();
        }
        drag.x = sx; drag.y = sy;
        return;
      }
    }

    const hit = hitTest(sx, sy);
    const nextHover = hit?.kind === 'tile' ? hit.tile.char : null;
    canvas.style.cursor = hit ? 'pointer' : 'grab';
    if (nextHover !== hoverChar) {
      hoverChar = nextHover;
      const rel = hoverChar && relationMap.has(hoverChar) ? relationMap.get(hoverChar) : null;
      callbacks.onHover?.(hoverChar ? dataRef?.byChar.get(hoverChar) : null, rel);
      scheduleDraw();
    }
  });

  const endPointer = (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    canvas.classList.remove('is-grabbing');
    try { canvas.releasePointerCapture(e.pointerId); } catch {}
    const d = drag;
    drag = null;
    pinchDist = 0;
    if (!d || d.moved > (e.pointerType === 'touch' ? 10 : 4) || e.type === 'pointercancel') return;
    const hit = hitTest(d.x0, d.y0);
    if (hit?.kind === 'tile') {
      if (huntHandler) {
        huntHandler(hit.tile.char);
        scheduleDraw();
        return;
      }
      selectedChar = hit.tile.char;
      relationFocusChar = null;
      recomputeRelations();
      callbacks.onSelect?.(hit.tile.char);
      scheduleDraw();
    } else if (hit?.kind === 'group' && hit.group.filterSpec) {
      callbacks.onGroupClick?.(hit.group.filterSpec);
    } else if (hit?.kind === 'tick' && hit.tick.filterSpec) {
      callbacks.onGroupClick?.(hit.tick.filterSpec);
    }
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener('dblclick', (e) => {
    const rect = canvas.getBoundingClientRect();
    const hit = hitTest(e.clientX - rect.left, e.clientY - rect.top);
    if (hit?.kind === 'tile') {
      const tilePx = (hit.tile.size || sheet.cell) * cam.zoom;
      if (tilePx > 72) fitToScreen(true);
      else zoomToKanji(hit.tile.char, 3.6);
    } else {
      fitToScreen(true);
    }
  });

  canvas.addEventListener('pointerleave', () => {
    if (hoverChar) {
      hoverChar = null;
      callbacks.onHover?.(null);
      scheduleDraw();
    }
  });

  if (minimapCanvas) {
    const panFromMinimap = (e) => {
      const rect = minimapCanvas.getBoundingClientRect();
      cam.tx = clamp((e.clientX - rect.left) / rect.width, 0, 1) * sheet.w;
      cam.ty = clamp((e.clientY - rect.top) / rect.height, 0, 1) * sheet.h;
      scheduleDraw();
    };
    minimapCanvas.addEventListener('pointerdown', (e) => { miniDragging = true; minimapCanvas.setPointerCapture(e.pointerId); panFromMinimap(e); });
    minimapCanvas.addEventListener('pointermove', (e) => { if (miniDragging) panFromMinimap(e); });
    minimapCanvas.addEventListener('pointerup', (e) => { miniDragging = false; try { minimapCanvas.releasePointerCapture(e.pointerId); } catch {} });
  }

  function ensureSheetCache() {
    const maxDim = Math.max(sheet.w, sheet.h, 1);
    const scale = Math.min(dpr * 1.4, 3840 / maxDim);
    if (sheetCacheValid && Math.abs(scale - sheetCacheScale) < 0.05) return;

    sheetCacheScale = scale;
    sheetCache.width = Math.max(1, Math.ceil(sheet.w * scale));
    sheetCache.height = Math.max(1, Math.ceil(sheet.h * scale));
    const c = sheetCache.getContext('2d', { alpha: false });
    c.save();
    c.scale(scale, scale);
    drawSheetFrame(c, 1);
    drawStaticTiles(c, visibleTiles, 0, -99999, 99999, -99999, 99999, false, false);
    c.restore();
    sheetCacheValid = true;
  }

  function tick(now) {
    rafId = 0;
    let keepGoing = false;

    const dx = cam.tx - cam.x;
    const dy = cam.ty - cam.y;
    const dz = cam.tZoom - cam.zoom;
    if (Math.abs(dx) > 0.12 || Math.abs(dy) > 0.12 || Math.abs(dz) > 0.0012) {
      cam.x += dx * 0.34;
      cam.y += dy * 0.34;
      cam.zoom += dz * 0.34;
      keepGoing = true;
    } else {
      cam.x = cam.tx; cam.y = cam.ty; cam.zoom = cam.tZoom;
    }

    if (morphing) {
      const elapsed = now - morphStart;
      let stillMoving = false;
      for (const t of allRenderTiles) {
        const localT = clamp((elapsed - t.delay) / morphDur, 0, 1);
        if (localT < 1) stillMoving = true;
        const e = easeOutCubic(localT);
        const distX = t.tx - t.sx;
        const distY = t.ty - t.sy;
        const bow = Math.sin(localT * Math.PI) * Math.min(20, Math.hypot(distX, distY) * 0.05);
        t.x = lerp(t.sx, t.tx, e);
        t.y = lerp(t.sy, t.ty, e) - bow;
        t.size = lerp(t.sSize || sheet.cell, t.tSize || sheet.cell, e);
        t.a = lerp(t.sa, t.ta, e);
      }
      if (!stillMoving) {
        morphing = false;
        allRenderTiles = visibleTiles;
        invalidateCache();
      } else {
        keepGoing = true;
      }
    }

    draw();
    drawMinimap();
    const overflows = (sheet.w * cam.zoom > vw * 0.96) || (sheet.h * cam.zoom > vh * 0.96);
    const stageIdx = cam.zoom >= 4.35 ? 3 : cam.zoom >= 2.95 ? 2 : cam.zoom >= 1.75 ? 1 : 0;
    const stageLabel = ['Wall', 'Meanings', 'Cards', 'Microscope'][stageIdx];
    callbacks.onCamera?.(cam.zoom, overflows, stageIdx, stageLabel);

    dirty = false;
    if (keepGoing || dirty) rafId = requestAnimationFrame(tick);
  }

  function drawSheetFrame(c, zoomRef) {
    c.fillStyle = paper.sheet;
    c.fillRect(0, 0, sheet.w, sheet.h);

    c.strokeStyle = paper.sheetEdge;
    c.lineWidth = Math.max(0.6, 1 / zoomRef);
    c.strokeRect(0.5, 0.5, sheet.w - 1, sheet.h - 1);

    c.strokeStyle = paper.marginRule;
    c.beginPath();
    c.moveTo(12, 22); c.lineTo(12, 12); c.lineTo(22, 12);
    c.moveTo(sheet.w - 22, 12); c.lineTo(sheet.w - 12, 12); c.lineTo(sheet.w - 12, 22);
    c.moveTo(12, sheet.h - 22); c.lineTo(12, sheet.h - 12); c.lineTo(22, sheet.h - 12);
    c.moveTo(sheet.w - 22, sheet.h - 12); c.lineTo(sheet.w - 12, sheet.h - 12); c.lineTo(sheet.w - 12, sheet.h - 22);
    c.stroke();

    const innerW = Math.max(160, sheet.w - sheet.padX * 2);
    c.fillStyle = paper.inkMid;
    c.font = `600 12.5px ${MINCHO_STACK}`;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    let titleStr = sheet.titleJa;
    const maxTitleW = innerW * (sheet.subtitle && innerW >= 620 ? 0.56 : 0.96);
    while (titleStr.length > 6 && c.measureText(titleStr).width > maxTitleW) titleStr = `${titleStr.slice(0, -2)}…`;
    c.fillText(titleStr, sheet.padX, 25);

    if (sheet.subtitle) {
      c.fillStyle = paper.inkSoft;
      c.font = `500 9.5px ${SANS_STACK}`;
      const subW = c.measureText(sheet.subtitle).width;
      if (innerW >= 620 && c.measureText(titleStr).width + subW + 24 <= innerW) {
        c.textAlign = 'right';
        c.fillText(sheet.subtitle, sheet.w - sheet.padX, 25);
      } else {
        let subStr = sheet.subtitle;
        while (subStr.length > 10 && c.measureText(subStr).width > innerW) subStr = `${subStr.slice(0, -2)}…`;
        c.textAlign = 'left';
        c.fillText(subStr, sheet.padX, 38);
      }
    }

    c.strokeStyle = paper.gridLine;
    c.lineWidth = Math.max(0.5, 0.9 / zoomRef);
    c.beginPath();
    c.moveTo(sheet.padX, 45);
    c.lineTo(sheet.w - sheet.padX, 45);
    c.stroke();

    if (sheet.w >= 460 && sheet.h >= 240) {
      const hx = sheet.w - sheet.padX - 18;
      const hy = sheet.h - 24;
      c.save();
      c.strokeStyle = hexToRgba(paper.accentShu, 0.52);
      c.lineWidth = 1;
      c.strokeRect(hx, hy, 18, 13);
      c.fillStyle = hexToRgba(paper.accentShu, 0.68);
      c.font = `700 7.2px ${MINCHO_STACK}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('分岐', hx + 9, hy + 6.8);
      c.fillStyle = paper.inkSoft;
      c.font = `500 8.5px ${SANS_STACK}`;
      c.textAlign = 'right';
      c.fillText('BUNKI KANJI ARCHIVE', hx - 6, hy + 6.8);
      c.restore();
    }

    if (sheetMode === 'scale') {
      // Self-explaining On-Paper Scale Priority Legend right under the header rule (crisp even at 37% full-sheet fit!)
      c.save();
      c.textBaseline = 'middle';
      c.textAlign = 'left';
      c.font = `700 15px ${SANS_STACK}`;
      c.fillStyle = paper.accentShu;
      c.fillText('SIZE = LEARNER PRIORITY', sheet.padX, 64);
      const lblW = c.measureText('SIZE = LEARNER PRIORITY').width;
      c.font = `600 14.5px ${SANS_STACK}`;
      c.fillStyle = paper.inkMid;
      c.fillText('   大 Grade 1–2 (2×)   ·   中 Grade 3–6 (1.5×)   ·   小 Secondary Jōyō (1.1×)   ·   細 Pre-1 / 1級 (0.8×)', sheet.padX + lblW + 6, 64);

      // Crisp strata dividers & readable band headers for each ordered priority band!
      for (const b of sheet.scaleBands) {
        c.strokeStyle = paper.marginRule;
        c.lineWidth = Math.max(0.8, 1.1 / zoomRef);
        c.beginPath();
        c.moveTo(sheet.padX, b.y + 20);
        c.lineTo(sheet.w - sheet.padX, b.y + 20);
        c.stroke();

        c.fillStyle = paper.ink;
        c.font = `700 15.5px ${MINCHO_STACK}`;
        c.textAlign = 'left';
        c.fillText(b.title, sheet.padX, b.y + 10);

        c.fillStyle = paper.inkMid;
        c.font = `600 13.5px ${SANS_STACK}`;
        c.textAlign = 'right';
        c.fillText(`${b.count.toLocaleString()} kanji`, sheet.w - sheet.padX, b.y + 10);
      }
      c.restore();
    }

    if ((sheetMode === 'wall' || sheetMode === 'scale') && sheet.marginTicks.length) {
      const tickX = sheet.gridOffsetX || sheet.padX;
      c.font = `600 9.5px ${MINCHO_STACK}`;
      c.textAlign = 'right';
      c.textBaseline = 'middle';
      for (const tk of sheet.marginTicks) {
        c.fillStyle = paper.inkSoft;
        c.fillText(tk.label, tickX - 10, tk.y);
        c.strokeStyle = paper.marginRule;
        c.beginPath();
        c.moveTo(tickX - 6, tk.y);
        c.lineTo(tickX - 2, tk.y);
        c.stroke();
      }
    }

    if (sheetMode === 'grouped') {
      for (const g of sheet.groups) {
        const r = g.headRect;
        const lblRight = g.knownCount > 0 ? `${g.knownCount}/${g.count} SRS` : `${g.count}`;
        c.font = `500 10px ${SANS_STACK}`;
        const rightW = c.measureText(lblRight).width + 10;

        c.fillStyle = paper.ink;
        c.font = `700 ${g.compact ? 11.8 : 13}px ${MINCHO_STACK}`;
        c.textAlign = 'left';
        c.textBaseline = 'alphabetic';
        let gTitle = g.title;
        const maxTitle = Math.max(80, r.w - rightW);
        while (gTitle.length > 5 && c.measureText(gTitle).width > maxTitle) gTitle = `${gTitle.slice(0, -2)}…`;
        c.fillText(gTitle, r.x, r.y + 16);

        if (g.sub && !g.compact) {
          const tw = c.measureText(gTitle).width;
          if (tw + 70 < maxTitle) {
            c.fillStyle = paper.inkSoft;
            c.font = `400 10.5px ${SANS_STACK}`;
            c.fillText(`  ${g.sub}`, r.x + tw + 4, r.y + 16);
          }
        }

        c.textAlign = 'right';
        c.font = `500 10px ${SANS_STACK}`;
        c.fillStyle = paper.inkMid;
        c.fillText(lblRight, r.x + r.w, r.y + 16);

        c.strokeStyle = paper.marginRule;
        c.lineWidth = Math.max(0.6, 0.9 / zoomRef);
        c.beginPath();
        c.moveTo(r.x, r.y + 22);
        c.lineTo(r.x + r.w, r.y + 22);
        c.stroke();

        if (g.knownCount > 0) {
          c.strokeStyle = paper.accentGold;
          c.lineWidth = Math.max(1.2, 1.8 / zoomRef);
          c.beginPath();
          c.moveTo(r.x, r.y + 22);
          c.lineTo(r.x + r.w * (g.knownCount / Math.max(1, g.count)), r.y + 22);
          c.stroke();
        }
      }
    }
  }

  function drawStaticTiles(c, tileList, semanticStage, visL, visR, visT, visB, applyFocus, skipHover) {
    const colored = colorBy !== 'mono';
    const hasRel = applyFocus && relationLens !== 'none' && relationMap.size > 0;
    const hasSearchPrev = applyFocus && Boolean(searchPreviewSet && searchPreviewSet.size > 0);
    const z = cam.zoom;

    c.textAlign = 'center';
    c.textBaseline = 'middle';

    // Pass A: Tile Backgrounds & Crisp Frames
    for (const t of tileList) {
      if (t.a <= 0.02) continue;
      const sz = t.size || sheet.cell;
      const half = sz * 0.5;
      if (t.x + half < visL || t.x - half > visR || t.y + half < visT || t.y - half > visB) continue;

      const isSel = applyFocus && t.char === selectedChar;
      const isSearchHit = hasSearchPrev && searchPreviewSet.has(t.char);
      const isSearchTop = hasSearchPrev && t.char === searchPreviewFocus;
      const rel = hasRel ? relationMap.get(t.char) : null;
      const x0 = t.x - half;
      const y0 = t.y - half;

      if (isSearchTop) {
        c.fillStyle = paper.accentShu;
        c.fillRect(x0 + 0.3, y0 + 0.3, sz - 0.6, sz - 0.6);
      } else if (isSearchHit) {
        c.fillStyle = hexToRgba(paper.accentShu, paper.dark ? 0.30 : 0.20);
        c.fillRect(x0 + 0.5, y0 + 0.5, sz - 1, sz - 1);
      } else if (isSel && !colored) {
        c.fillStyle = paper.ink;
        c.fillRect(x0 + 0.5, y0 + 0.5, sz - 1, sz - 1);
      } else if (isSel && colored && t.color) {
        c.fillStyle = hexToRgba(t.color, paper.dark ? 0.30 : 0.22);
        c.fillRect(x0 + 0.5, y0 + 0.5, sz - 1, sz - 1);
      } else if (rel) {
        c.fillStyle = hexToRgba(rel.color, paper.dark ? 0.26 : 0.16);
        c.fillRect(x0 + 0.5, y0 + 0.5, sz - 1, sz - 1);
      } else if (t.isFrontierSrs && !t.dim) {
        c.fillStyle = hexToRgba(paper.accentTeal, paper.dark ? 0.20 : 0.13);
        c.fillRect(x0 + 0.5, y0 + 0.5, sz - 1, sz - 1);
      } else if (colored && t.color && !t.dim && !t.unseenSrs) {
        c.fillStyle = hexToRgba(t.color, paper.dark ? 0.16 : 0.11);
        c.fillRect(x0 + 0.5, y0 + 0.5, sz - 1, sz - 1);
      }

      if (isSearchTop || isSel) {
        c.strokeStyle = isSearchTop ? paper.accentShu : (colored && t.color ? t.color : paper.accentShu);
        c.lineWidth = Math.max(1.3, 2.2 / z);
        c.strokeRect(x0 + 0.8, y0 + 0.8, sz - 1.6, sz - 1.6);
      } else if (isSearchHit) {
        c.strokeStyle = hexToRgba(paper.accentShu, 0.85);
        c.lineWidth = Math.max(0.9, 1.4 / z);
        c.strokeRect(x0 + 0.6, y0 + 0.6, sz - 1.2, sz - 1.2);
      } else if (rel) {
        c.strokeStyle = hexToRgba(rel.color, 0.82);
        c.lineWidth = Math.max(0.9, 1.35 / z);
        c.strokeRect(x0 + 0.6, y0 + 0.6, sz - 1.2, sz - 1.2);
      } else if (t.isFrontierSrs && !t.dim) {
        c.strokeStyle = hexToRgba(paper.accentTeal, 0.55);
        c.lineWidth = Math.max(0.6, 0.85 / z);
        c.strokeRect(x0 + 0.5, y0 + 0.5, sz - 1, sz - 1);
      } else if (semanticStage >= 1 && !t.dim) {
        c.strokeStyle = paper.gridLine;
        c.lineWidth = Math.max(0.35, 0.6 / z);
        c.strokeRect(x0 + 0.4, y0 + 0.4, sz - 0.8, sz - 0.8);
      }
    }

    // Pass B: Crisp Vector Kanji Glyphs
    let lastFont = '';
    for (const t of tileList) {
      if (t.a <= 0.02) continue;
      if (skipHover && t.char === hoverChar) continue;
      const sz = t.size || sheet.cell;
      const half = sz * 0.5;
      if (t.x + half < visL || t.x - half > visR || t.y + half < visT || t.y - half > visB) continue;

      const isSel = applyFocus && t.char === selectedChar;
      const isSearchHit = hasSearchPrev && searchPreviewSet.has(t.char);
      const isSearchTop = hasSearchPrev && t.char === searchPreviewFocus;
      const rel = hasRel ? relationMap.get(t.char) : null;

      let alpha = t.a;
      if (t.dim) alpha *= 0.14;
      else if (hasSearchPrev && !isSearchHit && !isSearchTop) alpha *= 0.18;
      else if (hasRel && !isSel && !rel) alpha *= 0.22;
      else if (t.unseenSrs && !isSel && !rel && !isSearchHit) alpha *= 0.26;

      c.globalAlpha = alpha;

      if (isSearchTop) c.fillStyle = '#fbf7ee';
      else if (isSearchHit) c.fillStyle = paper.accentShu;
      else if (isSel && !colored) c.fillStyle = paper.sheet;
      else if (rel && !colored) c.fillStyle = rel.color;
      else if (colored && t.color) c.fillStyle = t.color;
      else c.fillStyle = paper.ink;

      const tileStage = sheetMode === 'scale'
        ? (sz * z >= 126 ? 3 : sz * z >= 82 ? 2 : sz * z >= 46 ? 1 : 0)
        : semanticStage;

      const fontRatio = tileStage === 3 ? 0.38 : tileStage === 2 ? 0.45 : tileStage === 1 ? 0.56 : (sheetMode === 'scale' ? 0.76 : 0.685);
      const weight = isSel || rel || (sheetMode === 'scale' && t.item.kr <= 6) ? 600 : 500;
      const fPx = Math.round(sz * fontRatio * 10) / 10;
      const fontSpec = `${weight} ${fPx}px ${MINCHO_STACK}`;
      if (fontSpec !== lastFont) { c.font = fontSpec; lastFont = fontSpec; }

      const glyphX = tileStage === 3 ? t.x - sz * 0.19 : t.x;
      const glyphY = tileStage === 3 ? t.y - sz * 0.08 : tileStage === 2 ? t.y - sz * 0.095 : tileStage === 1 ? t.y - sz * 0.085 : t.y + sz * 0.02;
      c.fillText(t.char, glyphX, glyphY);

      if (t.srsDot && !t.dim) {
        c.globalAlpha = Math.min(1, t.a * 0.92);
        c.fillStyle = t.srsDot;
        if (tileStage >= 2) {
          const bw = (sz - 6) * clamp((t.item.srsScore || 24) / 100, 0.14, 1);
          c.fillRect(t.x - half + 3, t.y + half - Math.max(1.8, sz * 0.05), bw, Math.max(1.1, sz * 0.04));
        } else {
          const r = Math.max(1.2, sz * 0.058);
          c.beginPath();
          c.arc(t.x + half - r * 1.9, t.y - half + r * 1.9, r, 0, Math.PI * 2);
          c.fill();
        }
      }
    }

    // Pass C: 4-Stage Semantic Zoom Micro-Typography (Stage 1 Meanings -> Stage 2 Cards -> Stage 3 Dictionary Microscope!)
    if ((semanticStage >= 1 || (sheetMode === 'scale' && z >= 1.4)) && !morphing) {
      for (const t of tileList) {
        if (t.a <= 0.2 || t.dim || (skipHover && t.char === hoverChar)) continue;
        const sz = t.size || sheet.cell;
        const half = sz * 0.5;
        if (t.x + half < visL || t.x - half > visR || t.y + half < visT || t.y - half > visB) continue;

        const tileStage = sheetMode === 'scale'
          ? (sz * z >= 126 ? 3 : sz * z >= 82 ? 2 : sz * z >= 46 ? 1 : 0)
          : semanticStage;
        if (tileStage < 1) continue;

        const isSel = applyFocus && t.char === selectedChar;
        const rel = hasRel ? relationMap.get(t.char) : null;
        c.globalAlpha = hasRel && !isSel && !rel ? 0.22 : (t.unseenSrs ? 0.28 : 0.92);

        if (tileStage === 1) {
          c.textAlign = 'center';
          c.font = `500 ${Math.round(sz * 0.15 * 10) / 10}px ${SANS_STACK}`;
          c.fillStyle = isSel && !colored ? paper.sheet : paper.inkMid;
          const shortGloss = t.item.meaning.length > 9 ? `${t.item.meaning.slice(0, 8)}…` : t.item.meaning;
          c.fillText(shortGloss, t.x, t.y + half - sz * 0.155);
        } else if (tileStage === 2) {
          const badgePx = Math.round(sz * 0.096 * 10) / 10;
          c.font = `600 ${badgePx}px ${SANS_STACK}`;
          c.textAlign = 'left';
          c.fillStyle = isSel && !colored ? paper.sheet : paper.inkSoft;
          c.fillText(t.item.kk || t.item.gradeMeta.ja, t.x - half + sz * 0.08, t.y - half + sz * 0.12);

          c.textAlign = 'right';
          c.fillText(`${t.item.strokes}画`, t.x + half - sz * 0.08, t.y - half + sz * 0.12);

          c.textAlign = 'center';
          c.font = `500 ${Math.round(sz * 0.122 * 10) / 10}px ${MINCHO_STACK}`;
          c.fillStyle = isSel && !colored ? paper.sheet : paper.accentShu;
          const rd = (t.item.reading || '').slice(0, 5);
          if (rd) c.fillText(rd, t.x, t.y + sz * 0.205);

          c.font = `500 ${Math.round(sz * 0.124 * 10) / 10}px ${SANS_STACK}`;
          c.fillStyle = isSel && !colored ? paper.sheet : paper.inkMid;
          const gloss = t.item.meaning.length > 10 ? `${t.item.meaning.slice(0, 9)}…` : t.item.meaning;
          c.fillText(gloss, t.x, t.y + sz * 0.35);
        } else {
          // STAGE 3: MICROSCOPE DICTIONARY SPECIMEN CARD DIRECTLY ON THE BROADSHEET!
          const it = t.item;
          const onInv = isSel && !colored;
          const pad = sz * 0.065;
          const topY = t.y - half + sz * 0.095;

          // Top dictionary meta row: Grade/Kanken | SKIP/KKLD | Strokes
          c.font = `700 ${Math.round(sz * 0.072 * 10) / 10}px ${SANS_STACK}`;
          c.textAlign = 'left';
          c.fillStyle = onInv ? paper.sheet : paper.inkSoft;
          c.fillText(it.kk || it.gradeMeta.ja, t.x - half + pad, topY);

          c.textAlign = 'center';
          const dictTag = it.kkld ? `K#${it.kkld}` : (it.skipCode || '');
          if (dictTag) c.fillText(dictTag, t.x + sz * 0.04, topY);

          c.textAlign = 'right';
          c.fillText(`${it.strokes}画`, t.x + half - pad, topY);

          // Right-side anatomy stack beside the glyph: Radical + Sound Core + Freq
          const rx = t.x + sz * 0.06;
          c.textAlign = 'left';
          c.font = `600 ${Math.round(sz * 0.078 * 10) / 10}px ${MINCHO_STACK}`;
          c.fillStyle = onInv ? paper.sheet : paper.accentAi;
          c.fillText(`部${it.radObj.displayChar}`, rx, t.y - sz * 0.19);

          if (it.phoneticCore) {
            c.fillStyle = onInv ? paper.sheet : paper.accentShu;
            c.fillText(`音${it.phoneticCore}`, rx, t.y - sz * 0.06);
          } else if (it.skipCode) {
            c.font = `500 ${Math.round(sz * 0.066 * 10) / 10}px ${SANS_STACK}`;
            c.fillStyle = onInv ? paper.sheet : paper.inkSoft;
            c.fillText(it.skipCode, rx, t.y - sz * 0.06);
          }

          if (it.freqRank <= 2500) {
            c.font = `500 ${Math.round(sz * 0.066 * 10) / 10}px ${SANS_STACK}`;
            c.fillStyle = onInv ? paper.sheet : paper.inkSoft;
            c.fillText(`#${it.freqRank}`, rx, t.y + sz * 0.06);
          }

          // Subtle divider above lower reading/word band
          c.strokeStyle = onInv ? 'rgba(255,255,255,0.2)' : paper.gridLine;
          c.lineWidth = Math.max(0.3, 0.5 / z);
          c.beginPath();
          c.moveTo(t.x - half + pad, t.y + sz * 0.13);
          c.lineTo(t.x + half - pad, t.y + sz * 0.13);
          c.stroke();

          // Reading + Meaning + Top Everyday Compound Word!
          c.textAlign = 'center';
          c.font = `600 ${Math.round(sz * 0.095 * 10) / 10}px ${MINCHO_STACK}`;
          c.fillStyle = onInv ? paper.sheet : paper.accentShu;
          const rds = [...new Set([it.on[0], it.kun[0]].filter(Boolean))].join('・').slice(0, 9);
          if (rds) c.fillText(rds, t.x, t.y + sz * 0.215);

          c.font = `600 ${Math.round(sz * 0.092 * 10) / 10}px ${SANS_STACK}`;
          c.fillStyle = onInv ? paper.sheet : paper.ink;
          const gloss = it.meaning.length > 13 ? `${it.meaning.slice(0, 12)}…` : it.meaning;
          c.fillText(gloss, t.x, t.y + sz * 0.325);

          const tw = dataRef?.getTopWord?.(it.char);
          if (tw) {
            c.font = `500 ${Math.round(sz * 0.076 * 10) / 10}px ${MINCHO_STACK}`;
            c.fillStyle = onInv ? paper.sheet : paper.accentGold;
            const wLabel = `${tw.word} ${tw.reading}`.slice(0, 11);
            c.fillText(wLabel, t.x, t.y + sz * 0.425);
          }
        }
      }
      c.textAlign = 'center';
    }
    c.globalAlpha = 1;
  }

  // Draw vivid, high-contrast, unclipped Word/Reading Callout Pills right beside highlighted tiles!
  function drawRelationCallouts(c, z) {
    if (relationLens === 'none' || !relationMap.size || morphing) return;
    if (relationLens === 'radical') return;
    if (relationLens === 'parts' && relationMap.size > 16) return;

    c.save();
    const fontPx = clamp(12.2 / z, 4.8, 15);
    const rdPx = clamp(10.5 / z, 4.2, 13);
    const subPx = clamp(10 / z, 4.0, 12.2);
    const padX = 6.5 / z;
    const padY = 3.2 / z;
    const pillH = fontPx + padY * 2;
    const r = 4.2 / z;

    const placed = [];
    const overlaps = (x, y, w, h) => placed.some((b) => !(x + w + 3 / z < b.x || x > b.x + b.w + 3 / z || y + h + 2 / z < b.y || y > b.y + b.h + 2 / z));

    for (const [ch, rel] of relationMap.entries()) {
      if (!rel.label) continue;
      const t = tileByChar.get(ch);
      if (!t || t.a < 0.5) continue;
      const sz = t.size || sheet.cell;

      // Full crisp unclipped Japanese word + full hiragana reading + clean gloss!
      const showReading = relationLens === 'words' && Boolean(rel.reading);
      const shortSub = rel.sub && rel.sub.length > 18 ? `${rel.sub.slice(0, 17)}…` : (rel.sub || '');

      c.font = `700 ${fontPx}px ${MINCHO_STACK}`;
      const lw = c.measureText(rel.label).width;
      let rw = 0;
      if (showReading) {
        c.font = `600 ${rdPx}px ${MINCHO_STACK}`;
        rw = c.measureText(` ${rel.reading}`).width;
      }
      let sw = 0;
      if (shortSub && (relationLens === 'words' || relationLens === 'sound')) {
        c.font = `500 ${subPx}px ${SANS_STACK}`;
        sw = c.measureText(` · ${shortSub}`).width;
      }
      const totalW = lw + rw + sw + padX * 2;
      let px = clamp(t.x - totalW * 0.5, 4, sheet.w - totalW - 4);
      let py = t.y + sz * 0.5 + 3 / z;
      if (overlaps(px, py, totalW, pillH)) {
        const aboveY = t.y - sz * 0.5 - pillH - 3 / z;
        if (aboveY > 46 && !overlaps(px, aboveY, totalW, pillH)) py = aboveY;
        else {
          const rightX = clamp(t.x + sz * 0.5 + 4 / z, 4, sheet.w - totalW - 4);
          const midY = t.y - pillH * 0.5;
          if (!overlaps(rightX, midY, totalW, pillH)) { px = rightX; py = midY; }
        }
      }
      placed.push({ x: px, y: py, w: totalW, h: pillH });

      c.save();
      c.shadowColor = paper.dark ? 'rgba(0, 0, 0, 0.55)' : 'rgba(18, 22, 34, 0.20)';
      c.shadowBlur = 10 / z;
      c.shadowOffsetY = 2.5 / z;
      c.fillStyle = paper.dark ? 'rgba(13, 22, 42, 0.97)' : 'rgba(255, 252, 246, 0.98)';
      roundRectPath(c, px, py, totalW, pillH, r);
      c.fill();
      c.restore();

      c.strokeStyle = rel.color;
      c.lineWidth = Math.max(0.95, 1.45 / z);
      roundRectPath(c, px, py, totalW, pillH, r);
      c.stroke();

      c.textAlign = 'left';
      c.textBaseline = 'middle';
      const midY = py + pillH * 0.52;
      c.font = `700 ${fontPx}px ${MINCHO_STACK}`;
      c.fillStyle = rel.color;
      c.fillText(rel.label, px + padX, midY);

      if (showReading) {
        c.font = `600 ${rdPx}px ${MINCHO_STACK}`;
        c.fillStyle = paper.dark ? '#f7f3e8' : '#18202c';
        c.fillText(` ${rel.reading}`, px + padX + lw, midY);
      }

      if (sw > 0) {
        c.font = `500 ${subPx}px ${SANS_STACK}`;
        c.fillStyle = paper.dark ? 'rgba(243, 237, 224, 0.84)' : 'rgba(23, 30, 41, 0.74)';
        c.fillText(` · ${shortSub}`, px + padX + lw + rw, midY);
      }
    }
    c.restore();
  }

  function roundRectPath(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function draw() {
    ctx.save();
    ctx.scale(dpr, dpr);

    ctx.fillStyle = paper.desk;
    ctx.fillRect(0, 0, vw, vh);

    ctx.translate(vw * 0.5, vh * 0.5);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    const z = cam.zoom;
    const visL = cam.x - (vw * 0.5) / z - 60;
    const visR = cam.x + (vw * 0.5) / z + 60;
    const visT = cam.y - (vh * 0.5) / z - 60;
    const visB = cam.y + (vh * 0.5) / z + 60;

    const semanticStage = sheetMode === 'scale' ? 0 : (z >= 4.35 ? 3 : z >= 2.95 ? 2 : z >= 1.75 ? 1 : 0);
    const hasRel = relationLens !== 'none' && relationMap.size > 0;
    const hasSearchPrev = Boolean(searchPreviewSet && searchPreviewSet.size > 0);
    const hasBeacon = Boolean(beaconChar && performance.now() < beaconUntil);
    const hasRadar = Boolean(huntRadarChar);
    const canUseCache = !morphing && semanticStage === 0 && z < 1.65 && !hasRel && !selectedChar && !hasSearchPrev && !hasBeacon && !hasRadar;

    ctx.save();
    ctx.shadowColor = paper.dark ? 'rgba(0,0,0,0.55)' : 'rgba(18,22,30,0.16)';
    ctx.shadowBlur = 34 / Math.sqrt(Math.max(0.4, z));
    ctx.shadowOffsetY = 10 / Math.sqrt(Math.max(0.4, z));
    ctx.fillStyle = paper.sheet;
    ctx.fillRect(0, 0, sheet.w, sheet.h);
    ctx.restore();

    if (canUseCache) {
      ensureSheetCache();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(sheetCache, 0, 0, sheet.w, sheet.h);
    } else {
      drawSheetFrame(ctx, z);

      // Whisper-thin arcs ONLY when user explicitly selects the small verified Sound Family lens (<= 14 true cousins)!
      const anchorTile = selectedChar ? tileByChar.get(selectedChar) : null;
      if (anchorTile && relationLens === 'sound' && relationMap.size > 0 && relationMap.size <= 14 && !morphing) {
        ctx.save();
        ctx.strokeStyle = hexToRgba(paper.accentShu, paper.dark ? 0.36 : 0.26);
        ctx.lineWidth = Math.max(0.7, 1.05 / z);
        for (const ch of relationMap.keys()) {
          const target = tileByChar.get(ch);
          if (!target || target.a < 0.5) continue;
          drawSilkArc(ctx, anchorTile.x, anchorTile.y, target.x, target.y, 0.12);
        }
        ctx.restore();
      }

      drawStaticTiles(ctx, allRenderTiles, semanticStage, visL, visR, visT, visB, true, true);
      drawRelationCallouts(ctx, z);

      // Warm compass quadrant radar ring for Wall Speed-Hunt Hint!
      if (hasRadar) {
        const rt = tileByChar.get(huntRadarChar);
        if (rt) {
          const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.005);
          const rx = rt.x + huntRadarOffset.dx;
          const ry = rt.y + huntRadarOffset.dy;
          const rad = 115 + pulse * 14;
          ctx.save();
          ctx.fillStyle = hexToRgba(paper.accentShu, 0.09 + pulse * 0.05);
          ctx.strokeStyle = hexToRgba(paper.accentShu, 0.72);
          ctx.lineWidth = Math.max(1.4, 2.2 / z);
          ctx.setLineDash([6 / z, 4 / z]);
          ctx.beginPath();
          ctx.arc(rx, ry, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          scheduleDraw();
        }
      }

      // Instant eye-catching beacon ring when locating a kanji from Search!
      if (hasBeacon) {
        const bt = tileByChar.get(beaconChar);
        if (bt) {
          const left = Math.max(0, (beaconUntil - performance.now()) / 1200);
          const prog = 1 - left;
          const sz = bt.size || sheet.cell;
          const ringR = sz * (0.65 + prog * 1.3);
          ctx.save();
          ctx.strokeStyle = hexToRgba(paper.accentShu, left * 0.85);
          ctx.lineWidth = Math.max(1.5, 2.8 / z);
          ctx.beginPath();
          ctx.arc(bt.x, bt.y, ringR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          scheduleDraw();
        }
      }
    }

    // Crisp Hover Watchmaker's Loupe
    const hoverTile = hoverChar ? tileByChar.get(hoverChar) : null;
    if (hoverTile && hoverTile.a > 0.2) {
      const t = hoverTile;
      const sz = t.size || sheet.cell;
      const colored = colorBy !== 'mono';
      const lift = clamp(1.42 / Math.pow(z, 0.22), 1.12, 1.65);
      const box = Math.max(sz * lift, 22 / z);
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

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = colored && t.color ? t.color : paper.ink;
      const showSub = semanticStage >= 1 || box * z >= 48;
      ctx.font = `600 ${Math.round(box * (showSub ? 0.54 : 0.68) * 10) / 10}px ${MINCHO_STACK}`;
      ctx.fillText(t.char, t.x, by + box * (showSub ? 0.42 : 0.52));

      if (showSub) {
        ctx.font = `500 ${Math.round(box * 0.145 * 10) / 10}px ${SANS_STACK}`;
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
    const offset = Math.min(80, dist * Math.abs(curveDir)) * Math.sign(curveDir);
    c.beginPath();
    c.moveTo(x1, y1);
    c.quadraticCurveTo(mx - (dy / dist) * offset, my + (dx / dist) * offset, x2, y2);
    c.stroke();
  }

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
    const colored = colorBy !== 'mono';

    for (const t of visibleTiles) {
      if (t.dim) continue;
      const sz = t.tSize || sheet.cell;
      const dotW = Math.max(1.0, sz * sx);
      const dotH = Math.max(1.0, sz * sy);
      if (t.unseenSrs) bctx.fillStyle = paper.gridLine;
      else if (colored && t.color) bctx.fillStyle = t.color;
      else if (t.srsDot) bctx.fillStyle = t.srsDot;
      else bctx.fillStyle = paper.inkSoft;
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

  function stepSelection(dir) {
    if (!orderedChars.length) return null;
    if (!selectedChar) selectedChar = orderedChars[0];
    else {
      const idx = orderedChars.indexOf(selectedChar);
      if (idx < 0) selectedChar = orderedChars[0];
      else {
        const delta = dir === 'left' ? -1 : dir === 'right' ? 1 : dir === 'up' ? -sheet.cols : sheet.cols;
        selectedChar = orderedChars[clamp(idx + delta, 0, orderedChars.length - 1)];
      }
    }
    relationFocusChar = null;
    recomputeRelations();
    const t = tileByChar.get(selectedChar);
    if (t && cam.zoom > 1.2) { cam.tx = lerp(cam.tx, t.tx, 0.5); cam.ty = lerp(cam.ty, t.ty, 0.5); }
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
    frameChars,
    zoomToStage,
    stepSelection,
    setHuntHandler(fn) { huntHandler = fn || null; },
    setHuntRadar(ch) {
      huntRadarChar = ch || null;
      huntRadarOffset = ch ? { dx: (Math.random() - 0.5) * 65, dy: (Math.random() - 0.5) * 65 } : { dx: 0, dy: 0 };
      scheduleDraw();
    },
    getRelationEntries() {
      const out = [];
      for (const [ch, rel] of relationMap.entries()) {
        const item = dataRef?.byChar.get(ch);
        if (item) out.push({ char: ch, item, ...rel });
      }
      return out;
    },
    setSelected(ch) {
      selectedChar = ch;
      relationFocusChar = null;
      recomputeRelations();
      scheduleDraw();
    },
    setPaper(paperStock) {
      paper = paperStock;
      relationFocusChar = null;
      recomputeRelations();
      invalidateCache();
      scheduleDraw();
    },
    setRelationLens(lens) {
      relationLens = lens || 'none';
      relationFocusChar = null;
      recomputeRelations();
      scheduleDraw();
    },
    setSearchPreview(chars, focusChar = null) {
      if (!chars || !chars.length) {
        searchPreviewSet = null;
        searchPreviewFocus = null;
      } else {
        searchPreviewSet = new Set(chars);
        searchPreviewFocus = focusChar || chars[0];
      }
      scheduleDraw();
    },
    highlightWordOnWall(word, meaning, chars, reading = '') {
      if (!chars || !chars.length) return;
      relationLens = 'words';
      relationFocusChar = chars[0];
      relationFocusLens = 'words';
      relationMap.clear();
      for (const ch of chars) {
        if (ch === chars[0]) continue;
        relationMap.set(ch, {
          kind: 'word',
          label: word,
          reading,
          sub: meaning || '',
          color: vividColor('word'),
        });
      }
      frameChars(chars, true);
      scheduleDraw();
    },
    pulseBeacon(ch) {
      beaconChar = ch;
      beaconUntil = performance.now() + 1200;
      scheduleDraw();
    },
    getRelationLens: () => relationLens,
    getRelationCount: () => relationMap.size,
    getZoom: () => cam.tZoom,
    getVisibleCount: () => visibleTiles.length,
    getVisibleChars: () => orderedChars,
    forceRedraw() { invalidateCache(); scheduleDraw(); },
  };
}
