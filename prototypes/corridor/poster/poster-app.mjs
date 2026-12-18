// BUNKI Interactive Kanji Wall (漢字一覧表) — Spatial Typographic Studio & FSRS-6 Atlas
// Pure monochrome black-on-washi museum print by default.
// Features:
// • 650ms spring-physics FLIP morphing across 9 logical remixes (Grade, Kanken, Radical, Freq, Shared readings, Shape, JLPT, Strokes, SRS)
// • 9 Nippon-mineral-pigment logical color gradations + 4 museum paper stocks
// • 3-stage Semantic Zoom (Whole 2,133-Kanji Wall -> Reading/Meaning -> Full Specimen Cards ON the sheet)
// • Real-time Relational X-Ray (Shared-part on-reading peers, Radical Siblings, Compound Word Partners)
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
  SCALE_METRICS,
  KANA_ROWS,
} from './poster-data.mjs';
import { createPosterCanvas } from './poster-canvas.mjs';
import { gradesFor, learningLevel, levelPicker } from '../modules/learning-level.mjs';
import { createStrokeBox, isReducedMotionPreferred } from '../modules/stroke-player.mjs';
import { createPosterGames } from './poster-games.mjs';
import { createPosterPractice } from './poster-practice.mjs';
import { LwAudio } from '../living-world/lw-foley.mjs';

const HERE = new URL('.', import.meta.url);
const DARK_THEMES = new Set(['yoru', 'rokusho', 'nami', 'hakuu', 'kaku']);
const SEARCH_SVG = `<svg class="kp-search-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;
const REMIX_REALM_JA = {
  people: '人と体', mind: '言葉と心', hand: '手と行い', nature: '水・大地・空',
  life: '草木と生き物', craft: '糸と食', house: '家・道具・道', marks: '数と印',
};

// The same controls stand in the margin on a wide sheet and unfold in
// named groups on a phone. Their click actions still belong to the Wall.
function wallWorkbench(bar, stocks) {
  const find = selector => bar.querySelector(selector);
  const view = find('.kp-distance .kp-open');
  const tools = find('.kp-materials .kp-open');
  const views = [...bar.querySelectorAll('[data-alt]')];
  const papers = [...bar.querySelectorAll('[data-paper-id]')];
  const visible = node => !!node?.getClientRects().length;
  const here = node => node?.closest?.('.kp-distance, .kp-materials');
  const pressed = (button, on) => {
    if (button.getAttribute('aria-pressed') !== String(on)) {
      button.setAttribute('aria-pressed', String(on));
    }
    button.classList.toggle('is-active', on);
  };
  const first = button => button.nextElementSibling.querySelector(
    '[data-alt][aria-pressed="true"], [data-paper-id][aria-pressed="true"]'
  ) || button.nextElementSibling.querySelector('button');
  let owner = null, last = null, altitude = 0;
  const close = (restore = false) => {
    const old = owner;
    owner = null;
    if (old) {
      old.setAttribute('aria-expanded', 'false');
      if (restore && visible(old)) old.focus({ preventScroll: true });
    }
  };
  const room = () => {
    if (!owner) return;
    const top = bar.getBoundingClientRect().top;
    // The native voice and look controls float above ordinary Atlas. Let
    // the tray scroll before its first action can slide underneath them.
    let edge = 0;
    if (!bar.closest('[data-fullscreen="1"]')) {
      for (const node of bar.ownerDocument.querySelectorAll('#ginga-symbol + .ear-spot, body > #bunki-look-seal')) {
        const rect = node.getBoundingClientRect();
        if (rect.width && rect.height && rect.top < top) edge = Math.max(edge, rect.bottom);
      }
    }
    bar.style.setProperty('--kp-room', Math.max(56, Math.floor(top - edge) - 8) + 'px');
  };
  const reflow = () => {
    if (owner && !visible(owner)) close();
    room();
    // Never strand focus when the inspector, large type or rotation changes
    // the available room. Leave it alone when it has moved elsewhere.
    if (!last || visible(last) || !visible(bar)) return;
    const active = bar.ownerDocument.activeElement;
    if (active && active !== last && active !== bar.ownerDocument.body) return;
    const opener = here(last)?.querySelector('.kp-open');
    if (opener) (visible(opener) ? opener : first(opener))?.focus({ preventScroll: true });
  };
  const leave = e => {
    if (!owner && !last) return;
    if (!bar.contains(e.target)) { last = null; close(); }
    else if (owner && !owner.parentElement.contains(e.target)) close();
  };
  bar.ownerDocument.addEventListener('pointerdown', leave, true);
  bar.ownerDocument.addEventListener('focusin', leave, true);
  bar.addEventListener('focusin', e => { last = e.target; });
  bar.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button === view || button === tools) {
      const same = owner === button;
      close(same);
      if (same || !visible(button)) return;
      owner = button;
      room();
      owner.setAttribute('aria-expanded', 'true');
      const start = owner === view ? first(view) : owner.nextElementSibling.querySelector('button');
      start?.focus({ preventScroll: true });
      start?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else if (button.hasAttribute('data-alt') || button.hasAttribute('data-paper-id')) close(true);
  });
  bar.addEventListener('keydown', e => {
    if (!owner || e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      const list = [...owner.nextElementSibling.querySelectorAll('button')];
      const step = ['ArrowUp','ArrowLeft'].includes(e.key) ? -1 : 1;
      const i = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 :
        (Math.max(0, list.indexOf(e.target)) + list.length + step) % list.length;
      e.preventDefault();
      e.stopPropagation();
      list[i]?.focus();
    } else if (['/', 'f', 'g', 'p', '0', '=', '+', '-'].includes(e.key.toLowerCase())) {
      close(true); // the existing Wall shortcut still owns the action
    }
  });
  function camera(stage) {
    if (stage === altitude) return;
    altitude = stage;
    views.forEach(b => pressed(b, Number(b.dataset.alt) === stage));
    view.setAttribute('aria-label', view.textContent + ' · ' + views[stage].textContent);
  }
  function sync(english, paper, marks, sound) {
    const t = (en, ja) => english ? en : ja;
    bar.lang = t('en', 'ja');
    bar.setAttribute('aria-label', t('Wall controls', '一覧の操作'));
    find('.kp-magnification').setAttribute('aria-label', t('Zoom', '倍率'));
    const fit = find('[data-zoom="fit"]');
    fit.textContent = t('Fit', '標準');
    fit.title = t('Fit the wall (F)', '標準の大きさに戻す (F)');
    find('[data-zoom="out"]').setAttribute('aria-label', t('Zoom out','縮小'));
    find('[data-zoom="in"]').setAttribute('aria-label', t('Zoom in','拡大'));
    view.textContent = t('View','表示');
    view.nextElementSibling.setAttribute('aria-label', t('Detail level','表示の細かさ'));
    const labels = t(['Wall','Gloss','Cards','Microscope'],['一覧','意味','カード','細部']);
    views.forEach(b => { b.textContent = labels[Number(b.dataset.alt)]; });
    view.setAttribute('aria-label', view.textContent + ' · ' + labels[altitude]);
    tools.textContent = t('Tools','道具');
    tools.title = t('Paper, study marks and sound','用紙・学習の印・音');
    tools.setAttribute('aria-label', tools.textContent + ' · ' + tools.title);
    tools.nextElementSibling.setAttribute('aria-label', tools.title);
    find('.kp-paper-pills').setAttribute('aria-label', t('Paper','用紙'));
    for (const b of papers) {
      const stock = stocks.find(p => p.id === b.dataset.paperId);
      b.lastElementChild.textContent = t(stock.label,stock.ja);
      pressed(b, stock.id === paper.id);
    }
    for (const [key, name, on] of [['marks',t('Study marks','学習の印'),marks],
      ['sound',t('Sound','音'),sound]]) {
      const b = find('[data-el="btn-' + key + '"]');
      b.firstElementChild.textContent = name;
      b.lastElementChild.textContent = on ? t('On','オン') : t('Off','オフ');
      pressed(b, on);
      b.classList.toggle('is-on', on);
    }
  }
  return { sync, camera, reflow, close, reset() { last = null; close(); }, view, tools };
}

function ensureCss() {
  const existing = document.querySelector('link[data-poster-css]');
  if (existing?.sheet) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const link = existing || document.createElement('link');
    const finish = () => {
      clearTimeout(expiry);
      link.removeEventListener('load', ready);
      link.removeEventListener('error', failed);
    };
    const ready = () => { finish(); resolve(); };
    const failed = () => {
      finish();
      link.remove(); // A failed link receives no further load events. Retry with a fresh one.
      reject(Error('Kanji poster stylesheet unavailable'));
    };
    const expiry = setTimeout(() => link.sheet ? ready() : failed(), 8000);
    link.addEventListener('load', ready);
    link.addEventListener('error', failed);
    if (!existing) {
      link.rel = 'stylesheet';
      link.href = new URL('poster.css', HERE).href;
      link.dataset.posterCss = '';
      document.head.append(link);
    }
  });
}

let mountedPoster = null;

export async function mountKanjiPoster(host) {
  if (mountedPoster) return mountedPoster;
  await ensureCss();
  if (mountedPoster) return mountedPoster;
  const root = document.createElement('section');
  const events = new AbortController();
  try {
    mountedPoster = createKanjiPoster(host, root, events.signal);
    window.__BUNKI_POSTER__ = mountedPoster;
    return mountedPoster;
  } catch (error) {
    events.abort();
    root.remove();
    mountedPoster = null;
    throw error;
  }
}

function createKanjiPoster(host, root, signal) {
  const data = buildPosterData(host);
  const SOUND_STORAGE_KEY = 'bunki.poster.sound';
  const savedSound = (() => { try { return localStorage.getItem(SOUND_STORAGE_KEY) === '1'; } catch { return false; } })();
  let audioEngine = null;

  const PAPER_STORAGE_KEY = 'bunki.poster.paper';
  const savedPaper = (() => { try { return localStorage.getItem(PAPER_STORAGE_KEY) || null; } catch { return null; } })();

  const state = {
    open: false,
    orderBy: 'grade',
    colorBy: 'mono',
    showStudyMarks: false,      // Off by default: pure B&W broadsheet! Toggle "My Marks (朱・金)" on demand
    soundEnabled: savedSound,   // Quiet/muted by default!
    sheetMode: 'wall',          // 'wall' | 'grouped' | 'scale'
    scaleBy: 'freq',            // 'freq' | 'words' | 'grade' | 'srs'
    filterMode: 'isolate',      // 'isolate' | 'highlight'
    corpusScope: 'joyo',        // 'joyo' (2,136) | 'kkld' (2,904 Kodansha) | 'all' (5,477+ Full Kanken)
    includeBeyondJoyo: false,   // kept synced with corpusScope !== 'joyo'
    searchMode: 'all',          // 'all' | 'kkld' | 'skip' | 'radical' | 'reading' | 'meaning'
    fullscreen: false,
    elevated: false,
    paperOverride: savedPaper,  // null (follow Bunki theme) | 'washi' | 'ivory' | 'indigo' | 'sumi'
    relationLens: 'none',       // 'none' (calm default!) | 'words' | 'sound' | 'radical' | 'parts'
    filters: [],
    filter: { type: 'all', value: null, label: '' },
    selectedChar: null,
    filterTab: 'skip',
    radPosFilter: 'all',        // 'all' | 'へん' | 'つくり' | 'かんむり' | 'あし' | 'たれ' | 'にょう' | 'かまえ' | '独立'
    radSortMode: 'freq',        // 'freq' | 'dict' (Kangxi 1画→17画)
    skipDraft: { pat: '', s1: '', s2: '' },
    skipIncludeAlts: true,      // Include Kodansha KKLD cross-ref / misclassification codes!
    readingRow: 'あ',
    readingKind: 'all',         // 'all' | 'on' | 'kun'
    enLetter: 'A',
    kkldStart: 1,
    gatherOpen: false,
    strokeNumbers: isReducedMotionPreferred(),
    drill: null,
    huntSavedState: null,
    returnSnapshot: null,       // Exact Wall snapshot saved before opening word/kanji entry, Living World, or 筆
    pendingEntryReturn: false,  // Auto-restore Wall when learner returns to drift from an entry opened from the Wall
    wordFocus: null,            // Whole-word focus: { word, reading, meaning, chars[] } (never split into a kanji)
    exactExtras: false,         // An explicit lookup temporarily adds glyphs beyond the current slice
    skyVisit: null,             // The one accepted Sky handoff whose return may restore this Wall
    wallEpoch: 0,               // Invalidates deferred camera/enrich work after a newer open or close
  };

  function ensureAudio() {
    if (!state.soundEnabled) return null;
    if (!audioEngine) {
      audioEngine = new LwAudio();
      audioEngine.init();
    }
    return audioEngine;
  }

  const audio = {
    playKoto(idx, vol) { if (state.soundEnabled) ensureAudio()?.playKoto?.(idx, vol); },
    playWoodblock(freq, vol) { if (state.soundEnabled) ensureAudio()?.playWoodblock?.(freq, vol); },
  };

  root.id = 'bunki-poster-root';
  root.className = 'is-hidden';
  root.dataset.elevated = '0';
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
            <button type="button" class="kp-smode-btn" data-pop="smode" data-el="btn-smode" title="Choose how to search (All, KKLD #, SKIP, Radical, Reading, A–Z)">
              <span data-el="lbl-smode">All</span><span>▾</span>
            </button>
            <div class="kp-pop kp-pop-smode is-hidden" data-el="pop-smode"></div>
            <input type="text" class="kp-search has-smode" data-el="search"
              aria-label="Search the kanji wall"
              placeholder="Search"
              autocomplete="off" spellcheck="false" />
            <span class="kp-kbd" data-el="kbd-hint">/</span>
            <button type="button" class="kp-search-clr is-hidden" data-act="clear-search" aria-label="Clear search">×</button>
            <div class="kp-ac is-hidden" data-el="ac"></div>
          </div>

          <div class="kp-fs-pill is-hidden" data-el="fs-pill">
            <button type="button" class="kp-btn kp-btn-fs" data-act="toggle-fullscreen" aria-label="Exit fullscreen" title="Exit fullscreen (Esc)">
              <span class="kp-fs-lbl">← Exit Fullscreen (Esc)</span><span class="kp-fs-sym" aria-hidden="true">⤢</span>
            </button>
            <button type="button" class="kp-btn kp-btn-funky" data-act="quick-funky" data-el="btn-fs-funky" aria-label="Funky Remix colors" title="Funky Remix colors">
              <span class="kp-funky-short" aria-hidden="true"></span><span class="kp-fs-lbl">Funky Remix</span>
            </button>
          </div>

          <details class="kp-remix-key is-hidden" data-el="remix-key">
            <summary class="kp-rk-summary" aria-label="Color key">Color key</summary>
          </details>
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
            <button type="button" class="kp-btn" data-pop="color" data-el="btn-color">
              <span class="kp-btn-lbl">Color</span>
              <span class="kp-btn-val" data-el="lbl-color">Monochrome</span>
              <span>▾</span>
            </button>
            <div class="kp-pop is-hidden" data-el="pop-color"></div>
          </div>

          <div class="kp-menu-wrap">
            <button type="button" class="kp-btn" data-pop="filter" data-el="btn-filter" title="Full Multi-Dimensional Dictionary Index (SKIP, KKLD #, Radicals, On/Kun, Strokes, Sound, Grades, A–Z)">
              <span lang="ja">索</span><span>Index</span><span>▾</span>
            </button>
            <div class="kp-pop kp-pop-wide is-hidden" data-el="pop-filter"></div>
          </div>

          <button type="button" class="kp-btn kp-btn-games" data-act="open-games" data-el="btn-games" title="Kyoto Kanji Museum Arcade Games (P)">
            <span lang="ja">遊</span><span>Games</span>
          </button>

          <div class="kp-seg" role="group" aria-label="Poster layout">
            <button type="button" class="kp-seg-btn is-active" data-sheet="wall" title="Pure unbroken uniform broadsheet wall">Wall</button>
            <button type="button" class="kp-seg-btn" data-sheet="grouped" title="Grouped exhibition catalog with headers">Grouped</button>
            <button type="button" class="kp-seg-btn" data-sheet="scale" title="Proportional Scale — size shows Frequency, Word Power, Grade or Mastery!">Scale</button>
          </div>

          <div class="kp-menu-wrap">
            <button type="button" class="kp-btn" data-pop="scope" data-el="btn-ext" title="${document.body.classList.contains('ui-bi') ? 'Switch dictionary scope' : '検索範囲を切り替え'}">${document.body.classList.contains('ui-bi') ? 'Scope' : '範囲'} ▾</button>
            <div class="kp-pop is-hidden" data-el="pop-scope"></div>
          </div>

          <button type="button" class="kp-btn kp-btn-fs" data-act="toggle-fullscreen" data-el="btn-fs" aria-label="Fullscreen Wall" title="Edge-to-Edge Fullscreen Wall (Shift+F)">⛶</button>
        </div>
      </div>

      <div class="kp-scalebar is-hidden" data-el="scalebar"></div>
      <div class="kp-ribbon is-hidden" data-el="ribbon">
        <div class="kp-chips" data-el="chips"></div>
        <div class="kp-legend" data-el="legend"></div>
      </div>
      <div class="kp-journey is-hidden" data-el="journey"></div>
    </header>

    <div class="kp-body">
      <div class="kp-stage" data-el="stage">
        <div class="kp-elev-bar is-hidden" data-el="elev-bar"></div>
        <div class="kp-sky-status is-hidden" data-el="sky-status" role="status" aria-live="polite"></div>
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

        <aside class="kp-word-focus is-hidden" data-el="word-focus" aria-label="Focused word"></aside>

        <div class="kp-drill-card is-hidden" data-el="drill-card">
          <div class="kp-drill-top">
            <span data-el="drill-title">Slice Flash Drill</span>
            <label style="display:inline-flex;align-items:center;gap:4px;font-size:10.5px;cursor:pointer;margin-left:auto;margin-right:8px">
              <input type="checkbox" data-el="drill-save-srs" /> Enroll right answers (Start Review)
            </label>
            <button type="button" class="kp-d-x" style="width:22px;height:22px;font-size:13px" data-act="close-drill" aria-label="Close drill">×</button>
          </div>
          <div class="kp-drill-hero" data-el="drill-hero">
            <div class="kp-drill-k" data-el="drill-k" lang="ja"></div>
            <div>
              <div class="kp-drill-q" data-el="drill-q"></div>
              <div class="kp-drill-sub" data-el="drill-sub"></div>
            </div>
          </div>
          <div class="kp-spark-opts" data-el="drill-opts"></div>
          <div class="kp-drill-done-tray is-hidden" data-el="drill-done-tray"></div>
          <div class="kp-spark-fb" data-el="drill-fb"></div>
        </div>

        <div class="kp-mini-seat">
          <div class="kp-minimap-wrap" title="Click or drag to pan the whole wall">
            <canvas class="kp-minimap" data-el="minimap"></canvas>
          </div>
        </div>
      </div>

      <aside class="kp-detail is-hidden" data-el="detail" aria-label="Kanji specimen inspector">
        <div class="kp-d-top">
          <div class="kp-d-hero">
            <div class="kp-stroke-wrap">
              <div class="kp-stroke-box" data-el="stroke-box" title="Click to replay KanjiVG brush stroke order"></div>
              <div class="kp-stroke-ctrls">
                <button type="button" class="kp-stroke-btn" data-act="replay-strokes" aria-label="Replay strokes" title="Replay strokes">▶</button>
                <button type="button" class="kp-stroke-btn" data-act="toggle-stroke-nums" data-el="btn-snums" aria-label="Stroke numbers" title="Show stroke numbers">#</button>
                <button type="button" class="kp-stroke-btn is-brush" data-act="open-brush" aria-label="Brush studio" title="Brush studio">筆</button>
              </div>
            </div>
            <div class="kp-d-meta">
              <div class="kp-d-mean" data-el="d-mean"></div>
              <div class="kp-d-read" data-el="d-read" lang="ja"></div>
            </div>
          </div>
          <button type="button" class="kp-d-x" data-act="close-detail" aria-label="Close detail" title="Close detail">×</button>
        </div>

        <div class="kp-d-relwrap is-hidden" data-el="d-relwrap">
          <div class="kp-sec-title" data-el="d-rel-title">Connections</div>
          <div class="kp-d-rels" data-el="d-rels"></div>
        </div>
        <div class="kp-d-anat" data-el="d-anat"></div>
        <details class="kp-d-reference" data-el="d-reference">
          <summary class="kp-d-reference-summary" data-el="d-reference-label">Reference</summary>
          <div class="kp-d-tags" data-el="d-tags"></div>
          <div class="kp-d-lev is-hidden" data-el="d-lev"></div>
        </details>

        <div class="kp-sec is-hidden" data-el="sec-cousins">
          <div class="kp-sec-title" data-el="cousins-title">Shared part &amp; on-reading peers</div>
          <div class="kp-cousins" data-el="d-cousins"></div>
        </div>

        <div class="kp-srs-box" data-el="d-srs-box">
          <div class="kp-srs-head">
            <span data-el="d-srs-lbl">Kanji Review</span>
            <span data-el="d-srs-pct"></span>
          </div>
          <div class="kp-srs-bar"><div class="kp-srs-fill" data-el="d-srs-fill"></div></div>
          <div class="kp-srs-sub" data-el="d-srs-sub"></div>
          <div class="kp-srs-word-pill is-hidden" data-el="d-word-ev"></div>
          <div class="kp-srs-kenten is-hidden" data-el="d-kenten-ev"></div>
          <div class="kp-srs-actions">
            <button type="button" class="kp-cta-enroll" data-act="start-review" data-el="btn-enroll">+ Start Review</button>
            <span class="kp-enroll-fb" data-el="enroll-fb"></span>
          </div>
        </div>

        <div class="kp-acts">
          <button type="button" class="kp-cta-atelier" data-act="open-practice" data-el="btn-practice">
            <span lang="ja">習</span><span data-el="btn-practice-lbl">Atelier · Practice Kanji ▶</span>
          </button>
          <button type="button" class="kp-cta-main" data-act="open-living" data-el="btn-living">Step inside · Living World →</button>
          <button type="button" class="kp-cta-brush" data-act="open-brush" data-el="btn-brush">
            <span lang="ja">筆</span><span>Quiet Writing Room (Brush Studio) →</span>
          </button>
          <div class="kp-cta-row">
            <button type="button" class="kp-cta-sec" data-act="open-in-sky">宙 Open in Sky</button>
            <button type="button" class="kp-cta-sec" data-act="spark-toggle" data-el="btn-spark">✦ Quick Check</button>
          </div>
        </div>

        <div class="kp-spark is-hidden" data-el="spark-box">
          <div class="kp-spark-q" data-el="spark-q"></div>
          <div class="kp-spark-opts" data-el="spark-opts"></div>
          <div class="kp-spark-fb" data-el="spark-fb"></div>
          <div class="kp-spark-post is-hidden" data-el="spark-post"></div>
        </div>

        <div class="kp-sec is-hidden" data-el="sec-idioms">
          <div class="kp-sec-title">Four-character idioms (四字熟語)</div>
          <div class="kp-word-list" data-el="d-idioms"></div>
        </div>

        <div class="kp-sec" data-el="sec-words">
          <div class="kp-sec-title" data-el="d-words-title">Everyday words with this kanji</div>
          <div class="kp-word-list" data-el="d-words"></div>
        </div>

        <button type="button" class="kp-cta-sec" data-act="open-page" style="width:100%;margin-top:auto">Open full Bunki kanji page ›</button>
      </aside>
    </div>

    <div class="kp-workbench kp-dock" data-el="workbench" role="group">
      <div class="kp-dock-bar">
        <div class="kp-magnification" role="group">
          <button type="button" data-zoom="fit">Fit</button>
          <button type="button" data-zoom="out" aria-label="Zoom out">−</button>
          <span data-el="zoom-pct" dir="ltr">100%</span>
          <button type="button" data-zoom="in" aria-label="Zoom in">+</button>
        </div>

        <div class="kp-instruments">
          <div class="kp-distance">
            <button type="button" class="kp-open" aria-expanded="false" aria-controls="kp-optics">View</button>
            <div class="kp-tray" id="kp-optics" role="group">
              <div class="kp-alt-pills" data-el="alt-pills">
                <button type="button" class="kp-alt-btn is-active" data-alt="0" aria-pressed="true">Wall</button>
                <button type="button" class="kp-alt-btn" data-alt="1" aria-pressed="false">Gloss</button>
                <button type="button" class="kp-alt-btn" data-alt="2" aria-pressed="false">Cards</button>
                <button type="button" class="kp-alt-btn" data-alt="3" aria-pressed="false">Microscope</button>
              </div>
            </div>
          </div>

          <div class="kp-materials">
            <button type="button" class="kp-open" aria-expanded="false" aria-controls="kp-print-tools">Tools</button>
            <div class="kp-tray" id="kp-print-tools" role="group">
              <div class="kp-toggles">
                <button type="button" data-act="toggle-marks" data-el="btn-marks" aria-pressed="false">
                  <span>Marks</span><span aria-hidden="true"></span>
                </button>
                <button type="button" data-act="toggle-sound" data-el="btn-sound" aria-pressed="false">
                  <span>Sound</span><span aria-hidden="true"></span>
                </button>
              </div>
              <div class="kp-paper-pills" data-el="paper-dots" role="group"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.append(root);
  const el = (n) => root.querySelector(`[data-el="${n}"]`);
  const funkyShort = root.querySelector('.kp-funky-short');
  if (funkyShort) funkyShort.textContent = 'FUNKY';

  // Initialize Interactive Stroke Order Box
  const syncStrokeNumBtn = (snap) => {
    const shown =
      snap && typeof snap.showNumbers === 'boolean'
        ? snap.showNumbers
        : Boolean(strokeBox.getState().showNumbers);
    state.strokeNumbers = shown;
    const btn = el('btn-snums');
    if (btn) {
      btn.classList.toggle('is-active', state.strokeNumbers);
      btn.setAttribute('aria-pressed', String(state.strokeNumbers));
      const english = document.body.classList.contains('ui-bi');
      btn.setAttribute('aria-label', english ? 'Stroke numbers' : '筆順の番号');
      btn.title = state.strokeNumbers
        ? (english ? 'Hide stroke numbers' : '筆順の番号を非表示')
        : (english ? 'Show stroke numbers' : '筆順の番号を表示');
    }
  };
  const strokeBox = createStrokeBox(el('stroke-box'), {
    showNumbers: state.strokeNumbers,
    onStateChange: syncStrokeNumBtn,
  });
  syncStrokeNumBtn();
  el('stroke-box').addEventListener('click', () => strokeBox.replay());

  // Daylight Architectural Counterpoint (META-Q2): Wall defaults to serene daylight Washi (和紙)
  // regardless of Sky's dusk/night dome, unless the learner explicitly picks Ivory, Indigo, or Sumi!
  function activePaper() {
    if (state.paperOverride) {
      return PAPER_STOCKS.find((p) => p.id === state.paperOverride) || PAPER_STOCKS[0];
    }
    return PAPER_STOCKS[0];
  }

  function syncPaperDom() {
    const p = activePaper();
    root.dataset.paper = p.id;
    root.dataset.tone = p.dark ? 'dark' : 'light';
    bench.sync(document.body.classList.contains('ui-bi'), p,
      state.showStudyMarks || state.colorBy === 'srs', state.soundEnabled);
    return p;
  }

  // Keep one paper button per stock across all viewport sizes.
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
  const bench = wallWorkbench(el('workbench'), PAPER_STOCKS);
  syncPaperDom(); // size the localized controls before the camera first measures the stage

  // Mount High-DPI Spatial Broadsheet Canvas Engine
  const canvasEngine = createPosterCanvas(el('stage'), el('minimap'), {
    loadKanjiStructure: host.loadKanjiStructure,
    isEnglish: () => document.body.classList.contains('ui-bi'),
    liftTop: () => {
      const bar = el('elev-bar');
      return bar.offsetTop + bar.offsetHeight + 5;
    },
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
        it.phoneticCore ? `shared part 「${it.phoneticCore}」 (${it.phoneticSound})` : '',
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
    onElevatedChange(on, fromList = false) {
      const focused = document.activeElement;
      const moveFocus = fromList || el('elev-bar').contains(focused) ||
        (on && root.contains(focused) && focused?.matches?.(':focus-visible'));
      if (on) bench.reset();
      state.elevated = on;
      root.dataset.elevated = on ? '1' : '0';
      renderElevatedBar();
      renderRelationBar();
      if (moveFocus) requestAnimationFrame(() => {
        if (!state.open || state.elevated !== on) return;
        const now = document.activeElement;
        if (now && now !== document.body && now !== focused && now.isConnected) return;
        const target = on ? el('elev-bar').querySelector('[aria-pressed="true"]')
          : el('d-rels').querySelector('[data-rel-lens="' + state.relationLens + '"]');
        target?.focus({ preventScroll: true });
      });
    },
    onGroupClick(spec) {
      addFilter(spec);
    },
    onCamera(z, overflows, stageIdx = 0) {
      el('zoom-pct').textContent = `${Math.round(z * 100)}%`;
      const mWrap = root.querySelector('.kp-minimap-wrap');
      if (mWrap) mWrap.classList.toggle('is-hidden', !overflows);
      bench.camera(stageIdx);
    },
  });

  // The margin takes real space. Correct the backing size after a wrapped
  // row, lift or inspector changes the stage without a window resize.
  if (typeof ResizeObserver === 'function') {
    const stage = el('stage');
    const observer = new ResizeObserver(entries => {
      if (!state.open || !root.getClientRects().length) return;
      if (!state.elevated) bench.reflow();
      const box = entries.find(entry => entry.target === stage)?.contentRect;
      const canvas = stage.querySelector('.kp-canvas');
      if (box?.width && box.height && canvas &&
        (canvas.style.width !== Math.round(box.width) + 'px' ||
         canvas.style.height !== Math.round(box.height) + 'px')) canvasEngine.resize();
    });
    signal.addEventListener('abort', () => observer.disconnect(), { once:true });
    for (const node of [stage, bench.view, bench.tools]) observer.observe(node);
  }

  // Mount Kyoto Kanji Museum Arcade Games Studio (4 playable games, zero automatic FSRS spam!)
  const games = createPosterGames({
    root,
    stageEl: el('stage'),
    data,
    audio,
    host,
    canvasEngine,
    huntLevel() {
      const code = state.filters.find(f => f.type === 'studyLevel')?.value || learningLevel.value;
      const grades = gradesFor(code);
      return grades.length ? { type: 'studyLevel', value: code, grades, label: code + ' · ' + grades.join(' / ') } : null;
    },
    setWallForHunt(orderMode, level) {
      if (!state.open || state.drill) return false;
      if (!state.huntSavedState) {
        state.huntSavedState = makeWallSnapshot();
        clearWordFocus(false);
        if (state.elevated) canvasEngine.setElevated(false);
      }
      state.selectedChar = null;
      state.relationLens = 'none';
      state.gatherOpen = false;
      el('gather').classList.add('is-hidden');
      el('detail').classList.add('is-hidden');
      canvasEngine.setRelationLens('none');
      canvasEngine.setSelected(null);
      renderRelationBar();
      state.corpusScope = 'joyo';
      state.includeBeyondJoyo = false;
      state.filters = level ? [level] : [];
      syncCompatFilter();
      state.orderBy = orderMode;
      state.sheetMode = 'wall';
      root.querySelectorAll('[data-sheet]').forEach((b) => b.classList.toggle('is-active', b.dataset.sheet === 'wall'));
      renderPoster({ animate: false, autoFit: true });
      const saved = state.huntSavedState;
      requestAnimationFrame(() => {
        if (state.open && state.huntSavedState === saved) canvasEngine.resize();
      });
    },
    restoreWallAfterHunt({ silent = false } = {}) {
      const saved = state.huntSavedState;
      state.huntSavedState = null;
      if (!saved) return;
      if (!silent && state.open) {
        restoreWallSnapshot(saved);
        return;
      }
      // A closed Wall keeps the prior settings without redrawing or carrying
      // a stale hunt, selection or camera into the next visit.
      state.orderBy = saved.orderBy;
      state.sheetMode = saved.sheetMode;
      state.filters = saved.filters;
      state.corpusScope = saved.corpusScope;
      state.includeBeyondJoyo = state.corpusScope !== 'joyo';
      state.relationLens = saved.relationLens;
      syncCompatFilter();
    },
    onInspectKanji(ch) {
      showDetail(ch, { focusCamera: true });
      canvasEngine.pulseBeacon(ch);
    },
    onRecordMutated() {
      renderPoster({ animate: false, syncRecord: true });
      if (state.selectedChar) showDetail(state.selectedChar);
    },
  });

  // Mount Sensei's Shibui Atelier (Modal Practice Studio for 音 + all 80 10級 & Jōyō kanji — separate from #stroke-page!)
  const practice = createPosterPractice({
    root,
    data,
    host,
    audio,
    openBrushStudio: (ch) => openBrushStudio(ch),
    enrollKanjiExplicitly: (ch) => enrollKanjiExplicitly(ch),
    onPracticeMutated() {
      renderPoster({ animate: false, syncRecord: true });
      if (state.selectedChar) showDetail(state.selectedChar);
    },
  });

  // Explicit learner-confirmed Promotion (Start Review) — waits for host ack and verifies durable standing!
  async function enrollKanjiExplicitly(ch) {
    const it = data.byChar.get(ch);
    if (!it) return { ok: false, reason: 'unknown-kanji' };
    if (!it.kanjiStudy?.canEnroll) return { ok: false, reason: 'outside-bunki-deck' };
    if (it.kanjiStudy.enrolled) return { ok: true, alreadyEnrolled: true };
    let ack = false;
    try {
      const res = await host.lightStarInFsrs?.(it.char, it.reading || it.on[0] || it.kun[0] || '');
      ack = Boolean(res === true || res?.ok === true) && Boolean(host.isKept?.('kanji', it.char));
    } catch {
      ack = false;
    }
    data.srsCounts = data.syncSrs();
    if (state.open) {
      renderPoster({ animate: false, syncRecord: false });
      if (state.selectedChar) showDetail(state.selectedChar);
    }
    return ack ? { ok: true, alreadyEnrolled: false } : { ok: false, reason: 'host-refused-or-unavailable' };
  }

  // Exact Wall Snapshot & Restore (preserves whole-word/kanji focus, camera, scope, filters, order, color, relation lens & marks!)
  const wordButtons = new WeakMap();
  function bindWordButton(button, word, studied = false) {
    wordButtons.set(button, { id: word.word, reading: word.reading, studied, seq: word.seq });
    button.addEventListener('click', () => studied
      ? openEntryWithReturn('word', word.word, word.reading, word)
      : openEntryWithReturn('word', word.word, word.reading));
  }

  function copyWordFocus(w) {
    if (!w || !w.word) return null;
    const chars = Array.isArray(w.chars) && w.chars.length ? w.chars.map(String) : [...String(w.word)];
    return {
      word: String(w.word),
      reading: String(w.reading || ''),
      meaning: String(w.meaning || ''),
      chars,
    };
  }

  function makeWallSnapshot() {
    const search = el('search');
    const detail = el('detail');
    const focused = document.activeElement;
    return {
      selectedChar: state.selectedChar,
      wordFocus: copyWordFocus(state.wordFocus),
      wordTrail: state.wordTrail,
      query: search ? search.value : '',
      searchMode: state.searchMode,
      detailScroll: detail ? detail.scrollTop : 0,
      wordScroll: state.wordFocus ? el('word-focus')?.querySelector?.('.kp-wf-card')?.scrollTop || 0 : 0,
      referenceOpen: Boolean(el('d-reference')?.open),
      elevated: state.elevated,
      focusedWord: wordButtons.get(focused) || null,
      focusedAct: focused?.dataset?.act || focused?.closest?.('[data-act]')?.dataset?.act || null,
      camera: canvasEngine.getCamera(true),
      corpusScope: state.corpusScope,
      filters: state.filters.map((f) => ({ ...f })),
      filterMode: state.filterMode,
      orderBy: state.orderBy,
      colorBy: state.colorBy,
      sheetMode: state.sheetMode,
      scaleBy: state.scaleBy,
      relationLens: state.relationLens,
      showStudyMarks: state.showStudyMarks,
      fullscreen: state.fullscreen,
    };
  }

  function captureWallSnapshot() {
    const snap = makeWallSnapshot();
    state.returnSnapshot = snap;
    return snap;
  }

  function restoreWallSnapshot(snap = state.returnSnapshot) {
    if (!snap) return false;
    const epoch = state.wallEpoch || 0;
    state.corpusScope = snap.corpusScope || 'joyo';
    state.includeBeyondJoyo = state.corpusScope !== 'joyo';
    state.filters = Array.isArray(snap.filters) ? snap.filters.map((f) => ({ ...f })) : [];
    syncCompatFilter();
    state.filterMode = snap.filterMode || 'isolate';
    state.orderBy = snap.orderBy || 'grade';
    state.colorBy = snap.colorBy || 'mono';
    state.sheetMode = snap.sheetMode || 'wall';
    state.scaleBy = snap.scaleBy || 'freq';
    state.showStudyMarks = Boolean(snap.showStudyMarks);
    state.searchMode = snap.searchMode || 'all';
    state.relationLens = snap.relationLens || 'none';
    state.wordFocus = copyWordFocus(snap.wordFocus);
    state.selectedChar = state.wordFocus ? null : (snap.selectedChar || null);
    state.wordTrail = snap.wordTrail?.glyph === state.selectedChar ? snap.wordTrail : null;
    root.querySelectorAll('[data-sheet]').forEach((b) => b.classList.toggle('is-active', b.dataset.sheet === state.sheetMode));

    const wantFullscreen = Boolean(snap.fullscreen);
    if (wantFullscreen !== state.fullscreen) {
      state.fullscreen = wantFullscreen;
      root.dataset.fullscreen = wantFullscreen ? '1' : '0';
      el('fs-pill').classList.toggle('is-hidden', !wantFullscreen);
      el('btn-fs')?.classList.toggle('is-active', wantFullscreen);
      canvasEngine.setFullscreen(wantFullscreen);
    }

    canvasEngine.resize();
    renderPoster({ animate: false, autoFit: false, syncRecord: true });

    // Relation and elevation must be settled before the final camera pose.
    canvasEngine.setRelationLens(state.relationLens);
    renderRelationBar();
    if (state.wordFocus) {
      el('detail').classList.add('is-hidden');
      canvasEngine.setSelected(null);
      buildWordFocusDom(state.wordFocus);
    } else if (state.selectedChar) {
      showDetail(state.selectedChar, { focusCamera: false });
    } else {
      el('detail').classList.add('is-hidden');
      clearWordFocusDom();
      canvasEngine.setSelected(null);
    }
    canvasEngine.setElevated(Boolean(snap.elevated));
    renderElevatedBar();

    const search = el('search');
    if (search) search.value = snap.query || '';
    clearAcHits();
    const clearBtn = root.querySelector('[data-act="clear-search"]');
    if (clearBtn) clearBtn.classList.toggle('is-hidden', !(snap.query || ''));
    el('kbd-hint').classList.toggle('is-hidden', Boolean(snap.query || ''));
    const sm = SEARCH_MODES.find((m) => m.id === state.searchMode);
    if (sm) {
      el('lbl-smode').textContent = sm.short;
      if (search) search.placeholder = sm.ph;
    }
    const refBox = el('d-reference');
    if (refBox) refBox.open = Boolean(snap.referenceOpen);
    const panel = state.wordFocus ? el('word-focus')?.querySelector?.('.kp-wf-card')
      : state.selectedChar ? el('detail') : null;
    if (panel) panel.scrollTop = (state.wordFocus ? snap.wordScroll : snap.detailScroll) || 0;
    const landed = panel?.scrollTop, initialFocus = document.activeElement, door = state.pendingDoor;
    const refocus = target => {
      if (!target || target.disabled || target.hidden || target.getClientRects?.().length === 0) return;
      // On a shorter return, reveal just the clipped edge of the button.
      // Never scroll the document or change an already visible position.
      if (panel?.contains?.(target)) {
        const box = panel.getBoundingClientRect(), hit = target.getBoundingClientRect();
        if (hit.top < box.top) panel.scrollTop += hit.top - box.top;
        else if (hit.bottom > box.bottom) panel.scrollTop += hit.bottom - box.bottom;
      }
      target.focus?.({ preventScroll: true });
    };

    // Only the restored map may reclaim focus or the camera. A new level,
    // search, drill or selection can land before the next frame.
    const filters = state.filters, restored = filters.slice();
    const focus = state.wordFocus, selected = state.selectedChar;
    requestAnimationFrame(() => {
      if (!state.open || state.huntSavedState || state.drill || (state.wallEpoch || 0) !== epoch ||
          state.pendingDoor !== door || panel?.scrollTop !== landed ||
          (document.activeElement && document.activeElement !== document.body && document.activeElement !== initialFocus) ||
          state.selectedChar !== selected || state.wordFocus !== focus || state.filters !== filters ||
          state.corpusScope !== (snap.corpusScope || 'joyo') || state.filters.length !== restored.length ||
          state.filters.some((filter, index) => filter !== restored[index]) ||
          (search?.value || '') !== (snap.query || '')) return;
      if (snap.focusedWord) {
        const wanted = snap.focusedWord;
        const target = Array.from(root.querySelectorAll('.kp-word-btn, .kp-wev-btn')).find(button => {
          const word = wordButtons.get(button);
          return word && word.id === wanted.id && word.reading === wanted.reading &&
            word.studied === wanted.studied && word.seq === wanted.seq;
        });
        refocus(target);
      } else if (snap.focusedAct) {
        refocus(root.querySelector(`[data-act="${snap.focusedAct}"]`));
      }
      if (snap.camera) {
        canvasEngine.resize();
        canvasEngine.setCamera(snap.camera, false);
      }
    });
    return true;
  }

  function clearWordFocusDom() {
    const box = el('word-focus');
    if (!box) return;
    box.innerHTML = '';
    box.classList.add('is-hidden');
  }

  function clearWordFocus(redraw = true) {
    state.wordFocus = null;
    clearWordFocusDom();
    if (redraw && state.exactExtras) renderPoster({ animate: false, autoFit: true });
  }

  // Watch Corridor's #sheet lifecycle ONLY while returning from a Wall-opened word/kanji entry (0 idle overhead!)
  let entryReturnObs = null;
  function stopEntryReturnWatch() {
    if (entryReturnObs) { entryReturnObs.disconnect(); entryReturnObs = null; }
  }
  async function openEntryWithReturn(kind, id, reading, studied) {
    if (!id) return false;
    // The native sheet and the lazy Living door compete for the same Wall.
    const request = Symbol();
    state.pendingDoor = request;
    stopEntryReturnWatch();
    const openEntry = host.openEntry;
    if (typeof openEntry !== 'function') {
      stopEntryReturnWatch();
      state.pendingEntryReturn = false;
      setSkyStatus(document.body.classList.contains('ui-bi')
        ? 'This entry is unavailable here. The wall is unchanged.'
        : 'この入口はここでは開けません。壁はそのままです。');
      return false;
    }
    const snap = makeWallSnapshot();
    // Touch browsers need not focus a button they activate. Save its exact
    // destination independently so a rebuilt Inspector can restore it.
    if (kind === 'word' && state.selectedChar) {
      snap.focusedWord = { id, reading, studied: Boolean(studied), seq: studied?.seq };
    } else if ((kind === 'word' && state.wordFocus) || (kind === 'kanji' && state.selectedChar)) {
      snap.focusedWord = null;
      snap.focusedAct = kind === 'word' ? 'open-word-page' : 'open-page';
    }
    const epoch = state.wallEpoch, focus = state.wordFocus, filters = state.filters;
    const members = filters.slice();
    const current = () => state.pendingDoor === request && state.open && state.wallEpoch === epoch &&
      state.corpusScope === snap.corpusScope && filters.length === members.length &&
      members.every((member, i) => member === filters[i]) &&
      state.wordFocus === focus && state.selectedChar === snap.selectedChar && state.filters === filters &&
      (el('search')?.value || '') === snap.query;
    let result;
    try {
      result = openEntry.call(host, kind, id, reading, current, studied);
      // A cold dictionary may still refuse this reading. Leave the exact Wall
      // in place until the native page really accepts the handoff.
      if (result?.then) result = (await result) === true;
    } catch {
      result = false;
    }
    if (!current()) return false;
    if (result === false) {
      stopEntryReturnWatch();
      state.pendingEntryReturn = false;
      setSkyStatus(document.body.classList.contains('ui-bi')
        ? 'This entry could not open. The wall is unchanged.'
        : 'この入口を開けませんでした。壁はそのままです。');
      return false;
    }
    state.returnSnapshot = snap;
    state.pendingEntryReturn = true;
    close({ preserveReturn: true });
    stopEntryReturnWatch();
    let sawSheet = Boolean(document.getElementById('sheet'));
    const checkSheet = () => {
      if (!state.pendingEntryReturn) { stopEntryReturnWatch(); return; }
      const hasSheet = Boolean(document.getElementById('sheet'));
      if (hasSheet) sawSheet = true;
      else if (sawSheet && document.body.dataset.view === 'drift' && !state.open) {
        stopEntryReturnWatch();
        state.pendingEntryReturn = false;
        open({ restoreSnapshot: true });
      }
    };
    entryReturnObs = new MutationObserver(checkSheet);
    entryReturnObs.observe(document.body, { childList: true, subtree: true });
    setTimeout(checkSheet, 60);
    return true;
  }

  // Preserve the actual menu (including a revealed 151st row), filters,
  // disclosure and detail rather than reconstructing them from the URL.
  let radicalVisit = null;
  function wallOrigin(button) {
    const sourceEpoch = state.wallEpoch, selected = state.selectedChar;
    const filters = state.filters, members = filters?.slice(), scope = state.corpusScope;
    const request = Symbol();
    state.pendingDoor = request;
    let parkedEpoch = 0, camera, elevated, scroll;
    const origin = {
      invoker:button,
      current:() => state.pendingDoor === request && state.open && !radicalVisit && sourceEpoch === state.wallEpoch &&
        state.filters === filters && state.corpusScope === scope &&
        (!members || (members.length === filters.length && members.every((member, i) => member === filters[i]))) &&
        selected === state.selectedChar && root.contains(button) && !!button.getClientRects().length,
      park() {
        camera = {...canvasEngine.getCamera(true)};
        elevated = state.elevated;
        scroll = [];
        for (let p = button.parentElement; p && root.contains(p); p = p.parentElement)
          scroll.push([p, p.scrollLeft, p.scrollTop]);
        radicalVisit = origin;
        state.open = false;
        parkedEpoch = ++state.wallEpoch;
        canvasEngine.setPaused(true);
        root.classList.add('is-hidden');
        document.documentElement.removeAttribute('data-poster-open');
      },
      resume() {
        if (origin !== radicalVisit || parkedEpoch !== state.wallEpoch || !root.contains(button)) return false;
        root.classList.remove('is-hidden');
        state.open = true;
        document.documentElement.setAttribute('data-poster-open','1');
        window.__SKY__?.setPaused?.(true);
        canvasEngine.setPaused(false);
        canvasEngine.resize();
        renderPoster({animate:false, autoFit:false, syncRecord:true});
        if (elevated) canvasEngine.setElevated(true);
        canvasEngine.setCamera(camera, false);
        for (const [node,x,y] of scroll) { node.scrollLeft = x; node.scrollTop = y; }
        button.focus({preventScroll:true});
        radicalVisit = null;
        return true;
      },
      discard() { if (radicalVisit === origin) close(); },
    };
    return origin;
  }
  function visitRadical(number, example, button) {
    const origin = wallOrigin(button);
    if (!origin.current() || !data.dictionary?.group(number)?.complete) return;
    if (!host.openRadical?.(number, example, origin)) {
      setSkyStatus(document.body.classList.contains('ui-bi') ? 'The dictionary could not open.' : '辞書を開けませんでした。');
    }
  }

  function radicalDoor(number, example = null) {
    const group = data.dictionary?.group(number);
    if (!group?.complete || typeof host.openRadical !== 'function') return null;
    const here = example && data.dictionary.forKanji(example);
    if (example && here?.number !== number) return null;
    const english = document.body.classList.contains('ui-bi');
    const name = here?.name || group.base;
    const glyph = here?.display || group.glyph;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kp-chip-btn kp-rad-all';
    btn.dataset.radicalGroup = String(number);
    btn.setAttribute('aria-haspopup', 'dialog');
    const spoken = (glyph !== group.glyph ? glyph + ' ' : '') + name;
    btn.setAttribute('aria-label', english
      ? 'All ' + group.total + ' kanji filed under ' + group.glyph + ' · ' + spoken
      : '部首「' + group.glyph + '」の漢字、全' + group.total + '字を開く　' + spoken);
    if (example) {
      const title = document.createElement('span');
      title.lang = 'ja';
      title.className = 'kp-chip-k';
      title.textContent = glyph + (glyph !== group.glyph ? '〈' + group.glyph + '〉' : '') + ' ' + name;
      btn.append(title);
    }
    const count = document.createElement('span');
    count.textContent = (english ? 'All ' + group.total : '全' + group.total + '字') + ' ›';
    btn.append(count);
    btn.addEventListener('click', e => { e.stopPropagation(); visitRadical(number,example,btn); });
    return btn;
  }

  function pendingRadicals(container, english) {
    if (!['loading','failed'].includes(data.dictionaryState)) return false;
    const waiting = data.dictionaryState === 'loading';
    const msg = document.createElement(waiting ? 'span' : 'button');
    if (waiting) {
      msg.setAttribute('role','status');
      msg.textContent = english ? 'Loading radicals…' : '部首を読み込み中…';
    } else {
      msg.type = 'button';
      msg.className = 'kp-chip-btn';
      msg.textContent = english ? 'Retry radical index' : '部首を再読み込み';
      msg.addEventListener('click', async e => {
        e.stopPropagation();
        const epoch = state.wallEpoch;
        msg.disabled = true;
        const ok = await data.retryDictionary();
        msg.disabled = false;
        if (!state.open || state.wallEpoch !== epoch || !ok) return;
        const focused = document.activeElement === msg;
        renderPoster({animate:false, autoFit:false});
        if (state.selectedChar) showDetail(state.selectedChar);
        if (state.filterTab === 'radicals') refreshScopePopup(el('pop-filter'), buildFilterMenu);
        if (focused) container.querySelector('[data-radical-group]')?.focus({preventScroll:true});
      });
    }
    container.append(msg);
    return true;
  }

  function setSkyStatus(message) {
    const status = el('sky-status');
    if (!status) return;
    status.textContent = message || '';
    status.classList.toggle('is-hidden', !message);
  }

  // One capability-aware Sky handoff. Only an explicit `true` may close this Wall.
  function trySkyVisit(kind, payload, reading) {
    const english = document.body.classList.contains('ui-bi');
    const api = window.__SKY__;
    const openFn = kind === 'word' ? api?.openWord : api?.openKanji;
    if (typeof openFn !== 'function') {
      setSkyStatus(english ? 'Sky is unavailable right now. The wall is unchanged.' : 'いま宙を開けません。壁はそのままです。');
      return false;
    }
    const visit = { done: false, accepted: false, kind };
    const onClose = (ok = true) => {
      if (visit.done) return;
      visit.done = true;
      if (!visit.accepted || state.skyVisit !== visit) return;
      state.skyVisit = null;
      if (ok === false) return;
      if (state.open || document.body.dataset.view !== 'drift') return;
      open({ restoreSnapshot: true });
    };
    state.skyVisit = visit;
    const snap = makeWallSnapshot();
    // Touch can leave focus on the previous control instead of this door.
    snap.focusedWord = null;
    snap.focusedAct = kind === 'word' ? 'open-word-in-sky' : 'open-in-sky';
    let accepted;
    try {
      accepted = kind === 'word'
        ? openFn.call(api, payload, reading, onClose)
        : openFn.call(api, payload, onClose);
    } catch {
      accepted = false;
    }
    // A callback fired during the call means Sky already returned before acceptance:
    // leave this wall exactly as it is and never close it after the fact.
    if (accepted === true && !visit.done && state.open && state.skyVisit === visit) {
      visit.accepted = true;
      state.returnSnapshot = snap;
      setSkyStatus('');
      close({ preserveReturn: true });
      // close() retires older visits; keep only this accepted handoff eligible for its one return.
      state.skyVisit = visit;
      return true;
    }
    if (state.skyVisit === visit) state.skyVisit = null;
    setSkyStatus(english ? 'Sky did not accept this visit. The wall is unchanged.' : '宙はこの遷移を受け付けませんでした。壁はそのままです。');
    return false;
  }

  // Direct bridge to Bunki's native Quiet Writing Room (corridor.js openStrokePage!)
  async function openBrushStudio(ch) {
    if (!ch) return;
    captureWallSnapshot();
    try {
      const mod = await import('../corridor.js');
      if (typeof mod.openStrokePage === 'function') {
        // Call without bogus null historyEntry so corridor.js pushes its real same-URL Back sentinel!
        mod.openStrokePage(ch);
      }
    } catch {
      strokeBox.replay();
    }
  }

  function activePool() {
    const scope = effectiveScope();
    const base = scope === 'all'
      ? (data.hasFullKanken ? data.items.filter(x => x.inWall || x.inKkld) : data.items)
      : scope === 'kkld' ? data.items.filter(x => x.inKkld)
        : data.items.filter(x => x.isJoyo && (!data.hasFullKanken || x.inWall));
    // The rail sets the map under the filters, even in highlight mode.
    const level = state.filters.find(f => f.type === 'studyLevel');
    return level ? base.filter(x => data.matchesSingleFilter(x, level)) : base;
  }

  function applyStudyLevel() {
    const code = learningLevel.value;
    const grades = gradesFor(code);
    state.filters = state.filters.filter(f => f.type !== 'studyLevel');
    if (grades.length) {
      state.filters.push({ type: 'studyLevel', value: code, grades, label: code + ' · ' + grades.join(' / ') });
      const outside = ch => !grades.includes(data.byChar.get(ch)?.kk);
      // A word has its own level and reading. Its letters can belong to
      // other school grades and still appear as exact extras on this map.
      const focus = state.wordFocus;
      if (focus && (!focus.reading || learningLevel.wordLookup?.(focus.word, focus.reading) !== code)) {
        clearWordFocus(false);
      }
      if (state.selectedChar && outside(state.selectedChar)) {
        state.selectedChar = null;
        state.gatherOpen = false;
        el('gather').classList.add('is-hidden');
        el('detail').classList.add('is-hidden');
        canvasEngine.setSelected(null);
        if (state.elevated) canvasEngine.setElevated(false);
      }
    }
    syncCompatFilter();
  }

  function effectiveScope() {
    if (state.corpusScope === 'all' || state.filters.some(
      (f) => (f.type === 'kanken' && (f.value === '1級' || f.value === '準1級')) || (f.type === 'grade' && f.value === 'ext'),
    )) return 'all';
    if (state.corpusScope === 'kkld' || state.filters.some((f) => f.type === 'kkldRange')) return 'kkld';
    return 'joyo';
  }

  function scopeCounts() {
    let joyo = 0, kkld = 0, kanken = 0, kkldOnly = 0;
    for (const x of data.items) {
      if (x.isJoyo && (!data.hasFullKanken || x.inWall)) joyo++;
      if (x.inKkld) kkld++;
      if (x.inWall) kanken++;
      else if (x.inKkld) kkldOnly++;
    }
    const all = data.hasFullKanken ? kanken + kkldOnly : data.items.length;
    return { joyo, kkld, all, kanken, kkldOnly };
  }

  function scopeLabel(scope, count, english) {
    const names = english ? { joyo: 'Jōyō', kkld: 'KKLD', all: 'All' } : { joyo: '常用', kkld: 'KKLD', all: '全体' };
    return `${names[scope]} ${count.toLocaleString('en-US')}`;
  }

  function refreshScopePopup(pop, build) {
    if (!pop.firstElementChild || pop.classList.contains('is-hidden')) return;
    // Stroke choices can move as the index loads. Match the focused control by its data attributes.
    const focused = document.activeElement;
    const keys = focused && pop.contains(focused) ? Object.entries(focused.dataset) : [];
    build();
    if (keys.length) {
      const next = [...pop.querySelectorAll('button, input')].find((b) => keys.every(([k, v]) => b.dataset[k] === v));
      next?.focus({ preventScroll: true });
    }
  }

  function setCorpusScope(scope) {
    state.corpusScope = scope;
    state.includeBeyondJoyo = scope !== 'joyo';
    renderPoster({ animate: true, autoFit: true });
  }

  function toggleFullscreen(forceVal = null) {
    bench.close();
    state.fullscreen = forceVal === null ? !state.fullscreen : Boolean(forceVal);
    root.dataset.fullscreen = state.fullscreen ? '1' : '0';
    el('fs-pill').classList.toggle('is-hidden', !state.fullscreen);
    el('btn-fs')?.classList.toggle('is-active', state.fullscreen);
    if (!state.fullscreen) {
      const remixKey = el('remix-key');
      if (remixKey) remixKey.open = false;
    }
    canvasEngine.setFullscreen(state.fullscreen);
    const epoch = state.wallEpoch || 0;
    requestAnimationFrame(() => {
      if (!state.open || (state.wallEpoch || 0) !== epoch) return;
      canvasEngine.resize();
      if (state.sheetMode !== 'wall') canvasEngine.fitToScreen(true);
    });
  }

  function openIndexTab(tabId) {
    closeAllPops();
    state.filterTab = tabId;
    acBox.classList.add('is-hidden');
    buildFilterMenu();
    el('pop-filter').classList.remove('is-hidden');
  }

  // Friendly Beginner-Proof Search Mode Selector Dropdown ("All ▾" right inside Search bar!)
  const SEARCH_MODES = [
    { id: 'all',     short: 'All',     label: 'Search Everything',       sub: 'Meaning, reading, word, kanji, SKIP or KKLD #', ph: 'Search', tab: null },
    { id: 'kkld',    short: 'KKLD #',  label: 'Kodansha KKLD Number',    sub: 'Type any number #1–#3002 (e.g. 439 → 情)',     ph: 'Type KKLD # (e.g. 439, 1708, 3001)…',          tab: 'kkld' },
    { id: 'skip',    short: 'SKIP',    label: 'SKIP Code (Visual Split)',sub: 'Type pattern-strokes (e.g. 1-5-5 or 2-3-9)',   ph: 'Type SKIP code (e.g. 1-5-5, 2-3-9, 1-3-8)…',   tab: 'skip' },
    { id: 'radical', short: 'Radical', label: '214 Radicals (部首)',      sub: 'Search hen/ben names (tehen, sanzui, water)',  ph: 'Type radical (tehen, sanzui, 扌, water)…',     tab: 'radicals' },
    { id: 'reading', short: 'Reading', label: 'On & Kun Readings (音訓)', sub: 'Type hiragana or romaji (sei, bun, みず)',      ph: 'Type reading (sei, bun, jou, みず)…',          tab: 'reading' },
    { id: 'meaning', short: 'A–Z',     label: 'English Meaning (A–Z)',   sub: 'Search core English keywords (heart, dream)',  ph: 'Type English meaning (emotion, water, fire)…', tab: 'az' },
  ];

  function buildSearchModeMenu() {
    const pop = el('pop-smode');
    pop.innerHTML = `<div class="kp-pop-scroll"></div>`;
    const list = pop.firstElementChild;
    for (const m of SEARCH_MODES) {
      const row = document.createElement('div');
      row.className = 'kp-smode-row';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `kp-pop-item${state.searchMode === m.id ? ' is-active' : ''}`;
      b.innerHTML = `<span class="kp-pop-item-col"><span>${m.label}</span><span class="kp-pop-item-sub">${m.sub}</span></span>`;
      b.addEventListener('click', () => {
        state.searchMode = m.id;
        el('lbl-smode').textContent = m.short;
        searchInput.placeholder = m.ph;
        closeAllPops();
        searchInput.focus();
        runAc();
      });
      row.append(b);
      if (m.tab) {
        const browse = document.createElement('button');
        browse.type = 'button';
        browse.className = 'kp-smode-browse';
        browse.textContent = 'Browse →';
        browse.title = `Open visual ${m.short} index`;
        browse.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (m.tab === 'kkld' && state.corpusScope === 'joyo') setCorpusScope('kkld');
          openIndexTab(m.tab);
        });
        row.append(browse);
      }
      list.append(row);
    }
  }

  function buildScopeMenu() {
    const pop = el('pop-scope');
    const english = document.body.classList.contains('ui-bi');
    const current = effectiveScope();
    const counts = scopeCounts();
    const kanken = counts.kanken.toLocaleString('en-US');
    const extra = counts.kkldOnly.toLocaleString('en-US');
    const scopes = [
      { id: 'joyo', label: english ? 'Jōyō kanji' : '常用漢字',
        sub: english ? 'Kanji for everyday use' : '日常生活で使う漢字' },
      { id: 'kkld', label: english ? 'Kodansha index (KKLD)' : '講談社の索引（KKLD）',
        sub: english ? 'Bundled KKLD-2013 via KANJIDIC2 · 2,904 / 3,002 mapped (98 unmapped)' : '同梱のKKLD-2013索引（KANJIDIC2）· 3,002件中2,904件に対応（未対応98件）' },
      { id: 'all', label: english ? 'All kanji' : '全体',
        sub: data.hasFullKanken
          ? (english ? `${kanken} Kanken + ${extra} KKLD-only` : `漢検${kanken}字 ＋ KKLDのみ${extra}字`)
          : (english ? 'All currently loaded kanji' : '読み込み済みの漢字すべて') },
    ];
    pop.innerHTML = `<div class="kp-pop-scroll"></div>`;
    const list = pop.firstElementChild;
    for (const sc of scopes) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.scopeId = sc.id;
      b.className = `kp-pop-item${current === sc.id ? ' is-active' : ''}`;
      b.setAttribute('aria-pressed', String(current === sc.id));
      b.innerHTML = `<span class="kp-pop-item-col"><span>${sc.label}</span><span class="kp-pop-item-sub">${sc.sub}</span></span><span class="kp-pop-cnt">${counts[sc.id].toLocaleString('en-US')}</span>`;
      b.addEventListener('click', () => {
        closeAllPops();
        setCorpusScope(sc.id);
      });
      list.append(b);
    }
    // The poster covers the sky rail. Its existing scope menu gives the
    // same control back without replacing a drill or a returned visit.
    if (!state.drill) {
      const tx = (ja, en) => english ? en : ja;
      const row = document.createElement('label');
      row.className = 'kp-pop-item';
      row.style.flex = 'none';
      row.style.flexWrap = 'wrap';
      row.style.fontSize = '18px';
      row.textContent = tx('学習レベル', 'Learning level');
      const select = levelPicker(tx, () => {
        applyStudyLevel();
        closeAllPops();
        renderPoster({ animate: true, autoFit: true });
        el('btn-ext').focus({ preventScroll: true });
      });
      const showing = state.filters.find(f => f.type === 'studyLevel')?.value || '';
      if (showing !== learningLevel.value) select.value = showing || 'all';
      select.classList.add('kp-btn');
      select.style.minHeight = '44px';
      select.style.maxWidth = '100%';
      select.style.fontSize = '18px';
      row.append(select);
      pop.append(row);
    }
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

    // Orthogonal Study Marks toggle right inside Color popover!
    const markRow = document.createElement('button');
    markRow.type = 'button';
    markRow.className = `kp-pop-item kp-pop-marks${state.showStudyMarks ? ' is-active' : ''}`;
    markRow.innerHTML = `
      <span class="kp-pop-item-col">
        <span>${state.showStudyMarks ? '✓ ' : ''}My Marks Overlay (朱・金)</span>
        <span class="kp-pop-item-sub">Project Maki-e review, Shuten due, word thread, frontier & Kenten marks on any color</span>
      </span>
      <span class="kp-pop-ja" lang="ja">${state.showStudyMarks ? 'ON' : 'OFF'}</span>
    `;
    markRow.addEventListener('click', () => {
      state.showStudyMarks = !state.showStudyMarks;
      closeAllPops();
      renderPoster({ animate: false });
    });
    list.append(markRow);

    for (const c of COLOR_MODES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `kp-pop-item${state.colorBy === c.id ? ' is-active' : ''}${c.id === 'funky' ? ' is-funky-opt' : ''}`;
      b.innerHTML = `
        <span class="kp-pop-item-col">
          <span>${c.id === 'funky' ? '✦ ' : ''}${c.label}</span>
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
    const english = document.body.classList.contains('ui-bi');
    const tabs = [
      { id: 'skip',     label: 'SKIP' },
      { id: 'kkld',     label: 'KKLD #' },
      { id: 'radicals', label: english ? 'Radicals' : '部首' },
      { id: 'reading',  label: 'On / Kun 音訓' },
      { id: 'strokes',  label: 'Strokes 総画' },
      { id: 'phonetic', label: english ? 'Shared part & reading' : '共通部品・音' },
      { id: 'grades',   label: 'Grades / Exams' },
      { id: 'az',       label: 'A–Z Meaning' },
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
    const kankenBase = data.hasFullKanken ? data.items.filter((x) => x.inWall || x.inKkld) : data.items;

    // Render any dictionary index list without silent truncation: shows first 150 rows + explicit "Show all N" reveal!
    const renderExpandableList = (container, entries, renderItem, { initialLimit = 150, itemNoun = 'entries' } = {}) => {
      const renderSlice = (start, end) => {
        for (let i = start; i < end && i < entries.length; i++) {
          renderItem(entries[i], i, container);
        }
      };
      renderSlice(0, Math.min(entries.length, initialLimit));
      if (entries.length > initialLimit) {
        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'kp-pop-more';
        moreBtn.textContent = `Show all ${entries.length.toLocaleString()} ${itemNoun} (+${(entries.length - initialLimit).toLocaleString()} more)`;
        moreBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          moreBtn.remove();
          renderSlice(initialLimit, entries.length);
        });
        container.append(moreBtn);
      }
    };

    if (state.filterTab === 'grades') {
      const wrap = document.createElement('div');
      wrap.className = 'kp-idx-stack';
      wrap.innerHTML = `<div class="kp-rad-sep">MEXT School Grades (学年)</div>`;
      const gGrid = document.createElement('div');
      gGrid.className = 'kp-pop-grid';
      for (const gm of SCHOOL_GRADES) {
        const cnt = kankenBase.filter((x) => x.gradeId === gm.id).length;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `kp-pop-item${isActiveFilter('grade', gm.id) ? ' is-active' : ''}`;
        b.innerHTML = `<span>${gm.label} · ${gm.ja}</span><span class="kp-pop-cnt">${cnt.toLocaleString()}</span>`;
        b.addEventListener('click', () => {
          if (gm.id === 'ext') { state.corpusScope = 'all'; state.includeBeyondJoyo = true; }
          toggleFilter({ type: 'grade', value: gm.id, label: `${gm.label} (${gm.ja})` });
          closeAllPops();
        });
        gGrid.append(b);
      }
      wrap.append(gGrid);

      const kkSep = document.createElement('div');
      kkSep.className = 'kp-rad-sep';
      kkSep.textContent = 'Kanji Kentei (漢検 10級–1級 · new in tier / official cumulative)';
      wrap.append(kkSep);
      const kGrid = document.createElement('div');
      kGrid.className = 'kp-pop-grid';
      for (const km of KANKEN_LEVELS) {
        const cnt = kankenBase.filter((x) => x.kk === km.id).length;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `kp-pop-item${isActiveFilter('kanken', km.id) ? ' is-active' : ''}`;
        b.title = `${km.label} (${km.id}): ${cnt.toLocaleString()} new in tier · official cumulative ${km.officialCum || '—'}`;
        b.innerHTML = `<span>${km.label} (${km.id})</span><span class="kp-pop-cnt">${cnt.toLocaleString()} · cum. ${km.officialCum || '—'}</span>`;
        b.addEventListener('click', () => {
          if (km.id === '1級' || km.id === '準1級') { state.corpusScope = 'all'; state.includeBeyondJoyo = true; }
          toggleFilter({ type: 'kanken', value: km.id, label: `${km.label} (${km.id})` });
          closeAllPops();
        });
        kGrid.append(b);
      }
      wrap.append(kGrid);
      const kkNote = document.createElement('div');
      kkNote.className = 'kp-disclosure-note';
      kkNote.textContent = 'Local Kanken corpus carries 5,477 glyphs across 10級–1級 (official 1級 cumulative is ~6,000 kanji). 140 KKLD-only kanji sit outside Kanken tiers.';
      wrap.append(kkNote);

      const jSep = document.createElement('div');
      jSep.className = 'kp-rad-sep';
      jSep.textContent = 'JLPT Tiers (Estimated) & Direct Kanji Review';
      wrap.append(jSep);
      const jGrid = document.createElement('div');
      jGrid.className = 'kp-pop-grid';
      for (const jm of JLPT_LEVELS) {
        const cnt = data.items.filter((x) => x.isJoyo && x.jlpt === jm.id).length;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `kp-pop-item${isActiveFilter('jlpt', jm.id) ? ' is-active' : ''}`;
        b.title = 'Estimated JLPT kanji grouping (no official JLPT kanji list published since 2010)';
        b.innerHTML = `<span>${jm.label}</span><span class="kp-pop-cnt">${cnt}</span>`;
        b.addEventListener('click', () => { toggleFilter({ type: 'jlpt', value: jm.id, label: jm.label }); closeAllPops(); });
        jGrid.append(b);
      }
      const srsAllBtn = document.createElement('button');
      srsAllBtn.type = 'button';
      srsAllBtn.className = `kp-pop-item${isActiveFilter('srs', 'enrolled') ? ' is-active' : ''}`;
      srsAllBtn.innerHTML = `<span>Enrolled in Kanji Review</span><span class="kp-pop-cnt">${data.srsCounts.enrolled}</span>`;
      srsAllBtn.addEventListener('click', () => { state.colorBy = 'srs'; toggleFilter({ type: 'srs', value: 'enrolled', label: 'Enrolled in Kanji Review' }); closeAllPops(); });
      jGrid.append(srsAllBtn);
      wrap.append(jGrid);
      const jNote = document.createElement('div');
      jNote.className = 'kp-disclosure-note';
      jNote.textContent = 'JLPT N5–N1 tiers are estimated from vocabulary coverage (no official JLPT kanji list since 2010).';
      wrap.append(jNote);
      body.append(wrap);
    } else if (state.filterTab === 'kkld') {
      // === KODANSHA KKLD #1–#3002 NUMBER INDEX (WITH HONEST KANJIDIC2 GAP DISCLOSURE) ===
      const kkldPool = data.items.filter((x) => x.inKkld && x.kkld > 0).sort((a, b) => a.kkld - b.kkld);
      const wrap = document.createElement('div');
      wrap.className = 'kp-idx-stack';

      const disc = document.createElement('div');
      disc.className = 'kp-disclosure-note';
      disc.textContent = document.body.classList.contains('ui-bi')
        ? 'The bundled KKLD-2013 index maps 2,904 / 3,002 numbers via KANJIDIC2 (98 unmapped). Gaps include #1068–#1071 between entries with SKIP 1-5-5 and #2025 near 2-3-9. #2017 葛 is mapped to SKIP 2-3-8 (canonical) and 2-4-9 (alternate). #3001 爾 and #3002 畿 are also mapped.'
        : '同梱のKKLD-2013索引では、KANJIDIC2に基づき、3,002件中2,904件の番号を漢字に対応付けています（未対応98件）。SKIP 1-5-5の項目の間にある#1068–#1071と、2-3-9付近の#2025は未対応です。#2017 葛は登録済みで、標準のSKIPは2-3-8、別分類は2-4-9です。#3001 爾と#3002 畿も登録されています。';
      wrap.append(disc);

      const jumpRow = document.createElement('div');
      jumpRow.className = 'kp-rad-ctrl';
      jumpRow.innerHTML = `
        <input type="number" min="1" max="3002" class="kp-pop-search" data-kkld-in placeholder="Jump to any KKLD # (1–3002, e.g. 439 情, 3001 爾)…" />
        <button type="button" class="kp-pos-apply" data-kkld-go>Jump →</button>
      `;
      const doJump = () => {
        const num = Number(jumpRow.querySelector('[data-kkld-in]').value);
        const hit = kkldPool.find((x) => x.kkld === num) || data.items.find((x) => x.kkld1999 === num);
        if (!hit) return;
        if (!hit.isJoyo && state.corpusScope === 'joyo') setCorpusScope('kkld');
        closeAllPops();
        showDetail(hit.char, { focusCamera: true });
        canvasEngine.pulseBeacon(hit.char);
      };
      jumpRow.querySelector('[data-kkld-go]').addEventListener('click', doJump);
      jumpRow.querySelector('[data-kkld-in]').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') doJump(); });
      wrap.append(jumpRow);

      const rangeGrid = document.createElement('div');
      rangeGrid.className = 'kp-skip-nums';
      rangeGrid.style.maxHeight = '96px';
      for (let start = 1; start <= 2901; start += 100) {
        const end = start === 2901 ? 3002 : start + 99;
        const rb = document.createElement('button');
        rb.type = 'button';
        rb.className = `kp-skip-num${state.kkldStart === start ? ' is-active' : ''}`;
        rb.style.minWidth = '66px';
        rb.innerHTML = `<b>#${start}–${end}</b>`;
        rb.addEventListener('click', (ev) => {
          ev.stopPropagation();
          state.kkldStart = start;
          buildFilterMenu();
        });
        rangeGrid.append(rb);
      }
      wrap.append(rangeGrid);

      const sliceEnd = state.kkldStart === 2901 ? 3002 : state.kkldStart + 99;
      const slice = kkldPool.filter((x) => x.kkld >= state.kkldStart && x.kkld <= sliceEnd);
      const head = document.createElement('div');
      head.className = 'kp-pos-note';
      head.innerHTML = `<span>Kodansha KKLD <b>#${state.kkldStart}–#${sliceEnd}</b> (${slice.length} mapped · 2013 ed.)</span><button type="button" class="kp-pos-apply" data-kk-filt>Filter Wall</button>`;
      head.querySelector('[data-kk-filt]').addEventListener('click', () => {
        if (state.corpusScope === 'joyo') { state.corpusScope = 'kkld'; state.includeBeyondJoyo = true; }
        addFilter({ type: 'kkldRange', value: [state.kkldStart, sliceEnd], label: `KKLD #${state.kkldStart}–${sliceEnd}` });
        closeAllPops();
      });
      wrap.append(head);

      const chars = document.createElement('div');
      chars.className = 'kp-skip-chars';
      chars.style.maxHeight = '210px';
      chars.style.overflowY = 'auto';
      for (const it of slice) {
        const cb = document.createElement('button');
        cb.type = 'button';
        cb.className = 'kp-idx-kbtn';
        cb.title = `KKLD #${it.kkld} · ${it.char} (${it.reading}) · ${it.meaning}`;
        cb.innerHTML = `<span class="kp-idx-kk" lang="ja">${it.char}</span><small>#${it.kkld}</small>`;
        cb.addEventListener('click', () => {
          if (!it.isJoyo && state.corpusScope === 'joyo') setCorpusScope('kkld');
          closeAllPops();
          showDetail(it.char, { focusCamera: true });
          canvasEngine.pulseBeacon(it.char);
        });
        chars.append(cb);
      }
      wrap.append(chars);
      body.append(wrap);
    } else if (state.filterTab === 'reading') {
      // === COMPLETE 50-ON JAPANESE READING INDEX (音訓索引 あ〜わ · UNCAPPED!) ===
      const pool = activePool();
      const wrap = document.createElement('div');
      wrap.className = 'kp-idx-stack';

      const topCtrl = document.createElement('div');
      topCtrl.className = 'kp-pos-note';
      topCtrl.innerHTML = `
        <span>50-On Reading Index (<b>${pool.length.toLocaleString()}</b> kanji)</span>
        <div class="kp-seg">
          <button type="button" class="kp-seg-btn${state.readingKind === 'all' ? ' is-active' : ''}" data-rk="all" style="height:22px;padding:0 7px;font-size:10px">All</button>
          <button type="button" class="kp-seg-btn${state.readingKind === 'on' ? ' is-active' : ''}" data-rk="on" style="height:22px;padding:0 7px;font-size:10px">On (音)</button>
          <button type="button" class="kp-seg-btn${state.readingKind === 'kun' ? ' is-active' : ''}" data-rk="kun" style="height:22px;padding:0 7px;font-size:10px">Kun (訓)</button>
        </div>
      `;
      topCtrl.querySelectorAll('[data-rk]').forEach((b) => {
        b.addEventListener('click', (ev) => { ev.stopPropagation(); state.readingKind = b.dataset.rk; buildFilterMenu(); });
      });
      wrap.append(topCtrl);

      const rows = data.buildReadingIndex(pool, state.readingKind);
      const rowBar = document.createElement('div');
      rowBar.className = 'kp-skip-nums';
      for (const r of rows) {
        const rb = document.createElement('button');
        rb.type = 'button';
        rb.className = `kp-skip-num${state.readingRow === r.id ? ' is-active' : ''}`;
        rb.style.minWidth = '38px';
        rb.innerHTML = `<b lang="ja">${r.id}</b><small>${r.totalReadings}</small>`;
        rb.addEventListener('click', (ev) => { ev.stopPropagation(); state.readingRow = r.id; buildFilterMenu(); });
        rowBar.append(rb);
      }
      wrap.append(rowBar);

      const activeRow = rows.find((r) => r.id === state.readingRow) || rows[0];
      const rdList = document.createElement('div');
      rdList.className = 'kp-pop-scroll';
      rdList.style.maxHeight = '270px';
      renderExpandableList(rdList, activeRow.entries, (e, _i, hostEl) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `kp-pop-item${isActiveFilter('reading', e.reading) ? ' is-active' : ''}`;
        b.innerHTML = `
          <span class="kp-pop-rad-k" style="font-size:15px;min-width:52px;text-align:left" lang="ja">${e.reading}</span>
          <span class="kp-pop-item-sub" style="flex:1;font-size:13px;opacity:0.85" lang="ja">${e.sample.join(' ')}</span>
          <span class="kp-pop-cnt">${e.count}</span>
        `;
        b.addEventListener('click', () => {
          toggleFilter({ type: 'reading', value: e.reading, kind: state.readingKind, label: `Reading 「${e.reading}」` });
          closeAllPops();
        });
        hostEl.append(b);
      }, { initialLimit: 150, itemNoun: 'readings' });
      wrap.append(rdList);
      body.append(wrap);
    } else if (state.filterTab === 'strokes') {
      // === COMPLETE TOTAL STROKE COUNT INDEX (総画索引 1画→30画) ===
      const pool = activePool();
      const bySt = new Map();
      for (const it of pool) {
        if (!bySt.has(it.strokes)) bySt.set(it.strokes, []);
        bySt.get(it.strokes).push(it);
      }
      const counts = [...bySt.keys()].sort((a, b) => a - b);
      const wrap = document.createElement('div');
      wrap.className = 'kp-idx-stack';
      wrap.innerHTML = `<div class="kp-pos-note"><span>Total Stroke Index (総画索引 · <b>${pool.length.toLocaleString()}</b> kanji in scope)</span></div>`;
      const grid = document.createElement('div');
      grid.className = 'kp-skip-nums';
      grid.style.maxHeight = '340px';
      for (const st of counts) {
        const list = bySt.get(st);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `kp-skip-num${isActiveFilter('strokes', String(st)) ? ' is-active' : ''}`;
        b.style.minWidth = '58px';
        b.style.height = '38px';
        b.innerHTML = `<b>${st}画</b><small>${list.length} kanji</small>`;
        b.addEventListener('click', () => {
          toggleFilter({ type: 'strokes', value: String(st), label: `${st} Strokes (${st}画)` });
          closeAllPops();
        });
        grid.append(b);
      }
      wrap.append(grid);
      body.append(wrap);
    } else if (state.filterTab === 'az') {
      // === COMPLETE ENGLISH A–Z + # KEYWORD MEANING INDEX (UNCAPPED!) ===
      const pool = activePool();
      const byLet = data.buildEnglishIndex(pool);
      const wrap = document.createElement('div');
      wrap.className = 'kp-idx-stack';

      const letBar = document.createElement('div');
      letBar.className = 'kp-skip-nums';
      letBar.style.maxHeight = '90px';
      for (const [L, arr] of byLet.entries()) {
        if (L === '#' && !arr.length) continue;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `kp-skip-num${state.enLetter === L ? ' is-active' : ''}`;
        b.style.minWidth = '28px';
        b.style.height = '26px';
        b.innerHTML = `<b>${L}</b>`;
        b.title = `${L}: ${arr.length} kanji`;
        b.addEventListener('click', (ev) => { ev.stopPropagation(); state.enLetter = L; buildFilterMenu(); });
        letBar.append(b);
      }
      wrap.append(letBar);

      const hits = byLet.get(state.enLetter) || [];
      const list = document.createElement('div');
      list.className = 'kp-pop-scroll';
      list.style.maxHeight = '260px';
      renderExpandableList(list, hits, (it, _i, hostEl) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'kp-pop-item';
        b.innerHTML = `
          <span class="kp-pop-rad-k" lang="ja">${it.char}</span>
          <span class="kp-pop-item-col"><span>${it.meaning}</span><span class="kp-pop-item-sub" lang="ja">${it.reading || '—'} · ${it.gradeMeta.ja}${it.kkld ? ` · KKLD #${it.kkld}` : ''}</span></span>
          <span class="kp-pop-cnt">${it.strokes}画</span>
        `;
        b.addEventListener('click', () => {
          closeAllPops();
          showDetail(it.char, { focusCamera: true });
          canvasEngine.pulseBeacon(it.char);
        });
        hostEl.append(b);
      }, { initialLimit: 150, itemNoun: 'meanings' });
      wrap.append(list);
      body.append(wrap);
    } else if (state.filterTab === 'radicals') {
      if (pendingRadicals(body, english)) return;
      // Position tabs refer to the class name. The example on a detail
      // uses the attested placement of that particular glyph.
      const pool = activePool();
      const poolRadCounts = new Map();
      for (const it of pool) {
        poolRadCounts.set(it.radNum, (poolRadCounts.get(it.radNum) || 0) + 1);
      }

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
        const posKanjiCnt = pool.filter((x) => data.radicalPosition(x) === activePosMeta.id).length;
        posInfo.innerHTML = `
          <span><b lang="ja">${activePosMeta.kanji} ${activePosMeta.id}</b> (${activePosMeta.en}) — ${activePosMeta.desc}</span>
          <button type="button" class="kp-pos-apply">Filter wall (${posKanjiCnt})</button>
        `;
        const applyPosition = posInfo.querySelector('.kp-pos-apply');
        applyPosition.textContent = english ? 'Confirmed examples (' + posKanjiCnt + ')' : '確認できる例（' + posKanjiCnt + '字）';
        applyPosition.disabled = !posKanjiCnt && !isActiveFilter('radpos',activePosMeta.id);
        applyPosition.addEventListener('click', () => {
          toggleFilter({ type: 'radpos', value: activePosMeta.id, label: `${activePosMeta.kanji} ${activePosMeta.id} (${activePosMeta.en})` });
          closeAllPops();
        });
      } else {
        posInfo.textContent = english ? 'Wall counts use the current scope. All opens the full dictionary.'
          : '「一覧」は今の範囲、「全」は辞書のすべての漢字です。';
      }

      const note = document.createElement('span');
      note.textContent = english ? 'Tabs use the usual position in a radical’s name. Placement varies.'
        : '部首名は代表的な位置で分類。字によって位置は異なります。';
      posInfo.append(note);
      const ctrlRow = document.createElement('div');
      ctrlRow.className = 'kp-rad-ctrl';
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'kp-pop-search';
      input.value = radQuery;
      input.setAttribute('aria-label',english ? 'Find a radical by name or form' : '部首名や形で検索');
      input.placeholder = english ? 'Radical name or form' : 'つちへん、土、阝…';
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
        const classes = data.dictionary ? [...data.radicalsByNum.values()] : data.radicalList;
        let hits = classes.filter((r) => {
          if (state.radPosFilter !== 'all' && (r.pos || '独立') !== state.radPosFilter) return false;
          if (q && !r.searchBlob.includes(q)) return false;
          return true;
        });
        if (state.radSortMode === 'dict') {
          hits = [...hits].sort((a, b) => a.strokes - b.strokes || a.num - b.num);
        } else {
          hits = [...hits].sort((a, b) => (poolRadCounts.get(b.num) || 0) - (poolRadCounts.get(a.num) || 0) || a.num - b.num);
        }
        list.innerHTML = '';
        let lastStroke = 0;
        renderExpandableList(list, hits, (r, _i, hostEl) => {
          if (state.radSortMode === 'dict' && r.strokes !== lastStroke) {
            lastStroke = r.strokes;
            const sep = document.createElement('div');
            sep.className = 'kp-rad-sep';
            sep.textContent = `${r.strokes}画 · ${r.strokes}-Stroke Radicals`;
            hostEl.append(sep);
          }
          const posObj = RADICAL_POSITIONS.find((p) => p.id === r.pos);
          const scopedCnt = poolRadCounts.get(r.num) || 0;
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `kp-pop-item${isActiveFilter('radical', r.num) ? ' is-active' : ''}`;
          b.innerHTML = `
            <span class="kp-pop-rad-k" lang="ja">${r.displayChar}</span>
            <span class="kp-pop-item-col">
              <span>${r.jaName || r.jaBase || r.char}${r.romaName ? ` (${r.romaName})` : ''}</span>
              <span class="kp-pop-item-sub">#${r.num} · ${r.strokes}画 · ${posObj ? `${posObj.kanji} ${posObj.roma}` : 'Solo'}${r.en ? ` · ${r.en}` : ''}</span>
            </span>
            <span class="kp-pop-cnt">${scopedCnt}</span>
          `;
          b.addEventListener('click', () => {
            toggleFilter({ type: 'radical', value: r.num, label: r.char + ' ' + (r.jaBase || r.en) });
            closeAllPops();
          });
          const all = radicalDoor(r.num);
          if (!all) { hostEl.append(b); return; }
          const pair = document.createElement('div');
          pair.className = 'kp-rad-pair';
          b.disabled = scopedCnt === 0 && !isActiveFilter('radical', r.num);
          b.dataset.radicalFilter = String(r.num);
          b.setAttribute('aria-pressed', String(isActiveFilter('radical',r.num)));
          b.setAttribute('aria-label', english
            ? 'Filter Wall by ' + r.char + ' ' + r.jaBase + ', ' + scopedCnt + ' in this scope'
            : '一覧を部首「' + r.char + '」で絞る　' + r.jaBase + '　' + scopedCnt + '字');
          b.querySelector('.kp-pop-rad-k').textContent = r.char;
          const label = b.querySelector('.kp-pop-item-col').firstElementChild;
          label.lang = 'ja';
          label.textContent = r.jaBase + (r.variant === '阝' ? ' · 阝 ' + r.jaName : '');
          b.querySelector('.kp-pop-cnt').textContent = (english ? 'Wall ' : '一覧 ') + scopedCnt;
          pair.append(b, all);
          hostEl.append(pair);
        }, { initialLimit: 150, itemNoun: english ? 'radicals' : '部首' });
      };
      input.addEventListener('input', () => fillRads(input.value));
      fillRads(radQuery);
      body.append(posBar, posInfo, ctrlRow, list);
      requestAnimationFrame(() => {
        if (state.open && input.isConnected && !pop.classList.contains('is-hidden')) input.focus({preventScroll:true});
      });
    } else if (state.filterTab === 'skip') {
      // === COMPLETE KODANSHA KKLD INTERACTIVE VISUAL 3-PART SKIP SELECTOR ===
      const english = document.body.classList.contains('ui-bi');
      const scope = effectiveScope();
      const counts = scopeCounts();
      const pool = activePool();
      const d = state.skipDraft;
      const curCode = d.pat ? (d.s1 ? (d.s2 ? `${d.pat}-${d.s1}-${d.s2}` : `${d.pat}-${d.s1}`) : d.pat) : '';
      const canonHits = curCode ? pool.filter((x) => data.matchesSingleFilter(x, { type: 'skip', value: curCode, includeAlts: false })) : [];
      const altOnlyHits = (curCode && state.skipIncludeAlts)
        ? pool.filter((x) => !canonHits.includes(x) && data.matchesSingleFilter(x, { type: 'skip', value: curCode, includeAlts: true }))
        : [];
      const previewItems = [...canonHits, ...altOnlyHits];

      const wrap = document.createElement('div');
      wrap.className = 'kp-skip-builder';

      const scopeRow = document.createElement('div');
      scopeRow.className = 'kp-pos-note';
      scopeRow.style.flexWrap = 'wrap';
      scopeRow.innerHTML = `
        <div class="kp-seg" style="flex-wrap:wrap;height:auto;max-width:100%">
          ${['joyo', 'kkld', 'all'].map((id) => `
            <button type="button" class="kp-seg-btn${scope === id ? ' is-active' : ''}" data-sk-sc="${id}" aria-pressed="${scope === id}">${scopeLabel(id, counts[id], english)}</button>
          `).join('')}
        </div>
        <label>
          <input type="checkbox" data-sk-alts ${state.skipIncludeAlts ? 'checked' : ''} /> ${english ? 'Cross-refs' : '別分類も含める'}
        </label>
      `;
      scopeRow.querySelectorAll('[data-sk-sc]').forEach((sb) => {
        sb.addEventListener('click', (ev) => {
          ev.stopPropagation();
          setCorpusScope(sb.dataset.skSc);
          buildFilterMenu();
        });
      });
      scopeRow.querySelector('[data-sk-alts]').addEventListener('change', (ev) => {
        ev.stopPropagation();
        state.skipIncludeAlts = ev.target.checked;
        buildFilterMenu();
      });
      wrap.append(scopeRow);

      // Step 1: Pattern Geometry (1 ⿰, 2 ⿱, 3 ⿴, 4 ◉)
      const s1Title = document.createElement('div');
      s1Title.className = 'kp-skip-step';
      s1Title.innerHTML = `<span>1. Choose Structure Pattern (Kodansha SKIP)</span>${curCode ? `<button type="button" class="kp-chip-clr" data-sk-clr>Reset</button>` : ''}`;
      const patGrid = document.createElement('div');
      patGrid.className = 'kp-skip-pats';
      for (const sm of SKIP_SHAPES) {
        const cnt = pool.filter((x) => data.matchesSingleFilter(x, { type: 'skip', value: sm.id, includeAlts: state.skipIncludeAlts })).length;
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.skPat = sm.id;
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

      // Helper to collect all matching codes for an item
      const codesOf = (it) => {
        const base = it.skipCanonical?.length ? it.skipCanonical : (it.skipCode ? [it.skipCode] : []);
        return state.skipIncludeAlts ? [...new Set([...base, ...(it.skipAlts || [])])] : base;
      };

      // Step 2: Part 1 Strokes (counts include canonical + optional cross-refs!)
      if (d.pat) {
        const s1Counts = new Map();
        for (const it of pool) {
          const seenN = new Set();
          for (const c of codesOf(it)) {
            const p = c.split('-');
            if (p[0] === d.pat && p[1]) seenN.add(Number(p[1]));
          }
          for (const n of seenN) s1Counts.set(n, (s1Counts.get(n) || 0) + 1);
        }
        const s1Keys = [...s1Counts.keys()].sort((a, b) => a - b);

        const s2Title = document.createElement('div');
        s2Title.className = 'kp-skip-step';
        s2Title.textContent = d.pat === '1' ? '2. Left Part Strokes' : d.pat === '2' ? '2. Top Part Strokes' : d.pat === '3' ? '2. Outer Enclosure Strokes' : '2. Total Strokes';
        const s1Row = document.createElement('div');
        s1Row.className = 'kp-skip-nums';
        for (const n of s1Keys) {
          const nb = document.createElement('button');
          nb.type = 'button';
          nb.dataset.skS1 = n;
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

        // Step 3: Part 2 Strokes
        if (d.s1) {
          const s2Counts = new Map();
          for (const it of pool) {
            const seenN = new Set();
            for (const c of codesOf(it)) {
              const p = c.split('-');
              if (p[0] === d.pat && p[1] === String(d.s1) && p[2]) seenN.add(Number(p[2]));
            }
            for (const n of seenN) s2Counts.set(n, (s2Counts.get(n) || 0) + 1);
          }
          const s2Keys = [...s2Counts.keys()].sort((a, b) => a - b);

          const s3Title = document.createElement('div');
          s3Title.className = 'kp-skip-step';
          s3Title.textContent = d.pat === '1' ? '3. Right Part Strokes' : d.pat === '2' ? '3. Bottom Part Strokes' : d.pat === '3' ? '3. Inside Part Strokes' : '3. Sub-Pattern (1–4)';
          const s2Row = document.createElement('div');
          s2Row.className = 'kp-skip-nums';
          for (const n of s2Keys) {
            const nb = document.createElement('button');
            nb.type = 'button';
            nb.dataset.skS2 = n;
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

        // Complete Unclipped Kanji Preview (shows ALL matches + clearly badges Cross-refs!)
        const prev = document.createElement('div');
        prev.className = 'kp-skip-preview';
        const countSummary = altOnlyHits.length
          ? (english
            ? `${canonHits.length} canonical + ${altOnlyHits.length} cross-ref = ${previewItems.length} total`
            : `標準${canonHits.length}字 ＋ 別分類${altOnlyHits.length}字 ＝ 計${previewItems.length}字`)
          : (english ? `${previewItems.length} kanji` : `${previewItems.length}字`);
        prev.innerHTML = `
          <div style="font-weight:600;font-size:12px;line-height:1.4;white-space:normal;color:var(--kp-ink-soft)">SKIP ${curCode} · ${scopeLabel(scope, pool.length, english)} · ${countSummary}</div>
          <div class="kp-skip-chars" style="max-height:142px;overflow-y:auto" lang="ja">
            ${canonHits.map((x) => `<button type="button" class="kp-skip-ch" data-sk-jump="${x.char}" title="${x.char} (${x.reading}) · ${x.meaning}${x.kkld ? ` · KKLD #${x.kkld}` : ''}">${x.char}</button>`).join('')}
            ${altOnlyHits.map((x) => `<button type="button" class="kp-skip-ch is-alt" data-sk-jump="${x.char}" title="Cross-ref SKIP · ${x.char} (${x.reading}) · ${x.meaning}${x.kkld ? ` · KKLD #${x.kkld}` : ''}">${x.char}</button>`).join('')}
          </div>
          <button type="button" class="kp-cta-main" data-sk-apply>Filter Wall to SKIP ${curCode} (${previewItems.length} kanji) →</button>
        `;
        if (scope === 'joyo' && d.s1 && d.s2 && pool.length && counts.kkld) {
          const shown = new Set(previewItems.map((x) => x.char));
          const extra = new Set();
          const skip = { type: 'skip', value: curCode, includeAlts: state.skipIncludeAlts };
          for (const x of data.items) {
            if (x.inKkld && !shown.has(x.char) && data.matchesSingleFilter(x, skip)) extra.add(x.char);
          }
          if (extra.size) {
            const more = document.createElement('button');
            more.type = 'button';
            more.dataset.skMore = 'kkld';
            more.className = 'kp-cta-sec';
            more.textContent = english ? `${extra.size} more in the Kodansha index` : `講談社の索引でさらに${extra.size}字`;
            more.addEventListener('click', (ev) => {
              ev.stopPropagation();
              setCorpusScope('kkld');
              buildFilterMenu();
              pop.querySelector('[data-sk-sc="kkld"]')?.focus({ preventScroll: true });
            });
            prev.append(more);
          }
        }
        prev.querySelector('[data-sk-apply]').addEventListener('click', () => {
          const sm = SKIP_SHAPES.find((s) => s.id === d.pat);
          addFilter({ type: 'skip', value: curCode, includeAlts: state.skipIncludeAlts, label: `SKIP ${curCode} (${sm?.mark || ''})` });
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
      const wrap = document.createElement('div');
      wrap.className = 'kp-idx-stack';
      const note = document.createElement('div');
      note.className = 'kp-disclosure-note';
      note.textContent = english
        ? `All ${data.topPhoneticList.length} written-part groups · each lists only the on-readings its members share.`
        : `全${data.topPhoneticList.length}の共通部品 · 各構成字が実際に共有する音読みだけを表示します。`;
      wrap.append(note);
      const list = document.createElement('div');
      list.className = 'kp-pop-scroll';
      list.style.maxHeight = '300px';
      renderExpandableList(list, data.topPhoneticList, (s, _i, hostEl) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `kp-pop-item${isActiveFilter('phonetic', s.core) ? ' is-active' : ''}`;
        b.innerHTML = `
          <span class="kp-pop-rad-k" lang="ja">${s.core}</span>
          <span class="kp-pop-item-col">
            <span>${english ? 'written part' : '共通部品'} ${s.core} · ${s.sound}</span>
            <span class="kp-pop-item-sub">${s.members.slice(0, 8).map((m) => m.char).join(' ')}</span>
          </span>
          <span class="kp-pop-cnt">${s.members.length}</span>
        `;
        b.addEventListener('click', () => {
          toggleFilter({ type: 'phonetic', value: s.core, label: `Written part 「${s.core}」 · on ${s.sound}` });
          closeAllPops();
        });
        hostEl.append(b);
      }, { initialLimit: 150, itemNoun: english ? 'written-part groups' : '共通部品' });
      wrap.append(list);
      body.append(wrap);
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
    if (state.wordTrail) setWordTrail(null);
    state.filter = state.filters[0] || { type: 'all', value: null, label: '' };
  }

  function addFilter(spec, { replaceSameType = true } = {}) {
    if (!spec || spec.type === 'all') {
      state.filters = [];
    } else {
      if ((spec.type === 'kanken' && (spec.value === '1級' || spec.value === '準1級')) || (spec.type === 'grade' && spec.value === 'ext')) {
        state.corpusScope = 'all';
        state.includeBeyondJoyo = true;
      }
      // The array identifies this exact filter choice to pending requests.
      const kept = replaceSameType ? state.filters.filter(f => f.type !== spec.type) : state.filters;
      state.filters = [...kept, spec];
    }
    syncCompatFilter();
    renderPoster({ animate: true, autoFit: true });
  }

  function toggleFilter(spec) {
    const idx = state.filters.findIndex((f) => f.type === spec.type && String(f.value) === String(spec.value));
    if (idx >= 0) {
      state.filters = state.filters.filter((_, i) => i !== idx);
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
        state.corpusScope = 'all';
        state.includeBeyondJoyo = true;
      }
      state.filters = [nextFilter];
    }
    syncCompatFilter();
    renderPoster({ animate: true, autoFit: true });
  }

  function renderRemixKey() {
    const key = el('remix-key');
    if (!key) return;
    const english = document.body.classList.contains('ui-bi');
    const funkyBtn = el('btn-fs-funky');
    if (funkyBtn) {
      const funkyLabel = english ? 'Funky Remix colors' : 'FUNKYの配色';
      funkyBtn.setAttribute('aria-label', funkyLabel);
      funkyBtn.title = funkyLabel;
    }
    const show = state.colorBy === 'funky';
    key.classList.toggle('is-hidden', !show);
    if (!show) {
      key.open = false;
      return;
    }
    const lang = english ? 'en' : 'ja';
    const summary = key.querySelector('summary');
    if (summary) {
      summary.textContent = english ? 'Color key' : '色の手引き';
      summary.setAttribute('aria-label', english ? 'Color key' : '色の手引き');
    }
    const existing = key.querySelector('.kp-rk-body');
    if (existing && key.dataset.lang === lang) return;
    const wasOpen = Boolean(key.open);
    if (existing) existing.remove();
    const body = document.createElement('div');
    body.className = 'kp-rk-body';
    body.lang = lang;
    body.tabIndex = 0;
    body.setAttribute('role', 'region');
    body.setAttribute('aria-label', english ? 'Color key' : '色の手引き');
    const intro = document.createElement('p');
    intro.className = 'kp-rk-intro';
    intro.textContent = english
      ? 'Hue shows the radical group. Wall rank and review enrollment change emphasis.'
      : '色は部首のまとまりを示します。壁内の順位と復習の登録が強調を変えます。';
    body.append(intro);
    for (const realm of RADICAL_REALMS) {
      const row = document.createElement('div');
      row.className = 'kp-rk-row';
      row.dataset.realm = realm.id;
      row.style.setProperty('--sw', data.colorFor({ realm }, 'funky', true));
      const sw = document.createElement('span');
      sw.className = 'kp-rk-sw';
      sw.setAttribute('aria-hidden', 'true');
      const mark = document.createElement('span');
      mark.className = 'kp-rk-mark';
      mark.lang = 'ja';
      mark.textContent = realm.mark;
      const name = document.createElement('span');
      name.className = 'kp-rk-name';
      name.textContent = english ? realm.name : (REMIX_REALM_JA[realm.id] || realm.name);
      row.append(sw, mark, name);
      body.append(row);
    }
    key.append(body);
    key.dataset.lang = lang;
    key.open = wasOpen;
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
    renderRemixKey();

    // 1) Multi-filter pills + Isolate/In-Place toggle + Live Slice SRS Progress & Drill launcher!
    if (hasFilters) {
      const english = document.body.classList.contains('ui-bi');
      state.filters.forEach((f, idx) => {
        const chip = document.createElement('span');
        chip.className = 'kp-chip';
        const label = document.createElement('span');
        label.textContent = f.label;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.setAttribute('aria-label', english ? `Remove ${f.label}` : `${f.label} を削除`);
        remove.textContent = '×';
        remove.addEventListener('click', () => {
          if (state.filters[idx] !== f) return;
          state.filters = state.filters.filter((_, i) => i !== idx);
          syncCompatFilter();
          renderPoster({ animate: true, autoFit: true });
        });
        chip.append(label, remove);
        chipsBox.append(chip);
      });

      // Isolate vs In-Place segmented control right next to active filters
      const fseg = document.createElement('div');
      fseg.className = 'kp-seg';
      fseg.innerHTML = `
        <button type="button" class="kp-seg-btn${state.filterMode === 'isolate' ? ' is-active' : ''}" data-fmode="isolate" style="height:24px;padding:0 7px;font-size:10.5px">Isolate</button>
        <button type="button" class="kp-seg-btn${state.filterMode === 'highlight' ? ' is-active' : ''}" data-fmode="highlight" style="height:24px;padding:0 7px;font-size:10.5px">In Place</button>
      `;
      if (state.filters.some(f => f.type !== 'studyLevel')) chipsBox.append(fseg);

      // Slice Review Enrollment bar (STRICT direct kanji enrollment ONLY — zero Frontier/word inflation!) + Rapid Drill button!
      if (matched.length > 0) {
        const enrolledInSlice = matched.filter((x) => x.kanjiStudy?.enrolled).length;
        const wordSeenInSlice = matched.filter((x) => !x.kanjiStudy?.enrolled && x.relatedWords?.studiedCount > 0).length;
        const practicedInSlice = matched.filter((x) => x.skillEvidence?.attemptCount > 0).length;
        const pct = Math.round((enrolledInSlice / matched.length) * 100);
        const sbar = document.createElement('span');
        sbar.className = 'kp-slice-bar';
        const extras = [];
        if (practicedInSlice > 0) extras.push(`${practicedInSlice} practiced`);
        if (wordSeenInSlice > 0) extras.push(`${wordSeenInSlice} in words`);
        sbar.innerHTML = `
          <span>${enrolledInSlice}/${matched.length} in Review (${pct}%)${extras.length ? ` · <span class="kp-slice-extra">${extras.join(' · ')}</span>` : ''}</span>
          <span class="kp-slice-meter"><span class="kp-slice-fill" style="width:${pct}%"></span></span>
        `;
        const drillBtn = document.createElement('button');
        drillBtn.type = 'button';
        drillBtn.className = 'kp-drill-btn';
        drillBtn.textContent = 'Drill Slice ▶';
        drillBtn.title = 'Practice-only reading flash drill across these matching kanji';
        drillBtn.addEventListener('click', () => startSliceDrill(matched));
        sbar.append(drillBtn);

        // Dedicated 10級 Sensei Shibui Atelier launcher whenever Kanken 10級 / Grade 1 is active!
        const isKanken10Slice = state.filters.some(
          (f) => (f.type === 'kanken' && f.value === '10級') || (f.type === 'grade' && f.value === 'g1'),
        );
        if (isKanken10Slice) {
          const atBtn = document.createElement('button');
          atBtn.type = 'button';
          atBtn.className = 'kp-atelier-pill';
          atBtn.dataset.act = 'open-atelier-10kyu';
          atBtn.textContent = '習 10級 Atelier · 80 Kanji ▶';
          atBtn.title = 'Open Sensei’s Shibui Atelier for 音 & all 80 Kanken 10級 kanji (Reading · Strokes · Brush Writing)';
          atBtn.addEventListener('click', () => {
            const target = (state.selectedChar && matched.some((x) => x.char === state.selectedChar))
              ? state.selectedChar
              : (matched.some((x) => x.char === '音') ? '音' : matched[0]?.char || '音');
            void practice.open(target);
          });
          sbar.append(atBtn);
        }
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
        const pc = { enrolled: 0, due: 0, learning: 0, growing: 0, mastered: 0, wordSeen: 0, practiced: 0, frontier: 0, unseen: 0 };
        for (const x of pool) {
          if (x.kanjiStudy?.enrolled) {
            pc.enrolled += 1;
            if (x.srsTier === 'due') pc.due += 1;
            else if (x.srsTier === 'mastered') pc.mastered += 1;
            else if (x.srsTier === 'growing') pc.growing += 1;
            else pc.learning += 1;
          }
          if (x.relatedWords?.studiedCount > 0) pc.wordSeen += 1;
          if (x.skillEvidence?.attemptCount > 0) pc.practiced += 1;
          if (x.frontier?.isSuggested) pc.frontier += 1;
          if (!x.kanjiStudy?.enrolled && !x.frontier?.isSuggested && !(x.relatedWords?.studiedCount > 0) && !(x.skillEvidence?.attemptCount > 0)) pc.unseen += 1;
        }
        entries = [
          { type: 'srs', value: 'enrolled', label: `In Review (${pc.enrolled})`, color: dark ? '#ebb952' : '#a37114', kind: 'gold' },
          { type: 'srs', value: 'due',      label: `Due (${pc.due})`, color: dark ? '#f07160' : '#b83b2a', kind: 'shuten' },
          { type: 'srs', value: 'learning', label: `Learning (${pc.learning})`, color: dark ? '#e3be68' : '#b88b2e', kind: 'gold-soft' },
          { type: 'srs', value: 'growing',  label: `Growing (${pc.growing})`, color: dark ? '#ebb952' : '#a37114', kind: 'gold' },
          { type: 'srs', value: 'mastered', label: `Strong (${pc.mastered})`, color: dark ? '#f6d272' : '#885808', kind: 'gold-deep' },
          { type: 'srs', value: 'wordSeen', label: `In Words (${pc.wordSeen})`, color: dark ? '#73b0ff' : '#1f4b82', kind: 'thread' },
          { type: 'srs', value: 'practiced', label: `Practiced (${pc.practiced})`, color: dark ? '#4ad8de' : '#0f7a80', kind: 'kenten' },
          { type: 'srs', value: 'frontier', label: `Suggested Next (${pc.frontier})`, color: dark ? '#4ad8de' : '#0f7a80', kind: 'crop' },
          { type: 'srs', value: 'unseen',   label: `Unexplored (${pc.unseen})`, color: dark ? '#56657c' : '#979184', kind: 'dot' },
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
        const swClass = e.kind ? `kp-swatch is-${e.kind}` : 'kp-swatch';
        b.innerHTML = `<span class="${swClass}" style="--sw:${e.color};background:${e.kind === 'crop' || e.kind === 'kenten' || e.kind === 'thread' ? 'transparent' : e.color}"></span><span>${e.label}</span>`;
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
    fBtn.title = 'Show only kanji 1 step away from unlocking via shared on-readings, words, or radicals!';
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
  function uniqueWordExamples(partners) {
    const seen = new Set();
    return (partners || []).filter((p) => {
      const key = JSON.stringify([p?.word, p?.reading, p?.meaning]);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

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
    const family = data.readingFamily(anchor.char);
    if (state.relationLens === 'sound' && !family) { closeGatherPlate(); return; }
    const english = document.body.classList.contains('ui-bi');
    const wordPartners = anchor.inBunki ? (data.getCompoundPartners?.(anchor.char) || []) : [];
    const wordCount = uniqueWordExamples(wordPartners).length;
    const radCnt = anchor.radNum > 0 ? activePool().filter((x) => x.radNum === anchor.radNum && x.char !== anchor.char).length : 0;
    const partsCnt = anchor.parts.filter((p) => p !== anchor.char && data.byChar.has(p)).length + (anchor.usedAsPartIn?.length || 0);

    const lensTabs = [
      wordPartners.length ? { id: 'words', label: english ? `Words (${wordCount})` : `熟語（${wordCount}）`, dot: 'var(--kp-gold)' } : null,
      family ? { id: 'sound', label: english ? `Also read as 「${family.sound}」 (${family.members.length - 1})` : `同音「${family.sound}」（${family.members.length - 1}）`, dot: 'var(--kp-shu)' } : null,
      radCnt > 0 ? { id: 'radical', label: english ? `Radical ${anchor.radObj.displayChar} (${radCnt})` : `部首 ${anchor.radObj.displayChar}（${radCnt}）`, dot: 'var(--kp-ai)' } : null,
      partsCnt > 0 ? { id: 'parts', label: english ? `Parts (${partsCnt})` : `部品（${partsCnt}）`, dot: 'var(--kp-teal)' } : null,
    ].filter(Boolean);

    const lensHeadline = state.relationLens === 'words'
      ? `Everyday Compound Words Built with 「${anchor.char}」`
      : state.relationLens === 'sound'
      ? (english
        ? `Shared written part 「${family.core}」 · on-reading ${family.sound}`
        : `共通部品「${family.core}」 · 音読み ${family.sound}`)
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
          ${(state.relationLens === 'sound' && family) || state.relationLens === 'radical' ? `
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
              ? `<span class="kp-gt-word" style="color:${e.color}" lang="ja">${e.label}</span><span class="kp-gt-wrd">${english ? 'shared on-reading' : '共通の音読み'}</span>`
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
      if (state.relationLens === 'sound' && family) {
        addFilter({ type: 'phonetic', value: family.core, label: english ? `Written part 「${family.core}」 · on ${family.sound}` : `共通部品「${family.core}」 · 音 ${family.sound}` });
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

  // The relation switch stays above the selected glyph.
  function renderElevatedBar() {
    const bar = el('elev-bar');
    const keepFocus = bar.contains(document.activeElement);
    if (!state.elevated || !state.selectedChar || state.relationLens === 'none') {
      bar.classList.add('is-hidden');
      bar.innerHTML = '';
      return;
    }
    const it = data.byChar.get(state.selectedChar);
    if (!it) { bar.classList.add('is-hidden'); return; }
    const wordPartners = it.inBunki ? (data.getCompoundPartners?.(it.char) || []) : [];
    const wordCount = uniqueWordExamples(wordPartners).length;
    const family = data.readingFamily(it.char);
    const english = document.body.classList.contains('ui-bi');
    const radCnt = it.radNum > 0 ? activePool().filter((x) => x.radNum === it.radNum && x.char !== it.char).length : 0;
    const partsCnt = new Set([...it.parts, ...(it.usedAsPartIn || []).map(host => host.char)]
      .filter(ch => ch !== it.char && data.byChar.has(ch))).size;

    const tabs = [
      wordPartners.length ? { id: 'words', label: english ? `Words (${wordCount})` : `熟語（${wordCount}）`, dot: 'var(--kp-gold)' } : null,
      family?.members.some(m => m.char !== it.char) ? { id: 'sound', label: english ? 'On-reading' : '音読み', dot: 'var(--kp-shu)' } : null,
      radCnt > 0 ? { id: 'radical', label: english ? `Radical ${it.radObj.displayChar}` : `部首 ${it.radObj.displayChar}`, dot: 'var(--kp-ai)' } : null,
      partsCnt > 0 ? { id: 'parts', label: english ? `Parts (${partsCnt})` : `部品（${partsCnt}）`, dot: 'var(--kp-teal)' } : null,
    ].filter(Boolean);

    const compact = english
      ? { words:'Words', sound:'Sound', radical:'Radical', parts:'Parts' }
      : { words:'熟語', sound:'音読み', radical:'部首', parts:'部品' };
    bar.classList.remove('is-hidden');
    bar.innerHTML = `
      <button type="button" class="kp-gt-back" data-ev="down" lang="${english?'en':'ja'}" title="${english ? 'Back to Wall (Esc)' : '一覧へ戻る (Esc)'}"><span>↓</span><span>${english ? 'Wall' : '一覧'}</span></button>
      <div class="kp-gt-tabs">
        ${tabs.map((t) => `<button type="button" class="kp-rel-btn${state.relationLens === t.id ? ' is-active' : ''}" data-ev-lens="${t.id}" lang="${english?'en':'ja'}" aria-label="${t.label}" style="--kp-current:${t.dot}" aria-pressed="${state.relationLens === t.id}"><span class="kp-x-dot" style="background:${t.dot}"></span><span class="kp-wide">${t.label}</span><span class="kp-pocket">${compact[t.id]}</span></button>`).join('')}
      </div>
      <span class="kp-elev-tip">${english ? 'Choose a kanji · Esc to return' : '漢字を選ぶ · Escで戻る'}</span>
    `;
    const active = bar.querySelector('[aria-pressed="true"]');
    if (active) {
      const rail = active.parentElement;
      if (rail && rail.scrollWidth > rail.clientWidth) {
        const r = rail.getBoundingClientRect();
        const button = active.getBoundingClientRect();
        rail.scrollLeft += (button.left + button.right - r.left - r.right) / 2;
      }
      if (keepFocus) active.focus({ preventScroll: true });
    }
    bar.querySelector('[data-ev="down"]').addEventListener('click', () => canvasEngine.setElevated(false));
    bar.querySelectorAll('[data-ev-lens]').forEach((b) => {
      b.addEventListener('click', () => {
        state.relationLens = b.dataset.evLens;
        canvasEngine.setRelationLens(state.relationLens);
        canvasEngine.setElevated(true);
        renderElevatedBar();
        renderRelationBar();
      });
    });
  }

  // Self-Explaining Scale Mode Selector Strip (only visible when Scale is active!)
  function renderScaleBar() {
    const sb = el('scalebar');
    const show = state.sheetMode === 'scale';
    sb.classList.toggle('is-hidden', !show);
    if (!show) return;
    const activeMeta = SCALE_METRICS.find((m) => m.id === state.scaleBy) || SCALE_METRICS[0];
    sb.innerHTML = `
      <span class="kp-sb-lbl">SCALE TILES BY:</span>
      <div class="kp-seg">
        ${SCALE_METRICS.map((m) => `<button type="button" class="kp-seg-btn${state.scaleBy === m.id ? ' is-active' : ''}" data-scale-by="${m.id}" style="height:24px;padding:0 9px;font-size:11px">${m.short}</button>`).join('')}
      </div>
      <span class="kp-sb-desc">${activeMeta.desc}</span>
    `;
    sb.querySelectorAll('[data-scale-by]').forEach((b) => {
      b.addEventListener('click', () => {
        state.scaleBy = b.dataset.scaleBy;
        renderPoster({ animate: true, autoFit: true });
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
    const wordCount = uniqueWordExamples(wordPartners).length;
    const family = data.readingFamily(it.char);
    const english = document.body.classList.contains('ui-bi');
    const radCnt = it.radNum > 0 ? activePool().filter((x) => x.radNum === it.radNum && x.char !== it.char).length : 0;
    const partsCnt = it.parts.filter((p) => p !== it.char && data.byChar.has(p)).length + (it.usedAsPartIn?.length || 0);

    if (state.relationLens === 'sound' && !family) {
      state.relationLens = 'none';
      canvasEngine.setRelationLens('none');
    }

    const opts = [
      { id: 'none',    label: english ? 'Clear' : '解除' },
      wordPartners.length ? { id: 'words', label: english ? `Words (${wordCount})` : `熟語（${wordCount}）`, dot: 'var(--kp-gold)' } : null,
      family ? { id: 'sound', label: english ? `Also read as 「${family.sound}」 (${family.members.length - 1})` : `同音「${family.sound}」（${family.members.length - 1}）`, dot: 'var(--kp-shu)' } : null,
      radCnt > 0 ? { id: 'radical', label: english ? `Radical ${it.radObj.displayChar} (${radCnt})` : `部首 ${it.radObj.displayChar}（${radCnt}）`, dot: 'var(--kp-ai)' } : null,
      partsCnt > 0 ? { id: 'parts', label: english ? `Parts (${partsCnt})` : `部品（${partsCnt}）`, dot: 'var(--kp-teal)' } : null,
    ].filter(Boolean);

    const activeRelCount = state.relationLens !== 'none' ? canvasEngine.getRelationCount() : 0;

    const makeButtons = (target) => {
      for (const o of opts) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `kp-rel-btn${state.relationLens === o.id ? ' is-active' : ''}`;
        b.dataset.relLens = o.id;
        b.setAttribute('aria-pressed', String(state.relationLens === o.id));
        b.innerHTML = `${o.dot ? `<span class="kp-x-dot" style="background:${o.dot}"></span>` : ''}<span>${o.label}</span>`;
        b.addEventListener('click', () => {
          state.relationLens = (state.relationLens === o.id && o.id !== 'none') ? 'none' : o.id;
          canvasEngine.setRelationLens(state.relationLens);
          if (state.relationLens !== 'none') {
            const relChars = canvasEngine.getRelationEntries().map((e) => e.char);
            if (relChars.length) canvasEngine.frameChars([it.char, ...relChars], true);
            // Automatically lift words & shared-reading peers clear of the wall for legibility.
            if (state.relationLens === 'words' || state.relationLens === 'sound') {
              canvasEngine.setElevated(true);
            } else {
              canvasEngine.setElevated(false);
            }
          } else {
            canvasEngine.setElevated(false);
          }
          renderRelationBar();
          renderElevatedBar();
        });
        target.append(b);
      }

      if (activeRelCount > 0) {
        const gBtn = document.createElement('button');
        gBtn.type = 'button';
        gBtn.className = `kp-rel-btn kp-gather-btn${state.elevated ? ' is-active' : ''}`;
        gBtn.dataset.actGather = '1';
        gBtn.title = state.elevated
          ? (english ? 'Settle the floating kanji back onto the wall (G)' : '浮かんだ漢字を壁に戻す (G)')
          : (english ? 'Lift connected kanji above the wall (G)' : 'つながる漢字を浮かせる (G)');
        gBtn.innerHTML = state.elevated
          ? `<span>↓ ${english ? 'Flat on Wall' : '壁に戻す'}</span>`
          : `<span>↑ ${english ? 'Lift Together' : '浮かせる'} (${activeRelCount + 1})</span>`;
        gBtn.addEventListener('click', () => {
          canvasEngine.setElevated(!state.elevated);
        });
        target.append(gBtn);
      }
    };

    bar.innerHTML = `<span class="kp-rel-lbl">${english ? 'Highlight for' : 'ハイライト'} <b lang="ja">${it.char}</b>${english ? ':' : '：'}</span>`;
    makeButtons(bar);
    const detailVisible = !el('detail').classList.contains('is-hidden');
    bar.classList.toggle('is-hidden', detailVisible || state.elevated);

    if (dWrap && dRels) {
      dRels.innerHTML = '';
      makeButtons(dRels);
      dWrap.classList.remove('is-hidden');
    }
  }

  // === MAIN RENDER ORCHESTRATOR ===
  // An exact search can span grades or scopes. Draw just its extra characters
  // without broadening the study pool, the practice choices or the saved filters.
  function focusedLayout(pool) {
    const local = state.filters.filter(f => f.type !== 'studyLevel');
    const matched = local.length ? pool.filter(x => data.matchesFilters(x, local)) : pool;
    const visible = state.filterMode === 'isolate' ? matched : pool;
    const matchSet = local.length ? new Set(matched.map(x => x.char)) : null;
    const focus = state.wordFocus?.chars || (state.selectedChar ? [state.selectedChar] : []);
    const extra = [];
    for (const ch of focus) {
      const item = data.byChar.get(ch);
      if (!item || visible.includes(item) || extra.includes(item)) continue;
      extra.push(item);
      matchSet?.add(ch);
    }
    const renderList = extra.length ? visible.concat(extra) : visible;
    return { local, matched, matchSet, renderList, extras: extra.length };
  }

  function renderPoster({ animate = false, autoFit = false, syncRecord = false } = {}) {
    const paper = syncPaperDom();
    if (syncRecord) data.srsCounts = data.syncSrs();

    const pool = activePool();
    const hasFilter = state.filters.length > 0;
    const { local, matched, renderList, matchSet, extras } = focusedLayout(pool);
    state.exactExtras = extras > 0;

    el('count').textContent = local.length
      ? `${matched.length.toLocaleString()} / ${pool.length.toLocaleString()}`
      : `${pool.length.toLocaleString()} kanji`;

    if (extras) el('count').textContent += ' + ' + extras;
    const ordMeta = ORDER_MODES.find((o) => o.id === state.orderBy) || ORDER_MODES[0];
    const colMeta = COLOR_MODES.find((c) => c.id === state.colorBy) || COLOR_MODES[0];
    const compactHdr = window.innerWidth <= 1820;
    const SHORT_ORD = { grade: 'Grade', dict: 'Dict 部首', kkld: 'KKLD', kanken: 'Kanken', radical: 'Radicals', freq: 'Freq', phonetic: 'Readings', shape: 'Shape', jlpt: 'JLPT', strokes: 'Strokes', srs: 'Study' };
    const SHORT_COL = { mono: 'Mono', funky: '✦ Remix', srs: 'Study', grade: 'Grade', kanken: 'Kanken', freq: 'Freq', jlpt: 'JLPT', realm: 'Realm', shape: 'Shape', strokes: 'Strokes' };
    el('lbl-order').textContent = compactHdr ? (SHORT_ORD[ordMeta.id] || ordMeta.label) : ordMeta.label;
    el('lbl-color').textContent = compactHdr ? (SHORT_COL[colMeta.id] || colMeta.label) : colMeta.label.replace(' Ink', '');
    el('btn-color')?.classList.toggle('is-funky-on', state.colorBy === 'funky');
    el('btn-fs-funky')?.classList.toggle('is-active', state.colorBy === 'funky');
    el('btn-fs-funky')?.setAttribute('aria-pressed', String(state.colorBy === 'funky'));
    const extBtn = el('btn-ext');
    const english = document.body.classList.contains('ui-bi');
    const scope = effectiveScope();
    const scopeText = scopeLabel(scope, pool.length, english);
    extBtn.textContent = `${scopeText} ▾`;
    extBtn.title = english ? `Switch dictionary scope · ${scopeText}` : `検索範囲を切り替え · ${scopeText}`;
    extBtn.classList.toggle('is-active', scope !== 'joyo');

    const filterBtn = el('btn-filter');
    filterBtn.classList.toggle('is-active', hasFilter);
    filterBtn.innerHTML = hasFilter ? `<span lang="ja">索</span><span>Index (${state.filters.length})</span><span>▾</span>` : `<span lang="ja">索</span><span>Index</span><span>▾</span>`;

    renderScaleBar();
    renderRibbon(matched, pool);
    renderMasteryJourney();

    // Empty state check
    const emptyEl = el('empty');
    if (!renderList.length) {
      emptyEl.classList.remove('is-hidden');
      const code = pool.length && state.filters.find(f => f.type === 'studyLevel')?.value;
      const reset = root.querySelector('[data-act="clear-filters"]');
      reset.textContent = code ? (english ? 'Show ' + code : code + 'を表示')
        : (english ? 'Reset filters' : '絞り込みを解除');
      el('empty-sub').textContent = code
        ? (english ? 'These filters found no kanji in ' + code + '.' : code + 'にこの条件の漢字はありません。')
        : state.filters.some((f) => f.type === 'srs')
        ? 'Open any kanji and tap “Add / Quiz SRS” or save words in Bunki to see them illuminate here.'
        : 'Try removing one of your stacked filters to widen the broadsheet.';
    } else {
      emptyEl.classList.add('is-hidden');
    }

    const groups = data.groupItems(renderList, state.orderBy);
    const titleJa = hasFilter
      ? `漢字一覧表 · ${state.filters.map((f) => f.label).join(' × ')}`
      : `漢字一覧表（${scopeLabel(scope, pool.length, false)}字）`;
    const modeTag = state.sheetMode === 'scale' ? `SCALE · ${ordMeta.label.toUpperCase()}` : ordMeta.label.toUpperCase();
    const subtitle = `${renderList.length.toLocaleString()} KANJI · ${modeTag} · ${colMeta.label.toUpperCase()}`;

    // A restored Wall may own a different level from the global control.
    // Resolve only the few characters enlarged to a specimen in this layout.
    const band = state.filters.find(f => f.type === 'studyLevel')?.value;
    const examples = new Map();
    const exampleFor = band ? ch => {
      if (!examples.has(ch)) {
        const row = host.getWordsForKanji?.(ch, 1, band)?.[0];
        examples.set(ch, row?.jlpt === band && row.word?.includes(ch) && row.reading && row.meaning ? row : null);
      }
      return examples.get(ch);
    } : null;

    canvasEngine.setLayout({
      data,
      groups,
      matchSet,
      exampleFor,
      colorMode: state.colorBy,
      studyMarks: state.showStudyMarks,
      mode: state.sheetMode,
      scaleMetric: state.scaleBy,
      paperStock: paper,
      titleJa,
      subtitle,
      animate,
      autoFit,
      reading: state.sheetMode === 'wall' && !state.huntSavedState && !state.drill,
    });
    // Changing or clearing a filter may leave the same detail open. Update
    // its examples without resetting the camera, stroke player or quiz.
    if (state.selectedChar) {
      renderDetailWords(state.selectedChar);
      if (syncRecord) renderStudiedWords(el('d-word-ev'),
        data.byChar.get(state.selectedChar)?.relatedWords?.words || [], english);
    }
    if (state.elevated) renderElevatedBar();
  }

  // Only a glyph deliberately opened from this exact printed word owns a
  // return. Looking the spelling up again could silently change the reading.
  function wordMapKey() {
    const { width, height } = canvasEngine.canvas;
    return [width, height, canvasEngine.getVisibleCount(), state.sheetMode, state.scaleBy,
      state.orderBy, state.corpusScope, state.filterMode, state.fullscreen].join('/');
  }

  function setWordTrail(trail) {
    state.wordTrail = trail;
    const button = root.querySelector('[data-act="close-detail"]');
    const english = document.body.classList.contains('ui-bi');
    const source = trail?.via?.trail.glyph;
    const to = trail && [source, trail.focus.word, trail.focus.reading].filter(Boolean).join('、');
    const label = trail ? (english ? 'Back to ' + to : to + 'に戻る')
      : (english ? 'Close detail' : '詳細を閉じる');
    button.title = label;
    button.setAttribute('aria-label', label);
    button.classList.toggle('kp-word-back', !!trail);
    button.textContent = trail ? '←' : '×';
    if (!trail) return;
    const slip = document.createElement('span');
    slip.lang = 'ja';
    for (const ch of source || trail.focus.word) {
      if (ch !== (source || trail.glyph)) { slip.append(ch); continue; }
      const ink = document.createElement('b');
      ink.textContent = ch;
      slip.append(ink);
    }
    button.append(slip);
  }

  function backToWord() {
    const trail = state.wordTrail;
    if (!trail || !state.open || state.selectedChar !== trail.glyph || state.huntSavedState || state.drill) return false;
    const via = trail.via;
    if (via) {
      showDetail(via.trail.glyph, { fromWord: via.trail });
      el('d-reference').open = via.reference;
    } else setWordFocus(trail.focus);
    canvasEngine.resize();
    // A rotated page has a different grid. Frame the same printed form there,
    // never the old coordinates. Preserve an exact pan and zoom otherwise.
    const place = via || trail;
    if (wordMapKey() === place.map) canvasEngine.setCamera(place.camera, false);
    else {
      renderPoster({ animate: false, autoFit: false });
      if (via) canvasEngine.zoomToKanji(via.trail.glyph, 2.5);
      else canvasEngine.frameChars(state.wordFocus.chars, false);
    }
    const card = via ? el('detail') : el('word-focus').querySelector('.kp-wf-card');
    const target = via
      ? [...el('d-cousins').querySelectorAll('.kp-cousin-btn')].find(b => b.querySelector('.kp-cousin-k')?.textContent === via.peer)
      : [...card.querySelectorAll('.kp-wf-char')].find(b => b.textContent === trail.glyph);
    card.scrollTop = place.scroll;
    if (target) {
      const box = card.getBoundingClientRect(), hit = target.getBoundingClientRect();
      if (hit.top < box.top) card.scrollTop += hit.top - box.top;
      else if (hit.bottom > box.bottom) card.scrollTop += hit.bottom - box.bottom;
      target.focus({ preventScroll: true });
    }
    return true;
  }

  function buildWordFocusDom(wf) {
    const box = el('word-focus');
    if (!box || !wf) return;
    const english = document.body.classList.contains('ui-bi');
    box.innerHTML = '';
    const card = document.createElement('div');
    card.className = 'kp-wf-card';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'kp-wf-close';
    closeBtn.dataset.act = 'close-word-focus';
    closeBtn.setAttribute('aria-label', english ? 'Close focused word' : '単語フォーカスを閉じる');
    closeBtn.textContent = '×';

    const wordEl = document.createElement('div');
    wordEl.className = 'kp-wf-word';
    wordEl.lang = 'ja';
    wordEl.textContent = wf.word;

    const readEl = document.createElement('div');
    readEl.className = 'kp-wf-reading';
    readEl.lang = 'ja';
    readEl.textContent = wf.reading || '—';

    const meanEl = document.createElement('div');
    meanEl.className = 'kp-wf-meaning';
    meanEl.textContent = wf.meaning || '';

    const actions = document.createElement('div');
    actions.className = 'kp-wf-actions';
    const skyBtn = document.createElement('button');
    skyBtn.type = 'button';
    skyBtn.className = 'kp-wf-btn kp-wf-sky';
    skyBtn.dataset.act = 'open-word-in-sky';
    skyBtn.textContent = english ? 'Open in Sky' : '宙で開く';
    skyBtn.disabled = typeof window.__SKY__?.openWord !== 'function';
    skyBtn.classList.toggle('is-hidden', skyBtn.disabled);
    const pageBtn = document.createElement('button');
    pageBtn.type = 'button';
    pageBtn.className = 'kp-wf-btn';
    pageBtn.dataset.act = 'open-word-page';
    pageBtn.textContent = english ? 'Open entry ›' : '項目を見る ›';
    pageBtn.disabled = typeof host.openEntry !== 'function';
    pageBtn.classList.toggle('is-hidden', pageBtn.disabled);
    actions.append(skyBtn, pageBtn);

    const charsWrap = document.createElement('div');
    charsWrap.className = 'kp-wf-chars';
    const charsLabel = document.createElement('span');
    charsLabel.className = 'kp-wf-chars-lbl';
    charsLabel.textContent = english ? 'Study a character' : '一字を調べる';
    charsWrap.append(charsLabel);
    for (const ch of wf.chars) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'kp-wf-char';
      b.lang = 'ja';
      b.textContent = ch;
      b.title = english ? `Open ${ch} in the specimen inspector` : `${ch} の詳細を開く`;
      b.addEventListener('click', () => {
        if (!state.open || state.wordFocus !== wf || !b.isConnected) return;
        const fromWord = { focus: wf, glyph: ch, scroll: card.scrollTop,
          camera: canvasEngine.getCamera(), map: wordMapKey() };
        showDetail(ch, { focusCamera: true, fromWord });
        canvasEngine.pulseBeacon(ch);
        root.querySelector('[data-act="close-detail"]').focus({ preventScroll: true });
      });
      charsWrap.append(b);
    }

    card.append(closeBtn, wordEl, readEl, meanEl, actions, charsWrap);
    box.append(card);
    box.classList.remove('is-hidden');
  }

  function setWordFocus(h) {
    const word = String(h?.word || '');
    if (!word) return false;
    const wanted = Array.isArray(h.chars) && h.chars.length ? new Set(h.chars.map(String)) : null;
    const chars = [...word].filter((ch, i, all) => all.indexOf(ch) === i && data.byChar.has(ch) && (!wanted || wanted.has(ch)));
    const wf = { word, reading: String(h.reading || ''), meaning: String(h.meaning || ''), chars };
    state.wordFocus = wf;
    state.wordTrail = null;
    state.selectedChar = null;
    state.relationLens = 'none';
    state.gatherOpen = false;
    state.elevated = false;
    canvasEngine.setElevated(false);
    canvasEngine.setSelected(null);
    canvasEngine.setSearchPreview(null);
    canvasEngine.setRelationLens('none');
    el('detail').classList.add('is-hidden');
    el('gather').classList.add('is-hidden');
    renderRelationBar();
    renderElevatedBar();

    if (needsExactLayout(chars)) renderPoster({ animate: false, autoFit: false });
    buildWordFocusDom(wf);
    canvasEngine.frameChars(chars, true);
    return true;
  }

  // === MUSEUM SPECIMEN INSPECTOR (Right Slide-Over Drawer) ===
  function showDetail(ch, { focusCamera = false, fromWord = null } = {}) {
    const it = data.byChar.get(ch);
    if (!it) return;
    const english = document.body.classList.contains('ui-bi');
    const changed = state.selectedChar !== ch || !!state.wordFocus;
    if (changed) state.pendingDoor = null;
    if (state.wordFocus || !el('word-focus')?.classList.contains('is-hidden')) clearWordFocus(false);
    state.selectedChar = ch;
    if (changed && needsExactLayout([ch])) renderPoster({ animate: false, autoFit: false });
    canvasEngine.setSelected(ch);
    if (focusCamera) canvasEngine.zoomToKanji(ch, 2.5);

    const det = el('detail');
    const glyphChanged = det.dataset.glyph !== ch;
    det.dataset.glyph = ch;
    if (glyphChanged || fromWord) {
      det.scrollTop = 0;
      const ref = el('d-reference');
      if (ref) ref.open = false;
    }
    const wasHidden = det.classList.contains('is-hidden');
    det.classList.remove('is-hidden');
    el('spark-box').classList.add('is-hidden');

    const relTitle = el('d-rel-title');
    if (relTitle) relTitle.textContent = english ? 'Connections' : 'つながり';
    const refLabel = el('d-reference-label');
    if (refLabel) refLabel.textContent = english ? 'Reference' : '参考情報';

    const setActLabel = (act, aria, title) => {
      const b = root.querySelector(`[data-act="${act}"]`);
      if (!b) return;
      b.setAttribute('aria-label', aria);
      if (title) b.title = title;
    };
    setActLabel('replay-strokes', english ? 'Replay strokes' : '筆順を再生', english ? 'Replay stroke order' : '筆順を再生');
    setActLabel('toggle-stroke-nums', english ? 'Stroke numbers' : '筆順の番号');
    setActLabel('open-brush', english ? 'Brush studio' : '筆で書く', english ? 'Brush studio' : '筆で書く');
    setWordTrail(changed ? fromWord : state.wordTrail);
    syncStrokeNumBtn();

    if (wasHidden) {
      // Resize canvas cleanly when side drawer opens!
      requestAnimationFrame(() => canvasEngine.resize());
    }

    // Load interactive KanjiVG stroke order SVG (gracefully hides stroke controls for rare Kanken 1 kanji outside KanjiVG 2,136!)
    const strokeCtrls = root.querySelector('.kp-stroke-ctrls');
    void strokeBox.setKanji(it.char, false).then(() => {
      if (state.selectedChar === it.char) {
        if (strokeCtrls) strokeCtrls.style.visibility = strokeBox.hasStrokes(it.char) ? 'visible' : 'hidden';
        syncStrokeNumBtn();
      }
    });

    el('d-mean').textContent = it.meaning;
    const readBox = el('d-read');
    readBox.replaceChildren();
    const addReadRow = (kind, values) => {
      if (!values.length) return;
      const row = document.createElement('span');
      row.className = 'kp-read-row';
      const kindEl = document.createElement('span');
      kindEl.className = 'kp-read-kind';
      kindEl.lang = english ? 'en' : 'ja';
      kindEl.textContent = kind;
      const kanaEl = document.createElement('span');
      kanaEl.className = 'kp-read-kana';
      kanaEl.lang = 'ja';
      kanaEl.textContent = values.join('・');
      row.append(kindEl, kanaEl);
      readBox.append(row);
    };
    addReadRow(english ? 'On' : '音', it.on);
    addReadRow(english ? 'Kun' : '訓', it.kun);
    if (!it.on.length && !it.kun.length) readBox.textContent = '—';

    const tagBox = el('d-tags');
    tagBox.replaceChildren();
    const addTag = (text, title) => {
      const tag = document.createElement('span');
      tag.className = 'kp-tag';
      if (title) tag.title = title;
      tag.textContent = text;
      tagBox.append(tag);
    };
    addTag(english ? `${it.gradeMeta.label} (${it.gradeMeta.ja})` : it.gradeMeta.ja);
    if (it.kk) addTag(`${english ? 'Kanken' : '漢検'} ${it.kk}`);
    addTag(
      english ? `Est. JLPT ${it.jlpt}` : `推定 JLPT ${it.jlpt}`,
      english
        ? 'Estimated JLPT tier (no official JLPT kanji list published since 2010)'
        : '推定JLPT（2010年以降、公式の漢字リストはありません）'
    );
    addTag(english ? `${it.strokes} strokes` : `${it.strokes}画`);
    if (it.freqRank <= 2500) addTag(`${english ? 'Rank' : '順位'} #${it.freqRank}`);
    if (it.skipCode) addTag(`SKIP ${it.skipCode}`);
    else if (data.dictionaryState === 'standalone') addTag(`${it.shapeMeta.mark} ${it.shapeMeta.short}`);
    if (it.kkld) addTag(`KKLD #${it.kkld}`);

    // Structural anatomy: dictionary radical + shared written part / listed on-readings + parts
    const anat = el('d-anat');
    anat.innerHTML = '';
    const r = it.radObj;
    if (!pendingRadicals(anat, english) && r.num) {
      const all = radicalDoor(r.num, it.char);
      if (all) anat.append(all);
      const radBtn = document.createElement('button');
      radBtn.type = 'button';
      radBtn.className = 'kp-chip-btn';
      radBtn.dataset.radicalFilter = String(r.num);
      radBtn.textContent = all
        ? (english ? 'Filter Wall · ' : '一覧を絞る · ') + r.char
        : r.char + ' ' + (r.jaBase || r.jaName);
      radBtn.setAttribute('aria-label',english ? 'Filter Wall by radical ' + r.char : '一覧を部首「' + r.char + '」で絞る');
      radBtn.addEventListener('click', () => addFilter({type:'radical', value:r.num, label:r.char + ' ' + r.jaBase}));
      anat.append(radBtn);
    }

    const family = data.readingFamily(it.char);
    if (family) {
      const sBtn = document.createElement('button');
      sBtn.type = 'button';
      sBtn.className = 'kp-chip-btn is-sound';
      sBtn.title = english
        ? `Open the shared-part, listed on-reading lens for ${it.char}`
        : `${it.char} の共通部品と音読みのレンズを開く`;
      const sK = document.createElement('span');
      sK.className = 'kp-chip-k';
      sK.lang = 'ja';
      sK.textContent = family.core;
      const sLbl = document.createElement('span');
      sLbl.textContent = english ? `shared part · on ${family.sound}` : `共通部品 · 音 ${family.sound}`;
      sBtn.append(sK, sLbl);
      sBtn.addEventListener('click', () => {
        state.relationLens = 'sound';
        canvasEngine.setRelationLens('sound');
        const relChars = family.members.map((m) => m.char);
        if (relChars.length) canvasEngine.frameChars([it.char, ...relChars], true);
        canvasEngine.setElevated(true);
        renderRelationBar();
        renderElevatedBar();
      });
      anat.append(sBtn);
    }

    for (const p of it.parts.slice(0, 4)) {
      if (p === r.char || p === r.variant || p === family?.core) continue;
      const pBtn = document.createElement('button');
      pBtn.type = 'button';
      pBtn.className = 'kp-chip-btn';
      pBtn.title = english ? `Filter wall to kanji containing 「${p}」` : `「${p}」を含む漢字で絞る`;
      const pK = document.createElement('span');
      pK.className = 'kp-chip-k';
      pK.lang = 'ja';
      pK.textContent = p;
      const pLbl = document.createElement('span');
      pLbl.textContent = english ? 'part' : '部品';
      pBtn.append(pK, pLbl);
      pBtn.addEventListener('click', () => addFilter({ type: 'part', value: p, label: `Part 「${p}」` }));
      anat.append(pBtn);
    }

    // Shared-part, listed on-reading peers (each button states its own exact shared readings)
    const secCousins = el('sec-cousins');
    const cBox = el('d-cousins');
    cBox.innerHTML = '';
    if (family && family.members.length >= 2) {
      el('cousins-title').textContent = english
        ? `Shared part 「${family.core}」 · on ${family.sound} (${family.members.length} kanji)`
        : `共通部品「${family.core}」 · 音 ${family.sound}（${family.members.length}字）`;
      for (const m of family.members.slice(0, 14)) {
        const shared = family.readingsByChar.get(m.char).join('・');
        const cb = document.createElement('button');
        cb.type = 'button';
        cb.className = `kp-cousin-btn${m.char === it.char ? ' is-cur' : ''}`;
        cb.title = `${m.char}${shared ? ` — ${shared}` : ''}${m.meaning ? ` · ${m.meaning}` : ''}`;
        const k = document.createElement('span');
        k.className = 'kp-cousin-k';
        k.lang = 'ja';
        k.textContent = m.char;
        const rd = document.createElement('span');
        rd.className = 'kp-cousin-r';
        rd.lang = 'ja';
        rd.textContent = shared;
        cb.append(k, rd);
        cb.addEventListener('click', () => {
          if (!state.open || state.selectedChar !== it.char || !cb.isConnected) return;
          const trail = state.wordTrail;
          if (!trail || trail.glyph !== it.char || state.drill || state.huntSavedState) {
            showDetail(m.char, { focusCamera: true });
            return;
          }
          if (m.char === it.char) return;
          if (trail.via?.trail.glyph === m.char) { backToWord(); return; }
          // Keep one return to the original letter even after further peer
          // visits. A shared reading never changes the word's own reading.
          const via = trail.via || { trail, peer: m.char, scroll: det.scrollTop,
            reference: el('d-reference').open, camera: canvasEngine.getCamera(true), map: wordMapKey() };
          showDetail(m.char, { focusCamera: true, fromWord: { focus: trail.focus, glyph: m.char, via } });
          root.querySelector('[data-act="close-detail"]').focus({ preventScroll: true });
        });
        cBox.append(cb);
      }
      secCousins.classList.remove('is-hidden');
    } else {
      secCousins.classList.add('is-hidden');
    }

    // Plain-language connection summary (facts only, no ranking or frequency claims)
    const levBox = el('d-lev');
    const levBits = [];
    if (family) levBits.push(english
      ? `${family.members.length - 1} shared-part peer${family.members.length === 2 ? '' : 's'}`
      : `共通部品・音読みの仲間 ${family.members.length - 1}字`);
    if (it.wordCount > 0) levBits.push(english ? `${it.wordCount} words` : `熟語 ${it.wordCount}語`);
    if (it.usedAsPartIn?.length > 0) levBits.push(english
      ? `used as a part in ${it.usedAsPartIn.length} kanji`
      : `${it.usedAsPartIn.length}字の部品として使われる`);
    if (levBits.length) {
      const levKey = document.createElement('span');
      levKey.className = 'kp-lev-k';
      levKey.textContent = english ? 'At a glance:' : '概要：';
      const levBody = document.createElement('span');
      levBody.textContent = levBits.join(' · ');
      levBox.replaceChildren(levKey, levBody);
      levBox.classList.remove('is-hidden');
    } else {
      levBox.classList.add('is-hidden');
    }

    // A pivot can change both the set of available lenses and their counts.
    renderRelationBar();
    if (state.elevated) renderElevatedBar();

    // Direct Kanji Review Standing (STRICT CONTEXT.md separation: 0% bar fill when not enrolled!)
    const dark = activePaper().dark;
    const ks = it.kanjiStudy || { enrolled: false, status: 'none', score: 0, canEnroll: Boolean(it.inBunki), detail: 'Not enrolled in kanji review' };
    const sCol = ks.enrolled
      ? it.srsTierMeta[dark ? 'darkColor' : 'color']
      : (it.frontier?.isSuggested ? (dark ? '#4ad8de' : '#0f7a80') : (dark ? '#7c8ca3' : '#6c737f'));
    const statusTitle = ks.enrolled
      ? (ks.status === 'paused' ? 'Paused' : it.srsTierMeta.label)
      : (ks.status === 'saved-unstarted' ? 'Saved (Unstarted)' : it.frontier?.isSuggested ? 'Suggested Next' : 'Not Enrolled');

    el('d-srs-lbl').textContent = `Kanji Review · ${statusTitle}`;
    el('d-srs-pct').textContent = ks.enrolled ? `${ks.score}%` : (it.frontier?.isSuggested ? '0% · Frontier' : '0%');
    el('d-srs-pct').style.color = sCol;
    el('d-srs-fill').style.width = `${ks.enrolled ? ks.score : 0}%`;
    el('d-srs-fill').style.background = sCol;
    el('d-srs-sub').textContent = ks.enrolled ? ks.detail : (it.frontier?.isSuggested ? it.srsDetail : ks.detail);

    // Separate Word-Evidence Exposure pill (never inflates kanji review!)
    renderStudiedWords(el('d-word-ev'), it.relatedWords?.words || [], english);

    // Separate Local Practice Evidence Kenten triad (読 Reading · 画 Strokes · 書 Writing)
    const kEvBox = el('d-kenten-ev');
    const sk = it.skillEvidence || { reading: null, strokes: null, writing: null, attemptCount: 0 };
    if (sk.attemptCount > 0) {
      const pip = (lbl, val) => `<span class="kp-kpip${val ? ` is-${val}` : ''}">${lbl} ${val === 'unaided' ? '●' : val === 'assisted' ? '○' : '—'}</span>`;
      kEvBox.innerHTML = `<span class="kp-kev-k">圏点 Local practice (${sk.attemptCount}):</span> ${pip('読', sk.reading)} ${pip('画', sk.strokes)} ${pip('書', sk.writing)}`;
      kEvBox.classList.remove('is-hidden');
    } else {
      kEvBox.classList.add('is-hidden');
      kEvBox.innerHTML = '';
    }

    // Explicit Promotion button (honestly named "Start Review" — disabled for !inBunki)
    const enrollBtn = el('btn-enroll');
    el('enroll-fb').textContent = '';
    if (enrollBtn) {
      if (ks.enrolled) {
        enrollBtn.textContent = '✓ Enrolled in Review';
        enrollBtn.disabled = true;
        enrollBtn.classList.add('is-enrolled');
        enrollBtn.title = 'This kanji is already enrolled in your Bunki review schedule';
      } else if (!ks.canEnroll) {
        enrollBtn.textContent = 'Archive reference only';
        enrollBtn.disabled = true;
        enrollBtn.classList.remove('is-enrolled');
        enrollBtn.title = 'Reference-only Kanken archive glyph (outside Bunki study deck)';
      } else {
        enrollBtn.textContent = '+ Start Review';
        enrollBtn.disabled = false;
        enrollBtn.classList.remove('is-enrolled');
        enrollBtn.title = `Explicitly enroll ${it.char} into active scheduled Bunki review (Promotion)`;
      }
    }

    const pracBtn = el('btn-practice');
    const pracLbl = el('btn-practice-lbl');
    const inCore = it.inCoreKanji ?? it.inBunki;
    const inSky = it.inSky ?? inCore;
    const canOpenPage = Boolean(it.inBunki || it.inWall);
    if (pracBtn && pracLbl) {
      pracBtn.classList.toggle('is-hidden', !inCore);
      pracLbl.textContent = it.kk === '10級'
        ? `Atelier · Practice ${it.char} (10級) ▶`
        : `Atelier · Practice ${it.char} ▶`;
      pracBtn.title = `Open Sensei’s Shibui Atelier for ${it.char} (Contextual Reading · KanjiVG Strokes · Brush Writing)`;
    }
    el('btn-living').textContent = it.isFlagship
      ? `Step inside · Living Scene (${it.flagshipWord}) →`
      : `Step inside · 3D Craft World →`;
    el('btn-living').disabled = typeof host.openLivingWorld !== 'function';
    el('btn-spark').textContent = english ? '✦ Quick Check' : '✦ 読みの確認';
    const skyBtn = root.querySelector('[data-act="open-in-sky"]');
    const pageBtn = root.querySelector('[data-act="open-page"]');
    if (skyBtn) {
      skyBtn.disabled = !inSky || typeof window.__SKY__?.openKanji !== 'function';
      skyBtn.classList.toggle('is-hidden', skyBtn.disabled);
      skyBtn.style.opacity = skyBtn.disabled ? '0.45' : '';
      skyBtn.title = skyBtn.disabled ? 'Sky is unavailable for this entry' : 'Fly to this kanji in Bunki Living Sky';
    }
    if (pageBtn) {
      pageBtn.classList.toggle('is-hidden', !canOpenPage || typeof host.openEntry !== 'function');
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
        const pair = document.createElement('span');
        const ja = document.createElement('span');
        ja.className = 'kp-w-ja';
        ja.lang = 'ja';
        ja.textContent = idm.word;
        const rd = document.createElement('span');
        rd.className = 'kp-w-rd';
        rd.lang = 'ja';
        rd.textContent = idm.reading;
        pair.append(ja, rd);
        const en = document.createElement('span');
        en.className = 'kp-w-en';
        en.textContent = idm.meaning;
        ib.append(pair, en);
        idBox.append(ib);
      }
      idSec.classList.remove('is-hidden');
    } else {
      idSec.classList.add('is-hidden');
    }

    renderDetailWords(it.char, true);
  }

  function renderStudiedWords(box, words, english) {
    box.replaceChildren();
    box.classList.toggle('is-hidden', !words.length);
    if (!words.length) return;
    const label = document.createElement('span');
    label.className = 'kp-wev-k';
    label.textContent = english ? 'Words you reviewed' : '復習した言葉';
    box.append(label);
    for (const word of words.slice(0, 3)) {
      const button = document.createElement('button');
      button.className = 'kp-wev-btn';
      button.type = 'button';
      button.lang = 'ja';
      button.dataset.openWord = word.word;
      button.textContent = word.word;
      const reading = document.createElement('small');
      reading.textContent = word.reading;
      button.append(reading);
      bindWordButton(button, word, true);
      box.append(button);
    }
  }

  function renderDetailWords(ch, force = false) {
    // Use the actual visit's filter. An exact lookup or restored visit can
    // legitimately differ from the current global browsing preference.
    const code = state.filters.find(f => f.type === 'studyLevel')?.value || '';
    const wBox = el('d-words');
    const english = document.body.classList.contains('ui-bi');
    const key = [ch, code, english].join(':');
    if (!force && wBox.dataset.study === key) return;
    const wList = host.getWordsForKanji?.(ch, 5, code) || [];
    el('d-words-title').textContent = english
      ? (code ? code + ' words with this kanji' : 'Everyday words with this kanji')
      : (code ? code + ' · ' : '') + 'この字を使う語';
    wBox.dataset.study = key;
    wBox.innerHTML = '';
    el('sec-words').classList.toggle('is-hidden', wList.length === 0);
    for (const w of wList) {
      const wb = document.createElement('button');
      wb.type = 'button';
      wb.className = 'kp-word-btn';
      const pair = document.createElement('span');
      const ja = document.createElement('span');
      ja.className = 'kp-w-ja';
      ja.lang = 'ja';
      ja.textContent = w.word;
      const rd = document.createElement('span');
      rd.className = 'kp-w-rd';
      rd.lang = 'ja';
      rd.textContent = w.reading;
      pair.append(ja, rd);
      const en = document.createElement('span');
      en.className = 'kp-w-en';
      en.textContent = w.meaning;
      wb.append(pair, en);
      bindWordButton(wb, w);
      wBox.append(wb);
    }
  }

  // === PRACTICE-ONLY QUICK READING CHECK (Zero silent FSRS writes! Explicit "+ Start Review" offered after answer!) ===
  // Shared safe choice set: keep the attested preferred reading as written, reject every listed on/kun
  // (including real alternatives), and never invent a reading for an unattested glyph.
  function readingChoiceSet(it) {
    const raw = (v) => String(v ?? '').trim();
    const normalize = (v) => raw(v)
      .normalize('NFKC')
      .replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
      .replace(/[.．・･\-‐‑‒–—―~〜]/g, '')
      .trim();
    const listed = [];
    const add = (v) => { const text = raw(v); if (text) listed.push(text); };
    const addAll = (values) => {
      if (Array.isArray(values)) values.forEach(add);
      else add(values);
    };
    add(it?.reading);
    addAll(it?.on);
    addAll(it?.kun);
    if (!listed.length) return null;
    const preferred = listed[0];
    const blocked = new Set(listed.map(normalize).filter(Boolean));
    const pool = (typeof host !== 'undefined' && typeof host?.findReadingDistractors === 'function')
      ? host.findReadingDistractors(preferred, 12, true)
      : ['しん', 'せい', 'こう'];
    const seen = new Set([normalize(preferred)]);
    const options = [preferred];
    for (const v of (Array.isArray(pool) ? pool : [])) {
      const text = raw(v);
      const key = normalize(text);
      if (!key || blocked.has(key) || seen.has(key)) continue;
      seen.add(key);
      options.push(text);
      if (options.length >= 4) break;
    }
    return options.length > 1 ? { reading: preferred, options } : null;
  }

  function openQuickSpark(it) {
    const english = document.body.classList.contains('ui-bi');
    const box = el('spark-box');
    const postBox = el('spark-post');
    const optBox = el('spark-opts');
    box.classList.remove('is-hidden');
    postBox.classList.add('is-hidden');
    postBox.innerHTML = '';
    optBox.innerHTML = '';
    el('spark-fb').textContent = '';
    const choiceSet = readingChoiceSet(it);
    if (!choiceSet) {
      el('spark-q').textContent = english
        ? `No reading question is available for ${it.char}.`
        : 'この字の読みの問題はありません。';
      return;
    }
    el('spark-q').textContent = english
      ? `Quick reading check (practice only): which reading is listed here for ${it.char} (“${it.meaning}”)?`
      : `読みの確認（練習のみ）：「${it.meaning}」${it.char} の読みとして挙がっているものはどれですか？`;
    const correct = choiceSet.reading;
    const opts = [...choiceSet.options].sort(
      (a, b) => ((a.charCodeAt(0) + it.char.charCodeAt(0)) % 11) - ((b.charCodeAt(0) + it.char.charCodeAt(0)) % 11),
    );
    let done = false;
    let firstAttempt = null;
    let retries = 0;

    for (const rd of opts) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'kp-spark-btn';
      b.textContent = rd;
      b.addEventListener('click', () => {
        if (done) return;
        if (firstAttempt === null) firstAttempt = rd;
        if (rd === correct) {
          done = true;
          b.classList.add('is-right');
          audio.playKoto(4, 0.08);
          data.recordLocalPractice({
            target: it.char,
            scope: state.filters.length ? state.filters.map((f) => f.label).join(' × ') : state.corpusScope,
            family: 'reading',
            mode: 'choice-assisted',
            firstAttempt,
            finalAttempt: rd,
            retries,
            helpUsed: retries > 0,
            outcome: 'correct',
          });
          renderPoster({ animate: false, syncRecord: false });
          showDetail(it.char);
          box.classList.remove('is-hidden');
          el('spark-fb').textContent = retries === 0
            ? `✦ Correct — ${it.char} reads “${correct}” (logged as local reading-choice practice; review schedule untouched).`
            : `✦ Correct after ${retries} retr${retries === 1 ? 'y' : 'ies'} — ${it.char} reads “${correct}” (local practice only).`;

          if (it.kanjiStudy?.canEnroll && !it.kanjiStudy?.enrolled) {
            postBox.innerHTML = `<button type="button" class="kp-cta-enroll" data-spark-enroll="${it.char}">+ Start Review for ${it.char}</button>`;
            postBox.classList.remove('is-hidden');
            postBox.querySelector('[data-spark-enroll]')?.addEventListener('click', async (ev) => {
              const btn = ev.currentTarget;
              btn.disabled = true;
              btn.textContent = 'Enrolling…';
              const res = await enrollKanjiExplicitly(it.char);
              box.classList.remove('is-hidden');
              if (res.ok) {
                btn.classList.add('is-enrolled');
                btn.textContent = '✓ Enrolled in Review';
                el('spark-fb').textContent = `✦ ${it.char} (${correct}) is now enrolled in Bunki Review!`;
              } else {
                btn.disabled = false;
                btn.textContent = `+ Start Review for ${it.char}`;
                el('spark-fb').textContent = `Could not enroll ${it.char} — study record unavailable or held.`;
              }
            });
          }
        } else {
          retries += 1;
          b.classList.add('is-wrong');
          audio.playWoodblock(260, 0.05);
          el('spark-fb').textContent = english
            ? `Not “${rd}” — try another choice.`
            : `「${rd}」ではありません。別の選択肢を選んでください。`;
        }
      });
      optBox.append(b);
    }
  }

  // === RAPID SLICE FLASH DRILL (Practice-only unless explicitly checked & acknowledged!) ===
  function startSliceDrill(matchedList) {
    const prio = (x) => (x.kanjiStudy?.isServableDue ? 0 : x.frontier?.isSuggested ? 1 : !x.kanjiStudy?.enrolled ? 2 : 3);
    const sorted = [...matchedList]
      .sort((a, b) => prio(a) - prio(b) || (a.kanjiStudy?.score || 0) - (b.kanjiStudy?.score || 0) || a.freqRank - b.freqRank);
    const queue = [];
    const choices = [];
    for (const it of sorted) {
      if (queue.length >= 12) break;
      const choiceSet = readingChoiceSet(it);
      if (!choiceSet) continue;
      queue.push(it);
      choices.push(choiceSet);
    }
    if (!queue.length) return;
    state.drill = { queue, choices, idx: 0, correct: 0, enrolled: 0, failedWrites: 0, answered: [] };
    el('drill-done-tray').classList.add('is-hidden');
    el('drill-done-tray').innerHTML = '';
    el('drill-hero').classList.remove('is-hidden');
    el('drill-opts').classList.remove('is-hidden');
    el('drill-card').classList.remove('is-hidden');
    renderDrillCard();
  }

  function renderDrillSummary(dr) {
    el('drill-hero').classList.add('is-hidden');
    el('drill-opts').classList.add('is-hidden');
    el('drill-title').textContent = `Slice Practice Complete · ${dr.correct}/${dr.queue.length} answered`;
    const saveChecked = Boolean(el('drill-save-srs')?.checked);
    const summaryLine = saveChecked
      ? `Practice complete · ${dr.correct}/${dr.queue.length} right · ${dr.enrolled} enrolled in Review${dr.failedWrites ? ` (${dr.failedWrites} could not enroll)` : ''}.`
      : `Practice complete · ${dr.correct}/${dr.queue.length} right (practice only — 0 enrolled). Choose any kanji below to Start Review:`;
    el('drill-fb').textContent = summaryLine;

    const tray = el('drill-done-tray');
    tray.innerHTML = dr.answered.map((entry) => {
      const it = data.byChar.get(entry.char);
      const enrolled = Boolean(it?.kanjiStudy?.enrolled);
      const canEnroll = Boolean(it?.kanjiStudy?.canEnroll);
      return `
        <div class="kp-dd-row">
          <span class="kp-dd-k" lang="ja">${entry.char}</span>
          <span class="kp-dd-rd" lang="ja">${entry.reading}</span>
          <span class="kp-dd-m">${it?.meaning || ''}</span>
          ${canEnroll
            ? `<button type="button" class="kp-gm-save-btn${enrolled ? ' is-saved' : ''}" data-drill-enroll="${entry.char}" ${enrolled ? 'disabled' : ''}>${enrolled ? '✓ In Review' : '+ Start Review'}</button>`
            : '<span class="kp-dd-ref">Ref only</span>'}
        </div>
      `;
    }).join('');
    tray.classList.remove('is-hidden');
    tray.querySelectorAll('[data-drill-enroll]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ch = btn.dataset.drillEnroll;
        btn.disabled = true;
        btn.textContent = 'Enrolling…';
        const res = await enrollKanjiExplicitly(ch);
        if (res.ok) {
          btn.classList.add('is-saved');
          btn.textContent = '✓ In Review';
        } else {
          btn.disabled = false;
          btn.textContent = 'Could not enroll';
        }
      });
    });
  }

  function renderDrillCard() {
    const dr = state.drill;
    const card = el('drill-card');
    const english = document.body.classList.contains('ui-bi');
    if (!dr || dr.idx >= dr.queue.length) {
      if (dr) renderDrillSummary(dr);
      else card.classList.add('is-hidden');
      return;
    }
    const it = dr.queue[dr.idx];
    canvasEngine.setSelected(it.char);
    canvasEngine.zoomToKanji(it.char, 2.2);

    el('drill-title').textContent = `Slice Practice Drill · ${dr.idx + 1} of ${dr.queue.length}  (${dr.correct} right)`;
    el('drill-k').textContent = it.char;
    el('drill-q').textContent = `Meaning: “${it.meaning}”`;
    el('drill-sub').textContent = `${it.gradeMeta.label} · ${it.radObj.displayChar} ${it.radObj.jaName || it.radObj.en} — choose reading`;
    el('drill-fb').textContent = '';

    const choiceSet = dr.choices?.[dr.idx];
    if (!choiceSet) {
      dr.idx += 1;
      renderDrillCard();
      return;
    }
    const correct = choiceSet.reading;
    const opts = [...choiceSet.options].sort(
      (a, b) => ((a.charCodeAt(0) + it.char.charCodeAt(0) + dr.idx) % 13) - ((b.charCodeAt(0) + it.char.charCodeAt(0) + dr.idx) % 13),
    );

    const optBox = el('drill-opts');
    optBox.innerHTML = '';
    let solved = false;
    let firstAttempt = null;
    let retries = 0;

    for (const rd of opts) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'kp-spark-btn';
      b.textContent = rd;
      b.addEventListener('click', async () => {
        if (solved) return;
        if (firstAttempt === null) firstAttempt = rd;
        if (rd === correct) {
          solved = true;
          b.classList.add('is-right');
          dr.correct += 1;
          dr.answered.push({ char: it.char, reading: correct, firstAttempt, retries });
          audio.playKoto(4 + (dr.correct % 4), 0.08);
          data.recordLocalPractice({
            target: it.char,
            scope: state.filters.length ? state.filters.map((f) => f.label).join(' × ') : state.corpusScope,
            family: 'reading',
            mode: 'choice-assisted',
            firstAttempt,
            finalAttempt: rd,
            retries,
            helpUsed: retries > 0,
            outcome: 'correct',
          });

          const saveSrs = Boolean(el('drill-save-srs')?.checked);
          if (saveSrs) {
            if (!it.kanjiStudy?.canEnroll) {
              el('drill-fb').textContent = `✦ Correct — ${it.char} reads “${correct}” (archive reference only; not enrollable).`;
            } else if (it.kanjiStudy?.enrolled) {
              el('drill-fb').textContent = `✦ Correct — ${it.char} reads “${correct}” (already in Review).`;
            } else {
              el('drill-fb').textContent = `Enrolling ${it.char} in Bunki Review…`;
              const res = await enrollKanjiExplicitly(it.char);
              if (!state.drill) return;
              if (res.ok) {
                dr.enrolled += 1;
                el('drill-fb').textContent = `✦ ${it.char} (${correct}) enrolled in Bunki Review!`;
              } else {
                dr.failedWrites += 1;
                el('drill-fb').textContent = `✦ Correct (${correct}) — could not enroll (study record refused or unavailable).`;
              }
            }
          } else {
            renderPoster({ animate: false, syncRecord: false });
            el('drill-fb').textContent = `✦ Correct — ${it.char} reads “${correct}” (local practice only).`;
          }

          setTimeout(() => {
            if (!state.drill) return;
            state.drill.idx += 1;
            renderDrillCard();
          }, 680);
        } else {
          retries += 1;
          b.classList.add('is-wrong');
          audio.playWoodblock(260, 0.05);
          el('drill-fb').textContent = english
            ? `Not “${rd}” — try another choice.`
            : `「${rd}」ではありません。別の選択肢を選んでください。`;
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
  let acIdentity = '';

  function clearAcHits() {
    acHits = [];
    acIndex = 0;
    acIdentity = '';
  }

  function acSearchIdentity() {
    return `${state.searchMode}\u0000${searchInput.value.trim()}`;
  }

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
    if (active?.kind === 'word') {
      canvasEngine.setSearchPreview(active.chars?.length ? [...active.chars] : null, null);
      return;
    }
    const chars = [];
    let focusChar = null;
    if (active?.kind === 'kanji' && active.item) focusChar = active.item.char;

    for (const h of hits) {
      if (h.kind === 'kanji' && h.item) chars.push(h.item.char);
      else if (h.kind === 'word' && h.chars?.length) chars.push(...h.chars);
    }
    if (chars.length) canvasEngine.setSearchPreview(chars, focusChar);
    else canvasEngine.setSearchPreview(null);
  }

  function showSearchQuickMenu() {
    acBox.innerHTML = `
      <div class="kp-ac-guide-head">Quick Dictionary Lookups — click any to explore:</div>
      <div class="kp-ac-quick">
        <button type="button" class="kp-ac-qbtn" data-qidx="skip">SKIP Visual Picker (1-5-5, 2-3-9…)</button>
        <button type="button" class="kp-ac-qbtn" data-qidx="kkld">Kodansha KKLD #1–#3002</button>
        <button type="button" class="kp-ac-qbtn" data-qidx="radicals">214 Radicals (7 Positions)</button>
        <button type="button" class="kp-ac-qbtn" data-qidx="reading">50-On Reading Index (音訓)</button>
        <button type="button" class="kp-ac-qbtn" data-qidx="strokes">Stroke Count Index (総画)</button>
        <button type="button" class="kp-ac-qbtn" data-qidx="az">English A–Z Index</button>
      </div>
      <div class="kp-ac-guide-head">Try typing directly:</div>
      <div class="kp-ac-quick">
        <button type="button" class="kp-ac-qex" data-qex="kkld 439">kkld 439 (情)</button>
        <button type="button" class="kp-ac-qex" data-qex="2-3-9">2-3-9 (SKIP)</button>
        <button type="button" class="kp-ac-qex" data-qex="tehen">tehen (扌)</button>
        <button type="button" class="kp-ac-qex" data-qex="bun">bun (文・文化)</button>
        <button type="button" class="kp-ac-qex" data-qex="sound:青">sound:青</button>
      </div>
    `;
    acBox.querySelectorAll('[data-qidx]').forEach((b) => {
      b.addEventListener('click', (event) => {
        // The outer search dismiss handler would immediately hide this menu.
        event.stopPropagation();
        acBox.classList.add('is-hidden');
        if (b.dataset.qidx === 'kkld' && state.corpusScope === 'joyo') setCorpusScope('kkld');
        openIndexTab(b.dataset.qidx);
      });
    });
    acBox.querySelectorAll('[data-qex]').forEach((b) => {
      b.addEventListener('click', () => {
        searchInput.value = b.dataset.qex;
        runAc();
        searchInput.focus();
      });
    });
    acBox.classList.remove('is-hidden');
  }

  function runAc() {
    state.pendingDoor = null;
    if (state.wordTrail) setWordTrail(null);
    const rawQ = searchInput.value.trim();
    acIdentity = acSearchIdentity();
    root.querySelector('[data-act="clear-search"]').classList.toggle('is-hidden', !rawQ);
    el('kbd-hint').classList.toggle('is-hidden', Boolean(rawQ));
    if (!rawQ) {
      acHits = [];
      acIndex = 0;
      if (state.wordFocus) clearWordFocus();
      canvasEngine.setSearchPreview(null);
      if (document.activeElement === searchInput) showSearchQuickMenu();
      else acBox.classList.add('is-hidden');
      return;
    }
    // Prefix smart query automatically when a beginner selects a dedicated Search Mode (KKLD #, SKIP, etc.)!
    let q = rawQ;
    if (state.searchMode === 'kkld' && /^\d{1,4}$/.test(rawQ)) q = `kkld ${rawQ}`;
    else if (state.searchMode === 'skip' && /^[1-4]-\d/.test(rawQ)) q = `skip ${rawQ}`;
    acHits = data.suggestQueries(q, state.searchMode);
    if (state.searchMode === 'all') {
      // Exact literal kanji and whole-word hits always lead the all-mode list; everything else is stable.
      const literal = (h) => (h.kind === 'kanji' && h.char === rawQ)
        || (h.kind === 'word' && h.word === rawQ);
      acHits = acHits
        .map((h, i) => ({ h, i, lead: literal(h) ? 0 : 1 }))
        .sort((a, b) => (a.lead - b.lead) || (a.i - b.i))
        .map((x) => x.h);
    }
    acIndex = 0;
    acBox.innerHTML = '';
    previewHitsOnWall(acHits, 0);

    if (!acHits.length) {
      const empty = document.createElement('div');
      empty.style.padding = '8px 10px';
      empty.style.fontSize = '12px';
      empty.style.color = 'var(--kp-ink-soft)';
      const english = document.body.classList.contains('ui-bi');
      empty.textContent = english
        ? `Press Enter to filter wall for “${q}”`
        : `「${q}」で壁を絞り込むには Enter`;
      acBox.append(empty);
      acBox.classList.remove('is-hidden');
      return;
    }
    acHits.forEach((h, i) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `kp-ac-row${i === 0 ? ' is-hi' : ''}`;
      const badge = document.createElement('span');
      badge.className = 'kp-ac-badge';
      badge.textContent = h.badge;
      const title = document.createElement('span');
      title.style.flex = '1';
      title.style.minWidth = '0';
      title.style.overflow = 'hidden';
      title.style.textOverflow = 'ellipsis';
      title.style.whiteSpace = 'nowrap';
      title.textContent = h.title;
      row.append(badge, title);
      if (h.count != null) {
        const count = document.createElement('span');
        count.className = 'kp-ac-cnt';
        count.textContent = String(h.count);
        row.append(count);
      }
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

  function needsExactLayout(chars) {
    if (state.exactExtras) return true;
    const pool = activePool();
    return chars.some(ch => {
      const item = data.byChar.get(ch);
      return item && (!pool.includes(item) || (state.filterMode === 'isolate' && !data.matchesFilters(item, state.filters)));
    });
  }

  function applyAcHit(h) {
    acBox.classList.add('is-hidden');
    canvasEngine.setSearchPreview(null);
    if (h.kind === 'compound' && Array.isArray(h.filters)) {
      for (const f of h.filters) {
        if (f.type === 'srs') state.colorBy = 'srs';
        if ((f.type === 'kanken' && (f.value === '1級' || f.value === '準1級')) || (f.type === 'grade' && f.value === 'ext')) {
          state.corpusScope = 'all';
          state.includeBeyondJoyo = true;
        }
      }
      state.filters = h.filters;
      syncCompatFilter();
      renderPoster({ animate: true, autoFit: true });
      searchInput.value = '';
      root.querySelector('[data-act="clear-search"]').classList.add('is-hidden');
      el('kbd-hint').classList.remove('is-hidden');
      clearAcHits();
    } else if (h.kind === 'filter') {
      if (h.type === 'srs') state.colorBy = 'srs';
      addFilter({ type: h.type, value: h.value, label: h.title });
      searchInput.value = '';
      root.querySelector('[data-act="clear-search"]').classList.add('is-hidden');
      el('kbd-hint').classList.remove('is-hidden');
      clearAcHits();
    } else if (h.kind === 'word' && h.chars?.length) {
      setWordFocus(h);
      searchInput.blur();
    } else if (h.kind === 'kanji' && h.item) {
      showDetail(h.item.char, { focusCamera: true });
      canvasEngine.pulseBeacon(h.item.char);
      searchInput.blur();
    }
  }

  searchInput.addEventListener('input', runAc);
  searchInput.addEventListener('focus', () => { if (!searchInput.value.trim()) showSearchQuickMenu(); });
  searchInput.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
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
      const rawQ = searchInput.value.trim();
      if (!rawQ) return;
      e.preventDefault();
      if (acIdentity !== acSearchIdentity()) runAc();
      if (acHits.length) applyAcHit(acHits[acIndex] || acHits[0]);
      else {
        acBox.classList.add('is-hidden');
        canvasEngine.setSearchPreview(null);
        addFilter({ type: 'text', value: rawQ, label: `"${rawQ}"` });
      }
    } else if (e.key === 'Escape') {
      // This Escape belongs to the search. Blurring before the window listener otherwise also closes the full screen.
      e.preventDefault();
      e.stopPropagation();
      acBox.classList.add('is-hidden');
      canvasEngine.setSearchPreview(null);
      searchInput.blur();
    }
  });

  // Changing the map ends the race before a new filter can hide its target.
  root.addEventListener('click', (e) => {
    if (!games.isHuntActive()) return;
    if (e.target.closest('[data-el="ribbon"]')) {
      // This chip's index belongs to the temporary Hunt map.
      e.preventDefault();
      e.stopPropagation();
      games.close();
    } else if (e.target.closest('[data-pop], [data-sheet], [data-act="toggle-ext"], [data-act="clear-filters"]')) games.close();
  }, true);
  searchInput.addEventListener('focus', () => { if (games.isHuntActive()) games.close(); });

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
        else if (which === 'smode') buildSearchModeMenu();
        else if (which === 'scope') buildScopeMenu();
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
    if (actBtn.disabled) return;
    const act = actBtn.dataset.act;

    if (act === 'close') exitWall();
    else if (act === 'clear-search') {
      state.pendingDoor = null;
      if (state.wordTrail) setWordTrail(null);
      searchInput.value = '';
      if (state.wordFocus) clearWordFocus();
      acBox.classList.add('is-hidden');
      canvasEngine.setSearchPreview(null);
      clearAcHits();
      root.querySelector('[data-act="clear-search"]').classList.add('is-hidden');
      el('kbd-hint').classList.remove('is-hidden');
    } else if (act === 'clear-filters') {
      searchInput.value = '';
      clearAcHits();
      const level = state.filters.find(f => f.type === 'studyLevel');
      setFilter(level && activePool().length ? level : { type: 'all' });
    } else if (act === 'toggle-marks') {
      if (state.colorBy === 'srs') {
        state.colorBy = 'mono';
        state.showStudyMarks = false;
      } else {
        state.showStudyMarks = !state.showStudyMarks;
      }
      renderPoster({ animate: false });
    } else if (act === 'toggle-sound') {
      state.soundEnabled = !state.soundEnabled;
      try { localStorage.setItem(SOUND_STORAGE_KEY, state.soundEnabled ? '1' : '0'); } catch {}
      renderPoster({ animate: false });
    } else if (act === 'start-review' && state.selectedChar) {
      const btn = el('btn-enroll');
      const fb = el('enroll-fb');
      if (btn) { btn.disabled = true; btn.textContent = 'Enrolling…'; }
      if (fb) fb.textContent = '';
      void enrollKanjiExplicitly(state.selectedChar).then((res) => {
        if (!res.ok && fb) {
          fb.textContent = res.reason === 'outside-bunki-deck'
            ? 'Archive reference only'
            : 'Could not enroll (study record unavailable or held)';
        }
      });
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
      setCorpusScope(state.corpusScope === 'all' ? 'joyo' : 'all');
    } else if (act === 'toggle-fullscreen') {
      toggleFullscreen();
    } else if (act === 'quick-funky') {
      state.colorBy = state.colorBy === 'funky' ? 'mono' : 'funky';
      renderPoster({ animate: false });
    } else if (act === 'open-games') {
      if (state.drill) return;
      closeAllPops();
      games.openLauncher();
    } else if (act === 'open-practice' && state.selectedChar) {
      closeAllPops();
      void practice.open(state.selectedChar);
    } else if (act === 'open-brush' && state.selectedChar) {
      void openBrushStudio(state.selectedChar);
    } else if (act === 'replay-strokes') {
      strokeBox.replay();
    } else if (act === 'toggle-stroke-nums') {
      state.strokeNumbers = !strokeBox.getState().showNumbers;
      strokeBox.setShowNumbers(state.strokeNumbers);
      syncStrokeNumBtn();
    } else if (act === 'close-drill') {
      state.drill = null;
      el('drill-card').classList.add('is-hidden');
      state.enrichAfterDrill?.();
      if (el('detail').classList.contains('is-hidden')) {
        state.selectedChar = null;
        canvasEngine.setSelected(null);
        if (state.exactExtras) renderPoster({ animate: false, autoFit: false });
        renderRelationBar();
      }
      canvasEngine.fitToScreen(true);
    } else if (act === 'close-detail') {
      if (state.wordTrail && backToWord()) return;
      state.selectedChar = null;
      state.relationLens = 'none';
      state.gatherOpen = false;
      clearWordFocus();
      canvasEngine.setElevated(false);
      el('gather').classList.add('is-hidden');
      canvasEngine.setRelationLens('none');
      canvasEngine.setSelected(null);
      el('detail').classList.add('is-hidden');
      renderRelationBar();
      renderElevatedBar();
      requestAnimationFrame(() => canvasEngine.resize());
    } else if (act === 'open-living' && state.selectedChar) {
      if (typeof host.openLivingWorld !== 'function') return;
      // A single scene can serve two letters. Let Living choose the
      // scene and its slot from the exact character the learner opened.
      const targetText = state.selectedChar;
      const origin = wallOrigin(actBtn);
      // Older embedded hosts only know the callback. The full app parks the
      // same Wall until the Living dialog has actually finished, even on a detour.
      const snap = captureWallSnapshot();
      snap.focusedAct = 'open-living';
      host.openLivingWorld(targetText, () => {
        if (origin.current()) restoreWallSnapshot(snap);
      }, origin);
    } else if (act === 'close-word-focus') {
      clearWordFocus();
      renderRelationBar();
      renderElevatedBar();
    } else if (act === 'open-word-page' && state.wordFocus) {
      openEntryWithReturn('word', state.wordFocus.word, state.wordFocus.reading);
    } else if (act === 'open-word-in-sky' && state.wordFocus) {
      const wf = state.wordFocus;
      trySkyVisit('word', wf.word, wf.reading);
    } else if (act === 'open-in-sky' && state.selectedChar) {
      trySkyVisit('kanji', state.selectedChar);
    } else if (act === 'spark-toggle' && state.selectedChar) {
      const it = data.byChar.get(state.selectedChar);
      if (it) openQuickSpark(it);
    } else if (act === 'open-page' && state.selectedChar) {
      openEntryWithReturn('kanji', state.selectedChar);
    }
  });

  document.addEventListener('click', (e) => {
    // HARD GUARD: zero DOM / canvas overhead when Poster is closed!
    if (!state.open) return;
    const path = e.composedPath ? e.composedPath() : [];
    const guide = el('remix-key');
    if (guide?.open && !path.includes(guide) && !guide.contains(e.target)) guide.open = false;
    const inMenu = path.some((n) => n?.classList?.contains?.('kp-menu-wrap')) || Boolean(e.target?.closest?.('.kp-menu-wrap'));
    const inSearch = path.some((n) => n?.classList?.contains?.('kp-search-wrap')) || Boolean(e.target?.closest?.('.kp-search-wrap'));
    if (!inMenu && !inSearch) closeAllPops();
    else if (!inMenu && inSearch) {
      root.querySelectorAll('.kp-pop:not([data-el="pop-smode"])').forEach((p) => p.classList.add('is-hidden'));
    }
    if (!inSearch) {
      acBox.classList.add('is-hidden');
      canvasEngine.setSearchPreview(null);
    }
  }, { signal });

  // Keyboard Studio Shortcuts (/, Esc, F, G, P, +/-, Arrow Spatial Walking!)
  window.addEventListener('keydown', (e) => {
    if (!state.open) return;
    if (e.isComposing || e.keyCode === 229) return;
    // Let Bunki's native Quiet Writing Room (#stroke-page) handle its own two-stage Escape cleanly!
    if (e.defaultPrevented || document.getElementById('stroke-page') || document.querySelector('dialog.lw-dialog[open]')) return;
    // The open legend is above the word, raised family and fullscreen
    // sheet. Let the browser scroll its body without walking the grid.
    const guide = el('remix-key');
    if (guide?.open) {
      if (e.key === 'Escape') {
        e.preventDefault();
        guide.open = false;
        guide.querySelector('summary')?.focus({ preventScroll: true });
        return;
      }
      if (guide.contains(document.activeElement)) return;
    }
    const inInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
    if (e.key === 'Escape') {
      const openPop = root.querySelector('.kp-pop:not(.is-hidden)');
      if (openPop) { closeAllPops(); return; }
      if (state.wordFocus) { clearWordFocus(); renderRelationBar(); renderElevatedBar(); return; }
      if (practice.isOpen()) { practice.close(); return; }
      if (games.isOpen()) { games.close(); return; }
      if (state.elevated) { canvasEngine.setElevated(false); return; }
      if (state.wordTrail && !state.gatherOpen && acBox.classList.contains('is-hidden') && backToWord()) {
        e.preventDefault();
        return;
      }
      if (state.fullscreen) { toggleFullscreen(false); return; }
      if (state.gatherOpen) { closeGatherPlate(); return; }
      if (!acBox.classList.contains('is-hidden')) { acBox.classList.add('is-hidden'); return; }
      if (!el('drill-card').classList.contains('is-hidden')) {
        state.drill = null;
        el('drill-card').classList.add('is-hidden');
        state.enrichAfterDrill?.();
        return;
      }
      if (state.selectedChar) {
        state.selectedChar = null;
        state.relationLens = 'none';
        canvasEngine.setElevated(false);
        canvasEngine.setRelationLens('none');
        canvasEngine.setSelected(null);
        el('detail').classList.add('is-hidden');
        if (state.exactExtras) renderPoster({ animate: false, autoFit: true });
        renderRelationBar();
        renderElevatedBar();
        requestAnimationFrame(() => canvasEngine.resize());
        return;
      }
      exitWall();
      return;
    }
    if (inInput) return;
    if (state.elevated &&
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
      if (e.ctrlKey || e.metaKey || e.altKey || practice.isOpen() || games.isOpen() || root.querySelector('.kp-pop:not(.is-hidden)')) return;
      e.preventDefault();
      canvasEngine.focusLift(e.key);
      return;
    }
    if (state.elevated && ['f', '0', '=', '+', '-'].includes(e.key)) return;

    if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      searchInput.focus();
      searchInput.select();
    } else if (e.key.toLowerCase() === 'g' && state.selectedChar && state.relationLens !== 'none') {
      canvasEngine.setElevated(!state.elevated);
    } else if (e.shiftKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleFullscreen();
    } else if (e.key.toLowerCase() === 'p') {
      if (state.drill) return;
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
  }, { signal });

  window.addEventListener('resize', () => {
    if (state.open) {
      canvasEngine.resize();
      renderPoster({ animate: false, autoFit: false });
    }
  }, { signal });

  // Sync automatically if user switches theme seal (藍) or navigates between Wall and an opened kanji/word entry!
  let lastView = document.body.dataset.view || '';
  const obs = new MutationObserver(() => {
    const curView = document.body.dataset.view || '';
    if (state.open && curView !== 'drift') {
      close({ preserveReturn: state.pendingEntryReturn });
    } else if (!state.open && state.pendingEntryReturn && lastView && lastView !== 'drift' && curView === 'drift') {
      state.pendingEntryReturn = false;
      open({ restoreSnapshot: true });
    } else if (state.open) {
      const p = syncPaperDom();
      canvasEngine.setPaper(p);
      renderPoster({ animate: false });
    }
    lastView = curView;
  });
  signal.addEventListener('abort', () => obs.disconnect(), { once:true });
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  obs.observe(document.body, { attributes: true, attributeFilter: ['data-view'] });

  let onWallExit = null;
  function exitWall() {
    const after = onWallExit;
    close();
    after?.();
  }
  function open(opts = {}) {
    if (radicalVisit) return;
    try {
      showWall(opts);
    } catch (error) {
      // A failed first paint must not leave a transparent, paused sky.
      close();
      throw error;
    }
  }
  function showWall(opts) {
    if (games.isOpen()) games.close({ silent: true });
    const epoch = (state.wallEpoch || 0) + 1;
    state.wallEpoch = epoch;
    state.skyVisit = null;
    state.open = true;
    state.pendingEntryReturn = false;
    const restoring = Boolean(opts.restoreSnapshot && state.returnSnapshot);
    const restoreSnap = restoring ? state.returnSnapshot : null;
    if (!restoring) {
      onWallExit = typeof opts.onWallExit === 'function' ? opts.onWallExit : null;
      state.wordFocus = null;
      const wfEl = el('word-focus');
      if (wfEl) { wfEl.innerHTML = ''; wfEl.classList.add('is-hidden'); }
      // Explicit drills and returning visits own their exact filter stack.
      if (opts.filter) setFilter(opts.filter);
      else applyStudyLevel();
      if (opts.colorBy && COLOR_MODES.some(c => c.id === opts.colorBy)) state.colorBy = opts.colorBy;
      if (opts.orderBy && ORDER_MODES.some(o => o.id === opts.orderBy)) state.orderBy = opts.orderBy;
    }
    root.classList.remove('is-hidden');
    document.documentElement.setAttribute('data-poster-open', '1');
    if (window.__SKY__?.setPaused) window.__SKY__.setPaused(true);

    // Unpause canvas engine ONLY now (0 hidden ticks before open!)
    canvasEngine.setPaused(false);
    canvasEngine.resize();
    if (restoring) {
      restoreWallSnapshot(restoreSnap);
    } else {
      renderPoster({ animate: false, autoFit: true, syncRecord: true });
    }

    // Enrichment supplies data, never another navigation. The user may
    // already have changed the level or followed a different word.
    const filters = state.filters;
    state.enrichAfterDrill = null;
    const refresh = () => {
      if (!state.open || (state.wallEpoch || 0) !== epoch || state.huntSavedState) return;
      if (state.drill) { state.enrichAfterDrill = refresh; return; }
      state.enrichAfterDrill = null;
      const autoFit = !restoring && filters === state.filters && !state.selectedChar && !state.wordFocus &&
        (state.sheetMode !== 'wall' || canvasEngine.atOpening?.() !== false);
      renderPoster({ animate: false, autoFit, syncRecord: true });
      refreshScopePopup(el('pop-scope'), buildScopeMenu);
      if (['skip','radicals'].includes(state.filterTab)) refreshScopePopup(el('pop-filter'), buildFilterMenu);
    };
    void data.enrichCorpora(refresh);
  }

  function close({ preserveReturn = false } = {}) {
    bench.reset();
    radicalVisit = null;
    state.wallEpoch = (state.wallEpoch || 0) + 1;
    state.enrichAfterDrill = null;
    state.skyVisit = null;
    if (state.wordTrail) setWordTrail(null);
    state.wordFocus = null;
    state.open = false;
    if (!preserveReturn) {
      onWallExit = null;
      state.pendingEntryReturn = false;
      stopEntryReturnWatch();
    }
    state.drill = null;
    state.gatherOpen = false;
    // Pause canvas & free offscreen cache FIRST so silent resets spawn ZERO rAF loops!
    canvasEngine.setPaused(true);
    strokeBox.destroy();

    if (state.fullscreen) {
      state.fullscreen = false;
      root.dataset.fullscreen = '0';
      el('fs-pill').classList.add('is-hidden');
      el('btn-fs')?.classList.remove('is-active');
      canvasEngine.setFullscreen(false);
    }
    state.elevated = false;
    root.dataset.elevated = '0';
    const remixKey = el('remix-key');
    if (remixKey) { remixKey.open = false; remixKey.classList.add('is-hidden'); }
    practice.close({ silent: true });
    games.close({ silent: true });
    el('gather').classList.add('is-hidden');
    el('elev-bar').classList.add('is-hidden');
    el('drill-card').classList.add('is-hidden');
    const wfEl = el('word-focus');
    if (wfEl) { wfEl.innerHTML = ''; wfEl.classList.add('is-hidden'); }
    const skyStatus = el('sky-status');
    if (skyStatus) { skyStatus.textContent = ''; skyStatus.classList.add('is-hidden'); }
    closeAllPops();
    acBox.classList.add('is-hidden');
    clearAcHits();
    root.classList.add('is-hidden');
    document.documentElement.removeAttribute('data-poster-open');
    if (window.__SKY__?.setPaused) window.__SKY__.setPaused(false);
  }

  return {
    open,
    close,
    exitWall,
    discardVisit() {
      if (state.open || state.pendingEntryReturn || state.skyVisit || radicalVisit) close();
      stopEntryReturnWatch();
      state.returnSnapshot = null;
    },
    isOpen: () => state.open,
    setFilter,
    addFilter,
    clearFilters: () => setFilter({ type: 'all' }),
    setColorBy(c) { state.colorBy = c; renderPoster({ animate: false }); },
    setStudyMarks(on) { state.showStudyMarks = Boolean(on); renderPoster({ animate: false }); },
    setSoundEnabled(on) {
      state.soundEnabled = Boolean(on);
      try { localStorage.setItem(SOUND_STORAGE_KEY, state.soundEnabled ? '1' : '0'); } catch {}
      renderPoster({ animate: false });
    },
    setOrderBy(o) { state.orderBy = o; renderPoster({ animate: true, autoFit: false }); },
    setSheetMode(m) {
      state.sheetMode = m;
      root.querySelectorAll('[data-sheet]').forEach((b) => b.classList.toggle('is-active', b.dataset.sheet === m));
      renderPoster({ animate: true, autoFit: true });
    },
    setScopeAll(on) {
      setCorpusScope(on ? 'all' : 'joyo');
    },
    setCorpusScope,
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
    captureWallSnapshot,
    restoreWallSnapshot,
    enrollKanjiExplicitly,
    openPractice: (ch = '音', opts = {}) => practice.open(ch, opts),
    practice,
    fitWall: () => canvasEngine.fitToScreen(true),
    zoomToStage: (idx) => canvasEngine.zoomToStage(idx),
    zoomToKanji: (ch, z = 3.4) => canvasEngine.zoomToKanji(ch, z),
    getCamera: () => canvasEngine.getCamera(),
    setCamera: (c, smooth = false) => canvasEngine.setCamera(c, smooth),
    isPaused: () => canvasEngine.isPaused(),
    showDetail,
    getStats: () => ({
      visibleCount: canvasEngine.getVisibleCount(),
      zoom: canvasEngine.getZoom(),
      orderBy: state.orderBy,
      colorBy: state.colorBy,
      showStudyMarks: state.showStudyMarks,
      soundEnabled: state.soundEnabled,
      sheetMode: state.sheetMode,
      corpusScope: state.corpusScope,
      paper: activePaper().id,
      relationLens: state.relationLens,
      relationCount: canvasEngine.getRelationCount(),
      filters: state.filters,
      phoneticSeriesCount: data.topPhoneticList.length,
      enrolledCount: data.srsCounts?.enrolled || 0,
      wordSeenCount: data.srsCounts?.wordSeen || 0,
      practicedCount: data.srsCounts?.practiced || 0,
      frontierCount: data.srsCounts?.frontier || 0,
      paused: canvasEngine.isPaused(),
    }),
    data,
    state,
  };
}
