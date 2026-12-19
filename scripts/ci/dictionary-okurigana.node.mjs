// 4b. No package installs, live dictionary, DOM, storage, browser or speech.
// Run from the checkout root. Only modules/dictionary.mjs is required.
// These small normalization bindings reproduce the corridor.js imports at 130cd87d.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source = readFileSync('prototypes/corridor/modules/dictionary.mjs', 'utf8');
const start = source.indexOf('function annotationPieceReadings(');
const end = source.indexOf('function appendJapaneseLookup(', start);
assert(start >= 0 && end > start, 'preserve the dictionary annotation detector boundary');
const KATA_TO_HIRA_OFFSET = 0x30a1 - 0x3041;
const kataToHira = (s) =>
  s.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - KATA_TO_HIRA_OFFSET));
const ANNOTATION_DIGITS = {
  0: ['ぜろ', 'れい'],
  1: ['いち'],
  2: ['に'],
  3: ['さん'],
  4: ['よん', 'し'],
  5: ['ご'],
  6: ['ろく'],
  7: ['なな', 'しち'],
  8: ['はち'],
  9: ['きゅう', 'く'],
};
const annotationKana = (value) => kataToHira(String(value || '')).replace(/[\s・]/gu, '');
const detector = (D = { dict: {}, kanji: {} }) =>
  runInNewContext(
    source.slice(start, end) +
      '\n({phoneticAnnotationIndices,phoneticAnnotationRanges,phoneticAnnotationCandidates})',
    { D, kataToHira, ANNOTATION_DIGITS, annotationKana },
  );
const arrays = (items) => Array.from(items, (row) => Array.from(row));
function verify(tokens, expected, positions, D) {
  const before = JSON.stringify(tokens);
  const { phoneticAnnotationIndices, phoneticAnnotationRanges } = detector(D);
  const text = tokens.map((t) => t.s).join('');
  assert.deepEqual(
    arrays(phoneticAnnotationRanges(text, tokens)),
    expected,
    'exact UTF-16 ranges in ' + text,
  );
  assert.deepEqual(
    [...phoneticAnnotationIndices(tokens)],
    positions,
    'only phonetic token indices in ' + text,
  );
  assert.equal(JSON.stringify(tokens), before, 'no token rewrites');
}
const check = (word, r, annotation, want = true, ascii = false) => {
  const opening = ascii ? '(' : '（',
    closing = ascii ? ')' : '）';
  const pre = '今日は',
    parts = [
      { s: pre },
      { s: word, r },
      { s: opening },
      { s: annotation },
      { s: closing },
      { s: '。' },
    ];
  const from = pre.length + word.length;
  verify(parts, want ? [[from, from + 2 + annotation.length]] : [], want ? [2, 3, 4] : []);
};
test('controls preserve bare kanji with a verified reading, including katakana and ASCII parentheses', () => {
  check('森', 'もり', 'もり');
  check('森', 'もり', 'モリ', true, true);
});
test('grouped 聞く（きく） identifies its reading on token evidence without a dictionary', () => {
  check('聞く', 'きく', 'きく');
});
test('grouped 行った（いった） uses the inflected token, including ASCII and katakana', () => {
  check('行った', 'いった', 'いった');
  check('行った', 'いった', 'イッタ', true, true);
});
test('same okurigana as separate tokens still aligns exactly', () => {
  verify([{ s: '聞', r: 'き' }, { s: 'く' }, { s: '（きく）' }, { s: '。' }], [[2, 6]], [2]);
  verify([{ s: '行っ', r: 'いっ' }, { s: 'た' }, { s: '（いった）' }, { s: '。' }], [[3, 8]], [2]);
});
test('an attached closing mark must preserve the precise boundary for the renderer', () => {
  verify(
    [{ s: '聞く', r: 'きく' }, { s: '（' }, { s: 'きく' }, { s: '）へ' }, { s: '。' }],
    [[2, 6]],
    [1, 2, 3],
  );
});
test('a genuine aside stays on the page even if it is kana and immediately adjacent', () => {
  check('聞く', 'きく', 'たぶん', false);
  check('行った', 'いった', 'おそらく', false);
  check('聞く', 'きく', 'たぶん', false, true);
  check('森', 'もり', 'たぶん', false);
});
test('a mismatched reading or unknown word never becomes a phonetic annotation by punctuation alone', () => {
  check('聞く', 'きく', 'かく', false);
  check('行った', 'いった', 'いく', false);
  check('聞く', '', 'きく', false);
});
test('an unrelated final character in a larger token must not hide a real aside', () => {
  verify([{ s: '森林地帯', r: 'しんりんちたい' }, { s: '（タイ）' }], [], [], {
    dict: {},
    kanji: { 帯: { on: ['タイ'] } },
  });
});
test('two annotated forms and one ordinary aside retain exact order after supplementary characters', () => {
  const pre = '𠮷は',
    a = '聞く',
    r = '（きく）',
    join = '。',
    b = '行った',
    s = '（いった）';
  const tokens = [
    { s: pre },
    { s: a, r: 'きく' },
    { s: r },
    { s: join },
    { s: a, r: 'きく' },
    { s: '（たぶん）' },
    { s: join },
    { s: b, r: 'いった' },
    { s: s },
  ];
  const text = tokens.map((t) => t.s).join(''),
    first = text.indexOf(r),
    last = text.indexOf(s);
  verify(
    tokens,
    [
      [first, first + r.length],
      [last, last + s.length],
    ],
    [2, 8],
  );
});
