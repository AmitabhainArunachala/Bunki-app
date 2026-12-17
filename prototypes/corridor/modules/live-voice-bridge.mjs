// Real Paired Preloaded Voice Bridge for Bunki (Living World & voice-enabled modules)
// Connects natively to Bunki's shared-study-voice.mjs when paired on the same origin.
// Unpaired: 100% silent, zero network calls, zero fake speechSynthesis, zero synth tones.
// An explicitly opted-in local QA page may instead use the frozen manual Study adapter it supplies.
import { resolveManualPassage } from './voice-seam.mjs';
import { sha256 } from './nihongo-speech/schema/event.mjs';

const isBytes = (value) => Object.prototype.toString.call(value) === '[object Uint8Array]';

function decodeBase64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** A frozen, read-only view of the manual Study adapter, still bound to the capability it was opened with. */
function manualStudyAdapter(study, client) {
  return Object.freeze({
    manualPassage: true,
    web: true,
    speak(key, input, options = {}) {
      const current = resolveManualPassage(globalThis);
      if (!current || current.client !== client || current.study !== study) {
        return Promise.resolve({ ok: false, error: 'not-paired' });
      }
      return study.speak(key, input, options);
    },
  });
}

export class LiveVoiceBridge {
  constructor() {
    this.ready = false;
    this.paired = false;
    this.voice = null;
    this.createSpeechInput = null;
    this.SPEAK_PROFILE = null;
    this.voiceKeyFor = null;
    this.audioCtx = null;
    this.currentSource = null;
    this.prefetchController = null;
    this.speaking = false;
    this.listeners = new Set();
    this.manual = false;
    this.manualClient = null;
    this.manualSource = null;
    this.manualStudy = null;
    this.epoch = 0;
    this.pending = null;
    this.pagehide = null;
    this.disposed = false;
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    for (const fn of this.listeners) fn({ paired: this.paired, speaking: this.speaking });
  }

  async init() {
    try {
      const [voiceMod, inputMod, keysMod, textMod] = await Promise.all([
        import('./shared-study-voice.mjs'),
        import('./nihongo-speech/audio/speech-input.mjs'),
        import('./nihongo-speech/audio/speak-keys.mjs'),
        import('./nihongo-speech/audio/speech-text.mjs')
      ]);

      if (this.disposed) return false;
      this.createSpeechInput = inputMod.createSpeechInput;
      this.SPEAK_PROFILE = keysMod.SPEAK_PROFILE;
      this.voiceKeyFor = textMod.voiceKeyFor;

      // The manual capability is checked first and, when present, the device token store is never opened: the QA page
      // must not borrow a pairing or expose the release configuration.
      const manual = resolveManualPassage(globalThis);
      if (manual) {
        this.manual = true;
        this.manualClient = manual.client;
        this.manualSource = manual.study;
        this.manualStudy = manualStudyAdapter(manual.study, manual.client);
      } else if (typeof voiceMod.openBunkiStudyVoice === 'function') {
        const opened = await voiceMod.openBunkiStudyVoice();
        if (this.disposed) return false;
        if (opened) {
          this.voice = opened;
          this.paired = true;
        }
      }

      if (!this.pagehide && typeof window?.addEventListener === 'function') {
        this.pagehide = () => this.stop();
        window.addEventListener('pagehide', this.pagehide);
      }
    } catch {
      // Standalone or unpaired origin: stay cleanly silent with zero console noise
      this.voice = null;
      this.paired = false;
    } finally {
      this.ready = true;
      this._emit();
    }
    return this.paired;
  }

  _buildRequest(text, kind = 'word') {
    if (!this.createSpeechInput || !this.SPEAK_PROFILE || !this.voiceKeyFor) return null;
    const clean = String(text || '').trim();
    if (!clean) return null;
    const slug = clean.slice(0, 64).replace(/\s+/g, '');
    const target = this.voiceKeyFor(kind === 'sentence' ? 'article' : 'word', `sakai-${slug}`);
    const speechInput = this.createSpeechInput({
      segments: [{ language: 'ja', text: clean, pronunciationDirectives: [] }],
      profile: this.SPEAK_PROFILE
    });
    return { target, speechInput };
  }

  /** The same stable, opaque per-entry voice for a word and its sentence, with the full printed Japanese as input. */
  _manualRequest(text, cardKey) {
    if (!this.createSpeechInput || !this.SPEAK_PROFILE) return null;
    const clean = String(text ?? '');
    if (!clean.trim() || typeof cardKey !== 'string' || !cardKey) return null;
    try {
      const speechInput = this.createSpeechInput({
        segments: [{ language: 'ja', text: clean, pronunciationDirectives: [] }],
        profile: this.SPEAK_PROFILE
      });
      return { target: `word:lw.${sha256(cardKey)}`, speechInput };
    } catch {
      return null;
    }
  }

  _stillManual() {
    const current = resolveManualPassage(globalThis);
    return !!current && current.client === this.manualClient && current.study === this.manualSource;
  }

  _current(token) {
    return !this.disposed && token === this.epoch;
  }

  _settle(token) {
    if (token !== this.epoch) return;
    this.pending = null;
    if (this.speaking) {
      this.speaking = false;
      this._emit();
    }
  }

  _replyBytes(reply) {
    if (!reply || reply.ok !== true) return null;
    let bytes = null;
    if (reply.rawBytes !== undefined) {
      if (isBytes(reply.rawBytes)) bytes = reply.rawBytes;
    } else if (typeof reply.bytes === 'string' && reply.bytes) {
      try { bytes = decodeBase64ToBytes(reply.bytes); } catch { return null; }
    }
    return isBytes(bytes) && bytes.length ? bytes : null;
  }

  /** Silently prefetch an active family's words and sentences when paired. Never in manual QA. */
  prefetchFamily(items = []) {
    if (this.manual || !this.paired || !this.voice || typeof this.voice.prefetch !== 'function') return;
    if (this.prefetchController) {
      try { this.prefetchController.abort(); } catch { /* ignore */ }
    }
    const controller = new AbortController();
    this.prefetchController = controller;

    // Gentle sequential prefetch so we never flood the voice server
    (async () => {
      for (const item of items.slice(0, 12)) {
        if (controller.signal.aborted) break;
        try {
          const req = this._buildRequest(item.text, item.kind);
          if (!req) continue;
          if (typeof this.voice.has === 'function' && this.voice.has(req.target, req.speechInput)) {
            continue;
          }
          await this.voice.prefetch(req.target, req.speechInput, { signal: controller.signal });
        } catch {
          /* prefetch is strictly best-effort */
        }
      }
    })();
  }

  stop() {
    this.epoch += 1;
    const pending = this.pending;
    this.pending = null;
    if (pending) {
      try { pending.abort(); } catch { /* ignore */ }
    }
    if (this.currentSource) {
      try { this.currentSource.stop(); } catch { /* ignore */ }
      try { this.currentSource.disconnect(); } catch { /* ignore */ }
      this.currentSource = null;
    }
    if (this.speaking) {
      this.speaking = false;
      this._emit();
    }
  }

  async speak(text, kind = 'word', options = {}) {
    if (this.disposed) return false;
    if (this.manual) {
      // Re-check before every deliberate act; a changed capability fails closed and never falls back to release.
      if (!this._stillManual() || !options || options.press !== true) return false;
      return this._manualSpeak(text, options);
    }
    return this._releaseSpeak(text, kind);
  }

  async _manualSpeak(text, options) {
    const request = this._manualRequest(text, options.cardKey);
    if (!request || !this.manualStudy) return false;
    this.stop();
    const token = this.epoch;
    const controller = new AbortController();
    this.pending = controller;
    this.speaking = true;
    this._emit();
    let started = null;
    try {
      const reply = await this.manualStudy.speak(request.target, request.speechInput, {
        press: true,
        cardKey: options.cardKey,
        signal: controller.signal
      });
      if (!this._current(token) || controller.signal.aborted) return false;
      if (!this._stillManual()) { this._settle(token); return false; }

      const bytes = this._replyBytes(reply);
      if (!bytes) { this._settle(token); return false; }

      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) { this._settle(token); return false; }
      if (!this.audioCtx) this.audioCtx = new Ctx();
      if (this.audioCtx.state === 'suspended') await this.audioCtx.resume();
      if (!this._current(token) || controller.signal.aborted) return false;
      if (!this._stillManual()) { this._settle(token); return false; }

      const copyBuf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const audioBuffer = await this.audioCtx.decodeAudioData(copyBuf);
      // A late decoder answer is still stale: re-check after the decode before any sound starts.
      if (!this._current(token) || controller.signal.aborted) return false;
      if (!this._stillManual()) { this._settle(token); return false; }

      const source = this.audioCtx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(this.audioCtx.destination);
      started = source;
      this.currentSource = source;
      this.pending = null;
      source.onended = () => {
        if (this.currentSource === source) {
          this.currentSource = null;
          this.speaking = false;
          this._emit();
        }
      };
      source.start(0);
      return true;
    } catch {
      if (started && this.currentSource === started) {
        try { started.stop(); } catch { /* ignore */ }
        try { started.disconnect(); } catch { /* ignore */ }
        this.currentSource = null;
      }
      this._settle(token);
      return false;
    }
  }

  async _releaseSpeak(text, kind = 'word') {
    if (!this.paired || !this.voice) return false;
    const req = this._buildRequest(text, kind);
    if (!req) return false;

    this.stop();
    const token = this.epoch;
    this.speaking = true;
    this._emit();

    try {
      const reply = await this.voice.speak(req.target, req.speechInput);
      if (!this._current(token)) return false;
      if (!reply || reply.ok !== true) {
        this._settle(token);
        return false;
      }

      const bytes = this._replyBytes(reply);

      if (!bytes) {
        this._settle(token);
        return false;
      }

      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) {
        this._settle(token);
        return false;
      }
      if (!this.audioCtx) this.audioCtx = new Ctx();
      if (this.audioCtx.state === 'suspended') await this.audioCtx.resume();
      if (!this._current(token)) return false;

      const copyBuf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const audioBuffer = await this.audioCtx.decodeAudioData(copyBuf);
      if (!this._current(token)) return false;
      const source = this.audioCtx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(this.audioCtx.destination);
      this.currentSource = source;
      source.onended = () => {
        if (this.currentSource === source) {
          this.currentSource = null;
          this.speaking = false;
          this._emit();
        }
      };
      source.start(0);
      return true;
    } catch {
      this._settle(token);
      return false;
    }
  }

  dispose() {
    this.disposed = true;
    this.stop();
    if (this.pagehide) {
      try { window?.removeEventListener?.('pagehide', this.pagehide); } catch { /* ignore */ }
      this.pagehide = null;
    }
    if (this.prefetchController) {
      try { this.prefetchController.abort(); } catch { /* ignore */ }
    }
    try { this.voice?.abortAll?.(); } catch { /* ignore */ }
  }
}
