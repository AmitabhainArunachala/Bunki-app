// BUNKI · 深 (SHIN) — Main Continuous Optical Continuum Controller
// Fuses:
//   - WebGL2 Organic Ink-Plunge & 2.5D PBR Relighting (BackdropStageGL)
//   - Real Blender 5.1 3D Baked Architectural Kanji Reliefs (KanjiReliefGL)
//   - 60fps Verlet-Integrated Braided Crimson Silk Physics (VerletSilkSystem)
//   - Continuous 5-Angle Mastery Field + Real Millisecond Immediacy (MasteryField)
//   - Live Inline Romaji->Hiragana + Real Paired ElevenLabs Voice (Silent by Default)

import { BackdropStageGL, KanjiReliefGL } from './webgl-stage.mjs';
import { VerletSilkSystem } from './verlet-silk.mjs';
import { MasteryField, ANGLE_META } from './mastery-field.mjs';
import { RADICAL_DNA, MONUMENTS, AVENUE_ORDER, COMPOUNDS, OPENING_PASSAGE } from './shin-data.mjs';
import { romajiToHiragana, normalizeReadingAnswer } from '../../sakai/engine/romaji-kana.mjs';
import { LiveVoiceBridge } from '../../sakai/engine/live-voice-bridge.mjs';

function wrapKanji(text) {
  return String(text ?? '')
    .replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
    .replace(/([\u4e00-\u9faf]+)/g, '<span class="k-inline">$1</span>');
}

class ShinApp {
  constructor() {
    this.mastery = new MasteryField();
    this.voice = new LiveVoiceBridge();
    this.silk = new VerletSilkSystem();

    // Active continuous depth layer: 0=Surface, 1=Bridge, 2=Relief, 3=Fluency
    this.layer = 0;
    this.dissolveStage = 1; // 1..4 inside Layer 3
    this.activeWord = '組織';
    this.activeKanji = '織';

    // Smooth interpolated WebGL2 optical state
    this.anim = {
      night: 0.0,
      targetNight: 0.0,
      bridgeMix: 0.0,
      targetBridgeMix: 0.0,
      sanctuaryMix: 0.0,
      targetSanctuaryMix: 0.0,
      beam: 0.0,
      targetBeam: 0.0,
      pointerX: 0.5,
      pointerY: 0.45,
      smoothPx: 0.5,
      smoothPy: 0.45,
      plungeX: 0.35,
      plungeY: 0.38,
      // 3D Radical damped spring unravel
      pull: 0.0,
      pullVel: 0.0,
      pullTarget: 0.0,
      pullLocked: false,
      radDy: 0.0,
      radDyTarget: 0.0,
    };

    this.stage1Solved = false;
    this.stage3StartTime = 0;
    this.stage3Solved = false;

    this._cacheDom();
    this.backdropGL = new BackdropStageGL(this.glBackdrop);
    this.kanjiGL = new KanjiReliefGL(this.glKanji3d);
    this.stage1GL = new KanjiReliefGL(this.glStage1Kanji);

    this._bindEvents();
    this._initVoice();
    this._renderAll();

    this._lastTs = performance.now();
    this._loop(this._lastTs);
  }

  _cacheDom() {
    this.glBackdrop = document.getElementById('gl-backdrop');
    this.silkCanvas = document.getElementById('silk-canvas');
    this.silkCtx = this.silkCanvas.getContext('2d');
    this.glKanji3d = document.getElementById('gl-kanji3d');
    this.glStage1Kanji = document.getElementById('gl-stage1-kanji');

    this.layerPanels = [...document.querySelectorAll('[data-layer-panel]')];
    this.depthPips = [...document.querySelectorAll('[data-goto]')];
    this.btnHome = document.getElementById('btn-home');
    this.btnVoice = document.getElementById('btn-voice');
    this.btnReset = document.getElementById('btn-reset');

    // Layer 0 (Washi Surface)
    this.washiKicker = document.getElementById('washi-kicker');
    this.washiTitle = document.getElementById('washi-title');
    this.washiProse = document.getElementById('washi-prose');
    this.washiEn = document.getElementById('washi-en');
    this.resWord = document.getElementById('res-word');
    this.resRead = document.getElementById('res-read');
    this.resGloss = document.getElementById('res-gloss');
    this.surfaceHaloDots = document.getElementById('surface-halo-dots');
    this.btnPlungeWord = document.getElementById('btn-plunge-word');

    // Layer 1 (Compound Bridge)
    this.bridgePartLeft = document.getElementById('bridge-part-left');
    this.bridgePartRight = document.getElementById('bridge-part-right');
    this.bnLeftChar = document.getElementById('bn-left-char');
    this.bnLeftRole = document.getElementById('bn-left-role');
    this.bnRightChar = document.getElementById('bn-right-char');
    this.bnRightRole = document.getElementById('bn-right-role');
    this.bridgeWordBadge = document.getElementById('bridge-word-badge');
    this.bridgeWordRead = document.getElementById('bridge-word-read');
    this.bridgeTitle = document.getElementById('bridge-title');
    this.bridgeCopy = document.getElementById('bridge-copy');
    this.doorReliefK = document.getElementById('door-relief-k');
    this.btnDoorRelief = document.getElementById('btn-door-relief');
    this.btnDoorDissolve = document.getElementById('btn-door-dissolve');
    this.btnRiseSurface = document.getElementById('btn-rise-surface');

    // Layer 2 (Blender 3D Relief)
    this.avenueRail = document.getElementById('avenue-rail');
    this.reliefVessel = document.getElementById('relief-vessel');
    this.cavityWhisper = document.getElementById('cavity-whisper');
    this.cavityWhisperText = document.getElementById('cavity-whisper-text');
    this.btnHoldOpen = document.getElementById('btn-hold-open');
    this.btnPluckSilk = document.getElementById('btn-pluck-silk');
    this.edChar = document.getElementById('ed-char');
    this.edOn = document.getElementById('ed-on');
    this.edKun = document.getElementById('ed-kun');
    this.edBeamTag = document.getElementById('ed-beam-tag');
    this.edDna = document.getElementById('ed-dna');
    this.edNote = document.getElementById('ed-note');
    this.btnReliefToFluency = document.getElementById('btn-relief-to-fluency');
    this.btnReliefToBridge = document.getElementById('btn-relief-to-bridge');

    // Layer 3 (4-Stage Graduated Dissolve)
    this.dissolveStepBtns = [...document.querySelectorAll('[data-stage]')];
    this.panels = {
      1: document.getElementById('panel-stage-1'),
      2: document.getElementById('panel-stage-2'),
      3: document.getElementById('panel-stage-3'),
      4: document.getElementById('panel-stage-4'),
    };
    this.s1Word = document.getElementById('s1-word');
    this.s1Meta = document.getElementById('s1-meta');
    this.s1Choices = document.getElementById('s1-choices');
    this.s1Whisper = document.getElementById('s1-whisper');

    this.s2Passage = document.getElementById('s2-passage');
    this.s2En = document.getElementById('s2-en');
    this.btnS2Voice = document.getElementById('btn-s2-voice');
    this.btnS2ToCold = document.getElementById('btn-s2-to-cold');

    this.s3Passage = document.getElementById('s3-passage');
    this.s3Word = document.getElementById('s3-word');
    this.s3Meaning = document.getElementById('s3-meaning');
    this.s3Form = document.getElementById('s3-form');
    this.s3Input = document.getElementById('s3-input');
    this.s3Chips = document.getElementById('s3-chips');
    this.s3Whisper = document.getElementById('s3-whisper');

    this.masteryHaloSvg = document.getElementById('mastery-halo-svg');
    this.s4Word = document.getElementById('s4-word');
    this.s4Verdict = document.getElementById('s4-verdict');
    this.s4AnglesRow = document.getElementById('s4-angles-row');
    this.btnS4Rise = document.getElementById('btn-s4-rise');
    this.btnS4Next = document.getElementById('btn-s4-next');
  }

  async _initVoice() {
    const paired = await this.voice.init().catch(() => false);
    if (paired) {
      this.btnVoice.classList.remove('is-hidden');
      this.voice.prefetchBatch(Object.values(COMPOUNDS).map((c) => c.warmPassage));
    }
  }

  _speakText(text) {
    if (!this.voice.isPaired()) return;
    this.mastery.recordVoiceHeard(this.activeWord);
    this.voice.speak(text).catch(() => {});
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._resizeAll());

    // Global smooth pointer tracking (for 2.5D PBR relighting + Verlet silk plucking!)
    const onMove = (x, y, active) => {
      const w = Math.max(window.innerWidth, 1);
      const h = Math.max(window.innerHeight, 1);
      this.anim.pointerX = Math.max(0, Math.min(1, x / w));
      this.anim.pointerY = Math.max(0, Math.min(1, y / h));
      this.silk.setPointer(x, y, active);
    };
    window.addEventListener('pointermove', (e) => onMove(e.clientX, e.clientY, true), { passive: true });
    window.addEventListener('pointerleave', () => this.silk.clearPointer(), { passive: true });

    // Top depth nav
    this.btnHome.addEventListener('click', () => this.goToLayer(0));
    this.depthPips.forEach((btn) => {
      btn.addEventListener('click', () => this.goToLayer(Number(btn.dataset.goto)));
    });
    this.btnVoice.addEventListener('click', () => {
      const c = COMPOUNDS[this.activeWord];
      if (c) this._speakText(this.layer === 3 && this.dissolveStage === 2 ? c.warmPassage : c.word);
    });
    this.btnReset.addEventListener('click', () => {
      this.mastery.reset();
      this._renderSurface();
      if (this.layer === 3) this.enterDissolveStage(1);
    });

    // Layer 0 Plunge
    this.btnPlungeWord.addEventListener('click', (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      this.plungeIntoWord(this.activeWord, rect.left + rect.width * 0.5, rect.top + rect.height * 0.5);
    });

    // Layer 1 Doorways
    this.bridgePartLeft.addEventListener('click', () => {
      const ch = this.bridgePartLeft.dataset.kanji;
      if (MONUMENTS[ch]) this.selectKanji(ch);
      this.goToLayer(2);
    });
    this.bridgePartRight.addEventListener('click', () => {
      const ch = this.bridgePartRight.dataset.kanji;
      if (MONUMENTS[ch]) this.selectKanji(ch);
      this.goToLayer(2);
    });
    this.btnDoorRelief.addEventListener('click', () => {
      const c = COMPOUNDS[this.activeWord];
      this.selectKanji(c.primaryKanji);
      this.goToLayer(2);
    });
    this.btnDoorDissolve.addEventListener('click', () => {
      this.goToLayer(3);
      this.enterDissolveStage(1);
    });
    this.btnRiseSurface.addEventListener('click', () => this.goToLayer(0));

    // Layer 2 Direct 60fps Drag-to-Unravel on Blender 3D Relief
    this._bindReliefDrag();
    this.btnHoldOpen.addEventListener('click', () => this._toggleHoldOpen());
    this.btnPluckSilk.addEventListener('click', () => {
      if (this.anim.pull < 0.35) this._toggleHoldOpen(true);
      setTimeout(() => this.silk.pluckAll(18), 120);
    });
    this.btnReliefToFluency.addEventListener('click', () => {
      this.goToLayer(3);
      this.enterDissolveStage(1);
    });
    this.btnReliefToBridge.addEventListener('click', () => this.goToLayer(1));

    // Layer 3 Dissolve controls
    this.dissolveStepBtns.forEach((b) => {
      b.addEventListener('click', () => this.enterDissolveStage(Number(b.dataset.stage)));
    });
    this.btnS2Voice.addEventListener('click', () => {
      const c = COMPOUNDS[this.activeWord];
      if (c) this._speakText(c.warmPassage);
    });
    this.btnS2ToCold.addEventListener('click', () => this.enterDissolveStage(3));

    // Live Romaji -> Hiragana inside Stage 3 naked print
    this.s3Input.addEventListener('input', () => {
      const raw = this.s3Input.value;
      const converted = romajiToHiragana(raw);
      if (converted !== raw) this.s3Input.value = converted;
    });
    this.s3Form.addEventListener('submit', (e) => {
      e.preventDefault();
      this._submitColdReading(this.s3Input.value);
    });

    this.btnS4Rise.addEventListener('click', () => this.goToLayer(0));
    this.btnS4Next.addEventListener('click', () => {
      const keys = Object.keys(COMPOUNDS);
      const nextWord = keys[(keys.indexOf(this.activeWord) + 1) % keys.length];
      this.activeWord = nextWord;
      this.activeKanji = COMPOUNDS[nextWord].primaryKanji;
      this._renderAll();
      this.goToLayer(1);
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.code === 'Space' && this.layer === 2) {
        e.preventDefault();
        this._toggleHoldOpen();
      } else if (e.key === 'ArrowLeft' && this.layer === 2) {
        const idx = (AVENUE_ORDER.indexOf(this.activeKanji) - 1 + AVENUE_ORDER.length) % AVENUE_ORDER.length;
        this.selectKanji(AVENUE_ORDER[idx]);
      } else if (e.key === 'ArrowRight' && this.layer === 2) {
        const idx = (AVENUE_ORDER.indexOf(this.activeKanji) + 1) % AVENUE_ORDER.length;
        this.selectKanji(AVENUE_ORDER[idx]);
      } else if (e.key === 'Escape' && this.layer > 0) {
        this.goToLayer(this.layer - 1);
      } else if (e.key === 'v' || e.key === 'V') {
        const c = COMPOUNDS[this.activeWord];
        if (c) this._speakText(c.word);
      }
    });

    this.mastery.onChange(() => this._renderSurface());
  }

  _bindReliefDrag() {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startPull = 0;

    this.reliefVessel.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      startPull = this.anim.pull;
      this.reliefVessel.classList.add('is-dragging');
      this.reliefVessel.setPointerCapture(e.pointerId);
    });

    this.reliefVessel.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = startX - e.clientX; // pull left opens cavity!
      const dy = e.clientY - startY;
      const raw = startPull + dx / 135;
      this.anim.pullTarget = Math.max(0, Math.min(1.15, raw));
      this.anim.radDyTarget = Math.max(-0.06, Math.min(0.06, dy / 1200));
    });

    const release = () => {
      if (!dragging) return;
      dragging = false;
      this.reliefVessel.classList.remove('is-dragging');
      if (this.anim.pullTarget > 0.35) {
        this.mastery.recordWorldEncoding(this.activeWord, { angle: 'structure', delta: 0.25 });
      }
      this.anim.pullTarget = this.anim.pullLocked ? 0.92 : 0.0;
      this.anim.radDyTarget = 0.0;
    };
    this.reliefVessel.addEventListener('pointerup', release);
    this.reliefVessel.addEventListener('pointercancel', release);
    this.reliefVessel.addEventListener('dblclick', (e) => {
      if (e.target.closest('button')) return;
      this._toggleHoldOpen();
    });
  }

  _toggleHoldOpen(forceState = null) {
    this.anim.pullLocked = forceState !== null ? forceState : !this.anim.pullLocked;
    this.anim.pullTarget = this.anim.pullLocked ? 0.94 : 0.0;
    this.btnHoldOpen.textContent = this.anim.pullLocked ? 'Seat 3D Radical' : 'Hold Open';
    this.cavityWhisperText.textContent = this.anim.pullLocked
      ? 'its place, kept open · Space to seat home'
      : 'its place, kept open · let go and it returns';
    if (this.anim.pullLocked) {
      this.mastery.recordWorldEncoding(this.activeWord, { angle: 'structure', delta: 0.28 });
    }
  }

  plungeIntoWord(word, clientX, clientY) {
    this.activeWord = word;
    const c = COMPOUNDS[word];
    if (c) this.activeKanji = c.primaryKanji;
    this.anim.plungeX = Math.max(0.05, Math.min(0.95, clientX / Math.max(window.innerWidth, 1)));
    this.anim.plungeY = Math.max(0.05, Math.min(0.95, clientY / Math.max(window.innerHeight, 1)));
    this._renderBridge();
    this._renderRelief();
    this.goToLayer(1);
    setTimeout(() => this.silk.pluckAll(14), 260);
  }

  selectKanji(ch) {
    if (!MONUMENTS[ch]) return;
    this.activeKanji = ch;
    this.kanjiGL.setSlug(MONUMENTS[ch].slug);
    this.anim.pullLocked = false;
    this.anim.pullTarget = 0.0;
    this.btnHoldOpen.textContent = 'Hold Open';
    this._renderRelief();
    this._syncOpticalTargets();
  }

  goToLayer(target) {
    this.layer = Math.max(0, Math.min(3, target));
    document.body.dataset.layer = String(this.layer);

    this.layerPanels.forEach((sec) => {
      const idx = Number(sec.dataset.layerPanel);
      sec.classList.toggle('is-active', idx === this.layer);
      sec.classList.toggle('is-shallower', idx < this.layer);
      sec.classList.toggle('is-deeper', idx > this.layer);
      if (idx === this.layer) sec.scrollTop = 0;
    });

    this.depthPips.forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.goto) === this.layer);
    });

    if (this.layer === 1) this._renderBridge();
    if (this.layer === 2) this._renderRelief();
    if (this.layer === 3) this.enterDissolveStage(this.dissolveStage || 1);

    this._syncOpticalTargets();
    this._resizeAll();
  }

  _syncOpticalTargets() {
    const mon = MONUMENTS[this.activeKanji] || MONUMENTS['織'];

    if (this.layer === 0) {
      this.anim.targetNight = 0.0;
      this.anim.targetBridgeMix = 0.0;
      this.anim.targetSanctuaryMix = 0.0;
      this.anim.targetBeam = 0.0;
      document.body.dataset.theme = 'day';
    } else if (this.layer === 1) {
      this.anim.targetNight = 1.0;
      this.anim.targetBridgeMix = 1.0;
      this.anim.targetSanctuaryMix = 0.0;
      this.anim.targetBeam = 0.0;
      document.body.dataset.theme = 'night';
    } else if (this.layer === 2) {
      this.anim.targetNight = 1.0;
      this.anim.targetBridgeMix = 0.0;
      this.anim.targetSanctuaryMix = 1.0;
      this.anim.targetBeam = mon.hasSoundBeam ? 1.0 : 0.0;
      document.body.dataset.theme = 'night';
    } else if (this.layer === 3) {
      // Graduated Optical Dissolve across Stages 1 -> 2 -> 3 -> 4!
      if (this.dissolveStage === 1) {
        this.anim.targetNight = 1.0;
        this.anim.targetBridgeMix = 0.0;
        this.anim.targetSanctuaryMix = 0.88;
        this.anim.targetBeam = 0.45;
        document.body.dataset.theme = 'night';
      } else if (this.dissolveStage === 2) {
        // Warm translucent dusk bridge (NOT a cliff!)
        this.anim.targetNight = 0.68;
        this.anim.targetBridgeMix = 0.16;
        this.anim.targetSanctuaryMix = 0.55;
        this.anim.targetBeam = 0.0;
        document.body.dataset.theme = 'night';
      } else {
        // Stage 3 & 4: Full sunlit handmade washi paper (pure plain Japanese print!)
        this.anim.targetNight = 0.0;
        this.anim.targetBridgeMix = 0.0;
        this.anim.targetSanctuaryMix = 0.0;
        this.anim.targetBeam = 0.0;
        document.body.dataset.theme = 'day';
      }
    }
  }

  // =========================================================
  // RENDER LAYER 0: LIVING WASHI SURFACE
  // =========================================================
  _renderAll() {
    this._renderSurface();
    this._renderBridge();
    this._renderRelief();
  }

  _renderSurface() {
    this.washiKicker.textContent = OPENING_PASSAGE.kicker;
    this.washiTitle.textContent = OPENING_PASSAGE.title;
    this.washiEn.textContent = OPENING_PASSAGE.english;

    this.washiProse.innerHTML = '';
    for (const seg of OPENING_PASSAGE.segments) {
      if (seg.br) {
        this.washiProse.appendChild(document.createElement('br'));
        continue;
      }
      if (!seg.word) {
        this.washiProse.appendChild(document.createTextNode(seg.text));
        continue;
      }
      const comp = COMPOUNDS[seg.word];
      const dna = RADICAL_DNA[comp.radical];
      const scaffold = this.mastery.getScaffoldingOpacity(seg.word);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `washi-word${seg.word === this.activeWord ? ' is-focused' : ''}`;
      btn.textContent = seg.word;
      btn.dataset.word = seg.word;
      btn.style.setProperty('--dna-color', dna.color);
      btn.style.setProperty('--scaffold', scaffold.toFixed(3));

      btn.addEventListener('mouseenter', () => {
        this.activeWord = seg.word;
        this._updateSurfaceStrip();
        this.washiProse.querySelectorAll('.washi-word').forEach((el) => {
          el.classList.toggle('is-focused', el.dataset.word === seg.word);
        });
      });

      btn.addEventListener('click', (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        this.plungeIntoWord(seg.word, rect.left + rect.width * 0.5, rect.top + rect.height * 0.5);
      });

      this.washiProse.appendChild(btn);
    }

    this._updateSurfaceStrip();
  }

  _updateSurfaceStrip() {
    const comp = COMPOUNDS[this.activeWord] || COMPOUNDS['組織'];
    this.resWord.textContent = comp.word;
    this.resRead.textContent = comp.reading;
    this.resGloss.textContent = comp.meaning;

    const angles = this.mastery.getWordAngles(comp.word);
    this.surfaceHaloDots.innerHTML = '';
    for (const meta of ANGLE_META) {
      const dot = document.createElement('span');
      dot.className = 'halo-dot';
      dot.title = `${meta.label}: ${Math.round(angles[meta.key] * 100)}%`;
      dot.style.setProperty('--dot-fill', (0.08 + angles[meta.key] * 0.88).toFixed(2));
      this.surfaceHaloDots.appendChild(dot);
    }
  }

  // =========================================================
  // RENDER LAYER 1: COMPOUND REALITY BRIDGE
  // =========================================================
  _renderBridge() {
    const comp = COMPOUNDS[this.activeWord] || COMPOUNDS['組織'];
    this.backdropGL.setBridgeArt(comp.artPlate, comp.depthPlate, comp.normalPlate);

    const left = comp.parts[0];
    const right = comp.parts[1];
    this.bnLeftChar.textContent = left.char;
    this.bnLeftRole.textContent = left.role;
    this.bridgePartLeft.dataset.kanji = MONUMENTS[left.char] ? left.char : comp.primaryKanji;

    this.bnRightChar.textContent = right.char;
    this.bnRightRole.textContent = right.role;
    this.bridgePartRight.dataset.kanji = MONUMENTS[right.char] ? right.char : comp.primaryKanji;

    this.bridgeWordBadge.textContent = comp.word;
    this.bridgeWordRead.textContent = comp.reading;
    this.bridgeTitle.textContent = comp.bridgeTitle;
    this.bridgeCopy.innerHTML = wrapKanji(comp.bridgeStory);
    this.doorReliefK.textContent = comp.primaryKanji;
  }

  // =========================================================
  // RENDER LAYER 2: BLENDER 3D ARCHITECTURAL RELIEF
  // =========================================================
  _renderRelief() {
    const mon = MONUMENTS[this.activeKanji] || MONUMENTS['織'];
    const dna = RADICAL_DNA[mon.radical];
    this.kanjiGL.setSlug(mon.slug);

    this.avenueRail.innerHTML = '';
    for (const ch of AVENUE_ORDER) {
      const m = MONUMENTS[ch];
      const rDna = RADICAL_DNA[m.radical];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `avenue-chip${ch === mon.char ? ' is-active' : ''}${!m.hasSoundBeam ? ' is-dark' : ''}`;
      btn.innerHTML = `
        <span class="av-k" style="color:${rDna.color}">${ch}</span>
        <span>${m.hasSoundBeam ? m.onyomi : '糸 bridge'}</span>
      `;
      btn.addEventListener('click', () => this.selectKanji(ch));
      this.avenueRail.appendChild(btn);
    }

    this.edChar.textContent = mon.char;
    this.edOn.textContent = mon.onyomi;
    this.edKun.textContent = `${mon.kunyomi} · ${mon.meaning}`;

    this.edBeamTag.className = `ed-beam-tag${mon.hasSoundBeam ? '' : ' is-dark'}`;
    this.edBeamTag.innerHTML = mon.hasSoundBeam
      ? wrapKanji(`Shared sound beam · 戠 carries ショク / シキ across 職・識・織`)
      : wrapKanji(`Crimson thread bridge · 糸 connects 組 (ソ) to 織 (ショク) inside 組織`);

    this.edDna.innerHTML = `
      <span class="dna-pill" style="--pill-c:${dna.color}">
        <span class="k-inline" style="color:${dna.color}">${dna.char}</span>
        <span>${dna.name}</span>
      </span>
      <span class="dna-pill" style="--pill-c:#4ce8ff">
        <span class="k-inline" style="color:#4ce8ff">${mon.spine}</span>
        <span>${mon.hasSoundBeam ? 'Shared sound spine' : 'Structural block'}</span>
      </span>
    `;
    this.edNote.innerHTML = wrapKanji(mon.architectureNote);
  }

  // =========================================================
  // RENDER LAYER 3: 4-STAGE GRADUATED OPTICAL DISSOLVE
  // =========================================================
  enterDissolveStage(stage) {
    this.dissolveStage = Math.max(1, Math.min(4, stage));
    this.dissolveStepBtns.forEach((b) => {
      b.classList.toggle('is-active', Number(b.dataset.stage) === this.dissolveStage);
    });
    for (const s of [1, 2, 3, 4]) {
      this.panels[s].classList.toggle('is-hidden', s !== this.dissolveStage);
    }

    const comp = COMPOUNDS[this.activeWord] || COMPOUNDS['組織'];
    const mon = MONUMENTS[comp.primaryKanji] || MONUMENTS['織'];
    const dna = RADICAL_DNA[mon.radical];

    if (this.dissolveStage === 1) {
      this.stage1Solved = false;
      this.stage1GL.setSlug(mon.slug);
      this.s1Word.innerHTML = comp.word.replace(comp.primaryKanji, '<span class="s1-slot">＿</span>');
      this.s1Meta.textContent = `${comp.reading} · ${comp.meaning}`;
      this.s1Whisper.textContent = 'Seat the canonical radical that completes this word inside the glowing 3D cavity.';

      this.s1Choices.innerHTML = '';
      for (const radChar of ['耳', '言', '糸']) {
        const rDna = RADICAL_DNA[radChar];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 's1-choice-btn';
        btn.style.setProperty('--c-dna', rDna.color);
        btn.innerHTML = `
          <span class="s1-choice-k">${radChar}</span>
          <span class="s1-choice-name">${rDna.name}</span>
        `;
        btn.addEventListener('click', () => {
          if (this.stage1Solved) return;
          if (radChar === mon.radical) {
            this.stage1Solved = true;
            btn.classList.add('is-correct');
            this.s1Word.textContent = comp.word;
            this.s1Whisper.innerHTML = wrapKanji(`${radChar} seated into ${mon.char} — dissolving into warm reading context…`);
            this.mastery.recordWorldEncoding(comp.word, { angle: 'structure', delta: 0.34 });
            setTimeout(() => {
              if (this.layer === 3 && this.dissolveStage === 1) this.enterDissolveStage(2);
            }, 900);
          } else {
            btn.classList.add('is-wrong');
            this.s1Whisper.innerHTML = wrapKanji(`Not ${radChar} — look for the radical carrying "${comp.meaning}".`);
          }
        });
        this.s1Choices.appendChild(btn);
      }
    } else if (this.dissolveStage === 2) {
      const safe = comp.warmPassage.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
      this.s2Passage.innerHTML = safe.replace(
        comp.word,
        `<span class="warm-trace-word" id="live-trace-span" style="--trace-color:${dna.color}; --trace-alpha:0.95">${comp.word}</span>`,
      );
      this.s2En.textContent = comp.warmEnglish;
      // Gently dissolve the crimson silk trace down over 2.4s while the learner reads!
      setTimeout(() => {
        const span = document.getElementById('live-trace-span');
        if (span) span.style.setProperty('--trace-alpha', '0.22');
      }, 650);
    } else if (this.dissolveStage === 3) {
      this.stage3Solved = false;
      this.stage3StartTime = performance.now();
      const safe = comp.coldPassage.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
      this.s3Passage.innerHTML = safe.replace(comp.word, `<span class="cold-target">${comp.word}</span>`);
      this.s3Word.textContent = comp.word;
      this.s3Meaning.textContent = comp.meaning;
      this.s3Input.value = '';
      this.s3Input.disabled = false;
      this.s3Input.placeholder = `Type reading (e.g. ${comp.romajiHint} → ${comp.reading})`;
      this.s3Whisper.textContent = 'Read naturally — response immediacy deepens your five-angle mastery field.';

      const chips = [comp.reading, ...comp.distractors].sort(
        (a, b) => ((a.charCodeAt(0) + comp.word.charCodeAt(0)) % 7) - ((b.charCodeAt(0) + comp.word.charCodeAt(0)) % 7),
      );
      this.s3Chips.innerHTML = '';
      for (const r of chips) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cold-chip';
        btn.textContent = r;
        btn.addEventListener('click', () => {
          this.s3Input.value = r;
          this._submitColdReading(r, btn);
        });
        this.s3Chips.appendChild(btn);
      }
      setTimeout(() => {
        try {
          this.s3Input.focus();
        } catch {
          /* ignore */
        }
      }, 90);
    } else if (this.dissolveStage === 4) {
      this._renderStage4Halo();
    }

    this._syncOpticalTargets();
    this._resizeAll();
  }

  _submitColdReading(raw, clickedBtn = null) {
    if (this.stage3Solved) return;
    const comp = COMPOUNDS[this.activeWord] || COMPOUNDS['組織'];
    const cleaned = normalizeReadingAnswer(raw);
    const expected = normalizeReadingAnswer(comp.reading);
    if (!cleaned) return;

    if (cleaned === expected) {
      this.stage3Solved = true;
      this.s3Input.disabled = true;
      const elapsedMs = Math.max(320, performance.now() - this.stage3StartTime);
      this._lastRecallSummary = this.mastery.recordPlainPrintRecall(comp.word, elapsedMs, {
        siblingWords: comp.siblings,
      });
      this._lastElapsedMs = elapsedMs;
      this.enterDissolveStage(4);
    } else {
      if (clickedBtn) clickedBtn.classList.add('is-wrong');
      this.s3Whisper.textContent = `Not quite — listen for the sound of ${comp.word} and try again.`;
    }
  }

  _renderStage4Halo() {
    const comp = COMPOUNDS[this.activeWord] || COMPOUNDS['組織'];
    const angles = this.mastery.getWordAngles(comp.word);
    const fluencyPct = Math.round(this.mastery.getFluency(comp.word) * 100);
    const scaffoldPct = Math.round(this.mastery.getScaffoldingOpacity(comp.word) * 100);
    const ms = this._lastElapsedMs ? (this._lastElapsedMs / 1000).toFixed(2) : null;
    const band = this._lastRecallSummary?.immediacyBand || 'Steady';

    this.s4Word.textContent = comp.word;
    this.s4Verdict.innerHTML = ms
      ? wrapKanji(
          `${band} immediacy (${ms}s) — ${comp.word} rose to ${fluencyPct}% across five angles. Scaffolding on the washi page dissolved to ${scaffoldPct}%.`,
        )
      : wrapKanji(`${comp.word} sits at ${fluencyPct}% fluency across five angles (scaffolding ${scaffoldPct}%).`);

    // Draw organic 5-angle sumi-ink resonance polygon + rings inside SVG
    const cx = 110;
    const cy = 110;
    const maxR = 88;
    const minR = 32;
    const pts = ANGLE_META.map((meta, i) => {
      const theta = -Math.PI / 2 + (i * Math.PI * 2) / ANGLE_META.length;
      const r = minR + (maxR - minR) * angles[meta.key];
      return [cx + Math.cos(theta) * r, cy + Math.sin(theta) * r];
    });
    const pathD = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ') + ' Z';
    const dna = RADICAL_DNA[comp.radical];

    this.masteryHaloSvg.innerHTML = `
      <circle cx="${cx}" cy="${cy}" r="${maxR}" fill="none" stroke="rgba(23,28,38,0.12)" stroke-width="1"/>
      <circle cx="${cx}" cy="${cy}" r="${(maxR + minR) * 0.5}" fill="none" stroke="rgba(23,28,38,0.08)" stroke-dasharray="3 4" stroke-width="1"/>
      <path d="${pathD}" fill="rgba(23,28,38,0.08)" stroke="#171c26" stroke-width="2" stroke-linejoin="round"/>
      ${pts
        .map(
          ([x, y], i) =>
            `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="${
              angles[ANGLE_META[i].key] > 0.65 ? '#171c26' : dna.color
            }"/>`,
        )
        .join('')}
    `;

    this.s4AnglesRow.innerHTML = '';
    for (const meta of ANGLE_META) {
      const chip = document.createElement('span');
      chip.className = 'angle-chip';
      chip.innerHTML = `<span class="angle-chip-k">${meta.jp}</span><span>${meta.label} · ${Math.round(
        angles[meta.key] * 100,
      )}%</span>`;
      this.s4AnglesRow.appendChild(chip);
    }
  }

  // =========================================================
  // UNIFIED 60FPS RENDER LOOP (WebGL2 + Verlet Silk + Spring)
  // =========================================================
  _resizeAll() {
    this.backdropGL.resize();
    this.kanjiGL.resize();
    this.stage1GL.resize();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (this.silkCanvas.width !== w || this.silkCanvas.height !== h) {
      this.silkCanvas.width = w;
      this.silkCanvas.height = h;
      this.silkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  _updateSilkAnchors() {
    const comp = COMPOUNDS[this.activeWord] || COMPOUNDS['組織'];
    const mon = MONUMENTS[this.activeKanji] || MONUMENTS['織'];

    if (this.layer === 1) {
      const rL = this.bnLeftChar.getBoundingClientRect();
      const rR = this.bnRightChar.getBoundingClientRect();
      if (rL.width > 0 && rR.width > 0) {
        const dna = RADICAL_DNA[comp.radical];
        const isNarrow = window.innerWidth < 640;
        const ax = rL.right + 4;
        const bx = rR.left - 4;
        const cy = (rL.top + rL.bottom) * 0.5 + 4;
        const offsets = isNarrow ? [-6, 0, 6] : [-14, -5, 4, 13];
        const pairs = offsets.map((off, idx) => ({
          ax,
          ay: cy + off * 0.75,
          bx,
          by: cy + off * 0.75,
          color: dna.color,
          soft: dna.soft,
          width: idx === 1 || idx === 2 ? 2.4 : 1.4,
          sag: isNarrow ? 10 + idx * 3 : 18 + idx * 5,
          tension: 0.96,
        }));
        this.silk.setAnchors(pairs);
        return 1.0;
      }
      return 0.0;
    }

    if (this.layer === 2 && this.anim.pull > 0.04) {
      const rect = this.glKanji3d.getBoundingClientRect();
      if (rect.width > 0) {
        const dna = RADICAL_DNA[mon.radical];
        const radPullPx = this.anim.pull * 0.112 * rect.width;
        const spineShiftPx = this.anim.pull * 0.072 * rect.width;
        const dyPx = this.anim.radDy * rect.height;
        const pairs = mon.anchors.map(([nx, ny], idx) => ({
          ax: rect.left + nx * rect.width - radPullPx,
          ay: rect.top + ny * rect.height + dyPx,
          bx: rect.left + nx * rect.width + spineShiftPx,
          by: rect.top + ny * rect.height,
          color: dna.color,
          soft: dna.soft,
          width: idx % 2 === 0 ? 2.2 : 1.35,
          sag: 7 + (idx % 3) * 4,
          tension: 0.97,
        }));
        this.silk.setAnchors(pairs);
        return Math.min(1.0, this.anim.pull * 2.8);
      }
    }

    return 0.0;
  }

  _loop(ts) {
    const dt = Math.min(0.05, Math.max(0.004, (ts - this._lastTs) / 1000));
    this._lastTs = ts;
    const t = ts * 0.001;
    const lerp = 1 - Math.exp(-dt * 6.5);

    this.anim.night += (this.anim.targetNight - this.anim.night) * lerp;
    this.anim.bridgeMix += (this.anim.targetBridgeMix - this.anim.bridgeMix) * lerp;
    this.anim.sanctuaryMix += (this.anim.targetSanctuaryMix - this.anim.sanctuaryMix) * lerp;
    this.anim.beam += (this.anim.targetBeam - this.anim.beam) * lerp;
    this.anim.smoothPx += (this.anim.pointerX - this.anim.smoothPx) * (1 - Math.exp(-dt * 8.0));
    this.anim.smoothPy += (this.anim.pointerY - this.anim.smoothPy) * (1 - Math.exp(-dt * 8.0));
    this.anim.radDy += (this.anim.radDyTarget - this.anim.radDy) * lerp;

    // 60fps damped spring physics for 3D radical pull!
    const force = (this.anim.pullTarget - this.anim.pull) * 0.16;
    this.anim.pullVel = (this.anim.pullVel + force) * 0.72;
    this.anim.pull = Math.max(0, this.anim.pull + this.anim.pullVel);

    this.cavityWhisper.classList.toggle('is-visible', this.layer === 2 && this.anim.pull > 0.14);

    // 1) Render Full-Screen WebGL2 Optical Backdrop
    const mon = MONUMENTS[this.activeKanji] || MONUMENTS['織'];
    const dna = RADICAL_DNA[mon.radical];
    this.backdropGL.render({
      time: t,
      pointerX: this.anim.smoothPx,
      pointerY: this.anim.smoothPy,
      plungeX: this.anim.plungeX,
      plungeY: this.anim.plungeY,
      night: this.anim.night,
      bridgeMix: this.anim.bridgeMix,
      sanctuaryMix: this.anim.sanctuaryMix,
      beam: this.anim.beam,
      beamY: 0.52,
      accentRgb: dna.rgb,
    });

    // 2) Render Blender 5.1 3D Relief on Layer 2
    if (this.layer === 2) {
      const r = this.glKanji3d.getBoundingClientRect();
      const lx = r.width > 0 ? Math.max(0, Math.min(1, (this.anim.smoothPx * window.innerWidth - r.left) / r.width)) : 0.5;
      const ly = r.height > 0 ? Math.max(0, Math.min(1, (this.anim.smoothPy * window.innerHeight - r.top) / r.height)) : 0.5;
      this.kanjiGL.render({
        time: t,
        pointerX: lx,
        pointerY: ly,
        radOffsetX: -this.anim.pull * 0.112,
        radOffsetY: this.anim.radDy,
        pull: this.anim.pull,
        beam: mon.hasSoundBeam ? 1.0 : 0.0,
        sealed: this.mastery.getFluency(this.activeWord),
        radAccent: dna.rgb,
        hideRadical: false,
      });
    }

    // 3) Render Stage 1 3D Cavity Probe on Layer 3 Stage 1
    if (this.layer === 3 && this.dissolveStage === 1) {
      const comp = COMPOUNDS[this.activeWord] || COMPOUNDS['組織'];
      const s1Mon = MONUMENTS[comp.primaryKanji] || MONUMENTS['織'];
      const s1Dna = RADICAL_DNA[s1Mon.radical];
      this.stage1GL.render({
        time: t,
        pointerX: this.anim.smoothPx,
        pointerY: this.anim.smoothPy,
        radOffsetX: 0,
        radOffsetY: 0,
        pull: this.stage1Solved ? 0.0 : 0.8,
        beam: 0.7,
        sealed: this.stage1Solved ? 0.85 : 0.1,
        radAccent: s1Dna.rgb,
        hideRadical: !this.stage1Solved,
      });
    }

    // 4) Step & Render Verlet Crimson Silk Physics Overlay
    this.silkCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    const silkAlpha = this._updateSilkAnchors();
    if (silkAlpha > 0.01) {
      this.silk.step(dt * 60, t);
      this.silk.render(this.silkCtx, silkAlpha);
    }

    requestAnimationFrame((next) => this._loop(next));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__BUNKI_SHIN__ = new ShinApp();
});
