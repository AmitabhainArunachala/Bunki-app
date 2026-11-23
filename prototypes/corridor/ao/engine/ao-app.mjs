// BUNKI · 青 (AO) — Unified Living Kanji Continuum Controller
// Fuses:
//   - Harmonized Hokusai 藍 Washi Book Page + Dissolving Radical-Pigment Scaffolding
//   - Living Element-Animated 2.5D Dioramas + Playable 3-Beat "Watch it form" Vignettes
//   - Real Blender 5.1 3D Kanji Monuments with Day Cherry Woodblock <-> Night Urushi Lacquer toggle
//   - Recursive Radical Universe Drawer (jump from any radical to wider 2,000-kanji siblings)
//   - ZERO-SPOILER Stage 1 Build (empty carved mortise slot + live wrong-radical sibling teaching!)
//   - 4-Step Graduated Dissolve with Live Romaji->Hiragana, Real Voice, & 5-Angle Mastery

import { AoBackdropGL, AoKanjiReliefGL } from './ao-gl.mjs';
import { AoTensionOverlay } from './ao-particles.mjs';
import { AoAudioEngine } from './ao-foley.mjs';
import { AoMasteryField, ANGLES } from './ao-mastery.mjs';
import { RADICALS, FAMILY_ORDER, KANJI_FAMILY, COMPOUNDS, OPENING_ESSAY } from './ao-data.mjs';
import { romajiToHiragana, normalizeReadingAnswer } from '../../sakai/engine/romaji-kana.mjs';

const EFFECT_INDEX = { water: 0, sun: 1, heart: 2, grain: 3, still: 4 };
const WORD_ORDER = ['晴天', '清水', '感情', '精神', '静か'];

class AoApp {
  constructor() {
    this.mastery = new AoMasteryField();
    this.audio = new AoAudioEngine();
    this.fx = new AoTensionOverlay();

    this.layer = 0;
    this.step = 1;
    this.activeWord = '感情';
    this.activeKanji = '情';
    this.woodblockMode = false; // Layer 2 Day Cherry Woodblock <-> Night Urushi Lacquer!

    this.anim = {
      night: 0, targetNight: 0,
      dioramaMix: 0, targetDioramaMix: 0,
      lacquerMix: 0, targetLacquerMix: 0,
      woodblockDay: 0, targetWoodblockDay: 0,
      pointerX: 0.5, pointerY: 0.45,
      smoothPx: 0.5, smoothPy: 0.45,
      plungeX: 0.45, plungeY: 0.40,
      motion: 0,
      pull: 0, pullVel: 0, pullTarget: 0, pullLocked: false,
      radDy: 0, radDyTarget: 0,
      vignetteBeat: 0,
    };

    // Stage 1 Zero-Spoiler state + Live Wrong-Radical Teaching Preview
    this.s1Solved = false;
    this.s1PreviewSlug = null;
    this.s1PreviewTimer = null;
    this.s1WrongFlash = 0;

    // Stage 3 Naked Print timing
    this.s3StartTs = 0;
    this.s3Solved = false;

    // Playable 3-Beat Vignette state
    this.vignetteTimer = null;
    this.vignetteRunning = false;

    this._cacheDom();
    this.bgGL = new AoBackdropGL(this.glBackdrop);
    this.craftGL = new AoKanjiReliefGL(this.glCraft);
    this.buildGL = new AoKanjiReliefGL(this.glBuild);

    this._bindEvents();
    this.audio.initVoice();
    this._syncPigmentCss();
    this._renderAll();

    this._lastTs = performance.now();
    this._loop(this._lastTs);
  }

  _cacheDom() {
    this.glBackdrop = document.getElementById('gl-backdrop');
    this.fxCanvas = document.getElementById('fx-canvas');
    this.fxCtx = this.fxCanvas.getContext('2d');
    this.glCraft = document.getElementById('gl-craft-kanji');
    this.glBuild = document.getElementById('gl-build-kanji');

    this.panels = [...document.querySelectorAll('[data-panel]')];
    this.railPips = [...document.querySelectorAll('[data-goto]')];
    this.btnHome = document.getElementById('btn-home');
    this.btnSound = document.getElementById('btn-sound');
    this.soundTxt = document.getElementById('sound-txt');
    this.btnVoice = document.getElementById('btn-voice');
    this.btnReset = document.getElementById('btn-reset');

    // Layer 0
    this.bookKicker = document.getElementById('book-kicker');
    this.bookTitle = document.getElementById('book-title');
    this.bookProse = document.getElementById('book-prose');
    this.bookEn = document.getElementById('book-en');
    this.dockWord = document.getElementById('dock-word');
    this.dockRead = document.getElementById('dock-read');
    this.dockMeaning = document.getElementById('dock-meaning');
    this.dockDots = document.getElementById('dock-dots');
    this.btnEnterWorld = document.getElementById('btn-enter-world');
    this.surfaceFamilyStrip = document.getElementById('surface-family-strip');

    // Layer 1
    this.sceneWordSwitcher = document.getElementById('scene-word-switcher');
    this.btnWatchForm = document.getElementById('btn-watch-form');
    this.watchIcon = document.getElementById('watch-icon');
    this.watchLabel = document.getElementById('watch-label');
    this.vignetteRibbon = document.getElementById('vignette-ribbon');
    this.vigSteps = document.getElementById('vig-steps');
    this.vigCaption = document.getElementById('vig-caption');
    this.eqLeft = document.getElementById('eq-left');
    this.eqRight = document.getElementById('eq-right');
    this.eqLeftChar = document.getElementById('eq-left-char');
    this.eqLeftRole = document.getElementById('eq-left-role');
    this.eqRightChar = document.getElementById('eq-right-char');
    this.eqRightRole = document.getElementById('eq-right-role');
    this.eqWord = document.getElementById('eq-word');
    this.eqRead = document.getElementById('eq-read');
    this.eqMeaning = document.getElementById('eq-meaning');
    this.stillnessNote = document.getElementById('stillness-note');
    this.sceneHeadline = document.getElementById('scene-headline');
    this.sceneCopy = document.getElementById('scene-copy');
    this.ctaCraftK = document.getElementById('cta-craft-k');
    this.btnSceneCraft = document.getElementById('btn-scene-craft');
    this.btnSceneMaster = document.getElementById('btn-scene-master');
    this.btnSceneBack = document.getElementById('btn-scene-back');

    // Layer 2
    this.craftFamilyRail = document.getElementById('craft-family-rail');
    this.btnSurfaceMode = document.getElementById('btn-surface-mode');
    this.surfaceModeIcon = document.getElementById('surface-mode-icon');
    this.surfaceModeLabel = document.getElementById('surface-mode-label');
    this.craftVessel = document.getElementById('craft-vessel');
    this.vesselWhisper = document.getElementById('vessel-whisper');
    this.vesselWhisperText = document.getElementById('vessel-whisper-text');
    this.vesselHint = document.getElementById('vessel-hint');
    this.btnHoldOpen = document.getElementById('btn-hold-open');
    this.btnPluckFx = document.getElementById('btn-pluck-fx');
    this.cardChar = document.getElementById('card-char');
    this.cardOn = document.getElementById('card-on');
    this.cardKun = document.getElementById('card-kun');
    this.btnOpenRadical = document.getElementById('btn-open-radical');
    this.partRadK = document.getElementById('part-rad-k');
    this.partRadLbl = document.getElementById('part-rad-lbl');
    this.cardStory = document.getElementById('card-story');
    this.universeDrawer = document.getElementById('universe-drawer');
    this.drawerTitle = document.getElementById('drawer-title');
    this.drawerStory = document.getElementById('drawer-story');
    this.drawerGrid = document.getElementById('drawer-grid');
    this.btnCloseDrawer = document.getElementById('btn-close-drawer');
    this.btnCraftToMaster = document.getElementById('btn-craft-to-master');
    this.btnCraftToScene = document.getElementById('btn-craft-to-scene');

    // Layer 3
    this.stepBtns = [...document.querySelectorAll('[data-step]')];
    this.stepPanels = {
      1: document.getElementById('step-panel-1'),
      2: document.getElementById('step-panel-2'),
      3: document.getElementById('step-panel-3'),
      4: document.getElementById('step-panel-4'),
    };
    this.s1Frame = document.getElementById('s1-frame');
    this.s1Meaning = document.getElementById('s1-meaning');
    this.s1MortiseQ = document.getElementById('s1-mortise-q');
    this.s1Choices = document.getElementById('s1-choices');
    this.s1Feedback = document.getElementById('s1-feedback');

    this.s2Passage = document.getElementById('s2-passage');
    this.s2En = document.getElementById('s2-en');
    this.btnS2Hear = document.getElementById('btn-s2-hear');
    this.btnS2Next = document.getElementById('btn-s2-next');

    this.s3Passage = document.getElementById('s3-passage');
    this.s3Word = document.getElementById('s3-word');
    this.s3Meaning = document.getElementById('s3-meaning');
    this.btnS3Ear = document.getElementById('btn-s3-ear');
    this.s3Form = document.getElementById('s3-form');
    this.s3Input = document.getElementById('s3-input');
    this.s3Chips = document.getElementById('s3-chips');
    this.s3Feedback = document.getElementById('s3-feedback');

    this.s4HaloSvg = document.getElementById('s4-halo-svg');
    this.s4Word = document.getElementById('s4-word');
    this.s4Summary = document.getElementById('s4-summary');
    this.s4SrsNote = document.getElementById('s4-srs-note');
    this.s4Chips = document.getElementById('s4-chips');
    this.btnS4Page = document.getElementById('btn-s4-page');
    this.btnS4Next = document.getElementById('btn-s4-next');
  }

  _syncPigmentCss() {
    const mon = KANJI_FAMILY[this.activeKanji] || KANJI_FAMILY['情'];
    const rad = RADICALS[mon.radical];
    document.documentElement.style.setProperty('--pigment', rad.color);
    document.documentElement.style.setProperty('--pigment-soft', rad.soft);
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._resizeAll());

    let lastPx = 0.5;
    let lastPy = 0.45;
    window.addEventListener('pointermove', (e) => {
      const w = Math.max(window.innerWidth, 1);
      const h = Math.max(window.innerHeight, 1);
      const nx = Math.max(0, Math.min(1, e.clientX / w));
      const ny = Math.max(0, Math.min(1, e.clientY / h));
      const speed = Math.hypot(nx - lastPx, ny - lastPy);
      lastPx = nx; lastPy = ny;
      this.anim.pointerX = nx;
      this.anim.pointerY = ny;
      this.anim.motion = Math.min(1.0, this.anim.motion + speed * 5.2);
      this.fx.setPointer(e.clientX, e.clientY, true);
    }, { passive: true });
    window.addEventListener('pointerleave', () => this.fx.clearPointer(), { passive: true });

    // Top bar
    this.btnHome.addEventListener('click', () => this.goToLayer(0));
    this.railPips.forEach((b) => b.addEventListener('click', () => this.goToLayer(Number(b.dataset.goto))));
    this.btnSound.addEventListener('click', () => {
      const on = this.audio.setEnabled(!this.audio.enabled);
      this.btnSound.setAttribute('aria-pressed', String(on));
      this.soundTxt.textContent = on ? 'Sound On' : 'Muted';
      if (on) {
        const comp = COMPOUNDS[this.activeWord];
        this.audio.playElementCue(comp.effect);
      }
    });
    this.btnVoice.addEventListener('click', () => {
      const comp = COMPOUNDS[this.activeWord];
      if (!comp) return;
      const text = this.layer === 3 && this.step === 2 ? comp.warmPassage : comp.word;
      this.mastery.recordHeard(comp.word);
      this.audio.speakJapanese(text);
    });
    this.btnReset.addEventListener('click', () => {
      this.mastery.reset();
      this._renderReadPage();
      if (this.layer === 3) this.enterStep(1);
    });

    // Layer 0
    this.btnEnterWorld.addEventListener('click', (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      this.plungeIntoWord(this.activeWord, r.left + r.width * 0.5, r.top + r.height * 0.5);
    });

    // Layer 1
    this.btnWatchForm.addEventListener('click', () => this._toggleVignette());
    this.eqLeft.addEventListener('click', () => this._openKanjiFromScene(0));
    this.eqRight.addEventListener('click', () => this._openKanjiFromScene(1));
    this.btnSceneCraft.addEventListener('click', () => {
      this.selectKanji(COMPOUNDS[this.activeWord].primaryKanji);
      this.goToLayer(2);
    });
    this.btnSceneMaster.addEventListener('click', () => {
      this.goToLayer(3);
      this.enterStep(1);
    });
    this.btnSceneBack.addEventListener('click', () => this.goToLayer(0));

    // Layer 2
    this.btnSurfaceMode.addEventListener('click', () => {
      this.woodblockMode = !this.woodblockMode;
      this.surfaceModeIcon.textContent = this.woodblockMode ? '漆' : '版';
      this.surfaceModeLabel.textContent = this.woodblockMode ? 'Night Lacquer' : 'Day Woodblock';
      this.audio.playWoodblock(540, 0.08);
      this._syncOpticalTargets();
    });
    this._bindCraftDrag();
    this.btnHoldOpen.addEventListener('click', () => this._toggleHoldOpen());
    this.btnPluckFx.addEventListener('click', () => {
      if (this.anim.pull < 0.3) this._toggleHoldOpen(true);
      const r = this.glCraft.getBoundingClientRect();
      this.fx.addRipple(r.left + r.width * 0.5, r.top + r.height * 0.5, RADICALS[KANJI_FAMILY[this.activeKanji].radical].soft);
      this.audio.playElementCue(KANJI_FAMILY[this.activeKanji].effect);
      setTimeout(() => this.fx.pluckAll(16), 80);
    });
    this.btnOpenRadical.addEventListener('click', () => {
      this.universeDrawer.classList.toggle('is-hidden');
      this.audio.playWoodblock(660, 0.06);
    });
    this.btnCloseDrawer.addEventListener('click', () => this.universeDrawer.classList.add('is-hidden'));
    this.btnCraftToMaster.addEventListener('click', () => {
      this.goToLayer(3);
      this.enterStep(1);
    });
    this.btnCraftToScene.addEventListener('click', () => this.goToLayer(1));

    // Layer 3
    this.stepBtns.forEach((b) => b.addEventListener('click', () => this.enterStep(Number(b.dataset.step))));
    this.btnS2Hear.addEventListener('click', () => {
      const comp = COMPOUNDS[this.activeWord];
      this.mastery.recordHeard(comp.word);
      this.audio.speakJapanese(comp.warmPassage);
    });
    this.btnS2Next.addEventListener('click', () => this.enterStep(3));
    this.btnS3Ear.addEventListener('click', () => {
      const comp = COMPOUNDS[this.activeWord];
      this.mastery.recordHeard(comp.word);
      this.audio.speakJapanese(comp.word);
    });

    this.s3Input.addEventListener('input', () => {
      const raw = this.s3Input.value;
      const conv = romajiToHiragana(raw);
      if (conv !== raw) this.s3Input.value = conv;
    });
    this.s3Form.addEventListener('submit', (e) => {
      e.preventDefault();
      this._submitPlainReading(this.s3Input.value);
    });

    this.btnS4Page.addEventListener('click', () => this.goToLayer(0));
    this.btnS4Next.addEventListener('click', () => {
      const next = WORD_ORDER[(WORD_ORDER.indexOf(this.activeWord) + 1) % WORD_ORDER.length];
      this.selectWord(next);
      this.goToLayer(1);
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.code === 'Space' && this.layer === 2) {
        e.preventDefault();
        this._toggleHoldOpen();
      } else if (e.key === 'ArrowLeft' && this.layer === 2) {
        const idx = (FAMILY_ORDER.indexOf(this.activeKanji) - 1 + FAMILY_ORDER.length) % FAMILY_ORDER.length;
        this.selectKanji(FAMILY_ORDER[idx]);
      } else if (e.key === 'ArrowRight' && this.layer === 2) {
        const idx = (FAMILY_ORDER.indexOf(this.activeKanji) + 1) % FAMILY_ORDER.length;
        this.selectKanji(FAMILY_ORDER[idx]);
      } else if (e.key === 'Escape' && this.layer > 0) {
        this.goToLayer(this.layer - 1);
      } else if (e.key === 'v' || e.key === 'V') {
        const comp = COMPOUNDS[this.activeWord];
        if (comp) {
          this.mastery.recordHeard(comp.word);
          this.audio.speakJapanese(comp.word);
        }
      }
    });

    this.mastery.onChange(() => this._renderReadPage());
  }

  _bindCraftDrag() {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startPull = 0;

    this.craftVessel.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      startPull = this.anim.pull;
      this.craftVessel.classList.add('is-dragging');
      this.craftVessel.setPointerCapture(e.pointerId);
    });

    this.craftVessel.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const mon = KANJI_FAMILY[this.activeKanji];
      // Drag LEFT when radical is on left (清晴情精); drag RIGHT when radical is on right (静)!
      const dir = mon.radSide === 'right' ? 1 : -1;
      const delta = (e.clientX - startX) * dir;
      this.anim.pullTarget = Math.max(0, Math.min(1.12, startPull + delta / 130));
      this.anim.radDyTarget = Math.max(-0.055, Math.min(0.055, (e.clientY - startY) / 1100));
    });

    const release = () => {
      if (!dragging) return;
      dragging = false;
      this.craftVessel.classList.remove('is-dragging');
      if (this.anim.pullTarget > 0.35) {
        this.mastery.recordBuild(this.activeWord, 0.22);
        this.audio.playWoodblock(500, 0.06);
      }
      this.anim.pullTarget = this.anim.pullLocked ? 0.92 : 0.0;
      this.anim.radDyTarget = 0.0;
    };
    this.craftVessel.addEventListener('pointerup', release);
    this.craftVessel.addEventListener('pointercancel', release);
    this.craftVessel.addEventListener('dblclick', (e) => {
      if (!e.target.closest('button')) this._toggleHoldOpen();
    });
  }

  _toggleHoldOpen(force = null) {
    this.anim.pullLocked = force !== null ? force : !this.anim.pullLocked;
    this.anim.pullTarget = this.anim.pullLocked ? 0.94 : 0.0;
    this.btnHoldOpen.textContent = this.anim.pullLocked ? 'Seat Home' : 'Hold Open';
    this.audio.playWoodblock(this.anim.pullLocked ? 620 : 440, 0.07);
    if (this.anim.pullLocked) this.mastery.recordBuild(this.activeWord, 0.22);
  }

  selectWord(word) {
    if (!COMPOUNDS[word]) return;
    this.activeWord = word;
    this.activeKanji = COMPOUNDS[word].primaryKanji;
    this._stopVignette();
    this._syncPigmentCss();
    this._renderAll();
    if (this.layer === 3) this.enterStep(1);
    this._syncOpticalTargets();
  }

  selectKanji(ch) {
    if (!KANJI_FAMILY[ch]) return;
    this.activeKanji = ch;
    this.activeWord = KANJI_FAMILY[ch].primaryWord;
    this.anim.pullLocked = false;
    this.anim.pullTarget = 0;
    this.btnHoldOpen.textContent = 'Hold Open';
    this.universeDrawer.classList.add('is-hidden');
    this._syncPigmentCss();
    this._renderCraft();
    this._renderScene();
    this._updateReadDock();
    this._syncOpticalTargets();
  }

  plungeIntoWord(word, cx, cy) {
    this.selectWord(word);
    this.anim.plungeX = Math.max(0.05, Math.min(0.95, cx / Math.max(window.innerWidth, 1)));
    this.anim.plungeY = Math.max(0.05, Math.min(0.95, cy / Math.max(window.innerHeight, 1)));
    this.audio.playWoodblock(520, 0.07);
    this.goToLayer(1);
    setTimeout(() => this.fx.pluckAll(12), 260);
  }

  _openKanjiFromScene(partIdx) {
    const comp = COMPOUNDS[this.activeWord];
    const ch = comp.parts[partIdx]?.char;
    this.selectKanji(KANJI_FAMILY[ch] ? ch : comp.primaryKanji);
    this.goToLayer(2);
  }

  goToLayer(target) {
    this.layer = Math.max(0, Math.min(3, target));
    document.body.dataset.layer = String(this.layer);
    if (this.layer !== 1) this._stopVignette();

    this.panels.forEach((sec) => {
      const idx = Number(sec.dataset.panel);
      sec.classList.toggle('is-active', idx === this.layer);
      if (idx === this.layer) sec.scrollTop = 0;
    });
    this.railPips.forEach((b) => b.classList.toggle('is-active', Number(b.dataset.goto) === this.layer));

    if (this.layer === 1) this._renderScene();
    if (this.layer === 2) this._renderCraft();
    if (this.layer === 3) this.enterStep(this.step || 1);

    this._syncOpticalTargets();
    this._resizeAll();
  }

  _syncOpticalTargets() {
    if (this.layer === 0) {
      this.anim.targetNight = 0.0;
      this.anim.targetDioramaMix = 0.0;
      this.anim.targetLacquerMix = 0.0;
      this.anim.targetWoodblockDay = 0.0;
      document.body.dataset.theme = 'day';
    } else if (this.layer === 1) {
      this.anim.targetNight = 1.0;
      this.anim.targetDioramaMix = 1.0;
      this.anim.targetLacquerMix = 0.0;
      this.anim.targetWoodblockDay = 0.0;
      document.body.dataset.theme = 'night';
    } else if (this.layer === 2) {
      if (this.woodblockMode) {
        this.anim.targetNight = 0.0;
        this.anim.targetDioramaMix = 0.0;
        this.anim.targetLacquerMix = 0.0;
        this.anim.targetWoodblockDay = 1.0;
        document.body.dataset.theme = 'day';
      } else {
        this.anim.targetNight = 1.0;
        this.anim.targetDioramaMix = 0.0;
        this.anim.targetLacquerMix = 1.0;
        this.anim.targetWoodblockDay = 0.0;
        document.body.dataset.theme = 'night';
      }
    } else if (this.layer === 3) {
      if (this.step === 1) {
        this.anim.targetNight = 1.0;
        this.anim.targetDioramaMix = 0.22;
        this.anim.targetLacquerMix = 0.78;
        this.anim.targetWoodblockDay = 0.0;
        document.body.dataset.theme = 'night';
      } else if (this.step === 2) {
        // Gentle dusk-to-paper bridge (zero cliff!)
        this.anim.targetNight = 0.54;
        this.anim.targetDioramaMix = 0.14;
        this.anim.targetLacquerMix = 0.86;
        this.anim.targetWoodblockDay = 0.0;
        document.body.dataset.theme = 'night';
      } else {
        this.anim.targetNight = 0.0;
        this.anim.targetDioramaMix = 0.0;
        this.anim.targetLacquerMix = 0.0;
        this.anim.targetWoodblockDay = 0.0;
        document.body.dataset.theme = 'day';
      }
    }
  }

  // =========================================================
  // LAYER 0: LIVING BOOK PAGE
  // =========================================================
  _renderAll() {
    this._renderReadPage();
    this._renderScene();
    this._renderCraft();
  }

  _renderReadPage() {
    this.bookKicker.textContent = OPENING_ESSAY.kicker;
    this.bookTitle.textContent = OPENING_ESSAY.title;
    this.bookEn.textContent = OPENING_ESSAY.english;

    this.bookProse.innerHTML = '';
    for (const seg of OPENING_ESSAY.segments) {
      if (seg.br) {
        this.bookProse.appendChild(document.createElement('br'));
        continue;
      }
      if (!seg.word) {
        this.bookProse.appendChild(document.createTextNode(seg.text));
        continue;
      }
      const comp = COMPOUNDS[seg.word];
      const rad = RADICALS[comp.radical];
      const scaf = this.mastery.getScaffolding(seg.word);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `essay-word${seg.word === this.activeWord ? ' is-focused' : ''}${scaf < 0.08 ? ' is-dissolved' : ''}`;
      btn.textContent = seg.word;
      btn.dataset.word = seg.word;
      btn.style.setProperty('--w-pigment', rad.color);
      btn.style.setProperty('--w-scaffold', scaf.toFixed(3));

      btn.addEventListener('mouseenter', () => {
        this.activeWord = seg.word;
        this.activeKanji = comp.primaryKanji;
        this._syncPigmentCss();
        this._updateReadDock();
        this.bookProse.querySelectorAll('.essay-word').forEach((el) => {
          el.classList.toggle('is-focused', el.dataset.word === seg.word);
        });
      });

      btn.addEventListener('click', (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        this.plungeIntoWord(seg.word, r.left + r.width * 0.5, r.top + r.height * 0.5);
      });

      this.bookProse.appendChild(btn);
    }

    // Family quick chips below dock
    this.surfaceFamilyStrip.innerHTML = '';
    for (const w of WORD_ORDER) {
      const comp = COMPOUNDS[w];
      const rad = RADICALS[comp.radical];
      const fPct = Math.round(this.mastery.getFluency(w) * 100);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `fam-chip${w === this.activeWord ? ' is-active' : ''}`;
      chip.style.setProperty('--chip-pigment', rad.color);
      chip.innerHTML = `<span class="fam-dot"></span><span class="fam-k">${w}</span><span>${rad.char} ${rad.name} · ${fPct}%</span>`;
      chip.addEventListener('click', (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        this.plungeIntoWord(w, r.left + r.width * 0.5, r.top + r.height * 0.5);
      });
      this.surfaceFamilyStrip.appendChild(chip);
    }

    this._updateReadDock();
  }

  _updateReadDock() {
    const comp = COMPOUNDS[this.activeWord];
    this.dockWord.textContent = comp.word;
    this.dockRead.textContent = comp.reading;
    this.dockMeaning.textContent = comp.meaning;

    const angles = this.mastery.getAngles(comp.word);
    this.dockDots.innerHTML = '';
    for (const a of ANGLES) {
      const d = document.createElement('span');
      d.className = 'dock-dot';
      d.title = `${a.label}: ${Math.round(angles[a.key] * 100)}%`;
      d.style.setProperty('--dot-alpha', (0.14 + angles[a.key] * 0.86).toFixed(2));
      this.dockDots.appendChild(d);
    }

    this.surfaceFamilyStrip.querySelectorAll('.fam-chip').forEach((el, idx) => {
      el.classList.toggle('is-active', WORD_ORDER[idx] === this.activeWord);
    });
  }

  // =========================================================
  // LAYER 1: LIVING ELEMENT DIORAMA + 3-BEAT WORD VIGNETTE
  // =========================================================
  _renderScene() {
    const comp = COMPOUNDS[this.activeWord];
    this.bgGL.setPlate(comp.artPlate, comp.depthPlate, comp.normalPlate);

    this.sceneWordSwitcher.innerHTML = '';
    for (const w of WORD_ORDER) {
      const c = COMPOUNDS[w];
      const rad = RADICALS[c.radical];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `sw-chip${w === this.activeWord ? ' is-active' : ''}`;
      btn.style.setProperty('--chip-pigment', rad.color);
      btn.textContent = `${w} · ${rad.char}`;
      btn.addEventListener('click', () => {
        this.selectWord(w);
        this.audio.playElementCue(c.effect);
        setTimeout(() => this.fx.pluckAll(12), 80);
      });
      this.sceneWordSwitcher.appendChild(btn);
    }

    this.eqLeftChar.textContent = comp.parts[0].char;
    this.eqLeftRole.textContent = comp.parts[0].role;
    this.eqRightChar.textContent = comp.parts[1].char;
    this.eqRightRole.textContent = comp.parts[1].role;
    this.eqWord.textContent = comp.word;
    this.eqRead.textContent = comp.reading;
    this.eqMeaning.textContent = comp.meaning;
    this.sceneHeadline.textContent = comp.headline;
    this.sceneCopy.textContent = comp.story;
    this.ctaCraftK.textContent = comp.primaryKanji;
    this.stillnessNote.classList.toggle('is-hidden', comp.effect !== 'still');
  }

  _stopVignette() {
    if (this.vignetteTimer) clearTimeout(this.vignetteTimer);
    this.vignetteTimer = null;
    this.vignetteRunning = false;
    this.anim.vignetteBeat = 0;
    this.watchIcon.textContent = '▶';
    this.watchLabel.textContent = 'Watch it form';
    this.vignetteRibbon.classList.add('is-hidden');
  }

  _toggleVignette() {
    if (this.vignetteRunning) {
      this._stopVignette();
      return;
    }
    const comp = COMPOUNDS[this.activeWord];
    this.vignetteRunning = true;
    this.watchIcon.textContent = '■';
    this.watchLabel.textContent = 'Stop';
    this.vignetteRibbon.classList.remove('is-hidden');

    const runBeat = (idx) => {
      if (!this.vignetteRunning) return;
      if (idx >= comp.beats.length) {
        this._stopVignette();
        return;
      }
      const beat = comp.beats[idx];
      this.anim.vignetteBeat = 1.0;
      this.vigSteps.innerHTML = comp.beats
        .map((b, i) => `<span class="vig-step${i === idx ? ' is-active' : ''}">${b.label}</span>`)
        .join('');
      this.vigCaption.textContent = beat.caption;
      this.fx.pluckAll(16);
      if (idx === 0) this.audio.playElementCue(comp.effect);
      else if (idx === 1) this.audio.playKoto(3, 0.09);
      else {
        this.audio.playKoto(5, 0.10);
        if (this.audio.enabled) this.audio.speakJapanese(comp.word);
      }
      this.vignetteTimer = setTimeout(() => runBeat(idx + 1), 3400);
    };
    runBeat(0);
  }

  // =========================================================
  // LAYER 2: BLENDER 5.1 3D CRAFT TABLE + RADICAL UNIVERSE
  // =========================================================
  _renderCraft() {
    const mon = KANJI_FAMILY[this.activeKanji];
    const rad = RADICALS[mon.radical];
    this.craftGL.setPair(mon.slug, mon.slug);

    this.craftFamilyRail.innerHTML = '';
    for (const ch of FAMILY_ORDER) {
      const m = KANJI_FAMILY[ch];
      const r = RADICALS[m.radical];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `fam-mon-btn${ch === mon.char ? ' is-active' : ''}`;
      btn.style.setProperty('--m-pigment', r.color);
      btn.innerHTML = `<span class="fam-mon-k">${ch}</span><span>${m.radical} ${r.name}</span>`;
      btn.addEventListener('click', () => {
        this.selectKanji(ch);
        this.audio.playWoodblock(580, 0.06);
      });
      this.craftFamilyRail.appendChild(btn);
    }

    this.cardChar.textContent = mon.char;
    this.cardOn.textContent = mon.onyomi;
    this.cardKun.textContent = `${mon.kunyomi} · ${mon.meaning}`;
    this.partRadK.textContent = rad.char;
    this.partRadLbl.textContent = `${rad.name} · see across kanji →`;
    this.cardStory.textContent = mon.buildClue;
    this.vesselHint.textContent =
      mon.radSide === 'right'
        ? `Drag ${rad.char} to the right to part it from 青 · move pointer to relight`
        : `Drag ${rad.char} to the left to part it from 青 · move pointer to relight`;

    // Populate recursive Radical Universe Drawer
    this.drawerTitle.textContent = `${rad.char} (${rad.name} · ${rad.jpName}) across Japanese`;
    this.drawerStory.textContent = rad.story;
    this.drawerGrid.innerHTML = rad.universeExamples
      .map(
        (ex) => `
          <div class="uni-item">
            <span class="uni-k" lang="ja">${ex.char}</span>
            <span class="uni-r" lang="ja">${ex.reading}</span>
            <span class="uni-m">${ex.meaning}</span>
          </div>`,
      )
      .join('');
  }

  // =========================================================
  // LAYER 3: ZERO-SPOILER 4-STEP GRADUATED DISSOLVE
  // =========================================================
  enterStep(step) {
    this.step = Math.max(1, Math.min(4, step));
    if (this.s1PreviewTimer) {
      clearTimeout(this.s1PreviewTimer);
      this.s1PreviewTimer = null;
    }

    this.stepBtns.forEach((b) => b.classList.toggle('is-active', Number(b.dataset.step) === this.step));
    for (const s of [1, 2, 3, 4]) {
      this.stepPanels[s].classList.toggle('is-hidden', s !== this.step);
    }

    const comp = COMPOUNDS[this.activeWord];
    const mon = KANJI_FAMILY[comp.primaryKanji];
    const rad = RADICALS[mon.radical];

    if (this.step === 1) {
      this.s1Solved = false;
      this.s1PreviewSlug = null;
      this.s1WrongFlash = 0;
      this.buildGL.setPair(mon.slug, mon.slug);

      // Clear, unambiguous spatial frame showing EXACTLY where the missing radical fits!
      const slotHtml =
        mon.radSide === 'right'
          ? `<span class="frame-slot"><span>青</span><span class="frame-pipe">|</span><span class="frame-q">？</span></span>`
          : `<span class="frame-slot"><span class="frame-q">？</span><span class="frame-pipe">|</span><span>青</span></span>`;
      this.s1Frame.innerHTML = `${comp.slotBefore}${slotHtml}${comp.slotAfter}`;
      this.s1Meaning.textContent = `${comp.meaning}`;
      this.s1MortiseQ.classList.toggle('is-right', mon.radSide === 'right');
      this.s1MortiseQ.classList.remove('is-hidden-q');
      this.s1Feedback.textContent =
        mon.radSide === 'right'
          ? `Which radical fits to the right of 青 to build "${comp.meaning}"?`
          : `Which radical fits beside 青 to build "${comp.meaning}"?`;

      // Show all 5 青-family radicals with plain English labels + canonical pigments
      this.s1Choices.innerHTML = '';
      for (const ch of FAMILY_ORDER) {
        const sibling = KANJI_FAMILY[ch];
        const r = RADICALS[sibling.radical];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'choice-btn';
        btn.style.setProperty('--c-pigment', r.color);
        btn.innerHTML = `<span class="choice-k" lang="ja">${r.char}</span><span>${r.name}</span>`;
        btn.addEventListener('click', () => this._handleBuildChoice(sibling, btn));
        this.s1Choices.appendChild(btn);
      }
    } else if (this.step === 2) {
      const safe = comp.warmPassage.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
      this.s2Passage.innerHTML = safe.replace(
        comp.word,
        `<span class="ctx-trace" id="ctx-live-span" style="--trace-c:${rad.color}; --trace-a:0.95">${comp.word}</span>`,
      );
      this.s2En.textContent = comp.warmEnglish;
      setTimeout(() => {
        const sp = document.getElementById('ctx-live-span');
        if (sp) sp.style.setProperty('--trace-a', '0.16');
      }, 650);
    } else if (this.step === 3) {
      this.s3Solved = false;
      this.s3StartTs = performance.now();
      const safe = comp.coldPassage.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
      this.s3Passage.innerHTML = safe.replace(comp.word, `<span class="plain-target">${comp.word}</span>`);
      this.s3Word.textContent = comp.word;
      this.s3Meaning.textContent = comp.meaning;
      this.s3Input.value = '';
      this.s3Input.disabled = false;
      this.s3Input.placeholder = `Type reading (e.g. ${comp.romajiHint} → ${comp.reading})`;
      this.s3Feedback.textContent = 'Read directly from plain ink — quick recall fades color hints on the book page.';

      const chips = [comp.reading, ...comp.distractors].sort(
        (a, b) => ((a.charCodeAt(0) + comp.word.charCodeAt(0)) % 7) - ((b.charCodeAt(0) + comp.word.charCodeAt(0)) % 7),
      );
      this.s3Chips.innerHTML = '';
      for (const r of chips) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'plain-chip';
        btn.textContent = r;
        btn.addEventListener('click', () => {
          this.s3Input.value = r;
          this._submitPlainReading(r, btn);
        });
        this.s3Chips.appendChild(btn);
      }
      setTimeout(() => { try { this.s3Input.focus(); } catch { /* ignore */ } }, 80);
    } else if (this.step === 4) {
      this._renderSettledStep();
    }

    this._syncOpticalTargets();
    this._resizeAll();
  }

  _handleBuildChoice(chosenSibling, btn) {
    if (this.s1Solved) return;
    const comp = COMPOUNDS[this.activeWord];
    const targetMon = KANJI_FAMILY[comp.primaryKanji];

    if (chosenSibling.char === targetMon.char) {
      // RIGHT! Snap the real Blender 3D radical smoothly into 青!
      if (this.s1PreviewTimer) clearTimeout(this.s1PreviewTimer);
      this.s1Solved = true;
      this.s1PreviewSlug = null;
      this.s1WrongFlash = 0;
      this.buildGL.setPair(targetMon.slug, targetMon.slug);
      this.s1MortiseQ.classList.add('is-hidden-q');
      btn.classList.add('is-correct');
      this.s1Frame.textContent = comp.word;
      this.s1Feedback.textContent = `${chosenSibling.radical} + 青 builds ${targetMon.char} (${comp.word}) — moving into reading context…`;
      this.mastery.recordBuild(comp.word, 0.34);
      this.audio.playWoodblock(660, 0.09);
      setTimeout(() => this.audio.playKoto(4, 0.08), 110);
      setTimeout(() => {
        if (this.layer === 3 && this.step === 1) this.enterStep(2);
      }, 1050);
    } else {
      // WRONG — LIVE PEDAGOGICAL SIBLING PREVIEW!
      // Temporarily show the REAL sibling kanji they actually built (e.g. 清 if they tapped 氵!),
      // then clear cleanly back to the empty mortise recess!
      btn.classList.add('is-wrong');
      this.s1PreviewSlug = chosenSibling.slug;
      this.s1WrongFlash = 1.0;
      this.buildGL.setPair(chosenSibling.slug, chosenSibling.slug);
      this.s1MortiseQ.classList.add('is-hidden-q');
      this.s1Feedback.textContent = `That builds ${chosenSibling.char} (${chosenSibling.wrongVerb}). For ${comp.meaning}, which radical fits here?`;
      this.audio.playWoodblock(320, 0.07);

      if (this.s1PreviewTimer) clearTimeout(this.s1PreviewTimer);
      this.s1PreviewTimer = setTimeout(() => {
        if (this.s1Solved) return;
        this.s1PreviewSlug = null;
        this.s1WrongFlash = 0;
        this.buildGL.setPair(targetMon.slug, targetMon.slug);
        this.s1MortiseQ.classList.remove('is-hidden-q');
      }, 1850);
    }
  }

  _submitPlainReading(raw, clickedBtn = null) {
    if (this.s3Solved) return;
    const comp = COMPOUNDS[this.activeWord];
    const cleaned = normalizeReadingAnswer(raw);
    const accepted = [comp.reading, ...(comp.altReadings || [])].map(normalizeReadingAnswer);
    if (!cleaned) return;

    if (accepted.includes(cleaned)) {
      this.s3Solved = true;
      this.s3Input.disabled = true;
      const elapsed = Math.max(300, performance.now() - this.s3StartTs);
      this._lastRecall = this.mastery.recordPlainRecall(comp.word, elapsed, comp.siblings);
      this._lastElapsed = elapsed;
      this.audio.playKoto(5, 0.10);
      this.enterStep(4);
    } else {
      if (clickedBtn) clickedBtn.classList.add('is-wrong');
      this.audio.playWoodblock(280, 0.06);
      this.s3Feedback.textContent = `Not quite — tap 声 to hear ${comp.word}, or try another reading.`;
    }
  }

  _renderSettledStep() {
    const comp = COMPOUNDS[this.activeWord];
    const rad = RADICALS[comp.radical];
    const angles = this.mastery.getAngles(comp.word);
    const fPct = Math.round(this.mastery.getFluency(comp.word) * 100);
    const scafPct = Math.round(this.mastery.getScaffolding(comp.word) * 100);
    const sec = this._lastElapsed ? (this._lastElapsed / 1000).toFixed(2) : null;
    const band = this._lastRecall?.band || 'Steady';

    this.s4Word.textContent = comp.word;
    this.s4Summary.textContent = sec
      ? `${band} recall (${sec}s) — ${comp.word} reached ${fPct}% across five angles. Color hints on the book page faded to ${scafPct}%.`
      : `${comp.word} is at ${fPct}% fluency (book-page color hint at ${scafPct}%).`;
    this.s4SrsNote.textContent = this._lastRecall?.srsHint || 'Sibling words sharing 青 also gained a family boost.';

    const cx = 110; const cy = 110; const maxR = 86; const minR = 30;
    const pts = ANGLES.map((a, i) => {
      const th = -Math.PI / 2 + (i * Math.PI * 2) / ANGLES.length;
      const r = minR + (maxR - minR) * angles[a.key];
      return [cx + Math.cos(th) * r, cy + Math.sin(th) * r];
    });
    const d = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ') + ' Z';

    this.s4HaloSvg.innerHTML = `
      <circle cx="${cx}" cy="${cy}" r="${maxR}" fill="none" stroke="rgba(23,39,54,0.12)" stroke-width="1"/>
      <circle cx="${cx}" cy="${cy}" r="${(maxR + minR) * 0.5}" fill="none" stroke="rgba(23,39,54,0.08)" stroke-dasharray="3 4" stroke-width="1"/>
      <path d="${d}" fill="color-mix(in srgb, ${rad.color} 14%, rgba(23,39,54,0.06))" stroke="#172736" stroke-width="2" stroke-linejoin="round"/>
      ${pts.map(([x, y], i) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="${angles[ANGLES[i].key] > 0.65 ? '#172736' : rad.color}"/>`).join('')}
    `;

    this.s4Chips.innerHTML = ANGLES.map(
      (a) => `<span class="angle-chip"><span class="angle-k">${a.jp}</span><span>${a.label} · ${Math.round(angles[a.key] * 100)}%</span></span>`,
    ).join('');
  }

  // =========================================================
  // 60FPS RENDER LOOP
  // =========================================================
  _resizeAll() {
    this.bgGL.resize();
    this.craftGL.resize();
    this.buildGL.resize();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (this.fxCanvas.width !== w || this.fxCanvas.height !== h) {
      this.fxCanvas.width = w;
      this.fxCanvas.height = h;
      this.fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  _updateStrands() {
    const comp = COMPOUNDS[this.activeWord];
    const mon = KANJI_FAMILY[this.activeKanji];
    const rad = RADICALS[mon.radical];

    if (this.layer === 1) {
      const rL = this.eqLeft.getBoundingClientRect();
      const rR = this.eqRight.getBoundingClientRect();
      if (rL.width > 0 && rR.width > 0) {
        const ax = rL.right - 2;
        const bx = rR.left + 2;
        const cy = (rL.top + rL.bottom) * 0.5;
        const offs = window.innerWidth < 640 ? [-5, 0, 5] : [-12, -4, 4, 12];
        this.fx.setAnchors(
          offs.map((off, i) => ({
            ax, ay: cy + off * 0.7, bx, by: cy + off * 0.7,
            color: rad.color, soft: rad.soft,
            width: i === 1 || i === 2 ? 2.1 : 1.2,
            sag: 10 + i * 3,
          })),
        );
        return 0.92;
      }
    }

    if (this.layer === 2 && this.anim.pull > 0.04) {
      const r = this.glCraft.getBoundingClientRect();
      if (r.width > 0) {
        const dir = mon.radSide === 'right' ? 1 : -1;
        const seamX = mon.radSide === 'right' ? 0.62 : 0.36;
        const radPullPx = this.anim.pull * 0.115 * r.width * dir;
        const spineShiftPx = -this.anim.pull * 0.070 * r.width * dir;
        const dyPx = this.anim.radDy * r.height;
        this.fx.setAnchors(
          mon.anchorYs.map((ny, i) => ({
            ax: r.left + seamX * r.width + radPullPx,
            ay: r.top + ny * r.height + dyPx,
            bx: r.left + seamX * r.width + spineShiftPx,
            by: r.top + ny * r.height,
            color: rad.color, soft: rad.soft,
            width: i % 2 === 0 ? 2.0 : 1.3,
            sag: 6 + (i % 3) * 3,
          })),
        );
        return Math.min(1.0, this.anim.pull * 2.6);
      }
    }
    return 0.0;
  }

  _loop(ts) {
    const dt = Math.min(0.05, Math.max(0.004, (ts - this._lastTs) / 1000));
    this._lastTs = ts;
    const t = ts * 0.001;
    const lerp = 1 - Math.exp(-dt * 6.5);

    const nightLerp = this.anim.targetNight < this.anim.night ? 1 - Math.exp(-dt * 10.5) : lerp;
    this.anim.night += (this.anim.targetNight - this.anim.night) * nightLerp;
    this.anim.dioramaMix += (this.anim.targetDioramaMix - this.anim.dioramaMix) * lerp;
    this.anim.lacquerMix += (this.anim.targetLacquerMix - this.anim.lacquerMix) * lerp;
    this.anim.woodblockDay += (this.anim.targetWoodblockDay - this.anim.woodblockDay) * lerp;
    this.anim.smoothPx += (this.anim.pointerX - this.anim.smoothPx) * (1 - Math.exp(-dt * 8));
    this.anim.smoothPy += (this.anim.pointerY - this.anim.smoothPy) * (1 - Math.exp(-dt * 8));
    this.anim.radDy += (this.anim.radDyTarget - this.anim.radDy) * lerp;
    this.anim.motion *= Math.exp(-dt * 1.45);
    this.anim.vignetteBeat *= Math.exp(-dt * 1.2);

    // Interactive Stillness feedback on 静か!
    const comp = COMPOUNDS[this.activeWord];
    if (this.layer === 1 && comp.effect === 'still') {
      this.stillnessNote.textContent =
        this.anim.motion < 0.06
          ? 'Stillness settled — 静か (shizuka)'
          : 'Hold still to let the ripples settle into a mirror…';
    }

    // Damped spring for 3D radical unravel
    const f = (this.anim.pullTarget - this.anim.pull) * 0.16;
    this.anim.pullVel = (this.anim.pullVel + f) * 0.72;
    this.anim.pull = Math.max(0, this.anim.pull + this.anim.pullVel);
    this.vesselWhisper.classList.toggle('is-visible', this.layer === 2 && this.anim.pull > 0.14);

    const mon = KANJI_FAMILY[this.activeKanji];
    const rad = RADICALS[mon.radical];

    // 1) Full-Screen Backdrop
    this.bgGL.render({
      time: t,
      pointerX: this.anim.smoothPx,
      pointerY: this.anim.smoothPy,
      plungeX: this.anim.plungeX,
      plungeY: this.anim.plungeY,
      night: this.anim.night,
      dioramaMix: this.anim.dioramaMix,
      lacquerMix: this.anim.lacquerMix,
      woodblockDay: this.anim.woodblockDay,
      effectIdx: EFFECT_INDEX[comp.effect] ?? 0,
      motion: this.anim.motion,
      vignetteBeat: this.anim.vignetteBeat,
      pigment: rad.rgb,
    });

    // 2) Layer 2 Blender 5.1 3D Craft Kanji
    if (this.layer === 2) {
      const r = this.glCraft.getBoundingClientRect();
      const lx = r.width > 0 ? Math.max(0, Math.min(1, (this.anim.smoothPx * window.innerWidth - r.left) / r.width)) : 0.5;
      const ly = r.height > 0 ? Math.max(0, Math.min(1, (this.anim.smoothPy * window.innerHeight - r.top) / r.height)) : 0.5;
      const radSide = mon.radSide === 'right' ? 1.0 : -1.0;
      this.craftGL.render({
        time: t,
        pointerX: lx,
        pointerY: ly,
        radOffsetX: radSide * this.anim.pull * 0.115,
        radOffsetY: this.anim.radDy,
        pull: this.anim.pull,
        radSide,
        woodblock: this.anim.woodblockDay,
        probeEmpty: false,
        wrongFlash: 0,
        sealed: this.mastery.getFluency(this.activeWord),
        pigment: rad.rgb,
      });
    }

    // 3) Layer 3 Step 1 ZERO-SPOILER 3D Build Probe (with Live Wrong-Sibling Preview!)
    if (this.layer === 3 && this.step === 1) {
      const targetMon = KANJI_FAMILY[comp.primaryKanji];
      const previewMon = this.s1PreviewSlug
        ? Object.values(KANJI_FAMILY).find((m) => m.slug === this.s1PreviewSlug) || targetMon
        : targetMon;
      const activeRad = RADICALS[previewMon.radical];
      const showEmpty = !this.s1Solved && !this.s1PreviewSlug;

      this.buildGL.render({
        time: t,
        pointerX: this.anim.smoothPx,
        pointerY: this.anim.smoothPy,
        radOffsetX: 0,
        radOffsetY: 0,
        pull: 0,
        radSide: previewMon.radSide === 'right' ? 1.0 : -1.0,
        woodblock: 0,
        probeEmpty: showEmpty,
        wrongFlash: this.s1WrongFlash,
        sealed: this.s1Solved ? 0.9 : 0.1,
        pigment: activeRad.rgb,
      });
    }

    // 4) Element Tension Overlay
    this.fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    const fxAlpha = this._updateStrands();
    this.fx.step(dt * 60, t);
    this.fx.render(this.fxCtx, fxAlpha, comp.effect);

    requestAnimationFrame((next) => this._loop(next));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__BUNKI_AO__ = new AoApp();
});
