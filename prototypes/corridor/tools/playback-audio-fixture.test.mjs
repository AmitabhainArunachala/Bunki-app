import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { installPrimerProbe } from './playback-audio-fixture.mjs';

test('only the shared player’s exact silent primer is exempt from the play count', () => {
  // Run the same self-contained function Playwright installs, with no media or device.
  const frame = { window: {}, atob };
  runInNewContext(`(${installPrimerProbe})();`, frame);
  const primer = frame.window.__isPlaybackPrimer;
  const player = { matches: selector => selector === 'audio[data-speak-audio]' };
  const source = readFileSync(new URL('../modules/voice-layer.mjs', import.meta.url), 'utf8');
  const generator = source.match(/^function silenceUrl\(view\) \{[\s\S]*?^\}/mu)?.[0];
  assert.ok(generator, 'the app still produces a distinct primer');
  const url = runInNewContext(`(${generator})({ btoa })`, { btoa });
  const bytes = Buffer.from(url.split(',')[1], 'base64');
  const wav = body => `data:audio/wav;base64,${body.toString('base64')}`;

  for (const bad of [null, '', 'data:audio/wav;base64,!', 'audio/narration/sakura/one.m4a', wav(bytes.subarray(0, -1))])
    assert.equal(primer(player, bad), false);
  for (const index of [0, 4, 12, 16, 20, 22, 24, 28, 32, 34, 36, 40, 44, 443, bytes.length - 1]) {
    const changed = Buffer.from(bytes);
    changed[index] ^= 1;
    assert.equal(primer(player, wav(changed)), false, `altered WAV byte ${index} must count`);
  }
  assert.equal(primer({ matches: () => false }, url), false);
  assert.equal(primer(player, url), true);
});
