import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import vm from 'node:vm';
import { test } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { kanjiSensesInWord } from '../prototypes/corridor/modules/kanji-in-word.mjs';

const base = new URL('../prototypes/corridor/data/share_alike/', import.meta.url);
const load = (name) => JSON.parse(readFileSync(new URL(name + '.json', base), 'utf8'));
const { kanji } = load('kanji');
const { words: dict } = load('dict');
const meanings = new Map(load('reference-extra').kanjiFacts);
const render = corridorDeclarations('corridor.js', ['renderWordNode']);
const read = corridorDeclarations('modules/dictionary.mjs', ['kanjiReadingsInWord']);
const stop = new Error('stop after word header and kanji');
function el(tag, className, value) {
  return {
    tag,
    className,
    dataset: {},
    textContent: value || '',
    children: [],
    get childElementCount() {
      return this.children.length;
    },
    append(...items) {
      this.children.push(...items.filter(Boolean));
    },
  };
}
function show(word, { lang = 'en', unresolved = false, rec = dict[word], seq } = {}) {
  const node = { id: word, t: 'word', seq, reading: unresolved ? 'くう' : rec.r };
  const sheet = el('article');
  const fn = vm.runInNewContext(read + '\n' + render + ';renderWordNode', {
    D: { dict, kanji, words: {}, kanjiWords: {} },
    S: { lang },
    el,
    document: { createTextNode: (textContent) => ({ textContent }) },
    window: {},
    lookup: () => rec,
    readingAsksIndex: () => unresolved,
    dictionaryDetailsFor: () => [],
    WORD_FACT_POS: {},
    tx: (ja, en) => (lang === 'ja' ? ja : en),
    withEn: (x) => x,
    renderDepthBasis: () => {},
    renderKanjiCourseDoor: () => {},
    referenceCollectionChip: () => el('button'),
    lensDoor: () => null,
    wordsWithKanjiAs: () => [],
    dictionaryLoneDoor: () => {
      throw stop;
    },
    renderDictionaryHomographs: () => {
      throw stop;
    },
    kanjiSensesInWord,
    kanjiReferenceView: (c) => ({ meanings: meanings.get(c) }),
    kanjiDisplayRecord: (c) => kanji[c],
    entryRow: (cls, handler, ...kids) => {
      const item = el('button', cls);
      item.append(...kids);
      return item;
    },
  });
  try {
    fn(sheet, node);
  } catch (e) {
    if (e !== stop) throw e;
  }
  const all = (n) => [n, ...(n.children ?? []).flatMap(all)];
  return {
    top: sheet.children,
    find: (cls) =>
      all(sheet)
        .filter((x) => x.className === cls)
        .map((x) => x.textContent),
  };
}

test('English has its own line immediately under the word reading and above every secondary action', () => {
  for (const w of ['拝見', '参拝', '会場', '参加', '大人', '運営', '地図', '音楽', '辛い', '米']) {
    const { top, find } = show(w);
    assert.deepEqual(
      top.slice(0, 3).map((x) => x.className),
      ['headword', 'reading', 'word-lead'],
      w,
    );
    assert.equal(top[2].lang, 'en');
    assert.deepEqual(find('word-lead'), [dict[w].m[0]]);
  }
});
test('no translation borrowed from the other reading or unsolved match', () => {
  const rec = { head: '辛い', r: 'つらい', m: ['painful', 'hard'], k: ['辛'], seq: 'demo' };
  assert.deepEqual(show('辛い', { seq: rec.seq, rec }).find('word-lead'), ['painful']);
  assert.deepEqual(show('辛い', { unresolved: true }).find('word-lead'), []);
  assert.deepEqual(show('辛い', { unresolved: true }).find('row-sense'), []);
  assert.deepEqual(show('参拝', { lang: 'ja' }).find('word-lead'), []);
  assert.deepEqual(show('参拝', { lang: 'ja' }).find('row-sense'), []);
});
test('the user sees the senses for the selected word, never unrelated isolated labels', () => {
  for (const [w, expect] of [
    ['参拝', ['visit', 'worship']],
    ['参加', ['participate', 'join']],
    ['会場', ['meeting', 'place']],
    ['大人', []],
    ['一日', ['one', 'day']],
    ['地図', ['map']],
  ]) {
    assert.deepEqual(
      show(w)
        .find('row-sense')
        .map((x) => x.toLowerCase()),
      expect,
      w,
    );
  }
});
test('a later figurative or colloquial gloss or a stripped qualifier cannot manufacture a label', () => {
  for (const [w, no] of [
    ['低気圧', 'mood'],
    ['下等', 'class (first)'],
    ['寒冷', 'cold (beer, person)'],
    ['丸', 'full (month)'],
  ]) {
    assert(
      !show(w)
        .find('row-sense')
        .map((x) => x.toLowerCase())
        .includes(no),
      w,
    );
  }
  const data = { meanings: () => ['class (first)', 'cold (beer, person)'] };
  for (const glosses of [['lower class'], ['cold'], [{ text: 'cold' }]]) {
    assert.equal(
      kanjiSensesInWord({ chars: ['甲'], glosses, readings: ['コウ'] }, data)[0].meaning,
      '',
    );
  }
});
