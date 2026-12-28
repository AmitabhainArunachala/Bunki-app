/* global URL */
// What a word's page says beside the meaning belongs to the entry whose meaning it shows. Found on the build of
// 2026-12-28: いる "to be (of animate objects)", opened from 済んでいます, stood as "Godan verb" and its table said
// いります, いらない. An entry opened by its number took its meaning from that entry, but its class, its forms and its
// level from the short list's row of the same spelling, and the short list's いる is 要る, "to be needed".
// The real dictionary files are read here, and the app's own functions run on them.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import * as guide from '../prototypes/corridor/modules/word-guide.mjs';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';
import { readerPlaces } from './reader-places.mjs';

const read = (path) =>
  JSON.parse(readFileSync(new URL(`data/share_alike/${path}`, CORRIDOR), 'utf8'));
const dict = read('dict.json').words;
const words = read('words.json').words;
const index = read('dict-v2/index.json');
const details = new Map();
for (let shard = 0; shard < 16; shard += 1)
  for (const entry of read(`dict-v2/${shard.toString(16).padStart(2, '0')}.json`).entries)
    details.set(String(entry[0]), entry);
const byNumber = new Map(index.entries.map((row) => [String(row[0]), row]));
/** Every entry a spelling of the short list can open. */
const byForm = new Map();
for (const row of index.entries)
  for (const form of new Set([row[1], ...row[4], ...row[5]]))
    if (dict[form]) byForm.set(form, [...(byForm.get(form) || []), row]);

const code = [
  corridorDeclarations('modules/dictionary.mjs', ['entryFactsFor'], ['entryFactsFor']),
  corridorDeclarations('modules/dictionary.mjs', [
    'lookup',
    'dictionaryCoreMatch',
    'dictionaryGlossSummary',
    'dictionaryReadingSupportsForm',
    'dictionarySummaryFor',
    'dictionaryRowsForForm',
    'dictionaryRowsFor',
    'dictionaryDetailRowsFor',
    'dictionaryDetailsFor',
    'normalizeGloss',
    'conjugations',
    'renderConjugation',
  ]),
  corridorDeclarations('corridor.js', [
    'KATA_TO_HIRA_OFFSET',
    'kataToHira',
    'GLOSS_MESSY',
    'GLOSS_LEAD',
    'GODAN_ROW',
    'GODAN_TE',
    'WRITTEN_GLOSS_INDEX',
    'writtenGlosses',
    'dictionaryReadingSummaries',
    'dictionaryRowBySeq',
    'WORD_FACT_POS',
  ]),
  '({ lookup, conjugations, renderConjugation, WORD_FACT_POS })',
].join('\n');

/** The app with its dictionary open. `complete`: the full dictionary has answered for these spellings. */
function app({ complete = [], loaded = true } = {}) {
  const D = {
    dict,
    words,
    dictionaryIndex: index,
    dictionaryMode: 'main',
    dictionaryState: 'ready',
    dictionaryDetails: loaded ? details : new Map(),
    dictionaryBySeq: byNumber,
    dictionaryByForm: new Map(complete.map((form) => [form, byForm.get(form) || []])),
    dictionaryCompleteForms: new Set(complete),
  };
  /** Just enough of a page to see which lines are written on it. */
  const el = (tag, className, text) => ({
    className,
    text: text || '',
    kids: [],
    dataset: {},
    append(...kids) {
      this.kids.push(...kids);
    },
  });
  return runInNewContext(code, {
    D,
    S: {},
    el,
    bi: () => false,
    withEn: (node) => node,
    entryFacts: guide.entryFacts,
    rowMeansEntry: guide.rowMeansEntry,
    document: { createTextNode: (text) => ({ text, kids: [] }) },
  });
}
const host = app();
const className = (rec) => host.WORD_FACT_POS[String(rec?.p || '').split(' · ')[0]]?.[1] || null;
function table(word, rec, from = host) {
  const sheet = {
    kids: [],
    append(...kids) {
      this.kids.push(...kids);
    },
  };
  from.renderConjugation(sheet, word, rec?.p);
  return sheet.kids.flatMap((kid) => kid.kids).map((row) => row.kids.at(-1).text);
}
/** The word page's three facts for a spelling opened by an entry's number, as from an article. */
function page(word, seq, from = host) {
  const rec = from.lookup(word, seq, byNumber.get(seq)?.[5][0]);
  return {
    mean: rec.m[0],
    class: className(rec),
    level: rec.jlpt || null,
    forms: table(word, rec, from),
  };
}

describe('a word opened by its entry', () => {
  const places = readerPlaces();
  /** The page a tap opens on the word that begins at `text` in an article (`skip` characters into it). */
  const tapped = (id, text, skip) => {
    const { tokens } = places.article(id).passage;
    const from =
      tokens
        .map((token) => token.s)
        .join('')
        .indexOf(text) + skip;
    let at = 0;
    for (let past = tokens[0].s.length; past <= from; past += tokens[at].s.length) at += 1;
    const door = places.door(id, at);
    return { opens: `${door.b} ${door.seq}`, ...page(door.b, String(door.seq)) };
  };
  const BE = [
    'います',
    'いて',
    'いた',
    'いない',
    'いられる',
    'いれば',
    'いよう',
    'いさせる',
    'いろ',
  ];
  const NEED = [
    'いります',
    'いって',
    'いった',
    'いらない',
    'いれる',
    'いれば',
    'いろう',
    'いられる',
    'いらせる',
    'いれ',
  ];

  it('いる in 済んでいます is "to be": an ichidan verb, います and いない', () => {
    expect(tapped('bunki-read-n2-forgetting-curve', '済んでいます', 3)).toMatchObject({
      opens: 'いる 1577980',
      mean: 'to be (of animate objects)',
      class: 'Ichidan verb',
      forms: BE,
    });
  });

  it('いる in 注意がいる is "to be needed": a godan verb, いります and いらない', () => {
    expect(tapped('bunki-essay-n1-ise-time', '注意がいる', 3)).toMatchObject({
      opens: 'いる 1546640',
      mean: 'to be needed',
      class: 'Godan verb',
      forms: NEED,
    });
  });

  // the short list has 居る and 要る without a class: a page may be silent about it, and never say the other's
  const kanji = (forms, sign) => forms.map((form) => sign + form.slice(1));
  const opened = (word, seq) => {
    const from = app({ complete: [word] }),
      rec = from.lookup(word);
    return [page(word, seq, from), { class: className(rec), forms: table(word, rec, from) }];
  };
  it('居る and 要る by their kanji never show each other’s class or forms', () => {
    for (const [word, seq, name, forms] of [
      ['居る', '1577980', 'Ichidan verb', BE],
      ['要る', '1546640', 'Godan verb', NEED],
    ])
      for (const shown of opened(word, seq)) {
        expect([null, name]).toContain(shown.class);
        expect([[], kanji(forms, word[0])]).toContainEqual(shown.forms);
      }
  });

  it('居る and 要る by their kanji have their class and their forms', () => {
    for (const shown of opened('居る', '1577980'))
      expect(shown).toMatchObject({ class: 'Ichidan verb', forms: kanji(BE, '居') });
    for (const shown of opened('要る', '1546640'))
      expect(shown).toMatchObject({ class: 'Godan verb', forms: kanji(NEED, '要') });
  });

  it('a level comes from the row that is this entry: いる has N5 twice, from 居る and from 要る', () => {
    expect(page('いる', '1577980').level).toBe('N5');
    expect(page('いる', '1546640').level).toBe('N5');
  });

  it('かける is 掛ける, 駆ける or 翔る, each with its own class, forms and level', () => {
    expect(page('かける', '1207610')).toMatchObject({ class: 'Ichidan verb', level: 'N5' });
    const run = [...byForm.get('かける')].find((row) => row[1] === '駆ける');
    expect(page('かける', run[0])).toMatchObject({
      mean: 'to run',
      class: 'Ichidan verb',
      level: 'N3',
    });
    const soar = [...byForm.get('かける')].find((row) => row[3] === 'to soar');
    expect(page('かける', soar[0])).toMatchObject({ class: 'Godan verb', level: null });
    expect(page('かける', soar[0]).forms).toEqual(
      expect.arrayContaining(['かけります', 'かけらない']),
    );
  });

  it('a noun has no forms and no borrowed name: 臭い "smell", そこ "bottom"', () => {
    const smell = byForm.get('臭い').find((row) => row[3] === 'smell');
    expect(page('臭い', smell[0])).toMatchObject({ class: 'Noun', forms: [] });
    const bottom = byForm.get('そこ').find((row) => row[3] === 'bottom');
    expect(page('そこ', bottom[0])).toMatchObject({ class: 'Noun', level: 'N3' });
  });

  it('食べる changes nothing, opened plainly or by its number', () => {
    const eat = byForm.get('食べる')[0][0];
    expect(page('食べる', eat)).toMatchObject({ class: 'Ichidan verb', level: 'N5' });
    expect(host.lookup('食べる')).toMatchObject({ p: dict.食べる.p, jlpt: 'N5' });
    expect(page('食べる', eat).forms).toEqual(table('食べる', host.lookup('食べる')));
  });

  it('says nothing of a class it does not know yet, and never the other entry’s', () => {
    // before the entry's own file has arrived
    const cold = app({ loaded: false });
    expect(page('いる', '1577980', cold)).toMatchObject({ class: null, level: 'N5', forms: [] });
    expect(page('いる', '1546640', cold)).toMatchObject({ class: 'Godan verb', level: 'N5' });
  });
});

describe('over the whole short list', () => {
  const NAMES = {
    n: 'Noun',
    pn: 'Pronoun',
    exp: 'Expression',
    adv: 'Adverb',
    'adv-to': 'Adverb',
    'adj-i': 'I-adjective',
    'adj-na': 'Na-adjective',
    'adj-no': 'No-adjective',
    'adj-t': 'Taru-adjective',
    'adj-pn': 'Pre-noun adjectival',
    int: 'Interjection',
    conj: 'Conjunction',
    prt: 'Particle',
    ctr: 'Counter',
    pref: 'Prefix',
    suf: 'Suffix',
    num: 'Number',
    'aux-v': 'Auxiliary verb',
    vk: 'Kuru verb',
    vs: 'Suru verb',
    'vs-i': 'Suru verb',
  };
  const nameOf = (tag) =>
    NAMES[tag] || (/^v5/u.test(tag) ? 'Godan verb' : /^v1/u.test(tag) ? 'Ichidan verb' : null);

  it('no page names a class that the entry it shows does not have', () => {
    const wrong = [];
    let pages = 0;
    for (const [word, rows] of byForm)
      for (const row of rows) {
        pages += 1;
        const said = className(host.lookup(word, row[0]));
        if (
          said &&
          !details
            .get(String(row[0]))[3]
            .some((sense) => sense[0].some((tag) => nameOf(tag) === said))
        )
          wrong.push(`${word} ${row[3]}: ${said}`);
      }
    expect(pages).toBeGreaterThan(24_000);
    expect(wrong).toEqual([]);
  });

  it('two entries of one spelling and reading never lend each other a level', () => {
    // a level stands only where one of the two level lists has a row of this entry's own spelling and reading
    const wrong = [];
    for (const [word, rows] of byForm)
      for (const row of rows) {
        const level = host.lookup(word, row[0]).jlpt;
        if (!level) continue;
        const own = [word, row[1], ...row[4]].some(
          (form) =>
            (row[4].includes(form) || row[5].includes(form)) &&
            [dict[form], words[form]].some(
              (item) =>
                item &&
                `N${String(item.jlpt).replace(/^N/u, '')}` === level &&
                row[5].includes(item.r),
            ),
        );
        if (!own) wrong.push(`${word} ${row[3]}: ${level}`);
      }
    expect(wrong).toEqual([]);
    for (const [word, mean] of [
      ['そう', 'monk'],
      ['パス', 'calipers'],
      ['あの', 'say'],
      ['と', 'ten'],
    ]) {
      const row = byForm.get(word).find((entry) => entry[3].startsWith(mean));
      expect([word, mean, host.lookup(word, row[0]).jlpt]).not.toEqual([
        word,
        mean,
        dict[word].jlpt,
      ]);
    }
  });

  it('a word opened plainly keeps its class and its level', () => {
    for (const [word, row] of Object.entries(dict)) {
      const rec = host.lookup(word);
      if (row.p) expect([word, rec.p]).toEqual([word, row.p]);
      expect([word, rec.jlpt]).toEqual([word, row.jlpt]);
    }
  });
});

describe('a word opened by its spelling', () => {
  it('takes the older list’s level with its own reading only: 我 "I" is not 我 が "ego"', () => {
    for (const [word, level] of [
      ['我', undefined],
      ['主', undefined],
      ['罰', undefined],
      ['参照', 1],
      ['獲得', 1],
    ])
      expect([word, host.lookup(word).graded]).toEqual([word, level]);
    // and the page asks for it there
    const source = readFileSync(new URL('corridor.js', CORRIDOR), 'utf8');
    expect(source).toContain('const jlpt = own?.jlpt || (!unresolved && own?.graded);');
  });
});

describe('the table of forms', () => {
  const plain = (word) => table(word, app({ complete: [word] }).lookup(word));
  it('stays away where a verb has forms of its own', () => {
    for (const word of [
      'ある',
      '有る',
      'くれる',
      'なさる',
      'くださる',
      'おっしゃる',
      'する',
      '来る',
    ])
      expect([word, plain(word)]).toEqual([word, []]);
    const give = byForm.get('くれる').find((row) => row[3].startsWith('to give'));
    expect(page('くれる', give[0])).toMatchObject({ level: 'N4', forms: [] });
    const dark = byForm.get('くれる').find((row) => row[1] === '暮れる');
    expect(page('くれる', dark[0])).toMatchObject({ class: 'Ichidan verb' });
    expect(page('くれる', dark[0]).forms).toEqual(expect.arrayContaining(['くれます', 'くれない']));
  });

  it('is right for 行く in kana and for 問う', () => {
    expect(plain('ついていく')).toEqual(
      expect.arrayContaining(['ついていって', 'ついていった', 'ついていかない']),
    );
    expect(plain('行く')).toEqual(expect.arrayContaining(['行って', '行った']));
    expect(plain('問う')).toEqual(expect.arrayContaining(['問うて', '問うた', '問わない']));
    expect(plain('歩く')).toEqual(expect.arrayContaining(['歩いて', '歩いた']));
  });

  it('comes to a listed word without a class once its entry is open: 超える', () => {
    expect(plain('超える')).toEqual(expect.arrayContaining(['超えます', '超えない']));
    expect(table('超える', host.lookup('超える'))).toEqual([]);
  });
});
