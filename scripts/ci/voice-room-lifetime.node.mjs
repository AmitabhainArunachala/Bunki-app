// Fresh isolated voice instances, deferred responses, inert audio nodes and no IO.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LiveVoiceBridge } from '../../prototypes/corridor/modules/live-voice-bridge.mjs';
import { LwAudio } from '../../prototypes/corridor/living-world/lw-foley.mjs';

function later() {
  let finish;
  const result = new Promise((resolve) => {
    finish = resolve;
  });
  return { result, finish };
}

for (const phase of ['request', 'resume', 'decode']) {
  for (const exit of ['stop', 'dispose', 'replace']) {
    test('a paired clip cannot revive after ' + exit + ' during ' + phase, async (t) => {
      const bridge = new LiveVoiceBridge(),
        called = later(),
        waiting = later(),
        played = [],
        requests = [];
      const hold = async (name, value, first) => {
        if (first && phase === name) {
          called.finish();
          await waiting.result;
        }
        return value;
      };
      const saved = globalThis.window;
      t.after(() => {
        bridge.dispose();
        if (saved === undefined) delete globalThis.window;
        else globalThis.window = saved;
      });
      let firstResume = true;
      globalThis.window = {
        AudioContext: class {
          state = 'suspended';
          async resume() {
            const first = firstResume;
            firstResume = false;
            await hold('resume', undefined, first);
            this.state = 'running';
          }
          decodeAudioData(data) {
            const num = new Uint8Array(data)[0];
            return hold('decode', num, num === 1);
          }
          createBufferSource() {
            return {
              connect() {},
              disconnect() {},
              stop() {},
              start() {
                played.push(this.buffer);
              },
            };
          }
        },
      };
      bridge.paired = true;
      bridge._buildRequest = (text) => ({ target: 'opaque', speechInput: text });
      bridge.voice = {
        speak(key, input, options) {
          requests.push([key, input, options?.signal]);
          const n = requests.length;
          return hold('request', { ok: true, rawBytes: new Uint8Array([n, 4, 1]) }, n === 1);
        },
      };
      const old = bridge.speak('小川');
      await called.result;
      if (exit === 'replace') assert.equal(await bridge.speak('海'), true);
      else bridge[exit]();
      waiting.finish();
      assert.equal(await old, false);
      assert.equal(requests[0][2]?.aborted, true);
      assert.deepEqual(played, exit === 'replace' ? [2] : []);
      assert.equal(bridge.speaking, exit === 'replace');
      if (exit === 'replace') {
        assert.equal(bridge.currentSource.buffer, 2);
        assert.equal(requests[1][2].aborted, false);
        bridge.currentSource.onended();
        assert.equal(bridge.speaking, false);
      }
    });
  }
}

test('only explicitly activated manual audio can pass an unpaired adapter', async () => {
  const audio = new LwAudio(),
    entries = [];
  audio.voice = {
    manual: true,
    async init() {
      return false;
    },
    async speak(text) {
      entries.push(text);
      return true;
    },
    dispose() {},
  };
  assert.equal(await audio.speak('水', { press: true }), false);
  await audio.init();
  assert.equal(await audio.speak('火'), false);
  assert.equal(await audio.speak('月', { press: true }), true);
  audio.destroy();
  assert.equal(await audio.speak('風', { press: true }), false);
  assert.deepEqual(entries, ['月']);
});

test('late initialization cannot resurrect a retired voice or register listeners', async () => {
  const opening = later(),
    audio = new LwAudio(),
    called = [];
  audio.voice = {
    init: () => opening.result,
    dispose: () => called.push('dispose'),
    speak: () => called.push('speak'),
  };
  const answer = audio.init();
  audio.destroy();
  opening.finish(true);
  assert.equal(await answer, false);
  assert.equal(await audio.speak('氷'), false);
  audio.destroy();
  assert.deepEqual(called, ['dispose']);
  const bridge = new LiveVoiceBridge();
  const paused = bridge.init();
  bridge.dispose();
  assert.equal(await paused, false);
  assert.equal(bridge.pagehide, null);
});
