// Procedural Zero-Asset WebAudio Kyoto Night -> Rooftops -> Cosmos Soundscape
// 100% deterministic synthesis, opt-in via ♪ Sound, full pause/resume/destroy lifecycle hygiene!
export function createNightSoundscape() {
  let ctx = null;
  let enabled = false;
  let paused = false;
  let destroyed = false;
  let masterGain = null;
  let rainGain = null;
  let rainFilter = null;
  let windGain = null;
  let windFilter = null;
  let cosmosGain = null;
  let lastBellAt = 0;
  let lastTrainAt = 0;

  // Japanese In-sen pentatonic scale frequencies
  const INSEN = [146.83, 155.56, 196.0, 220.0, 261.63, 293.66, 311.13, 392.0, 440.0];

  function createNoiseBuffer(audioCtx, seconds = 3) {
    const len = Math.floor(audioCtx.sampleRate * seconds);
    const buf = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        data[i] = (b0 + b1 + b2 + w * 0.14) * 0.45;
      }
    }
    return buf;
  }

  function initGraph() {
    if (ctx || destroyed) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(ctx.destination);

    const noiseBuf = createNoiseBuffer(ctx, 4);

    // 1. Alley Rain on Kyoto Tiles
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = noiseBuf;
    rainSrc.loop = true;
    rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1650;
    rainFilter.Q.value = 0.55;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0.22;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(masterGain);
    rainSrc.start();

    // 2. Rooftop Night Wind Hush
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0.04;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    windSrc.start();

    // 3. High Cosmos Ethereal In-Sen Harmonic Drone
    cosmosGain = ctx.createGain();
    cosmosGain.gain.value = 0.001;
    const cosmosFilter = ctx.createBiquadFilter();
    cosmosFilter.type = 'lowpass';
    cosmosFilter.frequency.value = 620;
    cosmosGain.connect(cosmosFilter);
    cosmosFilter.connect(masterGain);

    for (const freq of [146.83, 220.0, 293.66]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = freq < 160 ? 0.045 : 0.022;
      osc.connect(g);
      g.connect(cosmosGain);
      osc.start();
    }
  }

  function setEnabled(on) {
    if (destroyed) return false;
    enabled = Boolean(on);
    if (enabled) {
      initGraph();
      if (!paused && ctx?.state === 'suspended') ctx.resume().catch(() => {});
      if (masterGain && ctx) {
        masterGain.gain.cancelScheduledValues(ctx.currentTime);
        masterGain.gain.setTargetAtTime(0.32, ctx.currentTime, 0.35);
      }
    } else if (masterGain && ctx) {
      masterGain.gain.cancelScheduledValues(ctx.currentTime);
      masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.25);
    }
    return enabled;
  }

  function setPaused(isPaused) {
    if (paused === Boolean(isPaused)) return;
    paused = Boolean(isPaused);
    if (!ctx || destroyed) return;
    if (paused && ctx.state === 'running') ctx.suspend().catch(() => {});
    else if (!paused && enabled && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function playTempleBell() {
    if (!enabled || paused || !ctx || !masterGain) return;
    const now = ctx.currentTime;
    const partials = [
      { f: 146.8, g: 0.06, d: 5.5 },
      { f: 294.2, g: 0.025, d: 3.6 },
      { f: 416.5, g: 0.012, d: 2.2 },
    ];
    for (const p of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.f, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(p.g, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.d);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + p.d + 0.1);
    }
  }

  function playChime(seed = 0, bright = false) {
    if (!enabled || paused || !ctx || !masterGain) return;
    const now = ctx.currentTime;
    const idx = Math.abs(Math.floor(seed)) % INSEN.length;
    const f = INSEN[idx] * (bright ? 2.0 : 1.0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(bright ? 0.055 : 0.038, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 1.4);
  }

  function playTrainPass(proximity = 1.0) {
    if (!enabled || paused || !ctx || !masterGain || proximity < 0.08) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(64, now);
    osc.frequency.linearRampToValueAtTime(52, now + 3.2);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.045 * proximity, now + 1.2);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 3.5);
  }

  function update(camY, zoneBlend, trainCrossingNow) {
    if (!enabled || paused || !ctx) return;
    const now = ctx.currentTime;
    const rainAmt = Math.max(0, 1 - Math.max(0, camY - 22) / 72) * (1 - zoneBlend * 0.85);
    const roofAmt = Math.max(0, 1 - Math.abs(camY - 78) / 78) * (1 - zoneBlend * 0.7);
    const skyAmt  = Math.min(1, Math.max(0, (camY - 95) / 120) + zoneBlend * 0.7);

    rainGain.gain.setTargetAtTime(0.24 * rainAmt + 0.015, now, 0.25);
    rainFilter.frequency.setTargetAtTime(1150 + rainAmt * 950, now, 0.25);
    windGain.gain.setTargetAtTime(0.03 + roofAmt * 0.14, now, 0.30);
    cosmosGain.gain.setTargetAtTime(0.002 + skyAmt * 0.42, now, 0.40);

    if (camY < 65 && now - lastBellAt > 26) {
      lastBellAt = now;
      playTempleBell();
    }
    if (trainCrossingNow && camY < 110 && now - lastTrainAt > 12) {
      lastTrainAt = now;
      playTrainPass(Math.max(0.2, 1 - camY / 110));
    }
  }

  function speakJa(text) {
    if (destroyed || !text || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ja-JP';
      u.rate = 0.92;
      const voices = window.speechSynthesis.getVoices?.() || [];
      const ja = voices.find((v) => v.lang?.toLowerCase().startsWith('ja'));
      if (ja) u.voice = ja;
      window.speechSynthesis.speak(u);
    } catch {}
  }

  function destroy() {
    destroyed = true;
    enabled = false;
    try { window.speechSynthesis?.cancel(); } catch {}
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
    }
  }

  return {
    isEnabled: () => enabled,
    toggle: () => setEnabled(!enabled),
    setEnabled,
    setPaused,
    update,
    playChime,
    speakJa,
    destroy,
  };
}
