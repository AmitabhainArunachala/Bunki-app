import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { LwAudio } from '../../../prototypes/corridor/living-world/lw-foley.mjs';

const source = (name) =>
  readFileSync(
    new URL('../../../prototypes/corridor/living-world/' + name, import.meta.url),
    'utf8',
  );

test('Living World refuses an unapproved voice even when the device offers one', async () => {
  for (const file of ['lw-modal.mjs', 'lw-foley.mjs'])
    assert.doesNotMatch(source(file), /speechSynthesis|SpeechSynthesisUtterance/i);
  const audio = new LwAudio();
  let called = 0;
  audio.voice = {
    async init() {
      return false;
    },
    async speak() {
      called++;
      return true;
    },
    dispose() {},
  };
  assert.equal(await audio.init(), false);
  assert.equal(await audio.speak('声'), false);
  assert.equal(called, 0);
  audio.destroy();
});

test('only a confirmed playback is success and teardown releases the bridge', async () => {
  for (const result of [false, undefined, new Error('unavailable'), true]) {
    const audio = new LwAudio();
    const sent = [];
    let disposed = 0;
    audio.voice = {
      async init() {
        return true;
      },
      async speak(term) {
        sent.push(term);
        if (result instanceof Error) throw result;
        return result;
      },
      dispose() {
        disposed++;
      },
    };
    assert.equal(await audio.init(), true);
    assert.equal(await audio.speak(''), false);
    assert.equal(await audio.speak('声'), result === true);
    assert.deepEqual(sent, ['声']);
    audio.destroy();
    assert.equal(disposed, 1);
  }
});

test('Living World routes each voice action through one accessible missing notice', () => {
  const modal = source('lw-modal.mjs');
  assert.match(modal, /role="status"/);
  assert.match(modal, /No recording available\./);
  assert.equal(modal.match(/audio\.speak\(/g)?.length, 1);
  for (const action of ['voice', 'voice-kanji', 's2-hear', 's3-ear'])
    assert.ok(modal.includes('data-act="' + action + '"'));
  const css = source('lw.css');
  assert.match(css, /\.lw-voice-status/);
});
