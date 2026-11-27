// BUNKI Interactive Kanji Poster (漢字一覧表) — Clean Typographic Remix & SRS Studio
// Default: pure monochrome black-and-white Japanese kanji poster with all Joyo kanji visible.
// Supports instant logical remixes (Grade, Kanken, Radical, Main Kanji, JLPT, Strokes),
// logical color-coding gradations (including live Bunki FSRS-6 confidence!),
// BOTH clickable menus AND natural typeable filtering ("grade 1", "kanken 1", "tehen", "sanzui", "srs"),
// and direct bridges to Bunki's Living Sky (宙), Living World, and full kanji pages!

import {
  buildPosterData,
  SCHOOL_GRADES,
  KANKEN_LEVELS,
  JLPT_LEVELS,
  RADICAL_REALMS,
  SRS_TIERS,
} from './poster-data.mjs';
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

  const state = {
    open: false,
    orderBy: 'grade',         // 'grade' | 'kanken' | 'radical' | 'main' | 'jlpt' | 'strokes'
    colorBy: 'mono',          // 'mono' | 'srs' | 'grade' | 'kanken' | 'jlpt' | 'realm'
    sheetMode: 'wall',        // 'wall' (pure unbroken poster!) | 'grouped' (with headers)
    filterMode: 'isolate',    // 'isolate' (show only matches) | 'highlight' (spotlight in place on full poster)
    includeBeyondJoyo: false, // false = 2,136 Jōyō | true = all 2,582 incl. Kanken Pre-1 & 1
    zoom: 1.0,                // 0.72 .. 1.9
    filter: { type: 'all', value: null, label: '' },
    selectedChar: null,
  };

  const root = document.createElement('section');
  root.id = 'bunki-poster-root';
  root.className = 'is-hidden';
  root.setAttribute('aria-label', 'Bunki Interactive Kanji Poster');
  root.innerHTML = `
    <header class="kp-head">
      <div class="kp-row1">
        <button type="button" class="kp-back" data-act="close" title="Return to Bunki Living Sky">
          <span>←</span><span class="kp-back-k" lang="ja">宙</span><span>Living Sky</span>
        </button>

        <div class="kp-title-wrap">
          <span class="kp-title" lang="ja">漢字一覧表</span>
          <span class="kp-count" data-el="count"></span>
        </div>

        <div class="kp-search-wrap">
          ${SEARCH_SVG}
          <input type="text" class="kp-search" data-el="search"
            placeholder="Type grade 1, kanken 1, tehen, sanzui, N5, srs, 情…"
            autocomplete="off" spellcheck="false" />
          <button type="button" class="kp-search-clr is-hidden" data-act="clear-search" aria-label="Clear search">×</button>
          <div class="kp-ac is-hidden" data-el="ac"></div>
        </div>

        <div class="kp-right-ctrls">
          <div class="kp-seg" role="group" aria-label="Poster layout">
            <button type="button" class="kp-seg-btn is-active" data-sheet="wall" title="Pure unbroken kanji poster wall">Poster</button>
            <button type="button" class="kp-seg-btn" data-sheet="grouped" title="Show named group headers">Grouped</button>
          </div>
          <div class="kp-seg" role="group" aria-label="Filter display">
            <button type="button" class="kp-seg-btn is-active" data-fmode="isolate" title="Show only matching kanji">Isolate</button>
            <button type="button" class="kp-seg-btn" data-fmode="highlight" title="Highlight matches in place on the full poster">In Place</button>
          </div>
          <div class="kp-seg" role="group" aria-label="Poster zoom">
            <button type="button" class="kp-seg-btn" data-zoom="fit" title="Fit whole poster in view">Fit</button>
            <button type="button" class="kp-seg-btn" data-zoom="out" aria-label="Zoom out">−</button>
            <button type="button" class="kp-seg-btn" data-zoom="in" aria-label="Zoom in">+</button>
          </div>
        </div>
      </div>

      <div class="kp-row2">
        <label class="kp-field">
          <span class="kp-lbl">Order</span>
          <select class="kp-select" data-el="sel-order">
            <option value="grade">School Grade (小1–中学)</option>
            <option value="kanken">Kanken Level (10級–1級)</option>
            <option value="radical">Radical Family (部首)</option>
            <option value="main">Main Kanji (Frequency)</option>
            <option value="jlpt">JLPT Level (N5–N1)</option>
            <option value="strokes">Stroke Count (画数)</option>
          </select>
        </label>

        <label class="kp-field">
          <span class="kp-lbl">Color</span>
          <select class="kp-select" data-el="sel-color">
            <option value="mono">Monochrome (B&amp;W)</option>
            <option value="srs">My SRS Confidence</option>
            <option value="grade">School Grade</option>
            <option value="kanken">Kanken Level</option>
            <option value="jlpt">JLPT Level</option>
            <option value="realm">Radical Realm</option>
          </select>
        </label>

        <div class="kp-menu-wrap">
          <button type="button" class="kp-menu-btn" data-pop="grades">Grades ▾</button>
          <div class="kp-pop is-hidden" data-el="pop-grades"></div>
        </div>

        <div class="kp-menu-wrap">
          <button type="button" class="kp-menu-btn" data-pop="kanken">Kanken ▾</button>
          <div class="kp-pop is-hidden" data-el="pop-kanken"></div>
        </div>

        <div class="kp-menu-wrap">
          <button type="button" class="kp-menu-btn" data-pop="radicals">Radicals ▾</button>
          <div class="kp-pop is-hidden" data-el="pop-radicals"></div>
        </div>

        <button type="button" class="kp-menu-btn" data-act="toggle-srs" data-el="btn-srs">My SRS (0)</button>
        <button type="button" class="kp-menu-btn" data-act="toggle-ext" data-el="btn-ext">Jōyō 2,136</button>

        <span class="kp-active-pill is-hidden" data-el="active-pill">
          <span data-el="active-pill-lbl"></span>
          <button type="button" data-act="clear-filter" aria-label="Clear active filter">×</button>
        </span>
      </div>

      <div class="kp-legend is-hidden" data-el="legend"></div>
    </header>

    <div class="kp-body">
      <div class="kp-stage" data-el="stage">
        <div class="kp-sheet is-wall" data-el="sheet"></div>
      </div>

      <div class="kp-hoverbar" data-el="hoverbar" aria-hidden="true">
        <span class="kp-hb-k" data-el="hb-k" lang="ja"></span>
        <span class="kp-hb-m" data-el="hb-m"></span>
        <span class="kp-hb-r" data-el="hb-r" lang="ja"></span>
        <span class="kp-hb-meta" data-el="hb-meta"></span>
      </div>

      <aside class="kp-detail is-hidden" data-el="detail" aria-label="Kanji detail">
        <div class="kp-d-top">
          <div class="kp-d-hero">
            <div class="kp-d-glyph" data-el="d-glyph" lang="ja"></div>
            <div class="kp-d-meta">
              <div class="kp-d-mean" data-el="d-mean"></div>
              <div class="kp-d-read" data-el="d-read" lang="ja"></div>
              <div class="kp-d-tags" data-el="d-tags"></div>
            </div>
          </div>
          <button type="button" class="kp-d-x" data-act="close-detail" aria-label="Close detail">×</button>
        </div>

        <div class="kp-d-anat" data-el="d-anat"></div>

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

  function isDarkTone() {
    const theme = document.documentElement.getAttribute('data-theme') || 'hokusai';
    return DARK_THEMES.has(theme);
  }

  function syncTone() {
    root.dataset.tone = isDarkTone() ? 'dark' : 'light';
  }

  function applyZoom() {
    const z = state.zoom;
    const cell = Math.round(32 * z);
    const font = Math.round(20 * z);
    root.style.setProperty('--kp-cell-size', `${cell}px`);
    root.style.setProperty('--kp-cell-font', `${font}px`);
  }

  function fitWholePoster() {
    const stage = el('stage');
    const W = Math.max(320, (stage?.clientWidth || window.innerWidth) - 100);
    const H = Math.max(320, (stage?.clientHeight || window.innerHeight) - 100);
    const pool = activePool();
    const count = Math.max(20, state.filterMode === 'isolate' ? pool.filter((x) => data.matchesFilter(x, state.filter)).length : pool.length);
    const areaPerCell = (W * H) / count;
    const side = Math.max(19, Math.min(54, Math.floor(Math.sqrt(areaPerCell) - 3)));
    state.zoom = side / 32;
    applyZoom();
  }

  function activePool() {
    if (state.includeBeyondJoyo || state.filter.type === 'kanken' && (state.filter.value === '1級' || state.filter.value === '準1級') || state.filter.type === 'grade' && state.filter.value === 'ext') {
      return data.items;
    }
    return data.items.filter((x) => x.isJoyo);
  }

  function closeAllPops() {
    root.querySelectorAll('.kp-pop').forEach((p) => p.classList.add('is-hidden'));
  }

  function buildGradeMenu() {
    const pop = el('pop-grades');
    pop.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'kp-pop-grid';
    for (const gm of SCHOOL_GRADES) {
      const cnt = data.items.filter((x) => x.gradeId === gm.id).length;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `kp-pop-item${state.filter.type === 'grade' && state.filter.value === gm.id ? ' is-active' : ''}`;
      b.innerHTML = `<span>${gm.label} · ${gm.ja}</span><span class="kp-pop-cnt">${cnt}</span>`;
      b.addEventListener('click', () => {
        if (gm.id === 'ext') state.includeBeyondJoyo = true;
        setFilter({ type: 'grade', value: gm.id, label: `${gm.label} (${gm.ja})` });
        closeAllPops();
      });
      grid.append(b);
    }
    pop.append(grid);
  }

  function buildKankenMenu() {
    const pop = el('pop-kanken');
    pop.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'kp-pop-grid';
    for (const km of KANKEN_LEVELS) {
      const cnt = data.items.filter((x) => x.kk === km.id).length;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `kp-pop-item${state.filter.type === 'kanken' && state.filter.value === km.id ? ' is-active' : ''}`;
      b.innerHTML = `<span>${km.label} (${km.id})</span><span class="kp-pop-cnt">${cnt}</span>`;
      b.addEventListener('click', () => {
        if (km.id === '1級' || km.id === '準1級') state.includeBeyondJoyo = true;
        setFilter({ type: 'kanken', value: km.id, label: `${km.label} (${km.id})` });
        closeAllPops();
      });
      grid.append(b);
    }
    pop.append(grid);
  }

  function buildRadicalsMenu(query = '') {
    const pop = el('pop-radicals');
    let input = pop.querySelector('.kp-pop-search');
    let listBox = pop.querySelector('.kp-pop-rad-list');
    if (!input) {
      pop.innerHTML = '';
      input = document.createElement('input');
      input.type = 'text';
      input.className = 'kp-pop-search';
      input.placeholder = 'Filter radicals (tehen, sanzui, 扌, water…)';
      input.addEventListener('input', () => buildRadicalsMenu(input.value));
      listBox = document.createElement('div');
      listBox.className = 'kp-pop-rad-list';
      listBox.style.cssText = 'display:flex;flex-direction:column;gap:3px;';
      pop.append(input, listBox);
    }
    const q = String(query || '').trim().toLowerCase();
    const list = q
      ? data.radicalList.filter((r) => r.searchBlob.includes(q))
      : data.radicalList.slice(0, 60);
    listBox.innerHTML = '';
    for (const r of list.slice(0, 60)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `kp-pop-item${state.filter.type === 'radical' && Number(state.filter.value) === r.num ? ' is-active' : ''}`;
      b.innerHTML = `
        <span class="kp-pop-rad-k" lang="ja">${r.displayChar}</span>
        <span class="kp-pop-rad-meta">
          <span class="kp-pop-rad-ja">${r.jaName || r.jaBase || r.char}${r.romaName ? ` (${r.romaName})` : ''}</span>
          <span class="kp-pop-rad-en">${r.en || r.realm.name}</span>
        </span>
        <span class="kp-pop-cnt">${state.includeBeyondJoyo ? r.count : r.joyoCount}</span>
      `;
      b.addEventListener('click', () => {
        setFilter({ type: 'radical', value: r.num, label: `${r.displayChar} ${r.jaName || r.en}` });
        closeAllPops();
      });
      listBox.append(b);
    }
  }

  function renderLegend() {
    const leg = el('legend');
    const cBy = state.colorBy;
    if (cBy === 'mono') {
      leg.classList.add('is-hidden');
      leg.innerHTML = '';
      return;
    }
    const dark = isDarkTone();
    const key = dark ? 'darkColor' : 'color';
    let entries = [];
    if (cBy === 'srs') {
      entries = [
        { type: 'srs', value: 'known', label: `All Known SRS (${data.srsCounts.known || 0})`, color: dark ? '#ecc46e' : '#1c4478' },
        ...SRS_TIERS.map((t) => ({ type: 'srs', value: t.id, label: `${t.label} (${data.srsCounts[t.id] || 0})`, color: t[key] })),
      ];
    } else if (cBy === 'grade') {
      entries = SCHOOL_GRADES.filter((g) => state.includeBeyondJoyo || g.id !== 'ext').map((g) => ({ type: 'grade', value: g.id, label: `${g.short} ${g.ja}`, color: g[key] }));
    } else if (cBy === 'kanken') {
      entries = KANKEN_LEVELS.filter((k) => state.includeBeyondJoyo || (k.id !== '1級' && k.id !== '準1級')).map((k) => ({ type: 'kanken', value: k.id, label: k.id, color: k[key] }));
    } else if (cBy === 'jlpt') {
      entries = JLPT_LEVELS.map((j) => ({ type: 'jlpt', value: j.id, label: j.id, color: j[key] }));
    } else if (cBy === 'realm') {
      entries = RADICAL_REALMS.map((r) => ({ type: 'realm', value: r.id, label: `${r.mark} ${r.name}`, color: r[key] }));
    }

    leg.innerHTML = '';
    for (const e of entries) {
      const b = document.createElement('button');
      b.type = 'button';
      const isAct = state.filter.type === e.type && String(state.filter.value) === String(e.value);
      b.className = `kp-leg-btn${isAct ? ' is-active' : ''}`;
      b.innerHTML = `<span class="kp-swatch" style="background:${e.color}"></span><span>${e.label}</span>`;
      b.addEventListener('click', () => {
        if (isAct) setFilter({ type: 'all', value: null, label: '' });
        else setFilter({ type: e.type, value: e.value, label: e.label });
      });
      leg.append(b);
    }
    leg.classList.remove('is-hidden');
  }

  function renderPoster() {
    syncTone();
    data.srsCounts = data.syncSrs();
    const dark = isDarkTone();
    const colored = state.colorBy !== 'mono';
    root.dataset.colored = colored ? '1' : '0';

    const pool = activePool();
    const hasFilter = state.filter.type !== 'all';
    const matched = hasFilter ? pool.filter((x) => data.matchesFilter(x, state.filter)) : pool;
    const renderList = (hasFilter && state.filterMode === 'isolate') ? matched : pool;
    const matchSet = hasFilter ? new Set(matched.map((x) => x.char)) : null;

    // Update header counts & buttons
    el('count').textContent = hasFilter
      ? `${matched.length.toLocaleString()} of ${pool.length.toLocaleString()} kanji`
      : `${pool.length.toLocaleString()} kanji`;
    const srsBtn = el('btn-srs');
    srsBtn.textContent = `My SRS (${data.srsCounts.known})`;
    srsBtn.classList.toggle('is-srs-on', state.colorBy === 'srs' || state.filter.type === 'srs');
    const extBtn = el('btn-ext');
    extBtn.textContent = state.includeBeyondJoyo ? `All ${data.totalCount.toLocaleString()} (incl. 1級)` : `Jōyō ${data.joyoCount.toLocaleString()}`;
    extBtn.classList.toggle('is-active', state.includeBeyondJoyo);

    const pill = el('active-pill');
    pill.classList.toggle('is-hidden', !hasFilter);
    if (hasFilter) el('active-pill-lbl').textContent = `${state.filter.label} (${matched.length})`;

    el('sel-order').value = state.orderBy;
    el('sel-color').value = state.colorBy;
    renderLegend();

    const sheet = el('sheet');
    const isWall = state.sheetMode === 'wall';
    sheet.classList.toggle('is-wall', isWall);
    sheet.innerHTML = '';

    if (!renderList.length) {
      sheet.innerHTML = `<div class="kp-empty">No kanji match this filter yet.${state.filter.type === 'srs' ? ' Open any kanji and tap “Add / Quiz SRS” or save words in Bunki to see them here.' : ''}</div>`;
      return;
    }

    const groups = data.groupItems(renderList, state.orderBy);
    const makeCell = (it) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kp-cell';
      btn.dataset.ch = it.char;
      btn.setAttribute('lang', 'ja');
      btn.textContent = it.char;
      const col = data.colorFor(it, state.colorBy, dark);
      if (col) btn.style.setProperty('--cell-col', col);
      if (state.colorBy === 'srs' && it.srsTier === 'unseen') btn.classList.add('is-unseen-srs');
      if (it.srsTier !== 'unseen') {
        btn.classList.add('has-srs');
        btn.style.setProperty('--srs-dot', it.srsTierMeta[dark ? 'darkColor' : 'color']);
      }
      if (matchSet && !matchSet.has(it.char)) btn.classList.add('is-dim');
      if (state.selectedChar === it.char) btn.classList.add('is-selected');
      return btn;
    };

    if (isWall) {
      const grid = document.createElement('div');
      grid.className = 'kp-grid';
      const frag = document.createDocumentFragment();
      for (const g of groups) {
        for (const it of g.items) frag.append(makeCell(it));
      }
      grid.append(frag);
      sheet.append(grid);
    } else {
      const frag = document.createDocumentFragment();
      for (const g of groups) {
        const sec = document.createElement('div');
        sec.className = 'kp-group';
        const head = document.createElement('div');
        head.className = 'kp-group-head';
        const tBtn = document.createElement('button');
        tBtn.type = 'button';
        tBtn.className = 'kp-group-title';
        tBtn.innerHTML = `<span>${g.title}</span>${g.sub ? `<span class="kp-group-sub">${g.sub}</span>` : ''}`;
        if (g.filterSpec) {
          tBtn.title = `Filter poster to ${g.title}`;
          tBtn.addEventListener('click', () => setFilter(g.filterSpec));
        }
        const cnt = document.createElement('span');
        cnt.className = 'kp-group-cnt';
        cnt.textContent = `${g.items.length}`;
        head.append(tBtn, cnt);

        const grid = document.createElement('div');
        grid.className = 'kp-grid';
        for (const it of g.items) grid.append(makeCell(it));
        sec.append(head, grid);
        frag.append(sec);
      }
      sheet.append(frag);
    }
  }

  function setFilter(nextFilter) {
    state.filter = nextFilter || { type: 'all', value: null, label: '' };
    // Auto-scale nicely when isolating a focused subset like Grade 1 (80) or Kanken 1 (133)
    if (state.filter.type !== 'all' && state.filterMode === 'isolate') {
      const cnt = activePool().filter((x) => data.matchesFilter(x, state.filter)).length;
      if (cnt > 0 && cnt <= 220) { state.zoom = 1.45; applyZoom(); }
      else if (cnt > 220 && cnt <= 500) { state.zoom = 1.18; applyZoom(); }
    } else if (state.filter.type === 'all') {
      state.zoom = 1.0;
      applyZoom();
    }
    renderPoster();
  }

  function showDetail(ch) {
    const it = data.byChar.get(ch);
    if (!it) return;
    state.selectedChar = ch;
    root.querySelectorAll('.kp-cell.is-selected').forEach((n) => n.classList.remove('is-selected'));
    root.querySelector(`.kp-cell[data-ch="${ch}"]`)?.classList.add('is-selected');

    const det = el('detail');
    det.classList.remove('is-hidden');
    el('spark-box').classList.add('is-hidden');

    el('d-glyph').textContent = it.char;
    el('d-mean').textContent = it.meaning;
    const rds = [];
    if (it.on.length) rds.push(it.on.slice(0, 3).join('・'));
    if (it.kun.length) rds.push(it.kun.slice(0, 2).join('・'));
    el('d-read').textContent = rds.join('  /  ') || '—';

    el('d-tags').innerHTML = `
      <span class="kp-tag">${it.gradeMeta.label} (${it.gradeMeta.ja})</span>
      ${it.kk ? `<span class="kp-tag">Kanken ${it.kk}</span>` : ''}
      <span class="kp-tag">${it.jlpt}</span>
      <span class="kp-tag">${it.strokes} strokes</span>
    `;

    // Clickable Radical & Components -> immediately filter whole poster to that radical or part!
    const anat = el('d-anat');
    anat.innerHTML = '';
    const r = it.radObj;
    const radBtn = document.createElement('button');
    radBtn.type = 'button';
    radBtn.className = 'kp-chip-btn';
    radBtn.title = `Show all kanji with radical ${r.displayChar}`;
    radBtn.innerHTML = `<span class="kp-chip-k" lang="ja">${r.displayChar}</span><span>${r.jaName || r.jaBase || r.char}${r.en ? ` · ${r.en}` : ''}</span>`;
    radBtn.addEventListener('click', () => setFilter({ type: 'radical', value: r.num, label: `${r.displayChar} ${r.jaName || r.en}` }));
    anat.append(radBtn);

    for (const p of it.parts.slice(0, 4)) {
      if (p === r.char || p === r.variant) continue;
      const pBtn = document.createElement('button');
      pBtn.type = 'button';
      pBtn.className = 'kp-chip-btn';
      pBtn.title = `Show all kanji containing component ${p}`;
      pBtn.innerHTML = `<span class="kp-chip-k" lang="ja">${p}</span><span>part</span>`;
      pBtn.addEventListener('click', () => setFilter({ type: 'part', value: p, label: `Part 「${p}」` }));
      anat.append(pBtn);
    }

    // Live FSRS-6 Confidence Meter
    const dark = isDarkTone();
    const sCol = it.srsTierMeta[dark ? 'darkColor' : 'color'];
    el('d-srs-lbl').textContent = `SRS · ${it.srsTierMeta.label}`;
    el('d-srs-pct').textContent = it.srsTier === 'unseen' ? 'Unseen' : `${it.srsScore}%`;
    el('d-srs-pct').style.color = sCol;
    el('d-srs-fill').style.width = `${it.srsScore}%`;
    el('d-srs-fill').style.background = sCol;
    el('d-srs-sub').textContent = it.srsDetail;

    el('btn-living').textContent = it.isFlagship
      ? `Step inside · Living Scene (${it.flagshipWord}) →`
      : `Step inside · 3D Craft World →`;
    el('btn-spark').textContent = it.srsTier === 'unseen' ? '✦ Add & Quiz SRS' : '✦ Quick SRS Quiz';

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
          renderPoster();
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

  // Hover status bar over poster cells
  const sheet = el('sheet');
  sheet.addEventListener('pointerover', (e) => {
    const cell = e.target.closest('.kp-cell');
    if (!cell) return;
    const it = data.byChar.get(cell.dataset.ch);
    if (!it) return;
    el('hb-k').textContent = it.char;
    el('hb-m').textContent = it.meaning;
    el('hb-r').textContent = it.reading || '—';
    el('hb-meta').textContent = `${it.gradeMeta.label} · ${it.kk || it.jlpt} · ${it.radObj.displayChar} ${it.radObj.jaName || it.radObj.en} · ${it.srsTierMeta.label}`;
    el('hoverbar').classList.add('is-on');
  });
  sheet.addEventListener('pointerleave', () => el('hoverbar').classList.remove('is-on'));
  sheet.addEventListener('click', (e) => {
    const cell = e.target.closest('.kp-cell');
    if (!cell) return;
    showDetail(cell.dataset.ch);
  });

  // Trackpad pinch zoom smoothly on poster stage!
  el('stage').addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const factor = Math.exp(-e.deltaY * 0.01);
    state.zoom = Math.max(0.62, Math.min(2.1, state.zoom * factor));
    applyZoom();
  }, { passive: false });

  // Typeable Smart Filter & Autocomplete
  const searchInput = el('search');
  const acBox = el('ac');
  let acHits = [];

  function runAc() {
    const q = searchInput.value.trim();
    el('clear-search')?.classList?.toggle('is-hidden', !q);
    root.querySelector('[data-act="clear-search"]').classList.toggle('is-hidden', !q);
    if (!q) {
      acBox.classList.add('is-hidden');
      acHits = [];
      return;
    }
    acHits = data.suggestQueries(q);
    acBox.innerHTML = '';
    if (!acHits.length) {
      acBox.innerHTML = `<div style="padding:8px 10px;font-size:12px;color:var(--kp-ink-soft)">Press Enter to filter poster for "${q}"</div>`;
      acBox.classList.remove('is-hidden');
      return;
    }
    acHits.forEach((h) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'kp-ac-row';
      row.innerHTML = `
        <span class="kp-ac-badge">${h.badge}</span>
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${h.title}</span>
        ${h.count != null ? `<span class="kp-ac-cnt">${h.count}</span>` : ''}
      `;
      row.addEventListener('click', () => applyAcHit(h));
      acBox.append(row);
    });
    acBox.classList.remove('is-hidden');
  }

  function applyAcHit(h) {
    acBox.classList.add('is-hidden');
    if (h.kind === 'filter') {
      if ((h.type === 'kanken' && (h.value === '1級' || h.value === '準1級')) || (h.type === 'grade' && h.value === 'ext')) {
        state.includeBeyondJoyo = true;
      }
      if (h.type === 'srs') state.colorBy = 'srs';
      setFilter({ type: h.type, value: h.value, label: h.title });
    } else if (h.kind === 'kanji' && h.item) {
      if (!h.item.isJoyo) state.includeBeyondJoyo = true;
      setFilter({ type: 'all', value: null, label: '' });
      showDetail(h.item.char);
      requestAnimationFrame(() => {
        root.querySelector(`.kp-cell[data-ch="${h.item.char}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  }

  searchInput.addEventListener('input', runAc);
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (acHits.length) applyAcHit(acHits[0]);
      else if (searchInput.value.trim()) {
        acBox.classList.add('is-hidden');
        setFilter({ type: 'text', value: searchInput.value.trim(), label: `"${searchInput.value.trim()}"` });
      }
    } else if (e.key === 'Escape') {
      acBox.classList.add('is-hidden');
      searchInput.blur();
    }
  });

  // Main UI delegation
  el('sel-order').addEventListener('change', (e) => {
    state.orderBy = e.target.value;
    if (state.sheetMode === 'wall' && (state.orderBy === 'radical' || state.orderBy === 'kanken' || state.orderBy === 'grade')) {
      // Keep user's explicit poster choice, just remix immediately!
    }
    renderPoster();
  });
  el('sel-color').addEventListener('change', (e) => {
    state.colorBy = e.target.value;
    renderPoster();
  });

  root.addEventListener('click', (e) => {
    const popBtn = e.target.closest('[data-pop]');
    if (popBtn) {
      const which = popBtn.dataset.pop;
      const pop = el(`pop-${which}`);
      const wasHidden = pop.classList.contains('is-hidden');
      closeAllPops();
      if (wasHidden) {
        if (which === 'grades') buildGradeMenu();
        else if (which === 'kanken') buildKankenMenu();
        else if (which === 'radicals') buildRadicalsMenu();
        pop.classList.remove('is-hidden');
      }
      return;
    }

    const sheetBtn = e.target.closest('[data-sheet]');
    if (sheetBtn) {
      state.sheetMode = sheetBtn.dataset.sheet;
      root.querySelectorAll('[data-sheet]').forEach((b) => b.classList.toggle('is-active', b === sheetBtn));
      renderPoster();
      return;
    }

    const fmBtn = e.target.closest('[data-fmode]');
    if (fmBtn) {
      state.filterMode = fmBtn.dataset.fmode;
      root.querySelectorAll('[data-fmode]').forEach((b) => b.classList.toggle('is-active', b === fmBtn));
      renderPoster();
      return;
    }

    const zBtn = e.target.closest('[data-zoom]');
    if (zBtn) {
      const act = zBtn.dataset.zoom;
      if (act === 'fit') fitWholePoster();
      else if (act === 'in') { state.zoom = Math.min(2.1, state.zoom * 1.18); applyZoom(); }
      else if (act === 'out') { state.zoom = Math.max(0.62, state.zoom / 1.18); applyZoom(); }
      return;
    }

    const actBtn = e.target.closest('[data-act]');
    if (!actBtn) return;
    const act = actBtn.dataset.act;

    if (act === 'close') close();
    else if (act === 'clear-search') {
      searchInput.value = '';
      acBox.classList.add('is-hidden');
      root.querySelector('[data-act="clear-search"]').classList.add('is-hidden');
      if (state.filter.type === 'text') setFilter({ type: 'all', value: null, label: '' });
    } else if (act === 'clear-filter') {
      searchInput.value = '';
      root.querySelector('[data-act="clear-search"]').classList.add('is-hidden');
      setFilter({ type: 'all', value: null, label: '' });
    } else if (act === 'toggle-srs') {
      if (state.colorBy === 'srs') {
        state.colorBy = 'mono';
        if (state.filter.type === 'srs') state.filter = { type: 'all', value: null, label: '' };
      } else {
        state.colorBy = 'srs';
      }
      renderPoster();
    } else if (act === 'toggle-ext') {
      state.includeBeyondJoyo = !state.includeBeyondJoyo;
      renderPoster();
    } else if (act === 'close-detail') {
      state.selectedChar = null;
      el('detail').classList.add('is-hidden');
      root.querySelectorAll('.kp-cell.is-selected').forEach((n) => n.classList.remove('is-selected'));
    } else if (act === 'open-living' && state.selectedChar) {
      const it = data.byChar.get(state.selectedChar);
      const targetText = it?.isFlagship && it.flagshipWord ? it.flagshipWord : state.selectedChar;
      host.openLivingWorld?.(targetText, () => {
        renderPoster();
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
    if (!e.target.closest('.kp-menu-wrap')) closeAllPops();
    if (!e.target.closest('.kp-search-wrap')) acBox.classList.add('is-hidden');
  });
  window.addEventListener('keydown', (e) => {
    if (state.open && e.key === 'Escape') {
      if (!acBox.classList.contains('is-hidden')) { acBox.classList.add('is-hidden'); return; }
      close();
    }
  });

  // Sync automatically if user switches theme seal (藍) or switches Bunki tab (Read / Learn / Words / Me)
  const obs = new MutationObserver(() => {
    syncTone();
    if (state.open && document.body.dataset.view !== 'drift') close();
    else if (state.open) renderPoster();
  });
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  obs.observe(document.body, { attributes: true, attributeFilter: ['data-view'] });

  function open(opts = {}) {
    state.open = true;
    if (opts.filter) state.filter = opts.filter;
    if (opts.colorBy) state.colorBy = opts.colorBy;
    if (opts.orderBy) state.orderBy = opts.orderBy;
    root.classList.remove('is-hidden');
    document.documentElement.setAttribute('data-poster-open', '1');
    // Pause background WebGL sky while poster is open to keep fan & GPU silent!
    if (window.__SKY__?.setPaused) window.__SKY__.setPaused(true);
    applyZoom();
    renderPoster();
  }

  function close() {
    state.open = false;
    closeAllPops();
    acBox.classList.add('is-hidden');
    root.classList.add('is-hidden');
    document.documentElement.removeAttribute('data-poster-open');
    if (window.__SKY__?.setPaused) window.__SKY__.setPaused(false);
  }

  // Listen for the 表 stamp inside main's Living Sky!
  window.addEventListener('bunki:open-poster', (e) => {
    if (state.open) close();
    else open(e?.detail || {});
  });

  mountedPoster = {
    open,
    close,
    isOpen: () => state.open,
    setFilter,
    setColorBy(c) { state.colorBy = c; renderPoster(); },
    setOrderBy(o) { state.orderBy = o; renderPoster(); },
    setSheetMode(m) {
      state.sheetMode = m;
      root.querySelectorAll('[data-sheet]').forEach((b) => b.classList.toggle('is-active', b.dataset.sheet === m));
      renderPoster();
    },
    showDetail,
    data,
    state,
  };
  window.__BUNKI_POSTER__ = mountedPoster;
  return mountedPoster;
}
