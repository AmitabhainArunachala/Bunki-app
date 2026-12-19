/* global setImmediate */
// A real seam and queue with inert in-memory doubles. No browser, transport, audio or learner files.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const { createVoiceSeam } = await import(
  pathToFileURL(resolve('prototypes/corridor/modules/voice-seam.mjs')).href
);
const turn = () => new Promise((done) => setImmediate(done));
const text = '図書館に着きました。';
const binding = { voiceKey: 'article:ordinary', press: true };
const client = { configured: () => true, paired: () => true, scope: () => null };
const bytes = { bytes: Uint8Array.of(1), contentType: 'audio/mpeg' };
for (const kind of ['indexed', 'recorded']) {
  for (const edge of ['playing', 'sentence', 'status', 'source', 'none']) {
    test(kind + ' stopped from ' + edge + ' cannot dispatch stale audio', async () => {
      const heard = [];
      const stopAt = (at) => {
        if (edge === at) seam.stop();
      };
      const seam = createVoiceSeam({
        client,
        store: { peek: () => bytes },
        player: {
          play: async () => {
            heard.push('indexed');
            return 'ended';
          },
          stop() {},
        },
        recorded: async () => {
          heard.push('recorded');
          return true;
        },
        onStatus: () => stopAt('status'),
      });
      const item = kind === 'indexed' ? { text } : { text, recorded: { src: 'fixture' } };
      const read = seam.read({
        ...binding,
        sentences: [item],
        onState: (state) => {
          if (state === 'playing') stopAt('playing');
        },
        onSentence: (i) => {
          if (i === 0) stopAt('sentence');
        },
        onSource: () => stopAt('source'),
      });
      await turn();
      assert.equal(read.state, edge === 'none' ? 'done' : 'stopped');
      assert.deepEqual(heard, edge === 'none' ? [kind] : []);
      assert.equal(seam.active(), null);
    });
  }
}
test('a resolved first part and Stop in the same turn cannot start a second part', async () => {
  const line = text + '新しい本を選んで読み始めました。';
  const asked = [],
    heard = [];
  let finish;
  const seam = createVoiceSeam({
    client: {
      ...client,
      async speak({ text }) {
        asked.push(text);
        if (text === line)
          throw Object.assign(new Error('size'), { code: 'speech-input-too-large' });
        return { ...bytes, bytes: Uint8Array.of(asked.length) };
      },
    },
    player: {
      play(clip) {
        heard.push(clip.bytes[0]);
        return new Promise((resolve) => {
          finish = resolve;
        });
      },
      stop() {},
    },
  });
  const read = seam.read({ ...binding, sentences: [{ text: line }] });
  await turn();
  assert.ok(asked.length >= 3, 'original request and at least two split parts');
  assert.deepEqual(heard, [2]);
  finish('ended');
  read.stop();
  await turn();
  assert.deepEqual(heard, [2]);
  assert.equal(read.state, 'stopped');
});
