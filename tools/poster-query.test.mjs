/* global URL, document, process, window */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
if (process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT) {
  const { test } = await import('vitest');
  test('Atlas text and Japanese input in isolation', () => {
    execFileSync(process.execPath, ['--test', fileURLToPath(import.meta.url)], {
      encoding: 'utf8',
    });
  });
} else {
  const { test } = await import('node:test');
  await import('./poster-atlas.test.mjs');
  const wall = window.__BUNKI_POSTER__,
    root = document.body.children[0];
  const el = (k) => root.querySelector('[data-el="' + k + '"]'),
    act = (k) => root.querySelector('[data-act="' + k + '"]');
  const type = (s) => {
    const i = el('search');
    i.focus();
    i.value = s;
    i.fire('input');
    return i;
  };
  const enter = (i, attrs = {}) => i.fire('keydown', { key: 'Enter', ...attrs });
  const start = () => {
    wall.close();
    window.__SKY__ = { openKanji: () => false, openWord: () => false };
    wall.open();
    wall.clearFilters();
    act('close-detail').click();
    act('clear-search').click();
  };
  const ruby = '「文」<ruby>文<rt>ぶん</rt></ruby>（ぶん） & "かぎ" ・ 2 < 3 > 1';
  test('literal Japanese, ruby and punctuation survive no-hit keyboard search and chip deletion', () => {
    start();
    const input = type(ruby);
    assert.equal(Boolean(el('ac').querySelector('ruby')), false);
    assert.ok(el('ac').textContent.includes(ruby));
    enter(input);
    assert.equal(wall.state.selectedChar, null);
    assert.equal(wall.state.wordFocus, null);
    assert.equal(wall.state.filters[0].value, ruby);
    const chip = el('chips').querySelector('.kp-chip');
    assert.equal(Boolean(chip.querySelector('ruby')), false);
    assert.ok(chip.textContent.includes(ruby));
    assert.ok(chip.querySelector('button').getAttribute('aria-label').includes(ruby));
    chip.querySelector('button').click();
    assert.equal(wall.state.filters.length, 0);
  });
  test('literal labels, same ruby text twice and zero count leave precisely one selectable word', () => {
    start();
    const get = wall.data.suggestQueries;
    try {
      const item = {
        kind: 'word',
        word: '沸騰',
        reading: 'ふっとう',
        meaning: ruby,
        chars: ['沸', '騰'],
        title: '沸騰 （ふっとう） · ' + ruby + ' ' + ruby,
        badge: '語 & <字>',
        count: 0,
      };
      wall.data.suggestQueries = () => [item];
      const input = type('沸騰'),
        row = el('ac').querySelector('.kp-ac-row');
      assert.ok(row);
      assert.equal(Boolean(row.querySelector('ruby')), false);
      assert.equal(row.querySelector('.kp-ac-badge').textContent, item.badge);
      assert.ok(row.textContent.includes(item.title));
      assert.equal(row.querySelector('.kp-ac-cnt').textContent, '0');
      assert.equal(el('ac').querySelectorAll('.kp-ac-row').length, 1);
      enter(input);
      assert.equal(wall.state.wordFocus.word, '沸騰');
      assert.equal(Boolean(el('word-focus').querySelector('ruby')), false);
      assert.ok(el('word-focus').textContent.includes(ruby));
    } finally {
      wall.data.suggestQueries = get;
    }
  });
  test('IME confirmation and empty Enter never open a stale match', () => {
    start();
    const input = type('文');
    enter(input, { isComposing: true });
    assert.equal(wall.state.selectedChar, null);
    enter(input, { keyCode: 229 });
    assert.equal(wall.state.selectedChar, null);
    enter(input);
    assert.equal(wall.state.selectedChar, '文');
    act('close-detail').click();
    type('沸騰');
    act('clear-search').click();
    enter(input);
    assert.equal(wall.state.selectedChar, null);
    assert.equal(wall.state.wordFocus, null);
    assert.equal(wall.state.filters.length, 0);
    type('文');
    input.value = '沸騰';
    enter(input);
    assert.equal(wall.state.wordFocus?.word, '沸騰');
    assert.equal(wall.state.selectedChar, null);
  });
  test('arrow selection still chooses the requested reading of the same written word', () => {
    start();
    const get = wall.data.suggestQueries;
    try {
      wall.data.suggestQueries = () =>
        ['きょう', 'こんにち'].map((reading) => ({
          kind: 'word',
          word: '今日',
          reading,
          meaning: 'today',
          chars: ['今', '日'],
          title: '今日・' + reading,
          badge: '語',
        }));
      const input = type('今日');
      input.fire('keydown', { key: 'ArrowDown' });
      enter(input);
      assert.equal(wall.state.wordFocus?.reading, 'こんにち');
      let pair;
      window.__SKY__.openWord = (w, r) => {
        pair = [w, r];
        return false;
      };
      act('open-word-in-sky').click();
      assert.deepEqual(pair, ['今日', 'こんにち']);
      assert.ok(wall.isOpen());
    } finally {
      wall.data.suggestQueries = get;
    }
  });
  test('the key stays reachable outside fullscreen and leaves room to type on a phone', () => {
    start();
    wall.setColorBy('funky');
    const key = el('remix-key'),
      summary = key.querySelector('summary');
    assert.equal(Boolean(key.closest('.kp-fs-pill')), false);
    assert.ok(summary.getAttribute('aria-label'));
    assert.ok(!key.classList.contains('is-hidden'));
    const css = readFileSync(
      new URL('../prototypes/corridor/poster/poster.css', import.meta.url),
      'utf8',
    );
    assert.ok(/\.kp-rk-summary\s*\{[^}]*\b(?:width|inline-size):\s*44px/.test(css));
    assert.ok(
      /\[data-fullscreen=['"]1['"]\][^{]*\.kp-ac\s*\{[^}]*\b(?:width|inline-size):[^}]*100vw/.test(
        css,
      ),
    );
    assert.equal(/\.kp-rk-[\w-]+\s*\{[^}]*font:[^;}]*\binherit\s*;/.test(css), false);
  });
  test('a word preview lights the entire match equally and a literal kanji retains its beacon', () => {
    const app = readFileSync(
      new URL('../prototypes/corridor/poster/poster-app.mjs', import.meta.url),
      'utf8',
    );
    const canvas = readFileSync(
      new URL('../prototypes/corridor/poster/poster-canvas.mjs', import.meta.url),
      'utf8',
    );
    const a = app.indexOf('  function previewHitsOnWall('),
      b = app.indexOf('\n  function ', a + 8);
    const c = canvas.indexOf('    setSearchPreview('),
      d = canvas.indexOf('    highlightWordOnWall(', c);
    assert.ok(a >= 0 && b > a && c >= 0 && d > c);
    const env = { searchPreviewSet: null, searchPreviewFocus: null, scheduleDraw() {} };
    vm.runInNewContext('const canvasEngine={' + canvas.slice(c, d) + '};\n' + app.slice(a, b), env);
    const word = { kind: 'word', word: '沸騰', chars: ['沸', '騰'] },
      single = { kind: 'kanji', item: { char: '文' } };
    env.previewHitsOnWall([word, single], 0);
    assert.deepEqual([...env.searchPreviewSet], ['沸', '騰']);
    assert.equal(env.searchPreviewFocus, null);
    env.previewHitsOnWall([word, single], 1);
    assert.equal(env.searchPreviewFocus, '文');
    env.previewHitsOnWall([]);
    assert.equal(env.searchPreviewSet, null);
  });
}
