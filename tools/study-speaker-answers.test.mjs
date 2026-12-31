/* global AbortController, Response, setTimeout */
/** A pressed Study speaker answers even if loudness adjustment stalls. Playback uses synthetic clips only. */
import { createHash } from 'node:crypto';
import { appVoiceEndpoint } from '../prototypes/corridor/modules/voice-client.mjs';
import { collectSpeechItems } from '../prototypes/corridor/vendor/shared-study-engine/client/audio/session-preloader.mjs';
import { describe, expect, it, vi } from 'vitest';
import {
  clipKeyForSpeak,
  createStudyVoiceBridge,
} from '../prototypes/corridor/modules/shared-study-voice.mjs';
import { createVoiceLevel } from '../prototypes/corridor/modules/voice-level.mjs';
import { createSpeechInput } from '../prototypes/corridor/modules/nihongo-speech/audio/speech-input.mjs';
import { SPEAK_PROFILE } from '../prototypes/corridor/modules/nihongo-speech/audio/speak-keys.mjs';
import {
  createClipStore,
  createMemoryClipStorage,
} from '../prototypes/corridor/modules/voice-clip-store.mjs';
import { manualEntry } from '../prototypes/corridor/vendor/shared-study-engine/client/player/manual-cards.mjs';

const ASAHI = 'GKDaBI8TKSBJVhsCLD6n';
const speechOf = (text) =>
  createSpeechInput({
    segments: [{ language: 'ja', text, pronunciationDirectives: [] }],
    profile: SPEAK_PROFILE,
  });

const decodeWith = (onDecode) => async (bytes) => {
  onDecode?.(bytes);
  const value = bytes[0] / 100;
  return { sampleRate: 8000, channels: [new Float32Array(200).fill(value)] };
};

const raceTimeout = (promise, ms) =>
  Promise.race([
    promise.then((value) => ({ settled: true, value })),
    new Promise((resolve) => setTimeout(() => resolve({ settled: false }), ms)),
  ]);

describe('Study Room loudness and clip reuse', () => {
  it('aborts promptly when signal aborts while decodeAudioData stalls', async () => {
    const decoding = Promise.withResolvers();
    const bridge = createStudyVoiceBridge({
      origin: 'https://bunki.test',
      credentialRequired: false,
      hasVoice: async () => true,
      online: () => true,
      level: createVoiceLevel({
        decode: () => {
          decoding.resolve();
          return new Promise(() => {});
        },
      }),
      clips: createClipStore({ storage: createMemoryClipStorage() }),
      fetch: async () =>
        new Response(Uint8Array.of(10, 1, 2, 3), {
          headers: { 'content-type': 'audio/mpeg', 'x-nsrs-audio-voice-id': ASAHI },
        }),
    });
    const controller = new AbortController();
    const pending = bridge.speak('word:水面', speechOf('水面'), { signal: controller.signal });
    await decoding.promise;
    controller.abort();
    const outcome = await raceTimeout(pending, 150);
    expect(outcome.settled).toBe(true);
    expect(outcome.value).toEqual({ ok: false, error: 'aborted' });
  });

  it('aborts promptly when stopAll() or setQuiet(true) interrupts a stalled decode in local()', async () => {
    const clips = createClipStore({ storage: createMemoryClipStorage() });
    const input = speechOf('水面');
    await clips.put(clipKeyForSpeak('word:水面', input), {
      bytes: Uint8Array.of(10, 1, 2, 3),
      contentType: 'audio/mpeg',
      voiceId: ASAHI,
    });
    const decoding = Promise.withResolvers();
    const bridge = createStudyVoiceBridge({
      origin: 'https://bunki.test',
      credentialRequired: false,
      hasVoice: async () => true,
      online: () => true,
      level: createVoiceLevel({
        decode: () => {
          decoding.resolve();
          return new Promise(() => {});
        },
      }),
      clips,
    });
    const pending = bridge.local('word:水面', input);
    await decoding.promise;
    bridge.setQuiet(true);
    const outcome = await raceTimeout(pending, 150);
    expect(outcome.settled).toBe(true);
    expect(outcome.value).toEqual({ ok: false, error: 'aborted' });
  });

  it('falls back to the raw clip after levelWaitMs instead of hanging when decode stalls', async () => {
    const raw = Uint8Array.of(10, 1, 2, 3);
    const bridge = createStudyVoiceBridge({
      origin: 'https://bunki.test',
      credentialRequired: false,
      hasVoice: async () => true,
      online: () => true,
      levelWaitMs: 30,
      level: createVoiceLevel({ decode: () => new Promise(() => {}) }),
      clips: createClipStore({ storage: createMemoryClipStorage() }),
      fetch: async () =>
        new Response(raw, {
          headers: { 'content-type': 'audio/mpeg', 'x-nsrs-audio-voice-id': ASAHI },
        }),
    });
    const outcome = await raceTimeout(bridge.speak('word:水面', speechOf('水面')), 200);
    expect(outcome.settled).toBe(true);
    expect(outcome.value.ok).toBe(true);
    expect(outcome.value.contentType).toBe('audio/mpeg');
    expect([...outcome.value.rawBytes]).toEqual([...raw]);
  });

  it('reuses the levelled clip cache on repeat presses instead of re-decoding every time', async () => {
    let decodeCalls = 0;
    const clips = createClipStore({ storage: createMemoryClipStorage() });
    const input = speechOf('水面');
    await clips.put(clipKeyForSpeak('word:水面', input), {
      bytes: Uint8Array.of(10, 1, 2, 3),
      contentType: 'audio/mpeg',
      voiceId: ASAHI,
    });
    const bridge = createStudyVoiceBridge({
      origin: 'https://bunki.test',
      credentialRequired: false,
      hasVoice: async () => true,
      online: () => true,
      level: createVoiceLevel({ decode: decodeWith(() => (decodeCalls += 1)) }),
      clips,
    });
    const first = await bridge.speak('word:水面', input);
    const second = await bridge.speak('word:水面', input);
    const third = await bridge.local('word:水面', input);
    expect([first.ok, second.ok, third.ok]).toEqual([true, true, true]);
    expect([first.contentType, second.contentType, third.contentType]).toEqual([
      'audio/wav',
      'audio/wav',
      'audio/wav',
    ]);
    expect(decodeCalls).toBe(1);
  });
});

const latch = () => {
  let release;
  const wait = new Promise((done) => {
    release = done;
  });
  return { wait, release };
};
const recorded = (bytes = Uint8Array.of(10, 1, 2, 3)) => ({
  bytes,
  contentType: 'audio/mpeg',
  voiceId: ASAHI,
});
const deviceBridge = (options = {}) =>
  createStudyVoiceBridge({
    origin: 'https://bunki.test',
    credentialRequired: false,
    online: () => false,
    fetch: () => {
      throw new Error('offline');
    },
    ...options,
  });

describe('Study Room speaker interruptions', () => {
  it('lets a fresh press start while the canceled decoder has not answered', async () => {
    const gate = latch(),
      decoding = latch();
    let calls = 0;
    const bridge = deviceBridge({
      clips: { peek: () => recorded() },
      level: createVoiceLevel({
        decode(bytes) {
          if (++calls === 1) {
            decoding.release();
            return gate.wait;
          }
          return decodeWith()(bytes);
        },
      }),
      levelWaitMs: 500,
    });
    const press = () => bridge.local('word:水面', speechOf('水面'));
    const pending = press();
    await decoding.wait;
    bridge.setQuiet(true);
    bridge.stopAll();
    bridge.setQuiet(false);
    const next = await raceTimeout(press(), 150);
    gate.release(await decodeWith()(Uint8Array.of(30)));
    expect(await pending).toEqual({ ok: false, error: 'aborted' });
    expect(next.value?.contentType).toBe('audio/wav');
    expect((await press()).rawBytes).toEqual(next.value.rawBytes);
    expect(calls).toBe(2);
  });

  it.each(['stop', 'hide-show', 'signal', 'dispose'])(
    'retires a held device read before a late answer on %s',
    async (action) => {
      const gate = latch(),
        reading = latch(),
        signal = new AbortController();
      let decodes = 0;
      const bridge = deviceBridge({
        clips: {
          get() {
            reading.release();
            return gate.wait;
          },
        },
        level: createVoiceLevel({ decode: decodeWith(() => decodes++) }),
        storeWaitMs: 500,
      });
      const hear = () => bridge.local('word:水面', speechOf('水面'));
      const pending = bridge.local('word:水面', speechOf('水面'), { signal: signal.signal });
      await reading.wait;
      if (action === 'signal') signal.abort();
      if (action === 'stop') bridge.stopAll();
      if (action === 'dispose') bridge.abortAll();
      if (action === 'hide-show') {
        bridge.setQuiet(true);
        bridge.stopAll();
        bridge.setQuiet(false);
      }
      const ended = await raceTimeout(pending, 150);
      gate.release(recorded());
      expect(ended).toEqual({ settled: true, value: { ok: false, error: 'aborted' } });
      expect(decodes).toBe(0);
      const next = await hear();
      expect(next.ok).toBe(action !== 'dispose');
      expect(decodes).toBe(action === 'dispose' ? 0 : 1);
    },
  );

  it('discards a stalled decode so another press on the same clip can use the decoder again', async () => {
    const started = latch(),
      first = latch();
    let calls = 0;
    const bridge = deviceBridge({
      clips: { peek: () => recorded() },
      level: createVoiceLevel({
        decode(bytes) {
          if (++calls === 1) {
            started.release();
            return first.wait;
          }
          return decodeWith()(bytes);
        },
      }),
      levelWaitMs: 60,
    });
    const press = () => bridge.speak('word:水面', speechOf('水面'));
    const answer = press();
    await started.wait;
    const result = await raceTimeout(answer, 250);
    expect(result.value?.contentType).toBe('audio/mpeg');
    const next = await press();
    first.release(await decodeWith()(Uint8Array.of(30)));
    expect(next.contentType).toBe('audio/wav');
    expect((await press()).rawBytes).toEqual(next.rawBytes);
    expect(calls).toBe(2);
  });

  it('does not let a later change of text, bytes or encoding reuse the old loudness result', async () => {
    const raw = Uint8Array.of(10, 1, 2, 3);
    let encoding = 'audio/mpeg';
    const samples = [],
      keys = [];
    const bridge = deviceBridge({
      clips: {
        peek(key) {
          keys.push(key);
          return { ...recorded(raw), contentType: encoding };
        },
      },
      level: createVoiceLevel({ decode: decodeWith((bytes) => samples.push(bytes[0])) }),
    });
    const guid = 'nsrs-v-000000000001';
    const first = await bridge.local(guid, speechOf('水面'));
    expect((await bridge.speak('card:' + guid, speechOf('水面'))).rawBytes).toEqual(first.rawBytes);
    raw[0] = 24;
    const changed = await bridge.local(guid, speechOf('水面'));
    expect(changed.rawBytes).not.toEqual(first.rawBytes);
    await bridge.local(guid, speechOf('風鈴'));
    encoding = 'audio/ogg';
    await bridge.local(guid, speechOf('風鈴'));
    expect(keys).toEqual(
      ['水面', '水面', '水面', '風鈴', '風鈴'].map((text) => 'card:' + guid + '|' + text),
    );
    expect(samples).toEqual([10, 24, 24, 24]);
  });

  it('keeps a learner-authored example out of background requests', async () => {
    const entry = manualEntry({
      id: 'synthetic',
      learner: 'fixture',
      ts: 1735689600000,
      data: {
        word: '風鈴',
        reading: 'ふうりん',
        meaning: 'wind chime',
        example: '風鈴が鳴る。',
        note: '',
      },
    });
    const [item] = collectSpeechItems([entry]);
    expect(item.target).toBe(entry.noteGuid);
    const sent = [];
    const bridge = deviceBridge({
      online: () => true,
      hasVoice: async () => true,
      fetch: async (_url, request) => {
        sent.push(request.body);
        return new Response(null, { status: 503 });
      },
    });
    await bridge.prefetch(item.target, item.speechInput);
    expect(sent).toEqual([]);
  });
});

describe('A refreshed recording in the same Study Room', () => {
  it.each(['absent', 'unlisted'])(
    'checks the current inventory after an earlier %s clip',
    async (first) => {
      const text = '風鈴',
        target = 'word:' + text,
        model = 'fixture';
      const name = createHash('sha256')
        .update(JSON.stringify([text, ASAHI, model]))
        .digest('hex')
        .slice(0, 8);
      let refreshed = false,
        inventories = 0,
        requests = 0;
      const origin = 'https://bunki.test';
      const fetch = async (url) => {
        if (String(url).endsWith('/api/voice-route.json')) {
          inventories++;
          const kept = refreshed ? name : first === 'absent' ? '' : undefined;
          return Response.json({ voice: true, newClips: false, kept, voices: [ASAHI], model });
        }
        requests++;
        if (!refreshed) {
          if (first === 'absent') throw new Error('connection interrupted');
          return Response.json(
            { error: 'voice-unavailable', reason: 'no-balance' },
            { status: 503 },
          );
        }
        return new Response(recorded().bytes, { headers: { 'content-type': 'audio/mpeg' } });
      };
      const start = Date.now(),
        clock = vi.spyOn(Date, 'now').mockReturnValue(start);
      try {
        const endpoint = appVoiceEndpoint({
          fetch,
          document: { baseURI: origin + '/' },
          location: { origin },
        });
        await endpoint.available();
        const bridge = deviceBridge({
          origin,
          fetch,
          online: () => true,
          hasVoice: endpoint.available,
          recordings: endpoint.recordings,
          makesNew: endpoint.makesNew,
          noneNew: endpoint.noneNew,
          recheck: endpoint.recheck,
        });
        const press = () => bridge.speak(target, speechOf(text));
        expect((await press()).error).toBe('recording-missing');
        expect(requests).toBe(first === 'absent' ? 0 : 1);
        const before = inventories;
        refreshed = true;
        clock.mockReturnValue(start + 601000);
        const answer = await press();
        expect(inventories).toBeGreaterThan(before);
        expect(endpoint.recordings.kept(text, target)).toBe(true);
        expect(answer.ok).toBe(true);
        expect(answer.rawBytes).toEqual(recorded().bytes);
        expect(requests).toBe(first === 'absent' ? 1 : 2);
      } finally {
        clock.mockRestore();
      }
    },
  );
});
