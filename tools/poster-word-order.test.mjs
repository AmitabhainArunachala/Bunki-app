/* global URL, process */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
const app = readFileSync(
  new URL('../prototypes/corridor/poster/poster-app.mjs', import.meta.url),
  'utf8',
);
const css = readFileSync(
  new URL('../prototypes/corridor/poster/poster.css', import.meta.url),
  'utf8',
);

function focus(word, chars) {
  const a = app.indexOf('  function setWordFocus('),
    b = app.indexOf('\n  function ', a + 8);
  assert.ok(a >= 0 && b > a);
  let displayed, framed;
  const state = { corpusScope: 'joyo', filters: [], selectedChar: '文' },
    noop = () => {};
  const env = {
    state,
    data: {
      byChar: new Map([...'文化沸騰明日一今'].map((char) => [char, { char, isJoyo: true }])),
    },
    canvasEngine: {
      setElevated: noop,
      setSelected: noop,
      setSearchPreview: noop,
      setRelationLens: noop,
      frameChars: (list) => {
        framed = [...list];
      },
    },
    el: () => ({ classList: { add: noop } }),
    buildWordFocusDom: (w) => {
      displayed = w;
    },
    renderRelationBar: noop,
    renderElevatedBar: noop,
    renderPoster: noop,
  };
  vm.runInNewContext(app.slice(a, b), env);
  const reading = {
    文化: 'ぶんか',
    明日: 'あした',
    沸騰: 'ふっとう',
    一日一日: 'いちにちいちにち',
    文化と今: 'ぶんかといま',
  }[word];
  const hit = Object.freeze({ word, reading, meaning: '', chars: Object.freeze(chars) });
  assert.ok(env.setWordFocus(hit));
  assert.equal(displayed.word, word);
  assert.equal(displayed.reading, hit.reading);
  assert.equal(state.selectedChar, null);
  assert.deepEqual([...displayed.chars], framed);
  return framed;
}
test('whole word keeps its spelling while optional character actions obey print order', () => {
  assert.deepEqual(focus('文化', ['化', '文']), ['文', '化']);
  assert.deepEqual(focus('明日', ['日', '明']), ['明', '日']);
  assert.deepEqual(focus('沸騰', ['沸', '騰']), ['沸', '騰']);
  assert.deepEqual(focus('一日一日', ['日', '一']), ['一', '日']);
  assert.deepEqual(focus('文化', ['化', '今', '化']), ['化']);
  assert.deepEqual(focus('文化と今', ['今', 'と', '文', '化']), ['文', '化', '今']);
});
test('phone header keeps the right-aligned color key in the same row as search', () => {
  const phone = css.slice(css.indexOf('@media (max-width: 820px)'));
  assert.ok(/\.kp-wing-l\s*\{[^}]*flex-wrap:\s*nowrap/.test(phone));
});
