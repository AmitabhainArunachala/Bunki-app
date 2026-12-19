import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import test from 'node:test';

const base = join(process.argv[2] || process.cwd(), 'prototypes/corridor');
const src = readFileSync(join(base, 'corridor.js'), 'utf8');
const pairing = readFileSync(join(base, 'shared-study-pairing.mjs'), 'utf8');
function helper(name) {
  const start = src.indexOf('\nfunction ' + name + '(');
  assert.ok(start >= 0, name);
  const end = src.indexOf('\n}', start + 1);
  assert.ok(end > start, name);
  return src.slice(start, end + 2);
}
function setup(storage, lang = 1) {
  const keep = { asked: false, persisted: null, at: 0 };
  const context = {
    recordKeep: keep,
    recordSize: null,
    navigator: { storage },
    window: { removeEventListener() {} },
    refreshRecordKeepLine() {},
    tx: (ja, en) => [ja, en][lang],
    recordSharePercent: () =>
      context.recordSize ? Math.floor(100 * context.recordSize.share) : null,
    el: (tag, cls, textContent = '') => ({
      tag,
      cls,
      textContent,
      dataset: {},
      append(...parts) {
        this.textContent += parts.map((part) => part?.textContent ?? part).join('');
      },
    }),
  };
  const names = ['settingsStudyLine', 'recordKeepLine', 'readRecordKeep', 'askToKeepRecord'];
  const exposed = vm.runInNewContext(
    '"use strict";\n' + names.map(helper).join('\n') + '\n({' + names.join(',') + '})',
    context,
    { timeout: 300, contextCodeGeneration: { strings: false, wasm: false } },
  );
  return { ...exposed, keep, context };
}
const tick = () => Promise.resolve().then(() => {});
const clear = { available: 'true', bound: 'false', paired: 'false', state: 'unpaired' };
const secret = 'never-paint-user-value';

test('The panel distinguishes an empty read from no store, without exposing learner identity', () => {
  assert.match(pairing, /block\.dataset\.available\s*=\s*String\(current\.available === true\)/);
  const fn = helper('settingsStudyLine');
  assert.doesNotMatch(fn, /(?:localStorage|indexedDB|\.learner|\.installation|\.token|fetch\()/);
  for (const language of [0, 1]) {
    const { settingsStudyLine: status } = setup({}, language);
    const local = language ? /Study is unpaired here/ : /学習用の接続はありません/;
    const offline = language ? /^Offline\./ : /^オフライン。/;
    for (const disconnected of [true, false]) {
      const words = (extra = {}, host = false) =>
        status(
          {
            dataset: { ...clear, installation: secret, learner: secret, ...extra },
          },
          disconnected,
          host,
        );
      assert.equal(offline.test(words()), disconnected);
      assert.match(words(), local);
      assert.match(words(), /Nihongo Study/);
      assert.doesNotMatch(words(), /saved|synced|同期済み|自動送信|never-paint-user-value/i);
      for (const values of [
        { available: 'false' },
        { available: undefined },
        { bound: 'true' },
        { paired: 'true' },
        { state: 'loading' },
        { state: 'unavailable' },
        { state: 'failed' },
        { state: 'ended' },
        { state: 'reopen' },
        { state: 'paired', paired: 'true', bound: 'true' },
        { state: 'unexpected' },
      ]) {
        const line = words(values);
        assert.equal(offline.test(line), disconnected);
        assert.doesNotMatch(line, local);
        assert.ok(!line.includes(secret));
      }
      assert.doesNotMatch(words({}, true), local);
      assert.doesNotMatch(status(null, disconnected, false), local);
    }
  }
});

test('No answer, blocked access and API failure stay visible and unknown', async () => {
  for (const storage of [
    undefined,
    {},
    {
      persisted() {
        throw Error('denied');
      },
    },
    {
      persisted: async () => {
        throw Error('denied');
      },
      persist: async () => {
        throw Error('denied');
      },
    },
    { persisted: async () => null, persist: async () => undefined },
  ]) {
    const h = setup(storage);
    h.readRecordKeep();
    h.askToKeepRecord();
    await tick();
    const line = h.recordKeepLine();
    assert.equal(h.keep.persisted, null);
    assert.notEqual(line.hidden, true);
    assert.equal(line.dataset.kept, 'unknown');
    assert.equal(line.textContent, 'Storage protection is unknown. Export a backup.');
  }
});

test('A delayed boot read cannot overrule the later one-time gesture. Capacity describes the file limit.', async () => {
  for (const answer of [true, false]) {
    let finish,
      asks = 0;
    const h = setup({
      persisted: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
      persist: async () => {
        ++asks;
        return answer;
      },
    });
    h.readRecordKeep();
    h.askToKeepRecord();
    h.askToKeepRecord();
    await tick();
    finish(!answer);
    await tick();
    assert.equal(asks, 1);
    assert.equal(h.keep.persisted, answer);
    h.context.recordSize = { share: 0.68 };
    const line = h.recordKeepLine();
    assert.equal(line.dataset.kept, answer ? 'yes' : 'no');
    assert.equal(
      line.textContent,
      (answer
        ? 'The browser protects this data from automatic cleanup.'
        : 'The browser may clear local data. Export a backup.') + ' · 68% of the backup limit',
    );
    assert.doesNotMatch(line.textContent, /Saved on|synced|paired|only/iu);
  }
});
