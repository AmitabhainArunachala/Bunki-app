// BUNKI · 境 (SAKAI) — 5-Layer Live Kanji Frontier & Spring-Physics Architecture Engine
// Real 8-family / 41-kanji corpus · Procedural batch-r5 SVG materiality · 60fps damped spring unravel
// Read-only live Bunki record bridge · Real paired ElevenLabs voice · Inline live Romaji->Hiragana recall

import {
  FAMILIES,
  FAMILY_BY_ID,
  KANJI_BY_CHAR,
  COMPOUND_BY_WORD,
  RADICAL_STYLES,
  RADICAL_BRIDGES
} from '../data/universe-families.mjs';
import { KnowledgeGraph } from './knowledge-graph.mjs';
import { probeLiveLearnerRecord } from './live-srs-bridge.mjs';
import { LiveVoiceBridge } from './live-voice-bridge.mjs';
import {
  ensureMaterialDefs,
  createMonolithSvg,
  createSpineBeaconSvg,
  renderSpineGroup,
  renderRadicalGroup,
  renderCavityGroup
} from './material-glyph.mjs';
import { romajiToHiragana, normalizeReadingAnswer } from './romaji-kana.mjs';

const SVG_NS = 'http://www.w3.org/2000/svg';

// Wrap inline kanji runs inside English editorial labels at >= 18px Mincho legibility
function wrapKanji(text) {
  return String(text ?? '')
    .replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
    .replace(/([\u4e00-\u9faf]+)/g, '<span class="k-glyph">$1</span>');
}

// Spring physics constants for direct glyph unraveling
const SPRING_STIFFNESS = 0.14;
const SPRING_DAMPING = 0.72;

class SakaiApp {
  constructor() {
    ensureMaterialDefs();

    this.graph = new KnowledgeGraph();
    this.voice = new LiveVoiceBridge();

    // Spatial depth: 0 = Atlas, 1 = Reading, 2 = Avenue, 3 = Unravel, 4 = Recall
    this.depth = 1;
    this.activeFamilyId = 'shoku';
    this.sentenceIdx = 0;
    this.focusedWord = '組織';
    this.activeKanji = '織';

    // Atlas state
    this.hoveredBridgeRadical = null;

    // Avenue state
    this.hoveredKanji = null;

    // Depth 3 Unravel 60fps damped spring state
    this.unravelPos = 0;      // 0..1 live spring position
    this.unravelVel = 0;      // spring velocity
    this.unravelTarget = 0;   // spring rest target
    this.unravelDragging = false;
    this.unravelLocked = false;
    this.isPlayingStrokes = false;
    this.strokeTimers = [];

    // Depth 4 Recall state (Step 1 Build -> Step 2 Plain Print)
    this.recallChallenge = null;
    this.recallPhase = 'build'; // 'build' | 'print' | 'done'
    this.recallStep1Done = false;
    this.recallStep2Done = false;

    // Ambient rain + canvas animation
    this.raindrops = [];
    this.ripples = [];

    this._cacheDom();
    this._bindEvents();
    this._initCanvases();

    this.graph.subscribe((_state, event) => this._onGraphChange(event));
    this.voice.onChange(({ paired, speaking }) => {
      this.voiceCueBtn.classList.toggle('is-hidden', !paired);
      this.voiceCueBtn.classList.toggle('is-speaking', speaking);
    });

    this._syncPresetButtons();
    this._applyInitialRoute();
    this._renderAll();
    this._startAnimationLoop();
    this._bootLiveBridges();
  }

  _applyInitialRoute() {
    const hash = (window.location.hash || '').replace(/^#/, '').toLowerCase();
    const map = { atlas: 0, reading: 1, avenue: 2, unravel: 3, recall: 4 };
    if (Object.hasOwn(map, hash)) {
      this.depth = map[hash];
    }
    this.goToDepth(this.depth, { silent: true });
  }

  async _bootLiveBridges() {
    // 1. Strictly read-only live Bunki learner record probe (zero DB creation!)
    try {
      const rec = await probeLiveLearnerRecord();
      if (rec?.available) {
        this.graph.setLiveRecord(rec);
        this.presetRecordBtn.classList.remove('is-hidden');
        this.presetRecordBtn.title = `Read-only live progress from ${rec.sourceLabel} (${rec.stats.knownWords} matched known words)`;
      }
    } catch {
      /* read-only probe is strictly best-effort */
    }

    // 2. Real paired voice bridge (100% silent & zero network when unpaired)
    try {
      const paired = await this.voice.init();
      if (paired) this._prefetchActiveFamilyVoice();
    } catch {
      /* silent fallback */
    }
  }

  _prefetchActiveFamilyVoice() {
    if (!this.voice.paired) return;
    const fam = this.getActiveFamily();
    const items = [];
    for (const s of fam.sentences) {
      const full = s.segments.map((seg) => (seg.br ? '' : (seg.word || seg.text))).join('');
      items.push({ text: full, kind: 'sentence' });
    }
    for (const w of fam.compounds.slice(0, 8)) {
      items.push({ text: w, kind: 'word' });
    }
    this.voice.prefetchFamily(items);
  }

  _speakCurrentContext() {
    if (!this.voice.paired) return;
    const fam = this.getActiveFamily();
    if (this.depth === 1) {
      const s = fam.sentences[this.sentenceIdx] || fam.sentences[0];
      const text = s.segments.map((seg) => (seg.br ? '' : (seg.word || seg.text))).join('');
      void this.voice.speak(text, 'sentence');
    } else if (this.depth === 4 && this.recallChallenge) {
      void this.voice.speak(this.recallChallenge.word, 'word');
    } else if (this.depth === 3) {
      const k = KANJI_BY_CHAR[this.activeKanji];
      const w = k?.words?.[0] || this.activeKanji;
      void this.voice.speak(w, 'word');
    } else {
      const w = this.focusedWord || fam.compounds[0];
      void this.voice.speak(w, 'word');
    }
  }

  getActiveFamily() {
    return FAMILY_BY_ID[this.activeFamilyId] || FAMILIES[0];
  }

  _cacheDom() {
    this.layers = Array.from(document.querySelectorAll('[data-depth-layer]'));
    this.crumbs = Array.from(document.querySelectorAll('[data-nav-depth]'));
    this.crumbKanjiLabel = document.getElementById('crumb-kanji-label');
    this.presetBtns = Array.from(document.querySelectorAll('[data-preset]'));
    this.presetRecordBtn = document.getElementById('btn-preset-record');
    this.voiceCueBtn = document.getElementById('btn-voice-speak');
    this.artPlates = Array.from(document.querySelectorAll('.art-plate'));
    this.ambientCanvas = document.getElementById('ambient-canvas');

    // Depth 0: Atlas
    this.atlasWhisper = document.getElementById('atlas-whisper');
    this.atlasBridgeLegend = document.getElementById('atlas-bridge-legend');
    this.atlasField = document.getElementById('atlas-field');
    this.atlasCanvas = document.getElementById('atlas-canvas');
    this.atlasStations = document.getElementById('atlas-stations');
    this.atlasTelemetry = document.getElementById('atlas-telemetry');
    this.atlasActiveSpine = document.getElementById('atlas-active-spine');

    // Depth 1: Reading
    this.proseFamilyStrip = document.getElementById('prose-family-strip');
    this.sentenceSelector = document.getElementById('sentence-selector');
    this.proseJapanese = document.getElementById('prose-japanese');
    this.proseEnglish = document.getElementById('prose-english');
    this.proseGlossContent = document.getElementById('prose-gloss-content');
    this.proseTelemetry = document.getElementById('prose-telemetry');
    this.proseFrontierCue = document.getElementById('prose-frontier-cue');
    this.proseDiveSpine = document.getElementById('prose-dive-spine');

    // Depth 2: Avenue
    this.proseEcho = document.getElementById('prose-echo');
    this.avenueFamilyStrip = document.getElementById('avenue-family-strip');
    this.frontierWhisper = document.getElementById('frontier-whisper');
    this.avenueSkyfield = document.getElementById('avenue-skyfield');
    this.avenueCanvas = document.getElementById('avenue-canvas');
    this.avenueBeamCaption = document.getElementById('avenue-beam-caption');
    this.avenueEdgesLayer = document.getElementById('avenue-edges-layer');
    this.avenueMonoliths = document.getElementById('avenue-monoliths');
    this.frontierTelemetry = document.getElementById('frontier-telemetry');

    // Depth 3: Unravel
    this.sculptureVessel = document.getElementById('sculpture-vessel');
    this.cavityGuide = document.getElementById('cavity-guide');
    this.guideOpenText = document.getElementById('guide-open-text');
    this.guideReturnText = document.getElementById('guide-return-text');
    this.archCavityGroup = document.getElementById('arch-cavity-group');
    this.archTensionGroup = document.getElementById('arch-tension-group');
    this.archSpineGroup = document.getElementById('arch-spine-group');
    this.archRadicalGroup = document.getElementById('arch-radical-group');
    this.unravelHint = document.getElementById('unravel-hint');
    this.btnToggleHold = document.getElementById('btn-toggle-hold');
    this.btnToggleHoldLabel = document.getElementById('btn-toggle-hold-label');
    this.btnPlayStrokes = document.getElementById('btn-play-strokes');
    this.btnPlayStrokesLabel = document.getElementById('btn-play-strokes-label');
    this.siblingRail = document.getElementById('sibling-rail');
    this.archKanjiTitle = document.getElementById('arch-kanji-title');
    this.archOnyomi = document.getElementById('arch-onyomi');
    this.archKunyomi = document.getElementById('arch-kunyomi');
    this.archStatusPill = document.getElementById('arch-status-pill');
    this.archMeaning = document.getElementById('arch-meaning');
    this.archAnatomy = document.getElementById('arch-anatomy');
    this.archCelImg = document.getElementById('arch-cel-img');
    this.archAnchor = document.getElementById('arch-anchor');
    this.archCompoundsCount = document.getElementById('arch-compounds-count');
    this.archCompoundsGrid = document.getElementById('arch-compounds-grid');
    this.btnArchForgeLabel = document.getElementById('btn-arch-forge-label');
    this.btnArchToggleSeal = document.getElementById('btn-arch-toggle-seal');

    // Depth 4: Recall
    this.forgeStreak = document.getElementById('forge-streak');
    this.forgeTerritory = document.getElementById('forge-territory');
    this.forgeEdges = document.getElementById('forge-edges');
    this.phaseStepBuild = document.getElementById('phase-step-build');
    this.phaseStepPrint = document.getElementById('phase-step-print');
    this.forgeBuildPanel = document.getElementById('forge-build-panel');
    this.forgePrintPanel = document.getElementById('forge-print-panel');
    this.forgeTag = document.getElementById('forge-tag');
    this.forgeWordPrompt = document.getElementById('forge-word-prompt');
    this.forgeReading = document.getElementById('forge-reading');
    this.forgeMeaning = document.getElementById('forge-meaning');
    this.forgeChamber = document.getElementById('forge-chamber');
    this.forgeCavityGroup = document.getElementById('forge-cavity-group');
    this.forgeCavityQ = document.getElementById('forge-cavity-q');
    this.forgeSpineGroup = document.getElementById('forge-spine-group');
    this.forgeRadicalGroup = document.getElementById('forge-radical-group');
    this.radicalVessels = document.getElementById('radical-vessels');

    this.printSentence = document.getElementById('print-sentence');
    this.printTargetWord = document.getElementById('print-target-word');
    this.printMeaning = document.getElementById('print-meaning');
    this.recallKanaForm = document.getElementById('recall-kana-form');
    this.recallKanaInput = document.getElementById('recall-kana-input');
    this.printReadingChips = document.getElementById('print-reading-chips');

    this.forgeFeedback = document.getElementById('forge-feedback');
    this.feedbackHeadline = document.getElementById('feedback-headline');
    this.feedbackSub = document.getElementById('feedback-sub');
    this.btnToPlainPrint = document.getElementById('btn-to-plain-print');
    this.btnForgeNext = document.getElementById('btn-forge-next');
  }

  _bindEvents() {
    document.getElementById('brand-home').addEventListener('click', () => this.goToDepth(1));

    this.crumbs.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = Number(btn.dataset.navDepth);
        if (target === 4) this.enterRecall(this.activeKanji);
        else this.goToDepth(target);
      });
    });

    this.presetBtns.forEach((btn) => {
      btn.addEventListener('click', () => this.graph.applyPreset(btn.dataset.preset));
    });

    document.getElementById('btn-reset-graph').addEventListener('click', () => this.graph.reset());
    this.voiceCueBtn.addEventListener('click', () => this._speakCurrentContext());

    // Atlas actions
    document.getElementById('btn-atlas-reading').addEventListener('click', () => this.goToDepth(1));
    document.getElementById('btn-atlas-enter-active').addEventListener('click', () => this.goToDepth(2));

    // Reading actions
    document.getElementById('btn-prose-atlas').addEventListener('click', () => this.goToDepth(0));
    document.getElementById('btn-enter-frontier').addEventListener('click', () => this.goToDepth(2));

    // Avenue actions
    document.getElementById('btn-avenue-atlas').addEventListener('click', () => this.goToDepth(0));
    document.getElementById('btn-zoom-prose').addEventListener('click', () => this.goToDepth(1));
    document.getElementById('btn-launch-forge').addEventListener('click', () => this.enterRecall(null));

    // Unravel actions + direct spring-physics drag
    this._bindSculptureSpringDrag();
    this.btnToggleHold.addEventListener('click', () => this._toggleUnravelHold());
    this.btnPlayStrokes.addEventListener('click', () => this.playStrokeTrace());

    document.getElementById('btn-arch-forge').addEventListener('click', () => {
      const k = KANJI_BY_CHAR[this.activeKanji];
      const focus = k?.companion ? this.getActiveFamily().members[0] : this.activeKanji;
      this.enterRecall(focus);
    });

    this.btnArchToggleSeal.addEventListener('click', () => {
      const status = this.graph.getKanjiStatus(this.activeKanji);
      if (status === 'known') this.graph.reopenEdge(this.activeKanji);
      else this.graph.resolveEdge(this.activeKanji);
    });

    document.getElementById('btn-arch-back').addEventListener('click', () => this.goToDepth(2));

    // Recall Step 1 & Step 2 events
    this.btnToPlainPrint.addEventListener('click', () => this._enterPlainPrintStep());
    this.btnForgeNext.addEventListener('click', () => this._loadNextRecallChallenge());
    document.getElementById('btn-forge-to-field').addEventListener('click', () => this.goToDepth(2));
    document.getElementById('btn-forge-to-prose').addEventListener('click', () => this.goToDepth(1));

    // Live inline Romaji -> Hiragana conversion as the learner types!
    this.recallKanaInput.addEventListener('input', (e) => {
      if (e.isComposing) return; // Respect active native Japanese IME composition
      const el = this.recallKanaInput;
      const converted = romajiToHiragana(el.value, { finalize: false });
      if (converted !== el.value) {
        const end = converted.length;
        el.value = converted;
        try { el.setSelectionRange(end, end); } catch { /* ignore */ }
      }
    });

    this.recallKanaForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (this.recallPhase !== 'print' || this.recallStep2Done) return;
      const finalKana = romajiToHiragana(this.recallKanaInput.value, { finalize: true });
      this.recallKanaInput.value = finalKana;
      this._submitPlainPrintReading(finalKana);
    });

    // Full Keyboard-First TRON Flow
    window.addEventListener('keydown', (e) => {
      const inInput = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');

      if (e.key === 'Escape') {
        if (inInput) { e.target.blur(); return; }
        if (this.depth > 0) {
          e.preventDefault();
          this.goToDepth(this.depth - 1);
        }
        return;
      }

      if (inInput) return;

      if (e.key === 'v' || e.key === 'V') {
        if (this.voice.paired) {
          e.preventDefault();
          this._speakCurrentContext();
        }
        return;
      }

      if (e.key === 'ArrowUp' && this.depth > 0) {
        e.preventDefault();
        this.goToDepth(this.depth - 1);
        return;
      }
      if (e.key === 'ArrowDown' && this.depth < 4) {
        e.preventDefault();
        if (this.depth === 3) this.enterRecall(this.activeKanji);
        else this.goToDepth(this.depth + 1);
        return;
      }

      if (this.depth === 0) {
        const fIdx = FAMILIES.findIndex((f) => f.id === this.activeFamilyId);
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          this.selectFamily(FAMILIES[(fIdx + 1) % FAMILIES.length].id);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          this.selectFamily(FAMILIES[(fIdx - 1 + FAMILIES.length) % FAMILIES.length].id);
        } else if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          this.goToDepth(2);
        }
      } else if (this.depth === 1) {
        if (e.key === ' ') {
          e.preventDefault();
          this.goToDepth(2);
        } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          const fIdx = FAMILIES.findIndex((f) => f.id === this.activeFamilyId);
          const dir = e.key === 'ArrowRight' ? 1 : -1;
          this.selectFamily(FAMILIES[(fIdx + dir + FAMILIES.length) % FAMILIES.length].id);
        }
      } else if (this.depth === 2) {
        const fam = this.getActiveFamily();
        const idx = fam.members.indexOf(this.activeKanji);
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          this.selectKanji(fam.members[(idx + 1) % fam.members.length]);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          this.selectKanji(fam.members[(idx - 1 + fam.members.length) % fam.members.length]);
        } else if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          this.goToDepth(3);
        }
      } else if (this.depth === 3) {
        const fam = this.getActiveFamily();
        const idx = fam.members.indexOf(this.activeKanji);
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          this.selectKanji(fam.members[(idx + 1) % fam.members.length]);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          this.selectKanji(fam.members[(idx - 1 + fam.members.length) % fam.members.length]);
        } else if (e.key === ' ') {
          e.preventDefault();
          this._toggleUnravelHold();
        }
      } else if (this.depth === 4) {
        if (this.recallPhase === 'build' && !this.recallStep1Done) {
          const idx = Number(e.key) - 1;
          const btns = this.radicalVessels.querySelectorAll('[data-radical-choice]');
          if (idx >= 0 && idx < btns.length) {
            e.preventDefault();
            this._submitBuildChoice(btns[idx].dataset.radicalChoice);
          }
        } else if (this.recallPhase === 'build' && this.recallStep1Done && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          this._enterPlainPrintStep();
        } else if (this.recallPhase === 'done' && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          this._loadNextRecallChallenge();
        }
      }
    });

    window.addEventListener('resize', () => {
      this._resizeCanvases();
    });
  }

  _bindSculptureSpringDrag() {
    let startX = 0;
    let startY = 0;
    let startPos = 0;
    let pointerId = null;

    this.sculptureVessel.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      this.unravelDragging = true;
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      startPos = this.unravelPos;
      this.sculptureVessel.classList.add('is-dragging');
      try { this.sculptureVessel.setPointerCapture(pointerId); } catch { /* ignore */ }
    });

    this.sculptureVessel.addEventListener('pointermove', (e) => {
      if (!this.unravelDragging) return;
      const k = KANJI_BY_CHAR[this.activeKanji];
      const vec = k.vector;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      // Project pointer delta onto the kanji's true structural separation axis!
      const len = Math.hypot(vec.dx, vec.dy) || 1;
      const ux = vec.dx / len;
      const uy = vec.dy / len;
      let proj = dx * ux + dy * uy;

      // Forgiving outward fallback: if pulling horizontally left on any radical, still respond cleanly
      if (proj < 0 && Math.abs(ux) < 0.25 && dx < -12) {
        proj = -dx * 0.65;
      }

      const next = Math.max(0, Math.min(1.12, startPos + proj / 128));
      this.unravelTarget = next;
      this.unravelPos = next;
      this.unravelVel = 0;
      this._applyUnravelTransform();
    });

    const endDrag = (e) => {
      if (!this.unravelDragging) return;
      this.unravelDragging = false;
      this.sculptureVessel.classList.remove('is-dragging');
      if (pointerId !== null && this.sculptureVessel.hasPointerCapture?.(pointerId)) {
        try { this.sculptureVessel.releasePointerCapture(pointerId); } catch { /* ignore */ }
      }
      pointerId = null;
      // Release returns home with 60fps damped spring physics unless explicitly locked!
      this.unravelTarget = this.unravelLocked ? 0.88 : 0;
    };

    this.sculptureVessel.addEventListener('pointerup', endDrag);
    this.sculptureVessel.addEventListener('pointercancel', endDrag);

    // Double-click toggles locked unravel inspection
    this.sculptureVessel.addEventListener('dblclick', (e) => {
      if (e.target.closest('button')) return;
      this._toggleUnravelHold();
    });
  }

  _toggleUnravelHold() {
    this.unravelLocked = !this.unravelLocked;
    this.unravelTarget = this.unravelLocked ? 1.05 : 0;
    this.btnToggleHoldLabel.textContent = this.unravelLocked ? 'Seat Radical' : 'Hold Open';
    this.guideReturnText.textContent = this.unravelLocked ? 'Space to return home' : 'let go and it returns';
  }

  // =========================================================
  // FAMILY, KANJI & DEPTH NAVIGATION
  // =========================================================
  selectFamily(familyId, { targetKanji = null } = {}) {
    if (!FAMILY_BY_ID[familyId]) return;
    const fam = FAMILY_BY_ID[familyId];
    this.activeFamilyId = fam.id;
    this.sentenceIdx = 0;

    // Pick iconic first kanji in family (e.g. 織 for 戠)
    const defaultKanji = fam.id === 'shoku' ? '織' : fam.members[0];
    this.activeKanji = (targetKanji && fam.members.includes(targetKanji)) ? targetKanji : defaultKanji;
    this.crumbKanjiLabel.textContent = this.activeKanji;

    const firstWord = fam.sentences[0]?.segments.find((s) => s.word)?.word || fam.compounds[0];
    this.focusedWord = firstWord;

    this.unravelLocked = false;
    this.unravelTarget = 0;
    this.unravelPos = 0;
    this.unravelVel = 0;
    this.btnToggleHoldLabel.textContent = 'Hold Open';

    this._prefetchActiveFamilyVoice();
    this._renderAll();
    if (this.depth === 4) this._loadNextRecallChallenge(this.activeKanji);
  }

  selectKanji(char) {
    const k = KANJI_BY_CHAR[char];
    if (!k) return;
    if (k.familyId !== this.activeFamilyId) {
      this.selectFamily(k.familyId, { targetKanji: char });
      return;
    }
    this._stopStrokeTrace();
    this.activeKanji = char;
    this.crumbKanjiLabel.textContent = char;
    this.unravelLocked = false;
    this.unravelTarget = 0;
    this.unravelPos = 0;
    this.unravelVel = 0;
    this.btnToggleHoldLabel.textContent = 'Hold Open';
    this._syncAtmosphere();
    this._renderDepth3();
  }

  goToDepth(targetDepth, { silent = false } = {}) {
    const prev = this.depth;
    this.depth = Math.max(0, Math.min(4, targetDepth));

    if (prev === 3 && this.depth !== 3) this._stopStrokeTrace();
    if (prev === 4 && this.depth !== 4) {
      document.body.classList.remove('plain-print-mode');
    }

    document.body.dataset.depth = String(this.depth);

    this.layers.forEach((layer) => {
      const d = Number(layer.dataset.depthLayer);
      layer.classList.toggle('is-active', d === this.depth);
      layer.classList.toggle('is-shallower', d < this.depth);
      layer.classList.toggle('is-deeper', d > this.depth);
      if (d === this.depth) layer.scrollTop = 0;
    });

    this.crumbs.forEach((c) => {
      c.classList.toggle('is-active', Number(c.dataset.navDepth) === this.depth);
    });

    this._syncAtmosphere();

    if (!silent) {
      if (this.depth === 0) {
        this._renderDepth0();
        this._resizeCanvases();
      } else if (this.depth === 1) {
        this._renderDepth1();
      } else if (this.depth === 2) {
        this._setAvenueHover(null);
        this._renderDepth2();
        this._resizeCanvases();
      } else if (this.depth === 3) {
        this._renderDepth3();
      } else if (this.depth === 4 && !this.recallChallenge) {
        this._loadNextRecallChallenge(this.activeKanji);
      }
    }
  }

  _syncAtmosphere() {
    const fam = this.getActiveFamily();
    document.body.dataset.beam = fam.beam ? 'true' : 'false';

    let artKey = 'towers';
    let rad = '糸';

    if (this.depth === 0) {
      artKey = 'avenue';
      rad = '糸';
    } else if (this.depth === 1) {
      artKey = 'towers';
      const comp = COMPOUND_BY_WORD[this.focusedWord];
      if (comp) rad = comp.radical || '糸';
    } else if (this.depth === 2) {
      artKey = 'avenue';
      rad = KANJI_BY_CHAR[this.activeKanji]?.radical || '糸';
    } else if (this.depth === 3) {
      const k = KANJI_BY_CHAR[this.activeKanji];
      rad = k?.radical || '糸';
      if (rad === '糸') artKey = 'unravel';
      else if (rad === '言') artKey = 'gen';
      else if (rad === '耳') artKey = 'mimi';
      else artKey = 'avenue';
    } else if (this.depth === 4) {
      artKey = 'unravel';
      rad = KANJI_BY_CHAR[this.recallChallenge?.primaryKanji || this.activeKanji]?.radical || '糸';
    }

    document.body.dataset.radical = rad;
    this.artPlates.forEach((plate) => {
      plate.classList.toggle('is-active', plate.dataset.art === artKey);
    });
  }

  _syncPresetButtons() {
    const active = this.graph.state.presetId;
    this.presetBtns.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.preset === active);
    });
  }

  _onGraphChange(event) {
    this._syncPresetButtons();
    this._renderDepth0();
    this._renderDepth1();
    this._renderDepth2();
    this._renderDepth3();
    this._renderRecallTelemetry();

    if (event.type === 'preset') {
      this._triggerRipple(0.5, 0.45, '#4ce8ff');
      if (this.depth === 4) this._loadNextRecallChallenge(this.activeKanji);
    } else if (event.type === 'resolve') {
      this._triggerRipple(0.5, 0.46, '#edc36c');
    }
  }

  _renderAll() {
    this._syncAtmosphere();
    this._renderDepth0();
    this._renderDepth1();
    this._renderDepth2();
    this._renderDepth3();
    this._renderRecallTelemetry();
  }

  _renderFamilyStrip(container) {
    container.innerHTML = '';
    for (const fam of FAMILIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `fam-pill${fam.id === this.activeFamilyId ? ' is-active' : ''}${!fam.beam ? ' is-dark' : ''}`;
      btn.dataset.familyId = fam.id;
      btn.innerHTML = `
        <span class="fam-pill-kanji">${fam.spine}</span>
        <span class="fam-pill-read">${fam.beam ? fam.readings[0] : 'dark'}</span>
      `;
      btn.addEventListener('click', () => this.selectFamily(fam.id));
      container.appendChild(btn);
    }
  }

  _renderTelemetryHtml(t, scopeLabel = 'Territory') {
    return `
      <span class="tel-item">
        <span class="tel-label">${wrapKanji(scopeLabel)}</span>
        <span class="tel-val is-gold">${t.territoryPct}%</span>
        <span class="tel-bar"><span class="tel-bar-fill" style="width:${t.territoryPct}%"></span></span>
      </span>
      <span class="tel-item">
        <span class="tel-label">Known Words</span>
        <span class="tel-val">${t.knownCompounds}/${t.totalCompounds}</span>
      </span>
      <span class="tel-item">
        <span class="tel-label">Kanji</span>
        <span class="tel-val">${t.sealedKanji}/${t.totalKanji}</span>
      </span>
      <span class="tel-item">
        <span class="tel-label">Open Edges</span>
        <span class="tel-val ${t.activeEdges > 0 ? 'is-edge' : 'is-gold'}">${t.activeEdges}</span>
      </span>
    `;
  }

  // =========================================================
  // DEPTH 0: 宙 ATLAS (8-FAMILY MACRO STAR-CITY MAP)
  // =========================================================
  _renderDepth0() {
    // Bridge legend chips
    this.atlasBridgeLegend.innerHTML = '';
    for (const bridge of RADICAL_BRIDGES) {
      const style = RADICAL_STYLES[bridge.radical] || RADICAL_STYLES['糸'];
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `bridge-chip${this.hoveredBridgeRadical === bridge.radical ? ' is-active' : ''}`;
      chip.style.setProperty('--bridge-color', style.accent);
      chip.innerHTML = `
        <span class="bridge-dot"></span>
        <span class="bridge-kanji">${bridge.radical}</span>
        <span>${style.name}</span>
      `;
      chip.addEventListener('mouseenter', () => this._setBridgeHighlight(bridge.radical));
      chip.addEventListener('mouseleave', () => this._setBridgeHighlight(null));
      chip.addEventListener('click', () => {
        const next = this.hoveredBridgeRadical === bridge.radical ? null : bridge.radical;
        this._setBridgeHighlight(next);
      });
      this.atlasBridgeLegend.appendChild(chip);
    }

    // 8 Family Stations with real procedural KanjiVG spine monoliths
    this.atlasStations.innerHTML = '';
    const r = 46;
    const circ = 2 * Math.PI * r;

    for (const fam of FAMILIES) {
      const tel = this.graph.getFamilyTelemetry(fam.id);
      const sealed = tel.territoryPct >= 85;
      const offset = circ * (1 - tel.territoryPct / 100);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `atlas-station${!fam.beam ? ' is-dark' : ''}${fam.id === this.activeFamilyId ? ' is-active-fam' : ''}`;
      btn.dataset.atlasFamily = fam.id;
      btn.style.left = `${fam.atlasPos.x}%`;
      btn.style.top = `${fam.atlasPos.y}%`;

      const orb = document.createElement('div');
      orb.className = 'atlas-orb';

      const ringSvg = document.createElementNS(SVG_NS, 'svg');
      ringSvg.setAttribute('class', 'atlas-ring-svg');
      ringSvg.setAttribute('viewBox', '0 0 108 108');
      ringSvg.innerHTML = `
        <circle class="atlas-ring-track" cx="54" cy="54" r="${r}"></circle>
        <circle class="atlas-ring-fill" cx="54" cy="54" r="${r}" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"></circle>
      `;

      const spineSvg = createSpineBeaconSvg(fam, { sealed });
      orb.append(ringSvg, spineSvg);

      const meta = document.createElement('div');
      meta.className = 'atlas-station-meta';
      meta.innerHTML = `
        <span class="atlas-station-reads">${fam.beam ? fam.readings.join(' · ') : 'no sound beam'}</span>
        <span class="atlas-station-sub">${fam.members.length} kanji · <span class="atlas-station-pct">${tel.territoryPct}%</span></span>
      `;

      btn.append(orb, meta);

      btn.addEventListener('mouseenter', () => {
        this.atlasWhisper.innerHTML = wrapKanji(
          fam.beam
            ? `${fam.spine} Avenue (${fam.readings.join(' · ')}) — ${fam.subtitle}${fam.bendNote ? ` · ${fam.bendNote}` : ''}`
            : `${fam.spine} Family — ${fam.bendNote} (${fam.readings.join(' · ')})`,
        );
      });
      btn.addEventListener('mouseleave', () => {
        this.atlasWhisper.textContent = 'Eight families · 41 real kanji · select any station to enter its avenue, or hover a radical bridge';
      });
      btn.addEventListener('click', () => {
        this.selectFamily(fam.id);
        this.goToDepth(2);
      });

      this.atlasStations.appendChild(btn);
    }

    const activeFam = this.getActiveFamily();
    this.atlasActiveSpine.textContent = activeFam.spine;
    this.atlasTelemetry.innerHTML = this._renderTelemetryHtml(this.graph.getGlobalTelemetry(), 'Atlas');
  }

  _setBridgeHighlight(rad) {
    this.hoveredBridgeRadical = rad;
    this.atlasBridgeLegend.querySelectorAll('.bridge-chip').forEach((el, idx) => {
      el.classList.toggle('is-active', RADICAL_BRIDGES[idx].radical === rad);
    });
    const activeBridge = RADICAL_BRIDGES.find((b) => b.radical === rad);
    this.atlasStations.querySelectorAll('.atlas-station').forEach((st) => {
      if (!activeBridge) st.classList.remove('is-dimmed');
      else st.classList.toggle('is-dimmed', !activeBridge.families.includes(st.dataset.atlasFamily));
    });
    if (activeBridge) {
      this.atlasWhisper.innerHTML = wrapKanji(
        `${activeBridge.label} bridges ${activeBridge.kanji.join(' · ')} across ${activeBridge.families.length} families`,
      );
    } else {
      this.atlasWhisper.textContent = 'Eight families · 41 real kanji · select any station to enter its avenue, or hover a radical bridge';
    }
  }

  // =========================================================
  // DEPTH 1: 文 READING (CALM READING PLANE)
  // =========================================================
  _renderDepth1() {
    const fam = this.getActiveFamily();
    this._renderFamilyStrip(this.proseFamilyStrip);

    const sentences = fam.sentences;
    if (this.sentenceIdx >= sentences.length) this.sentenceIdx = 0;
    const sentence = sentences[this.sentenceIdx];

    this.sentenceSelector.innerHTML = '';
    sentences.forEach((s, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `chapter-pill${idx === this.sentenceIdx ? ' is-active' : ''}`;
      btn.innerHTML = `<span class="chapter-num">${s.numeral}</span><span class="chapter-title">${s.title}</span>`;
      btn.addEventListener('click', () => {
        this.sentenceIdx = idx;
        this.focusedWord = s.segments.find((seg) => seg.word)?.word || fam.compounds[0];
        this._renderDepth1();
        this._syncAtmosphere();
      });
      this.sentenceSelector.appendChild(btn);
    });

    const sentenceWords = sentence.segments.filter((s) => s.word).map((s) => s.word);
    if (!sentenceWords.includes(this.focusedWord)) this.focusedWord = sentenceWords[0];

    this.proseJapanese.innerHTML = '';
    sentence.segments.forEach((seg) => {
      if (seg.br) {
        this.proseJapanese.appendChild(document.createElement('br'));
        return;
      }
      if (!seg.word) {
        this.proseJapanese.appendChild(document.createTextNode(seg.text));
        return;
      }
      const comp = COMPOUND_BY_WORD[seg.word];
      const status = this.graph.getCompoundStatus(seg.word);
      const radStyle = RADICAL_STYLES[comp.radical] || RADICAL_STYLES['糸'];

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `prose-word status-${status}${this.focusedWord === seg.word ? ' is-focused' : ''}`;
      btn.style.setProperty('--word-accent', radStyle.accent);
      btn.textContent = seg.word;
      btn.dataset.word = seg.word;

      btn.addEventListener('mouseenter', () => {
        this.focusedWord = seg.word;
        this._updateProseGloss();
        this._syncAtmosphere();
        this.proseJapanese.querySelectorAll('.prose-word').forEach((el) => {
          el.classList.toggle('is-focused', el.dataset.word === seg.word);
        });
      });

      btn.addEventListener('click', () => {
        this.focusedWord = seg.word;
        this.activeKanji = comp.primaryKanji;
        this.crumbKanjiLabel.textContent = this.activeKanji;
        this.goToDepth(2);
      });

      this.proseJapanese.appendChild(btn);
    });

    this.proseEnglish.textContent = sentence.english;
    this.proseEcho.textContent = sentence.segments.map((s) => (s.br ? '' : (s.word || s.text))).join('');
    this.proseDiveSpine.textContent = fam.spine;

    const tel = this.graph.getFamilyTelemetry(fam.id);
    this.proseFrontierCue.innerHTML = wrapKanji(
      tel.activeEdges > 0
        ? `${fam.title} · ${tel.activeEdges} active edge${tel.activeEdges > 1 ? 's' : ''} · click any highlighted word to enter its avenue`
        : `${fam.title} · territory calm · click any word to inspect its architecture`,
    );

    this._updateProseGloss();
    this.proseTelemetry.innerHTML = this._renderTelemetryHtml(tel, `${fam.spine} Avenue`);
  }

  _updateProseGloss() {
    const comp = COMPOUND_BY_WORD[this.focusedWord];
    if (!comp) return;
    const status = this.graph.getCompoundStatus(comp.word);
    const activeEdges = this.graph.getActiveEdgesForKanji(comp.primaryKanji);
    const unlockCount = this.graph.getUnlockableCompoundsForKanji(comp.primaryKanji).length;

    let badgeClass = 'gloss-badge';
    let badgeHtml = 'Uncharted';
    if (status === 'known') {
      badgeClass += ' is-known';
      badgeHtml = 'Known';
    } else if (activeEdges.length > 0) {
      badgeClass += ' is-frontier';
      badgeHtml = `Edge · <span class="k-glyph">${activeEdges[0].id}</span> · +${Math.max(1, unlockCount)} words`;
    } else {
      badgeClass += ' is-frontier';
      badgeHtml = `+1 Frontier · <span class="k-glyph">${comp.primaryKanji}</span>`;
    }

    this.proseGlossContent.innerHTML = `
      <div class="gloss-word-block">
        <span class="gloss-kanji">${comp.word}</span>
        <span class="gloss-reading">${comp.reading}</span>
        <span class="gloss-meaning">${comp.meaning}</span>
      </div>
      <div class="gloss-edge-block">
        <span class="${badgeClass}">${badgeHtml}</span>
        <span class="gloss-cta-hint">Click or Space to enter →</span>
      </div>
    `;
  }

  // =========================================================
  // DEPTH 2: 境 AVENUE (UNBOXED COLOSSAL MONOLITHS + SOUND BEAM)
  // =========================================================
  _renderDepth2() {
    const fam = this.getActiveFamily();
    this._renderFamilyStrip(this.avenueFamilyStrip);

    // Beam caption — honest dark treatment for 毎 (ZERO cyan sound beam!)
    this.avenueBeamCaption.classList.toggle('is-dark', !fam.beam);
    if (fam.beam) {
      this.avenueBeamCaption.innerHTML = `
        <span class="beam-cap-kanji">${fam.spine}</span>
        <span class="beam-cap-copy">
          <span class="beam-cap-title">Shared Sound Beam</span>
          <span class="beam-cap-readings">${wrapKanji(`${fam.readings.join(' · ')}${fam.bendNote ? ` · ${fam.bendNote}` : ''}`)}</span>
        </span>
      `;
    } else {
      this.avenueBeamCaption.innerHTML = `
        <span class="beam-cap-kanji">${fam.spine}</span>
        <span class="beam-cap-copy">
          <span class="beam-cap-title">Different Readings</span>
          <span class="beam-cap-readings">${fam.readings.join(' · ')}</span>
        </span>
      `;
    }

    this._resetFrontierWhisper();

    // Confusion pair cues
    this.avenueEdgesLayer.innerHTML = '';
    for (const pair of fam.confusionPairs) {
      const active = this.graph.isEdgeActive(pair.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `c-edge-pill${active ? '' : ' is-calm'}`;
      btn.textContent = pair.id;
      btn.title = active ? `${pair.hint} Click to practice.` : `Calmed: ${pair.id}`;
      btn.addEventListener('mouseenter', () => {
        this.frontierWhisper.innerHTML = `<span class="k-glyph">${pair.id}</span> · ${pair.hint}`;
      });
      btn.addEventListener('mouseleave', () => this._resetFrontierWhisper());
      btn.addEventListener('click', () => this.enterRecall(pair.a));
      this.avenueEdgesLayer.appendChild(btn);
    }

    // Unboxed Colossal Standing Monoliths
    const count = fam.members.length;
    const monolithSize = count <= 4 ? 152 : count === 5 ? 136 : 124;
    this.avenueMonoliths.style.setProperty('--monolith-size', `${monolithSize}px`);
    this.avenueMonoliths.innerHTML = '';

    for (const ch of fam.members) {
      const k = KANJI_BY_CHAR[ch];
      const radStyle = RADICAL_STYLES[k.radical] || RADICAL_STYLES['糸'];
      const status = this.graph.getKanjiStatus(ch);

      const col = document.createElement('div');
      col.className = `monolith-column status-${status}${k.companion ? ' is-companion' : ''}`;
      col.dataset.kanjiCol = ch;

      // The monumental unboxed KanjiVG SVG sculpture (zero card border!)
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'avenue-monolith';
      btn.dataset.monolith = ch;
      btn.dataset.monolithChar = ch;
      btn.setAttribute('aria-label', `${ch} (${k.onyomi}) — ${k.meaning}. Click to unravel.`);

      const svg = createMonolithSvg(k, {
        darkFamily: !fam.beam,
        sealed: status === 'known',
        scale: 1
      });
      btn.appendChild(svg);

      const caption = document.createElement('div');
      caption.className = 'monolith-caption';
      caption.innerHTML = `
        <span class="monolith-read-row">
          <span class="monolith-status-dot" aria-hidden="true"></span>
          <span class="monolith-onyomi${k.ruleBend ? ' is-bend' : ''}">${k.onyomi}</span>
        </span>
        <span class="monolith-gloss">
          <span class="monolith-rad-char" style="color:${radStyle.accent}">${k.radical}</span>
          <span>${k.meaning}</span>
        </span>
        ${k.ruleBend ? `<span class="monolith-bend-note">bends → ${k.ruleBend}</span>` : (k.companion ? `<span class="monolith-bend-note">thread bridge</span>` : '')}
      `;

      btn.appendChild(caption);

      btn.addEventListener('mouseenter', () => this._setAvenueHover(ch));
      btn.addEventListener('mouseleave', () => this._setAvenueHover(null));
      btn.addEventListener('click', () => {
        this.selectKanji(ch);
        this.goToDepth(3);
      });

      col.appendChild(btn);

      // Everyday compounds anchored directly beneath the monolith
      const wordsWrap = document.createElement('div');
      wordsWrap.className = 'monolith-words';
      const words = this.graph.getCompoundsForKanji(ch).slice(0, 3);
      for (const comp of words) {
        const wStatus = this.graph.getCompoundStatus(comp.word);
        const wBtn = document.createElement('button');
        wBtn.type = 'button';
        wBtn.className = `avenue-word-pill status-${wStatus}`;
        wBtn.style.setProperty('--pill-accent', radStyle.accent);
        wBtn.innerHTML = `
          <span class="aw-kanji">${comp.word}</span>
          <span class="aw-read">${comp.reading}</span>
          <span class="aw-mark">${wStatus === 'known' ? '✓' : '+1'}</span>
        `;
        wBtn.addEventListener('mouseenter', () => {
          this._setAvenueHover(ch);
          this.frontierWhisper.innerHTML = `<span class="k-glyph">${comp.word}</span> (${comp.reading}) — ${comp.meaning}`;
        });
        wBtn.addEventListener('mouseleave', () => this._setAvenueHover(null));
        wBtn.addEventListener('click', () => {
          if (wStatus === 'known' || k.companion) {
            this.selectKanji(ch);
            this.goToDepth(3);
          } else {
            this.enterRecall(ch, comp.word);
          }
        });
        wordsWrap.appendChild(wBtn);
      }

      col.appendChild(wordsWrap);
      this.avenueMonoliths.appendChild(col);
    }

    this.frontierTelemetry.innerHTML = this._renderTelemetryHtml(
      this.graph.getFamilyTelemetry(fam.id),
      `${fam.spine} Avenue`
    );
  }

  _setAvenueHover(ch) {
    this.hoveredKanji = ch;
    this.avenueSkyfield.classList.toggle('has-hover', Boolean(ch));
    this.avenueMonoliths.querySelectorAll('.monolith-column').forEach((col) => {
      col.classList.toggle('is-dimmed', Boolean(ch) && col.dataset.kanjiCol !== ch);
    });
    if (ch) {
      const k = KANJI_BY_CHAR[ch];
      const rad = RADICAL_STYLES[k.radical];
      const unlockable = this.graph.getUnlockableCompoundsForKanji(ch).length;
      this.frontierWhisper.innerHTML = `<span class="k-glyph">${ch}</span> (${k.onyomi}) · <span class="k-glyph">${k.radical}</span> ${rad?.name || ''} + <span class="k-glyph">${k.spine}</span> · ${unlockable > 0 ? `${unlockable} everyday word${unlockable > 1 ? 's' : ''} ready to unlock` : 'all words known'} · click to unravel`;
    } else {
      this._resetFrontierWhisper();
    }
  }

  _resetFrontierWhisper() {
    const fam = this.getActiveFamily();
    if (!fam.beam) {
      this.frontierWhisper.innerHTML = wrapKanji(
        `${fam.spine} · Different readings (${fam.readings.join(' · ')}) — anchored by meaning and shape`,
      );
      return;
    }
    this.frontierWhisper.innerHTML = wrapKanji(
      `${fam.spine} · Luminous sound beam (${fam.readings.join(' · ')})${fam.bendNote ? ` · ${fam.bendNote}` : ''} — click any monolith to unravel`,
    );
  }

  // =========================================================
  // DEPTH 3: 核 UNRAVEL (SPRING-PHYSICS GLYPH DRAG)
  // =========================================================
  _renderDepth3() {
    const fam = this.getActiveFamily();
    const k = KANJI_BY_CHAR[this.activeKanji] || KANJI_BY_CHAR[fam.members[0]];
    const radStyle = RADICAL_STYLES[k.radical] || RADICAL_STYLES['糸'];
    const status = this.graph.getKanjiStatus(k.char);

    // Sibling rail across active family
    this.siblingRail.innerHTML = '';
    for (const ch of fam.members) {
      const m = KANJI_BY_CHAR[ch];
      const rName = RADICAL_STYLES[m.radical]?.name || m.radical;
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `sibling-pill${ch === k.char ? ' is-active' : ''}`;
      pill.innerHTML = `
        <span class="sibling-pill-kanji">${ch}</span>
        <span class="sibling-pill-tag">${rName}</span>
      `;
      pill.addEventListener('click', () => this.selectKanji(ch));
      this.siblingRail.appendChild(pill);
    }

    // Procedural batch-r5 KanjiVG layers: cyan cavity + riveted blue-steel spine + textured radical
    renderCavityGroup(this.archCavityGroup, k.strokes, k.radicalIndices, { scale: 1 });
    renderSpineGroup(this.archSpineGroup, k.strokes, k.spineIndices, {
      darkFamily: !fam.beam,
      sealed: status === 'known',
      scale: 1,
      includeWindows: true,
      tagStrokes: true
    });
    renderRadicalGroup(this.archRadicalGroup, k.strokes, k.radicalIndices, k.radical, {
      scale: 1,
      tagStrokes: true
    });

    this._applyUnravelTransform();

    this.unravelHint.textContent = `${k.vector.hint} · Space to hold · ← / → slide avenue`;
    this.btnPlayStrokesLabel.textContent = `Trace ${k.strokeCount} strokes`;

    this.archKanjiTitle.textContent = k.char;
    this.archOnyomi.textContent = k.onyomi + (k.ruleBend ? ` (bends from ${fam.readings[0]})` : '');
    this.archKunyomi.innerHTML = wrapKanji(
      k.kunyomi || (fam.beam ? `${fam.spine} sound family` : `${fam.spine} shape family`),
    );
    this.archMeaning.textContent = k.meaning;

    this.archStatusPill.textContent = status === 'known' ? 'Known' : 'Frontier';
    this.archStatusPill.className = `status-pill is-${status === 'known' ? 'known' : 'frontier'}`;

    this.archAnatomy.innerHTML = `
      <span class="anatomy-chip is-radical" style="--rad-chip-accent:${radStyle.accent}">
        <span class="anatomy-glyph" style="color:${radStyle.accent}">${k.radical}</span>
        <span>${radStyle.name} · ${k.radicalIndices.length} strokes</span>
      </span>
      <span class="anatomy-plus">+</span>
      <span class="anatomy-chip is-spine">
        <span class="anatomy-glyph">${k.spine}</span>
        <span>${fam.beam && !k.companion ? 'Sound spine' : 'Frame'} · ${k.spineIndices.length} strokes</span>
      </span>
    `;

    this.archCelImg.src = radStyle.art || './art/r5-avenue.jpg';
    this.archCelImg.alt = `${radStyle.name} world for ${k.char}`;
    this.archAnchor.innerHTML = `<span>${wrapKanji(k.anchor)}</span>`;

    const attached = this.graph.getCompoundsForKanji(k.char);
    const knownCount = attached.filter((c) => this.graph.getCompoundStatus(c.word) === 'known').length;
    this.archCompoundsCount.textContent = `${knownCount} / ${attached.length} known`;

    this.archCompoundsGrid.innerHTML = '';
    for (const comp of attached) {
      const cStatus = this.graph.getCompoundStatus(comp.word);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `arch-comp-chip status-${cStatus}`;
      chip.innerHTML = `
        <span class="arch-comp-top">
          <span class="arch-comp-word">${comp.word}</span>
          <span class="arch-comp-state">${cStatus === 'known' ? 'Known' : '+1'}</span>
        </span>
        <span class="arch-comp-reading">${comp.reading}</span>
        <span class="arch-comp-meaning">${comp.meaning}</span>
      `;
      chip.addEventListener('click', () => {
        if (!k.companion) this.enterRecall(k.char, comp.word);
        else this.enterRecall(fam.members[0]);
      });
      this.archCompoundsGrid.appendChild(chip);
    }

    this.btnArchForgeLabel.innerHTML = wrapKanji(
      k.companion ? `Practice ${fam.spine} Recall` : `Practice ${k.char} Recall`,
    );
    this.btnArchToggleSeal.textContent = status === 'known' ? 'Practice Again' : 'Mark Known';
  }

  _applyUnravelTransform() {
    const k = KANJI_BY_CHAR[this.activeKanji];
    if (!k) return;
    const p = Math.max(0, Math.min(1.15, this.unravelPos));
    const vec = k.vector;
    const radDx = vec.dx * p;
    const radDy = vec.dy * p;
    const spineDx = vec.spineDx * p;
    const spineDy = vec.spineDy * p;

    this.archRadicalGroup.setAttribute('transform', `translate(${radDx.toFixed(2)}, ${radDy.toFixed(2)})`);
    this.archSpineGroup.setAttribute('transform', `translate(${spineDx.toFixed(2)}, ${spineDy.toFixed(2)})`);
    this.archCavityGroup.setAttribute('transform', `translate(${spineDx.toFixed(2)}, ${spineDy.toFixed(2)})`);

    this.archCavityGroup.classList.toggle('is-open', p > 0.05);
    this.cavityGuide.classList.toggle('is-visible', p > 0.14);

    // Draw dynamic luminous elastic catenary fibers from real stroke anchors back to exact cavity seats!
    this.archTensionGroup.innerHTML = '';
    if (p > 0.06) {
      const style = RADICAL_STYLES[k.radical] || RADICAL_STYLES['糸'];
      const anchors = k.radicalBox?.anchors || [[30, 32], [30, 52], [30, 72]];
      anchors.forEach(([ax, ay], idx) => {
        const x1 = ax + radDx;
        const y1 = ay + radDy;
        const x2 = ax + spineDx;
        const y2 = ay + spineDy;
        const mx = (x1 + x2) * 0.5;
        const my = (y1 + y2) * 0.5 + (6 + (idx % 3) * 3.5) * p;

        const strand = document.createElementNS(SVG_NS, 'path');
        strand.setAttribute('d', `M${x1.toFixed(1)},${y1.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`);
        strand.setAttribute('class', 'tension-strand');
        strand.setAttribute('stroke', style.accent);
        strand.setAttribute('stroke-width', idx === 1 || idx === 2 ? '1.35' : '0.9');
        strand.setAttribute('opacity', String(Math.min(0.95, 0.38 + p * 0.55).toFixed(2)));
        this.archTensionGroup.appendChild(strand);

        // Secondary delicate luminous filament for braided sheen
        if (idx % 2 === 0) {
          const fine = document.createElementNS(SVG_NS, 'path');
          fine.setAttribute('d', `M${x1.toFixed(1)},${(y1 + 2).toFixed(1)} Q${mx.toFixed(1)},${(my + 3.2).toFixed(1)} ${x2.toFixed(1)},${(y2 + 1).toFixed(1)}`);
          fine.setAttribute('class', 'tension-strand');
          fine.setAttribute('stroke', style.accentSoft);
          fine.setAttribute('stroke-width', '0.65');
          fine.setAttribute('opacity', String(Math.min(0.72, 0.24 + p * 0.44).toFixed(2)));
          this.archTensionGroup.appendChild(fine);
        }
      });
    }
  }

  _stopStrokeTrace() {
    for (const id of this.strokeTimers) clearTimeout(id);
    this.strokeTimers = [];
    this.isPlayingStrokes = false;
    this.btnPlayStrokes.classList.remove('is-playing');
    document.querySelectorAll('#arch-svg .mg-stroke').forEach((p) => {
      p.classList.remove('is-dim', 'is-drawing');
      p.style.strokeDasharray = '';
      p.style.strokeDashoffset = '';
      p.style.transition = '';
    });
  }

  playStrokeTrace() {
    if (this.isPlayingStrokes) {
      this._stopStrokeTrace();
      return;
    }
    const k = KANJI_BY_CHAR[this.activeKanji];
    const allPaths = Array.from(document.querySelectorAll('#arch-svg path[data-kanji-stroke="true"]'))
      .sort((a, b) => Number(a.dataset.strokeIndex) - Number(b.dataset.strokeIndex));
    if (!allPaths.length) return;

    this.isPlayingStrokes = true;
    this.btnPlayStrokes.classList.add('is-playing');
    allPaths.forEach((p) => p.classList.add('is-dim'));

    const stepMs = 195;
    allPaths.forEach((path, idx) => {
      const t = setTimeout(() => {
        if (!this.isPlayingStrokes) return;
        const len = Math.max(12, path.getTotalLength());
        path.classList.remove('is-dim');
        path.classList.add('is-drawing');
        path.style.transition = 'none';
        path.style.strokeDasharray = `${len}`;
        path.style.strokeDashoffset = `${len}`;
        path.getBoundingClientRect();
        path.style.transition = `stroke-dashoffset ${stepMs * 0.84}ms ease-out`;
        path.style.strokeDashoffset = '0';
        this.unravelHint.textContent = `Stroke ${idx + 1} / ${k.strokeCount}`;

        const settle = setTimeout(() => path.classList.remove('is-drawing'), stepMs * 0.92);
        this.strokeTimers.push(settle);
      }, idx * stepMs + 30);
      this.strokeTimers.push(t);
    });

    const doneTimer = setTimeout(() => {
      this.isPlayingStrokes = false;
      this.btnPlayStrokes.classList.remove('is-playing');
      this.unravelHint.textContent = `${k.vector.hint} · Space to hold · ← / → slide avenue`;
    }, allPaths.length * stepMs + 240);
    this.strokeTimers.push(doneTimer);
  }

  // =========================================================
  // DEPTH 4: 鍛 RECALL (STEP 1 PLACE RADICAL -> STEP 2 PLAIN PRINT)
  // =========================================================
  enterRecall(focusKanji = null, specificWord = null) {
    document.body.classList.remove('plain-print-mode');
    this.goToDepth(4);
    this._loadNextRecallChallenge(focusKanji, specificWord);
  }

  _renderRecallTelemetry() {
    const fam = this.getActiveFamily();
    const tel = this.graph.getFamilyTelemetry(fam.id);
    this.forgeStreak.textContent = String(tel.streak);
    this.forgeTerritory.textContent = `${tel.territoryPct}%`;
    this.forgeEdges.textContent = String(tel.activeEdges);
  }

  _loadNextRecallChallenge(focusKanji = null, specificWord = null) {
    const fam = this.getActiveFamily();
    const queue = this.graph.getRecallQueue(fam.id, focusKanji, specificWord);
    const next = queue[0];
    if (!next) return;

    this.recallChallenge = next;
    this.recallPhase = 'build';
    this.recallStep1Done = false;
    this.recallStep2Done = false;
    this.activeKanji = next.primaryKanji;
    this.crumbKanjiLabel.textContent = this.activeKanji;

    document.body.classList.remove('plain-print-mode');
    this._syncAtmosphere();

    this.phaseStepBuild.className = 'phase-step is-active';
    this.phaseStepPrint.className = 'phase-step';
    this.forgeBuildPanel.classList.remove('is-hidden');
    this.forgePrintPanel.classList.add('is-hidden');
    this.btnToPlainPrint.classList.add('is-hidden');
    this.btnForgeNext.classList.add('is-hidden');
    this.forgeChamber.classList.remove('is-seated');

    const k = KANJI_BY_CHAR[next.primaryKanji];
    const chars = [...next.word];
    this.forgeWordPrompt.innerHTML = chars
      .map((c, idx) => (idx === next.slotIndex ? `<span class="forge-word-slot">＿</span>` : c))
      .join('');
    this.forgeReading.textContent = next.reading;
    this.forgeMeaning.textContent = next.meaning;
    this.forgeTag.textContent = 'Step 1 · Place the radical';

    // Render unboxed sculptural spine + glowing cyan KanjiVG cavity awaiting its radical!
    renderCavityGroup(this.forgeCavityGroup, k.strokes, k.radicalIndices, { scale: 1 });
    renderSpineGroup(this.forgeSpineGroup, k.strokes, k.spineIndices, {
      darkFamily: !fam.beam,
      sealed: false,
      scale: 1,
      includeWindows: true
    });
    this.forgeRadicalGroup.innerHTML = '';

    // Position the cavity '?' centered over the exact radical bounding box
    this.forgeCavityQ.setAttribute('x', String(k.radicalBox.cx));
    this.forgeCavityQ.setAttribute('y', String(Math.min(96, k.radicalBox.cy + 6)));

    // Build 3-4 clean radical choices: strictly ONE bold kanji + English cue (zero duplicates!)
    const familyRadicals = [];
    const seen = new Set();
    for (const ch of fam.members) {
      const m = KANJI_BY_CHAR[ch];
      if (!m || m.companion || seen.has(m.radical)) continue;
      seen.add(m.radical);
      familyRadicals.push(m.radical);
    }

    // Ensure target radical is included, limit to 4 crisp choices max
    let choices = familyRadicals.slice(0, 4);
    if (!choices.includes(k.radical)) {
      choices = [k.radical, ...familyRadicals.filter((r) => r !== k.radical).slice(0, 3)];
    }

    this.radicalVessels.innerHTML = '';
    choices.forEach((radChar, idx) => {
      const style = RADICAL_STYLES[radChar] || RADICAL_STYLES['糸'];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vessel-btn';
      btn.dataset.radicalChoice = radChar;
      btn.style.setProperty('--vessel-accent', style.accent);
      btn.innerHTML = `
        <span class="vessel-key">${idx + 1}</span>
        <span class="vessel-kanji">${radChar}</span>
        <span class="vessel-name">${style.name}</span>
      `;
      btn.addEventListener('click', () => this._submitBuildChoice(radChar));
      this.radicalVessels.appendChild(btn);
    });

    this.forgeFeedback.className = 'forge-feedback';
    this.feedbackHeadline.textContent = 'Choose the radical that belongs inside the cavity';
    this.feedbackSub.innerHTML = wrapKanji(
      `${k.spine} provides the structure — match the meaning component for ${next.word}`,
    );
    this._renderRecallTelemetry();
  }

  _submitBuildChoice(chosenRadical) {
    if (this.recallPhase !== 'build' || this.recallStep1Done) return;
    const ch = this.recallChallenge;
    const k = KANJI_BY_CHAR[ch.primaryKanji];
    const btns = Array.from(this.radicalVessels.querySelectorAll('[data-radical-choice]'));
    const clicked = btns.find((b) => b.dataset.radicalChoice === chosenRadical);

    if (chosenRadical === k.radical) {
      this.recallStep1Done = true;
      this.forgeChamber.classList.add('is-seated');
      renderRadicalGroup(this.forgeRadicalGroup, k.strokes, k.radicalIndices, k.radical, { scale: 1 });
      if (clicked) clicked.classList.add('is-correct');
      btns.forEach((b) => { b.disabled = true; });

      this.forgeWordPrompt.textContent = ch.word;
      this.forgeFeedback.className = 'forge-feedback is-success';
      const style = RADICAL_STYLES[k.radical];
      this.feedbackHeadline.innerHTML = wrapKanji(`${k.radical} (${style.name}) seated into ${k.char}`);
      this.feedbackSub.textContent = 'Step 1 complete — now read the word in plain print to seal it';
      this.btnToPlainPrint.classList.remove('is-hidden');
    } else {
      if (clicked) clicked.classList.add('is-wrong');
      const fam = this.getActiveFamily();
      const chosenMember = fam.members.map((c) => KANJI_BY_CHAR[c]).find((m) => m.radical === chosenRadical);
      const chosenStyle = RADICAL_STYLES[chosenRadical];
      this.forgeFeedback.className = 'forge-feedback is-warn';
      this.feedbackHeadline.innerHTML = wrapKanji(
        chosenMember
          ? `${chosenRadical} (${chosenStyle?.name || ''}) builds ${chosenMember.char} (${chosenMember.meaning})`
          : `Try another meaning component`,
      );
      this.feedbackSub.textContent = `Look for the radical that carries "${ch.meaning}"`;
    }
  }

  _enterPlainPrintStep() {
    if (!this.recallChallenge) return;
    this.recallPhase = 'print';
    this.recallStep2Done = false;

    document.body.classList.add('plain-print-mode');
    this.layers.forEach((layer) => {
      if (Number(layer.dataset.depthLayer) === 4) layer.scrollTop = 0;
    });
    this.phaseStepBuild.className = 'phase-step is-done';
    this.phaseStepPrint.className = 'phase-step is-active';
    this.forgeBuildPanel.classList.add('is-hidden');
    this.forgePrintPanel.classList.remove('is-hidden');
    this.btnToPlainPrint.classList.add('is-hidden');
    this.btnForgeNext.classList.add('is-hidden');

    const ch = this.recallChallenge;
    const snippet = ch.snippet || `${ch.word}を静かに読む。`;
    const safeEsc = snippet.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    // Insert clean sentence break after first 。 when a 2-sentence passage is displayed
    const withLineBreaks = safeEsc.replace(/。(?=.)/g, '。<br>');
    this.printSentence.innerHTML = withLineBreaks.replace(
      ch.word,
      `<span class="plain-target-span">${ch.word}</span>`
    );
    this.printTargetWord.textContent = ch.word;
    this.printMeaning.textContent = ch.meaning;

    // Reset inline live Romaji->Hiragana input
    this.recallKanaInput.value = '';
    this.recallKanaInput.disabled = false;

    // Build quiet monochrome plain-print reading chips (target + 2-3 family distractors)
    const fam = this.getActiveFamily();
    const distractorSet = new Set([ch.reading]);
    for (const w of fam.compounds) {
      const c = COMPOUND_BY_WORD[w];
      if (c && c.reading !== ch.reading) distractorSet.add(c.reading);
      if (distractorSet.size >= 4) break;
    }
    // Deterministic shuffle so target isn't always first
    const chips = [...distractorSet].sort((a, b) => (a.charCodeAt(0) + ch.word.charCodeAt(0)) % 7 - (b.charCodeAt(0) + ch.word.charCodeAt(0)) % 7);

    this.printReadingChips.innerHTML = '';
    for (const reading of chips) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'plain-chip-btn';
      btn.dataset.readingChip = reading;
      btn.textContent = reading;
      btn.addEventListener('click', () => {
        if (this.recallStep2Done) return;
        this.recallKanaInput.value = reading;
        this._submitPlainPrintReading(reading);
      });
      this.printReadingChips.appendChild(btn);
    }

    this.forgeFeedback.className = 'forge-feedback';
    this.feedbackHeadline.innerHTML = wrapKanji(`Read ${ch.word} in plain print`);
    this.feedbackSub.textContent = 'Type in romaji or hiragana and press Enter, or choose a reading below';

    setTimeout(() => {
      try { this.recallKanaInput.focus(); } catch { /* ignore */ }
    }, 60);
  }

  _submitPlainPrintReading(rawAnswer) {
    if (this.recallPhase !== 'print' || this.recallStep2Done) return;
    const ch = this.recallChallenge;
    const cleaned = normalizeReadingAnswer(rawAnswer);
    const expected = normalizeReadingAnswer(ch.reading);
    if (!cleaned) return;

    const chipBtns = Array.from(this.printReadingChips.querySelectorAll('[data-reading-chip]'));

    if (cleaned === expected) {
      this.recallStep2Done = true;
      this.recallPhase = 'done';
      this.recallKanaInput.disabled = true;
      this.phaseStepPrint.className = 'phase-step is-done';

      chipBtns.forEach((b) => {
        b.disabled = true;
        if (b.dataset.readingChip === ch.reading) b.classList.add('is-correct');
      });

      const ripple = this.graph.resolveEdge(ch.primaryKanji, ch.word);
      const unlockedText = ripple.newlyUnlocked.length
        ? `Unlocked +${ripple.newlyUnlocked.length}: ${ripple.newlyUnlocked.join(' · ')}`
        : `${ch.word} reinforced`;

      this.forgeFeedback.className = 'forge-feedback is-success';
      this.feedbackHeadline.innerHTML = wrapKanji(
        `${ch.primaryKanji} sealed · Territory ${ripple.prevTerritory}% → ${ripple.nextTerritory}%`,
      );
      this.feedbackSub.innerHTML = wrapKanji(
        unlockedText + (ripple.calmedEdges.length ? ` · Calmed ${ripple.calmedEdges.join(', ')}` : ''),
      );
      this.btnForgeNext.classList.remove('is-hidden');
      this._renderRecallTelemetry();
    } else {
      chipBtns.forEach((b) => {
        if (normalizeReadingAnswer(b.dataset.readingChip) === cleaned) b.classList.add('is-wrong');
      });
      this.graph.recordSlip(ch.primaryKanji, ch.word);
      this.forgeFeedback.className = 'forge-feedback is-warn';
      this.feedbackHeadline.textContent = `Not ${cleaned} — try again`;
      this.feedbackSub.textContent = `Hint: ${ch.word} starts with 「${ch.reading[0]}」`;
      this._renderRecallTelemetry();
      this.recallKanaInput.select();
    }
  }

  // =========================================================
  // CANVASES: AMBIENT RAIN, ATLAS BRIDGES, PIERCING CYAN SOUND BEAM
  // =========================================================
  _initCanvases() {
    this._resizeCanvases();
    this.raindrops = Array.from({ length: 54 }, () => ({
      x: Math.random(),
      y: Math.random(),
      len: 10 + Math.random() * 18,
      speed: 0.0022 + Math.random() * 0.0034,
      alpha: 0.06 + Math.random() * 0.14
    }));
  }

  _resizeCanvases() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const sizeCanvas = (canvas, host) => {
      if (!canvas || !host) return;
      const rect = host.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
    };
    sizeCanvas(this.ambientCanvas, document.body);
    sizeCanvas(this.atlasCanvas, this.atlasField);
    sizeCanvas(this.avenueCanvas, this.avenueSkyfield);
  }

  _triggerRipple(nx, ny, color = '#4ce8ff') {
    this.ripples.push({ nx, ny, color, radius: 14, alpha: 0.85 });
  }

  _startAnimationLoop() {
    const tick = (now) => {
      const t = now * 0.001;

      // 1. 60fps Damped Spring Physics for Depth 3 Unravel
      if (this.depth === 3 && !this.unravelDragging) {
        const diff = this.unravelTarget - this.unravelPos;
        if (Math.abs(diff) > 0.0008 || Math.abs(this.unravelVel) > 0.0008) {
          this.unravelVel = (this.unravelVel + diff * SPRING_STIFFNESS) * SPRING_DAMPING;
          this.unravelPos = Math.max(0, Math.min(1.18, this.unravelPos + this.unravelVel));
          this._applyUnravelTransform();
        } else if (this.unravelPos !== this.unravelTarget) {
          this.unravelPos = this.unravelTarget;
          this.unravelVel = 0;
          this._applyUnravelTransform();
        }
      }

      // 2. Ambient blue-hour rain + ripples
      this._drawAmbient(t);

      // 3. Depth 0 Macro Atlas radical-world bridges & orbital rings
      if (this.depth === 0) this._drawAtlasCanvas(t);

      // 4. Depth 2 Avenue horizon lights + piercing cyan sound beam (STRICTLY beam:true only!)
      if (this.depth === 2) this._drawAvenueCanvas(t);

      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  _drawAmbient(t) {
    const ctx = this.ambientCanvas.getContext('2d');
    const w = this.ambientCanvas.width;
    const h = this.ambientCanvas.height;
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);

    // Subtle twilight rain streaks
    ctx.strokeStyle = 'rgba(130, 198, 240, 0.2)';
    ctx.lineWidth = 1;
    for (const r of this.raindrops) {
      r.y += r.speed;
      if (r.y > 1.05) {
        r.y = -0.05;
        r.x = Math.random();
      }
      const x = r.x * w;
      const y = r.y * h;
      ctx.globalAlpha = r.alpha;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 1.5, y + r.len);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Expanding telemetry ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.radius += 6;
      rp.alpha *= 0.94;
      if (rp.alpha < 0.02) {
        this.ripples.splice(i, 1);
        continue;
      }
      ctx.beginPath();
      ctx.arc(rp.nx * w, rp.ny * h, rp.radius, 0, Math.PI * 2);
      ctx.strokeStyle = rp.color;
      ctx.globalAlpha = rp.alpha * 0.55;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  _drawAtlasCanvas(t) {
    if (window.innerWidth <= 960) return;
    const ctx = this.atlasCanvas.getContext('2d');
    const w = this.atlasCanvas.width;
    const h = this.atlasCanvas.height;
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.52;

    // Subtle concentric star-city astrolabe arcs
    ctx.strokeStyle = 'rgba(120, 168, 214, 0.09)';
    ctx.lineWidth = 1;
    for (const frac of [0.22, 0.36, 0.5]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, w * frac, h * frac * 0.88, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Glowing radical-world bridges connecting stations sharing a living radical
    for (const bridge of RADICAL_BRIDGES) {
      const style = RADICAL_STYLES[bridge.radical] || RADICAL_STYLES['糸'];
      const isHighlighted = this.hoveredBridgeRadical === bridge.radical;
      const dimmed = this.hoveredBridgeRadical && !isHighlighted;
      const pts = bridge.families.map((fid) => {
        const f = FAMILY_BY_ID[fid];
        return { x: (f.atlasPos.x / 100) * w, y: (f.atlasPos.y / 100) * h };
      });

      ctx.save();
      ctx.strokeStyle = style.accent;
      ctx.globalAlpha = isHighlighted ? 0.84 : dimmed ? 0.08 : 0.34;
      ctx.lineWidth = isHighlighted ? 3.2 : 1.6;
      if (isHighlighted) {
        ctx.shadowColor = style.accent;
        ctx.shadowBlur = 14;
      }

      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5 - 18;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(mx, my, b.x, b.y);
        ctx.stroke();

        // Flowing bridge spark
        if (isHighlighted || !this.hoveredBridgeRadical) {
          const u = ((t * 0.24 + i * 0.31) % 1);
          const inv = 1 - u;
          const sx = inv * inv * a.x + 2 * inv * u * mx + u * u * b.x;
          const sy = inv * inv * a.y + 2 * inv * u * my + u * u * b.y;
          ctx.beginPath();
          ctx.fillStyle = style.accentSoft;
          ctx.arc(sx, sy, isHighlighted ? 3.5 : 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  _drawAvenueCanvas(t) {
    const ctx = this.avenueCanvas.getContext('2d');
    const w = this.avenueCanvas.width;
    const h = this.avenueCanvas.height;
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);

    const fam = this.getActiveFamily();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    // 1. Warm amber TRON/Akira city horizon perspective grid below the standing monoliths
    const horizonY = h * 0.68;
    ctx.save();
    const gridGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    gridGrad.addColorStop(0, 'rgba(245, 170, 68, 0.04)');
    gridGrad.addColorStop(0.5, 'rgba(245, 170, 68, 0.18)');
    gridGrad.addColorStop(1, 'rgba(245, 170, 68, 0.28)');
    ctx.strokeStyle = gridGrad;
    ctx.lineWidth = 1.15 * dpr;

    for (let row = 0; row < 6; row++) {
      const ry = horizonY + Math.pow(row / 5, 1.5) * (h - horizonY);
      ctx.beginPath();
      ctx.moveTo(0, ry);
      ctx.lineTo(w, ry);
      ctx.stroke();
    }
    const vpX = w * 0.5;
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(vpX + i * w * 0.03, horizonY);
      ctx.lineTo(vpX + i * w * 0.15, h);
      ctx.stroke();
    }
    ctx.restore();

    const fieldRect = this.avenueSkyfield.getBoundingClientRect();
    const beamSvgs = Array.from(this.avenueMonoliths.querySelectorAll('.monolith-column:not(.is-companion) .monolith-svg'));
    if (!beamSvgs.length || fieldRect.width < 2) return;

    // 2. Optional red-thread bridge connecting 織 <-> 組 on 戠 Avenue (r5-towers visual motif!)
    const compSvg = this.avenueMonoliths.querySelector('.monolith-column.is-companion .monolith-svg');
    const lastBeamSvg = beamSvgs[beamSvgs.length - 1];
    if (compSvg && lastBeamSvg && fam.id === 'shoku') {
      const rA = lastBeamSvg.getBoundingClientRect();
      const rB = compSvg.getBoundingClientRect();
      const x1 = (rA.left - fieldRect.left + rA.width * 0.28) * dpr;
      const y1 = (rA.top - fieldRect.top + rA.height * 0.36) * dpr;
      const x2 = (rB.left - fieldRect.left + rB.width * 0.28) * dpr;
      const y2 = (rB.top - fieldRect.top + rB.height * 0.36) * dpr;
      const mx = (x1 + x2) * 0.5;
      const my = Math.min(y1, y2) - 42 * dpr;
      ctx.save();
      // Luminous braided 3-strand crimson cord arching between 織 and 組 (batch-r5 red thread)
      const strands = [
        { dy: -8 * dpr, width: 3.4 * dpr, color: '#ff2e22', alpha: 0.92, blur: 18 * dpr },
        { dy: 0, width: 2.2 * dpr, color: '#ff5c47', alpha: 0.85, blur: 12 * dpr },
        { dy: 8 * dpr, width: 1.8 * dpr, color: '#ff2a1f', alpha: 0.72, blur: 10 * dpr },
      ];
      for (const s of strands) {
        ctx.strokeStyle = s.color;
        ctx.globalAlpha = s.alpha;
        ctx.lineWidth = s.width;
        ctx.shadowColor = '#ff2e22';
        ctx.shadowBlur = s.blur;
        ctx.beginPath();
        ctx.moveTo(x1, y1 + s.dy * 0.4);
        ctx.quadraticCurveTo(mx, my + s.dy, x2, y2 + s.dy * 0.4);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Piercing Luminous Cyan Sound Beam — STRICTLY rendered ONLY when fam.beam === true!
    // Spans ONLY across the true shared-sound monoliths (stops before companion 組)!
    if (!fam.beam) return;

    const anchorPts = beamSvgs.map((svg) => {
      const r = svg.getBoundingClientRect();
      return {
        x: (r.left - fieldRect.left + r.width * 0.66) * dpr,
        y: (r.top - fieldRect.top + r.height * 0.48) * dpr
      };
    });

    const beamY = anchorPts.reduce((sum, p) => sum + p.y, 0) / anchorPts.length;
    const beamStartX = Math.max(0, anchorPts[0].x - 140 * dpr);
    const beamEndX = compSvg
      ? Math.min(w, anchorPts[anchorPts.length - 1].x + 74 * dpr)
      : Math.min(w, anchorPts[anchorPts.length - 1].x + 150 * dpr);

    ctx.save();
    const outerGrad = ctx.createLinearGradient(beamStartX, 0, beamEndX, 0);
    outerGrad.addColorStop(0, 'rgba(46, 224, 255, 0)');
    outerGrad.addColorStop(0.08, 'rgba(46, 224, 255, 0.34)');
    outerGrad.addColorStop(0.92, 'rgba(46, 224, 255, 0.34)');
    outerGrad.addColorStop(1, 'rgba(46, 224, 255, 0)');

    const coreGrad = ctx.createLinearGradient(beamStartX, 0, beamEndX, 0);
    coreGrad.addColorStop(0, 'rgba(142, 244, 255, 0)');
    coreGrad.addColorStop(0.08, 'rgba(142, 244, 255, 0.96)');
    coreGrad.addColorStop(0.92, 'rgba(142, 244, 255, 0.96)');
    coreGrad.addColorStop(1, 'rgba(142, 244, 255, 0)');

    // Wide outer atmospheric cyan wave aura
    ctx.beginPath();
    for (let x = beamStartX; x <= beamEndX; x += 10 * dpr) {
      const wave = Math.sin(x * 0.0085 / dpr - t * 2.1) * 14 * dpr
        + Math.sin(x * 0.019 / dpr + t * 1.3) * 5 * dpr;
      const y = beamY + wave;
      if (x === beamStartX) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = outerGrad;
    ctx.lineWidth = 11 * dpr;
    ctx.shadowColor = '#4ce8ff';
    ctx.shadowBlur = 24 * dpr;
    ctx.stroke();

    // Crisp luminous piercing core filament threading through every monolith's phonetic spine
    ctx.beginPath();
    for (let x = beamStartX; x <= beamEndX; x += 8 * dpr) {
      const wave = Math.sin(x * 0.0085 / dpr - t * 2.1) * 14 * dpr
        + Math.sin(x * 0.019 / dpr + t * 1.3) * 5 * dpr;
      const y = beamY + wave;
      if (x === beamStartX) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = coreGrad;
    ctx.lineWidth = 2.6 * dpr;
    ctx.shadowColor = '#4ce8ff';
    ctx.shadowBlur = 14 * dpr;
    ctx.stroke();

    // Harmonic cyan resonance nodes piercing each shared-sound monolith spine
    for (const pt of anchorPts) {
      const pulse = 0.72 + Math.sin(t * 3 + pt.x * 0.01) * 0.25;
      const grad = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, 28 * dpr);
      grad.addColorStop(0, `rgba(176, 250, 255, ${0.72 * pulse})`);
      grad.addColorStop(0.45, `rgba(76, 232, 255, ${0.24 * pulse})`);
      grad.addColorStop(1, 'rgba(76, 232, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 28 * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__sakai = new SakaiApp();
});
