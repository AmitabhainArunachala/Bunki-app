// BUNKI Living World — Silent-by-Default Japanese Foley & Voice Bridge
// Uses Bunki's paired voice / LiveVoiceBridge when available, gracefully falling back to ja-JP SpeechSynthesis.

import { LiveVoiceBridge } from '../modules/live-voice-bridge.mjs';

export class LwAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.voice = new LiveVoiceBridge();
    this.paired = false;
    this.nodes = [];
    this.hasSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window;
  }
  async init() {
    this.paired = await this.voice.init().catch(() => false);
    return this.paired || this.hasSpeech;
  }
  _ctx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }
  setEnabled(on) {
    this.enabled = Boolean(on);
    if (!this.enabled) this.stop();
    else this._ctx();
    return this.enabled;
  }
  stop() {
    for (const n of this.nodes) { try { n.stop?.(); n.disconnect?.(); } catch { /* ignore */ } }
    this.nodes = [];
  }
  playWoodblock(pitch = 600, vol = 0.08) {
    if (!this.enabled) return;
    const ctx = this._ctx(); if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(pitch, t);
    o.frequency.exponentialRampToValueAtTime(pitch * 0.62, t + 0.065);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + 0.1);
  }
  playKoto(idx = 0, vol = 0.09) {
    if (!this.enabled) return;
    const ctx = this._ctx(); if (!ctx) return;
    const freq = [293.66, 329.63, 392.0, 440.0, 493.88, 587.33][idx % 6];
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); const f = ctx.createBiquadFilter(); const g = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(freq, t);
    f.type = 'lowpass'; f.frequency.setValueAtTime(2000, t); f.frequency.exponentialRampToValueAtTime(420, t + 0.9);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    o.connect(f).connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + 1.15);
  }
  playCue(effect) {
    if (!this.enabled) return;
    const ctx = this._ctx(); if (!ctx) return;
    this.stop();
    if (effect === 'sun') {
      [0, 2, 3, 5].forEach((n, i) => setTimeout(() => this.playKoto(n, 0.07), i * 150));
    } else if (effect === 'heart') {
      this.playWoodblock(170, 0.10);
      setTimeout(() => this.playKoto(1, 0.08), 260);
    } else if (effect === 'grain') {
      [0, 140, 280].forEach((ms, i) => setTimeout(() => this.playWoodblock(760 + i * 80, 0.05), ms));
    } else {
      const t = ctx.currentTime;
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(effect === 'water' ? 392 : 220, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.07, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 2.3);
      this.nodes.push(o);
    }
  }
  async speak(text) {
    if (!text) return false;
    // the voice said it only when the bridge says so; a sentence it could not make falls to the device voice
    if (this.paired) { try { if (await this.voice.speak(text)) return true; } catch { /* fallback */ } }
    if (this.hasSpeech) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'ja-JP'; u.rate = 0.92;
        const ja = (window.speechSynthesis.getVoices?.() || []).find((v) => /ja/i.test(v.lang));
        if (ja) u.voice = ja;
        window.speechSynthesis.speak(u);
        return true;
      } catch { return false; }
    }
    return false;
  }
  destroy() {
    this.stop();
    try { this.ctx?.close?.(); } catch { /* ignore */ }
    this.ctx = null;
  }
}
