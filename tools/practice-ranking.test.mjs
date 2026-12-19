import { test } from 'vitest';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { kanjiExampleWord } from '../prototypes/corridor/modules/kanji-example-words.mjs';
const json = (p) =>
  JSON.parse(
    readFileSync(new URL('../prototypes/corridor/data/' + p + '.json', import.meta.url), 'utf8'),
  );
const { words: dict } = json('share_alike/dict');
const { kanji } = json('share_alike/kanji');
const dir = 'proprietary_safe/examples/';
const { sharding, sources } = json(dir + 'manifest');
const load = (kind, count) =>
  Array.from({ length: count }, (_, n) => json(dir + kind + '-' + String(n).padStart(2, '0')));
const index = Object.assign({}, ...load('ex', 16)),
  sentences = load('s', sharding.sentenceShards).flat();
const D = { dict, kanji, exampleBank: new Map() };
const { read, eligible, inflate } = vm.runInNewContext(
  corridorDeclarations('modules/dictionary.mjs', ['kanjiReadingsInWord']) +
    '\n' +
    corridorDeclarations('corridor.js', ['practiceExampleRows', 'inflateExampleToken']) +
    ';({read:kanjiReadingsInWord,eligible:practiceExampleRows,inflate:inflateExampleToken})',
  { D },
);
test('the chosen word has a standalone example, and teaches the target sound wherever both are available', () => {
  const usable = new Set(),
    clear = new Set(),
    lost = [],
    unsupported = [];
  for (const [w, r] of Object.entries(dict)) {
    if (
      !/^[ぁ-ゖ一-鿿々ー]{2,4}$/u.test(w) ||
      !r.r ||
      !/^[ぁ-ゖー]+$/u.test(r.r) ||
      !r.m?.[0] ||
      !index[w]
    )
      continue;
    D.exampleBank.set(
      w,
      index[w].map((sid) => {
        const [t, en, src, f] = sentences[sid];
        return {
          bank: true,
          late: f || !sources[src] || sources[src].name.startsWith('ja.wikinews') ? 1 : 0,
          tokens: t.map(inflate),
          en,
        };
      }),
    );
    if (!eligible(w, r.r).length) continue;
    const chs = Array.from(w).filter((c) => kanji[c]),
      sounds = read(chs, r.r, w);
    for (const c of new Set(r.k))
      if (kanji[c] && chs.includes(c)) {
        usable.add(c);
        if (sounds[chs.indexOf(c)]) clear.add(c);
      }
  }
  for (const c of usable) {
    const w = kanjiExampleWord(c);
    if (!w || !eligible(w, dict[w].r).length) {
      lost.push([c, w]);
      continue;
    }
    const chs = Array.from(w).filter((c) => kanji[c]);
    if (clear.has(c) && !read(chs, dict[w].r, w)[chs.indexOf(c)]) unsupported.push([c, w]);
  }
  assert(usable.size > 1800 && clear.size > 1800);
  assert.deepEqual(lost, []);
  assert.deepEqual(unsupported, []);
  assert.equal(kanjiExampleWord('小'), '小さい');
  assert.notEqual(kanjiExampleWord('人'), '大人');
  assert.notEqual(kanjiExampleWord('木'), '木綿');
}, 20000);

test('practice favors an independent noun, even when the neighboring part is not a content word', () => {
  // No compound index here. The stricter dictionary check filters known compounds separately.
  const exampleBank = new Map();
  const rank = vm.runInNewContext(
    corridorDeclarations('corridor.js', ['practiceExampleRows']) + '; practiceExampleRows',
    { D: { dict: {}, exampleBank } },
  );
  for (const [term, reading, before, after, demote] of [
    ['地図', 'ちず', { s: '道路', p: '名詞', c: 1 }, null, true],
    ['駅', 'えき', { s: '東京', p: '名詞', c: 0 }, null, true],
    ['幹線', 'かんせん', { s: '新', p: '接頭辞', c: 0 }, null, true],
    ['図書', 'としょ', null, { s: '館', p: '接尾辞', c: 0 }, true],
    ['茶', 'ちゃ', { s: 'お', p: '接頭辞', c: 0 }, null, false],
    ['家族', 'かぞく', { s: 'ご', p: '接頭辞', c: 0 }, null, false],
    ['父', 'ちち', null, { s: 'たち', p: '接尾辞', c: 0 }, false],
    ['先生', 'せんせい', null, { s: '方', p: '接尾辞', c: 0 }, false],
    ['電話', 'でんわ', { s: '頃', p: '接尾辞', c: 0 }, null, false],
    ['毎日', 'まいにち', null, { s: '約', p: '接頭辞', c: 0 }, false],
  ]) {
    const target = { s: term, b: term, r: reading, p: '名詞', c: 1 };
    const row = (...tokens) => ({
      tokens: tokens.filter(Boolean),
      en: 'A description.',
      bank: true,
      late: 0,
    });
    const near = row(before, target, after, { s: 'について話した。' });
    const alone = row({ s: 'きのうの朝、' }, target, { s: 'についてくわしく話した。' });
    const original = Object.freeze([near, alone]);
    exampleBank.set(term, original);
    const result = rank(term, reading);
    assert.equal(result.length, 2, term);
    assert.equal(result[0], demote ? alone : near, term);
    assert.equal(result[1], demote ? near : alone, term);
    assert.equal(original[0], near);
  }
});
