// Real Preloaded Voice Bridge for Bunki (Living World & voice-enabled modules)
// Connects natively to Bunki's shared-study-voice.mjs, which asks the app's own origin (VOICE.NOPAIR: no pairing).
// `paired` below means "a voice bridge is there". A page with no http(s) origin has none: 100% silent, zero network
// calls, zero fake speechSynthesis, zero synth tones.

function decodeBase64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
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

      this.createSpeechInput = inputMod.createSpeechInput;
      this.SPEAK_PROFILE = keysMod.SPEAK_PROFILE;
      this.voiceKeyFor = textMod.voiceKeyFor;

      if (typeof voiceMod.openBunkiStudyVoice === 'function') {
        const opened = await voiceMod.openBunkiStudyVoice();
        if (opened) {
          this.voice = opened;
          this.paired = true;
        }
      }
    } catch {
      // A page with no server (a file): stay cleanly silent with zero console noise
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

  /** Silently prefetch an active family's words and sentences when paired. */
  prefetchFamily(items = []) {
    if (!this.paired || !this.voice || typeof this.voice.prefetch !== 'function') return;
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

  async speak(text, kind = 'word') {
    if (!this.paired || !this.voice) return false;
    const req = this._buildRequest(text, kind);
    if (!req) return false;

    this.stop();
    this.speaking = true;
    this._emit();

    try {
      const reply = await this.voice.speak(req.target, req.speechInput);
      if (!reply || reply.ok !== true) {
        this.speaking = false;
        this._emit();
        return false;
      }

      const bytes = reply.rawBytes instanceof Uint8Array
        ? reply.rawBytes
        : (typeof reply.bytes === 'string' ? decodeBase64ToBytes(reply.bytes) : null);

      if (!bytes || !bytes.length) {
        this.speaking = false;
        this._emit();
        return false;
      }

      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) {
        this.speaking = false;
        this._emit();
        return false;
      }
      if (!this.audioCtx) this.audioCtx = new Ctx();
      if (this.audioCtx.state === 'suspended') await this.audioCtx.resume();

      const copyBuf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const audioBuffer = await this.audioCtx.decodeAudioData(copyBuf);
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
      this.speaking = false;
      this._emit();
      return false;
    }
  }

  dispose() {
    this.stop();
    if (this.prefetchController) {
      try { this.prefetchController.abort(); } catch { /* ignore */ }
    }
    try { this.voice?.abortAll?.(); } catch { /* ignore */ }
  }
}
