import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import vm from 'node:vm';
import { test } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { kanjiExampleWord } from '../prototypes/corridor/modules/kanji-example-words.mjs';
const file = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const json = (p) => JSON.parse(file('prototypes/corridor/data/' + p + '.json'));
const { words: dict } = json('share_alike/dict');
const { kanji } = json('share_alike/kanji');
const dir = 'proprietary_safe/examples/';
const { sharding, sources } = json(dir + 'manifest');
const get = (kind, n) => json(dir + kind + '-' + String(n).padStart(2, '0'));
const index = Object.assign({}, ...Array.from({ length: 16 }, (_, i) => get('ex', i)));
const sentences = Array.from({ length: sharding.sentenceShards }, (_, i) => get('s', i)).flat();
const D = { dict, kanji, kanjiWords: {}, exampleBank: new Map() };
const host = vm.runInNewContext(
  corridorDeclarations('corridor.js', [
    'inflateExampleToken',
    'livingWordFor',
    'beginnerWords',
    'sentenceRuby',
    'practiceExampleRows',
    'livingWorldHost',
  ]) + '; ({...livingWorldHost(), inflateExampleToken, beginnerWords})',
  {
    D,
    kanjiExampleWord,
    tx: (_, en) => en,
    wordExamples: () => {
      throw Error('the dictionary selection already lost exact examples');
    },
    Map,
  },
);
const rows = (w) =>
  (index[w] || []).map((sid) => {
    const [t, en, s, flag] = sentences[sid];
    return {
      tokens: t.map(host.inflateExampleToken),
      en,
      bank: true,
      grim: flag === 'g',
      late: flag ? 2 : Number(sources[s].name.startsWith('ja.wikinews')),
    };
  });
const text = (r) => r.tokens.map((t) => t.s).join('');
const see = (w) => {
  D.exampleBank.set(w, rows(w));
  return host.findExamples(w, 2);
};
test('the actual host selects only verified spelling, reading, source and word, even before dictionary shards arrive', () => {
  for (const w of ['二人', '街角', '伸びる', '緩い', '臭い', '博士', '規則', '携帯', '祭り']) {
    const chosen = see(w);
    assert(chosen.length, w);
    assert(chosen[0].ja.includes(w), w);
    assert.doesNotMatch(chosen[0].ja, /不規則|後の祭り|携帯電話/u);
    for (const pick of chosen) {
      assert(
        rows(w).some(
          (r) =>
            !r.late &&
            r.en === pick.en &&
            text(r) === pick.ja &&
            r.tokens.some((t) => t.s === w && t.b === w && t.c && t.r === dict[w].r),
        ),
        w,
      );
    }
  }
});
test('automatically chosen practice takes the generated word and an exact bilingual example from the raw bank', () => {
  let checked = 0;
  for (const c of Object.keys(kanji)) {
    const w = kanjiExampleWord(c);
    if (!w) continue;
    D.kanjiWords[c] = ['川; 河', '地図', '一人', w];
    assert.equal(host.findBeginnerWord(c).word, w, c);
    assert(!host.beginnerWords(c).some((i) => i.word.includes(';')));
    const chosen = see(w);
    if (!chosen.length) continue;
    ++checked;
    for (const ex of chosen) {
      assert(ex.ja.includes(c) && ex.en && ex.ja.length <= 46 && ex.ruby.includes('{TARGET}'), w);
      assert(
        rows(w).some(
          (r) =>
            !r.late &&
            r.en === ex.en &&
            text(r) === ex.ja &&
            r.tokens.some((t) => t.s === w && t.b === w && t.c && t.r === dict[w].r),
        ),
        w,
      );
    }
  }
  assert(checked > 1750, 'real coverage: ' + checked);
});
test('cold prompts pass through the same selector and never use an unmatched or unsupported hint', () => {
  const w = '規則';
  const t = { s: w, b: w, c: true, r: dict[w].r };
  const entry = { tokens: [t, { s: 'を守る。' }], en: 'Follow the rules.', bank: true, late: 0 };
  D.exampleBank.set(w, [
    { ...entry, late: 1 },
    { ...entry, grim: true },
    { ...entry, bank: false },
    { ...entry, en: '' },
    { ...entry, tokens: [t, { s: 'を守る。』' }] },
    { ...entry, tokens: [t, { s: 'を守る。' }, t, { s: 'だ。' }] },
  ]);
  assert.equal(host.findExamples(w).length, 0);
  D.exampleBank.set(w, [entry, entry]);
  assert.equal(host.findExamples(w).length, 1);
  assert.match(
    corridorDeclarations('corridor.js', ['livingReadingLines']),
    /practiceExampleRows\(/u,
  );
});
test('the build contains the new leaves and only missing compound keys request the supplement', () => {
  const builder = file('scripts/build-corridor-site.mjs');
  for (const name of ['kanji-example-words', 'kanji-in-word', 'example-compounds'])
    assert(builder.includes('modules/' + name + '.mjs'), name);
  const source = corridorDeclarations('corridor.js', ['ensureBankExamples']);
  assert(source.includes("import('./modules/example-compounds.mjs')"));
  assert.match(source, /compoundExampleIds\(word\)/u);
  assert.match(source, /compoundExampleTokens\(word/u);
  assert.match(file('prototypes/corridor/corridor.js'), /import \{ kanjiExampleWord \} from/u);
});
