import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) =>
  readFileSync(new URL('../../prototypes/corridor/' + f, import.meta.url), 'utf8');
const src = read('corridor.js');
const pref = src.slice(src.indexOf('const WORD_VOICE_KEY ='), src.indexOf('const wordVoice ='));
function mount(saved, throwOnRead = false) {
  const writes = [];
  const sandbox = vm.createContext({
    S: {},
    retireCardVoice() {},
    retireCardAudio() {},
    localStorage: {
      getItem(key) {
        assert.equal(key, 'kairo-voice-by-itself-v2');
        if (throwOnRead) throw Error('private');
        return saved;
      },
      setItem(k, v) {
        writes.push([k, v]);
      },
    },
  });
  vm.runInContext(
    pref +
      '\nthis.get=()=>wordPref(WORD_VOICE_KEY,"wordVoice",WORD_VOICE);this.on=()=>setWordPref(WORD_VOICE_KEY,"wordVoice",WORD_VOICE,"on")',
    sandbox,
  );
  return { sandbox, writes };
}
test('off unless he chose on, off when unset or inaccessible, no writes until the user chooses (M16)', () => {
  for (const value of ['on', 'off', null, 'anything', 'true', '']) {
    const { sandbox, writes } = mount(value);
    assert.equal(sandbox.get(), value === 'on' ? 'on' : 'off');
    assert.deepEqual(writes, []);
  }
  const { sandbox, writes } = mount('on', true);
  assert.equal(sandbox.get(), 'off');
  assert.deepEqual(writes, []);
  sandbox.on();
  assert.equal(sandbox.get(), 'on');
  assert.deepEqual(writes, [['kairo-voice-by-itself-v2', 'on']]);
});
test('settings name stays stable with a truthful bilingual explanation', () => {
  const row = read('modules/learner.mjs')
    .split("row('settings-voice', ...VOICE_WORDS.speakOnReveal,")[1]
    .split('wordVoice()')[0];
  assert.match(row, /reveal/i);
  assert.match(row, /答え/);
  assert.match(row, /['"]on['"]/);
  assert.match(row, /['"]off['"]/);
});
