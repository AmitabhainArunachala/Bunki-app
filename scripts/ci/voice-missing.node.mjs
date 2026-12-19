import test from 'node:test';
import assert from 'node:assert/strict';
import { voiceLineOf, voiceShortOf } from '../../prototypes/corridor/modules/voice-lines.mjs';

test('text outside the approved set has the same localized notice as Study without a retry prompt', () => {
  assert.deepEqual(voiceLineOf('recording-missing'), [
    'この部分の録音はありません。',
    'No recording for this text.',
  ]);
});
test('an unavailable passage on a compact control states exactly what is missing', () => {
  const words = voiceShortOf('recording-missing');
  assert.deepEqual(words, ['録音なし', 'No recording']);
  words[0] = '';
  assert.deepEqual(voiceShortOf('recording-missing'), ['録音なし', 'No recording']);
});
test('a limit, an unparseable text and a transient failure remain distinct', () => {
  assert.match(voiceLineOf('budget-exhausted')[1], /voice limit/);
  assert.doesNotMatch(voiceLineOf('speech-input-invalid')[1], /try again/i);
  assert.match(voiceLineOf('speak-failed')[1], /try again/i);
  assert.deepEqual(voiceLineOf('provider detail'), voiceLineOf('speak-failed'));
});
