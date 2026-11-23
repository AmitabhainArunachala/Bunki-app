// BUNKI · 青 (AO) — Tactile Web Audio Japanese Foley & Voice Bridge
// STRICTLY SILENT BY DEFAULT: zero audio plays until the learner explicitly clicks Sound, Watch, or Voice!
// Synthesizes subtle organic Japanese acoustic textures (spring water, breeze chime, koto pluck,
// temple bowl, cherry woodblock click) + paired ElevenLabs / browser ja-JP speech synthesis fallback.

import { LiveVoiceBridge } from '../../sakai/engine/live-voice-bridge.mjs';

export class AoAudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.voice = new LiveVoiceBridge();
    this.voicePaired = false;
    this._ambientNodes = [];
    this._speechAvailable = typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  async initVoice() {
    this.voicePaired = await this.voice.init().catch(() => false);
    return this.voicePaired || this._speechAvailable;
  }

  hasAnyVoice() {
    return this.voicePaired || this._speechAvailable;
  }

  _ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    if (!this.enabled) this.stopAmbient();
    else this._ensureCtx();
    return this.enabled;
  }

  stopAmbient() {
    for (const node of this._ambientNodes) {
      try {
        node.stop?.();
        node.disconnect?.();
      } catch {
        /* already stopped */
      }
    }
    this._ambientNodes = [];
  }

  // Tactile cherry-woodblock click (for placing a carved radical or flipping layers)
  playWoodblock(pitch = 620, gainVal = 0.09) {
    if (!this.enabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.62, now + 0.065);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainVal, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  // Warm Japanese koto pentatonic pluck (D4, E4, G4, A4, B4, D5)
  playKoto(noteIdx = 0, gainVal = 0.11) {
    if (!this.enabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const notes = [293.66, 329.63, 392.0, 440.0, 493.88, 587.33];
    const freq = notes[noteIdx % notes.length];
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0, now);

    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(2200, now);
    filt.frequency.exponentialRampToValueAtTime(420, now + 0.9);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);

    osc.connect(filt);
    osc2.connect(filt);
    filt.connect(g).connect(ctx.destination);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 1.2);
    osc2.stop(now + 1.2);
  }

  // Play gentle element-matched 3-second foley cue for the active compound vignette!
  playElementCue(effect) {
    if (!this.enabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    this.stopAmbient();
    const now = ctx.currentTime;

    if (effect === 'water') {
      // Soft filtered Kyoto brook shimmer + two crystal droplets
      const bufSize = ctx.sampleRate * 2.4;
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * 0.4;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1150, now);
      bp.Q.value = 2.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.055, now + 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.3);
      src.connect(bp).connect(g).connect(ctx.destination);
      src.start(now);
      src.stop(now + 2.35);
      this._ambientNodes.push(src);
      setTimeout(() => this.playKoto(4, 0.06), 180);
      setTimeout(() => this.playKoto(5, 0.05), 520);
    } else if (effect === 'sun') {
      // Bright morning arpeggio (open sky breeze)
      [0, 2, 3, 5].forEach((n, i) => setTimeout(() => this.playKoto(n, 0.075), i * 160));
    } else if (effect === 'heart') {
      // Warm double pulse + mellow low resonance
      this.playWoodblock(170, 0.11);
      setTimeout(() => this.playWoodblock(148, 0.08), 240);
      setTimeout(() => this.playKoto(1, 0.08), 320);
    } else if (effect === 'grain') {
      // Crisp light wooden mortar rhythm + refined high harmonic
      [0, 140, 290].forEach((ms, i) => setTimeout(() => this.playWoodblock(780 + i * 90, 0.055), ms));
      setTimeout(() => this.playKoto(5, 0.08), 420);
    } else {
      // Temple singing bowl (静か — serene sustained overtone)
      const osc = ctx.createOscillator();
      const over = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      over.type = 'sine';
      over.frequency.setValueAtTime(608, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.085, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
      osc.connect(g).connect(ctx.destination);
      over.connect(g);
      osc.start(now);
      over.start(now);
      osc.stop(now + 2.9);
      over.stop(now + 2.9);
      this._ambientNodes.push(osc, over);
    }
  }

  // Real Japanese voice: prefers paired ElevenLabs voice bridge, gracefully falls back to browser ja-JP TTS
  async speakJapanese(text) {
    if (!text) return false;
    if (this.voicePaired) {
      try {
        await this.voice.speak(text);
        return true;
      } catch {
        /* fallback below */
      }
    }
    if (this._speechAvailable) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'ja-JP';
        u.rate = 0.92;
        const voices = window.speechSynthesis.getVoices?.() || [];
        const ja = voices.find((v) => /ja/i.test(v.lang));
        if (ja) u.voice = ja;
        window.speechSynthesis.speak(u);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}
