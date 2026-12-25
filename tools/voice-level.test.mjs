/* global setTimeout, Response */
/** The four voices at one loudness (modules/voice-level.mjs), in the app's own player and in the Study Room, with no clipping
 * and nothing of it kept on the device. The sounds are drawn here: no recording and no provider. */
import { Buffer } from 'node:buffer';

import { describe, expect, it } from 'vitest';

import { VOICE_ROSTER } from '../services/voice/speak.mjs';
import { createVoiceSeam } from '../prototypes/corridor/modules/voice-seam.mjs';
import { createStudyVoiceBridge } from '../prototypes/corridor/modules/shared-study-voice.mjs';
import { SPEAK_PROFILE } from '../prototypes/corridor/modules/nihongo-speech/audio/speak-keys.mjs';
import { createSpeechInput } from '../prototypes/corridor/modules/nihongo-speech/audio/speech-input.mjs';
import {
  CEILING,
  VOICE_GAIN_DB,
  applyGain,
  createVoiceLevel,
  wavOf,
} from '../prototypes/corridor/modules/voice-level.mjs';

const [SAKURA, ASAHI, AKI, TAKUMI] = VOICE_ROSTER;
const RATE = 44100;
const tone = (height, seconds = 0.2) =>
  Float32Array.from({ length: RATE * seconds }, (_, at) => height * Math.sin(at * 0.06));
const loudest = (samples) => samples.reduce((peak, one) => Math.max(peak, Math.abs(one)), 0);
const db = (ratio) => 20 * Math.log10(ratio);
/** A decoder for clips whose first byte is the height of their tone in hundredths. */
const decode = async (bytes) => ({ sampleRate: RATE, channels: [tone(bytes[0] / 100)] });
const clipOf = (voiceId, height) => ({
  bytes: Uint8Array.of(height, 1, 2, 3),
  contentType: 'audio/mpeg',
  voiceId,
});
const heightOf = ({ bytes }) => {
  const data = new DataView(bytes.buffer, bytes.byteOffset);
  let peak = 0;
  for (let at = 44; at < bytes.length; at += 2)
    peak = Math.max(peak, Math.abs(data.getInt16(at, true)));
  return peak / 32767;
};

describe('the gain of each voice', () => {
  it('every voice the server speaks with has one, and brings its measured loudness to about -20 LUFS', () => {
    expect(Object.keys(VOICE_GAIN_DB).sort()).toEqual([...VOICE_ROSTER].sort());
    const measured = { [SAKURA]: -20.6, [ASAHI]: -28.6, [AKI]: -23.0, [TAKUMI]: -19.1 };
    for (const [voice, lufs] of Object.entries(measured))
      expect(Math.abs(lufs + VOICE_GAIN_DB[voice] + 20), voice).toBeLessThanOrEqual(0.5);
  });

  it('a sound with room above it takes the whole gain; a loud one gives way at its peak and nowhere else', () => {
    const quiet = tone(0.2);
    applyGain([quiet], 9);
    expect(db(loudest(quiet) / 0.2)).toBeCloseTo(9, 1);
    // one loud syllable in the middle of a quiet word
    const word = tone(0.2, 1);
    for (let at = 20000; at < 22000; at += 1) word[at] *= 4;
    const peak = applyGain([word], 9);
    expect(peak).toBeLessThanOrEqual(CEILING + 1e-6);
    expect(peak).toBeGreaterThan(CEILING * 0.8);
    expect(db(loudest(word.subarray(0, 15000)) / 0.2)).toBeCloseTo(9, 1);
    expect(db(loudest(word.subarray(28000)) / 0.2)).toBeCloseTo(9, 1);
  });

  it('no sample stands above the ceiling, wherever the loud place is', () => {
    for (const at of [0, 1, 219, 220, 221, 4000, 8818, 8819]) {
      const samples = tone(0.3);
      samples[at] = 1;
      expect(applyGain([samples, samples.slice()], 9), `sample ${at}`).toBeLessThanOrEqual(
        CEILING + 1e-6,
      );
    }
  });

  it('a clip comes out as a WAV file with its own length, rate and channels', () => {
    const wav = wavOf([tone(0.5), tone(0.25)], RATE);
    const data = new DataView(wav.buffer);
    expect(String.fromCharCode(...wav.subarray(0, 4), ...wav.subarray(8, 16))).toBe('RIFFWAVEfmt ');
    expect([data.getUint16(22, true), data.getUint32(24, true), data.getUint32(40, true)]).toEqual([
      2,
      44100,
      8820 * 4,
    ]);
    expect(wav.length).toBe(44 + 8820 * 4);
  });
});

describe('levelling never costs a sound', () => {
  it('a voice without a gain, a clip that will not decode and a browser without Web Audio play as they came', async () => {
    const strange = clipOf('some-other-voice', 20);
    const level = createVoiceLevel({ decode });
    expect(await level.prepare(strange)).toBe(strange);
    const broken = createVoiceLevel({ decode: () => Promise.reject(new Error('no')) });
    const asahi = clipOf(ASAHI, 20);
    expect(await broken.prepare(asahi)).toBe(asahi);
    expect(broken.of(asahi)).toBe(asahi);
    expect(await createVoiceLevel({ env: {} }).prepare(asahi)).toBe(asahi);
  });

  it('a clip is decoded once while it is held, and the last few are held', async () => {
    let decoded = 0;
    const level = createVoiceLevel({ decode: (bytes) => ((decoded += 1), decode(bytes)) });
    const asahi = clipOf(ASAHI, 20);
    await Promise.all([level.prepare(asahi), level.prepare(asahi)]);
    expect(decoded).toBe(1);
    expect(level.of(asahi).contentType).toBe('audio/wav');
    for (let at = 0; at < 8; at += 1) await level.prepare(clipOf(AKI, 20));
    expect(level.of(asahi)).toBe(asahi);
  });
});

describe('the surfaces', () => {
  const page = () => {
    const level = createVoiceLevel({ decode });
    const played = [];
    const kept = new Map();
    const voices = { 'word:a': SAKURA, 'word:b': ASAHI, 'word:c': AKI, 'word:d': TAKUMI };
    // what each voice's provider sends for the same word: as far apart as they were measured
    const heights = { [SAKURA]: 26, [ASAHI]: 10, [AKI]: 20, [TAKUMI]: 31 };
    const seam = createVoiceSeam({
      client: {
        configured: () => true,
        paired: () => true,
        scope: () => null,
        ready: async () => {},
        speak: async ({ voiceKey }) => clipOf(voices[voiceKey], heights[voices[voiceKey]]),
      },
      player: {
        async play(clip) {
          played.push(level.of(clip));
          return 'ended';
        },
      },
      store: {
        get: async () => null,
        put: async (key, clip) => kept.set(key, clip),
        has: () => false,
      },
      sleep: async () => {},
      level,
    });
    const say = (voiceKey) =>
      new Promise((resolve) => {
        seam.read({
          sentences: [{ text: '水面' }],
          voiceKey,
          press: true,
          onState: (state) => ['done', 'error', 'stopped'].includes(state) && resolve(state),
        });
      });
    return { say, played, kept };
  };

  it('the app: four voices that came 10 dB apart are heard within 2 dB, and the device keeps the server’s own clip', async () => {
    const app = page();
    for (const key of ['word:a', 'word:b', 'word:c', 'word:d'])
      expect(await app.say(key)).toBe('done');
    const heard = app.played.map((clip) => db(heightOf(clip)));
    expect(app.played.every((clip) => clip.contentType === 'audio/wav')).toBe(true);
    expect(Math.max(...heard) - Math.min(...heard)).toBeLessThan(2);
    expect([...app.kept.values()].map((clip) => [clip.contentType, clip.bytes.length])).toEqual(
      Array(4).fill(['audio/mpeg', 4]),
    );
  });

  it('a decoder that never answers holds a word back for a moment only: the clip then plays as it came', async () => {
    const played = [];
    const waits = [];
    const level = createVoiceLevel({ env: {}, decode: () => new Promise(() => {}) });
    const seam = createVoiceSeam({
      client: {
        configured: () => true,
        paired: () => true,
        scope: () => null,
        ready: async () => {},
        speak: async () => clipOf(ASAHI, 10),
      },
      player: {
        async play(clip) {
          played.push(level.of(clip));
          return 'ended';
        },
      },
      sleep: async () => {},
      after: (ms, run) => {
        waits.push({ ms, run });
        return () => {};
      },
      level,
    });
    const state = await new Promise((resolve) => {
      seam.read({
        sentences: [{ text: '水面' }],
        voiceKey: 'word:b',
        press: true,
        onState: (now) => ['done', 'error', 'stopped'].includes(now) && resolve(now),
      });
      const look = () => (waits.length ? waits.at(-1).run() : setTimeout(look, 5));
      look();
    });
    expect(state).toBe('done');
    expect(waits.at(-1).ms).toBeLessThanOrEqual(1500);
    expect(played.map(({ contentType }) => contentType)).toEqual(['audio/mpeg']);
  });

  it('the Study Room is handed the levelled sound, as bytes and as text, and the device keeps the clip as it came', async () => {
    const kept = [];
    const bridge = createStudyVoiceBridge({
      origin: 'https://bunki.test',
      credentialRequired: false,
      hasVoice: async () => true,
      online: () => true,
      level: createVoiceLevel({ decode }),
      clips: { get: async () => null, has: () => false, put: async (key, clip) => kept.push(clip) },
      fetch: async () =>
        new Response(Uint8Array.of(10, 1, 2, 3), {
          headers: { 'content-type': 'audio/mpeg', 'x-nsrs-audio-voice-id': ASAHI },
        }),
    });
    const input = createSpeechInput({
      segments: [{ language: 'ja', text: '水面', pronunciationDirectives: [] }],
      profile: SPEAK_PROFILE,
    });
    const reply = await bridge.speak('word:水面', input);
    expect([reply.ok, reply.contentType, reply.voice]).toEqual([true, 'audio/wav', ASAHI]);
    expect(db(heightOf({ bytes: reply.rawBytes }) / 0.1)).toBeCloseTo(9, 1);
    expect(Buffer.from(reply.bytes, 'base64').equals(Buffer.from(reply.rawBytes))).toBe(true);
    expect(kept.map((clip) => [clip.contentType, clip.bytes.length])).toEqual([['audio/mpeg', 4]]);
  });
});
