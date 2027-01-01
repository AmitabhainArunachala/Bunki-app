/* global URL */
// What a word's page says beside the meaning belongs to the entry whose meaning it shows. Found on the build of
// 2026-12-28: いる "to be (of animate objects)", opened from 済んでいます, stood as "Godan verb" and its table said
// いります, いらない. An entry opened by its number took its meaning from that entry, but its class, its forms and its
// level from the short list's row of the same spelling, and the short list's いる is 要る, "to be needed".
// The real dictionary files are read here, and the app's own functions run on them.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { beforeAll, describe, expect, it } from 'vitest';
import * as guide from '../prototypes/corridor/modules/word-guide.mjs';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';
import { readerPlaces } from './reader-places.mjs';
import { dictionaryTable } from '../scripts/word-entries-agree.mjs';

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
  '({ lookup, conjugations, renderConjugation, dictionaryReadingSupportsForm, WORD_FACT_POS })',
].join('\n');

/** The app with its dictionary open. `complete`: the full dictionary has answered for these spellings. */
function app({ complete = [], loaded = true, saidForms = guide.saidForms, ...lists } = {}) {
  const D = {
    dict,
    words,
    ...lists,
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
    saidForms,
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

/** The rows of a level list for a spelling (a base may lack it, and is then red below, not silent). */
const listRows = (list, form) => guide.listRows?.(list, form) || [];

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
    // (read here apart from the app: "なん; なに" is two readings, ～ねん is ねん)
    const parts = (text) => text.split(/[;、]/u).map((part) => part.replace(/[～\s]/gu, ''));
    const rowsOf = new Map();
    for (const list of [dict, words])
      for (const [key, item] of Object.entries(list))
        if (item.r)
          for (const form of parts(key)) rowsOf.set(form, [...(rowsOf.get(form) || []), item]);
    const wrong = [];
    for (const [word, rows] of byForm)
      for (const row of rows) {
        const level = host.lookup(word, row[0]).jlpt;
        if (!level) continue;
        const own = [row[1], ...row[4], ...row[5]].some((form) =>
          (rowsOf.get(form) || []).some(
            (item) =>
              `N${String(item.jlpt).replace(/^N/u, '')}` === level &&
              parts(item.r).some((r) => row[5].includes(r)),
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

  /** The entries of every spelling that a row of the two lists names. */
  const everyForm = new Map();
  beforeAll(() => {
    for (const row of index.entries)
      for (const form of new Set([row[1], ...row[4], ...row[5]]))
        if (listRows(dict, form).length || listRows(words, form).length)
          everyForm.set(form, [...(everyForm.get(form) || []), row]);
  });
  /** What a row of a list may lend to: the entries of its own spelling and reading whose meaning it has. */
  const standsFor = ({ form, readings, item }) =>
    (everyForm.get(form) || []).filter(
      (row) =>
        readings.some((r) => host.dictionaryReadingSupportsForm(row, r, form)) &&
        guide.rowMeansEntry(item, row),
    );
  const named = ({ form }, rows) => `${form}: ${rows.map((row) => row[3]).join(' / ')}`;

  it('no row of the short list stands for two entries of its spelling and reading', () => {
    /** The rows that do, by name. */
    const double = (list) =>
      [...everyForm.keys()]
        .flatMap((form) => listRows(list, form))
        .flatMap((item) => {
          const rows = standsFor(item);
          return rows.length > 1 ? [named(item, rows)] : [];
        });
    // one row does: そう "yes; appears" is two words in one, and its level stands on "in that way" alone (see below)
    expect(double(dict)).toEqual(['そう: appearing that / in that way']);
    // a row that stands for two is seen: 駆ける "to run" and 翔る "to soar" are both かける
    expect(double({ かける: { r: 'かける', m: ['to run', 'to soar'] } })).toEqual([
      'かける: to run / to soar',
    ]);
  });

  it('no row of either list lends its level to two entries', () => {
    // The older list has rows that mean two words (解ける "to be solved; to melt"). Such a row may fit two entries, but
    // its level stands on one of them: the short list has decided, or the other has a row under a spelling of its own.
    /** The rows whose level would stand on two entries, by name. */
    const lent = (short, older) =>
      [...everyForm.keys()].flatMap((form) => {
        const twice = [...listRows(short, form), ...listRows(older, form)].flatMap((item) => {
          if (!item.item.jlpt) return [];
          const rows = standsFor(item).filter((row) => {
            const { jlpt, graded } = guide.entryFacts(form, row[1], row, {
              detail: details.get(String(row[0])),
              dict: short,
              words: older,
              named: true,
              reads: host.dictionaryReadingSupportsForm,
            });
            const ofItsOwn = row[4].some(
              (other) =>
                other !== form &&
                guide
                  .listRows(short, other)
                  .some((its) => its.item.jlpt && standsFor(its).includes(row)),
            );
            return (
              (jlpt || (graded && `N${graded}`)) ===
                `N${String(item.item.jlpt).replace(/^N/u, '')}` && !ofItsOwn
            );
          });
          return rows.length > 1 ? [named(item, rows)] : [];
        });
        return [...new Set(twice)];
      });
    // 何 is one word in two entries of the dictionary
    expect(lent(dict, words)).toEqual(['何: what / what']);
    // a planted row that would lend to two is named
    expect(lent({}, { かける: { r: 'かける', g: 'to run; to soar', jlpt: 3 } })).toEqual([
      'かける: to run / to soar',
    ]);
  });

  it('an older row whose own words do not fit is the same word all the same, each read and named', () => {
    // The older list says 参照 "referring to (a book)", the dictionary "reference; consultation". Where the short list's row
    // of that spelling and reading is the entry, the older row's level counts without its words being asked. These are all
    // such rows, read one by one: the same word every time. (位 "rank" is a use of its own, but its page shows the short
    // list's own level.) A new name here is to be read first.
    const READ = `
      喫茶店 一つ 支度 承知 覚ます 製造 写る 罹る 位 公平 友好 操作 勤め 独特 突然
      減らす 強まる 弱まる 拡充 対策 地質 縮れる 転々 引き止める 真っ先 酔っ払い 購買
      混同 採算 参照 強いて 結成 共稼ぎ 打ち切る 縁側 海運 獲得 確立 還元 気兼ね 転換
      甘える 神聖 是正 題する 代用 単調 中和 薄弱 実業家 充実 複合 紛失 弁償 本格
      埋蔵 待ち合わせ 物足りない 優勢 優美 領地 両立 冷酷`
      .trim()
      .split(/\s+/u);
    /** The older rows that count for an entry which their own words do not fit, by spelling. */
    const unasked = (short, older) =>
      Object.entries(older).flatMap(([form, item]) => {
        const row = item.jlpt && short[form] && listRows(older, form).find((given) => given.plain);
        const same =
          row &&
          listRows(short, form).find(
            (given) => given.plain && given.readings.some((r) => row.readings.includes(r)),
          );
        const fits = same ? standsFor(row) : [];
        return same && standsFor(same).some((entry) => !fits.includes(entry)) ? [form] : [];
      });
    expect(unasked(dict, words).sort()).toEqual([...READ].sort());
    // a planted row with the same spelling and reading and another meaning is named
    const planted = { ...words, 影響: { r: 'えいきょう', g: 'bicycle', jlpt: 1 } };
    expect(unasked(dict, planted).filter((form) => !READ.includes(form))).toEqual(['影響']);
  });

  it('a word opened plainly keeps its class and its level', () => {
    for (const [word, row] of Object.entries(dict)) {
      const rec = host.lookup(word);
      if (row.p) expect([word, rec.p]).toEqual([word, row.p]);
      expect([word, rec.jlpt]).toEqual([word, row.jlpt]);
    }
  });
});

describe('a level under a reading of its own', () => {
  const level = (word, seq) => {
    const { jlpt, graded } = host.lookup(word, seq);
    return jlpt || (graded && `N${graded}`) || null;
  };
  /** The entry of a spelling with a reading, by its first meaning. */
  const seqOf = (word, reading, meaning) => {
    const rows = index.entries.filter(
      (row) =>
        [row[1], ...row[4], ...row[5]].includes(word) &&
        row[5].includes(reading) &&
        meaning.test(row[3]),
    );
    expect([word, reading, rows.length]).toEqual([word, reading, 1]);
    return String(rows[0][0]);
  };

  it('a row that names two readings holds for each: 何 "なん; なに", 行く "いく; ゆく"', () => {
    expect(level('何', seqOf('何', 'なん', /what/u))).toBe('N5');
    const plain = app({ words: { 何: words.何 }, dict: { 何: { r: 'なん', m: ['what'] } } }).lookup(
      '何',
    );
    expect([plain.jlpt, plain.graded]).toEqual([undefined, 5]);
    // every such row of the older list, with each reading it names
    for (const [word, item] of Object.entries(words).filter(
      ([word, row]) => /[;、]/u.test(row.r) && !/[;、]/u.test(word),
    ))
      for (const reading of item.r.split(/[;、]\s*/u)) {
        const own = app({ dict: { [word]: { r: reading, m: [item.g] } } }).lookup(word);
        expect([word, reading, own.graded]).toEqual([word, reading, item.jlpt]);
      }
  });

  it('a counter or an ending has the level of its own row: ～年 ねん N5, beside 年 とし N5', () => {
    const rows = [
      ['年', 'ねん', /year/u, 'N5'],
      ['年', 'とし', /year/u, 'N5'],
      ['月', 'がつ', /month/u, 'N5'],
      ['日', 'にち', /day/u, 'N5'],
      ['度', 'ど', /time|degree/u, 'N5'],
      ['度', 'たび', /time/u, 'N3'],
      ['間', 'かん', /interval|period|between/u, 'N2'],
      ['風', 'ふう', /style|manner|way/u, 'N2'],
      ['内', 'ない', /within|inside/u, 'N2'],
    ];
    expect(
      rows.map(([word, reading, meaning]) => [
        word,
        reading,
        level(word, seqOf(word, reading, meaning)),
      ]),
    ).toEqual(rows.map(([word, reading, , right]) => [word, reading, right]));
  });

  it('a row under another spelling of the entry counts: 居る おる stands under おる, 詰る under 詰まる', () => {
    expect(level('居る', seqOf('居る', 'おる', /to be/u))).toBe('N4');
    expect(level('詰る', seqOf('詰る', 'つまる', /packed/u))).toBe('N2');
    expect(level('女', seqOf('女', 'じょ', /woman/u))).toBe('N2');
  });

  it('a reading that no row names has none: 私 わたくし, 方 ほう, 間 ま, 後 ご', () => {
    const rows = [
      ['私', 'わたくし', /^I$|^I;/u],
      ['方', 'ほう', /direction|side/u],
      ['間', 'ま', /time|space|room/u],
      ['後', 'ご', /after/u],
    ];
    expect(
      rows.map(([word, reading, meaning]) => [
        word,
        reading,
        level(word, seqOf(word, reading, meaning)),
      ]),
    ).toEqual(rows.map(([word, reading]) => [word, reading, null]));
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

  // ゆく has no table: its て form is いって (ゆって is 言う), and a table of ゆ forms would have to say so
  it('stays away for ゆく and ついてゆく, and ゆって is never taken for a form of ゆく', () => {
    const go = 'godan verb · v5k-s · intransitive verb';
    for (const word of ['ゆく', 'ついてゆく', '連れてゆく']) {
      expect([word, table(word, { p: go })]).toEqual([word, []]);
      const forms = host.conjugations(word, go).map((row) => row[2]);
      expect(forms.filter((form) => /ゆっ[てた]$/u.test(form))).toEqual([]);
      expect(forms).toContain(word.replace(/ゆく$/u, 'いって'));
    }
    const wrong = Object.entries(dict).filter(
      ([word, row]) =>
        /(?:ゆく|いく|行く)$/u.test(word) &&
        (host.conjugations(word, row.p) || []).some((form) =>
          /(?:ゆっ|ゆい|いい|行い)[てた]$/u.test(form[2]),
        ),
    );
    expect(wrong).toEqual([]);
  });

  it('is right for 行く in kana and for 問う', () => {
    expect(plain('ついていく')).toEqual(
      expect.arrayContaining(['ついていって', 'ついていった', 'ついていかない']),
    );
    expect(plain('行く')).toEqual(expect.arrayContaining(['行って', '行った']));
    expect(plain('問う')).toEqual(expect.arrayContaining(['問うて', '問うた', '問わない']));
    expect(plain('歩く')).toEqual(expect.arrayContaining(['歩いて', '歩いた']));
  });

  it('leaves out the forms nobody says, and a text is still read with all of them', () => {
    const SAID = {
      届く: ['届きます', '届いて', '届いた', '届かない', '届けば', '届こう', '届かせる', '届け'],
      混乱: [
        '混乱します',
        '混乱して',
        '混乱した',
        '混乱しない',
        '混乱すれば',
        '混乱しよう',
        '混乱される',
      ],
      降る: [
        '降ります',
        '降って',
        '降った',
        '降らない',
        '降れば',
        '降ろう',
        '降られる',
        '降らせる',
        '降れ',
      ],
      教訓: [],
    };
    for (const [word, forms] of Object.entries(SAID))
      expect([word, plain(word)]).toEqual([word, forms]);
    const read = (word) => host.conjugations(word, dict[word].p).map((row) => row[2]);
    expect(read('混乱')).toContain('混乱できる');
    expect(read('届く')).toContain('届かれる');
    // the fault as it was: the rule's whole table
    const old = app({ complete: ['届く'], saidForms: (word, rows) => rows });
    expect(table('届く', old.lookup('届く'), old)).toContain('届かれる');
  });

  it('every line of that list takes something out of a table the page would print', () => {
    expect(guide.UNSAID_FORMS.size).toBeGreaterThan(200);
    const idle = [...guide.UNSAID_FORMS].filter(([word, unsaid]) => {
      const rows = dict[word]?.p && host.conjugations(word, dict[word].p);
      if (!rows) return false;
      return unsaid[0] === '*'
        ? rows.length !== 8
        : guide.saidForms(word, rows).length !== rows.length - unsaid.length;
    });
    expect(idle).toEqual([]);
  });

  it('the check of the finished pages knows the very tables the dictionary prints', () => {
    const other = Object.entries(dict).filter(([word, { p }]) => {
      const printed = p ? table(word, { p }) : [];
      return (
        dictionaryTable(word, p)
          .map((row) => row.split(' ')[1])
          .join() !== printed.join()
      );
    });
    expect(other.map(([word]) => word)).toEqual([]);
  });

  it('comes to a listed word without a class once its entry is open: 超える', () => {
    expect(plain('超える')).toEqual(expect.arrayContaining(['超えます', '超えない']));
    expect(table('超える', host.lookup('超える'))).toEqual([]);
  });
});
