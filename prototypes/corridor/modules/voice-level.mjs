/** One loudness for the four voices, for everything the app says.
 *
 * Measured on 5,417 recorded words (2026-12-23), the median loudness of the voices lies up to 9.5 dB apart: Asahi -28.6
 * LUFS, Aki -23.0, Sakura -20.6, Takumi -19.1. Whoever sets the volume for Asahi gets Takumi about twice as loud on the
 * next word. Each voice therefore has one fixed gain that brings it to about -20 LUFS.
 *
 * An audio element's volume ends at 1 and an iPhone ignores it, so the gain is put into the sound itself: Web Audio
 * decodes the clip, the gain is applied, and the element plays the result. The element stays the only thing that sounds
 * (an article read in a pocket goes on when the phone is locked, which a live Web Audio graph would not).
 * No sample goes above CEILING: where a loud syllable would, the gain gives way around it and comes back.
 *
 * A clip is levelled before its turn comes (voice-seam.mjs) and as it is handed to the Study Room (shared-study-voice.mjs).
 * What the device keeps is always the server's own clip. Anything that goes wrong here is no reason for silence: the clip
 * then plays as it came. */

/** Decibels for each voice the server speaks with (services/voice/speak.mjs, VOICE_ROSTER). */
export const VOICE_GAIN_DB = Object.freeze({
  EGPLqH9Wz2tNLu58EJVR: 1, // Sakura
  GKDaBI8TKSBJVhsCLD6n: 9, // Asahi
  ngvNHfiCrXLPAHcTrZK1: 3, // Aki
  hV5AJXCCNGT56GPYPLiG: -1, // Takumi
});
/** The highest a sample may stand: 1 dB under full scale. */
export const CEILING = 10 ** (-1 / 20);
const RATE = 44100;
const BLOCK = 220; // 5 ms
const REACH = 4; // blocks on either side in which the gain gives way
const HELD = 8; // levelled clips kept ready: the sentence that sounds and the ones fetched ahead of it
const LONGEST_S = 90; // a longer clip would take too much memory as samples; it plays as it came

export const gainOf = (voiceId) => (typeof voiceId === 'string' && Object.hasOwn(VOICE_GAIN_DB, voiceId) ? VOICE_GAIN_DB[voiceId] : 0);

/** `channels` (Float32Array each) with `db` of gain, in place, and no sample above CEILING. Returns the loudest sample. */
export function applyGain(channels, db) {
  const gain = 10 ** (db / 20);
  const length = channels[0]?.length || 0;
  const blocks = Math.ceil(length / BLOCK);
  const need = new Float64Array(blocks).fill(1);
  let over = false;
  for (const samples of channels) {
    for (let at = 0; at < length; at += 1) {
      const height = Math.abs(samples[at]) * gain;
      if (height <= CEILING) continue;
      over = true;
      const block = Math.floor(at / BLOCK);
      need[block] = Math.min(need[block], CEILING / height);
    }
  }
  // the lowest share within reach, then its mean over a shorter reach: never above what any block near it needs
  const spread = (from, reach, join) => from.map((_, at) => join(from.subarray(Math.max(0, at - reach), Math.min(blocks, at + reach + 1))));
  const share = !over ? null
    : spread(spread(need, REACH + 1, (near) => Math.min(...near)), REACH, (near) => near.reduce((sum, one) => sum + one, 0) / near.length);
  let peak = 0;
  for (const samples of channels) {
    for (let at = 0; at < length; at += 1) {
      let factor = gain;
      if (share) {
        const place = at / BLOCK - 0.5;
        const left = Math.max(0, Math.floor(place)), right = Math.min(blocks - 1, left + 1);
        const part = Math.min(1, Math.max(0, place - left));
        factor *= share[left] * (1 - part) + share[right] * part;
      }
      samples[at] *= factor;
      peak = Math.max(peak, Math.abs(samples[at]));
    }
  }
  return peak;
}

/** Samples as a 16-bit WAV file. */
export function wavOf(channels, rate) {
  const count = channels.length, length = channels[0]?.length || 0, size = length * count * 2;
  const bytes = new Uint8Array(44 + size), data = new DataView(bytes.buffer);
  const put = (at, text) => { for (let i = 0; i < text.length; i += 1) bytes[at + i] = text.charCodeAt(i); };
  put(0, 'RIFF'); data.setUint32(4, 36 + size, true); put(8, 'WAVEfmt '); data.setUint32(16, 16, true);
  data.setUint16(20, 1, true); data.setUint16(22, count, true); data.setUint32(24, rate, true); data.setUint32(28, rate * count * 2, true);
  data.setUint16(32, count * 2, true); data.setUint16(34, 16, true); put(36, 'data'); data.setUint32(40, size, true);
  let at = 44;
  for (let i = 0; i < length; i += 1) for (const samples of channels) { data.setInt16(at, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true); at += 2; }
  return bytes;
}

/** `decode(bytes)` turns a clip into { sampleRate, channels }; the page's own Web Audio unless one is given. */
function pageDecoder(env) {
  const Context = env.OfflineAudioContext || env.webkitOfflineAudioContext;
  if (typeof Context !== 'function') return null;
  let context = null;
  return async (bytes) => {
    context ||= new Context(1, 1, RATE);
    // the decoder takes the buffer for itself: it gets a copy, the clip stays whole
    const buffer = await new Promise((resolve, reject) => {
      const answer = context.decodeAudioData(bytes.slice().buffer, resolve, reject);
      answer?.then?.(resolve, reject);
    });
    if (buffer.duration > LONGEST_S) return null;
    return { sampleRate: buffer.sampleRate, channels: Array.from({ length: buffer.numberOfChannels }, (_, at) => buffer.getChannelData(at).slice()) };
  };
}

/** `prepare(clip)` brings a clip ({ bytes, contentType, voiceId }) to the common loudness and resolves { bytes, contentType };
 * `of(clip)` is what was prepared for that very clip, or the clip as it came. */
export function createVoiceLevel({ env = globalThis, decode = pageDecoder(env) } = {}) {
  const ready = new Map(); // clip → Promise<{ bytes, contentType }>, the latest last
  const done = new WeakMap(); // clip → what came of it, while it is in `ready`
  async function level(clip, db) {
    try {
      const sound = await decode(clip.bytes);
      if (!sound?.channels?.length || !sound.channels[0].length) return clip;
      applyGain(sound.channels, db);
      return { bytes: wavOf(sound.channels, sound.sampleRate), contentType: 'audio/wav' };
    } catch { return clip; }
  }
  function prepare(clip) {
    const db = gainOf(clip?.voiceId);
    if (!db || !decode || !(clip.bytes?.length > 0)) return Promise.resolve(clip);
    const have = ready.get(clip) || level(clip, db).then((sound) => { if (ready.has(clip)) done.set(clip, sound); return sound; });
    ready.delete(clip);
    ready.set(clip, have);
    while (ready.size > HELD) { const oldest = ready.keys().next().value; ready.delete(oldest); done.delete(oldest); }
    return have;
  }
  return { prepare, of: (clip) => done.get(clip) || clip };
}
