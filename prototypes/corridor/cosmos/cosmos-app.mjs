// BUNKI Cosmos (宇宙) — Interactive 2026 App Shell & Living World / FSRS-6 Bridge
// Connects the 3D Three.js Kanji Cosmos + 4-Sided Kyoto Tower directly to:
//   - Live Bunki D.kanji, D.radInfo, D.dict, D.kanjiWords, S.srs (FSRS-6)
//   - Gamified Quick Recall Spark (lights up stars with golden shockwaves + real FSRS-6 sync)
//   - Infinite Recursive Exploration (Meaning Siblings, Shared-Part Cousins, Everyday Words)
//   - Seamless 1-Tap & Pinch-Through dive straight into our Living World 3D Craft & Shin-Hanga Stories!

import { buildCosmosData } from './cosmos-data.mjs';
import { CosmosEngine } from './cosmos-engine.mjs';
import { LwAudio } from '../living-world/lw-foley.mjs';

const HERE = new URL('.', import.meta.url);
const SEARCH_SVG = `<svg class="cs-search-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;
const SPK_SVG = `<svg class="cs-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>`;

function ensureCss() {
  const existing = document.querySelector('link[data-cosmos-css]');
  if (existing) return existing.sheet ? Promise.resolve() : new Promise((ok) => { existing.addEventListener('load', ok, { once: true }); setTimeout(ok, 400); });
  return new Promise((ok) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('cosmos.css', HERE).href;
    link.dataset.cosmosCss = '';
    link.addEventListener('load', () => ok(), { once: true });
    link.addEventListener('error', () => ok(), { once: true });
    document.head.append(link);
    setTimeout(ok, 600);
  });
}

let mountedApp = null;

export async function mountBunkiCosmos(host) {
  if (mountedApp) return mountedApp;
  window.__bunkiSkyMount = 'cosmos';
  await ensureCss();

  const data = buildCosmosData(host);
  const audio = new LwAudio();
  audio.init();

  const root = document.createElement('section');
  root.id = 'bunki-cosmos-root';
  root.setAttribute('aria-label', 'Bunki 3D Kanji Cosmos');
  root.innerHTML = `
    <canvas class="cs-canvas" data-el="canvas"></canvas>
    <div class="cs-hover-tag" data-el="hover-tag" aria-hidden="true">
      <span class="cs-ht-k" data-el="ht-k" lang="ja"></span>
      <span class="cs-ht-r" data-el="ht-r" lang="ja"></span>
      <span class="cs-ht-m" data-el="ht-m"></span>
      <span class="cs-ht-lv" data-el="ht-lv"></span>
    </div>

    <header class="cs-top">
      <div class="cs-brand">
        <span class="cs-brand-mark">宙</span>
        <span class="cs-brand-name">Bunki Cosmos</span>
        <span class="cs-brand-stat" data-el="stat-pill"></span>
      </div>

      <div class="cs-center-group">
        <div class="cs-modes" role="tablist" aria-label="Cosmos views">
          <button type="button" class="cs-mode-btn is-active" data-mode="galaxy">Galaxy</button>
          <button type="button" class="cs-mode-btn" data-mode="tower">Kyoto Tower</button>
          <button type="button" class="cs-mode-btn" data-mode="mysky">My Sky</button>
        </div>
        <div class="cs-search-wrap">
          ${SEARCH_SVG}
          <input type="text" class="cs-search" data-el="search" placeholder="Search kanji, meaning, or romaji…" autocomplete="off" spellcheck="false" />
          <div class="cs-search-drop is-hidden" data-el="search-drop"></div>
        </div>
      </div>

      <div class="cs-actions">
        <button type="button" class="cs-btn is-gold is-hidden" data-act="tower-color" data-el="btn-tower-color">Reveal Color Wave</button>
        <button type="button" class="cs-btn" data-act="sfx" data-el="btn-sfx">SFX Off</button>
        <button type="button" class="cs-btn" data-act="reset" title="Reset camera view">Reset</button>
      </div>
    </header>

    <aside class="cs-card is-hidden" data-el="card" aria-label="Selected kanji explorer">
      <div class="cs-card-top">
        <div class="cs-hero-wrap">
          <div class="cs-hero-glyph" data-el="c-glyph" lang="ja"></div>
          <div class="cs-hero-meta">
            <div class="cs-hero-mean" data-el="c-mean"></div>
            <div class="cs-hero-read" data-el="c-read" lang="ja"></div>
            <div class="cs-hero-badges" data-el="c-badges"></div>
          </div>
        </div>
        <button type="button" class="cs-card-x" data-act="close-card" aria-label="Close panel">×</button>
      </div>

      <div class="cs-anatomy" data-el="c-anatomy"></div>

      <div class="cs-cta-stack">
        <button type="button" class="cs-cta-main" data-act="step-inside" data-el="btn-step">Step inside · Living World →</button>
        <div class="cs-cta-row">
          <button type="button" class="cs-cta-sec" data-act="spark-toggle" data-el="btn-spark">✦ Light this star</button>
          <button type="button" class="cs-cta-sec" data-act="hear-star">${SPK_SVG}<span>Hear</span></button>
        </div>
      </div>

      <div class="cs-spark is-hidden" data-el="spark-box">
        <div class="cs-spark-q" data-el="spark-q"></div>
        <div class="cs-spark-opts" data-el="spark-opts"></div>
        <div class="cs-spark-fb" data-el="spark-fb"></div>
      </div>

      <div class="cs-sec" data-el="sec-rad">
        <div class="cs-sec-title" data-el="sec-rad-title">Same meaning family</div>
        <div class="cs-kin-grid" data-el="c-rad-sibs"></div>
      </div>

      <div class="cs-sec" data-el="sec-sound">
        <div class="cs-sec-title" data-el="sec-sound-title">Shared shape / sound cousins</div>
        <div class="cs-kin-grid" data-el="c-sound-sibs"></div>
      </div>

      <div class="cs-sec" data-el="sec-words">
        <div class="cs-sec-title">Everyday words with this kanji</div>
        <div class="cs-word-list" data-el="c-words"></div>
      </div>

      <button type="button" class="cs-cta-sec" data-act="open-page" style="width:100%;margin-top:auto">Open full Bunki kanji page ›</button>
    </aside>

    <footer class="cs-bottom">
      <div class="cs-filters" data-el="filters" role="group" aria-label="Filter stars">
        <button type="button" class="cs-fbtn is-active" data-filter="all" data-el="btn-all">All ${data.stars.length.toLocaleString()}</button>
        <button type="button" class="cs-fbtn" data-filter="N5">N5</button>
        <button type="button" class="cs-fbtn" data-filter="N4">N4</button>
        <button type="button" class="cs-fbtn" data-filter="N3">N3</button>
        <button type="button" class="cs-fbtn" data-filter="N2">N2</button>
        <button type="button" class="cs-fbtn" data-filter="N1">N1</button>
        <button type="button" class="cs-fbtn is-due" data-filter="due" data-el="btn-due">Lit (0)</button>
      </div>
      <div class="cs-guide-pill" data-el="guide">Drag to orbit · Two fingers to glide · Pinch to zoom · Click any star to explore</div>
    </footer>
  `;

  document.body.append(root);
  const el = (n) => root.querySelector(`[data-el="${n}"]`);

  let selectedStar = null;
  let towerColorOn = false;

  const engine = new CosmosEngine(el('canvas'), data, {
    onHover(hit) {
      const tag = el('hover-tag');
      if (!hit) { tag.classList.remove('is-on'); return; }
      const s = hit.star;
      el('ht-k').textContent = s.char;
      el('ht-r').textContent = s.reading || '—';
      el('ht-m').textContent = s.meaning;
      el('ht-lv').textContent = s.level;
      tag.style.left = `${hit.screen.x}px`;
      tag.style.top = `${hit.screen.y}px`;
      tag.classList.add('is-on');
    },
    onSelect(star) {
      if (star) {
        audio.playKoto(star.realmIdx % 6, 0.06);
        showStarCard(star);
      } else {
        hideStarCard();
      }
    },
    onPinchThrough(star) {
      if (!star) return;
      openLivingForStar(star);
    },
  });

  function updateStatsUI() {
    const st = data.syncSrs();
    el('stat-pill').textContent = `${st.lit.toLocaleString()} / ${st.total.toLocaleString()} lit`;
    const dueBtn = el('btn-due');
    dueBtn.textContent = st.due > 0 ? `Due (${st.due})` : `Lit (${st.lit})`;
    dueBtn.dataset.filter = st.due > 0 ? 'due' : 'lit';
    engine.refreshStates();
    if (engine.mode === 'mysky') engine.syncMySkyPositions?.();
  }

  function openLivingForStar(star) {
    const targetText = star.isFlagship && star.flagshipWord ? star.flagshipWord : star.char;
    host.openLivingWorld?.(targetText, () => {
      updateStatsUI();
      if (selectedStar) showStarCard(selectedStar);
    });
  }

  function hideStarCard() {
    selectedStar = null;
    el('card').classList.add('is-hidden');
    el('spark-box').classList.add('is-hidden');
  }

  function showStarCard(star) {
    selectedStar = star;
    const card = el('card');
    card.style.setProperty('--cs-accent', star.radMeta.color);
    card.classList.remove('is-hidden');
    el('spark-box').classList.add('is-hidden');

    el('c-glyph').textContent = star.char;
    el('c-mean').textContent = star.meaning;
    const rdParts = [];
    if (star.kun.length) rdParts.push(star.kun.slice(0, 2).join('・'));
    if (star.on.length) rdParts.push(star.on.slice(0, 2).join('・'));
    el('c-read').textContent = rdParts.join('  /  ') || '—';

    const badges = el('c-badges');
    const stateCls = star.mastery === 1.5 ? 'is-due' : star.mastery > 0.2 ? 'is-lit' : '';
    badges.innerHTML = `
      <span class="cs-badge">${star.level}</span>
      <span class="cs-badge">${star.strokes} strokes</span>
      <span class="cs-badge ${stateCls}">${star.srsInfo}</span>
    `;

    el('c-anatomy').innerHTML = `
      <span class="cs-rad-chip"><span class="cs-rad-k" lang="ja">${star.radChar}</span><span>${star.radMeta.name}</span></span>
      ${star.otherPart ? `<span style="opacity:.5">+</span><span class="cs-badge" lang="ja">${star.otherPart}</span>` : ''}
      <span style="opacity:.68;margin-left:auto">${star.realm.name}</span>
    `;

    el('btn-step').textContent = star.isFlagship
      ? `Step inside · Living Scene (${star.flagshipWord}) →`
      : `Step inside · 3D Craft World →`;
    el('btn-spark').textContent = star.mastery === 1.5
      ? '✦ Rekindle due star'
      : star.mastery > 0.2 ? '✦ Quick review' : '✦ Light this star';

    const { radSiblings, soundCousins, words } = data.getNeighbors(star);

    // 1) Meaning siblings (click flies smoothly across 3D cosmos!)
    el('sec-rad-title').textContent = `Same meaning family (${star.radChar} ${star.radMeta.name})`;
    const radBox = el('c-rad-sibs');
    radBox.innerHTML = '';
    el('sec-rad').classList.toggle('is-hidden', radSiblings.length === 0);
    for (const s of radSiblings.slice(0, 6)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cs-kin-btn';
      b.style.setProperty('--k-col', s.radMeta.soft || s.radMeta.color);
      b.innerHTML = `<span class="cs-kin-k" lang="ja">${s.char}</span><span>${s.meaning}</span>`;
      b.addEventListener('click', () => {
        audio.playKoto(s.realmIdx % 6, 0.06);
        engine.focusStar(s.idx);
        showStarCard(s);
      });
      radBox.append(b);
    }

    // 2) Shared-part / sound cousins
    el('sec-sound-title').textContent = star.otherPart ? `Shares part "${star.otherPart}"` : 'Shared shape cousins';
    const sndBox = el('c-sound-sibs');
    sndBox.innerHTML = '';
    el('sec-sound').classList.toggle('is-hidden', soundCousins.length === 0);
    for (const s of soundCousins.slice(0, 5)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cs-kin-btn';
      b.style.setProperty('--k-col', '#f0c870');
      b.innerHTML = `<span class="cs-kin-k" lang="ja">${s.char}</span><span>${s.meaning}</span>`;
      b.addEventListener('click', () => {
        audio.playKoto(4, 0.06);
        engine.focusStar(s.idx);
        showStarCard(s);
      });
      sndBox.append(b);
    }

    // 3) Everyday words with this kanji
    const wBox = el('c-words');
    wBox.innerHTML = '';
    el('sec-words').classList.toggle('is-hidden', words.length === 0);
    for (const w of words.slice(0, 4)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cs-word-btn';
      b.innerHTML = `<span><span class="cs-word-ja" lang="ja">${w.word}</span><span class="cs-word-rd" lang="ja">${w.reading}</span></span><span class="cs-word-en">${w.meaning}</span>`;
      b.addEventListener('click', () => {
        host.openEntry?.('word', w.word);
      });
      wBox.append(b);
    }
  }

  // Gamified 1-Tap Quick Recall Spark -> Celebratory Golden Burst + Real Bunki FSRS-6 Sync!
  function openQuickSpark(star) {
    const box = el('spark-box');
    box.classList.remove('is-hidden');
    el('spark-q').textContent = `Quick spark: which reading belongs to ${star.char} ("${star.meaning}")?`;
    el('spark-fb').textContent = '';

    const correct = star.reading || star.on[0] || star.kun[0] || 'かん';
    const distractors = host.findReadingDistractors?.(correct, 3, true) || ['しん', 'せい', 'こう'];
    const opts = [...new Set([correct, ...distractors])].slice(0, 4).sort(
      (a, b) => ((a.charCodeAt(0) + star.char.charCodeAt(0)) % 11) - ((b.charCodeAt(0) + star.char.charCodeAt(0)) % 11),
    );

    const optBox = el('spark-opts');
    optBox.innerHTML = '';
    let solved = false;
    for (const rd of opts) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cs-spark-btn';
      b.textContent = rd;
      b.addEventListener('click', async () => {
        if (solved) return;
        if (rd === correct) {
          solved = true;
          b.classList.add('is-right');
          engine.triggerBurst(star.idx);
          audio.playKoto(5, 0.10);
          audio.speak(star.char);
          el('spark-fb').textContent = `Star awakened! Syncing ${star.char} with Bunki FSRS-6…`;
          const ok = await host.lightStarInFsrs?.(star.char, correct);
          updateStatsUI();
          if (selectedStar?.char === star.char) {
            const refreshed = data.byChar.get(star.char);
            if (refreshed) {
              // Keep spark feedback visible while updating status badges
              el('c-badges').innerHTML = `
                <span class="cs-badge">${refreshed.level}</span>
                <span class="cs-badge">${refreshed.strokes} strokes</span>
                <span class="cs-badge is-lit">${refreshed.srsInfo}</span>
              `;
            }
          }
          el('spark-fb').textContent = ok
            ? `✦ ${star.char} (${correct}) is now lit in your Bunki Review schedule!`
            : `✦ Nice recall! ${star.char} reads "${correct}".`;
        } else {
          b.classList.add('is-wrong');
          audio.playWoodblock(280, 0.06);
          el('spark-fb').textContent = `Not "${rd}" — try another reading or tap Hear.`;
        }
      });
      optBox.append(b);
    }
  }

  // Search dropdown -> click flies camera cleanly across 3D space!
  const searchInput = el('search');
  const searchDrop = el('search-drop');
  searchInput.addEventListener('input', () => {
    const q = searchInput.value.trim();
    if (!q) { searchDrop.classList.add('is-hidden'); searchDrop.innerHTML = ''; return; }
    const hits = data.search(q);
    if (!hits.length) {
      searchDrop.innerHTML = `<div style="padding:10px;font-size:12px;opacity:.65;text-align:center">No kanji match "${q}"</div>`;
      searchDrop.classList.remove('is-hidden');
      return;
    }
    searchDrop.innerHTML = '';
    for (const s of hits) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'cs-srow';
      row.innerHTML = `
        <span class="cs-srow-k" style="color:${s.radMeta.soft || s.realm.color}" lang="ja">${s.char}</span>
        <span class="cs-srow-main">
          <span class="cs-srow-m">${s.meaning}</span>
          <span class="cs-srow-r" lang="ja">${s.reading || '—'} · ${s.radChar} ${s.radMeta.name}</span>
        </span>
        <span class="cs-srow-lv">${s.level}</span>
      `;
      row.addEventListener('click', () => {
        searchDrop.classList.add('is-hidden');
        searchInput.value = '';
        engine.focusStar(s.idx);
        showStarCard(s);
        audio.playKoto(s.realmIdx % 6, 0.06);
      });
      searchDrop.append(row);
    }
    searchDrop.classList.remove('is-hidden');
  });
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const first = searchDrop.querySelector('.cs-srow');
      if (first) { e.preventDefault(); first.click(); }
    } else if (e.key === 'Escape') {
      searchDrop.classList.add('is-hidden');
      searchInput.blur();
    }
  });
  document.addEventListener('click', (e) => {
    if (!root.contains(e.target) || !e.target.closest('.cs-search-wrap')) searchDrop.classList.add('is-hidden');
  });

  // Main click delegation
  root.addEventListener('click', (e) => {
    const modeBtn = e.target.closest('[data-mode]');
    if (modeBtn) {
      const m = modeBtn.dataset.mode;
      root.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('is-active', b === modeBtn));
      engine.setMode(m);
      hideStarCard();
      el('btn-tower-color').classList.toggle('is-hidden', m !== 'tower');
      if (m === 'tower') {
        el('guide').textContent = 'Drag to orbit all 4 sides · Pinch into any face · Tap Reveal Color Wave for the Kyoto flash';
      } else if (m === 'mysky') {
        el('guide').textContent = 'Your illuminated FSRS stars shine in front · N5 → N1 horizons wait behind';
      } else {
        el('guide').textContent = 'Drag to orbit · Two fingers to glide · Pinch to zoom · Click any star to explore';
      }
      audio.playWoodblock(540, 0.06);
      return;
    }

    const fBtn = e.target.closest('[data-filter]');
    if (fBtn) {
      root.querySelectorAll('[data-filter]').forEach((b) => b.classList.toggle('is-active', b === fBtn));
      engine.refreshStates(fBtn.dataset.filter);
      return;
    }

    const actEl = e.target.closest('[data-act]');
    if (!actEl) return;
    const act = actEl.dataset.act;

    if (act === 'tower-color') {
      towerColorOn = !towerColorOn;
      engine.setTowerColor(towerColorOn);
      el('btn-tower-color').textContent = towerColorOn ? 'Return to Ivory Ink' : 'Reveal Color Wave';
      audio.playKoto(towerColorOn ? 5 : 1, 0.08);
    } else if (act === 'sfx') {
      const on = audio.setEnabled(!audio.enabled);
      el('btn-sfx').textContent = on ? 'SFX On' : 'SFX Off';
      if (on) audio.playKoto(3, 0.07);
    } else if (act === 'reset') {
      engine.resetView();
      hideStarCard();
    } else if (act === 'close-card') {
      engine.focusStar(-1);
      hideStarCard();
    } else if (act === 'step-inside' && selectedStar) {
      openLivingForStar(selectedStar);
    } else if (act === 'spark-toggle' && selectedStar) {
      openQuickSpark(selectedStar);
    } else if (act === 'hear-star' && selectedStar) {
      audio.speak(selectedStar.flagshipWord || selectedStar.reading || selectedStar.char);
    } else if (act === 'open-page' && selectedStar) {
      host.openEntry?.('kanji', selectedStar.char);
    }
  });

  // Sync cleanly with Bunki's view router: visible ONLY on first screen (`data-view="drift"`) when no `#sheet` is open!
  function syncVisibility() {
    const isDrift = document.body.dataset.view === 'drift';
    const sheet = document.getElementById('sheet');
    const sheetOpen = Boolean(sheet && sheet.getClientRects().length > 0 && getComputedStyle(sheet).visibility !== 'hidden');
    const lensOpen = document.documentElement.hasAttribute('data-lens-open');
    const active = isDrift && !sheetOpen && !lensOpen;

    root.classList.toggle('is-hidden', !active);
    document.documentElement.setAttribute('data-cosmos-active', active ? '1' : '0');
    engine.paused = !active;
    if (active) {
      engine.resize();
      updateStatsUI();
    }
  }

  const mo = new MutationObserver(() => syncVisibility());
  mo.observe(document.body, { attributes: true, attributeFilter: ['data-view', 'class'], childList: true, subtree: false });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-lens-open'] });
  // Also observe #app so opening/closing #sheet immediately pauses/resumes Cosmos
  const appEl = document.getElementById('app');
  if (appEl) mo.observe(appEl, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'] });

  updateStatsUI();
  syncVisibility();

  mountedApp = {
    root,
    engine,
    data,
    syncVisibility,
    updateStatsUI,
    focusChar(ch) {
      const s = data.byChar.get(ch);
      if (s) { engine.focusStar(s.idx); showStarCard(s); }
    },
    destroy() {
      mo.disconnect();
      engine.destroy();
      audio.destroy();
      root.remove();
      document.documentElement.removeAttribute('data-cosmos-active');
      mountedApp = null;
    },
  };
  window.__BUNKI_COSMOS__ = mountedApp;
  return mountedApp;
}
