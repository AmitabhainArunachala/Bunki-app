// BUNKI · 境 (SAKAI) — Canonical Live Knowledge Frontier Engine
// Embodies batch-r5 ("the inhabited letter"), UNIVERSE-final Laws 1 & 2 ("Worlds encode, plain type tests"),
// and music-needs-an-ear (silent by default).

import { KANJI_GEOMETRY } from '../data/kanji-geometry.mjs';
import {
  KnowledgeGraph,
  SENTENCES,
  COMPOUNDS,
  COMPOUND_BY_WORD,
  CONFUSION_PAIRS
} from './knowledge-graph.mjs';
import { SakaiAudioSynth } from './audio-synth.mjs';

const SVG_NS = 'http://www.w3.org/2000/svg';

// Canonical Frontier Avenue layout inspired directly by batch-r5/3-avenue.jpg
// Three colossal monolith towers (職 · 識 · 織) pierced by one luminous cyan 戠 sound-wave beam.
const AVENUE_POS = {
  soundBadge: { x: 16, y: 14 },
  towers: {
    '職': { x: 20, y: 47 },
    '識': { x: 50, y: 45 },
    '織': { x: 80, y: 47 },
    '組': { x: 89, y: 15 }
  },
  compounds: {
    '職業':   { x: 10, y: 82, parent: '職' },
    '職人':   { x: 21, y: 86, parent: '職' },
    '職責':   { x: 33, y: 82, parent: '職' },
    '知識':   { x: 38, y: 14, parent: '識' },
    '意識':   { x: 52, y: 14, parent: '識' },
    '認識':   { x: 47, y: 85, parent: '識' },
    '常識':   { x: 60, y: 85, parent: '識' },
    '組織':   { x: 71, y: 14, parent: '織', bridge: '組' },
    '織物':   { x: 74, y: 84, parent: '織' },
    '組織図': { x: 88, y: 84, parent: '織', bridge: '組' }
  },
  edges: {
    '職↔識': { x: 35, y: 28 },
    '織↔識': { x: 65, y: 28 },
    '職↔織': { x: 50, y: 67 }
  }
};

class SakaiApp {
  constructor() {
    this.graph = new KnowledgeGraph();
    this.audio = new SakaiAudioSynth(); // Silent by default (music-needs-an-ear)

    this.depth = 0;
    this.sentenceIdx = 0;
    this.focusedWord = '組織';
    this.activeKanji = '織';
    this.partAmount = 0; // 0..1 unravel separation
    this.isPlayingStrokes = false;
    this.strokeTimers = [];
    this.hoveredNode = null;

    // Depth 3: 2-phase "Worlds Encode, Plain Type Tests" state
    this.forgeChallenge = null;
    this.forgePhase = 'encode'; // 'encode' | 'probe' | 'complete'
    this.forgeEncoded = false;
    this.forgeProbeDone = false;
    this.forgeTempoStart = performance.now();
    this.forgeCelebrationArt = null;

    this.raindrops = [];
    this.ripples = [];

    this._cacheDom();
    this._initMiniRadicalSvgs();
    this._bindEvents();
    this._initCanvases();

    this.graph.subscribe((_state, event) => {
      this._onGraphChange(event);
    });

    this._syncPresetButtons();
    this._renderAll();
    this._startAnimationLoop();
  }

  _cacheDom() {
    this.layers = Array.from(document.querySelectorAll('[data-depth-layer]'));
    this.crumbs = Array.from(document.querySelectorAll('[data-nav-depth]'));
    this.crumbKanjiLabel = document.getElementById('crumb-kanji-label');
    this.presetBtns = Array.from(document.querySelectorAll('[data-preset]'));
    this.artPlates = Array.from(document.querySelectorAll('.art-plate'));
    this.audioToggle = document.getElementById('btn-audio-toggle');
    this.audioStateLabel = document.getElementById('audio-state-label');

    // Depth 0
    this.sentenceSelector = document.getElementById('sentence-selector');
    this.proseJapanese = document.getElementById('prose-japanese');
    this.proseEnglish = document.getElementById('prose-english');
    this.proseGlossContent = document.getElementById('prose-gloss-content');
    this.proseTelemetry = document.getElementById('prose-telemetry');
    this.proseFrontierCue = document.getElementById('prose-frontier-cue');

    // Depth 1
    this.proseEcho = document.getElementById('prose-echo');
    this.frontierWhisper = document.getElementById('frontier-whisper');
    this.constellationField = document.getElementById('constellation-field');
    this.constellationCanvas = document.getElementById('constellation-canvas');
    this.constellationNodes = document.getElementById('constellation-nodes');
    this.frontierTelemetry = document.getElementById('frontier-telemetry');

    // Depth 2
    this.sculptureVessel = document.getElementById('sculpture-vessel');
    this.cavityGuide = document.getElementById('cavity-guide');
    this.archCavityGroup = document.getElementById('arch-cavity-group');
    this.archTensionGroup = document.getElementById('arch-tension-group');
    this.archLeftGroup = document.getElementById('arch-left-group');
    this.archRightGroup = document.getElementById('arch-right-group');
    this.strokeCounterText = document.getElementById('stroke-counter-text');
    this.partSlider = document.getElementById('part-slider');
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

    // Depth 3
    this.forgeStreak = document.getElementById('forge-streak');
    this.forgeTerritory = document.getElementById('forge-territory');
    this.forgeEdges = document.getElementById('forge-edges');
    this.phaseStepEncode = document.getElementById('phase-step-encode');
    this.phaseStepProbe = document.getElementById('phase-step-probe');
    this.forgeEncodePanel = document.getElementById('forge-encode-panel');
    this.forgeProbePanel = document.getElementById('forge-probe-panel');
    this.forgeTag = document.getElementById('forge-tag');
    this.forgeWordPrompt = document.getElementById('forge-word-prompt');
    this.forgeReading = document.getElementById('forge-reading');
    this.forgeMeaning = document.getElementById('forge-meaning');
    this.forgeChamber = document.getElementById('forge-chamber');
    this.tempoArc = document.getElementById('tempo-arc');
    this.forgeRadicalGroup = document.getElementById('forge-radical-group');
    this.forgeSpineGroup = document.getElementById('forge-spine-group');
    this.vesselBtns = Array.from(document.querySelectorAll('[data-radical-choice]'));

    this.probeSentence = document.getElementById('probe-sentence');
    this.probeReading = document.getElementById('probe-reading');
    this.probeMeaning = document.getElementById('probe-meaning');
    this.probeChoiceBtns = Array.from(document.querySelectorAll('[data-probe-choice]'));

    this.forgeFeedback = document.getElementById('forge-feedback');
    this.feedbackHeadline = document.getElementById('feedback-headline');
    this.feedbackSub = document.getElementById('feedback-sub');
    this.btnToPlainProbe = document.getElementById('btn-to-plain-probe');
    this.btnForgeNext = document.getElementById('btn-forge-next');

    this.ambientCanvas = document.getElementById('ambient-canvas');
  }

  _initMiniRadicalSvgs() {
    document.querySelectorAll('[data-mini-radical]').forEach((svg) => {
      const rad = svg.dataset.miniRadical;
      const meta = KANJI_GEOMETRY.radicals[rad];
      if (!meta) return;
      svg.innerHTML = '';
      for (const d of meta.strokes) {
        const p = document.createElementNS(SVG_NS, 'path');
        p.setAttribute('d', d);
        svg.appendChild(p);
      }
    });
  }

  _bindEvents() {
    document.getElementById('brand-home').addEventListener('click', () => this.goToDepth(0));

    this.crumbs.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = Number(btn.dataset.navDepth);
        if (target === 3) this.enterForge(this.activeKanji);
        else this.goToDepth(target);
      });
    });

    this.presetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.graph.applyPreset(btn.dataset.preset);
      });
    });

    document.getElementById('btn-reset-graph').addEventListener('click', () => {
      this.graph.reset();
    });

    // Optional experimental acoustic feedback (strictly OFF by default)
    this.audioToggle.addEventListener('click', () => {
      const next = !this.audio.isEnabled();
      this.audio.setEnabled(next);
      this.audioToggle.classList.toggle('is-on', next);
      this.audioToggle.setAttribute('aria-pressed', String(next));
      this.audioStateLabel.textContent = next ? 'On' : 'Off';
      if (next) this.audio.playSeatLock('言');
    });

    document.getElementById('btn-enter-frontier').addEventListener('click', () => this.goToDepth(1));
    document.getElementById('btn-zoom-prose').addEventListener('click', () => this.goToDepth(0));
    document.getElementById('btn-launch-forge').addEventListener('click', () => this.enterForge(null));

    // Depth 2 controls
    this.partSlider.addEventListener('input', (e) => {
      const prev = this.partAmount;
      const val = Number(e.target.value) / 100;
      this.setPartAmount(val, false);
      if (prev > 0.08 && val === 0) {
        this.audio.playSeatLock(KANJI_GEOMETRY.kanji[this.activeKanji].radical);
      }
    });

    document.getElementById('btn-join-kanji').addEventListener('click', () => {
      this.setPartAmount(0, true);
      this.audio.playSeatLock(KANJI_GEOMETRY.kanji[this.activeKanji].radical);
    });
    document.getElementById('btn-part-kanji').addEventListener('click', () => {
      this.setPartAmount(0.82, true);
      this.audio.playSlide(KANJI_GEOMETRY.kanji[this.activeKanji].radical);
    });

    this.btnPlayStrokes.addEventListener('click', () => this.playStrokePulse());

    document.getElementById('btn-arch-forge').addEventListener('click', () => {
      const focus = ['織', '識', '職'].includes(this.activeKanji) ? this.activeKanji : '織';
      this.enterForge(focus);
    });

    this.btnArchToggleSeal.addEventListener('click', () => {
      const status = this.graph.getKanjiStatus(this.activeKanji);
      if (status === 'known') {
        this.graph.reopenEdge(this.activeKanji);
      } else {
        this.graph.resolveEdge(this.activeKanji);
        this.audio.playForgeSuccess(2);
      }
    });

    document.getElementById('btn-arch-back').addEventListener('click', () => this.goToDepth(1));
    this._bindSculptureDrag();

    // Depth 3 Phase A & Phase B events
    this.vesselBtns.forEach((btn) => {
      btn.addEventListener('click', () => this._submitEncodeChoice(btn.dataset.radicalChoice));
    });
    this.btnToPlainProbe.addEventListener('click', () => this._enterPlainTypeProbe());
    this.probeChoiceBtns.forEach((btn) => {
      btn.addEventListener('click', () => this._submitPlainProbeChoice(btn.dataset.probeChoice));
    });
    this.btnForgeNext.addEventListener('click', () => this._loadNextForgeChallenge());

    document.getElementById('btn-forge-to-field').addEventListener('click', () => this.goToDepth(1));
    document.getElementById('btn-forge-to-prose').addEventListener('click', () => this.goToDepth(0));

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;

      if (e.key === 'Escape' && this.depth > 0) {
        e.preventDefault();
        this.goToDepth(this.depth - 1);
        return;
      }

      if (this.depth === 2) {
        const siblings = ['織', '識', '職', '組'];
        const idx = siblings.indexOf(this.activeKanji);
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          this.selectKanji(siblings[(idx + 1) % siblings.length]);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          this.selectKanji(siblings[(idx - 1 + siblings.length) % siblings.length]);
        } else if (e.key === ' ') {
          e.preventDefault();
          this.playStrokePulse();
        }
      } else if (this.depth === 3) {
        if (this.forgePhase === 'encode' && !this.forgeEncoded) {
          if (e.key === '1') this._submitEncodeChoice('糸');
          else if (e.key === '2') this._submitEncodeChoice('言');
          else if (e.key === '3') this._submitEncodeChoice('耳');
        } else if (this.forgePhase === 'encode' && this.forgeEncoded && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          this._enterPlainTypeProbe();
        } else if (this.forgePhase === 'probe' && !this.forgeProbeDone) {
          if (e.key === '1') this._submitPlainProbeChoice('織');
          else if (e.key === '2') this._submitPlainProbeChoice('識');
          else if (e.key === '3') this._submitPlainProbeChoice('職');
        } else if (this.forgePhase === 'probe' && this.forgeProbeDone && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          this._loadNextForgeChallenge();
        }
      }
    });

    window.addEventListener('resize', () => {
      this._resizeCanvases();
      if (this.depth === 1) this._renderAvenueNodes();
    });
  }

  _bindSculptureDrag() {
    let dragging = false;
    let startX = 0;
    let startPart = 0;

    this.sculptureVessel.addEventListener('pointerdown', (e) => {
      dragging = true;
      startX = e.clientX;
      startPart = this.partAmount;
      this.sculptureVessel.classList.add('is-dragging');
      this.sculptureVessel.setPointerCapture(e.pointerId);
    });

    this.sculptureVessel.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = startX - e.clientX; // pull left to unravel out of monolith
      const next = Math.max(0, Math.min(1, startPart + dx / 130));
      this.setPartAmount(next, true);
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      this.sculptureVessel.classList.remove('is-dragging');
      if (this.sculptureVessel.hasPointerCapture(e.pointerId)) {
        this.sculptureVessel.releasePointerCapture(e.pointerId);
      }
      // Canonical batch-r5/2-unravel physics: "let go and it returns"
      const hadPull = this.partAmount > 0.06;
      this.setPartAmount(0, true);
      if (hadPull) {
        this.audio.playSeatLock(KANJI_GEOMETRY.kanji[this.activeKanji].radical);
      }
    };

    this.sculptureVessel.addEventListener('pointerup', endDrag);
    this.sculptureVessel.addEventListener('pointercancel', endDrag);
  }

  // =========================================================
  // DEPTH NAVIGATION & ATMOSPHERE SYNC
  // =========================================================
  goToDepth(targetDepth) {
    const prev = this.depth;
    this.depth = Math.max(0, Math.min(3, targetDepth));
    if (prev !== this.depth) this.audio.playZoom(this.depth > prev);

    if (prev === 2 && this.depth !== 2) this._stopStrokePulse();
    if (prev === 3 && this.depth !== 3) {
      document.body.classList.remove('forge-celebrating', 'forge-probe-mode');
      this.forgeCelebrationArt = null;
    }

    document.body.dataset.depth = String(this.depth);

    this.layers.forEach((layer) => {
      const d = Number(layer.dataset.depthLayer);
      layer.classList.toggle('is-active', d === this.depth);
      layer.classList.toggle('is-shallower', d < this.depth);
      layer.classList.toggle('is-deeper', d > this.depth);
    });

    this.crumbs.forEach((c) => {
      c.classList.toggle('is-active', Number(c.dataset.navDepth) === this.depth);
    });

    this._syncAtmosphere();

    if (this.depth === 0) {
      this._renderDepth0();
    } else if (this.depth === 1) {
      this._setAvenueHover(null);
      this._renderDepth1();
      this._resizeCanvases();
    } else if (this.depth === 2) {
      this._renderDepth2();
    } else if (this.depth === 3 && !this.forgeChallenge) {
      this._loadNextForgeChallenge();
    }
  }

  _syncAtmosphere() {
    let artKey = 'towers';
    let rad = '糸';

    if (this.depth === 0) {
      artKey = 'towers';
      const comp = COMPOUND_BY_WORD[this.focusedWord];
      if (comp) rad = KANJI_GEOMETRY.kanji[comp.primaryKanji]?.radical || '糸';
    } else if (this.depth === 1) {
      artKey = 'avenue';
      rad = '糸';
    } else if (this.depth === 2) {
      const k = KANJI_GEOMETRY.kanji[this.activeKanji];
      rad = k.radical;
      if (this.activeKanji === '織') artKey = 'unravel';
      else if (this.activeKanji === '組') artKey = 'towers';
      else if (rad === '言') artKey = 'gen';
      else if (rad === '耳') artKey = 'mimi';
    } else if (this.depth === 3) {
      if (this.forgeCelebrationArt) {
        artKey = this.forgeCelebrationArt.art;
        rad = this.forgeCelebrationArt.rad;
      } else {
        artKey = 'unravel';
        rad = '糸';
      }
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
    this._renderForgeTelemetry();

    if (event.type === 'preset') {
      this._triggerRipple(0.5, 0.45, '#4ce8ff');
      if (this.depth === 3) this._loadNextForgeChallenge();
    } else if (event.type === 'resolve' && event.ripple) {
      const tPos = AVENUE_POS.towers[event.ripple.kanji];
      if (tPos) this._triggerRipple(tPos.x / 100, tPos.y / 100, '#edc36c');
    }
  }

  _renderAll() {
    this._syncAtmosphere();
    this._renderDepth0();
    this._renderDepth1();
    this._renderDepth2();
    this._renderForgeTelemetry();
  }

  _renderTelemetryHtml() {
    const t = this.graph.getTelemetry();
    return `
      <span class="tel-item">
        <span class="tel-label">Territory</span>
        <span class="tel-val is-gold">${t.territoryPct}%</span>
        <span class="tel-bar"><span class="tel-bar-fill" style="width:${t.territoryPct}%"></span></span>
      </span>
      <span class="tel-item">
        <span class="tel-label">Active Edges</span>
        <span class="tel-val ${t.activeEdges > 0 ? 'is-edge' : 'is-gold'}">${t.activeEdges}</span>
      </span>
      <span class="tel-item">
        <span class="tel-label">Unlocked</span>
        <span class="tel-val">${t.knownCompounds}/${t.totalCompounds}</span>
      </span>
    `;
  }

  // =========================================================
  // DEPTH 0: 文 (GEAR 1 — CALM READING PLANE)
  // =========================================================
  _renderDepth0() {
    const sentence = SENTENCES[this.sentenceIdx];
    const recent = new Set(this.graph.state.recentUnlocked || []);

    this.sentenceSelector.innerHTML = '';
    SENTENCES.forEach((s, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `chapter-pill${idx === this.sentenceIdx ? ' is-active' : ''}`;
      btn.innerHTML = `<span class="chapter-num">${s.numeral}</span><span class="chapter-title">${s.title}</span>`;
      btn.addEventListener('click', () => {
        this.sentenceIdx = idx;
        this.focusedWord = s.segments.find((seg) => seg.word)?.word || '組織';
        this._renderDepth0();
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
      const rad = KANJI_GEOMETRY.kanji[comp.primaryKanji].radical;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `prose-word status-${status} rad-${rad}${this.focusedWord === seg.word ? ' is-focused' : ''}${recent.has(seg.word) ? ' is-newly-unlocked' : ''}`;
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

      btn.addEventListener('focus', () => {
        this.focusedWord = seg.word;
        this._updateProseGloss();
      });

      btn.addEventListener('click', () => {
        this.focusedWord = seg.word;
        this.activeKanji = comp.primaryKanji;
        this.crumbKanjiLabel.textContent = this.activeKanji;
        this.goToDepth(1);
      });

      this.proseJapanese.appendChild(btn);
    });

    this.proseEnglish.textContent = sentence.english;
    this.proseEcho.textContent = sentence.segments.map((s) => (s.br ? '' : (s.word || s.text))).join('');

    const t = this.graph.getTelemetry();
    this.proseFrontierCue.textContent = t.activeEdges > 0
      ? `Gear 1 · Calm Reading Plane · ${t.activeEdges} active confusion edge${t.activeEdges > 1 ? 's' : ''} · click any living word to dive`
      : 'Gear 1 · Territory Sealed · click any word to explore its architecture or switch learner state';

    this._updateProseGloss();
    this.proseTelemetry.innerHTML = this._renderTelemetryHtml();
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
      badgeHtml = 'Sealed Territory';
    } else if (activeEdges.length > 0) {
      badgeClass += ' is-frontier';
      badgeHtml = `Edge · <span class="k-glyph">${activeEdges[0].id}</span> · unlocks ${Math.max(1, unlockCount)} words`;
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
        <span class="gloss-cta-hint">Click to dive →</span>
      </div>
    `;
  }

  // =========================================================
  // DEPTH 1: 境 (FRONTIER AVENUE — 3 TOWERS + CYAN SOUND BEAM)
  // =========================================================
  _renderDepth1() {
    this._renderAvenueNodes();
    this.frontierTelemetry.innerHTML = this._renderTelemetryHtml();
  }

  _renderAvenueNodes() {
    const isMobile = window.innerWidth <= 820;
    this.constellationNodes.innerHTML = '';

    // Cyan Phonetic Sound-Beam Badge ("戠 lends the sound: シキ or ショク")
    const soundEl = document.createElement('div');
    soundEl.className = 'c-sound-badge';
    if (!isMobile) {
      soundEl.style.left = `${AVENUE_POS.soundBadge.x}%`;
      soundEl.style.top = `${AVENUE_POS.soundBadge.y}%`;
    }
    soundEl.innerHTML = `
      <span class="c-sound-kanji">戠</span>
      <span class="c-sound-copy">
        <span class="c-sound-title">Shared Sound Beam</span>
        <span class="c-sound-reading">シキ · ショク</span>
      </span>
    `;
    this.constellationNodes.appendChild(soundEl);

    const makeTowerNode = (ch, companion = false) => {
      const meta = KANJI_GEOMETRY.kanji[ch];
      const status = this.graph.getKanjiStatus(ch);
      const badgeLabel = status === 'known' ? 'Sealed' : status === 'frontier' ? 'Edge' : 'New';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `c-node c-tower rad-${meta.radical} status-${status}${companion ? ' is-companion' : ''}`;
      btn.dataset.nodeId = ch;
      if (!isMobile) {
        const pos = AVENUE_POS.towers[ch];
        btn.style.left = `${pos.x}%`;
        btn.style.top = `${pos.y}%`;
      }
      btn.innerHTML = `
        <span class="c-kanji-badge">${badgeLabel}</span>
        <span class="c-kanji-char">${ch}</span>
        ${companion ? '' : `<span class="c-tower-reading">${meta.onyomi}</span>`}
        <span class="c-kanji-sub"><span class="c-kanji-rad">${meta.radical}</span> ${meta.shortGloss}</span>
      `;
      btn.addEventListener('mouseenter', () => this._setAvenueHover(ch));
      btn.addEventListener('mouseleave', () => this._setAvenueHover(null));
      btn.addEventListener('click', () => {
        this.selectKanji(ch);
        this.goToDepth(2);
      });
      return btn;
    };

    const makeEdgePill = (pair) => {
      const active = this.graph.isEdgeActive(pair.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `c-edge-pill${active ? '' : ' is-calm'}`;
      btn.dataset.edgeId = pair.id;
      if (!isMobile) {
        const pos = AVENUE_POS.edges[pair.id];
        btn.style.left = `${pos.x}%`;
        btn.style.top = `${pos.y}%`;
      }
      btn.textContent = pair.id;
      btn.title = active ? `${pair.hint} Click to encode & probe this edge.` : `Edge calmed: ${pair.id}`;
      btn.addEventListener('mouseenter', () => {
        this.frontierWhisper.innerHTML = `<span class="k-glyph">${pair.id}</span> · ${pair.hint}`;
      });
      btn.addEventListener('mouseleave', () => this._resetFrontierWhisper());
      btn.addEventListener('click', () => this.enterForge(pair.a));
      return btn;
    };

    const makeCompoundNode = (comp) => {
      const status = this.graph.getCompoundStatus(comp.word);
      const rad = KANJI_GEOMETRY.kanji[comp.primaryKanji].radical;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `c-node c-compound status-${status} rad-${rad}`;
      btn.dataset.nodeId = comp.word;
      btn.dataset.parentKanji = comp.primaryKanji;
      if (!isMobile) {
        const pos = AVENUE_POS.compounds[comp.word];
        btn.style.left = `${pos.x}%`;
        btn.style.top = `${pos.y}%`;
      }
      const tagText = status === 'known' ? 'Known' : status === 'frontier' ? '+1 Frontier' : 'Uncharted';
      btn.innerHTML = `
        <span class="c-comp-word">${comp.word}</span>
        <span class="c-comp-meta">${comp.reading}</span>
        <span class="c-comp-tag">${tagText}</span>
      `;
      btn.addEventListener('mouseenter', () => {
        this._setAvenueHover(comp.primaryKanji);
        this.frontierWhisper.innerHTML = `<span class="k-glyph">${comp.word}</span> (${comp.reading}) — ${comp.meaning} · ${status === 'known' ? 'click to unravel architecture' : 'click to encode & test in plain type'}`;
      });
      btn.addEventListener('mouseleave', () => this._setAvenueHover(null));
      btn.addEventListener('click', () => {
        if (status === 'known') {
          this.selectKanji(comp.primaryKanji);
          this.goToDepth(2);
        } else {
          this.enterForge(comp.primaryKanji, comp.word);
        }
      });
      return btn;
    };

    if (isMobile) {
      const kRow = document.createElement('div');
      kRow.className = 'mobile-kanji-row';
      ['職', '識', '織'].forEach((ch) => kRow.appendChild(makeTowerNode(ch, false)));
      this.constellationNodes.appendChild(kRow);
      this.constellationNodes.appendChild(makeTowerNode('組', true));

      const eRow = document.createElement('div');
      eRow.className = 'mobile-edges-row';
      CONFUSION_PAIRS.forEach((p) => eRow.appendChild(makeEdgePill(p)));
      this.constellationNodes.appendChild(eRow);

      const cGrid = document.createElement('div');
      cGrid.className = 'mobile-compounds-grid';
      COMPOUNDS.forEach((c) => cGrid.appendChild(makeCompoundNode(c)));
      this.constellationNodes.appendChild(cGrid);
    } else {
      ['職', '識', '織'].forEach((ch) => this.constellationNodes.appendChild(makeTowerNode(ch, false)));
      this.constellationNodes.appendChild(makeTowerNode('組', true));
      CONFUSION_PAIRS.forEach((p) => this.constellationNodes.appendChild(makeEdgePill(p)));
      COMPOUNDS.forEach((c) => this.constellationNodes.appendChild(makeCompoundNode(c)));
    }
  }

  _setAvenueHover(kanjiChar) {
    this.hoveredNode = kanjiChar;
    this.constellationField.classList.toggle('has-hover', Boolean(kanjiChar));
    this.constellationNodes.querySelectorAll('.c-node').forEach((node) => {
      if (!kanjiChar) {
        node.classList.remove('is-dimmed');
        return;
      }
      const id = node.dataset.nodeId;
      const parent = node.dataset.parentKanji;
      const related = id === kanjiChar || parent === kanjiChar
        || (kanjiChar === '組' && (id === '組織' || id === '組織図' || id === '織'));
      node.classList.toggle('is-dimmed', !related);
    });

    if (kanjiChar) {
      const k = KANJI_GEOMETRY.kanji[kanjiChar];
      const rad = KANJI_GEOMETRY.radicals[k.radical];
      const unlockCount = this.graph.getUnlockableCompoundsForKanji(kanjiChar).length;
      this.frontierWhisper.innerHTML = `<span class="k-glyph">${kanjiChar}</span> (${k.onyomi}) · <span class="k-glyph">${rad.char}</span> ${rad.name} + <span class="k-glyph">${k.spine}</span> · ${unlockCount > 0 ? `${unlockCount} frontier words ready for belief propagation` : 'all attached compounds sealed'} · click to unravel`;
    } else {
      this._resetFrontierWhisper();
    }
  }

  _resetFrontierWhisper() {
    const t = this.graph.getTelemetry();
    this.frontierWhisper.textContent = t.activeEdges > 0
      ? 'Luminous cyan sound beam unites 3 towers — click any tower to unravel its cavity, or click a +1 word to probe it'
      : 'All confusion edges calmed into gold silk — switch learner state above to explore another frontier';
  }

  _triggerRipple(nx, ny, color = '#4ce8ff') {
    this.ripples.push({ nx, ny, color, radius: 12, alpha: 0.92 });
  }

  // =========================================================
  // DEPTH 2: 核 (UNRAVEL / INHABITED ARCHITECTURE)
  // =========================================================
  selectKanji(char) {
    if (!KANJI_GEOMETRY.kanji[char]) return;
    this._stopStrokePulse();
    this.activeKanji = char;
    this.crumbKanjiLabel.textContent = char;
    this.partAmount = 0;
    this.partSlider.value = '0';
    this._syncAtmosphere();
    this._renderDepth2();
    this.audio.playSlide(KANJI_GEOMETRY.kanji[char].radical);
  }

  _renderDepth2() {
    const k = KANJI_GEOMETRY.kanji[this.activeKanji];
    const rad = KANJI_GEOMETRY.radicals[k.radical];
    const spine = KANJI_GEOMETRY.spines[k.spine];
    const status = this.graph.getKanjiStatus(this.activeKanji);

    // Sibling Spine Slide Rail
    this.siblingRail.innerHTML = '';
    ['織', '識', '職', '組'].forEach((ch) => {
      const m = KANJI_GEOMETRY.kanji[ch];
      const rName = KANJI_GEOMETRY.radicals[m.radical].name;
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `sibling-pill${ch === this.activeKanji ? ' is-active' : ''}`;
      pill.dataset.sibling = ch;
      pill.innerHTML = `
        <span class="sibling-pill-kanji">${ch}</span>
        <span class="sibling-pill-tag">${ch === '組' ? 'Frame' : rName}</span>
      `;
      pill.addEventListener('click', () => this.selectKanji(ch));
      this.siblingRail.appendChild(pill);
    });
    const keyHint = document.createElement('span');
    keyHint.className = 'sibling-hint';
    keyHint.textContent = '← / → slide spine';
    this.siblingRail.appendChild(keyHint);

    // Build Real KanjiVG Layers + Cyan Cavity Outline ("its place, kept open")
    this.archCavityGroup.innerHTML = '';
    this.archLeftGroup.innerHTML = '';
    this.archRightGroup.innerHTML = '';
    this.archLeftGroup.style.color = rad.accent;

    k.strokes.forEach((d, idx) => {
      const isLeft = k.leftIndices.includes(idx);
      const isDay = k.dayIndices.includes(idx);
      const isSpear = idx === k.spearIndex;

      if (isLeft) {
        // Exact KanjiVG cyan cavity ghost kept open in the monolith
        const ghost = document.createElementNS(SVG_NS, 'path');
        ghost.setAttribute('d', d);
        ghost.setAttribute('class', 'cavity-stroke');
        ghost.dataset.cavityGhost = 'true';
        this.archCavityGroup.appendChild(ghost);
      }

      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', d);
      path.dataset.strokeIndex = String(idx);
      path.dataset.kanjiStroke = 'true';

      let cls = 'kanji-stroke ';
      if (isLeft) cls += 'is-left';
      else if (isDay) cls += 'is-day';
      else if (isSpear) cls += 'is-spear';
      else cls += 'is-right';

      path.setAttribute('class', cls);
      if (isLeft) this.archLeftGroup.appendChild(path);
      else this.archRightGroup.appendChild(path);
    });

    this._applyPartTransform();

    this.strokeCounterText.textContent = `Drag left to unravel · let go to return · ${k.strokes.length} strokes (${k.leftIndices.length} + ${k.rightIndices.length})`;
    this.btnPlayStrokesLabel.textContent = `Trace Stroke Pulse · ${k.strokes.length} strokes`;

    this.archKanjiTitle.textContent = k.char;
    this.archOnyomi.textContent = k.onyomi;
    this.archKunyomi.textContent = k.kunyomi || 'shared phonetic family';
    this.archMeaning.textContent = k.meaning;

    const fsrsDays = this.graph.state.fsrs?.[k.char] ?? 1.2;
    this.archStatusPill.textContent = status === 'known' ? `Sealed · S ${fsrsDays}d` : `Frontier · S ${fsrsDays}d`;
    this.archStatusPill.className = `status-pill is-${status === 'known' ? 'known' : 'frontier'}`;

    this.archAnatomy.innerHTML = `
      <span class="anatomy-chip is-radical">
        <span class="anatomy-glyph">${rad.char}</span>
        <span>${rad.name} · ${k.leftIndices.length} strokes</span>
      </span>
      <span class="anatomy-plus">+</span>
      <span class="anatomy-chip is-spine">
        <span class="anatomy-glyph">${spine.char}</span>
        <span>${spine.label} · ${k.rightIndices.length} strokes</span>
      </span>
    `;

    if (this.archCelImg) {
      this.archCelImg.src = k.art;
      this.archCelImg.alt = `${rad.name} world for ${k.char}`;
      this.archCelImg.style.objectPosition = k.char === '織' ? '64% 48%'
        : k.char === '識' ? '50% 62%'
        : k.char === '職' ? '58% 66%'
        : '50% 42%';
    }
    this.archAnchor.textContent = k.anchor;

    const attached = this.graph.getCompoundsForKanji(k.char);
    const knownCount = attached.filter((c) => this.graph.getCompoundStatus(c.word) === 'known').length;
    this.archCompoundsCount.textContent = `${knownCount} / ${attached.length} unlocked`;

    this.archCompoundsGrid.innerHTML = '';
    attached.forEach((comp) => {
      const cStatus = this.graph.getCompoundStatus(comp.word);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `arch-comp-chip status-${cStatus}`;
      chip.innerHTML = `
        <span class="arch-comp-top">
          <span class="arch-comp-word">${comp.word}</span>
          <span class="arch-comp-state">${cStatus === 'known' ? 'Known' : '+1 Edge'}</span>
        </span>
        <span class="arch-comp-reading">${comp.reading}</span>
        <span class="arch-comp-meaning">${comp.meaning}</span>
      `;
      chip.addEventListener('click', () => {
        if (['織', '識', '職'].includes(comp.primaryKanji)) {
          this.enterForge(comp.primaryKanji, comp.word);
        }
      });
      this.archCompoundsGrid.appendChild(chip);
    });

    this.btnArchForgeLabel.innerHTML = k.char === '組'
      ? 'Encode &amp; Probe Family'
      : `Encode &amp; Probe <span class="k-glyph">${k.char}</span>`;
    this.btnArchToggleSeal.textContent = status === 'known' ? 'Reopen Edge' : 'Mark Sealed';
  }

  setPartAmount(amount, syncSlider = true) {
    this.partAmount = Math.max(0, Math.min(1, amount));
    if (syncSlider) this.partSlider.value = String(Math.round(this.partAmount * 100));
    this._applyPartTransform();
  }

  _applyPartTransform() {
    const leftDx = -(this.partAmount * 40);
    const rightDx = this.partAmount * 12;
    this.archLeftGroup.style.transform = `translateX(${leftDx.toFixed(2)}px)`;
    this.archRightGroup.style.transform = `translateX(${rightDx.toFixed(2)}px)`;
    this.archCavityGroup.style.transform = `translateX(${rightDx.toFixed(2)}px)`;

    const isOpen = this.partAmount > 0.06;
    this.archCavityGroup.classList.toggle('is-open', isOpen);
    this.cavityGuide.classList.toggle('is-visible', this.partAmount > 0.14);

    // Draw dynamic luminous braided tension threads stretching from pulled radical across open space to cyan cavity (batch-r5/2-unravel.jpg)
    this.archTensionGroup.innerHTML = '';
    if (this.partAmount > 0.08) {
      const k = KANJI_GEOMETRY.kanji[this.activeKanji];
      const accent = KANJI_GEOMETRY.radicals[k.radical].accent;
      const strands = [
        { y1: 30, y2: 36, sag: 6 },
        { y1: 39, y2: 45, sag: 9 },
        { y1: 48, y2: 53, sag: 12 },
        { y1: 56, y2: 61, sag: 14 },
        { y1: 64, y2: 68, sag: 13 },
        { y1: 73, y2: 75, sag: 10 }
      ];
      const xStart = 35 + leftDx;
      const xEnd = 36 + rightDx;
      const midX = (xStart + xEnd) * 0.5;

      strands.forEach((s, idx) => {
        const p = document.createElementNS(SVG_NS, 'path');
        const sagY = (s.y1 + s.y2) * 0.5 + s.sag * this.partAmount;
        p.setAttribute('d', `M${xStart.toFixed(1)},${s.y1} Q${midX.toFixed(1)},${sagY.toFixed(1)} ${xEnd.toFixed(1)},${s.y2}`);
        p.setAttribute('class', 'tension-strand');
        p.setAttribute('stroke', accent);
        p.setAttribute('stroke-width', idx === 2 || idx === 3 ? '1.4' : '0.9');
        p.setAttribute('opacity', String((0.42 + this.partAmount * 0.52).toFixed(2)));
        p.dataset.tensionThread = 'true';
        this.archTensionGroup.appendChild(p);
      });
    }
  }

  _stopStrokePulse() {
    for (const id of this.strokeTimers) clearTimeout(id);
    this.strokeTimers = [];
    this.isPlayingStrokes = false;
    this.btnPlayStrokes.classList.remove('is-playing');
    document.querySelectorAll('#arch-svg .kanji-stroke').forEach((p) => {
      p.classList.remove('is-dim', 'is-drawing');
      p.style.strokeDasharray = '';
      p.style.strokeDashoffset = '';
      p.style.transition = '';
    });
  }

  playStrokePulse() {
    if (this.isPlayingStrokes) {
      this._stopStrokePulse();
      return;
    }

    const k = KANJI_GEOMETRY.kanji[this.activeKanji];
    const allPaths = Array.from(document.querySelectorAll('#arch-svg path[data-kanji-stroke="true"]'))
      .sort((a, b) => Number(a.dataset.strokeIndex) - Number(b.dataset.strokeIndex));

    if (!allPaths.length) return;
    this.isPlayingStrokes = true;
    this.btnPlayStrokes.classList.add('is-playing');

    allPaths.forEach((p) => {
      p.classList.add('is-dim');
      p.classList.remove('is-drawing');
    });

    const stepMs = 210;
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
        path.style.transition = `stroke-dashoffset ${stepMs * 0.86}ms ease-out`;
        path.style.strokeDashoffset = '0';

        // Silent by default unless user explicitly opted in via Audio toggle
        this.audio.playStroke(idx, k);
        const label = k.strokeLabels?.[idx] || '';
        this.strokeCounterText.textContent = `Stroke ${idx + 1} / ${k.strokes.length}${label ? ` · ${label}` : ''}`;

        const settle = setTimeout(() => path.classList.remove('is-drawing'), stepMs * 0.94);
        this.strokeTimers.push(settle);
      }, idx * stepMs + 40);
      this.strokeTimers.push(t);
    });

    const endTimer = setTimeout(() => {
      this.isPlayingStrokes = false;
      this.btnPlayStrokes.classList.remove('is-playing');
      this.strokeCounterText.textContent = `Complete · ${k.strokes.length} strokes (${k.leftIndices.length} + ${k.rightIndices.length})`;
    }, allPaths.length * stepMs + 260);
    this.strokeTimers.push(endTimer);
  }

  // =========================================================
  // DEPTH 3: 鍛 ("WORLDS ENCODE, PLAIN TYPE TESTS")
  // =========================================================
  enterForge(focusKanji = null, specificWord = null) {
    this.forgeCelebrationArt = null;
    document.body.classList.remove('forge-celebrating', 'forge-probe-mode');
    this.goToDepth(3);
    this._loadNextForgeChallenge(focusKanji, specificWord);
  }

  _renderForgeTelemetry() {
    const t = this.graph.getTelemetry();
    this.forgeStreak.textContent = `${t.streak}`;
    this.forgeTerritory.textContent = `${t.territoryPct}%`;
    this.forgeEdges.textContent = String(t.activeEdges);
  }

  _loadNextForgeChallenge(focusKanji = null, specificWord = null) {
    this.forgePhase = 'encode';
    this.forgeEncoded = false;
    this.forgeProbeDone = false;
    this.forgeCelebrationArt = null;
    document.body.classList.remove('forge-celebrating', 'forge-probe-mode');
    this._syncAtmosphere();

    let next = null;
    if (specificWord && COMPOUND_BY_WORD[specificWord]) {
      const c = COMPOUND_BY_WORD[specificWord];
      next = { ...c, isRematch: false, compStatus: this.graph.getCompoundStatus(c.word) };
    } else {
      const queue = this.graph.getForgeQueue(focusKanji);
      next = queue.find((item) => !this.forgeChallenge || item.word !== this.forgeChallenge.word) || queue[0];
    }

    this.forgeChallenge = next;
    this.forgeTempoStart = performance.now();

    // Update 2-phase bar
    this.phaseStepEncode.className = 'phase-step is-active';
    this.phaseStepProbe.className = 'phase-step';
    this.forgeEncodePanel.classList.remove('is-hidden');
    this.forgeProbePanel.classList.add('is-hidden');
    this.btnToPlainProbe.classList.add('is-hidden');
    this.btnForgeNext.classList.add('is-hidden');

    // Phase A prompt
    const chars = Array.from(next.word);
    this.forgeWordPrompt.innerHTML = chars.map((ch, i) => (
      i === next.slotIndex ? '<span class="prompt-slot" id="forge-slot-char">?</span>' : ch
    )).join('');

    this.forgeTag.textContent = next.isRematch
      ? 'STEP 1 · REMATCH WORLD ENCODING — DOES NOT MOVE SCHEDULE YET'
      : 'STEP 1 · ENCODE IN WORLD — DOES NOT MOVE SCHEDULE YET';

    this.forgeReading.textContent = next.reading;
    this.forgeMeaning.textContent = next.meaning;

    this._renderForgeSpine();
    this.forgeRadicalGroup.innerHTML = '';
    this.forgeChamber.classList.remove('is-filled', 'is-correct', 'is-wrong');

    this.forgeFeedback.className = 'forge-feedback';
    this.feedbackHeadline.textContent = 'Seat the radical that belongs inside the cyan cavity';
    this.feedbackSub.textContent = 'Encoding builds structural clarity — then Plain-Type Probe tests it to move FSRS';

    this.vesselBtns.forEach((b) => { b.disabled = false; });
    this._renderForgeTelemetry();
  }

  _renderForgeSpine() {
    const spine = KANJI_GEOMETRY.spines['戠'];
    this.forgeSpineGroup.innerHTML = '';
    spine.strokes.forEach((d, idx) => {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', d);
      let cls = 'kanji-stroke ';
      if (spine.dayIndices.includes(idx)) cls += 'is-day';
      else if (idx === spine.spearIndex) cls += 'is-spear';
      else cls += 'is-right';
      path.setAttribute('class', cls);
      this.forgeSpineGroup.appendChild(path);
    });
  }

  _renderForgeRadical(kanjiChar, muted = false) {
    const k = KANJI_GEOMETRY.kanji[kanjiChar];
    const rad = KANJI_GEOMETRY.radicals[k.radical];
    this.forgeRadicalGroup.innerHTML = '';
    this.forgeRadicalGroup.style.color = rad.accent;
    k.leftIndices.forEach((strokeIdx) => {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', k.strokes[strokeIdx]);
      path.setAttribute('class', 'kanji-stroke is-left');
      path.style.stroke = muted ? '#8f7068' : rad.accent;
      this.forgeRadicalGroup.appendChild(path);
    });
  }

  // STEP A: World Encoding (structural clarity only — NEVER updates FSRS!)
  _submitEncodeChoice(radicalChar) {
    if (this.forgePhase !== 'encode' || this.forgeEncoded || !this.forgeChallenge) return;

    const targetKanji = this.forgeChallenge.primaryKanji;
    const expectedRadical = KANJI_GEOMETRY.kanji[targetKanji].radical;
    const chosenKanji = radicalChar === '糸' ? '織' : radicalChar === '言' ? '識' : '職';

    if (radicalChar === expectedRadical) {
      this.forgeEncoded = true;
      this.vesselBtns.forEach((b) => { b.disabled = true; });

      const artMap = { '糸': 'ito', '言': 'gen', '耳': 'mimi' };
      this.forgeCelebrationArt = { art: artMap[radicalChar], rad: radicalChar };
      document.body.classList.add('forge-celebrating');
      this._syncAtmosphere();

      this._renderForgeRadical(targetKanji, false);
      this.forgeChamber.classList.add('is-filled', 'is-correct');

      const slotEl = document.getElementById('forge-slot-char');
      if (slotEl) {
        slotEl.textContent = targetKanji;
        slotEl.classList.add('is-filled');
      }

      this.audio.playSeatLock(radicalChar);

      // Notice: Territory & FSRS DO NOT MOVE YET — enforcing Law 1 ("Worlds encode, plain type tests")!
      this.forgeFeedback.className = 'forge-feedback is-encoded';
      this.feedbackHeadline.innerHTML = `<span class="k-glyph">${targetKanji}</span> encoded in world — FSRS schedule still unmoved`;
      this.feedbackSub.textContent = 'Now prove uncued recognition in Plain Mincho Type to seal mastery & unlock +1 territory';
      this.btnToPlainProbe.classList.remove('is-hidden');
    } else {
      this.audio.playForgeMiss();
      this._renderForgeRadical(chosenKanji, true);
      this.forgeChamber.classList.remove('is-wrong');
      void this.forgeChamber.offsetWidth;
      this.forgeChamber.classList.add('is-filled', 'is-wrong');

      const slip = this.graph.recordConfusion(targetKanji, chosenKanji, this.forgeChallenge.word);
      const chosenMeta = KANJI_GEOMETRY.kanji[chosenKanji];
      this.forgeFeedback.className = 'forge-feedback is-error';
      this.feedbackHeadline.innerHTML = `That formed <span class="k-glyph">${chosenKanji}</span> (${chosenMeta.shortGloss}) — look for ${this.forgeChallenge.reading}`;
      this.feedbackSub.innerHTML = `<span class="k-glyph">${slip.pairId}</span> edge logged · ${slip.hint}`;
      this._renderForgeTelemetry();

      setTimeout(() => {
        if (!this.forgeEncoded && this.forgePhase === 'encode') {
          this.forgeChamber.classList.remove('is-filled', 'is-wrong');
        }
      }, 860);
    }
  }

  // STEP B: Drop all art & color lamps → Uncued Plain Mincho Type Probe (ONLY step that moves FSRS!)
  _enterPlainTypeProbe() {
    if (!this.forgeChallenge) return;
    this.forgePhase = 'probe';
    this.forgeProbeDone = false;

    document.body.classList.remove('forge-celebrating');
    document.body.classList.add('forge-probe-mode');

    this.phaseStepEncode.className = 'phase-step is-done';
    this.phaseStepProbe.className = 'phase-step is-active';
    this.forgeEncodePanel.classList.add('is-hidden');
    this.forgeProbePanel.classList.remove('is-hidden');
    this.btnToPlainProbe.classList.add('is-hidden');
    this.btnForgeNext.classList.add('is-hidden');

    const c = this.forgeChallenge;
    const maskedWord = Array.from(c.word).map((ch, idx) => (
      idx === c.slotIndex ? '<span class="plain-blank" id="probe-blank-slot">　</span>' : ch
    )).join('');

    this.probeSentence.innerHTML = c.snippet.replace(c.word, maskedWord);
    this.probeReading.textContent = c.reading;
    this.probeMeaning.textContent = c.meaning;

    this.probeChoiceBtns.forEach((btn) => {
      btn.disabled = false;
      btn.classList.remove('is-correct', 'is-wrong');
    });

    this.forgeFeedback.className = 'forge-feedback';
    this.feedbackHeadline.textContent = 'Plain-Type FSRS Probe — zero color lamps, zero artwork hints';
    this.feedbackSub.textContent = 'Select the exact kanji in plain Mincho type (keys 1 · 2 · 3) to update FSRS & belief propagation';
  }

  _submitPlainProbeChoice(chosenKanji) {
    if (this.forgePhase !== 'probe' || this.forgeProbeDone || !this.forgeChallenge) return;

    const targetKanji = this.forgeChallenge.primaryKanji;
    const clickedBtn = this.probeChoiceBtns.find((b) => b.dataset.probeChoice === chosenKanji);

    if (chosenKanji === targetKanji) {
      this.forgeProbeDone = true;
      this.probeChoiceBtns.forEach((b) => { b.disabled = true; });
      if (clickedBtn) clickedBtn.classList.add('is-correct');

      const blank = document.getElementById('probe-blank-slot');
      if (blank) blank.textContent = targetKanji;

      // ONLY passing Plain-Type Probe updates FSRS mastery & Belief-Propagation +1 unlocks!
      const ripple = this.graph.resolveEdge(targetKanji, this.forgeChallenge.word);
      this.audio.playForgeSuccess(this.graph.state.streak);
      this._renderForgeTelemetry();
      this.phaseStepProbe.className = 'phase-step is-done';

      const unlockedList = ripple.newlyUnlocked.length > 0
        ? ripple.newlyUnlocked.join(' · ')
        : this.forgeChallenge.word;

      this.forgeFeedback.className = 'forge-feedback is-success';
      this.feedbackHeadline.innerHTML = `<span class="k-glyph">${targetKanji}</span> SEALED IN PLAIN TYPE · FSRS ${ripple.prevStability}d → ${ripple.nextStability}d · Territory ${ripple.prevTerritory}% → ${ripple.nextTerritory}%`;
      this.feedbackSub.innerHTML = `Belief propagation illuminated: <span class="ripple-words">${unlockedList}</span>`;

      this.btnForgeNext.classList.remove('is-hidden');
      this.activeKanji = targetKanji;
      this.crumbKanjiLabel.textContent = targetKanji;
    } else {
      this.audio.playForgeMiss();
      if (clickedBtn) clickedBtn.classList.add('is-wrong');
      const slip = this.graph.recordConfusion(targetKanji, chosenKanji, this.forgeChallenge.word);
      this.forgeFeedback.className = 'forge-feedback is-error';
      this.feedbackHeadline.innerHTML = `Plain-type slip: <span class="k-glyph">${chosenKanji}</span> vs target — FSRS unmoved, try again`;
      this.feedbackSub.innerHTML = `<span class="k-glyph">${slip.pairId}</span> edge strengthened · ${slip.hint}`;
      this._renderForgeTelemetry();
    }
  }

  // =========================================================
  // AMBIENT RAIN + AVENUE CYAN SOUND BEAM CANVAS
  // =========================================================
  _initCanvases() {
    this._resizeCanvases();
    this.raindrops = Array.from({ length: 58 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      len: 14 + Math.random() * 24,
      speed: 2.0 + Math.random() * 2.6,
      alpha: 0.05 + Math.random() * 0.1
    }));
  }

  _resizeCanvases() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.ambientCanvas.width = Math.floor(window.innerWidth * dpr);
    this.ambientCanvas.height = Math.floor(window.innerHeight * dpr);

    if (this.constellationField) {
      const rect = this.constellationField.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.constellationCanvas.width = Math.floor(rect.width * dpr);
        this.constellationCanvas.height = Math.floor(rect.height * dpr);
      }
    }
  }

  _startAnimationLoop() {
    const tick = (now) => {
      this._drawAmbientRain();
      if (this.depth === 1 && window.innerWidth > 820) {
        this._drawAvenueCanvas(now);
      }
      if (this.depth === 3 && this.forgePhase === 'encode' && !this.forgeEncoded) {
        this._drawForgeTempo(now);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  _drawAmbientRain() {
    const ctx = this.ambientCanvas.getContext('2d');
    const w = this.ambientCanvas.width;
    const h = this.ambientCanvas.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.lineWidth = 1;
    for (const drop of this.raindrops) {
      ctx.strokeStyle = `rgba(148, 206, 238, ${drop.alpha})`;
      ctx.beginPath();
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - drop.len * 0.16, drop.y + drop.len);
      ctx.stroke();

      drop.y += drop.speed;
      drop.x -= drop.speed * 0.16;
      if (drop.y > window.innerHeight + 30) {
        drop.y = -30;
        drop.x = Math.random() * (window.innerWidth + 120);
      }
    }
    ctx.restore();
  }

  _drawAvenueCanvas(now) {
    const canvas = this.constellationCanvas;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    if (w <= 0 || h <= 0) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(dpr, dpr);

    const pt = (p) => ({ x: (p.x / 100) * w, y: (p.y / 100) * h });
    const t = now * 0.0022;

    const tShoku = pt(AVENUE_POS.towers['職']);
    const tShiki = pt(AVENUE_POS.towers['識']);
    const tOri   = pt(AVENUE_POS.towers['織']);

    // 1. CANONICAL LUMINOUS CYAN 戠 SOUND-WAVE BEAM piercing all three towers (batch-r5/3-avenue.jpg)
    const beamY = (x) => {
      const norm = x / w;
      const base = tShoku.y - Math.sin(norm * Math.PI) * 14;
      return base + Math.sin(norm * 14 - t * 2.2) * 9 + Math.cos(norm * 7 + t) * 4;
    };

    // Soft outer cyan halo wave
    ctx.save();
    ctx.beginPath();
    for (let x = w * 0.04; x <= w * 0.96; x += 6) {
      const y = beamY(x);
      if (x === w * 0.04) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(76, 232, 255, 0.24)';
    ctx.lineWidth = 10;
    ctx.stroke();

    // Crisp luminous inner cyan sound-wave core
    ctx.strokeStyle = '#4ce8ff';
    ctx.shadowColor = '#4ce8ff';
    ctx.shadowBlur = 16;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Secondary harmonic thread
    ctx.beginPath();
    for (let x = w * 0.06; x <= w * 0.94; x += 8) {
      const norm = x / w;
      const y = tShoku.y - Math.sin(norm * Math.PI) * 14 + Math.cos(norm * 18 - t * 1.8) * 6;
      if (x === w * 0.06) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.shadowBlur = 6;
    ctx.strokeStyle = 'rgba(155, 243, 255, 0.45)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();

    // 2. Compound belief-propagation spokes from each tower
    for (const [word, pos] of Object.entries(AVENUE_POS.compounds)) {
      const from = pt(AVENUE_POS.towers[pos.parent]);
      const to = pt(pos);
      const status = this.graph.getCompoundStatus(word);
      const rad = KANJI_GEOMETRY.kanji[pos.parent].radical;
      const accent = KANJI_GEOMETRY.radicals[rad].accent;
      const dimmed = this.hoveredNode && this.hoveredNode !== pos.parent && !(this.hoveredNode === '組' && pos.bridge === '組');

      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.quadraticCurveTo((from.x + to.x) * 0.5, (from.y + to.y) * 0.5, to.x, to.y);

      if (status === 'known') {
        ctx.strokeStyle = 'rgba(237, 195, 108, 0.62)';
        ctx.lineWidth = 1.7;
        ctx.setLineDash([]);
      } else if (status === 'frontier') {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 5]);
        ctx.lineDashOffset = -t * 10;
      } else {
        ctx.strokeStyle = 'rgba(132, 168, 202, 0.24)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 6]);
      }

      ctx.globalAlpha = dimmed ? 0.18 : 0.85;
      ctx.stroke();

      // Braided vermilion thread linking companion 組 to 組織 / 織
      if (pos.bridge) {
        const bFrom = pt(AVENUE_POS.towers[pos.bridge]);
        ctx.beginPath();
        ctx.moveTo(bFrom.x, bFrom.y);
        ctx.lineTo(to.x, to.y);
        ctx.strokeStyle = 'rgba(255, 54, 41, 0.44)';
        ctx.lineWidth = 1.3;
        ctx.setLineDash([]);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // Braided crimson cord connecting 組 directly to 織 tower
    const tKumi = pt(AVENUE_POS.towers['組']);
    ctx.beginPath();
    ctx.moveTo(tKumi.x, tKumi.y);
    ctx.quadraticCurveTo((tKumi.x + tOri.x) * 0.5 + 16, (tKumi.y + tOri.y) * 0.5, tOri.x, tOri.y);
    ctx.strokeStyle = 'rgba(255, 54, 41, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 3. Live Confusion Tension Arcs between sibling towers
    for (const pair of CONFUSION_PAIRS) {
      const pA = pt(AVENUE_POS.towers[pair.a]);
      const pB = pt(AVENUE_POS.towers[pair.b]);
      const ctrl = pt(AVENUE_POS.edges[pair.id]);
      const tension = this.graph.getEdgeTension(pair.id);
      const active = this.graph.isEdgeActive(pair.id);

      const ctrlY = pair.id === '職↔織' ? ctrl.y + 42 : ctrl.y - 44;

      if (active) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + pair.id.length);
        ctx.beginPath();
        ctx.moveTo(pA.x, pA.y);
        ctx.quadraticCurveTo(ctrl.x, ctrlY, pB.x, pB.y);
        ctx.strokeStyle = `rgba(255, 54, 41, ${(0.34 + tension * 0.42) * (0.75 + 0.25 * pulse)})`;
        ctx.lineWidth = 2.2 + pulse * 1.2;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(pA.x, pA.y);
        ctx.quadraticCurveTo(ctrl.x, ctrlY, pB.x, pB.y);
        ctx.strokeStyle = 'rgba(237, 195, 108, 0.34)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    // 4. Belief-Propagation Ripple Rings
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      ctx.beginPath();
      ctx.arc(r.nx * w, r.ny * h, r.radius, 0, Math.PI * 2);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = r.alpha;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      r.radius += 5.5;
      r.alpha *= 0.94;
      if (r.alpha < 0.02) this.ripples.splice(i, 1);
    }

    ctx.restore();
  }

  _drawForgeTempo(now) {
    const elapsed = (now - this.forgeTempoStart) % 10000;
    const progress = elapsed / 10000;
    const circumference = 2 * Math.PI * 118;
    this.tempoArc.style.strokeDashoffset = String((circumference * (1 - progress)).toFixed(1));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__sakai = new SakaiApp();
});
