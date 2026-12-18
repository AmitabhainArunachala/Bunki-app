// BUNKI Interactive Kanji Wall — High-DPI Spatial Broadsheet Engine
// • 3 Coherent, Order-Respecting Architectural Layouts:
//     1. Wall (Uniform museum broadsheet — calm, crisp monochrome default)
//     2. Grouped (Swiss exhibition catalog — 3/4-column masonry for Radicals & Shared-Reading Families)
//     3. Scale (Ordered Proportional Strata — respects active Order! Foundational kanji monumental, rare finer — ZERO Unicode confetti!)
// • ZERO Mystery Cobwebs! Resting clicks select cleanly; explicit 1-at-a-time Connection Lenses:
//     - 'none' (Clean calm resting wall — default!)
//     - 'words' (Highlights compound word partners WITH crisp inline Japanese+English word pills like 「文化 culture」 right on the wall!)
//     - 'sound' (Highlights ONLY exact shared-reading peers with per-peer reading pills + delicate arcs!)
//     - 'radical' (Highlights ONLY official Kangxi radical family siblings in calm Indigo!)
//     - 'parts' (Highlights constituent parts inside & kanji built using this visual shape!)
// • 120fps Offscreen Broadsheet Cache + 3-Stage Semantic Zoom + Direct Trackpad/Safari/Touch Hand!

import { PAPER_STOCKS } from './poster-data.mjs';
import { loadStrokeAtlas, getStrokeStartPoints, isReducedMotionPreferred, exactSingleGlyph } from '../modules/stroke-player.mjs';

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

// The shared structure model has already checked the exact stroke source,
// group ancestry and runtime path parity. A listed part alone is not a mask.
export function liftOccurrence(model, host, part) {
  if (!model || !exactSingleGlyph(host) || !exactSingleGlyph(part) || host === part) return null;
  try {
    const item = model.inspect(host), source = item.grouping;
    if (item.reference?.type !== 'kanji' || item.reference.id !== host || source.status !== 'available' || source.strokeParity !== 'exact'
        || source.viewBox !== '0 0 109 109' || !source.source?.sha256
        || !item.listedMembership.some(m => m.relation === 'listed-component'
          && m.reference?.type === 'part' && m.reference.id === part)) return null;
    const rows = item.occurrences.filter(o => o.reference?.type === 'part' && o.reference.id === part);
    if (!rows.length) return null;
    // Keep the original host and its path order, including contextual forms.
    const project = id => {
      const p = model.project(host, id);
      return p?.reference?.type === 'kanji' && p.reference.id === host && p.occurrenceId === id && p.viewBox === source.viewBox
        && p.source?.sha256 === source.source.sha256 && p.paths.length === p.pathIndices.length ? p : null;
    };
    const whole = project(source.rootOccurrenceId);
    if (!whole || whole.paths.length !== item.strokeCount || !whole.paths.length ||
        whole.pathIndices.some((v, i) => v !== i) || whole.paths.some(d => typeof d !== 'string'
          || !/^\s*[Mm][-+.\d\s]/u.test(d) || /[^MmLlHhVvCcSsQqTtAaZzEe\d\s+.,-]/u.test(d))) return null;
    const used = new Set();
    for (const r of rows) {
      // Split groups are fragments. Never splice them together or count
      // their fragments as independent occurrences.
      const attrs = r.sourceAttributes, ns = '{http://kanjivg.tagaini.net}';
      if (attrs?.[ns + 'element'] !== part || attrs[ns + 'part'] !== undefined ||
          attrs[ns + 'partial'] !== undefined) return null;
      const p = project(r.id);
      if (!p || !p.paths.length || p.paths.length >= whole.paths.length ||
          p.pathIndices.length !== r.strokeIndices.length) return null;
      for (const [j, i] of p.pathIndices.entries()) {
        if (!Number.isInteger(i) || i !== r.strokeIndices[j] || (j && i <= p.pathIndices[j - 1])
            || used.has(i) || whole.paths[i] !== p.paths[j]) return null;
        used.add(i);
      }
    }
    // With repeated disjoint groups the visual comparison explicitly shows
    // one example. A reading never singles out a repeated occurrence.
    return { host, paths: whole.paths, indices: rows[0].strokeIndices, count: rows.length };
  } catch {
    return null; // Optional projection unavailable. Keep the original type.
  }
}

// The lift has two independent authorities. Its existing relation chooses
// the pair. The source occurrence alone decides which strokes may change.
export function liftShapePlan(data, cards, model) {
  const focus = cards?.[0], lens = focus?.lens, out = [];
  if (!focus?.isAnchor || focus.item?.char !== focus.char || !model ||
      (lens !== 'parts' && lens !== 'sound')) return out;
  const put = (row, host, part, slot = 'glyph') => {
    if (host?.char === part || !host?.parts?.includes(part)) return;
    const ink = liftOccurrence(model, host.char, part);
    if (ink && (lens !== 'sound' || ink.count === 1)) out.push({ row, slot, ink });
  };
  const peers = cards.slice(1).filter(r => !r.isAnchor && r.char === r.item?.char && r.char !== focus.char);
  if (lens === 'parts') {
    for (const row of peers) {
      if (row.rel?.kind === 'part-in') put(row, focus.item, row.char, 'context');
      if (row.rel?.kind === 'part-out') put(row, row.item, focus.char);
    }
    return out;
  }
  const family = data?.readingFamily?.(focus.char), part = family?.core;
  if (!part || part !== focus.item.phoneticCore || !family.readingsByChar?.get(focus.char)?.length) return out;
  // The anchor is also eligible when the comparison includes the core itself.
  const matched = peers.filter(row => {
    const reads = family.readingsByChar.get(row.char);
    return row.rel?.kind === 'sound' && reads?.length && row.rel.label === reads.join('・');
  });
  if (matched.length) put(focus, focus.item, part);
  for (const row of matched) put(row, row.item, part);
  return out;
}

function paintLiftOccurrence(target, ink) {
  if (!target?.isConnected || target.textContent !== ink.host || target.dataset.exactShape) return false;
  const doc = target.ownerDocument;
  if (!doc?.createElementNS) return false;
  const tag = name => doc.createElementNS('http://www.w3.org/2000/svg', name);
  const svg = tag('svg'), picked = new Set(ink.indices);
  svg.setAttribute('viewBox', '0 0 109 109');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  ink.paths.forEach((d, i) => {
    const path = tag('path');
    path.setAttribute('d', d);
    if (picked.has(i)) path.setAttribute('class', 'kp-lift-shared');
    svg.append(path);
  });
  // Preserve the original text, including its accessible name and focus key.
  target.append(svg);
  target.dataset.exactShape = '1';
  return true;
}

export function createPosterCanvas(stageEl, minimapCanvas, callbacks = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'kp-canvas';
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', 'Interactive Japanese Kanji Broadsheet');
  stageEl.append(canvas);

  const ctx = canvas.getContext('2d', { alpha: false });
  const mctx = minimapCanvas?.getContext('2d') || null;

  const cam = { x: 0, y: 0, zoom: 1, tx: 0, ty: 0, tZoom: 1, minZoom: 0.35, maxZoom: 12.0 };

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
  // Remix always draws on indigo, including when the chosen paper is light.
  // Keep the paper choice intact for the instant switch back.
  const remixInk = { ...PAPER_STOCKS.find(p => p.id === 'sumi'),
    inkSoft: '#ded5ef', inkMid: '#f7f0ff', accentShu: '#ffafa1' };
  const tileInk = () => colorBy === 'funky' ? remixInk : paper;
  let showStudyMarks = false; // Explicit off-by-default "My Marks (朱・金)" orthogonal overlay
  let sheetMode = 'wall'; // 'wall' | 'grouped' | 'scale'
  let scaleBy = 'freq';   // 'freq' | 'words' | 'grade' | 'srs'
  let fullscreenMode = false;
  let dataRef = null;
  let specimenExample = null;
  let paused = true;      // Starts paused until poster open() — 0 ticks & 0 cache bytes while closed!
  let strokeAtlasRequested = false;

  // Live cursor screen & world coordinates (powers FUNKY REMIX magnetic optical bulge & Elevated card hover!)
  let mouseSx = -9999;
  let mouseSy = -9999;

  // The selected glyph and its direct relations rise out of the poster.
  let elevatedMode = false;
  let elevProg = 0;        // 0 = resting on wall, 1 = fully risen & converged into superposed constellation
  let elevTarget = 0;
  let elevStart = 0;
  let elevFrom = 0;
  let elevCards = [];
  let liftStructure = null; // one optional load per open, including failure
  let elevHoverChar = null;
  let elevScrollY = 0;
  let elevMaxScrollY = 0;
  const lift = document.createElement('section');
  lift.hidden = true;
  lift.className = 'kp-lift';
  const liftHead = document.createElement('header');
  liftHead.className = 'kp-lift-head';
  const liftList = document.createElement('div');
  liftList.className = 'kp-lift-list';
  liftList.setAttribute('role', 'group');
  liftList.addEventListener('scroll', () => {
    if (!elevatedMode || lift.hidden) return;
    elevMaxScrollY = Math.max(0, liftList.scrollHeight - liftList.clientHeight);
    elevScrollY = clamp(liftList.scrollTop, 0, elevMaxScrollY);
  }, { passive: true });
  lift.append(liftHead, liftList);
  stageEl.append(lift);
  lift.addEventListener('click', ev => {
    if (ev.target === lift) setElevated(false);
  });
  function showLift(on) {
    lift.classList.toggle('is-set', on);
    if (on) canvas.setAttribute('aria-hidden', 'true');
    else canvas.removeAttribute('aria-hidden');
  }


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

  function stageForTilePx(tilePx) {
    return tilePx >= 210 ? 3 : tilePx >= 108 ? 2 : tilePx >= 58 ? 1 : 0;
  }

  function invalidateCache() {
    sheetCacheValid = false;
    minimapDirty = true;
  }

  function scheduleDraw() {
    if (paused) return;
    dirty = true;
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  function setPaused(on) {
    const next = Boolean(on);
    if (next === paused) return;
    paused = next;
    if (paused) {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      dirty = false;
      morphing = false;
      elevProg = 0;
      elevTarget = 0;
      elevatedMode = false;
      showLift(false);
      lift.hidden = true;
      liftStructure = null;
      liftHead.replaceChildren();
      liftList.replaceChildren();
      elevCards = [];
      elevHoverChar = null;
      hoverChar = null;
      beaconChar = null;
      beaconUntil = 0;
      huntRadarChar = null;
      // Release ~36 MB offscreen broadsheet bitmap & minimap buffer immediately on close!
      sheetCache.width = 0;
      sheetCache.height = 0;
      sheetCacheValid = false;
      miniBuffer.width = 0;
      miniBuffer.height = 0;
      minimapDirty = true;
    } else {
      invalidateCache();
      scheduleDraw();
    }
  }

  function resize() {
    const aim = selectedChar && wallAddress();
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
    if (elevatedMode) layoutElevatedCards();
    const fit = sheetMode === 'wall' && activeFit();
    if (fit) fitToScreen(false, fit.reading);
    else if (aim && aim.char === selectedChar) moveWithTile(aim);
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
      const family = dataRef.readingFamily(focus);
      if (family) {
        for (const m of family.members) {
          if (m.char === focus) continue;
          const shared = family.readingsByChar.get(m.char);
          if (!shared || !shared.length) continue;
          relationMap.set(m.char, {
            kind: 'sound',
            label: shared.join('・'),
            reading: m.char,
            sub: m.meaning || '',
            color: vividColor('sound'),
          });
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

  // Compute exact broadsheet layout for Wall / Grouped / Dramatic Scale!
  function setLayout({ data, groups, matchSet, exampleFor = null, colorMode, studyMarks = false, mode, scaleMetric = 'freq', paperStock, titleJa, subtitle, animate = true, autoFit = false, reading = false }) {
    // The Wall changes column count on rotation. Keep the selected print
    // or the one nearest the centre in place when it changes rows.
    const prior = !autoFit && mode === 'wall' && sheetMode === 'wall'
      ? activeFit() || wallAddress() : null;
    animate = animate && !isReducedMotionPreferred();
    dataRef = data;
    specimenExample = exampleFor;
    colorBy = colorMode;
    showStudyMarks = Boolean(studyMarks);
    sheetMode = mode;
    scaleBy = scaleMetric || 'freq';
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
      // === DRAMATIC PROPORTIONAL SCALE STRATA (Unmistakable 3.0× -> 0.72× Visual Hierarchy!) ===
      // Scales unmistakably by Frequency, Compound Word Power, School Grade, or Personal SRS Mastery!
      const flatAll = nonEmptyGroups.flatMap((g) => g.items);
      const baseUnit = totalItems > 3000 ? 17 : totalItems > 800 ? 20 : 26;
      const innerW = isPortrait ? 330 : (totalItems > 3000 ? 1960 : totalItems > 600 ? 1620 : Math.max(540, Math.min(1340, Math.ceil(Math.sqrt(totalItems * 2.2)) * 36)));
      sheetW = innerW + padX * 2;
      sheet.gridOffsetX = padX;

      let scaleGroups = [];
      let multFn;
      let badgeFn = null;
      if (scaleBy === 'freq') {
        const sorted = [...flatAll].sort((a, b) => a.freqRank - b.freqRank);
        scaleGroups = [
          { title: 'TIER 1 · TOP 100 MOST ESSENTIAL KANJI (3× SIZE · ~45% OF ALL JAPANESE TEXT)', items: sorted.filter((x) => x.freqRank <= 100) },
          { title: 'TIER 2 · CORE 101–400 EVERYDAY KANJI (2.1× SIZE)', items: sorted.filter((x) => x.freqRank > 100 && x.freqRank <= 400) },
          { title: 'TIER 3 · FLUENT 401–1,000 KANJI (1.35× SIZE)', items: sorted.filter((x) => x.freqRank > 400 && x.freqRank <= 1000) },
          { title: 'TIER 4 · COMPLETE 1,001+ KANJI (0.85× SIZE)', items: sorted.filter((x) => x.freqRank > 1000) },
        ].filter((g) => g.items.length);
        multFn = (it) => (it.freqRank <= 100 ? 2.75 : it.freqRank <= 400 ? 1.95 : it.freqRank <= 1000 ? 1.32 : 0.85);
        badgeFn = (it) => (it.freqRank <= 400 ? `#${it.freqRank}` : '');
      } else if (scaleBy === 'words') {
        const sorted = [...flatAll].sort((a, b) => b.wordCount - a.wordCount || a.freqRank - b.freqRank);
        scaleGroups = [
          { title: 'POWERHOUSE KANJI · 60+ EVERYDAY COMPOUND WORDS EACH (3× SIZE)', items: sorted.filter((x) => x.wordCount >= 60) },
          { title: 'HIGH-LEVERAGE KANJI · 25–59 COMPOUND WORDS (2× SIZE)', items: sorted.filter((x) => x.wordCount >= 25 && x.wordCount < 60) },
          { title: 'EVERYDAY KANJI · 8–24 COMPOUND WORDS (1.3× SIZE)', items: sorted.filter((x) => x.wordCount >= 8 && x.wordCount < 25) },
          { title: 'SPECIALIZED & RARE KANJI · 0–7 WORDS (0.85× SIZE)', items: sorted.filter((x) => x.wordCount < 8) },
        ].filter((g) => g.items.length);
        multFn = (it) => (it.wordCount >= 90 ? 3.1 : it.wordCount >= 60 ? 2.6 : it.wordCount >= 25 ? 1.95 : it.wordCount >= 8 ? 1.32 : 0.85);
        badgeFn = (it) => (it.wordCount >= 25 ? `${it.wordCount}w` : '');
      } else if (scaleBy === 'srs') {
        const rank = { due: 0, learning: 1, frontier: 2, growing: 3, mastered: 4, unseen: 5 };
        const sorted = [...flatAll].sort((a, b) => (rank[a.srsTier] ?? 9) - (rank[b.srsTier] ?? 9) || a.freqRank - b.freqRank);
        scaleGroups = [
          { title: 'ACTION NOW · DUE & LEARNING IN YOUR STUDY RECORD (2.8× SIZE)', items: sorted.filter((x) => x.srsTier === 'due' || x.srsTier === 'learning') },
          { title: 'READY TO UNLOCK · 1-STEP COMPOUNDING FRONTIER (2× SIZE)', items: sorted.filter((x) => x.srsTier === 'frontier') },
          { title: 'GROWING & STRONG MEMORY (1.4× SIZE)', items: sorted.filter((x) => x.srsTier === 'growing' || x.srsTier === 'mastered') },
          { title: 'UNEXPLORED HORIZON (0.85× SIZE)', items: sorted.filter((x) => x.srsTier === 'unseen') },
        ].filter((g) => g.items.length);
        multFn = (it) => (it.srsTier === 'due' ? 3.0 : it.srsTier === 'learning' ? 2.6 : it.srsTier === 'frontier' ? 2.0 : it.srsTier === 'growing' || it.srsTier === 'mastered' ? 1.4 : 0.85);
        badgeFn = (it) => (it.srsTier === 'due' ? 'DUE' : it.srsTier === 'frontier' ? 'NEXT' : '');
      } else {
        scaleGroups = nonEmptyGroups.map((g) => ({ title: g.title, shortMark: g.shortMark, items: g.items, filterSpec: g.filterSpec }));
        multFn = (it) => (it.kr === 1 ? 2.8 : it.kr === 2 ? 2.3 : it.kr >= 3 && it.kr <= 6 ? 1.65 : it.isJoyo ? 1.05 : 0.78);
        badgeFn = (it) => (it.kr >= 1 && it.kr <= 2 ? it.gradeMeta.ja : '');
      }

      const showBandHeaders = scaleGroups.length >= 1 && scaleGroups.length <= 16;
      let cy = padTop + 36;
      let lastTickY = -999;

      for (const g of scaleGroups) {
        if (showBandHeaders) {
          sheet.scaleBands.push({ y: cy, title: g.title, shortMark: g.shortMark, count: g.items.length, filterSpec: g.filterSpec });
          cy += 28;
        } else if (g.shortMark && cy - lastTickY >= 18 && scaleGroups.length > 1) {
          sheet.marginTicks.push({ label: g.shortMark, y: cy + baseUnit * 0.65, filterSpec: g.filterSpec });
          lastTickY = cy;
        }
        let cx = 0;
        let rowH = 0;
        for (let i = 0; i < g.items.length; i++) {
          const it = g.items[i];
          const sz = Math.round(baseUnit * multFn(it));
          const box = sz + 3;
          if (cx + box > innerW && cx > 0) {
            cx = 0;
            cy += rowH + 3;
            rowH = 0;
          }
          const tile = assignTile(it, padX + cx + sz * 0.5, cy + sz * 0.5, sz, nextVisible.length, totalItems);
          tile.scaleBadge = badgeFn ? badgeFn(it) : '';
          cx += box;
          if (sz > rowH) rowH = sz;
        }
        cy += rowH + (showBandHeaders ? 18 : 6);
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
          const knownCount = g.items.filter((x) => x.kanjiStudy?.enrolled).length;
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
          const knownCount = g.items.filter((x) => x.kanjiStudy?.enrolled).length;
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
      const enrolled = Boolean(it.kanjiStudy?.enrolled);
      const studyStatus = it.kanjiStudy?.status || 'none';
      const isDue = Boolean(it.kanjiStudy?.isServableDue);
      const wordSeen = !enrolled && Boolean(it.relatedWords?.studiedCount > 0);
      const isFrontier = Boolean(it.frontier?.isSuggested);
      const skill = it.skillEvidence || { reading: null, strokes: null, writing: null, attemptCount: 0 };
      const hasPractice = Boolean(skill.attemptCount > 0);
      const srsDot = null; // Replaced by 5-channel Bokuten × Maki-e × Shuten × Kenten semiology
      const unseenSrs = colorBy === 'srs' && !enrolled && !wordSeen && !isFrontier && !hasPractice;
      const isFrontierSrs = (colorBy === 'srs' || showStudyMarks) && isFrontier;
      let t = tileByChar.get(it.char);
      if (!t) {
        t = {
          char: it.char, item: it,
          sx: tx, sy: ty, x: tx, y: ty, tx, ty,
          sSize: tSize, size: tSize, tSize,
          sa: 0, a: animate ? 0 : 1, ta: 1,
          delay: 0,
          color, srsDot, dim, unseenSrs, isFrontierSrs,
          enrolled, studyStatus, isDue, wordSeen, isFrontier, skill, hasPractice,
        };
        tileByChar.set(it.char, t);
      } else {
        t.item = it;
        t.sx = t.x; t.sy = t.y; t.sa = t.a;
        t.sSize = t.size || tSize;
        t.tx = tx; t.ty = ty; t.tSize = tSize; t.ta = 1;
        t.color = color; t.srsDot = srsDot; t.dim = dim; t.unseenSrs = unseenSrs; t.isFrontierSrs = isFrontierSrs;
        t.enrolled = enrolled; t.studyStatus = studyStatus; t.isDue = isDue; t.wordSeen = wordSeen;
        t.isFrontier = isFrontier; t.skill = skill; t.hasPractice = hasPractice;
      }
      t.scaleBadge = '';
      t.delay = animate ? (orderIdx / Math.max(1, total)) * (total > 3000 ? 55 : 85) : 0;
      if (!animate) { t.x = tx; t.y = ty; t.size = tSize; t.a = 1; }
      nextVisible.push(t);
      nextCharSet.add(it.char);
      nextOrdered.push(it.char);
      return t;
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
    if (elevatedMode) layoutElevatedCards();
    invalidateCache();

    if (autoFit) fitToScreen(animate, reading);
    else if (prior?.reading != null) fitToScreen(false, prior.reading);
    else if (prior) moveWithTile(prior);
    scheduleDraw();
  }

  function moveWithTile(aim) {
    const shift = wallShift(aim, cam.tx, cam.ty, cam.tZoom);
    if (!shift || (!shift.x && !shift.y)) return;
    cam.x = cam.tx = clamp(cam.tx + shift.x, -140, sheet.w + 140);
    cam.y = cam.ty = clamp(cam.ty + shift.y, -140, sheet.h + 140);
  }

  function activeFit() {
    const f = cam.fit;
    if (f?.reading && selectedChar) return null;
    return f && f.x === cam.tx && f.y === cam.ty && f.z === cam.tZoom ? f : null;
  }

  function wallAddress() {
    if (sheetMode !== 'wall' || !visibleTiles.length) return null;
    const step = sheet.cell + sheet.gap;
    const col = clamp(Math.floor((cam.tx - sheet.gridOffsetX) / step), 0, sheet.cols - 1);
    const row = Math.max(0, Math.floor((cam.ty - sheet.padTop) / step));
    const current = tileByChar.get(selectedChar);
    const aimed = current?.ta && (Math.abs(current.tx - cam.tx) + sheet.cell / 2) * cam.tZoom <= vw / 2 &&
      (Math.abs(current.ty - cam.ty) + sheet.cell / 2) * cam.tZoom <= vh / 2;
    const tile = aimed ? current : visibleTiles[Math.min(row * sheet.cols + col, visibleTiles.length - 1)];
    return { char: tile.char, x: tile.tx, y: tile.ty };
  }

  function wallShift(address, x, y, z) {
    const tile = address && sheetMode === 'wall' && tileByChar.get(address.char);
    if (!tile?.ta || !Number.isFinite(address.x) || !Number.isFinite(address.y)) return null;
    const selected = tile.char === selectedChar;
    const dx = selected && (Math.abs(x - address.x) + sheet.cell / 2) * z > vw / 2 ? x : address.x;
    const dy = selected && (Math.abs(y - address.y) + sheet.cell / 2) * z > vh / 2 ? y : address.y;
    return { x: tile.tx - dx, y: tile.ty - dy };
  }

  // Fit remains the original overview. Open printed pages at reading size,
  // on a whole number of columns. Allow for Remix's 84% lettering.
  function readingFrame(z) {
    if (sheetMode !== 'wall' || !visibleTiles.length) return z;
    const step = sheet.cell + sheet.gap;
    const run = Math.min(sheet.cols, visibleTiles.length) * step - sheet.gap;
    const pitch = colorBy !== 'funky' && run * 28 / sheet.cell <= vw - 16 ? 28 : 32;
    z = Math.max(z, pitch / sheet.cell);
    if (run * z <= vw - 16) {
      cam.tx = sheet.gridOffsetX + run * 0.5;
    } else {
      const origin = sheet.gridOffsetX - sheet.gap * 0.5;
      const count = Math.max(1, Math.floor(((vw - 8) / z - origin) / step));
      z = (vw - 8) / (origin + count * step);
      cam.tx = (vw * 0.5 - 8) / z;
    }
    const top = sheet.padTop - sheet.gap * 0.5;
    const rows = Math.max(1, Math.round(((vh - 8) / z - top) / step));
    cam.ty = Math.min(sheet.h * 0.5, top + rows * step - vh / (2 * z));

    // In Highlight the matched glyph may be on the other side of the
    // sheet. Keep its neighbours in order and bring that page into view.
    const lead = visibleTiles[0].dim && visibleTiles.find(t => !t.dim);
    if (lead) {
      const dx = (vw / z - sheet.cell) * 0.5;
      const dy = (vh / z - sheet.cell) * 0.5;
      cam.tx = clamp(cam.tx, lead.tx - dx, lead.tx + dx);
      cam.ty = clamp(cam.ty, lead.ty - dy, lead.ty + dy);
    }
    return z;
  }

  function fitToScreen(smooth = true, reading = false) {
    const isPortrait = vw < 680;
    const padW = fullscreenMode ? 8 : (isPortrait ? 14 : 58);
    // The tools now stand outside the drawing. The landscape fit no longer
    // needs a 48px extra margin or an off-centre print to avoid the old dock.
    const padH = fullscreenMode ? 12 : (isPortrait ? 68 : 36);
    const scaleX = (vw - padW) / Math.max(200, sheet.w);
    const scaleY = (vh - padH) / Math.max(180, sheet.h);
    let targetZoom = fullscreenMode ? Math.max(Math.min(scaleX, scaleY), Math.min(scaleX * 0.99, scaleY * 1.15)) : Math.min(scaleX, scaleY);
    if ((sheetMode === 'grouped' || isPortrait) && sheet.h > sheet.w * 1.35) {
      targetZoom = clamp(scaleX * 0.98, isPortrait ? 0.55 : 0.65, 1.65);
      cam.tx = sheet.w * 0.5;
      cam.ty = Math.min(sheet.h * 0.5, (vh * 0.5) / targetZoom - (fullscreenMode ? 0 : 12));
    } else {
      targetZoom = clamp(targetZoom, 0.36, 2.4);
      cam.tx = sheet.w * 0.5;
      cam.ty = sheet.h * 0.5;
    }
    cam.minZoom = Math.min(0.32, targetZoom * 0.72);
    cam.tZoom = reading ? readingFrame(targetZoom) : targetZoom;
    cam.fit = { reading, x: cam.tx, y: cam.ty, z: cam.tZoom };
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

  // Click any optical zoom altitude (0=Wall, 1=Gloss, 2=Cards, 3=Microscope) driven by physical rendered tile size!
  function zoomToStage(stageIdx) {
    if (stageIdx <= 0) { fitToScreen(true); return; }
    const anchor = selectedChar ? tileByChar.get(selectedChar) : null;
    const baseCell = Math.max(14, (anchor?.tSize || sheet.cell || 28));
    const targetTilePx = stageIdx === 1 ? 74 : stageIdx === 2 ? 132 : 236;
    const targetZ = targetTilePx / baseCell;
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

  // === PHYSICAL SPRING-ELEVATED "RISE & CONVERGE" CONSTELLATION ===
  function worldToScreen(wx, wy) {
    return { x: (wx - cam.x) * cam.zoom + vw * 0.5, y: (wy - cam.y) * cam.zoom + vh * 0.5 };
  }

  // A single ordered set drives the native rows, their flight, and the canvas hit map.
  function layoutElevatedCards() {
    const previous = elevCards[0];
    const focus = dataRef?.byChar.get(selectedChar);
    if (!focus || relationLens === 'none' || !relationMap.size) return setElevated(false);
    const changed = previous?.char !== selectedChar || previous?.lens !== relationLens;
    if (changed) {
      elevScrollY = 0;
      elevHoverChar = null;
    }
    const english = callbacks.isEnglish?.() ?? true;
    const anchor = { char: selectedChar, item: focus, isAnchor: true, lens: relationLens, english };
    const peers = [];
    for (const [char, rel] of relationMap) {
      const item = dataRef.byChar.get(char);
      if (!item || char === selectedChar) continue;
      peers.push({ char, item, rel, ...liftCaption(focus, rel, english) });
    }
    if (!peers.length) return setElevated(false);
    elevCards = [anchor, ...peers];
    const cols = Math.min(peers.length, Math.max(1, Math.min(3, Math.floor(vw / 324))));
    const width = Math.min(1120, vw - 24, cols * 524);
    const header = vh < 330 ? 62 : 86;
    Object.assign(anchor, { cols, w: width, h: header, x: vw / 2, y: 72 + header / 2,
      top: 72 + header, bottom: vh - 12 });
    const cellWidth = width / cols;
    // Minimum geometry also describes the rows before typesetting. Measure wrapping,
    // safe insets and the actual scroller once the browser has laid out the text.
    peers.forEach((row, i) => Object.assign(row, {
      w: cellWidth, h: 94, x: (vw - width) / 2 + (i % cols + 0.5) * cellWidth,
      y: anchor.top + (Math.floor(i / cols) + 0.5) * 94,
    }));
    elevMaxScrollY = Math.max(0, anchor.top + Math.ceil(peers.length / cols) * 94 - anchor.bottom);
    if (canvas.ownerDocument) typesetLift(anchor, peers, changed);
    elevScrollY = clamp(elevScrollY, 0, elevMaxScrollY);
  }

  function liftCaption(focus, rel, english) {
    const show = (a, b) => english ? a : b;
    const gloss = english ? rel.sub || '' : '';
    switch (rel.kind) {
      case 'sound':
        // Only the exact intersection for this peer. Never use its default reading.
        return { title: rel.label, reading: '', gloss };
      case 'radical':
        return { title: rel.reading || '', reading: '', gloss };
      case 'part-in':
        return { title: show('Inside ' + focus.char, focus.char + ' の中にある'), reading: rel.reading, gloss };
      case 'part-out':
        return { title: show('Uses ' + focus.char, focus.char + ' を含む'), reading: rel.reading, gloss };
      default:
        return { title: rel.label, reading: rel.reading, gloss };
    }
  }

  function chooseLift(row) {
    if (!elevatedMode || elevProg < 1 || row?.isAnchor || !elevCards.includes(row)) return;
    selectedChar = row.char;
    relationFocusChar = null;
    recomputeRelations();
    if (relationMap.size) layoutElevatedCards();
    else setElevated(false);
    callbacks.onSelect?.(row.char);
    scheduleDraw();
  }

  function focusLift(key) {
    const anchor = elevCards[0];
    if (!elevatedMode || !anchor || elevProg < 1) return;
    const current = elevCards.findIndex(row => row.node?.matches(':focus'));
    const delta = { ArrowUp: -anchor.cols, ArrowDown: anchor.cols, ArrowLeft: -1, ArrowRight: 1 };
    const last = elevCards.length - 1;
    let next = current < 1 ? 1 : clamp(current + (delta[key] || 0), 1, last);
    if (key === 'Home') next = 1;
    if (key === 'End') next = last;
    elevCards[next]?.node?.focus({ preventScroll: true });
  }

  function typesetLift(anchor, peers, changed) {
    const { item, lens, english } = anchor;
    const oldFocus = lift.querySelector('button:focus');
    const oldChar = oldFocus?.querySelector('.kp-lift-glyph')?.textContent;
    const oldIndex = peers.findIndex(row => row.char === oldChar);
    const show = (a, b) => english ? a : b;
    const name = {
      words: show('In words', '熟語'),
      parts: show('Written parts', '部品'),
      radical: show('Radical', '部首') + (item.radObj?.displayChar ? ' ' + item.radObj.displayChar : ''),
      sound: show('Shared part', '共通部品') + (item.phoneticCore ? ' ' + item.phoneticCore : ''),
    }[lens];
    const hint = lens === 'sound' ? show('On-readings', '共通の音読み')
      : show('Choose a kanji', '漢字を選ぶ');
    const label = (cls, text, lang = 'ja') => {
      const s = document.createElement('span');
      s.className = cls;
      s.lang = lang;
      s.textContent = text;
      return s;
    };
    const mount = (row, node, title, reading, gloss) => {
      const glyph = label('kp-lift-glyph', row.char);
      const copy = document.createElement('span');
      copy.className = 'kp-lift-caption';
      if (title) {
        const sentence = english && (row.isAnchor || lens === 'parts');
        const main = label('kp-lift-name', title, sentence ? 'en' : 'ja');
        if (row.rel?.kind === 'part-in') {
          // Compare the standalone part against the actual host already
          // named here. The tap still belongs to the standalone part.
          const pieces = title.split(item.char);
          if (pieces.length === 2) {
            row.context = label('kp-lift-context', item.char);
            main.replaceChildren(pieces[0], row.context, pieces[1]);
          }
        }
        if (row.rel?.kind === 'word') {
          // Keep the exact compound intact, with just the focus character in relief.
          main.replaceChildren(...[...title].map(s => s === item.char
            ? label('kp-lift-letter', s) : document.createTextNode(s)));
        }
        copy.append(main);
      }
      if (reading) copy.append(label('kp-lift-reading', reading, row.isAnchor && english ? 'en' : 'ja'));
      if (gloss) copy.append(label('kp-lift-gloss', gloss, /\p{Script=Han}/u.test(gloss) ? 'ja' : 'en'));
      if (!row.isAnchor && (showStudyMarks || colorBy === 'srs')) {
        const tile = tileByChar.get(row.char);
        const cue = tile && !tile.dim && (
          tile.isDue ? show('Due', '復習') :
          tile.isFrontier && !tile.enrolled ? show('Suggested', '次の候補') :
          tile.wordSeen ? show('In your words', '学んだ言葉') : ''
        );
        if (cue) copy.append(label('kp-lift-cue', cue, english ? 'en' : 'ja'));
      }
      node.replaceChildren(glyph, copy);
      if (colorBy === 'funky') {
        const ink = dataRef.colorFor(row.item, 'funky', true);
        if (ink) glyph.style.setProperty('--realm-ink', ink);
      }
      row.node = node;
      row.glyph = glyph;
      return node;
    };

    lift.hidden = false;
    lift.dataset.lens = lens;
    lift.dataset.dark = String(Boolean(paper.dark) || colorBy === 'funky');
    lift.dataset.vivid = String(colorBy === 'funky');
    lift.style.setProperty('--lift-width', anchor.w + 'px');
    lift.style.setProperty('--lift-cols', String(anchor.cols));
    lift.style.setProperty('--lift-head', anchor.h + 'px');
    lift.style.setProperty('--lift-top', Math.max(66, callbacks.liftTop?.() || 0) + 'px');
    liftList.setAttribute('aria-label', item.char + ' · ' + name + ' · ' + hint);
    mount(anchor, liftHead, name, hint);
    const cursor = changed || oldIndex < 0 ? 0 : oldIndex;
    const nodes = peers.map((row, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'kp-lift-row';
      if (row.rel.kind === 'part-out') b.classList.add('kp-lift-host');
      b.tabIndex = i === cursor ? 0 : -1;
      b.addEventListener('focus', () => {
        const prior = liftList.querySelector('button[tabindex="0"]');
        if (prior && prior !== b) prior.tabIndex = -1;
        b.tabIndex = 0;
        const low = b.offsetTop, high = low + b.offsetHeight;
        if (low < liftList.scrollTop || b.offsetHeight >= liftList.clientHeight) liftList.scrollTop = low;
        else if (high > liftList.scrollTop + liftList.clientHeight) liftList.scrollTop = high - liftList.clientHeight;
        elevScrollY = liftList.scrollTop;
      });
      b.addEventListener('click', () => chooseLift(row));
      return mount(row, b, row.title, row.reading, row.gloss);
    });
    liftList.replaceChildren(...nodes);
    measureLift(anchor);
    if (oldFocus) nodes[cursor].focus({ preventScroll: true });
    if (lens === 'parts' || lens === 'sound') void illuminateLift(elevCards);
  }

  async function illuminateLift(cards) {
    const anchor = cards[0];
    const current = () => !paused && elevatedMode && !lift.hidden && lift.isConnected &&
      elevCards === cards && relationLens === anchor.lens && selectedChar === anchor.char;
    if (!current() || !callbacks.loadKanjiStructure) return;
    let model;
    try {
      liftStructure ??= Promise.resolve(callbacks.loadKanjiStructure());
      model = await liftStructure;
    } catch { return; }
    if (!model || !current()) return;
    const plans = liftShapePlan(dataRef, cards, model);
    if (!plans.length) return;
    // Only an explicit repeat count can change row height. Keep the same
    // first visible row even if the optional structure arrived after scroll.
    const repeat = plans.some(({ ink }) => ink.count > 1);
    const scroll = liftList.scrollTop;
    const first = repeat && cards.slice(1).find(r => r.node.offsetTop + r.node.offsetHeight > scroll);
    const before = first ? first.node.offsetTop : 0;
    for (const { row, slot, ink } of plans) {
      if (!paintLiftOccurrence(row[slot], ink) || ink.count === 1) continue;
      const cue = document.createElement('span');
      cue.className = 'kp-lift-cue';
      cue.lang = anchor.english ? 'en' : 'ja';
      cue.textContent = anchor.english ? '1 of ' + ink.count + ' marked' : ink.count + 'つのうち1つを強調';
      row.node.querySelector('.kp-lift-caption')?.append(cue);
    }
    if (repeat) {
      elevScrollY = scroll + (first ? first.node.offsetTop - before : 0);
      measureLift(anchor);
      scheduleDraw();
    }
  }

  function measureLift(anchor) {
    const origin = canvas.getBoundingClientRect();
    const list = liftList.getBoundingClientRect();
    anchor.top = list.top - origin.top;
    anchor.bottom = list.bottom - origin.top;
    elevMaxScrollY = Math.max(0, liftList.scrollHeight - liftList.clientHeight);
    liftList.scrollTop = clamp(elevScrollY, 0, elevMaxScrollY);
    elevScrollY = liftList.scrollTop;
    for (const row of elevCards) {
      const box = row.node.getBoundingClientRect();
      const ink = row.glyph.getBoundingClientRect();
      const scroll = row.isAnchor ? 0 : elevScrollY;
      Object.assign(row, {
        w: box.width, h: box.height, x: box.left - origin.left + box.width / 2,
        y: box.top - origin.top + box.height / 2 + scroll,
        inkX: ink.left - origin.left + ink.width / 2,
        inkY: ink.top - origin.top + ink.height / 2 + scroll, size: ink.height,
      });
    }
  }

  function setElevated(on) {
    const want = Boolean(on && selectedChar && relationLens !== 'none' && relationMap.size > 0);
    if (want === elevatedMode && elevTarget === (want ? 1 : 0)) {
      if (want) { layoutElevatedCards(); scheduleDraw(); }
      return;
    }
    // Preserve the actual list position through descent and mid-flight reversal.
    const fromList = lift.contains(document.activeElement);
    if (!want && elevProg === 1 && !lift.hidden && elevCards.length) {
      elevScrollY = liftList.scrollTop;
      measureLift(elevCards[0]);
    }
    if (want && !elevProg) elevScrollY = 0;
    ptrs.clear();
    drag = null;
    pinchDist = 0;
    canvas.classList.remove('is-grabbing');
    hoverChar = elevHoverChar = null;
    callbacks.onHover?.(null);
    showLift(false);
    elevatedMode = want;
    elevFrom = elevProg;
    elevTarget = want ? 1 : 0;
    elevStart = performance.now();
    if (isReducedMotionPreferred()) elevProg = elevTarget;
    callbacks.onElevatedChange?.(want, fromList);
    if (want) layoutElevatedCards();
    else lift.hidden = true;
    scheduleDraw();
  }

  function hitTestElevated(sx, sy) {
    if (!elevatedMode || elevProg < 1 || !elevCards.length) return null;
    const anchor = elevCards[0];
    if (Math.abs(sx - anchor.x) <= anchor.w / 2 && Math.abs(sy - anchor.y) <= anchor.h / 2) return anchor;
    if (sy < anchor.top || sy >= anchor.bottom) return null;
    for (let i = 1; i < elevCards.length; i++) {
      const row = elevCards[i];
      if (Math.abs(sx - row.x) <= row.w / 2 && Math.abs(sy - row.y + elevScrollY) <= row.h / 2) return row;
    }
    return null;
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
    if (elevatedMode || elevProg > 0) return;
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
    if (elevatedMode || elevProg > 0) return;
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
    if (e.button > 0 || (elevatedMode ? elevProg < 1 : elevProg > 0)) return;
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
    mouseSx = sx;
    mouseSy = sy;

    if (elevatedMode ? elevProg < 1 : elevProg > 0) return;
    if (elevatedMode) {
      if (ptrs.has(e.pointerId)) {
        ptrs.set(e.pointerId, [sx, sy]);
        if (ptrs.size > 1) {
          drag = null;
        } else if (drag) {
          drag.moved = Math.max(drag.moved, Math.hypot(sx - drag.x0, sy - drag.y0));
          const tapSlop = e.pointerType === 'touch' ? 10 : 4;
          const dy = sy - drag.y;
          const vertical = Math.abs(sy - drag.y0) >= Math.abs(sx - drag.x0);
          if (drag.moved > tapSlop && vertical) {
            if (!drag.elevScrolling) {
              drag.elevScrolling = true;
              elevScrollY = clamp(elevScrollY - (sy - drag.y0), 0, elevMaxScrollY);
              scheduleDraw();
            } else if (dy) {
              elevScrollY = clamp(elevScrollY - dy, 0, elevMaxScrollY);
              scheduleDraw();
            }
          }
          drag.x = sx;
          drag.y = sy;
        }
      }
      const eh = hitTestElevated(sx, sy);
      const nextEh = eh ? eh.char : null;
      canvas.style.cursor = eh ? 'pointer' : 'zoom-out';
      if (nextEh !== elevHoverChar) {
        elevHoverChar = nextEh;
        callbacks.onHover?.(eh ? eh.item : null, eh?.rel || null);
        scheduleDraw();
      }
      return;
    }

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
    if (elevatedMode || elevProg > 0) {
      if (elevatedMode && elevProg === 1) {
        const row = hitTestElevated(d.x0, d.y0);
        if (row) chooseLift(row);
        else setElevated(false);
      }
      return;
    }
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
    if (elevatedMode || elevProg > 0) return;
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
    mouseSx = -9999;
    mouseSy = -9999;
    if (hoverChar || elevHoverChar) {
      hoverChar = null;
      elevHoverChar = null;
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

  function sheetResolution() {
    return Math.min(dpr * 1.4, 3840 / Math.max(sheet.w, sheet.h, 1));
  }

  // A long Wall can shrink a glyph to 3 device pixels in the overview
  // bitmap. Paint only the rows intersecting the viewport at native scale.
  function rowsInView(top, bottom) {
    if (sheetMode !== 'wall' || morphing) return allRenderTiles;
    const step = sheet.cell + sheet.gap;
    const first = Math.max(0, Math.floor((top - sheet.padTop) / step) - 1);
    const last = Math.max(0, Math.ceil((bottom - sheet.padTop) / step) + 1);
    return visibleTiles.slice(first * sheet.cols, last * sheet.cols);
  }

  function ensureSheetCache() {
    const scale = sheetResolution();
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
    if (paused) return;
    let keepGoing = false;
    const reduced = isReducedMotionPreferred();
    if (reduced) {
      cam.x = cam.tx; cam.y = cam.ty; cam.zoom = cam.tZoom;
      elevProg = elevTarget;
    }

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
        const localT = reduced ? 1 : clamp((elapsed - t.delay) / morphDur, 0, 1);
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

    if (Math.abs(elevTarget - elevProg) > 0.002) {
      const t = clamp((now - elevStart) / 320, 0, 1);
      const e = 1 - Math.pow(1 - t, 3);
      elevProg = lerp(elevFrom, elevTarget, e);
      if (t >= 1) elevProg = elevTarget;
      else keepGoing = true;
    } else {
      elevProg = elevTarget;
    }

    draw();
    drawMinimap();
    const overflows = (sheet.w * cam.zoom > vw * 0.96) || (sheet.h * cam.zoom > vh * 0.96);
    const refAnchor = selectedChar ? tileByChar.get(selectedChar) : null;
    const refCell = sheetMode === 'scale' && refAnchor ? (refAnchor.size || sheet.cell) : sheet.cell;
    const stageIdx = stageForTilePx(refCell * cam.zoom);
    const stageLabel = ['Wall', 'Gloss', 'Cards', 'Microscope'][stageIdx];
    callbacks.onCamera?.(cam.zoom, overflows, stageIdx, stageLabel);

    dirty = false;
    if (!paused && (keepGoing || dirty)) rafId = requestAnimationFrame(tick);
  }

  function headingRight() {
    const edge = sheet.w - sheet.padX;
    if (sheetMode !== 'wall' || !activeFit()?.reading) return edge;
    const half = 0.5 * vw / cam.tZoom;
    if (cam.tx - half > sheet.padX) return edge;
    return Math.min(edge, cam.tx + half - 10 / cam.tZoom);
  }

  function drawSheetFrame(c, zoomRef) {
    const isFunky = colorBy === 'funky';
    if (isFunky) {
      const g = c.createLinearGradient(0, 0, sheet.w, sheet.h);
      g.addColorStop(0, '#0f0629');
      g.addColorStop(0.5, '#19083a');
      g.addColorStop(1, '#081b38');
      c.fillStyle = g;
      c.fillRect(0, 0, sheet.w, sheet.h);
      c.strokeStyle = '#00e5ff';
      c.lineWidth = Math.max(1.2, 2 / zoomRef);
      c.strokeRect(1, 1, sheet.w - 2, sheet.h - 2);
    } else {
      c.fillStyle = paper.sheet;
      c.fillRect(0, 0, sheet.w, sheet.h);

      c.strokeStyle = paper.sheetEdge;
      c.lineWidth = Math.max(0.6, 1 / zoomRef);
      c.strokeRect(0.5, 0.5, sheet.w - 1, sheet.h - 1);
    }

    c.strokeStyle = paper.marginRule;
    c.beginPath();
    c.moveTo(12, 22); c.lineTo(12, 12); c.lineTo(22, 12);
    c.moveTo(sheet.w - 22, 12); c.lineTo(sheet.w - 12, 12); c.lineTo(sheet.w - 12, 22);
    c.moveTo(12, sheet.h - 22); c.lineTo(12, sheet.h - 12); c.lineTo(22, sheet.h - 12);
    c.moveTo(sheet.w - 22, sheet.h - 12); c.lineTo(sheet.w - 12, sheet.h - 12); c.lineTo(sheet.w - 12, sheet.h - 22);
    c.stroke();

    const innerW = Math.max(160, headingRight() - sheet.padX);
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
        c.fillText(sheet.subtitle, sheet.padX + innerW, 25);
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
      // Self-explaining On-Paper Scale Legend matching the active scale metric (Frequency / Word Power / Grade / Mastery)!
      const scaleDesc = scaleBy === 'freq'
        ? { head: 'TILE SIZE = REAL-WORLD FREQUENCY', body: '   大 Top 100 Essential (3×)   ·   中 Core 101–400 (2×)   ·   小 Fluent 401–1,000 (1.3×)   ·   細 1,001+ (0.85×)' }
        : scaleBy === 'words'
        ? { head: 'TILE SIZE = COMPOUND WORD LEVERAGE', body: '   大 60+ Words Each (3×)   ·   中 25–59 Words (2×)   ·   小 8–24 Words (1.3×)   ·   細 0–7 Words (0.85×)' }
        : scaleBy === 'srs'
        ? { head: 'TILE SIZE = YOUR STUDY FOCUS', body: '   大 Due / Learning Now (3×)   ·   中 Ready to Unlock Next (2×)   ·   小 Growing / Strong (1.4×)   ·   細 Horizon (0.85×)' }
        : { head: 'TILE SIZE = SCHOOL GRADE PRIORITY', body: '   大 Grade 1–2 (2.6×)   ·   中 Grade 3–6 (1.65×)   ·   小 Secondary Jōyō (1.05×)   ·   細 Pre-1 / 1級 (0.78×)' };
      c.save();
      c.textBaseline = 'middle';
      c.textAlign = 'left';
      c.font = `700 15.5px ${SANS_STACK}`;
      c.fillStyle = colorBy === 'funky' ? '#ffe600' : paper.accentShu;
      c.fillText(scaleDesc.head, sheet.padX, 65);
      const lblW = c.measureText(scaleDesc.head).width;
      c.font = `600 14.5px ${SANS_STACK}`;
      c.fillStyle = colorBy === 'funky' ? 'rgba(255,255,255,0.82)' : paper.inkMid;
      c.fillText(scaleDesc.body, sheet.padX + lblW + 6, 65);

      for (const b of sheet.scaleBands) {
        c.strokeStyle = colorBy === 'funky' ? 'rgba(0,229,255,0.38)' : paper.marginRule;
        c.lineWidth = Math.max(0.9, 1.2 / zoomRef);
        c.beginPath();
        c.moveTo(sheet.padX, b.y + 22);
        c.lineTo(sheet.w - sheet.padX, b.y + 22);
        c.stroke();

        c.fillStyle = colorBy === 'funky' ? '#00e5ff' : paper.ink;
        c.font = `700 15.5px ${MINCHO_STACK}`;
        c.textAlign = 'left';
        c.fillText(b.title, sheet.padX, b.y + 11);

        c.fillStyle = colorBy === 'funky' ? 'rgba(255,255,255,0.75)' : paper.inkMid;
        c.font = `600 13.5px ${SANS_STACK}`;
        c.textAlign = 'right';
        c.fillText(`${b.count.toLocaleString()} kanji`, sheet.w - sheet.padX, b.y + 11);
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
        const lblRight = g.knownCount > 0 ? `${g.knownCount}/${g.count} in Review` : `${g.count}`;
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

  function drawCornerCrops(c, x0, y0, sz, color, z) {
    const leg = Math.max(2.4, sz * 0.18);
    const pad = Math.max(0.6, sz * 0.03);
    const l = x0 + pad;
    const t = y0 + pad;
    const r = x0 + sz - pad;
    const b = y0 + sz - pad;
    c.strokeStyle = color;
    c.lineWidth = Math.max(0.85, 1.15 / z);
    c.beginPath();
    c.moveTo(l, t + leg); c.lineTo(l, t); c.lineTo(l + leg, t);
    c.moveTo(r - leg, t); c.lineTo(r, t); c.lineTo(r, t + leg);
    c.moveTo(l, b - leg); c.lineTo(l, b); c.lineTo(l + leg, b);
    c.moveTo(r - leg, b); c.lineTo(r, b); c.lineTo(r, b - leg);
    c.stroke();
  }

  function drawKentenTriad(c, t, xRight, cy, sz, z, tileStage) {
    if (!t.hasPractice) return;
    const slots = [t.skill.reading, t.skill.strokes, t.skill.writing];
    const labels = ['読', '画', '書'];
    const col = paper.accentTeal;
    c.save();
    if (tileStage >= 3) {
      const gap = sz * 0.088;
      const startY = cy - gap;
      const r = Math.max(2.6 / z, sz * 0.015);
      const lblPx = Math.max(9.5 / z, sz * 0.038);
      c.font = `600 ${lblPx}px ${MINCHO_STACK}`;
      c.textAlign = 'right';
      c.textBaseline = 'middle';
      for (let i = 0; i < 3; i++) {
        const st = slots[i];
        if (!st) continue;
        const py = startY + i * gap;
        c.fillStyle = paper.inkSoft;
        c.fillText(labels[i], xRight - r * 2.1, py);
        c.beginPath();
        c.arc(xRight, py, r, 0, Math.PI * 2);
        if (st === 'unaided') {
          c.fillStyle = col;
          c.fill();
        } else {
          c.strokeStyle = col;
          c.lineWidth = Math.max(1.1 / z, sz * 0.006);
          c.stroke();
        }
      }
    } else {
      const step = Math.max(2.2, sz * 0.14);
      const r = clamp(sz * 0.044, 1.1 / Math.max(0.6, z), sz * 0.056);
      for (let i = 0; i < 3; i++) {
        const st = slots[i];
        if (!st) continue;
        const py = cy + (i - 1) * step;
        c.beginPath();
        c.arc(xRight, py, r, 0, Math.PI * 2);
        if (st === 'unaided') {
          c.fillStyle = col;
          c.fill();
        } else {
          c.strokeStyle = col;
          c.lineWidth = Math.max(0.75, 0.95 / z);
          c.stroke();
        }
      }
    }
    c.restore();
  }

  function makiGoldStyle(status, isDark) {
    if (status === 'paused') {
      return {
        fill: isDark ? 'rgba(160,174,198,0.10)' : 'rgba(120,128,142,0.08)',
        rim: isDark ? 'rgba(160,174,198,0.48)' : 'rgba(120,128,142,0.45)',
        rule: isDark ? '#9aa8bd' : '#7b8494',
        ruleH: 1.4,
      };
    }
    if (status === 'mastered') {
      return {
        fill: isDark ? 'rgba(245,208,112,0.32)' : 'rgba(168,112,14,0.28)',
        rim: isDark ? 'rgba(246,210,114,0.62)' : 'rgba(154,100,12,0.52)',
        rule: isDark ? '#f6d272' : '#8a5808',
        ruleH: 2.5,
      };
    }
    if (status === 'growing') {
      return {
        fill: isDark ? 'rgba(240,200,110,0.22)' : 'rgba(182,128,22,0.20)',
        rim: isDark ? 'rgba(235,185,82,0.42)' : 'rgba(166,114,20,0.36)',
        rule: isDark ? '#ebb952' : '#a37114',
        ruleH: 2.0,
      };
    }
    // learning / due base Maki-e champagne gold
    return {
      fill: isDark ? 'rgba(236,196,104,0.14)' : 'rgba(196,148,46,0.13)',
      rim: isDark ? 'rgba(227,190,104,0.32)' : 'rgba(184,139,46,0.30)',
      rule: isDark ? '#e3be68' : '#b88b2e',
      ruleH: 1.6,
    };
  }

  function drawStaticTiles(c, tileList, semanticStage, visL, visR, visT, visB, applyFocus, skipHover) {
    const isFunky = colorBy === 'funky';
    const paper = tileInk();
    const isMastery = colorBy === 'srs';
    const showMarks = isMastery || showStudyMarks;
    const colored = colorBy !== 'mono' && !isMastery;
    const hasRel = applyFocus && relationLens !== 'none' && relationMap.size > 0;
    const hasSearchPrev = applyFocus && Boolean(searchPreviewSet && searchPreviewSet.size > 0);
    const z = cam.zoom;

    // === ORDER REMIX (Order-Grounded Vivid Mode — zero overlap, zero random tilt, zero anaglyph blur!) ===
    if (isFunky && (semanticStage < 2 || morphing)) {
      // Scale mixes sizes in the same frame. Only small tiles use this
      // compact print. Pass visible cards to the normal detail painter.
      let cards;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      let lastFont = '';

      for (const t of tileList) {
        if (t.a <= 0.02) continue;
        const baseSz = t.size || sheet.cell;
        const halfCheck = baseSz * 0.6;
        if (t.x + halfCheck < visL || t.x - halfCheck > visR || t.y + halfCheck < visT || t.y - halfCheck > visB) continue;

        const tilePx = baseSz * z;
        const tileStage = stageForTilePx(tilePx);
        if (tileStage >= 2) {
          (cards ??= []).push(t);
          continue;
        }

        // Strict order-grounded scale inside cell bounds (ZERO neighbor overlap!)
        const freqScale = t.enrolled ? 0.96 : t.item.freqRank <= 250 ? 0.95 : t.item.freqRank <= 800 ? 0.90 : 0.84;
        const sz = baseSz * freqScale;
        const half = sz * 0.5;
        const x0 = t.x - half;
        const y0 = t.y - half;
        const hit = hasSearchPrev && searchPreviewSet.has(t.char);
        const isSel = hasSearchPrev ? t.char === searchPreviewFocus : applyFocus && t.char === selectedChar;
        const rel = hasRel ? relationMap.get(t.char) : null;
        const col = t.color || '#00e5ff';

        let alpha = t.a;
        if (t.dim) alpha *= 0.14;
        else if (hasSearchPrev && !hit && !isSel) alpha *= 0.18;
        else if (hasRel && !isSel && !hit && !rel) alpha *= 0.22;

        c.globalAlpha = alpha;
        c.fillStyle = isSel ? col : (t.item.freqRank <= 300 || t.enrolled ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.05)');
        roundRectPath(c, x0, y0, sz, sz, sz * 0.14);
        c.fill();

        c.strokeStyle = isSel || hit ? '#ffffff' : col;
        c.lineWidth = Math.max(0.75, (isSel ? 2.2 : (t.item.freqRank <= 300 || t.enrolled ? 1.25 : 0.7)) / z);
        c.stroke();

        const fPx = Math.round(sz * (tileStage === 1 ? 0.54 : 0.68) * 10) / 10;
        const fSpec = `${t.item.freqRank <= 300 || isSel ? 700 : 500} ${fPx}px ${MINCHO_STACK}`;
        if (fSpec !== lastFont) { c.font = fSpec; lastFont = fSpec; }
        c.fillStyle = isSel ? '#0b0520' : (t.item.freqRank <= 300 ? '#ffffff' : col);
        c.fillText(t.char, t.x, tileStage === 1 ? t.y - sz * 0.08 : t.y + sz * 0.02);

        if (tileStage === 1) {
          c.font = `600 ${Math.max(10.5 / z, sz * 0.145)}px ${SANS_STACK}`;
          c.fillStyle = isSel ? '#0b0520' : 'rgba(255,255,255,0.90)';
          c.fillText(fitText(t.item.meaning, sz * 0.88), t.x, y0 + sz - sz * 0.15);
          lastFont = '';
        }

        if (showStudyMarks && !t.dim) {
          if (t.isDue) {
            const st = clamp(sz * 0.17, 3 / z, sz * 0.20);
            c.fillStyle = '#ff4d42';
            c.fillRect(x0 + sz - st - 1.5 / z, y0 + 1.5 / z, st, st);
          } else if (t.enrolled) {
            c.fillStyle = '#f6d272';
            c.fillRect(x0 + sz * 0.12, y0 + sz - Math.max(1.8 / z, sz * 0.07), sz * 0.76, Math.max(1.8 / z, sz * 0.07));
          } else if (t.isFrontier) {
            drawCornerCrops(c, x0, y0, sz, '#4ad8de', z);
          }
        }
      }
      c.globalAlpha = 1;
      if (!cards) return;
      tileList = cards;
    }

    c.textAlign = 'center';
    c.textBaseline = 'middle';

    // Helper for clean measured text fitting (never chops mid-word unnecessarily)
    function fitText(text, maxW) {
      let s = String(text || '');
      if (!s || c.measureText(s).width <= maxW) return s;
      while (s.length > 1 && c.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
      return `${s}…`;
    }

    // Pass A: Tile Backgrounds, Orthogonal 5-Channel Study Marks & Crisp Frames
    for (const t of tileList) {
      if (t.a <= 0.02) continue;
      const sz = t.size || sheet.cell;
      const half = sz * 0.5;
      if (t.x + half < visL || t.x - half > visR || t.y + half < visT || t.y - half > visB) continue;

      const tilePx = sz * z;
      const tileStage = stageForTilePx(tilePx);
      const isSel = applyFocus && t.char === selectedChar;
      const isSearchHit = hasSearchPrev && searchPreviewSet.has(t.char);
      const isSearchTop = hasSearchPrev && t.char === searchPreviewFocus;
      const rel = hasRel ? relationMap.get(t.char) : null;
      const x0 = t.x - half;
      const y0 = t.y - half;

      // Stage 3 Specimen Plates draw their own warm raised card in Pass B
      if (tileStage < 3) {
        if (isSearchTop) {
          c.fillStyle = isFunky ? '#49317d' : paper.accentShu;
          c.fillRect(x0 + 0.3, y0 + 0.3, sz - 0.6, sz - 0.6);
        } else if (isSearchHit) {
          c.fillStyle = hexToRgba(paper.accentShu, paper.dark ? 0.30 : 0.20);
          c.fillRect(x0 + 0.5, y0 + 0.5, sz - 1, sz - 1);
        } else if (isSel && !colored && !isMastery && !(showMarks && t.enrolled)) {
          c.fillStyle = paper.ink;
          c.fillRect(x0 + 0.5, y0 + 0.5, sz - 1, sz - 1);
        } else if (isSel && colored && t.color) {
          c.fillStyle = hexToRgba(t.color, paper.dark ? 0.30 : 0.22);
          c.fillRect(x0 + 0.5, y0 + 0.5, sz - 1, sz - 1);
        } else if (rel) {
          c.fillStyle = hexToRgba(rel.color, paper.dark ? 0.26 : 0.16);
          c.fillRect(x0 + 0.5, y0 + 0.5, sz - 1, sz - 1);
        } else if (showMarks && t.enrolled && !t.dim && (!colored || isMastery)) {
          // CHANNEL 4: Direct Review Enrollment — SOLE owner of Maki-e Gold ground wash!
          const gStyle = makiGoldStyle(t.studyStatus, paper.dark);
          c.fillStyle = gStyle.fill;
          c.fillRect(x0 + 0.5, y0 + 0.5, sz - 1, sz - 1);
        } else if (colored && t.color && !t.dim) {
          c.fillStyle = hexToRgba(t.color, paper.dark ? 0.16 : 0.11);
          c.fillRect(x0 + 0.5, y0 + 0.5, sz - 1, sz - 1);
        }

        // Borders & Orthogonal Study Channels (NEVER mixed or overwritten)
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
        } else if (showMarks && t.enrolled && !t.dim) {
          const gStyle = makiGoldStyle(t.studyStatus, paper.dark);
          c.strokeStyle = gStyle.rim;
          c.lineWidth = Math.max(0.65, 1.0 / z);
          c.strokeRect(x0 + 0.5, y0 + 0.5, sz - 1, sz - 1);
        } else if (tileStage >= 1 && !t.dim) {
          c.strokeStyle = paper.gridLine;
          c.lineWidth = Math.max(0.35, 0.6 / z);
          c.strokeRect(x0 + 0.4, y0 + 0.4, sz - 0.8, sz - 0.8);
        }

        // Orthogonal Marks baked cleanly into tile (at Wall, Gloss, and Cards!)
        if (showMarks && !t.dim) {
          // Channel 4 foot gold rule + Vermilion Shuten (朱点) Due stamp
          if (t.enrolled) {
            const gStyle = makiGoldStyle(t.studyStatus, paper.dark);
            const rh = Math.max(1.3, gStyle.ruleH / Math.sqrt(Math.max(0.6, z)));
            c.fillStyle = gStyle.rule;
            c.fillRect(x0 + 1.2, y0 + sz - rh - 0.5, sz - 2.4, rh);
            if (t.isDue) {
              const st = clamp(sz * 0.17, 3.0 / Math.max(0.7, z), sz * 0.20);
              c.fillStyle = paper.accentShu;
              c.fillRect(x0 + sz - st - 1.2, y0 + 1.2, st, st);
            }
          }
          // Channel 2: Word-Evidence Exposure (non-enrolled) — whisper indigo hairline underline (薄藍)
          if (t.wordSeen) {
            const uw = sz * 0.62;
            const uh = Math.max(1.1, 1.5 / Math.sqrt(Math.max(0.6, z)));
            c.fillStyle = hexToRgba(paper.accentAi, paper.dark ? 0.88 : 0.78);
            c.fillRect(t.x - uw * 0.5, y0 + sz - uh - 1.2, uw, uh);
          }
          // Channel 3: Frontier Suggestion (non-enrolled) — 4 woodblock registration corner crop-marks (0% fill!)
          if (t.isFrontier) {
            drawCornerCrops(c, x0, y0, sz, hexToRgba(paper.accentTeal, paper.dark ? 0.86 : 0.76), z);
          }
          // Channel 5: Local Practice Evidence — vertical right-edge Kenten triad (読 · 画 · 書)
          if (t.hasPractice) {
            drawKentenTriad(c, t, x0 + sz - Math.max(2.6, sz * 0.095), t.y, sz, z, tileStage);
          }
        }
      }
    }

    // Pass B: Crisp Vector Kanji Glyphs & Raised Stage-3 Specimen Plates
    let lastFont = '';
    for (const t of tileList) {
      if (t.a <= 0.02) continue;
      if (skipHover && t.char === hoverChar && stageForTilePx((t.size || sheet.cell) * z) < 2) continue;
      const sz = t.size || sheet.cell;
      const half = sz * 0.5;
      if (t.x + half < visL || t.x - half > visR || t.y + half < visT || t.y - half > visB) continue;

      const tilePx = sz * z;
      const tileStage = stageForTilePx(tilePx);
      const isSel = applyFocus && t.char === selectedChar;
      const isHov = applyFocus && t.char === hoverChar;
      const isSearchHit = hasSearchPrev && searchPreviewSet.has(t.char);
      const isSearchTop = hasSearchPrev && t.char === searchPreviewFocus;
      const rel = hasRel ? relationMap.get(t.char) : null;

      let alpha = t.a;
      if (t.dim) alpha *= 0.14;
      else if (hasSearchPrev && !isSearchHit && !isSearchTop) alpha *= 0.18;
      else if (hasRel && !isSel && !rel) alpha *= 0.22;
      else if (isMastery && !isSel && !rel && !isSearchHit) {
        // Channel 1–4 Sumi no Gosai ink-value hierarchy (Notan depth!)
        if (t.enrolled) alpha *= 1.0;
        else if (t.isFrontier) alpha *= 0.78;
        else if (t.wordSeen || t.hasPractice) alpha *= 0.72;
        else alpha *= 0.32;
      }

      c.globalAlpha = alpha;

      // Subtle Scale-Mode rank/words stamp ONLY when rendered size >= 65 CSS px!
      if (sheetMode === 'scale' && tileStage === 0 && t.scaleBadge && tilePx >= 65) {
        c.save();
        c.font = `700 ${Math.max(10 / z, sz * 0.135)}px ${SANS_STACK}`;
        c.textAlign = 'right';
        c.fillStyle = isSel && !colored && !isMastery ? paper.sheet : paper.inkSoft;
        c.fillText(t.scaleBadge, t.x + half - sz * 0.07, t.y - half + sz * 0.14);
        c.restore();
      }

      if (tileStage === 3) {
        // === STAGE 4 MICROSCOPE / SPECIMEN PLATE (Monotonic 101–175px Hero Kanji · Max 4 Unclipped Groups · >=11.5px Floor!) ===
        const x0 = t.x - half + sz * 0.035;
        const y0 = t.y - half + sz * 0.035;
        const cw = sz * 0.93;
        const plateFill = isFunky
          ? '#120a2c'
          : (paper.dark ? (paper.id === 'sumi' ? '#191d26' : '#152440') : '#fffdf8');

        c.save();
        c.shadowColor = paper.dark ? 'rgba(0,0,0,0.48)' : 'rgba(20,24,36,0.13)';
        c.shadowBlur = 12 / z;
        c.shadowOffsetY = 3 / z;
        c.fillStyle = plateFill;
        roundRectPath(c, x0, y0, cw, cw, sz * 0.045);
        c.fill();
        c.restore();

        // Subtle warm Maki-e Gold wash inside enrolled Specimen Plates (when Study Layer active)
        if (showMarks && t.enrolled && !t.dim) {
          const gStyle = makiGoldStyle(t.studyStatus, paper.dark);
          c.save();
          c.fillStyle = gStyle.fill;
          roundRectPath(c, x0, y0, cw, cw, sz * 0.045);
          c.fill();
          c.fillStyle = gStyle.rule;
          c.fillRect(x0 + cw * 0.03, y0 + cw - Math.max(2.6 / z, sz * 0.014), cw * 0.94, Math.max(2.6 / z, sz * 0.014));
          c.restore();
        }

        // Plate Border: Warm Vermilion border on Selection (NO pitch-black inversion!)
        c.save();
        c.strokeStyle = isSel
          ? paper.accentShu
          : (rel ? rel.color : (showMarks && t.enrolled ? makiGoldStyle(t.studyStatus, paper.dark).rim
            : isFunky && t.color ? t.color : paper.marginRule));
        c.lineWidth = Math.max(0.6 / z, (isSel ? 2.5 : (rel ? 1.8 : 1.0)) / z);
        roundRectPath(c, x0, y0, cw, cw, sz * 0.045);
        c.stroke();

        // Frontier 4-corner woodblock registration crop-marks on plate corners
        if (showMarks && t.isFrontier && !t.enrolled && !t.dim) {
          drawCornerCrops(c, x0, y0, cw, hexToRgba(paper.accentTeal, paper.dark ? 0.85 : 0.72), z);
        }
        // Vermilion Shuten (朱点) Due corner stamp on plate top-right
        if (showMarks && t.isDue && !t.dim) {
          const st = Math.max(9 / z, cw * 0.068);
          c.fillStyle = paper.accentShu;
          roundRectPath(c, x0 + cw - st - cw * 0.035, y0 + cw * 0.035, st, st, st * 0.16);
          c.fill();
        }

        // GROUP 1: Upper-Left Monotonic Shodō Hero Kanji Box (46–48% of card = 108–158 CSS px!)
        const gx0 = x0 + cw * 0.04;
        const gy0 = y0 + cw * 0.055;
        const gBox = cw * 0.465;

        // Subtle 6% opacity screen-space 田 calligraphy guide ONLY on focused/hovered tile!
        if (isSel || isHov) {
          c.strokeStyle = paper.dark ? 'rgba(243,237,224,0.08)' : 'rgba(23,30,41,0.065)';
          c.lineWidth = 0.65 / z;
          c.strokeRect(gx0, gy0, gBox, gBox);
          c.setLineDash([3 / z, 3 / z]);
          c.beginPath();
          c.moveTo(gx0 + gBox * 0.5, gy0); c.lineTo(gx0 + gBox * 0.5, gy0 + gBox);
          c.moveTo(gx0, gy0 + gBox * 0.5); c.lineTo(gx0 + gBox, gy0 + gBox * 0.5);
          c.stroke();
          c.setLineDash([]);
        }

        // Indigo bottom thread under Hero Box for Word-Evidence Exposure (non-enrolled)
        if (showMarks && t.wordSeen && !t.dim) {
          c.fillStyle = hexToRgba(paper.accentAi, paper.dark ? 0.88 : 0.78);
          c.fillRect(gx0 + gBox * 0.12, gy0 + gBox + cw * 0.012, gBox * 0.76, Math.max(1.8 / z, cw * 0.01));
        }

        const heroPx = Math.round(sz * 0.465 * 10) / 10;
        const heroSpec = `${isSel ? 600 : 500} ${heroPx}px ${MINCHO_STACK}`;
        c.font = heroSpec;
        lastFont = heroSpec;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillStyle = isFunky ? '#ffffff' : (colored && t.color ? t.color : paper.ink);
        c.fillText(t.char, gx0 + gBox * 0.5, gy0 + gBox * 0.53);

        // EXTREME FINAL ZOOM (>= 275px) on focused/hovered tile ONLY: inline KanjiVG stroke numbers (1, 2, 3...)!
        if (tilePx >= 275 && (isSel || isHov)) {
          const pts = getStrokeStartPoints(t.char);
          if (!pts && !strokeAtlasRequested) {
            strokeAtlasRequested = true;
            void loadStrokeAtlas().then(() => { if (!paused) scheduleDraw(); });
          } else if (pts && pts.length) {
            const numPx = Math.max(10 / z, gBox * 0.088);
            const padIn = gBox * 0.065;
            const span = gBox - padIn * 2;
            c.font = `700 ${numPx}px ${SANS_STACK}`;
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.lineJoin = 'round';
            c.lineWidth = Math.max(3.0 / z, numPx * 0.30);
            c.strokeStyle = plateFill;
            c.fillStyle = paper.accentShu;
            for (const pt of pts) {
              const kx = clamp(pt.x - 2.6, 5, 104);
              const ky = clamp(pt.y - 2.6, 7, 103);
              const nx = gx0 + padIn + (kx / 109) * span;
              const ny = gy0 + padIn + (ky / 109) * span;
              c.strokeText(String(pt.n), nx, ny);
              c.fillText(String(pt.n), nx, ny);
            }
            lastFont = '';
          }
        }
        c.restore();
        continue;
      }

      // Stages 0, 1, 2 Glyph Fill Color & Monotonic Scaling
      if (isSearchTop) c.fillStyle = '#fbf7ee';
      else if (isSearchHit) c.fillStyle = isFunky ? '#ffffff' : paper.accentShu;
      else if (isSel && !colored && !isMastery && !(showMarks && t.enrolled)) c.fillStyle = paper.sheet;
      else if (rel && !colored) c.fillStyle = rel.color;
      else if (colored && t.color) c.fillStyle = t.color;
      else c.fillStyle = paper.ink;

      const fontRatio = tileStage === 2 ? 0.48 : tileStage === 1 ? 0.56 : (sheetMode === 'scale' ? 0.74 : 0.69);
      const weight = isSel || rel || (showMarks && t.enrolled) || (sheetMode === 'scale' && t.item.kr <= 6) ? 600 : 500;
      const fPx = Math.round(sz * fontRatio * 10) / 10;
      const fontSpec = `${weight} ${fPx}px ${MINCHO_STACK}`;
      if (fontSpec !== lastFont) { c.font = fontSpec; lastFont = fontSpec; }

      const glyphY = tileStage === 2 ? t.y - sz * 0.11 : tileStage === 1 ? t.y - sz * 0.095 : t.y + sz * 0.02;
      c.fillText(t.char, t.x, glyphY);
    }

    // Pass C: Physical-Size Optical Micro-Typography (Stage 1 Gloss -> Stage 2 Cards -> Stage 3 Specimen Plate!)
    if (!morphing && (semanticStage >= 1 || sheetMode === 'scale')) {
      for (const t of tileList) {
        if (t.a <= 0.2 || t.dim) continue;
        const sz = t.size || sheet.cell;
        const half = sz * 0.5;
        if (t.x + half < visL || t.x - half > visR || t.y + half < visT || t.y - half > visB) continue;

        const tilePx = sz * z;
        const tileStage = stageForTilePx(tilePx);
        if (tileStage < 1) continue;
        if (skipHover && t.char === hoverChar && tileStage < 2) continue;

        const isSel = applyFocus && t.char === selectedChar;
        const rel = hasRel ? relationMap.get(t.char) : null;
        let alpha = 0.94;
        if (hasRel && !isSel && !rel) alpha = 0.22;
        else if (isMastery && !isSel && !rel && !t.enrolled && !t.isFrontier && !t.wordSeen && !t.hasPractice) alpha = 0.36;
        c.globalAlpha = alpha;

        if (tileStage === 1) {
          c.textAlign = 'center';
          const glossPx = Math.max(10.5 / z, sz * 0.145);
          c.font = `500 ${glossPx}px ${SANS_STACK}`;
          c.fillStyle = isSel && !colored && !isMastery && !(showMarks && t.enrolled) ? paper.sheet : paper.inkMid;
          c.fillText(fitText(t.item.meaning, sz * 0.88), t.x, t.y + half - sz * 0.16);
        } else if (tileStage === 2) {
          // STAGE 2 CARDS (108–209px): Clean unchopped primary reading (measured via measureText, ZERO .slice(0,5)!)
          const onInv = isSel && !colored && !isMastery && !(showMarks && t.enrolled);
          const badgePx = Math.max(10.5 / z, sz * 0.088);
          c.font = `600 ${badgePx}px ${SANS_STACK}`;
          c.textAlign = 'left';
          c.fillStyle = onInv ? paper.sheet : paper.inkSoft;
          c.fillText(t.item.kk || t.item.gradeMeta.ja, t.x - half + sz * 0.075, t.y - half + sz * 0.115);

          c.textAlign = 'right';
          c.fillText(`${t.item.strokes}画`, t.x + half - sz * 0.075, t.y - half + sz * 0.115);

          c.textAlign = 'center';
          const rdPx = Math.max(12.2 / z, sz * 0.112);
          c.font = `600 ${rdPx}px ${MINCHO_STACK}`;
          c.fillStyle = onInv ? paper.sheet : paper.accentShu;
          const primaryRd = t.item.on[0] || t.item.kun[0] || t.item.reading || '';
          if (primaryRd) c.fillText(fitText(primaryRd, sz * 0.84), t.x, t.y + sz * 0.205);

          const mPx = Math.max(12.2 / z, sz * 0.112);
          c.font = `500 ${mPx}px ${SANS_STACK}`;
          c.fillStyle = onInv ? paper.sheet : paper.inkMid;
          c.fillText(fitText(t.item.meaning, sz * 0.86), t.x, t.y + sz * 0.355);
        } else {
          // STAGE 3 MICROSCOPE SPECIMEN PLATE (>= 210px): Max 4 Unclipped Groups, >= 11.5–12.5 CSS px Floor!
          const it = t.item;
          const x0 = t.x - half + sz * 0.035;
          const y0 = t.y - half + sz * 0.035;
          const cw = sz * 0.93;
          const pad = cw * 0.048;
          const gBox = cw * 0.465;
          const gy0 = y0 + cw * 0.055;
          const rx = x0 + cw * 0.04 + gBox + cw * 0.038;
          const rw = (x0 + cw - pad) - rx;
          const innerW = cw - pad * 2;
          const inkPrimary = isFunky ? '#ffffff' : paper.ink;
          const inkSecondary = isFunky ? 'rgba(255,255,255,0.74)' : paper.inkSoft;
          const inkMid = isFunky ? 'rgba(255,255,255,0.86)' : paper.inkMid;

          // GROUP 2: Upper-Right Compact Metadata (Hanko + strokes + 2 clean unclipped anatomy lines)
          const topY = gy0 + cw * 0.075;
          const sealText = it.kk || it.gradeMeta.ja;
          const sealPx = Math.max(11.5 / z, sz * 0.050);
          c.font = `700 ${sealPx}px ${MINCHO_STACK}`;
          const sw = Math.min(rw * 0.56, Math.max(cw * 0.125, c.measureText(sealText).width + cw * 0.034));
          const sh = Math.max(16 / z, cw * 0.092);
          c.fillStyle = hexToRgba(paper.accentShu, paper.dark ? 0.22 : 0.11);
          c.strokeStyle = paper.accentShu;
          c.lineWidth = Math.max(0.6 / z, 0.9 / z);
          roundRectPath(c, rx, topY - sh * 0.5, sw, sh, cw * 0.016);
          c.fill();
          c.stroke();
          c.textAlign = 'center';
          c.fillStyle = paper.accentShu;
          c.fillText(sealText, rx + sw * 0.5, topY + 0.3 / z);

          // Crisp stroke count beside Hanko (zero truncation!)
          const duePad = showMarks && t.isDue ? cw * 0.075 : 0;
          const rankPx = Math.max(11.5 / z, sz * 0.048);
          c.font = `600 ${rankPx}px ${SANS_STACK}`;
          c.textAlign = 'right';
          c.fillStyle = inkSecondary;
          const statAvail = Math.max(20 / z, rw - sw - cw * 0.025 - duePad);
          const fullStat = it.freqRank <= 2500 ? `#${it.freqRank} · ${it.strokes}画` : `${it.strokes}画`;
          const statStr = c.measureText(fullStat).width <= statAvail ? fullStat : `${it.strokes}画`;
          c.fillText(statStr, x0 + cw - pad - duePad, topY);

          // Anatomy Line 1: Radical (single clean English keyword — zero mid-word slash clip!)
          const kentenPad = showMarks && t.hasPractice ? cw * 0.095 : 0;
          const anatW = Math.max(30 / z, rw - kentenPad);
          const anatPx = Math.max(12.2 / z, sz * 0.053);
          c.textAlign = 'left';
          c.font = `600 ${anatPx}px ${MINCHO_STACK}`;
          c.fillStyle = isFunky ? '#73b0ff' : paper.accentAi;
          const radCleanEn = String(it.radObj.en || it.radObj.jaName || '').split(/[\/,;]/)[0].trim();
          const radLabel = `${it.radObj.displayChar} ${radCleanEn}`.trim();
          c.fillText(fitText(radLabel, anatW), rx, gy0 + cw * 0.23);

          // Anatomy Line 2: Phonetic Sound Core OR Compact Unclipped Structure
          const hasSound = Boolean(it.phoneticCore);
          c.font = `600 ${Math.max(12.0 / z, sz * 0.051)}px ${MINCHO_STACK}`;
          c.fillStyle = hasSound ? paper.accentShu : inkMid;
          const shortShapeMap = { '1': 'L–R', '2': 'Top–Btm', '3': 'Wrap', '4': 'Solid' };
          const secLine = hasSound
            ? `音 ${it.phoneticCore} (${it.phoneticSound.split('・')[0]})`
            : `${it.shapeMeta.mark} ${shortShapeMap[it.shapeId] || it.shapeMeta.short}`;
          c.fillText(fitText(secLine, anatW), rx, gy0 + cw * 0.365);

          // Compact orthogonal study note (or frequency rank when Study Layer is off)
          if (showMarks && (t.enrolled || t.wordSeen)) {
            c.font = `600 ${Math.max(11.0 / z, sz * 0.045)}px ${SANS_STACK}`;
            c.fillStyle = t.enrolled ? (t.isDue ? paper.accentShu : paper.accentGold) : paper.accentAi;
            const note = t.enrolled
              ? (t.isDue ? '朱点 Due Now' : `蒔絵 ${t.item.srsTierMeta?.short || 'In Review'}`)
              : `薄藍 in ${t.item.relatedWords?.strongestWord?.word || 'words'}`;
            c.fillText(fitText(note, anatW), rx, gy0 + cw * 0.475);
          } else if (it.freqRank <= 2500 && statStr === `${it.strokes}画`) {
            c.font = `500 ${Math.max(11.0 / z, sz * 0.044)}px ${SANS_STACK}`;
            c.fillStyle = inkSecondary;
            c.fillText(`Freq #${it.freqRank}`, rx, gy0 + cw * 0.475);
          }

          // Vertical right-edge Kenten triad (読 · 画 · 書) on Specimen Plate when practiced
          if (showMarks && t.hasPractice) {
            drawKentenTriad(c, t, x0 + cw - pad * 0.85, gy0 + cw * 0.33, sz, z, 3);
          }

          // Subtle horizontal blueprint divider
          const divY = gy0 + gBox + cw * 0.05;
          c.strokeStyle = isFunky ? 'rgba(255,255,255,0.16)' : paper.gridLine;
          c.lineWidth = Math.max(0.5 / z, 0.7 / z);
          c.beginPath();
          c.moveTo(x0 + pad, divY);
          c.lineTo(x0 + cw - pad, divY);
          c.stroke();

          // GROUP 3: Lower Bilingual Core — Bold Meaning (16–24px) + Crisp Readings (13–18px)
          c.textAlign = 'left';
          const meanPx = Math.max(15.8 / z, sz * 0.074);
          c.font = `700 ${meanPx}px ${SANS_STACK}`;
          c.fillStyle = inkPrimary;
          c.fillText(fitText(it.meaning, innerW), x0 + pad, divY + cw * 0.105);

          const readPx = Math.max(13.0 / z, sz * 0.060);
          c.font = `600 ${readPx}px ${MINCHO_STACK}`;
          c.fillStyle = paper.accentShu;
          const rParts = [];
          if (it.on.length) rParts.push(it.on.slice(0, 2).join('・'));
          if (it.kun.length) rParts.push(it.kun.slice(0, 2).join('・'));
          const rds = rParts.join('  /  ') || it.reading || '';
          if (rds) c.fillText(fitText(rds, innerW), x0 + pad, divY + cw * 0.215);

          // GROUP 4: 1 High-Contrast Hero Everyday Compound (>= 220px, >= 5.5:1 contrast!)
          if (tilePx >= 220) {
            // A level with no attested example stays empty. Do not borrow
            // the unrestricted search list when that lookup returns null.
            const topWord = specimenExample ? specimenExample(it.char) : dataRef?.getTopWords?.(it.char, 1)?.[0];
            if (topWord) {
              const compY = y0 + cw - cw * 0.075;
              const compPx = Math.max(12.2 / z, sz * 0.054);
              const wordLead = `${topWord.word} ${topWord.reading}`;
              c.font = `700 ${compPx}px ${MINCHO_STACK}`;
              c.fillStyle = inkPrimary;
              const fittedLead = c.measureText(wordLead).width <= innerW ? wordLead : topWord.word;
              const leadW = c.measureText(fittedLead).width;
              if (leadW > innerW) continue;
              c.fillText(fittedLead, x0 + pad, compY);
              const remW = innerW - leadW - cw * 0.025;
              if (remW > 36 / z && topWord.meaning) {
                c.font = `500 ${Math.max(11.8 / z, sz * 0.051)}px ${SANS_STACK}`;
                c.fillStyle = paper.accentTeal;
                c.fillText(fitText(`· ${topWord.meaning}`, remW), x0 + pad + leadW + cw * 0.022, compY);
              }
            }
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

  // Use the actual projected tiles as the start and end of each flight. Never draw
  // an invented link or a home for a glyph outside the current wall.
  function drawElevatedConstellation(c) {
    if (elevProg <= 0.01 || !elevCards.length) return;
    const p = elevProg;
    if (p === 1 && elevatedMode) {
      if (!lift.classList.contains('is-set')) showLift(true);
      return;
    }
    const dark = lift.dataset.dark === 'true';
    const anchor = elevCards[0];
    c.save();
    c.globalAlpha = 0.90 * p;
    c.fillStyle = dark ? '#0a1424' : '#faf5e9';
    c.fillRect(0, 0, vw, vh);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const row of elevCards) {
      const scroll = row.isAnchor ? 0 : elevScrollY;
      const y = row.inkY - scroll;
      if (!row.isAnchor && (y + row.size / 2 < anchor.top || y - row.size / 2 > anchor.bottom)) continue;
      const tile = tileByChar.get(row.char);
      const home = tile && tile.a > 0.2 && tile.ta > 0.2 ? worldToScreen(tile.x, tile.y) : null;
      const startSize = home ? Math.max(1, tile.size * cam.zoom) : row.size;
      const xPos = home ? lerp(home.x, row.inkX, p) : row.inkX;
      const yPos = home ? lerp(home.y, y, p) : y;
      c.globalAlpha = (home ? Math.min(1, p * 3) : p * p) * (row.isAnchor ? 1 : 0.94);
      c.fillStyle = dark ? '#fff6df' : '#152139';
      c.font = '600 ' + lerp(startSize, row.size, p) + 'px ' + MINCHO_STACK;
      c.fillText(row.char, xPos, yPos);
    }
    c.restore();
  }

  function draw() {
    ctx.save();
    ctx.scale(dpr, dpr);

    if (colorBy === 'funky') {
      const bg = ctx.createRadialGradient(vw * 0.35, vh * 0.25, 40, vw * 0.5, vh * 0.5, Math.max(vw, vh) * 0.85);
      bg.addColorStop(0, '#220952');
      bg.addColorStop(0.45, '#0e0726');
      bg.addColorStop(1, '#041226');
      ctx.fillStyle = bg;
    } else {
      ctx.fillStyle = paper.desk;
    }
    ctx.fillRect(0, 0, vw, vh);

    ctx.translate(vw * 0.5, vh * 0.5);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    const z = cam.zoom;
    const visL = cam.x - (vw * 0.5) / z - 60;
    const visR = cam.x + (vw * 0.5) / z + 60;
    const visT = cam.y - (vh * 0.5) / z - 60;
    const visB = cam.y + (vh * 0.5) / z + 60;

    const semanticStage = sheetMode === 'scale' ? 0 : stageForTilePx(sheet.cell * z);
    const hasRel = relationLens !== 'none' && relationMap.size > 0;
    const hasSearchPrev = Boolean(searchPreviewSet && searchPreviewSet.size > 0);
    const hasBeacon = Boolean(beaconChar && performance.now() < beaconUntil && !isReducedMotionPreferred());
    const hasRadar = Boolean(huntRadarChar);
    // Keep sheetCache hot even when selectedChar / beacon / radar is active — overlay only active tiles!
    const canUseCache = !morphing && colorBy !== 'funky' && elevProg < 0.01 && semanticStage === 0 && sheetMode !== 'scale' && z < 1.65 && !hasRel && !hasSearchPrev &&
      (sheetMode !== 'wall' || (dpr * z <= sheetResolution() && headingRight() === sheet.w - sheet.padX));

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
      if (selectedChar) {
        const selTile = tileByChar.get(selectedChar);
        if (selTile && selTile.a > 0.02) {
          drawStaticTiles(ctx, [selTile], 0, visL, visR, visT, visB, true, false);
        }
      }
    } else {
      drawSheetFrame(ctx, z);

      // Whisper-thin arcs ONLY when the user selects the small exact shared-reading lens (<= 14 members)!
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

      drawStaticTiles(ctx, rowsInView(visT, visB), semanticStage, visL, visR, visT, visB, true, true);
      if (elevProg < 0.15) drawRelationCallouts(ctx, z);
    }

    // Warm compass quadrant radar ring for Wall Speed-Hunt Hint (composes cleanly over cache too!)
    if (hasRadar) {
      const rt = tileByChar.get(huntRadarChar);
      if (rt) {
        const still = isReducedMotionPreferred();
        const pulse = still ? 0.5 : 0.5 + 0.5 * Math.sin(performance.now() * 0.005);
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
        if (!still) scheduleDraw();
      }
    }

    // Instant eye-catching beacon ring when locating a kanji from Search (composes cleanly over cache too!)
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

    // Crisp Hover Watchmaker's Loupe (disabled at Cards & Specimen Plate >= 108px where tiles are already large!)
    const hoverTile = hoverChar && elevProg < 0.15 && colorBy !== 'funky' ? tileByChar.get(hoverChar) : null;
    if (hoverTile && hoverTile.a > 0.2 && ((hoverTile.size || sheet.cell) * z) < 108) {
      const t = hoverTile;
      const sz = t.size || sheet.cell;
      const colored = colorBy !== 'mono' && colorBy !== 'srs';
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

      if ((colorBy === 'srs' || showStudyMarks) && t.enrolled) {
        ctx.fillStyle = t.isDue ? paper.accentShu : paper.accentGold;
        ctx.fillRect(bx + 2, by + box - 2.5, box - 4, 2);
      }
    }

    ctx.globalAlpha = 1;
    ctx.restore();

    // Superposed Canvas Layer: Physical Spring-Elevated Floating Constellation!
    if (elevProg > 0.01) {
      ctx.save();
      ctx.scale(dpr, dpr);
      drawElevatedConstellation(ctx);
      ctx.restore();
    }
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
    const colored = colorBy !== 'mono' && colorBy !== 'srs';
    const showMarks = colorBy === 'srs' || showStudyMarks;

    for (const t of visibleTiles) {
      if (t.dim) continue;
      const sz = t.tSize || sheet.cell;
      const dotW = Math.max(1.0, sz * sx);
      const dotH = Math.max(1.0, sz * sy);
      if (t.unseenSrs) bctx.fillStyle = paper.gridLine;
      else if (showMarks && t.isDue) bctx.fillStyle = paper.accentShu;
      else if (showMarks && t.enrolled) bctx.fillStyle = paper.accentGold;
      else if (showMarks && t.wordSeen) bctx.fillStyle = paper.accentAi;
      else if (showMarks && t.isFrontier) bctx.fillStyle = paper.accentTeal;
      else if (colored && t.color) bctx.fillStyle = t.color;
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
    if (t && sheetMode === 'wall' && ((Math.abs(t.tx - cam.tx) + t.tSize / 2) * cam.tZoom > vw / 2 ||
        (Math.abs(t.ty - cam.ty) + t.tSize / 2) * cam.tZoom > vh / 2)) {
      cam.tx = t.tx;
      cam.ty = t.ty;
    } else if (t && cam.zoom > 1.2) {
      cam.tx = lerp(cam.tx, t.tx, 0.5);
      cam.ty = lerp(cam.ty, t.ty, 0.5);
    }
    scheduleDraw();
    return selectedChar;
  }

  return {
    canvas,
    resize,
    setPaused,
    isPaused: () => paused,
    setStudyMarks(on) {
      const next = Boolean(on);
      if (next === showStudyMarks) return;
      showStudyMarks = next;
      invalidateCache();
      scheduleDraw();
    },
    atOpening: () => activeFit()?.reading === true,
    getCamera: (remember = false) => (elevatedMode
      ? { x: cam.tx, y: cam.ty, zoom: cam.tZoom, elevScrollY: canvas.ownerDocument ? liftList.scrollTop : elevScrollY }
      : { x: cam.tx, y: cam.ty, zoom: cam.tZoom, ...(remember ? { address: wallAddress() } : {}) }),
    setCamera(nextCam, smooth = false) {
      if (!nextCam) return;
      if (Number.isFinite(nextCam.zoom)) cam.tZoom = clamp(nextCam.zoom, cam.minZoom, cam.maxZoom);
      // Elevated lists and older snapshots already store their own absolute view.
      const shift = nextCam.address && wallShift(nextCam.address, nextCam.x, nextCam.y, cam.tZoom);
      if (Number.isFinite(nextCam.x)) cam.tx = clamp(nextCam.x + (shift?.x || 0), -140, sheet.w + 140);
      if (Number.isFinite(nextCam.y)) cam.ty = clamp(nextCam.y + (shift?.y || 0), -140, sheet.h + 140);
      if (elevatedMode && Number.isFinite(nextCam.elevScrollY)) {
        elevScrollY = clamp(nextCam.elevScrollY, 0, elevMaxScrollY);
        if (canvas.ownerDocument) liftList.scrollTop = elevScrollY;
      }
      if (!smooth) { cam.x = cam.tx; cam.y = cam.ty; cam.zoom = cam.tZoom; }
      scheduleDraw();
    },
    setLayout,
    fitToScreen,
    zoomBy,
    zoomToKanji,
    frameChars,
    zoomToStage,
    stepSelection,
    focusLift,
    setElevated,
    isElevated: () => elevatedMode,
    setFullscreen(on) {
      fullscreenMode = Boolean(on);
      scheduleDraw();
    },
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
      const changed = selectedChar !== ch;
      selectedChar = ch;
      relationFocusChar = null;
      recomputeRelations();
      if (elevatedMode && changed) layoutElevatedCards();
      scheduleDraw();
    },
    setPaper(paperStock) {
      paper = paperStock;
      if (elevatedMode) lift.dataset.dark = String(Boolean(paper.dark) || colorBy === 'funky');
      relationFocusChar = null;
      recomputeRelations();
      invalidateCache();
      scheduleDraw();
    },
    setRelationLens(lens) {
      relationLens = lens || 'none';
      relationFocusChar = null;
      recomputeRelations();
      if (relationLens === 'none' || !relationMap.size) setElevated(false);
      else if (elevatedMode) layoutElevatedCards();
      scheduleDraw();
    },
    setSearchPreview(chars, focusChar = chars?.[0] ?? null) {
      if (!chars || !chars.length) {
        if (!searchPreviewSet && !searchPreviewFocus) return;
        searchPreviewSet = null;
        searchPreviewFocus = null;
      } else {
        searchPreviewSet = new Set(chars);
        searchPreviewFocus = focusChar;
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
