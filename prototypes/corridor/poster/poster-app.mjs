// BUNKI Interactive Kanji Wall (漢字一覧表) — Spatial Typographic Studio & FSRS-6 Atlas
// Pure monochrome black-on-washi museum print by default.
// Features:
// • 650ms spring-physics FLIP morphing across 9 logical remixes (Grade, Kanken, Radical, Freq, Phonetic, Shape, JLPT, Strokes, SRS)
// • 9 Nippon-mineral-pigment logical color gradations + 4 museum paper stocks
// • 3-stage Semantic Zoom (Whole 2,133-Kanji Wall -> Reading/Meaning -> Full Specimen Cards ON the sheet)
// • Real-time Relational X-Ray (Keisei Sound Cousins, Radical Siblings, Compound Word Partners)
// • Combinable Multi-Filter Chips via BOTH intuitive tabbed menus AND natural typeable search
// • Live KanjiVG brush stroke-order player + Rapid Slice Flash Drill + real Bunki FSRS-6 sync
// • Seamless bridges to Star Sky 6 (宙), Living World, and Bunki full kanji pages!

import {
  buildPosterData,
  PAPER_STOCKS,
  ORDER_MODES,
  COLOR_MODES,
  SCHOOL_GRADES,
  KANKEN_LEVELS,
  JLPT_LEVELS,
  RADICAL_REALMS,
  RADICAL_POSITIONS,
  SKIP_SHAPES,
  SRS_TIERS,
  FREQ_BANDS,
  STROKE_BANDS,
} from './poster-data.mjs';
import { createPosterCanvas } from './poster-canvas.mjs';
import { createStrokeBox } from './poster-strokes.mjs';
import { createPosterGames } from './poster-games.mjs';
import { LwAudio } from '../living-world/lw-foley.mjs';

const HERE = new URL('.', import.meta.url);
const DARK_THEMES = new Set(['yoru', 'rokusho', 'nami', 'hakuu', 'kaku']);
const SEARCH_SVG = `<svg class="kp-search-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;

function ensureCss() {
  const existing = document.querySelector('link[data-poster-css]');
  if (existing) return existing.sheet ? Promise.resolve() : new Promise((ok) => { existing.addEventListener('load', ok, { once: true }); setTimeout(ok, 400); });
  return new Promise((ok) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('poster.css', HERE).href;
    link.dataset.posterCss = '';
    link.addEventListener('load', () => ok(), { once: true });
    link.addEventListener('error', () => ok(), { once: true });
    document.head.append(link);
    setTimeout(ok, 600);
  });
}

let mountedPoster = null;

export async function mountKanjiPoster(host) {
  if (mountedPoster) return mountedPoster;
  await ensureCss();

  const data = buildPosterData(host);
  const audio = new LwAudio();
  audio.init();

  const PAPER_STORAGE_KEY = 'bunki.poster.paper';
  const savedPaper = (() => { try { return localStorage.getItem(PAPER_STORAGE_KEY) || null; } catch { return null; } })();

  const state = {
    open: false,
    orderBy: 'grade',
    colorBy: 'mono',
    sheetMode: 'wall',          // 'wall' | 'grouped' | 'scale'
    filterMode: 'isolate',      // 'isolate' | 'highlight'
    includeBeyondJoyo: false,   // false = 2,136 Jōyō | true = full 5,477 Kanji Kentei!
    paperOverride: savedPaper,  // null (follow Bunki theme) | 'washi' | 'ivory' | 'indigo' | 'sumi'
    relationLens: 'none',       // 'none' (calm default!) | 'words' | 'sound' | 'radical' | 'parts'
    filters: [],
    filter: { type: 'all', value: null, label: '' },
    selectedChar: null,
    filterTab: 'grades',
    radPosFilter: 'all',        // 'all' | 'へん' | 'つくり' | 'かんむり' | 'あし' | 'たれ' | 'にょう' | 'かまえ' | '独立'
    radSortMode: 'freq',        // 'freq' | 'dict' (Kangxi 1画→17画)
    skipDraft: { pat: '', s1: '', s2: '' },
    gatherOpen: false,
    strokeNumbers: false,
    drill: null,
    huntSavedState: null,
  };

  // Eagerly pre-load full 5,477 Kanji Kentei corpus + SKIP + Idioms on idle so frame 0 is already whole!
  setTimeout(() => { void data.enrichCorpora(() => { if (state.open) renderPoster({ animate: false, autoFit: false }); }); }, 450);

  const root = document.createElement('section');
  root.id = 'bunki-poster-root';
  root.className = 'is-hidden';
  root.setAttribute('aria-label', 'Bunki Interactive Kanji Wall');
  root.innerHTML = `
    <header class="kp-head">
      <div class="kp-bar">
        <div class="kp-wing-l">
          <button type="button" class="kp-back" data-act="close" title="Return to Bunki Living Sky (Esc)">
            <span>←</span><span class="kp-back-k" lang="ja">宙</span><span>Sky</span>
          </button>

          <div class="kp-brand">
            <span class="kp-title" lang="ja">漢字一覧表</span>
            <span class="kp-count" data-el="count"></span>
          </div>

          <div class="kp-search-wrap">
            ${SEARCH_SVG}
            <input type="text" class="kp-search" data-el="search"
              placeholder="bun · 1-3-8 · kkld 439 · tehen · sound:青 · kanken 1…"
              autocomplete="off" spellcheck="false" />
            <span class="kp-kbd" data-el="kbd-hint">/</span>
            <button type="button" class="kp-search-clr is-hidden" data-act="clear-search" aria-label="Clear search">×</button>
            <div class="kp-ac is-hidden" data-el="ac"></div>
          </div>
        </div>

        <div class="kp-wing-r">
          <div class="kp-menu-wrap">
            <button type="button" class="kp-btn" data-pop="order">
              <span class="kp-btn-lbl">Order</span>
              <span class="kp-btn-val" data-el="lbl-order">School Grade</span>
              <span>▾</span>
            </button>
            <div class="kp-pop is-hidden" data-el="pop-order"></div>
          </div>

          <div class="kp-menu-wrap">
            <button type="button" class="kp-btn" data-pop="color">
              <span class="kp-btn-lbl">Color</span>
              <span class="kp-btn-val" data-el="lbl-color">Monochrome</span>
              <span>▾</span>
            </button>
            <div class="kp-pop is-hidden" data-el="pop-color"></div>
          </div>

          <div class="kp-menu-wrap">
            <button type="button" class="kp-btn" data-pop="filter" data-el="btn-filter">
              <span>Filter</span><span>▾</span>
            </button>
            <div class="kp-pop kp-pop-wide is-hidden" data-el="pop-filter"></div>
          </div>

          <button type="button" class="kp-btn" data-act="toggle-srs" data-el="btn-srs">Mastery (0)</button>

          <button type="button" class="kp-btn kp-btn-games" data-act="open-games" data-el="btn-games" title="Kyoto Kanji Museum Arcade Games (P)">
            <span lang="ja">遊</span><span>Games</span>
          </button>

          <div class="kp-seg" role="group" aria-label="Poster layout">
            <button type="button" class="kp-seg-btn is-active" data-sheet="wall" title="Pure unbroken uniform broadsheet wall">Wall</button>
            <button type="button" class="kp-seg-btn" data-sheet="grouped" title="Grouped exhibition catalog with headers">Grouped</button>
            <button type="button" class="kp-seg-btn" data-sheet="scale" title="Ordered proportional scale — foundational larger, rare finer">Scale</button>
          </div>

          <button type="button" class="kp-btn" data-act="toggle-ext" data-el="btn-ext" title="Toggle Jōyō (2,136) vs All Kanji Kentei (5,477)">Jōyō 2,136</button>
        </div>
      </div>

      <div class="kp-ribbon is-hidden" data-el="ribbon">
        <div class="kp-chips" data-el="chips"></div>
        <div class="kp-legend" data-el="legend"></div>
      </div>
      <div class="kp-journey is-hidden" data-el="journey"></div>
    </header>

    <div class="kp-body">
      <div class="kp-stage" data-el="stage">
        <div class="kp-empty-overlay is-hidden" data-el="empty">
          <div class="kp-empty-card">
            <div style="font:700 15px/1.2 var(--kp-serif)" data-el="empty-title">No kanji match this combination</div>
            <div style="font-size:12px;color:var(--kp-ink-soft)" data-el="empty-sub"></div>
            <button type="button" class="kp-btn" data-act="clear-filters">Reset filters</button>
          </div>
        </div>

        <div class="kp-hoverbar" data-el="hoverbar" aria-hidden="true">
          <span class="kp-hb-k" data-el="hb-k" lang="ja"></span>
          <div class="kp-hb-main">
            <div class="kp-hb-top">
              <span class="kp-hb-m" data-el="hb-m"></span>
              <span class="kp-hb-r" data-el="hb-r" lang="ja"></span>
            </div>
            <div class="kp-hb-meta" data-el="hb-meta"></div>
          </div>
          <div class="kp-hb-rel is-hidden" data-el="hb-rel"></div>
        </div>

        <div class="kp-relbar is-hidden" data-el="relbar" aria-label="Highlight connections on the wall"></div>
        <div class="kp-gather is-hidden" data-el="gather" aria-label="Gathered connections aligned study plate"></div>

        <div class="kp-drill-card is-hidden" data-el="drill-card">
          <div class="kp-drill-top">
            <span data-el="drill-title">Slice Flash Drill</span>
            <button type="button" class="kp-d-x" style="width:22px;height:22px;font-size:13px" data-act="close-drill" aria-label="Close drill">×</button>
          </div>
          <div class="kp-drill-hero">
            <div class="kp-drill-k" data-el="drill-k" lang="ja"></div>
            <div>
              <div class="kp-drill-q" data-el="drill-q"></div>
              <div class="kp-drill-sub" data-el="drill-sub"></div>
            </div>
          </div>
          <div class="kp-spark-opts" data-el="drill-opts"></div>
          <div class="kp-spark-fb" data-el="drill-fb"></div>
        </div>

        <div class="kp-dock">
          <div class="kp-minimap-wrap" title="Click or drag to pan the whole wall">
            <canvas class="kp-minimap" data-el="minimap"></canvas>
          </div>
          <div class="kp-dock-bar">
            <div class="kp-alt-pills" data-el="alt-pills" title="Optical Semantic Zoom Depth — click to glide straight to any altitude">
              <button type="button" class="kp-alt-btn is-active" data-alt="0">Wall</button>
              <button type="button" class="kp-alt-btn" data-alt="1">Gloss</button>
              <button type="button" class="kp-alt-btn" data-alt="2">Cards</button>
              <button type="button" class="kp-alt-btn" data-alt="3">Microscope</button>
            </div>
            <span class="kp-dock-sep"></span>
            <button type="button" class="kp-dock-btn" data-zoom="fit" title="Fit whole wall (F)">Fit</button>
            <button type="button" class="kp-dock-btn" data-zoom="out" aria-label="Zoom out">−</button>
            <span class="kp-dock-btn" style="cursor:default;min-width:40px;text-align:center" data-el="zoom-pct">100%</span>
            <button type="button" class="kp-dock-btn" data-zoom="in" aria-label="Zoom in">+</button>
            <span class="kp-dock-sep"></span>
            <div class="kp-paper-pills" data-el="paper-dots" title="Broadsheet paper stock"></div>
          </div>
        </div>
      </div>

      <aside class="kp-detail is-hidden" data-el="detail" aria-label="Kanji specimen inspector">
        <div class="kp-d-top">
          <div class="kp-d-hero">
            <div class="kp-stroke-wrap">
              <div class="kp-stroke-box" data-el="stroke-box" title="Click to replay KanjiVG brush stroke order"></div>
              <div class="kp-stroke-ctrls">
                <button type="button" class="kp-stroke-btn" data-act="replay-strokes" title="Quick mini preview">▶</button>
                <button type="button" class="kp-stroke-btn" data-act="toggle-stroke-nums" data-el="btn-snums" title="Show stroke numbers">#</button>
                <button type="button" class="kp-stroke-btn is-brush" data-act="open-brush" title="Open Bunki’s full Wet-Ink Calligraphy Brush Studio">筆</button>
              </div>
            </div>
            <div class="kp-d-meta">
              <div class="kp-d-mean" data-el="d-mean"></div>
              <div class="kp-d-read" data-el="d-read" lang="ja"></div>
              <div class="kp-d-tags" data-el="d-tags"></div>
            </div>
          </div>
          <button type="button" class="kp-d-x" data-act="close-detail" aria-label="Close detail">×</button>
        </div>

        <div class="kp-d-anat" data-el="d-anat"></div>
        <div class="kp-d-relwrap is-hidden" data-el="d-relwrap">
          <div class="kp-sec-title">Highlight on wall</div>
          <div class="kp-d-rels" data-el="d-rels"></div>
        </div>
        <div class="kp-d-lev is-hidden" data-el="d-lev"></div>

        <div class="kp-sec is-hidden" data-el="sec-cousins">
          <div class="kp-sec-title" data-el="cousins-title">Phonetic sound cousins</div>
          <div class="kp-cousins" data-el="d-cousins"></div>
        </div>

        <div class="kp-srs-box" data-el="d-srs-box">
          <div class="kp-srs-head">
            <span data-el="d-srs-lbl">SRS Confidence</span>
            <span data-el="d-srs-pct"></span>
          </div>
          <div class="kp-srs-bar"><div class="kp-srs-fill" data-el="d-srs-fill"></div></div>
          <div class="kp-srs-sub" data-el="d-srs-sub"></div>
        </div>

        <div class="kp-acts">
          <button type="button" class="kp-cta-main" data-act="open-living" data-el="btn-living">Step inside · Living World →</button>
          <button type="button" class="kp-cta-brush" data-act="open-brush" data-el="btn-brush">
            <span lang="ja">筆</span><span>Wet-Ink Brush & Stroke Studio →</span>
          </button>
          <div class="kp-cta-row">
            <button type="button" class="kp-cta-sec" data-act="open-in-sky">宙 Open in Sky</button>
            <button type="button" class="kp-cta-sec" data-act="spark-toggle" data-el="btn-spark">✦ Add / Quiz SRS</button>
          </div>
        </div>

        <div class="kp-spark is-hidden" data-el="spark-box">
          <div class="kp-spark-q" data-el="spark-q"></div>
          <div class="kp-spark-opts" data-el="spark-opts"></div>
          <div class="kp-spark-fb" data-el="spark-fb"></div>
        </div>

        <div class="kp-sec is-hidden" data-el="sec-idioms">
          <div class="kp-sec-title">Four-character idioms (四字熟語)</div>
          <div class="kp-word-list" data-el="d-idioms"></div>
        </div>

        <div class="kp-sec" data-el="sec-words">
          <div class="kp-sec-title">Everyday words with this kanji</div>
          <div class="kp-word-list" data-el="d-words"></div>
        </div>

        <button type="button" class="kp-cta-sec" data-act="open-page" style="width:100%;margin-top:auto">Open full Bunki kanji page ›</button>
      </aside>
    </div>
  `;

  document.body.append(root);
  const el = (n) => root.querySelector(`[data-el="${n}"]`);

  // Initialize Interactive Stroke Order Box
  const strokeBox = createStrokeBox(el('stroke-box'), { showNumbers: false });
  el('stroke-box').addEventListener('click', () => strokeBox.replay());

  // Determine active museum paper stock (follows Bunki's theme unless user clicked a paper swatch)
  function activePaper() {
    if (state.paperOverride) {
      return PAPER_STOCKS.find((p) => p.id === state.paperOverride) || PAPER_STOCKS[0];
    }
    const theme = document.documentElement.getAttribute('data-theme') || 'hokusai';
    return DARK_THEMES.has(theme) ? PAPER_STOCKS[2] : PAPER_STOCKS[0];
  }

  function syncPaperDom() {
    const p = activePaper();
    root.dataset.paper = p.id;
    root.dataset.tone = p.dark ? 'dark' : 'light';
    root.querySelectorAll('.kp-ppill').forEach((d) => d.classList.toggle('is-active', d.dataset.paperId === p.id));
    return p;
  }

  // Build clearly labeled museum paper stock selector in bottom-right dock
  const dotsWrap = el('paper-dots');
  for (const ps of PAPER_STOCKS) {
    const d = document.createElement('button');
    d.type = 'button';
    d.className = 'kp-ppill';
    d.dataset.paperId = ps.id;
    d.title = `${ps.label} (${ps.ja})`;
    d.innerHTML = `<span class="kp-ppill-dot" style="background:${ps.swatch}"></span><span>${ps.label}</span>`;
    d.addEventListener('click', () => {
      state.paperOverride = ps.id;
      try { localStorage.setItem(PAPER_STORAGE_KEY, ps.id); } catch {}
      const p = syncPaperDom();
      canvasEngine.setPaper(p);
      renderPoster({ animate: false });
    });
    dotsWrap.append(d);
  }

  // Mount High-DPI Spatial Broadsheet Canvas Engine
  const canvasEngine = createPosterCanvas(el('stage'), el('minimap'), {
    onHover(it, rel) {
      const bar = el('hoverbar');
      if (!it) { bar.classList.remove('is-on'); return; }
      el('hb-k').textContent = it.char;
      el('hb-m').textContent = it.meaning;
      el('hb-r').textContent = it.reading || '—';
      const partsMeta = [
        `${it.gradeMeta.label} (${it.gradeMeta.ja})`,
        it.kk || it.jlpt,
        `${it.radObj.displayChar} ${it.radObj.jaName || it.radObj.en}`,
        it.phoneticCore ? `音符「${it.phoneticCore}」(${it.phoneticSound})` : '',
        it.freqRank <= 2500 ? `#${it.freqRank}` : '',
        it.srsTierMeta.label,
      ].filter(Boolean);
      el('hb-meta').textContent = partsMeta.join(' · ');

      const relEl = el('hb-rel');
      if (rel?.label) {
        relEl.textContent = `${rel.label}${rel.sub ? ` · ${rel.sub}` : ''}`;
        relEl.style.color = rel.color;
        relEl.classList.remove('is-hidden');
      } else {
        relEl.classList.add('is-hidden');
      }
      bar.classList.add('is-on');
    },
    onSelect(ch) {
      showDetail(ch);
    },
    onGroupClick(spec) {
      addFilter(spec);
    },
    onCamera(z, overflows, stageIdx = 0) {
      el('zoom-pct').textContent = `${Math.round(z * 100)}%`;
      const mWrap = root.querySelector('.kp-minimap-wrap');
      if (mWrap) mWrap.classList.toggle('is-hidden', !overflows);
      root.querySelectorAll('.kp-alt-btn').forEach((b) => {
        b.classList.toggle('is-active', Number(b.dataset.alt) === stageIdx);
      });
    },
  });

  // Mount Kyoto Kanji Museum Arcade Games Studio (4 playable games, zero automatic FSRS spam!)
  const games = createPosterGames({
    root,
    stageEl: el('stage'),
    data,
    audio,
    host,
    canvasEngine,
    setWallForHunt(orderMode) {
      if (!state.huntSavedState) {
        state.huntSavedState = {
          orderBy: state.orderBy,
          sheetMode: state.sheetMode,
          filters: [...state.filters],
          includeBeyondJoyo: state.includeBeyondJoyo,
          selectedChar: state.selectedChar,
          relationLens: state.relationLens,
        };
      }
      state.selectedChar = null;
      state.relationLens = 'none';
      state.gatherOpen = false;
      el('gather').classList.add('is-hidden');
      el('detail').classList.add('is-hidden');
      canvasEngine.setRelationLens('none');
      canvasEngine.setSelected(null);
      renderRelationBar();
      state.includeBeyondJoyo = false;
      state.filters = [];
      syncCompatFilter();
      state.orderBy = orderMode;
      state.sheetMode = 'wall';
      root.querySelectorAll('[data-sheet]').forEach((b) => b.classList.toggle('is-active', b.dataset.sheet === 'wall'));
      renderPoster({ animate: true, autoFit: true });
      requestAnimationFrame(() => canvasEngine.resize());
    },
    restoreWallAfterHunt() {
      const saved = state.huntSavedState;
      state.huntSavedState = null;
      if (!saved) return;
      state.orderBy = saved.orderBy;
      state.sheetMode = saved.sheetMode;
      state.filters = saved.filters;
      state.includeBeyondJoyo = saved.includeBeyondJoyo;
      syncCompatFilter();
      root.querySelectorAll('[data-sheet]').forEach((b) => b.classList.toggle('is-active', b.dataset.sheet === state.sheetMode));
      renderPoster({ animate: true, autoFit: true });
    },
    onInspectKanji(ch) {
      showDetail(ch, { focusCamera: true });
      canvasEngine.pulseBeacon(ch);
    },
  });

  // Direct bridge to Bunki's native living Wet-Ink Calligraphy Brush Studio (corridor.js openStrokePage!)
  async function openBrushStudio(ch) {
    if (!ch) return;
    try {
      const mod = await import('../corridor.js');
      if (typeof mod.openStrokePage === 'function') {
        mod.openStrokePage(ch, { historyEntry: { token: null, sheetScroll: 0, invoker: null } });
      }
    } catch {
      strokeBox.replay();
    }
  }

  function activePool() {
    const kankenBase = data.hasFullKanken ? data.items.filter((x) => x.inWall) : data.items;
    const needsExt = state.includeBeyondJoyo || state.filters.some(
      (f) => (f.type === 'kanken' && (f.value === '1級' || f.value === '準1級')) || (f.type === 'grade' && f.value === 'ext'),
    );
    return needsExt ? kankenBase : kankenBase.filter((x) => x.isJoyo);
  }

  function closeAllPops() {
    root.querySelectorAll('.kp-pop').forEach((p) => p.classList.add('is-hidden'));
  }

  // === POPOVER BUILDERS (Order · Color · Unified Tabbed Filter Studio) ===
  function buildOrderMenu() {
    const pop = el('pop-order');
    pop.innerHTML = `<div class="kp-pop-scroll"></div>`;
    const list = pop.firstElementChild;
    for (const o of ORDER_MODES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `kp-pop-item${state.orderBy === o.id ? ' is-active' : ''}`;
      b.innerHTML = `
        <span class="kp-pop-item-col">
          <span>${o.label}</span>
          <span class="kp-pop-item-sub">${o.desc}</span>
        </span>
        <span class="kp-pop-ja" lang="ja">${o.ja}</span>
      `;
      b.addEventListener('click', () => {
        state.orderBy = o.id;
        closeAllPops();
        renderPoster({ animate: true, autoFit: false });
      });
      list.append(b);
    }
  }

  function buildColorMenu() {
    const pop = el('pop-color');
    pop.innerHTML = `<div class="kp-pop-scroll"></div>`;
    const list = pop.firstElementChild;
    for (const c of COLOR_MODES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `kp-pop-item${state.colorBy === c.id ? ' is-active' : ''}`;
      b.innerHTML = `
        <span class="kp-pop-item-col">
          <span>${c.label}</span>
          <span class="kp-pop-item-sub">${c.desc}</span>
        </span>
        <span class="kp-pop-ja" lang="ja">${c.ja}</span>
      `;
      b.addEventListener('click', () => {
        state.colorBy = c.id;
        closeAllPops();
        renderPoster({ animate: false });
      });
      list.append(b);
    }
  }

  // Miniature SVG icons depicting the 7 classical Japanese Radical Positions (部首の7分類)
  function radPosSvg(id) {
    const map = {
      all: '<rect x="2" y="2" width="12" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/>',
      'へん': '<rect x="2" y="2" width="5" height="12" rx="1" fill="currentColor"/><rect x="8.5" y="2" width="5.5" height="12" rx="1" fill="none" stroke="currentColor" opacity=".4"/>',
      'つくり': '<rect x="2" y="2" width="5.5" height="12" rx="1" fill="none" stroke="currentColor" opacity=".4"/><rect x="9" y="2" width="5" height="12" rx="1" fill="currentColor"/>',
      'かんむり': '<rect x="2" y="2" width="12" height="5" rx="1" fill="currentColor"/><rect x="2" y="8.5" width="12" height="5.5" rx="1" fill="none" stroke="currentColor" opacity=".4"/>',
      'あし': '<rect x="2" y="2" width="12" height="5.5" rx="1" fill="none" stroke="currentColor" opacity=".4"/><rect x="2" y="9" width="12" height="5" rx="1" fill="currentColor"/>',
      'たれ': '<path d="M2 2h12v3.5H5.5V14H2z" fill="currentColor"/><rect x="7" y="7" width="7" height="7" rx="1" fill="none" stroke="currentColor" opacity=".4"/>',
      'にょう': '<path d="M2 2h3.5v8.5H14V14H2z" fill="currentColor"/><rect x="7" y="2" width="7" height="7" rx="1" fill="none" stroke="currentColor" opacity=".4"/>',
      'かまえ': '<path d="M2 2h12v12H2zm2.6 2.6v6.8h6.8V4.6z" fill="currentColor" fill-rule="evenodd"/>',
      '独立': '<rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor"/>',
    };
    return `<svg class="kp-pos-ico" viewBox="0 0 16 16" aria-hidden="true">${map[id] || map.all}</svg>`;
  }

  function skipSvg(id) {
    const map = {
      '1': '<rect x="2" y="2" width="7" height="16" rx="1.5" fill="currentColor" opacity=".88"/><rect x="11" y="2" width="7" height="16" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/>',
      '2': '<rect x="2" y="2" width="16" height="7" rx="1.5" fill="currentColor" opacity=".88"/><rect x="2" y="11" width="16" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/>',
      '3': '<path d="M2 2h16v16H2zm3.4 3.4v9.2h9.2V5.4z" fill="currentColor" fill-rule="evenodd" opacity=".88"/>',
      '4': '<rect x="3" y="3" width="14" height="14" rx="2.5" fill="currentColor" opacity=".82"/><circle cx="10" cy="10" r="2.5" fill="var(--kp-card)"/>',
    };
    return `<svg class="kp-skip-svg" viewBox="0 0 20 20" aria-hidden="true">${map[id] || map['4']}</svg>`;
  }

  function buildFilterMenu(radQuery = '') {
    const pop = el('pop-filter');
    const tabs = [
      { id: 'grades',   label: 'Grades' },
      { id: 'kanken',   label: 'Kanken' },
      { id: 'radicals', label: 'Radicals (7分類)' },
      { id: 'skip',     label: 'SKIP Selector' },
      { id: 'phonetic', label: 'Sound Cores' },
      { id: 'jlpt',     label: 'JLPT' },
      { id: 'srs',      label: 'SRS' },
    ];
    pop.innerHTML = `
      <div class="kp-pop-tabs">
        ${tabs.map((t) => `<button type="button" class="kp-pop-tab${state.filterTab === t.id ? ' is-active' : ''}" data-ftab="${t.id}">${t.label}</button>`).join('')}
      </div>
      <div class="kp-pop-body"></div>
    `;
    pop.querySelectorAll('[data-ftab]').forEach((tb) => {
      tb.addEventListener('click', (ev) => {
        ev.stopPropagation();
        state.filterTab = tb.dataset.ftab;
        buildFilterMenu();
      });
    });

    const body = pop.querySelector('.kp-pop-body');
    const isActiveFilter = (type, value) => state.filters.some((f) => f.type === type && String(f.value) === String(value));

    const kankenBase = data.hasFullKanken ? data.items.filter((x) => x.inWall) : data.items;
    if (state.filterTab === 'grades') {
      const grid = document.createElement('div');
      grid.className = 'kp-pop-grid';
      for (const gm of SCHOOL_GRADES) {
        const cnt = kankenBase.filter((x) => x.gradeId === gm.id).length;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `kp-pop-item${isActiveFilter('grade', gm.id) ? ' is-active' : ''}`;
        b.innerHTML = `<span>${gm.label} · ${gm.ja}</span><span class="kp-pop-cnt">${cnt.toLocaleString()}</span>`;
        b.addEventListener('click', () => {
          if (gm.id === 'ext') state.includeBeyondJoyo = true;
          toggleFilter({ type: 'grade', value: gm.id, label: `${gm.label} (${gm.ja})` });
          closeAllPops();
        });
        grid.append(b);
      }
      body.append(grid);
    } else if (state.filterTab === 'kanken') {
      const grid = document.createElement('div');
      grid.className = 'kp-pop-grid';
      for (const km of KANKEN_LEVELS) {
        const cnt = kankenBase.filter((x) => x.kk === km.id).length;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `kp-pop-item${isActiveFilter('kanken', km.id) ? ' is-active' : ''}`;
        b.innerHTML = `<span>${km.label} (${km.id})</span><span class="kp-pop-cnt">${cnt.toLocaleString()}</span>`;
        b.addEventListener('click', () => {
          if (km.id === '1級' || km.id === '準1級') state.includeBeyondJoyo = true;
          toggleFilter({ type: 'kanken', value: km.id, label: `${km.label} (${km.id})` });
          closeAllPops();
        });
        grid.append(b);
      }
      body.append(grid);
    } else if (state.filterTab === 'radicals') {
      // Official 7 Classical Japanese Radical Positions (偏・旁・冠・脚・垂・繞・構 + 独立) + Dictionary Stroke Sort!
      const posBar = document.createElement('div');
      posBar.className = 'kp-pos-strip';
      const posChoices = [{ id: 'all', kanji: '全', roma: 'All', en: 'All 214' }, ...RADICAL_POSITIONS];
      for (const rp of posChoices) {
        const pb = document.createElement('button');
        pb.type = 'button';
        pb.className = `kp-pos-btn${state.radPosFilter === rp.id ? ' is-active' : ''}`;
        pb.title = rp.desc || 'All 214 Kangxi radicals';
        pb.innerHTML = `${radPosSvg(rp.id)}<span lang="ja">${rp.kanji}</span><span>${rp.roma}</span>`;
        pb.addEventListener('click', (ev) => {
          ev.stopPropagation();
          state.radPosFilter = rp.id;
          buildFilterMenu(input.value);
        });
        posBar.append(pb);
      }

      const activePosMeta = RADICAL_POSITIONS.find((p) => p.id === state.radPosFilter);
      const posInfo = document.createElement('div');
      posInfo.className = 'kp-pos-note';
      if (activePosMeta) {
        const posKanjiCnt = activePool().filter((x) => (x.radObj?.pos || '独立') === activePosMeta.id).length;
        posInfo.innerHTML = `
          <span><b lang="ja">${activePosMeta.kanji} ${activePosMeta.id}</b> (${activePosMeta.en}) — ${activePosMeta.desc}</span>
          <button type="button" class="kp-pos-apply">Filter wall (${posKanjiCnt})</button>
        `;
        posInfo.querySelector('.kp-pos-apply').addEventListener('click', () => {
          toggleFilter({ type: 'radpos', value: activePosMeta.id, label: `${activePosMeta.kanji} ${activePosMeta.id} (${activePosMeta.en})` });
          closeAllPops();
        });
      } else {
        posInfo.innerHTML = `<span>214 Kangxi radicals organized by classical Japanese position (偏・旁・冠・脚・垂・繞・構).</span>`;
      }

      const ctrlRow = document.createElement('div');
      ctrlRow.className = 'kp-rad-ctrl';
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'kp-pop-search';
      input.value = radQuery;
      input.placeholder = 'Search hen/ben names (tehen, sanzui, ninben, 扌, water…)';
      const sortBtn = document.createElement('button');
      sortBtn.type = 'button';
      sortBtn.className = 'kp-rad-sort';
      sortBtn.textContent = state.radSortMode === 'dict' ? '1画→17画' : 'By Count';
      sortBtn.title = 'Toggle between Most-Used order and Classic Dictionary Kangxi 1画→17画 order';
      sortBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        state.radSortMode = state.radSortMode === 'dict' ? 'freq' : 'dict';
        buildFilterMenu(input.value);
      });
      ctrlRow.append(input, sortBtn);

      const list = document.createElement('div');
      list.className = 'kp-pop-scroll';
      list.style.maxHeight = '240px';

      const fillRads = (qStr) => {
        const q = String(qStr || '').trim().toLowerCase();
        let hits = data.radicalList.filter((r) => {
          if (state.radPosFilter !== 'all' && (r.pos || '独立') !== state.radPosFilter) return false;
          if (q && !r.searchBlob.includes(q)) return false;
          return true;
        });
        if (state.radSortMode === 'dict') {
          hits = [...hits].sort((a, b) => a.strokes - b.strokes || a.num - b.num);
        }
        list.innerHTML = '';
        let lastStroke = 0;
        for (const r of hits.slice(0, 120)) {
          if (state.radSortMode === 'dict' && r.strokes !== lastStroke) {
            lastStroke = r.strokes;
            const sep = document.createElement('div');
            sep.className = 'kp-rad-sep';
            sep.textContent = `${r.strokes}画 · ${r.strokes}-Stroke Radicals`;
            list.append(sep);
          }
          const posObj = RADICAL_POSITIONS.find((p) => p.id === r.pos);
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `kp-pop-item${isActiveFilter('radical', r.num) ? ' is-active' : ''}`;
          b.innerHTML = `
            <span class="kp-pop-rad-k" lang="ja">${r.displayChar}</span>
            <span class="kp-pop-item-col">
              <span>${r.jaName || r.jaBase || r.char}${r.romaName ? ` (${r.romaName})` : ''}</span>
              <span class="kp-pop-item-sub">#${r.num} · ${r.strokes}画 · ${posObj ? `${posObj.kanji} ${posObj.roma}` : 'Solo'}${r.en ? ` · ${r.en}` : ''}</span>
            </span>
            <span class="kp-pop-cnt">${state.includeBeyondJoyo ? r.count : r.joyoCount}</span>
          `;
          b.addEventListener('click', () => {
            toggleFilter({ type: 'radical', value: r.num, label: `${r.displayChar} ${r.jaName || r.en}` });
            closeAllPops();
          });
          list.append(b);
        }
      };
      input.addEventListener('input', () => fillRads(input.value));
      fillRads(radQuery);
      body.append(posBar, posInfo, ctrlRow, list);
      requestAnimationFrame(() => input.focus());
    } else if (state.filterTab === 'skip') {
      // === KODANSHA KKLD INTERACTIVE VISUAL 3-PART SKIP SELECTOR ===
      const pool = activePool();
      const d = state.skipDraft;
      const curCode = d.pat ? (d.s1 ? (d.s2 ? `${d.pat}-${d.s1}-${d.s2}` : `${d.pat}-${d.s1}`) : d.pat) : '';
      const previewItems = curCode ? pool.filter((x) => data.matchesSingleFilter(x, { type: 'skip', value: curCode })) : pool;

      const wrap = document.createElement('div');
      wrap.className = 'kp-skip-builder';

      // Step 1: Pattern Geometry (1 ⿰, 2 ⿱, 3 ⿴, 4 ◉)
      const s1Title = document.createElement('div');
      s1Title.className = 'kp-skip-step';
      s1Title.innerHTML = `<span>1. Choose Structure Pattern (Kodansha SKIP)</span>${curCode ? `<button type="button" class="kp-chip-clr" data-sk-clr>Reset</button>` : ''}`;
      const patGrid = document.createElement('div');
      patGrid.className = 'kp-skip-pats';
      for (const sm of SKIP_SHAPES) {
        const cnt = pool.filter((x) => x.shapeId === sm.id).length;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `kp-skip-pat${d.pat === sm.id ? ' is-active' : ''}`;
        b.innerHTML = `${skipSvg(sm.id)}<span class="kp-skip-pnum">${sm.id} · ${sm.short}</span><span class="kp-pop-cnt">${cnt}</span>`;
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          state.skipDraft = d.pat === sm.id ? { pat: '', s1: '', s2: '' } : { pat: sm.id, s1: '', s2: '' };
          buildFilterMenu();
        });
        patGrid.append(b);
      }
      wrap.append(s1Title, patGrid);

      // Step 2: Part 1 Strokes (when pattern selected)
      if (d.pat) {
        const patItems = pool.filter((x) => x.shapeId === d.pat && x.skipParts?.length === 3);
        const s1Counts = new Map();
        for (const it of patItems) s1Counts.set(it.skipParts[1], (s1Counts.get(it.skipParts[1]) || 0) + 1);
        const s1Keys = [...s1Counts.keys()].sort((a, b) => a - b);

        const s2Title = document.createElement('div');
        s2Title.className = 'kp-skip-step';
        s2Title.textContent = d.pat === '1' ? '2. Left Part Strokes' : d.pat === '2' ? '2. Top Part Strokes' : d.pat === '3' ? '2. Outer Enclosure Strokes' : '2. Total Strokes';
        const s1Row = document.createElement('div');
        s1Row.className = 'kp-skip-nums';
        for (const n of s1Keys) {
          const nb = document.createElement('button');
          nb.type = 'button';
          nb.className = `kp-skip-num${String(d.s1) === String(n) ? ' is-active' : ''}`;
          nb.innerHTML = `<b>${n}</b><small>${s1Counts.get(n)}</small>`;
          nb.addEventListener('click', (ev) => {
            ev.stopPropagation();
            state.skipDraft = { pat: d.pat, s1: String(d.s1) === String(n) ? '' : String(n), s2: '' };
            buildFilterMenu();
          });
          s1Row.append(nb);
        }
        wrap.append(s2Title, s1Row);

        // Step 3: Part 2 Strokes (when Part 1 selected)
        if (d.s1) {
          const s2Items = patItems.filter((x) => x.skipParts[1] === Number(d.s1));
          const s2Counts = new Map();
          for (const it of s2Items) s2Counts.set(it.skipParts[2], (s2Counts.get(it.skipParts[2]) || 0) + 1);
          const s2Keys = [...s2Counts.keys()].sort((a, b) => a - b);

          const s3Title = document.createElement('div');
          s3Title.className = 'kp-skip-step';
          s3Title.textContent = d.pat === '1' ? '3. Right Part Strokes' : d.pat === '2' ? '3. Bottom Part Strokes' : d.pat === '3' ? '3. Inside Part Strokes' : '3. Sub-Pattern (1–4)';
          const s2Row = document.createElement('div');
          s2Row.className = 'kp-skip-nums';
          for (const n of s2Keys) {
            const nb = document.createElement('button');
            nb.type = 'button';
            nb.className = `kp-skip-num${String(d.s2) === String(n) ? ' is-active' : ''}`;
            nb.innerHTML = `<b>${n}</b><small>${s2Counts.get(n)}</small>`;
            nb.addEventListener('click', (ev) => {
              ev.stopPropagation();
              state.skipDraft = { pat: d.pat, s1: d.s1, s2: String(d.s2) === String(n) ? '' : String(n) };
              buildFilterMenu();
            });
            s2Row.append(nb);
          }
          wrap.append(s3Title, s2Row);
        }

        // Live Kanji Preview + Apply CTA!
        const prev = document.createElement('div');
        prev.className = 'kp-skip-preview';
        prev.innerHTML = `
          <div class="kp-skip-chars" lang="ja">${previewItems.slice(0, 16).map((x) => `<button type="button" class="kp-skip-ch" data-sk-jump="${x.char}" title="${x.char} (${x.reading}) · ${x.meaning}">${x.char}</button>`).join('')}</div>
          <button type="button" class="kp-cta-main" style="height:32px;font-size:12px" data-sk-apply>Filter Wall to SKIP ${curCode} (${previewItems.length} kanji) →</button>
        `;
        prev.querySelector('[data-sk-apply]').addEventListener('click', () => {
          const sm = SKIP_SHAPES.find((s) => s.id === d.pat);
          addFilter({ type: 'skip', value: curCode, label: `SKIP ${curCode} (${sm?.mark || ''})` });
          closeAllPops();
        });
        prev.querySelectorAll('[data-sk-jump]').forEach((jb) => {
          jb.addEventListener('click', () => {
            closeAllPops();
            showDetail(jb.dataset.skJump, { focusCamera: true });
            canvasEngine.pulseBeacon(jb.dataset.skJump);
          });
        });
        wrap.append(prev);
      }

      wrap.querySelector('[data-sk-clr]')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        state.skipDraft = { pat: '', s1: '', s2: '' };
        buildFilterMenu();
      });
      body.append(wrap);
    } else if (state.filterTab === 'phonetic') {
      const list = document.createElement('div');
      list.className = 'kp-pop-scroll';
      for (const s of data.topPhoneticList.slice(0, 60)) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `kp-pop-item${isActiveFilter('phonetic', s.core) ? ' is-active' : ''}`;
        b.innerHTML = `
          <span class="kp-pop-rad-k" lang="ja">${s.core}</span>
          <span class="kp-pop-item-col">
            <span>音符 ${s.sound} · ${s.reliability}% sound match</span>
            <span class="kp-pop-item-sub">${s.members.slice(0, 8).map((m) => m.char).join(' ')}</span>
          </span>
          <span class="kp-pop-cnt">${s.members.length}</span>
        `;
        b.addEventListener('click', () => {
          toggleFilter({ type: 'phonetic', value: s.core, label: `Sound 「${s.core}」 (${s.sound})` });
          closeAllPops();
        });
        list.append(b);
      }
      body.append(list);
    } else if (state.filterTab === 'jlpt') {
      const grid = document.createElement('div');
      grid.className = 'kp-pop-grid';
      for (const jm of JLPT_LEVELS) {
        const cnt = data.items.filter((x) => x.jlpt === jm.id).length;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `kp-pop-item${isActiveFilter('jlpt', jm.id) ? ' is-active' : ''}`;
        b.innerHTML = `<span>${jm.label} · ${jm.sub}</span><span class="kp-pop-cnt">${cnt}</span>`;
        b.addEventListener('click', () => {
          toggleFilter({ type: 'jlpt', value: jm.id, label: jm.label });
          closeAllPops();
        });
        grid.append(b);
      }
      body.append(grid);
    } else if (state.filterTab === 'srs') {
      const list = document.createElement('div');
      list.className = 'kp-pop-scroll';
      const rows = [
        { id: 'known', label: 'All Kanji Known by SRS', desc: 'Everything currently in your Bunki schedule', cnt: data.srsCounts.known },
        ...SRS_TIERS.map((t) => ({ id: t.id, label: `SRS · ${t.label}`, desc: t.desc, cnt: data.srsCounts[t.id] || 0 })),
      ];
      for (const r of rows) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `kp-pop-item${isActiveFilter('srs', r.id) ? ' is-active' : ''}`;
        b.innerHTML = `
          <span class="kp-pop-item-col"><span>${r.label}</span><span class="kp-pop-item-sub">${r.desc}</span></span>
          <span class="kp-pop-cnt">${r.cnt}</span>
        `;
        b.addEventListener('click', () => {
          state.colorBy = 'srs';
          toggleFilter({ type: 'srs', value: r.id, label: r.label });
          closeAllPops();
        });
        list.append(b);
      }
      body.append(list);
    }
  }

  // === MULTI-FILTER STACK OPERATIONS ===
  function syncCompatFilter() {
    state.filter = state.filters[0] || { type: 'all', value: null, label: '' };
  }

  function addFilter(spec, { replaceSameType = true } = {}) {
    if (!spec || spec.type === 'all') {
      state.filters = [];
    } else {
      if ((spec.type === 'kanken' && (spec.value === '1級' || spec.value === '準1級')) || (spec.type === 'grade' && spec.value === 'ext')) {
        state.includeBeyondJoyo = true;
      }
      if (replaceSameType) {
        state.filters = state.filters.filter((f) => f.type !== spec.type);
      }
      state.filters.push(spec);
    }
    syncCompatFilter();
    renderPoster({ animate: true, autoFit: true });
  }

  function toggleFilter(spec) {
    const idx = state.filters.findIndex((f) => f.type === spec.type && String(f.value) === String(spec.value));
    if (idx >= 0) {
      state.filters.splice(idx, 1);
      syncCompatFilter();
      renderPoster({ animate: true, autoFit: true });
    } else {
      addFilter(spec);
    }
  }

  // Backward-compatible single-filter setter (replaces stack)
  function setFilter(nextFilter) {
    if (!nextFilter || nextFilter.type === 'all') state.filters = [];
    else {
      if ((nextFilter.type === 'kanken' && (nextFilter.value === '1級' || nextFilter.value === '準1級')) || (nextFilter.type === 'grade' && nextFilter.value === 'ext')) {
        state.includeBeyondJoyo = true;
      }
      state.filters = [nextFilter];
    }
    syncCompatFilter();
    renderPoster({ animate: true, autoFit: true });
  }

  function renderRibbon(matched, pool) {
    const ribbon = el('ribbon');
    const chipsBox = el('chips');
    const legBox = el('legend');
    const hasFilters = state.filters.length > 0;
    const hasLegend = state.colorBy !== 'mono';

    ribbon.classList.toggle('is-hidden', !hasFilters && !hasLegend);
    chipsBox.innerHTML = '';
    legBox.innerHTML = '';

    // 1) Multi-filter pills + Isolate/In-Place toggle + Live Slice SRS Progress & Drill launcher!
    if (hasFilters) {
      state.filters.forEach((f, idx) => {
        const chip = document.createElement('span');
        chip.className = 'kp-chip';
        chip.innerHTML = `<span>${f.label}</span><button type="button" aria-label="Remove ${f.label}">×</button>`;
        chip.querySelector('button').addEventListener('click', () => {
          state.filters.splice(idx, 1);
          syncCompatFilter();
          renderPoster({ animate: true, autoFit: true });
        });
        chipsBox.append(chip);
      });

      // Isolate vs In-Place segmented control right next to active filters
      const fseg = document.createElement('div');
      fseg.className = 'kp-seg';
      fseg.innerHTML = `
        <button type="button" class="kp-seg-btn${state.filterMode === 'isolate' ? ' is-active' : ''}" data-fmode="isolate" style="height:24px;padding:0 7px;font-size:10.5px">Isolate</button>
        <button type="button" class="kp-seg-btn${state.filterMode === 'highlight' ? ' is-active' : ''}" data-fmode="highlight" style="height:24px;padding:0 7px;font-size:10.5px">In Place</button>
      `;
      chipsBox.append(fseg);

      // Slice SRS mastery bar + Rapid Drill button!
      if (matched.length > 0) {
        const knownInSlice = matched.filter((x) => x.srsTier !== 'unseen').length;
        const pct = Math.round((knownInSlice / matched.length) * 100);
        const sbar = document.createElement('span');
        sbar.className = 'kp-slice-bar';
        sbar.innerHTML = `
          <span>${knownInSlice}/${matched.length} in SRS (${pct}%)</span>
          <span class="kp-slice-meter"><span class="kp-slice-fill" style="width:${pct}%"></span></span>
        `;
        const drillBtn = document.createElement('button');
        drillBtn.type = 'button';
        drillBtn.className = 'kp-drill-btn';
        drillBtn.textContent = 'Drill Slice ▶';
        drillBtn.title = 'Rapid reading flash drill across these matching kanji';
        drillBtn.addEventListener('click', () => startSliceDrill(matched));
        sbar.append(drillBtn);
        chipsBox.append(sbar);
      }

      if (state.filters.length > 1) {
        const clr = document.createElement('button');
        clr.type = 'button';
        clr.className = 'kp-chip-clr';
        clr.textContent = 'Clear all';
        clr.addEventListener('click', () => setFilter({ type: 'all' }));
        chipsBox.append(clr);
      }
    }

    // 2) Clickable Color Legend Swatches
    if (hasLegend) {
      const dark = activePaper().dark;
      const key = dark ? 'darkColor' : 'color';
      let entries = [];
      if (state.colorBy === 'srs') {
        const poolCounts = { known: 0, due: 0, learning: 0, growing: 0, mastered: 0, frontier: 0, unseen: 0 };
        for (const x of pool) {
          poolCounts[x.srsTier] = (poolCounts[x.srsTier] || 0) + 1;
          if (x.srsTier !== 'unseen' && x.srsTier !== 'frontier') poolCounts.known += 1;
        }
        entries = [
          { type: 'srs', value: 'known', label: `All Known (${poolCounts.known})`, color: dark ? '#f0c86e' : '#1f4b82' },
          ...SRS_TIERS.map((t) => ({ type: 'srs', value: t.id, label: `${t.label} (${poolCounts[t.id] || 0})`, color: t[key] })),
        ];
      } else if (state.colorBy === 'grade') {
        entries = SCHOOL_GRADES.filter((g) => state.includeBeyondJoyo || g.id !== 'ext').map((g) => ({ type: 'grade', value: g.id, label: `${g.short} ${g.ja}`, color: g[key] }));
      } else if (state.colorBy === 'kanken') {
        entries = KANKEN_LEVELS.filter((k) => state.includeBeyondJoyo || (k.id !== '1級' && k.id !== '準1級')).map((k) => ({ type: 'kanken', value: k.id, label: k.id, color: k[key] }));
      } else if (state.colorBy === 'freq') {
        entries = FREQ_BANDS.map((f) => ({ type: 'freq', value: f.id, label: f.short, color: f[key] }));
      } else if (state.colorBy === 'jlpt') {
        entries = JLPT_LEVELS.map((j) => ({ type: 'jlpt', value: j.id, label: j.id, color: j[key] }));
      } else if (state.colorBy === 'realm') {
        entries = RADICAL_REALMS.map((r) => ({ type: 'realm', value: r.id, label: `${r.mark} ${r.name.split(' ')[0]}`, color: r[key] }));
      } else if (state.colorBy === 'shape') {
        entries = SKIP_SHAPES.map((s) => ({ type: 'shape', value: s.id, label: `${s.mark} ${s.short}`, color: s[key] }));
      } else if (state.colorBy === 'strokes') {
        entries = STROKE_BANDS.map((s) => ({ type: 'strokes', value: s.id, label: s.short, color: s[key] }));
      }

      for (const e of entries) {
        const b = document.createElement('button');
        b.type = 'button';
        const isAct = state.filters.some((f) => f.type === e.type && String(f.value) === String(e.value));
        b.className = `kp-leg-btn${isAct ? ' is-active' : ''}`;
        b.innerHTML = `<span class="kp-swatch" style="background:${e.color}"></span><span>${e.label}</span>`;
        b.addEventListener('click', () => toggleFilter({ type: e.type, value: e.value, label: e.label }));
        legBox.append(b);
      }
    }
  }

  // Render Gamified Grade-by-Grade Conquest Journey Strip (visible when Mastery & Frontier color mode is active!)
  function renderMasteryJourney() {
    const box = el('journey');
    const show = state.colorBy === 'srs';
    box.classList.toggle('is-hidden', !show);
    if (!show) return;

    box.innerHTML = '';
    const dark = activePaper().dark;
    const key = dark ? 'darkColor' : 'color';

    // Frontier call-to-action pill (accurate for active scope!)
    const pool = activePool();
    const fCnt = pool.filter((x) => x.srsTier === 'frontier').length;
    const isFrontierAct = state.filters.some((f) => f.type === 'srs' && f.value === 'frontier');
    const fBtn = document.createElement('button');
    fBtn.type = 'button';
    fBtn.className = `kp-j-frontier${isFrontierAct ? ' is-active' : ''}`;
    fBtn.title = 'Show only kanji 1 step away from unlocking via shared sounds, words, or radicals!';
    fBtn.innerHTML = `<span>✦ Frontier</span><span class="kp-j-num">${fCnt} ready</span>`;
    fBtn.addEventListener('click', () => toggleFilter({ type: 'srs', value: 'frontier', label: 'Ready to Unlock (Frontier)' }));
    box.append(fBtn);

    // Grade 1..6 + Secondary + Kanken 1 milestone bars
    for (const gp of (data.gradeProgress || [])) {
      if (gp.id === 'ext' && !state.includeBeyondJoyo) continue;
      const pct = gp.total ? Math.round((gp.known / gp.total) * 100) : 0;
      const isAct = state.filters.some((f) => f.type === 'grade' && f.value === gp.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `kp-j-step${isAct ? ' is-active' : ''}`;
      b.title = `${gp.label}: ${gp.known} / ${gp.total} known (${pct}%) — click to focus`;
      b.innerHTML = `
        <span class="kp-j-head"><span>${gp.ja}</span><span class="kp-j-cnt">${gp.known}/${gp.total}</span></span>
        <span class="kp-j-bar"><span class="kp-j-fill" style="width:${pct}%;background:${gp[key]}"></span></span>
      `;
      b.addEventListener('click', () => toggleFilter({ type: 'grade', value: gp.id, label: `${gp.label} (${gp.ja})` }));
      box.append(b);
    }
  }

  // === 1-CLICK GATHERED CONNECTION STUDY PLATE (Global Wall ↔ Clean Aligned Focused View!) ===
  function closeGatherPlate() {
    state.gatherOpen = false;
    el('gather').classList.add('is-hidden');
    el('gather').innerHTML = '';
    renderRelationBar();
  }

  function renderGatherPlate() {
    const box = el('gather');
    if (!state.gatherOpen || !state.selectedChar || state.relationLens === 'none') {
      box.classList.add('is-hidden');
      box.innerHTML = '';
      return;
    }
    const anchor = data.byChar.get(state.selectedChar);
    if (!anchor) { closeGatherPlate(); return; }

    const entries = canvasEngine.getRelationEntries();
    const coreKey = anchor.phoneticCore || (data.phoneticSeriesMap.has(anchor.char) ? anchor.char : null);
    const soundSeries = coreKey ? data.phoneticSeriesMap.get(coreKey) : null;
    const wordPartners = anchor.inBunki ? (data.getCompoundPartners?.(anchor.char) || []) : [];
    const radCnt = anchor.radNum > 0 ? activePool().filter((x) => x.radNum === anchor.radNum && x.char !== anchor.char).length : 0;
    const partsCnt = anchor.parts.filter((p) => p !== anchor.char && data.byChar.has(p)).length + (anchor.usedAsPartIn?.length || 0);

    const lensTabs = [
      wordPartners.length ? { id: 'words', label: `Words (${wordPartners.length})`, dot: 'var(--kp-gold)' } : null,
      soundSeries ? { id: 'sound', label: `Sound 「${soundSeries.sound}」 (${soundSeries.members.length - 1})`, dot: 'var(--kp-shu)' } : null,
      radCnt > 0 ? { id: 'radical', label: `Radical ${anchor.radObj.displayChar} (${radCnt})`, dot: 'var(--kp-ai)' } : null,
      partsCnt > 0 ? { id: 'parts', label: `Visual Parts (${partsCnt})`, dot: 'var(--kp-teal)' } : null,
    ].filter(Boolean);

    const lensHeadline = state.relationLens === 'words'
      ? `Everyday Compound Words Built with 「${anchor.char}」`
      : state.relationLens === 'sound'
      ? `Verified Keisei Sound Family 「${soundSeries?.core || anchor.char}」 (${soundSeries?.sound || ''})`
      : state.relationLens === 'radical'
      ? `Official Kangxi Radical ${anchor.radObj.displayChar} (${anchor.radObj.jaName || anchor.radObj.en}) Family`
      : `Visual Structural Components & Kanji Built with 「${anchor.char}」`;

    box.classList.remove('is-hidden');
    box.innerHTML = `
      <div class="kp-gt-plate">
        <div class="kp-gt-head">
          <button type="button" class="kp-gt-back" data-gt="close" title="Return to full global wall (Esc / G)">
            <span>←</span><span>Return to Wall ⤢</span>
          </button>
          <div class="kp-gt-tabs">
            ${lensTabs.map((t) => `
              <button type="button" class="kp-rel-btn${state.relationLens === t.id ? ' is-active' : ''}" data-gt-lens="${t.id}">
                <span class="kp-x-dot" style="background:${t.dot}"></span><span>${t.label}</span>
              </button>
            `).join('')}
          </div>
          ${(state.relationLens === 'sound' && soundSeries) || state.relationLens === 'radical' ? `
            <button type="button" class="kp-btn" data-gt="filter-wall">Isolate on Wall →</button>
          ` : ''}
        </div>

        <div class="kp-gt-anchor">
          <div class="kp-gt-ak" lang="ja">${anchor.char}</div>
          <div class="kp-gt-ainfo">
            <div class="kp-gt-eyebrow">${lensHeadline}</div>
            <div class="kp-gt-amean">${anchor.meaning} <span class="kp-gt-ard" lang="ja">${[...new Set([anchor.on[0], anchor.kun[0]].filter(Boolean))].join(' · ')}</span></div>
            <div class="kp-gt-ameta">
              ${anchor.gradeMeta.label} (${anchor.gradeMeta.ja})
              ${anchor.kk ? ` · Kanken ${anchor.kk}` : ''}
              · 部首 ${anchor.radObj.displayChar} (${anchor.radObj.jaName || anchor.radObj.en})
              ${anchor.skipCode ? ` · SKIP ${anchor.skipCode}` : ''}
              ${anchor.kkld ? ` · KKLD #${anchor.kkld}` : ''}
            </div>
          </div>
        </div>

        <div class="kp-gt-grid">
          ${entries.slice(0, 48).map((e) => {
            const it = e.item;
            const pillTop = e.kind === 'word'
              ? `<span class="kp-gt-word" style="color:${e.color}" lang="ja">${e.label}</span><span class="kp-gt-wrd" lang="ja">${e.reading}</span>`
              : e.kind === 'sound'
              ? `<span class="kp-gt-word" style="color:${e.color}" lang="ja">${e.label}</span><span class="kp-gt-wrd">shared On’yomi</span>`
              : e.label
              ? `<span class="kp-gt-word" style="color:${e.color}">${e.label}</span>`
              : `<span class="kp-gt-word" style="color:${e.color}" lang="ja">${it.reading || '—'}</span>`;
            const gloss = e.kind === 'word' ? (e.sub || it.meaning) : it.meaning;
            return `
              <button type="button" class="kp-gt-card" data-gt-pick="${it.char}" style="--gt-col:${e.color}">
                <div class="kp-gt-ck" lang="ja">${it.char}</div>
                <div class="kp-gt-cbody">
                  <div class="kp-gt-ctop">${pillTop}</div>
                  <div class="kp-gt-cmean">${gloss}</div>
                  <div class="kp-gt-cmeta">
                    <span>${it.gradeMeta.ja}${it.kk ? ` · ${it.kk}` : ''}</span>
                    <span>${it.strokes}画 · ${it.radObj.displayChar}</span>
                  </div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;

    box.querySelector('[data-gt="close"]').addEventListener('click', closeGatherPlate);
    box.querySelector('[data-gt="filter-wall"]')?.addEventListener('click', () => {
      closeGatherPlate();
      if (state.relationLens === 'sound' && soundSeries) {
        addFilter({ type: 'phonetic', value: soundSeries.core, label: `Sound 「${soundSeries.core}」 (${soundSeries.sound})` });
      } else if (state.relationLens === 'radical') {
        addFilter({ type: 'radical', value: anchor.radNum, label: `${anchor.radObj.displayChar} ${anchor.radObj.jaName || anchor.radObj.en}` });
      }
    });
    box.querySelectorAll('[data-gt-lens]').forEach((lb) => {
      lb.addEventListener('click', () => {
        state.relationLens = lb.dataset.gtLens;
        canvasEngine.setRelationLens(state.relationLens);
        renderRelationBar();
        renderGatherPlate();
      });
    });
    box.querySelectorAll('[data-gt-pick]').forEach((cb) => {
      cb.addEventListener('click', () => {
        const nextCh = cb.dataset.gtPick;
        showDetail(nextCh, { focusCamera: false });
        const nextEntries = canvasEngine.getRelationEntries();
        if (nextEntries.length) renderGatherPlate();
        else closeGatherPlate();
      });
    });
  }

  // Render Explicit, Self-Explaining Connection Lens Buttons BOTH inside the right Inspector AND along the bottom!
  function renderRelationBar() {
    const bar = el('relbar');
    const dWrap = el('d-relwrap');
    const dRels = el('d-rels');
    if (!state.selectedChar) {
      bar.classList.add('is-hidden');
      bar.innerHTML = '';
      dWrap?.classList.add('is-hidden');
      if (dRels) dRels.innerHTML = '';
      return;
    }
    const it = data.byChar.get(state.selectedChar);
    if (!it) { bar.classList.add('is-hidden'); dWrap?.classList.add('is-hidden'); return; }

    const wordPartners = it.inBunki ? (data.getCompoundPartners?.(it.char) || []) : [];
    const coreKey = it.phoneticCore || (data.phoneticSeriesMap.has(it.char) ? it.char : null);
    const soundSeries = coreKey ? data.phoneticSeriesMap.get(coreKey) : null;
    const radCnt = it.radNum > 0 ? activePool().filter((x) => x.radNum === it.radNum && x.char !== it.char).length : 0;
    const partsCnt = it.parts.filter((p) => p !== it.char && data.byChar.has(p)).length + (it.usedAsPartIn?.length || 0);

    if (state.relationLens === 'sound' && !soundSeries) {
      state.relationLens = 'none';
      canvasEngine.setRelationLens('none');
    }

    const opts = [
      { id: 'none',    label: 'Clean' },
      wordPartners.length ? { id: 'words', label: `Words (${wordPartners.length})`, dot: 'var(--kp-gold)' } : null,
      soundSeries ? { id: 'sound', label: `Sound 「${soundSeries.sound}」 (${soundSeries.members.length - 1})`, dot: 'var(--kp-shu)' } : null,
      radCnt > 0 ? { id: 'radical', label: `Radical ${it.radObj.displayChar} (${radCnt})`, dot: 'var(--kp-ai)' } : null,
      partsCnt > 0 ? { id: 'parts', label: `Visual Parts (${partsCnt})`, dot: 'var(--kp-teal)' } : null,
    ].filter(Boolean);

    const activeRelCount = state.relationLens !== 'none' ? canvasEngine.getRelationCount() : 0;

    const makeButtons = (target) => {
      for (const o of opts) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `kp-rel-btn${state.relationLens === o.id ? ' is-active' : ''}`;
        b.dataset.relLens = o.id;
        b.innerHTML = `${o.dot ? `<span class="kp-x-dot" style="background:${o.dot}"></span>` : ''}<span>${o.label}</span>`;
        b.addEventListener('click', () => {
          state.relationLens = (state.relationLens === o.id && o.id !== 'none') ? 'none' : o.id;
          canvasEngine.setRelationLens(state.relationLens);
          if (state.relationLens !== 'none') {
            // Auto-frame ALL highlighted kanji smoothly on screen so NONE are off-screen!
            const relChars = canvasEngine.getRelationEntries().map((e) => e.char);
            if (relChars.length) canvasEngine.frameChars([it.char, ...relChars], true);
          } else if (state.gatherOpen) {
            closeGatherPlate();
          }
          renderRelationBar();
          if (state.gatherOpen) renderGatherPlate();
        });
        target.append(b);
      }

      if (activeRelCount > 0) {
        const gBtn = document.createElement('button');
        gBtn.type = 'button';
        gBtn.className = `kp-rel-btn kp-gather-btn${state.gatherOpen ? ' is-active' : ''}`;
        gBtn.dataset.actGather = '1';
        gBtn.title = state.gatherOpen ? 'Return to global Kanji Wall (G)' : 'Pull all connected kanji together into one clean aligned page (G)';
        gBtn.innerHTML = state.gatherOpen
          ? `<span>⤢ Back to Wall</span>`
          : `<span>⤡ Gather (${activeRelCount + 1})</span>`;
        gBtn.addEventListener('click', () => {
          state.gatherOpen = !state.gatherOpen;
          renderGatherPlate();
          renderRelationBar();
        });
        target.append(gBtn);
      }
    };

    bar.innerHTML = `<span class="kp-rel-lbl">Highlight for <b lang="ja">${it.char}</b>:</span>`;
    makeButtons(bar);
    // Keep the bottom stage spotless when the right Inspector is already showing the full Highlight controls!
    const detailVisible = !el('detail').classList.contains('is-hidden');
    bar.classList.toggle('is-hidden', detailVisible);

    if (dWrap && dRels) {
      dRels.innerHTML = '';
      makeButtons(dRels);
      dWrap.classList.remove('is-hidden');
    }
  }

  // === MAIN RENDER ORCHESTRATOR ===
  function renderPoster({ animate = false, autoFit = false } = {}) {
    const paper = syncPaperDom();
    data.srsCounts = data.syncSrs();

    const pool = activePool();
    const hasFilter = state.filters.length > 0;
    const matched = hasFilter ? pool.filter((x) => data.matchesFilters(x, state.filters)) : pool;
    const renderList = (hasFilter && state.filterMode === 'isolate') ? matched : pool;
    const matchSet = hasFilter ? new Set(matched.map((x) => x.char)) : null;

    el('count').textContent = hasFilter
      ? `${matched.length.toLocaleString()} / ${pool.length.toLocaleString()}`
      : `${pool.length.toLocaleString()} kanji`;

    const ordMeta = ORDER_MODES.find((o) => o.id === state.orderBy) || ORDER_MODES[0];
    const colMeta = COLOR_MODES.find((c) => c.id === state.colorBy) || COLOR_MODES[0];
    const compactHdr = window.innerWidth <= 1820;
    const SHORT_ORD = { grade: 'Grade', dict: 'Dict 部首', kkld: 'KKLD', kanken: 'Kanken', radical: 'Radicals', freq: 'Freq', phonetic: 'Sound', shape: 'Shape', jlpt: 'JLPT', strokes: 'Strokes', srs: 'Mastery' };
    const SHORT_COL = { mono: 'Mono', srs: 'Mastery', grade: 'Grade', kanken: 'Kanken', freq: 'Freq', jlpt: 'JLPT', realm: 'Realm', shape: 'Shape', strokes: 'Strokes' };
    el('lbl-order').textContent = compactHdr ? (SHORT_ORD[ordMeta.id] || ordMeta.label) : ordMeta.label;
    el('lbl-color').textContent = compactHdr ? (SHORT_COL[colMeta.id] || colMeta.label) : colMeta.label.replace(' Ink', '');

    const srsBtn = el('btn-srs');
    srsBtn.textContent = compactHdr ? `SRS (${data.srsCounts.known})` : `Mastery (${data.srsCounts.known})`;
    srsBtn.classList.toggle('is-srs-on', state.colorBy === 'srs' || state.filters.some((f) => f.type === 'srs'));

    const extBtn = el('btn-ext');
    extBtn.textContent = state.includeBeyondJoyo
      ? (window.innerWidth <= 1480 ? `All 5,477` : `All ${(data.kankenTotalCount || data.totalCount).toLocaleString()}`)
      : (window.innerWidth <= 1480 ? `Jōyō` : `Jōyō ${data.joyoCount.toLocaleString()}`);
    extBtn.classList.toggle('is-active', state.includeBeyondJoyo);

    const filterBtn = el('btn-filter');
    filterBtn.classList.toggle('is-active', hasFilter);
    filterBtn.innerHTML = hasFilter ? `<span>Filter (${state.filters.length})</span><span>▾</span>` : `<span>Filter</span><span>▾</span>`;

    renderRibbon(matched, pool);
    renderMasteryJourney();

    // Empty state check
    const emptyEl = el('empty');
    if (!renderList.length) {
      emptyEl.classList.remove('is-hidden');
      el('empty-sub').textContent = state.filters.some((f) => f.type === 'srs')
        ? 'Open any kanji and tap “Add / Quiz SRS” or save words in Bunki to see them illuminate here.'
        : 'Try removing one of your stacked filters to widen the broadsheet.';
    } else {
      emptyEl.classList.add('is-hidden');
    }

    const groups = data.groupItems(renderList, state.orderBy);
    const titleJa = hasFilter
      ? `漢字一覧表 · ${state.filters.map((f) => f.label).join(' × ')}`
      : (state.includeBeyondJoyo ? '全漢字一覧表（漢検10級〜1級 · 全5,477字）' : '常用漢字一覧表');
    const modeTag = state.sheetMode === 'scale' ? `SCALE · ${ordMeta.label.toUpperCase()}` : ordMeta.label.toUpperCase();
    const subtitle = `${renderList.length.toLocaleString()} KANJI · ${modeTag} · ${colMeta.label.toUpperCase()}`;

    canvasEngine.setLayout({
      data,
      groups,
      matchSet,
      colorMode: state.colorBy,
      mode: state.sheetMode,
      paperStock: paper,
      titleJa,
      subtitle,
      animate,
      autoFit,
    });
  }

  // === MUSEUM SPECIMEN INSPECTOR (Right Slide-Over Drawer) ===
  function showDetail(ch, { focusCamera = false } = {}) {
    const it = data.byChar.get(ch);
    if (!it) return;
    state.selectedChar = ch;
    canvasEngine.setSelected(ch);
    if (focusCamera) canvasEngine.zoomToKanji(ch, 2.5);

    const det = el('detail');
    const wasHidden = det.classList.contains('is-hidden');
    det.classList.remove('is-hidden');
    el('spark-box').classList.add('is-hidden');

    if (wasHidden) {
      // Resize canvas cleanly when side drawer opens!
      requestAnimationFrame(() => canvasEngine.resize());
    }

    // Load interactive KanjiVG stroke order SVG (gracefully hides stroke controls for rare Kanken 1 kanji outside KanjiVG 2,136!)
    const strokeCtrls = root.querySelector('.kp-stroke-ctrls');
    void strokeBox.setKanji(it.char, false).then(() => {
      if (state.selectedChar === it.char && strokeCtrls) {
        strokeCtrls.style.visibility = strokeBox.hasStrokes(it.char) ? 'visible' : 'hidden';
      }
    });

    el('d-mean').textContent = it.meaning;
    const rds = [];
    if (it.on.length) rds.push(it.on.slice(0, 3).join('・'));
    if (it.kun.length) rds.push(it.kun.slice(0, 2).join('・'));
    el('d-read').textContent = rds.join('  /  ') || '—';

    el('d-tags').innerHTML = `
      <span class="kp-tag">${it.gradeMeta.label} (${it.gradeMeta.ja})</span>
      ${it.kk ? `<span class="kp-tag">Kanken ${it.kk}</span>` : ''}
      <span class="kp-tag">${it.jlpt}</span>
      <span class="kp-tag">${it.strokes}画</span>
      ${it.freqRank <= 2500 ? `<span class="kp-tag">Freq #${it.freqRank}</span>` : ''}
      ${it.skipCode ? `<span class="kp-tag">SKIP ${it.skipCode}</span>` : `<span class="kp-tag">${it.shapeMeta.mark} ${it.shapeMeta.short}</span>`}
      ${it.kkld ? `<span class="kp-tag">KKLD #${it.kkld}</span>` : ''}
    `;

    // Keisei Structural Anatomy: Radical (Semantic) + Phonetic Sound Core (Keisei) + Parts
    const anat = el('d-anat');
    anat.innerHTML = '';
    const r = it.radObj;
    const radBtn = document.createElement('button');
    radBtn.type = 'button';
    radBtn.className = 'kp-chip-btn';
    radBtn.title = `Filter wall to radical ${r.displayChar}`;
    radBtn.innerHTML = `<span class="kp-chip-k" lang="ja">${r.displayChar}</span><span>部首 ${r.jaName || r.jaBase || r.char}${r.en ? ` · ${r.en}` : ''}</span>`;
    radBtn.addEventListener('click', () => addFilter({ type: 'radical', value: r.num, label: `${r.displayChar} ${r.jaName || r.en}` }));
    anat.append(radBtn);

    const coreKey = it.phoneticCore || (data.phoneticSeriesMap.has(it.char) ? it.char : null);
    if (coreKey) {
      const s = data.phoneticSeriesMap.get(coreKey);
      if (s) {
        const sBtn = document.createElement('button');
        sBtn.type = 'button';
        sBtn.className = 'kp-chip-btn is-sound';
        sBtn.title = `Filter wall to Keisei phonetic family 「${s.core}」`;
        sBtn.innerHTML = `<span class="kp-chip-k" lang="ja">${s.core}</span><span>音符 ${s.sound} · ${s.reliability}% sound</span>`;
        sBtn.addEventListener('click', () => addFilter({ type: 'phonetic', value: s.core, label: `Sound 「${s.core}」 (${s.sound})` }));
        anat.append(sBtn);
      }
    }

    for (const p of it.parts.slice(0, 4)) {
      if (p === r.char || p === r.variant || p === coreKey) continue;
      const pBtn = document.createElement('button');
      pBtn.type = 'button';
      pBtn.className = 'kp-chip-btn';
      pBtn.title = `Filter wall to kanji containing 「${p}」`;
      pBtn.innerHTML = `<span class="kp-chip-k" lang="ja">${p}</span><span>part</span>`;
      pBtn.addEventListener('click', () => addFilter({ type: 'part', value: p, label: `Part 「${p}」` }));
      anat.append(pBtn);
    }

    // Phonetic Sound Cousins Strip (click any cousin to fly directly to it on the wall!)
    const secCousins = el('sec-cousins');
    const cBox = el('d-cousins');
    cBox.innerHTML = '';
    const series = coreKey ? data.phoneticSeriesMap.get(coreKey) : null;
    if (series && series.members.length >= 2) {
      el('cousins-title').textContent = `Sound family 「${series.core}」 · ${series.sound} (${series.members.length} kanji)`;
      for (const m of series.members.slice(0, 14)) {
        const cb = document.createElement('button');
        cb.type = 'button';
        cb.className = `kp-cousin-btn${m.char === it.char ? ' is-cur' : ''}`;
        cb.lang = 'ja';
        cb.textContent = m.char;
        cb.title = `${m.char} (${m.reading}) — ${m.meaning}`;
        cb.addEventListener('click', () => showDetail(m.char, { focusCamera: true }));
        cBox.append(cb);
      }
      secCousins.classList.remove('is-hidden');
    } else {
      secCousins.classList.add('is-hidden');
    }

    // Compounding Leverage Summary (shows exact compounding value of learning this kanji!)
    const levBox = el('d-lev');
    const levBits = [];
    const soundSeriesForLev = coreKey ? data.phoneticSeriesMap.get(coreKey) : null;
    if (soundSeriesForLev) levBits.push(`${soundSeriesForLev.members.length - 1} verified 「${soundSeriesForLev.sound}」 sound cousins`);
    if (it.wordCount > 0) levBits.push(`${it.wordCount} everyday words`);
    if (it.usedAsPartIn?.length > 0) levBits.push(`building block in ${it.usedAsPartIn.length} kanji`);
    if (levBits.length) {
      levBox.innerHTML = `<span class="kp-lev-k">Compounding leverage:</span> ${levBits.join(' · ')}`;
      levBox.classList.remove('is-hidden');
    } else {
      levBox.classList.add('is-hidden');
    }

    // Update explicit floating Connection Lens bar at bottom of broadsheet!
    renderRelationBar();

    // Live FSRS-6 Confidence Meter
    const dark = activePaper().dark;
    const sCol = it.srsTierMeta[dark ? 'darkColor' : 'color'];
    el('d-srs-lbl').textContent = `Mastery · ${it.srsTierMeta.label}`;
    el('d-srs-pct').textContent = it.srsTier === 'unseen' ? 'Unexplored' : it.srsTier === 'frontier' ? 'Ready' : `${it.srsScore}%`;
    el('d-srs-pct').style.color = sCol;
    el('d-srs-fill').style.width = `${it.srsTier === 'frontier' ? 14 : it.srsScore}%`;
    el('d-srs-fill').style.background = sCol;
    el('d-srs-sub').textContent = it.srsDetail;

    el('btn-living').textContent = it.isFlagship
      ? `Step inside · Living Scene (${it.flagshipWord}) →`
      : `Step inside · 3D Craft World →`;
    el('btn-spark').textContent = it.srsTier === 'unseen' ? '✦ Add & Quiz SRS' : '✦ Quick SRS Quiz';
    const skyBtn = root.querySelector('[data-act="open-in-sky"]');
    const pageBtn = root.querySelector('[data-act="open-page"]');
    if (skyBtn) {
      skyBtn.disabled = !it.inBunki;
      skyBtn.style.opacity = it.inBunki ? '' : '0.45';
      skyBtn.title = it.inBunki ? 'Fly to this kanji in Bunki Living Sky' : 'Extended Kanji Kentei archive entry (outside Sky 2,136)';
    }
    if (pageBtn) {
      pageBtn.classList.toggle('is-hidden', !it.inBunki);
    }

    // Four-Character Idioms (from share_alike/idioms.json!)
    const idSec = el('sec-idioms');
    const idBox = el('d-idioms');
    idBox.innerHTML = '';
    if (it.idioms && it.idioms.length) {
      for (const idm of it.idioms) {
        const ib = document.createElement('div');
        ib.className = 'kp-word-btn';
        ib.style.cursor = 'default';
        ib.innerHTML = `<span><span class="kp-w-ja" lang="ja">${idm.word}</span><span class="kp-w-rd" lang="ja">${idm.reading}</span></span><span class="kp-w-en">${idm.meaning}</span>`;
        idBox.append(ib);
      }
      idSec.classList.remove('is-hidden');
    } else {
      idSec.classList.add('is-hidden');
    }

    // Everyday words
    const wList = host.getWordsForKanji?.(it.char, 5) || [];
    const wBox = el('d-words');
    wBox.innerHTML = '';
    el('sec-words').classList.toggle('is-hidden', wList.length === 0);
    for (const w of wList) {
      const wb = document.createElement('button');
      wb.type = 'button';
      wb.className = 'kp-word-btn';
      wb.innerHTML = `<span><span class="kp-w-ja" lang="ja">${w.word}</span><span class="kp-w-rd" lang="ja">${w.reading}</span></span><span class="kp-w-en">${w.meaning}</span>`;
      wb.addEventListener('click', () => {
        close();
        host.openEntry?.('word', w.word);
      });
      wBox.append(wb);
    }
  }

  // === QUICK INLINE SRS SPARK QUIZ (Writes ONLY through host.lightStarInFsrs -> Bunki keepWord) ===
  function openQuickSpark(it) {
    const box = el('spark-box');
    box.classList.remove('is-hidden');
    el('spark-q').textContent = `Quick check: which reading belongs to ${it.char} ("${it.meaning}")?`;
    el('spark-fb').textContent = '';

    const correct = it.reading || it.on[0] || it.kun[0] || 'かん';
    const distractors = host.findReadingDistractors?.(correct, 3, true) || ['しん', 'せい', 'こう'];
    const opts = [...new Set([correct, ...distractors])].slice(0, 4).sort(
      (a, b) => ((a.charCodeAt(0) + it.char.charCodeAt(0)) % 11) - ((b.charCodeAt(0) + it.char.charCodeAt(0)) % 11),
    );
    const optBox = el('spark-opts');
    optBox.innerHTML = '';
    let done = false;
    for (const rd of opts) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'kp-spark-btn';
      b.textContent = rd;
      b.addEventListener('click', async () => {
        if (done) return;
        if (rd === correct) {
          done = true;
          b.classList.add('is-right');
          audio.playKoto(4, 0.08);
          el('spark-fb').textContent = `Adding ${it.char} to your Bunki FSRS-6 schedule…`;
          const ok = await host.lightStarInFsrs?.(it.char, correct);
          renderPoster({ animate: false });
          showDetail(it.char);
          el('spark-box').classList.remove('is-hidden');
          el('spark-fb').textContent = ok
            ? `✦ ${it.char} (${correct}) is now tracked in Bunki SRS!`
            : `✦ Correct — ${it.char} reads "${correct}".`;
        } else {
          b.classList.add('is-wrong');
          audio.playWoodblock(260, 0.05);
          el('spark-fb').textContent = `Not "${rd}" — try another reading.`;
        }
      });
      optBox.append(b);
    }
  }

  // === RAPID SLICE FLASH DRILL (Quiz right across any filtered subset on the Wall!) ===
  function startSliceDrill(matchedList) {
    // Prioritize unseen & due kanji first so every rep illuminates new tiles live!
    const sorted = [...matchedList]
      .filter((x) => x.reading)
      .sort((a, b) => (a.srsTier === 'unseen' ? -1 : b.srsTier === 'unseen' ? 1 : a.srsScore - b.srsScore))
      .slice(0, 12);
    if (!sorted.length) return;
    state.drill = { queue: sorted, idx: 0, correct: 0 };
    if (state.colorBy === 'mono') state.colorBy = 'srs';
    el('drill-card').classList.remove('is-hidden');
    renderDrillCard();
  }

  function renderDrillCard() {
    const dr = state.drill;
    const card = el('drill-card');
    if (!dr || dr.idx >= dr.queue.length) {
      card.classList.add('is-hidden');
      state.drill = null;
      return;
    }
    const it = dr.queue[dr.idx];
    canvasEngine.setSelected(it.char);
    canvasEngine.zoomToKanji(it.char, 2.2);

    el('drill-title').textContent = `Slice Flash Drill · ${dr.idx + 1} of ${dr.queue.length}  (${dr.correct} lit)`;
    el('drill-k').textContent = it.char;
    el('drill-q').textContent = `Meaning: "${it.meaning}"`;
    el('drill-sub').textContent = `${it.gradeMeta.label} · ${it.radObj.displayChar} ${it.radObj.jaName || it.radObj.en} — choose reading`;
    el('drill-fb').textContent = '';

    const correct = it.reading || it.on[0] || it.kun[0] || 'かん';
    const distractors = host.findReadingDistractors?.(correct, 3, true) || ['しん', 'せい', 'こう'];
    const opts = [...new Set([correct, ...distractors])].slice(0, 4).sort(
      (a, b) => ((a.charCodeAt(0) + it.char.charCodeAt(0) + dr.idx) % 13) - ((b.charCodeAt(0) + it.char.charCodeAt(0) + dr.idx) % 13),
    );

    const optBox = el('drill-opts');
    optBox.innerHTML = '';
    let solved = false;
    for (const rd of opts) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'kp-spark-btn';
      b.textContent = rd;
      b.addEventListener('click', async () => {
        if (solved) return;
        if (rd === correct) {
          solved = true;
          b.classList.add('is-right');
          dr.correct += 1;
          audio.playKoto(4 + (dr.correct % 4), 0.08);
          el('drill-fb').textContent = `✦ ${it.char} (${correct}) lit in Bunki SRS!`;
          await host.lightStarInFsrs?.(it.char, correct);
          renderPoster({ animate: false });
          setTimeout(() => {
            if (!state.drill) return;
            state.drill.idx += 1;
            if (state.drill.idx >= state.drill.queue.length) {
              el('drill-fb').textContent = `✦ Drill complete — ${dr.correct}/${dr.queue.length} kanji tracked in Bunki SRS!`;
              setTimeout(() => {
                el('drill-card').classList.add('is-hidden');
                state.drill = null;
                canvasEngine.fitToScreen(true);
              }, 1400);
            } else {
              renderDrillCard();
            }
          }, 680);
        } else {
          b.classList.add('is-wrong');
          audio.playWoodblock(260, 0.05);
          el('drill-fb').textContent = `Not "${rd}" — try again.`;
        }
      });
      optBox.append(b);
    }
  }

  // === TYPEABLE SMART COMMAND BAR & AUTOCOMPLETE ===
  const searchInput = el('search');
  const acBox = el('ac');
  let acHits = [];
  let acIndex = 0;

  function previewHitsOnWall(hits, activeIdx = 0) {
    if (!hits || !hits.length) {
      canvasEngine.setSearchPreview(null);
      return;
    }
    const active = hits[activeIdx] || hits[0];
    if (active?.kind === 'filter') {
      const pool = activePool();
      const matched = pool.filter((x) => data.matchesSingleFilter(x, active)).map((x) => x.char);
      canvasEngine.setSearchPreview(matched, matched[0] || null);
      return;
    }
    const chars = [];
    let focusChar = null;
    if (active?.kind === 'kanji' && active.item) focusChar = active.item.char;
    else if (active?.kind === 'word' && active.chars?.length) focusChar = active.chars[0];

    for (const h of hits) {
      if (h.kind === 'kanji' && h.item) chars.push(h.item.char);
      else if (h.kind === 'word' && h.chars?.length) chars.push(...h.chars);
    }
    if (chars.length) canvasEngine.setSearchPreview(chars, focusChar);
    else canvasEngine.setSearchPreview(null);
  }

  function runAc() {
    const q = searchInput.value.trim();
    root.querySelector('[data-act="clear-search"]').classList.toggle('is-hidden', !q);
    el('kbd-hint').classList.toggle('is-hidden', Boolean(q));
    if (!q) {
      acBox.classList.add('is-hidden');
      acHits = [];
      canvasEngine.setSearchPreview(null);
      return;
    }
    acHits = data.suggestQueries(q);
    acIndex = 0;
    acBox.innerHTML = '';
    previewHitsOnWall(acHits, 0);

    if (!acHits.length) {
      acBox.innerHTML = `<div style="padding:8px 10px;font-size:12px;color:var(--kp-ink-soft)">Press Enter to filter wall for "${q}"</div>`;
      acBox.classList.remove('is-hidden');
      return;
    }
    acHits.forEach((h, i) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `kp-ac-row${i === 0 ? ' is-hi' : ''}`;
      row.innerHTML = `
        <span class="kp-ac-badge">${h.badge}</span>
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${h.title}</span>
        ${h.count != null ? `<span class="kp-ac-cnt">${h.count}</span>` : ''}
      `;
      row.addEventListener('pointerenter', () => {
        acIndex = i;
        acBox.querySelectorAll('.kp-ac-row').forEach((r, idx) => r.classList.toggle('is-hi', idx === i));
        previewHitsOnWall(acHits, i);
      });
      row.addEventListener('click', () => applyAcHit(h));
      acBox.append(row);
    });
    acBox.classList.remove('is-hidden');
  }

  function applyAcHit(h) {
    acBox.classList.add('is-hidden');
    canvasEngine.setSearchPreview(null);
    if (h.kind === 'compound' && Array.isArray(h.filters)) {
      for (const f of h.filters) {
        if (f.type === 'srs') state.colorBy = 'srs';
        if ((f.type === 'kanken' && (f.value === '1級' || f.value === '準1級')) || (f.type === 'grade' && f.value === 'ext')) {
          state.includeBeyondJoyo = true;
        }
      }
      state.filters = h.filters;
      syncCompatFilter();
      renderPoster({ animate: true, autoFit: true });
      searchInput.value = '';
      root.querySelector('[data-act="clear-search"]').classList.add('is-hidden');
      el('kbd-hint').classList.remove('is-hidden');
    } else if (h.kind === 'filter') {
      if (h.type === 'srs') state.colorBy = 'srs';
      addFilter({ type: h.type, value: h.value, label: h.title });
      searchInput.value = '';
      root.querySelector('[data-act="clear-search"]').classList.add('is-hidden');
      el('kbd-hint').classList.remove('is-hidden');
    } else if (h.kind === 'word' && h.chars?.length) {
      const lead = h.chars[0];
      const leadIt = data.byChar.get(lead);
      let needsRender = false;
      if (leadIt && !leadIt.isJoyo && !state.includeBeyondJoyo) { state.includeBeyondJoyo = true; needsRender = true; }
      if (state.filters.length) { state.filters = []; syncCompatFilter(); needsRender = true; }
      if (needsRender) renderPoster({ animate: false, autoFit: false });
      state.relationLens = 'words';
      showDetail(lead, { focusCamera: false });
      canvasEngine.highlightWordOnWall(h.word, h.meaning, h.chars, h.reading || '');
      canvasEngine.pulseBeacon(lead);
      renderRelationBar();
      searchInput.blur();
    } else if (h.kind === 'kanji' && h.item) {
      let needsRender = false;
      if (!h.item.isJoyo && !state.includeBeyondJoyo) { state.includeBeyondJoyo = true; needsRender = true; }
      if (state.filters.length) { state.filters = []; syncCompatFilter(); needsRender = true; }
      if (needsRender) renderPoster({ animate: false, autoFit: false });
      showDetail(h.item.char, { focusCamera: true });
      canvasEngine.pulseBeacon(h.item.char);
      searchInput.blur();
    }
  }

  searchInput.addEventListener('input', runAc);
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' && acHits.length) {
      e.preventDefault();
      acIndex = (acIndex + 1) % acHits.length;
      acBox.querySelectorAll('.kp-ac-row').forEach((r, i) => r.classList.toggle('is-hi', i === acIndex));
      previewHitsOnWall(acHits, acIndex);
    } else if (e.key === 'ArrowUp' && acHits.length) {
      e.preventDefault();
      acIndex = (acIndex - 1 + acHits.length) % acHits.length;
      acBox.querySelectorAll('.kp-ac-row').forEach((r, i) => r.classList.toggle('is-hi', i === acIndex));
      previewHitsOnWall(acHits, acIndex);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (acHits.length) applyAcHit(acHits[acIndex] || acHits[0]);
      else if (searchInput.value.trim()) {
        acBox.classList.add('is-hidden');
        canvasEngine.setSearchPreview(null);
        addFilter({ type: 'text', value: searchInput.value.trim(), label: `"${searchInput.value.trim()}"` });
      }
    } else if (e.key === 'Escape') {
      acBox.classList.add('is-hidden');
      canvasEngine.setSearchPreview(null);
      searchInput.blur();
    }
  });

  // === MAIN UI DELEGATION ===
  root.addEventListener('click', (e) => {
    const popBtn = e.target.closest('[data-pop]');
    if (popBtn) {
      const which = popBtn.dataset.pop;
      const pop = el(`pop-${which}`);
      const wasHidden = pop.classList.contains('is-hidden');
      closeAllPops();
      if (wasHidden) {
        if (which === 'order') buildOrderMenu();
        else if (which === 'color') buildColorMenu();
        else if (which === 'filter') buildFilterMenu();
        pop.classList.remove('is-hidden');
      }
      return;
    }

    const sheetBtn = e.target.closest('[data-sheet]');
    if (sheetBtn) {
      state.sheetMode = sheetBtn.dataset.sheet;
      root.querySelectorAll('[data-sheet]').forEach((b) => b.classList.toggle('is-active', b === sheetBtn));
      renderPoster({ animate: true, autoFit: true });
      return;
    }

    const fmBtn = e.target.closest('[data-fmode]');
    if (fmBtn) {
      state.filterMode = fmBtn.dataset.fmode;
      renderPoster({ animate: true, autoFit: true });
      return;
    }

    const altBtn = e.target.closest('[data-alt]');
    if (altBtn) {
      canvasEngine.zoomToStage(Number(altBtn.dataset.alt));
      return;
    }

    const zBtn = e.target.closest('[data-zoom]');
    if (zBtn) {
      const act = zBtn.dataset.zoom;
      if (act === 'fit') canvasEngine.fitToScreen(true);
      else if (act === 'in') canvasEngine.zoomBy(1.32);
      else if (act === 'out') canvasEngine.zoomBy(1 / 1.32);
      return;
    }

    const actBtn = e.target.closest('[data-act]');
    if (!actBtn) return;
    const act = actBtn.dataset.act;

    if (act === 'close') close();
    else if (act === 'clear-search') {
      searchInput.value = '';
      acBox.classList.add('is-hidden');
      canvasEngine.setSearchPreview(null);
      root.querySelector('[data-act="clear-search"]').classList.add('is-hidden');
      el('kbd-hint').classList.remove('is-hidden');
    } else if (act === 'clear-filters') {
      searchInput.value = '';
      setFilter({ type: 'all' });
    } else if (act === 'toggle-srs') {
      if (state.colorBy === 'srs') {
        state.colorBy = 'mono';
        state.filters = state.filters.filter((f) => f.type !== 'srs');
        syncCompatFilter();
      } else {
        state.colorBy = 'srs';
      }
      renderPoster({ animate: false });
    } else if (act === 'toggle-ext') {
      state.includeBeyondJoyo = !state.includeBeyondJoyo;
      renderPoster({ animate: true, autoFit: true });
    } else if (act === 'open-games') {
      closeAllPops();
      games.openLauncher();
    } else if (act === 'open-brush' && state.selectedChar) {
      void openBrushStudio(state.selectedChar);
    } else if (act === 'replay-strokes') {
      strokeBox.replay();
    } else if (act === 'toggle-stroke-nums') {
      state.strokeNumbers = !state.strokeNumbers;
      el('btn-snums').classList.toggle('is-active', state.strokeNumbers);
      strokeBox.setShowNumbers(state.strokeNumbers);
    } else if (act === 'close-drill') {
      state.drill = null;
      el('drill-card').classList.add('is-hidden');
      if (el('detail').classList.contains('is-hidden')) {
        state.selectedChar = null;
        canvasEngine.setSelected(null);
        renderRelationBar();
      }
      canvasEngine.fitToScreen(true);
    } else if (act === 'close-detail') {
      state.selectedChar = null;
      state.relationLens = 'none';
      state.gatherOpen = false;
      el('gather').classList.add('is-hidden');
      canvasEngine.setRelationLens('none');
      canvasEngine.setSelected(null);
      el('detail').classList.add('is-hidden');
      renderRelationBar();
      requestAnimationFrame(() => canvasEngine.resize());
    } else if (act === 'open-living' && state.selectedChar) {
      const it = data.byChar.get(state.selectedChar);
      const targetText = it?.isFlagship && it.flagshipWord ? it.flagshipWord : state.selectedChar;
      host.openLivingWorld?.(targetText, () => {
        renderPoster({ animate: false });
        if (state.selectedChar) showDetail(state.selectedChar);
      });
    } else if (act === 'open-in-sky' && state.selectedChar) {
      const ch = state.selectedChar;
      close();
      if (window.__SKY__?.openKanji) window.__SKY__.openKanji(ch);
    } else if (act === 'spark-toggle' && state.selectedChar) {
      const it = data.byChar.get(state.selectedChar);
      if (it) openQuickSpark(it);
    } else if (act === 'open-page' && state.selectedChar) {
      const ch = state.selectedChar;
      close();
      host.openEntry?.('kanji', ch);
    }
  });

  document.addEventListener('click', (e) => {
    const path = e.composedPath ? e.composedPath() : [];
    const inMenu = path.some((n) => n?.classList?.contains?.('kp-menu-wrap')) || Boolean(e.target?.closest?.('.kp-menu-wrap'));
    const inSearch = path.some((n) => n?.classList?.contains?.('kp-search-wrap')) || Boolean(e.target?.closest?.('.kp-search-wrap'));
    if (!inMenu) closeAllPops();
    if (!inSearch) {
      acBox.classList.add('is-hidden');
      canvasEngine.setSearchPreview(null);
    }
  });

  // Keyboard Studio Shortcuts (/, Esc, F, G, P, +/-, Arrow Spatial Walking!)
  window.addEventListener('keydown', (e) => {
    if (!state.open) return;
    if (document.getElementById('stroke-page')) {
      if (e.key === 'Escape') {
        e.preventDefault();
        void import('../corridor.js').then((m) => m.back?.());
      }
      return;
    }
    const inInput = document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA';
    if (e.key === 'Escape') {
      const openPop = root.querySelector('.kp-pop:not(.is-hidden)');
      if (openPop) { closeAllPops(); return; }
      if (games.isOpen()) { games.close(); return; }
      if (state.gatherOpen) { closeGatherPlate(); return; }
      if (!acBox.classList.contains('is-hidden')) { acBox.classList.add('is-hidden'); return; }
      if (!el('drill-card').classList.contains('is-hidden')) { state.drill = null; el('drill-card').classList.add('is-hidden'); return; }
      if (state.selectedChar) {
        state.selectedChar = null;
        state.relationLens = 'none';
        canvasEngine.setRelationLens('none');
        canvasEngine.setSelected(null);
        el('detail').classList.add('is-hidden');
        renderRelationBar();
        requestAnimationFrame(() => canvasEngine.resize());
        return;
      }
      close();
      return;
    }
    if (inInput) return;

    if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      searchInput.focus();
      searchInput.select();
    } else if (e.key.toLowerCase() === 'g' && state.selectedChar && state.relationLens !== 'none') {
      state.gatherOpen = !state.gatherOpen;
      renderGatherPlate();
      renderRelationBar();
    } else if (e.key.toLowerCase() === 'p') {
      if (games.isOpen()) games.close();
      else games.openLauncher();
    } else if (e.key.toLowerCase() === 'f' || e.key === '0') {
      canvasEngine.fitToScreen(true);
    } else if (e.key === '=' || e.key === '+') {
      canvasEngine.zoomBy(1.28);
    } else if (e.key === '-') {
      canvasEngine.zoomBy(1 / 1.28);
    } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
      const dir = e.key.replace('Arrow', '').toLowerCase();
      const nextCh = canvasEngine.stepSelection(dir);
      if (nextCh) showDetail(nextCh);
    }
  });

  window.addEventListener('resize', () => {
    if (state.open) {
      canvasEngine.resize();
      renderPoster({ animate: false, autoFit: false });
    }
  });

  // Sync automatically if user switches theme seal (藍) or switches Bunki tab (Read / Learn / Words / Me)
  const obs = new MutationObserver(() => {
    if (state.open && document.body.dataset.view !== 'drift') close();
    else if (state.open) {
      const p = syncPaperDom();
      canvasEngine.setPaper(p);
      renderPoster({ animate: false });
    }
  });
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  obs.observe(document.body, { attributes: true, attributeFilter: ['data-view'] });

  function open(opts = {}) {
    state.open = true;
    if (opts.filter) setFilter(opts.filter);
    if (opts.colorBy) state.colorBy = opts.colorBy;
    if (opts.orderBy) state.orderBy = opts.orderBy;
    root.classList.remove('is-hidden');
    document.documentElement.setAttribute('data-poster-open', '1');
    if (window.__SKY__?.setPaused) window.__SKY__.setPaused(true);

    // Measure stage & render broadsheet crisp immediately at exact fit!
    canvasEngine.resize();
    renderPoster({ animate: false, autoFit: true });

    // Kick off non-blocking enrichment (full 5,477 Kanji Kentei wall.json + SKIP shapes + newspaper freq + idioms!)
    void data.enrichCorpora(() => {
      if (state.open) {
        renderPoster({ animate: false, autoFit: true });
        if (state.selectedChar) showDetail(state.selectedChar);
      }
    });
  }

  function close() {
    state.open = false;
    state.drill = null;
    state.gatherOpen = false;
    games.close();
    el('gather').classList.add('is-hidden');
    el('drill-card').classList.add('is-hidden');
    closeAllPops();
    acBox.classList.add('is-hidden');
    root.classList.add('is-hidden');
    document.documentElement.removeAttribute('data-poster-open');
    if (window.__SKY__?.setPaused) window.__SKY__.setPaused(false);
  }

  window.addEventListener('bunki:open-poster', (e) => {
    if (state.open) close();
    else open(e?.detail || {});
  });

  mountedPoster = {
    open,
    close,
    isOpen: () => state.open,
    setFilter,
    addFilter,
    clearFilters: () => setFilter({ type: 'all' }),
    setColorBy(c) { state.colorBy = c; renderPoster({ animate: false }); },
    setOrderBy(o) { state.orderBy = o; renderPoster({ animate: true, autoFit: false }); },
    setSheetMode(m) {
      state.sheetMode = m;
      root.querySelectorAll('[data-sheet]').forEach((b) => b.classList.toggle('is-active', b.dataset.sheet === m));
      renderPoster({ animate: true, autoFit: true });
    },
    setScopeAll(on) {
      state.includeBeyondJoyo = Boolean(on);
      renderPoster({ animate: true, autoFit: true });
    },
    setPaperTone(id) {
      state.paperOverride = id;
      try { localStorage.setItem(PAPER_STORAGE_KEY, id); } catch {}
      const p = syncPaperDom();
      canvasEngine.setPaper(p);
      renderPoster({ animate: false });
    },
    setRelationLens(lens) {
      state.relationLens = lens || 'none';
      canvasEngine.setRelationLens(state.relationLens);
      renderRelationBar();
    },
    fitWall: () => canvasEngine.fitToScreen(true),
    zoomToKanji: (ch, z = 3.4) => canvasEngine.zoomToKanji(ch, z),
    showDetail,
    getStats: () => ({
      visibleCount: canvasEngine.getVisibleCount(),
      zoom: canvasEngine.getZoom(),
      orderBy: state.orderBy,
      colorBy: state.colorBy,
      sheetMode: state.sheetMode,
      paper: activePaper().id,
      relationLens: state.relationLens,
      relationCount: canvasEngine.getRelationCount(),
      filters: state.filters,
      phoneticSeriesCount: data.topPhoneticList.length,
      frontierCount: data.srsCounts?.frontier || 0,
    }),
    data,
    state,
  };
  window.__BUNKI_POSTER__ = mountedPoster;
  return mountedPoster;
}
