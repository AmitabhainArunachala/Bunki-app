// BUNKI Living World — Drop-In Unified Modal Controller
// Bridges Claude Fable 5.2's serene Book-Craft rooms directly into:
//   - Tier 2 Flagship Families (青 & 戠/組織) with 2.5D Shin-Hanga scenes + Blender 5.1 3D reliefs
//   - Tier 1 Universal Engine (ALL 2,136+ Joyo kanji & 70,000 words) with real-time EDT Woodblock/Lacquer 3D reliefs
//   - ZERO-SPOILER Step 1 Build + Live Wrong-Sibling Preview
//   - Bunki's ONE Real FSRS-6 Engine via window.__KAIRO_HOOKS__.report(...) + real enrollment!

import { LwBackdropGL, LwReliefGL } from './lw-gl.mjs';
import { LwAudio } from './lw-foley.mjs';
import { LwTensionOverlay } from './lw-particles.mjs';
import { resolveLivingEntry, FLAGSHIP_KANJI, radicalMeta } from './lw-data.mjs';
import { romajiToHiragana, normalizeReadingAnswer } from '../sakai/engine/romaji-kana.mjs';

const HERE = new URL('.', import.meta.url);
const EFFECT_INDEX = { water: 0, sun: 1, heart: 2, grain: 3, still: 4 };

function ensureCss() {
  if (document.querySelector('link[data-lw-css]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('lw.css', HERE).href;
  link.dataset.lwCss = '';
  document.head.append(link);
}

let activeModal = null;

export async function openLivingWorld({ text, opener = null, host = {} } = {}) {
  if (activeModal) activeModal.close();
  const entry = resolveLivingEntry(text, host);
  if (!entry) return null;
  ensureCss();

  const dialog = document.createElement('dialog');
  dialog.className = 'lw-dialog';
  dialog.dataset.theme = 'night';
  dialog.setAttribute('aria-label', `${entry.term} — Living Kanji World`);

  dialog.innerHTML = `
    <canvas class="lw-bg-canvas" aria-hidden="true"></canvas>
    <canvas class="lw-fx-canvas" aria-hidden="true"></canvas>

    <header class="lw-bar">
      <button type="button" class="lw-back" data-act="close">‹ Back to page</button>

      <nav class="lw-tabs" aria-label="Living world views">
        <button type="button" class="lw-tab" data-view="scene">
          <span class="lw-tab-k">景</span><span class="lw-tab-lbl">Scene</span>
        </button>
        <span class="lw-sep" data-scene-sep></span>
        <button type="button" class="lw-tab" data-view="craft">
          <span class="lw-tab-k">核</span><span class="lw-tab-lbl">Craft</span>
        </button>
        <span class="lw-sep"></span>
        <button type="button" class="lw-tab" data-view="master">
          <span class="lw-tab-k">墨</span><span class="lw-tab-lbl">Master</span>
        </button>
      </nav>

      <div class="lw-tools">
        <button type="button" class="lw-tool" data-act="sound" aria-pressed="false" title="Toggle quiet acoustic foley">
          <span>音</span><span class="lw-sound-lbl">Muted</span>
        </button>
        <button type="button" class="lw-tool" data-act="voice" title="Hear Japanese aloud">声</button>
      </div>
    </header>

    <div class="lw-body">
      <!-- VIEW 1: SCENE (TIER 2 FLAGSHIP DIORAMA) -->
      <div class="lw-pane lw-hidden" data-pane="scene">
        <div class="lw-scene">
          <div class="lw-scene-top">
            <span class="lw-tier-tag" data-el="scene-tag">Living Scene</span>
            <button type="button" class="lw-pill" data-act="watch">
              <span data-el="watch-ico">▶</span><span data-el="watch-lbl">Watch it form</span>
            </button>
          </div>
          <div class="lw-vig-ribbon lw-hidden" data-el="vig-ribbon">
            <div class="lw-vig-steps" data-el="vig-steps"></div>
            <p class="lw-vig-cap" data-el="vig-cap"></p>
          </div>
          <div class="lw-eq">
            <button type="button" class="lw-eq-node" data-act="eq-left">
              <span class="lw-eq-k" data-el="eq-lk" lang="ja"></span>
              <span class="lw-eq-r" data-el="eq-lr"></span>
            </button>
            <div class="lw-eq-mid">
              <span class="lw-eq-word" data-el="eq-w" lang="ja"></span>
              <span class="lw-eq-read" data-el="eq-rd" lang="ja"></span>
              <span class="lw-eq-mean" data-el="eq-mn"></span>
            </div>
            <button type="button" class="lw-eq-node" data-act="eq-right">
              <span class="lw-eq-k" data-el="eq-rk" lang="ja"></span>
              <span class="lw-eq-r" data-el="eq-rr"></span>
            </button>
          </div>
          <div class="lw-still-note lw-hidden" data-el="still-note">Hold still to let the ripples settle into a mirror…</div>
          <div class="lw-scene-dock">
            <div class="lw-scene-story">
              <h2 data-el="scene-head"></h2>
              <p data-el="scene-copy"></p>
            </div>
            <div class="lw-scene-acts">
              <button type="button" class="lw-cta" data-act="to-craft"><span data-el="cta-k"></span><span>Open 3D craft ↓</span></button>
              <button type="button" class="lw-pill" data-act="to-master"><span>墨 Practice to print</span></button>
            </div>
          </div>
        </div>
      </div>

      <!-- VIEW 2: CRAFT TABLE (TIER 1 UNIVERSAL EDT + TIER 2 BLENDER 5.1 3D!) -->
      <div class="lw-pane lw-hidden" data-pane="craft">
        <div class="lw-craft">
          <div class="lw-craft-top">
            <div class="lw-fam-rail" data-el="fam-rail"></div>
            <button type="button" class="lw-pill" data-act="toggle-wood">
              <span data-el="wood-ico">版</span><span data-el="wood-lbl">Day Woodblock</span>
            </button>
          </div>
          <div class="lw-craft-grid">
            <div class="lw-vessel" data-el="vessel">
              <canvas class="lw-craft-canvas" data-el="craft-canvas"></canvas>
              <div class="lw-vessel-bar">
                <span class="lw-vessel-hint" data-el="vessel-hint">Move light across the grain · drag radical outward</span>
                <button type="button" class="lw-pill" data-act="hold-open" data-el="btn-hold">Hold Open</button>
              </div>
            </div>
            <aside class="lw-card">
              <div class="lw-card-head">
                <span class="lw-card-char" data-el="card-char" lang="ja"></span>
                <div>
                  <div class="lw-card-on" data-el="card-on" lang="ja"></div>
                  <div class="lw-card-kun" data-el="card-kun"></div>
                </div>
              </div>
              <div class="lw-parts">
                <button type="button" class="lw-part is-rad" data-act="toggle-drawer">
                  <span class="lw-pk" data-el="rad-k" lang="ja"></span>
                  <span data-el="rad-lbl"></span>
                </button>
                <span style="opacity:.45">+</span>
                <span class="lw-part"><span class="lw-pk" data-el="spine-k" lang="ja"></span><span data-el="spine-lbl"></span></span>
              </div>
              <p class="lw-card-story" data-el="card-story"></p>
              <div class="lw-drawer lw-hidden" data-el="drawer">
                <div class="lw-drawer-head">
                  <strong data-el="drawer-title"></strong>
                  <button type="button" class="lw-drawer-close" data-act="close-drawer" aria-label="Close">×</button>
                </div>
                <p class="lw-drawer-story" data-el="drawer-story"></p>
                <div class="lw-drawer-grid" data-el="drawer-grid"></div>
              </div>
              <div class="lw-card-acts">
                <button type="button" class="lw-cta" data-act="to-master"><span>墨 Build &amp; practice →</span></button>
                <button type="button" class="lw-pill" data-act="to-scene" data-el="btn-back-scene"><span>↑ Scene</span></button>
              </div>
            </aside>
          </div>
        </div>
      </div>

      <!-- VIEW 3: ZERO-SPOILER 4-STEP MASTER FORGE WIRED TO REAL BUNKI FSRS-6! -->
      <div class="lw-pane lw-hidden" data-pane="master">
        <div class="lw-master">
          <div class="lw-step-rail" role="tablist">
            <button type="button" class="lw-sbtn is-active" data-step="1">1 · Build</button>
            <span style="opacity:.3">→</span>
            <button type="button" class="lw-sbtn" data-step="2">2 · Context</button>
            <span style="opacity:.3">→</span>
            <button type="button" class="lw-sbtn" data-step="3">3 · Plain Print</button>
            <span style="opacity:.3">→</span>
            <button type="button" class="lw-sbtn" data-step="4">4 · Settled</button>
          </div>

          <!-- Step 1: Zero-Spoiler Build -->
          <div class="lw-spanel" data-spanel="1">
            <div class="lw-skicker">Step 1 · Build the Kanji</div>
            <div class="lw-bframe" data-el="s1-frame" lang="ja"></div>
            <div class="lw-bmean" data-el="s1-mean"></div>
            <div class="lw-bbox">
              <canvas class="lw-bcanvas" data-el="build-canvas"></canvas>
              <div class="lw-mq" data-el="mortise-q" aria-hidden="true">？</div>
            </div>
            <div class="lw-choices" data-el="s1-choices"></div>
            <p class="lw-fb" data-el="s1-fb"></p>
          </div>

          <!-- Step 2: Context + Voice -->
          <div class="lw-spanel lw-hidden" data-spanel="2">
            <div class="lw-skicker">Step 2 · Read in Context</div>
            <p class="lw-passage" data-el="s2-pass" lang="ja"></p>
            <p class="lw-en" data-el="s2-en"></p>
            <div class="lw-s4-acts">
              <button type="button" class="lw-pill" data-act="s2-hear"><span>声 Hear passage</span></button>
              <button type="button" class="lw-cta" data-act="s2-next"><span>Read in plain print →</span></button>
            </div>
          </div>

          <!-- Step 3: Naked Washi Print + Romaji->Hiragana + Millisecond Immediacy -->
          <div class="lw-spanel lw-hidden" data-spanel="3">
            <div class="lw-skicker">Step 3 · Plain Print (No Visual Hints)</div>
            <p class="lw-passage" data-el="s3-pass" lang="ja"></p>
            <div class="lw-plain-row">
              <span class="lw-plain-word" data-el="s3-word" lang="ja"></span>
              <span style="opacity:.35">·</span>
              <span data-el="s3-mean"></span>
              <button type="button" class="lw-ear" data-act="s3-ear" title="Hear pronunciation">声</button>
            </div>
            <form class="lw-form" data-el="s3-form" autocomplete="off">
              <input type="text" class="lw-input" data-el="s3-input" placeholder="Type reading in romaji or hiragana" autocapitalize="off" autocorrect="off" spellcheck="false">
              <button type="submit" class="lw-cta-ink">Check</button>
            </form>
            <div class="lw-chips" data-el="s3-chips"></div>
            <p class="lw-fb" data-el="s3-fb">Read directly from plain ink — your answer updates Bunki’s real review schedule.</p>
          </div>

          <!-- Step 4: Settled + Real Bunki FSRS-6 Schedule Result! -->
          <div class="lw-spanel lw-hidden" data-spanel="4">
            <div class="lw-skicker">Step 4 · Settled Into Print</div>
            <div style="font:600 44px/1.1 var(--lw-serif);margin:6px 0" data-el="s4-word" lang="ja"></div>
            <p class="lw-fb" data-el="s4-summary"></p>
            <div class="lw-fsrs-card">
              <span class="lw-fsrs-badge" data-el="s4-fsrs-badge">Bunki FSRS-6 Schedule</span>
              <p class="lw-fsrs-line" data-el="s4-fsrs-line"></p>
              <button type="button" class="lw-cta-ink lw-hidden" data-act="enroll-srs" data-el="btn-enroll">Add to Bunki Review &amp; Record</button>
            </div>
            <div class="lw-s4-acts">
              <button type="button" class="lw-cta-ink" data-act="close"><span>Back to the book page ↑</span></button>
              <button type="button" class="lw-pill" data-act="to-craft"><span>Inspect craft again</span></button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.append(dialog);
  if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
  document.documentElement.setAttribute('data-lens-open', '');

  const $ = (sel) => dialog.querySelector(sel);
  const el = (name) => dialog.querySelector(`[data-el="${name}"]`);

  const bgCanvas = $('.lw-bg-canvas');
  const fxCanvas = $('.lw-fx-canvas');
  const fxCtx = fxCanvas.getContext('2d');
  const craftCanvas = el('craft-canvas');
  const buildCanvas = el('build-canvas');

  const bgGL = new LwBackdropGL(bgCanvas, HERE);
  const craftGL = new LwReliefGL(craftCanvas, HERE);
  const buildGL = new LwReliefGL(buildCanvas, HERE);
  const audio = new LwAudio();
  audio.init();
  const fx = new LwTensionOverlay();

  let cur = entry;
  let view = cur.hasScene ? 'scene' : 'craft';
  let step = 1;
  let woodblock = false;
  let alive = true;
  let raf = 0;

  let s1Solved = false;
  let s1PreviewSlug = null;
  let s1PreviewTimer = null;
  let s1WrongFlash = 0;
  let s3StartTs = 0;
  let s3Solved = false;
  let lastRating = 3;
  let lastElapsed = 0;
  let vigTimer = null;
  let vigRunning = false;

  const anim = {
    night: 1, targetNight: 1,
    dioramaMix: cur.hasScene ? 1 : 0, targetDioramaMix: cur.hasScene ? 1 : 0,
    woodblockDay: 0, targetWoodblockDay: 0,
    px: 0.5, py: 0.45, spx: 0.5, spy: 0.45,
    motion: 0, vigBeat: 0,
    pull: 0, pullVel: 0, pullTarget: 0, pullLocked: false,
  };

  function syncPigment() {
    dialog.style.setProperty('--lw-pigment', cur.radical.color);
    dialog.style.setProperty('--lw-pigment-soft', cur.radical.soft);
  }

  function resizeAll() {
    bgGL.resize(); craftGL.resize(); buildGL.resize();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (fxCanvas.width !== w || fxCanvas.height !== h) {
      fxCanvas.width = w; fxCanvas.height = h;
      fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function syncTargets() {
    if (view === 'scene') {
      anim.targetNight = 1; anim.targetDioramaMix = 1; anim.targetWoodblockDay = 0;
      dialog.dataset.theme = 'night';
    } else if (view === 'craft') {
      anim.targetNight = woodblock ? 0 : 1;
      anim.targetDioramaMix = 0;
      anim.targetWoodblockDay = woodblock ? 1 : 0;
      dialog.dataset.theme = woodblock ? 'day' : 'night';
    } else {
      if (step === 1) {
        anim.targetNight = 1; anim.targetDioramaMix = cur.hasScene ? 0.22 : 0; anim.targetWoodblockDay = 0;
        dialog.dataset.theme = 'night';
      } else if (step === 2) {
        anim.targetNight = 0.52; anim.targetDioramaMix = cur.hasScene ? 0.14 : 0; anim.targetWoodblockDay = 0;
        dialog.dataset.theme = 'night';
      } else {
        anim.targetNight = 0; anim.targetDioramaMix = 0; anim.targetWoodblockDay = 0;
        dialog.dataset.theme = 'day';
      }
    }
  }

  function stopVignette() {
    if (vigTimer) clearTimeout(vigTimer);
    vigTimer = null; vigRunning = false; anim.vigBeat = 0;
    el('watch-ico').textContent = '▶'; el('watch-lbl').textContent = 'Watch it form';
    el('vig-ribbon').classList.add('lw-hidden');
  }

  function setView(v) {
    if (v === 'scene' && !cur.hasScene) v = 'craft';
    view = v;
    if (view !== 'scene') stopVignette();

    dialog.querySelectorAll('[data-pane]').forEach((p) => p.classList.toggle('lw-hidden', p.dataset.pane !== view));
    dialog.querySelectorAll('.lw-tab').forEach((t) => {
      if (t.dataset.view === 'scene') t.classList.toggle('lw-hidden', !cur.hasScene);
      t.classList.toggle('is-active', t.dataset.view === view);
    });
    $('[data-scene-sep]').classList.toggle('lw-hidden', !cur.hasScene);
    el('btn-back-scene').classList.toggle('lw-hidden', !cur.hasScene);

    if (view === 'scene') renderScene();
    if (view === 'craft') renderCraft();
    if (view === 'master') enterStep(step || 1);
    syncTargets();
    resizeAll();
  }

  function switchEntry(newText, keepView = null) {
    const next = resolveLivingEntry(newText, host);
    if (!next) return;
    cur = next;
    anim.pullLocked = false; anim.pullTarget = 0;
    el('btn-hold').textContent = 'Hold Open';
    el('drawer').classList.add('lw-hidden');
    syncPigment();
    const targetView = keepView || (cur.hasScene ? 'scene' : 'craft');
    step = 1;
    setView(targetView);
  }

  function renderScene() {
    const w = cur.wordSpec;
    if (!w || !cur.hasScene) return;
    bgGL.setPlate(w.artPlate, w.depthPlate, w.normalPlate);
    el('scene-tag').textContent = `${cur.kanjiSpec.familyLabel} · Living Scene`;
    el('eq-lk').textContent = w.parts[0].char;
    el('eq-lr').textContent = w.parts[0].role;
    el('eq-rk').textContent = w.parts[1].char;
    el('eq-rr').textContent = w.parts[1].role;
    el('eq-w').textContent = w.word;
    el('eq-rd').textContent = w.reading;
    el('eq-mn').textContent = w.meaning;
    el('scene-head').textContent = w.headline;
    el('scene-copy').textContent = w.story;
    el('cta-k').textContent = cur.primaryKanji;
    el('still-note').classList.toggle('lw-hidden', w.effect !== 'still');
  }

  function renderCraft() {
    const k = cur.kanjiSpec;
    const r = cur.radical;
    if (cur.hasBlender3D && k.slug) {
      craftGL.setBlenderPair(k.slug, k.slug);
      el('btn-hold').classList.remove('lw-hidden');
      el('vessel-hint').textContent = k.radSide === 'right'
        ? `Drag ${r.char} right to part it from ${k.spine} · move light across the relief`
        : `Drag ${r.char} left to part it from ${k.spine} · move light across the relief`;
    } else {
      craftGL.setDynamicKanji(k.char, k.strokes || host.getStrokes?.(k.char) || [], r.char);
      el('btn-hold').classList.add('lw-hidden');
      el('vessel-hint').textContent = `Live carved 3D relief from Bunki strokes · move pointer to relight`;
    }

    // Sibling rail (Tier 2 family OR Tier 1 live radical siblings!)
    const rail = el('fam-rail');
    rail.innerHTML = '';
    for (const ch of cur.familyChars) {
      const fMon = FLAGSHIP_KANJI[ch];
      const fRad = fMon ? radicalMeta(fMon.radical) : r;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `lw-fam-btn${ch === k.char ? ' is-active' : ''}`;
      btn.style.setProperty('--m-pigment', fRad.color);
      btn.innerHTML = `<span class="lw-fam-k" lang="ja">${ch}</span><span>${fMon ? `${fRad.char} ${fRad.name}` : (host.getKanji?.(ch)?.m?.split(',')[0] || r.name)}</span>`;
      btn.addEventListener('click', () => {
        audio.playWoodblock(580, 0.06);
        switchEntry(ch, 'craft');
      });
      rail.append(btn);
    }

    el('card-char').textContent = k.char;
    el('card-on').textContent = k.onyomi || '—';
    el('card-kun').textContent = `${k.kunyomi || '—'} · ${k.meaning}`;
    el('rad-k').textContent = r.char;
    el('rad-lbl').textContent = `${r.name} · explore siblings →`;
    el('spine-k').textContent = k.spine || '形';
    el('spine-lbl').textContent = cur.hasBlender3D ? 'Shared sound core' : 'Companion shape';
    el('card-story').textContent = k.story;

    // Live Recursive Radical Universe Drawer from Bunki's 2,136-kanji corpus!
    el('drawer-title').textContent = `${r.char} (${r.name}) across Japanese`;
    el('drawer-story').textContent = r.story;
    const grid = el('drawer-grid');
    grid.innerHTML = '';
    const uniList = host.findRadicalSiblings?.(r.char, k.char, 4) || [];
    for (const item of uniList) {
      const ub = document.createElement('button');
      ub.type = 'button';
      ub.className = 'lw-uni-btn';
      ub.innerHTML = `<span class="lw-uni-k" lang="ja">${item.char}</span><span class="lw-uni-m">${item.meaning}</span>`;
      ub.addEventListener('click', () => {
        audio.playWoodblock(640, 0.06);
        switchEntry(item.char, 'craft');
      });
      grid.append(ub);
    }
  }

  function enterStep(s) {
    step = Math.max(1, Math.min(4, s));
    if (s1PreviewTimer) { clearTimeout(s1PreviewTimer); s1PreviewTimer = null; }
    dialog.querySelectorAll('.lw-sbtn').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.step) === step));
    dialog.querySelectorAll('[data-spanel]').forEach((p) => p.classList.toggle('lw-hidden', Number(p.dataset.spanel) !== step));

    const k = cur.kanjiSpec;
    const w = cur.wordSpec;
    const r = cur.radical;

    if (step === 1) {
      s1Solved = false; s1PreviewSlug = null; s1WrongFlash = 0;
      if (cur.hasBlender3D && k.slug) {
        buildGL.setBlenderPair(k.slug, k.slug);
      } else {
        buildGL.setDynamicKanji(k.char, k.strokes || host.getStrokes?.(k.char) || [], r.char);
      }

      const slotHtml = k.radSide === 'right'
        ? `<span class="lw-fslot"><span>${k.spine}</span><span style="opacity:.3">|</span><span class="lw-fq">？</span></span>`
        : `<span class="lw-fslot"><span class="lw-fq">？</span><span style="opacity:.3">|</span><span>${k.spine}</span></span>`;
      el('s1-frame').innerHTML = `${w.slotBefore || ''}${slotHtml}${w.slotAfter || ''}`;
      el('s1-mean').textContent = cur.meaning;
      el('mortise-q').classList.toggle('is-right', k.radSide === 'right');
      el('mortise-q').classList.remove('is-off');
      el('s1-fb').textContent = `Which radical fits beside ${k.spine} to build "${cur.meaning}"?`;

      const chBox = el('s1-choices');
      chBox.innerHTML = '';

      // Tier 2: show unique family radicals (deduplicated by radical char, prioritizing the target kanji!);
      // Tier 1: show target radical + 4 clean distractors!
      const rawOptions = cur.hasBlender3D
        ? cur.familyChars.map((ch) => ({ sibling: FLAGSHIP_KANJI[ch], rad: radicalMeta(FLAGSHIP_KANJI[ch].radical), isRight: ch === k.char }))
        : [r.char, ...(k.distractorRads || ['氵', '日', '忄', '木']).filter((x) => x !== r.char).slice(0, 4)]
            .sort((a, b) => ((a.charCodeAt(0) + k.char.charCodeAt(0)) % 7) - ((b.charCodeAt(0) + k.char.charCodeAt(0)) % 7))
            .map((rc) => ({ sibling: null, rad: radicalMeta(rc), isRight: rc === r.char }));
      const byRad = new Map();
      for (const opt of rawOptions) {
        if (!byRad.has(opt.rad.char) || opt.isRight) byRad.set(opt.rad.char, opt);
      }
      const optionList = [...byRad.values()];

      for (const opt of optionList) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'lw-cbtn';
        b.style.setProperty('--c-pigment', opt.rad.color);
        b.innerHTML = `<span class="lw-ck" lang="ja">${opt.rad.char}</span><span>${opt.rad.name}</span>`;
        b.addEventListener('click', () => {
          if (s1Solved) return;
          if (opt.isRight) {
            if (s1PreviewTimer) clearTimeout(s1PreviewTimer);
            s1Solved = true; s1PreviewSlug = null; s1WrongFlash = 0;
            if (cur.hasBlender3D && k.slug) buildGL.setBlenderPair(k.slug, k.slug);
            el('mortise-q').classList.add('is-off');
            b.classList.add('is-correct');
            el('s1-frame').textContent = cur.term;
            el('s1-fb').textContent = `${opt.rad.char} seated into ${k.char} (${cur.term}) — moving into reading context…`;
            audio.playWoodblock(660, 0.08);
            setTimeout(() => audio.playKoto(4, 0.08), 110);
            setTimeout(() => { if (alive && view === 'master' && step === 1) enterStep(2); }, 1000);
          } else {
            b.classList.add('is-wrong');
            audio.playWoodblock(320, 0.06);
            if (opt.sibling && cur.hasBlender3D) {
              // LIVE WRONG-SIBLING 3D PREVIEW!
              s1PreviewSlug = opt.sibling.slug; s1WrongFlash = 1.0;
              buildGL.setBlenderPair(opt.sibling.slug, opt.sibling.slug);
              el('mortise-q').classList.add('is-off');
              el('s1-fb').textContent = `That builds ${opt.sibling.char} (${opt.sibling.wrongVerb}). For "${cur.meaning}", which radical fits?`;
              if (s1PreviewTimer) clearTimeout(s1PreviewTimer);
              s1PreviewTimer = setTimeout(() => {
                if (s1Solved || !alive) return;
                s1PreviewSlug = null; s1WrongFlash = 0;
                buildGL.setBlenderPair(k.slug, k.slug);
                el('mortise-q').classList.remove('is-off');
              }, 1750);
            } else {
              el('s1-fb').textContent = `${opt.rad.char} means ${opt.rad.name.toLowerCase()} — look for the radical carrying "${cur.meaning}".`;
            }
          }
        });
        chBox.append(b);
      }
    } else if (step === 2) {
      const safe = String(w.warmPassage || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
      el('s2-pass').innerHTML = safe.replace(cur.term, `<span class="lw-trace" data-live-trace style="--trace-c:${r.color};--trace-a:0.95">${cur.term}</span>`);
      el('s2-en').textContent = w.warmEnglish || '';
      setTimeout(() => {
        const sp = dialog.querySelector('[data-live-trace]');
        if (sp) sp.style.setProperty('--trace-a', '0.16');
      }, 600);
    } else if (step === 3) {
      s3Solved = false;
      s3StartTs = performance.now();
      const safe = String(w.coldPassage || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
      el('s3-pass').innerHTML = safe.replace(cur.term, `<span class="lw-plain-target">${cur.term}</span>`);
      el('s3-word').textContent = cur.term;
      el('s3-mean').textContent = cur.meaning;
      const inp = el('s3-input');
      inp.value = ''; inp.disabled = false;
      inp.placeholder = w.romajiHint ? `Type reading (e.g. ${w.romajiHint} → ${cur.reading})` : `Type reading in romaji or hiragana`;
      el('s3-fb').textContent = 'Read directly from plain ink — your answer updates Bunki’s real FSRS-6 review schedule.';

      const chipsBox = el('s3-chips');
      chipsBox.innerHTML = '';
      const chips = [cur.reading, ...(w.distractors || [])].filter(Boolean);
      const uniqueChips = [...new Set(chips)].sort(
        (a, b) => ((a.charCodeAt(0) + cur.term.charCodeAt(0)) % 7) - ((b.charCodeAt(0) + cur.term.charCodeAt(0)) % 7),
      );
      for (const rd of uniqueChips) {
        const cb = document.createElement('button');
        cb.type = 'button';
        cb.className = 'lw-chip';
        cb.textContent = rd;
        cb.addEventListener('click', () => { inp.value = rd; submitPlain(rd, cb); });
        chipsBox.append(cb);
      }
      setTimeout(() => { try { inp.focus(); } catch { /* ignore */ } }, 80);
    } else if (step === 4) {
      void renderSettledAndSyncFsrs();
    }

    syncTargets();
    resizeAll();
  }

  function submitPlain(raw, clickedBtn = null) {
    if (s3Solved) return;
    const cleaned = normalizeReadingAnswer(raw);
    if (!cleaned) return;
    const accepted = [cur.reading, ...(cur.altReadings || [])].filter(Boolean).map(normalizeReadingAnswer);
    if (accepted.includes(cleaned)) {
      s3Solved = true;
      el('s3-input').disabled = true;
      lastElapsed = Math.max(300, performance.now() - s3StartTs);
      // Real FSRS-6 rating mapped transparently from uncued plain-print immediacy:
      lastRating = lastElapsed < 1900 ? 4 : lastElapsed < 4200 ? 3 : 2;
      audio.playKoto(5, 0.10);
      enterStep(4);
    } else {
      if (clickedBtn) clickedBtn.classList.add('is-wrong');
      audio.playWoodblock(280, 0.06);
      el('s3-fb').textContent = `Not quite — tap 声 to hear ${cur.term}, or try again.`;
    }
  }

  async function reportToRealBunkiFsrs() {
    if (!window.__KAIRO_HOOKS__?.report) {
      return { write: false, reason: 'unavailable', line: 'Standalone preview — FSRS hook not attached.' };
    }
    const item = cur.kind === 'word'
      ? { kind: 'word', term: cur.term, reading: cur.reading }
      : { kind: 'kanji', literal: cur.primaryKanji };
    return window.__KAIRO_HOOKS__.report({
      kind: 'attempt',
      surface: 'world:living-world',
      item,
      tests: 'reading',
      answer: { rating: lastRating },
      revealed: true,
      answeredAt: Date.now(),
      help: [],
    });
  }

  async function renderSettledAndSyncFsrs() {
    const sec = (lastElapsed / 1000).toFixed(2);
    const band = lastRating === 4 ? 'Instant' : lastRating === 3 ? 'Steady' : 'Building';
    el('s4-word').textContent = cur.term;
    el('s4-summary').textContent = `${band} plain-print recall (${sec}s) for ${cur.term} (${cur.reading} · ${cur.meaning}).`;

    const badge = el('s4-fsrs-badge');
    const line = el('s4-fsrs-line');
    const enrollBtn = el('btn-enroll');
    enrollBtn.classList.add('lw-hidden');

    const res = await reportToRealBunkiFsrs();
    if (res?.write) {
      const info = host.getSrsSummary?.(cur.kind, cur.kind === 'word' ? cur.term : cur.primaryKanji);
      badge.textContent = 'Recorded in Bunki FSRS-6';
      line.textContent = info
        ? `Saved to your real Bunki schedule (${info}).`
        : `Saved directly to your Bunki FSRS-6 schedule (rating ${res.rating}/4).`;
      host.onScheduleChanged?.();
    } else if (res?.reason === 'no-schedule') {
      badge.textContent = 'Not on your review shelf yet';
      line.textContent = res.line || 'Add this item to Bunki Review so plain-print recall updates your real FSRS schedule.';
      if (host.enrollItem) {
        enrollBtn.textContent = `Add "${cur.term}" to Bunki Review & Record`;
        enrollBtn.disabled = false;
        enrollBtn.classList.remove('lw-hidden');
      }
    } else {
      badge.textContent = 'Practice Check Complete';
      line.textContent = res?.line || 'Practice recorded locally — schedule unchanged.';
    }
  }

  // Events
  const onMove = (e) => {
    const w = Math.max(window.innerWidth, 1); const h = Math.max(window.innerHeight, 1);
    const nx = Math.max(0, Math.min(1, e.clientX / w)); const ny = Math.max(0, Math.min(1, e.clientY / h));
    anim.motion = Math.min(1.0, anim.motion + Math.hypot(nx - anim.px, ny - anim.py) * 5.0);
    anim.px = nx; anim.py = ny;
    fx.setPointer(e.clientX, e.clientY, true);
  };
  dialog.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('resize', resizeAll);

  // Drag-to-unravel on Tier 2 Craft Table
  let dragging = false; let dragX = 0; let dragPull = 0;
  const vessel = el('vessel');
  vessel.addEventListener('pointerdown', (e) => {
    if (!cur.hasBlender3D || e.target.closest('button')) return;
    dragging = true; dragX = e.clientX; dragPull = anim.pull;
    vessel.classList.add('is-dragging');
    vessel.setPointerCapture?.(e.pointerId);
  });
  vessel.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dir = cur.kanjiSpec.radSide === 'right' ? 1 : -1;
    anim.pullTarget = Math.max(0, Math.min(1.1, dragPull + ((e.clientX - dragX) * dir) / 130));
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false; vessel.classList.remove('is-dragging');
    anim.pullTarget = anim.pullLocked ? 0.94 : 0;
  };
  vessel.addEventListener('pointerup', endDrag);
  vessel.addEventListener('pointercancel', endDrag);

  dialog.addEventListener('click', async (e) => {
    const tab = e.target.closest('.lw-tab');
    if (tab) { setView(tab.dataset.view); return; }
    const sbtn = e.target.closest('.lw-sbtn');
    if (sbtn) { enterStep(Number(sbtn.dataset.step)); return; }
    const actEl = e.target.closest('[data-act]');
    if (!actEl) return;
    const act = actEl.dataset.act;

    if (act === 'close') close();
    else if (act === 'sound') {
      const on = audio.setEnabled(!audio.enabled);
      actEl.setAttribute('aria-pressed', String(on));
      actEl.querySelector('.lw-sound-lbl').textContent = on ? 'Sound On' : 'Muted';
      if (on) audio.playCue(cur.kanjiSpec.effect);
    } else if (act === 'voice') {
      audio.speak(view === 'master' && step === 2 ? cur.wordSpec.warmPassage : cur.term);
    } else if (act === 'watch') {
      if (vigRunning) { stopVignette(); return; }
      const beats = cur.wordSpec?.beats || [];
      if (!beats.length) return;
      vigRunning = true;
      el('watch-ico').textContent = '■'; el('watch-lbl').textContent = 'Stop';
      el('vig-ribbon').classList.remove('lw-hidden');
      const runBeat = (idx) => {
        if (!vigRunning || !alive) return;
        if (idx >= beats.length) { stopVignette(); return; }
        anim.vigBeat = 1.0;
        el('vig-steps').innerHTML = beats.map((b, i) => `<span class="lw-vig-step${i === idx ? ' is-active' : ''}">${b.label}</span>`).join('');
        el('vig-cap').textContent = beats[idx].caption;
        fx.pluckAll(15);
        if (idx === 0) audio.playCue(cur.kanjiSpec.effect);
        else if (idx === 1) audio.playKoto(3, 0.08);
        else { audio.playKoto(5, 0.09); if (audio.enabled) audio.speak(cur.term); }
        vigTimer = setTimeout(() => runBeat(idx + 1), 3200);
      };
      runBeat(0);
    } else if (act === 'eq-left' || act === 'eq-right') {
      const partCh = cur.wordSpec?.parts?.[act === 'eq-left' ? 0 : 1]?.char;
      switchEntry(partCh && host.getKanji?.(partCh) ? partCh : cur.primaryKanji, 'craft');
    } else if (act === 'to-craft') {
      setView('craft');
    } else if (act === 'to-scene') {
      setView('scene');
    } else if (act === 'to-master') {
      step = 1; setView('master');
    } else if (act === 'toggle-wood') {
      woodblock = !woodblock;
      el('wood-ico').textContent = woodblock ? '漆' : '版';
      el('wood-lbl').textContent = woodblock ? 'Night Lacquer' : 'Day Woodblock';
      audio.playWoodblock(540, 0.07);
      syncTargets();
    } else if (act === 'hold-open') {
      anim.pullLocked = !anim.pullLocked;
      anim.pullTarget = anim.pullLocked ? 0.94 : 0;
      el('btn-hold').textContent = anim.pullLocked ? 'Seat Home' : 'Hold Open';
      audio.playWoodblock(anim.pullLocked ? 620 : 440, 0.07);
    } else if (act === 'toggle-drawer') {
      el('drawer').classList.toggle('lw-hidden');
    } else if (act === 'close-drawer') {
      el('drawer').classList.add('lw-hidden');
    } else if (act === 's2-hear') {
      audio.speak(cur.wordSpec.warmPassage);
    } else if (act === 's2-next') {
      enterStep(3);
    } else if (act === 's3-ear') {
      audio.speak(cur.term);
    } else if (act === 'enroll-srs') {
      actEl.disabled = true;
      actEl.textContent = 'Adding to Bunki Review…';
      const ok = await host.enrollItem?.(cur.kind, cur.kind === 'word' ? cur.term : cur.primaryKanji, cur.term, cur.reading);
      if (ok) {
        const res2 = await reportToRealBunkiFsrs();
        const info = host.getSrsSummary?.(cur.kind, cur.kind === 'word' ? cur.term : cur.primaryKanji);
        el('s4-fsrs-badge').textContent = res2?.write ? 'Enrolled & Graded in Bunki FSRS-6' : 'Added to Bunki Review';
        el('s4-fsrs-line').textContent = info
          ? `Added to your Bunki Review shelf (${info}).`
          : `Added to your Bunki Review shelf and synced with FSRS-6.`;
        actEl.classList.add('lw-hidden');
        host.onScheduleChanged?.();
      } else {
        actEl.disabled = false;
        actEl.textContent = 'Could not enroll — try again';
      }
    }
  });

  el('s3-input').addEventListener('input', (e) => {
    const raw = e.target.value;
    const conv = romajiToHiragana(raw);
    if (conv !== raw) e.target.value = conv;
  });
  el('s3-form').addEventListener('submit', (e) => {
    e.preventDefault();
    submitPlain(el('s3-input').value);
  });

  function close() {
    if (!alive) return;
    alive = false;
    stopVignette();
    if (s1PreviewTimer) clearTimeout(s1PreviewTimer);
    if (raf) cancelAnimationFrame(raf);
    window.removeEventListener('resize', resizeAll);
    bgGL.destroy(); craftGL.destroy(); buildGL.destroy(); audio.destroy();
    document.documentElement.removeAttribute('data-lens-open');
    if (dialog.open && typeof dialog.close === 'function') dialog.close();
    dialog.remove();
    activeModal = null;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }

  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });

  // Render loop
  let lastTs = performance.now();
  function loop(ts) {
    if (!alive) return;
    const dt = Math.min(0.05, Math.max(0.004, (ts - lastTs) / 1000));
    lastTs = ts;
    const t = ts * 0.001;
    const lerp = 1 - Math.exp(-dt * 7.0);
    const nLerp = anim.targetNight < anim.night ? 1 - Math.exp(-dt * 11.0) : lerp;

    anim.night += (anim.targetNight - anim.night) * nLerp;
    anim.dioramaMix += (anim.targetDioramaMix - anim.dioramaMix) * lerp;
    anim.woodblockDay += (anim.targetWoodblockDay - anim.woodblockDay) * lerp;
    anim.spx += (anim.px - anim.spx) * (1 - Math.exp(-dt * 8));
    anim.spy += (anim.py - anim.spy) * (1 - Math.exp(-dt * 8));
    anim.motion *= Math.exp(-dt * 1.45);
    anim.vigBeat *= Math.exp(-dt * 1.2);

    const f = (anim.pullTarget - anim.pull) * 0.16;
    anim.pullVel = (anim.pullVel + f) * 0.72;
    anim.pull = Math.max(0, anim.pull + anim.pullVel);

    if (view === 'scene' && cur.wordSpec?.effect === 'still') {
      el('still-note').textContent = anim.motion < 0.06
        ? 'Stillness settled — 静か (shizuka)'
        : 'Hold still to let the ripples settle into a mirror…';
    }

    bgGL.render({
      time: t, pointerX: anim.spx, pointerY: anim.spy,
      night: anim.night, dioramaMix: anim.dioramaMix, woodblockDay: anim.woodblockDay,
      effectIdx: EFFECT_INDEX[cur.kanjiSpec.effect] ?? 4,
      motion: anim.motion, vignetteBeat: anim.vigBeat, pigment: cur.radical.rgb,
    });

    if (view === 'craft') {
      const r = craftCanvas.getBoundingClientRect();
      const lx = r.width > 0 ? Math.max(0, Math.min(1, (anim.spx * window.innerWidth - r.left) / r.width)) : 0.5;
      const ly = r.height > 0 ? Math.max(0, Math.min(1, (anim.spy * window.innerHeight - r.top) / r.height)) : 0.5;
      const radSide = cur.kanjiSpec.radSide === 'right' ? 1.0 : -1.0;
      craftGL.render({
        time: t, pointerX: lx, pointerY: ly,
        radOffsetX: cur.hasBlender3D ? radSide * anim.pull * 0.115 : 0,
        radOffsetY: 0, pull: cur.hasBlender3D ? anim.pull : 0,
        radSide, woodblock: anim.woodblockDay, probeEmpty: false,
        wrongFlash: 0, sealed: 0.25, pigment: cur.radical.rgb,
      });
    } else if (view === 'master' && step === 1) {
      const prevMon = s1PreviewSlug
        ? Object.values(FLAGSHIP_KANJI).find((m) => m.slug === s1PreviewSlug) || cur.kanjiSpec
        : cur.kanjiSpec;
      const pRad = radicalMeta(prevMon.radical);
      buildGL.render({
        time: t, pointerX: anim.spx, pointerY: anim.spy,
        radOffsetX: 0, radOffsetY: 0, pull: 0,
        radSide: prevMon.radSide === 'right' ? 1.0 : -1.0,
        woodblock: 0, probeEmpty: !s1Solved && !s1PreviewSlug,
        wrongFlash: s1WrongFlash, sealed: s1Solved ? 0.9 : 0.1, pigment: pRad.rgb,
      });
    }

    // Tension overlay strands on Scene or Craft unravel
    fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    let alpha = 0;
    if (view === 'scene') {
      const rL = $('[data-act="eq-left"]').getBoundingClientRect();
      const rR = $('[data-act="eq-right"]').getBoundingClientRect();
      if (rL.width > 0 && rR.width > 0) {
        const cy = (rL.top + rL.bottom) * 0.5;
        fx.setAnchors([-10, -3, 4, 11].map((off, i) => ({
          ax: rL.right - 2, ay: cy + off * 0.7, bx: rR.left + 2, by: cy + off * 0.7,
          color: cur.radical.color, soft: cur.radical.soft, width: i === 1 || i === 2 ? 2.0 : 1.2, sag: 10 + i * 3,
        })));
        alpha = 0.88;
      }
    } else if (view === 'craft' && cur.hasBlender3D && anim.pull > 0.04) {
      const r = craftCanvas.getBoundingClientRect();
      if (r.width > 0) {
        const dir = cur.kanjiSpec.radSide === 'right' ? 1 : -1;
        const seam = cur.kanjiSpec.radSide === 'right' ? 0.62 : 0.36;
        const ys = cur.kanjiSpec.anchorYs || [0.28, 0.50, 0.72];
        fx.setAnchors(ys.map((ny, i) => ({
          ax: r.left + seam * r.width + anim.pull * 0.115 * r.width * dir,
          ay: r.top + ny * r.height,
          bx: r.left + seam * r.width - anim.pull * 0.070 * r.width * dir,
          by: r.top + ny * r.height,
          color: cur.radical.color, soft: cur.radical.soft, width: i % 2 === 0 ? 2.0 : 1.25, sag: 6 + i * 2,
        })));
        alpha = Math.min(1, anim.pull * 2.5);
      }
    }
    fx.step(dt * 60, t);
    fx.render(fxCtx, alpha);
    raf = requestAnimationFrame(loop);
  }

  syncPigment();
  setView(view);
  raf = requestAnimationFrame(loop);

  activeModal = { close, dialog, setView, enterStep, switchEntry };
  window.__BUNKI_LIVING_WORLD__ = activeModal;
  return activeModal;
}
