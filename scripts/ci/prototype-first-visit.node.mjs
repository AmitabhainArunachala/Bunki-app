import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const root = new URL('../../prototypes/corridor/', import.meta.url);
const read = (end) => readFileSync(new URL('prototype-layer.' + end, root), 'utf8');
const source = read('mjs'),
  css = read('css');
test('the bilingual first-open hint is a label and does not promise missing badges', () => {
  const property = source.match(
    /intro\.querySelector\(['"]\.pl-intro-text['"]\)\.textContent\s*=\s*t\(([^;]+)\)/u,
  )?.[1];
  assert.ok(property);
  const [ja, en] = [...property.matchAll(/['"]([^'"]+)['"]/gu)].map((m) => m[1]);
  assert.match(ja, /試作/u);
  assert.match(en, /prototype/iu);
  assert.match(en, /new/iu);
  assert.match(en, /notes/iu);
  assert.ok([...en].length <= 30 && [...ja].length <= 15);
  assert.doesNotMatch(en, /carry|mark/iu);
});
test('the note is scoped to first arrival, not every learner page', () => {
  assert.ok(/(?:data-view|dataset\.view)/u.test(css + source));
  assert.ok(
    /(?:drift|shelf)[^}]{0,220}\.pl-intro/u.test(css) ||
      /intro[^\n;]*(?:drift|shelf)|(?:drift|shelf)[^\n;]*intro/iu.test(source) ||
      /function \w*(?:intro|hint|landing|arrival)\w*\([^)]*\)[^{]*\{[^}]*?(?:shelf|drift)/iu.test(
        source,
      ),
  );
  assert.match(source, /\b(?:pointerdown|click|keydown)\b/u);
});
test('first-open dismissal, feedback and placement stay reachable', () => {
  assert.match(source, /intro\.hidden\s*=\s*read\(INTRO_KEY\)\s*===\s*'1'/u);
  assert.match(source, /write\(INTRO_KEY,\s*'1'\)/u);
  assert.match(source, /button\('pl-intro-ok',\s*'',\s*dismissIntro\)/u);
  assert.match(source, /function place\(/u);
  assert.match(source, /appUnder\(/u);
  const ack = css.match(/\.pl-intro-ok\s*\{([^}]+)\}/u)?.[1] ?? '';
  assert.match(ack, /min-width:\s*44px/u);
  assert.match(ack, /min-height:\s*44px/u);
  assert.match(css, /\.pl-intro\[hidden\][^{]+\{\s*display:\s*none/u);
});
