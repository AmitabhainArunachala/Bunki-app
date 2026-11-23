// Procedural Shibui Japanese Acoustic Engine (Web Audio API, zero external assets)
// Synthesizes koto plucks, wooden tsuzumi taps, breathy shakuhachi chimes, and taiko resonance.

// Hirajoshi / In-sen Japanese pentatonic scale in Hz (D4..A5)
const PENTATONIC = [
  293.66, // D4
  311.13, // Eb4
  392.00, // G4
  440.00, // A4
  523.25, // C5
  587.33, // D5
  622.25, // Eb5
  783.99, // G5
  880.00  // A5
];

export class SakaiAudioSynth {
  constructor() {
    this.ctx = null;
    // Honors music-needs-an-ear: strictly silent by default unless learner explicitly toggles audio on.
    this.enabled = false;
    this.master = null;
  }

  _ensureContext() {
    if (!this.enabled) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.28;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.enabled ? 0.28 : 0.0001, this.ctx.currentTime, 0.04);
    }
  }

  isEnabled() {
    return this.enabled;
  }

  // Koto pluck: triangle + quiet 2nd harmonic through lowpass filter with subtle pitch glide
  _playKoto(freq, now, duration = 0.42, gainAmt = 0.34, bright = 1.0) {
    const ctx = this._ensureContext();
    if (!ctx) return;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq * 1.018, now);
    osc1.frequency.exponentialRampToValueAtTime(freq, now + 0.045);
    osc2.frequency.setValueAtTime(freq * 2, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200 * bright, now);
    filter.frequency.exponentialRampToValueAtTime(520, now + duration);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainAmt, now + 0.009);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const h2Gain = ctx.createGain();
    h2Gain.gain.value = 0.22 * bright;

    osc1.connect(filter);
    osc2.connect(h2Gain);
    h2Gain.connect(filter);
    filter.connect(env);
    env.connect(this.master);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.04);
    osc2.stop(now + duration + 0.04);
  }

  // Soft wooden tsuzumi / mokugyo tap for stone spine strokes
  _playWoodTap(freq, now, gainAmt = 0.26) {
    const ctx = this._ensureContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.45, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.085);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainAmt, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(env);
    env.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  // Breathy shakuhachi glass chime for 日 inner window strokes
  _playWindowChime(freq, now, gainAmt = 0.22) {
    const ctx = this._ensureContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainAmt, now + 0.045);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);

    osc.connect(env);
    env.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.56);
  }

  // Resonant taiko strike for the sweeping diagonal of 戈 or Forge lock
  _playTaiko(now, gainAmt = 0.48, pitch = 112) {
    const ctx = this._ensureContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch * 1.55, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.52, now + 0.34);

    filter.type = 'lowpass';
    filter.frequency.value = 340;

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainAmt, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.master);

    osc.start(now);
    osc.stop(now + 0.5);
  }

  /**
   * Plays an exact acoustic stroke tone mapped to the stroke's architectural role.
   */
  playStroke(index, meta) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const isLeft = meta.leftIndices.includes(index);
    const isDay = meta.dayIndices.includes(index);
    const isSpear = index === meta.spearIndex;

    if (isSpear) {
      this._playTaiko(now, 0.44, 118);
      this._playKoto(PENTATONIC[5], now + 0.015, 0.55, 0.24, 1.15);
      return;
    }

    if (isLeft) {
      const degree = index % 6;
      const baseNote = PENTATONIC[degree + 1];
      if (meta.radical === '糸') {
        this._playKoto(baseNote, now, 0.42, 0.34, 1.05);
      } else if (meta.radical === '言') {
        this._playKoto(baseNote * 1.06, now, 0.46, 0.32, 1.3);
      } else {
        // 耳 cerulean water-drop resonance
        this._playWindowChime(baseNote * 1.5, now, 0.26);
        this._playKoto(baseNote, now, 0.32, 0.22, 1.15);
      }
      return;
    }

    if (isDay) {
      const dayOffset = meta.dayIndices.indexOf(index);
      const chimeFreq = PENTATONIC[(dayOffset + 4) % PENTATONIC.length];
      this._playWindowChime(chimeFreq, now, 0.24);
      return;
    }

    // Standard stone spine strokes: crisp wooden percussion
    const tapFreq = 260 + ((index * 37) % 140);
    this._playWoodTap(tapFreq, now, 0.26);
  }

  // Crisp wooden joinery + koto resonance when radical locks into stone cavity
  playSeatLock(radical = '糸') {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const root = radical === '糸' ? 392.0 : radical === '言' ? 440.0 : 523.25;
    this._playWoodTap(310, now, 0.32);
    this._playKoto(root, now + 0.025, 0.52, 0.32, 1.1);
  }

  // Luminous harmonic chord when a Forge duel succeeds
  playForgeSuccess(streak = 1) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const shift = Math.min(streak - 1, 3);
    this._playTaiko(now, 0.46, 108);
    this._playKoto(PENTATONIC[0 + shift], now + 0.02, 0.65, 0.34, 1.15);
    this._playKoto(PENTATONIC[2 + shift], now + 0.09, 0.68, 0.30, 1.2);
    this._playKoto(PENTATONIC[4 + shift], now + 0.17, 0.78, 0.28, 1.25);
  }

  // Soft hyoshigi woodblock double-clack on mismatch
  playForgeMiss() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._playWoodTap(230, now, 0.30);
    this._playWoodTap(178, now + 0.095, 0.26);
  }

  // Subtle spine-slide whisper
  playSlide(radical = '糸') {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const note = radical === '糸' ? PENTATONIC[2] : radical === '言' ? PENTATONIC[3] : PENTATONIC[5];
    this._playKoto(note, now, 0.34, 0.2, 0.95);
  }

  // Subtle depth transition pulse
  playZoom(inward = true) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const f1 = inward ? PENTATONIC[2] : PENTATONIC[4];
    const f2 = inward ? PENTATONIC[4] : PENTATONIC[2];
    this._playWindowChime(f1, now, 0.14);
    this._playWindowChime(f2, now + 0.07, 0.12);
  }
}
